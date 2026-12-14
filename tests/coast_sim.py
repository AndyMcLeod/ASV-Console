#!/usr/bin/env python3
"""tests/coast_sim.py - the hull actually coasts, and the coast actually ends.

The vessel half of the drift-in (the model and the release solve are tests/coast.js). Andy,
2026-09-03, after the boat hit a pier on an approach for the second time: *"Its ok to come in
at idle with the prop stopped, but it take calculation to do it."*

WHAT THIS GUARDS, and each of these is a way to get it wrong that would look fine:

  * THE WAY MUST COME OFF UNDER DRAG, NOT UNDER THE ENGINE RAMP. SimVcu's ordinary speed
    change is a flat 1.5 kn/s down, and up the hull's own maneuvering.speedup (1.5 kn/s, not
    measured, in every shipped file; checks 19-19f) - that is what an engine does to a speed change - except a
    commanded CUT on a hull with a measured slow-down, which is flown in gear (checks 10-15,
    2026-10-03). A coast is the absence of a commanded speed and the hull
    decides: dv = -(v²/Lc) dt. The two are distinguishable and check 2 is the discrimination:
    under drag the distance to HALVE speed is Lc·ln2 from any release speed, while a constant
    deceleration scales it as v0², so halving from 14 kn would cost four times halving from 7.

  * THE COAST MUST END. Quadratic drag only asymptotes - the way never reaches zero - so a
    coast with no speed floor leaves a boat that stopped short of its berth gliding for ever,
    never arriving, never holding, with the prop off. This was a real defect in the first cut
    of this feature, found by driving it rather than by reading it (check 3).

  * A HULL WITH NO COAST DATUM MUST NOT COAST. Lc cannot be derived from anything the vessel
    files already hold: it needs mass, which is absent from two of the three shipped hulls
    entirely and present in the DriX's only as prose inside a `notes` string. The leeway
    constants are no substitute - HULL_CD and HULL_A_LAT are LATERAL, and pressed into
    service fore-and-aft they give this hull a 1.6 m stopping distance, out by fifteen times.
    So the absence of the datum is the honest degrade, and check 4 pins it.

    python tests/coast_sim.py     # exit 0 = pass, 1 = fail   (stdlib only)

PROVEN BY MUTATION - mutations RUN, and the checks each turned red:
    the decay replaced by the engine ramp                       -> 2
    the speed floor removed (the boat glides for ever)          -> 3
    COAST_LENGTH_M defaulted instead of None for a bare hull    -> 4
    `drifting` dropped from telemetry                           -> 5
    upload_plan does not clear _coasting on a fresh plan        -> 6
    coast_from_m validation dropped (a 500 instead of a 409)    -> 8
and THE ARRIVAL's (2026-10-08), each in a scratch copy of the tree:
    the latch on the last leg only                              -> 16, 16c
    the walking-pace cap kept while she holds                   -> 17
    the cap never above a walking pace (a head set)             -> 17b
    the armed range not published                               -> 16b, 7c
    a transit that drops coast_from_m                           -> 7c
and THE SET ACROSS HER's (2026-11-29, checks 17c-17j), 23 mutants in a scratch COPY of the tree with its own copy of
this suite (APP here is this file's own folder: a sidecar console beside the real one would never be loaded), run -B,
a control first - each killed by a named check, none by a crash:
    the rule it replaced (the set against her, on the waypoint's bearing)   -> 17c, 17d, 17e, 17g, 17i
    the triangle never asked: a walking pace flat, whatever the set         -> 17b-17j
    asked of the waypoint's bearing; of her heading                         -> 17g; 17c, 17d, 17e, 17g
    no margin; twice the margin                                             -> 17b, 17d, 17f-17h, 17j; 17c, 17d, 17f, 17g, 17j
    no walking-pace floor under the triangle                                -> 6b, 17f, 17j
    the cap never applied (the plan speed back)                             -> 3b, 3c, 16c, 17c-17g, 17i, 17j
    the set's east and north the wrong way round                            -> 17b-17j
    the triangle asked of a paused boat, which steers no course             -> 17h
    the triangle kept on the tick she arrives                               -> 17f
    the cap's top her LOW, not her top                                      -> 17f
    the set read as it stood last tick (no low-pass, or one of a tick)      -> 17i
    the low-passed set kept but never read; never moved from its first      -> 17i
    the low-passed set not begun afresh when a coast is spent               -> 17j
and the review of 2026-11-29: stop() keeping the spent cap (or the coast) again, or not giving back the plan's
own arming range -> 6d3 (the shipped code fails it: 1.00 kn of 7.0, armed None).
    and in sog_hold_kn itself: the crab's stop dropped, or at 1.0 not 0.9   -> 17e
        a set astern raising the triangle                                   -> 17e, 17f
        the set across her dropped; its sign turned                         -> 17d, 17g; 17c, 17d, 17e
        the set down her course with the wrong sign                         -> 17b, 17d-17h, 17j
17f, 17h and 17j PASS on the rule this replaced, and must: they are what was not to move.
and THE SPEED-UP IS THE HULL'S OWN (2026-12-13, checks 19-19f; maneuvering.speedup), 33 mutants in a scratch copy of
the tree with its own copy of this suite (and of tests/corner_slow.js), each killed by a named check:
    the sim gains at the core's 1.5 whatever the file; the tick not handed UP_LAW   -> 19b, 19c; 19b
    UP_LAW not re-derived on a vessel switch (the HULL_A_LAT trap)                  -> 19b, 19c, 19f
    no range on ramp_kn_s; ramp_kn_s not required                                   -> 19, 19e; 19 (and speed_knots 11)
    top_kn only above 0; no margin; not asked finite first                          -> 19, 19e; 19, 19e; 19
    measured not required; any integer taken as measured                            -> 19, 19e; 19
    no guard at her top; the guard letting her top through to atanh(1.0)            -> 19c; 19c
    the tail not caught at the order; a different tail law (exponential)            -> 19c; 19c
    the slow-down taking the speed-up's figure                                      -> 19b, 19c
    apply_vessel dropping top_kn; coercing text; a ramp or a top of 0 a law         -> 19c, 19f; 19f; 19f; 19f
    the picker silent; saying it every ask; not again once mended; offering it      -> 19d, 19e; 19d; 19d; 19d
    the page: its gain at the core's ramp; its slow-down at the speed-up's figure   -> 19c (and corner_slow 28e)
    the page: upLaw on no block; coercing; no guard at her top (atanh past 1 is    -> 19f; 19f; 19c
      NaN, which reaches here as null - 19c asks every value be a finite number)
    the page: the order not caught; another tail law; top_kn dropped; ramp 0 a law -> 19c; 19c; 19c, 19f; 19f
    one word of the measured refusal changed                                        -> 19e (the one check of the words)
⚠ EVERY CHECK BUT 17i IS IN A STREAM, and a stream cannot show what 17i holds: a stream sets her the same whichever
way she points, and the hunting it guards needs a set that depends on her heading - the wind's leeway.

⚠ THIS SUITE'S check() TAKES A VALUE, not a thunk - the shape hold_station.py and currents.py
use. A lambda passed as `cond` is an object and always truthy. tests/coast.js is the other
shape and DOES call its condition. Know which harness you are in.
"""

import importlib.util as _ilu
import json
import math
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request


def _crash_report(_t, _e, _tb):
    import traceback
    sys.stdout.write("  FAIL 0. the suite itself CRASHED before finishing - %s: %s\n" % (_t.__name__, _e))
    sys.stdout.write("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    sys.stdout.write("\n1 CHECK(S) FAILED (crashed before finishing)\n")
    sys.stdout.flush()


sys.excepthook = _crash_report

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
# ⚠ THE REPO ROOT MUST GO ON THE PATH BEFORE asv_console IS EXECUTED, AND THE FAILURE IS
# SPECTACULARLY CONFUSING WITHOUT IT. Python puts the running script's own directory first on
# sys.path, so a suite living in tests/ that loads asv_console.py gives it a tests/ that
# shadows the repo root - and asv_console.py line 66 does `import currents`. That resolves to
# tests/currents.py, which is a SUITE: it runs its own nineteen checks and calls sys.exit(0).
# The symptom is this file printing another file's output and exiting 0 without running one
# of its own checks. tests/hold_station.py and tests/currents.py both carry this same insert.
sys.path.insert(0, APP)
fails = 0


def check(name, cond, detail=""):
    global fails
    print(("  ok   " if cond else "  FAIL ") + name + ("   [" + detail + "]" if detail else ""))
    if not cond:
        fails += 1


_spec = _ilu.spec_from_file_location("sim_under_test", os.path.join(APP, "asv_console.py"))
_C = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_C)


class _FakeCurrents:
    def __init__(self, kn=0.0, set_deg=0.0):
        self.kn, self.set_deg = kn, set_deg

    def snapshot(self):
        return {"ok": True, "speed_kn": self.kn, "set_deg": self.set_deg, "source": "test"}

    def field_at(self, *a):          # the sim asks for the stream at her position every tick (2026-10-07): uniform here
        return (self.kn, self.set_deg)

    def update_position(self, *a):
        pass

    # apply_vessel() ends by applying the PORT, which pushes the regional model at the
    # currents monitor - so a stand-in has to answer that too or the vessel switch throws.
    def set_ofs(self, *a):
        pass


print("The hull coasts, and the coast ends:")

_C.apply_vessel(_C.load_vessel("drix08"))
LC = _C.COAST_LENGTH_M
check("1. the DriX's coast length comes off its own headreach datum - MEASURED from her logs 2026-10-03, 40.3 m "
      "between 6 and 2 kn - not off the leeway constants (which would give this hull a 1.6 m stopping distance)",
      LC is not None and abs(LC - 40.3 / math.log(3.0)) < 1e-6,
      "Lc = %.2f m from 40.3 m between 6 and 2 kn" % (LC or 0))


def rundown(v0_kn, to_kn, coast=True):
    """Distance made good shedding way from v0 to `to_kn`, in slack water."""
    _C.CURRENTS = _FakeCurrents()
    v = _C.SimVcu(44.906, -66.983)
    v._running, v._estop, v._paused = True, False, False
    v.sog_kn, v._coasting = v0_kn, coast
    d = 0.0
    for _ in range(40000):
        p = (v.lat, v.lon)
        v.tick(0.25)
        d += _C.range_bearing(p[0], p[1], v.lat, v.lon)[0]
        if v.sog_kn <= to_kn:
            break
    return d


# ⚠ THE DISCRIMINATION. Under drag the halving distance has no memory of the release speed;
# under the engine's flat ramp it would go as v0².
halves = [rundown(v0, v0 / 2.0) for v0 in (14.0, 7.0, 4.0)]
want = LC * math.log(2)
check("2. the way comes off under DRAG, not under the engine ramp: the distance to halve "
      "speed is Lc·ln2 from 14, 7 and 4 kn alike, where a ramp would scale it as v0²",
      max(halves) - min(halves) < 2.0 and abs(sum(halves) / 3 - want) < 2.0,
      "%.1f / %.1f / %.1f m against Lc·ln2 = %.1f (a ramp: 4x from 14 kn vs 7)"
      % (halves[0], halves[1], halves[2], want))


