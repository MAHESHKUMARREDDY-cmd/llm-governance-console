"""Authentication, tiered RBAC, and partner-audience checks.

Zero-disruption compatibility contract (preserved from the original module):

* ``AUTH_ENABLED=false`` still yields a single local-development ``admin``.
* ``ADMIN_AUTH_TOKEN`` still yields ``role="admin"`` and
  ``VIEWER_AUTH_TOKEN`` still yields ``role="viewer"``.
* ``current_user`` still returns a dict with ``subject`` and ``role`` keys,
  and ``require_admin`` still exists for legacy callers.

On top of that legacy surface this module adds:

* a five-tier internal hierarchy (Global Admin, Super Admin, System Admin,
  Standard Admin, Standard User) mapped to a granular permission catalog;
* optional per-tier bearer tokens (``GLOBAL_ADMIN_AUTH_TOKEN``,
  ``SUPER_ADMIN_AUTH_TOKEN``, ``SYSTEM_ADMIN_AUTH_TOKEN``,
  ``STANDARD_ADMIN_AUTH_TOKEN``, ``STANDARD_USER_AUTH_TOKEN``) so a tier can
  be exercised before an OIDC provider is wired in;
* a partner audience (``PARTNER_AUTH_TOKEN``) whose permissions are disjoint
  from every internal permission, enforced by :func:`enforce_audience`;
* OIDC bearer verification against the provider JWKS (RS256, issuer,
  audience, expiry) via :func:`verify_oidc_token`, with claim-to-tier
  mapping in :func:`identity_from_oidc_claims`. Configure with
  ``OIDC_ISSUER``/``OIDC_JWKS_URL`` plus ``OIDC_AUDIENCE`` and optionally
  ``OIDC_PARTNER_AUDIENCE``; static tokens keep working alongside it.

Production deployments must set ``AUTH_ENABLED=true`` and provide distinct
tokens through a secret manager. ``AUTH_ENABLED=false`` is for the local UI
only and bypasses audience separation, exactly as it bypassed authentication
before RBAC existed.
"""

import base64
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import string
import threading
import time
import urllib.request
import time
from typing import TypedDict

import httpx
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer


class AuthenticatedUser(TypedDict):
    subject: str
    role: str
    tier: str | None
    permissions: list[str]
    scopes: dict
    audience: str  # "internal" | "partner"
    tenant_id: int | None
    email: str | None


AUTH_ENABLED = os.getenv("AUTH_ENABLED", "true").lower() in {"1", "true", "yes", "on"}
ADMIN_AUTH_TOKEN = os.getenv("ADMIN_AUTH_TOKEN", "")
VIEWER_AUTH_TOKEN = os.getenv("VIEWER_AUTH_TOKEN", "")
GLOBAL_ADMIN_AUTH_TOKEN = os.getenv("GLOBAL_ADMIN_AUTH_TOKEN", "")
SUPER_ADMIN_AUTH_TOKEN = os.getenv("SUPER_ADMIN_AUTH_TOKEN", "")
SYSTEM_ADMIN_AUTH_TOKEN = os.getenv("SYSTEM_ADMIN_AUTH_TOKEN", "")
STANDARD_ADMIN_AUTH_TOKEN = os.getenv("STANDARD_ADMIN_AUTH_TOKEN", "")
STANDARD_USER_AUTH_TOKEN = os.getenv("STANDARD_USER_AUTH_TOKEN", "")
PARTNER_AUTH_TOKEN = os.getenv("PARTNER_AUTH_TOKEN", "")
bearer = HTTPBearer(auto_error=False)

# OIDC transport configuration. When OIDC_ISSUER (or OIDC_JWKS_URL) and at
# least one audience are configured, JWT bearer tokens are verified against
# the provider JWKS (RS256) before claim mapping. Static tokens keep working
# in the same deployment, so this is additive, not a flag-day cutover.
OIDC_ISSUER = os.getenv("OIDC_ISSUER", "").rstrip("/")
OIDC_AUDIENCE = os.getenv("OIDC_AUDIENCE", "")
OIDC_PARTNER_AUDIENCE = os.getenv("OIDC_PARTNER_AUDIENCE", "")
OIDC_JWKS_URL = os.getenv("OIDC_JWKS_URL", "")
OIDC_ROLES_CLAIM = os.getenv("OIDC_ROLES_CLAIM", "roles")
OIDC_JWKS_CACHE_TTL = int(os.getenv("OIDC_JWKS_CACHE_TTL", "300"))
OIDC_CLOCK_SKEW_SECONDS = int(os.getenv("OIDC_CLOCK_SKEW_SECONDS", "60"))
_oidc_jwks_cache: dict = {"keys": [], "fetched_at": 0.0}

