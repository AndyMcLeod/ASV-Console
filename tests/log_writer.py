# -*- coding: utf-8 -*-
"""tests/log_writer.py - the session log is written by a thread of its own through a bounded queue, and rolled into a
part an hour: a copy of the file cannot stall the console, and a part closed can be copied while it runs.

WHAT IT IS FOR. On 20 Dec a 19-hour run grew its session log to 178 MB, and each time a watcher on the PC copied the
open file the console's loop stood still for the length of the copy: 4.9, 5.3 and 6.4 s at 106, 124 and 142 MB -
telemetry gaps of 5.2, 7.2 and 8.3 s, and host_load's work_ms_worst to match. Every caller of the recorder wrote its own
line, the loop among them, so a write the file system held held the loop (item 4 of the corrective plan of 2026-12-21).

THE RULE NOW:
  * a caller makes its record and puts it on a bounded queue, and that is all: no file call, no wait on the write lock;
  * ONE writer thread (log-writer) writes the records in order; through a gap it holds them and the reopen thread tries
    the file, as before (tests/log_survives.py holds that rule);
  * a full queue never waits: the record is lost and counted by kind, the events apart; the frame says NOT RECORDING
    while records are being lost, ONE log_gap record marks the hole where it was, and after it the streams start whole
    again; a loss inside a gap is that gap's;
  * the log rolls into a part each hour of the session: asv_<id>.jsonl, then asv_<id>.part002.jsonl, ...; a part with
    nothing to write closes at its hour, and an hour with nothing in it makes no part; a PC that slept through hours
    opens one part when it wakes;
  * every record is in exactly one part, in the order it was made, across a roll and across a reopen;
  * A PART IS READ BACK TOO (9): a write that returned is not yet a record in the file (tests/log_survives.py 25 holds
    that rule for one file). When the file opens again after a refusal, every part with a line the recorder still
    keeps whole is read from its end, and what a CLOSED part lacks is written into the OPEN one - a closed part is
    never written to. A closing the drive refuses at a roll opens a gap on the next part. A closed part that is not
    there was moved by the operator: nothing is said. One that cannot be read is given READ_TRIES tries, then its
    lines still kept whole are written again and counted `unread`. The queue's own record of a hole is remembered as
    any line is, and carries the read-back's fields at zero;
  * /api/logs lists a session in parts as ONE row, /api/log?file= serves its parts in order as one recording, playback
    reads it whole, and the recording before this one is read across its parts;
  * close() drains the queue first: the session's end is written; a writer that is not answering is given a moment,
    and what it never took is said.

DRIVEN: SessionLogger in-process with a file whose writes can be held, a clock moved by hand and a gate on its open
(1-4, 7-8), and with parts cut short behind it, a closing that is refused and a part that cannot be read (9); the Engine's own loop in-process, its frames timed while the file is held (1d-1e); the readers on a folder
holding two sessions in parts (5-6c); a REAL console on that folder over its own HTTP routes (5d-6e), stopped by a
terminate signal where the system has one (7e).

    python tests/log_writer.py      # exit 0 = pass, 1 = fail   (stdlib, and node for 5g)
    ASV_APP=<a copy of the app> python tests/log_writer.py      # a mutation run against a copy

PROVEN BY MUTATION, 2026-12-21: 25 mutants, each ONE change to asv_console.py on a sidecar copy of the tree (ASV_APP),
never the source in place, this suite run there as the hook runs it. 25 caught, each by named checks:
    _write writes the file itself, on the caller's thread (the old way) -> 1, 1c, 1d, 1e, 2, 2b-2g, 7, 7b, 7c, 8b
    a full queue waits for room instead of losing                       -> 2, 2b-2g, 7c
    a record past the queue's bound dropped without being counted       -> 2b-2g, 7c
    events given no room past the samples' bound                        -> 2b-2g
    the loss never marked in the queue (no log_gap for it)              -> 2c-2g, 7c
    the frame not told of a loss (status reads no _q_loss)              -> 2b
    the loss's record written without the gap's bookkeeping (_gap_done) -> 2e, 2f
    a loss inside a file gap not counted in that gap (_gap_merge)       -> 2g
    never a roll (_part_due always false)                               -> 3, 3b, 3c, 4, 4b, 5, 5c, 5c2, 5d, 5f
    an idle part never closed at its hour (_roll_idle)                  -> 3b
    the next hour counted from the wake, not from the session           -> 3c
    the parts numbered without their three digits                       -> 3-3d, 4, 4b, 5, 5c-5g, 6-6e, 7e
    a part that cannot be opened ends the recording                     -> 4b
    /api/logs lists each part as a recording of its own                 -> 5, 5d, 5h
    /api/logs sizes a session by its first part                         -> 5, 5h
    /api/log of a session serves its first part alone                   -> 5c, 5c2, 5e, 5g, 5h
    a part cut mid-line joined to the next part's first record (served) -> 5c2
    a part cut mid-line joined to the next (the tail read)              -> 6, 6c, 6d
    the recording before this one read from its first part alone        -> 6, 6b, 6c, 6d
    the recording before this one taken by a part's own name            -> 6c
    the parts of the session being recorded compressed                  -> 5h
    close() does not drain the queue                                    -> 5, 5b, 5c, 5d-5g, 6b, 7, 7c, 7e
    close() drains without a bound                                      -> 7b
    places() leaves out what is still in the queue                      -> 5b, 8
    sync answers at once                                                -> 1b, 2b-2g, 3-3c, 4, 7b, 8b
⚠ EVERY HELD WRITE IS LET GO BY A TIMER (Hold.shut): the first run of the first mutant HUNG the suite - a caller that
writes the file itself waited on a write nothing would release - and a hang is not a FAIL line. Now it is measured.
The list is the handoff entry of this change too (HANDOFF_ARCHIVE.md, 2026-12-21, item 4).
PROVEN BY MUTATION, 2026-12-28 (9-9l, with tests/log_survives.py 25): the planted faults and the checks that caught
each are in that day's handoff entry (the session log is read back).
"""

import io
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request


# --- crash guard: a throw outside a check() must still REPORT ---------------------------
def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-1200:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    sys.stdout.flush()
    sys.stderr.flush()
    for lg in globals().get("_LOGS") or []:
        try:
            lg.CLOSE_WAIT_S = 0.2
            for h in getattr(lg, "_holds", []):
                h.go.set()
            lg.close()
        except Exception:                  # noqa: BLE001 - the report is already out
            pass
    for p in globals().get("_PROCS") or []:
        try:
            p.kill()
        except Exception:                  # noqa: BLE001
            pass
    # the temp folders go here: os._exit skips atexit, and ConsoleState's removal with it (tests/state_dir.py 1b)
    if globals().get("STATE") is not None:
        shutil.rmtree(STATE.dir, ignore_errors=True)
    if globals().get("LIVE") is not None:
        shutil.rmtree(LIVE.dir, ignore_errors=True)
    os._exit(1)


sys.excepthook = _crash_report

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.environ.get("ASV_APP") or os.path.join(HERE, ".."))     # ASV_APP: a copy, for a mutation run
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(HERE, "lib"))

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
    print(("  ok   " if ok else "  FAIL ") + name + ("   [" + str(detail)[:500] + "]" if detail else ""))
    if not ok:
        fails += 1


def until(pred, limit=5.0):
    t0 = time.time()
    while time.time() - t0 < limit:
        try:
            if pred():
                return True
        except Exception:                  # noqa: BLE001 - not yet
            pass
        time.sleep(0.01)
    try:
        return bool(pred())
    except Exception:                      # noqa: BLE001
        return False


def safely(fn, default=None):
    """Setup between checks, never a crash: a mutant that breaks a read here must fail a check, not end the suite."""
    try:
        return fn()
    except Exception as e:                 # noqa: BLE001
        return default if default is not None else "THREW %s: %s" % (type(e).__name__, e)


print("The session log is written by a thread of its own, through a bounded queue, a part an hour:")

from console_state import ConsoleState  # noqa: E402
STATE = ConsoleState(prefix="asv_test_log_writer_")
import asv_console as A  # noqa: E402
A.use_state_dir(STATE.dir)

_LOGS = []
_PROCS = []


def _close_logs():
    for lg in _LOGS:
        try:
            lg.CLOSE_WAIT_S = 0.2
            for h in getattr(lg, "_holds", []):
                h.go.set()
            lg.close()
        except Exception:                  # noqa: BLE001
            pass


# registered AFTER ConsoleState's rmtree, so it runs BEFORE it: Windows will not remove a folder holding an open file
import atexit  # noqa: E402
atexit.register(_close_logs)

FAST = (0.0, 0.05)


class _Said(io.TextIOBase):
    """The console's window, for the recorders in this process: their [log] lines are kept, not shown."""

    def __init__(self, real):
        self.real = real
        self.lines = []
        self._nl = False

    def write(self, s):
        if s.startswith("[log] "):
            self.lines.append(s)
            self._nl = True
            return len(s)
        if s == "\n" and self._nl:
            self._nl = False
            return 1
        self._nl = False
        return self.real.write(s)

    def flush(self):
        return self.real.flush()


SAID = _Said(sys.stderr)
sys.stderr = SAID


class Clock:
    """The roll's clock, moved by hand: no check waits a real hour."""

    def __init__(self, t):
        self.t = float(t)

    def __call__(self):
        return self.t


