"""tests/ais_restart.py - an AIS service that dies is started again (review #27, 2026-09-15).

The console auto-starts ais_service.py once, at launch, and nothing looked at it after: a crash left the AIS layer empty
for the rest of the session, reading exactly like a quiet sea. A watchdog now looks every AIS_WATCH_S, waits
AIS_RESTART_MIN_S before the first restart, doubles the wait on each consecutive one up to AIS_RESTART_MAX_S, starts
short again once a service has stayed up AIS_STABLE_S, and restarts only a service THIS console started and has not
stopped.

DRIVEN: the console's own _ais_watch_once (with an explicit clock), _ais_wanted_now, _stop_ais_service,
_start_ais_service and the watchdog loop, in-process with the state in a temp folder - over fake processes (the
watchdog only ever asks proc.poll()) and a start function that counts, so no service is ever launched.

    python tests/ais_restart.py      # exit 0 = pass, 1 = fail   (stdlib only)

PROVEN BY MUTATION - 11 mutations RUN in a scratch clone (sidecar original, atomic writes, no bytecode, byte-compared afterwards),
11/11 caught:
    a dead service never started again -> 1, 2, 3, 6, 8   restarted at once, no wait -> 1, 2, 6
    the wait never doubles -> 2, 6                        the wait has no ceiling -> 2
    a service that stayed up keeps its long wait -> 3     a stopped service is restarted -> 4
    someone else's service taken on -> 5                  a failed restart gives up for good -> 6
    the exit not logged -> 7                              no watchdog thread -> 8, 9
    the watchdog dies of a fault -> 9
⚠ THE FIRST RUN HUNG ON ITS FIRST MUTANT: check 2 waited `while r != "restarted"` with no bound, so a watchdog that never
restarts spun the suite until the runner gave up - a hang, which names nothing, not a catch. Every wait here is bounded.
And check 8 first failed on the unmutated code for a reason of the suite's own: the module took its first wait from the
constant at import, before the suite shortened the constant.

AND ONE THAT HANGS (2026-12-01, Andy: "fix the AIS hung service gap"): 11-16. A service that stopped working without
exiting ran on unwatched. The watchdog now asks its /health every AIS_PROBE_S (_ais_probe, stubbed here for 1-14) and
stops it as hung after AIS_HUNG_PROBES unwell answers in a row. 11-14 drive the look on the explicit clock over a stub
probe; 15 the REAL probe against ais_service.make_handler, a wedged listener, an empty port and a wrapped refusal; 16
the console's own start and stop over a REAL child process that listens and never answers.
PROVEN BY MUTATION - 17 more mutations RUN on a scratch copy of the tree (-B), 17/17 caught:
    the service never asked -> 11-13, 16          hung at the first unwell answer -> 11, 12, 16
    a good answer keeps the count -> 12           the hung service not stopped -> 11, 16
    the hang reported as an exit -> 11, 16        the hang named by its last look only -> 11b
    the hang not logged -> 11                     a replaced/stopped service's answer counted -> 13
    asked on every look -> 11, 12, 14             up but unwell earns the short wait -> 14
    a new service inherits the count -> 13        the probe ignores an ended feed / an answer not ok -> 15
    the probe names the URLError, not its cause -> 15   the probe dials AIS_BASE's spelling -> 15
    the service never marks an ended feed / marks a never-started one -> 15
LIVE (2026-12-01): a lab console's real service, suspended (NtSuspendProcess): found hung 57 s later - "no answer to
/health (TimeoutError)", the last look REFUSED (its 5-deep queue full) - stopped, and a new one serving in seconds.

AND ITS LOG SAYS WHEN, AND WHY (2026-12-13): 17-17d. logs/ais_service.log held 311 starts and no time on any line. The
console writes one timed line before the child starts - its pid, the port, the box and the reason its caller handed
down (the first start, the operating area moved, a restart after an exit or after a hang) - hands the service its
log's path (--log-file), and closes its own copy of the handle; DEVNULL, the fallback, is written to by nobody.
tests/console_log.py 12-13 drive the service's own lines. Proven by mutation: the handoff entry of the change.

AND ITS HEARTBEAT (the corrective plan of 2026-12-21, item 3): 10b. The service is handed a box of busy water near the
operating area (--heartbeat, --heartbeat-name), chosen again wherever the area moves: --ais-heartbeat auto takes the
nearest of AIS_HEARTBEATS, a key that entry, W,S,E,N a box of the operator's own, off none. The service half is
tests/ais_stall.py 8-9; the line in its log names it (17). PROVEN BY MUTATION on a sidecar copy, 5 of 6 caught: the
service not handed it -> 10b; the first entry, not the nearest -> 10b; chosen round the spawn, never the moved area ->
10b; a key not looked up -> 10b; the log line without it -> 17, 17c. The sixth, off read as auto, cannot change a result:
off is not a box either, so it names nothing and none is handed.
"""

import importlib.util as _ilu
import io
import os
import sys
import threading
import time
from contextlib import redirect_stdout


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.environ.get("ASV_APP") or os.path.join(HERE, ".."))     # ASV_APP: a copy, for a mutation run
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(HERE, "lib"))
from console_state import ConsoleState  # noqa: E402

_spec = _ilu.spec_from_file_location("asv_console_ais_restart", os.path.join(APP, "asv_console.py"))
_C = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_C)
STATE = ConsoleState(prefix="asv_ais_restart_")
_C.use_state_dir(STATE.dir)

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


print("An AIS service that dies is started again:")


