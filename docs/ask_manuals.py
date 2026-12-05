#!/usr/bin/env python3
"""ask_manuals.py - answers questions from the manuals in the folder it sits in, and from nothing else.

Drop this one file into a folder of manuals. It reads that folder and every folder under it
(.docx, .md, .html, .txt; .pdf too if the pypdf package is installed), cuts each document into
passages that keep their heading path, and indexes them with SQLite's full-text search (FTS5,
in Python's standard library). A question is answered by QUOTING the passages that match it:

  * QUOTED     - the best-matching passages, word for word, each under its heading path;
  * PROCEDURE  - a "how do I..." question whose best passage holds a list of steps: that
                 passage, word for word, so no step is reworded or dropped;
  * NOT COVERED - when the question's distinctive words are not in the manuals, it says so
                 and offers the nearest sections instead of answering.

Nothing is generated, so nothing can come from anywhere but the manuals. A language model is a
later phase (see MANUAL_ASSISTANT_PLAN.md beside the program that first hosted this file); it
will sit behind the same answer() call and be checked against the passages before it is shown.

    python ask_manuals.py                 # index if needed, serve the page on 127.0.0.1, open it
    python ask_manuals.py --index         # (re)build the index; list what was read and skipped
    python ask_manuals.py --ask "..."     # one answer in the terminal
    python ask_manuals.py --eval FILE     # score a question set (see run_eval)

Settings come from ask_manuals.json beside this file (every key optional):

    {"title": "...", "include": ["*.docx"], "exclude": ["drafts/**"],
     "titles": {"<doc id>": "Short name"}, "skip_headings": ["Contents"],
     "gate": 0.65, "port": 8765, "open_url": "/ask/doc/{doc}"}

A host application can mount it instead of running its own server:
    lib = Library(folder);  code, headers, body = lib.http(method, path, body_bytes)
and put  <div data-ask-manuals="storage-key"></div><script src="/ask/widget.js"></script>
in its page. Python 3.8+, standard library only. The code names no application on purpose:
the app's name comes from the settings or from the documents themselves.
"""
import argparse
import fnmatch
import hashlib
import html
import json
import math
import os
import re
import sqlite3
import sys
import threading
import time
import urllib.parse
import webbrowser
import xml.etree.ElementTree as ET
import zipfile
from html.parser import HTMLParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

try:                                    # optional: PDFs are read only when it is installed
    import pypdf                        # noqa: F401
    HAVE_PYPDF = True
except Exception:                       # noqa: BLE001
    HAVE_PYPDF = False

VERSION = "1.0"
INDEX_VERSION = "2"                      # bump when the passage rules change: the index is rebuilt
HERE = os.path.dirname(os.path.abspath(__file__))
SELF = os.path.abspath(__file__)
CONFIG_NAME = "ask_manuals.json"
CACHE_NAME = ".ask_manuals"

# Formats, most structured first: when two files share a name (manual.docx + manual.pdf) the
# first one here is read and the PDF, if there is one, is the copy a link opens.
PREFERENCE = [".docx", ".md", ".markdown", ".html", ".htm", ".txt", ".pdf"]
SKIP_DIRS = {"node_modules", "__pycache__", ".git", ".svn", ".hg"}
MAX_FILE_BYTES = 50 * 1024 * 1024
MAX_QUESTION = 2000
MAX_BODY = 64 * 1024

# Passage sizes, in words. A block (a paragraph, a whole list, a whole table) is never split
# unless it is bigger than these on its own.
PASSAGE_MAX = 400
BLOCK_SPLIT = 600                        # a paragraph or table over this is split
LIST_SPLIT = 1000                        # a list is kept whole up to this, so a procedure stays together

# Ranking (see Library.search)
PATH_WEIGHT = 2.0                        # BM25 weight of the section headings against the text (1.0)
FUSE_HEADINGS = True                     # fuse a headings-only ranking of sections into the passages'
RRF_K = 60                               # the usual reciprocal-rank-fusion constant
CANDIDATES = 300                         # passages ranked before the one-per-section cut

DEFAULTS = {
    "title": "",
    "include": ["*"],
    "exclude": [],
    "titles": {},
    "skip_headings": ["Contents", "Table of contents"],
    "gate": 0.65,                        # share of the question's weighted words a passage must hold;
                                         # calibrated on the first host's question set - re-check with --eval
    "port": 8765,
    "open_url": "/ask/doc/{doc}",
    "recheck_s": 2.0,                    # how often a question may look for changed files
}

STOP = set("""
a an the and or but if then else of to in on at by for with from into onto about as is are was
were be been being am do does did doing done have has had having i me my we our us you your he
she it its they them their this that these those there here what which who whom whose when
where why how can could should would will shall may might must not nor so than too very just
also any all each every some such only own same other more most few both again further once
off whether please tell explain show describe give get got want need like mean means meant
anything something someone way ways thing things one ones lot much many really actually
happen happens happened happening during
""".split())

HOW = re.compile(r"^\s*(how\b|steps?\b|procedure\b|walk me through|what (are|is) the (steps|procedure|process)"
                 r"|what (do|should) (i|we) do)|\bhow (do|can|should|would|to) (i|we|you)?\b", re.I)
FOLLOWUP = re.compile(r"^\s*(and|what about|how about|also|then)\b|\b(it|that|this|they|them|those|these|there)\b", re.I)

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


# ---------------------------------------------------------------------------------------------
# Readers. Each returns (title or None, events): ("h", level, text) for a heading and
# ("b", block) for a block {"kind": "p" | "list" | "table" | "code", "text": ..., "parts": [...]}.
# "parts" are the units a block may be split at if it is too big: list items, table rows,
# sentences.
# ---------------------------------------------------------------------------------------------

def _clean(s):
    return re.sub(r"[ \t\u00a0]+", " ", s).strip()


def _para_text(p):
    out = []
    for e in p.iter():
        t = e.tag
        if t == W + "t":
            out.append(e.text or "")
        elif t in (W + "tab", W + "ptab"):
            out.append(" ")
        elif t in (W + "br", W + "cr"):
            out.append("\n")
        elif t == W + "noBreakHyphen":
            out.append("-")
    return "\n".join(_clean(x) for x in "".join(out).split("\n")).strip()


def _table_block(rows):
    rows = [[_clean(c) for c in r] for r in rows if any(_clean(c) for c in r)]
    if not rows:
        return None
    head = rows[0]
    if len(rows) >= 2 and len(head) >= 2 and all(head):
        # "Header: value; Header: value" per row, so a row still reads right when quoted alone
        lines = ["; ".join("%s: %s" % (h, v) for h, v in zip(head, r) if v) for r in rows[1:]]
    else:
        lines = [" | ".join(c for c in r if c) for r in rows]
    lines = [x for x in lines if x]
    return {"kind": "table", "text": "\n".join(lines), "parts": lines} if lines else None


