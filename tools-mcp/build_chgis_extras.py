#!/usr/bin/env python3
"""
CHGIS V6 补充图层增量入库工具（零第三方依赖，纯 Python 标准库）
支持从 Harvard Dataverse (https://dataverse.harvard.edu/dataverse/chgis_v6) 下载后
放入 data/chgis/（任意子目录，如 data/chgis/extras/）的以下公开补充包：
  1. 集镇点位：v6_1820_twn_pts* / v6_1911_twn_pts*  -> 增量写入 data/chgis/chgis.sqlite (level='town')
  2. 明代驿站：v6_Ming_Stations_2016*               -> 增量写入 data/chgis/chgis.sqlite (level='station')
  3. 茶马古道：v6_TeaHorse_MajorRoutes / MinorRoutes -> 导出 data/roads/teahorse_routes.geojson
               v6_TeaHorse_Stops                     -> 增量写入 data/chgis/chgis.sqlite (level='station')

用法：
  python tools-mcp/build_chgis_extras.py            # 扫描 data/chgis/ 并增量入库
  python tools-mcp/build_chgis_extras.py --self-test # 构造内存样例 DBF/SHP 验证解析与增量写入逻辑
"""
import argparse
import glob
import json
import os
import sqlite3
import struct
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHGIS_DIR = os.path.join(ROOT, "data", "chgis")
CHGIS_DB = os.path.join(CHGIS_DIR, "chgis.sqlite")
OUT_TEAHORSE = os.path.join(ROOT, "data", "roads", "teahorse_routes.geojson")


def read_dbf(path):
    """兼容 UTF-8 与 GBK 编码的零依赖 DBF 读取器（自动兼容复旦 V4 与哈佛 V6）。"""
    bn = os.path.basename(path).lower()
    prefer_gbk = "gbk" in bn or "v4_" in bn
    rows = []
    with open(path, "rb") as f:
        hdr = f.read(32)
        if len(hdr) < 32:
            return rows
        nrec, hdr_len, rec_len = struct.unpack("<IHH", hdr[4:12])
        fields = []
        while True:
            fd = f.read(32)
            if not fd or fd[0] == 0x0D:
                break
            name = fd[:11].split(b"\x00")[0].decode("ascii", "ignore").upper()
            flen = fd[16]
            fields.append((name, flen))
        f.seek(hdr_len)
        for _ in range(nrec):
            rec = f.read(rec_len)
            if not rec or len(rec) < rec_len or rec[0:1] == b"*":
                continue
            off = 1
            row = {}
            for nm, flen in fields:
                raw = rec[off : off + flen]
                off += flen
                if prefer_gbk:
                    try:
                        val = raw.decode("gbk").strip()
                    except UnicodeDecodeError:
                        val = raw.decode("utf-8", "ignore").strip()
                else:
                    try:
                        val = raw.decode("utf-8").strip()
                    except UnicodeDecodeError:
                        val = raw.decode("gbk", "ignore").strip()
                row[nm] = val
            rows.append(row)
    return rows


def read_shp_points(path):
    """读取 Point (type 1 / 11) Shapefile，返回 [(lon, lat) | None, ...]。"""
    pts = []
    with open(path, "rb") as f:
        f.seek(100)
        while True:
            rh = f.read(8)
            if len(rh) < 8:
                break
            _rn, words = struct.unpack(">II", rh)
            content = f.read(words * 2)
            if len(content) < 4:
                break
            stype = struct.unpack("<i", content[0:4])[0]
            if stype in (1, 11) and len(content) >= 20:
                x, y = struct.unpack("<dd", content[4:20])
                pts.append((round(x, 4), round(y, 4)))
            else:
                pts.append(None)
    return pts


