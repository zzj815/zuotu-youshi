#!/usr/bin/env python3
"""
将本地 classics/ 下的《资治通鉴·胡三省注 上/下》与《史记三家注》EPUB
解析并构建为低 token 检索的本地 SQLite FTS5 数据库：data/classics/classics.sqlite

特点：
1. 零外部依赖：复用 jiangshan-map-main/js/zh_hant.js 内置 OpenCC 繁简字表，实现全本繁简统一检索。
2. 正文与古注严格分离：
   - 《资治通鉴》：自动剥离正文与 〔胡三省音注〕、清理电子版 【章：校勘记】；
   - 《史记》：按 content.opf spine 顺序解析，精准拆分正文与行内 <span class="note"> 三家注（集解/索隐/正义）。
3. 毫秒级中文任意词长 FTS5 索引：采用 CJK 字符分词 + 短语匹配，支持 2 字古地名（陈仓/好畤/潼关）与多词联合精确检索。
"""
import html as html_mod
import os
import re
import sqlite3
import urllib.parse
import xml.etree.ElementTree as ET
import zipfile
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CLASSICS_DIR = os.path.join(ROOT, "classics")
ZH_HANT_JS = os.path.join(ROOT, "jiangshan-map-main", "js", "zh_hant.js")
OUT_DB = os.path.join(ROOT, "data", "classics", "classics.sqlite")


def load_t2s_table():
    """从 jiangshan-map-main/js/zh_hant.js 提取 OpenCC S_CHARS / T_CHARS 构造繁->简映射表"""
    with open(ZH_HANT_JS, "r", encoding="utf-8") as f:
        code = f.read()
    m_s = re.search(r'const S_CHARS\s*=\s*"([^"]+)"', code)
    m_t = re.search(r'const T_CHARS\s*=\s*"([^"]+)"', code)
    t2s = {}
    if m_s and m_t:
        s_str, t_str = m_s.group(1), m_t.group(1)
        for sc, tc in zip(s_str, t_str):
            if tc != sc and tc not in t2s:
                t2s[tc] = sc
    # 补充古籍常见异体/繁体字映射
    extras = {
        "裏": "里", "裡": "里", "臺": "台", "檯": "台", "後": "后", "復": "复",
        "複": "复", "於": "于", "雲": "云", "發": "发", "髮": "发", "歷": "历",
        "曆": "历", "關": "关", "漢": "汉", "陳": "陈", "倉": "仓", "廢": "废",
        "陽": "阳", "陰": "阴", "陝": "陕", "隴": "陇", "劍": "剑", "閣": "阁",
        "綿": "绵", "鄧": "邓", "鍾": "钟", "會": "会", "將": "将", "軍": "军",
        "戰": "战", "國": "国", "萬": "万", "東": "东", "與": "与", "為": "为",
        "諸": "诸", "侯": "侯", "稱": "称", "號": "号", "紀": "纪", "傳": "传",
        "註": "注", "釋": "释", "縣": "县", "鎮": "镇", "邊": "边", "遼": "辽",
        "齊": "齐", "趙": "赵", "韓": "韩", "魏": "魏", "鄭": "郑", "衛": "卫",
        "魯": "鲁", "晉": "晋", "隨": "随", "隋": "隋", "廣": "广", "寧": "宁",
        "慶": "庆", "鳳": "凤", "翔": "翔", "寶": "宝", "雞": "鸡", "華": "华",
        "滎": "荥", "澠": "渑", "潼": "潼", "閿": "阌", "鄉": "乡", "靈": "灵",
        "壽": "寿", "廬": "庐", "揚": "扬", "蘇": "苏", "杭": "杭", "紹": "绍",
        "興": "兴", "臨": "临", "安": "安", "開": "开", "封": "封", "鄴": "邺",
        "許": "许", "襄": "襄", "荊": "荆", "峽": "峡", "夔": "夔", "蜀": "蜀",
        "涼": "凉", "燉": "敦", "煌": "煌", "龜": "龟", "茲": "兹", "樓": "楼",
        "蘭": "兰", "澤": "泽", "澗": "涧", "崤": "崤", "殽": "殽", "鄠": "鄠",
        "郿": "郿", "栒": "栒", "櫟": "栎", "隃": "隃", "畤": "畤", "鄜": "鄜",
        "邠": "邠", "涇": "泾", "渭": "渭", "洛": "洛", "汾": "汾", "漳": "漳",
        "滹": "滹", "沱": "沱", "淮": "淮", "泗": "泗", "汴": "汴", "濟": "济",
        "灘": "滩", "渡": "渡", "津": "津", "峽": "峡", "嶺": "岭", "嶠": "峤",
        "驛": "驿", "騎": "骑", "糧": "粮", "芻": "刍", "輜": "辎", "營": "营",
        "壘": "垒", "柵": "栅", "塹": "堑", "圍": "围", "襲": "袭", "據": "据",
        "擊": "击", "敗": "败", "降": "降", "斬": "斩", "虜": "虏", "遷": "迁",
        "徙": "徙", "置": "置", "罷": "罢", "省": "省", "併": "并", "屬": "属",
    }
    t2s.update(extras)
    return str.maketrans(t2s)


