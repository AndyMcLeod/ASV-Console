#!/usr/bin/env python3
"""tests/supervision_standdown.py - the console takes the way off when the operator's page is gone.

Andy, 2026-11-02, after the overnight Honolulu Harbor run: "do all the fixes".

WHAT HAPPENED. Edge's renderer process was killed by a machine-wide out-of-memory abort 1 h 56 m into a 9.3 h
run - the machine was at 99.64% of its commit limit and three Chromium processes raised 0xE0000008 within three
minutes - the tab Edge reloaded was killed the same way 2.5 minutes later, and after the last lapse at
t=7,011.5 s NO page ever took the supervision post again. The console then flew an ARMED boat on survey for
7 h 21 m: 2,664 state records at run=running, behavior=survey, armed=True, with 104 client:guard records before
the lapse and ZERO after. The clearance guard, the speed governor and the AIS answer all live in the PAGE, so
nothing anywhere was judging the water. She ran 8.10 nm at a mean 1.099 kn - the governor's last command was
`low` and only the dead page could release it - and spent 19 minutes inside the broadcast hull box of a moored
265 m container ship the guard had called IN EXTREMIS and routed 530 m around half an hour earlier.

The console SAW it. `Supervision.check_once` said so exactly once, to stderr, behind a latch:
"the supervising tab has not reported for 10 s ... Nothing was stopped." One line out of 34,279.

WHAT THIS SUITE OWNS.
  * `quiet_s` - "no tab at all has reported", which is the signal everything here keys on. NOT `stale`: the
    prune clears the holder when it forgets it, so `stale` goes FALSE at SUPERVISOR_FORGET_S and the condition
    would evaporate exactly when it mattered most. `quiet_s` is also true of a window the operator simply
    CLOSED mid-survey, which was just as unprotected and just as silent as a crash.
  * the prune on the 1 Hz watch loop. It was reachable from `beat()` alone, so total page death was the one
    case it could never run: the dead holder was published as holder with age_s climbing to 26,479.2 s.
  * the REPEAT, on SUPERVISOR_RESAY_S, and its silence on an idle boat - the 2026-10-30 session lapsed 46
    times over 11.2 h with the boat disarmed at the dock, and a repeat there is 660 lines about nothing.
  * the STAND-DOWN: `ENGINE.pause`, latched, with the reason in the note and an event of its own.
  * the WINDOW: one try, after she is already stopped.
  * the vessel setting, both validated at load and defaulted at read.
  * `Engine.start`'s refusal while the latch is up, and the one thing that releases it.
  * where the latch ENDS (15-15k, 2027-01-01): with the pause it is about. A Stop, an E-STOP, a disarm, a disconnect
    (so a Reset), a lost link and a new route each end it; the run staying paused keeps it; a pause that follows is
    an ordinary pause; and a released Start the link refuses spends nothing. A Start alone cleared it before, so the
    frame carried `supervisor_held` over a run that was gone and the page put SUPERVISION LOST back on every frame.
    The real simulator under the real telemetry loop is tests/run_link_control.py's (15c2, 15c3, 18b-18d).
  * the stand-down's WORDS when this PC slept or the console stalled (14-14e, 2026-12-13): she is still stood down
    at the wake - a console that was not running was not supervising - and where a gap HostWatch measured covers
    the silence (it began after the last beat, and without it the silence would not have reached the limit) the
    reason names it: THIS PC WAS ASLEEP for ... / THE CONSOLE STALLED for .... Anything else keeps the old words,
    exactly. Driven by a real HostWatch on fake clocks (tests/host_watch.py owns the watch itself).

WHY A PAUSE AND NOT A HOLD. `pause` is the only one of the four answers that commands LESS motion rather than
DIFFERENT motion: the vessel's own pause zeroes her speed and `run="paused"` keeps the plan and her place in it,
so the operator's Continue resumes the survey with nothing lost. `ENGINE.hold` replaces the plan with a
one-waypoint route, and with no page there is no certified clear disc (hold.js), so the vessel re-approaches
DIRECT - a new commanded motion, through whatever is in the way, with no ladder running. Commanding motion with
nothing watching the water is the fault being repaired. A paused boat DRIFTS on the set, which is the honest
cost of the choice and is measured in tests/currents.py and Engine.amend's own note; a blind-bearing drive back
onto a station nobody certified is worse, and in a harbor it is much worse.

    python tests/supervision_standdown.py     # exit 0 = pass, 1 = fail   (stdlib only)

⚠ THIS SUITE'S check() TAKES A VALUE, not a thunk - the same harness shape as hold_station.py and amend_plan.py.
A lambda passed as `cond` is an object and always truthy.

PROVEN BY MUTATION - the mutations run against a sidecar copy of asv_console.py and the checks each one turned red:
    _prune moved back inside beat() only (the shipped bug)           -> 2, 2b
    check_once's repeat latched again (said once, as before)         -> 3
    the repeat not gated on armed-and-running                        -> 3b
    the stand-down keyed on snap["stale"] instead of quiet_s         -> 2c, 4
    quiet_s reads max(self._seen.values()) instead of _last_any      -> 1d, 4
    quiet_s answers 0.0 instead of None before any tab has reported  -> 1, 4f
    the stand-down fires with no armed/running gate                  -> 4d
    the stand-down fires whatever supervisor_lost_action says        -> 4e
    the stand-down latched even when the pause was REFUSED           -> 5
    the stand-down resumes her when a tab comes back                 -> 6
    the window asked for before the stand-down                       -> 7
    the window asked for again every tick                            -> 7
    supervisor_lost_setting returns the raw value, unvalidated       -> 8
    an unknown supervisor_lost_action reads as "none"                -> 8
    Engine.start's latch gate dropped                                -> 9
    the latch gate not keyed on run == "paused"                      -> 9c then; no result since 2027-01-01 (below)
    the latch not spent on a Start that gets through                 -> 9c
    Supervision and StandDown aged on time.time() again (2026-11-29) -> 13, 13b (run on 1f63658, the code before)
    the stand-down never names the PC's sleep (2026-12-13)           -> 14, 14b, 14e
    a sleep named that did not cover the silence (the rule dropped)  -> 14c
    gaps sought after the stand-down, not after the last beat        -> 14, 14e
    gap_in without its live measure (the stand-down ticks first)     -> 14b (and tests/host_watch.py 25)

WHERE THE LATCH ENDS, PROVEN BY MUTATION (2027-01-01): 27 seeded faults in asv_console.py, one at a time in a
sidecar copy of the tree. 26 were caught by a named check, none only by a crash (RL: tests/run_link_control.py):
    THE CODE AS IT SHIPPED, a Start alone clearing the latch         -> 15b-15j; RL 18b, 18c, 18d
    the run leaving paused never ends the latch                      -> 9c, 9e, 10b, 15b-15k; RL 15c3
    every write of the run ends it, "paused" included                -> 15
    only a stopped run ends it                                       -> 9c, 10b, 15c-15i
    only an idle run ends it                                         -> 9c, 9e, 10b, 15b, 15f-15j
    a run that is running again does not end it                      -> 9c, 10b, 15g, 15h, 15i; RL 15c3
    every pause is latched, the operator's own too                   -> 9e, 15h
    the stand-down's pause is never latched                          -> 9, 9b, 10, 15, 15i, 15j
    the time kept is not a time / the reason kept is lost            -> 9, 15j, 15k / 10, 15j, 15k
    pause() not marking itself: a frame from before it applied after -> RL 15b, 15c2
    a released Start spends the latch before the link is asked       -> 15i, 15k
    Engine.start's gate dropped                                      -> 9b, 15
    the frame never carries it / says not paused / no when / no why  -> 10, 15, 15i, 15j / 10, 15j / 15j / 10, 15j
    the engine never reads as held                                   -> 9, 9b, 15, 15i
    the run written behind its setter by Stop / E-STOP / a disarm /
      a disconnect / a lost link, heard from or never / a new route  -> 15b / 15c / 15d / 15e / 15f / 15g, and 15k
    ... and by the loop, for the vessel's own E-STOP                 -> 15k; RL 18c
  ONE CANNOT CHANGE A RESULT: the gate not keyed on run == "paused". The latch is never up over a run that is not
  paused, so the key is a second belt. (An E-STOP or a disconnect written behind the setter is mended under the
  real loop by the next frame or by connect()'s own write: those two show here, in 15c, 15e and 15k.)
  And the suite run whole against the console as committed before this: 15b through 15k fail, ten checks by name.
"""

