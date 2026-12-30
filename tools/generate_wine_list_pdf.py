#!/usr/bin/env python3
"""Generate a customer-facing, print-ready A4 wine list from data/wines.js."""

from __future__ import annotations

import argparse
import base64
import json
import os
import re
import sys
import unicodedata
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from functools import partial
from io import BytesIO
from itertools import accumulate
from pathlib import Path
from typing import Any

from reportlab import rl_config
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Flowable,
    Frame,
    Image,
    KeepInFrame,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)
from reportlab.platypus.tableofcontents import TableOfContents

rl_config.warnOnMissingFontGlyphs = 0

BURGUNDY = colors.HexColor("#6B1F2A")
GOLD = colors.HexColor("#B08D57")
INK = colors.HexColor("#171411")
MUTED = colors.HexColor("#625C55")
RULE = colors.HexColor("#D9D0C5")
PAPER = colors.HexColor("#FFF7EA")
HEADING_PAPER = colors.HexColor("#FCF5E9")
WINE_REGION_WORDS = frozenset(
    "france italy germany australia china england spain portugal argentina chile "
    "austria switzerland canada usa japan scotland zealand burgundy bordeaux "
    "champagne alsace languedoc loire rhone provence tuscany piedmont veneto sicily "
    "sardinia rioja ribera priorat douro napa sonoma california washington oregon "
    "victoria central otago ningxia yunnan pauillac pomerol margaux estephe pessac "
    "leognan cote chalonnaise beaune gevrey chambertin vosne romanee chablis "
    "meursault puligny montrachet chassagne julien emilion medoc barsac sauternes "
    "fronsac".split()
)
WELCOME_LOGO = "images/tin-lung-heen-logo.png"
FEATURE_TITLE = "Wine of The Month"
MASTER_INDEX_TITLE = "Index and Master Wine List"
MASTER_INDEX_DESTINATION = "overview-master"
OVERVIEW_INDEX_DESTINATION = "overview-index"
A4_WIDTH, A4_HEIGHT = A4
CATALOGUE_MARGIN = 0.9 * cm
CATALOGUE_WIDTH = A4_WIDTH - 2 * CATALOGUE_MARGIN
CATALOGUE_FRAME_HEIGHT = A4_HEIGHT - 3.0 * cm
CATALOGUE_FRAME_PADDING = 6
CATALOGUE_BODY_HEIGHT = CATALOGUE_FRAME_HEIGHT - 2 * CATALOGUE_FRAME_PADDING
SERVICE_COLUMNS = (CATALOGUE_WIDTH - 6.4 * cm, 3.2 * cm, 3.2 * cm)
PRIORITY_CATEGORY_IDS = frozenset({"c1", "c2", "c6", "c7"})
INDEX_REGIONAL_CATEGORY_IDS = frozenset(
    {"c12", "c13", "c14", "c15", "c19", "c20", "c21", "c22", "c27", "c28"}
)
INDEX_SUBCATEGORY_LABELS = {
    ("c12", "Sicilia"): "Sicily",
    ("c12", "Trentino Alto Adige"): "Trentino-Alto Adige",
    ("c12", "Friuli Venezia Giulia"): "Friuli-Venezia Giulia",
    ("c12", "Veneto"): "Veneto",
    ("c12", "Piemonte"): "Piedmont",
    ("c12", "Marche"): "Marche",
    ("c12", "Campania"): "Campania",
    ("c13", "Mosel"): "Germany",
    ("c13", "Rías Baixas"): "Spain",
    ("c13", "Kamptal"): "Austria",
    ("c14", "Alsace"): "Alsace",
    ("c14", "Bordeaux"): "Bordeaux",
    ("c14", "Loire Valley"): "Loire Valley",
    ("c14", "Rhone Valley"): "Rhone Valley",
    ("c15", "Chardonnay"): "Chardonnay, Riesling",
    ("c15", "Sauvignon Blanc"): "Sauvignon Blanc, Indigenous and Curiosities",
    ("c19", "Sicilia"): "Sicily",
    ("c19", "Trentino Alto Adige"): "Trentino-Alto Adige",
    ("c19", "Valle d'Aosta"): "Alpine Italy",
    ("c19", "Piemonte"): "Piedmont",
    ("c19", "Lombardia"): "Lombardy",
    ("c19", "Veneto"): "Veneto",
    ("c19", "Friuli Venezia Giulia"): "Friuli-Venezia Giulia",
    ("c19", "Super Toscana"): "Tuscany",
    ("c19", "Umbria"): "Central Italy",
    ("c19", "Campania"): "Campania",
    ("c19", "Basilicata"): "Basilicata",
    ("c19", "Sardegna"): "Sardinia",
    ("c20", "Beaujolais"): "Beaujolais",
    ("c20", "Loire Valley"): "Loire Valley",
    ("c20", "Northern Rhone"): "Rhone Valley",
    ("c21", "Austria"): "Austria",
    ("c21", "Bulgaria"): "Bulgaria",
    ("c21", "Rioja"): "Spain",
    ("c22", "Cabernet Sauvignon"): "Cabernet Sauvignon",
    ("c22", "Shiraz"): "Shiraz",
    ("c22", "Indigenous & Curiosities"): "Indigenous & Curiosities",
    ("c27", "Chardonnay"): "Chardonnay",
    ("c27", "Sauvignon Blanc"): "Sauvignon Blanc",
    ("c27", "Indigenous & Curiosities"): "Indigenous & Curiosities",
    ("c28", "Cabernet Sauvignon"): "Cabernet Sauvignon",
    ("c28", "Indigenous & Curiosities"): "Indigenous & Curiosities",
}
REGIONAL_GROUP_STARTS = {
    "c12": {
        "Sicilia": None,
        "Trentino Alto Adige": None,
        "Friuli Venezia Giulia": None,
        "Veneto": None,
        "Piemonte": None,
        "Marche": None,
        "Campania": None,
    },
    "c13": {
        "Mosel": ("Germany", "德國"),
        "Rías Baixas": ("Spain", "西班牙"),
        "Kamptal": ("Austria", "奧地利"),
    },
    "c14": {
        "Alsace": None,
        "Bordeaux": None,
        "Loire Valley": None,
        "Rhone Valley": None,
    },
    "c19": {
        "Sicilia": None,
        "Trentino Alto Adige": None,
        "Valle d'Aosta": None,
        "Piemonte": None,
        "Lombardia": None,
        "Veneto": None,
        "Friuli Venezia Giulia": None,
        "Super Toscana": ("Tuscany", "托斯卡納"),
        "Umbria": None,
        "Marche": None,
        "Lazio": None,
        "Abruzzo": None,
        "Campania": None,
        "Basilicata": None,
        "Sardegna": None,
    },
    "c20": {
        "Beaujolais": None,
        "Loire Valley": None,
        "Northern Rhone": ("Rhone Valley", "隆河谷"),
    },
    "c21": {
        "Austria": None,
        "Bulgaria": None,
        "Rioja": ("Spain", "西班牙"),
    },
}
class WineDataError(ValueError):
    """Raised when the web application's wine data cannot produce a catalogue."""


@dataclass(frozen=True)
class Fonts:
    body: str
    body_bold: str
    cjk: str


class Rule(Flowable):
    def __init__(self, width: float, color: colors.Color = RULE, thickness: float = 0.5):
        super().__init__()
        self.width = width
        self.color = color
        self.thickness = thickness

    def wrap(self, available_width: float, available_height: float) -> tuple[float, float]:
        return min(self.width, available_width), self.thickness

    def draw(self) -> None:
        self.canv.setStrokeColor(self.color)
        self.canv.setLineWidth(self.thickness)
        self.canv.line(0, 0, self.width, 0)


