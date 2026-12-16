"""Custom JWT authentication & token revocation helpers.

Handles:
- Password hashing with bcrypt
- Access & refresh JWT creation and verification with JTI revocation support
"""

import logging
import secrets
import threading
from collections import OrderedDict
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import bcrypt
from jose import JWTError, jwt

from app.core.config import settings, validate_jwt_secret

logger = logging.getLogger(__name__)

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # Web compatibility; mobile uses 15m + refresh
REFRESH_TOKEN_EXPIRE_DAYS = 30

_REVOKED_LOCK = threading.Lock()
_REVOKED_JTIS: "OrderedDict[str, float]" = OrderedDict()
_MAX_REVOKED_JTIS = 20_000


def get_secret_key() -> str:
    """Get validated JWT secret key from application settings."""
    return validate_jwt_secret()


def get_password_hash(password: str) -> str:
    """Hash a password using bcrypt."""
    password_bytes = password.encode("utf-8")
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password_bytes, salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain password against a bcrypt hash."""
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8"),
        )
    except ValueError:
        return False


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Create a JWT access token carrying a unique JTI."""
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    expire = now + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.setdefault("jti", secrets.token_hex(12))
    to_encode.update({"exp": expire, "iat": now})
    return jwt.encode(to_encode, get_secret_key(), algorithm=ALGORITHM)


def create_refresh_token(data: dict) -> str:
    """Create a 30-day refresh token scoped to token renewal."""
    return create_access_token(
        {**data, "purpose": "refresh"},
        expires_delta=timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS),
    )


def revoke_token(token: str, db: Any = None) -> None:
    """Revoke a JWT by recording its JTI in memory and persistent DB store."""
    if not token:
        return
    try:
        payload = jwt.decode(token, get_secret_key(), algorithms=[ALGORITHM])
    except JWTError:
        return
    jti = payload.get("jti")
    if not isinstance(jti, str) or not jti:
        return
    exp = float(payload.get("exp") or 0)
    with _REVOKED_LOCK:
        _REVOKED_JTIS[jti] = exp
        _REVOKED_JTIS.move_to_end(jti)
        while len(_REVOKED_JTIS) > _MAX_REVOKED_JTIS:
            _REVOKED_JTIS.popitem(last=False)

    # Persist revocation to PostgreSQL so logouts survive worker restarts
    try:
        from app.database.session import SessionLocal
        from app.models.revoked_token import RevokedToken

        session = db if db is not None else (SessionLocal() if SessionLocal is not None else None)
        if session is None:
            return
        owns_session = db is None
        try:
            expires_dt = (
                datetime.fromtimestamp(exp, tz=timezone.utc)
                if exp > 0
                else datetime.now(timezone.utc) + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
            )
            now_dt = datetime.now(timezone.utc)
            session.query(RevokedToken).filter(RevokedToken.expires_at < now_dt).delete(synchronize_session=False)
            if not session.query(RevokedToken).filter(RevokedToken.jti == jti).first():
                session.add(RevokedToken(jti=jti, expires_at=expires_dt))
            session.commit()
        finally:
            if owns_session:
                session.close()
    except Exception as exc:
        logger.debug("Persistent token revocation skipped/unavailable: %s", exc)


def is_jti_revoked(jti: Optional[str], db: Any = None) -> bool:
    if not jti:
        return False
    now_ts = datetime.now(timezone.utc).timestamp()
    with _REVOKED_LOCK:
        exp = _REVOKED_JTIS.get(jti)
        if exp is not None:
            if exp and exp < now_ts:
                _REVOKED_JTIS.pop(jti, None)
                return False
            return True

    # Fallback check in persistent PostgreSQL store
    try:
        from app.database.session import SessionLocal
        from app.models.revoked_token import RevokedToken

        session = db if db is not None else (SessionLocal() if SessionLocal is not None else None)
        if session is None:
            return False
        owns_session = db is None
        try:
            rec = session.query(RevokedToken).filter(RevokedToken.jti == jti).first()
            if rec is None:
                return False
            rec_exp = rec.expires_at.timestamp() if rec.expires_at else 0.0
            if rec_exp and rec_exp < now_ts:
                return False
            with _REVOKED_LOCK:
                _REVOKED_JTIS[jti] = rec_exp
                _REVOKED_JTIS.move_to_end(jti)
            return True
        finally:
            if owns_session:
                session.close()
    except Exception as exc:
        logger.debug("Persistent token revocation check skipped: %s", exc)
        return False


def verify_token(token: str) -> Optional[dict]:
    """Verify and decode a non-revoked JWT token. Returns payload dict or None."""
    try:
        payload = jwt.decode(token, get_secret_key(), algorithms=[ALGORITHM])
        if is_jti_revoked(payload.get("jti")):
            return None
        return payload
    except JWTError:
        return None


def verify_refresh_token(token: str) -> Optional[dict]:
    """Verify a refresh token specifically (must carry purpose='refresh')."""
    payload = verify_token(token)
    if not payload or payload.get("purpose") != "refresh":
        return None
    return payload


def extract_user_id_from_token(token: str) -> Optional[str]:
    """Extract user ID (sub claim) from a valid access JWT token."""
    payload = verify_token(token)
    if payload is None or payload.get("purpose") in ("refresh", "oauth_state"):
        return None
    return payload.get("sub")
