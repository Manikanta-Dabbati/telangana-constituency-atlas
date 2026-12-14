# Telangana Atlas · తెలంగాణ అట్లాస్

> Interactive bilingual (**English / తెలుగు**) administrative & electoral constituency atlas for Telangana — pairing a zero-dependency SVG web map with a Python geospatial & operations-research delimitation pipeline.

[![Frontend](https://img.shields.io/badge/Frontend-Vanilla%20JS%20%2B%20SVG%20(Zero%20Deps)-0f766e.svg)](#how-it-works)
[![Pipeline](https://img.shields.io/badge/Pipeline-Python%203%20%7C%20NumPy%20%7C%20SciPy-2563eb.svg)](#engineering--delimitation-math)
[![Bilingual](https://img.shields.io/badge/Languages-English%20%7C%20%E0%B0%A4%E0%B1%86%E0%B0%B2%E0%B1%81%E0%B0%97%E0%B1%81-d97706.svg)](#map-modes--search-scope)
[![Offline Ready](https://img.shields.io/badge/Offline%20Bundle-Single%20HTML%20Release-7c3aed.svg)](#offline-single-file-release)

**తెలంగాణ అట్లాస్** అనేది తెలంగాణ జిల్లాలు, మండలాలు, రెవెన్యూ గ్రామాలు, GHMC వార్డులు, అసెంబ్లీ (MLA) మరియు లోక్‌సభ (MP) నియోజకవర్గాలను ఆంగ్లం మరియు తెలుగులో అన్వేషించేందుకు రూపొందించిన ఇంటరాక్టివ్ మ్యాప్. 2011 జనాభా లెక్కలు మరియు WorldPop డేటా ఆధారంగా **179 MLA / 26 MP** పునర్విభజన నమూనాలను కూడా ఇందులో చూడవచ్చు.

---

## Disclaimer & Known Limitations

> **Important:** The 179-seat Assembly and 26-seat Lok Sabha views are **hypothetical exploratory models**, **not** official Election Commission or Delimitation Commission proposals.

- **Census baseline:** Population projections and balancing use the **2011 Census** total (`35,003,674`) calibrated with WorldPop ~1 km raster data — no official post-2011 census counts are used.
- **Boundary coverage gaps:** Out of `617` LGD mandals, `43` lack polygon geometry (`574` mapped). Out of `11,285` revenue villages, `822` lack polygons (`10,463` mapped).
- **Grid edge cells:** `3` minor edge cells remain unassigned in the hypothetical 179-seat MLA raster grid (`dist/sources-census.html`).
- **Urban boundary review:** Seat labels around **Hanumakonda / Thousand Pillar Temple** are intentionally withheld pending urban-ward boundary verification (`sources-assembly.md`, `dist/app.js`).
- **External raw inputs:** Large raw inputs required to re-run Python builders from scratch (WorldPop GeoTIFF, NWDP EPSG:7755 village ZIP, BharatMaps KML) are **not bundled** in git; prebuilt JS data modules live under `dist/data/` so the web atlas runs immediately.
- **Generator parity:** `dist/data/district-demography.js`, `ghmc-wards.js`, and `village-pins.js` are committed as built data assets; their standalone Python generator scripts are not included in this repository.

---

## Map Modes & Search Scope

Switch seamlessly between **6 interactive modes**, overlay live OpenStreetMap/Overpass roads & water at zoom `>= 9.5x`, isolate any district/constituency with SVG `clipPath`, or jump straight to your current GPS location:

| # | Map Mode | What You Can Explore |
|---:|---|---|
| **1** | **Official Boundaries** | Current Telangana administrative & electoral layout (33 districts, 119 MLA seats) |
| **2** | **2011 Census** | 7 district-level demographic metrics & totals summing to `35,003,674` |
| **3** | **Current 17 MP Seats** | Existing Lok Sabha constituency boundaries and Assembly composition |
| **4** | **179-Seat MLA Proposal** | Hypothetical equal-population Assembly expansion model numbered across districts |
| **5** | **26-Seat MP Proposal (from 119 MLAs)** | Balanced Lok Sabha grouping built from adjacent existing Assembly segments |
| **6** | **26-Seat MP Proposal (from 179 MLAs)** | Grouped Lok Sabha model built from `5–9` whole proposed 179 MLAs within `±7.5%` tolerance |

### Bilingual (`EN / తెలుగు`) Searchable Entities
- **33** Districts · **119** Official MLA Constituencies · **17** Official Lok Sabha Constituencies
- **617** LGD Mandals (`574` with polygons) · **11,285** Revenue Villages (`10,463` with polygons)
- **145** GHMC Wards · **70** Curated Landmarks & Places · **11,285** Village PIN Codes

---

## How It Works

```mermaid
flowchart LR
    A["Open Sources\n(SoI, LGD, NWDP EPSG:7755,\nWorldPop, BharatMaps, Natural Earth)"] --> B["build-admin.py\nInverse LCC -> WGS84\n& LGD validation"]
    A --> C["build-parliament.py\nKML -> MP GeoJSON/JS"]
    A --> D["build-scenario.py\nWorldPop calibration +\n24-angle grid bisection (179 MLA)"]
    D --> E["balance_parliament.py\n& build-grouped-mp.py\nSciPy HiGHS MILP + SA (26 MP)"]
    B --> F["dist/\nZero-dep SVG Web App"]
    C --> F
    E --> F
    F --> G["build-offline.py\nSingle-File Offline HTML\n(Release Asset)"]
```

### Engineering & Delimitation Math
- **Coordinate Projection (`build-admin.py`):** Custom inverse Lambert Conformal Conic projection converting Indian `EPSG:7755` NWDP village coordinates to `WGS84`, validated against September 2026 LGD snapshots.
- **179-Seat Contiguous Partitioning (`build-scenario.py`):** Calibrates WorldPop ~1 km population cells to 2011 Census district totals, allocates seats via largest-remainder apportionment, splits districts using **24-angle connected grid bisection**, and traces orthogonal pixel-to-polygon SVG rings.
- **26-Seat Parliamentary Balancing (`balance_parliament.py`, `build-grouped-mp.py`):** Enumerates connected subgraphs solved with **SciPy HiGHS MILP**, plus multi-start **Simulated Annealing + MILP recombination** ensuring each proposed MP groups `5–9` contiguous proposed MLAs within `±7.5%` population deviation.
- **Zero-Dependency Cartography (`dist/app.js`, `geo.js`, `admin.js`):** Pure ES6+ SVG rendering with spatial grid lookup indexing, SVG `clipPath` isolation, browser Geolocation, and optional zoom-gated Overpass/OSM context layers.
- **Offline Bundling (`build-offline.py`):** Inlines CSS, JS, icons, and source attribution pages into a single portable HTML file.

---

## Offline Single-File Release

Want to open the entire atlas **offline** without running a server? Download `Telangana-Atlas-MLA-Groups.html` (~22.7 MB) from the **Releases (`v1.0.0`)** tab and open it directly in any modern browser.

---

## Local & LAN Quick Start

### 1. Serve the Web App (Zero Build Step)

Using **Python**:
```bash
python -m http.server 8080 --bind 0.0.0.0 --directory dist
```
Or using **Node.js** (e.g., `npx serve`):
```bash
npx serve dist -l 8080
```
- **Desktop:** `http://localhost:8080/`
- **Phone / Tablet (same Wi-Fi or Hotspot):** `http://<your-PC-LAN-IP>:8080/`

### 2. Rebuild Pipeline / Generate Offline HTML (Optional)

```bash
python -m venv .venv
# Windows: .venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt

# Bundle dist/ into a single portable HTML file:
python build-offline.py Telangana-Atlas-MLA-Groups.html
```

*Re-running `build-admin.py`, `build-parliament.py`, or `build-scenario.py` requires the external raw datasets documented in `sources-*.md`.*

### 3. Automated Invariant Checks
The local development workspace verifies LGD totals, point-in-polygon anchors, spatial index lookups, `35,003,674` Census sums, `±7.5%`/`±8%` seat population tolerances, and DOM interactions headlessly via Node.js (`node:vm`, `node:assert/strict`) + LinkeDOM scripts kept outside the web bundle (`.work-admin/` locally).

---

## Repository Structure

```text
telangana-constituency-atlas/
├── dist/                      # Ready-to-serve static web app
│   ├── index.html
│   ├── app.js, geo.js, admin.js, style.css, icon.svg
│   ├── sources.html, sources-admin.html, sources-census.html
│   └── data/                  # Prebuilt JS geometry & attribute bundles
├── balance_parliament.py      # 26-MP MILP balancer (from 119 MLAs)
├── build-admin.py             # EPSG:7755 -> WGS84 & LGD validator
├── build-grouped-mp.py        # 26-MP SA + MILP grouper (from 179 MLAs)
├── build-offline.py           # Single-file HTML offline bundler
├── build-parliament.py        # BharatMaps KML -> parliamentary JS
├── build-scenario.py          # WorldPop calibration & 179-MLA bisection
├── sources-*.md               # Open-data source notes & attribution
├── requirements.txt           # Python pipeline dependencies (numpy, scipy, Pillow)
└── README.md
```

---

## Data Sources & Attribution

Detailed provenance, licenses, and commit/source references are maintained inside the repository:
- [sources-districts.md](https://github.com/Manikanta-Dabbati/telangana-constituency-atlas/blob/main/sources-districts.md) · [sources-assembly.md](https://github.com/Manikanta-Dabbati/telangana-constituency-atlas/blob/main/sources-assembly.md) · [sources-context.md](https://github.com/Manikanta-Dabbati/telangana-constituency-atlas/blob/main/sources-context.md) · [sources-places.md](https://github.com/Manikanta-Dabbati/telangana-constituency-atlas/blob/main/sources-places.md)
- Interactive attribution pages in [dist/sources.html](https://github.com/Manikanta-Dabbati/telangana-constituency-atlas/blob/main/dist/sources.html), [dist/sources-admin.html](https://github.com/Manikanta-Dabbati/telangana-constituency-atlas/blob/main/dist/sources-admin.html), and [dist/sources-census.html](https://github.com/Manikanta-Dabbati/telangana-constituency-atlas/blob/main/dist/sources-census.html).

*(Built with open Indian geospatial, electoral, and census data plus Natural Earth public-domain vectors and live OpenStreetMap/Overpass overlays at high zoom.)*