class WineListDocument(BaseDocTemplate):
    """Collect live page numbers for the overview and detailed index."""

    def beforeDocument(self) -> None:
        self.index_entry_number = 0

    def afterFlowable(self, flowable: Flowable) -> None:
        if hasattr(flowable, "overview_entry"):
            key, label = flowable.overview_entry
            self.canv.bookmarkPage(key)
            self.notify("OverviewEntry", (0, label, self.page, key))
        if hasattr(flowable, "toc_level"):
            self.index_entry_number += 1
            key = f"master-entry-{self.index_entry_number}"
            self.canv.bookmarkPage(key)
            self.notify("TOCEntry", (flowable.toc_level, flowable.toc_text, self.page, key))


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate the Tin Lung Heen Master Wine List as an A4 PDF."
    )
    parser.add_argument(
        "--data",
        type=Path,
        default=Path("data/wines.js"),
        help="source JavaScript data file (default: data/wines.js)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("TLH-Master-Wine-List.pdf"),
        help="PDF output path (default: TLH-Master-Wine-List.pdf)",
    )
    parser.add_argument(
        "--asset-root",
        type=Path,
        default=Path("."),
        help="base directory for the welcome logo and relative wine images (default: repository root)",
    )
    parser.add_argument(
        "--cjk-font",
        type=Path,
        help="optional licensed TrueType CJK font to embed instead of bundled Noto Serif TC",
    )
    return parser.parse_args()


def load_wine_data(path: Path) -> list[dict[str, Any]]:
    try:
        source = path.read_text(encoding="utf-8")
    except OSError as error:
        raise WineDataError(f"could not read {path}: {error}") from error

    match = re.search(r"window\.WINE_DATA\s*=\s*(\[.*\])\s*;\s*$", source, re.DOTALL)
    if not match:
        raise WineDataError(
            f"{path} must contain a JSON array assigned to window.WINE_DATA"
        )

    try:
        data = json.loads(match.group(1))
    except json.JSONDecodeError as error:
        raise WineDataError(f"{path} contains invalid JSON: {error}") from error

    if not isinstance(data, list) or not data:
        raise WineDataError("wine data must be a non-empty category array")

    for category_index, category in enumerate(data, start=1):
        if not isinstance(category, dict) or not nonempty_text(category.get("title")):
            raise WineDataError(f"category {category_index} is missing a title")
        sections = category.get("sections")
        if not isinstance(sections, list):
            raise WineDataError(f"category {category['title']!r} has no sections array")
        for section_index, section in enumerate(sections, start=1):
            if not isinstance(section, dict) or not nonempty_text(section.get("name")):
                raise WineDataError(
                    f"section {section_index} in {category['title']!r} is missing a name"
                )
            items = section.get("items")
            if not isinstance(items, list):
                raise WineDataError(
                    f"section {section['name']!r} in {category['title']!r} has no items"
                )
            for item_index, item in enumerate(items, start=1):
                if not isinstance(item, dict) or not nonempty_text(item.get("name")):
                    raise WineDataError(
                        f"wine {item_index} in {section['name']!r} is missing a name"
                    )
                if not nonempty_text(item.get("price")):
                    raise WineDataError(
                        f"wine {item['name']!r} is missing a price"
                    )
                if "catalogueHidden" in item and not isinstance(item["catalogueHidden"], bool):
                    raise WineDataError(f"wine {item['name']!r} has an invalid visibility flag")
            section["items"] = [
                item for item in items if not item.get("catalogueHidden", False)
            ]
    return data


