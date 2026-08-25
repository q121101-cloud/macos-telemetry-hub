# E2E Test Infra: macOS Hardware & Battery Telemetry Hub

## Test Philosophy
- **Opaque-Box & Requirement-Driven**: Tests interact with the daemon via CLI flags, environment variables, HTTP SSE stream (`http://localhost:7788/api/telemetry`), and desktop notifications without depending on internal class implementations.
- **Hermetic Mocking**: PATH-based mock interception isolates tests from host machine hardware variances (allowing tests to run deterministically on laptops, desktop Macs, or CI Linux runners).
- **Zero Flakiness**: Timeouts and sleeps are strictly bounded.

## Feature Inventory & Test Coverage Matrix
| # | Feature | Requirement | Tier 1 (Unit/Feature) | Tier 2 (Boundary) | Tier 3 (Cross-Feature) | Tier 4 (E2E Scenario) |
|---|---------|-------------|:---------------------:|:-----------------:|:----------------------:|:----------------------:|
| 1 | Battery & Thermals | R1 | 5 | 5 | ✓ | ✓ |
| 2 | CPU Topology & Load | R1 | 5 | 5 | ✓ | ✓ |
| 3 | GPU Metrics | R1 | 5 | 5 | ✓ | ✓ |
| 4 | RAM & Pages | R1 | 5 | 5 | ✓ | ✓ |
| 5 | Disk Metrics | R1 | 5 | 5 | ✓ | ✓ |
| 6 | Network Throughput | R1 | 5 | 5 | ✓ | ✓ |
| 7 | Notification Trigger | R1 | 5 | 5 | ✓ | ✓ |
| 8 | Token-Bucket Debounce | R1 | 5 | 5 | ✓ | ✓ |
| 9 | Cache Cleaner | R1 | 5 | 5 | ✓ | ✓ |
| 10 | LaunchAgent Plist | R1 | 5 | 5 | ✓ | ✓ |
| 11 | SSE Server & Bridge | R3 | 5 | 5 | ✓ | ✓ |
| 12 | Supabase Sync | R3 | 5 | 5 | ✓ | ✓ |
| 13 | Web Dashboard HUD | R2 | 5 | 5 | ✓ | ✓ |
| 14 | Responsive Layout | R2 | 5 | 5 | ✓ | ✓ |
| 15 | Linting & Formatting | R4 | 5 | 5 | ✓ | ✓ |

## Test Architecture
- **Runner**: `tests/test_e2e.sh`
- **Invocation**: `bash tests/test_e2e.sh` (must exit with code 0)
- **Mock Binary Layer**: `tests/mocks/bin/` prepended to `PATH`:
  - `ioreg`: Simulates `AppleSmartBattery` (19%, 85%, normal, desktop) and `IOAccelerator`.
  - `sysctl`: Simulates `machdep.cpu.brand_string`, `hw.ncpu`, `hw.memsize`.
  - `top`: Simulates `top -l 1` output format.
  - `vm_stat`: Simulates Mach virtual memory pages.
  - `netstat`: Simulates `netstat -ibn` link-layer byte counters.
  - `osascript`: Appends notification arguments to `$MOCK_OSASCRIPT_LOG`.
- **Filesystem Mock**: Isolated `$TEST_TMP_DIR/Library/Caches` and `$TEST_TMP_DIR/Library/Logs` with sparse file generation.

## Test Tiers
### Tier 1: Core Feature Verification
1. `test_parse_battery_metrics`: Validates extraction of capacity, cycle count, voltage, amperage, health.
2. `test_parse_cpu_metrics`: Validates core count, brand string, user/sys/idle percentages.
3. `test_parse_gpu_metrics`: Validates Apple Silicon GPU utilization and memory stats.
4. `test_parse_memory_metrics`: Validates page size scaling (16KB/4KB) and total/used/free RAM.
5. `test_parse_disk_metrics`: Validates root volume capacity and percentage.
6. `test_parse_network_metrics`: Validates delta throughput computation.
7. `test_http_sse_endpoint`: Validates `GET /api/telemetry` returns `Content-Type: text/event-stream` with valid JSON data packets.
8. `test_http_status_endpoint`: Validates `GET /api/status` returns `status: ok` and snapshot payload.

### Tier 2: Boundary & Corner Cases
1. `test_battery_desktop_mac`: Validates graceful handling of desktop Macs/VMs with `installed: false`.
2. `test_battery_sentinel_time_remaining`: Validates `TimeRemaining: 65535` handling.
3. `test_network_counter_rollover`: Validates monotonic non-negative throughput on interface reset.
4. `test_cache_cleaner_under_5gb`: Validates that files older than 7 days are NOT deleted when total cache size <= 5 GB.
5. `test_cache_cleaner_locked_files`: Validates that `PermissionError` on in-use files is caught cleanly without aborting.

### Tier 3: Cross-Feature Combinations
1. `test_notification_debouncing_window`:
   - Step 1: Battery 19% discharging -> triggers `osascript` notification (count = 1).
   - Step 2: Immediate subsequent tick at 19% -> suppressed by 15-minute cooldown (count = 1).
   - Step 3: Battery changes to 85% charging -> triggers new event type immediately (count = 2).
   - Step 4: Advance mock clock > 900s at 19% -> triggers again (count = 3).
2. `test_concurrent_sse_subscribers`:
   - Multiple concurrent SSE clients connect simultaneously; all receive identical live metrics broadcasts without latency accumulation.

### Tier 4: Real-World E2E Application Workload
1. Full end-to-end run of `telemetryd` in test mode with mocked system commands.
2. Full static build and linting verification of `web/` frontend.
3. Assert all 4 criteria in `tests/test_e2e.sh` pass cleanly.