class FakeProc:
    def __init__(self, code=None):
        self.code = code

    def poll(self):
        return self.code

    def terminate(self):
        self.code = -15

    def wait(self, timeout=None):
        return self.code

    def kill(self):
        self.code = -9


class _Log:
    def __init__(self):
        self.events = []

    def event(self, kind, **kw):
        self.events.append((kind, kw))

    def __getattr__(self, name):
        return lambda *a, **k: None


LOG = _Log()
_C.LOG = LOG
_C._ais_watchdog = "held by the suite"          # no real thread for 1-7: every look is made here, on an explicit clock
REAL_PROBE = _C._ais_probe                      # 15 asks real services with it
_C._ais_probe = lambda: None                    # 1-10: a running service answers well (11-14 answer otherwise)
starts = []
whys = []                                       # the reason each start was handed (17c)


def fake_start(dies_at_start=False, fails=False):
    def start(why=None):
        starts.append(time.monotonic())
        whys.append(why)
        if fails:
            return                                # a start that produced no service
        with _C._ais_lock:
            _C._ais_proc = FakeProc(3 if dies_at_start else None)
            _C._ais_wanted_now(_C._ais_proc)
    return start


def reset(proc=None):
    starts.clear()
    with _C._ais_lock:
        _C._ais_proc = proc
        _C._ais_wanted = proc is not None
        _C._ais_started_at = 0.0
        _C._ais_down_since = None
        _C._ais_restart_wait = _C.AIS_RESTART_MIN_S
        _C._ais_restarts = 0
        _C._ais_probe_at = 0.0
        _C._ais_unwell = 0


def look(now):
    buf = io.StringIO()
    with redirect_stdout(buf):
        r = _C._ais_watch_once(now=now)
    return r, buf.getvalue()


MIN, MAX, STABLE = _C.AIS_RESTART_MIN_S, _C.AIS_RESTART_MAX_S, _C.AIS_STABLE_S

# 1. an exit is seen, and the service started again once the wait has passed - not before
proc = FakeProc()
reset(proc)
_C._start_ais_service = fake_start()
running, _ = look(10.0)
proc.code = 1                                     # it dies
seen, said = look(12.0)
early, _ = look(12.0 + MIN - 0.01)
due, _ = look(12.0 + MIN)
why1 = whys[-1] if whys else None
check("1. a service this console started that exits is seen on the next look, and started again once the wait has "
      "passed - not before, and once",
      lambda: running is None and seen == "down" and early == "down" and due == "restarted" and len(starts) == 1
      and "exited (code 1)" in said and _C._ais_proc is not proc and _C._ais_proc.poll() is None,
      lambda: "running %s; died -> %s, then %s, then %s; starts %d; said: %s" % (running, seen, early, due, len(starts),
                                                                               said.strip()[:80]))

# 2. a service that dies at start: the wait doubles, and is capped
reset(FakeProc(2))
_C._start_ais_service = fake_start(dies_at_start=True)
t, restart_at = 0.0, []
for _ in range(12):
    r, _ = look(t)
    give_up = t + 2 * MAX                         # BOUNDED: a watchdog that never restarts must fail this, not hang it
    while r != "restarted" and t < give_up:
        t += 1.0
        r, _ = look(t)
    if r != "restarted":
        break
    restart_at.append(t)
gaps = [b - a for a, b in zip(restart_at, restart_at[1:])] or [0]
check("2. a service that dies as soon as it starts is not restarted in a spin: each wait doubles, up to "
      "AIS_RESTART_MAX_S",
      lambda: gaps[0] >= 2 * MIN and all(b >= a for a, b in zip(gaps, gaps[1:])) and max(gaps) <= MAX + 2
      and gaps[-1] >= MAX and len(restart_at) == 12,
      lambda: "restart gaps %s s" % [round(g) for g in gaps])

# 3. a service that stayed up starts short again
reset(FakeProc())
with _C._ais_lock:
    _C._ais_restart_wait = MAX                    # as if it had been failing for a while
    _C._ais_started_at = 100.0
_C._start_ais_service = fake_start()
look(100.0 + STABLE + 1.0)                        # up for AIS_STABLE_S
_C._ais_proc.code = 5
look(200.0 + STABLE)
due3, _ = look(200.0 + STABLE + MIN)
check("3. a service that has stayed up AIS_STABLE_S goes back to the shortest wait, so its next failure is answered "
      "in AIS_RESTART_MIN_S, not the long wait it had earned",
      lambda: due3 == "restarted", lambda: "after a stable run, restarted %s s after the exit: %s" % (MIN, due3))

# 4. a service this console stopped is not one that died
reset(FakeProc())
_C._start_ais_service = fake_start()
buf = io.StringIO()
with redirect_stdout(buf):
    _C._stop_ais_service()
stopped = [look(t)[0] for t in (1.0, 1.0 + MIN, 1.0 + 10 * MAX)]
check("4. a service this console STOPPED - at exit, or the stop half of a rescope - is never restarted",
      lambda: stopped == [None, None, None] and not starts and _C._ais_wanted is False,
      lambda: "looks %s; starts %d" % (stopped, len(starts)))

# 5. not ours - on a second copy of the module whose _start_ais_service is the real one
reset(None)
_spec2 = _ilu.spec_from_file_location("asv_console_ais_restart_real", os.path.join(APP, "asv_console.py"))
_R = _ilu.module_from_spec(_spec2)
_spec2.loader.exec_module(_R)
_R.use_state_dir(STATE.dir)
_R._ais_watchdog = "held by the suite"
_R._ais_probe = lambda: None                    # its watchdog thread (8) must never ask a real port
_R._ais_local_port = lambda: ("127.0.0.1", 9)
_R._port_alive = lambda h, p: True
buf = io.StringIO()
with _R._ais_lock:
    _R._ais_wanted = True
