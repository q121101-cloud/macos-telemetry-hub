import { Activity, Clock, Laptop, Monitor, Volume2, VolumeX } from 'lucide-react';
import type React from 'react';
import type { ConnectionStatus, HostTelemetry, StreamMode } from '../../types/telemetry';
import { formatUptime } from '../../utils/formatters';
import { StatusPill } from '../ui/StatusPill';

interface HeaderProps {
  host: HostTelemetry;
  status: ConnectionStatus;
  mode: StreamMode;
  onModeChange: (mode: StreamMode) => void;
  onRetry: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  scanlinesEnabled: boolean;
  onToggleScanlines: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  host,
  status,
  mode,
  onModeChange,
  onRetry,
  soundEnabled,
  onToggleSound,
  scanlinesEnabled,
  onToggleScanlines,
}) => {
  return (
    <header className="relative z-20 mb-6 p-4 sm:p-5 rounded-2xl bg-[#09090d]/80 border border-white/10 backdrop-blur-2xl shadow-[0_8px_32px_0_rgba(0,0,0,0.6)]">
      {/* Top Banner Row */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        {/* Branding & Host Identity */}
        <div className="flex items-center space-x-3.5">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-cyan-500/20 to-emerald-500/10 border border-cyan-500/30 shadow-[0_0_15px_rgba(0,240,255,0.2)]">
            <Activity className="w-5 h-5 text-cyan-400 animate-pulse-slow" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-base sm:text-lg font-mono font-bold tracking-tight text-white">
                macOS Hardware & Battery Telemetry Hub
              </h1>
              <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[9px] font-mono font-semibold bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
                HOLOGRAPHIC HUD
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] font-mono text-zinc-400">
              <span className="flex items-center space-x-1 text-zinc-300">
                <Laptop className="w-3.5 h-3.5 text-zinc-400" />
                <span className="font-semibold text-white">{host.hostname || 'macOS Host'}</span>
              </span>
              <span className="text-zinc-400">•</span>
              <span className="text-cyan-300 font-medium">{host.chip || 'Apple Silicon'}</span>
              <span className="text-zinc-400">•</span>
              <span>{host.platform || 'macOS 15.x'}</span>
            </div>
          </div>
        </div>

        {/* Right Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto justify-between lg:justify-end pt-2 lg:pt-0 border-t lg:border-t-0 border-white/5">
          {/* Uptime Badge */}
          <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/5 text-[10px] font-mono text-zinc-300">
            <Clock className="w-3 h-3 text-zinc-400" />
            <span className="text-zinc-400">UP:</span>
            <span className="font-bold text-white">{formatUptime(host.uptime_seconds)}</span>
          </div>

          {/* Audio HUD Toggle */}
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute HUD Audio Effects' : 'Enable HUD Audio Effects'}
            className={`p-1.5 rounded-lg border text-xs font-mono transition-colors flex items-center space-x-1 ${
              soundEnabled
                ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-300'
                : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
            }`}
            title={soundEnabled ? 'HUD Audio On' : 'HUD Audio Muted'}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Scanline CRT FX Toggle */}
          <button
            type="button"
            onClick={onToggleScanlines}
            aria-label={
              scanlinesEnabled
                ? 'Disable CRT Holographic Scanlines'
                : 'Enable CRT Holographic Scanlines'
            }
            className={`p-1.5 rounded-lg border text-xs font-mono transition-colors flex items-center space-x-1 ${
              scanlinesEnabled
                ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-300'
                : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
            }`}
            title="Toggle Scanlines Overlay"
          >
            <Monitor className="w-3.5 h-3.5" />
          </button>

          {/* Connection Status Pill & Mode Selector */}
          <StatusPill status={status} mode={mode} onRetry={onRetry} onModeChange={onModeChange} />
        </div>
      </div>
    </header>
  );
};
