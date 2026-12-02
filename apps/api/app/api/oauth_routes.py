"""OAuth 2.0 & OpenID Connect Social / Judge Identity Flows (Google, GitHub, LinkedIn, Codeforces).

Supports:
1. One-click Sign-In / Sign-Up ("Continue with Google / GitHub / LinkedIn / Codeforces")
2. Account Linking ("Connect GitHub / LinkedIn / Google / Codeforces" on /platforms)
3. Automatic Social-Graph Cross-Verification: once GitHub or LinkedIn is OAuth-verified, any
   LeetCode, CodeChef, or GeeksforGeeks profile linking that same GitHub/LinkedIn URL is
   marked `is_verified = True` automatically without bio-token copy-pasting.
"""

import base64
import json
import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import urlencode
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import RedirectResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.auth_routes import _seed_starter_problem_for_user
from app.api.deps import CurrentUser, DbSession, get_db
from app.core.auth import (
    create_access_token,
    create_refresh_token,
    extract_user_id_from_token,
    get_password_hash,
    verify_token,
)
from app.core.config import settings
from app.ingestion.codeforces import fetch_user_profile as fetch_cf_profile
from app.ingestion.platform_detector import SUPPORTED_PLATFORMS
from app.models import PlatformConnection, Profile

logger = logging.getLogger(__name__)
router = APIRouter(tags=["oauth"])

SOCIAL_PROVIDERS = ("google", "github", "linkedin")
ALL_OAUTH_PROVIDERS = ("google", "github", "linkedin", "codeforces")

_optional_bearer = HTTPBearer(auto_error=False)

OAUTH_LABELS: Dict[str, str] = {
    "google": "Google",
    "github": "GitHub",
    "linkedin": "LinkedIn",
    "codeforces": "Codeforces",
}


def _provider_credentials(provider: str) -> tuple[str, str]:
    p = provider.lower()
    if p == "google":
        return settings.GOOGLE_CLIENT_ID.strip(), settings.GOOGLE_CLIENT_SECRET.strip()
    if p == "github":
        return settings.GITHUB_CLIENT_ID.strip(), settings.GITHUB_CLIENT_SECRET.strip()
    if p == "linkedin":
        return settings.LINKEDIN_CLIENT_ID.strip(), settings.LINKEDIN_CLIENT_SECRET.strip()
    if p == "codeforces":
        return settings.CODEFORCES_CLIENT_ID.strip(), settings.CODEFORCES_CLIENT_SECRET.strip()
    return "", ""


def _callback_url(provider: str) -> str:
    base = (settings.RENDER_EXTERNAL_URL.strip() or settings.API_URL.strip()).rstrip("/")
    return f"{base}/api/v1/oauth/{provider}/callback"


def _extract_github_slug(url: Optional[str]) -> Optional[str]:
    if not url or "github.com/" not in url.lower():
        return None
    tail = url.rstrip("/").split("github.com/")[-1].split("/")[0].split("?")[0].strip().lower()
    return tail or None


def _extract_linkedin_slug(url: Optional[str]) -> Optional[str]:
    if not url or "linkedin.com/in/" not in url.lower():
        return None
    tail = url.rstrip("/").split("linkedin.com/in/")[-1].split("/")[0].split("?")[0].strip().lower()
    return tail or None


def auto_verify_coding_handles_via_socials(db: Session, user_id: UUID) -> int:
    """Cross-match connected OAuth social accounts (GitHub/LinkedIn) against coding profiles.

    Returns the number of coding connections newly auto-verified.
    """
    social_rows = (
        db.query(PlatformConnection)
        .filter(
            PlatformConnection.user_id == user_id,
            PlatformConnection.platform.in_(SOCIAL_PROVIDERS),
            PlatformConnection.is_verified == True,
        )
        .all()
    )
    if not social_rows:
        return 0

    verified_github: Optional[str] = None
    verified_linkedin_slugs: set[str] = set()

    for s in social_rows:
        meta = s.profile_metadata or {}
        if s.platform == "github":
            verified_github = s.handle.strip().lower()
        elif s.platform == "linkedin":
            if s.handle:
                verified_linkedin_slugs.add(s.handle.strip().lower())
            slug = _extract_linkedin_slug(meta.get("profile_url"))
            if slug:
                verified_linkedin_slugs.add(slug)

    coding_rows = (
        db.query(PlatformConnection)
        .filter(
            PlatformConnection.user_id == user_id,
            PlatformConnection.platform.in_(SUPPORTED_PLATFORMS),
        )
        .all()
    )

    updated = 0
    now = datetime.now(timezone.utc)
    for conn in coding_rows:
        meta = dict(conn.profile_metadata or {})
        gh_slug = _extract_github_slug(meta.get("github_url"))
        li_slug = _extract_linkedin_slug(meta.get("linkedin_url"))

        matched_source: Optional[str] = None
        if verified_github and gh_slug and gh_slug == verified_github:
            matched_source = f"GitHub OAuth (@{verified_github})"
        elif verified_linkedin_slugs and li_slug and li_slug in verified_linkedin_slugs:
            matched_source = "LinkedIn OAuth"

        if matched_source and (not conn.is_verified or not meta.get("verified_via")):
            conn.is_verified = True
            conn.verified_at = conn.verified_at or now
            meta["verified_via"] = matched_source
            conn.profile_metadata = meta
            updated += 1

    if updated > 0:
        db.commit()
    return updated


