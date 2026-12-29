"""tests/wx_along.py - NOAA's forecast at each of a passage's places, for the time she is expected there (2026-12-28).

The operator: "Start step 2" - of the two steps he was offered for the weather, the second: "Put the forecast along a
passage. Show wind and sea at each section's expected time, warn above limits you set, and allow for the wind in the
fuel." The page asks /api/wx/along for the middle of each section at the time she is expected there, with the courses
the section is sailed on; the console answers each with NOAA's forecast there and the leeway its own simulator would
set her by on each course, so what a plan allows for the weather is what the simulator then does to her. The page's
side is tests/passage_wx.js.

Here the forecast is a function (no network, and nothing written outside a folder of this suite's own):
  1-1c  /api/wx/along's query: what it reads, where its limits lie, and each refusal in words
  2-2d  the leeway law by hand - a head wind, a beam wind, a sea, both, the cap, a calm - read from the hull in force,
        and the simulator's tick sets her by the same function
  3-3i  one place's row: the wind and the sea as forecast and who says so, a sea with no direction, a sea estimated
        from the wind, what could not be read, the leeway on each course asked, weather set by hand, weather off
  4-4f  the whole answer: in the order asked, one place failing alone, a place not read in time said late and asked
        again, what was read meanwhile kept, four places read at once over every ask in hand, and no NaN in it
  5-5c  the plan's two limits: read, refused in words, saved and loaded, and off in a plan that has none
  6     the wiring: the route's place, a refusal a 400, and the answer made JSON-safe

    python tests/wx_along.py      # exit 0 = pass, 1 = fail   (stdlib only; in-process: no console, no network)

ASV_APP points this at a SIDECAR copy of the tree for a mutation run.
"""
import contextlib
import importlib.util
import inspect
import io
import json
import math
import os
import shutil
import sys
import tempfile
import threading
import time

fails = 0
ran = 0
store = None                               # check 5c's folder for a plan, made there