def nonempty_text(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def normalize_wine_text(value: Any) -> str:
    text = unicodedata.normalize("NFD", str(value or "")).lower()
    text = "".join(character for character in text if not "\u0300" <= character <= "\u036f")
    return re.sub(r"[^a-z0-9]+", " ", text.replace("&", " ")).strip()


def wine_identity(item: dict[str, Any]) -> str:
    name = str(item.get("name") or "")
    name = re.sub(r"\b\d+(?:\.\d+)?\s*(?:ml|l)\b", " ", name, flags=re.IGNORECASE)
    name = re.sub(
        r"\b(half\s+bottle|double\s+magnum|magnum|jeroboam|imperial|methuselah|"
        r"salmanazar|balthazar|nebuchadnezzar)\b",
        " ",
        name,
        flags=re.IGNORECASE,
    )
    parts = name.split(",")
    first = normalize_wine_text(parts.pop(0) if parts else "")
    first = re.sub(r"^chateau\s+", "", first)
    rest = [
        word
        for part in parts
        for word in normalize_wine_text(part).split()
        if word not in WINE_REGION_WORDS
    ]
    vintage = str(item.get("v") or "").strip().lower()
    return f"{vintage}|{' '.join([first, *rest]).strip()}"


def bottle_format(item: dict[str, Any], category: dict[str, Any]) -> str:
    name = str(item.get("name") or "").lower()
    price = str(item.get("price") or "").lower()
    category_title = str(category.get("title") or "").lower()
    text = f"{name} {price}"

    def format_size(value: float) -> str:
        return f"{value:g}ml"

    size_in_name = re.search(r"\b(\d+(?:\.\d+)?)\s*(ml|l)\b", name)
    if size_in_name:
        millilitres = float(size_in_name.group(1)) * (
            1000 if size_in_name.group(2) == "l" else 1
        )
        if millilitres >= 250:
            return format_size(millilitres)
    if re.search(r"\bhalf\s+bottle\b", name) or category_title == "half bottles":
        return "375ml"
    for size_in_price in re.finditer(r"\b(\d+(?:\.\d+)?)\s*(ml|l)\b", price):
        millilitres = float(size_in_price.group(1)) * (
            1000 if size_in_price.group(2) == "l" else 1
        )
        if millilitres >= 1000:
            return format_size(millilitres)
    if re.search(r"\b(double\s+magnum|jeroboam)\b", text):
        return "3000ml"
    if re.search(r"\bmagnum\b", text):
        return "1500ml"
    if re.search(r"\b(imperial|methuselah)\b", text):
        return "6000ml"
    if re.search(r"\bsalmanazar\b", text):
        return "9000ml"
    if re.search(r"\bbalthazar\b", text):
        return "12000ml"
    if re.search(r"\bnebuchadnezzar\b", text):
        return "15000ml"
    if category_title == "large formats":
        return "1500ml"
    return "750ml"


def count_distinct_wines(data: list[dict[str, Any]]) -> int:
    identities = {
        (wine_identity(item), bottle_format(item, category))
        for category in data
        for section in category["sections"]
        for item in section["items"]
    }
    return len(identities)


UPDATED_AT_PATTERN = re.compile(
    r'^window\.WINE_DATA_UPDATED_AT[ \t]*=[ \t]*"([^"]*)";[ \t]*$',
    re.MULTILINE,
)
HONG_KONG_TIME = timezone(timedelta(hours=8))


def format_updated_date(timestamp: datetime) -> str:
    local = timestamp.astimezone(HONG_KONG_TIME)
    return f"{local.day} {local:%B} {local.year}"


def stamp_updated_date(path: Path, generated_at: datetime) -> None:
    try:
        source = path.read_text(encoding="utf-8")
        stat = path.stat()
        timestamp = generated_at.astimezone(HONG_KONG_TIME).isoformat(
            timespec="seconds"
        )
        assignment = f'window.WINE_DATA_UPDATED_AT = "{timestamp}";'
        if UPDATED_AT_PATTERN.search(source):
            stamped_source = UPDATED_AT_PATTERN.sub(assignment, source, count=1)
        else:
            stamped_source = f"{assignment}\n{source}"
        if stamped_source != source:
            path.write_text(stamped_source, encoding="utf-8")
            # Stamping metadata must not become a new wine-data modification.
            os.utime(path, ns=(stat.st_atime_ns, stat.st_mtime_ns))
    except OSError as error:
        raise WineDataError(f"could not save update date in {path}: {error}") from error


def updated_date_for_file(path: Path) -> str:
    try:
        source = path.read_text(encoding="utf-8")
        match = UPDATED_AT_PATTERN.search(source)
        if match:
            modified_at = datetime.fromisoformat(match.group(1))
            if modified_at.utcoffset() is None:
                raise ValueError("update timestamp must include a time zone")
        else:
            modified_at = datetime.fromtimestamp(path.stat().st_mtime, timezone.utc)
    except OSError as error:
        raise WineDataError(f"could not read modification date for {path}: {error}") from error
    except ValueError as error:
        raise WineDataError(f"invalid update timestamp in {path}: {error}") from error
    return format_updated_date(modified_at)


def register_fonts(cjk_font_path: Path | None) -> Fonts:
    reportlab_root = Path(__import__("reportlab").__file__).parent
    vera_path = reportlab_root / "fonts" / "Vera.ttf"
    vera_bold_path = reportlab_root / "fonts" / "VeraBd.ttf"
    if not vera_path.is_file() or not vera_bold_path.is_file():
        raise WineDataError("ReportLab bundled Vera fonts are unavailable")

    pdfmetrics.registerFont(TTFont("WineBody", str(vera_path)))
    pdfmetrics.registerFont(TTFont("WineBodyBold", str(vera_bold_path)))
    if cjk_font_path is None:
        cjk_font_path = Path(__file__).resolve().parents[1] / "fonts/noto-serif-tc/Regular.ttf"
    if not cjk_font_path.is_file():
        raise WineDataError(f"CJK font does not exist: {cjk_font_path}")
    pdfmetrics.registerFont(TTFont("WineCJK", str(cjk_font_path)))
    return Fonts(body="WineBody", body_bold="WineBodyBold", cjk="WineCJK")


def paragraph_styles(fonts: Fonts) -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()["Normal"]
    return {
        "cover_title": ParagraphStyle(
            "CoverTitle",
            parent=base,
            fontName="Times-Italic",
            fontSize=42,
            leading=46,
            textColor=BURGUNDY,
            alignment=TA_CENTER,
            spaceAfter=9,
        ),
        "cover_chinese": ParagraphStyle(
            "CoverChinese",
            parent=base,
            fontName=fonts.cjk,
            fontSize=35,
            leading=46,
            textColor=BURGUNDY,
            alignment=TA_CENTER,
            spaceAfter=16,
        ),
        "feature_name": ParagraphStyle(
            "FeatureName",
            parent=base,
            fontName=fonts.body_bold,
            fontSize=19,
            leading=24,
            textColor=BURGUNDY,
            alignment=TA_CENTER,
            spaceAfter=5,
        ),
        "feature_name_zh": ParagraphStyle(
            "FeatureNameZh",
            parent=base,
            fontName=fonts.cjk,
            fontSize=21,
            leading=28,
            textColor=BURGUNDY,
            alignment=TA_CENTER,
            spaceAfter=13,
        ),
        "feature_copy": ParagraphStyle(
            "FeatureCopy",
            parent=base,
            fontName=fonts.body,
            fontSize=11.6,
            leading=16.2,
            textColor=INK,
            alignment=TA_LEFT,
        ),
        "feature_copy_zh": ParagraphStyle(
            "FeatureCopyZh",
            parent=base,
            fontName=fonts.cjk,
            fontSize=11.6,
            leading=16.2,
            textColor=INK,
            alignment=TA_LEFT,
        ),
        "price": ParagraphStyle(
            "Price",
            parent=base,
            fontName=fonts.body_bold,
            fontSize=14.5,
            leading=20,
            textColor=BURGUNDY,
            alignment=TA_CENTER,
        ),
        "price_header": ParagraphStyle(
            "PriceHeader",
            parent=base,
            fontName=fonts.body_bold,
            fontSize=11.5,
            leading=14.5,
            textColor=BURGUNDY,
            alignment=TA_CENTER,
        ),
        "footer": ParagraphStyle(
            "Footer",
            parent=base,
            fontName=fonts.body,
            fontSize=8.6,
            leading=11.5,
            textColor=INK,
            alignment=TA_CENTER,
        ),
        "category_title": ParagraphStyle(
            "CategoryTitle",
            parent=base,
            fontName=fonts.body_bold,
            fontSize=25,
            leading=31,
            textColor=INK,
            alignment=TA_CENTER,
            spaceAfter=1,
        ),
        "category_title_zh": ParagraphStyle(
            "CategoryTitleZh",
            parent=base,
            fontName=fonts.cjk,
            fontSize=18,
            leading=24,
            textColor=INK,
            alignment=TA_CENTER,
            spaceAfter=13,
        ),
        "section": ParagraphStyle(
            "Section",
            parent=base,
            fontName=fonts.body_bold,
            fontSize=12.5,
            leading=16,
            textColor=INK,
            spaceBefore=9,
            spaceAfter=3,
            textTransform="uppercase",
        ),
        "section_zh": ParagraphStyle(
            "SectionZh",
            parent=base,
            fontName=fonts.cjk,
            fontSize=12.2,
            leading=16,
            textColor=INK,
            spaceBefore=9,
            spaceAfter=3,
        ),
        "regional_section": ParagraphStyle(
            "RegionalSection",
            parent=base,
            fontName=fonts.body_bold,
            fontSize=16,
            leading=20.5,
            textColor=INK,
            spaceBefore=15,
            spaceAfter=5,
            textTransform="uppercase",
        ),
        "regional_section_zh": ParagraphStyle(
            "RegionalSectionZh",
            parent=base,
            fontName=fonts.cjk,
            fontSize=14.5,
            leading=20.5,
            textColor=INK,
            spaceBefore=15,
            spaceAfter=5,
        ),
        "wine": ParagraphStyle(
            "Wine",
            parent=base,
            fontName=fonts.body,
            fontSize=12.5,
            leading=16,
            textColor=INK,
        ),
        "wine_bold": ParagraphStyle(
            "WineBold",
            parent=base,
            fontName=fonts.body_bold,
            fontSize=12.5,
            leading=16,
            textColor=INK,
        ),
        "wine_zh": ParagraphStyle(
            "WineZh",
            parent=base,
            fontName=fonts.cjk,
            fontSize=12.4,
            leading=16,
            textColor=MUTED,
        ),
        "ingredients": ParagraphStyle(
            "Ingredients",
            parent=base,
            fontName=fonts.body,
            fontSize=9,
            leading=11.5,
            textColor=MUTED,
        ),
        "ingredients_zh": ParagraphStyle(
            "IngredientsZh",
            parent=base,
            fontName=fonts.cjk,
            fontSize=9,
            leading=11.5,
            textColor=MUTED,
        ),
        "price_cell": ParagraphStyle(
            "PriceCell",
            parent=base,
            fontName=fonts.body_bold,
            fontSize=12.4,
            leading=16,
            textColor=INK,
            alignment=TA_CENTER,
        ),
        "index_title": ParagraphStyle(
            "IndexTitle",
            parent=base,
            fontName=fonts.body_bold,
            fontSize=23,
            leading=28,
            textColor=INK,
            alignment=TA_CENTER,
            spaceAfter=2,
        ),
        "index_title_zh": ParagraphStyle(
            "IndexTitleZh",
            parent=base,
            fontName=fonts.cjk,
            fontSize=16,
            leading=22,
            textColor=INK,
            alignment=TA_CENTER,
            spaceAfter=12,
        ),
        "priority_category_title": ParagraphStyle(
            "PriorityCategoryTitle",
            parent=base,
            fontName=fonts.body_bold,
            fontSize=25,
            leading=31,
            textColor=BURGUNDY,
            alignment=TA_CENTER,
            spaceAfter=1,
        ),
        "priority_category_title_zh": ParagraphStyle(
            "PriorityCategoryTitleZh",
            parent=base,
            fontName=fonts.cjk,
            fontSize=18,
            leading=24,
            textColor=BURGUNDY,
            alignment=TA_CENTER,
            spaceAfter=13,
        ),
        "priority_section": ParagraphStyle(
            "PrioritySection",
            parent=base,
            fontName=fonts.body_bold,
            fontSize=12.5,
            leading=16,
            textColor=BURGUNDY,
            spaceBefore=7,
            spaceAfter=2,
            textTransform="uppercase",
        ),
        "priority_section_zh": ParagraphStyle(
            "PrioritySectionZh",
            parent=base,
            fontName=fonts.cjk,
            fontSize=12.2,
            leading=16,
            textColor=BURGUNDY,
            spaceBefore=7,
            spaceAfter=2,
        ),
    }


def escape(value: Any) -> str:
    return (
        str(value or "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def chinese_wine_name(value: Any) -> str:
    """Use the embedded Latin font for all Latin text in CJK translations."""

    def latin_markup(text: str, keep_together: bool) -> str:
        result: list[str] = []
        position = 0
        for match in re.finditer(
            r"[A-Za-zÀ-ÖØ-öø-ÿ0-9][A-Za-zÀ-ÖØ-öø-ÿ0-9 .,'’&…/–—-]*",
            text,
        ):
            result.append(escape(text[position : match.start()]))
            latin = escape(match.group(0))
            if keep_together:
                latin = latin.replace(" ", "&nbsp;")
            result.append(f"<font name='WineBody'>{latin}</font>")
            position = match.end()
        result.append(escape(text[position:]))
        return "".join(result)

    parts = re.split(r"(「[^」]*」)", str(value or ""))
    return "".join(
        (
            "「"
            + latin_markup(part[1:-1], keep_together=True)
            + "」"
            if part.startswith("「") and part.endswith("」")
            else latin_markup(part, keep_together=False)
        )
        for part in parts
    )


def paragraphs(value: str) -> list[str]:
    return [part.strip() for part in re.split(r"\n\s*\n", value) if part.strip()]


def first_feature(data: list[dict[str, Any]]) -> dict[str, Any] | None:
    for category in data:
        if category.get("id") == "c0":
            for section in category["sections"]:
                if section["items"]:
                    return section["items"][0]
    return None


def resolve_asset(asset_root: Path, asset: str | None) -> Path | None:
    if not asset:
        return None
    path = Path(asset)
    if not path.is_absolute():
        path = asset_root / path
    return path if path.is_file() else None


def feature_copy_paragraphs(item: dict[str, Any], language: str) -> list[str]:
    suffix = "Zh" if language == "zh" else ""
    note = str(item.get(f"note{suffix}") or item.get(f"name{suffix}") or item["name"])
    return paragraphs(note)


def split_price(price: str) -> list[str]:
    fragments = [part.strip() for part in price.split("·") if part.strip()]
    return fragments or [price]


def price_components(price: str) -> dict[str, tuple[str, str]]:
    components: dict[str, tuple[str, str]] = {}
    for fragment in split_price(price):
        match = re.fullmatch(
            r"(Glass|Bottle)(?:\s*\(([^)]+)\))?\s+(\$[\d,]+)",
            fragment,
        )
        if match:
            label, size, amount = match.groups()
            components[label.lower()] = (amount, size or "")
    return components


def stacked_price(price: str) -> str:
    return "<br/>".join(escape(fragment) for fragment in split_price(price))


def add_welcome_page(
    story: list[Any], asset_root: Path, styles: dict[str, ParagraphStyle]
) -> None:
    logo_path = resolve_asset(asset_root, WELCOME_LOGO)
    if logo_path is None:
        raise WineDataError(f"welcome logo not found: {asset_root / WELCOME_LOGO}")
    logo = Image(str(logo_path), mask="auto")
    aspect = logo.imageHeight / logo.imageWidth
    logo.drawWidth = 11 * cm
    logo.drawHeight = logo.drawWidth * aspect
    logo.hAlign = "CENTER"
    divider = Rule(2.4 * cm, GOLD, 0.8)
    divider.hAlign = "CENTER"
    story.extend([
        Spacer(1, 7.8 * cm),
        logo,
        Spacer(1, 0.85 * cm),
        Paragraph("Master Wine List", styles["cover_title"]),
        Paragraph("葡萄酒及飲料全單", styles["index_title_zh"]),
        Spacer(1, 0.42 * cm),
        divider,
        Spacer(1, 5.3 * cm),
        Paragraph(
            "By Your Sommelier Team<br/><font color='#171411'>Benson, Marco and Jin</font>",
            ParagraphStyle(
                "WelcomeCredit", parent=styles["footer"], fontName="Times-Roman",
                fontSize=15, leading=24, textColor=MUTED,
            ),
        ),
    ])


def overview_entry(
    heading: Flowable, key: str, title: str, title_zh: str | None,
    styles: dict[str, ParagraphStyle],
) -> None:
    label = escape(title)
    if title_zh:
        cjk = styles["index_title_zh"].fontName
        label += f"<br/><font name='{cjk}' size='11'>{escape(title_zh)}</font>"
    heading.overview_entry = (key, label)


def add_feature_page(
    story: list[Any],
    item: dict[str, Any],
    asset_root: Path,
    styles: dict[str, ParagraphStyle],
    title: str,
    title_zh: str,
) -> None:
    story.append(Spacer(1, 1.05 * cm))
    heading = Paragraph(escape(title), styles["cover_title"])
    overview_entry(heading, "overview-feature", title, title_zh, styles)
    story.append(heading)
    story.append(Paragraph(escape(title_zh), styles["cover_chinese"]))

    photo = item.get("image") or ""
    embedded = re.fullmatch(r"data:image/jpeg;base64,([A-Za-z0-9+/]+={0,2})", photo)
    image_path = resolve_asset(asset_root, photo) if not embedded else None
    if embedded or image_path:
        image = Image(BytesIO(base64.b64decode(embedded[1], validate=True)) if embedded else str(image_path))
        max_width, max_height = 5.25 * cm, 6.15 * cm
        scale = min(max_width / image.imageWidth, max_height / image.imageHeight)
        image.drawWidth = image.imageWidth * scale
        image.drawHeight = image.imageHeight * scale
        image.hAlign = "CENTER"
        image_frame = Table([[image]], hAlign="CENTER")
        image_frame.setStyle(
            TableStyle(
                [
                    ("BOX", (0, 0), (-1, -1), 1.4, GOLD),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 8),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ]
            )
        )
        story.append(image_frame)
    else:
        story.append(Spacer(1, 5.8 * cm))

    story.append(Spacer(1, 0.32 * cm))
    english_name = f"{escape(item.get('v', ''))} {escape(item['name'])}".strip()
    story.append(Paragraph(english_name, styles["feature_name"]))
    chinese_name = item.get("nameZh")
    if chinese_name:
        story.append(Paragraph(chinese_wine_name(chinese_name), styles["feature_name_zh"]))

    english_copy = feature_copy_paragraphs(item, "en")
    chinese_copy = feature_copy_paragraphs(item, "zh")
    row_count = max(len(english_copy), len(chinese_copy))
    english_copy += [""] * (row_count - len(english_copy))
    chinese_copy += [""] * (row_count - len(chinese_copy))
    copy_table = Table(
        [
            [
                Paragraph(escape(english_copy[index]), styles["feature_copy"]),
                Paragraph(escape(chinese_copy[index]), styles["feature_copy_zh"]),
            ]
            for index in range(row_count)
        ],
        colWidths=[CATALOGUE_WIDTH / 2] * 2,
        hAlign="CENTER",
    )
    copy_table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    price_lines = "<br/>".join(escape(line) for line in split_price(item["price"]))
    detail = [copy_table, Spacer(1, 0.7 * cm), Paragraph(price_lines, styles["price"])]
    if item.get("layoutFeature"):
        chinese_prices = item.get("priceZh")
        if chinese_prices and chinese_prices != item["price"]:
            detail.append(Paragraph("<br/>".join(escape(line) for line in split_price(chinese_prices)), styles["feature_copy_zh"]))
        story.append(KeepInFrame(CATALOGUE_WIDTH, 13 * cm, detail, mode="shrink"))
    else:
        story.extend(detail)


def wine_name_cell(item: dict[str, Any], styles: dict[str, ParagraphStyle]) -> list[Any]:
    vintage = escape(item.get("v", "NV"))
    name = escape(item["name"])
    chinese_name = item.get("nameZh")
    name_flowables: list[Any] = [
        Paragraph(f"<b>{vintage}</b>  {name}", styles["wine"])
    ]
    if chinese_name:
        name_flowables.append(Paragraph(chinese_wine_name(chinese_name), styles["wine_zh"]))
    if item.get("ingredients"):
        name_flowables.append(Paragraph(escape(item["ingredients"]), styles["ingredients"]))
    if item.get("ingredientsZh"):
        name_flowables.append(
            Paragraph(chinese_wine_name(item["ingredientsZh"]), styles["ingredients_zh"])
        )
    return name_flowables


def catalogue_entry(cells: list[Any], widths: tuple[float, ...]) -> Table:
    return Table([cells], colWidths=widths, hAlign="LEFT", style=[
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 9),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
        ("LINEBELOW", (0, 0), (-1, -1), 0.25, RULE),
    ])


def wine_row(item: dict[str, Any], styles: dict[str, ParagraphStyle]) -> Table:
    return catalogue_entry([
        wine_name_cell(item, styles),
        Paragraph(stacked_price(item["price"]), styles["price_cell"]),
    ], (CATALOGUE_WIDTH - 3.8 * cm, 3.8 * cm))


def shared_price_style(
    styles: dict[str, ParagraphStyle], accent: colors.Color
) -> ParagraphStyle:
    return ParagraphStyle(
        "SharedPriceHeader",
        parent=styles["price_header"],
        textColor=accent,
    )


def wine_by_glass_header(
    styles: dict[str, ParagraphStyle], accent: colors.Color
) -> Table:
    header_style = shared_price_style(styles, accent)
    header = Table(
        [[
            "",
            Paragraph("Glass", header_style),
            Paragraph("Bottle", header_style),
        ]],
        colWidths=SERVICE_COLUMNS,
        hAlign="LEFT",
    )
    header.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "BOTTOM"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LINEBELOW", (1, 0), (-1, -1), 0.6, accent),
            ]
        )
    )
    return header


