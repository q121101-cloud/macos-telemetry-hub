import type { TelemetryPayload } from '../types/telemetry';

let mockRxTotal = 3450.2;
let mockTxTotal = 720.8;
let mockUptime = 142050;

/**
 * Generates a realistic mock telemetry snapshot with optional stress mode.
 */
export function generateMockTelemetrySnapshot(stressMode = false): TelemetryPayload {
  mockUptime += 1;
  const now = Date.now() / 1000;

  // Jitter generator: +/- factor
  const jitter = (base: number, range: number) => {
    const delta = (Math.random() * 2 - 1) * range;
    return Math.max(0, Math.min(100, base + delta));
  };

  const cpuLoad = stressMode ? jitter(88, 7) : jitter(18, 5);
  const userPct = stressMode ? cpuLoad * 0.75 : cpuLoad * 0.45;
  const sysPct = stressMode ? cpuLoad * 0.25 : cpuLoad * 0.35;
  const idlePct = Math.max(0, 100 - userPct - sysPct);

  const gpuLoad = stressMode ? jitter(84, 8) : jitter(14, 4);
  const memUsedPct = stressMode ? jitter(89, 3) : jitter(62, 2);
  const totalMemGb = 36.0;
  const usedMemGb = (totalMemGb * memUsedPct) / 100;
  const freeMemGb = totalMemGb - usedMemGb;

  const rxRate = stressMode ? jitter(14500, 3000) : jitter(450, 150); // KB/s
  const txRate = stressMode ? jitter(8200, 2000) : jitter(85, 30); // KB/s
  mockRxTotal += rxRate / 1024;
  mockTxTotal += txRate / 1024;

  const batteryPct = stressMode ? 42.0 : 81.5;
  const batteryTemp = stressMode ? 44.5 : 29.8;
  const wattage = stressMode ? 38.5 : 12.2;

  return {
    timestamp: now,
    host: {
      hostname: 'MacBook-Pro-M4-Max.local',
      platform: 'macOS 15.1 (24B83) arm64',
      chip: 'Apple M4 Max (16-core)',
      uptime_seconds: mockUptime,
    },
    battery: {
      installed: true,
      percentage: Number(batteryPct.toFixed(1)),
      is_charging: !stressMode,
      fully_charged: false,
      external_connected: true,
      cycle_count: 54,
      voltage_v: 12.45,
      amperage_ma: stressMode ? -2400 : 1850,
      wattage_w: Number(wattage.toFixed(1)),
      temperature_c: Number(batteryTemp.toFixed(1)),
      health_percent: 99.0,
      design_capacity_mah: 6065,
      full_charge_capacity_mah: 6010,
      remaining_capacity_mah: Math.round((6010 * batteryPct) / 100),
      time_remaining_min: stressMode ? 95 : 320,
    },
    cpu: {
      brand: 'Apple M4 Max',
      total_cores: 16,
      p_cores: 12,
      e_cores: 4,
      user_percent: Number(userPct.toFixed(1)),
      sys_percent: Number(sysPct.toFixed(1)),
      idle_percent: Number(idlePct.toFixed(1)),
      total_used_percent: Number(cpuLoad.toFixed(1)),
      load_avg: stressMode ? [8.45, 6.82, 4.15] : [1.42, 1.15, 0.95],
      per_core_usage: Array.from({ length: 16 }, (_, i) => {
        const isPcore = i < 12;
        const base = stressMode ? (isPcore ? 90 : 75) : isPcore ? 22 : 12;
        return Number(jitter(base, 10).toFixed(1));
      }),
    },
    gpu: {
      model: 'Apple M4 Max Metal 3 GPU',
      core_count: 40,
      utilization_percent: Number(gpuLoad.toFixed(1)),
      memory_in_use_bytes: Math.round((stressMode ? 18.5 : 4.2) * 1024 * 1024 * 1024),
      memory_allocated_bytes: Math.round((stressMode ? 24.0 : 8.0) * 1024 * 1024 * 1024),
    },
    memory: {
      total_gb: totalMemGb,
      used_gb: Number(usedMemGb.toFixed(2)),
      free_gb: Number(freeMemGb.toFixed(2)),
      active_gb: Number((usedMemGb * 0.42).toFixed(2)),
      inactive_gb: Number((usedMemGb * 0.28).toFixed(2)),
      wired_gb: Number((usedMemGb * 0.2).toFixed(2)),
      compressed_gb: Number((usedMemGb * 0.1).toFixed(2)),
      purgeable_gb: 0.85,
      used_percent: Number(memUsedPct.toFixed(1)),
      page_size_bytes: 16384,
    },
    disk: {
      mount: '/',
      total_gb: 994.66,
      used_gb: 412.35,
      free_gb: 582.31,
      used_percent: 41.5,
    },
    network: {
      primary_interface: 'en0 (Wi-Fi 6E)',
      rx_bytes_sec: rxRate * 1024,
      tx_bytes_sec: txRate * 1024,
      rx_kb_sec: Number(rxRate.toFixed(1)),
      tx_kb_sec: Number(txRate.toFixed(1)),
      rx_packets_sec: Math.round(rxRate * 1.8),
      tx_packets_sec: Math.round(txRate * 1.2),
      total_rx_mb: Number(mockRxTotal.toFixed(2)),
      total_tx_mb: Number(mockTxTotal.toFixed(2)),
    },
    cache_cleaner: {
      cache_size_bytes: stressMode ? 5890000000 : 2150000000,
      log_size_bytes: stressMode ? 320000000 : 120000000,
      total_cleanable_bytes: stressMode ? 6210000000 : 2270000000,
      threshold_bytes: 5368709120, // 5 GB
      status: stressMode ? 'threshold_exceeded' : 'idle',
      last_cleaned_at: '2026-08-25T12:00:00Z',
      last_cleaned_bytes: 3420000000,
    },
    alerts: stressMode
      ? [
          {
            id: 'alert-stress-1',
            timestamp: now - 30,
            type: 'thermal',
            title: 'SoC Thermal Throttle Warning',
            message: 'Core temperature reached 84°C under heavy workload.',
          },
          {
            id: 'alert-stress-2',
            timestamp: now - 15,
            type: 'cache',
            title: 'Cache Threshold Exceeded',
            message: 'Cache files occupy 5.78 GB (exceeds 5.0 GB limit). Automated clean pending.',
          },
        ]
      : [],
  };
}
