"""tests/speed_knots.py - the operator selects speed in WHOLE KNOTS, on every hull (2026-10-09).

Andy: "Change speed selection to knots in integer increments. This is commanded speed that environmental forcing will
affect. All ASV's."

WHAT IT WAS. The three role selectors (survey, turn, transit) offered Low / Survey / High - three named speeds per hull,
4 / 7 / 10 kn on the DriX with the EM712 gondola. A speed between them could not be asked for.

WHAT IT IS. apply_vessel derives the hull's whole knots - its low rounded up to its high rounded down - and adds each to
SPEED_KN as a key ("7" -> 7.0), so everything that turns a key into a speed (the sim's throttle, the page's
estimates, the turn radius) takes it unchanged; the list goes to the page with the vessel (propulsion.speed_steps_kn)
and fills the selectors. A plan holding anything else is moved to the nearest whole knot when it is read
(_norm_speeds). The named three stay as the CONSOLE's speeds - the guard's low, the escape's high, hold_speed_kn's
ladder - on no selector, meaning what they meant. And the speed is COMMANDED, through the water: the stream is added,
so her speed over the ground is the sum (check 7).

VESSEL FILES ARE CHECKED WHOLE (checks 11-11j, 2026-12-06). Everything that loads a vessel - the start, --vessel, a
switch, the picker's list - catches OSError and ValueError and nothing else, so that a fault in the CODE still shows
its traceback. A shape of FILE that validate_vessel answered with any other exception, or accepted and apply_vessel
then raised on, was therefore a traceback at the start and a 500 on a switch with the new hull half applied: a
maneuvering.coast that was a number, an integer past a float's range, an infinite top speed, a note among the speeds,
a file nested too deeply to parse. 11 asks EVERY field of EVERY shipped file, made wrong twenty ways: refused in words
- the file and the field named - or applied, and nothing else. 11b-11g hold each shape that was found to the words it
is refused in, and to what is still accepted. 11h-11j ask the places a vessel is loaded: the file as it is read, the
picker's list, a switch, the start. They are in THIS suite because the whole-knot derivation is where three of those
shapes raised, and its check 9 already paired the validator's refusals with the shipped hulls loading.

11-11j PROVEN BY MUTATION, 2026-12-06 - 43 mutations RUN on a sidecar copy of the console (ASV_APP), 43 caught, none by
a crash of the suite and none by a check outside 11-11j:
    an integer past a float's range in a required number is not refused first -> 11, 11b, 11h, 11i
    _past_float never says so                                      -> 11, 11b, 11c, 11e, 11f, 11g, 11h, 11i
    _finite_number asks math.isfinite of such an integer (which raises) -> 11, 11c, 11g
    the last check, that a required number is finite, is not made  -> 11b
    the last check asks the hull's numbers and not the power block's -> 11b
    a NaN passes for a finite number                               -> 11b, 11c
    an infinity passes for a finite number                         -> 11b, 11c, 11g
    the finite refusal (asked first) does not name the field       -> 11, 11b, 11h, 11i
    the finite refusal (asked last) does not name the file         -> 11, 11b
    the finite refusal (asked last) does not name the field        -> 11, 11b
    the measured areas asked as they were (no finite check)        -> 11, 11g
    the air draft and the overhead clearance asked as they were (math.isfinite alone) -> 11, 11g
    the supervision time asked as it was (math.isfinite alone)     -> 11, 11g
    a refusal quotes a long value whole                            -> 11g
    a coast that is not an object is not refused                   -> 11, 11e, 11g, 11h, 11i, 11j
    a coast of 0, false, "" or [] is taken for none                -> 11e
    the coast refusal does not name the file                       -> 11, 11e, 11g, 11h, 11i
    the coast refusal does not quote what was there                -> 11e, 11g, 11j
    coast.from_kn past a float's range is not asked                -> 11, 11e
    coast.to_kn past a float's range is not asked                  -> 11, 11e
    coast.distance_m past a float's range is not asked             -> 11, 11e
    slowdown.idle_kn past a float's range is not asked             -> 11, 11f
    slowdown.length_m past a float's range is not asked            -> 11, 11f
    slowdown.lag_s past a float's range is not asked               -> 11, 11f
    roc.ship_recovery_m past a float's range is not asked          -> 11, 11f
    that refusal names the block and not the key                   -> 11e, 11f
    an infinite low reaches the rounding                           -> 11, 11b, 11d
    an infinite or NaN high reaches the rounding                   -> 11, 11b, 11d
    an entry in speeds_kn beside the named three is not asked      -> 11, 11c, 11h
    "5" and true are taken as speeds (what float() takes)          -> 11c
    a NaN or an infinite entry is taken as a speed                 -> 11c
    the entry's refusal does not name it                           -> 11b, 11c, 11h
    no limit on the top speed                                      -> 11, 11d
    the limit refuses 100 kn itself                                -> 11d
    the limit is 1000 kn                                           -> 11d
    the limit is asked before the shaft's own rule                 -> 11d
    the limit's refusal does not name the file                     -> 11, 11d
    a file nested too deeply is not caught where it is read        -> 11h
    a file nested too deeply is not skipped by the picker's list   -> 11h
    the too-deep refusal does not name the file                    -> 11h
    the switch answers without the file's fault                    -> 11i
    the switch does not catch a refusal (a 500)                    -> 11i
    the start does not say which files load                        -> 11j
RUN AGAIN 2026-12-07 when this work was brought onto master, whose boot_vessel(argv, program) is told who is starting
(11j asks it as the console's own start): the same 43 mutations, each caught by the same checks as above.

11k-11l PROVEN BY MUTATION, 2026-12-11 (the operator's "Start step 2 of the plan": the vessel files) - mutations RUN on a
sidecar copy of the tree, one change each, the suites run there as the hook runs them; every one caught, none by a crash
of the suite:
    no range rules at all                                          -> 11k (and state_dir.py 5j)
    burn_exp may be negative                                       -> 11k
    a hull_cd of 0 allowed                                         -> 11k (and state_dir.py 5j)
    a wind_cd of 0 refused (the boundary)                          -> 11k
    a full burn below the idle allowed                             -> 11k
    a spawn off the globe allowed                                  -> 11k
    the whole file not walked                                      -> 11e, 11f, 11l
  and of the walk (_unservable_number_at) as it stands - its first form, a path formatted for every value, was proven
  the same way (lists not walked, only floats walked -> 11l) and replaced for speed:
    lists not walked                                               -> 11l (and post_json.py 16)
    only floats walked                                             -> 11l (and mission_store.py 22b, post_json.py 16)
    the integer edge at 10 ** 500, past a float's range            -> 11l (and mission_store.py 22b, post_json.py 16)
    a list index written as a key                                  -> 11l (and post_json.py 16)
    the path written backwards                                     -> 11e, 11f, 11l (and mission_store.py 22b)
    a dict walked last key first                                   -> 11l
    a list walked last first                                       -> 11l
    a NaN float passed                                             -> 11e, 11l (and mission_store.py 22b, post_json.py 16)

The page's half is tests/speed_knots.js.

    python tests/speed_knots.py     # exit 0 = pass, 1 = fail   (in-process: no console, no network)
"""

import contextlib
import copy
import importlib.util
import io
import json
import math
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
# (ASV_APP: a sidecar COPY of the app, for a mutation run of the console - 2026-12-06, as tests/state_dir.py takes
#  one; without it, this tree. ASV_CONSOLE, below, is the older way: one mutated file beside the real one.)
APP = os.environ.get("ASV_APP") or os.path.dirname(HERE)
sys.path.insert(0, APP)        # the app's modules first: tests/currents.py is a SUITE, and would shadow currents.py

fails = 0
ran = 0
TMP = None                                 # the temp plan folder, once made - removed on a crash too (state_dir.py 1b)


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
spec = importlib.util.spec_from_file_location("console_for_speed_knots",
                                              os.environ.get("ASV_CONSOLE") or os.path.join(APP, "asv_console.py"))
