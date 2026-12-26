#!/usr/bin/env python3
"""
Zero-Dependency Stdio MCP Server: `history-kb`
提供低 Token 原典检索（《资治通鉴·胡三省注》《史记三家注》）、按篇提要、电子年表与古地名精校：
  1. `search_classics`      — 按关键词与年份检索本地 SQLite FTS5（返回严格限字）
  2. `read_classic_passage` — 读取命中段落前后上下文
  3. `get_chapter_outline`  — 按《史记》130篇标准篇名或《通鉴》卷次快速获取整篇骨架提要
  4. `lookup_chronology`    — 共和元年(-841)至清末诸侯/帝王纪年换算与同期列国横向对照
  5. `resolve_places`       — 与前端 3D 沙盘同源的批量古地名精确解析（含先秦商周春秋 437+ 实核地名）
  6. `lookup_chgis_place`   — 查询 CHGIS V6 15,738 条秦至清府州郡县精确坐标与置废年份
  7. `lookup_tan_atlas`     — 检索本地 499 幅谭其骧《中国历史地图集》册页与坐标
  8. `sync_parallel_timeline` — 同期列国横切对照（按年份区间同步展示诸侯在位更替与《史记》《通鉴》同期大事）
"""
import json
import os
import re
import sqlite3
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
from chronology_data import (
    SHIJI_CHAPTERS,
    format_year_cn,
    match_shiji_chapter,
    parse_cn_number,
    query_chronology,
)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CLASSICS_DB = os.path.join(ROOT, "data", "classics", "classics.sqlite")
CHGIS_DB = os.path.join(ROOT, "data", "chgis", "chgis.sqlite")
TAN_ATLAS_INDEX = os.path.join(ROOT, "data", "tan-atlas", "tan_atlas_index.json")
LANDMARKS_GEOJSON = os.path.join(ROOT, "data", "landmarks", "passes_and_sites.geojson")
SETTLEMENTS_GEOJSON = os.path.join(ROOT, "jiangshan-map-main", "geojson", "settlements.geojson")
CHUNQIU_ATLAS_JSON = os.path.join(ROOT, "data", "chunqiu", "chunqiu_atlas.json")
PREQIN_EARLY_JSON = os.path.join(ROOT, "data", "chunqiu", "preqin_early.json")
ZH_HANT_JS = os.path.join(ROOT, "jiangshan-map-main", "js", "zh_hant.js")
_TAN_CACHE = None
_LANDMARKS_CACHE = None
_SETTLEMENTS_CACHE = None
_PREQIN_CACHE = None


def _load_t2s():
    t2s = {}
    if os.path.exists(ZH_HANT_JS):
        with open(ZH_HANT_JS, "r", encoding="utf-8") as f:
            code = f.read()
        m_s = re.search(r'const S_CHARS\s*=\s*"([^"]+)"', code)
        m_t = re.search(r'const T_CHARS\s*=\s*"([^"]+)"', code)
        if m_s and m_t:
            for sc, tc in zip(m_s.group(1), m_t.group(1)):
                if tc != sc and tc not in t2s:
                    t2s[tc] = sc
    t2s.update({"裏": "里", "裡": "里", "臺": "台", "後": "后", "復": "复", "於": "于", "雲": "云", "發": "发", "關": "关", "漢": "汉"})
    return str.maketrans(t2s)


T2S = _load_t2s()


def cjk_space_tokenize(text):
    out = []
    for ch in text:
        code = ord(ch)
        if 0x3400 <= code <= 0x9FFF or 0xF900 <= code <= 0xFAFF or 0x20000 <= code <= 0x2FFFF:
            out.append(" ")
            out.append(ch)
            out.append(" ")
        elif ch.isalnum():
            out.append(ch)
        else:
            out.append(" ")
    return re.sub(r"\s+", " ", "".join(out)).strip()


def build_fts_query(raw_query, search_notes=False):
    terms = [t.strip() for t in re.split(r"[\s,，、]+", raw_query.strip()) if t.strip()]
    clauses = []
    for t in terms:
        simp = t.translate(T2S)
        tok = cjk_space_tokenize(simp)
        if not tok:
            continue
        phrase = f'"{tok}"'
        if search_notes:
            clauses.append(f"(body_tok:{phrase} OR notes_tok:{phrase} OR chapter_tok:{phrase})")
        else:
            clauses.append(f"(body_tok:{phrase} OR chapter_tok:{phrase})")
    return " AND ".join(clauses)


def truncate_text(s, limit):
    if len(s) <= limit:
        return s
    return s[: max(0, limit - 1)] + "…"


