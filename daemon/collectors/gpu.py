"""GPU utilization, core count, and memory allocation collector via Apple Silicon IOAccelerator."""

import logging
import plistlib
import subprocess
from typing import Any

logger = logging.getLogger(__name__)

EMPTY_GPU_PAYLOAD: dict[str, Any] = {
    "model": "Integrated / Virtual GPU",
    "core_count": 0,
    "utilization_percent": 0.0,
    "memory_in_use_bytes": 0,
    "memory_allocated_bytes": 0,
}


def _clean_string(val: Any) -> str:
    """Decode raw bytes or sanitize string."""
    if isinstance(val, bytes):
        return val.decode("utf-8", errors="replace").rstrip("\x00").strip()
    if isinstance(val, str):
        return val.rstrip("\x00").strip()
    return str(val) if val is not None else ""


def parse_gpu_plist(raw_bytes: bytes) -> dict[str, Any]:
    """Parse XML plist bytes from ioreg IOAccelerator and extract GPU metrics."""
    if not raw_bytes or not raw_bytes.strip():
        return dict(EMPTY_GPU_PAYLOAD)

    try:
        data = plistlib.loads(raw_bytes)
    except (plistlib.InvalidFileException, ValueError, TypeError, Exception) as exc:
        logger.debug("Failed to parse GPU plist: %s", exc)
        return dict(EMPTY_GPU_PAYLOAD)

    entries = data if isinstance(data, list) else [data] if isinstance(data, dict) else []
    if not entries:
        return dict(EMPTY_GPU_PAYLOAD)

    # Find the accelerator entry with PerformanceStatistics or highest core count
    target = None
    for item in entries:
        if isinstance(item, dict) and ("PerformanceStatistics" in item or "gpu-core-count" in item):
            target = item
            break
    if not target and isinstance(entries[0], dict):
        target = entries[0]

    if not target:
        return dict(EMPTY_GPU_PAYLOAD)

    # Model name
    raw_model = target.get("model") or target.get("IOName") or target.get("CFBundleName")
    model_str = _clean_string(raw_model) if raw_model else "Apple Silicon GPU"

    # Core count
    try:
        core_count = int(
            target.get("gpu-core-count")
            or target.get("CoreCount")
            or target.get("gpu-core-count-total")
            or 0
        )
    except (ValueError, TypeError):
        core_count = 0

    # Performance stats
    perf = target.get("PerformanceStatistics", {})
    if not isinstance(perf, dict):
        perf = {}

    device_util = perf.get("Device Utilization %")
    renderer_util = perf.get("Renderer Utilization %")
    tiler_util = perf.get("Tiler Utilization %")

    utilization = 0.0
    if device_util is not None:
        utilization = float(device_util)
    elif renderer_util is not None:
        utilization = float(renderer_util)
    elif tiler_util is not None:
        utilization = float(tiler_util)

    utilization = max(0.0, min(100.0, round(utilization, 1)))

    in_use_mem = int(
        perf.get("In use system memory") or perf.get("In use system memory (driver)") or 0
    )
    alloc_mem = int(perf.get("Alloc system memory") or perf.get("Allocated PB Size") or 0)

    return {
        "model": model_str,
        "core_count": core_count,
        "utilization_percent": utilization,
        "memory_in_use_bytes": in_use_mem,
        "memory_allocated_bytes": alloc_mem,
    }


def collect_gpu() -> dict[str, Any]:
    """Collect Apple Silicon GPU telemetry via ioreg IOAccelerator."""
    # Try IOAccelerator first, fallback to AGXAccelerator / AppleARMIODevice
    for class_name in ("IOAccelerator", "AGXAccelerator", "AppleARMIODevice"):
        try:
            proc = subprocess.run(
                ["ioreg", "-r", "-c", class_name, "-a"],
                capture_output=True,
                check=False,
                timeout=3.0,
            )
            if proc.returncode == 0 and proc.stdout and proc.stdout.strip():
                parsed = parse_gpu_plist(proc.stdout)
                if parsed["core_count"] > 0 or parsed["memory_allocated_bytes"] > 0:
                    return parsed
        except (subprocess.SubprocessError, OSError, ValueError) as exc:
            logger.debug("Error querying %s: %s", class_name, exc)

    return dict(EMPTY_GPU_PAYLOAD)


# Alias for backward and test runner compatibility
collect_gpu_metrics = collect_gpu
