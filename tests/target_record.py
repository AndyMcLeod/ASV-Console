"""tests/target_record.py - the mission record's own machinery, in-process: the target stream, the environment's change
key, runs, incidents, the quiet gate, command attribution, and the helpers that describe a session (2026-11-05).

Andy, 2026-11-05: "The playback function should display targets from AIS and any other sensor we may add. It should
have all the environmental data for playback. Look at the logging function(s) and add in data that fully describes any
given mission."

WHAT IS PINNED HERE, with stubs and an injected clock (the live console is tests/mission_record.py):
  * TargetRecorder - ids sorted by RANGE with no cap; a row on first sight, on a kinematics change, on a 60 s obs_t
    heartbeat and on a keyframe, and NOT otherwise; `gone`; track_info on first sight and on change, again for every id
    after a wake, and NOT on the periodic keyframe; a raising sensor said as {ok:false, note:"<Type>: <msg>"}; hdg null
    stays null; a non-finite position drops the track; quiet writes nothing; a registered sensor is recorded with no
    recorder change.
  * the built-in sensors' whitelists - a ROC's GPS host and port, an AIS feed's notes and URLs never reach a record;
    ais_traffic answers the test contacts with the service DOWN and strips user:password from the base it names.
  * SessionLogger - the env change key (ages, fetch stamps and page links are not values; a monitor_error is), <= 1 Hz,
    in full after start and after a wake; the logged state leaves the four blocks out while the frame keeps them; the
    1 Hz trace carries the new fields; run_start / run_end (superseded, ended, session_end, nothing after end_runs,
    bookkeeping through quiet); the incident window (60 s pre, 30 s post, one window, joined triggers, the page kinds,
    berth_grant only when the helm was taken); routine records stop at log_quiet; command attribution; the mission
    record's digest and its error form.
  * the guard's rungs per run, guard_s on run_end (19f-19t, 2026-12-13; the plan of 2026-12-12, G2) - seconds by the
    holder's rung, carried in at a run's start and split at a supersede; `unreported` for no holder, a holder named but
    silent, no rung posted, a span past GUARD_GAP_S, a supervisor block it cannot read; only the ladder's words, from a
    named tab, placed by frame_t when that can be true; the handful of tabs; end_runs' tail; paused time; a fault in the
    count costs no record. 19t reads the ladder's words out of the page and guard.js.
  * the session's description - _prev_session from a bounded tail, _git_ident through a worktree's .git FILE and
    packed-refs, the manifest's secret-flag filter, /api/logs labels (plain and .gz), Registry.snapshot's obs_t/pos_gap.
  * the environment's own times and rows - each NDBC buoy's whole row (never on the 4 Hz frame), env.obs_t through
    _effective, the water level's station time and the current's sample time as epochs.
  * the minute's load, host_load (H1-H9, 2026-12-13; the plan of 2026-12-12, L4) - HostLoad's counts over a minute fed
    by hand (late ticks, the worst and the mean, the clamped, the work, the frames not given, the console's CPU and the
    PC's), the record's fields exactly; a second take from zero; garbage and a raising LOAD costing nothing; written
    through LOG.routine, nothing while quiet; its own thread every HOST_LOAD_S; started only while recording; the PC's
    real CPU read; by default the process's own CPU and the stream's subscribers.

    python tests/target_record.py      # exit 0 = pass, 1 = fail   (stdlib only)
    ASV_APP=<a copy of the app> python tests/target_record.py      # a mutation run against a copy

PROVEN BY MUTATION: every check was run against a mutant of the code it guards, on a COPY of the app (ASV_APP), never the source in
place - the list and the results are in the mission-record build report. 19t reads the page through ASV_HTML and
guard.js through ASV_JS_DIR, so a mutation run's copy is the one it reads.
"""

import argparse
import gzip
import json
import os
import shutil
import sys
import tempfile
import threading
import time


# --- crash guard: a throw outside a check() must still REPORT ---------------------------
def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-800:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    # FLUSH BEFORE os._exit: it skips interpreter shutdown - no atexit and no stdout flush - so the lines above would be
    # thrown away. And atexit is what closes the loggers and removes the temp folder, so both are done here, in that
    # order (Windows will not remove a folder holding an open file).
    sys.stdout.flush()
    sys.stderr.flush()
    for lg in globals().get("_LOGS") or []:
        try:
            lg.close()
        except Exception:                  # noqa: BLE001 - the report is already out; tidy what can be tidied
            pass
    if globals().get("STATE") is not None:
        shutil.rmtree(STATE.dir, ignore_errors=True)
    os._exit(1)


sys.excepthook = _crash_report

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.environ.get("ASV_APP") or os.path.join(HERE, "..")     # ASV_APP: a copy, for a mutation run
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(HERE, "lib"))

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
    print(("  ok   " if ok else "  FAIL ") + name + ("   [" + str(detail)[:300] + "]" if detail else ""))
    if not ok:
        fails += 1


def until(pred, limit=5.0):
    t0 = time.time()
    while time.time() - t0 < limit:
        if pred():
            return True
        time.sleep(0.02)
    return pred()


def _no_nan(s):
    raise ValueError("a non-finite number in the file: %s" % s)


def read(log, strict=False):
    """Every record in a SessionLogger's file. STRICT (check 9b) fails on a NaN or Infinity in any line; the other reads
    take what Python's json takes, so a non-finite line is that check's failure and not a crash hiding the rest.
    The recorder's writer thread is waited for first (SessionLogger.sync, 2026-12-21): a caller only hands it the
    record."""
    out = []
    if callable(getattr(log, "sync", None)):
        log.sync(10.0)
    with open(log.path, "r", encoding="utf-8") as f:
        for line in f:
            if line.strip():
                out.append(json.loads(line, parse_constant=_no_nan) if strict else json.loads(line))
    return out


def kinds(log, kind):
    return [r for r in read(log) if r.get("kind") == kind]


print("The mission record's machinery - targets, environment, runs, incidents, and the session's description:")

from console_state import ConsoleState  # noqa: E402
STATE = ConsoleState(prefix="asv_test_target_record_")
import asv_console as A  # noqa: E402
import ais_service as S  # noqa: E402
A.use_state_dir(STATE.dir)
check("0a. the suite's state is a temp folder, never the app's (not '0.': that is the crash guard's line)",
      lambda: os.path.abspath(A.LOG_DIR).startswith(os.path.abspath(STATE.dir))
      and os.path.abspath(A.MISSION_PATH).startswith(os.path.abspath(STATE.dir)),
      lambda: "LOG_DIR=%s" % A.LOG_DIR)

_LOGS = []


def _close_logs():
    for lg in _LOGS:
        lg.close()


# registered AFTER ConsoleState's rmtree, so it runs BEFORE it (atexit is last-in first-out): Windows will not remove a
# folder holding an open file, and a crashed run would otherwise leave its temp folder behind
import atexit  # noqa: E402
atexit.register(_close_logs)


def new_log():
    """A recording in a folder of its own (session ids are to the second, so two in one folder could share a file)."""
    d = STATE.path("logs_%d" % (len(_LOGS) + 1))
    lg = A.SessionLogger(enabled=True, log_dir=d, quiet_after_s=600)
    _LOGS.append(lg)
    return lg


# ══ TARGETS ════════════════════════════════════════════════════════════════════════════════════════════════════════════
BOAT = {"lat": 42.0, "lon": -70.0}


def trk(i, dlat, **kw):
    t = {"id": i, "obs_t": 1000.0, "lat": BOAT["lat"] + dlat, "lon": BOAT["lon"], "sog": 5.0, "cog": 90.0,
         "hdg": 91.0, "nav": 0, "name": "SHIP " + i, "cls": "cargo", "feed": "aisstream", "len_m": 120.0,
         "beam_m": 20.0, "dim": {"a": 80, "b": 40, "c": 10, "d": 10}, "info": {"dest": "BOSTON"}}
    t.update(kw)
    return t


feed = {"ok": True, "note": "", "tracks": [], "raise": None}


def radar(fix):
    if feed["raise"]:
        raise feed["raise"]
    return {"ok": feed["ok"], "note": feed["note"], "center": dict(fix) if fix else None, "area": {"mode": "test"},
            "health": {"radar": {"stalled": False, "quiet_s": 1, "n": 3}}, "tracks": [dict(t) for t in feed["tracks"]]}


clock = [10000.0]
LT = new_log()
REC = A.TargetRecorder(LT, fix=lambda: dict(BOAT), sensors={"radar": radar}, clock=lambda: clock[0])


def last_targets():
    t = kinds(LT, "targets")
    return t[-1] if t else None


TICK_ERR = []


def tick(dt=10.0):
    clock[0] += dt
    n0 = len(kinds(LT, "targets"))
    n_i0 = len(kinds(LT, "track_info"))
    try:                                  # the console's loop survives a raising pass; a check here must SEE it
        REC.tick()
    except Exception as e:                # noqa: BLE001
        TICK_ERR.append("%s: %s" % (type(e).__name__, e))
    t = kinds(LT, "targets")
    return (t[-1] if len(t) > n0 else None), kinds(LT, "track_info")[n_i0:]


# 1. first sight: FAR is listed first, NEAR is 5x closer
feed["tracks"] = [trk("FAR", 0.05), trk("NEAR", 0.01)]
r1, i1 = tick()
check("1. the first record is a keyframe: every id, sorted by RANGE from the boat (not by the sensor's order), a row "
      "each, and every track's particulars",
      lambda: r1 and r1["keyframe"] is True and r1["ids"] == ["NEAR", "FAR"] and len(r1["rows"]) == 2
      and sorted(i["id"] for i in i1) == ["FAR", "NEAR"] and r1["sensor"] == "radar"
      and r1["center"] == BOAT and r1["ok"] is True,
      lambda: json.dumps({"ids": r1 and r1["ids"], "rows": r1 and len(r1["rows"]), "infos": len(i1)}))
check("1b. a row carries kinematics only, a track_info the static facts",
      lambda: set(r1["rows"][0]) == {"id", "obs_t", "lat", "lon", "sog", "cog", "hdg", "nav"}
      and set(i1[0]) >= {"sensor", "id", "name", "cls", "feed", "len_m", "beam_m", "dim", "info"}
      and i1[0]["info"] == {"dest": "BOSTON"} and i1[0]["dim"] == {"a": 80, "b": 40, "c": 10, "d": 10},
      lambda: json.dumps([r1["rows"][0], i1[0]])[:240])

# 2. the same answer again: the ids are held, nothing moved
r2, i2 = tick()
check("2. the same picture 10 s later: a record (ids are held) with NO rows and no particulars again",
      lambda: r2 and r2["ids"] == ["NEAR", "FAR"] and r2["rows"] == [] and i2 == [] and r2["keyframe"] is False,
      lambda: json.dumps(r2)[:200])

# 3. one moves
feed["tracks"] = [trk("FAR", 0.05), trk("NEAR", 0.011)]
r3, _ = tick()
check("3. a track whose position changed gets a row - and only it",
      lambda: r3 and [x["id"] for x in r3["rows"]] == ["NEAR"] and r3["rows"][0]["lat"] == round(BOAT["lat"] + 0.011, 6),
      lambda: json.dumps(r3 and r3["rows"]))

# 4. the obs_t heartbeat: kinematics unchanged, the report keeps coming
feed["tracks"] = [trk("FAR", 0.05, obs_t=1059.0), trk("NEAR", 0.011)]
r4a, _ = tick()
feed["tracks"] = [trk("FAR", 0.05, obs_t=1060.0), trk("NEAR", 0.011)]
r4b, _ = tick()
check("4. an unchanged track is re-written once its report is TRACK_HEARTBEAT_S (60 s) past the last logged one - "
      "not at 59 s",
      lambda: r4a and r4a["rows"] == [] and r4b and [x["id"] for x in r4b["rows"]] == ["FAR"]
      and r4b["rows"][0]["obs_t"] == 1060.0,
      lambda: json.dumps([r4a and r4a["rows"], r4b and r4b["rows"]]))

# 5. a static change
feed["tracks"] = [trk("FAR", 0.05, obs_t=1060.0, name="RENAMED"), trk("NEAR", 0.011)]
r5, i5 = tick()
check("5. a changed particular re-writes that track's track_info alone, with no row (nothing moved)",
      lambda: [i["id"] for i in i5] == ["FAR"] and i5[0]["name"] == "RENAMED" and r5 and r5["rows"] == [],
      lambda: json.dumps([[i["id"] for i in i5], r5 and r5["rows"]]))

# 6. gone, and back
feed["tracks"] = [trk("NEAR", 0.011)]
r6, _ = tick()
feed["tracks"] = [trk("FAR", 0.05, obs_t=1060.0, name="RENAMED"), trk("NEAR", 0.011)]
r6b, i6b = tick()
check("6. a track no longer held is named in `gone`; when she comes back it is a first sight again - a row and her "
      "particulars",
      lambda: r6 and r6["gone"] == ["FAR"] and r6["ids"] == ["NEAR"] and r6b
      and [x["id"] for x in r6b["rows"]] == ["FAR"] and [i["id"] for i in i6b] == ["FAR"],
      lambda: json.dumps([r6 and r6["gone"], r6b and r6b["rows"], [i["id"] for i in i6b]])[:240])

# 7. empty and unchanged: the 60 s heartbeat, not every 10 s
feed["tracks"] = []
r7a, _ = tick()                       # holds nothing now: still written, so `gone` lands
r7b, _ = tick()                       # held nothing last time either, nothing changed
clock_quiet_from = clock[0]
r7c, _ = tick(49.0)
r7d, _ = tick(1.0)
check("7. a sensor holding nothing writes once (its `gone`), then nothing until the 60 s heartbeat",
      lambda: r7a and sorted(r7a["gone"]) == ["FAR", "NEAR"] and r7b is None and r7c is None and r7d is not None
      and r7d["ids"] == [] and r7d["gone"] == [],
      lambda: json.dumps([bool(r7a), r7b, r7c, bool(r7d)]))

# 8. a raising sensor
feed["tracks"] = [trk("NEAR", 0.011)]
tick()
feed["raise"] = RuntimeError("boom")
r8, _ = tick()
r8b, _ = tick()
r8c, _ = tick()
feed["raise"] = None
check("8. a sensor that raises is said once as {ok:false, note:'<Type>: <msg>'} - what it held is `gone` - and is "
      "not re-written every 10 s",
      lambda: r8 and r8["ok"] is False and r8["note"] == "RuntimeError: boom" and r8["gone"] == ["NEAR"]
      and r8b is None and r8c is None,
      lambda: json.dumps([r8, r8b, r8c])[:240])