import importlib.util as _ilu
import math
import os
import sys


def _crash_report(_t, _e, _tb):
    import traceback
    sys.stdout.write("  FAIL 0. the suite itself CRASHED before finishing - %s: %s\n" % (_t.__name__, _e))
    sys.stdout.write("".join(traceback.format_exception(_t, _e, _tb))[-800:])
    sys.stdout.write("\n1 CHECK(S) FAILED (crashed before finishing)\n")
    sys.stdout.flush()


sys.excepthook = _crash_report

# ⚠ THE APP DIRECTORY GOES FIRST ON THE PATH. Without it `import currents` inside asv_console resolves to
# tests/currents.py - sys.path[0] is the SCRIPT's directory - which runs that suite and exits 0, so this file
# prints another file's output and "passes".
# (ASV_APP: a sidecar copy of the app, for a console mutation run - 2026-12-13; without it, this tree)
APP = os.path.abspath(os.environ.get("ASV_APP") or os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
sys.path.insert(0, APP)

fails = 0
ran = 0


def check(name, cond, detail=""):
    global fails, ran
    ran += 1
    print(("  ok   " if cond else "  FAIL ") + name + ("   [" + str(detail) + "]" if detail else ""))
    if not cond:
        fails += 1


_spec = _ilu.spec_from_file_location("console_under_test", os.path.join(APP, "asv_console.py"))
_C = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_C)

STALE = _C.SUPERVISOR_STALE_S
FORGET = _C.SUPERVISOR_FORGET_S
RESAY = _C.SUPERVISOR_RESAY_S
UIRETRY = _C.SUPERVISOR_UI_RETRY_S


# --- a recorder for the session log, so "it was SAID" is a check and not a hope ------------------ #
class FakeLog:
    def __init__(self):
        self.events = []
        self.quiet = False

    def event(self, kind, **kw):
        self.events.append((kind, kw))

    # The rest of the recorder's surface. Engine._push_state writes every frame through LOG.state and start()
    # writes LOG.wake, so a FakeLog without them turns a real-Engine check into a crash rather than a result.
    # ⚠ THE CATCH-ALL RECORDS THE NAME rather than swallowing it: a method this suite has not thought about
    # shows up in `events` instead of passing silently, and a misspelled LOG call in the console under test
    # still fails its own check, because `kinds("supervisor_stand_down")` then comes back empty.
    def state(self, ev):
        self.events.append(("state", {"run": (ev or {}).get("run")}))

    def __getattr__(self, name):
        def rec(*a, **kw):
            self.events.append(("LOG." + name, {"args": len(a), "kw": sorted(kw)}))
        return rec

    def kinds(self, kind):
        return [kw for k, kw in self.events if k == kind]


# --- a recorder for the boat, so every gate is observed by what it did NOT do -------------------- #
class FakeEngine:
    """Only what the stand-down touches. `refuse` makes pause() raise the way a RealVcu link does."""

    def __init__(self, run="running", armed=True, estop=False, refuse=None):
        self.run, self.armed, self.estop = run, armed, estop
        self.refuse = refuse
        self.pauses = []

    def pause(self, why=None, supervisor_held=False):
        if self.refuse:
            raise _C.VcuProtocolError(self.refuse)
        self.pauses.append({"why": why, "held": supervisor_held})
        self.run = "paused"


def world(run="running", armed=True, estop=False, refuse=None, opener=True, planning=None):
    """A fresh Supervision + StandDown + fake engine + fake log, with the vessel's planning block scripted."""
    sup = _C.Supervision()
    sd = _C.StandDown()
    eng = FakeEngine(run, armed, estop, refuse)
    log = FakeLog()
    _C.ENGINE = eng
    _C.LOG = log
    _C.SUPERVISION = sup
    _C.STAND_DOWN = sd
    opened = []
    _C.UI_REOPEN = {"open": (lambda: opened.append(1)) if opener else None, "url": "http://localhost:8791/"}
    if planning is not None:
        v = dict(_C.VESSEL or {})
        pl = dict(v.get("planning") or {})
        pl.update(planning)
        v["planning"] = pl
        _C.VESSEL = v
    return sup, sd, eng, log, opened


_VESSEL0 = _C.VESSEL


def restore_vessel():
    _C.VESSEL = _VESSEL0


print("The console takes the way off when the operator's page is gone:")

# ── 1. quiet_s - "nobody is watching", and the three things it is not ─────────────────────────────
sup, sd, eng, log, opened = world()
check("1. no page has EVER supervised: quiet_s answers None, so a suite, a script or curl driving this console "
      "with no page at all is not a lost operator and is never stood down",
      sup.quiet_s(now=1000.0) is None,
      "quiet_s=%r with _seen empty and _last_any 0" % (sup.quiet_s(now=1000.0),))

sup.beat("tab-a", now=1000.0)
check("1b. a tab reporting inside the stale window: quiet_s is None",
      sup.quiet_s(now=1000.0 + STALE - 1) is None,
      "quiet_s=%r %.0f s after a beat (stale %.0f)" % (sup.quiet_s(now=1000.0 + STALE - 1), STALE - 1, STALE))

