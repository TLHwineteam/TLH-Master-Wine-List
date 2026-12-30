"""Shared-catalogue export and customer-PDF visibility checks."""

import json
import tempfile
import unittest
from pathlib import Path

from pypdf import PdfReader
from reportlab.platypus import Spacer

from generate_wine_list_pdf import (
    CatalogueRow, WineDataError, build_pdf, catalogue_groups, category_rows, first_feature,
    load_wine_data, paginate_catalogue, paragraph_styles, register_fonts, standalone_guest_catalogue,
)


class CataloguePDFTests(unittest.TestCase):
    def test_moved_bottle_price_is_kept_in_by_the_glass_category(self):
        data = [{
            "id": "c2", "title": "Wine By The Glass",
            "sections": [{"name": "Selections", "items": [{
                "name": "Moved Listing", "price": "$9,876", "layoutSourceKey": "original-key",
            }]}],
        }]
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "wine.pdf"
            build_pdf(data, Path(__file__).resolve().parents[1], path, register_fonts(None), 1, "4 Dec 2026")
            pages = PdfReader(path).pages
            self.assertTrue(any("Moved Listing" in (text := page.extract_text()) and "$9,876" in text for page in pages))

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

    def test_collection_listings_are_printed_under_champagne(self):
        root = Path(__file__).resolve().parents[1]
        data = load_wine_data(root / "data" / "wines.js")
        collection = next(category for category in data if category.get("mergeInto") == "c11")
        champagne = next(category for category in data if category["id"] == "c11")
        _, master = catalogue_groups(standalone_guest_catalogue(data))

        self.assertNotIn(collection["id"], [category["id"] for category in master])
        self.assertEqual(master[0]["id"], "c11")
        self.assertEqual([section["name"] for section in master[0]["sections"]],
                         [section["name"] for section in champagne["sections"]])
        added = {section["name"]: section["items"][len(original["items"]):]
                 for section, original in zip(master[0]["sections"], champagne["sections"])}
        self.assertCountEqual([item["name"] + item["v"] for wines in added.values() for item in wines],
                              [item["name"] + item["v"] for section in collection["sections"]
                               for item in section["items"]])
        self.assertEqual({name: len(items) for name, items in added.items() if items},
                         {"Non-Vintage": 3, "Vintage": 11, "Rose": 5, "Blanc de Blancs": 3})
        for label, name in (("Grande Cuvée 172", "Non-Vintage"), ("Krug, Vintage", "Vintage"),
                            ("Rosé 27", "Rose"), ("Clos du Mesnil", "Blanc de Blancs")):
            with self.subTest(wine=label):
                self.assertTrue(any(label in item["name"] for item in added[name]))

    def test_regional_index_anchors_follow_the_first_populated_section(self):
        wine = {"name": "Test wine", "price": "$100", "v": "2024"}
        category = {
            "id": "c14", "title": "White Wines - France",
            "regionalNavigation": [{"name": "Burgundy", "nameZh": "勃艮第",
                                    "sections": ["Chablis", "Meursault", "Santenay"]}],
            "sections": [{"name": "Chablis", "items": []},
                         {"name": "Meursault", "items": [wine]},
                         {"name": "Santenay", "items": [wine]}],
        }
        rows = category_rows(category, paragraph_styles(register_fonts(None)), True)
        self.assertEqual([(flow.toc_level, flow.toc_text) for row in rows
                          for flow in row.flowables if hasattr(flow, "toc_level")],
                         [(0, "White Wines - France"), (1, "Burgundy"),
                          (2, "Meursault"), (2, "Santenay")])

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