# ---------------------------------------------------------------------------
# Permission catalog
# ---------------------------------------------------------------------------

INTERNAL_PERMISSIONS = [
    "identity.read",
    "identity.manage",
    "access.grant",
    "access.revoke",
    "org.read",
    "org.manage",
    "tenant.manage",
    "system.read",
    "system.configure",
    "infrastructure.read",
    "infrastructure.manage",
    "infrastructure.operate",
    "inventory.read",
    "inventory.manage",
    "governance.read",
    "governance.manage",
    "subscription.read",
    "subscription.manage",
    "assignment.manage",
    "usage.read",
    "budget.read",
    "api_key.metadata.read",
    "api_key.metadata.manage",
    "audit.read",
    "backup.manage",
    "backup.restore",
    "incident.contain",
]

PARTNER_PERMISSIONS = [
    "tenant.read",
    "tenant.settings.manage",
    "tenant.members.manage",
    "tenant.inventory.read",
    "tenant.operate",
    "tenant.usage.read",
    "tenant.api_key.request",
    "tenant.audit.read",
]

# Tier rank is used only to stop a caller granting a tier at or above their
# own. It does NOT imply permission inheritance between tiers: System Admin
# is not a Super Admin, and vice versa.
TIER_RANK = {
    "global_admin": 50,
    "super_admin": 40,
    "system_admin": 30,
    "standard_admin": 20,
    "standard_user": 10,
}

ROLE_PERMISSIONS: dict[str, list[str]] = {
    "global_admin": list(INTERNAL_PERMISSIONS),
    "super_admin": [
        "identity.read", "identity.manage", "access.grant", "access.revoke",
        "org.read", "org.manage",
        "system.read",
        "infrastructure.read",
        "inventory.read", "inventory.manage",
        "governance.read", "governance.manage",
        "subscription.read", "subscription.manage", "assignment.manage",
        "usage.read", "budget.read",
        "api_key.metadata.read", "api_key.metadata.manage",
        "audit.read",
    ],
    "system_admin": [
        "system.read", "system.configure",
        "infrastructure.read", "infrastructure.manage", "infrastructure.operate",
        "inventory.read", "inventory.manage",
        "governance.read",
        "subscription.read",
        "usage.read",
        "audit.read",
        "backup.manage", "backup.restore",
        "incident.contain",
    ],
    "standard_admin": [
        "identity.read",
        "infrastructure.read", "infrastructure.operate",
        "inventory.read", "inventory.manage",
        "governance.read", "governance.manage",
        "subscription.read", "subscription.manage", "assignment.manage",
        "usage.read",
        "api_key.metadata.read", "api_key.metadata.manage",
    ],
    "standard_user": [
        "system.read",
        "infrastructure.read",
        "inventory.read",
        "governance.read",
        "subscription.read",
        "usage.read",
        "api_key.metadata.read",
    ],
}

PARTNER_ROLE_PERMISSIONS: dict[str, list[str]] = {
    "tenant_owner": list(PARTNER_PERMISSIONS),
    "tenant_admin": [
        "tenant.read", "tenant.settings.manage", "tenant.members.manage",
        "tenant.inventory.read", "tenant.usage.read", "tenant.api_key.request",
        "tenant.audit.read",
    ],
    "tenant_operator": ["tenant.read", "tenant.inventory.read", "tenant.operate", "tenant.usage.read"],
    "tenant_analyst": ["tenant.read", "tenant.inventory.read", "tenant.usage.read", "tenant.audit.read"],
    "tenant_viewer": ["tenant.read", "tenant.inventory.read", "tenant.usage.read"],
}

TIER_TOKENS = [
    ("global_admin", "global-admin-token"),
    ("super_admin", "super-admin-token"),
    ("system_admin", "system-admin-token"),
    ("standard_admin", "standard-admin-token"),
    ("standard_user", "standard-user-token"),
]