q = sup.quiet_s(now=1000.0 + STALE + 5)
check("1c. past the stale window with nothing reporting: quiet_s counts from the last report of ANY tab",
      q is not None and abs(q - (STALE + 5)) < 0.01, "quiet_s=%r, expected %.1f" % (q, STALE + 5))

# ⚠ 1d IS THE WHOLE REASON `_last_any` EXISTS. `_seen` is emptied as tabs are forgotten, so a quiet time
# derived from it answers None again the moment the last entry is pruned - which is 120 s into exactly the
# 7 h 21 m this fix is for.
sup.check_once(now=1000.0 + FORGET + 5)          # the prune runs here, emptying _seen
q2 = sup.quiet_s(now=1000.0 + FORGET + 5)
check("1d. and it SURVIVES the prune - _seen is emptied as tabs are forgotten, and a quiet time derived from "
      "that would answer None again 120 s into the very blackout this is for",
      q2 is not None and abs(q2 - (FORGET + 5)) < 1.1 and not sup._seen,
      "quiet_s=%r with _seen=%r" % (q2, sup._seen))

# ── 2. the prune runs on the watch loop, not only inside beat() ───────────────────────────────────
sup, sd, eng, log, opened = world()
sup.beat("tab-a", now=2000.0)
snap_before = sup.snapshot(now=2000.0 + FORGET - 1)
sup.check_once(now=2000.0 + FORGET - 1)
held_before = sup.snapshot(now=2000.0 + FORGET - 1)["holder"]
sup.check_once(now=2000.0 + FORGET + 1)
after = sup.snapshot(now=2000.0 + FORGET + 1)
check("2. the prune runs on the 1 Hz watch: with NO tab ever reporting again, a dead holder is forgotten at "
      "SUPERVISOR_FORGET_S by check_once alone - the shipped code reached _prune from beat() only, so total "
      "page death was the one case it could never run",
      held_before is not None and after["holder"] is None,
      "holder %r at forget-1 s, %r at forget+1 s" % (held_before, after["holder"]))
check("2b. ... so the published snapshot says there is no supervisor, instead of naming a tab that has been "
      "silent for hours beside tabs: 0 (it reached age_s 26,479.2 s on the failing run - 220x the forget time)",
      after["holder"] is None and after["tabs"] == 0 and after["age_s"] is None,
      "holder=%r tabs=%r age_s=%r" % (after["holder"], after["tabs"], after["age_s"]))
check("2c. and `stale` is FALSE once the holder is forgotten, which is why nothing here may be keyed on it - "
      "the condition would evaporate at 120 s, exactly when it starts to matter",
      snap_before["stale"] is True and after["stale"] is False,
      "stale %r before the prune, %r after" % (snap_before["stale"], after["stale"]))

# ── 3. the repeat, and its silence on a boat at the dock ──────────────────────────────────────────
sup, sd, eng, log, opened = world(run="running", armed=True)
sup.beat("tab-a", now=3000.0)
for t in range(0, int(RESAY * 3), 5):            # 3 re-say periods of watch ticks
    sup.check_once(now=3000.0 + STALE + 1 + t)
said = log.kinds("supervisor_unwatched")
check("3. armed and running with no tab reporting: the console says so AGAIN every SUPERVISOR_RESAY_S, and the "
      "session log can tell a 10 s browser hiccup from a 7 h blackout - it could not before, because the one "
      "line was latched",
      len(said) >= 3 and said[0].get("first") is True and said[1].get("first") is False,
      "%d supervisor_unwatched over %.0f s (resay %.0f): first flags %r"
      % (len(said), RESAY * 3, RESAY, [s.get("first") for s in said[:4]]))

sup, sd, eng, log, opened = world(run="idle", armed=False)
sup.beat("tab-a", now=4000.0)
for t in range(0, int(RESAY * 4), 5):
    sup.check_once(now=4000.0 + STALE + 1 + t)
check("3b. ... and says nothing at all with the boat idle and disarmed. The 2026-10-30 session lapsed 46 times "
      "over 11.2 h at the dock; a repeat there is 660 lines about nothing, and teaches the operator to ignore "
      "the one line that matters",
      log.kinds("supervisor_unwatched") == [],
      "%d supervisor_unwatched with run=idle armed=False" % len(log.kinds("supervisor_unwatched")))

# ── 3c-3d. the lapse LINE says which of the three this lapse is ───────────────────────────────────
# ⚠ "Nothing was stopped." USED TO BE THE WHOLE OF THAT SENTENCE, unconditionally, and it is the line the
# operator reads on the console's own window. It is no longer true of every case: a lapse with another tab
# reporting stops nothing, as before, and a lapse with NO tab reporting on an armed running boat now has a
# clock on it. tests/supervisor.py 11 owns the not-under-command branch; this owns the one that matters.
import contextlib
import io as _io


def lapse_line(**kw):
    sup, sd, eng, log, opened = world(**kw)
    sup.beat("tab-a", now=20000.0)
    err = _io.StringIO()
    with contextlib.redirect_stderr(err):
        sup.check_once(now=20000.0 + STALE + 1)
    restore_vessel()
    return next((l for l in err.getvalue().splitlines() if "has not reported" in l), "")


armed_line = lapse_line(run="running", armed=True)
check("3c. armed and running with no tab reporting, the lapse line says the way is coming off and when - the "
      "operator's own window is where they find out, and \"Nothing was stopped.\" would now be a lie",
      ("the way comes off at %.0f s unwatched" % _C.SUPERVISOR_LOST_DEFAULT_S) in armed_line
      and "NO tab is reporting" in armed_line,
      armed_line[-110:] or "(nothing said)")

idle_line = lapse_line(run="idle", armed=False)
check("3d. ... and on a boat that is not under autonomous command it still says nothing is stopped, because "
      "nothing is and nothing is going to be",
      idle_line.rstrip().endswith("Nothing is stopped.") and "the way comes off" not in idle_line,
      idle_line[-90:] or "(nothing said)")

none_line = lapse_line(run="running", armed=True, planning={"supervisor_lost_action": "none"})
check("3e. ... and with this hull's action set to \"none\" it names the setting, so the operator is never left "
      "to infer from silence that the console is about to act",
      "supervisor_lost_action" in none_line and "none" in none_line
      and "the way comes off" not in none_line,
      none_line[-110:] or "(nothing said)")

# ── 4. the stand-down ─────────────────────────────────────────────────────────────────────────────
restore_vessel()
SECS, ACTION = _C.supervisor_lost_setting()

sup, sd, eng, log, opened = world()
sd.tick(SECS - 1, {"holder": "tab-a"}, now=5000.0)
check("4. not yet at supervisor_lost_s - 1 s: nothing is commanded",
      eng.pauses == [] and eng.run == "running", "pauses=%r run=%r" % (eng.pauses, eng.run))

