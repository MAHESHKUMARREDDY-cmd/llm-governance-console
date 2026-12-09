"""Authentication and role checks for the local governance API.

Production deployments must set AUTH_ENABLED=true and provide distinct
ADMIN_AUTH_TOKEN and VIEWER_AUTH_TOKEN values through a secret manager.
Development is intentionally explicit: the repository launcher sets
AUTH_ENABLED=false for the local UI only.
"""

import hmac
import os
from typing import TypedDict

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer


class AuthenticatedUser(TypedDict):
    subject: str
    role: str


AUTH_ENABLED = os.getenv("AUTH_ENABLED", "true").lower() in {"1", "true", "yes", "on"}
ADMIN_AUTH_TOKEN = os.getenv("ADMIN_AUTH_TOKEN", "")
VIEWER_AUTH_TOKEN = os.getenv("VIEWER_AUTH_TOKEN", "")
bearer = HTTPBearer(auto_error=False)


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> AuthenticatedUser:
    if not AUTH_ENABLED:
        return {"subject": "local-development", "role": "admin"}
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Bearer authentication required")

    token = credentials.credentials
    if ADMIN_AUTH_TOKEN and hmac.compare_digest(token, ADMIN_AUTH_TOKEN):
        return {"subject": "admin-token", "role": "admin"}
    if VIEWER_AUTH_TOKEN and hmac.compare_digest(token, VIEWER_AUTH_TOKEN):
        return {"subject": "viewer-token", "role": "viewer"}
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid bearer token")


def require_admin(user: AuthenticatedUser = Depends(current_user)) -> AuthenticatedUser:
    if user["role"] != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Administrator role required")
    return user
