"""RAM and Mach Virtual Memory statistics collector."""

import logging
import os
import platform
import re
import subprocess
from typing import Any

logger = logging.getLogger(__name__)

VM_STAT_LINE_REGEX = re.compile(r"^(.*?):\s+(\d+)\.?")
PAGE_SIZE_HEADER_REGEX = re.compile(r"page size of (\d+) bytes", re.IGNORECASE)


def get_system_page_size() -> int:
    """Determine dynamic Mach virtual memory page size (16KB on Apple Silicon, 4KB on Intel)."""
    try:
        page_size = os.sysconf("SC_PAGE_SIZE")
        if isinstance(page_size, int) and page_size > 0:
            return page_size
    except (AttributeError, ValueError, OSError):
        pass

    # Fallback based on architecture
    if platform.machine().startswith("arm"):
        return 16384
    return 4096


def get_total_memory_bytes() -> int:
    """Read total physical RAM bytes via sysctl hw.memsize."""
    try:
        proc = subprocess.run(
            ["sysctl", "-n", "hw.memsize"],
            capture_output=True,
            text=True,
            check=False,
            timeout=2.0,
        )
        if proc.returncode == 0 and proc.stdout.strip().isdigit():
            return int(proc.stdout.strip())
    except (subprocess.SubprocessError, OSError, ValueError) as exc:
        logger.debug("sysctl -n hw.memsize failed: %s", exc)
    return 16 * (1024**3)  # Default fallback 16 GB


def parse_vm_stat_output(output: str, page_size: int, total_bytes: int) -> dict[str, Any]:
    """Parse output from vm_stat and compute standardized memory telemetry."""
    # Check if page size is declared in the vm_stat header
    header_match = PAGE_SIZE_HEADER_REGEX.search(output)
    if header_match:
        effective_page_size = int(header_match.group(1))
    else:
        effective_page_size = page_size

    pages: dict[str, int] = {}
    for line in output.splitlines():
        match = VM_STAT_LINE_REGEX.match(line.strip())
        if match:
            key = match.group(1).strip()
            val = int(match.group(2))
            pages[key] = val

    free_pages = pages.get("Pages free", 0) + pages.get("Pages speculative", 0)
    active_pages = pages.get("Pages active", 0)
    inactive_pages = pages.get("Pages inactive", 0)
    wired_pages = pages.get("Pages wired down", 0)
    compressed_pages = pages.get("Pages occupied by compressor", 0)
    purgeable_pages = pages.get("Pages purgeable", 0)

    total_gb = round(total_bytes / (1024**3), 2)
    free_gb = round((free_pages * effective_page_size) / (1024**3), 2)
    active_gb = round((active_pages * effective_page_size) / (1024**3), 2)
    inactive_gb = round((inactive_pages * effective_page_size) / (1024**3), 2)
    wired_gb = round((wired_pages * effective_page_size) / (1024**3), 2)
    compressed_gb = round((compressed_pages * effective_page_size) / (1024**3), 2)
    purgeable_gb = round((purgeable_pages * effective_page_size) / (1024**3), 2)

    used_gb = round(max(0.0, total_gb - free_gb), 2)
    used_pct = round((used_gb / total_gb) * 100.0, 1) if total_gb > 0 else 0.0

    return {
        "total_gb": total_gb,
        "used_gb": used_gb,
        "free_gb": free_gb,
        "active_gb": active_gb,
        "inactive_gb": inactive_gb,
        "wired_gb": wired_gb,
        "compressed_gb": compressed_gb,
        "purgeable_gb": purgeable_gb,
        "used_percent": min(100.0, max(0.0, used_pct)),
        "page_size_bytes": effective_page_size,
    }


def collect_memory() -> dict[str, Any]:
    """Collect memory statistics using vm_stat and sysctl."""
    page_size = get_system_page_size()
    total_bytes = get_total_memory_bytes()

    try:
        proc = subprocess.run(
            ["vm_stat"],
            capture_output=True,
            text=True,
            check=False,
            timeout=3.0,
        )
        if proc.returncode == 0 and proc.stdout:
            return parse_vm_stat_output(proc.stdout, page_size, total_bytes)
    except (subprocess.SubprocessError, OSError, ValueError) as exc:
        logger.debug("Error running vm_stat: %s", exc)

    total_gb = round(total_bytes / (1024**3), 2)
    return {
        "total_gb": total_gb,
        "used_gb": 0.0,
        "free_gb": total_gb,
        "active_gb": 0.0,
        "inactive_gb": 0.0,
        "wired_gb": 0.0,
        "compressed_gb": 0.0,
        "purgeable_gb": 0.0,
        "used_percent": 0.0,
        "page_size_bytes": page_size,
    }


# Alias for backward and test runner compatibility
collect_memory_metrics = collect_memory
