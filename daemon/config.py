"""Configuration settings and constants for macOS Telemetry Daemon."""

import os

# HTTP Server Defaults
DEFAULT_HOST: str = os.getenv("TELEMETRY_HOST", "127.0.0.1")
DEFAULT_PORT: int = int(os.getenv("TELEMETRY_PORT", "7788"))
DEFAULT_POLL_INTERVAL_SECONDS: float = float(os.getenv("TELEMETRY_POLL_INTERVAL", "1.0"))

# Cache Cleaner Configuration
# Trigger cleanup when total size exceeds 5 GB (5,368,709,120 bytes)
CACHE_THRESHOLD_BYTES: int = 5 * 1024 * 1024 * 1024
# Purge candidate files with access time older than 7 days (604,800 seconds)
CACHE_ATIME_THRESHOLD_SECONDS: int = 7 * 24 * 60 * 60

# Default cache and log directories scanned
DEFAULT_CACHE_DIRS: tuple[str, ...] = (
    os.path.expanduser("~/Library/Caches"),
    os.path.expanduser("~/Library/Logs"),
)

# Debouncer / Alert Configuration
# 15-minute cooldown (900 seconds) per alert type
DEBOUNCE_COOLDOWN_SECONDS: float = 900.0

# Battery Thresholds
BATTERY_HIGH_THRESHOLD: float = 80.0
BATTERY_LOW_THRESHOLD: float = 20.0

# Alert Event Types
ALERT_BATTERY_HIGH_CHARGING: str = "BATTERY_HIGH_CHARGING"
ALERT_BATTERY_LOW_DISCHARGING: str = "BATTERY_LOW_DISCHARGING"

# Notification Constants
NOTIFICATION_TITLE: str = "macOS Telemetry Hub"
NOTIFICATION_SOUND: str = "default"

# LaunchAgent Configuration
LAUNCHD_LABEL: str = "com.user.telemetryd"
DEFAULT_STDOUT_LOG: str = os.path.expanduser("~/Library/Logs/telemetryd.stdout.log")
DEFAULT_STDERR_LOG: str = os.path.expanduser("~/Library/Logs/telemetryd.stderr.log")


def get_cache_dirs() -> list[str]:
    """Return configured cache directories, respecting TELEMETRY_CACHE_DIRS override if present."""
    custom_dirs = os.getenv("TELEMETRY_CACHE_DIRS")
    if custom_dirs:
        return [os.path.expanduser(d.strip()) for d in custom_dirs.split(":") if d.strip()]
    return list(DEFAULT_CACHE_DIRS)
