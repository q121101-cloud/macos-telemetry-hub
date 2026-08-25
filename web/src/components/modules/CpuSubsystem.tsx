import { Cpu } from 'lucide-react';
import React from 'react';
import type { CpuTelemetry } from '../../types/telemetry';
import { computeLoadColor } from '../../utils/colorDynamics';
import { HolographicGauge } from '../hud/HolographicGauge';
import { MetricBadge } from '../hud/MetricBadge';
import { SparklineChart } from '../hud/SparklineChart';
import { DoubleBezelCard } from '../layout/DoubleBezelCard';

interface CpuSubsystemProps {
  cpu: CpuTelemetry;
  history: number[];
}

export const CpuSubsystem: React.FC<CpuSubsystemProps> = React.memo(({ cpu, history }) => {
  const load = cpu.total_used_percent;
  const dynamics = computeLoadColor(load);

  return (
    <DoubleBezelCard
      tag="CPU SUBSYSTEM"
      accentColor={dynamics.hex}
      statusIndicator={dynamics.loadCategory}
      className="col-span-12 lg:col-span-4"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <Cpu className="w-4 h-4 text-cyan-400" />
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
            {cpu.brand || 'Apple Silicon CPU'}
          </h3>
        </div>
        <span className="text-[10px] font-mono text-zinc-400">
          {cpu.p_cores}P + {cpu.e_cores}E Cores ({cpu.total_cores} Total)
        </span>
      </div>

      {/* Main Circular Gauge */}
      <div className="my-2 flex justify-center">
        <HolographicGauge
          value={load}
          title="CPU LOAD"
          unit="%"
          size={170}
          subtext={`USER ${cpu.user_percent.toFixed(1)}% | SYS ${cpu.sys_percent.toFixed(1)}%`}
        />
      </div>

      {/* Per-Core Miniature Topology Bars (if available) */}
      {cpu.per_core_usage && cpu.per_core_usage.length > 0 && (
        <div className="my-3 p-2.5 rounded-xl bg-black/40 border border-white/5">
          <div className="flex justify-between items-center mb-1.5 text-[9px] font-mono text-zinc-400">
            <span>CORE TOPOLOGY</span>
            <span>{cpu.per_core_usage.length} ACTIVE THREADS</span>
          </div>
          <div className="grid grid-cols-8 gap-1.5">
            {cpu.per_core_usage.map((coreLoad, idx) => {
              const isP = idx < (cpu.p_cores || 8);
              const coreColor = computeLoadColor(coreLoad);
              return (
                <div
                  key={`core-${
                    // biome-ignore lint/suspicious/noArrayIndexKey: Fixed core index
                    idx
                  }`}
                  className="flex flex-col items-center"
                  title={`Core ${idx + 1} (${isP ? 'P-Core' : 'E-Core'}): ${coreLoad}%`}
                >
                  <div className="w-full h-8 bg-zinc-900 rounded-sm overflow-hidden flex flex-col justify-end p-0.5 border border-white/5">
                    <div
                      className="w-full rounded-sm transition-all duration-300"
                      style={{
                        height: `${Math.max(4, Math.min(100, coreLoad))}%`,
                        backgroundColor: coreColor.hex,
                      }}
                    />
                  </div>
                  <span className="text-[7px] font-mono text-zinc-400 mt-0.5">
                    {isP ? `P${idx + 1}` : `E${idx + 1 - cpu.p_cores}`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Key Metric Badges */}
      <div className="grid grid-cols-3 gap-2 my-2">
        <MetricBadge label="User" value={`${cpu.user_percent.toFixed(1)}%`} color="#00f0ff" />
        <MetricBadge label="System" value={`${cpu.sys_percent.toFixed(1)}%`} color="#ffaa00" />
        <MetricBadge label="Idle" value={`${cpu.idle_percent.toFixed(1)}%`} color="#00ff9d" />
      </div>

      {/* Load Averages */}
      <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-white/[0.02] border border-white/5 text-[10px] font-mono text-zinc-400 mb-3">
        <span>LOAD AVG (1/5/15m):</span>
        <span className="font-semibold text-white">
          {cpu.load_avg[0].toFixed(2)} / {cpu.load_avg[1].toFixed(2)} / {cpu.load_avg[2].toFixed(2)}
        </span>
      </div>

      {/* 60-Second Sparkline History */}
      <div className="mt-auto">
        <SparklineChart data={history} label="60s CPU History" unit="%" min={0} max={100} />
      </div>
    </DoubleBezelCard>
  );
});
