"""tests/currents.py - the surface-current readout at the vessel's own position.

Andy's ask (2026-08-10): "implement the current module from the transit calculator
project ... use asv position for reference." `currents.py` is VENDORED (Fuel ->
Transit -> here, see its header), so this suite deliberately does NOT re-test the
model maths - the source projects own that, and duplicating it here would just be a
third copy to drift. What it tests is THE CONSOLE'S OWN WIRING, which is new:

  * the monitor NEVER blocks and NEVER raises - a request or a telemetry tick that
    waits on a multi-megabyte OPeNDAP read would stall the console mid-run;
  * every way a reading can fail to be live is SAID, not smoothed into a number or a
    bare dash: no cycle cached, no model water at the position, a value projected by
    tidal cycles because no frame covers now, or a refusal past the projection cap;
  * a PROJECTED value is flagged as an estimate, because a guess that reads like a
    measurement is worse than no reading at all;
  * the reading is fed the VESSEL'S position, and travels on the state so the card
    and any future consumer read the same answer;
  * it is NOT sim-gated. A real hull sits in real water; the wind rows are sim-only
    because the simulator invents the wind, but nobody invents the tide;
  * a node of the model that holds NO CURRENT - a value that is not a number, an
    infinity, a fill written as a large number of either sign - is passed over as
    land is, so it reaches neither the reading nor the simulator's set (6g to 6j, J),
    and a reading that is not a number puts no set on a real link's frame (H2).

    python tests/currents.py      # exit 0 = pass, 1 = fail

NETWORK: the checks that drive the real console run it with NO position feed or use
whatever cache exists, so none of them REQUIRES a NOAA fetch to pass. A check that
would need the network says so and degrades to a skip rather than a false failure -
a suite that fails on a train is a suite people stop running.

PROVEN BY MUTATION (verified by mutation, table in the commit): swallow the projection flag and 4
fails; let _sample raise instead of returning a refusal and 2 fails; sim-gate the
snapshot and 6 fails; report a projected value without the flag and 5 fails.

CHECK 9, 2026-12-16, on sidecar copies of the console. It fails when the state drops `current`, makes it null, turns its
`ok` over, names another source, carries the wind's reading, another speed or another note, or keeps the first reading
it had; when `current` is dropped or names another source while a cycle lands between the reads; and when /api/currents
never gives one reading twice running. It passes on the console as it is, and with a forecast cycle landing before the
state is read, after it, at both, or at each of the first six reads.
"""

import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)

fails = 0
ran = 0


# --- crash guard: a throw outside a check() must still REPORT ------------------------
STATE = None                               # the console's state folder, once made (below) - removed on a crash too