def coast_to_rest(coast_from_m=60.0, set_kn=0.0):
    """Drive a real approach to a berth 140 m off and report what arrives."""
    _C.CURRENTS = _FakeCurrents(set_kn, 340.0)
    H = {"lat": 44.906595, "lon": -66.983369}
    st = _C.dest_point(H["lat"], H["lon"], 180.0, 140.0)
    v = _C.SimVcu(st[0], st[1])
    v.heading = 0.0
    v.upload_plan([H], 2.0, "low", 1.0, completion="loiter",
                  hold_clear_m=8.0, coast_from_m=coast_from_m)
    v.start()
    v.sog_kn = 4.0
    closest, at_closest, saw_drift, ended = 1e9, None, False, False
    tel = None
    for _ in range(8000):
        tel = v.tick(0.25)
        r = _C.range_bearing(v.lat, v.lon, H["lat"], H["lon"])[0]
        if tel["drifting"]:
            saw_drift = True
        elif saw_drift:
            ended = True
        if r < closest:
            closest, at_closest = r, tel["sog_kn"]
        if tel["holding"] and r < 3.0:
            break
    return {"closest": closest, "kn": at_closest, "drifted": saw_drift,
            "ended": ended, "tel": tel}


# ⚠ CHECK 3 IS A REAL DEFECT THIS SUITE CAUGHT. The first cut had no speed floor, so a boat
# that stopped short of its berth coasted for ever: never arriving, never holding, prop off.
r = coast_to_rest()
check("3. THE COAST ENDS. Quadratic drag only asymptotes, so without a speed floor a boat "
      "that stops short glides for ever - never arriving, never holding, prop off",
      r["drifted"] and r["ended"] and r["tel"]["holding"],
      "coasted, handed back to power at %.1f kn, then arrived and held" % _C.COAST_END_KN)

check("3b. ... and she arrives GENTLY, which is the whole point",
      r["closest"] < 3.0 and r["kn"] is not None and r["kn"] < 1.6,
      "closest %.2f m at %.2f kn (%.0f J on a 1,380 kg hull)"
      % (r["closest"], r["kn"], 0.5 * 1380 * (r["kn"] * 0.514444) ** 2))

powered = coast_to_rest(coast_from_m=None)
check("3c. ... where powering the same approach arrives with way still on - the measured "
      "difference this maneuver exists for",
      powered["kn"] > 3.0 and r["kn"] < powered["kn"] / 2.5,
      "powered %.2f kn (%.0f J) vs drift-in %.2f kn (%.0f J): a %.0fx cut in arrival energy"
      % (powered["kn"], 0.5 * 1380 * (powered["kn"] * 0.514444) ** 2,
         r["kn"], 0.5 * 1380 * (r["kn"] * 0.514444) ** 2,
         (powered["kn"] / max(0.01, r["kn"])) ** 2))

# 4. A hull with no datum does not coast, however loudly it is asked to.
_C.apply_vessel(_C.load_vessel("zboat_1800hs"))
check("4. a vessel with no coast datum does not coast AT ALL, even when a release range is "
      "commanded - the honest degrade, and the default for two of the three shipped hulls",
      _C.COAST_LENGTH_M is None and coast_to_rest(coast_from_m=60.0)["drifted"] is False,
      "no mass in any form, and the lateral leeway constants are not a substitute")
_C.apply_vessel(_C.load_vessel("drix08"))

# 5. The card branch that had no producer for as long as it existed.
check("5. the vessel publishes `drifting` - the mission card has had a branch for "
      "'propulsion off, drifting with the environment' since long before anything set it",
      r["drifted"] and isinstance(r["tel"].get("drifting"), bool)
      and r["tel"].get("coast_length_m") is not None,
      "coast_length_m=%s on the telemetry" % r["tel"].get("coast_length_m"))

# 6. A fresh plan is never mid-coast.
v = _C.SimVcu(44.906, -66.983)
v._coasting = True
v.upload_plan([{"lat": 44.9066, "lon": -66.9834}], 2.0, "low", 1.0, completion="loiter")
check("6. a fresh plan is never mid-coast, and one with no coast_from_m powers in exactly "
      "as it did before this feature existed",
      v._coasting is False and v._coast_from_m is None,
      "None is today's behavior, byte for byte")


# --- 6b-6e: THE RELEASE IS ONE-SHOT, AND A START IS NEVER MID-COAST ------------------ #
#
# ⚠⚠ THE COAST USED TO RE-ARM ITSELF ON EVERY TICK, and the boat never got its power back.
# `_coasting` was the only thing guarding the latch, and the exit cleared `_coasting` while
# `_coast_from_m` stayed set and the boat was still inside it on the last leg - so the exit
# un-latched and the next tick re-latched, for ever. Every one of those frames published
# `drifting: False` and `speed_target_kn` at the plan speed, so the card read "under power"
# with the DRIFT branch dark while the model had the prop off.
#
# ⚠ AND IT WAS REACHABLE FROM THE FRONT PANEL. pause(), stop() and estop() all set
# `sog_kn = 0.0` and none cleared `_coasting`, so a coast interrupted and resumed came back
# with the way already off - and a boat already AT zero satisfies the coast's own
# below-COAST_END_KN exit, re-latches, and NEVER MOVES AGAIN. Measured before the fix:
# 0.0 m made good in 120 s with `running: True`, the console showing a run under way.
#
# 6e is the acceptance case and it is why the other three are not satisfied by deleting the
# feature: the coast must still HAPPEN.
def _drift_in_leg(coast_from_m=140.0, dist_m=400.0):
    """A single long leg with a drift-in armed, run up to speed and into the coast."""
    _C.CURRENTS = _FakeCurrents()
    v = _C.SimVcu(43.07, -70.71)
    end = _C.dest_point(v.lat, v.lon, 0.0, dist_m)
    v.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, "survey", 2.0,
                  completion="loiter", coast_from_m=coast_from_m)
    v.start()
    for _ in range(240):                      # 60 s: up to speed and closing
        v.tick(0.25)
    for _ in range(4000):
        v.tick(0.25)
        if v._coasting:
            break
    return v, end


def _made_good(v, end, secs=120.0):
    d0 = _C.range_bearing(v.lat, v.lon, end[0], end[1])[0]
    for _ in range(int(secs / 0.25)):
        v.tick(0.25)
    return d0 - _C.range_bearing(v.lat, v.lon, end[0], end[1])[0]


v, end = _drift_in_leg()
entered = v._coasting
rel_at = None
for _ in range(4000):                       # run to the release
    v.tick(0.25)
    if not v._coasting:
        rel_at = (_C.range_bearing(v.lat, v.lon, end[0], end[1])[0], v.sog_kn)
        break
held = []
r_before = _C.range_bearing(v.lat, v.lon, end[0], end[1])[0]
for _ in range(120):                        # 30 s after the release
    v.tick(0.25)
    held.append(v.sog_kn)
r_after = _C.range_bearing(v.lat, v.lon, end[0], end[1])[0]
# ⚠ THE DISCRIMINATION IS THAT THE WAY STOPS COMING OFF. Under the re-arm bug the boat went
# on DECAYING below the release speed while `drifting` published False - powered control had
# the helm on paper and the hull had it in fact. Under powered control at the spent-coast cap
# she HOLDS the release speed and closes the range; she neither decays nor gets the plan
# speed back. A check that only asked "is _coasting False" cannot tell those apart.
check("6b. the coast RELEASES to POWERED control - the way stops coming off, and she closes "
      "the remaining range instead of decaying through it",
      rel_at is not None and held and min(held) >= _C.COAST_END_KN * 0.9
      and (r_before - r_after) > 5.0,
      ("released %.1f m out at %.2f kn; over the next 30 s the speed held %.2f-%.2f kn and "
       "the range closed %.1f m" % (rel_at[0], rel_at[1], min(held), max(held), r_before - r_after))
      if rel_at else "never released: %.3f kn, coasting=%s" % (v.sog_kn, v._coasting))
check("6c. ... and the release DISARMS the range, so the latch cannot re-take it next tick",
      v._coast_from_m is None,
      "armed range after release: %s (a live one re-latches on the very next tick)"
      % (v._coast_from_m,))

v, end = _drift_in_leg()
v.pause()
v.start()
moved = _made_good(v, end)
check("6d. a coast PAUSED and resumed is not still a coast - the boat moves again",
      not v._coasting and moved > 5.0,
      "made good %.1f m in 120 s (0.0 m was the defect), coasting=%s" % (moved, v._coasting))

v, end = _drift_in_leg()
v.stop()
v.start()
moved_s = _made_good(v, end)
check("6d2. ... and the same after a STOP, which is the other way to reach it",
      moved_s > 5.0, "made good %.1f m in 120 s" % moved_s)


# ⚠ 6d3 - STOP SENDS HER BACK TO THE PLAN'S FIRST WAYPOINT, AND THE SPENT CAP DOES NOT GO WITH HER (the review of
# 2026-11-29). The cap is the last approach's; it outlived Stop, and a three-waypoint plan whose drift-in was spent -
# or stopped during it - was flown again from waypoint 0 at walking pace (1.00 kn on a 7 kn order). 6d2's one-leg plan
# could not see it: its first waypoint IS its end, inside the arming range, where creeping in at the cap is right.
def _three_wp(stop_when):
    _C.CURRENTS = _FakeCurrents()
    v = _C.SimVcu(43.07, -70.71)
    wps = [_C.dest_point(v.lat, v.lon, 0.0, d) for d in (300.0, 600.0, 900.0)]
    v.upload_plan([{"lat": a, "lon": b} for a, b in wps], 5.0, "survey", 2.0, completion="loiter", coast_from_m=140.0)
    v.start()
    for _ in range(8000):
        v.tick(0.25)
        if stop_when(v):
            break
    at = (v._coasting, v._coast_spent)
    v.stop()
    v.start()
    for _ in range(480):                      # 2 min under way again
        v.tick(0.25)
    return at, v


want_kn = _C.SPEED_KN["survey"]
got3 = [(_three_wp(lambda v: v._coast_spent)), (_three_wp(lambda v: v._coasting))]
check("6d3. a plan of three waypoints, its drift-in SPENT - or stopped DURING it - then Stop and Start: she flies back "
      "to waypoint 0 at the plan's speed, the drift-in armed again at the plan's own range (was 1.00 kn, the spent cap)",
      all(at[0] or at[1] for at, _ in got3)
      and all(v.sog_kn >= 0.9 * want_kn and not v._coast_spent and v._coast_from_m == 140.0 and v._wp_index == 0
              for _, v in got3),
      "; ".join("stopped coasting=%s spent=%s -> %.2f kn of %.1f, spent=%s, armed=%s, wp %d"
                % (at[0], at[1], v.sog_kn, want_kn, v._coast_spent, v._coast_from_m, v._wp_index) for at, v in got3))

