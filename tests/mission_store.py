"""tests/mission_store.py - the plan file survives concurrency, corruption and speed commands.

Review item #5, 2026-09-14. Three facts, each measured before this suite was written:

  * On Windows a READER holding mission.json open makes os.replace fail with
    "[WinError 5] Access is denied: 'mission.json.part' -> 'mission.json'" - 2460 failures to
    112 successes in 10 s with one reader thread. That is the open-list 500 on /api/cmd/speed.
  * A read that lands DURING a replace raises PermissionError (34 times in 10 s), and
    load_mission answered every OSError and ValueError with an EMPTY plan - a GET-style reader
    got an empty plan 36 times in 10 s while the full plan sat on disk.
  * Engine.set_speed loaded, edited and saved the whole plan - and saved BEFORE commanding the
    boat, so a failed save also lost the command. Over HTTP, a speed command fired together with
    a Go-To failed 1 time in 60 and never reached the vessel; the guard's helm rung sends exactly
    that pair.

THE RULES:
  * Only a MISSING file is "no plan". A locked file is retried and then refused; a file that is
    not JSON is copied aside and refused. Never an empty plan standing in for one that is there.
  * Reads take the writer's lock; the replace is retried; the temp file is per writer.
  * A save that changes the plan's GEOMETRY keeps the previous plan in mission.json.bak1..N.
  * A speed command commands the boat and writes nothing: the commanded speed is the vessel's,
    and a Go-To takes it from the vessel, not from the file.

  python tests/mission_store.py      # exit 0 = pass, 1 = fail   (stdlib only)

REVIEW #10 (11-14): a body that is not a plan is refused, an edit to an older revision is refused,
and every POST route answers. PROVEN BY MUTATION - 10 mutations RUN in a scratch clone, 10 killed, no crash:
  the plan body not checked -> 11, 13     waypoint positions not checked -> 11
  an explicitly empty plan refused -> 9, 11b     the revision compare removed -> 12, 13
  the revision not bumped -> 12, 13     load_mission drops the revision -> 12, 13
  the POST catch-all removed -> 14     a conflict answered as a refusal -> 13
  a LOCKED file read as 'no plan' by the revision check -> 12b
  End of Plan taken up from a save before its revision is checked -> 12 (a stale tab could change the
  setting the console runs by without writing a byte - found reading the code after the first 9)

⚠ AND CHECK 5 IS COUNTED, NOT TIMED, SINCE 2026-09-21. It used to run for a wall-clock 3 s
and require more than 50 saves and 50 reads in it, which measures the MACHINE, not the console.
On this box it landed on the boundary: three consecutive runs scored save_ok 34, 48 and 50
against a floor of "> 50", so it blocked a commit, passed a minute later, and blocked again. A
check that fails at random teaches everyone to re-run it. Each writer now does a fixed number
of saves and the readers run until both are done: the same contention, an exact save count, and
no assertion about disk speed. Still killed by "the read does not hold the writer lock", which
is the fault it was written for.

Everything runs against a TEMP mission path - the module's MISSION_PATH is re-pointed before
anything is read or written - and check 10 RECORDS every write, replace or remove that names the
app folder's plan files (review #16: a hash of mission.json compared before and after failed a commit
whenever the operator's own console saved meanwhile). Re-pointing removed -> 2, 3, 8, 9, 10.

THE REVIEW OF 2026-11-29 (9b-9f): the backups turn only after the new plan is on disk, a backup slot held by a reader
loses no plan, a save serializes and parses nothing under the plan's lock, and an Upload reads the plan before the
Engine's lock. Run on the code before (1f63658): 9b, 9c, 9d and 9f FAIL; 9e - the file written exactly as
json.dumps(plan, indent=1) in text mode, the revision its last key - passes on both, and guards the splice that
replaced the dumps under the lock. 19h: an area import whose state write fails puts the list it replaced back.
And 20-20c: ports.json, comms_config.json and the area list keep their damaged
bytes (.corrupt-<hash>) before a save writes over them, and a wrong-shaped ports.json loads - 19h and these all FAIL on 1f63658.

THE WAYPOINT RADII (21-21f, 2026-11-30): a radius the operator did not type is the hull's, follows a hull switch with no
write, one typed stays, a plan from before the flags is read by its value, a flag that is not a bool is refused. PROVEN BY MUTATION -
10 mutations of _radii_of and its readers, each RUN on a scratch copy after a clean control run, 10 killed by these
checks (a crash counted as no kill): every radius typed -> 21, 21b, 21d, 21e; the flag ignored -> 21b, 21c; the old
defaults only the page's 2/1 -> 21d; the hull's number now not a default -> 21d, 21e; mission_params unresolved -> 21b;
load_mission raw -> 21b, 21d; save_mission raw -> 21, 21e; a non-bool flag let through -> 21f; 0 a typed radius -> 21d;
the default the old 2/1 -> 21, 21b, 21d, 21e.
And the review of 2026-11-30 (21g-21i): the no-flag lists carry every shipped hull's numbers, a hull file's radius
is checked at load, and each radius is its OWN field's default. PROVEN BY MUTATION - on a scratch copy of the tree, each killed:
a hull file's radius not checked -> 21h; the lists without every shipped hull's numbers -> 21g (and plan_save 14e);
each field taking the other's default -> 21i. And (the review of the review) the range the link flies unchecked, only
> 0 -> 21h; arrival's floor the approach's 0.5 -> 21h; the ceiling 50 exclusive -> 21h.

PROVEN BY MUTATION, 2026-12-06 (the fixes of the b664da5 review's findings A-M, and of their own review; Andy,
2026-12-06: "Yes, fix them") - 4 mutations RUN against this suite, each one change in a scratch clone of the tree with
this suite run there as the hook runs it; 4 caught here, none by a throw alone:
  * the console's check of the stamp removed -> 16s
  * a stamp of zero or less let through      -> 16s
  * a stamp of True let through              -> 16s
  * an infinite or NaN stamp let through     -> 16s

22-22b PROVEN BY MUTATION, 2026-12-11 (the operator's "Start step 2 of the plan") - 9 mutations RUN on a sidecar copy of
the tree, this suite run there as the hook runs it; 9 caught here, none by a throw alone:
  * a position asks math.isfinite (it raises on a 400-digit integer) -> 22
  * _finite_num asks math.isfinite                                    -> 22
  * the buffer asks math.isfinite                                     -> 22
  * no door in do_POST                                                -> 22b
  * the door's words name no field                                    -> 22b
  * the walk: only floats walked; the integer edge at 10 ** 500; the path written backwards; a NaN float passed -> 22b
9e, 23 PROVEN BY MUTATION, 2026-12-11 (the operator's "Start step 4 of the plan") - 5 mutations RUN on a sidecar copy of
the tree, this suite run there as the hook runs it; 5 caught by named checks, none by a throw alone:
  * the plan indented again                -> 9e, 23
  * the record carries the corners; a hand-drawn boundary summarized too; the plan's own boundary summarized too;
    the plan posted changed in place       -> 23
On the code before (8623b23) 9e and 23 fail: 9.91 MB, saved in 2.03 s, 6,018.8 KB recorded at each save.
16t-16u, 19i, 23b - AN AREA'S HOLES AND THE LIST'S SPACING (2026-12-11/12, step 6 of the outstanding list) - PROVEN BY
MUTATION (mutate_step6.py: a sidecar copy, one change at a time), the console's 16 mutants, each killed:
  * any holes taken; a 201st; a hole of two corners; a corner that is not a position   -> 16u, 19i
  * the plan's or a survey's holes not checked; a listed area's                       -> 16u; 19i
  * a list's hole corners not counted; its spacing out of range taken                 -> 19i
  * the list recorded without its holes                                                -> 19c, 19i
  * the plan's holes not saved; not loaded                                             -> 16t
  * no plan at all answering without holes  -> 16t, which asks it to answer every field a saved plan does (made to
    catch it)
  * the plan's or a survey's holes recorded whole                                     -> 23b
  * an imported area's survey with holes recorded with its area whole  -> 23b's survey S4 (made to catch it)
"""
import builtins
import importlib.util as _ilu
import json
import os
import sys
import tempfile
import threading
import time


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - "
          + " | ".join(traceback.format_exception_only(_t, _e)).strip())
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    sys.exit(1)


sys.excepthook = _crash_report

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)                          # asv_console's own imports resolve from the app
_spec = _ilu.spec_from_file_location("asv_console_under_test", os.path.join(APP, "asv_console.py"))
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


REAL_MISSION = os.path.join(APP, "mission.json")
# 10's instrument: every write-mode open, replace or remove that names the app folder's own plan files
# (mission.json, its backups, corrupt copies and temp parts). NOT a hash of mission.json compared before
# and after: the operator's own console may save that file while this suite runs, and a hash check then
# fails a commit for a change no test made (review #16).
_WRITES_TO_APP = []
_open0, _replace0, _remove0 = builtins.open, os.replace, os.remove


def _names_app_plan(path):
    try:
        return os.path.abspath(os.fspath(path)).startswith(os.path.abspath(REAL_MISSION))
    except TypeError:                               # a file descriptor, not a path
        return False


def _recording_open(path, mode="r", *a, **k):
    if any(c in mode for c in "wax+") and _names_app_plan(path):
        _WRITES_TO_APP.append("open(%s, %r)" % (path, mode))
    return _open0(path, mode, *a, **k)


def _recording_replace(src, dst, *a, **k):
    if _names_app_plan(src) or _names_app_plan(dst):
        _WRITES_TO_APP.append("replace(%s -> %s)" % (src, dst))
    return _replace0(src, dst, *a, **k)


def _recording_remove(path, *a, **k):
    if _names_app_plan(path):
        _WRITES_TO_APP.append("remove(%s)" % path)
    return _remove0(path, *a, **k)


builtins.open, os.replace, os.remove = _recording_open, _recording_replace, _recording_remove
import atexit  # noqa: E402
import shutil  # noqa: E402
TMP = tempfile.mkdtemp(prefix="asv_mission_store_")
atexit.register(shutil.rmtree, TMP, True)  # a suite leaves no temp folder behind (review #27; tests/state_dir.py 1b)
_C.MISSION_PATH = os.path.join(TMP, "mission.json")
_C._MISSION_CACHE = None

PLAN = {"waypoints": [{"lat": 44.9 + i * 1e-4, "lon": -67.0} for i in range(385)],
        # the page's own line shape (review #10 checks it: {a, b}, not a bare pair)
        "lines": [{"a": {"lat": 44.9, "lon": -67.0}, "b": {"lat": 44.91, "lon": -67.01}}] * 9,
        "speeds": {"transit": "high", "turn": "low", "survey": "survey"}, "buffer_m": 3}

print("The plan file - concurrency, corruption and speed commands:")

# 1. No file is no plan - the one case that may answer with an empty one.
m = _C.load_mission()
EMPTY1 = dict(m)                                    # (16t: no plan at all answers every field a saved plan does)
check("1. with no file at all, the plan is empty - the one case an empty plan is the truth",
      m["waypoints"] == [] and m["lines"] == [], "waypoints=%d" % len(m["waypoints"]))

# 2-3. A file that is not JSON is refused and kept, never replaced by a guess.
BAD = b'{"waypoints": [{"lat": 44.9, "lon": -67.0}], "lines": [ ,,, truncated'
with open(_C.MISSION_PATH, "wb") as f:
    f.write(BAD)
refused = None
try:
    _C.load_mission()
except _C.MissionUnavailable as e:
    refused = str(e)
kept = [n for n in os.listdir(TMP) if n.startswith("mission.json.corrupt-")]
kept_bytes = open(os.path.join(TMP, kept[0]), "rb").read() if kept else b""
check("2. a plan file that is not JSON is REFUSED in words, and copied aside byte for byte",
      refused is not None and "not a valid plan" in refused and len(kept) == 1 and kept_bytes == BAD
      and open(_C.MISSION_PATH, "rb").read() == BAD,
      "refused=%r kept=%s" % ((refused or "")[:60], kept))
_C.save_mission(PLAN)
check("3. ... and a save after it replaces the file while the corrupt original stays kept",
      len(_C.load_mission()["waypoints"]) == 385
      and open(os.path.join(TMP, kept[0]), "rb").read() == BAD if kept else False,
      "waypoints now %d" % len(_C.load_mission()["waypoints"]))

# 4. A file that stays locked is refused after the retries - not answered with an empty plan.
_real_open = builtins.open


def _locked_open(path, *a, **k):
    if os.path.abspath(str(path)) == os.path.abspath(_C.MISSION_PATH):
        raise PermissionError(13, "The process cannot access the file (simulated sharing violation)")
    return _real_open(path, *a, **k)


builtins.open = _locked_open
t0 = time.time()
locked = None
try:
    try:
        _C.load_mission()
    except _C.MissionUnavailable as e:
        locked = str(e)
finally:
    builtins.open = _real_open
waited = time.time() - t0
check("4. a plan file that stays LOCKED is retried and then refused - never answered with an empty plan",
      locked is not None and "could not be read" in locked and waited >= 0.2,
      "refused after %.2f s: %r" % (waited, (locked or "")[:60]))

# 4b. A reader in ANOTHER process (a hash, an editor, antivirus) blocks the replace the lock cannot
#     see - so the replace is retried, not failed. Driven: the first two replaces are refused.
_real_replace = os.replace
refusals = {"n": 0}


def _blocked_replace(src, dst):
    if os.path.abspath(dst) == os.path.abspath(_C.MISSION_PATH) and refusals["n"] < 2:
        refusals["n"] += 1
        raise PermissionError(5, "Access is denied (simulated reader in another process)")
    return _real_replace(src, dst)


_C.os.replace = _blocked_replace
saved = None
try:
    try:
        _C.save_mission(dict(PLAN, buffer_m=11))
        saved = json.load(open(_C.MISSION_PATH, encoding="utf-8")).get("buffer_m")
    except OSError as e:
        saved = "RAISED %s" % e
finally:
    _C.os.replace = _real_replace
check("4b. a replace refused by a reader in another process is RETRIED, not failed",
      refusals["n"] == 2 and saved == 11,
      "refused %d time(s), then the file reads buffer_m=%s" % (refusals["n"], saved))

# 5. THE REPORTED FAULT, driven: writers and readers together, the way a speed command, a
#    Go-To and the page's plan save meet in the HTTP threads.
#
# COUNTED, NOT TIMED (2026-09-21). This used to run for a wall-clock 3 s and then require
# more than 50 saves and 50 reads to have happened in it - which is not a property of the
# console, it is a property of the machine it ran on. On this box it sits right on the
# boundary: three consecutive runs scored save_ok 34, 48 and 50 against a floor of "> 50",
# so it blocked a commit, passed on the next minute, and blocked again. A check that fails
# at random teaches everyone to re-run it, which is worse than not having it.
#
# The subject here is "no empty plan, no refused read, no failed save WHILE writers and
# readers overlap". So each writer now does a fixed number of saves and the readers run
# until both are done: the contention is guaranteed, the save count is exact, and nothing
# is asserted about how fast the disk is. A save that has become pathologically slow is
# caught by the hook's own per-suite timeout, which is the honest place for it.
SAVES_EACH = 40                       # 80 in all - more than the timed version ever reached
stats = {"empty": 0, "unavailable": 0, "read_ok": 0, "save_ok": 0, "save_err": 0}
stop = threading.Event()
lock = threading.Lock()


def _count(k):
    with lock:
        stats[k] += 1


def _writer(buf):
    doc = dict(PLAN, buffer_m=buf)
    for _ in range(SAVES_EACH):
        try:
            _C.save_mission(doc)
            _count("save_ok")
        except OSError:
            _count("save_err")


def _reader():
    while not stop.is_set():
        try:
            got = _C.load_mission()
            _count("empty" if not got["waypoints"] else "read_ok")
        except _C.MissionUnavailable:
            _count("unavailable")


writers = [threading.Thread(target=_writer, args=(b,)) for b in (3, 4)]
readers = [threading.Thread(target=_reader) for _ in range(2)]
[t.start() for t in writers + readers]
[t.join() for t in writers]
stop.set()                            # the readers stop once both writers have finished
[t.join() for t in readers]
final = _C.load_mission()
check("5. THE REPORTED FAULT: two writers and two readers overlapping - no empty plan, no "
      "refused read, no failed save",
      stats["empty"] == 0 and stats["unavailable"] == 0 and stats["save_err"] == 0
      and stats["save_ok"] == 2 * SAVES_EACH and stats["read_ok"] > 0
      and len(final["waypoints"]) == 385,
      json.dumps(stats) + "  - every save is counted, so save_ok is EXACT; read_ok is "
      "whatever the readers managed alongside them and is asserted only to be non-zero")

