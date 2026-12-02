"""Regression checks for portable wine-list update dates."""

import os
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

from generate_wine_list_pdf import (
    WineDataError,
    load_wine_data,
    stamp_updated_date,
    updated_date_for_file,
)


SOURCE = (
    'window.WINE_DATA = [{"id":"c0","title":"Test","sections":'
    '[{"name":"Test","items":[{"v":"2020","name":"Test wine","price":"$100"}]}]}];\n'
)


class WineListDateTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.path = Path(self.directory.name) / "wines.js"
        self.path.write_text(SOURCE, encoding="utf-8")

    def set_modified(self, timestamp):
        seconds = datetime.fromisoformat(timestamp).timestamp()
        os.utime(self.path, (seconds, seconds))

    def test_hong_kong_midnight_boundary(self):
        self.set_modified("2026-10-29T15:59:59+00:00")
        self.assertEqual(updated_date_for_file(self.path), "29 October 2026")
        self.set_modified("2026-10-29T16:00:00+00:00")
        self.assertEqual(updated_date_for_file(self.path), "30 October 2026")

    def test_stamping_preserves_data_and_modification_time(self):
        self.set_modified("2026-10-17T17:05:00+00:00")
        generated_at = datetime.fromisoformat("2026-10-29T17:05:00+00:00")
        original_time = self.path.stat().st_mtime_ns
        original_data = load_wine_data(self.path)
        stamp_updated_date(self.path, generated_at)
        stamped_source = self.path.read_text(encoding="utf-8")
        self.assertIn('"2026-10-30T01:05:00+08:00"', stamped_source)
        self.assertEqual(load_wine_data(self.path), original_data)
        self.assertEqual(self.path.stat().st_mtime_ns, original_time)
        self.assertEqual(updated_date_for_file(self.path), "30 October 2026")
        stamp_updated_date(self.path, generated_at)
        self.assertEqual(self.path.read_text(encoding="utf-8"), stamped_source)
        self.assertEqual(self.path.stat().st_mtime_ns, original_time)

    def test_saved_date_survives_publishing(self):
        self.set_modified("2026-10-29T17:05:00+00:00")
        stamp_updated_date(self.path, datetime.fromisoformat("2026-10-29T17:05:00+00:00"))
        self.set_modified("2026-11-02T00:00:00+00:00")
        self.assertEqual(updated_date_for_file(self.path), "30 October 2026")

    def test_regeneration_refreshes_existing_stamp_even_if_mtime_is_older(self):
        self.set_modified("2026-10-29T17:05:00+00:00")
        stamp_updated_date(self.path, datetime.fromisoformat("2026-10-29T17:05:00+00:00"))
        stamp_updated_date(self.path, datetime.fromisoformat("2026-10-31T16:00:00+00:00"))
        self.assertEqual(updated_date_for_file(self.path), "1 November 2026")
        self.assertEqual(
            self.path.read_text(encoding="utf-8").count("WINE_DATA_UPDATED_AT"), 1
        )

    def test_invalid_or_unzoned_stamp_is_rejected(self):
        for timestamp in ("invalid", "2026-10-30T01:05:00"):
            with self.subTest(timestamp=timestamp):
                self.path.write_text(
                    f'window.WINE_DATA_UPDATED_AT = "{timestamp}";\n{SOURCE}',
                    encoding="utf-8",
                )
                with self.assertRaises(WineDataError):
                    updated_date_for_file(self.path)


if __name__ == "__main__":
    unittest.main()
