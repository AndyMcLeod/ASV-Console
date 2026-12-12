"""tests/finite_wire.py - nothing non-finite leaves this console.

    python tests/finite_wire.py      # exit 0 = pass, 1 = fail   (stdlib Python)

⚠⚠ A NaN IS NOT A BLANK FIELD, IT IS A DEAD CONSOLE. `json.dumps` writes `NaN` bare,
which is not JSON, so the browser's `JSON.parse` throws on the entire frame. The telemetry
stream is that frame four times a second, so one bad number stops the page updating
altogether - and nothing on screen says why. `json.loads` accepts a bare NaN, so it also
round-trips: a NaN written into mission.json comes back out as one.

⚠ AND clamp IS NaN-TRANSPARENT BY DESIGN, which is what makes the boundary necessary.
`NaN < lo` and `NaN > hi` are both False, so `clamp` returns the NaN untouched. Substituting a
value inside clamp is the obvious move and is wrong: `lo` is the conservative end of a
percentage and a HARD TURN at `clamp(d_cross / v_thru, -0.9, 0.9)`. The guarantee lives where
the number leaves, not where it is bounded.
"""
import json
import math
import os
import sys
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
sys.path.insert(0, APP)


def _crash_report(exc_type, exc, tb):
    print("  FAIL 0. the suite itself CRASHED before finishing - "
          + "".join(traceback.format_exception_only(exc_type, exc)).strip())
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    os._exit(1)


sys.excepthook = _crash_report

import asv_console as A                                             # noqa: E402

fails = 0
ran = 0


def check(name, cond, detail):
    global fails, ran
    ran += 1
    try:
        ok = bool(cond() if callable(cond) else cond)
        note = detail() if callable(detail) else detail
    except Exception as e:                                          # noqa: BLE001
        ok, note = False, "THREW: %s" % e
    print(("  ok   " if ok else "  FAIL ") + name + ("   [%s]" % note if note else ""))
    if not ok:
        fails += 1


def strict(s):
    """Parse the way a BROWSER does - refusing the three tokens JSON does not have."""
    def no(c):
        raise ValueError("not JSON: " + c)
    return json.loads(s, parse_constant=no)


print("Nothing non-finite leaves this console:")

_src = open(os.path.join(APP, "asv_console.py"), encoding="utf-8").read()

NAN = float("nan")
INF = float("inf")

# -- 1. the defect this exists for ------------------------------------------------------
check("1. clamp is NaN-TRANSPARENT, which is the whole reason a boundary is needed",
      lambda: math.isnan(A.clamp(NAN, 0.0, 100.0)),
      "clamp(nan, 0, 100) -> nan: `NaN < lo` and `NaN > hi` are both False, so it takes the "
      "else arm. This is asserted, not deplored - substituting a value here would be a silent "
      "hard turn at clamp(d_cross / v_thru, -0.9, 0.9)")

_raw = json.dumps({"fuel_pct": A.clamp(NAN, 0.0, 100.0)})


def _raw_rejected():
    """Does a strict (browser-like) parse refuse that frame? It must."""
    try:
        strict(_raw)
        return False
    except ValueError:
        return True


check("1b. ... and that NaN, serialized, is NOT JSON - the browser refuses the whole frame",
      lambda: "NaN" in _raw and _raw_rejected(),
      lambda: "json.dumps gave %s, which JSON.parse throws on - so the console stops updating "
              "entirely rather than blanking one field" % _raw)


# -- 2. the boundary --------------------------------------------------------------------
_clean = A.finite_only({"fuel_pct": NAN, "range_nm": INF, "sog_kn": 7.2,
                        "status": {"cog_deg": NAN, "heading_deg": 91.0},
                        "legs": [1.5, NAN, 3.0]})
check("2. finite_only replaces every non-finite with null, at every depth",
      lambda: _clean["fuel_pct"] is None and _clean["range_nm"] is None
              and _clean["status"]["cog_deg"] is None and _clean["legs"][1] is None,
      lambda: "%s - `null` is what every one of these readouts already shows for "
              "'not reported'" % json.dumps(_clean))

check("2b. ... and leaves every FINITE number exactly as it was",
      lambda: _clean["sog_kn"] == 7.2 and _clean["status"]["heading_deg"] == 91.0
              and _clean["legs"] == [1.5, None, 3.0],
      lambda: "sog %s, heading %s, legs %s - a backstop that rounded or dropped good numbers "
              "would be a worse bug than the one it fixes"
              % (_clean["sog_kn"], _clean["status"]["heading_deg"], _clean["legs"]))

check("2c. ... and what comes out PARSES the way a browser parses",
      lambda: strict(json.dumps(_clean)) is not None,
      "the same frame that threw above goes through a strict parse now")