def tool_search_classics(args):
    query = str(args.get("query") or "").strip()
    if not query:
        raise ValueError("Missing required parameter: query")
    book = str(args.get("book") or "all").strip()
    search_notes = bool(args.get("search_notes", False))
    include_notes = bool(args.get("include_notes", True))
    limit = max(1, min(10, int(args.get("limit") or 5)))
    max_chars = max(300, min(3200, int(args.get("max_chars") or 1600)))
    year = args.get("year")
    year_to = args.get("year_to")
    if year is not None and year != "":
        year = int(year)
        year_to = int(year_to) if (year_to is not None and year_to != "") else year
        if year_to < year:
            year, year_to = year_to, year
    else:
        year = None
        year_to = None

    fts_expr = build_fts_query(query, search_notes=search_notes)
    if not fts_expr:
        raise ValueError(f"Empty search terms for query: {query}")

    if not os.path.exists(CLASSICS_DB):
        raise FileNotFoundError(
            "Local classics index not found (data/classics/classics.sqlite). "
            "Place your own《史记》《资治通鉴》EPUB files in classics/ and run `python tools-mcp/build_classics.py`."
        )
    conn = sqlite3.connect(CLASSICS_DB)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    p_cols = {c[1] for c in cur.execute("PRAGMA table_info(passages)")}
    has_year_cols = "year_from" in p_cols and "year_to" in p_cols
    yr_select = ", p.year_from, p.year_to" if has_year_cols else ""

    sql = f"""
        SELECT p.id, p.book, p.vol_order, p.vol_label, p.chapter, p.era, p.para_idx,
               p.body_orig, p.notes_orig{yr_select}, bm25(passages_fts, 1.0, 2.0, 0.5) AS score
        FROM passages_fts
        JOIN passages p ON p.id = passages_fts.rowid
        WHERE passages_fts MATCH ?
    """
    params = [fts_expr]
    if book in ("资治通鉴", "史记"):
        sql += " AND p.book = ?"
        params.append(book)
    if year is not None and has_year_cols:
        # 纪年过滤仅限有明确数值年份的段落（主要为《资治通鉴》294卷全部段落）
        sql += " AND p.year_from IS NOT NULL AND p.year_from <= ? AND p.year_to >= ?"
        params.extend([year_to, year])
    sql += " ORDER BY score ASC LIMIT ?"
    params.append(limit)

    rows = cur.execute(sql, params).fetchall()
    conn.close()

    results = []
    used_chars = 0
    per_item_budget = max(220, max_chars // max(1, len(rows)))

    for r in rows:
        if used_chars >= max_chars:
            break
        remaining = max_chars - used_chars
        budget = min(remaining, per_item_budget + 180)
        body = truncate_text(r["body_orig"], int(budget * (0.62 if include_notes and r["notes_orig"] else 1.0)))
        notes = ""
        if include_notes and r["notes_orig"]:
            note_budget = max(80, budget - len(body))
            notes = truncate_text(r["notes_orig"], note_budget)
        used_chars += len(body) + len(notes)
        item = {
            "book": r["book"],
            "vol_order": r["vol_order"],
            "vol": r["vol_label"],
            "chapter": r["chapter"],
            "era": r["era"] or "",
            "para_idx": r["para_idx"],
            "body": body,
        }
        if has_year_cols and r["year_from"] is not None:
            item["year_from"] = r["year_from"]
            item["year_to"] = r["year_to"]
        if include_notes and notes:
            item["notes"] = notes
        results.append(item)

    return {
        "query": query,
        "book_filter": book,
        "year_filter": [year, year_to] if year is not None else None,
        "returned": len(results),
        "total_chars": used_chars,
        "hits": results,
    }


def tool_read_classic_passage(args):
    book = str(args.get("book") or "").strip()
    vol_order = int(args.get("vol_order") or 0)
    para_start = max(1, int(args.get("para_start") or 1))
    count = max(1, min(8, int(args.get("count") or 3)))
    include_notes = bool(args.get("include_notes", True))
    max_chars = max(400, min(3200, int(args.get("max_chars") or 2000)))

    if book not in ("资治通鉴", "史记") or vol_order <= 0:
        raise ValueError("Require valid book ('资治通鉴' or '史记') and vol_order (>0)")

    if not os.path.exists(CLASSICS_DB):
        raise FileNotFoundError(
            "Local classics index not found (data/classics/classics.sqlite). "
            "Place your own《史记》《资治通鉴》EPUB files in classics/ and run `python tools-mcp/build_classics.py`."
        )
    conn = sqlite3.connect(CLASSICS_DB)
    conn.row_factory = sqlite3.Row
    rows = conn.execute(
        """
        SELECT book, vol_order, vol_label, chapter, era, para_idx, body_orig, notes_orig
        FROM passages
        WHERE book = ? AND vol_order = ? AND para_idx BETWEEN ? AND ?
        ORDER BY para_idx ASC
        """,
        (book, vol_order, para_start, para_start + count - 1),
    ).fetchall()
    conn.close()

    passages = []
    used = 0
    for r in rows:
        if used >= max_chars:
            break
        body = truncate_text(r["body_orig"], max_chars - used)
        used += len(body)
        entry = {
            "para_idx": r["para_idx"],
            "era": r["era"] or "",
            "body": body,
        }
        if include_notes and r["notes_orig"] and used < max_chars:
            nt = truncate_text(r["notes_orig"], max_chars - used)
            used += len(nt)
            entry["notes"] = nt
        passages.append(entry)

    return {
        "book": book,
        "vol_order": vol_order,
        "chapter": rows[0]["chapter"] if rows else "",
        "passages": passages,
        "total_chars": used,
    }


def tool_lookup_chgis_place(args):
    place = str(args.get("place") or "").strip()
    if not place:
        raise ValueError("Missing required parameter: place")
    year = args.get("year")
    if year is not None and str(year).strip() != "":
        year = int(year)
    else:
        year = None
    limit = max(1, min(20, int(args.get("limit") or 8)))

    conn = sqlite3.connect(CHGIS_DB)
    conn.row_factory = sqlite3.Row
    simp = place.translate(T2S)
    like = f"%{simp}%"

    if year is not None:
        rows = conn.execute(
            """
            SELECT level, name_ch, name_short, type_ch, lon, lat, beg_yr, end_yr, pres_loc, change,
              CASE WHEN name_ch = ? OR name_short = ? THEN 0 ELSE 1 END AS exact_rank,
              CASE WHEN ? BETWEEN beg_yr AND end_yr THEN 0 ELSE 1 END AS year_rank
            FROM places
            WHERE name_ch LIKE ? OR name_short LIKE ? OR name_ft LIKE ? OR pres_loc LIKE ?
            ORDER BY year_rank ASC, exact_rank ASC, beg_yr ASC
            LIMIT ?
            """,
            (simp, simp, year, like, like, like, like, limit),
        ).fetchall()
    else:
        rows = conn.execute(
            """
            SELECT level, name_ch, name_short, type_ch, lon, lat, beg_yr, end_yr, pres_loc, change,
              CASE WHEN name_ch = ? OR name_short = ? THEN 0 ELSE 1 END AS exact_rank
            FROM places
            WHERE name_ch LIKE ? OR name_short LIKE ? OR name_ft LIKE ? OR pres_loc LIKE ?
            ORDER BY exact_rank ASC, beg_yr ASC
            LIMIT ?
            """,
            (simp, simp, like, like, like, like, limit),
        ).fetchall()
    conn.close()

    return {
        "query": place,
        "year": year,
        "count": len(rows),
        "places": [
            {
                "name": r["name_ch"],
                "type": r["type_ch"],
                "level": "府州郡" if r["level"] == "pref" else "县治",
                "coord": [r["lon"], r["lat"]],
                "span": [r["beg_yr"], r["end_yr"]],
                "active_in_year": (year is not None and r["beg_yr"] <= year <= r["end_yr"]),
                "modern": r["pres_loc"],
                "change": r["change"],
            }
            for r in rows
        ],
    }


def tool_lookup_tan_atlas(args):
    global _TAN_CACHE
    if not os.path.exists(TAN_ATLAS_INDEX):
        raise FileNotFoundError(f"Tan Atlas index not found: {TAN_ATLAS_INDEX}. Run tools-mcp/build_tan_atlas_index.py first.")
    if _TAN_CACHE is None:
        with open(TAN_ATLAS_INDEX, "r", encoding="utf-8") as f:
            _TAN_CACHE = json.load(f)

    query = (args.get("query") or "").strip().translate(T2S)
    year = args.get("year")
    if year is not None and year != "":
        year = int(year)
    else:
        year = None
    lon = args.get("lon")
    lat = args.get("lat")
    has_coord = lon is not None and lat is not None
    if has_coord:
        lon, lat = float(lon), float(lat)
    limit = max(1, min(int(args.get("limit") or 8), 20))

    tokens = [t for t in re.split(r"[\s,，、/]+", query) if t]
    scored = []
    for p in _TAN_CACHE.get("plates", []):
        title = p["title"]
        era_label = p["era_label"]
        region = p.get("region") or ""
        hay = f"{era_label} {p['era_folder']} {title} {region}".translate(T2S)

        score = 0.0
        if tokens:
            matched_tokens = sum(1 for tok in tokens if tok in hay)
            if matched_tokens == 0:
                continue
            score -= matched_tokens * 25.0
            if any(tok == title for tok in tokens):
                score -= 20.0
        if year is not None:
            if p["year_from"] <= year <= p["year_to"]:
                score -= 30.0
            else:
                dist_yr = min(abs(year - p["year_from"]), abs(year - p["year_to"]))
                score += min(40.0, dist_yr / 20.0)
        if has_coord and p.get("center"):
            d = ((p["center"][0] - lon) ** 2 + (p["center"][1] - lat) ** 2) ** 0.5
            score += d * (1.2 if p.get("is_overview") else 2.2)
            if p.get("is_overview"):
                score += 6.0
        elif has_coord:
            score += 25.0

        scored.append((score, p))

    scored.sort(key=lambda x: (x[0], x[1]["vol"], x[1]["page_num"]))
    results = []
    for _, p in scored[:limit]:
        rel = p["rel_url"].replace("../", "")
        abs_path = os.path.normpath(os.path.join(ROOT, rel))
        results.append({
            "title": p["title"],
            "era": p["era_label"],
            "vol_page": f"第{p['vol']}册 第{p['page']}页",
            "span": [p["year_from"], p["year_to"]],
            "center": p.get("center"),
            "file_path": abs_path,
        })
    return {"query": query, "year": year, "count": len(results), "plates": results}


def _load_landmarks():
    global _LANDMARKS_CACHE
    if _LANDMARKS_CACHE is None:
        if os.path.exists(LANDMARKS_GEOJSON):
            with open(LANDMARKS_GEOJSON, "r", encoding="utf-8") as f:
                _LANDMARKS_CACHE = json.load(f).get("features", [])
        else:
            _LANDMARKS_CACHE = []
    return _LANDMARKS_CACHE


def _load_settlements():
    global _SETTLEMENTS_CACHE
    if _SETTLEMENTS_CACHE is None:
        if os.path.exists(SETTLEMENTS_GEOJSON):
            with open(SETTLEMENTS_GEOJSON, "r", encoding="utf-8") as f:
                _SETTLEMENTS_CACHE = json.load(f).get("features", [])
        else:
            _SETTLEMENTS_CACHE = []
    return _SETTLEMENTS_CACHE


def _load_preqin_places():
    global _PREQIN_CACHE
    if _PREQIN_CACHE is None:
        feats = []
        for path in (CHUNQIU_ATLAS_JSON, PREQIN_EARLY_JSON):
            if os.path.exists(path):
                with open(path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                feats.extend((data.get("settlements") or {}).get("features", []))
                for tf in (data.get("tribes") or {}).get("features", []):
                    tp = dict(tf.get("properties") or {})
                    nm = re.sub(r"\s+", "", tp.get("name") or "")
                    if nm:
                        feats.append({
                            "type": "Feature",
                            "geometry": tf["geometry"],
                            "properties": {
                                "ancient": nm,
                                "modern": "",
                                "from": tp.get("from", -770),
                                "to": tp.get("to", -404),
                                "plate": tp.get("plate", ""),
                                "kind": "古族",
                                "remark": tp.get("remark", ""),
                            },
                        })
        _PREQIN_CACHE = feats
    return _PREQIN_CACHE


def _match_preqin_place(q_simp, year, preqin_feats):
    if not preqin_feats:
        return None
    cands = []
    for f in preqin_feats:
        pr = f.get("properties") or {}
        anc = (pr.get("ancient") or "").translate(T2S)
        short = anc.split("（")[0]
        paren = ""
        m = re.search(r"（([^）]+)）", anc)
        if m:
            paren = m.group(1)
        paren_parts = [x.strip() for x in re.split(r"[/·、]", paren) if x.strip()]
        mod = (pr.get("modern") or "").translate(T2S)
        exact_rank = None
        if q_simp == anc or q_simp == short:
            exact_rank = 0
        elif q_simp in paren_parts:
            exact_rank = 1
        elif mod and q_simp == mod:
            exact_rank = 2
        if exact_rank is not None:
            y_from = pr.get("from", -770)
            y_to = pr.get("to", -404)
            in_yr = year is None or (y_from <= year <= y_to)
            dist = 0 if in_yr else min(abs(year - y_from), abs(year - y_to))
            tier = pr.get("tier", 3)
            cands.append((0 if in_yr else 1, exact_rank, dist, tier, f))
    if not cands:
        return None
    cands.sort(key=lambda x: (x[0], x[1], x[2], x[3]))
    in_yr_flag, _, _, _, f = cands[0]
    pr = f["properties"]
    coords = f["geometry"]["coordinates"]
    return {
        "query": q_simp,
        "status": "OK",
        "source": "preqin_atlas",
        "name": pr.get("ancient") or q_simp,
        "lon": coords[0],
        "lat": coords[1],
        "modern": pr.get("modern") or "",
        "span": [pr.get("from", -770), pr.get("to", -404)],
        "out_of_era": bool(year is not None and in_yr_flag == 1),
        "note": pr.get("remark") or f"先秦实核城邑（{pr.get('plate', '')}）",
    }


def tool_resolve_places(args):
    """
    批量古地名精确解析（与前端 3D 沙盘完全共享同一套 5 级优先级）：
    ① 精校雄关/战地精确名称（kind=='pass' 或 calibrated==True）→ ② CHGIS V6 当年有效郡县 →
    ③ 江山历代城邑 → ④ 其余古迹精确名与雄关别名 → ⑤ CHGIS 跨时期兜底（标 out_of_era）；
    未命中明确报 status='MISS'，彻底杜绝 AI 生成战役 JSON 时猜坐标。
    """
    raw_names = args.get("names")
    if not isinstance(raw_names, list) or not raw_names:
        raise ValueError("Missing required non-empty list parameter: names")
    year = args.get("year")
    year = int(year) if (year is not None and year != "") else None

    landmarks = _load_landmarks()
    settlements = _load_settlements()
    preqin_places = _load_preqin_places()
    conn = sqlite3.connect(CHGIS_DB) if os.path.exists(CHGIS_DB) else None
    if conn:
        conn.row_factory = sqlite3.Row

    resolved = []
    missed = []

    for raw in raw_names[:40]:
        q = str(raw or "").strip()
        if not q:
            continue
        q_simp = q.translate(T2S)
        hit = None

        # 0) 若指定先秦年份（<= -404），优先匹配经谭图第1册与CHGIS实核的先秦（商/西周/春秋）城邑库
        if year is not None and year <= -404 and preqin_places:
            pq_hit = _match_preqin_place(q_simp, year, preqin_places)
            if pq_hit is not None:
                pq_hit["query"] = q
                hit = pq_hit

        # 1) 精校雄关/战地（kind=='pass' 或 calibrated==True）精确名称命中（不含宽泛别名，也不让上游粗略古迹压过 CHGIS 精校县治如陈仓）
        if hit is None:
            for f in landmarks:
                pr = f.get("properties") or {}
                if not (pr.get("kind") == "pass" or pr.get("calibrated")):
                    continue
                nm = (pr.get("name") or "").translate(T2S)
                if q_simp == nm:
                    app = pr.get("appear", -403)
                    van = pr.get("vanish", 2026)
                    coords = f["geometry"]["coordinates"]
                    hit = {
                        "query": q,
                        "status": "OK",
                        "source": "landmarks_calibrated",
                        "name": pr.get("name"),
                        "lon": coords[0],
                        "lat": coords[1],
                        "modern": pr.get("modern") or "",
                        "span": [app, van],
                        "out_of_era": bool(year is not None and not (app <= year <= van)),
                        "note": pr.get("note") or "",
                    }
                    break

        # 2) CHGIS V6 当年有效精确匹配（name_ch 或 name_short）
        if hit is None and conn is not None:
            rows = conn.execute(
                """
                SELECT name_ch, name_short, type_ch, level, lon, lat, beg_yr, end_yr, pres_loc
                FROM places
                WHERE (name_ch = ? OR name_short = ? OR name_ft = ?) AND level IN ('pref', 'cnty')
                """,
                (q_simp, q_simp, q),
            ).fetchall()
            if rows:
                if year is not None:
                    active = [r for r in rows if r["beg_yr"] <= year <= r["end_yr"]]
                    if active:
                        active.sort(key=lambda r: (0 if r["level"] == "pref" else 1, -(r["end_yr"] - r["beg_yr"])))
                        r = active[0]
                        hit = {
                            "query": q,
                            "status": "OK",
                            "source": "chgis_v6",
                            "name": r["name_ch"],
                            "lon": r["lon"],
                            "lat": r["lat"],
                            "modern": r["pres_loc"] or "",
                            "span": [r["beg_yr"], r["end_yr"]],
                            "out_of_era": False,
                            "note": f"CHGIS {r['type_ch'] or r['level']}（当年有效）",
                        }

        # 3) 江山历代城邑精确匹配（当期优先，其次全期）
        if hit is None and settlements:
            s_matches = []
            for f in settlements:
                pr = f.get("properties") or {}
                anc = (pr.get("ancient") or "").translate(T2S)
                mod = (pr.get("modern") or "").translate(T2S)
                if q_simp == anc or q_simp == mod:
                    y_from = pr.get("from", -403)
                    y_to = pr.get("to", 1948)
                    in_yr = year is None or (y_from <= year <= y_to)
                    s_matches.append((0 if in_yr else 1, 0 if q_simp == anc else 1, f))
            if s_matches:
                s_matches.sort(key=lambda x: (x[0], x[1]))
                in_yr_flag, _, f = s_matches[0]
                pr = f["properties"]
                coords = f["geometry"]["coordinates"]
                hit = {
                    "query": q,
                    "status": "OK",
                    "source": "jiangshan_settlements",
                    "name": pr.get("ancient") or q,
                    "lon": coords[0],
                    "lat": coords[1],
                    "modern": pr.get("modern") or "",
                    "span": [pr.get("from", -403), pr.get("to", 1948)],
                    "out_of_era": bool(year is not None and in_yr_flag == 1),
                    "note": pr.get("remark") or "江山历代名城",
                }

        # 3b) 未指定先秦年份时也兜底检索先秦城邑库（确保宛丘、新田、城濮、柏举、甘鹿等随时可查）
        if hit is None and preqin_places:
            pq_hit = _match_preqin_place(q_simp, year, preqin_places)
            if pq_hit is not None:
                pq_hit["query"] = q
                hit = pq_hit

        # 4) 其余古迹名胜精确名 + 精校雄关/战地别名匹配（排在 CHGIS/江山精确匹配之后）
        if hit is None:
            for f in landmarks:
                pr = f.get("properties") or {}
                nm = (pr.get("name") or "").translate(T2S)
                if q_simp == nm:
                    app = pr.get("appear", -403)
                    van = pr.get("vanish", 2026)
                    coords = f["geometry"]["coordinates"]
                    hit = {
                        "query": q,
                        "status": "OK",
                        "source": "landmarks_site",
                        "name": pr.get("name"),
                        "lon": coords[0],
                        "lat": coords[1],
                        "modern": pr.get("modern") or "",
                        "span": [app, van],
                        "out_of_era": bool(year is not None and not (app <= year <= van)),
                        "note": pr.get("note") or "",
                    }
                    break
        if hit is None:
            for f in landmarks:
                pr = f.get("properties") or {}
                aliases = [a.strip().translate(T2S) for a in (pr.get("aliases") or "").split("/") if a.strip()]
                if q_simp in aliases:
                    app = pr.get("appear", -403)
                    van = pr.get("vanish", 2026)
                    coords = f["geometry"]["coordinates"]
                    hit = {
                        "query": q,
                        "status": "OK",
                        "source": "landmarks_alias",
                        "name": pr.get("name"),
                        "lon": coords[0],
                        "lat": coords[1],
                        "modern": pr.get("modern") or "",
                        "span": [app, van],
                        "out_of_era": bool(year is not None and not (app <= year <= van)),
                        "note": f"别名命中「{pr.get('name')}」 · {pr.get('note') or ''}".strip(" ·"),
                    }
                    break

        # 5) CHGIS V6 跨时期精确/模糊兜底（明确标注 out_of_era 警示）
        if hit is None and conn is not None:
            rows = conn.execute(
                """
                SELECT name_ch, name_short, type_ch, level, lon, lat, beg_yr, end_yr, pres_loc
                FROM places
                WHERE name_ch = ? OR name_short = ? OR name_ch LIKE ? OR pres_loc LIKE ?
                LIMIT 15
                """,
                (q_simp, q_simp, f"{q_simp}%", f"%{q_simp}%"),
            ).fetchall()
            if rows:
                def _rank(r):
                    exact = 0 if (r["name_ch"] == q_simp or r["name_short"] == q_simp) else 1
                    lvl_ord = {"pref": 0, "cnty": 1, "station": 2, "town": 3}.get(r["level"], 4)
                    dist = 0 if year is None else (0 if r["beg_yr"] <= year <= r["end_yr"] else min(abs(year - r["beg_yr"]), abs(year - r["end_yr"])))
                    return (exact, lvl_ord if lvl_ord >= 2 else 0, dist, lvl_ord)

                rows.sort(key=_rank)
                r = rows[0]
                is_extra = r["level"] in ("town", "station")
                out_era = bool(year is not None and not is_extra and not (r["beg_yr"] <= year <= r["end_yr"]))
                hit = {
                    "query": q,
                    "status": "OK",
                    "source": "chgis_v6_extra" if is_extra else "chgis_v6_fallback",
                    "name": r["name_ch"],
                    "lon": r["lon"],
                    "lat": r["lat"],
                    "modern": r["pres_loc"] or "",
                    "span": [r["beg_yr"], r["end_yr"]],
                    "out_of_era": out_era,
                    "note": f"CHGIS 补充点位（{r['type_ch'] or r['level']}）" if is_extra else (f"CHGIS 跨期匹配（置废 {r['beg_yr']}..{r['end_yr']}）" if out_era else f"CHGIS {r['type_ch'] or r['level']}"),
                }

        if hit is not None:
            resolved.append(hit)
        else:
            missed.append(q)
            resolved.append({
                "query": q,
                "status": "MISS",
                "source": None,
                "note": "本地雄关/CHGIS/江山城邑均未命中，建议调 lookup_tan_atlas 查阅谭图原页核实，严禁猜测坐标",
            })

    if conn:
        conn.close()
    return {
        "year": year,
        "total": len(resolved),
        "matched": len(resolved) - len(missed),
        "missed": missed,
        "places": resolved,
    }


def _int_to_cn_vol(n):
    digits = "零一二三四五六七八九"
    if n <= 0:
        return str(n)
    parts = []
    hundreds = n // 100
    rem = n % 100
    tens = rem // 10
    ones = rem % 10
    if hundreds:
        parts.append(digits[hundreds] + "百")
        if tens == 0 and ones > 0:
            parts.append("零")
    if tens:
        if hundreds == 0 and tens == 1:
            parts.append("十")
        else:
            parts.append(digits[tens] + "十")
    if ones:
        parts.append(digits[ones])
    return "".join(parts)


def tool_get_chapter_outline(args):
    """按《史记》130篇篇名/简称/卷次或《资治通鉴》卷次快速获取整篇段落骨架与纪年分布。"""
    raw_ch = str(args.get("chapter") or "").strip()
    if not raw_ch:
        raise ValueError("Missing required parameter: chapter")
    book_arg = str(args.get("book") or "auto").strip()
    para_offset = max(1, int(args.get("para_offset", 1)))
    max_chars = max(600, min(int(args.get("max_chars", 2800)), 4200))

    if not os.path.exists(CLASSICS_DB):
        raise FileNotFoundError(
            "本地原典数据库尚未构建（data/classics/classics.sqlite 不存在）。"
            "请先将个人合法持有的古籍 EPUB 放入 classics/ 目录，然后运行 python tools-mcp/build_classics.py。"
        )

    q_simp = raw_ch.translate(T2S)
    shiji_hits = match_shiji_chapter(q_simp)

    # 自动判定书目
    if book_arg in ("史记", "资治通鉴"):
        book = book_arg
    else:
        if any(k in q_simp for k in ("通鉴", "资治通鉴")):
            book = "资治通鉴"
        elif any(k in q_simp for k in ("本纪", "世家", "列传", "年表", "月表", "世表", "书")) or (shiji_hits and shiji_hits[0][3] <= 2):
            book = "史记"
        else:
            # 纯卷号：超过 130 必为通鉴，否则优先史记
            m_n = re.search(r"([一二三四五六七八九十百0-9]+)", q_simp)
            v_try = parse_cn_number(m_n.group(1)) if m_n else None
            book = "资治通鉴" if (v_try and v_try > 130) else ("史记" if shiji_hits else "资治通鉴")

    conn = sqlite3.connect(CLASSICS_DB)
    conn.row_factory = sqlite3.Row
    vol_order = None
    canonical_title = raw_ch
    vol_num = None
    category = ""

    if book == "史记":
        if not shiji_hits:
            conn.close()
            raise ValueError(f"未在《史记》130篇标准目录中匹配到：{raw_ch}")
        vol_num, category, canonical_title, _ = shiji_hits[0]
        cn_vol = f"卷{_int_to_cn_vol(vol_num)}"
        row = conn.execute(
            "SELECT vol_order FROM passages WHERE book='史记' AND (vol_label=? OR chapter=? OR chapter LIKE ?) LIMIT 1",
            (cn_vol, cn_vol, f"%{canonical_title}%"),
        ).fetchone()
        if row:
            vol_order = row["vol_order"]
        else:
            # 兜底按标准卷次偏移（跳过序言）
            row2 = conn.execute(
                "SELECT vol_order FROM passages WHERE book='史记' AND vol_label LIKE '卷%' GROUP BY vol_order ORDER BY vol_order LIMIT 1 OFFSET ?",
                (vol_num - 1,),
            ).fetchone()
            vol_order = row2["vol_order"] if row2 else None
    else:
        q_clean = re.sub(r"^(资治通鉴|通鉴)[·•\s]*", "", q_simp).strip()
        m_v = re.search(r"卷?第?\s*([一二三四五六七八九十百0-9]+)", q_clean)
        vol_num = parse_cn_number(m_v.group(1)) if m_v else None
        if vol_num and 1 <= vol_num <= 294:
            cn_vol = f"卷第{_int_to_cn_vol(vol_num)}"
            canonical_title = f"资治通鉴{cn_vol}"
            row = conn.execute(
                "SELECT vol_order FROM passages WHERE book='资治通鉴' AND (chapter LIKE ? OR vol_label LIKE ?) LIMIT 1",
                (f"%{cn_vol}", f"%{cn_vol}"),
            ).fetchone()
            if row:
                vol_order = row["vol_order"]
        if vol_order is None:
            row = conn.execute(
                "SELECT vol_order, chapter FROM passages WHERE book='资治通鉴' AND chapter LIKE ? LIMIT 1",
                (f"%{q_clean}%",),
            ).fetchone()
            if row:
                vol_order = row["vol_order"]
                canonical_title = row["chapter"]

    if vol_order is None:
        conn.close()
        raise ValueError(f"在本地《{book}》数据库中未定位到：{raw_ch}")

    rows = conn.execute(
        """
        SELECT para_idx, era, year_from, year_to, body_simp
        FROM passages
        WHERE book = ? AND vol_order = ?
        ORDER BY para_idx
        """,
        (book, vol_order),
    ).fetchall()
    conn.close()

    total_paras = len(rows)
    total_body_chars = sum(len(r["body_simp"] or "") for r in rows)
    years = [r["year_from"] for r in rows if r["year_from"] is not None]
    year_span = [min(years), max(years)] if years else None

    sliced = [r for r in rows if r["para_idx"] >= para_offset]
    # 为每段分配动态摘要字数，尽量单次覆盖整篇骨架（超长篇可配合 para_offset 续看）
    per_para_budget = max(14, min(95, (max_chars // max(1, len(sliced))) - 5))
    outline = []
    used = 0
    truncated = False
    for r in sliced:
        body = (r["body_simp"] or "").strip().replace("\n", " ")
        if not body:
            continue
        snippet = body if len(body) <= per_para_budget else body[:per_para_budget].rstrip() + "…"
        entry = {
            "para_idx": r["para_idx"],
            "chars": len(body),
            "preview": snippet,
        }
        if r["year_from"] is not None:
            entry["year"] = r["year_from"]
        if used + len(snippet) + 4 > max_chars:
            truncated = True
            break
        used += len(snippet) + 4
        outline.append(entry)

    result = {
        "book": book,
        "vol_num": vol_num,
        "vol_order": vol_order,
        "title": canonical_title,
        "category": category,
        "total_paragraphs": total_paras,
        "total_chars": total_body_chars,
        "year_span": year_span,
        "shown_paragraphs": len(outline),
        "truncated": truncated,
        "outline": outline,
    }
    if book == "史记" and len(shiji_hits) > 1:
        result["other_matches"] = [f"卷{v} {t}" for v, _, t, _ in shiji_hits[1:5]]
    return result


def tool_lookup_chronology(args):
    """电子年表查询：共和元年(-841)至清末诸侯/帝王纪年换算、同期列国对照与当年《资治通鉴》大事。"""
    query = str(args.get("query") or "").strip().translate(T2S)
    year = args.get("year")
    state_filter = str(args.get("state") or "").strip().translate(T2S) or None
    if not query and (year is None or year == ""):
        raise ValueError("Provide at least one of 'query' (e.g. '魏惠王十八年', '陈宣公二十一年') or 'year' (e.g. -353).")

    res = query_chronology(query=query, year=year, state_filter=state_filter)
    ty = res.get("year")

    # 若命中公元年份在《资治通鉴》覆盖区间 (-403..959) 且本地库已建，附带当年通鉴大事提要
    tongjian_events = []
    if ty is not None and -403 <= ty <= 959 and os.path.exists(CLASSICS_DB):
        conn = sqlite3.connect(CLASSICS_DB)
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            """
            SELECT vol_order, chapter, para_idx, body_simp
            FROM passages
            WHERE book = '资治通鉴' AND year_from <= ? AND year_to >= ?
            ORDER BY vol_order, para_idx
            LIMIT 8
            """,
            (ty, ty),
        ).fetchall()
        conn.close()
        budget = 480
        used = 0
        for r in rows:
            txt = (r["body_simp"] or "").strip()
            if not txt:
                continue
            snip = txt[:95] + ("…" if len(txt) > 95 else "")
            if used + len(snip) > budget:
                break
            used += len(snip)
            tongjian_events.append({
                "chapter": r["chapter"],
                "vol_order": r["vol_order"],
                "para_idx": r["para_idx"],
                "preview": snip,
            })

    if tongjian_events:
        res["tongjian_year_events"] = tongjian_events
    return res


def tool_sync_parallel_timeline(args):
    """
    同期列国横切对照工具：
    给定起止年份区间（最多 40 年）与可选关注政权列表，自动合并：
      1) 共和元年(-841)至清末各政权在位君主与交接节点（源自 chronology_data）
      2) 《资治通鉴》区间内按年实查大事（-403..959）或《史记》同期诸侯世家/年表命中段落（<-403）
    专门用于读《史记·世家》时解决各家时间线交错、理清同一时期列国联动大势。
    """
    if args.get("year_from") is None or args.get("year_from") == "":
        raise ValueError("Missing required integer parameter: year_from")
    y_from = int(args["year_from"])
    y_to_raw = args.get("year_to")
    y_to = int(y_to_raw) if (y_to_raw is not None and y_to_raw != "") else (y_from + 10)
    if y_to < y_from:
        y_from, y_to = y_to, y_from
    if y_to - y_from > 40:
        y_to = y_from + 40

    req_states = args.get("states") or []
    req_states = [str(s).strip() for s in req_states if str(s).strip()]
    max_chars = max(800, min(int(args.get("max_chars", 2400)), 3800))

    # 1) 扫描区间内同期诸侯/帝王在位与更替
    state_tracks = {}
    ruler_keywords = []
    seen_rulers = set()
    for yr in range(y_from, y_to + 1):
        if yr == 0:
            continue
        res = query_chronology(year=yr)
        cont = res.get("contemporaries") or []
        for row in cont:
            st = row.get("state") or ""
            if req_states and st not in req_states:
                continue
            ruler = row.get("ruler_or_era") or ""
            reg_yr = row.get("regnal_year")
            note = row.get("note") or ""
            tr = state_tracks.setdefault(st, [])
            if not tr or tr[-1]["ruler"] != ruler:
                tr.append({
                    "ruler": ruler,
                    "from": yr,
                    "to": yr,
                    "regnal_from": reg_yr,
                    "regnal_to": reg_yr,
                    "note": note,
                })
            else:
                tr[-1]["to"] = yr
                tr[-1]["regnal_to"] = reg_yr
            if ruler and ruler not in seen_rulers and st in ("周", "晋", "齐", "楚", "秦", "鲁", "郑", "宋", "卫", "陈", "吴", "越", "魏", "赵", "韩", "燕"):
                seen_rulers.add(ruler)
                ruler_keywords.append((st, ruler))

    rulers_summary = {}
    for st, segments in state_tracks.items():
        rulers_summary[st] = [
            (
                f"{seg['ruler']}（{format_year_cn(seg['from'])}第{seg['regnal_from']}年 – {format_year_cn(seg['to'])}第{seg['regnal_to']}年）"
                if seg["from"] != seg["to"]
                else f"{seg['ruler']}（{format_year_cn(seg['from'])}第{seg['regnal_from']}年）"
            ) + (f" · {seg['note']}" if seg.get("note") else "")
            for seg in segments
        ]

    # 2) 从本地 classics.sqlite 抽取同期原典大事（严格控字）
    events = []
    used_chars = 0
    if os.path.exists(CLASSICS_DB):
        conn = sqlite3.connect(CLASSICS_DB)
        conn.row_factory = sqlite3.Row
        p_cols = {c[1] for c in conn.execute("PRAGMA table_info(passages)")}
        has_yr = "year_from" in p_cols and "year_to" in p_cols
        if has_yr and y_to >= -403 and y_from <= 959:
            rows = conn.execute(
                """
                SELECT vol_order, chapter, era, year_from, year_to, para_idx, body_orig
                FROM passages
                WHERE book = '资治通鉴' AND year_from IS NOT NULL AND year_from <= ? AND year_to >= ?
                ORDER BY year_from, vol_order, para_idx
                LIMIT 28
                """,
                (min(959, y_to), max(-403, y_from)),
            ).fetchall()
            for r in rows:
                snip = truncate_text((r["body_orig"] or "").strip(), 130)
                if used_chars + len(snip) > max_chars:
                    break
                used_chars += len(snip)
                events.append({
                    "book": "资治通鉴",
                    "year": r["year_from"],
                    "year_cn": format_year_cn(r["year_from"]),
                    "chapter": r["chapter"],
                    "vol_order": r["vol_order"],
                    "para_idx": r["para_idx"],
                    "preview": snip,
                })
        if y_from < -403 and used_chars < max_chars - 200:
            # 春秋/西周时期：按区间内在位君主名检索《史记》世家与本纪
            for st, ruler in ruler_keywords[:10]:
                if used_chars >= max_chars:
                    break
                fts_q = build_fts_query(ruler.translate(T2S), search_notes=False)
                if not fts_q:
                    continue
                rows = conn.execute(
                    """
                    SELECT p.vol_order, p.chapter, p.para_idx, p.body_orig
                    FROM passages_fts
                    JOIN passages p ON p.id = passages_fts.rowid
                    WHERE p.book = '史记' AND passages_fts MATCH ?
                    ORDER BY CASE WHEN p.chapter LIKE '%世家%' OR p.chapter LIKE '%本纪%' THEN 0 ELSE 1 END, bm25(passages_fts)
                    LIMIT 2
                    """,
                    (fts_q,),
                ).fetchall()
                for r in rows:
                    snip = truncate_text((r["body_orig"] or "").strip(), 140)
                    if used_chars + len(snip) > max_chars:
                        break
                    used_chars += len(snip)
                    events.append({
                        "book": "史记",
                        "state": st,
                        "ruler": ruler,
                        "chapter": r["chapter"],
                        "vol_order": r["vol_order"],
                        "para_idx": r["para_idx"],
                        "preview": snip,
                    })
        conn.close()

    return {
        "span": [y_from, y_to],
        "span_cn": f"{format_year_cn(y_from)} – {format_year_cn(y_to)}",
        "states_count": len(rulers_summary),
        "rulers_by_state": rulers_summary,
        "events_count": len(events),
        "events": events,
    }


MCP_TOOLS = [
    {
        "name": "search_classics",
        "description": (
            "Search local full-text SQLite FTS5 index of《资治通鉴》(294 vols, with Hu Sanxing commentary 胡三省注) "
            "and《史记》(130 chapters, with Three Commentaries 三家注). Simplified Chinese queries automatically match "
            "both Simplified and Traditional volumes. Output is strictly character-capped to keep token usage low."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Chinese keywords separated by spaces (e.g. '陈仓 好畤', '邓艾 阴平', '哥舒翰 潼关').",
                },
                "book": {
                    "type": "string",
                    "enum": ["all", "资治通鉴", "史记"],
                    "description": "Restrict search to a specific book (default: 'all').",
                },
                "year": {
                    "type": "integer",
                    "description": "Optional exact historical year filter for《资治通鉴》(-403 to 959, negative for BCE, e.g. -206, 228, 757).",
                },
                "year_to": {
                    "type": "integer",
                    "description": "Optional end year for a year range filter [year..year_to] in《资治通鉴》.",
                },
                "search_notes": {
                    "type": "boolean",
                    "description": "Also match inside 胡三省注 / 三家注 commentary (default: false, body + chapter only).",
                },
                "include_notes": {
                    "type": "boolean",
                    "description": "Include associated 胡三省注 / 三家注 snippets in returned hits (default: true).",
                },
                "limit": {
                    "type": "integer",
                    "description": "Max hits to return (default: 5, max: 10).",
                },
                "max_chars": {
                    "type": "integer",
                    "description": "Hard total character cap across all returned snippets (default: 1600, max: 3200).",
                },
            },
            "required": ["query"],
        },
    },
    {
        "name": "read_classic_passage",
        "description": "Read adjacent paragraphs around a hit returned by search_classics in《资治通鉴》or《史记》.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "book": {"type": "string", "enum": ["资治通鉴", "史记"]},
                "vol_order": {"type": "integer", "description": "vol_order from search_classics result."},
                "para_start": {"type": "integer", "description": "Starting 1-based para_idx."},
                "count": {"type": "integer", "description": "Number of paragraphs to read (default: 3, max: 8)."},
                "include_notes": {"type": "boolean", "description": "Include commentary (default: true)."},
                "max_chars": {"type": "integer", "description": "Hard total character cap (default: 2000, max: 3200)."},
            },
            "required": ["book", "vol_order", "para_start"],
        },
    },
    {
        "name": "lookup_chgis_place",
        "description": (
            "Query Harvard/Fudan CHGIS V6 local SQLite database (15,738 historical Chinese counties & prefectures, "
            "221 BCE – 1911 CE) for exact WGS-84 coordinates, active year spans, and modern town/village locations."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "place": {"type": "string", "description": "Ancient or modern place name (e.g. '好畤', '故道', '槐里', '阴平', '绵竹')."},
                "year": {"type": "integer", "description": "Optional target year (negative for BCE, e.g. -206, 263, 755)."},
                "limit": {"type": "integer", "description": "Max rows (default: 8, max: 20)."},
            },
            "required": ["place"],
        },
    },
    {
        "name": "lookup_tan_atlas",
        "description": (
            "Search the local 499-plate Tan Qixiang《中国历史地图集》(Volumes 1–8, Pre-Zhou / Spring & Autumn / "
            "Warring States through Qing) by keyword, historical year, and/or WGS-84 coordinates. Returns exact "
            "volume/page citations and local high-res JPG file paths."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Optional keywords such as era, state, or region (e.g. '春秋 晋', '楚', '关中', '唐 关内道', '南宋 四川')."},
                "year": {"type": "integer", "description": "Optional historical year (negative for BCE, e.g. -632, -260, -206, 755, 1259)."},
                "lon": {"type": "number", "description": "Optional WGS-84 longitude to rank nearest regional plates."},
                "lat": {"type": "number", "description": "Optional WGS-84 latitude to rank nearest regional plates."},
                "limit": {"type": "integer", "description": "Max plates to return (default: 8, max: 20)."},
            },
        },
    },
    {
        "name": "resolve_places",
        "description": (
            "Batch-resolve historical Chinese place names using the exact same priority as the 3D sandbox "
            "(0. when year <= -404: Tan-Atlas & CHGIS verified Pre-Qin Shang/Zhou/Spring&Autumn 437+ places -> "
            "1. calibrated strategic passes/fortresses exact name -> 2. active CHGIS V6 counties/prefectures -> "
            "3. Jiangshan settlements & Pre-Qin fallback -> 4. other landmark sites & pass aliases -> 5. CHGIS cross-era "
            "fallback with out_of_era warning). Unmatched names explicitly return status='MISS'."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "names": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "List of ancient or modern place names to resolve (max 40, e.g. ['钓鱼城','合州','潼关','陈仓','好畤']).",
                },
                "year": {
                    "type": "integer",
                    "description": "Optional historical year (negative for BCE, e.g. -206, 228, 757, 1259) to prefer active-era jurisdictions.",
                },
            },
            "required": ["names"],
        },
    },
    {
        "name": "get_chapter_outline",
        "description": (
            "Locate any chapter of《史记》(all 130 chapters by standard title, alias, or volume number such as '陈杞世家', "
            "'晋世家', '孙子吴起列传', '卷三十六') or《资治通鉴》(294 vols, e.g. '通鉴卷二', '卷七十一') and return its "
            "vol_order, total paragraphs, year span, and compact per-paragraph previews for low-token chapter navigation."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "chapter": {
                    "type": "string",
                    "description": "Chapter title, short name, or volume number (e.g. '陈杞世家', '晋世家', '商君列传', '通鉴卷二').",
                },
                "book": {
                    "type": "string",
                    "enum": ["auto", "史记", "资治通鉴"],
                    "description": "Target book (default 'auto', automatically inferred from chapter name).",
                },
                "para_offset": {
                    "type": "integer",
                    "description": "Optional starting 1-based para_idx for paginating long chapters (default 1).",
                },
                "max_chars": {
                    "type": "integer",
                    "description": "Hard character cap for previews (default 2800, max 4200).",
                },
            },
            "required": ["chapter"],
        },
    },
    {
        "name": "lookup_chronology",
        "description": (
            "Convert Chinese historical regnal/era years (841 BCE Gonghe Regency through 1911 CE, covering Zhou kings, "
            "Spring & Autumn / Warring States lords such as '魏惠王十八年', '陈宣公二十一年', '晋文公五年', and imperial era "
            "names such as '天宝十四载', '建安五年') to exact BCE/CE years + Gan-Zhi, list contemporaneous rulers across states, "
            "and attach《资治通鉴》entries for that year when within -403..959."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Regnal/era year string or ruler name (e.g. '魏惠王十八年', '陈宣公二十一年', '晋文公', '天宝十四载').",
                },
                "year": {
                    "type": "integer",
                    "description": "Optional exact BCE/CE year (negative for BCE, e.g. -353, -598, 755) to list contemporaneous rulers.",
                },
                "state": {
                    "type": "string",
                    "description": "Optional state/dynasty filter for disambiguation (e.g. '齐', '晋', '魏', '陈', '唐').",
                },
            },
        },
    },
    {
        "name": "sync_parallel_timeline",
        "description": (
            "Cross-cut parallel historical timeline across multiple states for a year window (max 40 years, 841 BCE – 1911 CE). "
            "Returns simultaneous rulers & reign transitions per state alongside strictly capped primary-source entries from "
            "《资治通鉴》(-403..959) or《史记》hereditary houses (<-403). Ideal for aligning parallel narratives when reading "
            "《史记》世家."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "year_from": {
                    "type": "integer",
                    "description": "Start year (negative for BCE, e.g. -636, -506, -354, 208).",
                },
                "year_to": {
                    "type": "integer",
                    "description": "Optional end year (default year_from + 10, max span 40 years).",
                },
                "states": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Optional state filter (e.g. ['周','晋','齐','楚','秦','陈']).",
                },
                "max_chars": {
                    "type": "integer",
                    "description": "Hard character cap for event snippets (default 2400, max 3800).",
                },
            },
            "required": ["year_from"],
        },
    },
]


