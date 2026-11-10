"""Authentication security — custom JWT verification (replaces Supabase Auth).

Verifies JWT tokens issued by our own /auth endpoints.
No Supabase Auth dependency — no rate limits.
"""

import logging
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.core.auth import extract_user_id_from_token

logger = logging.getLogger(__name__)

security = HTTPBearer()


async def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Verify a custom JWT and return the user ID."""
    token = credentials.credentials

    user_id = extract_user_id_from_token(token)
    if user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
        )
    return user_id