def _crash_report(t, e, tb):
    import shutil
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (t.__name__, e))
    print("".join(traceback.format_exception(t, e, tb))[-600:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    # ⚠ FLUSH BEFORE os._exit — WITHOUT THIS THE GUARD REPORTED NOTHING AT ALL. `os._exit`
    # skips interpreter shutdown: no atexit, and NO STDOUT FLUSH, so the lines above were
    # written into a buffer that was then discarded. The suite exited 1 with an empty tail,
    # which is exactly the "no FAIL lines and a dead process are indistinguishable" failure
    # this guard exists to prevent, reintroduced by the guard itself. `os._exit` is still
    # right here — a console subprocess may be mid-teardown and a clean exit can hang on
    # it — so flush first, then go.
    sys.stdout.flush()
    sys.stderr.flush()
    if STATE is not None:                  # ConsoleState removes it through atexit, which os._exit skips
        shutil.rmtree(STATE.dir, ignore_errors=True)
    if "_cache_dir" in globals():          # 6e's OFS cache folder, made at module level below
        shutil.rmtree(_cache_dir, ignore_errors=True)
    if "_box_dir" in globals():            # 6f's, the same
        shutil.rmtree(_box_dir, ignore_errors=True)
    if "_bad_dir" in globals():            # 6g's, the same
        shutil.rmtree(_bad_dir, ignore_errors=True)
    os._exit(1)


sys.excepthook = _crash_report


def check(name, cond, detail=""):
    global fails, ran
    ran += 1
    print(("  ok   " if cond else "  FAIL ") + name + ("   [" + detail + "]" if detail else ""))
    if not cond:
        fails += 1


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def api(port, path, timeout=10):
    url = "http://127.0.0.1:%d%s" % (port, path)
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode())


print("Surface currents at the vessel position - the console's wiring, not the model:")

# --- 1-4: the monitor in isolation, no console, no network --------------------------- #
import asv_console as A                                     # noqa: E402

# 1. A monitor with no cycle and no position must answer, not raise and not block.
{
    "note": "constructed at import in the console; here we use the shipped instance"
}
snap = A.CURRENTS.snapshot()
check("1. the monitor answers before any fix, without raising",
      isinstance(snap, dict) and "ok" in snap,
      "snapshot=" + json.dumps(snap)[:90])

# 2. THE REFUSAL PATH IS A RETURN, NOT AN EXCEPTION. _sample runs on a background
# thread whose death would freeze the reading at whatever it last held - silently, and
# in the direction that makes a stale current look current.
mon = A.CurrentsMonitor.__new__(A.CurrentsMonitor)           # no thread, no network
mon._ofs = "dbofs"
mon._cur = None
res = mon._sample(38.78965, -75.16094)
check("2. with no cycle cached the sample REFUSES in words, and does not throw",
      res.get("ok") is False and "cycle" in (res.get("note") or ""),
      json.dumps(res))


class _FakeCur(object):
    """Stands in for currents.Currents so the failure paths are reachable offline."""
    tag = "dbofs_fake_t00z"

    def __init__(self, vals, shift=0.0, raises=None):
        self._v, self._s, self._raises = vals, shift, raises
        import datetime as dt
        self.start = dt.datetime(2026, 8, 14, 13, 0, tzinfo=dt.timezone.utc)
        self.end = dt.datetime(2026, 8, 16, 18, 0, tzinfo=dt.timezone.utc)

    def at_best(self, lat, lon, when):
        if self._raises:
            raise self._raises
        return self._v, self._s


# 3. NO MODEL WATER is its own answer. The position is inside the box but on a land or
# masked node - a real case in a one-cell channel - and it must not read as slack water.
mon._cur = _FakeCur(None)
res = mon._sample(38.78965, -75.16094)
check("3. a position with no model water refuses, and never reads as 0.00 kn",
      res.get("ok") is False and "water" in (res.get("note") or "")
      and "speed_kn" not in res,
      json.dumps(res))

# 4. A LIVE FRAME: values through, projection flag zero, and the cycle span carried so
# the operator can see WHAT was read rather than trusting a bare number.
mon._cur = _FakeCur((1.234, 285.34, 0.0, 0.0), 0.0)
res = mon._sample(38.78965, -75.16094)
check("4. a real frame reports speed, set and the cycle span it came from",
      res.get("ok") is True and abs(res["speed_kn"] - 1.23) < 0.01
      and abs(res["set_deg"] - 285.3) < 0.05 and res["projected_h"] == 0.0
      and res.get("cycle_start_utc") and res.get("cycle_end_utc"),
      json.dumps(res))

# 5. A PROJECTED value is flagged BOTH ways - a machine-readable number and words a
# human reads. The module projects by whole M2 cycles when no frame covers now; that is
# an estimate (0.14-0.21 kt RMS in the source project's own measurement) and must never
# be presented as a reading.
mon._cur = _FakeCur((0.8, 120.0, 0.0, 0.0), -12.42)
res = mon._sample(38.78965, -75.16094)
check("5. a tidally-projected value carries projected_h AND says so in words",
      res.get("ok") is True and abs(res["projected_h"] + 12.42) < 0.01
      and "project" in (res.get("note") or "").lower(),
      json.dumps(res))

# 5b. ... and the ACCEPTANCE half: a live frame must NOT be labeled an estimate. A
# flag that is always on is the same as no flag.
mon._cur = _FakeCur((0.8, 120.0, 0.0, 0.0), 0.0)
res = mon._sample(38.78965, -75.16094)
check("5b. ... while a live frame carries no projection note",
      res.get("ok") is True and res["projected_h"] == 0.0 and not res.get("note"),
      json.dumps(res))

# 6. PAST THE CAP the module raises ValueError - a guess has a range beyond which it
# stops being one. That must surface as a refusal, not as a dead background thread.
mon._cur = _FakeCur(None, raises=ValueError("13.0 h is 4 cycles, past the 3-cycle cap"))
res = mon._sample(38.78965, -75.16094)
check("6. past the projection cap the refusal is reported, not raised",
      res.get("ok") is False and "cap" in (res.get("note") or ""),
      json.dumps(res))

# 6b. Any OTHER exception is contained too. The thread must outlive a surprise.
mon._cur = _FakeCur(None, raises=RuntimeError("boom"))
res = mon._sample(38.78965, -75.16094)
check("6b. an unexpected error is contained, and named by type",
      res.get("ok") is False and "RuntimeError" in (res.get("note") or ""),
      json.dumps(res))

# 6c. A CYCLE WITH A HOLE is the one FRAME refusal the shared reader still makes (2026-10-07: it reads 3-hourly
# models now, so the old "frames are not hourly" can no longer happen, and New Castle's gomofs is readable). The
# message is the READER'S OWN - raised by the vendored frame_order on a cycle missing a frame, not typed here - so
# this fails if either side changes its words. Paired with the acceptance: 3-hourly frames are NOT refused, and a
# position outside the model still reads as outside.
import threading as _th                                     # noqa: E402
mon._lock, mon._last, mon._tag, mon._cur, mon._ofs = _th.Lock(), {}, None, None, "gomofs"
try:
    A.currents.frame_order([0.0, 3 * 3600.0, 9 * 3600.0])   # 0 h, 3 h, then 9 h: frame 6 h missing
    hole = None
except RuntimeError as e:
    hole = e


def _raising(exc):
    def f(*a, **k):
        raise exc
    return f


_real_ensure = A.currents.ensure_cycle_covering
try:
    A.currents.ensure_cycle_covering = _raising(hole or RuntimeError("frame_order raised nothing"))
    why_hole = mon._ensure_cycle(43.073, -70.71)
    note_hole = mon._last.get("note")
    A.currents.ensure_cycle_covering = _raising(RuntimeError("bbox does not overlap the model box (x)"))
    why_out = mon._ensure_cycle(43.073, -70.71)
finally:
    A.currents.ensure_cycle_covering = _real_ensure
try:
    three_hourly = A.currents.frame_order([0.0, 3 * 3600.0, 6 * 3600.0, 9 * 3600.0])
except RuntimeError as e:                                   # a reader that refuses 3-hourly again: a FAIL, named
    three_hourly = "refused: %s" % e
check("6c. a cycle missing a frame is named in words - the gap and where - while a 3-hourly cycle is read, not "
      "refused; outside the model still reads as outside",
      hole is not None and why_hole == note_hole
      and why_hole == "gomofs cycle is missing frames - a gap of 6.00 h at 2016-01-01T03:00:00Z"
      and three_hourly == [0, 1, 2, 3] and why_out == "gomofs does not cover this position",
      "hole %r; 3-hourly order %r; outside %r" % (why_hole, three_hourly, why_out))

# ── 6d. THE LOOK DOES NOT HOLD THE PASS (the 2026-10-16 review, finding 12) ──────────────────────────────────────
# currents._get tries a stalled THREDDS four times at 180 s, in series, with no deadline, and the look ran on the
# monitor's thread AHEAD of the sample: a server that accepted and never answered froze the readout for 24 minutes.
# A look that has not answered in CYCLE_WAIT_S is left to go on behind the pass, said in the readout; a pass due while
# it runs waits for it and starts no other; the pass after it finishes collects its answer.
from datetime import datetime as _dt, timezone as _tz                 # noqa: E402
from pathlib import Path as _Path                                    # noqa: E402


def _bare_monitor(ofs):
    m = A.CurrentsMonitor.__new__(A.CurrentsMonitor)                 # no thread, no network (as `mon` above)
    m._lock, m._last, m._tag, m._cur, m._ofs, m._box_at = _th.Lock(), {}, None, None, ofs, None
    m._no_cycle_why, m._sampled_at, m._error, m._sources = None, None, None, None
    m._force, m._look, m._relook, m._aside = _th.Event(), None, False, set()
    m._why_no_cycle = lambda: None                                   # no probe GET
    return m


gate = _th.Event()
looks = {"n": 0}


def _slow_ensure(*a, **k):
    looks["n"] += 1
    gate.wait(10)
    return None, False


W = _bare_monitor("gomofs")
W.CYCLE_WAIT_S = 0.3
A.currents.ensure_cycle_covering = _slow_ensure
try:
    t0 = time.time()
    W._pass((43.073, -70.71), True)
    took = time.time() - t0
    note_out, sampled_out = W._no_cycle_why, W._sampled_at
    snap_out = dict(W._last)
    W._pass((43.073, -70.71), True)                                  # due again while the look runs: waits, no second look
    n_looks = looks["n"]
    gate.set()
    W._look["thread"].join(2.0)
    W._pass((43.073, -70.71), False)                                 # not due: collects the finished look
    note_after, look_after = W._no_cycle_why, W._look
finally:
    A.currents.ensure_cycle_covering = _real_ensure
    gate.set()
check("6d. A LOOK THAT HAS NOT ANSWERED goes on behind the pass: the pass returns within the wait (0.3 s here), the "
      "reading is sampled and says the look is still out; a pass due while it runs starts no second look; the pass after "
      "it finishes collects its answer (none: no cycle)",
      took < 1.5 and "has not answered" in (note_out or "") and sampled_out is not None
      and "has not answered" in (snap_out.get("note") or "") and n_looks == 1 and note_after is None and look_after is None,
      "pass took %.2f s; note %r; sampled %s; reading note %r; looks %d; after %r / %r"
      % (took, note_out, sampled_out is not None, snap_out.get("note"), n_looks, note_after, look_after))

# ── 6e. A CYCLE THAT CANNOT BE READ IS SET ASIDE (finding 13) ───────────────────────────────────────────────────────
# The reader writes <tag>_meta.json before <tag>_uv.bin.gz. A console killed between the two left a cycle every look
# returned (covering_cycle reads the meta alone), Currents(tag) refused, and she had no model current for as long as its
# span covered now. Its files are renamed .unreadable, the look says so, and it is fetched again - at once the first
# time, at the next look after that.
_cache_dir = tempfile.mkdtemp(prefix="asv-ofs-cache-")
_real_cache, _real_remote = A.currents.CACHE, A.currents.remote_cycle_covering
remote = {"n": 0}


def _no_remote(*a, **k):
    remote["n"] += 1
    return None


def _stuck_meta(tag):
    now = _dt.now(_tz.utc)
    t0 = (now - A.currents.EPOCH).total_seconds()
    meta = {"date": tag.split("_")[1], "cycle": tag.split("_t")[-1], "lat0": 42.0, "lon0": -72.0, "dlat": 0.1, "dlon": 0.1,
            "ny": 30, "nx": 30, "times": [t0 - 6 * 3600 + h * 3600 for h in range(13)], "mask": []}
    (_Path(_cache_dir) / ("%s_meta.json" % tag)).write_text(json.dumps(meta), encoding="utf8")


TAG = "gomofs_20261016_t00z"
M = _bare_monitor("gomofs")
try:
    A.currents.CACHE = _Path(_cache_dir)
    A.currents.remote_cycle_covering = _no_remote
    _stuck_meta(TAG)
    why1 = M._ensure_cycle(43.073, -70.71)                            # the meta alone: Currents(tag) cannot read it
    relook1, files1 = M._relook, sorted(os.listdir(_cache_dir))
    M._relook = False
    why2 = M._ensure_cycle(43.073, -70.71)                            # nothing cached now: a fetch is asked for
    asked = remote["n"]
    _stuck_meta(TAG)                                                 # the same cycle, unreadable again
    why3 = M._ensure_cycle(43.073, -70.71)
    relook3 = M._relook
finally:
    A.currents.CACHE, A.currents.remote_cycle_covering = _real_cache, _real_remote
    shutil.rmtree(_cache_dir, ignore_errors=True)
check("6e. A CYCLE WHOSE DATA FILE IS MISSING is set aside - its meta renamed .unreadable, the look saying so and that "
      "it is fetched again now - so the next look finds nothing cached and asks NOAA for one; the same cycle unreadable "
      "a second time is set aside again but not looked for at once (the next look, not every pass)",
      why1 is not None and "could not be read" in why1 and "set aside" in why1 and relook1 is True
      and files1 == ["%s_meta.json.unreadable" % TAG] and M._cur is None
      and why2 is None and asked == 1 and why3 is not None and "at the next look" in why3 and relook3 is False,
      "first %r (relook %s, files %s); second %r asked NOAA %d time(s); third %r (relook %s)"
      % (why1, relook1, files1, why2, asked, why3, relook3))

# ── 6f. THE SAME CYCLE, FETCHED AGAIN FOR WHERE SHE IS NOW ──────────────────────────────────────────────────────────
# A cycle is cached as a box round the boat under the cycle's own name. Moved out of it, she had the box fetched again under
# that same name, and the monitor, comparing names alone, kept the old box in memory: an overnight run 80 km from where the
# page was opened read "no model water at this position" for six hours, while the file on disk covered her. The real look and
# the real reader over two files written here; only the fetch is a stand-in.
import gzip as _gzip                                                 # noqa: E402
import struct as _struct                                             # noqa: E402

_box_dir = tempfile.mkdtemp(prefix="asv-ofs-box-")
BOX_TAG = "gomofs_20261220_t00z"
PLACE_A, PLACE_B = (42.62, -68.99), (41.96, -69.45)
fetches, opened = [], []


def _write_box(lat, lon, east_ms):
    now_s = (_dt.now(_tz.utc) - A.currents.EPOCH).total_seconds()
    ny = nx = 9
    meta = {"date": "20261220", "cycle": "00z", "lat0": lat - 0.4, "lon0": lon - 0.4, "dlat": 0.1, "dlon": 0.1, "ny": ny, "nx": nx,
            "times": [now_s - 3600 * 6, now_s + 3600 * 6], "mask": [1] * (ny * nx)}
    (_Path(_box_dir) / ("%s_meta.json" % BOX_TAG)).write_text(json.dumps(meta), encoding="utf8")
    frame = [east_ms] * (ny * nx) + [0.0] * (ny * nx)
    with _gzip.open(_Path(_box_dir) / ("%s_uv.bin.gz" % BOX_TAG), "wb") as fh:
        fh.write(_struct.pack(">%df" % (2 * len(frame)), *(frame * 2)))


def _fetch_box(ofs, datestr, cycle, bbox, cache=None, quiet=False):
    fetches.append(bbox)
    _write_box((bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2, 0.1 * len(fetches))


class _CountedCurrents(A.currents.Currents):
    def __init__(self, *a, **k):
        opened.append(k.get("tag"))
        super().__init__(*a, **k)


B6 = _bare_monitor("gomofs")
_keep6 = (A.currents.CACHE, A.currents.remote_cycle_covering, A.currents.fetch_cycle, A.currents.Currents)
try:
    A.currents.CACHE = _Path(_box_dir)
    A.currents.remote_cycle_covering = lambda *a, **k: ("20261220", "00z", [])
    A.currents.fetch_cycle, A.currents.Currents = _fetch_box, _CountedCurrents
    B6._ensure_cycle(*PLACE_A)
    at_a, key_a = B6._ofs_sample(*PLACE_A), B6._ofs_provider()[2]
    B6._ensure_cycle(*PLACE_A)                                       # nothing new on disk: not read again
    opened_a = len(opened)
    B6._ensure_cycle(*PLACE_B)                                       # moved: the same cycle's name, another box
    at_b, key_b, tag_b = B6._ofs_sample(*PLACE_B), B6._ofs_provider()[2], B6._tag
finally:
    (A.currents.CACHE, A.currents.remote_cycle_covering, A.currents.fetch_cycle, A.currents.Currents) = _keep6
    shutil.rmtree(_box_dir, ignore_errors=True)
check("6f. MOVED OUT OF THE BOX, the same cycle fetched again for where she is now is READ: her stream there, not 'no model "
      "water at this position'; the stations' calibration is worked out again for it (its key moves); and a look that "
      "finds the file unchanged does not read it again",
      at_a.get("ok") is True and abs(at_a["speed_kn"] - 0.19) < 0.02 and opened_a == 1 and len(fetches) == 2
      and tag_b == BOX_TAG and at_b.get("ok") is True and abs(at_b["speed_kn"] - 0.39) < 0.02 and key_a != key_b,
      "at A %r; read %d time(s) there; fetched %d; at B %r; keys %r / %r" % (at_a, opened_a, len(fetches), at_b, key_a, key_b))

# ── 6g-6j. A NODE THAT HOLDS NO CURRENT IS NOT READ AS ONE (2027-01-02) ──────────────────────────────────────────────
# The reader passed over a node only where it held NOAA's own fill, -99999. A value that is not a number, an infinity,
# or a fill written as a large number of either sign (the netCDF library's own default is 9.97e36) was taken for that
# node's current. One such node of the four round her made the answer not a number, or a stream of thousands of knots.
# NOAA's files held none of these when one frame of each of its thirteen regulargrid models was read on 2027-01-02, so
# the fault waits for a file that does. The REAL look and reader here, over boxes written to a folder of this suite's own: every
# node 0.5 m/s east in both frames, but the nodes named, which hold something else. She lies in the middle of a cell, so
# each of its four nodes weighs a quarter.
_bad_dir = tempfile.mkdtemp(prefix="asv-ofs-bad-")
BAD_LAT0, BAD_LON0, BAD_D, BAD_N = 42.0, -70.0, 0.1, 10
BAD_AT = (BAD_LAT0 + 4.5 * BAD_D, BAD_LON0 + 4.5 * BAD_D)
CELL = ((4, 4), (4, 5), (5, 4), (5, 5))                               # the four nodes round her, as (row, column)
NAN, INF = float("nan"), float("inf")
NC_FILL = 9.969209968386869e36                                       # the netCDF library's default fill for a float
_bad_made = []


def _bad_box(u_bad=None, v_bad=None, nodes=CELL[:1]):
    """A monitor (no thread, no network) whose own look has read a 10 by 10 box of water: 0.5 m/s east at every node,
    but `nodes`, which hold `u_bad` east and `v_bad` north (None: as the other nodes)."""
    tag = "bad%02d_20270102_t00z" % len(_bad_made)
    _bad_made.append(tag)
    folder = _Path(_bad_dir) / tag                                   # one cycle to a folder: a look takes the newest it finds
    folder.mkdir()
    now_s = (_dt.now(_tz.utc) - A.currents.EPOCH).total_seconds()
    n = BAD_N * BAD_N
    meta = {"date": "20270102", "cycle": "00z", "lat0": BAD_LAT0, "lon0": BAD_LON0, "dlat": BAD_D, "dlon": BAD_D,
            "ny": BAD_N, "nx": BAD_N, "times": [now_s - 6 * 3600, now_s + 6 * 3600], "mask": [1] * n}
    (folder / ("%s_meta.json" % tag)).write_text(json.dumps(meta), encoding="utf8")
    u, v = [0.5] * n, [0.0] * n
    for row, col in nodes:
        if u_bad is not None:
            u[row * BAD_N + col] = u_bad
        if v_bad is not None:
            v[row * BAD_N + col] = v_bad
    frame = u + v
    with _gzip.open(folder / ("%s_uv.bin.gz" % tag), "wb") as fh:
        fh.write(_struct.pack(">%df" % (2 * len(frame)), *(frame * 2)))
    m = _bare_monitor("gomofs")
    A.currents.CACHE = folder
    m._ensure_cycle(*BAD_AT)
    return m


def _read(mon):
    """What the reader answers where she lies, now: (east, north) in m/s, None for no water there, or a throw's words."""
    try:
        got = mon._cur.at(BAD_AT[0], BAD_AT[1], _dt.now(_tz.utc))
    except Exception as e:                                           # a throw is an answer too, and a wrong one
        return "THREW %s: %s" % (type(e).__name__, e)
    return None if got is None else (got[2], got[3])


def _is_uv(got, east, north):
    return isinstance(got, tuple) and abs(got[0] - east) <= 1e-6 and abs(got[1] - north) <= 1e-6


NO_CURRENT = [("not a number", NAN, None), ("not a number, north alone", None, NAN), ("an infinity", INF, None),
              ("minus infinity, north alone", None, -INF), ("NOAA's own fill, -99999", -99999.0, -99999.0),
              ("the netCDF library's fill, 9.97e36", NC_FILL, NC_FILL), ("1e20", 1e20, 1e20), ("9999", 9999.0, 9999.0),
              ("999", 999.0, None), ("99", 99.0, None), ("-9999", -9999.0, -9999.0), ("-999, north alone", None, -999.0),
              ("-99", -99.0, None)]
_keep_bad = (A.currents.CACHE, A.currents.remote_cycle_covering)
try:
    A.currents.remote_cycle_covering = _no_remote
    one_bad = [(name, _read(_bad_box(bu, bv))) for name, bu, bv in NO_CURRENT]
    two_bad = _read(_bad_box(NAN, NAN, (CELL[0], CELL[3])))
    fast = _read(_bad_box(10.0, None))
    at_bound = [_read(_bad_box(50.0, None)), _read(_bad_box(-50.0, None)),
                _read(_bad_box(None, 50.0)), _read(_bad_box(None, -50.0))]
    past_bound = [_read(_bad_box(50.5, None)), _read(_bad_box(-50.5, None)),
                  _read(_bad_box(None, 50.5)), _read(_bad_box(None, -50.5))]
    none_nan, none_fill = _read(_bad_box(NAN, NAN, CELL)), _read(_bad_box(NC_FILL, NC_FILL, CELL))
    M_none = (_bad_box(NAN, NAN, CELL))
    said_none, field_none = M_none._ofs_sample(*BAD_AT), M_none.field_at(*BAD_AT)
    M_clean, M_fill, M_nan = (_bad_box()), (_bad_box(NC_FILL, NC_FILL)), (_bad_box(NAN, None))
    read_clean, read_fill, read_nan = (m._ofs_sample(*BAD_AT) for m in (M_clean, M_fill, M_nan))
    field_clean, field_fill, field_nan = (m.field_at(*BAD_AT) for m in (M_clean, M_fill, M_nan))
    MON_CLEAN, MON_NAN, MON_9999, MON_FILL = _bad_box(), _bad_box(NAN, None), _bad_box(9999.0, 9999.0), _bad_box(NC_FILL, NC_FILL)
finally:
    A.currents.CACHE, A.currents.remote_cycle_covering = _keep_bad
    shutil.rmtree(_bad_dir, ignore_errors=True)
wrong_g = ["%s read as %s" % (name, got) for name, got in one_bad if not _is_uv(got, 0.5, 0.0)]
check("6g. ONE NODE OF THE FOUR ROUND HER HOLDING NO CURRENT is passed over, and the other three answer, 0.5 m/s east: "
      "a value that is not a number, an infinity, NOAA's own fill, the netCDF library's, and a fill written as a large "
      "number of either sign, east or north alone or both; two such nodes of the four, and the other two answer",
      len(one_bad) == 13 and not wrong_g and _is_uv(two_bad, 0.5, 0.0),
      "%s; two of the four %s" % ("; ".join(wrong_g) or "all 13 read 0.5 m/s east", two_bad))
check("6h. ... AND A REAL STREAM IS STILL READ, HOWEVER FAST: a node at 10 m/s is a quarter of her answer (2.875 m/s); "
      "the bound on a current is 50 m/s either way, east or north - a node AT it is read, and one half a meter a "
      "second past it is passed over",
      getattr(A.stream_fusion, "MAX_CURRENT_MS", None) == 50.0 and _is_uv(fast, 2.875, 0.0)
      and _is_uv(at_bound[0], 12.875, 0.0) and _is_uv(at_bound[1], -12.125, 0.0)
      and _is_uv(at_bound[2], 0.5, 12.5) and _is_uv(at_bound[3], 0.5, -12.5)
      and all(_is_uv(got, 0.5, 0.0) for got in past_bound),
      "the bound %r; 10 m/s %s; at the bound %s; past it %s"
      % (getattr(A.stream_fusion, "MAX_CURRENT_MS", None), fast, at_bound, past_bound))
check("6i. ALL FOUR NODES HOLDING NO CURRENT IS NO WATER THERE, never a zero and never a number: the reader answers "
      "None, the monitor's reading refuses in words, and the field the simulator asks is None",
      none_nan is None and none_fill is None and said_none.get("ok") is False
      and said_none.get("note") == "no model water at this position" and field_none is None,
      "not a number at all four %s; the fill at all four %s; the reading %r; the field %r"
      % (none_nan, none_fill, {k: said_none.get(k) for k in ("ok", "speed_kn", "note")}, field_none))


def _same_reading(read):
    return (read.get("ok") is True and read.get("speed_kn") == read_clean.get("speed_kn") == 0.97
            and read.get("set_deg") == read_clean.get("set_deg") == 90.0)


def _same_field(fld):
    return isinstance(fld, tuple) and abs(fld[0] - 0.5 / 0.514444) < 1e-6 and abs(fld[1] - 90.0) < 1e-6


check("6j. THE MONITOR OVER SUCH A NODE reads what it reads over clean water, 0.97 kn toward 090, and gives the "
      "simulator that field: with the netCDF library's fill at one node of the four, and with a value that is not a "
      "number there",
      _same_reading(read_fill) and _same_reading(read_nan) and _same_field(field_clean) and _same_field(field_fill)
      and _same_field(field_nan),
      "clean %s kn toward %s, field %r; the fill %s kn toward %s, field %r; not a number %s kn toward %s, field %r"
      % (read_clean.get("speed_kn"), read_clean.get("set_deg"), field_clean, read_fill.get("speed_kn"),
         read_fill.get("set_deg"), field_fill, read_nan.get("speed_kn"), read_nan.get("set_deg"), field_nan))

# --- 7-10: the real console ---------------------------------------------------------- #
port = free_port()
srvlog = tempfile.TemporaryFile(mode="w+")
# ITS OWN STATE FOLDER (review #16): this console never reads or writes the operator's plan, settings
# or logs - no snapshot of mission.json, and no write-back of one when the suite ends.
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))
from console_state import ConsoleState  # noqa: E402
STATE = ConsoleState()
proc = subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none",
                         "--port", str(port), "--no-ais-service", "--no-log", *STATE.args()],
                        cwd=APP, stdout=srvlog, stderr=subprocess.STDOUT)
