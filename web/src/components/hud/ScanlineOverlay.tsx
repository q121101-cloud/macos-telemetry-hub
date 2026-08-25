import type React from 'react';
import { useReducedMotion } from '../../hooks/useReducedMotion';

interface ScanlineOverlayProps {
  enabled?: boolean;
}

export const ScanlineOverlay: React.FC<ScanlineOverlayProps> = ({ enabled = true }) => {
  const reducedMotion = useReducedMotion();

  if (!enabled || reducedMotion) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 pointer-events-none z-50 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Horizontal CRT Scanlines */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%)] bg-[length:100%_4px] opacity-35" />

      {/* Moving Holographic Sweep Light */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-cyan-500/[0.03] to-transparent h-48 w-full animate-scanline pointer-events-none" />

      {/* Subtle Radial Holographic Vignette */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_60%,rgba(5,5,8,0.7)_100%)] pointer-events-none" />
    </div>
  );
};