A = importlib.util.module_from_spec(spec)
spec.loader.exec_module(A)

# Removed by hand before each os._exit below: an atexit.register(rmtree) here never ran (os._exit skips atexit), and a
# folder was left in %TEMP% by every run - 42 of them by 2026-10-13.
TMP = tempfile.mkdtemp(prefix="asv_speed_knots_")
A.MISSION_PATH = os.path.join(TMP, "mission.json")     # never the operator's plan (tests_must_not_write_app_state)
A._MISSION_CACHE = None

print("Speed selected in whole knots, on every hull:")


def raw(vid):
    with open(os.path.join(APP, "vessels", vid + ".json"), encoding="utf-8") as f:
        return json.load(f)


def use(vid):
    A.apply_vessel(A.load_vessel(vid))


# 1-2. THE RANGE, PER HULL. Written out here from each file's own low and high - not computed by the rule under test.
WANT = {"drix08_em712": list(range(4, 11)),      # low 4.0, high 10.0
        "drix08": list(range(4, 12)),            # low 4.0, high 11.5 -> 11
        "ben_cworker4": list(range(2, 6)),       # low 2.0, high 5.5 -> 5
        "zboat_1800hs": list(range(2, 7))}       # low 1.5 -> 2, high 6.0
got = {}
for vid in WANT:
    use(vid)
    got[vid] = (list(A.SPEED_STEPS_KN), {k: A.SPEED_KN[k] for k in A.SPEED_KN},
                copy.deepcopy(A.VESSEL["propulsion"].get("speed_steps_kn")))
check("1. each hull offers its whole knots, low rounded up to high rounded down (DriX EM712 4-10, EM2040 4-11, "
      "BEN 2-5, small-class 2-6), each a SPEED_KN key worth its knots, and the named three unchanged",
      lambda: all(got[v][0] == WANT[v]
                  and all(got[v][1][str(n)] == float(n) for n in WANT[v])
                  and all(got[v][1][k] == float(raw(v)["propulsion"]["speeds_kn"][k]) for k in ("low", "survey", "high"))
                  and len(got[v][1]) == 3 + len(WANT[v])
                  for v in WANT),
      lambda: "; ".join("%s %s" % (v, got[v][0]) for v in WANT))
check("2. the list travels WITH the vessel (propulsion.speed_steps_kn, what the page's selectors are filled from), "
      "and no vessel file carries it - it is derived, never written",
      lambda: all(got[v][2] == WANT[v] and "speed_steps_kn" not in raw(v)["propulsion"] for v in WANT),
      lambda: "; ".join("%s %s" % (v, got[v][2]) for v in WANT))

# 3. A PLAN'S SPEEDS, MOVED ONTO THE WHOLE KNOTS. Acceptance first: a whole knot the hull has is kept as it is.
use("drix08_em712")
em712 = (A._norm_speeds({"transit": "9", "turn": "4", "survey": "8"}),
         A._norm_speeds({"transit": "high", "turn": "low", "survey": "survey"}),
         A._norm_speeds({"transit": "12", "turn": 6, "survey": "warp"}, "low"),
         A._norm_speeds(None))
use("ben_cworker4")
ben = A._norm_speeds({"transit": "survey", "turn": "low", "survey": "high"})
# HALVES ROUND UP, asked inside BEN's range where no clamp can hide the rounding: 3.5 and 4.5 kn (bare numbers, which
# is what another hull's knots are to her). Her 5.5 above and the small-class 1.5 below land on a range end either way.
ben_half = A._norm_speeds({"transit": 3.5, "turn": 2.4, "survey": 4.5})
use("zboat_1800hs")
small = A._norm_speeds({"transit": "10", "turn": "low", "survey": "survey"})
use("drix08")
em2040 = A._norm_speeds({"transit": "high", "turn": "11", "survey": "7"})
check("3. ACCEPTANCE: a whole knot the hull has is kept as it is (9 / 4 / 8 on the EM712)",
      lambda: em712[0] == {"transit": "9", "turn": "4", "survey": "8"}, lambda: str(em712[0]))
check("3b. a plan saved with NAMED speeds comes back at the nearest whole knot - on the EM712 the same speeds "
      "(10 / 4 / 7); the ones that are not whole knots move: BEN's survey and high 5.5 -> 5 (her top), small-class "
      "low 1.5 -> 2, EM2040 high 11.5 -> 11; and halves round UP inside a range (BEN 3.5 -> 4, 4.5 -> 5, 2.4 -> 2)",
      lambda: em712[1] == {"transit": "10", "turn": "4", "survey": "7"}
      and ben == {"transit": "5", "turn": "2", "survey": "5"}
      and ben_half == {"transit": "4", "turn": "2", "survey": "5"}
      and small["turn"] == "2" and small["survey"] == "3"
      and em2040 == {"transit": "11", "turn": "11", "survey": "7"},
      lambda: "em712 %s; ben %s, halves %s; small %s; em2040 %s" % (em712[1], ben, ben_half, small, em2040))
check("3c. another hull's knot is clamped into this one's range (\"10\" on the small-class hull, top 6 -> 6), a bare "
      "number is a knot (6 -> \"6\"), above the top is the top (\"12\" -> \"10\"), and nothing usable takes the "
      "fallback's knot (\"warp\" with the legacy `low` -> 4) or the survey speed's",
      lambda: small["transit"] == "6" and em712[2] == {"transit": "10", "turn": "6", "survey": "4"}
      and em712[3] == {"transit": "7", "turn": "7", "survey": "7"},
      lambda: "small %s; em712 %s / %s" % (small, em712[2], em712[3]))

# 4. THE PLAN FILE, READ ON ANOTHER HULL. The page reloads the plan after a vessel switch and adopts what comes back,
#    so the reading is where the clamp has to happen.
use("drix08_em712")
A.save_mission({"waypoints": [], "lines": [], "speeds": {"transit": "9", "turn": "4", "survey": "7"}})
on712 = A.load_mission()["speeds"]
use("zboat_1800hs")
onsmall = A.load_mission()["speeds"]
check("4. a plan saved at 9 / 4 / 7 on the EM712 reads back unchanged there, and at 6 / 4 / 6 on the small-class "
      "hull (top 6) - the file is not rewritten by the reading",
      lambda: on712 == {"transit": "9", "turn": "4", "survey": "7"}
      and onsmall == {"transit": "6", "turn": "4", "survey": "6"}
      and json.load(open(A.MISSION_PATH, encoding="utf-8"))["speeds"] == {"transit": "9", "turn": "4", "survey": "7"},
      lambda: "EM712 %s, small-class %s" % (on712, onsmall))

# 5. THE COMMAND. A whole knot is commanded live; one the hull does not have is refused in words; the console's own
#    named speeds are still taken (the guard's LOW goes through this same command).
use("drix08_em712")
e = A.Engine()
e._link = A.SimVcu(44.9, -67.0)
e.armed = True
e.set_speed("7")
took7 = (e._link.speed_key, e.note)
refused = None
try:
    e.set_speed("12")
except A.VcuProtocolError as x:
    refused = str(x)
e.set_speed("low")
check("5. a whole knot is COMMANDED (the vessel's speed_key \"7\", the note \"Speed: 7 kn\"), one the hull lacks is "
      "REFUSED naming the range (12 on a 4-10 hull), and the console's own `low` is still taken",
      lambda: took7 == ("7", "Speed: 7 kn - applied live.") and refused and "'12'" in refused
      and "whole knot from 4 to 10" in refused and e._link.speed_key == "low",
      lambda: "took %s; refused %r; then %s" % (took7, refused, e._link.speed_key))

