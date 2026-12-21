#!/usr/bin/env python3
"""tests/host_watch.py - THIS PC, watched: a sleep recorded, the power recorded, the PC held awake while she is armed or
a run is in progress (the plan of 2026-12-12, built 2026-12-13).

WHAT WAS WRONG. On 2026-12-12 the PC slept in the middle of a mission and the console wrote nothing about it. The run
loop cuts any long step to one second (Engine.clamp_dt - on purpose, so she cannot jump at a wake), so the only trace
of a sleep in a recording was a jump in the records' times. Nothing read the power source or the battery, and nothing
asked Windows to keep the PC awake: a PC on its idle timer could sleep mid-mission.

WHAT THIS SUITE HOLDS - asv_console.HostWatch, in-process, every clock and system call a FAKE:
  1-6     a sleep is MEASURED (host_gap): two clocks, one counting the time asleep and one not, 0.5 s apart ->
          suspend; a pass 30 s late with the clocks agreeing -> stall; with no true pair, the wall clock 30 s past the
          monotonic one -> wall; never two records for one gap; the watch looks once a second (4e)
  7-8d    the power (host_power): Windows' SYSTEM_POWER_STATUS as the frame's block (255 is "unknown", never a
          percentage); a record at start, and one AT ONCE on a change of source, battery saver, low or critical -
          never a record a minute: the frame carries the state
  9-10    not Windows, and a call that raises: nothing raises, the next pass works, a fault is said once
  11-12b  the records go through LOG.event, so they land while the REAL recorder is quiet; a NaN is written as null;
          the frame's `host` block holds the contract's keys and vocabulary only - no name, no path - and is None
          with no watch
  13-13c  the REAL calls, Windows only and READ ONLY: the two clocks step together over a real interval, in the
          right units, and every argument and return type is declared
  14-22   the keep-awake (host_awake): what is asked in each state - arm, run, pause, a stand-down, the run over, an
          E-STOP, a disarm; on the watch thread alone; let go at the end on that thread; main() wiring it - read
          from its source, since no suite may start a console that would hold this PC (16d); --no-keep-awake; not
          Windows; refused; dead; and the real call with the RELEASE value alone
  23-23c  what the lid and the power button do (sleeps_on): read and never changed, the AC values on mains and the
          DC on battery, null when it cannot be read
  24      the console's startup line about this PC
  25      gap_in, which the supervision stand-down's words read (tests/supervision_standdown.py 14-14e)

⚠ NO CHECK SLEEPS THIS PC, WAKES IT, OR ASKS IT FOR ANYTHING. Every clock and call is injected, and asv_console's
host_calls is replaced for the whole run by one that answers no power, settings or keep-awake call at all - so even a
watch that ignored what it was given could reach nothing real. The only real calls are READS (the clocks, the power
status, what the lid and the button do: 13-13c) and SetThreadExecutionState with ES_CONTINUOUS alone - the release,
which asks for nothing (22) - written here as a literal, so no change to the console's constants can turn it into a
request.

    python tests/host_watch.py      # exit 0 = pass, 1 = fail   (stdlib only)

PROVEN BY MUTATION (2026-12-13) - 90 mutations of a sidecar copy of asv_console.py, each turning red the checks named
(here unless another suite is named). A mutation that could make a real keep-awake request was run against THIS
suite alone, never against one that starts a console:
    a sleep judged by lateness alone                                     -> 1
    the two clocks swapped                                               -> 2
    no threshold on their difference / the threshold at 2 s, not 0.5     -> 1, 3 / 3b
    the suspend rule without a true pair / the wall rule at 0.5 s        -> 6 / 6
    the wall rule at 5 s / at 45 s                                       -> 6 / 6
    no stall rule / at 10 s / > for >=                                   -> 4, 4c / 4b / 4c
    the stall rule asked before the suspend rule                         -> 4d
    a pass every 5 s, not once a second                                  -> 4e
    the same gap recorded on every pass after it                         -> 5
    host_gap's state taken from the look after the gap                   -> 2
    the gap not said on the window                                       -> 2b
    asleep the first gap, not the last / the gaps not counted            -> 5b / 5b, 12
    255 read as a percentage                                             -> 7b
    every poll written / no record at start                              -> 8, 11c / 7, 8
    a change of source not written / low written on every pass           -> 8b / 8c
    low, critical or battery saver never written (three mutations)       -> 8c
    unreadable power keeping its last value                              -> 8d
    a power change not said on the window                                -> 8b, 8c
    host_calls raising off Windows / the missing power call called       -> 9 / 9, 18
    _try re-raising / a fault said on every pass                         -> 10 / 10
    host_gap through routine() / a NaN written bare / a key named t      -> 2, 11 / 11b / 11c
    the PC's name in the block                                           -> 12, http_contract 16c
    no block in the frame                                                -> 12, http_contract 16b and 16c
    _host_state raising / answering {} with no watch / link_host dropped -> 12b
    armed read wrong from the Engine                                     -> 15b
    GetTickCount64's return or SetThreadExecutionState's argument undeclared -> 13b
    the unbiased clock's units misread                                   -> 13
    the keep-awake call made from the thread that builds the frame       -> 16 (and 20)
    no ES_CONTINUOUS / never let go at a disarm                          -> 15 / 15
    not let go when the watch stops / a call on every pass               -> 16c / 15, 21
    main() ignoring --no-keep-awake, not starting the watch, not stopping it, or stopping it after the Engine
      disconnects (four mutations)                                       -> 16d (not starting it: http_contract 16b too)
    --no-keep-awake ignored by the watch                                 -> 17
    a refusal read as held / said every time / asked again every pass    -> 19
    dead not decided in the frame / aged on the clock that counts sleep / at 300 s -> 20, 20b / 20b / 20b
    the display held while merely armed / let go while paused            -> 15
    no host_awake record / one on every pass                             -> 15, 21
    the run's end recorded as armed / the console stopping as a disarm   -> 15 / 16c
    no host_awake "off" at start                                         -> 17
    off read as idle / unavailable read as idle / refused not shown      -> 17, http_contract 16b / 9, 18 / 19
    display true while refused                                           -> 19c
    the thread not named host-watch                                      -> 16
    the thread not a daemon (a second console on a port in use never exits) -> http_contract 9b
    the DC values on mains and the AC on battery                         -> 23, 23c
    an unknown source reading the AC side alone / a failure read as []   -> 23b
    a failed reading again keeping the last value                        -> 23b
    the button's "turn off the display" listed / the lid's 4 not listed  -> 23
    not read again at a change of source / never again / every 10 min    -> 8b, 23c / 23c / 23b, 23c
    the startup line's words / the line not flushed                      -> 24 / http_contract 16d
    --no-keep-awake not accepted                                         -> http_contract 9
    gap_in without its live measure / raising when the clocks fail       -> 25 / 25
    the stand-down's words (three mutations)                             -> tests/supervision_standdown.py 14-14e
"""

import ast
import atexit
import getpass
import importlib.util as _ilu
import json
import os
import socket
import sys
import threading
import time


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-800:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report
# the console's own lines carry a warning sign, and a detail line quoting one goes to a pipe that is cp1252 here
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(errors="replace")
    except Exception:                         # noqa: BLE001
        pass

HERE = os.path.dirname(os.path.abspath(__file__))
# ASV_APP: a sidecar copy of the app, for a mutation run; without it, this tree
APP = os.path.abspath(os.environ.get("ASV_APP") or os.path.join(HERE, ".."))
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(HERE, "lib"))
from console_state import ConsoleState  # noqa: E402

_spec = _ilu.spec_from_file_location("asv_console_host_watch", os.path.join(APP, "asv_console.py"))
_C = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_C)
STATE = ConsoleState(prefix="asv_host_watch_")
_C.use_state_dir(STATE.dir)

# ⚠ NOTHING REAL IS REACHABLE (see the header): every watch below is given its calls, and one that ignored them would
# get these - clocks (reading them changes nothing) and no power, settings or keep-awake call at all.
REAL_HOST_CALLS = _C.host_calls
_C.host_calls = lambda os_name=None: {"clock": lambda: (time.time(), time.monotonic()), "pair": False, "power": None,
                                      "settings": None, "set_state": None, "fns": {}}

# Windows' own values, written here rather than read from the console - so a change to its constants is seen
CONT, SYSTEM, DISPLAY = 0x80000000, 0x00000001, 0x00000002

fails = 0
ran = 0