with redirect_stdout(buf):
    _R._start_ais_service()
check("5. when the port already has a service the console did not start, it uses it and does not take it on - it will "
      "never restart what is not its own",
      lambda: _R._ais_wanted is False and _R._ais_proc is None and "already on" in buf.getvalue(),
      lambda: "wanted %s; said: %s" % (_R._ais_wanted, buf.getvalue().strip()[:70]))

# 6. a restart that fails is tried again
reset(FakeProc(1))
_C._start_ais_service = fake_start(fails=True)
r6 = [look(0.0)[0], look(MIN)[0]]
dead_kept = _C._ais_proc is not None and _C._ais_proc.poll() == 1
_C._start_ais_service = fake_start()
t6 = MIN
r = None
while r != "restarted" and t6 < MIN + 4 * MAX:
    t6 += 1.0
    r = look(t6)[0]
check("6. a restart that produced no service leaves the dead one in place, so it is tried again after the doubled wait "
      "rather than never",
      lambda: r6 == ["down", "down"] and dead_kept and r == "restarted" and t6 - MIN >= 2 * MIN,
      lambda: "first try %s (dead kept %s); restarted %.0f s after the failed try" % (r6, dead_kept, t6 - MIN))

# 7. it says so
reset(FakeProc())
LOG.events.clear()
_C._start_ais_service = fake_start()
_C._ais_proc.code = 7
_, said7 = look(1.0)
check("7. an exit is printed with its code and the wait, and written to the session log",
      lambda: "exited (code 7)" in said7 and any(k == "ais_service_exit" and kw.get("code") == 7 for k, kw in LOG.events),
      lambda: "said: %s; events %s" % (said7.strip()[:70], LOG.events[:1]))

# 8. the real start marks what it spawned as wanted, and one real watchdog thread does the looking
_R._port_alive = lambda h, p: False
_R.LOG = _Log()
spawned = []


class _Popen:
    def __init__(self, cmd, **kw):
        self.cmd, self.code = cmd, None
        spawned.append(self)

    def poll(self):
        return self.code

    def terminate(self):
        self.code = -15

    def wait(self, timeout=None):
        return self.code


_R.subprocess = type("S", (), {"Popen": _Popen, "DEVNULL": -3, "STDOUT": -2})
_R.atexit = type("A", (), {"register": staticmethod(lambda *a, **k: None)})
_R._ais_watchdog = None
_R.AIS_WATCH_S, _R.AIS_RESTART_MIN_S = 0.05, 0.1
_R._ais_restart_wait = 0.1                        # the module took its first wait from the constant at import
buf = io.StringIO()
with redirect_stdout(buf):
    _R._start_ais_service()
    first = spawned[-1] if spawned else None
    threads_after_first = [t for t in threading.enumerate() if t.name == "ais-watchdog"]
    if first:
        first.code = 1                            # the service dies; the real thread must notice and start another
    deadline = time.time() + 5
    while len(spawned) < 2 and time.time() < deadline:
        time.sleep(0.05)
    threads_now = [t for t in threading.enumerate() if t.name == "ais-watchdog"]
check("8. the console's own start marks the service it spawned as wanted and starts ONE daemon watchdog, which notices "
      "a death on its own and starts another",
      lambda: first is not None and len(threads_after_first) == 1 and threads_after_first[0].daemon
      and len(spawned) >= 2 and len(threads_now) == 1 and _R._ais_wanted is True,
      lambda: "spawned %d; watchdog threads %d then %d" % (len(spawned), len(threads_after_first), len(threads_now)))

# 9. the watchdog outlives a fault in one of its looks
looks = []
real_once = _R._ais_watch_once


def faulty_once(now=None):
    looks.append(time.monotonic())
    if len(looks) == 1:
        raise RuntimeError("a look that went wrong")
    return None


_R._ais_watch_once = faulty_once
err_buf = io.StringIO()
from contextlib import redirect_stderr  # noqa: E402
with redirect_stderr(err_buf):
    deadline = time.time() + 3
    while len(looks) < 3 and time.time() < deadline:
        time.sleep(0.05)
_R._ais_watch_once = real_once
check("9. the watchdog outlives a look that raises - it says so and keeps looking - because a watchdog killed by what it "
      "watches is the original fault again",
      lambda: len(looks) >= 3 and "a look that went wrong" in err_buf.getvalue(),
      lambda: "%d looks after the fault; said: %s" % (len(looks), err_buf.getvalue().strip()[:70]))

# 10. THE AIS AREA FOLLOWS A SPAWN (Andy, 2026-10-13: "on spawn, the app should read charts associated with new position
#     and reference from there"). The service subscribed round the port's spawn; a click-spawn outside that box left it
#     streaming the water she had left. On a third copy of the module, whose real start launches a fake process.
_spec3 = _ilu.spec_from_file_location("asv_console_ais_follow", os.path.join(APP, "asv_console.py"))
_F = _ilu.module_from_spec(_spec3)
_spec3.loader.exec_module(_F)
_F.use_state_dir(STATE.dir)
_F.LOG = _Log()
_F._ais_watchdog = "held by the suite"
_F._ais_probe = lambda: None
_F._ais_local_port = lambda: ("127.0.0.1", 9)
_F._port_alive = lambda h, p: False
fspawned = []