def read_shp_polylines(path):
    """读取 PolyLine (type 3 / 13) Shapefile 的分段坐标列表。"""
    geoms = []
    with open(path, "rb") as f:
        f.seek(100)
        while True:
            rh = f.read(8)
            if len(rh) < 8:
                break
            _rn, words = struct.unpack(">II", rh)
            content = f.read(words * 2)
            if len(content) < 4:
                break
            stype = struct.unpack("<i", content[0:4])[0]
            if stype not in (3, 13) or len(content) < 44:
                geoms.append([])
                continue
            num_parts, num_pts = struct.unpack("<ii", content[36:44])
            parts = list(struct.unpack(f"<{num_parts}i", content[44 : 44 + 4 * num_parts]))
            pts_off = 44 + 4 * num_parts
            pts = []
            for i in range(num_pts):
                x, y = struct.unpack("<dd", content[pts_off + i * 16 : pts_off + (i + 1) * 16])
                pts.append([round(x, 4), round(y, 4)])
            segs = []
            for pi in range(num_parts):
                s = parts[pi]
                e = parts[pi + 1] if pi + 1 < num_parts else num_pts
                if e - s >= 2:
                    segs.append(pts[s:e])
            geoms.append(segs)
    return geoms


def _pick_first(row, keys):
    for k in keys:
        v = row.get(k)
        if v:
            return v
    return ""


def _to_float(v):
    try:
        x = float(v)
        return x if x != 0.0 else None
    except (ValueError, TypeError):
        return None


def _short_town_name(name):
    for suf in ("驿", "铺", "镇", "市", "村", "渡", "关", "堡", "场", "集"):
        if len(name) > 2 and name.endswith(suf):
            return name[:-1]
    return name


def ingest_point_layer(dbf_path, level, default_type, beg_yr, end_yr, change_tag):
    rows = read_dbf(dbf_path)
    shp_path = os.path.splitext(dbf_path)[0] + ".shp"
    shp_pts = read_shp_points(shp_path) if os.path.exists(shp_path) else [None] * len(rows)

    records = []
    for i, r in enumerate(rows):
        name_ch = _pick_first(r, ("NAME_CH", "NAME_CN", "NAME", "STATION", "STOP_CH", "CHINESE"))
        if not name_ch:
            continue
        lon = _to_float(_pick_first(r, ("X_COOR", "LON", "LONGITUDE", "X")))
        lat = _to_float(_pick_first(r, ("Y_COOR", "LAT", "LATITUDE", "Y")))
        if (lon is None or lat is None) and i < len(shp_pts) and shp_pts[i]:
            lon, lat = shp_pts[i]
        if lon is None or lat is None or not (65.0 <= lon <= 145.0 and 12.0 <= lat <= 56.0):
            continue
        type_ch = _pick_first(r, ("TYPE_CH", "TYPE")) or default_type
        pres_loc = _pick_first(r, ("PRES_LOC", "MODERN", "COUNTY", "CNTY_CH"))
        if pres_loc.startswith("今"):
            pres_loc = pres_loc[1:]
        records.append({
            "sys_id": _pick_first(r, ("SYS_ID", "ID", "FID")) or f"{level}_{i}",
            "level": level,
            "name_ch": name_ch,
            "name_short": _short_town_name(name_ch),
            "name_ft": _pick_first(r, ("NAME_FT",)) or name_ch,
            "name_py": _pick_first(r, ("NAME_PY", "PINYIN", "NAME_EN")),
            "type_ch": type_ch,
            "lon": round(lon, 4),
            "lat": round(lat, 4),
            "beg_yr": beg_yr,
            "end_yr": end_yr,
            "pres_loc": pres_loc,
            "change": change_tag,
        })
    return records


def upsert_extra_records(db_path, records):
    if not os.path.exists(db_path):
        raise FileNotFoundError(f"CHGIS SQLite 不存在: {db_path}，请先运行 build_chgis.py")
    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    # 先清除旧的 town/station 增量记录，绝对不动原有 pref/cnty 数据
    cur.execute("DELETE FROM places WHERE level IN ('town', 'station')")
    cur.executemany(
        """
        INSERT INTO places
        (sys_id, level, name_ch, name_short, name_ft, name_py, type_ch, lon, lat, beg_yr, end_yr, pres_loc, change)
        VALUES (:sys_id, :level, :name_ch, :name_short, :name_ft, :name_py, :type_ch, :lon, :lat, :beg_yr, :end_yr, :pres_loc, :change)
        """,
        records,
    )
    conn.commit()
    counts = dict(cur.execute("SELECT level, COUNT(*) FROM places GROUP BY level").fetchall())
    conn.close()
    return counts


