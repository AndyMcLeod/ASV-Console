#!/usr/bin/env python3
"""tests/durable_writes.py - the operator's files are put on the disk before they replace the copy kept (2026-12-11).

THE OUTSTANDING LIST'S ITEM 12, AND THE REVIEW OF 2026-11-29's 22 (left open then: "no fsync in `_write`"). Every file the
console keeps is written to a temp file of its own and then renamed over the copy kept, so a reader never sees half a
file. But a rename is journaled by the file system and the temp file's bytes need not be: they may still be in the
system's write cache when the power goes, and the file is then there and EMPTY, or zeroed - the plan, the area list,
the ports, a recording whose original was removed once its compressed copy "existed". The review found it in the chart
catalog's write, where a zeroed copy failed every chart read until it was due.

Now each operator file is forced to the disk (os.fsync) before the rename: the plan and its backup, the area list and
its state, the ports, the comms settings, the ROC registry, a recording's compressed copy before its original goes, and
the chart catalog and cells. The caches - chart tiles, extracts, station lists - are not: each is fetched again when it
does not read, and forcing one costs a disk round-trip.

HOW IT IS SEEN: os.fsync and os.replace are wrapped (one `os` module, so the console's, roc_tracks' and enc_cells' calls
are all seen). The wrapper records the file id (st_ino - the NTFS file index on Windows, the inode elsewhere) of every
file forced; at each replace, the temp file's id must be among them - forced, and forced BEFORE the rename.

    python tests/durable_writes.py      # exit 0 = pass, 1 = fail   (stdlib only)

PROVEN BY MUTATION, 2026-12-11 (the operator's "Start step 4 of the plan") - 14 mutations RUN on a sidecar copy of
the tree, this suite run there as the hook runs it; 14 caught by named checks, none by a throw alone:
  * _durable does not fsync                 -> 1, 2, 2b, ...    * the plan not forced; its backup not forced -> 1
  * an import's list, an import's state, a state's save, the clear not forced -> 2 (the list also 2b)
  * the list put back not forced            -> 2b               * the ports, the comms settings, the ROC registry -> 3
  * a compressed recording not forced       -> 4                * the chart catalog not forced               -> 5
  * every cache forced too                  -> 6
ON THE CODE BEFORE (8623b23): 1, 2, 2b, 3, 4 and 5 fail - nothing was forced; 6 passes there, as it should.
"""
import gzip
import importlib.util as _ilu
import io
import json
import os
import sys
import time
from contextlib import redirect_stderr, redirect_stdout


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, "..")
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(HERE, "lib"))
from console_state import ConsoleState  # noqa: E402

_spec = _ilu.spec_from_file_location("asv_console_durable", os.path.join(APP, "asv_console.py"))
_C = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_C)
STATE = ConsoleState(prefix="asv_durable_")
_C.use_state_dir(STATE.dir)
import enc_cells  # noqa: E402

fails = 0
ran = 0


def check(name, cond, detail=""):
    global fails, ran
    ran += 1
    ok = False
    try:
        ok = bool(cond() if callable(cond) else cond)
        if callable(detail):
            detail = detail()
    except Exception as e:
        detail = "THREW %s: %s" % (type(e).__name__, e)
    print(("  ok   " if ok else "  FAIL ") + name + ("   [%s]" % detail if detail else ""))
    if not ok:
        fails += 1


# ── the watch: every file forced, and every replace ────────────────────────────────────────────────────────────────
_forced = set()
_replaced = []                     # (the file it replaced, its temp file forced first?)
_real_fsync, _real_replace = os.fsync, os.replace


def _fsync(fd):
    _forced.add(os.fstat(fd).st_ino)
    return _real_fsync(fd)


def _replace(src, dst):
    try:
        ino = os.stat(src).st_ino
    except OSError:
        ino = None
    _replaced.append((os.path.basename(dst), ino in _forced))
    return _real_replace(src, dst)


os.fsync, os.replace = _fsync, _replace


def replaced(fn):
    """[(file, forced first)] for every replace `fn` made."""
    del _replaced[:]
    with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
        fn()
    return list(_replaced)


def forced_all(rows, name):
    hits = [r for r in rows if r[0] == name]
    return bool(hits) and all(ok for _n, ok in hits)


print("The operator's files are on the disk before they replace the copy kept:")

# 1. the plan, and its backup when the geometry changes
P0 = {"waypoints": [{"lat": 43.07, "lon": -70.70}, {"lat": 43.08, "lon": -70.70}]}
P1 = {"waypoints": [{"lat": 43.07, "lon": -70.71}, {"lat": 43.09, "lon": -70.71}]}
r1a = replaced(lambda: _C.save_mission(P0))
r1b = replaced(lambda: _C.save_mission(P1))
bak = _C.MISSION_PATH + ".bak1"
check("1. THE PLAN is forced to the disk before it replaces the one kept, at every save - and its backup (.bak1), written "
      "when the geometry changes, is forced too",
      lambda: forced_all(r1a, os.path.basename(_C.MISSION_PATH)) and forced_all(r1b, os.path.basename(_C.MISSION_PATH))
      and os.path.exists(bak) and os.stat(bak).st_ino in _forced,
      lambda: "%r / %r; backup %s" % (r1a, r1b, "forced" if os.path.exists(bak) and os.stat(bak).st_ino in _forced
                                      else ("NOT forced" if os.path.exists(bak) else "not written")))