T2S_TRANS = load_t2s_table()


def to_simp(text):
    return text.translate(T2S_TRANS)


def cjk_space_tokenize(text):
    """将每个汉字以空格隔开，使 SQLite FTS5 unicode61 原生支持任意 1/2/3/N 字精确短语匹配"""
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


def get_epub_spine_htmls(z):
    """按 EPUB content.opf spine 真实阅读顺序返回内部 HTML 路径列表"""
    opfs = [n for n in z.namelist() if n.lower().endswith(".opf")]
    if not opfs:
        return sorted([n for n in z.namelist() if n.lower().endswith((".xhtml", ".html", ".htm"))])
    opf_path = opfs[0]
    opf_dir = os.path.dirname(opf_path)
    root = ET.fromstring(z.read(opf_path))
    manifest = {}
    name_set = set(z.namelist())
    for item in root.iter():
        if item.tag.endswith("item"):
            iid = item.attrib.get("id")
            href = item.attrib.get("href")
            if iid and href:
                for cand_href in (href, urllib.parse.unquote(href)):
                    full = os.path.normpath(os.path.join(opf_dir, cand_href)).replace("\\", "/")
                    if full in name_set:
                        manifest[iid] = full
                        break
    ordered = []
    for ref in root.iter():
        if ref.tag.endswith("itemref"):
            idref = ref.attrib.get("idref")
            if idref in manifest:
                p = manifest[idref]
                if p.lower().endswith((".xhtml", ".html", ".htm")):
                    ordered.append(p)
    return ordered


class ShijiParagraphParser(HTMLParser):
    """精准解析《史记三家注》(28MB 精排版)：将段落内的正文与 <span class='note'> 三家注彻底拆开"""

    def __init__(self):
        super().__init__()
        self.title = ""
        self.in_h = False
        self.in_p = False
        self.note_depth = 0
        self.in_ord = False
        self.cur_body = []
        self.cur_notes = []
        self.cur_note_buf = []
        self.paragraphs = []

    def handle_starttag(self, tag, attrs):
        t = tag.lower()
        ad = dict(attrs)
        cls = ad.get("class", "")
        if t in ("h1", "h2", "h3"):
            self.in_h = True
        elif t == "p":
            self.in_p = True
            self.cur_body = []
            self.cur_notes = []
        elif self.in_p and t == "span":
            if "note" in cls.split():
                self.note_depth += 1
                if self.note_depth == 1:
                    self.cur_note_buf = []
            elif self.note_depth > 0:
                if "ord" in cls.split():
                    self.in_ord = True
                    self.cur_note_buf.append("【")
                else:
                    self.note_depth += 1

    def handle_endtag(self, tag):
        t = tag.lower()
        if t in ("h1", "h2", "h3"):
            self.in_h = False
        elif t == "span" and self.in_p:
            if self.in_ord:
                self.in_ord = False
                self.cur_note_buf.append("】")
            elif self.note_depth > 0:
                self.note_depth -= 1
                if self.note_depth == 0:
                    note_txt = re.sub(r"\s+", " ", "".join(self.cur_note_buf)).strip()
                    if note_txt:
                        self.cur_notes.append(note_txt)
                    self.cur_note_buf = []
        elif t == "p" and self.in_p:
            self.in_p = False
            body_txt = re.sub(r"\s+", " ", "".join(self.cur_body)).strip()
            notes_txt = "；".join(self.cur_notes).strip()
            if body_txt or notes_txt:
                self.paragraphs.append((body_txt, notes_txt))

    def handle_data(self, data):
        if self.in_h and not self.title:
            s = data.strip()
            if s:
                self.title = s
        elif self.in_p:
            if self.note_depth > 0:
                self.cur_note_buf.append(data)
            else:
                self.cur_body.append(data)


