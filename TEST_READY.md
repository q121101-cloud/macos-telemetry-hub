# TEST READY: macOS Hardware & Battery Telemetry Hub

**Status**: READY & PASSING (100% Hermetic Pass)  
**Test Suite Path**: `tests/test_e2e.sh`  
**Execution Command**: `bash tests/test_e2e.sh`  
**Exit Code**: 0  

---

## 1. Quick Start / How to Run Tests

### Primary E2E Test Suite Runner
```bash
bash tests/test_e2e.sh
```

### Python Unit & Regression Test Suite
```bash
python3 -m unittest discover -s tests -p "test_*.py" -v
```

### Code Formatting & Lint Gates
```bash
# Python linting
ruff check tests/ daemon/
ruff format --check tests/ daemon/
```

---

## 2. Test Architecture & Hermetic Mocking Layer

The test framework operates under an **opaque-box, hermetic mocking architecture** that isolates the test suite from host machine hardware variances (allowing tests to run deterministically on Apple Silicon Macs, Intel Macs, Linux CI containers, or virtualized environments).

### Mock Binary Interceptor Layer (`tests/mocks/bin/`)
Prepending `tests/mocks/bin` to `$PATH` intercepts all Darwin CLI calls invoked by the daemon:
- **`ioreg`**: Reads `$MOCK_BATTERY_SCENARIO` (`low_19`, `high_85`, `desktop`, `normal`) and returns authentic XML plists for `AppleSmartBattery` and `IOAccelerator` (`AppleARMIODevice`).
- **`sysctl`**: Emulates `machdep.cpu.brand_string`, `hw.ncpu`, `hw.memsize`, `hw.perflevel0.logicalcpu` (P-cores), and `hw.perflevel1.logicalcpu` (E-cores).
- **`top`**: Emulates `top -l 1` output with configurable user, system, and idle percentages.
- **`vm_stat`**: Emulates Mach virtual memory pages (free, active, inactive, wired, compressor).
- **`netstat`**: Emulates `netstat -ibn` link-layer byte and packet counters.
- **`osascript`**: Intercepts desktop notifications and logs timestamps and payload arguments to `$MOCK_OSASCRIPT_LOG`.

### Mock Fixtures (`tests/fixtures/`)
- `battery_normal.plist`: 55% charge, discharging, 120 cycles, 29.5°C.
- `battery_low_19.plist`: 19% charge, discharging, triggers low-battery warning.
- `battery_high_85.plist`: 85% charge, charging, triggers high-battery warning.
- `battery_desktop.plist`: Empty plist array emulating desktop Mac / VM without battery.
- `gpu_apple_arm.plist`: Apple Silicon GPU model, 10 cores, 22% utilization, allocated/in-use memory.

---

## 3. Test Tier Breakdown & Coverage Matrix

| Tier | Category | Test Target | Test Case / Assertion | Result |
|:----:|:---------|:------------|:----------------------|:------:|
| **T1** | Feature Unit | Battery Collector | `test_battery_normal`, `test_battery_low_19`, `test_battery_high_85` | **PASS** |
| **T1** | Feature Unit | CPU Collector | `test_cpu_brand_and_topology`, `test_cpu_load_metrics` | **PASS** |
| **T1** | Feature Unit | GPU Collector | `test_gpu_apple_silicon` | **PASS** |
| **T1** | Feature Unit | Memory Collector | `test_memory_metrics` (16KB / 4KB dynamic page scaling) | **PASS** |
| **T1** | Feature Unit | Disk Collector | `test_disk_root_volume` (`statvfs`) | **PASS** |
| **T1** | Feature Unit | Network Collector | `test_network_delta_calculation` (link-layer throughput) | **PASS** |
| **T2** | Boundary | Desktop Mac | `test_battery_desktop_mac` (`installed: False` graceful fallback) | **PASS** |
| **T2** | Boundary | Sentinel TimeRemaining | `test_battery_sentinel_time_remaining` (filters 65535) | **PASS** |
| **T2** | Boundary | Network Rollover | `test_network_counter_rollover` (monotonic non-negative clamping) | **PASS** |
| **T2** | Boundary | Notification Boundaries | `test_threshold_boundaries` (20.0% vs 20.1%, 80.0% vs 79.9%) | **PASS** |
| **T2** | Boundary | Symlink Safety | `test_symlinks_are_never_deleted_or_followed` | **PASS** |
| **T2** | Boundary | Locked Files | `test_locked_and_permission_denied_files_are_skipped_cleanly` | **PASS** |
| **T3** | Cross-Feature | Token-Bucket Cooldown | `test_token_bucket_cooldown_suppression` (900s debounce) | **PASS** |
| **T3** | Cross-Feature | Cache Cleaner Size Gate | `test_under_5gb_threshold_does_not_delete` (preserves all under 5 GB) | **PASS** |
| **T3** | Cross-Feature | Cache Cleaner Purge Gate | `test_over_5gb_threshold_deletes_only_files_older_than_7_days` | **PASS** |
| **T4** | Hermetic E2E | Assertion (a) | All 6 telemetry categories parsed cleanly in snapshot | **PASS** |
| **T4** | Hermetic E2E | Assertion (b) | Alerts dispatched at 19% discharging and 85% charging | **PASS** |
| **T4** | Hermetic E2E | Assertion (c) | Duplicate notifications suppressed during 15-minute window | **PASS** |
| **T4** | Hermetic E2E | Assertion (d) | 5 GB threshold & 7-day atime purge verified via sparse filesystem | **PASS** |

---

## 4. Mandatory E2E Assertions Verification Summary

- **Assertion (a): 6 Telemetry Categories Parsing**  
  Verified that `collect_all_telemetry()` cleanly parses `battery`, `cpu`, `gpu`, `memory`, `disk`, and `network` without unhandled exceptions or data corruption.
- **Assertion (b): Battery Alert Thresholds**  
  Verified that `osascript` is invoked with `BATTERY_LOW_DISCHARGING` when battery is 19% discharging, and with `BATTERY_HIGH_CHARGING` when battery is 85% charging.
- **Assertion (c): Token-Bucket Debounce & 15-Minute Cooldown**  
  Verified that immediate duplicate ticks at 85% (and ticks up to 899 seconds) are suppressed, and re-triggering occurs only after > 900 seconds have elapsed.
- **Assertion (d): Cache Cleaner 5 GB Threshold & 7-Day Access Time**  
  Verified using isolated sparse files that when total cache is 2 GB (< 5 GB), 0 files are purged; when cache is 7 GB (> 5 GB), stale files older than 7 days are purged and recent files (<= 7 days) are preserved.