# 2. the area list and its state: an import, and the list cleared
AREA = {"v": 1, "key": "durable-test", "file": "durable.geojson", "made": "2026-12-11",
        "rows": [{"id": "a1", "name": "One", "pts": [{"lat": 43.07, "lon": -70.70}, {"lat": 43.07, "lon": -70.69},
                                                      {"lat": 43.08, "lon": -70.69}]}],
        "order": ["a1"], "card": None, "carry": None}
r2a = replaced(lambda: _C.save_areas(AREA))
r2b = replaced(lambda: _C.save_area_state({"v": 1, "key": "durable-test", "order": ["a1"], "card": "a1", "carry": None}))
r2c = replaced(lambda: _C.save_areas(None))
an, sn = os.path.basename(_C.areas_path()), os.path.basename(_C.area_state_path())
check("2. THE AREA LIST AND ITS STATE are forced before each replace: at an import (both), at a state's save, and when the "
      "list is cleared (both)",
      lambda: forced_all(r2a, an) and forced_all(r2a, sn) and forced_all(r2b, sn) and forced_all(r2c, an)
      and forced_all(r2c, sn),
      lambda: "import %r; state %r; clear %r" % (r2a, r2b, r2c))

# 2b. an import whose state write fails puts the list it replaced back - forced too
_C.save_areas(AREA)
_wja = _C._write_json_atomic


def _state_fails(path, obj, **kw):
    if os.path.abspath(path) == os.path.abspath(_C.area_state_path()):
        raise PermissionError(13, "Access is denied (simulated, every try)")
    return _wja(path, obj, **kw)


_C._write_json_atomic = _state_fails
try:
    r2d = replaced(lambda: _C.save_areas(dict(AREA, key="durable-other")))
except OSError:
    r2d = list(_replaced)
finally:
    _C._write_json_atomic = _wja
check("2b. ... and when an import's state write fails, the list it replaced is PUT BACK forced too (both replaces of the "
      "area list - the new one, then the one put back - follow a forced write)",
      lambda: len([r for r in r2d if r[0] == an]) == 2 and forced_all(r2d, an)
      and json.load(open(_C.areas_path(), encoding="utf-8")).get("key") == "durable-test",
      lambda: "%r; the list on disk now %r" % (r2d, json.load(open(_C.areas_path(), encoding="utf-8")).get("key")))

# 3. the ports, the comms settings, the ROC registry
r3p = replaced(_C.save_ports)
r3c = replaced(lambda: _C._save_comms_config("wifi", "10.1.2.3", "op"))
r3r = replaced(lambda: _C.ROC.add("ship", name="Durable", lat=43.07, lon=-70.70))
check("3. THE PORTS, THE COMMS SETTINGS AND THE ROC REGISTRY are each forced before the replace",
      lambda: forced_all(r3p, os.path.basename(_C.PORTS_PATH)) and forced_all(r3c, os.path.basename(_C.COMMS_CONFIG_PATH))
      and any(n.endswith(".json") and ok for n, ok in r3r) and all(ok for _n, ok in r3r),
      lambda: "ports %r; comms %r; ROC %r" % (r3p, r3c, r3r))

# 4. a recording's compressed copy, before the original goes
LOGS = STATE.path("durable_logs")
os.makedirs(LOGS, exist_ok=True)
rec = os.path.join(LOGS, "asv_20260101-000000.jsonl")
with open(rec, "w", encoding="utf-8") as f:
    for i in range(200):
        f.write(json.dumps({"t": i, "kind": "state", "lat": 43.07, "lon": -70.7}) + "\n")
old = time.time() - 90 * 86400
os.utime(rec, (old, old))
st = os.stat(rec)
r4 = replaced(lambda: _C._compress_one(rec, st))
check("4. A RECORDING'S COMPRESSED COPY is forced to the disk before it is renamed into place - and so before its "
      "original is removed",
      lambda: forced_all(r4, os.path.basename(rec) + ".gz") and not os.path.exists(rec)
      and gzip.open(rec + ".gz", "rt", encoding="utf-8").read().count("\n") == 200,
      lambda: "%r; original %s" % (r4, "kept" if os.path.exists(rec) else "removed"))

# 5. the chart catalog and cells (enc_cells._write)
cat = os.path.join(STATE.path("durable_cells"), "catalog.xml")
r5 = replaced(lambda: enc_cells._write(cat, b"<catalog/>"))
check("5. THE CHART CATALOG AND CELLS (enc_cells._write) are forced before the replace (was: the review's 22 - a power cut "
      "left a zeroed catalog copy, and every chart read failed on it until it was due)",
      lambda: forced_all(r5, "catalog.xml") and open(cat, "rb").read() == b"<catalog/>",
      lambda: "%r" % (r5,))

# 6. a cache is not forced: it is fetched again when it does not read
r6 = replaced(lambda: _C._write_json_atomic(STATE.path("durable_cache.json"), {"cache": True}))
check("6. A CACHE (_write_json_atomic as the chart extracts and station lists call it) is NOT forced: it is fetched again "
      "when it does not read, and forcing it would cost a disk round-trip on every write",
      lambda: r6 == [("durable_cache.json", False)],
      lambda: "%r" % (r6,))

os.fsync, os.replace = _real_fsync, _real_replace
print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails else "\nall checks passed (%d)" % ran)
sys.exit(1 if fails else 0)
