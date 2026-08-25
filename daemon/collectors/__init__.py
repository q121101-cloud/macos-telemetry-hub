"""macOS Telemetry Collectors Suite."""

import logging
import platform
import re
import socket
import subprocess
import time
from typing import Any

from daemon.collectors.battery import (
    collect_battery,
    collect_battery_metrics,
    parse_battery_plist,
)
from daemon.collectors.cpu import (
    collect_cpu,
    collect_cpu_metrics,
    get_cpu_info,
    parse_top_output,
)
from daemon.collectors.disk import (
    collect_disk,
    collect_disk_metrics,
)
from daemon.collectors.gpu import (
    collect_gpu,
    collect_gpu_metrics,
    parse_gpu_plist,
)
from daemon.collectors.memory import (
    collect_memory,
    collect_memory_metrics,
    get_system_page_size,
    get_total_memory_bytes,
    parse_vm_stat_output,
)
from daemon.collectors.network import (
    NetworkCollector,
    collect_network,
    collect_network_metrics,
    get_default_interface,
    parse_netstat_link_layers,
)

logger = logging.getLogger(__name__)


def get_host_info() -> dict[str, Any]:
    """Extract host system metadata including hostname, OS platform, chip, and uptime."""
    hostname = socket.gethostname()
    mac_ver = platform.mac_ver()[0]
    machine = platform.machine()
    platform_str = (
        f"macOS-{mac_ver}-{machine}" if mac_ver else f"Darwin-{platform.release()}-{machine}"
    )

    cpu_info = get_cpu_info()
    chip = cpu_info["brand"]

    uptime_seconds = 0.0
    try:
        proc = subprocess.run(
            ["sysctl", "-n", "kern.boottime"],
            capture_output=True,
            text=True,
            check=False,
            timeout=2.0,
        )
        if proc.returncode == 0 and proc.stdout:
            match = re.search(r"sec\s*=\s*(\d+)", proc.stdout)
            if match:
                boot_sec = int(match.group(1))
                uptime_seconds = round(time.time() - boot_sec, 1)
    except (subprocess.SubprocessError, OSError, ValueError) as exc:
        logger.debug("Error computing uptime via kern.boottime: %s", exc)

    if uptime_seconds <= 0.0:
        uptime_seconds = round(time.monotonic(), 1)

    return {
        "hostname": hostname,
        "platform": platform_str,
        "chip": chip,
        "uptime_seconds": uptime_seconds,
    }


def collect_all_telemetry() -> dict[str, Any]:
    """Collect full telemetry snapshot conforming to PROJECT.md interface contract."""
    now = time.time()
    return {
        "timestamp": now,
        "host": get_host_info(),
        "battery": collect_battery(),
        "cpu": collect_cpu(),
        "gpu": collect_gpu(),
        "memory": collect_memory(),
        "disk": collect_disk(),
        "network": collect_network(),
        "alerts": [],
    }


__all__ = [
    "NetworkCollector",
    "collect_all_telemetry",
    "collect_battery",
    "collect_battery_metrics",
    "collect_cpu",
    "collect_cpu_metrics",
    "collect_disk",
    "collect_disk_metrics",
    "collect_gpu",
    "collect_gpu_metrics",
    "collect_memory",
    "collect_memory_metrics",
    "collect_network",
    "collect_network_metrics",
    "get_cpu_info",
    "get_default_interface",
    "get_host_info",
    "get_system_page_size",
    "get_total_memory_bytes",
    "parse_battery_plist",
    "parse_gpu_plist",
    "parse_netstat_link_layers",
    "parse_top_output",
    "parse_vm_stat_output",
]