sd.tick(SECS + 0.5, {"holder": "tab-a"}, now=5001.0)
check("4b. at supervisor_lost_s the console takes the way off itself - ENGINE.pause, which keeps the plan and "
      "her place in it, with the reason in the note and the latch set",
      len(eng.pauses) == 1 and eng.run == "paused" and eng.pauses[0]["held"] is True
      and "SUPERVISION LOST" in (eng.pauses[0]["why"] or ""),
      "pauses=%r" % (eng.pauses,))
ev = log.kinds("supervisor_stand_down")
check("4b2. ... and it writes its own event, because LOG.command only records what came over HTTP - a "
      "console-side action that logs nothing is a 7 h hole in the recording",
      len(ev) == 1 and ev[0].get("done") is True and ev[0].get("action") == "pause",
      "supervisor_stand_down=%r" % (ev,))

eng.run = "running"                              # pretend she is running again, the quiet going on
for t in range(1, 400, 7):
    sd.tick(SECS + t, {"holder": "tab-a"}, now=5001.0 + t)
check("4c. LATCHED: the quiet going on does not pause her again and again",
      len(eng.pauses) == 1, "%d pauses over %d further ticks" % (len(eng.pauses), len(range(1, 400, 7))))

for run, armed, estop, what in (("idle", True, False, "idle"), ("running", False, False, "disarmed"),
                                ("running", True, True, "e-stopped"), ("paused", True, False, "already paused")):
    sup, sd, eng, log, opened = world(run=run, armed=armed, estop=estop)
    sd.tick(SECS + 60, {"holder": "tab-a"}, now=6000.0)
    check("4d. nothing is commanded to a boat that is %s - the condition worth answering is a boat under "
          "autonomous command with nobody watching the water" % what,
          eng.pauses == [], "run=%s armed=%s estop=%s -> pauses=%r" % (run, armed, estop, eng.pauses))

sup, sd, eng, log, opened = world(planning={"supervisor_lost_action": "none"})
sd.tick(999999.0, {"holder": "tab-a"}, now=7000.0)
check("4e. and the operator can turn it off per vessel: supervisor_lost_action \"none\" alarms and does not "
      "stop her, which is exactly what this console did before today",
      eng.pauses == [] and _C.supervisor_lost_setting()[1] == "none",
      "setting=%r pauses=%r" % (_C.supervisor_lost_setting(), eng.pauses))
restore_vessel()

sup, sd, eng, log, opened = world()
sd.tick(None, {"holder": None}, now=8000.0)
check("4f. quiet_s None - a tab IS reporting, or none ever has - stands nothing down and arms the next episode",
      eng.pauses == [] and sd.state()["stood_down_at"] is None, "state=%r" % (sd.state(),))

# ── 5. a pause the link refuses is not latched ────────────────────────────────────────────────────
sup, sd, eng, log, opened = world(refuse="the real VCU wire protocol is not implemented yet")
sd.tick(SECS + 1, {"holder": "tab-a"}, now=9000.0)
sd.tick(SECS + 2, {"holder": "tab-a"}, now=9001.0)          # inside the retry spacing: not tried again
tried_1 = len(log.kinds("supervisor_stand_down"))
sd.tick(SECS + RESAY + 2, {"holder": "tab-a"}, now=9000.0 + RESAY + 1)
tried_2 = len(log.kinds("supervisor_stand_down"))
refused = log.kinds("supervisor_stand_down")
check("5. a pause the LINK refuses leaves a boat still running unwatched, so it is tried again on the re-say "
      "cadence - each attempt in the log - and never latched. A RealVcu raises for pause, so on a real link "
      "the stand-down can only be SAID; a latch there would refuse the operator a Start she is entitled to",
      tried_1 == 1 and tried_2 == 2 and all(e.get("done") is False for e in refused)
      and sd.state()["stood_down_at"] is None,
      "attempts %d then %d; done flags %r; latch %r"
      % (tried_1, tried_2, [e.get("done") for e in refused], sd.state()["stood_down_at"]))

# ── 6. a tab reporting again ends the episode - and does not start her ────────────────────────────
sup, sd, eng, log, opened = world()
sd.tick(SECS + 1, {"holder": "tab-a"}, now=10000.0)
was = dict(eng.__dict__)
sd.tick(None, {"holder": "tab-b"}, now=10050.0)              # a page is back
check("6. a tab reporting again ends the episode - and ENDING IT DOES NOT START HER. That is this file's rule "
      "from line 34: the operator presses Continue, having seen why she stopped",
      eng.run == "paused" and len(eng.pauses) == 1 and sd.state()["stood_down_at"] is None,
      "run=%r pauses=%d latch=%r" % (eng.run, len(eng.pauses), sd.state()["stood_down_at"]))

# ── 7. the window, second in the order and once per episode ───────────────────────────────────────
sup, sd, eng, log, opened = world()
sd.tick(SECS + 1, {"holder": "tab-a"}, now=11000.0)
check("7. the way comes off FIRST and no window is asked for yet: a window is a convenience, taking the way "
      "off is the safety action and it needs no browser",
      len(eng.pauses) == 1 and opened == [] and UIRETRY > SECS,
      "pauses=%d opened=%d (lost %.0f s, window %.0f s)" % (len(eng.pauses), len(opened), SECS, UIRETRY))
for t in range(0, 300, 10):
    sd.tick(UIRETRY + t, {"holder": "tab-a"}, now=11000.0 + UIRETRY + t)
check("7b. at SUPERVISOR_UI_RETRY_S it opens ONE fresh chart window - whose first beats take the post, so the "
      "guard runs again with no human there - and only one, however long the quiet goes on. On 2026-11-01 the "
      "machine was at 99.64% of its commit limit with three Edge processes just lost; spawning renderers in a "
      "loop would have been the worst thing this console could do",
      len(opened) == 1 and len(log.kinds("supervisor_window")) == 1
      and log.kinds("supervisor_window")[0].get("opened") is True,
      "%d opened over %d ticks; events %r" % (len(opened), len(range(0, 300, 10)), log.kinds("supervisor_window")))

sup, sd, eng, log, opened = world(opener=False)
sd.tick(UIRETRY + 1, {"holder": "tab-a"}, now=12000.0)
ev = log.kinds("supervisor_window")
check("7c. with no browser opened by this console (--browser none, a headless run, a suite) it says so and "
      "names the URL, rather than throwing or pretending",
      opened == [] and len(ev) == 1 and ev[0].get("opened") is False,
      "events=%r" % (ev,))