# 6. AN UPLOAD carries the whole knot as its starting speed, where an unknown key falls back to survey as before.
v = A.SimVcu(44.9, -67.0)
v.upload_plan([{"lat": 44.91, "lon": -67.0}], 5.0, "8", 2.0)
up8 = v.speed_key
v.upload_plan([{"lat": 44.91, "lon": -67.0}], 5.0, "12", 2.0)
check("6. an upload at a whole knot starts at it (\"8\"); one the hull lacks falls back to survey, as before",
      lambda: up8 == "8" and v.speed_key == "survey", lambda: "8 -> %s, 12 -> %s" % (up8, v.speed_key))


# 7. COMMANDED SPEED, THROUGH THE WATER. In slack water she makes good what she is told; in a 1 kn stream dead ahead the
#    throttle still holds 7 through the water and she makes good about 6 over the ground - the environment acts on the
#    commanded speed, it does not replace it.
#    ⚠ WHERE THIS RULE LIVES SINCE 2026-11-29 (Andy: "Generate an interface that allows the user to select speed over
#    ground and allows the SRPM to change in order to achieve the ordered speed. This also works with BEN, but not the
#    [small-class boat]. for [the small-class boat] stay with the existing paradigm for now"): on the SMALL-CLASS BOAT's whole knots, and on every
#    hull's NAMED speeds - the console's own. The DriX's and BEN's whole knots are ordered over the ground and held by
#    the shaft: tests/sog_order.py. So this check drives the small-class boat at 4 kn, and the DriX at her named survey.
class _Stream:
    def __init__(self, kn, set_deg):
        self.kn, self.set_deg = kn, set_deg

    def snapshot(self):
        return {"ok": True, "speed_kn": self.kn, "set_deg": self.set_deg, "source": "test"}

    def field_at(self, *a):
        return (self.kn, self.set_deg)

    def update_position(self, *a):
        pass


def run_at(key, stream_kn):
    A.CURRENTS = _Stream(stream_kn, 180.0)            # setting south, against her northbound leg
    s = A.SimVcu(43.07, -70.71)
    end = A.dest_point(s.lat, s.lon, 0.0, 20000.0)
    s.heading = 0.0
    s.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, key, 2.0, completion="loiter")
    s.start()
    for _ in range(240):                              # 60 s to come up to speed
        s.tick(0.25)
    p, made = (s.lat, s.lon), 0.0
    for _ in range(240):                              # then 60 s measured
        q = (s.lat, s.lon)
        s.tick(0.25)
        made += A.range_bearing(q[0], q[1], s.lat, s.lon)[0]
    return s.sog_kn, made / 60.0 / 0.514444, s.speed_key


_real_currents = A.CURRENTS
use("zboat_1800hs")
calm = run_at("4", 0.0)
head = run_at("4", 1.0)
A.CURRENTS = _real_currents                           # apply_vessel re-points the real one at the port's model
use("drix08_em712")
named = run_at("survey", 1.0)                         # the console's own speed: through the water on every hull
A.CURRENTS = _real_currents
check("7. COMMANDED THROUGH THE WATER (the small-class boat's whole knots; every hull's named speeds): told 4 kn the "
      "small-class boat runs 4 through the water either way, and makes good 4 kn over the ground in slack water and "
      "about 3 in a 1 kn stream dead ahead; the DriX told her named survey runs 7.0 through the water and makes about "
      "6 against that knot (her whole knots are held over the ground: tests/sog_order.py)",
      lambda: calm[2] == head[2] == "4" and abs(calm[0] - 4.0) < 0.05 and abs(head[0] - 4.0) < 0.05
      and abs(calm[1] - 4.0) < 0.15 and abs(head[1] - 3.0) < 0.25
      and named[2] == "survey" and abs(named[0] - 7.0) < 0.05 and abs(named[1] - 6.0) < 0.25,
      lambda: "small-class slack: through the water %.2f, made good %.2f kn; 1 kn ahead: %.2f, made good %.2f kn; "
      "DriX survey, 1 kn ahead: %.2f, made good %.2f kn" % (calm[0], calm[1], head[0], head[1], named[0], named[1]))

# 8. THE CONSOLE'S OWN SPEEDS ARE UNCHANGED. hold_speed_kn climbs the NAMED ladder: a set low no longer beats goes to
#    survey (7), never to a whole knot between (5) - the steps are the operator's, not the hold's.
use("drix08_em712")
need5 = (5.0 - 0.5) / 1.9438                         # a set (m/s) that LOW (4.0) cannot beat by 0.5 kn but 5 kn could
check("8. the hold's ladder is still the named three: LOW in slack water, SURVEY (7.0) once LOW cannot beat the set - "
      "not a whole knot between",
      lambda: A.hold_speed_kn(0.0) == 4.0 and A.hold_speed_kn(need5 - 0.05) == 7.0,
      lambda: "slack %.1f, set %.2f m/s -> %.1f" % (A.hold_speed_kn(0.0), need5 - 0.05, A.hold_speed_kn(need5 - 0.05)))

# 9. A HULL WITH NO WHOLE KNOT IS REFUSED at load, paired with the shipped four, which load.
bad = raw("drix08_em712")
bad["propulsion"]["speeds_kn"] = {"low": 4.2, "survey": 4.5, "high": 4.8}
why = None
try:
    A.validate_vessel(bad, "bad")
except ValueError as x:
    why = str(x)
zero = raw("drix08_em712")
zero["propulsion"]["speeds_kn"]["low"] = 0
why0 = None
try:
    A.validate_vessel(zero, "zero")
except ValueError as x:
    why0 = str(x)
shipped = []
for vid in WANT:
    try:
        A.validate_vessel(raw(vid), vid)
        shipped.append(vid)
    except ValueError as x:
        shipped.append("REFUSED %s: %s" % (vid, x))
check("9. a hull whose low and high hold no whole knot (4.2-4.8), or whose low is 0, is refused in words; the four "
      "shipped hulls load",
      lambda: why and "whole knot" in why and why0 and "low > 0" in why0 and shipped == list(WANT),
      lambda: "%r / %r; shipped %s" % (why, why0, shipped))

# 10. THE WORDS: a whole knot reads "7 kn"; a named speed gives its name and its knots.
check("10. speed_txt: \"7\" reads \"7 kn\", `low` reads \"low (4.0 kn)\", an unknown key reads as itself",
      lambda: (A.speed_txt("7"), A.speed_txt("low"), A.speed_txt("warp")) == ("7 kn", "low (4.0 kn)", "warp"),
      lambda: str((A.speed_txt("7"), A.speed_txt("low"), A.speed_txt("warp"))))

# 11-11j. THE WHOLE FILE IS CHECKED, AND WHAT IS ACCEPTED IS APPLIED (2026-12-06).
# The operator, asked 2026-12-05 about a default file that would not load: "Catch it, name the field". Everything that
# loads a vessel - the start, --vessel, a switch, the picker's list - catches OSError and ValueError and nothing else,
# on purpose: a fault in the CODE must still show its traceback. So a shape of FILE that made validate_vessel raise
# anything else, or that it accepted and apply_vessel then raised on, was a traceback at the start and, on a switch,
# a 500 with the new hull half applied. The audit of 2026-12-06 found these, each now refused in words, its field named:
#   * maneuvering.coast that is not an object                       AttributeError, out of apply_vessel
#   * an integer past a float's range, in any number that is read   OverflowError, from float() or math.isfinite()
#   * an infinity or a NaN in speeds_kn.low or .high                OverflowError; and a ValueError naming nothing
#   * a top speed no list of whole knots could hold (1e300)         OverflowError, from list(range(...))
#   * an entry in speeds_kn that is not a number (a note, a null)   TypeError; and a ValueError naming nothing
#   * a file nested too deeply to parse                             RecursionError, from json.load
# HERE because the whole-knot derivation this suite is about is where three of the six raised, and its check 9 already
# pairs the validator's refusals with the shipped hulls loading.
HUGE = 10 ** 400                 # an integer past a float's range: float() and math.isfinite() both RAISE on it
NAN, INF = float("nan"), float("inf")
WRONG = [None, True, False, 0, -1, 5, 2.5, HUGE, -HUGE, NAN, INF, -INF, 1e300, "x", "5", "", [], [1, 2], {}, {"a": 1}]
REAL_VESSELS = A.VESSELS_DIR
SM, DX = "zboat_1800hs.json", "drix08.json"     # the hull with no shaft and a battery; a hull with a shaft and fuel


