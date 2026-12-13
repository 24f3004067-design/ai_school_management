from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from models.auth.authmodel import BlacklistedToken, User
from core.security import (
    hash_password,
    verify_password,
    create_access_token,
    verify_access_token
)


# Register user
def register_user(user, db: Session):
    existing_user = db.query(User).filter(
        User.email == user.email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Email already registered"
        )

    if db.query(User).filter(User.username == user.username).first():
        raise HTTPException(
            status_code=400,
            detail="Username already taken"
        )

    new_user = User(
        username=user.username,
        email=user.email,
        hashed_password=hash_password(user.password),
        role=user.role
    )

    db.add(new_user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Username or email already registered"
        )
    except SQLAlchemyError:
        # Any other DB error: undo the failed transaction so the
        # session is clean, then let FastAPI return a 500.
        db.rollback()
        raise
    db.refresh(new_user)

    return new_user


# Login user
def login_user(user, db: Session):
    db_user = db.query(User).filter(
        User.email == user.email
    ).first()

    if not db_user or not verify_password(
        user.password,
        db_user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    token = create_access_token({
        "sub": str(db_user.id)
    })

    return {
        "access_token": token,
        "token_type": "bearer"
    }


# Logout user
def logout_user(token: str, db: Session):
    payload = verify_access_token(token)

    existing_token = db.query(BlacklistedToken).filter(
        BlacklistedToken.token == token
    ).first()
    
    if existing_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has already been invalidated"
        )

    exp = payload.get("exp")
    expires_at = (
        datetime.fromtimestamp(exp, tz=timezone.utc)
        if exp is not None
        else datetime.now(timezone.utc)
    )

    blacklisted_token = BlacklistedToken(
        token=token,
        expires_at=expires_at
    )
    db.add(blacklisted_token)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has already been invalidated"
        )

    return {"message": "Logged out successfully"}