try:
    up = False
    for _ in range(80):
        try:
            st0 = (api(port, "/api/state")[1].get("status") or {})
            if st0.get("lat_deg") is not None:
                up = True
                break
        except Exception:
            pass
        time.sleep(0.25)
    check("7. the console starts with the currents monitor wired in", up,
          "no fix inside 20 s" if not up else "")

    if up:
        code, body = api(port, "/api/currents")
        check("8. GET /api/currents answers 200 with a shaped result",
              code == 200 and isinstance(body, dict) and "ok" in body,
              "HTTP %s %s" % (code, json.dumps(body)[:80]))

        # 9. ONE READING ON BOTH ROUTES, and all of it, not only `ok` and `source`. The monitor works on its own thread,
        # so a forecast cycle that finishes loading between two reads gives two true answers that differ: "switching to
        # gomofs", then that cycle's stream. So /api/currents is read on either side of the state, and the state is
        # judged only when those two reads agree. When they do not, the monitor moved and nothing is shown about the
        # state, so the pair is read again, ten times at most. `age_s` is left out: each read works it out afresh.
        def reading(snapshot):
            return {k: v for k, v in snapshot.items() if k != "age_s"} if isinstance(snapshot, dict) else None

        before, cur, settled, reads = reading(body), None, False, 0
        while not settled and reads < 10:
            reads += 1
            cur = api(port, "/api/state")[1].get("current")
            after = reading(api(port, "/api/currents")[1])
            settled, before = after == before, after
        check("9. the same reading rides the state as `current`",
              settled and isinstance(cur, dict) and reading(cur) == before,
              "/api/currents never gave one reading twice running in %d tries" % reads if not settled
              else (json.dumps(cur)[:90] if cur else "absent from /api/state")
              + (" - try %d, the reading changed during those before it" % reads if reads > 1 else ""))

        # 10. NOT SIM-GATED. The wind rows are sim-only because the simulator invents
        # the wind; nobody invents the tide, so a real hull must still get this. The
        # console is in sim here, so the assertion is on the CODE not being gated -
        # checked at the source, since a sim run cannot observe the real branch.
        src = open(os.path.join(APP, "asv_console.py"), encoding="utf-8").read()
        i = src.index('"current": CURRENTS.snapshot()')
        line = src[i:src.index("\n", i)]
        check("10. the current is on the state UNCONDITIONALLY, unlike the sim-only env",
              "_mode" not in line and "sim" not in line,
              line.strip())

        # 10b. ... and it is fed the VESSEL'S position, from the same telemetry the
        # other monitors use. "Use asv position for reference" was the requirement.
        check("10b. the monitor is fed the vessel fix from the telemetry path",
              'CURRENTS.update_position(telem["lat_deg"], telem["lon_deg"])' in src,
              "fed from the same frame as WATER/ENV")

        # 10c. A force refresh must KICK the background thread, never fetch inline.
        i2 = src.index("/api/currents")
        blk = src[i2:i2 + 420]
        check("10c. ?force=1 wakes the background thread rather than fetching in-request",
              "CURRENTS.refresh_now()" in blk and "ensure_cycle_covering" not in blk,
              "a cycle download must never sit on a request")