class _FPopen:
    def __init__(self, cmd, **kw):
        self.cmd, self.code = cmd, None
        fspawned.append(self)

    def poll(self):
        return self.code

    def terminate(self):
        self.code = -15

    def wait(self, timeout=None):
        return self.code

    def kill(self):
        self.code = -9


_F.subprocess = type("S", (), {"Popen": _FPopen, "DEVNULL": -3, "STDOUT": -2})
_F.atexit = type("A", (), {"register": staticmethod(lambda *a, **k: None)})
_F.SPAWN_LAT, _F.SPAWN_LON = 43.073, -70.71                   # New Castle


def _sub(p):
    """(center, box) of the box a fake service was started with."""
    w, s, e, n = (float(x) for x in [a for a in p.cmd if a.startswith("--bbox=")][0][7:].split(","))
    return ((s + n) / 2, (w + e) / 2), (w, s, e, n)


with redirect_stdout(io.StringIO()):
    _F._start_ais_service()
    n0 = len(fspawned)
    near = _F._ais_follow(43.04, -70.66)                       # 6 km off: inside the subscribed box
    n_near = len(fspawned)
    far = _F._ais_follow(38.78, -75.14)                        # Lewes: another sea
    c_far, area_far = _sub(fspawned[-1])[0], _F.AIS_AREA
    erie = _F._ais_follow(42.10, -80.10)                       # Lake Erie: the whole lake
    box_erie = _sub(fspawned[-1])[1]
    back = _F._ais_follow(_F.SPAWN_LAT, _F.SPAWN_LON, at_spawn=True)   # a Reset: back at the configured spawn
    c_back, area_back = _sub(fspawned[-1])[0], _F.AIS_AREA
a_, b_, c_, d_ = _F.GREAT_LAKES_BOXES["erie"]
want_erie = (c_, a_, d_, b_)
import inspect                                                  # noqa: E402
import re                                                       # noqa: E402
_post = inspect.getsource(_F.Handler._dispatch_post)
wired = (bool(re.search(r'ENGINE\.reset\(spawn=\{"lat": slat, "lon": slon\}\)\s+_ais_follow\(slat, slon\)', _post))
         and bool(re.search(r"ENGINE\.reset\(\)\s+_ais_follow\(SPAWN_LAT, SPAWN_LON, at_spawn=True\)", _post)))
check("10. THE AIS AREA FOLLOWS A SPAWN: one inside the subscribed box restarts nothing; one outside it (Lewes) "
      "re-points the subscription round HER, the old service stopped; on a Great Lake round the whole lake; a Reset "
      "back round the configured spawn; and the spawn and reset commands both ask (_ais_follow)",
      lambda: (n0 == 1 and near is False and n_near == 1 and far is True and abs(c_far[0] - 38.78) < 1e-3
               and abs(c_far[1] + 75.14) < 1e-3 and area_far == (38.78, -75.14) and fspawned[0].code == -15
               and erie is True and all(abs(x - y) < 1e-3 for x, y in zip(box_erie, want_erie))
               and back is True and abs(c_back[0] - 43.073) < 1e-3 and abs(c_back[1] + 70.71) < 1e-3
               and area_back is None and wired),
      lambda: "started %d; 6 km off: %s (%d started); Lewes: %s, centered %s, area %s, the first stopped %s; Erie: %s %s "
              "(want %s); Reset: %s, centered %s, area %s; wired %s"
              % (n0, near, n_near, far, tuple(round(x, 3) for x in c_far), area_far, fspawned[0].code == -15, erie,
                 tuple(round(x, 2) for x in box_erie), tuple(round(x, 2) for x in want_erie), back,
                 tuple(round(x, 3) for x in c_back), area_back, wired))



# 10b. THE HEARTBEAT (the corrective plan of 2026-12-21, item 3): handed to the service with its box, round each new area.
def _hb(p):
    """(name, box) the fake service was handed, or None."""
    box = [a for a in p.cmd if a.startswith("--heartbeat=")]
    if not box:
        return None
    return p.cmd[p.cmd.index("--heartbeat-name") + 1], tuple(float(x) for x in box[0][len("--heartbeat="):].split(","))


fspawned.clear()
_F.AIS_AREA = None
with redirect_stdout(io.StringIO()) as _out10b:
    _F._start_ais_service()                                      # New Castle (the suite's spawn)
    hb_nc = _hb(fspawned[-1])
    _F._ais_follow(38.78, -75.14)                                # Lewes
    hb_lewes = _hb(fspawned[-1])
    _F._ais_follow(42.05, -70.18)                                # Provincetown: Wilkinson Basin's southern part
    hb_ptown = _hb(fspawned[-1])
    _F._ais_follow(_F.SPAWN_LAT, _F.SPAWN_LON, at_spawn=True)
    hb_by = {}
    for arg in ("off", "new_york", "-74.2,40.45,-73.85,40.75", "nonsense", "1,2,3"):
        _F.AIS_HEARTBEAT_ARG = arg
        _F._rescope_ais_service(None)
        hb_by[arg] = _hb(fspawned[-1])
    _F.AIS_HEARTBEAT_ARG = "auto"