def check(name, cond, detail=""):
    global fails, ran
    ran += 1
    try:
        ok = bool(cond() if callable(cond) else cond)
        if callable(detail):
            detail = detail()
    except Exception as e:
        ok, detail = False, "THREW %s: %s" % (type(e).__name__, e)
    print(("  ok   " if ok else "  FAIL ") + name + ("   [%s]" % detail if detail else ""))
    if not ok:
        fails += 1


# ══ THE FAKES ════════════════════════════════════════════════════════════════════════════════════════════════════════
class Clocks:
    """This PC's clocks. `count` counts the time asleep (GetTickCount64), `awake` does not (QueryUnbiasedInterruptTime),
    `wall` is the wall clock, `mono` the console's time.monotonic (which on this Python counts the time asleep, as
    GetTickCount64 does). `grain` is added to the counting clock's readings in turn - the clocks' own granularity, about
    16 ms. `fail` makes that many readings raise."""

    def __init__(self, t=1000.0, wall=1797163784.0, grain=None):
        self.count = self.awake = self.mono = float(t)
        self.wall = float(wall)
        self.grain = list(grain or [0.0])
        self.reads = 0
        self.fail = 0

    def clock(self):
        if self.fail:
            self.fail -= 1
            raise OSError("the clocks are not to be had")
        g = self.grain[self.reads % len(self.grain)]
        self.reads += 1
        return self.count + g, self.awake

    def run(self, s):
        """The PC running for s seconds."""
        self.count += s
        self.awake += s
        self.mono += s
        self.wall += s

    def asleep(self, s):
        """The PC asleep for s seconds - numbers moved, nothing slept."""
        self.count += s
        self.mono += s
        self.wall += s


class Power:
    """GetSystemPowerStatus: (ACLineStatus, BatteryFlag, BatteryLifePercent, SystemStatusFlag, BatteryLifeTime)."""

    def __init__(self, status=(1, 9, 84, 0, 0xFFFFFFFF)):
        self.status = tuple(status)
        self.fail = 0
        self.reads = 0

    def __call__(self):
        self.reads += 1
        if self.fail:
            self.fail -= 1
            raise OSError("GetSystemPowerStatus failed")
        return self.status


class Settings:
    """powrprof's reading of what the lid and the power button do: (lid, power button) on mains and on battery."""

    def __init__(self, ac=(1, 1), dc=(1, 1)):
        self.ac, self.dc = ac, dc
        self.fail = 0
        self.reads = 0

    def __call__(self):
        self.reads += 1
        if self.fail:
            self.fail -= 1
            raise OSError("PowerGetActiveScheme answered 2")
        return {"ac": {"lid": self.ac[0], "power button": self.ac[1]},
                "dc": {"lid": self.dc[0], "power button": self.dc[1]}}


class Awake:
    """SetThreadExecutionState: every call recorded with the thread that made it. It answers the state before (never
    0), unless `answer` says otherwise - 0 is Windows' refusal. `raise_next` makes that many calls raise."""

    def __init__(self, answer=None):
        self.calls = []
        self.answer = answer
        self.raise_next = 0

    def __call__(self, flags):
        t = threading.current_thread()
        self.calls.append({"flags": flags, "thread": t.name, "ident": t.ident})
        if self.raise_next:
            self.raise_next -= 1
            raise OSError("the call failed")
        return CONT if self.answer is None else self.answer

    def flags(self):
        return [c["flags"] for c in self.calls]


class FakeLog:
    """The recorder as the watch uses it: event() is lifecycle, routine() is dropped while quiet."""

    def __init__(self):
        self.events, self.routines = [], []

    def event(self, kind, **kw):
        self.events.append((kind, kw))

    def routine(self, kind, **kw):
        self.routines.append((kind, kw))

    def kinds(self, kind):
        return [kw for k, kw in self.events if k == kind]


class Said:
    """The console's window: (line, on stderr)."""

    def __init__(self):
        self.lines = []

    def __call__(self, msg, err=True):
        self.lines.append((msg, err))

    def having(self, s):
        return [(m, e) for m, e in self.lines if s in m]


class Host:
    """One HostWatch on fakes, and the fakes. The boat's state is `st`; the watch reads it through state() - which can
    block (`hold`, an unset Event: the thread alive, its passes stopped), end the thread (`kill`) or raise (`st_fail`).
    ⚠ `hold` AND `kill` ACT ON THE WATCH THREAD ALONE. Asked from any other thread - only a watch that reads her state
    where it should not, such as from the frame, does that - `kill` raises an ordinary error, never the SystemExit that
    ends the watch thread quietly: on the suite's own thread that would end the whole run with no check failed."""

    def __init__(self, keep_awake=True, pair=True, power=True, settings=True, awake=True, log=None, state=None,
                 period_s=1.0, clocks=None):
        self.ck = clocks or Clocks()
        self.pw = Power() if power is True else (power or None)
        self.se = Settings() if settings is True else (settings or None)
        self.aw = Awake() if awake is True else (awake or None)
        self.lg = log if log is not None else FakeLog()
        self.said = Said()
        self.st = {"run": "idle", "armed": False, "estop": False, "behavior": None}
        self.st.update(state or {})
        self.looks = 0
        self.cv = threading.Condition()
        self.hold = None
        self.held_up = threading.Event()
        self.kill = False
        self.st_fail = 0
        calls = {"clock": self.ck.clock, "pair": pair, "power": self.pw, "settings": self.se, "set_state": self.aw}
        self.w = _C.HostWatch(keep_awake=keep_awake, calls=calls, state_fn=self.state, log_fn=lambda: self.lg,
                              say_fn=self.said, wall_fn=lambda: self.ck.wall, mono_fn=lambda: self.ck.mono,
                              period_s=period_s)

    def state(self):
        on_watch = threading.current_thread().name == "host-watch"
        if self.kill:
            if on_watch:
                raise SystemExit("the watch thread ends here")
            raise RuntimeError("her state asked on the %r thread, not the watch's" % threading.current_thread().name)
        if self.hold is not None and on_watch:
            self.held_up.set()
            self.hold.wait(10)
        if self.st_fail:
            self.st_fail -= 1
            raise RuntimeError("the Engine could not be read")
        with self.cv:
            self.looks += 1
            self.cv.notify_all()
        return dict(self.st)

    def passes(self, n=1, dt=1.0):
        for _ in range(n):
            self.ck.run(dt)
            self.w.pass_once()

    def wait_looks(self, n, timeout=10.0):
        """The watch THREAD has begun n more passes (on a short period). Two after a change: the second begins only
        once the first, which saw the change, has ended."""
        with self.cv:
            target = self.looks + n
            return self.cv.wait_for(lambda: self.looks >= target, timeout)


def guarded(fn):
    """(fn(), None), or (None, what it raised) - so a raise fails the check that owns it rather than ending the run."""
    try:
        return fn(), None
    except Exception as e:                    # noqa: BLE001
        return None, "%s: %s" % (type(e).__name__, e)


def one_gap(extra, late=0.0, pair=True):
    """One pass whose second holds `extra` seconds of sleep and comes `late` seconds late: the host_gap records."""
    h = Host(pair=pair)
    h.w.pass_once()
    h.ck.run(0.5)
    h.ck.asleep(extra)
    h.ck.run(0.5 + late)
    h.w.pass_once()
    return h.lg.kinds("host_gap")


_LOGS = []


def _close_logs():
    for lg in _LOGS:
        try:
            lg.close()
        except Exception:
            pass


# registered AFTER ConsoleState's rmtree, so it runs BEFORE it: Windows will not remove a folder holding an open file
atexit.register(_close_logs)


def _no_nan(c):
    raise ValueError("a bare %s in the file" % c)


def records(lg, strict=False):
    out = []
    if callable(getattr(lg, "sync", None)):
        lg.sync(10.0)                             # the recorder's writer thread has written what it was handed
    with open(lg.path, "r", encoding="utf-8") as f:
        for line in f:
            if line.strip():
                out.append(json.loads(line, parse_constant=_no_nan) if strict else json.loads(line))
    return out


print("This PC, watched - a sleep recorded, the power recorded, the PC held awake while she is armed:")

# ══ 1-6. A SLEEP IS MEASURED ═════════════════════════════════════════════════════════════════════════════════════════
h = Host(clocks=Clocks(grain=[0.0, 0.0156, 0.0078]))
h.w.begin()
h.w.pass_once()
LATES = [0.5, 8.6, 1.3, 3.0, 0.0, 6.2, 2.4, 0.75]
t1, n1 = 0.0, 0
while t1 < 3600.0:
    step = 1.0 + LATES[n1 % len(LATES)]
    h.ck.run(step)
    h.w.pass_once()
    t1 += step
    n1 += 1