def said(v, src="probe.json"):
    """What validate_vessel says of `v`: None when it accepts it, its refusal in words, or "RAISED <type>" - which is
    NOT a refusal: everything that loads a vessel catches a ValueError and nothing else."""
    try:
        A.validate_vessel(v, src)
        return None
    except ValueError as x:
        return str(x)
    except Exception as x:
        return "RAISED %s: %s" % (type(x).__name__, str(x)[:80])


def worded(m, src="probe.json"):
    """A refusal in words: a ValueError's text that begins with the file's name. (One out of Python's own arithmetic -
    "cannot convert float NaN to integer" - names neither the file nor the field, and is not.)"""
    return isinstance(m, str) and m.startswith(src + ": ")


def takes(v):
    """None when apply_vessel takes `v`; else "RAISED <type>"."""
    try:
        A.apply_vessel(copy.deepcopy(v))
        return None
    except Exception as x:
        return "RAISED %s: %s" % (type(x).__name__, str(x)[:80])


def put(v, dotted, val):
    """`v` with the field at `dotted` set to `val`, its parents made where the file has none."""
    cur, keys = v, dotted.split(".")
    for k in keys[:-1]:
        if not isinstance(cur.get(k), dict):
            cur[k] = {}
        cur = cur[k]
    cur[keys[-1]] = copy.deepcopy(val)
    return v


def _paths(x, pre=()):
    """Every place in a file: each key at every depth, and each item of every list."""
    for k, val in (x.items() if isinstance(x, dict) else enumerate(x) if isinstance(x, list) else ()):
        yield pre + (k,)
        for p in _paths(val, pre + (k,)):
            yield p


def _holder(v, path):
    for k in path[:-1]:
        v = v[k]
    return v


# 11. EVERY FIELD OF EVERY SHIPPED FILE, MADE WRONG. Not a list of the shapes the audit found: every place in every
#     file, so a field read tomorrow is asked the day its file carries it. OPTIONAL is what the server reads and a
#     shipped file may not carry, each with the block it stands in.
#     (EVERY file in vessels/ that loads as it stands, and the four shipped must be among them. A hull of the
#      operator's own, half written there, is no base to make wrong: it is left out, and said - it must not fail or
#      crash this suite, which is the one that lists the folder.)
_COAST, _SLOW ={"from_kn": 6.0, "to_kn": 2.0, "distance_m": 40.3}, {"idle_kn": 3.65, "length_m": 23.8, "lag_s": 3.3}
_UP = {"ramp_kn_s": 1.5, "measured": False, "source": "a test's"}
OPTIONAL = ([("maneuvering.coast", None), ("maneuvering.slowdown", None), ("planning.roc", None)]
            + [("maneuvering.coast." + k, ("maneuvering.coast", _COAST)) for k in _COAST]
            + [("maneuvering.slowdown." + k, ("maneuvering.slowdown", _SLOW)) for k in _SLOW]
            + [("planning.roc.ship_recovery_m", ("planning.roc", {"ship_recovery_m": 30}))]
            + [("maneuvering.speedup.top_kn", ("maneuvering.speedup", _UP))]     # in no shipped file (2026-12-13)
            + [(k, None) for k in ("propulsion.shaft", "propulsion.speed_order", "propulsion.speeds_kn.cruise",
                                   "hull.wind_area_side_m2", "hull.wind_area_front_m2",
                                   "hull.underwater_lateral_area_m2", "hull.air_draft_m",
                                   "planning.overhead_clearance_m", "planning.supervisor_lost_s",
                                   "planning.supervisor_lost_action", "power.type")])
tally = {"asked": 0, "refused": 0, "applied": 0}
offenders = []


def ask(fn, v, where, keys, label):
    tally["asked"] += 1
    m = said(v, fn)
    if m is None:
        t = takes(v)
        if t is None:
            tally["applied"] += 1
        else:
            offenders.append("%s %s <- %s: accepted, and then apply_vessel %s" % (fn, where, label, t))
    elif worded(m, fn) and (not keys or any(k in m for k in keys)):
        tally["refused"] += 1
    else:
        offenders.append("%s %s <- %s: %s" % (fn, where, label, m[:90]))


BASES, left_out = {}, []
for fn in sorted(n for n in os.listdir(os.path.join(APP, "vessels")) if n.endswith(".json")):
    try:
        whole = raw(fn[:-5])
    except (OSError, ValueError, RecursionError):
        whole = None
    if whole is None or said(whole, fn) is not None:
        left_out.append(fn)
        continue
    BASES[fn] = whole
    for x in WRONG:                                      # the file itself: not an object, or an object with nothing
        ask(fn, copy.deepcopy(x), "(the whole file)", (), repr(x)[:14])
    for path in list(_paths(whole)):
        where, keys = ".".join(str(k) for k in path), [k for k in path if isinstance(k, str)]
        v = copy.deepcopy(whole)
        del _holder(v, path)[path[-1]]
        ask(fn, v, where, keys, "left out")
        for x in WRONG:
            v = copy.deepcopy(whole)
            _holder(v, path)[path[-1]] = copy.deepcopy(x)
            ask(fn, v, where, keys, repr(x)[:14])
    for dotted, stand_in in OPTIONAL:
        for x in WRONG:
            v = copy.deepcopy(whole)
            if stand_in:
                put(v, stand_in[0], stand_in[1])
            ask(fn, put(v, dotted, x), dotted, dotted.split("."), repr(x)[:14])
use("drix08_em712")
check("11. EVERY FIELD OF EVERY SHIPPED FILE, MADE WRONG: each key at every depth and each list item left out, or set "
      "to each of %d wrong values (null, the booleans, numbers, an integer past a float's range, NaN, the infinities, "
      "1e300, text, lists, objects), and the optional blocks the same - validate_vessel REFUSES IN WORDS, the file "
      "and a field of the path named, or accepts; it never raises anything else; and whatever it accepts, "
      "apply_vessel takes" % len(WRONG),
      lambda: not offenders and all(vid + ".json" in BASES for vid in WANT)
      and tally["asked"] >= 5000 and tally["refused"] >= 1500 and tally["applied"] >= 1500,
      lambda: "%d files, %d asked: %d refused in words, %d accepted and applied%s%s"
      % (len(BASES), tally["asked"], tally["refused"], tally["applied"],
         ("; left out, as not loading as it stands: " + ", ".join(left_out)) if left_out else "",
         ("; %d NOT, e.g. %s" % (len(offenders), " | ".join(offenders[:3]))) if offenders else ""))

# 11b. A REQUIRED NUMBER IS A FINITE ONE. The fields are written out here, not read from the validator's own schema.
REQUIRED = ["hull.loa_m", "hull.beam_m", "hull.above_water_h_m", "hull.draft_m", "hull.wind_cd", "hull.hull_cd",
            "propulsion.speeds_kn.low", "propulsion.speeds_kn.survey", "propulsion.speeds_kn.high",
            "maneuvering.max_turn_rate_deg_s", "maneuvering.approach_m", "maneuvering.lookahead_m",
            "maneuvering.arrival_radius_m", "maneuvering.speedup.ramp_kn_s", "autopilot.xte_ki_deg",
            "autopilot.xte_i_max_deg",
            "planning.nogo_buffer_m", "planning.under_keel_clearance_m", "spawn.lat", "spawn.lon"]
