import { HardDrive } from 'lucide-react';
import React from 'react';
import type { MemoryTelemetry } from '../../types/telemetry';
import { computeLoadColor } from '../../utils/colorDynamics';
import { HolographicGauge } from '../hud/HolographicGauge';
import { MetricBadge } from '../hud/MetricBadge';
import { SparklineChart } from '../hud/SparklineChart';
import { DoubleBezelCard } from '../layout/DoubleBezelCard';

interface MemorySubsystemProps {
  memory: MemoryTelemetry;
  history: number[];
}

export const MemorySubsystem: React.FC<MemorySubsystemProps> = React.memo(({ memory, history }) => {
  const load = memory.used_percent;
  const dynamics = computeLoadColor(load);

  // Determine memory pressure label
  const getPressureLabel = () => {
    if (load > 85) return { text: 'ÁP LỰC CAO', color: '#ff2255' };
    if (load > 70) return { text: 'NÂNG CAO', color: '#ffaa00' };
    return { text: 'TIÊU CHUẨN', color: '#00ff9d' };
  };

  const pressure = getPressureLabel();

  return (
    <DoubleBezelCard
      tag="BỘ NHỚ HỢP NHẤT (RAM)"
      accentColor={dynamics.hex}
      statusIndicator={dynamics.loadCategory}
      className="col-span-12 lg:col-span-4"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <HardDrive className="w-4 h-4 text-cyan-400" />
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
            Kiến Trúc RAM Hợp Nhất
          </h3>
        </div>
        <span className="text-[10px] font-mono text-zinc-400">
          Tổng {memory.total_gb.toFixed(1)} GB
        </span>
      </div>

      {/* Main Circular Gauge */}
      <div className="my-2 flex justify-center">
        <HolographicGauge
          value={load}
          title="RAM ĐANG DÙNG"
          unit="%"
          size={170}
          subtext={`${memory.used_gb.toFixed(1)} GB / ${memory.total_gb.toFixed(1)} GB`}
        />
      </div>

      {/* Mach Virtual Memory Breakdown */}
      <div className="grid grid-cols-4 gap-1.5 my-3">
        <MetricBadge
          label="Khả dụng"
          value={`${memory.active_gb.toFixed(1)}`}
          unit="GB"
          color="#00f0ff"
        />
        <MetricBadge
          label="Hệ thống"
          value={`${memory.wired_gb.toFixed(1)}`}
          unit="GB"
          color="#ffaa00"
        />
        <MetricBadge
          label="Nén"
          value={`${memory.compressed_gb.toFixed(1)}`}
          unit="GB"
          color="#a855f7"
        />
        <MetricBadge
          label="Trống"
          value={`${memory.free_gb.toFixed(1)}`}
          unit="GB"
          color="#00ff9d"
        />
      </div>

      {/* Pressure & Mach Page Size Status */}
      <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/[0.02] border border-white/5 text-[10px] font-mono mb-3">
        <div className="flex items-center space-x-1.5">
          <span className="text-zinc-400">ÁP LỰC:</span>
          <span className="font-bold flex items-center space-x-1" style={{ color: pressure.color }}>
            <span
              className="w-1.5 h-1.5 rounded-full animate-pulse"
              style={{ backgroundColor: pressure.color }}
            />
            <span>{pressure.text}</span>
          </span>
        </div>
        <span className="text-zinc-400">Trang: {(memory.page_size_bytes / 1024).toFixed(0)} KB</span>
      </div>

      {/* 60-Second Sparkline History */}
      <div className="mt-auto">
        <SparklineChart data={history} label="Lịch sử RAM 60s" unit="%" min={0} max={100} />
      </div>
    </DoubleBezelCard>
  );
});
