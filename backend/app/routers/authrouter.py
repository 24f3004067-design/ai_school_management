from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from core.security import get_bearer_token
from database import get_db
from schemas.authschema import (
    LogoutResponse,
    TokenResponse,
    UserCreate,
    UserLogin,
    UserResponse,
)
from services.auth_service import login_user, logout_user, register_user


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


@router.post("/register", response_model=UserResponse, status_code=201)
def register(user: UserCreate, db: Session = Depends(get_db)):
    return register_user(user, db)


@router.post("/login", response_model=TokenResponse)
def login(user: UserLogin, db: Session = Depends(get_db)):
    return login_user(user, db)


@router.post("/logout", response_model=LogoutResponse)
def logout(
    token: str = Depends(get_bearer_token),
    db: Session = Depends(get_db),
):
    return logout_user(token, db)