finally:
    proc.terminate()
    try:
        proc.wait(timeout=10)
    except Exception:
        proc.kill()

# ── THE STREAM ACTUALLY MOVES THE HULL ──────────────────────────────────────────────
#
# Andy, 2026-09-02: "current should absolutely drive sim drift too." Until then the reading
# was DISPLAY ONLY — CURRENTS was polled, published on the state and drawn on the card, and
# never once entered the physics. The boat sat in a 3 kn stream and did not move.
#
# ⚠⚠ IT IS ADVECTION, NOT A FORCE, AND SUMMING IT WITH THE WIND WOULD HAVE MADE IT ALL BUT
# VANISH. Wind and waves push a hull THROUGH the water, so they reach a terminal leeway set
# by quadratic hull drag — which is what the sim's force sum computes. A current does
# nothing of the kind: it moves the water the hull is floating in. A vessel lying stopped in
# a 2 kn stream makes 2 kn over the ground with NO force on it at all, and pushed through
# that same leeway equation the same 2 kn comes out a small fraction of a knot. Check A is
# therefore a RATE check and not a "did it move" check — the wrong model moves the boat too,
# just barely.
#
# ⚠ AND THIS IS WHY "STOP THE BOAT" IS NOT A SAFE ANSWER NEAR A STRUCTURE. With way off the
# vessel does not hold; it is set, bodily, at the stream's own rate. That measured fact is
# what the run-time clearance ladder is built on.
import importlib.util as _ilu
import math as _math

