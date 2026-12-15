"""tests/sim_buoys.py - BUOYS DRIFT IN THE SIMULATOR (2026-12-04, sim_buoys.py; the console's /api/sim/buoys and the
SimVcu frame's `sim_buoys`).

The optional last item of the plan Andy approved on 2026-12-03 ("chart first, buoys by role"), his pick on 2026-12-04:
"Buoys drift in the sim". A floating buoy lies anywhere within its watch circle; the simulator lays each one near her
downstream within it, by the modeled stream, and writes down how close her hull came to where it really lay.

WHAT IT HOLDS THE SOURCE TO:
  1  where the stream lays a buoy: toward the SET, its whole radius at BUOY_FULL_KN or more, that share below, at its
     charted position at slack, with no stream, a stream that is not a number, or no circle;
  2  her hull: a box of her length and beam about her position, along her heading (a disc with no heading);
  3  the lag: a buoy first looked at lies where the stream lays it; after that it EASES there (BUOY_TAU_S) - about 63% of
     the way in one time constant, all of it in five; at slack it comes back to its charted position; one not looked at
     for BUOY_SETTLED_S is taken as settled again; a buoy beyond BUOY_NEAR_M is not moved; one with no circle never is;
  4  a PASS: her hull's least clearance from where the buoy lay, written down ONCE when she has opened PASS_DONE_M from
     it - with the clearance from its charted position, how far off it lay, its circle - and a STRIKE under
     BUOY_BODY_M; she comes back to it: a second pass; she leaves PASS_NEAR_M mid-pass: written down then;
     and SHE IS PUT SOMEWHERE ELSE (a new boat: Reset, Spawn, a port or vessel switch): that is no pass, and the passes
     and strikes begin again - but a strike she had made and not yet opened from is written down all the same;
  5  the store: a list, or refused; a bad buoy skipped and counted; a circle capped at R_MAX_M; a buoy held keeps where
     it lies when it is sent again; past MAX_BUOYS the furthest from her go; a stream that throws is no stream;
  6  the frame's block: the buoys laid SHOW_MIN_M or more off, the passes, the strikes, the latest passes;
  7  THE CONSOLE (a simulator on a scratch port, its own state folder): /api/sim/buoys refuses what is not a list, takes
     a list, and the frame carries `sim_buoys`; a calm run lays no buoy off its charted position; a pass she makes is in
     the frame and in the session log (`sim_buoy_pass`), and the command record carries a COUNT, not the list; the route
     is the simulator's only (its source); and spawned away, or Reset beside a buoy, the frame names no buoy she passed
     before it and the session log gains no pass.

PROVEN BY MUTATION, 2026-12-14 (every live reading starts over where she is put down; the operator: "On all mission
area moves and mission resets can the realtime data be reset and timers restarted") - 11 mutations RUN against this
suite, each one change in a sidecar copy of the app (ASV_APP), 11 caught:
  * a new simulator never seen as a new boat                         -> 4i, 4j, 4k, 4l, 7j, 7h
  * every pass under way written down at the move, not only a strike -> 4i, 7h
  * a strike under way lost at the move                              -> 4l
  * the pass under way kept across the move                          -> 4i, 4j, 4k, 7j, 7h
  * the latest passes kept                                           -> 4j, 4l, 7j
  * the count of passes kept                                         -> 4j, 4k, 4l, 7j
  * the count of strikes kept                                        -> 4j, 4l
  * every step taken for a new boat's                                -> 4i, 4j, 4k, 4m, 7g, 7h
  * the strike under way not handed back for the session log         -> 4l
  * a pass already written down written again                        -> a throw (no least clearance to read)
  * the console's tick does not say whose step it is                 -> 7j, 7h

  python -I tests/sim_buoys.py      # exit 0 = pass
"""
import glob
import json
import math
import os
import re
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

APP = os.environ.get("ASV_APP") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))
import sim_buoys as SB                                  # noqa: E402
from console_state import ConsoleState                  # noqa: E402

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


def near(a, b, tol=0.05):
    return a is not None and b is not None and abs(a - b) <= tol


P = (43.07, -70.71)                                     # a buoy's charted position (no chart data: a plane about it)
COS = math.cos(math.radians(P[0]))


def at(e, n):
    """(lat, lon) e meters east and n north of P."""
    return P[0] + n / SB.M_PER_DEG, P[1] + e / (SB.M_PER_DEG * COS)


