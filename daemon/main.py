"""macOS Hardware & Battery Telemetry Hub Daemon CLI entry point."""

import argparse
import json
import logging
import os
import signal
import sys
import time
from typing import Any

# Ensure project root is in sys.path when invoked directly as a script or launchd
_PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _PROJECT_ROOT not in sys.path:
    sys.path.insert(0, _PROJECT_ROOT)

from daemon.bridge.server import (  # noqa: E402
    TelemetryBroadcaster,
    create_server,
    start_server_in_thread,
)
from daemon.bridge.supabase_sync import SupabaseSyncer  # noqa: E402
from daemon.cleaner import CacheCleaner  # noqa: E402
from daemon.collectors import collect_all_telemetry  # noqa: E402
from daemon.config import (  # noqa: E402
    DEFAULT_HOST,
    DEFAULT_POLL_INTERVAL_SECONDS,
    DEFAULT_PORT,
)
from daemon.debouncer import NotificationDebouncer, send_macos_notification  # noqa: E402

logger = logging.getLogger("telemetryd")


def build_arg_parser() -> argparse.ArgumentParser:
    """Construct CLI argument parser for telemetry daemon."""
    parser = argparse.ArgumentParser(
        description="macOS Hardware & Battery Telemetry Hub Daemon",
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )
    parser.add_argument(
        "-H",
        "--host",
        type=str,
        default=DEFAULT_HOST,
        help="Host interface to bind the HTTP/SSE bridge server",
    )
    parser.add_argument(
        "-p",
        "--port",
        type=int,
        default=DEFAULT_PORT,
        help="Port to bind the HTTP/SSE bridge server",
    )
    parser.add_argument(
        "-i",
        "--interval",
        type=float,
        default=DEFAULT_POLL_INTERVAL_SECONDS,
        help="Telemetry collection sampling interval in seconds",
    )
    parser.add_argument(
        "--no-server",
        action="store_true",
        help="Run collection, debouncer, and syncing loop without starting the HTTP/SSE server",
    )
    parser.add_argument(
        "--no-notifications",
        action="store_true",
        help="Disable native desktop notifications",
    )
    parser.add_argument(
        "--clean-cache-now",
        action="store_true",
        help="Execute an immediate cache and log cleaner pass and exit",
    )
    parser.add_argument(
        "--test-notification",
        action="store_true",
        help="Send a test notification via osascript and exit",
    )
    parser.add_argument(
        "--single-run",
        "--once",
        dest="single_run",
        action="store_true",
        help="Collect a single telemetry snapshot, output JSON to stdout, and exit",
    )
    parser.add_argument(
        "-v",
        "--verbose",
        action="store_true",
        help="Enable verbose debug logging",
    )
    return parser


def run_single_snapshot(debouncer: NotificationDebouncer, cleaner: CacheCleaner) -> dict[str, Any]:
    """Capture and format a single comprehensive telemetry snapshot."""
    snapshot = collect_all_telemetry()
    battery_info = snapshot.get("battery", {})
    alerts = debouncer.evaluate(battery_info, now=snapshot.get("timestamp"))
    snapshot["alerts"] = alerts
    snapshot["cache_cleaner"] = cleaner.get_summary()
    return snapshot


def main(argv: list[str] | None = None) -> int:
    """Main CLI execution flow for daemon lifecycle."""
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    log_level = logging.DEBUG if args.verbose else logging.INFO
    logging.basicConfig(
        level=log_level,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    cleaner = CacheCleaner()
    debouncer = NotificationDebouncer(enable_notifications=not args.no_notifications)

    # 1. Immediate Diagnostic Operations
    if args.test_notification:
        logger.info("Sending diagnostic test notification...")
        success = send_macos_notification(
            message="macOS Telemetry Hub notification system is operational.",
            subtitle="Diagnostic Test",
        )
        if success:
            logger.info("Test notification dispatched successfully.")
            return 0
        logger.error("Failed to dispatch test notification.")
        return 1

    if args.clean_cache_now:
        logger.info("Executing immediate cache cleaner pass...")
        result = cleaner.clean(force=True)
        print(json.dumps(result, indent=2))
        return 0

    if args.single_run:
        snapshot = run_single_snapshot(debouncer, cleaner)
        print(json.dumps(snapshot, indent=2))
        return 0

    # 2. Daemon Long-Running Execution
    logger.info("Starting macOS Telemetry Daemon...")
    broadcaster = TelemetryBroadcaster()
    supabase_syncer = SupabaseSyncer()

    import threading

    shutdown_event = threading.Event()

    def handle_signal(signum: int, frame: Any) -> None:
        signame = signal.Signals(signum).name if hasattr(signal, "Signals") else str(signum)
        logger.info("Received termination signal %s. Shutting down...", signame)
        shutdown_event.set()

    signal.signal(signal.SIGINT, handle_signal)
    signal.signal(signal.SIGTERM, handle_signal)

    server = None
    if not args.no_server:
        try:
            server = create_server(
                host=args.host,
                port=args.port,
                broadcaster=broadcaster,
                shutdown_event=shutdown_event,
            )
            start_server_in_thread(server)
            logger.info(
                "Telemetry bridge server active at http://%s:%d "
                "(SSE: /api/telemetry, Status: /api/status)",
                args.host,
                args.port,
            )
        except Exception as exc:
            logger.error("Failed to start HTTP server on %s:%d: %s", args.host, args.port, exc)
            return 1

    last_clean_check = 0.0
    clean_check_interval = 3600.0  # Periodic cleaner evaluation every 1 hour

    try:
        while not shutdown_event.is_set():
            now = time.time()
            try:
                metrics = collect_all_telemetry()
                battery_info = metrics.get("battery", {})
                alerts = debouncer.evaluate(battery_info, now=metrics.get("timestamp", now))
                metrics["alerts"] = alerts

                if now - last_clean_check >= clean_check_interval:
                    cleaner.clean(force=False, current_time=now)
                    last_clean_check = now

                metrics["cache_cleaner"] = cleaner.get_summary()

                broadcaster.broadcast(metrics)
                supabase_syncer.sync_snapshot(metrics)

            except Exception as exc:
                logger.error("Error during telemetry polling tick: %s", exc, exc_info=True)

            shutdown_event.wait(timeout=args.interval)

    finally:
        logger.info("Shutting down telemetry daemon resources...")
        if server is not None:
            try:
                server.shutdown()
                server.server_close()
            except Exception as exc:
                logger.debug("Error closing server: %s", exc)
        logger.info("macOS Telemetry Daemon stopped.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
