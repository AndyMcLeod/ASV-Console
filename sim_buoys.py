"""sim_buoys.py - BUOYS DRIFT IN THE SIMULATOR (2026-12-04).

The optional last item of the plan Andy approved on 2026-12-03 ("chart first, buoys by role"), his pick on 2026-12-04:
"Buoys drift in the sim". A floating buoy lies anywhere within its watch circle - static/js/watchcircles.js: a radius of
its charted depth, WATCH_DEPTH_CAP_M (80 m) at most - and the planner passes outside the circle. Here the SIMULATOR's
buoys move within their circles, laid by the modeled stream at each buoy, so a rehearsal meets each buoy where the
stream has put it rather than where the chart prints it, and records how close her hull came to where it really was.

WHAT THIS DOES:
  * THE BUOYS come from the chart page, in the simulator only (POST /api/sim/buoys): each floating buoy of the page's
    chart model, with its charted position, its watch circle's radius and its name. A buoy whose depth the chart does
    not give has no circle (radius 0): it stays where it is charted. A MOORING buoy moves within its own watch circle;
    the craft lying to it is not modeled.
  * EACH BUOY WITHIN BUOY_NEAR_M OF HER is laid DOWNSTREAM of its charted position - toward the stream's set - at the
    edge of its circle in a stream of BUOY_FULL_KN or more, that share of its radius in a weaker one, and at its
    charted position at slack. It eases there, as a buoy on its chain swings round with the tide (BUOY_TAU_S). The
    stream is asked at a few buoys a tick (BUOY_SAMPLES_PER_TICK); a buoy not asked for BUOY_SETTLED_S - one she has
    just come within reach of - is taken as already lying where the stream lays it now. With the environment switched
    off (a calm run) and where no layer has water, there is no stream: the buoy lies at its charted position.
  * A PASS: each buoy within PASS_NEAR_M of her is watched, and the least clearance between her HULL - a box of her
    length and beam about her position, along her heading - and the buoy's TRUE position is written down once she has
    opened from it again by PASS_DONE_M, or has left PASS_NEAR_M: with the clearance from its CHARTED position at that
    moment, how far it lay off its charted position, and its circle. A clearance under BUOY_BODY_M (a buoy is about a
    meter about) is a STRIKE. She may come back to a buoy: once she has opened PASS_DONE_M and then closes it by
    PASS_DONE_M again, that is another pass.
  * SHE IS PUT SOMEWHERE ELSE - a Reset, a Spawn, a port or vessel switch, each a new boat to the step (`boat`): what the
    last one passed is not hers. The passes, the strikes and the last pass begin again, and the pass she was taken out of
    the middle of is no pass - the jump opened from the buoy, she did not. One exception: a STRIKE she had made and not
    yet opened from is still written down, for the session log. The buoys are kept, and where they lie. (2026-12-14: a
    card at Bellingham read "Erie Harbor No Wake Buoy 143.2 m", two port switches on - and that pass was a Reset's jump.)
  * NOTHING ELSE READS THE TRUE POSITIONS. The planner, the guard, the punch and the chart keep the charted ones: this
    rehearses the chart's own error against the margins the console plans with; it is not a model she is steered by.

Pure: no I/O and no clock of its own. The console hands each step the stream (`field(lat, lon)` -> (kn, set deg) or
None) and her hull; tests/sim_buoys.py drives it with its own.
"""
import math
import threading
import time

