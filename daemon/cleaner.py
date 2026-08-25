"""Automated Cache and Log Cleaner with safety guarantees and 5GB/7-day threshold enforcement."""

import logging
import os
import time
from typing import Any

from daemon.config import (
    CACHE_ATIME_THRESHOLD_SECONDS,
    CACHE_THRESHOLD_BYTES,
    get_cache_dirs,
)

logger = logging.getLogger(__name__)


def run_cache_cleaner(
    target_dirs: list[str] | None = None,
    size_threshold_bytes: int = CACHE_THRESHOLD_BYTES,
    max_age_days: float = 7.0,
    dry_run: bool = False,
    current_time: float | None = None,
) -> dict[str, Any]:
    """Execute cache and log cleaner scan and purge pass."""
    targets = target_dirs if target_dirs is not None else get_cache_dirs()
    max_age_seconds = int(max_age_days * 86400)
    now = current_time if current_time is not None else time.time()

    # Scan total size first
    total_bytes = 0
    candidate_files: list[tuple[str, int, float]] = []
    skipped_count = 0
    locked_count = 0

    for d in targets:
        if not os.path.exists(d):
            continue

        try:
            for root, _, files in os.walk(d, followlinks=False):
                for fname in files:
                    fpath = os.path.join(root, fname)
                    if os.path.islink(fpath):
                        skipped_count += 1
                        continue
                    try:
                        st = os.stat(fpath, follow_symlinks=False)
                        sz = st.st_size
                        total_bytes += sz
                        effective_time = max(st.st_atime, st.st_mtime)
                        candidate_files.append((fpath, sz, effective_time))
                    except (PermissionError, OSError, FileNotFoundError):
                        locked_count += 1
                        continue
        except (PermissionError, OSError) as exc:
            logger.debug("Permission error scanning %s: %s", d, exc)

    freed_bytes = 0
    deleted_count = 0
    triggered = total_bytes > size_threshold_bytes

    if triggered and not dry_run:
        for fpath, sz, eff_time in candidate_files:
            age = now - eff_time
            if age > max_age_seconds:
                try:
                    os.remove(fpath)
                    freed_bytes += sz
                    deleted_count += 1
                except (PermissionError, OSError) as exc:
                    logger.debug("Skipping locked/protected file %s: %s", fpath, exc)
                    locked_count += 1
                    skipped_count += 1
            else:
                skipped_count += 1

    return {
        "freed_bytes": freed_bytes,
        "deleted_count": deleted_count,
        "skipped_count": skipped_count,
        "locked_count": locked_count,
        "total_size_before": total_bytes,
        "triggered": triggered,
    }


class CacheCleaner:
    """Safe cache and log directory scanner and cleaner class."""

    def __init__(
        self,
        target_dirs: list[str] | None = None,
        threshold_bytes: int = CACHE_THRESHOLD_BYTES,
        max_age_seconds: int = CACHE_ATIME_THRESHOLD_SECONDS,
    ) -> None:
        self.target_dirs = target_dirs if target_dirs is not None else get_cache_dirs()
        self.threshold_bytes = threshold_bytes
        self.max_age_seconds = max_age_seconds
        self.last_cleaned_at: float | None = None
        self.last_cleaned_bytes: int = 0
        self.status: str = "idle"

    def scan(self) -> dict[str, Any]:
        """Scan target directories and calculate total cleanable storage footprint."""
        cache_size = 0
        log_size = 0
        total_files = 0

        for d in self.target_dirs:
            if not os.path.exists(d):
                continue

            is_log_dir = "log" in d.lower()
            dir_size = 0

            try:
                for root, _, files in os.walk(d, followlinks=False):
                    for fname in files:
                        fpath = os.path.join(root, fname)
                        if os.path.islink(fpath):
                            continue
                        try:
                            st = os.stat(fpath, follow_symlinks=False)
                            sz = st.st_size
                            dir_size += sz
                            total_files += 1
                        except (PermissionError, OSError, FileNotFoundError):
                            continue
            except (PermissionError, OSError) as exc:
                logger.debug("Permission error scanning %s: %s", d, exc)

            if is_log_dir:
                log_size += dir_size
            else:
                cache_size += dir_size

        total_bytes = cache_size + log_size

        return {
            "cache_size_bytes": cache_size,
            "log_size_bytes": log_size,
            "total_cleanable_bytes": total_bytes,
            "total_files": total_files,
            "threshold_bytes": self.threshold_bytes,
            "status": self.status,
            "last_cleaned_at": self.last_cleaned_at,
            "last_cleaned_bytes": self.last_cleaned_bytes,
        }

    def clean(
        self,
        force: bool = False,
        current_time: float | None = None,
    ) -> dict[str, Any]:
        """Execute automated purge of qualifying stale files if total size exceeds 5 GB."""
        now = current_time if current_time is not None else time.time()
        self.status = "cleaning"

        result = run_cache_cleaner(
            target_dirs=self.target_dirs,
            size_threshold_bytes=0 if force else self.threshold_bytes,
            max_age_days=self.max_age_seconds / 86400.0,
            dry_run=False,
            current_time=now,
        )

        if result["triggered"] or force:
            self.last_cleaned_at = now
            self.last_cleaned_bytes = result["freed_bytes"]

        self.status = "idle"

        return {
            "cleaned_bytes": result["freed_bytes"],
            "deleted_count": result["deleted_count"],
            "skipped_count": result["skipped_count"],
            "locked_count": result["locked_count"],
            "triggered": result["triggered"] or force,
            "total_size_before": result["total_size_before"],
            "last_cleaned_at": self.last_cleaned_at,
            "last_cleaned_bytes": self.last_cleaned_bytes,
            "status": self.status,
        }

    def get_summary(self) -> dict[str, Any]:
        """Return standardized cache_cleaner dict conforming to PROJECT.md interface contract."""
        scan_res = self.scan()
        return {
            "cache_size_bytes": scan_res["cache_size_bytes"],
            "log_size_bytes": scan_res["log_size_bytes"],
            "total_cleanable_bytes": scan_res["total_cleanable_bytes"],
            "threshold_bytes": self.threshold_bytes,
            "status": self.status,
            "last_cleaned_at": self.last_cleaned_at,
            "last_cleaned_bytes": self.last_cleaned_bytes,
        }


# Global cleaner instance
_DEFAULT_CLEANER = CacheCleaner()


def scan_cleaner() -> dict[str, Any]:
    """Scan default cache and log directories."""
    return _DEFAULT_CLEANER.scan()


def run_cleaner(force: bool = False) -> dict[str, Any]:
    """Run cleaner pass."""
    return _DEFAULT_CLEANER.clean(force=force)


def get_cleaner_status() -> dict[str, Any]:
    """Get standardized cleaner summary."""
    return _DEFAULT_CLEANER.get_summary()
