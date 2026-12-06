"""tests/ask_helper.py - THE HELPER: the manuals' question box on a second PC, in a browser window of its own, with
the model beside it (2026-12-05, MANUAL_ASSISTANT_PLAN.md section 18; the operator: "Yes, build it"). The program is
docs/ask_manuals.py --helper; the package that carries it to the other PC is tools/make_helper_package.py. This suite
runs the helper against folders of manuals it writes itself, a STUB model and a stub application, all in-process:

  1   the settings (ask_helper.json): none at all is no manuals, no applications, no model; each folder is named and
      given an id; a key the page does not edit is kept; each problem is refused in words - a folder with no path, an
      address that is not http(s), manuals an application names that are not set, two folders with one name, a model
      address that is not http(s), a bad port; a relative folder is beside the settings file;
  2   each folder is its own question box (/lib/<id>/): answered from its own manuals only, read by its own
      ask_manuals.json but NEVER its ask_manuals.local.json (another PC's), indexed in the helper's cache and never in
      the folder, all on the helper's one model; its page finds its own routes;
  3   a folder that goes away (a share whose PC is off): its index is kept and answers, the status says so, it comes
      back by itself, and a restart still answers from the index; one never read says why in words, as text; a walk
      that fails part-way drops nothing;
  4   the applications: each address is looked at with ONE GET and nothing else, side by side, no more often than every
      15 s; one that answers (its page title read), one that answers with an error, and one that does not (in words);
  5   the settings change ONLY from this PC: refused from another PC, refused unless JSON, refused for a Host that is
      not this PC's loopback name or an Origin of another site; saved whole and used at once; a bad one is refused in
      words and changes nothing; CHECK for a folder, an application and a model;
  6   served for real: the page and its script, a request from this PC is this PC's, the default address is this PC
      only; the page writes no HTML from what it is given;
  7   --check: a line for each thing the settings name; a model that is missing, one that writes its reasoning into
      its replies, and folders that cannot be read are FAILs; an application not answering is not;
  8   the command line: --helper --ask, --library, --check's exit code;
  9   the package: the program byte for byte, settings that pass the program's own checks, the manuals the program
      would read and their settings, the question set, CRLF batch files that run the helper, a guide that names each.

PROVEN BY MUTATION (2026-12-05): 26 mutants of the program, all caught, each on the check written for it - the helper's model not
given to a folder (2c), the index kept in the folder of manuals (2b), a folder out of reach not said (3), a walk that
failed part-way dropping documents (3g), a folder out of reach looked for at every question (3b) or one never reached
at every request (3h), a restart while a folder is away forgetting its index (3e), an application sent a body (4b),
looked at on every status (4c) or one by one (4d), an HTTP error counted as not answering (4), the settings changed
from another PC (5), by a form, under another name for this PC or from another site's page (5b), shown to another PC
or their file named to one (5), a key the page does not edit dropped (1b), an application's address not checked (1c),
a reason written into the page as HTML (3f), the page's script found at the root or one conversation for every folder
(2e), other PCs let in by default (6c), an application not answering a FAIL (7e), a model that writes its reasoning
passing (7d), no request counted as this PC's (6).

    python tests/ask_helper.py      # exit 0 = pass, 1 = fail   (stdlib only)

ASK_MANUALS_PY points the suite at another copy of the program (a mutation run).
"""
import contextlib
import http.client
import importlib.util
import io
import json
import os
import re
import shutil
import socket
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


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

APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
DOCS = os.path.join(APP, "docs")
PROGRAM = os.environ.get("ASK_MANUALS_PY") or os.path.join(DOCS, "ask_manuals.py")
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
    print(("  ok   " if ok else "  FAIL ") + name + ("   [%s]" % (detail,) if detail else ""))
    if not ok:
        fails += 1


TEMPS = []


def temp_dir():
    d = tempfile.mkdtemp(prefix="ask_helper_")
    TEMPS.append(d)
    return d


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


# ---- the stub model: an OpenAI-compatible server that answers like a small real one ------------------------------ #
# A reply is STUBM["write"](request body); it is streamed in 4-character pieces, at most max_tokens of them, and a cut
# is said as finish_reason "length" when STUBM["says_length"], else not at all (as a server that never says why).
STUBM = {"requests": [], "says_length": True, "models": ["stub:7b"], "think": False}


def model_reply(body):
    user = [m["content"] for m in body["messages"] if m["role"] == "user"][-1]
    if user.startswith("Reply with the one word"):
        return ("<think>The user wants one word.</think> " if STUBM["think"] else "") + "ready"
    if user.startswith("Count from 1"):
        return " ".join(str(i) for i in range(1, 201))
    m = re.search(r"(?:^|\n\n)\[1\] [^\n]*\n(.*?)(?=\n\n\[\d+\] |\n\nQuestion: )", user, re.S)
    if not m:
        return "NOT_IN_MANUALS"
    s = re.match(r"(.{20,300}?)[.!?](?:\s|$)", " ".join(m.group(1).split()))
    return (s.group(1) if s else m.group(1)[:120]) + " [1]."


