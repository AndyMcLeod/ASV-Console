"""tests/sog_order.py - a speed ordered OVER THE GROUND, held by the shaft RPM (2026-11-29).

Andy: "The commanded speeds of ASV vessels are a simple simulation of their speed through water. For DriX in both
configurations a shaft RPM is ordered to match a speed through water that compensates for environmental forcing of
wind/wave/currents ... Generate an interface that allows the user to select speed over ground and allows the SRPM to
change in order to achieve the ordered speed. This also works with BEN, but not the [small-class boat]. for [the small-class boat] stay with the
existing paradigm for now."

WHAT IT WAS. Every hull's whole knots were COMMANDED THROUGH THE WATER (his rule of 2026-10-09: "commanded speed that
environmental forcing will affect"): told 7 kn she made 7 through the water, and 6 over the ground with a knot of
stream on her nose.

WHAT IT IS. A hull whose file says propulsion.speed_order "sog" - the DriX with either gondola, BEN - is ordered OVER
THE GROUND: on a leg the simulator asks the throttle for the speed through the water that makes the order good down
the COURSE she is steered along, in the drift she is set by (sog_hold_kn), and reports the shaft RPM that speed is on
her own curve (propulsion.shaft, shaft_rpm_for). Told 7 kn she makes 7 over the ground, at 8 through the water and more
RPM against that knot of stream, 6 and less with it astern. What she cannot hold she says: at her top she makes less
than ordered, at the slowest she is run - her low - more. The console's own speeds - low, survey, high: the guard's, an
escape's, the hold's - stay through the water on every hull, and the small-class boat is exactly as it was.

THE REVIEW OF THE FIRST CUT (2026-11-29, before it was merged) is checks 4c, 6c-6d, 7d-7f and 9b: asked of the HEADING
the speed and the crab chased each other (BEN's bow swung 6 degrees a tick from a 45 degree crab on); with no floor
BEN was taken to no way on, beam-on to her track; with the floor at the DriX's idle in gear a slow-down to low sped
her up; a spent drift-in's walking pace was reported as an order held; the tick she arrived on stepped her up.

MEASURED (vessels/drix08.json, propulsion.shaft.source): regulated at 6 kn the DriX held 6.0 kn over the ground on every
heading while her RPM ran 1500 to 1830; at a fixed 1650 rpm she made 5.7 kn down a line and 6.8 kn back.

The page's half is tests/sog_order.js - and the two pin sog_hold_kn / sogHoldKn to ONE table (check 4, the same rows).

PROVEN BY MUTATION (sidecar mutants beside the console, 2026-11-29, 22 of 22 killed): the order asked through the water as it stands,
with the drift's sign turned, or without its cross part -> 4, 5; her top or her idle floor reported as held -> 4, 6, 6b;
the floor without its margin -> 4b; a named speed held over the ground -> 2, 7; the arrival tick still an order -> 7b;
every hull given SOG_KEYS -> 2, 8; the curve read under her idle or past her top -> 3; the RPM read off her present
speed, or a cut in gear not at idle -> 7b, 7c; a frame always saying "sog", its stw_kn her speed over the ground, or
the small-class boat's frame given the fields -> 7, 5, 8; the tank's burn back on her speed over the ground -> 10; a
trace field dropped -> 10b; three of the file's refusals removed -> 1b.
⚠ RUN MUTANTS WITH -B: two of one size written in one second share Python's bytecode cache key (mtime to the second,
and the size), and the second then ran the first one's code - one "survived" that way before the rig took it.

    python tests/sog_order.py     # exit 0 = pass, 1 = fail   (in-process: no console, no network)
"""

import copy
import importlib.util
import json
import math
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
sys.path.insert(0, APP)        # the app's modules first: tests/currents.py is a SUITE, and would shadow currents.py

fails = 0
ran = 0
TMP = None                                 # the temp plan folder, once made - removed on a crash too


