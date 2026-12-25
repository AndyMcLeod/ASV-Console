"""tests/rudder_angle.py - the rudder angle the simulator reports, and the limit in the vessel file it is a share of.

The operator, 2026-12-25: "Add rudder angle value to Navigation card".

WHAT THERE WAS. The simulator has no rudder. It turns her heading toward the course it wants, no faster than the
hull's turn rate (maneuvering.max_turn_rate_deg_s), and no frame carried a rudder angle, so the card had nothing to
show.

WHAT IT IS NOW. A vessel file may declare maneuvering.rudder: the angle her rudder, or a waterjet's nozzle, goes to
each way (max_deg), whether that was measured on this hull, and where the figure is from. The simulator keeps the
share of the hull's turn rate each tick's steering used (SimVcu._steer) and reports that share of the limit as
`rudder_deg`, positive to starboard: full rudder while she turns at her turn rate, less as the turn eases, amidships
when a tick steers nothing. It is a reading of the model's turn, not a model of a rudder. A hull whose file declares
no limit reports none, and the card reads "--" (the page's side is tests/status_cards.js 1-1b).

    python tests/rudder_angle.py     # exit 0 = pass, 1 = fail   (in-process: no console, no network)
"""

import copy
import importlib.util
import json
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
spec = importlib.util.spec_from_file_location("console_for_rudder_angle", os.path.join(APP, "asv_console.py"))
A = importlib.util.module_from_spec(spec)
spec.loader.exec_module(A)


class StillWater:
    """The stream the simulator asks for each tick: none, so nothing but her own steering turns her."""

    def snapshot(self):
        return {"ok": True, "speed_kn": 0.0, "set_deg": 0.0, "source": "test"}

    def field_at(self, *a):
        return (0.0, 0.0)

    def update_position(self, *a):
        pass

    def set_ofs(self, *a):
        pass


A.CURRENTS = StillWater()
SHIPPED = ("ben_cworker4", "drix08", "drix08_em712", "zboat_1800hs")

print("The rudder angle the simulator reports:")


def raw(vid):
    with open(os.path.join(APP, "vessels", vid + ".json"), encoding="utf-8") as f:
        return json.load(f)


# 1. THE SHIPPED FILES. Each declares a limit and says it was not measured on the hull: the figures are usual ones,
#    and a file that claimed otherwise would be read as her own.
blocks = {vid: raw(vid)["maneuvering"].get("rudder") for vid in SHIPPED}
check("1. EVERY SHIPPED VESSEL FILE DECLARES A RUDDER LIMIT AND SAYS IT IS NOT MEASURED: max_deg an angle above 0 and "
      "no more than 90, measured false, and a source that begins NOT MEASURED",
      lambda: all(isinstance(b, dict) and isinstance(b.get("max_deg"), (int, float)) and 0 < b["max_deg"] <= 90
                  and b.get("measured") is False and str(b.get("source", "")).startswith("NOT MEASURED")
                  for b in blocks.values()),
      lambda: {vid: (b or {}).get("max_deg") for vid, b in blocks.items()})


# 2. A WRONG SHAPE IS REFUSED, in words that name the field; a file with no block at all is a vessel like any other.
def refusal(change):
    v = raw("drix08")
    change(v["maneuvering"])
    try:
        A.validate_vessel(v, "drix08.json")
    except ValueError as e:
        return str(e)
    except Exception as e:      # a refusal that is not said in the validator's own words is no refusal
        return "THREW %s: %s" % (type(e).__name__, e)
    return None


def with_rudder(**fields):
    def change(m):
        m["rudder"].update(fields)
    return change


def without(key):
    def change(m):
        del m["rudder"][key]
    return change


def block_is(value):
    def change(m):
        m["rudder"] = value
    return change


BAD_LIMITS = {"zero": with_rudder(max_deg=0), "below zero": with_rudder(max_deg=-5), "past 90": with_rudder(max_deg=91),
              "a string": with_rudder(max_deg="35"), "a boolean": with_rudder(max_deg=True),
              "not a number": with_rudder(max_deg=float("nan")), "infinite": with_rudder(max_deg=float("inf")),
              "absent": without("max_deg")}