class StubModel(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def log_message(self, *a):
        pass

    def do_GET(self):
        data = json.dumps({"object": "list", "data": [{"id": x} for x in STUBM["models"]]}).encode()
        self.send_response(200 if self.path.rstrip("/").endswith("/models") else 404)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode("utf-8"))
        STUBM["requests"].append(body)
        text = model_reply(body)
        pieces = [text[i:i + 4] for i in range(0, len(text), 4)] or [""]
        cut = len(pieces) > body.get("max_tokens", 400)
        pieces = pieces[:body.get("max_tokens", 400)]
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        for i, p in enumerate(pieces):
            why = None
            if i == len(pieces) - 1:
                why = ("length" if STUBM["says_length"] else None) if cut else "stop"
            d = {"choices": [{"index": 0, "delta": {"content": p}, "finish_reason": why}]}
            self.wfile.write(("data: %s\n\n" % json.dumps(d)).encode("utf-8"))
        self.wfile.write(b"data: [DONE]\n\n")


# ---- the stub application: records every request it is sent ---------------------------------------------------- #
APPLOG = []


class StubApp(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def log_message(self, *a):
        pass

    def _any(self):
        n = int(self.headers.get("Content-Length") or 0)
        APPLOG.append((self.command, self.path, self.rfile.read(n) if n else b""))
        if self.path.startswith("/slow"):
            time.sleep(1.0)
        code = 404 if self.path.startswith("/missing") else 200
        data = b"<html><head><title>Test &amp; Console</title></head><body>hi</body></html>"
        self.send_response(code)
        self.send_header("Content-Type", "text/html")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    do_GET = do_POST = do_PUT = do_DELETE = _any


def start(handler):
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


SM, SA = start(StubModel), start(StubApp)
MODEL_URL = "http://127.0.0.1:%d/v1" % SM.server_address[1]
APP_URL = "http://127.0.0.1:%d/" % SA.server_address[1]

# ---- the folders of manuals ------------------------------------------------------------------------------------- #
T = temp_dir()
FA, FB, FC = os.path.join(T, "pumps"), os.path.join(T, "boilers"), os.path.join(T, "fans")
write(os.path.join(FA, "pump-guide.md"),
      "# Pump guide\n\n## Starting the pump\n\nOpen the inlet valve fully before starting the pump. Press the green "
      "START button and hold it for two seconds. The pump primes itself within 30 s.\n\n## Stopping the pump\n\n"
      "Press STOP. Close the inlet valve once the impeller has stopped turning.\n")
write(os.path.join(FA, "draft-notes.md"), "# Draft\n\nUnchecked notes about the pump and the bilge.\n")
write(os.path.join(FA, "ask_manuals.json"), json.dumps({"title": "Pump folder", "exclude": ["draft*"]}))
write(os.path.join(FA, "ask_manuals.local.json"), json.dumps({"model": {"url": "http://127.0.0.1:9/v1",
                                                                         "chat": "another-pcs-model"}}))
write(os.path.join(FB, "boiler.md"),
      "# Boiler handbook\n\n## Lighting the boiler\n\nTurn the gas cock to PILOT and hold the igniter until the "
      "flame catches. Wait for the thermocouple to warm before letting go of the igniter.\n")
write(os.path.join(FC, "fan.md"), "# Fan notes\n\n## Cleaning the fan\n\nUnplug the fan before cleaning the blades.\n")
SETDIR = os.path.join(T, "helper")
SETTINGS = os.path.join(SETDIR, "ask_helper.json")
CACHE = os.path.join(T, "cache")
BASE_CFG = {"libraries": [{"name": "Pump manuals", "path": os.path.join("..", "pumps")},
                          {"name": "Boiler manuals", "path": FB}],
            "apps": [{"name": "Pump console", "url": APP_URL, "library": "Pump manuals"}],
            "model": {"url": MODEL_URL, "chat": "stub:7b", "timeout_s": 20},
            "port": 8799, "note": "kept as it is"}
write(SETTINGS, json.dumps(BASE_CFG))
PUMP_Q = "How do I start the pump?"

print("The helper (ask the manuals on a second PC):")

# ---- 1. the settings ---------------------------------------------------------------------------------------------- #
H0 = AM.Helper(os.path.join(temp_dir(), "none.json"), cache=os.path.join(T, "cache0"))
check("1. no settings file: no manuals, no applications and no model - every answer would be quoted",
      lambda: H0.cfg["libraries"] == [] and H0.cfg["apps"] == [] and not H0.model.on
      and H0.status()["libraries"] == [] and H0.status()["model"] is None, lambda: H0.cfg)
c1, p1 = AM.clean_helper_settings({"libraries": [{"name": "Pump manuals", "path": "a"}, {"name": "Pump-manuals!", "path": "b"},
                                                 {"id": "Bad Id", "name": "Other", "path": "c"}],
                                   "apps": [{"name": "A", "url": "http://pc-a:8791/", "library": "pump manuals"},
                                            {"name": "B", "url": "https://pc-b/", "library": "pump-manuals-2"}],
                                   "model": {"url": "", "timeout_s": 99}, "host": "0.0.0.0", "port": 8800, "x": [1]})
check("1b. each folder is given an id from its name, unique; an application names its manuals by name or id; a key the "
      "page does not edit (host, port, anything else) is kept",
      lambda: not p1 and [L["id"] for L in c1["libraries"]] == ["pump-manuals", "pump-manuals-2", "other"]
      and [a["library"] for a in c1["apps"]] == ["pump-manuals", "pump-manuals-2"]
      and c1["host"] == "0.0.0.0" and c1["port"] == 8800 and c1["x"] == [1] and c1["model"]["timeout_s"] == 99,
      lambda: "%s %s" % (p1, c1 and [(L["id"], L["name"]) for L in c1["libraries"]]))
BAD = [
    ({"libraries": [{"name": "No folder", "path": ""}]}, "need a name and a folder"),
    ({"apps": [{"name": "Ftp", "url": "ftp://pc-a/"}]}, "must start http:// or https://"),
    ({"apps": [{"name": "Script", "url": "javascript:alert(1)"}]}, "must start http:// or https://"),
    ({"apps": [{"name": "No host", "url": "http://"}]}, "must start http:// or https://"),
    ({"apps": [{"name": "Lost", "url": "http://pc-a/", "library": "nothing"}]}, "names manuals that are not set"),
    ({"libraries": [{"name": "Twin", "path": "a"}, {"name": "twin", "path": "b"}]}, "two folders of manuals are called"),
    ({"model": {"url": "file:///c:/x"}}, "model.url must start http:// or https://"),
    ({"port": 70000}, '"port" must be a number'),
    ({"host": ""}, '"host" must be an address'),
    ({"libraries": [{"name": "F%d" % i, "path": "p%d" % i} for i in range(21)]}, "at most 20 folders"),
    ([1, 2], "must be a JSON object"),
]
got1c = [(AM.clean_helper_settings(raw)[1], words) for raw, words in BAD]
check("1c. each problem is refused, in words: a folder with no path, an address that is not http(s) (ftp, javascript:, "
      "no PC), manuals that are not set, two folders with one name, a model address that is not http(s), a bad port or "
      "host, more than 20 folders, settings that are not an object",
      lambda: all(any(w in x for x in probs) for probs, w in got1c),
      lambda: [(w, probs) for probs, w in got1c if not any(w in x for x in probs)])
H = AM.Helper(SETTINGS, cache=CACHE)
os.environ["ASK_HELPER_TEST_DIR"] = T
VAR = "%ASK_HELPER_TEST_DIR%" if os.name == "nt" else "$ASK_HELPER_TEST_DIR"
check("1d. a relative folder is beside the settings file; ~ and environment variables are expanded",
      lambda: os.path.normcase(H.folder(os.path.join("..", "pumps"))) == os.path.normcase(FA)
      and os.path.normcase(H.folder("~")) == os.path.normcase(os.path.expanduser("~"))
      and os.path.normcase(H.folder(os.path.join(VAR, "pumps"))) == os.path.normcase(FA),
      lambda: (H.folder(os.path.join("..", "pumps")), H.folder(os.path.join(VAR, "pumps"))))

# ---- 2. each folder, its own question box -------------------------------------------------------------------------- #
LA, why_a = H.library("pump-manuals")
LB, why_b = H.library("boiler-manuals")
ra, rb = LA.answer(PUMP_Q, model=False), LB.answer(PUMP_Q, model=False)
check("2. each folder answers from its own manuals only: the pump question is answered by the pump folder and is not in "
      "the boiler folder's",
      lambda: ra["mode"] in ("quoted", "procedure") and "pump-guide" in json.dumps(ra["passages"])
      and rb["mode"] == "not_covered", lambda: "%s %s / %s" % (why_a, ra["mode"], rb["mode"]))
check("2b. the index is kept in the helper's cache, NEVER in the folder of manuals (which may be another PC's)",
      lambda: not os.path.exists(os.path.join(FA, AM.CACHE_NAME)) and not os.path.exists(os.path.join(FB, AM.CACHE_NAME))
      and os.path.normcase(LA.db_path).startswith(os.path.normcase(CACHE)),
      lambda: (LA.db_path, os.listdir(FA)))
check("2c. the folder's own ask_manuals.json is read (its draft is left out) but NOT its ask_manuals.local.json - "
      "that is the other PC's: the model is the helper's, and the name is the one the helper gave",
      lambda: sorted(d["source"] for d in LA.status()["documents"]) == ["pump-guide.md"]
      and LA.model.url == MODEL_URL and LA.model.chat == "stub:7b" and LA.cfg["title"] == "Pump manuals",
      lambda: (LA.model.url, LA.model.chat, [d["source"] for d in LA.status()["documents"]]))
check("2d. ONE model for every folder: the helper's", lambda: LA.model is H.model and LB.model is H.model)
code, hdrs, page = H.http_stream("GET", "/lib/pump-manuals/")
c301 = H.http_stream("GET", "/lib/pump-manuals")
cw = H.http_stream("GET", "/lib/pump-manuals/ask/widget.js")
cs = H.http_stream("GET", "/lib/boiler-manuals/ask/status")
check("2e. /lib/<id>/ is that folder's own page: its name, a script found BESIDE it (ask/widget.js, so its routes are "
      "/lib/<id>/ask...), its own conversation; without the slash it is sent to it; its status is its own",
      lambda: code == 200 and b"<title>Pump manuals</title>" in page and b'<script src="ask/widget.js">' in page
      and b'data-ask-manuals="ask_helper_pump-manuals"' in page and c301[0] == 301
      and dict(c301[1])["Location"] == "/lib/pump-manuals/" and cw[0] == 200 and b"data-ask-manuals" in cw[2]
      and json.loads(cs[2])["title"] == "Boiler manuals",
      lambda: (code, page[:300], c301[:2]))
la, raw_a = [], b""
c2f, h2f, chunks = H.http_stream("POST", "/lib/pump-manuals/ask", json.dumps({"q": PUMP_Q}).encode())
raw_a = chunks if isinstance(chunks, bytes) else b"".join(chunks)
fin2f = [json.loads(x) for x in raw_a.splitlines() if x.strip()][-1].get("final") or {}
docid = (fin2f.get("passages") or [{}])[0].get("doc_id", "")
cdoc = H.http_stream("GET", "/lib/pump-manuals/ask/doc/" + docid)
check("2f. a question to /lib/<id>/ask is answered from that folder, by the helper's model, and its source opens from "
      "/lib/<id>/ask/doc/<id>",
      lambda: c2f == 200 and fin2f.get("mode") in ("summarized", "quoted", "procedure") and "pump" in raw_a.decode().lower()
      and cdoc[0] == 200 and b"Starting the pump" in cdoc[2],
      lambda: "%s %s %s" % (c2f, fin2f.get("mode"), cdoc[0]))
c404 = H.http_stream("GET", "/lib/nothing-here/ask/status")
check("2g. manuals that are not set: 404, in words", lambda: c404[0] == 404 and "no manuals are called" in c404[2].decode())

# ---- 3. a folder that goes away ------------------------------------------------------------------------------------ #
AWAY = FB + "-away"
os.rename(FB, AWAY)
LB.refresh(force=True)
st3, r3 = LB.status(), LB.answer("How do I light the boiler?", model=False)
hs3 = [x for x in H.status()["libraries"] if x["id"] == "boiler-manuals"][0]
check("3. a folder that cannot be reached KEEPS its index and answers from it; the status says it cannot be reached",
      lambda: st3["reachable"] is False and len(st3["documents"]) == 1 and r3["mode"] != "not_covered"
      and hs3["reachable"] is False and hs3["documents"] == 1,
      lambda: "%s %d %s" % (st3["reachable"], len(st3["documents"]), r3["mode"]))
LB._checked -= 10                                            # as if the last look were ten seconds ago
c3b = LB._checked
LB.refresh()
check("3b. ...and it is not looked for again at every question (a share that is away can take many seconds to say so): "
      "not within %d s" % AM.AWAY_RECHECK_S, lambda: LB._checked == c3b and AM.AWAY_RECHECK_S >= 30)
check("3c. the question box says so, in words", lambda: "the folder cannot be reached now" in AM.WIDGET_JS)
os.rename(AWAY, FB)
LB.refresh(force=True)
check("3d. it comes back by itself", lambda: LB.status()["reachable"] is True and len(LB.status()["documents"]) == 1)
os.rename(FB, AWAY)
H2 = AM.Helper(SETTINGS, cache=CACHE)
LB2, why2 = H2.library("boiler-manuals")
r3e = LB2.answer("How do I light the boiler?", model=False) if LB2 else {}
check("3e. a helper STARTED while the folder is away answers from the index made of it last time, read by what the "
      "folder's settings said then",
      lambda: LB2 is not None and r3e.get("mode") != "not_covered" and LB2.status()["reachable"] is False,
      lambda: "%s %s" % (why2, r3e.get("mode")))
os.rename(AWAY, FB)
write(SETTINGS, json.dumps(dict(BASE_CFG, libraries=BASE_CFG["libraries"] + [{"name": "Far away",
                                                                              "path": os.path.join(T, "never<i>x")}])))
H3 = AM.Helper(SETTINGS, cache=CACHE)
far = [x for x in H3.cfg["libraries"] if x["name"].startswith("Far")][0]
L3, why3 = H3.library(far["id"])
c3f = H3.http_stream("GET", "/lib/%s/" % far["id"])
row3 = [x for x in H3.status()["libraries"] if x["id"] == far["id"]][0]
check("3f. a folder never read that cannot be reached: no library, the reason in words - on its page as TEXT, not HTML",
      lambda: L3 is None and "cannot be reached" in why3 and "has not been read before" in why3
      and c3f[0] == 200 and b"cannot be reached" in c3f[2] and row3["ok"] is False and "cannot be reached" in row3["error"]
      and b"never<i>" not in c3f[2] and b"never&lt;i&gt;x" in c3f[2], lambda: (why3, c3f[2][-200:]))
LATER = os.path.join(T, "later")
write(SETTINGS, json.dumps(dict(BASE_CFG, libraries=[{"name": "Later", "path": LATER}], apps=[])))
H4 = AM.Helper(SETTINGS, cache=CACHE)
first4 = H4.library("later")[0]
write(os.path.join(LATER, "later.md"), "# Later\n\n## Arriving late\n\nThe folder was shared after the helper started.\n")
soon4 = H4.library("later")[0]
H4._away["later"] = (H4._away["later"][0] - AM.AWAY_RECHECK_S - 1, H4._away["later"][1])
late4 = H4.library("later")[0]
check("3h. a folder that could not be reached is not looked for again at every request (each look at a share that is "
      "away can take many seconds), but is found once %d s have passed" % AM.AWAY_RECHECK_S,
      lambda: first4 is None and soon4 is None and late4 is not None, lambda: (first4, soon4, late4))
write(SETTINGS, json.dumps(BASE_CFG))
orig = LA.scan


def partial_walk():
    plan, sk, ex = orig()
    LA.scan_errors = [OSError("the share went away part-way")]
    return {}, sk, ex
LA.scan = partial_walk
LA.refresh(force=True)
kept = len(LA.status()["documents"])
LA.scan = orig
LA.refresh(force=True)
check("3g. a walk of the folder that fails part-way drops nothing it did not see", lambda: kept == 1, lambda: kept)

# ---- 4. the applications ------------------------------------------------------------------------------------------- #
APPLOG[:] = []
apps4 = H.apps(max_age=0)
H.cfg["apps"] = [{"name": "Up", "url": APP_URL, "library": ""},
                 {"name": "Missing", "url": APP_URL + "missing", "library": ""},
                 {"name": "Down", "url": "http://127.0.0.1:%d/" % free_port(), "library": ""}]
APPLOG[:] = []
a4 = {a["name"]: a for a in H.apps(max_age=0)}
check("4. an application that answers is 'answering', with its page's title; one that answers with an error still "
      "answers; one that does not says why in words",
      lambda: a4["Up"]["ok"] and a4["Up"]["code"] == 200 and a4["Up"]["title"] == "Test & Console"
      and a4["Missing"]["ok"] and a4["Missing"]["code"] == 404
      and not a4["Down"]["ok"] and "nothing is listening" in a4["Down"]["error"], lambda: a4)
check("4b. each address gets ONE GET and nothing else: no other method, no body, no other path",
      lambda: sorted(APPLOG) == sorted([("GET", "/", b""), ("GET", "/missing", b"")]), lambda: APPLOG)
APPLOG[:] = []
H.apps()
H.status()
check("4c. ...and is not looked at again within %d s" % AM.APP_RECHECK_S, lambda: APPLOG == [] and AM.APP_RECHECK_S >= 10,
      lambda: APPLOG)
H.cfg["apps"] = [{"name": "Slow %d" % i, "url": APP_URL + "slow%d" % i, "library": ""} for i in range(4)]
t0 = time.time()
a4d = H.apps(max_age=0)
t4d = time.time() - t0
check("4d. the addresses are looked at side by side: four that take a second each take about a second",
      lambda: all(a["ok"] for a in a4d) and t4d < 2.5, lambda: "%.1f s" % t4d)
H = AM.Helper(SETTINGS, cache=CACHE)

# ---- 5. the settings change only from this PC ---------------------------------------------------------------------- #
GOOD_H = {"Content-Type": "application/json", "Host": "127.0.0.1:8799", "Origin": "http://127.0.0.1:8799"}
NEW = dict(BASE_CFG, libraries=BASE_CFG["libraries"] + [{"name": "Fan notes", "path": FC}],
           model={"url": MODEL_URL, "chat": "stub:7b", "timeout_s": 21})
before = open(SETTINGS, "rb").read()


def post(path, obj, local=True, headers=None, raw=None):
    return H.http_stream("POST", path, raw if raw is not None else json.dumps(obj).encode(), local=local,
                         headers=GOOD_H if headers is None else headers)
r5a, g5a, s5a = post("/helper/settings", NEW, local=False), H.http_stream("GET", "/helper/settings", local=False), \
    json.loads(H.http_stream("GET", "/helper/status", local=False)[2])
check("5. from ANOTHER PC the settings are neither changed nor shown, and the status says they cannot be changed there "
      "(and does not name the file)",
      lambda: r5a[0] == 403 and g5a[0] == 403 and open(SETTINGS, "rb").read() == before
      and s5a["can_edit"] is False and "settings_file" not in s5a, lambda: (r5a[0], g5a[0], s5a.get("can_edit")))
REFUSALS = [
    ("not JSON (a form another site posts)", dict(GOOD_H, **{"Content-Type": "application/x-www-form-urlencoded"}), 415),
    ("text/plain", dict(GOOD_H, **{"Content-Type": "text/plain"}), 415),
    ("a Host that is not this PC's loopback name (a site whose name points here)", dict(GOOD_H, Host="evil.example:8799",
                                                                                      Origin="http://evil.example:8799"), 403),
    ("an Origin of another site", dict(GOOD_H, Origin="http://evil.example"), 403),
    ("an Origin of null", dict(GOOD_H, Origin="null"), 403),
]
got5b = [(label, post("/helper/settings", NEW, headers=hd)[0], want) for label, hd, want in REFUSALS]
check("5b. from this PC, still refused: " + "; ".join(x[0] for x in REFUSALS),
      lambda: all(c == w for _, c, w in got5b) and open(SETTINGS, "rb").read() == before,
      lambda: [(l, c) for l, c, w in got5b if c != w])
r5c = post("/helper/settings", NEW)
on_disk = json.load(open(SETTINGS, encoding="utf-8"))
LC, why5 = H.library("fan-notes")
check("5c. from this PC, through its page: saved WHOLE (an id for each folder, a key the page does not edit kept) and "
      "used at once - the new folder answers, on the new model settings",
      lambda: r5c[0] == 200 and [L["id"] for L in on_disk["libraries"]] == ["pump-manuals", "boiler-manuals", "fan-notes"]
      and on_disk["note"] == "kept as it is" and on_disk["port"] == 8799 and LC is not None
      and LC.answer("How do I clean the fan?", model=False)["mode"] != "not_covered" and H.model.timeout == 21
      and not os.path.exists(SETTINGS + ".tmp"), lambda: (r5c[0], r5c[2][:200], why5))
before = open(SETTINGS, "rb").read()
r5d = post("/helper/settings", dict(NEW, apps=[{"name": "x", "url": "ftp://x"}]))
r5d2 = post("/helper/settings", None, raw=b"not json")
check("5d. settings that fail a check are refused with the problem in words, and nothing changes",
      lambda: r5d[0] == 400 and "were not saved" in json.loads(r5d[2])["error"] and r5d2[0] == 400
      and open(SETTINGS, "rb").read() == before and len(H.cfg["libraries"]) == 3, lambda: r5d[2][:200])
f5 = json.loads(post("/helper/check-folder", {"path": os.path.join("..", "pumps")})[2])
f5x = json.loads(post("/helper/check-folder", {"path": os.path.join(T, "nowhere")})[2])
f5r = post("/helper/check-folder", {"path": FA}, local=False)
check("5e. CHECK a folder: which files it would read, by the folder's own settings (the draft left out), without "
      "indexing it; one that is not there, in words; and not from another PC",
      lambda: f5["ok"] and f5["documents"] == ["pump-guide.md"] and f5["excluded"] == 1 and not f5x["ok"]
      and "no folder can be reached" in f5x["error"] and f5r[0] == 403, lambda: (f5, f5x))
a5 = json.loads(post("/helper/check-app", {"url": APP_URL})[2])
a5x = post("/helper/check-app", {"url": "file:///c:/windows"})
m5 = json.loads(post("/helper/check-model", {"url": MODEL_URL, "chat": "stub:7b"})[2])
m5x = json.loads(post("/helper/check-model", {"url": MODEL_URL, "chat": "missing:1b"})[2])
check("5f. CHECK an application (only an http(s) address is looked at) and a model (which models it has, and whether "
      "the one named is among them)",
      lambda: a5["ok"] and a5["code"] == 200 and a5x[0] == 400 and m5["ok"] and m5["has_it"] and m5["models"] == ["stub:7b"]
      and m5x["ok"] and m5x["has_it"] is False, lambda: (a5, a5x[0], m5, m5x))

# ---- 6. served for real -------------------------------------------------------------------------------------------- #
SRV = ThreadingHTTPServer(("127.0.0.1", 0), AM.make_handler(H))
SRV.daemon_threads = True
threading.Thread(target=SRV.serve_forever, daemon=True).start()
PORT = SRV.server_address[1]


def fetch(method, path, body=None, headers=None):
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=20)
    c.request(method, path, body=body, headers=headers or {})
    r = c.getresponse()
    data = r.read()
    c.close()
    return r.status, r.getheader("Content-Type") or "", data
