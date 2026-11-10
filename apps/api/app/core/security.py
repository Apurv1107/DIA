import logging
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
from app.core.config import settings

logger = logging.getLogger(__name__)

security = HTTPBearer()


async def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Verify a Supabase Auth JWT and return the user ID."""
    token = credentials.credentials

    if not settings.SUPABASE_JWT_SECRET:
        # Development fallback: decode without signature verification.
        # NOT secure for production — add SUPABASE_JWT_SECRET to .env for production.
        logger.warning(
            "SUPABASE_JWT_SECRET is not set. JWT signature verification is skipped "
            "(development-only fallback)."
        )
        try:
            payload = jwt.decode(
                token,
                key="",
                options={"verify_signature": False},
            )
        except JWTError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication token",
            )
    else:
        try:
            payload = jwt.decode(
                token,
                settings.SUPABASE_JWT_SECRET,
                algorithms=["HS256"],
                audience="authenticated",
            )
        except JWTError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired authentication token",
            )

    user_id: str = payload.get("sub")
    if user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token",
        )
    return user_id
