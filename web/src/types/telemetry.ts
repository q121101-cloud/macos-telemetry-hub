export interface HostTelemetry {
  hostname: string;
  platform: string;
  chip: string;
  uptime_seconds: number;
}

export interface BatteryTelemetry {
  installed: boolean;
  percentage: number;
  is_charging: boolean;
  fully_charged: boolean;
  external_connected: boolean;
  cycle_count: number;
  voltage_v: number;
  amperage_ma: number;
  wattage_w: number;
  temperature_c: number;
  health_percent: number;
  design_capacity_mah: number;
  full_charge_capacity_mah: number;
  remaining_capacity_mah: number;
  time_remaining_min: number;
}

export interface CpuTelemetry {
  brand: string;
  total_cores: number;
  p_cores: number;
  e_cores: number;
  user_percent: number;
  sys_percent: number;
  idle_percent: number;
  total_used_percent: number;
  load_avg: [number, number, number];
  per_core_usage?: number[];
}

export interface GpuTelemetry {
  model: string;
  core_count: number;
  utilization_percent: number;
  memory_in_use_bytes: number;
  memory_allocated_bytes: number;
}

export interface MemoryTelemetry {
  total_gb: number;
  used_gb: number;
  free_gb: number;
  active_gb: number;
  inactive_gb: number;
  wired_gb: number;
  compressed_gb: number;
  purgeable_gb: number;
  used_percent: number;
  page_size_bytes: number;
}

export interface DiskTelemetry {
  mount: string;
  total_gb: number;
  used_gb: number;
  free_gb: number;
  used_percent: number;
}

export interface NetworkTelemetry {
  primary_interface: string;
  rx_bytes_sec: number;
  tx_bytes_sec: number;
  rx_kb_sec: number;
  tx_kb_sec: number;
  rx_packets_sec: number;
  tx_packets_sec: number;
  total_rx_mb: number;
  total_tx_mb: number;
}

export interface CacheCleanerTelemetry {
  cache_size_bytes: number;
  log_size_bytes: number;
  total_cleanable_bytes: number;
  threshold_bytes: number;
  status: 'idle' | 'cleaning' | 'threshold_exceeded' | string;
  last_cleaned_at: string | null;
  last_cleaned_bytes: number;
}

export interface TelemetryAlert {
  id: string;
  timestamp: number;
  type: 'battery_high' | 'battery_low' | 'thermal' | 'cache' | 'memory' | 'info';
  title: string;
  message: string;
  acknowledged?: boolean;
}

export interface TelemetryPayload {
  timestamp: number;
  host: HostTelemetry;
  battery: BatteryTelemetry;
  cpu: CpuTelemetry;
  gpu: GpuTelemetry;
  memory: MemoryTelemetry;
  disk: DiskTelemetry;
  network: NetworkTelemetry;
  cache_cleaner: CacheCleanerTelemetry;
  alerts: TelemetryAlert[];
}

export type StreamMode = 'live' | 'demo_nominal' | 'demo_stress' | 'supabase';

export type ConnectionStatus = 'connected' | 'connecting' | 'reconnecting' | 'demo' | 'offline';

export interface TelemetryHistory {
  cpu: number[];
  gpu: number[];
  memory: number[];
  battery: number[];
  networkRx: number[];
  networkTx: number[];
  timestamps: number[];
}
