import { Database, FolderCheck, Trash2 } from 'lucide-react';
import React from 'react';
import type { CacheCleanerTelemetry, DiskTelemetry } from '../../types/telemetry';
import { computeLoadColor } from '../../utils/colorDynamics';
import { formatBytes } from '../../utils/formatters';
import { HolographicGauge } from '../hud/HolographicGauge';
import { MetricBadge } from '../hud/MetricBadge';
import { DoubleBezelCard } from '../layout/DoubleBezelCard';

interface StorageSubsystemProps {
  disk: DiskTelemetry;
  cleaner: CacheCleanerTelemetry;
}

export const StorageSubsystem: React.FC<StorageSubsystemProps> = React.memo(({ disk, cleaner }) => {
  const diskLoad = disk.used_percent;
  const dynamics = computeLoadColor(diskLoad);

  const cleanableBytes =
    cleaner.total_cleanable_bytes || cleaner.cache_size_bytes + cleaner.log_size_bytes;
  const thresholdBytes = cleaner.threshold_bytes || 5368709120; // 5 GB
  const thresholdPct = Math.min(100, (cleanableBytes / thresholdBytes) * 100);
  const isThresholdExceeded = cleanableBytes >= thresholdBytes;

  return (
    <DoubleBezelCard
      tag="LƯU TRỮ & DỌN RÁC BỘ NHỚ ĐỆM"
      accentColor={isThresholdExceeded ? '#ff5500' : dynamics.hex}
      statusIndicator={isThresholdExceeded ? 'moderate' : dynamics.loadCategory}
      className="col-span-12 lg:col-span-6"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <Database className="w-4 h-4 text-cyan-400" />
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
            Ổ Đĩa Khởi Động APFS ({disk.mount})
          </h3>
        </div>
        <span className="text-[10px] font-mono text-zinc-400">
          Tổng {disk.total_gb.toFixed(1)} GB
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-2">
        {/* Disk Gauge */}
        <div className="flex flex-col items-center justify-center p-2 rounded-xl bg-white/[0.02] border border-white/5">
          <HolographicGauge
            value={diskLoad}
            title="DUNG LƯỢNG ĐÃ DÙNG"
            unit="%"
            size={160}
            subtext={`${disk.used_gb.toFixed(1)} GB / ${disk.total_gb.toFixed(1)} GB`}
          />
          <div className="grid grid-cols-2 gap-2 w-full mt-2">
            <MetricBadge
              label="Đã Dùng"
              value={`${disk.used_gb.toFixed(1)}`}
              unit="GB"
              color="#00f0ff"
            />
            <MetricBadge
              label="Còn Trống"
              value={`${disk.free_gb.toFixed(1)}`}
              unit="GB"
              color="#00ff9d"
            />
          </div>
        </div>

        {/* Automated Cache Cleaner Sub-Panel */}
        <div className="flex flex-col justify-between p-3.5 rounded-xl bg-black/50 border border-white/5">
          <div className="flex items-center justify-between pb-2 border-b border-white/5">
            <div className="flex items-center space-x-2">
              <Trash2
                className={`w-3.5 h-3.5 ${isThresholdExceeded ? 'text-amber-400 animate-bounce' : 'text-zinc-400'}`}
              />
              <span className="text-xs font-mono font-bold text-white tracking-wide">
                Tự Động Dọn Dẹp Cache
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-semibold uppercase tracking-wider border ${
                isThresholdExceeded
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              }`}
            >
              {isThresholdExceeded ? 'VƯỢT NGƯỠNG RÁC' : 'TIÊU CHUẨN / GIÁM SÁT'}
            </span>
          </div>

          <div className="my-3 space-y-2">
            <div className="flex justify-between items-center text-[10px] font-mono text-zinc-300">
              <span>Mục tiêu Cache + Nhật ký</span>
              <span className="font-bold text-white">{formatBytes(cleanableBytes)}</span>
            </div>
            <div className="w-full h-2.5 bg-zinc-900 rounded-full overflow-hidden p-0.5 border border-white/5">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isThresholdExceeded ? 'bg-amber-400 animate-pulse' : 'bg-cyan-400'
                }`}
                style={{ width: `${thresholdPct}%` }}
              />
            </div>
            <div className="flex justify-between items-center text-[8px] font-mono text-zinc-400">
              <span>0 GB</span>
              <span className="text-zinc-400">Quy tắc: Xóa tệp &gt; 7 ngày khi rác &gt; 5.0 GB</span>
              <span>5.0 GB</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-white/5 text-[9px] font-mono text-zinc-400">
            <div className="flex items-center space-x-1 truncate">
              <FolderCheck className="w-3 h-3 text-cyan-400" />
              <span>~/Library/Caches:</span>
              <span className="text-white font-semibold">
                {formatBytes(cleaner.cache_size_bytes)}
              </span>
            </div>
            <div className="flex items-center space-x-1 truncate">
              <FolderCheck className="w-3 h-3 text-cyan-400" />
              <span>~/Library/Logs:</span>
              <span className="text-white font-semibold">
                {formatBytes(cleaner.log_size_bytes)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </DoubleBezelCard>
  );
});