check("6e. ACCEPTANCE: the drift-in still HAPPENS - none of the above is satisfied by "
      "switching the coast off",
      entered is True, "the leg entered its coast: %s" % entered)


# --- 10-15: A COMMANDED CUT IS FLOWN IN GEAR (2026-10-03) ---------------------------- #
#
# Andy: "Model the in-gear slow-down in the sim". The DriX's own logs: 20 of 20 commanded cuts from her 7-kn
# setpoint to LOW kept the clutch in - a dead time, then a decay toward her idle speed - 32.5 m and 13 s where this
# model's engine ramp took 5.7 m and 2 s. So a sim rehearsal of the AIS guard, which budgets the measured law,
# slowed ~90 m out and crept. speed_step_kn is now that law, and it is the SAME step as coast.js speedStep, which
# the page's corner walk takes: check 14 holds the two to each other tick by tick, in their own languages.
def _cut_run(v0, key, ticks=400, dt=0.25):
    """The DriX at v0 kn on a long straight leg, then set_speed(key): (time, water) until she is at the key's speed,
    and how long her speed did not move after the command."""
    _C.CURRENTS = _FakeCurrents()
    v = _C.SimVcu(43.07, -70.71)
    end = _C.dest_point(v.lat, v.lon, 0.0, 5000.0)
    v.heading = 0.0
    v.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, "survey", 2.0, completion="loiter")
    v.start()
    v.sog_kn = v0
    v._speed_key = "survey"
    want = _C.SPEED_KN[key]
    v.set_speed(key)
    t = d = held = 0.0
    prev = v.sog_kn
    for _ in range(ticks):
        p = (v.lat, v.lon)
        v.tick(dt)
        t += dt
        d += _C.range_bearing(p[0], p[1], v.lat, v.lon)[0]
        if v.sog_kn == prev:
            held += dt
        prev = v.sog_kn
        if v.sog_kn <= want + 1e-9:
            break
    return t, d, held, v


t7, d7, h7, _v = _cut_run(7.0, "low")


def _node(src):
    """Run a line of Node against the page's own coast.js; None when Node is not there to ask (and the check says so)."""
    try:
        return json.loads(subprocess.run(["node", "-e", src], capture_output=True, text=True, timeout=60).stdout)
    except Exception:                       # noqa: BLE001 - the checks name the failure
        return None


_COAST = json.dumps(os.path.join(APP, "static", "js", "coast.js"))
_DRIX = json.dumps(os.path.join(APP, "vessels", "drix08.json"))
_sr = _node("const C = require(%s); const L = C.slowLaw(JSON.parse(require('fs').readFileSync(%s, 'utf8')).maneuvering.slowdown);"
            "console.log(JSON.stringify(C.slowRun(7 * 0.514444, 4 * 0.514444, L)));" % (_COAST, _DRIX))
check("10. the DriX's SLOW is flown IN GEAR: 7 -> 4 kn takes 42.98 m and 15.75 s at the vessel's 0.25 s tick - "
      "coast.js slowRun's own answer (asked in Node) to within one tick - where the engine ramp took 5.7 m and 2 s",
      abs(t7 - 15.75) < 1e-9 and abs(d7 - 42.98) < 0.05 and _sr is not None
      and abs(d7 - _sr["m"]) <= 7.0 * 0.514444 * 0.25 and abs(t7 - _sr["s"]) <= 0.25,
      "%.2f m / %.2f s; slowRun %s" % (d7, t7, ("%.2f m / %.2f s" % (_sr["m"], _sr["s"])) if _sr else "NOT ASKED (no node)"))
check("11. ... and her speed does not move for the dead time: 3.3 s (13 ticks) after the command, at 7.00 kn",
      abs(h7 - 3.25) < 1e-9, "speed held %.2f s" % h7)


def _resend_run():
    _C.CURRENTS = _FakeCurrents()
    v = _C.SimVcu(43.07, -70.71)
    end = _C.dest_point(v.lat, v.lon, 0.0, 5000.0)
    v.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, "survey", 2.0, completion="loiter")
    v.start()
    v.sog_kn = 7.0
    v.set_speed("low")
    held = 0.0
    prev = v.sog_kn
    for i in range(40):                     # the page re-sends an untaken speed once a second (SPEED_RESEND_MS)
        if i % 4 == 0:
            v.set_speed("low")
        v.tick(0.25)
        if v.sog_kn == prev:
            held += 0.25
        prev = v.sog_kn
    return held, v.sog_kn


h_re, v_re = _resend_run()
check("12. a RE-SENT speed command does not start the dead time again - the page re-sends an unconfirmed speed "
      "every second, and a dead time restarted by each would keep her at survey speed for ever",
      abs(h_re - 3.25) < 1e-9 and v_re < 6.0, "held %.2f s; %.2f kn after 10 s" % (h_re, v_re))

# 13. A STOP KEEPS THE RAMP, and a hull with no law is the ramp exactly as before.
_C.CURRENTS = _FakeCurrents()
_vs = _C.SimVcu(43.07, -70.71)
_end = _C.dest_point(_vs.lat, _vs.lon, 0.0, 5000.0)
_vs.upload_plan([{"lat": _end[0], "lon": _end[1]}], 5.0, "survey", 2.0, completion="loiter")
_vs.start()
_vs.sog_kn = 7.0
_vs._running = False                        # complete: the target is 0
for _ in range(4):
    _vs.tick(0.25)
stop_kn = _vs.sog_kn
_C.apply_vessel(_C.load_vessel("zboat_1800hs"))
zb = _C.SLOW_LAW
zt = _C.speed_step_kn(3.0, 1.5, 0.25, None, _C.SLOW_LAW)
_C.apply_vessel(_C.load_vessel("drix08"))
check("13. a STOP keeps the engine's ramp (7 -> 5.5 kn in 1 s), and a hull with no measured slow-down - the small-class boat - "
      "has no law and sheds speed on the ramp exactly as before",
      abs(stop_kn - 5.5) < 1e-9 and zb is None and zt[0] == 2.625,      # the lag slot is never read without a law
      "stop %.3f kn after 1 s; small-class boat's law %s, 3.0 -> 1.5 kn first tick %s" % (stop_kn, zb, zt))

# 14. THE SIM AND THE WALK SHED SPEED THE SAME WAY, tick by tick. One scripted run of targets - cuts, a deeper cut, a
# stop, LOW asked half way through the stop, speed-ups - through speed_step_kn here and coast.js speedStep in Node.
_SCRIPT = [7.0] * 4 + [4.0] * 30 + [5.0] * 6 + [4.5] * 4 + [4.0] * 30 + [14.0] * 40 + [7.0] * 10 + [4.0] * 70 \
    + [0.0] * 5 + [4.0] * 40 + [7.0] * 20 + [0.0] * 3 + [4.0] * 40 \
    + [7.0] * 20 + [3.9] * 40       # a stop from 7 kn then LOW at 5.9; and a cut to 3.9 kn - EXACTLY idle + 0.25, the tie
_py = []
_v, _lag = 7.0, None
for _w in _SCRIPT:
    _v, _lag = _C.speed_step_kn(_v, _w, 0.25, _lag, _C.SLOW_LAW)
    _py.append(_v)
_js_src = (
    "const C = require(%s); const fs = require('fs');"
    "const L = C.slowLaw(JSON.parse(fs.readFileSync(%s, 'utf8')).maneuvering.slowdown);"
    "const KN = 0.514444, st = {lag: null}; let v = 7 * KN; const out = [];"
    "for (const w of %s) { v = C.speedStep(v, w * KN, 0.25, st, L, 1.5 * KN); out.push(v / KN); }"
    "console.log(JSON.stringify(out));"
    % (json.dumps(os.path.join(APP, "static", "js", "coast.js")), json.dumps(os.path.join(APP, "vessels", "drix08.json")),
       json.dumps(_SCRIPT)))
try:
    _js = json.loads(subprocess.run(["node", "-e", _js_src], capture_output=True, text=True, timeout=60).stdout)
except Exception as _e:                     # noqa: BLE001 - the check says what happened
    _js = None
_worst = max(abs(a - b) for a, b in zip(_py, _js)) if _js and len(_js) == len(_py) else None
check("14. the SIM and the page's CORNER WALK shed speed the same way: %d ticks of cuts, a deeper cut, a stop, LOW "
      "asked half way through the stop and speed-ups, through speed_step_kn here and coast.js speedStep in Node, "
      "agree to a millionth of a knot" % len(_SCRIPT),
      _worst is not None and _worst < 1e-6 and min(_py) < 4.5 and max(_py) > 13.9,
      ("worst difference %.2e kn over %d ticks" % (_worst, len(_py))) if _worst is not None
      else "node gave no answer: %r" % (_js,))

# 14b. AND AT THE FLOOR ITSELF, where the two arithmetics part. A target EXACTLY idle + 0.25 kn is in gear on both sides
# or on neither: tested in knots after a round trip through m/s, the sim's floor fell the other way from coast.js's for
# 58 of 399 idle speeds (review) - the DriX's 3.65 happens not to be one of them, so three that are: 2.75, 1.25, 3.95.
_tie_bad = []
for _idle in (2.75, 1.25, 3.95):
    _law = {"U": _idle * 0.514444, "Lg": 23.8, "lag": 3.3}
    _seq = [7.0] * 2 + [_idle + 0.25] * 20
    _pv, _pl, _ptr = 7.0, None, []
    for _w in _seq:
        _pv, _pl = _C.speed_step_kn(_pv, _w, 0.25, _pl, _law)
        _ptr.append(_pv)
    _jtr = _node("const C = require(%s); const L = C.slowLaw({idle_kn: %r, length_m: 23.8, lag_s: 3.3}); const KN = 0.514444;"
                 "const st = {lag: null}; let v = 7 * KN; const o = []; for (const w of %s) { v = C.speedStep(v, w * KN, 0.25, st, L, 1.5 * KN);"
                 " o.push(v / KN); } console.log(JSON.stringify(o));" % (_COAST, _idle, json.dumps(_seq)))
    if not _jtr or max(abs(a - b) for a, b in zip(_ptr, _jtr)) > 1e-6:
        _tie_bad.append(_idle)
check("14b. ... and at the FLOOR ITSELF - a target exactly idle + 0.25 kn, at three idle speeds where knots and m/s "
      "round apart - the sim and the walk take the same branch",
      not _tie_bad, "idle speeds where they parted: %s" % (_tie_bad or "none"))

# 15. THE BLOCK IS READ AS coast.js slowLaw READS IT: a malformed one is no law (the ramp), not a crash.
_bad = []
_drix = _C.load_vessel("drix08")
for _blk in ({"idle_kn": 0, "length_m": 23.8}, {"idle_kn": 3.65, "length_m": 0}, {"idle_kn": 3.65, "length_m": 23.8,
             "lag_s": -1}, {"idle_kn": "abc", "length_m": 23.8}, {"idle_kn": 3.65, "length_m": float("inf")},
             [1, 2], "slow"):
    _drix["maneuvering"]["slowdown"] = _blk
    _C.apply_vessel(_drix)
    _bad.append(_C.SLOW_LAW)