# -- 3. the reachable entry --------------------------------------------------------------
# ⚠⚠ json.loads ACCEPTS A BARE NaN. This is not hypothetical arithmetic: a NaN in
# mission.json survives the parse, survives `float()`, and is published.
_plan = json.loads('{"approach_radius_m": NaN, "arrival_radius_m": 5.0}')
check("3. a NaN in the PLAN FILE survives json.loads and float() - neither refuses it",
      lambda: math.isnan(_plan["approach_radius_m"])
              and math.isnan(float(_plan["approach_radius_m"])),
      "which is why the radii are checked where they are READ, not where they are used")

check("3b. ... and _finite refuses it, falling back to the same default an ABSENT field gets",
      lambda: A._finite(NAN, 2.0) == 2.0 and A._finite(INF, 2.0) == 2.0
              and A._finite(None, 2.0) == 2.0 and A._finite("x", 2.0) == 2.0
              and A._finite(0, 2.0) == 2.0,
      "nan / inf / None / a string / 0 all fall back - 0 because the call sites read "
      "`x or default` before this and 0 has always meant 'unset' there")

# ⚠⚠ AND THE CALL SITES USE IT. Check 3b proves the HELPER refuses a NaN; nothing
# proved anyone CALLS it, and the mutation that put the raw `float(x or default)` back survived
# a whole sweep because of that. It is the third time this session a check has tested a
# mechanism while its call sites went unguarded - setTip and lineNo were the other two.
check("3d. ... and the plan's radii actually GO THROUGH it, which 3b does not establish",
      lambda: '_finite(approach_radius_m, WP_APPROACH_M)' in _src
              and '_finite(arrival_radius_m, ARRIVAL_DEFAULT_M)' in _src
              and 'float(approach_radius_m or' not in _src,
      lambda: "approach: %s | arrival: %s | raw cast gone: %s"
              % ('_finite(approach_radius_m, WP_APPROACH_M)' in _src,
                 '_finite(arrival_radius_m, ARRIVAL_DEFAULT_M)' in _src,
                 'float(approach_radius_m or' not in _src))

check("3c. ... and passes a good value straight through",
      lambda: A._finite(3.5, 2.0) == 3.5 and A._finite("4", 2.0) == 4.0,
      "a guard that also rejected valid input would be the same defect facing the other way")

# -- 4. the wire itself, both doors -------------------------------------------------------
# ⚠ SOURCE-ANCHORED, AND SAID SO: driving the real _publish needs a subscriber queue and a
# running engine, which tests/data_routes.py owns. What is pinned here is that BOTH doors a
# frame leaves by go through the sanitizer - the 4 Hz stream and the polled /api/state, since a
# page fetches the latter on load and would fail before the stream ever opened.
check("4. both doors a frame leaves by are sanitized - the stream AND the polled route",
      lambda: "json.dumps(finite_only(event))" in _src
              and "json.dumps(finite_only(ENGINE.state()))" in _src,
      lambda: "stream: %s | polled: %s"
              % ("json.dumps(finite_only(event))" in _src,
                 "json.dumps(finite_only(ENGINE.state()))" in _src))

# ── THE TWO OVERRIDES THAT TOOK A NON-FINITE NUMBER (the 2026-10-16 review, finding 10) ──────────────────────────────
# /api/env and /api/waterlevel cast with float() and no finiteness check; json.loads accepts a bare Infinity or NaN, so
# wind_from=inf reached math.sin on every sim tick (twelve raising ticks read as LINK LOST) and hs_m=inf left her
# position NaN until Reset. Refused in words now, as the plan's fields and every other command surface refuse them.


def _refuses(fn):
    try:
        fn()
        return None
    except (TypeError, ValueError) as e:
        return str(e)


env_inf = _refuses(lambda: A.ENV.set_manual({"wind_kn": float("inf")}))
env_nan = _refuses(lambda: A.ENV.set_manual({"wave_from": float("nan")}))
env_txt = _refuses(lambda: A.ENV.set_manual({"hs_m": "Infinity"}))
env_ok = _refuses(lambda: A.ENV.set_manual({"wind_kn": 12.5, "wind_from": 270}))
env_has = dict(getattr(A.ENV, "_manual", {}) or {})
A.ENV.set_manual({"clear": True})
wl_nan = _refuses(lambda: A.WATER.set_manual(float("nan")))
wl_inf = _refuses(lambda: A.WATER.set_manual("inf"))
wl_ok = _refuses(lambda: A.WATER.set_manual(0.35))
wl_has = A.WATER.snapshot().get("offset_m")
A.WATER.set_manual(None)
check("5. THE ENV AND WATER-LEVEL OVERRIDES REFUSE A NON-FINITE NUMBER in words (Infinity, NaN, the string 'Infinity'), "
      "and take a finite one as before",
      lambda: env_inf and "finite" in env_inf and env_nan and "finite" in env_nan and env_txt and "finite" in env_txt
      and env_ok is None and env_has.get("wind_kn") == 12.5 and env_has.get("wind_from") == 270
      and wl_nan and "finite" in wl_nan and wl_inf and "finite" in wl_inf and wl_ok is None and wl_has == 0.35,
      "env: inf %r, nan %r, text %r, ok %r -> %s; water: nan %r, inf %r, ok %r -> %s"
      % (env_inf, env_nan, env_txt, env_ok, env_has, wl_nan, wl_inf, wl_ok, wl_has))

