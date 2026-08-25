import type React from 'react';
import { useId } from 'react';
import { computeLoadColor } from '../../utils/colorDynamics';

interface HolographicGaugeProps {
  value: number; // 0 - 100
  title: string;
  unit?: string;
  size?: number;
  subtext?: string;
  customColorHex?: string;
  inverseThresholds?: boolean; // e.g. for battery where low is critical
}

export const HolographicGauge: React.FC<HolographicGaugeProps> = ({
  value,
  title,
  unit = '%',
  size = 180,
  subtext,
  customColorHex,
  inverseThresholds = false,
}) => {
  const filterId = useId().replace(/:/g, '');
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));

  // Compute color (if inverse, e.g. battery: 100% is nominal teal, 15% is red)
  const effectiveLoad = inverseThresholds ? 100 - clamped : clamped;
  const dynamics = computeLoadColor(effectiveLoad);
  const activeColor = customColorHex || dynamics.hex;

  const cx = 100;
  const cy = 100;
  const r = 70;
  const totalAngle = 240;
  const startAngle = 150; // In degrees (from 150° to 390°)

  // Total Circumference of 240° arc
  const arcLength = 2 * Math.PI * r * (totalAngle / 360);
  const strokeDashoffset = arcLength * (1 - clamped / 100);

  // Generate 28 radial tick marks around circumference
  const tickCount = 28;
  const ticks = Array.from({ length: tickCount }).map((_, i) => {
    const angleDeg = startAngle + (i / (tickCount - 1)) * totalAngle;
    const angleRad = (angleDeg * Math.PI) / 180;
    const isMajor = i % 4 === 0;
    const innerR = isMajor ? r - 13 : r - 8;
    const outerR = r - 3;
    const tickActive = (i / (tickCount - 1)) * 100 <= clamped;

    return {
      x1: cx + innerR * Math.cos(angleRad),
      y1: cy + innerR * Math.sin(angleRad),
      x2: cx + outerR * Math.cos(angleRad),
      y2: cy + outerR * Math.sin(angleRad),
      active: tickActive,
      isMajor,
    };
  });

  const startRad = (startAngle * Math.PI) / 180;
  const endRad = ((startAngle + totalAngle) * Math.PI) / 180;

  const startX = cx + r * Math.cos(startRad);
  const startY = cy + r * Math.sin(startRad);
  const endX = cx + r * Math.cos(endRad);
  const endY = cy + r * Math.sin(endRad);

  const arcPath = `M ${startX} ${startY} A ${r} ${r} 0 1 1 ${endX} ${endY}`;

  return (
    <div
      className="flex flex-col items-center justify-center relative select-none"
      role="meter"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`${title}: ${clamped.toFixed(1)}${unit}`}
    >
      <svg
        viewBox="0 0 200 200"
        width={size}
        height={size}
        className="overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <filter id={`gauge-glow-${filterId}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Outer subtle guide track */}
        <path
          d={arcPath}
          fill="none"
          stroke="rgba(255, 255, 255, 0.05)"
          strokeWidth="10"
          strokeLinecap="round"
        />

        {/* Inner track */}
        <path
          d={arcPath}
          fill="none"
          stroke="rgba(255, 255, 255, 0.12)"
          strokeWidth="4"
          strokeLinecap="round"
        />

        {/* Radial Ticks */}
        {ticks.map((tick, i) => (
          <line
            key={`tick-${
              // biome-ignore lint/suspicious/noArrayIndexKey: Fixed SVG tick geometry
              i
            }`}
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
            stroke={tick.active ? activeColor : 'rgba(255, 255, 255, 0.14)'}
            strokeWidth={tick.active ? (tick.isMajor ? 2 : 1.5) : 1}
            className="transition-colors duration-300"
          />
        ))}

        {/* Dynamic Glowing Active Progress Arc */}
        <path
          d={arcPath}
          fill="none"
          stroke={activeColor}
          strokeWidth="6"
          strokeDasharray={arcLength}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          filter={`url(#gauge-glow-${filterId})`}
          className="transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
        />
      </svg>

      {/* Center Readout HUD */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none mt-2">
        <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-400 font-medium">
          {title}
        </span>
        <div className="flex items-baseline space-x-0.5">
          <span className="text-3xl font-mono font-bold tracking-tight text-white">
            {clamped.toFixed(0)}
          </span>
          <span className="text-xs font-mono font-semibold" style={{ color: activeColor }}>
            {unit}
          </span>
        </div>
        {subtext && (
          <span className="text-[9px] font-mono text-zinc-400 mt-1 px-2 py-0.5 rounded-full bg-white/5 border border-white/10">
            {subtext}
          </span>
        )}
      </div>
    </div>
  );
};
