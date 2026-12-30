"""Entry corrections reconciled against the restaurant's catalogue references."""

import json
import re
import unittest
from pathlib import Path

from generate_wine_list_pdf import load_wine_data


class WineEntryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        path = Path(__file__).resolve().parents[1] / "data/wines.js"
        cls.data = load_wine_data(path)
        cls.raw_data = json.loads(re.search(
            r"window\.WINE_DATA\s*=\s*(\[.*\])\s*;\s*$", path.read_text(encoding="utf-8"), re.DOTALL
        ).group(1))
        cls.items = [
            item for category in cls.data
            for section in category["sections"] for item in section["items"]
        ]

    def test_every_entry_has_a_chinese_display_name(self):
        for category in self.raw_data:
            for section in category["sections"]:
                for item in section["items"]:
                    with self.subTest(category=category["id"], section=section["name"], wine=item["name"], vintage=item["v"]):
                        name = item.get("nameZh")
                        self.assertIsInstance(name, str)
                        self.assertTrue(name.strip(), "Chinese name must not be blank")
                        self.assertRegex(name, r"[\u3400-\u9fff]", "Chinese name must contain Chinese text")

    def test_chinese_producer_and_brand_names_match_across_listings(self):
        for needle, producer, cuvee, count in (
            ("Xiao Mu Lan", "瓏岱酒莊", "小木蘭", 2),
            ("Hu Yue", "瓏岱酒莊", "琥岳", 1),
            ("Spring Rosé", "龍亭酒莊", "醉桃春", 2),
            ("Longting Sea Breeze Reserve", "龍亭酒莊", "珍藏海風萊", 1),
            ("Guanlan Vineyard", "觀蘭酒莊", None, 2),
            ("Petit Mont", "寸山", "白馬雪山", 2),
        ):
            with self.subTest(wine=needle):
                matches = [item["nameZh"] for item in self.items if needle in item["name"]]
                self.assertEqual(len(matches), count)
                self.assertTrue(all(name.startswith(producer + "，") for name in matches), matches)
                if cuvee:
                    self.assertTrue(all(cuvee in name for name in matches), matches)

    def test_december_audit_preserves_curated_appearances(self):
        maltroye = [item for item in self.items if "de la Maltroye" in item["name"] and item["v"] == "2001"]
        self.assertEqual(len(maltroye), 3)
        self.assertTrue(all(item["price"].split(" · ")[0] == "$17,280" for item in maltroye))
        for needle, vintage, expected_count in (("Sous le Mont", "NV", 2), ("Haut-Brion Blanc", "2010", 2)):
            matched = [item for item in self.items if needle in item["name"] and item["v"] == vintage]
            self.assertEqual(len(matched), expected_count)
            self.assertEqual(len({(item["name"], item["nameZh"], item["price"]) for item in matched}), 1)
        selosse = next(item for item in self.items if "Sous le Mont" in item["name"])
        self.assertIn("Mareuil-sur-Aÿ Premier Cru", selosse["name"])
        self.assertIn("一級園", selosse["nameZh"])
        self.assertNotIn("特級園", selosse["nameZh"])

    def test_confirmed_prices_match_in_curated_and_main_lists(self):
        for vintage, name, price, count in (
            ("1990", "Château Margaux, Margaux, France", "$23,800", 2),
            ("2003", "Château Margaux, Margaux, France", "$19,800", 2),
            ("1982", "Château Latour, Bordeaux, Pauillac, France", "$37,800", 2),
            ("1989", "Château Montrose,", "$7,380", 1),
        ):
            with self.subTest(vintage=vintage, wine=name):
                matches = [item for item in self.items if item["v"] == vintage and item["name"].startswith(name)]
                self.assertEqual(len(matches), count)
                self.assertEqual({item["price"] for item in matches}, {price})

    def test_sold_out_entries_are_removed(self):
        self.assertFalse(any("CWT 521" in item["name"] for item in self.items))
        self.assertFalse(any("Vorberg" in item["name"] for item in self.items))
        for item in self.items:
            if "Château Palmer" in item["name"] or "Château de Beaucastel" in item["name"]:
                self.assertNotEqual(item["v"], "2013")

    def test_otazu_vintage_is_updated_in_both_listings(self):
        wines = [item for item in self.items if "Otazu" in item["name"]]
        self.assertEqual(len(wines), 2)
        self.assertEqual({item["v"] for item in wines}, {"2018"})
        self.assertEqual({item["price"] for item in wines}, {"$880", "Glass $180 · Bottle $880"})

    def test_featured_entries_match_current_bottle_listings(self):
        featured = next(category for category in self.data if category["id"] == "c1")
        items = [item for section in featured["sections"] for item in section["items"]]
        ponsot = next(item for item in items if "Ponsot" in item["name"])
        self.assertEqual((ponsot["v"], ponsot["price"], ponsot["section"]), ("2012", "$7,980", "White"))
        fwt = next(item for item in items if "FWT 585" in item["name"])
        self.assertEqual((fwt["v"], fwt["price"]), ("2021", "Glass $388 · Bottle $1,880"))
        self.assertEqual(fwt["priceZh"], "杯裝 $388 · 原瓶 $1,880")
        self.assertTrue(any(item["name"] == fwt["name"] and item["v"] == "2021"
                            and item["price"] == "$1,880" for item in self.items))

    def test_palmer_and_beaucastel_retained_vintages(self):
        palmer = [item for item in self.items if item["name"] == "Château Palmer, Bordeaux, Margaux, France"]
        self.assertEqual(len(palmer), 2)
        self.assertTrue(all(item["v"] == "2005" and item["price"] == "$8,380" for item in palmer))
        self.assertTrue(any(item["v"] == "2018" and item["price"] == "$2,380"
                            and "Château de Beaucastel" in item["name"] for item in self.items))

    def test_seasonal_selection_heading(self):
        category = next(category for category in self.data if category["id"] == "c1")
        self.assertEqual((category["title"], category["titleZh"]), ("Seasonal Selection", "季節精選"))
        self.assertFalse(any("National Day" in category["title"] for category in self.data))

    def test_november_3_additions_and_featured_duplicates(self):
        expected = (
            ("Smith Haut Lafitte Blanc", "2013", "$2,880", {("c14", "Bordeaux")}),
            ("Clos de la Pucelle Monopole", "2020", "$4,280",
             {("c7", "Bourgogne Blanc"), ("c14", "Puligny-Montrachet")}),
            ("Rauzan-Ségla", "2014", "$2,280", {("c20", "Margaux")}),
            ("Pontet Canet", "2013", "$2,480", {("c20", "Pauillac")}),
            ("Charlopin Tissier", "2023", "$1,580",
             {("c7", "Bourgogne Rouge"), ("c20", "Marsannay")}),
            ("Amiot-Servelle", "2021", "$3,280", {("c20", "Chambolle-Musigny")}),
            ("Cerro Cerezo", "2021", "$2,280", {("c21", "Arlanza")}),
        )
        for name, vintage, price, locations in expected:
            with self.subTest(wine=name):
                matches = [(category["id"], section["name"], item)
                           for category in self.data for section in category["sections"]
                           for item in section["items"] if name in item["name"] and item["v"] == vintage]
                self.assertEqual({(category, section) for category, section, _ in matches}, locations)
                self.assertEqual(len(matches), len(locations))
                for _, section, item in matches:
                    self.assertEqual(item["price"], price)
                    self.assertEqual(item["section"], section)
                    self.assertTrue(item.get("nameZh"))
                if len(matches) > 1:
                    self.assertEqual(len({item["name"] for _, _, item in matches}), 1)
                    self.assertEqual(len({item["nameZh"] for _, _, item in matches}), 1)

    def test_sommelier_removals_do_not_remove_main_list_stock(self):
        sommelier = next(category for category in self.data if category["id"] == "c7")
        items = [item for section in sommelier["sections"] for item in section["items"]]
        for name, vintage in (
            ("Les Preuses", "2020"), ("Clos de la Commaraine", "2022"),
            ("Joseph Pascal", "2023"), ("Amiot-Servelle", "2021"),
        ):
            with self.subTest(wine=name):
                self.assertFalse(any(name in item["name"] and item["v"] == vintage for item in items))
                self.assertTrue(any(name in item["name"] and item["v"] == vintage
                                    for category in self.data if category["id"] in {"c14", "c20"}
                                    for section in category["sections"] for item in section["items"]))

    def test_november_15_new_and_returning_wines(self):
        expected = (
            ("c8", "1980", "'Annamaria Clementi' R.S.", "$9,880"),
            ("c8", "NV", "'Cuvée Prestige Edizione 47' Rosé", "$1,680"),
            ("c8", "2008", "'Dosage Zero Millesimato' R.S.", "$2,680"),
            ("c8", "2015", "Ferrari 'Perlé' Rosé Riserva", "$1,580"),
            ("c10", "2018", "Dom Pérignon", "$3,290"),
            ("c14", "2022", "Château Palmer Blanc", "$5,800"),
            ("c14", "2022", "Auxey-Duresses", "$1,880"),
            ("c14", "2008", "Clos du Cailleret", "$4,680"),
            ("c15", "2021", "Yeringberg Chardonnay", "$1,380"),
            ("c20", "2021", "Château Kirwan", "$1,480"),
            ("c20", "2019", "Château Beau Site", "$1,150"),
            ("c20", "2013", "Château La Conseillante", "$3,080"),
            ("c20", "2024", "Messager-Germain", "$2,580"),
            ("c20", "2024", "Thierry Mortet", "$2,880"),
            ("c20", "2021", "Robert Groffier", "$5,680"),
            ("c20", "2022", "Édouard Confuron", "$2,380"),
            ("c22", "2013", "Yeringberg Cabernet Blend", "$1,880"),
            ("c22", "2023", "Yeringberg Pinot Noir", "$1,680"),
            ("c22", "2021", "Schubert 'Block B'", "$1,380"),
            ("c7", "2008", "Clos du Cailleret", "$4,680"),
            ("c7", "2021", "Robert Groffier", "$5,680"),
        )
        for category_id, vintage, name, price in expected:
            with self.subTest(category=category_id, wine=name, vintage=vintage):
                matches = [item for category in self.data if category["id"] == category_id
                           for section in category["sections"] for item in section["items"]
                           if name in item["name"] and item["v"] == vintage]
                self.assertEqual(len(matches), 1)
                self.assertEqual(matches[0]["price"], price)
                self.assertRegex(matches[0]["nameZh"], r"[\u3400-\u9fff]")

    def test_november_15_removed_stock_and_retained_close_matches(self):
        for name, vintage in (
            ("Château Margaux", "2011"),
            ("Tarlant", "2003"),
            ("Buisson-Charles", "2023"),
            ("Bachelet-Monnot", "2022"), ("Flametree", "2014"),
            ("Hartmann Donà", "2015"),
        ):
            with self.subTest(wine=name, vintage=vintage):
                self.assertFalse(any(name in item["name"] and item["v"] == vintage for item in self.items))
        for name, vintage in (
            ("Aurélien Verdet", "2020"), ("Hartmann Donà", "2013"),
            ("Le C de Calon-Ségur", "2022"), ("Remoriquet", "2012"), ("Romain Hénin", "2023"),
        ):
            with self.subTest(retained=name, vintage=vintage):
                self.assertTrue(any(name in item["name"] and item["v"] == vintage for item in self.items))

    def test_november_15_glass_availability_vintages_and_prices(self):
        tronquoy = [item for item in self.items if "Tronquoy" in item["name"]]
        self.assertEqual(len(tronquoy), 1)
        self.assertEqual(tronquoy[0]["price"], "Glass $368 · Bottle NA")
        self.assertEqual(tronquoy[0]["priceZh"], "杯裝 $368 · 原瓶暫不供應")
        glasses = next(category for category in self.data if category["id"] == "c2")
        glass_items = [item for section in glasses["sections"] for item in section["items"]]
        dom = next(item for item in glass_items if "Dom Pérignon" in item["name"])
        self.assertEqual((dom["v"], dom["price"]), ("2018", "Glass $628 · Bottle $3,290"))
        self.assertFalse(any("Sparkling Chardonnay" in item["name"] for item in glass_items))
        half_bottles = next(category for category in self.data if category["id"] == "c17")
        sassicaia = next(item for section in half_bottles["sections"] for item in section["items"]
                         if "Sassicaia" in item["name"])
        self.assertEqual((sassicaia["v"], sassicaia["price"]), ("2019", "$3,580 · 375 ml"))

    def test_december_8_highlights_and_bottle_prices(self):
        for name, vintage, expected in (
            ("Wiston Estate", "2018", {"c2": "Glass $288 · Bottle $1,580", "c11": "$1,580", "c26": "$1,580"}),
            ("Baima Snow Mountain", "2024", {"c2": "Glass $220 · Bottle $1,080", "c23": "$1,080"}),
            ("Yihu Cabernet Franc Blanc", "2024", {"c27": "$880"}),
            ("Clovine Sweet Muscat", "2016", {"c23": "$1,480"}),
            ("Pierre Zéro Sparkling Muscat", "NV", {"c2": "Glass $150 · Bottle $600"}),
            ("Les Ponts Blanc", "2016", {"c14": "$2,080"}),
            ("Cloudy Bay, Marlborough", "2026", {"c15": "$805"}),
            ("Longting Sea Breeze Reserve", "2023", {"c27": "$1,380"}),
        ):
            with self.subTest(wine=name):
                matches = [(category["id"], item["price"]) for category in self.data
                           for section in category["sections"] for item in section["items"]
                           if name in item["name"] and item["v"] == vintage]
                self.assertCountEqual(matches, expected.items())
        glasses = next(category for category in self.data if category["id"] == "c2")
        self.assertFalse(any("Yihu Mystic Franc Blanc" in item["name"] or "Colvine Sweet Muscat" in item["name"]
                             for section in glasses["sections"] for item in section["items"]))

    def test_december_8_removed_vintages(self):
        for item in self.items:
            self.assertFalse(item["name"] == "Dom Pérignon, Champagne, France" and item["v"] == "2012")
            self.assertFalse(item["name"].startswith("Cloudy Bay, Marlborough") and item["v"] == "2025")
            self.assertFalse(any(name in item["name"] for name in (
                "Selvadolce", "Arboreus", "Le Mont Sec", "Nicolas Burguet", "Jade Dove Red",
                "Chassagne-Montrachet, Olivier Leflaive",
            )))

    def test_jean_marc_vincent_listings_are_in_main_white_burgundy_and_sommelier_selection(self):
        matches = [(category["id"], section["name"], item["v"], item["price"])
                   for category in self.raw_data for section in category["sections"] for item in section["items"]
                   if "Jean-Marc Vincent" in item["name"]]
        self.assertCountEqual(matches, [
            ("c14", "Bourgogne Blanc", "2024", "$1,080"),
            ("c14", "Santenay", "2023", "$2,480"),
            ("c7", "Bourgogne Blanc", "2024", "$1,080"),
            ("c7", "Bourgogne Blanc", "2023", "$2,480"),
        ])

    def test_december_14_replacements_and_removals(self):
        for needle, vintage, expected in (
            ("Hamilton Russell", "2025", {"c2": "Glass $268 · Bottle $1,280", "c22": "$1,280"}),
            ("Domaine Rewa", "2020", {"c22": "$980"}),
            ("Clos de Réas", "2023", {"c7": "$4,560", "c20": "$4,560"}),
            ("Les Petits Monts", "2022", {"c20": "$4,080"}),
            ("Cape Mentelle", "2014", {"c22": "$1,450"}),
            ("Cape Mentelle", "2012", {}),
            ("Kurodasho Fukuchi", "", {"c25": "$1,930"}),
        ):
            with self.subTest(wine=needle, vintage=vintage):
                matches = [(category["id"], item["price"]) for category in self.raw_data
                           for section in category["sections"] for item in section["items"]
                           if needle in item["name"] and item["v"] == vintage]
                self.assertCountEqual(matches, expected.items())
        for needle in ("La Grande Année", "'Dom Ruinart'",
                       "Chevalier de Lascombes", "Kurodasho Tako"):
            with self.subTest(removed=needle):
                self.assertFalse(any(needle in item["name"] for item in self.items))

    def test_december_21_offers_match_across_the_list(self):
        for name, vintage, expected in (
            ("La Bulle Libre", "2023", {"c2": "Glass $368 · Bottle $1,980", "c11": "$1,980"}),
            ("Le Gamin du Terroir", "2023", {"c7": "$2,580", "c11": "$2,580"}),
            ("Rapaura Springs", "2025/26", {"c2": "Glass $220 · Bottle $1,080", "c15": "$1,080"}),
            ("Mouton Rothschild", "1998", {"c6": "$14,800", "c20": "$14,800"}),
            ("Lynch-Bages", "2011", {"c7": "$3,880", "c20": "$3,880"}),
            ("Les Deux Rives", "2022", {"c14": "$1,080"}),
            ("Buisson-Charles", "2022", {"c14": "$2,980"}),
            ("Michel Couvreur", "", {"c4": "Glass $380 · Bottle $4,988"}),
        ):
            with self.subTest(wine=name):
                matches = [(category["id"], item["price"]) for category in self.data
                           for section in category["sections"] for item in section["items"]
                           if name in item["name"] and item["v"] == vintage]
                self.assertCountEqual(matches, expected.items())

    def test_december_21_removals_only_affect_the_listed_placements(self):
        sommelier = [item["name"] for category in self.data if category["id"] == "c7"
                     for section in category["sections"] for item in section["items"]]
        self.assertFalse(any("La Mission Haut-Brion" in name or "Cos d'Estournel" in name for name in sommelier))
        for vintage, needle, remaining in (
            ("2022", "Jacques Carillon", set()), ("2008", "Lynch-Bages", set()),
            ("2008", "La Mission Haut-Brion", {"c20"}), ("1982", "Cos d'Estournel", {"c0"}),
        ):
            with self.subTest(wine=needle):
                self.assertEqual({category["id"] for category in self.data
                                  for section in category["sections"] for item in section["items"]
                                  if item["v"] == vintage and needle in item["name"]}, remaining)

    def test_december_31_visual_overlays_and_confirmed_prices(self):
        for needle, vintage, expected in (
            ("Xiao Mu Lan", "2025", {"c2": "Glass $398 · Bottle $1,980", "c27": "$1,980"}),
            ("Spring Rosé", "2023", {"c2": "Glass $198 · Bottle $980", "c16": "$980"}),
            ("Pierre Virant", "2024", {"c7": "$2,580", "c20": "$2,580"}),
            ("Aux Brûlées", "2021", {"c20": "$4,580"}),
            ("Fourchaume", "2023", {"c14": "$1,330"}),
            ("Clos du Cromin", "2022", {"c14": "$2,330"}),
            ("Dassai 23", "", {"c25": "$780 · 300 ml"}),
        ):
            with self.subTest(wine=needle):
                matches = [(category["id"], item["price"]) for category in self.data
                           for section in category["sections"] for item in section["items"]
                           if needle in item["name"] and item["v"] == vintage]
                self.assertCountEqual(matches, expected.items())
        self.assertFalse(any("Jade Dove" in item["name"] or "Grand Esprit Grand Esprit" in item["name"]
                             for item in self.items))
        featured = next(item for item in self.items if "Cos d'Estournel" in item["name"])
        self.assertEqual(featured["price"], "Glass (100 mL) $1,880 · Carafe (375 mL) $6,280")

    def test_arlanza_is_in_reference_regional_order(self):
        category = next(category for category in self.data if category["id"] == "c21")
        names = [section["name"] for section in category["sections"]]
        index = names.index("Arlanza")
        self.assertEqual(names[index - 1:index + 2], ["Ribera del Duero", "Arlanza", "Costers del Segre"])


if __name__ == "__main__":
    unittest.main()
