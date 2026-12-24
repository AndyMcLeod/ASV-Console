"""notices.py - THE COAST GUARD'S LOCAL NOTICE TO MARINERS, as the console reads it for the Notices to Mariners card (notices.py, the
console's /api/notices). Hermetic: NAVCEN is never asked - the module reads a network that is a function, and the console
a file:// folder this suite writes; nothing is written outside a temp folder.

WHAT IT HOLDS THE SOURCE TO (Andy, 2026-12-02: "In the Alert card add a subsection for relevant Notice to Mariners
warnings based on location and time of survey" ... "During the transit and the survey, the ASV may reach into an area of a
new Notice. Make sure that is available" ... "In the Alert Card create a short summary of the Notice and then an HTML
link to the source"):
  1  the layers read: every one the index names, 1..counter, but the buoys and the corrections (an aid back on station is
     no warning) and a layer the module cannot name;
  2  a notice as the card shows it: its category and type, its dates in seconds, its district's source link (District 8
     by river or Gulf; a district NAVCEN pages none for, the map), its geometry rounded; a SHORT SUMMARY - the category
     path, the dates line, the position lines and a heading in capitals left out, a bridge led by its name, an aid by
     its name, Light List number and status or action - cut at SUMMARY_MAX; no geometry or no id, no notice;
  3  NEW: the first read is the baseline (nothing new); a notice appearing after it is first seen at that read; one that
     leaves is forgotten; the record survives a restart (the cache), and a console reading 'off' serves nothing;
  4  a failed read is said and tried again after 1, 2, 4, then every 8 minutes - not before; a file that fails keeps its
     last notices and is counted (`partial`); a read is started only when the copy is older than asked, or forced;
  5  the answer: the notices whose box meets the box asked, each once;
  6  THE CONSOLE: /api/notices answers from a file:// source, starts its read behind the answer, keeps its copy in the
     state folder and nowhere beside the program, refuses a bad box or freshness; a console started 'off' (every suite's,
     tests/lib/console_state.py) reads nothing and serves nothing.
"""
import json
import os
import pathlib
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))
import notices as N                                     # noqa: E402
from console_state import ConsoleState                 # noqa: E402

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
        detail = "threw %s: %s" % (type(e).__name__, e)
    print(("  ok   " if ok else "  FAIL ") + name + ("   [" + str(detail) + "]" if detail else ""))
    if not ok:
        fails += 1


TMP = tempfile.mkdtemp(prefix="asv_notices_")


# ── the features, as NAVCEN writes them ───────────────────────────────────────────────────────────────────────────────
def poly(uid, box, **props):
    w, s, e, n = box
    p = {"MSI_UID": str(uid), "ATU": "1", "MSI_GROUP": "General", "SUB_CATEGORY": "Hazards To Navigation",
         "TYPE": "Obstructions", "WATERWAY_NAME": "Piscataqua River", "BEGIN_DATE": "1796000000000",
         "END_DATE": "1797000000000", "CREATE_DATE": "1795000000000", "MRN": "urn:mrn:iala:wwy:us:navIV:dis1:x",
         "DESCRIPTION": "General/Hazards To Navigation/Obstructions\n\nFrom: 2026-12-01 To: 2026-12-15\n\nLocation:\n"
                        "43-04-00.000N/070-42-00.000W\n\nA mooring has been deployed in the channel. Mariners are "
                        "advised to keep clear."}
    p.update(props)
    return {"type": "Feature", "properties": p,
            "geometry": {"type": "Polygon", "coordinates": [[[w, s], [e, s], [e, n], [w, n], [w, s]]]}}


def point(uid, lon, lat, **props):
    p = {"MSI_UID": str(uid), "ATU": "1", "NAME": "Test Ledge Buoy 3", "LLNR": "1234", "DISCREP_STATUS": "OFF STA/TRLB",
         "WATERWAY_NAME": "Portsmouth Harbor", "BEGIN_DATE": "1796000000000", "END_DATE": None}
    p.update(props)
    return {"type": "Feature", "properties": p, "geometry": {"type": "Point", "coordinates": [lon, lat]}}


def fc(*feats):
    return json.dumps({"type": "FeatureCollection", "features": list(feats)}).encode()


