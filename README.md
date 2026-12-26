<div align="center">

# 左图右史 · Zuotu-Youshi

**读《史记》《资治通鉴》时的 3D 山川沙盘与本地原典 AI 伴读工作台**

[![License: MIT](https://img.shields.io/badge/License-MIT-e2c285.svg)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/zzj815/zuotu-youshi?color=b5452f)](https://github.com/zzj815/zuotu-youshi/releases)
[![MapLibre GL](https://img.shields.io/badge/MapLibre_GL-5.24-38bdf8.svg)](https://maplibre.org/)
[![MCP](https://img.shields.io/badge/MCP-Zero_Dependency_Python-10b981.svg)](#接入-ai-客户端stdio-mcp)

**简体中文** · [English](./README.en.md)

### ▶ 在线体验（无需安装）

**[进入 3D 沙盘](https://zzj815.github.io/zuotu-youshi/web-3d/)** &nbsp;|&nbsp;
**[暗度陈仓（前206）](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=chencang)** &nbsp;|&nbsp;
**[火烧赤壁（208）](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=chibi)** &nbsp;|&nbsp;
**[偷渡阴平（263）](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=yinping)** &nbsp;|&nbsp;
**[安史大反攻（755）](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=anshi)** &nbsp;|&nbsp;
**[重耳流亡（纪行）](https://zzj815.github.io/zuotu-youshi/web-3d/?demo=chonger)**

</div>

<br/>

![前206年暗度陈仓 3D 战史推演](./docs/screenshots/02_chencang_campaign_3d.jpg)
<p align="center"><sub>前 206 年「暗度陈仓」：Mapterhorn 30m 3D 秦岭地貌 · 行军自动贴合陈仓故道 · 秦岭防线破防与城池易主</sub></p>

![青绿山水 3D 历代全景](./docs/screenshots/01_qinglv_tang_763.jpg)
<p align="center"><sub>公元 763 年中唐全景：青绿山水无建筑地貌 · 1820 古水系 · 战略雄关与历代郡县</sub></p>

---

## 为什么做这个项目？

读纸质《史记》《资治通鉴》时，常遇到两个痛点：
1. **平面地图看不出险要**：纸上画一条线，感受不到秦岭有多深、潼关为何一夫当关、钓鱼城为何三面绝壁；
2. **直接问大模型容易出幻觉**：模型经常把《三国演义》当正史、凭记忆默写伪古文、给冷门古地名乱标坐标。

**左图右史**把这件事拆成两块：
- **副屏 3D 沙盘（`web-3d/`）**：零现代房屋的 3D 山川地形，任意 AI 吐出的战役 JSON 往页面一按 `Ctrl+V`，直接把行军路线、防线、交战与易主演出来；
- **本地原典 MCP（`tools-mcp/`）**：纯 Python 标准库编写，把你的本地史书、CHGIS 古县和自有历史地图集变成 AI 可调用的工具，查有实据，绝不胡编。

---

## 核心功能

- **6 套历史 3D 地貌 + 商周至近现代全纪年（前 1600 – 1948）**：`青绿山水`、`自然地貌`、`复古羊皮`、`暗墨沙盘`（全零现代建筑），外加 `精装浮雕` 与 `复古卫星`；内置原创 **商与西周四期图谱（105 处谭图第 1 册实核王都、封国与战地 + 14 处方国部族）**、**春秋四期地形贴合图谱（437 处实核国都、诸侯小国、名邑与古战场 + 楚方城/齐长城/邗沟/九大古泽/20 处戎狄夷蛮）** 以及默认关闭、按需一键高亮的 **历代古黄河五期改道 / 古济水 / 古云梦泽专层**。
- **粘贴即推演（`Ctrl+V`）与全战风 2.5D 微缩模型**：
  - **8 件原创中式微缩棋子（合计 63 KB）**：帝都大殿、夯土城楼、石砌雄关、军营大寨、执戈骑将、疾驰轻骑、重盾步卒、汉唐楼船水师——自动按城池等级与兵种分型，随行军方向左右转向，破城易主时城头帅旗同步换色换字；
  - **古道自动贴合与主次聚焦**：内置 26 条核心山道/茶马/丝路/水战走廊与 A\* 寻路；当前活跃路线高亮外缘、已完成路线自动退隐，彻底告别多路交错杂乱；
  - **内置 22 场考据级图库**：覆盖春秋（城濮、殽之战、柏举）、战国秦汉（桂陵、长平、巨鹿、陈仓、井陉、漠北）、三国两晋（官渡、赤壁、街亭、阴平、淝水）、隋唐（安史、雪夜入蔡州）、宋明（采石矶、钓鱼城、北京保卫战、萨尔浒）与非战争纪行（重耳流亡、张骞通西域），支持一键导出 JSON。
- **实用伴读工具**：`WASD` / `Q/E` 漫游、**实时 3D 地形海拔剖面图**（行军主线同步游标 + 测距连线海拔起伏，直读 DEM 真实高程）、**高清 PNG 一键截屏导出**、**3D 地理画笔**（6 色自由线 / 箭头线 / 虚实粗细，直接贴合 3D 地形表面不飘移，`Ctrl+Z` 撤销）、古代行军测距尺（公里 / 华里 / 步骑天数）、可选本地高清历史地图集并排对照窗（滚轮 600% 缩放）。
- **零依赖本地 MCP (`history-kb`)**：8 个工具覆盖原典检索（《资治通鉴》全书 32,723 段支持精确年份过滤）、上下文阅读、**《史记》130 篇 /《通鉴》294 卷按篇提要（`get_chapter_outline`）**、**共和元年（前 841 年）至清末电子年表换算与同期列国对照（`lookup_chronology`）**、**跨国并行列国时间线同步（`sync_parallel_timeline`）**、覆盖 **542 处商周春秋实核地点 + CHGIS + 雄关** 的 5 级批量地名解析（`resolve_places`）、CHGIS 沿革查询与图集检索；附带非死板的 [AGENTS.md](./AGENTS.md) 伴读防幻觉规范。

---

## 快速开始

### 1. 30 秒本地跑起来（零配置）

```bash
git clone https://github.com/zzj815/zuotu-youshi.git
cd zuotu-youshi
python -m http.server 8090
```

浏览器打开 `http://localhost:8090/web-3d/` 即可使用。展开左侧「经典战史图库」可按时代一键播放 22 场经典战役与纪行推演，或把任意战役 JSON 直接 **`Ctrl+V`** 贴进页面。

### 2. 按需扩展完整数据（均在本地运行）

| 能力模块 | 开箱默认 | 本地解锁方式 |
| :--- | :---: | :--- |
| 6 套 3D 山川、商周/春秋图谱（542 处实核点）、古黄河改道、海拔剖面、高清截屏、26 条古道、8 件微缩模型、22 场图库 | ✅ | 直接可用（在线 Demo 亦支持） |
| 239 期历代政权疆域 + 227 处精校雄关地标 | 可选 | 运行 `python tools-mcp/update_jiangshan.py`（一键拉取开源上游并自动重导出，需 Node.js 18+） |
| CHGIS V6 15,738 古县治、1820 水系官道、集镇/明驿/茶马古道 | 可选 | 从 [Harvard Dataverse](https://dataverse.harvard.edu/dataverse/chgis_v6) 下载公开数据包，按需运行 `build_chgis.py`、`build_hydro_and_roads.py`、`build_chgis_extras.py` |
| 本地《史记》《资治通鉴》原典按年检索 | 可选 | 将个人合法持有的 EPUB 放入 `classics/`，依次运行 `build_classics.py` 与 `add_tongjian_years.py` |
| 本地高清历史地图集并排对照 | 可选 | 将自有 JPG 图幅放入 `tan-atlas/`，运行 `build_tan_atlas_index.py` |

> 本仓库仅托管原创代码、示例战役与构建脚本，不含任何受版权保护的电子书、扫描图集或第三方原始数据包。

---

## 接入 AI 客户端（Stdio MCP）

适用于 Antigravity、DeepSeek Harness (DSH)、Claude Code、Cursor、Cherry Studio、Hermes Agent 等支持标准 MCP 的客户端：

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

如果使用网页版 Gemini / DeepSeek / ChatGPT，点击沙盘左侧「复制提示词」发给模型，将生成的 JSON 切回沙盘按 **`Ctrl+V`** 即可联动。

<details>
<summary>查看系统架构与目录结构</summary>

```mermaid
flowchart LR
  User["读纸质《史记》《资治通鉴》"] --> AI["AI 客户端 / 网页大模型"]
  AI <-->|"Stdio MCP"| KB["history-kb MCP<br/>原典按年检索 · 批量地名精校 · 图集定位"]
  AI <-->|"Stdio MCP"| JS["jiangshan-atlas MCP<br/>历代政区 · 人物年表"]
  AI -->|"Ctrl+V 战役 JSON"| Web3D["web-3d/ 3D 沙盘<br/>Mapterhorn COP30 · A* 贴古道 · 防线与兵牌"]
```

```text
zuotu-youshi/
├── index.html                  # GitHub Pages 入口
├── AGENTS.md                   # AI 伴读防幻觉与信源筛选规范
├── examples/                   # 3 场考据级示例战役 JSON（暗度陈仓 / 安史反攻 / 官渡之战）
├── web-3d/                     # 纯静态 3D 沙盘前端（MapLibre GL JS 5.24）
├── tools-mcp/                  # 零依赖 Stdio MCP 服务与离线数据构建脚本
└── data/roads/                 # 20 条原创整理古代核心军事山道
```

</details>

---

## 致谢与许可

本项目以 [MIT License](./LICENSE) 开源，感谢以下开源项目与公开数据服务：

- [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) (BSD-3) · [maplibre-contour](https://github.com/onthegomap/maplibre-contour) (MIT)
- [DeanChensj/jiangshan-map](https://github.com/DeanChensj/jiangshan-map) · [Harvard & Fudan CHGIS V6](https://chgis.fas.harvard.edu/) · [MapStage](https://github.com/hopechen067/MapStage)
- 在线地形与底图瓦片：[Mapterhorn](https://mapterhorn.com/) (Copernicus DEM 30m) · [OpenFreeMap](https://openfreemap.org/) · Esri World Shaded Relief / World Imagery
