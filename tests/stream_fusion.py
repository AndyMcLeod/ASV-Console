"""tests/stream_fusion.py - the tidal stream fused from NOAA's station predictions and a gridded model.

Andy, 2026-10-07: "move forward with implementation as you suggest. The bottom line goal is to simulate wind/wave/current
effects on the passage of a given ASV through the water." His Little Bay session ran with NO stream - the Piscataqua's
model is unreadable here and has no water from the Memorial Bridge up - while NOAA predicted 3.8 kn of flood and 4.0 kn
of ebb at the General Sullivan Bridge. stream_fusion.py adds NOAA's predictions, a PacIOOS model where one covers the
port, a calibration of the model to the stations and a blend by distance; the console's current monitor serves it at
any position and the simulator asks for it every tick at her own.

What this suite holds, all OFFLINE (every fetch is injected; caches go to a temp folder, never charts/ or ofs_cache/):
  * a station's signed speed becomes a vector on ITS OWN flood or ebb axis (they are not opposite);
  * a 6-minute series is linear; an EVENT series (subordinate stations: max / slack only) follows the tide's shape -
    a quarter sine from slack, a quarter cosine to slack, a half cosine strength to strength - which measured against
    four harmonic stations' full series is 3-6x closer than linear (0.24-0.29 kn RMS against 0.69-0.88 on the
    Piscataqua);
  * times asked in GMT are read as UTC with no local-zone or daylight-saving edge;
  * one station per location, at its SHALLOWEST bin; weak-and-variable stations left out;
  * inverse-distance weighting of the nearest few within reach; nothing past reach - None, never zero;
  * a model window is bilinear over WATER nodes only, and an all-land cell is None;
  * the calibration recovers a known gain and lag, and refuses a fit that is not one;
  * the fusion blends by distance, applies the calibration, and says what it was built from;
  * (2026-10-09) a model the stations within reach REJECT, with none fitting it, is left out wherever a station reads -
    and the reading says why - while past the stations' reach it still fills in (GOMOFS at New Castle: about a tenth
    of the predicted strength at the 7 stations where it has water, no gain the calibration accepts, none accepted);
  * the station cache works OFFLINE once filled, and a failed refresh keeps what it has;
  * (the review of 2026-11-29) a cached table or station list that is JSON in the wrong shape is no copy, and is
    fetched again (22, 22b). PROVEN BY MUTATION: both fail on 1f63658 - a TypeError out of ensure(), and "no station within reach";
  * (the same review) a model window clipped at its model's own edge holds her there: fetched once, no frame waking
    the thread (12c). PROVEN BY MUTATION: on 1f63658, 5 fetches in 5 passes and 20 of 20 frames woke it;
  * the console's monitor: with no other layer its reading IS the OFS reading, unchanged; with stations it is the
    fusion; `field_at` varies with position and never raises; and the simulator is set by the stream at HER OWN
    position, every tick;
  * (2026-11-30, Andy at Pago Pago: "fix it") a model window or a station list that could not be read is asked again
    after 1, 2, 4 and 8 min, then every POLL_S, and a read that works starts the waits over; the note names what
    failed - the cause a URLError wraps, an HTTP status - and when it is asked again (23-23c). PROVEN BY MUTATION: on a374416 the
    wait was POLL_S after every failure and the note said "(URLError)";
  * (2027-01-02) what a source holds that is no current is no value: a station's sample that is not a number or is
    faster than any water runs leaves the stretch either side of it without a value, in a 6-minute series and between
    events, and is never bridged; a flood or ebb direction that is not a number is no direction, and that station
    neither fits nor rejects the model; and a node of a model window that holds no current is passed over as land is
    (24-24e).

    python tests/stream_fusion.py      # exit 0 = pass, 1 = fail   (stdlib only, no network)
"""
import calendar
import importlib.util as _ilu
import json
import re
import math
import os
import pathlib
import shutil
import sys
import tempfile
import time

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)

fails = 0
ran = 0
TMP = None                                 # the suite's temp folder, once made - removed on a crash too (state_dir.py 1b)