def wine_by_glass_row(
    item: dict[str, Any], styles: dict[str, ParagraphStyle]
) -> Table:
    components = price_components(item["price"])
    glass_amount, glass_size = components.get("glass", ("—", ""))
    bottle_amount, _ = components.get("bottle", ("—", ""))
    glass_markup = escape(glass_amount)
    if glass_size:
        glass_markup += f"<br/><font size='7.5'>({escape(glass_size)})</font>"
    return catalogue_entry([
        wine_name_cell(item, styles),
        Paragraph(glass_markup, styles["price_cell"]),
        Paragraph(escape(bottle_amount), styles["price_cell"]),
    ], SERVICE_COLUMNS)


def digestif_header(styles: dict[str, ParagraphStyle]) -> Table:
    return wine_by_glass_header(styles, INK)


def half_bottle_header(styles: dict[str, ParagraphStyle]) -> Table:
    return large_format_header(styles)


def half_bottle_row(item: dict[str, Any], styles: dict[str, ParagraphStyle]) -> Table:
    return large_format_row(item, styles)


def large_format_header(styles: dict[str, ParagraphStyle]) -> Table:
    header_style = shared_price_style(styles, INK)
    header = Table(
        [[
            "",
            Paragraph("Price", header_style),
            Paragraph("Format", header_style),
        ]],
        colWidths=SERVICE_COLUMNS,
        hAlign="LEFT",
    )
    header.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "BOTTOM"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LINEBELOW", (1, 0), (-1, -1), 0.6, INK),
            ]
        )
    )
    return header