# ── 1. the layers read ────────────────────────────────────────────────────────────────────────────────────────────────
IDX = {"hazNavPoly_": {"counter": 2, "timestamp": 1}, "discFedAid_": {"counter": 1}, "discFedAidCor_": {"counter": 1},
       "buoys_": {"counter": 3}, "mystery_": {"counter": 1}, "bridge_": {"counter": 999}, "safeZone_": "junk"}
files = N.layer_files(IDX)
check("1. the layers read: every one the index names, 1..counter - not the buoys, not the corrections (an aid reported "
      "back on station), not a layer it cannot name, a counter capped at 50, a malformed entry skipped",
      lambda: files[:2] == ["bridge_1", "bridge_2"] and len([f for f in files if f.startswith("bridge_")]) == 50
              and "hazNavPoly_1" in files and "hazNavPoly_2" in files and "discFedAid_1" in files
              and not any(f.startswith(("buoys_", "discFedAidCor_", "mystery_", "safeZone_")) for f in files),
      lambda: "%d files: %s ..." % (len(files), files[:3]))
check("1b. a layer's words: its key with the file number and the geometry suffix taken off",
      lambda: N.layer_key("hazNavPoly_1") == "hazNav" and N.layer_key("marConLine_") == "marCon"
              and N.layer_key("discFedAid_3") == "discFedAid" and N.CATEGORY[N.layer_key("safeZonePoly_2")] == "Safety zone")

# ── 2. a notice as the card shows it ──────────────────────────────────────────────────────────────────────────────────
g = N.normalize("hazNavPoly_1", poly(77, [-70.71, 43.06, -70.70, 43.07]))
check("2. a hazard: its id, category and type, the waterway, its district, its dates in SECONDS, its area rounded, its box",
      lambda: g["id"] == "hazNav:77" and g["cat"] == "Hazard to navigation" and g["kind"] == "Obstructions"
              and g["waterway"] == "Piscataqua River" and g["district"] == 1 and g["begin"] == 1796000000.0
              and g["end"] == 1797000000.0 and g["created"] == 1795000000.0 and g["geom"]["t"] == "pg"
              and g["geom"]["parts"][0][0] == [-70.71, 43.06] and g["bbox"] == [-70.71, 43.06, -70.7, 43.07],
      lambda: {k: g[k] for k in ("id", "cat", "kind", "district", "begin", "end", "bbox")})
check("2b. ITS SUMMARY is the narrative, short: the category path, the From/To line, 'Location:' and its position left "
      "out - the first sentence, and the second when the first is short",
      lambda: g["summary"] == "A mooring has been deployed in the channel. Mariners are advised to keep clear.",
      lambda: repr(g["summary"]))
check("2c. ITS SOURCE is its district's Local Notice to Mariners page on navcen.uscg.gov",
      lambda: g["link"] == "https://navcen.uscg.gov/local-notices-to-mariners?district=1+0&subdistrict=n", lambda: g["link"])
links = (N.source_link("8", "urn:mrn:iala:wwy:us:navIV:dis8:secUppMisRiv:x"),
         N.source_link(8, "urn:mrn:iala:wwy:us:navIV:dis8:secohivalley:x"),
         N.source_link(8, "urn:mrn:iala:wwy:us:naviv:dis8:secneworlexcecozon:secneworltersea:atccha:atcriv:baysha"),
         N.source_link("12"), N.source_link(None), N.source_link("17"))
check("2d. District 8's two pages by the SECTOR in the waterway record: the Western Rivers' (Upper and Lower Mississippi, "
      "Ohio Valley) and the Gulf's - a Gulf sector's river (the Atchafalaya) the Gulf's; a district with no page, or none "
      "given, the MSI map",
      lambda: links[0].endswith("district=8+0&subdistrict=r") and links[1].endswith("district=8+0&subdistrict=r")
              and links[2].endswith("district=8+0&subdistrict=g")
              and links[3] == N.MAP_LINK and links[4] == N.MAP_LINK and links[5].endswith("district=17+0&subdistrict=n"),
      lambda: links)
a = N.normalize("discFedAid_1", point(5, -70.7, 43.07))
check("2e. AN AID'S DISCREPANCY says the aid, its Light List number and its status in words",
      lambda: a["summary"] == "Test Ledge Buoy 3 (LLNR 1234): off station, temporarily replaced by a lighted buoy."
              and a["cat"] == "Aid discrepancy" and a["end"] is None and a["geom"] == {"t": "pt", "parts": [[[-70.7, 43.07]]]},
      lambda: repr(a["summary"]))
