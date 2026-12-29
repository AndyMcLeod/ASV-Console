"""wx_forecast.py - NOAA's wind and wave FORECAST at a place and time, for the simulator's weather where no buoy reports it.

The simulator is pushed by the wind and sea that the NOAA buoys near her report. Where none is in reach there was no
weather at all, and where none reports waves the sea was estimated from the wind. This module reads what NOAA forecasts
there instead. The console asks it only for what the buoys do not supply (asv_console.fetch_environment), and says on
the card that the value is a forecast.

TWO SOURCES, THE FINER FIRST
  1. The National Weather Service's forecast grid (api.weather.gov), about 2.5 km, for the US coast to some tens of
     nautical miles off: wind, gust, and wave height with sometimes its period. /points/{lat},{lon} names the grid cell,
     and the cell's own page carries each quantity as a list of [time span, value]. It gives no wave direction.
  2. NOAA's global models on a 0.5 degree grid, served by PacIOOS (University of Hawaii) through ERDDAP: the wind of the
     Global Forecast System every 3 hours, and the height, period and direction of the waves of WAVEWATCH III every
     hour. It gives no gust.

WHAT IS REFUSED, AND WHY
  * A wave height from the global model unless ALL FOUR grid points round the place are water. The points are some 55 km
    apart: beside New Castle, NH, three are land and the fourth, out at sea, read 5.91 m on 2026-12-28. Taking the
    nearest point would have put that sea in the harbor.
  * A Weather Service wave layer that is zero throughout. A harbor cell the forecasters do not cover is published as one
    0 for the whole week (New Castle's is), which means "not forecast here" and not flat calm.
  * A Weather Service grid not updated for MAX_ISSUE_AGE_S, a time no span covers, an unknown unit, and any number
    outside what weather can be. Every refusal is an answer of "none", never a zero.

Nothing here raises to its caller: look() returns what it found and says in words what it could not read. The network is
handed in as a function, so this module opens no connection of its own and a test needs none. Standard library only.

CONVENTIONS: epoch seconds UTC; m/s and meters; a wind or wave direction is the one it comes FROM, degrees true. Checked
against five NDBC buoys on 2026-12-28: the global model's wave direction lay within 6 degrees of each buoy's.

SOURCES
  NWS API:  https://www.weather.gov/documentation/services-web-api
  PacIOOS:  https://pae-paha.pacioos.hawaii.edu/erddap (datasets ncep_global and ww3_global)
  Pierson, W. J. and Moskowitz, L. (1964), "A proposed spectral form for fully developed wind seas based on the
  similarity theory of S. A. Kitaigorodskii", J. Geophys. Res. 69(24), 5181-5190. See period_from_height.
"""

import json
import math
import re
import threading
import time
import urllib.error
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

NWS_POINTS_URL = "https://api.weather.gov/points/%s,%s"
NWS_GRID_PREFIX = "https://api.weather.gov/gridpoints/"      # the only place a /points answer may send the reader
ERDDAP_URL = "https://pae-paha.pacioos.hawaii.edu/erddap/griddap/"

FETCH_TIMEOUT_S = 10.0                 # a request; look() makes at most four, one after another
GRID_TTL_S = 1800.0                    # a forecast read is kept this long (the Weather Service updates about hourly)
POINT_TTL_S = 86400.0                  # which grid cell a place lies in, or that it lies in none
MAX_ISSUE_AGE_S = 24 * 3600.0          # a Weather Service grid not updated for this long is not used
KEEP = 32                              # at most this many entries in each cache

GLOBAL_STEP_DEG = 0.5                  # both global grids
WIND_STEP_S = 3 * 3600                 # the global wind model's time step
WAVE_STEP_S = 3600                     # the global wave model's
WAVE_LAT_MAX = 77.5                    # the global wave model's grid ends here, north and south

WIND_MAX_MS = 100.0                    # outside these a number is not weather (a fill value, or a unit misread)
WAVE_MAX_M = 25.0
PERIOD_MAX_S = 30.0
PERIOD_MIN_S = 2.0                     # the shortest the simulator's wave yaw is given (SimVcu.tick)
GRAVITY_M_S2 = 9.80665
STEEPEST = 1.0 / 7.0                   # a wave's height over its length when it breaks (Michell, 1893)