def _crash_report(t, e, tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (t.__name__, e))
    print("".join(traceback.format_exception(t, e, tb))[-900:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    sys.stdout.flush()
    if store:                              # os._exit skips whatever would have removed it later
        shutil.rmtree(store, ignore_errors=True)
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
    print(("  ok   " if ok else "  FAIL ") + name + ("   [" + str(detail)[:1200] + "]" if detail else ""))
    if not ok:
        fails += 1


HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.environ.get("ASV_APP") or os.path.dirname(HERE))
sys.path[:] = [APP] + [p for p in sys.path if os.path.abspath(p or ".") != HERE]
with contextlib.redirect_stdout(io.StringIO()):
    spec = importlib.util.spec_from_file_location("console_for_wx_along", os.path.join(APP, "asv_console.py"))
    A = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(A)
F = A.wx_forecast
REAL_ALONG, REAL_NOW = A.WX_ALONG, A.WX_FORECAST        # the two readers as the console made them

print("NOAA's forecast along a passage:")

NOW = time.time()
T = NOW + 6 * 3600.0                                      # six hours from now
KN, RHO, MS_KN = 10.0, 1025.0, 0.514444
near = lambda a, b, tol=1e-9: a is not None and abs(a - b) <= tol
J = lambda x: json.dumps(x, sort_keys=True)


def said(path):
    """What /api/wx/along's query is refused with, or None where it is read."""
    try:
        A._wx_along_query(path)
        return None
    except ValueError as e:
        return str(e)


# ── 1. the query ─────────────────────────────────────────────────────────────────────────────
url = lambda pts, kn="10.00": "/api/wx/along?kn=%s&pts=%s" % (kn, pts)
pt = lambda lat=43.0, lon=-70.5, t=None, courses="0:90": "%s,%s,%d%s" % (lat, lon, T if t is None else t,
                                                                           "" if courses is None else "," + courses)
good = A._wx_along_query(url(";".join([pt(), pt(43.25, -70.25, T + 3600, "355"), pt(44.0, -69.0, T + 7200, None), ""])))
check("1. /api/wx/along's QUERY: her speed, then each place LAT,LON,EPOCH with the courses asked of it - several, one, "
      "or none at all - in the order given; an empty place between two semicolons is passed over",
      lambda: good == ([(43.0, -70.5, float(int(T)), [0.0, 90.0]), (43.25, -70.25, float(int(T + 3600)), [355.0]),
                        (44.0, -69.0, float(int(T + 7200)), [])], 10.0),
      lambda: good)

USAGE = "usage: /api/wx/along?kn=KN&pts=LAT,LON,EPOCH,COURSE:COURSE...;LAT,LON,EPOCH,..."
KN_SAY = "kn is her speed in knots, over 0 and at most 60"
bad1 = {
    "no speed": (said("/api/wx/along?pts=" + pt()), USAGE),
    "no places": (said("/api/wx/along?kn=10"), USAGE),
    "a place of two fields": (said(url("43.0,-70.5")), USAGE),
    "a place of five": (said(url(pt() + ",7")), USAGE),
    "a latitude that is no number": (said(url("north,-70.5,%d" % T)), USAGE),
    "a course that is no number": (said(url(pt(courses="0:east"))), USAGE),
    "a speed that is no number": (said(url(pt(), "fast")), USAGE),
    "no speed at all (0)": (said(url(pt(), "0")), KN_SAY),
    "a speed over 60": (said(url(pt(), "60.01")), KN_SAY),
    "a speed that is not finite": (said(url(pt(), "inf")), KN_SAY),
    "a speed that is NaN": (said(url(pt(), "nan")), KN_SAY),
    "no place in it": (said(url(";;")), "1 to 48 points"),
    "49 places": (said(url(";".join([pt()] * 49))), "1 to 48 points"),
    "a latitude over 90": (said(url(pt(lat=90.5))), "each point LAT,LON,EPOCH, in range"),
    "a longitude under -180": (said(url(pt(lon=-180.5))), "each point LAT,LON,EPOCH, in range"),
    "a latitude that is NaN": (said(url(pt(lat="nan"))), "each point LAT,LON,EPOCH, in range"),
    "a time over an hour ago": (said(url(pt(t=NOW - 3700))), "each time an epoch from an hour ago to 16 days ahead"),
    "a time over 16 days ahead": (said(url(pt(t=NOW + 16 * 86400 + 120))), "each time an epoch from an hour ago to 16 days ahead"),
    "13 courses": (said(url(pt(courses=":".join(str(5 * k) for k in range(13))))),
                   "at most 12 courses a point, each from 0 to under 360"),
    "a course of 360": (said(url(pt(courses="360"))), "at most 12 courses a point, each from 0 to under 360"),
    "a course under 0": (said(url(pt(courses="-5"))), "at most 12 courses a point, each from 0 to under 360"),
    "a course that is NaN": (said(url(pt(courses="nan"))), "at most 12 courses a point, each from 0 to under 360"),
}
check("1b. ... REFUSED IN WORDS, each for its own reason: what the query should look like; her speed over 0 and at most "
      "60 kn; 1 to 48 places; a place on the globe; a time from an hour ago to 16 days ahead; at most 12 courses, each "
      "from 0 to under 360",
      lambda: all(got == want for got, want in bad1.values()),
      lambda: "; ".join("%s: %s" % (k, got or "NOT REFUSED") for k, (got, want) in bad1.items() if got != want))

edge = {
    "60 kn": said(url(pt(), "60")), "48 places": said(url(";".join([pt()] * 48))),
    "the poles and the date line": said(url(pt(lat=90, lon=-180) + ";" + pt(lat=-90, lon=180))),
    "59 minutes ago": said(url(pt(t=NOW - 3540))), "16 days less a minute": said(url(pt(t=NOW + 16 * 86400 - 60))),
    "12 courses": said(url(pt(courses=":".join(str(5 * k) for k in range(12))))), "a course of 359.9": said(url(pt(courses="359.9"))),
    "a course of 0": said(url(pt(courses="0"))), "0.1 kn": said(url(pt(), "0.1")),
}
check("1c. ... AND READ RIGHT UP TO EACH LIMIT: 60 kn and 0.1 kn, 48 places, the poles and the date line, 59 minutes "
      "ago, a minute short of 16 days ahead, 12 courses, a course of 0 and of 359.9",
      lambda: all(v is None for v in edge.values()) and A.WX_ALONG_MAX_PTS == 48 and A.WX_ALONG_MAX_COURSES == 12
      and A.WX_ALONG_MAX_AHEAD_S == 16 * 86400.0 and A.WX_ALONG_MAX_BEHIND_S == 3600.0,
      lambda: "; ".join("%s: %s" % kv for kv in edge.items() if kv[1]))


# ── 2. the leeway law, by hand ───────────────────────────────────────────────────────────────
def set_speed(force_n, rho):
    """The speed a force sets her at: balanced against the quadratic drag of her hull moved sideways, capped."""
    return min(A.LEEWAY_CAP_MS, math.sqrt(force_n / (0.5 * rho * A.HULL_CD * A.HULL_A_LAT)))


def by_hand():
    """Four cases worked from the hull's figures in force: [(what leeway_en gave, what it should give)]."""
    vb = KN * MS_KN
    head = 0.5 * A.RHO_AIR * A.WIND_CD * A.WIND_A_FRONT * (10.0 + vb) ** 2       # 10 m/s on her nose, under way
    beam = 0.5 * A.RHO_AIR * A.WIND_CD * A.WIND_A_SIDE * 10.0 ** 2               # 10 m/s on her beam, stopped
    wave = 0.5 * RHO * A.G_ACCEL * (2.0 * 0.5) ** 2 * A.BOAT_BEAM_M * A.WAVE_DRIFT_CD   # a 2 m sea
    both = math.hypot(beam, wave)                                                 # the two at right angles
    return [
        (A.leeway_en(0.0, KN, 10.0, 0.0, 0.0, 0.0, RHO), (0.0, -set_speed(head, RHO), 0.0, -head)),
        (A.leeway_en(0.0, 0.0, 10.0, 90.0, 0.0, 0.0, RHO), (-set_speed(beam, RHO), 0.0, -beam, 0.0)),
        (A.leeway_en(0.0, 0.0, 0.0, 0.0, 2.0, 180.0, RHO), (0.0, set_speed(wave, RHO), 0.0, wave)),
        (A.leeway_en(0.0, 0.0, 10.0, 90.0, 2.0, 180.0, RHO),
         (-set_speed(both, RHO) * beam / both, set_speed(both, RHO) * wave / both, -beam, wave)),
    ]


hand2 = by_hand()
check("2. THE LEEWAY LAW BY HAND, from the hull's own figures: 10 m/s on her nose at 10 kn pushes on her frontal area "
      "with the wind she feels (her own speed added) and sets her astern; on her beam, stopped, on her side area and "
      "sets her down wind; a 2 m sea from the south sets her north by its mean drift; and the two together are one "
      "force, one set, along it",
      lambda: all(all(near(g, w, 1e-9) for g, w in zip(got, want)) for got, want in hand2)
      and hand2[0][0][1] < 0 and hand2[1][0][0] < 0 and hand2[2][0][1] > 0,
      lambda: [[round(x, 5) for x in got] for got, _ in hand2])
gale = A.leeway_en(0.0, KN, 60.0, 90.0, 9.0, 90.0, RHO)
check("2b. ... CAPPED: in a storm the set is LEEWAY_CAP_MS along the force, no more; in a calm - no wind over 0.05 m/s, "
      "no sea over 2 cm - there is no force and no set; and salt water sets her less than fresh for the same force",
      lambda: near(math.hypot(gale[0], gale[1]), A.LEEWAY_CAP_MS, 1e-9) and near(gale[0] / gale[1], gale[2] / gale[3], 1e-9)
      and A.leeway_en(45.0, 0.0, 0.05, 10.0, 0.02, 10.0, RHO) == (0.0, 0.0, 0.0, 0.0)
      and A.leeway_en(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, RHO) == (0.0, 0.0, 0.0, 0.0)
      and abs(A.leeway_en(0.0, KN, 10.0, 0.0, 0.0, 0.0, 1000.0)[1]) > abs(hand2[0][0][1]),
      lambda: [round(x, 4) for x in gale])
drix = [got for got, _ in hand2]
A.apply_vessel(A.load_vessel("zboat_1800hs"))
small = by_hand()
A.apply_vessel(A.load_vessel(A.DEFAULT_VESSEL_ID))
back = [got for got, _ in by_hand()]
check("2c. ... READ FROM THE HULL IN FORCE WHEN CALLED: on the small-class boat's file the same four cases come out by "
      "that hull's figures, different from the first hull's, and the first hull's again once it is put back",
      lambda: all(all(near(g, w, 1e-9) for g, w in zip(got, want)) for got, want in small)
      and [got for got, _ in small] != drix and back == drix,
      lambda: [[round(x, 5) for x in got] for got, _ in small])
tick = inspect.getsource(A.SimVcu.tick)
check("2d. ... AND THE SIMULATOR'S TICK SETS HER BY THE SAME FUNCTION, handed her heading, her speed, that instant's wind "
      "and sea and the water's density: one law for her and for the forecast along a passage",
      lambda: "drift_e, drift_n, fe, fn = leeway_en(self.heading, self.sog_kn, ws, wfrom, hs, env[\"wave_from_deg\"], rho_w)" in tick
      and tick.count("leeway_en(") == 1 and "LEEWAY_CAP_MS" not in tick and "HULL_A_LAT" not in tick)


# ── the forecast, as a function ──────────────────────────────────────────────────────────────
def wind(ms, frm, gust=None, by="nws"):
    return {"speed_ms": ms, "dir_from_deg": frm, "gust_ms": gust, "by": by, "issued_t": NOW - 1800, "valid_t": T}


def sea(hs, tp, frm, by="nws", tp_est=False):
    return {"hs_m": hs, "tp_s": tp, "tp_est": tp_est, "dir_from_deg": frm, "by": by, "issued_t": NOW - 1800, "valid_t": T}


def look_of(w=None, s=None, errors=(), beyond=()):
    return {"wind": w, "sea": s, "errors": list(errors), "beyond": list(beyond)}


class Looks:
    """WX_ALONG as a function: `table` {(lat, lon): a look, an Exception, or a function of (lat, lon, t)}. Every look
    is kept in `asked`, and `most` is the most that were in hand at once."""

    def __init__(self, table=None, default=None, wait_s=0.0):
        self.table, self.default, self.wait_s = table or {}, default, wait_s
        self.asked, self.active, self.most = [], 0, 0
        self._lock = threading.Lock()

    def look(self, lat, lon, t):
        with self._lock:
            self.asked.append((lat, lon, t))
            self.active += 1
            self.most = max(self.most, self.active)
        try:
            if self.wait_s:
                time.sleep(self.wait_s)
            v = self.table.get((lat, lon), self.default)
            if callable(v):
                v = v(lat, lon, t)
            if isinstance(v, Exception):
                raise v
            return json.loads(json.dumps(v))
        finally:
            with self._lock:
                self.active -= 1


def row(look, courses=(0.0, 90.0), man=None, enabled=True, kn=KN):
    A.WX_ALONG = Looks(default=look)
    return A._wx_row((43.0, -70.5, T, list(courses)), kn, man or {}, enabled, RHO)


NWS, GFS, WW3 = F.LABELS["nws"], F.LABELS["gfs"], F.LABELS["ww3"]
lee_of = lambda ws, wfrom, hs, wave_from, courses=(0.0, 90.0), kn=KN: [
    [round(x, 4) for x in A.leeway_en(c, kn, ws, wfrom, hs, wave_from, RHO)[:2]] for c in courses]

# ── 3. one place's row ───────────────────────────────────────────────────────────────────────
FULL = look_of(wind(10.0, 300.0, 15.0), sea(2.0, 8.0, 200.0, "ww3", True))
r3 = row(FULL)
check("3. ONE PLACE'S ROW: where it was asked for and when; the wind in knots, where it is from, its gust and who says "
      "so; the sea's height, period, direction and who says so, a forecast and not an estimate; nothing to explain; "
      "and it is not late",
      lambda: (r3["lat"], r3["lon"], r3["t"]) == (43.0, -70.5, T)
      and r3["wind"] == {"kn": 19.4, "from": 300.0, "gust_kn": 29.2, "by": NWS}
      and r3["sea"] == {"hs_m": 2.0, "tp_s": 8.0, "tp_est": True, "from": 200.0, "est": False, "by": WW3}
      and r3["why"] == "" and r3["late"] is False and set(r3) == {"lat", "lon", "t", "wind", "sea", "lee", "why", "late"},
      lambda: J(r3))
check("3b. ... THE LEEWAY ON EACH COURSE ASKED, east and north in m/s to four places, in the order asked: the law's own "
      "for her heading that course at the speed asked, in the forecast's mean wind and its sea, in the water's density "
      "- a different set on each course and at each speed, and none asked for is none given",
      lambda: r3["lee"] == lee_of(10.0, 300.0, 2.0, 200.0) and r3["lee"][0] != r3["lee"][1]
      and row(FULL, kn=4.0)["lee"] == lee_of(10.0, 300.0, 2.0, 200.0, kn=4.0) and row(FULL, kn=4.0)["lee"] != r3["lee"]
      and row(FULL, courses=(350.0, 5.0, 175.0))["lee"] == lee_of(10.0, 300.0, 2.0, 200.0, (350.0, 5.0, 175.0))
      and row(FULL, courses=())["lee"] == [] and all(len(x) == 2 for x in r3["lee"]),
      lambda: J([r3["lee"], lee_of(10.0, 300.0, 2.0, 200.0)]))
no_dir, no_dir_alone = row(look_of(wind(10.0, 300.0), sea(1.0, 6.0, None))), row(look_of(None, sea(1.0, 6.0, None)))
check("3c. A SEA WITH NO DIRECTION RUNS WITH THE WIND, as the simulator's own weather does - from the wind's quarter, "
      "and its leeway reckoned so - and from the north where there is no wind either; a wind with no gust has none",
      lambda: no_dir["sea"]["from"] == 300.0 and no_dir["lee"] == lee_of(10.0, 300.0, 1.0, 300.0)
      and no_dir["wind"]["gust_kn"] is None and no_dir["sea"]["est"] is False
      and no_dir_alone["sea"]["from"] == 0.0 and no_dir_alone["wind"] is None and no_dir_alone["lee"] == lee_of(0.0, 0.0, 1.0, 0.0),
      lambda: J([no_dir["sea"], no_dir_alone]))
est = row(look_of(wind(7.0, 250.0, by="gfs")))
est_hs, est_tp = A._sea_from_wind(7.0)
check("3d. A PLACE WITH A WIND FORECAST AND NO WAVE ONE has the sea the simulator would make of that wind: marked an "
      "ESTIMATE, said to be estimated from the wind, running with it, and explained - and her leeway is reckoned with "
      "it, as the simulator would set her",
      lambda: est["sea"] == {"hs_m": est_hs, "tp_s": est_tp, "tp_est": False, "from": 250.0, "est": True, "by": "estimated from the wind"}
      and est["wind"]["by"] == GFS and est["why"] == "no wave forecast for this place and time: the sea is estimated from the wind"
      and est["lee"] == lee_of(7.0, 250.0, est_hs, 250.0) and est_hs > 0,
      lambda: J(est))
unread = row(look_of(errors=["%s: HTTP 500" % NWS], beyond=["gfs", "ww3"]))
nothing = row(look_of())
half = row(look_of(wind(10.0, 300.0), None, errors=["%s: timed out" % WW3]))
check("3e. WHAT COULD NOT BE READ IS SAID, AND IS NOT A CALM: a source that failed in its own words, and each model whose "
      "forecast does not reach that time yet, joined in `why` - with no wind, no sea and NO leeway; a place no forecast "
      "covers says so; and a wave model that failed is said beside the estimate made in its place",
      lambda: unread["wind"] is None and unread["sea"] is None and unread["lee"] is None
      and unread["why"] == "%s: HTTP 500; %s does not reach that time yet; %s does not reach that time yet" % (NWS, GFS, WW3)
      and nothing["why"] == "no forecast covers this place" and nothing["lee"] is None and nothing["wind"] is None
      and half["why"] == "%s: timed out; no wave forecast for this place and time: the sea is estimated from the wind" % WW3
      and half["sea"]["est"] is True,
      lambda: J([unread, nothing["why"], half["why"]]))
calm = row(look_of(wind(0.04, 10.0), sea(0.01, 5.0, 10.0)))
off = row(FULL, enabled=False)
check("3f. A CALM THERE IS A READING, AND NO SET: a wind under 0.1 m/s on a sea under 2 cm gives a leeway of nothing on "
      "each course - not none; and WITH THE SIMULATOR'S WEATHER SWITCHED OFF the wind and the sea are still given and "
      "the leeway is none on every row: nothing is set by a weather that is off",
      lambda: calm["lee"] == [[0.0, 0.0], [0.0, 0.0]] and calm["wind"]["kn"] == 0.1 and calm["sea"]["hs_m"] == 0.01
      and off["lee"] is None and off["wind"] == r3["wind"] and off["sea"] == r3["sea"],
      lambda: J([calm, off["lee"]]))
h_wind = row(FULL, man={"wind_kn": 30.0})
h_dir = row(FULL, man={"wind_from": 90.0})
h_sea = row(FULL, man={"hs_m": 3.0, "wave_from": 180.0})
h_none = row(look_of(), man={"wind_kn": 20.0, "wind_from": 90.0})
ms30, ms20 = round(30.0 / 1.9438, 2), round(20.0 / 1.9438, 2)
check("3g. WEATHER SET BY HAND IS LAID OVER THE FORECAST, as the simulator lays it over its own: a wind speed set by hand "
      "is that speed from the forecast's quarter with no gust, said to be set by hand, the sea still the forecast's; a "
      "direction alone turns the forecast's wind; a sea set by hand likewise - and her leeway is reckoned with what is "
      "set. Where nothing was read, what is set by hand is all there is",
      lambda: h_wind["wind"] == {"kn": 30.0, "from": 300.0, "gust_kn": None, "by": "set by hand"} and h_wind["sea"] == r3["sea"]
      and h_wind["lee"] == lee_of(ms30, 300.0, 2.0, 200.0)
      and h_dir["wind"] == {"kn": 19.4, "from": 90.0, "gust_kn": 29.2, "by": "set by hand"} and h_dir["lee"] == lee_of(10.0, 90.0, 2.0, 200.0)
      and h_sea["sea"] == {"hs_m": 3.0, "tp_s": 8.0, "tp_est": False, "from": 180.0, "est": False, "by": "set by hand"}
      and h_sea["wind"] == r3["wind"] and h_sea["lee"] == lee_of(10.0, 300.0, 3.0, 180.0)
      and h_none["wind"] == {"kn": 20.0, "from": 90.0, "gust_kn": None, "by": "set by hand"} and h_none["sea"] is None
      and h_none["why"] == "" and h_none["lee"] == lee_of(ms20, 90.0, 0.0, 0.0),
      lambda: J([h_wind, h_dir["wind"], h_sea["sea"], h_none]))
h_tp = row(look_of(wind(7.0, 250.0)), man={"tp_s": 9.0})
h_hs = row(look_of(wind(7.0, 250.0)), man={"hs_m": 1.8})
h_per = row(FULL, man={"tp_s": 11.0})
check("3h. ... AND AN ESTIMATE IS OF THE HEIGHT: a sea estimated from the wind whose PERIOD alone is set by hand is still "
      "an estimate - its height is the wind's, and a limit does not judge it - where one whose height is set by hand is "
      "the operator's; a forecast sea with its period set by hand is said to be set by hand, and is no estimate",
      lambda: h_tp["sea"] == {"hs_m": est_hs, "tp_s": 9.0, "tp_est": False, "from": 250.0, "est": True, "by": "estimated from the wind"}
      and "estimated from the wind" in h_tp["why"]
      and h_hs["sea"]["est"] is False and h_hs["sea"]["by"] == "set by hand" and h_hs["sea"]["hs_m"] == 1.8 and h_hs["why"] == ""
      and h_per["sea"]["est"] is False and h_per["sea"]["by"] == "set by hand" and h_per["sea"]["tp_s"] == 11.0 and h_per["sea"]["hs_m"] == 2.0,
      lambda: J([h_tp, h_hs["sea"], h_per["sea"]]))

# the simulator's own monitor, built without its thread (it would read the network): what it says is set by hand
mon = A.EnvMonitor.__new__(A.EnvMonitor)
mon._lock, mon._manual, mon._enabled, mon._force = threading.Lock(), {}, True, threading.Event()
hand0 = mon.hand()
mon.set_manual({"wind_kn": 30, "hs_m": 3})
hand1 = mon.hand()
hand1[0]["wind_kn"] = 99.0                                 # (the answer is a copy: changing it changes nothing held)
mon.set_enabled(False)
hand2 = mon.hand()
mon.set_active(False)                                      # a real link: nothing is simulated
hand3 = mon.hand()
check("3i. WHAT THE SIMULATOR'S OWN MONITOR SAYS IS SET BY HAND (EnvMonitor.hand): nothing and the weather on to begin "
      "with; then what the operator set, as numbers, in an answer of its own; switched off, the same with the weather "
      "off; and on a real link nothing set and the weather on - nothing is simulated there, so the forecast stands",
      lambda: hand0 == ({}, True) and hand2 == ({"wind_kn": 30.0, "hs_m": 3.0}, False) and hand3 == ({}, True)
      and hand1[1] is True and set(hand1[0]) == {"wind_kn", "hs_m"} and hand1[0]["hs_m"] == 3.0,
      lambda: J([hand0, hand1, hand2, hand3]))


# ── 4. the whole answer ──────────────────────────────────────────────────────────────────────
class Hand:
    """ENV, for what is set by hand and whether the simulator's weather is on."""

    def __init__(self, man=None, enabled=True):
        self.man, self.enabled = man or {}, enabled

    def hand(self):
        return dict(self.man), self.enabled


class Rho:
    def __init__(self, v):
        self.v = v

    def rho(self):
        return self.v


A.DENSITY = Rho(1024.96)
A.ENV = Hand()
PLACES = [(43.0, -70.5, T, [0.0]), (43.5, -70.0, T + 3600, [90.0, 180.0]), (44.0, -69.5, T + 7200, []), (44.5, -69.0, T + 9000, [45.0])]
A.WX_ALONG = Looks({(43.0, -70.5): FULL, (43.5, -70.0): look_of(wind(7.0, 250.0)), (44.0, -69.5): RuntimeError("boom"),
                    (44.5, -69.0): look_of()})
t4 = time.time()
try:
    a4 = A.fetch_wx_along(PLACES, KN)
except Exception as e:                                     # (it never raises: 4 and 4b say so by name, not by a crash)
    a4 = {"raised": "%s: %s" % (type(e).__name__, e), "rows": [{} for _ in PLACES]}
check("4. THE WHOLE ANSWER, a row a place IN THE ORDER ASKED, each with its own place and time and read with its own "
      "courses at the speed asked and the water's density: ok because something was read, when it was answered, the "
      "speed, the density to a tenth, the weather on and nothing set by hand",
      lambda: [(r["lat"], r["lon"], r["t"]) for r in a4["rows"]] == [p[:3] for p in PLACES]
      and a4["ok"] is True and t4 - 1 <= a4["at"] <= time.time() + 1 and a4["kn"] == KN and a4["rho"] == 1025.0
      and a4["calm"] is False and a4["hand"] == [] and set(a4) == {"ok", "at", "kn", "rows", "calm", "hand", "rho"}
      and a4["rows"][0]["lee"] == [[round(x, 4) for x in A.leeway_en(0.0, KN, 10.0, 300.0, 2.0, 200.0, 1024.96)[:2]]]
      and len(a4["rows"][1]["lee"]) == 2 and a4["rows"][1]["sea"]["est"] is True
      and sorted(A.WX_ALONG.asked) == sorted(p[:3] for p in PLACES),
      lambda: J(a4)[:900])
check("4b. ... ONE PLACE FAILING ALONE: a read that raises is that row with nothing read and why, the others as they "
      "were read; a place no forecast covers is a row that says so; and with nothing read anywhere the answer is not ok",
      lambda: a4["rows"][2] == {"lat": 44.0, "lon": -69.5, "t": T + 7200, "wind": None, "sea": None, "lee": None,
                                "why": "RuntimeError: boom", "late": False}
      and a4["rows"][3]["why"] == "no forecast covers this place" and a4["rows"][0]["wind"]["kn"] == 19.4
      and (setattr(A, "WX_ALONG", Looks(default=look_of())) or A.fetch_wx_along(PLACES, KN)["ok"]) is False,
      lambda: J(a4["rows"][2:]))
A.ENV = Hand({"wind_kn": 30.0, "hs_m": 3.0}, False)
A.WX_ALONG = Looks(default=FULL)
a4c = A.fetch_wx_along(PLACES[:2], KN)
A.ENV = Hand({"tp_s": 9.0}, True)
a4c2 = A.fetch_wx_along(PLACES[:1], KN)
A.ENV = Hand()
check("4c. ... WHAT IS SET BY HAND AND WHETHER THE WEATHER IS ON are the simulator's own, asked once an answer: set by "
      "hand, it is laid over every row and listed by name, in order; switched off, the answer says calm and no row has "
      "a leeway",
      lambda: a4c["calm"] is True and a4c["hand"] == ["hs_m", "wind_kn"] and all(r["lee"] is None for r in a4c["rows"])
      and all(r["wind"]["kn"] == 30.0 and r["wind"]["by"] == "set by hand" and r["sea"]["hs_m"] == 3.0 for r in a4c["rows"])
      and a4c2["calm"] is False and a4c2["hand"] == ["tp_s"] and a4c2["rows"][0]["sea"]["tp_s"] == 9.0
      and a4c2["rows"][0]["lee"] is not None,
      lambda: J(a4c)[:600])

# a place not read in time: six places of 2.4 s each, four read at once, and an ask answered in one second. (The waits
# are sized for a busy PC: the four reads have a second to start in, and every bound has most of a second to spare.)
A.WX_ALONG_DEADLINE_S = 1.0
slow = A.WX_ALONG = Looks(default=FULL, wait_s=2.4)
six = [(40.0 + k, -70.0, T, [0.0]) for k in range(6)]
t4d = time.monotonic()
late = A.fetch_wx_along(six, KN)
took = time.monotonic() - t4d
time.sleep(2.2)                                            # the four in hand finish; the two never started are not read
check("4d. A PLACE NOT READ IN TIME IS SAID LATE, NOT WAITED FOR: an ask is answered by its deadline whatever the "
      "weather servers do - each such row with nothing read, marked late, and saying it is asked again - and not ok; "
      "the places never started are not read on after the answer has gone",
      lambda: 0.9 <= took < 2.2 and late["ok"] is False and len(late["rows"]) == 6
      and all(r == {"lat": s[0], "lon": s[1], "t": s[2], "wind": None, "sea": None, "lee": None,
                    "why": "not read within 1 s: it is asked again", "late": True} for r, s in zip(late["rows"], six))
      and len(slow.asked) == 4,
      lambda: "took %.2f s, looked at %d; %s" % (took, len(slow.asked), J(late["rows"][:1])))

# ... nor is a place still waiting its turn: two asks of four places at once, and four turns between them
both = A.WX_ALONG = Looks(default=FULL, wait_s=2.4)
late2 = [None, None]


def ask(i):
    late2[i] = A.fetch_wx_along([(50.0 + 5 * i + k, -40.0, T, []) for k in range(4)], KN)


pair = [threading.Thread(target=ask, args=(i,)) for i in range(2)]
for th in pair:
    th.start()
for th in pair:
    th.join(10)
time.sleep(2.2)
check("4d2. ... NOR IS A PLACE STILL WAITING ITS TURN READ AFTER ITS ASK HAS GONE: with two asks of four places in hand at "
      "once, the four reads that hold the turns outlast both deadlines; both asks are answered late, and the four places "
      "that never had a turn are not read once they do",
      lambda: all(a is not None and len(a["rows"]) == 4 and all(r["late"] for r in a["rows"]) for a in late2)
      and len(both.asked) == 4,
      lambda: "read %d of 8; %s" % (len(both.asked), [a and [r["late"] for r in a["rows"]] for a in late2]))

# ... what was read meanwhile is kept: a real reader on a slow network is late once, and answers at once when asked again
POINT = {"properties": {"forecastGridData": F.NWS_GRID_PREFIX + "XYZ/10,20"}}
iso = lambda t: time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime(t))
H0 = T - T % 3600
layer = lambda uom, v: {"uom": uom, "values": [{"validTime": "%s/PT6H" % iso(H0 - 3600), "value": v}]}
GRID = {"properties": {"updateTime": iso(NOW - 1800), "windSpeed": layer("wmoUnit:km_h-1", 36), "windGust": layer("wmoUnit:km_h-1", 54),
                       "windDirection": layer("wmoUnit:degree_(angle)", 200), "waveHeight": layer("wmoUnit:m", 1.5),
                       "wavePeriod": layer("nwsUnit:s", 7)}}