_drix["maneuvering"]["slowdown"] = {"idle_kn": 3.65, "length_m": 23.8}
_C.apply_vessel(_drix)
_nolag = _C.SLOW_LAW
# THE SAME REFUSALS AS THE PAGE'S, ASKED OF THE PAGE: every shape through apply_vessel here and coast.js slowLaw in Node -
# coerced types too (a string number, a one-item list, a bool, hex), where float() and `+` used to part (review)
_SHAPES = [{"idle_kn": 0, "length_m": 23.8}, {"idle_kn": 3.65, "length_m": 0}, {"idle_kn": 3.65, "length_m": 23.8, "lag_s": -1},
           {"idle_kn": "abc", "length_m": 23.8}, {"idle_kn": "3.65", "length_m": 23.8}, {"idle_kn": [3.65], "length_m": 23.8},
           {"idle_kn": True, "length_m": 23.8}, {"idle_kn": 3.65, "length_m": "0x4"}, {"idle_kn": 3.65, "length_m": 23.8, "lag_s": "3.3"},
           {"idle_kn": 3.65, "length_m": 23.8}, {"idle_kn": 3.65, "length_m": 23.8, "lag_s": 3.3}, [1, 2], "slow", {}]
_py_laws = []
for _blk in _SHAPES:
    _drix["maneuvering"]["slowdown"] = _blk
    _C.apply_vessel(_drix)
    _py_laws.append(None if _C.SLOW_LAW is None else [round(_C.SLOW_LAW["U"], 9), _C.SLOW_LAW["Lg"], _C.SLOW_LAW["lag"]])
_C.apply_vessel(_C.load_vessel("drix08"))
_js_laws = _node("const C = require(%s); console.log(JSON.stringify(%s.map((b) => { const l = C.slowLaw(b); "
                 "return l ? [+l.U.toFixed(9), l.Lg, l.lag] : null; })));" % (_COAST, json.dumps(_SHAPES)))
check("15. a slow-down block that is not one is NO law - the engine's ramp - never a crash, and the sim and the page "
      "refuse the SAME blocks (%d shapes, coerced types included, asked of coast.js slowLaw in Node); a block with no "
      "lag reads as none" % len(_SHAPES),
      all(b is None for b in _bad) and _nolag is not None and _nolag["lag"] == 0.0
      and _C.SLOW_LAW is not None and _C.SLOW_LAW["lag"] == 3.3 and _js_laws == _py_laws,
      "sim %s; page %s" % (_py_laws, _js_laws if _js_laws is not None else "NOT ASKED (no node)"))


# --- 16-18: THE ARRIVAL (2026-10-08) ------------------------------------------------- #
#
# Andy: "AS the ASV approaches end of RTH or GOTO, it hits the final waypoint at full ordered speed ... it would be best
# to slow gradually on approach until it is at or near dead stop prior to triggering the loiter command", then "build it
# with the coast". The drift-in armed on the LAST LEG only, and a laned route's last leg (28-56 m in his logs) is shorter
# than any coast from transit speed, so the console refused every one. It arms on the range LEFT ALONG THE PLAN now, and
# publishes what it has armed; and the walking-pace cap after a spent coast is the approach's, not the station-keep's.
def _route_run(coast_from_m, legs, set_kn=0.0, set_deg=0.0, hold_clear_m=30.0, secs=400.0):
    """A plan of `legs` [(bearing, m)] from a start, flown at LOW from LOW: the first frame that drifts (the range left
    along the plan and the straight range to the end there), and the frames after it."""
    _C.CURRENTS = _FakeCurrents(set_kn, set_deg)
    v = _C.SimVcu(43.07, -70.71)
    pts, p = [], (v.lat, v.lon)
    for brg, m in legs:
        p = _C.dest_point(p[0], p[1], brg, m)
        pts.append({"lat": p[0], "lon": p[1]})
    v.heading = legs[0][0]
    v.upload_plan(pts, 2.0, "low", 1.0, completion="loiter", hold_clear_m=hold_clear_m, coast_from_m=coast_from_m)
    v.start()
    v.sog_kn = 4.0
    out = {"release": None, "frames": [], "armed_before": None, "end": pts[-1]}
    for _ in range(int(secs / 0.25)):
        tel = v.tick(0.25)
        if out["release"] is None:
            out["armed_before"] = tel.get("coast_from_m")
            if tel["drifting"]:
                left = 0.0
                if v._wp_index < len(v._plan):
                    w = v._plan[v._wp_index]
                    left = _C.range_bearing(v.lat, v.lon, w["lat"], w["lon"])[0]
                    for i in range(v._wp_index, len(v._plan) - 1):
                        a, b = v._plan[i], v._plan[i + 1]
                        left += _C.range_bearing(a["lat"], a["lon"], b["lat"], b["lon"])[0]
                out["release"] = (left, _C.range_bearing(v.lat, v.lon, pts[-1]["lat"], pts[-1]["lon"])[0], v._wp_index)
        out["frames"].append(tel)
    return out


# A route that BENDS, in 20 m legs: 100 m north, then 40 m east - the last leg is 20 m, the release range 50 m, so the
# release lies round the corner, 10 m back up the north legs, and 41 m from the end in a straight line.
BEND = [(0.0, 20.0)] * 5 + [(90.0, 20.0)] * 2
r16 = _route_run(50.0, BEND)
rel = r16["release"]
check("16. the drift-in arms on the range LEFT ALONG THE PLAN, not on the last leg: with 20 m legs round a bend and a "
      "50 m release she stops the prop 50 m short of the end ALONG the route - two legs and a half out, round the "
      "corner, 41 m from the end in a straight line - where it armed only on the last leg, 20 m out",
      rel is not None and abs(rel[0] - 50.0) <= 1.0 and rel[1] < 49.0 and rel[2] < len(BEND) - 1,
      ("released %.1f m along the route from the end (%.1f m straight), steering for waypoint %d of %d"
       % (rel[0], rel[1], rel[2] + 1, len(BEND))) if rel else "never released")
spent = [f for f in r16["frames"] if f.get("holding")]
check("16b. ... and the vessel PUBLISHES the range it has armed - the page's governor slows her for it - until the "
      "release spends it",
      r16["armed_before"] == 50.0 and spent and spent[-1].get("coast_from_m") is None,
      "armed %s before the release; %s once she holds" % (r16["armed_before"], spent[-1].get("coast_from_m") if spent else "--"))
arr = [f["sog_kn"] for f in r16["frames"] if f.get("holding")]
pw = [f["sog_kn"] for f in _route_run(None, BEND, secs=200.0)["frames"] if f.get("holding")]
check("16c. ... and she ARRIVES SLOW: under 1.5 kn when the hold begins, where the same route powered in arrives at her "
      "LOW, 4 kn - a seventh of the energy or less (the line-follower cuts the corner a little, so she can reach the hold "
      "point a few meters before the coast hands back at 1 kn)",
      bool(arr) and bool(pw) and arr[0] < 1.5 and pw[0] > 3.5 and (arr[0] / pw[0]) ** 2 < 1 / 7.0,
      "%.2f kn when the hold began, drifting in; %.2f kn powered in" % (arr[0] if arr else -1, pw[0] if pw else -1))