ch = N.normalize("change_1", point(9, -70.7, 43.07, NAME=None, LLNR=None, DISCREP_STATUS=None, AID_NAME="Wareham River Buoy 22",
                                   PRIMARY_LIGHT_LIST_NUMBER="17280", TYPE="None", SUB_CATEGORY="ATON Changes",
                                   DESCRIPTION="ATON/ATON Changes\n\nFrom: 2026-11-20 To: 2027-01-19\n\nLocation:\n"
                                               "41-44-57.660N/070-42-14.904W\n\nAid Name: Wareham River Buoy 22\n"
                                               "LLNR: 17280\n\nAction: RELOCATE TO: 41-44-57.664N / 070-42-14.903W.\n"))
check("2f. AN AID'S CHANGE says the aid, its Light List number and the action (capitals set in lower case, the position "
      "kept as it is)",
      lambda: ch["summary"] == "Wareham River Buoy 22 (LLNR 17280): relocate to: 41-44-57.664N / 070-42-14.903W."
              and ch["llnr"] == "17280" and ch["kind"] == "ATON Changes",
      lambda: repr(ch["summary"]))
br = N.summarize("General/Bridges/Rehabilitation\n\nFrom: 2024-07-01 To: 2027-12-31\n\nLocation:\n40.7798° N / 73.9268° W\n\n"
                 "Bridge Name: Triboro Bridge\nMASSACHUSETTS – HAVERHILL - MERRIMACK RIVER – BASILIERE BRIDGE\n"
                 "Structural rehabilitation at the RFK Bridge across East River at mile 7.8 will commence on July 1, "
                 "2024. Hours of operation are during daylight hours.")
caps = N.summarize("NEW HAMPSHIRE - PISCATAQUA RIVER APPROACH - SCIENTIFIC EQUIPMENT DEPLOYMENT. The University will deploy "
                   "a lander on the seafloor 2.4 NM southeast of Odiorne Point, near the U.S. Coast Guard station.")
check("2g. a BRIDGE is led by its name, and a heading in capitals - on its own line, or run into the narrative - is left "
      "out (District 1's bridge and hazard notices, 2026-12-02); 'U.S.' does not end a sentence",
      lambda: br.startswith("Triboro Bridge: Structural rehabilitation at the RFK Bridge") and "MASSACHUSETTS" not in br
              and caps.startswith("The University will deploy") and caps.endswith("the U.S. Coast Guard station."),
      lambda: "%r | %r" % (br, caps))
long = N.summarize("Mariners are advised that " + "a very long notice without any full stop goes on " * 20)
check("2h. a summary is cut at SUMMARY_MAX, at a word, with an ellipsis",
      lambda: len(long) <= N.SUMMARY_MAX and long.endswith("…") and not long[:-1].endswith(" "), lambda: len(long))
bad = (N.normalize("hazNavPoly_1", {"properties": {"MSI_UID": "1"}, "geometry": None}),
       N.normalize("hazNavPoly_1", {"properties": {}, "geometry": {"type": "Point", "coordinates": [-70, 43]}}),
       N.normalize("buoys_1", point(3, -70, 43)),
       N.normalize("hazNav_1", {"properties": {"MSI_UID": "2"}, "geometry": {"type": "Point", "coordinates": ["x", 43]}}))
check("2i. no notice without a geometry, without an id, of a layer it cannot name, or with no usable point",
      lambda: bad == (None, None, None, None), lambda: bad)

# ── 3-5. the read: NEW, failures, the answer ──────────────────────────────────────────────────────────────────────────
NET = {}
CALLS = []
T = [1800000000.0]


def fetch(url):
    CALLS.append(url)
    v = NET.get(url.rsplit("/", 1)[-1])
    if v is None:
        raise urllib.error.URLError("no route to host")
    if isinstance(v, Exception):
        raise v
    return v


