export interface ColorDynamics {
  hex: string;
  rgb: string;
  glow: string;
  borderGlow: string;
  loadCategory: 'nominal' | 'moderate' | 'critical';
  tailColor: string;
}

/**
 * Computes reactive neon glow color dynamics across system load thresholds:
 * - Low load (< 30%): Neon Cyan / Teal (#00f0ff)
 * - Moderate load (30% - 70%): Neon Emerald to Golden Amber (#00ff9d -> #ffaa00)
 * - High load (> 70%): Crimson Orange to Laser Red (#ff5500 -> #ff2255)
 */
export function computeLoadColor(loadPct: number): ColorDynamics {
  const load = Math.max(0, Math.min(100, Number.isFinite(loadPct) ? loadPct : 0));

  if (load < 30) {
    // Neon Cyan / Teal
    return {
      hex: '#00f0ff',
      rgb: '0, 240, 255',
      glow: '0 0 20px rgba(0, 240, 255, 0.65)',
      borderGlow: 'rgba(0, 240, 255, 0.4)',
      loadCategory: 'nominal',
      tailColor: 'cyan',
    };
  }

  if (load <= 70) {
    // Smooth transition from Neon Emerald (#00ff9d) to Golden Amber (#ffaa00)
    const factor = (load - 30) / 40; // 0.0 to 1.0
    // Emerald: (0, 255, 157), Amber: (255, 170, 0)
    const r = Math.round(0 + factor * 255);
    const g = Math.round(255 - factor * 85);
    const b = Math.round(157 - factor * 157);
    const hex = `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;

    return {
      hex,
      rgb: `${r}, ${g}, ${b}`,
      glow: `0 0 20px rgba(${r}, ${g}, ${b}, 0.65)`,
      borderGlow: `rgba(${r}, ${g}, ${b}, 0.4)`,
      loadCategory: 'moderate',
      tailColor: factor < 0.5 ? 'emerald' : 'amber',
    };
  }

  // High load: Smooth transition from Golden Amber (#ffaa00) / Crimson Orange (#ff5500) to Laser Red (#ff2255)
  const factor = (load - 70) / 30; // 0.0 to 1.0
  // Orange: (255, 85, 0), Red: (255, 34, 85)
  const r = 255;
  const g = Math.round(85 - factor * 51);
  const b = Math.round(0 + factor * 85);
  const hex = `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;

  return {
    hex,
    rgb: `${r}, ${g}, ${b}`,
    glow: `0 0 25px rgba(${r}, ${g}, ${b}, 0.85)`,
    borderGlow: `rgba(${r}, ${g}, ${b}, 0.6)`,
    loadCategory: 'critical',
    tailColor: 'red',
  };
}

export function hexToRgba(hex: string, alpha = 1): string {
  const cleanHex = hex.replace('#', '');
  if (cleanHex.length === 3) {
    const r = Number.parseInt(cleanHex[0] + cleanHex[0], 16);
    const g = Number.parseInt(cleanHex[1] + cleanHex[1], 16);
    const b = Number.parseInt(cleanHex[2] + cleanHex[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (cleanHex.length === 6) {
    const r = Number.parseInt(cleanHex.substring(0, 2), 16);
    const g = Number.parseInt(cleanHex.substring(2, 4), 16);
    const b = Number.parseInt(cleanHex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(0, 240, 255, ${alpha})`;
}
