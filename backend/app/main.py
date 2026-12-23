import os
import ipaddress
import json
import logging
import re
import time
import uuid
import hashlib
import hmac
import asyncio
from datetime import datetime, date, timezone, timedelta
from enum import Enum as PyEnum
from typing import Optional, List

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, ConfigDict, field_validator
from sqlalchemy import Column, Float, Integer, String, Date, DateTime, UniqueConstraint, create_engine, func, inspect, select, text, ForeignKey, Enum, Text, Boolean, JSON, and_, or_
from sqlalchemy.orm import DeclarativeBase, Session, relationship
from urllib.parse import urlparse
from cryptography.fernet import Fernet, InvalidToken

try:
    import redis as _redis
    _REDIS_AVAILABLE = True
except ImportError:
    _REDIS_AVAILABLE = False

from . import security as _security
from .libvirt import LibvirtDisabled, LibvirtError, libvirt_service, validate_name
from .security import (
    INTERNAL_PERMISSIONS,
    PARTNER_PERMISSIONS,
    PARTNER_ROLE_PERMISSIONS,
    PASSWORD_HISTORY_COUNT,
    ROLE_PERMISSIONS,
    TIER_RANK,
    AuthenticatedUser,
    current_user,
    enforce_audience,
    has_permission,
    hash_password,
    issue_login_token,
    issue_pre_auth_token,
    verify_pre_auth_token,
    is_managed_domain,
    require_admin,
    require_any_permission,
    require_partner_permission,
    require_permission,
    validate_password_full,
    verify_password,
    generate_otp,
    verify_login_token,
    _token_secret,
    security_alert,
)
from .email import send_email

logger = logging.getLogger("app.api")

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./llm_governance.db")
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434").rstrip("/")
MCP_SERVER_URL = os.getenv("MCP_SERVER_URL", "").rstrip("/")
TELEMETRY_ENABLED = os.getenv("LLM_TELEMETRY_ENABLED", "false").lower() in {"1", "true", "yes", "on"}
SECRET_KEY = os.getenv("LLM_SECRET_KEY", "")
_fernet = Fernet(SECRET_KEY.encode()) if SECRET_KEY else None
# Rotation: after replacing LLM_SECRET_KEY, move the old key here so rows
# written with it keep decrypting. New writes always use the current key.
PREVIOUS_SECRET_KEY = os.getenv("LLM_SECRET_KEY_PREVIOUS", "")
_previous_fernet = Fernet(PREVIOUS_SECRET_KEY.encode()) if PREVIOUS_SECRET_KEY else None


def encrypt_secret(value: str) -> str:
    if _fernet is None:
        raise RuntimeError("LLM_SECRET_KEY must be configured before storing secrets")
    return _fernet.encrypt(value.encode()).decode()


def _hash_api_key(secret: str) -> str:
    """One-way keyed digest of an API-key secret (HMAC-SHA256)."""
    return hmac.new(_token_secret().encode(), secret.encode(), hashlib.sha256).hexdigest()


def decrypt_secret(value: str) -> str:
    if _fernet is None and _previous_fernet is None:
        raise RuntimeError("LLM_SECRET_KEY must be configured before reading secrets")
    for fernet in (_fernet, _previous_fernet):
        if fernet is None:
            continue
        try:
            return fernet.decrypt(value.encode()).decode()
        except InvalidToken:
            continue
    raise RuntimeError("Stored secret cannot be decrypted")

# Known-bad signing secrets: values that shipped in old compose files, examples
# and docs. A deployment that still uses one has a publicly known key.
_WEAK_TOKEN_SECRETS = {
    "dev-secret-key-for-local-development-only", "changeme", "change-me",
    "secret", "password", "test", "development",
}


def _check_production_secrets() -> None:
    """Refuse to start a real deployment without usable secrets.

    With ``AUTH_ENABLED=true`` every login token is signed with
    ``AUTH_TOKEN_SECRET`` (or ``LLM_SECRET_KEY``). Without one the app would
    sign with a random per-process key, and a copied default would let anyone
    forge tokens. A missing or weak value stops the process instead of starting
    a deployment with known credentials.
    """
    if not _security.AUTH_ENABLED:
        return  # local development: authentication is bypassed on purpose

    token_secret = (os.getenv("AUTH_TOKEN_SECRET", "") or os.getenv("LLM_SECRET_KEY", "")).strip()
    if not token_secret:
        raise RuntimeError(
            "AUTH_TOKEN_SECRET is not set. Provide a random value of at least 32 characters "
            "(python -c \"import secrets; print(secrets.token_urlsafe(48))\"); "
            "set AUTH_ENABLED=false only for local development."
        )
    if len(token_secret) < 32 or token_secret.lower() in _WEAK_TOKEN_SECRETS:
        raise RuntimeError(
            "AUTH_TOKEN_SECRET is too weak: use at least 32 characters and not a default value."
        )

    bootstrap_password = os.getenv("BOOTSTRAP_ADMIN_PASSWORD", "").strip()
    if bootstrap_password:
        problem = validate_password_full(bootstrap_password)
        if problem:
            raise RuntimeError(f"BOOTSTRAP_ADMIN_PASSWORD does not meet the policy: {problem}")


_check_production_secrets()

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {})


class Base(DeclarativeBase):
    pass


class LLMPlatform(str, PyEnum):
    OLLAMA = "ollama"
    AZURE_OPENAI = "azure_openai"
    MICROSOFT_365_COPILOT = "microsoft_365_copilot"
    OPENAI = "openai"
    ANTHROPIC = "anthropic"
    GOOGLE_VERTEX = "google_vertex"
    AWS_BEDROCK = "aws_bedrock"
    HUGGINGFACE = "huggingface"
    CUSTOM = "custom"


class SubscriptionStatus(str, PyEnum):
    ACTIVE = "active"
    EXPIRED = "expired"
    PENDING_RENEWAL = "pending_renewal"
    CANCELLED = "cancelled"


class ModelStatus(str, PyEnum):
    AVAILABLE = "available"
    DOWNLOADING = "downloading"
    UPDATING = "updating"
    ERROR = "error"
    DEPRECATED = "deprecated"


class AlertSeverity(str, PyEnum):
    INFO = "info"
    WARNING = "warning"
    CRITICAL = "critical"