_spec = _ilu.spec_from_file_location("sim_under_test", os.path.join(APP, "asv_console.py"))
_C = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_C)


class _FakeCurrents:
    def __init__(self, kn, set_deg):
        self.kn, self.set_deg = kn, set_deg

    def snapshot(self):
        return {"ok": True, "speed_kn": self.kn, "set_deg": self.set_deg, "source": "test"}

    def field_at(self, *a):          # the sim asks for the stream at her position every tick (2026-10-07): uniform here
        return (self.kn, self.set_deg)

    def update_position(self, *a):
        pass


def _drift(kn, set_deg, secs=60.0):
    """Ground track of a STOPPED boat over `secs`, in a stream of (kn, set_deg)."""
    _C.CURRENTS = _FakeCurrents(kn, set_deg)
    v = _C.SimVcu()
    v.lat, v.lon = 44.906, -66.983
    v._running, v._estop, v.sog_kn = True, False, 0.0
    v._holding, v._plan = False, []
    lat0, lon0 = v.lat, v.lon
    tel = None
    for _ in range(int(secs / 0.1)):
        tel = v.tick(0.1)
    dn = (v.lat - lat0) * _C.M_PER_DEG_LAT
    de = (v.lon - lon0) * _C.M_PER_DEG_LAT * _math.cos(_math.radians(v.lat))
    return {"m": _math.hypot(de, dn),
            "brg": (_math.degrees(_math.atan2(de, dn)) + 360) % 360,
            "kn": _math.hypot(de, dn) / secs / 0.514444, "tel": tel}