check("1. an hour of passes 0.5 to 8.6 s late, the two clocks stepping together (up to 16 ms apart, their own "
      "granularity): no host_gap - lateness alone is never a sleep, so a busy machine records none",
      lambda: h.lg.kinds("host_gap") == [] and h.w.said()["gaps"] == 0,
      lambda: "%d passes, %d host_gap %s" % (n1, len(h.lg.kinds("host_gap")), h.lg.kinds("host_gap")[:2]))

h = Host(state={"run": "running", "armed": True, "behavior": "survey"})
h.w.pass_once()
h.passes(1)
w_from = h.ck.wall
h.ck.run(0.25)
h.ck.asleep(3492.0)
h.ck.run(0.75)
h.st["run"] = "paused"                  # the stand-down at the wake paused her before this pass came round
h.w.pass_once()
w_to = h.ck.wall
g2 = h.lg.kinds("host_gap")
check("2. the counting clock 3,492 s ahead of the other across one pass: ONE host_gap - how suspend, asleep_s 3492.0, "
      "from the last pass before it to the first after - with armed, run and behavior as she was WHILE it lasted (the "
      "look before it: a stand-down at the wake may have paused her first)",
      lambda: g2 == [{"from": w_from, "to": w_to, "asleep_s": 3492.0, "how": "suspend", "armed": True,
                      "run": "running", "behavior": "survey"}],
      lambda: json.dumps(g2))
check("2b. ... and one line on the console's window, on stderr, naming it: asleep 58 min 12 s, from when to when",
      lambda: len(h.said.having("this PC was asleep 58 min 12 s (%s to %s)"
                                % (time.strftime("%H:%M:%S", time.localtime(w_from)),
                                   time.strftime("%H:%M:%S", time.localtime(w_to))))) == 1
      and all(e for m, e in h.said.having("asleep")),
      lambda: "; ".join(m for m, e in h.said.lines) or "nothing said")

g3 = one_gap(0.4921875)
check("3. the clocks 0.49 s apart across one pass: no host_gap",
      lambda: g3 == [], lambda: json.dumps(g3))
g3b = one_gap(0.5)
check("3b. ... 0.5 s apart: one, how suspend (HOST_GAP_MIN_S - it need only clear the clocks' own granularity, since no "
      "load can move them apart)",
      lambda: len(g3b) == 1 and g3b[0]["how"] == "suspend" and g3b[0]["asleep_s"] == 0.5, lambda: json.dumps(g3b))

g4 = one_gap(0.0, late=40.0)
check("4. a pass 40 s late with the clocks agreeing: one host_gap, how stall, asleep_s 40.0 - the console stalled; the "
      "PC did not sleep",
      lambda: len(g4) == 1 and g4[0]["how"] == "stall" and g4[0]["asleep_s"] == 40.0, lambda: json.dumps(g4))
g4b = one_gap(0.0, late=20.0) + one_gap(0.0, late=29.75)
check("4b. ... 20 s late, or 29.75: none (the longest the console has been measured holding its lock is 8.6 s)",
      lambda: g4b == [], lambda: json.dumps(g4b))
g4c = one_gap(0.0, late=30.0)
check("4c. ... 30 s late: one (HOST_STALL_MIN_S)",
      lambda: len(g4c) == 1 and g4c[0]["how"] == "stall", lambda: json.dumps(g4c))
g4d = one_gap(60.0, late=40.0)
check("4d. a sleep whose pass also came late: ONE record, how suspend, asleep_s the time asleep - never a second record "
      "for the same gap",
      lambda: len(g4d) == 1 and g4d[0]["how"] == "suspend" and g4d[0]["asleep_s"] == 60.0, lambda: json.dumps(g4d))
w4e = _C.HostWatch(keep_awake=False)          # built as main() builds it (host_calls is the stand-in here: no calls)
check("4e. a watch built as main() builds it looks once a second (HOST_PASS_S): the 1 Hz the frame's account and the "
      "stall rule's lateness are counted from",
      lambda: w4e.period_s == 1.0, lambda: "period %s s" % w4e.period_s)

h = Host()
h.w.pass_once()
for s5 in (120.0, 45.0):
    h.passes(3)
    from5 = h.ck.wall
    h.ck.run(0.5)
    h.ck.asleep(s5)
    h.ck.run(0.5)
    h.w.pass_once()
to5 = h.ck.wall
h.passes(5)
g5 = h.lg.kinds("host_gap")
check("5. two sleeps: two host_gap records, one each, and the passes after them repeat neither",
      lambda: [g["asleep_s"] for g in g5] == [120.0, 45.0], lambda: json.dumps(g5))
b5 = h.w.said()
check("5b. the frame's `asleep` is the LAST gap, {from, to, s, how}, and `gaps` counts both",
      lambda: b5["gaps"] == 2 and b5["asleep"] == {"from": from5, "to": to5, "s": 45.0, "how": "suspend"},
      lambda: json.dumps(b5))

g6 = one_gap(60.0, pair=False)
g6b = one_gap(20.0, pair=False) + one_gap(29.75, pair=False)
g6c = one_gap(30.0, pair=False)
check("6. with no true clock pair (neither Windows' nor Linux's), the wall clock 60 s past the monotonic one: one "
      "host_gap, how wall; 30 s: one; 20 s or 29.75: none (HOST_WALL_MIN_S - a clock slewed or set by hand moves the "
      "wall clock too)",
      lambda: len(g6) == 1 and g6[0]["how"] == "wall" and g6[0]["asleep_s"] == 60.0 and g6b == []
      and len(g6c) == 1 and g6c[0]["how"] == "wall",
      lambda: "60 s: %s | 30 s: %s | 20 s, 29.75 s: %s" % (json.dumps(g6), json.dumps(g6c), json.dumps(g6b)))


# ══ 7-8d. THE POWER ══════════════════════════════════════════════════════════════════════════════════════════════════
def power_of(status):
    hp = Host(power=Power(status))
    hp.w.begin()
    return hp.w.said()["power"], hp.lg.kinds("host_power")


p7, r7 = power_of((1, 9, 84, 0, 0xFFFFFFFF))
check("7. on mains, 84%, charging, battery saver off: {ac: true, battery_pct: 84, charging: true, saver: false, left_s: "
      "null (Windows' 0xFFFFFFFF, 'unknown'), no_battery: false} - in the frame, and in the start record",
      lambda: p7 == {"ac": True, "battery_pct": 84, "charging": True, "saver": False, "left_s": None,
                     "no_battery": False} and r7 == [dict(p7, why="start")],
      lambda: "%s | %s" % (json.dumps(p7), json.dumps(r7)))
p7b, _ = power_of((1, 255, 255, 0, 0xFFFFFFFF))
p7b2, _ = power_of((0, 1, 255, 0, 3600))
check("7b. a BatteryLifePercent of 255 is Windows' 'unknown': battery_pct null, never 255%; a BatteryFlag of 255 says "
      "nothing of charging (null); on battery the seconds left are read",
      lambda: p7b["battery_pct"] is None and p7b["charging"] is None and p7b2["battery_pct"] is None
      and p7b2["ac"] is False and p7b2["left_s"] == 3600,
      lambda: "%s | %s" % (json.dumps(p7b), json.dumps(p7b2)))
p7c, _ = power_of((1, 128, 255, 0, 0xFFFFFFFF))
check("7c. a BatteryFlag of 128 is no system battery: no_battery true, battery_pct and charging null",
      lambda: p7c == {"ac": True, "battery_pct": None, "charging": None, "saver": False, "left_s": None,
                      "no_battery": True},
      lambda: json.dumps(p7c))

pw8 = Power((1, 9, 84, 0, 0xFFFFFFFF))
h = Host(power=pw8)
h.w.begin()
h.passes(120)
pw8.status = (1, 9, 83, 0, 0xFFFFFFFF)        # a point of charge: the frame shows it, nothing is written
h.passes(1)
r8 = h.lg.kinds("host_power")
check("8. one host_power at start (why \"start\"), and none over 121 passes with no change of source, saver, low or "
      "critical - while the frame's battery follows every pass (84% -> 83%): no record a minute",
      lambda: [r["why"] for r in r8] == ["start"] and h.w.said()["power"]["battery_pct"] == 83 and not h.lg.routines,
      lambda: "%s; frame %s" % ([r["why"] for r in r8], h.w.said()["power"]))