_TIER_TOKEN_ENV = {
    "global_admin": "GLOBAL_ADMIN_AUTH_TOKEN",
    "super_admin": "SUPER_ADMIN_AUTH_TOKEN",
    "system_admin": "SYSTEM_ADMIN_AUTH_TOKEN",
    "standard_admin": "STANDARD_ADMIN_AUTH_TOKEN",
    "standard_user": "STANDARD_USER_AUTH_TOKEN",
}


def _tier_token(tier: str) -> str:
    # Resolved through globals() so tests/deployments can rotate values
    # without re-importing the module.
    return globals().get(_TIER_TOKEN_ENV[tier], "") or ""


def _identity(subject: str, role: str, tier: str | None, audience: str,
              permissions: list[str], scopes: dict | None = None,
              email: str | None = None) -> AuthenticatedUser:
    return {
        "subject": subject,
        "role": role,
        "tier": tier,
        "permissions": list(permissions),
        "scopes": scopes or {"scope": "global" if tier == "global_admin" else "assigned"},
        "audience": audience,
        "tenant_id": None,
        "email": email,
    }


def has_permission(user: AuthenticatedUser, permission: str) -> bool:
    return permission in (user.get("permissions") or [])


def identity_from_oidc_claims(claims: dict, audience: str = "internal") -> AuthenticatedUser:
    """Map *validated* OIDC claims to an identity for one audience.

    Signature/issuer/audience/expiry validation happens in
    :func:`verify_oidc_token` before this is called. The roles claim
    (``OIDC_ROLES_CLAIM``, default ``roles``, plus ``groups``) is matched
    against known tier names; the highest-ranked mapped tier wins.
    Unknown/missing roles fall back to Standard User so a valid sign-in
    never silently becomes an admin. Partner-audience claims never map to
    internal tiers.
    """
    subject = str(claims.get("sub") or "")
    if not subject:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="OIDC subject missing")
    email = claims.get("email")
    email = str(email) if email else None
    if audience == "partner":
        return _identity(subject, "partner", None, "partner", PARTNER_PERMISSIONS, email=email)
    def _as_names(value) -> set[str]:
        if isinstance(value, str):
            return {value}
        if isinstance(value, (list, tuple, set)):
            return {item for item in value if isinstance(item, str)}
        return set()

    presented = _as_names(claims.get(OIDC_ROLES_CLAIM)) | _as_names(claims.get("groups"))
    tier = "standard_user"
    for candidate in ROLE_PERMISSIONS:
        if candidate in presented and TIER_RANK[candidate] > TIER_RANK[tier]:
            tier = candidate
    return _identity(subject, tier, tier, "internal", ROLE_PERMISSIONS[tier], email=email)


# ---------------------------------------------------------------------------
# OIDC JWT verification against provider JWKS (RS256)
# ---------------------------------------------------------------------------

def _oidc_configured() -> bool:
    return bool((OIDC_ISSUER or OIDC_JWKS_URL) and (OIDC_AUDIENCE or OIDC_PARTNER_AUDIENCE))


def _jwks_url() -> str:
    return OIDC_JWKS_URL or f"{OIDC_ISSUER}/.well-known/jwks.json"


def _fetch_jwks(url: str) -> list:
    try:
        response = httpx.get(url, timeout=5)
        response.raise_for_status()
        keys = response.json().get("keys", [])
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                            detail=f"OIDC JWKS unavailable: {exc}") from exc
    if not isinstance(keys, list) or not keys:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="OIDC JWKS has no keys")
    return keys


def _get_jwk(kid: str) -> dict:
    now = time.time()
    cache = _oidc_jwks_cache
    fresh = cache["keys"] and (now - cache["fetched_at"]) < OIDC_JWKS_CACHE_TTL
    match = next((k for k in cache["keys"] if k.get("kid") == kid), None) if fresh else None
    if match is None:
        # Unknown kid or stale cache: refetch once (covers key rotation).
        cache["keys"] = _fetch_jwks(_jwks_url())
        cache["fetched_at"] = now
        match = next((k for k in cache["keys"] if k.get("kid") == kid), None)
    if match is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="OIDC signing key not found")
    return match