said10b = _out10b.getvalue()
check("10b. THE HEARTBEAT GOES TO THE SERVICE: auto hands it the nearest busy water round each area - Boston Harbor at New "
      "Castle and at Provincetown, the Delaware River at Philadelphia at Lewes - with its name; off hands none; a key "
      "that entry; a W,S,E,N box that box; a setting that names nothing, none; the console's line names it",
      lambda: hb_nc == ("Boston Harbor", _F.AIS_HEARTBEATS["boston"][1]) and hb_ptown == hb_nc
              and hb_lewes == ("the Delaware River at Philadelphia", _F.AIS_HEARTBEATS["philadelphia"][1])
              and hb_by["off"] is None and hb_by["new_york"] == ("New York Harbor", _F.AIS_HEARTBEATS["new_york"][1])
              and hb_by["-74.2,40.45,-73.85,40.75"] == ("the --ais-heartbeat box", (-74.2, 40.45, -73.85, 40.75))
              and hb_by["nonsense"] is None and hb_by["1,2,3"] is None
              and "heartbeat Boston Harbor (-71.1000,42.2500,-70.8000,42.4200, " in said10b
              and "heartbeat off)" in said10b,
      lambda: "New Castle %s; Lewes %s; Provincetown %s; by setting %s" % (hb_nc, hb_lewes, hb_ptown, hb_by))

# ---- 11-16. A SERVICE THAT RUNS BUT DOES NOT WORK (2026-12-01, Andy: "fix the AIS hung service gap") --------------- #
# The watchdog asked only proc.poll(): a service whose HTTP wedged, or a feed's thread ended inside it, ran on unasked.
BAD = "no answer to /health (TimeoutError)"
PROBE, HUNG = _C.AIS_PROBE_S, _C.AIS_HUNG_PROBES
asked = []


def probing(*answers):
    """A stub _ais_probe answering `answers` in turn (None = well), the last one for ever after; each ask recorded."""
    seq = list(answers)

    def probe():
        asked.append(len(asked))
        return seq.pop(0) if len(seq) > 1 else seq[0]
    return probe


def run_looks(t0, t1, step=1.0):
    """A look every `step` s from t0 to t1, on the explicit clock: [(t, result, said)]."""
    out, t = [], t0
    while t <= t1:
        r, said = look(t)
        out.append((t, r, said))
        t += step
    return out


# 11. one that runs and never answers
proc11 = FakeProc()
reset(proc11)
LOG.events.clear()
asked.clear()
_C._start_ais_service = fake_start()
_C._ais_probe = probing(BAD)
seq11 = run_looks(0.0, PROBE * HUNG + MIN + 5)
res11 = [r for _, r, _ in seq11]
t_hung = next((t for t, r, _ in seq11 if r == "hung"), None)
why11 = whys[-1] if whys else None
t_rest = next((t for t, r, _ in seq11 if r == "restarted"), None)
said11 = "".join(s for _, _, s in seq11)
ev11 = [kw for k, kw in LOG.events if k == "ais_service_hung"]
check("11. A SERVICE THAT RUNS AND DOES NOT ANSWER IS STOPPED AND STARTED AGAIN: asked every AIS_PROBE_S (not every "
      "look), unwell AIS_HUNG_PROBES - 1 times, HUNG at the AIS_HUNG_PROBES-th - stopped, said with the reason, logged "
      "as ais_service_hung and never as an exit, which it was not - and started again after the exit path's wait",
      lambda: (len(asked) == HUNG and res11.count("unwell") == HUNG - 1 and res11.count("hung") == 1
               and t_hung == PROBE * HUNG and proc11.code == -15 and t_rest == t_hung + MIN and len(starts) == 1
               and ("running but not working - %s, %d looks in a row" % (BAD, HUNG)) in said11
               and ("starting it again in %.0f s" % MIN) in said11 and "exited (code" not in said11
               and not any(k == "ais_service_exit" for k, _ in LOG.events)
               and len(ev11) == 1 and ev11[0].get("why") == BAD and ev11[0].get("looks") == HUNG
               and ev11[0].get("restart_in_s") == MIN and _C._ais_proc is not proc11 and _C._ais_proc.poll() is None),
      lambda: "asked %d; unwell %d, hung at %s, restarted at %s; stopped %s; events %s; said: %s"
              % (len(asked), res11.count("unwell"), t_hung, t_rest, proc11.code, ev11, said11.strip()[:200]))

# 11b. said by where the streak BEGAN, the last look's beside it - measured live on a suspended service: its queue
#      filled with the looks it never took, and the sixth was REFUSED, which alone reads as nothing there
reset(FakeProc())
LOG.events.clear()
asked.clear()
REFUSED = "no answer to /health (ConnectionRefusedError)"
_C._start_ais_service = fake_start()
_C._ais_probe = probing(*([BAD] * (HUNG - 1) + [REFUSED]))
seq11b = run_looks(0.0, PROBE * HUNG)
said11b = "".join(s for _, _, s in seq11b)
ev11b = [kw for k, kw in LOG.events if k == "ais_service_hung"]
check("11b. A HANG IS SAID BY WHERE IT BEGAN, with the last look's reason beside it when that differs - a frozen "
      "service's full queue refuses the later looks, and 'refused' alone reads as nothing there",
      lambda: (("running but not working - %s; at the last look %s, %d looks in a row" % (BAD, REFUSED, HUNG)) in said11b
               and len(ev11b) == 1 and ev11b[0].get("why") == BAD and ev11b[0].get("last") == REFUSED
               and ev11[0].get("last") == BAD and ("not working - %s, %d looks" % (BAD, HUNG)) in said11),
      lambda: "events %s; said: %s" % (ev11b, said11b.strip()[:240]))

