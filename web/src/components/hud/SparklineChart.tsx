import type React from 'react';
import { useId } from 'react';
import { computeLoadColor } from '../../utils/colorDynamics';

interface SparklineChartProps {
  data: number[]; // Rolling array (up to 60 points)
  height?: number;
  min?: number;
  max?: number;
  unit?: string;
  label?: string;
  customColorHex?: string;
  valueFormatter?: (val: number) => string;
}

export const SparklineChart: React.FC<SparklineChartProps> = ({
  data,
  height = 68,
  min = 0,
  max = 100,
  unit = '%',
  label,
  customColorHex,
  valueFormatter,
}) => {
  const gradientId = useId().replace(/:/g, '');
  const safeData = data.length > 0 ? data : [0];
  const current = safeData[safeData.length - 1] ?? 0;
  const dynamics = computeLoadColor(current);
  const activeColor = customColorHex || dynamics.hex;

  const width = 320;
  const padTop = 8;
  const padBottom = 8;
  const usableHeight = height - padTop - padBottom;

  // Compute points
  const points = safeData.map((v, i) => {
    const x = (i / Math.max(1, safeData.length - 1)) * width;
    const clampedV = Math.max(min, Math.min(max, v));
    const range = Math.max(0.001, max - min);
    const norm = (clampedV - min) / range;
    const y = height - padBottom - norm * usableHeight;
    return { x, y };
  });

  const pathLine = points.reduce(
    (acc, p, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
    '',
  );

  const pathFill = `${pathLine} L ${width} ${height} L 0 ${height} Z`;
  const lastPoint = points[points.length - 1] ?? { x: width, y: height / 2 };

  const formattedValue = valueFormatter ? valueFormatter(current) : `${current.toFixed(1)}${unit}`;

  return (
    <div className="w-full flex flex-col space-y-1.5 select-none">
      {label && (
        <div className="flex justify-between items-center text-[11px] font-mono px-0.5">
          <span className="text-zinc-400 uppercase tracking-wider font-medium">{label}</span>
          <span className="font-bold text-white tracking-tight">{formattedValue}</span>
        </div>
      )}
      <div className="relative w-full overflow-hidden rounded-xl bg-black/50 border border-white/5 p-1 backdrop-blur-sm">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`grad-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={activeColor} stopOpacity="0.38" />
              <stop offset="70%" stopColor={activeColor} stopOpacity="0.08" />
              <stop offset="100%" stopColor={activeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Baseline Grid Guides */}
          <line
            x1="0"
            y1={padTop + usableHeight * 0.25}
            x2={width}
            y2={padTop + usableHeight * 0.25}
            stroke="rgba(255, 255, 255, 0.05)"
            strokeDasharray="4 4"
          />
          <line
            x1="0"
            y1={padTop + usableHeight * 0.75}
            x2={width}
            y2={padTop + usableHeight * 0.75}
            stroke="rgba(255, 255, 255, 0.05)"
            strokeDasharray="4 4"
          />

          {/* Area Gradient Fill */}
          <path
            d={pathFill}
            fill={`url(#grad-${gradientId})`}
            className="transition-all duration-300 ease-out"
          />

          {/* Polyline Stroke */}
          <path
            d={pathLine}
            fill="none"
            stroke={activeColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="transition-all duration-300 ease-out"
          />

          {/* Pulsing Tip Beacon */}
          <circle
            cx={lastPoint.x}
            cy={lastPoint.y}
            r="4"
            fill={activeColor}
            className="animate-ping opacity-75"
          />
          <circle
            cx={lastPoint.x}
            cy={lastPoint.y}
            r="2.5"
            fill="#ffffff"
            stroke={activeColor}
            strokeWidth="1"
          />
        </svg>
      </div>
    </div>
  );
};