feed["tracks"] = []
r8d, _ = tick()
check("8b. ... and its recovery, holding nothing, is written at once (an ok/note change alone is a record)",
      lambda: r8d is not None and r8d["ok"] is True and r8d["note"] == "" and r8d["ids"] == [],
      lambda: json.dumps(r8d)[:200])

# 9. what is not reported stays null; a non-finite position drops the track; nothing non-finite in the file
nan = float("nan")
feed["tracks"] = [trk("NOHDG", 0.02, hdg=None, sog=nan), trk("BADPOS", 0.03, lat=nan),
                  trk("ROUNDED", 0.025, sog=7.4567, cog=123.456, lat=BOAT["lat"] + 0.0251234567)]
r9, i9 = tick()
check("9. a heading not reported is written null, never 0; a NaN speed is null; a track with no finite position is "
      "not recorded at all; the numbers are rounded (6 dp position, 2 dp speed, 1 dp course)",
      lambda: not TICK_ERR and r9 and r9["ids"] == ["NOHDG", "ROUNDED"] and r9["rows"][0]["hdg"] is None
      and r9["rows"][0]["sog"] is None and r9["rows"][1]["sog"] == 7.46 and r9["rows"][1]["cog"] == 123.5
      and r9["rows"][1]["lat"] == round(BOAT["lat"] + 0.0251234567, 6),
      lambda: json.dumps([TICK_ERR, r9 and r9["rows"]]))
check("9b. ... and every line of the file parses STRICTLY (no NaN, no Infinity)",
      lambda: len(read(LT, strict=True)) > 10)

# 10. the periodic keyframe and the wake keyframe
feed["tracks"] = [trk("NOHDG", 0.02, hdg=None), trk("K2", 0.04)]
tick()
r10a, i10a = tick(A.TARGETS_KEYFRAME_S)
check("10. every TARGETS_KEYFRAME_S every id gets a row (keyframe) - and the particulars are NOT all re-written",
      lambda: r10a and r10a["keyframe"] is True and sorted(x["id"] for x in r10a["rows"]) == ["K2", "NOHDG"]
      and i10a == [],
      lambda: json.dumps([r10a and r10a["keyframe"], r10a and len(r10a["rows"]), len(i10a)]))
LT.quiet_on("test")
n_before_quiet = len(read(LT))
clock[0] += 10
asked = REC.tick()
check("11. while the recording is quiet the recorder asks nothing and writes nothing",
      lambda: asked is False and len(read(LT)) == n_before_quiet, lambda: "asked=%s" % asked)
LT.wake("test")
r10b, i10b = tick()
check("10b. the first record after a wake is a keyframe with EVERY track's particulars again (a reader may start "
      "there)",
      lambda: r10b and r10b["keyframe"] is True and len(r10b["rows"]) == 2 and sorted(i["id"] for i in i10b)
      == ["K2", "NOHDG"],
      lambda: json.dumps([r10b and r10b["keyframe"], r10b and len(r10b["rows"]), len(i10b)]))

# 12. no cap
feed["tracks"] = [trk("M%03d" % k, 0.0001 * (k + 1)) for k in range(250)]
r12, i12 = tick()
check("12. NO CAP: 250 tracks are 250 ids and 250 rows, nearest first",
      lambda: r12 and len(r12["ids"]) == 250 and r12["ids"][0] == "M000" and r12["ids"][-1] == "M249"
      and len([x for x in r12["rows"] if x["id"].startswith("M")]) == 250,
      lambda: "ids=%d rows=%d" % (len(r12["ids"]), len(r12["rows"])) if r12 else "no record")

# 13. a registered sensor
check("13. the built-in sensors 'ais' and 'roc' are registered", lambda: list(A._TARGET_SENSORS)[:2] == ["ais", "roc"],
      lambda: list(A._TARGET_SENSORS))
LR = new_log()
A.register_target_sensor("sonar", lambda fix: {"ok": True, "note": "", "center": fix, "tracks": [trk("S1", 0.001)]})
_saved = {k: A._TARGET_SENSORS.get(k) for k in ("ais", "roc")}
for _k in _saved:                         # the built-ins answer nothing here: no AIS query, no ROC registry read
    if _saved[_k] is not None:
        A._TARGET_SENSORS[_k] = lambda fix: {"ok": True, "tracks": []}
try:
    A.TargetRecorder(LR, fix=lambda: dict(BOAT)).tick()
finally:
    for _k, _f in _saved.items():
        if _f is not None:
            A._TARGET_SENSORS[_k] = _f
    A._TARGET_SENSORS.pop("sonar", None)
son = [r for r in kinds(LR, "targets") if r.get("sensor") == "sonar"]
check("13b. a new sensor is ONE register_target_sensor call: a recorder built with the defaults records it",
      lambda: len(son) == 1 and son[0]["ids"] == ["S1"]
      and [i["sensor"] for i in kinds(LR, "track_info")] == ["sonar"],
      lambda: json.dumps(son)[:200])

# 14. the ROC sensor's whitelist
class _Roc:
    def snapshot(self):
        return {"home_id": "R1", "rocs": [
            {"id": "R1", "name": "Mothership", "kind": "ship", "status": "active", "lat": 42.01, "lon": -70.01,
             "cog": 10.0, "sog": 3.0, "heading": 12.0, "speed_kn": 3.0, "arrival": {"lat": 42.0, "lon": -70.0},
             "arrival_bearing": 180.0, "link": "ok", "age_s": 2.0, "source": "gps", "moving": True,
             "offset": {"range_m": 50, "bearing_deg": 180, "ref": "true"},
             "gps": {"attached": True, "host": "10.1.2.3", "port": 10110, "udp": False, "spawned": False}},
            {"id": "R2", "name": "nofix", "kind": "shore", "lat": None, "lon": None, "gps": {"host": "h", "port": 1}}]}


_real_roc = A.ROC
A.ROC = _Roc()
try:
    roc = A._roc_targets(dict(BOAT))
finally:
    A.ROC = _real_roc
check("14. the ROC sensor: a ROC with no position is not a track, the class is roc:<kind>, home is said - and her GPS "
      "host and port appear NOWHERE",
      lambda: [t["id"] for t in roc["tracks"]] == ["R1"] and roc["tracks"][0]["cls"] == "roc:ship"
      and roc["tracks"][0]["info"]["home"] is True and "10.1.2.3" not in json.dumps(roc)
      and "10110" not in json.dumps(roc) and "gps\": {" not in json.dumps(roc),
      lambda: json.dumps(roc)[:300])

# 15. the AIS health whitelist
h = A._ais_health({"aisstream": {"state": "ok", "stalled": False, "quiet_s": 3.4, "reports": 12,
                                 "note": "wss://stream.aisstream.io/?key=SECRETKEY", "url": "http://x"},
                   "nmea": "not a dict"})
check("15. the AIS feeds' health is WHITELISTED: state, stalled, quiet_s, n - no note, no URL, no key",
      lambda: h == {"aisstream": {"state": "ok", "stalled": False, "quiet_s": 3.0, "n": 12}}, lambda: json.dumps(h))

# 15b. ... and the credit lines a feed names for its positions, which a replay has to show as the chart did
_line = "Open Waters AIS (https://openwaters.io/ais/). AISHub (https://www.aishub.net)"
hc = A._ais_health({"openwaters": {"state": "ok", "stalled": False, "quiet_s": 1, "reports": 7, "note": "connected",
                                   "credits": [_line, _line, "two\r\nlines\x00 " + "y" * 400, 5, None, "", "  "]
                                              + ["feed %d" % n for n in range(20)]},
                    "nmea": {"state": "ok", "credits": "one line of text, not a list"},
                    "digitraffic": {"state": "ok", "credits": []}})
check("15b. a feed's CREDIT LINES are kept with its health - each once, as one line of printable text no longer than "
      "300, eight at most, and only what is text - and a feed that names none has no such entry",
      lambda: hc["openwaters"]["credits"][0] == _line and len(hc["openwaters"]["credits"]) == A.AIS_CREDITS_MAX == 8
              and hc["openwaters"]["credits"][1].startswith("two lines y") and len(hc["openwaters"]["credits"][1]) == 300
              and all(isinstance(c, str) and "\n" not in c and "\x00" not in c for c in hc["openwaters"]["credits"])
              and "credits" not in hc["nmea"] and "credits" not in hc["digitraffic"]
              and "note" not in hc["openwaters"] and hc["openwaters"]["n"] == 7,
      lambda: json.dumps(hc)[:400])

# 16. ais_traffic with the service DOWN
_srv = __import__("socket").socket()
_srv.bind(("127.0.0.1", 0))
_dead = _srv.getsockname()[1]
_srv.close()
_real_base = A.AIS_BASE
A.AIS_BASE = "http://someone:hunter2@127.0.0.1:%d" % _dead
try:
    down = A.ais_traffic(BOAT["lat"], BOAT["lon"])
    with A._AIS_TEST_LOCK:
        A.AIS_TEST_CONTACTS.append({"mmsi": 990000001, "name": "TEST-1", "lat": BOAT["lat"] + 0.001,
                                    "lon": BOAT["lon"], "sog": 0.0, "cog": None, "heading": 90.0, "type": None,
                                    "cat": "test", "nav": None, "src": "test", "srcs": ["test"]})
    tests_only = A.ais_traffic(BOAT["lat"], BOAT["lon"])
    ais_ans = A._ais_targets(dict(BOAT))
finally:
    A.AIS_BASE = _real_base
    with A._AIS_TEST_LOCK:
        del A.AIS_TEST_CONTACTS[:]
check("16. ais_traffic with the service down: {ok:false} naming the base WITHOUT its user:password",
      lambda: down["ok"] is False and "unreachable" in down["note"] and "hunter2" not in down["note"]
      and "someone" not in down["note"] and down["area"]["mode"] in ("sea", "lake"),
      lambda: down.get("note"))
check("16b. ... and with a test contact placed, the test contacts stand without the service",
      lambda: tests_only["ok"] is True and [v["mmsi"] for v in tests_only["vessels"]] == [990000001]
      and "test contacts only" in tests_only["note"],
      lambda: json.dumps(tests_only)[:200])
check("16c. the AIS sensor answers the same contacts as tracks: id the MMSI, class 'test', heading as hdg, obs_t now",
      lambda: ais_ans["ok"] is True and [t["id"] for t in ais_ans["tracks"]] == ["990000001"]
      and ais_ans["tracks"][0]["cls"] == "test" and ais_ans["tracks"][0]["hdg"] == 90.0
      and abs(ais_ans["tracks"][0]["obs_t"] - time.time()) < 5,
      lambda: json.dumps(ais_ans["tracks"])[:200])
tr = A._ais_track({"mmsi": 1, "lat": 1, "lon": 2, "heading": None, "obs_t": 1234.5, "age": 99, "cat": "cargo",
                   "src": "aisstream", "length": 100, "dest": "X"}, 5000.0)
check("16d. an AIS contact's obs_t is when the SERVICE heard her (its obs_t), a missing heading stays None",
      lambda: tr["obs_t"] == 1234.5 and tr["hdg"] is None and tr["len_m"] == 100 and tr["info"] == {"dest": "X"},
      lambda: json.dumps(tr))

# ══ SESSIONLOGGER: THE ENVIRONMENT ═════════════════════════════════════════════════════════════════════════════════════
LE = new_log()


def blocks(**over):
    b = {"env": {"ok": True, "wind_kn": 10.0, "age_s": 30, "fetched_at": 1.0, "obs_t": 500.0},
         "water": {"ok": True, "offset_m": 0.5, "age_s": 60, "page": "https://x", "page_for": "8410140"},
         "current": {"ok": True, "speed_kn": 0.4, "set_deg": 90.0, "sampled_t": 100.0},
         "density": {"ok": True, "rho": 1025.0}}
    for k, v in over.items():
        b[k] = dict(b[k], **v)
    return b


E0 = 50000.0
LE._env_check(blocks(), E0)
LE._env_check(blocks(env={"age_s": 99, "fetched_at": 2.0}, water={"age_s": 120, "page": "https://y"},
                     current={"sampled_t": 130.0}), E0 + 2)
e1 = kinds(LE, "env")
check("17. the first env record is FULL, with all four blocks, ages INCLUDED",
      lambda: len(e1) == 1 and e1[0]["full"] is True and set(e1[0]["blocks"]) == {"env", "water", "current", "density"}
      and e1[0]["blocks"]["env"]["age_s"] == 30,
      lambda: json.dumps(e1)[:240])
check("17b. ages, fetch stamps, page links and the current's sample time are not VALUES: no record for them alone",
      lambda: len(e1) == 1, lambda: "env records: %d" % len(e1))
LE._env_check(blocks(water={"offset_m": 0.6}), E0 + 4)
e2 = kinds(LE, "env")
check("17c. a value change writes a record naming the block that changed - not full",
      lambda: len(e2) == 2 and e2[1]["full"] is False and e2[1]["changed"] == ["water"]
      and e2[1]["blocks"]["water"]["offset_m"] == 0.6,
      lambda: json.dumps(e2[-1])[:200])
LE._env_check(blocks(water={"offset_m": 0.6}, env={"monitor_error": "IncompleteRead"}), E0 + 6)
e3 = kinds(LE, "env")
check("17d. a monitor_error IS a value: it writes a record", lambda: len(e3) == 3 and e3[2]["changed"] == ["env"],
      lambda: json.dumps([r["changed"] for r in e3]))
LE._env_check(blocks(water={"offset_m": 0.7}, env={"monitor_error": "IncompleteRead"}), E0 + 6.5)
n_half = len(kinds(LE, "env"))
LE._env_check(blocks(water={"offset_m": 0.7}, env={"monitor_error": "IncompleteRead"}), E0 + 7.1)
n_after = len(kinds(LE, "env"))
check("17e. the key is looked at no more than once a second: a change 0.5 s after a look waits for the next one",
      lambda: n_half == 3 and n_after == 4, lambda: "after 0.5 s: %d, after 1.1 s: %d" % (n_half, n_after))
LE.quiet_on("t")
LE.wake("t")
LE._env_check(blocks(water={"offset_m": 0.7}, env={"monitor_error": "IncompleteRead"}), E0 + 7.2)
e4 = kinds(LE, "env")
check("17f. after a wake the environment is written in FULL again, unchanged or not",
      lambda: len(e4) == 5 and e4[-1]["full"] is True, lambda: json.dumps([r["full"] for r in e4]))