def _b64url_decode(segment: str) -> bytes:
    return base64.urlsafe_b64decode(segment + "=" * (-len(segment) % 4))


def _verify_rs256(signing_input: bytes, signature: bytes, jwk: dict) -> None:
    if jwk.get("kty") != "RSA":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="OIDC key is not RSA")
    try:
        numbers = rsa.RSAPublicNumbers(
            e=int.from_bytes(_b64url_decode(jwk["e"]), "big"),
            n=int.from_bytes(_b64url_decode(jwk["n"]), "big"),
        )
        numbers.public_key().verify(signature, signing_input, padding.PKCS1v15(), hashes.SHA256())
    except InvalidSignature as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                            detail="OIDC token signature invalid") from exc
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                            detail="OIDC signing key malformed") from exc


def verify_oidc_token(token: str) -> tuple[dict, str]:
    """Verify a JWT against the configured JWKS; return (claims, audience).

    Fails closed: malformed tokens, unknown kids, bad signatures, wrong
    issuer, wrong audience, and expired/not-yet-valid tokens are all 401.
    Only RS256 is accepted — ``alg=none`` and HMAC algorithms are rejected
    before any key lookup.
    """
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Malformed OIDC token")
    try:
        header = json.loads(_b64url_decode(parts[0]))
        claims = json.loads(_b64url_decode(parts[1]))
        signature = _b64url_decode(parts[2])
    except (ValueError, UnicodeDecodeError) as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                            detail="Malformed OIDC token") from exc
    if not isinstance(header, dict) or not isinstance(claims, dict):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Malformed OIDC token")
    if header.get("alg") != "RS256":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                            detail="OIDC token alg not allowed")
    jwk = _get_jwk(str(header.get("kid") or ""))
    _verify_rs256(f"{parts[0]}.{parts[1]}".encode(), signature, jwk)

    now = int(time.time())
    exp = claims.get("exp")
    if not isinstance(exp, (int, float)) or exp < now - OIDC_CLOCK_SKEW_SECONDS:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="OIDC token expired")
    nbf = claims.get("nbf")
    if isinstance(nbf, (int, float)) and nbf > now + OIDC_CLOCK_SKEW_SECONDS:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="OIDC token not yet valid")
    if OIDC_ISSUER and claims.get("iss") != OIDC_ISSUER:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="OIDC issuer mismatch")
    audiences = claims.get("aud")
    audiences = [audiences] if isinstance(audiences, str) else list(audiences or [])
    if OIDC_PARTNER_AUDIENCE and OIDC_PARTNER_AUDIENCE in audiences:
        return claims, "partner"
    if OIDC_AUDIENCE and OIDC_AUDIENCE in audiences:
        return claims, "internal"
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="OIDC audience mismatch")


# --- Local username/password login tokens ---------------------------------
# Realistic local sign-in without an external IdP: POST /api/auth/login
# verifies a PBKDF2-hashed user password and issues an HMAC-signed bearer
# token carrying the resolved tier/audience. Verification recomputes
# permissions from the tier, so token contents never grant more than the
# current catalog. Production should prefer OIDC (above) and set a strong
# AUTH_TOKEN_SECRET from a secret manager.

LOGIN_PATH = "/api/auth/login"
REGISTER_PATH = "/api/auth/register"
ENROLL_PATH = "/api/auth/enroll"
OTP_REQUEST_PATH = "/api/auth/otp-request"
OTP_VERIFY_PATH = "/api/auth/otp-verify"
PASSWORD_RESET_REQUEST_PATH = "/api/auth/password-reset-request"
PASSWORD_RESET_CONFIRM_PATH = "/api/auth/password-reset-confirm"
HEALTH_PATH = "/api/health"

AUTH_TOKEN_SECRET = os.getenv("AUTH_TOKEN_SECRET", "")
AUTH_TOKEN_TTL_SECONDS = int(os.getenv("AUTH_TOKEN_TTL_SECONDS", "28800") or "28800")

_PBKDF2_ITERATIONS = 390_000


_EPHEMERAL_TOKEN_SECRET = secrets.token_urlsafe(48)