# ⚠ THIS SUITE'S check() READS `cond` AND `detail` DIRECTLY — IT DOES NOT CALL THEM. Pass a
# lambda and it is an object: always truthy, so the check is permanently GREEN. These five
# were written as thunks out of habit from the sibling suites, and only failed loudly
# because `detail` was a function too and the string concatenation threw. Values here.
_a = _drift(2.0, 90.0)
check("A. a STOPPED boat in a 2 kn stream makes 2 kn over the ground, on the set",
      abs(_a["kn"] - 2.0) < 0.05 and abs(((_a["brg"] - 90 + 180) % 360) - 180) < 2,
      "%.1f m on %.0f deg in 60 s = %.2f kn (want 61.7 m, 090, 2.00 kn) — summed as a FORCE "
      "this reads a fraction of a knot" % (_a["m"], _a["brg"], _a["kn"]))
_b = _drift(1.5, 225.0)
check("B. ... on the SET direction, not some blend with the boat's own heading",
      abs(((_b["brg"] - 225 + 180) % 360) - 180) < 2 and abs(_b["kn"] - 1.5) < 0.05,
      "1.5 kn set 225 -> %.1f m on %.0f deg (%.2f kn)" % (_b["m"], _b["brg"], _b["kn"]))
_z = _drift(0.0, 0.0)
check("C. with no stream nothing moves — which is what says the motion above is the CURRENT "
      "and not some new drift term",
      _z["m"] < 0.05, "moved %.3f m in 60 s" % _z["m"])
