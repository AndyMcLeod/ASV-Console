"""tests/ask_card.py - THE ASK CARD: the manuals' question box in the console (2026-12-04, phase 2 of
MANUAL_ASSISTANT_PLAN.md; the operator: "I'd create the UI in a separate card in the controls browser").

docs/ask_manuals.py (tests/ask_manuals.py) answers from the manuals by quoting them. The console LOADS it from docs/ at
start-up (asv_console.load_ask) and answers /ask* through it; the page's Ask card mounts the program's own widget. This
holds the joins:

  1-6   a console of its own: it says at start-up that it is answering from docs; it serves the widget and the status
        (the four documents); it answers a how-question as a procedure, word for word, and an off-topic one as not in the
        manuals - for a known tab that does NOT supervise as for one that does (a question commands nothing); it opens a
        document by its index id and never by a path; and a QUESTION IS NOT A COMMAND: the session record has the refused
        Start sent beside it, and no /ask;
  7-9   in process: a POST /ask not labeled JSON is refused 415 and one over ASK_MAX_BODY 413, unread; with the program
        missing or failing to load the console still loads, says why, and the card says it in words instead of a box;
  9b-9d (phase 3, a model summarizes) an answer is STREAMED through the console: each line written and flushed before the
        next is made, no Content-Length, the connection closed after; a reader who closes the card ends it quietly; the
        start-up line says whether a model summarizes, and where;
  10-13 the page: the card is LOCAL - not in UI_BRIDGED and inside no bridged container, so it is never mirrored from the
        chart and its keys and clicks are never relayed there - and a CARD there (UI_CARD_TITLES, RESIZABLE_CARDS, hidden
        on the chart while the controls window holds the cards); its ASK buttons sit outside every bridged container;
        open or closed is one localStorage key both windows follow;
  14-16 a QUESTION TYPED IN THE BOX NEVER ACTS AS A CONSOLE COMMAND: the widget keeps its keys to itself; every key
        handler the page has is accounted for, each scoped to its own fields or standing aside for a text field; the
        controls window relays only what is inside UI_BRIDGED.

PROVEN BY MUTATION (2026-12-04): 13 mutants, all caught, each on the check written for it - in the page (ASV_HTML): the card added to
UI_BRIDGED (10), the window keydown's text-field guard removed (15), a new document-wide shortcut (15), the card left
showing on the split chart (11), the controls ASK moved into the bridged column (12), the storage follow removed (13), the
relay acting on every click (16), rc.ids widened to any field (15); in the widget (ASK_MANUALS_PY): the box's keydown not
stopped (14); in the console: /ask sent down the command path (3, 4, 6), the JSON label not asked (7), the unavailable
widget a 503 like the rest (9), a broken program stopping the console (8, by crashing the suite).

    python tests/ask_card.py      # exit 0 = pass, 1 = fail   (stdlib only)
"""
import io
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from html.parser import HTMLParser


# A throw outside a check would end the process with no FAIL line, which a mutation run reads as SURVIVED. Report it
# instead, in this suite's own format (tests/turn_geometry.js 30 holds every suite to this).
def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(APP, "tests", "lib"))
from console_state import ConsoleState                      # noqa: E402
import asv_console as A                                      # noqa: E402

# ASV_HTML / ASK_MANUALS_PY point this at a sidecar copy for a mutation run
PAGE_PATH = os.environ.get("ASV_HTML") or os.path.join(APP, "static", "asv.html")
H = open(PAGE_PATH, encoding="utf-8").read()
ASK_PY = os.environ.get("ASK_MANUALS_PY") or os.path.join(APP, "docs", "ask_manuals.py")
WIDGET_SRC = open(ASK_PY, encoding="utf-8").read()

fails = 0
ran = 0