class Hold:
    """A file whose writes wait while it is held - a copy of the open file being made on the PC. `fail`: the held
    write is refused when it is let go."""

    def __init__(self, f):
        self.f = f
        self.go = threading.Event()
        self.go.set()
        self.inside = threading.Event()
        self.threads = set()
        self.fail = None
        self.writes = 0

    def shut(self, safety):
        """Held from the next write on - and let go in `safety` s whatever happens: a mutant that writes on the
        caller's thread is then measured, and fails its check, instead of hanging the suite."""
        self.go.clear()
        threading.Timer(safety, self.go.set).start()

    def write(self, s):
        self.threads.add(threading.current_thread().name)
        if not self.go.is_set():
            self.inside.set()
            self.go.wait(60.0)
            if self.fail is not None:
                err, self.fail = self.fail, None
                raise OSError(*err)
        self.writes += 1
        return self.f.write(s)

    def close(self):
        return self.f.close()

    @property
    def closed(self):
        return self.f.closed


class Gate:
    """Stands where SessionLogger._open stands: refuses while shut."""

    def __init__(self, lg):
        self.real = lg._open
        self.shut = True
        self.tries = 0
        lg._open = self

    def __call__(self, first=None):
        self.tries += 1
        if self.shut:
            raise OSError(21, "The device is not ready")
        return self.real(first)

    def open(self):
        self.shut = False


class Dead:
    def write(self, s):
        raise OSError(22, "Invalid argument")

    def close(self):
        pass


def caught_up(lg, limit=10.0):
    fn = getattr(lg, "sync", None)
    return fn(limit) if callable(fn) else True


def new_log(log_dir=None, **kw):
    d = log_dir or STATE.path("logs_%d" % (len(_LOGS) + 1))
    lg = A.SessionLogger(enabled=True, log_dir=d, quiet_after_s=600, **kw)
    lg.REOPEN_WAITS = FAST
    lg._holds = []
    _LOGS.append(lg)
    return lg


def hold(lg):
    """The recorder's file, held from its next write on (go.clear()) - after what was handed to it is written."""
    caught_up(lg)
    h = Hold(lg._f)
    lg._f = h
    lg._holds.append(h)
    return h


def kill(lg):
    caught_up(lg)
    try:
        lg._f.close()
    except Exception:                      # noqa: BLE001
        pass
    lg._f = Dead()


class Forgets:
    """The handle of a drive that drops out without a word (tests/log_survives.py 25 has the same). The first `keep`
    lines written reach the file; the lines after them are TAKEN - each write returns - and never reach it; from write
    number `die` on every write is refused. `shut`: closing it is refused once it has lost a line (True), whatever it
    lost ("always"), or never (False)."""

    def __init__(self, f, keep, die, shut=True):
        self.f = f
        self.keep = keep
        self.die = die
        self.shut = shut
        self.n = 0
        self.dropped = []
        self.closed = False

    def write(self, s):
        if self.n >= self.die:
            raise OSError(22, "Invalid argument")
        self.n += 1
        if self.n <= self.keep:
            return self.f.write(s)
        self.dropped.append(s)
        return len(s)

    def close(self):
        was, self.closed = self.closed, True
        try:
            self.f.close()
        except Exception:                  # noqa: BLE001
            pass
        if not was and (self.shut == "always" or (self.shut and self.dropped)):
            raise OSError(22, "Invalid argument")


def forget(lg, keep, die=10 ** 9, **kw):
    """The recorder's open handle becomes one that forgets (Forgets), once what was handed over before is written."""
    caught_up(lg)
    lg._f = fg = Forgets(lg._f, keep, die, **kw)
    return fg


def asked_after(lg, refuse=()):
    """A list that fills with the name of every file the recorder reads back, in order. A file named in `refuse`
    cannot be read."""
    real, asked = getattr(lg, "_lines_back", None), []

    def lines_back(path):
        name = os.path.basename(path)
        asked.append(name)
        if name in refuse:
            raise OSError(5, "Input/output error")
        return real(path)

    if callable(real):
        lg._lines_back = lines_back
    return asked


def records_in(path):
    out = []
    with open(path, "rb") as f:
        for ln in f.read().decode("utf-8", "replace").split("\n"):
            if ln.strip():
                try:
                    r = json.loads(ln)
                except ValueError:
                    continue
                if isinstance(r, dict):
                    out.append(r)
    return out


def parts_of(lg):
    """[(part number, file name)] of this recorder's session, in order - read from its folder."""
    caught_up(lg)
    d = os.path.dirname(lg.path)
    return A.log_sessions(os.listdir(d)).get(os.path.basename(lg.path), [])


def part_recs(lg):
    d = os.path.dirname(lg.path)
    return [records_in(os.path.join(d, f)) for _n, f in parts_of(lg)]


def all_recs(lg):
    return [r for p in part_recs(lg) for r in p]


def st(lg):
    caught_up(lg)
    return lg.status()


def settled(lg, limit=5.0):
    return until(lambda: st(lg).get("on") is True and not st(lg).get("fault"), limit)


def blocks():
    return {"env": {"ok": True, "wind_kn": 10.0, "age_s": 30, "fetched_at": 1.0, "obs_t": 500.0},
            "water": {"ok": True, "offset_m": 0.5, "age_s": 60},
            "current": {"ok": True, "speed_kn": 0.4, "set_deg": 90.0, "sampled_t": 100.0},
            "density": {"ok": True, "rho": 1025.0}}


def frame(run="idle", seq=0, lat=42.0, behavior="transit", wp=0, total=9):
    ev = {"type": "state", "run": run, "run_seq": seq, "behavior": behavior, "armed": True, "estop": False,
          "autonomy": "auto" if run == "running" else "armed", "note": "", "wp_index": wp, "wp_total": total,
          "run_completion": "loiter", "vessel_id": "v1", "loop_fault": None, "supervisor_held": None,
          "status": {"lat_deg": lat, "lon_deg": -70.0, "heading_deg": 90.0, "sog_kn": 3.0, "speed_key": "survey",
                     "battery_v": 24.0, "battery_pct": 90.0, "energy_type": "battery"}}
    ev.update(blocks())
    return ev


ME = threading.current_thread().name

# ══ 1  A CALLER NEVER WAITS ON THE FILE ═════════════════════════════════════════════════════════════════════════════
L1 = new_log()
L1.event("before")
h1 = hold(L1)
h1.shut(3.0)                                 # let go in 3 s whatever happens - a caller that waited is measured, not hung
L1.event("first")                            # the writer takes it, and its write is held
in1 = h1.inside.wait(5.0)
worst1, t1 = 0.0, time.time()
for _k in range(300):
    _a = time.perf_counter()
    if _k % 3 == 0:
        L1._write("telemetry", {"k": _k})
    elif _k % 3 == 1:
        L1.command("/api/cmd/speed", {"k": _k}, 200)
    else:
        L1.event("client:note", k=_k)
    worst1 = max(worst1, time.perf_counter() - _a)
dt1 = time.time() - t1
held1 = not h1.go.is_set()
mid1 = L1.status()
check("1. a caller never waits on the file: 300 records made while the writer's write is held by the file system - "
      "the copy of 20 Dec - each call returns at once, and the recorder still says it is recording (nothing is lost)",
      lambda: in1 and held1 and worst1 < 0.05 and dt1 < 1.0 and mid1["on"] is True and mid1["fault"] is None,
      lambda: "writer inside a held write %s; still held after %s; worst call %.1f ms, all 300 in %.3f s; %s"
      % (in1, held1, worst1 * 1000, dt1, json.dumps(mid1)))
h1.go.set()
r1 = all_recs(L1)
check("1b. ... and when the file takes writes again every one of them is in it, in the order made, none lost and no gap",
      lambda: [r["kind"] for r in r1[:2]] == ["before", "first"] and len(r1) == 302
      and [r.get("k", (r.get("body") or {}).get("k")) for r in r1[2:]] == list(range(300))
      and "log_gap" not in [r["kind"] for r in r1] and st(L1)["lost"] == 0,
      lambda: "%d records; %s" % (len(r1), [r.get("kind") for r in r1[:4]]))
check("1c. every write was the writer thread's - never the thread that made the record",
      lambda: h1.threads == {"log-writer"} and ME not in h1.threads, lambda: "written by %s" % sorted(h1.threads))

# 1d-1e. THE ENGINE'S OWN LOOP, in-process, recording to a file whose writes are held for 3 s
class TimedLog(A.SessionLogger):
    """The recorder, its state() timed as the loop calls it."""

    def state(self, event):
        a = time.perf_counter()
        try:
            return super().state(event)
        finally:
            self.state_s.append((time.monotonic(), time.perf_counter() - a))


LE = TimedLog(enabled=True, log_dir=STATE.path("logs_engine"), quiet_after_s=600)
LE.REOPEN_WAITS = FAST
LE._holds = []
LE.state_s = []
_LOGS.append(LE)
_real_LOG = A.LOG
E = A.Engine()
frames1 = []
try:
    A.LOG = LE
    E.connect("sim", "", A.DEFAULT_VCU_PORT, "tcp")
    until(lambda: (E.status or {}).get("lat_deg") is not None, 20.0)
    q1 = E.subscribe()
    time.sleep(1.5)                          # the snapshot of the connect, and a telemetry sample a second
    hE = hold(LE)
    hE.shut(4.0)
    tE = time.monotonic()
    while time.monotonic() - tE < 3.0:
        try:
            _fr = q1.get(timeout=0.05)
        except Exception:                  # noqa: BLE001 - queue.Empty
            continue
        frames1.append((time.monotonic(), json.loads(_fr)))
    heldE = hE.inside.is_set() and not hE.go.is_set()
    hE.go.set()
    E.unsubscribe(q1)