def handle_request(msg):
    if not isinstance(msg, dict):
        return None
    req_id = msg.get("id")
    method = msg.get("method")
    params = msg.get("params") or {}
    if req_id is None:
        return None

    try:
        if method == "initialize":
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "protocolVersion": params.get("protocolVersion") or "2024-11-05",
                    "capabilities": {"tools": {}},
                    "serverInfo": {"name": "history-kb-mcp", "version": "1.0.0"},
                },
            }
        if method == "ping":
            return {"jsonrpc": "2.0", "id": req_id, "result": {}}
        if method == "tools/list":
            return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": MCP_TOOLS}}
        if method == "tools/call":
            name = params.get("name")
            args = params.get("arguments") or {}
            try:
                if name == "search_classics":
                    data = tool_search_classics(args)
                elif name == "read_classic_passage":
                    data = tool_read_classic_passage(args)
                elif name == "lookup_chgis_place":
                    data = tool_lookup_chgis_place(args)
                elif name == "lookup_tan_atlas":
                    data = tool_lookup_tan_atlas(args)
                elif name == "resolve_places":
                    data = tool_resolve_places(args)
                elif name == "get_chapter_outline":
                    data = tool_get_chapter_outline(args)
                elif name == "lookup_chronology":
                    data = tool_lookup_chronology(args)
                elif name == "sync_parallel_timeline":
                    data = tool_sync_parallel_timeline(args)
                else:
                    raise ValueError(f"Unknown tool: {name}")
                return {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "content": [{"type": "text", "text": json.dumps(data, ensure_ascii=False, indent=2)}]
                    },
                }
            except Exception as tool_err:
                return {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "isError": True,
                        "content": [{"type": "text", "text": str(tool_err)}],
                    },
                }
        return {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32601, "message": f"Method not found: {method}"}}
    except Exception as exc:
        return {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32603, "message": str(exc)}}


def main():
    sys.stdin.reconfigure(encoding="utf-8", errors="replace")
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    for line in sys.stdin:
        s = line.strip()
        if not s:
            continue
        try:
            msg = json.loads(s)
            resp = handle_request(msg)
            if resp is not None:
                sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
                sys.stdout.flush()
        except Exception:
            sys.stdout.write(
                json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}) + "\n"
            )
            sys.stdout.flush()


if __name__ == "__main__":
    main()