reads8 = h.se.reads
pw8.status = (0, 1, 83, 0, 9000)              # mains lost
h.passes(1)
r8b = h.lg.kinds("host_power")
check("8b. mains lost: host_power why \"source\" ON THAT PASS, through event(), ac false - a line on stderr says the PC "
      "is on battery - and what the lid and the power button do is read again (the DC values apply now)",
      lambda: [r["why"] for r in r8b] == ["start", "source"] and r8b[-1]["ac"] is False
      and h.se.reads == reads8 + 1 and any(e for m, e in h.said.having("on BATTERY (83%)")),
      lambda: "%s; settings read %d more; said %s" % ([r["why"] for r in r8b], h.se.reads - reads8,
                                                     [m for m, e in h.said.lines][-1:]))
pw8.status = (0, 2, 30, 0, 5000)              # low
h.passes(3)
pw8.status = (0, 4, 4, 0, 600)                # critical
h.passes(3)
pw8.status = (0, 4, 4, 1, 600)                # battery saver on
h.passes(3)
w8c = [r["why"] for r in h.lg.kinds("host_power")]
check("8c. the battery goes LOW, then CRITICAL, then battery saver comes on: one record each, at once (\"low\", "
      "\"critical\", \"saver\"), none while each lasts - and the critical one is said on stderr",
      lambda: w8c == ["start", "source", "low", "critical", "saver"]
      and any(e for m, e in h.said.having("battery CRITICAL (4%)")),
      lambda: "%s" % w8c)
pw8.fail = 2
_, e8d = guarded(lambda: h.passes(1))
p8d = h.w.said()["power"]
_, e8d2 = guarded(lambda: h.passes(2))
check("8d. the power status cannot be read: the frame's power is null, not the last value - and readable again, no "
      "record is made up from the gap, and no pass raised",
      lambda: e8d is None and e8d2 is None and p8d is None and h.w.said()["power"] is not None
      and [r["why"] for r in h.lg.kinds("host_power")] == w8c,
      lambda: "raised %s / %s; while unreadable %s; after %s; records %s"
              % (e8d, e8d2, p8d, h.w.said()["power"], [r["why"] for r in h.lg.kinds("host_power")]))

# ══ 9-10. NOT WINDOWS, AND A CALL THAT RAISES ════════════════════════════════════════════════════════════════════════
log9, said9 = FakeLog(), Said()
st9 = {"run": "running", "armed": True, "estop": False, "behavior": "survey"}
err9, pc9, b9 = None, None, None
try:
    pc9 = REAL_HOST_CALLS(os_name="posix")
    w9 = _C.HostWatch(calls=pc9, state_fn=lambda: dict(st9), log_fn=lambda: log9, say_fn=said9)
    w9.begin()
    for _ in range(3):
        w9.pass_once()
    b9 = w9.said()
except Exception as e:                        # noqa: BLE001
    err9 = e
check("9. a system that is not Windows (host_calls for 'posix'): no power, settings or keep-awake call to make; a watch "
      "on it with her armed and running records no host_power and no host_awake, says awake \"unavailable\", power "
      "and sleeps_on null, says nothing on the window - and nothing raises",
      lambda: err9 is None and pc9["power"] is None and pc9["settings"] is None and pc9["set_state"] is None
      and b9["awake"] == "unavailable" and b9["power"] is None and b9["sleeps_on"] is None
      and not log9.kinds("host_power") and not log9.kinds("host_awake") and not said9.lines,
      lambda: "raised %r; block %s; said %s" % (err9, json.dumps(b9), said9.lines))
check("9b. ... and its clocks are a TRUE pair only where the system has one (Linux's CLOCK_BOOTTIME against "
      "CLOCK_MONOTONIC); elsewhere the wall clock against the monotonic one, judged by the wall rule",
      lambda: pc9["pair"] is (getattr(time, "CLOCK_BOOTTIME", None) is not None and os.name != "nt"),
      lambda: "pair %s on os.name %s" % (pc9["pair"] if pc9 else None, os.name))

h = Host(state={"armed": True})
h.w.begin()
h.passes(2)
h.ck.fail, h.pw.fail, h.st_fail = 3, 3, 3
raised10 = None
try:
    h.passes(3)                               # three passes on which the clocks, the power and her state all raise
    h.passes(2)                               # and two on which they answer again
    h.ck.run(0.5)
    h.ck.asleep(90.0)
    h.ck.run(0.5)
    h.w.pass_once()                           # a sleep after it, seen as ever
except Exception as e:                        # noqa: BLE001
    raised10 = e
faults10 = [m for m, e in h.said.lines if "the watch carries on" in m]
check("10. the clocks, the power status and her state each raising on three passes: no pass raises, the passes after "
      "work (the power back in the frame, a sleep after it recorded), and each fault is said ONCE, not once a pass",
      lambda: raised10 is None and h.w.said()["power"] is not None and len(h.lg.kinds("host_gap")) == 1
      and len(faults10) == 3,
      lambda: "raised %r; gaps %d; faults said %s" % (raised10, len(h.lg.kinds("host_gap")), faults10))

# ══ 11-12b. THE RECORDS AND THE FRAME ════════════════════════════════════════════════════════════════════════════════
LG11 = _C.SessionLogger(enabled=True, log_dir=STATE.path("logs_quiet"), quiet_after_s=600)
_LOGS.append(LG11)
LG11.quiet_on("test")
h = Host(log=LG11, state={"armed": True, "run": "running", "behavior": "survey"})
h.w.begin()                                   # host_power, why "start"
h.w.pass_once()                               # the keep-awake asked: host_awake
h.ck.run(0.5)
h.ck.asleep(75.0)
h.ck.run(0.5)
h.w.pass_once()                               # host_gap
k11 = [r.get("kind") for r in records(LG11)]
after11 = k11[k11.index("log_quiet") + 1:] if "log_quiet" in k11 else []
check("11. host_gap, host_power and host_awake go through LOG.event: the REAL recorder writes them while the recording "
      "is QUIET - the home-and-idle silence a routine record is dropped in, and the time a PC is likeliest to sleep",
      lambda: {"host_gap", "host_power", "host_awake"} <= set(after11), lambda: "after log_quiet: %s" % after11)

LG11b = _C.SessionLogger(enabled=True, log_dir=STATE.path("logs_nan"), quiet_after_s=600)
_LOGS.append(LG11b)
h = Host(log=LG11b)
h.w.pass_once()
h.ck.run(0.5)
h.ck.asleep(30.0)
h.ck.run(0.5)
h.ck.wall = float("nan")                      # the wall clock reads NaN at the pass after the gap
h.w.pass_once()
strict11, rec11 = True, []
try:
    rec11 = [r for r in records(LG11b, strict=True) if r.get("kind") == "host_gap"]
except ValueError:
    strict11 = False
check("11b. a value that is not a finite number is written as null - the `to` of a gap whose wall clock read NaN - and "
      "every line is strict JSON",
      lambda: strict11 and len(rec11) == 1 and rec11[0]["to"] is None and rec11[0]["asleep_s"] == 30.0,
      lambda: "strict JSON %s; %s" % (strict11, json.dumps(rec11)))

KEYS = {"host_gap": {"from", "to", "asleep_s", "how", "armed", "run", "behavior"},
        "host_power": {"ac", "battery_pct", "charging", "saver", "left_s", "no_battery", "why"},
        "host_awake": {"held", "display", "why"}}
WORDS = {"host_gap": ("how", {"suspend", "stall", "wall"}),
         "host_power": ("why", {"start", "source", "saver", "low", "critical"}),
         "host_awake": ("why", {"armed", "run", "run over", "disarmed", "stopping", "refused", "off"})}
h = Host(power=Power((1, 9, 84, 0, 0xFFFFFFFF)), state={"armed": True, "run": "running", "behavior": "survey"})
h.w.begin()
h.passes(2)
h.ck.run(0.5)
h.ck.asleep(40.0)
h.ck.run(0.5)
h.w.pass_once()
h.pw.status = (0, 1, 84, 0, 9000)
h.st.update(run="stopped")
h.passes(2)
bad11c = ["%s %s" % (k, sorted(kw)) for k, kw in h.lg.events
          if k in KEYS and (set(kw) != KEYS[k] or kw.get(WORDS[k][0]) not in WORDS[k][1])]
check("11c. every host record holds exactly the contract's keys - none named t, iso, kind or self, which the recorder "
      "writes itself - and its how or why is one of the contract's words",
      lambda: {k for k, _ in h.lg.events} >= set(KEYS) and not bad11c,
      lambda: "; ".join(bad11c) or ", ".join(sorted({k for k, _ in h.lg.events})))

FRAME_KEYS = {"awake", "display", "power", "sleeps_on", "asleep", "gaps"}
FRAME_WORDS = {"held", "idle", "off", "unavailable", "refused", "dead", "suspend", "stall", "wall", "lid",
               "power button"}