def check(name, cond, detail=""):
    global fails, ran
    ran += 1
    try:
        ok = bool(cond()) if callable(cond) else bool(cond)
        if callable(detail):
            detail = detail()
    except Exception as e:
        ok = False
        detail = "THREW %s: %s" % (type(e).__name__, e)
    print(("  ok   " if ok else "  FAIL ") + name + ("   [%s]" % detail if detail else ""))
    if not ok:
        fails += 1


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def get(port, path):
    try:
        with urllib.request.urlopen("http://127.0.0.1:%d%s" % (port, path), timeout=30) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


def post_raw(port, path, body, client="tab-A", ctype="application/json"):
    data = body if isinstance(body, bytes) else json.dumps(body).encode("utf-8")
    req = urllib.request.Request("http://127.0.0.1:%d%s" % (port, path), data=data, method="POST",
                                 headers={"Content-Type": ctype, "X-ASV-Client": client})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


def ask(port, q, client="tab-A"):
    """-> (status, content type, [the NDJSON lines as objects])"""
    code, hdr, raw = post_raw(port, "/ask", {"q": q}, client=client)
    lines = [json.loads(x) for x in raw.decode("utf-8").splitlines() if x.strip()]
    return code, hdr.get("Content-Type", ""), lines


def records(path):
    out = []
    try:
        with open(path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line:
                    try:
                        out.append(json.loads(line))
                    except ValueError:
                        pass
    except OSError:
        pass
    return out


print("The Ask card - the manuals' question box in the console:")

# ---- 1-6. a console of its own ---------------------------------------------------------------------------------- #
STATE = ConsoleState()
LOG_DIR = STATE.path("logs")
port = free_port()
srvlog = tempfile.TemporaryFile(mode="w+", encoding="utf-8")
NO_AIS = ["--ais", "http://127.0.0.1:1"]             # a closed port: never the operator's own AIS service
proc = subprocess.Popen([sys.executable, "-u", "asv_console.py", "--sim", "--browser", "none", "--port", str(port),
                         "--no-ais-service", "--no-tide-window", "--no-weather-window", *NO_AIS, *STATE.args()],
                        cwd=APP, stdout=srvlog, stderr=subprocess.STDOUT,
                        env=dict(os.environ, ASK_MANUALS_LOCAL="0"))   # never this machine's own model
try:
    up = False
    for _ in range(80):
        try:
            if get(port, "/api/state")[0] == 200:
                up = True
                break
        except Exception:
            pass
        time.sleep(0.5)
    srvlog.seek(0)
    banner = srvlog.read()
    check("1. a console comes up on its own port and says, among what it prints at start-up, that Ask the manuals is "
          "answering from docs",
          lambda: up and "Ask the manuals: answering from docs" in banner,
          lambda: (re.search(r"Ask the manuals:[^\n]*", banner) or [None])[0] if up else "no console")
    if not up:
        raise SystemExit(1)

    cw, hw, bw = get(port, "/ask/widget.js")
    cs, _, bs = get(port, "/ask/status")
    st = json.loads(bs.decode("utf-8")) if cs == 200 else {}
    titles = sorted(d["title"] for d in st.get("documents", []))
    check("2. GET /ask/widget.js is the program's own widget, as JavaScript; GET /ask/status names the four documents it "
          "reads, and their passages",
          lambda: cw == 200 and hw.get("Content-Type", "").startswith("text/javascript") and b"data-ask-manuals" in bw
                  and titles == ["Development guide", "Operations manual", "Quick Start", "Technical manual"]
                  and st.get("passages", 0) > 300,
          lambda: "%d %s %d bytes | %d %s, %s passages" % (cw, hw.get("Content-Type"), len(bw), cs, titles,
                                                           st.get("passages")))

    c3, t3, l3 = ask(port, "How do I draw a survey pattern?")
    fin3 = (l3[-1].get("final") or {}) if l3 else {}
    check("3. POST /ask answers as the program does: newline-delimited JSON, the sources first and the answer last - a "
          "how-question over a list quoted as a PROCEDURE, word for word, under its heading path",
          lambda: c3 == 200 and t3.startswith("application/x-ndjson") and "sources" in l3[0]
                  and fin3.get("mode") == "procedure" and fin3["passages"][0]["doc"] in titles
                  and fin3["passages"][0]["path"].startswith(fin3["passages"][0]["doc"] + " › ")
                  and fin3["passages"][0]["has_list"] and fin3["passages"][0]["open"].startswith("/ask/doc/"),
          lambda: "%d %s, %d lines, mode %s, %s" % (c3, t3, len(l3), fin3.get("mode"),
                                                    ascii((fin3.get("passages") or [{}])[0].get("path"))))

    post_raw(port, "/api/supervisor", {"op": "report"}, client="tab-A")    # tab-A known, and supervising
    post_raw(port, "/api/supervisor", {"op": "report"}, client="tab-B")    # tab-B known, NOT supervising
    c4, _, l4 = ask(port, "What is the boiling point of water?", client="tab-B")
    fin4 = (l4[-1].get("final") or {}) if l4 else {}
    check("4. A QUESTION COMMANDS NOTHING, so a known tab that does NOT supervise is answered like the one that does - "
          "here an off-topic question, answered NOT IN THE MANUALS",
          lambda: c4 == 200 and fin4.get("mode") == "not_covered",
          lambda: "%d mode %s" % (c4, fin4.get("mode")))

    doc_id = fin3["passages"][0]["doc_id"] if fin3.get("passages") else "asv-simulator-operations-manual"
    c5, h5, b5 = get(port, "/ask/doc/" + doc_id)
    c5b, _, b5b = get(port, "/ask/doc/..%2F..%2Fasv_console.py")
    c5c, _, _ = get(port, "/ask/doc/asv-simulator-operations-manual.pdf")
    check("5. A CITATION OPENS ITS DOCUMENT BY THE INDEX'S ID: the PDF, inline; a path, or a file name, is a 404",
          lambda: c5 == 200 and h5.get("Content-Type") == "application/pdf" and b5[:5] == b"%PDF-"
                  and h5.get("Content-Disposition", "").startswith("inline") and c5b == 404 and c5c == 404,
          lambda: "%d %s %r | path %d | file name %d" % (c5, h5.get("Content-Type"), b5[:5], c5b, c5c))

    c6, _, _ = post_raw(port, "/api/cmd/start", {}, client="tab-A")     # refused (not armed) - and recorded
    files = sorted(f for f in (os.listdir(LOG_DIR) if os.path.isdir(LOG_DIR) else [])
                   if f.startswith("asv_") and f.endswith(".jsonl"))
    spath = os.path.join(LOG_DIR, files[-1]) if files else None
    cmds = []
    for _ in range(40):
        cmds = [r.get("path") for r in records(spath) if r.get("kind") == "command"] if spath else []
        if "/api/cmd/start" in cmds:
            break
        time.sleep(0.25)
    check("6. A QUESTION IS NOT A COMMAND: the session record holds the refused Start sent after the questions, and no "
          "/ask - the record is of what was commanded",
          lambda: "/api/cmd/start" in cmds and not any(str(p).startswith("/ask") for p in cmds),
          lambda: "start answered %d; commands recorded %s" % (c6, sorted(set(map(str, cmds)))))
finally:
    proc.kill()
    proc.wait(timeout=10)


# ---- 7-9. in process ---------------------------------------------------------------------------------------------- #
class FakeHandler:
    """What _serve_ask and _ask_post write through."""
    def __init__(self, headers=None, body=b""):
        self.headers = headers or {}
        self.rfile = io.BytesIO(body)
        self.wfile = io.BytesIO()
        self.sent, self.code, self.hdrs = None, None, []
        self.close_connection = False

    def _send(self, code, body, ctype="application/json"):
        self.sent = (code, body if isinstance(body, str) else body.decode("utf-8"), ctype)

    def send_response(self, code):
        self.code = code

    def send_header(self, k, v):
        self.hdrs.append((k, v))

    def end_headers(self):
        pass

    _serve_ask = A.Handler._serve_ask


f415 = FakeHandler({"Content-Type": "text/plain", "Content-Length": "20"}, b'{"q": "how do I arm"}')
A.Handler._ask_post(f415)
f413 = FakeHandler({"Content-Type": "application/json", "Content-Length": str(A.ASK_MAX_BODY + 1)}, b"")
A.Handler._ask_post(f413)
check("7. POST /ask is held to the console's rule for a POST - not labeled JSON, refused 415 (a page elsewhere cannot "
      "make a browser ask it) - and a body over ASK_MAX_BODY is refused 413 unread, the connection closed behind it",
      lambda: f415.sent[0] == 415 and "JSON" in f415.sent[1] and f413.sent[0] == 413
              and f413.close_connection and f413.rfile.tell() == 0,
      lambda: json.dumps([f415.sent and f415.sent[:2], f413.sent and f413.sent[:2], f413.close_connection]))

saved = dict(A.ASK)
tmp = tempfile.mkdtemp(prefix="asv_ask_")
try:
    none = A.load_ask(os.path.join(tmp, "ask_manuals.py"), index=False)
    why_missing = A.ASK["why"]
    bad = os.path.join(tmp, "broken_ask.py")
    with open(bad, "w", encoding="utf-8") as fh:
        fh.write("raise RuntimeError('a broken copy')\n")
    none2 = A.load_ask(bad, index=False)
    why_broken = A.ASK["why"]
    fw = FakeHandler()
    fw._serve_ask("GET", "/ask/widget.js")
    fs = FakeHandler()
    fs._serve_ask("GET", "/ask/status")
    fq = FakeHandler()
    fq._serve_ask("POST", "/ask", b'{"q": "x"}')
    real = A.load_ask(ASK_PY, index=False)
finally:
    A.ASK.clear()
    A.ASK.update(saved)
    shutil.rmtree(tmp, ignore_errors=True)
check("8. WITHOUT THE PROGRAM THE CONSOLE STILL LOADS, AND SAYS WHY: a file not on disk and one that raises as it loads "
      "each leave no library and a reason in words (the second naming its error); the real file loads, over docs/",
      lambda: none is None and "not on this console's disk" in why_missing
              and none2 is None and "RuntimeError: a broken copy" in why_broken
              and real is not None and os.path.normcase(real.root) == os.path.normcase(os.path.dirname(os.path.abspath(ASK_PY))),
      lambda: "%r | %r | %s" % (why_missing, why_broken, real and real.root))
check("9. ... and the card says it in words instead of a question box: /ask/widget.js is a script that writes the reason "
      "as TEXT into the card, and the status and a question are a 503 that says it",
      lambda: fw.sent[0] == 200 and fw.sent[2].startswith("text/javascript") and "textContent=m" in fw.sent[1]
              and "RuntimeError: a broken copy" in fw.sent[1] and "innerHTML" not in fw.sent[1]
              and fs.sent[0] == 503 and "not available on this console" in fs.sent[1]
              and fq.sent[0] == 503,
      lambda: json.dumps([fw.sent and fw.sent[0], fs.sent, fq.sent and fq.sent[0]]))


# ---- 9b-9d. phase 3: an answer is streamed through the console ------------------------------------------------------ #
class LogWire:
    """A wfile that logs each write and flush - and, if told to, fails like a reader who closed the card."""
    def __init__(self, log, fail_at=None):
        self.log, self.fail_at, self.writes = log, fail_at, 0

    def write(self, b):
        self.writes += 1
        if self.fail_at and self.writes >= self.fail_at:
            raise ConnectionAbortedError("the reader went away")
        self.log.append(("write", b))

    def flush(self):
        self.log.append(("flush",))


class StreamLib:
    """A stand-in for the program: POST /ask answers with lines made one at a time, as a model writes."""
    def __init__(self, log):
        self.log = log
        self.model = type("M", (), {"on": True, "where": lambda self: "http://127.0.0.1:1/v1"})()

    def http_stream(self, method, path, body=b""):
        def lines():
            for i, part in enumerate((b'{"sources": []}\n', b'{"progress": {"words": 3}}\n', b'{"final": {}}\n')):
                self.log.append(("made", i))
                yield part
        return 200, [("Content-Type", "application/x-ndjson; charset=utf-8")], lines()


saved = dict(A.ASK)
try:
    slog = []
    A.ASK.update({"lib": StreamLib(slog), "why": ""})
    fstream = FakeHandler()
    fstream.wfile = LogWire(slog)
    fstream._serve_ask("POST", "/ask", b'{"q": "x"}')
    dlog = []
    A.ASK["lib"] = StreamLib(dlog)
    fgone = FakeHandler()
    fgone.wfile = LogWire(dlog, fail_at=2)
    gone_threw = None
    try:
        fgone._serve_ask("POST", "/ask", b'{"q": "x"}')
    except Exception as e:                                    # noqa: BLE001
        gone_threw = "%s: %s" % (type(e).__name__, e)
    words_on = A.ask_model_words(A.ASK["lib"])
    words_off = A.ask_model_words(type("L", (), {"model": type("M", (), {"on": False})()})())
finally:
    A.ASK.clear()
    A.ASK.update(saved)
made_at = [i for i, e in enumerate(slog) if e[0] == "made"]
flush_at = [i for i, e in enumerate(slog) if e[0] == "flush"]
check("9b. an answer is STREAMED through the console: each line is written and flushed before the next is made (the card "
      "shows the sources while a model is still writing), with no Content-Length and the connection closed after",
      lambda: fstream.code == 200 and len(made_at) == 3 and len(flush_at) == 3
              and all(made_at[i] < flush_at[i] < made_at[i + 1] for i in range(2))
              and not any(k.lower() == "content-length" for k, _ in fstream.hdrs)
              and ("Connection", "close") in fstream.hdrs and fstream.close_connection,
      lambda: "%s | %s" % ([e[0] for e in slog], fstream.hdrs))
check("9c. a reader who closes the card mid-answer ends the stream quietly - no traceback, nothing more made for nobody",
      lambda: gone_threw is None and len([e for e in dlog if e[0] == "made"]) <= 2, lambda: gone_threw or dlog)
check("9d. the start-up line says whether a model summarizes, and where, or that answers are quoted",
      lambda: "summarizing with the model at http://127.0.0.1:1/v1" in words_on and "quoting only" in words_off,
      lambda: "%r | %r" % (words_on, words_off))


# ---- 10-13. the page ------------------------------------------------------------------------------------------------ #
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}


