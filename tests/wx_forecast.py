"""tests/wx_forecast.py - what no buoy reports is NOAA's forecast for now, and it says so (2026-12-28).

The operator, told that the simulator had no weather at all where no buoy was in reach: "Start step 1" - the forecast
fills in where no buoy does, the buoys first, and a forecast always labeled as one.

WHAT IT HOLDS. 1-9 the reader (wx_forecast.py) on pages in the shape the two services publish, by a network that is a
function: the Weather Service's spans, units and gust; a harbor cell published as one 0 is "not forecast here", never
flat calm; the global grid blended over four points and two times, and refused for waves unless all four are water; what
cannot be read is said and never raised; nothing is fetched twice in half an hour. 10-15 the console: the forecast is
asked only for the half the buoys do not supply, an old report gives way to it and stands where it cannot be read, a
value set by hand is never called a forecast, and the simulator is pushed by it. 16-17 what the forecast along a
passage asks of the reader (tests/wx_along.py): a time no model reaches yet is an answer and not a fault, any other
refusal is said in the server's own words, and a reader holds as many entries as it was built to.

    python tests/wx_forecast.py     # exit 0 = pass, 1 = fail   (in-process: no console, no network)
"""

import importlib.util
import io
import json
import math
import os
import sys
import threading
import time
import urllib.error
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
sys.path[:] = [APP] + [p for p in sys.path if os.path.abspath(p or ".") != HERE]   # this suite shares its module's name

fails = 0
ran = 0


