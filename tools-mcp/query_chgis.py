#!/usr/bin/env python3
"""
本地查询 CHGIS V6 县/郡/州/府古地名（按名称 + 可选年份）
用法:
  python tools-mcp/query_chgis.py 陈仓 -206
  python tools-mcp/query_chgis.py 好畤 -206
  python tools-mcp/query_chgis.py 故道 -206
"""
import os
import sqlite3
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(ROOT, "data", "chgis", "chgis.sqlite")


def query(name, year=None, limit=12):
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    like = f"%{name}%"
    if year is not None:
        sql = """
        SELECT *,
          CASE WHEN name_ch = ? OR name_short = ? THEN 0 ELSE 1 END AS exact_rank,
          CASE WHEN ? BETWEEN beg_yr AND end_yr THEN 0 ELSE 1 END AS year_rank
        FROM places
        WHERE name_ch LIKE ? OR name_short LIKE ? OR name_ft LIKE ? OR pres_loc LIKE ?
        ORDER BY year_rank ASC, exact_rank ASC, level DESC, beg_yr ASC
        LIMIT ?
        """
        rows = cur.execute(sql, (name, name, year, like, like, like, like, limit)).fetchall()
    else:
        sql = """
        SELECT *,
          CASE WHEN name_ch = ? OR name_short = ? THEN 0 ELSE 1 END AS exact_rank
        FROM places
        WHERE name_ch LIKE ? OR name_short LIKE ? OR name_ft LIKE ? OR pres_loc LIKE ?
        ORDER BY exact_rank ASC, beg_yr ASC
        LIMIT ?
        """
        rows = cur.execute(sql, (name, name, like, like, like, like, limit)).fetchall()
    conn.close()
    return rows


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python query_chgis.py <place_name> [year]")
        sys.exit(1)
    q_name = sys.argv[1]
    q_year = int(sys.argv[2]) if len(sys.argv) >= 3 else None
    for r in query(q_name, q_year):
        tag = "府州郡" if r["level"] == "pref" else "县治"
        hit = "✓当年有效" if (q_year is not None and r["beg_yr"] <= q_year <= r["end_yr"]) else ""
        print(
            f"[{tag}] {r['name_ch']} ({r['beg_yr']}..{r['end_yr']}) {hit} | "
            f"{r['lon']:.4f}, {r['lat']:.4f} | 今:{r['pres_loc']} | {r['change']}"
        )
