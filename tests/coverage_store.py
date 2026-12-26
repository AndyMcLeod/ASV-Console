"""tests/coverage_store.py - the console keeps which part of each survey line was run, beside the plan.

The review of bounded survey planning (2026-12-25), finding D4: the record of lines run was kept in one browser, so
another browser or PC showed every tile as planned and Run all tiles would have flown the first tile again. The
console keeps it now (asv_console.py, THE COVERAGE RECORD) and every page reads it.

THE RULES:
  * What a page saw is JOINED to what is held: two windows on one run both add, and neither takes the other's away.
  * A key dropped is forgotten whole (a survey marked not surveyed), and a body that changes nothing writes nothing.
  * The revision goes up by one at each change, and survives a restart.
  * A body that is not a record is refused in words and writes nothing. A file that is not a record is never read
    as an empty one.
  * The key of a line is the page's own, character for character (static/asv.html lineCovFrame).

  python tests/coverage_store.py      # exit 0 = pass, 1 = fail   (stdlib only)

Everything runs against a TEMP plan path: the module's MISSION_PATH is re-pointed before anything is read or written.
"""
import atexit
import importlib.util as _ilu
import json
import os
import shutil
import socket
import sys
import tempfile
import threading
import urllib.error
import urllib.request


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - "
          + " | ".join(traceback.format_exception_only(_t, _e)).strip())
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    sys.exit(1)


sys.excepthook = _crash_report

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)
# (ASV_APP points this at a SIDECAR copy of the tree for a mutation run)
_APP_UNDER_TEST = os.environ.get("ASV_APP") or APP
_spec = _ilu.spec_from_file_location("asv_console_under_test", os.path.join(_APP_UNDER_TEST, "asv_console.py"))
_C = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_C)

fails = 0


def check(name, cond, detail=""):
    global fails
    ok = False
    try:
        ok = bool(cond() if callable(cond) else cond)
    except Exception as e:                        # a check that raises is a failed check
        detail = "THREW %s: %s" % (type(e).__name__, e)
    print(("  ok   " if ok else "  FAIL ") + name + ("   [%s]" % detail if detail else ""))
    if not ok:
        fails += 1


TMP = tempfile.mkdtemp(prefix="asv_coverage_store_")
atexit.register(shutil.rmtree, TMP, True)
_C.MISSION_PATH = os.path.join(TMP, "mission.json")
_C._MISSION_CACHE = None
COV = _C.coverage_path()

K1 = "44.900000,-67.000000,44.910000,-67.010000"
K2 = "44.900000,-67.020000,44.910000,-67.030000"
K3 = "-33.600000,151.250000,-33.500000,151.250001"


def refused(body):
    try:
        _C.save_coverage(body)
    except _C.CoverageRefused as e:
        return str(e)
    return None


def on_disk():
    with open(COV, encoding="utf-8") as f:
        return json.load(f)


print("The coverage record - kept on the console, beside the plan:")

# 1. no file is no record
r0 = _C.load_coverage()
check("1. with no file there is no record: revision 0, nothing held, and no file is made by reading",
      r0 == {"rev": 0, "cov": {}} and not os.path.exists(COV) and _C.coverage_rev() == 0, repr(r0))

# 2. a page's stretches are kept
rev1 = _C.save_coverage({"set": {K1: [[10, 60]]}})
check("2. what a page saw is kept: the revision goes to 1 and the file beside the plan holds it",
      rev1 == 1 and _C.load_coverage() == {"rev": 1, "cov": {K1: [[10.0, 60.0]]}} and on_disk()["cov"] == {K1: [[10.0, 60.0]]}
      and os.path.dirname(COV) == TMP, "rev %r" % rev1)

# 3. joined, never replaced
rev2 = _C.save_coverage({"set": {K1: [[200, 260]], K2: [[0, 5]]}})
rev3 = _C.save_coverage({"set": {K1: [[55, 120], [260.5, 300]]}})
got3 = _C.load_coverage()["cov"]
check("3. a second page's stretches are JOINED to the first's: what overlaps or lies within a meter is one stretch, "
      "what does not stays apart, and the other line is untouched",
      rev2 == 2 and rev3 == 3 and got3 == {K1: [[10.0, 120.0], [200.0, 300.0]], K2: [[0.0, 5.0]]}, repr(got3))

# 4. nothing changed, nothing written
m4 = os.path.getmtime(COV)
b4 = open(COV, "rb").read()
rev4 = _C.save_coverage({"set": {K1: [[20, 100]]}})
check("4. a stretch already held changes nothing: the revision stays and the file is not written again",
      rev4 == 3 and open(COV, "rb").read() == b4 and os.path.getmtime(COV) == m4, "rev %r" % rev4)

# 5. dropped whole
rev5 = _C.save_coverage({"drop": [K1]})
got5 = _C.load_coverage()["cov"]
rev5b = _C.save_coverage({"set": {K2: [[0, 9]]}, "drop": [K2, K3]})
check("5. a line dropped is forgotten whole, the others stay; and a line both set and dropped in one body is dropped",
      rev5 == 4 and got5 == {K2: [[0.0, 5.0]]} and rev5b == 5 and _C.load_coverage()["cov"] == {}, "%r %r" % (got5, rev5b))