pages = []


def slow_net(url, timeout=None):
    pages.append(url)
    time.sleep(0.9)
    return json.dumps(POINT if "/points/" in url else GRID)


A.WX_ALONG = F.Forecast(slow_net, keep=4 * A.WX_ALONG_MAX_PTS)
first = A.fetch_wx_along(PLACES[:1], KN)                   # two pages of 0.9 s each: past the one second
time.sleep(1.6)
n_first = len(pages)
t4e = time.monotonic()
second = A.fetch_wx_along(PLACES[:1], KN)
took2 = time.monotonic() - t4e
check("4e. ... AND WHAT WAS READ MEANWHILE IS KEPT: the read in hand goes on after its ask was answered late, so the same "
      "place asked again is answered at once from what was kept, with no page fetched twice - the Weather Service's "
      "36 km/h from 200, gusting 54, on a 1.5 m sea",
      lambda: first["rows"][0]["late"] is True and n_first == 2 and len(pages) == 2 and took2 < 0.6
      and second["rows"][0]["wind"] == {"kn": 19.4, "from": 200.0, "gust_kn": 29.2, "by": NWS}
      and second["rows"][0]["sea"]["hs_m"] == 1.5 and second["rows"][0]["late"] is False and second["ok"] is True,
      lambda: "pages %d then %d, second took %.2f s; %s" % (n_first, len(pages), took2, J(second["rows"][0])[:300]))

