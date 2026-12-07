"""tests/ask_manuals.py - ASK THE MANUALS, phase 1 (Andy, 2026-12-04: "define how to implement a local chat-bot to
read and interpret manuals ... The chat-bot or RAG will generate response ONLY from the manuals in the folder or
subfolders it resides"; "Start phase 1"). The program is docs/ask_manuals.py; the design is MANUAL_ASSISTANT_PLAN.md.

Phase 1 answers by QUOTING the manuals - nothing is generated - so what this suite guards is that the right words are
found, kept whole, and never mixed with anything else:

  1-5.  the console's docs/ folder reads as its four documents (the one-page Quick Start, the reviews and the deck
        left out by docs/ask_manuals.json), with heading paths, no table of contents, and NO LIST OR TABLE ROW EVER
        SPLIT across passages - a procedure quoted in two halves is a procedure with a missing step. The lists and
        rows are found by THIS suite's own reading of the .docx, not the program's, so a broken reader cannot vouch
        for itself;
  6-8.  the question set (tests/fixtures/ask_manuals_eval.json): at least 90% of the in-scope questions find an
        expected section in the top 5 and are answered; EVERY out-of-scope question is stopped by the gate; a "how
        do I" over a list is quoted as a procedure, word for word;
  9-12. a folder it is dropped into: copies of one document read once (the PDF is the copy a link opens), a changed
        manual is read again on the next question and a deleted one is gone, an unreadable file is reported and
        does not stop the rest, a PDF with no reader is reported with the reason;
  13-16. the edges: a question never reaches FTS5 as syntax, a document opens by its INDEX ID and never by a path,
        an oversized or malformed request is refused, and the widget writes text, never HTML;
  17.   the program names no application - it is meant for any folder.

    python tests/ask_manuals.py      # exit 0 = pass, 1 = fail   (stdlib only)

ASK_MANUALS_PY points the suite at another copy of the program (a mutation run).
"""
import importlib.util
import json
import os
import re
import shutil
import sys
import tempfile
import time
import zipfile
import xml.etree.ElementTree as ET


# A throw outside a check would end the process with no FAIL line, which a mutation run reads as SURVIVED. Report it
# instead, in this suite's own format (tests/turn_geometry.js 30 holds every suite to this).
def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(errors="replace")
    except Exception:                                         # noqa: BLE001
        pass

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DOCS = os.path.join(APP, "docs")
PROGRAM = os.environ.get("ASK_MANUALS_PY") or os.path.join(DOCS, "ask_manuals.py")
EVAL = os.path.join(APP, "tests", "fixtures", "ask_manuals_eval.json")
spec = importlib.util.spec_from_file_location("ask_manuals_under_test", PROGRAM)
AM = importlib.util.module_from_spec(spec)
spec.loader.exec_module(AM)

fails = 0
ran = 0


def check(name, cond, detail=""):
    global fails, ran
    ran += 1
    try:
        ok = bool(cond()) if callable(cond) else bool(cond)
        if callable(detail):
            detail = detail()
    except Exception as e:                                    # noqa: BLE001
        ok = False
        detail = "THREW %s: %s" % (type(e).__name__, e)
    print(("  ok   " if ok else "  FAIL ") + name + ("   [%s]" % detail if detail else ""))
    if not ok:
        fails += 1


TEMPS = []


def temp_dir():
    d = tempfile.mkdtemp(prefix="ask_manuals_")
    TEMPS.append(d)
    return d


def squash(s):
    return re.sub(r"\s+", "", s or "")


print("Ask the manuals (phase 1: quoting):")

# ---- the console's own folder ---------------------------------------------------------------------------------- #
t0 = time.time()
LIB = AM.Library(DOCS, cache_dir=temp_dir(), local=False)   # this machine's model is not under test here
LIB.refresh(force=True)
cold_s = time.time() - t0
STATUS = LIB.status()
TITLES = sorted(d["title"] for d in STATUS["documents"])
WANT = ["Development guide", "Operations manual", "Quick Start", "Technical manual"]

check("1. docs/ reads as its four documents, the one-page Quick Start, the reviews and the deck left out by the "
      "settings, each opening its PDF",
      lambda: TITLES == WANT
      and all(d["view"].endswith(".pdf") and d["source"].endswith(".docx") for d in STATUS["documents"])
      and any("one-page" in x for x in LIB.excluded)
      and not any("review-" in d["source"] for d in STATUS["documents"]),
      lambda: "%s; %d passages; read cold in %.1f s" % (", ".join(TITLES), STATUS["passages"], cold_s))