finally:
    try:
        E.disconnect()
    except Exception:                      # noqa: BLE001
        pass
    A.LOG = _real_LOG
gapsE = [b[0] - a[0] for a, b in zip(frames1, frames1[1:])]
inE = [d for (t, d) in LE.state_s if t >= tE]
check("1d. the console's loop and its telemetry go on while the file is held: the frames of 3 s of a held write arrive "
      "four a second as ever - the longest gap under a second, where 20 Dec's were 5.2 to 8.3 s - and every one says "
      "the session is being recorded",
      lambda: heldE and len(frames1) >= 8 and max(gapsE) < 1.0
      and all((f.get("log_state") or {}).get("on") is True for _t, f in frames1),
      lambda: "writer held %s; %d frames; longest gap %.2f s; log_state %s"
      % (heldE, len(frames1), max(gapsE) if gapsE else -1, sorted({json.dumps(f.get("log_state")) for _t, f in frames1})[:2]))
check("1e. ... measured where the loop calls the recorder: the worst of its state() calls in that time is under 50 ms "
      "(it had been the length of the copy)",
      lambda: len(inE) >= 8 and max(inE) < 0.05,
      lambda: "%d calls, the worst %.1f ms" % (len(inE), max(inE) * 1000 if inE else -1))

# ══ 2  A FULL QUEUE NEVER WAITS, AND SAYS WHAT IT LOST ══════════════════════════════════════════════════════════════
_lenS = len(json.dumps({"t": 1767335419.123, "iso": "2026-01-02T03:30:19", "kind": "telemetry", "n": 0})) + 1
_lenE = len(json.dumps({"t": 1767335419.123, "iso": "2026-01-02T03:30:19", "kind": "ev", "k": 0})) + 1
L2 = new_log()
L2.QUEUE_B = 3 * _lenS + 2                   # room for three samples ...
L2.QUEUE_EVENT_B = 2 * _lenE + 6             # ... and two short events past them
L2.event("before")
h2 = hold(L2)
h2.shut(4.0)
L2.event("first")                            # taken by the writer, and held in its write
in2 = h2.inside.wait(5.0)
_n0 = len(SAID.lines)
worst2, t2 = 0.0, time.time()
for _n in range(6):
    _a = time.perf_counter()
    L2._write("telemetry", {"n": _n})        # three queued, three lost
    worst2 = max(worst2, time.perf_counter() - _a)
mid2 = L2.status()
for _k in range(3):
    _a = time.perf_counter()
    L2.event("ev", k=_k)                     # two taken past the samples' bound, the third lost
    worst2 = max(worst2, time.perf_counter() - _a)
L2._write("telemetry", {"n": 6})             # lost
mid2b = L2.status()
dt2 = time.time() - t2
held2 = not h2.go.is_set()
check("2. a full queue never waits: ten records made against a queue with room for five, the writer held, and none of "
      "the calls waited",
      lambda: in2 and held2 and worst2 < 0.05 and dt2 < 1.0,
      lambda: "writer held %s/%s; worst call %.1f ms, all in %.3f s" % (in2, held2, worst2 * 1000, dt2))
check("2b. ... it counts what it could not hold, and the frame says NOT RECORDING meanwhile: not on, a fault with the "
      "queue's why, since the first one lost, how many lost and how many of them events, how many are waiting",
      lambda: mid2["on"] is False and mid2["fault"]["why"] == A.SessionLogger.QUEUE_WHY and mid2["fault"]["lost"] == 3
      and mid2["fault"]["lost_events"] == 0 and mid2["fault"]["held"] == 3 and mid2["fault"]["tries"] == 0
      and isinstance(mid2["fault"]["since"], float)
      and mid2b["on"] is False and mid2b["fault"]["lost"] == 2 and mid2b["fault"]["lost_events"] == 1,
      lambda: json.dumps([mid2, mid2b]))
h2.go.set()
caught_up(L2)                                # the writer has emptied the queue ...
L2.event("after")                            # ... and this is taken: the second hole is marked before it
caught_up(L2)
r2 = all_recs(L2)
k2 = [r["kind"] for r in r2]
g2 = [r for r in r2 if r["kind"] == "log_gap"]
check("2c. ONE log_gap record marks each hole, where it was in the file: after the records made before it, before the "
      "first taken after it - the samples kept, the events taken past the samples' bound",
      lambda: k2 == ["before", "first", "telemetry", "telemetry", "telemetry", "log_gap", "ev", "ev", "log_gap", "after"]
      and [r.get("n") for r in r2 if r["kind"] == "telemetry"] == [0, 1, 2]
      and [r.get("k") for r in r2 if r["kind"] == "ev"] == [0, 1],
      lambda: k2)
check("2d. ... each in the gap's own terms: lost and lost_kinds, the events among them, lost_from and lost_to, from and "
      "to (its own time), last_t the record before it, held none, tries none, and the queue's why",
      lambda: len(g2) == 2 and g2[0]["lost"] == 3 and g2[0]["lost_kinds"] == {"telemetry": 3}
      and g2[1]["lost"] == 2 and g2[1]["lost_kinds"] == {"ev": 1, "telemetry": 1}
      and all(g["held"] == 0 and g["tries"] == 0 and g["why"] == A.SessionLogger.QUEUE_WHY and g["t"] == g["to"]
              and g["from"] == g["lost_from"] <= g["lost_to"] <= g["to"] for g in g2)
      and g2[0]["last_t"] == r2[4]["t"] and g2[0]["to"] == r2[6]["t"] and g2[1]["to"] == r2[9]["t"]
      and [r["t"] for r in r2] == sorted(r["t"] for r in r2),
      lambda: json.dumps(g2))
s2 = st(L2)
check("2e. ... and once the queue takes records again the recorder says so: on, no fault, two gaps and five lost this "
      "session, the last gap's numbers - and the console's window was told once for each hole",
      lambda: s2["on"] is True and s2["fault"] is None and s2["gaps"] == 2 and s2["lost"] == 5
      and s2["last_gap"]["lost"] == 2 and s2["last_gap"]["held"] == 0
      and len([ln for ln in SAID.lines[_n0:] if "never written" in ln and "queue was full" in ln]) == 2,
      lambda: "%s; said %s" % (json.dumps(s2), SAID.lines[_n0:]))

L2f = new_log()
_missions2f = []
L2f.mission_source = lambda: (_missions2f.append(1), {"rev": 3, "waypoints": []})[1]
L2f.state(frame("running", 1))               # run_start, the environment in full, a full state
caught_up(L2f)
w2f = L2f.wakes
n2f = len(all_recs(L2f))
L2f.QUEUE_B = 0                              # no room for a sample past one waiting
h2f = hold(L2f)
h2f.shut(4.0)
L2f.event("first")
h2f.inside.wait(5.0)
L2f._write("telemetry", {"n": 0})            # queued (the queue was empty)
L2f._write("telemetry", {"n": 1})            # lost
h2f.go.set()
L2f.event("after")                           # marks the hole
caught_up(L2f)
L2f.QUEUE_B = A.SessionLogger.QUEUE_B        # room again
L2f.state(frame("running", 1))               # the SAME frame again, at once
got2f = until(lambda: "mission" in [r["kind"] for r in all_recs(L2f)], 3.0)
r2f = all_recs(L2f)[n2f:]
k2f = [r["kind"] for r in r2f]
check("2f. after a hole the streams start whole again, as after a gap that lost records: the same frame again is a full "
      "state, the environment in full, the targets' wake count moved, and the plan written once, saying why",
      lambda: k2f[:4] == ["first", "telemetry", "log_gap", "after"] and k2f.count("state") == 1 and k2f.count("env") == 1
      and [r for r in r2f if r["kind"] == "env"][0]["full"] is True and L2f.wakes == w2f + 1 and got2f
      and len(_missions2f) == 1 and [r for r in r2f if r["kind"] == "mission"][0]["why"] == "log_gap",
      lambda: "%s; wakes %s -> %s; plan read %d" % (k2f, w2f, L2f.wakes, len(_missions2f)))

L2g = new_log()
L2g.QUEUE_B = 3 * _lenS + 2
L2g.event("before")
h2g = hold(L2g)
h2g.fail = (5, "Input/output error")         # the held write is REFUSED when it is let go: a gap opens
h2g.shut(4.0)
gate2g = Gate(L2g)
L2g.event("first")
h2g.inside.wait(5.0)
for _n in range(5):
    L2g._write("telemetry", {"n": _n})       # three queued, two lost
L2g.event("ev", k=0)                         # taken: the hole is marked before it
h2g.go.set()
until(lambda: (L2g.status().get("fault") or {}).get("held") == 5, 5.0)
mid2g = L2g.status()
gate2g.open()
ok2g = settled(L2g)
r2g = all_recs(L2g)
g2g = [r for r in r2g if r["kind"] == "log_gap"]
check("2g. a hole in the queue that a refused write then turns into a gap is ONE hole: the gap counts the queue's "
      "losses with its own, and one log_gap record closes it, after the records it held",
      lambda: ok2g and mid2g["fault"]["lost"] == 2 and [r["kind"] for r in r2g] == ["before", "first"]
      + ["telemetry"] * 3 + ["ev", "log_gap"] and len(g2g) == 1 and g2g[0]["lost"] == 2
      and g2g[0]["lost_kinds"] == {"telemetry": 2} and g2g[0]["held"] == 5 and "Input/output error" in g2g[0]["why"]
      and g2g[0]["from"] <= g2g[0]["lost_from"] <= g2g[0]["lost_to"] <= g2g[0]["to"],
      lambda: "%s; %s; %s" % (json.dumps(mid2g.get("fault")), [r["kind"] for r in r2g], json.dumps(g2g)))