def _token_secret() -> str:
    # No hard-coded fallback: a publicly known signing key would let anyone
    # forge login tokens. Without a configured secret, use a random
    # per-process key (tokens then do not survive a restart).
    return AUTH_TOKEN_SECRET or os.getenv("LLM_SECRET_KEY", "") or _EPHEMERAL_TOKEN_SECRET


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, _PBKDF2_ITERATIONS)
    return (
        f"pbkdf2_sha256${_PBKDF2_ITERATIONS}$"
        f"{base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"
    )


def verify_password(password: str, stored: str | None) -> bool:
    if not password or not stored:
        return False
    try:
        scheme, iterations, salt_b64, digest_b64 = stored.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        expected = base64.b64decode(digest_b64)
        if not 1 <= int(iterations) <= 5_000_000:
            return False
        candidate = hashlib.pbkdf2_hmac(
            "sha256", password.encode(), base64.b64decode(salt_b64), int(iterations)
        )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(candidate, expected)


# ---------------------------------------------------------------------------
# Password complexity policy
# ---------------------------------------------------------------------------

PASSWORD_MIN_LENGTH = int(os.getenv("PASSWORD_MIN_LENGTH", "12"))
PASSWORD_REQUIRE_UPPER = os.getenv("PASSWORD_REQUIRE_UPPER", "true").lower() in {"1", "true", "yes", "on"}
PASSWORD_REQUIRE_LOWER = os.getenv("PASSWORD_REQUIRE_LOWER", "true").lower() in {"1", "true", "yes", "on"}
PASSWORD_REQUIRE_DIGIT = os.getenv("PASSWORD_REQUIRE_DIGIT", "true").lower() in {"1", "true", "yes", "on"}
PASSWORD_REQUIRE_SPECIAL = os.getenv("PASSWORD_REQUIRE_SPECIAL", "true").lower() in {"1", "true", "yes", "on"}
PASSWORD_HISTORY_COUNT = int(os.getenv("PASSWORD_HISTORY_COUNT", "3"))


def validate_password_complexity(password: str) -> str | None:
    """Return an error message if the password fails complexity policy, else None."""
    if len(password) < PASSWORD_MIN_LENGTH:
        return f"Password must be at least {PASSWORD_MIN_LENGTH} characters long."
    if PASSWORD_REQUIRE_UPPER and not re.search(r"[A-Z]", password):
        return "Password must contain at least one uppercase letter (A-Z)."
    if PASSWORD_REQUIRE_LOWER and not re.search(r"[a-z]", password):
        return "Password must contain at least one lowercase letter (a-z)."
    if PASSWORD_REQUIRE_DIGIT and not re.search(r"[0-9]", password):
        return "Password must contain at least one digit (0-9)."
    if PASSWORD_REQUIRE_SPECIAL and not re.search(r"[^A-Za-z0-9]", password):
        return "Password must contain at least one special character (e.g. !@#$%^&*)."
    return None


# Common weak passwords to reject.
_COMMON_PASSWORDS = {
    "password", "password123", "admin", "admin123", "letmein", "welcome",
    "monkey", "dragon", "master", "qwerty123", "login", "access",
    "changeme", "guest", "user", "root", "test123",
}


def validate_password_not_common(password: str) -> str | None:
    """Return an error message if the password is a common weak password."""
    if password.lower() in _COMMON_PASSWORDS:
        return "This password is too common. Please choose a less guessable password."
    return None


def validate_password_full(password: str) -> str | None:
    """Run all password policy checks. Returns error message or None."""
    err = validate_password_complexity(password)
    if err:
        return err
    return validate_password_not_common(password)


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _b64url_decode(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


# Per-user token revocation. This module must not import the app, so the app
# installs a resolver that maps an account email to its current token version
# (or None when the account is unknown or inactive). A token whose ``tv`` claim
# does not match is rejected, which is how a password reset, a role change or
# an incident kills tokens that were already issued.
_token_version_resolver = None


def set_token_version_resolver(resolver) -> None:
    """Install the callback used to check a login token's per-user version."""
    global _token_version_resolver
    _token_version_resolver = resolver


def issue_login_token(user: AuthenticatedUser, token_version: int = 0) -> str:
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": user["subject"],
        "email": user.get("email"),
        "role": user["role"],
        "tier": user.get("tier"),
        "aud": user["audience"],
        "tv": int(token_version),
        "iat": now,
        "exp": now + AUTH_TOKEN_TTL_SECONDS,
    }
    signing_input = (
        f"{_b64url_encode(json.dumps(header, separators=(',', ':')).encode())}."
        f"{_b64url_encode(json.dumps(payload, separators=(',', ':')).encode())}"
    )
    signature = hmac.new(_token_secret().encode(), signing_input.encode(), hashlib.sha256).digest()
    return f"{signing_input}.{_b64url_encode(signature)}"