LR = new_log()
LR._env_check(blocks(), E0)
LR._env_check(blocks(current={"sampled_t": 159.0}), E0 + 2)          # 59 s on: not yet
n_59 = len(kinds(LR, "env"))
LR._env_check(blocks(current={"sampled_t": 160.0}), E0 + 4)          # 60 s on, the SAME value: a resample record
LR._env_check(blocks(current={"sampled_t": 200.0}), E0 + 6)          # 40 s past that one: not yet
er = kinds(LR, "env")
check("17h. a current recomputed with the SAME value says so every ENV_RESAMPLE_LOG_S: a small record of that block "
      "alone (not full, no extra) - else the replay aged it from its own sample, '18 min' where the live card read 1",
      lambda: n_59 == 1 and len(er) == 2 and er[1]["full"] is False and set(er[1]["blocks"]) == {"current"}
      and er[1]["blocks"]["current"]["sampled_t"] == 160.0 and er[1]["resampled"] == ["current"] and er[1]["extra"] == {}
      and er[1]["changed"] == [],
      lambda: json.dumps([[r.get("full"), sorted(r["blocks"]), r.get("resampled")] for r in er]))

# the extra (buoys, stations) is in the key
LX = new_log()
ex = {"v": {"buoys": [{"id": "44013", "WSPD": 5.0}], "stations": {"water": [], "current": []}}}
LX.env_extra = lambda b: ex["v"]
LX._env_check(blocks(), E0)
ex["v"] = {"buoys": [{"id": "44013", "WSPD": 6.0}], "stations": {"water": [], "current": []}}
LX._env_check(blocks(), E0 + 2)
LX.env_extra = lambda b: 1 / 0
LX._env_check(blocks(), E0 + 4)
ex_recs = kinds(LX, "env")
check("17g. the buoys' own rows ride the record and a new buoy row is a change; a failing extra is said, not raised",
      lambda: len(ex_recs) == 3 and ex_recs[0]["extra"]["buoys"][0]["WSPD"] == 5.0 and ex_recs[1]["changed"] == ["extra"]
      and "ZeroDivisionError" in ex_recs[2]["extra"]["error"],
      lambda: json.dumps([r.get("changed") for r in ex_recs]))

# ══ SESSIONLOGGER: THE LOGGED STATE, THE TRACE ════════════════════════════════════════════════════════════════════════
LS = new_log()


def frame(run="idle", seq=0, lat=42.0, lon=-70.0, pct=90.0, **kw):
    ev = {"type": "state", "run": run, "run_seq": seq, "behavior": kw.pop("behavior", "goto"), "armed": True,
          "estop": kw.pop("estop", False), "autonomy": kw.pop("autonomy", "auto" if run == "running" else "armed"),
          "note": kw.pop("note", ""), "wp_index": 0, "wp_total": 1, "run_completion": "loiter", "vessel_id": "v1",
          "loop_fault": kw.pop("loop_fault", None), "supervisor_held": kw.pop("supervisor_held", None),
          "status": dict({"lat_deg": lat, "lon_deg": lon, "heading_deg": 90.0, "sog_kn": 3.0, "speed_key": "survey",
                          "battery_v": 24.0, "battery_pct": pct, "energy_type": "battery", "crab_deg": 2.5,
                          "pitch_deg": 1.0, "speed_target_kn": 3.2, "env_set_kn": nan,
                          "forcing": {"wind_kn": 10.0, "rho": 1025.0}}, **kw.pop("status", {}))}
    ev.update(blocks())
    ev.update(kw)
    return ev


ev0 = frame()
LS.state(ev0)
st_rec = kinds(LS, "state")
check("18. the LOGGED state leaves the four environment blocks out - the frame itself (the SSE copy) keeps them",
      lambda: len(st_rec) == 1 and not (set(st_rec[0]["state"]) & {"env", "water", "current", "density"})
      and set(ev0) >= {"env", "water", "current", "density"},
      lambda: sorted(st_rec[0]["state"])[:30] if st_rec else "no state record")
LS._last_state_t -= 2.0
LS.state(frame())
tel = kinds(LS, "telemetry")
check("18b. the 1 Hz trace carries the new fields (crab, pitch, target speed, the sim's forcing) and a NaN in it is "
      "null",
      lambda: tel and tel[-1]["status"]["crab_deg"] == 2.5 and tel[-1]["status"]["speed_target_kn"] == 3.2
      and tel[-1]["status"]["forcing"] == {"wind_kn": 10.0, "rho": 1025.0} and tel[-1]["status"]["env_set_kn"] is None,
      lambda: json.dumps(tel[-1] if tel else None)[:240])

# ══ SESSIONLOGGER: RUNS ═══════════════════════════════════════════════════════════════════════════════════════════════
LRUN = new_log()
LRUN.state(frame("idle", 0))
LRUN.state(frame("running", 1, lat=42.0, pct=90.0))
LRUN.state(frame("running", 1, lat=42.001, pct=88.0))
LRUN.state(frame("complete", 1, lat=42.001, pct=87.0, note="arrived"))
rs, re_ = kinds(LRUN, "run_start"), kinds(LRUN, "run_end")
check("19. a run has a start: run_id '<session>:<run_seq>', behavior, completion, wp_total, speed, vessel",
      lambda: len(rs) == 1 and rs[0]["run_id"] == "%s:1" % LRUN.session_id and rs[0]["run_seq"] == 1
      and rs[0]["behavior"] == "goto" and rs[0]["completion"] == "loiter" and rs[0]["vessel_id"] == "v1"
      and rs[0]["speed_key"] == "survey",
      lambda: json.dumps(rs))
check("19b. ... and an end in the state it reached, with the distance summed between the fixes and the energy used",
      lambda: len(re_) == 1 and re_[0]["run"] == "complete" and re_[0]["note"] == "arrived"
      and abs(re_[0]["dist_m"] - 111.2) < 1.0
      and re_[0]["energy"] == {"kind": "battery", "unit": "%", "start": 90.0, "end": 87.0, "used": 3.0},
      lambda: json.dumps(re_))
LRUN.state(frame("running", 2))
LRUN.state(frame("running", 3, behavior="rth"))
re2, rs2 = kinds(LRUN, "run_end"), kinds(LRUN, "run_start")
# (and WHAT it was, the review of 2026-11-29: the new run's behavior, not the old one's - the playback says it, where it
# had said the old run's last note as if it were the cause)
check("19c. a new run_seq while running ends the run before it as 'superseded', naming the one that replaced it - its "
      "run_seq and its behavior",
      lambda: len(re2) == 2 and re2[1]["run"] == "superseded" and re2[1]["run_seq"] == 2 and re2[1]["next_run_seq"] == 3
      and re2[1].get("next_behavior") == "rth" and re2[1]["behavior"] == "goto"
      and [r["run_seq"] for r in rs2] == [1, 2, 3],
      lambda: json.dumps(re2[-1]))
LRUN.quiet_on("t")
LRUN.state(frame("paused", 3))
LRUN.state(frame("idle", 3))
re3 = kinds(LRUN, "run_end")
check("19d. the bookkeeping does not depend on the log being awake: a run ending while quiet still gets its run_end",
      lambda: len(re3) == 3 and re3[2]["run"] == "idle", lambda: json.dumps(re3[-1]))
LRUN.wake("t")
LRUN.state(frame("running", 4))
LRUN.end_runs("session_end")
LRUN.state(frame("idle", 4))
LRUN.state(frame("running", 5))
re4, rs4 = kinds(LRUN, "run_end"), kinds(LRUN, "run_start")
check("19e. at session end an active run ends as 'session_end' - and the disconnect's frames after it start and end "
      "nothing",
      lambda: re4[-1]["run"] == "session_end" and re4[-1]["run_seq"] == 4 and len(re4) == 4
      and [r["run_seq"] for r in rs4] == [1, 2, 3, 4],
      lambda: json.dumps([[r["run_seq"], r["run"]] for r in re4]))

# ══ SESSIONLOGGER: THE GUARD'S RUNGS, PER RUN (2026-12-13; the plan of 2026-12-12, G2) ═════════════════════════════════
# Every run_end carries guard_s, the run's seconds by the clearance guard's rung, counted from the frames and the
# supervising tab's client:guard_level posts. On the SUITE'S clock: _track_run(frame, now) and guard_level(data, now)
# are called with it directly (state() reads time.time() itself). The holder is named by the frame's supervisor block as
# Engine.state publishes it, and a post carries `_tab` as the /api/logevent handler sets it.
GT = 90000.0
HA, HB = "tabAAAA1-0000-4000-8000-000000000001", "tabBBBB2-0000-4000-8000-000000000002"
TA, TB = HA[:8], HB[:8]
NOSUP = object()                # a frame with no supervisor block at all


def sup(holder=HA, age=0.5, busy=False):
    return {"holder": holder, "since": 1.0, "age_s": age, "tabs": 1, "busy": busy, "stale": False, "avoiding": None,
            "beat_s": 2.0, "stale_s": 10.0, "busy_max_s": 60.0}


def gframe(run, seq, s, **kw):
    """A frame of run `seq` whose supervisor block is `s` (NOSUP: none)."""
    return frame(run, seq, **kw) if s is NOSUP else frame(run, seq, supervisor=s, **kw)


def gfeed(lg, seq, t_from, t_to, s=None, step=1.0):
    """Running frames of run `seq`, t_from to t_to inclusive, `step` apart; `s` the supervisor block (A reporting)."""
    s = sup() if s is None else s
    for i in range(int(round((t_to - t_from) / step)) + 1):
        lg._track_run(gframe("running", seq, s), t_from + i * step)


def gend(lg, seq, t, s=None):
    lg._track_run(gframe("complete", seq, sup() if s is None else s), t)


def gpost(lg, level, t, tab=TA, **kw):
    lg.guard_level(dict({"level": level, "_tab": tab}, **kw), t)


def guard_s(lg):
    return [r.get("guard_s", "ABSENT") for r in kinds(lg, "run_end")]


LGa = new_log()
gpost(LGa, "clear", GT - 5)                 # before the run: the rung in force at its start
gfeed(LGa, 1, GT, GT + 99)
gpost(LGa, "off", GT + 100)
gfeed(LGa, 1, GT + 100, GT + 399)
gpost(LGa, "clear", GT + 400)
gfeed(LGa, 1, GT + 400, GT + 599)
gend(LGa, 1, GT + 600)
check("19f. a run's end says its seconds by the guard's rung: 'clear' posted before it began is carried in, 'off' at "
      "+100 s and 'clear' at +400 s are counted frame by frame to its end - {clear: 300, off: 300} of its 600 s",
      lambda: guard_s(LGa) == [{"off": 300.0, "clear": 300.0}] and kinds(LGa, "run_end")[0]["dur_s"] == 600.0,
      lambda: json.dumps(guard_s(LGa)))
LGb = new_log()
gfeed(LGb, 1, GT, GT + 599)                 # a holder reporting, whose tab has posted this console nothing
gend(LGb, 1, GT + 600)
check("19g. with no rung posted the run says so - {unreported: 600} - never zeros, never 'clear'",
      lambda: guard_s(LGb) == [{"unreported": 600.0}], lambda: json.dumps(guard_s(LGb)))
LGc = new_log()
gpost(LGc, "clear", GT - 5)
gfeed(LGc, 1, GT, GT + 29)
gpost(LGc, "hold", GT + 30)
gfeed(LGc, 1, GT + 30, GT + 49)
gfeed(LGc, 2, GT + 50, GT + 79)             # a new command supersedes run 1 at +50, the hold still in force
gend(LGc, 2, GT + 80)
check("19h. a rung that spans a superseding command is split at the frame that supersedes it: run 1 ends with "
      "{clear: 30, hold: 20}, and run 2 starts with the hold carried in - {hold: 30}, not unreported",
      lambda: guard_s(LGc) == [{"clear": 30.0, "hold": 20.0}, {"hold": 30.0}]
      and [r["run"] for r in kinds(LGc, "run_end")] == ["superseded", "complete"],
      lambda: json.dumps(guard_s(LGc)))
LGd = new_log()
gpost(LGd, "clear", GT - 5)
gfeed(LGd, 1, GT, GT + 100)
gfeed(LGd, 1, GT + 101, GT + 160, s=sup(holder=None))           # no tab holds the post
gfeed(LGd, 1, GT + 161, GT + 220, s=sup(age=60.0, busy=True))   # still named, silent 60 s (and saying it plans)
gfeed(LGd, 1, GT + 221, GT + 230, s=sup(age=A.SUPERVISOR_STALE_S))          # its last report just at the limit ...
gfeed(LGd, 1, GT + 231, GT + 240, s=sup(age=A.SUPERVISOR_STALE_S + 0.1))    # ... and just past it
gfeed(LGd, 1, GT + 241, GT + 299)
gend(LGd, 1, GT + 300)
check("19i. a frame with no holder is unreported time - and so is one whose holder is still NAMED but 60 s silent, "
      "busy or not (the `reporting` rule, not `stale`), or silent just past SUPERVISOR_STALE_S; just at it, it reports: "
      "{clear: 170, unreported: 130}",
      lambda: guard_s(LGd) == [{"clear": 170.0, "unreported": 130.0}], lambda: json.dumps(guard_s(LGd)))
LGg = new_log()
gpost(LGg, "clear", GT - 5)
gfeed(LGg, 1, GT, GT + 49)
_bad = [None, [1], "off", 5, {"_tab": TA}, {"level": None, "_tab": TA}, {"level": 5, "_tab": TA},
        {"level": ["off"], "_tab": TA}, {"level": {"x": 1}, "_tab": TA}, {"level": "OFF", "_tab": TA},
        {"level": "unreported", "_tab": TA}, {"level": "slow-ish", "_tab": TA}, {"level": "", "_tab": TA},
        {"level": "__proto__", "_tab": TA}, {"level": "off"}, {"level": "off", "_tab": 7}, {"level": "off", "_tab": ""}]


class _Unreadable(dict):        # a body that raises when it is read: whatever the shape, the post never raises
    def get(self, *_a, **_k):
        raise RuntimeError("a body that cannot be read")


_bad.append(_Unreadable(level="off", _tab=TA))
_raised = []
for _i, _d in enumerate(_bad):
    try:
        LGg.guard_level(_d, GT + 50 + _i * 0.1)
    except Exception as _e:     # noqa: BLE001 - said in the check
        _raised.append("%d: %s" % (_i, _e))
gfeed(LGg, 1, GT + 50, GT + 99)
gend(LGg, 1, GT + 100)
check("19j. only the ladder's own words count, and only from a named tab: no level, a level that is not text, 'OFF', "
      "'unreported', any other text, a body that is not a dict, no tab, a body that raises when it is read - each "
      "changes nothing and none raises; the run is {clear: 100}",
      lambda: not _raised and guard_s(LGg) == [{"clear": 100.0}], lambda: json.dumps([_raised, guard_s(LGg)]))
