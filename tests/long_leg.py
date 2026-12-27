"""tests/long_leg.py - the simulated boat keeps to the line of a long leg as closely as to that of a short one.

The operator, 2026-12-27: "Fix the steering".

WHAT THERE WAS. The simulator's line follower (SimVcu.tick) used three map scales on one leg: the one at the leg's middle
latitude for the leg, the one at the middle of the part behind her for her place on it, and the one at the leg's start for
the point it aims at. On a short leg they are the same. On a long diagonal one they are not: 25.7 km at 43 N and she came
to ride 14 m to one side of the line, with the trim that is there for wind and current at its limit from about 10 km up.
Punch Out keeps its clearance from the line, not from where she went. And the page counts a line as run only while she is
within 15 m of it, or four arrival radii, so the last kilometer of such a line was missing from the record of lines run.
And on a line run away from the equator, from about 20 km up, the point it aimed at lay as much as 22 m from the waypoint,
short of it and to one side, where 4 m counts as being there. She circled that point until a current took her past the end,
or until she was paused and resumed: for almost an hour and a half on one survey.

WHAT IT IS NOW. leg_place measures the leg, her place along it and her distance from it with one scale, and the aim point is
a share of the way from one waypoint to the next. A leg is then the line straight in latitude and longitude, which is the
line the page draws, trims and checks (static/js/geodesy.js toEN), whatever its length.

Her distance from a line is measured here by the page's own formula (static/asv.html offTrack), with the boat at the origin
of the frame, and never by the function under test.

    python tests/long_leg.py     # exit 0 = pass, 1 = fail   (in-process: no console, no network; about 6 s)
"""

import importlib.util
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
sys.path.insert(0, APP)        # the app's modules first: tests/currents.py is a SUITE, and would shadow currents.py

fails = 0
ran = 0