# 12. one good answer starts the count over
reset(FakeProc())
asked.clear()
_C._ais_probe = probing(*([BAD] * (HUNG - 1) + [None] + [BAD] * HUNG))
seq12 = run_looks(0.0, PROBE * (2 * HUNG + 1))
t12 = next((t for t, r, _ in seq12 if r == "hung"), None)
said12 = "".join(s for _, _, s in seq12)
check("12. ONE GOOD ANSWER STARTS THE COUNT OVER - a service busy for a moment is not stopped for it: AIS_HUNG_PROBES - 1 "
      "unwell, one well (said: it answers again), and hung only after AIS_HUNG_PROBES more in a row",
      lambda: t12 == PROBE * 2 * HUNG and ("answers again (after %d unwell look(s))" % (HUNG - 1)) in said12,
      lambda: "hung at %s (want %s); said: %s" % (t12, PROBE * 2 * HUNG, said12.strip()[:200]))

# 13. an answer for a service replaced, or stopped, while it was being asked
reset(FakeProc())
old13, new13 = _C._ais_proc, FakeProc()


def replaced_while_asked():
    with _C._ais_lock:                            # a rescope's restart, landing while the old one was being asked
        _C._ais_proc = new13
        _C._ais_wanted_now(new13)
    return BAD


_C._ais_probe = replaced_while_asked
with _C._ais_lock:
    _C._ais_unwell = HUNG - 1                     # the old one a bad answer from hung: the new one must not inherit it
r13, _ = look(PROBE)
count13 = _C._ais_unwell
reset(FakeProc())
stopped13 = _C._ais_proc


def stopped_while_asked():
    with redirect_stdout(io.StringIO()):
        _C._stop_ais_service()                    # the console's exit, or the stop half of a rescope
    return BAD


_C._ais_probe = stopped_while_asked
r13b, _ = look(PROBE)
check("13. AN ANSWER FOR A SERVICE REPLACED OR STOPPED WHILE IT WAS ASKED IS NOBODY'S: the look ends quietly - the new "
      "service not charged with it, nothing restarted",
      lambda: (r13 is None and count13 == 0 and new13.code is None and old13.code is None and _C._ais_proc is None
               and r13b is None and _C._ais_unwell == 0 and stopped13.code == -15 and not starts),
      lambda: "replaced: look %s, count %d, new stopped %s; stopped: look %s, count %d; starts %d"
              % (r13, count13, new13.code, r13b, _C._ais_unwell, len(starts)))

# 14. "stayed up" is up AND well
reset(FakeProc())
with _C._ais_lock:
    _C._ais_restart_wait = MAX
    _C._ais_unwell = 1
    _C._ais_probe_at = 1e9                        # not asked on these looks
look(STABLE + 1.0)
kept14 = _C._ais_restart_wait
with _C._ais_lock:
    _C._ais_unwell = 0
look(STABLE + 2.0)
check("14. A SERVICE UP AIS_STABLE_S BUT ANSWERING BADLY KEEPS ITS LONG WAIT - stayed up is up AND well - and goes back "
      "to the shortest once it answers well",
      lambda: kept14 == MAX and _C._ais_restart_wait == MIN,
      lambda: "while unwell %s; once well %s" % (kept14, _C._ais_restart_wait))

# 15. the REAL probe, against the service's own HTTP (ais_service.make_handler) and against what a hang looks like
import json                                                     # noqa: E402
import socket                                                   # noqa: E402
import urllib.error                                             # noqa: E402
import urllib.request                                           # noqa: E402
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer  # noqa: E402
_sa = _ilu.spec_from_file_location("ais_service_restart", os.path.join(APP, "ais_service.py"))
A = _ilu.module_from_spec(_sa)
_sa.loader.exec_module(A)


class Running(A.Source):
    name = "aisstream"

    def run(self):
        self._ok("connected")
        while True:
            time.sleep(0.05)


class Dies(A.Source):
    name = "nmea"

    def run(self):
        self._ok("tcp 127.0.0.1:10110")
        raise RuntimeError("a fault its loop did not catch")


class Built(A.Source):
    name = "digitraffic"                          # built and never started, as ais_stall 6 builds one


class NotOk(BaseHTTPRequestHandler):
    def do_GET(self):
        b = b'{"ok": false}'
        self.send_response(200)
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def log_message(self, *a):
        pass


def serve(handler):
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


reg15 = A.Registry()
running15, dies15, built15 = Running(reg15), Dies(reg15), Built(reg15)
running15.start()
_hook = threading.excepthook
threading.excepthook = lambda a: None             # the fault's traceback, which the service's log would take
dies15.start()
dies15.join(3)
threading.excepthook = _hook
servers15 = {"well": serve(A.make_handler(reg15, [running15])),
             "ended": serve(A.make_handler(reg15, [running15, dies15, built15])),
             "not ok": serve(NotOk)}
ports15 = {k: s.server_address[1] for k, s in servers15.items()}
wedged15 = socket.socket()                        # takes the connection (the kernel's backlog) and never answers
wedged15.bind(("127.0.0.1", 0))
wedged15.listen(8)
ports15["wedged"] = wedged15.getsockname()[1]
ports15["nothing"] = free_port()
row15 = json.loads(urllib.request.urlopen("http://127.0.0.1:%d/health" % ports15["ended"], timeout=5).read())["sources"]
base_was, timeout_was = _C.AIS_BASE, _C.AIS_PROBE_TIMEOUT_S
_C.AIS_PROBE_TIMEOUT_S = 0.5
said15, took15 = {}, {}
for k, p in ports15.items():
    _C.AIS_BASE = "http://127.0.0.1:%d" % p
    t0 = time.monotonic()
    said15[k] = REAL_PROBE()
    took15[k] = round(time.monotonic() - t0, 2)