def _crash_report(t, e, tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (t.__name__, e))
    print("".join(traceback.format_exception(t, e, tb))[-900:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    sys.stdout.flush()
    if TMP:                                # os._exit skips atexit and the rmtree at the end alike
        shutil.rmtree(TMP, ignore_errors=True)
    os._exit(1)


sys.excepthook = _crash_report             # a death is REPORTED, not silent (turn_geometry.js check 30)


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


# Import the console WITHOUT starting anything (nothing runs on import by design). ASV_CONSOLE names a SIDECAR copy for
# a mutation run - beside the real one, which it finds its vessels/ from - so the real source is never the one mutated.
spec = importlib.util.spec_from_file_location("console_for_sog_order",
                                              os.environ.get("ASV_CONSOLE") or os.path.join(APP, "asv_console.py"))
A = importlib.util.module_from_spec(spec)
spec.loader.exec_module(A)

TMP = tempfile.mkdtemp(prefix="asv_sog_order_")
A.MISSION_PATH = os.path.join(TMP, "mission.json")     # never the operator's plan (tests_must_not_write_app_state)
A._MISSION_CACHE = None

print("A speed ordered over the ground, held by the shaft RPM:")

KN = 0.514444
_REAL_CURRENTS = A.CURRENTS


def raw(vid):
    with open(os.path.join(APP, "vessels", vid + ".json"), encoding="utf-8") as f:
        return json.load(f)


def use(vid):
    A.CURRENTS = _REAL_CURRENTS            # apply_vessel re-points the real one at the port's model
    A.apply_vessel(A.load_vessel(vid))


class _Stream:
    """A stream of `kn` setting toward `set_deg`, everywhere."""
    def __init__(self, kn, set_deg):
        self.kn, self.set_deg = kn, set_deg

    def snapshot(self):
        return {"ok": True, "speed_kn": self.kn, "set_deg": self.set_deg, "source": "test"}

    def field_at(self, *a):
        return (self.kn, self.set_deg)

    def update_position(self, *a):
        pass


def run_at(key, stream_kn, set_deg=180.0, settle_s=120, measure_s=60):
    """Northbound on one long leg at `key` in a stream: let her settle, then measure. -> dict of what she did: her
    speed through the water and made good, the last frame, the burn, and over the measured minute the largest swing
    of her bow in one tick (`hstep`, deg), the spread of her speed through the water and of the RPM, the states the
    frames said, how far her bow lies off the leg (`off`, deg, - = to port) and how far she is off the line (`xte`, m)."""
    A.CURRENTS = _Stream(stream_kn, set_deg)
    s = A.SimVcu(43.07, -70.71)
    a0 = (s.lat, s.lon)
    end = A.dest_point(s.lat, s.lon, 0.0, 40000.0)
    s.heading = 0.0
    s.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, key, 2.0, completion="loiter")
    s.start()
    t = None
    for _ in range(4 * settle_s):
        t = s.tick(0.25)
    f0, made, frames, hstep, stws = s.fuel_l, 0.0, [], 0.0, []
    for _ in range(4 * measure_s):
        q, h0 = (s.lat, s.lon), s.heading
        t = s.tick(0.25)
        made += A.range_bearing(q[0], q[1], s.lat, s.lon)[0]
        hstep = max(hstep, abs(((s.heading - h0 + 180.0) % 360.0) - 180.0))
        stws.append(s.sog_kn)
        frames.append(t)
    d_a, brg_a = A.range_bearing(a0[0], a0[1], s.lat, s.lon)
    rpms = [f.get("srpm") for f in frames if f.get("srpm") is not None]
    return {"stw": s.sog_kn, "made": made / measure_s / KN, "t": t, "burn_l": f0 - s.fuel_l,
            "srpm": [f.get("srpm") for f in frames], "hdg": t["heading_deg"], "hstep": hstep,
            "stw_spread": max(stws) - min(stws), "rpm_spread": (max(rpms) - min(rpms)) if rpms else None,
            "states": sorted(set(str(f.get("sog_hold")) for f in frames)),
            "off": ((s.heading + 180.0) % 360.0) - 180.0, "xte": d_a * math.sin(math.radians(brg_a))}


# ── 1. THE FILES ─────────────────────────────────────────────────────────────────────────────────────────────────────
SOG_HULLS = ("drix08_em712", "drix08", "ben_cworker4")
files = {v: raw(v)["propulsion"] for v in SOG_HULLS + ("zboat_1800hs",)}
check("1. THE THREE SHAFT HULLS SAY SO IN THEIR FILES - the DriX with either gondola and BEN: speed_order \"sog\" and a "
      "shaft (an idle RPM, [rpm, kn] points both rising, reaching the hull's own top speed) with its source; the "
      "small-class boat's file has neither, and every file still loads",
      lambda: all(files[v].get("speed_order") == "sog" and isinstance(files[v].get("shaft"), dict)
                  and files[v]["shaft"]["rpm_idle"] > 0 and len(files[v]["shaft"]["points"]) >= 2
                  and files[v]["shaft"]["points"][-1][1] >= files[v]["speeds_kn"]["high"] - 1e-6
                  and len(files[v]["shaft"].get("source", "")) > 80 and isinstance(files[v]["shaft"].get("measured"), bool)
                  for v in SOG_HULLS)
      and "speed_order" not in files["zboat_1800hs"] and "shaft" not in files["zboat_1800hs"]
      and all(A.load_vessel(v)["id"] == v for v in files),
      lambda: "; ".join("%s %s %s" % (v, files[v].get("speed_order"), (files[v].get("shaft") or {}).get("points")) for v in files))


def refused(mutate):
    v = copy.deepcopy(raw("drix08"))
    mutate(v["propulsion"])
    try:
        A.validate_vessel(v, "test")
        return None
    except ValueError as e:
        return str(e)
    except Exception as e:                 # NOT a refusal in words - the vessel picker catches a ValueError only
        return "RAISED %s" % type(e).__name__


def _set(k, val):
    def f(p):
        p[k] = val
    return f


def _shaft(**kw):
    def f(p):
        p["shaft"] = dict(p["shaft"], **kw)
    return f


def _no_shaft(p):
    del p["shaft"]


def _stw_no_shaft(p):
    del p["shaft"]
    del p["speed_order"]


def _shaft_only(p):
    del p["speed_order"]


bad = {
    "order word": refused(_set("speed_order", "fast")),
    "sog, no shaft": refused(_no_shaft),
    "idle 0": refused(_shaft(rpm_idle=0)),
    "idle a string": refused(_shaft(rpm_idle="1010")),
    "one point": refused(_shaft(points=[[1280, 4.566]])),
    "rpm falling": refused(_shaft(points=[[3080, 4.566], [1280, 11.603]])),
    "kn falling": refused(_shaft(points=[[1280, 11.603], [3080, 11.7], [3200, 11.6]])),
    "under the idle": refused(_shaft(points=[[900, 3.1], [3080, 11.603]])),
    "a NaN": refused(_shaft(points=[[1280, float("nan")], [3080, 11.603]])),
    "a bool": refused(_shaft(points=[[1280, True], [3080, 11.603]])),
    "short of her top": refused(_shaft(points=[[1280, 4.566], [3080, 11.0]])),
    "not a list": refused(_shaft(points="1280:4.566")),
    # (the review, 2026-11-29: each of these was accepted or RAISED when its test was taken out of the validator)
    "kn level": refused(_shaft(points=[[1280, 4.566], [2000, 4.566], [3080, 11.603]])),   # a flat stretch divides by zero
    "kn zero": refused(_shaft(points=[[1010, 0.0], [3080, 11.603]])),
    "the shaft a list": refused(_set("shaft", [])),
    "an rpm past a float": refused(_shaft(points=[[1280, 4.566], [10 ** 400, 11.603]])),
    "an idle past a float": refused(_shaft(rpm_idle=10 ** 400)),
}
ok_shapes = {"stw, no shaft": refused(_stw_no_shaft), "a shaft alone (through the water, its RPM shown)": refused(_shaft_only),
             "stw said": refused(_set("speed_order", "stw"))}
check("1b. A WRONG SHAPE IS REFUSED IN WORDS, never read and never a crash (these numbers set the RPM she reports): an "
      "unknown order word, \"sog\" with no shaft, an idle that is 0 or a string, one point, RPM or knots not rising - "
      "level counts, the curve is divided by its rise - a point under the idle, a NaN, a bool, a speed of zero, a "
      "curve stopping short of the hull's top speed, points or a shaft that are not what they should be, an integer "
      "past a float's range - and ACCEPTED: no order and no shaft, a shaft with no order, \"stw\" said",
      lambda: all(isinstance(m, str) and "propulsion." in m for m in bad.values())
      and "short of the hull's top speed" in bad["short of her top"] and "needs propulsion.shaft" in bad["sog, no shaft"]
      and all(m is None for m in ok_shapes.values()),
      lambda: "refused %d of %d; not refused: %s; accepted-but-refused: %s" % (
          sum(1 for m in bad.values() if m), len(bad), [k for k, m in bad.items() if not m],
          {k: m for k, m in ok_shapes.items() if m}))

# ── 2. WHICH SPEEDS ARE OVER THE GROUND ──────────────────────────────────────────────────────────────────────────────
WANT_KEYS = {"drix08_em712": [str(n) for n in range(4, 11)], "drix08": [str(n) for n in range(4, 12)],
             "ben_cworker4": [str(n) for n in range(2, 6)], "zboat_1800hs": []}
got_keys = {}
for vid in WANT_KEYS:
    use(vid)
    got_keys[vid] = (sorted(A.SOG_KEYS, key=lambda k: (not k.isdigit(), int(k) if k.isdigit() else 0, k)), A.SHAFT is not None,
                     [k for k in ("low", "survey", "high") if k in A.SOG_KEYS])
check("2. THE OPERATOR'S WHOLE KNOTS ARE THE ONES ORDERED OVER THE GROUND (SOG_KEYS: DriX EM712 4-10, EM2040 4-11, BEN "
      "2-5) - never a named speed: low, survey and high stay through the water on every hull - and the small-class "
      "boat has none and no shaft",
      lambda: all(got_keys[v][0] == WANT_KEYS[v] and got_keys[v][2] == [] for v in WANT_KEYS)
      and all(got_keys[v][1] for v in SOG_HULLS) and not got_keys["zboat_1800hs"][1],
      lambda: "; ".join("%s %s" % (v, got_keys[v][0]) for v in WANT_KEYS))

# ── 3. THE SHAFT'S CURVE ─────────────────────────────────────────────────────────────────────────────────────────────
use("drix08")
r2040 = [A.shaft_rpm_for(k) for k in (8.0, 11.5, 4.566, 11.603, 7.0, 0.0, -1.0, 20.0, 3.0, float("nan"))]
law2040 = lambda kn: (kn + 0.4379785211023674) / 0.003909372453612787        # the Fuel planner's measured law
use("drix08_em712")
r712 = [A.shaft_rpm_for(k) for k in (7.0, 3.811, 7.695, 8.0, 9.0, 10.0, 12.0, 2.0)]
law712 = lambda kn: (kn - 1.1347810132138756) / 0.0026240783000814768         # the 2024 trials' law
use("ben_cworker4")
rben = [A.shaft_rpm_for(k) for k in (5.5, 2.0, 4.0, 1.0)]
use("zboat_1800hs")
rz = A.shaft_rpm_for(3.0)
check("3. THE SHAFT RPM FOR A SPEED THROUGH THE WATER, off each hull's own curve: the EM2040's is the Fuel planner's "
      "measured law (8 kn 2158 rpm - the planner's own figure - her 11.5 kn top 3054) and the EM712's the 2024 law to "
      "2500 rpm (7 kn 2235) then a line to Andy's 10 kn at 3100; never under her idle (no way on, a negative, a speed "
      "below the idle's) nor over her last point (20 kn); BEN's estimate 5.5 kn at 3200; no shaft, no RPM",
      lambda: abs(r2040[0] - 2158) < 1 and abs(r2040[1] - 3054) < 1 and r2040[2] == 1280 and r2040[3] == 3080
      and abs(r2040[4] - law2040(7.0)) < 0.6 and r2040[5] == 1010 and r2040[6] == 1010 and r2040[7] == 3080
      and r2040[8] == 1010 and r2040[9] == 1010
      and abs(r712[0] - law712(7.0)) < 0.6 and abs(r712[0] - 2235) < 1 and r712[1] == 1020 and r712[2] == 2500
      and abs(r712[3] - 2579.4) < 0.5 and abs(r712[4] - 2839.7) < 0.5 and r712[5] == 3100 and r712[6] == 3100
      and r712[7] == 1010
      and rben[0] == 3200 and abs(rben[1] - 1164) < 1.5 and abs(rben[2] - 2327) < 1.5 and rben[3] == 850
      and rz is None,
      lambda: "EM2040 %s | EM712 %s | BEN %s | small-class %s" % (
          [round(x, 1) for x in r2040], [round(x, 1) for x in r712], [round(x, 1) for x in rben], rz))

# ── 4. THE ARITHMETIC, ONE TABLE WITH THE PAGE (tests/sog_order.js check 1 holds the same rows) ──────────────────────
# (order kn, COURSE deg, drift east m/s, drift north m/s, floor kn, top kn) -> (kn through the water, state)
S1 = 1.0 * KN                                # a 1 kn stream, in m/s
S45 = math.sin(math.radians(45.0))
TABLE = [
    ((7.0, 0.0, 0.0, 0.0, 4.0, 10.0), (7.0, "holding")),                 # slack water: the order itself
    ((7.0, 0.0, 0.0, -S1, 4.0, 10.0), (8.0, "holding")),                 # 1 kn on her nose
    ((7.0, 0.0, 0.0, S1, 4.0, 10.0), (6.0, "holding")),                  # 1 kn astern
    ((7.0, 0.0, S1, 0.0, 4.0, 10.0), (math.sqrt(50.0), "holding")),      # 1 kn across her course: hypot, the bow crabbed
    ((7.0, 0.0, 0.0, -3.5 * KN, 4.0, 10.0), (10.0, "top")),              # more than her top: she runs at it
    ((9.0, 0.0, 3.0 * KN, -3.0 * KN, 4.0, 10.0), (10.0, "top")),         # ... with a set across her too
    ((4.0, 0.0, 0.0, 2.0 * KN, 4.0, 10.0), (4.0, "floor")),              # less than her low: she is run at that
    ((4.0, 0.0, 0.0, 1.5 * KN, 2.0, 5.5), (2.5, "holding")),             # ... which a hull with a lower low still holds
    ((2.0, 0.0, 0.0, 3.0 * KN, 2.0, 5.5), (2.0, "floor")),               # the drift down her course past the order
    ((2.0, 0.0, 2.5 * KN * math.sin(math.radians(20.0)), 2.5 * KN * math.cos(math.radians(20.0)), 2.0, 5.5),
     (2.0, "floor")),                                                    # ... and on her quarter: never beam-on, never 0
    ((3.0, 0.0, 4.0 * KN, 0.0, 2.0, 10.0), (5.0, "holding")),            # a set across her past the order: 3-4-5
    ((2.0, 0.0, 0.0, 6.0 * KN, 2.0, 5.5), (2.0, "floor")),               # ... far past it: never 4 kn "to hold 2"
    ((3.0, 0.0, 3.6 * KN, 2.0 * KN, 2.0, 10.0), (4.0, "floor")),         # the crab's stop: no slower than 3.6 / 0.9
    ((3.0, 0.0, 5.4 * KN, 2.9 * KN, 2.0, 5.5), (5.5, "floor")),          # ... which her top still bounds (5.4 / 0.9 = 6)
    ((7.0, 45.0, -S1 * S45, -S1 * S45, 4.0, 10.0), (8.0, "holding")),    # on any course: 1 kn on her nose, heading NE
    ((6.0, 270.0, 1.5 * KN, 0.0, 4.0, 10.0), (7.5, "holding")),          # ... and heading west into 1.5 kn
]
got4 = [A.sog_hold_kn(*args) for args, _ in TABLE]
check("4. THE SPEED THROUGH THE WATER THAT MAKES THE ORDER DOWN HER COURSE (sog_hold_kn, the table tests/sog_order.js "
      "holds too): the order in slack water; the stream's knot more on her nose and less astern; hypot(order, set) "
      "with it across her; her top when it wants more (\"top\"); her low when it wants less (\"floor\") - and when "
      "the drift down her course is the order or more, dead astern or on her quarter, where the first cut took a hull "
      "to a stop; no slower than keeps the crab inside its stop; on any course",
      lambda: all(abs(g[0] - w[0]) < 1e-9 and g[1] == w[1] for g, (_, w) in zip(got4, TABLE)),
      lambda: "; ".join("%.4f %s" % g for g in got4))
floors = {}
for vid in SOG_HULLS:
    use(vid)
    floors[vid] = (A.sog_floor_kn(), A.SPEED_KN["low"], A.SPEED_KN["high"])
check("4b. THE SLOWEST SHE IS RUN IS HER LOW - the DriX 4.0 kn with either gondola, BEN 2.0 - the slowest speed her "
      "file gives her and the guard's own slow-down, under her top on every hull; NOT her idle in gear (3.30 kn on the "
      "EM712, which a slow-down to low then beat) and never nothing",
      lambda: floors["drix08"][0] == 4.0 and floors["drix08_em712"][0] == 4.0 and floors["ben_cworker4"][0] == 2.0
      and all(f[0] == f[1] and 0 < f[0] < f[2] for f in floors.values()),
      lambda: "; ".join("%s floor %.2f low %.2f top %.2f" % ((v,) + floors[v]) for v in floors))
import inspect
tick_src = inspect.getsource(A.SimVcu.tick)
check("4c. THE SPEED IS ASKED OF THE COURSE, AND THE CRAB'S STOP IS THE FOLLOWER'S OWN: the tick hands sog_hold_kn the "
      "course it steers for - never her heading - and SOG_CRAB_MAX_SIN is the 0.9 its line-follower clamps the crab at",
      lambda: A.SOG_CRAB_MAX_SIN == 0.9 and tick_src.count("clamp(d_cross / v_thru, -0.9, 0.9)") == 2
      and "sog_hold_kn(target_kn, course," in tick_src and "sog_hold_kn(target_kn, self.heading" not in tick_src,
      lambda: "SOG_CRAB_MAX_SIN %s; clamps in tick %d" % (A.SOG_CRAB_MAX_SIN, tick_src.count("clamp(d_cross / v_thru, -0.9, 0.9)")))

# ── 5. THE SIMULATOR HOLDS IT ────────────────────────────────────────────────────────────────────────────────────────
use("drix08_em712")
slack = run_at("7", 0.0)
head = run_at("7", 1.0, 180.0)
stern = run_at("7", 1.0, 0.0)
beam = run_at("7", 1.0, 90.0)


def held(r, stw, rpm):
    return (abs(r["made"] - 7.0) < 0.03 and abs(r["stw"] - stw) < 0.03 and abs(r["t"]["sog_kn"] - 7.0) < 0.05
            and abs(r["t"]["srpm"] - rpm) <= 3 and r["t"]["speed_order"] == "sog" and r["t"]["sog_hold"] == "holding"
            and abs(r["t"]["stw_kn"] - stw) < 0.03)


check("5. TOLD 7 KN SHE MAKES 7 OVER THE GROUND, AND THE SHAFT CHANGES TO DO IT (the EM712, a long leg north): slack "
      "water 7.0 through the water at 2235 rpm; a knot on her nose 8.0 and 2579 rpm; a knot astern 6.0 and 1854; a "
      "knot on her beam 7.07, her bow crabbed into it - the frame saying speed_order \"sog\", sog_hold \"holding\", "
      "her speed through the water and the RPM",
      lambda: held(slack, 7.0, 2235) and held(head, 8.0, 2579) and held(stern, 6.0, 1854)
      and held(beam, math.sqrt(50.0), 2262) and 350.0 < beam["hdg"] < 353.5,
      lambda: "; ".join("%s made %.2f stw %.2f rpm %s %s" % (n, r["made"], r["stw"], r["t"].get("srpm"), r["t"].get("sog_hold"))
                        for n, r in (("slack", slack), ("head", head), ("stern", stern), ("beam", beam)))
              + "; beam hdg %.1f" % beam["hdg"])
check("5b. THE FUEL FOLLOWS THE SHAFT, NOT THE ORDER: over the same minute at the same 7 kn over the ground she burns "
      "MORE against the knot of stream than in slack water and LESS with it astern (the burn is her speed through the "
      "water's: 8, 7 and 6 kn)",
      lambda: head["burn_l"] > slack["burn_l"] * 1.05 and stern["burn_l"] < slack["burn_l"] * 0.95 and slack["burn_l"] > 0,
      lambda: "head %.4f L, slack %.4f L, stern %.4f L" % (head["burn_l"], slack["burn_l"], stern["burn_l"]))

# ── 6. WHAT SHE CANNOT HOLD, SHE SAYS ────────────────────────────────────────────────────────────────────────────────
top = run_at("7", 3.5, 180.0)                  # wants 10.5 through the water: she has 10
idle = run_at("4", 2.0, 0.0)                   # wants 2.0: she is run no slower than her 4.0 kn low
check("6. AT HER TOP SHE MAKES LESS THAN ORDERED AND SAYS SO: 7 kn ordered with 3.5 kn on her nose is 10.0 through the "
      "water (her top, 3100 rpm), 6.5 over the ground, sog_hold \"top\" - not a held 7",
      lambda: abs(top["stw"] - 10.0) < 0.03 and abs(top["made"] - 6.5) < 0.05 and top["t"]["sog_hold"] == "top"
      and top["t"]["srpm"] == 3100 and top["t"]["speed_order"] == "sog",
      lambda: "stw %.2f made %.2f %s rpm %s" % (top["stw"], top["made"], top["t"].get("sog_hold"), top["t"].get("srpm")))
check("6b. AT THE SLOWEST SHE IS RUN SHE MAKES MORE THAN ORDERED AND SAYS SO: 4 kn ordered with 2 kn astern wants 2.0 "
      "through the water, and she is run at her 4.0 kn low - 6.0 over the ground, sog_hold \"floor\", the shaft at the "
      "RPM that makes 4.0 kn on her curve (1092), not at an idle that makes some other speed",
      lambda: abs(idle["stw"] - 4.0) < 0.03 and abs(idle["made"] - 6.0) < 0.05 and idle["t"]["sog_hold"] == "floor"
      and abs(idle["t"]["srpm"] - 1092) <= 2 and idle["t"]["speed_order"] == "sog",
      lambda: "stw %.2f made %.2f %s rpm %s" % (idle["stw"], idle["made"], idle["t"].get("sog_hold"), idle["t"].get("srpm")))

# ── 6c-6d. THE REVIEW: NEVER TO A STOP, AND NO HUNTING ───────────────────────────────────────────────────────────────
use("ben_cworker4")
b_astern = run_at("2", 2.0, 0.0)               # the stream astern AT the order: the first cut took her to no way on
b_quarter = run_at("2", 2.5, 20.0)             # ... and on her quarter: it laid her beam-on to the leg
check("6c. A HULL IS NEVER TAKEN TO A STOP (BEN, with no measured slow-down - the first cut gave her no floor at all): "
      "told 2 kn with 2 kn astern she keeps her 2.0 kn low, her bow on the leg, 4.0 over the ground, and says "
      "\"floor\"; with 2.5 kn on her quarter she keeps it too, her bow 25 degrees off the leg into the set - where the "
      "first cut laid her 90 degrees off it at 0.86 kn - and stays on her line",
      lambda: abs(b_astern["stw"] - 2.0) < 0.02 and abs(b_astern["made"] - 4.0) < 0.05 and b_astern["states"] == ["floor"]
      and abs(b_astern["off"]) < 0.5 and abs(b_astern["xte"]) < 0.5
      and abs(b_quarter["stw"] - 2.0) < 0.02 and b_quarter["states"] == ["floor"] and abs(b_quarter["off"] + 25.3) < 1.0
      and abs(b_quarter["xte"]) < 0.5 and b_quarter["stw_spread"] < 0.01,
      lambda: "astern: stw %.2f made %.2f %s off %.1f xte %.2f; quarter: stw %.2f made %.2f %s off %.1f xte %.2f" % (
          b_astern["stw"], b_astern["made"], b_astern["states"], b_astern["off"], b_astern["xte"],
          b_quarter["stw"], b_quarter["made"], b_quarter["states"], b_quarter["off"], b_quarter["xte"]))
HUNT = (("ben_cworker4", "2", 2.0, 90.0, math.hypot(2.0, 2.0), -45.0),          # (hull, key, stream kn, set deg, stw, bow)
        ("ben_cworker4", "3", 2.5, 70.0, 3.18, -47.6),
        ("drix08", "4", 3.5, 75.0, 4.58, -47.5),
        ("drix08_em712", "5", 4.0, 70.0, 5.23, -46.0))
hunt = []
for vid, key, skn, sdeg, want_stw, want_off in HUNT:
    use(vid)
    hunt.append((run_at(key, skn, sdeg), float(key), want_stw, want_off))
check("6d. THE SPEED AND THE CRAB DO NOT CHASE EACH OTHER: with the set across her strong enough to crab her 45 "
      "degrees and more - BEN at 2 and 3 kn, the DriX at 4 and 5 - she settles: her bow still to a hundredth of a "
      "degree a tick, her speed through the water and her RPM steady, the order made good, on her line. Asked of her "
      "HEADING, as the first cut asked it, her bow swung 6 degrees on every tick from a 45 degree crab on",
      lambda: all(r["hstep"] < 0.02 and r["stw_spread"] < 0.01 and r["rpm_spread"] <= 1 and r["states"] == ["holding"]
                  and abs(r["made"] - order) < 0.03 and abs(r["xte"]) < 0.3 and abs(r["stw"] - w_stw) < 0.02
                  and abs(r["off"] - w_off) < 1.0 for r, order, w_stw, w_off in hunt),
      lambda: "; ".join("%s %s: bow step %.3f, stw %.2f (+-%.3f), rpm +-%s, made %.2f, off %.1f, xte %.2f, %s" % (
          HUNT[i][0], HUNT[i][1], r["hstep"], r["stw"], r["stw_spread"], r["rpm_spread"], r["made"], r["off"], r["xte"],
          r["states"]) for i, (r, _o, _s, _f) in enumerate(hunt)))
use("drix08_em712")

# ── 7. THE CONSOLE'S OWN SPEEDS STAY THROUGH THE WATER ───────────────────────────────────────────────────────────────
low = run_at("low", 1.0, 180.0)
high = run_at("high", 1.0, 0.0)
check("7. A NAMED SPEED IS THROUGH THE WATER ON EVERY HULL - the guard's LOW, an escape's HIGH: told low with a knot on "
      "her nose she makes 4.0 through the water and 3.0 over the ground; told high with a knot astern, 10.0 and 11.0 - "
      "the frame saying speed_order \"stw\" and no hold, the RPM that speed's own (1092, 3100)",
      lambda: abs(low["stw"] - 4.0) < 0.03 and abs(low["made"] - 3.0) < 0.05 and low["t"]["speed_order"] == "stw"
      and low["t"]["sog_hold"] is None and abs(low["t"]["srpm"] - 1092) <= 2
      and abs(high["stw"] - 10.0) < 0.03 and abs(high["made"] - 11.0) < 0.05 and high["t"]["speed_order"] == "stw"
      and high["t"]["srpm"] == 3100,
      lambda: "low stw %.2f made %.2f %s rpm %s; high stw %.2f made %.2f %s" % (
          low["stw"], low["made"], low["t"].get("speed_order"), low["t"].get("srpm"), high["stw"], high["made"],
          high["t"].get("speed_order")))


def hold_frames(key, stream_kn):
    """A short leg north to a hold point in a stream on her nose: the frames once she is holding."""
    A.CURRENTS = _Stream(stream_kn, 180.0)
    s = A.SimVcu(43.07, -70.71)
    end = A.dest_point(s.lat, s.lon, 0.0, 150.0)
    s.heading = 0.0
    s.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, key, 2.0, completion="loiter", hold_clear_m=60.0)
    s.start()
    out = []
    for _ in range(4 * 240):
        t = s.tick(0.25)
        if t["holding"]:
            out.append(t)
    return out