def strings_in(o):
    if isinstance(o, str):
        yield o
    elif isinstance(o, dict):
        for v in o.values():
            yield from strings_in(v)
    elif isinstance(o, (list, tuple)):
        for v in o:
            yield from strings_in(v)


h = Host(state={"armed": True, "run": "running", "behavior": "survey"}, period_s=3600.0)
h.w.begin()
h.w.pass_once()
h.ck.run(0.5)
h.ck.asleep(64.0)
h.ck.run(0.5)
h.w.pass_once()
last12 = h.w.said()["asleep"]
h.w.start()                                   # the thread: one pass now, the next an hour on
_C.HOST = h.w
try:
    fr12 = _C.ENGINE.state()
finally:
    _C.HOST = None
h.w.stop()
b12 = fr12.get("host")
names12 = [n.lower() for n in (socket.gethostname(), getpass.getuser(), os.path.expanduser("~")) if n]
check("12. the frame's `host` block (Engine.state): exactly the contract's keys - awake, display, power, sleeps_on, "
      "asleep (the LAST gap) and gaps - held and the display on while she runs, the power as read; every string in it "
      "one of the contract's own words, so no PC name, user name or path can be in it",
      lambda: isinstance(b12, dict) and set(b12) == FRAME_KEYS and b12["awake"] == "held" and b12["display"] is True
      and b12["asleep"] == last12 and last12["s"] == 64.0 and b12["gaps"] == 1 and b12["power"]["battery_pct"] == 84
      and b12["sleeps_on"] == ["lid", "power button"]
      and all(s in FRAME_WORDS for s in strings_in(b12))
      and not any(n in json.dumps(b12).lower() for n in names12),
      lambda: json.dumps(b12))


class _Broken:
    def frame_block(self):
        raise RuntimeError("no block")


fr12b = _C.ENGINE.state()
_C.HOST = _Broken()
try:
    s12b, e12b = guarded(_C._host_state)
    fr12b2, e12b2 = guarded(_C.ENGINE.state)
finally:
    _C.HOST = None
check("12b. with no watch (every in-process suite) the block is None; a watch whose block cannot be made answers None, "
      "never a raise, and the frame is still built; and the link's own address, which the frame called `host` until "
      "now, is `link_host`",
      lambda: fr12b.get("host", "MISSING") is None and e12b is None and s12b is None and e12b2 is None
      and fr12b2.get("host", "MISSING") is None and "link_host" in fr12b,
      lambda: "host %r / %r (raised %s / %s); link_host %r" % (fr12b.get("host", "MISSING"), s12b, e12b, e12b2,
                                                              fr12b.get("link_host", "MISSING")))

# ══ 13-13c. THE REAL CALLS, WINDOWS ONLY, READ ONLY ══════════════════════════════════════════════════════════════════
if os.name == "nt":
    import ctypes
    from ctypes import wintypes
    real = REAL_HOST_CALLS()
    c0, q0 = real["clock"](), time.perf_counter()
    threading.Event().wait(0.3)               # this thread waits; the PC runs on
    c1, q1 = real["clock"](), time.perf_counter()
    dc13, da13, dq13 = c1[0] - c0[0], c1[1] - c0[1], q1 - q0
    check("13. the two REAL clocks step together over a real 0.3 s, within 50 ms of each other and of perf_counter - both "
          "in seconds (GetTickCount64's milliseconds, QueryUnbiasedInterruptTime's 100 ns units)",
          lambda: real["pair"] is True and abs(dc13 - dq13) < 0.05 and abs(da13 - dq13) < 0.05,
          lambda: "count %.4f s, unbiased %.4f s, perf_counter %.4f s" % (dc13, da13, dq13))
    fns = real["fns"]
    U64P = ctypes.POINTER(ctypes.c_ulonglong)

    def decl(name, args, res):
        f = fns.get(name)
        return f is not None and list(f.argtypes or []) == list(args) and f.restype is res

    def struct_of(name, i, fields):
        f = fns.get(name)
        st = f.argtypes[i]._type_ if f is not None else None
        return st is not None and [(n, t) for n, t in st._fields_] == fields

    PS = [("ACLineStatus", ctypes.c_ubyte), ("BatteryFlag", ctypes.c_ubyte), ("BatteryLifePercent", ctypes.c_ubyte),
          ("SystemStatusFlag", ctypes.c_ubyte), ("BatteryLifeTime", wintypes.DWORD),
          ("BatteryFullLifeTime", wintypes.DWORD)]
    G = [("Data1", wintypes.DWORD), ("Data2", wintypes.WORD), ("Data3", wintypes.WORD), ("Data4", ctypes.c_ubyte * 8)]

    def guid_fields(f):
        return [(n, (t._type_, t._length_) if hasattr(t, "_length_") else t) for n, t in f]

    def guid_ok(name, i, depth):
        f = fns.get(name)
        t = f.argtypes[i] if f is not None else None
        for _ in range(depth):
            t = getattr(t, "_type_", None)
        return t is not None and guid_fields(t._fields_) == guid_fields(G)

    bad13b = [n for n, ok in (
        ("GetTickCount64 -> c_ulonglong (the default 32-bit int is wrong after 24.8 days)",
         decl("GetTickCount64", [], ctypes.c_ulonglong)),
        ("QueryUnbiasedInterruptTime(PULONGLONG) -> BOOL", decl("QueryUnbiasedInterruptTime", [U64P], wintypes.BOOL)),
        ("SetThreadExecutionState(DWORD) -> DWORD", decl("SetThreadExecutionState", [wintypes.DWORD], wintypes.DWORD)),
        ("GetSystemPowerStatus -> BOOL", fns.get("GetSystemPowerStatus") is not None
         and fns["GetSystemPowerStatus"].restype is wintypes.BOOL and len(fns["GetSystemPowerStatus"].argtypes) == 1),
        ("SYSTEM_POWER_STATUS as Windows lays it out", struct_of("GetSystemPowerStatus", 0, PS)),
        ("PowerGetActiveScheme(HKEY, GUID **) -> DWORD", fns.get("PowerGetActiveScheme") is not None
         and fns["PowerGetActiveScheme"].restype is wintypes.DWORD and guid_ok("PowerGetActiveScheme", 1, 2)),
        ("PowerReadACValueIndex(5 args) -> DWORD", fns.get("PowerReadACValueIndex") is not None
         and fns["PowerReadACValueIndex"].restype is wintypes.DWORD and len(fns["PowerReadACValueIndex"].argtypes) == 5
         and guid_ok("PowerReadACValueIndex", 2, 1) and fns["PowerReadACValueIndex"].argtypes[4]._type_ is wintypes.DWORD),
        ("PowerReadDCValueIndex(5 args) -> DWORD", fns.get("PowerReadDCValueIndex") is not None
         and fns["PowerReadDCValueIndex"].restype is wintypes.DWORD and len(fns["PowerReadDCValueIndex"].argtypes) == 5
         and guid_ok("PowerReadDCValueIndex", 3, 1) and fns["PowerReadDCValueIndex"].argtypes[4]._type_ is wintypes.DWORD),
        ("LocalFree(void *) -> void *", decl("LocalFree", [ctypes.c_void_p], ctypes.c_void_p)),
        # the whole PC's CPU for the minute's load (HostLoad, 2026-12-13): three FILETIMEs, 100 ns each, as 64-bit counts
        ("GetSystemTimes(PULONGLONG x3) -> BOOL", decl("GetSystemTimes", [U64P, U64P, U64P], wintypes.BOOL)),
    ) if not ok]
    check("13b. every Windows call's argument and return types are DECLARED - a short test cannot see a 32-bit return "
          "go wrong at 24.8 days of uptime, so the declarations themselves are what is checked",
          lambda: not bad13b, lambda: "WRONG: " + "; ".join(bad13b) if bad13b else "%d functions" % len(fns))
    raw13 = real["power"]()
    blk13, _ = _C.host_power_block(raw13)
    vals13 = real["settings"]() if real.get("settings") else None
    check("13c. the real power status and what the lid and the power button do answer - READ, through "
          "GetSystemPowerStatus and powrprof, nothing written - and parse",
          lambda: blk13["ac"] in (True, False, None) and isinstance(vals13, dict)
          and all(isinstance(vals13[s][n], int) for s in ("ac", "dc") for n in ("lid", "power button")),
          lambda: "power %s; lid and button %s" % (json.dumps(blk13), json.dumps(vals13)))
else:
    for n13 in ("13", "13b", "13c"):
        check("%s. the real Windows calls - SKIPPED: this is not Windows" % n13, True, "os.name %s" % os.name)