g6, g6js, g6s = fetch("GET", "/"), fetch("GET", "/helper/helper.js"), fetch("GET", "/helper/status")
check("6. served: the page, its script as JavaScript, and a request from this PC counted as this PC's",
      lambda: g6[0] == 200 and b"<h1>HELPER</h1>" in g6[2] and g6js[0] == 200 and "javascript" in g6js[1]
      and json.loads(g6s[2])["can_edit"] is True, lambda: (g6[0], g6js[1], g6s[2][:120]))
p6 = fetch("POST", "/helper/settings", json.dumps(NEW).encode(), {"Content-Type": "application/json"})
check("6b. a change from this PC through the real server (its own Host header) is saved", lambda: p6[0] == 200,
      lambda: p6[:2])
port6 = free_port()
S6 = AM.make_server(H, port6)
check("6c. the default address is THIS PC ONLY (127.0.0.1); another PC is let in only when asked for",
      lambda: S6.server_address[0] == "127.0.0.1" and S6.server_address[1] == port6, lambda: S6.server_address)
S6.server_close()
check("6d. the page writes no HTML from what it is given: no innerHTML, outerHTML, insertAdjacentHTML, document.write "
      "or eval in its script, and no script in the page but its own",
      lambda: not re.search(r"innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(", AM.HELPER_JS)
      and AM.HELPER_PAGE.count("<script") == 1 and '<script src="/helper/helper.js">' in AM.HELPER_PAGE)