hf = hold_frames("7", 1.0)
check("7b. A HOLD IS NOT AN ORDER OVER THE GROUND: once she station-keeps at the end of a leg flown at 7 kn, every "
      "frame says speed_order \"stw\" and no sog_hold - the way back onto station is the hold's own speed through "
      "the water, as it was - and the shaft reads her idle THE MOMENT no way is asked, while she still carries it "
      "(the frames right after she arrives: 5 kn and more through the water, the shaft at 1010)",
      lambda: len(hf) > 100 and all(f["speed_order"] == "stw" and f["sog_hold"] is None for f in hf)
      and sum(1 for f in hf if f["srpm"] == 1010 and f["stw_kn"] > 5.0) >= 3
      and all(1010 <= f["srpm"] <= 3100 for f in hf),
      lambda: "%d holding frames; orders %s; rpm %s..%s; at idle with way on: %d" % (
          len(hf), sorted(set(f["speed_order"] for f in hf)), min(f["srpm"] for f in hf) if hf else None,
          max(f["srpm"] for f in hf) if hf else None, sum(1 for f in hf if f["srpm"] == 1010 and f["stw_kn"] > 5.0)))


def cut_frames(vid, key0, key1, secs=40, stream_kn=0.0, set_deg=180.0):
    """A long leg north at `key0` (slack water, or the stream given); then `key1` commanded live. -> the frames from
    the command on."""
    use(vid)
    A.CURRENTS = _Stream(stream_kn, set_deg)
    s = A.SimVcu(43.07, -70.71)
    end = A.dest_point(s.lat, s.lon, 0.0, 40000.0)
    s.heading = 0.0
    s.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, key0, 2.0, completion="loiter")
    s.start()
    for _ in range(4 * 60):
        s.tick(0.25)
    s.set_speed(key1)
    return [s.tick(0.25) for _ in range(4 * secs)]