def verify_login_token(token: str) -> AuthenticatedUser | None:
    try:
        header_b64, payload_b64, signature_b64 = token.split(".")
        header = json.loads(_b64url_decode(header_b64))
        if header.get("alg") != "HS256":
            return None
        signing_input = f"{header_b64}.{payload_b64}"
        expected = hmac.new(_token_secret().encode(), signing_input.encode(), hashlib.sha256).digest()
        provided = _b64url_decode(signature_b64)
        # Require canonical Base64URL to reject alternate final characters that
        # decode to the same bytes due to unused padding bits.
        if _b64url_encode(provided) != signature_b64 or not hmac.compare_digest(expected, provided):
            return None
        payload = json.loads(_b64url_decode(payload_b64))
        # Pre-auth (OTP step) tokens are signed with the same key and must
        # never be accepted as a full login token.
        if payload.get("type") == "pre_auth":
            return None
        if int(payload.get("exp", 0)) < int(time.time()) - 30:
            return None
        if _token_version_resolver is not None:
            presented = payload.get("tv")
            current = _token_version_resolver(payload.get("email") or payload.get("sub"))
            if not isinstance(presented, int) or presented != current:
                return None
        audience = payload.get("aud")
        tier = payload.get("tier")
        if audience == "partner":
            permissions = list(PARTNER_PERMISSIONS)
            tier = None
        elif audience == "internal" and tier in ROLE_PERMISSIONS:
            permissions = ROLE_PERMISSIONS[tier]
        else:
            return None
        return _identity(
            str(payload["sub"]), str(payload.get("role") or tier or "partner"),
            tier, audience, permissions, email=payload.get("email"),
        )
    except (AttributeError, KeyError, TypeError, ValueError):
        return None


logger = logging.getLogger("app.security")
SECURITY_ALERT_WEBHOOK_URL = os.getenv("SECURITY_ALERT_WEBHOOK_URL", "").strip()
SECURITY_ALERT_MIN_INTERVAL_SECONDS = int(os.getenv("SECURITY_ALERT_MIN_INTERVAL_SECONDS", "60"))

_alert_lock = threading.Lock()
_last_alert_at: dict[str, float] = {}


