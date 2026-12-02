# Wine-list PDF generation

The PDF is generated from the same `data/wines.js` that powers the web app. It
does not scrape the browser or depend on the interactive UI, so it is suitable
for repeatable, print-ready customer copies.

The web toolbar omits the selection count and update date in both guest and
manager mode. In Manager Mode, select **Master Wine List** for the live guest
catalogue's wine count, style distribution, and price bands and medians for
Champagne, white wine, and red wine. Repeated
listings count once per wine, vintage and bottle size. The price bands use the
lowest listed 750 mL bottle price per selection, excluding glass and carafe
prices, non-standard formats and unpriced bottles. Manager **Change history**
retains its event times. In the toolbar, Search wines matches the adjacent
controls and sits just to the left of the direct PDF link and language switch.

The launch app uses the terminal manager theme. See [Manager
presentation](manager-catalogue.md#manager-presentation) for the separate
legacy restore archive.

Guest catalogue rows use ivory backgrounds, fine dividers, and dark text.
Vintage, name, and price align in columns where space permits; phones and
narrow panes place prices below the name. Displayed prices use `HK$` and
retain their original serving labels and sizes. These web presentation changes
do not affect manager mode, `data/wines.js`, or the PDF.

The date at the top right of every PDF page is the **generation date in Hong
Kong (UTC+8)**. It refreshes on every successful run even if an export carried
an older date or the file's modification time did not change. The generator
saves the same timestamp as `window.WINE_DATA_UPDATED_AT` in `data/wines.js`
without changing the wine entries.

On all devices the app's **PDF** button opens `TLH-Master-Wine-List.pdf`
directly in the browser's PDF viewer. A4 is preserved for print;
names, translations and prices are 12.4–12.5 pt. Entries have generous, consistent
space around their dividers across bottle, glass and spirits lists without
separating the English name from its translation. Pagination measures the
wrapped bilingual rows, keeps headings with their first listing, and balances
continuation pages to avoid one- or two-listing spillovers where space allows.
Serving-column labels repeat on continuation pages. Category order, the live
index and fixed price footers are preserved.
The first PDF page includes an **APP** button linking back to the deployed app.
It uses the same logo and sommelier credit as the web welcome screen. The
overview on page 2 lists the opening categories and ends with a link to
**Index and Master Wine List**.
The generated PDF must be included in the published site. The default app link
is `https://tlhwineteam.github.io/TLH-Master-Wine-List/?from=pdf`. The
`from=pdf` parameter lets the app skip its welcome cover on PDF returns. Use
`--app-url` with both the generator and checker if the deployment URL changes.
Normal openings without `from=pdf` show the “By Your Sommelier Team” welcome
cover, even if it was dismissed on an earlier visit. Tapping it enters the list.

## Setup

### iPad fullscreen viewing

On the published site, tap the four-corner fullscreen button beside **PDF**.
It is available in both customer and manager modes when the browser exposes an
enabled standard or WebKit fullscreen API. Tap it again to exit; browser exit
controls and Escape also update its state. Its label follows the selected
English/Traditional Chinese language. The header wraps on narrow screens.

Fullscreen is requested only after a tap, for the entire document (including
the animation studio, dialogs and overlays). Standard requests ask the browser
to hide navigation UI. Rejected requests show an explanation instead of
pretending fullscreen succeeded. Unsupported/restricted browsers hide the
button; try the published HTTPS site in Safari if a Home Screen app or embedded
browser does not expose it.

iPadOS controls the system status bar: fullscreen and **Add to Home Screen**
cannot guarantee removal of the time, battery or app name. This is not a native
kiosk app, does not alter iPad settings and does not enter fullscreen automatically.
Publish `index.html`, `js/app.js` and `css/style.css` together. Browser regression
coverage is in `tools/test_fullscreen.js`; load it in the app preview and await
`runFullscreenTests()`. Physical-iPad status-bar behaviour must be checked there.

### Home Screen status-bar blending

The Home Screen version deliberately keeps the iPadOS time/date/battery icons
visible. Apple launch metadata requests `black`, an opaque black system bar
with the page below it where iPadOS honours that setting. It no longer requests
the translucent system effect. The relative
`data/manifest.webmanifest` requests `standalone`, not a promise of system fullscreen.
It works whether the site is hosted at a domain root or a GitHub Pages
repository subpath. No service worker, offline cache or orientation lock is added.

The early bootstrap checks both `(display-mode: standalone)` and Apple's
`navigator.standalone`; either enables the `home-screen` class before the
stylesheet loads. Detection refreshes on display-mode changes and `pageshow`.
It does not depend on device-name sniffing or on Firebase/app initialization.

If iPadOS still reports a top safe area in Home Screen mode, the real
`#home-screen-status` element paints only
`env(safe-area-inset-top)` in the sidebar's dark colour. It follows the existing
customer/manager palette, including above the welcome and lock screens. The
page root also has an opaque dark background. Customer mode provides a dark
body fallback and a separate paper-coloured app background, rather than relying
on a root pseudo-element to influence native status-bar tinting. The body
reserves the safe area once; the app's minimum height excludes that inset.
The fixed tablet sidebar begins below it, and customer header controls stick
below it without counting the inset twice. Existing manager
header spacing, bottom safe areas and phone graphics limits are retained.
A zero inset adds no strip or extra space. Normal browser tabs are unchanged.

In customer Home Screen mode, the toolbar uses the same opaque charcoal as the
status backdrop and sidebar, with gold-on-dark controls and cream metadata.
This removes the cream-toolbar/dark-strip join rather than adding another
decorative band. The catalogue remains paper-coloured. The manager's existing
glass toolbar is not flattened or recoloured. No additional blur, animation or
canvas is introduced.

Phones start with compact text and can switch to the larger size with **A+**;
that phone preference is saved locally. Tablets and desktop always use the
larger reading size.

Publish `index.html`, `css/style.css` and `data/manifest.webmanifest` together.
For an existing version 3 installation, the opaque-bar revision only requires
replacing `index.html`; its stylesheet and manifest are unchanged. This revision
changes Apple launch metadata, so test a fresh Home Screen shortcut even if
ordinary page refreshes previously picked up the colour changes.
Fully close and reopen the Home Screen app. If iPadOS retains old launch
metadata, open the published site in Safari and use **Share → Add to Home Screen**
(with **Open as Web App** enabled where offered). Create and check the new
shortcut before removing the old one; ensure catalogue edits are synced/exported
first, since deleting an installed web app can remove local caches and sign-in.

On the physical iPad, check both orientations, customer and manager modes,
collapsed navigation, scrolling, the welcome screen and lock screens. The
system icons should remain legible on the dark strip and controls should never
sit beneath them. `runHomeScreenTests()` in `tools/test_fullscreen.js` exercises
the shipped standalone CSS with simulated 24px/zero insets; it does not emulate
Apple's system UI or verify the actual device. The first CSS-only release did
not produce the intended appearance on the reported iPad. The real-element
revision subsequently produced a dark strip in the device screenshot; the
opaque-black launch request was followed by the user's confirmation that the
blur problem was resolved. The final device-side settings were not recorded,
so do not attribute that outcome to the meta tag alone.
If the native grey strip persists, do not claim that a simulated dark strip
proves native recolouring: an iPadOS-owned bar may remain outside webpage control.
Apple's documented
[status-bar styles](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariHTMLRef/Articles/MetaTags.html)
distinguish opaque `black` from the previous `black-translucent` underlay.
Neither hides the status icons. A webpage cannot guarantee that iPadOS removes
its own native glass/scroll-edge effects.

### PDF dependencies

Use Python 3.9 or later and install the pinned PDF dependencies:

```sh
python3 -m pip install -r tools/requirements.txt
```

## Generate

Run this from the repository root after changing `data/wines.js`:

```sh
make -f tools/Makefile pdf-update
```

This generates and validates the PDF in order. Only `tools/Makefile` is
needed. To generate without running the checker, use
`make -f tools/Makefile pdf` or `python3 tools/generate_wine_list_pdf.py`.

On macOS, after the one-time setup, they can instead double-click
`scripts/generate-wine-list.command`. It generates, validates, and opens the
finished PDF automatically. If macOS blocks it the first time, Control-click
the file, select **Open**, then confirm. The generated customer file is always
`TLH-Master-Wine-List.pdf` in the repository root.

Publish the regenerated `data/wines.js` together with
`TLH-Master-Wine-List.pdf` after each wine-data update so the app and PDF share
the same saved date.

The two Ximenez Spinola sherries are bottle-only: Muy Viejo is HK$2,380 and
Old Harvest is HK$1,380. Their identifiers are displayed as **Solera 1918** and
**Solera 1964**, not harvest vintages or glass prices. Both English and Chinese
price fields use the amount alone (`$2,380` / `$1,380`), without a redundant
Bottle/原瓶 label or a glass price. Regression checks run with
`python3 -m unittest discover -s tools -p 'test_*.py'`.

For live manager additions, hiding/restoring, and deletion, see
[Shared manager catalogue](manager-catalogue.md). Export the shared catalogue
as `data/wines.js` before regenerating. Hidden entries are preserved in that
source for restoration but excluded from the customer PDF.

The default output is `TLH-Master-Wine-List.pdf`. It can be changed with
`--output`, and the source data can be changed with `--data`. Relative wine
images and the required `images/tin-lung-heen-logo.png` are resolved from the
repository root by default; use `--asset-root` to point to a different copy
of those assets.

```sh
python3 tools/generate_wine_list_pdf.py \
  --data data/wines.js \
  --asset-root . \
  --app-url https://example.com/wine-list/ \
  --output dist/customer-wine-list.pdf
```

The generator validates the `window.WINE_DATA = [...]` assignment before
building the PDF and fails with a clear error when a category, section, or wine
record is malformed.

## Bottom navigation subcategories

When the sidebar is hidden, **hold a category in the bottom navigation for
half a second** to open its subcategory list above the bar. Choose an entry to
open the same filtered wine page as the sidebar's subcategory button. A normal
tap still opens the entire category. Categories without sidebar subcategories
do not open an empty list.

Horizontal scrolling, pointer cancellation, leaving the bar, a second pointer,
or releasing before the hold threshold cancels the pending popup. Releasing
after a successful hold does not activate the category underneath. Close,
Escape, or pressing outside dismisses the list. Right-click, Arrow Up, and
Shift+F10 also open it for mouse and keyboard users. The dialog manages focus,
indicates the current subcategory, and scrolls long lists within the viewport.
It closes on navigation/rendering, sidebar restoration, search, resize, blur,
and document hiding so stale category lists cannot remain over a new page.
Customer and manager modes share the same category/group source and English/
Traditional Chinese labels, with light and dark readable popup styling.

Load `tools/test_bottom_navigation.js` in the browser preview, then run
`await runBottomNavigationTests()` and
`await runBottomNavigationTests('mouse')` to check hit-testing, timing,
cancellation, selection parity with the sidebar, localization, focus and
constrained-list scrolling.

### 2 November 2026 entry reconciliation

The source entries follow the revised restaurant PDF: Otazu is now 2018 in both
listings; the featured Penfolds is FWT 585 2021; Domaine Ponsot
Corton-Charlemagne 2012 is included in the featured whites; the sommelier
Palmer is 2005 at HK$8,380. Removed sold-out entries are CWT 521, Vorberg 2021,
Palmer 2013 and Beaucastel 2013. The updated Pauillac Chinese names are included.
Category/section titles, order, design and pagination rules are unchanged.
`tools/test_wine_list_entries.py` guards these corrections; revise its
reference-specific expectations when reconciling a later restaurant PDF.

### 3 November 2026 entry reconciliation

The revised 51-page restaurant reference adds eight distinct wines: Smith Haut
Lafitte Blanc 2013 (HK$2,880), Jean Chartron Clos de la Pucelle 2020 (HK$4,280),
Rauzan-Ségla 2014 (HK$2,280), Pontet Canet 2013 (HK$2,480), Charlopin Tissier
Les Longeroies 2023 (HK$1,580), Amiot-Servelle Les Charmes 2021 (HK$3,280),
Valtravieso Cerro Cerezo 2021 (HK$2,280) and Hamilton Russell 2025 (HK$1,280).
The Chartron and Amiot-Servelle also appear in Sommelier Selection with matching
names, vintages and prices. Arlanza is inserted between Ribera del Duero and
Costers del Segre as in the reference.

Mercurey Les Rochelles 2022, Chablis Les Preuses 2020 and Pommard Clos de la
Commaraine 2022 are removed only from Sommelier Selection; they remain on the
main list because the new reference still lists them there. Jean Fournier's
name gains the reference comma without changing its vintage or price.
The `c1` heading is now **Seasonal Selection / 季節精選**. Existing category IDs,
other section order, design and phone graphics budgets are retained.
The new Arlanza section is included in the web app's Spain navigation group.
Load `tools/test_wine_list_entries_ui.js` in the preview and run
`runWineEntryUITests()` for bilingual heading, grouped navigation and rendered
vintage/price checks against the shipped source, without Firebase writes.

### Chinese-name completeness

The 4 November audit found and filled 19 missing `nameZh` fields across the
734 shipped listings (677 distinct selections). Existing duplicate-wine
translations are reused where applicable; original cuvée/place names can remain
alongside Chinese descriptive text. English names, vintages, prices, bottle
formats and ordering are unchanged. This is a missing-name audit, not a claim
that every pre-existing translation is an official producer translation.

`test_every_entry_has_a_chinese_display_name` checks every source entry,
including hidden records, for a nonblank string containing Chinese characters.
The browser entry test also visits every category in Chinese mode to confirm a
Chinese primary name and the original English name are rendered together.
This covers shipped `data/wines.js`, not unexported Firebase additions; export
the current shared catalogue first to audit those with the same tests.

### External AI briefing

Manager mode includes an **Ask AI** button on each entry, separate from stock
and wine-selection controls. It prepares a short, wine-specific pre-service
briefing prompt instead of an extended research request. The requested response
has five scan-friendly headings: **SAY** (a two-sentence tableside pitch),
**TASTE** (identity and flavour cues), **SERVE** (temperature, decanting and bottle
condition), **PAIR** (two Cantonese dishes with reasons) and **REMEMBER**
(guest fit and one caution). It requests under 180 English words or 350 Chinese
characters, excluding source links and original wine names in Chinese.
The response follows the selected interface language and preserves the exact
wine, vintage, list category and price. Length is an instruction to the external
AI, not an app-enforced limit.
Clicking **Ask AI** starts copying the prompt and opens Copilot in the
same gesture, without displaying the prompt. Paste and send it there
using your own account. If copying fails, an inline message beside the wine
asks you to use HTTPS, allow clipboard access and retry. On iPhone, iPad
(including desktop-style iPad browser identification) and Android, it opens
`https://copilot.microsoft.com/` in a new tab instead of an unsupported custom
scheme. The wine-list tab remains open. A copy confirmation explains that the
prompt must be pasted and sent; if pop-ups are blocked, it tells the user to
allow them or open the website manually. No prompt or wine details are put in
the URL, and the new tab cannot access the wine-list window.
Desktop retains the app link,
`ms-copilot://`, registered by the Microsoft
Copilot installation on this Mac. Allow the browser's external-app prompt if
shown. Desktop devices need a Copilot installation that supports this scheme.
If the link is unavailable or blocked, open the installed app manually.
Nothing is automatically submitted;
there is no API key, backend, or in-app AI answer. The browser may still require
permission to open the installed app; the website cannot bypass that permission.
Prompts request at most two reliable source links when browsing is available,
explicit uncertainty when facts cannot be verified, and no invented facts,
awards, scores or tasting experience. Service advice and typical style are
guidance rather than confirmation of a particular bottle's condition.

The Wine of the Month page uses the image path specified by that wine's
`image` field. Relative image paths are resolved from `--asset-root`, so the
current `images/cos1982-magnum.png` is picked up
automatically. When an image is unavailable, the feature-page layout is
preserved with a blank image area rather than failing late in PDF rendering.
Available Wine of the Month images are shown within a thin gold frame.

English text uses ReportLab's bundled Vera fonts, which are embedded in the
document. Chinese uses an embedded subset of Noto Serif TC so glyphs remain
visible even in viewers without a local Chinese font. The build-time font
`fonts/noto-serif-tc/Regular.ttf` is a static weight-400 instance of Google
Fonts' `ofl/notoseriftc/NotoSerifTC[wght].ttf` (Git blob
`f27659681d4141ddc96fe29cccf77e23a3d3b639`), under the included SIL OFL.
It is not fetched by the browser. To override it with another licensed font:

