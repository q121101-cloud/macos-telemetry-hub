"""Unit tests for token-bucket notification debouncer and battery alert rules.

Covers 15-minute (900s) cooldown windows, state transitions, threshold boundaries,
and notification suppression.
"""

import os
import sys
import tempfile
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


class TestNotificationDebouncer(unittest.TestCase):
    """Test notification triggering and token-bucket cooldown behavior."""

    def setUp(self):
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.log_file = Path(self.tmp_dir.name) / "osascript.log"
        os.environ["MOCK_OSASCRIPT_LOG"] = str(self.log_file)

    def tearDown(self):
        self.tmp_dir.cleanup()

    def _get_osascript_call_count(self) -> int:
        if not self.log_file.exists():
            return 0
        with open(self.log_file) as f:
            lines = [line.strip() for line in f if line.strip()]
        return len(lines)

    def test_normal_battery_no_alert(self):
        from daemon.debouncer import NotificationDebouncer

        debouncer = NotificationDebouncer(cooldown_seconds=900)
        battery = {
            "installed": True,
            "percentage": 55.0,
            "is_charging": False,
        }
        alerts = debouncer.evaluate(battery, now=1000.0)
        self.assertEqual(len(alerts), 0)
        self.assertEqual(self._get_osascript_call_count(), 0)

    def test_low_battery_alert_trigger(self):
        from daemon.debouncer import NotificationDebouncer

        debouncer = NotificationDebouncer(cooldown_seconds=900)
        battery = {
            "installed": True,
            "percentage": 19.0,
            "is_charging": False,
        }
        alerts = debouncer.evaluate(battery, now=1000.0)
        self.assertEqual(len(alerts), 1)
        self.assertEqual(alerts[0]["type"], "BATTERY_LOW_DISCHARGING")
        self.assertEqual(self._get_osascript_call_count(), 1)

    def test_high_battery_alert_trigger(self):
        from daemon.debouncer import NotificationDebouncer

        debouncer = NotificationDebouncer(cooldown_seconds=900)
        battery = {
            "installed": True,
            "percentage": 85.0,
            "is_charging": True,
        }
        alerts = debouncer.evaluate(battery, now=1000.0)
        self.assertEqual(len(alerts), 1)
        self.assertEqual(alerts[0]["type"], "BATTERY_HIGH_CHARGING")
        self.assertEqual(self._get_osascript_call_count(), 1)

    def test_battery_none_percentage_resilience(self):
        from daemon.debouncer import NotificationDebouncer

        debouncer = NotificationDebouncer(cooldown_seconds=900)
        battery = {
            "installed": True,
            "percentage": None,
            "is_charging": False,
        }
        alerts = debouncer.evaluate(battery, now=1000.0)
        self.assertEqual(len(alerts), 1)
        self.assertEqual(alerts[0]["type"], "BATTERY_LOW_DISCHARGING")

    def test_token_bucket_cooldown_suppression(self):
        from daemon.debouncer import NotificationDebouncer

        debouncer = NotificationDebouncer(cooldown_seconds=900)

        # 1. First trigger at t=1000
        battery_low = {"installed": True, "percentage": 19.0, "is_charging": False}
        alerts1 = debouncer.evaluate(battery_low, now=1000.0)
        self.assertEqual(len(alerts1), 1)
        self.assertEqual(self._get_osascript_call_count(), 1)

        # 2. Immediate second tick at t=1005 (5s later) -> suppressed
        alerts2 = debouncer.evaluate(battery_low, now=1005.0)
        self.assertEqual(len(alerts2), 0)
        self.assertEqual(self._get_osascript_call_count(), 1)

        # 3. Third tick at t=1899 (899s later) -> still suppressed (< 900s)
        alerts3 = debouncer.evaluate(battery_low, now=1899.0)
        self.assertEqual(len(alerts3), 0)
        self.assertEqual(self._get_osascript_call_count(), 1)

        # 4. Independent alert type (high battery charging) at t=1900 -> triggers immediately
        battery_high = {"installed": True, "percentage": 85.0, "is_charging": True}
        alerts4 = debouncer.evaluate(battery_high, now=1900.0)
        self.assertEqual(len(alerts4), 1)
        self.assertEqual(alerts4[0]["type"], "BATTERY_HIGH_CHARGING")
        self.assertEqual(self._get_osascript_call_count(), 2)

        # 5. Low battery alert after cooldown expires at t=1901 (> 900s since t=1000) -> triggers
        alerts5 = debouncer.evaluate(battery_low, now=1901.0)
        self.assertEqual(len(alerts5), 1)
        self.assertEqual(alerts5[0]["type"], "BATTERY_LOW_DISCHARGING")
        self.assertEqual(self._get_osascript_call_count(), 3)

    def test_threshold_boundaries(self):
        from daemon.debouncer import NotificationDebouncer

        debouncer = NotificationDebouncer(cooldown_seconds=900)

        # 20.0% discharging -> triggers
        res = debouncer.evaluate(
            {"installed": True, "percentage": 20.0, "is_charging": False}, now=100.0
        )
        self.assertEqual(len(res), 1)

        # Reset debouncer
        debouncer.reset()

        # 20.1% discharging -> does not trigger
        res = debouncer.evaluate(
            {"installed": True, "percentage": 20.1, "is_charging": False}, now=100.0
        )
        self.assertEqual(len(res), 0)

        # 80.0% charging -> triggers
        res = debouncer.evaluate(
            {"installed": True, "percentage": 80.0, "is_charging": True}, now=100.0
        )
        self.assertEqual(len(res), 1)

        # Reset debouncer
        debouncer.reset()

        # 79.9% charging -> does not trigger
        res = debouncer.evaluate(
            {"installed": True, "percentage": 79.9, "is_charging": True}, now=100.0
        )
        self.assertEqual(len(res), 0)

        # 19.0% while charging -> does not trigger low discharging alert
        res = debouncer.evaluate(
            {"installed": True, "percentage": 19.0, "is_charging": True}, now=100.0
        )
        self.assertEqual(len(res), 0)

        # 85.0% while discharging -> does not trigger high charging alert
        res = debouncer.evaluate(
            {"installed": True, "percentage": 85.0, "is_charging": False}, now=100.0
        )
        self.assertEqual(len(res), 0)

    def test_desktop_mac_never_triggers_battery_alerts(self):
        from daemon.debouncer import NotificationDebouncer

        debouncer = NotificationDebouncer(cooldown_seconds=900)
        desktop = {
            "installed": False,
            "percentage": 0.0,
            "is_charging": False,
        }
        alerts = debouncer.evaluate(desktop, now=100.0)
        self.assertEqual(len(alerts), 0)
        self.assertEqual(self._get_osascript_call_count(), 0)


if __name__ == "__main__":
    unittest.main()