# ══ 14-22. THE KEEP-AWAKE ════════════════════════════════════════════════════════════════════════════════════════════
h = Host()
h.w.begin()
h.passes(30)
check("14. disarmed and idle: no keep-awake call at all, over 30 passes, and the frame says awake \"idle\"",
      lambda: h.aw.calls == [] and h.w.said()["awake"] == "idle" and h.w.said()["display"] is False,
      lambda: "calls %s" % [hex(c) for c in h.aw.flags()])

h = Host()
h.w.begin()
WALK = [
    ("disarmed and idle", {"armed": False, "run": "idle"}, None, "idle", False),
    ("ARMED", {"armed": True}, (0x80000001, "armed"), "held", False),
    ("a run starts", {"run": "running"}, (0x80000003, "run"), "held", True),
    ("paused by the operator", {"run": "paused"}, None, "held", True),
    ("running again", {"run": "running"}, None, "held", True),
    ("STOOD DOWN by supervision (paused, still armed)", {"run": "paused"}, None, "held", True),
    ("the run over (stopped, still armed)", {"run": "stopped"}, (0x80000001, "run over"), "held", False),
    ("a run again", {"run": "running"}, (0x80000003, "run"), "held", True),
    ("E-STOP (its latch disarms her, the run idle)", {"estop": True, "armed": False, "run": "idle"},
     (0x80000000, "disarmed"), "idle", False),
    ("E-STOP cleared, ARMED again", {"estop": False, "armed": True}, (0x80000001, "armed"), "held", False),
    ("DISARMED", {"armed": False}, (0x80000000, "disarmed"), "idle", False),
]
bad15 = []
for what, change, ask, awake15, display15 in WALK:
    h.st.update(change)
    n0, r0 = len(h.aw.calls), len(h.lg.kinds("host_awake"))
    h.passes(3)
    got = h.aw.flags()[n0:]
    recs = h.lg.kinds("host_awake")[r0:]
    want_calls = [ask[0]] if ask else []
    want_recs = [{"held": bool(ask[0] & SYSTEM), "display": bool(ask[0] & DISPLAY), "why": ask[1]}] if ask else []
    s15 = h.w.said()
    if got != want_calls or recs != want_recs or s15["awake"] != awake15 or s15["display"] != display15:
        bad15.append("%s: calls %s, records %s, awake %s, display %s" % (what, [hex(c) for c in got], recs,
                                                                        s15["awake"], s15["display"]))
check("15. the walk - armed 0x80000001; a run 0x80000003 (the display too); paused, running again and a supervision "
      "stand-down change nothing (the system AND the display stay held); the run over 0x80000001; E-STOP 0x80000000 "
      "(its latch disarms her); armed again 0x80000001; disarmed 0x80000000 - one call and one host_awake at each "
      "change, none on the passes between, and awake and display right at every step",
      lambda: not bad15, lambda: "; ".join(bad15) or "%d steps" % len(WALK))


class _Eng:
    run, armed, estop, behavior = "paused", True, False, "survey"


_eng0 = _C.ENGINE
_C.ENGINE = _Eng()
try:
    es15b = _C._host_engine_state()
finally:
    _C.ENGINE = _eng0
check("15b. the watch reads her from the Engine itself, through the getter supervision uses (unwatched_run): run, "
      "armed, estop and behavior - so a supervision stand-down (paused, still armed) reads as armed with a run in "
      "progress",
      lambda: es15b == {"run": "paused", "armed": True, "estop": False, "behavior": "survey"},
      lambda: json.dumps(es15b))

# ⚠ A FRAME BUILT BEFORE THE WATCH HAS LOOKED. Built after the watch's pass, a frame finds nothing left to ask for, so a
# frame that made the call itself would pass unseen below: this one is built with a change the watch has not seen
pre16 = Host(state={"armed": True, "run": "running"})
pre16.w.begin()
_, epre16 = guarded(pre16.w.frame_block)
_C.HOST = pre16.w
try:
    _, epre16b = guarded(_C._host_state)
finally:
    _C.HOST = None
pre_calls16 = list(pre16.aw.calls)

h = Host(period_s=0.01)
h.w.start()
waited16 = []
frames16 = []
for change in ({"armed": True}, {"run": "running"}, {"run": "paused"}, {"run": "stopped"}, {"run": "running"}):
    h.st.update(change)                       # from THIS thread, as a request thread arms her
    waited16.append(h.wait_looks(2))
    frames16.append((h.w.frame_block()["awake"], h.w.frame_block()["display"]))      # and the frame built here
held_calls16 = list(h.aw.calls)
h.w.stop(5.0)
calls16 = h.aw.calls
watch16 = {c["ident"] for c in held_calls16}
check("16. every keep-awake call is made on the watch thread (\"host-watch\"), none on the thread that armed her and "
      "built the frames - the request is the calling thread's, and only this thread lives as long as the console; a "
      "frame built while she is armed and running, before the watch has looked, asks nothing",
      lambda: all(waited16) and [c["flags"] for c in held_calls16] == [0x80000001, 0x80000003, 0x80000001, 0x80000003]
      and all(c["thread"] == "host-watch" for c in calls16) and len(watch16) == 1
      and threading.get_ident() not in watch16 and not pre_calls16 and epre16 is None and epre16b is None,
      lambda: "waited %s; calls %s; a frame before the watch looked asked %s (raised %s / %s)"
              % (waited16, [(hex(c["flags"]), c["thread"]) for c in calls16],
                 [(hex(c["flags"]), c["thread"]) for c in pre_calls16] or "nothing", epre16, epre16b))
check("16b. the frame, built with the thread alive, says held at every step - the display on exactly while a run is in "
      "progress (running or paused)",
      lambda: frames16 == [("held", False), ("held", True), ("held", True), ("held", False), ("held", True)],
      lambda: "%s" % frames16)
check("16c. stop(): the release, 0x80000000 alone, is made on the watch thread itself before it ends - recorded as "
      "\"stopping\" - and the thread is gone when stop() returns",
      lambda: calls16[-1]["flags"] == 0x80000000 and calls16[-1]["ident"] in watch16 and len(calls16) == 5
      and h.lg.kinds("host_awake")[-1] == {"held": False, "display": False, "why": "stopping"}
      and not any(t.ident in watch16 for t in threading.enumerate()),
      lambda: "calls %s; last record %s" % ([(hex(c["flags"]), c["thread"]) for c in calls16],
                                            h.lg.kinds("host_awake")[-1:]))

# ── 16d. main() WIRES IT: read from the console's own source, since no suite may start a console that holds this PC ──
# A console started by a suite passes --no-keep-awake (tests/state_dir.py 1c), so main() ignoring the flag would hold
# the PC that runs the suites awake whenever one arms - and the only behavioral check of it (tests/http_contract.py
# 16b, 16d) would make that very request as it armed. So the three lines are asked of main() itself: the watch built
# from the flag, started, and stopped in main's `finally` BEFORE the Engine disconnects (after it, the disconnect's
# idle frame would have it let go recorded as a disarm, and "stopping" would never be written).
def _calls_in(node, obj, attr):
    return [n for n in ast.walk(node) if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute)
            and n.func.attr == attr and isinstance(n.func.value, ast.Name) and n.func.value.id == obj]


def main_wiring():
    with open(os.path.join(APP, "asv_console.py"), encoding="utf-8") as f:
        tree = ast.parse(f.read())
    mains = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "main"]
    if len(mains) != 1:
        return "%d main() functions" % len(mains)
    main = mains[0]
    built = [n for n in ast.walk(main) if isinstance(n, ast.Call) and isinstance(n.func, ast.Name)
             and n.func.id == "HostWatch"]
    flags = [ast.unparse(k.value) for n in built for k in n.keywords if k.arg == "keep_awake"]
    if len(built) != 1 or flags != ["not args.no_keep_awake"]:
        return "HostWatch built %d time(s), keep_awake=%s" % (len(built), flags)
    if len(_calls_in(main, "HOST", "start")) != 1:
        return "HOST.start() called %d time(s)" % len(_calls_in(main, "HOST", "start"))
    stops = _calls_in(main, "HOST", "stop")
    finals = [t for t in ast.walk(main) if isinstance(t, ast.Try) and any(
        s in ast.walk(b) for b in t.finalbody for s in stops)]
    if len(stops) != 1 or not finals:
        return "HOST.stop() called %d time(s), %s a finally" % (len(stops), "in" if finals else "NOT in")
    later = [d for b in finals[0].finalbody for d in _calls_in(b, "ENGINE", "disconnect")]
    if len(later) != 1 or later[0].lineno <= stops[0].lineno:
        return "ENGINE.disconnect() in that finally %d time(s), %s HOST.stop()" % (
            len(later), "after" if later and later[0].lineno > stops[0].lineno else "NOT after")
    return "wired"