check("2h. the bounds the console runs with: megabytes of lines - many minutes of a passage at 20 Dec's 2.6 KB/s, "
      "against a copy of 6.4 s - and events past them",
      lambda: (1 << 20) <= A.SessionLogger.QUEUE_B <= (32 << 20) and (256 << 10) <= A.SessionLogger.QUEUE_EVENT_B <= (8 << 20),
      lambda: (A.SessionLogger.QUEUE_B, A.SessionLogger.QUEUE_EVENT_B))

# ══ 3  A PART AN HOUR ═══════════════════════════════════════════════════════════════════════════════════════════════
CK3 = Clock(1000.0)
L3 = new_log(roll_s=60.0, clock=CK3)
S3 = os.path.basename(L3.path)
STEM3 = S3[:-len(".jsonl")]
for _k in range(3):
    L3.event("a", k=_k)
CK3.t = 1059.9
L3.event("a", k=3)                           # the last moment of the session's first hour
CK3.t = 1060.0
L3.event("b", k=0)                           # the first of its second
L3.event("b", k=1)
p3 = parts_of(L3)
pr3 = part_recs(L3)
check("3. the log rolls at the session's hour: what was made in its first hour is in the first part - the session's own "
      "name - and what follows in the next, asv_<id>.part002.jsonl; the recorder's path is still the session's",
      lambda: [f for _n, f in p3] == [S3, STEM3 + ".part002.jsonl"]
      and [(r["kind"], r["k"]) for r in pr3[0]] == [("a", 0), ("a", 1), ("a", 2), ("a", 3)]
      and [(r["kind"], r["k"]) for r in pr3[1]] == [("b", 0), ("b", 1)]
      and L3.path == os.path.join(os.path.dirname(L3.path), S3)
      and os.path.basename(L3.part_path) == STEM3 + ".part002.jsonl",
      lambda: "%s; %s" % ([f for _n, f in p3], [[(r.get("kind"), r.get("k")) for r in p] for p in pr3]))
f3 = L3._f
CK3.t = 1120.5                               # the second hour is over, and nothing is being made
closed3 = until(lambda: L3._f is None, 3 * A.SessionLogger.ROLL_POLL_S + 2.0)
s3b = L3.status()
n3b = len(parts_of(L3))
L3.event("c", k=0)
p3b = parts_of(L3)
check("3b. a part with nothing to write is closed AT its hour - a copy of it touches nothing open - and the recorder "
      "is still recording: the next part opens with the next record, and an hour with nothing in it makes no file",
      lambda: closed3 and getattr(f3, "closed", False) is True and s3b["on"] is True and s3b["fault"] is None
      and n3b == 2 and [f for _n, f in p3b][-1] == STEM3 + ".part003.jsonl"
      and [r["kind"] for r in part_recs(L3)[2]] == ["c"],
      lambda: "closed %s (handle %s); %s; %d parts, then %s"
      % (closed3, getattr(f3, "closed", None), json.dumps(s3b), n3b, [f for _n, f in p3b]))
CK3.t = 1120.5 + 3.5 * 60.0                  # the PC slept three and a half of the session's hours
L3.event("d", k=0)
L3.event("d", k=1)
CK3.t = 1359.9
L3.event("d", k=2)                           # still that part's hour
CK3.t = 1360.0
L3.event("e", k=0)                           # the session's next hour: 1000 + 6 x 60
pr3c = part_recs(L3)
check("3c. a PC that slept through hours opens ONE part when it wakes, and the hours stay the session's own: that part "
      "runs to the session's next hour, not an hour from the wake",
      lambda: len(pr3c) == 5 and [(r["kind"], r["k"]) for r in pr3c[3]] == [("d", 0), ("d", 1), ("d", 2)]
      and [(r["kind"], r["k"]) for r in pr3c[4]] == [("e", 0)],
      lambda: [[(r.get("kind"), r.get("k")) for r in p] for p in pr3c])
check("3d. the console's part is an hour, on this PC's clock, and the names are the session's: the first part its own "
      "name, the rest numbered from 2 in three digits at least",
      lambda: A.SessionLogger.ROLL_S == 3600.0 and A.SessionLogger(enabled=False).clock is time.time
      and A.log_part_name("asv_20261220-061500.jsonl", 1) == "asv_20261220-061500.jsonl"
      and A.log_part_name("asv_20261220-061500.jsonl", 2) == "asv_20261220-061500.part002.jsonl"
      and A.log_part_name("asv_20261220-061500.jsonl", 1000) == "asv_20261220-061500.part1000.jsonl"
      and A.log_session_of("asv_20261220-061500.part019.jsonl.gz") == ("asv_20261220-061500.jsonl", 19)
      and A.log_session_of("ais_service.log") is None,
      lambda: (A.SessionLogger.ROLL_S, A.log_part_name("asv_x.jsonl", 2)))

# ══ 4  EVERY RECORD IN EXACTLY ONE PART, IN ORDER ═══════════════════════════════════════════════════════════════════
CK4 = Clock(5000.0)
L4 = new_log(roll_s=60.0, clock=CK4)
gate4 = None
for _k in range(125):
    if _k == 120:
        settled(L4)                          # the gap has closed: what follows is written straight away
    if _k == 40:
        CK4.t += 60.0                        # the next record rolls
    if _k == 70:
        gate4 = Gate(L4)
        kill(L4)                             # the next write is refused, and the file cannot be opened yet
    if _k == 80:
        CK4.t += 60.0                        # the hour ends while the gap stands
    if _k == 90:
        until(lambda: gate4.tries >= 2)
        gate4.open()
    L4.event("n", k=_k)
ok4 = settled(L4)
pr4 = part_recs(L4)
flat4 = [r for p in pr4 for r in p]
ks4 = [r["k"] for r in flat4 if r["kind"] == "n"]
gp4 = [r for r in flat4 if r["kind"] == "log_gap"]
check("4. every record is in exactly ONE part, in the order it was made, across a roll and across a reopen after a "
      "refused write - none lost, none written twice - the gap's held lines in the part being written when it began, "
      "its record last there, and the next part after it",
      lambda: ok4 and ks4 == list(range(125)) and len(gp4) == 1 and gp4[0]["lost"] == 0 and len(pr4) == 3
      and [r["k"] for r in pr4[0]] == list(range(40)) and pr4[1][0]["k"] == 40 and pr4[1][-1]["kind"] == "log_gap"
      and gp4[0]["held"] == len([r for r in pr4[1] if r["kind"] == "n" and r["k"] >= 70])
      and all(r["kind"] == "n" for r in pr4[2]) and pr4[2][0]["k"] == pr4[1][-2]["k"] + 1,
      lambda: "%d parts: %s" % (len(pr4), [(p[0].get("k"), p[-1].get("kind"), p[-1].get("k"), len(p)) for p in pr4 if p]))
CK4b = Clock(0.0)
L4b = new_log(roll_s=60.0, clock=CK4b)
S4b = os.path.basename(L4b.path)
L4b.event("a", k=0)
caught_up(L4b)
_nxt4b = os.path.join(os.path.dirname(L4b.path), A.log_part_name(S4b, 2))
os.makedirs(_nxt4b)                          # a folder where the next part's file should be: it cannot be opened
CK4b.t = 60.0
L4b.event("b", k=0)
L4b.event("b", k=1)
until(lambda: (L4b.status().get("fault") or {}).get("tries", 0) >= 2)
mid4b = st(L4b)
os.rmdir(_nxt4b)
ok4b = settled(L4b)
L4b.event("b", k=2)
pr4b = part_recs(L4b)
check("4b. a part that cannot be opened at the roll is a GAP, as a refused write is: NOT RECORDING, the records held, "
      "the next part's file tried again by the reopen thread - and when it opens they are written there, the gap's "
      "record after them",
      lambda: mid4b["on"] is False and mid4b["fault"]["held"] == 2 and ok4b and len(pr4b) == 2
      and [(r["kind"], r.get("k")) for r in pr4b[0]] == [("a", 0)]
      and [(r["kind"], r.get("k")) for r in pr4b[1]] == [("b", 0), ("b", 1), ("log_gap", None), ("b", 2)]
      and pr4b[1][2]["held"] == 2,
      lambda: "%s; %s" % (json.dumps(mid4b.get("fault")), [[(r.get("kind"), r.get("k")) for r in p] for p in pr4b]))

# ══ 9  A PART IS READ BACK TOO: WHAT A CLOSED PART LACKS IS WRITTEN INTO THE OPEN ONE ═══════════════════════════════
# A write that returned is not a record in the file (tests/log_survives.py 25): a drive that drops out loses what the
# system had not yet put on it. The lines it lost may be those of a part that has since closed.
_len9 = len(json.dumps({"t": 1767335419.123, "iso": "2026-01-02T03:30:19", "kind": "a", "k": 0})) + 1


def ks(recs):
    """(kind, k) of every record, in file order."""
    return [(r.get("kind"), r.get("k")) for r in recs]


def gap_of(recs):
    return ([r for r in recs if r.get("kind") == "log_gap"] or [{}])[-1]


CK9 = Clock(9000.0)
L9 = new_log(roll_s=60.0, clock=CK9)
P9 = L9.path
for _k in range(3):
    L9.event("a", k=_k)