def large_format_row(item: dict[str, Any], styles: dict[str, ParagraphStyle]) -> Table:
    amount, *format_parts = split_price(item["price"])
    format_label = " · ".join(format_parts) or "—"
    return catalogue_entry([
        wine_name_cell(item, styles),
        Paragraph(escape(amount), styles["price_cell"]),
        Paragraph(escape(format_label), styles["price_cell"]),
    ], SERVICE_COLUMNS)


def toc_paragraph(
    text: str,
    style: ParagraphStyle,
    level: int | None = None,
    toc_text: str | None = None,
) -> Paragraph:
    paragraph = Paragraph(text, style)
    if level is not None:
        paragraph.toc_level = level
        paragraph.toc_text = toc_text or re.sub(r"<[^>]+>", "", text)
    return paragraph


def framed_toc_heading(
    text: str,
    style: ParagraphStyle,
    accent: colors.Color,
    level: int | None = None,
    toc_text: str | None = None,
    regional: bool = False,
) -> Table:
    """Draw an in-page hierarchy marker while retaining its live TOC entry."""
    heading_style = ParagraphStyle(
        f"{style.name}Framed",
        parent=style,
        alignment=TA_CENTER,
        spaceBefore=0,
        spaceAfter=0,
    )
    heading = Table(
        [[Paragraph(text, heading_style)]],
        colWidths=[CATALOGUE_WIDTH],
        hAlign="LEFT",
    )
    vertical_padding = 6 if regional else 4
    heading.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), HEADING_PAPER),
                ("BOX", (0, 0), (-1, -1), 0.8 if regional else 0.6, accent),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), vertical_padding),
                ("BOTTOMPADDING", (0, 0), (-1, -1), vertical_padding),
            ]
        )
    )
    if level is not None:
        heading.toc_level = level
        heading.toc_text = toc_text or re.sub(r"<[^>]+>", "", text)
    return heading


def index_subcategory_label(category_id: str, section_name: str) -> str | None:
    if category_id not in INDEX_REGIONAL_CATEGORY_IDS:
        return None
    return INDEX_SUBCATEGORY_LABELS.get((category_id, section_name))


def regional_group(
    category_id: str, section: dict[str, Any]
) -> tuple[str, str, bool] | None:
    group = REGIONAL_GROUP_STARTS.get(category_id, {}).get(section["name"], ...)
    if group is ...:
        return None
    if group is None:
        return section["name"], section.get("nameZh", ""), False
    return group[0], group[1], True


