# Project: macOS Hardware & Battery Telemetry Hub

## Architecture
The macOS Hardware & Battery Telemetry Hub comprises two primary subsystems connected via a real-time Server-Sent Events (SSE) stream and optional cloud synchronization:
1. **macOS Native Telemetry Daemon (`daemon/`)**:
   - Pure Python 3 standard library daemon (zero external dependencies).
   - Six telemetry collectors:
     - `battery`: `ioreg -r -n AppleSmartBattery -a` via `plistlib` (Apple Silicon & Intel support).
     - `cpu`: `sysctl` for brand/P-core/E-core detection + `top -l 1` CPU load sampling.
     - `gpu`: `ioreg -r -c IOAccelerator -a` Apple Silicon Metal GPU core count, utilization %, and memory.
     - `memory`: `vm_stat` + `sysctl hw.memsize` with dynamic `os.sysconf('SC_PAGE_SIZE')` page size.
     - `disk`: `os.statvfs('/')` for total, used, free GB, and usage %.
     - `network`: `netstat -ibn` link-layer parsing for delta throughput (KB/s, packets/s).
   - Desktop Notification Subsystem (`osascript`) with a token-bucket debounce state machine enforcing a 15-minute (900s) cooldown per alert type (Battery >= 80% charging, Battery <= 20% discharging).
   - Automated Cache Cleaner for `~/Library/Caches` and `~/Library/Logs` (triggers when size > 5 GB, purges files with atime > 7 days, skips symlinks and safely catches locked files).
   - LaunchAgent Plist: `com.user.telemetryd.plist` for `launchd` service management.
   - Local SSE HTTP Server: `http.server.ThreadingHTTPServer` on `localhost:7788` broadcasting `/api/telemetry` (SSE) and `/api/status` with CORS.
   - Supabase Bridge: Zero-dependency cloud snapshot sync via standard `urllib.request`.

2. **Bespoke Web Dashboard (`web/`)**:
   - React + Vite + TypeScript + Tailwind CSS + Lucide icons.
   - Visual Identity: "Apple Silicon Holographic HUD":
     - Background: Pure pitch-black OLED (`#050508`).
     - Dynamic Color Dynamics: Reactive neon glow shifting dynamically across load thresholds:
       - Low load (< 30%): Neon Cyan/Teal (`#00f0ff`).
       - Moderate load (30% - 70%): Neon Emerald to Golden Amber (`#00ff9d` -> `#ffaa00`).
       - High load (> 70%): Crimson Orange to Laser Red (`#ff5500` -> `#ff2255`).
     - Double-bezel concentric cards (glass outer shell with hairline border + brushed-metal inner core).
     - Resolution-independent SVG circular arc Holographic Gauges (240° arc, 28 radial ticks, neon glow filter).
     - Real-time SVG Sparklines (60-point ring buffer with gradient fills and pulsing tip beacons).
     - Responsive across Mobile (375px), Laptop (1024px), Desktop (1440px+).
     - Client Hook: `useTelemetryStream` with auto-reconnect, fallback simulation/demo mode, and Supabase sync.

3. **E2E Testing & Quality Track (`tests/`)**:
   - `tests/test_e2e.sh`: Hermetic test runner using PATH mock interception for `ioreg`, `sysctl`, `top`, `vm_stat`, `netstat`, `osascript`, and sparse-file cache directories.
   - QA Gates: Python `ruff check --fix` / `ruff format` exit 0; Frontend `npx @biomejs/biome check --write` exit 0.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Battery & Thermal Telemetry Collector | Parse `ioreg -r -n AppleSmartBattery -a` via `plistlib` across Apple Silicon and Intel, compute charge %, health %, design vs current capacity, cycle count, voltage, amperage, wattage, temp | M1 | Survey |