class Ancestry(HTMLParser):
    """Each element of interest -> the ids and classes of the elements it sits inside."""
    def __init__(self, want):
        super().__init__(convert_charrefs=True)
        self.want, self.stack, self.found = want, [], {}

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        me = {"tag": tag, "id": a.get("id") or "", "cls": (a.get("class") or "").split()}
        if me["id"] in self.want:
            self.found[me["id"]] = [("#" + x["id"]) if x["id"] else "" for x in self.stack] \
                + ["." + c for x in self.stack for c in x["cls"]]
        if tag not in VOID:
            self.stack.append(me)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID and self.stack and self.stack[-1]["tag"] == tag:
            self.stack.pop()

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i]["tag"] == tag:
                del self.stack[i:]
                return


def decl(name):
    i = H.index("const " + name)
    return H[i:H.index(";", i)]


bridged = re.findall(r'"([.#][A-Za-z0-9_-]+)"', decl("UI_BRIDGED"))
titled = re.findall(r'"([.#][A-Za-z0-9_-]+)"\s*:', decl("UI_CARD_TITLES"))
resizable = re.findall(r'sel:"(#[A-Za-z0-9_]+)"', H[H.index("const RESIZABLE_CARDS"):H.index("function loadCardSizes")])
anc = Ancestry({"askCard", "askBtn", "askCtl", "askBody"})
anc.feed(H)
inside = {k: sorted(x for x in v if x and x in bridged) for k, v in anc.found.items()}
check("10. THE CARD IS LOCAL: #askCard is not in UI_BRIDGED and sits inside no bridged container - never mirrored from the "
      "chart, its keys and clicks never relayed there - and it holds the widget's mount, keyed asv_ask_thread",
      lambda: "#askCard" not in bridged and set(anc.found) >= {"askCard", "askBody"} and not inside["askCard"]
              and re.search(r'<div id="askBody" data-ask-manuals="asv_ask_thread"', H)
              and H.index('id="askBody"') > H.index('id="askCard"'),
      lambda: "bridged %s; askCard inside %s" % ("#askCard" in bridged, inside.get("askCard")))
