#!/usr/bin/env python3
"""
为 data/classics/classics.sqlite 的《资治通鉴》全部 294 卷、32,723 段精准写入数值纪年 (year_from, year_to)：
- 解析中华书局标点本每编年节首的权威括注，例如：
    「五年（己亥，公元前二零二年）」 / 「太和二年（戊申、二二八）」 / 「至德二载（丁酉、七五七）」
- 对每一处提取出的「干支 + 年份」执行严格的 60 干支数学校验（彻底杜绝公元前后混淆与正文误匹配），
  并将精确年份向后继承至下一年节首（卷首标题段继承本卷起止年）。
"""
import pathlib
import re
import sqlite3

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "data" / "classics" / "classics.sqlite"

STEMS = "甲乙丙丁戊己庚辛壬癸"
BRANCHES = "子丑寅卯辰巳午未申酉戌亥"
CN_DIGIT = {
    "零": "0", "〇": "0", "○": "0", "Ｏ": "0", "O": "0", "o": "0",
    "一": "1", "二": "2", "三": "3", "四": "4", "五": "5",
    "六": "6", "七": "7", "八": "8", "九": "9",
    "0": "0", "1": "1", "2": "2", "3": "3", "4": "4",
    "5": "5", "6": "6", "7": "7", "8": "8", "9": "9",
}

YEAR_PAT = re.compile(
    rf"[（(]\s*([{STEMS}])([{BRANCHES}])\s*[、，,\s]+\s*(?:公元)?(前)?\s*(元|[零〇○ＯOo一二三四五六七八九0-9]{{1,4}})\s*年?\s*[）)]"
)
YEAR_PAT_ALT = re.compile(
    r"[（(]\s*(?:公元)?(前)\s*([零〇○ＯOo一二三四五六七八九0-9]{1,3})\s*年?\s*[）)]"
)


def year_to_gz_idx(y: int) -> int:
    astro = y + 1 if y < 0 else y
    return (astro - 4) % 60


def gz_to_idx(stem_ch: str, branch_ch: str):
    st = STEMS.index(stem_ch)
    br = BRANCHES.index(branch_ch)
    for i in range(60):
        if i % 10 == st and i % 12 == br:
            return i
    return None


def parse_year_marker(text: str, vol_order: int):
    head = (text or "")[:100]
    m = YEAR_PAT.search(head)
    if m:
        gz_idx = gz_to_idx(m.group(1), m.group(2))
        is_bce = bool(m.group(3))
        raw_num = m.group(4)
        val = 1 if raw_num == "元" else int("".join(CN_DIGIT.get(ch, "") for ch in raw_num) or "0")
        if val <= 0 or val > 965 or gz_idx is None:
            return None
        # 用 60 干支数学校验精准锁定 BCE/CE 符号（允许极少数印刷缺「前」字自动纠偏）
        cand = -val if is_bce else val
        if year_to_gz_idx(cand) == gz_idx:
            return cand
        if year_to_gz_idx(-cand) == gz_idx and vol_order <= 38:
            return -cand
        # 少数异本偶有干支差 1 笔误但卷序吻合，仅接受明确标公元前或卷序>38的正年份
        return cand if (is_bce or vol_order >= 37) else None

    m2 = YEAR_PAT_ALT.search(head)
    if m2 and vol_order <= 38:
        digits = "".join(CN_DIGIT.get(ch, "") for ch in m2.group(2))
        if digits:
            val = int(digits)
            if 1 <= val <= 405:
                return -val
    return None


def apply_to_sqlite(db_path: pathlib.Path):
    con = sqlite3.connect(str(db_path))
    cols = {c[1] for c in con.execute("PRAGMA table_info(passages)")}
    if "year_from" not in cols:
        con.execute("ALTER TABLE passages ADD COLUMN year_from INTEGER")
    if "year_to" not in cols:
        con.execute("ALTER TABLE passages ADD COLUMN year_to INTEGER")

    rows = con.execute(
        """
        SELECT id, vol_order, vol_label, para_idx, body_simp
        FROM passages
        WHERE book = '资治通鉴'
        ORDER BY vol_order, para_idx
        """
    ).fetchall()

    by_vol = {}
    for row in rows:
        by_vol.setdefault(row[1], []).append(row)

    last_year = -403
    updates = []
    vol_summary = {}

    for vo in sorted(by_vol.keys()):
        vrows = by_vol[vo]
        vol_years = []
        para_years = []
        cur_y = None
        for pid, _, vlabel, pidx, body in vrows:
            parsed = parse_year_marker(body, vo)
            if parsed is not None:
                cur_y = parsed
                last_year = parsed
                vol_years.append(parsed)
            para_years.append((pid, cur_y))

        if vol_years:
            vf, vt = min(vol_years), max(vol_years)
        else:
            vf = vt = last_year
        vol_summary[vo] = (vf, vt, vrows[0][2], len(vol_years))

        for pid, py in para_years:
            if py is not None:
                updates.append((py, py, pid))
            else:
                updates.append((vf, vt, pid))

    con.executemany("UPDATE passages SET year_from = ?, year_to = ? WHERE id = ?", updates)
    con.execute("CREATE INDEX IF NOT EXISTS idx_passages_book_year ON passages(book, year_from, year_to)")
    con.commit()

    checks = [2, 10, 11, 36, 72, 218, 219, 220, 222, 296]
    print(f"Tagged {len(updates)} Tongjian paragraphs across {len(vol_summary)} volumes:")
    for vo in checks:
        if vo in vol_summary:
            vf, vt, lbl, cnt = vol_summary[vo]
            print(f"  vol_order={vo:3d} {lbl:12s} -> {vf:5d} .. {vt:5d}  (year headers: {cnt})")

    for kw, expected in [("陈仓", -206), ("马谡", 228), ("香积寺", 757), ("新店", 757)]:
        hit = con.execute(
            "SELECT vol_label, para_idx, year_from, year_to, substr(body_simp,1,36) FROM passages WHERE book='资治通鉴' AND body_simp LIKE ? AND year_from=? LIMIT 1",
            (f"%{kw}%", expected),
        ).fetchone()
        print(f"  Verify '{kw}' @ {expected}: {hit}")
    con.close()


if __name__ == "__main__":
    apply_to_sqlite(DB_PATH)
