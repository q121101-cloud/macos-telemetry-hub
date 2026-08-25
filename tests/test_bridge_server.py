"""Unit tests for Telemetry Bridge HTTP Server, SSE Streamer, and Broadcaster."""

import http.client
import json
import queue
import threading
import time
import unittest
import urllib.request

from daemon.bridge.server import (
    TelemetryBroadcaster,
    create_server,
    start_server_in_thread,
)


class TestTelemetryBroadcaster(unittest.TestCase):
    """Test suite for thread-safe Pub/Sub TelemetryBroadcaster."""

    def setUp(self) -> None:
        self.broadcaster = TelemetryBroadcaster()

    def test_register_and_unregister(self) -> None:
        """Verify client queue registration and unregistration."""
        self.assertEqual(self.broadcaster.active_clients_count, 0)
        q = self.broadcaster.register()
        self.assertEqual(self.broadcaster.active_clients_count, 1)
        self.assertIsInstance(q, queue.Queue)

        self.broadcaster.unregister(q)
        self.assertEqual(self.broadcaster.active_clients_count, 0)

    def test_queue_initial_seeding(self) -> None:
        """Verify new subscriber queues are seeded with the latest snapshot."""
        dummy_data = {"test_metric": 42}
        self.broadcaster.broadcast(dummy_data)

        q = self.broadcaster.register()
        seeded = q.get_nowait()
        self.assertEqual(seeded, dummy_data)
        self.broadcaster.unregister(q)

    def test_broadcast_drop_oldest_overflow(self) -> None:
        """Verify queue overflow drops oldest items without blocking or raising."""
        q = self.broadcaster.register()

        # Broadcast 40 items (queue maxsize is 32)
        for i in range(40):
            self.broadcaster.broadcast({"index": i})

        self.assertEqual(q.qsize(), 32)
        first_available = q.get_nowait()
        # Oldest items (0..7) should have been dropped; first available should be index 8
        self.assertEqual(first_available["index"], 8)
        self.broadcaster.unregister(q)

    def test_snapshot_and_status(self) -> None:
        """Verify get_snapshot and get_status behavior."""
        status = self.broadcaster.get_status()
        self.assertEqual(status["status"], "ok")
        self.assertEqual(status["active_sse_clients"], 0)
        self.assertFalse(status["has_snapshot"])

        data = {"cpu": {"user": 12.5}}
        self.broadcaster.broadcast(data)

        snapshot = self.broadcaster.get_snapshot()
        self.assertEqual(snapshot, data)

        updated_status = self.broadcaster.get_status()
        self.assertTrue(updated_status["has_snapshot"])
        self.assertEqual(updated_status["total_broadcasts"], 1)


class TestTelemetryHTTPServer(unittest.TestCase):
    """Test suite for TelemetryHTTPServer endpoints, SSE streaming, and CORS."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.broadcaster = TelemetryBroadcaster()
        cls.shutdown_event = threading.Event()
        # Bind to localhost on ephemeral port (port 0)
        cls.server = create_server(
            host="127.0.0.1",
            port=0,
            broadcaster=cls.broadcaster,
            shutdown_event=cls.shutdown_event,
        )
        cls.port = cls.server.server_address[1]
        cls.server_thread = start_server_in_thread(cls.server)
        time.sleep(0.1)

    @classmethod
    def tearDownClass(cls) -> None:
        cls.shutdown_event.set()
        cls.server.shutdown()
        cls.server.server_close()

    def test_health_endpoint(self) -> None:
        """Verify GET /api/health returns 200 OK and CORS headers."""
        url = f"http://127.0.0.1:{self.port}/api/health"
        req = urllib.request.Request(url)
        with urllib.request.urlopen(req, timeout=3.0) as resp:
            self.assertEqual(resp.status, 200)
            self.assertEqual(resp.headers.get("Access-Control-Allow-Origin"), "*")
            self.assertEqual(resp.headers.get("Content-Type"), "application/json")
            data = json.loads(resp.read().decode())
            self.assertEqual(data.get("status"), "healthy")

    def test_status_endpoint(self) -> None:
        """Verify GET /api/status returns 200 OK and JSON status structure."""
        self.broadcaster.broadcast({"host": {"hostname": "test-mac"}})
        url = f"http://127.0.0.1:{self.port}/api/status"
        req = urllib.request.Request(url)
        with urllib.request.urlopen(req, timeout=3.0) as resp:
            self.assertEqual(resp.status, 200)
            self.assertEqual(resp.headers.get("Access-Control-Allow-Origin"), "*")
            data = json.loads(resp.read().decode())
            self.assertEqual(data.get("status"), "ok")
            self.assertIn("uptime_seconds", data)
            self.assertIn("active_sse_clients", data)
            self.assertIn("latest_metrics", data)
            self.assertEqual(data["latest_metrics"].get("host", {}).get("hostname"), "test-mac")

    def test_options_cors_preflight(self) -> None:
        """Verify OPTIONS request returns 204 No Content and CORS preflight headers."""
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3.0)
        conn.request("OPTIONS", "/api/telemetry")
        resp = conn.getresponse()
        self.assertEqual(resp.status, 204)
        self.assertEqual(resp.getheader("Access-Control-Allow-Origin"), "*")
        self.assertIn("GET", resp.getheader("Access-Control-Allow-Methods", ""))
        self.assertIn("OPTIONS", resp.getheader("Access-Control-Allow-Methods", ""))
        conn.close()

    def test_not_found_endpoint(self) -> None:
        """Verify unknown paths return 404 Not Found."""
        url = f"http://127.0.0.1:{self.port}/api/unknown_route"
        req = urllib.request.Request(url)
        try:
            urllib.request.urlopen(req, timeout=3.0)
            self.fail("Expected HTTPError 404")
        except urllib.error.HTTPError as exc:
            self.assertEqual(exc.code, 404)
            body = json.loads(exc.read().decode())
            self.assertIn("error", body)

    def test_sse_telemetry_stream(self) -> None:
        """Verify GET /api/telemetry streams real-time Server-Sent Events."""
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5.0)
        conn.request("GET", "/api/telemetry")
        resp = conn.getresponse()

        self.assertEqual(resp.status, 200)
        self.assertEqual(resp.getheader("Content-Type"), "text/event-stream")
        self.assertEqual(resp.getheader("Cache-Control"), "no-cache, no-transform")
        self.assertEqual(resp.getheader("Access-Control-Allow-Origin"), "*")

        # Broadcast test telemetry message
        test_payload = {"battery": {"percentage": 78.5, "is_charging": True}}
        self.broadcaster.broadcast(test_payload)

        # Read first SSE frame
        line1 = resp.fp.readline().decode()
        line2 = resp.fp.readline().decode()

        self.assertTrue(line1.startswith("data: "))
        raw_json = line1[len("data: ") :].strip()
        data = json.loads(raw_json)
        self.assertEqual(data.get("battery", {}).get("percentage"), 78.5)
        self.assertEqual(line2, "\n")

        # Disconnect client
        conn.close()
        time.sleep(0.1)

    def test_request_queue_size_backlog(self) -> None:
        """Verify TelemetryHTTPServer request_queue_size is configured to 64 for burst traffic."""
        from daemon.bridge.server import TelemetryHTTPServer

        self.assertEqual(TelemetryHTTPServer.request_queue_size, 64)
        self.assertEqual(self.server.request_queue_size, 64)


if __name__ == "__main__":
    unittest.main()