# ── 8. the vessel setting: validated at load, defaulted at read ───────────────────────────────────
restore_vessel()
d_secs, d_act = _C.supervisor_lost_setting()
check("8. the shipped hulls carry the setting and it reads back",
      d_secs > 0 and d_act == "pause", "%r" % ((d_secs, d_act),))

for bad, why in ((float("nan"), "a NaN"), (0, "zero"), (-5, "negative"), ("45", "a string"), (True, "a boolean")):
    world(planning={"supervisor_lost_s": bad})
    got = _C.supervisor_lost_setting()[0]
    check("8b. %s supervisor_lost_s reads as the default, not as a comparison that is false against every "
          "quiet time - a NaN there would silently never stand her down" % why,
          got == _C.SUPERVISOR_LOST_DEFAULT_S,
          "%r -> %r (default %r)" % (bad, got, _C.SUPERVISOR_LOST_DEFAULT_S))
    restore_vessel()

for bad in ("hold", "stop", "", "PAUSE "):
    world(planning={"supervisor_lost_action": bad})
    got = _C.supervisor_lost_setting()[1]
    check("8c. an unrecognized supervisor_lost_action %r reads as \"pause\" - an unknown word in a safety "
          "setting must never resolve as \"do nothing\"" % bad,
          got == "pause", "%r -> %r" % (bad, got))
    restore_vessel()

def refuses(planning):
    v = dict(_VESSEL0)
    pl = dict(v.get("planning") or {})
    pl.update(planning)
    v["planning"] = pl
    try:
        _C.validate_vessel(v, "test")
        return None
    except ValueError as e:
        return str(e)

check("8d. and a wrong one is REFUSED AT LOAD, in words, the way planning.overhead_clearance_m is - a safety "
      "input is refused, not read",
      refuses({"supervisor_lost_s": -1}) and refuses({"supervisor_lost_s": float("nan")})
      and refuses({"supervisor_lost_action": "hold"}) and refuses({"supervisor_lost_action": True})
      and refuses({"supervisor_lost_s": 45, "supervisor_lost_action": "none"}) is None,
      "nan: %r | hold: %r" % (refuses({"supervisor_lost_s": float("nan")}),
                              (refuses({"supervisor_lost_action": "hold"}) or "")[:90]))
check("8e. ... and the refusal of \"hold\" says why it is not offered, because it is the answer an operator "
      "would reach for first: with no page there is no certified clear disc, so a hold commands a direct drive",
      "certified" in (refuses({"supervisor_lost_action": "hold"}) or ""),
      (refuses({"supervisor_lost_action": "hold"}) or "")[-120:])
restore_vessel()

# ── 9. Engine.start's refusal, and the one thing that releases it ─────────────────────────────────
class StubLink:
    """Only what Engine.start and Engine.pause touch."""
    plan_staged = False
    plan_total = 3
    loaded_name = "survey"
    loaded_completion = "rth"

    def __init__(self):
        self.calls = []
        self.plan_points = [{"lat": 21.3 + i * 1e-4, "lon": -157.86} for i in range(3)]

    def start(self):
        self.calls.append("start")

    def pause(self):
        self.calls.append("pause")

    def stop(self):
        self.calls.append("stop")


def engine_paused_by_console():
    e = _C.Engine()
    e._link = StubLink()
    e.armed, e.plan_uploaded, e.run = True, True, "running"
    e.status = {"lat_deg": 21.3, "lon_deg": -157.86}
    e.pause("SUPERVISION LOST - the way is off and the plan is held.", supervisor_held=True)
    return e


def started(e, **kw):
    """Start her: None if the engine took it, else the refusal's words. A refusal where none is expected is a FAILED
    CHECK, said by name. Uncaught, it ended the suite at that line and left every check below it unasked."""
    try:
        e.start(**kw)
        return None
    except Exception as ex:                      # the engine's own refusal: the check that asked reports it
        return str(ex) or type(ex).__name__


e9 = engine_paused_by_console()
check("9. the console's stand-down LATCHES: run is paused, the latch is set, and the reason is the note a page "
      "catches on the first frame - not a second one",
      e9.run == "paused" and e9.supervisor_held is True and "SUPERVISION LOST" in e9.note
      and e9.supervisor_held_t is not None,
      "run=%r held=%r note=%r" % (e9.run, e9.supervisor_held, e9.note[:60]))

refusal = None
try:
    e9.start()
except Exception as ex:
    refusal = str(ex)
check("9b. a Start carrying no release is REFUSED while the latch is up - every automatic resume in the page "
      "is this same POST, so without this a page that comes back after a crash starts her on its first frame",
      refusal is not None and "STOOD DOWN" in refusal and e9.run == "paused"
      and "CONTINUE" in refusal.upper(),
      "refusal=%r" % ((refusal or "")[:110],))

no9c = started(e9, release=True)
check("9c. ... taken with the release, and the latch is then spent",
      no9c is None and e9.run == "running" and e9.supervisor_held is False and e9.supervisor_held_t is None,
      "run=%r held=%r refusal=%r" % (e9.run, e9.supervisor_held, (no9c or "")[:60]))

# ⚠ 9d IS THE GATE'S OWN KEY. A latch alone would have six other writers to audit - connect, disconnect,
# disarm, stop, estop and _link_lost all abandon the run - and a gate keyed on the flag refuses a Start the
# operator is entitled to the first one of them that was missed.
# (2027-01-01: the latch itself ends with the pause now - section 15 - so this holds by two belts. The gate's key
#  alone can no longer change a result: the latch is never up over a run that is not paused.)
e9b = engine_paused_by_console()
e9b.stop()
no9d = started(e9b)                              # no release: she is "stopped", not "paused"
check("9d. the gate is keyed on run == \"paused\", so every path that abandons the run already clears it: "
      "after a Stop an ordinary Start is taken with no release at all",
      no9d is None and e9b.run == "running", "run=%r after stop+start, refusal=%r" % (e9b.run, (no9d or "")[:60]))
e9b.pause()                                      # the operator's own pause, afterwards
no9e = started(e9b)
check("9e. ... and the latch was SPENT on the Start that got through, so the operator's next ordinary "
      "pause-and-continue is not refused by a flag left set",
      no9e is None and e9b.run == "running" and e9b.supervisor_held is False,
      "run=%r held=%r refusal=%r" % (e9b.run, e9b.supervisor_held, (no9e or "")[:60]))

e9c = engine_paused_by_console()
st = e9c.state()
check("10. the latch is PUBLISHED, because the server's standing note is deliberately not painted on the chart "
      "page - a stand-down whose only output was `note` leaves the operator looking at a paused boat with no "
      "reason given",
      isinstance(st.get("supervisor_held"), dict) and st["supervisor_held"].get("paused") is True
      and "SUPERVISION LOST" in (st["supervisor_held"].get("why") or ""),
      "supervisor_held=%r" % (st.get("supervisor_held"),))
