#!/usr/bin/env python3
"""
Zero-Dependency Stdio MCP Server: `history-kb`
提供低 Token 原典检索（《资治通鉴·胡三省注》《史记三家注》）与 CHGIS V6 县级古地名查询：
  1. `search_classics`      — 按关键词检索本地 SQLite FTS5（本地 0 token，返回严格限字）
  2. `read_classic_passage` — 读取命中段落前后上下文
  3. `lookup_chgis_place`   — 查询 CHGIS V6 15,738 条秦至清府州郡县精确坐标与置废年份
"""
import json
import os
import re
import sqlite3
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CLASSICS_DB = os.path.join(ROOT, "data", "classics", "classics.sqlite")
CHGIS_DB = os.path.join(ROOT, "data", "chgis", "chgis.sqlite")
TAN_ATLAS_INDEX = os.path.join(ROOT, "data", "tan-atlas", "tan_atlas_index.json")
ZH_HANT_JS = os.path.join(ROOT, "jiangshan-map-main", "js", "zh_hant.js")
_TAN_CACHE = None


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

    fts_expr = build_fts_query(query, search_notes=search_notes)
    if not fts_expr:
        raise ValueError(f"Empty search terms for query: {query}")

    conn = sqlite3.connect(CLASSICS_DB)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()

    sql = """
        SELECT p.id, p.book, p.vol_order, p.vol_label, p.chapter, p.era, p.para_idx,
               p.body_orig, p.notes_orig, bm25(passages_fts, 1.0, 2.0, 0.5) AS score
        FROM passages_fts
        JOIN passages p ON p.id = passages_fts.rowid
        WHERE passages_fts MATCH ?
    """
    params = [fts_expr]
    if book in ("资治通鉴", "史记"):
        sql += " AND p.book = ?"
        params.append(book)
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
        if include_notes and notes:
            item["notes"] = notes
        results.append(item)

    return {
        "query": query,
        "book_filter": book,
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
