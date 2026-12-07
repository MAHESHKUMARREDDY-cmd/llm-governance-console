import os
from datetime import datetime, date
from enum import Enum as PyEnum
from typing import Optional, List

import httpx
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import Column, Float, Integer, String, Date, DateTime, create_engine, select, ForeignKey, Enum, Text, Boolean, JSON
from sqlalchemy.orm import DeclarativeBase, Session, relationship

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./llm_governance.db")
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434").rstrip("/")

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
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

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
    pulled_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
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
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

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
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    platform = relationship("PaidLLMPlatform", back_populates="subscriptions")
    usage_records = relationship("UsageRecord", back_populates="subscription", cascade="all, delete-orphan")
    user_assignments = relationship("UserAssignment", back_populates="subscription", cascade="all, delete-orphan")


class UsageRecord(Base):
    __tablename__ = "usage_records"

    id = Column(Integer, primary_key=True)
    subscription_id = Column(Integer, ForeignKey("subscriptions.id"), nullable=False)
    timestamp = Column(DateTime, default=datetime.utcnow)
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
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    platform = relationship("PaidLLMPlatform", back_populates="api_keys")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    email = Column(String, nullable=False, unique=True)
    name = Column(String, nullable=False)
    department = Column(String, nullable=True)
    role = Column(String, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    assignments = relationship("UserAssignment", back_populates="user", cascade="all, delete-orphan")


class UserAssignment(Base):
    __tablename__ = "user_assignments"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    subscription_id = Column(Integer, ForeignKey("subscriptions.id"), nullable=False)
    assigned_at = Column(DateTime, default=datetime.utcnow)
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
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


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
    created_at = Column(DateTime, default=datetime.utcnow)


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
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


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
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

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
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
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
    created_at = Column(DateTime, default=datetime.utcnow)

    vm = relationship("VirtualMachine", back_populates="snapshots")


class VMMetric(Base):
    __tablename__ = "vm_metrics"

    id = Column(Integer, primary_key=True)
    host_id = Column(Integer, ForeignKey("vm_hosts.id"), nullable=False)
    vm_id = Column(Integer, ForeignKey("virtual_machines.id"), nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow)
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
    checked_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    details = Column(Text, nullable=True)
    response_time_ms = Column(Integer, nullable=True)
    gpu_utilization = Column(Float, nullable=True)
    memory_utilization = Column(Float, nullable=True)
    disk_utilization = Column(Float, nullable=True)

    server = relationship("OllamaServer", back_populates="health_checks")


Base.metadata.create_all(engine)


# ==================== PYDANTIC SCHEMAS ====================

class OllamaServerCreate(BaseModel):
    name: str
    url: str
    description: Optional[str] = None
    gpu_info: Optional[dict] = None
    cpu_cores: Optional[int] = None
    memory_gb: Optional[float] = None
    storage_gb: Optional[float] = None


class OllamaServerRead(OllamaServerCreate):
    id: int
    is_active: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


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

    class Config:
        from_attributes = True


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

    class Config:
        from_attributes = True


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

    class Config:
        from_attributes = True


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

    class Config:
        from_attributes = True


class APIKeyCreate(BaseModel):
    name: str
    key_prefix: str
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

    class Config:
        from_attributes = True


class UserCreate(BaseModel):
    email: str
    name: str
    department: Optional[str] = None
    role: Optional[str] = None


class UserRead(UserCreate):
    id: int
    is_active: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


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

    class Config:
        from_attributes = True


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

    class Config:
        from_attributes = True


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

    class Config:
        from_attributes = True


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

    class Config:
        from_attributes = True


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

    class Config:
        from_attributes = True


class VMHostCreate(BaseModel):
    name: str
    provider: VMProvider
    endpoint: Optional[str] = None
    username: Optional[str] = None
    password: Optional[str] = None
    ssh_key_path: Optional[str] = None
    cpu_cores: Optional[int] = None
    memory_gb: Optional[float] = None
    storage_gb: Optional[float] = None
    gpu_info: Optional[dict] = None


class VMHostRead(VMHostCreate):
    id: int
    is_active: bool
    last_sync_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class VirtualMachineCreate(BaseModel):
    host_id: int
    name: str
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

    class Config:
        from_attributes = True


class VirtualMachineUpdate(BaseModel):
    name: Optional[str] = None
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
    name: str
    description: Optional[str] = None


class VMSnapshotRead(VMSnapshotCreate):
    id: int
    size_bytes: Optional[int]
    state: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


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

    class Config:
        from_attributes = True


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


# ==================== API ENDPOINTS ====================

app = FastAPI(title="LLM Governance Console", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174", "http://127.0.0.1:5174"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "llm-governance-console"}


# --- VM Hosts ---
@app.get("/api/vm/hosts", response_model=list[VMHostRead])
def list_vm_hosts():
    with Session(engine) as session:
        return session.scalars(select(VMHost).order_by(VMHost.id)).all()


@app.post("/api/vm/hosts", response_model=VMHostRead, status_code=201)
def create_vm_host(data: VMHostCreate):
    host = VMHost(**data.model_dump(exclude={"password"}))
    if data.password:
        host.password_encrypted = data.password  # In production, encrypt this
    with Session(engine) as session:
        session.add(host)
        session.commit()
        session.refresh(host)
        return VMHostRead.model_validate(host, from_attributes=True)


@app.get("/api/vm/hosts/{host_id}", response_model=VMHostRead)
def get_vm_host(host_id: int):
    with Session(engine) as session:
        host = session.get(VMHost, host_id)
        if not host:
            raise HTTPException(status_code=404, detail="Host not found")
        return VMHostRead.model_validate(host, from_attributes=True)


@app.patch("/api/vm/hosts/{host_id}", response_model=VMHostRead)
def update_vm_host(host_id: int, data: VMHostCreate):
    with Session(engine) as session:
        host = session.get(VMHost, host_id)
        if not host:
            raise HTTPException(status_code=404, detail="Host not found")
        for field, value in data.model_dump(exclude_unset=True, exclude={"password"}).items():
            setattr(host, field, value)
        if data.password:
            host.password_encrypted = data.password
        host.updated_at = datetime.utcnow()
        session.commit()
        session.refresh(host)
        return VMHostRead.model_validate(host, from_attributes=True)


@app.delete("/api/vm/hosts/{host_id}", status_code=204)
def delete_vm_host(host_id: int):
    with Session(engine) as session:
        host = session.get(VMHost, host_id)
        if not host:
            raise HTTPException(status_code=404, detail="Host not found")
        session.delete(host)
        session.commit()


@app.post("/api/vm/hosts/{host_id}/sync", status_code=202)
def sync_vm_host(host_id: int):
    """Sync VMs from a host (placeholder for provider integration)"""
    with Session(engine) as session:
        host = session.get(VMHost, host_id)
        if not host:
            raise HTTPException(status_code=404, detail="Host not found")
        host.last_sync_at = datetime.utcnow()
        session.commit()
    return {"synced": True, "host": host.name, "provider": host.provider.value}


# --- Virtual Machines ---
@app.get("/api/vm/vms", response_model=list[VirtualMachineRead])
def list_vms(host_id: Optional[int] = None, status: Optional[VMStatus] = None):
    with Session(engine) as session:
        query = select(VirtualMachine).order_by(VirtualMachine.id)
        if host_id:
            query = query.where(VirtualMachine.host_id == host_id)
        if status:
            query = query.where(VirtualMachine.status == status)
        return session.scalars(query).all()


@app.post("/api/vm/vms", response_model=VirtualMachineRead, status_code=201)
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


@app.get("/api/vm/vms/{vm_id}", response_model=VirtualMachineRead)
def get_vm(vm_id: int):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        return VirtualMachineRead.model_validate(vm, from_attributes=True)


@app.patch("/api/vm/vms/{vm_id}", response_model=VirtualMachineRead)
def update_vm(vm_id: int, data: VirtualMachineUpdate):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(vm, field, value)
        vm.updated_at = datetime.utcnow()
        session.commit()
        session.refresh(vm)
        return VirtualMachineRead.model_validate(vm, from_attributes=True)


@app.delete("/api/vm/vms/{vm_id}", status_code=204)
def delete_vm(vm_id: int):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        session.delete(vm)
        session.commit()


# --- VM Power Operations ---
@app.post("/api/vm/vms/{vm_id}/start", response_model=VirtualMachineRead)
def start_vm(vm_id: int):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        vm.status = VMStatus.STARTING
        session.commit()
        # In production, call provider API to start VM
        vm.status = VMStatus.RUNNING
        vm.last_seen_at = datetime.utcnow()
        session.commit()
        session.refresh(vm)
        return VirtualMachineRead.model_validate(vm, from_attributes=True)


@app.post("/api/vm/vms/{vm_id}/stop", response_model=VirtualMachineRead)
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


@app.post("/api/vm/vms/{vm_id}/restart", response_model=VirtualMachineRead)
def restart_vm(vm_id: int):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        vm.status = VMStatus.STOPPING
        session.commit()
        # In production, call provider API to restart VM
        vm.status = VMStatus.RUNNING
        vm.last_seen_at = datetime.utcnow()
        session.commit()
        session.refresh(vm)
        return VirtualMachineRead.model_validate(vm, from_attributes=True)


# --- VM Snapshots ---
@app.get("/api/vm/vms/{vm_id}/snapshots", response_model=list[VMSnapshotRead])
def list_vm_snapshots(vm_id: int):
    with Session(engine) as session:
        vm = session.get(VirtualMachine, vm_id)
        if not vm:
            raise HTTPException(status_code=404, detail="VM not found")
        return session.scalars(select(VMSnapshot).where(VMSnapshot.vm_id == vm_id).order_by(VMSnapshot.created_at.desc())).all()


@app.post("/api/vm/vms/{vm_id}/snapshots", response_model=VMSnapshotRead, status_code=201)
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


@app.delete("/api/vm/snapshots/{snapshot_id}", status_code=204)
def delete_vm_snapshot(snapshot_id: int):
    with Session(engine) as session:
        snapshot = session.get(VMSnapshot, snapshot_id)
        if not snapshot:
            raise HTTPException(status_code=404, detail="Snapshot not found")
        session.delete(snapshot)
        session.commit()


# --- VM Metrics ---
@app.get("/api/vm/metrics", response_model=list[VMMetricRead])
def list_vm_metrics(host_id: Optional[int] = None, vm_id: Optional[int] = None, limit: int = 100):
    with Session(engine) as session:
        query = select(VMMetric).order_by(VMMetric.timestamp.desc()).limit(limit)
        if host_id:
            query = query.where(VMMetric.host_id == host_id)
        if vm_id:
            query = query.where(VMMetric.vm_id == vm_id)
        return session.scalars(query).all()


@app.post("/api/vm/metrics", response_model=VMMetricRead, status_code=201)
def record_vm_metric(data: VMMetricCreate):
    with Session(engine) as session:
        metric = VMMetric(**data.model_dump())
        session.add(metric)
        session.commit()
        session.refresh(metric)
        return VMMetricRead.model_validate(metric, from_attributes=True)


# --- VM Dashboard ---
@app.get("/api/vm/dashboard", response_model=VMDashboardSummary)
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
@app.get("/api/ollama/servers", response_model=list[OllamaServerRead])
def list_ollama_servers():
    with Session(engine) as session:
        return session.scalars(select(OllamaServer).order_by(OllamaServer.id)).all()


@app.post("/api/ollama/servers", response_model=OllamaServerRead, status_code=201)
def create_ollama_server(data: OllamaServerCreate):
    server = OllamaServer(**data.model_dump())
    with Session(engine) as session:
        session.add(server)
        session.commit()
        session.refresh(server)
        return OllamaServerRead.model_validate(server, from_attributes=True)


@app.get("/api/ollama/servers/{server_id}", response_model=OllamaServerRead)
def get_ollama_server(server_id: int):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")
        return OllamaServerRead.model_validate(server, from_attributes=True)


@app.delete("/api/ollama/servers/{server_id}", status_code=204)
def delete_ollama_server(server_id: int):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")
        session.delete(server)
        session.commit()


# --- Ollama Models ---
@app.get("/api/ollama/servers/{server_id}/models", response_model=list[OllamaModelRead])
def list_ollama_models(server_id: int):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")
        return session.scalars(select(OllamaModel).where(OllamaModel.server_id == server_id).order_by(OllamaModel.name)).all()


@app.post("/api/ollama/servers/{server_id}/sync", status_code=202)
async def sync_ollama_models(server_id: int):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")

        try:
            async with httpx.AsyncClient(timeout=30) as client:
                start = datetime.utcnow()
                response = await client.get(f"{server.url}/api/tags")
                response.raise_for_status()
                response_time = int((datetime.utcnow() - start).total_seconds() * 1000)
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
                model.updated_at = datetime.utcnow()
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


@app.post("/api/ollama/servers/{server_id}/models/pull", status_code=202)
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
@app.get("/api/platforms", response_model=list[PaidLLMPlatformRead])
def list_platforms():
    with Session(engine) as session:
        return session.scalars(select(PaidLLMPlatform).order_by(PaidLLMPlatform.id)).all()


@app.post("/api/platforms", response_model=PaidLLMPlatformRead, status_code=201)
def create_platform(data: PaidLLMPlatformCreate):
    platform = PaidLLMPlatform(**data.model_dump())
    with Session(engine) as session:
        session.add(platform)
        session.commit()
        session.refresh(platform)
        return PaidLLMPlatformRead.model_validate(platform, from_attributes=True)


@app.get("/api/platforms/{platform_id}", response_model=PaidLLMPlatformRead)
def get_platform(platform_id: int):
    with Session(engine) as session:
        platform = session.get(PaidLLMPlatform, platform_id)
        if not platform:
            raise HTTPException(status_code=404, detail="Platform not found")
        return PaidLLMPlatformRead.model_validate(platform, from_attributes=True)


# --- Subscriptions ---
@app.get("/api/subscriptions", response_model=list[SubscriptionRead])
def list_subscriptions(platform_id: Optional[int] = None, status: Optional[SubscriptionStatus] = None):
    with Session(engine) as session:
        query = select(Subscription).order_by(Subscription.id)
        if platform_id:
            query = query.where(Subscription.platform_id == platform_id)
        if status:
            query = query.where(Subscription.status == status)
        return session.scalars(query).all()


@app.post("/api/subscriptions", response_model=SubscriptionRead, status_code=201)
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


@app.get("/api/subscriptions/{sub_id}", response_model=SubscriptionRead)
def get_subscription(sub_id: int):
    with Session(engine) as session:
        subscription = session.get(Subscription, sub_id)
        if not subscription:
            raise HTTPException(status_code=404, detail="Subscription not found")
        return SubscriptionRead.model_validate(subscription, from_attributes=True)


@app.patch("/api/subscriptions/{sub_id}", response_model=SubscriptionRead)
def update_subscription(sub_id: int, data: SubscriptionCreate):
    with Session(engine) as session:
        subscription = session.get(Subscription, sub_id)
        if not subscription:
            raise HTTPException(status_code=404, detail="Subscription not found")

        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(subscription, field, value)
        subscription.updated_at = datetime.utcnow()
        session.commit()
        session.refresh(subscription)
        return SubscriptionRead.model_validate(subscription, from_attributes=True)


# --- Usage Records ---
@app.get("/api/subscriptions/{sub_id}/usage", response_model=list[UsageRecordRead])
def list_usage(sub_id: int, limit: int = 100, offset: int = 0):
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


@app.post("/api/subscriptions/{sub_id}/usage", response_model=UsageRecordRead, status_code=201)
def record_usage(sub_id: int, data: UsageRecordCreate):
    with Session(engine) as session:
        sub = session.get(Subscription, sub_id)
        if not sub:
            raise HTTPException(status_code=404, detail="Subscription not found")

        usage = UsageRecord(**data.model_dump())
        session.add(usage)
        session.commit()
        session.refresh(usage)
        return UsageRecordRead.model_validate(usage, from_attributes=True)


# --- API Keys ---
@app.get("/api/platforms/{platform_id}/api-keys", response_model=list[APIKeyRead])
def list_api_keys(platform_id: int):
    with Session(engine) as session:
        platform = session.get(PaidLLMPlatform, platform_id)
        if not platform:
            raise HTTPException(status_code=404, detail="Platform not found")
        return session.scalars(select(APIKey).where(APIKey.platform_id == platform_id).order_by(APIKey.id)).all()


@app.post("/api/platforms/{platform_id}/api-keys", response_model=APIKeyRead, status_code=201)
def create_api_key(platform_id: int, data: APIKeyCreate):
    with Session(engine) as session:
        platform = session.get(PaidLLMPlatform, platform_id)
        if not platform:
            raise HTTPException(status_code=404, detail="Platform not found")

        api_key = APIKey(platform_id=platform_id, **data.model_dump())
        session.add(api_key)
        session.commit()
        session.refresh(api_key)
        return APIKeyRead.model_validate(api_key, from_attributes=True)


# --- Users ---
@app.get("/api/users", response_model=list[UserRead])
def list_users(active_only: bool = True):
    with Session(engine) as session:
        query = select(User).order_by(User.id)
        if active_only:
            query = query.where(User.is_active == True)
        return session.scalars(query).all()


@app.post("/api/users", response_model=UserRead, status_code=201)
def create_user(data: UserCreate):
    with Session(engine) as session:
        existing = session.scalars(select(User).where(User.email == data.email)).first()
        if existing:
            raise HTTPException(status_code=409, detail="Email already exists")

        user = User(**data.model_dump())
        session.add(user)
        session.commit()
        session.refresh(user)
        return UserRead.model_validate(user, from_attributes=True)


# --- User Assignments ---
@app.get("/api/users/{user_id}/assignments", response_model=list[UserAssignmentRead])
def list_user_assignments(user_id: int):
    with Session(engine) as session:
        user = session.get(User, user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        return session.scalars(select(UserAssignment).where(UserAssignment.user_id == user_id).order_by(UserAssignment.id)).all()


@app.post("/api/users/{user_id}/assignments", response_model=UserAssignmentRead, status_code=201)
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
        subscription.seats_active = session.scalars(select(UserAssignment).where(UserAssignment.subscription_id == data.subscription_id, UserAssignment.is_active == True)).all().__len__() + 1
        session.commit()
        session.refresh(assignment)
        return UserAssignmentRead.model_validate(assignment, from_attributes=True)


@app.delete("/api/assignments/{assignment_id}", status_code=204)
def revoke_assignment(assignment_id: int):
    with Session(engine) as session:
        assignment = session.get(UserAssignment, assignment_id)
        if not assignment:
            raise HTTPException(status_code=404, detail="Assignment not found")
        assignment.is_active = False
        assignment.revoked_at = datetime.utcnow()
        subscription = session.get(Subscription, assignment.subscription_id)
        if subscription:
            subscription.seats_active = session.scalars(
                select(UserAssignment)
                .where(UserAssignment.subscription_id == assignment.subscription_id, UserAssignment.is_active == True)
            ).all().__len__() - 1
        session.commit()


# --- Governance Policies ---
@app.get("/api/policies", response_model=list[GovernancePolicyRead])
def list_policies():
    with Session(engine) as session:
        return session.scalars(select(GovernancePolicy).order_by(GovernancePolicy.id)).all()


@app.post("/api/policies", response_model=GovernancePolicyRead, status_code=201)
def create_policy(data: GovernancePolicyCreate):
    policy = GovernancePolicy(**data.model_dump())
    with Session(engine) as session:
        session.add(policy)
        session.commit()
        session.refresh(policy)
        return GovernancePolicyRead.model_validate(policy, from_attributes=True)


# --- Alerts ---
@app.get("/api/alerts", response_model=list[AlertRead])
def list_alerts(acknowledged: Optional[bool] = None, severity: Optional[AlertSeverity] = None, limit: int = 100):
    with Session(engine) as session:
        query = select(Alert).order_by(Alert.created_at.desc()).limit(limit)
        if acknowledged is not None:
            query = query.where(Alert.is_acknowledged == acknowledged)
        if severity:
            query = query.where(Alert.severity == severity)
        return session.scalars(query).all()


@app.patch("/api/alerts/{alert_id}/acknowledge", response_model=AlertRead)
def acknowledge_alert(alert_id: int, acknowledged_by: str):
    with Session(engine) as session:
        alert = session.get(Alert, alert_id)
        if not alert:
            raise HTTPException(status_code=404, detail="Alert not found")
        alert.is_acknowledged = True
        alert.acknowledged_by = acknowledged_by
        alert.acknowledged_at = datetime.utcnow()
        session.commit()
        session.refresh(alert)
        return AlertRead.model_validate(alert, from_attributes=True)


# --- Backup Jobs ---
@app.get("/api/ollama/servers/{server_id}/backups", response_model=list[BackupJobRead])
def list_backup_jobs(server_id: int):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")
        return session.scalars(select(BackupJob).where(BackupJob.server_id == server_id).order_by(BackupJob.id)).all()


@app.post("/api/ollama/servers/{server_id}/backups", response_model=BackupJobRead, status_code=201)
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
@app.get("/api/ollama/servers/{server_id}/health", response_model=list[HealthCheckRead])
def list_health_checks(server_id: int, limit: int = 50):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")
        return session.scalars(select(HealthCheck).where(HealthCheck.server_id == server_id).order_by(HealthCheck.checked_at.desc()).limit(limit)).all()


@app.post("/api/ollama/servers/{server_id}/health", response_model=HealthCheckRead)
async def run_health_check(server_id: int):
    with Session(engine) as session:
        server = session.get(OllamaServer, server_id)
        if not server:
            raise HTTPException(status_code=404, detail="Server not found")

        try:
            async with httpx.AsyncClient(timeout=10) as client:
                start = datetime.utcnow()
                response = await client.get(f"{server.url}/api/tags")
                response_time = int((datetime.utcnow() - start).total_seconds() * 1000)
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
@app.get("/api/dashboard", response_model=DashboardSummary)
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
    active = sum(item.seats_active for item in subscriptions)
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
@app.get("/api/reports/license-utilization")
def license_utilization_report():
    with Session(engine) as session:
        subscriptions = session.scalars(select(Subscription)).all()

    report = []
    for sub in subscriptions:
        utilization = round((sub.seats_active / sub.seats_entitled * 100) if sub.seats_entitled else 0, 1)
        status = "underutilized" if utilization < 50 else "optimal" if utilization < 90 else "overutilized"
        report.append({
            "subscription_id": sub.id,
            "product": sub.product,
            "tier": sub.tier,
            "seats_entitled": sub.seats_entitled,
            "seats_active": sub.seats_active,
            "utilization_percent": utilization,
            "status": status,
            "monthly_cost": sub.monthly_cost,
            "renewal_date": sub.renewal_date.isoformat() if sub.renewal_date else None,
        })

    return {"report": report, "generated_at": datetime.utcnow().isoformat()}


@app.get("/api/reports/usage-summary")
def usage_summary_report(days: int = 30):
    from datetime import timedelta
    cutoff = datetime.utcnow() - timedelta(days=days)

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

    return {"period_days": days, "summary": summary, "generated_at": datetime.utcnow().isoformat()}


@app.get("/api/reports/upcoming-renewals")
def upcoming_renewals_report(days: int = 90):
    from datetime import timedelta
    cutoff = datetime.utcnow() + timedelta(days=days)

    with Session(engine) as session:
        subscriptions = session.scalars(
            select(Subscription).where(Subscription.renewal_date != None).where(Subscription.renewal_date <= cutoff.date()).order_by(Subscription.renewal_date)
        ).all()

    report = []
    for sub in subscriptions:
        days_until = (sub.renewal_date - datetime.utcnow().date()).days
        report.append({
            "subscription_id": sub.id,
            "product": sub.product,
            "tier": sub.tier,
            "renewal_date": sub.renewal_date.isoformat(),
            "days_until_renewal": days_until,
            "monthly_cost": sub.monthly_cost,
            "seats_entitled": sub.seats_entitled,
        })

    return {"report": report, "generated_at": datetime.utcnow().isoformat()}