# 6-7. A speed command commands the boat and writes nothing; a Go-To takes the live speed.
_C.save_mission(PLAN)
before_bytes = open(_C.MISSION_PATH, "rb").read()
e = _C.Engine()
e._link = _C.SimVcu(44.9, -67.0)
e.armed = True
e.set_speed("low")
check("6. a speed command reaches the vessel and does NOT rewrite the plan file",
      e._link.speed_key == "low" and open(_C.MISSION_PATH, "rb").read() == before_bytes,
      "vessel speed_key=%s, file unchanged=%s" % (e._link.speed_key,
                                                  open(_C.MISSION_PATH, "rb").read() == before_bytes))
with open(_C.MISSION_PATH, "wb") as f:              # the file goes bad mid-run
    f.write(BAD)
went = None
try:
    e.go_to(44.901, -67.0)
    went = e.behavior
except Exception as ex:                             # a Go-To must not fail on a file read
    went = "RAISED %s: %s" % (type(ex).__name__, ex)
check("7. ... a Go-To flies the LIVE speed, and a plan file gone bad mid-run cannot fail it",
      went == "goto" and e._link.speed_key == "low",
      "behavior=%s speed_key=%s" % (went, e._link.speed_key))
_C.save_mission(PLAN)

# 8-9. The previous PLAN is kept on a geometry change - and only then.
for n in os.listdir(TMP):
    if ".bak" in n:
        os.remove(os.path.join(TMP, n))
_C.save_mission(dict(PLAN, buffer_m=7))             # settings only
settings_only = [n for n in os.listdir(TMP) if ".bak" in n]
plans = []
for k in range(1, _C.MISSION_BACKUPS + 3):          # more geometry changes than there are slots
    plans.append(dict(PLAN, waypoints=PLAN["waypoints"][:385 - k]))
    _C.save_mission(plans[-1])
baks = sorted(n for n in os.listdir(TMP) if ".bak" in n)
bak1 = json.load(open(os.path.join(TMP, "mission.json.bak1"), encoding="utf-8")) if baks else {}
check("8. a save that changes the plan keeps the previous plan in .bak1, and at most MISSION_BACKUPS",
      settings_only == [] and len(baks) == _C.MISSION_BACKUPS
      and len(bak1.get("waypoints") or []) == len(plans[-2]["waypoints"]),
      "settings-only save kept %s; %d geometry saves kept %s; bak1 holds %d waypoints"
      % (settings_only, len(plans), baks, len(bak1.get("waypoints") or [])))
for n in os.listdir(TMP):
    if ".bak" in n:
        os.remove(os.path.join(TMP, n))
_C.save_mission(PLAN)


def attempt(fn, *a):
    """(value, None) or (None, the exception) - so a mutation that raises where a value was expected
    fails the CHECK that asked, instead of crashing the suite before any check says so."""
    try:
        return fn(*a), None
    except Exception as e:                        # noqa: BLE001 - reported, never swallowed
        return None, e


_, wipe_err = attempt(_C.save_mission, {"waypoints": [], "lines": []})   # the plan wiped by an empty save...
wiped_kept = json.load(open(os.path.join(TMP, "mission.json.bak1"), encoding="utf-8")) \
    if os.path.exists(os.path.join(TMP, "mission.json.bak1")) else {}
for n in os.listdir(TMP):
    if ".bak" in n:
        os.remove(os.path.join(TMP, n))
_C.save_mission(PLAN)                               # ...and a plan saved over an empty one
check("9. an EMPTY save over a real plan keeps the real plan in .bak1 - and an empty previous plan "
      "takes no slot",
      wipe_err is None and len(wiped_kept.get("waypoints") or []) == 385
      and not [n for n in os.listdir(TMP) if ".bak" in n],
      "the empty save %s; bak1 after the wipe holds %d waypoints; backups after saving over empty: %s"
      % ("was refused: %s" % wipe_err if wipe_err else "was taken", len(wiped_kept.get("waypoints") or []),
         [n for n in os.listdir(TMP) if ".bak" in n]))

# 9b-9e. THE BACKUPS TURN ONLY AFTER THE NEW PLAN IS ON DISK, A HELD SLOT LOSES NO PLAN, AND NOTHING SLOW IS DONE
# UNDER THE PLAN'S LOCK (the review of 2026-11-29). The backups turned BEFORE the replace, so a save refused there (a
# reader holding the file: 503) had already pushed a real plan out of .bak5 - three refusals and P1-P4 were gone; a
# slot held by a reader stopped the turn half way and the plan replaced was kept in no file, the save answering 200;
# and the plan was serialized and parsed twice under the lock an Upload then waited on inside the Engine's own.
def _clear_baks():
    for n in os.listdir(TMP):
        if ".bak" in n or ".kept-" in n:
            os.remove(os.path.join(TMP, n))


def _plan_files():
    """Every file this suite's plan folder holds a plan in: {name: bytes}."""
    return {n: open(os.path.join(TMP, n), "rb").read() for n in sorted(os.listdir(TMP))
            if n.startswith("mission.json") and not n.endswith(".part") and ".areas" not in n}


def _geo(k):
    return dict(PLAN, waypoints=PLAN["waypoints"][:300 - k])


_clear_baks()
for k in range(1, 4):                               # P1..P3: .bak1 = P2, .bak2 = P1, .bak3 = the first plan
    _C.save_mission(_geo(k))
held_before = _plan_files()


def _refused_replace(src, dst):
    if os.path.abspath(dst) == os.path.abspath(_C.MISSION_PATH):
        raise PermissionError(5, "Access is denied (simulated reader holding the plan, every try)")
    return _real_replace(src, dst)


_C.os.replace = _refused_replace
refusals9b = []
try:
    for k in range(4, 7):                           # three saves, each refused at the replace
        _, err = attempt(_C.save_mission, _geo(k))
        refusals9b.append(type(err).__name__ if err else "SAVED")
finally:
    _C.os.replace = _real_replace
held_after = _plan_files()
check("9b. a save REFUSED at the replace turns no backup over - three refusals in a row, and the plan file and every "
      ".bak hold what they did (was: each refusal pushed the history down a slot, P3 copied into three of them and the "
      "first plan gone by the third)",
      refusals9b == ["PermissionError"] * 3 and held_after == held_before,
      "refusals %s; files %s -> %s" % (refusals9b, sorted(held_before),
                                       sorted(n for n in held_after if held_after.get(n) != held_before.get(n))
                                       or "unchanged"))

_C.save_mission(_geo(4))                            # .bak1 = P3, .bak2 = P2, .bak3 = P1, .bak4 = the first; the file P4
before9c = _plan_files()
replaced9c = before9c["mission.json"]
held_slot = os.path.join(TMP, "mission.json.bak2")


def _held_slot_replace(src, dst):
    if os.path.abspath(src) == os.path.abspath(held_slot):
        raise PermissionError(5, "Access is denied (simulated reader holding .bak2, every try)")
    return _real_replace(src, dst)


_C.os.replace = _held_slot_replace
try:
    _, err9c = attempt(_C.save_mission, _geo(5))
finally:
    _C.os.replace = _real_replace
after9c = _plan_files()
kept_in = [n for n, b in after9c.items() if b == replaced9c and n != "mission.json"]
lost9c = [n for n, b in before9c.items() if n != "mission.json" and b not in after9c.values()]
check("9c. a backup slot HELD by a reader loses no plan: the save is taken, the plan it replaced is kept in a file of "
      "its own, and every plan the backups held is still held (was: the turn stopped half way and the plan replaced "
      "was kept in no file at all)",
      err9c is None and len(_C.load_mission()["waypoints"]) == 295 and kept_in and not lost9c,
      "save %s; the plan replaced kept in %s; backups lost: %s" % (err9c or "taken", kept_in or "NO FILE",
                                                                  lost9c or "none"))
_clear_baks()


class _LockSeen:
    """Which of the plan's slow steps ran while _mission_lock was HELD - tried from another thread, since an RLock's
    owner may always take it again."""
    def __init__(self):
        self.held = []

    def __call__(self, what):
        got = []

        def _try():                                 # an RLock is released by the thread that took it
            if _C._mission_lock.acquire(blocking=False):
                _C._mission_lock.release()
                got.append(True)
        t = threading.Thread(target=_try)
        t.start()
        t.join()
        if not got:
            self.held.append(what)


seen = _LockSeen()
_dumps0, _loads0 = json.dumps, json.loads


def _dumps_seen(obj, *a, **k):
    if isinstance(obj, dict) and obj.get("waypoints"):
        seen("dumps(indent=%s)" % k.get("indent"))
    return _dumps0(obj, *a, **k)


def _loads_seen(s, *a, **k):
    seen("loads")
    return _loads0(s, *a, **k)


_C.save_mission(_geo(6))                            # the file on disk is now one this console wrote
json.dumps, json.loads = _dumps_seen, _loads_seen
try:
    _, err9d = attempt(_C.save_mission, _geo(7))    # a geometry change: serialized, and a backup kept
finally:
    json.dumps, json.loads = _dumps0, _loads0
on_disk9d = open(_C.MISSION_PATH, "rb").read()
doc9d = _loads0(on_disk9d.decode("utf-8"))
bak9d = open(os.path.join(TMP, "mission.json.bak1"), "rb").read() if os.path.exists(
    os.path.join(TMP, "mission.json.bak1")) else b""
check("9d. a save SERIALIZES AND PARSES NOTHING while it holds the plan's lock - the reads an Upload, a Go-To and the "
      "page make wait on it (was: the plan's json.dumps with an indent, and two parses of the file it replaced)",
      err9d is None and not seen.held and len(doc9d["waypoints"]) == 293 and len(_loads0(bak9d)["waypoints"]) == 294,
      "save %s; under the lock: %s; the file holds %d waypoints, .bak1 %s"
      % (err9d or "taken", seen.held or "nothing", len(doc9d["waypoints"]),
         len(_loads0(bak9d)["waypoints"]) if bak9d else "MISSING"))
# 9e (2026-12-11, Andy's choice for the outstanding list's item 11: "Compact plan file"): the file was json.dumps(plan,
# indent=1) - Python's own encoder, 7.5 s for 200 imported areas (23). Now the compact form the C encoder writes; a plan
# file written the old way still reads.
with open(_C.MISSION_PATH, "rb") as f:
    keep9e = f.read()
with open(_C.MISSION_PATH, "w", encoding="utf-8") as f:
    f.write(_dumps0(dict(doc9d, rev=doc9d["rev"]), indent=1))          # a plan file written before this
old9e = _C.load_mission()
with open(_C.MISSION_PATH, "wb") as f:
    f.write(keep9e)
check("9e. ... and the file is written COMPACTLY: the compact json.dumps(plan) - no indent, no spaces, the C encoder's "
      "form - the revision its last key, not one line break in it; a plan file written the old way (indented) still "
      "reads (was: json.dumps(plan, indent=1), 7.5 s for 200 imported areas - 23)",
      on_disk9d == _dumps0(doc9d, separators=(",", ":")).encode("utf-8") and b"\n" not in on_disk9d
      and list(doc9d)[-1] == "rev" and doc9d["rev"] == _C.load_mission()["rev"]
      and len(old9e.get("waypoints") or []) == 293 and old9e.get("rev") == doc9d["rev"],
      "%d bytes, %d line breaks; last key %r; an indented file read back with %d waypoints"
      % (len(on_disk9d), on_disk9d.count(b"\n"), list(doc9d)[-1], len(old9e.get("waypoints") or [])))
_clear_baks()

e9f = _C.Engine()
e9f._link = _C.SimVcu(44.9, -67.0)
e9f.armed = True
_load0 = _C.load_mission
engine_held = []


def _load_seen(*a, **k):
    engine_held.append(e9f._lock.locked())
    return _load0(*a, **k)


_C.load_mission = _load_seen
try:
    _, err9f = attempt(e9f.upload)
finally:
    _C.load_mission = _load0
check("9f. an Upload reads the plan BEFORE it takes the Engine's lock - a big plan's autosave then delays the Upload "
      "alone, never a Stop, a Hold or the telemetry (was: a Stop answered after 2124 ms)",
      err9f is None and engine_held == [False] and e9f.plan_uploaded,
      "upload %s; the plan read with the Engine's lock held: %s" % (err9f or "taken", engine_held))

# 11-14. A BODY THAT IS NOT A PLAN IS REFUSED, AN EDIT TO AN OLDER REVISION IS REFUSED, AND EVERY
# ROUTE ANSWERS (review #10). POST /api/mission saved whatever arrived: an unreadable body came back
# from _read_json as {} and was written as an EMPTY plan; two pages that had loaded the same plan each
# autosaved over the other's edits; and an exception in any of the eight routes above the dispatcher's
# own try dropped the connection, unanswered and unlogged.
for n in os.listdir(TMP):
    if ".bak" in n:
        os.remove(os.path.join(TMP, n))
_C.save_mission(PLAN)
before = open(_C.MISSION_PATH, "rb").read()


def refused(body):
    """The refusal's words, or "" when the body was SAVED or raised anything but a refusal."""
    _, err = attempt(_C.save_mission, body)
    return str(err) if isinstance(err, _C.PlanRefused) else ""


def outcome(body):
    _, err = attempt(_C.save_mission, body)
    return "saved" if err is None else "%s: %s" % (type(err).__name__, err)


bad = {"no body": {}, "waypoints not a list": {"waypoints": "x"},
       "a waypoint that is not a position": {"waypoints": [{"lat": "abc", "lon": -67.0}]},
       "a latitude off the globe": {"waypoints": [{"lat": 95.0, "lon": -67.0}]},
       "a NaN longitude": {"waypoints": [{"lat": 44.9, "lon": float("nan")}]},
       "a line with one end missing": dict(PLAN, lines=[{"a": {"lat": 44.9, "lon": -67.0}}]),
       "a negative buffer": dict(PLAN, buffer_m=-1),
       "a revision that is not a number": dict(PLAN, rev="7")}
said = {k: refused(v) for k, v in bad.items()}
check("11. a body that is not a plan is REFUSED in words and nothing is written - no waypoints list, or a "
      "waypoint, line end, setting or revision that is not what it claims",
      all(said.values()) and open(_C.MISSION_PATH, "rb").read() == before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:40]) for k, v in said.items()))
cleared = outcome({"waypoints": [], "lines": []})
check("11b. ... while an explicitly EMPTY plan (CLR PLAN) is a real edit, and is saved",
      cleared == "saved" and _C.load_mission()["waypoints"] == [], cleared[:80])

_C.save_mission(PLAN)
r0 = _C.load_mission().get("rev")
r1, e1 = attempt(_C.save_mission, dict(PLAN, rev=r0, buffer_m=5))       # this page's edit, made to what it loaded
on_disk = open(_C.MISSION_PATH, "rb").read()
completion_before = _C.plan_completion()
# the OTHER page, still holding r0 - and changing End of Plan, which the console runs by
_, conflict = attempt(_C.save_mission, dict(PLAN, rev=r0, buffer_m=9, completion="complete"))
after_conflict = open(_C.MISSION_PATH, "rb").read()
completion_after = _C.plan_completion()
r_legacy, e3 = attempt(_C.save_mission, dict(PLAN, buffer_m=5))         # no revision: a script, a test, an older page
check("12. every save bumps the revision; an edit made to an OLDER revision is refused naming both, and "
      "nothing is written OR taken up - End of Plan stays what the file says; a save carrying no revision is "
      "written as before",
      isinstance(r0, int) and e1 is None and r1 == r0 + 1 and isinstance(conflict, _C.PlanConflict)
      and conflict.rev == r1 and ("revision %d" % r1) in str(conflict) and ("revision %d" % r0) in str(conflict)
      and after_conflict == on_disk and completion_after == completion_before == "rth"
      and e3 is None and r_legacy == r1 + 1 and _C.load_mission().get("rev") == r_legacy,
      "r0=%s r1=%s (%s) other page: %s; End of Plan %s -> %s; legacy=%s (%s)"
      % (r0, r1, e1, (str(conflict) if conflict else "SAVED")[:50], completion_before, completion_after,
         r_legacy, e3))

# 12b. A plan file LOCKED while its revision is read is not "no plan": the save is refused, not let
#      through unchecked. Only the plan file's reads are refused, the way a reader in another process
#      blocks them; the save's own temp file and the replace are left alone, so a check that skipped
#      the revision would write.
stale_now = max(0, (_C.load_mission().get("rev") or 0) - 1)
on_disk = open(_C.MISSION_PATH, "rb").read()
builtins.open = _locked_open
try:
    _, lock_err = attempt(_C.save_mission, dict(PLAN, rev=stale_now, buffer_m=13))
    locked_rev = "SAVED" if lock_err is None else "%s: %s" % (type(lock_err).__name__, lock_err)
finally:
    builtins.open = _real_open
check("12b. a plan file LOCKED while its revision is read refuses the save - it is not read as 'no plan' "
      "and let through unchecked",
      "could not be read to check its revision" in locked_rev and open(_C.MISSION_PATH, "rb").read() == on_disk,
      locked_rev[:90])