BUOY_NEAR_M = 2000.0         # the buoys moved: within this of her (the others keep the offset they had)
BUOY_FULL_KN = 1.0           # a stream of this or more lays a buoy at the edge of its circle
BUOY_TAU_S = 120.0           # how quickly a buoy comes round to where the stream lays it (a time constant)
BUOY_SETTLED_S = 4 * BUOY_TAU_S   # a buoy not asked for this long is taken as lying where the stream lays it now
BUOY_SAMPLES_PER_TICK = 8    # the buoys the stream is asked at, each step, in turn
NEAR_EVERY_S = 5.0           # the buoys near her are gathered again this often ...
NEAR_MOVED_M = 200.0         # ... or once she has moved this far
PASS_NEAR_M = 150.0          # a buoy is watched for a pass within this of her
PASS_DONE_M = 30.0           # a pass is written down once she has opened from its least clearance by this
BUOY_BODY_M = 1.0            # a clearance under this from her hull is a strike
R_MAX_M = 80.0               # no circle is taken as larger than this (watchcircles.js WATCH_DEPTH_CAP_M)
MAX_BUOYS = 5000             # the most kept; beyond it, the ones furthest from her are dropped
PASSES_KEPT = 50             # the passes kept for the page (the session log has every one)
SHOW_MIN_M = 0.5             # a buoy is sent to the page once it lies this far off its charted position
M_PER_DEG = 111320.0         # meters per degree of latitude (asv_console.py M_PER_DEG_LAT)