LGk = new_log()
gpost(LGk, "clear", GT - 10, tab=TA)        # both tabs post while no tab holds the post (every chart tab does)
gpost(LGk, "off", GT - 5, tab=TB)
gfeed(LGk, 1, GT, GT + 100)                 # A holds it ...
gfeed(LGk, 1, GT + 101, GT + 200, s=sup(holder=HB))     # ... B takes it over ...
gfeed(LGk, 1, GT + 201, GT + 299)           # ... and A takes it back, neither posting again
gend(LGk, 1, GT + 300)
check("19k. the rung counted is the HOLDER'S: two tabs posted, the post goes to the other tab and back with no new "
      "post - {clear: 200, off: 100}, not the last post received",
      lambda: guard_s(LGk) == [{"clear": 200.0, "off": 100.0}], lambda: json.dumps(guard_s(LGk)))
LGl = new_log()
gpost(LGl, "clear", GT - 5)
gfeed(LGl, 1, GT, GT + 100)
LGl._track_run(gframe("running", 1, sup()), GT + 104)       # 4 s after the last frame: still counted
LGl._track_run(gframe("running", 1, sup()), GT + 110)       # 6 s: past GUARD_GAP_S, the console was not framing
gfeed(LGl, 1, GT + 3710, GT + 3799)                         # an hour asleep, and on again
gend(LGl, 1, GT + 3800)
check("19l. a span between two frames longer than GUARD_GAP_S (5 s) is unreported, never the last rung - a PC asleep "
      "for an hour inside a run is not an hour 'clear': {clear: 194, unreported: 3606} (a 4 s span counts, 6 s not)",
      lambda: guard_s(LGl) == [{"clear": 194.0, "unreported": 3606.0}], lambda: json.dumps(guard_s(LGl)))
LGm = new_log()
gpost(LGm, "clear", GT - 5)
gfeed(LGm, 1, GT, GT + 10)
LGm._track_run(gframe("running", 1, sup(holder=None)), GT + 9.5)   # OLDER than the last (another thread's frame)
gfeed(LGm, 1, GT + 11, GT + 19)
gend(LGm, 1, GT + 20)
check("19m. a frame older than the last counts nothing - no step below zero, the last left where it was: {clear: 20} "
      "of 20 s",
      lambda: guard_s(LGm) == [{"clear": 20.0}], lambda: json.dumps(guard_s(LGm)))
LGn = new_log()
gpost(LGn, "clear", GT - 5)
_rn = None
try:
    gfeed(LGn, 1, GT, GT + 10)
    gfeed(LGn, 1, GT + 11, GT + 20, s=NOSUP)                # no supervisor block
    gfeed(LGn, 1, GT + 21, GT + 30, s="garbage")            # not a dict
    gfeed(LGn, 1, GT + 31, GT + 40, s=sup(holder=[HA]))     # a holder that is not text
    gfeed(LGn, 1, GT + 41, GT + 50, s=sup(age=None))        # no age
    gfeed(LGn, 1, GT + 51, GT + 60, s=sup(age="0.5"))       # an age that is text
    gfeed(LGn, 1, GT + 61, GT + 70, s=sup(age=True))        # ... a bool (an int to Python: 1 s)
    gfeed(LGn, 1, GT + 71, GT + 80, s=sup(age=float("-inf")))   # ... not finite
    gfeed(LGn, 1, GT + 81, GT + 89)                         # and A reporting again
    gend(LGn, 1, GT + 90)
except Exception as _e:         # noqa: BLE001 - said in the check
    _rn = "%s: %s" % (type(_e).__name__, _e)
check("19n. frames whose supervisor block is absent, not a dict, names a holder that is not text, or gives an age that "
      "is none, text, a bool or not finite: the run's start and end are written all the same, and that time is "
      "unreported - {clear: 20, unreported: 70}",
      lambda: _rn is None and len(kinds(LGn, "run_start")) == 1 and len(kinds(LGn, "run_end")) == 1
      and guard_s(LGn) == [{"clear": 20.0, "unreported": 70.0}],
      lambda: json.dumps([_rn, guard_s(LGn)]))
LGo = new_log()
LGo.guard_level({"level": "clear", "_tab": TA})            # the wall clock: these frames go through state(), as live ones


def _boom(*_a, **_k):
    raise RuntimeError("a fault in the count")


LGo._guard_walk = _boom
for _i in range(3):
    LGo.state(gframe("running", 1, sup(), lat=42.0 + _i * 0.0005))
    time.sleep(0.03)
LGo.state(gframe("complete", 1, sup(), lat=42.0015))
_reo = kinds(LGo, "run_end")
LGo2 = new_log()
gpost(LGo2, "clear", GT - 5)
gfeed(LGo2, 1, GT, GT + 10)
LGo2._run["g"]["s"]["off"] = object()      # a total that cannot be written (the last frame counts 'clear' alone)
_ro2 = None
try:
    gend(LGo2, 1, GT + 11)
except Exception as _e:         # noqa: BLE001 - said in the check
    _ro2 = "%s: %s" % (type(_e).__name__, _e)
check("19o. a fault in the count costs the run nothing else: with the count made to raise, the run's start and end are "
      "still written through state() - its distance summed, its end with NO guard_s rather than a figure nobody can "
      "vouch for; and a total that cannot be written leaves the run_end written without it",
      lambda: len(kinds(LGo, "run_start")) == 1 and len(_reo) == 1 and _reo[0]["run"] == "complete"
      and _reo[0]["dist_m"] > 100 and "guard_s" not in _reo[0]
      and _ro2 is None and len(kinds(LGo2, "run_end")) == 1 and "guard_s" not in kinds(LGo2, "run_end")[0],
      lambda: json.dumps([_reo, _ro2, guard_s(LGo2)])[:300])
LGp1, LGp2, LGp3 = new_log(), new_log(), new_log()
for _lg in (LGp1, LGp2, LGp3):
    gpost(_lg, "clear", GT - 5)
gfeed(LGp1, 1, GT, GT + 100)
LGp1.end_runs("session_end", now=GT + 100.2)
gfeed(LGp2, 1, GT, GT + 100)
LGp2.end_runs("session_end", now=GT + 130)
gfeed(LGp3, 1, GT, GT + 50)
gfeed(LGp3, 1, GT + 51, GT + 100, s=sup(age=60.0))         # the holder still named, but silent
LGp3.end_runs("session_end", now=GT + 100.2)
check("19p. a console stopped mid-run (end_runs) writes guard_s too, and the time after the last frame counts as that "
      "frame said: 0.2 s more 'clear'; unreported after a frame whose holder was not reporting; and all of it "
      "unreported past GUARD_GAP_S (stopped 30 s after the last frame)",
      lambda: guard_s(LGp1) == [{"clear": 100.2}] and kinds(LGp1, "run_end")[0]["run"] == "session_end"
      and guard_s(LGp2) == [{"clear": 100.0, "unreported": 30.0}]
      and guard_s(LGp3) == [{"clear": 50.0, "unreported": 50.2}],
      lambda: json.dumps([guard_s(LGp1), guard_s(LGp2), guard_s(LGp3)]))
LGq = new_log()
gpost(LGq, "clear", GT - 5)
gfeed(LGq, 1, GT, GT + 10)
gpost(LGq, "hold", GT + 10.8, frame_t=GT + 10.3)       # its frame came after the last one counted: placed there
gfeed(LGq, 1, GT + 11, GT + 20)
gpost(LGq, "off", GT + 20.8, frame_t=GT + 19.5)        # its frame is older than one already counted: at receipt
gfeed(LGq, 1, GT + 21, GT + 30)
gpost(LGq, "slow", GT + 30.6, frame_t="x")             # not a time: at receipt
gfeed(LGq, 1, GT + 31, GT + 40)
gpost(LGq, "edge", GT + 40.4, frame_t=GT + 45)         # a time to come: at receipt
gfeed(LGq, 1, GT + 41, GT + 50)
gpost(LGq, "helm", GT + 50.5, frame_t=float("nan"))    # NaN: at receipt
gfeed(LGq, 1, GT + 51, GT + 60)
gpost(LGq, "off", GT + 60.9)                           # at receipt ...
gpost(LGq, "clear", GT + 61.0, frame_t=GT + 60.5)      # ... and the next, its frame earlier, is never placed before it
gfeed(LGq, 1, GT + 61, GT + 69)
gend(LGq, 1, GT + 70)
check("19q. a change is placed by its post's frame_t when that falls between the run's last frame and receipt, else at "
      "receipt (a frame already counted, text, a time to come, NaN) - and never before the tab's own last change",
      lambda: guard_s(LGq) == [{"clear": 19.4, "hold": 10.5, "off": 9.8, "slow": 9.8, "edge": 10.1, "helm": 10.4}],
      lambda: json.dumps(guard_s(LGq)))
LGr = new_log()
LGr._track_run(gframe("idle", 0, sup()), GT - 20)       # a frame naming A the holder, no run
gpost(LGr, "clear", GT - 19, tab=TA)                    # A posts first: the oldest of the handful
_others = ["tab%05d" % _i for _i in range(LGr.GUARD_TABS_MAX)]
for _i, _tb in enumerate(_others[:-1]):
    gpost(LGr, "off", GT - 18 + _i * 0.1, tab=_tb)     # the handful full: A and seven more
gpost(LGr, "hold", GT - 17, tab=_others[0])            # the first of those posts again: it has posted latest now
for _i in range(LGr.GUARD_CHANGES_MAX + 4):            # and one more tab, posting more changes than a tab keeps
    gpost(LGr, ("slow", "hold")[_i % 2], GT - 10 + _i * 0.1, tab=_others[-1])
gfeed(LGr, 1, GT, GT + 99)
gend(LGr, 1, GT + 100)
check("19r. the tabs remembered are a bounded handful, and the one let go is the one that posted longest ago and is NOT "
      "holding the post - the holder's rung, posted first of all, still counts {clear: 100}, and a tab that posted "
      "again is kept over one that has not since; a tab's changes are bounded too",
      lambda: guard_s(LGr) == [{"clear": 100.0}] and len(LGr._g_tabs) == LGr.GUARD_TABS_MAX
      and _others[1] not in LGr._g_tabs and _others[0] in LGr._g_tabs and TA in LGr._g_tabs
      and len(LGr._g_tabs[_others[-1]]) == LGr.GUARD_CHANGES_MAX,
      lambda: json.dumps([guard_s(LGr), list(LGr._g_tabs), len(LGr._g_tabs.get(_others[-1]) or [])]))
LGs = new_log()
gpost(LGs, "clear", GT - 5)
gfeed(LGs, 1, GT, GT + 100)
for _i in range(1, 61):                     # paused for a minute, framed as ever
    LGs._track_run(gframe("paused", 1, sup()), GT + 100 + _i)
gpost(LGs, "hold", GT + 160.5)
gfeed(LGs, 1, GT + 161, GT + 199)
gend(LGs, 1, GT + 200)
check("19s. paused time counts - a paused run is still the run, and the guard still watches her: {clear: 160.5, hold: "
      "39.5} of 200 s, the minute paused among the 'clear'",
      lambda: guard_s(LGs) == [{"clear": 160.5, "hold": 39.5}] and kinds(LGs, "run_end")[0]["dur_s"] == 200.0,
      lambda: json.dumps(guard_s(LGs)))

# 19t. the two ends of the guard's words: the console totals only the rungs it knows (SessionLogger.GUARD_LEVELS, 19j),
# so every word the page can post as client:guard_level must be one of them - and each of them a word it can post.
# logGuardLevel posts `c.level || "clear"`, or "off"; the level is clearanceGuard's ("blind", "clear") or guard.js
# assess's. Read from the files, each function's own body: a new rung on the page with no key here fails this.
import re as _re  # noqa: E402
_page = open(os.environ.get("ASV_HTML") or os.path.join(APP, "static", "asv.html"), encoding="utf-8").read()
_gjs = open(os.path.join(os.environ.get("ASV_JS_DIR") or os.path.join(APP, "static", "js"), "guard.js"),
            encoding="utf-8").read()


def _body(src, head, nxt):
    """The text of the function that starts at `head`, to the next top-level function (`nxt`)."""
    i = src.find(head)
    if i < 0:
        return ""
    j = src.find(nxt, i + len(head))
    return src[i:j if j > 0 else len(src)]


def _words(body, pat):
    out = set()
    for m in _re.finditer(pat, body):
        out |= set(_re.findall(r'"([A-Za-z_-]*)"', m.group(1)))
    return out


_w_post = _words(_body(_page, "function logGuardLevel(", "\nfunction "), r"const level = ([^;\n]+);")
_w_guard = _words(_body(_page, "function clearanceGuard(", "\nfunction "), r"\blevel\s*:\s*([^,}\n]+)")
_w_assess = _words(_body(_gjs, "export function assess(", "\nexport function "), r"\blevel\s*:\s*([^,}\n]+)")
_w_all = _w_post | _w_guard | _w_assess
check("19t. every rung the page can post as client:guard_level is one the console totals, and every one it totals the "
      "page can post - read from logGuardLevel ('off'), clearanceGuard ('blind') and guard.js assess (five)",
      lambda: "off" in _w_post and "blind" in _w_guard and len(_w_assess) >= 5
      and _w_all == set(A.SessionLogger.GUARD_LEVELS),
      lambda: "page %s / guard %s / assess %s vs console %s" % (sorted(_w_post), sorted(_w_guard), sorted(_w_assess),
                                                              list(A.SessionLogger.GUARD_LEVELS)))

# ══ SESSIONLOGGER: INCIDENTS ══════════════════════════════════════════════════════════════════════════════════════════
LI = new_log()
T0 = 70000.0


def feed_frames(log, t_from, t_to, **kw):
    t = t_from
    while t < t_to - 1e-9:
        log._incident_frame(frame("running", 1, **kw), t)
        t += 0.25
    return t


feed_frames(LI, T0, T0 + 70)
LI._incident_frame(frame("running", 1, estop=True, autonomy="e-stop"), T0 + 70)
LI.incident_trigger("guard_override", {"x": 1}, now=T0 + 70)      # the frames' clock: a trigger extends the window
check("20. an e-stop opens a window holding the last 60 s of frames (and no more)",
      lambda: LI._inc is not None and 239 <= len(LI._inc["pre"]) <= 242 and LI._inc["pre"][0][0] >= T0 + 10,
      lambda: "pre=%d first=%s" % (len(LI._inc["pre"]), LI._inc["pre"][0][0] - T0) if LI._inc else "no window")
feed_frames(LI, T0 + 70.25, T0 + 99.9, estop=True, autonomy="e-stop")
early = kinds(LI, "incident")
LI._incident_frame(frame("running", 1, estop=True, autonomy="e-stop"), T0 + 100.1)
until(lambda: len(kinds(LI, "incident")) == 1, 3.0)
inc = kinds(LI, "incident")
check("20b. ... and 30 s later ONE incident record: the 60 s before and 30 s after, a cols header the frames match",
      lambda: early == [] and len(inc) == 1 and inc[0]["cols"][0] == "t" and len(inc[0]["cols"]) == len(inc[0]["frames"][0])
      and inc[0]["frames"][-1][0] - inc[0]["frames"][0][0] > 89 and 355 <= len(inc[0]["frames"]) <= 365
      and inc[0]["pre_s"] == 60.0 and inc[0]["post_s"] == 30.0,
      lambda: "early=%d inc=%d frames=%s" % (len(early), len(inc), len(inc[0]["frames"]) if inc else 0))