@dataclass
class CatalogueRow:
    flowables: list[Flowable]
    continuation_header: Flowable | None = None
    starts_section: bool = False


def category_rows(
    category: dict[str, Any],
    styles: dict[str, ParagraphStyle],
    include_index_entries: bool,
) -> list[CatalogueRow]:
    category_id = category.get("id")
    priority = category_id in PRIORITY_CATEGORY_IDS
    category_style = styles[
        "priority_category_title" if priority else "category_title"
    ]
    category_zh_style = styles[
        "priority_category_title_zh" if priority else "category_title_zh"
    ]
    section_style = styles["priority_section" if priority else "section"]
    section_zh_style = styles["priority_section_zh" if priority else "section_zh"]
    accent = BURGUNDY if priority else INK
    headings: list[Flowable] = [
        toc_paragraph(
            escape(category["title"]),
            category_style,
            0 if include_index_entries else None,
        )
    ]
    if category.get("titleZh"):
        headings.append(Paragraph(escape(category["titleZh"]), category_zh_style))
    headings.append(Rule(CATALOGUE_WIDTH, accent, 0.8))
    headings.append(Spacer(1, 0.08 * cm))
    price_layout = category.get("id")
    column_header = None
    if price_layout == "c2":
        column_header = wine_by_glass_header(styles, BURGUNDY)
    elif price_layout == "c4":
        column_header = wine_by_glass_header(styles, INK)
    elif price_layout == "c17":
        column_header = half_bottle_header(styles)
    elif price_layout == "c18":
        column_header = large_format_header(styles)
    if column_header:
        headings.append(column_header)
    result: list[CatalogueRow] = []
    digestif_columns_active = False
    pending_headings: list[dict[str, Any]] = []
    detail_regions = {
        name: region
        for region in category.get("regionalNavigation", [])
        for name in region["sections"]
    }
    started_regions = set()
    for section in category["sections"]:
        if not section["items"]:
            if section.get("headingOnly"):
                pending_headings.append(section)
            continue
        continuation_header = column_header if result else None
        if result and (not section.get("hideHeading") or pending_headings):
            headings.append(Spacer(1, 0.16 * cm))
        if price_layout == "c3" and section["name"] == "Digestives - Grappa":
            column_header = digestif_header(styles)
            headings.append(column_header)
            continuation_header = None
            digestif_columns_active = True
        group = regional_group(price_layout, section)
        detail_region = detail_regions.get(section["name"])
        if detail_region and detail_region["name"] not in started_regions:
            started_regions.add(detail_region["name"])
            group = (detail_region["name"], detail_region["nameZh"], True)
        section_index_label = index_subcategory_label(price_layout, section["name"])
        section_level = None
        if include_index_entries:
            if detail_region:
                section_level = 2
            elif not group and section_index_label:
                section_level = 1
        section_label = section.get("nameEn", section["name"])
        heading = (
            escape(section_label)
            if (not group or group[2]) and not section.get("hideHeading")
            else ""
        )
        section_name_zh = section.get("nameZh")
        if price_layout == "c4" and section["name"] == "THE RITZ-CARLTON HK SIGNATURE WHISKEY":
            if section_name_zh:
                heading += (
                    f"<br/><font name='{section_zh_style.fontName}'>"
                    f"{escape(section_name_zh)}</font>"
                )
        elif heading and section_name_zh:
            heading += f" <font name='{section_zh_style.fontName}'>{escape(section_name_zh)}</font>"
        section_heading = (
            framed_toc_heading(
                heading,
                section_style,
                GOLD,
                section_level,
                section_index_label or section_label,
            )
            if heading
            else None
        )
        regional_heading = None
        if group:
            group_name, group_name_zh, _ = group
            group_text = escape(group_name)
            if group_name_zh:
                group_text += (
                    f" <font name='{styles['regional_section_zh'].fontName}'>"
                    f"{escape(group_name_zh)}</font>"
                )
            index_label = group_name if detail_region else section_index_label
            regional_heading = framed_toc_heading(
                group_text,
                styles["regional_section"],
                GOLD,
                1 if include_index_entries and index_label else None,
                index_label or group_name,
                regional=True,
            )
        row_builder = {
            "c2": wine_by_glass_row,
            "c4": wine_by_glass_row,
            "c17": half_bottle_row,
            "c18": large_format_row,
        }.get(price_layout, wine_row)
        if digestif_columns_active:
            row_builder = wine_by_glass_row
        for pending_heading in pending_headings:
            pending_text = escape(pending_heading["name"])
            if pending_heading.get("nameZh"):
                pending_text += (
                    f" <font name='{section_zh_style.fontName}'>"
                    f"{escape(pending_heading['nameZh'])}</font>"
                )
            headings.append(
                framed_toc_heading(pending_text, section_style, GOLD)
            )
            headings.append(Spacer(1, 0.12 * cm))
        pending_headings.clear()
        if regional_heading:
            headings.append(regional_heading)
        if regional_heading and section_heading:
            headings.append(Spacer(1, 0.12 * cm))
        if section_heading:
            headings.append(section_heading)
        def listing(item: dict[str, Any]) -> Table:
            if item.get("layoutSourceKey") and row_builder is wine_by_glass_row:
                # Imported listings can carry prices that do not fit Glass/Bottle columns.
                return wine_row(item, styles)
            return row_builder(item, styles)

        first, *rest = section["items"]
        result.append(CatalogueRow(
            [*headings, listing(first)],
            continuation_header,
            starts_section=bool(headings),
        ))
        result.extend(
            CatalogueRow([listing(item)], column_header)
            for item in rest
        )
        headings = []
    if pending_headings:
        names = ", ".join(section["name"] for section in pending_headings)
        raise WineDataError(
            f"heading-only section(s) have no following wines in "
            f"{category.get('title', 'category')!r}: {names}"
        )
    return result


def paginate_catalogue(rows: list[CatalogueRow], capacity: float) -> list[list[Flowable]]:
    """Choose page breaks from the actual wrapped heights, including headings."""
    def height(flowable: Flowable) -> float:
        return (
            flowable.wrap(CATALOGUE_WIDTH, capacity)[1]
            + flowable.getSpaceBefore()
            + flowable.getSpaceAfter()
        )

    heights = [sum(map(height, row.flowables)) for row in rows]
    headers = [
        height(row.continuation_header) if row.continuation_header else 0
        for row in rows
    ]
    n = len(rows)
    costs = [float("inf")] * n + [0.0]
    breaks = [0] * n
    # Prefer few pages, then even amounts of white space and clean section breaks.
    # A one- or two-row page should only survive when there is no practical fit.
    for start in range(n - 1, -1, -1):
        used = headers[start]
        for end in range(start + 1, n + 1):
            used += heights[end - 1]
            if used > capacity:
                break
            sparse = 2 if n > 2 and end - start < 3 else 0
            split_section = 0.02 if end < n and not rows[end].starts_section else 0
            cost = 1 + sparse + 0.3 * (1 - used / capacity) ** 2 + split_section + costs[end]
            if cost < costs[start]:
                costs[start], breaks[start] = cost, end
    if rows and not breaks[0]:
        raise WineDataError("a catalogue entry and its headings do not fit on an A4 page")

    pages = []
    start = 0
    while start < n:
        end = breaks[start]
        header = rows[start].continuation_header
        page = [header] if header else []
        page.extend(flowable for row in rows[start:end] for flowable in row.flowables)
        pages.append(page)
        start = end
    return pages


