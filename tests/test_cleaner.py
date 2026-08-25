"""Unit tests for cache and log cleaner subsystem.

Covers 5 GB threshold activation, 7-day atime cutoff, symlink safety, and
permission/locked file exception handling.
"""

import os
import sys
import tempfile
import time
import unittest
from pathlib import Path

# Ensure project root is in sys.path
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))


class TestCacheCleaner(unittest.TestCase):
    """Test cache and log cleaning rules, thresholds, and safety gates."""

    def setUp(self):
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.cache_dir = Path(self.tmp_dir.name) / "Caches"
        self.logs_dir = Path(self.tmp_dir.name) / "Logs"
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.logs_dir.mkdir(parents=True, exist_ok=True)

    def tearDown(self):
        self.tmp_dir.cleanup()

    def _create_sparse_file(self, path: Path, size_bytes: int, age_days: float) -> Path:
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "wb") as f:
            f.truncate(size_bytes)
        access_time = time.time() - (age_days * 86400)
        os.utime(path, (access_time, access_time))
        return path

    def test_under_5gb_threshold_does_not_delete(self):
        from daemon.cleaner import CacheCleaner

        # Total size = 2 GB (< 5 GB threshold)
        old_file = self._create_sparse_file(
            self.cache_dir / "old.cache", 1 * 1024**3, age_days=10.0
        )
        recent_file = self._create_sparse_file(
            self.cache_dir / "recent.cache", 1 * 1024**3, age_days=2.0
        )

        cleaner = CacheCleaner(
            target_dirs=[str(self.cache_dir), str(self.logs_dir)],
            threshold_bytes=5 * 1024**3,
            max_age_seconds=int(7.0 * 86400),
        )
        result = cleaner.clean()

        self.assertEqual(result["cleaned_bytes"], 0)
        self.assertEqual(result["deleted_count"], 0)
        self.assertFalse(result["triggered"])
        self.assertTrue(old_file.exists(), "Old file was deleted even though total cache < 5 GB!")
        self.assertTrue(recent_file.exists(), "Recent file was unexpectedly deleted!")

    def test_over_5gb_threshold_deletes_only_files_older_than_7_days(self):
        from daemon.cleaner import CacheCleaner

        # Total size = 6 GB (> 5 GB threshold)
        # File 1: 3 GB, 2 days old (<= 7 days) -> Keep
        recent_file = self._create_sparse_file(
            self.cache_dir / "recent.cache", 3 * 1024**3, age_days=2.0
        )
        # File 2: 3 GB, 12 days old (> 7 days) -> Delete
        old_file = self._create_sparse_file(self.logs_dir / "old.log", 3 * 1024**3, age_days=12.0)

        cleaner = CacheCleaner(
            target_dirs=[str(self.cache_dir), str(self.logs_dir)],
            threshold_bytes=5 * 1024**3,
            max_age_seconds=int(7.0 * 86400),
        )
        result = cleaner.clean()

        self.assertGreaterEqual(result["cleaned_bytes"], 3 * 1024**3)
        self.assertEqual(result["deleted_count"], 1)
        self.assertTrue(result["triggered"])
        self.assertTrue(recent_file.exists(), "Recent file was wrongly deleted!")
        self.assertFalse(old_file.exists(), "Old file was NOT deleted when cache > 5 GB!")

    def test_symlinks_are_never_deleted_or_followed(self):
        from daemon.cleaner import CacheCleaner

        # Target file outside cache
        outside_file = Path(self.tmp_dir.name) / "external_target.txt"
        outside_file.write_text("critical data")

        # Symlink inside cache pointing outside
        symlink = self.cache_dir / "external_symlink"
        symlink.symlink_to(outside_file)

        # Create old file to push total over threshold
        self._create_sparse_file(self.cache_dir / "bulk.cache", 6 * 1024**3, age_days=10.0)

        cleaner = CacheCleaner(
            target_dirs=[str(self.cache_dir)],
            threshold_bytes=5 * 1024**3,
            max_age_seconds=int(7.0 * 86400),
        )
        _ = cleaner.clean()

        self.assertTrue(outside_file.exists(), "External file pointed by symlink was touched!")
        self.assertTrue(symlink.exists() or symlink.is_symlink(), "Symlink was not handled safely!")

    def test_locked_and_permission_denied_files_are_skipped_cleanly(self):
        from daemon.cleaner import CacheCleaner

        # Total size = 6 GB (> 5 GB threshold)
        _locked_file = self._create_sparse_file(
            self.cache_dir / "locked.db", 3 * 1024**3, age_days=10.0
        )
        deletable_file = self._create_sparse_file(
            self.cache_dir / "deletable.cache", 3 * 1024**3, age_days=10.0
        )

        # Make locked_file read-only or remove write perms from its parent subfolder
        subfolder = self.cache_dir / "protected"
        subfolder.mkdir(exist_ok=True)
        _protected_file = self._create_sparse_file(
            subfolder / "protected.log", 3 * 1024**3, age_days=10.0
        )

        cleaner = CacheCleaner(
            target_dirs=[str(self.cache_dir)],
            threshold_bytes=5 * 1024**3,
            max_age_seconds=int(7.0 * 86400),
        )

        # Remove write permission on subfolder to cause deletion error
        try:
            os.chmod(subfolder, 0o555)
            result = cleaner.clean()
            self.assertFalse(deletable_file.exists(), "Deletable file was not removed!")
            self.assertGreaterEqual(result["locked_count"] + result["skipped_count"], 1)
        finally:
            os.chmod(subfolder, 0o755)

    def test_nonexistent_and_empty_directories(self):
        from daemon.cleaner import CacheCleaner

        nonexistent = str(Path(self.tmp_dir.name) / "does_not_exist")
        cleaner = CacheCleaner(
            target_dirs=[nonexistent],
            threshold_bytes=5 * 1024**3,
            max_age_seconds=int(7.0 * 86400),
        )
        result = cleaner.clean()
        self.assertEqual(result["cleaned_bytes"], 0)
        self.assertEqual(result["deleted_count"], 0)


if __name__ == "__main__":
    unittest.main()