def _decode_jwt_payload_unverified(id_token: str) -> Dict[str, Any]:
    """Decode claims from an OIDC id_token received directly over TLS from the provider token endpoint."""
    parts = id_token.split(".")
    if len(parts) < 2:
        return {}
    padded = parts[1] + "=" * (-len(parts[1]) % 4)
    try:
        return json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
    except Exception:
        return {}


@router.get("/oauth/providers", response_model=List[Dict[str, Any]])
def list_oauth_providers():
    """Return public availability of Google, GitHub, LinkedIn, and Codeforces OAuth."""
    out = []
    for key in ALL_OAUTH_PROVIDERS:
        cid, csec = _provider_credentials(key)
        out.append(
            {
                "provider": key,
                "label": OAUTH_LABELS[key],
                "configured": bool(cid and csec),
            }
        )
    return out


@router.get("/oauth/connections", response_model=List[Dict[str, Any]])
def list_social_oauth_connections(current_user: CurrentUser, db: DbSession):
    """Return the user's connected social OAuth identities (Google, GitHub, LinkedIn)."""
    rows = (
        db.query(PlatformConnection)
        .filter(
            PlatformConnection.user_id == current_user,
            PlatformConnection.platform.in_(SOCIAL_PROVIDERS),
        )
        .order_by(PlatformConnection.platform.asc())
        .all()
    )
    return [
        {
            "id": str(r.id),
            "provider": r.platform,
            "handle": r.handle,
            "is_verified": r.is_verified,
            "profile_metadata": r.profile_metadata or {},
            "verified_at": r.verified_at.isoformat() if r.verified_at else None,
        }
        for r in rows
    ]


@router.delete("/oauth/connections/{provider}", status_code=status.HTTP_204_NO_CONTENT)
def delete_social_oauth_connection(provider: str, current_user: CurrentUser, db: DbSession):
    prov = provider.strip().lower()
    if prov not in SOCIAL_PROVIDERS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid social provider")
    row = (
        db.query(PlatformConnection)
        .filter(PlatformConnection.user_id == current_user, PlatformConnection.platform == prov)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Connection not found")
    db.delete(row)
    db.commit()
    return None


@router.get("/oauth/{provider}/url", response_model=Dict[str, str])
def get_oauth_authorization_url(
    provider: str,
    mode: str = Query(default="login", pattern="^(login|connect)$"),
    creds: Optional[HTTPAuthorizationCredentials] = Depends(_optional_bearer),
):
    """Build the OAuth 2.0 / OIDC authorization URL with a signed CSRF state token."""
    prov = provider.strip().lower()
    if prov not in ALL_OAUTH_PROVIDERS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Unsupported provider '{prov}'")

    user_id: Optional[str] = None
    if mode == "connect":
        if not creds or not creds.credentials:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in first to link accounts")
        user_id = extract_user_id_from_token(creds.credentials)
        if not user_id:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")

    client_id, client_secret = _provider_credentials(prov)
    if not client_id or not client_secret:
        label = OAUTH_LABELS[prov]
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"{label} connection is not enabled right now.",
        )

    state = create_access_token(
        {
            "purpose": "oauth_state",
            "provider": prov,
            "mode": mode,
            "uid": user_id,
            "nonce": secrets.token_hex(8),
        },
        expires_delta=timedelta(minutes=10),
    )
    redirect_uri = _callback_url(prov)

    if prov == "google":
        params = {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "prompt": "select_account",
        }
        auth_url = f"https://accounts.google.com/o/oauth2/v2/auth?{urlencode(params)}"
    elif prov == "github":
        params = {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "scope": "read:user user:email",
            "state": state,
        }
        auth_url = f"https://github.com/login/oauth/authorize?{urlencode(params)}"
    elif prov == "linkedin":
        params = {
            "response_type": "code",
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "scope": "openid profile email",
            "state": state,
        }
        auth_url = f"https://www.linkedin.com/oauth/v2/authorization?{urlencode(params)}"
    else:  # codeforces OpenID Connect
        params = {
            "response_type": "code",
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "scope": "openid",
            "state": state,
        }
        auth_url = f"https://codeforces.com/oauth/authorize?{urlencode(params)}"

    return {"auth_url": auth_url, "provider": prov}