def _finite(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def _key(lat, lon):
    return "%.6f,%.6f" % (lat, lon)


def en_of(lat0, lon0, lat, lon):
    """(east, north) meters of (lat, lon) from (lat0, lon0) - a local plane, good over a few kilometers."""
    return ((lon - lon0) * M_PER_DEG * math.cos(math.radians(lat0)), (lat - lat0) * M_PER_DEG)


def hull_clearance_m(de, dn, hdg_deg, loa_m, beam_m):
    """The clearance, meters, from a hull - a box `loa_m` by `beam_m` about her position, along `hdg_deg` - to a point
    (de, dn) meters east and north of her position. 0 inside it. With no heading, a disc of half her length."""
    if not _finite(hdg_deg):
        return max(0.0, math.hypot(de, dn) - max(loa_m, beam_m) / 2.0)
    h = math.radians(hdg_deg)
    along = de * math.sin(h) + dn * math.cos(h)
    across = de * math.cos(h) - dn * math.sin(h)
    return math.hypot(max(0.0, abs(along) - loa_m / 2.0), max(0.0, abs(across) - beam_m / 2.0))


def target_offset(r_m, kn, set_deg):
    """Where the stream lays a buoy of circle `r_m`: (east, north) meters off its charted position - toward the set, its
    whole radius at BUOY_FULL_KN or more, that share of it below. (0, 0) at slack or with no stream."""
    if not (_finite(kn) and kn > 0 and _finite(r_m) and r_m > 0):
        return 0.0, 0.0
    d = r_m * min(1.0, kn / BUOY_FULL_KN)
    s = math.radians(set_deg if _finite(set_deg) else 0.0)
    return d * math.sin(s), d * math.cos(s)


class SimBuoys:
    """The simulator's floating buoys, where the stream has laid them, and her passes by them. Thread-safe: the page
    loads them on an HTTP thread, the engine steps them on its own."""

    def __init__(self):
        self._lock = threading.Lock()
        self._b = {}                 # key -> {lat, lon, r, name, de, dn, t, pass}
        self._t = 0.0                # the store's own clock: the steps' dt summed
        self._near = []              # keys within BUOY_NEAR_M of her, as last gathered
        self._near_at = None         # (t, lat, lon) they were gathered at
        self._rr = 0                 # whose turn it is to be asked the stream
        self._pos = None             # her last position
        self._passes = []            # the latest PASSES_KEPT passes, oldest first
        self._n_passes = 0
        self._strikes = 0
        self._boat = None            # the boat the last step was for: another is one put down somewhere (_put_down)
        self.error = None            # the last step's failure, if it failed (the console's tick never does)

    # -- the buoys -------------------------------------------------------------------------------------------------- #
    def load(self, buoys):
        """Add or refresh buoys: a list of {lat, lon, r, name}. A buoy already held keeps where it lies (its radius
        and name are refreshed). Returns {"taken", "skipped", "held"}; raises ValueError for a body that is not a list."""
        if not isinstance(buoys, list):
            raise ValueError("buoys must be a list of {lat, lon, r, name}")
        taken = skipped = 0
        with self._lock:
            for q in buoys:
                if not isinstance(q, dict):
                    skipped += 1
                    continue
                lat, lon, r = q.get("lat"), q.get("lon"), q.get("r", 0)
                if not (_finite(lat) and _finite(lon) and -90 <= lat <= 90 and -180 <= lon <= 180):
                    skipped += 1
                    continue
                r = min(R_MAX_M, max(0.0, float(r))) if _finite(r) else 0.0
                name = q.get("name")
                name = str(name)[:40] if isinstance(name, str) and name.strip() else None
                k = _key(lat, lon)
                b = self._b.get(k)
                if b is None:
                    self._b[k] = {"lat": float(lat), "lon": float(lon), "r": r, "name": name,
                                  "de": 0.0, "dn": 0.0, "t": None, "pass": None}
                else:
                    b["r"], b["name"] = r, name or b["name"]
                    if r == 0:
                        b["de"] = b["dn"] = 0.0
                taken += 1
            if len(self._b) > MAX_BUOYS:
                p = self._pos
                keys = sorted(self._b, key=(lambda k: 0.0) if p is None else
                              (lambda k: math.hypot(*en_of(p[0], p[1], self._b[k]["lat"], self._b[k]["lon"]))))
                for k in keys[MAX_BUOYS:]:
                    del self._b[k]
            self._near_at = None             # gathered again on the next step
            held = len(self._b)
        return {"taken": taken, "skipped": skipped, "held": held}

    def clear(self):
        with self._lock:
            self._b.clear()
            self._near, self._near_at, self._passes = [], None, []

    def true_position(self, lat, lon):
        """(lat, lon) of the buoy charted at (lat, lon) as the stream has laid it, or None for a buoy not held."""
        with self._lock:
            b = self._b.get(_key(lat, lon))
            if b is None:
                return None
            return self._true(b)

    @staticmethod
    def _true(b):
        return (b["lat"] + b["dn"] / M_PER_DEG,
                b["lon"] + b["de"] / (M_PER_DEG * math.cos(math.radians(b["lat"]))))

    # -- a step ----------------------------------------------------------------------------------------------------- #
    def step(self, dt, lat, lon, hdg_deg, field, loa_m, beam_m, wall=None, boat=None):
        """Advance `dt` seconds with her at (lat, lon) on `hdg_deg`: lay the buoys near her, watch the passes. `field`
        is the stream: field(lat, lon) -> (kn, set deg) or None. `boat` is the simulator the step is for: another than the
        last step's is a boat put down somewhere, not sailed there (_put_down). Returns the passes finished on this
        step."""
        if not (_finite(lat) and _finite(lon)):
            return []
        dt = max(0.0, float(dt)) if _finite(dt) else 0.0
        done = []
        with self._lock:
            self._t += dt
            if boat is not self._boat:
                self._boat = boat
                done = self._put_down(wall)
            self._pos = (lat, lon)
            if not self._b:
                return done
            na = self._near_at
            if (na is None or self._t - na[0] >= NEAR_EVERY_S
                    or math.hypot(*en_of(na[1], na[2], lat, lon)) >= NEAR_MOVED_M):
                self._near = [k for k, b in self._b.items()
                              if math.hypot(*en_of(lat, lon, b["lat"], b["lon"])) <= BUOY_NEAR_M]
                self._near_at = (self._t, lat, lon)
            near = self._near
            # (the stream at a few buoys, in turn)
            n = len(near)
            for i in range(min(BUOY_SAMPLES_PER_TICK, n)):
                b = self._b.get(near[(self._rr + i) % n])
                if b is not None:
                    self._lay(b, field)
            self._rr = (self._rr + BUOY_SAMPLES_PER_TICK) % n if n else 0
            # (the passes: her hull against each buoy's true position)
            for k in near:
                b = self._b.get(k)
                if b is None:
                    continue
                tl, tn = self._true(b)
                de, dn = en_of(lat, lon, tl, tn)
                p = b["pass"]
                if math.hypot(de, dn) > PASS_NEAR_M:
                    if p is not None and not p.get("done"):
                        done.append(self._record(b, p, wall))
                    b["pass"] = None
                    continue
                c = hull_clearance_m(de, dn, hdg_deg, loa_m, beam_m)
                if p is None or (p.get("done") and c < p["far"] - PASS_DONE_M):
                    p = b["pass"] = {"min": math.inf}
                if p.get("done"):
                    p["far"] = max(p["far"], c)
                elif c < p["min"]:
                    ce, cn = en_of(lat, lon, b["lat"], b["lon"])
                    p.update({"min": c, "chart": hull_clearance_m(ce, cn, hdg_deg, loa_m, beam_m),
                              "off": math.hypot(b["de"], b["dn"])})
                elif c > p["min"] + PASS_DONE_M:
                    done.append(self._record(b, p, wall))
                    b["pass"] = {"done": True, "far": c}
        return done

    def _put_down(self, wall):
        """A NEW BOAT: what the last one passed is not hers, and the passes begin again (the module's header). Returns the
        strike she was taken from the middle of, if there was one, for the session log."""
        cut = []
        for b in self._b.values():
            p, b["pass"] = b["pass"], None
            if p is not None and not p.get("done") and p["min"] < BUOY_BODY_M:
                cut.append(self._record(b, p, wall))
        self._passes, self._n_passes, self._strikes = [], 0, 0
        return cut

    def _lay(self, b, field):
        """Ease buoy `b` toward where the stream at it lays it."""
        if not b["r"]:
            b["de"] = b["dn"] = 0.0
            b["t"] = self._t
            return
        try:
            f = field(b["lat"], b["lon"])
        except Exception:                    # (the console's field never raises; a test's might)
            f = None
        kn = f[0] if f else None
        sd = f[1] if f and len(f) > 1 else None
        tx, ty = target_offset(b["r"], kn, sd)
        age = None if b["t"] is None else self._t - b["t"]
        if age is None or age >= BUOY_SETTLED_S:
            b["de"], b["dn"] = tx, ty
        else:
            a = 1.0 - math.exp(-age / BUOY_TAU_S)
            b["de"] += (tx - b["de"]) * a
            b["dn"] += (ty - b["dn"]) * a
        b["t"] = self._t

    def _record(self, b, p, wall):
        rec = {"name": b["name"], "lat": round(b["lat"], 6), "lon": round(b["lon"], 6),
               "hull_m": round(p["min"], 1), "chart_hull_m": round(p["chart"], 1),
               "off_m": round(p["off"], 1), "r_m": round(b["r"], 1),
               "strike": p["min"] < BUOY_BODY_M, "t": round(time.time() if wall is None else wall, 1)}
        self._n_passes += 1
        if rec["strike"]:
            self._strikes += 1
        rec["n"] = self._n_passes
        self._passes.append(rec)
        del self._passes[:-PASSES_KEPT]
        return rec

    # -- what the page is sent -------------------------------------------------------------------------------------- #
    def telemetry(self, last=3):
        """The frame's block, or None with no buoys: {held, near, off: [[lat, lon, de, dn], ...] for each near buoy
        lying SHOW_MIN_M or more off its charted position, passes, strikes, last: the latest `last` passes}."""
        with self._lock:
            if not self._b:
                return None
            off = []
            for k in self._near:
                b = self._b.get(k)
                if b is not None and math.hypot(b["de"], b["dn"]) >= SHOW_MIN_M:
                    off.append([round(b["lat"], 6), round(b["lon"], 6), round(b["de"], 1), round(b["dn"], 1)])
            out = {"held": len(self._b), "near": len(self._near), "off": off,
                   "passes": self._n_passes, "strikes": self._strikes,
                   "last": [dict(r) for r in self._passes[-last:]] if last else []}
            if self.error:
                out["error"] = self.error
            return out