def stream(kn, set_deg):
    return lambda la, lo: (kn, set_deg)


def run_line(s, y, x0, x1, step=1.0, hdg=90.0, fld=None, loa=10.0, beam=4.0):
    """Her run east (or west) along n = y from e = x0 to x1, a meter a second: the passes written down, with where."""
    out = []
    d = 1 if x1 >= x0 else -1
    x = x0
    while (x - x1) * d <= 0:
        lat, lon = at(x, y)
        for r in s.step(step, lat, lon, hdg, fld or (lambda la, lo: None), loa, beam, wall=0.0):
            out.append((x, r))
        x += d * step
    return out


print("Buoys drift in the simulator (sim_buoys.py):")

# ── 1. WHERE THE STREAM LAYS A BUOY ─────────────────────────────────────────────────────────────────────────────────
t = SB.target_offset(20, 0.5, 90)
check("1a. half the full stream lays a 20 m buoy 10 m TOWARD the set (east)", near(t[0], 10) and near(t[1], 0), t)
t = SB.target_offset(20, 2.0, 180)
check("1b. a stream past BUOY_FULL_KN lays it at the circle's edge, no further (20 m south)",
      near(t[0], 0) and near(t[1], -20), t)
check("1c. slack, no stream, a stream that is not a number, no circle: at its charted position",
      all(SB.target_offset(r, k, 90) == (0.0, 0.0)
          for r, k in ((20, 0), (20, None), (20, float("nan")), (0, 2.0), (float("nan"), 2.0))))
check("1d. constants: full at 1 kn, a time constant of 2 minutes, moved within 2 km, a strike under 1 m",
      SB.BUOY_FULL_KN == 1.0 and SB.BUOY_TAU_S == 120.0 and SB.BUOY_NEAR_M == 2000.0 and SB.BUOY_BODY_M == 1.0
      and SB.R_MAX_M == 80.0)

# ── 2. HER HULL ─────────────────────────────────────────────────────────────────────────────────────────────────────
H = SB.hull_clearance_m
check("2a. a 10 x 4 m hull heading north: 1 m clear ahead of her bow, 1 m clear abeam, 0 inside",
      near(H(0, 6, 0, 10, 4), 1) and near(H(3, 0, 0, 10, 4), 1) and H(1, 1, 0, 10, 4) == 0)
check("2b. ... heading east, the box turns with her",
      near(H(6, 0, 90, 10, 4), 1) and near(H(0, 3, 90, 10, 4), 1) and near(H(0, 6, 90, 10, 4), 4))
check("2c. off her quarter: to the box's corner", near(H(4, 7, 0, 10, 4), math.hypot(2, 2)))
check("2d. no heading: a disc of half her length", near(H(0, 8, None, 10, 4), 3) and near(H(8, 0, None, 10, 4), 3))

# ── 3. THE LAG ──────────────────────────────────────────────────────────────────────────────────────────────────────
s = SB.SimBuoys()
s.load([{"lat": P[0], "lon": P[1], "r": 20, "name": "R 4"}])
V = at(0, 500)                                          # her, 500 m north: near, never passing
s.step(1.0, V[0], V[1], 0, stream(2.0, 90), 10, 4)
b = s._b[SB._key(*P)]
check("3a. a buoy first looked at lies where the stream lays it now (20 m east)",
      near(b["de"], 20) and near(b["dn"], 0), (b["de"], b["dn"]))
for _ in range(120):
    s.step(1.0, V[0], V[1], 0, stream(2.0, 270), 10, 4)
want = 20 - 40 * (1 - math.exp(-1.0))
check("3b. the set turns west: in one time constant (120 s) it has come about 63% of the way, not all of it",
      near(b["de"], want, 0.3), "%.2f m east, want %.2f" % (b["de"], want))
for _ in range(480):
    s.step(1.0, V[0], V[1], 0, stream(2.0, 270), 10, 4)
check("3c. ... and in five, all of it (20 m west)", near(b["de"], -20, 0.3), "%.2f" % b["de"])
for _ in range(600):
    s.step(1.0, V[0], V[1], 0, lambda la, lo: None, 10, 4)
check("3d. at slack (no stream) it comes back to its charted position", math.hypot(b["de"], b["dn"]) < 0.3,
      "%.2f m off" % math.hypot(b["de"], b["dn"]))