fg9 = forget(L9, keep=1)                     # one more line reaches the part; the rest are taken and lost, none refused
for _k in range(3, 7):
    L9.event("a", k=_k)
    time.sleep(0.002)
caught_up(L9)
size9 = os.path.getsize(P9)
gate9 = Gate(L9)
CK9.t += 60.0
L9.event("b", k=0)                           # the roll: the drive REFUSES the closing of the part that lost its end
L9.event("b", k=1)
until(lambda: (L9.status().get("fault") or {}).get("held") == 2, 3.0)
mid9 = L9.status()
n9 = len(parts_of(L9))
gate9.open()
ok9 = settled(L9)
pr9 = part_recs(L9)
g9 = gap_of(pr9[-1]) if pr9 else {}
t9 = [json.loads(x)["t"] for x in fg9.dropped]
check("9. A CLOSING THE DRIVE REFUSES AT A ROLL is a refusal like a write's: NOT RECORDING, the next part tried by the "
      "reopen thread - and the part just closed is READ BACK. The three lines it was given and does not hold are "
      "written into the OPEN part, before the records made since: a part closed is never written to",
      lambda: mid9["on"] is False and "Invalid argument" in mid9["fault"]["why"] and ok9 and len(pr9) == 2
      and os.path.getsize(P9) == size9 and ks(pr9[0]) == [("a", k) for k in range(4)]
      and ks(pr9[1]) == [("a", 4), ("a", 5), ("a", 6), ("b", 0), ("b", 1), ("log_gap", None)],
      lambda: "%s; %d part(s) then %d; first part %d bytes then %d; %s"
      % (json.dumps(mid9.get("fault")), n9, len(pr9), size9, os.path.getsize(P9), [ks(p) for p in pr9]))
check("9b. ... and the gap's record says it: three written again and when the first and the last of them were made, "
      "two written late, none lost, none gone",
      lambda: len(t9) == 3 and g9["again"] == 3 and g9["again_from"] == t9[0] and g9["again_to"] == t9[2]
      and g9["held"] == 2 and g9["lost"] == 0 and g9["gone"] == 0 and g9["unread"] == 0
      and "Invalid argument" in g9["why"],
      lambda: json.dumps(g9) + " lost lines made at %s" % t9)

CK9c = Clock(9000.0)
L9c = new_log(roll_s=60.0, clock=CK9c)
L9c.event("a", k=0)
fg9c = forget(L9c, keep=1, shut=False)       # this part's closing is NOT refused: nobody is told
for _k in range(1, 4):
    L9c.event("a", k=_k)
    time.sleep(0.002)
CK9c.t += 60.0
L9c.event("b", k=0)                          # the roll, and all seems well
mid9c = st(L9c)
kill(L9c)
L9c.event("b", k=1)                          # a write is refused, an hour-part later: both parts are read back
ok9c = settled(L9c)
pr9c = part_recs(L9c)
g9c = gap_of(pr9c[-1]) if pr9c else {}
t9c = [json.loads(x)["t"] for x in fg9c.dropped]
check("9c. A PART THAT ROLLED MEANWHILE: a part closed with no refusal, short of its last two lines, is found out at the "
      "next refused write, while its lines are still kept whole. They are written into the open part, after what "
      "that part already holds, and the record says when they were made - before the part they now stand in began",
      lambda: mid9c["on"] is True and mid9c["fault"] is None and ok9c and len(pr9c) == 2
      and ks(pr9c[0]) == [("a", 0), ("a", 1)]
      and ks(pr9c[1]) == [("b", 0), ("a", 2), ("a", 3), ("b", 1), ("log_gap", None)]
      and g9c["again"] == 2 and g9c["again_from"] == t9c[0] and g9c["again_to"] == t9c[1]
      and g9c["again_to"] < pr9c[1][0]["t"] and g9c["held"] == 1 and g9c["lost"] == 0,
      lambda: "%s; %s; %s" % (json.dumps(mid9c), [ks(p) for p in pr9c], json.dumps(g9c)))

CK9d = Clock(9000.0)
L9d = new_log(roll_s=60.0, clock=CK9d)
for _k in range(3):
    L9d.event("a", k=_k)
fg9d = forget(L9d, keep=10 ** 9, shut="always")      # every line reaches the part - and its closing is refused
CK9d.t += 60.0
L9d.event("b", k=0)
ok9d = settled(L9d)
pr9d = part_recs(L9d)
check("9d. a refused closing of a part that kept every line costs a gap's record and nothing else: nothing is written "
      "a second time",
      lambda: ok9d and len(pr9d) == 2 and ks(pr9d[0]) == [("a", 0), ("a", 1), ("a", 2)]
      and ks(pr9d[1]) == [("b", 0), ("log_gap", None)] and gap_of(pr9d[1])["again"] == 0
      and gap_of(pr9d[1])["held"] == 1 and gap_of(pr9d[1])["lost"] == 0,
      lambda: "%s; %s" % ([ks(p) for p in pr9d], json.dumps(gap_of(pr9d[-1]) if pr9d else {})))

CK9e = Clock(9000.0)
L9e = new_log(roll_s=60.0, clock=CK9e)
L9e.event("a", k=0)
fg9e = forget(L9e, keep=1)
for _k in range(1, 4):
    L9e.event("a", k=_k)
caught_up(L9e)
CK9e.t += 60.5                               # the hour is over, and nothing is being made
ok9e = until(lambda: len(parts_of(L9e)) == 2 and st(L9e).get("on") is True and st(L9e).get("gaps") == 1,
             3 * A.SessionLogger.ROLL_POLL_S + 3.0)
pr9e = part_recs(L9e)
check("9e. a part closed IDLE at its hour whose closing is refused is read back as well: what it lacks is written into "
      "the next part with the gap's record - the one case in which an hour with no record of its own makes a file",
      lambda: ok9e and len(pr9e) == 2 and ks(pr9e[0]) == [("a", 0), ("a", 1)]
      and ks(pr9e[1]) == [("a", 2), ("a", 3), ("log_gap", None)] and gap_of(pr9e[1])["again"] == 2
      and gap_of(pr9e[1])["held"] == 0 and gap_of(pr9e[1])["lost"] == 0,
      lambda: "%s; %s" % ([ks(p) for p in pr9e], json.dumps(gap_of(pr9e[-1]) if pr9e else {})))

CK9f = Clock(9000.0)
L9f = new_log(roll_s=60.0, clock=CK9f)
for _k in range(3):
    L9f.event("a", k=_k)
CK9f.t += 60.0
L9f.event("b", k=0)
caught_up(L9f)
_away9f = STATE.path("moved_9f")
os.makedirs(_away9f, exist_ok=True)
os.replace(L9f.path, os.path.join(_away9f, os.path.basename(L9f.path)))     # the operator moves the closed part away
asked9f = asked_after(L9f)
kill(L9f)
L9f.event("b", k=1)
ok9f = settled(L9f)
pr9f = part_recs(L9f)
g9f = gap_of(pr9f[-1]) if pr9f else {}
check("9f. a closed part that is NOT THERE has been moved by the operator: nothing is said of it - its lines are not "
      "written again, and none is counted gone",
      lambda: ok9f and os.path.basename(L9f.path) in asked9f and len(pr9f) == 1
      and ks(pr9f[0]) == [("b", 0), ("b", 1), ("log_gap", None)] and g9f["again"] == 0 and g9f["gone"] == 0
      and g9f["unread"] == 0 and g9f["lost"] == 0 and g9f["held"] == 1,
      lambda: "asked after %s; %s; %s" % (asked9f, [ks(p) for p in pr9f], json.dumps(g9f)))
_n9f = len(asked9f)
kill(L9f)
L9f.event("b", k=2)
ok9f2 = settled(L9f)
check("9g. ... and the recorder stops asking after it: at the next gap only the open part is read back",
      lambda: ok9f2 and len(asked9f) > _n9f and os.path.basename(L9f.path) not in asked9f[_n9f:],
      lambda: "asked after %s, then %s" % (asked9f[:_n9f], asked9f[_n9f:]))

CK9h = Clock(9000.0)
L9h = new_log(roll_s=60.0, clock=CK9h)
for _k in range(3):
    L9h.event("a", k=_k)
    time.sleep(0.002)
CK9h.t += 60.0
L9h.event("b", k=0)
caught_up(L9h)
asked9h = asked_after(L9h, refuse=(os.path.basename(L9h.path),))    # the closed part cannot be read
kill(L9h)
L9h.event("b", k=1)
until(lambda: (L9h.status().get("fault") or {}).get("tries", 0) >= 1, 3.0)
mid9h = L9h.status()
ok9h = settled(L9h)
pr9h = part_recs(L9h)
g9h = gap_of(pr9h[-1]) if pr9h else {}
check("9h. A CLOSED PART THAT CANNOT BE READ BACK holds the gap for a few tries (READ_TRIES) and no longer - the open "
      "part is fine, and the recording waits on it. Then it is taken to hold NONE of its lines still kept whole: "
      "they are written again and counted as `unread`, a record twice being better than a hole nobody can see",
      lambda: mid9h["on"] is False and ok9h and asked9h.count(os.path.basename(L9h.path)) == A.SessionLogger.READ_TRIES
      and len(pr9h) == 2 and ks(pr9h[0]) == [("a", 0), ("a", 1), ("a", 2)]
      and ks(pr9h[1]) == [("b", 0), ("a", 0), ("a", 1), ("a", 2), ("b", 1), ("log_gap", None)]
      and g9h["again"] == 3 and g9h["unread"] == 3 and g9h["gone"] == 0 and g9h["lost"] == 0 and g9h["held"] == 1
      and g9h["tries"] == A.SessionLogger.READ_TRIES and g9h["again_from"] == pr9h[0][0]["t"]
      and g9h["again_to"] == pr9h[0][2]["t"],
      lambda: "asked after %s; %s; %s" % (asked9h, [ks(p) for p in pr9h], json.dumps(g9h)))