POWER = {"zboat_1800hs": ["power.battery_v.full", "power.battery_v.warn", "power.battery_v.crit",
                          "power.battery_v.empty", "power.drain.idle", "power.drain.load"],
         "drix08": ["power.fuel.capacity_l", "power.fuel.burn_lph_idle", "power.fuel.burn_lph_full",
                    "power.fuel.burn_exp", "power.fuel.warn_frac", "power.fuel.crit_frac"]}
unfinite = {}
for vid, power in POWER.items():
    for field in REQUIRED + power:
        for x in (NAN, INF, -INF, HUGE, -HUGE):
            m = said(put(raw(vid), field, x), vid + ".json")
            block, leaf = field.rsplit(".", 1)             # named: the block it stands in, and its own key
            if not (worded(m, vid + ".json") and block in m and leaf in m):
                unfinite["%s %s <- %s" % (vid, field, repr(x)[:8])] = m
exact = said(put(raw("drix08"), "hull.loa_m", NAN), DX)
own_words = (said(put(raw("drix08"), "maneuvering.arrival_radius_m", NAN), DX),
             said(put(raw("zboat_1800hs"), "power.battery_v.warn", NAN), SM),
             said(put(raw("drix08"), "propulsion.speeds_kn.low", NAN), DX))
check("11b. A REQUIRED NUMBER IS A FINITE ONE: NaN, either infinity and an integer past a float's range are refused in "
      "words in every required number of a battery hull and of a fuel hull (%d fields, 5 values each), the file and "
      "the field named - \"field 'hull.loa_m' must be a finite number (got nan)\" - and a rule that had words of its "
      "own for one keeps them (the waypoint radii, the battery's order, the whole knots)"
      % sum(len(REQUIRED) + len(p) for p in POWER.values()),
      lambda: not unfinite and exact == "drix08.json: field 'hull.loa_m' must be a finite number (got nan)"
      and "maneuvering.arrival_radius_m must be a number from 1 to 50 meters" in own_words[0]
      and "full > warn > crit > empty" in own_words[1] and "needs low > 0" in own_words[2],
      lambda: ("%d NOT refused in words naming the field, e.g. %s" % (len(unfinite), list(unfinite.items())[:2]))
      if unfinite else "hull.loa_m NaN: %r; radius: %r" % (exact, (own_words[0] or "")[:70]))

# 11c. EVERY ENTRY IN speeds_kn IS A SPEED: apply_vessel makes a SPEED_KN key of each, not of the named three alone.
entries = {repr(x)[:12]: said(put(raw("zboat_1800hs"), "propulsion.speeds_kn.cruise", x), SM)
           for x in (None, "x", "5", "", True, False, [4.5], {"kn": 4.5}, NAN, INF, HUGE)}
cruise_v = put(raw("zboat_1800hs"), "propulsion.speeds_kn.cruise", 4.5)
cruise = (said(cruise_v, SM), takes(cruise_v), A.SPEED_KN.get("cruise"), list(A.SPEED_STEPS_KN))
check("11c. EVERY ENTRY IN speeds_kn IS A SPEED: beside low, survey and high, an entry that is null, text (a note; "
      "\"5\" too), a boolean, a list, an object, NaN, an infinity or past a float's range is refused naming it (was: "
      "TypeError or a ValueError naming nothing out of apply_vessel, and \"5\" and true quietly speeds) - and "
      "ACCEPTED: a fourth named speed that is a number, which the hull can then be ordered at",
      lambda: len(entries) == 11
      and all(worded(m, SM) and "propulsion.speeds_kn.cruise must be a finite number" in m for m in entries.values())
      and "(got 'x')" in entries["'x'"] and "(got None)" in entries["None"]
      and cruise == (None, None, 4.5, [2, 3, 4, 5, 6]),
      lambda: "refused %d of %d, e.g. %r; a number: %r" % (
          sum(1 for m in entries.values() if worded(m, SM)), len(entries), (entries["None"] or "")[:100], cruise))


# 11d. A TOP SPEED THE WHOLE KNOTS CAN BE LISTED TO. (1e9 is asked of the validator ONLY: applied, it is a list of a
#      billion - which is the fault. 1e300 fails fast when applied, an OverflowError, and check 11 applies it.)
def high(vid, hi):
    return put(raw(vid), "propulsion.speeds_kn.high", hi)


cap_v = high("zboat_1800hs", 100)
at_cap = (said(cap_v, SM), takes(cap_v), list(A.SPEED_STEPS_KN))
over = {repr(x): said(high("zboat_1800hs", x), SM) for x in (100.5, 101, 1e9, 1e300)}
edge = {"high inf": said(high("zboat_1800hs", INF), SM), "high -inf": said(high("zboat_1800hs", -INF), SM),
        "high NaN": said(high("zboat_1800hs", NAN), SM),
        "low inf": said(put(raw("zboat_1800hs"), "propulsion.speeds_kn.low", INF), SM)}
shaft_top = said(high("drix08", 1e300), DX)
check("11d. A TOP SPEED THE WHOLE KNOTS CAN BE LISTED TO: speeds_kn.high over 100 kn is refused naming the field and "
      "the limit - 100.5, 101, 1e9, 1e300 (was: accepted, and 1e300 an OverflowError out of apply_vessel) - 100 itself "
      "loads and lists 2 to 100; an infinite or NaN high, or an infinite low, is refused in the whole-knot rule's own "
      "words (was: OverflowError, and for NaN a ValueError naming neither file nor field); and a hull with a shaft "
      "keeps the shaft's own refusal of a top speed its curve does not reach",
      lambda: at_cap == (None, None, list(range(2, 101)))
      and all(worded(m, SM) and "propulsion.speeds_kn.high must be at most 100 knots" in m for m in over.values())
      and "(got 1e+300)" in over["1e+300"]
      and all(worded(m, SM) and "propulsion.speeds_kn needs low > 0" in m for m in edge.values())
      and worded(shaft_top, DX) and "short of the hull's top speed" in shaft_top,
      lambda: "100: %s, %d steps; over: %s; edge: %s; shaft hull: %r" % (
          at_cap[:2], len(at_cap[2]), {k: (m or "ACCEPTED")[19:75] for k, m in over.items()},
          {k: (m or "ACCEPTED")[:44] for k, m in edge.items()}, (shaft_top or "ACCEPTED")[:60]))

# 11e. maneuvering.coast IS AN OBJECT, OR IS LEFT OUT - the shape that started this: a number there passed the validator
#      and was an AttributeError in apply_vessel, which asks the block for its fields.
not_objects = {repr(x): said(put(raw("drix08"), "maneuvering.coast", x), DX)
               for x in (5, 2.5, True, "x", [1, 2], 0, False, "", [])}
none_given = {}
for label, x in (("null", None), ("an empty object", {})):
    v = put(raw("drix08"), "maneuvering.coast", x)
    none_given[label] = (said(v, DX), takes(v), A.COAST_LENGTH_M)
v = raw("drix08")
del v["maneuvering"]["coast"]
none_given["left out"] = (said(v, DX), takes(v), A.COAST_LENGTH_M)
v = raw("drix08")
own_coast = (said(v, DX), takes(v), A.COAST_LENGTH_M)
past_coast = {"%s %s" % (k, s): said(put(raw("drix08"), "maneuvering.coast." + k, x), DX)
              for k in ("from_kn", "to_kn", "distance_m") for s, x in (("above", HUGE), ("below", -HUGE))}
degrade = {}
for label, blk in (("text inside", {"from_kn": "abc", "to_kn": 2.0, "distance_m": 40.3}),
                   ("the speeds reversed", {"from_kn": 2.0, "to_kn": 6.0, "distance_m": 40.3})):
    v = put(raw("drix08"), "maneuvering.coast", blk)
    degrade[label] = (said(v, DX), takes(v), A.COAST_LENGTH_M)
