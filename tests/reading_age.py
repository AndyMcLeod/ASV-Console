"""tests/reading_age.py - water, weather and current readings do not freeze, and say how old they are
(review #13, 2026-09-14).

THE DEFECT. The water level, the weather (NDBC buoys) and the surface current are each kept by a
background monitor whose loop had no handler: one exception in a pass ended its thread, and the
reading froze at whatever it last held - still marked ok, with nothing on it to say when it was
taken. The water level is the one that matters: the page adds it to every charted depth, so a
frozen high-water level went on crediting the boat with water the tide had taken away. It is not
hypothetical - `_coops_get` catches OSError and ValueError, and an `http.client.IncompleteRead`
(a connection cut mid-body, ordinary on a satellite link) is neither: it came up through
fetch_water_level and ended the thread (reproduced with the old loop before the fix).

THE CONTRACTS, in-process, with each monitor's fetch stubbed and its poll shortened:
  * a pass that raises does not end the monitor: the failure rides the snapshot as
    `monitor_error`, the last good reading is KEPT (and ages), and the next pass that completes
    takes the new reading and clears the error; the failure is printed once, not every pass;
  * the water level's `age_s` is measured from the reading's OWN time (CO-OPS' GMT `t`), not
    from when the console fetched it; a manual override and a failed reading have none;
  * the weather's `age_s` is its OLDEST contributing buoy observation, read off the NDBC row;
  * the current is a forecast for NOW, so it is recomputed from the cached cycle every
    SAMPLE_S, while the cycle itself is looked for every POLL_S (or at once when forced) - and
    when no cycle can be had, the reading says WHY rather than "no cycle cached yet";
  * (13-13g, 2026-12-06) the weather and the water density are the SIMULATOR'S: on a real link each reads nothing
    and holds neither a reading nor a buoy row for the recording, and the next simulator link's first fix starts it
    afresh - where a console moved from the simulator onto a real link used to go on reading at the simulator's
    last position every ten minutes (Andy, asked 2026-12-05: "Stop it on a real link"). Engine.connect() tells them
    which link is up: that wiring is tests/run_link_control.py 17i2.
The page half - a stale water level is not applied to charted depths, and every row says its
age - is tests/water_trust.js 16-21 and tests/reading_age.js.

    python tests/reading_age.py     # exit 0 = pass, 1 = fail   (stdlib only)

PROVEN BY MUTATION - 20 mutations RUN in a scratch clone on the final code, 20/20 caught, none by a crash (recorded results):
  * a raising pass ends the monitor again (no handler)    -> caught by 2, 3, 4, 5, 7, 11
  * the monitor's error never cleared                     -> caught by 3, 7, 11
  * the failure printed on every failing pass             -> caught by 3
  * the water level aged from its fetch, not its own time -> caught by 1, 3
  * a manual override given an age                        -> caught by 4
  * a failed reading given an age                         -> caught by 5
  * a cut connection raises out of _coops_get again       -> caught by 3b
  * a damaged station cache raises again                  -> caught by 3c
  * the weather aged from its NEWEST buoy                 -> caught by 6, 7
  * a manual weather override given an age                -> caught by 8
  * the current sampled only every POLL_S again           -> caught by 9, 12
  * a forced refresh waits for the next POLL_S            -> caught by 10, 10b
  * the cycle looked for on every sample                  -> caught by 9
  * the no-cycle reason overwritten again                 -> caught by 12
  * the reason kept only on the pass that looked          -> caught by 12 (the first version of the fix; seen live)
  * the current's sample time never set                   -> caught by 9, 12
  * the water loop bypasses _monitor_pass                 -> caught by 2, 3, 4, 5
  * the water loop clears its wake-up after ANY wait again  -> caught by 10b (water)
  * the weather loop clears it after any wait again        -> caught by 10b (weather)
  * the current's loop clears it after any wait again      -> caught by 10b (current) - the race that failed a
    commit under load on 2026-09-15; check 10 then waited 0.3 s for a look the loop had wiped

13-13g PROVEN BY MUTATION, 2026-12-06 - 17 mutations RUN on a sidecar copy of the console (ASV_APP), 17 caught, none
by a crash:
  * weather: the fix kept on a real link (it goes on reading)   -> caught by 13, 13b, 13c, 13d
  * weather: the reading kept (the simulator's wind, its rows)  -> caught by 13, 13b, 13c, 13d
  * weather: a fix taken on a real link                         -> caught by 13b, 13c
  * weather: a read in flight stored when it lands              -> caught by 13d
  * weather: the change of link not counted                     -> caught by 13d
  * weather: a simulator link after a simulator link drops the reading (a Reset) -> caught by 13e
  * weather: the operator's manual wind dropped with the link   -> caught by 13e
  * weather: the Environment switch turned back on with it      -> caught by 13e
  * weather: still "off" on the next simulator link             -> caught by 13c
  * weather: "waiting for a GPS fix" said on a real link        -> caught by 13, 13b, 13d
  * density: the fix kept on a real link                        -> caught by 13f, 13g
  * density: the reading kept                                   -> caught by 13f, 13g
  * density: a fix taken on a real link                         -> caught by 13f, 13g
  * density: a read in flight stored when it lands              -> caught by 13g
  * density: the change of link not counted                     -> caught by 13g
  * density: still "off" on the next simulator link             -> caught by 13g
  * density: "waiting for a GPS fix" said on a real link        -> caught by 13f, 13g

PROVEN BY MUTATION, 2026-12-06 (the fixes of the b664da5 review's findings A-M, and of their own review; Andy,
2026-12-06: "Yes, fix them") - 26 mutations RUN against this suite, each one change in a scratch clone of the tree with
this suite run there as the hook runs it; 26 caught here, none by a throw alone:
  * switched on, no weather read                      -> 13h
  * switched on, no density read                      -> 13h
  * the reads woken on the wrong edge                 -> 13h
  * the weather's note: the fix test inverted         -> 13c, 13i, 13k
  * the weather's note: on and off swapped            -> 13i, 13k
  * the weather's note never reworded                 -> 13i, 13k
  * any unread answer's own note reworded             -> 13j
  * the density's note blind to the switch            -> 13i
  * the density's note never reworded                 -> 13i, 13k
  * the density's note: the fix test inverted         -> 13i, 13k
  * forget bumps no generation                        -> 13l, 13l2
  * forget keeps the position                         -> 13l
  * forget keeps the reading                          -> 13l, 13l2
  * forget keeps the fetch time                       -> 13l, 13l2
  * forget keeps the failure                          -> 13l2
  * forget keeps the tide chart                       -> 13l
  * forget keeps the surge                            -> 13l, 13l2
  * a read of a place forgotten kept                  -> 13l
  * a surge of a place forgotten kept                 -> 13l, 13l2
  * a failure at a place forgotten said               -> 13l2
  * the loop hands no generation                      -> 13l, 13l2
  * the staleness test inverted                       -> 2, 3, 13l2
  * the weather's failed read said as 'reading'       -> 13k
  * the density's failed read said as 'reading'       -> 13k
  * the failed-read note's words changed              -> 13k
  * a tide chart read for a place forgotten is cached -> 13l3

PROVEN BY MUTATION, 2026-12-06 (the follow-ups the A-M fixes left; Andy, 2026-12-06: "Fix the follow-ups") - 16
mutations RUN against this suite, each one change in a scratch clone of the tree with this suite run there as the hook
runs it; 16 caught here, none by a throw alone:
  * the engine never says a fix is a real boat's                    -> 13o
  * every fix is a real boat's, a simulator's too                   -> 13o
  * update_position keeps no flag                                   -> 13m, 13n, 13o
  * keep_real ignored: a real boat's position forgotten too         -> 13m, 13n
  * the default keeps a real boat's position                        -> 13m
  * the route forgets a real boat's position                        -> 13n
  * the route forgets nothing before the restart                    -> 13n
  * no second forget once the old simulator has stopped             -> 13n
  * the second forget made on every switch (the base unchanged too) -> 13n
  * the snapshot names no tab                                       -> 13m, 13n
  * set_manual names no tab                                         -> 13m, 13n
  * clear_manual names its tab with nothing to clear                -> 13m
  * clear_manual names no tab                                       -> 13m, 13n
  * the tab not cut to 8 characters                                 -> 13n
  * the port route names no tab                                     -> 13n
  * the Water m route names no tab                                  -> 13n

PROVEN BY MUTATION, 2026-12-14 (every live reading starts over where she is put down; the operator: "On all mission
area moves and mission resets can the realtime data be reset and timers restarted") - 34 mutations RUN against this
suite, each one change in a sidecar copy of the app (ASV_APP), 34 caught:
  * the weather not read again at once                         -> 13q, 13s
  * another water's weather kept                               -> 13r, 13s, 13t
  * the same water's weather dropped                           -> 13q
  * a weather read in flight kept when it lands                -> 13r, 13s
  * the old weather reading left standing                      -> 13r, 13s, 13t
  * the old place's weather failure left standing              -> 13r
  * the weather told on a real link                            -> 13u2
  * the weather's place not taken                              -> 13q, 13s, 13t
  * the weather's fetch time kept (the density then not woken) -> 13s
  * the density not woken by the weather's first reading       -> 13p, 13q, 13s
  * the density woken by every weather reading                 -> 13q
  * the density woken with no water temperature to give it     -> 13t
  * the density not read again at once                         -> 13q, 13s, 13t, 13u
  * another water's density kept                               -> 13u
  * the same water's density dropped                           -> 13q
  * a density read in flight kept when it lands                -> 13u
  * the old density reading left standing                      -> 13u
  * the old place's density failure left standing              -> 13u
  * the density told on a real link                            -> 13u2
  * the density's place not taken                              -> 13q, 13s, 13u
  * the water level not read again at once                     -> 13v, 13v2
  * another water's level kept                                 -> 13v2
  * the same water's level dropped                             -> 13v
  * the place still said to be a real boat's                   -> 13v3
  * the tide chart kept                                        -> 13v
  * the station predictions not told where she is              -> 13w
  * the station predictions not asked for again                -> 13w
  * a current worked out for the old place kept when it lands  -> 13w
  * the old current reading left standing                      -> 13w
  * the same water's current dropped                           -> 13w
  * another water's current kept                               -> 13w
  * the old current's sample time kept                         -> 13w
  * the old place's current failure left standing              -> 13w
  * the loop hands the pass no count                           -> 13w
Three of them passed the first run (the same water's density dropped, the density woken with no temperature, the place
still a real boat's): 13q holds the density's read as well now, 13t lands the weather after it, and 13v3 puts her down
near by too. The weather's, the density's and the level's were all run again on the suite as it stands.
"""

import calendar
import http.client
import io
import os
import sys
import time

# --- crash guard: a throw outside a check() must still REPORT ---------------------------
def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

# (ASV_APP: a sidecar copy of the app, for a console mutation run - 2026-12-06, as tests/run_link_control.py takes
#  one; without it, this tree)
APP = os.environ.get("ASV_APP") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))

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