CK9h2 = Clock(9000.0)
L9h2 = new_log(roll_s=60.0, clock=CK9h2)
L9h2.RECENT_B = 2 * _len9 + 2                # two lines are kept whole ...
L9h2.RECENT_N = 3                            # ... and three remembered at all
for _k in range(3):
    L9h2.event("a", k=_k)
    time.sleep(0.002)
CK9h2.t += 60.0
L9h2.event("b", k=0)                         # whole now: the closed part's last line, and this one. Its first is forgotten
caught_up(L9h2)
asked9h2 = asked_after(L9h2, refuse=(os.path.basename(L9h2.path),))     # the closed part cannot be read
kill(L9h2)
L9h2.event("b", k=1)
ok9h2 = settled(L9h2)
pr9h2 = part_recs(L9h2)
g9h2 = gap_of(pr9h2[-1]) if pr9h2 else {}
check("9h2. ... and of its lines the recorder no longer keeps whole NOTHING IS SAID - the one known by its fingerprint, "
      "and the one forgotten: they cannot be written again, and a part that could not be read was not seen to lack "
      "them, so they are not counted gone",
      lambda: ok9h2 and len(pr9h2) == 2 and ks(pr9h2[1]) == [("b", 0), ("a", 2), ("b", 1), ("log_gap", None)]
      and g9h2["again"] == 1 and g9h2["unread"] == 1 and g9h2["gone"] == 0 and g9h2["lost"] == 0 and g9h2["held"] == 1,
      lambda: "asked after %s; %s; %s" % (asked9h2, [ks(p) for p in pr9h2], json.dumps(g9h2)))

CK9i = Clock(9000.0)
L9i = new_log(roll_s=60.0, clock=CK9i)
L9i.RECENT_B = 3 * _len9 + 2                 # three lines are kept whole
for _k in range(4):
    L9i.event("a", k=_k)
CK9i.t += 60.0
for _k in range(2):
    L9i.event("b", k=_k)                     # the closed part's last line is still one of the three
caught_up(L9i)
asked9i = asked_after(L9i)
kill(L9i)
L9i.event("b", k=2)
ok9i = settled(L9i)
_n9i = len(asked9i)
L9i.event("b", k=3)                          # ... and now it is not: the three are all the open part's
kill(L9i)
L9i.event("b", k=4)
ok9i2 = settled(L9i)
check("9i. a closed part is asked after only while one of its lines is still kept whole: nothing of it could be "
      "written again after that, so it is read back at a gap that finds one of them, and not at the next",
      lambda: ok9i and ok9i2 and sorted(set(asked9i[:_n9i])) == sorted(f for _n, f in parts_of(L9i))
      and len(parts_of(L9i)) == 2 and set(asked9i[_n9i:]) == {os.path.basename(L9i.part_path)}
      and ks(all_recs(L9i)) == [("a", k) for k in range(4)] + [("b", 0), ("b", 1), ("b", 2), ("log_gap", None),
                                                               ("b", 3), ("b", 4), ("log_gap", None)],
      lambda: "asked after %s, then %s; %s" % (asked9i[:_n9i], asked9i[_n9i:], ks(all_recs(L9i))))

_g9j = g2 + g2g + gp4 + [r for r in pr4b[-1] if r.get("kind") == "log_gap"]
check("9j. every gap's record has the same fields, the queue's hole among them - it was never in the file, so nothing "
      "of it is written again or gone - and the gaps above this section, whose files kept every line, say so",
      lambda: len(_g9j) == 5 and all(g.get("again") == 0 and g.get("unread") == 0 and g.get("gone") == 0
                                    and "again_from" in g and g["again_from"] is None and g["again_to"] is None
                                    and "gone_from" in g and g["gone_from"] is None and g["gone_to"] is None
                                    and g.get("ended") is False for g in _g9j),
      lambda: json.dumps(_g9j)[:480])

L9k = new_log()
L9k.QUEUE_B = 0                              # no room for a sample past one waiting
h9k = hold(L9k)
h9k.shut(4.0)
L9k.event("first")                           # taken by the writer, and held in its write
h9k.inside.wait(5.0)
L9k._write("telemetry", {"n": 0})            # queued (the queue was empty)
L9k._write("telemetry", {"n": 1})            # lost: the queue's own hole
h9k.go.set()
L9k.event("after")                           # the hole's record is written before it
caught_up(L9k)
k9k = [r["kind"] for r in all_recs(L9k)]
with open(L9k.path, "rb") as _f:
    _kept9k = b"\n".join(_f.read().split(b"\n")[:2]) + b"\n"       # `first` and the sample are left ...
kill(L9k)
with open(L9k.path, "r+b") as _f:
    _f.truncate(len(_kept9k))                # ... the drive drops out, and takes the hole's record and `after` with it
L9k.event("c")                               # refused
ok9k = settled(L9k)
r9k = all_recs(L9k)
check("9k. THE QUEUE'S OWN RECORD OF A HOLE is a line like any other: where the file did not keep it the next gap "
      "writes it again in its place, so the recording still says what the queue lost",
      lambda: k9k == ["first", "telemetry", "log_gap", "after"] and ok9k
      and [r["kind"] for r in r9k] == ["first", "telemetry", "log_gap", "after", "c", "log_gap"]
      and r9k[2]["why"] == A.SessionLogger.QUEUE_WHY and r9k[2]["lost"] == 1 and r9k[5]["again"] == 2
      and r9k[5]["again_from"] == r9k[2]["t"] and r9k[5]["held"] == 1 and r9k[5]["lost"] == 0,
      lambda: "%s, then %s" % (k9k, [(r.get("kind"), r.get("again"), r.get("lost")) for r in r9k]))


class LandsAtClose:
    """A handle that reports its write REFUSED and keeps the line: it reaches the file when the handle is let go, as
    a text file's buffer does (tests/log_survives.py has the same)."""

    def __init__(self, path):
        self.path = path
        self.kept = []
        self.closed = False

    def write(self, s):
        self.kept.append(s)
        raise OSError(5, "Input/output error")

    def close(self):
        if not self.closed:
            self.closed = True
            with open(self.path, "a", encoding="utf-8") as f:
                f.write("".join(self.kept[:1]))


CK9l = Clock(9000.0)
L9l = new_log(roll_s=60.0, clock=CK9l)
for _k in range(3):
    L9l.event("a", k=_k)
CK9l.t += 60.0
L9l.event("b", k=0)                          # the roll: the first part closed with every line in it
caught_up(L9l)
asked9l = asked_after(L9l)
L9l._f.close()
L9l._f = LandsAtClose(L9l.part_path)         # the open part's handle goes - and the line it refuses lands
L9l.event("b", k=1)
ok9l = settled(L9l)
pr9l = part_recs(L9l)
check("9l. A LINE THAT LANDED is the last line of the OPEN part, and of no other: a part closed before is read to its "
      "own last line, and nothing of it is written a second time",
      lambda: ok9l and len(pr9l) == 2 and len(set(asked9l)) == 2 and ks(pr9l[0]) == [("a", 0), ("a", 1), ("a", 2)]
      and ks(pr9l[1]) == [("b", 0), ("b", 1), ("log_gap", None)] and gap_of(pr9l[1])["again"] == 0
      and gap_of(pr9l[1])["held"] == 1 and gap_of(pr9l[1])["lost"] == 0,
      lambda: "asked after %s; %s; %s" % (asked9l, [ks(p) for p in pr9l], json.dumps(gap_of(pr9l[-1]) if pr9l else {})))

# ══ 5-6  THE READERS: A SESSION IN PARTS IS ONE RECORDING ═══════════════════════════════════════════════════════════
LIVE = ConsoleState(prefix="asv_test_log_writer_live_")
LD = LIVE.path("logs")


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


PORT = free_port()
CK5 = Clock(100.0)
L5a = A.SessionLogger(enabled=True, log_dir=LD, quiet_after_s=600, roll_s=60.0, clock=CK5)
L5a._holds = []
_LOGS.append(L5a)
S5a = os.path.basename(L5a.path)
L5a.event("session_start", pid=1, host="127.0.0.1", port=PORT, argv=["--sim"])
L5a.event("manifest", mode="sim")
L5a.event("port", why="boot", port={"id": "pa", "name": "Port A"})
L5a.state(frame("running", 1, wp=0))         # run_start, the environment, a state
CK5.t += 60.0                                # part 2
L5a.state(frame("running", 1, lat=42.01, wp=1))
L5a.event("port", why="switch", port={"id": "pb", "name": "Port B"})
L5a.state(frame("complete", 1, lat=42.02, wp=2))    # run_end
L5a.event("session_summary", places=L5a.places())
CK5.t += 60.0                                # part 3: the session's end alone
L5a.event("session_end")
L5a.close()
time.sleep(1.1)                              # the next session's id is a second on
CK5b = Clock(100.0)
L5b = A.SessionLogger(enabled=True, log_dir=LD, quiet_after_s=600, roll_s=60.0, clock=CK5b)
L5b._holds = []
_LOGS.append(L5b)
S5b = os.path.basename(L5b.path)
L5b.event("session_start", pid=2, host="127.0.0.1", port=PORT, argv=["--sim"])
L5b.event("manifest", mode="sim")
L5b.state(frame("running", 4, wp=2))
CK5b.t += 60.0
L5b._write("telemetry", {"run": "running", "wp_index": 3, "status": {"lat_deg": 42.0}})   # part 2: under way ...
caught_up(L5b)
time.sleep(1.1)                              # the console started below gets an id of its own, a second on
L5b._f.close()                               # ... and stopped hard: no session end, ever
L5b._f = None
L5b._closed = True
_p5b1 = os.path.join(LD, S5b)
with open(_p5b1, "ab") as _f:
    _f.write(b'{"t": 1.0, "kind": "tele')    # and its first part ends mid-line - a part cut by a stop in a write