# (A NaN INSIDE IS REFUSED since 2026-12-11, naming it: the reading survives one, but the file is served to the page
#  whole - GET /api/vessel - and json writes it back out as bare NaN, which the page cannot parse. 11k.)
nan_coast = said(put(raw("drix08"), "maneuvering.coast", {"from_kn": NAN, "to_kn": 2.0, "distance_m": 40.3}), DX)
check("11e. maneuvering.coast IS AN OBJECT, OR IS LEFT OUT: a number, a boolean, text or a list there - 0, false, \"\" "
      "and [] too - is refused naming the field and quoting what was there (was: an AttributeError out of "
      "apply_vessel for 5, true, \"x\" and [1, 2]); null, an empty object and no key at all are a hull with no coast "
      "datum; drix08's own block still gives her 40.3 m / ln 3; a number past a float's range inside the block is "
      "refused naming it (was: OverflowError), and so is a NaN in it (the file is served to the page whole, 11k); and "
      "a block that is an object but cannot be read - text, the speeds reversed - still LOADS as no coast, the "
      "reader's own degrade",
      lambda: len(not_objects) == 9
      and all(worded(m, DX) and "maneuvering.coast must be an object" in m for m in not_objects.values())
      and "(got 5)" in not_objects["5"] and "(got 'x')" in not_objects["'x'"] and "(got False)" in not_objects["False"]
      and all(t == (None, None, None) for t in none_given.values())
      and own_coast[:2] == (None, None) and abs(own_coast[2] - 40.3 / math.log(3.0)) < 1e-9
      and all(worded(m, DX) and ("maneuvering.coast.%s is a number past a float's range" % k.split()[0]) in m
              for k, m in past_coast.items())
      and all(t == (None, None, None) for t in degrade.values())
      and worded(nan_coast, DX) and "maneuvering.coast.from_kn must be a finite number" in nan_coast,
      lambda: "not objects refused %d of %d, e.g. %r; none given %s; her own %s; past a float %d of %d; degrade %s; "
      "NaN %r" % (
          sum(1 for m in not_objects.values() if worded(m, DX)), len(not_objects), (not_objects["5"] or "")[:120],
          none_given, own_coast, sum(1 for m in past_coast.values() if worded(m, DX)), len(past_coast), degrade,
          (nan_coast or "ACCEPTED")[:90]))

# 11f. THE BLOCKS THAT ARE READ FORGIVINGLY. A slow-down block or a `roc` that cannot be read is no law, or the standoff
#      scaled off the hull (tests/coast_sim.py 15 holds the first, and that coast.js reads it the same way), so the
#      validator refuses there ONLY what that reading could not survive: a number past a float's range.
past_slow = {k: said(put(raw("drix08"), "maneuvering.slowdown." + k, HUGE), DX)
             for k in ("idle_kn", "length_m", "lag_s")}
no_law = {}
for label, blk in (("text", "slow"), ("a list", [1, 2]), ("text inside", {"idle_kn": "abc", "length_m": 23.8})):
    v = put(raw("drix08"), "maneuvering.slowdown", blk)
    no_law[label] = (said(v, DX), takes(v), A.SLOW_LAW)
inf_slow = said(put(raw("drix08"), "maneuvering.slowdown", {"idle_kn": 3.65, "length_m": INF}), DX)   # (refused: 11e)
v = raw("drix08")
her_law = (said(v, DX), takes(v), A.SLOW_LAW)
past_roc = said(put(raw("drix08"), "planning.roc", {"ship_recovery_m": HUGE}), DX)
v = put(raw("drix08"), "planning.roc", {"ship_recovery_m": 30})
roc30 = (said(v, DX), takes(v), A.roc_tracks.SHIP_RECOVERY_M)
v = put(raw("drix08"), "planning.roc", "astern")
roc_text = (said(v, DX), takes(v), A.roc_tracks.SHIP_RECOVERY_M)
check("11f. IN THE BLOCKS READ FORGIVINGLY ONLY WHAT THE READING COULD NOT SURVIVE IS REFUSED: a number past a float's "
      "range in maneuvering.slowdown (idle_kn, length_m, lag_s) or in planning.roc.ship_recovery_m is refused naming "
      "it (was: OverflowError out of apply_vessel), and so is an infinity in it (served to the page whole, 11k) - "
      "while a slow-down block that is text, a list, or holds text still LOADS as no law, drix08's own is her law, a "
      "standoff of 30 is taken, and a `roc` that is text still loads on the fallback standoff",
      lambda: all(worded(m, DX) and ("maneuvering.slowdown.%s is a number past a float's range" % k) in m
                  for k, m in past_slow.items())
      and all(t == (None, None, None) for t in no_law.values())
      and her_law[:2] == (None, None) and her_law[2] is not None and her_law[2]["Lg"] == 23.8
      and worded(past_roc, DX) and "planning.roc.ship_recovery_m is a number past a float's range" in past_roc
      and roc30 == (None, None, 30.0) and roc_text == (None, None, 50.0)
      and worded(inf_slow, DX) and "maneuvering.slowdown.length_m must be a finite number" in inf_slow,
      lambda: "slow-down past a float: %s; no law: %s; roc past a float: %r; 30 -> %s; text -> %s; infinity %r" % (
          {k: (m or "ACCEPTED")[12:70] for k, m in past_slow.items()}, no_law, (past_roc or "ACCEPTED")[:90],
          roc30, roc_text, (inf_slow or "ACCEPTED")[:90]))

# 11g. THE OPTIONAL NUMBERS THE VALIDATOR ALREADY ASKED OF, and how a refusal quotes a long value.
opt_past = {field: said(put(raw("drix08"), field, HUGE), DX)
            for field in ("hull.wind_area_side_m2", "hull.wind_area_front_m2", "hull.underwater_lateral_area_m2",
                          "hull.air_draft_m", "planning.overhead_clearance_m", "planning.supervisor_lost_s")}
areas_inf = [said(put(raw("drix08"), "hull." + k, INF), DX)
             for k in ("wind_area_side_m2", "wind_area_front_m2", "underwater_lateral_area_m2")]
long_text = said(put(raw("drix08"), "maneuvering.coast", "measured " * 150), DX)
short_text = said(put(raw("drix08"), "hull.air_draft_m", "2.85"), DX)
check("11g. THE OPTIONAL NUMBERS THE VALIDATOR ALREADY ASKED OF: an integer past a float's range in a measured area, "
      "the air draft, the overhead clearance or the supervision time is refused in that rule's own words (was: "
      "OverflowError - out of apply_vessel for the areas, out of the validator itself for the others), and an "
      "infinite area with it; and a refusal QUOTES A LONG VALUE BY ITS START AND ITS LENGTH - a 401-digit integer, a "
      "pasted paragraph - so the field's name is not buried, a short one whole",
      lambda: all(worded(m, DX) and field in m and "must be a number" in m and "... (401 characters))" in m
                  and len(m) < 200 for field, m in opt_past.items())
      and all(worded(m, DX) and "must be a number > 0 (got inf)" in m for m in areas_inf)
      and worded(long_text, DX) and "... (1352 characters))" in long_text and len(long_text) < 260
      and short_text == "drix08.json: hull.air_draft_m must be a number >= 0 (got '2.85')",
      lambda: "past a float: %s; infinite areas refused %d of 3; a paragraph: %d characters said; short: %r" % (
          {k.split(".")[1]: (len(m) if worded(m, DX) else m) for k, m in opt_past.items()},
          sum(1 for m in areas_inf if worded(m, DX)), len(long_text or ""), short_text))

# 11h-11j. THE PLACES A VESSEL IS LOADED, each asked with files of those shapes - in a folder of this suite's own: the
#          console is pointed at it (VESSELS_DIR) and back, and no file of the tree's is written.
VDIR, BDIR = os.path.join(TMP, "vessels"), os.path.join(TMP, "vessels_default_broken")
shutil.copytree(os.path.join(APP, "vessels"), VDIR)
shutil.copytree(os.path.join(APP, "vessels"), BDIR)
SHIPPED = sorted(fn[:-5] for fn in BASES)          # the files that load as they stand (check 11), as --vessel names them
INNER = [BASES[fn]["id"] for fn in sorted(BASES)]  # ... and the id each gives itself, which is what the picker lists


