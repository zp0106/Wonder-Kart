"""Use an existing lab/dist to exercise deployment without rebuilding or publishing."""
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.dont_write_bytecode = True
import release


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(dir=release.REPO.parent)
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.source = self.root / "dist"
        self.site = self.root / "test"
        shutil.copytree(release.LAB / "dist", self.source)
        self.css = self.source / "style.css"

    def stage(self):
        return release.deploy(self.root, "stage", self.source, release.manifest(self.source))

    def edit(self):
        with self.css.open("ab") as file:
            file.write(b"\n/* second test snapshot */")

    def test_redeploy_and_manual_rollback(self):
        first = self.stage()
        self.edit()
        second = self.stage()
        self.assertNotEqual(first, second)
        self.assertEqual(second, self.stage())
        self.assertEqual(first, release.deploy(self.root, "rollback"))
        self.assertEqual(first, release.deploy(self.root, "health"))
        self.assertFalse((self.root / "production").exists())

    def test_failed_http_check_restores_old_snapshot(self):
        first = self.stage()
        self.edit()
        probe = release.health

        def damage(current, hashes):
            (current / "style.css").write_bytes(b"changed on host")
            probe(current, hashes)

        with patch.object(release, "health", damage):
            with self.assertRaisesRegex(ValueError, "HTTP check failed"):
                self.stage()
        self.assertEqual(first, release.deploy(self.root, "health"))

    def test_initial_failure_leaves_no_live_link(self):
        with patch.object(release, "health", side_effect=TimeoutError):
            with self.assertRaises(TimeoutError):
                self.stage()
        self.assertFalse((self.site / "current").is_symlink())

    def test_changed_artifacts_block_switch(self):
        old = release.manifest(self.source)
        self.edit()
        with self.assertRaisesRegex(ValueError, "Build changed"):
            release.deploy(self.root, "stage", self.source, old)

    def test_filter_rejects_unexpected_files_and_symlinks(self):
        extra = self.source / ".env"
        extra.touch()
        with self.assertRaises(ValueError):
            self.stage()
        extra.unlink()
        self.css.unlink()
        self.css.symlink_to("app.js")
        with self.assertRaises(ValueError):
            self.stage()

    def test_pairing_bootstrap_and_assets_are_versioned(self):
        link = self.source / "verified-link.js"
        with link.open("ab") as f:
            f.write(b"\n/* invalid cache key */")
        with self.assertRaisesRegex(ValueError, "Stale or missing"):
            release.manifest(self.source)
        link.unlink()
        with self.assertRaisesRegex(ValueError, "Missing pairing"):
            release.manifest(self.source)

    def test_packaged_chunks_are_reachable_and_complete(self):
        extra=self.source / "wk-AAAAAAAA.mp3"
        self.assertFalse(extra.exists())
        extra.write_bytes(b"orphan")
        with self.assertRaisesRegex(ValueError, "Unreferenced"):
            self.stage()
        extra.unlink()
        next(self.source.glob("wk-*.mp3")).unlink()
        with self.assertRaisesRegex(ValueError, "Missing chunk"):
            self.stage()

    def test_filter_rejects_size_and_credentials(self):
        with self.css.open("wb") as file:
            file.truncate(release.LIMIT + 1)
        with self.assertRaisesRegex(ValueError, "size"):
            self.stage()
        self.css.write_text('api_key = "dummy-fixture"')
        with self.assertRaisesRegex(ValueError, "Potential secret") as error:
            self.stage()
        self.assertNotIn("dummy-fixture", str(error.exception))

    def test_damaged_history_cannot_replace_working_snapshot(self):
        self.stage()
        self.edit()
        second = self.stage()
        (self.site / "previous" / "app.js").write_bytes(b"damaged")
        with self.assertRaisesRegex(ValueError, "Damaged snapshot"):
            release.deploy(self.root, "rollback")
        self.assertEqual(second, release.deploy(self.root, "health"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