CSS = H[H.index('const s = document.createElement("style"); s.textContent ='):]
CSS = CSS[:CSS.index("document.head.appendChild(s);")]
check("11. ... and a CARD like the others: wrapped in the controls window (UI_CARD_TITLES), resizable and draggable on the "
      "chart, hidden on the chart while the controls window holds the cards (ui-split) - and the page loads the widget",
      lambda: "#askCard" in titled and "#askCard" in resizable
              and re.search(r'makeDraggablePanel\(\$\("#askCard"\), \$\("#askCardHead"\)', H)
              and "body.ui-split #askCard" in CSS
              and '<script src="/ask/widget.js"></script>' in H,
      lambda: "titled %s, resizable %s, split-hidden %s" % ("#askCard" in titled, "#askCard" in resizable,
                                                             "body.ui-split #askCard" in CSS))
check("12. ITS TWO ASK BUTTONS ARE THEIR WINDOWS' OWN: the command bar's (the chart window) and the controls window's sit "
      "inside no bridged container, so a press opens the card where it is pressed rather than being relayed",
      lambda: {"askBtn", "askCtl"} <= set(anc.found) and not inside["askBtn"] and not inside["askCtl"]
              and ".cmdbar" in anc.found["askBtn"] and "#askCtl" not in bridged,
      lambda: "askBtn inside %s; askCtl inside %s" % (inside.get("askBtn"), inside.get("askCtl")))