check("20c. everything that fired inside the window JOINED it - the e-stop, the autonomy change, the page's override",
      lambda: inc[0]["trigger"] == "estop" and inc[0]["triggers"] == ["estop", "autonomy:e-stop", "guard_override"]
      and len(inc[0]["fired"]) == 3,
      lambda: json.dumps(inc[0]["triggers"]) if inc else "none")
LJ = new_log()
LJ.incident_trigger("berth_grant", {"event": "granted"})
LJ.incident_trigger("survey_note", {})
none_open = LJ._inc is None
LJ.incident_trigger("berth_grant", {"event": "helm_taken"})
check("20d. berth_grant opens a window ONLY when the guard took the helm; a page kind not on the list opens none",
      lambda: none_open and LJ._inc is not None and LJ._inc["first"] == "berth_grant:helm_taken",
      lambda: "none_open=%s inc=%s" % (none_open, LJ._inc and LJ._inc["first"]))
LK = new_log()
feed_frames(LK, T0, T0 + 5)
LK._incident_frame(frame("running", 1, supervisor_held={"t": 1, "why": "x"}), T0 + 5)
LK._incident_frame(frame("running", 1, loop_fault={"error": "x"}, supervisor_held={"t": 1, "why": "x"}), T0 + 5.25)
check("20e. a supervisor stand-down and a loop fault are triggers too",
      lambda: LK._inc is not None and [n for _t, n in LK._inc["fired"]] == ["supervisor_stand_down", "loop_fault"],
      lambda: json.dumps(LK._inc["fired"]) if LK._inc else "no window")
LK.quiet_on("t")
LK.end_runs("session_end")
lk_inc = kinds(LK, "incident")
check("20f. the log going quiet WRITES an open incident as it stands, cut there (before the flag, while a routine record "
      "still lands) - it was left open, to be written hours later at the wake or dropped at a quiet session end",
      lambda: len(lk_inc) == 1 and lk_inc[0]["cut"] == "log_quiet" and lk_inc[0]["trigger"] == "supervisor_stand_down"
      and LK._inc is None and len(read(LK)) and read(LK)[-1]["kind"] == "log_quiet",
      lambda: json.dumps([[r["kind"], r.get("cut")] for r in read(LK)]))
LK2 = new_log()
LK2.incident_trigger("ais_avoid", {})
LK2.end_runs("session_end")
check("20g. ... and awake, the open window is written as it stands when the session ends",
      lambda: len(kinds(LK2, "incident")) == 1 and kinds(LK2, "incident")[0]["trigger"] == "ais_avoid")

# ══ SESSIONLOGGER: QUIET, COMMANDS, THE MISSION ═══════════════════════════════════════════════════════════════════════
LQ = new_log()
LQ.routine("targets", {"sensor": "x"})
LQ.quiet_on("home and idle")
LQ.routine("targets", {"sensor": "y"})
LQ.routine("env", {"blocks": {}})
LQ.event("connect", mode="sim")
q = read(LQ)
check("21. routine records stop AT log_quiet (the flag is raised before the record); lifecycle records still land",
      lambda: [r["kind"] for r in q] == ["targets", "log_quiet", "connect"], lambda: [r["kind"] for r in q])
LC = new_log()
LC.command("/api/cmd/goto", {"lat": 1}, 200, client="abcdefghijkl", rx_t=1234.56789, ms=12.345)
LC.command("/api/cmd/stop", {}, 200)
c = kinds(LC, "command")
check("22. a command says WHO (the tab's first 8 characters), when it was RECEIVED and how long it took; a call "
      "without them writes the record as before",
      lambda: c[0]["client"] == "abcdefgh" and c[0]["rx_t"] == 1234.568 and c[0]["ms"] == 12.3
      and not (set(c[1]) & {"client", "rx_t", "ms"}),
      lambda: json.dumps(c))
# 22c. WHO GAVE THE ORDER, AND WHY (2026-12-13): the source do_POST read from the page's X-ASV-Src - a token, or "unknown"
# for a command that came with none, decided there (_order_source), not here - and its reason, written beside the tab
# and outside the body; a call without them still writes neither (22's second record).
# PROVEN BY MUTATION (2026-12-13, a sidecar app): the record not writing src, and not cutting why, each -> 22c.
LS = new_log()
LS.command("/api/cmd/speed", {"speed": "low"}, 200, client="abcdefgh", src="governor", why="role transit; " + "w" * 300)
LS.command("/api/cmd/stop", {}, 200, src="unknown")
LS.command("/api/cmd/hold", {}, 200, src=None, why=None)
cs = kinds(LS, "command")
check("22c. ... and WHO GAVE IT, AND WHY: the source and its reason written as `src` and `why` beside the tab, outside the "
      "body, the reason cut to 200 - \"unknown\" written as given - and a call without them writes neither",
      lambda: cs[0]["src"] == "governor" and cs[0]["why"] == ("role transit; " + "w" * 300)[:200]
      and cs[0]["body"] == {"speed": "low"} and cs[0]["client"] == "abcdefgh"
      and cs[1]["src"] == "unknown" and "why" not in cs[1] and not (set(cs[2]) & {"src", "why"})
      and not (set(c[1]) & {"src", "why"}),
      lambda: json.dumps(cs)[:400])
import inspect
_post_src = inspect.getsource(A.Handler.do_POST)
check("22b. ... and `ms` is timed by perf_counter, not monotonic: on Windows monotonic is GetTickCount64, which steps every "
      "15.6 ms, and the first live recording wrote ms 0.0 for nearly every command",
      lambda: _post_src.count("time.perf_counter()") == 2 and "time.monotonic()" not in _post_src,
      lambda: "perf_counter x%d, monotonic x%d" % (_post_src.count("time.perf_counter()"), _post_src.count("time.monotonic()")))
LM = new_log()
plan = {"rev": 7, "waypoints": [{"lat": 1.0, "lon": 2.0}], "speed": "survey"}
LM.mission_source = lambda: dict(plan)
LM.write_mission("boot")
LM.mission_source = lambda: (_ for _ in ()).throw(A.MissionUnavailable("the plan file is damaged"))
LM.write_mission("boot")
m = kinds(LM, "mission")
check("23. the mission record: the plan, its revision and a digest of its CANONICAL JSON (key order does not move it); "
      "a plan that cannot be read is said, never raised",
      lambda: m[0]["rev"] == 7 and m[0]["mission"] == plan and m[0]["sha256"] == A._plan_digest(
          {"speed": "survey", "waypoints": [{"lon": 2.0, "lat": 1.0}], "rev": 7})
      and len(m[0]["sha256"]) == 64 and "damaged" in m[1]["error"] and "mission" not in m[1],
      lambda: json.dumps(m)[:240])
LM.mission_source = lambda: dict(plan)
LM.quiet_on("t")
LM.wake("planned")
until(lambda: len(kinds(LM, "mission")) == 3, 3.0)
check("23b. after a wake the plan on disk is written again (why: log_resume)",
      lambda: [r.get("why") for r in kinds(LM, "mission")] == ["boot", "boot", "log_resume"],
      lambda: [r.get("why") for r in kinds(LM, "mission")])

# ══ THE SESSION'S DESCRIPTION ═════════════════════════════════════════════════════════════════════════════════════════
PD = STATE.path("prev")
os.makedirs(PD)
check("24. no other recording: prev is null", lambda: A._prev_session(PD, os.path.join(PD, "asv_own.jsonl")) is None)


def put(name, recs, pad_kb=0):
    with open(os.path.join(PD, name), "w", encoding="utf-8") as f:
        for k in range(pad_kb):
            f.write(json.dumps({"t": 1.0, "kind": "telemetry", "run": "x", "wp_index": 99, "pad": "p" * 1000}) + "\n")
        for r in recs:
            f.write(json.dumps(r) + "\n")


put("asv_20261101-000000.jsonl", [{"t": 5, "kind": "session_end"}])
put("asv_20261102-000000.jsonl", [
    {"t": 10, "kind": "state", "state": {"run": "running", "armed": True, "behavior": "survey", "wp_index": 3,
                                         "wp_total": 9}},
    {"t": 11, "kind": "telemetry", "run": "running", "wp_index": 4},
    {"t": 12, "kind": "command", "path": "/api/cmd/start"}], pad_kb=200)
put("asv_20261103-000000.jsonl", [{"t": 1, "kind": "session_start"}])     # this one is OURS - never the previous
p = A._prev_session(PD, os.path.join(PD, "asv_20261103-000000.jsonl"))
check("24b. prev is the newest OTHER recording, read from its tail: it did not end clean, and it was running survey "
      "at waypoint 4 of 9 (the trace after the snapshot is the newer word)",
      lambda: p["name"] == "asv_20261102-000000.jsonl" and p["ended_clean"] is False and p["last_kind"] == "command"
      and p["run"] == "running" and p["armed"] is True and p["behavior"] == "survey" and p["wp_index"] == 4
      and p["wp_total"] == 9 and p["last_t"] == 12,
      lambda: json.dumps(p))
os.remove(os.path.join(PD, "asv_20261102-000000.jsonl"))
p2 = A._prev_session(PD, os.path.join(PD, "asv_20261103-000000.jsonl"))
check("24c. a recording that ended with session_end ended clean",
      lambda: p2["name"] == "asv_20261101-000000.jsonl" and p2["ended_clean"] is True, lambda: json.dumps(p2))
_reads = []
_real_open = open


def _counting_open(path, mode="r", *a, **k):
    f = _real_open(path, mode, *a, **k)
    if "b" in mode and str(path).endswith(".jsonl"):
        real_read = f.read

        def read_(n=-1):
            data = real_read(n)
            _reads.append(len(data))
            return data
        f.read = read_
    return f


put("asv_20261102-000000.jsonl", [{"t": 1, "kind": "x"}], pad_kb=300)
import builtins  # noqa: E402
builtins.open = _counting_open
try:
    A._prev_session(PD, os.path.join(PD, "asv_20261103-000000.jsonl"))
finally:
    builtins.open = _real_open
check("24d. a 300 KB recording is read from its last 64 KB, never whole",
      lambda: _reads and max(_reads) <= A.PREV_TAIL_B, lambda: "reads=%s" % _reads)

# _git_ident: a worktree's .git is a FILE
GD = STATE.path("git")
APPD = os.path.join(GD, "app")
os.makedirs(os.path.join(GD, "main", ".git", "worktrees", "wt"))
os.makedirs(os.path.join(GD, "main", ".git", "refs", "heads", "feat"))
os.makedirs(APPD)
SHA = "0123456789abcdef0123456789abcdef01234567"
with open(os.path.join(APPD, ".git"), "w") as f:
    f.write("gitdir: ../main/.git/worktrees/wt\n")
with open(os.path.join(GD, "main", ".git", "worktrees", "wt", "HEAD"), "w") as f:
    f.write("ref: refs/heads/feat/mission-record\n")
with open(os.path.join(GD, "main", ".git", "worktrees", "wt", "commondir"), "w") as f:
    f.write("../..\n")
with open(os.path.join(GD, "main", ".git", "refs", "heads", "feat", "mission-record"), "w") as f:
    f.write(SHA + "\n")
g1 = A._git_ident(APPD)
os.remove(os.path.join(GD, "main", ".git", "refs", "heads", "feat", "mission-record"))
with open(os.path.join(GD, "main", ".git", "packed-refs"), "w") as f:
    f.write("# pack-refs with: peeled fully-peeled sorted\n%s refs/heads/feat/mission-record\n" % SHA.replace("0", "f"))
g2 = A._git_ident(APPD)
with open(os.path.join(GD, "main", ".git", "worktrees", "wt", "HEAD"), "w") as f:
    f.write(SHA + "\n")
g3 = A._git_ident(APPD)
g4 = A._git_ident(os.path.join(GD, "nowhere"))
check("25. git is read BY FILE through a worktree's .git file and its commondir: the loose ref, then packed-refs, then "
      "a detached HEAD - and no checkout is two nulls, never a raise",
      lambda: g1 == {"head": SHA, "branch": "feat/mission-record"}
      and g2 == {"head": SHA.replace("0", "f"), "branch": "feat/mission-record"}
      and g3 == {"head": SHA, "branch": None} and g4 == {"head": None, "branch": None},
      lambda: json.dumps([g1, g2, g3, g4]))

# the manifest's args
_real_log = A.LOG
A.LOG = new_log()
try:
    ns = argparse.Namespace(sim=True, vcu=None, state_dir=STATE.dir, ais="http://bob:secretpw@127.0.0.1:8790",
                            no_ais_service=True, no_tide_window=False, no_weather_window=True, port=8795,
                            aisstream_key="AKEY", password="PW", api_token="TOK", client_secret="CS", vessel="x")
    man = A._manifest(ns)
finally:
    A.LOG = _real_log
mj = json.dumps(man)
check("26. the manifest names every flag EXCEPT any whose name reads as a secret, and an AIS base without its "
      "user:password",
      lambda: man["args"]["port"] == 8795 and man["args"]["vessel"] == "x"
      and not (set(man["args"]) & {"aisstream_key", "password", "api_token", "client_secret"})
      and "AKEY" not in mj and "secretpw" not in mj and "TOK" not in mj and man["args"]["ais"] == "http://127.0.0.1:8790",
      lambda: json.dumps(man["args"])[:300])
check("26b. ... its mode, zone, runtime and build",
      lambda: man["mode"] == "sim" and isinstance(man["tz"]["utc_offset_s"], int) and man["tz"]["name"]
      and man["runtime"]["python"].count(".") == 2 and len(man["build"]["fingerprint"] or "") >= 8
      and man["station_windows"] == {"tide": True, "weather": False},
      lambda: json.dumps({k: man[k] for k in ("mode", "tz", "runtime", "build", "station_windows")}))

# /api/logs labels
LD = STATE.path("labels")
os.makedirs(LD)
lp = os.path.join(LD, "asv_20261104-120000.jsonl")
with open(lp, "w", encoding="utf-8") as f:
    for r in ({"t": 1, "kind": "session_start", "port": 8795, "argv": ["--sim", "--port", "8795"]},
              {"t": 2, "kind": "manifest", "mode": "sim"},
              {"t": 3, "kind": "port", "port": {"id": "newcastle", "name": "New Castle"}},
              {"t": 4, "kind": "vessel", "id": "ben_cworker4"}):
        f.write(json.dumps(r) + "\n")