# ---- 7. --check ---------------------------------------------------------------------------------------------------- #
write(SETTINGS, json.dumps(BASE_CFG))


def run_check(question=None):
    buf = []
    h = AM.Helper(SETTINGS, cache=CACHE)
    n = AM.run_check(h, question, out=buf.append)
    return n, "\n".join(buf)
n7, out7 = run_check(PUMP_Q)
check("7. --check: Python, full-text search, the model and its test replies, each folder, the test question and each "
      "application, a line each - and no FAIL when all is there",
      lambda: n7 == 0 and "All checks passed." in out7 and "ok    the model server at %s answers; it has stub:7b" % MODEL_URL
      in out7 and 'manuals "Pump manuals"' in out7 and 'manuals "Boiler manuals"' in out7 and "test question" in out7
      and 'application "Pump console"' in out7 and "Python 3." in out7, lambda: out7)
check("7b. ...including whether a reply cut off at its token limit is known to be cut off - the server saying so",
      lambda: "known to be cut off (the server says so)" in out7, lambda: out7)
STUBM["says_length"] = False
n7c, out7c = run_check()
STUBM["says_length"] = True
check("7c. ...or, from a server that never says so, by counting its tokens", lambda: n7c == 0
      and "the server does not say so, but its 12 tokens were counted" in out7c, lambda: out7c)