FAR = at(0, 3000)                                       # her, 3 km off: the buoy is left alone
for _ in range(10):
    s.step(1.0, FAR[0], FAR[1], 0, stream(2.0, 0), 10, 4)
off_far = math.hypot(b["de"], b["dn"])
check("3e. a buoy beyond BUOY_NEAR_M of her is not moved", off_far < 0.3, "%.2f m" % off_far)
for _ in range(int(SB.BUOY_SETTLED_S) + 5):
    s.step(1.0, FAR[0], FAR[1], 0, stream(2.0, 0), 10, 4)
s.step(1.0, V[0], V[1], 0, stream(2.0, 0), 10, 4)
check("3f. one not looked at for BUOY_SETTLED_S, come within reach: taken as already laid (20 m north) - "
      "not eased from where it was left", near(b["dn"], 20, 0.05), "%.2f m north" % b["dn"])
s0 = SB.SimBuoys()
s0.load([{"lat": P[0], "lon": P[1], "r": 0, "name": "no depth"}])
for _ in range(50):
    s0.step(1.0, V[0], V[1], 0, stream(3.0, 45), 10, 4)
b0 = s0._b[SB._key(*P)]
check("3g. a buoy with no circle (the chart gives no depth) never moves", b0["de"] == 0 and b0["dn"] == 0)
s8 = SB.SimBuoys()
s8.load([{"lat": at(i * 30, 300)[0], "lon": at(i * 30, 300)[1], "r": 10} for i in range(20)])
s8.step(1.0, P[0], P[1], 0, stream(2.0, 90), 10, 4)
moved = sum(1 for q in s8._b.values() if q["t"] is not None)
check("3h. the stream is asked at BUOY_SAMPLES_PER_TICK buoys a step, in turn", moved == SB.BUOY_SAMPLES_PER_TICK,
      "%d of 20 asked" % moved)
for _ in range(2):
    s8.step(1.0, P[0], P[1], 0, stream(2.0, 90), 10, 4)
check("3i. ... and every buoy in reach is asked within a few steps", all(q["t"] is not None for q in s8._b.values()))

# ── 4. A PASS ───────────────────────────────────────────────────────────────────────────────────────────────────────
s = SB.SimBuoys()
s.load([{"lat": P[0], "lon": P[1], "r": 20, "name": "R 4"}])
got = run_line(s, 12, -300, 300, fld=stream(2.0, 180))    # the buoy laid 20 m south; she runs 12 m north of the chart's
check("4a. one pass, written down once", len(got) == 1, [r for _, r in got])
r = got[0][1] if got else {}
check("4b. her hull's least clearance from where the buoy LAY (32 m less her half beam: 30 m), from where it is "
      "CHARTED (10 m), how far off it lay (20 m), its circle", r.get("hull_m") == 30.0 and r.get("chart_hull_m") == 10.0
      and r.get("off_m") == 20.0 and r.get("r_m") == 20.0 and r.get("name") == "R 4" and r.get("strike") is False, r)
check("4c. written down once she has opened PASS_DONE_M from it - 60 m off where it lay, 57 m past it - not when "
      "she leaves PASS_NEAR_M", got and 55 <= got[0][0] <= 59, got and got[0][0])
s = SB.SimBuoys()
s.load([{"lat": P[0], "lon": P[1], "r": 20, "name": "G 3"}])
got = run_line(s, -20, -300, 300, fld=stream(2.0, 180))   # she runs over where it lay
r = got[0][1] if got else {}
check("4d. she runs over where it lay: a STRIKE (0 m), though she passed 18 m off where it is charted",
      len(got) == 1 and r.get("hull_m") == 0.0 and r.get("chart_hull_m") == 18.0 and r.get("strike") is True, r)
tel = s.telemetry()
check("4e. the frame counts it: passes 1, strikes 1, the latest pass", tel["passes"] == 1 and tel["strikes"] == 1
      and tel["last"] and tel["last"][-1]["name"] == "G 3", tel)
s = SB.SimBuoys()
s.load([{"lat": P[0], "lon": P[1], "r": 0, "name": "N 2"}])
got = run_line(s, 10, -100, 100) + run_line(s, 10, 100, -100, hdg=270)   # there and back, never 150 m off
check("4f. there and back past it, never leaving PASS_NEAR_M: TWO passes, each 8 m",
      len(got) == 2 and all(r["hull_m"] == 8.0 for _, r in got), [(x, r["hull_m"]) for x, r in got])