with open(lp, "rb") as fi, gzip.open(lp + ".gz", "wb") as fo:
    shutil.copyfileobj(fi, fo)
lp2 = os.path.join(LD, "asv_20261001-120000.jsonl")
with open(lp2, "w", encoding="utf-8") as f:
    f.write(json.dumps({"t": 1, "kind": "session_start", "port": 8791,
                        "argv": ["--vcu", "10.0.0.5", "--vessel", "drix08", "--base", "durham"]}) + "\n")
st1, st2, st3 = os.stat(lp), os.stat(lp + ".gz"), os.stat(lp2)
lab1 = A._log_label(lp, os.path.basename(lp), st1.st_size, st1.st_mtime)
lab2 = A._log_label(lp + ".gz", os.path.basename(lp) + ".gz", st2.st_size, st2.st_mtime)
lab3 = A._log_label(lp2, os.path.basename(lp2), st3.st_size, st3.st_mtime)
check("27. a recording is labeled from its head - port, mode, vessel, base - plain or .gz",
      lambda: lab1 == {"port": 8795, "mode": "sim", "vessel": "ben_cworker4", "base": "New Castle"} and lab2 == lab1,
      lambda: json.dumps([lab1, lab2]))
check("27b. an OLD recording (session_start alone) is labeled from its argv",
      lambda: lab3["mode"] == "real" and lab3["vessel"] == "drix08" and lab3["base"] == "durham" and lab3["port"] == 8791,
      lambda: json.dumps(lab3))

# WHERE IT RAN (2026-11-10): his overnight Eastport survey was listed under the base the console BOOTED at ("pago pago")
# and taken for a recording that did not exist
PE = lambda i, n: {"id": i, "name": n}  # noqa: E731
pl_a = A.places_label([{"id": "pago", "name": "Pago Pago", "runs": 0}, {"id": "east", "name": "Eastport, ME", "runs": 1}])
pl_b = A.places_label([{"id": "cas", "name": "Castine", "runs": 0}, {"id": "nc", "name": "New Castle", "runs": 0}])
pl_c = A.places_label([{"id": "cas", "name": "Castine", "runs": 2}, {"id": "x", "name": "Durham", "runs": 0},
                       {"id": "nc", "name": "New Castle", "runs": 3}, {"id": "nc2", "name": "New Castle", "runs": 1}])
check("27c. places_label: the bases a run started at, in order; with no run, every base it was at; a name once in a row",
      lambda: pl_a == ["Eastport, ME"] and pl_b == ["Castine", "New Castle"] and pl_c == ["Castine", "New Castle"]
      and A.places_label(None) == [] and A.places_label([{"id": None, "name": None, "runs": 1}, 7]) == [],
      lambda: json.dumps([pl_a, pl_b, pl_c]))

lgp = new_log()
lgp.event("session_start", port=8795)
lgp.event("manifest", mode="sim")
lgp.event("port", why="boot", port=PE("pago", "Pago Pago"))
lgp.event("port", why="switch", port=PE("east", "Eastport, ME"))
lgp.event("port", why="reload", port=PE("east", "Eastport, ME"))       # the base in force again: not a second visit
lgp._write("run_start", {"run_id": "r1", "run_seq": 1})
lgp._write("run_start", {"run_id": "r2", "run_seq": 2})
lgp.event("port", why="switch", port={"id": None})                       # a record naming no base moves nothing
pls = lgp.places()
if pls:
    pls[0]["runs"] = 99                                                # a COPY: the logger's own is untouched
check("27d. a SessionLogger keeps where its session ran from the records it WRITES: a switch is a second base, the same "
      "base again is not, a run counts against the base in force",
      lambda: [(p["id"], p["runs"]) for p in lgp.places()] == [("pago", 0), ("east", 2)]
      and A.places_label(lgp.places()) == ["Eastport, ME"],
      lambda: json.dumps(lgp.places()))
lgp.event("port", why="switch", port=PE("nc", "New Castle"))           # a switch AFTER a run: only the summary has it
lgp._write("run_start", {"run_id": "r3", "run_seq": 3})
lgp.event("session_summary", places=lgp.places())
lgp.event("session_end")
lgp.close()
_sum_name = os.path.basename(lgp.path)
_sum_dir = os.path.dirname(lgp.path)
st_s = os.stat(lgp.path)
_pt = A._prev_tail(_sum_dir, _sum_name)
check("27e. a recording with a `session_summary` in its tail is listed under the bases its runs started at - and still "
      "ends clean (session_end is its last record)",
      lambda: A._summary_places(lgp.path) == lgp.places() and A._log_places(lgp.path, _sum_name, st_s.st_size,
                                                                           st_s.st_mtime) == ["Eastport, ME", "New Castle"]
      and _pt["ended_clean"] is True and _pt["last_kind"] == "session_end",
      lambda: json.dumps([A._summary_places(lgp.path), _pt.get("last_kind")]))

# one that did NOT end cleanly (or predates the summary): read from its head, as far as its first run - a switch AFTER
# that run is not read (the named residual), and filler bigger than one chunk sits between
LP2 = STATE.path("labels2")
os.makedirs(LP2)
hp = os.path.join(LP2, "asv_20261109-194359.jsonl")
_fill = json.dumps({"t": 5, "kind": "telemetry", "pad": "x" * 900}) + "\n"
with open(hp, "w", encoding="utf-8") as f:
    for r in ({"t": 1, "kind": "session_start", "port": 8791}, {"t": 2, "kind": "manifest", "mode": "sim"},
              {"t": 3, "kind": "port", "why": "boot", "port": PE("pago", "pago pago")}):
        f.write(json.dumps(r) + "\n")
    f.write(_fill * 60)
    # the switch STRADDLES the first chunk's end (a line cut by a read is carried into the next)
    _sw = json.dumps({"t": 4, "kind": "port", "why": "switch", "port": PE("east", "Eastport, ME")}) + "\n"
    _gap = A.LOG_PLACES_CHUNK_B - 30 - f.tell()
    f.write(json.dumps({"t": 5, "kind": "telemetry", "pad": "y" * (_gap - 45)}).ljust(_gap - 1) + "\n")
    f.write(_sw)
    f.write(_fill * 100)
    f.write(json.dumps({"t": 6, "kind": "run_start", "run_id": "r1"}) + "\n")
    f.write(json.dumps({"t": 7, "kind": "port", "why": "switch", "port": PE("nc", "New Castle")}) + "\n")
    f.write(json.dumps({"t": 8, "kind": "run_start", "run_id": "r2"}) + "\n")
with open(hp, "rb") as fi, gzip.open(hp + ".gz", "wb") as fo:
    shutil.copyfileobj(fi, fo)
with open(hp, "rb") as f:
    _hb = f.read()
_sw_at = _hb.rfind(b"\n", 0, _hb.find(b'"kind": "port", "why": "switch"')) + 1
_sw_end = _hb.find(b"\n", _sw_at)
st_h, st_hz = os.stat(hp), os.stat(hp + ".gz")
hp_l = A._log_places(hp, os.path.basename(hp), st_h.st_size, st_h.st_mtime)
hp_z = A._log_places(hp + ".gz", os.path.basename(hp) + ".gz", st_hz.st_size, st_hz.st_mtime)
check("27f. without a summary, a recording is named by where its FIRST run started (read from its head, past the first "
      "chunk; plain or .gz) - not the base it booted at",
      lambda: _sw_at < A.LOG_PLACES_CHUNK_B < _sw_end
      and A._summary_places(hp) is None and hp_l == ["Eastport, ME"] and hp_z == ["Eastport, ME"]
      and A._log_label(hp, os.path.basename(hp), st_h.st_size, st_h.st_mtime)["base"] == "pago pago",
      lambda: json.dumps([hp_l, hp_z, _sw_at, _sw_end]))

np_ = os.path.join(LP2, "asv_20261108-082442.jsonl")
with open(np_, "w", encoding="utf-8") as f:
    for r in ({"t": 1, "kind": "session_start", "port": 8791}, {"t": 2, "kind": "manifest", "mode": "sim"},
              {"t": 3, "kind": "port", "why": "boot", "port": PE("nc", "New Castle, NH")},
              {"t": 4, "kind": "port", "why": "switch", "port": PE("pago", "pago pago")}):
        f.write(json.dumps(r) + "\n")
op_ = os.path.join(LP2, "asv_20261001-120000.jsonl")
with open(op_, "w", encoding="utf-8") as f:
    f.write(json.dumps({"t": 1, "kind": "session_start", "port": 8791, "argv": ["--base", "durham"]}) + "\n")
    f.write(json.dumps({"t": 2, "kind": "port", "why": "boot", "port": PE("x", "would-be")}) + "\n")
_np, _op = os.stat(np_), os.stat(op_)
np_l = A._log_places(np_, os.path.basename(np_), _np.st_size, _np.st_mtime)
op_l = A._log_places(op_, os.path.basename(op_), _op.st_size, _op.st_mtime)
check("27g. a session with no run is named by every base it was at; one older than the manifest record by none (its "
      "`base` names it, as before)",
      lambda: np_l == ["New Castle, NH", "pago pago"] and op_l == [] and A._head_places(op_, False) == [],
      lambda: json.dumps([np_l, op_l]))

_real_log_dir, _real_LOG = A.LOG_DIR, A.LOG
lg_live = new_log()
lg_live.event("manifest", mode="sim")
lg_live.event("port", why="boot", port=PE("pago", "pago pago"))
lg_live.event("port", why="switch", port=PE("east", "Eastport, ME"))
lg_live._write("run_start", {"run_id": "r1"})
shutil.copyfile(hp, os.path.join(os.path.dirname(lg_live.path), os.path.basename(hp)))
try:
    A.LOG_DIR, A.LOG = os.path.dirname(lg_live.path), lg_live
    lg_live.sync(10.0)                  # its `base` is read from the file, which the writer thread writes ...
    rows_l = {r["name"]: r for r in A.list_logs()}      # ... its places are the logger's, so the next read waits for none
    lg_live.event("port", why="switch", port=PE("nc", "New Castle"))
    lg_live._write("run_start", {"run_id": "r2"})
    rows_l2 = {r["name"]: r for r in A.list_logs()}
finally:
    A.LOG_DIR, A.LOG = _real_log_dir, _real_LOG
_ln = os.path.basename(lg_live.path)
check("27h. /api/logs rows carry `places`: the LIVE recording's from its own logger (a switch shows at once), every "
      "other's from its file",
      lambda: rows_l[_ln]["places"] == ["Eastport, ME"] and rows_l2[_ln]["places"] == ["Eastport, ME", "New Castle"]
      and rows_l[os.path.basename(hp)]["places"] == ["Eastport, ME"] and rows_l[_ln]["base"] == "pago pago",
      lambda: json.dumps([rows_l.get(_ln, {}).get("places"), rows_l2.get(_ln, {}).get("places")]))
_msrc = inspect.getsource(A.main)
_i_sum, _i_end = _msrc.find('LOG.event("session_summary", places=LOG.places())'), _msrc.rfind('LOG.event("session_end")')
check("27i. the console writes its session_summary at shutdown, BEFORE its session_end (so the tail still ends clean)",
      lambda: 0 < _i_sum < _i_end, lambda: "summary at %d, session_end at %d" % (_i_sum, _i_end))
check("28. /api/logevent is a quiet post: the client record is the record, not a command line beside it",
      lambda: "/api/logevent" in A.LOG_QUIET_POSTS and "/api/enc/corridor" in A.LOG_QUIET_POSTS)
check("29. a number that is not finite (or is a bool) is not a number in the record",
      lambda: A._rec_num(float("nan"), 2) is None and A._rec_num(float("inf"), 2) is None and A._rec_num(True, 2) is None
      and A._rec_num(1.23456, 2) == 1.23 and A._rec_num("3", 2) is None)

# the AIS service's own record of WHEN
reg = S.Registry()
t_heard1 = time.time()
reg.update(351759000, "aisstream", lat=42.1, lon=-70.1, sog=5.0, cog=10.0)
time.sleep(0.4)
v1 = reg.snapshot()[0]
t_heard2 = time.time()
reg.update(351759000, "aisstream", lat=42.101, lon=-70.1, sog=5.0, cog=10.0)
v2 = reg.snapshot()[0]
check("30. the AIS service says WHEN it heard her (obs_t: the report's epoch, not the moment it was asked) and, from "
      "her second report, her reporting interval",
      lambda: abs(v1["obs_t"] - t_heard1) < 0.2 and "pos_gap" not in v1 and abs(v2["obs_t"] - t_heard2) < 0.2
      and 0.3 <= v2["pos_gap"] <= 5.0,
      lambda: json.dumps([t_heard1, {k: v1.get(k) for k in ("obs_t", "pos_gap")}, t_heard2,
                          {k: v2.get(k) for k in ("obs_t", "pos_gap")}]))

# the buoys' own rows (A9 extra): every column the NDBC row had, its own time, the station's position
_ndbc_t = time.strftime("%Y %m %d %H %M", time.gmtime(time.time() - 1800))
_real_st, _real_http = A._load_ndbc_stations, A._env_http_get
A._load_ndbc_stations = lambda timeout=30.0: [{"id": "44013", "lat": 42.35, "lon": -70.65},
                                              {"id": "BUZM3", "lat": 41.40, "lon": -71.03}]


def _fake_ndbc(url, timeout=15.0):
    return ("#YY  MM DD hh mm WDIR WSPD GST  WVHT   DPD   APD MWD   PRES  ATMP  WTMP  DEWP  VIS\n"
            "#yr  mo dy hr mn degT m/s  m/s     m   sec   sec degT   hPa  degC  degC  degC  nmi\n"
            "%s 240  6.0  8.0   0.8   6.0   4.5 230 1012.3  10.5  12.25   5.0   MM\n" % _ndbc_t)


A._env_http_get = _fake_ndbc
try:
    fenv = A.fetch_environment(42.3, -70.7)
finally:
    A._load_ndbc_stations, A._env_http_get = _real_st, _real_http
b0 = (fenv.get("buoys") or [{}])[0]
with A.ENV._lock:
    _real_last = A.ENV._last
    A.ENV._last = fenv
try:
    env_buoys, env_snap = A.ENV.buoys(), A.ENV.snapshot()
finally:
    with A.ENV._lock:
        A.ENV._last = _real_last
