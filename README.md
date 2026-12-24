# 左图右史 (`zuotu-youshi`) · v0.1

> 置图于左，置书于右 —— 面向《史记》《资治通鉴》纸质书阅读的 **3D 历史地理沙盘** 与 **低 Token 本地原典 MCP 伴读工作台**。

本系统不内置对话窗口，而是作为**副屏 3D 历史沙盘**与**标准化 Stdio MCP 工具服务端**，无缝对接各类本地 AI 客户端（Antigravity、DeepSeek Harness / DSH、Hermes Agent、Claude Code、Cherry Studio 等）或网页版大模型（通过 `Ctrl+V` 粘贴标准战役 JSON 即可驱动战史推演）。

---

## 核心特性（v0.1）

### 1. 无级缩放 3D 历史地理沙盘 (`web-3d/`)
- **6 套历史地貌底图一键切换**：
  - **零现代建筑古风地貌**：`青绿山水`、`自然地貌`、`复古羊皮`、`暗墨沙盘`（MapLibre GL JS 5.24 原生 GPU `color-relief` + 多向 `hillshade` + 实时等高线）；
  - **`精装浮雕`**：Esri Z13 制图级山体晕渲 + OpenFreeMap 纯自然林地/草地/裸岩地表覆盖（严格过滤现代建筑与公路）；
  - **`复古卫星`**：Esri 无字高清影像 + GPU 压暗高光/降饱和复古调色，便于近景细看钓鱼城、剑门关、白帝城、潼关等绝壁与河弯。
- **近景真实江面与微地形**：Mapterhorn **Copernicus DEM 30m**（`512px` 无损 WebP Terrarium，保留 AWS Terrarium 备用源）+ `10m/50m` 近景等高线 + Z10+ 真实河道多边形平滑交接。
- **多源历史图层**：历代政权疆域、郡/州/府边界、CHGIS 历代县治（古名/今名/置废跨度）、战略雄关、1820 前现代水系、古代官道与 20 条核心军事山道、古河道变迁对照。
- **战史动态推演引擎**（全局 `Ctrl+V` 粘贴 JSON 启动，未载入时完全隐藏）：
  - **古道自动吸附（A\* 寻路）**：行军路线自动贴合真实河谷山道与官道，不再直线翻山越岭；
  - **战术线型与沿途箭头**：区分主攻实线 (`main`)、奇袭虚线 (`flank`)、佯攻/撤退点线 (`feint` / `retreat`)；
  - **阵营防线与驻防据点**：支持阵营防线 (`frontlines`)、防线攻破联动 (`breachAt`)、据点驻防盾牌 (`garrison`)，攻破后自动翻色并切换阵营字头（支持两京二度易主）；
  - **交战事件与随军兵牌**：支持 `clash`（交战）、`siege`（围城）、`capture`（易主）、`ambush`（伏击）、`fire`（火攻）动态标识与可一键隐藏的轻量移动兵牌；
  - **时空因果自动校准**：引擎按贴路里程自动对齐「接触才交战、破防才易主、敌至才败退」。
- **内置高清图集并排对照窗**：支持挂载本地历史地图集高清 JPG（如谭其骧《中国历史地图集》），按当前 3D 年份与视野中心智能匹配分幅，支持 600% 滚轮无极缩放与拖拽。
- **实用工具**：`WASD` / 方向键漫游、`Q/E` 旋转、古代行军测距尺（直线公里 / 估古道 / 华里 / 步骑行军天数）。

### 2. 零第三方依赖本地原典与地名 MCP (`tools-mcp/history_kb_mcp.py`)
仅依赖 Python 3 内置标准库（`sqlite3 / json / re`），提供 **5 个**标准 Stdio MCP 工具：
- `search_classics`：本地 SQLite FTS5 全文检索《资治通鉴·胡三省注》与《史记三家注》（本地 0 token，自动繁简互通，支持《资治通鉴》32,723 段精确公元年份 `year` / `year_to` 过滤，严格限制返回字数）；
- `read_classic_passage`：读取命中段落前后上下文；
- `resolve_places`：批量精确解析古今地名（与 3D 前端 100% 共享同一套 5 级优先级：精校雄关/战地 → CHGIS 当年有效 → 江山历代城邑 → 雄关别名 → CHGIS 跨期兜底并标 `out_of_era`；未命中明确报 `MISS`）；
- `lookup_chgis_place`：按古今地名与年份查询 CHGIS V6 府州郡县精确 WGS-84 坐标与置废区间；
- `lookup_tan_atlas`：按关键词、历史年份或经纬度检索本地历史地图集对应分幅与文件路径。

---

## 目录结构