SRC = "mem://navcen/"
INDEX = json.dumps({"hazNavPoly_": {"counter": 1}, "discFedAid_": {"counter": 1}}).encode()
H1 = poly(1, [-70.71, 43.06, -70.70, 43.07])
D1 = point(2, -70.70, 43.07)
FAR = poly(3, [-80.0, 30.0, -79.9, 30.1])
NET.update({"fileIndexNew.json": INDEX, "hazNavPoly_1.geojson": fc(H1, FAR), "discFedAid_1.geojson": fc(D1)})
CACHE = os.path.join(TMP, "state", "notices.json")
n = N.Notices(SRC, CACHE, fetch=fetch, clock=lambda: T[0])
ok1 = n.read()
BOX = [-70.8, 43.0, -70.6, 43.1]
q1 = n.query(BOX, fresh_s=10 ** 9)
ids1 = sorted(i["id"] for i in q1["items"])
check("3. THE FIRST READ IS THE BASELINE: everything in it is listed and nothing is NEW (first_seen null), and the answer "
      "says when the baseline was",
      lambda: ok1 and ids1 == ["discFedAid:2", "hazNav:1"] and all(i["first_seen"] is None for i in q1["items"])
              and q1["baseline_t"] == T[0] and q1["fetched_t"] == T[0] and q1["error"] is None and q1["partial"] == 0,
      lambda: (ids1, q1["baseline_t"], q1["error"]))
T[0] += 900
NEWP = poly(4, [-70.72, 43.05, -70.71, 43.06])
NET["hazNavPoly_1.geojson"] = fc(H1, NEWP)                      # one published, the far one withdrawn
n.read()
q2 = n.query(BOX, fresh_s=10 ** 9)
fs = {i["id"]: i["first_seen"] for i in q2["items"]}
check("3b. A NOTICE PUBLISHED AFTER IT is first seen at the read it appeared in - the page's NEW and its alert - and the "
      "baseline's stay as they were; one withdrawn is forgotten",
      lambda: fs == {"hazNav:1": None, "discFedAid:2": None, "hazNav:4": T[0]} and "hazNav:3" not in n._first_seen
              and q2["baseline_t"] == T[0] - 900,
      lambda: fs)
n2 = N.Notices(SRC, CACHE, fetch=fetch, clock=lambda: T[0])
q3 = n2.query(BOX, fresh_s=10 ** 9)
check("3c. THE RECORD SURVIVES A RESTART: a console started again serves the last read with each notice's first sight, "
      "before it reads anything",
      lambda: {i["id"]: i["first_seen"] for i in q3["items"]} == fs and q3["fetched_t"] == T[0],
      lambda: {i["id"]: i["first_seen"] for i in q3["items"]})
off = N.Notices("off", CACHE, fetch=fetch, clock=lambda: T[0])
qo = off.query(BOX, fresh_s=60)
check("3d. A CONSOLE READING 'off' serves nothing - not even the copy on disk - and starts no read",
      lambda: qo["source"] == "off" and qo["items"] == [] and not qo["reading"] and off.maybe_read(0, force=True) is False,
      lambda: qo)

# 4. failures
NET["hazNavPoly_1.geojson"] = urllib.error.URLError("timed out")
T[0] += 900
n.read()
q4 = n.query(BOX, fresh_s=10 ** 9)
check("4. A FILE THAT FAILS keeps its notices from the last read and is counted and named; the files that were read are "
      "this read's",
      lambda: sorted(i["id"] for i in q4["items"]) == ["discFedAid:2", "hazNav:1", "hazNav:4"] and q4["partial"] == 1
              and "hazNavPoly_1" in (q4["error"] or "") and q4["fetched_t"] == T[0],
      lambda: (q4["partial"], q4["error"]))
NET["fileIndexNew.json"] = urllib.error.URLError("no route to host")
waits = []
for k in range(5):
    n.read()
    waits.append(round(n._next_try - T[0]))
q5 = n.query(BOX, fresh_s=10 ** 9)
check("4b. AN INDEX THAT FAILS is said, the last good read still served, and it is tried again after 1, 2, 4, then every "
      "8 minutes",
      lambda: waits == [60, 120, 240, 480, 480] and "the index was not read" in (q5["error"] or "") and len(q5["items"]) == 3
              and q5["next_try_t"] == n._next_try,
      lambda: (waits, q5["error"]))
CALLS.clear()
started_early = n.maybe_read(0, force=True)
T[0] += 481
started = n.maybe_read(0)
for _ in range(100):
    if not n._reading:
        break
    time.sleep(0.02)