PASSAGES = {}
for _id, _doc, _path, _heads, _text in LIB.db.execute("SELECT id, doc_id, path, headings, text FROM passages"):
    PASSAGES.setdefault(_doc, []).append({"path": _path, "headings": json.loads(_heads), "text": _text,
                                          "sq": squash(_text)})

check("2. a passage keeps its heading path (document > chapter > section)",
      lambda: any(p["path"] == "Operations manual › 13 Contingencies › 13.1 The link drops mid-run"
                  for p in PASSAGES.get("asv-simulator-operations-manual", [])),
      "Operations manual > 13 Contingencies > 13.1 The link drops mid-run")

check("3. the written-out table of contents is not read as content",
      lambda: not any("Contents" in p["headings"] for ps in PASSAGES.values() for p in ps))

# THIS SUITE'S OWN READING of each .docx: the runs of list paragraphs (w:numPr) and the tables, at the top level of the
# body, outside the Contents heading - with the paragraph just before each list.
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def docx_lists_and_tables(path):
    body = ET.fromstring(zipfile.ZipFile(path).read("word/document.xml")).find(W + "body")
    lists, tables, run, lead, in_toc = [], [], [], "", False
    for c in body:
        if c.tag == W + "p":
            st = c.find("%spPr/%spStyle" % (W, W))
            style = st.get(W + "val") if st is not None else ""
            text = "".join(t.text or "" for t in c.iter(W + "t")).strip()
            if style.startswith("Heading"):
                if run:
                    lists.append((lead, run))
                run, lead, in_toc = [], "", text.strip() == "Contents"
                continue
            if in_toc:
                continue
            if c.find("%spPr/%snumPr" % (W, W)) is not None and text:
                run.append(text)
            elif text:
                if run:
                    lists.append((lead, run))
                    run = []
                lead = text
        elif c.tag == W + "tbl":
            if run:
                lists.append((lead, run))
                run = []
            lead = ""
            if not in_toc:
                tables.append([["".join(t.text or "" for t in tc.iter(W + "t")) for tc in tr.findall(W + "tc")]
                               for tr in c.findall(W + "tr")])
    if run:
        lists.append((lead, run))
    return lists, tables


split_lists, split_rows, colon_apart, n_lists, n_rows = [], [], [], 0, 0
for d in STATUS["documents"]:
    lists, tables = docx_lists_and_tables(os.path.join(DOCS, d["source"]))
    ps = PASSAGES.get(d["doc_id"], [])
    for lead, items in lists:
        if sum(len(x.split()) for x in items) > AM.LIST_SPLIT:
            continue                                          # allowed to split at its items
        n_lists += 1
        home = [p for p in ps if all(squash(x) in p["sq"] for x in items)]
        if not home:
            split_lists.append("%s: %s" % (d["title"], items[0][:50]))
        elif lead.endswith(":") and not any(squash(lead) in p["sq"] for p in home):
            colon_apart.append("%s: %s" % (d["title"], lead[:50]))
    for rows in tables:
        for r in rows[1:] if len(rows) > 1 else rows:
            cells = [squash(x) for x in r if squash(x)]
            if not cells:
                continue
            n_rows += 1
            if not any(all(c in p["sq"] for c in cells) for p in ps):
                split_rows.append("%s: %s" % (d["title"], cells[0][:40]))

check("4. NO LIST AND NO TABLE ROW IS SPLIT across passages (a procedure quoted in two halves loses a step)",
      # (the floors only prove the reading found them: 40 lists and 460 rows on 2026-12-04)
      lambda: n_lists >= 30 and n_rows >= 300 and not split_lists and not split_rows,
      lambda: ("%d lists and %d table rows, each whole in one passage" % (n_lists, n_rows))
      if not (split_lists or split_rows) else "split: " + "; ".join((split_lists + split_rows)[:4]))

check("5. a paragraph ending in a colon stays with the list it introduces",
      lambda: not colon_apart, lambda: "; ".join(colon_apart[:4]) or "every lead-in is beside its list")

# ---- the question set ------------------------------------------------------------------------------------------- #
ITEMS = json.load(open(EVAL, encoding="utf-8"))
quiet = []
EV = AM.run_eval(LIB, ITEMS, k=5, out=quiet.append)
missed = [r["q"] for r in EV["rows"] if not r["ok"] and r["expect"] != "NOT_IN_MANUALS"]
leaked = [r["q"] for r in EV["rows"] if not r["ok"] and r["expect"] == "NOT_IN_MANUALS"]

check("6. at least 90% of the in-scope questions find an expected section in the top 5 and are answered",
      lambda: EV["inscope"] >= 30 and EV["recall"] >= 0.90,
      lambda: "%d of %d (%.0f%%); not: %s" % (EV["found"], EV["inscope"], 100 * EV["recall"], "; ".join(missed)))