APPLY = H[H.index("function askApply()"):H.index("askApply();\n", H.index("function askApply()"))]
check("13. OPEN OR CLOSED IS ONE localStorage KEY both windows follow: both buttons and the card's x set it, and a change "
      "made in the other window is applied here (the storage event)",
      lambda: 'const ASK_OPEN_KEY = "asv_ask_open_v1"' in H and "lsSet(ASK_OPEN_KEY" in H
              and '$("#askBtn").onclick = () => askSet(!askOpen())' in H
              and '$("#askCtl").onclick = () => askSet(!askOpen())' in H
              and "askSet(false)" in H[H.index('$("#askClose")'):H.index('$("#askClose")') + 120]
              and re.search(r'addEventListener\("storage", e => \{ if\(e\.key === ASK_OPEN_KEY\) askApply\(\); \}\)', H)
              and "showPanel" in APPLY and "syncUICards()" in APPLY,
      "")


# ---- 14-16. a question typed in the box never acts as a console command --------------------------------------------- #
WIDGET = WIDGET_SRC[WIDGET_SRC.index('WIDGET_JS = r"""'):]
check("14. THE BOX KEEPS ITS KEYS: the widget's textarea stops every key event (keydown, keyup, keypress) going on to the "
      "page around it, and Enter sends the question",
      lambda: re.search(r'ta\.addEventListener\("keydown", function \(e\) \{\s*e\.stopPropagation\(\);', WIDGET)
              and re.search(r'\["keyup", "keypress"\]\.forEach\(function \(t\) \{ ta\.addEventListener\(t, function '
                            r'\(e\) \{ e\.stopPropagation\(\); \}\); \}\)', WIDGET),
      "")

