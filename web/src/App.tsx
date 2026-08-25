import type React from 'react';
import { useState } from 'react';
import { ScanlineOverlay } from './components/hud/ScanlineOverlay';
import { BentoGrid } from './components/layout/BentoGrid';
import { Header } from './components/layout/Header';
import { BatterySubsystem } from './components/modules/BatterySubsystem';
import { CpuSubsystem } from './components/modules/CpuSubsystem';
import { GpuSubsystem } from './components/modules/GpuSubsystem';
import { MemorySubsystem } from './components/modules/MemorySubsystem';
import { NetworkSubsystem } from './components/modules/NetworkSubsystem';
import { StorageSubsystem } from './components/modules/StorageSubsystem';
import { ThermalSubsystem } from './components/modules/ThermalSubsystem';
import { NotificationToast } from './components/ui/NotificationToast';
import { useSoundEffects } from './hooks/useSoundEffects';
import { useTelemetryStream } from './hooks/useTelemetryStream';
import { computeLoadColor } from './utils/colorDynamics';

export const App: React.FC = () => {
  const { mode, setMode, status, data, history, daemonOffline, retryConnection } = useTelemetryStream('live');
  const { soundEnabled, toggleSound, playChirp } = useSoundEffects();
  const [scanlinesEnabled, setScanlinesEnabled] = useState(true);
  const [dismissedAlerts, setDismissedAlerts] = useState<Set<string>>(new Set());

  // Compute composite load for global HUD ambiance
  const compositeLoad = Math.max(data.cpu.total_used_percent, data.gpu.utilization_percent);
  const globalDynamics = computeLoadColor(compositeLoad);

  const handleModeChange = (newMode: typeof mode) => {
    playChirp(1200, 0.05);
    setMode(newMode);
  };

  const handleDismissAlert = (id: string) => {
    playChirp(600, 0.03);
    setDismissedAlerts((prev) => new Set([...prev, id]));
  };

  const activeAlerts = (data.alerts || []).filter((a) => !dismissedAlerts.has(a.id));

  return (
    <div
      className="min-h-screen bg-[#050508] text-zinc-100 p-3 sm:p-6 lg:p-8 relative overflow-x-hidden font-sans transition-colors duration-700"
      style={
        {
          '--hud-accent': globalDynamics.hex,
          '--hud-accent-rgb': globalDynamics.rgb,
        } as React.CSSProperties
      }
    >
      {/* Dynamic Ambient Background Glow */}
      <div
        className="fixed top-0 left-1/2 -translate-x-1/2 w-[800px] h-[350px] rounded-full blur-[140px] opacity-15 pointer-events-none transition-all duration-700"
        style={{ backgroundColor: globalDynamics.hex }}
        aria-hidden="true"
      />

      {/* Futuristic Scanline Overlay */}
      <ScanlineOverlay enabled={scanlinesEnabled} />

      <div className="relative z-10 max-w-[1600px] mx-auto">
        {/* Header HUD Strip */}
        <Header
          host={data.host}
          status={status}
          mode={mode}
          onModeChange={handleModeChange}
          onRetry={retryConnection}
          soundEnabled={soundEnabled}
          onToggleSound={toggleSound}
          scanlinesEnabled={scanlinesEnabled}
          onToggleScanlines={() => setScanlinesEnabled((prev) => !prev)}
        />

        {/* 12-Column Responsive Bento HUD Grid */}
        <BentoGrid>
          {/* Top Deck: Core Compute Subsystems */}
          <CpuSubsystem cpu={data.cpu} history={history.cpu} />
          <GpuSubsystem gpu={data.gpu} history={history.gpu} />
          <MemorySubsystem memory={data.memory} history={history.memory} />

          {/* Mid Deck: Power & Environmental Sensors */}
          <BatterySubsystem battery={data.battery} history={history.battery} />
          <ThermalSubsystem battery={data.battery} cpu={data.cpu} />
          <div className="col-span-12 lg:col-span-4 flex flex-col justify-between p-4 rounded-2xl bg-[#09090d]/60 border border-white/5 backdrop-blur-xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/5">
              <span className="text-[10px] font-mono font-bold text-zinc-400 uppercase tracking-wider">
                MA TRẬN SỨC KHỎE HỆ THỐNG
              </span>
              <span className="text-[9px] font-mono text-cyan-400 font-semibold">
                TOÀN BỘ HỆ THỐNG HOẠT ĐỘNG TỐT
              </span>
            </div>
            <div className="space-y-2.5 my-3">
              <div className="flex justify-between items-center text-xs font-mono">
                <span className="text-zinc-400">Kiến trúc Nhân (Kernel):</span>
                <span className="text-white font-bold">Darwin 24.1 (ARM64)</span>
              </div>
              <div className="flex justify-between items-center text-xs font-mono">
                <span className="text-zinc-400">Phân vùng Bảo mật (Enclave):</span>
                <span className="text-emerald-400 font-bold">Phần Cứng Đang Bật</span>
              </div>
              <div className="flex justify-between items-center text-xs font-mono">
                <span className="text-zinc-400">Bộ Xử Lý Thần Kinh (NPU):</span>
                <span className="text-cyan-400 font-bold">16 Lõi Neural Engine</span>
              </div>
              <div className="flex justify-between items-center text-xs font-mono">
                <span className="text-zinc-400">Tỷ lệ Trúng Trang (Page Hit):</span>
                <span className="text-white font-bold">99.8%</span>
              </div>
            </div>
            <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[9px] font-mono text-zinc-400">
              <span>Cầu truyền Telemetry: Luồng SSE @ 1 Hz</span>
              <span>Độ trễ: &lt; 2ms</span>
            </div>
          </div>

          {/* Lower Deck: IO, Storage & Networking */}
          <StorageSubsystem disk={data.disk} cleaner={data.cache_cleaner} />
          <NetworkSubsystem
            network={data.network}
            rxHistory={history.networkRx}
            txHistory={history.networkTx}
          />
        </BentoGrid>

        {/* Floating Notification Alerts */}
        <NotificationToast alerts={activeAlerts} onDismiss={handleDismissAlert} />

        {/* Daemon Hint Toast — only shown on localhost when :7788 is offline */}
        {daemonOffline && mode === 'live' && (
          <aside
            aria-live="polite"
            className="fixed bottom-5 left-5 z-40 max-w-xs w-full pointer-events-none"
          >
            <div className="pointer-events-auto p-3.5 rounded-xl bg-[#09090d]/95 border border-cyan-500/30 shadow-[0_8px_32px_rgba(0,255,200,0.12)] backdrop-blur-xl flex items-start space-x-3">
              <span className="w-2.5 h-2.5 mt-1 rounded-full bg-cyan-400 animate-pulse flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <h4 className="text-xs font-mono font-bold text-cyan-300 tracking-wide mb-1">
                  DAEMON CỤC BỘ OFFLINE
                </h4>
                <p className="text-[11px] font-mono text-zinc-400 leading-snug">
                  Mở Terminal chạy:
                </p>
                <code className="block mt-1 text-[11px] font-mono text-emerald-400 bg-black/40 rounded px-2 py-1 break-all select-all">
                  python3 daemon/main.py
                </code>
                <p className="text-[10px] font-mono text-zinc-500 mt-1.5">
                  Đang mô phỏng • Tự kết nối lại sau mỗi 3s
                </p>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};

export default App;