# four places read at once, over every ask in hand
A.WX_ALONG_DEADLINE_S = 25.0
gate = A.WX_ALONG = Looks(default=FULL, wait_s=0.25)
asks = [threading.Thread(target=A.fetch_wx_along, args=([(30.0 + 10 * a + k, -60.0, T, []) for k in range(6)], KN)) for a in range(2)]
for th in asks:
    th.start()
for th in asks:
    th.join(20)
check("4f. FOUR PLACES ARE READ AT ONCE, OVER EVERY ASK IN HAND: two asks of six places each, at the same moment, never "
      "have more than WX_ALONG_WORKERS (4) reads in hand between them, and every place of both is read",
      lambda: A.WX_ALONG_WORKERS == 4 and gate.most == 4 and len(gate.asked) == 12 and not any(th.is_alive() for th in asks),
      lambda: "most at once %d, read %d" % (gate.most, len(gate.asked)))

# ── 5. the plan's two limits ─────────────────────────────────────────────────────────────────
NAN = float("nan")
read5 = [(A._wind_limit_kn(v), A._sea_limit_m(v)) for v in
         (None, 20, 20.4, 20.5, 1, 100, 0.99, 100.01, 1.25, 0.1, 15, 0.09, 15.01, True, NAN, "20", [20], float("inf"))]