crowded = []
for it in ITEMS:
    secs = [(h["doc_id"], h["sec"]) for h in LIB.search(it["q"], k=8)]
    if len(secs) != len(set(secs)):
        crowded.append(it["q"])
check("6b. every result is a DIFFERENT section, so one long section (the technical manual's table of regression "
      "suites, 38% of all the text) cannot fill the list",
      lambda: not crowded, lambda: "; ".join(crowded[:3]) or "%d questions, no section twice" % len(ITEMS))

check("7. EVERY out-of-scope question is stopped by the gate: nothing is quoted as if it answered it",
      lambda: EV["oos"] >= 10 and EV["gated"] == EV["oos"],
      lambda: "%d of %d stopped%s" % (EV["gated"], EV["oos"], (" - passed: " + "; ".join(leaked)) if leaked else ""))

R = LIB.answer("How do I draw a survey pattern?")
# Two lists answer it: the Quick Start's three clicks (4.1) and the Operations manual's numbered procedure (9.1).
# Whichever ranks first must be quoted whole, word for word, in order.
_lists = [run for doc, lead_end in (("asv-simulator-quick-start", "three times:"),
                                    ("asv-simulator-operations-manual", "On the Path planning card:"))
          for lead, run in docx_lists_and_tables(os.path.join(DOCS, doc + ".docx"))[0]
          if lead.endswith(lead_end) and len(run) >= 3 and any("corner" in x.lower() for x in run)]


def _quoted_in_order(text, items):
    at = [squash(text).find(squash(x)) for x in items]
    return all(i >= 0 for i in at) and at == sorted(at)


check("8. a how-question over a list is answered as a PROCEDURE: the steps quoted word for word, in order",
      lambda: R["mode"] == "procedure" and len(_lists) == 2 and bool(R["passages"])
      and any(_quoted_in_order(R["passages"][0]["text"], items) for items in _lists),
      lambda: "%s: %s" % (R["mode"], R["passages"][0]["path"] if R["passages"] else "none"))


# ---- a folder it is dropped into -------------------------------------------------------------------------------- #
F = temp_dir()


def write(rel, text, mode="w"):
    p = os.path.join(F, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, mode, **({"encoding": "utf-8"} if "b" not in mode else {})) as f:
        f.write(text)
    return p


write("guide.md", "# Pump guide\n\n## Bilge pump\n\nThe bilge pump runs every hour while the float switch is up.\n")
write("guide.txt", "The bilge pump runs every hour.\n")
write("guide.pdf", b"%PDF-1.4 not really a pdf\n", "wb")
write("sub/notes.md", "# Notes\n\n## Mooring\n\nUse two spring lines when mooring alongside.\n")
write("broken.docx", b"this is not a zip file", "wb")
write("lonely.pdf", b"%PDF-1.4\n", "wb")
FL = AM.Library(F, cache_dir=temp_dir(), config={"recheck_s": 0})
FL.refresh(force=True)
FS = FL.status()
docs9 = {d["doc_id"]: d for d in FS["documents"]}

check("9. copies of one document are read ONCE (the .md over the .txt), the PDF is the copy a link opens, a subfolder "
      "is read",
      lambda: set(docs9) == {"guide", "sub/notes"} and docs9["guide"]["source"] == "guide.md"
      and docs9["guide"]["view"] == "guide.pdf" and FS["skipped"].get("guide.txt", "").startswith("a copy of"),
      lambda: "%s; skipped %s" % (sorted(docs9), sorted(FS["skipped"])))

check("10. an unreadable file is reported and does not stop the rest; a PDF with no reader says why",
      lambda: FS["skipped"].get("broken.docx", "").startswith("unreadable")
      and (AM.HAVE_PYPDF or "pypdf" in FS["skipped"].get("lonely.pdf", "")),
      lambda: "broken.docx: %s | lonely.pdf: %s" % (FS["skipped"].get("broken.docx"), FS["skipped"].get("lonely.pdf")))

a1 = FL.answer("When does the bilge pump run?")["mode"]
time.sleep(0.05)
write("guide.md", "# Pump guide\n\n## Ballast valve\n\nThe ballast valve opens when the trim is down by the bow.\n")
_st = os.stat(os.path.join(F, "guide.md"))
os.utime(os.path.join(F, "guide.md"), (_st.st_atime, _st.st_mtime + 5))
a2 = FL.answer("When does the ballast valve open?")["mode"]
a3 = FL.answer("When does the bilge pump run?")["mode"]
os.remove(os.path.join(F, "sub", "notes.md"))
a4 = FL.answer("How many spring lines for mooring alongside?")["mode"]
check("11. a changed manual is read again on the next question, and a deleted one is gone",
      lambda: a1 == "quoted" and a2 == "quoted" and a3 == "not_covered" and a4 == "not_covered"
      and {d["doc_id"] for d in FL.status()["documents"]} == {"guide"},
      lambda: "before %s, changed %s, old text %s, deleted %s" % (a1, a2, a3, a4))

