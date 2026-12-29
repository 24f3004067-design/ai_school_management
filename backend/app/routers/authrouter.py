from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.core.security import get_bearer_token, get_current_user
from app.models.authmodel import User
from app.database import get_db
from app.schemas.authschema import (
    LogoutResponse,
    TokenResponse,
    UserCreate,
    UserLogin,
    UserResponse,
)
from app.services.auth_service import login_user, logout_user, register_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


# Register endpoint
@router.post("/register", response_model=UserResponse, status_code=201)
def register(user: UserCreate, db: Session = Depends(get_db)):
    return register_user(user, db)


# Login endpoint
@router.post("/login", response_model=TokenResponse)
def login(user: UserLogin, db: Session = Depends(get_db)):
    return login_user(user, db)


# Current logged-in user endpoint
@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)):
    return current_user


# Logout endpoint
@router.post("/logout", response_model=LogoutResponse)
def logout(
    token: str = Depends(get_bearer_token),
):
    return logout_user(token)