BAD_MEASURED = {"absent": without("measured"), "a string": with_rudder(measured="no"), "a number": with_rudder(measured=1)}
limit_said = {k: refusal(c) for k, c in BAD_LIMITS.items()}
measured_said = {k: refusal(c) for k, c in BAD_MEASURED.items()}
block_said = {"a number": refusal(block_is(35)), "a list": refusal(block_is([35]))}
check("2. A LIMIT THAT IS NO ANGLE IS REFUSED, naming maneuvering.rudder.max_deg: zero, below zero, past 90, a string, "
      "a boolean, not a number, infinite, absent",
      lambda: all(s and "maneuvering.rudder.max_deg" in s for s in limit_said.values()),
      lambda: {k: (s or "ACCEPTED")[:60] for k, s in limit_said.items() if not (s and "maneuvering.rudder.max_deg" in s)})
check("2b. `measured` MUST BE TRUE OR FALSE, and the block a block: each refused, naming what is wrong",
      lambda: all(s and "maneuvering.rudder.measured" in s for s in measured_said.values())
      and all(s and "maneuvering.rudder must be a block" in s for s in block_said.values()),
      lambda: {"measured": measured_said, "block": block_said})


def no_block(m):
    del m["rudder"]


check("2c. THE BLOCK IS OPTIONAL: a file with none is accepted, as is one whose limit is 90 exactly or a fraction",
      lambda: refusal(no_block) is None and refusal(with_rudder(max_deg=90)) is None
      and refusal(with_rudder(max_deg=27.5)) is None and refusal(with_rudder(measured=True)) is None,
      lambda: [refusal(no_block), refusal(with_rudder(max_deg=90)), refusal(with_rudder(max_deg=27.5))])

# 3. THE CONSOLE'S VALUE IS THE ACTIVE VESSEL'S, derived again on every switch; with no block, or a dict that was
#    never validated and holds a wrong one, there is none.
A.apply_vessel(A.load_vessel("drix08"))
drix_limit = A.RUDDER_MAX_DEG
A.apply_vessel(A.load_vessel("ben_cworker4"))
ben_limit = A.RUDDER_MAX_DEG
check("3. THE LIMIT IS THE ACTIVE VESSEL'S, AND FOLLOWS A SWITCH: each hull's own figure from its file",
      lambda: drix_limit == float(blocks["drix08"]["max_deg"]) and ben_limit == float(blocks["ben_cworker4"]["max_deg"])
      and drix_limit != ben_limit,
      lambda: {"drix08": drix_limit, "ben_cworker4": ben_limit})


def limit_of(change):
    v = A.load_vessel("drix08")
    v = copy.deepcopy(v)
    change(v["maneuvering"])
    A.apply_vessel(v)                  # applied WITHOUT validation: the degrade a hand-built dict gets
    return A.RUDDER_MAX_DEG


unvalidated = {"no block": limit_of(no_block), "a string": limit_of(with_rudder(max_deg="35")),
               "a boolean": limit_of(with_rudder(max_deg=True)), "zero": limit_of(with_rudder(max_deg=0)),
               "past 90": limit_of(with_rudder(max_deg=120)), "not a number": limit_of(with_rudder(max_deg=float("nan"))),
               "the block a number": limit_of(block_is(35))}
check("3b. NO LIMIT WHERE THE VESSEL GIVES NONE: no block, or - in a dict that was never validated - a limit that is "
      "a string, a boolean, zero, past 90 or not a number, or a block that is no block",
      lambda: all(x is None for x in unvalidated.values()),
      lambda: unvalidated)

# 4. THE HELM. _steer turns her toward the course wanted by no more than the hull's turn rate allows in the tick, and
#    keeps the turn made as a share of that most: +1 hard to starboard, -1 hard to port.
A.apply_vessel(A.load_vessel("drix08"))
RATE = A.MAX_TURN_RATE_DEG_S
LIMIT = A.RUDDER_MAX_DEG


def steer(heading, desired, dt):
    v = A.SimVcu(43.0, -70.0)
    v.heading = heading
    v._steer(desired, dt)
    return v.heading, v._helm