cut = cut_frames("drix08_em712", "8", "4")
over = [f for f in cut if f["stw_kn"] > 4.5]
bcut = cut_frames("ben_cworker4", "5", "3")
fcut = cut_frames("drix08_em712", "10", "4", stream_kn=1.5, set_deg=0.0)      # 1.5 kn astern: 4 kn asks 2.5, she is run at her 4.0 low
fover = [f for f in fcut if f["stw_kn"] > 4.5]
check("7c. A SLOWER SPEED TOLD TO A HULL THAT SLOWS IN GEAR PUTS THE SHAFT AT IDLE UNTIL SHE IS DOWN, as her logs show "
      "it: the EM712 cut from 8 kn to 4 reads 1010 rpm on every frame she is more than half a knot over, then the "
      "1092 rpm that holds 4 kn - never the 4 kn RPM while she still makes 8 - and those frames say she is "
      "\"settling\" to the order, never that it is \"holding\" (the first cut said holding at 8 kn) - nor, cut from "
      "10 kn toward her 4 kn low with 1.5 kn astern, that she is at her \"floor\" while she still makes 9 (the lab "
      "found the card reading AT HER SLOWEST there); BEN, with no measured slow-down, comes down on the engine's ramp "
      "and reads her new speed's RPM from the order",
      lambda: len(over) > 20 and all(f["srpm"] == 1010 for f in over)
      and all(f["sog_hold"] == "settling" and f["speed_order"] == "sog" for f in over)
      and len(fover) > 20 and all(f["sog_hold"] == "settling" and f["speed_order"] == "sog" for f in fover)
      and fcut[-1]["sog_hold"] == "floor" and abs(fcut[-1]["stw_kn"] - 4.0) < 0.03
      and abs(cut[-1]["stw_kn"] - 4.0) < 0.03 and abs(cut[-1]["srpm"] - 1092) <= 2 and cut[-1]["sog_hold"] == "holding"
      and abs(bcut[0]["srpm"] - 1746) <= 2 and abs(bcut[-1]["stw_kn"] - 3.0) < 0.03 and abs(bcut[-1]["srpm"] - 1746) <= 2,
      lambda: "EM712: %d frames over, rpm there %s, said %s; ends %.2f kn %s rpm %s; BEN first %s rpm, ends %.2f kn %s rpm" % (
          len(over), sorted(set(f["srpm"] for f in over)), sorted(set(str(f["sog_hold"]) for f in over)),
          cut[-1]["stw_kn"], cut[-1]["srpm"], cut[-1]["sog_hold"], bcut[0]["srpm"], bcut[-1]["stw_kn"], bcut[-1]["srpm"]))