check("31. each buoy's OWN row rides the reading for the record: its id, distance, position and time, and every NDBC "
      "column it had (pressure, air, water, dew point) - a missing one left out, not zero - and never the 4 Hz frame",
      lambda: [b["id"] for b in fenv["buoys"]] == ["44013", "BUZM3"] and b0["lat"] == 42.35 and b0["PRES"] == 1012.3
      and b0["ATMP"] == 10.5 and b0["WTMP"] == 12.25 and b0["DEWP"] == 5.0 and "VIS" not in b0
      and abs(b0["t"] - (time.time() - 1800)) < 120 and env_buoys == fenv["buoys"] and "buoys" not in env_snap
      and env_snap.get("obs_t") == fenv.get("obs_t"),
      lambda: json.dumps([fenv.get("buoys"), sorted(env_snap)])[:300])

# the water's and the current's own times, as epochs (A9)
with A.WATER._lock:
    _wl = A.WATER._last
    A.WATER._last = {"ok": True, "offset_m": 0.4, "t": "2026-11-05 14:30", "station": "8423898"}
with A.CURRENTS._lock:
    _cl, _ca = A.CURRENTS._last, A.CURRENTS._sampled_at
    A.CURRENTS._last, A.CURRENTS._sampled_at = {"ok": True, "speed_kn": 0.5, "set_deg": 90.0}, 1793900000.04
try:
    wsnap, csnap = A.WATER.snapshot(), A.CURRENTS.snapshot()
finally:
    with A.WATER._lock:
        A.WATER._last = _wl
    with A.CURRENTS._lock:
        A.CURRENTS._last, A.CURRENTS._sampled_at = _cl, _ca
import calendar  # noqa: E402
check("32. the water level carries its station's own time as an epoch (CO-OPS' time is GMT), the current the epoch it "
      "was computed",
      lambda: wsnap["obs_t"] == calendar.timegm(time.strptime("2026-11-05 14:30", "%Y-%m-%d %H:%M"))
      and csnap["sampled_t"] == 1793900000.0,
      lambda: json.dumps([wsnap.get("obs_t"), csnap.get("sampled_t")]))

# ══ THE REVIEW OF 2026-11-05 (one check per repair; each killed by its mutant) ════════════════════════════════════════
# R1. the recorder's plan read is PURE: it refreshes neither _MISSION_CACHE nor _PLAN_COMPLETION
import inspect as _insp  # noqa: E402
with open(A.MISSION_PATH, "w", encoding="utf-8") as f:
    json.dump({"rev": 3, "waypoints": [], "completion": "loiter", "arrival_radius_m": 12.0}, f)
_sent = {"sentinel": True}
_c0, _p0 = A._MISSION_CACHE, A._PLAN_COMPLETION
A._MISSION_CACHE, A._PLAN_COMPLETION = _sent, "repeat"
try:
    pure = A.load_mission(refresh=False)
    pure_cache, pure_pc = A._MISSION_CACHE, A._PLAN_COMPLETION
    full = A.load_mission()
    full_cache_rev, full_pc = A._MISSION_CACHE.get("rev"), A._PLAN_COMPLETION
finally:
    A._MISSION_CACHE, A._PLAN_COMPLETION = _c0, _p0
    os.remove(A.MISSION_PATH)
_main_src = _insp.getsource(A.main)
check("R1. the session record's plan read is a PURE read - it leaves the console's command caches (end-of-plan, the "
      "radii) alone; a reload still refreshes them - and main() hands the logger THAT read, not load_mission",
      lambda: pure["completion"] == "loiter" and pure["rev"] == 3 and pure_cache is _sent and pure_pc == "repeat"
      and full_cache_rev == 3 and full_pc == "loiter"
      and "LOG.mission_source = lambda: load_mission(refresh=False)" in _main_src
      and "LOG.mission_source = load_mission\n" not in _main_src.replace("\r\n", "\n"),
      lambda: json.dumps([pure.get("completion"), pure_pc, full_cache_rev, full_pc]))

# R2. the command line as the record carries it
red = A._argv_redacted(["--sim", "--ais", "http://bob:secretpw@aishost:8790", "--aisstream-key", "KEYVALUE",
                        "--api-token=TOKVAL", "--vcu", "joe:pw2@10.0.0.5", "--port", "8795", "--ais-nmea", "udp:10110"])
check("R2. session_start's argv is REDACTED by the manifest's own rule: a secret-named flag's value (spaced or =), a URL's "
      "user:password, a scheme-less user:pw@host - and main() writes it through _argv_redacted",
      lambda: red == ["--sim", "--ais", "http://aishost:8790", "--aisstream-key", "<redacted>", "--api-token=<redacted>",
                      "--vcu", "10.0.0.5", "--port", "8795", "--ais-nmea", "udp:10110"]
      and "argv=_argv_redacted(sys.argv[1:])" in _main_src and "argv=sys.argv[1:]" not in _main_src,
      lambda: json.dumps(red))

# R3. paths in the manifest name no account
_home = os.path.expanduser("~")
pr = [A._path_for_record(os.path.join(A.APP_DIR, "mission.json")),
      A._path_for_record(os.path.join(_home, "AppData", "x.log")),
      A._path_for_record(A.APP_DIR, app_rel=False), A._path_for_record(None),
      # the temp folder as Windows hands it over: in its 8.3 form (C:\Users\<NAME~1>\...) - the short name is the account too
      A._path_for_record(os.path.join(tempfile.gettempdir(), "x.jsonl"))]
_tmp_home = os.path.normcase(os.path.realpath(tempfile.gettempdir())).startswith(os.path.normcase(os.path.realpath(_home)))
check("R3. a recorded path is <app>/... under the app, ~/... under the home folder - never the account name, nor its 8.3 "
      "short form (the temp folder's, as Windows hands it over)",
      lambda: pr[0] == "<app>/mission.json" and pr[1] == "~/AppData/x.log" and _home not in json.dumps(pr)
      and (pr[2].startswith("~/") or not os.path.normcase(A.APP_DIR).startswith(os.path.normcase(_home))) and pr[3] is None
      and ((pr[4].startswith("~/") and "~1" not in pr[4]) or not _tmp_home),
      lambda: json.dumps(pr) + " temp under home: %s" % _tmp_home)

# R4. the previous session is THIS console's own, by its port
PP = STATE.path("prev_port")
os.makedirs(PP)


def putp(name, recs):
    with open(os.path.join(PP, name), "w", encoding="utf-8") as f:
        for r in recs:
            f.write(json.dumps(r) + "\n")


putp("asv_20261101-100000.jsonl", [{"t": 1, "kind": "session_start", "port": 8791},
                                   {"t": 9, "kind": "state", "state": {"run": "running", "armed": True}}])
putp("asv_20261101-110000.jsonl", [{"t": 1, "kind": "session_start", "port": 8796}, {"t": 2, "kind": "session_end"}])
putp("asv_20261101-120000.jsonl", [{"t": 1, "kind": "session_start", "port": 8791},
                                   {"t": 2, "kind": "session_end", "reason": "port in use"}])
putp("asv_20261101-130000.jsonl", [{"t": 1, "kind": "session_start"}])        # this one is OURS
pp = A._prev_session(PP, os.path.join(PP, "asv_20261101-130000.jsonl"), port=8791)
pany = A._prev_session(PP, os.path.join(PP, "asv_20261101-130000.jsonl"))
check("R4. prev is the newest recording of THIS console's port - not a verification console's newer one on 8796, not "
      "one that never served (the port was in use) - so the crashed, armed run is the one named",
      lambda: pp["name"] == "asv_20261101-100000.jsonl" and pp["ended_clean"] is False and pp["run"] == "running"
      and "never_served" not in pp and pany["name"] == "asv_20261101-120000.jsonl"
      # ... and the manifest asks it BY ITS PORT (a port=None there is every console's newest again)
      and 'port=getattr(args, "port", None))' in _insp.getsource(A._manifest),
      lambda: json.dumps([pp, pany and pany.get("name")]))

# R5. runs: monotonic in run_seq
LRM = new_log()
for fr_ in (frame("running", 5), frame("running", 6), frame("running", 5), frame("running", 6)):
    LRM.state(fr_)
rs5, re5 = kinds(LRM, "run_start"), kinds(LRM, "run_end")
LRM2 = new_log()
for fr_ in (frame("running", 7), frame("stopped", 7), frame("running", 7), frame("idle", 7)):
    LRM2.state(fr_)
rs7, re7 = kinds(LRM2, "run_start"), kinds(LRM2, "run_end")
check("R5. a LATE frame (built before a Go-To bumped run_seq, logged after it) does not end the new run nor open the old "
      "one again; and a run that has ended never re-opens on a late 'running' frame of its own run_seq",
      lambda: [r["run_seq"] for r in rs5] == [5, 6] and len(re5) == 1 and re5[0]["run_seq"] == 5
      and re5[0]["next_run_seq"] == 6 and [r["run_seq"] for r in rs7] == [7] and len(re7) == 1
      and re7[0]["run"] == "stopped",
      lambda: json.dumps([[r["run_seq"] for r in rs5], [[r["run_seq"], r["run"]] for r in re5],
                          [r["run_seq"] for r in rs7], [[r["run_seq"], r["run"]] for r in re7]]))

# R6. a trigger inside an open window extends it, capped
LIX = new_log()
feed_frames(LIX, T0, T0 + 5)
LIX._incident_frame(frame("running", 1, estop=True, autonomy="e-stop"), T0 + 5)
feed_frames(LIX, T0 + 5.25, T0 + 33, estop=True, autonomy="e-stop")
LIX._incident_frame(frame("running", 1, estop=True, autonomy="e-stop", loop_fault={"e": 1}), T0 + 33)
until_after = LIX._inc and LIX._inc["until"]
feed_frames(LIX, T0 + 33.25, T0 + 62.9, estop=True, autonomy="e-stop", loop_fault={"e": 1})
still_open = LIX._inc is not None
LIX._incident_frame(frame("running", 1, estop=True, autonomy="e-stop", loop_fault={"e": 1}), T0 + 63.1)
until(lambda: len(kinds(LIX, "incident")) == 1, 3.0)
ix = kinds(LIX, "incident")
LCAP = new_log()
with LCAP._inc_lock:
    LCAP._incident_open("a", T0)
    for k in range(1, 8):
        LCAP._incident_open("b%d" % k, T0 + 28 * k)
cap_until = LCAP._inc["until"]
check("R6. a trigger INSIDE the window gives it the post-window again (an e-stop then a loop fault 28 s on: frames to 30 s "
      "after the second) - capped INCIDENT_MAX_POST_S after the first, so a storm cannot hold it open",
      lambda: abs(until_after - (T0 + 63)) < 1e-6 and still_open and len(ix) == 1
      and ix[0]["frames"][-1][0] - (T0 + 33) >= 29.9 and abs(cap_until - (T0 + A.SessionLogger.INCIDENT_MAX_POST_S)) < 1e-6,
      lambda: json.dumps({"until": until_after and until_after - T0, "open": still_open, "n": len(ix),
                          "last": ix[0]["frames"][-1][0] - T0 if ix else None, "cap": cap_until - T0}))

# R7. a wake re-seeds the edges, and the ring starts empty
LW = new_log()
feed_frames(LW, T0, T0 + 10)
LW.quiet_on("home and idle")
# a frame thread that passed the quiet test before the flag went up, and appended after quiet_on cleared the ring
LW._ring.append([round(T0 + 10.1, 3)] + [None] * 16)
LW.wake("planned")
LW._incident_frame(frame("running", 1, estop=True, autonomy="e-stop"), T0 + 30)    # latched while the log was quiet
seeded_quiet = LW._inc is None
feed_frames(LW, T0 + 30.25, T0 + 35)
LW._incident_frame(frame("running", 1, estop=True, autonomy="e-stop"), T0 + 35)    # a REAL edge after the wake
w_inc = LW._inc
check("R7. after a wake the first frame SEEDS the edges - an E-STOP latched while quiet fires no incident at the wake - "
      "and an incident after the wake holds no frame from before the gap (not even one a frame thread appended after "
      "quiet_on cleared the ring: the wake clears it again)",
      lambda: seeded_quiet and w_inc is not None and w_inc["first"] == "estop"
      and min(f[0] for f in w_inc["pre"]) >= T0 + 30,
      lambda: "seeded=%s first=%s pre_from=%s" % (seeded_quiet, w_inc and w_inc["first"],
                                                  w_inc and min(f[0] for f in w_inc["pre"]) - T0))

# R8. the AIS record asks with the floor the page's poll asked for, while it is fresh
_asked = []
_real_traffic = A.ais_traffic
A.ais_traffic = lambda lat, lon, held=(), floor_km=0.0: (_asked.append(floor_km) or {"ok": True, "vessels": []})
try:
    _was = list(A._AIS_FLOOR_ASKED)
    A._AIS_FLOOR_ASKED[:] = [27.78, time.monotonic()]
    A._ais_targets(dict(BOAT))
    A._AIS_FLOOR_ASKED[:] = [27.78, time.monotonic() - A.AIS_FLOOR_TTL_S - 1]
    A._ais_targets(dict(BOAT))
    A._AIS_FLOOR_ASKED[:] = [0.0, time.monotonic()]
    A._ais_targets(dict(BOAT))
finally:
    A.ais_traffic = _real_traffic
    A._AIS_FLOOR_ASKED[:] = _was
_get_src = _insp.getsource(A.Handler._serve_ais)
check("R8. on a passage the record asks with the page's floor (15 nm), not the 5 nm setting - while the poll that asked "
      "is fresh (AIS_FLOOR_TTL_S); a stale ask, or none, is the setting again; and /api/ais is what remembers it",
      lambda: _asked == [27.78, 0.0, 0.0] and "_AIS_FLOOR_ASKED[:] = [floor_km, time.monotonic()]" in _get_src,
      lambda: json.dumps(_asked))


# R8b. THE REAL HANDLER, on a fake request: only a poll that ASKS a floor writes it (2026-11-11). Every poll wrote it, so
# a tab polling with none - another chart tab, the page's reads along its route, a stale tab on the port - canceled the
# passage page's ask, and tests/mission_record.py 11b recorded 5 nm under a stray tab's 5 s poll.
class _AisReq:
    def __init__(self, q):
        self.path = "/api/ais?" + q
        self.sent = None

    def _send(self, code, body, ctype="application/json"):
        self.sent = code


_slots = []
A.ais_traffic = lambda lat, lon, held=(), floor_km=0.0: {"ok": True, "vessels": [], "floor_km": floor_km}
try:
    _was = list(A._AIS_FLOOR_ASKED)
    A._AIS_FLOOR_ASKED[:] = [0.0, None]
    for _q in ("center=42,-70&floor_km=27.78", "center=42,-70", "center=42,-70&floor_km=0", "center=42,-70&floor_km=x",
               "center=42,-70&floor_km=nan", "center=42,-70&floor_km=-5", "floor_km=30"):
        _rq = _AisReq(_q)
        A.Handler._serve_ais(_rq)
        _slots.append([_rq.sent, A._AIS_FLOOR_ASKED[0], _q])
    _in_force = A._ais_floor_in_force()
