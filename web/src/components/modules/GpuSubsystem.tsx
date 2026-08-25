import { Sparkles, Zap } from 'lucide-react';
import React from 'react';
import type { GpuTelemetry } from '../../types/telemetry';
import { computeLoadColor } from '../../utils/colorDynamics';
import { formatBytes } from '../../utils/formatters';
import { HolographicGauge } from '../hud/HolographicGauge';
import { MetricBadge } from '../hud/MetricBadge';
import { SparklineChart } from '../hud/SparklineChart';
import { DoubleBezelCard } from '../layout/DoubleBezelCard';

interface GpuSubsystemProps {
  gpu: GpuTelemetry;
  history: number[];
}

export const GpuSubsystem: React.FC<GpuSubsystemProps> = React.memo(({ gpu, history }) => {
  const load = gpu.utilization_percent;
  const dynamics = computeLoadColor(load);

  return (
    <DoubleBezelCard
      tag="BỘ TĂNG TỐC ĐỒ HỌA (GPU)"
      accentColor={dynamics.hex}
      statusIndicator={dynamics.loadCategory}
      className="col-span-12 lg:col-span-4"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <Zap className="w-4 h-4 text-cyan-400" />
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
            {gpu.model || 'Apple Silicon GPU'}
          </h3>
        </div>
        <span className="text-[10px] font-mono text-zinc-400">
          {gpu.core_count > 0 ? `${gpu.core_count} Lõi Đồ Họa Metal` : 'Bộ nhớ Hợp nhất Metal'}
        </span>
      </div>

      {/* Main Circular Gauge */}
      <div className="my-2 flex justify-center">
        <HolographicGauge
          value={load}
          title="MỨC TẢI GPU"
          unit="%"
          size={170}
          subtext={`VRAM ${formatBytes(gpu.memory_in_use_bytes)}`}
        />
      </div>

      {/* VRAM Memory Breakdown */}
      <div className="grid grid-cols-2 gap-2 my-3">
        <MetricBadge
          label="VRAM Đang Dùng"
          value={formatBytes(gpu.memory_in_use_bytes)}
          color="#00f0ff"
          icon={<Sparkles className="w-3 h-3" />}
        />
        <MetricBadge
          label="Đã Cấp Phát"
          value={formatBytes(gpu.memory_allocated_bytes)}
          color="#00ff9d"
          icon={<Zap className="w-3 h-3" />}
        />
      </div>

      {/* Metal API Status */}
      <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/[0.02] border border-white/5 text-[10px] font-mono text-zinc-400 mb-3">
        <span>ĐƯỜNG ỐNG ĐỒ HỌA:</span>
        <span className="font-semibold text-cyan-400 flex items-center space-x-1">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
          <span>Ray Tracing Phần Cứng Metal 3</span>
        </span>
      </div>

      {/* 60-Second Sparkline History */}
      <div className="mt-auto">
        <SparklineChart data={history} label="Lịch sử GPU 60s" unit="%" min={0} max={100} />
      </div>
    </DoubleBezelCard>
  );
});