started(e9c, release=True)
check("10b. ... and is None again once it is released, so the alert comes down by itself",
      e9c.state().get("supervisor_held") is None, "%r" % (e9c.state().get("supervisor_held"),))

# ── 11. the route a page loaded mid-run cannot name ───────────────────────────────────────────────
e11 = _C.Engine()
e11._link = StubLink()
e11.armed, e11.plan_uploaded, e11.run, e11.wp_total, e11.wp_index = True, True, "running", 3, 1
rr = e11.run_route()
check("11. the console serves the array her waypoint index counts into, which /api/mission does not: on the "
      "failing run the drawn mission held 451 waypoints while she flew a 388-waypoint way round a contact, so "
      "a page loaded mid-run could not place her at all",
      len(rr["route"]) == 3 and rr["wp_total"] == 3 and rr["wp_index"] == 1 and rr["staged"] is False
      and all(set(p) == {"lat", "lon"} for p in rr["route"]),
      "%r" % (rr,))

e11._link.plan_staged = True
check("11b. ... and says when a plan is STAGED, because a loaded-but-not-started plan is not what her index "
      "counts into",
      e11.run_route()["staged"] is True, "%r" % (e11.run_route()["staged"],))

e11._link = None
check("11c. ... and with no link at all it answers an empty route rather than a short one: a WRONG waypoint "
      "count is what the page's own length test exists to refuse",
      e11.run_route()["route"] == [], "%r" % (e11.run_route()["route"],))

check("11d. a link that cannot read its own plan back answers an empty list from the abstract base, so a new "
      "link class degrades to \"not available\" instead of crashing the endpoint",
      list(_C.VcuLink().plan_points) == [], "%r" % (list(_C.VcuLink().plan_points),))

# ── 12. the endpoint and the watch are actually WIRED (a source check: the above all drive objects) ──
_SRC = open(os.path.join(APP, "asv_console.py"), encoding="utf-8").read()
check("12. /api/run_route serves Engine.run_route, and the watch loop calls the stand-down - every check above "
      "drives the objects directly, so without this the whole thing could be unreachable and green",
      '"/api/run_route"' in _SRC and "ENGINE.run_route()" in _SRC
      and "STAND_DOWN.tick(self.quiet_s(), snap)" in _SRC
      and 'UI_REOPEN["open"] = lambda: opener.open(url, new=1)' in _SRC,
      "run_route endpoint %s, watch tick %s, opener %s"
      % ("/api/run_route" in _SRC, "STAND_DOWN.tick" in _SRC, 'UI_REOPEN["open"]' in _SRC))

# ── 13. A STEP OF THE WALL CLOCK (the review of 2026-11-29) ───────────────────────────────────────────
# Every age here was time.time(), and a wall clock steps (an NTP correction, a clock set by hand). Measured with the
# real watch thread: +60 s stood her down 8.1 s into a run while the tab beat every 2 s, and -300 s after the tab died
# left her running unwatched past 80 s. Both clocks are driven here, with the default `now` the console itself uses:
# the WALL clock is stepped, and the MONOTONIC one advances only by the time that really passes.
import time as _time  # noqa: E402
_wall0, _mono0 = _time.time, _time.monotonic
_off = {"wall": 0.0, "mono": 0.0}
_time.time = lambda: _wall0() + _off["wall"]
_time.monotonic = lambda: _mono0() + _off["mono"]
try:
    secs13, _ = _C.supervisor_lost_setting()
    sup, sd, eng, log, opened = world()
    sup.beat("tab-a")
    _off["mono"] += 1.0                             # one second passes ...
    _off["wall"] += 61.0                            # ... and the wall clock steps +60 s with it
    q_fwd = sup.quiet_s()
    sd.tick(q_fwd, sup.check_once())
    fwd = (q_fwd, len(eng.pauses))
    sup, sd, eng, log, opened = world()
    sup.beat("tab-b")                               # its last beat: the tab dies here
    _off["wall"] -= 300.0                           # the wall clock steps BACK 300 s ...
    _off["mono"] += secs13 + 1.0                    # ... and supervisor_lost_s and a second really pass
    _off["wall"] += secs13 + 1.0
    q_back = sup.quiet_s()
    sd.tick(q_back, sup.check_once())
    back = (q_back, len(eng.pauses))
finally:
    _time.time, _time.monotonic = _wall0, _mono0
check("13. a step of the WALL clock FORWARD between two beats stands nothing down - a tab is reporting (was: a +60 s "
      "step read as a minute unwatched and took the way off a supervised boat)",
      fwd == (None, 0), "quiet_s %r, pauses %d" % fwd)
check("13b. ... and a step BACK after the tab died does not hold the stand-down off: at supervisor_lost_s of real "
      "time she is stood down (was: a -300 s step left her running unwatched for minutes)",
      back[0] is not None and abs(back[0] - (secs13 + 1.0)) < 0.5 and back[1] == 1,
      "quiet_s %r after %.0f s, pauses %d" % (back[0], secs13 + 1.0, back[1]))
restore_vessel()

# ── 14. THE WORDS NAME THIS PC'S SLEEP WHEN ONE COVERS THE SILENCE (the plan of 2026-12-12, decision 3) ──────────────
# Supervision's ages are on the monotonic clock, which on Windows counts the time the PC sleeps: a sleep of
# supervisor_lost_s or more while she runs stands her down at the wake - rightly, since nothing supervised her while the
# console was not running - but the words blamed a browser tab ("No browser tab has supervised for 66 s") that nobody
# had closed. Now, where this PC's watch (HostWatch, tests/host_watch.py) saw a gap that began after the last beat and
# was long enough that the silence without it would not have reached the limit, the words say what happened. Driven
# with a REAL HostWatch on fake clocks, so the stand-down's `now` and the watch's own clock are checked together.
class PcClocks:
    """This PC's clocks, faked (tests/host_watch.py has the full set): `count` counts the time asleep, `awake` does
    not, `wall` is the wall clock and `mono` the console's monotonic clock - the stand-down's `now`."""

    def __init__(self, t=5000.0, wall=1797163784.0):
        self.count = self.awake = self.mono = t
        self.wall = wall

    def run(self, s):
        self.count += s
        self.awake += s
        self.mono += s
        self.wall += s

    def asleep(self, s):
        """The PC asleep for s seconds - numbers moved, nothing slept."""
        self.count += s
        self.mono += s
        self.wall += s