LABELS = {"nws": "the National Weather Service's forecast",
          "gfs": "NOAA's global wind forecast (GFS)",
          "ww3": "NOAA's global wave forecast (WAVEWATCH III)"}


class ForecastError(ValueError):
    """An answer that is not what it should be. The text is shown to the operator."""


class BeyondReach(ForecastError):
    """The time asked is later than the model's last forecast hour. Not a fault: no forecast reaches that far yet."""


def _num(v, low, high):
    """`v` as a float when it is a finite number within [low, high], else None. (json.loads accepts NaN and Infinity,
    and True is an int to Python.)"""
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
        return None
    return float(v) if low <= v <= high else None


def period_from_height(hs_m):
    """The peak period of a fully developed wind sea of this significant height, s: 5.0 x sqrt(Hs).

    From the Pierson-Moskowitz spectrum (1964), whose variance is alpha g^2 / (5 wp^4) with alpha = 0.0081. With
    Hs = 4 sqrt(variance) that gives wp^2 = 0.161 g / Hs, so Tp = 2 pi / wp = 5.0 sqrt(Hs). Used only where a forecast
    gives a height and no period it can have, and marked as an estimate (`tp_est`)."""
    return max(PERIOD_MIN_S, 5.0 * math.sqrt(max(0.0, hs_m)))


def shortest_period(hs_m):
    """The shortest period a wave of this height can have in deep water, s: 2.12 x sqrt(Hs).

    A wave breaks once its height passes one seventh of its length (Michell, J. H., 1893, "The highest waves in
    water", Philosophical Magazine 36). In deep water its length is g T^2 / (2 pi), so a wave of height Hs has
    T >= sqrt(2 pi Hs / (g / 7)). A forecast period under this is not that sea's own: the Weather Service's grid gave
    5.8 m at 3 s on Jeffreys Ledge in a northeast gale, a wave 14 m long and 5.8 m high."""
    return math.sqrt(2.0 * math.pi * max(0.0, hs_m) / (STEEPEST * GRAVITY_M_S2))


# --------------------------------------------------------------------------- #
#  1. The National Weather Service's forecast grid
# --------------------------------------------------------------------------- #
_DURATION_RE = re.compile(r"^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$")
# The units each quantity is published in, to this module's own.
_SPEED_UNITS = {"wmoUnit:km_h-1": 1.0 / 3.6, "wmoUnit:m_s-1": 1.0}
_LENGTH_UNITS = {"wmoUnit:m": 1.0}
_PERIOD_UNITS = {"nwsUnit:s": 1.0, "wmoUnit:s": 1.0}
_ANGLE_UNITS = {"wmoUnit:degree_(angle)": 1.0}
NWS_LAYERS = {"windSpeed": (_SPEED_UNITS, 0.0, WIND_MAX_MS), "windGust": (_SPEED_UNITS, 0.0, WIND_MAX_MS),
              "windDirection": (_ANGLE_UNITS, 0.0, 360.0), "waveHeight": (_LENGTH_UNITS, 0.0, WAVE_MAX_M),
              "wavePeriod": (_PERIOD_UNITS, 0.0, PERIOD_MAX_S)}


def _span(valid_time):
    """An ISO 8601 "start/duration" -> (start, end) as epoch seconds. Raises ForecastError on anything else."""
    try:
        start, length = str(valid_time).split("/")
        t0 = datetime.fromisoformat(start.replace("Z", "+00:00"))
        m = _DURATION_RE.match(length)
        if t0.tzinfo is None or not m or not any(m.groups()):
            raise ValueError
    except ValueError:
        raise ForecastError("a time span that cannot be read: %r" % (valid_time,)) from None
    d, h, mi, s = (int(g or 0) for g in m.groups())
    return t0.timestamp(), t0.timestamp() + d * 86400 + h * 3600 + mi * 60 + s