async def _exchange_oauth_identity(provider: str, code: str) -> Dict[str, Any]:
    """Exchange authorization `code` with the upstream OAuth/OIDC provider and normalize user profile."""
    client_id, client_secret = _provider_credentials(provider)
    redirect_uri = _callback_url(provider)

    async with httpx.AsyncClient(timeout=20) as client:
        if provider == "google":
            tok_res = await client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "code": code,
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code",
                },
            )
            if tok_res.status_code != 200:
                raise ValueError("Google token exchange failed")
            access_token = tok_res.json().get("access_token")
            u_res = await client.get(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            u = u_res.json()
            email = (u.get("email") or "").strip().lower()
            return {
                "handle": email or u.get("name") or "google-user",
                "email": email,
                "full_name": u.get("name"),
                "avatar": u.get("picture"),
                "profile_url": None,
            }

        if provider == "github":
            tok_res = await client.post(
                "https://github.com/login/oauth/access_token",
                headers={"Accept": "application/json"},
                data={
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "code": code,
                    "redirect_uri": redirect_uri,
                },
            )
            access_token = tok_res.json().get("access_token")
            if not access_token:
                raise ValueError("GitHub token exchange failed")
            gh_headers = {
                "Authorization": f"Bearer {access_token}",
                "Accept": "application/vnd.github+json",
                "User-Agent": "DIA-Agent/3.0",
            }
            u_res = await client.get("https://api.github.com/user", headers=gh_headers)
            u = u_res.json()
            login = u.get("login")
            if not login:
                raise ValueError("GitHub user profile missing login")
            email = (u.get("email") or "").strip().lower()
            if not email:
                em_res = await client.get("https://api.github.com/user/emails", headers=gh_headers)
                if em_res.status_code == 200 and isinstance(em_res.json(), list):
                    primary = next(
                        (e for e in em_res.json() if e.get("primary") and e.get("verified")),
                        None,
                    ) or next((e for e in em_res.json() if e.get("verified")), None)
                    if primary:
                        email = (primary.get("email") or "").strip().lower()
            return {
                "handle": login,
                "email": email or f"{login.lower()}@users.noreply.github.com",
                "full_name": u.get("name") or login,
                "avatar": u.get("avatar_url"),
                "profile_url": u.get("html_url") or f"https://github.com/{login}",
            }

        if provider == "linkedin":
            tok_res = await client.post(
                "https://www.linkedin.com/oauth/v2/accessToken",
                data={
                    "grant_type": "authorization_code",
                    "code": code,
                    "redirect_uri": redirect_uri,
                    "client_id": client_id,
                    "client_secret": client_secret,
                },
            )
            access_token = tok_res.json().get("access_token")
            if not access_token:
                raise ValueError("LinkedIn token exchange failed")
            u_res = await client.get(
                "https://api.linkedin.com/v2/userinfo",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            u = u_res.json()
            email = (u.get("email") or "").strip().lower()
            name = u.get("name") or "LinkedIn Member"
            sub = u.get("sub") or secrets.token_hex(4)
            return {
                "handle": name,
                "email": email or f"li_{sub}@linkedin.oauth.local",
                "full_name": name,
                "avatar": u.get("picture"),
                "profile_url": None,
                "sub": sub,
            }

        # Codeforces OpenID Connect
        tok_res = await client.post(
            "https://codeforces.com/oauth/token",
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": redirect_uri,
                "client_id": client_id,
                "client_secret": client_secret,
            },
        )
        tok_data = tok_res.json()
        id_token = tok_data.get("id_token")
        if not id_token:
            raise ValueError("Codeforces OIDC token exchange failed")
        claims = _decode_jwt_payload_unverified(id_token)
        handle = claims.get("handle") or claims.get("sub")
        if not handle:
            raise ValueError("Codeforces OIDC response missing handle")
        cf_prof = await fetch_cf_profile(handle) or {}
        return {
            "handle": cf_prof.get("handle", handle),
            "email": f"{str(handle).lower()}@codeforces.oauth.local",
            "full_name": str(handle),
            "avatar": cf_prof.get("avatar") or claims.get("avatar"),
            "rating": cf_prof.get("rating") or claims.get("rating"),
            "max_rating": cf_prof.get("max_rating"),
            "rank": cf_prof.get("rank"),
        }


def _extract_mode(state_str: Optional[str], fallback_mode: Optional[str]) -> str:
    """Safely recover OAuth flow mode ('login' or 'connect') from state JWT or fallback param."""
    if state_str:
        sp = verify_token(state_str)
        if sp and sp.get("mode") in ("login", "connect"):
            return sp["mode"]
    return fallback_mode if fallback_mode in ("login", "connect") else "login"


@router.get("/oauth/{provider}/callback")
async def oauth_provider_callback(
    provider: str,
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
    mode: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Complete OAuth 2.0 / OIDC login or account connection and redirect back to Next.js."""
    frontend = settings.FRONTEND_URL.rstrip("/")
    prov = provider.strip().lower()

    if error or not code or not state:
        resolved_mode = _extract_mode(state, mode)
        msg = urlencode({"oauth_error": error or "Authorization cancelled", "mode": resolved_mode})
        return RedirectResponse(url=f"{frontend}/oauth/callback?{msg}")

    state_payload = verify_token(state)
    if not state_payload or state_payload.get("purpose") != "oauth_state" or state_payload.get("provider") != prov:
        resolved_mode = mode if mode in ("login", "connect") else "login"
        msg = urlencode(
            {
                "oauth_error": "Invalid or expired OAuth state. Please try again.",
                "mode": resolved_mode,
            }
        )
        return RedirectResponse(url=f"{frontend}/oauth/callback?{msg}")

    resolved_mode = state_payload.get("mode", "login")
    uid_str = state_payload.get("uid")

    try:
        identity = await _exchange_oauth_identity(prov, code)
    except Exception as exc:
        logger.warning("OAuth callback error for %s: %s", prov, exc)
        safe_label = OAUTH_LABELS.get(prov, prov.capitalize())
        msg = urlencode(
            {
                "oauth_error": f"{safe_label} authentication could not be completed. Please try again.",
                "mode": resolved_mode,
            }
        )
        return RedirectResponse(url=f"{frontend}/oauth/callback?{msg}")

    now = datetime.now(timezone.utc)

    # Resolve or create the DIA user Profile
    user: Optional[Profile] = None
    if resolved_mode == "connect" and uid_str:
        user = db.query(Profile).filter(Profile.id == UUID(uid_str)).first()
    else:
        email = (identity.get("email") or "").strip().lower()
        if not email:
            safe_label = OAUTH_LABELS.get(prov, prov.capitalize())
            msg = urlencode(
                {
                    "oauth_error": f"{safe_label} account did not return an email address.",
                    "mode": resolved_mode,
                }
            )
            return RedirectResponse(url=f"{frontend}/oauth/callback?{msg}")
        user = db.query(Profile).filter(func.lower(Profile.email) == email).first()
        if not user:
            user = Profile(
                email=email,
                password_hash=get_password_hash(secrets.token_urlsafe(24)),
                full_name=identity.get("full_name"),
                portfolio_public=True,
                allow_cloud_compiler=False,
                is_demo=False,
            )
            db.add(user)
            db.flush()
            _seed_starter_problem_for_user(db, user.id)
            db.commit()
            db.refresh(user)

    if not user:
        msg = urlencode({"oauth_error": "User not found", "mode": resolved_mode})
        return RedirectResponse(url=f"{frontend}/oauth/callback?{msg}")

    # Upsert verified PlatformConnection (social or codeforces)
    meta: Dict[str, Any] = {
        k: v
        for k, v in identity.items()
        if k not in ("email",) and v is not None
    }
    meta["verified_via"] = f"{OAUTH_LABELS[prov]} OAuth"

    existing = (
        db.query(PlatformConnection)
        .filter(PlatformConnection.user_id == user.id, PlatformConnection.platform == prov)
        .first()
    )
    if existing:
        existing.handle = identity["handle"]
        existing.is_verified = True
        existing.verified_at = now
        existing.last_synced_at = now
        existing.profile_metadata = meta
    else:
        db.add(
            PlatformConnection(
                user_id=user.id,
                platform=prov,
                handle=identity["handle"],
                is_verified=True,
                verification_token=f"OAUTH-{secrets.token_hex(4).upper()}",
                profile_metadata=meta,
                verified_at=now,
                last_synced_at=now,
            )
        )
    db.commit()

    # Automatically cross-verify linked coding handles (LeetCode / CodeChef / GFG) if GitHub/LinkedIn matches!
    auto_verified_count = auto_verify_coding_handles_via_socials(db, user.id)

    if resolved_mode == "connect":
        q = urlencode({"oauth_connected": prov, "auto_verified": str(auto_verified_count)})
        return RedirectResponse(url=f"{frontend}/oauth/callback?{q}")

    claims = {"sub": str(user.id), "email": user.email}
    jwt_token = create_access_token(data=claims)
    refresh_token = create_refresh_token(data=claims)
    q = urlencode({"token": jwt_token, "refresh_token": refresh_token, "provider": prov})
    # Deliver JWT in URL fragment so it never appears in server access logs or Referer headers
    return RedirectResponse(url=f"{frontend}/oauth/callback#{q}")