def stand_down_words(asleep_s, quiet_before_s=5.0, how="suspend", watch=True, record=True):
    """The stand-down's reason after `quiet_before_s` of silence with the console running, then `asleep_s` with it not
    running (the PC asleep, or the console stalled), then the first tick - after the watch's pass (`record`) or before
    it. (why, quiet_s, the gap's wall-clock ends)."""
    restore_vessel()
    sup, sd, eng, log, opened = world()
    ck = PcClocks()
    w = _C.HostWatch(calls={"clock": lambda: (ck.count, ck.awake), "pair": True, "power": None, "settings": None,
                            "set_state": None},
                     state_fn=lambda: {"run": "running", "armed": True, "estop": False, "behavior": "survey"},
                     log_fn=lambda: None, say_fn=lambda m, e=True: None, wall_fn=lambda: ck.wall,
                     mono_fn=lambda: ck.mono)
    w.pass_once()
    beat_at = ck.mono                            # a tab's last beat
    for _ in range(int(quiet_before_s)):         # the watch passes once a second while the console runs (a longer
        ck.run(1.0)                              # step between two passes is a stall, and it would say so)
        w.pass_once()
    ends = [ck.wall]
    if how == "suspend":
        ck.run(0.5)
        ck.asleep(asleep_s)
        ck.run(0.5)
    else:                                        # the console stalled: the PC awake, this process not running
        ck.run(asleep_s + 1.0)
    ends.append(ck.wall)
    if record:
        w.pass_once()
    _C.HOST = w if watch else None
    try:
        quiet = ck.mono - beat_at
        sd.tick(quiet, {"holder": "tab-a"}, now=ck.mono)
    finally:
        _C.HOST = None
    return (eng.pauses[0]["why"] if eng.pauses else None), quiet, ends


def hms(t):
    return _time.strftime("%H:%M:%S", _time.localtime(t))


OLD_WORDS = ("SUPERVISION LOST - the way is off and the plan is held. No browser tab has supervised for %.0f s, so no "
             "clearance guard or speed governor has been running. Press Continue when a chart window is back and you "
             "have looked at the water.")

why14, q14, ends14 = stand_down_words(60.0)
check("14. a 60 s sleep of this PC covering the silence: she is still stood down at the wake, and the words NAME THE "
      "SLEEP - how long, from when to when, the console not running - instead of blaming a browser tab",
      why14 is not None and why14.startswith("SUPERVISION LOST - the way is off and the plan is held. THIS PC WAS ASLEEP "
                                             "for 1 min 0 s (%s to %s) and the console did not run: no browser tab "
                                             "has supervised for %.0f s, so no clearance guard"
                                             % (hms(ends14[0]), hms(ends14[1]), q14)),
      why14)
why14b, q14b, _ = stand_down_words(60.0, record=False)
check("14b. ... named too when the stand-down ticks first after the wake, before the watch has passed over the gap "
      "(measured live from the clocks)",
      why14b is not None and "THIS PC WAS ASLEEP for 1 min 0 s" in why14b, why14b)
why14c, q14c, _ = stand_down_words(3.0, quiet_before_s=50.0)
check("14c. a sleep too short to have made the difference - the silence had reached the limit without it - keeps the "
      "old words: it is not the reason no tab supervised her",
      why14c == OLD_WORDS % q14c, why14c)
why14d, q14d, _ = stand_down_words(60.0, watch=False)
why14d2, q14d2, _ = stand_down_words(0.0, quiet_before_s=50.0)
check("14d. no watch (HOST None), or a watch that saw no gap: the old words, exactly",
      why14d == OLD_WORDS % q14d and why14d2 == OLD_WORDS % q14d2, "%r | %r" % (why14d, why14d2))
why14e, q14e, ends14e = stand_down_words(50.0, how="stall")
check("14e. a STALL of the console (the PC awake, the clocks agreeing) is named as that, not as a sleep",
      why14e is not None and ("THE CONSOLE STALLED for 50 s (%s to %s): no browser tab has supervised for %.0f s"
                              % (hms(ends14e[0]), hms(ends14e[1]), q14e)) in why14e
      and "ASLEEP" not in why14e, why14e)
restore_vessel()

# ── 15. THE LATCH ENDS WITH THE PAUSE IT IS ABOUT (2027-01-01) ──────────────────────────────────────
# A Start alone used to clear the latch. So a Stop, an E-STOP, a disarm, a Reset, a lost link and a new route each left
# it standing over a run that was gone: the frame kept `supervisor_held`, and the page put SUPERVISION LOST back on
# every frame, over whatever else it had to say, until the next Start (seen on a live page, 2026-12-29). `run`'s setter
# ends it now: the run becoming anything but "paused" ends the latch, whoever made it so. Each command is still driven
# for itself here, because a path that went round the setter would leave the rule standing and break only here.
# The real simulator under the real telemetry loop is tests/run_link_control.py's (15c2, 15c3, 18b-18d): a stand-down
# and its release landing between a frame's read and its use, a Stop, the vessel's own E-STOP read off a frame, and
# a Reset.
import re as _re              # noqa: E402
import shutil as _shutil      # noqa: E402
import tempfile as _tempfile  # noqa: E402


class FullLink(StubLink):
    """What the commands that take a run away touch, beside StubLink's three."""
    speed_key = "survey"
    refuse_start = False

    def start(self):
        if self.refuse_start:
            raise _C.VcuProtocolError("the link did not take the start")
        super().start()

    def estop(self, on):
        self.calls.append("estop %s" % bool(on))

    def set_neutral(self):
        self.calls.append("neutral")

    def close(self):
        self.calls.append("close")

    def upload_plan(self, route, *a, **kw):
        self.calls.append("upload")
        self.plan_points = [dict(p) for p in route]
        self.plan_total = len(route)
        self.loaded_name = kw.get("name") or "goto"
        self.loaded_completion = kw.get("completion") or "loiter"


WHY15 = "SUPERVISION LOST - the way is off and the plan is held."


def stood_down(link=None):
    """A real Engine, armed and running a plan, that this console has just stood down."""
    e = _C.Engine()
    e._link = link or FullLink()
    e.armed, e.plan_uploaded, e.run = True, True, "running"
    e.status = {"lat_deg": 21.3, "lon_deg": -157.86}
    e.pause(WHY15, supervisor_held=True)
    return e


def latch(e):
    """The latch as the engine holds it, and as the frame carries it to the page."""
    return (e.supervisor_held, e.state().get("supervisor_held") is not None)


