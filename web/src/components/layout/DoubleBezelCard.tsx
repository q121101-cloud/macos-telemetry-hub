import type React from 'react';

interface DoubleBezelCardProps {
  children: React.ReactNode;
  className?: string;
  tag?: string;
  accentColor?: string;
  statusIndicator?: 'nominal' | 'moderate' | 'critical' | 'neutral';
}

export const DoubleBezelCard: React.FC<DoubleBezelCardProps> = ({
  children,
  className = '',
  tag,
  accentColor,
  statusIndicator = 'neutral',
}) => {
  const getIndicatorColor = () => {
    switch (statusIndicator) {
      case 'nominal':
        return '#00f0ff';
      case 'moderate':
        return '#ffaa00';
      case 'critical':
        return '#ff2255';
      default:
        return 'rgba(255, 255, 255, 0.4)';
    }
  };

  return (
    <section
      className={`group relative rounded-2xl p-[1px] bg-gradient-to-b from-white/15 via-white/5 to-white/0 border border-white/10 backdrop-blur-xl shadow-[0_8px_32px_0_rgba(0,0,0,0.8)] transition-all duration-300 ${className}`}
      style={
        accentColor
          ? ({
              boxShadow: `0 0 24px -6px ${accentColor}25, 0 8px 32px 0 rgba(0,0,0,0.8)`,
              borderColor: `${accentColor}40`,
            } as React.CSSProperties)
          : undefined
      }
    >
      {/* Precision Corner Reticles */}
      <span className="absolute top-1.5 left-2 text-[9px] font-mono text-white/25 select-none pointer-events-none z-10">
        +
      </span>
      <span className="absolute top-1.5 right-2 text-[9px] font-mono text-white/25 select-none pointer-events-none z-10">
        +
      </span>
      <span className="absolute bottom-1.5 left-2 text-[9px] font-mono text-white/25 select-none pointer-events-none z-10">
        +
      </span>
      <span className="absolute bottom-1.5 right-2 text-[9px] font-mono text-white/25 select-none pointer-events-none z-10">
        +
      </span>

      {/* Inner Brushed-Metal Core */}
      <div className="relative h-full w-full rounded-[calc(1rem-1px)] bg-[#09090d]/95 p-5 border border-zinc-800/70 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)] flex flex-col justify-between overflow-hidden">
        {/* Subtle Ambient Background Mesh */}
        <div
          className="absolute -right-20 -top-20 w-48 h-48 rounded-full opacity-10 blur-3xl pointer-events-none transition-colors duration-500"
          style={{ backgroundColor: accentColor || '#00f0ff' }}
        />

        {tag && (
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/5">
            <div className="flex items-center space-x-2">
              <span
                className="w-1.5 h-1.5 rounded-full animate-pulse"
                style={{ backgroundColor: getIndicatorColor() }}
              />
              <span className="text-[10px] font-mono font-semibold tracking-wider text-zinc-400 uppercase">
                {tag}
              </span>
            </div>
            <span className="text-[8px] font-mono text-zinc-400 tracking-widest">[SYS.M4.01]</span>
          </div>
        )}

        <div className="relative z-10 flex-1 flex flex-col">{children}</div>
      </div>
    </section>
  );
};