check("D. the card's SET reports the WHOLE set, stream included — it is labeled 'set', and "
      "a mariner's set includes the stream",
      abs((_a["tel"].get("env_set_kn") or 0) - 2.0) < 0.05
      and abs(((_a["tel"].get("env_set_deg") or 0) - 90 + 180) % 360 - 180) < 2,
      "SET %s kn @ %s deg" % (_a["tel"].get("env_set_kn"), _a["tel"].get("env_set_deg")))
check("E. SOG over the ground is non-zero with the engines STOPPED — the number that tells "
      "an operator they are being set down onto something",
      abs((_a["tel"].get("sog_kn") or 0) - 2.0) < 0.1,
      "engines stopped, SOG %s kn" % _a["tel"].get("sog_kn"))

# ⚠⚠ F. AND THE SET IS PUBLISHED ON A BOAT THAT HAS NOT BEEN STARTED. The CURRENTS snapshot
# itself used to be gated on `_running`, so a console sitting at a berth reported
# env_set_kn = 0.00 - not "unknown", but a POSITIVE CLAIM OF SLACK WATER.
#
# That frame is what every hold point and every coast release is solved against, and BOTH are
# asked at COMMAND time - precisely when the boat is stopped. holdOpts() sizes the berth's
# margin from it and solveCoastFor() sizes the release range; holdMarginM(0) is the 6 m floor
# where 1 m/s of stream needs 20 m. So the one moment the margin is chosen was the one moment
# the set read zero.
#
# ⚠ THE ACCEPTANCE HALF IS IN THE SAME CHECK: a stopped boat must still not WANDER. The
# REPORT is ungated; the position integration is not, and it must stay that way.
_C.CURRENTS = _FakeCurrents(1.5, 90.0)
_v = _C.SimVcu()
_v.lat, _v.lon = 44.906, -66.983
_t0 = _v.tick(0.25)                       # never started: _running is False
_lat0, _lon0 = _v.lat, _v.lon
for _ in range(80):
    _v.tick(0.25)
_moved = _math.hypot((_v.lat - _lat0) * _C.M_PER_DEG_LAT,
                     (_v.lon - _lon0) * _C.M_PER_DEG_LAT * _math.cos(_math.radians(_v.lat)))
check("F. the SET is reported on a boat that has NOT been started - that frame is what every "
      "hold point and coast release is solved against, and both are solved while she is stopped",
      abs((_t0.get("env_set_kn") or 0) - 1.5) < 0.05
      and abs(((_t0.get("env_set_deg") or 0) - 90 + 180) % 360 - 180) < 2
      and _moved < 0.5,
      "never started: SET %s kn @ %s deg (it read 0.00 - a claim of slack water), and she has "
      "not wandered: %.3f m in 20 s" % (_t0.get("env_set_kn"), _t0.get("env_set_deg"), _moved))


# ── G-I. THE SET ON A LINK THAT REPORTS NONE (2026-09-29) ─────────────────────────────
# Only the simulator wrote env_set_kn, so a link reporting none read as SLACK WATER to every consumer of the set - the
# guard's drift and standoff, the slowest speed that makes way, the hold margins: on the real boat "consistent, and
# blind". The console already fetches the stream forecast under the boat in both modes; a frame with no set of its
# own now carries it, marked as a forecast (with_forecast_set).
import threading as _threading
_fc = _FakeCurrents(1.2, 45.0)
_tel = {"lat_deg": 43.07, "lon_deg": -70.71, "heading_deg": 90.0, "sog_kn": 3.0}
_f = _C.with_forecast_set(_tel, _fc.snapshot())
check("G. a frame that reports no set carries the stream FORECAST under the boat, marked as one (the frame it was "
      "handed is left untouched)",
      _f.get("env_set_kn") == 1.2 and _f.get("env_set_deg") == 45.0 and _f.get("env_set_src") == "stream"
      and "env_set_kn" not in _tel,
      "set %s kn toward %s, source %s" % (_f.get("env_set_kn"), _f.get("env_set_deg"), _f.get("env_set_src")))
