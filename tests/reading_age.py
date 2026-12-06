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
finally:
    sys.stderr = real_err

print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails else ("\nall checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
