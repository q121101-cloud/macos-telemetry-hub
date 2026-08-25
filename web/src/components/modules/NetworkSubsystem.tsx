import { ArrowDownCircle, ArrowUpCircle, Network } from 'lucide-react';
import React from 'react';
import type { NetworkTelemetry } from '../../types/telemetry';
import { formatThroughput } from '../../utils/formatters';
import { MetricBadge } from '../hud/MetricBadge';
import { SparklineChart } from '../hud/SparklineChart';
import { DoubleBezelCard } from '../layout/DoubleBezelCard';

interface NetworkSubsystemProps {
  network: NetworkTelemetry;
  rxHistory: number[];
  txHistory: number[];
}

export const NetworkSubsystem: React.FC<NetworkSubsystemProps> = React.memo(
  ({ network, rxHistory, txHistory }) => {
    const rxFormatted = formatThroughput(network.rx_bytes_sec || network.rx_kb_sec * 1024);
    const txFormatted = formatThroughput(network.tx_bytes_sec || network.tx_kb_sec * 1024);

    // Compute max for sparkline normalization
    const maxRx = Math.max(100, ...rxHistory);
    const maxTx = Math.max(50, ...txHistory);

    return (
      <DoubleBezelCard
        tag="NETWORK TELEMETRY"
        accentColor="#00f0ff"
        statusIndicator="nominal"
        className="col-span-12 lg:col-span-6"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2">
            <Network className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
              Link Interface ({network.primary_interface || 'en0'})
            </h3>
          </div>
          <span className="text-[10px] font-mono text-zinc-400">
            In: {network.total_rx_mb.toFixed(1)} MB | Out: {network.total_tx_mb.toFixed(1)} MB
          </span>
        </div>

        {/* Real-Time Speed Badges */}
        <div className="grid grid-cols-2 gap-2 my-2">
          <MetricBadge
            label="Download Throughput (RX)"
            value={rxFormatted.value}
            unit={rxFormatted.unit}
            color="#00f0ff"
            icon={<ArrowDownCircle className="w-3.5 h-3.5 text-cyan-400" />}
            subtext={`${network.rx_packets_sec.toFixed(0)} pkts/s`}
          />
          <MetricBadge
            label="Upload Throughput (TX)"
            value={txFormatted.value}
            unit={txFormatted.unit}
            color="#00ff9d"
            icon={<ArrowUpCircle className="w-3.5 h-3.5 text-emerald-400" />}
            subtext={`${network.tx_packets_sec.toFixed(0)} pkts/s`}
          />
        </div>

        {/* Dual Real-Time Sparklines */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 my-2">
          <SparklineChart
            data={rxHistory}
            label="60s Inbound (RX)"
            unit=" KB/s"
            min={0}
            max={maxRx}
            customColorHex="#00f0ff"
            valueFormatter={(v) => `${v.toFixed(1)} KB/s`}
          />
          <SparklineChart
            data={txHistory}
            label="60s Outbound (TX)"
            unit=" KB/s"
            min={0}
            max={maxTx}
            customColorHex="#00ff9d"
            valueFormatter={(v) => `${v.toFixed(1)} KB/s`}
          />
        </div>

        {/* Network Interface Link Layer Summary */}
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/[0.02] border border-white/5 text-[10px] font-mono text-zinc-400 mt-2">
          <span>LINK PROTOCOL:</span>
          <span className="font-semibold text-white">
            IEEE 802.11ax Wi-Fi 6E / IPv4+IPv6 Link-Local
          </span>
        </div>
      </DoubleBezelCard>
    );
  },
);