def _crash_report(t, e, tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (t.__name__, e))
    print("".join(traceback.format_exception(t, e, tb))[-900:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    sys.stdout.flush()
    if TMP:                                # os._exit skips the rmtree at the end
        shutil.rmtree(TMP, ignore_errors=True)
    os._exit(1)


sys.excepthook = _crash_report


def check(name, cond, detail=""):
    global fails, ran
    ran += 1
    try:
        ok = bool(cond() if callable(cond) else cond)
    except Exception as e:                       # a check that throws is a FAILED check, named, not a crash
        ok, detail = False, "%s - THREW %s: %s" % (detail if not callable(detail) else "", type(e).__name__, e)
    if callable(detail):
        try:
            detail = detail()
        except Exception as e:
            detail = "detail THREW %s" % e
    print(("  ok   " if ok else "  FAIL ") + name + ("   [" + str(detail) + "]" if detail else ""))
    if not ok:
        fails += 1


_s = _ilu.spec_from_file_location("stream_fusion_under_test", os.path.join(APP, "stream_fusion.py"))
SF = _ilu.module_from_spec(_s)
_s.loader.exec_module(SF)

TMP = tempfile.mkdtemp(prefix="asv_stream_fusion_")
KN = SF.KN
T0 = calendar.timegm((2026, 10, 7, 0, 0, 0))


def table(sid, lat, lon, flood, ebb, ts, v, name=None):
    return SF.StationTable(sid, 1, name or sid, lat, lon, 3.0, "H", flood, ebb, ts, v)


def sine_table(sid, lat, lon, flood, ebb, amp, period_s=12.42 * 3600, phase_s=0.0, hours=48, step=360):
    ts = [T0 + k * step for k in range(int(hours * 3600 / step) + 1)]
    return table(sid, lat, lon, flood, ebb, ts, [amp * math.sin(2 * math.pi * (t - T0 - phase_s) / period_s) for t in ts])


# ── 1. THE AXIS ───────────────────────────────────────────────────────────────────────
e = SF.axis_vector(2.0, 90.0, 270.0)
w = SF.axis_vector(-1.0, 342.0, 194.0)
check("1. a signed speed is a vector on the station's OWN axis: +2 kn flood toward 090 is 1.03 m/s east; -1 kn ebb "
      "goes toward the EBB direction (194 at the harbor entrance, not the flood's reciprocal 162); None stays None",
      lambda: abs(e[0] - 2 * KN) < 1e-9 and abs(e[1]) < 1e-9
      and abs(SF.speed_set(*w)[1] - 194.0) < 1e-6 and abs(SF.speed_set(*w)[0] - 1.0) < 1e-9
      and SF.axis_vector(None, 0, 180) is None,
      lambda: "flood %s, ebb set %.1f" % (e, SF.speed_set(*w)[1]))

# ── 2-3. THE TABLE: a 6-minute series is linear; an EVENT series follows the tide's shape ───────────────────────────
lin = table("L", 0, 0, 0, 180, [T0, T0 + 360], [1.0, 2.0])
check("2. a 6-minute series is linear between samples, and None outside it - never the nearest value carried on",
      lambda: abs(lin.major_at(T0 + 180) - 1.5) < 1e-9 and lin.major_at(T0 - 1) is None and lin.major_at(T0 + 361) is None,
      lambda: "mid %s" % lin.major_at(T0 + 180))
H = 3 * 3600
ev = table("E", 0, 0, 0, 180, [T0, T0 + H, T0 + 2 * H, T0 + 3 * H, T0 + 4 * H], [0.0, 3.0, 0.0, -2.0, 1.0])
q1, q2, h3 = ev.major_at(T0 + H / 2), ev.major_at(T0 + 1.5 * H), ev.major_at(T0 + 3.5 * H)
check("3. between EVENTS the curve is the tide's: slack to strength a quarter SINE (half way = 0.71 x 3.0 = 2.12, where "
      "linear says 1.5), strength to slack a quarter COSINE (2.12), strength to strength a half cosine (half way = the "
      "mean, -0.5)",
      lambda: abs(q1 - 3 * math.sin(math.pi / 4)) < 1e-9 and abs(q2 - 3 * math.cos(math.pi / 4)) < 1e-9
      and abs(h3 - (-0.5)) < 1e-9 and abs(ev.major_at(T0 + H) - 3.0) < 1e-9,
      lambda: "slack->max %.3f, max->slack %.3f, max->max %.3f" % (q1, q2, h3))

# ── 4. PARSING A CO-OPS REPLY ────────────────────────────────────────────────────────────
payload = {"current_predictions": {"units": "feet, knots", "cp": [
    {"Time": "2026-10-07 00:06", "Velocity_Major": 3.6, "meanFloodDir": 238, "meanEbbDir": 78, "Bin": "8"},
    {"Time": "2026-10-07 00:00", "Velocity_Major": 3.77, "meanFloodDir": 238, "meanEbbDir": 78, "Bin": "8"},
    {"Time": "2026-10-07 00:00", "Velocity_Major": 9.9},
    {"Time": "garbage", "Velocity_Major": 1.0}]}}
tab = SF.parse_coops_series(payload, {"id": "PIR0710", "bin": 8, "name": "General Sullivan Bridge", "lat": 43.11785,
                                      "lon": -70.82608})
check("4. a CO-OPS reply asked in GMT is read as UTC exactly (2026-10-07 00:00 GMT = %d), sorted, the first of a "
      "duplicated time kept, a malformed row skipped, the flood and ebb directions carried; an empty reply is None" % T0,
      lambda: tab is not None and tab.ts == [T0, T0 + 360] and tab.v == [3.77, 3.6]
      and tab.flood_deg == 238 and tab.ebb_deg == 78
      and SF.parse_coops_series({"error": {"message": "No Predictions data was found"}}, {"id": "X", "lat": 0, "lon": 0}) is None,
      lambda: "ts %s v %s" % (tab and tab.ts, tab and tab.v))

# ── 5. PICKING STATIONS ──────────────────────────────────────────────────────────────────
rows = [{"id": "PIR0710", "lat": 43.11785, "lng": -70.82608, "currbin": 1, "depth": 15.0, "type": "H", "name": "GSB"},
        {"id": "PIR0710", "lat": 43.11785, "lng": -70.82608, "currbin": 8, "depth": 3.0, "type": "H", "name": "GSB"},
        {"id": "PIR0710", "lat": 43.11785, "lng": -70.82608, "currbin": 5, "depth": 8.0, "type": "H", "name": "GSB"},
        {"id": "ACT0801", "lat": 43.1100, "lng": -70.8600, "currbin": 2, "depth": None, "type": "S", "name": "Goat"},
        {"id": "ACT0801", "lat": 43.1100, "lng": -70.8600, "currbin": 1, "depth": 15.0, "type": "S", "name": "Goat"},
        {"id": "WKV01", "lat": 43.1150, "lng": -70.8300, "currbin": 1, "depth": 5.0, "type": "W", "name": "weak"},
        {"id": "FAR01", "lat": 44.5000, "lng": -70.8300, "currbin": 1, "depth": 5.0, "type": "H", "name": "far"}]
picks = SF.pick_stations(rows, 43.118, -70.827)
check("5. one entry per LOCATION at its SHALLOWEST bin (GSB bin 8 at 3 ft, not bin 1 at 15); a known depth beats an "
      "unknown one; weak-and-variable stations and stations past the radius left out; nearest first",
      lambda: [p["id"] for p in picks] == ["PIR0710", "ACT0801"] and picks[0]["bin"] == 8 and picks[1]["bin"] == 1,
      lambda: [(p["id"], p["bin"], round(p["dist_m"])) for p in picks])

# ── 6. THE STATION LAYER: inverse distance, reach, and None past it ─────────────────────
A = table("A", 43.10, -70.80, 90.0, 270.0, [T0, T0 + 3600], [2.0, 2.0])
B = table("B", 43.10, -70.79, 0.0, 180.0, [T0, T0 + 3600], [1.0, 1.0])
on_a = SF.stations_field([A, B], 43.10, -70.80, T0 + 60)
mid = SF.stations_field([A, B], 43.10, -70.795, T0 + 60)
far = SF.stations_field([A, B], 43.20, -70.80, T0 + 60)
late = SF.stations_field([A, B], 43.10, -70.80, T0 + 7200)
check("6. a boat on a station takes that station (weight over 0.99); half way between two the vectors are averaged "
      "evenly; past STATION_REACH_M, or at a time no table covers, the layer is None - not a zero",
      lambda: on_a["used"][0][3] > 0.99 and abs(SF.speed_set(on_a["u"], on_a["v"])[0] - 2.0) < 0.02
      and on_a["used"][0][4] == 1      # the BIN rides last - the Current window's page needs it (2026-10-09)
      and abs(mid["used"][0][3] - 0.5) < 0.01 and far is None and late is None,
      lambda: "on A %.2f kn w %.3f; mid weights %s; far %s; late %s" % (
          SF.speed_set(on_a["u"], on_a["v"])[0], on_a["used"][0][3], [u[3] for u in mid["used"]], far, late))

# ── 7. A MODEL WINDOW ────────────────────────────────────────────────────────────────────
# 4 x 4 nodes, water only in the 2 x 2 corner at the lowest lat / lon (in a 3 x 3 grid every cell touches the center
# node, so no cell there is all land - the first fixture's mistake, caught by this check)
lats, lons, ts = [21.29, 21.30, 21.31, 21.32], [-157.88, -157.87, -157.86, -157.85], [T0, T0 + 3600]
U = [[[(s if (y < 2 and x < 2) else None) for x in range(4)] for y in range(4)] for s in (0.2, 0.4)]
V = [[[(0.0 if (y < 2 and x < 2) else None) for x in range(4)] for y in range(4)] for _ in (0, 1)]
P = SF.GridPatch(lats, lons, ts, U, V, label="test", key="t")
edge = P.at(21.295, -157.865, T0 + 1800)          # a cell with two water nodes and two land
land = P.at(21.315, -157.855, T0)                 # a cell of land
check("7. a model window is bilinear over WATER nodes only (a cell half land reads its water, 0.3 m/s half way in "
      "time), an all-land cell is None, and outside the window in space or time is None",
      lambda: edge is not None and abs(edge[0] - 0.3) < 1e-9 and land is None
      and P.at(21.0, -157.87, T0) is None and P.at(21.295, -157.875, T0 + 99999) is None,
      lambda: "edge %s land %s" % (edge, land))


# ── 8. CALIBRATION ──────────────────────────────────────────────────────────────────────
st = sine_table("S", 43.10, -70.80, 45.0, 225.0, 2.0)
ax = math.radians(45.0)
LAG = 1800


def model_weak_late(lat, lon, t):
    """The station's own tide at HALF strength, arriving LAG later - so gain 2 and lag +LAG put it right."""
    p = st.major_at(t - LAG)
    if p is None:
        return None
    s = 0.5 * p * KN
    return s * math.sin(ax), s * math.cos(ax)


cal = SF.calibrate(model_weak_late, st, T0 + 3 * 3600, T0 + 30 * 3600)
noise = SF.calibrate(lambda la, lo, t: (0.3 * math.sin(t / 777.0), 0.3 * math.cos(t / 913.0)), st, T0 + 3 * 3600, T0 + 30 * 3600)
dry = SF.calibrate(lambda la, lo, t: None, st, T0 + 3 * 3600, T0 + 30 * 3600)
check("8. the calibration recovers a known gain (2.0) and lag (+30 min) along the station's axis; a model uncorrelated "
      "with the tide, or with no water at the station, gives NO calibration rather than a wild one",
      lambda: cal is not None and abs(cal["gain"] - 2.0) < 0.05 and cal["lag_s"] == LAG and cal["rms_kn"] < 0.05
      and cal["rms_raw_kn"] > 0.5 and noise is None and dry is None,
      lambda: "fit %s; noise %s; dry %s" % (cal, noise, dry))
two = {"a": {"lat": 43.10, "lon": -70.80, "gain": 2.0, "lag_s": 0}, "b": {"lat": 43.10, "lon": -70.70, "gain": 1.0, "lag_s": 600}}
ga = SF.calibration_at(two, 43.10, -70.80)
gm = SF.calibration_at(two, 43.10, -70.75)
gfar = SF.calibration_at(two, 44.5, -70.75)
check("8b. at a position the calibration is the stations' within reach, weighted by inverse distance squared: at a "
      "station its own; half way between two, their mean; out of reach of every one, gain 1 and lag 0",
      lambda: abs(ga[0] - 2.0) < 0.01 and abs(gm[0] - 1.5) < 1e-6 and abs(gm[1] - 300) < 1e-6 and gfar == (1.0, 0, 0),
      lambda: "at a %s; mid %s; far %s" % (ga, gm, gfar))

# ── 8c. THE STATIONS THAT REJECT THE MODEL (2026-10-09) ─────────────────────────────────────
# One model, three stations: the station's own tide at S, noise at N, no water at D.
stN = sine_table("N", 43.15, -70.80, 45.0, 225.0, 2.0)
stD = sine_table("D", 43.20, -70.80, 45.0, 225.0, 2.0)


def model_mixed(lat, lon, t):
    if lat < 43.12:
        return model_weak_late(lat, lon, t)
    if lat < 43.17:
        return (0.3 * math.sin(t / 777.0), 0.3 * math.cos(t / 913.0))
    return None


rej = {}
acc = SF.calibrate_all(model_mixed, [st, stN, stD], T0 + 3 * 3600, T0 + 30 * 3600, rejected=rej)
check("8c. calibrate_all also names the stations that REJECT the model - it has water there and was fitted, and the fit "
      "is not a fit - with their r and where they are; a station where the model has no water is neither; the "
      "accepted ones are exactly as before",
      lambda: set(acc) == {"S"} and set(rej) == {"N"} and rej["N"]["r"] < SF.CAL_MIN_R and rej["N"]["lat"] == 43.15
      and acc["S"]["gain"] == cal["gain"] and acc["S"]["lag_s"] == cal["lag_s"]
      and SF.calibrate_all(model_mixed, [st, stN, stD], T0 + 3 * 3600, T0 + 30 * 3600) == acc,
      lambda: "accepted %s; rejected %s" % (sorted(acc), rej))

# ── 9. THE FUSION ───────────────────────────────────────────────────────────────────────
S1 = table("S1", 43.10, -70.80, 90.0, 270.0, [T0, T0 + 7200], [2.0, 2.0])       # 2 kn east at the station


def model_north(lat, lon, t):
    return (0.0, 1.0 * KN)                                                        # 1 kn north everywhere


f_on = SF.fuse(43.10, -70.80, T0 + 60, [S1], model_north, {}, "testofs")
f_1k = SF.fuse(43.10, -70.80 + 1000 / (111320 * math.cos(math.radians(43.1))), T0 + 60, [S1], model_north, {}, "testofs")
f_far = SF.fuse(43.20, -70.80, T0 + 60, [S1], model_north, {}, "testofs")
f_none = SF.fuse(43.20, -70.80, T0 + 60, [S1], None, {}, None)
w1 = math.exp(-1.0)
check("9. the fusion blends by distance to the nearest station: ON a station it is the station (2 kn east); 1 km off "
      "the station weighs exp(-1) = 0.37 against the model; past reach it is the model; with neither layer, None",
      lambda: abs(f_on["speed_kn"] - 2.0) < 0.15 and abs(f_on["set_deg"] - 90) < 5
      and abs(f_1k["w_stations"] - w1) < 0.01 and abs(f_1k["u"] - w1 * 2 * KN) < 0.01 and abs(f_1k["v"] - (1 - w1) * KN) < 0.01
      and f_far["source"].startswith("testofs") and abs(f_far["set_deg"] - 0) < 1e-6 and f_none is None
      and "NOAA predictions" in f_on["source"] and "+" in f_1k["source"],
      lambda: "on %.2f kn @ %.0f (%s); 1 km w %.3f (%s); far %s; none %s" % (
          f_on["speed_kn"], f_on["set_deg"], f_on["source"], f_1k["w_stations"], f_1k["source"], f_far["source"], f_none))
cals = {"S1": {"lat": 43.10, "lon": -70.80, "gain": 2.0, "lag_s": 600}}
seen = []


def model_rec(lat, lon, t):
    seen.append(t)
    return (0.0, 1.0 * KN)


# ── 9c. A MODEL THE STATIONS HERE REJECT IS LEFT OUT WHERE THEY CAN READ (Andy, 2026-10-09: "do option 1") ─────────
LON_1K = -70.80 + 1000 / (111320 * math.cos(math.radians(43.1)))
REJ = {"S1": {"lat": 43.10, "lon": -70.80, "r": 0.12, "gain": 4.0, "n": 50, "name": "S1"}}
r_on = SF.fuse(43.10, -70.80, T0 + 60, [S1], model_north, {}, "testofs", rejected=REJ)
r_1k = SF.fuse(43.10, LON_1K, T0 + 60, [S1], model_north, {}, "testofs", rejected=REJ)
r_far = SF.fuse(43.20, -70.80, T0 + 60, [S1], model_north, {}, "testofs", rejected=REJ)     # 11 km: past the stations
r_acc = SF.fuse(43.10, LON_1K, T0 + 60, [S1], model_north, {"A": {"lat": 43.10, "lon": -70.79, "gain": 1.0, "lag_s": 0}},
                "testofs", rejected=REJ)
r_out = SF.fuse(43.10, LON_1K, T0 + 60, [S1], model_north, {}, "testofs", rejected={"X": dict(REJ["S1"], lat=43.40)})
r_gain = SF.fuse(43.10, LON_1K, T0 + 60, [S1], model_north, {}, "testofs", rejected={"S1": dict(REJ["S1"], r=0.9)})
check("9c. where a station within reach REJECTS the model and none fits it, the station reading stands alone - on the "
      "station and 1 km off it, 2 kn east, the model's weight 0 - and says why; past the stations' reach the model still "
      "fills in; a station that FITS it within reach, or a rejection out of reach, blends exactly as before",
      lambda: r_on["model"] is None and r_on["w_stations"] == 1.0 and abs(r_on["speed_kn"] - 2.0) < 1e-6
      and r_1k["model"] is None and r_1k["w_stations"] == 1.0 and abs(r_1k["set_deg"] - 90) < 1e-6
      and r_1k["source"] == "NOAA predictions"
      and r_1k["model_left_out"] == ("testofs left out here - the 1 NOAA station within 15 km where it has water "
                                     "rejects its fit (best r 0.12, 0.6 needed)")
      and "no fit with a gain of 0.4 to 2.5" in r_gain["model_left_out"]
      and r_far["model"] is not None and abs(r_far["set_deg"]) < 1e-6 and r_far["model_left_out"] is None
      and r_acc["model"] is not None and abs(r_acc["w_stations"] - w1) < 0.01 and r_acc["model_left_out"] is None
      and abs(r_out["u"] - f_1k["u"]) < 1e-12 and abs(r_out["v"] - f_1k["v"]) < 1e-12 and r_out["model_left_out"] is None
      and f_1k["model_left_out"] is None,
      lambda: "on %s; 1 km %r w %s; far %s; fitted %s; out of reach w %s; gain case %r" % (
          r_on["source"], r_1k["model_left_out"], r_1k["w_stations"], r_far["source"], r_acc["source"],
          r_out["w_stations"], r_gain["model_left_out"]))

f_cal = SF.fuse(43.20, -70.80, T0 + 60, [], model_rec, cals, "testofs")
check("9b. the model is applied with the calibration at the boat: gain 2 doubles it (2 kn north) and the lag shifts the "
      "time it is read at (+600 s), and the source says it was calibrated",
      lambda: abs(f_cal["speed_kn"] - 2.0) < 1e-6 and seen and abs(seen[-1] - (T0 + 660)) < 1e-6
      and "calibrated" in f_cal["source"],
      lambda: "%.2f kn, read at +%s s, %s" % (f_cal["speed_kn"], seen and seen[-1] - T0, f_cal["source"]))

# ── 10. THE STATION CACHE: filled once, then OFFLINE ──────────────────────────────────────
calls = {"meta": 0, "data": 0}
NOW = time.time()


def fake_fetch(url):
    if "mdapi" in url:
        calls["meta"] += 1
        return {"stations": rows}
    calls["data"] += 1
    t0 = int(NOW // 360) * 360 - 86400
    cp = []
    for k in range(0, 8 * 240 + 1):
        tt = t0 + k * 360
        cp.append({"Time": time.strftime("%Y-%m-%d %H:%M", time.gmtime(tt)),
                   "Velocity_Major": round(2.0 * math.sin(2 * math.pi * tt / 44712.0), 3),
                   "meanFloodDir": 238, "meanEbbDir": 78})
    return {"current_predictions": {"cp": cp}}


def dead_fetch(url):
    raise OSError("no network")


cache = os.path.join(TMP, "cache")
sp = SF.StationPredictions(cache, fetch=fake_fetch)
n1 = sp.ensure(43.118, -70.827)
got1 = len(sp.tables())
sp2 = SF.StationPredictions(cache, fetch=dead_fetch)
n2 = sp2.ensure(43.118, -70.827)
got2 = len(sp2.tables())
v_now = SF.stations_field(sp2.tables(), 43.11785, -70.82608, NOW)
sp3 = SF.StationPredictions(os.path.join(TMP, "empty"), fetch=dead_fetch)
n3 = sp3.ensure(43.118, -70.827)
check("10. the station tables are fetched once and kept on disk: a second console with NO network reads them from the "
      "cache and gives a value now; with no network and no cache it SAYS so, and holds no table",
      lambda: n1 is None and got1 == 2 and calls["meta"] == 1 and calls["data"] == 2
      and got2 == 2 and v_now is not None and len(sp3.tables()) == 0 and n3 and "unreachable" in n3,
      lambda: "first %s (%d tables, %s); offline %s (%d tables, value %s); empty %r" % (
          n1, got1, calls, n2, got2, v_now and round(SF.speed_set(v_now["u"], v_now["v"])[0], 2), n3))
calls2 = {"n": 0}


def counting_fetch(url):
    calls2["n"] += 1
    return fake_fetch(url)


sp4 = SF.StationPredictions(cache, fetch=counting_fetch)
sp4.ensure(43.118, -70.827)
check("10b. a table that still reaches two days ahead is NOT fetched again (the station list is read from its own "
      "cache too) - a console moving inside its 25 km asks NOAA for nothing",
      lambda: calls2["n"] == 0 and len(sp4.tables()) == 2, lambda: "fetches %d" % calls2["n"])

# ── 11. A PACIOOS WINDOW FROM ITS REPLY ───────────────────────────────────────────────────
reply = {"table": {"columnNames": ["time", "depth", "latitude", "longitude", "u", "v"], "rows": [
    ["2026-10-07T15:00:00Z", 0.25, 21.30, -157.87, -0.045, 0.038],
    ["2026-10-07T15:00:00Z", 0.25, 21.30, -157.86, None, None],
    ["2026-10-07T15:00:00Z", 0.25, 21.31, -157.87, -0.05, 0.04],
    ["2026-10-07T15:00:00Z", 0.25, 21.31, -157.86, -0.05, 0.04],
    ["2026-10-07T18:00:00Z", 0.25, 21.30, -157.87, 0.0, 0.1],
    ["2026-10-07T18:00:00Z", 0.25, 21.30, -157.86, None, None],
    ["2026-10-07T18:00:00Z", 0.25, 21.31, -157.87, 0.0, 0.1],
    ["2026-10-07T18:00:00Z", 0.25, 21.31, -157.86, 0.0, 0.1]]}}
asked = []
model = SF.erddap_model_for(21.3065, -157.8694)
patch = SF.fetch_erddap_patch(model, 21.305, -157.865, T0, T0 + 86400, fetch=lambda u: (asked.append(u), reply)[1])
check("11. Honolulu is served by the Oahu South Shore model (the smallest domain that covers it); its reply becomes a "
      "window - land as None, times as UTC epochs - and the request names the surface level and both components",
      lambda: model["key"] == "pacioos_oahu_south" and patch.times == [T0 + 15 * 3600, T0 + 18 * 3600]
      and patch.u[0][0][1] is None and abs(patch.u[0][0][0] + 0.045) < 1e-12
      and "roms_hiomsg.json?u" in asked[0] and "(0.25)" in asked[0] and ",v" in asked[0]
      and SF.erddap_model_for(43.07, -70.71) is None,
      lambda: "model %s, times %s, url %s" % (model and model["key"], patch.times, asked and asked[0][:110]))

# ── 12. THE SOURCES OBJECT, driven directly (no thread) ───────────────────────────────────
srcs = SF.StreamSources(os.path.join(TMP, "src"), fetch=fake_fetch, start=False)
srcs.run_once(43.118, -70.827, now=NOW)
k1 = srcs._cal_key
c1 = srcs.cals()
srcs.run_once(43.118, -70.827, now=NOW)
check("12. the sources hold the tables round the boat, no model window outside the PacIOOS domains, and with no model "
      "no calibration; a second pass with nothing changed does not recalibrate",
      lambda: len(srcs.tables()) == 2 and srcs.patch() is None and c1 == {} and srcs._cal_key == k1
      and srcs.status()["stations"] == 2,
      lambda: "status %s" % srcs.status())
srcs2 = SF.StreamSources(os.path.join(TMP, "src"), fetch=fake_fetch, start=False, model_provider=lambda: (
    (lambda la, lo, t: (0.3 * math.sin(t / 777.0), 0.3 * math.cos(t / 913.0))), "noiseofs", ("ofs", "noiseofs", "t1")))
srcs2.run_once(43.118, -70.827, now=NOW)
check("12b. a model both stations reject: the sources hold the two rejections beside no calibration, for the fusion to "
      "read, and the status counts them",
      lambda: srcs2.cals() == {} and sorted(srcs2.rejected()) == sorted(t.id for t in srcs2.tables())
      and len(srcs2.rejected()) == 2 and srcs2.status()["rejected"] == 2,
      lambda: "rejected %s; status %s" % (srcs2.rejected(), srcs2.status()))

# 12c. A BOAT NEAR HER MODEL'S OWN EDGE (the review of 2026-11-29): the window is clipped to the model, so it can never
# hold two cells of margin on that side - and it was fetched again on every pass, the thread woken by every frame.
import urllib.parse                                   # noqa: E402
STEP12 = 0.001
OAHU = SF.ERDDAP_MODELS[0]
grids12 = []


def grid_fetch(url):
    if "griddap" not in url:
        return {"stations": []}                       # no CO-OPS station: the model window alone
    grids12.append(url)
    q = urllib.parse.unquote(url.split("?", 1)[1])
    (t0s, _t1s), (la0, la1), (lo0, lo1) = re.findall(r"\[\(([^)]*)\):\(([^)]*)\)\]", q)[:3]
    t0 = calendar.timegm(time.strptime(t0s, "%Y-%m-%dT%H:%M:%SZ"))
    axis = lambda lo, hi, a, b: [lo + k * STEP12 for k in range(int((hi - lo) / STEP12) + 1)
                                 if float(a) - 1e-9 <= lo + k * STEP12 <= float(b) + 1e-9]
    lats, lons = axis(OAHU["lat"][0], OAHU["lat"][1], la0, la1), axis(OAHU["lon"][0], OAHU["lon"][1], lo0, lo1)
    rows = [[time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t0 + h * 3600)), 0.25, y, x, 0.3, 0.1]
            for h in range(25) for y in lats for x in lons]
    return {"table": {"columnNames": ["time", "depth", "latitude", "longitude", "u", "v"], "rows": rows}}


edge12 = {}
for label12, lat12 in (("mid", 21.28), ("edge", OAHU["lat"][1] - 0.0008)):     # 1 cell inside the north edge
    del grids12[:]
    s12 = SF.StreamSources(os.path.join(TMP, "edge12_" + label12), fetch=grid_fetch, start=False)
    t12 = time.time()
    for _ in range(5):                                # five passes of the sources thread, a minute apart
        s12.run_once(lat12, -157.90, t12)
        t12 += 60
    s12.update_position(lat12, -157.90)              # her first frame wakes it, as any first frame does
    s12._force.clear()
    woke12 = 0
    for _ in range(20):                               # twenty frames, she does not move
        s12.update_position(lat12, -157.90)
        woke12 += s12._force.is_set()
        s12._force.clear()
    edge12[label12] = (len(grids12), woke12, s12.patch() is not None)
check("12c. A WINDOW CLIPPED AT ITS MODEL'S OWN EDGE HOLDS HER there: one cell inside the Oahu model's north edge, the "
      "window is fetched once in five passes and no frame wakes the thread, as mid-model (was: fetched every pass, "
      "woken by every frame - the margin asked for lies past the model)",
      lambda: edge12["mid"] == (1, 0, True) and edge12["edge"] == (1, 0, True),
      lambda: "(fetched in 5 passes, frames that woke it of 20, window held): %s" % edge12)

# ── 13-15. THE CONSOLE: the monitor and the simulator ─────────────────────────────────────
_spec = _ilu.spec_from_file_location("console_for_stream_fusion", os.path.join(APP, "asv_console.py"))
C = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(C)
# ⚠ THE FORECAST FOLDER IS THIS SUITE'S OWN, AND EMPTY. Left at ofs_cache/, a monitor driven here found the forecast
# the operator's own console had cached: 20's server was down and the readout, rightly, read a cycle held - so the
# suite failed for as long as one covered the hour, and passed in a fresh clone (it stopped a commit, 2026-12-14).
# And a cycle the monitor cannot read it renames .unreadable (_set_aside) - the operator's own file.
OFS_DIR = os.path.join(TMP, "ofs_cache")
os.makedirs(OFS_DIR)
C.currents.CACHE = pathlib.Path(OFS_DIR)


class _Cur:
    """Stands in for currents.Currents: 1 kn north everywhere, a live frame."""
    tag = "testofs_t00z"
    import datetime as _dt
    start = _dt.datetime(2026, 10, 7, 0, 0, tzinfo=_dt.timezone.utc)
    end = _dt.datetime(2026, 10, 9, 6, 0, tzinfo=_dt.timezone.utc)

    def at_best(self, lat, lon, when):
        return (1.0, 0.0, 0.0, 1.0 * KN), 0.0


mon = C.CurrentsMonitor.__new__(C.CurrentsMonitor)          # no threads, no network
mon._ofs, mon._tag, mon._cur = "testofs", "testofs_t00z", _Cur()
bare = mon._sample(43.10, -70.80)                           # no _sources at all: exactly the OFS reading
mon._sources = SF.StreamSources(os.path.join(TMP, "mon"), fetch=dead_fetch, start=False)
alone = mon._sample(43.10, -70.80)                          # sources, but no station and no calibration here
ofs_only = mon._ofs_sample(43.10, -70.80)
check("13. with no station in reach, no PacIOOS window and no calibration, the monitor's reading IS the OFS reading - "
      "field for field, as before this change",
      lambda: alone == ofs_only and bare == ofs_only and alone["ok"] and alone["source"] == "testofs",
      lambda: "reading %s" % json.dumps(alone)[:160])
NOWT = time.time()
mon._sources.stations._tables = (table("GSB", 43.11785, -70.82608, 238.0, 78.0, [NOWT - 3600, NOWT + 3600], [3.0, 3.0],
                                       name="General Sullivan Bridge"),)
fused = mon._sample(43.11785, -70.82608)
gsb = mon.field_at(43.11785, -70.82608)
off = mon.field_at(43.11785 + 0.03, -70.82608)
check("14. with a station in reach the reading is the FUSION: on the station its 3 kn toward 238, named with its weight, "
      "the source saying so; and field_at answers at ANY position - the station on it, the OFS 3 km away",
      lambda: fused["ok"] and abs(fused["speed_kn"] - 3.0) < 0.05 and abs(fused["set_deg"] - 238) < 1
      and fused["stations"][0][1] == "General Sullivan Bridge" and "NOAA predictions" in fused["source"]
      and abs(gsb[0] - 3.0) < 0.05 and off is not None and abs(off[1] - 0.0) < 1 and abs(off[0] - 1.0) < 0.05,
      lambda: "reading %.2f kn @ %.0f via %s; field on %s, 3 km north %s" % (
          fused.get("speed_kn", -1), fused.get("set_deg", -1), fused.get("source"), gsb, off))


class _Broken:
    def tables(self):
        raise RuntimeError("boom")


mon2 = C.CurrentsMonitor.__new__(C.CurrentsMonitor)
mon2._ofs, mon2._tag, mon2._cur, mon2._sources = "x", None, None, _Broken()
check("14b. field_at never raises - a broken source is no stream at that point, not a dead simulator tick",
      lambda: mon2.field_at(43.1, -70.8) is None, "")


class _Field:
    """A stream that varies with position: 2 kn east west of -70.80, 2 kn west east of it. Records where it was asked."""

    def __init__(self):
        self.asked = []

    def field_at(self, lat, lon, t=None):
        self.asked.append((lat, lon))
        return (2.0, 90.0) if lon < -70.80 else (2.0, 270.0)

    def snapshot(self):
        return {"ok": False, "note": "not read by the sim"}

    def update_position(self, *a):
        pass


fld = _Field()
C.CURRENTS = fld
vcu = C.SimVcu()
vcu.lat, vcu.lon = 43.10, -70.85
vcu._running = True
vcu._paused = True                           # deployed, no way on: the stream alone carries her
lon0 = vcu.lon
for _ in range(40):
    vcu.tick(0.25)
moved_e = (vcu.lon - lon0) * 111320 * math.cos(math.radians(43.1))
asked_here = all(abs(a[0] - 43.10) < 1e-3 for a in fld.asked) and abs(fld.asked[-1][1] - vcu.lon) < 1e-4
vcu2 = C.SimVcu()
vcu2.lat, vcu2.lon = 43.10, -70.75
vcu2._running = True
vcu2._paused = True
lon2 = vcu2.lon
for _ in range(40):
    vcu2.tick(0.25)
moved_w = (vcu2.lon - lon2) * 111320 * math.cos(math.radians(43.1))
check("15. the simulator is set by the stream at HER OWN position, every tick: west of the line a stopped boat drifts "
      "east at 2 kn (10.3 m in 10 s), east of it west - the same console, two places, two streams",
      lambda: abs(moved_e - 2 * KN * 10) < 0.6 and abs(moved_w + 2 * KN * 10) < 0.6 and asked_here and len(fld.asked) >= 80,
      lambda: "west boat %+.1f m, east boat %+.1f m; asked %d times, last at %s" % (moved_e, moved_w, len(fld.asked),
                                                                                     fld.asked and fld.asked[-1]))

# ── 16. WHY THE MODEL IS MISSING, ON A GOOD READING AND ON A REFUSAL ────────────────────────
import threading
mon3 = C.CurrentsMonitor.__new__(C.CurrentsMonitor)
mon3._lock, mon3._ofs, mon3._tag, mon3._cur = threading.Lock(), "gomofs", None, None
mon3._no_cycle_why = "gomofs cycle is missing frames - a gap of 6.00 h at 2026-10-07T03:00:00Z"
mon3._sources = SF.StreamSources(os.path.join(TMP, "mon3"), fetch=dead_fetch, start=False)
mon3._sources.stations._tables = (table("FTP", 43.0712, -70.7098, 300.0, 120.0, [NOWT - 3600, NOWT + 3600], [1.0, 1.0],
                                        name="Fort Point"),)
mon3._pass((43.0712, -70.7098), False)
good = dict(mon3._last)
mon3._pass((43.20, -70.50), False)                          # no station in reach, no model: a refusal
bad = dict(mon3._last)
check("16. at New Castle - stations, no gomofs cycle - the good reading carries the model's reason in model_note, NOT "
      "in note (the page reads a note on a good reading as the projection warning); a refusal names every reason: no "
      "station in reach AND why there is no model",
      lambda: good.get("ok") and not good.get("note") and "missing frames" in (good.get("model_note") or "")
      and bad.get("ok") is False and "no NOAA current-prediction station" in bad.get("note", "")
      and "missing frames" in bad.get("note", "") and "no cycle cached yet" not in bad.get("note", ""),
      lambda: "good note %r model_note %r; refusal %r" % (good.get("note"), good.get("model_note"), bad.get("note")))

# ── 16b. THE MONITOR, WHERE THE STATIONS REJECT ITS MODEL (New Castle, measured 2026-10-09) ────────────────────────
mon4 = C.CurrentsMonitor.__new__(C.CurrentsMonitor)
mon4._lock, mon4._ofs, mon4._tag, mon4._cur = threading.Lock(), "gomofs", "gomofs_t00z", _Cur()   # 1 kn north
mon4._no_cycle_why = None
mon4._sources = SF.StreamSources(os.path.join(TMP, "mon4"), fetch=dead_fetch, start=False)
mon4._sources.stations._tables = (table("FTP", 43.0712, -70.7098, 300.0, 120.0, [NOWT - 3600, NOWT + 3600], [1.0, 1.0],
                                        name="Fort Point"),)
mon4._sources._rejected = {"FTP": {"lat": 43.0712, "lon": -70.7098, "r": 0.24, "gain": 6.16, "n": 151, "name": "Fort Point"}}
mon4._pass((43.0712 + 0.009, -70.7098), False)              # 1 km north of the station
r4 = dict(mon4._last)
page4 = C.current_page(r4, "gomofs")
on4 = mon4.field_at(43.0712 + 0.009, -70.7098)             # 1 km off: the station's alone, not blended 63/37
off4 = mon4.field_at(43.0712 + 0.05, -70.7098)              # 5.6 km north: no station in reach
check("16b. where the stations reject the OFS, the monitor's reading is the stations' alone (1 kn toward 300, no model, "
      "weight 1) and says why in model_note - where the page says \"No model in it\" - and the Current pill opens the "
      "station; the simulator is set the same way, and past the stations' reach by the model",
      lambda: r4.get("ok") and r4["model"] is None and r4["w_stations"] == 1.0 and abs(r4["speed_kn"] - 1.0) < 0.01
      and abs(r4["set_deg"] - 300) < 0.5 and not r4.get("note")
      and (r4.get("model_note") or "").startswith("gomofs left out here - the 1 NOAA station within 15 km")
      and r4["sources"]["rejected"] == 1 and "FTP" in (page4[0] or "")
      and abs(on4[0] - 1.0) < 0.01 and abs(on4[1] - 300) < 0.5 and abs(off4[0] - 1.0) < 0.01 and abs(off4[1]) < 0.5,
      lambda: "%s kn @ %s, model %s, w %s, model_note %r; page %s; field on %s, off %s" % (
          r4.get("speed_kn"), r4.get("set_deg"), r4.get("model"), r4.get("w_stations"), r4.get("model_note"),
          page4[0], on4, off4))

# ── 17. THE CALM SWITCH IS CALM ─────────────────────────────────────────────────────────────
C.CURRENTS = _Field()
C.ENV.set_enabled(False)
try:
    vc = C.SimVcu()
    vc.lat, vc.lon = 43.10, -70.85
    vc._running, vc._paused = True, True
    lc = vc.lon
    for _ in range(40):
        vc.tick(0.25)
    calm_m = abs(vc.lon - lc) * 111320 * math.cos(math.radians(43.1))
    calm_set = vc.tick(0.25).get("env_set_kn")
finally:
    C.ENV.set_enabled(True)
vc2 = C.SimVcu()
vc2.lat, vc2.lon = 43.10, -70.85
vc2._running, vc2._paused = True, True
lc2 = vc2.lon
for _ in range(40):
    vc2.tick(0.25)
live_m = abs(vc2.lon - lc2) * 111320 * math.cos(math.radians(43.1))
check("17. with the environment switched off (the operations manual's 'deterministic calm run') the stream is not "
      "applied - the stopped boat stays put and the set reads 0 - and switched back on it carries her again",
      lambda: calm_m < 0.05 and not calm_set and abs(live_m - 2 * KN * 10) < 0.6,
      lambda: "off: moved %.2f m, set %s; on: moved %.1f m" % (calm_m, calm_set, live_m))

# ── 18. EVERY TEST CONSOLE GETS THE OFS ALONE ─────────────────────────────────────────────────
sys.path.insert(0, os.path.join(APP, "tests", "lib"))
from console_state import ConsoleState  # noqa: E402
SRC = open(os.path.join(APP, "asv_console.py"), encoding="utf-8").read()
mon4 = C.CurrentsMonitor.__new__(C.CurrentsMonitor)
mon4._ofs, mon4._tag, mon4._cur = "testofs", "testofs_t00z", _Cur()
mon4._sources = SF.StreamSources(os.path.join(TMP, "mon4"), fetch=dead_fetch, start=False)
mon4._sources.stations._tables = (table("GSB", 43.11785, -70.82608, 238.0, 78.0, [NOWT - 3600, NOWT + 3600], [3.0, 3.0]),)
before4 = mon4.field_at(43.11785, -70.82608)
mon4.disable_sources()
after4 = mon4.field_at(43.11785, -70.82608)
def _harness_args():
    """The arguments every test harness's console is given. Its folder is removed HERE: ConsoleState removes it through
    atexit, which this suite's os._exit skips - the two this check made were left in %TEMP% by every run (state_dir.py
    1b)."""
    cs = ConsoleState()
    try:
        return cs.args()
    finally:
        shutil.rmtree(cs.dir, ignore_errors=True)


ARGS18 = _harness_args()
check("18. a console given --no-stream-predictions reads the OFS alone (the station at the boat no longer in it), and "
      "every test harness's console is given it - so no suite that drives the boat at New Castle passes at slack and "
      "fails at full ebb",
      lambda: "--no-stream-predictions" in ARGS18
      and re.search(r"if args\.no_stream_predictions:[^\n]*\n\s+CURRENTS\.disable_sources\(\)", SRC) is not None
      and abs(before4[0] - 3.0) < 0.05 and abs(after4[0] - 1.0) < 0.05 and abs(after4[1] - 0.0) < 1,
      lambda: "args %s; field before %s, after %s" % (ARGS18, before4, after4))

# ── 19. A PORT THAT NAMES NO MODEL GETS NONE (Andy, 2026-10-09: "fix the port with no model issue") ──────────────────
# A blank "ofs" was skipped by apply_port and ignored by set_ofs, so the console kept the LAST port's model: Portland read
# gomofs arriving from New Castle and dbofs arriving from Lewes. Asked, he chose "No model": blank is none, or the model
# named by --currents-ofs, and the reading says so. NOAA's model server is never asked for a model nobody named.
fetched = []
_real_ecc = C.currents.ensure_cycle_covering
C.currents.ensure_cycle_covering = lambda *a, **k: fetched.append(k.get("ofs")) or (None, False)
try:
    mon5 = C.CurrentsMonitor.__new__(C.CurrentsMonitor)
    mon5._lock, mon5._force = threading.Lock(), threading.Event()
    mon5._ofs, mon5._tag, mon5._cur, mon5._last = "gomofs", "gomofs_t00z", _Cur(), {}
    mon5._no_cycle_why, mon5._sampled_at, mon5._error = None, None, None
    mon5._sources = SF.StreamSources(os.path.join(TMP, "mon5"), fetch=dead_fetch, start=False)
    mon5._sources.stations._tables = (table("FTP", 43.0712, -70.7098, 300.0, 120.0, [NOWT - 3600, NOWT + 3600], [1.0, 1.0],
                                            name="Fort Point"),)
    mon5.set_ofs("")
    after_set = (mon5._ofs, mon5._cur, dict(mon5._last))
    mon5._pass((43.0712, -70.7098), True)            # on a station, looking for a cycle
    on_st = dict(mon5._last)
    mon5._pass((43.20, -70.50), True)                # no station in reach
    off_st = dict(mon5._last)
    field_off = mon5.field_at(43.20, -70.50)
finally:
    C.currents.ensure_cycle_covering = _real_ecc
page_on = C.current_page(on_st, mon5._ofs)
check("19. a blank model is NO model: set_ofs('') drops the cycle and says so; looking for one asks NOAA for nothing; on a "
      "station the reading is the station's, its model_note saying no model is named; off them it refuses with BOTH reasons, "
      "the simulator gets no stream there, and the Current pill offers the station's page, never an OFS page",
      lambda: after_set[0] == "" and after_set[1] is None and after_set[2].get("note") == C.NO_OFS_NOTE
      and fetched == [] and on_st.get("ok") and on_st.get("model_note") == C.NO_OFS_NOTE
      and off_st.get("ok") is False and "no NOAA current-prediction station" in off_st.get("note", "")
      and C.NO_OFS_NOTE in off_st.get("note", "") and off_st.get("source") == "none" and field_off is None
      and (page_on[0] or "").startswith("https://tidesandcurrents.noaa.gov/noaacurrents/"),
      lambda: "after set %r; fetched %s; on station ok %s model_note %r; off %r; field %s; page %s" % (
          after_set[0], fetched, on_st.get("ok"), on_st.get("model_note"), off_st.get("note"), field_off, page_on[0]))


class _Rec:
    def __init__(self):
        self.got = []

    def set_ofs(self, ofs):
        self.got.append(ofs)


_saved = (C.PORTS, C.CURRENTS, C.CURRENTS_CLI_OFS, C.SPAWN_LAT, C.SPAWN_LON)
_rec = _Rec()
seq = []
try:
    C.CURRENTS = _rec
    C.PORTS = {"active": None, "ports": [
        C.validate_port({"id": "nc", "name": "New Castle", "lat": 43.07, "lon": -70.71, "ofs": "gomofs"}, "t"),
        C.validate_port({"id": "lw", "name": "Lewes", "lat": 38.78, "lon": -75.12, "ofs": "dbofs"}, "t"),
        C.validate_port({"id": "pm", "name": "Portland", "lat": 43.65, "lon": -70.25}, "t")]}
    for cli in ("", "cbofs"):
        C.CURRENTS_CLI_OFS = cli
        for pid in ("nc", "pm", "lw", "pm"):
            C.PORTS["active"] = pid
            C.apply_port()
        seq.append(list(_rec.got))
        _rec.got.clear()
finally:
    C.PORTS, C.CURRENTS, C.CURRENTS_CLI_OFS, C.SPAWN_LAT, C.SPAWN_LON = _saved
check("19b. a port that names no model gets the SAME answer whichever port came before it - none, or the --currents-ofs "
      "model - never the last port's (Portland after New Castle and after Lewes)",
      lambda: seq == [["gomofs", "", "dbofs", ""], ["gomofs", "cbofs", "dbofs", "cbofs"]],
      lambda: "set_ofs calls: no CLI model %s; --currents-ofs cbofs %s" % (seq[0] if seq else None, seq[1:]))
i_cli = SRC.find('CURRENTS_CLI_OFS = (args.currents_ofs or "").strip().lower()')
check("19c. no implicit dbofs: --currents-ofs defaults to none, and main sets that fallback before the port has its say",
      lambda: re.search(r'add_argument\("--currents-ofs", default=None', SRC) is not None and i_cli > 0
      and "CURRENTS._ofs = CURRENTS_CLI_OFS" in SRC and SRC.find("apply_port()", i_cli) > i_cli
      and 'def __init__(self, ofs=""):' in SRC,
      "")

# ── 20. NOAA'S MODEL SERVER DOWN IS SAID SO (Andy, 2026-10-09: "make the readout say NOAA's model server is down") ───
# The vendored reader swallows a failed catalog fetch and finds no cycle, and the readout said "no cycle cached yet" all
# through two days of 503s. One GET of the same catalog page now says why - and only a server error or no connection is
# blamed on the server: a 404 or a 200 keeps the generic note.
import urllib.error as _ue


class _Resp:
    def read(self, n=-1):
        return b"<html>"

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


seen = []
looked_in = []                             # (the folder each look read for a cycle held, what was in it)


def _probe_with(behavior):
    real_ecc, real_open = C.currents.ensure_cycle_covering, C.urllib.request.urlopen
    C.currents.ensure_cycle_covering = lambda *a, **k: (None, False)

    def fake_open(req, timeout=None, **_k):         # **_k: the console's readers pass context= (enc_acquire 10d)
        url = getattr(req, "full_url", str(req))
        seen.append(url)
        if behavior == 503:
            raise _ue.HTTPError(url, 503, "Service Unavailable", {}, None)
        if behavior == 404:
            raise _ue.HTTPError(url, 404, "Not Found", {}, None)
        if behavior == "refused":
            raise _ue.URLError("connection refused")
        return _Resp()
    C.urllib.request.urlopen = fake_open
    try:
        m = C.CurrentsMonitor.__new__(C.CurrentsMonitor)
        m._lock, m._force = threading.Lock(), threading.Event()
        m._ofs, m._tag, m._cur, m._last = "wcofs", None, None, {}
        m._no_cycle_why, m._sampled_at, m._error = None, None, None
        m._sources = SF.StreamSources(os.path.join(TMP, "mon6_%s" % behavior), fetch=dead_fetch, start=False)
        looked_in.append((str(C.currents.CACHE), [p.name for p in C.currents.CACHE.glob("*")]))
        m._pass((33.7366, -118.2667), True)                  # Port of Los Angeles: no station in reach
        return dict(m._last)
    finally:
        C.currents.ensure_cycle_covering, C.urllib.request.urlopen = real_ecc, real_open


r503, rref, r404, r200 = _probe_with(503), _probe_with("refused"), _probe_with(404), _probe_with(200)
check("20. with no cycle to be had the readout says why in NOAA's terms: a server error reads \"NOAA's model server is "
      "down (HTTP 503 ...)\" and no connection that it cannot be reached; a server that answers - 404 or 200 - keeps the "
      "generic note, never blamed for what it did not do; the probe asks the reader's own catalog page; and no cycle is "
      "held: the folder looked in is this suite's own and empty, never the one the operator's console fills",
      lambda: "NOAA's model server is down (HTTP 503 from opendap.co-ops.nos.noaa.gov) - WCOFS cannot be read"
      in r503.get("note", "") and "no cycle cached yet" not in r503.get("note", "")
      and "no NOAA current-prediction station" in r503.get("note", "")
      and "NOAA's model server cannot be reached (URLError)" in rref.get("note", "")
      and "no cycle cached yet" in r404.get("note", "") and "no cycle cached yet" in r200.get("note", "")
      and seen and "/thredds/catalog/NOAA/WCOFS/MODELS/" in seen[0]
      and looked_in == [(OFS_DIR, [])] * 4,
      lambda: "503: %r | refused: %r | 404: %r | 200: %r | asked %s | looked in %s" % (
          r503.get("note"), rref.get("note"), r404.get("note"), r200.get("note"), seen[:1],
          "its own folder, empty" if looked_in == [(OFS_DIR, [])] * 4 else looked_in[:1]))

# 21. ONE TLS CONTEXT (2026-11-14): fetch_json - the station list, every station's table, the ERDDAP patch - passes the
# module's one context, made once and still verifying. urlopen without context= built a default context per request
# (Windows' certificate store loaded each time): a cold table pass at the mouth of Delaware Bay, 23 requests, measured
# 1.5-1.7 s of CPU that way and 0.7-0.8 s shared.
import ssl as _ssl                                             # noqa: E402
fctx = []


class _JsonResp:
    def read(self, n=-1):
        return b'{"stations": []}'

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def json_rec(req, timeout=None, **k):
    fctx.append(k.get("context"))
    return _JsonResp()


keep_open = SF.urllib.request.urlopen
try:
    SF.urllib.request.urlopen = json_rec
    got_list = SF.fetch_json(SF.COOPS_STATIONS_URL)
    got_table = SF.fetch_json(SF.COOPS_DATA_URL + "?product=currents_predictions&station=x")
finally:
    SF.urllib.request.urlopen = keep_open
sh = SF._tls()
check("21. ONE TLS CONTEXT: every fetch passes the module's one context, made once and still verifying",
      lambda: got_list == {"stations": []} and got_table == got_list and len(fctx) == 2 and all(c is sh for c in fctx)
      and SF._tls() is sh and isinstance(sh, _ssl.SSLContext) and sh.verify_mode == _ssl.CERT_REQUIRED
      and sh.check_hostname,
      lambda: "%d fetches, shared %s, verifies %s" % (len(fctx), [c is sh for c in fctx],
                                                       sh.verify_mode == _ssl.CERT_REQUIRED and sh.check_hostname))

# ── 22. a cache file that is JSON in the WRONG SHAPE is no copy (the review of 2026-11-29) ───────────────────────────
# One station's table written as `null` (another build, a hand edit) raised TypeError out of from_json, past
# _load_table's catch: every later ensure() failed on it and that station was never fetched again. A station list that
# is not a list was taken as one, and failed the same way.
now22 = time.time()
rows22 = [{"id": "PIR0001", "name": "Good", "lat": 43.07, "lng": -70.70, "currbin": 1, "depth": 3, "type": "H"},
          {"id": "PIR0002", "name": "Bad", "lat": 43.08, "lng": -70.71, "currbin": 1, "depth": 3, "type": "H"}]
asked22 = []


def fetch22(url):
    asked22.append(url)
    if "mdapi" in url:
        return {"stations": rows22}
    cp = [{"Time": time.strftime("%Y-%m-%d %H:%M", time.gmtime(now22 - 86400 + k * 360)), "Velocity_Major": 1.0,
           "meanFloodDir": 10, "meanEbbDir": 190} for k in range(8 * 240)]
    return {"current_predictions": {"cp": cp}}


cache22 = os.path.join(TMP, "shape22")
sp22 = SF.StationPredictions(cache22, fetch=fetch22, now=lambda: now22)
first22 = sp22.ensure(43.07, -70.70)


def ensure22(what):
    """A console started on the cache as it stands, with `what` written as `null` first: (its note or error, tables, asked)."""
    with open(what, "w") as f:
        f.write("null")
    del asked22[:]
    sp = SF.StationPredictions(cache22, fetch=fetch22, now=lambda: now22)
    try:
        note, err = sp.ensure(43.07, -70.70), None
    except Exception as e:
        note, err = None, "%s: %s" % (type(e).__name__, e)
    return (err or note), len(sp.tables()), [("list" if "mdapi" in u else u.split("station=")[1][:7]) for u in asked22]


got22 = ensure22(os.path.join(cache22, "pred2_PIR0002_b1.json"))
got22b = ensure22(sp22._meta_path())
check("22. A STATION'S TABLE THAT IS JSON IN THE WRONG SHAPE (`null`) IS NO COPY: that station is fetched again, the other "
      "read from its copy, both tables held (was: TypeError out of ensure() on every read)",
      lambda: first22 is None and got22 == (None, 2, ["PIR0002"]),
      lambda: "control %r; then %r" % (first22, got22))
check("22b. ... AND A STATION LIST THAT IS NOT A LIST (`null`) is asked for again (was: taken as the list - no station "
      "within reach, read after read, until the file aged out)",
      lambda: got22b == (None, 2, ["list"]),
      lambda: "%r" % (got22b,))

# ── 23. A FAILED READ IS ASKED AGAIN SOON, AND SAYS WHAT FAILED (2026-11-30; Andy, at Pago Pago: "fix it") ─────────────
# His console's PacIOOS Samoa read failed with a bare "URLError" a minute into the session, and the next try was the
# next POLL_S pass - fifteen minutes on - so the readout said "unreachable" for the whole of it, though the server
# answered the same request in under a second that night. Driven directly, no thread, no network.
import urllib.error
PAGO = (-14.2718, -170.6944)
state23 = {"mode": "down"}
asked23 = []


def fetch23(url):
    if "griddap" not in url:
        if state23["mode"] == "nolist":
            raise urllib.error.URLError(OSError("[Errno 11001] getaddrinfo failed"))
        return {"stations": []}                       # no CO-OPS station in reach: the model window alone
    asked23.append(state23["mode"])
    if state23["mode"] == "down":
        raise urllib.error.URLError(TimeoutError("timed out"))
    if state23["mode"] == "http":
        raise urllib.error.HTTPError(url, 503, "Service Unavailable", None, None)
    q = urllib.parse.unquote(url.split("?", 1)[1])
    (t0s, _t1s), (la0, la1), (lo0, lo1) = re.findall(r"\[\(([^)]*)\):\(([^)]*)\)\]", q)[:3]
    t0 = calendar.timegm(time.strptime(t0s, "%Y-%m-%dT%H:%M:%SZ"))
    ax = lambda a, b: [float(a) + k * 0.02 for k in range(int((float(b) - float(a)) / 0.02) + 1)]
    rows = [[time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t0 + h * 3600)), 0.25, y, x, 0.2, 0.1]
            for h in range(25) for y in ax(la0, la1) for x in ax(lo0, lo1)]
    return {"table": {"columnNames": ["time", "depth", "latitude", "longitude", "u", "v"], "rows": rows}}