def read_docx(path):
    z = zipfile.ZipFile(path)
    names = set(z.namelist())
    heading_of, title_styles = {}, set()
    if "word/styles.xml" in names:            # a heading is found by its style's NAME, so a
        st = ET.fromstring(z.read("word/styles.xml"))   # localized style name works too
        for s in st.iter(W + "style"):
            sid = s.get(W + "styleId") or ""
            nm = s.find(W + "name")
            nm = (nm.get(W + "val") if nm is not None else sid).lower()
            m = re.match(r"^(heading|\u00fcberschrift|titre|t\u00edtulo|titolo|kop)\s*(\d)$", nm)
            if m:
                heading_of[sid] = int(m.group(2))
            elif nm == "title":
                title_styles.add(sid)
    fmt = {}                                  # numId -> {ilvl: numFmt}
    if "word/numbering.xml" in names:
        nx = ET.fromstring(z.read("word/numbering.xml"))
        absf = {}
        for a in nx.iter(W + "abstractNum"):
            lv = {}
            for l in a.iter(W + "lvl"):
                f = l.find(W + "numFmt")
                lv[l.get(W + "ilvl")] = f.get(W + "val") if f is not None else "bullet"
            absf[a.get(W + "abstractNumId")] = lv
        for n in nx.iter(W + "num"):
            a = n.find(W + "abstractNumId")
            if a is not None:
                fmt[n.get(W + "numId")] = absf.get(a.get(W + "val"), {})
    body = ET.fromstring(z.read("word/document.xml")).find(W + "body")
    events, title, items, counters = [], None, [], {}

    def end_list():
        if items:
            events.append(("b", {"kind": "list", "text": "\n".join(items), "parts": list(items)}))
            items.clear()
            counters.clear()

    def walk(parent):
        nonlocal title
        for c in parent:
            if c.tag == W + "p":
                ppr = c.find(W + "pPr")
                sid = ""
                if ppr is not None and ppr.find(W + "pStyle") is not None:
                    sid = ppr.find(W + "pStyle").get(W + "val") or ""
                text = _para_text(c)
                num = ppr.find(W + "numPr") if ppr is not None else None
                if sid in heading_of:
                    end_list()
                    if text:
                        events.append(("h", heading_of[sid], text))
                elif sid in title_styles:
                    end_list()
                    if text and title is None:
                        title = text.replace("\n", " ")
                elif num is not None and text:
                    nid = num.find(W + "numId")
                    il = num.find(W + "ilvl")
                    nid = nid.get(W + "val") if nid is not None else ""
                    il = il.get(W + "val") if il is not None else "0"
                    f = fmt.get(nid, {}).get(il, "bullet")
                    depth = int(il) if il.isdigit() else 0
                    if f in ("bullet", "none"):
                        mark = "-"
                    else:
                        counters[(nid, il)] = counters.get((nid, il), 0) + 1
                        mark = "%d." % counters[(nid, il)]
                    items.append("  " * depth + mark + " " + text.replace("\n", " "))
                elif text:
                    end_list()
                    events.append(("b", {"kind": "p", "text": text, "parts": _sentences(text)}))
            elif c.tag == W + "tbl":
                end_list()
                rows = []
                for tr in c.findall(W + "tr"):
                    rows.append([" ".join(_para_text(p) for p in tc.iter(W + "p")) for tc in tr.findall(W + "tc")])
                b = _table_block(rows)
                if b:
                    events.append(("b", b))
            elif c.tag == W + "sdt":
                gal = c.find(".//" + W + "docPartGallery")
                if gal is not None and "content" in (gal.get(W + "val") or "").lower():
                    continue                  # a generated table of contents
                content = c.find(W + "sdtContent")
                if content is not None:
                    walk(content)
        end_list()

    walk(body)
    return title, events


def _read_text_file(path):
    raw = open(path, "rb").read()
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", "replace")


def _sentences(text):
    return [s for s in re.split(r"(?<=[.!?])\s+", text) if s]


def read_markdown(path):
    events, title = [], None
    para, items, table, code = [], [], [], None

    def flush_para():
        if para:
            t = " ".join(para)
            events.append(("b", {"kind": "p", "text": t, "parts": _sentences(t)}))
            para.clear()

    def flush_list():
        if items:
            events.append(("b", {"kind": "list", "text": "\n".join(items), "parts": list(items)}))
            items.clear()

    def flush_table():
        if table:
            rows = [[c.strip() for c in r.strip().strip("|").split("|")] for r in table
                    if not re.match(r"^\|?\s*:?-{2,}", r.strip())]
            b = _table_block(rows)
            if b:
                events.append(("b", b))
            table.clear()

    for line in _read_text_file(path).splitlines():
        s = line.strip()
        if code is not None:
            if s.startswith(code[0]):
                t = "\n".join(code[1])
                events.append(("b", {"kind": "code", "text": t, "parts": code[1] or [t]}))
                code = None
            else:
                code[1].append(line)
            continue
        if s.startswith("```") or s.startswith("~~~"):
            flush_para(); flush_list(); flush_table()
            code = (s[:3], [])
            continue
        m = re.match(r"^(#{1,6})\s+(.*?)\s*#*\s*$", s)
        if m:
            flush_para(); flush_list(); flush_table()
            if len(m.group(1)) == 1 and title is None and not events:
                title = m.group(2)
            else:
                events.append(("h", len(m.group(1)), m.group(2)))
            continue
        if s.startswith("|") and s.endswith("|") and len(s) > 1:
            flush_para(); flush_list()
            table.append(s)
            continue
        flush_table()
        m = re.match(r"^(\s*)([-*+]|\d+[.)])\s+(.*)$", line)
        if m:
            flush_para()
            depth = len(m.group(1).expandtabs(4)) // 2
            mark = "-" if m.group(2) in "-*+" else m.group(2)
            items.append("  " * depth + mark + " " + m.group(3).strip())
            continue
        if not s:
            flush_para()
            continue
        if items and line[:1] in " \t":       # a wrapped list item
            items[-1] += " " + s
            continue
        flush_list()
        para.append(s)
    flush_para(); flush_list(); flush_table()
    if code is not None:
        t = "\n".join(code[1])
        events.append(("b", {"kind": "code", "text": t, "parts": code[1] or [t]}))
    return title, events


