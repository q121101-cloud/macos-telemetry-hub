# macOS Hardware & Battery Telemetry Hub

[![Platform](https://img.shields.io/badge/platform-macOS%2013%2B%20(Apple%20Silicon%20%7C%20Intel)-black.svg)](#)
[![Python](https://img.shields.io/badge/python-3.11%2B%20(Zero%20Dependencies)-blue.svg)](#)
[![Frontend](https://img.shields.io/badge/frontend-React%2018%20%7C%20Vite%20%7C%20Tailwind%20%7C%20TypeScript-cyan.svg)](#)
[![Deployment](https://img.shields.io/badge/deployment-Vercel%20Ready-black.svg)](#)
[![Code Style](https://img.shields.io/badge/lint-Ruff%20%7C%20Biome-success.svg)](#)

A zero-dependency native Python 3 telemetry daemon and a bespoke **"Apple Silicon Holographic HUD"** web dashboard that visualizes real-time hardware telemetry, battery health, thermal dynamics, and system load with sub-second responsiveness.

---

## 🌟 Features Overview

### 1. Zero-Dependency Native macOS Daemon (`daemon/`)
- **Battery & Power Dynamics**: Queries `ioreg -r -n AppleSmartBattery -a` via `plistlib`. Supports both Apple Silicon (`BatteryData` nested dict) and Intel architectures. Computes charge %, health %, design vs current capacity, cycle count, real-time wattage, voltage, amperage, and battery temperature. Handles desktop Macs and VMs with clean AC mains power fallback.
- **CPU Topology & Core Profiling**: Queries `sysctl` for chip brand identification, total core counts, and Performance vs. Efficiency core breakdown (`hw.perflevel0` vs `hw.perflevel1`). Samples active CPU load (User / System / Idle percentages) via `top -l 1` and 1/5/15-minute load averages.
- **Apple Silicon Metal GPU Subsystem**: Queries `ioreg -r -c IOAccelerator -a` (and `AppleARMIODevice`) for GPU model, core count, active compute utilization %, in-use memory, and allocated Metal unified memory.
- **Unified RAM & Mach Virtual Memory Pages**: Queries `vm_stat` and `sysctl hw.memsize` with dynamic Mach page-size detection (`SC_PAGE_SIZE`, 16 KB on ARM / 4 KB on Intel) to calculate Total, Used, Free, Active, Inactive, Wired, Compressed, and Purgeable memory in gigabytes.
- **APFS Storage & Automated Cache Cleaner**: Measures root volume (`/`) capacity and utilization via `os.statvfs('/')`. Automatically monitors `~/Library/Caches` and `~/Library/Logs`; when aggregate cache size exceeds **5 GB**, purges stale files with access time > 7 days while safely catching locked files and skipping symlinks.
- **Network Throughput Engine**: Queries `netstat -ibn` link-layer interfaces (`<Link#...>`) to measure instantaneous Inbound/Outbound byte throughput (KB/s, MB/s) and packet rates with counter-rollover protection.
- **Token-Bucket Alert Debouncer**: Dispatches native macOS notifications via `osascript` when battery reaches $\ge 80\%$ while charging or $\le 20\%$ while discharging, enforcing a strict **15-minute (900s) cooldown** per alert type to prevent notification fatigue.
- **LaunchAgent Daemonization**: Includes `com.user.telemetryd.plist` for automated macOS login startup and `KeepAlive` crash recovery.

### 2. Local SSE Bridge & Cloud Synchronization (`daemon/bridge/`)
- **Zero-Latency Server-Sent Events (SSE)**: Built on Python's standard `http.server.ThreadingHTTPServer` on `localhost:7788`, exposing `/api/telemetry` (live stream), `/api/status` (JSON snapshot), and `/api/health` with full CORS support.
- **Zero-Dependency Supabase Cloud Sync**: Optionally syncs live hardware snapshots to Supabase PostgREST endpoints using native `urllib.request`, enabling remote viewing from phones, tablets, or remote browsers.

### 3. Apple Silicon Holographic HUD Web Dashboard (`web/`)
- **Cybernetic Visual Identity**: Pitch-black OLED background (`#050508`), brushed-metal concentric cards, and CRT holographic scanline overlays.
- **Dynamic Reactive Glow Dynamics**: Colors dynamically shift across subsystem stress levels:
  - **Low Load (<30%)**: Pure Neon Cyan (`#00f0ff`)
  - **Moderate Load (30%–70%)**: Neon Emerald to Golden Amber (`#00ff9d` $\rightarrow$ `#ffaa00`)
  - **High Load (>70%)**: Crimson Orange to Laser Red (`#ff5500` $\rightarrow$ `#ff2255`)
- **Resolution-Independent SVG Holographic Gauges**: 240° circular arc gauges with 28 radial ticks, neon glow SVG filters, and center numerical readouts.
- **Real-Time SVG Sparklines**: 60-point circular ring buffer sparkline charts with gradient area fills and pulsing tip beacons.
- **Synthetic Audio Alerts**: Built-in Web Audio API oscillator beeps and telemetry chimes (with master mute toggle).
- **Responsive Layout**: Designed for seamless viewing on Mobile (375px), Tablet/Laptop (1024px), and 4K Ultrawide Displays (1440px+).

---

## 🏛 Architecture

```
+---------------------------------------------------------------------------------------+
|                                  SYSTEM ARCHITECTURE                                  |
+---------------------------------------------------------------------------------------+
|                                                                                       |
|  [macOS Kernel & Subsystems]                                                          |
|   ioreg (AppleSmartBattery, IOAccelerator), sysctl, vm_stat, netstat, top, statvfs    |
|          |                                                                            |
|          v                                                                            |
|  +-------------------------------------------------------------------------------+    |
|  | Python 3 Telemetry Daemon (`telemetryd` - Zero 3rd-Party Dependencies)        |    |
|  |                                                                               |    |
|  |  [MetricsCollector] ---> [TokenBucketNotifier] ---> osascript (>=80% / <=20%) |    |
|  |         |                [CacheCleaner]        ---> ~/Library/Caches & Logs   |    |
|  |         v                                                                     |    |
|  |  [TelemetryBroadcaster] (Thread-Safe Event Broadcaster & Snapshot Ring)       |    |
|  |         |                                 |                                   |    |
|  |         v                                 v                                   |    |
|  |  [Local SSE HTTP Bridge]         [Supabase Syncer (Optional)]                 |    |
|  |  ThreadingHTTPServer:7788        urllib.request HTTPS POST/UPSERT             |    |
|  |  - GET /api/telemetry (SSE)      - https://<ref>.supabase.co/rest/v1          |    |
|  |  - GET /api/status (JSON)        - Configurable sync interval                 |    |
|  |  - GET /api/health (200 OK)      - No external SDKs needed                    |    |
|  +-------------------------------------------------------------------------------+    |
|             |                                                |                        |
|   SSE Stream|                                     PostgREST  |                        |
|   (Zero Lat)|                                     / Realtime |                        |
|             v                                                v                        |
|  +-------------------------------------------------------------------------------+    |
|  | Holographic HUD Dashboard (React + Vite + Tailwind + TypeScript, Vercel SPA)  |    |
|  | - Mode A (Local): EventSource('http://localhost:7788/api/telemetry')          |    |
|  | - Mode B (Remote/Vercel): Supabase Cloud Realtime / REST Snapshot Fallback    |    |
|  | - Mode C (Demo/Offline): Built-in simulated telemetry stream                  |    |
|  +-------------------------------------------------------------------------------+    |
|                                                                                       |
|  +-------------------------------------------------------------------------------+    |
|  | Hermetic E2E Test Suite (`tests/test_e2e.sh`)                                 |    |
|  | - PATH Interception: tests/mocks/bin (ioreg, sysctl, vm_stat, netstat, top)   |    |
|  | - Mock osascript invocation logger (validates <=20% / >=80% & 15m cooldown)   |    |
|  | - Mock Sparse Filesystem (validates 5GB threshold & atime > 7 days purge)     |    |
|  +-------------------------------------------------------------------------------+    |
+---------------------------------------------------------------------------------------+
```

---

## 🚀 Quick Start

### 1. Running the Telemetry Daemon

Ensure Python 3.11+ is available on your macOS system:

```bash
# Clone and enter the repository
cd macos_telemetry_hub

# Run the daemon in foreground mode
python3 -m daemon.main

# Or run with custom parameters
python3 -m daemon.main --host 127.0.0.1 --port 7788 --interval 1.0
```

#### Available Daemon CLI Arguments:
| Argument | Description | Default |
|---|---|---|
| `--host` | Network host interface to bind HTTP bridge | `127.0.0.1` |
| `--port` | Port for SSE/REST HTTP server | `7788` |
| `--interval` | Metric collection polling interval (seconds) | `1.0` |
| `--snapshot` | Output a single JSON snapshot to stdout and exit immediately | `False` |
| `--no-cleaner` | Disable background automated cache cleaner | `False` |
| `--no-notifications`| Disable native macOS battery notifications | `False` |
| `--supabase-url` | Supabase project URL for cloud sync | `None` (or env `SUPABASE_URL`) |
| `--supabase-key` | Supabase anon/service key for cloud sync | `None` (or env `SUPABASE_KEY`) |
| `--device-id` | Unique hardware identifier for cloud sync | `macbook-telemetry-node` |

#### Testing Daemon Endpoints via `curl`:
```bash
# Test server health
curl http://localhost:7788/api/health
# {"status": "healthy"}

# Retrieve single-shot JSON snapshot
curl http://localhost:7788/api/status

# Subscribe to real-time Server-Sent Events (SSE) stream
curl -N http://localhost:7788/api/telemetry
```

---

### 2. Installing as a macOS Background Service (`launchd`)

To run the daemon silently in the background and start automatically at user login:

```bash
# Copy LaunchAgent configuration to your user Library
cp launchd/com.user.telemetryd.plist ~/Library/LaunchAgents/

# Load and start the service
launchctl load -w ~/Library/LaunchAgents/com.user.telemetryd.plist

# Check service status
launchctl list | grep telemetryd

# View live daemon output logs
tail -f ~/Library/Logs/telemetryd.log

# To stop and unload the service:
launchctl unload ~/Library/LaunchAgents/com.user.telemetryd.plist
```

---

### 3. Launching the Web HUD Dashboard

```bash
# Navigate to web dashboard directory
cd web

# Install dependencies
npm install

# Start local Vite development server with proxy to daemon
npm run dev
```

Open `http://localhost:5173` in your browser. The dashboard connects to `http://localhost:7788/api/telemetry` immediately. If the daemon is not running, the dashboard smoothly transitions into simulated demonstration mode.

---

## ☁️ Vercel Deployment

The web dashboard is fully configured for deployment on [Vercel](https://vercel.com) as a single-page application (SPA).

### Deploying via Vercel CLI:
```bash
# Deploy directly from repository root
vercel

# Or deploy prebuilt production assets
cd web && npm run build && cd ..
vercel deploy --prebuilt
```

### `vercel.json` Configuration
The included `vercel.json` ensures zero-config Vercel deployments from the project root:
- **Build Command**: `cd web && npm run build`
- **Output Directory**: `web/dist`
- **Framework**: `vite`
- **SPA Rewrites**: `{"source": "/(.*)", "destination": "/index.html"}`
- **Cache Headers**: 1-year immutable caching for static bundle assets (`/assets/(.*)`)

---

## 📡 Remote Cloud Sync with Supabase (Optional)

To stream telemetry to a remotely hosted Vercel dashboard:

1. **Set up Supabase Database**:
   Execute the schema in `supabase/schema.sql` inside your Supabase SQL Editor:
   ```sql
   create table if not exists public.telemetry_snapshots (
       device_id text primary key,
       device_name text not null default 'macOS Telemetry Hub',
       metrics jsonb not null,
       created_at timestamp with time zone default timezone('utc'::text, now()) not null,
       updated_at timestamp with time zone default timezone('utc'::text, now()) not null
   );
   alter table public.telemetry_snapshots enable row level security;
   create policy "Allow public read access" on public.telemetry_snapshots for select using (true);
   create policy "Allow upsert for telemetry clients" on public.telemetry_snapshots for insert with check (true);
   create policy "Allow update for telemetry clients" on public.telemetry_snapshots for update using (true);
   alter publication supabase_realtime add table public.telemetry_snapshots;
   ```

2. **Run Daemon with Supabase Credentials**:
   ```bash
   export SUPABASE_URL="https://<your-project>.supabase.co"
   export SUPABASE_KEY="<your-anon-key>"
   python3 -m daemon.main
   ```

---

## 🧪 Quality Gates & Automated Testing

The project maintains comprehensive test coverage, zero lint violations, and strict hermetic verification.

### 1. Hermetic End-to-End Suite (`tests/test_e2e.sh`)
The E2E test runner simulates macOS system tools (`ioreg`, `sysctl`, `top`, `vm_stat`, `netstat`, `osascript`) in a sandboxed temporary environment:
- **Assertion (a)**: Full metric category parsing and JSON schema compliance.
- **Assertion (b)**: Low battery ($\le 20\%$) and high battery ($\ge 80\%$) notification triggers.
- **Assertion (c)**: Token-bucket debounce verification (suppresses repeated alerts within 15-minute window).
- **Assertion (d)**: Cache cleaner 5 GB activation threshold and 7-day access time purging.

```bash
# Run hermetic E2E test suite
bash tests/test_e2e.sh
```

### 2. Python Unit Tests
```bash
python3 -m unittest discover -s tests -p "test_*.py" -v
```

### 3. Python Linting & Formatting (Ruff)
```bash
# Check Python code with Ruff
ruff check daemon/ tests/

# Verify formatting
ruff format --check daemon/ tests/
```

### 4. Frontend Linting & Formatting (Biome)
```bash
# Check frontend code with Biome
cd web && npx @biomejs/biome check .
```

### 5. Frontend Production Compilation
```bash
cd web && npm run build
```

---

## 📁 Repository Layout

```
macos_telemetry_hub/
├── daemon/                          # Zero-dependency Python 3 Telemetry Daemon
│   ├── __init__.py
│   ├── main.py                      # Daemon CLI entrypoint
│   ├── config.py                    # Constants, intervals, and thresholds
│   ├── debouncer.py                 # Token-bucket notification state machine
│   ├── cleaner.py                   # Automated cache & log cleaner
│   ├── bridge/
│   │   ├── __init__.py
│   │   ├── server.py                # Threading HTTP server with SSE & CORS
│   │   └── supabase_sync.py         # Zero-dependency Supabase PostgREST syncer
│   └── collectors/
│       ├── __init__.py              # Unified telemetry snapshot aggregator
│       ├── battery.py               # ioreg AppleSmartBattery parser
│       ├── cpu.py                   # sysctl topology + top load sampler
│       ├── gpu.py                   # ioreg IOAccelerator GPU parser
│       ├── memory.py                # vm_stat & Mach page calculation
│       ├── disk.py                  # statvfs filesystem usage
│       └── network.py               # netstat -ibn throughput engine
├── launchd/
│   └── com.user.telemetryd.plist    # macOS LaunchAgent configuration
├── web/                             # Bespoke Holographic HUD Dashboard
│   ├── index.html                   # HTML entry with custom typography
│   ├── package.json                 # React 18, Vite, Tailwind CSS, TypeScript
│   ├── vite.config.ts               # Vite configuration with API proxy
│   ├── tailwind.config.js           # Custom HUD colors and CRT animations
│   ├── biome.json                   # Biome formatting and linting rules
│   └── src/
│       ├── main.tsx                 # React DOM root
│       ├── App.tsx                  # Top-level HUD layout and module grid
│       ├── types/telemetry.ts       # Full TypeScript telemetry contracts
│       ├── hooks/                   # Custom React hooks (SSE, Audio, Reduced Motion)
│       ├── utils/                   # Color dynamics, ring buffer, mock data
│       └── components/              # Modular HUD vector gauges, charts, cards
├── supabase/
│   └── schema.sql                   # Supabase table schema, RLS, and realtime publication
├── tests/                           # Testing suite & mock infrastructure
│   ├── fixtures/                    # Mock plist fixtures (battery, GPU)
│   ├── mocks/bin/                   # Mock system binaries
│   ├── test_collectors.py           # Unit tests for collectors
│   ├── test_debouncer.py            # Unit tests for notification debouncer
│   ├── test_cleaner.py              # Unit tests for cache cleaner
│   └── test_e2e.sh                  # Hermetic E2E test runner
├── vercel.json                      # Vercel SPA routing and cache headers
├── pyproject.toml                   # Ruff Python linter and formatter settings
├── .gitignore                       # Standard project gitignore
└── README.md                        # Project documentation
```

---

## 📄 License

MIT License. Designed and engineered for Apple Silicon and Intel macOS hardware.