s = SB.SimBuoys()
s.load([{"lat": P[0], "lon": P[1], "r": 0, "name": "N 4"}])
run_line(s, 10, -100, 0)                                # she comes up to it ...
lat, lon = at(0, 400)
left = s.step(1.0, lat, lon, 90, lambda la, lo: None, 10, 4, wall=0.0)   # ... and is out of reach on the next step
check("4g. she leaves PASS_NEAR_M mid-pass: the pass is written down then", len(left) == 1 and left[0]["hull_m"] == 8.0,
      left)
check("4h. ... and only then: nothing more as she stays away",
      not s.step(1.0, lat, lon, 90, lambda la, lo: None, 10, 4) and s.telemetry()["passes"] == 1)

# SHE IS PUT SOMEWHERE ELSE (the operator, 2026-12-14: "The mission status card mistakenly holds onto a buoy even though the
# mission area moves"). At Bellingham the row still read "Erie Harbor No Wake Buoy 143.2 m": the passes outlived the Resets
# and the two port switches since - and that pass was no pass, but the jump of the Reset itself. A NEW BOAT is what the step
# is told (`boat`: each simulator link's own SimVcu): what the last one passed is not hers.
NONE = lambda la, lo: None                               # noqa: E731 - no stream
BOAT1, BOAT2 = object(), object()
s = SB.SimBuoys()
s.load([{"lat": P[0], "lon": P[1], "r": 20, "name": "No Wake"}, {"lat": at(0, 900)[0], "lon": P[1], "r": 0, "name": "G 1"}])
for x in range(-300, 301):                               # the first boat strikes one ...
    lat, lon = at(x, -20)
    s.step(1.0, lat, lon, 90, stream(2.0, 180), 10, 4, wall=0.0, boat=BOAT1)
for x in range(300, 20, -1):                             # ... and is 40 m from it again, nearer every second
    lat, lon = at(x, 20)
    s.step(1.0, lat, lon, 270, stream(2.0, 180), 10, 4, wall=0.0, boat=BOAT1)
tel1 = s.telemetry()
lat, lon = at(0, 1000)
jump = s.step(1.0, lat, lon, 90, stream(2.0, 180), 10, 4, wall=0.0, boat=BOAT2)     # a Reset: another boat, 1 km off
tel2 = s.telemetry()
check("4i. put somewhere else mid-pass (a new boat - Reset, Spawn, a port or vessel switch): that is NO pass of the buoy "
      "she was taken from", tel1["passes"] == 1 and jump == [], (tel1["passes"], jump))
check("4j. ... and what the last boat passed is gone from the frame - passes 0, strikes 0, no last pass - with the buoys "
      "still held, and where they lay", tel1["strikes"] == 1 and tel1["last"][-1]["name"] == "No Wake"
      and (tel2["passes"], tel2["strikes"], tel2["last"]) == (0, 0, []) and tel2["held"] == 2
      and near(s._b[SB._key(*P)]["dn"], -20), tel2)
got = []
for x in range(0, 200):                                  # the new boat's own pass, 98 m past G 1
    lat, lon = at(x, 1000)
    got += s.step(1.0, lat, lon, 90, stream(2.0, 180), 10, 4, wall=0.0, boat=BOAT2)
check("4k. ... the new boat's own pass is her first", len(got) == 1 and got[0]["name"] == "G 1" and got[0]["n"] == 1
      and got[0]["hull_m"] == 98.0 and s.telemetry()["passes"] == 1, got)
s = SB.SimBuoys()
s.load([{"lat": P[0], "lon": P[1], "r": 0, "name": "R 10"}])
for x in range(-100, 6):                                 # over it, and 5 m on: a strike, not opened from yet
    lat, lon = at(x, 0)
    s.step(1.0, lat, lon, 90, NONE, 10, 4, wall=0.0, boat=BOAT1)
