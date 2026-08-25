"""Local HTTP/SSE Telemetry Bridge running on localhost:7788."""

import http.server
import json
import logging
import queue
import threading
import time
from typing import Any

from daemon.config import DEFAULT_HOST, DEFAULT_PORT

logger = logging.getLogger("telemetryd.bridge")


class TelemetryBroadcaster:
    """Thread-safe Pub/Sub broadcaster for SSE subscriber queues."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscribers: set[queue.Queue] = set()
        self._latest_snapshot: dict[str, Any] = {}
        self._start_time = time.time()
        self._total_broadcasts = 0

    def register(self) -> queue.Queue:
        """Register a new SSE subscriber queue with drop-oldest buffer capacity 32."""
        q: queue.Queue = queue.Queue(maxsize=32)
        with self._lock:
            self._subscribers.add(q)
            # Seed with current snapshot if already available
            if self._latest_snapshot:
                try:
                    q.put_nowait(dict(self._latest_snapshot))
                except queue.Full:
                    pass
        logger.debug("SSE client registered. Total active: %d", len(self._subscribers))
        return q

    def unregister(self, q: queue.Queue) -> None:
        """Unregister an SSE subscriber queue upon client disconnection."""
        with self._lock:
            self._subscribers.discard(q)
        logger.debug("SSE client unregistered. Total active: %d", len(self._subscribers))

    def broadcast(self, telemetry_data: dict[str, Any]) -> None:
        """Broadcast telemetry data to all active subscriber queues using drop-oldest strategy."""
        with self._lock:
            self._latest_snapshot = dict(telemetry_data)
            self._total_broadcasts += 1
            subscribers = list(self._subscribers)

        for q in subscribers:
            try:
                q.put_nowait(telemetry_data)
            except queue.Full:
                # Drop oldest item to keep latency minimal
                try:
                    q.get_nowait()
                    q.put_nowait(telemetry_data)
                except Exception:
                    pass

    def get_snapshot(self) -> dict[str, Any]:
        """Return a copy of the latest metrics snapshot."""
        with self._lock:
            return dict(self._latest_snapshot)

    def get_status(self) -> dict[str, Any]:
        """Return bridge server health and client statistics."""
        with self._lock:
            return {
                "status": "ok",
                "uptime_seconds": round(time.time() - self._start_time, 1),
                "active_sse_clients": len(self._subscribers),
                "total_broadcasts": self._total_broadcasts,
                "has_snapshot": bool(self._latest_snapshot),
            }

    @property
    def active_clients_count(self) -> int:
        """Number of active SSE subscriber connections."""
        with self._lock:
            return len(self._subscribers)


class TelemetryHTTPHandler(http.server.BaseHTTPRequestHandler):
    """HTTP request handler supporting SSE streaming, REST status, and CORS preflight."""

    server: "TelemetryHTTPServer"
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        """Route standard HTTP server logs to debug logger instead of stdout."""
        logger.debug("%s - " + format, self.address_string(), *args)

    def _send_cors_headers(self) -> None:
        """Send standard Cross-Origin Resource Sharing headers."""
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")

    def do_OPTIONS(self) -> None:
        """Handle CORS preflight requests."""
        self.send_response(204)
        self._send_cors_headers()
        self.end_headers()

    def do_GET(self) -> None:
        """Route GET requests to appropriate handlers."""
        path = self.path.split("?")[0].rstrip("/")
        if not path:
            path = "/"

        if path in ("/api/telemetry", "/telemetry"):
            self._handle_sse_stream()
        elif path in ("/api/status", "/status"):
            self._handle_status()
        elif path in ("/api/health", "/health"):
            self._handle_health()
        else:
            self._handle_not_found()

    def _handle_status(self) -> None:
        """Serve JSON status endpoint with uptime, client counts, and latest snapshot."""
        broadcaster = getattr(self.server, "broadcaster", None)
        if broadcaster:
            status = broadcaster.get_status()
            status["latest_metrics"] = broadcaster.get_snapshot()
        else:
            status = {"status": "ok", "uptime_seconds": 0.0, "active_sse_clients": 0}

        payload = json.dumps(status).encode("utf-8")
        self.send_response(200)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def _handle_health(self) -> None:
        """Serve simple health check endpoint."""
        payload = b'{"status": "healthy"}\n'
        self.send_response(200)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def _handle_not_found(self) -> None:
        """Serve 404 Not Found response."""
        payload = b'{"error": "Not Found"}\n'
        self.send_response(404)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def _handle_sse_stream(self) -> None:
        """Stream continuous Server-Sent Events to connected client."""
        self.send_response(200)
        self._send_cors_headers()
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache, no-transform")
        self.send_header("Connection", "keep-alive")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()

        broadcaster = getattr(self.server, "broadcaster", None)
        if not broadcaster:
            return

        q = broadcaster.register()
        shutdown_event = getattr(self.server, "shutdown_event", None)

        try:
            while shutdown_event is None or not shutdown_event.is_set():
                try:
                    data = q.get(timeout=15.0)
                    msg = f"data: {json.dumps(data)}\n\n".encode()
                    self.wfile.write(msg)
                    self.wfile.flush()
                except queue.Empty:
                    # Heartbeat comment to keep connection alive
                    self.wfile.write(b": keepalive\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            logger.debug("SSE client disconnected")
        finally:
            broadcaster.unregister(q)


class TelemetryHTTPServer(http.server.ThreadingHTTPServer):
    """Multi-threaded HTTP server with socket reuse and SSE support."""

    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 64

    def __init__(
        self,
        server_address: tuple[str, int],
        broadcaster: TelemetryBroadcaster,
        shutdown_event: threading.Event | None = None,
    ) -> None:
        self.broadcaster = broadcaster
        self.shutdown_event = shutdown_event if shutdown_event is not None else threading.Event()
        super().__init__(server_address, TelemetryHTTPHandler)


def create_server(
    host: str = DEFAULT_HOST,
    port: int = DEFAULT_PORT,
    broadcaster: TelemetryBroadcaster | None = None,
    shutdown_event: threading.Event | None = None,
) -> TelemetryHTTPServer:
    """Instantiate a configured TelemetryHTTPServer."""
    bc = broadcaster if broadcaster is not None else TelemetryBroadcaster()
    evt = shutdown_event if shutdown_event is not None else threading.Event()
    return TelemetryHTTPServer((host, port), broadcaster=bc, shutdown_event=evt)


def start_server_in_thread(server: TelemetryHTTPServer) -> threading.Thread:
    """Start the HTTP server in a background daemon thread."""
    thread = threading.Thread(
        target=server.serve_forever,
        name="TelemetryHTTPServerThread",
        daemon=True,
    )
    thread.start()
    return thread