| 2 | CPU Topology & Usage Collector | Extract brand string, P-cores, E-cores via `sysctl`, sample user/sys/idle % via `top -l 1` | M1 | Survey |
| 3 | GPU Activity & Memory Collector | Parse `ioreg -r -c IOAccelerator -a` for Apple Silicon GPU model, core count, utilization %, allocated & in-use memory | M1 | Survey |
| 4 | Memory & Mach Pages Collector | Parse `vm_stat` and `sysctl hw.memsize` with dynamic page size (`SC_PAGE_SIZE`, 16KB/4KB) for total, used, free, active, inactive, wired, compressed GB | M1 | Survey |
| 5 | Filesystem Storage Collector | Measure total, used, free, and usage % on root volume via `os.statvfs('/')` | M1 | Survey |
| 6 | Network Delta Throughput Tracker | Parse `netstat -ibn` link-layer rows to compute monotonic delta upload/download KB/s and packets/s per interface | M1 | Survey |
| 7 | Native macOS Notification Subsystem | Send notifications via `osascript` when battery >= 80% charging or <= 20% discharging | M1 | Survey |
| 8 | Token-Bucket Cooldown Debouncer | Enforce 15-minute (900s) cooldown per alert type to prevent notification spam | M1 | Survey |
| 9 | Automated Cache Cleaner | Scan `~/Library/Caches` and `~/Library/Logs`. If total size > 5 GB, delete files with atime > 7 days safely (catch PermissionError/OSError, skip symlinks) | M1 | Survey |
| 10 | LaunchAgent Plist Configuration | `com.user.telemetryd.plist` supporting KeepAlive, RunAtLoad, logging to Library/Logs | M1 | Survey |
| 11 | Local SSE & REST HTTP Bridge Server | Python stdlib `ThreadingHTTPServer` on `localhost:7788` exposing `/api/telemetry` (SSE) and `/api/status` with CORS | M2 | Survey |
| 12 | Supabase Remote Snapshot Sync | Zero-dependency sync via Python `urllib.request` against Supabase PostgREST & `supabase/schema.sql` | M2 | Survey |
| 13 | Holographic HUD Visual Design System | Pitch-black OLED (`#050508`), dynamic reactive neon glow (teal < 30%, amber 30-70%, red > 70%), double-bezel concentric cards | M3 | Survey |
| 14 | Dynamic SVG Holographic Gauges | 240° circular arc gauge with 28 radial ticks, glowing filters, and percentage readouts | M3 | Survey |
| 15 | Real-time SVG Sparklines | 60-point circular ring buffer sparklines with gradient fills and pulsing tip beacons | M3 | Survey |
| 16 | Responsive HUD Dashboard Layout | Responsive grids across 375px (mobile), 1024px (tablet/laptop), and 1440px+ (desktop) | M3 | Survey |
| 17 | Resilient Real-Time Client Hook | React `useTelemetryStream` with auto-reconnect, fallback simulation/demo mode, and Supabase sync | M3 | Survey |
| 18 | Vercel Deployment & Git Setup | `vercel.json` SPA rewrites, clean `.gitignore`, initial git commit with exact specified message | M4 | Survey |
| 19 | Code Formatting & Linting Automation | `ruff check --fix` & `ruff format` (Python), `npx @biomejs/biome check --write` (Frontend) with exit code 0 | M4 | Survey |
| 20 | Hermetic E2E Test Runner & Mocks | `tests/test_e2e.sh` with PATH interceptors for `ioreg`, `sysctl`, `top`, `vm_stat`, `netstat`, `osascript`, and sparse mock cache filesystem | M5 | Survey |
| 21 | Adversarial Hardening & Final Gate | 100% E2E test pass across all tiers, verification of debounce, threshold, and clean code gate | M5 | Survey |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Native Telemetry Daemon & Subsystems | Python 3 daemon collectors (battery, cpu, gpu, memory, disk, network), debouncer, cleaner, LaunchAgent | None | PLANNED |
| M2 | Local Telemetry Bridge & Supabase Sync | Local SSE/REST HTTP server on :7788, client queue management, Supabase sync | M1 | PLANNED |
| M3 | Holographic HUD Web Dashboard | React + Vite + Tailwind + TypeScript dashboard, gauges, sparklines, reactive glow, responsive layout | M2 (interface contract) | PLANNED |
| M4 | Packaging, Linting & Vercel Readiness | vercel.json, pyproject.toml (ruff), biome.json (biome), .gitignore, git init & commit | M1, M2, M3 | PLANNED |
| M5 | E2E Test Suite Pass & Adversarial Verification | tests/test_e2e.sh passing 100% (assertions a, b, c, d), Tier 1-5 tests, Forensic Audit | M1, M2, M3, M4 | PLANNED |

