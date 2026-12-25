#!/usr/bin/env python3
"""
将 CHGIS V6 官道驿路 (Ming_Routes_2016) 与 1820 高精度水系/湖泊
(Xian_1980_GK_Zone_19) 转换为轻量 WGS-84 GeoJSON，
并生成中国历史经典军事山道/古道/太行八陉/蜀道 GeoJSON。

零外部依赖，仅用 Python 标准库。
"""
import json
import math
import os
import struct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHGIS = os.path.join(ROOT, "data", "chgis")
OUT_HYDRO = os.path.join(ROOT, "data", "hydro")
OUT_ROADS = os.path.join(ROOT, "data", "roads")

# Xian 1980 Gauss-Kruger Zone 19 参数
A = 6378140.0
INV_F = 298.257
F = 1.0 / INV_F
E2 = 2 * F - F * F
EP2 = E2 / (1.0 - E2)
LON0_RAD = math.radians(111.0)
FALSE_E = 19500000.0


def gk19_to_wgs84(x, y):
    """高斯-克吕格 19 带 (Xian 1980, CM=111E, FE=19500000) 精确反算至经纬度 (lon, lat)"""
    x_adj = x - FALSE_E
    e1 = (1.0 - math.sqrt(1.0 - E2)) / (1.0 + math.sqrt(1.0 - E2))
    m = y
    mu = m / (A * (1.0 - E2 / 4.0 - 3.0 * E2 * E2 / 64.0 - 5.0 * (E2 ** 3) / 256.0))
    phi1 = (
        mu
        + (3.0 * e1 / 2.0 - 27.0 * (e1 ** 3) / 32.0) * math.sin(2.0 * mu)
        + (21.0 * e1 * e1 / 16.0 - 55.0 * (e1 ** 4) / 32.0) * math.sin(4.0 * mu)
        + (151.0 * (e1 ** 3) / 96.0) * math.sin(6.0 * mu)
        + (1097.0 * (e1 ** 4) / 512.0) * math.sin(8.0 * mu)
    )
    sin_p = math.sin(phi1)
    cos_p = math.cos(phi1)
    tan_p = math.tan(phi1)
    n1 = A / math.sqrt(1.0 - E2 * sin_p * sin_p)
    t1 = tan_p * tan_p
    c1 = EP2 * cos_p * cos_p
    r1 = A * (1.0 - E2) / ((1.0 - E2 * sin_p * sin_p) ** 1.5)
    d = x_adj / n1

    lat = phi1 - (n1 * tan_p / r1) * (
        d * d / 2.0
        - (5.0 + 3.0 * t1 + 10.0 * c1 - 4.0 * c1 * c1 - 9.0 * EP2) * (d ** 4) / 24.0
        + (61.0 + 90.0 * t1 + 298.0 * c1 + 45.0 * t1 * t1 - 252.0 * EP2 - 3.0 * c1 * c1) * (d ** 6) / 720.0
    )
    lon = LON0_RAD + (
        d
        - (1.0 + 2.0 * t1 + c1) * (d ** 3) / 6.0
        + (5.0 - 2.0 * c1 + 28.0 * t1 - 3.0 * c1 * c1 + 8.0 * EP2 + 24.0 * t1 * t1) * (d ** 5) / 120.0
    ) / cos_p
    return round(math.degrees(lon), 4), round(math.degrees(lat), 4)


def rdp_simplify(pts, eps):
    """Douglas-Peucker 折线轻量抽稀，保留河道与山谷转折并控制前端体积"""
    if len(pts) <= 2 or eps <= 0:
        return pts
    stack = [(0, len(pts) - 1)]
    keep = [False] * len(pts)
    keep[0] = True
    keep[-1] = True
    eps2 = eps * eps
    while stack:
        s, e = stack.pop()
        if e - s <= 1:
            continue
        ax, ay = pts[s]
        bx, by = pts[e]
        dx, dy = bx - ax, by - ay
        len2 = dx * dx + dy * dy
        max_d2 = -1.0
        idx = -1
        for i in range(s + 1, e):
            px, py = pts[i]
            if len2 == 0.0:
                d2 = (px - ax) ** 2 + (py - ay) ** 2
            else:
                t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / len2))
                projx = ax + t * dx
                projy = ay + t * dy
                d2 = (px - projx) ** 2 + (py - projy) ** 2
            if d2 > max_d2:
                max_d2 = d2
                idx = i
        if max_d2 > eps2 and idx != -1:
            keep[idx] = True
            stack.append((s, idx))
            stack.append((idx, e))
    return [pts[i] for i in range(len(pts)) if keep[i]]