# ── 7d. THE REVIEW: A SLOW-DOWN TO LOW IS NEVER FASTER THAN THE ORDER IT REPLACES ────────────────────────────────────
def then_low(vid, key, stream_kn):
    """A long leg north at `key` with the stream astern, settled; then the guard's `low`, settled. -> (kn made good
    at the order, at low)."""
    use(vid)
    A.CURRENTS = _Stream(stream_kn, 0.0)
    s = A.SimVcu(43.07, -70.71)
    end = A.dest_point(s.lat, s.lon, 0.0, 40000.0)
    s.heading = 0.0
    s.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, key, 2.0, completion="loiter")
    s.start()
    t0 = t1 = None
    for _ in range(4 * 120):
        t0 = s.tick(0.25)
    s.set_speed("low")
    for _ in range(4 * 120):
        t1 = s.tick(0.25)
    return t0["sog_kn"], t1["sog_kn"]


LOWS = (("drix08_em712", "4", 0.7), ("drix08_em712", "5", 1.5), ("drix08_em712", "4", 2.0), ("drix08", "4", 0.1),
        ("ben_cworker4", "2", 1.0), ("ben_cworker4", "3", 2.0))
lows = [then_low(*c) for c in LOWS]
check("7d. THE GUARD'S SLOW-DOWN NEVER SPEEDS HER UP: with the stream astern, told her slowest whole knots and then "
      "low, she is no faster over the ground at low on any shaft hull - an order is never run slower through the water "
      "than low itself. With the floor at her idle in gear the EM712, told 4 kn with 0.7 kn astern, went from 4.0 kn "
      "over the ground to 4.7 at \"low\"",
      lambda: all(b <= a + 0.02 for a, b in lows),
      lambda: "; ".join("%s %s, %.1f kn astern: %.2f -> low %.2f" % (c + ab) for c, ab in zip(LOWS, lows)))