def clean_tongjian_paragraph(raw_text):
    """分离《资治通鉴》正文、〔胡三省注〕、清理【章：校勘记】与行首残留序号"""
    txt = html_mod.unescape(raw_text)
    txt = re.sub(r"<[^>]+>", "", txt)
    txt = re.sub(r"\s+", " ", txt).strip()
    if not txt:
        return "", ""
    # 去掉电子版行首偶发数字（如 '5乙巳' -> '乙巳'）
    txt = re.sub(r"^\d+(?=[甲乙丙丁戊己庚辛壬癸])", "", txt)
    # 去掉章钰校勘记 【章：...】
    txt = re.sub(r"【章：[^】]*】", "", txt)
    # 提取全部 〔胡三省注〕
    notes = [m.strip() for m in re.findall(r"〔([^〕]+)〕", txt) if m.strip()]
    body = re.sub(r"〔[^〕]*〕", "", txt)
    body = re.sub(r"\s+", " ", body).strip()
    notes_str = "；".join(notes)
    return body, notes_str


def parse_tongjian(epub_paths):
    records = []
    vol_counter = 0
    for epub_path in epub_paths:
        with zipfile.ZipFile(epub_path) as z:
            for h in get_epub_spine_htmls(z):
                raw = z.read(h).decode("utf-8", "ignore")
                # 提取章节标题（卷次 + 朝代纪年）
                m_h = re.search(r"<h[1-3][^>]*>(.*?)</h[1-3]>", raw, re.S | re.I)
                chapter_title = re.sub(r"<[^>]+>", "", m_h.group(1)).strip() if m_h else ""
                chapter_title = html_mod.unescape(re.sub(r"\s+", " ", chapter_title))
                m_t = re.search(r"<title[^>]*>(.*?)</title>", raw, re.S | re.I)
                if not chapter_title and m_t:
                    chapter_title = html_mod.unescape(re.sub(r"\s+", " ", m_t.group(1)).strip())

                # 跳过封面/版权/目录等非正文页
                if not chapter_title or any(k in chapter_title for k in ("目录", "目錄", "封面", "版权", "版權", "前言", "出版说明")):
                    if "卷" not in chapter_title:
                        continue

                # 提取卷号（如 卷一、卷九、卷二百一十七）
                vol_match = re.search(r"(卷[一二三四五六七八九十百零〇\d]+)", chapter_title)
                vol_label = vol_match.group(1) if vol_match else chapter_title[:16]
                vol_counter += 1

                # 按 <p> 段落拆解，同时跟踪当前年份/帝号小标题（如 '周威烈王二十三年'、'汉高帝元年'）
                paras = re.findall(r"<p[^>]*>(.*?)</p>", raw, re.S | re.I)
                cur_era = ""
                para_idx = 0
                for p_raw in paras:
                    body, notes = clean_tongjian_paragraph(p_raw)
                    if not body and not notes:
                        continue
                    # 跳过重复标题段
                    if body == chapter_title:
                        continue
                    # 识别纪年抬头（通常较短且含公元前/公元/元年/年/纪等，或在段首）
                    m_yr = re.search(r"（(?:公元)?前?\d+年?）|\((?:公元)?前?\d+年?\)", body)
                    if len(body) <= 45 and (m_yr or re.search(r"(元年|[一二三四五六七八九十]+年)$", body)):
                        cur_era = body
                    para_idx += 1
                    records.append(
                        (
                            "资治通鉴",
                            vol_counter,
                            vol_label,
                            to_simp(chapter_title),
                            to_simp(cur_era),
                            para_idx,
                            body,
                            notes,
                            to_simp(body),
                            to_simp(notes),
                        )
                    )
    return records


