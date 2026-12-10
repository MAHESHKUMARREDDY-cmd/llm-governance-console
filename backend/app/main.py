import os
import ipaddress
from datetime import datetime, date, timezone
from enum import Enum as PyEnum
from typing import Optional, List

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, ConfigDict, field_validator
from sqlalchemy import Column, Float, Integer, String, Date, DateTime, UniqueConstraint, create_engine, inspect, select, text, ForeignKey, Enum, Text, Boolean, JSON
from sqlalchemy.orm import DeclarativeBase, Session, relationship
from urllib.parse import urlparse
from cryptography.fernet import Fernet, InvalidToken

from .libvirt import LibvirtDisabled, LibvirtError, libvirt_service, validate_name
from .security import (
    INTERNAL_PERMISSIONS,
    PARTNER_PERMISSIONS,
    PARTNER_ROLE_PERMISSIONS,
    ROLE_PERMISSIONS,
    TIER_RANK,
    AuthenticatedUser,
    current_user,
    enforce_audience,
    has_permission,
    hash_password,
    issue_login_token,
    require_admin,
    require_any_permission,
    require_partner_permission,
    require_permission,
    verify_password,
)

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./llm_governance.db")
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434").rstrip("/")
MCP_SERVER_URL = os.getenv("MCP_SERVER_URL", "").rstrip("/")
TELEMETRY_ENABLED = os.getenv("LLM_TELEMETRY_ENABLED", "false").lower() in {"1", "true", "yes", "on"}
SECRET_KEY = os.getenv("LLM_SECRET_KEY", "")
_fernet = Fernet(SECRET_KEY.encode()) if SECRET_KEY else None


def encrypt_secret(value: str) -> str:
    if _fernet is None:
        raise RuntimeError("LLM_SECRET_KEY must be configured before storing secrets")
    return _fernet.encrypt(value.encode()).decode()


def decrypt_secret(value: str) -> str:
    if _fernet is None:
        raise RuntimeError("LLM_SECRET_KEY must be configured before reading secrets")
    try:
        return _fernet.decrypt(value.encode()).decode()
    except InvalidToken as exc:
        raise RuntimeError("Stored secret cannot be decrypted") from exc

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
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    @property
    def has_password(self) -> bool:
        """Whether password login is enabled for this account (hash never exposed)."""
        return bool(self.password_hash)

    assignments = relationship("UserAssignment", back_populates="user", cascade="all, delete-orphan")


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


Base.metadata.create_all(engine)


def _ensure_additive_columns() -> None:
    """Additive-only schema evolution for existing databases.

    create_all never alters existing tables, so columns added after a
    database was first created (currently users.password_hash for password
    login) are appended explicitly. Safe to run on every startup.
    """
    columns = {column["name"] for column in inspect(engine).get_columns("users")}
    if "password_hash" not in columns:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE users ADD COLUMN password_hash VARCHAR"))


def _find_user_by_email(session: Session, email: str) -> User | None:
    normalized = (email or "").strip().lower()
    for record in session.scalars(select(User)).all():
        if record.email.strip().lower() == normalized:
            return record
    return None


def _ensure_local_user(session: Session, *, email: str, name: str, password: str,
                       role: str | None, department: str | None = None) -> User:
    record = _find_user_by_email(session, email)
    if record is None:
        record = User(email=email.strip().lower(), name=name, department=department,
                      role=role, password_hash=hash_password(password), is_active=True)
        session.add(record)
        session.flush()
    else:
        if not record.password_hash:
            record.password_hash = hash_password(password)
        record.is_active = True
    return record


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
        if not (address.is_private or address.is_loopback or address.is_link_local):
            raise ValueError("Ollama URL must target a local or private address")
        return value.rstrip("/")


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
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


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

app = FastAPI(
    title="LLM Governance Console",
    version="0.2.0",
    dependencies=[Depends(current_user), Depends(enforce_audience)],
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174", "http://127.0.0.1:5174"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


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
        return

    models_data = payload.get("models", [])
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


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "llm-governance-console"}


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
    rows = session.scalars(
        select(TenantMembership).where(TenantMembership.is_active == True)  # noqa: E712
    ).all()
    return [m for m in rows if m.subject.strip().lower() == email]


@app.post("/api/auth/login", response_model=LoginResponse)
def login(data: LoginRequest):
    email = data.email.strip().lower()
    audience = (data.audience or "internal").strip().lower()
    if audience not in {"internal", "partner", "auto"}:
        raise HTTPException(status_code=422, detail="audience must be internal, partner, or auto")
    with Session(engine) as session:
        _rls_context(session, bypass=True)
        record = _find_user_by_email(session, email)
        if not record or not record.is_active or not verify_password(data.password, record.password_hash):
            _audit(session, email or "unknown", "auth.login", "user", None,
                   outcome="failure", details={"reason": "invalid_credentials"})
            session.commit()
            # Same message for unknown email, inactive account, and bad
            # password: no account enumeration.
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
        token = issue_login_token(identity)
        _audit(session, record.email, "auth.login", "user", str(record.id),
               details={"audience": audience, "tier": identity.get("tier")})
        session.commit()
        return LoginResponse(
            access_token=token, audience=audience, subject=record.email,
            email=record.email, tier=identity.get("tier"),
            tenant_ids=sorted({m.tenant_id for m in memberships}),
        )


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
    if data.subject == user["subject"]:
        raise HTTPException(status_code=403, detail="Users cannot grant roles to themselves")
    caller_tier = user.get("tier") or "standard_user"
    if caller_tier != "global_admin" and TIER_RANK[data.tier] >= TIER_RANK[caller_tier]:
        raise HTTPException(status_code=403, detail="Cannot grant a tier at or above your own")
    assignment = RoleAssignment(**data.model_dump(), granted_by=user["subject"])
    with Session(engine) as session:
        _rls_context(session, bypass=True)
        session.add(assignment)
        _audit(session, user["subject"], "role_assignment.create", "role_assignment", None,
               details={"subject": data.subject, "tier": data.tier, "scope_type": data.scope_type})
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
        encrypted = encrypt_secret(secret) if secret else None
        api_key = APIKey(
            platform_id=platform_id,
            name=data.name,
            key_prefix=prefix,
            key_hash=encrypted,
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
def create_user(data: UserCreate):
    with Session(engine) as session:
        existing = session.scalars(select(User).where(User.email == data.email)).first()
        if existing:
            raise HTTPException(status_code=409, detail="Email already exists")

        user = User(**data.model_dump(exclude={"password"}),
                    password_hash=hash_password(data.password) if data.password else None)
        session.add(user)
        session.commit()
        session.refresh(user)
        return UserRead.model_validate(user, from_attributes=True)


@app.patch("/api/users/{user_id}", response_model=UserRead, dependencies=[Depends(require_permission("identity.manage"))])
def update_user(user_id: int, data: UserCreate):
    with Session(engine) as session:
        user = session.get(User, user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        duplicate = session.scalars(select(User).where(User.email == data.email, User.id != user_id)).first()
        if duplicate:
            raise HTTPException(status_code=409, detail="Email already exists")
        for field, value in data.model_dump(exclude_unset=True, exclude={"password"}).items():
            setattr(user, field, value)
        if data.password:
            user.password_hash = hash_password(data.password)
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