# ── 7e-7f. THE REVIEW: A DRIFT-IN, A SPENT COAST AND THE TICK SHE ARRIVES ON ─────────────────────────────────────────
def approach_frames(key, stream_kn, set_deg, leg_m, coast_from_m=None):
    """A short leg north to a hold point: every frame, tagged leg / coasting / capped (a spent coast) / holding."""
    use("drix08_em712")
    A.CURRENTS = _Stream(stream_kn, set_deg)
    s = A.SimVcu(43.07, -70.71)
    end = A.dest_point(s.lat, s.lon, 0.0, leg_m)
    s.heading = 0.0
    kw = {"coast_from_m": coast_from_m} if coast_from_m else {}
    s.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, key, 2.0, completion="loiter", hold_clear_m=60.0, **kw)
    s.start()
    out = []
    for _ in range(4 * 600):
        t = s.tick(0.25)
        tag = "coasting" if t["drifting"] else "holding" if t["holding"] else "capped" if s._coast_spent else "leg"
        out.append((tag, t))
        if tag == "holding" and sum(1 for g, _ in out if g == "holding") > 8:
            break
    return out


af = approach_frames("7", 0.0, 180.0, 400.0, coast_from_m=120.0)
tagged = lambda fr, g: [t for tag, t in fr if tag == g]
co, cap, ho = tagged(af, "coasting"), tagged(af, "capped"), tagged(af, "holding")
after_coast = next((t for i, (tag, t) in enumerate(af) if i and af[i - 1][0] == "coasting" and tag != "coasting"), None)
check("7e. A DRIFT-IN AND A SPENT COAST ARE NO ORDER OVER THE GROUND, and the frame does not say they are: while she "
      "drifts in, and at the walking pace a spent coast is capped to, every frame says speed_order \"stw\" and no "
      "sog_hold, the shaft at its idle - through the tick the coast ends in and the tick she arrives on. The first cut "
      "said \"sog\", \"holding\" for the two minutes she crept in at 1 kn under a 7 kn order, and the page's guard "
      "walked her at 7",
      lambda: len(co) > 50 and len(cap) > 100 and len(ho) > 3
      and all(t["speed_order"] == "stw" and t["sog_hold"] is None and t["srpm"] == 1010 for t in co + cap)
      and all(t["stw_kn"] <= 1.05 for t in cap)
      and after_coast is not None and after_coast["srpm"] == 1010
      and ho[0]["srpm"] == 1010 and ho[0]["stw_kn"] <= cap[-1]["stw_kn"] + 0.01,
      lambda: "coasting %d, capped %d (%.1f s), said %s; rpm coasting %s capped %s; after the coast %s rpm; arrival %s rpm at %.2f kn" % (
          len(co), len(cap), len(cap) * 0.25, sorted(set((t["speed_order"], str(t["sog_hold"])) for t in co + cap)),
          sorted(set(t["srpm"] for t in co)), sorted(set(t["srpm"] for t in cap)),
          after_coast and after_coast["srpm"], ho[0]["srpm"] if ho else None, ho[0]["stw_kn"] if ho else -1))
ar = approach_frames("7", 2.0, 0.0, 300.0)                 # 2 kn astern, no drift-in: she arrives under power
leg, hold = tagged(ar, "leg"), tagged(ar, "holding")
check("7f. THE TICK SHE ARRIVES ON DOES NOT OPEN THE THROTTLE: told 7 kn with 2 kn astern she comes to the hold point "
      "at 5.0 kn through the water, and the frame she arrives on is a hold's - speed_order \"stw\", no sog_hold - at "
      "the same 5.0 kn and no more RPM. The first cut dropped the order for that one tick and asked her its bare 7 kn "
      "through the water: 5.38 kn and 2235 rpm on the hold point",
      lambda: len(leg) > 100 and len(hold) > 3 and abs(leg[-1]["stw_kn"] - 5.0) < 0.03 and leg[-1]["sog_hold"] == "holding"
      and hold[0]["speed_order"] == "stw" and hold[0]["sog_hold"] is None
      and hold[0]["stw_kn"] <= leg[-1]["stw_kn"] + 0.01 and hold[0]["srpm"] <= leg[-1]["srpm"] + 1,
      lambda: "before: %.2f kn %s rpm %s; arrival: %.2f kn %s rpm %s %s" % (
          leg[-1]["stw_kn"], leg[-1]["srpm"], leg[-1]["sog_hold"], hold[0]["stw_kn"], hold[0]["srpm"],
          hold[0]["speed_order"], hold[0]["sog_hold"]) if leg and hold else "no frames")
use("drix08_em712")