parts5a = [os.path.join(LD, f) for _n, f in A.log_sessions(os.listdir(LD)).get(S5a, [])]
parts5b = [os.path.join(LD, f) for _n, f in A.log_sessions(os.listdir(LD)).get(S5b, [])]
recs5a = [r for p in parts5a for r in records_in(p)]
_was = (A.LOG_DIR, A.LOG)
try:
    A.LOG_DIR, A.LOG = LD, None
    rows5 = safely(lambda: {r["name"]: r for r in A.list_logs()}, {})
    sp5 = safely(lambda: A.safe_log_parts(S5a))
    sp5p = safely(lambda: A.safe_log_parts(os.path.basename(parts5a[1])))
    sp5x = [safely(lambda n=n: A.safe_log_parts(n)) for n in ("../" + S5a, S5a + ".gz", "x" + S5a)]
    txt5 = safely(lambda: A.read_log_parts_text(A.safe_log_parts(S5a)), "")
    txt5b = safely(lambda: A.read_log_parts_text(A.safe_log_parts(S5b)), "")
finally:
    A.LOG_DIR, A.LOG = _was
check("5. /api/logs lists a session in parts as ONE recording: under the session's name, the size of all its parts, the "
      "time of its newest, how many parts - and no part as a recording of its own",
      lambda: len(parts5a) == 3 and len(parts5b) == 2 and set(rows5) == {S5a, S5b}
      and rows5[S5a]["parts"] == 3 and rows5[S5a]["size"] == sum(os.path.getsize(p) for p in parts5a)
      and rows5[S5a]["mtime"] == max(os.path.getmtime(p) for p in parts5a) and rows5[S5b]["parts"] == 2
      and rows5[S5a]["port"] == PORT and rows5[S5a]["mode"] == "sim",
      lambda: "%d + %d parts; %s" % (len(parts5a), len(parts5b), json.dumps(rows5)[:400]))
check("5b. ... and where it ran is read across them: the summary written a part before the session's end",
      lambda: rows5[S5a]["places"] == ["Port A"] and rows5[S5b]["places"] == [],
      lambda: [rows5.get(S5a, {}).get("places"), rows5.get(S5b, {}).get("places")])
check("5c. the session's name is served as every part of it, in order, and a part's own name as that part alone; a name "
      "that is not a bare recording's is refused",
      lambda: sp5 == parts5a and sp5p == [parts5a[1]] and sp5x == [None, None, None]
      and txt5 == "".join(open(p, encoding="utf-8").read() for p in parts5a),
      lambda: "%s; %s; %s" % (sp5, sp5p, sp5x))
_rb5 = [safely(lambda ln=ln: json.loads(ln), {}) for ln in txt5b.split("\n") if ln.strip()]
check("5c2. a part that ends mid-line - a console stopped in a write, then started again - ends its line in what is "
      "served, so the next part's first record is not joined to it and lost",
      lambda: [r.get("kind") for r in _rb5 if isinstance(r, dict)][-1:] == ["telemetry"]
      and '{"t": 1.0, "kind": "tele\n' in txt5b and len(parts5b) == 2,
      lambda: [r.get("kind") for r in _rb5])

# 5h. compression takes a part by its own age, and never a part of the session being recorded
_was = (A.LOG_DIR, A.LOG)
CD = STATE.path("compress")
os.makedirs(CD)
_old = time.time() - 60 * 86400
for _nm in ("asv_20260101-000000.jsonl", "asv_20260101-000000.part002.jsonl",
            "asv_20260201-000000.jsonl", "asv_20260201-000000.part002.jsonl"):
    with open(os.path.join(CD, _nm), "w", encoding="utf-8", newline="\n") as _f:
        _f.write('{"t": 1.0, "kind": "x"}\n' * 200)
    os.utime(os.path.join(CD, _nm), (_old, _old))


class _FakeLog:
    """The recorder of the session being recorded now, as the compression and the listing read it."""
    path = os.path.join(CD, "asv_20260201-000000.jsonl")

    @staticmethod
    def places():
        return []


try:
    A.LOG_DIR, A.LOG = CD, _FakeLog()
    res5h = safely(lambda: A.compress_old_logs(), {})
    rows5h = safely(lambda: {r["name"]: r for r in A.list_logs()}, {})
    txt5h = safely(lambda: A.read_log_parts_text(A.safe_log_parts("asv_20260101-000000.jsonl")), "")
finally:
    A.LOG_DIR, A.LOG = _was
check("5h. a part is compressed by its own age, as a session is, and read back with the rest of its session; the parts "
      "of the session being recorded are never compressed",
      lambda: res5h.get("files") == 2 and sorted(os.listdir(CD)) == [
          "asv_20260101-000000.jsonl.gz", "asv_20260101-000000.part002.jsonl.gz",
          "asv_20260201-000000.jsonl", "asv_20260201-000000.part002.jsonl", "gz_sizes.json"]
      and rows5h["asv_20260101-000000.jsonl"]["parts"] == 2 and rows5h["asv_20260101-000000.jsonl"]["compressed"] is True
      and rows5h["asv_20260101-000000.jsonl"]["size"] == 2 * 200 * 24 and txt5h.count('"kind": "x"') == 400,
      lambda: "%s; %s" % (json.dumps(res5h), sorted(os.listdir(CD))))

# 6. the recording before this one, in parts
_was = A.LOG_DIR
try:
    A.LOG_DIR = LD
    pv6 = safely(lambda: A._prev_scan(LD, None, port=PORT), (None, None))
    pv6own = safely(lambda: A._prev_scan(LD, os.path.join(LD, S5b), port=PORT), (None, None))
    t6a = safely(lambda: A._prev_tail(LD, S5a), {})
    pv6any = safely(lambda: A._prev_scan(LD, None), (None, None))
    pv6anyown = safely(lambda: A._prev_scan(LD, os.path.join(LD, S5b)), (None, None))
finally:
    A.LOG_DIR = _was
_last5b = records_in(parts5b[-1])[-1] if parts5b else {}
check("6. the recording before this one, in parts, is named by the SESSION - never a part - its end read from its last "
      "part: no session end there, so cut short, with the run it was on and the waypoint of its last sample",
      lambda: isinstance(pv6[0], dict) and pv6[0]["name"] == S5b and pv6[0]["ended_clean"] is False
      and pv6[0]["last_t"] == _last5b.get("t") and pv6[0]["run"] == "running" and pv6[0]["wp_index"] == 3
      and pv6[0]["behavior"] == "transit" and A.prev_unclosed_of(pv6[0])["name"] == S5b,
      lambda: json.dumps(pv6[0]))
check("6b. ... a session whose end rolled into a part of its own ended with a close; and this console's own session is "
      "passed over whole, every part of it, for the one before",
      lambda: t6a.get("ended_clean") is True and t6a.get("last_kind") == "session_end"
      and isinstance(pv6own[0], dict) and pv6own[0]["name"] == S5a and pv6own[0]["ended_clean"] is True,
      lambda: json.dumps([t6a, pv6own[0]]))
check("6c. ... and so by any console's: with no port asked, the newest session is named by its first part, and this "
      "console's own is passed over whole",
      lambda: isinstance(pv6any[0], dict) and pv6any[0]["name"] == S5b and pv6any[0]["wp_index"] == 3
      and isinstance(pv6anyown[0], dict) and pv6anyown[0]["name"] == S5a,
      lambda: json.dumps([pv6any[0], pv6anyown[0]]))

# ══ 5d-6e, 7e  A REAL CONSOLE ON THAT FOLDER ════════════════════════════════════════════════════════════════════════
def api(port, path, timeout=8, raw=False):
    with urllib.request.urlopen("http://127.0.0.1:%d%s" % (port, path), timeout=timeout) as r:
        b = r.read().decode("utf-8", "replace")
    return b if raw else json.loads(b)


def up(port, limit=60.0):
    t0 = time.time()
    while time.time() - t0 < limit:
        try:
            s = api(port, "/api/state")
            if (s.get("status") or {}).get("lat_deg") is not None:
                return s
        except Exception:                  # noqa: BLE001
            pass
        time.sleep(0.4)
    return {}


out5 = tempfile.TemporaryFile(mode="w+")
p5 = subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none", "--port", str(PORT),
                       "--no-ais-service", "--ais", "http://127.0.0.1:1", *LIVE.args()],
                      cwd=APP, stdout=out5, stderr=subprocess.STDOUT)
_PROCS.append(p5)
s5 = {}
logs5 = {}
txt5d = txt5p = ""
code5 = None
try:
    s5 = up(PORT)
    logs5 = safely(lambda: {r["name"]: r for r in api(PORT, "/api/logs")["logs"]}, {})
    txt5d = safely(lambda: api(PORT, "/api/log?file=" + S5a, raw=True), "")
    txt5p = safely(lambda: api(PORT, "/api/log?file=" + os.path.basename(parts5a[1]), raw=True), "")
    time.sleep(1.0)
    if os.name != "nt":
        p5.send_signal(signal.SIGTERM)       # as Ctrl-C: main's own shutdown, its close among it
    else:
        p5.kill()
    try:
        code5 = p5.wait(timeout=30)
    except subprocess.TimeoutExpired:
        p5.kill()
        p5.wait(timeout=15)
