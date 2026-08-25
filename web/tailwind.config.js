/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        hud: {
          bg: '#050508',
          card: '#09090d',
          surface: '#101016',
          border: 'rgba(255, 255, 255, 0.08)',
          cyan: '#00f0ff',
          emerald: '#00ff9d',
          amber: '#ffaa00',
          orange: '#ff5500',
          red: '#ff2255',
        },
      },
      fontFamily: {
        mono: [
          '"SF Mono"',
          'ui-monospace',
          'Menlo',
          'Monaco',
          'Consolas',
          '"JetBrains Mono"',
          'monospace',
        ],
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"SF Pro Text"',
          'Inter',
          'system-ui',
          'sans-serif',
        ],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'glow-sweep': 'glowSweep 4s ease-in-out infinite',
        scanline: 'scanline 8s linear infinite',
      },
      keyframes: {
        glowSweep: {
          '0%, 100%': { opacity: '0.4' },
          '50%': { opacity: '0.85' },
        },
        scanline: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(1000%)' },
        },
      },
    },
  },
  plugins: [],
};