check("4c. NOT BEFORE ITS WAIT, not even forced; after it, a read starts (behind the answer, in its own thread)",
      lambda: started_early is False and started is True and CALLS and CALLS[0].endswith("fileIndexNew.json"),
      lambda: (started_early, started, CALLS[:1]))
NET["fileIndexNew.json"] = INDEX
NET["hazNavPoly_1.geojson"] = fc(H1, NEWP)
n.read()
T[0] += 120
fresh_no = n.maybe_read(900)
for _ in range(100):
    if not n._reading:
        break
    time.sleep(0.02)
T[0] += 800
fresh_yes = n.maybe_read(900)
for _ in range(100):
    if not n._reading:
        break
    time.sleep(0.02)
T[0] += 30                                              # 30 s old, asked for 1 s: the floor holds it
floor = n.maybe_read(1)
for _ in range(100):
    if not n._reading:
        break
    time.sleep(0.02)
check("4d. A READ IS STARTED only when the copy is older than asked (15 min while a run is under way): 2 min old, none; "
      "15 min, one; and never sooner than FRESH_MIN_S whatever is asked",
      lambda: fresh_no is False and fresh_yes is True and floor is False and n.error is None and n.partial == [],
      lambda: (fresh_no, fresh_yes, floor, n.error))

# 5. the answer
NET["discFedAid_1.geojson"] = fc(D1, poly(2, [-70.7, 43.07, -70.69, 43.08]))   # the same id twice: a layer's seam
n.read()
q6 = n.query([-70.705, 43.065, -70.6, 43.1], fresh_s=10 ** 9)
q7 = n.query([-75, 35, -74, 36], fresh_s=10 ** 9)
check("5. THE ANSWER: the notices whose box meets the box asked, each once",
      lambda: sorted(i["id"] for i in q6["items"]) == ["discFedAid:2", "hazNav:1"] and q7["items"] == [],
      lambda: sorted(i["id"] for i in q6["items"]))
import ast                                               # noqa: E402
import re                                                # noqa: E402
_src = open(os.path.join(APP, "asv_console.py"), encoding="utf-8").read()
_lo = next(n_ for n_ in ast.walk(ast.parse(_src)) if isinstance(n_, ast.Assign)
           and getattr(n_.targets[0], "id", None) == "_LEFTOVER_RE")
LEFTOVER = re.compile(ast.literal_eval(_lo.value.args[0]))
_tmp_name = os.path.basename("%s.%d.%d.tmp" % (CACHE, os.getpid(), 12345))
check("5b. the copy is written whole, through a temp the console's leftover sweep knows (asv_console._LEFTOVER_RE, read "
      "from its source), and none is left behind",
      lambda: LEFTOVER.search(_tmp_name) and json.load(open(CACHE, encoding="utf-8"))["v"] == 1
              and not [f for f in os.listdir(os.path.dirname(CACHE)) if f.endswith(".tmp")],
      lambda: (_tmp_name, os.listdir(os.path.dirname(CACHE))))
_big = os.path.join(TMP, "big.geojson")
with open(_big, "wb") as _f:
    _f.write(b"x" * 4096)
try:
    N._fetch(pathlib.Path(_big).as_uri(), limit=1000)
    _cap = "read whole"
except ValueError as e:
    _cap = str(e)
_whole = N._fetch(pathlib.Path(_big).as_uri(), limit=4096)
check("5c. A RUNAWAY ANSWER is refused past MAX_FILE_BYTES (here a 1000-byte cap on 4 KB) - one exactly at it is read",
      lambda: _cap == "over 1000 bytes" and len(_whole) == 4096 and N.MAX_FILE_BYTES >= 4 * 1024 * 1024, lambda: _cap)


# ── 6. THE CONSOLE ────────────────────────────────────────────────────────────────────────────────────────────────────
def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def get(port, path, timeout=10):
    try:
        with urllib.request.urlopen("http://127.0.0.1:%d%s" % (port, path), timeout=timeout) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


FIX = os.path.join(TMP, "msi")
os.makedirs(FIX)
for name, body in (("fileIndexNew.json", INDEX), ("hazNavPoly_1.geojson", fc(H1, FAR)), ("discFedAid_1.geojson", fc(D1))):
    with open(os.path.join(FIX, name), "wb") as f:
        f.write(body)