s23 = SF.StreamSources(os.path.join(TMP, "s23"), fetch=fetch23, start=False)
seen23 = []
for k, mode in enumerate(("down", "down", "http", "down", "down", "down", "up", "down")):
    state23["mode"] = mode
    at = PAGO if k < 7 else (-13.9, -171.5)              # the last pass off the window read: one more to read, in Samoa
    s23.run_once(at[0], at[1], now=NOW)
    seen23.append((mode, s23.retry_wait(), s23._patch_note, s23.patch() is not None))
want_waits = [60.0, 120.0, 240.0, 480.0, 900.0, 900.0, 900.0, 60.0]
check("23. a model window that could not be read is asked again after 1, 2, 4 and 8 min, then every POLL_S; a read that "
      "works starts the waits over (was: POLL_S after every failure - fifteen minutes of 'unreachable')",
      lambda: [w for _, w, _, _ in seen23] == want_waits and asked23 == [m for m, _, _, _ in seen23]
      # (the last pass is off the window read, so the failed read leaves no window: the old one does not cover her)
      and [h for _, _, _, h in seen23] == [False] * 6 + [True, False],
      lambda: "waits %s, asked %s, held %s" % ([w for _, w, _, _ in seen23], asked23, [h for _, _, _, h in seen23]))
check("23b. ... and the readout says WHAT failed and when it is asked again: the cause a URLError wraps, an HTTP status "
      "(was: '(URLError)' alone, which reads like a URL that has changed); a window read clears it",
      lambda: seen23[0][2] == "PacIOOS Samoa unreachable (TimeoutError: timed out) - asked again in 1 min"
      and seen23[2][2] == "PacIOOS Samoa unreachable (HTTP 503) - asked again in 4 min"
      and seen23[4][2].endswith("- asked again in 15 min") and seen23[6][2] is None
      and seen23[7][2].endswith("(TimeoutError: timed out) - asked again in 1 min"),
      lambda: " | ".join(str(n) for _, _, n, _ in seen23))
