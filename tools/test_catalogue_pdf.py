"""Shared-catalogue export and customer-PDF visibility checks."""

import json
import tempfile
import unittest
from pathlib import Path

from generate_wine_list_pdf import WineDataError, first_feature, load_wine_data


class CataloguePDFTests(unittest.TestCase):
    def load(self, hidden):
        data = [{
            "id": "c0", "title": "Wine of the Month",
            "sections": [{"name": "Feature", "items": [{
                "v": "NV", "name": "Test wine", "price": "$100",
                "catalogueHidden": hidden,
            }]}],
        }]
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "wines.js"
            path.write_text(
                'window.WINE_DATA_UPDATED_AT = "2026-11-03T00:00:00+08:00";\n'
                f"window.WINE_DATA = {json.dumps(data)};\n",
                encoding="utf-8",
            )
            return load_wine_data(path)

    def test_hidden_entries_are_not_in_customer_pdf_data(self):
        data = self.load(True)
        self.assertEqual(data[0]["sections"][0]["items"], [])
        self.assertIsNone(first_feature(data))

    def test_restored_entries_are_included(self):
        data = self.load(False)
        self.assertEqual(first_feature(data)["name"], "Test wine")

    def test_invalid_visibility_is_rejected(self):
        with self.assertRaises(WineDataError):
            self.load("false")

    def test_missing_feature_does_not_promote_an_unrelated_wine(self):
        data = self.load(True)
        data.append({
            "id": "c10", "title": "Other wine",
            "sections": [{"name": "France", "items": [{"name": "Not a feature"}]}],
        })
        self.assertIsNone(first_feature(data))

    def test_animation_library_is_not_in_customer_pdf_source(self):
        root = Path(__file__).resolve().parents[1]
        data = load_wine_data(root / "data" / "wines.js")
        self.assertTrue(any(category["id"] == "c25" for category in data))
        self.assertFalse(any(
            category["id"] == "animation-library"
            or category["title"] == "The Animation Library"
            for category in data
        ))


if __name__ == "__main__":
    unittest.main()