def export_teahorse_geojson(shp_paths, out_path):
    features = []
    for sp in shp_paths:
        dbf = os.path.splitext(sp)[0] + ".dbf"
        rows = read_dbf(dbf) if os.path.exists(dbf) else []
        geoms = read_shp_polylines(sp)
        tier = 1 if "major" in os.path.basename(sp).lower() else 2
        for idx, segs in enumerate(geoms):
            row = rows[idx] if idx < len(rows) else {}
            nm = _pick_first(row, ("NAME_CH", "NAME", "ROUTE_NAME")) or ("茶马古道干线" if tier == 1 else "茶马古道支线")
            for seg in segs:
                features.append({
                    "type": "Feature",
                    "geometry": {"type": "LineString", "coordinates": seg},
                    "properties": {"name": nm, "group": "茶马古道", "tier": tier},
                })
    if features:
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump({"type": "FeatureCollection", "features": features}, f, ensure_ascii=False, separators=(",", ":"))
    return len(features)


def run_ingest(search_dir=CHGIS_DIR, db_path=CHGIS_DB, teahorse_out=OUT_TEAHORSE):
    all_dbfs = glob.glob(os.path.join(search_dir, "**", "*.dbf"), recursive=True)
    all_shps = glob.glob(os.path.join(search_dir, "**", "*.shp"), recursive=True)

    extra_recs = []
    matched_files = []
    for dbf in all_dbfs:
        bn = os.path.basename(dbf).lower()
        if "1820_twn_pts" in bn or ("1820" in bn and "town" in bn):
            recs = ingest_point_layer(dbf, "town", "集镇", 1644, 1911, "CHGIS 1820 集镇")
            extra_recs.extend(recs)
            matched_files.append((dbf, len(recs)))
        elif "1911_twn_pts" in bn or ("1911" in bn and "town" in bn):
            recs = ingest_point_layer(dbf, "town", "集镇", 1820, 1911, "CHGIS 1911 集镇")
            extra_recs.extend(recs)
            matched_files.append((dbf, len(recs)))
        elif "ming_stations" in bn:
            recs = ingest_point_layer(dbf, "station", "明代驿站", 1368, 1644, "CHGIS 明代驿站")
            extra_recs.extend(recs)
            matched_files.append((dbf, len(recs)))
        elif "teahorse_stops" in bn:
            recs = ingest_point_layer(dbf, "station", "茶马古道站点", 960, 1911, "CHGIS 茶马古道")
            extra_recs.extend(recs)
            matched_files.append((dbf, len(recs)))

    teahorse_shps = [s for s in all_shps if "teahorse" in os.path.basename(s).lower() and "route" in os.path.basename(s).lower()]

    if not matched_files and not teahorse_shps:
        print("未在 data/chgis/ 中检测到待入库的补充包（v6_1820_twn_pts / v6_Ming_Stations_2016 / v6_TeaHorse_*）。")
        print("如需启用，请从 https://dataverse.harvard.edu/dataverse/chgis_v6 下载上述补充包解压至 data/chgis/extras/ 后重跑本脚本。")
        return {"points": 0, "teahorse_segments": 0}

    counts = {}
    if extra_recs:
        # 按 (name_ch, round(lon,2), round(lat,2), level) 去重，避免 1820 与 1911 重复集镇堆叠
        dedup = {}
        for r in extra_recs:
            k = (r["level"], r["name_ch"], round(r["lon"], 2), round(r["lat"], 2))
            if k not in dedup:
                dedup[k] = r
        final_recs = list(dedup.values())
        counts = upsert_extra_records(db_path, final_recs)
        print(f"已增量写入 {len(final_recs)} 条集镇/驿站记录 -> {db_path} (当前分布: {counts})")

    th_n = 0
    if teahorse_shps:
        th_n = export_teahorse_geojson(teahorse_shps, teahorse_out)
        print(f"已导出茶马古道 {th_n} 条路段 -> {teahorse_out}")

    return {"points": len(extra_recs), "teahorse_segments": th_n, "counts": counts}