import socket                                       # noqa: E402  (the HTTP half only)
import urllib.error                                 # noqa: E402
import urllib.request                               # noqa: E402

_s = socket.socket()
_s.bind(("127.0.0.1", 0))
PORT = _s.getsockname()[1]
_s.close()
srv = _C.Server(("127.0.0.1", PORT), _C.Handler)          # the console's own handler, on the TEMP plan
threading.Thread(target=srv.serve_forever, daemon=True).start()


def post(path, raw):
    req = urllib.request.Request("http://127.0.0.1:%d%s" % (PORT, path), data=raw, method="POST",
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")
    except Exception as e:                            # no answer at all: the dropped connection
        return None, {"error": "no response (%s)" % e}


try:
    before = open(_C.MISSION_PATH, "rb").read()
    c_bad, _ = post("/api/mission", b'{"waypoints": [ ,,, not json')
    c_arr, _ = post("/api/mission", b"[1, 2, 3]")
    unchanged = open(_C.MISSION_PATH, "rb").read() == before
    got = json.loads(urllib.request.urlopen("http://127.0.0.1:%d/api/mission" % PORT, timeout=10).read())
    g_rev = got.get("rev") if isinstance(got.get("rev"), int) else None
    # a plan was saved before this, so the revision on disk is at least 1 and one below it is a real stale edit
    c_stale, j_stale = post("/api/mission", json.dumps(dict(PLAN, rev=max(0, (g_rev or 1) - 1))).encode())
    c_ok, j_ok = post("/api/mission", json.dumps(dict(PLAN, rev=g_rev or 0)).encode())
    check("13. over HTTP: an unreadable or non-object body is a 400 that writes nothing; GET carries the "
          "revision; a stale edit is a 409 naming the revision on disk, the current one a 200 with the next",
          c_bad == 400 and c_arr == 400 and unchanged and isinstance(g_rev, int) and g_rev >= 1
          and c_stale == 409 and j_stale.get("rev") == g_rev and c_ok == 200 and j_ok.get("rev") == g_rev + 1,
          "unreadable %s, array %s, unchanged %s, GET rev %s, stale %s rev %s, current %s rev %s"
          % (c_bad, c_arr, unchanged, got.get("rev"), c_stale, j_stale.get("rev"), c_ok, j_ok.get("rev")))
    real_save = _C.save_mission
    _C.save_mission = lambda body: 1 / 0              # a fault in a route above the dispatcher's try
    try:
        c_boom, j_boom = post("/api/mission", json.dumps(PLAN).encode())
    finally:
        _C.save_mission = real_save
    check("14. a route above the dispatcher's own try that RAISES answers a 500 in words - it used to drop the "
          "connection, with no answer and nothing in the session log",
          c_boom == 500 and "ZeroDivisionError" in str(j_boom.get("error")),
          "code %s: %s" % (c_boom, str(j_boom.get("error"))[:80]))
finally:
    srv.shutdown()
    srv.server_close()

# 15. --mission's RE-POINTING DROPS THE CACHED PLAN (use_mission_path, 2026-09-30). mission_params() answers from the
# cache whenever it holds a plan, so a console re-pointed AFTER a read would go on commanding from the plan it read at
# the old path. main() happens to re-point before anything reads today; this is the property, not the accident.
_C.load_mission()                                           # the cache now holds the plan at the old path
OTHER = os.path.join(TMP, "jobs", "other.json")
os.makedirs(os.path.dirname(OTHER), exist_ok=True)
OTHER_WPS = [{"lat": 44.95, "lon": -67.05}, {"lat": 44.96, "lon": -67.05}, {"lat": 44.97, "lon": -67.06}]
with open(OTHER, "w", encoding="utf-8") as f:
    json.dump({"waypoints": OTHER_WPS, "lines": []}, f)
before_wps = _C.mission_params().get("waypoints") or []
_C.use_mission_path(OTHER)
after_wps = _C.mission_params().get("waypoints") or []
check("15. --mission re-pointed AFTER a read answers from the plan at the NEW path - the plan cached from the old one is "
      "dropped, not commanded from",
      before_wps != OTHER_WPS and after_wps == OTHER_WPS
      and os.path.abspath(_C.MISSION_PATH) == os.path.abspath(OTHER),
      "before %d wpts, after %d wpts, MISSION_PATH %s" % (len(before_wps), len(after_wps), _C.MISSION_PATH))

# 16-16c. THE SURVEYS (sequenced surveys, phase 1, 2026-10-02). `surveys` lists the plan's surveys in run order and a
# line or waypoint carries `sv`, its survey's id. Both dicts that build a plan - load_mission's and save_mission's - name
# their fields, so the field must be in BOTH or the next save drops it (the `speeds` lesson); the types are checked
# before anything is written; and a save that only TAGS a plan moves nothing, so it takes no backup slot.
SV_WPS = [dict(w, sv="S1") for w in PLAN["waypoints"][:4]] + [dict(w, sv="S3") for w in PLAN["waypoints"][4:6]] \
    + [dict(PLAN["waypoints"][6])]
SV_LINES = [{"a": SV_WPS[0], "b": SV_WPS[1], "sv": "S1"}, {"a": SV_WPS[2], "b": SV_WPS[3], "sv": "S1"},
            {"a": SV_WPS[4], "b": SV_WPS[5], "sv": "S3"}]
SURVEYS = [{"id": "S1", "no": 1, "name": "North basin", "punched": True,
            "pattern": {"A": SV_WPS[0], "B": SV_WPS[3], "C": None, "align": 1}},
           {"id": "S3", "no": 3, "name": "", "punched": False, "pattern": None}]
_, sv_err = attempt(_C.save_mission, dict(PLAN, waypoints=SV_WPS, lines=SV_LINES, surveys=SURVEYS))
back = _C.load_mission()
on_file = json.load(open(_C.MISSION_PATH, encoding="utf-8"))
NOWHERE = os.path.join(TMP, "never", "written.json")
_C.use_mission_path(NOWHERE)
default_surveys = _C.load_mission().get("surveys")
_C.use_mission_path(OTHER)
check("16. the plan's SURVEYS and their TAGS are saved and loaded as they were - names, numbers, pattern and punched "
      "intact, a free waypoint left free - and a plan with no file lists no surveys",
      sv_err is None and back.get("surveys") == SURVEYS and on_file.get("surveys") == SURVEYS
      and [w.get("sv") for w in back["waypoints"]] == ["S1"] * 4 + ["S3"] * 2 + [None]
      and [L.get("sv") for L in back["lines"]] == ["S1", "S1", "S3"] and default_surveys == [],
      "save: %s; loaded %s; tags %s; no-file default %r"
      % (sv_err or "ok", json.dumps(back.get("surveys"))[:80], [w.get("sv") for w in back["waypoints"]],
         default_surveys))
sv_before = open(_C.MISSION_PATH, "rb").read()


def sv_plan(**over):
    return dict(dict(PLAN, waypoints=SV_WPS, lines=SV_LINES, surveys=SURVEYS), **over)


sv_bad = {"surveys not a list": sv_plan(surveys={"id": "S1"}),
          "a record that is not a dict": sv_plan(surveys=["S1"]),
          "no id": sv_plan(surveys=[{"no": 1}]),
          "an id too long": sv_plan(surveys=[{"id": "S" * 40, "no": 1}]),
          "no number": sv_plan(surveys=[{"id": "S1"}]),
          "a number that is a bool": sv_plan(surveys=[{"id": "S1", "no": True}]),
          "number zero": sv_plan(surveys=[{"id": "S1", "no": 0}]),
          "a repeated id": sv_plan(surveys=[{"id": "S1", "no": 1}, {"id": "S1", "no": 2}]),
          "a repeated number": sv_plan(surveys=[{"id": "S1", "no": 1}, {"id": "S2", "no": 1}]),
          "a name too long": sv_plan(surveys=[{"id": "S1", "no": 1, "name": "x" * 200}]),
          "a pattern corner that is not a position": sv_plan(surveys=[{"id": "S1", "no": 1,
                                                                       "pattern": {"A": {"lat": "n"}}}]),
          "an alignment of 3": sv_plan(surveys=[{"id": "S1", "no": 1, "pattern": {"align": 3}}]),
          "punched as text": sv_plan(surveys=[{"id": "S1", "no": 1, "punched": "yes"}]),
          "a waypoint tagged with a number": sv_plan(waypoints=[dict(SV_WPS[0], sv=5)] + SV_WPS[1:]),
          "a line tagged with nothing": sv_plan(lines=[dict(SV_LINES[0], sv="")] + SV_LINES[1:])}
sv_said = {k: refused(v) for k, v in sv_bad.items()}
check("16b. a survey list or tag that is not what it claims is REFUSED in words and nothing is written",
      all(sv_said.values()) and open(_C.MISSION_PATH, "rb").read() == sv_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:34]) for k, v in sv_said.items()))
for n in os.listdir(os.path.dirname(OTHER)):
    if ".bak" in n:
        os.remove(os.path.join(os.path.dirname(OTHER), n))
UNTAGGED = [{k: v for k, v in w.items() if k != "sv"} for w in SV_WPS]
_C.save_mission(dict(PLAN, waypoints=UNTAGGED, lines=[{k: v for k, v in L.items() if k != "sv"} for L in SV_LINES]))
for n in os.listdir(os.path.dirname(OTHER)):
    if ".bak" in n:
        os.remove(os.path.join(os.path.dirname(OTHER), n))
_C.save_mission(sv_plan())                                       # the same plan, tagged: nothing moved
tag_only = sorted(n for n in os.listdir(os.path.dirname(OTHER)) if ".bak" in n)
_C.save_mission(sv_plan(waypoints=list(reversed(SV_WPS))))       # the same waypoints, run the other way: geometry
moved = sorted(n for n in os.listdir(os.path.dirname(OTHER)) if ".bak" in n)
check("16c. a save that only TAGS the plan takes no backup slot - a real earlier plan is not pushed out of .bak5 for "
      "one that has not changed - while one that changes the order the boat flies still keeps the previous plan",
      tag_only == [] and moved == [os.path.basename(OTHER) + ".bak1"],
      "after tagging: %s; after reordering: %s" % (tag_only, moved))

# 16d-16e. A SURVEY'S OWN SETTINGS (sequenced surveys phase 2, 2026-10-02): what its drawing was punched with - its
# boundary, Max depth, leads and turn shape, Andy's per-survey list - recorded on the survey so the page's edit can put
# them back. They ride the survey record through both dicts (16 already proves the record does) and are type-checked.
ST = {"boundary": [SV_WPS[0], SV_WPS[1], SV_WPS[3]], "max_depth_m": 40, "lead_mode": "s", "lead_in": 10,
      "lead_out": 0, "turn_ease": "eased", "start_t": 1795000000, "duration_h": 24}   # start + duration: 2026-11-19
ST_SURVEYS = [dict(SURVEYS[0], settings=ST), dict(SURVEYS[1], settings=None)]
_, st_err = attempt(_C.save_mission, sv_plan(surveys=ST_SURVEYS))
st_back = _C.load_mission().get("surveys")
check("16d. a survey's SETTINGS - boundary, Max depth, leads in their unit, turn shape - are saved and loaded as they "
      "were, and a survey with none (one from before phase 2) is saved too",
      st_err is None and st_back == ST_SURVEYS,
      "save: %s; loaded %s" % (st_err or "ok", json.dumps(st_back)[:120]))
st_before = open(_C.MISSION_PATH, "rb").read()


def st_plan(**bad):
    return sv_plan(surveys=[dict(SURVEYS[0], settings=dict(ST, **bad))])


st_bad = {"settings that are a list": sv_plan(surveys=[dict(SURVEYS[0], settings=[1])]),
          "a boundary that is not a list": st_plan(boundary={"lat": 1}),
          "a boundary point that is not a position": st_plan(boundary=[SV_WPS[0], {"lat": "x"}]),
          "a negative Max depth": st_plan(max_depth_m=-1),
          "a Max depth that is a bool": st_plan(max_depth_m=True),
          "an infinite lead": st_plan(lead_in=float("inf")),
          "a lead as text": st_plan(lead_out="5"),
          "a lead mode of km": st_plan(lead_mode="km"),
          "a turn shape of spline": st_plan(turn_ease="spline"),
          "a start time as text": st_plan(start_t="09:00"), "a start time of 0": st_plan(start_t=0),
          "a start time that is a bool": st_plan(start_t=True), "an infinite start": st_plan(start_t=float("inf")),
          "a duration of 0": st_plan(duration_h=0), "a duration over a day": st_plan(duration_h=24.5),
          "a duration as text": st_plan(duration_h="2"), "a NaN duration": st_plan(duration_h=float("nan"))}
st_said = {k: refused(v) for k, v in st_bad.items()}
check("16e. a survey's settings that are not what they claim are REFUSED in words, naming the survey, and nothing "
      "is written",
      all(st_said.values()) and all("S1" in v for v in st_said.values())
      and open(_C.MISSION_PATH, "rb").read() == st_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:40]) for k, v in st_said.items()))

# 16f-16g. THE WATER IT WAS CUT AT AND THE BACKWARDS FLAG (sequenced surveys phase 3a, 2026-10-02): a survey records the
# water level its punch was judged at and when, and its settings whether it runs backwards - all through both dicts,
# all type-checked.
W_SURVEYS = [dict(SURVEYS[0], water_m=0.39, punched_at="2026-10-02T21:40:00.000Z", settings=dict(ST, reverse=True),
                  water="cut at +0.39 m, the lowest predicted along it over the next 4.0 h (Stn, 3 km off)"),
             dict(SURVEYS[1], water_m=None, punched_at=None, hold=True)]            # 3b: the hold before S3
_, w_err = attempt(_C.save_mission, sv_plan(surveys=W_SURVEYS))
w_back = _C.load_mission().get("surveys")
check("16f. a survey's water level, where it came from (2026-11-07) and punch time, its BACKWARDS flag and its HOLD before it are saved and loaded as "
      "they were",
      w_err is None and w_back == W_SURVEYS, "save: %s; loaded %s" % (w_err or "ok", json.dumps(w_back)[:140]))
w_before = open(_C.MISSION_PATH, "rb").read()
w_bad = {"a water level as text": sv_plan(surveys=[dict(SURVEYS[0], water_m="0.4")]),
         "a water level that is a bool": sv_plan(surveys=[dict(SURVEYS[0], water_m=True)]),
         "an infinite water level": sv_plan(surveys=[dict(SURVEYS[0], water_m=float("inf"))]),
         "a punch time that is a number": sv_plan(surveys=[dict(SURVEYS[0], punched_at=12)]),
         "a punch time too long": sv_plan(surveys=[dict(SURVEYS[0], punched_at="x" * 60)]),
         "backwards as text": sv_plan(surveys=[dict(SURVEYS[0], settings=dict(ST, reverse="yes"))]),
         "a hold as a number": sv_plan(surveys=[dict(SURVEYS[0], hold=1)]),
         # (2026-11-07) where the level came from: the punch's words, text of at most 400 characters
         "a water note that is a number": sv_plan(surveys=[dict(SURVEYS[0], water=0.4)]),
         "a water note too long": sv_plan(surveys=[dict(SURVEYS[0], water="x" * 401)])}
w_said = {k: refused(v) for k, v in w_bad.items()}
check("16g. a water level or its note, punch time or inverted flag that is not what it claims is REFUSED in words, naming the "
      "survey, and nothing is written",
      all(w_said.values()) and all("S1" in v for v in w_said.values()) and open(_C.MISSION_PATH, "rb").read() == w_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:40]) for k, v in w_said.items()))

# 16h-16i. THE LINES ITS WINDOW DEFERRED (the survey window phase 2, 2026-11-19): a survey records the runs of the lines its
# start time or duration left out of the plan - drawn on the chart, never flown - and the high water a tide line's
# outline was cut at. Both dicts, type-checked; and NOTHING of them is a line or waypoint of the plan.
P_A, P_B = {"lat": SV_WPS[0]["lat"], "lon": SV_WPS[0]["lon"]}, {"lat": SV_WPS[1]["lat"], "lon": SV_WPS[1]["lon"]}
D_SURVEYS = [dict(SURVEYS[0], deferred=[{"i": 2, "a": P_A, "b": P_B, "why": "tide"},
                                        {"i": 4, "a": P_B, "b": P_A, "why": "time"}], deferred_high_m=1.37,
                  deferred_cut=67),        # (the deferred lines its record could not hold - the review of 2026-11-29)
             dict(SURVEYS[1], deferred=None, deferred_high_m=None)]
