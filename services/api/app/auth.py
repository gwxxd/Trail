from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from enum import Enum

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel


class Role(str, Enum):
    teacher = "teacher"
    student = "student"
    admin = "admin"


class LoginRequest(BaseModel):
    email: str
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: Role


class UserInfo(BaseModel):
    email: str
    name: str
    role: Role


class UserRecord(UserInfo):
    password: str


# Demo users for MVP stage; switch to DB + hashed passwords later.
USERS: dict[str, UserRecord] = {
    "teacher@edumind.local": UserRecord(
        email="teacher@edumind.local",
        name="Demo Teacher",
        role=Role.teacher,
        password="teacher123",
    ),
    "student@edumind.local": UserRecord(
        email="student@edumind.local",
        name="Demo Student",
        role=Role.student,
        password="student123",
    ),
    "admin@edumind.local": UserRecord(
        email="admin@edumind.local",
        name="Demo Admin",
        role=Role.admin,
        password="admin123",
    ),
}

_security = HTTPBearer(auto_error=True)
JWT_SECRET = os.getenv("JWT_SECRET", "change-this-in-production")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "120"))


def authenticate_user(email: str, password: str) -> UserInfo | None:
    user = USERS.get(email)
    if not user or user.password != password:
        return None
    return UserInfo(email=user.email, name=user.name, role=user.role)


def create_access_token(user: UserInfo) -> str:
    now = datetime.now(tz=timezone.utc)
    payload = {
        "sub": user.email,
        "name": user.name,
        "role": user.role.value,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=JWT_EXPIRE_MINUTES)).timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(_security),
) -> UserInfo:
    token = credentials.credentials
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        role = Role(payload["role"])
        return UserInfo(email=payload["sub"], name=payload.get("name", ""), role=role)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        ) from exc


def require_roles(*allowed_roles: Role):
    def _checker(user: UserInfo = Depends(get_current_user)) -> UserInfo:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient role permissions",
            )
        return user

    return _checker
