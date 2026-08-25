"""Filesystem storage usage collector via os.statvfs."""

import logging
import os
from typing import Any

logger = logging.getLogger(__name__)


def collect_disk(mount_point: str = "/") -> dict[str, Any]:
    """Calculate capacity, used space, free space, and usage
    percent for a mount point.
    """
    try:
        st = os.statvfs(mount_point)
        # f_frsize is fragment size, f_blocks is total data blocks
        # f_bavail is free blocks available to unprivileged users
        total_bytes = st.f_blocks * st.f_frsize
        free_bytes = st.f_bavail * st.f_frsize
        used_bytes = max(0, total_bytes - free_bytes)

        total_gb = round(total_bytes / (1024**3), 2)
        free_gb = round(free_bytes / (1024**3), 2)
        used_gb = round(used_bytes / (1024**3), 2)

        used_percent = round((used_bytes / total_bytes) * 100.0, 1) if total_bytes > 0 else 0.0

        return {
            "mount": mount_point,
            "total_gb": total_gb,
            "used_gb": used_gb,
            "free_gb": free_gb,
            "used_percent": min(100.0, max(0.0, used_percent)),
        }
    except (OSError, ValueError) as exc:
        logger.debug("Error querying statvfs for %s: %s", mount_point, exc)
        return {
            "mount": mount_point,
            "total_gb": 0.0,
            "used_gb": 0.0,
            "free_gb": 0.0,
            "used_percent": 0.0,
        }


# Alias for backward and test runner compatibility
collect_disk_metrics = collect_disk
