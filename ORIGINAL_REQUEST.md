# Original User Request

## Initial Request — 2026-08-25T14:09:44Z

Build a **macOS Hardware & Battery Telemetry Hub**: a zero-dependency Python 3 daemon that collects comprehensive system telemetry on macOS and a bespoke Awwwards-tier "Apple Silicon Holographic HUD" web dashboard that visualises it in real-time, deployable to Vercel.

Working directory: `~/teamwork_projects/macos_telemetry_hub`
Integrity mode: benchmark

---

## Requirements

### R1. macOS Native Telemetry Daemon
A background POSIX daemon (Python 3, zero third-party dependencies) must collect battery & thermal data (via `ioreg -r -n AppleSmartBattery -a` parsed with `plistlib`), CPU/GPU activity (via `sysctl`/`top -l 1` and `ioreg -r -c AppleARMIODevice`), RAM (via `vm_stat`), disk (via `statvfs`/`df`), and network throughput (via `netstat -ibn`). It must send native macOS notifications via `osascript` with a token-bucket debounce mechanism: notify when battery ≥ 80% while charging or ≤ 20% while discharging, with a 15-minute cooldown. It must include an automated cache cleaner for `~/Library/Caches` and `~/Library/Logs` (5 GB threshold, targets files with atime > 7 days, preserves file-locked files safely). A LaunchAgent plist (`com.user.telemetryd.plist`) must be provided for KeepAlive/RunAtLoad daemon management.

### R2. Bespoke Web Dashboard
A Next.js or Vite+React + Tailwind web dashboard with a distinct "Apple Silicon Holographic HUD" visual identity: pitch-black OLED background (`#050508`), neon-glow colour that reactively shifts from teal (low load) to orange/red (high CPU/GPU load), double-bezel card structure (hairline glass outer shell + brushed-metal inner), dynamic holographic gauge components, and SVG sparkline charts that update smoothly. Must be fully responsive across mobile (375 px), laptop (1024 px), and desktop (1440 px+).

### R3. Telemetry Bridge & Vercel-Ready Deployment
A local API server on `localhost:7788` must expose a `/api/telemetry` endpoint that streams live data via Server-Sent Events (SSE) or WebSocket so the dashboard can consume it without polling. The project must include a Supabase bridge configuration option for remote/Vercel viewing. The repository must be git-initialised with a standard `.gitignore` and a `vercel.json` configured for deployment, with an initial commit message exactly: `feat: initial commit - macOS telemetry daemon and bespoke web dashboard ready for Vercel`.

### R4. QA, Linting & Automated Testing
All Python daemon source files must pass `ruff check --fix` and `ruff format` with exit code 0. All web frontend source files must pass `npx @biomejs/biome check --write` with exit code 0. An end-to-end test script at `tests/test_e2e.sh` must mock `ioreg` output using fixture files and assert: (a) daemon correctly parses all metric categories, (b) notification fires at correct battery thresholds, (c) token-bucket correctly suppresses repeated notifications within the cooldown window.

---

## Acceptance Criteria

### Daemon Correctness
- [ ] Daemon collects all six metric categories (battery, thermal, CPU, GPU, RAM, disk, network) without runtime errors on macOS 13+
- [ ] `tests/test_e2e.sh` exits 0: mock battery-at-19% triggers notification; second identical call within 15 min does NOT trigger again
- [ ] Cache cleaner correctly identifies and skips files with atime ≤ 7 days and deletes files with atime > 7 days when total cache size exceeds 5 GB (verified by mock filesystem in test script)

### Dashboard Quality
- [ ] Dashboard renders all telemetry categories with gauge + sparkline components populated from live SSE/WebSocket stream
- [ ] Neon glow colour visibly transitions between teal and orange/red as CPU/GPU load values change (verified by screenshot at low-load mock vs high-load mock data)
- [ ] Passes `npx lighthouse` (or equivalent) with Performance ≥ 85 and Accessibility ≥ 80 at 1440 px; layout is correct and unbroken at 375 px and 1024 px

### Integration & Deployment
- [ ] `curl -N http://localhost:7788/api/telemetry` returns a valid SSE or WebSocket stream when the daemon is running
- [ ] `vercel deploy --prebuilt` (or equivalent) succeeds from the project root without configuration changes
- [ ] `git log --oneline | tail -1` outputs the exact specified initial commit message

### Code Quality
- [ ] `ruff check` exits 0 on all Python files
- [ ] `npx @biomejs/biome check` exits 0 on all frontend files
- [ ] `tests/test_e2e.sh` exits 0 end-to-end with mocked system commands