class _HtmlReader(HTMLParser):
    BLOCK = {"p", "div", "section", "article", "blockquote", "header", "footer", "main", "aside", "dd", "dt",
             "figcaption", "hr", "br", "nav"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.events, self.title = [], None
        self.buf, self.items, self.item = [], [], None
        self.lists = []                       # stack of ["ul"|"ol", counter]
        self.rows, self.row, self.cell = None, None, None
        self.skip, self.in_title, self.heading, self.pre = 0, False, None, None

    def _flush(self):
        t = _clean(" ".join(self.buf))
        self.buf = []
        if t:
            self.events.append(("b", {"kind": "p", "text": t, "parts": _sentences(t)}))

    def _end_item(self):
        if self.item is not None:
            t = _clean(" ".join(self.item))
            if t:
                kind, n = self.lists[-1] if self.lists else ("ul", 0)
                mark = "-"
                if kind == "ol":
                    self.lists[-1][1] += 1
                    mark = "%d." % self.lists[-1][1]
                self.items.append("  " * max(0, len(self.lists) - 1) + mark + " " + t)
            self.item = None

    def _end_list(self):
        if self.items:
            self.events.append(("b", {"kind": "list", "text": "\n".join(self.items), "parts": list(self.items)}))
            self.items = []

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript", "template", "svg"):
            self.skip += 1
        elif self.skip:
            return
        elif tag == "title":
            self.in_title = True
        elif re.match(r"^h[1-6]$", tag):
            self._end_item(); self._end_list(); self._flush()
            self.heading = [int(tag[1]), []]
        elif tag in ("ul", "ol"):
            if not self.lists:
                self._flush()
            else:
                self._end_item()
            self.lists.append([tag, 0])
        elif tag == "li":
            self._end_item()
            self.item = []
        elif tag == "table":
            self._end_item(); self._end_list(); self._flush()
            self.rows = []
        elif tag == "tr" and self.rows is not None:
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = []
        elif tag == "pre":
            self._flush()
            self.pre = []
        elif tag in self.BLOCK and self.item is None and self.cell is None and self.heading is None:
            self._flush()

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript", "template", "svg"):
            self.skip = max(0, self.skip - 1)
        elif self.skip:
            return
        elif tag == "title":
            self.in_title = False
        elif re.match(r"^h[1-6]$", tag) and self.heading:
            t = _clean(" ".join(self.heading[1]))
            if t:
                if self.heading[0] == 1 and self.title is None and not self.events:
                    self.title = t
                else:
                    self.events.append(("h", self.heading[0], t))
            self.heading = None
        elif tag in ("ul", "ol") and self.lists:
            self._end_item()
            self.lists.pop()
            if not self.lists:
                self._end_list()
        elif tag == "li":
            self._end_item()
        elif tag in ("td", "th") and self.cell is not None:
            self.row.append(_clean(" ".join(self.cell)))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = None
        elif tag == "table" and self.rows is not None:
            b = _table_block(self.rows)
            if b:
                self.events.append(("b", b))
            self.rows = None
        elif tag == "pre" and self.pre is not None:
            t = "".join(self.pre).strip("\n")
            if t.strip():
                self.events.append(("b", {"kind": "code", "text": t, "parts": t.split("\n")}))
            self.pre = None
        elif tag in self.BLOCK and self.item is None and self.cell is None:
            self._flush()

    def handle_data(self, d):
        if self.skip:
            return
        if self.in_title:
            self.title = self.title or _clean(d) or None
        elif self.heading is not None:
            self.heading[1].append(d)
        elif self.pre is not None:
            self.pre.append(d)
        elif self.cell is not None:
            self.cell.append(d)
        elif self.item is not None:
            self.item.append(d)
        else:
            self.buf.append(d)

    def close(self):
        super().close()
        self._end_item(); self._end_list(); self._flush()


def read_html(path):
    r = _HtmlReader()
    r.feed(_read_text_file(path))
    r.close()
    return r.title, r.events


def read_text(path):
    events = []
    for chunk in re.split(r"\n\s*\n", _read_text_file(path)):
        t = _clean(" ".join(chunk.split("\n")))
        if t:
            events.append(("b", {"kind": "p", "text": t, "parts": _sentences(t)}))
    return None, events


def read_pdf(path):
    if not HAVE_PYPDF:
        raise RuntimeError("PDF text needs the pypdf package")
    rd = pypdf.PdfReader(path)
    title = None
    try:
        title = (rd.metadata or {}).get("/Title") or None
    except Exception:                         # noqa: BLE001
        pass
    events = []
    for i, page in enumerate(rd.pages, 1):
        text = page.extract_text() or ""
        events.append(("h", 1, "Page %d" % i))
        for chunk in re.split(r"\n\s*\n", text):
            t = _clean(" ".join(chunk.split("\n")))
            if t:
                events.append(("b", {"kind": "p", "text": t, "parts": _sentences(t)}))
    return title, events


READERS = {".docx": read_docx, ".md": read_markdown, ".markdown": read_markdown, ".html": read_html,
           ".htm": read_html, ".txt": read_text, ".pdf": read_pdf}


# ---------------------------------------------------------------------------------------------
# Sections and passages
# ---------------------------------------------------------------------------------------------

def _words(s):
    return len(s.split())


def sectionize(events, skip_headings=()):
    """Events -> sections [{"headings": [...], "blocks": [...]}]. A heading closes every open
    heading of its level or deeper. A section under a skipped heading (a written-out table of
    contents) is dropped with everything beneath it."""
    skip = {_clean(h).lower() for h in skip_headings}
    out, stack, cur = [], [], {"headings": [], "blocks": []}
    for ev in events:
        if ev[0] == "h":
            if cur["blocks"]:
                out.append(cur)
            while stack and stack[-1][0] >= ev[1]:
                stack.pop()
            stack.append((ev[1], _clean(ev[2].replace("\n", " "))))
            cur = {"headings": [t for _, t in stack], "blocks": []}
        else:
            cur["blocks"].append(ev[1])
    if cur["blocks"]:
        out.append(cur)
    return [s for s in out if not any(h.lower() in skip for h in s["headings"])]


def _split_block(b):
    """A block small enough is returned whole. A bigger one is cut at its parts (items, rows,
    sentences) into pieces of at most PASSAGE_MAX words; a list is allowed up to LIST_SPLIT."""
    limit = LIST_SPLIT if b["kind"] == "list" else BLOCK_SPLIT
    if _words(b["text"]) <= limit or len(b.get("parts") or []) < 2:
        return [b]
    pieces, cur, n = [], [], 0
    joiner = " " if b["kind"] == "p" else "\n"
    for part in b["parts"]:
        w = _words(part)
        if cur and n + w > PASSAGE_MAX:
            pieces.append(cur)
            cur, n = [], 0
        cur.append(part)
        n += w
    if cur:
        pieces.append(cur)
    return [dict(b, text=joiner.join(p), parts=p) for p in pieces]


def pack(section):
    """A section's blocks -> passages of up to PASSAGE_MAX words. Never splits a block; a
    paragraph that ends in a colon goes with the list or table that follows it."""
    blocks = []
    for b in section["blocks"]:
        blocks.extend(_split_block(b))
    out, cur, n = [], [], 0
    for b in blocks:
        w = _words(b["text"])
        if cur and n + w > PASSAGE_MAX:
            carry = []
            if b["kind"] in ("list", "table") and len(cur) > 1 and cur[-1]["kind"] == "p" \
                    and cur[-1]["text"].rstrip().endswith(":"):
                carry = [cur.pop()]
            out.append(cur)
            cur, n = carry, sum(_words(x["text"]) for x in carry)
        cur.append(b)
        n += w
    if cur:
        out.append(cur)
    return out


SMALL = {"of", "to", "the", "and", "for", "in", "on", "a", "an", "at", "by", "with", "or"}


def find_acronyms(text):
    """'Vehicle Control Unit (VCU)' -> ('VCU', 'vehicle control unit'): the letters must be the
    initials of the words just before the bracket (small words may be skipped)."""
    out = []
    for m in re.finditer(r"\(([A-Z][A-Za-z0-9]{1,9})\)", text):
        abbr = m.group(1)
        letters = [c.lower() for c in abbr if c.isalpha()]
        if len(letters) < 2 or sum(1 for c in abbr if c.isupper()) < 2:
            continue
        words = re.findall(r"[A-Za-z0-9]+", text[max(0, m.start() - 120):m.start()])[-12:]
        i, j = len(words) - 1, len(letters) - 1
        while i >= 0 and j >= 0:
            if words[i][0].lower() == letters[j]:
                i -= 1
                j -= 1
            elif words[i].lower() in SMALL:
                i -= 1
            else:
                break
        if j < 0:
            long = " ".join(words[i + 1:]).lower()
            if long and long != abbr.lower():
                out.append((abbr.upper(), long))
    return out


# ---------------------------------------------------------------------------------------------
# Query words
# ---------------------------------------------------------------------------------------------

def query_terms(q):
    """The question's searchable words, lowercased, stop-words out, in order, no repeats."""
    out = []
    for w in re.findall(r"[A-Za-z0-9][A-Za-z0-9_']*", q):
        w = w.lower().strip("'")
        if w.endswith("'s"):
            w = w[:-2]
        if (len(w) < 2 and not w.isdigit()) or w in STOP or w in out:
            continue
        out.append(w)
    return out


def query_phrases(q):
    """Adjacent word pairs (neither a stop-word) and hyphenated words, as phrases."""
    ws = [w.lower() for w in re.findall(r"[A-Za-z0-9]+", q)]
    out = []
    for a, b in zip(ws, ws[1:]):
        if a not in STOP and b not in STOP and len(a) > 1 and len(b) > 1:
            out.append(a + " " + b)
    for h in re.findall(r"[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+", q):
        p = " ".join(h.lower().split("-"))
        if p not in out:
            out.append(p)
    return out


def fts_quote(s):
    """One FTS5 string token. The user's text never reaches FTS5 as syntax."""
    return '"' + s.replace('"', '""') + '"'


# ---------------------------------------------------------------------------------------------
# The library: index, search, answer
# ---------------------------------------------------------------------------------------------

def _load_config(root, path=None):
    cfg = json.loads(json.dumps(DEFAULTS))
    p = path or os.path.join(root, CONFIG_NAME)
    if os.path.isfile(p):
        with open(p, encoding="utf-8-sig") as f:
            user = json.load(f)
        if not isinstance(user, dict):
            raise ValueError("%s must hold a JSON object" % p)
        cfg.update(user)
    return cfg


def _writable_dir(d):
    try:
        os.makedirs(d, exist_ok=True)
        probe = os.path.join(d, ".probe-%d" % os.getpid())
        with open(probe, "w") as f:
            f.write("x")
        os.remove(probe)
        return True
    except OSError:
        return False


def _default_cache(root):
    d = os.path.join(root, CACHE_NAME)
    if _writable_dir(d):
        return d
    key = hashlib.sha1(os.path.abspath(root).lower().encode("utf-8")).hexdigest()[:12]
    base = os.environ.get("LOCALAPPDATA") or os.path.join(os.path.expanduser("~"), ".cache")
    d = os.path.join(base, "ask_manuals", key)
    os.makedirs(d, exist_ok=True)
    return d


def _sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _pretty(stem):
    s = re.sub(r"[-_]+", " ", stem).strip()
    return s[:1].upper() + s[1:]


class Library:
    def __init__(self, root=None, cache_dir=None, config=None, config_path=None):
        self.root = os.path.abspath(root or HERE)
        self.cfg = config if config is not None else _load_config(self.root, config_path)
        for k, v in DEFAULTS.items():
            self.cfg.setdefault(k, v)
        self.cache_dir = os.path.abspath(cache_dir) if cache_dir else _default_cache(self.root)
        os.makedirs(self.cache_dir, exist_ok=True)
        self.db_path = os.path.join(self.cache_dir, "index.sqlite")
        self._lock = threading.RLock()
        self._checked = 0.0
        self._failed = {}                     # rel -> (size, mtime, reason): retried only when changed
        self.skipped = {}                     # rel -> why it was not read (the last scan)
        self.excluded = []
        self.acronyms = {}
        self.last_refresh_s = None
        self._open()

    # -- storage ------------------------------------------------------------------------------
    def _signature(self):
        keys = ("include", "exclude", "titles", "skip_headings")
        return INDEX_VERSION + ":" + json.dumps({k: self.cfg.get(k) for k in keys}, sort_keys=True)

    def _open(self):
        try:
            self.db = sqlite3.connect(self.db_path, check_same_thread=False)
            ok = self._schema()
        except sqlite3.DatabaseError:
            ok = False
        if not ok:                            # an old or damaged index: start again
            try:
                self.db.close()
            except Exception:                 # noqa: BLE001
                pass
            for suffix in ("", "-journal", "-wal", "-shm"):
                try:
                    os.remove(self.db_path + suffix)
                except OSError:
                    pass
            self.db = sqlite3.connect(self.db_path, check_same_thread=False)
            self._schema()
        self._load_acronyms()

    def _schema(self):
        db = self.db
        db.execute("CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)")
        row = db.execute("SELECT v FROM meta WHERE k='signature'").fetchone()
        if row and row[0] != self._signature():
            return False
        db.executescript("""
            CREATE TABLE IF NOT EXISTS docs(doc_id TEXT PRIMARY KEY, title TEXT, source TEXT, view TEXT,
                                            size INTEGER, mtime REAL, sha TEXT, indexed_at REAL);
            CREATE TABLE IF NOT EXISTS passages(id INTEGER PRIMARY KEY, doc_id TEXT, title TEXT, path TEXT,
                                                headings TEXT, sec INTEGER, ord INTEGER, kinds TEXT,
                                                has_list INTEGER, words INTEGER, text TEXT);
            CREATE INDEX IF NOT EXISTS passages_doc ON passages(doc_id);
            CREATE TABLE IF NOT EXISTS acronyms(doc_id TEXT, abbr TEXT, long TEXT);
        """)
        try:
            db.execute("CREATE VIRTUAL TABLE IF NOT EXISTS fts USING fts5(heading, text, "
                       "tokenize='porter unicode61 remove_diacritics 2')")
        except sqlite3.OperationalError as e:
            raise RuntimeError("this Python's SQLite has no FTS5 full-text search (%s)" % e)
        db.execute("INSERT OR REPLACE INTO meta VALUES('signature', ?)", (self._signature(),))
        db.commit()
        return True

    def _load_acronyms(self):
        count = {}
        for abbr, long in self.db.execute("SELECT abbr, long FROM acronyms"):
            count.setdefault(abbr, {}).setdefault(long, 0)
            count[abbr][long] += 1
        self.acronyms = {a: max(v.items(), key=lambda kv: kv[1])[0] for a, v in count.items()}

    # -- what to read -------------------------------------------------------------------------
    def _wanted(self, rel):
        inc = self.cfg.get("include") or ["*"]
        exc = self.cfg.get("exclude") or []
        base = rel.rsplit("/", 1)[-1]
        hit = lambda pats: any(fnmatch.fnmatch(rel, p) or fnmatch.fnmatch(base, p) for p in pats)
        return hit(inc) and not hit(exc)

    def scan(self):
        """-> (plan, skipped, excluded): plan maps doc id -> {"source", "view"} (paths relative to
        the root, "/"-separated)."""
        groups, skipped, excluded = {}, {}, []
        cache = os.path.normcase(self.cache_dir)
        for dirpath, dirs, files in os.walk(self.root):
            dirs[:] = sorted(d for d in dirs if not d.startswith(".") and d not in SKIP_DIRS
                             and os.path.normcase(os.path.join(dirpath, d)) != cache)
            for n in sorted(files):
                full = os.path.join(dirpath, n)
                if n.startswith((".", "~$")) or os.path.normcase(full) == os.path.normcase(SELF):
                    continue
                stem, ext = os.path.splitext(n)
                ext = ext.lower()
                if ext not in READERS:
                    continue
                rel = os.path.relpath(full, self.root).replace(os.sep, "/")
                if not self._wanted(rel):
                    excluded.append(rel)
                    continue
                try:
                    if os.path.getsize(full) > MAX_FILE_BYTES:
                        skipped[rel] = "larger than %d MB" % (MAX_FILE_BYTES // (1024 * 1024))
                        continue
                except OSError:
                    continue
                key = (os.path.dirname(rel).lower(), stem.lower())
                groups.setdefault(key, []).append((ext, rel))
        plan = {}
        for key in sorted(groups):
            members = groups[key]
            pdf = next((rel for ext, rel in members if ext == ".pdf"), None)
            readable = [(e, r) for e, r in members if e != ".pdf" or HAVE_PYPDF]
            if not readable:
                skipped[pdf] = "PDF text needs the pypdf package (pip install pypdf), or a .docx/.md copy beside it"
                continue
            ext, src = min(readable, key=lambda m: PREFERENCE.index(m[0]))
            for e, r in members:
                if r != src and r != pdf:
                    skipped[r] = "a copy of " + src
            plan[os.path.splitext(src)[0]] = {"source": src, "view": pdf or src}
        return plan, skipped, excluded

    # -- keeping the index current --------------------------------------------------------------
    def refresh(self, force=False):
        """Read any document added or changed since the last look; drop any that went. Cheap when
        nothing changed (a folder walk and a stat per file). Returns True if anything changed."""
        with self._lock:
            now = time.time()
            if not force and now - self._checked < float(self.cfg.get("recheck_s", 2.0)):
                return False
            t0 = time.time()
            self._checked = now
            plan, skipped, excluded = self.scan()
            have = {r[0]: r for r in self.db.execute("SELECT doc_id, source, view, size, mtime, sha FROM docs")}
            changed = False
            for doc_id in set(have) - set(plan):
                self._drop(doc_id)
                changed = True
            for doc_id, p in plan.items():
                full = os.path.join(self.root, p["source"])
                try:
                    st = os.stat(full)
                except OSError:
                    continue
                row = have.get(doc_id)
                if row and row[1] == p["source"] and row[3] == st.st_size and row[4] == st.st_mtime:
                    if row[2] != p["view"]:
                        self.db.execute("UPDATE docs SET view=? WHERE doc_id=?", (p["view"], doc_id))
                        changed = True
                    continue
                f = self._failed.get(p["source"])
                if f and f[0] == st.st_size and f[1] == st.st_mtime:
                    skipped[p["source"]] = f[2]
                    continue
                sha = _sha256(full)
                if row and row[1] == p["source"] and row[5] == sha:
                    self.db.execute("UPDATE docs SET size=?, mtime=?, view=? WHERE doc_id=?",
                                    (st.st_size, st.st_mtime, p["view"], doc_id))
                    continue
                try:
                    self._ingest(doc_id, p, st, sha)
                    self._failed.pop(p["source"], None)
                except Exception as e:        # noqa: BLE001 - one bad file must not stop the rest
                    reason = "unreadable: %s: %s" % (type(e).__name__, e)
                    self._failed[p["source"]] = (st.st_size, st.st_mtime, reason)
                    skipped[p["source"]] = reason
                    self._drop(doc_id)
                changed = True
            self.db.commit()
            self.skipped, self.excluded = skipped, excluded
            if changed:
                self._load_acronyms()
            self.last_refresh_s = time.time() - t0
            return changed

    def _drop(self, doc_id):
        self.db.execute("DELETE FROM fts WHERE rowid IN (SELECT id FROM passages WHERE doc_id=?)", (doc_id,))
        self.db.execute("DELETE FROM passages WHERE doc_id=?", (doc_id,))
        self.db.execute("DELETE FROM acronyms WHERE doc_id=?", (doc_id,))
        self.db.execute("DELETE FROM docs WHERE doc_id=?", (doc_id,))

    def _title_for(self, doc_id, guess):
        titles = self.cfg.get("titles") or {}
        stem = doc_id.rsplit("/", 1)[-1]
        return titles.get(doc_id) or titles.get(stem) or (guess or "").strip() or _pretty(stem)

    def _ingest(self, doc_id, p, st, sha):
        full = os.path.join(self.root, p["source"])
        guess, events = READERS[os.path.splitext(full)[1].lower()](full)
        title = self._title_for(doc_id, guess)
        rows = []
        for si, sec in enumerate(sectionize(events, self.cfg.get("skip_headings") or ())):
            for oi, blocks in enumerate(pack(sec)):
                text = "\n\n".join(b["text"] for b in blocks)
                kinds = sorted({b["kind"] for b in blocks})
                rows.append((title, " \u203a ".join([title] + sec["headings"]), json.dumps(sec["headings"]),
                             si, oi, ",".join(kinds), int("list" in kinds), _words(text), text))
        acr = []
        for r in rows:
            acr.extend(find_acronyms(r[-1]))
        self._drop(doc_id)
        self.db.execute("INSERT INTO docs VALUES(?,?,?,?,?,?,?,?)",
                        (doc_id, title, p["source"], p["view"], st.st_size, st.st_mtime, sha, time.time()))
        for r in rows:
            cur = self.db.execute("INSERT INTO passages(doc_id, title, path, headings, sec, ord, kinds, has_list,"
                                  " words, text) VALUES(?,?,?,?,?,?,?,?,?,?)", (doc_id,) + r)
            heading = " \u203a ".join(json.loads(r[2]))     # the headings, not the document title
            self.db.execute("INSERT INTO fts(rowid, heading, text) VALUES(?,?,?)", (cur.lastrowid, heading, r[-1]))
        self.db.executemany("INSERT INTO acronyms VALUES(?,?,?)", [(doc_id, a, l) for a, l in set(acr)])

    # -- search -------------------------------------------------------------------------------
    def _concepts(self, question):
        """Each searchable word with its alternatives: an abbreviation the manuals define also
        matches its long form."""
        out = []
        for t in query_terms(question):
            alts = [t]
            long = self.acronyms.get(t.upper())
            if long:
                alts.append(long)
            out.append(alts)
        return out

    def _match(self, question):
        concepts = self._concepts(question)
        parts = [a for alts in concepts for a in alts] + query_phrases(question)
        ql = " " + " ".join(re.findall(r"[a-z0-9]+", question.lower())) + " "
        for abbr, long in self.acronyms.items():  # a long form in the question also finds its abbreviation
            if " " + long + " " in ql:
                parts.append(abbr.lower())
        seen, uniq = set(), []
        for x in parts:
            if x not in seen:
                seen.add(x)
                uniq.append(x)
        return " OR ".join(fts_quote(x) for x in uniq), concepts

    def search(self, question, k=8):
        """The k best SECTIONS for the question, best first: the best-matching passage of each, as
        dicts. Two rankings are fused (reciprocal rank fusion, RRF_K): every passage by BM25 over
        its heading path and its text, and every section by BM25 over its heading path alone - a
        manual's headings say what a section is about better than any one paragraph does. Only
        one passage per section is returned, so one long section (a big reference table) cannot
        fill the list on its own."""
        self.refresh()
        match, _ = self._match(question)
        if not match:
            return []
        cols = "p.id, p.doc_id, p.title, p.path, p.headings, p.sec, p.ord, p.has_list, p.text"
        with self._lock:
            rows = self.db.execute(
                "SELECT %s, bm25(fts, %s, 1.0) AS s FROM fts JOIN passages p ON p.id = fts.rowid "
                "WHERE fts MATCH ? ORDER BY s LIMIT ?" % (cols, PATH_WEIGHT), (match, CANDIDATES)).fetchall()
            heads = []
            if FUSE_HEADINGS:                 # (bm25() is not allowed inside an aggregate: sections are ranked here)
                heads = self.db.execute(
                    "SELECT p.doc_id, p.sec, bm25(fts, 1.0, 0.0) AS s FROM fts JOIN passages p "
                    "ON p.id = fts.rowid WHERE fts MATCH ? ORDER BY s LIMIT ?",
                    ("{heading} : (%s)" % match, CANDIDATES)).fetchall()
        head_rank = {}
        for d, s, _ in heads:
            head_rank.setdefault((d, s), len(head_rank) + 1)
        scored = []
        for i, r in enumerate(rows):
            hr = head_rank.get((r[1], r[5]))
            fused = 1.0 / (RRF_K + i + 1) + (1.0 / (RRF_K + hr) if hr else 0.0)
            scored.append((fused, -r[9], r))
        scored.sort(key=lambda x: (-x[0], -x[1]))
        out, seen = [], set()
        for fused, bm, r in scored:
            if (r[1], r[5]) in seen:
                continue
            seen.add((r[1], r[5]))
            out.append({"id": r[0], "doc_id": r[1], "doc": r[2], "path": r[3], "headings": json.loads(r[4]),
                        "sec": r[5], "ord": r[6], "has_list": bool(r[7]), "text": r[8],
                        "score": fused * 1000.0, "bm25": bm})
            if len(out) >= k:
                break
        return out

    def coverage(self, question, hits):
        """How much of the question the best of the top passages holds: the share of its words,
        each weighted by how rare it is in the manuals (a word no manual uses weighs most), that
        appear in that passage. 0..1. This is what the gate reads."""
        concepts = self._concepts(question)
        if not concepts or not hits:
            return 0.0
        ids = [h["id"] for h in hits[:3]]
        with self._lock:
            n = self.db.execute("SELECT count(*) FROM passages").fetchone()[0] or 1
            weights, holders = [], []
            marks = ",".join("?" * len(ids))
            for alts in concepts:
                m = " OR ".join(fts_quote(a) for a in alts)
                df = self.db.execute("SELECT count(*) FROM fts WHERE fts MATCH ?", (m,)).fetchone()[0]
                weights.append(math.log(1 + (n - df + 0.5) / (df + 0.5)))
                got = self.db.execute("SELECT rowid FROM fts WHERE fts MATCH ? AND rowid IN (%s)" % marks,
                                      [m] + ids).fetchall()
                holders.append({g[0] for g in got})
        total = sum(weights) or 1.0
        return max(sum(w for w, h in zip(weights, holders) if pid in h) / total for pid in ids)

    # -- answer -------------------------------------------------------------------------------
    def _open_url(self, doc_id):
        return (self.cfg.get("open_url") or DEFAULTS["open_url"]).replace(
            "{doc}", urllib.parse.quote(doc_id, safe=""))

    def _passage_out(self, h, n):
        return {"n": n, "doc_id": h["doc_id"], "doc": h["doc"], "path": h["path"], "headings": h["headings"],
                "text": h["text"], "score": round(h["score"], 3), "has_list": h["has_list"],
                "open": self._open_url(h["doc_id"])}

    def answer(self, question, history=None):
        """-> {"mode": "quoted" | "procedure" | "not_covered", "passages": [...], "also": [...],
        "nearest": [...], "terms": [...], "coverage": float, "question": the question searched}"""
        t0 = time.time()
        q = (question or "").strip()[:MAX_QUESTION]
        searched = q
        if history and FOLLOWUP.search(q) and len(query_terms(q)) <= 6:
            prev = [h for h in history if isinstance(h, str) and h.strip()]
            if prev:                          # "and in manual mode?" carries the last question's words
                searched = prev[-1].strip()[:MAX_QUESTION] + " " + q
        hits = self.search(searched, k=8)
        cov = round(self.coverage(searched, hits), 3)
        res = {"question": q, "searched": searched, "terms": query_terms(searched), "coverage": cov,
               "passages": [], "also": [], "nearest": []}
        gate = float(self.cfg.get("gate", DEFAULTS["gate"]))
        if not hits or cov < gate:
            res["mode"] = "not_covered"
            res["nearest"] = self._distinct(hits, 3)
        else:
            chosen = None
            if HOW.search(q):
                chosen = next((h for h in hits[:3] if h["has_list"]), None)
            if chosen:
                res["mode"] = "procedure"
                res["passages"] = [self._passage_out(chosen, 1)]
                rest = [h for h in hits if h is not chosen]
            else:
                res["mode"] = "quoted"
                top = hits[0]["score"]
                picked = [hits[0]]
                for h in hits[1:]:
                    if len(picked) >= 3:
                        break
                    if h["score"] >= 0.5 * top and all((h["doc_id"], h["sec"]) != (x["doc_id"], x["sec"])
                                                       for x in picked):
                        picked.append(h)
                res["passages"] = [self._passage_out(h, i + 1) for i, h in enumerate(picked)]
                rest = [h for h in hits if h not in picked]
            shown = {(p["doc_id"], p["path"]) for p in res["passages"]}
            res["also"] = [x for x in self._distinct(rest, 4) if (x["doc_id"], x["path"]) not in shown]
        res["ms"] = int((time.time() - t0) * 1000)
        return res

    def _distinct(self, hits, n):
        out, seen = [], set()
        for h in hits:
            key = (h["doc_id"], h["path"])
            if key in seen:
                continue
            seen.add(key)
            out.append(self._passage_out(h, len(out) + 1))
            if len(out) >= n:
                break
        return out

    # -- status, documents --------------------------------------------------------------------
    def status(self):
        self.refresh()
        with self._lock:
            docs = [{"doc_id": r[0], "title": r[1], "source": r[2], "view": r[3], "indexed_at": r[4],
                     "passages": r[5], "open": self._open_url(r[0])} for r in self.db.execute(
                "SELECT d.doc_id, d.title, d.source, d.view, d.indexed_at, "
                "(SELECT count(*) FROM passages p WHERE p.doc_id = d.doc_id) FROM docs d ORDER BY d.title")]
        title = self.cfg.get("title") or (docs[0]["title"] if len(docs) == 1 else "Manuals")
        return {"title": title, "version": VERSION, "documents": docs,
                "passages": sum(d["passages"] for d in docs), "skipped": self.skipped,
                "excluded": len(self.excluded), "model": None, "pdf_reader": HAVE_PYPDF,
                "indexed_at": max([d["indexed_at"] for d in docs] or [0])}

    def doc_file(self, doc_id):
        """The file a citation opens, by index id only - never a path from the browser."""
        with self._lock:
            row = self.db.execute("SELECT view FROM docs WHERE doc_id=?", (doc_id,)).fetchone()
        if not row:
            return None
        full = os.path.realpath(os.path.join(self.root, row[0]))
        root = os.path.realpath(self.root)
        if os.path.commonpath([full, root]) != root or not os.path.isfile(full):
            return None
        return full

    # -- HTTP, host-agnostic ------------------------------------------------------------------
    def http(self, method, path, body=b""):
        """-> (status, [(header, value)], bytes). The standalone server calls this; so can a host
        application for any path under /ask (and / for the standalone page)."""
        path = urllib.parse.urlsplit(path).path
        try:
            if method == "GET" and path in ("/", "/index.html"):
                t = html.escape(self.cfg.get("title") or "Ask the manuals")
                return _ok(PAGE.replace("{TITLE}", t).encode("utf-8"), "text/html; charset=utf-8")
            if method == "GET" and path == "/ask/widget.js":
                return _ok(WIDGET_JS.encode("utf-8"), "text/javascript; charset=utf-8")
            if method == "GET" and path == "/ask/status":
                return _json(200, self.status())
            if method == "POST" and path == "/ask":
                if len(body or b"") > MAX_BODY:
                    return _json(413, {"error": "the request is too large"})
                try:
                    req = json.loads((body or b"{}").decode("utf-8"))
                except ValueError:
                    return _json(400, {"error": "the body must be JSON: {\"q\": \"your question\"}"})
                q = req.get("q") if isinstance(req, dict) else None
                if not isinstance(q, str) or not q.strip():
                    return _json(400, {"error": "ask a question: {\"q\": \"...\"}"})
                if len(q) > MAX_QUESTION:
                    return _json(400, {"error": "a question is limited to %d characters" % MAX_QUESTION})
                hist = req.get("history") if isinstance(req.get("history"), list) else None
                res = self.answer(q, hist[-3:] if hist else None)
                # newline-delimited JSON: the sources first, then the answer (a model will stream between)
                lines = [json.dumps({"sources": res["passages"] or res["nearest"]}),
                         json.dumps({"final": res})]
                return 200, [("Content-Type", "application/x-ndjson; charset=utf-8"),
                             ("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff")], \
                    ("\n".join(lines) + "\n").encode("utf-8")
            if method == "GET" and path.startswith("/ask/doc/"):
                full = self.doc_file(urllib.parse.unquote(path[len("/ask/doc/"):]))
                if not full:
                    return _json(404, {"error": "no such document"})
                ext = os.path.splitext(full)[1].lower()
                mime = {".pdf": "application/pdf", ".md": "text/plain; charset=utf-8",
                        ".markdown": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8",
                        ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8",
                        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}[ext]
                disp = "attachment" if ext == ".docx" else "inline"
                hdrs = [("Content-Type", mime), ("X-Content-Type-Options", "nosniff"),
                        ("Content-Disposition", '%s; filename="%s"' % (disp, os.path.basename(full).replace('"', "")))]
                if ext in (".html", ".htm"):
                    hdrs.append(("Content-Security-Policy", "sandbox"))   # a manual's own scripts never run here
                with open(full, "rb") as f:
                    return 200, hdrs, f.read()
            return _json(404, {"error": "not found"})
        except Exception as e:                # noqa: BLE001
            return _json(500, {"error": "%s: %s" % (type(e).__name__, e)})


def _ok(data, mime):
    return 200, [("Content-Type", mime), ("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff")], data


def _json(code, obj):
    return code, [("Content-Type", "application/json; charset=utf-8"), ("Cache-Control", "no-store"),
                  ("X-Content-Type-Options", "nosniff")], json.dumps(obj).encode("utf-8")


# ---------------------------------------------------------------------------------------------
# Terminal output and the question-set score
# ---------------------------------------------------------------------------------------------

def format_text(res):
    out = []
    if res["mode"] == "not_covered":
        out.append("NOT IN THE MANUALS - no section of the manuals in this folder clearly covers that.")
        if res["nearest"]:
            out.append("Nearest sections, in case one is what you meant:")
            out += ["  - " + p["path"] for p in res["nearest"]]
        return "\n".join(out)
    out.append("PROCEDURE - quoted word for word:" if res["mode"] == "procedure" else "QUOTED from the manuals:")
    for p in res["passages"]:
        out += ["", "[%d] %s" % (p["n"], p["path"]), p["text"]]
    if res["also"]:
        out += ["", "Also matching:"] + ["  - " + p["path"] for p in res["also"]]
    return "\n".join(out)


def section_matches(passage, expect):
    """'Operations manual > 13.1' (or '... > The link drops mid-run') names a section: the
    passage's document title, then a heading in its path that starts with that number or
    equals that text."""
    parts = [x.strip() for x in re.split(r"\s*(?:\u203a|>)\s*", expect) if x.strip()]
    if not parts or passage["doc"].lower() != parts[0].lower():
        return False
    if len(parts) == 1:
        return True
    want = parts[-1].lower()
    for h in passage["headings"]:
        hl = h.lower()
        if hl == want or hl.startswith(want + " ") or hl.split(" ", 1)[-1] == want:
            return True
    return False


def run_eval(lib, items, k=5, verbose=False, out=print):
    """Score a question set: [{"q": ..., "expect": ["Doc > 13.1", ...]} or {"q": ..., "expect":
    "NOT_IN_MANUALS"}, ...]. An in-scope question passes when an expected section is in the top k
    and the gate let it through; an out-of-scope one passes when the gate stopped it."""
    rows, inscope, found, oos, gated, procs, procs_ok = [], 0, 0, 0, 0, 0, 0
    for it in items:
        q, expect = it["q"], it["expect"]
        res = lib.answer(q)
        hits = lib.search(q, k=k)
        if expect == "NOT_IN_MANUALS":
            oos += 1
            ok = res["mode"] == "not_covered"
            gated += ok
            rank = None
        else:
            inscope += 1
            exp = expect if isinstance(expect, list) else [expect]
            rank = next((i + 1 for i, h in enumerate(hits) if any(section_matches(h, e) for e in exp)), None)
            ok = rank is not None and res["mode"] != "not_covered"
            found += ok
            if it.get("procedure"):
                procs += 1
                procs_ok += res["mode"] == "procedure"
                if ok and res["mode"] != "procedure":
                    ok = False
        rows.append({"q": q, "ok": ok, "rank": rank, "coverage": res["coverage"], "mode": res["mode"],
                     "top": hits[0]["path"] if hits else "", "expect": expect})
        if verbose or not ok:
            out("  %s  cov %.2f  rank %-4s %-11s %s" % ("ok  " if ok else "FAIL", res["coverage"],
                                                       rank or "-", res["mode"], q))
            if not ok:
                out("        expected %s; top was %s" % (expect, rows[-1]["top"]))
    recall = found / inscope if inscope else 1.0
    out("in scope: %d of %d found in the top %d and answered (%.0f%%); out of scope: %d of %d stopped by the gate;"
        " procedures: %d of %d shown word for word" % (found, inscope, k, 100 * recall, gated, oos, procs_ok, procs))
    return {"rows": rows, "recall": recall, "inscope": inscope, "found": found, "oos": oos, "gated": gated,
            "procedures": procs, "procedures_ok": procs_ok}


# ---------------------------------------------------------------------------------------------
# The page and the widget (written once; a host page uses the same widget)
# ---------------------------------------------------------------------------------------------

PAGE = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{TITLE}</title>
<style>
html,body{height:100%;margin:0}
body{font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;background:#f5f6f8;color:#1b1f24}
.wrap{max-width:900px;height:100%;margin:0 auto;padding:14px 16px;box-sizing:border-box}
a{color:#1f5fa8}
</style></head>
<body><div class="wrap"><div data-ask-manuals="ask_manuals_thread"></div></div>
<script src="/ask/widget.js"></script></body></html>
"""

WIDGET_JS = r"""// Ask the manuals - the question box. Answers come only from the manuals in the folder.
// Renders into every element carrying data-ask-manuals (its value is the localStorage key for the
// conversation). Text only: nothing from a manual is ever inserted as HTML.
(function () {
  "use strict";
  var me = document.currentScript;
  var BASE = me && me.src ? me.src.replace(/\/ask\/widget\.js(?:[?#].*)?$/, "") : "";
  var KEEP = 20;
  var CSS = [
    ".am{display:flex;flex-direction:column;gap:8px;height:100%;min-height:0;box-sizing:border-box;color:var(--ink,inherit)}",
    ".am-head{font-weight:700;letter-spacing:.04em}",
    ".am-scope,.am-status{font-size:.85em;opacity:.75}",
    ".am-thread{flex:1 1 auto;overflow:auto;min-height:80px;display:flex;flex-direction:column;gap:12px;padding-right:4px}",
    ".am-q{font-weight:600;white-space:pre-wrap}",
    ".am-badge{display:inline-block;font-size:.72em;font-weight:700;letter-spacing:.06em;padding:1px 6px;border:1px solid currentColor;border-radius:3px;margin:3px 0 4px;opacity:.85}",
    ".am-src{border-left:3px solid rgba(127,127,127,.5);padding:2px 0 2px 9px;margin:6px 0}",
    ".am-path{font-size:.85em;opacity:.85}",
    ".am-path a{margin-left:8px;font-weight:600}",
    ".am-text{white-space:pre-wrap;margin-top:3px}",
    ".am-text mark{background:rgba(255,196,0,.38);color:inherit;padding:0 1px;border-radius:2px}",
    ".am-note{font-size:.85em;opacity:.8;margin-top:4px}",
    ".am details>summary{cursor:pointer;font-size:.85em;opacity:.85}",
    ".am-form{display:flex;gap:6px;align-items:flex-end}",
    ".am-form textarea{flex:1;min-height:2.5em;max-height:10em;resize:vertical;font:inherit;color:inherit;background:transparent;border:1px solid rgba(127,127,127,.6);border-radius:3px;padding:5px 7px;box-sizing:border-box}",
    ".am-form button{font:inherit;cursor:pointer;padding:4px 10px}",
    ".am-busy{font-size:.85em;opacity:.75;font-style:italic}",
    ".am-err{color:#c0392b}"
  ].join("\n");

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  // the question's words, marked where they start a word in the text ("stop" marks "stopping")
  function marked(text, terms) {
    var box = el("div", "am-text");
    var ts = (terms || []).filter(function (t) { return t && t.length > 1; });
    if (!ts.length) { box.textContent = text; return box; }
    var re = new RegExp("\\b(" + ts.map(esc).join("|") + ")", "gi"), last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) box.appendChild(document.createTextNode(text.slice(last, m.index)));
      box.appendChild(el("mark", null, m[0]));
      last = m.index + m[0].length;
      if (m[0].length === 0) re.lastIndex++;
    }
    if (last < text.length) box.appendChild(document.createTextNode(text.slice(last)));
    return box;
  }
  function pathLine(p) {
    var d = el("div", "am-path", p.path);
    var a = el("a", null, "OPEN");
    a.href = BASE + p.open; a.target = "_blank"; a.rel = "noopener";
    a.title = "Open " + p.doc;
    d.appendChild(a);
    return d;
  }
  function passage(p, terms, folded) {
    if (folded) {
      var det = el("details", "am-src"), sum = el("summary", null, p.path);
      det.appendChild(sum);
      det.appendChild(pathLine(p));
      det.appendChild(marked(p.text, terms));
      return det;
    }
    var box = el("div", "am-src");
    box.appendChild(pathLine(p));
    box.appendChild(marked(p.text, terms));
    return box;
  }
  function answerView(res) {
    var box = el("div", "am-a");
    if (!res) { box.appendChild(el("div", "am-busy", "Searching the manuals...")); return box; }
    if (res.error) { box.appendChild(el("div", "am-err", res.error)); return box; }
    var badge = {not_covered: "NOT IN THE MANUALS", procedure: "PROCEDURE \u00b7 WORD FOR WORD", quoted: "QUOTED"}[res.mode] || res.mode;
    box.appendChild(el("div", "am-badge", badge));
    if (res.mode === "not_covered") {
      box.appendChild(el("div", null, "No section of the manuals in this folder clearly covers that."));
      if (res.nearest && res.nearest.length) {
        box.appendChild(el("div", "am-note", "Nearest sections, in case one is what you meant:"));
        res.nearest.forEach(function (p) { box.appendChild(passage(p, res.terms, true)); });
      }
      return box;
    }
    res.passages.forEach(function (p, i) { box.appendChild(passage(p, res.terms, i > 0)); });
    if (res.also && res.also.length) {
      box.appendChild(el("div", "am-note", "Also matching:"));
      res.also.forEach(function (p) { box.appendChild(passage(p, res.terms, true)); });
    }
    return box;
  }

  function mount(root) {
    if (root.getAttribute("data-am-mounted")) return;
    root.setAttribute("data-am-mounted", "1");
    root.textContent = "";                // what the host page says if the widget never loads
    var key = root.getAttribute("data-ask-manuals") || "ask_manuals_thread";
    var thread = [];
    try { thread = JSON.parse(localStorage.getItem(key) || "[]") || []; } catch (e) { thread = []; }
    var box = el("div", "am"), head = el("div", "am-head", "ASK THE MANUALS");
    var scope = el("div", "am-scope", "Answers come only from the manuals in this folder, quoted word for word.");
    var status = el("div", "am-status", "Reading the manuals...");
    var list = el("div", "am-thread");
    var form = el("form", "am-form"), ta = el("textarea"), ask = el("button", null, "ASK"), clear = el("button", null, "CLEAR");
    ta.rows = 2; ta.placeholder = "Ask a question about the manuals"; ta.setAttribute("aria-label", "Your question");
    ask.type = "submit"; clear.type = "button";
    form.appendChild(ta); form.appendChild(ask); form.appendChild(clear);
    [head, scope, status, list, form].forEach(function (x) { box.appendChild(x); });
    root.appendChild(box);

    var stick = true;                     // the list is at its newest answer (see the scroll listener)
    function save() { try { localStorage.setItem(key, JSON.stringify(thread.slice(-KEEP))); } catch (e) {} }
    function render() {
      list.textContent = "";
      thread.forEach(function (ex) {
        var item = el("div", "am-ex");
        item.appendChild(el("div", "am-q", ex.q));
        item.appendChild(answerView(ex.res));
        list.appendChild(item);
      });
      stick = true;
      list.scrollTop = list.scrollHeight;
    }
    function refreshStatus() {
      fetch(BASE + "/ask/status").then(function (r) { return r.json(); }).then(function (s) {
        head.textContent = "ASK THE MANUALS \u00b7 " + (s.title || "");
        var n = (s.documents || []).length, when = s.indexed_at ? new Date(s.indexed_at * 1000) : null;
        status.textContent = n + (n === 1 ? " document" : " documents") + " \u00b7 " + s.passages + " passages" +
          (when ? " \u00b7 indexed " + when.toLocaleString() : "") +
          (s.model ? " \u00b7 model: " + s.model : " \u00b7 quoting only");
        status.title = (s.documents || []).map(function (d) { return d.title + " (" + d.source + ")"; }).join("\n");
      }).catch(function () { status.textContent = "The manuals service is not answering."; });
    }
    function send(q) {
      var ex = {q: q, res: null};
      var history = thread.slice(-3).map(function (x) { return x.q; });
      thread.push(ex); render();
      ask.disabled = true;
      fetch(BASE + "/ask", {method: "POST", headers: {"Content-Type": "application/json"},
                            body: JSON.stringify({q: q, history: history})})
        .then(function (r) { return r.text().then(function (t) { return {ok: r.ok, t: t}; }); })
        .then(function (x) {
          var fin = null;
          x.t.split("\n").forEach(function (line) {
            if (!line.trim()) return;
            var o = JSON.parse(line);
            if (o.final) fin = o.final;
            if (o.error) fin = {error: o.error};
          });
          ex.res = fin || {error: "No answer came back."};
        })
        .catch(function (e) { ex.res = {error: "The manuals service is not answering (" + e + ")."}; })
        .then(function () { ask.disabled = false; save(); render(); });
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = ta.value.trim();
      if (!q || ask.disabled) return;
      ta.value = "";
      send(q);
    });
    // keys typed here belong to the question box, never to the page around it
    ta.addEventListener("keydown", function (e) {
      e.stopPropagation();
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : ask.click(); }
    });
    ["keyup", "keypress"].forEach(function (t) { ta.addEventListener(t, function (e) { e.stopPropagation(); }); });
    clear.addEventListener("click", function () { thread = []; save(); render(); ta.focus(); });
    // the same conversation in another window of this page (a host that moves the box between its
    // windows): what was asked there is shown here too, as the browser says it changed
    window.addEventListener("storage", function (e) {
      if (e.key !== key) return;
      try { thread = JSON.parse(e.newValue || "[]") || []; } catch (x) { thread = []; }
      render();
    });
    // the list keeps to its newest answer whenever it changes size - a host that hid the box (a closed
    // card, a window it moved away from) and showed it again, a box resized - unless the reader has
    // scrolled up to an older one. (A list drawn while hidden cannot be scrolled at all.) Only the
    // READER's scrolling counts: the scroll this box makes itself is reported a frame later, by when a
    // box still being laid out has changed size again, and read then it looked like a scroll up.
    var userAt = 0, held = false;
    function touched() { userAt = Date.now(); }
    list.addEventListener("wheel", touched, {passive: true});
    list.addEventListener("touchmove", touched, {passive: true});
    list.addEventListener("pointerdown", function () { held = true; touched(); });
    window.addEventListener("pointerup", function () { held = false; });
    list.addEventListener("scroll", function () {
      if (!list.clientHeight || !(held || Date.now() - userAt < 1000)) return;
      stick = list.scrollTop + list.clientHeight >= list.scrollHeight - 8;
    });
    if (window.ResizeObserver) {
      new ResizeObserver(function () { if (stick) list.scrollTop = list.scrollHeight; }).observe(list);
    }
    render(); refreshStatus();
  }

  if (!document.getElementById("am-style")) {
    var st = document.createElement("style"); st.id = "am-style"; st.textContent = CSS;
    document.head.appendChild(st);
  }
  function mountAll() { Array.prototype.forEach.call(document.querySelectorAll("[data-ask-manuals]"), mount); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountAll); else mountAll();
  window.AskManuals = {mount: mount};
})();
"""


# ---------------------------------------------------------------------------------------------
# Standalone server and command line
# ---------------------------------------------------------------------------------------------

def make_handler(lib):
    class Handler(BaseHTTPRequestHandler):
        server_version = "ask_manuals/" + VERSION

        def _send(self, code, headers, data):
            self.send_response(code)
            for k, v in headers:
                self.send_header(k, v)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            self._send(*lib.http("GET", self.path))

        def do_POST(self):
            n = int(self.headers.get("Content-Length") or 0)
            if n > MAX_BODY:
                return self._send(*_json(413, {"error": "the request is too large"}))
            self._send(*lib.http("POST", self.path, self.rfile.read(n) if n else b""))

        def log_message(self, fmt, *args):
            pass
    return Handler


def serve(lib, port=None, open_browser=True):
    port = int(port or lib.cfg.get("port") or DEFAULTS["port"])
    srv = None
    for p in range(port, port + 20):
        try:
            srv = ThreadingHTTPServer(("127.0.0.1", p), make_handler(lib))
            break
        except OSError:
            continue
    if srv is None:
        raise SystemExit("no free port from %d to %d" % (port, port + 19))
    url = "http://127.0.0.1:%d/" % srv.server_address[1]
    print("Ask the manuals: %s  (Ctrl+C stops it)" % url)
    if open_browser:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


def print_index(lib, out=print):
    t0 = time.time()
    lib.refresh(force=True)
    s = lib.status()
    out("Indexed %d document(s), %d passages, in %.1f s  (index: %s)"
        % (len(s["documents"]), s["passages"], time.time() - t0, lib.db_path))
    for d in s["documents"]:
        out("  %-28s %4d passages  %s%s" % (d["title"], d["passages"], d["source"],
                                            "" if d["view"] == d["source"] else "  (opens %s)" % d["view"]))
    for rel, why in sorted(s["skipped"].items()):
        out("  skipped %s - %s" % (rel, why))
    if s["excluded"]:
        out("  %d file(s) left out by the settings' include/exclude" % s["excluded"])
    if lib.acronyms:
        out("  %d abbreviations learned (e.g. %s)" % (len(lib.acronyms), ", ".join(
            "%s = %s" % kv for kv in sorted(lib.acronyms.items())[:4])))


def _say(s):
    """print, in words a console that cannot show \u203a or a dash can still read"""
    try:
        s.encode(sys.stdout.encoding or "utf-8")
    except (UnicodeEncodeError, LookupError):
        s = s.replace("\u203a", ">").replace("\u2014", "-").replace("\u2013", "-")
    print(s)


def main(argv=None):
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(errors="replace")
        except Exception:                     # noqa: BLE001
            pass
    ap = argparse.ArgumentParser(description="Answer questions from the manuals in this folder, and nothing else.")
    ap.add_argument("--root", help="the folder of manuals (default: the folder this file is in)")
    ap.add_argument("--cache", help="where the index is kept (default: .ask_manuals beside the manuals)")
    ap.add_argument("--config", help="settings file (default: ask_manuals.json in the root)")
    ap.add_argument("--port", type=int)
    ap.add_argument("--no-browser", action="store_true")
    ap.add_argument("--index", action="store_true", help="(re)build the index and list what was read")
    ap.add_argument("--ask", metavar="QUESTION")
    ap.add_argument("--eval", metavar="FILE", help="score a question set (JSON)")
    ap.add_argument("-k", type=int, default=5, help="--eval: how deep a hit may be and still count")
    ap.add_argument("--verbose", action="store_true")
    a = ap.parse_args(argv)
    lib = Library(a.root, cache_dir=a.cache, config_path=a.config)
    if a.index:
        print_index(lib, out=_say)
        return 0
    if a.ask:
        _say(format_text(lib.answer(a.ask)))
        return 0
    if a.eval:
        with open(a.eval, encoding="utf-8") as f:
            items = json.load(f)
        r = run_eval(lib, items, k=a.k, verbose=a.verbose, out=_say)
        return 0 if r["recall"] >= 0.9 and r["gated"] == r["oos"] else 1
    lib.refresh(force=True)
    serve(lib, a.port, open_browser=not a.no_browser)
    return 0


if __name__ == "__main__":
    sys.exit(main())
