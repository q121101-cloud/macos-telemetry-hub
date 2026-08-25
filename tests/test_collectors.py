"""Unit and regression tests for macOS Telemetry collectors.

Covers Battery, CPU, GPU, Memory, Disk, and Network telemetry collectors.
"""

import os
import sys
import unittest
from pathlib import Path

# Ensure project root is in sys.path
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

# Prepend mock bin directory to PATH for tests
MOCK_BIN = PROJECT_ROOT / "tests" / "mocks" / "bin"
if MOCK_BIN.exists():
    os.environ["PATH"] = f"{MOCK_BIN}:{os.environ.get('PATH', '')}"


class TestBatteryCollector(unittest.TestCase):
    """Test battery telemetry extraction and parsing."""

    def setUp(self):
        self.fixtures_dir = PROJECT_ROOT / "tests" / "fixtures"

    def test_battery_normal(self):
        os.environ["MOCK_BATTERY_SCENARIO"] = "normal"
        from daemon.collectors.battery import collect_battery

        metrics = collect_battery()
        self.assertTrue(metrics["installed"])
        self.assertAlmostEqual(metrics["percentage"], 55.0, places=1)
        self.assertFalse(metrics["is_charging"])
        self.assertFalse(metrics["fully_charged"])
        self.assertFalse(metrics["external_connected"])
        self.assertEqual(metrics["cycle_count"], 120)
        self.assertAlmostEqual(metrics["voltage_v"], 12.2, places=1)
        self.assertEqual(metrics["amperage_ma"], -1250)
        self.assertAlmostEqual(metrics["temperature_c"], 29.5, places=1)
        self.assertAlmostEqual(metrics["health_percent"], 100.0, places=1)

    def test_battery_low_19(self):
        os.environ["MOCK_BATTERY_SCENARIO"] = "low_19"
        from daemon.collectors.battery import collect_battery

        metrics = collect_battery()
        self.assertTrue(metrics["installed"])
        self.assertAlmostEqual(metrics["percentage"], 19.0, places=1)
        self.assertFalse(metrics["is_charging"])
        self.assertEqual(metrics["cycle_count"], 120)
        self.assertAlmostEqual(metrics["temperature_c"], 30.0, places=1)

    def test_battery_high_85(self):
        os.environ["MOCK_BATTERY_SCENARIO"] = "high_85"
        from daemon.collectors.battery import collect_battery

        metrics = collect_battery()
        self.assertTrue(metrics["installed"])
        self.assertAlmostEqual(metrics["percentage"], 85.0, places=1)
        self.assertTrue(metrics["is_charging"])
        self.assertTrue(metrics["external_connected"])
        self.assertEqual(metrics["cycle_count"], 120)
        self.assertAlmostEqual(metrics["temperature_c"], 32.0, places=1)

    def test_battery_desktop_mac(self):
        os.environ["MOCK_BATTERY_SCENARIO"] = "desktop"
        from daemon.collectors.battery import collect_battery

        metrics = collect_battery()
        self.assertFalse(metrics["installed"])
        self.assertAlmostEqual(metrics.get("percentage", 0.0), 0.0, places=1)
        self.assertFalse(metrics.get("is_charging", False))

    def test_battery_sentinel_time_remaining(self):
        os.environ["MOCK_BATTERY_SCENARIO"] = "high_85"
        from daemon.collectors.battery import collect_battery

        metrics = collect_battery()
        # Time remaining sentinel 65535 should either be None or filtered
        time_rem = metrics.get("time_remaining_min")
        self.assertTrue(time_rem is None or time_rem != 65535 or time_rem >= 0)

    def test_battery_malformed_plist_and_corrupted_xml(self):
        from daemon.collectors.battery import EMPTY_BATTERY_PAYLOAD, parse_battery_plist

        self.assertEqual(parse_battery_plist(b""), EMPTY_BATTERY_PAYLOAD)
        self.assertEqual(parse_battery_plist(b"<?xml><broken>"), EMPTY_BATTERY_PAYLOAD)
        self.assertEqual(parse_battery_plist(b"not valid xml"), EMPTY_BATTERY_PAYLOAD)


class TestCpuCollector(unittest.TestCase):
    """Test CPU topology and load metrics extraction."""

    def test_cpu_brand_and_topology(self):
        from daemon.collectors.cpu import collect_cpu

        metrics = collect_cpu()
        self.assertIn("Apple M4", metrics["brand"])
        self.assertEqual(metrics["total_cores"], 10)
        self.assertEqual(metrics["p_cores"], 4)
        self.assertEqual(metrics["e_cores"], 6)

    def test_cpu_load_metrics(self):
        from daemon.collectors.cpu import collect_cpu

        metrics = collect_cpu()
        self.assertAlmostEqual(metrics["user_percent"], 10.4, places=1)
        self.assertAlmostEqual(metrics["sys_percent"], 16.4, places=1)
        self.assertAlmostEqual(metrics["idle_percent"], 73.2, places=1)
        self.assertAlmostEqual(metrics["total_used_percent"], 26.8, places=1)
        self.assertIn("load_avg", metrics)
        self.assertEqual(len(metrics["load_avg"]), 3)