check("5. THE PLAN'S TWO LIMITS AS THE CONSOLE READS THEM: the wind's a whole knot from 1 to 100 and the sea's a tenth of "
      "a meter from 0.1 to 15, each rounded halves up; anything else - none, out of range, not a number, a boolean, a "
      "string - is off",
      lambda: read5 == [(None, None), (20, None), (20, None), (21, None), (1, 1.0), (100, None), (None, 1.0), (None, None),
                        (1, 1.3), (None, 0.1), (15, 15.0), (None, None), (15, None), (None, None), (None, None),
                        (None, None), (None, None), (None, None)]
      and isinstance(A._wind_limit_kn(20.5), int),
      lambda: read5)


def body_said(field, v):
    try:
        A.check_plan_body({"waypoints": [], field: v})
        return "ok"
    except A.PlanRefused as e:
        return str(e)


WIND_SAY = "wind_limit_kn must be a speed in knots from 1 to 100, or none (got %s) - nothing was saved"
SEA_SAY = "sea_limit_m must be a height in meters from 0.1 to 15, or none (got %s) - nothing was saved"
# (keyed by the value's repr: True is 1 to a dict)
body5 = {("wind_limit_kn", repr(v)): body_said("wind_limit_kn", v) for v in (None, 1, 100, 20.5, 0.5, 101, -20, "20", True, NAN)}
body5.update({("sea_limit_m", repr(v)): body_said("sea_limit_m", v) for v in (None, 0.1, 15, 1.25, 0.05, 15.5, -1, "1.5", False, NAN)})
got_of = lambda said_: said_[said_.index("(got ") + 5:said_.index(") - nothing")] if "(got " in said_ else None
check("5b. A SAVE WITH A LIMIT THE PLAN CANNOT HOLD IS REFUSED IN WORDS, naming the field, its range and what was sent: "
      "out of range, a string, a boolean, NaN; none and anything in range are taken",
      lambda: all(body5[("wind_limit_kn", repr(v))] == "ok" for v in (None, 1, 100, 20.5))
      and all(body5[("sea_limit_m", repr(v))] == "ok" for v in (None, 0.1, 15, 1.25))
      and all(body5[k] == WIND_SAY % got_of(body5[k]) and got_of(body5[k]) for k in body5 if k[0] == "wind_limit_kn" and body5[k] != "ok")
      and all(body5[k] == SEA_SAY % got_of(body5[k]) and got_of(body5[k]) for k in body5 if k[0] == "sea_limit_m" and body5[k] != "ok")
      and sum(1 for v in body5.values() if v != "ok") == 12,
      lambda: "; ".join("%s=%s: %s" % (k[0], k[1], v[:60]) for k, v in body5.items()))

