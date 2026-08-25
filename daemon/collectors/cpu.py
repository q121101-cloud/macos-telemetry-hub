"""CPU topology, core architecture, and real-time utilization collector."""

import logging
import os
import platform
import re
import subprocess
from typing import Any

logger = logging.getLogger(__name__)

CPU_USAGE_REGEX = re.compile(
    r"CPU usage:\s*([\d\.]+)%\s*user,\s*([\d\.]+)%\s*sys,\s*([\d\.]+)%\s*idle",
    re.IGNORECASE,
)


def _get_sysctl_value(key: str) -> str:
    """Retrieve string output from sysctl -n <key>."""
    try:
        proc = subprocess.run(
            ["sysctl", "-n", key],
            capture_output=True,
            text=True,
            check=False,
            timeout=2.0,
        )
        if proc.returncode == 0:
            return proc.stdout.strip()
    except (subprocess.SubprocessError, OSError, ValueError) as exc:
        logger.debug("sysctl -n %s failed: %s", key, exc)
    return ""


def get_cpu_info() -> dict[str, Any]:
    """Extract hardware CPU topology (brand, core counts, P/E distribution)."""
    brand = _get_sysctl_value("machdep.cpu.brand_string")
    if not brand:
        brand = platform.processor() or "Apple Silicon"

    total_cores_str = _get_sysctl_value("hw.ncpu")
    total_cores = int(total_cores_str) if total_cores_str.isdigit() else os.cpu_count() or 1

    p_cores_str = _get_sysctl_value("hw.perflevel0.logicalcpu")
    e_cores_str = _get_sysctl_value("hw.perflevel1.logicalcpu")

    p_cores = int(p_cores_str) if p_cores_str.isdigit() else 0
    e_cores = int(e_cores_str) if e_cores_str.isdigit() else 0

    if p_cores == 0 and e_cores == 0:
        p_cores = total_cores
        e_cores = 0

    return {
        "brand": brand,
        "total_cores": total_cores,
        "p_cores": p_cores,
        "e_cores": e_cores,
    }


def parse_top_output(output: str) -> dict[str, float]:
    """Parse user, system, and idle percentages from top -l 1 output."""
    match = CPU_USAGE_REGEX.search(output)
    if match:
        user = float(match.group(1))
        sys_pct = float(match.group(2))
        idle = float(match.group(3))
        total_used = round(user + sys_pct, 1)
        return {
            "user_percent": user,
            "sys_percent": sys_pct,
            "idle_percent": idle,
            "total_used_percent": total_used,
        }
    return {
        "user_percent": 0.0,
        "sys_percent": 0.0,
        "idle_percent": 100.0,
        "total_used_percent": 0.0,
    }


def collect_cpu() -> dict[str, Any]:
    """Collect full CPU metrics including topology, usage percentages, and load averages."""
    info = get_cpu_info()

    # Load average from os.getloadavg()
    try:
        raw_load = os.getloadavg()
        load_avg: list[float] = [round(x, 2) for x in raw_load]
    except (AttributeError, OSError):
        load_avg = [0.0, 0.0, 0.0]

    # Real-time usage from top -l 1 -n 0 -s 0
    usage = {
        "user_percent": 0.0,
        "sys_percent": 0.0,
        "idle_percent": 100.0,
        "total_used_percent": 0.0,
    }
    try:
        proc = subprocess.run(
            ["top", "-l", "1", "-n", "0", "-s", "0"],
            capture_output=True,
            text=True,
            check=False,
            timeout=3.0,
        )
        if proc.returncode == 0 and proc.stdout:
            usage = parse_top_output(proc.stdout)
    except (subprocess.SubprocessError, OSError, ValueError) as exc:
        logger.debug("Error running top command: %s", exc)

    return {
        "brand": info["brand"],
        "total_cores": info["total_cores"],
        "p_cores": info["p_cores"],
        "e_cores": info["e_cores"],
        "user_percent": usage["user_percent"],
        "sys_percent": usage["sys_percent"],
        "idle_percent": usage["idle_percent"],
        "total_used_percent": usage["total_used_percent"],
        "load_avg": load_avg,
    }


# Alias for backward and test runner compatibility
collect_cpu_metrics = collect_cpu