# Every key handler the page and its modules have, each accounted for. A new one fails this until it is added here -
# with the reason it cannot act on a question being typed.
KNOWN = [
    # the AIS range field's own Enter
    (r'el\.addEventListener\("keydown", e=>\{ if\(e\.key==="Enter"\)\{ e\.preventDefault\(\); setAisRange\(el\.value\); \} \}\);',
     "the AIS range field's own"),
    # the chart's Escape and Delete: the FIELD GUARD first
    (r'window\.addEventListener\("keydown", e=>\{\s*const t = e\.target;(?:\s*//[^\n]*)*\s*if\(t && /\^\(INPUT\|SELECT\|TEXTAREA\)\$/\.test\(t\.tagName\)\) return;',
     "Escape / Delete on the chart: stands aside for a text field"),
    # Arrival / Approach's Enter, on those two fields
    (r'el\.addEventListener\("blur", rc\.left\); el\.addEventListener\("keydown", rc\.key\);',
     "the radii fields' own (rc.ids)"),
    # the controls window's relay of those two fields' Enter
    (r'document\.addEventListener\("keydown", rc\.key, true\);',
     "the controls window's relay: rc.key acts only on rc.ids"),
    # the busy wheel's press: the FIELD GUARD first, and a press commands nothing (it puts the wheel up)
    (r'document\.addEventListener\("keydown", \(e\) => \{\s*const t = e\.target;\s*'
     r'if\(t && \(/\^\(INPUT\|SELECT\|TEXTAREA\)\$/\.test\(t\.tagName\) \|\| t\.isContentEditable\)\) return;',
     "the busy wheel's press (busyStart): stands aside for a text field"),
]
srcs = [("static/asv.html", H)]
JS_DIR = os.path.join(APP, "static", "js")
for fn in sorted(os.listdir(JS_DIR)):
    if fn.endswith(".js"):
        srcs.append(("static/js/" + fn, open(os.path.join(JS_DIR, fn), encoding="utf-8").read()))