def create_overview_index(styles: dict[str, ParagraphStyle]) -> list[Any]:
    contents = TableOfContents(
        notifyKind="OverviewEntry", dotsMinLevel=-1,
        levelStyles=[ParagraphStyle(
            "OverviewCategory", parent=styles["wine_bold"],
            fontSize=14, leading=20, spaceBefore=0, spaceAfter=0,
            leftIndent=0, rightIndent=26, firstLineIndent=0,
        )],
        tableStyle=TableStyle([
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ("LINEBELOW", (0, 0), (-1, -1), 0.25, RULE),
        ]),
    )
    return [
        Spacer(1, 0.9 * cm),
        Paragraph("Overview Index", styles["index_title"]),
        Paragraph("總覽目錄", styles["index_title_zh"]),
        Rule(A4_WIDTH - 3.4 * cm, GOLD, 0.8),
        Spacer(1, 0.25 * cm),
        contents,
    ]


class GroupedIndex(TableOfContents):
    def wrap(self, availWidth: float, availHeight: float) -> tuple[float, float]:
        size = super().wrap(availWidth, availHeight)
        # ReportLab inserts a spacer row before entries with spaceBefore.
        rows = 0
        self.group_ends = []
        style = TableStyle([])
        for level, _, _, _ in self._lastEntries:
            title_row = rows + bool(self.getLevelStyle(level).spaceBefore)
            if level == 0:
                if rows:
                    self.group_ends.append(rows)
                style.add("LINEABOVE", (0, title_row), (-1, title_row), 0.45, GOLD)
            elif level == 2:
                style.add("TOPPADDING", (0, title_row), (-1, title_row), 2)
                style.add("BOTTOMPADDING", (0, title_row), (-1, title_row), 2)
            rows = title_row + 1
        if rows:
            self.group_ends.append(rows)
        self._table.setStyle(style)
        return size

    def split(self, availWidth: float, availHeight: float) -> list[Flowable]:
        row_offsets = list(accumulate(self._table._rowHeights, initial=0))
        offsets = [0] + [row_offsets[end] for end in self.group_ends]
        count = len(self.group_ends)
        best = [(count + 1, float("inf"))] * count + [(0, 0.0)]
        cuts = [0] * count
        # Use the fewest pages that fit, then balance their remaining white space.
        for start in range(count - 1, -1, -1):
            for end in range(start + 1, count + 1):
                unused = availHeight - (offsets[end] - offsets[start])
                if unused < 0:
                    break
                candidate = (1 + best[end][0], unused ** 2 + best[end][1])
                if candidate < best[start]:
                    best[start], cuts[start] = candidate, end
        if not cuts or best[0][0] > count:
            return super().split(availWidth, availHeight)

        pages = []
        table = self._table
        start = 0
        while cuts[start] < count:
            end = cuts[start]
            height = offsets[end] - offsets[start]
            first, table = table.splitOn(self.canv, availWidth, height + 1e-6)
            pages.extend([first, PageBreak()])
            start = end
        return [*pages, table]