def _crash_report(t, e, tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (t.__name__, e))
    print("".join(traceback.format_exception(t, e, tb))[-900:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    sys.stdout.flush()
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


spec = importlib.util.spec_from_file_location("console_for_wx_forecast", os.path.join(APP, "asv_console.py"))
A = importlib.util.module_from_spec(spec)
spec.loader.exec_module(A)
F = A.wx_forecast

print("What no buoy reports is NOAA's forecast for now, and it says so:")

near = lambda a, b, tol=1e-6: a is not None and abs(a - b) <= tol
iso = lambda t: time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime(t))
T = 1798500000 - 1798500000 % 10800 + 4500.0            # 1 h 15 min past a three-hour mark
GRID = F.NWS_GRID_PREFIX + "XYZ/10,20"


def layer(uom, *rows):
    return {"uom": uom, "values": [{"validTime": "%s/%s" % (iso(t), d), "value": v} for t, d, v in rows]}


def grid_page(t=T, **over):
    """A Weather Service grid page: 36 km/h from 200, gusting 54, seas 1.5 m at 7 s, for the hour that holds `t`."""
    h = t - t % 3600
    props = {"updateTime": iso(t - 1800),
             "windSpeed": layer("wmoUnit:km_h-1", (h - 3600, "PT1H", 90), (h, "PT1H", 36), (h + 3600, "P1DT2H", 72)),
             "windGust": layer("wmoUnit:km_h-1", (h - 7200, "PT4H", 54)),
             "windDirection": layer("wmoUnit:degree_(angle)", (h - 7200, "P7D", 200)),
             "waveHeight": layer("wmoUnit:m", (h - 7200, "PT12H", 1.5)),
             "wavePeriod": layer("nwsUnit:s", (h - 7200, "PT12H", 7))}
    props.update(over)
    return {"properties": {k: v for k, v in props.items() if v is not None}}


class Net:
    """The network as a function. `pages`: a URL's beginning -> a document, a text, an Exception, or a function of the
    URL. Every request is kept in `asked`; one nothing answers fails as an unreachable host does."""

    def __init__(self, **pages):
        self.pages, self.asked = pages, []

    def __call__(self, url, timeout=None):
        self.asked.append(url)
        kind = ("points" if "/points/" in url else "grid" if url.startswith(F.NWS_GRID_PREFIX)
                else "wind" if "ncep_global" in url else "waves" if "ww3_global" in url else "ndbc")
        page = self.pages.get(kind)
        if callable(page) and not isinstance(page, Exception):
            page = page(url)
        if page is None:
            page = urllib.error.URLError("no route to host")
        if isinstance(page, Exception):
            raise page
        return page if isinstance(page, str) else json.dumps(page)

    def kinds(self):
        return ["points" if "/points/" in u else "grid" if u.startswith(F.NWS_GRID_PREFIX)
                else "wind" if "ncep_global" in u else "waves" if "ww3_global" in u else "ndbc" for u in self.asked]


def not_found(_url=None):
    return urllib.error.HTTPError("https://api.weather.gov/points/0,0", 404, "Not Found", {}, None)


POINT = {"properties": {"forecastGridData": GRID}}


def erddap(value):
    """A global model's page: value(name, epoch, lat, lon) for every node the request's own ranges name."""
    def page(url):
        q = urllib.parse.unquote(url.split("?", 1)[1])
        names, axes = [], None
        for part in q.replace("],", "]|").split("|"):
            names.append(part.split("[", 1)[0])
            axes = [[x.strip("()") for x in a.split("):(")] for a in part.split("[", 1)[1].rstrip("]").split("][")]
        ts = [a for a in axes[0]]
        las, los = [float(x) for x in axes[-2]], [float(x) for x in axes[-1]]
        rows = []
        for t in ts:
            et = time.mktime(time.strptime(t, "%Y-%m-%dT%H:%M:%SZ")) - time.timezone
            for la in sorted(set(las)):
                for lo in sorted(set(los)):
                    rows.append([t] + ([0.0] if len(axes) == 4 else []) + [la, lo] + [value(n, et, la, lo) for n in names])
        return {"table": {"columnNames": ["time"] + (["depth"] if len(axes) == 4 else []) + ["latitude", "longitude"]
                          + names, "rows": rows}}
    return page


def fc(net, t=T):
    clock = {"t": t}
    f = F.Forecast(net, clock=lambda: clock["t"])
    return f, clock


# ── 1-3. THE WEATHER SERVICE'S GRID ──────────────────────────────────────────────────────────
n1 = Net(points=POINT, grid=grid_page())
f1, _ = fc(n1)
g1 = f1.look(43.0, -70.5, T)
h1 = T - T % 3600
edge = [(f1.look(43.0, -70.5, x, sea=False)["wind"] or {}).get("speed_ms", -1.0)      # -1: no reading at all
        for x in (h1 - 1, h1, h1 + 3599, h1 + 3600, h1 + 26 * 3600)]
check("1. the Weather Service's grid: the span that holds the moment (its start in it, its end not, a day and more long), km/h read as m/s, the "
      "gust, the direction it blows from, the waves and their period - in two requests, and the global models not asked",
      lambda: near(g1["wind"]["speed_ms"], 10.0) and near(g1["wind"]["gust_ms"], 15.0)
      and g1["wind"]["dir_from_deg"] == 200.0 and g1["wind"]["by"] == "nws" and near(g1["wind"]["issued_t"], T - 1800)
      and g1["sea"]["hs_m"] == 1.5 and g1["sea"]["tp_s"] == 7.0 and g1["sea"]["tp_est"] is False
      and g1["sea"]["dir_from_deg"] is None and g1["errors"] == []
      and [round(x, 6) for x in edge] == [25.0, 10.0, 10.0, 20.0, 20.0] and n1.kinds() == ["points", "grid"]
      and n1.asked[0].endswith("/points/43,-70.5"),
      lambda: "%s; edges %s; %s" % (g1, edge, n1.kinds()))

wave0 = {"waveHeight": layer("wmoUnit:m", (h1 - 7200, "P7D", 0)), "wavePeriod": layer("nwsUnit:s", (h1 - 7200, "P7D", 6))}
calm = {"waveHeight": layer("wmoUnit:m", (h1 - 7200, "PT4H", 0), (h1 + 7200, "PT4H", 0.6)),
        "wavePeriod": layer("nwsUnit:s", (h1 - 7200, "PT4H", 0), (h1 + 7200, "PT4H", 5))}
land = erddap(lambda n, t, la, lo: None if lo < 289.4 else 5.91)            # New Castle, 2026-12-28: one point is water
nh = Net(points=POINT, grid=grid_page(**wave0), waves=land)
gh = fc(nh)[0].look(43.073, -70.71, T)
gc = fc(Net(points=POINT, grid=grid_page(**calm)))[0].look(43.0, -70.5, T)
check("2. a harbor cell published as one 0 for the week is not forecast: no sea there, and the global model's 5.91 m from "
      "the one point of four that is water is not taken in its place; a 0 beside a sea later in the week is a calm hour",
      lambda: gh["sea"] is None and gh["errors"] == [] and gh["wind"] is not None and nh.kinds() == ["points", "grid", "waves"]
      and gc["sea"]["hs_m"] == 0.0 and gc["sea"]["tp_s"] == F.PERIOD_MIN_S,
      lambda: "harbor %s; calm %s" % (gh, gc["sea"]))

no_tp = fc(Net(points=POINT, grid=grid_page(waveHeight=layer("wmoUnit:m", (h1, "PT1H", 4.0)),
                                            wavePeriod={"values": []})))[0].look(43.0, -70.5, T)["sea"]
zero_tp = fc(Net(points=POINT, grid=grid_page(wavePeriod=layer("nwsUnit:s", (h1, "PT1H", 0), (h1 + 3600, "PT1H", 8)))))[0] \
    .look(43.0, -70.5, T)["sea"]
# 5.8 m at 3 s is what the grid gave on Jeffreys Ledge, 2026-12-28; a wave that high is at least 5.1 s long in time
steep = [fc(Net(points=POINT, grid=grid_page(waveHeight=layer("wmoUnit:m", (h1, "PT1H", 5.8)),
                                             wavePeriod=layer("nwsUnit:s", (h1, "PT1H", tp)))))[0].look(43.0, -70.5, T)["sea"]
         for tp in (3, 5, 6)]
check("3. a wave height with no period, a period published as 0, or one too short for a wave that high to stand "
      "(one seventh of its length: Michell, 1893), takes the fully developed sea's, 5.0 x sqrt(Hs) (Pierson and "
      "Moskowitz, 1964), and is marked as estimated; a period the height can have is kept",
      lambda: near(no_tp["tp_s"], 10.0, 0.01) and no_tp["tp_est"] is True
      and near(zero_tp["tp_s"], 5.0 * math.sqrt(1.5), 0.01) and zero_tp["tp_est"] is True
      and near(F.shortest_period(5.8), 5.10, 0.01)
      and [(round(s["tp_s"], 2), s["tp_est"]) for s in steep] == [(12.04, True), (12.04, True), (6.0, False)],
      lambda: "%s; %s; %s" % (no_tp, zero_tp, [(s["tp_s"], s["tp_est"]) for s in steep]))

# ── 4. WHAT IS REFUSED ───────────────────────────────────────────────────────────────────────
GOOD_WIND = erddap(lambda n, t, la, lo: {"ugrd10m": 3.0, "vgrd10m": 4.0}[n])


def refused(**pages):
    net = Net(**dict(dict(points=POINT, wind=GOOD_WIND), **pages))
    got = fc(net)[0].look(43.0, -70.5, T, sea=False)
    return got["wind"]["by"], " | ".join(got["errors"])


r_old = refused(grid=grid_page(updateTime=iso(T - 25 * 3600)))
r_unit = refused(grid=grid_page(windSpeed=layer("wmoUnit:kn", (h1, "PT1H", 20))))
r_else = refused(points={"properties": {"forecastGridData": "https://elsewhere.example/grid"}}, grid=grid_page())
r_span = refused(grid=grid_page(windSpeed=layer("wmoUnit:km_h-1", (h1, "soon", 20))))
r_text = refused(grid="<html>busy</html>")
r_num = [refused(grid=grid_page(windSpeed=layer("wmoUnit:km_h-1", (h1, "PT1H", v)))) for v in (float("nan"), 1e6, -4, "9", True)]
r_past = refused(grid=grid_page(windSpeed=layer("wmoUnit:km_h-1", (h1 - 7200, "PT1H", 20))))
check("4. refused, with the global wind in its place and the reason in words: a grid issued over 24 h ago, an unknown "
      "unit, a page somewhere else, a span that cannot be read, an answer that is not JSON. A number that is no wind "
      "speed, and an hour no span holds, are no reading at all",
      lambda: [r[0] for r in (r_old, r_unit, r_else, r_span, r_text)] == ["gfs"] * 5
      and "over 24 h ago" in r_old[1] and "does not know: 'wmoUnit:kn'" in r_unit[1] and "somewhere else" in r_else[1]
      and "cannot be read" in r_span[1] and "not JSON" in r_text[1]
      and all(r == ("gfs", "") for r in r_num + [r_past]),
      lambda: json.dumps([r_old, r_unit, r_else, r_span, r_text, r_num, r_past])[:700])

# ── 5-7. THE GLOBAL MODELS ───────────────────────────────────────────────────────────────────
t0w = T - T % 10800
# u and v linear in place and time, so bilinear and linear blending must land on the plane itself
plane_u = lambda t, la, lo: 2.0 + 0.8 * (la - 36.0) - 1.2 * (lo - 309.5) + 3.0 * (t - t0w) / 10800
plane_v = lambda t, la, lo: -5.0 + 0.4 * (la - 36.0) + 0.6 * (lo - 309.5) - 1.0 * (t - t0w) / 10800
dirs = {36.0: 350.0, 36.5: 10.0}                          # a direction either side of north, blended to 0 and not to 180
n5 = Net(points=not_found, wind=erddap(lambda n, t, la, lo: (plane_u if n == "ugrd10m" else plane_v)(t, la, lo)),
         waves=erddap(lambda n, t, la, lo: {"Thgt": 2.0 + (t - h1) / 3600, "Tper": 8.0, "Tdir": dirs[la]}[n]))
g5 = fc(n5)[0].look(36.25, -50.3, T)                      # the square's middle, for the directions
g5["wind"] = fc(n5)[0].look(36.1, -50.3, T, sea=False)["wind"]
wu, wv = plane_u(T, 36.1, 309.7), plane_v(T, 36.1, 309.7)
check("5. off the Weather Service's grid (its 404) the global models answer: the wind between four points and two times "
      "3 h apart, FROM the direction it comes, with no gust; the waves between two hours, 350 and 10 degrees averaging "
      "to north; a 404 is an answer and not an error",
      lambda: near(g5["wind"]["speed_ms"], math.hypot(wu, wv), 1e-6)
      and near(g5["wind"]["dir_from_deg"], (math.degrees(math.atan2(wu, wv)) + 180) % 360, 1e-6)
      and g5["wind"]["gust_ms"] is None and g5["wind"]["by"] == "gfs" and near(g5["sea"]["hs_m"], 2.0 + (T - h1) / 3600, 1e-6)
      and g5["sea"]["tp_s"] == 8.0 and min(g5["sea"]["dir_from_deg"], 360 - g5["sea"]["dir_from_deg"]) < 1e-6
      and g5["sea"]["by"] == "ww3" and g5["errors"] == [] and sorted(n5.kinds()[:3]) == ["points", "waves", "wind"],
      lambda: "%s; want %.4f" % (g5, math.hypot(wu, wv)))

one_dry = [fc(Net(points=not_found, waves=erddap(lambda n, t, la, lo, k=k: None if (la, lo) == k else 3.0)))[0]
           .look(36.25, -50.3, T, wind=False) for k in ((36.0, 309.5), (36.0, 310.0), (36.5, 309.5), (36.5, 310.0))]
late = fc(Net(points=not_found, waves=erddap(lambda n, t, la, lo: None if t > h1 else 3.0)))[0].look(36.25, -50.3, T, wind=False)
check("6. a wave height wants all four points water, whichever one is land, and both hours: otherwise none, said by no "
      "error",
      lambda: all(g["sea"] is None and g["errors"] == [] for g in one_dry + [late]), lambda: str(one_dry[0]))

seen = []


def seam(n, t, la, lo):
    seen.append(lo)
    return {"Thgt": 1.0 if lo > 180 else 3.0, "Tper": 9.0, "Tdir": 270.0}[n]


n7 = Net(points=not_found, waves=erddap(seam))
g7 = fc(n7)[0].look(50.3, -0.2, T, wind=False)["sea"]
polar = fc(Net(points=not_found, waves=erddap(lambda *a: 1.0)))[0].look(77.4, -10.0, T, wind=False)
check("7. at Greenwich the square's sides lie at the grid's two ends, 359.5 and 0: two requests, blended by her place "
      "between them; and past the wave grid's northern edge nothing is asked",
      lambda: sorted(set(seen)) == [0.0, 359.5] and n7.kinds() == ["points", "waves", "waves"]
      and near(g7["hs_m"], 1.0 * 0.4 + 3.0 * 0.6, 1e-6) and polar["sea"] is None and polar["errors"] == [],
      lambda: "%s asked %s" % (g7, sorted(set(seen))))

# ── 8-9. SAID, NEVER RAISED; AND NOT ASKED TWICE ─────────────────────────────────────────────
try:
    dead = fc(Net())[0].look(43.0, -70.5, T)
except Exception as e:                                    # what check 8 says it never does
    dead = {"wind": None, "sea": None, "errors": ["RAISED %s" % e]}
junk = fc(Net(points=POINT, grid={"properties": 5}, wind={"table": {}}, waves=[1]))[0].look(43.0, -70.5, T)
none = Net()
fc(none)[0].look(43.0, -70.5, T, wind=False, sea=False)
wave_only = Net(points=POINT, grid=grid_page(**wave0), waves=erddap(lambda n, t, la, lo: 3.0))
g8 = fc(wave_only)[0].look(43.0, -70.5, T, wind=False)
check("8. with nothing reachable, or with pages that are not what they should be, look() answers none and says which "
      "source and why; only what is wanted is asked for",
      lambda: dead["wind"] is None and dead["sea"] is None and len(dead["errors"]) == 3
      and all("no route to host" in e for e in dead["errors"]) and junk["wind"] is None and junk["sea"] is None
      and len(junk["errors"]) == 3 and any(e.startswith(F.LABELS["ww3"]) for e in junk["errors"]) and none.asked == []
      and g8["wind"] is None and g8["sea"]["by"] == "ww3" and "wind" not in wave_only.kinds(),
      lambda: "%s | %s | %s" % (dead["errors"], junk["errors"], wave_only.kinds()))

n9 = Net(points=POINT, grid=grid_page())
f9, c9 = fc(n9)
f9.look(43.0, -70.5, T)
c9["t"] = T + F.GRID_TTL_S - 1
f9.look(43.0, -70.5, T)
k_held = n9.kinds()
c9["t"] = T + F.GRID_TTL_S
f9.look(43.0, -70.5, T)
k_again = n9.kinds()
c9["t"] = T + F.POINT_TTL_S
f9.look(43.0, -70.5, T)
off = Net(points=not_found, wind=GOOD_WIND)
fo, _ = fc(off)
fo.look(36.25, -50.3, T, sea=False)
fo.look(36.25, -50.3, T, sea=False)
flaky = Net(points=not_found)
ff, _ = fc(flaky)
ff.look(36.25, -50.3, T, sea=False)
flaky.pages["wind"] = GOOD_WIND
back = ff.look(36.25, -50.3, T, sea=False)
for k in range(F.KEEP + 9):
    fo.look(10.0 + k, -50.3, T, sea=False)
check("9. a grid read is kept half an hour and which cell a place lies in a day, a 404 too; a failure is not kept, so the "
      "next look asks again; and what is kept is bounded",
      lambda: k_held == ["points", "grid"] and k_again == ["points", "grid", "grid"]
      and n9.kinds()[3:5] == ["points", "grid"] and off.kinds()[:3] == ["points", "wind", "points"]
      and back["wind"] is not None and all(len(v) <= F.KEEP for v in fo._kept.values()),
      lambda: "%s; %s; %s" % (n9.kinds(), off.kinds()[:4], {k: len(v) for k, v in fo._kept.items()}))

# ── 10-13. THE CONSOLE: THE BUOYS FIRST ──────────────────────────────────────────────────────
AT = (43.0, -70.5)
STNS = [{"id": "B1", "lat": 43.02, "lon": -70.52}]
A._load_ndbc_stations = lambda timeout=30.0: list(STNS)


def console(row=None, age_min=20, stations=STNS, **pages):
    """fetch_environment with one buoy's row (WDIR WSPD GST WVHT DPD MWD, None = MM), reported age_min ago."""
    now = time.time()
    if pages.get("grid") is True:
        pages["grid"] = grid_page(now)
    stamp = time.strftime("%Y %m %d %H %M", time.gmtime(now - age_min * 60))
    if row:
        pages["ndbc"] = ("#YY MM DD hh mm WDIR WSPD GST WVHT DPD MWD\n#yr mo dy hr mn degT m/s m/s m sec degT\n%s %s\n"
                         % (stamp, " ".join("MM" if v is None else str(v) for v in row)))
    net = Net(**pages)
    A._env_http_get = net
    A._load_ndbc_stations = lambda timeout=30.0: list(stations)
    A.WX_FORECAST = F.Forecast(lambda url, timeout: A._env_http_get(url, timeout))
    return A.fetch_environment(*AT), [k for k in net.kinds() if k != "ndbc"]


NWS = {"points": POINT, "grid": True}
full, full_asked = console((240, 6.0, 8.0, 0.8, 6.0, 230), **NWS)
no_wave, nw_asked = console((240, 6.0, 8.0, None, None, None), **NWS)
no_wind, _ = console((None, None, None, 0.8, 6.0, None), **NWS)
check("10. a buoy that reports wind and waves is all that is read: no forecast is asked for. One that reports only the wind "
      "keeps it and takes the forecast's sea in place of the estimate from the wind; one that reports only waves keeps "
      "them, their direction the forecast wind's where it gives none, and takes the forecast's wind",
      lambda: full_asked == [] and full["source"] == "buoy" and full["note"] == "NDBC buoys" and "src" not in full["wind"]
      and nw_asked == ["points", "grid"] and no_wave["source"] == "buoy" and no_wave["wind"]["speed_ms"] == 6.0
      and "src" not in no_wave["wind"] and no_wave["sea"]["src"] == "forecast" and no_wave["sea"]["hs_m"] == 1.5
      and no_wave["sea"]["derived"] is False and no_wave["sea"]["dir_from_deg"] == 240.0
      and no_wave["station"] == "B1" and no_wave["note"] == "NDBC buoys; sea from the National Weather Service's forecast"
      and no_wind["source"] == "forecast" and no_wind["wind"]["speed_ms"] == 10.0 and no_wind["sea"]["hs_m"] == 0.8
      and no_wind["sea"]["dir_from_deg"] == 200.0 and "src" not in no_wind["sea"] and no_wind["station"] == "B1",
      lambda: json.dumps([full_asked, no_wave, no_wind])[:900])

alone, _ = console(stations=[], **NWS)
far, _ = console(stations=[{"id": "FAR", "lat": 10.0, "lon": -70.0}], **NWS)
check("11. with no buoy in reach the forecast is the weather, said in `source`, in each half with who and when, and in the "
      "note; no station and no observation time are claimed; the gust is the forecast's own",
      lambda: alone["ok"] and alone["source"] == "forecast" and alone["obs_t"] is None and alone["station"] is None
      and alone["stations"] == [] and alone["buoys"] == []
      and alone["wind"]["by"] == alone["sea"]["by"] == "the National Weather Service's forecast"
      and alone["wind"]["gust_factor"] == 1.5 and alone["wind"]["gust_src"] == "forecast" and alone["wind"]["speed_kn"] == 19.4
      and abs(alone["wind"]["valid_t"] - time.time()) < 60 and alone["wind"]["issued_t"] is not None
      and far["note"] == "no NDBC buoy within 120 km; wind from the National Weather Service's forecast; "
                         "sea from the National Weather Service's forecast",
      lambda: json.dumps([alone, far["note"]])[:900])

old, _ = console((240, 6.0, 8.0, 0.8, 6.0, 230), age_min=121, **NWS)
hour, hour_asked = console((240, 6.0, 8.0, 0.8, 6.0, 230), age_min=119, **NWS)
old_dead, _ = console((240, 6.0, 8.0, 0.8, 6.0, 230), age_min=121)
old_half, _ = console((240, 6.0, 8.0, 0.8, 6.0, 230), age_min=121, points=POINT, wind=GOOD_WIND,
                      grid=grid_page(time.time(), **wave0))
check("12. a report over two hours old gives way to the forecast, one just under does not; where no forecast can be read "
      "the old report stands as it always did, its own time and the note saying so - for each half on its own",
      lambda: old["source"] == "forecast" and old["obs_t"] is None and old["sea"]["src"] == "forecast"
      and old["note"] == "every buoy report in reach is older than 2 h; wind from the National Weather Service's "
                         "forecast; sea from the National Weather Service's forecast"
      and hour["source"] == "buoy" and hour_asked == []
      and old_dead["source"] == "buoy" and old_dead["wind"]["speed_ms"] == 6.0 and old_dead["obs_t"] is not None
      and old_dead["note"] == "NDBC buoys - every report in reach is older than 2 h"
      and old_half["wind"]["src"] == "forecast" and old_half["sea"]["hs_m"] == 0.8 and old_half["obs_t"] is not None
      and old_half["note"].endswith("every report in reach is older than 2 h"),
      lambda: json.dumps([old["note"], hour["source"], old_dead["note"], old_half["note"]]))

harbor, _ = console(stations=[], points=POINT, grid=grid_page(time.time(), **wave0))
offline, _ = console(stations=[])
gusty = [console(stations=[], points=POINT, grid=grid_page(time.time(), windSpeed=layer("wmoUnit:km_h-1", (time.time() - 60, "PT1H", s)),
                                                           windGust=layer("wmoUnit:km_h-1", (time.time() - 60, "PT1H", g))))[0]["wind"]
         for s, g in ((3.0, 8.0), (36.0, 30.0), (36.0, 120.0))]
check("13. a harbor with a wind forecast and no wave one has its sea estimated from that wind, as before; with nothing "
      "reachable there is no weather, and the note says what failed; a gust near calm, under the mean, or over three "
      "times it, is no gust, by the buoys' own rule",
      lambda: harbor["sea"]["derived"] is True and harbor["sea"]["hs_m"] == A._sea_from_wind(10.0)[0]
      and "(sea state estimated from wind)" in harbor["note"] and offline["ok"] is False and offline["source"] == "none"
      and offline["note"].startswith("no NDBC station list (offline?); the National Weather Service's forecast: ")
      and "no route to host" in offline["note"] and all("gust_kn" not in w for w in gusty),
      lambda: json.dumps([harbor["note"], offline["note"][:160], gusty])[:700])

# ── 14-15. THE MONITOR, THE SIMULATOR AND THE RECORD ─────────────────────────────────────────
M = A.EnvMonitor.__new__(A.EnvMonitor)                # no thread, no network
M._lock, M._manual, M._enabled = threading.Lock(), {}, True
M._fetched_at, M._error = time.time(), None
M._last = json.loads(json.dumps(alone))
M._last["wind"]["valid_t"] -= 1500
snap, push = M.snapshot(), M.field()
M.set_manual({"wind_kn": 12.0})
hand = M.snapshot()
M.set_manual({"clear": True})
M.set_manual({"hs_m": 2.0})
hand_sea = M.snapshot()
M.set_manual({"clear": True})
M._last = json.loads(json.dumps(full))
plain = M.snapshot()
check("14. the monitor ages a forecast from the hour it is for and pushes the simulator with it; a wind set by hand is no "
      "longer called a forecast while the sea still is, and the reverse; a buoys' reading has no forecast age",
      lambda: 1498 <= snap["forecast_age_s"] <= 1520 and snap["wind"]["src"] == "forecast" and snap["page"] is None
      and push["wind_speed_ms"] == 10.0 and push["hs_m"] == 1.5 and push["gust_factor"] == 1.5
      and not {"src", "by", "issued_t", "valid_t"} & set(hand["wind"]) and hand["wind"]["speed_kn"] == 12.0
      and hand["sea"]["src"] == "forecast" and hand["forecast_age_s"] < 60 and hand["source"] == "manual"
      and "src" not in hand_sea["sea"] and "tp_est" not in hand_sea["sea"] and hand_sea["wind"]["src"] == "forecast"
      and plain["forecast_age_s"] is None,
      lambda: json.dumps([snap.get("forecast_age_s"), push, hand["wind"], hand_sea["sea"], plain["forecast_age_s"]])[:700])

key = A.SessionLogger._env_key_of
later = dict(snap, forecast_age_s=snap["forecast_age_s"] + 60, age_s=99)
check("15. in the session record an age that only ticks is not a change of weather, a new wind is; and the module is among "
      "the files a copied console carries (BUILD_PY)",
      lambda: key(later) == key(snap) and key(dict(snap, wind=dict(snap["wind"], speed_kn=1.0))) != key(snap)
      and "wx_forecast.py" in A.BUILD_PY)

# ── 16-17. A TIME NO MODEL REACHES YET, AND HOW MUCH A READER KEEPS ──────────────────────────
def http(code, body):
    """A global model's refusal: the status, and the page it sends with it (None: none at all)."""
    return lambda url: urllib.error.HTTPError(url, code, "refused", {}, None if body is None else io.BytesIO(body.encode("utf-8")))


MSG_PAST = ("Not Found: Your query produced no matching results. Query error: For variable=ugrd10m axis#0=time "
            "Constraint=[(2027-01-09T18:00:00Z):1:(2027-01-09T21:00:00Z)]: Stop=2027-01-09T21:00:00Z is greater than the "
            "axis maximum=2027-01-06T00:00:00Z.")
PAST_END = 'Error {\n    code=404;\n    message="' + MSG_PAST + '";\n}\n'
EMPTY = 'Error {\n    code=404;\n    message="Not Found: Your query produced no matching results. (nothing in that range)";\n}\n'
LONG = 'Error {\n    code=500;\n    message="' + "x" * 260 + '";\n}\n'
GOOD_SEA = erddap(lambda n, t, la, lo: {"Thgt": 2.0, "Tper": 8.0, "Tdir": 200.0}[n])
far = fc(Net(points=not_found, wind=http(404, PAST_END), waves=GOOD_SEA))[0].look(36.25, -50.3, T)
far2 = fc(Net(points=not_found, wind=http(404, PAST_END), waves=http(404, PAST_END)))[0].look(36.25, -50.3, T)
said16 = [fc(Net(points=not_found, wind=http(code, body)))[0].look(36.25, -50.3, T, sea=False)
          for code, body in ((404, EMPTY), (500, PAST_END), (500, LONG), (503, None), (502, "<html>Bad Gateway</html>"))]
kinds16 = [type(F.erddap_refusal(urllib.error.HTTPError("u", code, "x", {}, io.BytesIO(body.encode()))))
           for code, body in ((404, PAST_END), (404, EMPTY), (500, PAST_END))]
check("16. a time past a global model's last hour (its 404: 'greater than the axis maximum') is an answer, not a fault: "
      "nothing in `errors`, the model named in `beyond`, and the other half still read. Any other refusal is an error in "
      "the server's own words, cut at 200 characters, or its status alone where it sends none",
      lambda: far["wind"] is None and far["errors"] == [] and far["beyond"] == ["gfs"] and near(far["sea"]["hs_m"], 2.0)
      and far2["wind"] is None and far2["sea"] is None and far2["errors"] == [] and sorted(far2["beyond"]) == ["gfs", "ww3"]
      and [g["beyond"] for g in said16] == [[]] * 5 and [g["wind"] for g in said16] == [None] * 5
      and [g["errors"] for g in said16] == [
          [F.LABELS["gfs"] + ": HTTP 404: Not Found: Your query produced no matching results. (nothing in that range)"],
          [F.LABELS["gfs"] + ": HTTP 500: " + MSG_PAST[:200]],
          [F.LABELS["gfs"] + ": HTTP 500: " + "x" * 200], [F.LABELS["gfs"] + ": HTTP 503"], [F.LABELS["gfs"] + ": HTTP 502"]]
      and len(MSG_PAST) > 200
      and kinds16 == [F.BeyondReach, F.ForecastError, F.ForecastError] and issubclass(F.BeyondReach, F.ForecastError),
      lambda: json.dumps([far["beyond"], far2["beyond"], [g["errors"] for g in said16]])[:900])

clock17 = {"t": T}
f17 = F.Forecast(Net(points=not_found, wind=GOOD_WIND), clock=lambda: clock17["t"], keep=3)
for k in range(9):
    clock17["t"] = T + k
    f17.look(10.0 + k, -50.3, T, sea=False)
check("17. a reader keeps as many entries in each cache as it was built to and lets the oldest go: one built to keep 3 "
      "holds the last 3 of 9 places; the console's reader for now keeps KEEP, and its reader for a passage four asks' "
      "places",
      lambda: {k: len(v) for k, v in f17._kept.items()} == {"point": 3, "grid": 0, "global": 3}
      and sorted(key[1] for key in f17._kept["global"]) == [16.0, 17.0, 18.0]
      and A.WX_FORECAST._max == F.KEEP == 32 and A.WX_ALONG._max == 4 * A.WX_ALONG_MAX_PTS == 192,
      lambda: "%s; %s" % ({k: len(v) for k, v in f17._kept.items()}, sorted(f17._kept["global"])[:3]))

print("\n%s (%d ran)" % ("%d CHECK(S) FAILED" % fails if fails else "all checks passed", ran))
sys.stdout.flush()
os._exit(1 if fails else 0)