def _crash_report(t, e, tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (t.__name__, e))
    print("".join(traceback.format_exception(t, e, tb))[-900:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    sys.stdout.flush()
    os._exit(1)


sys.excepthook = _crash_report             # a death is REPORTED, not silent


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


# Import the console WITHOUT starting anything (nothing runs on import by design).
spec = importlib.util.spec_from_file_location("console_for_long_leg", os.path.join(APP, "asv_console.py"))
A = importlib.util.module_from_spec(spec)
spec.loader.exec_module(A)


class Stream:
    """The stream the simulator asks for each tick: `kn` toward `set_deg`, everywhere. 0 is still water."""

    def __init__(self, kn=0.0, set_deg=0.0):
        self.kn, self.set_deg = kn, set_deg

    def snapshot(self):
        return {"ok": True, "speed_kn": self.kn, "set_deg": self.set_deg, "source": "test"}

    def field_at(self, *a):
        return (self.kn, self.set_deg)

    def update_position(self, *a):
        pass

    def set_ofs(self, *a):
        pass


A.CURRENTS = Stream()
SHIPPED = ("ben_cworker4", "drix08", "drix08_em712", "zboat_1800hs")
HULL = "drix08_em712"                       # the hull a console starts on
A.apply_vessel(A.load_vessel(HULL))
M = 111320.0                                # meters in a degree of latitude, as the page and the simulator have it
LONG_M = 26000.0
DIAGONALS = (47.0, 133.0, 227.0, 313.0)

print("The simulated boat on a long leg:")


def pt(lat, lon):
    return {"lat": lat, "lon": lon}


def leg(bearing_deg, length_m, lat=43.0, lon=-60.0):
    """The two ends of a leg that starts at lat, lon."""
    b = math.radians(bearing_deg)
    dn = length_m * math.cos(b) / M
    middle = math.cos(math.radians(lat + dn / 2.0))
    return pt(lat, lon), pt(lat + dn, lon + length_m * math.sin(b) / (M * middle))


def beside(a, b, share, right_m=0.0):
    """The point `share` of the way from a to b, straight in latitude and longitude, and `right_m` to the right of it."""
    lat, lon = a["lat"] + share * (b["lat"] - a["lat"]), a["lon"] + share * (b["lon"] - a["lon"])
    k = math.cos(math.radians(lat))
    e, n = (b["lon"] - a["lon"]) * k, b["lat"] - a["lat"]
    size = math.hypot(e, n)
    return pt(lat - right_m * e / size / M, lon + right_m * n / size / (M * k))


def off_line(p, a, b):
    """Meters to starboard of the leg a -> b: the page's offTrack, the boat at the origin of the frame."""
    k = math.cos(math.radians(p["lat"]))
    ae, an = (a["lon"] - p["lon"]) * M * k, (a["lat"] - p["lat"]) * M
    be, bn = (b["lon"] - p["lon"]) * M * k, (b["lat"] - p["lat"]) * M
    dx, dy = be - ae, bn - an
    return (dx * an - dy * ae) / math.hypot(dx, dy)


# 1. HER PLACE ON A LEG. Every point of the line straight in latitude and longitude is on the leg, at its share of the
#    length, for a leg of any length and direction in either hemisphere.
def place_worst():
    worst = {"right": 0.0, "along": 0.0, "length": 0.0}
    for lat in (43.0, -36.0, 64.0):
        for length_m in (2.0, 500.0, LONG_M, 60000.0):
            for brg in (0.0, 90.0, 180.0, 270.0) + DIAGONALS:
                a, b = leg(brg, length_m, lat)
                known = A.range_bearing(a["lat"], a["lon"], b["lat"], b["lon"])[0]
                for share in (0.0, 0.25, 0.5, 0.75, 1.0):
                    p = beside(a, b, share)
                    got, along, right = A.leg_place(a, b, p["lat"], p["lon"])
                    worst["right"] = max(worst["right"], abs(right))
                    worst["along"] = max(worst["along"], abs(along - share * known))
                    worst["length"] = max(worst["length"], abs(got - known))
    return worst


worst_place = place_worst()
check("1. A POINT ON THE LINE BETWEEN TWO WAYPOINTS IS ON THE LEG: 0 m to the right and its share of the leg's length "
      "along, within a millimeter, from 2 m to 60 km, in eight directions, at 43 N, 64 N and 36 S; and the leg is as long "
      "as the distance between its ends",
      lambda: all(v < 0.001 for v in worst_place.values()), lambda: worst_place)

A1, B1 = leg(313.0, LONG_M)
_right = [A.leg_place(A1, B1, p["lat"], p["lon"]) for p in (beside(A1, B1, 0.75, 10.0), beside(A1, B1, 0.75, -10.0))]
_ends = [A.leg_place(A1, B1, p["lat"], p["lon"])[1] for p in (beside(A1, B1, -0.01), beside(A1, B1, 1.01))]
check("1b. THE SIDE IS SIGNED AND THE ENDS ARE NOT WALLS: 10 m to starboard reads +10 and to port -10, a point before the "
      "start is a distance below 0 along it, and one past the end a distance above its length",
      lambda: abs(_right[0][2] - 10.0) < 0.02 and abs(_right[1][2] + 10.0) < 0.02
      and abs(_ends[0] + 260.0) < 0.01 and abs(_ends[1] - (LONG_M + 260.0)) < 0.01,
      lambda: {"right": [r[2] for r in _right], "along": _ends})
check("1c. A LEG WITH NO LENGTH HAS NO DIRECTION: 0, 0, 0, and no division by nothing",
      lambda: A.leg_place(A1, A1, 43.5, -60.5) == (0.0, 0.0, 0.0),
      lambda: A.leg_place(A1, A1, 43.5, -60.5))


# 2. A SURVEY'S TWO LINES, WHOLE. She is started short of the first and flies the plan as uploaded: out along one line,
#    across, and back along the next, 100 m from it.
GAP_M = 100.0
B2, A2 = beside(A1, B1, 1.0, GAP_M), beside(A1, B1, 0.0, GAP_M)
start = beside(A1, B1, -200.0 / LONG_M)


def fly_survey():
    v = A.SimVcu(start["lat"], start["lon"])
    v.heading = 313.0
    v.upload_plan([A1, B1, B2, A2], 4.0, "high", completion="loiter")
    v.start()
    lines = {1: (A1, B1), 3: (B2, A2)}
    seen = {1: [], 3: []}                   # (share of the line behind her, meters off it), a tick at a time
    trim = 0.0
    for _ in range(60000):
        v.tick(0.25)
        if v._holding:
            break
        if v._wp_index in lines:
            a, b = lines[v._wp_index]
            size = math.hypot((b["lat"] - a["lat"]), (b["lon"] - a["lon"]) * math.cos(math.radians(v.lat)))
            gone = math.hypot((v.lat - a["lat"]), (v.lon - a["lon"]) * math.cos(math.radians(v.lat))) / size
            if gone * LONG_M > 400.0:       # past the turn onto it
                seen[v._wp_index].append((gone, off_line(pt(v.lat, v.lon), a, b)))
                trim = max(trim, abs(v._xte_i))
    return v, seen, trim


surveyor, flown, most_trim = fly_survey()
most_off = {i: max(abs(o) for _g, o in flown[i]) if flown[i] else None for i in flown}
check("2. SHE KEEPS TO A 26 km DIAGONAL LINE FROM ONE END TO THE OTHER, OUT AND BACK: never 0.1 m off either line of a "
      "survey flown whole, to its very end, and she ends holding at the last waypoint",
      lambda: surveyor._holding and all(flown[i] and flown[i][-1][0] > 0.999 and most_off[i] < 0.1 for i in flown),
      lambda: {"most off, m": most_off, "to": [round(flown[i][-1][0], 4) for i in flown if flown[i]]})
check("2b. THE TRIM IS LEFT FOR THE WIND AND THE CURRENT: in still water it stays under half a degree all the way, of "
      "the vessel's own limit",
      lambda: A.XTE_I_MAX_DEG >= 8.0 and most_trim < 0.5,
      lambda: {"most, deg": round(most_trim, 4), "limit": A.XTE_I_MAX_DEG})


def put_on(a, b, share, right_m=0.0, speed="high", then=()):
    """A simulator under way on the leg a -> b, `share` of the way along it and `right_m` to the right; `then` what follows."""
    p = beside(a, b, share, right_m)
    v = A.SimVcu(p["lat"], p["lon"])
    v.upload_plan([b, *then], 4.0, speed, completion="loiter")
    v.start()
    v._seg_start = pt(a["lat"], a["lon"])
    v.heading = A.range_bearing(a["lat"], a["lon"], b["lat"], b["lon"])[1]
    return v


def rides(a, b, share, seconds=240.0, dt=0.25):
    """Where she is off the leg, starboard positive, after `seconds` of holding it from `share` of the way along."""
    v = put_on(a, b, share)
    for _ in range(int(seconds / dt)):
        v.tick(dt)
    return off_line(pt(v.lat, v.lon), a, b)


# 3. EVERY DIAGONAL, BOTH HEMISPHERES. Three quarters of the way along, where the scales had parted the most.
by_way = {(lat, brg): rides(*leg(brg, LONG_M, lat), 0.75) for lat in (43.0, -36.0) for brg in DIAGONALS}
check("3. ON EVERY DIAGONAL, NORTH AND SOUTH OF THE EQUATOR: put on the line three quarters of the way along, she is "
      "still on it, within 0.1 m, four minutes later",
      lambda: len(by_way) == 8 and all(abs(o) < 0.1 for o in by_way.values()),
      lambda: {"%g at %g" % (k[1], k[0]): round(o, 3) for k, o in by_way.items()})

# 4. EVERY HULL. Each has its own look-ahead, turn rate and trim.
by_hull = {}
for vid in SHIPPED:
    A.apply_vessel(A.load_vessel(vid))
    by_hull[vid] = rides(A1, B1, 0.75)
A.apply_vessel(A.load_vessel(HULL))
check("4. EVERY SHIPPED HULL, with its own look-ahead and trim: within 0.1 m of the line",
      lambda: all(abs(o) < 0.1 for o in by_hull.values()), lambda: {k: round(o, 3) for k, o in by_hull.items()})


# 5. THE POINT SHE AIMS AT, taken as she steers for it: a look-ahead past her place on the leg, never before its start,
#    never past its end.
def aim_from(share, right_m, a=A1):
    v = put_on(A1, B1, share, right_m)
    v._seg_start = pt(a["lat"], a["lon"])
    got = []
    v._steer = lambda desired, dt: got.append(desired + v._xte_i)       # the course, before its slow trim
    here = pt(v.lat, v.lon)
    v.tick(0.25)
    return here, got[0] % 360.0, v._xte_i


def bearing(a, b):
    return A.range_bearing(a["lat"], a["lon"], b["lat"], b["lon"])[1]


AHEAD = A.WP_LOOKAHEAD_M / LONG_M           # the look-ahead, as a share of the leg
aims = {}
for where, share, right_m, at in (("part of the way", 0.4, 15.0, 0.4 + AHEAD), ("before the start", -0.004, 30.0, AHEAD),
                                  ("near the end", 1.0 - 0.4 * AHEAD, -10.0, 1.0)):
    here, aim, _trim = aim_from(share, right_m)
    aims[where] = (aim, bearing(here, beside(A1, B1, at)))
check("5. SHE AIMS AT A POINT OF THE LINE: a look-ahead past her place on it; from before the start, a look-ahead past "
      "the start; with less than a look-ahead left, at the waypoint and no farther",
      lambda: len(aims) == 3 and all(abs((x - y + 540.0) % 360.0 - 180.0) < 0.05 for x, y in aims.values()),
      lambda: {k: [round(x, 2) for x in v] for k, v in aims.items()})
trims = {side: aim_from(0.4, side)[2] for side in (10.0, -10.0)}
check("5b. THE SLOW TRIM BUILDS AGAINST THE SIDE SHE IS ON, by her distance from the line: 10 m to starboard of it turns "
      "her to port, 10 m to port turns her to starboard, by the hull's own gain",
      lambda: all(abs(trims[side] - A.XTE_KI_DEG * side * 0.25) < 0.001 for side in trims) and A.XTE_KI_DEG > 0,
      lambda: {"gain": A.XTE_KI_DEG, "after one tick of 0.25 s": trims})


def aim_with_no_line():
    here, aim, _trim = aim_from(0.999, 5.0, a=B1)
    return aim, bearing(here, B1)


check("5c. A LEG THAT BEGINS AT ITS OWN WAYPOINT HAS NO LINE TO KEEP TO: she steers for the waypoint itself",
      lambda: abs((aim_with_no_line()[0] - aim_with_no_line()[1] + 540.0) % 360.0 - 180.0) < 0.05,
      lambda: dict(zip(("aim", "bearing of the waypoint"), (round(x, 2) for x in aim_with_no_line()))))


# 6. A CURRENT ACROSS THE LINE. She holds a long leg against it as she holds a short one.
def held_in_stream(length_m, share):
    a, b = leg(313.0, length_m)
    return rides(a, b, share, 400.0)


A.CURRENTS = Stream(1.0, 43.0)              # one knot, square across a leg of 313
in_stream = {"26 km": held_in_stream(LONG_M, 0.75), "6 km": held_in_stream(6000.0, 0.2)}
A.CURRENTS = Stream()
check("6. IN A KNOT OF CURRENT ACROSS THE LINE SHE IS WHERE SHE WOULD BE ON A SHORT LEG: within 0.5 m of the line on "
      "both, and within 0.1 m of each other",
      lambda: all(abs(o) < 0.5 for o in in_stream.values()) and abs(in_stream["26 km"] - in_stream["6 km"]) < 0.1,
      lambda: {k: round(o, 3) for k, o in in_stream.items()})


# 7. THE END OF A LONG LINE, at the speed she surveys at. North of the equator the lines run north were the ones that held
#    her, south of it the lines run south, in still water and in a current setting back along the line.
SHORT_M = 300.0
SOON_S = SHORT_M / (A.SPEED_KN["survey"] * 0.514444) + 12.0          # the way there, and 12 s to gather speed and turn


def goes_on(brg, lat, kn=0.0, set_deg=0.0):
    """Seconds from SHORT_M before the end of a long leg until she is on the next one, or None: still there after 5 min."""
    a, b = leg(brg, LONG_M, lat)
    A.CURRENTS = Stream(kn, set_deg)
    v = put_on(a, b, 1.0 - SHORT_M / LONG_M, speed="survey", then=[beside(a, b, 1.0, 150.0)])
    took = None
    for i in range(1200):
        v.tick(0.25)
        if v._wp_index > 0:
            took = (i + 1) * 0.25
            break
    A.CURRENTS = Stream()
    return took


ends = {"%g at %g" % (brg, lat): goes_on(brg, lat) for lat in (43.0, -36.0) for brg in DIAGONALS}
ends["313 at 43, 0.7 kn toward 166"] = goes_on(313.0, 43.0, 0.7, 166.0)
check("7. SHE GOES ON AT THE END OF A LONG LINE: from 300 m short of it she is on the next leg as soon as she can have "
      "sailed there, on every diagonal, north and south of the equator, and with a current setting her back along the line",
      lambda: len(ends) == 9 and all(t is not None and t < SOON_S for t in ends.values()),
      lambda: {"at most, s": round(SOON_S, 1), "took": ends})

print("\n%s (%d ran)" % ("%d CHECK(S) FAILED" % fails if fails else "all checks passed", ran))
sys.stdout.flush()
os._exit(1 if fails else 0)