def security_alert(event: str, detail: str, request: Request | None = None) -> None:
    """Report a rejected or throttled request.

    Always writes one WARNING line, so a log pipeline can raise an alert on
    repeated 401/403/429 responses. When ``SECURITY_ALERT_WEBHOOK_URL`` is
    set, it also POSTs a small JSON body to that URL, at most once per
    event/detail pair per ``SECURITY_ALERT_MIN_INTERVAL_SECONDS`` so a burst
    of guesses cannot flood the receiver. Delivery is best effort and never
    blocks the request.
    """
    client = "unknown"
    path = "-"
    if request is not None:
        client = getattr(getattr(request, "client", None), "host", "unknown") or "unknown"
        path = request.url.path
    logger.warning(
        "security_alert event=%s detail=%s path=%s client=%s", event, detail, path, client
    )
    if not SECURITY_ALERT_WEBHOOK_URL:
        return
    key = f"{event}|{detail}"
    now = time.monotonic()
    with _alert_lock:
        if len(_last_alert_at) > 1000:
            _last_alert_at.clear()
        if now - _last_alert_at.get(key, 0.0) < SECURITY_ALERT_MIN_INTERVAL_SECONDS:
            return
        _last_alert_at[key] = now
    payload = json.dumps(
        {"event": event, "detail": detail, "path": path, "client": client}
    ).encode()

    def _post() -> None:
        try:
            request_obj = urllib.request.Request(
                SECURITY_ALERT_WEBHOOK_URL,
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            urllib.request.urlopen(request_obj, timeout=5).close()
        except Exception:
            logger.warning("security_alert webhook delivery failed event=%s", event)

    threading.Thread(target=_post, daemon=True).start()


def _is_public_path(request: Request | None) -> bool:
    if request is None:
        return False
    path = request.url.path.rstrip("/")
    # All non-API paths (SPA routes, static assets) are public so the
    # single-container deployment can serve the login page and UI without
    # authentication. Only /api/* paths require authentication, with
    # /api/auth/login, /api/auth/register, /api/auth/enroll and /api/health
    # as explicit public exceptions.
    if not path.startswith("/api/"):
        return True
    return path in (
        LOGIN_PATH, REGISTER_PATH, ENROLL_PATH, OTP_REQUEST_PATH, OTP_VERIFY_PATH,
        PASSWORD_RESET_REQUEST_PATH, PASSWORD_RESET_CONFIRM_PATH, HEALTH_PATH,
    )


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    request: Request = None,  # type: ignore[assignment]
) -> AuthenticatedUser:
    if not AUTH_ENABLED:
        if request is not None:
            request.state.actor = "local-development"
        return _identity("local-development", "admin", "global_admin", "internal",
                         ROLE_PERMISSIONS["global_admin"])
    if _is_public_path(request):
        # Public paths: the login endpoint authenticates against user
        # passwords in its handler, and /api/health returns only a static
        # payload for liveness probes. This identity grants nothing and is
        # never used for access.
        return _identity("anonymous", "anonymous", None, "internal", [])
    if credentials is None:
        security_alert("auth", "missing_bearer", request)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Bearer authentication required")

    token = credentials.credentials

    def _granted(identity: AuthenticatedUser) -> AuthenticatedUser:
        # Remember the caller for the central request audit (main.py).
        if request is not None:
            request.state.actor = identity.get("subject")
        return identity

    # Legacy tokens first: existing deployments keep working unchanged.
    if ADMIN_AUTH_TOKEN and hmac.compare_digest(token, ADMIN_AUTH_TOKEN):
        return _granted(_identity("admin-token", "admin", "global_admin", "internal",
                                  ROLE_PERMISSIONS["global_admin"]))
    if VIEWER_AUTH_TOKEN and hmac.compare_digest(token, VIEWER_AUTH_TOKEN):
        return _granted(_identity("viewer-token", "viewer", "standard_user", "internal",
                                  ROLE_PERMISSIONS["standard_user"]))
    for tier, subject in TIER_TOKENS:
        configured = _tier_token(tier)
        if configured and hmac.compare_digest(token, configured):
            return _granted(_identity(subject, tier, tier, "internal", ROLE_PERMISSIONS[tier]))
    if PARTNER_AUTH_TOKEN and hmac.compare_digest(token, PARTNER_AUTH_TOKEN):
        # Partner permissions are resolved per-tenant-membership in handlers;
        # the token alone only establishes the partner audience.
        return _granted(_identity("partner-token", "partner", None, "partner", list(PARTNER_PERMISSIONS)))
    login_user = verify_login_token(token)
    if login_user is not None:
        if request is not None:
            request.state.actor = login_user.get("subject")
        return login_user
    if token.count(".") == 2 and _oidc_configured():
        claims, audience = verify_oidc_token(token)
        identity = identity_from_oidc_claims(claims, audience)
        if request is not None:
            request.state.actor = identity.get("subject")
        return identity
    security_alert("auth", "invalid_bearer", request)
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid bearer token")


def enforce_audience(request: Request, user: AuthenticatedUser = Depends(current_user)) -> AuthenticatedUser:
    """Keep the internal and partner audiences disjoint on a shared app.

    Partner paths require a partner-audience identity; every other path
    requires an internal identity. Local development (``AUTH_ENABLED=false``)
    bypasses this check, matching its existing authentication bypass.
    Production should still split the partner console onto its own origin,
    app registration, and deployment (see docs/access-control-rbac.md).
    """
    if not AUTH_ENABLED:
        return user
    if _is_public_path(request):
        return user
    is_partner_path = request.url.path.startswith("/api/partner/")
    if is_partner_path and user.get("audience") != "partner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                            detail="Partner-audience authentication required")
    if not is_partner_path and user.get("audience") != "internal":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                            detail="Internal-audience authentication required")
    return user


