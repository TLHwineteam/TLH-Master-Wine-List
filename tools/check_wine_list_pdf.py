#!/usr/bin/env python3
"""Perform deterministic structural checks on a generated wine-list PDF."""

from __future__ import annotations

import argparse
from collections import Counter
from itertools import groupby
import sys
import unicodedata
from pathlib import Path

from pypdf import PdfReader

from generate_wine_list_pdf import (
    DEFAULT_APP_URL,
    FEATURE_TITLE,
    MASTER_INDEX_TITLE,
    WineDataError,
    catalogue_groups,
    count_distinct_wines,
    first_feature,
    load_wine_data,
    updated_date_for_file,
)


def fail(message: str) -> None:
    print(f"PDF validation failed: {message}", file=sys.stderr)
    raise SystemExit(1)


def check_overview(reader: PdfReader, page_texts: list[str], titles: list[str]) -> None:
    lines = [line.strip() for line in page_texts[1].splitlines()]
    if "Overview Index" not in lines or "總覽目錄" not in lines:
        fail("page 2 must be the bilingual overview index")
    overview = lines[lines.index("總覽目錄") + 1:]
    entries = [
        (int(line), overview[offset + 1])
        for offset, line in enumerate(overview[:-1])
        if line.isdecimal()
    ]
    if [title for _, title in entries] != titles:
        fail("the overview must list the front categories in order, then Index and Master Wine List")
    destinations = [target for _, target in internal_links(reader, 1)]
    if list(key for key, _ in groupby(destinations)) != [
        key for key, _ in groupby(page for page, _ in entries)
    ]:
        fail("the overview links do not match the printed page numbers")
    for page, title in entries:
        heading = "Index" if title == MASTER_INDEX_TITLE else title
        if not 3 <= page <= len(page_texts) or heading not in {
            line.strip() for line in page_texts[page - 1].splitlines()
        }:
            fail(f"overview entry {title!r} does not point to its heading")


def internal_links(reader: PdfReader, offset: int) -> list[tuple[list, int]]:
    links = []
    for ref in reader.pages[offset].get("/Annots", []):
        annotation = ref.get_object()
        if "/Dest" in annotation:
            page = reader.get_page_number(annotation["/Dest"][0].get_object()) + 1
            links.append((annotation["/Rect"], page))
    return links


