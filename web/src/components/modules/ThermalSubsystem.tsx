import { Flame, Wind } from 'lucide-react';
import React from 'react';
import type { BatteryTelemetry, CpuTelemetry } from '../../types/telemetry';
import { formatTemperature } from '../../utils/formatters';
import { MetricBadge } from '../hud/MetricBadge';
import { DoubleBezelCard } from '../layout/DoubleBezelCard';

interface ThermalSubsystemProps {
  battery: BatteryTelemetry;
  cpu: CpuTelemetry;
}

export const ThermalSubsystem: React.FC<ThermalSubsystemProps> = React.memo(({ battery, cpu }) => {
  const batTemp = battery.temperature_c || 29.5;
  const estimatedCpuTemp = Math.max(32, Math.min(95, 36 + (cpu.total_used_percent / 100) * 48));
  const estimatedGpuTemp = Math.max(30, estimatedCpuTemp - 3);
  const estimatedSocTemp = Math.max(33, (estimatedCpuTemp + estimatedGpuTemp) / 2);

  const getThermalStatus = (temp: number) => {
    if (temp > 82)
      return { text: 'NGHẼN NHIỆT NẶNG', color: '#ff2255', level: 'critical' as const };
    if (temp > 68)
      return { text: 'NHIỆT ĐỘ NÂNG CAO', color: '#ffaa00', level: 'moderate' as const };
    return { text: 'MÁT MẺ TIÊU CHUẨN', color: '#00ff9d', level: 'nominal' as const };
  };

  const status = getThermalStatus(estimatedCpuTemp);

  return (
    <DoubleBezelCard
      tag="CẢM BIẾN NHIỆT ĐỘ"
      accentColor={status.color}
      statusIndicator={status.level}
      className="col-span-12 lg:col-span-4"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <Flame className="w-4 h-4 text-cyan-400" />
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
            Nhiệt Độ Apple Silicon
          </h3>
        </div>
        <span
          className="px-2 py-0.5 rounded-full text-[9px] font-mono font-semibold uppercase tracking-wider border"
          style={{
            color: status.color,
            borderColor: `${status.color}40`,
            backgroundColor: `${status.color}15`,
          }}
        >
          {status.text}
        </span>
      </div>

      {/* Temperature Sensor Grid */}
      <div className="grid grid-cols-2 gap-2 my-2">
        <MetricBadge
          label="Đế Chip SoC"
          value={formatTemperature(estimatedSocTemp)}
          color={estimatedSocTemp > 70 ? '#ffaa00' : '#00f0ff'}
        />
        <MetricBadge
          label="Cụm Lõi CPU"
          value={formatTemperature(estimatedCpuTemp)}
          color={estimatedCpuTemp > 75 ? '#ff2255' : estimatedCpuTemp > 60 ? '#ffaa00' : '#00ff9d'}
        />
        <MetricBadge
          label="Cụm Đồ Họa GPU"
          value={formatTemperature(estimatedGpuTemp)}
          color={estimatedGpuTemp > 70 ? '#ffaa00' : '#00f0ff'}
        />
        <MetricBadge
          label="Cell Pin"
          value={formatTemperature(batTemp)}
          color={batTemp > 40 ? '#ffaa00' : '#00ff9d'}
        />
      </div>

      {/* Acoustic & Cooling Architecture Status */}
      <div className="my-3 p-3 rounded-xl bg-black/40 border border-white/5 flex items-center justify-between">
        <div className="flex items-center space-x-2.5">
          <Wind className="w-4 h-4 text-cyan-400 animate-pulse-slow" />
          <div className="flex flex-col">
            <span className="text-[10px] font-mono text-zinc-300 font-medium">
              Cấu hình tản nhiệt
            </span>
            <span className="text-[9px] font-mono text-zinc-400">
              {estimatedCpuTemp > 75 ? 'Quạt tăng tốc độ cao' : 'Chế độ yên lặng tối đa'}
            </span>
          </div>
        </div>
        <span className="text-xs font-mono font-bold text-white">
          {estimatedCpuTemp > 75 ? '3800 RPM' : '0 RPM (Yên tĩnh)'}
        </span>
      </div>

      {/* Thermal Pressure Spectrum Bar */}
      <div className="mt-auto pt-2">
        <div className="flex justify-between items-center text-[9px] font-mono text-zinc-400 mb-1">
          <span>PHỔ ÁP LỰC NHIỆT</span>
          <span className="font-semibold text-white">
            {estimatedCpuTemp.toFixed(1)}°C / Tối đa 100°C
          </span>
        </div>
        <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden p-0.5 border border-white/5">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${Math.min(100, (estimatedCpuTemp / 100) * 100)}%`,
              backgroundColor: status.color,
            }}
          />
        </div>
      </div>
    </DoubleBezelCard>
  );
});
