<div align="center">

# 左图右史 (`zuotu-youshi`)

**置图于左，置书于右 —— 面向《史记》《资治通鉴》阅读的 3D 历史地理沙盘与零依赖本地原典 MCP 工作台**

[![License: MIT](https://img.shields.io/badge/License-MIT-e2c285.svg)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/zzj815/zuotu-youshi?color=b5452f)](https://github.com/zzj815/zuotu-youshi/releases)
[![MapLibre GL](https://img.shields.io/badge/MapLibre_GL-5.24-38bdf8.svg)](https://maplibre.org/)
[![MCP Stdio](https://img.shields.io/badge/MCP-Zero_Dependency_Python-10b981.svg)](#2-零第三方依赖本地原典与地名-mcp-tools-mcphistory_kb_mcppy)

**简体中文** | [English](./README.en.md)

### ▶ 零安装在线体验（Live Demo，无需任何数据配置）

**[打开 3D 沙盘](https://zzj815.github.io/zuotu-youshi/web-3d/)** &nbsp;·&nbsp;
**[体验：前206年 暗度陈仓](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=chencang)** &nbsp;·&nbsp;
**[体验：755年 安史之乱大反攻](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=anshi)** &nbsp;·&nbsp;
**[体验：200年 官渡之战](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=guandu)**

</div>

---

> **开箱即用说明**：直接克隆本仓库或访问在线 Demo，**不需要谭图、不需要古籍 EPUB、也不需要 CHGIS** 即可立刻使用 6 套 3D 山川底图、20 条核心军事山道、高频精校雄关以及全功能 `Ctrl+V` 战史推演引擎；本地按需运行脚本可逐步解锁 239 期历代疆域、CHGIS 15,738 古县治、本地《史记》《资治通鉴》原典检索与自有历史图集对照。

## 画面预览

### 1. 战史动态推演 · 前 206 年「暗度陈仓」（Mapterhorn 30m 3D 秦岭 + 古道自动贴合 + 防线破防与城池易主）

![前206年暗度陈仓 3D 战史推演](./docs/screenshots/02_chencang_campaign_3d.jpg)

### 2. 青绿山水 3D 历代全景 · 公元 769 年盛中唐（零现代建筑地貌 + 1820 古水系 + 战略雄关与郡县城邑）

![青绿山水 3D 历代全景](./docs/screenshots/01_qinglv_tang_769.jpg)

---

## 系统架构

```mermaid
flowchart LR
  User["读纸质《史记》《资治通鉴》"] --> AI["任意 AI 客户端 / 网页大模型<br/>DSH · Antigravity · Claude · DeepSeek · Qwen"]
  AI <-->|"Stdio MCP（零依赖）"| KB["history-kb MCP<br/>① search_classics (通鉴32,723段精确纪年)<br/>② resolve_places (5级精校批量查地名)<br/>③ lookup_chgis_place / lookup_tan_atlas"]
  AI <-->|"Stdio MCP"| JS["jiangshan-atlas MCP<br/>历代政区 / 人物年表"]
  AI -->|"一键复制战役 JSON (Ctrl+V)"| Web3D["web-3d/ 3D 历史沙盘<br/>Mapterhorn COP30 + 6套底图 + A*贴古道<br/>阵营防线 · 随军兵牌 · 交战易主 · 图集对照"]
```

---

## 核心特性

### 1. 无级缩放 3D 历史地理沙盘 (`web-3d/`)
- **6 套历史地貌底图一键切换**：
  - **零现代建筑古风地貌**：`青绿山水`、`自然地貌`、`复古羊皮`、`暗墨沙盘`（MapLibre GL JS 5.24 原生 GPU `color-relief` + 多向 `hillshade` + 实时等高线）；
  - **`精装浮雕`**：Esri Z13 制图级山体晕渲 + OpenFreeMap 纯自然林地/草地/裸岩地表覆盖（严格过滤现代建筑与公路）；
  - **`复古卫星`**：Esri 无字高清影像 + GPU 压暗高光/降饱和复古调色，近景细看钓鱼城、剑门关、白帝城、潼关绝壁。
- **高精地形与水系**：Mapterhorn **Copernicus DEM 30m**（`512px` 无损 WebP Terrarium，保留 AWS 备用源）+ `10m/50m` 近景等高线 + 自然河道多边形平滑交接。
- **战史动态推演引擎**（全局 `Ctrl+V` 粘贴 JSON 即刻播放，内置 3 场 `examples/` 示例战役）：
  - **古道自动吸附（A\* 寻路）**：行军路线自动贴合真实河谷山道与官道，不再直线翻山越岭；
  - **战术线型与沿途箭头**：区分主攻实线 (`main`)、奇袭虚线 (`flank`)、佯攻/撤退点线 (`feint` / `retreat`)；
  - **阵营防线与驻防据点**：支持防线 (`frontlines`) 与攻破撕裂 (`breachAt`)、驻防盾牌 (`garrison`)，攻破后自动翻色并切换阵营字头（支持如安史之乱两京 `唐 → 燕 → 唐` 二度易主）；
  - **交战事件与随军兵牌**：支持 `clash / siege / capture / ambush / fire` 与可一键开关的轻量移动兵牌；
  - **时空因果自动校准**：按贴路真实里程自动对齐「接触才交战、破防才易主、敌至才败退」；未识别地名自动 Toast 警示。
- **零数据优雅降级**：未安装任何外部数据包时自动切入轻量 3D 沙盘模式；已挂载本地图集时点右上角「谭」即可半屏并排 600% 滚轮看图。
- **交互工具**：`WASD` / 方向键漫游、`Q/E` 旋转、古代行军测距尺（直线公里 / 估古道 / 华里 / 步骑行军天数）。

### 2. 零第三方依赖本地原典与地名 MCP (`tools-mcp/history_kb_mcp.py`)
仅依赖 Python 3 内置标准库（`sqlite3 / json / re`），提供 **5 个**标准 Stdio MCP 工具：
- `search_classics`：本地 SQLite FTS5 全文检索《资治通鉴·胡三省注》与《史记三家注》（本地 0 token，自动繁简互通，支持《资治通鉴》32,723 段 60 干支校验精确公元年份 `year` / `year_to` 过滤，严格限制返回字数）；
- `read_classic_passage`：读取命中段落前后上下文；
- `resolve_places`：批量精确解析古今地名（与 3D 前端 100% 共享同一套 5 级优先级：精校雄关/战地 → CHGIS 当年有效 → 江山历代城邑 → 其余古迹及别名 → CHGIS 跨期兜底并标 `out_of_era`；未命中明确报 `MISS`）；
- `lookup_chgis_place`：按古今地名与年份查询 CHGIS V6 府州郡县精确坐标与置废区间；
- `lookup_tan_atlas`：按关键词、历史年份或经纬度检索本地历史地图集对应分幅与文件路径。

### 3. 开箱即用的伴读防幻觉规范 (`AGENTS.md`)
内置精简、非死板的 [AGENTS.md](./AGENTS.md)，自动约束 AI 客户端（DSH / Antigravity / Hermes / Claude Code / Cursor）：
- 先查本地 MCP，绝不编造古文引文、绝不猜坐标、绝不将《三国演义》《东周列国志》等演义混入正史；
- 联网补查采用**三级信源筛选**（优先原典古籍库与学术机构，严拒营销号/贴吧野史），按需输出 3D 沙盘 JSON。

---

## 目录结构

```text
zuotu-youshi/
├── index.html                     # GitHub Pages 入口跳转
├── AGENTS.md                      # 通用历史伴读防幻觉规范（供 DSH / Claude / Codex 等读取）
├── examples/                      # 3 场开箱即用的考据级战史推演 JSON
│   ├── 01_andu_chencang.json      # 前206年 · 暗度陈仓（秦岭防线撕裂）
│   ├── 02_anshi_counterattack.json# 755-757年 · 安史之乱大反攻（两京二度易主）
│   └── 03_guandu_battle.json      # 200年 · 官渡之战（火烧乌巢与全线反攻）
├── web-3d/                        # 纯静态 3D 沙盘前端（MapLibre GL JS 5.24）
│   ├── index.html
│   ├── style.css
│   ├── map.js
│   └── vendor/maplibre-contour.min.js
├── tools-mcp/                     # 数据构建脚本与零依赖 Stdio MCP 服务
│   ├── history_kb_mcp.py          # MCP 服务端（5 个工具）
│   ├── update_jiangshan.py        # 一键 git pull 增量同步上游「江山时序」并自动重导出
│   ├── build_classics.py          # 将个人 EPUB 构建为本地 FTS5 SQLite
│   ├── add_tongjian_years.py      # 60 干支数学校验，为《通鉴》全部 32,723 段写入精确年份
│   ├── build_chgis.py             # 导入 CHGIS V6 郡县数据
│   ├── build_hydro_and_roads.py   # 转换 CHGIS 1820 水系与官道 + 20 条山道
│   ├── build_tan_atlas_index.py   # 构建本地历史地图集 JPG 时空分幅索引
│   ├── export_landmarks.js        # 导出并精校 227 处战略雄关与古战场坐标
│   └── query_chgis.py
└── data/
    └── roads/
        └── strategic_mountain_roads.geojson   # 20 条核心军事山道（原创整理）
```

> **版权与数据声明**：本仓库**仅包含原创程序代码、示例战役脚本与数据构建工具**，不包含任何受版权保护的电子书、扫描版历史地图集或第三方历史 GIS 原始数据包。

---

## 快速上手

### 方式 A：零数据 30 秒本地启动（无需谭图、无需 EPUB、无需 CHGIS）
```bash
git clone https://github.com/zzj815/zuotu-youshi.git
cd zuotu-youshi
python -m http.server 8090
```
打开 `http://localhost:8090/web-3d/`，展开左侧「自定义标点 / 行军推演 JSON」点击「暗度陈仓 / 安史反攻 / 官渡之战」，或复制 `examples/` 中任意 JSON 按 **`Ctrl+V`** 即可开始推演。

### 方式 B：按需解锁完整历代疆域与本地原典 MCP
1. **一键解锁 239 期历代疆域与 227 处精校地标**（需 Node.js 18+，首次自动浅克隆公开上游 [DeanChensj/jiangshan-map](https://github.com/DeanChensj/jiangshan-map)，后续增量 `git pull`）：
   ```bash
   python tools-mcp/update_jiangshan.py
   ```
2. **可选 · CHGIS V6 古县治与 1820 水系官道**：从 [Harvard Dataverse CHGIS V6](https://dataverse.harvard.edu/dataverse/chgis_v6) 下载公开学术数据，运行 `build_chgis.py` 与 `build_hydro_and_roads.py`。
3. **可选 · 本地古籍原典检索**：将个人合法持有的《资治通鉴·胡三省注》《史记三家注》EPUB 放入 `classics/`，依次运行：
   ```bash
   python tools-mcp/build_classics.py
   python tools-mcp/add_tongjian_years.py
   ```
4. **可选 · 本地高清历史图集并排对照**：将自有 JPG 图幅放入 `tan-atlas/` 后运行 `python tools-mcp/build_tan_atlas_index.py`。

### 接入 AI 客户端（Stdio MCP）
支持 Antigravity、DeepSeek Harness (DSH)、Claude Code、Cursor、Cherry Studio、Hermes Agent 等任意标准 MCP 客户端：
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
若使用网页版 Gemini / DeepSeek / ChatGPT，点击沙盘左侧「复制提示词」发送给模型，将返回的 JSON 在沙盘页面按 **`Ctrl+V`** 即可联动。

---

## 致谢与第三方开源许可

- [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) (BSD-3-Clause)
- [onthegomap/maplibre-contour](https://github.com/onthegomap/maplibre-contour) (MIT)
- [DeanChensj/jiangshan-map](https://github.com/DeanChensj/jiangshan-map)（历代政区与城邑时序数据格式支持）
- [Harvard & Fudan CHGIS V6](https://chgis.fas.harvard.edu/)（中国历史地理信息系统学术数据支持）
- [MapStage](https://github.com/hopechen067/MapStage)（高性能渲染配置与动态行军交互启发）
- 公共在线地形与底图瓦片服务：Mapterhorn (Copernicus DEM 30m)、AWS Terrain Tiles、OpenFreeMap、Esri World Shaded Relief / World Imagery