write(SETTINGS, json.dumps(dict(BASE_CFG, model={"url": MODEL_URL, "chat": "qwen-missing:7b"})))
n7d, out7d = run_check()
STUBM["think"] = True
write(SETTINGS, json.dumps(BASE_CFG))
n7e, out7e = run_check()
STUBM["think"] = False
check("7d. a model the server does not have is a FAIL that names it; so is one that writes its reasoning into its "
      "replies (the checks would refuse every summary)",
      lambda: n7d == 1 and 'the model "qwen-missing:7b" is not among them' in out7d
      and n7e == 1 and "writes its reasoning into its replies" in out7e, lambda: out7d[-300:] + " || " + out7e[-300:])
write(SETTINGS, json.dumps(dict(BASE_CFG, apps=[{"name": "Gone", "url": "http://127.0.0.1:%d/" % free_port()}],
                                libraries=BASE_CFG["libraries"] + [{"name": "Never", "path": os.path.join(T, "never")}])))
n7f, out7f = run_check()
check("7e. a folder that cannot be read is a FAIL; an application not answering is NOT (it is worth knowing, and it is "
      "what a console that listens only on its own PC looks like)",
      lambda: n7f == 1 and 'FAIL  manuals "Never"' in out7f and '--    application "Gone"' in out7f, lambda: out7f)
