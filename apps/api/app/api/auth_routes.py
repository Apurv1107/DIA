"""Authentication routes — custom JWT auth (replaces Supabase Auth).

Endpoints:
- POST /api/v1/auth/register — Register a new user
- POST /api/v1/auth/login — Login and get JWT access token
- POST /api/v1/auth/logout — Logout (client-side token removal)
- GET /api/v1/auth/me — Get current user info
"""

from typing import Any
from fastapi import APIRouter, HTTPException, status, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr, Field
from datetime import timedelta

from app.api.deps import DbSession, CurrentUser
from app.core.auth import (
    get_password_hash,
    verify_password,
    create_access_token,
    ACCESS_TOKEN_EXPIRE_MINUTES,
)
from app.core.config import settings
from app.models import Profile

router = APIRouter(prefix="/auth", tags=["authentication"])

# Precomputed dummy bcrypt hash to make missing-user login timing indistinguishable
_DUMMY_BCRYPT_HASH = get_password_hash("dia-constant-time-dummy-secret")


class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=72)
    full_name: str | None = None


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=72)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    email: str
    full_name: str | None = None


class UserResponse(BaseModel):
    id: str
    email: str
    full_name: str | None = None
    created_at: str


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(user_in: UserRegister, db: DbSession) -> Any:
    """Register a new user with email and password."""
    normalized_email = user_in.email.strip().lower()
    # Check if user already exists (case-insensitive)
    existing = db.query(Profile).filter(func.lower(Profile.email) == normalized_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    # Create new user
    hashed_password = get_password_hash(user_in.password)
    new_user = Profile(
        email=normalized_email,
        password_hash=hashed_password,
        full_name=user_in.full_name.strip() if user_in.full_name else None,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    # Create access token
    access_token = create_access_token(
        data={"sub": str(new_user.id), "email": new_user.email}
    )

    return TokenResponse(
        access_token=access_token,
        user_id=str(new_user.id),
        email=new_user.email,
        full_name=new_user.full_name,
    )


@router.post("/login", response_model=TokenResponse)
async def login(user_in: UserLogin, db: DbSession) -> Any:
    """Login with email and password, returns JWT access token."""
    normalized_email = user_in.email.strip().lower()
    user = db.query(Profile).filter(func.lower(Profile.email) == normalized_email).first()
    if not user:
        verify_password(user_in.password, _DUMMY_BCRYPT_HASH)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )

    if not verify_password(user_in.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )

    # Create access token
    access_token = create_access_token(
        data={"sub": str(user.id), "email": user.email}
    )

    return TokenResponse(
        access_token=access_token,
        user_id=str(user.id),
        email=user.email,
        full_name=user.full_name,
    )


@router.post("/logout", status_code=status.HTTP_200_OK)
async def logout() -> dict:
    """Logout — client-side just removes the token. Returns success."""
    return {"message": "Successfully logged out"}


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(current_user: CurrentUser, db: DbSession) -> Any:
    """Get current authenticated user info."""
    user = db.query(Profile).filter(Profile.id == current_user).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    return UserResponse(
        id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        created_at=user.created_at.isoformat() if user.created_at else "",
    )