# ── 8. THE SMALL-CLASS BOAT IS AS IT WAS, AND BEN IS HELD ────────────────────────────────────────────────────────────
use("zboat_1800hs")
z = run_at("4", 1.0, 180.0)
zs = run_at("4", 1.0, 0.0)
check("8. THE SMALL-CLASS BOAT KEEPS THE RULE OF 2026-10-09 - commanded through the water, the stream added: told 4 kn "
      "she makes 4.0 through the water and 3.0 over the ground with a knot on her nose, 5.0 with it astern - and her "
      "frame carries no speed_order, stw_kn, srpm or sog_hold at all",
      lambda: abs(z["stw"] - 4.0) < 0.03 and abs(z["made"] - 3.0) < 0.05 and abs(zs["made"] - 5.0) < 0.05
      and not any(k in z["t"] for k in ("speed_order", "stw_kn", "srpm", "sog_hold")),
      lambda: "stw %.2f made %.2f / %.2f; keys %s" % (z["stw"], z["made"], zs["made"],
                                                         [k for k in ("speed_order", "stw_kn", "srpm", "sog_hold") if k in z["t"]]))
use("ben_cworker4")
b = run_at("4", 1.0, 180.0)
btop = run_at("5", 1.0, 180.0)                 # wants 6.0: her top is 5.5
check("8b. BEN IS HELD TOO: told 4 kn with a knot on her nose she makes 4.0 over the ground at 5.0 through the water "
      "(about 2909 rpm on her estimated line); told 5 she wants 6.0, has 5.5, makes 4.5 and says \"top\" at 3200 rpm",
      lambda: abs(b["made"] - 4.0) < 0.03 and abs(b["stw"] - 5.0) < 0.03 and abs(b["t"]["srpm"] - 2909) <= 3
      and b["t"]["sog_hold"] == "holding"
      and abs(btop["stw"] - 5.5) < 0.03 and abs(btop["made"] - 4.5) < 0.05 and btop["t"]["sog_hold"] == "top"
      and btop["t"]["srpm"] == 3200,
      lambda: "4: made %.2f stw %.2f rpm %s; 5: made %.2f stw %.2f %s" % (
          b["made"], b["stw"], b["t"].get("srpm"), btop["made"], btop["stw"], btop["t"].get("sog_hold")))

# ── 9. ROUND A TURN: THE ORDER BOTH WAYS ─────────────────────────────────────────────────────────────────────────────
use("drix08_em712")
A.CURRENTS = _Stream(2.0, 180.0)               # 2 kn setting south
s9 = A.SimVcu(43.07, -70.71)
n1 = A.dest_point(s9.lat, s9.lon, 0.0, 1500.0)
e1 = A.dest_point(n1[0], n1[1], 90.0, 80.0)
s1 = A.dest_point(e1[0], e1[1], 180.0, 1500.0)
s9.heading = 0.0
s9.upload_plan([{"lat": n1[0], "lon": n1[1]}, {"lat": e1[0], "lon": e1[1]}, {"lat": s1[0], "lon": s1[1]}],
               5.0, "7", 6.0, completion="loiter")
s9.start()
north, south = [], []
for _ in range(4 * 1200):
    q = (s9.lat, s9.lon)
    t9 = s9.tick(0.25)
    if t9["holding"]:
        break
    d = A.range_bearing(q[0], q[1], s9.lat, s9.lon)[0] / 0.25 / KN
    if t9["wp_index"] == 0 and len(north) < 4000:
        north.append((d, s9.sog_kn, t9["srpm"]))
    elif t9["wp_index"] == 2:
        south.append((d, s9.sog_kn, t9["srpm"]))
north, south = north[240:], south[240:]        # each leg after a minute to settle
mean = lambda xs, i: sum(x[i] for x in xs) / max(1, len(xs))
check("9. ROUND A TURN SHE MAKES THE ORDER BOTH WAYS: up a line against 2 kn of stream and back down it, told 7 kn - "
      "7.0 over the ground on both, 9.0 through the water (about 2840 rpm) going up and 5.0 (about 1473) coming back. "
      "A speed held through the water would have made 5 kn up and 9 kn down",
      lambda: len(north) > 200 and len(south) > 200 and abs(mean(north, 0) - 7.0) < 0.05 and abs(mean(south, 0) - 7.0) < 0.05
      and abs(mean(north, 1) - 9.0) < 0.05 and abs(mean(south, 1) - 5.0) < 0.05
      and abs(mean(north, 2) - 2840) < 4 and abs(mean(south, 2) - 1473) < 4,
      lambda: "north n=%d made %.2f stw %.2f rpm %.0f; south n=%d made %.2f stw %.2f rpm %.0f" % (
          len(north), mean(north, 0), mean(north, 1), mean(north, 2), len(south), mean(south, 0), mean(south, 1), mean(south, 2)))

# ── 9b. THE CUT SHE FLIES, FOR THE PAGE'S LOOK-AHEAD (tests/sog_order.js check 8c holds the same figures) ───────────
# The review of the first cut: the page's guard walked a boat told a slower speed over the ground AT that speed from
# its first step, and she is at the old one for the dead time and comes down in gear. These are the seconds she takes
# to cover the distances, from the first frame that reports the new key - the page's walk must never say longer.
CUTS = (("drix08", "11", "4", {40: 9.25, 55: 15.5, 70: 22.75, 85: 30.25, 100: 37.5}),
        ("drix08_em712", "10", "4", {40: 11.75, 55: 19.0, 70: 26.25, 85: 33.5, 100: 40.75}))


def cut_reach(vid, k0, k1, dists):
    use(vid)
    A.CURRENTS = _Stream(0.0, 180.0)
    s = A.SimVcu(43.07, -70.71)
    end = A.dest_point(s.lat, s.lon, 0.0, 40000.0)
    s.heading = 0.0
    s.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, k0, 2.0, completion="loiter")
    s.start()
    for _ in range(4 * 90):
        s.tick(0.25)
    s.set_speed(k1)
    first = s.tick(0.25)                    # the first frame that reports the new key
    p0, got = (s.lat, s.lon), {}
    for i in range(4 * 60):
        s.tick(0.25)
        d = A.range_bearing(p0[0], p0[1], s.lat, s.lon)[0]
        for D in dists:
            if D not in got and d >= D:
                got[D] = (i + 1) * 0.25
    return first, got


reach = [cut_reach(v, a, b_, sorted(d)) for v, a, b_, d in CUTS]
check("9b. THE CUT SHE FLIES BETWEEN TWO ORDERS, in the figures the page's look-ahead is held to (tests/sog_order.js "
      "8c): told 4 kn from 11 the EM2040 is still at 11 kn on the first frame, the shaft at idle and the frame "
      "\"settling\", and covers 55 m in 15.5 s and 100 m in 37.5 - at the order she would take 26.7 s and 48.6; the "
      "EM712 from 10 kn the same way",
      lambda: all(abs(got[D] - want[D]) <= 0.26 for (_f, got), (_v, _a, _b, want) in zip(reach, CUTS) for D in want)
      and all(f["sog_hold"] == "settling" and f["srpm"] == 1010 and f["speed_key"] == "4" for f, _ in reach)
      and abs(reach[0][0]["stw_kn"] - 11.0) < 0.05 and abs(reach[1][0]["stw_kn"] - 10.0) < 0.05,
      lambda: "; ".join("%s %s->%s: %s (first frame %.1f kn %s %s rpm)" % (
          v, a, b_, [got.get(D) for D in sorted(want)], f["stw_kn"], f["sog_hold"], f["srpm"])
          for (f, got), (v, a, b_, want) in zip(reach, CUTS)))