def parse_nws_grid(doc):
    """A forecastGridData page -> {"issued_t": epoch, <layer>: [(start, end, value in this module's unit)]}.
    A layer the page does not carry is an empty list, and so is a wave layer that is zero throughout: that is how a cell
    with no wave forecast is published."""
    props = doc.get("properties") if isinstance(doc, dict) else None
    if not isinstance(props, dict):
        raise ForecastError("a grid page with no properties")
    try:
        issued = datetime.fromisoformat(str(props.get("updateTime")).replace("Z", "+00:00"))
        if issued.tzinfo is None:
            raise ValueError
    except ValueError:
        raise ForecastError("a grid page that does not say when it was issued") from None
    out = {"issued_t": issued.timestamp()}
    for name, (units, low, high) in NWS_LAYERS.items():
        layer = props.get(name) if isinstance(props.get(name), dict) else {}
        rows = []
        for v in layer.get("values") or []:
            raw = v.get("value") if isinstance(v, dict) else None
            if raw is None:
                continue
            scale = units.get(layer.get("uom"))
            if scale is None:
                raise ForecastError("%s in a unit this reader does not know: %r" % (name, layer.get("uom")))
            val = _num(raw, -math.inf, math.inf)
            val = None if val is None else _num(val * scale, low, high)
            if val is not None:
                rows.append(_span(v.get("validTime")) + (val,))
        if name in ("waveHeight", "wavePeriod") and not any(r[2] > 0 for r in rows):
            rows = []
        out[name] = rows
    return out


def _at(rows, t):
    """The value whose span holds `t`, or None."""
    return next((v for t0, t1, v in rows if t0 <= t < t1), None)


def nws_wind(grid, t):
    speed, frm = _at(grid["windSpeed"], t), _at(grid["windDirection"], t)
    if speed is None or frm is None:
        return None
    return {"speed_ms": speed, "dir_from_deg": frm % 360.0, "gust_ms": _at(grid["windGust"], t),
            "by": "nws", "issued_t": grid["issued_t"], "valid_t": t}


def nws_sea(grid, t):
    hs = _at(grid["waveHeight"], t)
    if hs is None:
        return None
    tp = _at(grid["wavePeriod"], t)
    # an hour with no period is published as 0, and one too short for the height is another layer's or a placeholder
    known = tp is not None and tp >= max(PERIOD_MIN_S, shortest_period(hs))
    return {"hs_m": hs, "tp_s": tp if known else period_from_height(hs), "tp_est": not known,
            "dir_from_deg": None, "by": "nws", "issued_t": grid["issued_t"], "valid_t": t}


# --------------------------------------------------------------------------- #
#  2. NOAA's global models, on a 0.5 degree grid
# --------------------------------------------------------------------------- #
def _iso(t):
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))


def _cell(lat, lon):
    """The grid square round a place: (south, west 0..359.5, fraction north, fraction east)."""
    y, x = lat / GLOBAL_STEP_DEG, (lon % 360.0) / GLOBAL_STEP_DEG
    south, west = math.floor(y), math.floor(x)
    return south * GLOBAL_STEP_DEG, (west * GLOBAL_STEP_DEG) % 360.0, y - south, x - west


def erddap_urls(dataset, names, times, lats, lons, depth=False):
    """The request(s) for `names` at two times over a square's corners. One, but two where the square's east side is
    longitude 0: the grid runs 0 to 359.5, so its two sides lie at the grid's two ends."""
    groups = [lons] if lons[1] > lons[0] else [[lons[0]], [lons[1]]]
    out = []
    for g in groups:
        sl = "[(%s):(%s)]%s[(%.1f):(%.1f)][(%.1f):(%.1f)]" % (
            _iso(times[0]), _iso(times[1]), "[(0.0)]" if depth else "", lats[0], lats[1], g[0], g[-1])
        out.append(ERDDAP_URL + dataset + ".json?"
                   + urllib.parse.quote(",".join(n + sl for n in names), safe="(),:="))
    return out


def parse_erddap(docs, names):
    """ERDDAP table answers -> {(epoch, lat, lon): (value or None, ...)} for `names`, null and NaN as None."""
    out = {}
    for doc in docs:
        try:
            cols, rows = doc["table"]["columnNames"], doc["table"]["rows"]
            it, iy, ix = cols.index("time"), cols.index("latitude"), cols.index("longitude")
            iv = [cols.index(n) for n in names]
            for r in rows:
                t = datetime.fromisoformat(str(r[it]).replace("Z", "+00:00")).timestamp()
                out[(round(t), round(float(r[iy]), 1), round(float(r[ix]) % 360.0, 1))] = tuple(
                    _num(r[i], -math.inf, math.inf) for i in iv)
        except (KeyError, IndexError, TypeError, ValueError):
            raise ForecastError("an answer from the global model that is not a table of %s" % ", ".join(names)) from None
    return out