# The station list unreachable at all counts as a failed read too; a station table refused while its copy stands does not.
state23["mode"] = "nolist"
s23b = SF.StreamSources(os.path.join(TMP, "s23b"), fetch=fetch23, start=False)
s23b.run_once(43.07, -70.71, now=NOW)                    # New Castle: no model window to read
nolist23 = (s23b.retry_wait(), s23b.status()["note"])
state23["mode"] = "up"
s23b.run_once(43.07, -70.71, now=NOW)
listed23 = (s23b.retry_wait(), s23b.status()["note"])
# A pass that raised past run_once (the loop's catch) is a failure too: one pass of the loop, its wait not slept.
s23c = SF.StreamSources(os.path.join(TMP, "s23c"), fetch=fetch23, start=False)
s23c._pos = PAGO


class _Woke:
    """The loop's wake-up, recording the wait it was asked for and answering at once."""
    def __init__(self):
        self.waits = []

    def wait(self, t):
        self.waits.append(t)
        return True

    def clear(self):
        pass

    def set(self):
        pass


def boom23(lat, lon, now=None):
    s23c._stop.set()
    raise RuntimeError("a surprise")


s23c._force = _Woke()
s23c.run_once = boom23
s23c._loop()
check("23c. a station list that cannot be read at all is asked again in 1 min, the note naming the cause, and served "
      "the waits go back to POLL_S; a pass that raised past run_once is asked again soon too",
      lambda: nolist23 == (60.0, "NOAA current-prediction stations unreachable (OSError: [Errno 11001] getaddrinfo "
                                 "failed)")
      and listed23[0] == 900.0 and s23c._force.waits == [60.0] and (s23c.error or "").startswith("RuntimeError"),
      lambda: "no list %r; listed %r; raised: the loop waited %r, error %r" % (nolist23, listed23, s23c._force.waits,
                                                                            s23c.error))