def require_permission(permission: str):
    """Dependency factory enforcing one named internal permission."""

    def dependency(user: AuthenticatedUser = Depends(current_user)) -> AuthenticatedUser:
        if not has_permission(user, permission):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Permission '{permission}' required",
            )
        return user

    dependency.__name__ = f"require_{permission.replace('.', '_')}"
    return dependency


def require_any_permission(*permissions: str):
    """Dependency factory: caller needs at least one of the permissions."""

    def dependency(user: AuthenticatedUser = Depends(current_user)) -> AuthenticatedUser:
        if not any(has_permission(user, permission) for permission in permissions):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"One of {list(permissions)} required",
            )
        return user

    return dependency


def require_partner_permission(permission: str):
    """Dependency factory enforcing one named partner permission.

    Tenant membership/role is still checked in the handler; this only proves
    the caller belongs to the partner audience with that base permission.
    """

    def dependency(user: AuthenticatedUser = Depends(current_user)) -> AuthenticatedUser:
        if not AUTH_ENABLED:
            return user
        if user.get("audience") != "partner" or not has_permission(user, permission):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Partner permission '{permission}' required",
            )
        return user

    dependency.__name__ = f"require_partner_{permission.replace('.', '_')}"
    return dependency


def require_admin(user: AuthenticatedUser = Depends(current_user)) -> AuthenticatedUser:
    """Legacy guard, preserved for compatibility.

    Only the legacy admin token, a Global Admin tier token, or the local
    development identity pass — exactly the callers that passed before RBAC.
    New endpoints should prefer :func:`require_permission`.
    """
    if user["role"] != "admin" and user.get("tier") != "global_admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Administrator role required")
    return user


# ---------------------------------------------------------------------------
# OTP (One-Time Password) and pre-auth token helpers
# ---------------------------------------------------------------------------

MANAGED_LOGIN_DOMAINS = {
    "gmail.com",
    "outlook.com",
    "outlook.co.uk",
    "hotmail.com",
}


def is_managed_domain(email: str) -> bool:
    """Return True if the email domain requires OTP verification on first login."""
    domain = (email or "").strip().lower().rsplit("@", 1)[-1]
    return domain in MANAGED_LOGIN_DOMAINS


def generate_otp(length: int = 6) -> str:
    """Generate a numeric OTP code of the given length."""
    return "".join(secrets.choice(string.digits) for _ in range(length))


def issue_pre_auth_token(email: str, audience: str) -> str:
    """Issue a short-lived pre-auth token for the OTP verification flow.

    The token is valid for 10 minutes and carries type=pre_auth so it can
    never be used as a regular login token.
    """
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": email,
        "aud": audience,
        "iat": now,
        "exp": now + 600,  # 10 minutes
        "type": "pre_auth",
    }
    signing_input = (
        f"{_b64url_encode(json.dumps(header, separators=(',', ':')).encode())}."
        f"{_b64url_encode(json.dumps(payload, separators=(',', ':')).encode())}"
    )
    signature = hmac.new(_token_secret().encode(), signing_input.encode(), hashlib.sha256).digest()
    return f"{signing_input}.{_b64url_encode(signature)}"


def verify_pre_auth_token(token: str) -> dict | None:
    """Verify a pre-auth token and return {email, audience} or None."""
    try:
        header_b64, payload_b64, signature_b64 = token.split(".")
        header = json.loads(_b64url_decode(header_b64))
        if header.get("alg") != "HS256" or header.get("typ") != "JWT":
            return None
        signing_input = f"{header_b64}.{payload_b64}"
        expected = hmac.new(_token_secret().encode(), signing_input.encode(), hashlib.sha256).digest()
        provided = _b64url_decode(signature_b64)
        # Reject alternate Base64URL encodings that differ textually but decode
        # to the same signature bytes through unused padding bits.
        if _b64url_encode(provided) != signature_b64 or not hmac.compare_digest(expected, provided):
            return None
        payload = json.loads(_b64url_decode(payload_b64))
        if payload.get("type") != "pre_auth":
            return None
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return {"email": str(payload["sub"]), "audience": str(payload.get("aud", "internal"))}
    except (AttributeError, KeyError, TypeError, ValueError):
        return None