wiring16d, ewiring16d = guarded(main_wiring)
check("16d. main() builds the watch from the flag (keep_awake=not args.no_keep_awake), starts it, and stops it in its "
      "finally BEFORE the Engine disconnects - read from main() itself, since no suite may start a console that "
      "would hold this PC",
      lambda: wiring16d == "wired", lambda: wiring16d if ewiring16d is None else ewiring16d)

h = Host(keep_awake=False)
h.w.begin()
for change in ({"armed": True}, {"run": "running"}, {"run": "stopped"}, {"armed": False, "run": "idle"},
               {"armed": True, "run": "running"}):
    h.st.update(change)
    h.passes(2)
s17 = h.w.said()
h17t = Host(keep_awake=False, period_s=0.01, state={"armed": True, "run": "running"})
h17t.w.start()
h17t.wait_looks(3)
h17t.w.stop(5.0)
check("17. --no-keep-awake: no call at any time - armed, running, stopped, disarmed, nor when the watch stops - the "
      "frame says awake \"off\" with the display not held, and ONE host_awake {held: false, display: false, why: "
      "\"off\"} says so at start",
      lambda: h.aw.calls == [] and h17t.aw.calls == [] and s17["awake"] == "off" and s17["display"] is False
      and h.lg.kinds("host_awake") == [{"held": False, "display": False, "why": "off"}],
      lambda: "calls %s / %s; frame %s; records %s" % (h.aw.flags(), h17t.aw.flags(), s17["awake"],
                                                       h.lg.kinds("host_awake")))

h = Host(power=None, settings=None, awake=None)
raised18 = None
try:
    h.w.begin()
    for change in ({"armed": True}, {"run": "running"}, {"armed": False, "run": "idle"}):
        h.st.update(change)
        h.passes(2)
except Exception as e:                        # noqa: BLE001
    raised18 = e
check("18. not Windows (no SetThreadExecutionState): armed and running, nothing raises, the frame says \"unavailable\", "
      "and no host_awake is written - there is no request to record",
      lambda: raised18 is None and h.w.said()["awake"] == "unavailable" and h.lg.kinds("host_awake") == []
      and not h.said.lines,
      lambda: "raised %r; awake %s; records %s" % (raised18, h.w.said()["awake"], h.lg.kinds("host_awake")))

h = Host(awake=Awake(answer=0))
h.w.begin()
h.st.update(armed=True)
h.passes(3)
s19, n19 = h.w.said(), len(h.aw.calls)
h.st.update(run="running")
h.passes(3)
ref19 = h.said.having("refused")
rec19 = h.lg.kinds("host_awake")
check("19. Windows answers 0, a refusal: the frame says \"refused\", it is said ONCE on stderr, recorded as host_awake "
      "why \"refused\" with held false - no host_awake says held - and not asked again on every pass",
      lambda: s19["awake"] == "refused" and n19 == 1 and len(h.aw.calls) == 2 and len(ref19) == 1 and ref19[0][1]
      and rec19 and all(r["why"] == "refused" and r["held"] is False for r in rec19)
      and h.w.said()["display"] is False,
      lambda: "calls %d then %d; said %d; records %s" % (n19, len(h.aw.calls), len(ref19), rec19))

aw19b = Awake()
h = Host(awake=aw19b)
h.w.begin()
h.st.update(armed=True)
h.passes(2)
aw19b.answer = 0
h.st.update(run="running")
h.passes(2)
s19b = h.w.said()
aw19b.answer = None
aw19b.raise_next = 1
h.st.update(run="stopped")
h.passes(2)
s19b2 = h.w.said()
h.st.update(run="running")
h.passes(2)
s19b3 = h.w.said()
check("19b. a hold in force, then a request refused: the frame says \"refused\" - not held - with the display off, and "
      "the record says what is still in force (the system, not the display); a call that RAISES is a request not "
      "taken, the same; taken again, the frame says held",
      lambda: s19b["awake"] == "refused" and s19b["display"] is False and s19b2["awake"] == "refused"
      and h.lg.kinds("host_awake")[1] == {"held": True, "display": False, "why": "refused"}
      and s19b3["awake"] == "held" and s19b3["display"] is True,
      lambda: "%s / %s / %s; records %s" % (s19b["awake"], s19b2["awake"], s19b3["awake"], h.lg.kinds("host_awake")))
aw19b.answer = 0
h.st.update(armed=False, run="idle")
h.passes(2)
s19c = h.w.said()
check("19c. ... and the RELEASE refused while a run's hold is in force: the frame says \"refused\" with the display not "
      "held (the frame's display is true only while awake is held), the record says the system and the display are "
      "still held, and the window says the earlier request may still hold this PC awake",
      lambda: s19c["awake"] == "refused" and s19c["display"] is False
      and h.lg.kinds("host_awake")[-1] == {"held": True, "display": True, "why": "refused"}
      and len(h.said.having("may still hold")) == 1,
      lambda: "%s/%s; last record %s; said %s" % (s19c["awake"], s19c["display"], h.lg.kinds("host_awake")[-1:],
                                                  [m for m, e in h.said.lines][-1:]))

h = Host(period_s=0.01, state={"armed": True, "run": "running"})
h.w.start()
h.wait_looks(2)
before21 = h.w.frame_block()
h.kill = True
ident21 = h.aw.calls[0]["ident"] if h.aw.calls else None
end21 = time.monotonic() + 10
while any(t.ident == ident21 for t in threading.enumerate()) and time.monotonic() < end21:
    threading.Event().wait(0.01)
after21, e21 = guarded(h.w.frame_block)
never21 = Host(state={"armed": True, "run": "running"})
never21.w.begin()
never21.w.pass_once()                         # it has looked and asked - but no thread was ever started
check("20. the watch thread KILLED (it ends mid-pass): the frame no longer says held - \"dead\", the display not held - "
      "whatever the watch last said; and a watch whose thread was never started reads dead too",
      lambda: e21 is None and before21["awake"] == "held" and before21["display"] is True
      and after21["awake"] == "dead" and after21["display"] is False and never21.w.frame_block()["awake"] == "dead",
      lambda: "before %s/%s; after %s (raised %s); never started %s"
              % (before21["awake"], before21["display"],
                 "%s/%s" % (after21["awake"], after21["display"]) if after21 else None, e21,
                 never21.w.frame_block()["awake"]))

h = Host(period_s=0.01, state={"armed": True, "run": "running"})
h.w.start()
h.wait_looks(2)
h.hold = threading.Event()                    # the next pass blocks: the thread alive, its passes stopped
h.held_up.wait(10)
h.ck.asleep(3600.0)
s21_sleep = h.w.frame_block()["awake"]
h.ck.run(29.0)
s21_29 = h.w.frame_block()["awake"]
h.ck.run(2.0)
s21_31 = h.w.frame_block()
hold21, h.hold = h.hold, None
hold21.set()
h.wait_looks(2)
s21_back = h.w.frame_block()["awake"]
h.w.stop(5.0)
check("20b. the thread alive but its passes stopped: an hour ASLEEP since the last pass is not dead (the age is measured "
      "on the clock that does not count sleep, so a frame built just after a wake raises nothing), nor 29 s awake; 31 s "
      "is dead (HOST_DEAD_S); a pass again, and it is held again",
      lambda: s21_sleep == "held" and s21_29 == "held" and s21_31["awake"] == "dead" and s21_31["display"] is False
      and s21_back == "held",
      lambda: "asleep %s, 29 s %s, 31 s %s, after %s" % (s21_sleep, s21_29, s21_31["awake"], s21_back))

h = Host()
h.w.begin()
for change in ({"armed": True}, {"run": "running"}, {"armed": False, "run": "idle"}):
    h.st.update(change)
    h.passes(200)
check("21. one host_awake per change and none otherwise: armed, running and disarmed for 200 passes each - three "
      "records, three calls",
      lambda: [r["why"] for r in h.lg.kinds("host_awake")] == ["armed", "run", "disarmed"] and len(h.aw.calls) == 3,
      lambda: "%d records, %d calls" % (len(h.lg.kinds("host_awake")), len(h.aw.calls)))