d_plan = sv_plan(surveys=D_SURVEYS)
_, d_err = attempt(_C.save_mission, d_plan)
d_loaded = _C.load_mission()
check("16h. the lines a survey's window DEFERRED and the high water they were outlined at are saved and loaded as they "
      "were - and they add no line or waypoint to the plan",
      d_err is None and d_loaded.get("surveys") == D_SURVEYS
      and len(d_loaded.get("lines") or []) == len(d_plan.get("lines") or [])
      and len(d_loaded.get("waypoints") or []) == len(d_plan.get("waypoints") or []),
      "save: %s; loaded %s" % (d_err or "ok", json.dumps(d_loaded.get("surveys"))[:140]))
d_before = open(_C.MISSION_PATH, "rb").read()
d_run = {"i": 2, "a": P_A, "b": P_B, "why": "tide"}
d_bad = {"deferred lines not a list": sv_plan(surveys=[dict(SURVEYS[0], deferred={"i": 2})]),
         "too many deferred runs": sv_plan(surveys=[dict(SURVEYS[0], deferred=[d_run] * (_C.SURVEY_DEFERRED_MAX + 1))]),
         "a deferred run with no end": sv_plan(surveys=[dict(SURVEYS[0], deferred=[dict(d_run, b=None)])]),
         "a deferred run off the globe": sv_plan(surveys=[dict(SURVEYS[0], deferred=[dict(d_run, a={"lat": 95, "lon": 0})])]),
         "a deferred run for no reason": sv_plan(surveys=[dict(SURVEYS[0], deferred=[dict(d_run, why="struck")])]),
         "a deferred run's line as text": sv_plan(surveys=[dict(SURVEYS[0], deferred=[dict(d_run, i="2")])]),
         "a deferred run's line a bool": sv_plan(surveys=[dict(SURVEYS[0], deferred=[dict(d_run, i=True)])]),
         "a deferred run's line negative": sv_plan(surveys=[dict(SURVEYS[0], deferred=[dict(d_run, i=-1)])]),
         "a deferred run that is a list": sv_plan(surveys=[dict(SURVEYS[0], deferred=[[P_A, P_B]])]),
         "the high water as text": sv_plan(surveys=[dict(SURVEYS[0], deferred_high_m="1.4")]),
         "the high water a bool": sv_plan(surveys=[dict(SURVEYS[0], deferred_high_m=True)]),
         "the high water infinite": sv_plan(surveys=[dict(SURVEYS[0], deferred_high_m=float("inf"))]),
         # (the review of 2026-11-29; on 1f63658 these three were taken as they came)
         "the count left out as text": sv_plan(surveys=[dict(SURVEYS[0], deferred_cut="67")]),
         "the count left out a bool": sv_plan(surveys=[dict(SURVEYS[0], deferred_cut=True)]),
         "the count left out negative": sv_plan(surveys=[dict(SURVEYS[0], deferred_cut=-1)])}
d_said = {k: refused(v) for k, v in d_bad.items()}
check("16i. deferred lines or their high water that are not what they claim are REFUSED in words, naming the survey, "
      "and nothing is written",
      all(d_said.values()) and all("S1" in v for v in d_said.values()) and open(_C.MISSION_PATH, "rb").read() == d_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:40]) for k, v in d_said.items()))

# 16j-16k. PLAN B (the survey window phase 3, 2026-11-19): a deferred line records the water it needs (`need_m`), and a
# Plan B's settings the lines of its drawing it flies (`only`) and the outline they were judged against (`outline_m`).
# Both dicts, type-checked.
B_SURVEYS = [dict(SURVEYS[0], deferred=[dict(d_run, need_m=0.45), dict(d_run, i=4, why="time", need_m=-0.1),
                                        dict(d_run, i=5, need_m=None), dict(d_run, i=6)], deferred_high_m=1.2,
                  settings=dict(ST, only=[1, 3, 7], outline_m=1.37)),
             dict(SURVEYS[1], settings=dict(ST, only=None, outline_m=None))]
_, b3_err = attempt(_C.save_mission, sv_plan(surveys=B_SURVEYS))
b3_back = _C.load_mission().get("surveys")
check("16j. the water each deferred line needs, and a Plan B's own lines and outline, are saved and loaded as they were "
      "(none of either, too)",
      b3_err is None and b3_back == B_SURVEYS, "save: %s; loaded %s" % (b3_err or "ok", json.dumps(b3_back)[:160]))
b3_before = open(_C.MISSION_PATH, "rb").read()
b3_bad = {"a need as text": sv_plan(surveys=[dict(SURVEYS[0], deferred=[dict(d_run, need_m="0.4")])]),
          "a need a bool": sv_plan(surveys=[dict(SURVEYS[0], deferred=[dict(d_run, need_m=True)])]),
          "an infinite need": sv_plan(surveys=[dict(SURVEYS[0], deferred=[dict(d_run, need_m=float("inf"))])]),
          "a NaN need": sv_plan(surveys=[dict(SURVEYS[0], deferred=[dict(d_run, need_m=float("nan"))])]),
          "Plan B lines not a list": st_plan(only={"1": 1}),
          "a Plan B line as text": st_plan(only=[1, "3"]),
          "a Plan B line a bool": st_plan(only=[True]),
          "a Plan B line negative": st_plan(only=[2, -1]),
          "a Plan B line a fraction": st_plan(only=[1.5]),
          "too many Plan B lines": st_plan(only=list(range(_C.SURVEY_DEFERRED_MAX + 1))),
          "an outline as text": st_plan(outline_m="1.2"),
          "an outline a bool": st_plan(outline_m=False),
          "an infinite outline": st_plan(outline_m=float("-inf"))}
b3_said = {k: refused(v) for k, v in b3_bad.items()}
check("16k. a need, Plan B lines or an outline that are not what they claim are REFUSED in words, naming the survey, "
      "and nothing is written",
      all(b3_said.values()) and all("S1" in v for v in b3_said.values()) and open(_C.MISSION_PATH, "rb").read() == b3_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:40]) for k, v in b3_said.items()))

# 16l-16m. THE PHASE 3 REVIEW (2026-11-20): a need that is only the lowest level a line was ASKED at is marked
# (`need_floor`), and a Plan B's settings carry the level its first plan was CUT at, which its Max depth stays anchored
# to (`outline_low_m`). Saved and loaded as they are; types checked.
R_SURVEYS = [dict(SURVEYS[0], deferred=[dict(d_run, i=4, why="time", need_m=-0.3, need_floor=True),
                                        dict(d_run, i=5, why="time", need_m=0.5), dict(d_run, need_m=0.45, need_floor=False)],
                  deferred_high_m=1.2, settings=dict(ST, only=[4, 5], outline_m=1.2, outline_low_m=-0.25)),
             dict(SURVEYS[1], settings=dict(ST, only=None, outline_m=None, outline_low_m=None))]
_, r3_err = attempt(_C.save_mission, sv_plan(surveys=R_SURVEYS))
r3_back = _C.load_mission().get("surveys")
check("16l. a need marked as only the floor it was asked at, and the level a Plan B's Max depth is anchored at, are "
      "saved and loaded as they were (none of either, too)",
      r3_err is None and r3_back == R_SURVEYS, "save: %s; loaded %s" % (r3_err or "ok", json.dumps(r3_back)[:160]))
r3_before = open(_C.MISSION_PATH, "rb").read()
r3_bad = {"a floor mark as text": sv_plan(surveys=[dict(SURVEYS[0], deferred=[dict(d_run, need_m=0.1, need_floor="yes")])]),
          "a floor mark a number": sv_plan(surveys=[dict(SURVEYS[0], deferred=[dict(d_run, need_m=0.1, need_floor=1)])]),
          "the anchor as text": sv_plan(surveys=[dict(SURVEYS[0], settings=dict(ST, outline_low_m="0.2"))]),
          "the anchor a bool": sv_plan(surveys=[dict(SURVEYS[0], settings=dict(ST, outline_low_m=False))]),
          "the anchor infinite": sv_plan(surveys=[dict(SURVEYS[0], settings=dict(ST, outline_low_m=float("-inf")))]),
          "the anchor not a number": sv_plan(surveys=[dict(SURVEYS[0], settings=dict(ST, outline_low_m=float("nan")))])}
r3_said = {k: refused(v) for k, v in r3_bad.items()}
check("16m. a floor mark or an anchor level that is not what it claims is REFUSED in words, naming the survey, and "
      "nothing is written",
      all(r3_said.values()) and all("S1" in v for v in r3_said.values()) and open(_C.MISSION_PATH, "rb").read() == r3_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:40]) for k, v in r3_said.items()))

# 16m2-16m3. A TANK GROUP (item 10 of the corrective plan of 2026-12-21: "When the lines far exceed one tank, sub-tile the
# survey into tank-sized groups, nearest HOME first"). A survey split for fuel is several surveys, each the lines of the
# drawing in its settings' `only`, and `tank` says which part of which survey it is and whether its last punch found it
# over one tank. The page reads it (the row's words, the wait at home with no start time: tests/tank_groups.js); here it
# is saved and loaded as it is, types checked.
T_SURVEYS = [dict(SURVEYS[0], hold=False, settings=dict(ST, only=[0, 1, 2], tank={"of": "S1 T01", "part": 1, "parts": 2})),
             dict(SURVEYS[1], hold=True, wait="home",
                  settings=dict(ST, only=[3, 4], tank={"of": "S1 T01", "part": 2, "parts": 2, "over": True}))]
_, t3_err = attempt(_C.save_mission, sv_plan(surveys=T_SURVEYS))
t3_back = _C.load_mission().get("surveys")
check("16m2. a tank group's mark - which part of which survey it is, and that it is over one tank - is saved and loaded "
      "as it was",
      t3_err is None and t3_back == T_SURVEYS, "save: %s; loaded %s" % (t3_err or "ok", json.dumps(t3_back)[:160]))
t3_before = open(_C.MISSION_PATH, "rb").read()
t3_bad = {"a mark that is text": st_plan(tank="2 of 3"),
          "a mark that is a list": st_plan(tank=[2, 3]),
          "no part": st_plan(tank={"of": "S1", "parts": 3}),
          "part 0": st_plan(tank={"of": "S1", "part": 0, "parts": 3}),
          "a part past its parts": st_plan(tank={"of": "S1", "part": 4, "parts": 3}),
          "a part a fraction": st_plan(tank={"of": "S1", "part": 1.5, "parts": 3}),
          "a part a bool": st_plan(tank={"of": "S1", "part": True, "parts": 3}),
          "parts as text": st_plan(tank={"of": "S1", "part": 1, "parts": "3"}),
          "no survey named": st_plan(tank={"part": 1, "parts": 3}),
          "a survey's name a number": st_plan(tank={"of": 7, "part": 1, "parts": 3}),
          "a name too long": st_plan(tank={"of": "x" * (_C.SURVEY_NAME_MAX + _C.SURVEY_ID_MAX + 1), "part": 1, "parts": 3}),
          "over as text": st_plan(tank={"of": "S1", "part": 1, "parts": 3, "over": "yes"})}
t3_said = {k: refused(v) for k, v in t3_bad.items()}
check("16m3. a tank group's mark that is not what it claims is REFUSED in words, naming the survey, and nothing is "
      "written",
      all(t3_said.values()) and all("S1" in v and "tank group" in v for v in t3_said.values())
      and open(_C.MISSION_PATH, "rb").read() == t3_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:40]) for k, v in t3_said.items()))

# 16n-16o. THE WAIT (2026-11-20, the survey window phase 4; Andy: "Provide a hold point for the ASV to loiter while
# waiting or offer a RTH for refuel/wait"). How a survey waits for its start is the survey's own - `wait`, "home" or
# "loiter" (absent: loiter) - saved and loaded as it is, so a page reloaded mid-plan sends her where it was set to.
W_SURVEYS = [dict(SURVEYS[0], wait="home"), dict(SURVEYS[1], wait="loiter")]
_, w4_err = attempt(_C.save_mission, sv_plan(surveys=W_SURVEYS))
w4_back = _C.load_mission().get("surveys")
check("16n. how a survey waits for its start (at home, or loitering near it) is saved and loaded as it was",
      w4_err is None and w4_back == W_SURVEYS, "save: %s; loaded %s" % (w4_err or "ok", json.dumps(w4_back)[:160]))
w4_before = open(_C.MISSION_PATH, "rb").read()
w4_bad = {"a place that is neither": sv_plan(surveys=[dict(SURVEYS[0], wait="dock")]),
          "a wait as a bool": sv_plan(surveys=[dict(SURVEYS[0], wait=True)]),
          "a wait as a number": sv_plan(surveys=[dict(SURVEYS[0], wait=1)]),
          "a wait as a list": sv_plan(surveys=[dict(SURVEYS[0], wait=["home"])]),
          "an empty wait": sv_plan(surveys=[dict(SURVEYS[0], wait="")])}
w4_said = {k: refused(v) for k, v in w4_bad.items()}
check("16o. a wait that is neither \"loiter\" nor \"home\" is REFUSED in words, naming the survey, and nothing is "
      "written",
      all(w4_said.values()) and all("S1" in v and "wait" in v for v in w4_said.values())
      and open(_C.MISSION_PATH, "rb").read() == w4_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:40]) for k, v in w4_said.items()))

# 16p-16q. THE NO-WAKE SPEED (2026-11-20; Andy: "ASV speed reductions though no wake zones should be anchored on actual
# vessel speed rather than the 'low' state"): the knots a speed zone with no number is flown at, the plan's `no_wake_kn` -
# saved and loaded as set, the default where a plan names none or holds one that is not a speed; a save naming a bad one
# is REFUSED (static/js/speedzones.js noWakeKnOf is the page's half; tests/speed_zones.js 2e pins every whitelist).
_, nw_err = attempt(_C.save_mission, dict(PLAN, no_wake_kn=4.5))
nw_back = _C.load_mission().get("no_wake_kn")
_C.save_mission(dict(PLAN))
nw_none = _C.load_mission().get("no_wake_kn")
nw_norm = [_C._no_wake_kn(v) for v in (4.5, 4.04, 6, 30, 0, -2, 31, None, True, float("nan"), "6")]
check("16p. the plan's No-wake speed is saved and loaded as set (4.5 kn); a plan naming none reads as the default 5, and "
      "so does one holding anything but a speed in (0, 30] knots",
      nw_err is None and nw_back == 4.5 and nw_none == 5.0 and nw_norm == [4.5, 4.0, 6.0, 30.0] + [5.0] * 7,
      "save: %s; loaded %r, none %r; %r" % (nw_err or "ok", nw_back, nw_none, nw_norm))
nw_before = open(_C.MISSION_PATH, "rb").read()
nw_said = {k: refused(dict(PLAN, no_wake_kn=v)) for k, v in
           (("zero", 0), ("negative", -1), ("over 30", 31), ("a bool", True), ("a string", "5"), ("NaN", float("nan")))}
check("16q. a No-wake speed that is not a speed in (0, 30] knots is REFUSED in words, and nothing is written",
      all("no_wake_kn" in v for v in nw_said.values()) and open(_C.MISSION_PATH, "rb").read() == nw_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:50]) for k, v in nw_said.items()))

# 16r-16s. THE RADIUS A SURVEY'S TURNS WERE BUILT AT (turn_r_m): the punch's own, stamped at Add to plan, so the page's
# turn-speed check can tell a survey rebuilt for the speed set now from one built for a slower one. Through both dicts;
# anything but a positive number of meters refused.
TR_SURVEYS = [dict(SURVEYS[0], turn_r_m=4.814), dict(SURVEYS[1], turn_r_m=None)]
_, tr_err = attempt(_C.save_mission, sv_plan(surveys=TR_SURVEYS))
tr_back = _C.load_mission().get("surveys")
check("16r. a survey's turn radius - the radius its punch built the turns at - is saved and loaded as it was",
      tr_err is None and tr_back == TR_SURVEYS, "save: %s; loaded %s" % (tr_err or "ok", json.dumps(tr_back)[:140]))
tr_before = open(_C.MISSION_PATH, "rb").read()
tr_said = {k: refused(sv_plan(surveys=[dict(SURVEYS[0], turn_r_m=v)])) for k, v in
           (("text", "4.8"), ("a bool", True), ("zero", 0), ("negative", -2.0), ("infinite", float("inf")),
            ("NaN", float("nan")))}
check("16s. a turn radius that is not a positive number of meters is REFUSED in words, naming the survey, and nothing "
      "is written",
      all(tr_said.values()) and all("S1" in v and "turn radius" in v for v in tr_said.values())
      and open(_C.MISSION_PATH, "rb").read() == tr_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:50]) for k, v in tr_said.items()))