def write_vessel(folder, vid, v):
    with open(os.path.join(folder, vid + ".json"), "w", encoding="utf-8") as f:
        f.write(v if isinstance(v, str) else json.dumps(dict(v, id=vid)))


write_vessel(VDIR, "nested", "[" * 100000 + "]" * 100000)
write_vessel(VDIR, "coast_number", put(raw("zboat_1800hs"), "maneuvering.coast", 5))
write_vessel(VDIR, "past_float", put(raw("zboat_1800hs"), "maneuvering.approach_m", HUGE))
write_vessel(VDIR, "speed_note", put(raw("zboat_1800hs"), "propulsion.speeds_kn.source", "sea trial"))
write_vessel(BDIR, A.DEFAULT_VESSEL_ID, put(raw(A.DEFAULT_VESSEL_ID), "maneuvering.coast", 5))


def loads(vid):
    """What load_vessel says of vessels/<vid>.json: None when it loads, its refusal, or "RAISED <type>"."""
    try:
        A.load_vessel(vid)
        return None
    except (OSError, ValueError) as x:
        return str(x)
    except Exception as x:
        return "RAISED %s: %s" % (type(x).__name__, str(x)[:80])


def picker():
    """(the picker's list, the ids --vessel may name) - or "RAISED <type>", which failed the list for EVERY hull."""
    try:
        return [x["id"] for x in A.list_vessels()], A.loadable_vessel_ids()
    except Exception as x:
        return "RAISED %s: %s" % (type(x).__name__, str(x)[:80]), None


def switch(vid):
    """POST /api/vessel {id}, asked of the console's own dispatcher: (code, answer) - or "RAISED <type>", which the
    server answers 500, the new hull half applied."""
    try:
        return A.Handler._dispatch_post(None, "/api/vessel", {"id": vid})
    except Exception as x:
        return "RAISED %s: %s" % (type(x).__name__, str(x)[:80]), {}


def boot(argv):
    """boot_vessel(argv, "console"), as the console's own import runs it (_BOOT_PROGRAM): (how it ended, what it
    returned, what it printed). A chart worker and a program that imports the module are tests/state_dir.py's 5e, 5g
    and 5h."""
    err = io.StringIO()
    try:
        with contextlib.redirect_stderr(err):
            r = A.boot_vessel(argv, "console")
        return "returned", r, err.getvalue()
    except SystemExit as x:
        return "exit %s" % (x.code,), None, err.getvalue()
    except Exception as x:
        return "RAISED %s: %s" % (type(x).__name__, str(x)[:80]), None, err.getvalue()


A.VESSELS_DIR = VDIR
unread = {vid: loads(vid) for vid in ("nested", "coast_number", "past_float", "speed_note")}
offered = picker()
use("drix08_em712")
switched = {vid: switch(vid) for vid in ("coast_number", "past_float")}
still = (A.VESSEL["id"], A.BOAT_LEN_M, A.COAST_LENGTH_M is not None)
check("11h. THE FILE AS IT IS READ, AND THE PICKER: a file nested too deeply to parse is refused as invalid JSON, its "
      "name said (was: RecursionError, which is no ValueError); a coast that is a number, a radius past a float's "
      "range and a note among the speeds are each refused naming file and field; and the picker's list, and the ids "
      "--vessel may name, are the shipped hulls and none of those four (was: one such file failed the list for "
      "every hull)",
      lambda: unread["nested"] == "nested.json: invalid JSON (nested too deeply to read)"
      and worded(unread["coast_number"], "coast_number.json")
      and "maneuvering.coast must be an object" in unread["coast_number"]
      and worded(unread["past_float"], "past_float.json") and "'maneuvering.approach_m'" in unread["past_float"]
      and worded(unread["speed_note"], "speed_note.json") and "propulsion.speeds_kn.source" in unread["speed_note"]
      and len(SHIPPED) >= 4 and offered == (INNER, SHIPPED),
      lambda: "%s; the picker %s" % ({k: (m or "LOADED")[:70] for k, m in unread.items()}, offered))
check("11i. ON A SWITCH: POST /api/vessel naming a file with a coast that is a number, or a radius past a float's "
      "range, is answered 400 with the file and the field (was: the exception out of the route - a 500 - and the "
      "console left with the new hull half applied) and she is still the hull she was, whole",
      lambda: all(switched[vid][0] == 400
                  and ("vessel '%s': %s.json: " % (vid, vid)) in switched[vid][1].get("error", "") for vid in switched)
      and "maneuvering.coast must be an object" in switched["coast_number"][1]["error"]
      and "'maneuvering.approach_m' must be a finite number" in switched["past_float"][1]["error"]
      and still == ("drix08_em712", 7.71, True),
      lambda: "%s; still %s" % ({k: (r[0], str(r[1].get("error", ""))[:90]) for k, r in switched.items()}, still))

A.VESSELS_DIR = BDIR
stopped = boot([])
asked_other = boot(["--vessel", "zboat_1800hs"])
on_hull = A.VESSEL["id"]
A.VESSELS_DIR = REAL_VESSELS
use("drix08_em712")
NAMES_DEFAULT = "vessels/%s.json" % A.DEFAULT_VESSEL_ID
check("11j. AT THE START: with the DEFAULT's file holding a coast that is a number, boot_vessel - what the console's "
      "import runs - stops with exit 2, saying the file, the field and what was there, and the hulls that do load "
      "(was: an AttributeError, and so a traceback at every start); and with --vessel naming a hull that loads it "
      "starts on that hull and hands back the default's fault for main() to say",
      lambda: stopped[0] == "exit 2" and NAMES_DEFAULT in stopped[2]
      and "maneuvering.coast must be an object" in stopped[2]
      and "(got 5)" in stopped[2] and "zboat_1800hs" in stopped[2] and "Traceback" not in stopped[2]
      and asked_other[0] == "returned" and NAMES_DEFAULT in (asked_other[1] or "")
      and "maneuvering.coast must be an object" in (asked_other[1] or "") and on_hull == "zboat_1800hs",
      lambda: "no --vessel: %s, said %r | --vessel zboat_1800hs: %s on %s, fault %r" % (
          stopped[0], " ".join(stopped[2].split())[:230], asked_other[0], on_hull, (asked_other[1] or "")[:120]))

# 11k. EACH REQUIRED NUMBER IN ITS RANGE (2026-12-11; the vessel-file audit of 2026-12-07: "a hull.loa_m of -1 loads").
#      Three were faults in the simulator, not only numbers no hull has - a hull_cd of 0 or below, a length or draft of 0
#      or below on a hull with no measured underwater area (the leeway divides by their product and takes its root),
#      and a burn_exp below 0 (0 ** a negative at the first idle tick): each loaded, and the simulator raised. Each rule
#      refuses in words naming the field; its boundary, where one is allowed, loads AND sails.
BEN = "ben_cworker4.json"
RULES = [  # (hull, dotted field, refused values, accepted boundary or None, the rule's words)
    (SM, "hull.loa_m", (0, -1), None, "must be a number > 0"), (SM, "hull.beam_m", (0, -1), None, "must be a number > 0"),
    (SM, "hull.above_water_h_m", (0, -1), None, "must be a number > 0"),
    (SM, "hull.draft_m", (0, -1), None, "must be a number > 0"), (SM, "hull.wind_cd", (-1,), 0, "must be a number >= 0"),
    (SM, "hull.hull_cd", (0, -1), None, "must be a number > 0"),
    (SM, "propulsion.speeds_kn.survey", (0, -1), None, "must be a number > 0"),
    (SM, "maneuvering.max_turn_rate_deg_s", (0, -1), None, "must be a number > 0"),
    (SM, "maneuvering.lookahead_m", (0, -1), None, "must be a number > 0"),
    (SM, "autopilot.xte_ki_deg", (-1,), 0, "must be a number >= 0"),
    (SM, "autopilot.xte_i_max_deg", (-1,), 0, "must be a number >= 0"),
    (SM, "planning.nogo_buffer_m", (-1,), 0, "must be a number >= 0"),
    (SM, "planning.under_keel_clearance_m", (-1,), 0, "must be a number >= 0"),
    (SM, "power.drain.idle", (-1,), 0, "must be a number >= 0"), (SM, "power.drain.load", (-1,), 0, "must be a number >= 0"),
    (BEN, "power.fuel.burn_exp", (-1, -0.5), 0, "must be a number >= 0"),
    (BEN, "power.fuel.burn_lph_idle", (-1,), 0, "must be a number >= 0"),
    (BEN, "power.fuel.burn_lph_full", (0.5,), 1.0, "must be at least burn_lph_idle"),   # (ben idles at 1.0 l/h)
    (SM, "spawn.lat", (90.5, -91), 90, "must be from -90 to 90 degrees"),
    (SM, "spawn.lon", (180.5, -181), -180, "must be from -180 to 180 degrees"),
]


