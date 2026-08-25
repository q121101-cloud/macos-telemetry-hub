import { Battery, BatteryCharging, Plug } from 'lucide-react';
import React from 'react';
import type { BatteryTelemetry } from '../../types/telemetry';
import {
  formatAmperage,
  formatTimeRemaining,
  formatVoltage,
  formatWattage,
} from '../../utils/formatters';
import { HolographicGauge } from '../hud/HolographicGauge';
import { MetricBadge } from '../hud/MetricBadge';
import { SparklineChart } from '../hud/SparklineChart';
import { DoubleBezelCard } from '../layout/DoubleBezelCard';

interface BatterySubsystemProps {
  battery: BatteryTelemetry;
  history: number[];
}

export const BatterySubsystem: React.FC<BatterySubsystemProps> = React.memo(
  ({ battery, history }) => {
    const isInstalled = battery.installed;

    if (!isInstalled) {
      // Desktop AC Power Fallback (e.g. Mac mini, Mac Studio, Mac Pro)
      return (
        <DoubleBezelCard
          tag="POWER SUBSYSTEM"
          accentColor="#00f0ff"
          statusIndicator="nominal"
          className="col-span-12 lg:col-span-4"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2">
              <Plug className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
                Desktop AC Mains Power
              </h3>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-[9px] font-mono text-cyan-300">
              MAINS CONNECTED
            </span>
          </div>

          <div className="my-6 flex flex-col items-center justify-center p-6 rounded-2xl bg-white/[0.02] border border-white/5 text-center">
            <div className="p-4 rounded-full bg-cyan-500/10 border border-cyan-500/30 mb-3 animate-pulse">
              <Plug className="w-8 h-8 text-cyan-400" />
            </div>
            <span className="text-sm font-mono font-bold text-white uppercase tracking-wider">
              Continuous AC Power Supply
            </span>
            <p className="text-xs font-sans text-zinc-400 mt-1 max-w-xs">
              Host operates on direct continuous grid power. Battery telemetry inactive on desktop
              hardware.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 my-2">
            <MetricBadge label="Source" value="AC Adapter" color="#00f0ff" />
            <MetricBadge label="Power Supply" value="Nominal 100%" color="#00ff9d" />
          </div>
        </DoubleBezelCard>
      );
    }

    const charge = battery.percentage;
    const isCharging = battery.is_charging;
    const isConnected = battery.external_connected;

    // Custom color based on charge %
    const getBatteryColor = () => {
      if (charge <= 20) return '#ff2255';
      if (charge <= 50) return '#ffaa00';
      return '#00f0ff';
    };

    const batColor = getBatteryColor();

    return (
      <DoubleBezelCard
        tag="BATTERY & POWER"
        accentColor={batColor}
        statusIndicator={charge <= 20 ? 'critical' : charge <= 50 ? 'moderate' : 'nominal'}
        className="col-span-12 lg:col-span-4"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2">
            {isCharging ? (
              <BatteryCharging className="w-4 h-4 text-cyan-400 animate-pulse" />
            ) : (
              <Battery className="w-4 h-4 text-cyan-400" />
            )}
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
              Smart Battery Module
            </h3>
          </div>
          <div className="flex items-center space-x-1.5">
            {isConnected && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[9px] font-mono text-emerald-400 font-medium">
                {isCharging ? 'CHARGING' : 'AC CONNECTED'}
              </span>
            )}
          </div>
        </div>

        {/* Main Circular Charge Gauge */}
        <div className="my-2 flex justify-center">
          <HolographicGauge
            value={charge}
            title="CHARGE LEVEL"
            unit="%"
            size={170}
            customColorHex={batColor}
            subtext={
              isCharging
                ? 'AC FAST CHARGING'
                : `${formatTimeRemaining(battery.time_remaining_min)} REMAINING`
            }
          />
        </div>

        {/* Grid of Battery Health & Telemetry Metrics */}
        <div className="grid grid-cols-3 gap-2 my-2">
          <MetricBadge
            label="Health"
            value={`${battery.health_percent.toFixed(0)}%`}
            color={battery.health_percent >= 80 ? '#00ff9d' : '#ffaa00'}
          />
          <MetricBadge label="Cycles" value={battery.cycle_count} color="#00f0ff" />
          <MetricBadge label="Wattage" value={formatWattage(battery.wattage_w)} color="#ffaa00" />
        </div>

        <div className="grid grid-cols-2 gap-2 mb-3">
          <MetricBadge label="Voltage" value={formatVoltage(battery.voltage_v)} color="#00f0ff" />
          <MetricBadge
            label="Current"
            value={formatAmperage(battery.amperage_ma)}
            color="#a855f7"
          />
        </div>

        {/* Capacity Breakdown */}
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/[0.02] border border-white/5 text-[10px] font-mono text-zinc-400 mb-3">
          <span>CAPACITY:</span>
          <span className="font-semibold text-white">
            {battery.remaining_capacity_mah} / {battery.full_charge_capacity_mah} mAh (Design{' '}
            {battery.design_capacity_mah} mAh)
          </span>
        </div>

        {/* 60-Second Sparkline History */}
        <div className="mt-auto">
          <SparklineChart
            data={history}
            label="60s Charge History"
            unit="%"
            min={0}
            max={100}
            customColorHex={batColor}
          />
        </div>
      </DoubleBezelCard>
    );
  },
);
