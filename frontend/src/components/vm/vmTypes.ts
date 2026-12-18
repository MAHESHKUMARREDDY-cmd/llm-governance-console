export interface VMHost {
  id: number;
  name: string;
  provider: string;
  endpoint: string | null;
  username: string | null;
  cpu_cores: number | null;
  memory_gb: number | null;
  storage_gb: number | null;
  is_active: boolean;
  last_sync_at: string | null;
  created_at: string;
}

export interface VirtualMachine {
  id: number;
  host_id: number;
  name: string;
  uuid: string | null;
  status: string;
  vcpu: number | null;
  memory_mb: number | null;
  disk_gb: number | null;
  os_type: string | null;
  os_version: string | null;
  ip_address: string | null;
  auto_start: boolean;
  created_at: string;
  last_seen_at: string | null;
  host?: VMHost;
}

export interface VMSnapshot {
  id: number;
  vm_id: number;
  name: string;
  description: string | null;
  size_bytes: number | null;
  state: string | null;
  created_at: string;
}

export interface VMMetric {
  id: number;
  host_id: number;
  vm_id: number | null;
  timestamp: string;
  cpu_percent: number | null;
  memory_percent: number | null;
  disk_read_bytes: number | null;
  disk_write_bytes: number | null;
  net_rx_bytes: number | null;
  net_tx_bytes: number | null;
}

export interface VMDashboardSummary {
  total_hosts: number;
  total_vms: number;
  running_vms: number;
  stopped_vms: number;
  total_vcpu: number;
  total_memory_gb: number;
  total_disk_gb: number;
  providers: Record<string, number>;
}

export interface TimelinePoint {
  id: string;
  timestamp: string;
  label: string;
  readings: VMMetric[];
}

export function formatSnapshotLabel(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatShortTimestamp(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatProvider(provider: string): string {
  return provider.replace(/_/g, " ").toUpperCase();
}

export function buildTimelinePoints(metrics: VMMetric[]): TimelinePoint[] {
  const groups = new Map<string, VMMetric[]>();
  for (const metric of metrics) {
    const time = new Date(metric.timestamp);
    if (Number.isNaN(time.getTime())) continue;
    const key = time.toISOString();
    const readings = groups.get(key);
    if (readings) readings.push(metric);
    else groups.set(key, [metric]);
  }

  return Array.from(groups.entries())
    .map(([timestamp, readings]) => ({
      id: timestamp,
      timestamp,
      label: formatSnapshotLabel(timestamp),
      readings,
    }))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}