finally:
    if p5.poll() is None:
        p5.kill()
out5.seek(0)
text5 = out5.read()
out5.close()
own5 = [n for n in A.log_sessions(os.listdir(LD)) if n not in (S5a, S5b)]
check("5d. a REAL console lists them so over /api/logs: one row a session, the parts counted, and no part's name - its "
      "own recording beside them",
      lambda: S5a in logs5 and S5b in logs5 and logs5[S5a].get("parts") == 3 and logs5[S5b].get("parts") == 2
      and len(own5) == 1 and own5[0] in logs5 and not any(".part" in n for n in logs5),
      lambda: json.dumps({k: (v.get("parts"), v.get("size")) for k, v in logs5.items()}))
check("5e. ... and serves the session over /api/log?file= as one recording: its parts in order, every record once",
      lambda: txt5d == txt5 and [json.loads(ln) for ln in txt5d.split("\n") if ln.strip()] == recs5a
      and [r["kind"] for r in recs5a][-2:] == ["session_summary", "session_end"],
      lambda: "%d chars served, %d expected; %d records" % (len(txt5d), len(txt5), len(recs5a)))
check("5f. ... and a part by its own name, alone",
      lambda: txt5p == open(parts5a[1], encoding="utf-8").read() and txt5p,
      lambda: "%d chars" % len(txt5p))
rep5 = {}
_tmp5 = LIVE.path("served_%s" % S5a)
try:
    with open(_tmp5, "w", encoding="utf-8") as _f:
        _f.write(txt5d)
    _rp5 = subprocess.run(["node", os.path.join(HERE, "lib", "replay_recording.js"), _tmp5], capture_output=True,
                          text=True, timeout=120, encoding="utf-8", errors="replace")
    rep5 = json.loads(_rp5.stdout.strip().splitlines()[-1])
except Exception as e:                     # noqa: BLE001 - said in the check
    rep5 = {"error": "%s: %s" % (type(e).__name__, e)}
check("5g. playback's OWN parser reads the served session whole: every record, and its run as ONE run - started in the "
      "first part, ended in the second",
      lambda: rep5.get("n") == len(recs5a) and len(rep5["runs"]) == 1 and rep5["runs"][0]["end"] == "complete"
      and rep5["runs"][0]["behavior"] == "transit" and rep5["t1"] >= recs5a[-1]["t"] - 0.001,
      lambda: json.dumps(rep5)[:400])
said6 = [ln for ln in text5.splitlines() if "ended without a close" in ln]
ls6 = s5.get("log_state") or {}
man6 = [r for r in (records_in(os.path.join(LD, own5[0])) if own5 else []) if r.get("kind") == "manifest"]
check("6d. the console started after it says so on its own window, of the SESSION by its name, with the waypoint of "
      "the last part's sample - and on the frame, for the page",
      lambda: len(said6) == 1 and S5b in said6[0] and ".part" not in said6[0] and "waypoint 4 of 9" in said6[0]
      and (ls6.get("prev") or {}).get("name") == S5b and ls6["prev"]["last_t"] == _last5b.get("t"),
      lambda: "said %s; log_state %s" % (said6, json.dumps(ls6)[:300]))
check("6e. ... and its manifest names that session as the one it continues, ended without a session end",
      lambda: len(man6) == 1 and man6[0]["prev"]["name"] == S5b and man6[0]["prev"]["ended_clean"] is False,
      lambda: json.dumps(man6[0].get("prev") if man6 else None))
if os.name != "nt":
    rec7e = records_in(os.path.join(LD, own5[0])) if own5 else []
    check("7e. stopped as Ctrl-C stops it, the real console's own recording ends with its summary and its session end - "
          "the queue drained by the close - and nothing is said of records never written",
          lambda: [r.get("kind") for r in rec7e[-2:]] == ["session_summary", "session_end"]
          and "never written" not in text5 and "not answering" not in text5,
          lambda: "exit %s; %d records, the last %s" % (code5, len(rec7e), [r.get("kind") for r in rec7e[-3:]]))
else:
    check("7e. (a terminate signal is not how Windows stops a console: tests/log_survives.py 24 closes a real console's "
          "window there and reads its session's end)", True)

from server_log import exception_lines  # noqa: E402
tb5 = exception_lines(text5)
check("5i. the console logged no exception", not tb5, ("%d line(s), first: %s" % (len(tb5), tb5[0][:160])) if tb5 else "")

# ══ 7  A CLEAN STOP DRAINS THE QUEUE ════════════════════════════════════════════════════════════════════════════════
L7 = new_log()
L7.event("before")
h7 = hold(L7)
h7.shut(6.0)
L7.event("first")
h7.inside.wait(5.0)
for _k in range(50):
    L7.event("ev", k=_k)
L7.event("session_summary", places=[])
L7.event("session_end")
threading.Timer(0.6, h7.go.set).start()      # the file takes writes again, after the close has begun
_n7 = len(SAID.lines)
t7 = time.time()
L7.close()
dt7 = time.time() - t7
r7 = [r["kind"] for r in records_in(L7.path)]
check("7. a clean stop drains the queue: the close waits while the writer is behind, and every record made before it - "
      "the session's summary and end last - is in the file when it returns, with nothing said of records never written",
      lambda: dt7 >= 0.5 and r7 == ["before", "first"] + ["ev"] * 50 + ["session_summary", "session_end"]
      and not [ln for ln in SAID.lines[_n7:] if "never written" in ln or "not answering" in ln],
      lambda: "close took %.2f s; %d records, the last %s; said %s" % (dt7, len(r7), r7[-2:], SAID.lines[_n7:]))
L7b = new_log()
L7b.CLOSE_WAIT_S = 0.3
L7b.event("before")
h7b = hold(L7b)
h7b.shut(5.0)                                # in 5 s whatever happens: a close that waited for it is measured, not hung
L7b.event("first")
h7b.inside.wait(5.0)
for _k in range(10):
    L7b.event("ev", k=_k)
L7b.event("session_end")
_n7b = len(SAID.lines)
t7b = time.time()
L7b.close()                                  # the file never answers while the close waits
dt7b = time.time() - t7b
said7b = SAID.lines[_n7b:]
h7b.go.set()
time.sleep(0.4)
r7b = [r["kind"] for r in records_in(L7b.path)]
check("7b. ... but a writer the file is not answering is given a moment, not the session's end: the close returns, says "
      "the log was not answering and how many records were never written - and when the file answers, only the write "
      "that was in flight lands",
      lambda: dt7b < 1.5 and len(said7b) == 1 and "not answering" in said7b[0] and "11 record(s) more" in said7b[0]
      and r7b == ["before", "first"],
      lambda: "close took %.2f s; said %s; %s" % (dt7b, said7b, r7b))
L7c = new_log()
L7c.QUEUE_B = 3 * _lenS + 2
L7c.event("before")
h7c = hold(L7c)
h7c.shut(6.0)
L7c.event("first")
h7c.inside.wait(5.0)
for _n in range(5):
    L7c._write("telemetry", {"n": _n})       # three queued, two lost - and nothing taken after them
threading.Timer(0.3, h7c.go.set).start()
L7c.close()
r7c = records_in(L7c.path)
check("7c. a hole the queue has not marked yet when the session closes is marked by the close, and written",
      lambda: [r["kind"] for r in r7c] == ["before", "first", "telemetry", "telemetry", "telemetry", "log_gap"]
      and r7c[-1]["lost"] == 2 and r7c[-1]["why"] == A.SessionLogger.QUEUE_WHY,
      lambda: [(r.get("kind"), r.get("lost")) for r in r7c])

# ══ 8  WHERE THE SESSION RAN COUNTS WHAT IS STILL IN THE QUEUE ═════════════════════════════════════════════════════
L8 = new_log()
L8.event("port", port={"id": "pa", "name": "Port A"})
h8 = hold(L8)
h8.shut(3.0)
L8.event("first")
h8.inside.wait(5.0)
L8.event("port", port={"id": "pb", "name": "Port B"})     # in the queue, the writer held
L8.event("run_start", run_seq=1)
mid8 = L8.places()
h8.go.set()
caught_up(L8)
P8 = [{"id": "pa", "name": "Port A", "runs": 0}, {"id": "pb", "name": "Port B", "runs": 1}]
check("8. where the session ran counts a base and a run still waiting in the queue - the session's summary is made "
      "right behind them at shutdown - and not twice once they are written",
      lambda: mid8 == P8 and L8.places() == P8, lambda: "%s then %s" % (json.dumps(mid8), json.dumps(L8.places())))
def _sync_held():
    lg = new_log()
    h = hold(lg)
    h.shut(2.0)
    lg.event("first")
    h.inside.wait(5.0)
    lg.event("second")
    a = lg.sync(0.2)
    h.go.set()
    return a is False and lg.sync(5.0) is True


check("8b. sync waits for the writer and says whether it caught up: false at its bound while the file is held",
      lambda: safely(lambda: _sync_held(), False) is True, lambda: "")



print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails else ("\nall checks passed (%d)" % ran))
sys.stdout.flush()
_close_logs()
sys.exit(1 if fails else 0)
