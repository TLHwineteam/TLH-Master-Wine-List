"""Protect the distinction between sherry solera codes and service prices."""

import unittest
from pathlib import Path

from generate_wine_list_pdf import load_wine_data


class SherryEntryTests(unittest.TestCase):
    def test_solera_codes_are_not_glass_prices(self):
        data = load_wine_data(Path(__file__).resolve().parents[1] / "data/wines.js")
        items = [
            item
            for category in data
            for section in category["sections"]
            if section["name"] == "Sherry"
            for item in section["items"]
        ]
        expected = {
            "Ximenez Spinola PX Muy Viejo Solera, Jerez, Spain": ("1918", "$2,380"),
            "Ximenez-Spinola PX Old Harvest Solera, Jerez, Spain": ("1964", "$1,380"),
        }
        by_name = {item["name"]: item for item in items}
        for name, (solera, bottle_price) in expected.items():
            with self.subTest(wine=name):
                self.assertIn(name, by_name)
                item = by_name[name]
                self.assertEqual(item["v"], f"Solera {solera}")
                self.assertEqual(item["price"], bottle_price)
                self.assertEqual(item["priceZh"], bottle_price)


if __name__ == "__main__":
    unittest.main()