def read_dbf(path):
    rows = []
    with open(path, "rb") as f:
        hdr = f.read(32)
        nrec, hdr_len, rec_len = struct.unpack("<IHH", hdr[4:12])
        fields = []
        while True:
            fd = f.read(32)
            if not fd or fd[0] == 0x0D:
                break
            fields.append((fd[:11].split(b"\x00")[0].decode("ascii", "ignore"), fd[16]))
        f.seek(hdr_len)
        for _ in range(nrec):
            rec = f.read(rec_len)
            if not rec or len(rec) < rec_len:
                break
            off = 1
            row = {}
            for nm, flen in fields:
                row[nm] = rec[off : off + flen].decode("utf-8", "ignore").strip()
                off += flen
            rows.append(row)
    return rows


def read_shp_parts(path):
    """读取 PolyLine (type 3) 或 Polygon (type 5) Shapefile 的各记录分片点列表"""
    geoms = []
    with open(path, "rb") as f:
        f.seek(100)
        while True:
            rh = f.read(8)
            if len(rh) < 8:
                break
            _rec_num, content_words = struct.unpack(">II", rh)
            content = f.read(content_words * 2)
            if len(content) < 4:
                break
            stype = struct.unpack("<i", content[0:4])[0]
            if stype not in (3, 5):
                geoms.append((stype, []))
                continue
            num_parts, num_pts = struct.unpack("<ii", content[36:44])
            parts = list(struct.unpack(f"<{num_parts}i", content[44 : 44 + 4 * num_parts]))
            pts_off = 44 + 4 * num_parts
            pts = []
            for i in range(num_pts):
                x, y = struct.unpack("<dd", content[pts_off + i * 16 : pts_off + (i + 1) * 16])
                pts.append((x, y))
            part_lists = []
            for p_i in range(num_parts):
                start = parts[p_i]
                end = parts[p_i + 1] if p_i + 1 < num_parts else num_pts
                part_lists.append(pts[start:end])
            geoms.append((stype, part_lists))
    return geoms


def build_ming_routes():
    base = os.path.join(CHGIS, "routes", "Ming_Routes_2016")
    rows = read_dbf(base + ".dbf")
    geoms = read_shp_parts(base + ".shp")
    features = []
    for row, (_st, parts) in zip(rows, geoms):
        tier = int(row.get("MAJ_MINOR") or 2)
        for seg in parts:
            pts = [(round(x, 4), round(y, 4)) for x, y in seg]
            pts = rdp_simplify(pts, 0.004)
            if len(pts) < 2:
                continue
            features.append(
                {
                    "type": "Feature",
                    "geometry": {"type": "LineString", "coordinates": pts},
                    "properties": {"tier": tier},
                }
            )
    out = os.path.join(OUT_ROADS, "ming_courier_routes.geojson")
    os.makedirs(OUT_ROADS, exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": features}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Ming courier routes: {len(features)} segments -> {os.path.getsize(out)//1024} KB")