def _write_test_dbf(path, fields, rows):
    nrec = len(rows)
    hdr_len = 32 + 32 * len(fields) + 1
    rec_len = 1 + sum(fl for _, fl in fields)
    with open(path, "wb") as f:
        f.write(struct.pack("<BBBBIHH20x", 3, 26, 12, 25, nrec, hdr_len, rec_len))
        for nm, fl in fields:
            f.write(nm.encode("ascii").ljust(11, b"\x00") + b"C" + b"\x00" * 4 + bytes([fl]) + b"\x00" * 15)
        f.write(b"\x0D")
        for r in rows:
            f.write(b" ")
            for nm, fl in fields:
                b = str(r.get(nm, "")).encode("utf-8")[:fl]
                f.write(b.ljust(fl, b" "))


def _write_test_polyline_shp(path, lines):
    recs = bytearray()
    for idx, pts in enumerate(lines, 1):
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        body = bytearray()
        body += struct.pack("<i4dii", 3, min(xs), min(ys), max(xs), max(ys), 1, len(pts))
        body += struct.pack("<i", 0)
        for x, y in pts:
            body += struct.pack("<dd", x, y)
        recs += struct.pack(">II", idx, len(body) // 2) + body
    total_words = (100 + len(recs)) // 2
    hdr = struct.pack(">7i", 9994, 0, 0, 0, 0, 0, total_words) + struct.pack("<2i8d", 1000, 3, 0, 0, 0, 0, 0, 0, 0, 0)
    with open(path, "wb") as f:
        f.write(hdr + recs)


def self_test():
    with tempfile.TemporaryDirectory() as td:
        test_db = os.path.join(td, "chgis.sqlite")
        conn = sqlite3.connect(test_db)
        conn.execute(
            """CREATE TABLE places (
                id INTEGER PRIMARY KEY AUTOINCREMENT, sys_id TEXT, level TEXT,
                name_ch TEXT, name_short TEXT, name_ft TEXT, name_py TEXT, type_ch TEXT,
                lon REAL, lat REAL, beg_yr INTEGER, end_yr INTEGER, pres_loc TEXT, change TEXT
            )"""
        )
        conn.execute(
            "INSERT INTO places (sys_id, level, name_ch, name_short, name_ft, name_py, type_ch, lon, lat, beg_yr, end_yr, pres_loc, change) "
            "VALUES ('c1','cnty','陈仓县','陈仓','陳倉縣','chencang','县',107.2786,34.3693,-221,757,'陕西宝鸡东','')"
        )
        conn.commit()
        conn.close()

        _write_test_dbf(
            os.path.join(td, "v6_1820_twn_pts_utf.dbf"),
            [("NAME_CH", 24), ("X_COOR", 12), ("Y_COOR", 12), ("PRES_LOC", 32)],
            [{"NAME_CH": "赤壁镇", "X_COOR": "113.611", "Y_COOR": "29.878", "PRES_LOC": "今湖北赤壁西北"}],
        )
        _write_test_dbf(
            os.path.join(td, "v6_Ming_Stations_2016.dbf"),
            [("NAME_CH", 24), ("X_COOR", 12), ("Y_COOR", 12), ("PRES_LOC", 32)],
            [{"NAME_CH": "潼关驿", "X_COOR": "110.3208", "Y_COOR": "34.6119", "PRES_LOC": "陕西潼关"}],
        )
        _write_test_polyline_shp(
            os.path.join(td, "v6_TeaHorse_MajorRoutes.shp"),
            [[(104.07, 30.66), (103.00, 29.98), (101.96, 30.05)]],
        )
        th_out = os.path.join(td, "teahorse.geojson")
        res = run_ingest(search_dir=td, db_path=test_db, teahorse_out=th_out)
        assert res["counts"] == {"cnty": 1, "town": 1, "station": 1}, f"Unexpected counts: {res}"
        assert res["teahorse_segments"] == 1
        with open(th_out, "r", encoding="utf-8") as f:
            gj = json.load(f)
        assert len(gj["features"]) == 1 and gj["features"][0]["geometry"]["coordinates"][0] == [104.07, 30.66]
        print("SELF_TEST_PASSED:", res)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--self-test", action="store_true", help="运行内置模拟 DBF/SHP 单元测试")
    args = ap.parse_args()
    if args.self_test:
        self_test()
    else:
        run_ingest()