def until(pred, limit=5.0):
    t0 = time.time()
    while time.time() - t0 < limit:
        if pred():
            return True
        time.sleep(0.01)
    return False


print("Water, weather and current readings do not freeze, and say how old they are:")

# The console module, pointed at a temp state folder before anything reads one (review #16).
from console_state import ConsoleState  # noqa: E402
STATE = ConsoleState()
import asv_console as A  # noqa: E402
A.use_state_dir(STATE.dir)

err = io.StringIO()
real_err = sys.stderr
sys.stderr = err                    # what the monitors print about their failures


def gmt(offset_s):
    return time.strftime("%Y-%m-%d %H:%M", time.gmtime(time.time() + offset_s))


try:
    # ── 1-5. THE WATER LEVEL ────────────────────────────────────────────────────────────
    feed = {"mode": "good", "offset": 1.0, "t": gmt(-11 * 60)}

    def fake_water(lat, lon, timeout=15.0):
        if feed["mode"] == "raise":
            raise KeyError("lng")          # a station entry with no longitude, as a damaged list would give
        return {"ok": True, "offset_m": feed["offset"], "t": feed["t"], "station": "8410140",
                "name": "Eastport", "dist_km": 1.2, "stations": [{"id": "8410140", "dist_km": 1.2}]}

    A.fetch_water_level = fake_water

    class FastWater(A.WaterLevel):
        POLL_S = 0.05

    W = FastWater()
    W.update_position(44.9, -66.98)
    got = until(lambda: W.snapshot().get("offset_m") == 1.0)
    s = W.snapshot()
    check("1. a water reading is aged from its OWN time - CO-OPS' t, 11 minutes back - not from when it was fetched",
          lambda: got and s.get("age_s") is not None and 660 <= s["age_s"] < 720 and s.get("monitor_error") is None,
          "age_s=%s (t %s); monitor_error=%s" % (s.get("age_s"), feed["t"], s.get("monitor_error")))

    fetched0 = W.snapshot().get("fetched_at")
    feed["mode"] = "raise"
    failing = until(lambda: W.snapshot().get("monitor_error"))
    time.sleep(0.3)
    s = W.snapshot()
    check("2. a pass that raises does not end the monitor: the error rides the snapshot and the last good reading is "
          "KEPT, not refreshed - its age is what goes on growing",
          lambda: failing and "KeyError" in (s.get("monitor_error") or "") and s.get("offset_m") == 1.0
          and s.get("fetched_at") == fetched0,
          "monitor_error=%s; offset %s; fetched_at unchanged=%s" % (s.get("monitor_error"), s.get("offset_m"),
                                                                    s.get("fetched_at") == fetched0))
    printed = err.getvalue().count("[water] an update failed")
    feed.update(mode="good", offset=2.0, t=gmt(-5 * 60))
    back = until(lambda: W.snapshot().get("offset_m") == 2.0)
    s = W.snapshot()
    check("3. ... and the next pass that completes takes the new reading and clears the error - printed once, not "
          "once a pass",
          lambda: back and s.get("monitor_error") is None and printed == 1 and 300 <= s.get("age_s", -1) < 360,
          "new offset taken=%s; monitor_error=%s; failure printed %d time(s) over %s passes; age_s=%s"
          % (back, s.get("monitor_error"), printed, "many", s.get("age_s")))

    class _CutBody:
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def read(self, *a):
            raise http.client.IncompleteRead(b"partial")

    real_urlopen = A.urllib.request.urlopen
    A.urllib.request.urlopen = lambda *a, **k: _CutBody()
    try:
        try:
            cut = A._coops_get("8410140", "MLLW", "water_level")
        except Exception as e:             # the defect itself: reported as a failed check, not a crash
            cut = {"raised": "%s: %s" % (type(e).__name__, e)}
    finally:
        A.urllib.request.urlopen = real_urlopen
    check("3b. a connection cut mid-body - the case that used to end the thread - is a failed fetch said in words, "
          "through the real CO-OPS read, not an exception",
          lambda: cut.get("ok") is False and "IncompleteRead" in (cut.get("note") or ""), "%s" % cut)

    # 3c. A station cache that cannot be read as JSON is fetched again. Only OSError was caught on that read,
    # so a damaged file raised straight up through fetch_water_level. Pointed at a TEMP cache path: the real
    # one lives in the operator's charts/ folder, which no test may write.
    class _Stations:
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def read(self, *a):
            return b'{"stations": [{"id": "8410140", "name": "Eastport", "lat": "44.9", "lng": "-66.98"}]}'

    real_cache, real_list = A.WATER_STATIONS_CACHE, A._water_stations
    A.WATER_STATIONS_CACHE = STATE.path("coops_stations_damaged.json")
    with open(A.WATER_STATIONS_CACHE, "w", encoding="utf-8") as f:
        f.write('[{"id": "8410140", "name": "Eastp')
    A._water_stations = None
    A.urllib.request.urlopen = lambda *a, **k: _Stations()
    try:
        try:
            stations = A._load_water_stations()
            raised = None
        except Exception as e:
            stations, raised = None, "%s: %s" % (type(e).__name__, e)
    finally:
        A.urllib.request.urlopen = real_urlopen
        A.WATER_STATIONS_CACHE, A._water_stations = real_cache, real_list
    check("3c. a station cache that cannot be read as JSON is fetched again rather than raised",
          lambda: raised is None and bool(stations) and stations[0]["id"] == "8410140",
          "raised: %s; stations: %s" % (raised, stations))

    W.set_manual(0.4)
    manual = W.snapshot()
    W.set_manual(None)
    feed.update(t="not a time")
    until(lambda: W.snapshot().get("t") == "not a time")
    bad_t = W.snapshot()
    check("4. a manual override has no age - it is the operator's number - and a reading whose time cannot be read is "
          "aged from when it was fetched",
          lambda: manual.get("source") == "manual" and manual.get("age_s") is None
          and bad_t.get("age_s") is not None and bad_t["age_s"] <= 2,
          "manual age_s=%s; unreadable t -> age_s=%s" % (manual.get("age_s"), bad_t.get("age_s")))

    A.fetch_water_level = lambda lat, lon, timeout=15.0: {"ok": False, "note": "CO-OPS station list unavailable"}
    until(lambda: W.snapshot().get("ok") is False)
    nd = W.snapshot()
    check("5. a failed reading has no age to give",
          lambda: nd.get("ok") is False and nd.get("age_s") is None, "ok=%s age_s=%s" % (nd.get("ok"), nd.get("age_s")))
    W._stop.set()
    W._force.set()

    # ── 6-8. THE WEATHER ────────────────────────────────────────────────────────────────
    now = time.time()
    row = lambda age_min: time.strftime("%Y %m %d %H %M", time.gmtime(now - age_min * 60))
    obs_rows = {"44027": row(20), "PSBM1": row(50), "ATGM1": row(35)}
    A._load_ndbc_stations = lambda timeout=30.0: [
        {"id": "44027", "lat": 44.28, "lon": -67.31}, {"id": "PSBM1", "lat": 44.90, "lon": -66.98},
        {"id": "ATGM1", "lat": 45.17, "lon": -67.32}]

    def fake_http(url, timeout=15.0):
        sid = url.rsplit("/", 1)[-1].split(".")[0]
        return ("#YY  MM DD hh mm WDIR WSPD GST  WVHT   DPD   APD MWD   PRES\n"
                "#yr  mo dy hr mn degT m/s  m/s     m   sec   sec degT   hPa\n"
                "%s 240  6.0  8.0   0.8   6.0   4.5 230 1012.0\n" % obs_rows[sid])

    A._env_http_get = fake_http
    env = A.fetch_environment(44.9, -66.98)
    oldest = calendar.timegm(time.strptime(obs_rows["PSBM1"], "%Y %m %d %H %M"))
    check("6. the weather reading carries the time of its OLDEST contributing buoy observation, read off the NDBC row",
          lambda: env.get("ok") and env.get("obs_t") == oldest,
          "obs_t=%s, oldest row %s; stations %s" % (env.get("obs_t"), oldest, [x["id"] for x in env.get("stations", [])]))

    # 6b. A LAGGING BUOY IS LEFT OUT while fresher ones are in reach (2026-09-24, Andy's "7 h 23 min" wind): the
    # nearest station's last row is seven hours old, the two beside it reported within the hour.
    obs_rows["PSBM1"] = row(7 * 60 + 23)
    env_b = A.fetch_environment(44.9, -66.98)
    oldest_fresh = calendar.timegm(time.strptime(obs_rows["ATGM1"], "%Y %m %d %H %M"))
    check("6b. a buoy whose last report is 7 h old is left out of the blend while two fresher ones are in reach - the "
          "reading is dated by the fresher pair and names only them",
          lambda: env_b.get("ok") and env_b.get("obs_t") == oldest_fresh
          and sorted(x["id"] for x in env_b.get("stations", [])) == ["44027", "ATGM1"]
          and "older than" not in (env_b.get("note") or ""),
          "obs_t=%s (fresh oldest %s); stations %s; note %r" % (env_b.get("obs_t"), oldest_fresh,
                                                              [x["id"] for x in env_b.get("stations", [])], env_b.get("note")))
    # 6c. When EVERY report in reach is that old they are still used - a six-hour wind beats none - dated by the
    # oldest, and the note says so.
    obs_rows.update({"44027": row(5 * 60), "ATGM1": row(6 * 60)})
    env_c = A.fetch_environment(44.9, -66.98)
    oldest_all = calendar.timegm(time.strptime(obs_rows["PSBM1"], "%Y %m %d %H %M"))
    check("6c. ... and when every report in reach is that old they are all used, dated by the oldest, and the note "
          "says so",
          lambda: env_c.get("ok") and env_c.get("obs_t") == oldest_all and len(env_c.get("stations", [])) == 3
          and "older than 2 h" in (env_c.get("note") or ""),
          "obs_t=%s (oldest %s); %d stations; note %r" % (env_c.get("obs_t"), oldest_all,
                                                      len(env_c.get("stations", [])), env_c.get("note")))
    obs_rows.update({"44027": row(20), "PSBM1": row(50), "ATGM1": row(35)})   # back to 6's rows for what follows

    wfeed = {"mode": "good"}

    def fake_env(lat, lon):
        if wfeed["mode"] == "raise":
            raise KeyError("WSPD")
        return env

    A.fetch_environment = fake_env

    class FastEnv(A.EnvMonitor):
        POLL_S = 0.05

    E = FastEnv()
    E.update_position(44.9, -66.98)
    until(lambda: E.snapshot().get("ok"))
    es = E.snapshot()
    wfeed["mode"] = "raise"
    efail = until(lambda: E.snapshot().get("monitor_error"))
    es_fail = E.snapshot()
    wfeed["mode"] = "good"
    eback = until(lambda: E.snapshot().get("monitor_error") is None)
    check("7. the weather is aged from that observation (50 min), and a pass that raises does not end its monitor "
          "either: the error is carried, the reading kept, and it clears on the next good pass",
          lambda: es.get("age_s") is not None and 3000 <= es["age_s"] < 3060 and efail
          and "KeyError" in (es_fail.get("monitor_error") or "") and es_fail.get("wind") and eback,
          "age_s=%s; error carried=%s (%s); reading kept=%s; cleared=%s"
          % (es.get("age_s"), efail, es_fail.get("monitor_error"), bool(es_fail.get("wind")), eback))
    E.set_manual({"wind_kn": 12})
    em = E.snapshot()
    E.set_manual({"clear": True})
    check("8. a manual weather override has no age",
          lambda: em.get("source") == "manual" and em.get("age_s") is None, "age_s=%s" % em.get("age_s"))
    E._stop.set()
    E._force.set()

    # ── 9-12. THE CURRENT ───────────────────────────────────────────────────────────────
    calls = {"ensure": 0, "sample": 0, "raise": False}

    class FastCurrents(A.CurrentsMonitor):
        POLL_S = 0.6
        SAMPLE_S = 0.05

        def _ensure_cycle(self, lat, lon):
            calls["ensure"] += 1
            return None

        def _sample(self, lat, lon):
            calls["sample"] += 1
            if calls["raise"]:
                raise RuntimeError("the cached cycle is unreadable")
            return {"ok": True, "source": "fake", "speed_kn": 1.0, "set_deg": 90.0, "projected_h": 0.0}

    C = FastCurrents()
    # These monitors test the LOOP and the OFS path, so they get no station predictions: with them (2026-10-07) a
    # monitor at New Castle reads the shared station cache and its reading turns good - check 12 went red that way.
    C.disable_sources()
    C.update_position(44.9, -66.98)
    time.sleep(1.4)
    n_ens, n_smp = calls["ensure"], calls["sample"]
    cs = C.snapshot()
    check("9. the current - a forecast for NOW - is recomputed every SAMPLE_S from the cached cycle, while the cycle "
          "itself is looked for every POLL_S, and its age is since that sample",
          lambda: n_smp >= 12 and 2 <= n_ens <= 4 and cs.get("age_s") is not None and cs["age_s"] <= 1,
          "%d samples and %d cycle lookups in 1.4 s; age_s=%s" % (n_smp, n_ens, cs.get("age_s")))
    calls["raise"] = True
    cfail = until(lambda: C.snapshot().get("monitor_error"))
    cf = C.snapshot()
    calls["raise"] = False
    cback = until(lambda: C.snapshot().get("monitor_error") is None)
    check("11. a pass that raises does not end the current's monitor: the error is carried, and it clears on the next "
          "good pass",
          lambda: cfail and "RuntimeError" in (cf.get("monitor_error") or "") and cback,
          "carried=%s (%s); cleared=%s" % (cfail, cf.get("monitor_error"), cback))
    C._stop.set()
    C._force.set()

    # ⚠⚠ 11b. AND THE COMMS MONITOR DIED GREEN, WHICH IS THE WORST WAY FOR A MONITOR TO DIE.
    # `_poll_once` reaches into a JSON body the radio supplies - `wl.get(...)`, an index, an
    # arithmetic on a field - so a firmware answering 200 with a different SHAPE raises
    # AttributeError or TypeError, which the probe's own except tuple did not name. The
    # thread then ended, and with it every future poll, while `_last` FROZE at the last good
    # reading: the vessel card went on showing a live uplink - "COMMS 87%" - for a link that
    # was gone. Measured on the unfixed console: polls 5 -> 5 (the thread is dead) with the
    # snapshot still reading ok=True, signal_pct=62.2.
    #
    # ⚠ THE LAST VALUE IS DELIBERATELY NOT KEPT HERE, unlike the water/weather/current loops
    # above. There a stale reading with its age beside it is still useful; here the reading
    # IS the link's health, so the honest answer is ok:False with the fault named. Both
    # halves are asserted: it must go BAD, and it must RECOVER when the radio answers again.
    saved_probe, saved_poll = A.probe_ubiquiti_airos, A.CommsMonitor.POLL_S
    try:
        ccalls = {"n": 0, "raise": False}

        def _cprobe(host, user, pw, timeout=4.0):
            ccalls["n"] += 1
            if ccalls["raise"]:
                raise AttributeError("'NoneType' object has no attribute 'get'")
            return {"ok": True, "signal_pct": 62.2, "rssi_dbm": -67, "detail": "AirOS bullet"}

        A.probe_ubiquiti_airos = _cprobe
        A.CommsMonitor.POLL_S = 0.05
        M = A.CommsMonitor()
        M.mode, M.host, M.username, M._password = "wifi", "10.0.0.1", "u", "p"
        cgood = until(lambda: M.snapshot().get("ok") is True)
        ccalls["raise"] = True
        cbad = until(lambda: M.snapshot().get("ok") is False)
        cnote = M.snapshot().get("note") or ""
        cn0 = ccalls["n"]
        cpolling = until(lambda: ccalls["n"] > cn0 + 1)        # it is STILL POLLING
        ccalls["raise"] = False
        cback2 = until(lambda: M.snapshot().get("ok") is True)
        check("11b. a pass that raises does not end the COMMS monitor, and never leaves the "
              "uplink reading GOOD - it goes bad, keeps polling, and recovers",
              lambda: cgood and cbad and cpolling and cback2 and "AttributeError" in cnote,
              "healthy=%s -> raised: ok=False (%s), still polling=%s -> recovered=%s "
              "(unfixed: thread dead, polls frozen, card still green)"
              % (cgood, cnote[:48], cpolling, cback2))
        M._stop.set()
    finally:
        A.probe_ubiquiti_airos, A.CommsMonitor.POLL_S = saved_probe, saved_poll

    # 10-10c. A FORCED REFRESH IS NEVER SWALLOWED. Each loop ended `wait(poll); clear()`, so a set() landing after a
    # wait had timed out and before the clear was wiped - a refresh, or a move, then waited for the next poll: 15 min
    # for the current, 6 for the water, 20 for the weather. It failed a commit, under load (2026-09-15). The window is
    # a few microseconds, so it is PUT there: an Event whose next wait times out and takes the set() on its way out.
    import threading as _th

    class _RacingEvent(_th.Event):
        armed = False

        def wait(self, timeout=None):
            if self.armed:
                self.armed = False
                got = super().wait(0)            # the poll ran out ...
                self.set()                       # ... and the refresh lands now, before the loop's next line
                return got
            return super().wait(timeout)

    def swallowed(mon, counter, rounds):
        """Arm the race on `mon`; True when its loop went round `rounds` more times promptly - the refresh was kept.
        Waking it is one round, and a loop that fetches after every wait takes the round after the timeout anyway,
        so for the water and the weather the KEPT refresh is the third; the current only looks when due or forced,
        so for it the kept refresh is the second look (measured against the old code: 2 and 1 rounds)."""
        old, racing = mon._force, _RacingEvent()
        mon._force = racing
        racing.armed = True
        old.set()                                # wake the loop out of its long wait, onto the racing Event
        start = counter()
        return until(lambda: counter() >= start + rounds, 1.5)

    ens = {"n": 0}

    class SlowCurrents(A.CurrentsMonitor):
        POLL_S = 30.0                            # a periodic look cannot happen inside this check
        SAMPLE_S = 0.05

        def _ensure_cycle(self, lat, lon):
            ens["n"] += 1
            return None

        def _sample(self, lat, lon):
            return {"ok": True, "source": "fake", "speed_kn": 1.0, "set_deg": 90.0, "projected_h": 0.0}

    K = SlowCurrents()
    K.disable_sources()                          # the loop and the OFS path only (see C above)
    K.update_position(44.9, -66.98)
    until(lambda: ens["n"] >= 1, 2.0)
    before = ens["n"]
    K.refresh_now()
    forced = until(lambda: ens["n"] > before, 1.0)
    check("10. a forced refresh looks for the cycle at once, not at the next POLL_S (30 s here)",
          lambda: forced, "cycle looked for within 1 s of the refresh: %s" % forced)
    kept_cur = swallowed(K, lambda: ens["n"], 2)
    K._stop.set()
    K._force.set()

    fetches = {"n": 0}

    def counting_water(lat, lon, timeout=15.0):
        fetches["n"] += 1
        return {"ok": True, "offset_m": 1.0, "t": gmt(0), "stations": []}

    A.fetch_water_level = counting_water

    class SlowWater(A.WaterLevel):
        POLL_S = 30.0

    SW = SlowWater()
    SW.update_position(44.9, -66.98)
    until(lambda: fetches["n"] >= 1, 2.0)
    kept_water = swallowed(SW, lambda: fetches["n"], 3)
    SW._stop.set()
    SW._force.set()

    pulls = {"n": 0}

    def counting_env(lat, lon):
        pulls["n"] += 1
        return {"ok": True, "source": "buoy", "note": "", "wind": None, "sea": None, "stations": []}

    A.fetch_environment = counting_env

    class SlowEnv(A.EnvMonitor):
        POLL_S = 30.0

    SE = SlowEnv()
    SE.update_position(44.9, -66.98)
    until(lambda: pulls["n"] >= 1, 2.0)
    kept_env = swallowed(SE, lambda: pulls["n"], 3)
    SE._stop.set()
    SE._force.set()
    check("10b. a refresh that lands between a wait that timed out and the loop's next line is kept - by the current, "
          "the water level and the weather alike - not wiped and left for the next poll",
          lambda: kept_cur and kept_water and kept_env,
          "went round again promptly: current %s, water %s, weather %s" % (kept_cur, kept_water, kept_env))

    # 12. WHY there is no cycle. _ensure_cycle's reason used to be overwritten on the same pass by
    # _sample's "no cycle cached yet" - at New Castle the card said that while the real answer was that
    # the port's model does not cover the position. And it must survive the SAMPLES between looks: the
    # first version of the fix kept it only on the pass that looked, and the live card went back to
    # "no cycle cached yet" a minute later.
    class NoCover(A.CurrentsMonitor):
        POLL_S = 60.0                     # one look, at the first fix ...
        SAMPLE_S = 0.05                   # ... and samples every 50 ms after it that do not look

    real_ensure = A.currents.ensure_cycle_covering

    def no_cover(*a, **k):
        raise ValueError("bbox does not overlap the dbofs grid")

    A.currents.ensure_cycle_covering = no_cover
    try:
        N = NoCover("dbofs")                     # NAMES its model: a monitor has no implicit dbofs since 2026-10-09
        N.disable_sources()                      # the OFS path's refusal (see C above): New Castle has stations
        N.update_position(43.07, -70.71)
        said = until(lambda: "cover" in (N.snapshot().get("note") or ""), 3.0)
        t_said = time.time()
        time.sleep(0.5)
        ns = N.snapshot()
        sampled_since = (N._sampled_at or 0) > t_said + 0.3
    finally:
        A.currents.ensure_cycle_covering = real_ensure
    check("12. with no cycle to be had, the current says WHY - not 'no cycle cached yet' - and keeps saying it through "
          "the samples between looks",
          lambda: said and sampled_since and ns.get("ok") is False and "does not cover this position" in ns.get("note", ""),
          "note after 0.5 s of samples that did not look: %s (sampled since: %s)" % (ns.get("note"), sampled_since))
    N._stop.set()
    N._force.set()

    # ── 13-13g. THE SIMULATOR'S WEATHER AND WATER DENSITY STOP ON A REAL LINK (Andy, asked 2026-12-05: "Stop it on a
    # real link") ───────────────────────────────────────────────────────────────────────────────────────────────
    # Both are fed a fix by a simulator link alone, but a fix once fed was KEPT: after one simulator session, a console
    # moved onto a real link went on reading the buoys and the salinity stations at the simulator's last position
    # every ten minutes, and each new buoy row went into the recording beside the real vessel's own readings.
    # Engine.connect() now says which link is up (set_active; that wiring is tests/run_link_control.py 17i2): on a
    # real link neither reads, and neither holds a reading or a buoy row; the next simulator link's first fix starts
    # them afresh. The monitors here are the console's own classes with the poll shortened and the fetch stubbed - a
    # fetch that COUNTS, and can be held in flight.
    SIM_FIX, REAL_FIX, NEXT_FIX = (44.9, -66.98), (21.3, -157.87), (43.07, -70.71)

    def counted_fetch(log, answer):
        def fetch(lat, lon, *_more):
            log["n"] += 1
            gate = log["hold"]
            if gate is not None:
                log["held"] += 1
                gate.wait(5.0)                   # a read IN FLIGHT: it lands when the check lets it
            return dict(answer, at=[lat, lon])
        return fetch

    def settled(counter, quiet=0.15, limit=3.0):
        """True once `counter` has not moved for `quiet` s - any read in flight has landed. A monitor still polling
        (every 0.03 s here) never goes that quiet, so this is False for one that did not stop."""
        t0, last, t_last = time.time(), counter(), time.time()
        while time.time() - t0 < limit:
            time.sleep(0.01)
            now = counter()
            if now != last:
                last, t_last = now, time.time()
            elif time.time() - t_last >= quiet:
                return True
        return False

    wx = {"n": 0, "hold": None, "held": 0}
    A.fetch_environment = counted_fetch(wx, {
        "ok": True, "source": "buoy", "note": "NDBC buoys", "sea": None, "obs_t": time.time() - 600,
        "wind": {"dir_from_deg": 200.0, "speed_kn": 9.7, "speed_ms": 5.0}, "station": "PSBM1",
        "stations": [{"id": "PSBM1", "dist_km": 2.1}], "water_temp": {"c": 11.5, "stations": [{"id": "PSBM1", "dist_km": 2.1}]},
        "buoys": [{"id": "PSBM1", "dist_km": 2.1, "WSPD": 4.0}, {"id": "44027", "dist_km": 30.2, "WSPD": 6.0}]})

    class LinkEnv(A.EnvMonitor):
        POLL_S = 0.03

    real_ENV, real_fetch_density = A.ENV, A.fetch_density
    LE = LinkEnv()
    A.ENV = LE                                   # _env_extra, and the density monitor below, read the console's own
    rows = lambda: A._env_extra({})["buoys"]     # noqa: E731 - the rows the recording writes beside an `env` record
    LE.update_position(*SIM_FIX)                 # a simulator link: its fix
    reading = until(lambda: LE.snapshot().get("ok") and wx["n"] >= 3)        # it reads, and reads again
    rows_sim, wind_sim = rows(), (LE.snapshot().get("wind") or {}).get("speed_kn")
    LE.set_active(False)                         # A REAL LINK IS UP
    stopped = settled(lambda: wx["n"])
    n_off = wx["n"]
    time.sleep(0.4)                              # a dozen polls' worth
    snap_off, rows_off = LE.snapshot(), rows()
    check("13. THE WEATHER MONITOR STOPS ON A REAL LINK: reading every poll at the simulator's fix, it reads NOTHING more "
          "once the link is real, and holds no reading - it says simulator only, not the simulator's last wind - and "
          "NO BUOY ROW is left for the recording",
          lambda: reading and len(rows_sim) == 2 and wind_sim == 9.7 and stopped and wx["n"] == n_off
          and snap_off.get("ok") is False and snap_off.get("source") == "off"
          and "simulator only" in snap_off.get("note", "") and snap_off.get("wind") is None
          and snap_off.get("station") is None and snap_off.get("age_s") is None and rows_off == []
          and LE.field() is None and LE.water_temp() is None,
          lambda: "on the simulator: reading %s, %d rows, wind %s kn | real link: stopped %s, reads %d -> %d, snapshot "
          "%s / %r, wind %s, %d rows" % (reading, len(rows_sim), wind_sim, stopped, n_off, wx["n"], snap_off.get("source"),
                                         snap_off.get("note"), snap_off.get("wind"), len(rows_off)))
    LE.update_position(*REAL_FIX)                # a fix that reaches it on a real link all the same
    LE.refresh_now()                             # ... and a Refresh
    time.sleep(0.3)
    check("13b. ... a fix that reaches it on a real link is not taken, and a Refresh reads nothing either",
          lambda: wx["n"] == n_off and LE.snapshot().get("source") == "off" and rows() == [],
          lambda: "reads %d -> %d; snapshot %s" % (n_off, wx["n"], LE.snapshot().get("source")))
    LE.set_active(True)                          # THE NEXT SIMULATOR LINK
    waiting = LE.snapshot()
    time.sleep(0.2)
    idle = wx["n"] == n_off                      # before its first fix: nothing is read at the fix that went
    LE.update_position(*NEXT_FIX)
    back = until(lambda: LE.snapshot().get("ok"), 3.0)
    at_next = (LE._last or {}).get("at")
    check("13c. ... and the NEXT SIMULATOR LINK starts it afresh: waiting for a fix as a console just booted does - "
          "nothing read at the fix that went - then reading at once at the new simulator's first fix, rows and all",
          lambda: waiting.get("ok") is False and waiting.get("source") == "none" and "waiting" in waiting.get("note", "")
          and idle and back and at_next == list(NEXT_FIX) and len(rows()) == 2,
          lambda: "before a fix: %s / %r, idle %s | after: reading %s at %s, %d rows"
          % (waiting.get("source"), waiting.get("note"), idle, back, at_next, len(rows())))
    wx["hold"] = _th.Event()                     # the next read waits in flight
    in_flight = until(lambda: wx["held"] >= 1, 3.0)
    LE.set_active(False)                         # the link goes real under it ...
    wx["hold"].set()                             # ... and the read lands
    time.sleep(0.2)
    wx["hold"] = None
    landed, rows_landed = LE.snapshot(), rows()
    check("13d. a read IN FLIGHT when the link went real is dropped when it lands: the monitor holds nothing still, "
          "and no buoy row",
          lambda: in_flight and landed.get("ok") is False and landed.get("source") == "off" and rows_landed == [],
          lambda: "a read was in flight: %s; after it landed: %s, %d rows" % (in_flight, landed.get("source"), len(rows_landed)))
    LE.set_active(True)
    LE.update_position(*NEXT_FIX)
    until(lambda: LE.snapshot().get("ok"), 3.0)
    LE.set_manual({"wind_kn": 12.0})
    LE.set_enabled(False)
    held_before = dict(LE._last)
    LE.set_active(True)                          # a Reset or a Spawn: a simulator link after a simulator link
    same_link = LE._last == held_before and LE._pos == NEXT_FIX
    LE.set_active(False)                         # ... and a real link between two simulators
    LE.set_active(True)
    theirs = (dict(LE._manual), LE.is_enabled())
    LE.set_manual({"clear": True})
    LE.set_enabled(True)
    check("13e. CONTROL - a simulator link after a simulator link (a Reset, a Spawn) changes nothing: the reading in "
          "hand and its fix are kept. And the operator's own settings - the manual wind, the Environment switch - "
          "outlive a real link between two simulators",
          lambda: held_before.get("ok") is True and same_link and theirs == ({"wind_kn": 12.0}, False),
          lambda: "reading kept across a simulator reconnect: %s; after a real link: manual %s, switch %s"
          % (same_link, theirs[0], "on" if theirs[1] else "off"))

    dn = {"n": 0, "hold": None, "held": 0}
    A.fetch_density = counted_fetch(dn, {
        "ok": True, "rho": 1024.5, "salinity": {"psu": 33.0, "source": "station"}, "temp": {"c": 11.5, "source": "buoy"},
        "estimated": False, "obs_t": time.time() - 300, "note": "UNESCO EOS-80 at the surface"})

    class LinkDensity(A.WaterDensity):
        POLL_S = 0.03

    LD = LinkDensity()
    LD.update_position(*SIM_FIX)
    d_reading = until(lambda: LD.snapshot().get("ok") and dn["n"] >= 3)
    rho_sim = LD.rho()
    LD.set_active(False)                         # A REAL LINK IS UP
    d_stopped = settled(lambda: dn["n"])
    d_n_off = dn["n"]
    time.sleep(0.3)
    LD.update_position(*REAL_FIX)
    LD.refresh_now()
    time.sleep(0.3)
    d_off, rho_off = LD.snapshot(), LD.rho()
    check("13f. THE WATER DENSITY MONITOR STOPS THE SAME WAY: nothing more is read on a real link - a fix or a Refresh "
          "that reaches it included - and it holds no reading: simulator only, and the physics' fallback density",
          lambda: d_reading and rho_sim == 1024.5 and d_stopped and dn["n"] == d_n_off
          and d_off.get("ok") is False and d_off.get("source") == "off" and "simulator only" in d_off.get("note", "")
          and d_off.get("rho") is None and d_off.get("age_s") is None and rho_off == A.RHO_WATER,
          lambda: "on the simulator: reading %s, rho %s | real link: stopped %s, reads %d -> %d, snapshot %s / %r, rho %s"
          % (d_reading, rho_sim, d_stopped, d_n_off, dn["n"], d_off.get("source"), d_off.get("note"), rho_off))
    LD.set_active(True)                          # THE NEXT SIMULATOR LINK
    d_wait = LD.snapshot()
    time.sleep(0.2)
    d_idle = dn["n"] == d_n_off
    LD.update_position(*NEXT_FIX)
    d_back = until(lambda: LD.snapshot().get("ok"), 3.0)
    d_at = (LD._last or {}).get("at")
    dn["hold"] = _th.Event()
    d_flight = until(lambda: dn["held"] >= 1, 3.0)
    LD.set_active(False)                         # the link goes real under a read in flight
    dn["hold"].set()
    time.sleep(0.2)
    dn["hold"] = None
    d_landed = LD.snapshot()
    check("13g. ... the next simulator link starts it afresh - waiting, nothing read at the fix that went, then a "
          "reading at its first fix - and a read in flight when the link went real is dropped when it lands",
          lambda: d_wait.get("ok") is False and d_wait.get("source") == "none" and d_idle and d_back
          and d_at == list(NEXT_FIX) and d_flight and d_landed.get("ok") is False and d_landed.get("source") == "off"
          and LD.rho() == A.RHO_WATER,
          lambda: "before a fix: %s, idle %s | after: reading %s at %s | in flight %s, landed as %s, rho %s"
          % (d_wait.get("source"), d_idle, d_back, d_at, d_flight, d_landed.get("source"), LD.rho()))
    for _m in (LE, LD):
        _m._stop.set()
        _m._force.set()
    A.ENV, A.fetch_density = real_ENV, real_fetch_density

    # ── 13h-13i. THE ENVIRONMENT SWITCH TURNED ON READS AT ONCE, AND "WAITING" IS SAID ONLY WITHOUT A FIX (the
    # 2026-12-06 review of b664da5). A wake that came while the switch was off - the next simulator link's first fix -
    # was spent reading nothing, and switching on set no wake, so neither monitor read until its ten-minute poll: the
    # sim applied no wind or waves and fresh water's density, and the reply said "waiting for a GPS fix" with a fix in
    # hand. The poll is 30 s here, so a read inside a check is the switch's own.
    sw = {"n": 0, "hold": None, "held": 0}
    sd = {"n": 0, "hold": None, "held": 0}
    A.fetch_environment = counted_fetch(sw, {
        "ok": True, "source": "buoy", "note": "NDBC buoys", "sea": None, "obs_t": time.time() - 600,
        "wind": {"dir_from_deg": 200.0, "speed_kn": 9.7, "speed_ms": 5.0}, "station": "PSBM1",
        "stations": [{"id": "PSBM1", "dist_km": 2.1}], "water_temp": None, "buoys": []})
    A.fetch_density = counted_fetch(sd, {
        "ok": True, "rho": 1024.5, "salinity": {"psu": 33.0, "source": "station"}, "temp": {"c": 11.5, "source": "buoy"},
        "estimated": False, "obs_t": time.time() - 300, "note": "UNESCO EOS-80 at the surface"})

    class SwitchEnv(A.EnvMonitor):
        POLL_S = 30.0

    class SwitchDensity(A.WaterDensity):
        POLL_S = 30.0

    real_DENSITY = A.DENSITY
    WE, WD = SwitchEnv(), SwitchDensity()
    A.ENV, A.DENSITY = WE, WD                    # set_enabled wakes the console's DENSITY; its loop asks the console's ENV
    try:
        for _m in (WE, WD):
            _m.update_position(*SIM_FIX)
        until(lambda: WE.snapshot().get("ok") and WD.snapshot().get("ok"), 3.0)
        # (a loop whose thread first runs after the fix reads for it twice: for the fix it finds, and for the wake the
        #  fix left. So the reads are counted from where both have settled, not from one each)
        until(lambda: not WE._force.is_set() and not WD._force.is_set(), 2.0)
        settled(lambda: (sw["n"], sd["n"]))
        n_on = (sw["n"], sd["n"])
        WE.set_enabled(False)                    # a calm rehearsal ...
        for _m in (WE, WD):
            _m.set_active(False)                 # ... a real link ...
        for _m in (WE, WD):
            _m.set_active(True)                  # ... and the simulator again, the switch still off
        nofix = (WE.snapshot().get("note"), WD.snapshot().get("note"))
        for _m in (WE, WD):
            _m.update_position(*NEXT_FIX)        # its first fix: the wake the switch spends reading nothing
        until(lambda: not WE._force.is_set() and not WD._force.is_set(), 2.0)   # both loops have taken that wake
        time.sleep(0.3)
        n_off = (sw["n"], sd["n"])
        off_notes = (WE.snapshot().get("note"), WD.snapshot().get("note"))
        sw["hold"], sd["hold"] = _th.Event(), _th.Event()      # the reads the switch starts wait in flight
        WE.set_enabled(True)                     # POST /api/env {"enabled": true}
        reply = WE.snapshot()                    # what the handler answers with
        in_flight = until(lambda: sw["held"] >= 1 and sd["held"] >= 1, 2.0)
        d_flight = WD.snapshot().get("note")
        sw["hold"].set()
        sd["hold"].set()
        read = until(lambda: WE.snapshot().get("ok") and WD.snapshot().get("ok"), 2.0)
        sw["hold"] = sd["hold"] = None
        at = ((WE._last or {}).get("at"), (WD._last or {}).get("at"))
        check("13h. THE ENVIRONMENT SWITCH TURNED ON READS AT ONCE: switched off across a real link, the next simulator "
              "link's first fix reads nothing - and switching it on reads the weather AND the water density at her fix "
              "within 2 s (the poll is 30 s), so the wind and the density are applied again",
              lambda: min(n_on) >= 1 and n_off == n_on and in_flight and read
              and at == (list(NEXT_FIX), list(NEXT_FIX)) and WE.field() is not None and WD.rho() == 1024.5,
              lambda: "reads %s, and while off %s; switched on: in flight %s, read %s at %s, field %s, rho %s"
              % (n_on, n_off, in_flight, read, at, WE.field() is not None, WD.rho()))
        check("13i. ... and WAITING FOR A GPS FIX is said only with no fix: with one in hand the switch's state is "
              "said - 'environment switched off - not read' while off, and the reply that switches it on says the "
              "buoys are being read, the Density row the stations",
              lambda: nofix == ("waiting for a GPS fix", "waiting for a GPS fix")
              and off_notes == ("environment switched off - not read", "environment switched off - not read")
              and reply.get("enabled") is True and reply.get("ok") is False
              and reply.get("note") == "reading the nearest buoys" and d_flight == "reading the nearest stations",
              lambda: "no fix %s | off %s | reply enabled %s ok %s %r | density in flight %r"
              % (nofix, off_notes, reply.get("enabled"), reply.get("ok"), reply.get("note"), d_flight))
        A.fetch_environment = lambda lat, lon: {"ok": False, "source": "none", "note": "no NDBC buoy within 300 km"}
        WE.refresh_now()
        own = until(lambda: WE.snapshot().get("note") == "no NDBC buoy within 300 km", 2.0)
        check("13j. CONTROL - a read that ANSWERED with nothing keeps its own note: only the placeholder is reworded",
              lambda: own, lambda: "note %r" % WE.snapshot().get("note"))

        # ── 13k. ... AND A FIRST READ THAT FAILED IS NOT SAID TO BE ON ITS WAY (the review of the 2026-12-06 fixes) ─────
        # "reading the nearest buoys" was said over a read that had raised, with the next one a poll away (30 s here).
        def refused(*_a, **_k):
            raise OSError("the server did not answer")

        A.fetch_environment, A.fetch_density = refused, refused
        FE, FD = SwitchEnv(), SwitchDensity()
        try:
            for _m in (FE, FD):
                _m.update_position(*NEXT_FIX)
            failed = until(lambda: FE.snapshot().get("monitor_error") and FD.snapshot().get("monitor_error"), 2.0)
            f_notes = (FE.snapshot().get("note"), FD.snapshot().get("note"))
            f_errs = (FE.snapshot().get("monitor_error"), FD.snapshot().get("monitor_error"))
            A.fetch_density = lambda *_a, **_k: {"ok": False, "note": "no salinity station within 100 km"}
            FD.refresh_now()
            d_own = until(lambda: FD.snapshot().get("note") == "no salinity station within 100 km", 2.0)
        finally:
            for _m in (FE, FD):
                _m._stop.set()
                _m._force.set()
        check("13k. ... and a FIRST READ THAT FAILED is not said to be on its way: with a fix in hand and the read raised, "
              "the weather and the Density row say it failed (monitor_error says what) - not 'reading', with the next "
              "read a poll away - and a density read that ANSWERED with nothing keeps its own note",
              lambda: failed and f_notes == ("not read yet - the last read failed",) * 2
              and all("did not answer" in (e or "") for e in f_errs) and d_own,
              lambda: "failed %s: notes %s, errors %s | an answered nothing: %r"
              % (failed, f_notes, f_errs, FD.snapshot().get("note")))
    finally:
        for _m in (WE, WD):
            _m._stop.set()
            _m._force.set()
        A.ENV, A.DENSITY, A.fetch_density = real_ENV, real_DENSITY, real_fetch_density

    # ── 13p-13w. EVERY LIVE READING STARTS OVER WHERE SHE IS PUT DOWN (the operator, 2026-12-14: "The mission status card
    # mistakenly holds onto a buoy even though the mission area moves", then "On all mission area moves and mission resets
    # can the realtime data be reset and timers restarted"). Seven minutes after a switch from Cape Canaveral to Bellingham
    # the Density row still rested on buoy 41113 off Canaveral, 23.4 C: the first fix at the new base wakes both monitors at
    # once, and the density's read took the weather's LAST reading, the old base's. put_down is what Engine.connect() tells
    # each monitor with every new simulator (that wiring is tests/run_link_control.py 25-25c): read again at once, the poll
    # from zero, and what was read in other water gone there and then. The poll is 30 s here, so a read inside a check is
    # the move's own, or the weather's landing.
    OLD_PORT, NEW_PORT, NEAR_OLD = (28.451, -80.524), (48.743, -122.493), (28.470, -80.524)      # (NEAR_OLD: 2.1 km)
    CANAVERAL = {"c": 23.38, "stations": [{"id": "41113", "dist_km": 5.8}]}
    BELLINGHAM = {"c": 8.9, "stations": [{"id": "46118", "dist_km": 6.5}]}
    mv = {"n": 0, "hold": None, "held": 0, "wt": True}
    md = {"asked": [], "hold": None}

    def weather_at(lat, lon):
        mv["n"] += 1
        gate = mv["hold"]
        if gate is not None:
            mv["held"] += 1
            gate.wait(5.0)
        new = lat > 40
        return {"ok": True, "source": "buoy", "note": "NDBC buoys", "sea": None, "obs_t": time.time() - 600,
                "wind": {"dir_from_deg": 200.0, "speed_kn": 16.7 if new else 5.0, "speed_ms": 8.57 if new else 2.57},
                "station": "46118" if new else "41113", "stations": [{"id": "46118" if new else "41113", "dist_km": 6.0}],
                "water_temp": (BELLINGHAM if new else CANAVERAL) if mv["wt"] else None,
                "buoys": [{"id": "46118" if new else "41113", "dist_km": 6.0, "WSPD": 4.0}]}

    def density_at(lat, lon, buoy_temp=None):
        md["asked"].append((round(lat), (buoy_temp or {}).get("c")))
        gate = md["hold"]
        if gate is not None:
            gate.wait(5.0)
        return {"ok": True, "rho": 1024.0, "salinity": {"psu": 35.0, "source": "estimate"},
                "temp": dict(buoy_temp, source="buoy") if buoy_temp else {"c": 15.0, "source": "estimate"},
                "estimated": True, "obs_t": None, "note": "UNESCO EOS-80 at the surface"}

    A.fetch_environment, A.fetch_density = weather_at, density_at
    ME, MD = SwitchEnv(), SwitchDensity()
    A.ENV, A.DENSITY = ME, MD
    try:
        def fix(p):                              # as the engine feeds a simulator's fix: the weather, then the density
            ME.update_position(*p)
            MD.update_position(*p)

        def temp():
            return (MD.snapshot().get("temp") or {}).get("c")

        mv["hold"] = _th.Event()                 # (the weather lands after the density's read, as it did at Bellingham)
        fix(OLD_PORT)
        until(lambda: temp() is not None and mv["held"] >= 1, 3.0)
        guess = temp()
        gate, mv["hold"] = mv["hold"], None
        gate.set()
        mv["held"] = 0
        first = until(lambda: ME.snapshot().get("ok") and temp() == 23.38, 3.0)
        check("13p. THE BUOYS' WATER TEMPERATURE REACHES THE DENSITY AT THE FIRST READING: both monitors wake on the first fix, "
              "and when the weather lands after the density's own read the density is read again, at once - not at its poll, "
              "ten minutes on", lambda: guess == 15.0 and first,
              lambda: "estimated %s, then %s, asked %s" % (guess, temp(), md["asked"]))
        def down(p):                             # as Engine.connect() tells them
            ME.put_down(*p)
            MD.put_down(*p)

        time.sleep(0.3)
        n0, d0 = mv["n"], len(md["asked"])
        mv["hold"], md["hold"] = _th.Event(), _th.Event()      # (both held: a read back at once hid what was dropped)
        down(NEAR_OLD)                           # a Reset back to her dock, 2 km off
        near_read = until(lambda: mv["held"] >= 1 and len(md["asked"]) == d0 + 1, 2.0)      # both read again at once ...
        near_kept = (ME.snapshot().get("station"), temp())                                  # ... and what stands meanwhile
        for held in (mv, md):
            gate, held["hold"] = held["hold"], None
            gate.set()
        time.sleep(0.3)
        mv["held"] = 0
        n1, d1 = mv["n"], len(md["asked"])
        ME.refresh_now()                         # the weather read again where she is: no reason to read the density
        again = until(lambda: mv["n"] == n1 + 1, 2.0)
        time.sleep(0.3)
        check("13q. RESET AT HER DOCK (put down 2 km off): the weather and the density are both read again at once, their polls "
              "from zero - and what they held, the same water's, stands until then; the weather's later readings wake no "
              "density read", lambda: near_read and near_kept == ("41113", 23.38) and n1 == n0 + 1 and d1 == d0 + 1
              and again and len(md["asked"]) == d1 and ME._pos == NEAR_OLD and MD._pos == NEAR_OLD,
              lambda: "read at once %s, meanwhile %s; weather reads %d, %d, %d; density reads %d, %d, %d"
              % (near_read, near_kept, n0, n1, mv["n"], d0, d1, len(md["asked"])))
        mv["hold"] = _th.Event()
        ME.refresh_now()                         # a read at the OLD place in flight ...
        in_flight = until(lambda: mv["held"] >= 1, 2.0)
        old_gate, mv["hold"] = mv["hold"], _th.Event()
        d1 = len(md["asked"])
        ME._error = "OSError: the last read at the old place failed"
        down(NEW_PORT)                           # ... and she is put down at the new one
        at_once = (ME.snapshot(), ME.water_temp(), ME.buoys(), ME.field())
        rho_gone = until(lambda: len(md["asked"]) > d1, 2.0)
        old_gate.set()                           # the old place's read lands ...
        until(lambda: mv["held"] >= 2, 2.0)      # (... and the new place's is in flight)
        landed_old = (ME.snapshot().get("station"), ME.water_temp())
        asked_before = list(md["asked"][d1:])
        mv["hold"].set()                         # ... and now the new place's
        new_in = until(lambda: ME.snapshot().get("station") == "46118" and temp() == 8.9, 2.0)
        asked_all = list(md["asked"][d1:])
        check("13r. PUT DOWN SOMEWHERE ELSE (a port switch, a Spawn across the country) SHE LEAVES THE OLD PLACE'S WEATHER "
              "BEHIND, at once: no wind, no buoy and no buoy row of it, 'reading the nearest buoys' said until the new "
              "place's is in; and a read in flight there is not kept when it lands",
              lambda: in_flight and at_once[0].get("ok") is False and at_once[0].get("wind") is None
              and at_once[0].get("station") is None and at_once[0].get("note") == "reading the nearest buoys"
              and at_once[0].get("age_s") is None and at_once[1:] == (None, [], None) and landed_old == (None, None),
              lambda: "in flight %s; at once %s; after the old read landed %s" % (in_flight, at_once, landed_old))
        check("13s. ... AND SO DOES THE WATER DENSITY: it is never worked out from the old place's buoys, and is read again "
              "with the new place's once they are in - not at its poll",
              lambda: rho_gone and new_in and asked_before and all(q == (49, None) for q in asked_before)
              and asked_all[-1] == (49, 8.9) and not any(q[1] == 23.38 for q in asked_all),
              lambda: "read there %s before the weather was in, %s in all; now %s" % (asked_before, asked_all, temp()))
        mv["hold"], mv["wt"] = _th.Event(), False      # buoys that report no water temperature, landing after the density's read
        d2 = len(md["asked"])
        mv["held"] = 0
        down(OLD_PORT)
        until(lambda: mv["held"] >= 1 and len(md["asked"]) > d2 and temp() == 15.0, 2.0)
        gate, mv["hold"] = mv["hold"], None
        gate.set()
        until(lambda: ME.snapshot().get("station") == "41113", 2.0)
        time.sleep(0.3)
        dens_gone = (temp(), len(md["asked"]) - d2)
        check("13t. CONTROL - where the buoys report no water temperature their landing wakes nothing: one density read, its "
              "own estimate", lambda: dens_gone == (15.0, 1), lambda: "temperature %s, %d read(s)" % dens_gone)
        # the density's own reading goes with the move, and so does one in flight: the old place's answer, then the new's
        dg = {"n": 0, "gates": [_th.Event(), _th.Event()]}

        def held_density(lat, lon, buoy_temp=None):
            dg["n"] += 1
            dg["gates"][min(dg["n"], 2) - 1].wait(5.0)
            return dict(density_at(lat, lon, buoy_temp), rho=1021.0 if lat < 40 else 1025.0)

        A.fetch_density = held_density
        MD.refresh_now()                         # a read at the old place in flight ...
        d_flight = until(lambda: dg["n"] == 1, 2.0)
        MD._error = "OSError: the last read at the old place failed"
        down(NEW_PORT)                           # ... and she is put down at the new one
        gone = (MD.snapshot(), MD.rho())
        dg["gates"][0].set()                     # the old place's lands ...
        until(lambda: dg["n"] >= 2, 2.0)
        d_landed = (MD.snapshot().get("ok"), MD.rho())
        dg["gates"][1].set()                     # ... and the new one's
        d_new = until(lambda: MD.rho() == 1025.0, 2.0)
        check("13u. the density's own reading is dropped at the move too - 'reading the nearest stations', and the physics' "
              "fallback until the new place's is in - and one in flight there is not kept when it lands",
              lambda: d_flight and gone[0].get("ok") is False and gone[0].get("rho") is None
              and gone[0].get("note") == "reading the nearest stations" and gone[1] == A.RHO_WATER
              and d_landed == (False, A.RHO_WATER) and d_new,
              lambda: "at once %s; after the old one landed %s; then %s" % (gone, d_landed, MD.rho()))
        ME.set_active(False)                     # a real link: put_down is the simulator's, as a fix is
        MD.set_active(False)
        down(OLD_PORT)
        check("13u2. CONTROL - on a real link neither takes it: no place, no reading, simulator only",
              lambda: ME._pos is None and MD._pos is None and ME.snapshot().get("source") == "off"
              and MD.snapshot().get("source") == "off", lambda: "%s, %s" % (ME._pos, MD._pos))
    finally:
        for _m in (ME, MD):
            _m._stop.set()
            _m._force.set()
        A.ENV, A.DENSITY, A.fetch_density = real_ENV, real_DENSITY, real_fetch_density

    # 13v. THE WATER LEVEL, its surge and the tide chart
    pv = {"n": 0, "tides": 0, "hold": None, "held": 0}

    def level_there(lat, lon, *_more):
        pv["n"] += 1
        gate = pv["hold"]
        if gate is not None:
            pv["held"] += 1
            gate.wait(5.0)
        return {"ok": True, "offset_m": 1.95 if lat > 40 else 0.42, "t": None, "station": "9449424" if lat > 40 else "8721604",
                "lake": True}

    def tides_there(lat, lon, *_more):
        pv["tides"] += 1
        return {"ok": True, "n": pv["tides"]}

    real_fwl, real_surge, real_tides = A.fetch_water_level, A.surge_outlook, A.fetch_tide_series
    A.fetch_water_level, A.fetch_tide_series = level_there, tides_there
    A.surge_outlook = lambda res, pos=None: {"ok": True, "note": "surge read at %d" % round(pos[0])}

    class DownWater(A.WaterLevel):
        POLL_S = 30.0

    PW = DownWater()
    lvl = lambda: PW.snapshot().get("offset_m")                                              # noqa: E731
    sur = lambda: (PW.snapshot().get("surge") or {}).get("note")                             # noqa: E731
    try:
        PW.update_position(*OLD_PORT)
        until(lambda: lvl() == 0.42 and sur() == "surge read at 28", 2.0)
        tide1, tide_again = PW.tide_series().get("n"), PW.tide_series().get("n")             # (cached five minutes)
        n0, pv["hold"] = pv["n"], _th.Event()
        PW.put_down(*NEAR_OLD)
        w_near = until(lambda: pv["held"] >= 1, 2.0)         # read again at once ...
        w_kept = (lvl(), sur())                              # ... the same water's standing meanwhile
        gate, pv["hold"] = pv["hold"], None
        gate.set()
        time.sleep(0.2)
        tide2 = PW.tide_series().get("n")
        check("13v. THE WATER LEVEL: Reset at her dock, it is read again at once and what it held stands until then; and the "
              "tide chart's five minutes start over", lambda: w_near and w_kept == (0.42, "surge read at 28")
              and pv["n"] == n0 + 1 and (tide1, tide_again, tide2) == (1, 1, 2) and PW._pos == NEAR_OLD,
              lambda: "read at once %s, meanwhile %s, reads %d -> %d, tide charts %s" % (w_near, w_kept, n0, pv["n"],
                                                                                          (tide1, tide_again, tide2)))
        pv["held"], pv["hold"] = 0, _th.Event()
        PW.refresh_now()                                     # a read at the old place in flight ...
        until(lambda: pv["held"] >= 1, 2.0)
        PW.put_down(*NEW_PORT)                               # ... and she is put down at the new one
        w_gone = (lvl(), PW.snapshot().get("source"), sur())
        gate, pv["hold"] = pv["hold"], _th.Event()
        gate.set()
        until(lambda: pv["held"] >= 2, 2.0)
        w_landed = (lvl(), PW.snapshot().get("source"))
        pv["hold"].set()
        w_new = until(lambda: lvl() == 1.95 and sur() == "surge read at 49", 2.0)
        check("13v2. ... and put down in other water the old level and its surge go at once - no harbor's level on another's "
              "chart - one in flight there is not kept when it lands, and the new place's is read at once",
              lambda: w_gone == (None, "none", "waiting for a tide station") and w_landed == (None, "none") and w_new,
              lambda: "at once %s; after the old one landed %s; new %s" % (w_gone, w_landed, w_new))
        pv["hold"] = None
        PW.set_manual(0.8)
        PW.put_down(*OLD_PORT)
        w_man = (lvl(), PW.snapshot().get("source"))
        PW.update_position(*OLD_PORT, real=True)
        was_real = PW._pos_real
        PW.put_down(*NEAR_OLD)                               # (2 km off: further, and forget_position says it already)
        w_sim = (was_real, PW._pos_real, PW._pos == NEAR_OLD)
        check("13v3. CONTROL - the operator's own level (the Water m box) is no reading: kept, as at any Reset; and the place "
              "is a simulator's, though a real boat reported the last one", lambda: w_man == (0.8, "manual")
              and w_sim == (True, False, True), lambda: "%s; real %s" % (w_man, w_sim))
    finally:
        PW._stop.set()
        PW._force.set()
        A.fetch_water_level, A.surge_outlook, A.fetch_tide_series = real_fwl, real_surge, real_tides

    # 13w. THE CURRENT: the reading, the look for a cycle and the station predictions
    cu = {"n": 0, "looks": 0, "told": [], "hold": None, "held": 0}

    class DownCurrents(A.CurrentsMonitor):
        POLL_S = SAMPLE_S = 30.0

        def _ensure_cycle(self, lat, lon):
            cu["looks"] += 1
            return None

        def _sample(self, lat, lon):
            cu["n"] += 1
            gate = cu["hold"]
            if gate is not None:
                cu["held"] += 1
                gate.wait(5.0)
            return {"ok": True, "source": "fake", "speed_kn": 2.0 if lat > 40 else 1.0, "set_deg": 90.0, "projected_h": 0.0}

    class ToldSources:
        def update_position(self, lat, lon):
            cu["told"].append((lat, lon))

        def refresh_now(self):
            cu["told"].append("again")

    PC = DownCurrents("sscofs")
    PC.disable_sources()
    PC._sources = ToldSources()
    kn = lambda: PC.snapshot().get("speed_kn")                                               # noqa: E731
    try:
        PC.update_position(*OLD_PORT)
        until(lambda: kn() == 1.0, 2.0)
        n0, l0, cu["hold"] = cu["n"], cu["looks"], _th.Event()
        del cu["told"][:]
        at_dock = (OLD_PORT[0] + 0.005, OLD_PORT[1])         # 0.6 km
        PC.put_down(*at_dock)
        c_near = until(lambda: cu["held"] >= 1, 2.0)
        c_kept, c_told = kn(), list(cu["told"])
        PC._error = "OSError: the last pass at the old place failed"
        PC.put_down(*NEW_PORT)                               # ... and that reading still in flight, put down elsewhere
        c_gone = PC.snapshot()
        gate, cu["hold"] = cu["hold"], _th.Event()
        gate.set()
        until(lambda: cu["held"] >= 2, 2.0)
        c_landed = PC.snapshot().get("ok")
        cu["hold"].set()
        c_new = until(lambda: kn() == 2.0, 2.0)
        check("13w. THE CURRENT: Reset at her dock the stream is worked out again at once - the cycle looked for, the station "
              "predictions asked again - and what it held stands until then; put down in other water it goes at once, "
              "'reading the stream where she was put down', and one in flight is not kept when it lands",
              lambda: c_near and c_kept == 1.0 and c_told == [at_dock, "again"] and cu["looks"] == l0 + 2
              and c_gone.get("ok") is False and c_gone.get("speed_kn") is None and c_gone.get("age_s") is None
              and c_gone.get("note") == "reading the stream where she was put down" and c_gone.get("source") == "sscofs"
              and c_gone.get("sampled_t") is None and c_gone.get("monitor_error") is None
              and c_landed is False and c_new and cu["n"] == n0 + 2,
              lambda: "at once %s, meanwhile %s kn, told %s, looks %d -> %d | elsewhere %s; landed ok=%s; new %s, %d -> %d"
              % (c_near, c_kept, c_told, l0, cu["looks"], (c_gone.get("ok"), c_gone.get("note")), c_landed, c_new, n0, cu["n"]))
    finally:
        PC._stop.set()
        PC._force.set()

    # ── 13l. A CHANGE OF BASE WITH NO LINK FORGETS WHERE SHE WAS (the review of b664da5) ─────────────────────────────
    # The water level's position for her is the last fix fed, and with no link up that is the old base's: the level read
    # there stood in /api/ports' reply and on every tab as "the nearest station's" at the new base. /api/ports now calls
    # forget_position (that wiring is tests/run_link_control.py 22h): nothing read, no surge, no failure, no tide chart,
    # until a fix lands, which reads at once; and a read IN FLIGHT at the old place is not kept when it lands - its
    # level, its surge or its failure. The poll is 30 s here, so a read inside a check is a fix's or a Refresh's own.
    lv = {"n": 0, "hold": None, "held": 0, "raise": False}

    def level_at(lat, lon, *_more):
        lv["n"] += 1
        gate = lv["hold"]
        if gate is not None:
            lv["held"] += 1
            gate.wait(5.0)                       # a read IN FLIGHT: it lands when the check lets it
        if lv["raise"]:
            raise OSError("CO-OPS did not answer")
        return {"ok": True, "offset_m": 0.42, "t": None, "station": "8410140", "lake": True, "at": [lat, lon]}

    real_fwl, real_surge, real_tides = A.fetch_water_level, A.surge_outlook, A.fetch_tide_series
    A.fetch_water_level = level_at
    A.surge_outlook = lambda res, pos=None: {"ok": True, "note": "surge read at %s" % (list(pos),)}
    A.fetch_tide_series = lambda lat, lon, *_m: {"ok": True, "at": [lat, lon]}

    class BaseWater(A.WaterLevel):
        POLL_S = 30.0

    BW = BaseWater()
    try:
        BW.update_position(*SIM_FIX)             # the old base: a fix, and a reading there
        read_old = until(lambda: (BW._last or {}).get("at") == list(SIM_FIX)
                         and "surge read at" in (BW.snapshot().get("surge") or {}).get("note", ""), 2.0)
        tide_old = BW.tide_series()
        lv["hold"] = _th.Event()                 # the next read at the old base waits in flight ...
        BW.refresh_now()
        flight1 = until(lambda: lv["held"] >= 1, 2.0)
        BW.forget_position()                     # /api/ports: the base changed, no link
        forgot, tide_forgot = BW.snapshot(), BW.tide_series()
        lv["hold"].set()                         # ... and lands after the change of base
        time.sleep(0.3)
        lv["hold"] = None
        landed, n_landed = BW.snapshot(), lv["n"]
        time.sleep(0.3)
        idle = lv["n"] == n_landed               # nothing more is read with no position
        BW.update_position(*NEXT_FIX)            # a fix at the new base: read at once (the poll is 30 s)
        read_new = until(lambda: (BW._last or {}).get("at") == list(NEXT_FIX)
                         and str(list(NEXT_FIX)) in (BW.snapshot().get("surge") or {}).get("note", ""), 2.0)
        tide_new = BW.tide_series()
        lv["raise"] = True                       # a read that FAILS at the new base: said, as any failure is
        BW.refresh_now()
        err_seen = until(lambda: BW.snapshot().get("monitor_error"), 2.0)
        err_said = BW.snapshot().get("monitor_error")
        lv["hold"] = _th.Event()                 # ... then one in flight when the base changes again, and it fails
        BW.refresh_now()
        flight2 = until(lambda: lv["held"] >= 2, 2.0)
        BW.forget_position()
        forgot2 = BW.snapshot()                  # the failure said before it goes with the rest ...
        lv["hold"].set()
        time.sleep(0.3)
        lv["hold"] = None
        failed_landed = BW.snapshot()            # ... and the one in flight is not said when it lands
        lv["raise"] = False
        BW.update_position(*NEXT_FIX)            # a fix again ...
        until(lambda: (BW._last or {}).get("at") == list(NEXT_FIX), 2.0)
        tide_in, tide_hold = [], _th.Event()

        def held_tides(lat, lon, *_m):
            tide_in.append((lat, lon))
            tide_hold.wait(5.0)                  # a tide chart IN FLIGHT: it lands when the check lets it
            return {"ok": True, "at": [lat, lon]}

        A.fetch_tide_series = held_tides
        t_tide = _th.Thread(target=BW.tide_series, kwargs={"force": True}, daemon=True)
        t_tide.start()
        tide_flight = until(lambda: len(tide_in) >= 1, 2.0)
        BW.forget_position()                     # ... the base changes while it is read ...
        tide_hold.set()
        t_tide.join(5.0)
        BW.update_position(*SIM_FIX)             # ... and a fix at the next base asks for the chart
        tide_next = BW.tide_series()
    finally:
        BW._stop.set()
        BW._force.set()
        A.fetch_water_level, A.surge_outlook, A.fetch_tide_series = real_fwl, real_surge, real_tides
    _f = lambda s: (s.get("source"), s.get("note"), s.get("offset_m"), s.get("fetched_at"), s.get("monitor_error"),  # noqa: E731
                    (s.get("surge") or {}).get("note"))
    GONE = ("none", "waiting for a GPS fix", None, None, None, "waiting for a tide station")
    check("13l. A CHANGE OF BASE WITH NO LINK FORGETS WHERE SHE WAS: the level read at the old base, its surge and its tide "
          "chart are gone - chart datum, 'waiting for a GPS fix' - a read in flight there is not kept when it lands, "
          "nothing more is read, and the next fix reads at once, at the new base",
          lambda: read_old and tide_old.get("at") == list(SIM_FIX) and flight1 and _f(forgot) == GONE
          and tide_forgot == {"ok": False, "note": "waiting for a GPS fix"} and _f(landed) == GONE and idle
          and read_new and tide_new.get("at") == list(NEXT_FIX),
          lambda: "read at the old base %s (tide %s) | forgotten %s, tide %s | the read in flight landed as %s, then idle %s "
          "| new fix: read %s, tide %s" % (read_old, tide_old.get("at"), _f(forgot), tide_forgot.get("note"), _f(landed),
                                           idle, read_new, tide_new.get("at")))
    check("13l2. ... and a read in flight that FAILS after the change of base is not said either: the failure said "
          "before it went with the rest",
          lambda: err_seen and "did not answer" in (err_said or "") and flight2 and _f(forgot2) == GONE
          and _f(failed_landed) == GONE,
          lambda: "failure said at the new base: %r | in flight %s | forgotten: %s | after it landed: %s"
          % (err_said, flight2, _f(forgot2), _f(failed_landed)))
    check("13l3. ... and a TIDE CHART read in flight when the base changes is not kept either: the next base's fix gets "
          "its own chart, not the one read for the place forgotten",
          lambda: tide_flight and tide_next.get("at") == list(SIM_FIX),
          lambda: "a chart in flight %s; the next base's chart read at %s" % (tide_flight, tide_next.get("at")))

    # ── 13m-13n. A REAL BOAT'S POSITION IS KEPT ACROSS A CHANGE OF BASE; A SIMULATOR'S IS NOT (the 2026-12-06 follow-ups) ─
    # On a real link that was up a port change forgot her position too, and chart datum was said until her next fix's
    # read landed - her water is where she is, whatever the base. A simulator restarted at the new base carried the old
    # base's level until its first fix's read landed there. The monitor now knows whose fix it holds (update_position's
    # `real`), /api/ports forgets only a simulator's - before a restart and again once the old simulator has stopped -
    # and every snapshot names the tab whose request last set or cleared the manual level (`manual_by`). 13m drives the
    # monitor; 13n the route itself, in-process, its engine, registry and disk stood in for.
    REAL_FIX, SIM_OLD = (41.48, -71.31), (38.79, -75.16)
    real_fwl, real_surge, real_tides = A.fetch_water_level, A.surge_outlook, A.fetch_tide_series
    A.fetch_water_level = lambda lat, lon, *_m: {"ok": True, "offset_m": 0.42, "t": None, "station": "8452660",
                                                 "at": [lat, lon]}
    A.surge_outlook = lambda res, pos=None: {"ok": True, "note": "surge read at %s" % (list(pos),)}
    A.fetch_tide_series = lambda lat, lon, *_m: {"ok": True, "at": [lat, lon]}

    class KeepWater(A.WaterLevel):
        POLL_S = 30.0

    KW = KeepWater()
    try:
        KW.update_position(*REAL_FIX, real=True)
        read_real = until(lambda: (KW._last or {}).get("at") == list(REAL_FIX), 2.0)
        kept = KW.forget_position(keep_real=True)
        after_real = (KW._pos, (KW._last or {}).get("at"), KW.snapshot().get("source"))
        KW.update_position(*SIM_OLD)                 # a simulator's fix after it: no longer hers to keep
        until(lambda: (KW._last or {}).get("at") == list(SIM_OLD), 2.0)
        gone = KW.forget_position(keep_real=True)
        after_sim = (KW._pos, KW.snapshot().get("source"), KW.snapshot().get("note"))
        KW.update_position(*REAL_FIX, real=True)
        until(lambda: (KW._last or {}).get("at") == list(REAL_FIX), 2.0)
        plain = KW.forget_position()                 # the default forgets whatever it holds
        after_plain = KW._pos
        KW.set_manual(1.25, by="aaaa1111")
        by_set = KW.snapshot().get("manual_by")
        cleared = KW.clear_manual(by="bbbb2222")
        by_clear = KW.snapshot().get("manual_by")
        KW.clear_manual(by="cccc3333")               # nothing to clear: the last change's tab stands
        by_nothing = KW.snapshot().get("manual_by")
        KW.set_manual(0.5, by="dddd4444")
        KW.set_manual(None, by="eeee5555")           # emptied in the Water m box
        by_empty = KW.snapshot().get("manual_by")
    finally:
        KW._stop.set()
        KW._force.set()
    check("13m. A REAL BOAT'S POSITION IS KEPT ACROSS A CHANGE OF BASE, with what was read there; a simulator's is "
          "forgotten - and a simulator's fix after a real one is a simulator's; and the snapshot names the tab whose "
          "request last set or cleared the manual level",
          lambda: read_real and kept is False and after_real == (REAL_FIX, list(REAL_FIX), "station")
          and gone is True and after_sim == (None, "none", "waiting for a GPS fix")
          and plain is True and after_plain is None
          and by_set == "aaaa1111" and cleared == 1.25 and by_clear == "bbbb2222" and by_nothing == "bbbb2222"
          and by_empty == "eeee5555",
          lambda: "real: read %s, kept %r -> %s | sim: forgotten %r -> %s | default: %r -> %s | by: set %s, cleared %s "
          "(%r), nothing to clear %s, emptied %s" % (read_real, kept, after_real, gone, after_sim, plain, after_plain,
                                                     by_set, by_clear, cleared, by_nothing, by_empty))

    # 13n. THE ROUTE: /api/ports, in-process (its engine, registry, disk and AIS stood in for). On a real link the position
    # a real boat reported is kept and still read; a simulator's last fix, held after its link went down, is forgotten;
    # with a simulator running it is forgotten before the restart - the frame the restart publishes says so - and again
    # once the old simulator has stopped, so a last old-base fix it fed while stopping is not kept; and the clearing
    # names the tab that asked.
    TAB = "abcdef12-3456-7890-abcd-ef1234567890"
    real_bits = {k: getattr(A, k) for k in ("ENGINE", "WATER", "PORTS", "save_ports", "apply_port", "log_port_record",
                                             "_rescope_ais_service")}

    class Eng:
        def __init__(self, mode):
            self.mode, self.cycled, self.pushes = mode, [], 0

        def state(self):
            return {"mode": self.mode, "armed": False, "run": "idle", "estop": False}

        def power_cycle(self, spawn, note, event=None):
            self.cycled.append(A.WATER._pos)            # what the restart's own frame would say of her position
            A.WATER.update_position(*SIM_OLD)           # the old simulator's last frame, handled as its link stops

        def _push_state(self):
            self.pushes += 1

    class Asker:                                        # the request: only its headers are read
        headers = {"X-ASV-Client": TAB}

    class Bare:                                         # ... a request that names no tab
        headers = {}

    def switch(mode, feed, real, to="p2"):
        A.PORTS = {"active": "p1", "ports": [{"id": "p1", "name": "One", "lat": 38.79, "lon": -75.16},
                                             {"id": "p2", "name": "Two", "lat": 40.60, "lon": -74.05}]}
        A.ENGINE = Eng(mode)
        A.WATER = KeepWater()
        try:
            A.WATER.update_position(*feed, real=real)
            until(lambda: (A.WATER._last or {}).get("at") == list(feed), 2.0)
            A.WATER.set_manual(0.5, by="other999")
            code, out = A.Handler._dispatch_post(Asker(), "/api/ports", {"id": to})
            w = out.get("water") or {}
            return {"code": code, "pos": A.WATER._pos, "source": w.get("source"), "note": w.get("note"),
                    "by": w.get("manual_by"), "cleared": out.get("water_cleared"), "cycled": A.ENGINE.cycled,
                    "pushes": A.ENGINE.pushes}
        finally:
            A.WATER._stop.set()
            A.WATER._force.set()

    try:
        A.save_ports = lambda: True
        A.apply_port = lambda: None
        A.log_port_record = lambda *a, **k: None
        A._rescope_ais_service = lambda *a, **k: None
        on_real = switch("tcp", REAL_FIX, True)
        sim_held = switch("tcp", SIM_OLD, False)
        on_sim = switch("sim", SIM_OLD, False)
        sim_same = switch("sim", SIM_OLD, False, to="p1")     # the port already in force: no change of base
        # ... and the Water m box's post names its tab too - and a request that sends none names none
        A.ENGINE, A.WATER = Eng("tcp"), KeepWater()
        try:
            wl_code, wl_out = A.Handler._dispatch_post(Asker(), "/api/waterlevel", {"manual_offset": 0.7})
            wl = (wl_code, (wl_out.get("water") or {}).get("manual_by"), A.ENGINE.pushes)
            _, wl_bare = A.Handler._dispatch_post(Bare(), "/api/waterlevel", {"manual_offset": ""})
            wl_bare = (wl_bare.get("water") or {}).get("manual_by", "absent")
        finally:
            A.WATER._stop.set()
            A.WATER._force.set()
    finally:
        for k, v in real_bits.items():
            setattr(A, k, v)
        A.fetch_water_level, A.surge_outlook, A.fetch_tide_series = real_fwl, real_surge, real_tides
    check("13n. /api/ports KEEPS a real boat's position and what was read there; forgets a simulator's held after its "
          "link went down; with a simulator running forgets it before the restart and AGAIN after it, so a last fix the "
          "old simulator fed is not kept - but a switch to the port already in force forgets nothing, a simulator "
          "running or not (22i's rule); and the clearing names the tab that asked - as the Water m box's post does",
          lambda: on_real["code"] == 200 and on_real["pos"] == REAL_FIX and on_real["source"] == "station"
          and on_real["pushes"] == 1 and on_real["cleared"] == 0.5 and on_real["by"] == TAB[:8]
          and sim_held["code"] == 200 and sim_held["pos"] is None and sim_held["source"] == "none"
          and sim_held["note"] == "waiting for a GPS fix" and sim_held["by"] == TAB[:8]
          and on_sim["code"] == 200 and on_sim["cycled"] == [None] and on_sim["pos"] is None
          and on_sim["source"] == "none" and on_sim["by"] == TAB[:8]
          and sim_same["code"] == 200 and sim_same["pos"] == SIM_OLD and sim_same["source"] == "manual"
          and sim_same["cleared"] is None and sim_same["by"] == "other999"
          and wl == (200, TAB[:8], 1) and wl_bare is None,
          lambda: "real link: %s | a simulator's fix held, no link: %s | simulator running: %s | the same port: %s | "
          "Water m: %s, none named: %r" % (on_real, sim_held, on_sim, sim_same, wl, wl_bare))

    # 13o. ... AND THE ENGINE SAYS WHOSE FIX IT IS: every frame's position goes to the monitor marked a real boat's on any
    # link but the simulator's. Driven: a simulator link's own frames, then the same frames with the engine's mode a
    # real link's (as RealVcu's would come), the monitor's network reads stood in for.
    real_fwl, real_surge, real_tides = A.fetch_water_level, A.surge_outlook, A.fetch_tide_series
    A.fetch_water_level = lambda lat, lon, *_m: {"ok": True, "offset_m": 0.42, "t": None, "station": "8452660"}
    A.surge_outlook = lambda res, pos=None: {"ok": True, "note": "surge"}
    A.fetch_tide_series = lambda lat, lon, *_m: {"ok": True}
    saved_water = A.WATER
    A.WATER = KeepWater()
    EO = A.Engine()
    try:
        EO.connect("sim", "", A.DEFAULT_VCU_PORT, "tcp")
        sim_fed = until(lambda: A.WATER._pos is not None, 10.0)
        sim_real = A.WATER._pos_real
        EO._mode = "tcp"
        real_fed = until(lambda: A.WATER._pos_real is True, 5.0)
    finally:
        EO._mode = "sim"
        EO.disconnect()
        A.WATER._stop.set()
        A.WATER._force.set()
        A.WATER = saved_water
        A.fetch_water_level, A.surge_outlook, A.fetch_tide_series = real_fwl, real_surge, real_tides
    check("13o. ... and the engine says whose fix it is: a simulator's frames feed the monitor a simulator's position, "
          "a real link's a real boat's",
          lambda: sim_fed and sim_real is False and real_fed,
          lambda: "simulator: fed %s, real %r | real link: real %s" % (sim_fed, sim_real, real_fed))
finally:
    sys.stderr = real_err

print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails else ("\nall checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
