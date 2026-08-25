import type React from 'react';
import type { TelemetryAlert } from '../../types/telemetry';

interface NotificationToastProps {
  alerts: TelemetryAlert[];
  onDismiss?: (id: string) => void;
}

export const NotificationToast: React.FC<NotificationToastProps> = ({ alerts, onDismiss }) => {
  if (alerts.length === 0) return null;

  return (
    <aside
      aria-label="System Alerts"
      className="fixed bottom-5 right-5 z-40 flex flex-col space-y-2 max-w-sm w-full pointer-events-none"
    >
      {alerts.map((alert) => (
        <div
          key={alert.id}
          className="pointer-events-auto p-3.5 rounded-xl bg-[#09090d]/95 border border-rose-500/40 shadow-[0_8px_24px_rgba(255,34,85,0.25)] backdrop-blur-xl flex items-start space-x-3 transition-all animate-bounce"
        >
          <span className="w-2.5 h-2.5 mt-1 rounded-full bg-rose-500 animate-ping flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-mono font-bold text-white tracking-wide">
                {alert.title}
              </h4>
              {onDismiss && (
                <button
                  type="button"
                  onClick={() => onDismiss(alert.id)}
                  aria-label="Dismiss alert"
                  className="text-zinc-500 hover:text-white text-xs font-mono px-1"
                >
                  ✕
                </button>
              )}
            </div>
            <p className="text-[11px] font-sans text-zinc-300 mt-0.5 leading-snug">
              {alert.message}
            </p>
          </div>
        </div>
      ))}
    </aside>
  );
};