check("12. a manual's own words stay data: the folder's text is the only source (a fresh folder knows nothing else)",
      lambda: FL.answer("What happens if the link drops during a run?")["mode"] == "not_covered")

# ---- the edges -------------------------------------------------------------------------------------------------- #
nasty = ['"', '""', "NEAR(stop link)", "heading:stop", "-stop", "a AND OR NOT b", "stop*", "^start", "(((", "'",
         "{heading text} : x", "x OR", "\u0000", "e-stop \"keep-out\" (RTH)",
         "Why won't it arm?", "What's the o'clock rule?", "rock'n'roll"]      # an apostrophe INSIDE a word
threw = []
for q in nasty:
    try:
        LIB.answer(q)
    except Exception as e:                                    # noqa: BLE001
        threw.append("%r: %s" % (q, e))
check("13. a question never reaches FTS5 as syntax: quotes, NEAR, column filters, operators and stars are just words",
      lambda: not threw, lambda: "; ".join(threw[:3]) or "%d awkward questions answered without error" % len(nasty))

ops = next(d for d in STATUS["documents"] if d["title"] == "Operations manual")
c1, h1, b1 = LIB.http("GET", ops["open"])
pdf = open(os.path.join(DOCS, ops["view"]), "rb").read()
refused = [p for p in ("/ask/doc/..%2F..%2Fasv_console.py", "/ask/doc/../asv_console.py", "/ask/doc/" + ops["view"],
                       "/ask/doc/C%3A%5CWindows%5Cwin.ini", "/ask/doc/", "/ask/doc/%2Fetc%2Fpasswd")
           if LIB.http("GET", p)[0] != 404]
check("14. a document opens by its INDEX ID - the PDF, inline - and never by a path or a file name from the browser",
      lambda: c1 == 200 and dict(h1)["Content-Type"] == "application/pdf" and b1 == pdf and not refused,
      lambda: "%s -> %d %s, %d bytes; served when it must not be: %s" % (ops["open"], c1, dict(h1).get("Content-Type"),
                                                                         len(b1), refused or "none"))

codes = {
    "long": LIB.http("POST", "/ask", json.dumps({"q": "x" * (AM.MAX_QUESTION + 1)}).encode())[0],
    "not json": LIB.http("POST", "/ask", b"q=hello")[0],
    "empty": LIB.http("POST", "/ask", json.dumps({"q": "   "}).encode())[0],
    "huge body": LIB.http("POST", "/ask", b" " * (AM.MAX_BODY + 1))[0],
}
c5, h5, b5 = LIB.http("POST", "/ask", json.dumps({"q": "How do I stop the vessel?", "history": ["x"]}).encode())
lines = [json.loads(x) for x in b5.decode("utf-8").splitlines() if x.strip()]
check("15. a question over the limit, a body that is not JSON, an empty question and an oversized body are refused; a "
      "good one streams its sources, then its answer",
      lambda: codes == {"long": 400, "not json": 400, "empty": 400, "huge body": 413} and c5 == 200
      and "sources" in lines[0] and lines[-1]["final"]["mode"] in ("quoted", "procedure"),
      lambda: "%s; good: %d, %s" % (codes, c5, [list(x)[0] for x in lines]))

JS = AM.WIDGET_JS
check("16. the widget writes TEXT, never HTML (nothing from a manual is parsed as markup), and keeps its keys",
      lambda: not re.search(r"innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(", JS)
      and "stopPropagation" in JS and "textContent" in JS)

SRC = open(PROGRAM, encoding="utf-8").read()
check("17. the program names no application: it is meant for any folder of manuals",
      lambda: not re.search(r"\basv\b|simulator|vessel", SRC, re.I),
      lambda: (re.search(r".{20}(\basv\b|simulator|vessel).{20}", SRC, re.I) or [None])[0] or "generic")

# ---- tidy up ---------------------------------------------------------------------------------------------------- #
for lib in (LIB, FL):
    try:
        lib.db.close()
    except Exception:                                         # noqa: BLE001
        pass
for d in TEMPS:
    shutil.rmtree(d, ignore_errors=True)

print("\n%s" % ("all %d checks passed" % ran if not fails else "%d CHECK(S) FAILED" % fails))
sys.exit(1 if fails else 0)