if os.name == "nt":
    fn23 = REAL_HOST_CALLS()["fns"].get("SetThreadExecutionState")
    out23 = {}

    def release_only():
        try:
            out23["r"] = fn23(0x80000000)     # ES_CONTINUOUS ALONE, a literal: the release, which asks for nothing
        except Exception as e:                # noqa: BLE001
            out23["e"] = e

    t23 = threading.Thread(target=release_only, name="release-only")
    t23.start()
    t23.join(10)
    check("22. the REAL SetThreadExecutionState, called with the release value alone (ES_CONTINUOUS, 0x80000000 - it "
          "asks for nothing) on a thread of its own: it answers without error, not 0 - and it is the very function "
          "the watch calls",
          lambda: "e" not in out23 and out23.get("r", 0) != 0 and REAL_HOST_CALLS()["set_state"] is fn23,
          lambda: "answered %s" % (hex(out23["r"]) if "r" in out23 else out23.get("e")))
else:
    check("22. the real SetThreadExecutionState - SKIPPED: this is not Windows", True, "os.name %s" % os.name)

# ══ 23-23c. WHAT THE LID AND THE POWER BUTTON DO ═════════════════════════════════════════════════════════════════════
bad24 = []
for name24 in ("lid", "power button"):
    other24 = "power button" if name24 == "lid" else "lid"
    for side24 in ("ac", "dc"):
        off24 = "dc" if side24 == "ac" else "ac"
        for v24 in range(5):
            listed24 = v24 in (1, 2, 3) or (name24 == "lid" and v24 == 4)
            vals24 = {side24: {name24: v24, other24: 0}, off24: {name24: 0 if listed24 else 1, other24: 1}}
            got24 = _C.host_sleeps_on(vals24, side24 == "ac")
            if got24 != ([name24] if listed24 else []):
                bad24.append("%s=%d on %s -> %s" % (name24, v24, side24, got24))
check("23. what the lid and the power button do, each of Windows' values 0-4 on mains and on battery: listed exactly "
      "when it sleeps (1), hibernates (2) or shuts down (3) the PC - 0 (do nothing) is not, the button's 4 (turn off "
      "the display) is not, the lid's 4, which Windows does not have, is (the warning side) - and from the side IN "
      "FORCE alone: the other side's value never decides it",
      lambda: not bad24, lambda: "; ".join(bad24) or "20 cases")
none24 = [_C.host_sleeps_on(None, True), _C.host_sleeps_on({"ac": {"lid": 1}}, True),
          _C.host_sleeps_on({"ac": {"lid": "1", "power button": 0}, "dc": {"lid": 0, "power button": 0}}, True),
          _C.host_sleeps_on({"ac": {"lid": True, "power button": 0}, "dc": {"lid": 0, "power button": 0}}, True)]
both24 = _C.host_sleeps_on({"ac": {"lid": 0, "power button": 0}, "dc": {"lid": 1, "power button": 0}}, None)
h = Host()
h.se.fail = 1
_, e24b = guarded(h.w.begin)
h24b = Host()
h24b.w.begin()
good24b = h24b.w.said()["sleeps_on"]
h24b.se.fail = 1
_, e24b2 = guarded(lambda: h24b.passes(60))   # the reading again at 60 s fails
check("23b. a reading that failed, a value missing, or one that is not a number: null - never [], which would say "
      "neither stops the PC; with the power source unknown either side's value counts; a watch whose first reading "
      "failed puts null in the frame, and one whose reading fails AFTER a good one puts null there too - never the "
      "last value, which may be the one the operator has just changed",
      lambda: none24 == [None, None, None, None] and both24 == ["lid"] and e24b is None and e24b2 is None
      and h.w.said()["sleeps_on"] is None and good24b == ["lid", "power button"]
      and h24b.w.said()["sleeps_on"] is None,
      lambda: "%s; unknown source %s; frame %s; after a good reading %s, then %s (raised %s / %s)"
              % (none24, both24, h.w.said()["sleeps_on"], good24b, h24b.w.said()["sleeps_on"], e24b, e24b2))

pw24 = Power((1, 9, 84, 0, 0xFFFFFFFF))
se24 = Settings(ac=(0, 0), dc=(1, 0))         # on mains the lid does nothing; on battery it sleeps the PC
h = Host(power=pw24, settings=se24)
h.w.begin()
r24_start, on_mains24 = se24.reads, h.w.said()["sleeps_on"]
h.passes(30)
r24_30 = se24.reads
pw24.status = (0, 1, 84, 0, 9000)
h.passes(1)
r24_src, on_batt24 = se24.reads, h.w.said()["sleeps_on"]
h.passes(59)
r24_59 = se24.reads
h.passes(1)
r24_60 = se24.reads
check("23c. read at start, read again AT ONCE when the power source changes - the DC values then apply (on mains the "
      "lid does nothing: []; on battery it sleeps the PC: [\"lid\"]) - and again every HOST_SETTINGS_S (60 s) after, "
      "not on every pass",
      lambda: (r24_start, on_mains24, r24_30, r24_src, on_batt24, r24_59, r24_60) == (1, [], 1, 2, ["lid"], 2, 3),
      lambda: "reads %d, 30 s on %d, at the change %d, 59 s on %d, 60 s on %d; mains %s, battery %s"
              % (r24_start, r24_30, r24_src, r24_59, r24_60, on_mains24, on_batt24))


# ══ 24. THE STARTUP LINE ═════════════════════════════════════════════════════════════════════════════════════════════
def startup(keep_awake=True, awake=True, power=(1, 9, 84, 0, 0xFFFFFFFF), settings=((1, 1), (1, 1)),
            fail_settings=False):
    hs = Host(keep_awake=keep_awake, awake=awake, power=Power(power) if power else None,
              settings=Settings(*settings) if settings else None)
    if fail_settings:
        hs.se.fail = 1
    _, err = guarded(hs.w.begin)
    words, err2 = guarded(hs.w.startup_words)
    return words if not (err or err2) else "THREW %s %s" % (err, err2)


HELD25 = "  Keep-awake: this PC is held awake while she is armed or a run is in progress"
w25 = {"this PC": startup(), "off": startup(keep_awake=False), "not Windows": startup(awake=None, power=None,
                                                                                      settings=None),
       "lid hibernates": startup(settings=((2, 0), (2, 0))), "battery": startup(power=(0, 1, 34, 0, 7200)),
       "unread": startup(fail_settings=True), "neither": startup(settings=((0, 0), (0, 0)))}
check("24. the console's startup line about this PC: held while she is armed or a run is in progress, and what the lid "
      "and the power button still do (this PC: both sleep it); OFF with --no-keep-awake; \"not available\" off "
      "Windows; the lid's own action (hibernates); on battery with its percentage; \"could not be read\"; no clause "
      "where neither stops the PC - every word ASCII, since stdout to a pipe is cp1252 on this PC",
      lambda: w25["this PC"] == HELD25 + ". Closing the lid still sleeps it and pressing the power button still "
                                         "sleeps it"
      and w25["off"].startswith("  Keep-awake: OFF (--no-keep-awake)")
      and w25["not Windows"].startswith("  Keep-awake: not available on this system")
      and w25["lid hibernates"] == HELD25 + ". Closing the lid still hibernates it"
      and "It is on battery (34%)" in w25["battery"]
      and w25["unread"] == HELD25 + ". What the lid and the power button do could not be read"
      and w25["neither"] == HELD25
      and all(s.isascii() for s in w25.values()),
      lambda: " | ".join("%s: %s" % kv for kv in w25.items()))

# ══ 25. gap_in, FOR THE STAND-DOWN'S WORDS ═══════════════════════════════════════════════════════════════════════════
h = Host()
h.w.pass_once()
h.passes(5)
since26 = h.ck.mono                           # a tab's last beat, on the console's monotonic clock
h.passes(2)
from26 = h.ck.wall
h.ck.run(0.5)
h.ck.asleep(64.0)
h.ck.run(0.5)
to26 = h.ck.wall
live26 = h.w.gap_in(since26)                  # the stand-down ticking first after the wake
h.w.pass_once()
rec26 = h.w.gap_in(since26)                   # after the pass that recorded it
later26 = h.w.gap_in(h.ck.mono)               # a silence that began after it
h.ck.fail = 2
guarded26, e26 = guarded(lambda: h.w.gap_in(since26))     # the clocks failing: what was recorded stands
want26 = {"from": from26, "to": to26, "s": 64.0, "how": "suspend"}
check("25. gap_in(since), which the stand-down's words read: a sleep this watch has not passed over yet is measured live "
      "from the clocks; once recorded it comes from the record; a silence that began after it gets None; and with "
      "the clocks failing the recorded gap still answers",
      lambda: live26 == want26 and rec26 == want26 and later26 is None and e26 is None and guarded26 == want26,
      lambda: "live %s; recorded %s; later %s; clocks failing %s (raised %s)" % (live26, rec26, later26, guarded26,
                                                                                e26))

print("\n" + ("%d CHECK(S) FAILED (%d ran)" % (fails, ran) if fails else "all checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