# 16t-16u. AN AREA'S HOLES (2026-12-11, step 6 of the outstanding list; the operator's call, "Cut lines at holes"): the
# plan's `boundary_holes` and a survey's settings' `holes` - rings of 3 or more positions, at most AREA_HOLES_MAX of
# them - saved and loaded as they were (a plan saved without them reads none); anything else REFUSED in words.
HR1 = [{"lat": 43.062, "lon": -70.695}, {"lat": 43.062, "lon": -70.693}, {"lat": 43.063, "lon": -70.693}]
HO_SURVEYS = [dict(SURVEYS[0], settings=dict(ST, holes=[HR1])), dict(SURVEYS[1], settings=None)]
_, ho_err = attempt(_C.save_mission, sv_plan(surveys=HO_SURVEYS, boundary=[SV_WPS[0], SV_WPS[1], SV_WPS[3]],
                                              boundary_closed=True, boundary_holes=[HR1]))
ho_back = _C.load_mission()
_C.save_mission(dict(PLAN))
ho_view = _C.load_mission()
ho_none = ho_view.get("boundary_holes")
check("16t. AN AREA'S HOLES are saved and loaded as they were - the plan's own (boundary_holes) and a survey's in its "
      "settings (holes); a plan saved without them reads none, and so does no plan at all, which answers every field "
      "a saved plan does",
      ho_err is None and ho_back.get("boundary_holes") == [HR1] and ho_back.get("surveys") == HO_SURVEYS and ho_none == []
      and EMPTY1.get("boundary_holes") == [] and sorted(EMPTY1) == sorted(ho_view),
      "save: %s; loaded %r / %s; none %r; no plan %r, its fields unlike a saved plan's: %s"
      % (ho_err or "ok", ho_back.get("boundary_holes"), json.dumps(ho_back.get("surveys"))[:120], ho_none,
         EMPTY1.get("boundary_holes"), sorted(set(EMPTY1) ^ set(ho_view))))
ho_before = open(_C.MISSION_PATH, "rb").read()
ho_said = {}
for k, v in (("not a list", {"lat": 1}), ("a ring of two", [HR1[:2]]), ("a ring not a list", ["x"]),
             ("a corner not a position", [HR1[:2] + [{"lat": "x", "lon": 0}]]),
             ("one hole too many", [HR1] * (_C.AREA_HOLES_MAX + 1)),
             ("a ring of a corner too many", [[{"lat": 43.0, "lon": -70.0 + i * 1e-6} for i in range(_C.AREA_PTS_MAX + 1)]])):
    ho_said["the plan's, " + k] = refused(dict(PLAN, boundary_holes=v))
    ho_said["a survey's, " + k] = refused(sv_plan(surveys=[dict(SURVEYS[0], settings=dict(ST, holes=v))]))
check("16u. holes that are not rings of 3 to %d positions, at most %d of them, are REFUSED in words - the plan's and a "
      "survey's (naming it) - and nothing is written" % (_C.AREA_PTS_MAX, _C.AREA_HOLES_MAX),
      all("holes" in v for v in ho_said.values()) and all("S1" in v for k, v in ho_said.items() if k.startswith("a survey"))
      and open(_C.MISSION_PATH, "rb").read() == ho_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:40]) for k, v in ho_said.items()))

# 17-17b. THE SURVEY BREAK-OFFS (2026-10-11, Andy: "When an ASV breaks off a survey to RTH for refueling the survey
# departure point must be recorded"). The page banks each on the plan - so a page reloaded or a console restarted while
# she is refueled still offers Continue - and they ride both dicts and are type-checked like the surveys.
# PROVEN BY MUTATION: four mutations RUN on scratch copies, all caught - not saved -> 17; not loaded -> 17; a remainder's
# positions not checked -> 17b; a line's direction not checked -> 17b.
BRK = {"id": "Bx1", "t": 1791721000000, "why": "fuel", "sv": "S1", "no": 1, "name": "North basin", "line_no": 2,
       "line": {"a": SV_WPS[2], "b": SV_WPS[3], "along": 129.5, "fwd": 1}, "at": SV_WPS[2],
       "route": [dict(w, turn=True) for w in SV_WPS[3:6]], "level": 49.6, "unit": "L"}
BRK2 = dict(BRK, id="Bx2", why="rth", sv="S3", no=3, line=None, level=None, unit=None)
_, b_err = attempt(_C.save_mission, sv_plan(breaks=[BRK, BRK2]))
b_back = _C.load_mission().get("breaks")
check("17. the plan's SURVEY BREAK-OFFS - where she left each survey for an RTH, and what she had still to fly - are "
      "saved and loaded as they were (a break-off between lines has no line)",
      b_err is None and b_back == [BRK, BRK2], "save: %s; loaded %s" % (b_err or "ok", json.dumps(b_back)[:140]))
b_before = open(_C.MISSION_PATH, "rb").read()
b_bad = {"not a list": sv_plan(breaks={"id": "B"}),
         "four of them": sv_plan(breaks=[dict(BRK, id="B%d" % i) for i in range(4)]),
         "a record that is not one": sv_plan(breaks=["B"]),
         "no remainder": sv_plan(breaks=[dict(BRK, route=[])]),
         "a remainder with a non-position": sv_plan(breaks=[dict(BRK, route=[{"lat": 91, "lon": 0}])]),
         "a line with no direction": sv_plan(breaks=[dict(BRK, line=dict(BRK["line"], fwd=0))]),
         "a line with an end missing": sv_plan(breaks=[dict(BRK, line={"a": SV_WPS[2], "along": 1, "fwd": 1})]),
         "a position that is not one": sv_plan(breaks=[dict(BRK, at={"lat": "x", "lon": 0})]),
         "an infinite level": sv_plan(breaks=[dict(BRK, level=float("inf"))]),
         "a level that is a bool": sv_plan(breaks=[dict(BRK, level=True)]),
         "a name too long": sv_plan(breaks=[dict(BRK, name="x" * 200)])}
b_said = {k: refused(v) for k, v in b_bad.items()}
check("17b. a break-off that is not what it claims is REFUSED in words and nothing is written",
      all(b_said.values()) and open(_C.MISSION_PATH, "rb").read() == b_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:36]) for k, v in b_said.items()))

# 17c-17d. THE PASSAGE BEING SAILED (2026-10-12, Andy: "Step 5" of the long-transit plan). The page keeps it on the plan
# - which section she is on, where she left it - so a page reloaded or a console restarted mid-passage keeps it; it rides
# both dicts and is type-checked like the break-offs.
PSG = {"id": "Pk1", "t": 1791830000000, "kn": 7, "floor_m": 3.15, "state": "stopped", "sent": 1, "sec": 1, "base": 4,
       "points": [dict(SV_WPS[0], port=True, t=0), dict(SV_WPS[2], port=False, t=1), dict(SV_WPS[4], port=True, t=2)],
       "sections": [{"from": SV_WPS[0], "to": SV_WPS[2], "via": [SV_WPS[1]], "end": "hold", "port": None, "lengthM": 20000},
                    {"from": SV_WPS[2], "to": SV_WPS[4], "via": [], "end": "port", "port": 2, "lengthM": 19000}],
       "end": SV_WPS[4], "route": SV_WPS[2:5], "note": "",
       "breakoff": {"sec": 1, "at": SV_WPS[3], "t": 1791830100000, "why": "a Go-To", "port": None}}
_, p_err = attempt(_C.save_mission, sv_plan(passage=PSG))
p_back = _C.load_mission().get("passage")
_, p_err0 = attempt(_C.save_mission, sv_plan(passage=None))
p_none = _C.load_mission().get("passage")
check("17c. the plan's PASSAGE BEING SAILED - its sections, where it stands, where she left it - is saved and loaded as "
      "it was; none is none",
      p_err is None and p_back == PSG and p_err0 is None and p_none is None,
      "save: %s; loaded %s; none: %s" % (p_err or "ok", json.dumps(p_back)[:120], p_none))
p_before = open(_C.MISSION_PATH, "rb").read()
p_bad = {"not a record": sv_plan(passage=[PSG]),
         "a state the page does not know": sv_plan(passage=dict(PSG, state="sailing")),
         "one point": sv_plan(passage=dict(PSG, points=PSG["points"][:1])),
         "no sections": sv_plan(passage=dict(PSG, sections=[])),
         "a section with no end": sv_plan(passage=dict(PSG, sections=[dict(PSG["sections"][0], to=None)])),
         "a section ending neither at a hold nor a port": sv_plan(passage=dict(PSG, sections=[dict(PSG["sections"][0], end="sea")])),
         "a turning point that is not a position": sv_plan(passage=dict(PSG, sections=[dict(PSG["sections"][0], via=[{"lat": 91, "lon": 0}])])),
         "a route with a non-position": sv_plan(passage=dict(PSG, route=[{"lat": "x", "lon": 0}])),
         "a break-off with no position": sv_plan(passage=dict(PSG, breakoff={"sec": 1, "why": "x"})),
         "a divert's hold point that is not one": sv_plan(passage=dict(PSG, breakoff=dict(PSG["breakoff"], to={"lat": 0}))),
         "an infinite section index": sv_plan(passage=dict(PSG, sent=float("inf"))),
         "a note too long": sv_plan(passage=dict(PSG, note="x" * 500))}
p_said = {k: refused(v) for k, v in p_bad.items()}
check("17d. a passage that is not what it claims is REFUSED in words and nothing is written",
      all(p_said.values()) and open(_C.MISSION_PATH, "rb").read() == p_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:36]) for k, v in p_said.items()))

# 17g. THE SURVEY TAB'S SWITCH (2026-10-16, Andy: a bounded survey "should have a draw mode or an input mode for
# pre-drawn surveys. Otherwise, allow the unbounded survey pattern 3 point draw functionality"): `survey_bounded` rides
# BOTH dicts - Bounded and Pattern each saved and loaded as they were, and a plan with none (or not a yes/no) loads None,
# which the page reads from the area as it always applied (tests/plan_save.js 5b).
sb = {}
for v in (True, False, None, "yes"):
    _, e = attempt(_C.save_mission, sv_plan(survey_bounded=v))
    on_disk = json.loads(open(_C.MISSION_PATH, "rb").read().decode("utf-8")).get("survey_bounded", "MISSING")
    sb[repr(v)] = (e, _C.load_mission().get("survey_bounded", "MISSING"), on_disk)
check("17g. the Survey tab's switch (survey_bounded) is saved and loaded as it was - True, False - and none, or one that "
      "is not a yes/no, is WRITTEN as none and loads None",
      sb["True"] == (None, True, True) and sb["False"] == (None, False, False) and sb["None"] == (None, None, None)
      and sb["'yes'"] == (None, None, None),
      json.dumps({k: list(v) for k, v in sb.items()}))

# 17e-17f. THE WAY HOME ALONG A PASSAGE (2026-10-12, step 6): a passage record of kind "rth" - its sections home, the
# last ending at "home", the passage it runs along (`path`), home, which end home is at, where it left it - and each
# section's water level, kept on the plan the same way.
HOME = dict(PSG, id="Hk1", kind="rth", state="running", breakoff=None, home=SV_WPS[0], homeEnd="start",
            **{"from": {"id": "Pk1", "sec": 1}},
            path=PSG["sections"],
            sections=[{"from": SV_WPS[3], "to": SV_WPS[2], "via": [], "end": "hold", "port": None, "lengthM": 9000,
                       "water_m": -0.21, "water": "-0.21 m, the lowest predicted along it over the next 4.0 h"},
                      {"from": SV_WPS[2], "to": SV_WPS[0], "via": [SV_WPS[1]], "end": "home", "port": None, "lengthM": 20000}])
_, h_err = attempt(_C.save_mission, sv_plan(passage=HOME))
h_back = _C.load_mission().get("passage")
check("17e. the WAY HOME ALONG A PASSAGE - its sections home to home, the passage it runs along, home, where it left "
      "it - and a section's water level are saved and loaded as they were",
      h_err is None and h_back == HOME,
      "save: %s; loaded %s" % (h_err or "ok", json.dumps(h_back)[:120]))
h_before = open(_C.MISSION_PATH, "rb").read()
h_bad = {"a kind the page does not know": sv_plan(passage=dict(HOME, kind="return")),
         "an outbound section ending at home": sv_plan(passage=dict(PSG, sections=[dict(PSG["sections"][0], end="home")])),
         "no home": sv_plan(passage=dict(HOME, home=None)),
         "home at neither end": sv_plan(passage=dict(HOME, homeEnd="middle")),
         "no passage it left": sv_plan(passage=dict(HOME, **{"from": None})),
         "no path": sv_plan(passage=dict(HOME, path=None)),
         "a path section ending at home": sv_plan(passage=dict(HOME, path=[dict(PSG["sections"][0], end="home")])),
         "a water level not a number": sv_plan(passage=dict(HOME, sections=[dict(HOME["sections"][0], water_m=float("nan"))])),
         "a water note too long": sv_plan(passage=dict(HOME, sections=[dict(HOME["sections"][0], water="x" * 500)]))}
h_said = {k: refused(v) for k, v in h_bad.items()}
check("17f. a way home that is not what it claims is REFUSED in words and nothing is written",
      all(h_said.values()) and open(_C.MISSION_PATH, "rb").read() == h_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:36]) for k, v in h_said.items()))

# 18. THE STRUCK COVERAGE RIDES THE PLAN (2026-11-04, the forward-strike: Andy, "the ASV should abandon
# this section of the survey and proceed on to the rest"). The page banks each strike on the plan
# (bankStrike -> mission.strikes) so it survives a reload and a console restart; a record the console
# dropped on save would silently un-bank every strike, and a record that is not what it claims is
# refused in words with nothing written (TYPES ONLY - _check_strikes).
SK18 = {"id": "k123", "t": 1800000000000, "n": 2, "m": 55, "lines": [2, 3],
        "by": ["AIS: X (30 x 8 m, moored)"],
        "wps": [{"lat": 43.001, "lon": -70.9}, {"lat": 43.002, "lon": -70.9}]}
_, e18 = attempt(_C.save_mission, sv_plan(strikes=[SK18]))
m18 = _C.load_mission()
check("18. a struck-coverage record is SAVED and LOADED as it was - the bank survives the reload",
      e18 is None and isinstance(m18.get("strikes"), list) and len(m18["strikes"]) == 1
      and m18["strikes"][0].get("n") == 2 and len(m18["strikes"][0].get("wps") or []) == 2
      and m18["strikes"][0].get("lines") == [2, 3],
      "err %r; strikes %r" % (e18, m18.get("strikes")))
sk_before = open(_C.MISSION_PATH, "rb").read()
sk_bad = {"strikes not a list": sv_plan(strikes={"id": "x"}),
          "too many": sv_plan(strikes=[dict(SK18, id="k%d" % i) for i in range(13)]),
          "a record that is not one": sv_plan(strikes=["x"]),
          "no waypoints": sv_plan(strikes=[dict(SK18, wps=[])]),
          "a waypoint that is not a position": sv_plan(strikes=[dict(SK18, wps=[{"lat": "x", "lon": 0}])]),
          "a count that is not a number": sv_plan(strikes=[dict(SK18, n="two")]),
          "vessels not short texts": sv_plan(strikes=[dict(SK18, by=["y" * 300])])}
sk_said = {k: refused(v) for k, v in sk_bad.items()}
check("18b. a struck-coverage record that is not what it claims is REFUSED in words and nothing is written",
      all(sk_said.values()) and open(_C.MISSION_PATH, "rb").read() == sk_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:36]) for k, v in sk_said.items()))


# 19. THE AREAS FROM A FILE (2026-11-27, Andy: "a GEOJSON boundary survey file may come in with multiple survey areas.
# Generate a process to define each independently and sequence them for survey"). The Survey tab's list of a file's
# areas is kept BESIDE the plan (areas_path, named off MISSION_PATH so --state-dir and --mission move it), not in it:
# every plan save is written whole into the session log, and the list is every area's corners. In TWO files: the list
# (its corners), written at an import and not again, and its STATE (area_state_path) - the run order, the card, the
# carry - written on every change: a region's list is megabytes, and JSON that size holds the console for a while.
def _sq(i):
    a, d = 43.06 + 0.02 * i, 0.01
    return [{"lat": a, "lon": -70.7}, {"lat": a, "lon": -70.7 + d}, {"lat": a + d, "lon": -70.7 + d}, {"lat": a + d, "lon": -70.7}]


AREAS = {"v": 1, "key": "survey_areas.geojson#1800000000000", "file": "survey_areas.geojson", "made": "2026-11-27T22:00:00Z",
         "rows": [{"id": "A1", "name": "AREA-US-001 (part 1 of 2)", "pts": _sq(0), "holes": 0, "in_file": 4, "dropped": 0},
                  {"id": "A2", "name": "AREA-US-001 (part 2 of 2)", "pts": _sq(1), "holes": 2, "in_file": 9, "dropped": 5}],
         "order": ["A2", "A1"], "card": "A2", "carry": {"sp": 25.0, "ang": 90.0, "align": 1}}