write(SETTINGS, json.dumps(BASE_CFG))

# ---- 8. the command line ------------------------------------------------------------------------------------------- #


def main(*argv):
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        try:
            code = AM.main(list(argv))
        except SystemExit as e:
            code = e.code
    return code, buf.getvalue()
os.environ["LOCALAPPDATA_SAVED"] = os.environ.get("LOCALAPPDATA", "")
os.environ["LOCALAPPDATA"] = os.path.join(T, "appdata")     # the command line's helper keeps its cache here
c8, o8 = main("--helper", "--settings", SETTINGS, "--ask", "How do I light the boiler?", "--library", "Boiler manuals",
              "--no-model")
c8b, o8b = main("--helper", "--settings", SETTINGS, "--ask", "How do I light the boiler?", "--no-model")
c8c, o8c = main("--settings", SETTINGS, "--check")
os.environ["LOCALAPPDATA"] = os.environ.pop("LOCALAPPDATA_SAVED")
check("8. --helper --ask answers from the folder --library names (by its name), and from the first without it; "
      "--check exits 0 when all is well",
      lambda: c8 == 0 and "PILOT" in o8 and c8b == 0 and "NOT IN THE MANUALS" in o8b and c8c == 0
      and "All checks passed." in o8c, lambda: (c8, o8[:200], c8b, o8b[:120], c8c, o8c[-200:]))