finally:
    A.ais_traffic = _real_traffic
    A._AIS_FLOOR_ASKED[:] = _was
check("R8b. the real /api/ais handler writes the floor only when a poll asks one: a poll with none, 0, garbage, NaN or a "
      "negative leaves the ask standing (and in force for the record); a poll with no center still asks",
      lambda: [s[0] for s in _slots] == [200] * 7 and [s[1] for s in _slots] == [27.78] * 6 + [30.0]
      and _in_force == 30.0,
      lambda: json.dumps(_slots))

# R9. the real _env_extra: where the stations are, from what is in memory
class _Tab:
    def __init__(self, i):
        self.id, self.name, self.lat, self.lon, self.bin = i, "Piscataqua", 43.07, -70.70, 3


class _Src:
    def tables(self):
        return [_Tab("PIR0101")]


with A._water_stations_lock:
    _ws = A._water_stations
    A._water_stations = [{"id": "8423898", "name": "Fort Point", "lat": 43.071, "lng": -70.711}]
_had_src = hasattr(A.CURRENTS, "_sources")
_real_src = getattr(A.CURRENTS, "_sources", None)
A.CURRENTS._sources = _Src()
try:
    xr = A._env_extra({"water": {"ok": True, "station": "8423898"},
                       "current": {"ok": True, "stations": [["PIR0101", 0.4], ["NOPE", 1.0]]}})
except Exception as _e:         # noqa: BLE001 - what the recorder would have swallowed into every env record, said here
    xr = {"error": "%s: %s" % (type(_e).__name__, _e)}
finally:
    with A._water_stations_lock:
        A._water_stations = _ws
    if _had_src:
        A.CURRENTS._sources = _real_src
    else:
        del A.CURRENTS._sources
check("R9. the REAL env extra places the stations from what is in memory: the water station's name and position (its "
      "`lng`), the current table's position and bin - and the buoys' own rows (a list)",
      lambda: "error" not in xr and xr["stations"]["water"] == [{"id": "8423898", "name": "Fort Point", "lat": 43.071, "lon": -70.711}]
      and xr["stations"]["current"] == [{"id": "PIR0101", "name": "Piscataqua", "lat": 43.07, "lon": -70.70, "bin": 3}]
      and isinstance(xr["buoys"], list),
      lambda: json.dumps(xr)[:300])

# R10. the two ends of one timing rule: playback calls a quiet sensor stale only past the console's own heartbeat
import re as _re  # noqa: E402
with open(os.path.join(os.path.dirname(os.path.abspath(A.__file__)), "static", "playback.html"), encoding="utf-8") as f:
    _pb = f.read()
_m = _re.search(r"^const TARGETS_STALE_S = (\d+(?:\.\d+)?);", _pb, _re.M)
check("R10. playback's TARGETS_STALE_S outlasts the console's TARGETS_HEARTBEAT_S + TARGETS_LOG_S (a sensor holding "
      "nothing writes once a heartbeat, asked every TARGETS_LOG_S) - read from BOTH files",
      lambda: _m and float(_m.group(1)) > A.TARGETS_HEARTBEAT_S + A.TARGETS_LOG_S,
      lambda: "stale %s vs heartbeat %s + log %s" % (_m and _m.group(1), A.TARGETS_HEARTBEAT_S, A.TARGETS_LOG_S))

# ══ THE MINUTE'S LOAD (host_load, H1-H9) ═══════════════════════════════════════════════════════════════════════════════
# HostLoad with its clocks injected: perf_counter (`clock`), the process's CPU (`cpu`), the PC's (`pc`, busy and total
# seconds since boot), threads and windows streaming. A minute fed by hand: ticks 0.25 s apart but three LATE (a gap past
# 1.5 periods: 0.40, 0.80, 1.30 s), the 1.30 s one clamped by the loop, and one of 0.30 s - 1.2 periods - that is not
# late; three ticks' work, the worst not the last; two frames not given.
class _Clk:
    def __init__(self, v):
        self.v = v

    def __call__(self):
        return self.v


H_KEYS = ["span_s", "ticks", "late", "gap_ms_mean", "gap_ms_worst", "work_ms_mean", "work_ms_worst", "clamped", "cpu_s",
          "cpu_pct", "pc_cpu_pct", "sse_dropped", "threads", "sse"]
hclk, hcpu, hpc = _Clk(100.0), _Clk(5.0), _Clk((10.0, 100.0))
HL = A.HostLoad(None, period_s=0.25, clock=hclk, cpu=hcpu, pc=hpc, threads=lambda: 7, sse=lambda: 2)
_gaps = [0.25, 0.25, 0.40, 0.25, 0.80, 0.25, 1.30, 0.25, 0.30]
_t = 100.25
HL.tick(_t, False)
for _g in _gaps:
    _t += _g
    HL.tick(_t, _g > 1.0)
for _w in (0.002, 0.010, 0.004):
    HL.work(_w)
HL.dropped()
HL.dropped()
hcpu.v, hpc.v = 8.0, (40.0, 200.0)
h1 = HL.take(160.0)
check("H1. a minute fed by hand: 10 ticks, 3 LATE (a gap past 1.5 periods - 0.40, 0.80 and 1.30 s against 0.25; 0.30 s "
      "is not), the worst gap 1300 ms and the mean 450.0, 1 clamped, the work's mean 5.3 ms and worst 10.0, 2 frames not given, the "
      "console's CPU 3.0 s - 5% of one core over 60 s - the PC's 30%, 7 threads, 2 windows; the fields exactly these",
      lambda: h1 == {"span_s": 60.0, "ticks": 10, "late": 3, "gap_ms_mean": 450.0, "gap_ms_worst": 1300.0, "work_ms_mean": 5.3,
                     "work_ms_worst": 10.0, "clamped": 1, "cpu_s": 3.0, "cpu_pct": 5.0, "pc_cpu_pct": 30.0,
                     "sse_dropped": 2, "threads": 7, "sse": 2} and list(h1) == H_KEYS,
      lambda: json.dumps(h1))
hcpu.v, hpc.v = 8.6, (50.0, 300.0)
h2 = HL.take(220.0)
HL.tick(_t + 0.25, False)                    # the first tick after a take: its gap is from the last tick before it
h2b = HL.take(221.0)
check("H2. the next take starts from ZERO - no ticks, no late, no work, nothing dropped, the means and worsts null "
      "(never 0) - its CPU from where the last left it (0.6 s, 1%; the PC 10%); a tick after a take counts its gap",
      lambda: h2["ticks"] == 0 and h2["late"] == 0 and h2["clamped"] == 0 and h2["sse_dropped"] == 0
      and h2["gap_ms_mean"] is None and h2["gap_ms_worst"] is None and h2["work_ms_mean"] is None
      and h2["work_ms_worst"] is None and h2["span_s"] == 60.0 and h2["cpu_s"] == 0.6 and h2["cpu_pct"] == 1.0
      and h2["pc_cpu_pct"] == 10.0 and h2b["ticks"] == 1 and h2b["gap_ms_worst"] == 250.0,
      lambda: json.dumps([h2, h2b["ticks"], h2b["gap_ms_worst"]]))


class _Raiser:
    def __getattr__(self, name):
        raise RuntimeError("a load counter fell over")


_bad = []
for _f, _a in ((HL.tick, ("x", False)), (HL.tick, (float("nan"), True)), (HL.tick, (None,)), (HL.work, (-1,)),
               (HL.work, ("y",)), (HL.work, (float("inf"),)), (HL.dropped, ("z",))):
    try:
        _f(*_a)
    except Exception as e:                   # noqa: BLE001
        _bad.append("%s%r: %s" % (_f.__name__, _a, e))
h3 = HL.take(222.0)
_load0 = A.LOAD
_raised3 = []
for _L in (None, _Raiser()):
    A.LOAD = _L
    try:
        _t3 = A.load_tick(True)
        A.load_work(_t3)
        A.load_dropped()
    except Exception as e:                   # noqa: BLE001
        _raised3.append(repr(e))
A.LOAD = _load0
check("H3. a count handed garbage raises nothing and counts nothing (a word, NaN, None, a negative or infinite work, a "
      "word for a count); and the loop's three counting calls raise nothing with no LOAD or with one that raises - they "
      "run on the telemetry loop and on a Stop's own thread",
      lambda: not _bad and not _raised3 and h3["ticks"] == 0 and h3["clamped"] == 0 and h3["work_ms_worst"] is None
      and h3["sse_dropped"] == 0 and isinstance(_t3, float),
      lambda: "raised: %s %s; after: %s" % (_bad, _raised3, json.dumps(h3)))

LH = new_log()
HW = A.HostLoad(LH, period_s=0.25, clock=_Clk(10.0), cpu=_Clk(1.0), pc=_Clk(None), threads=lambda: 3, sse=lambda: 0)
HW.clock.v = 70.0
HW.tick(69.0, False)
w4 = HW.write()
LH.quiet_on("home and idle")
HW.tick(69.5, False)
HW.clock.v = 130.0
HW.write()
w4b = HW.take(131.0)
q4 = kinds(LH, "host_load")
check("H4. write() puts ONE host_load through LOG.routine - the record take() made - and while QUIET nothing is written "
      "(the counts start again all the same: the record after a quiet covers its own minute); no PC figure is null",
      lambda: len(q4) == 1 and q4[0]["ticks"] == 1 and q4[0]["span_s"] == 60.0 and q4[0]["pc_cpu_pct"] is None
      and w4["ticks"] == 1 and w4b["ticks"] == 0 and w4b["span_s"] == 1.0,
      lambda: "written %s; after the quiet write %s" % (json.dumps(q4), json.dumps(w4b)))
check("H5. a recorder gap drops the load records first, as the other samples: host_load and client:perf are among "
      "GAP_SAMPLE_KINDS (tests/log_survives.py 5g drives it)",
      lambda: {"host_load", "client:perf"} <= set(A.SessionLogger.GAP_SAMPLE_KINDS),
      lambda: A.SessionLogger.GAP_SAMPLE_KINDS)

LT6 = new_log()
_hs0 = A.HOST_LOAD_S
A.HOST_LOAD_S = 0.05
HT = A.HostLoad(LT6, pc=_Clk(None)).start()
_ok6 = until(lambda: len(kinds(LT6, "host_load")) >= 2, 5.0)
_names6 = [t.name for t in threading.enumerate()]
HT.stop()
time.sleep(0.3)
_n6 = len(kinds(LT6, "host_load"))
time.sleep(0.3)
_n6b = len(kinds(LT6, "host_load"))
A.HOST_LOAD_S = _hs0
check("H6. its own thread, 'host-load', writes one every HOST_LOAD_S (60 s; 0.05 here) and stops when told",
      lambda: _ok6 and "host-load" in _names6 and _n6 == _n6b and A.HOST_LOAD_S == 60.0,
      lambda: "written %s; threads %s; after stop %d then %d" % (_ok6, [n for n in _names6 if "load" in n], _n6, _n6b))

_off7 = A.SessionLogger(enabled=False, log_dir=STATE.path("logs_off7"), quiet_after_s=600)
_l7a = A.host_load_start(_off7)
_g7a = A.LOAD
LT7 = new_log()
_l7b = A.host_load_start(LT7)
_g7b = A.LOAD
_names7 = [t.name for t in threading.enumerate()]
if _l7b is not None:
    _l7b.stop()
A.LOAD = _load0
check("H7. main() starts it only while recording (host_load_start): with the recording off LOAD is None and nothing "
      "counts; with it on, LOAD is the HostLoad the loop counts into, its thread running",
      lambda: _l7a is None and _g7a is None and isinstance(_l7b, A.HostLoad) and _g7b is _l7b and "host-load" in _names7,
      lambda: "off: %r; on: %r" % (_g7a, _g7b))

_pc = A.host_pc_reader()
_p0 = _pc() if _pc else None
time.sleep(0.3)
_p1 = _pc() if _pc else None
if os.name == "nt":
    _pct8 = 100.0 * (_p1[0] - _p0[0]) / (_p1[1] - _p0[1]) if _p1 and _p0 and _p1[1] > _p0[1] else None
    _real8 = (isinstance(_p0, tuple) and 0 <= _p0[0] <= _p0[1] and _p1[1] > _p0[1] and _pct8 is not None
              and 0.0 <= _pct8 <= 100.0)
else:
    _pct8 = _p1
    _real8 = _pc is None or isinstance(_p1, float)
_avg8 = A.HostLoad(None, clock=_Clk(0.0), pc=lambda: 42.25).take(60.0)["pc_cpu_pct"]
_err8 = A.HostLoad(None, clock=_Clk(0.0), pc=lambda: 1 / 0, cpu=lambda: 1 / 0).take(60.0)
check("H8. the PC's own CPU is READ: on Windows GetSystemTimes' busy and total seconds since boot, two reads 0.3 s apart "
      "a share between 0 and 100% (elsewhere the load average per core); a reader that answers a share is taken as it "
      "is, one that raises is null, never a fault",
      lambda: _real8 and _avg8 == 42.2 and _err8["pc_cpu_pct"] is None and _err8["cpu_s"] is None and _err8["cpu_pct"] is None,
      lambda: "PC %s -> %s (%s); share %s; raising %s" % (_p0, _p1, _pct8, _avg8, json.dumps(_err8)))

_n9 = len(A.ENGINE._subscribers)
_q9 = [A.ENGINE.subscribe(), A.ENGINE.subscribe(), A.ENGINE.subscribe()]
H9 = A.HostLoad(None, pc=lambda: None)
time.sleep(0.5)
h9 = H9.take()
for _q in _q9:
    A.ENGINE.unsubscribe(_q)
h9b = H9.take()
check("H9. by default the console's CPU is its OWN (process_time): half a second asleep is next to none, where the wall "
      "clock would say half a second; the windows streaming are the 4 Hz stream's subscribers; the threads are counted",
      lambda: h9["span_s"] >= 0.4 and h9["cpu_s"] is not None and h9["cpu_s"] < 0.25 and h9["sse"] == _n9 + 3
      and h9b["sse"] == _n9 and isinstance(h9["threads"], int) and h9["threads"] >= 1,
      lambda: "%s; after the three left: %s" % (json.dumps(h9), h9b["sse"]))

_strict_bad = []
for _lg in _LOGS:
    try:
        read(_lg, strict=True)
    except ValueError as e:
        _strict_bad.append("%s: %s" % (os.path.basename(os.path.dirname(_lg.path)), e))
check("33. every recording this suite wrote parses STRICTLY - no NaN, no Infinity in any line of any of them",
      lambda: not _strict_bad and len(_LOGS) >= 14, lambda: "%d files; %s" % (len(_LOGS), _strict_bad[:3]))

_close_logs()
print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails else ("\nall checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