_C.MISSION_PATH = os.path.join(TMP, "mission.json")    # (15 re-pointed it with --mission; the plan's own path again)
_C._MISSION_CACHE = None
_, e19 = attempt(_C.save_areas, AREAS)
a19 = _C.load_areas()
_, e19n = attempt(_C.save_areas, None)
a19n = _C.load_areas()
check("19. THE AREAS FROM A FILE are SAVED and LOADED as they were - every area's corners, the run order, the one on the "
      "card, the spacing carried - beside the plan (MISSION_PATH + '.areas.json' and '.areas-state.json', in this suite's "
      "temp folder); none is none",
      e19 is None and a19 == AREAS and e19n is None and a19n is None
      and _C.areas_path() == _C.MISSION_PATH + ".areas.json" and os.path.abspath(_C.areas_path()).startswith(os.path.abspath(TMP))
      and _C.area_state_path() == _C.MISSION_PATH + ".areas-state.json",
      "err %r / %r; back %s; path %s" % (e19, e19n, "same" if a19 == AREAS else repr(a19)[:120], _C.areas_path()))
attempt(_C.save_areas, AREAS)
ar_before = open(_C.areas_path(), "rb").read()
st_before = open(_C.area_state_path(), "rb").read()


def _ar(**over):
    return dict(AREAS, **over)


def _row(i, **over):
    r = [dict(x) for x in AREAS["rows"]]
    r[i] = dict(r[i], **over)
    return r


ar_bad = {"not a list": ["A1"], "no version": _ar(v=2), "no key": _ar(key=""),
          "no areas": _ar(rows=[], order=[], card=None),
          "too many areas": _ar(rows=[dict(AREAS["rows"][0], id="A%d" % i) for i in range(201)], order=[], card=None),
          "two areas one id": _ar(rows=_row(1, id="A1"), order=["A1"], card="A1"),
          "a name too long": _ar(rows=_row(0, name="x" * 121)),
          "two corners": _ar(rows=_row(0, pts=_sq(0)[:2])),
          "a corner not a position": _ar(rows=_row(0, pts=_sq(0)[:3] + [{"lat": 95, "lon": 0}])),
          "too many corners": _ar(rows=_row(0, pts=[{"lat": 43.0, "lon": -70.0 + i * 1e-6} for i in range(20001)])),
          "too many corners in all": _ar(rows=[{"id": "B%d" % i, "name": "", "pts": [{"lat": 43.0 + j * 1e-6, "lon": -70.0 + (j % 2) * 1e-6}
                                                                          for j in range(18800)]} for i in range(8)],
                                         order=[], card=None),
          "holes not a count": _ar(rows=_row(0, holes=-1)),
          "an order naming no area": _ar(order=["A1", "A9"]),
          "an area twice in the order": _ar(order=["A1", "A1"]),
          "the card no area": _ar(card="A9"),
          "a carry with no spacing": _ar(carry={"sp": 0, "ang": 90, "align": 1})}
ar_said = {}
for k, v in ar_bad.items():
    _, err = attempt(_C.save_areas, v)
    ar_said[k] = str(err) if isinstance(err, _C.AreasRefused) else ""
