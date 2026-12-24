#!/usr/bin/env python3
"""
将 CHGIS V6 (v6_time_cnty_pts_utf_wgs84 + v6_time_pref_pts_utf_wgs84) 的 DBF/SHP
转换为：
  1. data/chgis/chgis.sqlite       (供本地精准年份+地名查询)
  2. data/chgis/chgis_places.json  (供 web-3d 3D 沙盘直接加载与检索)

零外部依赖，仅用 Python 标准库。
"""
import json
import os
import sqlite3
import struct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHGIS_DIR = os.path.join(ROOT, "data", "chgis")
CNTY_DBF = os.path.join(CHGIS_DIR, "cnty", "v6_time_cnty_pts_utf_wgs84.dbf")
PREF_DBF = os.path.join(CHGIS_DIR, "pref", "v6_time_pref_pts_utf_wgs84.dbf")
OUT_SQLITE = os.path.join(CHGIS_DIR, "chgis.sqlite")
OUT_JSON = os.path.join(CHGIS_DIR, "chgis_places.json")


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
            name = fd[:11].split(b"\x00")[0].decode("ascii", "ignore")
            ftype = chr(fd[11])
            flen = fd[16]
            fields.append((name, ftype, flen))
        f.seek(hdr_len)
        for _ in range(nrec):
            rec = f.read(rec_len)
            if not rec or len(rec) < rec_len or rec[0:1] == b"*":
                continue
            off = 1
            row = {}
            for name, _ftype, flen in fields:
                raw = rec[off : off + flen]
                off += flen
                row[name] = raw.decode("utf-8", "ignore").strip()
            rows.append(row)
    return rows


def to_float(s):
    try:
        v = float(s)
        return v if v != 0.0 else None
    except (ValueError, TypeError):
        return None


def to_int(s):
    try:
        return int(float(s))
    except (ValueError, TypeError):
        return None


def short_name(name_ch, type_ch):
    """去掉末尾行政后缀得到简称，便于地图简洁标注与模糊检索，如 '陈仓县' -> '陈仓'"""
    if not name_ch:
        return ""
    if type_ch and len(name_ch) > len(type_ch) + 1 and name_ch.endswith(type_ch):
        return name_ch[: -len(type_ch)]
    return name_ch


def main():
    all_records = []
    for level, dbf_path in [("pref", PREF_DBF), ("cnty", CNTY_DBF)]:
        raw_rows = read_dbf(dbf_path)
        for r in raw_rows:
            lon = to_float(r.get("X_COOR"))
            lat = to_float(r.get("Y_COOR"))
            name_ch = r.get("NAME_CH", "")
            beg_yr = to_int(r.get("BEG_YR"))
            end_yr = to_int(r.get("END_YR"))
            if not name_ch or lon is None or lat is None or beg_yr is None or end_yr is None:
                continue
            # 过滤明显异常坐标
            if not (65.0 <= lon <= 145.0 and 12.0 <= lat <= 56.0):
                continue
            type_ch = r.get("TYPE_CH", "")
            pres_loc = r.get("PRES_LOC", "")
            if pres_loc.startswith("今"):
                pres_loc = pres_loc[1:]
            beg_chg = r.get("BEG_CHG_TY", "")
            end_chg = r.get("END_CHG_TY", "")
            change = ""
            if beg_chg or end_chg:
                change = f"{beg_chg or '-'}→{end_chg or '-'}"
            all_records.append(
                {
                    "sys_id": r.get("SYS_ID", ""),
                    "level": level,
                    "name_ch": name_ch,
                    "name_short": short_name(name_ch, type_ch),
                    "name_ft": r.get("NAME_FT", ""),
                    "name_py": r.get("NAME_PY", ""),
                    "type_ch": type_ch,
                    "lon": round(lon, 4),
                    "lat": round(lat, 4),
                    "beg_yr": beg_yr,
                    "end_yr": end_yr,
                    "pres_loc": pres_loc,
                    "change": change,
                }
            )

    # 1. 写入 SQLite
    if os.path.exists(OUT_SQLITE):
        os.remove(OUT_SQLITE)
    conn = sqlite3.connect(OUT_SQLITE)
    cur = conn.cursor()
    cur.execute(
        """
        CREATE TABLE places (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sys_id TEXT,
            level TEXT,
            name_ch TEXT,
            name_short TEXT,
            name_ft TEXT,
            name_py TEXT,
            type_ch TEXT,
            lon REAL,
            lat REAL,
            beg_yr INTEGER,
            end_yr INTEGER,
            pres_loc TEXT,
            change TEXT
        )
        """
    )
    cur.executemany(
        """
        INSERT INTO places
        (sys_id, level, name_ch, name_short, name_ft, name_py, type_ch, lon, lat, beg_yr, end_yr, pres_loc, change)
        VALUES (:sys_id, :level, :name_ch, :name_short, :name_ft, :name_py, :type_ch, :lon, :lat, :beg_yr, :end_yr, :pres_loc, :change)
        """,
        all_records,
    )
    cur.execute("CREATE INDEX idx_name_ch ON places(name_ch)")
    cur.execute("CREATE INDEX idx_name_short ON places(name_short)")
    cur.execute("CREATE INDEX idx_years ON places(beg_yr, end_yr)")
    cur.execute("CREATE INDEX idx_level_years ON places(level, beg_yr, end_yr)")
    conn.commit()
    conn.close()

    # 2. 写入紧凑 JSON（字段顺序：name_ch, name_short, type_ch, lon, lat, beg_yr, end_yr, pres_loc, level, change）
    compact = {
        "source": "CHGIS V6 (Harvard / Fudan) Time Series County & Prefecture Points, WGS-84, academic/personal non-commercial use only",
        "fields": ["name", "short", "type", "lon", "lat", "beg", "end", "modern", "level", "change"],
        "count": len(all_records),
        "rows": [
            [
                x["name_ch"],
                x["name_short"],
                x["type_ch"],
                x["lon"],
                x["lat"],
                x["beg_yr"],
                x["end_yr"],
                x["pres_loc"],
                0 if x["level"] == "pref" else 1,
                x["change"],
            ]
            for x in all_records
        ],
    }
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(compact, f, ensure_ascii=False, separators=(",", ":"))

    pref_n = sum(1 for x in all_records if x["level"] == "pref")
    cnty_n = sum(1 for x in all_records if x["level"] == "cnty")
    print(f"Built {len(all_records)} records (pref={pref_n}, cnty={cnty_n})")
    print(f"  SQLite: {OUT_SQLITE} ({os.path.getsize(OUT_SQLITE) // 1024} KB)")
    print(f"  JSON:   {OUT_JSON} ({os.path.getsize(OUT_JSON) // 1024} KB)")


if __name__ == "__main__":
    main()