# ── POST RESPONSES AND THE FIRST SSE FRAME GO THROUGH finite_only TOO (the 2026-10-16 review, finding 21) ───────────
# The GET responders and the stream did; a POST's answer did not, so a NaN posted to /api/roc as a range or a heading came
# back as a bare NaN the page could not parse - and was persisted. An optional number off a body is refused non-finite now.
of_nan = _refuses(lambda: A._opt_float(float("nan")))
of_inf = _refuses(lambda: A._opt_float("inf"))
of_ok = A._opt_float("12.5")
check("6. THE POST RESPONDER AND THE FIRST SSE FRAME pass finite_only, and an optional number off a body refuses NaN and "
      "inf in words while taking 12.5",
      lambda: "self._send(code, json.dumps(finite_only(obj)))" in _src
      and "json.dumps(finite_only(ENGINE.state())).encode()" in _src
      and of_nan and "finite" in of_nan and of_inf and "finite" in of_inf and of_ok == 12.5,
      "post responder %s; sse %s; nan %r; inf %r; ok %r"
      % ("self._send(code, json.dumps(finite_only(obj)))" in _src, "json.dumps(finite_only(ENGINE.state())).encode()" in _src,
         of_nan, of_inf, of_ok))


# ── 7. THE SIMULATOR TAKES ONLY FINITE NUMBERS FROM ITS MONITORS (the review of 2026-11-29) ─────────────────────────────
# One stream sample that was NaN (truthy, so `if fld and fld[0]` let it in) made her position NaN for good - the frame's
# lat NaN, the run still "running"; an infinite one raised ("math domain error") and the link went down; a wind with no
# direction raised in the tick (a None plus the veer) and counted a link fault. Each now applies as none for that tick.
class _BadFor1:
    def __init__(self, bad):
        self.bad, self.n = bad, 0

    def field_at(self, *a):
        self.n += 1
        return self.bad if self.n == 3 else (0.5, 90.0)

    def snapshot(self):
        return {"ok": True, "speed_kn": 0.5, "set_deg": 90.0, "source": "test"}

    def update_position(self, *a):
        pass


_cur0, _fld0, _en0 = A.CURRENTS, A.ENV.field, A.ENV.is_enabled
_bad = {}
try:
    A.ENV.is_enabled = lambda: True
    for label, stream, env in (("stream NaN", (float("nan"), 90.0), None), ("stream inf", (float("inf"), 90.0), None),
                               ("set NaN", (1.0, float("nan")), None),
                               ("wind no direction", None, {"wind_from_deg": None, "wind_speed_ms": 7.0, "gust_factor": 1.0,
                                                            "wave_from_deg": 0.0, "hs_m": 0.0, "tp_s": 4.0}),
                               ("sea NaN", None, {"wind_from_deg": 270.0, "wind_speed_ms": 7.0, "gust_factor": 1.0,
                                                  "wave_from_deg": float("nan"), "hs_m": 0.8, "tp_s": float("nan")})):
        A.CURRENTS = _BadFor1(stream if stream is not None else (0.5, 90.0))
        A.ENV.field = (lambda e=env: e)
        v = A.SimVcu(43.07, -70.71)
        end = A.dest_point(v.lat, v.lon, 0.0, 2000.0)
        v.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, "survey", 2.0, completion="loiter")
        v.start()
        err, fr = None, None
        try:
            for _ in range(40):
                fr = v.tick(0.25)
        except Exception as e:                                     # noqa: BLE001 - the defect is a raise
            err = "%s: %s" % (type(e).__name__, e)
        _bad[label] = (err, all(math.isfinite(x) for x in (v.lat, v.lon, v.heading, v.sog_kn)),
                       bool(fr and fr.get("running")))
finally:
    A.CURRENTS, A.ENV.field, A.ENV.is_enabled = _cur0, _fld0, _en0
check("7. THE SIMULATOR TAKES ONLY FINITE NUMBERS FROM ITS MONITORS: a stream sample that is NaN or infinite, a set that is "
      "NaN, a wind with no direction, a sea whose direction and period are NaN - for one tick or every tick - and she runs on "
      "with a finite position, heading and speed, nothing raised (was: lat NaN for good, the link down, a link fault)",
      all(e is None and fin and run for e, fin, run in _bad.values()), repr(_bad))

print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails
      else ("\nall checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