check("4. A TURN LARGER THAN THE HULL MAKES IN THE TICK IS MADE AT HER TURN RATE WITH THE HELM HARD OVER: to starboard "
      "+1, to port -1, across north the same",
      lambda: steer(90.0, 180.0, 0.5) == ((90.0 + RATE * 0.5) % 360.0, 1.0)
      and steer(90.0, 0.0, 0.5) == ((90.0 - RATE * 0.5) % 360.0, -1.0)
      and steer(355.0, 80.0, 0.5)[1] == 1.0 and steer(5.0, 280.0, 0.5)[1] == -1.0
      and abs(steer(355.0, 80.0, 0.5)[0] - (355.0 + RATE * 0.5) % 360.0) < 1e-9,
      lambda: [steer(90.0, 180.0, 0.5), steer(90.0, 0.0, 0.5), steer(355.0, 80.0, 0.5), steer(5.0, 280.0, 0.5)])
quarter = RATE * 1.0 / 4.0
check("4b. A SMALLER TURN IS MADE WHOLE AND THE HELM IS ITS SHARE OF THE MOST: a quarter of a tick's turn is a quarter "
      "helm, either way; a course already held is amidships",
      lambda: abs(steer(100.0, 100.0 + quarter, 1.0)[1] - 0.25) < 1e-9
      and abs(steer(100.0, 100.0 - quarter, 1.0)[1] + 0.25) < 1e-9
      and abs(steer(100.0, 100.0 + quarter, 1.0)[0] - (100.0 + quarter)) < 1e-9
      and steer(100.0, 100.0, 1.0) == (100.0, 0.0),
      lambda: [steer(100.0, 100.0 + quarter, 1.0), steer(100.0, 100.0 - quarter, 1.0), steer(100.0, 100.0, 1.0)])
check("4c. A TICK OF NO LENGTH STEERS NOTHING: the heading as it was, the helm amidships, and no division by nothing",
      lambda: steer(100.0, 190.0, 0.0) == (100.0, 0.0),
      lambda: steer(100.0, 190.0, 0.0))


# 5. THE FRAME. A simulator sent toward a waypoint reports the helm's share of the limit, signed, and eases it as she
#    comes onto her course; at rest, and with the propulsion stopped, the rudder is amidships.
def sail(bearing_deg, ticks, dt=0.25):
    v = A.SimVcu(43.0, -70.0)                       # she lies heading 090
    lat = 43.0 + 0.02 * math.cos(math.radians(bearing_deg))
    lon = -70.0 + 0.02 * math.sin(math.radians(bearing_deg)) / math.cos(math.radians(43.0))
    v.upload_plan([{"lat": lat, "lon": lon}], 4.0, "survey")
    v.start()
    return v, [v.tick(dt) for _ in range(ticks)]


south_boat, south = sail(180.0, 80)                 # a waypoint due south: a turn to starboard from 090
north_boat, north = sail(0.0, 80)                   # due north: a turn to port
check("5. THE FRAME'S RUDDER ANGLE IS THE HELM'S SHARE OF THE VESSEL'S LIMIT, + TO STARBOARD: hard over at the limit "
      "while she turns at her turn rate, to starboard for a waypoint on her starboard hand and to port for one to port",
      lambda: south[0]["rudder_deg"] == LIMIT and north[0]["rudder_deg"] == -LIMIT
      and south[1]["rudder_deg"] == LIMIT and north[1]["rudder_deg"] == -LIMIT,
      lambda: {"limit": LIMIT, "south": [f["rudder_deg"] for f in south[:4]], "north": [f["rudder_deg"] for f in north[:4]]})
check("5b. IT EASES AS SHE COMES ONTO HER COURSE: once her bow is on the waypoint the angle is under a degree, and "
      "stays there",
      lambda: abs(south[-1]["heading_deg"] - 180.0) < 2.0 and all(abs(f["rudder_deg"]) < 1.0 for f in south[-20:])
      and abs(((north[-1]["heading_deg"] + 180.0) % 360.0) - 180.0) < 2.0
      and all(abs(f["rudder_deg"]) < 1.0 for f in north[-20:]),
      lambda: {"south": [south[-1]["heading_deg"], max(abs(f["rudder_deg"]) for f in south[-20:])],
               "north": [north[-1]["heading_deg"], max(abs(f["rudder_deg"]) for f in north[-20:])]})