long23 = SF.fail_why(urllib.error.URLError(OSError("[WinError 10060] A connection attempt failed because the "
                                                   "connected party did not properly respond after a period of time")))
check("23d. fail_why: the wrapped cause, held to FAIL_WHY_CHARS; an HTTP status; a reason that is only words; any "
      "other exception by its class and words, or its class alone",
      lambda: long23.startswith("OSError: [WinError 10060] A connection attempt failed") and long23.endswith("...")
      and len(long23) == SF.FAIL_WHY_CHARS
      and SF.fail_why(urllib.error.URLError("unknown url type: x")) == "URLError: unknown url type: x"
      and SF.fail_why(TimeoutError("timed out")) == "TimeoutError: timed out" and SF.fail_why(ValueError()) == "ValueError",
      lambda: "long %r" % long23)

# ── 24. WHAT A SOURCE HOLDS THAT IS NO CURRENT IS NO VALUE (2027-01-02) ──────────────────────────────────────────────
# A station's sample that was not a number, or a fill written as a large number, was drawn through like any other: the
# station's vector was not a number, or thousands of knots, and so was the fused stream wherever that station was in
# reach. A flood direction that was not a number did the same, and the station rejected the model round it. A node of a
# model window that was not a number was read as that node's current.
NAN, INF = float("nan"), float("inf")
NC_FILL = 9.969209968386869e36                                       # the netCDF library's default fill for a float
BOUND_KN = getattr(SF, "MAX_CURRENT_KN", None)
STEP = 360