lat, lon = at(0, 5000)
cut = s.step(1.0, lat, lon, 90, NONE, 10, 4, wall=7.0, boat=BOAT2)
tel = s.telemetry()
check("4l. a STRIKE she had made and not opened from when she was put somewhere else is written down all the same, for "
      "the session log - and is not the new boat's", len(cut) == 1 and cut[0]["strike"] is True and cut[0]["name"] == "R 10"
      and cut[0]["t"] == 7.0 and (tel["passes"], tel["strikes"], tel["last"]) == (0, 0, []), (cut, tel))
s = SB.SimBuoys()
s.load([{"lat": P[0], "lon": P[1], "r": 0, "name": "R 12"}])
n = 0
for x in range(-100, 60):                                # over it and 60 m on: the strike is written down ...
    lat, lon = at(x, 0)
    n += len(s.step(1.0, lat, lon, 90, NONE, 10, 4, wall=0.0, boat=BOAT1))
lat, lon = at(0, 5000)
again = s.step(1.0, lat, lon, 90, NONE, 10, 4, wall=0.0, boat=BOAT2)
check("4m. ... and one already written down is not written twice", n == 1 and again == [], (n, again))
s = SB.SimBuoys()
for x in range(-100, 6):
    lat, lon = at(x, 0)
    s.step(1.0, lat, lon, 90, NONE, 10, 4, boat=BOAT1)
s.load([{"lat": P[0], "lon": P[1], "r": 0, "name": "R 14"}])
lat, lon = at(0, 5000)
s.step(1.0, lat, lon, 90, NONE, 10, 4, boat=BOAT2)       # put there with the list just in: nothing was passed
check("4n. a boat put down before any buoy was near her: nothing is written, the buoys held",
      s.telemetry()["passes"] == 0 and s.telemetry()["held"] == 1, s.telemetry())

# ── 5. THE STORE ────────────────────────────────────────────────────────────────────────────────────────────────────
s = SB.SimBuoys()
try:
    s.load({"lat": 1})
    refused = False
except ValueError:
    refused = True
check("5a. a body that is not a list is refused", refused)
got = s.load([{"lat": 91, "lon": 0, "r": 5}, {"lat": float("nan"), "lon": 0}, "x", {"lat": P[0]},
              {"lat": P[0], "lon": P[1], "r": 500, "name": "R 6"}, {"lat": P[0], "lon": P[1] + 0.01, "r": "deep"}])
check("5b. a bad buoy is skipped and counted; a circle is capped at R_MAX_M; a radius that is not a number is none",
      got == {"taken": 2, "skipped": 4, "held": 2} and s._b[SB._key(*P)]["r"] == 80.0
      and s._b[SB._key(P[0], P[1] + 0.01)]["r"] == 0.0, got)
s.step(1.0, P[0] + 0.004, P[1], 0, stream(2.0, 90), 10, 4)
b = s._b[SB._key(*P)]
s.load([{"lat": P[0], "lon": P[1], "r": 60, "name": "R 6A"}])
check("5c. a buoy sent again keeps where it lies; its circle and name are refreshed",
      near(b["de"], 80) and b["r"] == 60 and b["name"] == "R 6A", (b["de"], b["r"], b["name"]))
keep = SB.MAX_BUOYS
try:
    SB.MAX_BUOYS = 3
    s = SB.SimBuoys()
    s.step(1.0, P[0], P[1], 0, lambda la, lo: None, 10, 4)
    s.load([{"lat": at(0, 100 * i)[0], "lon": P[1], "r": 5} for i in range(1, 6)])
    kept = sorted(round((q["lat"] - P[0]) * SB.M_PER_DEG) for q in s._b.values())
finally:
    SB.MAX_BUOYS = keep
check("5d. past MAX_BUOYS the buoys furthest from her are dropped", kept == [100, 200, 300], kept)


def boom(la, lo):
    raise RuntimeError("no model")


s = SB.SimBuoys()
s.load([{"lat": P[0], "lon": P[1], "r": 20}])
s.step(1.0, V[0], V[1], 0, boom, 10, 4)
b = s._b[SB._key(*P)]
check("5e. a stream that throws is no stream: the buoy lies at its charted position", b["de"] == 0 and b["dn"] == 0)

# ── 6. THE FRAME'S BLOCK ────────────────────────────────────────────────────────────────────────────────────────────
check("6a. no buoys: no block", SB.SimBuoys().telemetry() is None)
s = SB.SimBuoys()
s.load([{"lat": P[0], "lon": P[1], "r": 20, "name": "R 2"}, {"lat": at(50, 0)[0], "lon": at(50, 0)[1], "r": 0.3},
        {"lat": at(0, 5000)[0], "lon": at(0, 5000)[1], "r": 20}])