## Interface Contracts
### Daemon JSON Event Payload (`/api/telemetry` & `/api/status`)
```json
{
  "timestamp": 1787667164.642,
  "host": {
    "hostname": "MacBook-Pro.local",
    "platform": "macOS-15.0-arm64",
    "chip": "Apple M4",
    "uptime_seconds": 142050.2
  },
  "battery": {
    "installed": true,
    "percentage": 80.0,
    "is_charging": false,
    "fully_charged": false,
    "external_connected": true,
    "cycle_count": 48,
    "voltage_v": 12.6,
    "amperage_ma": 0,
    "wattage_w": 0.0,
    "temperature_c": 29.5,
    "health_percent": 100.0,
    "design_capacity_mah": 4629,
    "full_charge_capacity_mah": 4690,
    "remaining_capacity_mah": 3725,
    "time_remaining_min": 745
  },
  "cpu": {
    "brand": "Apple M4",
    "total_cores": 10,
    "p_cores": 4,
    "e_cores": 6,
    "user_percent": 10.4,
    "sys_percent": 16.4,
    "idle_percent": 73.2,
    "total_used_percent": 26.8,
    "load_avg": [1.85, 1.42, 1.10]
  },
  "gpu": {
    "model": "Apple M4",
    "core_count": 8,
    "utilization_percent": 20.0,
    "memory_in_use_bytes": 927531008,
    "memory_allocated_bytes": 5543034880
  },
  "memory": {
    "total_gb": 16.0,
    "used_gb": 15.91,
    "free_gb": 0.09,
    "active_gb": 3.01,
    "inactive_gb": 2.99,
    "wired_gb": 2.52,
    "compressed_gb": 6.79,
    "purgeable_gb": 0.0,
    "used_percent": 99.4,
    "page_size_bytes": 16384
  },
  "disk": {
    "mount": "/",
    "total_gb": 228.27,
    "used_gb": 134.62,
    "free_gb": 93.66,
    "used_percent": 59.0
  },
  "network": {
    "primary_interface": "en0",
    "rx_bytes_sec": 251803.1,
    "tx_bytes_sec": 9029.5,
    "rx_kb_sec": 245.9,
    "tx_kb_sec": 8.8,
    "rx_packets_sec": 189.0,
    "tx_packets_sec": 115.8,
    "total_rx_mb": 2633.04,
    "total_tx_mb": 481.19
  },
  "cache_cleaner": {
    "cache_size_bytes": 1205862400,
    "log_size_bytes": 85942272,
    "total_cleanable_bytes": 1291804672,
    "threshold_bytes": 5368709120,
    "status": "idle",
    "last_cleaned_at": null,
    "last_cleaned_bytes": 0
  },
  "alerts": []
}
```

## Code Layout
```
macos_telemetry_hub/
├── daemon/
│   ├── __init__.py
│   ├── main.py                  # Daemon CLI entry point
│   ├── config.py                # Configuration constants
│   ├── debouncer.py             # Token-bucket notification cooldown
│   ├── cleaner.py               # Cache & log cleaner
│   ├── bridge/
│   │   ├── __init__.py
│   │   ├── server.py            # ThreadingHTTPServer with SSE (/api/telemetry, /api/status)
│   │   └── supabase_sync.py     # Zero-dependency Supabase syncer via urllib
│   └── collectors/
│       ├── __init__.py
│       ├── battery.py           # ioreg AppleSmartBattery parser
│       ├── cpu.py               # sysctl + top CPU parser
│       ├── gpu.py               # ioreg IOAccelerator GPU parser
│       ├── memory.py            # vm_stat + hw.memsize parser
│       ├── disk.py              # os.statvfs parser
│       └── network.py           # netstat -ibn parser
├── launchd/
│   └── com.user.telemetryd.plist
├── web/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   ├── biome.json
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── index.css
│   │   ├── types/telemetry.ts
│   │   ├── hooks/
│   │   │   ├── useTelemetryStream.ts
│   │   │   ├── useSoundEffects.ts
│   │   │   └── useReducedMotion.ts
│   │   ├── utils/
│   │   │   ├── colorDynamics.ts
│   │   │   ├── ringBuffer.ts
│   │   │   ├── formatters.ts
│   │   │   └── mockGenerator.ts
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   │   ├── Header.tsx
│   │   │   │   ├── BentoGrid.tsx
│   │   │   │   └── DoubleBezelCard.tsx
│   │   │   ├── hud/
│   │   │   │   ├── HolographicGauge.tsx
│   │   │   │   ├── SparklineChart.tsx
│   │   │   │   ├── ScanlineOverlay.tsx
│   │   │   │   └── MetricBadge.tsx
│   │   │   ├── modules/
│   │   │   │   ├── CpuSubsystem.tsx
│   │   │   │   ├── GpuSubsystem.tsx
│   │   │   │   ├── MemorySubsystem.tsx
│   │   │   │   ├── BatterySubsystem.tsx
│   │   │   │   ├── ThermalSubsystem.tsx
│   │   │   │   ├── StorageSubsystem.tsx
│   │   │   │   └── NetworkSubsystem.tsx
│   │   │   └── ui/
│   │   │       ├── StatusPill.tsx
│   │   │       └── NotificationToast.tsx
├── supabase/
│   └── schema.sql               # Supabase table, RLS, and realtime publication
├── tests/
│   ├── fixtures/
│   │   ├── battery_normal.plist
│   │   ├── battery_low_19.plist
│   │   ├── battery_high_85.plist
│   │   ├── battery_desktop.plist
│   │   └── gpu_apple_arm.plist
│   ├── mocks/
│   │   └── bin/
│   └── test_e2e.sh
├── vercel.json
├── pyproject.toml
├── .gitignore
└── README.md
```