def tried(fn):
    """What `fn` answers, or a throw's words: a throw is an answer too, and a wrong one."""
    try:
        return fn()
    except Exception as ex:
        return "THREW %s: %s" % (type(ex).__name__, ex)


def holed(bad):
    """A 6-minute series of 1.0, 1.2, `bad`, 1.6, 1.8 kn at a station on a 090 / 270 axis."""
    return table("N", 43.10, -70.80, 90.0, 270.0, [T0 + k * STEP for k in range(5)], [1.0, 1.2, bad, 1.6, 1.8])


def reads(tab):
    """major_at before the hole, in the stretch before it, at it, in the stretch after it, and after the hole."""
    return [tab.major_at(T0 + s) for s in (180, 540, 720, 900, 1260)]


def is_hole(got):
    return (len(got) == 5 and got[0] is not None and abs(got[0] - 1.1) < 1e-9 and got[1] is None and got[2] is None
            and got[3] is None and got[4] is not None and abs(got[4] - 1.7) < 1e-9)


NO_SPEED = [("not a number", NAN), ("an infinity", INF), ("minus infinity", -INF), ("the netCDF library's fill", NC_FILL),
            ("9999", 9999.0), ("-9999", -9999.0), ("999", 999.0), ("99", 99.0), ("-99", -99.0)]