found, unknown = [], []
for name, src in srcs:
    for m in re.finditer(r'addEventListener\(\s*["\'](keydown|keyup|keypress)["\']|\.onkey(?:down|up|press)\s*=', src):
        line_start = src.rfind("\n", 0, m.start()) + 1
        here = src[line_start:line_start + 600]
        hit = next((why for pat, why in KNOWN if re.match(r"\s*" + pat, here)), None)
        (found if hit else unknown).append((name, src.count("\n", 0, m.start()) + 1, hit))
RC = H[H.index("function retypeCommits(commit){"):H.index("\nif(UIROLE !== \"controls\"){", H.index("function retypeCommits(commit){"))]
check("15. EVERY KEY HANDLER THE PAGE HAS IS ACCOUNTED FOR, and none can act on a question being typed: each is scoped to "
      "its own fields, or stands aside for a text field - and rc.key, which the controls window lays over the whole page, "
      "acts only on Arrival m and Approach m",
      lambda: not unknown and len(found) == len(KNOWN)
              and 'const ids = ["c_arrival", "c_approach"]' in RC
              and re.search(r'if\(e\.key !== "Enter" \|\| !el \|\| !keyed\.has\(el\.id\)\) return;', RC)
              and re.search(r'if\(!e\.isTrusted \|\| !el \|\| !ids\.includes\(el\.id\)\) return;', RC),
      lambda: "%d accounted for; NOT: %s" % (len(found), ["%s:%d" % (n, ln) for n, ln, _ in unknown]))
SPLIT = H[H.index("function setupUISplit(){"):H.index("} else {                                            // main = single source of truth")]
check("16. THE CONTROLS WINDOW RELAYS ONLY WHAT IS INSIDE UI_BRIDGED: an edit and a click outside every bridged container "
      "- the Ask card's - are left to the window they happen in",
      lambda: "const sel = UI_BRIDGED.join(\",\");" in H
              and re.search(r'if\(!el\.id \|\| !el\.closest \|\| !el\.closest\(sel\)\) return;', SPLIT)
              and re.search(r'if\(!el \|\| !el\.closest\(sel\)\) return;', SPLIT),
      "")

print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails else ("\nall checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