def create_index(styles: dict[str, ParagraphStyle]) -> list[Any]:
    contents = GroupedIndex(tableStyle=TableStyle([
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    contents.levelStyles = [
        ParagraphStyle(
            "IndexCategory",
            parent=styles["wine_bold"],
            fontSize=14,
            leading=19,
            spaceBefore=10,
            leftIndent=0,
            rightIndent=30,
            firstLineIndent=0,
            textColor=INK,
        ),
        ParagraphStyle(
            "IndexSection",
            parent=styles["wine"],
            fontSize=12.5,
            leading=17,
            leftIndent=0.6 * cm,
            rightIndent=30,
            firstLineIndent=0,
            textColor=MUTED,
        ),
        ParagraphStyle(
            "IndexSubregion",
            parent=styles["wine"],
            fontSize=10.5,
            leading=13,
            leftIndent=1.2 * cm,
            rightIndent=30,
            firstLineIndent=0,
            textColor=MUTED,
        ),
    ]
    contents.dotsMinLevel = -1
    heading = Spacer(0, 0)
    overview_entry(
        heading, MASTER_INDEX_DESTINATION, MASTER_INDEX_TITLE, "目錄及葡萄酒全單", styles
    )
    return [heading, contents]


def catalogue_groups(data: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    front, master = [], []
    group = front
    for category in data:
        if category.get("id") == "c10":
            group = master
        if category.get("id") != "c0" and any(s["items"] for s in category["sections"]):
            group.append(category)
    return front, master


def add_catalogue_pages(
    story: list[Any], front: list[dict[str, Any]], master: list[dict[str, Any]],
    styles: dict[str, ParagraphStyle],
) -> None:
    story.append(NextPageTemplate("front-catalogue"))
    add_category_group(story, front, styles, is_master=False)
    if master:
        story.extend([NextPageTemplate("index"), PageBreak()])
        story.extend(create_index(styles))
        story.append(NextPageTemplate("master-catalogue"))
        add_category_group(story, master, styles, is_master=True)


def add_category_group(
    story: list[Any], catalogue: list[dict[str, Any]],
    styles: dict[str, ParagraphStyle], is_master: bool,
) -> None:
    for index, category in enumerate(catalogue):
        category_id = category.get("id")
        # Keep the short International Sparkling list with Italian Sparkling when adjacent.
        if category_id == "c26" and index and catalogue[index - 1].get("id") == "c8":
            continue
        rows = category_rows(category, styles, is_master)
        if not is_master:
            overview_entry(
                rows[0].flowables[0], f"overview-category-{index}",
                category["title"], category.get("titleZh"), styles,
            )
        if category_id == "c8" and index + 1 < len(catalogue):
            next_category = catalogue[index + 1]
            if next_category.get("id") == "c26":
                sparkling = category_rows(next_category, styles, is_master)
                if not is_master:
                    overview_entry(
                        sparkling[0].flowables[0], f"overview-category-{index + 1}",
                        next_category["title"], next_category.get("titleZh"), styles,
                    )
                sparkling[0].flowables.insert(0, Spacer(1, 0.6 * cm))
                rows.extend(sparkling)
        for page in paginate_catalogue(rows, CATALOGUE_BODY_HEIGHT):
            story.append(PageBreak())
            story.extend(page)


def draw_legal_footer(canvas: Any, document: BaseDocTemplate, include_page_number: bool) -> None:
    canvas.setFillColor(INK)
    canvas.setFont("WineBody", 7)
    canvas.drawCentredString(
        A4_WIDTH / 2,
        0.82 * cm,
        "All prices are in HK$ and subject to 10% service charge.",
    )
    canvas.drawCentredString(
        A4_WIDTH / 2,
        0.56 * cm,
        'All wines are inspected for quality. Wines priced over HK$10,000 are sold "AS-IS";',
    )
    canvas.drawCentredString(
        A4_WIDTH / 2,
        0.30 * cm,
        "no return or refund after the wine is opened.",
    )
    if include_page_number:
        canvas.drawRightString(A4_WIDTH - 1.7 * cm, 0.30 * cm, f"{document.page}")


def draw_page_header(canvas: Any, document: BaseDocTemplate) -> None:
    header_y = A4_HEIGHT - 1.17 * cm
    title = "TIN LUNG HEEN  |  MASTER WINE LIST"
    canvas.setFillColor(INK)
    canvas.setFont("WineBody", 7)
    canvas.drawString(1.7 * cm, header_y, f"{document.wine_count} selections")
    canvas.drawRightString(
        A4_WIDTH - 1.7 * cm,
        header_y,
        f"Updated {document.updated_date}",
    )
    canvas.setFont("WineBodyBold", 8.5)
    canvas.drawCentredString(A4_WIDTH / 2, header_y, title)


def overview_header(canvas: Any, document: BaseDocTemplate) -> None:
    canvas.bookmarkPage(OVERVIEW_INDEX_DESTINATION)
    catalogue_header(canvas, document)


def inner_page_header(canvas: Any, document: BaseDocTemplate, destination: str) -> None:
    catalogue_header(canvas, document)
    canvas.saveState()
    x, y = 1.7 * cm, 0.56 * cm
    canvas.setStrokeColor(GOLD)
    canvas.setLineWidth(0.8)
    canvas.lines([
        (x, y + 3, x + 7, y + 3),
        (x, y + 3, x + 3, y + 6),
        (x, y + 3, x + 3, y),
    ])
    canvas.setFillColor(MUTED)
    label = canvas.beginText(x + 11, y)
    label.setFont("WineBody", 8.5)
    label.textOut("Index / ")
    label.setFont("WineCJK", 8.5)
    label.textOut("目錄")
    canvas.drawText(label)
    canvas.linkRect(
        "", destination,
        (x - 5, y - 7, label.getX() + 6, y + 12), thickness=0,
    )
    canvas.restoreState()


def catalogue_header(canvas: Any, document: BaseDocTemplate) -> None:
    canvas.saveState()
    canvas.setFillColor(PAPER)
    canvas.rect(0, 0, A4_WIDTH, A4_HEIGHT, fill=1, stroke=0)
    canvas.setStrokeColor(INK)
    canvas.setLineWidth(0.75)
    canvas.line(1.7 * cm, A4_HEIGHT - 1.45 * cm, A4_WIDTH - 1.7 * cm, A4_HEIGHT - 1.45 * cm)
    draw_page_header(canvas, document)
    draw_legal_footer(canvas, document, include_page_number=True)
    canvas.restoreState()


def index_header(
    canvas: Any, document: BaseDocTemplate, styles: dict[str, ParagraphStyle]
) -> None:
    catalogue_header(canvas, document)
    for text, key, y in (("Index", "index_title", 2.9), ("目錄", "index_title_zh", 3.55)):
        title = Paragraph(text, styles[key])
        title.wrap(A4_WIDTH, A4_HEIGHT)
        title.drawOn(canvas, 0, A4_HEIGHT - y * cm)


def build_pdf(
    data: list[dict[str, Any]],
    asset_root: Path,
    output_path: Path,
    fonts: Fonts,
    wine_count: int,
    updated_date: str,
) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    styles = paragraph_styles(fonts)
    feature_frame = Frame(
        CATALOGUE_MARGIN, 1.1 * cm, CATALOGUE_WIDTH, A4_HEIGHT - 2.2 * cm,
        leftPadding=0, rightPadding=0, id="feature"
    )
    catalogue_frame = Frame(
        CATALOGUE_MARGIN, 1.35 * cm, CATALOGUE_WIDTH, CATALOGUE_FRAME_HEIGHT,
        leftPadding=0, rightPadding=0, topPadding=CATALOGUE_FRAME_PADDING,
        bottomPadding=CATALOGUE_FRAME_PADDING, id="catalogue"
    )
    overview_frame = Frame(
        1.7 * cm, 1.35 * cm, A4_WIDTH - 3.4 * cm, CATALOGUE_FRAME_HEIGHT,
        leftPadding=0, rightPadding=0, id="overview",
    )
    index_margin = 2.0 * cm
    index_frame = Frame(
        index_margin, 1.35 * cm, A4_WIDTH - 2 * index_margin, A4_HEIGHT - 5.4 * cm,
        leftPadding=0, rightPadding=0, id="index",
    )
    front_header = partial(inner_page_header, destination=OVERVIEW_INDEX_DESTINATION)
    master_header = partial(inner_page_header, destination=MASTER_INDEX_DESTINATION)
    document = WineListDocument(
        str(output_path),
        pagesize=A4,
        pageTemplates=[
            PageTemplate(id="welcome", frames=[feature_frame], onPage=catalogue_header),
            PageTemplate(id="overview", frames=[overview_frame], onPage=overview_header),
            PageTemplate(id="feature", frames=[feature_frame], onPage=front_header),
            PageTemplate(id="front-catalogue", frames=[catalogue_frame], onPage=front_header),
            PageTemplate(id="master-catalogue", frames=[catalogue_frame], onPage=master_header),
            PageTemplate(id="index", frames=[index_frame], onPage=partial(index_header, styles=styles)),
        ],
        title="Tin Lung Heen Master Wine List",
        author="Tin Lung Heen",
        subject="Customer wine list",
    )
    document.wine_count = wine_count
    document.updated_date = updated_date
    front, master = catalogue_groups(data)
    story: list[Any] = []
    add_welcome_page(story, asset_root, styles)
    story.extend([NextPageTemplate("overview"), PageBreak()])
    story.extend(create_overview_index(styles))
    feature = first_feature(data)
    if feature:
        category = next(category for category in data if category.get("id") == "c0")
        title, title_zh = ((category["title"], category["titleZh"]) if category.get("layoutRenamed")
                           else (FEATURE_TITLE, "本月葡萄酒推介"))
        story.extend([NextPageTemplate("feature"), PageBreak()])
        add_feature_page(story, feature, asset_root, styles, title, title_zh)
    add_catalogue_pages(story, front, master, styles)
    document.multiBuild(story)


def champagne_section_name(item: dict[str, Any]) -> str:
    name = normalize_wine_text(item.get("name"))
    for pattern, section in (("rose", "Rose"), ("blanc de blancs", "Blanc de Blancs"),
                             ("blanc de noirs", "Blanc de Noirs")):
        if re.search(rf"\b{pattern}\b", name):
            return section
    return ("Non-Vintage" if normalize_wine_text(item.get("v")) in ("", "nv", "n v", "non vintage")
            else "Vintage")


def standalone_guest_catalogue(data: list[dict[str, Any]]) -> list[dict[str, Any]]:
    placements: dict[str, dict[str, list[dict[str, Any]]]] = {}
    for category in data:
        if category.get("mergeInto") and not category.get("guestHiddenByDefault"):
            destination = placements.setdefault(category["mergeInto"], {})
            for section in category["sections"]:
                for item in section["items"]:
                    destination.setdefault(champagne_section_name(item), []).append(item)
    # Keep empty source categories to preserve the master-index boundary.
    visible = []
    for category in data:
        if category.get("guestHiddenByDefault") or category.get("mergeInto"):
            visible.append({**category, "sections": []})
        elif destination := placements.get(category["id"]):
            sections = category["sections"]
            missing = destination.keys() - {section["name"] for section in sections}
            if missing:
                raise WineDataError(f"Missing Champagne sections: {', '.join(sorted(missing))}")
            visible.append({**category, "sections": [
                {**section, "items": [*section["items"], *destination.get(section["name"], [])]}
                for section in sections
            ]})
        else:
            visible.append(category)
    return visible


def main() -> None:
    args = parse_args()
    try:
        data = standalone_guest_catalogue(load_wine_data(args.data))
        fonts = register_fonts(args.cjk_font)
        wine_count = count_distinct_wines(data)
        generated_at = datetime.now(HONG_KONG_TIME)
        updated_date = format_updated_date(generated_at)
        build_pdf(
            data,
            args.asset_root,
            args.output,
            fonts,
            wine_count,
            updated_date,
        )
        stamp_updated_date(args.data, generated_at)
    except WineDataError as error:
        print(f"PDF generation failed: {error}", file=sys.stderr)
        raise SystemExit(1) from error

    print(
        f"Generated {args.output} from {args.data} "
        f"({wine_count} selections, updated {updated_date})."
    )


if __name__ == "__main__":
    main()