holes = [(name, reads(holed(bad))) for name, bad in NO_SPEED]
wrong24 = ["%s read as %s" % (name, got) for name, got in holes if not is_hole(got)]
fast24 = reads(holed(20.0))                                          # a real stream, and a fast one: drawn through
kept24 = reads(SF.StationTable.from_json(json.loads(json.dumps(holed(NAN).to_json()))))
at_bound24 = holed(BOUND_KN).major_at(T0 + 540) if BOUND_KN else None
past_bound24 = holed(BOUND_KN * 1.001).major_at(T0 + 540) if BOUND_KN else "no bound"
reply24 = SF.parse_coops_series({"current_predictions": {"cp": [
    {"Time": "2026-10-07 00:00", "Velocity_Major": "1.0", "meanFloodDir": 238, "meanEbbDir": 78},
    {"Time": "2026-10-07 00:06", "Velocity_Major": "NaN"},
    {"Time": "2026-10-07 00:12", "Velocity_Major": "2.0"},
    {"Time": "2026-10-07 00:18", "Velocity_Major": "2.2"}]}}, {"id": "R", "lat": 43.1, "lon": -70.8})
check("24. A STATION'S SAMPLE THAT IS NO SPEED leaves the stretch either side of it with NO value - not a number, an "
      "infinity, a fill written as a large number of either sign - while the samples clear of it read as before; a "
      "fast stream (20 kn) is drawn through; the bound is the reader's own 50 m/s, in knots, a sample AT it read and "
      "one past it not; a table keeps its hole through the copy on disk; and NOAA's reply holding the text NaN is read "
      "with the hole in it",
      lambda: len(holes) == 9 and not wrong24
      and abs(fast24[1] - 10.6) < 1e-9 and abs(fast24[2] - 20.0) < 1e-9 and abs(fast24[3] - 10.8) < 1e-9
      and BOUND_KN is not None and abs(BOUND_KN * KN - 50.0) < 1e-9
      and at_bound24 is not None and abs(at_bound24 - (1.2 + BOUND_KN) / 2) < 1e-9 and past_bound24 is None
      and is_hole(kept24)
      and reply24 is not None and reply24.major_at(T0 + 180) is None and reply24.major_at(T0 + 540) is None
      and abs(reply24.major_at(T0 + 900) - 2.1) < 1e-9,
      lambda: "%s; 20 kn %s; the bound %r kn, at it %r, past it %r; from disk %s; NOAA's reply %s" % (
          "; ".join(wrong24) or "all 9 leave a hole", fast24, BOUND_KN, at_bound24, past_bound24, kept24,
          reply24 and [reply24.major_at(T0 + s) for s in (180, 540, 900)]))