# ---- 9. the package ------------------------------------------------------------------------------------------------ #
pspec = importlib.util.spec_from_file_location("make_helper_package", os.path.join(APP, "tools", "make_helper_package.py"))
PKG = importlib.util.module_from_spec(pspec)
pspec.loader.exec_module(PKG)
PKG.PROGRAM = PROGRAM                                         # a mutation run packs the copy under test
OUT = os.path.join(temp_dir(), "asv-helper")
with contextlib.redirect_stdout(io.StringIO()):
    files = PKG.build(OUT, "PC-A", date="2026-12-05", zip_too=False)


def pread(rel, mode="rb"):
    with open(os.path.join(OUT, *rel.split("/")), mode) as f:
        return f.read()
pcfg = json.loads(pread("ask_helper.json").decode("utf-8"))
ccfg, cprob = AM.clean_helper_settings(pcfg)
check("9. the package carries the program BYTE FOR BYTE, and settings that pass its own checks: the manuals PC A "
      "shares, the console on PC A for those manuals, a local model, this PC only",
      lambda: pread("ask_manuals.py") == open(PROGRAM, "rb").read() and not cprob
      and ccfg["libraries"][0]["path"] == "\\\\PC-A\\" + PKG.SHARE and ccfg["apps"][0]["url"] == "http://PC-A:8791/"
      and ccfg["apps"][0]["library"] == ccfg["libraries"][0]["id"] and ccfg["model"]["url"] == "http://127.0.0.1:11434/v1"
      and ccfg["model"]["chat"] and ccfg.get("host") == "127.0.0.1", lambda: (cprob, ccfg))