# 6. refusals write nothing
_C.save_coverage({"set": {K1: [[1, 2]]}})
b6 = open(COV, "rb").read()
BAD = [None, [], {}, {"cov": {}}, {"set": []}, {"set": {}, "drop": {}}, {"set": {"not a key": [[0, 1]]}},
       {"set": {K1: [[5, 5]]}}, {"set": {K1: [[9, 2]]}}, {"set": {K1: [[-1, 2]]}}, {"set": {K1: [[0, 2e6]]}},
       {"set": {K1: [[0, float("nan")]]}}, {"set": {K1: [[0, True]]}}, {"set": {K1: [[0, 1, 2]]}}, {"set": {K1: "all"}},
       {"drop": [7]}, {"drop": ["44.9,-67,44.91,-67.01"]}, {"set": {K1: [[0, 1]]}, "more": 1}]
said6 = [refused(b) for b in BAD]
check("6. a body that is not a record is refused in words and writes nothing: no object, no set or drop, a key that "
      "is not a line's, a stretch that is empty, backwards, negative, too long, not a number or not a pair, an unknown field",
      all(isinstance(x, str) and "nothing was saved" in x for x in said6) and open(COV, "rb").read() == b6
      and _C.load_coverage()["rev"] == 6, "refused %d of %d" % (sum(1 for x in said6 if x), len(BAD)))

# 7. the revision and the record survive a restart
_C._cov_held = None
r7 = _C.load_coverage()
check("7. after a restart the record and its revision are read from the file",
      r7 == {"rev": 6, "cov": {K1: [[1.0, 2.0]]}}, repr(r7))

# 8. a file that is not a record is never an empty one
good8 = open(COV, "rb").read()
said8 = []
for bad in (b"{ not json", b"[1, 2]", b'{"v": 1, "rev": "3", "cov": {}}', b'{"v": 1, "rev": 2, "cov": {"x": [[0, 1]]}}',
            b'{"v": 2, "rev": 2, "cov": {}}', b'{"v": 1, "rev": 2, "cov": {"%s": [[4, 1]]}}' % K1.encode()):
    with open(COV, "wb") as f:
        f.write(bad)
    _C._cov_held = None
    try:
        _C.load_coverage()
        said8.append(None)
    except _C.MissionUnavailable as e:
        said8.append(str(e))
    try:
        _C.save_coverage({"set": {K2: [[0, 1]]}})
        said8.append(None)
    except _C.MissionUnavailable as e:
        said8.append(str(e))
    said8.append("kept" if open(COV, "rb").read() == bad else None)
rev8 = _C.coverage_rev()
with open(COV, "wb") as f:
    f.write(good8)
_C._cov_held = None
check("8. a file that will not parse, or is not a record, is refused in words on a read and on a save, is never read "
      "as an empty record, and is not written over; the state frame's revision is then none",
      all(said8) and rev8 is None and _C.load_coverage()["rev"] == 6, "%d of %d said" % (sum(1 for x in said8 if x), len(said8)))

# 9. many stretches on one line: the narrowest gaps closed, never refused
many = [[i * 10, i * 10 + 2] for i in range(_C.COVERAGE_MAX_SPANS + 6)]
many[3][1] = 39.5                                 # the narrowest gap of all: 0.5 m short of the next... joined at once
_C.save_coverage({"drop": [K1]})
_C.save_coverage({"set": {K1: many[:100]}})
got9 = _C.load_coverage()["cov"][K1]
check("9. more stretches on one line than the record keeps are joined across their narrowest gaps, the ends of the "
      "line's coverage as they were - a long run is never refused",
      len(got9) == _C.COVERAGE_MAX_SPANS and got9[0][0] == 0.0 and got9[-1][1] == many[-1][1]
      and all(a[1] < b[0] for a, b in zip(got9, got9[1:])), "%d stretches" % len(got9))

# 10. the key is the page's own
LINES = [[44.9, -67.0, 44.91, -67.01], [44.91, -67.01, 44.9, -67.0], [0.0078125, -0.0078125, 0.0078125, -0.5],
         [-0.0, 1e-7, -1e-7, 0], [38.7812345, -75.1000005, 38.7812345, -75.2], [-33.5, 151.2500015, -33.6, 151.25]]
# (as static/asv.html lineCovFrame gives them: tests/survey_tiles.js 14 holds the same list against the page)
PAGE_KEYS = ["44.900000,-67.000000,44.910000,-67.010000", "44.900000,-67.000000,44.910000,-67.010000",
             "0.007813,-0.007813,0.007813,-0.500000", "-0.000000,0.000000,0.000000,0.000000",
             "38.781234,-75.100000,38.781234,-75.200000", "-33.500000,151.250001,-33.600000,151.250000"]
