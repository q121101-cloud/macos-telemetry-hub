"""Unit tests for SupabaseSyncer zero-dependency integration."""

import json
import unittest
import urllib.error
from unittest.mock import MagicMock, patch

from daemon.bridge.supabase_sync import SupabaseSyncer


class TestSupabaseSyncer(unittest.TestCase):
    """Test suite for Supabase snapshot synchronizer."""

    def test_disabled_when_unconfigured(self) -> None:
        """Verify syncer is disabled when credentials are not supplied."""
        syncer = SupabaseSyncer(supabase_url="", supabase_key="")
        self.assertFalse(syncer.enabled)
        self.assertFalse(syncer.sync_snapshot({"cpu": 10}))

    def test_enabled_when_configured(self) -> None:
        """Verify syncer is enabled when url and key are provided."""
        syncer = SupabaseSyncer(
            supabase_url="https://xyzcompany.supabase.co",
            supabase_key="anon-test-key",
            device_id="test-node-1",
        )
        self.assertTrue(syncer.enabled)
        self.assertEqual(syncer.supabase_url, "https://xyzcompany.supabase.co")
        self.assertEqual(syncer.device_id, "test-node-1")

    @patch("urllib.request.urlopen")
    def test_successful_snapshot_sync(self, mock_urlopen: MagicMock) -> None:
        """Verify successful HTTP POST to Supabase PostgREST table."""
        mock_response = MagicMock()
        mock_response.status = 201
        mock_response.getcode.return_value = 201
        mock_response.__enter__.return_value = mock_response
        mock_urlopen.return_value = mock_response

        syncer = SupabaseSyncer(
            supabase_url="https://testproject.supabase.co/",
            supabase_key="secret-api-key",
            device_id="mac-unit-test",
            device_name="Unit Test Mac",
            sync_interval_secs=0.0,
        )

        metrics_data = {"battery": {"percentage": 92.0}}
        result = syncer.sync_snapshot(metrics_data, force=True)

        self.assertTrue(result)
        self.assertEqual(mock_urlopen.call_count, 1)

        # Inspect the Request object passed to urlopen
        req = mock_urlopen.call_args[0][0]
        self.assertEqual(
            req.full_url,
            "https://testproject.supabase.co/rest/v1/telemetry_snapshots",
        )
        self.assertEqual(req.get_method(), "POST")
        self.assertEqual(req.headers.get("Apikey"), "secret-api-key")
        self.assertEqual(req.headers.get("Authorization"), "Bearer secret-api-key")
        self.assertEqual(
            req.headers.get("Prefer"),
            "resolution=merge-duplicates,return=minimal",
        )

        payload = json.loads(req.data.decode())
        self.assertEqual(payload["device_id"], "mac-unit-test")
        self.assertEqual(payload["device_name"], "Unit Test Mac")
        self.assertEqual(payload["metrics"], metrics_data)
        self.assertIn("updated_at", payload)

    def test_interval_throttling(self) -> None:
        """Verify rapid repeated sync calls are throttled by sync_interval_secs."""
        syncer = SupabaseSyncer(
            supabase_url="https://test.supabase.co",
            supabase_key="key",
            sync_interval_secs=10.0,
        )
        syncer._last_sync_time = 1000.0

        with patch("time.time", return_value=1005.0):
            # Only 5s elapsed since last sync, threshold is 10s -> Should throttle
            throttled = syncer.sync_snapshot({"val": 1}, force=False)
            self.assertFalse(throttled)

        with patch("time.time", return_value=1011.0):
            with patch("urllib.request.urlopen") as mock_urlopen:
                mock_resp = MagicMock()
                mock_resp.status = 200
                mock_resp.__enter__.return_value = mock_resp
                mock_urlopen.return_value = mock_resp

                success = syncer.sync_snapshot({"val": 2}, force=False)
                self.assertTrue(success)

    @patch("urllib.request.urlopen")
    def test_http_error_graceful_handling(self, mock_urlopen: MagicMock) -> None:
        """Verify HTTP 4xx/5xx errors do not crash syncer and return False."""
        mock_urlopen.side_effect = urllib.error.HTTPError(
            url="https://test.supabase.co",
            code=401,
            msg="Unauthorized",
            hdrs=None,  # type: ignore
            fp=None,  # type: ignore
        )

        syncer = SupabaseSyncer(
            supabase_url="https://test.supabase.co",
            supabase_key="bad-key",
            sync_interval_secs=0.0,
        )

        result = syncer.sync_snapshot({"metric": 1}, force=True)
        self.assertFalse(result)
        status = syncer.get_status()
        self.assertEqual(status["error_count"], 1)

    @patch("urllib.request.urlopen")
    def test_connection_error_graceful_handling(self, mock_urlopen: MagicMock) -> None:
        """Verify socket and DNS errors do not raise unhandled exceptions."""
        mock_urlopen.side_effect = urllib.error.URLError("Connection refused")

        syncer = SupabaseSyncer(
            supabase_url="https://offline.supabase.co",
            supabase_key="key",
            sync_interval_secs=0.0,
        )

        result = syncer.sync_snapshot({"metric": 1}, force=True)
        self.assertFalse(result)
        status = syncer.get_status()
        self.assertEqual(status["error_count"], 1)


if __name__ == "__main__":
    unittest.main()