def check_index_navigation(
    reader: PdfReader, page_texts: list[str], index_start: int, index_pages: list[str]
) -> None:
    index_end = index_start + len(index_pages)
    if not index_pages or index_end >= len(page_texts):
        fail("could not separate the detailed index from the catalogue")
    for offset, text in enumerate(page_texts):
        links = internal_links(reader, offset)
        if index_start <= offset < index_end:
            lines = [line.strip() for line in text.splitlines()]
            page_number = str(offset + 1)
            if page_number not in lines:
                fail(f"detailed index page {page_number} has no page number")
            entries = [
                int(line) for line in lines[lines.index(page_number) + 1:]
                if line.isdecimal()
            ]
            midpoint = float(reader.pages[offset].mediabox.width) / 2
            numbers = [target for rect, target in links if rect[0] > midpoint]
            labels = [target for rect, target in links if rect[0] < midpoint]
            if not entries or any(not index_end < page <= len(page_texts) for page in entries):
                fail(f"detailed index page {offset + 1} has invalid page numbers")
            if numbers != entries or labels != entries:
                fail(f"detailed index page {offset + 1} has missing or incorrect links")
        elif offset >= 2:
            footer_links = [target for rect, target in links if rect[3] < 35]
            expected_page = 2 if offset < index_start else index_start + 1
            if "Index / 目錄" not in text or footer_links != [expected_page]:
                fail(f"page {offset + 1} must link back to the index on page {expected_page}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Check the structure and live metadata in a generated wine-list PDF."
    )
    parser.add_argument("pdf_path", type=Path)
    parser.add_argument(
        "--data",
        type=Path,
        default=Path("data/wines.js"),
        help="source JavaScript data file (default: data/wines.js)",
    )
    parser.add_argument(
        "--app-url",
        default=DEFAULT_APP_URL,
        help=f"expected target for the first-page APP button (default: {DEFAULT_APP_URL})",
    )
    args = parser.parse_args()

    path = args.pdf_path
    if not path.is_file() or path.stat().st_size == 0:
        fail(f"missing or empty output: {path}")

    try:
        wine_data = load_wine_data(args.data)
        expected_count = count_distinct_wines(wine_data)
        expected_date = updated_date_for_file(args.data)
    except WineDataError as error:
        fail(str(error))

    reader = PdfReader(str(path))
    if len(reader.pages) < 3:
        fail("document must contain a welcome cover, overview and catalogue")

    first_page = reader.pages[0]
    width = float(first_page.mediabox.width)
    height = float(first_page.mediabox.height)
    if abs(width - 595.28) > 1 or abs(height - 841.89) > 1:
        fail(f"first page is not A4 portrait ({width:.2f} x {height:.2f} pt)")
    page_texts = [page.extract_text() or "" for page in reader.pages]
    first_page_text = page_texts[0]
    for label in ("Master Wine List", "By Your Sommelier Team", "Benson, Marco and Jin"):
        if label not in first_page_text:
            fail(f"the welcome cover is missing {label!r}")
    if not first_page.images:
        fail("the welcome cover is missing the restaurant logo")
    if "APP" not in first_page_text:
        fail("first page is missing the APP button")
    app_link_found = False
    for annotation_reference in first_page.get("/Annots", []):
        annotation = annotation_reference.get_object()
        action = annotation.get("/A")
        if action and action.get("/URI") == args.app_url:
            app_link_found = True
            break
    if not app_link_found:
        fail(f"first page APP button does not link to {args.app_url}")

    text = "\n".join(page_texts)
    for expected in (
        "Seasonal Selection",
        "Index",
        "All prices are in HK$",
        "Sparkling Wine",
    ):
        if expected not in text:
            fail(f"expected text not found: {expected!r}")
    feature = first_feature(wine_data)
    if feature and FEATURE_TITLE not in page_texts[2]:
        fail("Wine of The Month must follow the overview index")
    front, master = catalogue_groups(wine_data)
    overview_titles = ([FEATURE_TITLE] if feature else []) + [
        category["title"] for category in front
    ]
    if master:
        overview_titles.append(MASTER_INDEX_TITLE)
    check_overview(reader, page_texts, overview_titles)

    def comparable(value: str) -> str:
        # Some PDF font encodings extract combining marks as null glyphs.
        decomposed = unicodedata.normalize("NFD", value)
        return "".join(character for character in decomposed
                       if not character.isspace() and character != "\x00"
                       and not unicodedata.combining(character))

    compact_text = comparable(text)
    listings = Counter(
        comparable(item["name"] + (item.get("nameZh") or ""))
        for category in wine_data for section in category["sections"] for item in section["items"]
    )
    for label, occurrences in listings.items():
        if compact_text.count(label) < occurrences:
            fail(f"missing active listing or translation in the PDF: {label!r}")
    for page_number, page_text in enumerate(page_texts, start=1):
        for expected in (f"{expected_count} selections", f"Updated {expected_date}"):
            if expected not in page_text:
                fail(f"page {page_number} is missing metadata: {expected!r}")

    index_start = next(
        (
            page_number
            for page_number, page_text in enumerate(page_texts)
            if {"Index", "目錄"}.issubset(line.strip() for line in page_text.splitlines())
        ),
        None,
    )
    if index_start is None:
        fail("document must contain an index")
    index_pages = []
    for page_text in page_texts[index_start:]:
        if "Index / 目錄" in page_text:
            break
        index_pages.append(page_text)
    check_index_navigation(reader, page_texts, index_start, index_pages)
    index_lines = [
        line.strip()
        for line in "\n".join(index_pages).splitlines()
        if line.strip()
    ]
    index_order = (
        "Champagne - Connoisseur Collections",
        "Champagne",
        "Italian Sparkling",
        "Sparkling Wine",
        "White Wines - France",
        "White Wines - Italy",
        "White Wines - Europe",
        "White Wines - China",
        "White Wines - International",
        "Red Wines - France",
        "Red Wines - Italy",
        "Red Wines - Europe",
        "Red Wines - China",
        "Red Wines - International",
    )
    try:
        index_positions = [index_lines.index(title) for title in index_order]
    except ValueError as error:
        fail(f"index is missing a requested category: {error}")
    if index_positions != sorted(index_positions):
        fail("index categories are not in the requested order")
    if "Ritz Cuvée" in index_lines:
        fail("Ritz Cuvée must be nested under Champagne, not a separate category")

    # Catalogue edits may legitimately move category page numbers.
    if not any("Sparkling Wine" in (page.extract_text() or "") for page in reader.pages):
        fail("document is missing the Sparkling Wine category")

    champagne_pages = []
    for page in reader.pages:
        page_text = page.extract_text() or ""
        if "RITZ CUVÉE" in page_text and "NON-VINTAGE" in page_text:
            champagne_pages.append(page_text)
    if len(champagne_pages) != 1:
        fail("Champagne page must contain Ritz Cuvée and Non-Vintage sections")
    ritz_heading = champagne_pages[0].find("RITZ CUVÉE")
    non_vintage_heading = champagne_pages[0].find("NON-VINTAGE")
    if ritz_heading < 0 or ritz_heading >= non_vintage_heading:
        fail("Ritz Cuvée must appear above Non-Vintage in Champagne")

    magnums_pages = []
    for page in reader.pages:
        page_text = page.extract_text() or ""
        if "Large Formats" in page_text and "\n Price\n Format" in page_text:
            magnums_pages.append(page_text)
        elif magnums_pages:
            if any(f"\n {category['title']}\n" in page_text for category in wine_data):
                break
            magnums_pages.append(page_text)
    if not magnums_pages:
        fail("document must contain a Large Formats section")
    magnums_page = "\n".join(magnums_pages)
    red_heading = magnums_page.find("RED WINES")
    france_heading = magnums_page.find("FRANCE")
    if red_heading < 0 or france_heading < 0 or red_heading >= france_heading:
        fail("Large Formats page must show RED WINES above FRANCE")

    print(
        f"PDF validation passed: {path} "
        f"({len(reader.pages)} A4 pages, {path.stat().st_size:,} bytes)"
    )


if __name__ == "__main__":
    main()
