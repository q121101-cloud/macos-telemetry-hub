import type React from 'react';
import type { ConnectionStatus, StreamMode } from '../../types/telemetry';

interface StatusPillProps {
  status: ConnectionStatus;
  mode: StreamMode;
  onRetry?: () => void;
  onModeChange?: (mode: StreamMode) => void;
}

export const StatusPill: React.FC<StatusPillProps> = ({ status, mode, onRetry, onModeChange }) => {
  const getStatusDetails = () => {
    switch (status) {
      case 'connected':
        return {
          label: 'DAEMON TRỰC TIẾP',
          color: '#00ff9d',
          bg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
          pulse: true,
        };
      case 'connecting':
        return {
          label: 'ĐANG KẾT NỐI...',
          color: '#ffaa00',
          bg: 'bg-amber-500/10 border-amber-500/30 text-amber-400',
          pulse: true,
        };
      case 'reconnecting':
        return {
          label: 'ĐANG KẾT NỐI LẠI...',
          color: '#ff5500',
          bg: 'bg-orange-500/10 border-orange-500/30 text-orange-400',
          pulse: true,
        };
      case 'demo':
        return {
          label:
            mode === 'demo_stress'
              ? 'MÔ PHỎNG TẢI CAO'
              : mode === 'supabase'
                ? 'ĐỒNG BỘ SUPABASE'
                : 'MÔ PHỎNG TIÊU CHUẨN',
          color: '#00f0ff',
          bg: 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300',
          pulse: false,
        };
      default:
        return {
          label: 'NGOẠI TUYẾN',
          color: '#ff2255',
          bg: 'bg-rose-500/10 border-rose-500/30 text-rose-400',
          pulse: false,
        };
    }
  };

  const details = getStatusDetails();

  return (
    <div className="flex items-center space-x-2">
      <div
        className={`flex items-center space-x-2 px-2.5 py-1 rounded-full border text-[10px] font-mono font-medium select-none ${details.bg}`}
      >
        <span
          className={`w-2 h-2 rounded-full ${details.pulse ? 'animate-ping' : ''}`}
          style={{ backgroundColor: details.color }}
        />
        <span className="tracking-wider">{details.label}</span>
      </div>

      {status === 'offline' && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-2 py-1 rounded-full border border-white/10 hover:border-white/20 bg-white/5 text-[9px] font-mono text-zinc-400 hover:text-white transition-colors"
        >
          THỬ LẠI
        </button>
      )}

      {onModeChange && (
        <select
          value={mode}
          onChange={(e) => onModeChange(e.target.value as StreamMode)}
          aria-label="Nguồn luồng Telemetry"
          className="bg-black/60 border border-white/10 hover:border-cyan-500/40 text-[10px] font-mono text-zinc-300 rounded-lg px-2 py-1 outline-none focus:border-cyan-500 transition-colors cursor-pointer"
        >
          <option value="live">Daemon Cục Bộ (:7788)</option>
          <option value="demo_nominal">Mô Phỏng: Tải Tiêu Chuẩn</option>
          <option value="demo_stress">Mô Phỏng: Tải Cực Hạn (Stress)</option>
          <option value="supabase">Đồng Bộ Cloud Supabase</option>
        </select>
      )}
    </div>
  );
};