def parse_shiji(epub_path):
    records = []
    chap_counter = 0
    with zipfile.ZipFile(epub_path) as z:
        for h in get_epub_spine_htmls(z):
            raw = z.read(h).decode("utf-8", "ignore")
            parser = ShijiParagraphParser()
            parser.feed(raw)
            title = re.sub(r"\s+", " ", parser.title).strip()
            if not title:
                m_t = re.search(r"<title[^>]*>(.*?)</title>", raw, re.S | re.I)
                if m_t:
                    title = html_mod.unescape(re.sub(r"\s+", " ", m_t.group(1)).strip())
            if not title or any(k in title for k in ("封面", "目录", "版权", "说明")):
                continue
            if not parser.paragraphs:
                continue
            chap_counter += 1
            vol_match = re.search(r"(卷[一二三四五六七八九十百零〇\d]+)", title)
            vol_label = vol_match.group(1) if vol_match else f"篇{chap_counter}"
            para_idx = 0
            for body, notes in parser.paragraphs:
                if not body and not notes:
                    continue
                if body == title:
                    continue
                para_idx += 1
                records.append(
                    (
                        "史记",
                        chap_counter,
                        vol_label,
                        to_simp(title),
                        "",
                        para_idx,
                        body,
                        notes,
                        to_simp(body),
                        to_simp(notes),
                    )
                )
    return records


def main():
    tj_files = sorted(
        [
            os.path.join(CLASSICS_DIR, f)
            for f in os.listdir(CLASSICS_DIR)
            if "资治通鉴" in f and f.lower().endswith(".epub")
        ]
    )
    # 优先选 28MB 精排内联三家注版《史记》
    sj_candidates = [
        os.path.join(CLASSICS_DIR, f)
        for f in os.listdir(CLASSICS_DIR)
        if "史记" in f and f.lower().endswith(".epub")
    ]
    sj_file = max(sj_candidates, key=lambda p: os.path.getsize(p))

    print("Parsing 资治通鉴:", [os.path.basename(p) for p in tj_files])
    tj_rows = parse_tongjian(tj_files)
    print(f"  -> {len(tj_rows)} paragraphs")

    print("Parsing 史记:", os.path.basename(sj_file))
    sj_rows = parse_shiji(sj_file)
    print(f"  -> {len(sj_rows)} paragraphs")

    all_rows = tj_rows + sj_rows
    os.makedirs(os.path.dirname(OUT_DB), exist_ok=True)
    if os.path.exists(OUT_DB):
        os.remove(OUT_DB)

    conn = sqlite3.connect(OUT_DB)
    cur = conn.cursor()
    cur.execute("PRAGMA journal_mode=OFF")
    cur.execute("PRAGMA synchronous=OFF")
    cur.execute(
        """
        CREATE TABLE passages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            book TEXT NOT NULL,
            vol_order INTEGER NOT NULL,
            vol_label TEXT NOT NULL,
            chapter TEXT NOT NULL,
            era TEXT,
            para_idx INTEGER NOT NULL,
            body_orig TEXT NOT NULL,
            notes_orig TEXT NOT NULL,
            body_simp TEXT NOT NULL,
            notes_simp TEXT NOT NULL
        )
        """
    )
    cur.execute(
        """
        CREATE VIRTUAL TABLE passages_fts USING fts5(
            chapter_tok,
            body_tok,
            notes_tok,
            content='',
            tokenize='unicode61'
        )
        """
    )

    cur.executemany(
        """
        INSERT INTO passages
        (book, vol_order, vol_label, chapter, era, para_idx, body_orig, notes_orig, body_simp, notes_simp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        all_rows,
    )

    # 填充 CJK 分词 FTS5 索引（rowid 与 passages.id 一一对应）
    fts_batch = []
    for row_id, r in enumerate(all_rows, start=1):
        fts_batch.append((row_id, cjk_space_tokenize(r[3]), cjk_space_tokenize(r[8]), cjk_space_tokenize(r[9])))
        if len(fts_batch) >= 2000:
            cur.executemany("INSERT INTO passages_fts(rowid, chapter_tok, body_tok, notes_tok) VALUES (?, ?, ?, ?)", fts_batch)
            fts_batch = []
    if fts_batch:
        cur.executemany("INSERT INTO passages_fts(rowid, chapter_tok, body_tok, notes_tok) VALUES (?, ?, ?, ?)", fts_batch)

    cur.execute("CREATE INDEX idx_book_vol_para ON passages(book, vol_order, para_idx)")
    cur.execute("CREATE INDEX idx_book_vol_label ON passages(book, vol_label)")
    conn.commit()
    conn.close()

    size_mb = os.path.getsize(OUT_DB) / (1024 * 1024)
    print(f"Built {OUT_DB} ({size_mb:.2f} MB), total {len(all_rows)} paragraphs indexed.")


if __name__ == "__main__":
    main()
