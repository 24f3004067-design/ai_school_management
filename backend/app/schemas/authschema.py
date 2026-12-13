from typing import Literal

from pydantic import AliasChoices, BaseModel, EmailStr, Field


class UserCreate(BaseModel):
    username: str = Field(
        validation_alias=AliasChoices("username", "name"),
        min_length=1,
        max_length=100,
    )
    email: EmailStr = Field(max_length=150)
    password: str = Field(min_length=8, max_length=128)
    role: Literal["admin", "teacher", "student"] = "student"
    
class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    id: int
    username: str
    email: EmailStr
    role: str

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class LogoutResponse(BaseModel):
    message: str