want_docs = AM.scan_folder(DOCS, AM._load_config(DOCS, local=False))[0]
got_docs = AM.scan_folder(os.path.join(OUT, "manuals"), AM._load_config(os.path.join(OUT, "manuals"), local=False))[0]
check("9b. ...a copy of the manuals the program reads from docs/, with their settings, so the copy is read the same way "
      "(and nothing else of docs/: no review, no one-page, no local settings)",
      lambda: want_docs == got_docs and len(got_docs) == 4
      and sorted(os.listdir(os.path.join(OUT, "manuals"))) == sorted(
          {p["source"] for p in want_docs.values()} | {p["view"] for p in want_docs.values()} | {"ask_manuals.json"}),
      lambda: sorted(os.listdir(os.path.join(OUT, "manuals"))))
check("9c. ...and the question set, to measure the model on the other PC",
      lambda: pread("questions/ask_manuals_eval.json") == open(os.path.join(APP, "tests", "fixtures",
                                                                            "ask_manuals_eval.json"), "rb").read())
bats = {n: pread(n) for n in ("start_helper.bat", "check_helper.bat", "measure_helper.bat")}
check("9d. its batch files are CRLF throughout (cmd.exe mishandles a label on an LF line) and each runs the program as "
      "the helper; check asks a question, measure scores the question set and keeps the results",
      lambda: all(b.count(b"\n") == b.count(b"\r\n") and b"ask_manuals.py --helper" in b for b in bats.values())
      and b"--check \"" in bats["check_helper.bat"]
      and b"--eval questions\\ask_manuals_eval.json --answers --save measure_results.json" in bats["measure_helper.bat"],
      lambda: {n: (b.count(b"\n"), b.count(b"\r\n")) for n, b in bats.items()})
guide = pread("HELPER_SETUP.txt").decode("ascii")
check("9e. the guide names PC A and its share, each batch file, and the model the settings name; nothing is left "
      "unfilled; PACKAGE.txt holds each file's SHA-256",
      lambda: "\\\\PC-A\\" + PKG.SHARE in guide and all(n in guide for n in bats) and ccfg["model"]["chat"] in guide
      and not re.search(r"\{[A-Z]+\}", guide) and "share_manuals.ps1" in guide
      and all(rel in pread("PACKAGE.txt").decode() for rel in files if rel != PKG.MARK), lambda: guide[:200])
with contextlib.redirect_stdout(io.StringIO()):
    try:
        os.makedirs(os.path.join(temp_dir(), "busy"), exist_ok=True)
        busy = os.path.join(TEMPS[-1], "busy")
        write(os.path.join(busy, "keep.txt"), "mine")
        PKG.build(busy, "PC-A", zip_too=False)
        refused = False
    except SystemExit:
        refused = True
check("9f. it will not build over a folder that is not one of its own packages",
      lambda: refused and os.path.isfile(os.path.join(busy, "keep.txt")))

# ---- tidy up ------------------------------------------------------------------------------------------------------- #
for s in (SRV, SM, SA):
    try:
        s.shutdown()
        s.server_close()
    except Exception:                                         # noqa: BLE001
        pass
for h in (H, H0, H2, H3):
    for _f, lib in list(h._libs.values()):
        try:
            lib.db.close()
        except Exception:                                     # noqa: BLE001
            pass
for d in TEMPS:
    shutil.rmtree(d, ignore_errors=True)

print("\n%s" % ("all %d checks passed" % ran if not fails else "%d CHECK(S) FAILED" % fails))
sys.exit(1 if fails else 0)