UP, GONE = (True, True), (False, False)
STATE15 = _tempfile.mkdtemp(prefix="asv_standdown_")
try:
    # a Go-To and a Hold read the plan's settings: from a folder of this suite's own, never the operator's plan
    _C.use_state_dir(STATE15)

    e = stood_down()
    kept = [latch(e)]
    e.run = "paused"                                  # what the telemetry loop writes on every frame a paused vessel sends
    kept.append(latch(e))
    e.pause()                                         # the operator's own Pause, pressed over it
    kept.append(latch(e))
    e.set_armed(True)
    kept.append(latch(e))
    e.set_estop(False)                                # an E-STOP RELEASE changes no run
    kept.append(latch(e))
    refused15 = None
    try:
        e.start()
    except Exception as ex:
        refused15 = str(ex)
    kept.append(latch(e))
    check("15. WHAT KEEPS IT: the run staying paused. The loop's own write of \"paused\", the operator's Pause pressed "
          "over it, an ARM, an E-STOP release and a Start refused for want of the release all leave the latch up and "
          "on the frame",
          kept == [UP] * 6 and e.run == "paused" and refused15 is not None and "STOOD DOWN" in refused15,
          "latch after each %r, run %r, refusal %r" % (kept, e.run, (refused15 or "")[:40]))

    e = stood_down()
    e.stop()
    check("15b. a STOP ends it: the run is aborted, so there is no pause left to hold (it stood until the next Start, "
          "and the page put SUPERVISION LOST back on every frame)",
          latch(e) == GONE and e.run == "stopped", "latch %r, run %r" % (latch(e), e.run))

    e = stood_down()
    e.set_estop(True)
    check("15c. an E-STOP ends it", latch(e) == GONE and e.run == "idle" and e.estop is True,
          "latch %r, run %r" % (latch(e), e.run))

    e = stood_down()
    e.set_armed(False)
    check("15d. a DISARM ends it", latch(e) == GONE and e.run == "idle" and e.armed is False,
          "latch %r, run %r" % (latch(e), e.run))

    e = stood_down()
    e.disconnect()
    check("15e. a DISCONNECT ends it (a Reset, a Spawn, a port switch and a vessel switch each begin with one)",
          latch(e) == GONE and e.run == "idle", "latch %r, run %r" % (latch(e), e.run))

    e = stood_down()
    with e._lock:                                     # as the telemetry loop calls it
        e._frames_seen = True
        e._link_lost(e._link)
    lost_seen = (latch(e), e.run)
    e = stood_down()
    with e._lock:
        e._frames_seen = False
        e._link_lost(e._link)
    lost_never = (latch(e), e.run)
    check("15f. a LOST LINK ends it, whether the vessel had been heard from (stopped) or never was (idle)",
          lost_seen == (GONE, "stopped") and lost_never == (GONE, "idle"), "%r | %r" % (lost_seen, lost_never))

    def rth15(x):
        x.home = {"lat": 21.30, "lon": -157.87}
        x.return_home()

    routes = {}
    for name15, order in (("go_to", lambda x: x.go_to(21.31, -157.86)),
                          ("return_home", rth15),
                          ("hold", lambda x: x.hold()),
                          ("transit", lambda x: x.transit([{"lat": 21.31, "lon": -157.86}, {"lat": 21.32, "lon": -157.86}])),
                          ("escape", lambda x: x.escape(21.305, -157.86))):
        e = stood_down()
        seq0 = e.run_seq
        order(e)
        routes[name15] = (latch(e), e.run, e.run_seq - seq0)
    check("15g. a NEW ROUTE ends it - a Go-To, an RTH, a Hold, a Transit and the guard's own escape each replace the "
          "run that was held, and each is a new motion (run_seq + 1), which is how the page tells it from a Continue",
          sorted(routes) == ["escape", "go_to", "hold", "return_home", "transit"]
          and all(v == (GONE, "running", 1) for v in routes.values()), "%r" % (routes,))

    e = stood_down()
    e.stop()
    e.pause()                                         # an ordinary Pause, after the stand-down ended
    after_stop = latch(e)
    no_stop = started(e)                              # no release
    e2 = stood_down()
    e2.go_to(21.31, -157.86)
    e2.pause()
    after_route = latch(e2)
    no_route = started(e2)
    check("15h. AND A PAUSE THAT FOLLOWS IS AN ORDINARY PAUSE: after a Stop or a Go-To ended the stand-down, a Pause "
          "raises no SUPERVISION LOST and the Start after it needs no release",
          after_stop == GONE and no_stop is None and e.run == "running"
          and after_route == GONE and no_route is None and e2.run == "running",
          "after a Stop %r, then refusal %r, run %r; after a Go-To %r, then refusal %r, run %r"
          % (after_stop, (no_stop or "")[:40], e.run, after_route, (no_route or "")[:40], e2.run))

    lk = FullLink()
    lk.refuse_start = True
    e = stood_down(lk)
    err15 = None
    try:
        e.start(release=True)
    except Exception as ex:
        err15 = str(ex)
    mid15 = (latch(e), e.run)
    lk.refuse_start = False
    taken15 = started(e, release=True)
    check("15i. A RELEASED START THE LINK REFUSES SPENDS NOTHING: she is still paused, so the latch still holds the "
          "pause (it was cleared before the link was asked); the Start the link takes is the one that ends it",
          err15 is not None and mid15 == (UP, "paused") and taken15 is None and latch(e) == GONE and e.run == "running",
          "refused %r, then %r; after the Start taken: refusal %r, latch %r, run %r"
          % ((err15 or "")[:40], mid15, (taken15 or "")[:40], latch(e), e.run))

    e = stood_down()
    blk15 = e.state()["supervisor_held"]
    whole = (isinstance(blk15, dict) and set(blk15) == {"t", "why", "paused"} and isinstance(blk15["t"], float)
             and blk15["why"] == WHY15 and blk15["paused"] is True
             and e.supervisor_held_t == blk15["t"] and e.supervisor_held_why == WHY15)
    e.stop()
    check("15j. THE FRAME CARRIES IT WHOLE OR NOT AT ALL: when, why and paused together while it stands, and once it "
          "has ended no time and no reason are left behind",
          whole and e.state()["supervisor_held"] is None and e.supervisor_held_t is None and e.supervisor_held_why == "",
          "block %r; after: t %r, why %r" % (blk15, e.supervisor_held_t, e.supervisor_held_why))

    writes_run = _re.findall(r"^.*\b_run_state\s*=[^=].*$", _SRC, _re.M)
    writes_hold = _re.findall(r"^.*\b_sup_hold\s*=[^=].*$", _SRC, _re.M)
    check("15k. THE RULE IS `run`'s OWN: nothing writes the run behind its setter (the class's start value and the "
          "setter are the two writers), and the latch is set in pause() alone",
          len(writes_run) == 2 and sum("self._run_state = value" in w for w in writes_run) == 1
          and sorted(w.split("=", 1)[1].split("#")[0].strip() for w in writes_hold)
          == ['(time.time(), why or "")', "None", "None", "None"],
          "writes of _run_state %d, of _sup_hold %r" % (len(writes_run), [w.strip()[:60] for w in writes_hold]))
finally:
    _shutil.rmtree(STATE15, ignore_errors=True)

print("")
print(("%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails else "all checks passed (%d)" % ran)
sys.exit(1 if fails else 0)