def erddap_refusal(e):
    """An HTTP refusal from ERDDAP (a urllib HTTPError) as a ForecastError in the server's own words - or BeyondReach
    where it says the time asked is past the end of the dataset's time axis, which is how a model that does not
    forecast that far ahead answers ("... is greater than the axis maximum=...")."""
    try:
        body = e.read(4000).decode("utf-8", "replace")
    except Exception:                                    # noqa: BLE001 - a refusal with no body is still a refusal
        body = ""
    if e.code == 404 and "axis maximum" in body:
        return BeyondReach("no forecast reaches that time yet")
    said = re.search(r'message="([^"\\]{1,200})', body)
    return ForecastError("HTTP %d%s" % (e.code, ": " + said.group(1).strip() if said else ""))


def _corners(nodes, t, south, west, fy, fx):
    """The square's four points at one time as [(weight, values)], or None unless every one is there."""
    out = []
    for lat, wy in ((south, 1.0 - fy), (south + GLOBAL_STEP_DEG, fy)):
        for lon, wx in ((west, 1.0 - fx), ((west + GLOBAL_STEP_DEG) % 360.0, fx)):
            v = nodes.get((round(t), round(lat, 1), round(lon, 1)))
            if v is None or any(x is None for x in v):
                return None
            out.append((wy * wx, v))
    return out


def _blend(nodes, t, times, place, vector):
    """`vector(values)` averaged over the square and the two times: bilinear in space, linear in time."""
    a, b = (_corners(nodes, k, *place) for k in times)
    if a is None or b is None:
        return None
    f = (t - times[0]) / float(times[1] - times[0])
    total = None
    for part, share in ((a, 1.0 - f), (b, f)):
        for w, v in part:
            vec = vector(v)
            total = [x + share * w * y for x, y in zip(total or [0.0] * len(vec), vec)]
    return total


def global_wind(nodes, t, times, place):
    uv = _blend(nodes, t, times, place, lambda v: v)
    if uv is None:
        return None
    speed = _num(math.hypot(*uv), 0.0, WIND_MAX_MS)
    if speed is None:
        return None
    return {"speed_ms": speed, "dir_from_deg": (math.degrees(math.atan2(uv[0], uv[1])) + 180.0) % 360.0,
            "gust_ms": None, "by": "gfs", "issued_t": None, "valid_t": t}


def global_sea(nodes, t, times, place):
    def vector(v):
        a = math.radians(v[2])
        return v[0], v[1], math.sin(a), math.cos(a)
    got = _blend(nodes, t, times, place, vector)
    if got is None:
        return None
    hs, tp = _num(got[0], 0.0, WAVE_MAX_M), _num(got[1], 0.0, PERIOD_MAX_S)
    if hs is None or tp is None:
        return None
    return {"hs_m": hs, "tp_s": max(PERIOD_MIN_S, tp), "tp_est": False,
            "dir_from_deg": math.degrees(math.atan2(got[2], got[3])) % 360.0,
            "by": "ww3", "issued_t": None, "valid_t": t}