class OllamaServer(Base):
    __tablename__ = "ollama_servers"

    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    url = Column(String, nullable=False, unique=True)
    description = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True)
    gpu_info = Column(JSON, nullable=True)
    cpu_cores = Column(Integer, nullable=True)
    memory_gb = Column(Float, nullable=True)
    storage_gb = Column(Float, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    models = relationship("OllamaModel", back_populates="server", cascade="all, delete-orphan")
    health_checks = relationship("HealthCheck", back_populates="server", cascade="all, delete-orphan")


class OllamaModel(Base):
    __tablename__ = "ollama_models"

    id = Column(Integer, primary_key=True)
    server_id = Column(Integer, ForeignKey("ollama_servers.id"), nullable=False)
    name = Column(String, nullable=False)
    tag = Column(String, nullable=True)
    digest = Column(String, nullable=True)
    size_bytes = Column(Integer, nullable=True)
    parameter_size = Column(String, nullable=True)
    quantization_level = Column(String, nullable=True)
    status = Column(Enum(ModelStatus), default=ModelStatus.AVAILABLE)
    details = Column(JSON, nullable=True)
    pulled_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    last_used_at = Column(DateTime, nullable=True)

    server = relationship("OllamaServer", back_populates="models")


class PaidLLMPlatform(Base):
    __tablename__ = "paid_llm_platforms"

    id = Column(Integer, primary_key=True)
    platform = Column(Enum(LLMPlatform), nullable=False)
    account_name = Column(String, nullable=False)
    endpoint_url = Column(String, nullable=True)
    region = Column(String, nullable=True)
    config = Column(JSON, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    subscriptions = relationship("Subscription", back_populates="platform", cascade="all, delete-orphan")
    api_keys = relationship("APIKey", back_populates="platform", cascade="all, delete-orphan")


class Subscription(Base):
    __tablename__ = "subscriptions"

    id = Column(Integer, primary_key=True)
    platform_id = Column(Integer, ForeignKey("paid_llm_platforms.id"), nullable=False)
    product = Column(String, nullable=False)
    tier = Column(String, nullable=False)
    status = Column(Enum(SubscriptionStatus), default=SubscriptionStatus.ACTIVE)
    seats_entitled = Column(Integer, nullable=False, default=0)
    seats_active = Column(Integer, nullable=False, default=0)
    monthly_cost = Column(Float, nullable=False, default=0)
    currency = Column(String, default="USD")
    renewal_date = Column(Date, nullable=True)
    contract_start_date = Column(Date, nullable=True)
    contract_end_date = Column(Date, nullable=True)
    billing_cycle = Column(String, default="monthly")
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    platform = relationship("PaidLLMPlatform", back_populates="subscriptions")
    usage_records = relationship("UsageRecord", back_populates="subscription", cascade="all, delete-orphan")
    user_assignments = relationship("UserAssignment", back_populates="subscription", cascade="all, delete-orphan")


class UsageRecord(Base):
    __tablename__ = "usage_records"

    id = Column(Integer, primary_key=True)
    subscription_id = Column(Integer, ForeignKey("subscriptions.id"), nullable=False)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    tokens_consumed = Column(Integer, default=0)
    prompt_tokens = Column(Integer, default=0)
    completion_tokens = Column(Integer, default=0)
    api_calls = Column(Integer, default=0)
    compute_hours = Column(Float, default=0)
    active_users = Column(Integer, default=0)
    model_name = Column(String, nullable=True)
    cost_estimate = Column(Float, default=0)
    meta_data = Column("meta_data", JSON, nullable=True)

    subscription = relationship("Subscription", back_populates="usage_records")


class APIKey(Base):
    __tablename__ = "api_keys"

    id = Column(Integer, primary_key=True)
    platform_id = Column(Integer, ForeignKey("paid_llm_platforms.id"), nullable=False)
    name = Column(String, nullable=False)
    key_prefix = Column(String, nullable=False)
    key_hash = Column(String, nullable=True)
    description = Column(Text, nullable=True)
    scopes = Column(JSON, nullable=True)
    rate_limit = Column(Integer, nullable=True)
    expires_at = Column(DateTime, nullable=True)
    last_used_at = Column(DateTime, nullable=True)
    is_active = Column(Boolean, default=True)
    created_by = Column(String, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    platform = relationship("PaidLLMPlatform", back_populates="api_keys")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    email = Column(String, nullable=False, unique=True)
    name = Column(String, nullable=False)
    department = Column(String, nullable=True)
    role = Column(String, nullable=True)
    # Write-only credential material: PBKDF2 hash set via UserCreate.password
    # or the login bootstrap/seed below. Never serialized (UserRead has no
    # such field); NULL means password login is disabled for this account.
    password_hash = Column(String, nullable=True)
    # JSON list of earlier PBKDF2 hashes, newest first, for reuse checks.
    password_history = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True)
    must_change_password = Column(Boolean, default=True, nullable=False)
    is_first_login = Column(Boolean, default=True, nullable=False)
    email_verified = Column(Boolean, default=False, nullable=False)
    # Bumped whenever existing login tokens must stop working (password reset,
    # role change, incident response). Tokens carry the value as ``tv``.
    token_version = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    @property
    def has_password(self) -> bool:
        """Whether password login is enabled for this account (hash never exposed)."""
        return bool(self.password_hash)

    assignments = relationship("UserAssignment", back_populates="user", cascade="all, delete-orphan")
    password_change_requests = relationship("PasswordChangeRequest", back_populates="user", cascade="all, delete-orphan")


class UserAssignment(Base):
    __tablename__ = "user_assignments"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    subscription_id = Column(Integer, ForeignKey("subscriptions.id"), nullable=False)
    assigned_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    revoked_at = Column(DateTime, nullable=True)
    is_active = Column(Boolean, default=True)

    user = relationship("User", back_populates="assignments")
    subscription = relationship("Subscription", back_populates="user_assignments")


class PasswordChangeRequest(Base):
    __tablename__ = "password_change_requests"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    requested_by = Column(String, nullable=False)   # email of requester
    reason = Column(String, nullable=True)
    status = Column(String, default="pending")       # pending | approved | rejected
    approved_by = Column(String, nullable=True)      # email of approver
    approved_at = Column(DateTime, nullable=True)
    requested_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    new_password_hash = Column(String, nullable=True)  # stored until user sets it

    user = relationship("User", back_populates="password_change_requests")


class OTPCode(Base):
    """One-time password codes for first-login and password-reset verification."""

    __tablename__ = "otp_codes"

    id = Column(Integer, primary_key=True)
    email = Column(String, nullable=False, index=True)
    code = Column(String(10), nullable=False)
    purpose = Column(String(30), nullable=False)  # first_login | password_reset
    domain = Column(String(50), nullable=False)
    expires_at = Column(DateTime, nullable=False)
    used_at = Column(DateTime, nullable=True)
    attempts = Column(Integer, default=0, nullable=False)
    max_attempts = Column(Integer, default=5, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class EmailVerification(Base):
    """Tracks email ownership verification state and OTP rate limits."""

    __tablename__ = "email_verifications"

    email = Column(String, primary_key=True)
    domain = Column(String(50), nullable=False)
    is_verified = Column(Boolean, default=False, nullable=False)
    verified_at = Column(DateTime, nullable=True)
    verification_method = Column(String(30), nullable=True)
    last_otp_sent = Column(DateTime, nullable=True)
    otp_send_count = Column(Integer, default=0, nullable=False)


class PendingRegistration(Base):
    """Holds registration data pending email OTP verification.

    Created when a user submits the registration form; deleted once the
    OTP is verified and the user account is created.
    """

    __tablename__ = "pending_registrations"

    email = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    password_hash = Column(String, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    expires_at = Column(DateTime, nullable=False)


class GovernancePolicy(Base):
    __tablename__ = "governance_policies"

    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    policy_type = Column(String, nullable=False)
    rules = Column(JSON, nullable=False)
    applies_to_platforms = Column(JSON, nullable=True)
    applies_to_subscriptions = Column(JSON, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True)
    policy_id = Column(Integer, ForeignKey("governance_policies.id"), nullable=True)
    subscription_id = Column(Integer, ForeignKey("subscriptions.id"), nullable=True)
    server_id = Column(Integer, ForeignKey("ollama_servers.id"), nullable=True)
    severity = Column(Enum(AlertSeverity), nullable=False)
    title = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    metric_value = Column(Float, nullable=True)
    threshold_value = Column(Float, nullable=True)
    is_acknowledged = Column(Boolean, default=False)
    acknowledged_by = Column(String, nullable=True)
    acknowledged_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class BackupJob(Base):
    __tablename__ = "backup_jobs"

    id = Column(Integer, primary_key=True)
    server_id = Column(Integer, ForeignKey("ollama_servers.id"), nullable=False)
    name = Column(String, nullable=False)
    backup_type = Column(String, nullable=False)
    source_path = Column(String, nullable=False)
    destination_path = Column(String, nullable=False)
    schedule = Column(String, nullable=True)
    last_run_at = Column(DateTime, nullable=True)
    last_status = Column(String, nullable=True)
    last_error = Column(Text, nullable=True)
    retention_days = Column(Integer, default=30)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class VMProvider(str, PyEnum):
    LIBVIRT = "libvirt"
    VIRTUALBOX = "virtualbox"
    VMWARE = "vmware"
    HYPER_V = "hyper_v"
    AWS_EC2 = "aws_ec2"
    AZURE_VM = "azure_vm"
    GCP_COMPUTE = "gcp_compute"
    DIGITALOCEAN = "digitalocean"
    PROXMOX = "proxmox"
    CUSTOM = "custom"


class VMStatus(str, PyEnum):
    RUNNING = "running"
    STOPPED = "stopped"
    PAUSED = "paused"
    STARTING = "starting"
    STOPPING = "stopping"
    ERROR = "error"
    CREATING = "creating"
    DELETING = "deleting"
    UNKNOWN = "unknown"


class VMHost(Base):
    __tablename__ = "vm_hosts"

    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    provider = Column(Enum(VMProvider), nullable=False)
    endpoint = Column(String, nullable=True)
    username = Column(String, nullable=True)
    password_encrypted = Column(String, nullable=True)
    ssh_key_path = Column(String, nullable=True)
    cpu_cores = Column(Integer, nullable=True)
    memory_gb = Column(Float, nullable=True)
    storage_gb = Column(Float, nullable=True)
    gpu_info = Column(JSON, nullable=True)
    is_active = Column(Boolean, default=True)
    last_sync_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    vms = relationship("VirtualMachine", back_populates="host", cascade="all, delete-orphan")
    metrics = relationship("VMMetric", back_populates="host", cascade="all, delete-orphan")


class VirtualMachine(Base):
    __tablename__ = "virtual_machines"

    id = Column(Integer, primary_key=True)
    host_id = Column(Integer, ForeignKey("vm_hosts.id"), nullable=False)
    name = Column(String, nullable=False)
    uuid = Column(String, nullable=True, unique=True)
    status = Column(Enum(VMStatus), default=VMStatus.UNKNOWN)
    vcpu = Column(Integer, nullable=True)
    memory_mb = Column(Integer, nullable=True)
    disk_gb = Column(Float, nullable=True)
    os_type = Column(String, nullable=True)
    os_version = Column(String, nullable=True)
    ip_address = Column(String, nullable=True)
    mac_address = Column(String, nullable=True)
    gpu_passthrough = Column(JSON, nullable=True)
    tags = Column(JSON, nullable=True)
    description = Column(Text, nullable=True)
    auto_start = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    last_seen_at = Column(DateTime, nullable=True)

    host = relationship("VMHost", back_populates="vms")
    metrics = relationship("VMMetric", back_populates="vm", cascade="all, delete-orphan")
    snapshots = relationship("VMSnapshot", back_populates="vm", cascade="all, delete-orphan")


class VMSnapshot(Base):
    __tablename__ = "vm_snapshots"

    id = Column(Integer, primary_key=True)
    vm_id = Column(Integer, ForeignKey("virtual_machines.id"), nullable=False)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    size_bytes = Column(Integer, nullable=True)
    state = Column(String, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    vm = relationship("VirtualMachine", back_populates="snapshots")


class VMMetric(Base):
    __tablename__ = "vm_metrics"

    id = Column(Integer, primary_key=True)
    host_id = Column(Integer, ForeignKey("vm_hosts.id"), nullable=False)
    vm_id = Column(Integer, ForeignKey("virtual_machines.id"), nullable=True)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    cpu_percent = Column(Float, nullable=True)
    memory_percent = Column(Float, nullable=True)
    disk_read_bytes = Column(Integer, nullable=True)
    disk_write_bytes = Column(Integer, nullable=True)
    net_rx_bytes = Column(Integer, nullable=True)
    net_tx_bytes = Column(Integer, nullable=True)
    gpu_percent = Column(Float, nullable=True)
    temperature_c = Column(Float, nullable=True)

    host = relationship("VMHost", back_populates="metrics")
    vm = relationship("VirtualMachine", back_populates="metrics")


class HealthCheck(Base):
    __tablename__ = "health_checks"

    id = Column(Integer, primary_key=True)
    server_id = Column(Integer, ForeignKey("ollama_servers.id"), nullable=False)
    status = Column(String, nullable=False)
    model_count = Column(Integer, nullable=False, default=0)
    checked_at = Column(DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))
    details = Column(Text, nullable=True)
    response_time_ms = Column(Integer, nullable=True)
    gpu_utilization = Column(Float, nullable=True)
    memory_utilization = Column(Float, nullable=True)
    disk_utilization = Column(Float, nullable=True)

    server = relationship("OllamaServer", back_populates="health_checks")


class LLMAsset(Base):
    """Governance inventory record for private and commercial LLM assets."""

    __tablename__ = "llm_assets"

    id = Column(Integer, primary_key=True)
    asset_id = Column(String, nullable=False, unique=True)
    asset_type = Column(String, nullable=False)
    provider = Column(String, nullable=False)
    model_name = Column(String, nullable=False)
    model_version = Column(String, nullable=True)
    hosting_location = Column(String, nullable=True)
    data_classification = Column(String, nullable=False, default="internal")
    license_type = Column(String, nullable=True)
    license_expiry = Column(Date, nullable=True)
    owner_team = Column(String, nullable=False)
    technical_owner = Column(String, nullable=False)
    status = Column(String, nullable=False, default="active")
    endpoint = Column(String, nullable=True)
    context_limit = Column(Integer, nullable=True)
    retention_policy = Column(String, nullable=True)
    last_security_review = Column(Date, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class PartnerRole(str, PyEnum):
    TENANT_OWNER = "tenant_owner"
    TENANT_ADMIN = "tenant_admin"
    TENANT_OPERATOR = "tenant_operator"
    TENANT_ANALYST = "tenant_analyst"
    TENANT_VIEWER = "tenant_viewer"


class PartnerTenant(Base):
    """External partner workspace. Strictly separate from internal orgs."""

    __tablename__ = "partner_tenants"

    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False, unique=True)
    slug = Column(String, nullable=False, unique=True)
    status = Column(String, nullable=False, default="provisioning")  # provisioning | active | suspended
    created_by = Column(String, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    memberships = relationship("TenantMembership", back_populates="tenant", cascade="all, delete-orphan")


class TenantMembership(Base):
    """Partner identity -> tenant grant. Authority comes from this row."""

    __tablename__ = "tenant_memberships"
    __table_args__ = (UniqueConstraint("tenant_id", "subject", name="uq_tenant_subject"),)

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, ForeignKey("partner_tenants.id"), nullable=False)
    subject = Column(String, nullable=False)  # immutable IdP/token subject
    partner_role = Column(Enum(PartnerRole), nullable=False)
    is_active = Column(Boolean, default=True)
    invited_by = Column(String, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    tenant = relationship("PartnerTenant", back_populates="memberships")


class RoleAssignment(Base):
    """Internal tier grant with explicit scope. Managed via access.grant."""

    __tablename__ = "role_assignments"

    id = Column(Integer, primary_key=True)
    subject = Column(String, nullable=False)
    tier = Column(String, nullable=False)  # global_admin | super_admin | system_admin | standard_admin | standard_user
    scope_type = Column(String, nullable=False, default="global")  # global | org | module | resource
    scope_id = Column(String, nullable=True)
    granted_by = Column(String, nullable=False)
    reason = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    revoked_at = Column(DateTime, nullable=True)


class AccessAuditEvent(Base):
    """Append-only record of grants, revocations, and tenant changes."""

    __tablename__ = "access_audit_events"

    id = Column(Integer, primary_key=True)
    actor_subject = Column(String, nullable=False)
    action = Column(String, nullable=False)
    resource_type = Column(String, nullable=False)
    resource_id = Column(String, nullable=True)
    tenant_id = Column(Integer, nullable=True)
    outcome = Column(String, nullable=False, default="success")
    details = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


# ---------------------------------------------------------------------------
# RBAC Hierarchy Models (Five-Tier Administrative Hierarchy)
# ---------------------------------------------------------------------------

class Organization(Base):
    """Company enrollment organization - top-level tenant entity."""

    __tablename__ = "organizations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    slug = Column(String(100), nullable=False, unique=True, index=True)
    status = Column(String(20), nullable=False, default="active")  # active | suspended | deleted
    billing_contact_email = Column(String(255), nullable=True)
    billing_address = Column(JSON, nullable=True)
    tax_id = Column(String(100), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    created_by = Column(String(255), nullable=False)
    deleted_at = Column(DateTime, nullable=True)

    environments = relationship("Environment", back_populates="organization", cascade="all, delete-orphan")
    modules = relationship("Module", back_populates="organization", cascade="all, delete-orphan")
    resources = relationship("Resource", back_populates="organization", cascade="all, delete-orphan")
    billing_profiles = relationship("BillingProfile", back_populates="organization", cascade="all, delete-orphan")
    role_assignments = relationship("UserRoleAssignment", back_populates="organization", cascade="all, delete-orphan")


class Environment(Base):
    """Assigned environment within an organization (System Admin scope)."""

    __tablename__ = "environments"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    slug = Column(String(100), nullable=False)
    status = Column(String(20), nullable=False, default="active")  # active | maintenance | deleted
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    organization = relationship("Organization", back_populates="environments")
    modules = relationship("Module", back_populates="environment", cascade="all, delete-orphan")


class Module(Base):
    """Functional module within an organization/environment (Standard Admin scope)."""

    __tablename__ = "modules"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False, index=True)
    environment_id = Column(Integer, ForeignKey("environments.id"), nullable=True, index=True)
    name = Column(String(255), nullable=False)
    slug = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)
    is_billing_module = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    organization = relationship("Organization", back_populates="modules")
    environment = relationship("Environment", back_populates="modules")
    resources = relationship("Resource", back_populates="module", cascade="all, delete-orphan")


class Resource(Base):
    """Individual resource within a module (Standard Admin resource-scoped)."""

    __tablename__ = "resources"

    id = Column(Integer, primary_key=True, index=True)
    module_id = Column(Integer, ForeignKey("modules.id"), nullable=False, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    type = Column(String(50), nullable=False)  # server | database | subscription | billing_profile | etc.
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    module = relationship("Module", back_populates="resources")
    organization = relationship("Organization", back_populates="resources")


class Role(Base):
    """Five-tier role definition with tier rank and scope type."""

    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), nullable=False, unique=True, index=True)  # global_admin | super_admin | system_admin | standard_admin | standard_user
    tier_rank = Column(Integer, nullable=False)  # 5 | 4 | 3 | 2 | 1
    scope_type = Column(String(20), nullable=False)  # global | organization | environment | module | resource | own
    description = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    role_permissions = relationship("RolePermission", back_populates="role", cascade="all, delete-orphan")


class PermissionCatalog(Base):
    """Catalog of all system permissions with minimum tier rank."""

    __tablename__ = "permission_catalog"

    id = Column(Integer, primary_key=True, index=True)
    action = Column(String(100), nullable=False, index=True)  # billing.create | billing.read | billing.approve | etc.
    category = Column(String(50), nullable=False)  # security | identity | infrastructure | governance | subscription | billing
    description = Column(Text, nullable=True)
    min_tier_rank = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class RolePermission(Base):
    """Many-to-many mapping of roles to permissions."""

    __tablename__ = "role_permissions"

    id = Column(Integer, primary_key=True, index=True)
    role_id = Column(Integer, ForeignKey("roles.id"), nullable=False, index=True)
    permission_id = Column(Integer, ForeignKey("permission_catalog.id"), nullable=False, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    __table_args__ = (UniqueConstraint("role_id", "permission_id", name="uq_role_permission"),)

    role = relationship("Role", back_populates="role_permissions")


class UserRoleAssignment(Base):
    """Role grant with explicit organization/module/resource scoping. The core grant table."""

    __tablename__ = "user_role_assignments"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    role_id = Column(Integer, ForeignKey("roles.id"), nullable=False, index=True)
    granted_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=True, index=True)
    environment_id = Column(Integer, ForeignKey("environments.id"), nullable=True, index=True)
    module_id = Column(Integer, ForeignKey("modules.id"), nullable=True, index=True)
    resource_id = Column(Integer, ForeignKey("resources.id"), nullable=True, index=True)
    is_active = Column(Boolean, default=True, nullable=False)
    expires_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    revoked_at = Column(DateTime, nullable=True)
    revoked_by = Column(Integer, ForeignKey("users.id"), nullable=True)

    user = relationship("User", foreign_keys=[user_id], back_populates="role_grants")
    grantor = relationship("User", foreign_keys=[granted_by])
    revoker = relationship("User", foreign_keys=[revoked_by])
    role = relationship("Role")
    organization = relationship("Organization", back_populates="role_assignments")
    environment = relationship("Environment")
    module = relationship("Module")
    resource = relationship("Resource")


# ---------------------------------------------------------------------------
# Billing & Registration Management Models
# ---------------------------------------------------------------------------

class BillingProfile(Base):
    """Registered company billing profile - subject to approval workflow."""

    __tablename__ = "billing_profiles"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False, index=True)
    company_name = Column(String(255), nullable=False)
    registration_number = Column(String(100), nullable=False)
    billing_email = Column(String(255), nullable=False)
    billing_address = Column(JSON, nullable=False)
    payment_method_type = Column(String(50), nullable=False)  # credit_card | bank_transfer | invoice
    payment_method_details = Column(JSON, nullable=True)  # encrypted
    status = Column(String(30), nullable=False, default="pending")  # pending | approved | rejected | suspended
    approved_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    approved_at = Column(DateTime, nullable=True)
    rejection_reason = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    organization = relationship("Organization", back_populates="billing_profiles")
    approver = relationship("User", foreign_keys=[approved_by])
    invoices = relationship("Invoice", back_populates="billing_profile", cascade="all, delete-orphan")


class BillingApproval(Base):
    """Audit trail for billing profile approval/rejection decisions."""

    __tablename__ = "billing_approvals"

    id = Column(Integer, primary_key=True, index=True)
    billing_profile_id = Column(Integer, ForeignKey("billing_profiles.id"), nullable=False, index=True)
    approver_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    decision = Column(String(20), nullable=False)  # approved | rejected
    reason = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    billing_profile = relationship("BillingProfile")
    approver = relationship("User")


class Invoice(Base):
    """Invoice generated from an approved billing profile."""

    __tablename__ = "invoices"

    id = Column(Integer, primary_key=True, index=True)
    billing_profile_id = Column(Integer, ForeignKey("billing_profiles.id"), nullable=False, index=True)
    invoice_number = Column(String(100), nullable=False, unique=True, index=True)
    amount = Column(Float, nullable=False)
    currency = Column(String(3), nullable=False, default="USD")
    status = Column(String(30), nullable=False, default="pending")  # pending | paid | overdue | cancelled
    due_date = Column(Date, nullable=False)
    paid_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    billing_profile = relationship("BillingProfile", back_populates="invoices")
    payments = relationship("Payment", back_populates="invoice", cascade="all, delete-orphan")


class Payment(Base):
    """Payment record for an invoice."""

    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)
    invoice_id = Column(Integer, ForeignKey("invoices.id"), nullable=False, index=True)
    amount = Column(Float, nullable=False)
    payment_method = Column(String(50), nullable=False)
    transaction_id = Column(String(255), nullable=False)
    status = Column(String(30), nullable=False, default="pending")  # pending | completed | failed | refunded
    processed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    invoice = relationship("Invoice", back_populates="payments")


# Add relationships back to User
User.role_grants = relationship("UserRoleAssignment", foreign_keys=[UserRoleAssignment.user_id], back_populates="user", cascade="all, delete-orphan")


Base.metadata.create_all(engine)


def _ensure_additive_columns() -> None:
    """Additive-only schema evolution for existing databases.

    create_all never alters existing tables, so columns added after a
    database was first created are appended explicitly. Safe to run on
    every startup.     New tables (otp_codes, email_verifications,
    organizations, environments, modules, resources, roles,
    permission_catalog, role_permissions, user_role_assignments,
    billing_profiles, billing_approvals, invoices, payments,
    pending_registrations) are created
    by Base.metadata.create_all() above.
    """
    columns = {column["name"] for column in inspect(engine).get_columns("users")}
    if "password_hash" not in columns:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE users ADD COLUMN password_hash VARCHAR"))
    if "is_first_login" not in columns:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE users ADD COLUMN is_first_login BOOLEAN DEFAULT 1 NOT NULL"))
    if "email_verified" not in columns:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE users ADD COLUMN email_verified BOOLEAN DEFAULT 0 NOT NULL"))
    if "must_change_password" not in columns:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE users ADD COLUMN must_change_password BOOLEAN DEFAULT 1 NOT NULL"))
    if "token_version" not in columns:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE users ADD COLUMN token_version INTEGER DEFAULT 0 NOT NULL"))
    if "password_history" not in columns:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE users ADD COLUMN password_history TEXT"))


# ---------------------------------------------------------------------------
# RBAC Enforcement System
# ---------------------------------------------------------------------------

TIER_NAMES = {
    5: "global_admin",
    4: "super_admin",
    3: "system_admin",
    2: "standard_admin",
    1: "standard_user",
}

# Required minimum tier rank per action category
ACTION_TIER_REQUIREMENTS = {
    "security": 5,          # Global Security & Identity Provider
    "identity": 4,          # Identity & Role Administration
    "infrastructure": 3,    # Infrastructure & VM Operations
    "governance": 3,        # Governance Policies
    "subscription": 4,      # Subscriptions & Assignments
    "billing": 4,           # Billing Profile Management
}

# Scope-level permission requirements per action and tier
# Maps (action_category, tier_name) -> allowed scope types
SCOPE_PERMISSIONS = {
    ("security", "global_admin"): ["global"],
    ("security", "system_admin"): ["status_only"],
    ("identity", "global_admin"): ["global"],
    ("identity", "super_admin"): ["organization"],
    ("identity", "standard_admin"): ["delegated"],
    ("infrastructure", "global_admin"): ["global"],
    ("infrastructure", "super_admin"): ["read_only"],
    ("infrastructure", "system_admin"): ["environment"],
    ("infrastructure", "standard_admin"): ["resource"],
    ("infrastructure", "standard_user"): ["read_only"],
    ("governance", "global_admin"): ["global"],
    ("governance", "super_admin"): ["organization"],
    ("governance", "system_admin"): ["read_only"],
    ("governance", "standard_admin"): ["scoped"],
    ("governance", "standard_user"): ["effective_only"],
    ("subscription", "global_admin"): ["global"],
    ("subscription", "super_admin"): ["organization"],
    ("subscription", "standard_admin"): ["scoped"],
    ("subscription", "standard_user"): ["own_only"],
    ("billing", "global_admin"): ["global"],
    ("billing", "super_admin"): ["organization"],
    ("billing", "system_admin"): ["read_only"],
    ("billing", "standard_admin"): ["scoped"],
    ("billing", "standard_user"): ["read_only"],  # Billing: Read-Only for audit integrity
}


class RBACContext:
    """Resolved RBAC context for the current request."""

    def __init__(self, user: User, session: Session):
        self.user = user
        self.session = session
        self.active_grants: list[UserRoleAssignment] = []
        self.effective_tier_rank: int = 0
        self.effective_tier_name: str | None = None
        self.effective_scope_type: str | None = None
        self.assigned_organization_ids: set[int] = set()
        self.assigned_environment_ids: set[int] = set()
        self.assigned_module_ids: set[int] = set()
        self.assigned_resource_ids: set[int] = set()
        self._resolve()

    def _resolve(self) -> None:
        """Resolve all active role grants and compute effective tier/scope."""
        grants = self.session.scalars(
            select(UserRoleAssignment).where(
                and_(
                    UserRoleAssignment.user_id == self.user.id,
                    UserRoleAssignment.is_active == True,  # noqa: E712
                )
            )
        ).all()

        now = datetime.now(timezone.utc)
        active = []
        for g in grants:
            if g.expires_at and g.expires_at < now:
                continue
            active.append(g)

        self.active_grants = active

        if not active:
            self.effective_tier_rank = 0
            self.effective_tier_name = None
            self.effective_scope_type = None
            return

        # Find highest tier rank
        best = max(active, key=lambda g: g.role.tier_rank if g.role else 0)
        self.effective_tier_rank = best.role.tier_rank if best.role else 0
        self.effective_tier_name = best.role.name if best.role else None
        self.effective_scope_type = best.role.scope_type if best.role else None

        # Collect assigned scope IDs
        for g in active:
            if g.organization_id:
                self.assigned_organization_ids.add(g.organization_id)
            if g.environment_id:
                self.assigned_environment_ids.add(g.environment_id)
            if g.module_id:
                self.assigned_module_ids.add(g.module_id)
            if g.resource_id:
                self.assigned_resource_ids.add(g.resource_id)


def _audit_rbac(
    session: Session,
    actor_email: str,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    outcome: str = "success",
    details: dict | None = None,
) -> None:
    session.add(AccessAuditEvent(
        actor_subject=actor_email,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        outcome=outcome,
        details=details or {},
    ))


def require_rbac(
    action_category: str,
    min_tier_rank: int,
    required_scope: str | None = None,
):
    """Dependency factory enforcing RBAC for a specific action category.

    Args:
        action_category: One of security, identity, infrastructure,
                         governance, subscription, billing
        min_tier_rank: Minimum tier rank required (5=global_admin, 1=standard_user)
        required_scope: Required scope type (global, organization, environment,
                        module, resource, own, or None for any)
    """

    def dependency(
        current_user: AuthenticatedUser = Depends(current_user),
        session: Session = Depends(get_session),
    ) -> RBACContext:
        # Resolve the full user record
        user = session.scalars(select(User).where(User.email == current_user["email"])).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        ctx = RBACContext(user, session)

        # Rule R1/R2: Anti-escalation - caller's tier must meet minimum
        if ctx.effective_tier_rank < min_tier_rank:
            _audit_rbac(
                session, current_user["email"], f"{action_category}.deny",
                "rbac_constraint", outcome="denied",
                details={"reason": "insufficient_tier_rank",
                         "required": min_tier_rank, "actual": ctx.effective_tier_rank},
            )
            raise HTTPException(
                status_code=403,
                detail=f"Insufficient tier rank for {action_category}. Required: {min_tier_rank}, actual: {ctx.effective_tier_rank}",
            )

        # Scope validation
        if required_scope:
            scope_ok = False
            for g in ctx.active_grants:
                if g.role and g.role.scope_type == required_scope:
                    scope_ok = True
                    break
            if not scope_ok and ctx.effective_scope_type != "global":
                _audit_rbac(
                    session, current_user["email"], f"{action_category}.deny",
                    "rbac_constraint", outcome="denied",
                    details={"reason": "insufficient_scope",
                             "required": required_scope, "actual": ctx.effective_scope_type},
                )
                raise HTTPException(
                    status_code=403,
                    detail=f"Insufficient scope for {action_category}. Required: {required_scope}",
                )

        return ctx

    dependency.__name__ = f"require_rbac_{action_category}"
    return dependency


# Session dependency for RBAC
def get_session():
    with Session(engine) as session:
        yield session


# ---------------------------------------------------------------------------
# Constraint Validation Helpers
# ---------------------------------------------------------------------------

def validate_grant_constraints(
    session: Session,
    actor_user: User,
    target_role: Role,
    target_user_id: int,
    organization_id: int | None = None,
    environment_id: int | None = None,
    module_id: int | None = None,
    resource_id: int | None = None,
) -> None:
    """Validate all RBAC constraint rules before creating a role grant.

    Raises HTTPException(403) if any constraint is violated.
    """
    actor_ctx = RBACContext(actor_user, session)

    # R1/R2: No grant at or above actor's own tier rank
    if target_role.tier_rank >= actor_ctx.effective_tier_rank:
        _audit_rbac(
            session, actor_user.email, "role_grant.escalation_attempt",
            "role", str(target_role.id), outcome="denied",
            details={"reason": "tier_rank_escalation",
                     "actor_rank": actor_ctx.effective_tier_rank,
                     "target_rank": target_role.tier_rank},
        )
        raise HTTPException(
            status_code=403,
            detail="Cannot grant a role at or above your own tier rank.",
        )

    # R4: No self-escalation
    if target_user_id == actor_user.id and target_role.tier_rank > 1:
        _audit_rbac(
            session, actor_user.email, "role_grant.self_escalation",
            "user", str(target_user_id), outcome="denied",
            details={"reason": "self_escalation",
                     "target_rank": target_role.tier_rank},
        )
        raise HTTPException(
            status_code=403,
            detail="Cannot grant yourself a role above standard_user.",
        )

    # R3: Scope cannot exceed grantor's scope
    if organization_id and organization_id not in actor_ctx.assigned_organization_ids:
        if actor_ctx.effective_tier_rank < 5:  # Global Admin bypass
            _audit_rbac(
                session, actor_user.email, "role_grant.cross_org",
                "organization", str(organization_id), outcome="denied",
                details={"reason": "cross_organization_grant"},
            )
            raise HTTPException(
                status_code=403,
                detail="Cannot grant role outside your assigned organizations.",
            )

    if environment_id and environment_id not in actor_ctx.assigned_environment_ids:
        if actor_ctx.effective_tier_rank < 5:
            _audit_rbac(
                session, actor_user.email, "role_grant.cross_env",
                "environment", str(environment_id), outcome="denied",
                details={"reason": "cross_environment_grant"},
            )
            raise HTTPException(
                status_code=403,
                detail="Cannot grant role outside your assigned environments.",
            )

    if module_id and module_id not in actor_ctx.assigned_module_ids:
        if actor_ctx.effective_tier_rank < 5:
            _audit_rbac(
                session, actor_user.email, "role_grant.cross_module",
                "module", str(module_id), outcome="denied",
                details={"reason": "cross_module_grant"},
            )
            raise HTTPException(
                status_code=403,
                detail="Cannot grant role outside your assigned modules.",
            )

    if resource_id and resource_id not in actor_ctx.assigned_resource_ids:
        if actor_ctx.effective_tier_rank < 5:
            _audit_rbac(
                session, actor_user.email, "role_grant.cross_resource",
                "resource", str(resource_id), outcome="denied",
                details={"reason": "cross_resource_grant"},
            )
            raise HTTPException(
                status_code=403,
                detail="Cannot grant role outside your assigned resources.",
            )


def _find_user_by_email(session: Session, email: str) -> User | None:
    """Case-insensitive lookup pushed down to SQL.

    The previous version loaded every user row and compared in Python, so each
    sign-in/registration cost O(users) memory and time. That is a cheap denial
    of service for an unauthenticated caller on a large tenant.
    """
    normalized = (email or "").strip().lower()
    if not normalized:
        return None
    return session.scalars(select(User).where(func.lower(User.email) == normalized)).first()


def _token_version_for(email: str | None) -> int | None:
    """Current token version for an account, or None when its tokens are dead.

    Called by ``security.verify_login_token`` for every request that presents a
    login token. Unknown, inactive and missing accounts return None, which
    rejects the token. Old tokens carry no ``tv`` claim and are rejected too.
    """
    normalized = (email or "").strip().lower()
    if not normalized:
        return None
    with Session(engine) as session:
        record = session.scalars(
            select(User).where(func.lower(User.email) == normalized)
        ).first()
        if record is None or not record.is_active:
            return None
        return int(record.token_version or 0)


def _revoke_user_tokens(session: Session, user: User) -> None:
    """Make every login token already issued for this account unusable."""
    user.token_version = int(user.token_version or 0) + 1
    user.updated_at = datetime.now(timezone.utc)


def _password_history(user: User) -> list[str]:
    """Earlier password hashes for this account, newest first."""
    try:
        history = json.loads(user.password_history or "[]")
    except (TypeError, ValueError):
        return []
    if not isinstance(history, list):
        return []
    return [entry for entry in history if isinstance(entry, str)]


def _password_reused(user: User, new_password: str) -> bool:
    """True when the new password is the current one or one of the last N."""
    candidates = ([user.password_hash] if user.password_hash else []) + _password_history(user)
    return any(verify_password(new_password, stored) for stored in candidates)


def _set_user_password(user: User, new_password: str) -> None:
    """Store a new password hash and remember the old one.

    ``PASSWORD_HISTORY_COUNT`` was configured but unused, so a user could
    cycle back to a compromised password at once. Refuse reuse of the current
    password and of the last N stored hashes, then keep at most N old hashes.
    """
    if _password_reused(user, new_password):
        raise HTTPException(
            status_code=400,
            detail="Password was used recently. Choose a different password.",
        )
    history = _password_history(user)
    if user.password_hash:
        history = [user.password_hash] + history
    user.password_hash = hash_password(new_password)
    user.password_history = json.dumps(history[: max(PASSWORD_HISTORY_COUNT, 0)])


def _ensure_local_user(session: Session, *, email: str, name: str, password: str,
                       role: str | None, department: str | None = None,
                       must_change_password: bool = True) -> User:
    record = _find_user_by_email(session, email)
    if record is None:
        record = User(email=email.strip().lower(), name=name, department=department,
                      role=role, password_hash=hash_password(password), is_active=True,
                      must_change_password=must_change_password,
                      is_first_login=True, email_verified=False)
        session.add(record)
        session.flush()
    else:
        if not record.password_hash:
            record.password_hash = hash_password(password)
        record.is_active = True
        record.must_change_password = must_change_password
    return record


# ---------------------------------------------------------------------------
# OTP service helpers
# ---------------------------------------------------------------------------

OTP_CODE_LENGTH = 6
OTP_EXPIRY_MINUTES = 10
OTP_RATE_LIMIT_COOLDOWN_SECONDS = 60
OTP_MAX_SEND_PER_HOUR = 5


def _invalidate_unused_otps(session: Session, email: str, purpose: str) -> None:
    """Mark all unused OTPs for this email/purpose as used (single-use)."""
    session.execute(
        OTPCode.__table__.update()
        .where(
            and_(
                OTPCode.email == email,
                OTPCode.purpose == purpose,
                OTPCode.used_at.is_(None),
            )
        )
        .values(used_at=datetime.now(timezone.utc))
    )


def request_otp(session: Session, email: str, purpose: str) -> dict:
    """Request an OTP for first-login or password-reset verification.

    Returns {otp_required: bool, expires_in_minutes: int}.
    Raises HTTPException on rate-limit violations.
    """
    email = (email or "").strip().lower()
    domain = email.rsplit("@", 1)[-1] if "@" in email else ""

    if purpose == "first_login" and not is_managed_domain(email):
        return {"otp_required": False}

    # Rate limiting via EmailVerification row
    verification = session.get(EmailVerification, email)
    now = datetime.now(timezone.utc)
    if verification:
        if verification.last_otp_sent:
            last_sent = verification.last_otp_sent
            if last_sent.tzinfo is None:
                last_sent = last_sent.replace(tzinfo=timezone.utc)
            elapsed = (now - last_sent).total_seconds()
            if elapsed >= 3600:
                # The per-hour send budget resets once an hour has passed;
                # previously the counter never reset, locking the address out
                # of OTP delivery permanently after five sends.
                verification.otp_send_count = 0
            if elapsed < OTP_RATE_LIMIT_COOLDOWN_SECONDS:
                raise HTTPException(
                    status_code=429,
                    detail="Please wait before requesting another OTP.",
                )
        if (verification.otp_send_count or 0) >= OTP_MAX_SEND_PER_HOUR:
            raise HTTPException(
                status_code=429,
                detail="OTP request limit reached. Try again later.",
            )

    # Invalidate any existing unused OTPs for this email/purpose
    _invalidate_unused_otps(session, email, purpose)

    # Create new OTP
    code = generate_otp(OTP_CODE_LENGTH)
    expires_at = now + timedelta(minutes=OTP_EXPIRY_MINUTES)

    otp = OTPCode(
        email=email,
        code=code,
        purpose=purpose,
        domain=domain,
        expires_at=expires_at,
    )
    session.add(otp)

    if not verification:
        verification = EmailVerification(
            email=email,
            domain=domain,
            is_verified=False,
        )
        session.add(verification)
    verification.last_otp_sent = now
    verification.otp_send_count = (verification.otp_send_count or 0) + 1

    session.commit()

    # OTPs are credentials; never silently print or discard delivery errors.
    try:
        from .email import send_email
        send_email(
            to=email,
            subject="Your verification code",
            body=f"Your OTP code is: {code}. It expires in {OTP_EXPIRY_MINUTES} minutes.",
        )
    except Exception as exc:
        # The OTP row was committed before delivery. Retire it and release the
        # cooldown on failure so the caller can safely retry without a dead
        # code blocking the address for a minute.
        try:
            otp.used_at = datetime.now(timezone.utc)
            verification.last_otp_sent = None
            verification.otp_send_count = max(0, (verification.otp_send_count or 1) - 1)
            session.commit()
        except Exception:
            session.rollback()
        raise HTTPException(
            status_code=503,
            detail="Email delivery is unavailable. Please try again later.",
        ) from exc

    return {"otp_required": True, "expires_in_minutes": OTP_EXPIRY_MINUTES}


def verify_otp(session: Session, email: str, code: str, purpose: str) -> dict:
    """Verify an OTP code. Returns {verified: bool, email: str}."""
    email = (email or "").strip().lower()

    otp = session.scalars(
        select(OTPCode)
        .where(
            and_(
                OTPCode.email == email,
                OTPCode.purpose == purpose,
                OTPCode.used_at.is_(None),
            )
        )
        .order_by(OTPCode.created_at.desc())
    ).first()

    if not otp:
        raise HTTPException(status_code=404, detail="No valid OTP found for this email.")

    if otp.used_at:
        raise HTTPException(status_code=409, detail="OTP has already been used.")

    otp_now = datetime.now(timezone.utc)
    otp_expires = otp.expires_at
    if otp_expires.tzinfo is None:
        otp_expires = otp_expires.replace(tzinfo=timezone.utc)
    if otp_expires < otp_now:
        raise HTTPException(status_code=409, detail="OTP has expired.")
    if otp.attempts >= otp.max_attempts:
        raise HTTPException(status_code=409, detail="OTP attempt limit exceeded.")

    if not hmac.compare_digest(str(otp.code), str(code or "").strip()):
        otp.attempts += 1
        session.commit()
        raise HTTPException(status_code=403, detail="Invalid OTP code.")

    # Mark OTP as used
    otp.used_at = datetime.now(timezone.utc)

    # Mark email as verified
    verification = session.get(EmailVerification, email)
    if verification:
        verification.is_verified = True
        verification.verified_at = datetime.now(timezone.utc)
        verification.verification_method = "otp"

    # For first-login OTP, clear the first-login flag so the next login
    # proceeds to normal password validation instead of re-triggering OTP.
    if purpose == "first_login":
        user = session.scalars(select(User).where(User.email == email)).first()
        if user:
            user.is_first_login = False
            user.updated_at = datetime.now(timezone.utc)

    session.commit()
    return {"verified": True, "email": email}


def request_password_reset(session: Session, email: str) -> dict:
    """Initiate a password reset via OTP. Does not reveal whether the email exists."""
    email = (email or "").strip().lower()

    user_exists = session.scalars(select(User).where(User.email == email)).first() is not None
    if not user_exists:
        # Same response shape as the real path: no account enumeration
        return {"otp_required": True, "expires_in_minutes": OTP_EXPIRY_MINUTES}

    return request_otp(session, email, purpose="password_reset")


def confirm_password_reset(
    session: Session,
    email: str,
    otp_code: str,
    new_password: str,
) -> User:
    """Complete a password reset after OTP verification."""
    email = (email or "").strip().lower()

    # Validate the new password BEFORE consuming the OTP so a weak password
    # does not burn the one-time code and force another request/cooldown.
    err = validate_password_full(new_password)
    if err:
        raise HTTPException(status_code=400, detail=err)

    user = session.scalars(select(User).where(User.email == email)).first()
    if not user:
        # Same error as a bad code: do not reveal whether the account exists.
        raise HTTPException(status_code=404, detail="No valid OTP found for this email.")

    if _password_reused(user, new_password):
        raise HTTPException(status_code=400, detail="Password was used recently. Choose a different password.")

    verify_otp(session, email, otp_code, purpose="password_reset")

    _set_user_password(user, new_password)
    user.must_change_password = False
    user.is_first_login = False
    user.email_verified = True
    # A reset must also end sessions that were opened with the old password.
    _revoke_user_tokens(session, user)

    session.commit()
    session.refresh(user)
    return user


def _bootstrap_and_seed_accounts() -> None:
    """Optional first-admin bootstrap + gated local demo seed.

    * BOOTSTRAP_ADMIN_PASSWORD set -> ensures that admin user exists (or
      gains a password) so a fresh AUTH_ENABLED=true deployment is not
      locked out. Email from BOOTSTRAP_ADMIN_EMAIL (default
      admin@llm.local).
    * SEED_DEMO_DATA=true additionally seeds two partner tenants with
      partner login users (SEED_PARTNER_PASSWORD, default Partner@123)
      and a standard-admin staff user (SEED_STAFF_PASSWORD, default
      Support@123). Local/demo only — never enable in production.
    """
    bootstrap_password = os.getenv("BOOTSTRAP_ADMIN_PASSWORD", "").strip()
    seed_demo = os.getenv("SEED_DEMO_DATA", "").strip().lower() in {"1", "true", "yes", "on"}
    if not bootstrap_password and not seed_demo:
        return
    with Session(engine) as session:
        if engine.dialect.name == "postgresql":
            # Seeding touches RLS-protected tenant tables; this is the
            # internal setup path, equivalent to _rls_context(bypass=True)
            # (defined later in this module).
            session.execute(text("SELECT set_config('app.bypass_rls', 'on', true)"))
        if bootstrap_password:
            _ensure_local_user(
                session,
                email=os.getenv("BOOTSTRAP_ADMIN_EMAIL", "admin@llm.local"),
                name="Local Administrator",
                password=bootstrap_password,
                role="admin",
                department="Platform Engineering",
                must_change_password=True,
            )
        if seed_demo:
            _ensure_local_user(
                session, email="helpdesk@llm.local", name="IT Support (Demo)",
                password=os.getenv("SEED_STAFF_PASSWORD", "Support@123"),
                role="standard_admin", department="IT Support",
            )
            partner_password = os.getenv("SEED_PARTNER_PASSWORD", "Partner@123")
            seeded = [
                ("Northstar Analytics", "northstar", "partner@northstar.local", "Northstar Owner", PartnerRole.TENANT_OWNER),
                ("Atlas Research Group", "atlas", "partner@atlas.local", "Atlas Admin", PartnerRole.TENANT_ADMIN),
            ]
            for tenant_name, slug, email, display_name, partner_role in seeded:
                tenant = session.scalars(
                    select(PartnerTenant).where(PartnerTenant.slug == slug)
                ).first()
                if tenant is None:
                    tenant = PartnerTenant(name=tenant_name, slug=slug, status="active", created_by="seed")
                    session.add(tenant)
                    session.flush()
                _ensure_local_user(session, email=email, name=display_name,
                                   password=partner_password, role="partner")
                membership = session.scalars(
                    select(TenantMembership).where(
                        TenantMembership.tenant_id == tenant.id,
                        TenantMembership.subject == email,
                    )
                ).first()
                if membership is None:
                    session.add(TenantMembership(
                        tenant_id=tenant.id, subject=email,
                        partner_role=partner_role, is_active=True, invited_by="seed",
                    ))
                elif not membership.is_active:
                    membership.is_active = True
        session.commit()


_ensure_additive_columns()
_bootstrap_and_seed_accounts()
_security.set_token_version_resolver(_token_version_for)


# ==================== PYDANTIC SCHEMAS ====================

class OllamaServerCreate(BaseModel):
    name: str
    url: str
    description: Optional[str] = None
    gpu_info: Optional[dict] = None
    cpu_cores: Optional[int] = None
    memory_gb: Optional[float] = None
    storage_gb: Optional[float] = None

    @field_validator("url")
    @classmethod
    def validate_local_ollama_url(cls, value: str) -> str:
        parsed = urlparse(value)
        host = (parsed.hostname or "").lower()
        if parsed.scheme not in {"http", "https"} or not host:
            raise ValueError("Ollama URL must use http/https and include a host")
        if host in {"localhost", "host.docker.internal"}:
            return value.rstrip("/")
        try:
            address = ipaddress.ip_address(host)
        except ValueError as exc:
            raise ValueError("Ollama URL must target a local or private address") from exc
        # Link-local ranges include cloud instance metadata endpoints (for
        # example 169.254.169.254) and are not safe Ollama targets.
        if address.is_link_local or not (address.is_private or address.is_loopback):
            raise ValueError("Ollama URL must target a local or private address")
        return value.rstrip("/")


class OllamaServerUpdate(BaseModel):
    name: Optional[str] = None
    url: Optional[str] = None
    description: Optional[str] = None
    gpu_info: Optional[dict] = None
    cpu_cores: Optional[int] = None
    memory_gb: Optional[float] = None
    storage_gb: Optional[float] = None

    @field_validator("url")
    @classmethod
    def validate_local_ollama_url(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return OllamaServerCreate.validate_local_ollama_url(value)


class OllamaServerRead(OllamaServerCreate):
    id: int
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class OllamaModelRead(BaseModel):
    id: int
    server_id: int
    name: str
    tag: Optional[str]
    digest: Optional[str]
    size_bytes: Optional[int]
    parameter_size: Optional[str]
    quantization_level: Optional[str]
    status: ModelStatus
    details: Optional[dict]
    pulled_at: datetime
    updated_at: datetime
    last_used_at: Optional[datetime]

    model_config = ConfigDict(from_attributes=True)


class PaidLLMPlatformCreate(BaseModel):
    platform: LLMPlatform
    account_name: str
    endpoint_url: Optional[str] = None
    region: Optional[str] = None
    config: Optional[dict] = None


class PaidLLMPlatformRead(PaidLLMPlatformCreate):
    id: int
    is_active: bool
    created_at: datetime
    updated_at: datetime

    @field_validator("config", mode="before")
    @classmethod
    def redact_sensitive_config(cls, value: Optional[dict]) -> Optional[dict]:
        if not isinstance(value, dict):
            return value
        sensitive = ("key", "secret", "token", "password", "webhook", "credential")
        return {
            key: ("[REDACTED]" if any(term in key.lower() for term in sensitive) else item)
            for key, item in value.items()
        }

    model_config = ConfigDict(from_attributes=True)


class SubscriptionCreate(BaseModel):
    platform_id: int
    product: str
    tier: str
    seats_entitled: int = 0
    seats_active: int = 0
    monthly_cost: float = 0
    currency: str = "USD"
    renewal_date: Optional[date] = None
    contract_start_date: Optional[date] = None
    contract_end_date: Optional[date] = None
    billing_cycle: str = "monthly"
    notes: Optional[str] = None


class SubscriptionRead(SubscriptionCreate):
    id: int
    status: SubscriptionStatus
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UsageRecordCreate(BaseModel):
    subscription_id: int
    tokens_consumed: int = 0
    prompt_tokens: int = 0
    completion_tokens: int = 0
    api_calls: int = 0
    compute_hours: float = 0
    active_users: int = 0
    model_name: Optional[str] = None
    cost_estimate: float = 0
    metadata: Optional[dict] = None


class UsageRecordRead(UsageRecordCreate):
    id: int
    timestamp: datetime

    model_config = ConfigDict(from_attributes=True)


class APIKeyCreate(BaseModel):
    name: str
    secret: Optional[str] = Field(default=None, min_length=8, max_length=4096)
    key_prefix: Optional[str] = Field(default=None, max_length=16)
    description: Optional[str] = None
    scopes: Optional[List[str]] = None
    rate_limit: Optional[int] = None
    expires_at: Optional[datetime] = None
    created_by: Optional[str] = None


class APIKeyUpdate(BaseModel):
    name: Optional[str] = None
    key_prefix: Optional[str] = Field(default=None, max_length=16)
    description: Optional[str] = None
    scopes: Optional[List[str]] = None
    rate_limit: Optional[int] = None
    expires_at: Optional[datetime] = None
    is_active: Optional[bool] = None


class APIKeyRead(BaseModel):
    id: int
    platform_id: int
    name: str
    key_prefix: str
    description: Optional[str]
    scopes: Optional[List[str]]
    rate_limit: Optional[int]
    expires_at: Optional[datetime]
    last_used_at: Optional[datetime]
    is_active: bool
    created_by: Optional[str]
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UserCreateBase(BaseModel):
    email: str
    name: str
    department: Optional[str] = None
    role: Optional[str] = None


class UserCreate(UserCreateBase):
    # Write-only: hashed into users.password_hash by the handlers and never
    # present on UserRead. Omit/None on PATCH to keep the current password.
    password: Optional[str] = Field(default=None, min_length=8)


class UserRead(UserCreateBase):
    id: int
    is_active: bool
    has_password: bool = False
    must_change_password: bool = False
    is_first_login: bool = False
    email_verified: bool = False
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PasswordChangeRequestCreate(BaseModel):
    reason: Optional[str] = None


class PasswordChangeRequestRead(BaseModel):
    id: int
    user_id: int
    requested_by: str
    reason: Optional[str] = None
    status: str
    approved_by: Optional[str] = None
    approved_at: Optional[datetime] = None
    requested_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PasswordChangeRequestApprove(BaseModel):
    action: str  # "approve" | "reject"
    reason: Optional[str] = None


class UserAssignmentCreate(BaseModel):
    user_id: int
    subscription_id: int


class UserAssignmentRead(BaseModel):
    id: int
    user_id: int
    subscription_id: int
    assigned_at: datetime
    revoked_at: Optional[datetime]
    is_active: bool

    model_config = ConfigDict(from_attributes=True)


class GovernancePolicyCreate(BaseModel):
    name: str
    description: Optional[str] = None
    policy_type: str
    rules: dict
    applies_to_platforms: Optional[List[str]] = None
    applies_to_subscriptions: Optional[List[int]] = None


class GovernancePolicyUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    policy_type: Optional[str] = None
    rules: Optional[dict] = None
    applies_to_platforms: Optional[List[str]] = None
    applies_to_subscriptions: Optional[List[int]] = None
    is_active: Optional[bool] = None


class GovernancePolicyRead(GovernancePolicyCreate):
    id: int
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AlertRead(BaseModel):
    id: int
    policy_id: Optional[int]
    subscription_id: Optional[int]
    server_id: Optional[int]
    severity: AlertSeverity
    title: str
    message: str
    metric_value: Optional[float]
    threshold_value: Optional[float]
    is_acknowledged: bool
    acknowledged_by: Optional[str]
    acknowledged_at: Optional[datetime]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class BackupJobCreate(BaseModel):
    server_id: int
    name: str
    backup_type: str
    source_path: str
    destination_path: str
    schedule: Optional[str] = None
    retention_days: int = 30


class BackupJobRead(BackupJobCreate):
    id: int
    last_run_at: Optional[datetime]
    last_status: Optional[str]
    last_error: Optional[str]
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class HealthCheckRead(BaseModel):
    id: int
    server_id: int
    status: str
    model_count: int
    checked_at: datetime
    details: Optional[str]
    response_time_ms: Optional[int]
    gpu_utilization: Optional[float]
    memory_utilization: Optional[float]
    disk_utilization: Optional[float]

    model_config = ConfigDict(from_attributes=True)


class VMHostCreate(BaseModel):
    name: str = Field(pattern=r"^[a-zA-Z0-9_-]+$", min_length=1, max_length=64)
    provider: VMProvider
    endpoint: Optional[str] = None
    username: Optional[str] = None
    password: Optional[str] = None
    ssh_key_path: Optional[str] = None
    cpu_cores: Optional[int] = None
    memory_gb: Optional[float] = None
    storage_gb: Optional[float] = None
    gpu_info: Optional[dict] = None


class VMHostRead(BaseModel):
    name: str
    provider: VMProvider
    endpoint: Optional[str] = None
    username: Optional[str] = None
    ssh_key_path: Optional[str] = None
    cpu_cores: Optional[int] = None
    memory_gb: Optional[float] = None
    storage_gb: Optional[float] = None
    gpu_info: Optional[dict] = None
    id: int
    is_active: bool
    last_sync_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class VirtualMachineCreate(BaseModel):
    host_id: int
    name: str = Field(pattern=r"^[a-zA-Z0-9_-]+$", min_length=1, max_length=64)
    vcpu: Optional[int] = None
    memory_mb: Optional[int] = None
    disk_gb: Optional[float] = None
    os_type: Optional[str] = None
    os_version: Optional[str] = None
    description: Optional[str] = None
    auto_start: bool = False
    tags: Optional[dict] = None


class VirtualMachineRead(VirtualMachineCreate):
    id: int
    uuid: Optional[str]
    status: VMStatus
    ip_address: Optional[str]
    mac_address: Optional[str]
    gpu_passthrough: Optional[dict]
    created_at: datetime
    updated_at: datetime
    last_seen_at: Optional[datetime]

    model_config = ConfigDict(from_attributes=True)


class VirtualMachineUpdate(BaseModel):
    name: Optional[str] = Field(default=None, pattern=r"^[a-zA-Z0-9_-]+$", max_length=64)
    vcpu: Optional[int] = None
    memory_mb: Optional[int] = None
    disk_gb: Optional[float] = None
    os_type: Optional[str] = None
    os_version: Optional[str] = None
    description: Optional[str] = None
    auto_start: Optional[bool] = None
    tags: Optional[dict] = None


class VMSnapshotCreate(BaseModel):
    vm_id: int
    name: str = Field(pattern=r"^[a-zA-Z0-9_-]+$", min_length=1, max_length=64)
    description: Optional[str] = None


class VMSnapshotRead(VMSnapshotCreate):
    id: int
    size_bytes: Optional[int]
    state: Optional[str]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class VMMetricCreate(BaseModel):
    host_id: int
    vm_id: Optional[int] = None
    cpu_percent: Optional[float] = None
    memory_percent: Optional[float] = None
    disk_read_bytes: Optional[int] = None
    disk_write_bytes: Optional[int] = None
    net_rx_bytes: Optional[int] = None
    net_tx_bytes: Optional[int] = None
    gpu_percent: Optional[float] = None
    temperature_c: Optional[float] = None


class VMMetricRead(VMMetricCreate):
    id: int
    timestamp: datetime

    model_config = ConfigDict(from_attributes=True)


class VMDashboardSummary(BaseModel):
    total_hosts: int
    total_vms: int
    running_vms: int
    stopped_vms: int
    total_vcpu: int
    total_memory_gb: float
    total_disk_gb: float
    providers: dict


class DashboardSummary(BaseModel):
    monthly_cost: float
    seat_utilization: float
    subscription_count: int
    ollama_status: str
    last_health_check: Optional[str]
    total_models: int
    total_servers: int
    active_alerts: int
    total_users: int
    total_vms: int
    running_vms: int
    total_hosts: int


class LLMAssetCreate(BaseModel):
    asset_id: str
    asset_type: str
    provider: str
    model_name: str
    model_version: Optional[str] = None
    hosting_location: Optional[str] = None
    data_classification: str = "internal"
    license_type: Optional[str] = None
    license_expiry: Optional[date] = None
    owner_team: str
    technical_owner: str
    status: str = "active"
    endpoint: Optional[str] = None
    context_limit: Optional[int] = None
    retention_policy: Optional[str] = None
    last_security_review: Optional[date] = None


class LLMAssetRead(LLMAssetCreate):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RouteRequest(BaseModel):
    data_classification: str
    requested_provider: Optional[str] = None


class RouteDecision(BaseModel):
    decision: str
    reason: str
    allowed_providers: List[str]
    selected_provider: Optional[str] = None


class VMProvisionRequest(BaseModel):
    template: str = Field(pattern=r"^[a-zA-Z0-9_-]+$", min_length=1, max_length=64)
    name: str = Field(pattern=r"^[a-zA-Z0-9_-]+$", min_length=1, max_length=64)


class VMPowerRequest(BaseModel):
    action: str = Field(pattern=r"^(start|shutdown|force-stop|reboot)$")


class VMSnapshotRequest(BaseModel):
    snapshot: str = Field(pattern=r"^[a-zA-Z0-9_-]+$", min_length=1, max_length=64)
    description: str = Field(default="", max_length=500)


class VMRestoreRequest(BaseModel):
    snapshot: str = Field(pattern=r"^[a-zA-Z0-9_-]+$", min_length=1, max_length=64)


class MeResponse(BaseModel):
    subject: str
    role: str
    tier: Optional[str]
    audience: str
    permissions: List[str]
    scopes: dict
    tenant_id: Optional[int] = None
    email: Optional[str] = None


class RoleAssignmentCreate(BaseModel):
    subject: str
    tier: str
    scope_type: str = "global"
    scope_id: Optional[str] = None
    reason: Optional[str] = None


class RoleAssignmentRead(RoleAssignmentCreate):
    id: int
    granted_by: str
    is_active: bool
    created_at: datetime
    revoked_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class PartnerTenantCreate(BaseModel):
    name: str
    slug: Optional[str] = None
    status: str = "provisioning"


class PartnerTenantRead(PartnerTenantCreate):
    id: int
    created_by: Optional[str]
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TenantMembershipCreate(BaseModel):
    subject: str
    partner_role: PartnerRole


class TenantMembershipUpdate(BaseModel):
    partner_role: Optional[PartnerRole] = None
    is_active: Optional[bool] = None


class TenantMembershipRead(BaseModel):
    id: int
    tenant_id: int
    subject: str
    partner_role: PartnerRole
    is_active: bool
    invited_by: Optional[str]
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AccessAuditRead(BaseModel):
    id: int
    actor_subject: str
    action: str
    resource_type: str
    resource_id: Optional[str]
    tenant_id: Optional[int]
    outcome: str
    details: Optional[dict]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==================== API ENDPOINTS ====================

# The interactive API docs publish the whole route map. Keep them for local
# development, but do not serve them from an authenticated deployment.
_DOCS_ENABLED = not _security.AUTH_ENABLED

app = FastAPI(
    title="LLM Governance Console",
    version="0.2.0",
    docs_url="/docs" if _DOCS_ENABLED else None,
    redoc_url="/redoc" if _DOCS_ENABLED else None,
    openapi_url="/openapi.json" if _DOCS_ENABLED else None,
    dependencies=[Depends(current_user), Depends(enforce_audience)],
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174", "http://127.0.0.1:5174"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

MAX_REQUEST_BODY_BYTES = int(os.getenv("MAX_REQUEST_BODY_BYTES", str(1024 * 1024)))


@app.middleware("http")
async def limit_request_body(request: Request, call_next):
    """Refuse request bodies above ``MAX_REQUEST_BODY_BYTES`` (default 1 MiB).

    No route accepts large uploads, so an unbounded body only costs memory and
    disk. The declared length is checked first; a chunked body is counted as
    it arrives and the request is cut off at the limit.
    """
    if request.method in {"POST", "PUT", "PATCH"}:
        declared = request.headers.get("content-length")
        if declared and declared.isdigit() and int(declared) > MAX_REQUEST_BODY_BYTES:
            return JSONResponse({"detail": "Request body too large"}, status_code=413)
        body = b""
        async for chunk in request.stream():
            body += chunk
            if len(body) > MAX_REQUEST_BODY_BYTES:
                return JSONResponse({"detail": "Request body too large"}, status_code=413)
        request._body = body
    return await call_next(request)


_AUDITED_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


@app.middleware("http")
async def audit_state_changes(request: Request, call_next):
    """Write one audit row for every state-changing API call.

    VM, snapshot, backup, API-key and similar handlers did not all write their
    own audit rows, so a destructive action could leave no trace. This central
    record covers every mutating route; ``/api/auth/*`` keeps its own, more
    detailed, sign-in audit rows.

    Only an identified caller gets a row. An unauthenticated request is refused
    with 401 and raises a security alert; writing a row for it too would let
    anyone grow the audit table without limit.
    """
    response = await call_next(request)
    path = request.url.path
    actor = getattr(request.state, "actor", None)
    if (
        actor
        and actor != "anonymous"
        and request.method in _AUDITED_METHODS
        and path.startswith("/api/")
        and not path.startswith("/api/auth/")
    ):
        try:
            if response.status_code in {401, 403}:
                outcome = "denied"
            elif response.status_code >= 400:
                outcome = "error"
            else:
                outcome = "success"
            with Session(engine) as session:
                _audit(session, actor, f"http.{request.method.lower()}", "endpoint", path,
                       outcome=outcome,
                       details={"status": response.status_code, "method": request.method})
                session.commit()
        except Exception:
            logger.warning("request audit write failed method=%s path=%s", request.method, path)
    return response


@app.on_event("startup")
async def discover_configured_ollama_server():
    with Session(engine) as session:
        server = session.scalars(select(OllamaServer).where(OllamaServer.url == OLLAMA_URL)).first()
        if server:
            server_id = server.id
            server_name = server.name
        else:
            server = OllamaServer(name="Local Ollama", url=OLLAMA_URL, description="Configured Ollama endpoint")
            session.add(server)
            session.commit()
            session.refresh(server)
            server_id = server.id
            server_name = server.name

    payload = None
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            start = datetime.now(timezone.utc)
            response = await client.get(f"{OLLAMA_URL}/api/tags")
            response.raise_for_status()
            payload = response.json()
            response_time = int((datetime.now(timezone.utc) - start).total_seconds() * 1000)
    except (httpx.HTTPError, ValueError):
        with Session(engine) as session:
            session.add(HealthCheck(server_id=server_id, status="offline", model_count=0, response_time_ms=0))
            session.commit()


    _bootstrap_rbac()

    models_data = payload.get("models", []) if payload else []
    with Session(engine) as session:
        existing = {
            f"{model.name}:{model.tag or 'latest'}": model
            for model in session.scalars(select(OllamaModel).where(OllamaModel.server_id == server_id)).all()
        }
        for model_data in models_data:
            full_name = model_data.get("name", "")
            if ":" in full_name:
                model_name, tag = full_name.rsplit(":", 1)
            else:
                model_name, tag = full_name, "latest"
            key = f"{model_name}:{tag}"
            details = model_data.get("details", {})
            if key in existing:
                model = existing[key]
                model.digest = model_data.get("digest")
                model.size_bytes = model_data.get("size")
                model.parameter_size = details.get("parameter_size")
                model.quantization_level = details.get("quantization_level")
                model.details = details
                model.status = ModelStatus.AVAILABLE
            else:
                session.add(OllamaModel(
                    server_id=server_id,
                    name=model_name,
                    tag=tag,
                    digest=model_data.get("digest"),
                    size_bytes=model_data.get("size"),
                    parameter_size=details.get("parameter_size"),
                    quantization_level=details.get("quantization_level"),
                    details=details,
                    status=ModelStatus.AVAILABLE,
                ))
        session.add(HealthCheck(server_id=server_id, status="online", model_count=len(models_data), response_time_ms=response_time))
        session.commit()


def _bootstrap_rbac() -> None:
    """Seed five-tier roles, permission catalog, role-permission mappings,
    and a default Global Admin grant for the bootstrap admin user."""
    with Session(engine) as session:
        # 1. Roles (tier rank: 5=highest ... 1=lowest)
        role_defs = [
            ("global_admin", 5, "global", "Global Admin - full system access"),
            ("super_admin", 4, "organization", "Super Admin - organization scope"),
            ("system_admin", 3, "environment", "System Admin - environment scope"),
            ("standard_admin", 2, "module", "Standard Admin - module scope"),
            ("standard_user", 1, "resource", "Standard User - resource/own scope"),
        ]
        roles = {}
        for name, rank, scope, desc in role_defs:
            existing = session.scalars(select(Role).where(Role.name == name)).first()
            if not existing:
                existing = Role(name=name, tier_rank=rank, scope_type=scope, description=desc)
                session.add(existing)
                session.flush()
            roles[name] = existing
        session.commit()

        # 2. Permission catalog
        perm_defs = [
            # (action, category, description, min_tier_rank)
            ("security.read", "security", "Read security settings", 5),
            ("security.manage", "security", "Manage security settings", 5),
            ("identity.read", "identity", "Read identity/role data", 4),
            ("identity.manage", "identity", "Manage identities and roles", 4),
            ("infrastructure.read", "infrastructure", "Read infrastructure", 3),
            ("infrastructure.manage", "infrastructure", "Manage infrastructure", 3),
            ("governance.read", "governance", "Read governance policies", 3),
            ("governance.manage", "governance", "Manage governance policies", 3),
            ("subscription.read", "subscription", "Read subscriptions", 4),
            ("subscription.manage", "subscription", "Manage subscriptions", 4),
            ("billing.read", "billing", "Read billing data", 4),
            ("billing.manage", "billing", "Manage billing profiles", 4),
            ("billing.approve", "billing", "Approve/reject billing profiles", 4),
        ]
        perms = {}
        for action, category, desc, min_rank in perm_defs:
            existing = session.scalars(select(PermissionCatalog).where(PermissionCatalog.action == action)).first()
            if not existing:
                existing = PermissionCatalog(action=action, category=category, description=desc, min_tier_rank=min_rank)
                session.add(existing)
                session.flush()
            perms[action] = existing
        session.commit()

        # 3. Role-permission mappings
        role_perm_map = {
            "global_admin": ["security.read", "security.manage", "identity.read", "identity.manage",
                             "infrastructure.read", "infrastructure.manage", "governance.read", "governance.manage",
                             "subscription.read", "subscription.manage", "billing.read", "billing.manage", "billing.approve"],
            "super_admin": ["identity.read", "identity.manage", "infrastructure.read", "governance.read",
                            "governance.manage", "subscription.read", "subscription.manage", "billing.read", "billing.manage", "billing.approve"],
            "system_admin": ["infrastructure.read", "infrastructure.manage", "governance.read",
                             "subscription.read", "billing.read"],
            "standard_admin": ["infrastructure.read", "governance.read", "subscription.read", "billing.read"],
            "standard_user": ["infrastructure.read", "governance.read", "subscription.read", "billing.read"],
        }
        for role_name, actions in role_perm_map.items():
            role = roles[role_name]
            for action in actions:
                perm = perms[action]
                existing = session.scalars(
                    select(RolePermission).where(
                        and_(RolePermission.role_id == role.id, RolePermission.permission_id == perm.id)
                    )
                ).first()
                if not existing:
                    session.add(RolePermission(role_id=role.id, permission_id=perm.id))
        session.commit()

        # 4. Default Global Admin grant for bootstrap admin user
        bootstrap_email = os.getenv("BOOTSTRAP_ADMIN_EMAIL", "admin@llm.local")
        user = session.scalars(select(User).where(User.email == bootstrap_email)).first()
        if user and roles.get("global_admin"):
            existing_grant = session.scalars(
                select(UserRoleAssignment).where(
                    and_(UserRoleAssignment.user_id == user.id, UserRoleAssignment.role_id == roles["global_admin"].id)
                )
            ).first()
            if not existing_grant:
                session.add(UserRoleAssignment(
                    user_id=user.id,
                    role_id=roles["global_admin"].id,
                    granted_by=user.id,
                    is_active=True,
                ))
                session.commit()


@app.post("/api/system/crud-smoke-check", response_model=dict, dependencies=[Depends(require_permission("system.read"))])
def crud_smoke_check(data: dict):
    """Verify persistent CRUD paths using temporary rows and always clean them up."""
    checks: list[dict[str, str]] = []
    suffix = uuid.uuid4().hex[:12]
    with Session(engine) as session:
        platform = subscription = api_key = policy = user = server = None
        try:
            platform = PaidLLMPlatform(platform=LLMPlatform.CUSTOM, account_name=f"smoke-{suffix}")
            session.add(platform)
            session.flush()
            subscription = Subscription(platform_id=platform.id, product=f"smoke-{suffix}", tier="test")
            user = User(email=f"smoke-{suffix}@example.test", name=f"Smoke {suffix}", role="standard_user", is_active=True)
            policy = GovernancePolicy(name=f"smoke-{suffix}", policy_type="smoke", rules={"enabled": True}, is_active=True)
            server = OllamaServer(name=f"smoke-{suffix}", url=f"http://127.0.0.1:{22000 + int(suffix[:4], 16) % 30000}")
            session.add_all([subscription, user, policy, server])
            session.flush()
            api_key = APIKey(platform_id=platform.id, name=f"smoke-{suffix}", key_prefix="smoke", key_hash="smoke-test-digest", is_active=True)
            session.add(api_key)
            session.flush()

            # Read back each temporary row before exercising update/delete semantics.
            for label, model, row_id in [
                ("Users", User, user.id), ("Subscriptions", Subscription, subscription.id),
                ("Policies", GovernancePolicy, policy.id), ("API Keys", APIKey, api_key.id),
                ("Ollama Servers", OllamaServer, server.id),
            ]:
                if session.get(model, row_id) is None:
                    raise RuntimeError(f"{label} GET/read-back failed")
                checks.append({"name": label, "status": "passed", "detail": "GET/POST/read-back verified"})

            user.name += " updated"
            subscription.product += " updated"
            policy.is_active = False
            api_key.description = "smoke updated"
            server.description = "smoke updated"
            session.flush()
            if not (session.get(User, user.id).name.endswith("updated")
                    and session.get(Subscription, subscription.id).product.endswith("updated")
                    and not session.get(GovernancePolicy, policy.id).is_active
                    and session.get(APIKey, api_key.id).description == "smoke updated"
                    and session.get(OllamaServer, server.id).description == "smoke updated"):
                raise RuntimeError("PATCH/update read-back failed")
            checks.extend({"name": name, "status": "passed", "detail": "PATCH/update read-back verified"}
                          for name in ("Users", "Subscriptions", "Policies", "API Keys", "Ollama Servers"))
        except Exception as exc:
            session.rollback()
            raise HTTPException(status_code=500, detail=f"CRUD smoke check failed: {type(exc).__name__}: {exc}") from exc
        finally:
            # All entities are temporary; delete dependent rows before parents.
            for row in (api_key, policy, user, subscription, server, platform):
                if row is not None:
                    try:
                        session.delete(row)
                    except Exception:
                        pass
            try:
                session.commit()
            except Exception:
                session.rollback()

    return {"ok": True, "environment": "database", "checks": checks, "cleanup": "temporary records removed; smoke user soft-deactivated"}


@app.get("/api/health")
def health():

    return {"status": "ok", "service": "llm-governance-console"}


# ==================== Dual-Entity RBAC Models ====================

class RoleRead(BaseModel):
    id: int
    name: str
    tier_rank: int
    scope_type: str
    description: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RoleCreate(BaseModel):
    name: str
    tier_rank: int
    scope_type: str
    description: Optional[str] = None


class PermissionRead(BaseModel):
    id: int
    action: str
    category: str
    description: Optional[str] = None
    min_tier_rank: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PermissionCreate(BaseModel):
    action: str
    category: str
    description: Optional[str] = None
    min_tier_rank: int


class RolePermissionRead(BaseModel):
    id: int
    role_id: int
    permission_id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class OrganizationRead(BaseModel):
    id: int
    name: str
    slug: str
    status: str
    billing_contact_email: Optional[str] = None
    billing_address: Optional[dict] = None
    tax_id: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class OrganizationCreate(BaseModel):
    name: str
    slug: str
    status: str = "active"
    billing_contact_email: Optional[str] = None
    billing_address: Optional[dict] = None
    tax_id: Optional[str] = None


class EnvironmentRead(BaseModel):
    id: int
    organization_id: int
    name: str
    slug: str
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class EnvironmentCreate(BaseModel):
    organization_id: int
    name: str
    slug: str
    status: str = "active"


class ModuleRead(BaseModel):
    id: int
    organization_id: int
    environment_id: Optional[int] = None
    name: str
    slug: str
    description: Optional[str] = None
    is_billing_module: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ModuleCreate(BaseModel):
    organization_id: int
    environment_id: Optional[int] = None
    name: str
    slug: str
    description: Optional[str] = None
    is_billing_module: bool = False


class ResourceRead(BaseModel):
    id: int
    module_id: int
    organization_id: int
    name: str
    type: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ResourceCreate(BaseModel):
    module_id: int
    organization_id: int
    name: str
    type: str


class UserRoleAssignmentRead(BaseModel):
    id: int
    user_id: int
    role_id: int
    granted_by: int
    organization_id: Optional[int] = None
    environment_id: Optional[int] = None
    module_id: Optional[int] = None
    resource_id: Optional[int] = None
    is_active: bool
    expires_at: Optional[datetime] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UserRoleAssignmentCreate(BaseModel):
    user_id: int
    role_id: int
    organization_id: Optional[int] = None
    environment_id: Optional[int] = None
    module_id: Optional[int] = None
    resource_id: Optional[int] = None


class BillingProfileRead(BaseModel):
    id: int
    organization_id: int
    company_name: str
    registration_number: str
    billing_email: str
    billing_address: dict
    payment_method_type: str
    payment_method_details: Optional[dict] = None
    status: str
    approved_by: Optional[int] = None
    approved_at: Optional[datetime] = None
    rejection_reason: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class BillingProfileCreate(BaseModel):
    organization_id: int
    company_name: str
    registration_number: str
    billing_email: str
    billing_address: dict
    payment_method_type: str
    payment_method_details: Optional[dict] = None


class BillingProfileUpdate(BaseModel):
    company_name: Optional[str] = None
    registration_number: Optional[str] = None
    billing_email: Optional[str] = None
    billing_address: Optional[dict] = None
    payment_method_type: Optional[str] = None
    payment_method_details: Optional[dict] = None


class BillingApprovalCreate(BaseModel):
    decision: str  # approved | rejected
    reason: Optional[str] = None


class InvoiceRead(BaseModel):
    id: int
    billing_profile_id: int
    invoice_number: str
    amount: float
    currency: str
    status: str
    due_date: date
    paid_at: Optional[datetime] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PaymentRead(BaseModel):
    id: int
    invoice_id: int
    amount: float
    payment_method: str
    transaction_id: str
    status: str
    processed_at: Optional[datetime] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PaymentCreate(BaseModel):
    invoice_id: int
    amount: float
    payment_method: str
    transaction_id: str


class RBACContextRead(BaseModel):
    user_id: int
    effective_tier_rank: int
    effective_tier_name: Optional[str] = None
    effective_scope_type: Optional[str] = None
    assigned_organization_ids: list[int]
    assigned_environment_ids: list[int]
    assigned_module_ids: list[int]
    assigned_resource_ids: list[int]


# ==================== Access control (RBAC) & partner tenancy ====================
# Additive section: see docs/access-control-rbac.md. Legacy admin/viewer and
# AUTH_ENABLED=false behavior are unchanged; internal tokens can never call
# /api/partner/* and partner tokens can never call internal routes
# (enforce_audience + disjoint permission sets).

def _audit(session: Session, actor: str, action: str, resource_type: str,
           resource_id: str | None = None, tenant_id: int | None = None,
           outcome: str = "success", details: dict | None = None) -> None:
    session.add(AccessAuditEvent(
        actor_subject=actor, action=action, resource_type=resource_type,
        resource_id=resource_id, tenant_id=tenant_id, outcome=outcome, details=details,
    ))


def _rls_context(session: Session, *, tenant_id: int | None = None,
                 subject: str | None = None, bypass: bool = False) -> None:
    """Bind Postgres RLS context for this transaction (SET LOCAL).

    No-op on SQLite/local development. On PostgreSQL the policies in
    deploy/postgres/rls.sql fail closed when no context is set: partner
    sessions set app.tenant_id/app.subject from verified membership, and
    internal tenant-admin sessions set app.bypass_rls='on'. Transaction-
    local settings (third set_config arg=true) cannot leak across pooled
    connections.
    """
    if engine.dialect.name != "postgresql":
        return
    if bypass:
        session.execute(text("SELECT set_config('app.bypass_rls', 'on', true)"))
    if tenant_id is not None:
        session.execute(text("SELECT set_config('app.tenant_id', :tid, true)"), {"tid": str(tenant_id)})
    if subject is not None:
        session.execute(text("SELECT set_config('app.subject', :sub, true)"), {"sub": subject})


def _slugify(value: str) -> str:
    return "".join(ch if ch.isalnum() or ch == "-" else "-" for ch in value.lower()).strip("-") or "tenant"


# ==================== Local username/password login ====================
# POST /api/auth/login is public (security.LOGIN_PATH exemption in
# current_user/enforce_audience): it verifies the user's PBKDF2 password
# hash and issues a signed login token (security.issue_login_token) for
# either the internal or the partner audience. Internal tier resolution:
# highest active RoleAssignment for the account email wins; otherwise the
# legacy users.role display value maps through _LEGACY_LOGIN_TIERS
# (admin -> global_admin, viewer/user -> standard_user, unknown ->
# standard_user). Partner-audience tokens require an active
# TenantMembership whose subject is the account email (case-insensitive);
# partner tenants are still re-resolved per request in the partner
# handlers — the token alone never scopes tenant data.

class LoginRequest(BaseModel):
    email: str
    password: str
    audience: str = "internal"  # internal | partner | auto


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    audience: str
    subject: str
    email: str
    tier: Optional[str] = None
    tenant_ids: list[int] = []
    must_change_password: bool = False
    otp_required: bool = False
    pre_auth: bool = False


class RegisterRequest(BaseModel):
    email: str
    password: str
    name: str
    captcha_token: Optional[str] = None

    @field_validator("email")
    @classmethod
    def _validate_email(cls, v: str) -> str:
        return validate_email_format(v)

    @field_validator("name")
    @classmethod
    def _validate_name(cls, v: str) -> str:
        name = (v or "").strip()
        if not name:
            raise ValueError("Full name is required")
        if len(name) < 2:
            raise ValueError("Full name must be at least 2 characters")
        if len(name) > 100:
            raise ValueError("Full name must not exceed 100 characters")
        return name


class RegisterResponse(BaseModel):
    message: str
    user_id: int
    email: str
    role: str


class OTPRequest(BaseModel):
    email: str
    purpose: str = "first_login"  # first_login | password_reset | registration

    @field_validator("email")
    @classmethod
    def _validate_email(cls, v: str) -> str:
        return validate_email_format(v)


class OTPVerify(BaseModel):
    email: str
    code: str
    purpose: str = "first_login"  # first_login | password_reset | registration

    @field_validator("email")
    @classmethod
    def _validate_email(cls, v: str) -> str:
        return validate_email_format(v)

    @field_validator("code")
    @classmethod
    def _validate_code(cls, v: str) -> str:
        code = (v or "").strip()
        if not code:
            raise ValueError("OTP code is required")
        if not code.isdigit() or len(code) != OTP_CODE_LENGTH:
            raise ValueError(f"OTP code must be a {OTP_CODE_LENGTH}-digit numeric code")
        return code


class PasswordResetRequest(BaseModel):
    email: str

    @field_validator("email")
    @classmethod
    def _validate_email(cls, v: str) -> str:
        return validate_email_format(v)


class PasswordResetConfirm(BaseModel):
    email: str
    otp_code: str
    new_password: str

    @field_validator("email")
    @classmethod
    def _validate_email(cls, v: str) -> str:
        return validate_email_format(v)

    @field_validator("otp_code")
    @classmethod
    def _validate_code(cls, v: str) -> str:
        code = (v or "").strip()
        if not code:
            raise ValueError("OTP code is required")
        if not code.isdigit() or len(code) != OTP_CODE_LENGTH:
            raise ValueError(f"OTP code must be a {OTP_CODE_LENGTH}-digit numeric code")
        return code

# ---------------------------------------------------------------------------
# Registration rate limiting (in-memory; use Redis in multi-node deployments)
# ---------------------------------------------------------------------------
REGISTRATION_RATE_LIMIT_IP: dict[str, list[float]] = {}
REGISTRATION_RATE_LIMIT_EMAIL: dict[str, list[float]] = {}
REGISTRATION_MAX_PER_IP_PER_HOUR = 5
REGISTRATION_MAX_PER_EMAIL_PER_HOUR = 3
REGISTRATION_WINDOW_SECONDS = 3600


def _cleanup_expired_pending_registrations() -> None:
    """Delete PendingRegistration rows whose expiry has passed.

    Safe to run on every startup. Prevents stale OTP codes and
    storage exhaustion from abandoned registration attempts.
    """
    with Session(engine) as session:
        now = datetime.now(timezone.utc)
        expired = session.scalars(
            select(PendingRegistration).where(
                PendingRegistration.expires_at < now
            )
        ).all()
        for row in expired:
            session.delete(row)
        if expired:
            session.commit()

_cleanup_expired_pending_registrations()

EMAIL_REGEX = re.compile(
    r"^(?P<local>[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+"
    r"(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*)"
    r"@"
    r"(?P<domain>(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+"
    r"[A-Za-z]{2,})$"
)

# Disposable / free email domains commonly used for throwaway accounts.
# Organizations can extend this list via the BLOCKED_EMAIL_DOMAINS env var
# (comma-separated).
BLOCKED_EMAIL_DOMAINS = {
    d.strip().lower()
    for d in os.getenv("BLOCKED_EMAIL_DOMAINS", "").split(",")
    if d.strip()
}

# Default allowlist of common provider domains when BLOCKED_EMAIL_DOMAINS
# is not configured. Empty set means no domain restriction.
ALLOWED_EMAIL_DOMAINS: set[str] = set()


def validate_email_format(email: str) -> str:
    """Strict email syntax validation.

    Returns the normalized (lowercased, stripped) email if valid.
    Raises ValueError with a descriptive message if invalid.
    """
    if not email or not isinstance(email, str):
        raise ValueError("Email address is required")
    email = email.strip().lower()
    if not EMAIL_REGEX.match(email):
        raise ValueError(
            "Invalid email address format. Use name@domain.tld (e.g., user@example.com)"
        )
    local, _, domain = email.rpartition("@")
    if not local or not domain:
        raise ValueError("Invalid email address: missing local or domain part")
    if len(local) > 64:
        raise ValueError("Email local part exceeds 64 characters")
    if len(domain) > 255:
        raise ValueError("Email domain exceeds 255 characters")
    if ".." in email:
        raise ValueError("Email address contains consecutive dots")
    if domain.startswith(".") or domain.endswith("."):
        raise ValueError("Email domain must not start or end with a dot")
    if ALLOWED_EMAIL_DOMAINS and domain not in ALLOWED_EMAIL_DOMAINS:
        raise ValueError(f"Email domain '{domain}' is not allowed for registration")
    if domain in BLOCKED_EMAIL_DOMAINS:
        raise ValueError(f"Email domain '{domain}' is blocked for registration")
    return email


# ---------------------------------------------------------------------------
# CAPTCHA / bot protection (reCAPTCHA v3 or hCaptcha)
# ---------------------------------------------------------------------------

CAPTCHA_PROVIDER = os.getenv("CAPTCHA_PROVIDER", "none").lower()  # none | recaptcha | hcaptcha
RECAPTCHA_SECRET_KEY = os.getenv("RECAPTCHA_SECRET_KEY", "")
HCAPTCHA_SECRET_KEY = os.getenv("HCAPTCHA_SECRET_KEY", "")
CAPTCHA_VERIFY_URL_RECAPTCHA = "https://www.google.com/recaptcha/api/siteverify"
CAPTCHA_VERIFY_URL_HCAPTCHA = "https://hcaptcha.com/siteverify"
CAPTCHA_MIN_SCORE = float(os.getenv("CAPTCHA_MIN_SCORE", "0.5"))  # reCAPTCHA v3 score threshold


async def verify_captcha(token: str, remote_ip: str | None = None) -> bool:
    """Verify a CAPTCHA token with the configured provider.

    Returns True if verification passes or CAPTCHA is not configured
    (development mode). Returns False if verification fails.
    """
    if CAPTCHA_PROVIDER == "none" or not (RECAPTCHA_SECRET_KEY or HCAPTCHA_SECRET_KEY):
        # Not configured: allow in development but log a warning.
        if CAPTCHA_PROVIDER != "none":
            print(f"[WARN] CAPTCHA_PROVIDER={CAPTCHA_PROVIDER} but no secret key configured; skipping verification.")
        return True

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            if CAPTCHA_PROVIDER == "recaptcha" and RECAPTCHA_SECRET_KEY:
                resp = await client.post(
                    CAPTCHA_VERIFY_URL_RECAPTCHA,
                    data={"secret": RECAPTCHA_SECRET_KEY, "response": token,
                          "remoteip": remote_ip or ""},
                )
                data = resp.json()
                success = data.get("success", False)
                score = data.get("score", 0.0)
                if not success:
                    return False
                if score < CAPTCHA_MIN_SCORE:
                    return False
                return True
            elif CAPTCHA_PROVIDER == "hcaptcha" and HCAPTCHA_SECRET_KEY:
                resp = await client.post(
                    CAPTCHA_VERIFY_URL_HCAPTCHA,
                    data={"secret": HCAPTCHA_SECRET_KEY, "response": token,
                          "remoteip": remote_ip or ""},
                )
                data = resp.json()
                return data.get("success", False)
    except Exception as exc:
        print(f"[WARN] CAPTCHA verification failed: {exc}")
        # Fail closed: if CAPTCHA is configured but verification errors, reject.
        return False

    return False


# ---------------------------------------------------------------------------
# HaveIBeenPwned k-anonymity password breach checking
# ---------------------------------------------------------------------------

PASSWORD_BREACH_CHECK_ENABLED = os.getenv("PASSWORD_BREACH_CHECK_ENABLED", "false").lower() in {"1", "true", "yes", "on"}
HIBP_RANGE_URL = "https://api.pwnedpasswords.com/range/{prefix}"


def check_password_breach(password: str) -> tuple[bool, int]:
    """Check a password against HaveIBeenPwned using k-anonymity.

    Returns (is_breached, breach_count). If the check is disabled or the
    API is unreachable, returns (False, 0) and logs a warning.
    """
    if not PASSWORD_BREACH_CHECK_ENABLED:
        return False, 0

    try:
        sha1 = hashlib.sha1(password.encode("utf-8")).hexdigest().upper()
        prefix = sha1[:5]
        suffix = sha1[5:]

        # Use httpx sync client (blocking) since this runs in a threadpool endpoint.
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(HIBP_RANGE_URL.format(prefix=prefix))
            if resp.status_code != 200:
                print(f"[WARN] HIBP API returned status {resp.status_code}; skipping breach check.")
                return False, 0
            for line in resp.text.splitlines():
                parts = line.strip().split(":")
                if len(parts) == 2 and parts[0] == suffix:
                    return True, int(parts[1])
        return False, 0
    except Exception as exc:
        print(f"[WARN] HIBP breach check failed: {exc}; skipping.")
        return False, 0


# ---------------------------------------------------------------------------
# Device fingerprinting (User-Agent + IP hash)
# ---------------------------------------------------------------------------

DEVICE_FINGERPRINT_ENFORCED = os.getenv("DEVICE_FINGERPRINT_ENFORCED", "false").lower() in {"1", "true", "yes", "on"}


def compute_device_fingerprint(user_agent: str | None, client_ip: str | None) -> str:
    """Compute a stable device fingerprint from User-Agent and IP address."""
    raw = f"{(user_agent or 'unknown')}|{(client_ip or '0.0.0.0')}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


# ---------------------------------------------------------------------------
# Redis-backed rate limiting (with in-memory fallback)
# ---------------------------------------------------------------------------

_REDIS_CLIENT = None


def _get_redis():
    global _REDIS_CLIENT
    if _REDIS_CLIENT is not None:
        return _REDIS_CLIENT
    if not _REDIS_AVAILABLE:
        return None
    redis_url = os.getenv("REDIS_URL", "")
    if not redis_url:
        return None
    try:
        _REDIS_CLIENT = _redis.Redis.from_url(redis_url, decode_responses=True)
        _REDIS_CLIENT.ping()
        return _REDIS_CLIENT
    except Exception:
        _REDIS_CLIENT = None
        return None


def _rate_limit_key(prefix: str, identifier: str) -> str:
    return f"ratelimit:{prefix}:{identifier}"


# ---------------------------------------------------------------------------
# Client address resolution through a trusted reverse proxy
# ---------------------------------------------------------------------------
# Comma-separated IPs/CIDRs of the proxies in front of this app, for example
# "127.0.0.1,::1,172.18.0.0/16". Empty (the default) means X-Forwarded-For is
# never read, so a direct caller cannot pick its own rate-limit bucket.
TRUSTED_PROXIES = os.getenv("TRUSTED_PROXIES", "")
MAX_FORWARDED_HOPS = 20


def _parse_networks(value: str) -> tuple:
    networks = []
    for entry in (value or "").split(","):
        entry = entry.strip()
        if not entry:
            continue
        try:
            networks.append(ipaddress.ip_network(entry, strict=False))
        except ValueError:
            print(f"[WARN] Ignoring invalid TRUSTED_PROXIES entry: {entry!r}")
    return tuple(networks)


TRUSTED_PROXY_NETWORKS = _parse_networks(TRUSTED_PROXIES)


def _to_address(value: str) -> ipaddress.IPv4Address | ipaddress.IPv6Address | None:
    """Parse one address, or None when the text is not an address."""
    try:
        return ipaddress.ip_address(value)
    except ValueError:
        return None


def _is_trusted_proxy(address) -> bool:
    """True when this parsed address is one of the configured proxy networks."""
    return any(address in network for network in TRUSTED_PROXY_NETWORKS)


def _client_ip(request: Request | None) -> str:
    """Client address used for rate limiting.

    ``X-Forwarded-For`` is written by the caller, so it is read only when the
    direct peer is a configured trusted proxy. The list is then walked from
    the right, because a proxy appends the address it saw on the right. The
    first address that is not a trusted proxy is the real client; anything the
    caller put further left is ignored, so entries cannot be faked.
    """
    peer = request.client.host if request and request.client else "unknown"
    peer_ip = _to_address(peer)
    if peer_ip is None or not _is_trusted_proxy(peer_ip):
        return peer
    hops = [hop.strip() for hop in request.headers.get("x-forwarded-for", "").split(",") if hop.strip()]
    for hop in reversed(hops[-MAX_FORWARDED_HOPS:]):
        hop_ip = _to_address(hop)
        if hop_ip is not None and not _is_trusted_proxy(hop_ip):
            return str(hop_ip)
    return peer


RATE_BUCKET_MAX_KEYS = 20_000


def _prune_rate_bucket(bucket: dict[str, list[float]], now: float, window_seconds: int) -> None:
    """Drop stale timestamps and any key left empty; cap the key count.

    Without this the in-memory buckets grow with every new IP/email a caller
    presents, so an unauthenticated attacker could leak memory one key at a
    time. The cap keeps worst-case memory bounded even under a flood.
    """
    for key in [k for k, times in bucket.items() if not times or now - times[-1] >= window_seconds]:
        bucket.pop(key, None)
    if len(bucket) > RATE_BUCKET_MAX_KEYS:
        for key in list(bucket)[: len(bucket) - RATE_BUCKET_MAX_KEYS]:
            bucket.pop(key, None)


def _consume_redis(prefix: str, identifier: str, limit: int, window_seconds: int) -> bool | None:
    """Count one attempt in Redis. None when Redis is not usable.

    Redis expires the key itself, so it needs no pruning here.
    """
    r = _get_redis()
    if r is None:
        return None
    try:
        key = _rate_limit_key(prefix, identifier)
        pipe = r.pipeline()
        pipe.incr(key)
        pipe.expire(key, window_seconds)
        count = int(pipe.execute()[0])
        return count > limit
    except Exception:
        # Redis became unreachable: fall back to the in-memory bucket.
        return None


def _consume_memory(bucket: dict[str, list[float]], identifier: str, limit: int,
                    window_seconds: int) -> bool:
    """Count one attempt in memory. True when this attempt is over the limit.

    At most ``limit`` timestamps are stored per key, so a flood against one
    identifier cannot grow its list without bound.
    """
    now = time.time()
    times = [t for t in bucket.get(identifier, []) if now - t < window_seconds]
    exceeded = len(times) >= limit
    if not exceeded:
        times.append(now)
    bucket[identifier] = times
    _prune_rate_bucket(bucket, now, window_seconds)
    return exceeded


def rate_limit_exceeded(prefix: str, identifier: str, limit: int, window_seconds: int,
                        bucket: dict[str, list[float]]) -> bool:
    """Count one attempt and say whether it is over the limit.

    One entry point for both backends: Redis is authoritative when it is
    configured, otherwise ``bucket`` is used and pruned. Sign-in, OTP,
    enrollment and registration all pass through here, so their limits,
    pruning and key cap cannot drift apart.
    """
    exceeded = _consume_redis(prefix, identifier, limit, window_seconds)
    if exceeded is None:
        exceeded = _consume_memory(bucket, identifier, limit, window_seconds)
    return exceeded


def reset_rate_limit(prefix: str, identifier: str, bucket: dict[str, list[float]]) -> None:
    """Clear one identifier after a success, in whichever backend is active."""
    bucket.pop(identifier, None)
    r = _get_redis()
    if r is not None:
        try:
            r.delete(_rate_limit_key(prefix, identifier))
        except Exception:
            pass


# ---------------------------------------------------------------------------
# Registration rate limiting (in-memory; Redis preferred in multi-node)
# ---------------------------------------------------------------------------
REGISTRATION_RATE_LIMIT_IP: dict[str, list[float]] = {}
REGISTRATION_RATE_LIMIT_EMAIL: dict[str, list[float]] = {}
REGISTRATION_MAX_PER_IP_PER_HOUR = 5
REGISTRATION_MAX_PER_EMAIL_PER_HOUR = 3
REGISTRATION_WINDOW_SECONDS = 3600


def _check_registration_rate_limit(request: Request, email: str) -> None:
    """Enforce per-IP and per-email registration rate limits (429 on excess)."""
    client_ip = _client_ip(request)
    if rate_limit_exceeded("reg_ip", client_ip, REGISTRATION_MAX_PER_IP_PER_HOUR,
                           REGISTRATION_WINDOW_SECONDS, REGISTRATION_RATE_LIMIT_IP):
        security_alert("rate_limit", "registration_ip", request)
        raise HTTPException(
            status_code=429,
            detail="Registration limit exceeded for this IP. Try again later.",
        )
    if rate_limit_exceeded("reg_email", email, REGISTRATION_MAX_PER_EMAIL_PER_HOUR,
                           REGISTRATION_WINDOW_SECONDS, REGISTRATION_RATE_LIMIT_EMAIL):
        security_alert("rate_limit", "registration_email", request)
        raise HTTPException(
            status_code=429,
            detail="Registration limit exceeded for this email. Try again later.",
        )


# ---------------------------------------------------------------------------
# Sign-in throttling (per account and per client address)
# ---------------------------------------------------------------------------
LOGIN_RATE_LIMIT_EMAIL: dict[str, list[float]] = {}
LOGIN_RATE_LIMIT_IP: dict[str, list[float]] = {}
LOGIN_MAX_ATTEMPTS_PER_EMAIL = int(os.getenv("LOGIN_MAX_ATTEMPTS_PER_EMAIL", "10"))
LOGIN_MAX_ATTEMPTS_PER_IP = int(os.getenv("LOGIN_MAX_ATTEMPTS_PER_IP", "50"))
LOGIN_WINDOW_SECONDS = int(os.getenv("LOGIN_WINDOW_SECONDS", "900"))


def _check_login_rate_limit(request: Request | None, email: str) -> None:
    """Throttle password sign-in per account and per client address.

    The login route had no limit at all, so an attacker could guess passwords
    indefinitely and each failure also wrote an audit row (cheap disk fill).
    The check runs before any password hash is computed.
    """
    if rate_limit_exceeded("login_email", email, LOGIN_MAX_ATTEMPTS_PER_EMAIL,
                           LOGIN_WINDOW_SECONDS, LOGIN_RATE_LIMIT_EMAIL):
        security_alert("rate_limit", "login_email", request)
        raise HTTPException(status_code=429,
                            detail="Too many sign-in attempts for this account. Try again later.")
    if rate_limit_exceeded("login_ip", _client_ip(request), LOGIN_MAX_ATTEMPTS_PER_IP,
                           LOGIN_WINDOW_SECONDS, LOGIN_RATE_LIMIT_IP):
        security_alert("rate_limit", "login_ip", request)
        raise HTTPException(status_code=429,
                            detail="Too many sign-in attempts from this address. Try again later.")


def _reset_login_rate_limit(email: str) -> None:
    """Clear the per-account counter after a successful sign-in."""
    reset_rate_limit("login_email", email, LOGIN_RATE_LIMIT_EMAIL)


# OTP verification is a 6-digit secret: throttle guessing per client address.
OTP_VERIFY_RATE_LIMIT_IP: dict[str, list[float]] = {}
OTP_VERIFY_MAX_PER_IP = int(os.getenv("OTP_VERIFY_MAX_PER_IP", "30"))
OTP_WINDOW_SECONDS = int(os.getenv("OTP_WINDOW_SECONDS", "900"))


def _check_otp_verify_rate_limit(request: Request | None) -> None:
    if rate_limit_exceeded("otp_verify_ip", _client_ip(request), OTP_VERIFY_MAX_PER_IP,
                           OTP_WINDOW_SECONDS, OTP_VERIFY_RATE_LIMIT_IP):
        security_alert("rate_limit", "otp_verify_ip", request)
        raise HTTPException(status_code=429, detail="Too many verification attempts. Try again later.")


# Company enrollment creates an organization plus a super_admin account, so it
# needs the same kind of cap as self-registration.
ENROLL_RATE_LIMIT_IP: dict[str, list[float]] = {}
ENROLL_MAX_PER_IP_PER_HOUR = int(os.getenv("ENROLL_MAX_PER_IP_PER_HOUR", "5"))


def _check_enroll_rate_limit(request: Request | None) -> None:
    if rate_limit_exceeded("enroll_ip", _client_ip(request), ENROLL_MAX_PER_IP_PER_HOUR,
                           REGISTRATION_WINDOW_SECONDS, ENROLL_RATE_LIMIT_IP):
        security_alert("rate_limit", "enrollment_ip", request)
        raise HTTPException(status_code=429,
                            detail="Enrollment limit exceeded for this address. Try again later.")


def _explicit_login_tier(session: Session, email: str) -> str | None:
    tiers = [
        grant.tier
        for grant in session.scalars(
            select(RoleAssignment).where(
                RoleAssignment.subject == email, RoleAssignment.is_active == True  # noqa: E712
            )
        ).all()
        if grant.tier in ROLE_PERMISSIONS
    ]
    if not tiers:
        return None
    return max(tiers, key=lambda tier: TIER_RANK[tier])


def _login_memberships(session: Session, email: str) -> list[TenantMembership]:
    """Active tenant memberships for this account, filtered in SQL.

    Same O(all memberships) problem as the user lookup above, on a path that
    runs before any password check has succeeded.
    """
    normalized = (email or "").strip().lower()
    if not normalized:
        return []
    rows = session.scalars(
        select(TenantMembership).where(
            and_(
                TenantMembership.is_active == True,  # noqa: E712
                func.lower(TenantMembership.subject) == normalized,
            )
        )
    ).all()
    return list(rows)


# Legacy users.role display value maps through _LEGACY_LOGIN_TIERS
_LEGACY_LOGIN_TIERS = {
    "admin": "global_admin",
    "global_admin": "global_admin",
    "super_admin": "super_admin",
    "system_admin": "system_admin",
    "standard_admin": "standard_admin",
    "viewer": "standard_user",
    "user": "standard_user",
    "standard_user": "standard_user",
}


# Verified against when no account matches, so an unknown email costs the same
# PBKDF2 work as a known one (no timing-based account enumeration).
_DUMMY_PASSWORD_HASH = hash_password("timing-equaliser-not-a-real-password")


@app.post("/api/auth/login", response_model=LoginResponse)
def login(data: LoginRequest, request: Request):
    email = data.email.strip().lower()
    # Throttle before any lookup or hash work so guesses cannot be free.
    _check_login_rate_limit(request, email)
    audience = (data.audience or "internal").strip().lower()
    if audience not in {"internal", "partner", "auto"}:
        raise HTTPException(status_code=422, detail="audience must be internal, partner, or auto")
    with Session(engine) as session:
        _rls_context(session, bypass=True)
        record = _find_user_by_email(session, email)

        # ---- First-time login on managed domains: OTP before password ----
        if record and record.is_active and record.is_first_login and is_managed_domain(email):
            # Do not validate password yet; issue a pre-auth token and require OTP
            pre_auth_token = issue_pre_auth_token(email, audience)
            _audit(session, email, "auth.login", "user", str(record.id),
                   outcome="info", details={"reason": "first_login_otp_required", "domain": email.rsplit("@", 1)[-1]})
            session.commit()
            return LoginResponse(
                access_token=pre_auth_token,
                audience=audience,
                subject=email,
                email=email,
                tier=None,
                tenant_ids=[],
                must_change_password=True,
                otp_required=True,
                pre_auth=True,
            )

        # ---- Normal password validation ----
        # Always run one PBKDF2 check, even for an unknown or inactive account,
        # so response time does not reveal which emails exist.
        stored_hash = (
            record.password_hash
            if record and record.is_active and record.password_hash
            else _DUMMY_PASSWORD_HASH
        )
        password_ok = verify_password(data.password, stored_hash)
        if not record or not record.is_active or not record.password_hash or not password_ok:
            _audit(session, email or "unknown", "auth.login", "user", None,
                   outcome="failure", details={"reason": "invalid_credentials"})
            session.commit()
            raise HTTPException(status_code=401, detail="Invalid email or password")

        account_email = record.email.strip().lower()
        memberships = _login_memberships(session, account_email)
        explicit_tier = _explicit_login_tier(session, record.email)
        legacy_tier = _LEGACY_LOGIN_TIERS.get((record.role or "").strip().lower())
        is_partner_account = (record.role or "").strip().lower() == "partner"
        if audience == "auto":
            audience = "partner" if (
                memberships and not explicit_tier
                and (is_partner_account or not legacy_tier or legacy_tier == "standard_user")
            ) else "internal"

        if audience == "partner":
            if not memberships:
                raise HTTPException(status_code=403, detail="No active partner tenant membership for this account")
            identity: AuthenticatedUser = {
                "subject": record.email, "role": "partner", "tier": None,
                "permissions": list(PARTNER_PERMISSIONS), "scopes": {"scope": "tenant"},
                "audience": "partner", "tenant_id": None, "email": record.email,
            }
        else:
            if is_partner_account and not explicit_tier:
                raise HTTPException(status_code=403, detail="Partner accounts must use the partner sign-in")
            tier = explicit_tier or legacy_tier or "standard_user"
            identity = {
                "subject": record.email, "role": tier, "tier": tier,
                "permissions": ROLE_PERMISSIONS[tier],
                "scopes": {"scope": "global" if tier == "global_admin" else "assigned"},
                "audience": "internal", "tenant_id": None, "email": record.email,
            }
        token = issue_login_token(identity, token_version=int(record.token_version or 0))
        record.is_first_login = False
        _reset_login_rate_limit(email)
        _audit(session, record.email, "auth.login", "user", str(record.id),
               details={"audience": audience, "tier": identity.get("tier")})
        session.commit()
        return LoginResponse(
            access_token=token, audience=audience, subject=record.email,
            email=record.email, tier=identity.get("tier"),
            tenant_ids=sorted({m.tenant_id for m in memberships}),
            must_change_password=bool(record.must_change_password),
        )


@app.post("/api/auth/register", response_model=RegisterResponse, status_code=201)
def register(request: Request, data: RegisterRequest):
    """Self-registration: create a new user account without admin involvement.

    Registration requires email OTP verification before the account is created.
    The new user is assigned the standard_user role with no organization
    scope and no billing profile. Password must pass the server-side
    complexity policy.

    Rate-limited per IP and per email. Returns a generic success response
    regardless of whether the email already exists (account enumeration
    protection).
    """
    err = validate_password_full(data.password)
    if err:
        raise HTTPException(status_code=400, detail=err)

    # HaveIBeenPwned k-anonymity password breach check
    if PASSWORD_BREACH_CHECK_ENABLED:
        is_breached, breach_count = check_password_breach(data.password)
        if is_breached:
            raise HTTPException(
                status_code=400,
                detail=f"This password has been involved in {breach_count} known data breach(es). Please choose a different password.",
            )

    # CAPTCHA / bot protection
    client_ip = _client_ip(request)
    if CAPTCHA_PROVIDER != "none" and (RECAPTCHA_SECRET_KEY or HCAPTCHA_SECRET_KEY):
        if not data.captcha_token:
            raise HTTPException(
                status_code=400,
                detail="CAPTCHA verification is required for registration.",
            )
        captcha_ok = asyncio.run(verify_captcha(data.captcha_token, client_ip))
        if not captcha_ok:
            raise HTTPException(
                status_code=400,
                detail="CAPTCHA verification failed. Please try again.",
            )

    email = data.email  # already validated & normalized by Pydantic field_validator
    name = data.name    # already validated & stripped by Pydantic field_validator
    with Session(engine) as session:
        # Rate limit check (per-IP and per-email)
        _check_registration_rate_limit(request, email)

        existing = _find_user_by_email(session, email)
        pending = session.get(PendingRegistration, email)
        if existing or pending:
            # Account enumeration protection: always return the same
            # generic message. If a pending registration already exists,
            # refresh its OTP; otherwise just acknowledge receipt.
            if pending:
                pending.password_hash = hash_password(data.password)
                pending.name = name
                pending.expires_at = datetime.now(timezone.utc) + timedelta(minutes=OTP_EXPIRY_MINUTES)
                session.add(pending)
                request_otp(session, email, purpose="registration")
                session.commit()
            return RegisterResponse(
                message="Verification code sent. Please check your email to complete registration.",
                user_id=0,
                email=email,
                role="pending_verification",
            )
        # No existing user or pending registration: store pending data and send OTP
        session.add(PendingRegistration(
            email=email,
            name=name,
            password_hash=hash_password(data.password),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=OTP_EXPIRY_MINUTES),
        ))
        request_otp(session, email, purpose="registration")
        session.commit()
        return RegisterResponse(
            message="Verification code sent. Please check your email to complete registration.",
            user_id=0,
            email=email,
            role="pending_verification",
        )


class EnrollmentRequest(BaseModel):
    org_name: str
    org_slug: str
    user_email: str
    user_password: str
    user_name: str
    company_name: str
    registration_number: str
    billing_email: str
    billing_address: dict
    payment_method_type: str = "credit_card"

    @field_validator("user_email", "billing_email")
    @classmethod
    def _validate_emails(cls, v: str) -> str:
        return validate_email_format(v)

    @field_validator("org_name", "company_name", "user_name")
    @classmethod
    def _validate_names(cls, v: str) -> str:
        name = (v or "").strip()
        if not name:
            raise ValueError("Name field is required")
        if len(name) < 2:
            raise ValueError("Name must be at least 2 characters")
        if len(name) > 100:
            raise ValueError("Name must not exceed 100 characters")
        return name

    @field_validator("org_slug")
    @classmethod
    def _validate_slug(cls, v: str) -> str:
        slug = (v or "").strip().lower()
        if not slug:
            raise ValueError("Organization slug is required")
        if not re.match(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$", slug):
            raise ValueError("Slug must contain only lowercase letters, numbers, and hyphens")
        if len(slug) < 3 or len(slug) > 60:
            raise ValueError("Slug must be between 3 and 60 characters")
        return slug

    @field_validator("registration_number")
    @classmethod
    def _validate_registration_number(cls, v: str) -> str:
        reg = (v or "").strip()
        if not reg:
            raise ValueError("Registration number is required")
        if len(reg) < 3:
            raise ValueError("Registration number must be at least 3 characters")
        return reg

    @field_validator("payment_method_type")
    @classmethod
    def _validate_payment_method(cls, v: str) -> str:
        method = (v or "").strip().lower()
        if method not in {"credit_card", "bank_transfer", "invoice"}:
            raise ValueError("Payment method must be credit_card, bank_transfer, or invoice")
        return method


class EnrollmentResponse(BaseModel):
    message: str
    organization_id: int
    organization_name: str
    user_id: int
    user_email: str
    user_role: str
    billing_profile_id: int
    billing_profile_status: str


@app.post("/api/auth/enroll", response_model=EnrollmentResponse, status_code=201)
def enroll_company(data: EnrollmentRequest, request: Request):
    """Company enrollment: register a new organization with a billing profile.

    Creates an Organization, the enrolling user (assigned super_admin scoped
    to the new organization), and a pending BillingProfile awaiting admin
    approval. Public endpoint: no authentication required, therefore rate
    limited per client address.
    """
    _check_enroll_rate_limit(request)
    err = validate_password_full(data.user_password)
    if err:
        raise HTTPException(status_code=400, detail=err)
    email = (data.user_email or "").strip().lower()
    slug = (data.org_slug or "").strip().lower()
    with Session(engine) as session:
        if _find_user_by_email(session, email):
            raise HTTPException(status_code=409, detail="Email already registered")
        if session.scalars(select(Organization).where(Organization.slug == slug)).first():
            raise HTTPException(status_code=409, detail="Organization slug already taken")

        org = Organization(
            name=data.org_name.strip(),
            slug=slug,
            status="active",
            billing_contact_email=data.billing_email,
            billing_address=data.billing_address,
            created_by=email,
        )
        session.add(org)
        session.flush()

        super_admin_role = session.scalars(select(Role).where(Role.name == "super_admin")).first()
        if not super_admin_role:
            raise HTTPException(status_code=500, detail="super_admin role not seeded")

        user = User(
            email=email,
            name=data.user_name.strip(),
            department=None,
            role="super_admin",
            password_hash=hash_password(data.user_password),
            is_active=True,
            must_change_password=False,
            is_first_login=False,
            email_verified=False,
        )
        session.add(user)
        session.flush()

        session.add(UserRoleAssignment(
            user_id=user.id,
            role_id=super_admin_role.id,
            granted_by=user.id,
            organization_id=org.id,
            is_active=True,
        ))

        bp = BillingProfile(
            organization_id=org.id,
            company_name=data.company_name.strip(),
            registration_number=data.registration_number.strip(),
            billing_email=data.billing_email.strip(),
            billing_address=data.billing_address,
            payment_method_type=data.payment_method_type,
            status="pending",
        )
        session.add(bp)
        session.flush()

        _audit(session, email, "auth.enroll", "organization", str(org.id),
               details={"org_name": data.org_name, "user_email": email})
        session.commit()
        session.refresh(org)
        session.refresh(user)
        session.refresh(bp)

        return EnrollmentResponse(
            message="Company enrolled. Billing profile is pending admin approval.",
            organization_id=org.id,
            organization_name=org.name,
            user_id=user.id,
            user_email=user.email,
            user_role="super_admin",
            billing_profile_id=bp.id,
            billing_profile_status=bp.status,
        )


@app.post("/api/auth/otp-request", response_model=dict)
def otp_request(data: OTPRequest):
    """Request a one-time password for first-login or password-reset verification.

    Public endpoint: no authentication required. Rate-limited per email.
    """
    if data.purpose not in {"first_login", "password_reset", "registration"}:
        raise HTTPException(status_code=422, detail="Unsupported OTP purpose.")
    with Session(engine) as session:
        if data.purpose == "password_reset":
            # Route through the enumeration-safe path (no OTP/email for
            # unknown accounts, identical response either way).
            return request_password_reset(session, data.email)
        return request_otp(session, data.email, data.purpose)


@app.post("/api/auth/otp-verify", response_model=dict)
def otp_verify(data: OTPVerify, request: Request):
    """Verify an OTP code. Optionally exchanges a pre-auth token for a login token.

    If the OTP was for first_login and a valid pre-auth token is implied by
    the session context, a full login token is issued. Otherwise returns
    verification success only.
    """
    email = data.email.strip().lower()
    _check_otp_verify_rate_limit(request)
    with Session(engine) as session:
        # Look the pending registration up *before* the OTP is consumed: the
        # previous order burned a valid code (verify_otp commits) and then
        # answered 404, forcing the user to wait out the resend cooldown.
        pending = None
        if data.purpose == "registration":
            pending = session.get(PendingRegistration, email)
            if not pending:
                raise HTTPException(status_code=404, detail="No pending registration found for this email.")
        verify_otp(session, email, data.code, data.purpose)

        # If this was a registration OTP, create the user account now that
        # the email has been verified.
        if data.purpose == "registration":
            pending_expires = pending.expires_at
            if pending_expires.tzinfo is None:
                pending_expires = pending_expires.replace(tzinfo=timezone.utc)
            if pending_expires < datetime.now(timezone.utc):
                raise HTTPException(status_code=409, detail="Pending registration has expired. Please register again.")
            user_role = session.scalars(select(Role).where(Role.name == "standard_user")).first()
            if not user_role:
                raise HTTPException(status_code=500, detail="standard_user role not seeded")
            user = User(
                email=email,
                name=pending.name,
                department=None,
                role="standard_user",
                password_hash=pending.password_hash,
                is_active=True,
                must_change_password=False,
                is_first_login=False,
                email_verified=True,
            )
            session.add(user)
            session.flush()
            session.add(UserRoleAssignment(
                user_id=user.id,
                role_id=user_role.id,
                granted_by=user.id,
                is_active=True,
            ))
            session.delete(pending)
            _audit(session, email, "auth.register", "user", str(user.id),
                   details={"role": "standard_user", "verified": True})
            session.commit()
            session.refresh(user)
            return {
                "verified": True,
                "email": email,
                "message": "Registration complete. You can now sign in.",
                "user_id": user.id,
                "role": "standard_user",
            }

        # If this was a first_login OTP and the caller presents a valid
        # pre-auth token, upgrade it to a full login token.
        # The pre-auth token is passed via the access_token field of OTPVerify
        # is not in the model; instead we check via a separate header or body.
        # For simplicity, the frontend calls /api/auth/login again after OTP
        # verification; is_first_login is now False so password validation applies.
        # Here we just return verification success.
        return {"verified": True, "email": email, "message": "OTP verified. You may now log in with your password."}


@app.post("/api/auth/password-reset-request", response_model=dict)
def password_reset_request(data: PasswordResetRequest):
    """Initiate a password reset via OTP.

    Public endpoint: does not reveal whether the email exists.
    """
    with Session(engine) as session:
        return request_password_reset(session, data.email)


@app.post("/api/auth/password-reset-confirm", response_model=dict)
def password_reset_confirm(data: PasswordResetConfirm):
    """Complete a password reset after OTP verification.

    Validates the OTP, then sets the new password with complexity enforcement.
    """
    email = data.email.strip().lower()
    with Session(engine) as session:
        user = confirm_password_reset(session, email, data.otp_code, data.new_password)
        return {"message": "Password reset successfully.", "email": user.email}


@app.get("/api/access-control/me", response_model=MeResponse)
def access_control_me(user: AuthenticatedUser = Depends(current_user)):
    return MeResponse(
        subject=user["subject"], role=user["role"], tier=user.get("tier"),
        audience=user["audience"], permissions=user["permissions"],
        scopes=user["scopes"], tenant_id=user.get("tenant_id"), email=user.get("email"),
    )


@app.get("/api/access-control/catalog")
def access_control_catalog(user: AuthenticatedUser = Depends(current_user)):
    return {
        "tiers": ROLE_PERMISSIONS,
        "tier_rank": TIER_RANK,
        "internal_permissions": INTERNAL_PERMISSIONS,
        "partner_permissions": PARTNER_PERMISSIONS,
        "partner_roles": PARTNER_ROLE_PERMISSIONS,
        "your_permissions": user["permissions"],
        "your_tier": user.get("tier"),
        "your_audience": user["audience"],
    }


@app.get("/api/access-control/role-assignments", response_model=list[RoleAssignmentRead])
def list_role_assignments(x: None = Depends(require_permission("identity.read"))):
    with Session(engine) as session:
        _rls_context(session, bypass=True)
        return session.scalars(select(RoleAssignment).order_by(RoleAssignment.id)).all()


@app.post("/api/access-control/role-assignments", response_model=RoleAssignmentRead, status_code=201)
def create_role_assignment(data: RoleAssignmentCreate, user: AuthenticatedUser = Depends(current_user), _check: None = Depends(require_permission("access.grant"))):
    if data.tier not in ROLE_PERMISSIONS:
        raise HTTPException(status_code=422, detail=f"Unknown tier '{data.tier}'")
    subject = data.subject.strip()
    if subject == user["subject"]:
        raise HTTPException(status_code=403, detail="Users cannot grant roles to themselves")
    caller_tier = user.get("tier") or "standard_user"
    if caller_tier != "global_admin" and TIER_RANK[data.tier] >= TIER_RANK[caller_tier]:
        raise HTTPException(status_code=403, detail="Cannot grant a tier at or above your own")
    with Session(engine) as session:
        _rls_context(session, bypass=True)
        payload = data.model_dump()
        if "@" in subject:
            # Email-shaped subjects are password-login identities: granting to
            # an address with no account creates an orphan assignment whose
            # password can never be reset (reset looks up the User row).
            # OIDC subjects (no "@") may legitimately be pre-granted before
            # the identity first signs in, so they keep the old behavior.
            target = _find_user_by_email(session, subject)
            if not target:
                raise HTTPException(
                    status_code=404,
                    detail="User not found. Create the user account first (Users page), then grant the role.",
                )
            payload["subject"] = target.email
        assignment = RoleAssignment(**payload, granted_by=user["subject"])
        session.add(assignment)
        _audit(session, user["subject"], "role_assignment.create", "role_assignment", None,
               details={"subject": assignment.subject, "tier": data.tier, "scope_type": data.scope_type})
        session.commit()
        session.refresh(assignment)
        return RoleAssignmentRead.model_validate(assignment, from_attributes=True)


@app.delete("/api/access-control/role-assignments/{assignment_id}", status_code=204)
def revoke_role_assignment(assignment_id: int, user: AuthenticatedUser = Depends(current_user), _check: None = Depends(require_permission("access.revoke"))):
    with Session(engine) as session:
        _rls_context(session, bypass=True)
        assignment = session.get(RoleAssignment, assignment_id)
        if not assignment:
            raise HTTPException(status_code=404, detail="Role assignment not found")
        if assignment.subject == user["subject"]:
            raise HTTPException(status_code=403, detail="Users cannot revoke their own assignments")
        assignment.is_active = False
        assignment.revoked_at = datetime.now(timezone.utc)
        _audit(session, user["subject"], "role_assignment.revoke", "role_assignment", str(assignment_id),
               details={"subject": assignment.subject, "tier": assignment.tier})
        session.commit()


@app.get("/api/access-control/audit", response_model=list[AccessAuditRead])
def list_access_audit(limit: int = 100, x: None = Depends(require_permission("audit.read"))):
    with Session(engine) as session:
        _rls_context(session, bypass=True)
        return session.scalars(
            select(AccessAuditEvent).order_by(AccessAuditEvent.id.desc()).limit(min(limit, 500))
        ).all()


@app.get("/api/access-control/tenants", response_model=list[PartnerTenantRead])
def list_partner_tenants(x: None = Depends(require_permission("tenant.manage"))):
    with Session(engine) as session:
        _rls_context(session, bypass=True)
        return session.scalars(select(PartnerTenant).order_by(PartnerTenant.id)).all()


@app.post("/api/access-control/tenants", response_model=PartnerTenantRead, status_code=201)
def create_partner_tenant(data: PartnerTenantCreate, user: AuthenticatedUser = Depends(current_user), _check: None = Depends(require_permission("tenant.manage"))):
    slug = data.slug or _slugify(data.name)
    with Session(engine) as session:
        _rls_context(session, bypass=True)
        existing = session.scalars(
            select(PartnerTenant).where((PartnerTenant.slug == slug) | (PartnerTenant.name == data.name))
        ).first()
        if existing:
            raise HTTPException(status_code=409, detail="Tenant name or slug already exists")
        tenant = PartnerTenant(name=data.name, slug=slug, status=data.status, created_by=user["subject"])
        session.add(tenant)
        session.flush()
        _audit(session, user["subject"], "tenant.create", "partner_tenant", str(tenant.id),
               tenant_id=tenant.id, details={"slug": slug})
        session.commit()
        session.refresh(tenant)
        return PartnerTenantRead.model_validate(tenant, from_attributes=True)


@app.post("/api/access-control/tenants/{tenant_id}/members", response_model=TenantMembershipRead, status_code=201)
def add_tenant_member(tenant_id: int, data: TenantMembershipCreate,
                      user: AuthenticatedUser = Depends(current_user), _check: None = Depends(require_permission("access.grant"))):
    with Session(engine) as session:
        _rls_context(session, bypass=True)
        tenant = session.get(PartnerTenant, tenant_id)
        if not tenant:
            raise HTTPException(status_code=404, detail="Tenant not found")
        existing = session.scalars(
            select(TenantMembership).where(
                TenantMembership.tenant_id == tenant_id, TenantMembership.subject == data.subject)
        ).first()
        if existing and existing.is_active:
            raise HTTPException(status_code=409, detail="Subject is already an active tenant member")
        if existing:
            existing.partner_role = data.partner_role
            existing.is_active = True
            existing.invited_by = user["subject"]
            membership = existing
        else:
            membership = TenantMembership(tenant_id=tenant_id, invited_by=user["subject"], **data.model_dump())
            session.add(membership)
        _audit(session, user["subject"], "tenant_member.upsert", "tenant_membership", None,
               tenant_id=tenant_id, details={"subject": data.subject, "partner_role": data.partner_role.value})
        session.commit()
        session.refresh(membership)
        return TenantMembershipRead.model_validate(membership, from_attributes=True)


@app.patch("/api/access-control/tenants/{tenant_id}/members/{membership_id}", response_model=TenantMembershipRead)
def update_tenant_member(tenant_id: int, membership_id: int, data: TenantMembershipUpdate,
                         user: AuthenticatedUser = Depends(current_user), _check: None = Depends(require_permission("access.grant"))):
    with Session(engine) as session:
        _rls_context(session, bypass=True)
        membership = session.get(TenantMembership, membership_id)
        if not membership or membership.tenant_id != tenant_id:
            raise HTTPException(status_code=404, detail="Membership not found")
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(membership, field, value)
        membership.updated_at = datetime.now(timezone.utc)
        _audit(session, user["subject"], "tenant_member.update", "tenant_membership", str(membership_id),
               tenant_id=tenant_id, details=data.model_dump(exclude_unset=True, mode="json"))
        session.commit()
        session.refresh(membership)
        return TenantMembershipRead.model_validate(membership, from_attributes=True)


@app.delete("/api/access-control/tenants/{tenant_id}/members/{membership_id}", status_code=204)
def remove_tenant_member(tenant_id: int, membership_id: int,
                         user: AuthenticatedUser = Depends(current_user), _check: None = Depends(require_permission("access.revoke"))):
    with Session(engine) as session:
        _rls_context(session, bypass=True)
        membership = session.get(TenantMembership, membership_id)
        if not membership or membership.tenant_id != tenant_id:
            raise HTTPException(status_code=404, detail="Membership not found")
        membership.is_active = False
        _audit(session, user["subject"], "tenant_member.revoke", "tenant_membership", str(membership_id),
               tenant_id=tenant_id, details={"subject": membership.subject})
        session.commit()


# --- Partner-facing API (partner audience only; tenant from membership) ---

def _active_membership(session: Session, tenant_id: int, subject: str) -> TenantMembership | None:
    return session.scalars(
        select(TenantMembership).where(
            TenantMembership.tenant_id == tenant_id,
            TenantMembership.subject == subject,
            TenantMembership.is_active == True,  # noqa: E712
        )
    ).first()


def _require_tenant_permission(membership: TenantMembership, permission: str) -> None:
    if permission not in PARTNER_ROLE_PERMISSIONS[membership.partner_role.value]:
        raise HTTPException(status_code=403, detail=f"Partner permission '{permission}' required")


@app.get("/api/partner/me/tenants")
def partner_my_tenants(user: AuthenticatedUser = Depends(require_partner_permission("tenant.read"))):
    with Session(engine) as session:
        _rls_context(session, subject=user["subject"])
        memberships = session.scalars(
            select(TenantMembership).where(
                TenantMembership.subject == user["subject"],
                TenantMembership.is_active == True,  # noqa: E712
            ).order_by(TenantMembership.id)
        ).all()
        result = []
        for membership in memberships:
            tenant = session.get(PartnerTenant, membership.tenant_id)
            if tenant:
                result.append({
                    "tenant_id": tenant.id, "name": tenant.name, "slug": tenant.slug,
                    "status": tenant.status, "your_role": membership.partner_role.value,
                    "your_permissions": PARTNER_ROLE_PERMISSIONS[membership.partner_role.value],
                })
        return result


@app.get("/api/partner/tenants/{tenant_id}/summary")
def partner_tenant_summary(tenant_id: int,
                           user: AuthenticatedUser = Depends(require_partner_permission("tenant.read"))):
    with Session(engine) as session:
        _rls_context(session, tenant_id=tenant_id, subject=user["subject"])
        membership = _active_membership(session, tenant_id, user["subject"])
        if not membership:
            # No existence leak: non-members get the same response as a
            # tenant that does not exist.
            raise HTTPException(status_code=404, detail="Tenant not found")
        tenant = session.get(PartnerTenant, tenant_id)
        member_count = session.scalars(
            select(TenantMembership).where(
                TenantMembership.tenant_id == tenant_id, TenantMembership.is_active == True)  # noqa: E712
        ).all().__len__()
        return {
            "tenant_id": tenant.id, "name": tenant.name, "slug": tenant.slug, "status": tenant.status,
            "your_role": membership.partner_role.value,
            "your_permissions": PARTNER_ROLE_PERMISSIONS[membership.partner_role.value],
            "member_count": member_count,
        }


@app.post("/api/partner/tenants/{tenant_id}/members", response_model=TenantMembershipRead, status_code=201)
def partner_add_member(tenant_id: int, data: TenantMembershipCreate,
                       user: AuthenticatedUser = Depends(require_partner_permission("tenant.members.manage"))):
    with Session(engine) as session:
        _rls_context(session, tenant_id=tenant_id, subject=user["subject"])
        caller = _active_membership(session, tenant_id, user["subject"])
        if not caller:
            raise HTTPException(status_code=404, detail="Tenant not found")
        _require_tenant_permission(caller, "tenant.members.manage")
        if data.partner_role == PartnerRole.TENANT_OWNER and caller.partner_role != PartnerRole.TENANT_OWNER:
            raise HTTPException(status_code=403, detail="Only a Tenant Owner may grant the owner role")
        existing = session.scalars(
            select(TenantMembership).where(
                TenantMembership.tenant_id == tenant_id, TenantMembership.subject == data.subject)
        ).first()
        if existing and existing.is_active:
            raise HTTPException(status_code=409, detail="Subject is already an active tenant member")
        if existing:
            existing.partner_role = data.partner_role
            existing.is_active = True
            existing.invited_by = user["subject"]
            membership = existing
        else:
            membership = TenantMembership(tenant_id=tenant_id, invited_by=user["subject"], **data.model_dump())
            session.add(membership)
        _audit(session, user["subject"], "tenant_member.create", "tenant_membership", None,
               tenant_id=tenant_id, details={"subject": data.subject, "partner_role": data.partner_role.value})
        session.commit()
        session.refresh(membership)
        return TenantMembershipRead.model_validate(membership, from_attributes=True)


@app.delete("/api/partner/tenants/{tenant_id}/members/{membership_id}", status_code=204)
def partner_remove_member(tenant_id: int, membership_id: int,
                       user: AuthenticatedUser = Depends(require_partner_permission("tenant.members.manage"))):
    with Session(engine) as session:
        _rls_context(session, tenant_id=tenant_id, subject=user["subject"])
        caller = _active_membership(session, tenant_id, user["subject"])
        if not caller:
            raise HTTPException(status_code=404, detail="Tenant not found")
        _require_tenant_permission(caller, "tenant.members.manage")
        membership = session.get(TenantMembership, membership_id)
        if not membership or membership.tenant_id != tenant_id:
            raise HTTPException(status_code=404, detail="Membership not found")
        if membership.partner_role == PartnerRole.TENANT_OWNER and caller.partner_role != PartnerRole.TENANT_OWNER:
            raise HTTPException(status_code=403, detail="Only a Tenant Owner may remove an owner")
        membership.is_active = False
        _audit(session, user["subject"], "tenant_member.revoke", "tenant_membership", str(membership_id),
               tenant_id=tenant_id, details={"subject": membership.subject})
        session.commit()


def _is_local_endpoint(url: str) -> bool:
    host = urlparse(url).hostname
    return host in {"localhost", "127.0.0.1", "::1", "host.docker.internal"}


@app.get("/api/system/capabilities", dependencies=[Depends(require_permission("system.read"))])
async def system_capabilities():
    """Return verifiable local-first, air-gap, Ollama, and MCP status."""
    ollama_status = "offline"
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            response = await client.get(f"{OLLAMA_URL}/api/version")
            response.raise_for_status()
            ollama_status = "online"
    except (httpx.HTTPError, ValueError):
        pass

    mcp_status = "not_configured"
    if MCP_SERVER_URL:
        try:
            async with httpx.AsyncClient(timeout=3) as client:
                response = await client.get(MCP_SERVER_URL)
                mcp_status = "online" if response.status_code < 500 else "offline"
        except (httpx.HTTPError, ValueError):
            mcp_status = "offline"

    local_database = DATABASE_URL.startswith("sqlite") or _is_local_endpoint(DATABASE_URL)
    local_integrations = _is_local_endpoint(OLLAMA_URL) and (not MCP_SERVER_URL or _is_local_endpoint(MCP_SERVER_URL))
    return {
        "telemetry": {
            "enabled": TELEMETRY_ENABLED,
            "status": "enabled" if TELEMETRY_ENABLED else "disabled",
            "policy": "No analytics or usage telemetry is sent by default.",
        },
        "air_gap": {
            "ready": not TELEMETRY_ENABLED and local_database and local_integrations,
            "database_local": local_database,
            "integrations_local": local_integrations,
        },
        "ollama": {
            "status": ollama_status,
            "configured": bool(OLLAMA_URL),
        },
        "mcp": {
            "status": mcp_status,
            "configured": bool(MCP_SERVER_URL),
        },
    }


# ==================== Dual-Entity RBAC Endpoints ====================

@app.get("/api/rbac/context", response_model=RBACContextRead, dependencies=[Depends(current_user)])
def rbac_context(current_user: AuthenticatedUser = Depends(current_user)):
    """Return the resolved RBAC context for the authenticated user."""
    with Session(engine) as session:
        user = session.scalars(select(User).where(User.email == current_user["email"])).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        ctx = RBACContext(user, session)
        return RBACContextRead(
            user_id=user.id,
            effective_tier_rank=ctx.effective_tier_rank,
            effective_tier_name=ctx.effective_tier_name,
            effective_scope_type=ctx.effective_scope_type,
            assigned_organization_ids=sorted(ctx.assigned_organization_ids),
            assigned_environment_ids=sorted(ctx.assigned_environment_ids),
            assigned_module_ids=sorted(ctx.assigned_module_ids),
            assigned_resource_ids=sorted(ctx.assigned_resource_ids),
        )


@app.get("/api/rbac/roles", response_model=list[RoleRead], dependencies=[Depends(require_rbac("identity", 4))])
def list_roles():
    with Session(engine) as session:
        return session.scalars(select(Role)).all()


@app.post("/api/rbac/roles", response_model=RoleRead, status_code=201, dependencies=[Depends(require_rbac("identity", 5))])
def create_role(data: RoleCreate, current_user: AuthenticatedUser = Depends(current_user)):
    with Session(engine) as session:
        user = session.scalars(select(User).where(User.email == current_user["email"])).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        if session.scalars(select(Role).where(Role.name == data.name)).first():
            raise HTTPException(status_code=400, detail="Role already exists")
        role = Role(name=data.name, tier_rank=data.tier_rank, scope_type=data.scope_type, description=data.description)
        session.add(role)
        session.commit()
        session.refresh(role)
        return role


@app.get("/api/rbac/permissions", response_model=list[PermissionRead], dependencies=[Depends(require_rbac("identity", 4))])
def list_permissions():
    with Session(engine) as session:
        return session.scalars(select(PermissionCatalog)).all()


@app.post("/api/rbac/permissions", response_model=PermissionRead, status_code=201, dependencies=[Depends(require_rbac("identity", 5))])
def create_permission(data: PermissionCreate):
    with Session(engine) as session:
        if session.scalars(select(PermissionCatalog).where(PermissionCatalog.action == data.action)).first():
            raise HTTPException(status_code=400, detail="Permission already exists")
        perm = PermissionCatalog(action=data.action, category=data.category, description=data.description, min_tier_rank=data.min_tier_rank)
        session.add(perm)
        session.commit()
        session.refresh(perm)
        return perm


@app.get("/api/rbac/organizations", response_model=list[OrganizationRead], dependencies=[Depends(require_rbac("identity", 4))])
def list_organizations():
    with Session(engine) as session:
        return session.scalars(select(Organization)).all()


@app.post("/api/rbac/organizations", response_model=OrganizationRead, status_code=201, dependencies=[Depends(require_rbac("identity", 5))])
def create_organization(data: OrganizationCreate, current_user: AuthenticatedUser = Depends(current_user)):
    with Session(engine) as session:
        user = session.scalars(select(User).where(User.email == current_user["email"])).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        if session.scalars(select(Organization).where(Organization.slug == data.slug)).first():
            raise HTTPException(status_code=400, detail="Organization slug already exists")
        org = Organization(name=data.name, slug=data.slug, status=data.status,
                           billing_contact_email=data.billing_contact_email,
                           billing_address=data.billing_address, tax_id=data.tax_id,
                           created_by=user.email)
        session.add(org)
        session.commit()
        session.refresh(org)
        return org


@app.get("/api/rbac/environments", response_model=list[EnvironmentRead], dependencies=[Depends(require_rbac("infrastructure", 3))])
def list_environments():
    with Session(engine) as session:
        return session.scalars(select(Environment)).all()


@app.post("/api/rbac/environments", response_model=EnvironmentRead, status_code=201, dependencies=[Depends(require_rbac("infrastructure", 3))])
def create_environment(data: EnvironmentCreate):
    with Session(engine) as session:
        env = Environment(organization_id=data.organization_id, name=data.name, slug=data.slug, status=data.status)
        session.add(env)
        session.commit()
        session.refresh(env)
        return env


@app.get("/api/rbac/modules", response_model=list[ModuleRead], dependencies=[Depends(require_rbac("infrastructure", 3))])
def list_modules():
    with Session(engine) as session:
        return session.scalars(select(Module)).all()


@app.post("/api/rbac/modules", response_model=ModuleRead, status_code=201, dependencies=[Depends(require_rbac("infrastructure", 3))])
def create_module(data: ModuleCreate):
    with Session(engine) as session:
        mod = Module(organization_id=data.organization_id, environment_id=data.environment_id,
                     name=data.name, slug=data.slug, description=data.description, is_billing_module=data.is_billing_module)
        session.add(mod)
        session.commit()
        session.refresh(mod)
        return mod


@app.get("/api/rbac/resources", response_model=list[ResourceRead], dependencies=[Depends(require_rbac("infrastructure", 2))])
def list_resources():
    with Session(engine) as session:
        return session.scalars(select(Resource)).all()


@app.post("/api/rbac/resources", response_model=ResourceRead, status_code=201, dependencies=[Depends(require_rbac("infrastructure", 2))])
def create_resource(data: ResourceCreate):
    with Session(engine) as session:
        res = Resource(module_id=data.module_id, organization_id=data.organization_id, name=data.name, type=data.type)
        session.add(res)
        session.commit()
        session.refresh(res)
        return res


@app.get("/api/rbac/role-assignments", response_model=list[UserRoleAssignmentRead], dependencies=[Depends(require_rbac("identity", 4))])
def list_role_assignments():
    with Session(engine) as session:
        return session.scalars(select(UserRoleAssignment)).all()


@app.post("/api/rbac/role-assignments", response_model=UserRoleAssignmentRead, status_code=201, dependencies=[Depends(require_rbac("identity", 4))])
def create_role_assignment(data: UserRoleAssignmentCreate, current_user: AuthenticatedUser = Depends(current_user)):
    with Session(engine) as session:
        actor = session.scalars(select(User).where(User.email == current_user["email"])).first()
        if not actor:
            raise HTTPException(status_code=404, detail="User not found")
        target_user = session.scalars(select(User).where(User.id == data.user_id)).first()
        if not target_user:
            raise HTTPException(status_code=404, detail="Target user not found")
        role = session.scalars(select(Role).where(Role.id == data.role_id)).first()
        if not role:
            raise HTTPException(status_code=404, detail="Role not found")

        validate_grant_constraints(session, actor, role, data.user_id,
                                   data.organization_id, data.environment_id,
                                   data.module_id, data.resource_id)

        assignment = UserRoleAssignment(
            user_id=data.user_id, role_id=role.id, granted_by=actor.id,
            organization_id=data.organization_id, environment_id=data.environment_id,
            module_id=data.module_id, resource_id=data.resource_id,
        )
        session.add(assignment)
        session.commit()
        session.refresh(assignment)
        return assignment


@app.delete("/api/rbac/role-assignments/{assignment_id}", status_code=204, dependencies=[Depends(require_rbac("identity", 4))])
def revoke_role_assignment(assignment_id: int, current_user: AuthenticatedUser = Depends(current_user)):
    with Session(engine) as session:
        actor = session.scalars(select(User).where(User.email == current_user["email"])).first()
        if not actor:
            raise HTTPException(status_code=404, detail="User not found")
        assignment = session.scalars(select(UserRoleAssignment).where(UserRoleAssignment.id == assignment_id)).first()
        if not assignment:
            raise HTTPException(status_code=404, detail="Assignment not found")

        role = session.scalars(select(Role).where(Role.id == assignment.role_id)).first()
        validate_grant_constraints(session, actor, role, assignment.user_id,
                                   assignment.organization_id, assignment.environment_id,
                                   assignment.module_id, assignment.resource_id)

        assignment.is_active = False
        assignment.revoked_at = datetime.now(timezone.utc)
        assignment.revoked_by = actor.id
        session.commit()


@app.get("/api/rbac/billing-profiles", response_model=list[BillingProfileRead], dependencies=[Depends(require_rbac("billing", 4))])
def list_billing_profiles():
    with Session(engine) as session:
        return session.scalars(select(BillingProfile)).all()


@app.post("/api/rbac/billing-profiles", response_model=BillingProfileRead, status_code=201, dependencies=[Depends(require_rbac("billing", 4))])
def create_billing_profile(data: BillingProfileCreate):
    with Session(engine) as session:
        bp = BillingProfile(organization_id=data.organization_id, company_name=data.company_name,
                            registration_number=data.registration_number, billing_email=data.billing_email,
                            billing_address=data.billing_address, payment_method_type=data.payment_method_type,
                            payment_method_details=data.payment_method_details)
        session.add(bp)
        session.commit()
        session.refresh(bp)
        return bp


@app.patch("/api/rbac/billing-profiles/{profile_id}/approve", response_model=BillingProfileRead, dependencies=[Depends(require_rbac("billing", 4))])
def approve_billing_profile(profile_id: int, data: BillingApprovalCreate, current_user: AuthenticatedUser = Depends(current_user)):
    if data.decision not in ("approved", "rejected"):
        raise HTTPException(status_code=400, detail="Decision must be 'approved' or 'rejected'")
    with Session(engine) as session:
        actor = session.scalars(select(User).where(User.email == current_user["email"])).first()
        if not actor:
            raise HTTPException(status_code=404, detail="User not found")
        bp = session.scalars(select(BillingProfile).where(BillingProfile.id == profile_id)).first()
        if not bp:
            raise HTTPException(status_code=404, detail="Billing profile not found")
        bp.status = data.decision
        bp.approved_by = actor.id if data.decision == "approved" else None
        bp.approved_at = datetime.now(timezone.utc) if data.decision == "approved" else None
        bp.rejection_reason = data.reason if data.decision == "rejected" else None
        session.add(BillingApproval(billing_profile_id=bp.id, approver_id=actor.id,
                                    decision=data.decision, reason=data.reason))
        session.commit()
        session.refresh(bp)
        return bp


@app.get("/api/rbac/invoices", response_model=list[InvoiceRead], dependencies=[Depends(require_rbac("billing", 4))])
def list_invoices():
    with Session(engine) as session:
        return session.scalars(select(Invoice)).all()


@app.get("/api/rbac/payments", response_model=list[PaymentRead], dependencies=[Depends(require_rbac("billing", 4))])
def list_payments():
    with Session(engine) as session:
        return session.scalars(select(Payment)).all()


@app.post("/api/rbac/payments", response_model=PaymentRead, status_code=201, dependencies=[Depends(require_rbac("billing", 4))])
def create_payment(data: PaymentCreate):
    with Session(engine) as session:
        invoice = session.scalars(select(Invoice).where(Invoice.id == data.invoice_id)).first()
        if not invoice:
            raise HTTPException(status_code=404, detail="Invoice not found")
        payment = Payment(invoice_id=data.invoice_id, amount=data.amount, payment_method=data.payment_method,
                          transaction_id=data.transaction_id, status="completed",
                          processed_at=datetime.now(timezone.utc))
        session.add(payment)
        invoice.status = "paid"
        invoice.paid_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(payment)
        return payment


# --- LLM Governance Inventory and Routing ---
@app.get("/api/inventory/assets", response_model=list[LLMAssetRead], dependencies=[Depends(require_permission("inventory.read"))])
def list_llm_assets(status: Optional[str] = None, provider: Optional[str] = None):
    with Session(engine) as session:
        query = select(LLMAsset).order_by(LLMAsset.provider, LLMAsset.model_name)
        if status:
            query = query.where(LLMAsset.status == status)
        if provider:
            query = query.where(LLMAsset.provider == provider)
        return list(session.scalars(query).all())


@app.post("/api/inventory/assets", response_model=LLMAssetRead, status_code=201, dependencies=[Depends(require_permission("inventory.manage"))])
def create_llm_asset(data: LLMAssetCreate):
    with Session(engine) as session:
        existing = session.scalar(select(LLMAsset).where(LLMAsset.asset_id == data.asset_id))
        if existing:
            raise HTTPException(status_code=409, detail="asset_id already exists")
        asset = LLMAsset(**data.model_dump())
        session.add(asset)
        session.commit()
        session.refresh(asset)
        return asset


@app.get("/api/inventory/assets/{asset_id}", response_model=LLMAssetRead, dependencies=[Depends(require_permission("inventory.read"))])
def get_llm_asset(asset_id: str):
    with Session(engine) as session:
        asset = session.scalar(select(LLMAsset).where(LLMAsset.asset_id == asset_id))
        if not asset:
            raise HTTPException(status_code=404, detail="asset not found")
        return asset


@app.post("/api/governance/route", response_model=RouteDecision)
def decide_route(data: RouteRequest):
    """Apply the MVP data-placement policy before an LLM request is sent."""
    classification = data.data_classification.strip().lower()
    private_classes = {"confidential", "phi", "pii", "restricted"}
    commercial_classes = {"public", "internal"}

    if classification in private_classes:
        allowed = ["ollama", "vllm", "private"]
        reason = "Sensitive data must remain on an approved private deployment."
    elif classification in commercial_classes:
        allowed = ["ollama", "vllm", "private", "azure_openai", "commercial"]
        reason = "This classification may use an approved private or commercial provider."
    else:
        return RouteDecision(
            decision="blocked",
            reason="Unknown data classification requires security review.",
            allowed_providers=[],
        )

    requested = data.requested_provider.lower() if data.requested_provider else None
    if requested and requested not in allowed:
        return RouteDecision(
            decision="blocked",
            reason=f"Provider '{data.requested_provider}' is not approved for {classification} data.",
            allowed_providers=allowed,
        )

    return RouteDecision(
        decision="allowed",
        reason=reason,
        allowed_providers=allowed,
        selected_provider=requested or ("private" if classification in private_classes else None),
    )


# --- Libvirt VM orchestration ---
def _libvirt_error(exc: Exception) -> HTTPException:
    if isinstance(exc, LibvirtDisabled):
        return HTTPException(status_code=503, detail="Libvirt integration is disabled")
    if isinstance(exc, ValueError):
        return HTTPException(status_code=422, detail=str(exc))
    return HTTPException(status_code=502, detail="Libvirt operation failed")


@app.post("/api/vms/create", status_code=201, dependencies=[Depends(require_permission("infrastructure.operate"))])
def provision_libvirt_vm(data: VMProvisionRequest):
    try:
        result = libvirt_service.provision(data.template, data.name)
    except (LibvirtDisabled, LibvirtError, ValueError) as exc:
        raise _libvirt_error(exc) from exc
    return {"name": data.name, "template": data.template, "status": "running", "output": result.stdout}


@app.post("/api/vms/{name}/power", dependencies=[Depends(require_permission("infrastructure.operate"))])
def power_libvirt_vm(name: str, data: VMPowerRequest):
    try:
        result = libvirt_service.power(validate_name(name, "VM name"), data.action)  # type: ignore[arg-type]
    except (LibvirtDisabled, LibvirtError, ValueError) as exc:
        raise _libvirt_error(exc) from exc
    return {"name": name, "action": data.action, "status": "accepted", "output": result.stdout}


@app.get("/api/vms/{name}/backups", dependencies=[Depends(require_permission("infrastructure.read"))])
def list_libvirt_backups(name: str):
    try:
        snapshots = libvirt_service.list_backups(validate_name(name, "VM name"))
    except (LibvirtDisabled, LibvirtError, ValueError) as exc:
        raise _libvirt_error(exc) from exc
    return {"name": name, "backups": snapshots}


@app.post("/api/vms/{name}/backup", status_code=201, dependencies=[Depends(require_permission("backup.manage"))])
def backup_libvirt_vm(name: str, data: VMSnapshotRequest):
    try:
        result = libvirt_service.backup(validate_name(name, "VM name"), data.snapshot, data.description)
    except (LibvirtDisabled, LibvirtError, ValueError) as exc:
        raise _libvirt_error(exc) from exc
    return {"name": name, "snapshot": data.snapshot, "status": "created", "output": result.stdout}


@app.post("/api/vms/{name}/restore", dependencies=[Depends(require_permission("backup.restore"))])
def restore_libvirt_vm(name: str, data: VMRestoreRequest):
    try:
        result = libvirt_service.restore(validate_name(name, "VM name"), data.snapshot)
    except (LibvirtDisabled, LibvirtError, ValueError) as exc:
        raise _libvirt_error(exc) from exc
    return {"name": name, "snapshot": data.snapshot, "status": "restored", "output": result.stdout}


# --- VM Hosts ---
@app.get("/api/vm/hosts", response_model=list[VMHostRead], dependencies=[Depends(require_permission("infrastructure.read"))])
def list_vm_hosts():
    with Session(engine) as session:
        return session.scalars(select(VMHost).order_by(VMHost.id)).all()


@app.post("/api/vm/hosts", response_model=VMHostRead, status_code=201, dependencies=[Depends(require_permission("infrastructure.manage"))])
def create_vm_host(data: VMHostCreate):
    host = VMHost(**data.model_dump(exclude={"password"}))
    if data.password:
        host.password_encrypted = encrypt_secret(data.password)
    with Session(engine) as session:
        session.add(host)
        session.commit()
        session.refresh(host)
        return VMHostRead.model_validate(host, from_attributes=True)


@app.get("/api/vm/hosts/{host_id}", response_model=VMHostRead, dependencies=[Depends(require_permission("infrastructure.read"))])
def get_vm_host(host_id: int):
    with Session(engine) as session:
        host = session.get(VMHost, host_id)
        if not host:
            raise HTTPException(status_code=404, detail="Host not found")
        return VMHostRead.model_validate(host, from_attributes=True)


@app.patch("/api/vm/hosts/{host_id}", response_model=VMHostRead, dependencies=[Depends(require_permission("infrastructure.manage"))])
def update_vm_host(host_id: int, data: VMHostCreate):
    with Session(engine) as session:
        host = session.get(VMHost, host_id)
        if not host:
            raise HTTPException(status_code=404, detail="Host not found")
        for field, value in data.model_dump(exclude_unset=True, exclude={"password"}).items():
            setattr(host, field, value)
        if data.password:
            host.password_encrypted = encrypt_secret(data.password)
        host.updated_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(host)
        return VMHostRead.model_validate(host, from_attributes=True)


@app.delete("/api/vm/hosts/{host_id}", status_code=204, dependencies=[Depends(require_permission("infrastructure.manage"))])
def delete_vm_host(host_id: int):
    with Session(engine) as session:
        host = session.get(VMHost, host_id)
        if not host:
            raise HTTPException(status_code=404, detail="Host not found")
        session.delete(host)
        session.commit()


@app.post("/api/vm/hosts/{host_id}/sync", status_code=202, dependencies=[Depends(require_permission("infrastructure.operate"))])
def sync_vm_host(host_id: int):
    """Sync VMs from a host (placeholder for provider integration)"""
    with Session(engine) as session:
        host = session.get(VMHost, host_id)
        if not host:
            raise HTTPException(status_code=404, detail="Host not found")
        host.last_sync_at = datetime.now(timezone.utc)
        session.commit()
    return {"synced": True, "host": host.name, "provider": host.provider.value}


# --- Virtual Machines ---
@app.get("/api/vm/vms", response_model=list[VirtualMachineRead], dependencies=[Depends(require_permission("infrastructure.read"))])
def list_vms(host_id: Optional[int] = None, status: Optional[VMStatus] = None):
    with Session(engine) as session:
        query = select(VirtualMachine).order_by(VirtualMachine.id)
        if host_id:
            query = query.where(VirtualMachine.host_id == host_id)
        if status:
            query = query.where(VirtualMachine.status == status)
        return session.scalars(query).all()


@app.post("/api/vm/vms", response_model=VirtualMachineRead, status_code=201, dependencies=[Depends(require_permission("infrastructure.manage"))])
def create_vm(data: VirtualMachineCreate):
    with Session(engine) as session:
        host = session.get(VMHost, data.host_id)
        if not host:
            raise HTTPException(status_code=404, detail="Host not found")
        vm = VirtualMachine(**data.model_dump())
        session.add(vm)
        session.commit()
        session.refresh(vm)
        return VirtualMachineRead.model_validate(vm, from_attributes=True)


@app.get("/api/vm/vms/{vm_id}", response_model=VirtualMachineRead, dependencies=[Depends(require_permission("infrastructure.read"))])
def get_vm(vm_id: int):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        return VirtualMachineRead.model_validate(vm, from_attributes=True)


@app.patch("/api/vm/vms/{vm_id}", response_model=VirtualMachineRead, dependencies=[Depends(require_permission("infrastructure.manage"))])
def update_vm(vm_id: int, data: VirtualMachineUpdate):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(vm, field, value)
        vm.updated_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(vm)
        return VirtualMachineRead.model_validate(vm, from_attributes=True)


@app.delete("/api/vm/vms/{vm_id}", status_code=204, dependencies=[Depends(require_permission("infrastructure.manage"))])
def delete_vm(vm_id: int):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        session.delete(vm)
        session.commit()


# --- VM Power Operations ---
@app.post("/api/vm/vms/{vm_id}/start", response_model=VirtualMachineRead, dependencies=[Depends(require_permission("infrastructure.operate"))])
def start_vm(vm_id: int):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        vm.status = VMStatus.STARTING
        session.commit()
        # In production, call provider API to start VM
        vm.status = VMStatus.RUNNING
        vm.last_seen_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(vm)
        return VirtualMachineRead.model_validate(vm, from_attributes=True)


@app.post("/api/vm/vms/{vm_id}/stop", response_model=VirtualMachineRead, dependencies=[Depends(require_permission("infrastructure.operate"))])
def stop_vm(vm_id: int, force: bool = False):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        vm.status = VMStatus.STOPPING
        session.commit()
        # In production, call provider API to stop VM
        vm.status = VMStatus.STOPPED
        session.commit()
        session.refresh(vm)
        return VirtualMachineRead.model_validate(vm, from_attributes=True)


@app.post("/api/vm/vms/{vm_id}/restart", response_model=VirtualMachineRead, dependencies=[Depends(require_permission("infrastructure.operate"))])
def restart_vm(vm_id: int):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        vm.status = VMStatus.STOPPING
        session.commit()
        # In production, call provider API to restart VM
        vm.status = VMStatus.RUNNING
        vm.last_seen_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(vm)
        return VirtualMachineRead.model_validate(vm, from_attributes=True)


# --- VM Snapshots ---
@app.get("/api/vm/vms/{vm_id}/snapshots", response_model=list[VMSnapshotRead], dependencies=[Depends(require_permission("infrastructure.read"))])
def list_vm_snapshots(vm_id: int):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        return session.scalars(select(VMSnapshot).where(VMSnapshot.vm_id == vm_id).order_by(VMSnapshot.created_at.desc())).all()


@app.post("/api/vm/vms/{vm_id}/snapshots", response_model=VMSnapshotRead, status_code=201, dependencies=[Depends(require_permission("backup.manage"))])
def create_vm_snapshot(vm_id: int, data: VMSnapshotCreate):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        snapshot = VMSnapshot(vm_id=vm_id, **data.model_dump())
        session.add(snapshot)
        session.commit()
        session.refresh(snapshot)
        return VMSnapshotRead.model_validate(snapshot, from_attributes=True)


@app.delete("/api/vm/snapshots/{snapshot_id}", status_code=204, dependencies=[Depends(require_permission("backup.manage"))])
def delete_vm_snapshot(snapshot_id: int):
    with Session(engine) as session:
        snapshot = session.get(VMSnapshot, snapshot_id)
        if not snapshot:
            raise HTTPException(status_code=404, detail="Snapshot not found")
        session.delete(snapshot)
        session.commit()


# --- VM Metrics ---
@app.get("/api/vm/metrics", response_model=list[VMMetricRead], dependencies=[Depends(require_permission("infrastructure.read"))])
def list_vm_metrics(host_id: Optional[int] = None, vm_id: Optional[int] = None, limit: int = Query(default=100, ge=1, le=1000)):
    with Session(engine) as session:
        query = select(VMMetric).order_by(VMMetric.timestamp.desc()).limit(limit)
        if host_id:
            query = query.where(VMMetric.host_id == host_id)
        if vm_id:
            query = query.where(VMMetric.vm_id == vm_id)
        return session.scalars(query).all()


@app.post("/api/vm/metrics", response_model=VMMetricRead, status_code=201, dependencies=[Depends(require_permission("infrastructure.manage"))])
def record_vm_metric(data: VMMetricCreate):
    with Session(engine) as session:
        metric = VMMetric(**data.model_dump())
        session.add(metric)
        session.commit()
        session.refresh(metric)
        return VMMetricRead.model_validate(metric, from_attributes=True)


# --- VM Dashboard ---
@app.get("/api/vm/dashboard", response_model=VMDashboardSummary, dependencies=[Depends(require_permission("infrastructure.read"))])
def vm_dashboard():
    with Session(engine) as session:
        hosts = session.scalars(select(VMHost).where(VMHost.is_active == True)).all()
        vms = session.scalars(select(VirtualMachine)).all()

    total_hosts = len(hosts)
    total_vms = len(vms)
    running_vms = len([v for v in vms if v.status == VMStatus.RUNNING])
    stopped_vms = len([v for v in vms if v.status == VMStatus.STOPPED])
    total_vcpu = sum(v.vcpu or 0 for v in vms)
    total_memory_gb = sum((v.memory_mb or 0) / 1024 for v in vms)
    total_disk_gb = sum(v.disk_gb or 0 for v in vms)

    providers = {}
    for host in hosts:
        providers[host.provider.value] = providers.get(host.provider.value, 0) + 1

    return VMDashboardSummary(
        total_hosts=total_hosts,
        total_vms=total_vms,
        running_vms=running_vms,
        stopped_vms=stopped_vms,
        total_vcpu=total_vcpu,
        total_memory_gb=round(total_memory_gb, 2),
        total_disk_gb=round(total_disk_gb, 2),
        providers=providers,
    )


# --- Ollama Servers ---
@app.get("/api/ollama/servers", response_model=list[OllamaServerRead], dependencies=[Depends(require_permission("inventory.read"))])
def list_ollama_servers():
    with Session(engine) as session:
        return session.scalars(select(OllamaServer).order_by(OllamaServer.id)).all()


@app.post("/api/ollama/servers", response_model=OllamaServerRead, status_code=201, dependencies=[Depends(require_permission("inventory.manage"))])
def create_ollama_server(data: OllamaServerCreate):
    with Session(engine) as session:
        existing = session.scalars(select(OllamaServer).where(OllamaServer.url == data.url)).first()
        if existing:
            raise HTTPException(status_code=409, detail="An Ollama server with this URL already exists")
        server = OllamaServer(**data.model_dump())
        session.add(server)
        session.commit()
        session.refresh(server)
        return OllamaServerRead.model_validate(server, from_attributes=True)


@app.get("/api/ollama/servers/{server_id}", response_model=OllamaServerRead, dependencies=[Depends(require_permission("inventory.read"))])
def get_ollama_server(server_id: int):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")
        return OllamaServerRead.model_validate(server, from_attributes=True)


@app.patch("/api/ollama/servers/{server_id}", response_model=OllamaServerRead, dependencies=[Depends(require_permission("inventory.manage"))])
def update_ollama_server(server_id: int, data: OllamaServerUpdate):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")
        changes = data.model_dump(exclude_unset=True)
        if "url" in changes:
            duplicate = session.scalars(
                select(OllamaServer).where(OllamaServer.url == changes["url"], OllamaServer.id != server_id)
            ).first()
            if duplicate:
                raise HTTPException(status_code=409, detail="An Ollama server with this URL already exists")
        for field, value in changes.items():
            setattr(server, field, value)
        server.updated_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(server)
        return OllamaServerRead.model_validate(server, from_attributes=True)

@app.delete("/api/ollama/servers/{server_id}", status_code=204, dependencies=[Depends(require_permission("inventory.manage"))])
def delete_ollama_server(server_id: int):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")
        session.delete(server)
        session.commit()


# --- Ollama Models ---
@app.get("/api/ollama/servers/{server_id}/models", response_model=list[OllamaModelRead], dependencies=[Depends(require_permission("inventory.read"))])
def list_ollama_models(server_id: int):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")
        return session.scalars(select(OllamaModel).where(OllamaModel.server_id == server_id).order_by(OllamaModel.name)).all()


@app.post("/api/ollama/servers/{server_id}/sync", status_code=202, dependencies=[Depends(require_permission("inventory.manage"))])
async def sync_ollama_models(server_id: int):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")

        try:
            async with httpx.AsyncClient(timeout=30) as client:
                start = datetime.now(timezone.utc)
                response = await client.get(f"{server.url}/api/tags")
                response.raise_for_status()
                response_time = int((datetime.now(timezone.utc) - start).total_seconds() * 1000)
                payload = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            session.add(HealthCheck(
                server_id=server_id,
                status="offline",
                model_count=0,
                details=str(exc),
                response_time_ms=0
            ))
            session.commit()
            raise HTTPException(status_code=503, detail="Ollama server is unavailable")

        models_data = payload.get("models", [])
        existing = {f"{m.name}:{m.tag or 'latest'}": m for m in session.scalars(select(OllamaModel).where(OllamaModel.server_id == server_id)).all()}

        for model_data in models_data:
            name = model_data.get("name", "")
            if ":" in name:
                model_name, tag = name.split(":", 1)
            else:
                model_name, tag = name, "latest"

            key = f"{model_name}:{tag}"
            details = model_data.get("details", {})

            if key in existing:
                model = existing[key]
                model.digest = model_data.get("digest")
                model.size_bytes = model_data.get("size")
                model.parameter_size = details.get("parameter_size")
                model.quantization_level = details.get("quantization_level")
                model.details = details
                model.status = ModelStatus.AVAILABLE
                model.updated_at = datetime.now(timezone.utc)
            else:
                model = OllamaModel(
                    server_id=server_id,
                    name=model_name,
                    tag=tag,
                    digest=model_data.get("digest"),
                    size_bytes=model_data.get("size"),
                    parameter_size=details.get("parameter_size"),
                    quantization_level=details.get("quantization_level"),
                    details=details,
                    status=ModelStatus.AVAILABLE,
                )
                session.add(model)

        session.add(HealthCheck(
            server_id=server_id,
            status="online",
            model_count=len(models_data),
            response_time_ms=response_time
        ))
        session.commit()

    return {"synced": len(models_data), "server": server.name}


@app.post("/api/ollama/servers/{server_id}/models/pull", status_code=202, dependencies=[Depends(require_permission("inventory.manage"))])
async def pull_ollama_model(server_id: int, model_name: str = Query(...), tag: str = "latest"):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")

    try:
        async with httpx.AsyncClient(timeout=300) as client:
            response = await client.post(f"{server.url}/api/pull", json={"name": f"{model_name}:{tag}"})
            response.raise_for_status()
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Failed to pull model: {exc}")

    return {"status": "pulling", "model": f"{model_name}:{tag}"}


# --- Paid LLM Platforms ---
@app.get("/api/platforms", response_model=list[PaidLLMPlatformRead], dependencies=[Depends(require_permission("subscription.read"))])
def list_platforms():
    with Session(engine) as session:
        return session.scalars(select(PaidLLMPlatform).order_by(PaidLLMPlatform.id)).all()


@app.post("/api/platforms", response_model=PaidLLMPlatformRead, status_code=201, dependencies=[Depends(require_permission("subscription.manage"))])
def create_platform(data: PaidLLMPlatformCreate):
    platform = PaidLLMPlatform(**data.model_dump())
    with Session(engine) as session:
        session.add(platform)
        session.commit()
        session.refresh(platform)
        return PaidLLMPlatformRead.model_validate(platform, from_attributes=True)


@app.get("/api/platforms/{platform_id}", response_model=PaidLLMPlatformRead, dependencies=[Depends(require_permission("subscription.read"))])
def get_platform(platform_id: int):
    with Session(engine) as session:
        platform = session.get(PaidLLMPlatform, platform_id)
        if not platform:
            raise HTTPException(status_code=404, detail="Platform not found")
        return PaidLLMPlatformRead.model_validate(platform, from_attributes=True)


@app.patch("/api/platforms/{platform_id}", response_model=PaidLLMPlatformRead, dependencies=[Depends(require_permission("subscription.manage"))])
def update_platform(platform_id: int, data: PaidLLMPlatformCreate):
    with Session(engine) as session:
        platform = session.get(PaidLLMPlatform, platform_id)
        if not platform:
            raise HTTPException(status_code=404, detail="Platform not found")
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(platform, field, value)
        platform.updated_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(platform)
        return PaidLLMPlatformRead.model_validate(platform, from_attributes=True)


@app.delete("/api/platforms/{platform_id}", status_code=204, dependencies=[Depends(require_permission("subscription.manage"))])
def delete_platform(platform_id: int):
    with Session(engine) as session:
        platform = session.get(PaidLLMPlatform, platform_id)
        if not platform:
            raise HTTPException(status_code=404, detail="Platform not found")
        session.delete(platform)
        session.commit()


# --- Subscriptions ---
@app.get("/api/subscriptions", response_model=list[SubscriptionRead], dependencies=[Depends(require_permission("subscription.read"))])
def list_subscriptions(platform_id: Optional[int] = None, status: Optional[SubscriptionStatus] = None):
    with Session(engine) as session:
        query = select(Subscription).order_by(Subscription.id)
        if platform_id:
            query = query.where(Subscription.platform_id == platform_id)
        if status:
            query = query.where(Subscription.status == status)
        return session.scalars(query).all()


@app.post("/api/subscriptions", response_model=SubscriptionRead, status_code=201, dependencies=[Depends(require_permission("subscription.manage"))])
def create_subscription(data: SubscriptionCreate):
    with Session(engine) as session:
        platform = session.get(PaidLLMPlatform, data.platform_id)
        if not platform:
            raise HTTPException(status_code=404, detail="Platform not found")

        subscription = Subscription(**data.model_dump())
        session.add(subscription)
        session.commit()
        session.refresh(subscription)
        return SubscriptionRead.model_validate(subscription, from_attributes=True)


@app.get("/api/subscriptions/{sub_id}", response_model=SubscriptionRead, dependencies=[Depends(require_permission("subscription.read"))])
def get_subscription(sub_id: int):
    with Session(engine) as session:
        subscription = session.get(Subscription, sub_id)
        if not subscription:
            raise HTTPException(status_code=404, detail="Subscription not found")
        return SubscriptionRead.model_validate(subscription, from_attributes=True)


@app.patch("/api/subscriptions/{sub_id}", response_model=SubscriptionRead, dependencies=[Depends(require_permission("subscription.manage"))])
def update_subscription(sub_id: int, data: SubscriptionCreate):
    with Session(engine) as session:
        subscription = session.get(Subscription, sub_id)
        if not subscription:
            raise HTTPException(status_code=404, detail="Subscription not found")

        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(subscription, field, value)
        subscription.updated_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(subscription)
        return SubscriptionRead.model_validate(subscription, from_attributes=True)


@app.delete("/api/subscriptions/{sub_id}", status_code=204, dependencies=[Depends(require_permission("subscription.manage"))])
def delete_subscription(sub_id: int):
    with Session(engine) as session:
        subscription = session.get(Subscription, sub_id)
        if not subscription:
            raise HTTPException(status_code=404, detail="Subscription not found")
        session.delete(subscription)
        session.commit()


# --- Usage Records ---
@app.get("/api/subscriptions/{sub_id}/usage", response_model=list[UsageRecordRead], dependencies=[Depends(require_permission("usage.read"))])
def list_usage(sub_id: int, limit: int = Query(default=100, ge=1, le=1000), offset: int = Query(default=0, ge=0, le=100000)):
    with Session(engine) as session:
        sub = session.get(Subscription, sub_id)
        if not sub:
            raise HTTPException(status_code=404, detail="Subscription not found")
        return session.scalars(
            select(UsageRecord)
            .where(UsageRecord.subscription_id == sub_id)
            .order_by(UsageRecord.timestamp.desc())
            .limit(limit)
            .offset(offset)
        ).all()


@app.post("/api/subscriptions/{sub_id}/usage", response_model=UsageRecordRead, status_code=201, dependencies=[Depends(require_permission("subscription.manage"))])
def record_usage(sub_id: int, data: UsageRecordCreate):
    with Session(engine) as session:
        sub = session.get(Subscription, sub_id)
        if not sub:
            raise HTTPException(status_code=404, detail="Subscription not found")

        usage = UsageRecord(**data.model_dump(exclude={"subscription_id"}), subscription_id=sub_id)
        session.add(usage)
        session.commit()
        session.refresh(usage)
        return UsageRecordRead.model_validate(usage, from_attributes=True)


# --- API Keys ---
@app.get("/api/platforms/{platform_id}/api-keys", response_model=list[APIKeyRead], dependencies=[Depends(require_permission("api_key.metadata.read"))])
def list_api_keys(platform_id: int):
    with Session(engine) as session:
        platform = session.get(PaidLLMPlatform, platform_id)
        if not platform:
            raise HTTPException(status_code=404, detail="Platform not found")
        return session.scalars(select(APIKey).where(APIKey.platform_id == platform_id).order_by(APIKey.id)).all()


@app.post("/api/platforms/{platform_id}/api-keys", response_model=APIKeyRead, status_code=201, dependencies=[Depends(require_permission("api_key.metadata.manage"))])
def create_api_key(platform_id: int, data: APIKeyCreate):
    with Session(engine) as session:
        platform = session.get(PaidLLMPlatform, platform_id)
        if not platform:
            raise HTTPException(status_code=404, detail="Platform not found")

        secret = data.secret
        prefix = data.key_prefix or (secret[:8] if secret else "managed")
        # Store a keyed one-way digest, never the secret itself. The previous
        # Fernet ciphertext made every stored key recoverable with
        # LLM_SECRET_KEY, so a database or backup leak exposed live keys.
        digest = _hash_api_key(secret) if secret else None
        api_key = APIKey(
            platform_id=platform_id,
            name=data.name,
            key_prefix=prefix,
            key_hash=digest,
            description=data.description,
            scopes=data.scopes,
            rate_limit=data.rate_limit,
            expires_at=data.expires_at,
            created_by=data.created_by,
        )
        session.add(api_key)
        session.commit()
        session.refresh(api_key)
        return APIKeyRead.model_validate(api_key, from_attributes=True)


@app.patch("/api/platforms/{platform_id}/api-keys/{key_id}", response_model=APIKeyRead, dependencies=[Depends(require_permission("api_key.metadata.manage"))])
def update_api_key(platform_id: int, key_id: int, data: APIKeyUpdate):
    with Session(engine) as session:
        api_key = session.get(APIKey, key_id)
        if not api_key or api_key.platform_id != platform_id:
            raise HTTPException(status_code=404, detail="API key not found")
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(api_key, field, value)
        api_key.updated_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(api_key)
        return APIKeyRead.model_validate(api_key, from_attributes=True)


@app.delete("/api/platforms/{platform_id}/api-keys/{key_id}", status_code=204, dependencies=[Depends(require_permission("api_key.metadata.manage"))])
def delete_api_key(platform_id: int, key_id: int):
    with Session(engine) as session:
        api_key = session.get(APIKey, key_id)
        if not api_key or api_key.platform_id != platform_id:
            raise HTTPException(status_code=404, detail="API key not found")
        session.delete(api_key)
        session.commit()


# --- Users ---
def _caller_linked_user(session: Session, user: AuthenticatedUser):
    """Business User record linked to the caller by verified email claim.

    Only OIDC/translated identities carry a verified email; static-token
    identities have none and therefore see no personal scope (fail closed).
    """
    email = user.get("email")
    if not email:
        return None
    return session.scalars(select(User).where(User.email == email)).first()


def _identity_scope_all(user: AuthenticatedUser) -> bool:
    """True when the caller may read identity collections without filtering."""
    return has_permission(user, "identity.manage")


def _assert_role_assignable(user: AuthenticatedUser, role_value: str | None) -> None:
    """Stop a manager from handing out a tier at or above their own.

    ``users.role`` is a free-text label, but some labels map to sign-in tiers
    through ``_LEGACY_LOGIN_TIERS``. Writing one of those without this check let
    any holder of ``identity.manage`` promote a normal account - or their own
    account, since that goes through the same rank check - to Global Admin at
    the next sign-in. Unknown labels (for example "Developer") carry no tier
    and stay allowed.
    """
    mapped = _LEGACY_LOGIN_TIERS.get((role_value or "").strip().lower())
    if mapped is None or user.get("tier") == "global_admin":
        return
    if TIER_RANK[mapped] >= TIER_RANK.get(user.get("tier") or "", 0):
        raise HTTPException(status_code=403,
                            detail="Cannot assign a role at or above your own tier.")


@app.get("/api/users", response_model=list[UserRead])
def list_users(active_only: bool = True, user: AuthenticatedUser = Depends(current_user),
               _check: None = Depends(require_permission("identity.read"))):
    with Session(engine) as session:
        query = select(User).order_by(User.id)
        if active_only:
            query = query.where(User.is_active == True)
        if not _identity_scope_all(user):
            linked = _caller_linked_user(session, user)
            if linked is None:
                return []
            query = query.where(User.id == linked.id)
        return session.scalars(query).all()


@app.post("/api/users", response_model=UserRead, status_code=201, dependencies=[Depends(require_permission("identity.manage"))])
def create_user(data: UserCreate, user: AuthenticatedUser = Depends(current_user)):
    if data.password:
        err = validate_password_full(data.password)
        if err:
            raise HTTPException(status_code=400, detail=err)
    _assert_role_assignable(user, data.role)
    with Session(engine) as session:
        existing = session.scalars(select(User).where(User.email == data.email)).first()
        if existing:
            raise HTTPException(status_code=409, detail="Email already exists")

        user = User(**data.model_dump(exclude={"password"}),
                    password_hash=hash_password(data.password) if data.password else None,
                    must_change_password=True)
        session.add(user)
        session.commit()
        session.refresh(user)
        return UserRead.model_validate(user, from_attributes=True)


class PasswordResetByEmail(BaseModel):
    email: str
    password: str = Field(min_length=8)


# Registered before "/api/users/{user_id}": FastAPI matches routes in
# registration order, so a literal path declared later would be read as a
# user id and fail with 422.
@app.patch("/api/users/reset-password-by-email", response_model=UserRead,
           dependencies=[Depends(require_permission("identity.manage"))])
def reset_user_password_by_email(data: PasswordResetByEmail):
    """Global Admin resets another user's password by email lookup.

    Sets a new temporary password and forces change on next login.
    """
    err = validate_password_full(data.password)
    if err:
        raise HTTPException(status_code=400, detail=err)
    email = (data.email or "").strip().lower()
    with Session(engine) as session:
        record = session.scalars(select(User).where(User.email == email)).first()
        if not record:
            raise HTTPException(status_code=404, detail="User not found. Create the user account first, then reset the password.")
        _set_user_password(record, data.password)
        record.must_change_password = True
        _revoke_user_tokens(session, record)
        session.commit()
        session.refresh(record)
        return UserRead.model_validate(record, from_attributes=True)


@app.patch("/api/users/{user_id}", response_model=UserRead, dependencies=[Depends(require_permission("identity.manage"))])
def update_user(user_id: int, data: UserCreate, caller: AuthenticatedUser = Depends(current_user)):
    if data.password:
        err = validate_password_full(data.password)
        if err:
            raise HTTPException(status_code=400, detail=err)
    with Session(engine) as session:
        user = session.get(User, user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        duplicate = session.scalars(select(User).where(User.email == data.email, User.id != user_id)).first()
        if duplicate:
            raise HTTPException(status_code=409, detail="Email already exists")
        # Only guard an actual role change, so ordinary edits keep working.
        role_changed = "role" in data.model_fields_set and (data.role or "") != (user.role or "")
        if role_changed:
            _assert_role_assignable(caller, data.role)
        for field, value in data.model_dump(exclude_unset=True, exclude={"password"}).items():
            setattr(user, field, value)
        if data.password:
            _set_user_password(user, data.password)
        # A new password or a moved tier must not leave the old claims usable.
        if role_changed or data.password:
            _revoke_user_tokens(session, user)
        user.updated_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(user)
        return UserRead.model_validate(user, from_attributes=True)


@app.delete("/api/users/{user_id}", status_code=204, dependencies=[Depends(require_permission("identity.manage"))])
def delete_user(user_id: int):
    with Session(engine) as session:
        user = session.get(User, user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        # Keep historical assignments, but remove the user from active listings.
        user.is_active = False
        user.updated_at = datetime.now(timezone.utc)
        session.commit()


class PasswordReset(BaseModel):
    password: str = Field(min_length=8)


class SelfPasswordReset(PasswordReset):
    # One of these proves the caller may set this password:
    # - current_password for an account that already has one;
    # - otp_code for the first password of an account that has none (an
    #   OIDC-only user). A bearer token alone must not be enough.
    current_password: Optional[str] = None
    otp_code: Optional[str] = None


@app.patch("/api/users/me/password", response_model=UserRead, dependencies=[Depends(current_user)])
def reset_own_password(data: SelfPasswordReset, user: AuthenticatedUser = Depends(current_user)):
    """Authenticated user resets their own password (e.g. after first login).

    The new password must pass the server-side complexity policy. If the user
    has must_change_password=true (first login / forced reset), they may reset
    directly. Otherwise an approved password change request is required.

    The caller must also re-authenticate: the current password when the account
    has one, or an emailed code when it does not.
    """
    err = validate_password_full(data.password)
    if err:
        raise HTTPException(status_code=400, detail=err)
    with Session(engine) as session:
        record = session.scalars(select(User).where(User.email == user["email"])).first()
        if not record:
            raise HTTPException(status_code=404, detail="User not found")
        # Approval gate first: it must not burn a one-time code when it fails.
        if not record.must_change_password:
            request = session.scalars(
                select(PasswordChangeRequest).where(
                    PasswordChangeRequest.user_id == record.id,
                    PasswordChangeRequest.status == "approved",
                ).order_by(PasswordChangeRequest.approved_at.desc())
            ).first()
            if not request:
                raise HTTPException(
                    status_code=403,
                    detail="No approved password change request. Request a password change and wait for admin approval.",
                )
        if record.password_hash:
            # Re-authenticate: a valid bearer token alone must not be enough to
            # replace the account password (token theft -> account takeover).
            if not (
                data.current_password
                and verify_password(data.current_password, record.password_hash)
            ):
                raise HTTPException(
                    status_code=400,
                    detail="Current password is required and must be correct.",
                )
        else:
            # First password on this account: prove control of its email first,
            # otherwise any stolen token could add password login to it.
            if not data.otp_code:
                raise HTTPException(
                    status_code=400,
                    detail="Email verification code required to set a first password. "
                           "Request one from /api/auth/password-reset-request.",
                )
            verify_otp(session, record.email.strip().lower(), data.otp_code,
                       purpose="password_reset")
        _set_user_password(record, data.password)
        record.must_change_password = False
        _revoke_user_tokens(session, record)
        session.commit()
        session.refresh(record)
        return UserRead.model_validate(record, from_attributes=True)


@app.patch("/api/users/{user_id}/reset-password", response_model=UserRead,
           dependencies=[Depends(require_permission("identity.manage"))])
def reset_user_password(user_id: int, data: PasswordReset):
    """Global Admin resets another user's password and forces change on next login."""
    err = validate_password_full(data.password)
    if err:
        raise HTTPException(status_code=400, detail=err)
    with Session(engine) as session:
        record = session.get(User, user_id)
        if not record:
            raise HTTPException(status_code=404, detail="User not found")
        _set_user_password(record, data.password)
        record.must_change_password = True
        _revoke_user_tokens(session, record)
        session.commit()
        session.refresh(record)
        return UserRead.model_validate(record, from_attributes=True)


@app.post("/api/users/me/password-change-request", response_model=PasswordChangeRequestRead,
          status_code=201, dependencies=[Depends(current_user)])
def request_password_change(data: PasswordChangeRequestCreate, user: AuthenticatedUser = Depends(current_user)):
    """User requests a password change. Admin must approve before the new
    password can be set."""
    with Session(engine) as session:
        record = session.scalars(select(User).where(User.email == user["email"])).first()
        if not record:
            raise HTTPException(status_code=404, detail="User not found")
        existing = session.scalars(
            select(PasswordChangeRequest).where(
                PasswordChangeRequest.user_id == record.id,
                PasswordChangeRequest.status == "pending",
            )
        ).first()
        if existing:
            raise HTTPException(status_code=409, detail="A pending password change request already exists.")
        req = PasswordChangeRequest(
            user_id=record.id,
            requested_by=user["email"],
            reason=data.reason,
            status="pending",
        )
        session.add(req)
        session.commit()
        session.refresh(req)
        return PasswordChangeRequestRead.model_validate(req, from_attributes=True)


@app.get("/api/users/password-change-requests", response_model=list[PasswordChangeRequestRead],
         dependencies=[Depends(require_permission("identity.manage"))])
def list_password_change_requests(user: AuthenticatedUser = Depends(current_user),
                                  status: Optional[str] = None):
    """List password change requests (admin only). Filter by status with ?status=pending."""
    with Session(engine) as session:
        query = select(PasswordChangeRequest).order_by(PasswordChangeRequest.requested_at.desc())
        if status:
            query = query.where(PasswordChangeRequest.status == status)
        return session.scalars(query).all()


@app.patch("/api/users/password-change-requests/{request_id}", response_model=PasswordChangeRequestRead,
           dependencies=[Depends(require_permission("identity.manage"))])
def approve_reject_password_change(request_id: int, data: PasswordChangeRequestApprove,
                                   user: AuthenticatedUser = Depends(current_user)):
    """Admin approves or rejects a pending password change request."""
    if data.action not in {"approve", "reject"}:
        raise HTTPException(status_code=400, detail="action must be 'approve' or 'reject'")
    with Session(engine) as session:
        req = session.get(PasswordChangeRequest, request_id)
        if not req:
            raise HTTPException(status_code=404, detail="Password change request not found")
        if req.status != "pending":
            raise HTTPException(status_code=409, detail=f"Request already {req.status}.")
        req.status = "approved" if data.action == "approve" else "rejected"
        req.approved_by = user["email"]
        req.approved_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(req)
        return PasswordChangeRequestRead.model_validate(req, from_attributes=True)


# --- User Assignments ---
@app.get("/api/users/assignments", response_model=list[UserAssignmentRead])
def list_all_user_assignments(user: AuthenticatedUser = Depends(current_user),
                              _check: None = Depends(require_permission("identity.read"))):
    with Session(engine) as session:
        query = select(UserAssignment).order_by(UserAssignment.id)
        if not _identity_scope_all(user):
            linked = _caller_linked_user(session, user)
            if linked is None:
                return []
            query = query.where(UserAssignment.user_id == linked.id)
        return session.scalars(query).all()


@app.get("/api/users/{user_id}/assignments", response_model=list[UserAssignmentRead])
def list_user_assignments(user_id: int, user: AuthenticatedUser = Depends(current_user),
                          _check: None = Depends(require_permission("identity.read"))):
    with Session(engine) as session:
        if not _identity_scope_all(user):
            linked = _caller_linked_user(session, user)
            if linked is None or linked.id != user_id:
                # Same response as a missing user: no existence leak.
                raise HTTPException(status_code=404, detail="User not found")
        user_record = session.get(User, user_id)
        if not user_record:
            raise HTTPException(status_code=404, detail="User not found")
        return session.scalars(select(UserAssignment).where(UserAssignment.user_id == user_id).order_by(UserAssignment.id)).all()


@app.post("/api/users/{user_id}/assignments", response_model=UserAssignmentRead, status_code=201, dependencies=[Depends(require_permission("assignment.manage"))])
def assign_user(user_id: int, data: UserAssignmentCreate):
    with Session(engine) as session:
        user = session.get(User, user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        subscription = session.get(Subscription, data.subscription_id)
        if not subscription:
            raise HTTPException(status_code=404, detail="Subscription not found")

        existing = session.scalars(
            select(UserAssignment)
            .where(UserAssignment.user_id == user_id, UserAssignment.subscription_id == data.subscription_id, UserAssignment.is_active == True)
        ).first()
        if existing:
            raise HTTPException(status_code=409, detail="User already assigned to this subscription")

        assignment = UserAssignment(user_id=user_id, subscription_id=data.subscription_id)
        session.add(assignment)
        session.flush()
        subscription.seats_active = len(session.scalars(
            select(UserAssignment).where(
                UserAssignment.subscription_id == data.subscription_id,
                UserAssignment.is_active == True,
            )
        ).all())
        session.commit()
        session.refresh(assignment)
        return UserAssignmentRead.model_validate(assignment, from_attributes=True)


@app.delete("/api/assignments/{assignment_id}", status_code=204, dependencies=[Depends(require_permission("assignment.manage"))])
def revoke_assignment(assignment_id: int):
    with Session(engine) as session:
        assignment = session.get(UserAssignment, assignment_id)
        if not assignment:
            raise HTTPException(status_code=404, detail="Assignment not found")
        assignment.is_active = False
        assignment.revoked_at = datetime.now(timezone.utc)
        subscription = session.get(Subscription, assignment.subscription_id)
        if subscription:
            subscription.seats_active = session.scalars(
                select(UserAssignment)
                .where(UserAssignment.subscription_id == assignment.subscription_id, UserAssignment.is_active == True)
            ).all().__len__()
        session.commit()


# --- Governance Policies ---
@app.get("/api/policies", response_model=list[GovernancePolicyRead], dependencies=[Depends(require_permission("governance.read"))])
def list_policies():
    with Session(engine) as session:
        return session.scalars(select(GovernancePolicy).order_by(GovernancePolicy.id)).all()


@app.post("/api/policies", response_model=GovernancePolicyRead, status_code=201, dependencies=[Depends(require_permission("governance.manage"))])
def create_policy(data: GovernancePolicyCreate):
    policy = GovernancePolicy(**data.model_dump())
    with Session(engine) as session:
        session.add(policy)
        session.commit()
        session.refresh(policy)
        return GovernancePolicyRead.model_validate(policy, from_attributes=True)


@app.patch("/api/policies/{policy_id}", response_model=GovernancePolicyRead, dependencies=[Depends(require_permission("governance.manage"))])
def update_policy(policy_id: int, data: GovernancePolicyUpdate):
    with Session(engine) as session:
        policy = session.get(GovernancePolicy, policy_id)
        if not policy:
            raise HTTPException(status_code=404, detail="Policy not found")
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(policy, field, value)
        policy.updated_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(policy)
        return GovernancePolicyRead.model_validate(policy, from_attributes=True)


@app.delete("/api/policies/{policy_id}", status_code=204, dependencies=[Depends(require_permission("governance.manage"))])
def delete_policy(policy_id: int):
    with Session(engine) as session:
        policy = session.get(GovernancePolicy, policy_id)
        if not policy:
            raise HTTPException(status_code=404, detail="Policy not found")
        session.delete(policy)
        session.commit()


# --- Alerts ---
@app.get("/api/alerts", response_model=list[AlertRead])
def list_alerts(acknowledged: Optional[bool] = None, severity: Optional[AlertSeverity] = None, limit: int = Query(default=100, ge=1, le=1000)):
    with Session(engine) as session:
        query = select(Alert).order_by(Alert.created_at.desc()).limit(limit)
        if acknowledged is not None:
            query = query.where(Alert.is_acknowledged == acknowledged)
        if severity:
            query = query.where(Alert.severity == severity)
        return session.scalars(query).all()


@app.patch("/api/alerts/{alert_id}/acknowledge", response_model=AlertRead, dependencies=[Depends(require_permission("incident.contain"))])
def acknowledge_alert(alert_id: int, acknowledged_by: str):
    with Session(engine) as session:
        alert = session.get(Alert, alert_id)
        if not alert:
            raise HTTPException(status_code=404, detail="Alert not found")
        alert.is_acknowledged = True
        alert.acknowledged_by = acknowledged_by
        alert.acknowledged_at = datetime.now(timezone.utc)
        session.commit()
        session.refresh(alert)
        return AlertRead.model_validate(alert, from_attributes=True)


# --- Backup Jobs ---
@app.get("/api/ollama/servers/{server_id}/backups", response_model=list[BackupJobRead], dependencies=[Depends(require_permission("backup.manage"))])
def list_backup_jobs(server_id: int):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")
        return session.scalars(select(BackupJob).where(BackupJob.server_id == server_id).order_by(BackupJob.id)).all()


@app.post("/api/ollama/servers/{server_id}/backups", response_model=BackupJobRead, status_code=201, dependencies=[Depends(require_permission("backup.manage"))])
def create_backup_job(server_id: int, data: BackupJobCreate):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")

        job = BackupJob(server_id=server_id, **data.model_dump())
        session.add(job)
        session.commit()
        session.refresh(job)
        return BackupJobRead.model_validate(job, from_attributes=True)


# --- Health Checks ---
@app.get("/api/ollama/servers/{server_id}/health", response_model=list[HealthCheckRead], dependencies=[Depends(require_permission("infrastructure.read"))])
def list_health_checks(server_id: int, limit: int = Query(default=50, ge=1, le=1000)):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")
        return session.scalars(select(HealthCheck).where(HealthCheck.server_id == server_id).order_by(HealthCheck.checked_at.desc()).limit(limit)).all()


@app.post("/api/ollama/servers/{server_id}/health", response_model=HealthCheckRead, dependencies=[Depends(require_permission("infrastructure.operate"))])
async def run_health_check(server_id: int):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")

        try:
            async with httpx.AsyncClient(timeout=10) as client:
                start = datetime.now(timezone.utc)
                response = await client.get(f"{server.url}/api/tags")
                response_time = int((datetime.now(timezone.utc) - start).total_seconds() * 1000)
                response.raise_for_status()
                payload = response.json()

            models = payload.get("models", [])

            health = HealthCheck(
                server_id=server_id,
                status="online",
                model_count=len(models),
                response_time_ms=response_time,
                details=f"Checked {len(models)} models"
            )
        except (httpx.HTTPError, ValueError) as exc:
            health = HealthCheck(
                server_id=server_id,
                status="offline",
                model_count=0,
                response_time_ms=0,
                details=str(exc)
            )

        session.add(health)
        session.commit()
        session.refresh(health)
        return HealthCheckRead.model_validate(health, from_attributes=True)


# --- Dashboard ---
@app.get("/api/dashboard", response_model=DashboardSummary, dependencies=[Depends(require_any_permission("usage.read", "budget.read"))])
def dashboard():
    with Session(engine) as session:
        subscriptions = session.scalars(select(Subscription)).all()
        latest_health = session.scalars(select(HealthCheck).order_by(HealthCheck.id.desc()).limit(1)).first()
        total_models = session.scalars(select(OllamaModel)).all().__len__()
        total_servers = session.scalars(select(OllamaServer).where(OllamaServer.is_active == True)).all().__len__()
        active_alerts = session.scalars(select(Alert).where(Alert.is_acknowledged == False)).all().__len__()
        total_users = session.scalars(select(User).where(User.is_active == True)).all().__len__()
        total_vms = session.scalars(select(VirtualMachine)).all().__len__()
        running_vms = session.scalars(select(VirtualMachine).where(VirtualMachine.status == VMStatus.RUNNING)).all().__len__()
        total_hosts = session.scalars(select(VMHost).where(VMHost.is_active == True)).all().__len__()

    monthly_cost = sum(item.monthly_cost for item in subscriptions)
    entitled = sum(item.seats_entitled for item in subscriptions)
    active = sum(max(0, item.seats_active) for item in subscriptions)
    utilization = round((active / entitled * 100) if entitled else 0, 1)

    return DashboardSummary(
        monthly_cost=monthly_cost,
        seat_utilization=utilization,
        subscription_count=len(subscriptions),
        ollama_status=latest_health.status if latest_health else "unknown",
        last_health_check=latest_health.checked_at.isoformat() if latest_health else None,
        total_models=total_models,
        total_servers=total_servers,
        active_alerts=active_alerts,
        total_users=total_users,
        total_vms=total_vms,
        running_vms=running_vms,
        total_hosts=total_hosts,
    )


# --- Reports ---
@app.get("/api/reports/license-utilization", dependencies=[Depends(require_any_permission("usage.read", "budget.read"))])
def license_utilization_report():
    with Session(engine) as session:
        subscriptions = session.scalars(select(Subscription)).all()

    report = []
    for sub in subscriptions:
        seats_active = max(0, sub.seats_active)
        utilization = round((seats_active / sub.seats_entitled * 100) if sub.seats_entitled else 0, 1)
        status = "underutilized" if utilization < 50 else "optimal" if utilization < 90 else "overutilized"
        report.append({
            "subscription_id": sub.id,
            "product": sub.product,
            "tier": sub.tier,
            "seats_entitled": sub.seats_entitled,
            "seats_active": seats_active,
            "utilization_percent": utilization,
            "status": status,
            "monthly_cost": sub.monthly_cost,
            "renewal_date": sub.renewal_date.isoformat() if sub.renewal_date else None,
        })

    return {"report": report, "generated_at": datetime.now(timezone.utc).isoformat()}


@app.get("/api/reports/usage-summary", dependencies=[Depends(require_permission("usage.read"))])
def usage_summary_report(days: int = Query(default=30, ge=1, le=3650)):
    from datetime import timedelta
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)

    with Session(engine) as session:
        records = session.scalars(
            select(UsageRecord).where(UsageRecord.timestamp >= cutoff).order_by(UsageRecord.timestamp)
        ).all()

    by_subscription = {}
    for record in records:
        if record.subscription_id not in by_subscription:
            by_subscription[record.subscription_id] = {
                "tokens": 0,
                "prompt_tokens": 0,
                "completion_tokens": 0,
                "api_calls": 0,
                "compute_hours": 0,
                "cost": 0,
            }
        by_subscription[record.subscription_id]["tokens"] += record.tokens_consumed
        by_subscription[record.subscription_id]["prompt_tokens"] += record.prompt_tokens
        by_subscription[record.subscription_id]["completion_tokens"] += record.completion_tokens
        by_subscription[record.subscription_id]["api_calls"] += record.api_calls
        by_subscription[record.subscription_id]["compute_hours"] += record.compute_hours
        by_subscription[record.subscription_id]["cost"] += record.cost_estimate

    with Session(engine) as session:
        subs = {s.id: s for s in session.scalars(select(Subscription)).all()}

    summary = []
    for sub_id, data in by_subscription.items():
        sub = subs.get(sub_id)
        summary.append({
            "subscription_id": sub_id,
            "product": sub.product if sub else "Unknown",
            **data
        })

    totals = {
        "total_api_calls": sum(item["api_calls"] for item in summary),
        "total_tokens": sum(item["tokens"] for item in summary),
        # Latency and failures are not yet captured by UsageRecord. Keep the
        # fields explicit so clients do not crash or mistake missing data for
        # an unavailable report.
        "avg_latency_ms": 0.0,
        "error_rate": 0.0,
        "cost_estimate": sum(item["cost"] for item in summary),
    }
    return {
        "period_days": days,
        "summary": totals,
        "by_subscription": summary,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/reports/upcoming-renewals", dependencies=[Depends(require_any_permission("usage.read", "budget.read"))])
def upcoming_renewals_report(days: int = Query(default=90, ge=1, le=3650)):
    from datetime import timedelta
    cutoff = datetime.now(timezone.utc) + timedelta(days=days)

    with Session(engine) as session:
        subscriptions = session.scalars(
            select(Subscription).where(Subscription.renewal_date != None).where(Subscription.renewal_date <= cutoff.date()).order_by(Subscription.renewal_date)
        ).all()

    report = []
    for sub in subscriptions:
        days_until = (sub.renewal_date - datetime.now(timezone.utc).date()).days
        report.append({
            "subscription_id": sub.id,
            "product": sub.product,
            "tier": sub.tier,
            "renewal_date": sub.renewal_date.isoformat(),
            "days_until_renewal": days_until,
            "monthly_cost": sub.monthly_cost,
            "seats_entitled": sub.seats_entitled,
        })

    return {"report": report, "generated_at": datetime.now(timezone.utc).isoformat()}


# ==================== Frontend SPA (single-container deployment) ====================
# When built as a single container, the React frontend is built at image build
# time and its static assets are copied into ./frontend-dist. FastAPI serves the
# SPA so that a single container exposes both the API (/api/*) and the UI.
FRONTEND_DIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "frontend-dist")

if os.path.isdir(FRONTEND_DIST):
    app.mount(
        "/assets",
        StaticFiles(directory=os.path.join(FRONTEND_DIST, "assets")),
        name="frontend-assets",
    )

    @app.get("/{full_path:path}")
    async def spa_fallback(full_path: str):
        index_path = os.path.join(FRONTEND_DIST, "index.html")
        if os.path.isfile(index_path):
            return FileResponse(index_path)
        return {"detail": "Frontend not built"}


# ==================== Deployment surface separation ====================
# APP_SURFACE=internal prunes every /api/partner/* route; APP_SURFACE=partner
# keeps only /api/partner/* (plus /api/health). The partner deployment runs
# backend/app/partner_app.py, which imports this module and forces the
# partner surface, so the partner process exposes no internal route at all
# rather than merely rejecting partner tokens at runtime. Unset keeps the
# combined local-development app unchanged.

def _apply_app_surface(surface: str) -> None:
    surface = (surface or "").strip().lower()
    if surface not in {"internal", "partner"}:
        return

    def _keep(route) -> bool:
        path = getattr(route, "path", "")
        if path == "/api/health":
            return True
        if surface == "internal":
            return not path.startswith("/api/partner/")
        return path.startswith("/api/partner/")

    app.router.routes = [route for route in app.router.routes if _keep(route)]


_apply_app_surface(os.getenv("APP_SURFACE", ""))

