<div align="center">

# Zuotu-Youshi (`左图右史`)

**A 3D Historical Geography Sandbox & Zero-Dependency Local Primary-Source MCP Workbench for Reading Chinese Classics**

[![License: MIT](https://img.shields.io/badge/License-MIT-e2c285.svg)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/zzj815/zuotu-youshi?color=b5452f)](https://github.com/zzj815/zuotu-youshi/releases)
[![MapLibre GL](https://img.shields.io/badge/MapLibre_GL-5.24-38bdf8.svg)](https://maplibre.org/)
[![MCP](https://img.shields.io/badge/MCP-Zero_Dependency_Python-10b981.svg)](#connect-to-ai-clients-stdio-mcp)

[简体中文](./README.md) · **English**

### ▶ Live Demo (No Setup Required)

**[Open 3D Sandbox](https://zzj815.github.io/zuotu-youshi/web-3d/)** &nbsp;|&nbsp;
**[Chencang Raid (206 BCE)](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=chencang)** &nbsp;|&nbsp;
**[Red Cliffs (208 CE)](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=chibi)** &nbsp;|&nbsp;
**[Yinping Raid (263 CE)](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=yinping)** &nbsp;|&nbsp;
**[An Lushan Counterattack (755 CE)](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=anshi)** &nbsp;|&nbsp;
**[Chong'er's Exile (Story)](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=chonger)**

</div>

<br/>

![Chencang Raid 3D Tactical Campaign Replay](./docs/screenshots/02_chencang_campaign_3d.jpg)
<p align="center"><sub><i>Chencang Raid (206 BCE)</i> — Mapterhorn COP30 3D Qinling relief · A* ancient-road snapping · frontline breach & city capture</sub></p>

![Blue-Green Landscape 3D Tang Dynasty Map](./docs/screenshots/01_qinglv_tang_763.jpg)
<p align="center"><sub><i>Tang Dynasty (763 CE)</i> — Blue-green mineral landscape (zero modern buildings) · pre-modern rivers · strategic passes & prefectures</sub></p>

---

## Why Zuotu-Youshi?

Reading physical editions of *Shiji* (`史记`) and *Zizhi Tongjian* (`资治通鉴`) usually hits two walls:
1. **Flat maps hide real geography** — a line on paper cannot show how deep the Qinling valleys are, why Tongguan bottlenecks the Yellow River bend, or why Diaoyucheng held for 36 years;
2. **Unassisted LLMs hallucinate history** — mixing fictional novels (*Romance of the Three Kingdoms*) into standard histories, inventing classical quotes, or guessing historical coordinates.

**Zuotu-Youshi** splits the workflow cleanly into two decoupled pieces:
- **3D Historical Sandbox (`web-3d/`)**: Pure MapLibre GL JS 5.24 3D terrain with zero modern buildings. Paste (`Ctrl+V`) any campaign JSON from an LLM and watch routes, frontlines, clashes, and captures unfold on real mountain roads.
- **Zero-Dependency Local MCP (`tools-mcp/`)**: Pure Python standard-library Stdio MCP server giving any AI agent direct, low-token access to your local classics index, CHGIS counties, calibrated passes, and local historical atlases.

---

## Highlights

- **6 Historical Terrain Themes + Shang/Western Zhou to Modern Timeline (1600 BCE – 1948 CE)**: Four zero-building relief themes (`Blue-Green`, `Natural`, `Parchment`, `Dark Ink`), plus `Shaded Relief Pro` and `Vintage Satellite`; ships with original **Shang & Western Zhou (105 sites + 14 polities/peoples)** and **4-phase terrain-aligned Spring & Autumn atlases (437 verified capitals, states, towns & battlefields + Chu Wall, Qi Wall, Han Canal, 9 ancient marshes & 20 frontier ethnonyms)** plus an opt-in **5-era Ancient Yellow River / Ancient Ji & Yunmeng Marsh highlight layer** (off by default).
- **Paste-to-Replay (`Ctrl+V`) & Total-War-Style 2.5D Figurines**:
  - **8 Original Chinese Wargame Miniatures (63 KB total)**: Imperial palace capital, rammed-earth city gatehouse, stone mountain fortress pass, palisade military camp, mounted halberd general, light cavalry scout, shielded infantry, and multi-deck tower warship—auto-selected by settlement tier & unit type, auto-facing march direction, with dynamic faction banners that flip on capture;
  - **26 Corridors & A\* Ancient-Road Snapping**: Includes Silk Road, Tea-Horse Roads, Qinling/Shu/Taihang mountain passes, and Yangtze river lanes; active routes glow prominently while completed trails dim into the background;
  - **22 Built-in Classics Campaigns & Journeys**: Curated era-filtered gallery covering Spring & Autumn (Chengpu, Xiao Ambush, Boju), Warring States–Han (Guiling, Changping, Julu, Chencang, Jingxing, Mobei), Three Kingdoms–Jin (Guandu, Red Cliffs, Jieting, Yinping, Fei River), Sui–Tang (An Lushan, Caizhou Night Raid), Song–Ming (Caishi, Diaoyucheng, Defense of Beijing 1449, Sarhu), and non-combat journeys (Duke Wen of Jin & Zhang Qian), with one-click JSON export.
- **Built-in Reading Tools**: `WASD`/`Q`/`E` navigation, **Real-Time 3D Terrain Elevation Profile** (live SVG profile synced with march playback & distance ruler via DEM queries), **One-Click HD PNG Snapshot Export**, **3D Terrain Drawing Pen** (6 colors, freehand & arrow strokes anchored directly onto 3D relief, dashed/width controls, `Ctrl+Z` undo), historical march-distance ruler, and optional side-by-side high-res atlas viewer.
- **Zero-Dependency MCP Server (`history-kb`)**: 8 tools including `search_classics` (with sexagenary-cycle verified paragraph-level year filtering across all 32,723 paragraphs of *Zizhi Tongjian*), `read_classic_passage`, `get_chapter_outline` (all 130 *Shiji* chapters by title & 294 *Tongjian* volumes), `lookup_chronology` (841 BCE–1911 CE regnal/era year converter & contemporaneous rulers), `sync_parallel_timeline` (cross-state simultaneous rulers & primary-source events), `resolve_places` (covering 542 verified Pre-Qin sites + CHGIS + calibrated passes), `lookup_chgis_place`, and `lookup_tan_atlas`. Ships with a concise, non-rigid [AGENTS.md](./AGENTS.md).

---

## Quick Start

### 1. Run Locally in 30 Seconds (Zero External Data)

```bash
git clone https://github.com/zzj815/zuotu-youshi.git
cd zuotu-youshi
python -m http.server 8090
```

Open `http://localhost:8090/web-3d/`, load any built-in sample from the collapsible JSON drawer (`examples/`), or press **`Ctrl+V`** anywhere to play a campaign JSON.

### 2. Optional Local Data Extensions

| Module | Out of the Box | How to Unlock Locally |
| :--- | :---: | :--- |
| 6 3D themes, Shang/Zhou & Spring & Autumn atlases (542 sites), ancient Yellow River shifts, 3D elevation profile, HD PNG export, 26 corridors, 8 figurines & 22-campaign gallery | ✅ | Works immediately (also live on GitHub Pages) |
| 239 dynastic boundary snapshots & 227 calibrated passes | Optional | Run `python tools-mcp/update_jiangshan.py` (auto-syncs [jiangshan-map](https://github.com/DeanChensj/jiangshan-map), requires Node.js 18+) |
| CHGIS V6 (15,738 counties, 1820 hydro/roads, towns, Ming stations & Tea-Horse) | Optional | Download from [Harvard Dataverse](https://dataverse.harvard.edu/dataverse/chgis_v6) and run `build_chgis.py`, `build_hydro_and_roads.py` & `build_chgis_extras.py` |
| Local *Shiji* & *Zizhi Tongjian* FTS5 search with year filter | Optional | Place your legally owned EPUBs in `classics/`, run `build_classics.py` & `add_tongjian_years.py` |
| Side-by-side high-res historical atlas viewer | Optional | Place local JPG plates in `tan-atlas/` and run `build_tan_atlas_index.py` |

> This repository hosts **original code, sample campaign JSONs, and build scripts only**—no copyrighted books, scanned atlases, or third-party GIS packs are redistributed.

---

## Connect to AI Clients (Stdio MCP)

Works with Antigravity, DeepSeek Harness (DSH), Claude Code, Cursor, Cherry Studio, Hermes Agent, and any standard MCP host:

```json
{
  "mcpServers": {
    "history-kb": {
      "command": "python",
      "args": ["/path/to/zuotu-youshi/tools-mcp/history_kb_mcp.py"]
    },
    "jiangshan-atlas": {
      "command": "node",
      "args": ["/path/to/zuotu-youshi/jiangshan-map-main/scripts/mcp_server.js"]
    }
  }
}
```

Using a web LLM (Gemini / DeepSeek / ChatGPT)? Click **"复制提示词"** in the sidebar, paste the response JSON back onto the map with **`Ctrl+V`**.

## License & Acknowledgments

[MIT License](./LICENSE). Built with [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) (BSD-3), [maplibre-contour](https://github.com/onthegomap/maplibre-contour) (MIT), [Mapterhorn](https://mapterhorn.com/) (Copernicus DEM 30m), [OpenFreeMap](https://openfreemap.org/), [DeanChensj/jiangshan-map](https://github.com/DeanChensj/jiangshan-map), [Harvard & Fudan CHGIS V6](https://chgis.fas.harvard.edu/), and [MapStage](https://github.com/hopechen067/MapStage).