```sh
python3 tools/generate_wine_list_pdf.py \
  --cjk-font /path/to/licensed-cjk-font.ttf
```

## Check the output

```sh
make -f tools/Makefile pdf-check
```

The check verifies that the PDF exists, is A4, has pages, contains the wine-list
and wine-of-the-month text, and displays the current deduplicated selection
count and source update date. It is structural validation, not a substitute for
visually inspecting a customer-facing revision.

## Layout and pagination

The welcome cover uses warm ivory paper, a burgundy title, the restaurant
logo and the sommelier credit. The next page is a bilingual overview with
clickable page references. Wine of the Month follows, with its centred bottle,
parallel bilingual copy and price stack, then Seasonal Selection and the other
opening categories. The overview's final link lands on the detailed index,
which remains immediately before the regional catalogue. Every page retains
the selection count, `Updated` date, page number and fixed legal footer.
The detailed index lists categories plus broad regional anchors (such as Tuscany,
Bordeaux, Burgundy, Germany, and Spain), alongside curated grape-style groups
for International Wines. It excludes smaller appellations, producer, and
estate highlights that are already visually distinct within the catalogue.
In the detailed index, each category or region name and its page number are
clickable. On the wine and beverage pages, the discreet **Index / 目錄** link
in the lower-left margin returns to the overview from opening sections and
to the detailed index from the master catalogue. Index entries use 14 pt
category labels and 12.5 pt subsection labels, with aligned page numbers and
no dotted leaders. Fine gold rules and extra space separate category groups.
The index balances these groups across pages and repeats the bilingual title
on each page. Catalogue categories
normally start on a new page. Rows use the full printable width, aligned
prices and consistent entry spacing. The catalogue is black, except for
burgundy headings and dividers used to distinguish Seasonal Selection,
Wine by the Glass, Premium Collection, and Sommelier Selection, as well as the
Wine of the Month page.