keys10 = [_C.coverage_key({"a": {"lat": l[0], "lon": l[1]}, "b": {"lat": l[2], "lon": l[3]}}) for l in LINES]
check("10. a line's key is the page's, character for character: the same water either way round, a tie rounded away "
      "from zero, a zero never signed, and every one a key the record takes; no line is no key",
      keys10 == PAGE_KEYS and all(_C._COV_KEY_RE.match(k) for k in keys10)
      and _C.coverage_key({"a": {"lat": 1}}) is None and _C.coverage_key(None) is None, repr(keys10))

# 11. full: the lines no longer in the plan are forgotten first
_C._cov_held = None
os.remove(COV)
cap0 = _C.COVERAGE_MAX_KEYS
_C.COVERAGE_MAX_KEYS = 3
try:
    plan_line = {"a": {"lat": 44.9, "lon": -67.0}, "b": {"lat": 44.91, "lon": -67.01}}
    _C.save_mission({"waypoints": [], "lines": [plan_line]})
    mk = lambda i: "10.%06d,20.000000,11.000000,21.000000" % i
    _C.save_coverage({"set": {K1: [[0, 50]], mk(1): [[0, 1]], mk(2): [[0, 1]]}})
    # (a refusal here is this check's to report, not the suite's to crash on)
    try:
        rev11 = _C.save_coverage({"set": {mk(3): [[0, 1]]}})
    except _C.CoverageRefused as e:
        rev11 = "refused: %s" % e
    got11 = _C.load_coverage()["cov"]
    with open(_C.MISSION_PATH, "w", encoding="utf-8") as f:
        json.dump({"waypoints": [], "lines": [plan_line, {"a": {"lat": 10.000001, "lon": 20.0}, "b": {"lat": 11.0, "lon": 21.0}},
                                              {"a": {"lat": 10.000002, "lon": 20.0}, "b": {"lat": 11.0, "lon": 21.0}},
                                              {"a": {"lat": 10.000004, "lon": 20.0}, "b": {"lat": 11.0, "lon": 21.0}}]}, f)
    _C._MISSION_CACHE = None
    _C.save_coverage({"set": {mk(1): [[0, 1]], mk(2): [[0, 1]]}})
    full11 = refused({"set": {mk(4): [[0, 1]]}})
    held11 = sorted(_C.load_coverage()["cov"])
finally:
    _C.COVERAGE_MAX_KEYS = cap0
check("11. a record that is full forgets the lines no longer in the plan and keeps the plan's; full of the plan's own "
      "lines, one more is refused in words and nothing is lost",
      rev11 == 2 and got11 == {K1: [[0.0, 50.0]]} and isinstance(full11, str) and "full" in full11
      and held11 == sorted([K1, mk(1), mk(2)]), "%r | %r | %r" % (sorted(got11), full11, held11))

# 12. over HTTP
_s = socket.socket()
_s.bind(("127.0.0.1", 0))
PORT = _s.getsockname()[1]
_s.close()
srv = _C.Server(("127.0.0.1", PORT), _C.Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()


def http(path, body=None):
    req = urllib.request.Request("http://127.0.0.1:%d%s" % (PORT, path), method="GET" if body is None else "POST",
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")


try:
    c_get, j_get = http("/api/coverage")
    c_set, j_set = http("/api/coverage", {"set": {K2: [[3, 30]]}})
    c_bad, j_bad = http("/api/coverage", {"set": {K2: [[30, 3]]}})
    c_get2, j_get2 = http("/api/coverage")
    check("12. over HTTP: GET answers the revision and the record, a POST joins and answers the next revision, and a "
          "body that is not a record is a 400 in words that changes nothing",
          c_get == 200 and isinstance(j_get.get("rev"), int) and c_set == 200 and j_set == {"ok": True, "rev": j_get["rev"] + 1}
          and c_bad == 400 and "nothing was saved" in j_bad.get("error", "") and c_get2 == 200
          and j_get2["rev"] == j_get["rev"] + 1 and j_get2["cov"].get(K2) == [[3.0, 30.0]],
          "GET %s rev %s, POST %s %s, bad %s, then rev %s" % (c_get, j_get.get("rev"), c_set, j_set, c_bad, j_get2.get("rev")))
    with open(COV, "wb") as f:
        f.write(b"{ not json")
    _C._cov_held = None
    c_g3, j_g3 = http("/api/coverage")
    c_p3, j_p3 = http("/api/coverage", {"set": {K2: [[0, 1]]}})
    check("13. a record that cannot be read is a 503 in words on the GET and on the POST - never an empty record",
          c_g3 == 503 and "coverage record" in j_g3.get("error", "") and c_p3 == 503 and "could not be saved" in j_p3.get("error", ""),
          "GET %s, POST %s %s" % (c_g3, c_p3, j_p3.get("error", "")[:80]))
finally:
    srv.shutdown()

# 14. the command record holds two counts, never the stretches
b14 = _C._command_body("/api/coverage", {"set": {K1: [[0, 1]], K2: [[0, 1], [5, 9]]}, "drop": [K3]})
check("14. the recording holds how many lines a POST added to and dropped, not their stretches",
      b14 == {"set": 2, "drop": 1}, repr(b14))

print("\n" + ("%d CHECK(S) FAILED" % fails if fails else "all checks passed"))
sys.exit(1 if fails else 0)