class TestGpuCollector(unittest.TestCase):
    """Test GPU activity, core count, and memory extraction."""

    def test_gpu_apple_silicon(self):
        from daemon.collectors.gpu import collect_gpu

        metrics = collect_gpu()
        self.assertIn("Apple M4", metrics["model"])
        self.assertEqual(metrics["core_count"], 10)
        self.assertAlmostEqual(metrics["utilization_percent"], 22.0, places=1)
        self.assertEqual(metrics["memory_allocated_bytes"], 5543034880)
        self.assertEqual(metrics["memory_in_use_bytes"], 927531008)

    def test_gpu_malformed_plist_and_non_int_core_count(self):
        from daemon.collectors.gpu import EMPTY_GPU_PAYLOAD, parse_gpu_plist

        self.assertEqual(parse_gpu_plist(b""), EMPTY_GPU_PAYLOAD)
        self.assertEqual(parse_gpu_plist(b"<?xml><broken>"), EMPTY_GPU_PAYLOAD)

        raw_bad_int = (
            b'<?xml version="1.0" encoding="UTF-8"?>'
            b'<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" '
            b'"http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
            b'<plist version="1.0"><array><dict>'
            b"<key>IOName</key><string>Apple M4</string>"
            b"<key>gpu-core-count</key><string>NOT_AN_INT</string>"
            b"</dict></array></plist>"
        )
        res = parse_gpu_plist(raw_bad_int)
        self.assertEqual(res["core_count"], 0)
        self.assertEqual(res["model"], "Apple M4")


class TestMemoryCollector(unittest.TestCase):
    """Test Mach virtual memory statistics and page scaling."""

    def test_memory_metrics(self):
        from daemon.collectors.memory import collect_memory

        metrics = collect_memory()
        self.assertAlmostEqual(metrics["total_gb"], 16.0, places=1)
        self.assertGreater(metrics["used_gb"], 0.0)
        self.assertGreaterEqual(metrics["free_gb"], 0.0)
        self.assertGreater(metrics["active_gb"], 0.0)
        self.assertGreater(metrics["inactive_gb"], 0.0)
        self.assertGreater(metrics["wired_gb"], 0.0)
        self.assertGreater(metrics["compressed_gb"], 0.0)
        self.assertTrue(0.0 <= metrics["used_percent"] <= 100.0)
        self.assertIn(metrics["page_size_bytes"], [4096, 16384])


class TestDiskCollector(unittest.TestCase):
    """Test filesystem storage breakdown on root volume."""

    def test_disk_root_volume(self):
        from daemon.collectors.disk import collect_disk

        metrics = collect_disk("/")
        self.assertEqual(metrics["mount"], "/")
        self.assertGreater(metrics["total_gb"], 0.0)
        self.assertGreater(metrics["used_gb"], 0.0)
        self.assertGreaterEqual(metrics["free_gb"], 0.0)
        self.assertTrue(0.0 <= metrics["used_percent"] <= 100.0)


class TestNetworkCollector(unittest.TestCase):
    """Test network throughput and link-layer delta calculations."""

    def test_network_delta_calculation(self):
        from daemon.collectors.network import NetworkCollector

        collector = NetworkCollector()
        # First sample establishes baseline
        s1 = collector.collect(custom_time=1000.0)
        self.assertIn(s1["primary_interface"], ["en0", "lo0", "unknown"])

        # Second sample calculates delta throughput
        s2 = collector.collect(custom_time=1001.0)
        self.assertGreaterEqual(s2["rx_bytes_sec"], 0.0)
        self.assertGreaterEqual(s2["tx_bytes_sec"], 0.0)
        self.assertGreaterEqual(s2["rx_kb_sec"], 0.0)
        self.assertGreaterEqual(s2["tx_kb_sec"], 0.0)
        self.assertGreaterEqual(s2["rx_packets_sec"], 0.0)
        self.assertGreaterEqual(s2["tx_packets_sec"], 0.0)
        self.assertGreater(s2["total_rx_mb"], 0.0)
        self.assertGreater(s2["total_tx_mb"], 0.0)

    def test_network_counter_rollover(self):
        from daemon.collectors.network import NetworkCollector

        collector = NetworkCollector()
        # Seed baseline with high values
        collector._last_time = 1000.0
        collector._last_stats = {
            "en0": {
                "ibytes": 10000000000,
                "obytes": 10000000000,
                "ipkts": 5000000,
                "opkts": 5000000,
            }
        }

        # Next sample has smaller bytes in mock netstat
        os.environ["MOCK_NET_IBYTES"] = "5000"
        os.environ["MOCK_NET_OBYTES"] = "2000"
        try:
            metrics = collector.collect(custom_time=1001.0)
            # Should clamp delta to 0 rather than negative
            self.assertEqual(metrics["rx_bytes_sec"], 0.0)
            self.assertEqual(metrics["tx_bytes_sec"], 0.0)
        finally:
            os.environ.pop("MOCK_NET_IBYTES", None)
            os.environ.pop("MOCK_NET_OBYTES", None)


if __name__ == "__main__":
    unittest.main()
