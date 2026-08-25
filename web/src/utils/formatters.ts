export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes === 0) return '0 B';
  const k = 1024;
  const dm = Math.max(0, decimals);
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.floor(Math.log(Math.abs(bytes)) / Math.log(k));
  const safeI = Math.min(i, sizes.length - 1);
  return `${(bytes / k ** safeI).toFixed(dm)} ${sizes[safeI]}`;
}

export function formatThroughput(bytesPerSec: number): { value: string; unit: string } {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec < 1024) {
    return { value: (bytesPerSec || 0).toFixed(0), unit: 'B/s' };
  }
  if (bytesPerSec < 1024 * 1024) {
    return { value: (bytesPerSec / 1024).toFixed(1), unit: 'KB/s' };
  }
  if (bytesPerSec < 1024 * 1024 * 1024) {
    return { value: (bytesPerSec / (1024 * 1024)).toFixed(2), unit: 'MB/s' };
  }
  return { value: (bytesPerSec / (1024 * 1024 * 1024)).toFixed(2), unit: 'GB/s' };
}

export function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0m';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0 || d > 0) parts.push(`${h}h`);
  if (m > 0 || h > 0 || d > 0) parts.push(`${m}m`);
  if (d === 0 && h === 0) parts.push(`${s}s`);

  return parts.join(' ');
}

export function formatTimeRemaining(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return 'Calculating...';
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  if (h === 0) return `${m} min`;
  return `${h}h ${m}m`;
}

export function formatPercent(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '0.0%';
  return `${value.toFixed(decimals)}%`;
}

export function formatWattage(watts: number): string {
  if (!Number.isFinite(watts)) return '0.0 W';
  return `${Math.abs(watts).toFixed(1)} W`;
}

export function formatVoltage(volts: number): string {
  if (!Number.isFinite(volts)) return '0.0 V';
  return `${volts.toFixed(2)} V`;
}

export function formatAmperage(ma: number): string {
  if (!Number.isFinite(ma)) return '0 mA';
  return `${Math.round(ma)} mA`;
}

export function formatTemperature(celsius: number): string {
  if (!Number.isFinite(celsius)) return '-- °C';
  return `${celsius.toFixed(1)} °C`;
}