```text
zuotu-youshi/
├── web-3d/                        # 纯静态 3D 沙盘前端（MapLibre GL JS 5.24）
│   ├── index.html
│   ├── style.css
│   ├── map.js
│   └── vendor/maplibre-contour.min.js
├── tools-mcp/                     # 数据构建脚本与零依赖 Stdio MCP 服务
│   ├── history_kb_mcp.py          # MCP 服务端（5 个工具：原典/年份检索、批量地名解析、CHGIS、谭图）
│   ├── update_jiangshan.py        # 一键 git pull 增量同步上游「江山时序」并自动重导出
│   ├── build_classics.py          # 将个人 EPUB 构建为本地 FTS5 SQLite
│   ├── add_tongjian_years.py      # 60 干支数学校验，为《通鉴》全部 32,723 段写入精确公元年份
│   ├── build_chgis.py             # 导入 CHGIS V6 郡县数据
│   ├── build_hydro_and_roads.py   # 转换 CHGIS 1820 水系与官道 + 20 条山道
│   ├── build_tan_atlas_index.py   # 构建本地历史地图集 JPG 时空分幅索引
│   ├── export_landmarks.js        # 导出并精校战略雄关与古战场坐标
│   └── query_chgis.py
└── data/
    └── roads/
        └── strategic_mountain_roads.geojson   # 20 条核心军事山道（原创整理）
```

> **版权与数据声明**：本仓库**仅包含原创程序代码与构建脚本**，不包含任何受版权保护的电子书、扫描版历史地图集或第三方历史 GIS 原始数据包。请按下方步骤自行合法获取原始数据并于本地离线构建，仅限个人学习与学术研究使用。

---

## 快速上手

### 1. 准备运行环境
- **Python 3.10+**（标准库即可运行 `history_kb_mcp.py` 与静态服务器；若需运行 `build_chgis.py` / `build_hydro_and_roads.py` 解析 shapefile，需安装 `pyshp`）
- **Node.js 18+**（用于导出上游疆域 GeoJSON 与运行 `jiangshan-atlas` MCP）

### 2. 准备本地历史数据（均放在本地，已被 `.gitignore` 排除）
1. **历代政区与城邑（必需）**：
   直接运行一键同步与导出脚本（首次自动浅克隆 [DeanChensj/jiangshan-map](https://github.com/DeanChensj/jiangshan-map)，后续增量 `git pull`）：
   ```bash
   python tools-mcp/update_jiangshan.py
   ```
2. **CHGIS V6 古县治 / 1820 水系与官道（推荐）**：
   从 [Harvard Dataverse CHGIS V6](https://dataverse.harvard.edu/dataverse/chgis_v6) 下载公开学术数据集，使用 `tools-mcp/build_chgis.py` 与 `tools-mcp/build_hydro_and_roads.py` 转换为本地 `data/chgis/`、`data/hydro/`、`data/roads/`。
3. **本地古籍原典库（可选）**：
   将个人合法持有的《资治通鉴·胡三省注》《史记三家注》EPUB 放入 `classics/`，运行：
   ```bash
   python tools-mcp/build_classics.py
   ```
4. **本地历史地图集高清图对照（可选）**：
   将按朝代整理的 JPG 图幅放入 `tan-atlas/`，运行：
   ```bash
   python tools-mcp/build_tan_atlas_index.py
   ```

### 3. 启动 3D 沙盘
在项目根目录运行任意本地静态服务器：
```bash
python -m http.server 8090
```
浏览器打开：`http://localhost:8090/web-3d/`

### 4. 接入 AI 客户端（Stdio MCP）
在支持标准 MCP 的客户端（Antigravity、Claude Code、Cursor、Cherry Studio、Hermes Agent、DSH 等）中配置：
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
若使用网页版大模型（Gemini / DeepSeek / ChatGPT 等），可在沙盘左侧点击「复制提示词」，将大模型返回的战役 JSON 在沙盘页面任意处按 **`Ctrl+V`** 即可开始推演。

---

## 致谢与第三方开源许可

- [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) (BSD-3-Clause)
- [onthegomap/maplibre-contour](https://github.com/onthegomap/maplibre-contour) (MIT, 位于 `web-3d/vendor/maplibre-contour.min.js`)
- [DeanChensj/jiangshan-map](https://github.com/DeanChensj/jiangshan-map)（历代政区与城邑时序数据格式支持）
- [Harvard & Fudan CHGIS V6](https://chgis.fas.harvard.edu/)（中国历史地理信息系统学术数据支持）
- [MapStage](https://github.com/hopechen067/MapStage)（高性能渲染配置与动态行军交互启发）
- 公共在线地形与底图瓦片服务：Mapterhorn (Copernicus DEM 30m)、AWS Terrain Tiles、OpenFreeMap、Esri World Shaded Relief / World Imagery