store = tempfile.mkdtemp(prefix="wx_along_")
out5 = {}
try:
    def fresh():
        with contextlib.redirect_stdout(io.StringIO()):
            A.use_state_dir(store)

    fresh()
    empty = A.load_mission()
    out5["empty"] = (empty.get("wind_limit_kn", "absent"), empty.get("sea_limit_m", "absent"))
    A.save_mission({"waypoints": [], "wind_limit_kn": 20.5, "sea_limit_m": 1.25})
    fresh()
    kept = A.load_mission()
    out5["kept"] = (kept.get("wind_limit_kn"), kept.get("sea_limit_m"))
    with open(A.MISSION_PATH, encoding="utf-8") as fh:
        doc = json.load(fh)
    out5["file"] = (doc.get("wind_limit_kn"), doc.get("sea_limit_m"))
    before = open(A.MISSION_PATH, "rb").read()
    try:
        A.save_mission({"waypoints": [], "wind_limit_kn": 20, "sea_limit_m": 40})
        out5["bad"] = "saved"
    except A.PlanRefused:
        out5["bad"] = "refused" if open(A.MISSION_PATH, "rb").read() == before else "refused, file changed"
    doc["wind_limit_kn"], doc["sea_limit_m"] = 400, "high"
    with open(A.MISSION_PATH, "w", encoding="utf-8") as fh:
        fh.write(json.dumps(doc))
    fresh()
    odd = A.load_mission()
    out5["odd file"] = (odd.get("wind_limit_kn", "absent"), odd.get("sea_limit_m", "absent"))
    A.save_mission({"waypoints": []})
    fresh()
    off5 = A.load_mission()
    out5["off"] = (off5.get("wind_limit_kn", "absent"), off5.get("sea_limit_m", "absent"))