class _Calm:
    def field_at(self, *a):
        return (1.0, 180.0)

    def update_position(self, *a):
        pass


def sails(v):
    """None when the hull takes `v` and sails 60 s into a 25 kn beam wind, then idles 10 s - the leeway and the burn
    at frac 0 both run - every frame strict JSON; else what raised."""
    real = A.CURRENTS
    try:
        A.apply_vessel(copy.deepcopy(v))
        A.CURRENTS = _Calm()
        A.ENV.set_manual({"wind_kn": 25.0, "wind_from": 90.0})
        s = A.SimVcu(43.07, -70.71)
        end = A.dest_point(s.lat, s.lon, 0.0, 3000.0)
        s.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, "high", 2.0, completion="loiter")
        s.start()
        for i in range(280):
            if i == 240:
                s.stop()
            json.dumps(s.tick(0.25), allow_nan=False)
        return None
    except Exception as x:
        return "RAISED %s: %s" % (type(x).__name__, str(x)[:80])
    finally:
        A.CURRENTS = real
        A.ENV.set_manual({"clear": True})


refused_k, edge_k = {}, {}
for src, field, bad, edge, words in RULES:
    vid = src[:-5]
    for x in bad:
        refused_k["%s=%r" % (field, x)] = (said(put(raw(vid), field, x), src), src, field, words)
    if edge is not None:
        v = put(raw(vid), field, edge)
        edge_k["%s=%r" % (field, edge)] = (said(v, src), sails(v))
shipped_k = {vid: (said(raw(vid), vid + ".json"), sails(raw(vid))) for vid in WANT}
crash_k = {f: sails(put(raw(src[:-5]), f, 0 if f != "power.fuel.burn_exp" else -1))
           for src, f in ((SM, "hull.hull_cd"), (SM, "hull.loa_m"), (SM, "hull.draft_m"), (BEN, "power.fuel.burn_exp"))}
check("11k. EACH REQUIRED NUMBER IN ITS RANGE: a length, beam, height or draft, a drag coefficient, the survey speed, "
      "the turn rate or the look-ahead of 0 or below, a negative windage coefficient, gain, margin, drain, idle burn "
      "or burn exponent, a full burn below the idle, a spawn off the globe - each REFUSED naming its field (was: "
      "loaded); each boundary allowed - 0 where 0 means none - loads and sails, the leeway and the idle burn run; "
      "every shipped hull loads and sails; and the four that crashed the simulator still do, so the rule is not "
      "tighter than it needs (the sail ran: the hull_cd, length, draft and burn_exp faults)",
      lambda: all(worded(m, s) and f in m and w in m for m, s, f, w in refused_k.values())
      and all(e == (None, None) for e in edge_k.values())
      and all(t == (None, None) for t in shipped_k.values())
      and all(c and c.startswith("RAISED") for c in crash_k.values()),
      lambda: "not refused: %s; edges: %s; shipped: %s; the old crashes: %s" % (
          [k for k, (m, s, f, w) in refused_k.items() if not (worded(m, s) and f in m and w in m)][:4],
          {k: e for k, e in edge_k.items() if e != (None, None)}, {k: t for k, t in shipped_k.items() if t != (None, None)},
          {k: (c or "SAILED")[:50] for k, c in crash_k.items()}))

# 11l. EVERY NUMBER IN THE FILE, READ OR NOT, ONE THE PAGE CAN BE SERVED (2026-12-11; the audit: "non-finite numbers in
#      fields the server does not read go out as bare NaN and Infinity from GET /api/vessel"). The file goes to the page
#      whole, and json writes NaN and Infinity back out bare - not JSON - so the page could not parse its vessel. A NaN,
#      an infinity or an integer past a float's range ANYWHERE is refused, naming where; a finite one there loads; the
#      walk has no depth limit of its own; and every shipped hull, applied, is served as strict JSON.
where_l = {}
for label, field, x in (("NaN in planning.search", "planning.search.cell_m", NAN),
                        ("Infinity in display", "display.scale", INF), ("-Infinity, a key of the operator's own",
                                                                         "notes.trial", -INF),
                        ("past a float in planning.search", "planning.search.cap", HUGE)):
    where_l[label] = (said(put(raw("drix08"), field, x), DX), field)
listed_l = said(put(raw("drix08"), "notes", {"runs": [1, 2.5, NAN]}), DX)
first_l = said(put(raw("drix08"), "notes", {"a": [INF, NAN], "b": NAN}), DX)   # three: the first in the file is named
fine_l = said(put(put(raw("drix08"), "notes.trial", 3.5), "planning.search.cap", 10 ** 30), DX)
deep, cur = {"x": 1}, None
cur = deep
for _ in range(3000):
    cur["x"] = {"x": None}
    cur = cur["x"]
cur["x"] = NAN
v = raw("drix08")
v["notes"] = deep                                  # (set, not put(): put deep-copies its value, and that recurses)
deep_l = said(v, DX)
served_l = {}
for vid in WANT:
    use(vid)
    try:
        json.dumps({"vessel": A.VESSEL, "active": A.VESSEL["id"]}, allow_nan=False)
        served_l[vid] = None
    except ValueError as x:
        served_l[vid] = str(x)
check("11l. EVERY NUMBER IN THE FILE ONE THE PAGE CAN BE SERVED: a NaN, an infinity or an integer past a float's range in "
      "a field the console does not read - planning.search, display, a key of the operator's own, an entry in a list "
      "- is REFUSED naming its path, the first in the file's own order where there are several (was: loaded, and "
      "served as bare NaN / Infinity, which the page cannot parse); a "
      "finite number there still loads; one 3000 levels down is found (the walk has no recursion); and every shipped "
      "hull is served as strict JSON",
      lambda: all(worded(m, DX) and (f + " must be a finite number") in m for m, f in where_l.values())
      and worded(listed_l, DX) and "notes.runs[2] must be a finite number" in listed_l
      and worded(first_l, DX) and "notes.a[0] must be a finite number" in first_l and "(got inf)" in first_l
      and fine_l is None and worded(deep_l, DX) and "must be a finite number" in deep_l
      and all(m is None for m in served_l.values()),
      lambda: "where: %s; listed: %r; first: %r; finite: %r; deep: %r; served: %s" % (
          {k: (m or "ACCEPTED")[:70] for k, (m, f) in where_l.items()}, (listed_l or "ACCEPTED")[:80],
          (first_l or "ACCEPTED")[:60], fine_l,
          (deep_l or "ACCEPTED")[-60:], served_l))
use(A.DEFAULT_VESSEL_ID)

shutil.rmtree(TMP, ignore_errors=True)
print("\n%s (%d ran)" % ("%d CHECK(S) FAILED" % fails if fails else "all checks passed", ran))
sys.stdout.flush()
os._exit(1 if fails else 0)