s.step(1.0, V[0], V[1], 0, stream(2.0, 90), 10, 4)
tel = s.telemetry()
check("6b. the block: every buoy held, those near her, and ONLY the near buoys laid SHOW_MIN_M or more off "
      "([charted lat, lon, east m, north m])", tel["held"] == 3 and tel["near"] == 2
      and tel["off"] == [[P[0], P[1], 20.0, 0.0]], tel)
GONE = at(0, 4000)                                       # she goes 4 km off: R 2 keeps its place, unasked ...
for _ in range(int(SB.NEAR_EVERY_S) + 1):
    s.step(1.0, GONE[0], GONE[1], 0, stream(2.0, 90), 10, 4)
tel = s.telemetry()
FAR5 = at(0, 5000)
check("6c. ... a buoy she has left behind keeps where it was laid, but is not sent - it is not being laid any more; "
      "the one she has come near is",
      near(s._b[SB._key(*P)]["de"], 20) and tel["near"] == 1
      and tel["off"] == [[round(FAR5[0], 6), round(FAR5[1], 6), 20.0, 0.0]], tel)

# ── 7. THE CONSOLE ──────────────────────────────────────────────────────────────────────────────────────────────────
src = open(os.path.join(APP, "asv_console.py"), encoding="utf-8").read()
h = src[src.find('if path == "/api/sim/buoys":'):]
h = h[:h.find("if path ==", 10)]
check("7a. the route is the simulator's only: refused (409) unless the console is flying the simulator",
      re.search(r'if ENGINE\._mode != "sim":\s*\n\s*return 409', h) is not None)
check("7b. the console's copied build carries the module (BUILD_PY)",
      re.search(r'BUILD_PY = \([^)]*"sim_buoys\.py"', src, re.S) is not None)


def free_port():
    k = socket.socket()
    k.bind(("127.0.0.1", 0))
    p = k.getsockname()[1]
    k.close()
    return p


def api(port, path, body=None, timeout=8):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request("http://127.0.0.1:%d%s" % (port, path), data=data,
                                 headers={"Content-Type": "application/json"} if data else {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode())


def wait_for(port, pred, limit=30.0):
    t0, st = time.time(), None
    while time.time() - t0 < limit:
        try:
            st = api(port, "/api/state", timeout=3)[1]
            if pred(st):
                return st
        except Exception:
            pass
        time.sleep(0.4)
    return st


STATE = ConsoleState()
port = free_port()
srvlog = tempfile.TemporaryFile(mode="w+")
proc = subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none", "--port", str(port),
                         "--no-ais-service", *STATE.args()], cwd=APP, stdout=srvlog, stderr=subprocess.STDOUT)
