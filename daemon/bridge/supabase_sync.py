"""Zero-dependency Supabase snapshot synchronizer using standard library urllib.request."""

import json
import logging
import os
import socket
import threading
import time
import urllib.error
import urllib.request
from typing import Any

logger = logging.getLogger("telemetryd.supabase")


class SupabaseSyncer:
    """Periodically pushes telemetry snapshots to Supabase PostgREST endpoint."""

    def __init__(
        self,
        supabase_url: str | None = None,
        supabase_key: str | None = None,
        device_id: str | None = None,
        device_name: str | None = None,
        sync_interval_secs: float = 5.0,
    ) -> None:
        raw_url = supabase_url if supabase_url is not None else os.getenv("SUPABASE_URL", "")
        self.supabase_url = raw_url.rstrip("/")

        self.supabase_key = (
            supabase_key
            if supabase_key is not None
            else (
                os.getenv("SUPABASE_KEY")
                or os.getenv("SUPABASE_SERVICE_ROLE_KEY")
                or os.getenv("SUPABASE_ANON_KEY")
                or ""
            )
        )

        hostname = socket.gethostname()
        self.device_id = (
            device_id
            if device_id is not None
            else os.getenv("SUPABASE_DEVICE_ID", hostname or "macbook-telemetry-node")
        )

        self.device_name = (
            device_name
            if device_name is not None
            else os.getenv("SUPABASE_DEVICE_NAME", f"{hostname} (macOS Telemetry Hub)")
        )

        env_interval = os.getenv("SUPABASE_SYNC_INTERVAL_SECS")
        self.sync_interval_secs = (
            float(env_interval) if env_interval is not None else sync_interval_secs
        )

        self.enabled = bool(self.supabase_url and self.supabase_key)
        self._lock = threading.Lock()
        self._last_sync_time: float = 0.0
        self._sync_count: int = 0
        self._error_count: int = 0

    def sync_snapshot(self, metrics: dict[str, Any], force: bool = False) -> bool:
        """Upload current telemetry snapshot to Supabase PostgREST table."""
        if not self.enabled:
            return False

        now = time.time()
        with self._lock:
            if not force and (now - self._last_sync_time < self.sync_interval_secs):
                return False

        endpoint = f"{self.supabase_url}/rest/v1/telemetry_snapshots"
        payload = {
            "device_id": self.device_id,
            "device_name": self.device_name,
            "metrics": metrics,
            "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now)),
        }
        body = json.dumps(payload).encode("utf-8")

        headers = {
            "apikey": self.supabase_key,
            "Authorization": f"Bearer {self.supabase_key}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=minimal",
        }

        try:
            req = urllib.request.Request(endpoint, data=body, headers=headers, method="POST")
            with urllib.request.urlopen(req, timeout=5.0) as resp:
                status_code = getattr(resp, "status", resp.getcode())
                if status_code in (200, 201, 204):
                    with self._lock:
                        self._last_sync_time = now
                        self._sync_count += 1
                    logger.debug(
                        "Successfully synced snapshot to Supabase (%s)",
                        self.device_id,
                    )
                    return True
        except urllib.error.HTTPError as exc:
            with self._lock:
                self._error_count += 1
            logger.warning("Supabase HTTP error %d: %s", exc.code, exc.reason)
        except urllib.error.URLError as exc:
            with self._lock:
                self._error_count += 1
            logger.warning("Supabase connection error: %s", exc.reason)
        except Exception as exc:
            with self._lock:
                self._error_count += 1
            logger.warning("Supabase sync unexpected error: %s", exc)

        return False

    def get_status(self) -> dict[str, Any]:
        """Return syncer configuration and synchronization statistics."""
        with self._lock:
            return {
                "enabled": self.enabled,
                "device_id": self.device_id,
                "device_name": self.device_name,
                "sync_interval_secs": self.sync_interval_secs,
                "last_sync_time": self._last_sync_time,
                "sync_count": self._sync_count,
                "error_count": self._error_count,
            }