Regional catalogues use three levels of navigation: category titles, larger
regional headings, and smaller local appellation or producer headings. Regional
and local headings are centred in warm paper fills with thin gold
picture-frame rules for clearer scanning on screen and in print. For example,
Burgundy is displayed above Chablis and other Burgundian appellations, while
Bordeaux, Loire Valley, and Rhone Valley use the larger regional style.

The default catalogue typography is tuned for reading full A4 pages on an
11–13 inch iPad: wine names, Chinese translations, prices, hierarchy headings,
index entries, feature-page copy, and footers all use an enlarged tablet scale.

Pricing is formatted from each wine's existing `price` string. Mixed service
formats such as `Glass $388 · Bottle $1,980` are rendered as separate stacked
lines. Wine by the Glass is recognized as a shared-format category and uses
one `Glass` / `Bottle` column header with aligned numeric values below it;
non-standard glass sizes remain shown beneath the applicable glass price.
Whiskies use the same shared Glass/Bottle column treatment. Half Bottles show
the same shared `Price` and `Format` columns as Large Formats, displaying
their 375 ml format beside the price.
The digestif Grappa and Brandy & Cognac sections likewise share one
Glass/Bottle heading. Long Latin cuvée names inside Chinese quotation marks
are kept together to prevent broken words in narrow rows; all Latin text
within Chinese translations uses the embedded Latin font so accented names
remain legible.

Cocktails and mocktails may supply optional `ingredients` and `ingredientsZh`
fields. When present, both ingredient lists are rendered directly beneath the
drink name in both the PDF and the smart wine list, without affecting regular
wine entries. Whiskies are
allowed to continue after the final digestif entries when that avoids a sparse
spirits page.

The three alcohol-removed wines appear only under Wine by the Glass; they are
intentionally excluded from Beers & Beverages to avoid duplicate listings.

The generated source data is aligned to the supplied **20 October 2026**
reference list, with only the explicitly requested alcohol-removed and Terra
Costantino entries excluded.

The exact reference display typeface and label artwork are not included in
this repository, so the generator uses licensed/runtime-safe font fallbacks
and the supplied bottle image.