# 17. THE HOLD AFTER A SPENT COAST MAKES WAY AGAINST THE SET. 2 kn of set along the approach: the station-keep asks for
# the slowest speed that beats it (hold_speed_kn: LOW, 4 kn), and the walking-pace cap would have held her to 1 kn. (The
# 50 m release is not one the solver would give in this set - it lengthens a release a following set carries - so she
# reaches the hold point still drifting and is carried past it until the coast ends; the hold is judged from then.)
r17 = _route_run(50.0, [(0.0, 20.0)] * 8, set_kn=2.0, set_deg=0.0, hold_clear_m=30.0, secs=500.0)
held = [f for f in r17["frames"] if f.get("holding")]
powered = [f for f in held if not f.get("drifting")]
offs = [f.get("off_station_m") or 0.0 for f in powered[240:]]     # from 60 s after the coast ended
wants = any(f.get("hold_wants_route") for f in held)
check("17. the walking-pace cap after a spent coast is the APPROACH's, not the hold's: in a 2 kn set she comes back onto "
      "station and holds it once the coast is over - capped at 1 kn she was carried to the edge of her 30 m disc and "
      "asked to be routed back",
      r17["release"] is not None and len(offs) > 400 and max(offs) < 5.0 and not wants,
      "drifted in: %s; held under power %d s, at most %.1f m off station from 60 s after the coast ended; routed "
      "re-approach asked: %s" % (r17["release"] is not None, len(powered) // 4, max(offs) if offs else -1, wants))

# 17b. ... AND THE APPROACH'S CAP IS NEVER BELOW THE SET ON HER NOSE. 2 kn of set ahead and a coast spent 25 m short of the
# berth: capped at a walking pace through the water she was set astern at a knot over the ground, back down her route
# for as long as the run lasted (260 m from the berth within ten minutes), never arriving and never holding.
r17b = _route_run(25.0, [(0.0, 20.0)] * 8, set_kn=2.0, set_deg=180.0, hold_clear_m=30.0, secs=400.0)
h17b = [i for i, f in enumerate(r17b["frames"]) if f.get("holding")]
check("17b. ... and the approach's cap is never BELOW THE SET ON HER NOSE: a coast spent short of the berth in 2 kn of head "
      "set still arrives and holds - capped at 1 kn through the water she was set astern for as long as anyone watched",
      r17b["release"] is not None and bool(h17b) and h17b[0] < 1200,
      ("released %.1f m out; holding from %.0f s" % (r17b["release"][0], h17b[0] / 4.0)) if h17b and r17b["release"]
      else "released: %s; never held in %d s" % (r17b["release"] is not None, len(r17b["frames"]) // 4))


# --- 17c-17j: ... NOR BELOW THE SET ACROSS HER (2026-11-29) --------------------------- #
#
# A review's measurement on the simulator: after a spent drift-in on a leg ACROSS a 1 kn set she made 1.0 kn through the
# water and 0.00-0.09 kn over the ground for the rest of the run. The cap counted the part of the set AGAINST her (17b)
# and nothing of the part ACROSS her, and at a walking pace all of her way goes into the crab: bow into the set, 16 m
# short of the hold point, never arriving, never holding, no routed re-approach asked. The cap is now what makes
# HOLD_MAKES_WAY_KN good down the course she is steered along - the triangle an order over the ground is held by
# (sog_hold_kn), and no slower than her crab can take the set across her off - or a walking pace, the greater.
def _spent_run(set_kn, set_deg, coast_from_m=110.0, brg=0.0, secs=900.0, pause_s=0.0, key="low", wind=None):
    """ONE 300 m LEG on `brg` to a hold point, the drift-in armed `coast_from_m` out, flown at LOW (or the NAMED speed
    `key`) in a stream: what she does BETWEEN THE COAST BEING SPENT AND THE HOLD - the frames the spent-coast cap sets
    her speed on. -> `spent` (s, m still to run), per capped tick her speed through the water `stw`, her heading `hdg`,
    the meters she is off her line `xte` (+ to starboard) and the range left `rng`; `held` (s) and `arrive` (kn over
    the ground, kn through the water) on the frame the hold begins. `pause_s`: 10 s under the cap she is PAUSED for
    that long, then started again - `fault` is what a tick raised, if one did (reported as data: a crash here would
    take every later check with it). `wind` (kn, from): the simulator's WIND by the operator's own override, taken
    off again before this returns - a set that is a leeway, which a stream is not."""
    _C.CURRENTS = _FakeCurrents(set_kn, set_deg)
    _C.ENV.set_manual({"clear": True})
    if wind:
        _C.ENV.set_manual({"wind_kn": wind[0], "wind_from": wind[1]})
    try:
        return _spent_fly(coast_from_m, brg, secs, pause_s, key)
    finally:
        _C.ENV.set_manual({"clear": True})


def _spent_fly(coast_from_m, brg, secs, pause_s, key):
    v = _C.SimVcu(43.07, -70.71)
    a0 = (v.lat, v.lon)
    end = _C.dest_point(v.lat, v.lon, brg, 300.0)
    v.heading = brg
    v.upload_plan([{"lat": end[0], "lon": end[1]}], 2.0, key, 1.0, completion="loiter", hold_clear_m=60.0,
                  coast_from_m=coast_from_m)
    v.start()
    v.sog_kn = 4.0
    out = {"spent": None, "held": None, "arrive": None, "stw": [], "hdg": [], "xte": [], "rng": [], "fault": None,
           "paused_kn": None}
    for i in range(int(secs / 0.25)):
        if pause_s and len(out["stw"]) == 40 and out["paused_kn"] is None:
            v.pause()
            try:
                kn = []
                for _ in range(int(pause_s / 0.25)):
                    v.tick(0.25)
                    kn.append(v.sog_kn)
                out["paused_kn"] = max(kn)
            except Exception as e:              # noqa: BLE001 - the check names it
                out["fault"] = "%s: %s" % (type(e).__name__, e)
                break
            v.start()
        tel = v.tick(0.25)
        rng = _C.range_bearing(v.lat, v.lon, end[0], end[1])[0]
        if tel["holding"]:
            out["held"], out["arrive"] = i * 0.25, (tel["sog_kn"], v.sog_kn)
            break
        if v._coast_spent:
            if out["spent"] is None:
                out["spent"] = (i * 0.25, rng)
            d_a, brg_a = _C.range_bearing(a0[0], a0[1], v.lat, v.lon)
            out["stw"].append(v.sog_kn)
            out["hdg"].append(v.heading)
            out["xte"].append(d_a * math.sin(math.radians(brg_a - brg)))
            out["rng"].append(rng)
    return out


def _settled(r):
    """Her speed through the water under the cap from 10 s after the coast was spent: (least, most), or (-1, -1)."""
    s = r["stw"][40:]
    return (min(s), max(s)) if s else (-1.0, -1.0)


def _made_kn(r):
    """What she made good toward the hold point under the cap, kn (0 when no capped tick was flown)."""
    n = len(r["rng"])
    return (r["rng"][0] - r["rng"][-1]) / (n * 0.25) / 0.514444 if n > 1 else 0.0


def _cap_say(r):
    if r["spent"] is None:
        return "the coast was never spent on the leg (held at %s)" % r["held"]
    lo, hi = _settled(r)
    return ("spent %.1f m out; %.0f s under the cap at %.3f-%.3f kn through the water, %.2f kn made good, at most %.2f m "
            "off her line; %s" % (r["spent"][1], len(r["stw"]) * 0.25, lo, hi, _made_kn(r),
                                  max(abs(x) for x in r["xte"]) if r["xte"] else -1,
                                  ("holding from %.0f s at %.2f kn over the ground" % (r["held"], r["arrive"][0]))
                                  if r["held"] is not None else "NEVER HELD, %.1f m short" % (r["rng"][-1] if r["rng"] else -1)))


TRI = math.hypot(1.0, _C.HOLD_MAKES_WAY_KN)                    # 1 kn across her and the margin down her course: 1.118 kn
r17c = [_spent_run(1.0, 90.0), _spent_run(1.0, 270.0), _spent_run(1.0, 135.0, brg=45.0)]
check("17c. ... NOR BELOW THE SET ACROSS HER: a coast spent short of the hold point on a leg ACROSS a 1 kn set - on "
      "either hand, and on a leg that is not north - still arrives and holds, on her line, making the half knot good "
      "that a head set leaves her: %.3f kn through the water, the triangle of the knot across her and that margin. "
      "Capped at 1 kn all of her way went into the crab: on this same leg she was still 18 m short when the run ended, "
      "her bow into the set (the review's case, the EM712 on a 400 m leg: 0.00 kn over the ground, 16 m short, for "
      "half an hour)" % TRI,
      all(r["spent"] is not None and r["spent"][1] > 40.0 and r["held"] is not None and r["held"] < 600.0
          and abs(_settled(r)[0] - TRI) < 0.01 and abs(_settled(r)[1] - TRI) < 0.01
          and abs(_made_kn(r) - _C.HOLD_MAKES_WAY_KN) < 0.03 and max(abs(x) for x in r["xte"]) < 1.0
          for r in r17c),
      " | ".join(_cap_say(r) for r in r17c))

# 17d. ON THE BOW, BOTH PARTS COUNT. 1.5 kn setting 225 on a leg north is 1.06 kn against her and 1.06 across: the old
# rule gave her the 1.06 against her plus the margin, 1.56 kn - of which the crab took all but 0.08 kn made good.
_h = 1.5 * math.cos(math.radians(45.0))
BOW = math.hypot(_h, _h + _C.HOLD_MAKES_WAY_KN)
r17d = [_spent_run(1.5, 225.0, coast_from_m=90.0), _spent_run(1.5, 135.0, coast_from_m=90.0)]
check("17d. ... and with the set ON HER BOW both parts count: 1.5 kn from 45 degrees on either bow is 1.06 kn against "
      "her and 1.06 across, and she is run at %.3f kn - the triangle of the set across her and the set against her "
      "plus the margin - and makes the half knot good. Given the head part alone, 1.56 kn, she made 0.08 kn good and "
      "was 50 m short when the run ended" % BOW,
      all(r["spent"] is not None and r["spent"][1] > 40.0 and r["held"] is not None and r["held"] < 700.0
          and abs(_settled(r)[0] - BOW) < 0.01 and abs(_settled(r)[1] - BOW) < 0.01
          and abs(_made_kn(r) - _C.HOLD_MAKES_WAY_KN) < 0.03 and max(abs(x) for x in r["xte"]) < 1.0
          for r in r17d),
      " | ".join(_cap_say(r) for r in r17d))

# 17e. ON THE QUARTER, THE CRAB'S STOP. A set abaft the beam needs no way of her own down her course - but all of the set
# across her still has to come off, and the follower's crab stops at 64 degrees (0.9 of her speed - the clamp in
# SimVcu.tick): slower than the set across her over 0.9 and it carries her off the line. 2 kn setting 030: 1.00 kn
# across (so 1.111 kn), 1.73 astern.
STOP = 2.0 * math.sin(math.radians(30.0)) / 0.9
r17e = [_spent_run(2.0, 30.0, coast_from_m=170.0), _spent_run(2.0, 330.0, coast_from_m=170.0)]
r17e2 = [_spent_run(2.0, 60.0, coast_from_m=150.0), _spent_run(2.0, 300.0, coast_from_m=150.0)]
check("17e. ... and with the set ON HER QUARTER she is run no slower than her crab can take the set across her off: "
      "2 kn from 30 degrees on either quarter is 1.00 kn across her, and she is run at %.3f kn (that knot over the "
      "0.9 the follower's crab stops at) - NOT raised by the 1.73 kn astern, which the bare triangle would make 1.59 - "
      "and stays on her line; and 2 kn from 60 degrees on the quarter, 1.73 kn across her, still arrives and holds, "
      "back on the line the drift-in left her off. Under the rule this replaced that set carried her 314 m off her "
      "line and away" % STOP,
      all(r["spent"] is not None and r["spent"][1] > 20.0 and r["held"] is not None
          and abs(_settled(r)[0] - STOP) < 0.03 and abs(_settled(r)[1] - STOP) < 0.03
          and max(abs(x) for x in r["xte"]) < 1.0 for r in r17e)
      and all(r["spent"] is not None and r["held"] is not None and r["held"] < 400.0
              and abs(r["xte"][-1]) < 1.0 and max(abs(x) for x in r["xte"]) <= abs(r["xte"][0]) + 0.5 for r in r17e2),
      " | ".join(_cap_say(r) for r in r17e + r17e2))

# 17f. ACCEPTANCE - WHAT MUST NOT HAVE MOVED. Slack water and a set dead astern: COAST_END_KN on every capped tick after
# the one the coast ends in (the measured berth approach the cap was made for), to a billionth of a knot. Dead ahead:
# the set plus the margin, the 2026-10-08 rule - to a thousandth (that rule turned m/s to knots by 1.9438, the triangle
# by 1 / 0.514444: 2.49995 and 2.50000). And on the tick she arrives the throttle is already coming down to the walking
# pace: there is no leg left to make way down. AND THE CAP HAS NO TOP OF ITS OWN BELOW HER PLAN SPEED: 4 kn dead ahead
# of a plan flown at SURVEY (7 kn) is 4.5 kn, over her 4 kn LOW - held to her low she would stem it and stand still.
# This check passes on the rule this replaced, and must.
r17f = {"slack": _spent_run(0.0, 0.0), "astern": _spent_run(2.0, 0.0, coast_from_m=170.0),
        "ahead": _spent_run(2.0, 180.0, coast_from_m=60.0),
        "4 kn ahead": _spent_run(4.0, 180.0, key="survey", secs=1500.0)}
check("17f. ACCEPTANCE: in SLACK WATER and with the set DEAD ASTERN the cap is the walking pace on every tick, exactly "
      "as it was - 1.000 kn through the water (1.0 and 3.0 kn over the ground) - and DEAD AHEAD it is the set plus the "
      "margin, as it was: 2.500 kn in 2 kn of set, and 4.500 kn - over her 4 kn low - in 4 kn of it under a plan flown "
      "at survey speed; and on the tick she arrives the throttle is already coming down to the walking pace (2.5 kn "
      "to 2.125)",
      all(r["spent"] is not None and r["held"] is not None and len(r["stw"]) > 100 for r in r17f.values())
      and all(abs(s - _C.COAST_END_KN) < 1e-9 for k in ("slack", "astern") for s in r17f[k]["stw"][1:])
      and abs(r17f["slack"]["arrive"][0] - 1.0) < 0.02 and abs(r17f["astern"]["arrive"][0] - 3.0) < 0.02
      and all(abs(s - (2.0 + _C.HOLD_MAKES_WAY_KN)) < 1e-3 for s in r17f["ahead"]["stw"][40:])
      and all(abs(s - (4.0 + _C.HOLD_MAKES_WAY_KN)) < 1e-3 for s in r17f["4 kn ahead"]["stw"][40:])
      and abs(r17f["ahead"]["arrive"][1] - (2.5 - _C.SPEED_RAMP_KN_S * 0.25)) < 1e-3,
      " | ".join("%s: %s (arrival tick %.3f kn through the water)" % (k, _cap_say(r), r["arrive"][1] if r["arrive"] else -1)
                 for k, r in r17f.items()))


# 17g. OF THE COURSE SHE IS STEERED ALONG, not of the waypoint's bearing. On her line the two are one; off it the
# follower steers for a point WP_LOOKAHEAD_M on along the line, and the crab is solved against THAT course. Set down:
# 10 m to starboard of a 200 m leg north, 100 m still to run, a spent coast behind her, 1 kn setting 090.
def _rule_kn(direction_deg, set_kn, set_deg):
    """The cap's rule on a direction, by plain trigonometry (not by the console's own function)."""
    rel = math.radians(set_deg - direction_deg)
    along, cross = set_kn * math.cos(rel), set_kn * math.sin(rel)
    fwd = _C.HOLD_MAKES_WAY_KN - along
    return max(_C.COAST_END_KN, abs(cross) / 0.9, math.hypot(fwd, cross) if fwd > 0 else 0.0)


_C.CURRENTS = _FakeCurrents(1.0, 90.0)
_vg = _C.SimVcu(43.07, -70.71)
_g0 = (_vg.lat, _vg.lon)
_gend = _C.dest_point(_g0[0], _g0[1], 0.0, 200.0)
_vg.heading = 0.0
_vg.upload_plan([{"lat": _gend[0], "lon": _gend[1]}], 2.0, "low", 1.0, completion="loiter", hold_clear_m=60.0)
_vg.start()
_vg.tick(0.25)                              # one tick first: the set she is in is last tick's, and the cap reads it
_p = _C.dest_point(_g0[0], _g0[1], 0.0, 100.0)
_vg.lat, _vg.lon = _C.dest_point(_p[0], _p[1], 90.0, 10.0)
_vg._coast_spent, _vg.sog_kn, _vg.heading = True, 1.0, 290.0
_before = (_vg.lat, _vg.lon)
for _ in range(24):                         # 6 s: the ramp is long done, and she has barely moved
    _before = (_vg.lat, _vg.lon)
    _vg.tick(0.25)
_da, _ba = _C.range_bearing(_g0[0], _g0[1], _before[0], _before[1])
_tgt = _C.dest_point(_g0[0], _g0[1], 0.0, min(200.0, _da * math.cos(math.radians(_ba)) + _C.WP_LOOKAHEAD_M))
_crs = _C.range_bearing(_before[0], _before[1], _tgt[0], _tgt[1])[1]
_brg = _C.range_bearing(_before[0], _before[1], _gend[0], _gend[1])[1]
_on_crs, _on_brg = _rule_kn(_crs, 1.0, 90.0), _rule_kn(_brg, 1.0, 90.0)
check("17g. ... asked of THE COURSE SHE IS STEERED ALONG, which off her line is not the waypoint's bearing: set 10 m "
      "down-set of a leg with 100 m to run, she steers back for the line some 20 degrees up-set of where the waypoint "
      "bears, and is run at the speed that makes the half knot good down THAT course - asked of the waypoint's bearing "
      "it is more than a tenth of a knot less, and less than the margin made good",
      abs(_vg.sog_kn - _on_crs) < 0.005 and abs(_on_crs - _on_brg) > 0.05 and _vg._coast_spent,
      "%.3f kn through the water; the rule on her course (%.1f) %.3f kn, on the waypoint's bearing (%.1f) %.3f kn"
      % (_vg.sog_kn, _crs, _on_crs, _brg, _on_brg))

# 17h. A PAUSE UNDER THE CAP. A paused boat steers no course, and the cap must not ask the triangle of one: no way on
# while she is paused (the set still carries her), no fault from the tick, and started again she arrives. In a set
# dead AHEAD, which the rule this replaced flew too: this check is the pause's, and passes on that rule.
r17h = _spent_run(1.0, 180.0, pause_s=5.0)
check("17h. ... and PAUSED under the cap she takes the way off and the tick does not fault (there is no course to ask "
      "the triangle of); started again she arrives and holds",
      r17h["fault"] is None and r17h["paused_kn"] == 0.0 and r17h["held"] is not None and r17h["held"] < 700.0,
      "fault: %s; through the water while paused: %s kn; %s" % (r17h["fault"], r17h["paused_kn"], _cap_say(r17h)))


# 17i. IN WIND THE SET IS A LEEWAY, AND IT DEPENDS ON HER HEADING - which a stream does not, and why every check above
# is blind to this. The cap followed the set one tick late, and the follower's crab is the set across her over the
# speed she HAS: the crab's sine was this tick's set over a speed asked for last tick's, so the set, her speed and
# her bow each alternated, a tick behind one another (traced on the EM712, 35 kn on her beam: 0.918, 0.885, 0.918 ...
# and 2.4 degrees one way, 2.5 the other, on alternate ticks). The cap now reads the set low-passed over
# SPENT_SET_TAU_S - and still follows it: a gust it must meet is tens of seconds long.
def _bow_swing(r):
    """Mean swing of her bow in one tick under the cap, degrees, from 10 s after the coast was spent."""
    h = r["hdg"][40:]
    d = [abs(((b - a + 180.0) % 360.0) - 180.0) for a, b in zip(h, h[1:])]
    return sum(d) / len(d) if d else -1.0


def _speed_flips(r):
    """How often a minute her speed through the water turned from rising to falling or back, under the cap."""
    s = r["stw"][40:]
    last = n = 0
    for a, b in zip(s, s[1:]):
        sg = 1 if b - a > 0.002 else -1 if b - a < -0.002 else 0
        if sg and last and sg != last:
            n += 1
        if sg:
            last = sg
    return n / (len(s) * 0.25 / 60.0) if len(s) > 1 else -1.0


r17i = [_spent_run(0.0, 0.0, wind=(35.0, 270.0)), _spent_run(0.0, 0.0, wind=(35.0, 90.0))]
check("17i. ... and IN WIND - a set that depends on her heading - the cap does not chase the set tick by tick: with "
      "35 kn on either beam she arrives and holds, near her line, her bow swinging under 1.2 degrees a tick on average "
      "and her speed turning under 30 times a minute, while the cap still FOLLOWS the gusts (her speed through the "
      "water ranging over 0.3 kn and more). Reading last tick's set as it stood, her bow swung 2.9 degrees a tick "
      "and her speed turned 181 times a minute; and the rule this replaced never brought her in at all",
      all(r["spent"] is not None and r["held"] is not None and r["held"] < 600.0
          and 0.0 <= _bow_swing(r) < 1.2 and 0.0 <= _speed_flips(r) < 30.0
          and max(r["stw"][40:]) - min(r["stw"][40:]) > 0.3 and max(abs(x) for x in r["xte"]) < 6.0 for r in r17i),
      " | ".join("%s; bow %.2f deg a tick, speed turning %.1f a minute" % (_cap_say(r), _bow_swing(r), _speed_flips(r))
                 for r in r17i))


# 17j. THE SET IT READS IS THIS APPROACH'S. The low-passed set is kept on the link; a second plan's drift-in must not
# begin by reading the first one's. 300 m north with 2 kn dead ahead (the cap 2.5 kn), on station a minute as the
# stream goes slack, then 300 m on north: under the cap the second time she is at the walking pace from its first tick.
def _second_approach():
    """-> (the first approach's speeds through the water under the cap, the second's, whether each ended holding)."""
    _C.ENV.set_manual({"clear": True})
    _C.CURRENTS = _FakeCurrents(2.0, 180.0)
    v = _C.SimVcu(43.07, -70.71)
    out, held = [[], []], [False, False]
    for leg, coast_from_m in ((0, 60.0), (1, 110.0)):
        end = _C.dest_point(v.lat, v.lon, 0.0, 300.0)
        v.heading = 0.0
        v.upload_plan([{"lat": end[0], "lon": end[1]}], 2.0, "low", 1.0, completion="loiter", hold_clear_m=60.0,
                      coast_from_m=coast_from_m)
        v.start()
        if leg == 0:
            v.sog_kn = 4.0
        for _ in range(4800):
            tel = v.tick(0.25)
            if tel["holding"]:
                held[leg] = True
                break
            if v._coast_spent:
                out[leg].append(v.sog_kn)
        _C.CURRENTS = _FakeCurrents(0.0, 0.0)          # the stream goes slack, and she keeps station a minute
        for _ in range(240):
            v.tick(0.25)
    return out[0], out[1], held


f17j, s17j, h17j = _second_approach()
check("17j. ... and the set the cap reads is THIS approach's: after a drift-in spent in 2 kn of head set (the cap at "
      "2.5 kn), a second plan's drift-in in slack water is capped at the walking pace from its first tick - it does "
      "not begin by reading the set the first one left behind",
      h17j == [True, True] and len(f17j) > 100 and abs(max(f17j) - 2.5) < 1e-3 and len(s17j) > 100
      and all(abs(s - _C.COAST_END_KN) < 1e-9 for s in s17j[1:]),
      "first: %d capped ticks, to %.3f kn; second: %d capped ticks, %.6f-%.6f kn; held %s"
      % (len(f17j), max(f17j) if f17j else -1, len(s17j), min(s17j[1:]) if len(s17j) > 1 else -1,
         max(s17j[1:]) if len(s17j) > 1 else -1, h17j))

# 18. ACCEPTANCE: a plan with no drift-in powers in as it always did, and publishes none armed.
r18 = _route_run(None, BEND, secs=200.0)
check("18. ACCEPTANCE: with no drift-in sent nothing is armed, published or flown - she powers in as she always did",
      r18["release"] is None and all(f.get("coast_from_m") is None for f in r18["frames"])
      and any(f.get("holding") for f in r18["frames"]),
      "released: %s; holding: %s" % (r18["release"], any(f.get("holding") for f in r18["frames"])))


# --- 19-19e: THE SPEED-UP IS THE HULL'S OWN (2026-12-13, the plan of 2026-12-12, step 9) ---------------------------- #
# Every speed-up on every hull was one core constant, 1.5 kn/s, kept "only for want of a measurement"; the project's
# rule is that a vessel's figures live in its vessel file. maneuvering.speedup {ramp_kn_s, top_kn (optional), measured,
# source} is REQUIRED now, every shipped file declaring today's 1.5 unmeasured - so nothing moves (13-15, and
# tests/corner_slow.js 1-7, 28 and 28d, unchanged, are that proof) - and these hold the mechanism to the hull's figure.
SHIPPED19 = ("ben_cworker4", "drix08", "drix08_em712", "zboat_1800hs")


def _raw19(vid):
    with open(os.path.join(APP, "vessels", vid + ".json"), encoding="utf-8") as f:
        return json.load(f)


def _said19(v, src="probe.json"):
    """validate_vessel's word on `v`: None when it accepts it, else its refusal - or RAISED, which no caller catches."""
    try:
        _C.validate_vessel(v, src)
        return None
    except ValueError as e:
        return str(e)
    except Exception as e:                  # noqa: BLE001 - reported by the check
        return "RAISED %s: %s" % (type(e).__name__, e)


def _with19(vid, **kw):
    """A copy of a shipped file with its speedup block's keys set (None: left out); `block=None` leaves the block out."""
    v = _raw19(vid)
    if kw.get("block", 1) is None:
        del v["maneuvering"]["speedup"]
        return v
    for k, x in kw.items():
        if x is None:
            v["maneuvering"]["speedup"].pop(k, None)
        else:
            v["maneuvering"]["speedup"][k] = x
    return v


blocks19 = {vid: _raw19(vid)["maneuvering"].get("speedup") for vid in SHIPPED19}
refused19 = {
    "no block": _said19(_with19("drix08", block=None), "drix08.json"),
    "ramp 0": _said19(_with19("drix08", ramp_kn_s=0), "drix08.json"),
    "ramp -1": _said19(_with19("drix08", ramp_kn_s=-1.0), "drix08.json"),
    "ramp NaN": _said19(_with19("drix08", ramp_kn_s=float("nan")), "drix08.json"),
    "measured left out": _said19(_with19("drix08", measured=None), "drix08.json"),
    "measured \"false\"": _said19(_with19("drix08", measured="false"), "drix08.json"),
    "measured 0": _said19(_with19("drix08", measured=0), "drix08.json"),
    "top at her high": _said19(_with19("drix08", top_kn=11.5), "drix08.json"),
    "top under it": _said19(_with19("drix08", top_kn=9.0), "drix08.json"),
    "top 0.24 over": _said19(_with19("drix08", top_kn=11.74), "drix08.json"),
    "top NaN": _said19(_with19("drix08", top_kn=float("nan")), "drix08.json"),
    "top past a float": _said19(_with19("drix08", top_kn=10 ** 400), "drix08.json"),
    "top text": _said19(_with19("drix08", top_kn="12"), "drix08.json"),
}
taken19 = {
    "top 0.25 over": _said19(_with19("drix08", top_kn=11.75), "drix08.json"),
    "measured true": _said19(_with19("drix08", measured=True), "drix08.json"),
    "ramp 0.5": _said19(_with19("drix08", ramp_kn_s=0.5), "drix08.json"),
}
check("19. EVERY SHIPPED VESSEL FILE DECLARES ITS SPEED-UP - maneuvering.speedup at 1.5 kn/s, measured false, a source, no "
      "top - and validate_vessel REFUSES a copy without it, with a ramp of 0, below 0 or NaN, a `measured` that is not a "
      "boolean (left out, \"false\", 0), or a top at, under or less than 0.25 kn over her highest speed, NaN, past a "
      "float's range or text; it takes a top 0.25 kn over, measured true and a ramp of 0.5 (was: no file said anything "
      "of a speed-up, and every hull took the core's 1.5)",
      all(isinstance(b, dict) and b.get("ramp_kn_s") == 1.5 and b.get("measured") is False and "top_kn" not in b
          and isinstance(b.get("source"), str) and b["source"] for b in blocks19.values())
      and all(isinstance(m, str) and m.startswith("drix08.json: ") for m in refused19.values())
      and all(m is None for m in taken19.values()),
      "blocks %s; refused %s; taken %s"
      % ({k: (None if b is None else {x: y for x, y in b.items() if x != "source"}) for k, b in blocks19.items()},
         {k: (m or "ACCEPTED")[:48] for k, m in refused19.items()}, taken19))

# 19b. THE SERVER GAINS SPEED AT THE HULL'S FIGURE: a copy of the DriX at 0.5 kn/s applied - the throttle's own step, and
# a SimVcu ordered from 4 to 7 kn - gains 0.5 kn in a second; a STOP still comes down at the core's 1.5 (the down branch
# keeps SPEED_RAMP_KN_S); and the small-class boat applied after her gains her own 1.5 (UP_LAW re-derived on a switch).
# The SimVcu half orders a NAMED speed, which is through the water on every hull, in slack water (_FakeCurrents).
def _gain19(v0, key, ticks=4, running=True):
    _C.CURRENTS = _FakeCurrents()
    v = _C.SimVcu(43.07, -70.71)
    end = _C.dest_point(v.lat, v.lon, 0.0, 5000.0)
    v.heading = 0.0
    v.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, key, 2.0, completion="loiter")
    v.start()
    v.sog_kn = v0
    v._speed_key = key
    if not running:
        v._running = False                  # complete: the target is 0 - a stop
    for _ in range(ticks):
        v.tick(0.25)
    return v.sog_kn


_d19 = _with19("drix08", ramp_kn_s=0.5)
_C.validate_vessel(_d19, "drix08 copy")
_C.apply_vessel(_d19)
law19b = dict(_C.UP_LAW) if _C.UP_LAW else None
step19b = _C.speed_step_kn(4.0, 7.0, 1.0, None, _C.SLOW_LAW, _C.UP_LAW)
sim19b = _gain19(4.0, "survey")
stop19b = _gain19(7.0, "survey", running=False)
_C.apply_vessel(_C.load_vessel("zboat_1800hs"))
zstep19b = _C.speed_step_kn(1.0, 3.0, 1.0, None, _C.SLOW_LAW, _C.UP_LAW)
zsim19b = _gain19(1.0, "survey")
_C.apply_vessel(_C.load_vessel("drix08"))
check("19b. the simulator GAINS SPEED AT THE HULL'S FIGURE: a copy of the DriX at ramp_kn_s 0.5 - speed_step_kn 4 -> 7 kn "
      "in 1 s gives 4.5, and a SimVcu ordered from 4 to 7 kn is at 4.5 after a second - while a STOP from 7 kn still "
      "comes down 1.5 (the down branch keeps the core's ramp); and the small-class boat switched to after her gains her "
      "own 1.5 (1 -> 2.5 kn), both ways (was: 1.5 on every hull, and no such argument)",
      law19b == {"ramp": 0.5, "top": None} and step19b == (4.5, None) and abs(sim19b - 4.5) < 1e-9
      and abs(stop19b - 5.5) < 1e-9 and zstep19b == (2.5, None) and abs(zsim19b - 2.5) < 1e-9,
      "law %s; step %s; sim %.6f; stop %.6f; small-class boat step %s, sim %.6f"
      % (law19b, step19b, sim19b, stop19b, zstep19b, zsim19b))

# 19c. THE TAIL, IN BOTH LANGUAGES: check 14's script with a speed-up of 0.8 kn/s tailing off toward 12 kn - and again with
# no tail - through speed_step_kn here and coast.js speedStep (upLaw's law) in Node, tick by tick; never past an order it
# gains toward; and AT HER TOP AND PAST IT she gains nothing, finite, in both (Python's math.atanh(1.0) RAISES).
def _py_run19(script, v0, up):
    out, v, lag = [], v0, None
    try:
        for w in script:
            v, lag = _C.speed_step_kn(v, w, 0.25, lag, _C.SLOW_LAW, up)
            out.append(v)
    except Exception as e:                  # noqa: BLE001 - a raise is the check's failure, not the suite's
        return "RAISED %s: %s" % (type(e).__name__, e)
    return out


def _js_run19(script, v0, block):
    return _node("const C = require(%s); const fs = require('fs');"
                 "const L = C.slowLaw(JSON.parse(fs.readFileSync(%s, 'utf8')).maneuvering.slowdown);"
                 "const U = C.upLaw(%s); const KN = 0.514444, st = {lag: null}; let v = %r * KN; const out = [];"
                 "for (const w of %s) { v = C.speedStep(v, w * KN, 0.25, st, L, 1.5 * KN, U); out.push(v / KN); }"
                 "console.log(JSON.stringify(out));" % (_COAST, _DRIX, json.dumps(block), v0, json.dumps(script)))


_tail19 = {"ramp_kn_s": 0.8, "top_kn": 12.0, "measured": False, "source": "a test's"}
_flat19 = {"ramp_kn_s": 0.8, "measured": False, "source": "a test's"}
_TOP19 = [14.0] * 12 + [13.0] * 4 + [11.0] * 4 + [14.0] * 4
runs19 = {}
for _name, _blk in (("tail", _tail19), ("no tail", _flat19)):
    _dd = _with19("drix08", **{k: _blk.get(k) for k in ("ramp_kn_s", "top_kn", "measured", "source")})
    _C.apply_vessel(_dd)
    _up = dict(_C.UP_LAW) if _C.UP_LAW else None
    runs19[_name] = (_up, _py_run19(_SCRIPT, 7.0, _up), _js_run19(_SCRIPT, 7.0, _blk))
    if _name == "tail":
        runs19["at her top"] = (_up, _py_run19(_TOP19, 12.0, _up), _js_run19(_TOP19, 12.0, _blk))
        runs19["past her top"] = (_up, _py_run19(_TOP19, 12.5, _up), _js_run19(_TOP19, 12.5, _blk))
        runs19["near her top"] = (_up, _py_run19([14.0] * 400, 11.5, _up), _js_run19([14.0] * 400, 11.5, _blk))
_C.apply_vessel(_C.load_vessel("drix08"))


def _agree19(r):
    """Both runs whole, every value a finite number (a NaN reaches Python from Node as null), within a millionth."""
    py, js = r[1], r[2]
    num = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)  # noqa: E731
    return (isinstance(py, list) and isinstance(js, list) and len(py) == len(js) and len(py) > 0
            and all(num(a) for a in py) and all(num(b) for b in js)
            and max(abs(a - b) for a, b in zip(py, js)) < 1e-6)


def _never_past19(script, v0, out, top=None):
    """Every tick that gains toward an order lands at or under it, and under her top when she started under it."""
    prev = v0
    for w, v in zip(script, out):
        if w > prev and (v > w + 1e-12 or (top is not None and prev < top and v >= top)):
            return False
        prev = v
    return True


check("19c. THE SPEED-UP THAT TAILS OFF, IN BOTH LANGUAGES: check 14's %d ticks with a speed-up of 0.8 kn/s toward a top "
      "of 12 kn, and with no top, through speed_step_kn here and coast.js speedStep in Node agree to a millionth of a "
      "knot and never pass an order they gain toward; and AT HER TOP AND PAST IT, ordered higher, she gains nothing, "
      "finite, on both sides (Python's math.atanh(1.0) raises: the guard is asked first)" % len(_SCRIPT),
      all(_agree19(r) for r in runs19.values())
      and runs19["tail"][0] == {"ramp": 0.8, "top": 12.0} and runs19["no tail"][0] == {"ramp": 0.8, "top": None}
      and _never_past19(_SCRIPT, 7.0, runs19["tail"][1], 12.0) and _never_past19(_SCRIPT, 7.0, runs19["no tail"][1])
      and max(runs19["tail"][1]) < 12.0 and max(runs19["no tail"][1]) > 12.0 and max(runs19["near her top"][1]) <= 12.0
      and runs19["near her top"][1][-1] > 11.999
      and runs19["at her top"][1][:16] == [12.0] * 16 and runs19["past her top"][1][:16] == [12.5] * 16,
      "; ".join("%s: law %s, %s" % (k, r[0], ("worst %.2e kn over %d ticks, top reached %.6f"
                                              % (max(abs(a - b) for a, b in zip(r[1], r[2])), len(r[1]), max(r[1])))
                                             if _agree19(r) else "python %r / node %r" % (str(r[1])[:70], str(r[2])[:70]))
                for k, r in runs19.items()))

# 19d. A FILE THE PICKER LEAVES OUT IS SAID: a vessel file without the block (one of the operator's own, written before
# the block was required) is not offered - and the console's window says which file and why, ONCE over two asks (the
# page asks on every GET /api/vessel); mended, it is offered and nothing is said; broken again the same way, it is said
# again. Was: skipped without a word, so an operator's own hull was simply not there.
import contextlib as _ctx  # noqa: E402
import io as _io  # noqa: E402
import shutil as _sh  # noqa: E402
_vd19 = tempfile.mkdtemp(prefix="asv_coast_sim_19d_")


def _hull19(name, whole):
    with open(os.path.join(_vd19, name + ".json"), "w", encoding="utf-8") as f:
        json.dump(dict(_raw19("zboat_1800hs") if whole else _with19("zboat_1800hs", block=None), id=name), f)


_hull19("old_hull", False)
_hull19("whole_hull", True)
_real_dir19 = _C.VESSELS_DIR
_err19, _err19b = _io.StringIO(), _io.StringIO()
try:
    _C.VESSELS_DIR = _vd19
    with _ctx.redirect_stderr(_err19):
        offered19 = [[x["id"] for x in _C.list_vessels()], [x["id"] for x in _C.list_vessels()]]
    with _ctx.redirect_stderr(_err19b):
        _hull19("old_hull", True)                       # mended
        offered19.append([x["id"] for x in _C.list_vessels()])
        _hull19("old_hull", False)                      # broken again, the same way
        offered19.append([x["id"] for x in _C.list_vessels()])
finally:
    _C.VESSELS_DIR = _real_dir19
    _sh.rmtree(_vd19, ignore_errors=True)
said19d, said19d2 = _err19.getvalue().splitlines(), _err19b.getvalue().splitlines()
check("19d. a vessel file WITHOUT the block is left out of the picker AND SAID - which file and why, once over two asks "
      "- and a whole one beside it is offered; mended, it is offered and nothing said; broken again the same way, said "
      "again (was: skipped without a word)",
      offered19 == [["whole_hull"], ["whole_hull"], ["old_hull", "whole_hull"], ["whole_hull"]]
      and len(said19d) == 1 and "old_hull.json" in said19d[0] and said19d2 == said19d,
      "offered %s; said %r, then %r" % (offered19, said19d, said19d2))

# 19e. WHAT IS SAID, WORD FOR WORD: the refusals the block adds and the picker's line. A word changed fails here.
WORDS19 = {
    "no block": "drix08.json: missing required field 'maneuvering.speedup.ramp_kn_s'",
    "ramp 0": "drix08.json: maneuvering.speedup.ramp_kn_s must be a number > 0 (got 0)",
    "measured \"false\"": "drix08.json: maneuvering.speedup.measured must be true or false - whether ramp_kn_s (and "
                          "top_kn) were measured on this hull (got 'false')",
    "top at her high": "drix08.json: maneuvering.speedup.top_kn must be a number of at least 11.75 kn, 0.25 above her "
                       "highest speed - a speed-up that tails off toward it never reaches a speed at or above it (got "
                       "11.5)",
    "picker": "[vessel] old_hull.json is not offered in the vessel picker: missing required field "
              "'maneuvering.speedup.ramp_kn_s'",
}
got19e = dict({k: refused19[k] for k in WORDS19 if k != "picker"}, picker=said19d[0] if said19d else None)
check("19e. the words the speed-up block adds - its refusals and the picker's line - word for word",
      got19e == WORDS19,
      "; ".join("%s: %r" % (k, got19e[k]) for k in WORDS19 if got19e[k] != WORDS19[k]) or "all as written")

# 19f. A SPEED-UP BLOCK THAT IS NOT ONE IS NO LAW - the core's ramp - in BOTH languages, never a throw: a hull dict that
# was never validated (a suite's hand-built world; coast.js upLaw on a V.VESSEL with no block), read the same way by
# apply_vessel here and coast.js upLaw in Node. Real numbers only on both sides (float() and `+` coerce different
# strings); an integer past a float's range is no law in either (float() raises here; JSON reads it as Infinity there).
_UPSHAPES = [None, [1, 2], "fast", {}, {"ramp_kn_s": 0}, {"ramp_kn_s": -1}, {"ramp_kn_s": "1.5"}, {"ramp_kn_s": True},
             {"ramp_kn_s": [1.5]}, {"ramp_kn_s": 1.5, "top_kn": 0}, {"ramp_kn_s": 1.5, "top_kn": -3},
             {"ramp_kn_s": 1.5, "top_kn": "12"}, {"ramp_kn_s": 1.5, "top_kn": True}, {"ramp_kn_s": 1.5, "top_kn": 10 ** 400},
             {"ramp_kn_s": 10 ** 400}, {"ramp_kn_s": 1.5, "top_kn": None}, {"ramp_kn_s": 1.5}, {"ramp_kn_s": 0.5, "top_kn": 12},
             {"ramp_kn_s": 1e300}]
_py_up19 = []
for _blk in _UPSHAPES:
    _dd = _raw19("drix08")
    _dd["maneuvering"]["speedup"] = _blk
    try:
        _C.apply_vessel(_dd)
        _py_up19.append(None if _C.UP_LAW is None else [round(_C.UP_LAW["ramp"], 9),
                                                        None if _C.UP_LAW["top"] is None else round(_C.UP_LAW["top"], 9)])
    except Exception as _e:                 # noqa: BLE001 - a raise is the check's failure
        _py_up19.append("RAISED %s" % type(_e).__name__)
_C.apply_vessel(_C.load_vessel("drix08"))
_js_up19 = _node("const C = require(%s); console.log(JSON.stringify(%s.map((b) => { const l = C.upLaw(b); "
                 "return l ? [+(l.ramp / 0.514444).toFixed(9), l.top == null ? null : +(l.top / 0.514444).toFixed(9)] : null; })));"
                 % (_COAST, json.dumps(_UPSHAPES)))
check("19f. a speed-up block that is NOT one is no law - the core's ramp - never a crash, and the sim and the page "
      "refuse the SAME blocks (%d shapes: none, a list, text, an empty one, a ramp of 0, below 0, text, a boolean or a "
      "list, a top of 0, below 0, text, a boolean or past a float's range; a null top is none)" % len(_UPSHAPES),
      _js_up19 == _py_up19 and _py_up19[-4:] == [[1.5, None], [1.5, None], [0.5, 12.0], [1e300, None]]
      and all(x is None for x in _py_up19[:-4]),
      "sim %s; page %s" % (_py_up19, _js_up19 if _js_up19 is not None else "NO ANSWER from node"))


# --- 7-8: the wire ------------------------------------------------------------------ #
def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def api(port, path, body=None, timeout=6):
    url = "http://127.0.0.1:%d%s" % (port, path)
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data,
                                 headers={"Content-Type": "application/json"} if data else {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as rr:
            return rr.status, json.loads(rr.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode())


port = free_port()
# ITS OWN STATE FOLDER (review #16): this console never reads or writes the operator's plan, settings
# or logs - no snapshot of mission.json, and no write-back of one when the suite ends.
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))
from console_state import ConsoleState  # noqa: E402
STATE = ConsoleState()
srvlog = tempfile.TemporaryFile(mode="w+")
proc = subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none",
                         "--port", str(port), "--no-ais-service", "--no-log", *STATE.args()],
                        cwd=APP, stdout=srvlog, stderr=subprocess.STDOUT)