check("19b. an area list that is not what it claims is REFUSED in words and nothing is written",
      all(ar_said.values()) and open(_C.areas_path(), "rb").read() == ar_before
      and open(_C.area_state_path(), "rb").read() == st_before,
      "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:40]) for k, v in ar_said.items()))
# 19f. THE STATE ALONE: written without the list (its bytes untouched), read back with it; a state that is not this
# list's is none, and the areas it names that the list does not hold are dropped; one that is not a state is refused.
ST = {"v": 1, "key": AREAS["key"], "order": ["A1"], "card": "A1", "carry": {"sp": 10.0, "ang": 45.0, "align": 0}}
_, e19f = attempt(_C.save_area_state, ST)
a19f = _C.load_areas()
list_kept = open(_C.areas_path(), "rb").read() == ar_before
# a state POSTED for another list is REFUSED (the review of 2026-11-27, finding 2): its list's import failed here, or it
# is another tab's - written, it named a list not on disk and the held list lost its order, card and carry
st_19f = open(_C.area_state_path(), "rb").read()
_, e19x = attempt(_C.save_area_state, dict(ST, key="another.geojson#1"))
c19x, o19x = _C.Handler._dispatch_post(None, "/api/areas", {"state": dict(ST, key="another.geojson#1")})
st_kept = open(_C.area_state_path(), "rb").read() == st_19f
# ... and one ON DISK naming another list (written there by hand) is read as none
with open(_C.area_state_path(), "w", encoding="utf-8") as f:
    json.dump(dict(ST, key="another.geojson#1"), f)
a19o = _C.load_areas()
with open(_C.area_state_path(), "wb") as f:
    f.write(st_19f)
attempt(_C.save_area_state, dict(ST, order=["A9", "A2"], card="A9"))
a19g = _C.load_areas()
attempt(_C.save_area_state, ST)
st_ok = open(_C.area_state_path(), "rb").read()
st_bad = {"no version": dict(ST, v=0), "no key": dict(ST, key=""), "order not a list": dict(ST, order="A1"),
          "an area twice": dict(ST, order=["A1", "A1"]), "an id not text": dict(ST, order=[1]),
          "a card not text": dict(ST, card=5), "a carry with no spacing": dict(ST, carry={"sp": -1, "ang": 0, "align": 0}),
          "a carry's align a flag": dict(ST, carry={"sp": 5, "ang": 0, "align": True})}
st_said = {}
for k, v in st_bad.items():
    _, err = attempt(_C.save_area_state, v)
    st_said[k] = str(err) if isinstance(err, _C.AreasRefused) else ""
check("19f. the list's STATE is saved ALONE - the list's file untouched - and read back with it; a state POSTED for "
      "another list is REFUSED (409 in words, the state on disk byte-identical); one on disk naming another list is "
      "none (the file's order, nothing on the card); areas it names the list does not hold are dropped; one that is not "
      "a state is REFUSED in words and nothing is written",
      e19f is None and list_kept and a19f["order"] == ["A1"] and a19f["card"] == "A1" and a19f["carry"] == ST["carry"]
      and isinstance(e19x, _C.AreasStale) and "does not hold" in str(e19x) and c19x == 409 and "does not hold" in o19x.get("error", "")
      and st_kept
      and a19f["rows"] == AREAS["rows"]
      and a19o["order"] == ["A1", "A2"] and a19o["card"] is None and a19o["carry"] is None
      and a19g["order"] == ["A2"] and a19g["card"] is None
      and all(st_said.values()) and open(_C.area_state_path(), "rb").read() == st_ok,
      "err %r; kept %s; back %r / other %r / gone %r; %s" % (e19f, list_kept, a19f and a19f.get("order"),
                                                           a19o and a19o.get("order"), a19g and a19g.get("order"),
                                                           "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:30]) for k, v in st_said.items())))
attempt(_C.save_areas, AREAS)
cb = _C._command_body("/api/areas", {"areas": AREAS})
cb_plan = _C._command_body("/api/mission", {"waypoints": []})
check("19c. the area list's COMMAND RECORD is a summary - its key, file, area and corner counts, order and card - never "
      "the corners; every other route's body is recorded as it came",
      cb == {"areas": {"key": AREAS["key"], "file": "survey_areas.geojson", "rows": 2, "corners": 8, "holes": 0, "order": ["A2", "A1"],
                       "card": "A2"}}
      and "pts" not in json.dumps(cb) and cb_plan == {"waypoints": []},
      json.dumps(cb)[:200])
with open(_C.area_state_path(), "w", encoding="utf-8") as f:
    f.write("{ not json")
_, e19s = attempt(_C.load_areas)
with open(_C.areas_path(), "w", encoding="utf-8") as f:
    f.write("{ not json")
_, e19d = attempt(_C.load_areas)
check("19d. an area list - or its state - on disk that cannot be read is said (MissionUnavailable), never taken for none",
      isinstance(e19d, _C.MissionUnavailable) and "could not be read" in str(e19d)
      and isinstance(e19s, _C.MissionUnavailable) and "state" in str(e19s), "%r / %r" % (e19d, e19s))
attempt(_C.save_areas, None)
_, e19n = attempt(_C.save_area_state, ST)
with open(_C.area_state_path(), encoding="utf-8") as f:
    st19n = json.load(f)
check("19g. with NO list held, a state is REFUSED (it names a list the console does not hold) and nothing is written",
      isinstance(e19n, _C.AreasStale) and "it holds none" in str(e19n) and _C.load_areas() is None and st19n is None,
      repr(e19n))
SV19 = [dict(SURVEYS[0], area=AREAS["key"] + "/A2"), SURVEYS[1]]
_, e19e = attempt(_C.save_mission, sv_plan(surveys=SV19))
m19e = _C.load_mission()
check("19e. a survey's AREA tag - the list and area it was defined from - is saved and loaded as it was; one that is not "
      "short text is REFUSED in words",
      e19e is None and m19e["surveys"][0].get("area") == AREAS["key"] + "/A2"
      and "area must be text" in refused(sv_plan(surveys=[dict(SURVEYS[0], area=7), SURVEYS[1]]))
      and "area must be text" in refused(sv_plan(surveys=[dict(SURVEYS[0], area="k" * 241), SURVEYS[1]])),
      "err %r; area %r" % (e19e, (m19e.get("surveys") or [{}])[0].get("area")))

# 19h. AN IMPORT LANDS WHOLE, OR THE LIST IT REPLACED IS PUT BACK (the review of 2026-11-29). The list was written,
#      then its state; a state write refused (a reader holding the file) left the NEW list beside the OLD list's state:
#      503 to the page, the new list's states refused 409, and the old list's accepted 200 over a list not on disk.
attempt(_C.save_areas, AREAS)
held_l, held_s = open(_C.areas_path(), "rb").read(), open(_C.area_state_path(), "rb").read()
NEW19 = dict(AREAS, key="other_areas.geojson#1800000000001", file="other_areas.geojson", order=["A1", "A2"], card="A1")
_wja0 = _C._write_json_atomic


def _state_refused(path, obj, **kw):                  # (**kw: `durable`, which the area writes ask since 2026-12-11)
    if os.path.abspath(path) == os.path.abspath(_C.area_state_path()):
        raise PermissionError(13, "Access is denied (simulated reader holding the area state, every try)")
    return _wja0(path, obj, **kw)


_C._write_json_atomic = _state_refused
try:
    _, e19h = attempt(_C.save_areas, NEW19)
finally:
    _C._write_json_atomic = _wja0
after_l, after_s = open(_C.areas_path(), "rb").read(), open(_C.area_state_path(), "rb").read()
a19h = _C.load_areas()
_, e19h_new = attempt(_C.save_area_state, {"v": 1, "key": NEW19["key"], "order": ["A1"], "card": "A1"})
check("19h. an import whose STATE write fails puts the list it replaced BACK beside that list's own state - the import is "
      "refused, the list held loads as it was, and a state for the list that failed is refused (was: the new list on "
      "disk beside the old list's state)",
      isinstance(e19h, OSError) and after_l == held_l and after_s == held_s and a19h == AREAS
      and isinstance(e19h_new, _C.AreasStale),
      "import %r; list %s, state %s; loads %s; the failed list's state %r"
      % (e19h, "as it was" if after_l == held_l else "CHANGED", "as it was" if after_s == held_s else "CHANGED",
         "the held list" if a19h == AREAS else (a19h or {}).get("key"), e19h_new))
attempt(_C.save_areas, None)
# 19i. AN AREA'S HOLES AND ITS FILE'S LINE SPACING IN THE LIST (2026-12-11, step 6 of the outstanding list): a row's
# `holes_pts` (rings of 3 or more positions, at most AREA_HOLES_MAX, their corners counted in the list's) and `spacing`
# (its file's line_half_width_m, 0.1 to 10 000 m) saved and loaded; the list's record counts the holes, never their
# corners; anything else REFUSED in words, nothing written.
AREAS_H = dict(AREAS, rows=_row(0, holes_pts=[HR1, HR1], spacing=9.5))
_, e19i = attempt(_C.save_areas, AREAS_H)
a19i = _C.load_areas()
cb19i = _C._command_body("/api/areas", {"areas": AREAS_H})
ar_before_i = open(_C.areas_path(), "rb").read()
hp_bad = {"holes not a list": _ar(rows=_row(0, holes_pts={"lat": 1})),
          "a hole of two corners": _ar(rows=_row(0, holes_pts=[HR1[:2]])),
          "a hole's corner not a position": _ar(rows=_row(0, holes_pts=[HR1[:2] + [{"lat": 95, "lon": 0}]])),
          "one hole too many": _ar(rows=_row(0, holes_pts=[HR1] * (_C.AREA_HOLES_MAX + 1))),
          "a spacing of 0": _ar(rows=_row(0, spacing=0)), "a spacing over 10 km": _ar(rows=_row(0, spacing=10001)),
          "a spacing as text": _ar(rows=_row(0, spacing="9")), "a spacing that is a bool": _ar(rows=_row(0, spacing=True)),
          "a NaN spacing": _ar(rows=_row(0, spacing=float("nan"))),
          # each area 4 corners and a hole of 18 800: 150 432 in all, past the list's 150 000 only with its holes'
          "holes past the corners in all": _ar(rows=[{"id": "B%d" % i, "name": "", "pts": _sq(i),
                                                      "holes_pts": [[{"lat": 43.0 + j * 1e-6, "lon": -70.0 + (j % 2) * 1e-6}
                                                                     for j in range(18800)]]} for i in range(8)],
                                               order=[], card=None)}
hp_said = {}
for k, v in hp_bad.items():
    _, err = attempt(_C.save_areas, v)
    hp_said[k] = str(err) if isinstance(err, _C.AreasRefused) else ""
check("19i. AN AREA'S HOLES AND ITS FILE'S LINE SPACING in the list (holes_pts, spacing) are saved and loaded as they "
      "were, and its record counts the holes and never holds their corners; holes that are not rings of positions, too "
      "many, or past the list's corners with the areas', and a spacing not from 0.1 to 10 000 m, are REFUSED in words "
      "and nothing is written",
      e19i is None and a19i is not None and a19i["rows"] == AREAS_H["rows"]
      and cb19i == {"areas": {"key": AREAS["key"], "file": "survey_areas.geojson", "rows": 2, "corners": 8, "holes": 2,
                              "order": ["A2", "A1"], "card": "A2"}}
      and "43.062" not in json.dumps(cb19i)
      and all(hp_said.values()) and open(_C.areas_path(), "rb").read() == ar_before_i,
      "err %r; back %s; record %s; %s" % (e19i, "same" if a19i and a19i["rows"] == AREAS_H["rows"] else "DIFFERENT",
                                          json.dumps(cb19i)[:160],
                                          "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:40]) for k, v in hp_said.items())))
attempt(_C.save_areas, None)

# 20. THE FILES BESIDE THE PLAN KEEP THEIR DAMAGED BYTES TOO (the review of 2026-11-29). ports.json and
#     comms_config.json were read as "none" when they would not parse, and the next save wrote a fresh file over them -
#     the operator's bases survived in no file; one in the wrong SHAPE (a list, a name that was a number) raised out of
#     load_ports at import, and the console did not start. The area files were said (19d) and then overwritten.
import contextlib  # noqa: E402
import io  # noqa: E402
_ports0, _comms0, _PORTS0 = _C.PORTS_PATH, _C.COMMS_CONFIG_PATH, _C.PORTS
_C.PORTS_PATH = os.path.join(TMP, "ports.json")
_C.COMMS_CONFIG_PATH = os.path.join(TMP, "comms_config.json")


def _kept_copy(path, raw):
    """The bytes of the .corrupt- copy of `raw` kept beside `path` (named by its hash), or None."""
    import hashlib
    p = "%s.corrupt-%s" % (path, hashlib.sha1(raw).hexdigest()[:10])
    return open(p, "rb").read() if os.path.exists(p) else None


def _boot(fn):
    """fn() with stderr captured: (its value or the exception, what it said)."""
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        v, e = attempt(fn)
    return (e if e is not None else v), err.getvalue()


PORTS_BAD = b'{"active": "home", "ports": [{"id": "home", "name": "Home pier", "lat": 43.07, "lon": -70.71}, {"id": "b'
COMMS_BAD = b'{"mode": "wifi", "host": "192.0.2.20", "user'
with open(_C.PORTS_PATH, "wb") as f:
    f.write(PORTS_BAD)
with open(_C.COMMS_CONFIG_PATH, "wb") as f:
    f.write(COMMS_BAD)
try:
    p20, said_p = _boot(_C.load_ports)
    c20, said_c = _boot(_C._load_comms_config)
    ports20 = list(p20["ports"]) if isinstance(p20, dict) else p20   # before the append below (the same dict)
    _C.PORTS["ports"].append(_C.validate_port({"name": "Second pier", "lat": 43.0, "lon": -70.7}))
    saved20 = _C.save_ports()                       # the next save writes a fresh registry over the damaged one
    _C._save_comms_config("auto", "", "")
    kept_p, kept_c = _kept_copy(_C.PORTS_PATH, PORTS_BAD), _kept_copy(_C.COMMS_CONFIG_PATH, COMMS_BAD)
    check("20. a ports.json or comms_config.json that will not parse is COPIED ASIDE byte for byte and said, before the "
          "next save writes over it - the console still starts, from the vessel spawn and the comms defaults (was: "
          "read as none, and the operator's bases kept in no file)",
          ports20 == [] and c20 == {"mode": "auto", "host": "", "username": ""}
          and saved20 and kept_p == PORTS_BAD and kept_c == COMMS_BAD
          and "kept as ports.json.corrupt-" in said_p and "kept as comms_config.json.corrupt-" in said_c,
          "ports kept %s, comms kept %s; said %r / %r" % (kept_p == PORTS_BAD, kept_c == COMMS_BAD,
                                                          said_p.strip()[:90], said_c.strip()[:90]))
    shapes = {"a list": b"[]", "ports not a list": b'{"ports": 5}', "ports null": b'{"active": "home", "ports": null}',
              "a name that is a number": b'{"ports": [{"name": 7, "lat": 43, "lon": -70}, '
                                         b'{"name": "Good pier", "lat": 43.1, "lon": -70.7}]}',
              "a model that is a number": b'{"ports": [{"name": "Odd", "lat": 43, "lon": -70, "ofs": 3}, '
                                          b'{"name": "Good pier", "lat": 43.1, "lon": -70.7}]}'}
    shaped = {}
    for k, raw in shapes.items():
        with open(_C.PORTS_PATH, "wb") as f:
            f.write(raw)
        r, _said = _boot(_C.load_ports)
        shaped[k] = (sorted(p["name"] for p in r["ports"]) if isinstance(r, dict)
                     else "RAISED %s: %s" % (type(r).__name__, r))
        if _kept_copy(_C.PORTS_PATH, raw) == raw:
            shaped[k] = (shaped[k], "kept")
    COMMS_ODD = b'{"mode": 5, "host": ["x"], "username": "op"}'
    with open(_C.COMMS_CONFIG_PATH, "wb") as f:
        f.write(COMMS_ODD)
    c20b, said_c20b = _boot(_C._load_comms_config)
    with open(_C.COMMS_CONFIG_PATH, "wb") as f:     # ... and the file as the settings page writes it: neither
        f.write(b'{"mode": "wifi", "host": "192.0.2.20", "username": "op"}')
    c20b_ok, said_c20b_ok = _boot(_C._load_comms_config)
    check("20b. a ports.json in the wrong SHAPE does not stop the console: a list, or ports null or not a list, reads as no "
          "ports, a row with a name or model that is not text is skipped in words and the good rows load - each file KEPT "
          "as it was, since the next save writes it without what was skipped; a comms field that is not text is its "
          "default, SAID, and the file kept the same way; a whole comms file is neither (was: AttributeError out of "
          "load_ports at import; then ports null and the comms defaults unsaid, and written over)",
          shaped == {"a list": ([], "kept"), "ports not a list": ([], "kept"), "ports null": ([], "kept"),
                     "a name that is a number": (["Good pier"], "kept"), "a model that is a number": (["Good pier"], "kept")}
          and c20b == {"mode": "auto", "host": "", "username": "op"}
          and "its mode, host are not text" in said_c20b and _kept_copy(_C.COMMS_CONFIG_PATH, COMMS_ODD) == COMMS_ODD
          and c20b_ok == {"mode": "wifi", "host": "192.0.2.20", "username": "op"} and said_c20b_ok == "",
          "%s; comms %r, said %r; a whole one %r, said %r" % (shaped, c20b, said_c20b.strip()[:120], c20b_ok,
                                                             said_c20b_ok.strip()[:60]))
    with open(_C.areas_path(), "wb") as f:
        f.write(b'{"v": 1, "key": "trunc')
    _, e20c = attempt(_C.load_areas)
    check("20c. ... and an area list that will not parse is copied aside too, and its refusal names the copy - the next "
          "import writes over it (19d said it, and kept nothing)",
          isinstance(e20c, _C.MissionUnavailable) and _kept_copy(_C.areas_path(), b'{"v": 1, "key": "trunc') == b'{"v": 1, "key": "trunc'
          and "kept as mission.json.areas.json.corrupt-" in str(e20c), repr(e20c)[:160])
    # 20d. ... and an EMPTY file is said as empty and NOT copied: there is nothing in it to keep (roc_persist 15c - the
    # ROC store's copy of nothing left nul.corrupt-da39a3ee5e where a suite ran; these are the console's own readers).
    NOTHING = ".corrupt-da39a3ee5e"                 # a copy named by the sha1 of no bytes at all

    def _copies_of_nothing():
        return {n for d in {TMP, os.path.dirname(_C.areas_path())} for n in os.listdir(d) if n.endswith(NOTHING)}
    before20d = _copies_of_nothing()
    for pth in (_C.PORTS_PATH, _C.COMMS_CONFIG_PATH, _C.areas_path()):
        with open(pth, "wb") as f:
            f.write(b"")
    p20d, said_p20d = _boot(_C.load_ports)
    c20d, said_c20d = _boot(_C._load_comms_config)
    _, e20d = attempt(_C.load_areas)
    new20d = sorted(_copies_of_nothing() - before20d)
    check("20d. ... and an EMPTY ports.json, comms_config.json or area list is said as empty and NOT copied aside - "
          "there is nothing in it to keep (was: a `.corrupt-` copy of nothing, said as kept)",
          isinstance(p20d, dict) and p20d.get("ports") == [] and c20d == {"mode": "auto", "host": "", "username": ""}
          and "ports.json is empty" in said_p20d and "comms_config.json is empty" in said_c20d
          and isinstance(e20d, _C.MissionUnavailable) and "it is empty" in str(e20d) and new20d == [],
          "ports %r, said %r; comms %r, said %r; area list %r; copies of nothing %s"
          % (p20d.get("ports") if isinstance(p20d, dict) else p20d, said_p20d.strip()[:70], c20d,
             said_c20d.strip()[:70], str(e20d)[:90], new20d))
finally:
    _C.PORTS_PATH, _C.COMMS_CONFIG_PATH, _C.PORTS = _ports0, _comms0, _PORTS0   # nothing re-read from the app folder
    attempt(_C.save_areas, None)


# 21. THE WAYPOINT RADII ARE THE HULL'S UNTIL THE OPERATOR TYPES ONE (2026-11-30, Andy: Arrival m and Approach m
# 2 m on the small-class boat and BEN, 4 m on the DriX). Each radius rides the plan with a flag; one not typed is
# resolved against the hull in force at every READ, so a hull switch moves it with no write; a plan with no flag -
# saved before them, or by a tab loaded before them - is read by its VALUE (asv_console.py _radii_of). The hull is
# stood in by the two numbers apply_vessel publishes, and put back after.
_hull0 = (_C.ARRIVAL_DEFAULT_M, _C.WP_APPROACH_M)


def _as_hull(arrival, approach):
    _C.ARRIVAL_DEFAULT_M, _C.WP_APPROACH_M = arrival, approach


def _radii(m):
    return (m.get("arrival_radius_m"), m.get("arrival_radius_set"), m.get("approach_radius_m"),
            m.get("approach_radius_set"))


def _legacy_file(**radii):
    """A plan file as one written before the flags: the radii given, no flag beside either."""
    with open(_C.MISSION_PATH, "w", encoding="utf-8") as f:
        json.dump(dict(PLAN, **radii), f)


try:
    _as_hull(4.0, 4.0)                                                     # a DriX
    _, e21 = attempt(_C.save_mission, dict(PLAN, arrival_radius_m=2, approach_radius_m=1,
                                           arrival_radius_set=False, approach_radius_set=False))
    disk21 = json.load(open(_C.MISSION_PATH, encoding="utf-8"))
    v21 = _C.load_mission()
    check("21. a radius the operator did NOT type is the HULL'S: saved with its flag False and read back as the hull "
          "in force has it - 4 m on a DriX, whatever number came beside the flag",
          e21 is None and _radii(v21) == (4.0, False, 4.0, False) and _radii(disk21) == (4.0, False, 4.0, False),
          "err %r; view %r; file %r" % (e21, _radii(v21), _radii(disk21)))
    before21b = open(_C.MISSION_PATH, "rb").read()
    _as_hull(2.0, 2.0)                                                     # switched: the small-class boat, or BEN
    p21b = _C.mission_params()                                             # the cached plan, not re-read
    v21b = _C.load_mission()
    check("21b. ... and it FOLLOWS the hull: switched to a 2 m hull, the command paths' cached plan (mission_params) "
          "and a fresh read both say 2 m, and nothing was written",
          _radii(p21b) == (2.0, False, 2.0, False) and _radii(v21b) == (2.0, False, 2.0, False)
          and open(_C.MISSION_PATH, "rb").read() == before21b,
          "cached %r; read %r" % (_radii(p21b), _radii(v21b)))
    _, e21c = attempt(_C.save_mission, dict(PLAN, arrival_radius_m=5, approach_radius_m=1.5,
                                            arrival_radius_set=True, approach_radius_set=True))
    v21c2 = _C.load_mission()
    _as_hull(4.0, 4.0)
    p21c4, v21c4 = _C.mission_params(), _C.load_mission()
    check("21c. a radius the operator TYPED stays as typed whatever the hull - 5 m (a value the old hulls shipped, so "
          "the FLAG decides, not the number) and 1.5 m, on a 2 m hull and a 4 m one",
          e21c is None and _radii(v21c2) == (5.0, True, 1.5, True) == _radii(v21c4) == _radii(p21c4),
          "err %r; 2 m hull %r; 4 m hull %r, cached %r" % (e21c, _radii(v21c2), _radii(v21c4), _radii(p21c4)))
    # On a DriX (4/4): every value a default path ever wrote reads as hers; any other was typed and stays.
    LEG = [({"arrival_radius_m": 2, "approach_radius_m": 1}, (4.0, False, 4.0, False), "the page's 2/1"),
           ({"arrival_radius_m": 5, "approach_radius_m": 3}, (4.0, False, 4.0, False), "BEN's old 5/3"),
           ({"arrival_radius_m": 5, "approach_radius_m": 6}, (4.0, False, 4.0, False), "the DriX's old 5/6"),
           ({"arrival_radius_m": 4, "approach_radius_m": 4}, (4.0, False, 4.0, False), "the hull's own now"),
           ({}, (4.0, False, 4.0, False), "none at all"),
           ({"arrival_radius_m": 0, "approach_radius_m": None}, (4.0, False, 4.0, False), "0 and null"),
           ({"arrival_radius_m": 3, "approach_radius_m": 1.5}, (3.0, True, 1.5, True), "typed 3/1.5"),
           ({"arrival_radius_m": 7, "approach_radius_m": 3}, (7.0, True, 4.0, False), "typed 7, BEN's old 3")]
    got21d = []
    for radii, want, what in LEG:
        _legacy_file(**radii)
        got21d.append((what, _radii(_C.load_mission()), want))
    check("21d. a plan saved BEFORE the flags is read by its VALUE: one a default path ever wrote (the page's 2/1, a "
          "hull file's numbers as they stood, the hull's own now) is the hull's, and any other was typed and stays",
          all(g == w for _, g, w in got21d),
          "; ".join("%s -> %s" % (what, g) for what, g, w in got21d if g != w) or "all %d as said" % len(got21d))
    _, e21e = attempt(_C.save_mission, dict(PLAN, arrival_radius_m=4, approach_radius_m=4))   # a tab from before
    check("21e. ... and a save with NO flag - a tab loaded before them echoing the 4 m it was sent - is written as "
          "the hull's, so it goes on following her",
          e21e is None and _radii(json.load(open(_C.MISSION_PATH, encoding="utf-8"))) == (4.0, False, 4.0, False),
          "err %r; file %r" % (e21e, _radii(json.load(open(_C.MISSION_PATH, encoding="utf-8")))))
    before21f = open(_C.MISSION_PATH, "rb").read()
    said21f = {"a string": refused(dict(PLAN, arrival_radius_set="true")),
               "a number": refused(dict(PLAN, approach_radius_set=1)),
               "a list": refused(dict(PLAN, approach_radius_set=[True]))}
    check("21f. a flag that is not true or false is REFUSED in words and nothing is written",
          all("must be true or false" in s for s in said21f.values())
          and open(_C.MISSION_PATH, "rb").read() == before21f,
          "; ".join("%s: %s" % (k, (v or "NOT REFUSED")[:60]) for k, v in said21f.items()))
    # 21g. A TAB LOADED BEFORE THE FLAGS ECHOES WHAT IT WAS SENT - the radii resolved for the hull that flew when it
    # read the plan - and a switch made in another tab, or a restart with another --vessel, may have changed her since
    # (the review of 2026-11-30: read against the hull in force alone, the DriX's 4/4 echoed on the small-class boat was
    # pinned as TYPED, and so was the small-class boat's 2 m approach echoed on a DriX). Every shipped hull's own radii,
    # saved with no flag under every OTHER shipped hull, are that hull's and go on following her; a number no hull ships
    # is still typed.
    HULLS21 = {}
    for fn in sorted(os.listdir(os.path.join(APP, "vessels"))):
        if fn.endswith(".json"):
            mv = json.load(open(os.path.join(APP, "vessels", fn), encoding="utf-8"))["maneuvering"]
            HULLS21[fn[:-5]] = (float(mv["arrival_radius_m"]), float(mv["approach_m"]))
    bad21g = []
    for a, (aa, ap) in HULLS21.items():
        for b, (ba, bp) in HULLS21.items():
            if a == b:
                continue
            _as_hull(ba, bp)
            _, e = attempt(_C.save_mission, dict(PLAN, arrival_radius_m=aa, approach_radius_m=ap))
            on_b = _radii(json.load(open(_C.MISSION_PATH, encoding="utf-8")))
            _as_hull(aa, ap)
            back_a = _radii(_C.load_mission())
            if e is not None or on_b != (ba, False, bp, False) or back_a != (aa, False, ap, False):
                bad21g.append("%s's %g/%g saved on %s: err %r, file %r, back on %s %r"
                              % (a, aa, ap, b, e, on_b, a, back_a))
    _as_hull(2.0, 2.0)
    _, e21g = attempt(_C.save_mission, dict(PLAN, arrival_radius_m=7, approach_radius_m=9))
    typed21g = _radii(json.load(open(_C.MISSION_PATH, encoding="utf-8")))
    check("21g. every shipped hull's own radii, saved with NO flag under every OTHER shipped hull (a tab loaded before "
          "the flags, the hull switched since), are the hull's and go on following her - and a number no hull ships "
          "(7/9) is still typed",
          len(HULLS21) >= 4 and not bad21g and e21g is None and typed21g == (7.0, True, 9.0, True),
          "; ".join(bad21g[:3]) or "%d hulls, %d pairs; typed 7/9 -> %r (err %r)"
          % (len(HULLS21), len(HULLS21) * (len(HULLS21) - 1), typed21g, e21g))
    # 21h. THE HULL'S RADII ARE EVERY UNTYPED PLAN'S, so a hull file whose radius is not a number > 0 is REFUSED at
    # load, naming the field: 0, a negative, NaN or an infinity would be flown, served to the page (NaN is not JSON) and
    # refused back by check_plan_body on every save - and the page reads anything but a positive number as 2 m. And one
    # outside the range the link flies (the review of the review): upload_plan clamps arrival to 1-50 m and approach to
    # 0.5-50 m, so a hull's 0.5 m arrival was flown as 1 m while the page and the plan file said 0.5. The edges load.
    base21h = json.load(open(os.path.join(APP, "vessels", "zboat_1800hs.json"), encoding="utf-8"))
    said21h, edge21h = {}, {}
    for key, lo in (("arrival_radius_m", 1.0), ("approach_m", 0.5)):
        for ok in (lo, 50.0):
            v = json.loads(json.dumps(base21h))
            v["maneuvering"][key] = ok
            try:
                _C.validate_vessel(v, "probe")
                edge21h[(key, ok)] = None
            except ValueError as ex:
                edge21h[(key, ok)] = str(ex)
        for bad in (0, -1.0, float("nan"), float("inf"), round(lo - 0.1, 2), 50.5):
            v = json.loads(json.dumps(base21h))
            v["maneuvering"][key] = bad
            try:
                _C.validate_vessel(v, "probe")
                said21h[(key, repr(bad))] = None
            except ValueError as ex:
                said21h[(key, repr(bad))] = str(ex)
    shipped21h = {}
    for fn in sorted(os.listdir(os.path.join(APP, "vessels"))):
        if fn.endswith(".json"):
            try:
                _C.validate_vessel(json.load(open(os.path.join(APP, "vessels", fn), encoding="utf-8")), fn)
                shipped21h[fn] = None
            except ValueError as ex:
                shipped21h[fn] = str(ex)
    check("21h. a hull file whose waypoint radius is 0, negative, NaN, infinite or outside the range the link flies "
          "(arrival 1-50 m, approach 0.5-50 m) is REFUSED at load, naming the field - the edges load, and every "
          "shipped hull loads",
          len(said21h) == 12 and len(edge21h) == 4 and len(shipped21h) >= 4
          and all(s and ("maneuvering." + k[0]) in s and "must be a number from" in s for k, s in said21h.items())
          and not any(edge21h.values()) and not any(shipped21h.values()),
          "; ".join("%s=%s: %s" % (k[0], k[1], (s or "NOT REFUSED")[:50]) for k, s in said21h.items()
                    if not (s and "must be a number from" in s))
          or "; ".join("edge %s=%s: %s" % (k[0], k[1], s[:60]) for k, s in edge21h.items() if s)
          or "; ".join("%s: %s" % (k, s[:60]) for k, s in shipped21h.items() if s)
          or "%d refused in words, %d shipped hulls load" % (len(said21h), len(shipped21h)))
    # 21i. EACH RADIUS IS ITS OWN FIELD'S (the review of 2026-11-30). Every hull shipped has its arrival and approach
    # radii equal, so a rule that took one field's default for the other read right on all of them. A hull of 4 m
    # arrival and 2 m approach reads an untyped plan 4/2: saved with its flags False, read back, the command paths'
    # cached plan, and a plan with no radius at all.
    _as_hull(4.0, 2.0)
    _, e21i = attempt(_C.save_mission, dict(PLAN, arrival_radius_m=9, approach_radius_m=9,
                                            arrival_radius_set=False, approach_radius_set=False))
    file21i = _radii(json.load(open(_C.MISSION_PATH, encoding="utf-8")))
    read21i = _radii(_C.load_mission())
    cached21i = _radii(_C.mission_params())
    _legacy_file()
    none21i = _radii(_C.load_mission())
    check("21i. each radius is its OWN field's default: on a hull of 4 m arrival and 2 m approach an untyped plan is 4/2 "
          "- saved, read, the command paths' cached plan, and a plan with no radius at all - never 2/4",
          e21i is None and file21i == read21i == cached21i == none21i == (4.0, False, 2.0, False),
          "err %r; file %r; read %r; cached %r; none %r" % (e21i, file21i, read21i, cached21i, none21i))
finally:
    _as_hull(*_hull0)


# 22. AN INTEGER PAST A FLOAT'S RANGE IS A REFUSAL, NEVER A TRACEBACK (2026-12-11; the vessel-file audit of 2026-12-07
# named it). json.load reads a run of digits as an exact integer however long, and math.isfinite RAISES OverflowError on
# one past about 1.8e308 - so the plan checks' _finite_num, which asks it, turned such a number in a break-off, a
# passage, a strike or the area list's carry into an OverflowError: a 500 naming the exception where every other wrong
# number is refused in words. Every number of a whole, valid plan of each kind - and of the area list's state - is
# made 10**400 in turn and saved: each is SAVED or REFUSED in words, nothing else, and the guarded ones refused.
import copy  # noqa: E402

HUGE22 = 10 ** 400


def _num_leaves(x, path=()):
    if isinstance(x, dict):
        for k, v in x.items():
            yield from _num_leaves(v, path + (k,))
    elif isinstance(x, list):
        for i, v in enumerate(x):
            yield from _num_leaves(v, path + (i,))
    elif isinstance(x, (int, float)) and not isinstance(x, bool):
        yield path


def _with_leaf(x, path, val):
    y = copy.deepcopy(x)
    cur = y
    for p in path[:-1]:
        cur = cur[p]
    cur[path[-1]] = val
    return y


attempt(_C.save_areas, AREAS)                       # the state names this list (19f: another list's is stale)
raised22, counts22 = [], {}
for name22, fn22, base22, refusal22 in (
        ("break-offs", _C.save_mission, sv_plan(breaks=[BRK, BRK2]), _C.PlanRefused),
        ("passage", _C.save_mission, sv_plan(passage=PSG), _C.PlanRefused),
        ("way home", _C.save_mission, sv_plan(passage=HOME), _C.PlanRefused),
        ("strikes", _C.save_mission, sv_plan(strikes=[SK18]), _C.PlanRefused),
        ("area state", _C.save_area_state, {"v": 1, "key": AREAS["key"], "order": ["A1"], "card": "A1",
                                             "carry": {"sp": 10.0, "ang": 45.0, "align": 0}}, _C.AreasRefused)):
    n_ref = n_saved = 0
    for path22 in _num_leaves(base22):
        _, err22 = attempt(fn22, _with_leaf(base22, path22, HUGE22))
        if err22 is None:
            n_saved += 1
        elif isinstance(err22, refusal22):
            n_ref += 1
        else:
            raised22.append("%s %s: %s: %s" % (name22, "/".join(map(str, path22)), type(err22).__name__, str(err22)[:50]))
    counts22[name22] = (n_ref, n_saved)
attempt(_C.save_areas, None)
_C.save_mission(PLAN)
check("22. AN INTEGER PAST A FLOAT'S RANGE in any number of a whole plan - its break-offs, a passage, a way home along "
      "one, a strike - or of the area list's state is SAVED or REFUSED in words, never another exception (an "
      "OverflowError out of _finite_num was a 500); the break-off's, passage's and carry's own numbers are refused",
      lambda: not raised22 and all(counts22[k][0] > 0 for k in ("break-offs", "passage", "way home", "area state")),
      "; ".join(raised22[:4]) + (" ... (%d raised)" % len(raised22) if len(raised22) > 4 else "")
      + " | refused/saved: " + json.dumps(counts22))


# 22b. ... AND AT THE DOOR (2026-12-11): a body posted to the console holding a NaN, an infinity (1e999 is one) or an
# integer no float holds - json reads all of them, and a browser's JSON.stringify writes none - is refused by do_POST
# naming where. Over HTTP: a plan carrying one in a waypoint, the buffer, or a passage point's time (which no check
# asks - it was SAVED, and the plan file then held a bare NaN the page could not parse), or the area list's carry, is
# refused 400 in words naming the field, and nothing is written.
_s = socket.socket()                                # (the server above is shut down: one of this check's own)
_s.bind(("127.0.0.1", 0))
PORT = _s.getsockname()[1]
_s.close()
srv = _C.Server(("127.0.0.1", PORT), _C.Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
before22 = open(_C.MISSION_PATH, "rb").read()
_buf_text = json.dumps(dict(PLAN, buffer_m=12345.5))
assert _buf_text.count("12345.5") == 1
bodies22 = {   # what is posted, and where the refusal must say the number sits
    "a waypoint's latitude past a float": (json.dumps(dict(PLAN, waypoints=[dict(PLAN["waypoints"][0], lat=HUGE22)]
                                                           + PLAN["waypoints"][1:])), "waypoints[0].lat is 1000"),
    "a passage point's time NaN": (json.dumps(sv_plan(passage=dict(PSG, points=[dict(PSG["points"][0], t=float("nan"))]
                                                                   + PSG["points"][1:]))), "passage.points[0].t is NaN"),
    "a passage point's time Infinity": (json.dumps(sv_plan(passage=dict(PSG, points=[dict(PSG["points"][0], t=float("inf"))]
                                                                        + PSG["points"][1:]))),
                                        "passage.points[0].t is Infinity"),
    "the buffer 1e999": (_buf_text.replace("12345.5", "1e999"), "buffer_m is Infinity"),
}
said22 = {k: post("/api/mission", raw.encode()) + (where,) for k, (raw, where) in bodies22.items()}
after22 = open(_C.MISSION_PATH, "rb").read()
on_disk22 = after22.decode("utf-8", "replace")
attempt(_C.save_areas, AREAS)
st_before22 = open(_C.area_state_path(), "rb").read() if os.path.exists(_C.area_state_path()) else None
c22a, j22a = post("/api/areas", json.dumps({"state": {"v": 1, "key": AREAS["key"], "order": ["A1"], "card": "A1",
                                                      "carry": {"sp": HUGE22, "ang": 0.0, "align": 0}}}).encode())
st_after22 = open(_C.area_state_path(), "rb").read() if os.path.exists(_C.area_state_path()) else None
attempt(_C.save_areas, None)
c22ok, _ = post("/api/mission", json.dumps(PLAN).encode())          # ... and a plan as the page sends it is saved
srv.shutdown()
srv.server_close()


def _door22(c, j, where):
    e = j.get("error") or ""
    return c == 400 and ("the request's " + where) in e and "nothing was done" in e


check("22b. AT THE DOOR: a plan posted with an integer no float holds (a waypoint), 1e999 (the buffer), or a NaN or an "
      "infinity (a passage point's time, which no check asks) is REFUSED 400 naming where it sits - nothing written, "
      "no NaN on disk (was: a 500 naming OverflowError; the NaN SAVED); the area list's carry past a float the same; "
      "and a plan as the page sends it is still saved",
      lambda: all(_door22(c, j, w) for c, j, w in said22.values())
      and after22 == before22 and "NaN" not in on_disk22 and "Infinity" not in on_disk22
      and _door22(c22a, j22a, "state.carry.sp is 1000") and st_after22 == st_before22 and c22ok == 200,
      "; ".join("%s: %s %s" % (k, c, (j.get("error") or "")[:70]) for k, (c, j, w) in said22.items())
      + " | plan unchanged %s | areas %s %s, state unchanged %s | the page's plan %s"
      % (after22 == before22, c22a, (j22a.get("error") or "")[:70], st_after22 == st_before22, c22ok))


# ── 23. A PLAN OF 200 IMPORTED AREAS (2026-12-11; the outstanding list's item 11 - Andy's choice: "Compact plan file"
# and "Summarize in recording") ─────────────────────────────────────────────────────────────────────────────────────
# A bounded survey carries its area's corners in its settings. The review of 2026-11-29 (its 10): 200 areas, 150 750
# corners, made a 12.67 MB plan whose json.dumps(indent=1) took 7.5 s at every autosave, and whose every save put 8.41 MB
# into the recording. Measured here against the same plan: the file, the save, and the record a save of it leaves.
import math as _m23                                              # noqa: E402


def _ring23(i, n=750):
    la, lo = 43.0 + (i // 20) * 0.01, -70.8 + (i % 20) * 0.01
    return [{"lat": round(la + 0.004 * _m23.sin(2 * _m23.pi * k / n), 7),
             "lon": round(lo + 0.004 * _m23.cos(2 * _m23.pi * k / n), 7)} for k in range(n)]


SV23 = [{"id": "S%03d" % i, "no": i + 1, "name": "Area %d" % i, "punched": False, "pattern": None,
         "area": "big-list/a%03d" % i, "settings": {"boundary": _ring23(i)}} for i in range(200)]
HAND23 = {"id": "H1", "no": 201, "name": "drawn", "punched": False, "pattern": None,
          "settings": {"boundary": _ring23(3, 5)}}
PLAN23 = {"waypoints": [{"lat": 43.0, "lon": -70.8}, {"lat": 43.1, "lon": -70.8}], "surveys": SV23 + [HAND23],
          "boundary": _ring23(0)}
t23 = time.perf_counter()
ind23 = len(json.dumps(PLAN23, indent=1))
t_ind23 = time.perf_counter() - t23
indents23 = []


def _dumps23(o, *a, **k):
    indents23.append(k.get("indent"))
    return _dumps0(o, *a, **k)


json.dumps = _dumps23
try:
    t23 = time.perf_counter()
    _, err23 = attempt(_C.save_mission, PLAN23)
    t_save23 = time.perf_counter() - t23
finally:
    json.dumps = _dumps0
size23 = os.path.getsize(_C.MISSION_PATH)
back23 = _C.load_mission()
rec23 = _C._command_body("/api/mission", PLAN23)
recb23 = len(json.dumps(rec23))
sv_rec23 = rec23.get("surveys") or []
check("23. A PLAN OF 200 IMPORTED AREAS (150 000 corners) IS WRITTEN COMPACTLY AND RECORDED SHORT: its file under 70% of "
      "the indented one, encoded with no indent (the C encoder's form) and its whole save quicker than the indented "
      "encode alone; read back whole; and "
      "the record a save leaves carries each area-bounded survey's corner count beside its area, not its corners - under "
      "100 KB of a post of megabytes - while a boundary drawn by hand (no area), the plan's own boundary (playback draws "
      "it) and the waypoints are recorded whole (was: 12.67 MB indented, 7.5 s to encode, 8.41 MB recorded at every save)",
      lambda: err23 is None and size23 < 0.7 * ind23 and indents23 and all(i is None for i in indents23)
      and t_save23 < t_ind23
      and len(back23.get("surveys") or []) == 201
      and len(((back23["surveys"][0].get("settings") or {}).get("boundary")) or []) == 750
      and recb23 < 100 * 1024 and len(sv_rec23) == 201
      and all(sv["settings"]["boundary"] == {"corners": 750} and sv["area"] == "big-list/a%03d" % i
              for i, sv in enumerate(sv_rec23[:200]))
      and sv_rec23[200]["settings"]["boundary"] == HAND23["settings"]["boundary"]
      and rec23["boundary"] == PLAN23["boundary"] and rec23["waypoints"] == PLAN23["waypoints"]
      and PLAN23["surveys"][0]["settings"]["boundary"][0] == _ring23(0)[0],          # the plan posted is not changed
      "file %.2f MB (indented %.2f MB); encoded with indent %r; save %.2f s (the indented encode alone %.2f s); %s; "
      "record %.1f KB of %.2f MB"
              % (size23 / 1048576.0, ind23 / 1048576.0, indents23, t_save23, t_ind23, err23 or "saved", recb23 / 1024.0,
                 len(json.dumps(PLAN23)) / 1048576.0))


# 23b. AN AREA'S HOLES ARE RECORDED SHORT (2026-12-11): the plan's boundary_holes and each survey's settings' holes as
# {"rings": n, "corners": m} - the lines already carry their cut and playback draws none - with or without surveys;
# none recorded as none, and the plan posted not changed. A survey bounded by an imported area keeps its area's corners
# recorded as their count (23) beside its holes - each made short, neither put back whole by the other.
RING23b = [{"lat": 43.06, "lon": -70.70}, {"lat": 43.06, "lon": -70.69}, {"lat": 43.07, "lon": -70.69}, {"lat": 43.07, "lon": -70.70}]
POST23b = {"waypoints": [], "boundary_holes": [HR1], "surveys": [{"id": "S1", "settings": {"holes": [HR1, HR1]}},
                                                                {"id": "S2", "settings": {"holes": []}}, {"id": "S3"},
                                                                {"id": "S4", "area": "blocks/a001",
                                                                 "settings": {"boundary": RING23b, "holes": [HR1]}}]}
rec23b = _C._command_body("/api/mission", POST23b)
rec23b_bare = _C._command_body("/api/mission", {"waypoints": [], "boundary_holes": [HR1, HR1]})
rec23b_none = _C._command_body("/api/mission", {"waypoints": [], "boundary_holes": []})
check("23b. AN AREA'S HOLES ARE RECORDED SHORT: the plan's own and each survey's as their rings and corners - with "
      "surveys listed or none, and beside an imported area's corners recorded as their count - none recorded as none, "
      "and the plan posted is not changed",
      rec23b["boundary_holes"] == {"rings": 1, "corners": 3}
      and rec23b["surveys"][0]["settings"]["holes"] == {"rings": 2, "corners": 6}
      and rec23b["surveys"][1] == POST23b["surveys"][1] and rec23b["surveys"][2] == {"id": "S3"}
      and rec23b["surveys"][3] == {"id": "S4", "area": "blocks/a001",
                                   "settings": {"boundary": {"corners": 4}, "holes": {"rings": 1, "corners": 3}}}
      and rec23b_bare == {"waypoints": [], "boundary_holes": {"rings": 2, "corners": 6}}
      and rec23b_none == {"waypoints": [], "boundary_holes": []}
      and POST23b["boundary_holes"] == [HR1] and POST23b["surveys"][0]["settings"]["holes"] == [HR1, HR1]
      and POST23b["surveys"][3]["settings"] == {"boundary": RING23b, "holes": [HR1]},
      "%s; bare %s; none %s" % (json.dumps(rec23b)[:200], json.dumps(rec23b_bare), json.dumps(rec23b_none)))


# 10. None of it touched the operator's own plan.
check("10. nothing in this suite wrote, replaced or removed the app directory's own plan files",
      not _WRITES_TO_APP, "; ".join(_WRITES_TO_APP[:3]) or "no write named them")

print("\n" + ("%d CHECK(S) FAILED" % fails if fails else "all checks passed"))
sys.exit(1 if fails else 0)