# --------------------------------------------------------------------------- #
#  The two together
# --------------------------------------------------------------------------- #
class Forecast:
    """NOAA's forecast at a place and time. `get(url, timeout)` returns a page's text and raises on failure, as
    urllib does. Every page read is kept for a while, so a poll each ten minutes does not fetch each ten minutes."""

    def __init__(self, get, clock=time.time, keep=KEEP):
        self._get, self._clock, self._max = get, clock, keep       # `keep`: the entries each cache holds
        self._lock = threading.Lock()
        self._kept = {"point": {}, "grid": {}, "global": {}}       # each {key: (read at, value)}

    def _keep(self, cache, key, ttl, read):
        """The kept value for `key`, else read() - kept only when it did not raise."""
        now = self._clock()
        with self._lock:
            hit = self._kept[cache].get(key)
        if hit is not None and 0 <= now - hit[0] < ttl:
            return hit[1]
        value = read()
        with self._lock:
            kept = self._kept[cache]
            kept[key] = (now, value)
            while len(kept) > self._max:
                del kept[min(kept, key=lambda k: kept[k][0])]
        return value

    def _json(self, url):
        text = self._get(url, FETCH_TIMEOUT_S)
        try:
            return json.loads(text)
        except ValueError:
            raise ForecastError("an answer that is not JSON") from None

    def _nws_url(self, lat, lon):
        """The page of the forecast cell a place lies in, or None where the Weather Service forecasts no cell."""
        trim = lambda v: ("%.3f" % v).rstrip("0").rstrip(".")      # it redirects a trailing zero

        def read():
            try:
                doc = self._json(NWS_POINTS_URL % (trim(lat), trim(lon)))
            except urllib.error.HTTPError as e:
                if e.code == 404:                                  # "Data Unavailable For Requested Point"
                    return None
                raise
            url = (doc.get("properties") or {}).get("forecastGridData") if isinstance(doc, dict) else None
            if url is None:
                return None                                        # offshore of the grid: the place is known, no cell is
            if not str(url).startswith(NWS_GRID_PREFIX):
                raise ForecastError("a forecast page somewhere else: %r" % (url,))
            return url
        return self._keep("point", (trim(lat), trim(lon)), POINT_TTL_S, read)

    def _nws_grid(self, lat, lon):
        url = self._nws_url(lat, lon)
        if url is None:
            return None
        grid = self._keep("grid", url, GRID_TTL_S, lambda: parse_nws_grid(self._json(url)))
        if self._clock() - grid["issued_t"] > MAX_ISSUE_AGE_S:
            raise ForecastError("a forecast issued over %d h ago" % (MAX_ISSUE_AGE_S // 3600))
        return grid

    def _global(self, dataset, names, step_s, lat, lon, t, depth):
        south, west, fy, fx = _cell(lat, lon)
        t0 = math.floor(t / step_s) * step_s
        times, lats = (t0, t0 + step_s), (south, south + GLOBAL_STEP_DEG)
        lons = (west, (west + GLOBAL_STEP_DEG) % 360.0)
        urls = erddap_urls(dataset, names, times, lats, lons, depth)

        def read():
            try:
                return parse_erddap([self._json(u) for u in urls], names)
            except urllib.error.HTTPError as e:
                raise erddap_refusal(e) from None
        nodes = self._keep("global", (dataset, south, west, t0), GRID_TTL_S, read)
        return nodes, t, times, (south, west, fy, fx)

    def _global_wind(self, lat, lon, t):
        return global_wind(*self._global("ncep_global", ("ugrd10m", "vgrd10m"), WIND_STEP_S, lat, lon, t, False))

    def _global_sea(self, lat, lon, t):
        if abs(lat) > WAVE_LAT_MAX - GLOBAL_STEP_DEG:
            return None
        return global_sea(*self._global("ww3_global", ("Thgt", "Tper", "Tdir"), WAVE_STEP_S, lat, lon, t, True))

    def look(self, lat, lon, t, wind=True, sea=True):
        """What NOAA forecasts at (lat, lon) at `t`, of the wind and the sea asked for:
        {"wind": {speed_ms, dir_from_deg, gust_ms, by, issued_t, valid_t} or None,
         "sea": {hs_m, tp_s, tp_est, dir_from_deg, by, issued_t, valid_t} or None,
         "errors": [what could not be read, in words],
         "beyond": [the sources, keys of LABELS, whose forecast does not reach `t` yet]}
        `by` is a key of LABELS. None with no error is an answer: no forecast covers the place, or none reaches the
        time."""
        out = {"wind": None, "sea": None, "errors": [], "beyond": []}

        def attempt(who, read):
            try:
                return read()
            except BeyondReach:                          # an answer, not a fault: said in `beyond`
                out["beyond"].append(who)
                return None
            except Exception as e:                       # noqa: BLE001 - said in `errors`, never raised to the monitor
                out["errors"].append("%s: %s" % (LABELS[who], e if isinstance(e, ForecastError)
                                                 else "%s: %s" % (type(e).__name__, e)))
                return None
        if not (wind or sea):
            return out
        grid = attempt("nws", lambda: self._nws_grid(lat, lon))
        if grid is not None:
            out["wind"] = nws_wind(grid, t) if wind else None
            out["sea"] = nws_sea(grid, t) if sea else None
        jobs = {}
        if wind and out["wind"] is None:
            jobs["wind"] = ("gfs", lambda: self._global_wind(lat, lon, t))
        if sea and out["sea"] is None:
            jobs["sea"] = ("ww3", lambda: self._global_sea(lat, lon, t))
        if jobs:
            with ThreadPoolExecutor(max_workers=len(jobs)) as ex:
                got = {k: ex.submit(attempt, *job) for k, job in jobs.items()}
            out.update({k: f.result() for k, f in got.items()})
        return out