# asked where the console STARTED it - 127.0.0.1 and the port - whatever AIS_BASE's spelling (0.0.0.0 cannot be dialed
# on Windows): AIS_BASE here names a dead port on a host that is not 127.0.0.1, the started service is the well one
_lp = _C._ais_local_port
_C._ais_local_port = lambda: ("127.0.0.1", ports15["well"])
_C.AIS_BASE = "http://0.0.0.0:%d" % ports15["nothing"]
said15["spelled"] = REAL_PROBE()
_C._ais_local_port = _lp
_urlopen = urllib.request.urlopen                 # a URLError names the cause it wraps, not itself


def _refused(*a, **k):
    raise urllib.error.URLError(ConnectionRefusedError(10061, "refused"))


urllib.request.urlopen = _refused
try:
    said15["wrapped"] = REAL_PROBE()
finally:
    urllib.request.urlopen = _urlopen
_C.AIS_BASE, _C.AIS_PROBE_TIMEOUT_S = base_was, timeout_was
for s in servers15.values():
    s.shutdown()
wedged15.close()
check("15. THE REAL PROBE: a service answering /health well is well; one whose feed thread ENDED says so in /health - "
      "an error that will not reconnect, the never-started one not - and is unwell, naming the feed; an answer not ok, "
      "a port that takes the connection and never answers (within AIS_PROBE_TIMEOUT_S), and nothing there are unwell",
      lambda: (said15["well"] is None and said15["ended"] == "its nmea feed has stopped (the thread ended)"
               and row15["nmea"].get("feed_ended") is True and row15["nmea"]["state"] == "error"
               and "will not reconnect" in row15["nmea"]["note"]
               and "feed_ended" not in row15["digitraffic"] and "feed_ended" not in row15["aisstream"]
               and said15["not ok"] == "/health answered, but not ok"
               and said15["wedged"].startswith("no answer to /health (") and "imeout" in said15["wedged"]
               and took15["wedged"] < 2.5
               # nothing there: refused - or, on Windows, which retries a refused local connect for ~2 s, this 0.5 s
               and said15["nothing"].startswith("no answer to /health (")
               and said15["wrapped"] == "no answer to /health (ConnectionRefusedError)"
               and said15["spelled"] is None),
      lambda: "said %s; took %s; nmea row %s; digitraffic row has feed_ended %s"
              % (said15, took15, {k: row15["nmea"].get(k) for k in ("state", "feed_ended")},
                 "feed_ended" in row15["digitraffic"]))

# 16. A REAL WEDGED PROCESS - the console's own start and stop, a real child that listens and never answers - on a fourth
#     copy of the module whose Popen launches it
_sh = _ilu.spec_from_file_location("asv_console_ais_hung", os.path.join(APP, "asv_console.py"))
_H = _ilu.module_from_spec(_sh)
_sh.loader.exec_module(_H)
_H.use_state_dir(STATE.dir)
_H.LOG = _Log()
_H._ais_watchdog = "held by the suite"
port16 = free_port()
_H.AIS_BASE = "http://127.0.0.1:%d" % port16
_H.AIS_PROBE_TIMEOUT_S = 0.3
WEDGED = ("import socket, sys, time\n"
          "s = socket.socket(); s.bind(('127.0.0.1', int(sys.argv[1]))); s.listen(8)\n"
          "time.sleep(120)\n")
import subprocess as _sp                                        # noqa: E402
real16 = []


class _Wedge:
    DEVNULL, STDOUT = _sp.DEVNULL, _sp.STDOUT

    @staticmethod
    def Popen(cmd, **kw):
        pr = _sp.Popen([sys.executable, "-I", "-c", WEDGED, str(port16)])
        real16.append(pr)
        return pr


def listening(port, want, within=8.0):
    end = time.time() + within
    while time.time() < end:
        if _H._port_alive("127.0.0.1", port) == want:
            return True
        time.sleep(0.1)
    return False


_H.subprocess = _Wedge
_H.atexit = type("A", (), {"register": staticmethod(lambda *a, **k: None)})
out16 = io.StringIO()
try:
    with redirect_stdout(out16):
        _H._start_ais_service()
    up16 = listening(port16, True)
    t16 = _H._ais_probe_at
    with redirect_stdout(out16):
        r16 = [_H._ais_watch_once(now=t16 + PROBE * k) for k in range(1, HUNG + 1)]
    first_gone = real16[0].poll() is not None if real16 else False
    freed16 = listening(port16, False)
    with redirect_stdout(out16):
        r16b = _H._ais_watch_once(now=t16 + PROBE * HUNG + _H.AIS_RESTART_MIN_S)
    second_up = len(real16) == 2 and real16[1].poll() is None and _H._ais_proc is real16[1] and _H._ais_wanted is True
finally:
    with redirect_stdout(io.StringIO()):
        _H._stop_ais_service()
    for pr in real16:
        if pr.poll() is None:
            pr.kill()
check("16. A REAL WEDGED PROCESS - listening, never answering, its port passing the TCP check - is found HUNG by the "
      "real probe after AIS_HUNG_PROBES looks, really stopped (its port free), and a new one started after the wait",
      lambda: (up16 and r16 == ["unwell"] * (HUNG - 1) + ["hung"] and first_gone and freed16 and r16b == "restarted"
               and second_up and "running but not working - no answer to /health (" in out16.getvalue()),
      lambda: "listening %s; looks %s; first gone %s, port freed %s; then %s, second up %s; said: %s"
              % (up16, r16, first_gone, freed16, r16b, second_up, out16.getvalue().strip()[-200:]))

