import type React from 'react';

interface MetricBadgeProps {
  label: string;
  value: string | number;
  unit?: string;
  subtext?: string;
  color?: string;
  icon?: React.ReactNode;
}

export const MetricBadge: React.FC<MetricBadgeProps> = ({
  label,
  value,
  unit,
  subtext,
  color,
  icon,
}) => {
  return (
    <div className="flex items-center space-x-2.5 p-2 rounded-xl bg-white/[0.03] border border-white/5 hover:border-white/10 transition-colors">
      {icon && (
        <div
          className="p-1.5 rounded-lg bg-black/40 border border-white/5 flex items-center justify-center text-zinc-400"
          style={{ color: color || undefined }}
        >
          {icon}
        </div>
      )}
      <div className="flex flex-col min-w-0">
        <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-400 truncate">
          {label}
        </span>
        <div className="flex items-baseline space-x-1">
          <span className="text-xs font-mono font-bold text-white truncate">{value}</span>
          {unit && <span className="text-[10px] font-mono text-zinc-400 font-medium">{unit}</span>}
        </div>
        {subtext && <span className="text-[8px] font-mono text-zinc-400 truncate">{subtext}</span>}
      </div>
    </div>
  );
};