SRC_URL = pathlib.Path(FIX).as_uri() + "/"
before = set(os.listdir(APP)) | set(os.listdir(os.path.join(APP, "charts")) if os.path.isdir(os.path.join(APP, "charts")) else [])
procs = []


def start(extra):
    st = ConsoleState()
    port = free_port()
    log = open(os.path.join(TMP, "console_%d.log" % port), "w", encoding="utf-8")
    p = subprocess.Popen([sys.executable, "asv_console.py", "--browser", "none", "--port", str(port), "--no-ais-service",
                          "--no-log", *st.args(), *extra], cwd=APP, stdout=log, stderr=subprocess.STDOUT)
    procs.append(p)
    for _ in range(120):
        try:
            code, _j = get(port, "/api/notices?bbox=-70.8,43.0,-70.6,43.1", timeout=2)
            if code in (200, 503):
                return st, port, p
        except Exception:
            pass
        if p.poll() is not None:
            break
        time.sleep(0.5)
    return st, port, None


try:
    st, port, p = start(["--notices-source", SRC_URL])
    check("6. a console comes up with a file:// notice source (after the harness's 'off', so the last one given wins)",
          p is not None)
    if p is None:
        raise SystemExit(1)
    code0, a0 = get(port, "/api/notices?bbox=-70.8,43.0,-70.6,43.1&fresh=900")
    a1 = a0
    for _ in range(80):
        if a1.get("fetched_t") is not None and not a1.get("reading"):
            break
        time.sleep(0.25)
        code1, a1 = get(port, "/api/notices?bbox=-70.8,43.0,-70.6,43.1&fresh=900")
    ids = sorted(i["id"] for i in a1.get("items", []))
    check("6b. ITS FIRST ANSWER comes at once, with the read started behind it; the next has the notices in the box (the "
          "far one is not), each with its summary, source link and first sight",
          lambda: code0 == 200 and a0["source"] == "navcen" and (a0["reading"] or a0["fetched_t"] is not None)
                  and ids == ["discFedAid:2", "hazNav:1"] and all(i["summary"] and i["link"].startswith("https://navcen.uscg.gov/")
                                                                   and "first_seen" in i for i in a1["items"])
                  and a1["map"] == N.MAP_LINK and a1["error"] is None,
          lambda: (code0, a0.get("reading"), ids, a1.get("error")))
    kept = os.path.join(st.dir, "notices.json")
    check("6c. ITS COPY IS IN THE STATE FOLDER, and nothing was written beside the program or in its charts folder",
          lambda: os.path.isfile(kept) and json.load(open(kept, encoding="utf-8"))["baseline_t"] is not None
                  and not ((set(os.listdir(APP)) | set(os.listdir(os.path.join(APP, "charts"))
                                                      if os.path.isdir(os.path.join(APP, "charts")) else [])) - before),
          lambda: (os.path.isfile(kept), sorted(((set(os.listdir(APP))) - before))))
    bads = [get(port, q)[0] for q in ("/api/notices", "/api/notices?bbox=1,2,3", "/api/notices?bbox=-71,43,-70,44&fresh=nan",
                                       "/api/notices?bbox=-71,43,-70,44&fresh=abc")]
    check("6d. A BAD ASK is refused with its usage: no box, a short box, a freshness that is no number",
          lambda: bads == [400, 400, 400, 400], lambda: bads)
    st2, port2, p2 = start([])
    code2, a2 = get(port2, "/api/notices?bbox=-70.8,43.0,-70.6,43.1&fresh=60&now=1") if p2 else (None, {})
    time.sleep(0.5)
    check("6e. EVERY SUITE'S CONSOLE (the harness's arguments alone) reads NOTHING and serves nothing - even asked to read "
          "now - and writes no copy",
          lambda: p2 is not None and code2 == 200 and a2["source"] == "off" and a2["items"] == [] and not a2["reading"]
                  and not os.path.exists(os.path.join(st2.dir, "notices.json")),
          lambda: (code2, a2.get("source"), a2.get("reading")))
finally:
    for p in procs:
        try:
            p.terminate()
            p.wait(timeout=10)
        except Exception:
            p.kill()
    shutil.rmtree(TMP, ignore_errors=True)

print("\n%s (%d)" % ("all checks passed" if not fails else "%d CHECK(S) FAILED" % fails, ran))
sys.exit(1 if fails else 0)