at_rest = A.SimVcu(43.0, -70.0).tick(0.25)
turning, _frames = sail(180.0, 2)
turning.estop(True)
stopped = turning.tick(0.25)
check("5c. AMIDSHIPS WHEN A TICK STEERS NOTHING: a simulator at rest, and one stopped in the middle of a turn, report "
      "0, not the angle of the tick before",
      lambda: at_rest["rudder_deg"] == 0.0 and _frames[-1]["rudder_deg"] == LIMIT and stopped["rudder_deg"] == 0.0,
      lambda: {"at rest": at_rest["rudder_deg"], "turning": _frames[-1]["rudder_deg"], "stopped": stopped["rudder_deg"]})

# 5d. KEEPING STATION. Set off her hold point, she steers back for it, and that turn is reported like any other.
keeper = A.SimVcu(43.0, -70.0)
keeper.upload_plan([{"lat": 43.0 - 40.0 / 111320.0, "lon": -70.0}], 4.0, "survey", completion="loiter")
keeper.start()                                      # a point 40 m south of her, to keep station at
to_point = [keeper.tick(0.25) for _ in range(800)]
held = to_point[-1]["holding"]
keeper.lat += 30.0 / 111320.0                       # carried 30 m north of where she lies
keeper.heading = 90.0                               # and swung to the east: the point is now on her starboard hand
back = keeper.tick(0.25)
check("5d. A BOAT KEEPING STATION THAT STEERS BACK FOR HER POINT REPORTS THAT TURN TOO: set 30 m off it with her bow "
      "swung 90 degrees away, the frame's rudder is hard over toward the point",
      lambda: held is True and back["holding"] is True and back["rudder_deg"] == LIMIT,
      lambda: {"holding": held, "rudder": back["rudder_deg"], "heading": back["heading_deg"]})

# 5e. THE LIMIT IS THE ACTIVE HULL'S IN THE FRAME: another vessel's hard over is her own figure.
A.apply_vessel(A.load_vessel("ben_cworker4"))
_ben_boat, ben_frames = sail(180.0, 2)
check("5e. HARD OVER IS THE ACTIVE VESSEL'S OWN LIMIT: after a switch to a hull with another figure, the frame's "
      "angle in the same turn is that figure",
      lambda: ben_frames[0]["rudder_deg"] == A.RUDDER_MAX_DEG == float(blocks["ben_cworker4"]["max_deg"]) != LIMIT,
      lambda: {"frame": ben_frames[0]["rudder_deg"], "limit": A.RUDDER_MAX_DEG, "the other hull's": LIMIT})
A.apply_vessel(A.load_vessel("drix08"))

# 6. NO LIMIT, NO ANGLE: a hull whose file declares none still turns, and its frame says None, never 0.
bare = copy.deepcopy(A.load_vessel("drix08"))
del bare["maneuvering"]["rudder"]
A.apply_vessel(A.validate_vessel(bare, "drix08.json"))
bare_boat, bare_frames = sail(180.0, 3)
check("6. A HULL WITH NO DECLARED LIMIT REPORTS NO RUDDER ANGLE - None in the frame, the key still there - and turns "
      "as she did",
      lambda: all("rudder_deg" in f and f["rudder_deg"] is None for f in bare_frames)
      and abs(bare_frames[0]["heading_deg"] - (90.0 + RATE * 0.25)) < 0.06,
      lambda: [(f.get("rudder_deg", "KEY ABSENT"), f["heading_deg"]) for f in bare_frames])

# 7. THE RECORD. The session log's 1 Hz trace carries it beside her pitch and roll.
check("7. THE SESSION RECORD'S TRACE CARRIES IT: rudder_deg is one of the fields written between snapshots",
      lambda: "rudder_deg" in A.SessionLogger.TELEM_FIELDS,
      lambda: A.SessionLogger.TELEM_FIELDS)

print("\n%s (%d ran)" % ("%d CHECK(S) FAILED" % fails if fails else "all checks passed", ran))
sys.stdout.flush()
os._exit(1 if fails else 0)