_own = _C.with_forecast_set({"env_set_kn": 0.8, "env_set_deg": 200.0}, _fc.snapshot())
_none = _C.with_forecast_set(dict(_tel), {"ok": False, "note": "no cycle cached yet"})
check("H. ... a frame with a set of its own - the simulator's - is left exactly as it is, and with no forecast the set "
      "stays ABSENT: never a claim of slack water",
      _own == {"env_set_kn": 0.8, "env_set_deg": 200.0} and "env_set_kn" not in _none and "env_set_src" not in _none,
      "own %s; no forecast %s" % (_own, sorted(_none.keys())))


def _set_from(speed_kn, set_deg):
    """The frame a link with no set of its own gets from a reading of (speed_kn, set_deg), or a throw's words."""
    try:
        return _C.with_forecast_set(dict(_tel), {"ok": True, "speed_kn": speed_kn, "set_deg": set_deg, "source": "test"})
    except Exception as e:
        return "THREW %s: %s" % (type(e).__name__, e)


_unset = [_set_from(NAN, 90.0), _set_from(1.2, NAN), _set_from(INF, 90.0), _set_from(1.2, INF)]
_north = _set_from(1.2, None)
check("H2. ... and A READING THAT IS NOT A NUMBER IS NO FORECAST: a speed or a set that is not one, or is an infinity, "
      "leaves the frame as it was handed over, with no set on it (a speed that was not a number became 0.00 kn, slack "
      "water claimed); a reading with a speed and no direction still reads toward 000, as it did",
      all(f == _tel for f in _unset)
      and isinstance(_north, dict) and _north.get("env_set_kn") == 1.2 and _north.get("env_set_deg") == 0.0,
      "speed not a number %s; set not a number %s; speed an infinity %s; set an infinity %s; no direction %s"
      % tuple({k: f[k] for k in f if k.startswith("env_set")} if isinstance(f, dict) else f for f in _unset + [_north]))


class _NoSetLink(_C.VcuLink):
    """A link whose frames carry a position and a heading and no set - a real VCU's, once its codec exists."""
    def open(self): pass
    def close(self): pass
    def tick(self, dt):
        return {"lat_deg": 43.07, "lon_deg": -70.71, "heading_deg": 90.0, "cog_deg": 90.0, "sog_kn": 0.0}


_C.CURRENTS = _FakeCurrents(1.2, 45.0)
_eng = _C.Engine()
with _eng._lock:
    _eng._link = _NoSetLink()
    _eng._mode = "real"
    _eng._stop.clear()
_th = _threading.Thread(target=_eng._run, args=(_eng._stop,), daemon=True)   # the loop's OWN stop flag (e731af8: connect())
_th.start()
_st = {}
for _ in range(30):
    time.sleep(0.1)
    _st = dict(_eng.status or {})
    if _st.get("env_set_kn") is not None:
        break
_eng._stop.set()
_th.join(timeout=2.0)
check("I. ... and the ENGINE publishes it: a link whose frames carry a position and a heading but no set reaches the "
      "page with the stream forecast on its status",
      _st.get("env_set_kn") == 1.2 and _st.get("env_set_deg") == 45.0 and _st.get("env_set_src") == "stream",
      "status set %s kn toward %s, source %s" % (_st.get("env_set_kn"), _st.get("env_set_deg"), _st.get("env_set_src")))


# ── J. ... AND NEITHER REACHES HER SET (2027-01-02) ──────────────────────────────────────────────────────────────────
# 6g's boxes, read by the real monitor, under the simulator. On the code before, a node that was not a number left her
# with no stream at all (the tick takes a stream that is not a number for none), and a node holding 9999 carried a
# stopped boat 5.7 km in 20 s.
def _carried(mon, secs=20.0):
    """Where the stream carries a stopped boat in `secs`, the real monitor `mon` under her."""
    _C.CURRENTS = mon
    v = _C.SimVcu()
    v.lat, v.lon = BAD_AT
    v._running, v._estop, v.sog_kn = True, False, 0.0
    v._holding, v._plan = False, []
    tel = {}
    try:
        for _ in range(int(secs / 0.25)):
            tel = v.tick(0.25)
        dn = (v.lat - BAD_AT[0]) * _C.M_PER_DEG_LAT
        de = (v.lon - BAD_AT[1]) * _C.M_PER_DEG_LAT * _math.cos(_math.radians(BAD_AT[0]))
        return {"m": _math.hypot(de, dn), "brg": (_math.degrees(_math.atan2(de, dn)) + 360) % 360,
                "set_kn": tel.get("env_set_kn"), "set_deg": tel.get("env_set_deg")}
    except Exception as e:                                           # a throw is an answer too, and a wrong one
        return {"m": None, "brg": None, "set_kn": None, "set_deg": None, "threw": "%s: %s" % (type(e).__name__, e)}


def _by_the_three(c):
    """Carried at the other three nodes' 0.5 m/s east: 10.0 m on 090 in 20 s, the frame's set saying so."""
    return (c["m"] is not None and abs(c["m"] - 10.0) < 0.3 and abs(c["brg"] - 90.0) < 2.0
            and c["set_kn"] is not None and abs(c["set_kn"] - 0.97) < 0.03 and abs((c["set_deg"] or 0) - 90.0) < 2.0)


_j = [("clean water", _carried(MON_CLEAN)), ("not a number", _carried(MON_NAN)), ("9999", _carried(MON_9999)),
      ("the netCDF library's fill", _carried(MON_FILL))]
check("J. ... AND NEITHER REACHES HER SET: a stopped boat where one node of the four round her holds no current is "
      "carried as she is over clean water, by the other three nodes' stream - 10.0 m on 090 in 20 s, the frame's set "
      "0.97 kn toward 090 - whether that node holds a value that is not a number, 9999 or the netCDF library's fill",
      all(_by_the_three(c) for _, c in _j),
      "; ".join("%s: %s" % (name, c.get("threw") or "%.4g m on %.0f, set %s kn toward %s"
                            % (c["m"], c["brg"], c["set_kn"], c["set_deg"])) for name, c in _j))


print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails
      else "\nall checks passed (%d)" % ran)
sys.exit(1 if fails else 0)