ev24 = table("E", 0, 0, 0, 180, [T0, T0 + H, T0 + 2 * H, T0 + 3 * H, T0 + 4 * H], [0.0, NAN, 0.0, -2.0, 1.0])
ev24_got = [ev24.major_at(T0 + f * H) for f in (0.5, 1.5, 2.5, 3.5)]
check("24b. ... AND BETWEEN EVENTS IT IS NOT BRIDGED: a maximum flood that is not a number leaves the slack before it "
      "to the slack after it with no value - drawn from slack to slack it would read slack water through the whole "
      "flood - and the ebb after it is read as before (a quarter sine to -2.0, then the half cosine)",
      lambda: ev24_got[0] is None and ev24_got[1] is None and abs(ev24_got[2] - (-2.0 * math.sin(math.pi / 4))) < 1e-9
      and abs(ev24_got[3] - (-0.5)) < 1e-9,
      lambda: "slack to the hole %r, the hole to slack %r, slack to the ebb %r, the ebb on %r" % tuple(ev24_got))

A24 = table("A", 43.10, -70.80, 90.0, 270.0, [T0, T0 + 3600], [NAN, 2.0])         # no value for the hour
B24 = table("B", 43.10, -70.79, 0.0, 180.0, [T0, T0 + 3600], [1.0, 1.0])          # 1 kn north, 812 m east of A
both24 = tried(lambda: SF.stations_field([A24, B24], 43.10, -70.80, T0 + 60))
alone24 = tried(lambda: SF.stations_field([A24], 43.10, -70.80, T0 + 60))
f_model24 = tried(lambda: SF.fuse(43.10, -70.80, T0 + 60, [A24], model_north, {}, "testofs"))
f_none24 = tried(lambda: SF.fuse(43.10, -70.80, T0 + 60, [A24], None, {}, None))
check("24c. THE OTHER STATIONS, AND THE MODEL, ANSWER: on a station with no value for the hour the layer is the "
      "station beside it alone (1 kn north, its weight 1); with no other station in reach the layer is None, the fused "
      "stream is the model's alone (1 kn north), and with no model there is no stream - None, not a number",
      lambda: isinstance(both24, dict) and [u[0] for u in both24["used"]] == ["B"] and both24["used"][0][3] == 1.0
      and abs(both24["u"]) < 1e-9 and abs(both24["v"] - KN) < 1e-9 and alone24 is None
      and isinstance(f_model24, dict) and f_model24["source"] == "testofs" and f_model24["w_stations"] == 0.0
      and abs(f_model24["speed_kn"] - 1.0) < 1e-9 and abs(f_model24["set_deg"]) < 1e-9 and f_none24 is None,
      lambda: "beside another %s; alone %s; with the model %s; with none %s" % (
          (both24["used"], both24["u"], both24["v"]) if isinstance(both24, dict) else both24,
          (alone24["used"], alone24["u"], alone24["v"]) if isinstance(alone24, dict) else alone24,
          (f_model24["source"], f_model24["speed_kn"], f_model24["set_deg"], f_model24["w_stations"])
          if isinstance(f_model24, dict) else f_model24,
          (f_none24["source"], f_none24["speed_kn"]) if isinstance(f_none24, dict) else f_none24))

D24 = table("D", 43.10, -70.80, NAN, 270.0, [T0, T0 + 3600], [2.0, 2.0])          # flooding, the flood's direction unknown
E24 = table("D", 43.10, -70.80, NAN, 270.0, [T0, T0 + 3600], [-2.0, -2.0])        # ebbing, on the ebb direction it has
I24 = table("I", 43.10, -70.80, INF, -INF, [T0, T0 + 3600], [2.0, 2.0])
ebb24 = tried(lambda: E24.vec_at(T0 + 60))
flood24 = tried(lambda: D24.vec_at(T0 + 60))
dir24 = tried(lambda: SF.stations_field([D24, B24], 43.10, -70.80, T0 + 60))
stX = sine_table("X", 43.10, -70.80, NAN, 225.0, 2.0)
why24 = {}
cal24 = tried(lambda: SF.calibrate(model_weak_late, stX, T0 + 3 * 3600, T0 + 30 * 3600, rejected=why24))
rej24 = {}
acc24 = tried(lambda: SF.calibrate_all(model_weak_late, [st, stX], T0 + 3 * 3600, T0 + 30 * 3600, rejected=rej24))
check("24d. A FLOOD OR EBB DIRECTION THAT IS NOT A NUMBER IS NO DIRECTION: the station has no vector on that side "
      "(None), its ebb still runs on the ebb direction it has (2 kn toward 270), the layer is the station beside it "
      "alone, an infinity is no direction either, and such a station neither fits the model nor REJECTS it - the "
      "station beside it calibrates as before",
      lambda: D24.flood_deg is None and flood24 is None and I24.flood_deg is None and I24.ebb_deg is None
      and isinstance(ebb24, tuple) and abs(SF.speed_set(*ebb24)[0] - 2.0) < 1e-9
      and abs(SF.speed_set(*ebb24)[1] - 270.0) < 1e-9
      and isinstance(dir24, dict) and [u[0] for u in dir24["used"]] == ["B"] and abs(dir24["v"] - KN) < 1e-9
      and cal24 is None and why24 == {} and isinstance(acc24, dict) and set(acc24) == {"S"} and rej24 == {}
      and acc24["S"]["gain"] == cal["gain"],
      lambda: "flood %r, its vector %r; ebb %r; the layer %s; calibrated %r, rejected %r; of the two %s / %s" % (
          D24.flood_deg, flood24, ebb24, (dir24["used"], dir24["u"], dir24["v"]) if isinstance(dir24, dict) else dir24,
          cal24, why24, sorted(acc24) if isinstance(acc24, dict) else acc24, rej24))

WLAT, WLON, WT = [21.29, 21.30, 21.31, 21.32], [-157.88, -157.87, -157.86, -157.85], [T0, T0 + 3600]


def window(bad, cells=((1, 1),)):
    """A 4 by 4 window of water, 0.2 m/s east then 0.4 an hour on, but `cells` (row, column), which hold `bad` east."""
    u = [[[(bad if (y, x) in cells else s) for x in range(4)] for y in range(4)] for s in (0.2, 0.4)]
    v = [[[0.0] * 4 for _ in range(4)] for _ in (0, 1)]
    return SF.GridPatch(WLAT, WLON, WT, u, v, label="test", key="t")


def in_cell(patch):
    """The window in the middle of the cell whose four nodes are rows 1-2, columns 1-2, half way in time."""
    try:
        return patch.at(21.305, -157.865, T0 + 1800)
    except Exception as ex:                                          # a throw is an answer too, and a wrong one
        return "THREW %s: %s" % (type(ex).__name__, ex)


def is_east(got, east):
    return isinstance(got, tuple) and abs(got[0] - east) < 1e-9 and abs(got[1]) < 1e-9


win24 = [(name, in_cell(window(bad))) for name, bad in NO_SPEED]
wrong_win = ["%s read as %s" % (name, got) for name, got in win24 if not is_east(got, 0.3)]
all24 = in_cell(window(NAN, ((1, 1), (1, 2), (2, 1), (2, 2))))
fast_win = in_cell(window(10.0))
bound_win = [in_cell(window(50.0)), in_cell(window(-50.0)), in_cell(window(50.5)), in_cell(window(-50.5))]
check("24e. A NODE OF A MODEL WINDOW THAT HOLDS NO CURRENT is passed over as a land node is: the other three answer, "
      "0.3 m/s east half way in time; all four and the cell is None; a node at 10 m/s is a quarter of the answer; and "
      "the bound is the reader's, a node AT 50 m/s read and one past it not",
      lambda: len(win24) == 9 and not wrong_win and all24 is None and is_east(fast_win, (0.9 + 10.0) / 4)
      and is_east(bound_win[0], (0.9 + 50.0) / 4) and is_east(bound_win[1], (0.9 - 50.0) / 4)
      and is_east(bound_win[2], 0.3) and is_east(bound_win[3], 0.3),
      lambda: "%s; all four %s; 10 m/s %s; at the bound and past it %s" % (
          "; ".join(wrong_win) or "all 9 read 0.3 m/s east", all24, fast_win, bound_win))

shutil.rmtree(TMP, ignore_errors=True)
print("\n%s (%d ran)" % ("%d CHECK(S) FAILED" % fails if fails else "all checks passed", ran))
sys.stdout.flush()
os._exit(1 if fails else 0)