try:
    st0 = wait_for(port, lambda s: (s.get("status") or {}).get("lat_deg") is not None, limit=60)
    up = bool(st0 and (st0.get("status") or {}).get("lat_deg") is not None)
    check("7c. a simulator console comes up on a scratch port, its own state folder", up)
    if not up:
        raise SystemExit(1)
    api(port, "/api/env", {"enabled": False})                 # a calm run: no stream, whatever the network says
    here = (st0["status"]["lat_deg"], st0["status"]["lon_deg"])
    bz = (here[0] + 40 / SB.M_PER_DEG, here[1])              # a buoy 40 m north of her
    code_bad, ans_bad = api(port, "/api/sim/buoys", {"buoys": 5})
    check("7d. a body whose buoys are not a list is refused (400), saying nothing was loaded",
          code_bad == 400 and "nothing was loaded" in (ans_bad.get("error") or ""), (code_bad, ans_bad))
    code, ans = api(port, "/api/sim/buoys", {"buoys": [{"lat": bz[0], "lon": bz[1], "r": 15, "name": "R 8"},
                                                       {"lat": here[0] + 0.05, "lon": here[1], "r": 15, "name": "far"}]})
    check("7e. a list is taken: both held", code == 200 and ans.get("held") == 2 and ans.get("taken") == 2, ans)
    st = wait_for(port, lambda s: ((s.get("status") or {}).get("sim_buoys") or {}).get("near") == 1)
    sb = (st.get("status") or {}).get("sim_buoys") or {}
    check("7f. the frame carries the block: 2 held, 1 near her, and in a calm run none laid off its charted position",
          sb.get("held") == 2 and sb.get("near") == 1 and sb.get("off") == [] and sb.get("passes") == 0, sb)
    # (she passes it under way: 300 m east, a straight line, the buoy opening from 40 m abeam)
    armed = api(port, "/api/cmd/arm", {"on": True})
    sent = api(port, "/api/cmd/goto", {"lat": here[0], "lon": here[1] + 300 / (SB.M_PER_DEG * math.cos(math.radians(here[0])))})
    st = wait_for(port, lambda s: ((s.get("status") or {}).get("sim_buoys") or {}).get("passes") == 1, limit=90)
    sb = (st.get("status") or {}).get("sim_buoys") or {}
    last = (sb.get("last") or [{}])[-1]
    check("7g. she runs past it: the pass is in the frame - R 8, under 40 m from her hull, laid 0 m off its charted position",
          sb.get("passes") == 1 and last.get("name") == "R 8" and 30 <= (last.get("hull_m") or -1) < 40
          and last.get("off_m") == 0.0 and last.get("strike") is False, (armed[0], sent[0], sent[1].get("error"), last))
    # SHE IS PUT SOMEWHERE ELSE: over a kilometer off, beside another buoy ... and then Reset from beside that one
    away = (here[0] + 0.01, here[1] + 0.01)
    there = lambda s, p: abs(((s.get("status") or {}).get("lat_deg") or 0) - p[0]) < 1e-3                      # noqa: E731
    api(port, "/api/sim/buoys", {"buoys": [{"lat": away[0] + 40 / SB.M_PER_DEG, "lon": away[1], "r": 15, "name": "G 9"}]})
    c_spawn = api(port, "/api/cmd/spawn", {"lat": away[0], "lon": away[1]})[0]
    st = wait_for(port, lambda s: there(s, away) and (s["status"].get("sim_buoys") or {}).get("near") is not None)
    sb_away = (st.get("status") or {}).get("sim_buoys") or {}
    time.sleep(1.0)                                          # (a few ticks beside G 9: a pass of it is under way)
    c_reset = api(port, "/api/cmd/reset", {})[0]
    st = wait_for(port, lambda s: there(s, here) and (s["status"].get("sim_buoys") or {}).get("near") is not None)
    time.sleep(1.0)
    sb_reset = ((api(port, "/api/state")[1]).get("status") or {}).get("sim_buoys") or {}
    check("7j. SPAWNED AWAY, the frame names no buoy she passed before it - and Reset from beside another (G 9), it has "
          "none to name either: passes 0, no last pass, the three buoys still held",
          c_spawn == 200 and c_reset == 200 and all(q.get("held") == 3 and q.get("passes") == 0 and q.get("last") == []
                                                    for q in (sb_away, sb_reset)), (sb_away, sb_reset))
    recs = []
    for f in glob.glob(os.path.join(STATE.path("logs"), "**", "*.jsonl"), recursive=True):
        with open(f, encoding="utf-8") as fh:
            for line in fh:
                try:
                    recs.append(json.loads(line))
                except ValueError:
                    pass
    passes = [q for q in recs if q.get("kind") == "sim_buoy_pass"]
    cmds = [q for q in recs if q.get("kind") == "command" and q.get("path") == "/api/sim/buoys"]
    check("7h. the pass is in the session log (sim_buoy_pass, R 8) - and it alone: neither the Spawn nor the Reset wrote one",
          len(passes) == 1 and passes[0].get("name") == "R 8",
          "%d pass record(s) in %d records: %s" % (len(passes), len(recs), [q.get("name") for q in passes]))
    check("7i. the command record carries a COUNT of the buoys, not the list",
          any((q.get("body") or {}) == {"buoys": 2} for q in cmds), [q.get("body") for q in cmds])
finally:
    proc.terminate()
    try:
        proc.wait(timeout=10)
    except subprocess.TimeoutExpired:
        proc.kill()
    if fails:
        srvlog.seek(0)
        print("--- console output (tail) ---\n" + srvlog.read()[-1500:])

print("\n%s - %d checks, %d failed" % ("all checks passed" if not fails else "FAILED", ran, fails))
sys.exit(1 if fails else 0)