# ---- 17. THE SERVICE'S LOG SAYS WHEN IT WAS STARTED, AND WHY (2026-12-13) -------------------------------------------- #
# logs/ais_service.log had 311 starts in it and no time on any line. The console now writes ONE timed line before the
# child starts - its pid, the port, the box and why - hands the service its log's PATH, and closes its own copy of the
# handle once the child has it. On a fifth copy of the module, whose Popen reads the log the moment it is called.
import re                                                       # noqa: E402
_sl = _ilu.spec_from_file_location("asv_console_ais_log", os.path.join(APP, "asv_console.py"))
_L = _ilu.module_from_spec(_sl)
_sl.loader.exec_module(_L)
LDIR = os.path.join(STATE.dir, "ais_log_17")
_L.use_state_dir(LDIR)
_L.LOG = _Log()
_L._ais_watchdog = "held by the suite"
_L._ais_probe = lambda: None
_L._ais_local_port = lambda: ("127.0.0.1", 9)
_L._port_alive = lambda h, p: False
_L.atexit = type("A", (), {"register": staticmethod(lambda *a, **k: None)})
LPATH = os.path.join(_L.LOG_DIR, "ais_service.log")
lspawned = []


class _LPopen:
    def __init__(self, cmd, **kw):
        self.cmd, self.kw, self.code = cmd, kw, None
        try:
            with open(LPATH, "r", encoding="utf-8") as f:
                self.log_then = f.read()            # the log as the child would find it
        except OSError:
            self.log_then = None
        lspawned.append(self)

    def poll(self):
        return self.code

    def terminate(self):
        self.code = -15

    def wait(self, timeout=None):
        return self.code

    def kill(self):
        self.code = -9


_L.subprocess = type("S", (), {"Popen": _LPopen, "DEVNULL": -3, "STDOUT": -2})
HEAD_RE = (r"^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d \[console\] starting the AIS service \(%s\): console pid %d, port 9, "
           r"box -?\d+\.\d{4},-?\d+\.\d{4},-?\d+\.\d{4},-?\d+\.\d{4}, "
           r"heartbeat [^(]+ \(-?\d+\.\d{4},-?\d+\.\d{4},-?\d+\.\d{4},-?\d+\.\d{4}, \d+ km off\)$")
with redirect_stdout(io.StringIO()):
    _L._start_ais_service("the first start")
p17 = lspawned[-1] if lspawned else None
then17 = (p17.log_then or "").splitlines() if p17 else []
handle17 = p17.kw.get("stdout") if p17 else None
logarg17 = (p17.cmd[p17.cmd.index("--log-file") + 1] if p17 and "--log-file" in p17.cmd else None)
check("17. BEFORE THE SERVICE STARTS, ITS LOG HOLDS ONE LINE: the time, this console's pid, the port, the box and WHY - "
      "and the service is handed the log's path",
      lambda: p17 is not None and len(then17) == 1
      and re.match(HEAD_RE % (re.escape("the first start"), os.getpid()), then17[0])
      and logarg17 == LPATH,
      lambda: "log as the child found it %s; --log-file %s" % (then17, logarg17))
check("17b. ... and the console's own copy of the handle it gave the child is closed once the child has it - it was "
      "held open in logs/ for the console's whole life, and opened again at every restart",
      lambda: handle17 is not None and hasattr(handle17, "closed") and handle17.closed is True,
      lambda: "handle %r, closed %s" % (handle17, getattr(handle17, "closed", None)))
with redirect_stdout(io.StringIO()):
    _L._rescope_ais_service((38.78, -75.14))
then17r = (lspawned[-1].log_then or "").splitlines() if len(lspawned) > 1 else []
check("17c. THE REASON IS HANDED DOWN FROM WHERE IT IS KNOWN: a restart after an exit says its code, one after a hang "
      "says the hang (the one watchdog look serves both), a moved operating area says so - and the console's start, "
      "the first",
      lambda: why1 == "a restart after it exited (code 1)" and why11 == "a restart after it hung: " + BAD
      and len(then17r) == 2 and re.match(HEAD_RE % (re.escape("the operating area moved"), os.getpid()), then17r[1])
      and '_start_ais_service("the first start")' in inspect.getsource(_L.main),
      lambda: "exit %r; hang %r; moved %s" % (why1, why11, then17r[1:]))
# the fallback when the log cannot be opened: DEVNULL, which is a number and not a file
_L.LOG_DIR = os.path.join(STATE.dir, "a_file_not_a_folder")
with open(_L.LOG_DIR, "w") as _f:
    _f.write("in the way")
raised17 = None
try:
    with redirect_stdout(io.StringIO()):
        _L._start_ais_service("the first start")
except Exception as e:                                          # noqa: BLE001
    raised17 = e
p17d = lspawned[-1]
check("17d. ... and when the log cannot be opened the service starts all the same, its output to DEVNULL: no line "
      "written, nothing closed, nothing raised",
      lambda: raised17 is None and len(lspawned) == 3 and p17d.kw.get("stdout") == -3,
      lambda: "raised %r; started %d; stdout %r" % (raised17, len(lspawned), p17d.kw.get("stdout")))

print("\n" + ("%d CHECK(S) FAILED (%d ran)" % (fails, ran) if fails else "all checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
