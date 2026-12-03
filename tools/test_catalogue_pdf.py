"""Shared-catalogue export and customer-PDF visibility checks."""

import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

from reportlab.platypus import Spacer

from generate_wine_list_pdf import (
    DEFAULT_APP_URL, CatalogueRow, WineDataError, first_feature, load_wine_data,
    paginate_catalogue, register_fonts, welcome_header,
)


class CataloguePDFTests(unittest.TestCase):
    def test_only_guest_device_cover_has_app_button(self):
        register_fonts(None)
        document = SimpleNamespace(page=1, wine_count=10, updated_date="3 Dec 2026", app_url=None)
        canvas = Mock()
        welcome_header(canvas, document)
        canvas.linkURL.assert_not_called()
        self.assertNotIn("APP", [call.args[-1] for call in canvas.drawCentredString.call_args_list])

        canvas.reset_mock()
        document.app_url = DEFAULT_APP_URL
        welcome_header(canvas, document)
        self.assertEqual(canvas.linkURL.call_args.args[0], DEFAULT_APP_URL)
        self.assertIn("APP", [call.args[-1] for call in canvas.drawCentredString.call_args_list])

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


    def test_pagination_moves_rows_to_avoid_a_sparse_tail(self):
        rows = [CatalogueRow([Spacer(1, 10)]) for _ in range(7)]
        pages = paginate_catalogue(rows, 60)
        self.assertEqual(sorted(map(len, pages)), [3, 4])
        self.assertEqual([item for page in pages for item in page],
                         [row.flowables[0] for row in rows])

    def test_pagination_reserves_room_for_titles_and_continuation_columns(self):
        title, header = Spacer(1, 14), Spacer(1, 10)
        rows = [CatalogueRow([title, Spacer(1, 10)])]
        rows.extend(CatalogueRow([Spacer(1, 10)], header) for _ in range(5))
        first, second = paginate_catalogue(rows, 45)
        self.assertIs(first[0], title)
        self.assertIs(second[0], header)
        self.assertEqual((len(first), len(second)), (4, 4))


if __name__ == "__main__":
    unittest.main()
