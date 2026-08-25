"""Unit tests for daemon CLI entry point and argument handling."""

import io
import json
import unittest
from unittest.mock import MagicMock, patch

from daemon.cleaner import CacheCleaner
from daemon.debouncer import NotificationDebouncer
from daemon.main import build_arg_parser, main, run_single_snapshot


class TestMainCLI(unittest.TestCase):
    """Test suite for daemon/main.py CLI functions."""

    def test_arg_parser_defaults(self) -> None:
        """Verify default CLI arguments."""
        parser = build_arg_parser()
        args = parser.parse_args([])
        self.assertEqual(args.port, 7788)
        self.assertEqual(args.host, "127.0.0.1")
        self.assertEqual(args.interval, 1.0)
        self.assertFalse(args.no_server)
        self.assertFalse(args.no_notifications)
        self.assertFalse(args.clean_cache_now)
        self.assertFalse(args.test_notification)
        self.assertFalse(args.single_run)

    def test_arg_parser_custom_options(self) -> None:
        """Verify custom CLI flags."""
        parser = build_arg_parser()
        args = parser.parse_args(
            [
                "--port",
                "8899",
                "--host",
                "0.0.0.0",
                "--interval",
                "2.5",
                "--no-server",
                "--no-notifications",
                "--single-run",
                "-v",
            ]
        )
        self.assertEqual(args.port, 8899)
        self.assertEqual(args.host, "0.0.0.0")
        self.assertEqual(args.interval, 2.5)
        self.assertTrue(args.no_server)
        self.assertTrue(args.no_notifications)
        self.assertTrue(args.single_run)
        self.assertTrue(args.verbose)

    def test_run_single_snapshot(self) -> None:
        """Verify run_single_snapshot returns all expected top-level keys."""
        debouncer = NotificationDebouncer(enable_notifications=False)
        cleaner = CacheCleaner()
        snapshot = run_single_snapshot(debouncer, cleaner)

        required_keys = [
            "timestamp",
            "host",
            "battery",
            "cpu",
            "gpu",
            "memory",
            "disk",
            "network",
            "cache_cleaner",
            "alerts",
        ]
        for key in required_keys:
            self.assertIn(key, snapshot, f"Missing key in snapshot: {key}")

    @patch("sys.stdout", new_callable=io.StringIO)
    def test_main_single_run(self, mock_stdout: io.StringIO) -> None:
        """Verify main(['--single-run']) outputs valid JSON and exits 0."""
        code = main(["--single-run"])
        self.assertEqual(code, 0)
        output = mock_stdout.getvalue()
        data = json.loads(output)
        self.assertIn("host", data)
        self.assertIn("battery", data)
        self.assertIn("cpu", data)

    @patch("daemon.main.send_macos_notification", return_value=True)
    def test_main_test_notification_success(self, mock_send_notif: MagicMock) -> None:
        """Verify main(['--test-notification']) invokes notification dispatcher."""
        code = main(["--test-notification"])
        self.assertEqual(code, 0)
        self.assertEqual(mock_send_notif.call_count, 1)

    @patch("daemon.main.send_macos_notification", return_value=False)
    def test_main_test_notification_failure(self, mock_send_notif: MagicMock) -> None:
        """Verify main(['--test-notification']) returns 1 on dispatch failure."""
        code = main(["--test-notification"])
        self.assertEqual(code, 1)

    @patch("sys.stdout", new_callable=io.StringIO)
    @patch.object(CacheCleaner, "clean")
    def test_main_clean_cache_now(self, mock_clean: MagicMock, mock_stdout: io.StringIO) -> None:
        """Verify main(['--clean-cache-now']) runs forced cleaner pass."""
        mock_clean.return_value = {
            "cleaned_bytes": 1024,
            "deleted_count": 2,
            "triggered": True,
        }
        code = main(["--clean-cache-now"])
        self.assertEqual(code, 0)
        mock_clean.assert_called_once_with(force=True)
        data = json.loads(mock_stdout.getvalue())
        self.assertEqual(data["cleaned_bytes"], 1024)


if __name__ == "__main__":
    unittest.main()