finally:
    shutil.rmtree(store, ignore_errors=True)
check("5c. SAVED AND LOADED WITH THE PLAN: a console with no plan has both limits off; a plan saved with them comes back "
      "with them, rounded, after a restart, and the file holds them; a save with one out of range is refused and the "
      "file is not touched; a file holding what no plan can is read as off; and a plan saved without them has them off",
      lambda: out5 == {"empty": (None, None), "kept": (21, 1.3), "file": (21, 1.3), "bad": "refused",
                       "odd file": (None, None), "off": (None, None)},
      lambda: out5)

# ── 6. the wiring ────────────────────────────────────────────────────────────────────────────
src = inspect.getsource(A)
get = src[src.index("def do_GET"):]
A.WX_ALONG = Looks(default=look_of(wind(10.0, 300.0), sea(NAN, 8.0, 200.0)))
safe = json.dumps(A.finite_only(A.fetch_wx_along(PLACES[:1], KN)), allow_nan=False)
check("6. THE WIRING: /api/wx/along is answered before /api/water/along and the routes after it; its query is read first "
      "and a refusal is a 400 with the words; the answer goes out through finite_only, so a number that is not one "
      "never reaches the page as NaN; the forecast's reader for a passage is one of its own, keeping four asks' places; "
      "and the module is among the files a copied console carries",
      lambda: 0 <= get.index('self.path.startswith("/api/wx/along")') < get.index('self.path.startswith("/api/water/along")')
      and "samples, kn = _wx_along_query(self.path)" in get
      and "self._send(200, json.dumps(finite_only(fetch_wx_along(samples, kn))))" in get
      and get[get.index("samples, kn = _wx_along_query(self.path)"):].split("self._send(200")[0].count('return self._send(400, json.dumps({"error": str(e)}))') == 1
      and '"hs_m": null' in safe
      and "WX_ALONG = wx_forecast.Forecast(lambda url, timeout: _env_http_get(url, timeout), keep=4 * WX_ALONG_MAX_PTS)" in src
      and REAL_ALONG is not REAL_NOW and isinstance(REAL_ALONG, F.Forecast) and REAL_ALONG._max == 4 * A.WX_ALONG_MAX_PTS
      and REAL_NOW._max == F.KEEP
      and "wx_forecast.py" in A.BUILD_PY,
      lambda: safe[:300])

print("\n%s (%d ran)" % ("%d CHECK(S) FAILED" % fails if fails else "all checks passed", ran))
sys.stdout.flush()
os._exit(1 if fails else 0)