def build_rivers_1820():
    base = os.path.join(CHGIS, "rivers1820", "v6_1820_coded_rvr_lin_utf")
    rows = read_dbf(base + ".dbf")
    geoms = read_shp_parts(base + ".shp")

    # 检验反算精度（对比 DBF 里的 MIDPOINT_X, MIDPOINT_Y）
    err_samples = []
    features = []
    MAJOR_NAMES = ("长江", "扬子江", "金沙江", "黄河", "汉水", "汉江", "渭水", "渭河", "淮河", "淮水", "珠江", "西江", "湘江", "赣江", "嘉陵江", "岷江", "汾河", "汾水", "洛水", "洛河", "泾水", "泾河", "大运河", "黑河", "黑龙江", "松花江", "辽河", "海河", "永定河", "桑干河", "拒马河", "滹沱河", "漳河", "丹江", "白龙江", "涪江", "沱江", "渠江", "乌江", "沅江", "资水", "澧水", "郁江", "桂江", "闽江", "钱塘江", "澜沧江", "怒江", "雅鲁藏布江")

    for row, (_st, parts) in zip(rows, geoms):
        raw_order = int(row.get("ORDER_") or 1)
        name = row.get("NAME_CH", "")
        # 统一可视化水系等级 rank: 5=长江黄河级特大干流, 4=大型干流/支流, 3=重要区域河道, 2=中型支流, 1=山谷细支流
        if any(k in name for k in ("长江", "扬子江", "金沙江", "黄河")):
            rank = 5
        elif raw_order >= 6 or (raw_order == 0 and any(k in name for k in MAJOR_NAMES)):
            rank = 4
        elif raw_order in (4, 5) or (name and any(k in name for k in MAJOR_NAMES)):
            rank = 3
        elif raw_order in (2, 3) or raw_order == 0:
            rank = 2
        else:
            rank = 1

        eps = 0.003 if rank >= 3 else 0.005
        for seg in parts:
            pts = [gk19_to_wgs84(x, y) for x, y in seg]
            if not err_samples and row.get("MIDPOINT_X") and row.get("MIDPOINT_Y") and pts:
                mid = pts[len(pts) // 2]
                mx, my = float(row["MIDPOINT_X"]), float(row["MIDPOINT_Y"])
                if abs(mid[0] - mx) < 1.0:
                    err_samples.append((abs(mid[0] - mx), abs(mid[1] - my)))
            pts = rdp_simplify(pts, eps)
            if len(pts) < 2:
                continue
            props = {"rank": rank}
            if name:
                props["name"] = name
            features.append({"type": "Feature", "geometry": {"type": "LineString", "coordinates": pts}, "properties": props})

    out = os.path.join(OUT_HYDRO, "chgis_rivers_1820.geojson")
    os.makedirs(OUT_HYDRO, exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": features}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"CHGIS 1820 rivers: {len(features)} segments -> {os.path.getsize(out)//1024} KB (sample projection check err={err_samples[:1]})")


def build_lakes_1820():
    base = os.path.join(CHGIS, "lakes1820", "v6_1820_lks_pgn_utf")
    rows = read_dbf(base + ".dbf")
    geoms = read_shp_parts(base + ".shp")
    features = []
    for row, (_st, parts) in zip(rows, geoms):
        rings = []
        for ring in parts:
            pts = [gk19_to_wgs84(x, y) for x, y in ring]
            pts = rdp_simplify(pts, 0.004)
            if len(pts) >= 4:
                if pts[0] != pts[-1]:
                    pts.append(pts[0])
                rings.append(pts)
        if not rings:
            continue
        props = {}
        if row.get("NAME_CH"):
            props["name"] = row["NAME_CH"]
        features.append({"type": "Feature", "geometry": {"type": "Polygon", "coordinates": rings}, "properties": props})

    out = os.path.join(OUT_HYDRO, "chgis_lakes_1820.geojson")
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": features}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"CHGIS 1820 lakes/wide-water: {len(features)} polygons -> {os.path.getsize(out)//1024} KB")


def build_strategic_mountain_roads():
    """
    中国历史核心军事山道、秦岭古道、蜀道与太行八陉（沿真实河谷/山口坐标绘制）
    """
    roads = [
        {
            "name": "崤函古道（两京正道）",
            "group": "关中—中原",
            "note": "长安—华阴—潼关—函谷关—崤山—洛阳，历代进出关中最核心的咽喉大道。",
            "coords": [
                [108.94, 34.27], [109.50, 34.48], [110.08, 34.56], [110.25, 34.54],
                [110.48, 34.55], [110.89, 34.62], [111.18, 34.77], [111.78, 34.74], [112.45, 34.62]
            ],
        },
        {
            "name": "武关道（蓝关—商洛—武关）",
            "group": "关中—南阳/荆襄",
            "note": "长安经蓝田关翻秦岭牧护关，沿丹江河谷经商州、武关直出南阳盆地；刘邦破秦入关中即走此道。",
            "coords": [
                [108.94, 34.27], [109.32, 34.15], [109.45, 34.03], [109.66, 33.97],
                [109.94, 33.86], [110.33, 33.70], [110.67, 33.24], [111.08, 33.17],
                [111.48, 33.28], [111.85, 33.05], [112.53, 32.99]
            ],
        },
        {
            "name": "陈仓故道（大散关道）",
            "group": "关中—汉中",
            "note": "宝鸡陈仓沿清姜河谷翻大散关，经凤县（故道）、留坝/略阳入汉中；韩信暗度陈仓、诸葛亮二出祁山皆由此道。",
            "coords": [
                [107.15, 34.36], [107.08, 34.26], [106.92, 34.15], [106.52, 33.91],
                [106.28, 33.58], [106.58, 33.26], [107.02, 33.07]
            ],
        },
        {
            "name": "褒斜栈道",
            "group": "关中—汉中",
            "note": "沿斜水与褒水河谷穿秦岭腹地，距长安最近但栈道艰险，刘邦入汉中烧绝栈道即此。",
            "coords": [
                [107.75, 34.27], [107.60, 34.04], [107.33, 33.90], [106.92, 33.64],
                [106.92, 33.32], [106.95, 33.17], [107.02, 33.07]
            ],
        },
        {
            "name": "子午道",
            "group": "关中—汉中",
            "note": "长安正南出子午谷经宁陕、石泉沿汉水西至汉中；魏延“子午谷奇谋”所指险道。",
            "coords": [
                [108.94, 34.27], [108.91, 34.01], [108.55, 33.55], [108.31, 33.31],
                [108.24, 33.04], [107.76, 32.98], [107.54, 33.22], [107.02, 33.07]
            ],
        },
        {
            "name": "金牛蜀道（剑门关）",
            "group": "汉中—巴蜀",
            "note": "汉中经阳平关、七盘关、广元（葭萌）过剑门关绝壁裂口，经梓潼、绵阳直入成都平原，为入蜀第一正道。",
            "coords": [
                [107.02, 33.07], [106.67, 33.15], [106.25, 33.06], [106.05, 32.78],
                [105.84, 32.44], [105.68, 32.33], [105.56, 32.21], [105.45, 32.03],
                [105.16, 31.64], [104.74, 31.47], [104.39, 31.13], [104.07, 30.66]
            ],
        },
        {
            "name": "阴平古道（摩天岭奇袭）",
            "group": "甘川—巴蜀",
            "note": "甘肃文县（阴平）翻越海拔两三千米的摩天岭绝境抵江油关、绵竹至成都；公元 263 年邓艾偷渡阴平灭蜀路线。",
            "coords": [
                [104.68, 32.94], [104.73, 32.75], [104.76, 32.58], [104.74, 32.30],
                [104.76, 32.03], [104.74, 31.78], [104.42, 31.24], [104.07, 30.66]
            ],
        },
        {
            "name": "米仓道",
            "group": "汉中—巴蜀",
            "note": "汉中南翻米仓山经南江、巴中、阆中入川东，为汉中南下巴郡的东翼山道。",
            "coords": [
                [107.02, 33.07], [106.87, 32.66], [106.84, 32.35], [106.76, 31.86], [105.97, 31.56]
            ],
        },
        {
            "name": "井陉道（太行第五陉）",
            "group": "太行八陉",
            "note": "正定（真定）经土门关、井陉关、娘子关穿太行峡谷抵平定、晋阳（太原）；韩信背水一战破赵之地。",
            "coords": [
                [114.57, 38.14], [114.31, 38.07], [114.03, 38.03], [113.84, 37.97],
                [113.58, 37.85], [113.18, 37.90], [112.55, 37.87]
            ],
        },
        {
            "name": "太行陉（天井关）",
            "group": "太行八陉",
            "note": "沁阳（野王）北登太行羊肠坂过天井关至晋城（泽州）、长治（上党），为中原上党咽喉。",
            "coords": [
                [112.94, 35.09], [112.88, 35.29], [112.85, 35.49], [112.98, 35.80], [113.11, 36.19]
            ],
        },
        {
            "name": "滏口陉（壶关道）",
            "group": "太行八陉",
            "note": "邺城/邯郸沿滏阳河谷西穿响堂山、涉县至黎城、上党（长治），直通山西东南部。",
            "coords": [
                [114.48, 36.28], [114.21, 36.42], [113.69, 36.56], [113.38, 36.50], [113.11, 36.19]
            ],
        },
        {
            "name": "蒲阴陉（紫荆关道）",
            "group": "太行八陉",
            "note": "易州沿拒马河支谷过紫荆关至涞源（广昌）、蔚州、大同，为京师西南防线关键孔道。",
            "coords": [
                [115.49, 39.35], [115.18, 39.42], [114.69, 39.36], [114.57, 39.84], [113.30, 40.08]
            ],
        },
        {
            "name": "军都陉（居庸关道）",
            "group": "太行八陉",
            "note": "北京昌平穿关沟、居庸关、八达岭出延庆、怀来（保安州）通宣府大同，拱卫京师西北门户。",
            "coords": [
                [116.40, 39.90], [116.23, 40.22], [116.07, 40.29], [116.01, 40.36],
                [115.79, 40.41], [115.52, 40.40], [115.06, 40.61]
            ],
        },
        {
            "name": "雁门关道（勾注陉）",
            "group": "代北—太原",
            "note": "大同（平城）南经朔州/应州翻勾注山雁门关至代州、忻口、晋阳（太原），中原北防第一锁钥。",
            "coords": [
                [113.30, 40.08], [113.18, 39.56], [112.87, 39.19], [112.95, 39.06],
                [112.73, 38.42], [112.55, 37.87]
            ],
        },
        {
            "name": "萧关古道（回中道）",
            "group": "关中—宁夏/朔方",
            "note": "长安经泾州、平凉过六盘山萧关（固原东南）直通灵州（银川平原），匈奴与西夏南犯关中通道。",
            "coords": [
                [108.94, 34.27], [108.08, 35.03], [107.36, 35.33], [106.66, 35.54],
                [106.28, 35.95], [106.24, 36.45], [106.34, 38.09]
            ],
        },
        {
            "name": "陇关道（关陇大道）",
            "group": "关中—陇右/河西",
            "note": "陈仓（宝鸡）西北经陇州（汧阳）翻陇山大震关抵秦州（天水）、街亭、兰州。",
            "coords": [
                [107.15, 34.36], [106.85, 34.89], [106.48, 34.93], [105.90, 34.92],
                [105.72, 34.58], [104.62, 35.58], [103.83, 36.06]
            ],
        },
        {
            "name": "蒲津渡—河东道",
            "group": "关中—河东",
            "note": "潼关北渡黄河经蒲州（河中府）、临汾（平阳）沿汾河谷地直抵晋阳（太原）。",
            "coords": [
                [110.25, 34.54], [110.28, 34.86], [110.90, 35.24], [111.51, 36.09],
                [111.79, 36.90], [112.18, 37.43], [112.55, 37.87]
            ],
        },
        {
            "name": "南阳—襄阳走廊（荆襄大道）",
            "group": "中原—荆襄",
            "note": "许昌/洛阳穿伏牛山与桐柏山之间的南阳盆地，经宛城直抵襄阳、江陵，为南北决战主干道。",
            "coords": [
                [113.85, 34.04], [113.15, 33.48], [112.53, 32.99], [112.39, 32.45],
                [112.14, 32.01], [112.20, 31.04], [112.19, 30.35]
            ],
        },
        {
            "name": "湘桂灵渠走廊",
            "group": "荆湘—岭南",
            "note": "衡阳经永州穿越城岭与海洋山之间的湘桂走廊、过灵渠兴安至桂林，秦始皇统一岭南主干道。",
            "coords": [
                [112.61, 26.89], [111.61, 26.42], [111.06, 25.93], [110.67, 25.61], [110.29, 25.27]
            ],
        },
        {
            "name": "梅关古道（大庾岭）",
            "group": "江西—岭南",
            "note": "赣州经大余翻越梅岭（梅关）至南雄、韶关沿北江直下广州，唐代张九龄开凿后为沟通江南与岭南第一大道。",
            "coords": [
                [114.93, 25.83], [114.36, 25.40], [114.32, 25.31], [114.31, 25.12],
                [113.59, 24.81], [113.26, 23.13]
            ],
        },
        {
            "name": "河西走廊丝绸之路",
            "group": "关陇—西域",
            "note": "兰州渡黄河经乌鞘岭、凉州（武威）、甘州（张掖）、肃州（酒泉）、瓜州至敦煌、玉门关；霍去病河西之战与张骞通西域命脉。",
            "coords": [
                [103.83, 36.06], [103.24, 36.73], [102.64, 37.93], [101.08, 38.79],
                [100.45, 38.93], [98.50, 39.74], [95.78, 40.52], [94.66, 40.14], [93.86, 40.35]
            ],
        },
        {
            "name": "川藏茶马古道（雅安—康定—昌都）",
            "group": "茶马古道",
            "note": "成都经雅安、泸定桥、康定翻折多山、理塘、巴塘渡金沙江入昌都，自唐宋以来沟通巴蜀与青藏高原的商贸军道。",
            "coords": [
                [104.07, 30.66], [103.00, 29.98], [102.23, 29.91], [101.96, 30.05],
                [100.27, 29.99], [99.11, 30.00], [97.18, 31.14]
            ],
        },
        {
            "name": "滇藏茶马古道（大理—丽江—香格里拉）",
            "group": "茶马古道",
            "note": "昆明经楚雄、大理、丽江渡金沙江石鼓渡口经香格里拉北上川藏；1253年忽必烈革囊渡江斡腹大理即循此一线。",
            "coords": [
                [102.71, 25.04], [101.55, 25.03], [100.16, 25.69], [100.23, 26.87],
                [99.96, 26.87], [99.70, 27.83], [98.91, 28.48]
            ],
        },
        {
            "name": "漠北阴山道（定襄—高阙—狼居胥）",
            "group": "塞北—漠北",
            "note": "代郡/定襄（今呼和浩特一带）越阴山北穿戈壁直趋漠北；前119年卫青、霍去病漠北决战匈奴主轴。",
            "coords": [
                [111.75, 40.84], [110.50, 41.35], [109.82, 42.10], [108.50, 43.80], [107.10, 46.50]
            ],
        },
        {
            "name": "两淮—寿春走廊（淝水干道）",
            "group": "中原—江淮",
            "note": "许昌/项城经颍水下寿春（寿县）、洛涧、合肥直趋江表建康，南北朝至宋金江淮决战主干道。",
            "coords": [
                [113.85, 34.04], [114.88, 33.44], [115.81, 32.89], [116.78, 32.58],
                [117.12, 32.60], [117.28, 31.86], [118.78, 32.06]
            ],
        },
        {
            "name": "长江中下游水战航道",
            "group": "长江水路",
            "note": "江陵沿长江顺流经赤壁、夏口（武汉）、黄州、浔阳（九江）、安庆、采石矶直抵建康（南京）；赤壁、采石矶等水战生命线。",
            "coords": [
                [112.19, 30.35], [112.90, 29.75], [113.61, 29.88], [114.28, 30.56],
                [114.88, 30.45], [115.99, 29.71], [117.05, 30.51], [118.47, 31.69], [118.78, 32.06]
            ],
        },
    ]

    features = [
        {
            "type": "Feature",
            "geometry": {"type": "LineString", "coordinates": r["coords"]},
            "properties": {"name": r["name"], "group": r["group"], "note": r["note"]},
        }
        for r in roads
    ]
    out = os.path.join(OUT_ROADS, "strategic_mountain_roads.geojson")
    os.makedirs(OUT_ROADS, exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": features}, f, ensure_ascii=False, indent=2)
    print(f"Strategic mountain roads: {len(features)} corridors -> {os.path.getsize(out)//1024} KB")


if __name__ == "__main__":
    build_ming_routes()
    build_rivers_1820()
    build_lakes_1820()
    build_strategic_mountain_roads()
