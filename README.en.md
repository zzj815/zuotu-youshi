<div align="center">

# Zuotu-Youshi (`左图右史`)

**A 3D Historical Geography Sandbox & Zero-Dependency Local Primary-Source MCP Server for Reading Chinese Classics (*Shiji* & *Zizhi Tongjian*)**

[![License: MIT](https://img.shields.io/badge/License-MIT-e2c285.svg)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/zzj815/zuotu-youshi?color=b5452f)](https://github.com/zzj815/zuotu-youshi/releases)
[![MapLibre GL](https://img.shields.io/badge/MapLibre_GL-5.24-38bdf8.svg)](https://maplibre.org/)
[![MCP Stdio](https://img.shields.io/badge/MCP-Zero_Dependency_Python-10b981.svg)](#2-zero-dependency-stdio-mcp-server-tools-mcphistory_kb_mcppy)

[简体中文](./README.md) | **English**

### ▶ Try the Zero-Config Live Demo

**[Open 3D Sandbox](https://zzj815.github.io/zuotu-youshi/web-3d/)** &nbsp;·&nbsp;
**[Demo: Chencang Raid (206 BCE)](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=chencang)** &nbsp;·&nbsp;
**[Demo: An Lushan Counterattack (755–757 CE)](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=anshi)** &nbsp;·&nbsp;
**[Demo: Battle of Guandu (200 CE)](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=guandu)**

</div>

---

> **Works out of the box with zero external data:** Clone the repo or open the Live Demo directly—**no copyrighted EPUBs, scanned atlases, or CHGIS packs required** to explore the 3D terrain themes, 20 ancient mountain corridors, calibrated passes, and `Ctrl+V` campaign replay engine. Optional local scripts progressively unlock 239 dynastic boundary snapshots, 15,738 CHGIS historical counties, local SQLite FTS5 primary-source search, and a side-by-side high-res atlas viewer.

## Screenshots

### 1. 3D Tactical Campaign Replay — *Chencang Raid (206 BCE)* (Mapterhorn COP30 Qinling Mountains + A\* Ancient-Road Snapping + Frontline Breach & City Capture)

![Chencang Raid 3D Tactical Campaign Replay](./docs/screenshots/02_chencang_campaign_3d.jpg)

### 2. Blue-Green Landscape 3D Dynastic View — *Tang Dynasty (769 CE)* (Zero Modern Buildings + Pre-Modern Rivers + Strategic Passes & Prefectures)

![Blue-Green Landscape 3D Tang Dynasty Map](./docs/screenshots/01_qinglv_tang_769.jpg)

---

## Architecture

```mermaid
flowchart LR
  User["Reading Shiji / Zizhi Tongjian"] --> AI["Any LLM / Agent Client<br/>DSH · Claude Code · Cursor · DeepSeek · Qwen · Gemini"]
  AI <-->|"Stdio MCP (Zero Deps)"| KB["history-kb MCP<br/>search_classics (32,723 year-tagged paragraphs)<br/>resolve_places (5-tier calibrated batch resolver)<br/>lookup_chgis_place / lookup_tan_atlas"]
  AI <-->|"Stdio MCP"| JS["jiangshan-atlas MCP<br/>Dynastic Polities & Biographies"]
  AI -->|"Paste Campaign JSON (Ctrl+V)"| Web3D["web-3d/ 3D Historical Sandbox<br/>Mapterhorn COP30 · 6 Themes · A* Ancient-Road Snapping<br/>Frontlines · Moving Unit Badges · Clashes & Captures"]
```

## Key Features

### 1. Interactive 3D Historical Geography Sandbox (`web-3d/`)
- **6 Historical Terrain Themes** (built on MapLibre GL JS 5.24 + **Mapterhorn Copernicus DEM 30m**):
  - **Zero-modern-building pure relief**: `Blue-Green Landscape (青绿山水)`, `Natural Relief`, `Antique Parchment`, `Dark Ink Sandbox`;
  - **`Shaded Relief Pro (精装浮雕)`**: Esri Z13 cartographic hillshade + OpenFreeMap natural landcover only (forest/grass/rock—strictly excluding urban buildings and modern roads);
  - **`Vintage Satellite (复古卫星)`**: Desaturated, glare-suppressed Esri imagery draped over 3D terrain for inspecting micro-scale cliffs and river bends (e.g., Diaoyucheng, Jianmenguan, Baidicheng, Tongguan).
- **Tactical Campaign Replay Engine** (paste any JSON anywhere via `Ctrl+V`, or try 3 curated campaigns in `examples/`):
  - **A\* Ancient-Road Snapping**: Marching arrows automatically hug real mountain valleys and imperial courier roads instead of cutting straight across ridges;
  - **Frontlines, Garrisons & Dynamic Ownership Flips**: Renders defensive frontlines (`frontlines`) with breach animations (`breachAt`), garrison shields (`garrison`), battle/siege/fire events (`clash / siege / capture / ambush / fire`), toggleable moving unit badges, and double-flip recaptures (e.g. Chang'an & Luoyang falling to Yan and recaptured by Tang);
  - **Automatic Contact-Time Causality**: Aligns battle triggers, frontline breaches, and enemy retreats to exact road-contact arrival times.
- **Built-In Utilities**: `WASD` + `Q/E` navigation, ancient marching distance ruler (km / ancient li / infantry & cavalry march days), and optional side-by-side 600% pan-zoom viewer for local historical atlas JPGs.

### 2. Zero-Dependency Stdio MCP Server (`tools-mcp/history_kb_mcp.py`)
Runs on **Python 3 standard library only** (`sqlite3 / json / re`) and exposes **5 MCP tools**:
- `search_classics`: Low-token local SQLite FTS5 search over *Zizhi Tongjian* (with Hu Sanxing commentary) and *Shiji* (with Three Commentaries), including **sexagenary-cycle (60 Gan-Zhi) mathematically verified paragraph-level year filtering (`-403..959`)**;
- `read_classic_passage`: Fetch surrounding paragraphs for context;
- `resolve_places`: Batch historical place-name resolver sharing the exact same **5-tier priority** as the 3D frontend (calibrated passes → active CHGIS V6 → Jiangshan settlements → landmark aliases → cross-era fallback with `out_of_era` flag; explicit `MISS` to stop coordinate hallucination);
- `lookup_chgis_place`: Query Harvard/Fudan CHGIS V6 county/prefecture lifespans and coordinates;
- `lookup_tan_atlas`: Search a local historical atlas JPG catalog by keyword, year, or coordinates.

### 3. Non-Rigid Anti-Hallucination Companion Spec (`AGENTS.md`)
Includes a concise [AGENTS.md](./AGENTS.md) for DSH, Claude Code, Cursor, Hermes, and Codex enforcing primary-source grounding (rejecting fictional romance/folklore), local-first MCP verification, and strict 3-tier web source vetting.

---

## Quick Start

### Option A: Zero-Data Instant Launch (30 seconds)
```bash
git clone https://github.com/zzj815/zuotu-youshi.git
cd zuotu-youshi
python -m http.server 8090
```
Open `http://localhost:8090/web-3d/`, expand the JSON drawer to click any built-in example (`暗度陈仓 / 安史反攻 / 官渡之战`), or paste any file from `examples/` with `Ctrl+V`.

### Option B: Unlock Full Dynastic Polities & Local Classics MCP
1. **Sync 239 dynastic GeoJSON snapshots & 227 calibrated landmarks** (requires Node.js 18+; shallow-clones [DeanChensj/jiangshan-map](https://github.com/DeanChensj/jiangshan-map) on first run, incremental `git pull` thereafter):
   ```bash
   python tools-mcp/update_jiangshan.py
   ```
2. **Optional — CHGIS V6**: Download public datasets from [Harvard Dataverse CHGIS V6](https://dataverse.harvard.edu/dataverse/chgis_v6) and run `tools-mcp/build_chgis.py` & `tools-mcp/build_hydro_and_roads.py`.
3. **Optional — Local Classics SQLite FTS5**: Place your legally owned *Zizhi Tongjian* / *Shiji* EPUB files in `classics/` and run `python tools-mcp/build_classics.py` + `python tools-mcp/add_tongjian_years.py`.

> **Copyright Notice**: This repository contains **only original code, build scripts, and sample campaign JSONs**. No copyrighted books, scanned historical atlases, or redistributed third-party GIS packs are included.

## License & Acknowledgments

Released under the [MIT License](./LICENSE). Built with [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) (BSD-3), [maplibre-contour](https://github.com/onthegomap/maplibre-contour) (MIT), [Mapterhorn](https://mapterhorn.com/) (Copernicus DEM 30m), [OpenFreeMap](https://openfreemap.org/), and inspired by [DeanChensj/jiangshan-map](https://github.com/DeanChensj/jiangshan-map), [CHGIS V6](https://chgis.fas.harvard.edu/), and [MapStage](https://github.com/hopechen067/MapStage).