try:
    st0 = None
    for _ in range(60):
        try:
            st0 = api(port, "/api/state", timeout=2)[1]["status"]
            if st0.get("lat_deg") is not None:
                break
        except Exception:
            pass
        time.sleep(0.5)
    check("7. a console comes up to drive", st0 is not None and st0.get("lat_deg") is not None)

    api(port, "/api/cmd/arm", {"on": True})
    tgt = {"lat": st0["lat_deg"] + 0.0009, "lon": st0["lon_deg"]}     # ~100 m north
    code, _ = api(port, "/api/cmd/goto", {"lat": tgt["lat"], "lon": tgt["lon"],
                                          "route": [tgt], "hold_clear_m": 8.0,
                                          "coast_from_m": 55.0})
    check("7b. coast_from_m rides a Go-To through the engine to the vessel",
          code == 200, "code %s" % code)

    # 7c (2026-10-08): ... and a drawn TRANSIT, whose end is a hold too, and the state frame says what is armed - the
    # page's governor slows her in gear for exactly that range.
    code_t, _ = api(port, "/api/cmd/transit", {"route": [tgt], "hold_clear_m": 8.0, "coast_from_m": 42.0})
    armed = None
    for _ in range(20):
        try:
            armed = api(port, "/api/state", timeout=2)[1]["status"].get("coast_from_m")
        except Exception:
            armed = None
        if armed == 42.0:
            break
        time.sleep(0.25)
    check("7c. ... and a drawn TRANSIT carries it too (its end is a hold), and the state frame publishes the range "
          "armed", code_t == 200 and armed == 42.0, "code %s; status.coast_from_m %s" % (code_t, armed))

    bad = [api(port, "/api/cmd/goto", {"lat": tgt["lat"], "lon": tgt["lon"],
                                       "coast_from_m": v})[0] for v in ("abc", -4)]
    check("8. a malformed coast_from_m is refused in words (409), never a 500 from the "
          "dispatch catch-all",
          bad == [409, 409], "codes %s" % bad)

    srvlog.seek(0)
    log = srvlog.read()
    check("9. the server's own log shows no traceback from any of it",
          "Traceback" not in log,
          log[-300:].replace("\n", " | ") if "Traceback" in log else "clean")
finally:
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except Exception:
        proc.kill()

print("\n%d CHECK(S) FAILED" % fails if fails else "\nall checks passed")
sys.exit(1 if fails else 0)