# ── 9c. THE SWING AT A SQUARE CORNER TURNING DOWN-STREAM (tests/sog_order.js check 8e holds the same figure) ─────────
# The review's hardest corner for the page's look-ahead: the EM2040 told 7 kn up a leg against 3.5 kn of stream setting
# 135, across 40 m and back down. She is cut in gear along the 40 m and is still coming down at the second corner.
use("drix08")
A.CURRENTS = _Stream(3.5, 135.0)
sc = A.SimVcu(43.07, -70.71)
o9 = (sc.lat, sc.lon)
k1 = A.dest_point(o9[0], o9[1], 0.0, 150.0)
k2 = A.dest_point(k1[0], k1[1], 90.0, 40.0)
k3 = A.dest_point(k2[0], k2[1], 180.0, 650.0)
sc.heading = 0.0
sc.upload_plan([{"lat": w[0], "lon": w[1]} for w in (k1, k2, k3)], 5.0, "7", 6.0, completion="loiter")
sc.start()
east9, at9, up9 = -1e9, None, None
for _ in range(4 * 150):
    t9c = sc.tick(0.25)
    d9, b9 = A.range_bearing(o9[0], o9[1], sc.lat, sc.lon)
    e9 = d9 * math.sin(math.radians(b9))
    if t9c["wp_index"] == 0:
        up9 = t9c
    if t9c["wp_index"] >= 2 and e9 > east9:
        east9, at9 = e9, t9c
    if t9c["holding"]:
        break
swing9 = east9 - 40.0
check("9c. THE SWING AT A SQUARE CORNER TURNING DOWN-STREAM, the figure the page's look-ahead is held to "
      "(tests/sog_order.js 8e): the EM2040 told 7 kn comes up the first leg at 9.8 kn through the water, 7.0 over the "
      "ground, and swings 10.1 m outside the return leg - still 8.9 kn over the ground there, her order 7",
      lambda: up9 is not None and abs(up9["stw_kn"] - 9.79) < 0.05 and abs(up9["sog_kn"] - 7.0) < 0.05
      and abs(swing9 - 10.1) <= 0.4 and at9 is not None and abs(at9["sog_kn"] - 8.9) < 0.3,
      lambda: "up the leg: %.2f kn through the water, %.2f over the ground; swing %.2f m at %.2f kn over the ground (%.2f through the water)" % (
          up9["stw_kn"], up9["sog_kn"], swing9, at9["sog_kn"], at9["stw_kn"]) if up9 and at9 else "no frames")
use("drix08_em712")

# ── 10. THE CONSOLE'S OWN FIGURES FOLLOW THE SHAFT ───────────────────────────────────────────────────────────────────
use("drix08_em712")
e = A.Engine()
e._link = A.SimVcu(44.9, -67.0)
e.armed = True


def burn_of(extra):
    e.status = dict({"energy_type": "fuel", "fuel_l": 100.0, "sog_kn": 7.0}, **extra)
    return e.state()["status"]


def law_burn(kn):
    f = raw("drix08_em712")["power"]["fuel"]
    return f["burn_lph_idle"] + (f["burn_lph_full"] - f["burn_lph_idle"]) * (min(1.0, kn / 10.0) ** f["burn_exp"])


b_stw9, b_none, b_stw0 = burn_of({"stw_kn": 9.0}), burn_of({}), burn_of({"stw_kn": 0.0, "sog_kn": 2.0})
check("10. THE TANK'S BURN, ENDURANCE AND RANGE ARE RECKONED FROM HER SPEED THROUGH THE WATER where the frame carries "
      "one: 7 kn over the ground at 9 through the water burns at 9 kn's rate and ranges at 7 kn's distance; a frame "
      "with none (a real link, the small-class boat) is reckoned from her speed over the ground, as every frame was; "
      "and carried at 2 kn with no way on she burns at idle",
      lambda: abs(b_stw9["burn_lph"] - round(law_burn(9.0), 2)) < 0.011 and abs(b_none["burn_lph"] - round(law_burn(7.0), 2)) < 0.011
      and b_stw9["burn_lph"] > b_none["burn_lph"] * 1.2
      and abs(b_stw9["range_nm"] - round(b_stw9["endurance_h"] * 7.0, 1)) < 0.06
      and abs(b_stw0["burn_lph"] - round(law_burn(0.0), 2)) < 0.011,
      lambda: "stw 9: %.2f L/h, %s h, %s nm; none: %.2f; no way on: %.2f" % (
          b_stw9["burn_lph"], b_stw9["endurance_h"], b_stw9["range_nm"], b_none["burn_lph"], b_stw0["burn_lph"]))
check("10b. THE RECORD KEEPS THEM: the 1 Hz trace's fields carry speed_order, stw_kn, srpm and sog_hold, so the session "
      "log holds the shaft beside the speed made good (the playback page does not show them yet)",
      lambda: all(k in A.SessionLogger.TELEM_FIELDS for k in ("speed_order", "stw_kn", "srpm", "sog_hold")),
      lambda: [k for k in ("speed_order", "stw_kn", "srpm", "sog_hold") if k not in A.SessionLogger.TELEM_FIELDS])
LG = A.SessionLogger(enabled=True, log_dir=os.path.join(TMP, "logs"), quiet_after_s=600)
COLS = A.SessionLogger.INCIDENT_COLS
ev = lambda st: {"type": "state", "run": "running", "wp_index": 0, "autonomy": "auto", "behavior": "goto",
                 "status": dict({"lat_deg": 43.0, "lon_deg": -70.0, "heading_deg": 0.0, "sog_kn": 7.0, "speed_key": "7"}, **st)}
LG._incident_frame(ev({"speed_order": "sog", "stw_kn": 9.004, "sog_hold": "holding"}), 1000.0)
LG._incident_frame(ev({}), 1000.25)                                       # a hull with no shaft: the frame carries none
ring = list(LG._ring)
col = lambda fr, name: fr[COLS.index(name)]
check("10c. AND THE 4 Hz INCIDENT FRAMES KEEP WHAT THE GUARD BRANCHES ON (the review, 2026-11-29: its look-ahead walks "
      "by the vessel's own speed_order, and a replay of frames without it walks a different boat): speed_order, "
      "stw_kn and sog_hold are the incident record's LAST columns, written from the frame - and empty for a hull "
      "whose frame has none",
      lambda: COLS[-3:] == ("speed_order", "stw_kn", "sog_hold") and COLS[0] == "t" and COLS.index("avoiding") == len(COLS) - 4
      and len(ring) == 2 and all(len(fr) == len(COLS) for fr in ring)
      and (col(ring[0], "speed_order"), col(ring[0], "stw_kn"), col(ring[0], "sog_hold")) == ("sog", 9.0, "holding")
      and (col(ring[1], "speed_order"), col(ring[1], "stw_kn"), col(ring[1], "sog_hold")) == (None, None, None)
      and col(ring[0], "speed_key") == "7",
      lambda: "cols %s; frames %s" % (list(COLS[-4:]), [fr[-4:] for fr in ring]))

A.CURRENTS = _REAL_CURRENTS
shutil.rmtree(TMP, ignore_errors=True)
print("\n%s (%d)" % ("all checks passed" if not fails else "%d CHECK(S) FAILED" % fails, ran))
sys.exit(1 if fails else 0)
