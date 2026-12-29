# -*- coding: utf-8 -*-
"""tests/log_survives.py - the session recorder survives a write that fails, and the console says when it is not recording.

WHAT IT IS FOR. A passage of 14 hours was recorded for 7: the PC slept with the session log open on a removable drive,
the first write after the wake was refused, and the recorder switched itself off for the rest of the session - one line
on the console's own window, the page saying nothing, the file ending without a close. The recorder had been written to
say so once and stop (the review of 2026-10-16, finding 27); it never tried the file again.

THE RULE NOW:
  * a write that fails OPENS A GAP, and the file is tried again - at once, then with a growing wait - on a thread of
    its own, never the writer's: the loop that flies the boat is one of the writers;
  * through a gap EVERY RECORD IS HELD in memory, in order, and written when the file is back with the time it was
    made: a gap of seconds loses nothing. The hold is bounded: past it the SAMPLES (state, telemetry, env, targets,
    track_info) are lost and counted by kind, and the EVENTS (a command, a page record, a run's start and end, a
    lifecycle record) are still held, to a second bound;
  * the held are written outside the lock, a batch at a time, each leaving the hold only when its write has returned;
    a line the file already ends with is not written twice; a file left mid-line gets an end of line first;
  * A WRITE THAT RETURNED IS NOT YET A RECORD IN THE FILE (25): a drive that drops out loses lines it had taken, and
    says so only by refusing the next one. The recorder remembers the lines it wrote - whole to a bound in bytes, then
    by a fingerprint, to a bound in number - and when the file opens it is READ BACK from its end before anything is
    added. Every line after the last one the file really holds is written again, in order, ahead of the held; a line
    no longer kept whole is counted lost and, apart, gone - never `lost: 0` over a hole. A file that cannot be read
    back is not added to, and the gap stands. (A part closed at its hour is read back too: tests/log_writer.py 9.);
  * ONE `log_gap` record closes the gap, after the late records: from, to, why, held, lost, lost_kinds, lost_from,
    lost_to, tries, last_t - and what the read-back found: again, again_from, again_to, unread, gone, gone_from,
    gone_to, ended. After a gap that lost records the streams start whole again (a full state, the
    environment in full, a targets keyframe, the plan on disk); after one that lost nothing, nothing is repeated;
  * a file that cannot be opened at startup is the same gap: the session's head is the first thing in it when it opens;
  * the 4 Hz frame carries `log_state` - on, wanted, fault {since, why, held, lost, lost_events, tries, gone, gone_events}, gaps, lost,
    last_gap, prev - so the page can say NOT RECORDING;
  * at startup the console says when the recording before this one ended without a close - read once, for that line
    and for the manifest; asked again of the file once the port is held, and asked for late when the logs folder
    could not be looked in at startup. A start that never served is not a recording before this one;
  * NOTHING FOLLOWS A SESSION'S END but a gap's own record, and a session ends with one when the console's WINDOW IS
    CLOSED, as at Ctrl-C: closing the window is how the launcher says to stop it.

DRIVEN: SessionLogger in-process with a dead handle and a gate on its open (1-13), and with a handle that takes lines,
loses them and refuses the next, as a drive that drops out does (25); the frame through Engine.state (14);
the previous recording's end from files (15-16); the routine Windows calls when a console's window closes (23); real
consoles, the first two killed hard (17-21), one whose log folder cannot be made when it starts (22), and one in a
hidden console window of its own, closed (24 - Windows only; tests/lib/hidden_window.py).

    python tests/log_survives.py      # exit 0 = pass, 1 = fail   (stdlib only)
    ASV_APP=<a copy of the app> python tests/log_survives.py      # a mutation run against a copy

PROVEN BY MUTATION: every check was run against a mutant of the code it guards, on a COPY of the app (ASV_APP), never
the source in place. The list and the results are in the handoff entry of this change (HANDOFF_ARCHIVE.md); those of
section 25, with tests/log_writer.py 9, in the entry of 2026-12-28 (the session log is read back).
"""

import argparse
import contextlib
import inspect
import io
import json
import os
import re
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
    print("".join(traceback.format_exception(_t, _e, _tb))[-800:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    # FLUSH BEFORE os._exit: it skips interpreter shutdown, so the lines above would be thrown away; and the loggers
    # are closed here, before the temp folders go (Windows will not remove a folder holding an open file).
    sys.stdout.flush()
    sys.stderr.flush()
    for lg in globals().get("_LOGS") or []:
        try:
            lg.CLOSE_WAIT_S = 0.2
            lg.close()
        except Exception:                  # noqa: BLE001 - the report is already out; tidy what can be tidied
            pass
    for p in globals().get("_PROCS") or []:
        try:
            p.kill()
        except Exception:                  # noqa: BLE001
            pass
    if globals().get("STATE") is not None:
        shutil.rmtree(STATE.dir, ignore_errors=True)
    if globals().get("LIVE") is not None:
        shutil.rmtree(LIVE.dir, ignore_errors=True)
    if globals().get("BLOCKED") is not None:
        shutil.rmtree(BLOCKED.dir, ignore_errors=True)
    if globals().get("WIN") is not None:
        shutil.rmtree(WIN.dir, ignore_errors=True)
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
    print(("  ok   " if ok else "  FAIL ") + name + ("   [" + str(detail)[:400] + "]" if detail else ""))
    if not ok:
        fails += 1


def path_in(path, obj):
    """Is `path` - or the name of its last folder - anywhere in `obj` as JSON writes it? ⚠ AS JSON WRITES IT: a
    Windows path's backslashes are DOUBLED there, so the raw path is never a substring of the text and a clause that
    asked for it could not fail on the system the console runs on (the review of 2026-12-13)."""
    text = json.dumps(obj)
    return (json.dumps(path)[1:-1] in text or path.replace("\\", "/") in text
            or os.path.basename(path.rstrip("\\/")) in text)


def until(pred, limit=5.0):
    t0 = time.time()
    while time.time() - t0 < limit:
        try:
            if pred():
                return True
        except Exception:                  # noqa: BLE001 - a recorder without the new state reads as "not yet"
            pass
        time.sleep(0.01)
    try:
        return bool(pred())
    except Exception:                      # noqa: BLE001
        return False


print("The session recorder survives a write that fails, and the console says when it is not recording:")

from console_state import ConsoleState  # noqa: E402
STATE = ConsoleState(prefix="asv_test_log_survives_")
LIVE = None
import asv_console as A  # noqa: E402
A.use_state_dir(STATE.dir)
check("0a. the suite's state is a temp folder, never the app's (not '0.': that is the crash guard's line)",
      lambda: os.path.abspath(A.LOG_DIR).startswith(os.path.abspath(STATE.dir)), lambda: "LOG_DIR=%s" % A.LOG_DIR)

_LOGS = []
_PROCS = []


def _close_logs():
    for lg in _LOGS:
        try:
            lg.CLOSE_WAIT_S = 0.2
            lg.close()
        except Exception:                  # noqa: BLE001
            pass


# registered AFTER ConsoleState's rmtree, so it runs BEFORE it (atexit is last-in first-out): Windows will not remove a
# folder holding an open file
import atexit  # noqa: E402
atexit.register(_close_logs)

FAST = (0.0, 0.05)          # the waits between tries here: at once, then every 50 ms


class _Hush(io.TextIOBase):
    """The console's window, for the checks that run the recorder in this process: every gap says a line there, and
    thirty of them would bury the results. The recorder's own lines are kept in `said`, not shown; anything else -
    a traceback from a thread - goes through. (The checks that READ those lines redirect stderr themselves.)"""

    def __init__(self, real):
        self.real = real
        self.said = []
        self._nl = False

    def write(self, s):
        if s.startswith("[log] "):
            self.said.append(s)
            self._nl = True
            return len(s)
        if s == "\n" and self._nl:
            self._nl = False
            return 1
        self._nl = False
        return self.real.write(s)

    def flush(self):
        return self.real.flush()


_HUSH = _Hush(sys.stderr)
sys.stderr = _HUSH


def new_log(waits=FAST, log_dir=None, **kw):
    """A recording in a folder of its own (session ids are to the second, so two in one folder could share a file)."""
    d = log_dir or STATE.path("logs_%d" % (len(_LOGS) + 1))
    lg = A.SessionLogger(enabled=True, log_dir=d, quiet_after_s=600, **kw)
    lg.REOPEN_WAITS = tuple(waits)
    _LOGS.append(lg)
    return lg


def caught_up(lg, limit=10.0):
    """The recorder's writer has taken every record handed to it so far (SessionLogger.sync). ⚠ SINCE 2026-12-21 A
    CALLER ONLY HANDS ITS RECORD OVER: the writer thread writes it, holds it in a gap or finds the session closed, so a
    check that reads the file, the recorder's account or its gap waits for that first - every helper below does. (A
    recorder with no sync is taken as one that writes where it is called.)"""
    fn = getattr(lg, "sync", None)
    return fn(limit) if callable(fn) else True


def lines_of(lg):
    """The file's lines as they stand (a recording on Windows ends each with CR LF: the CR is not part of a line)."""
    caught_up(lg)
    with open(lg.path, "rb") as f:
        return [x.rstrip("\r") for x in f.read().decode("utf-8", "replace").split("\n")]


def read(lg):
    """Every record in the file that parses, in file order (a line cut short is not one)."""
    out = []
    for ln in lines_of(lg):
        if ln.strip():
            try:
                r = json.loads(ln)
            except ValueError:
                continue
            if isinstance(r, dict):
                out.append(r)
    return out


def kinds(lg):
    return [r.get("kind") for r in read(lg)]


def gaps_in(lg):
    return [r for r in read(lg) if r.get("kind") == "log_gap"]


def st(lg):
    """The recorder's own account of itself, {} from one that gives none - once its writer has caught up."""
    caught_up(lg)
    try:
        s = lg.status()
    except Exception:                      # noqa: BLE001
        return {}
    return s if isinstance(s, dict) else {}


def fault(lg):
    return st(lg).get("fault") or {}


def settled(lg, limit=5.0):
    """Recording again: on, with no fault."""
    return until(lambda: st(lg).get("on") is True and not st(lg).get("fault"), limit)


class Dead:
    """The handle a sleeping PC left behind: every write is refused."""

    def __init__(self, err=(22, "Invalid argument")):
        self.err = tuple(err)
        self.writes = 0
        self.closed = False
        self.closed_by = []                 # every thread that let it go, in order

    def write(self, s):
        self.writes += 1
        raise OSError(*self.err)

    def flush(self):
        raise OSError(*self.err)

    def close(self):
        self.closed = True
        self.closed_by.append(threading.current_thread().name)


def kill(lg, err=(22, "Invalid argument")):
    caught_up(lg)                          # what was handed over before is written: the handle dies after it
    try:
        lg._f.close()
    except Exception:                      # noqa: BLE001
        pass
    lg._f = Dead(err)
    return lg._f


class Flaky:
    """A file that takes `ok` writes and refuses the rest: the drive back for a moment, then gone again."""

    def __init__(self, f, ok, then=None):
        self.f = f
        self.ok = ok
        self.then = then                    # called once, as it first refuses

    def write(self, s):
        if self.ok <= 0:
            then, self.then = self.then, None
            if then is not None:
                then()
            raise OSError(28, "No space left on device")
        self.ok -= 1
        return self.f.write(s)

    def close(self):
        return self.f.close()


class Lands:
    """A file whose next `n` writes REACH THE DRIVE and are reported refused all the same."""

    def __init__(self, f, n=1):
        self.f = f
        self.n = n

    def write(self, s):
        out = self.f.write(s)
        if self.n > 0:
            self.n -= 1
            raise OSError(5, "Input/output error")
        return out

    def close(self):
        return self.f.close()


class LandsAtClose:
    """A handle that reports a write REFUSED and keeps the line: it reaches the drive when the handle is let go. A
    text file does exactly this - the refused line stays in its buffer, and closing writes the buffer out."""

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
            with open(self.path, "a", encoding="utf-8") as f:     # as the recorder's own handle writes: text mode
                f.write("".join(self.kept))


class Slow:
    """A file that takes each line, slowly: a long hold being written to a slow drive."""

    def __init__(self, f, each=0.03):
        self.f = f
        self.each = each
        self.writes = 0

    def write(self, s):
        time.sleep(self.each)
        self.writes += 1
        return self.f.write(s)

    def close(self):
        return self.f.close()


class Forgets:
    """The handle of a drive that drops out without a word, as a removable drive does when the PC wakes. The first
    `keep` lines written reach the file. The lines after them are TAKEN - each write returns - and never reach it: they
    were still in the system's cache. From write number `die` on every write is REFUSED. `shut`: closing it is refused
    too, once it has lost a line (the system has taken the handle away). `cut`: of the first line that does not reach
    the file this many characters do, with no end of line - a write cut short (-1: the whole record, and only its end
    of line missing), and `cut_end` after them (a CR: the write was cut between the CR and the LF). `lands`: the line
    that is refused reaches the file as the handle is let go."""

    def __init__(self, f, keep, die, err=(22, "Invalid argument"), shut=True, cut=0, lands=False, cut_end=""):
        self.f = f
        self.keep = keep
        self.die = die
        self.err = tuple(err)
        self.shut = shut
        self.cut = cut
        self.cut_end = cut_end
        self.lands = lands
        self.n = 0
        self.dropped = []                   # the lines taken that never reached the file
        self.refused = []
        self.closed = False

    def write(self, s):
        if self.n >= self.die:
            self.refused.append(s)
            raise OSError(*self.err)
        self.n += 1
        if self.n <= self.keep:
            return self.f.write(s)
        if self.cut and not self.dropped:
            self.f.write(s[:self.cut] + self.cut_end)
            self.f.flush()
        self.dropped.append(s)
        return len(s)

    def flush(self):
        pass

    def close(self):
        was, self.closed = self.closed, True
        if self.lands and not was and self.refused:
            self.f.write(self.refused[0])
        try:
            self.f.close()
        except Exception:                  # noqa: BLE001
            pass
        if self.shut and not was and self.dropped:
            raise OSError(*self.err)


def forget(lg, keep, die, **kw):
    """The recorder's open handle becomes one that forgets (Forgets), once what was handed over before is written."""
    caught_up(lg)
    lg._f = fg = Forgets(lg._f, keep, die, **kw)
    return fg


def twin(lg, kind, t, **payload):
    """A record put on the recorder's queue with a time of the suite's choosing: two calls alike make the same line
    twice, as two records alike made in one millisecond do."""
    rec = dict({"t": t, "iso": time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(t)), "kind": kind}, **payload)
    with lg._q_cv:
        lg._enqueue(kind, rec, json.dumps(rec) + "\n")


class Gate:
    """Stands where SessionLogger._open stands: refuses while shut, and keeps who asked. `delay` holds each asker that
    long first - an open the drive takes its time over."""

    def __init__(self, lg, err=(21, "The device is not ready"), delay=0.0, surprise=None, wrap=None):
        self.real = getattr(lg, "_open", None)
        self.err = tuple(err)
        self.shut = True
        self.delay = delay
        self.surprise = surprise            # raised INSTEAD of the OSError while shut: something an open never should
        self.wrap = wrap                    # stands round the FIRST file handed back, then is spent
        self.wrapped = None
        self.tries = 0
        self.threads = []
        self.entered = threading.Event()
        lg._open = self

    def __call__(self, first=None):
        self.tries += 1
        self.threads.append(threading.current_thread().name)
        self.entered.set()
        if self.delay:
            time.sleep(self.delay)
        if self.shut:
            if self.surprise is not None:
                raise self.surprise("a surprise inside the open")
            raise OSError(*self.err)
        f, landed = self.real(first)
        if self.wrap is not None:
            wrap, self.wrap = self.wrap, None
            self.wrapped = wrap(f)
            return self.wrapped, landed
        return f, landed

    def open(self):
        self.shut = False


ME = threading.current_thread().name

# ══ 1-2  A WRITE THAT FAILS IS NOT THE END OF THE RECORDING ═════════════════════════════════════════════════════════
L1 = new_log()
L1.event("one")
t_one = (read(L1) or [{}])[-1].get("t")
kill(L1)
L1.event("two")                              # the write that is refused
ok1 = settled(L1)
L1.event("three")
check("1. a write that is refused is not the end of the recording: the file is opened again, the record refused is "
      "written, then the gap's own record, and the records after it land",
      lambda: ok1 and kinds(L1) == ["one", "two", "log_gap", "three"] and L1.enabled is True,
      lambda: "recording again %s; enabled %s; file: %s" % (ok1, L1.enabled, kinds(L1)))
L1b = new_log()
L1b.event("one")
caught_up(L1b)
L1b._f.close()                               # the handle closed underneath it: the write raises ValueError, not OSError
L1b.event("two")
ok1b = settled(L1b)
check("1b. a handle closed underneath the recorder is a refusal too - not a record dropped without a word, as it was",
      lambda: ok1b and kinds(L1b) == ["one", "two", "log_gap"] and "closed file" in gaps_in(L1b)[0]["why"],
      lambda: "%s %s" % (kinds(L1b), [g.get("why") for g in gaps_in(L1b)]))
g1 = (gaps_in(L1) or [{}])[0]
check("2. the gap's record says from, to, why and how many were lost: here none - the one record refused was held and "
      "written late - with the time of the last record written before it",
      lambda: isinstance(g1["from"], float) and isinstance(g1["to"], float) and t_one <= g1["from"] <= g1["to"]
      and g1["t"] == g1["to"] and "Invalid argument" in g1["why"] and g1["lost"] == 0 and g1["lost_kinds"] == {}
      and g1["lost_from"] is None and g1["lost_to"] is None and g1["held"] == 1 and g1["tries"] >= 1
      and g1["last_t"] == t_one,
      lambda: json.dumps(g1))
check("2b. a file that ended on a whole line gets no blank line in it",
      lambda: ok1 and "" not in lines_of(L1)[:-1] and lines_of(L1)[-1] == "", lambda: repr(lines_of(L1))[:300])

# ══ 3  THROUGH A GAP EVERY RECORD IS HELD, AND WRITTEN WHEN THE FILE IS BACK ════════════════════════════════════════
L3 = new_log()
L3.event("before")
gate3 = Gate(L3)                             # the file cannot be opened again yet
kill(L3)
L3._write("telemetry", {"n": 1})             # the write that is refused: a sample
L3._write("telemetry", {"n": 2})
L3._write("telemetry", {"n": 3})
L3._write("state", {"state": {"run": "running"}})
L3.routine("targets", {"sensor": "ais", "rows": []})
L3.command("/api/cmd/stop", {}, 200)
L3.event("client:guard_level", level="low")
L3.command("/api/cmd/estop", {}, 200)
until(lambda: gate3.tries >= 2)
mid3 = st(L3)
kinds3_mid = kinds(L3)
check("3. while the file cannot be opened the recorder says so: not on, a fault with why and since when, the eight "
      "records it is holding, none lost, and how many times it has tried",
      lambda: mid3["on"] is False and mid3["wanted"] is True and mid3["fault"]["held"] == 8
      and mid3["fault"]["lost"] == 0 and mid3["fault"]["tries"] >= 2
      and "Invalid argument" in mid3["fault"]["why"] and isinstance(mid3["fault"]["since"], float),
      lambda: json.dumps(mid3))
check("3b. ... and nothing reaches the file meanwhile", lambda: kinds3_mid == ["before"], lambda: kinds3_mid)
gate3.open()
ok3 = settled(L3)
L3.event("after")
g3 = (gaps_in(L3) or [{}])[0]
r3 = read(L3)
check("3c. when it opens again every record held is written, samples and events alike, in the order they were made - "
      "then the gap's own record, then what follows",
      lambda: ok3 and [r["kind"] for r in r3] == ["before", "telemetry", "telemetry", "telemetry", "state", "targets",
                                                  "command", "client:guard_level", "command", "log_gap", "after"]
      and [r.get("n") for r in r3 if r["kind"] == "telemetry"] == [1, 2, 3]
      and [r.get("path") for r in r3 if r["kind"] == "command"] == ["/api/cmd/stop", "/api/cmd/estop"],
      lambda: [r.get("kind") for r in r3])
check("3d. the gap's record counts the eight written late and none lost, and how many tries it took",
      lambda: g3["held"] == 8 and g3["lost"] == 0 and g3["lost_kinds"] == {} and g3["tries"] == gate3.tries
      and g3["tries"] >= 3,
      lambda: json.dumps(g3) + " gate tries %d" % gate3.tries)
check("3e. a record held keeps the time it was made, inside the gap - not the time it was written - so the file stays "
      "in time order, the gap's record after the late ones",
      lambda: all(g3["from"] <= r["t"] <= g3["to"] for r in r3[1:9]) and r3[10]["t"] >= g3["to"]
      and [r["t"] for r in r3] == sorted(r["t"] for r in r3) and r3[1]["t"] == g3["from"],
      lambda: [r.get("t") for r in r3] + [g3.get("from"), g3.get("to")])
after3 = st(L3)
check("3f. recording again, the recorder says how many gaps and how many lost this session, and the last gap",
      lambda: after3["on"] is True and after3["fault"] is None and after3["gaps"] == 1 and after3["lost"] == 0
      and after3["last_gap"] == {"from": g3["from"], "to": g3["to"], "why": g3["why"], "lost": 0, "held": 8,
                                 "again": 0, "gone": 0},
      lambda: json.dumps(after3))

# ══ 4  THE FILE IS TRIED ON A THREAD OF ITS OWN, AND THE HOLD IS WRITTEN OUTSIDE THE LOCK ═══════════════════════════
check("4. the file is tried again and again, and never by the writer: every try was the recorder's own thread",
      lambda: gate3.tries >= 3 and ME not in gate3.threads and set(gate3.threads) == {"log-reopen"},
      lambda: "%d tries by %s; the writer is %s" % (gate3.tries, sorted(set(gate3.threads)), ME))
L4 = new_log()
L4.event("before")
gate4 = Gate(L4, delay=0.6)                  # an open the drive takes 0.6 s to refuse
kill(L4)
L4.event("first")
in4 = gate4.entered.wait(3.0)                # the recorder's thread is inside the open now
t4 = time.time()
for _k in range(20):
    L4.event("burst", k=_k)
dt4 = time.time() - t4
check("4b. a writer never waits on the open: twenty records are taken in while one try is still inside it",
      lambda: in4 and dt4 < 0.3, lambda: "inside the open %s; twenty writes took %.3f s" % (in4, dt4))
gate4.delay = 0.0
gate4.open()
ok4 = settled(L4)
check("4c. ... and all twenty-one are in the file once it opens, in order, the gap's record after them",
      lambda: ok4 and kinds(L4) == ["before", "first"] + ["burst"] * 20 + ["log_gap"]
      and [r["k"] for r in read(L4) if r["kind"] == "burst"] == list(range(20)), lambda: kinds(L4)[:4] + kinds(L4)[-2:])
check("4d. the first try is at once, and the waits grow to no more than half a minute",
      lambda: A.SessionLogger.REOPEN_WAITS[0] == 0 and list(A.SessionLogger.REOPEN_WAITS) == sorted(A.SessionLogger.REOPEN_WAITS)
      and 1 < max(A.SessionLogger.REOPEN_WAITS) <= 30, lambda: getattr(A.SessionLogger, "REOPEN_WAITS", None))
L4e = new_log()
L4e.GAP_BATCH_N = 5
L4e.event("before")
gate4e = Gate(L4e, wrap=lambda f: Slow(f, 0.03))      # the file is back, and takes each line slowly
kill(L4e)
for _k in range(40):
    L4e.event("held", k=_k)                  # forty lines to write: 1.2 s of it
gate4e.open()
in4e = until(lambda: gate4e.wrapped is not None and gate4e.wrapped.writes >= 3, 5.0)    # the catching up has begun
t4e = time.time()
for _k in range(20):
    L4e.event("during", k=_k)                # twenty more records made while the hold is being written
dt4e = time.time() - t4e
still4e = fault(L4e).get("held", 0) > 0      # ... and it was still being written when they were all in
ok4e = settled(L4e, 15.0)
r4e = read(L4e)
check("4e. a writer never waits on the catching up either: twenty records are taken in while a long hold is still being "
      "written, a line at a time, to a slow file",
      lambda: in4e and still4e and dt4e < 0.5,
      lambda: "catching up %s, still at it afterwards %s; twenty writes took %.3f s" % (in4e, still4e, dt4e))
check("4f. ... and every record is in the file once, in the order it was made - those made during the catching up "
      "after those held before it - with the gap's record last",
      lambda: ok4e and [r["kind"] for r in r4e] == ["before"] + ["held"] * 40 + ["during"] * 20 + ["log_gap"]
      and [r["k"] for r in r4e if r["kind"] == "held"] == list(range(40))
      and [r["k"] for r in r4e if r["kind"] == "during"] == list(range(20)) and r4e[-1]["held"] == 60,
      lambda: "%d records; gap %s" % (len(r4e), json.dumps(r4e[-1]) if r4e else None))
L4g = new_log()
L4g.event("one")
_got4g = []
with L4g._lock:                              # a writer holding the lock on a slow drive
    _t4g = threading.Thread(target=lambda: _got4g.append(L4g.status()), daemon=True)
    _t4g.start()
    _t4g.join(1.5)
    free4g = not _t4g.is_alive()
_t4g.join(3.0)
check("4g. the recorder's account is read without the write lock: the frame is built four times a second, and it does "
      "not wait behind a writer on a slow drive",
      lambda: free4g and _got4g and _got4g[0]["on"] is True, lambda: "answered while the lock was held: %s" % free4g)

L4h = new_log()
L4h.event("one")
dead4h = kill(L4h)
gate4h = Gate(L4h)                           # (shut: the file is not opened again before the handle is looked at)
L4h.event("two")                             # the refused write: the writer opens the gap
caught_up(L4h)
at4h = (dead4h.writes, L4h._f)
gate4h.open()
ok4h = settled(L4h)
check("4h. the handle the failure left is let go by the recorder's own thread, never the writer's: closing it writes "
      "what it still holds, and that is a file call - on a drive that takes its time to refuse, the loop that flies "
      "the boat waited through it with the write lock held",
      lambda: ok4h and at4h == (1, None) and dead4h.closed is True and dead4h.closed_by == ["log-reopen"]
      and ME not in dead4h.closed_by,
      lambda: "writes %s; let go %s, by %s (this thread is %s)" % (at4h[0], dead4h.closed, dead4h.closed_by, ME))

# ══ 5  THE HOLD IS BOUNDED ══════════════════════════════════════════════════════════════════════════════════════════
L5 = new_log()
L5.event("before")
_len5 = len(json.dumps({"t": 1767335419.123, "iso": "2026-01-02T03:30:19", "kind": "telemetry", "n": 0})) + 1
L5.GAP_HOLD_B = 3 * _len5 + 2                # room for three samples
L5.GAP_EVENT_B = 2 * len(json.dumps({"t": 1767335419.123, "iso": "2026-01-02T03:30:19", "kind": "ev", "k": 0})) + 6
gate5 = Gate(L5)
kill(L5)
_t5 = {}
for _k in range(5):
    if _k == 3:
        time.sleep(0.04)
        _t5["a"] = time.time()               # the fourth is the FIRST one lost ...
    L5._write("telemetry", {"n": _k})        # three held, two lost
    if _k == 3:
        _t5["b"] = time.time()
        time.sleep(0.04)
    time.sleep(0.002)
L5.event("ev", k=0)                          # an event past the first bound: still held ...
L5.event("ev", k=1)
L5.event("ev", k=2)                          # ... to the second, and past that lost too
time.sleep(0.04)
_t5["c"] = time.time()
L5._write("state", {"n": 9})                 # a sample again: lost - and the LAST one lost
_t5["d"] = time.time()
mid5 = fault(L5)
gate5.open()
ok5 = settled(L5)
g5 = (gaps_in(L5) or [{}])[0]
r5 = read(L5)
t5 = {}
check("5. the hold is bounded: past it a SAMPLE is lost and counted by its kind - the first ones are the ones kept - "
      "while an EVENT is still held, to a second bound, and past that lost too",
      lambda: ok5 and mid5["held"] == 5 and mid5["lost"] == 4 and g5["held"] == 5 and g5["lost"] == 4
      and g5["lost_kinds"] == {"telemetry": 2, "ev": 1, "state": 1}
      and [(r["kind"], r.get("n", r.get("k"))) for r in r5[1:-1]] == [("telemetry", 0), ("telemetry", 1), ("telemetry", 2),
                                                                     ("ev", 0), ("ev", 1)],
      lambda: json.dumps([mid5, g5]) + " " + str([(r["kind"], r.get("n", r.get("k"))) for r in r5]))
check("5b. ... and the record says between which times records were lost: after the last sample kept, up to the last "
      "one lost",
      lambda: isinstance(g5["lost_from"], float) and isinstance(g5["lost_to"], float)
      and r5[3]["t"] <= g5["lost_from"] <= g5["lost_to"] <= g5["to"] and g5["lost_from"] >= g5["from"],
      lambda: json.dumps({k: g5.get(k) for k in ("from", "lost_from", "lost_to", "to")}))
check("5b2. ... lost_from is WHEN THE FIRST ONE LOST WAS MADE and lost_to when the last was - four were lost here over a "
      "tenth of a second, and neither time is the other's",
      lambda: _t5["a"] - 0.002 <= g5["lost_from"] <= _t5["b"] + 0.002 and _t5["c"] - 0.002 <= g5["lost_to"] <= _t5["d"] + 0.002
      and g5["lost_to"] - g5["lost_from"] >= 0.03,
      lambda: "first lost made in [%.3f, %.3f], last in [%.3f, %.3f]; the record says %s .. %s"
      % (_t5["a"], _t5["b"], _t5["c"], _t5["d"], g5.get("lost_from"), g5.get("lost_to")))
check("5c. the bounds the console runs with: megabytes of lines - an hour and more of a passage - and events past them",
      lambda: (4 << 20) <= A.SessionLogger.GAP_HOLD_B <= (64 << 20) and (1 << 20) <= A.SessionLogger.GAP_EVENT_B <= (16 << 20)
      and 10 <= A.SessionLogger.GAP_BATCH_N <= 5000 and "command" not in A.SessionLogger.GAP_SAMPLE_KINDS
      and set(A.SessionLogger.GAP_SAMPLE_KINDS) >= {"state", "telemetry", "env", "targets"},
      lambda: (getattr(A.SessionLogger, "GAP_HOLD_B", None), getattr(A.SessionLogger, "GAP_EVENT_B", None),
               getattr(A.SessionLogger, "GAP_BATCH_N", None)))
L5d = new_log()
L5d.GAP_HOLD_B = 0
L5d.GAP_EVENT_B = 0
L5d.GAP_KINDS_MAX = 3
L5d.event("before")
gate5d = Gate(L5d)
kill(L5d)
for _k in ("a", "b", "c", "d", "e", "a", "d"):
    L5d.event("client:" + _k)
gate5d.open()
ok5d = settled(L5d)
g5d = (gaps_in(L5d) or [{}])[0]
check("5d. the kinds counted by name are bounded too - a page names its own kinds: past the bound a new kind is "
      "counted as 'other', one already counted keeps its name",
      lambda: ok5d and g5d["lost"] == 7 and g5d["lost_kinds"] == {"client:a": 2, "client:b": 1, "client:c": 1, "other": 3}
      and g5d["held"] == 0 and 8 <= A.SessionLogger.GAP_KINDS_MAX <= 256,
      lambda: json.dumps(g5d))
L5e = new_log()
L5e.event("before")
L5e.GAP_HOLD_B = 300
gate5e = Gate(L5e)
kill(L5e)
for _k in range(400):
    L5e._write("telemetry", {"n": _k, "pad": "x" * 200})
caught_up(L5e)
big5e = sum(len(x) for x in L5e._gap["held"]) if L5e._gap else -1
gate5e.open()
settled(L5e)
check("5e. a flood of samples through a long gap does not grow the hold past its bound",
      lambda: 0 <= big5e <= 300 and gaps_in(L5e)[0]["lost"] >= 399, lambda: "%d bytes held of 400 samples" % big5e)

L5f = new_log()
L5f.GAP_HOLD_B = 0                           # no room for a sample ...
L5f.GAP_EVENT_B = 100                        # ... and room for one short event
L5f.event("before")
gate5f = Gate(L5f)
kill(L5f)
for _k in range(3):
    L5f._write("telemetry", {"n": _k})       # lost: her track and readings
mid5f = dict(fault(L5f))
L5f.event("held")                            # an event: held
L5f.command("/api/cmd/arm", {}, 200)         # an EVENT, and no room left for it: lost
L5f.event("client:note", text="x" * 60)      # ... and another
end5f = dict(fault(L5f))
gate5f.open()
settled(L5f)
check("5f. the fault says how many of the lost were EVENTS - a command, a page's record - apart from her track and "
      "readings: the page may say 'commands and events are still held' only while none of them has been lost",
      lambda: mid5f["lost"] == 3 and mid5f["lost_events"] == 0 and end5f["lost"] == 5 and end5f["lost_events"] == 2
      and end5f["held"] == 1,
      lambda: json.dumps([mid5f, end5f]))
# 5g. THE LOAD RECORDS ARE SAMPLES (host_load, client:perf - 2026-12-13): a minute's load is lost before an event is, as
# her track and readings are - room for one short event, none for a sample, and the event is the one kept.
L5g = new_log()
L5g.GAP_HOLD_B = 0                           # no room for a sample ...
L5g.GAP_EVENT_B = 100                        # ... and room for one short event
L5g.event("before")
gate5g = Gate(L5g)
kill(L5g)
L5g.routine("host_load", {"span_s": 60.0, "ticks": 240, "late": 0})
L5g.event("client:perf", span_s=60.0, frames=240)
L5g.event("held")
end5g = dict(fault(L5g))
gate5g.open()
settled(L5g)
g5g = (gaps_in(L5g) or [{}])[0]
r5g = [r["kind"] for r in read(L5g)]
check("5g. the minute's load is a SAMPLE through a gap: host_load and client:perf are lost first and counted as such, "
      "not as events, and the event the hold had room for is kept",
      lambda: end5g["lost"] == 2 and end5g["lost_events"] == 0 and end5g["held"] == 1
      and g5g.get("lost_kinds") == {"host_load": 1, "client:perf": 1} and "held" in r5g and "host_load" not in r5g,
      lambda: json.dumps([end5g, g5g.get("lost_kinds"), r5g]))

# ══ 6  A FILE LEFT MID-LINE; A FILE THAT FAILS AGAIN; A WRITE THAT LANDED ═══════════════════════════════════════════
L6 = new_log()
L6.event("before")
gate6 = Gate(L6)
kill(L6)
L6.event("held")
with open(L6.path, "ab") as _f:
    _f.write(b'{"t": 1.0, "kind": "tele')      # what a write cut short leaves: no end of line
gate6.open()
ok6 = settled(L6)
L6.event("after")
ln6 = [x for x in lines_of(L6) if x]
check("6. a file left mid-line gets an end of line first: the cut line stands alone, and every record after it parses",
      lambda: ok6 and ln6[1] == '{"t": 1.0, "kind": "tele' and kinds(L6) == ["before", "held", "log_gap", "after"]
      and len(ln6) == 5,
      lambda: [x[:40] for x in ln6])

L6b = new_log()
L6b.event("before")
gate6b = Gate(L6b, wrap=lambda f: Flaky(f, 2))    # the first file back takes two of the held and no more
kill(L6b)
for _k in range(3):
    L6b.event("ev", k=_k)
until(lambda: gate6b.tries >= 1)
gate6b.open()
ok6b = settled(L6b)
r6b = read(L6b)
check("6b. a file that opens and then refuses part-way leaves the gap standing, and what it DID take is not written a "
      "second time: every record once, and ONE record for the gap, once it has closed",
      lambda: ok6b and [(r["kind"], r.get("k")) for r in r6b] == [("before", None), ("ev", 0), ("ev", 1), ("ev", 2), ("log_gap", None)]
      and r6b[-1]["held"] == 3 and r6b[-1]["lost"] == 0 and r6b[-1]["tries"] >= 3 and st(L6b)["gaps"] == 1,
      lambda: [(r.get("kind"), r.get("k"), r.get("held")) for r in r6b] + [st(L6b)])
L6g = new_log()
L6g.event("before")
_len6g = len(json.dumps({"t": 1767335419.123, "iso": "2026-01-02T03:30:19", "kind": "telemetry", "n": 0})) + 1
L6g.GAP_HOLD_B = 4 * _len6g + 2             # room for four samples
L6g.GAP_EVENT_B = 0
gate6g = Gate(L6g)                           # the first file back takes two of the held, refuses - and is gone again
gate6g.wrap = lambda f: Flaky(f, 2, then=lambda: setattr(gate6g, "shut", True))
kill(L6g)
for _k in range(4):
    L6g._write("telemetry", {"n": _k})       # the hold is full
until(lambda: gate6g.tries >= 1)
gate6g.open()
until(lambda: gate6g.shut and fault(L6g).get("held") == 2)
mid6g = fault(L6g)
for _k in range(4, 6):
    L6g._write("telemetry", {"n": _k})       # two more: the two the file took have left room for them
mid6g2 = fault(L6g)
gate6g.open()
ok6g = settled(L6g)
r6g = read(L6g)
check("6g. what a file took before it failed again is ROOM in the hold again: the bound is on what is held NOW, not on "
      "everything held since the gap began - so a drive that comes and goes does not lose records for want of room "
      "it has",
      lambda: ok6g and mid6g.get("held") == 2 and mid6g2.get("held") == 4 and mid6g2.get("lost") == 0
      and [r.get("n") for r in r6g if r.get("kind") == "telemetry"] == [0, 1, 2, 3, 4, 5]
      and r6g[-1].get("kind") == "log_gap" and r6g[-1]["held"] == 6 and r6g[-1]["lost"] == 0,
      lambda: json.dumps([mid6g, mid6g2]) + " "
      + str([(r.get("kind"), r.get("n"), r.get("held"), r.get("lost")) for r in r6g]))
L6b2 = new_log()
L6b2.event("before")
gate6b2 = Gate(L6b2, wrap=lambda f: Flaky(f, 2))  # ... and one that takes both of the held, and refuses the gap's record
kill(L6b2)
for _k in range(2):
    L6b2.event("ev", k=_k)
until(lambda: gate6b2.tries >= 1)
gate6b2.open()
until(lambda: gate6b2.wrapped is not None and gate6b2.wrapped.ok == 0)
ok6b2 = settled(L6b2)
r6b2 = read(L6b2)
check("6b2. the gap is closed by its record being WRITTEN, not by the file opening: a file that takes the held and "
      "refuses the gap's record leaves it standing, and the next try writes the record alone",
      lambda: ok6b2 and [(r["kind"], r.get("k")) for r in r6b2] == [("before", None), ("ev", 0), ("ev", 1), ("log_gap", None)]
      and r6b2[-1]["held"] == 2 and r6b2[-1]["tries"] >= 3 and st(L6b2)["gaps"] == 1,
      lambda: [(r.get("kind"), r.get("k"), r.get("held"), r.get("tries")) for r in r6b2] + [st(L6b2)])
L6c = new_log()
L6c.event("before")
gate6c = Gate(L6c, surprise=RuntimeError)
kill(L6c)
L6c.event("held")
until(lambda: gate6c.tries >= 3)
alive6c = getattr(L6c, "_reopener", None) is not None and L6c._reopener.is_alive()
gate6c.open()
ok6c = settled(L6c)
check("6c. the recorder's thread is the only way back, and it does not end on a surprise: an open that raises "
      "something no open should is one more try that failed",
      lambda: alive6c and ok6c and kinds(L6c) == ["before", "held", "log_gap"] and gaps_in(L6c)[0]["tries"] >= 4,
      lambda: "alive %s; recording again %s; %s" % (alive6c, ok6c, kinds(L6c)))
L6d = new_log()
L6d.event("before")
caught_up(L6d)
L6d._f = Lands(L6d._f)                       # the next write reaches the drive, and is reported refused
L6d.command("/api/cmd/estop", {}, 200)
ok6d = settled(L6d)
L6d.event("after")
r6d = read(L6d)
check("6d. a write reported refused that had in fact reached the drive is not written a second time - a command twice "
      "in the file is two commands to a reader: the file already ends with it, so it is counted as written",
      lambda: ok6d and [r["kind"] for r in r6d] == ["before", "command", "log_gap", "after"] and r6d[2]["held"] == 1
      and r6d[2]["lost"] == 0,
      lambda: [r.get("kind") for r in r6d])
L6e = new_log()
L6e.event("before")
gate6e = Gate(L6e, wrap=lambda f: Lands(f))  # ... and the same of a line that lands, reported refused, while catching up
kill(L6e)
for _k in range(3):
    L6e.event("ev", k=_k)
until(lambda: gate6e.tries >= 1)
gate6e.open()
ok6e = settled(L6e)
check("6e. ... and of a held line that lands and is reported refused while the hold is being written",
      lambda: ok6e and [(r["kind"], r.get("k")) for r in read(L6e)] == [("before", None), ("ev", 0), ("ev", 1), ("ev", 2), ("log_gap", None)]
      and gaps_in(L6e)[0]["held"] == 3,
      lambda: [(r.get("kind"), r.get("k")) for r in read(L6e)])
L6f = new_log()
L6f.event("ev", k=7)
gate6f = Gate(L6f)
kill(L6f)
L6f.event("other")
caught_up(L6f)
with open(L6f.path, "ab") as _f:             # the file now ends with a LONGER line whose last bytes are the held line's
    _f.write(b'{"pad": 1}' + L6f._gap["held"][0].encode("utf-8"))
gate6f.open()
ok6f = settled(L6f)
check("6f. only the WHOLE last line counts as already written: a file whose last line merely ENDS with the held line's "
      "text - a longer line - has the held line written after it",
      lambda: ok6f and kinds(L6f) == ["ev", "other", "log_gap"] and len([x for x in lines_of(L6f) if x]) == 4,
      lambda: "%s; %d lines" % (kinds(L6f), len([x for x in lines_of(L6f) if x])))

L6h = new_log()
L6h.event("before")
caught_up(L6h)
try:
    L6h._f.close()
except Exception:                          # noqa: BLE001
    pass
L6h._f = h6h = LandsAtClose(L6h.path)        # the refused line stays in the handle, and lands when it is let go
gate6h = Gate(L6h)
L6h.command("/api/cmd/arm", {}, 200)
L6h.event("after")
until(lambda: gate6h.tries >= 1)             # a first try: the file cannot be opened yet
let_go6h = h6h.closed                        # ... and the handle has been let go all the same, before the look
gate6h.open()
ok6h = settled(L6h)
L6h2 = new_log()                             # ... and a file that opens at the FIRST try
L6h2.event("before")
caught_up(L6h2)
try:
    L6h2._f.close()
except Exception:                          # noqa: BLE001
    pass
L6h2._f = LandsAtClose(L6h2.path)
L6h2.command("/api/cmd/arm", {}, 200)
ok6h2 = settled(L6h2)
check("6h. a refused line that reaches the drive only AS THE DEAD HANDLE IS LET GO is not written a second time: the "
      "handle is let go BEFORE the file is looked at, so what its closing wrote is seen there - the ordinary way a "
      "command came to be in a recording twice",
      lambda: ok6h and kinds(L6h) == ["before", "command", "after", "log_gap"] and gaps_in(L6h)[0]["held"] == 2
      and gaps_in(L6h)[0]["lost"] == 0 and let_go6h is True
      and ok6h2 and kinds(L6h2) == ["before", "command", "log_gap"],
      lambda: "%s %s; let go at the first try: %s; opened at the first try: %s"
      % (kinds(L6h), json.dumps(gaps_in(L6h)[:1]), let_go6h, kinds(L6h2)))

# ══ 7  A SECOND FAILURE IS A SECOND GAP ═════════════════════════════════════════════════════════════════════════════
kill(L1)
L1.event("four")
ok7 = settled(L1)
L1.event("five")
check("7. a second refusal is a second gap, closed the same way - the recorder's thread is there for it again",
      lambda: ok7 and kinds(L1) == ["one", "two", "log_gap", "three", "four", "log_gap", "five"]
      and st(L1)["gaps"] == 2 and st(L1)["lost"] == 0,
      lambda: "%s %s" % (kinds(L1), json.dumps(st(L1))))
L7b = new_log()
L7b.GAP_HOLD_B = 0                           # nothing is held here: every record made in a gap is lost
L7b.GAP_EVENT_B = 0
L7b.event("before")
kill(L7b)
L7b.event("a")                               # lost
ok7b1 = settled(L7b)
# ⚠ HELD SHUT UNTIL BOTH ARE REFUSED: the recorder's own thread tries at once, and on a busy PC it could open the file
# between the two - one gap of one record and a record written straight, on a console that is right (the review)
gate7b = Gate(L7b)
kill(L7b)                                    # ... and a second gap straight after the first, no record between them
L7b.event("b")
L7b.event("c")
until(lambda: gate7b.tries >= 1)
gate7b.open()
ok7b2 = settled(L7b)
g7b = gaps_in(L7b)
check("7b. the records lost add up over the session's gaps, and a gap that opens straight after one names that gap's "
      "own record as the last one written before it",
      lambda: ok7b1 and ok7b2 and len(g7b) == 2 and [g["lost"] for g in g7b] == [1, 2] and st(L7b)["lost"] == 3
      and st(L7b)["gaps"] == 2 and st(L7b)["last_gap"]["lost"] == 2 and g7b[1]["last_t"] == g7b[0]["t"]
      and kinds(L7b) == ["before", "log_gap", "log_gap"],
      lambda: "%s %s" % (json.dumps(st(L7b)), [(g.get("lost"), g.get("last_t"), g.get("t")) for g in g7b]))

# ══ 8  THE RUN'S BOOKKEEPING GOES ON THROUGH A GAP; THE STREAMS START WHOLE AGAIN AFTER ONE THAT LOST RECORDS ═══════
nan = float("nan")


def blocks():
    return {"env": {"ok": True, "wind_kn": 10.0, "age_s": 30, "fetched_at": 1.0, "obs_t": 500.0},
            "water": {"ok": True, "offset_m": 0.5, "age_s": 60},
            "current": {"ok": True, "speed_kn": 0.4, "set_deg": 90.0, "sampled_t": 100.0},
            "density": {"ok": True, "rho": 1025.0}}


def frame(run="idle", seq=0, lat=42.0, behavior="goto"):
    ev = {"type": "state", "run": run, "run_seq": seq, "behavior": behavior, "armed": True, "estop": False,
          "autonomy": "auto" if run == "running" else "armed", "note": "", "wp_index": 0, "wp_total": 1,
          "run_completion": "loiter", "vessel_id": "v1", "loop_fault": None, "supervisor_held": None,
          "status": {"lat_deg": lat, "lon_deg": -70.0, "heading_deg": 90.0, "sog_kn": 3.0, "speed_key": "survey",
                     "battery_v": 24.0, "battery_pct": 90.0, "energy_type": "battery"}}
    ev.update(blocks())
    return ev


L8 = new_log()
_missions8 = []
L8.mission_source = lambda: (_missions8.append(1), {"rev": 3, "waypoints": []})[1]
L8.state(frame("running", 1))                # run_start, the environment in full, a full state
w8 = L8.wakes
n8 = len(read(L8))
gate8 = Gate(L8)
kill(L8)
L8.event("x")                                # the write that is refused
L8.state(frame("running", 2, behavior="rth"))   # in the gap: run 1 superseded, run 2 started, a full state
mid8 = fault(L8)
gate8.open()
ok8 = settled(L8)
L8.state(frame("running", 2, behavior="rth"))   # the SAME frame again, at once: nothing salient, well inside a second
time.sleep(0.15)
r8 = read(L8)[n8:]
k8 = [r["kind"] for r in r8]
g8 = (gaps_in(L8) or [{}])[0]
check("8. the run's bookkeeping goes on through a gap: the run that ended in it, the one that began and the snapshot "
      "of that moment are all in the file after it, written late",
      lambda: ok8 and k8[:5] == ["x", "run_end", "run_start", "state", "log_gap"] and r8[1]["run"] == "superseded"
      and r8[2]["run_seq"] == 2 and g8["lost"] == 0 and mid8["held"] == 4,
      lambda: "%s %s" % (k8, json.dumps(g8)))
check("8b. after a gap that lost nothing there is no hole, and nothing is repeated: the same frame again writes no "
      "second state and no environment, the targets are not started again, the plan is not read again",
      lambda: k8.count("state") == 1 and "env" not in k8 and "mission" not in k8 and L8.wakes == w8 and not _missions8,
      lambda: "%s wakes %s -> %s, plan read %d time(s)" % (k8, w8, L8.wakes, len(_missions8)))
L8c = new_log()
_missions8c = []
L8c.mission_source = lambda: (_missions8c.append(1), {"rev": 3, "waypoints": []})[1]
L8c.state(frame("running", 1))
w8c = L8c.wakes
n8c = len(read(L8c))
L8c.GAP_HOLD_B = 150                         # room for the event refused, not for a state snapshot
gate8c = Gate(L8c)
kill(L8c)
L8c.event("x")
L8c.state(frame("running", 2, behavior="rth"))   # run_end and run_start held (events); the snapshot is lost
gate8c.open()
ok8c = settled(L8c)
L8c.state(frame("running", 2, behavior="rth"))   # the same frame again, at once
got8c = until(lambda: "mission" in kinds(L8c), 3.0)
r8c = read(L8c)[n8c:]
k8c = [r["kind"] for r in r8c]
g8c = (gaps_in(L8c) or [{}])[0]
check("8c. after a gap that LOST records the streams start whole again: the next frame is written as a full state, and "
      "the environment in full, though nothing in it changed and no second had passed",
      lambda: ok8c and g8c["lost_kinds"] == {"state": 1} and k8c[:4] == ["x", "run_end", "run_start", "log_gap"]
      and k8c.count("state") == 1 and k8c.count("env") == 1
      and [r for r in r8c if r["kind"] == "env"][0]["full"] is True
      and [r for r in r8c if r["kind"] == "state"][0]["t"] >= g8c["to"],
      lambda: "%s %s" % (k8c, json.dumps(g8c)))
check("8d. ... the targets start again from a keyframe (the wake count their stream reads moved by one), and the plan "
      "on disk is written again, once, saying why",
      lambda: L8c.wakes == w8c + 1 and got8c and len(_missions8c) == 1
      and [r for r in r8c if r["kind"] == "mission"][0]["why"] == "log_gap",
      lambda: "wakes %s -> %s; plan read %d time(s); %s" % (w8c, L8c.wakes, len(_missions8c), k8c))
L8e = new_log()
L8e.event("port", port={"id": "pa", "name": "Port A"})
gate8e = Gate(L8e)
kill(L8e)
L8e.event("port", port={"id": "pb", "name": "Port B"})     # refused: held
L8e.event("run_start", run_seq=1)                          # held
mid8e = L8e.places()
gate8e.open()
ok8e = settled(L8e)
P8E = [{"id": "pa", "name": "Port A", "runs": 0}, {"id": "pb", "name": "Port B", "runs": 1}]
check("8e. where the session ran counts a record HELD at once: a base she moved to and a run started in a gap are in "
      "the session's places while the gap stands - and are not counted a second time when they reach the file",
      lambda: ok8e and mid8e == P8E and L8e.places() == P8E and kinds(L8e) == ["port", "port", "run_start", "log_gap"],
      lambda: "in the gap %s; after it %s; %s" % (json.dumps(mid8e), json.dumps(L8e.places()), kinds(L8e)))
L8f = new_log(waits=(0.0, 30.0))
L8f.event("port", port={"id": "pa", "name": "Port A"})
gate8f = Gate(L8f)
kill(L8f)
L8f.event("port", port={"id": "pb", "name": "Port B"})     # refused: held
L8f.event("run_start", run_seq=1)                          # held
until(lambda: gate8f.tries >= 1)
L8f.event("session_summary", places=L8f.places())          # the console's own two lines at shutdown (main), in a gap
L8f.event("session_end")
gate8f.open()
L8f.close()                                                # the last try: the file opens
r8f = read(L8f)
sum8f = [r for r in r8f if r.get("kind") == "session_summary"]
check("8f. so the SUMMARY of a session that ends in a gap names them: it is made while they are held, written behind "
      "them by the close's last try, and the playback picker reads the base she moved to and her run from it",
      lambda: [r["kind"] for r in r8f] == ["port", "port", "run_start", "session_summary", "session_end", "log_gap"]
      and len(sum8f) == 1 and sum8f[0]["places"] == P8E and A._summary_places(L8f.path) == P8E
      and A.places_label(A._summary_places(L8f.path)) == A.places_label(P8E),
      lambda: "%s %s" % ([r.get("kind") for r in r8f], json.dumps([r.get("places") for r in sum8f])))
L8g = new_log()
L8g.event("port", port={"id": "pa", "name": "Port A"})
L8g.GAP_HOLD_B = 0                           # no room at all: every record of this gap is lost
L8g.GAP_EVENT_B = 0
gate8g = Gate(L8g)
kill(L8g)
L8g.event("port", port={"id": "pb", "name": "Port B"})     # refused, and LOST
L8g.event("run_start", run_seq=1)                          # lost
mid8g = (fault(L8g), L8g.places())
gate8g.open()
ok8g = settled(L8g)
check("8g. ... and a record LOST is not counted: nothing in the file would bear it out",
      lambda: ok8g and mid8g[0].get("lost") == 2 and mid8g[0].get("held") == 0
      and mid8g[1] == [{"id": "pa", "name": "Port A", "runs": 0}] and L8g.places() == mid8g[1]
      and kinds(L8g) == ["port", "log_gap"],
      lambda: "%s; after it %s; %s" % (json.dumps(mid8g), json.dumps(L8g.places()), kinds(L8g)))

# ══ 9  QUIET IS NOT A LOSS ══════════════════════════════════════════════════════════════════════════════════════════
L9 = new_log()
L9.GAP_HOLD_B = 0                            # nothing of a sample is held: one that came through would be counted lost
L9.event("before")
L9.quiet_on("the suite")
gate9 = Gate(L9)
kill(L9)
L9.command("/api/cmd/arm", {}, 200)          # refused: the gap opens, the command is held
L9.routine("targets", {"sensor": "ais"})     # the recording is quiet: this was never going to be written
mid9 = fault(L9)
gate9.open()
ok9 = settled(L9)
check("9. a record the quiet rule drops is not counted lost: quiet, a gap holds the command and loses nothing",
      lambda: ok9 and mid9["lost"] == 0 and mid9["held"] == 1 and (gaps_in(L9) or [{}])[0]["lost"] == 0
      and kinds(L9) == ["before", "log_quiet", "command", "log_gap"],
      lambda: "%s %s" % (json.dumps(mid9), kinds(L9)))

# ══ 10  CLOSING ═════════════════════════════════════════════════════════════════════════════════════════════════════
L10 = new_log()
L10.event("one")
L10.close()
L10.event("late")
time.sleep(0.2)
check("10. a recorder that is closed stays closed: a record after the close opens no gap and reaches no file",
      lambda: kinds(L10) == ["one"] and st(L10).get("on") is False and not st(L10).get("fault"),
      lambda: "%s %s" % (kinds(L10), json.dumps(st(L10))))
L10b = new_log(waits=(0.0, 30.0))            # one try at once, the next half a minute off
L10b.event("one")
gate10b = Gate(L10b)
kill(L10b)
L10b.event("session_end")                    # refused; held
until(lambda: gate10b.tries >= 1)
gate10b.open()                               # the file can be opened now - and the thread's next try is far off
_err10b = io.StringIO()
with contextlib.redirect_stderr(_err10b):
    L10b.close()
tries10b = gate10b.tries
check("10b. closing in a gap tries the file once more itself, so what was held - the session's end among it - is "
      "written if the file can be opened by then, and nothing is said of records never written",
      lambda: kinds(L10b) == ["one", "session_end", "log_gap"] and "never written" not in _err10b.getvalue(),
      lambda: "%s %s" % (kinds(L10b), _err10b.getvalue()[:200]))
t10b = A._prev_tail(os.path.dirname(L10b.path), os.path.basename(L10b.path))
check("10b2. ... and that file ENDED WITH A CLOSE for the start after it, though the gap's record is its last line: it "
      "is not called cut short",
      lambda: t10b.get("ended_clean") is True and t10b.get("last_kind") == "log_gap" and A.prev_unclosed_of(t10b) is None,
      lambda: json.dumps(t10b))
L10b.event("late")
dead10b = until(lambda: getattr(L10b, "_reopener", "missing") is None or not L10b._reopener.is_alive(), 3.0)
check("10c. ... and after it the recorder's thread is gone, nothing more is tried and nothing more written",
      lambda: dead10b and gate10b.tries == tries10b and kinds(L10b) == ["one", "session_end", "log_gap"],
      lambda: "thread gone %s; tries %d -> %d; %s" % (dead10b, tries10b, gate10b.tries, kinds(L10b)))
L10h = new_log(waits=(0.0, 30.0))
_missions10h = []
L10h.mission_source = lambda: (_missions10h.append(1), {"rev": 3, "waypoints": []})[1]
L10h.GAP_HOLD_B = 0                          # no room for a sample ...
L10h.GAP_EVENT_B = 400                       # ... and room for the session's end
L10h.event("one")
gate10h = Gate(L10h)
kill(L10h)
for _k in range(3):
    L10h._write("telemetry", {"n": _k})      # lost
L10h.event("session_end")                    # held
until(lambda: gate10h.tries >= 1)
gate10h.open()
L10h.close()
time.sleep(0.3)                              # a thread started as the gap closed would have read the plan by now
r10h = read(L10h)
check("10h. a gap that LOST records and closes as the session closes writes no plan after the session's end - the "
      "streams start whole again for a recording that goes on, and this one is over: the plan is not even read",
      lambda: [r["kind"] for r in r10h] == ["one", "session_end", "log_gap"] and r10h[-1]["lost"] == 3
      and len(_missions10h) == 0
      and A._prev_tail(os.path.dirname(L10h.path), os.path.basename(L10h.path)).get("ended_clean") is True,
      lambda: "%s; plan read %d time(s)" % ([(r["kind"], r.get("lost")) for r in r10h], len(_missions10h)))
L10c = new_log()
L10c.GAP_HOLD_B = 0
L10c.event("one")
gate10c = Gate(L10c)
kill(L10c)
L10c._write("telemetry", {"n": 1})           # lost (no room for a sample here)
L10c.event("two")                            # held
L10c.event("three")                          # held
until(lambda: gate10c.tries >= 1)
_err10c = io.StringIO()
t10c = time.time()
with contextlib.redirect_stderr(_err10c):
    L10c.close()                             # the file still cannot be opened
dt10c = time.time() - t10c
said10c = [ln for ln in _err10c.getvalue().splitlines() if "never written" in ln]
check("10d. closing while the file still cannot be opened ends at once and raises nothing: the file stops where it "
      "stopped, and the console's window is told how many records were never written - the held and the lost",
      lambda: dt10c < 2.0 and kinds(L10c) == ["one"] and len(said10c) == 1 and "ended NOT RECORDING" in said10c[0]
      and "3 record(s)" in said10c[0],
      lambda: "%.2f s; %s; said %s" % (dt10c, kinds(L10c), said10c))
L10e = new_log()
L10e.CLOSE_WAIT_S = 0.3
L10e.event("one")
gate10e = Gate(L10e, delay=1.5)              # an open the drive hangs on
kill(L10e)
L10e.event("two")
in10e = gate10e.entered.wait(3.0)            # the recorder's thread is inside it
gate10e.open()                               # ... and it WILL open, once the drive answers - after the close
t10e = time.time()
with contextlib.redirect_stderr(io.StringIO()):
    L10e.close()
dt10e = time.time() - t10e
gone10e = until(lambda: L10e._reopener is None or not L10e._reopener.is_alive(), 5.0)
check("10e. closing does not wait on a dead drive: a try already inside the open is given a moment and no more - and "
      "when that open does answer, after the close, nothing is written",
      lambda: in10e and dt10e < 1.2 and gone10e and kinds(L10e) == ["one"] and st(L10e)["on"] is False,
      lambda: "inside %s; close took %.2f s; thread gone %s; %s" % (in10e, dt10e, gone10e, kinds(L10e)))
check("10e2. ... the moment the console gives it is seconds, not the half minute a retry may wait",
      lambda: 0.5 <= A.SessionLogger.CLOSE_WAIT_S <= 10, lambda: getattr(A.SessionLogger, "CLOSE_WAIT_S", None))
L10h = new_log(waits=(0.0, 30.0))            # one try at once, the next half a minute off: no try is in flight below
L10h.CLOSE_WAIT_S = 0.3
L10h.event("one")
gate10h = Gate(L10h)
kill(L10h)
L10h.event("two")
until(lambda: gate10h.tries >= 1 and fault(L10h).get("tries", 0) >= 1)
gate10h.delay = 1.5                          # from here the drive hangs on an open - and then opens
gate10h.open()
_err10h = io.StringIO()
t10h = time.time()
with contextlib.redirect_stderr(_err10h):
    L10h.close()                             # the last try is close()'s own, and its open is the one that hangs
dt10h = time.time() - t10h
tries10h = gate10h.tries
time.sleep(1.8)                              # ... the hung open has answered by now
check("10e3. ... nor on its OWN last try: with no try in flight, an open that hangs costs the close one moment - it is "
      "said that the session ended NOT RECORDING, and when the open answers nothing is written",
      lambda: tries10h == 2 and dt10h < 1.2 and "ended NOT RECORDING" in _err10h.getvalue()
      and "1 record(s)" in _err10h.getvalue() and kinds(L10h) == ["one"] and st(L10h)["on"] is False,
      lambda: "tries %d; close took %.2f s; said %r; %s" % (tries10h, dt10h, _err10h.getvalue()[:120], kinds(L10h)))
L10f = new_log()
L10f.CLOSE_WAIT_S = 1.0
L10f.event("one")
gate10f = Gate(L10f, delay=0.2, wrap=lambda f: Slow(f, 0.05))    # an open that takes its time, then a slow file
gate10f.open()
kill(L10f)
for _k in range(30):
    L10f.event("ev", k=_k)
in10f = gate10f.entered.wait(3.0)            # the recorder's thread is inside the open
_err10f = io.StringIO()
t10f = time.time()
with contextlib.redirect_stderr(_err10f):
    L10f.close()                             # the closing thread tries the file too - while the other is at it
dt10f = time.time() - t10f
r10f = read(L10f)
check("10f. one try at a time: the recorder's thread and the closing thread never both write the hold - every record "
      "is in the file once, in order, with one record for the gap",
      lambda: in10f and [(r["kind"], r.get("k")) for r in r10f] == [("one", None)] + [("ev", k) for k in range(30)] + [("log_gap", None)]
      and r10f[-1]["held"] == 30,
      lambda: "%d records: %s" % (len(r10f), [(r.get("kind"), r.get("k")) for r in r10f][:8]))
check("10g. ... and a file that is TAKING the held is waited for, however long it takes: thirty lines onto a slow card "
      "take longer than the moment a dead drive is given, and every one is written before the close returns",
      lambda: dt10f > L10f.CLOSE_WAIT_S and len(r10f) == 32 and "never written" not in _err10f.getvalue(),
      lambda: "close took %.2f s against a moment of %.1f s; %d records; said %r"
      % (dt10f, L10f.CLOSE_WAIT_S, len(r10f), _err10f.getvalue()[:100]))

L10i = new_log()
L10i.event("one")
L10i.event("session_end")
L10i.event("late")                           # a thread still writing as the console shuts down ...
L10i.command("/api/cmd/stop", {}, 200)       # ... a command in flight ...
L10i._write("telemetry", {"n": 1})           # ... a frame from a loop that outlived its join
k10i = kinds(L10i)
L10i.close()
t10i = A._prev_tail(os.path.dirname(L10i.path), os.path.basename(L10i.path))
check("10i. nothing follows a session's end: a record another thread makes after it - a command in flight, a frame, a "
      "watch saying the page has gone - is not taken, and the file ends with the session's end",
      lambda: k10i == ["one", "session_end"] and kinds(L10i) == ["one", "session_end"] and t10i.get("ended_clean") is True,
      lambda: "%s %s" % (k10i, json.dumps(t10i)))
L10j = new_log(waits=(0.0, 30.0))
L10j.event("one")
gate10j = Gate(L10j)
kill(L10j)
L10j.event("two")                            # refused: held
L10j.event("session_end")                    # held
L10j.event("late")                           # made while the close's last try is still to come
L10j.command("/api/cmd/stop", {}, 200)
held10j = fault(L10j).get("held")
until(lambda: gate10j.tries >= 1)
gate10j.open()
with contextlib.redirect_stderr(io.StringIO()):
    L10j.close()
t10j = A._prev_tail(os.path.dirname(L10j.path), os.path.basename(L10j.path))
check("10j. ... in a gap too, where the close waits on its last try at the file: what is made after the session's end "
      "is not held behind it, the file ends [session_end, log_gap], and the start after it is told of nothing",
      lambda: held10j == 2 and kinds(L10j) == ["one", "two", "session_end", "log_gap"] and t10j.get("ended_clean") is True
      and A.prev_unclosed_of(t10j) is None,
      lambda: "held %s; %s; %s" % (held10j, kinds(L10j), json.dumps(t10j)))
L10k = new_log()
L10k.CLOSE_WAIT_S = 0.3
L10k.event("one")
caught_up(L10k)                              # "one" is in the file; the write that stalls is the next one
_hold10k = threading.Event()


def _stalled_writer():
    with L10k._lock:                         # a write the drive is not answering holds the recorder's lock
        _hold10k.wait(3.0)


_t10k = threading.Thread(target=_stalled_writer, daemon=True)
_t10k.start()
time.sleep(0.1)
_err10k = io.StringIO()
t10k = time.time()
with contextlib.redirect_stderr(_err10k):
    L10k.close()
dt10k = time.time() - t10k
_hold10k.set()
_t10k.join(5.0)
L10k.event("late")
check("10k. the close does not wait without bound on a write the drive is not answering: it asks for the recorder's "
      "lock for a moment, says the log was not answering, and the session is closed all the same - nothing after it "
      "is written",
      lambda: dt10k < 1.5 and "not answering" in _err10k.getvalue() and st(L10k).get("on") is False
      and kinds(L10k) == ["one"],
      lambda: "close took %.2f s; said %r; %s" % (dt10k, _err10k.getvalue()[:120], kinds(L10k)))


class Stall:
    """A file whose `at`-th write does not answer until it is let go: a card that stalls in the middle of a hold."""

    def __init__(self, f, at):
        self.f = f
        self.at = at
        self.n = 0
        self.stalled = threading.Event()
        self.go = threading.Event()

    def write(self, s):
        self.n += 1
        if self.n == self.at:
            self.stalled.set()
            self.go.wait(10.0)
        return self.f.write(s)

    def close(self):
        return self.f.close()


L10l = new_log(waits=(0.0, 30.0))
L10l.CLOSE_WAIT_S = 0.3
L10l.event("one")
gate10l = Gate(L10l, wrap=lambda f: Stall(f, 3))
kill(L10l)
for _k in range(10):
    L10l.event("ev", k=_k)
until(lambda: gate10l.tries >= 1)
gate10l.open()
_err10l = io.StringIO()
with contextlib.redirect_stderr(_err10l):
    L10l.close()                             # its last try opens the file, writes two lines and stalls on the third
said10l = [ln for ln in _err10l.getvalue().splitlines() if "never written" in ln]
if gate10l.wrapped is not None:
    gate10l.wrapped.go.set()                 # the card answers - after the close
time.sleep(0.5)
r10l = read(L10l)
check("10l. a try that stalls in the middle of a batch is given up by the close, and when the card answers NOT ONE "
      "LINE MORE goes into the file: the line that was stalled, and none of the seven behind it",
      lambda: gate10l.wrapped is not None
      and [(r["kind"], r.get("k")) for r in r10l] == [("one", None), ("ev", 0), ("ev", 1), ("ev", 2)],
      lambda: [(r.get("kind"), r.get("k")) for r in r10l])
check("10m. ... and the count the console's window is given is of what was NOT written: the two lines of that batch "
      "already in the file are not among the never written",
      lambda: len(said10l) == 1 and "8 record(s)" in said10l[0], lambda: said10l)

L10n = new_log(waits=(0.0, 30.0))
L10n.CLOSE_WAIT_S = 0.3
L10n.GAP_BATCH_N = 2
L10n.event("one")
gate10n = Gate(L10n, wrap=lambda f: Stall(f, 3))
kill(L10n)
for _k in range(5):
    L10n.event("ev", k=_k)
until(lambda: gate10n.tries >= 1)
gate10n.open()
_err10n = io.StringIO()
with contextlib.redirect_stderr(_err10n):
    L10n.close()                             # a batch of two goes in whole; the next batch's FIRST line stalls
said10n = [ln for ln in _err10n.getvalue().splitlines() if "never written" in ln]
if gate10n.wrapped is not None:
    gate10n.wrapped.go.set()
time.sleep(0.4)
check("10n. ... counted from the batch IN FLIGHT alone: a batch that went in whole has left the hold, and is not taken "
      "off the count a second time",
      lambda: len(said10n) == 1 and "3 record(s)" in said10n[0]
      and [(r["kind"], r.get("k")) for r in read(L10n)] == [("one", None), ("ev", 0), ("ev", 1), ("ev", 2)],
      lambda: "%s; %s" % (said10n, [(r.get("kind"), r.get("k")) for r in read(L10n)]))

# ══ 11  SAID ONCE EACH WAY ══════════════════════════════════════════════════════════════════════════════════════════
L11 = new_log()
L11.event("one")
gate11 = Gate(L11)
_err = io.StringIO()
with contextlib.redirect_stderr(_err):
    kill(L11)
    for _k in range(6):
        L11._write("telemetry", {"n": _k})
    until(lambda: gate11.tries >= 3)
    gate11.open()
    ok11 = settled(L11)
    time.sleep(0.1)
said11 = [ln for ln in _err.getvalue().splitlines() if ln.startswith("[log]")]
check("11. the console's own window is told once when the recording stops - NOT RECORDING, and that it keeps trying - "
      "and once when it is recording again, with how many were written late and how many lost: not once a record, not "
      "once a try",
      lambda: ok11 and len(said11) == 2 and "NOT RECORDING" in said11[0] and "Invalid argument" in said11[0]
      and "keeps trying" in said11[0] and "recording again" in said11[1] and "6 record(s) written late" in said11[1]
      and ", 0 lost" in said11[1],
      lambda: said11)

# ══ 12  WHAT THE RECORDER SAYS OF ITSELF; A FILE THAT CANNOT BE OPENED AT STARTUP ═══════════════════════════════════
L12 = new_log()
check("12. a recorder that is recording says so, and nothing else",
      lambda: st(L12) == {"on": True, "wanted": True, "fault": None, "gaps": 0, "lost": 0}, lambda: json.dumps(st(L12)))
L12b = A.SessionLogger(enabled=False, log_dir=STATE.path("logs_off"))
check("12b. one that was told not to record (--no-log) is off and not wanted: no fault, no file, no folder",
      lambda: st(L12b) == {"on": False, "wanted": False, "fault": None, "gaps": 0, "lost": 0}
      and L12b.enabled is False and L12b.path is None and not os.path.exists(STATE.path("logs_off")),
      lambda: json.dumps(st(L12b)))
_blocked = STATE.path("not_a_folder")
with open(_blocked, "w") as _f:
    _f.write("a file where the log folder should be")
_err12 = io.StringIO()
with contextlib.redirect_stderr(_err12):
    L12c = new_log(log_dir=_blocked)
    L12c.event("session_start", pid=1)
    L12c.event("manifest", build="x")
    L12c._write("telemetry", {"n": 1})
    until(lambda: fault(L12c).get("tries", 0) >= 2)
    s12c = st(L12c)
    alive12c = getattr(L12c, "_reopener", None) is not None and L12c._reopener.is_alive()
    os.remove(_blocked)                      # the folder can be made now
    ok12c = settled(L12c)
    L12c.event("after")
r12c = read(L12c) if ok12c else []
check("12c. a file that cannot be opened at startup is the same gap: wanted and NOT on, a fault with why, the file "
      "tried again by the recorder's thread, and the session's first records held",
      lambda: s12c["on"] is False and s12c["wanted"] is True and s12c["fault"]["why"] and s12c["fault"]["held"] == 3
      and s12c["fault"]["lost"] == 0 and L12c.enabled is True and alive12c
      and L12c.path and os.path.basename(L12c.path).startswith("asv_"),
      lambda: json.dumps(s12c) + " thread alive %s" % alive12c)
check("12d. ... and when it opens, the session's head is the first thing in the file - session_start, the manifest - "
      "then the gap's record, which has no record before it to name",
      lambda: ok12c and [r["kind"] for r in r12c] == ["session_start", "manifest", "telemetry", "log_gap", "after"]
      and r12c[3]["last_t"] is None and r12c[3]["held"] == 3 and r12c[3]["tries"] >= 3,
      lambda: [r.get("kind") for r in r12c] + [json.dumps(r12c[3]) if len(r12c) > 3 else None])

_blocked2 = STATE.path("not_a_folder_2")
with open(_blocked2, "w") as _f:
    _f.write("a file where the log folder should be")
_err12e = io.StringIO()
with contextlib.redirect_stderr(_err12e):
    L12e = new_log(log_dir=_blocked2)        # cannot be opened: a startup's gap, with nothing made yet
    time.sleep(0.2)
    os.remove(_blocked2)                     # ... and it CAN be, before the session has made its first record
    time.sleep(0.4)                          # several of the recorder's passes
    s12e = st(L12e)
    there12e = os.path.exists(L12e.path)
    L12e.event("session_start", pid=1)
    ok12e = settled(L12e)
    time.sleep(0.1)
said12e = [ln for ln in _err12e.getvalue().splitlines() if "recording again" in ln]
check("12e. a startup's gap does not close before the session has made its first record: opened then, the gap's own "
      "record was the FIRST line of the file, ahead of session_start, and the window said 'recording again' of a "
      "recording it had never said was stopped. The file is not even made until there is a head to write",
      lambda: s12e.get("on") is False and isinstance(s12e.get("fault"), dict) and s12e["fault"]["tries"] == 0
      and not there12e and ok12e and kinds(L12e) == ["session_start", "log_gap"] and len(said12e) == 1,
      lambda: "%s; file there %s; %s; said %s" % (json.dumps(s12e), there12e, kinds(L12e) if ok12e else "-", said12e))
L12f = new_log()
L12f.event("one")
gate12f = Gate(L12f)
gate12f.open()
_real_start = threading.Thread.start
_refused12f = []


def _no_thread(self, *a, **k):
    if self.name == "log-reopen" and not _refused12f:
        _refused12f.append(1)
        raise RuntimeError("can't start new thread")
    return _real_start(self, *a, **k)


threading.Thread.start = _no_thread
err12f = ""
mid12f = None
try:
    kill(L12f)
    try:
        L12f.event("two")                    # the gap opens, and the system refuses the recorder its thread
        caught_up(L12f)                      # (the writer thread has met the refusal while it is still in force)
    except Exception as _e:                  # noqa: BLE001 - raised into the writer: the check says so
        err12f = "%s: %s" % (type(_e).__name__, _e)
    mid12f = (getattr(L12f, "_reopener", "missing"), fault(L12f).get("held"))
    L12f.event("three")                      # the next record asks for the thread again
    caught_up(L12f)
finally:
    threading.Thread.start = _real_start
ok12f = settled(L12f)
check("12f. a recorder the system refuses a thread is not left without one: the refusal does not reach the writer, "
      "the record is held, and the next record asks for the thread again - the file is tried and the gap closes",
      lambda: not err12f and len(_refused12f) == 1 and mid12f == (None, 1) and ok12f
      and kinds(L12f) == ["one", "two", "three", "log_gap"],
      lambda: "raised %r; refused %d; thread/held %s; %s" % (err12f, len(_refused12f), mid12f, kinds(L12f)))

# ══ 13  THE WHY NAMES NO PATH ═══════════════════════════════════════════════════════════════════════════════════════
_P = "C:\\Users\\somebody\\state\\logs\\asv_x.jsonl"
L13 = new_log()
L13.event("one")
gate13 = Gate(L13, err=(2, "No such file or directory", _P))
kill(L13, err=(13, "Permission denied", _P))
L13.event("two")
until(lambda: gate13.tries >= 2)
mid13 = st(L13)
gate13.open()
ok13 = settled(L13)
g13 = (gaps_in(L13) or [{}])[0]
check("13. the why is the system's words and its number, never the path - a state folder under a user's profile names "
      "the account, and the why goes to every tab, the read-only port's too, and into the record",
      lambda: ok13 and "Permission denied" in mid13["fault"]["why"] and "13" in mid13["fault"]["why"]
      and "somebody" not in json.dumps(mid13) and "somebody" not in json.dumps(g13)
      and "Permission denied" in g13["why"]
      and os.path.basename(L13.path) not in json.dumps(mid13) and not path_in(STATE.dir, mid13),
      lambda: json.dumps([mid13.get("fault"), g13.get("why")]))

# ══ 14  THE FRAME ═══════════════════════════════════════════════════════════════════════════════════════════════════
_real_LOG = A.LOG
try:
    A.LOG = L3
    f14 = A.ENGINE.state()
    L14 = new_log()
    L14.event("one")
    gate14 = Gate(L14)
    kill(L14)
    L14._write("telemetry", {"n": 1})
    caught_up(L14)
    A.LOG = L14
    f14b = A.ENGINE.state()
    gate14.open()
    settled(L14)
    A.LOG = None
    f14c = A.ENGINE.state()

    class _Stub:                             # the no-op recorder a dozen suites put in LOG's place
        quiet = False
        quiet_after_s = float("inf")

        def __getattr__(self, name):
            return lambda *a, **k: None

    A.LOG = _Stub()
    f14d = A.ENGINE.state()

    class _Broken(_Stub):                    # ... and one whose account RAISES
        def status(self):
            raise RuntimeError("no account to give")

    A.LOG = _Broken()
    try:
        f14e = A.ENGINE.state()
    except Exception as _e14:                # noqa: BLE001 - the check below says so
        f14e = {"raised": "%s: %s" % (type(_e14).__name__, _e14)}
finally:
    A.LOG = _real_LOG
check("14. the 4 Hz frame carries the recorder's own account, log_state, beside log_quiet",
      lambda: f14["log_state"] == L3.status() and f14["log_state"]["gaps"] == 1 and "log_quiet" in f14,
      lambda: json.dumps(f14.get("log_state")))
check("14b. ... the fault while it stands",
      lambda: f14b["log_state"]["on"] is False and f14b["log_state"]["fault"]["held"] == 1
      and f14b["log_state"]["fault"]["lost"] == 0, lambda: json.dumps(f14b.get("log_state")))
check("14c. with no recorder at all the frame says off and not wanted; with a recorder that gives no account it says "
      "nothing (null) rather than raising - the frame is every tab's",
      lambda: f14c["log_state"] == {"on": False, "wanted": False, "fault": None, "gaps": 0, "lost": 0}
      and "log_state" in f14d and f14d["log_state"] is None,
      lambda: json.dumps([f14c.get("log_state"), f14d.get("log_state", "absent")]))
check("14c2. ... and a recorder whose account RAISES costs the frame nothing either: it is built, with null there",
      lambda: "raised" not in f14e and "log_state" in f14e and f14e["log_state"] is None and "run" in f14e,
      lambda: json.dumps(f14e.get("raised") or f14e.get("log_state", "absent")))
check("14d. the frame with it in is still plain JSON", lambda: json.loads(json.dumps(A.finite_only(f14b)))["log_state"]["on"] is False)



class _Ordered(A.SessionLogger):
    """Notes what a frame read at the instant the count of gaps rises would pair that count with."""
    seen = []

    @property
    def gaps(self):
        return self.__dict__.get("_gaps_n", 0)

    @gaps.setter
    def gaps(self, v):
        if v:
            _Ordered.seen.append((v, dict(self.last_gap) if self.last_gap else None))
        self.__dict__["_gaps_n"] = v


L14e = _Ordered(enabled=True, log_dir=STATE.path("logs_ordered"), quiet_after_s=600)
L14e.REOPEN_WAITS = FAST
_LOGS.append(L14e)
L14e.event("one")
kill(L14e)
L14e.event("two")
settled(L14e)
time.sleep(0.05)
kill(L14e)
L14e.event("three")
settled(L14e)
g14e = gaps_in(L14e)
check("14e. the gap's own numbers are in place BEFORE the count that announces them: the frame reads both without the "
      "lock, and the page says 'recording again' when the count rises - of the gap just closed, never the one before",
      lambda: len(g14e) == 2 and [n for n, _ in _Ordered.seen] == [1, 2]
      and (_Ordered.seen[0][1] or {}).get("from") == g14e[0]["from"]
      and (_Ordered.seen[1][1] or {}).get("from") == g14e[1]["from"] and g14e[0]["from"] != g14e[1]["from"],
      lambda: json.dumps([_Ordered.seen, [g.get("from") for g in g14e]]))

# ══ 15-16  THE RECORDING BEFORE THIS ONE ════════════════════════════════════════════════════════════════════════════
PD = STATE.path("prev")
os.makedirs(PD)


def put(name, recs):
    with open(os.path.join(PD, name), "w", encoding="utf-8") as f:
        for r in recs:
            f.write(json.dumps(r) + "\n")


def unclosed(port):
    """What the console would say of the recording before OWN, for a console on `port` ('?' from a console without it)."""
    of = getattr(A, "prev_unclosed_of", None)
    return of(A._prev_session(PD, OWN, port=port)) if of else "?"


OWN = os.path.join(PD, "asv_20260102-210000.jsonl")
put("asv_20260102-210000.jsonl", [{"t": 1767387600.0, "kind": "session_start", "port": 8791}])
check("15. no recording before this one: nothing to say", lambda: unclosed(8791) is None, lambda: json.dumps(unclosed(8791)))
T_LAST = 1767335400.25
put("asv_20260102-063000.jsonl", [
    {"t": 1767310315.0, "kind": "session_start", "port": 8791},
    {"t": T_LAST - 1.0, "kind": "state", "state": {"run": "running", "armed": True, "behavior": "rth", "wp_index": 11,
                                                  "wp_total": 40}},
    {"t": T_LAST, "kind": "telemetry", "run": "running", "wp_index": 12}])
p15 = unclosed(8791)
check("15b. the recording before this one ended without a close: named, with its last record's time and the run it "
      "was on",
      lambda: p15 == {"name": "asv_20260102-063000.jsonl", "last_t": T_LAST, "last_kind": "telemetry", "run": "running",
                      "behavior": "rth", "armed": True, "wp_index": 12, "wp_total": 40},
      lambda: json.dumps(p15))
check("15c. ... this console's own, by its port: another console's cut-short recording is not this one's to report",
      lambda: unclosed(8899) is None, lambda: json.dumps(unclosed(8899)))
put("asv_20260102-200000.jsonl", [{"t": 1767384000.0, "kind": "session_start", "port": 8791},
                                  {"t": 1767384100.0, "kind": "session_end"}])
check("15d. once a session after it has ended with a close there is nothing to say: it is said at the start after, "
      "not for ever",
      lambda: unclosed(8791) is None, lambda: json.dumps(unclosed(8791)))
os.remove(os.path.join(PD, "asv_20260102-200000.jsonl"))
# a session that ended IN A GAP which its close could still write: the gap's record FOLLOWS the late ones
put("asv_20260102-200000.jsonl", [{"t": 1767384000.0, "kind": "session_start", "port": 8791},
                                  {"t": 1767384090.0, "kind": "telemetry", "run": "running", "wp_index": 3},
                                  {"t": 1767384100.0, "kind": "session_end"},
                                  {"t": 1767384100.4, "kind": "log_gap", "from": 1767384095.0, "to": 1767384100.4,
                                   "held": 2, "lost": 0}])
tail15f = A._prev_tail(PD, "asv_20260102-200000.jsonl")
check("15f. a session that ended in a gap its close could still write ends [.., session_end, log_gap]: it ENDED WITH A "
      "CLOSE, and the start after it does not call it cut short",
      lambda: unclosed(8791) is None and tail15f.get("ended_clean") is True and tail15f.get("last_kind") == "log_gap",
      lambda: json.dumps([unclosed(8791), tail15f]))
put("asv_20260102-200000.jsonl", [{"t": 1767384000.0, "kind": "session_start", "port": 8791},
                                  {"t": 1767384090.0, "kind": "telemetry", "run": "running", "wp_index": 3},
                                  {"t": 1767384100.4, "kind": "log_gap", "from": 1767384095.0, "to": 1767384100.4,
                                   "held": 1, "lost": 0}])
p15g = unclosed(8791)
check("15g. ... while one whose last record is a gap's with NO session end before it was cut short all the same",
      lambda: isinstance(p15g, dict) and p15g.get("name") == "asv_20260102-200000.jsonl"
      and p15g.get("last_kind") == "log_gap" and p15g.get("last_t") == 1767384100.4,
      lambda: json.dumps(p15g))
put("asv_20260102-200000.jsonl", [{"t": 1767384000.0, "kind": "session_start", "port": 8791},
                                  {"t": 1767384001.0, "kind": "session_end", "reason": "port in use"},
                                  {"t": 1767384001.2, "kind": "log_gap", "from": 1767384000.0, "to": 1767384001.2,
                                   "held": 2, "lost": 0}])
p15h = unclosed(8791)
check("15h. ... and a console that never served - it was refused its port - is still passed over when its file ends "
      "with a gap's record: the recording before it is the one spoken of",
      lambda: isinstance(p15h, dict) and p15h.get("name") == "asv_20260102-063000.jsonl", lambda: json.dumps(p15h))
os.remove(os.path.join(PD, "asv_20260102-200000.jsonl"))
check("15e. a recording that could not be read, or holds no record with a time, is not spoken of",
      lambda: A.prev_unclosed_of({"name": "x.jsonl", "error": "OSError: gone"}) is None
      and A.prev_unclosed_of({"name": "x.jsonl", "ended_clean": False, "last_t": None}) is None
      and A.prev_unclosed_of(None) is None and A.prev_unclosed_of("x") is None)
nv15 = {}
_NEVER = ("port in use", "host cannot be used", "cannot listen", "no password")
for _why in _NEVER:
    put("asv_20260102-200000.jsonl", [{"t": 1767384000.0, "kind": "session_start", "port": 8791},
                                      {"t": 1767384001.0, "kind": "session_end", "reason": _why}])
    nv15[_why] = (unclosed(8791) or {}).get("name")
put("asv_20260102-200000.jsonl", [{"t": 1767384000.0, "kind": "session_start", "port": 8791},
                                  {"t": 1767384001.0, "kind": "session_end", "reason": "window closed"}])
nv15["window closed"] = unclosed(8791)
os.remove(os.path.join(PD, "asv_20260102-200000.jsonl"))
check("15i. a start that never served - refused its port, its address, its read-only port or its password - is not "
      "'the recording before this one', whichever it was: the recording cut short before it is still spoken of. A "
      "session ended by its window being closed DID serve, and after it there is nothing to say",
      lambda: all(nv15[w] == "asv_20260102-063000.jsonl" for w in _NEVER) and nv15["window closed"] is None,
      lambda: json.dumps(nv15))
with io.open(os.path.join(APP, "asv_console.py"), encoding="utf-8") as _f:
    _SRC = _f.read()
_i15, _j15 = _SRC.find("srv = Server((args.host, args.port), Handler)"), _SRC.find("srv_view.serve_forever")
_blk15 = _SRC[_i15:_j15] if 0 < _i15 < _j15 else ""
_said15 = set(re.findall(r'why = "([^"]+)"', _blk15)) | set(re.findall(r'reason="([^"]+)"', _blk15))
check("15i2. ... and those are every reason the console itself gives for ending before it serves: an exit added "
      "there without its reason listed would leave a stub taken for a clean predecessor",
      lambda: _said15 == set(_NEVER) == set(A.NEVER_SERVED_REASONS), lambda: sorted(_said15))
tail15j = A._prev_tail(PD, "asv_not_there.jsonl")
check("15j. a recording that cannot be read is named by the system's words for it, WITHOUT its path: that goes into "
      "the next recording's manifest, which the read-only port's viewers are served",
      lambda: "FileNotFoundError" in tail15j.get("error", "") and STATE.dir not in tail15j["error"]
      and "asv_not_there" not in tail15j["error"] and os.sep not in tail15j["error"],
      lambda: json.dumps(tail15j))
_PD_E = STATE.path("prev_empty")
os.makedirs(_PD_E)
sc15 = [A._prev_scan(os.path.join(PD, "no_such_folder"), OWN, port=8791),
        A._prev_scan(_PD_E, os.path.join(_PD_E, "asv_20260102-210000.jsonl"), port=8791),
        A._prev_scan(PD, OWN, port=8791)]
check("15k. reading the recording before this one says whether the logs folder could be LOOKED IN at all: a folder "
      "that cannot be listed is not a folder with no recording in it",
      lambda: sc15[0] == (None, False) and sc15[1] == (None, True) and sc15[2][1] is True
      and sc15[2][0]["name"] == "asv_20260102-063000.jsonl" and A._prev_session(PD, OWN, port=8791) == sc15[2][0],
      lambda: str(sc15)[:300])
said15l = []
pv15l = A.prev_late(PD, OWN, 8791, said15l.append)()
none15l = A.prev_late(PD, OWN, 8899, said15l.append)()
check("15l. asked late - the folder could not be looked in when the console started - the recording cut short is said "
      "on the console's window then, once, and handed back for the frame; another port's is not",
      lambda: isinstance(pv15l, dict) and pv15l.get("name") == "asv_20260102-063000.jsonl" and len(said15l) == 1
      and said15l[0].startswith("[log] ") and "asv_20260102-063000.jsonl" in said15l[0]
      and "ended without a close" in said15l[0] and none15l is None,
      lambda: "%s; said %s; other port %s" % (json.dumps(pv15l), said15l, none15l))
_LATE = {"name": "asv_late.jsonl", "last_t": 5.0}
L15m = new_log()
_asked15m = []
L15m.prev_source = lambda: (_asked15m.append(1), dict(_LATE))[1]
L15m.event("one")
before15m = st(L15m).get("prev", "absent")
kill(L15m)
L15m.event("two")
settled(L15m)
until(lambda: st(L15m).get("prev"), 3.0)
mid15m = (len(_asked15m), st(L15m).get("prev"))
kill(L15m)
L15m.event("three")
settled(L15m)
time.sleep(0.2)
check("15m. the recorder asks for it ONCE, when its file first opens after such a start - from then the frame carries "
      "it (log_state.prev) - and not again at the next gap",
      lambda: before15m == "absent" and mid15m == (1, _LATE) and len(_asked15m) == 1 and st(L15m).get("prev") == _LATE,
      lambda: "%s -> %s; asked %d time(s)" % (before15m, mid15m, len(_asked15m)))
L15n = new_log(waits=(0.0, 30.0))
_asked15n = []
L15n.prev_source = lambda: (_asked15n.append(1), dict(_LATE))[1]
L15n.event("one")
gate15n = Gate(L15n)
kill(L15n)
L15n.event("session_end")
until(lambda: gate15n.tries >= 1)
gate15n.open()
with contextlib.redirect_stderr(io.StringIO()):
    L15n.close()
L15o = new_log()


def _boom15o():
    raise RuntimeError("the folder went again")


_missions15o = []
L15o.mission_source = lambda: (_missions15o.append(1), {"rev": 3, "waypoints": []})[1]
L15o.GAP_HOLD_B = 0                          # no room for a sample: the gap below LOSES one
L15o.prev_source = _boom15o
L15o.event("one")
gate15o = Gate(L15o)                         # held shut until both are made (as 7b's second gap is)
kill(L15o)
L15o._write("telemetry", {"n": 1})           # refused, and lost
L15o.event("two")                            # an event: held
until(lambda: gate15o.tries >= 1)
gate15o.open()
ok15o = settled(L15o)
got15o = until(lambda: "mission" in kinds(L15o), 3.0)
L15o.event("three")
check("15n. ... nor as the session closes - a gap closed by the close's own last try says nothing new on a window "
      "that is going - and a reading that RAISES costs the recording nothing: the gap is closed, and what follows a "
      "gap that lost records (the plan, written again) still follows",
      lambda: kinds(L15n) == ["one", "session_end", "log_gap"] and not _asked15n and ok15o and got15o
      and kinds(L15o)[:3] == ["one", "two", "log_gap"] and "three" in kinds(L15o)
      and st(L15o).get("prev", "absent") == "absent",
      lambda: "asked at the close %d time(s); %s; %s" % (len(_asked15n), kinds(L15n), kinds(L15o)))
pv15p = unclosed(8791)
still15p = A.prev_unclosed_still(pv15p, PD)
with open(os.path.join(PD, "asv_20260102-063000.jsonl"), "a", encoding="utf-8") as _f:
    _f.write(json.dumps({"t": T_LAST + 2.0, "kind": "session_end"}) + "\n")     # it was still closing: it has closed
gone15p = A.prev_unclosed_still(pv15p, PD)
check("15p. the line is said after the port is held, of a recording read before it: asked again of the file itself "
      "then, a console that was still closing as this one started - its session's end written since - is not called "
      "cut short; one still without an end, or that cannot be read now, is",
      lambda: isinstance(pv15p, dict) and still15p == pv15p and gone15p is None
      and A.prev_unclosed_still(None, PD) is None
      and A.prev_unclosed_still(pv15p, os.path.join(PD, "no_such_folder")) == pv15p,
      lambda: json.dumps([still15p, gone15p]))
_msrc15 = inspect.getsource(A.main)
_i_bind15, _i_still15 = _msrc15.find("srv = Server((args.host, args.port), Handler)"), _msrc15.find(
    "LOG.prev_unclosed = prev_unclosed_still(prev_unclosed_of(prev_rec), LOG_DIR, host=args.host)")
check("15p2. ... and that is how the console says it: read before the bind (for the manifest), asked again of the "
      "file AFTER the port is held, and only then said",
      lambda: 0 < _msrc15.find("_prev_scan(LOG_DIR, LOG.path, port=args.port)") < _i_bind15 < _i_still15
      < _msrc15.find('print("[log] " + prev_unclosed_words(LOG.prev_unclosed)'),
      lambda: "bind at %d, asked again at %d" % (_i_bind15, _i_still15))
# 15q-15s. A CONSOLE THAT IS STILL RUNNING IS NOT CUT SHORT. A recording is this console's by its port NUMBER, and two
# consoles can hold one number at two addresses of the PC: the second said of the first's recording - live, and so
# with no end - that its console "was stopped hard or lost its drive".
PD_L = STATE.path("prev_live")
os.makedirs(PD_L)


def put_at(folder, name, host, port=8791, with_host=True):
    head = {"t": 1767400000.0, "kind": "session_start", "pid": 1, "port": port}
    if with_host:
        head["host"] = host
    with open(os.path.join(folder, name), "w", encoding="utf-8") as f:
        for r in (head, {"t": 1767400005.0, "kind": "telemetry", "run": "idle"}):
            f.write(json.dumps(r) + "\n")
    return {"name": name, "last_t": 1767400005.0, "last_kind": "telemetry"}


asked15q = []


def _answers15q(h, p):
    asked15q.append((h, p))
    return True


def _boom15q(h, p):
    raise RuntimeError("no network")


_still = getattr(A, "prev_unclosed_still", None)


def still15(pv, folder, **kw):
    try:
        return _still(pv, folder, **kw)
    except TypeError as e:                  # a console before this: it takes no address
        return "TypeError: %s" % e


pvA = put_at(PD_L, "asv_20260103-060000.jsonl", "192.0.2.7")
live15q = still15(pvA, PD_L, host="127.0.0.1", answers=_answers15q)
asked_live15q = list(asked15q)
dead15q = still15(pvA, PD_L, host="127.0.0.1", answers=lambda h, p: False)
boom15q = still15(pvA, PD_L, host="127.0.0.1", answers=_boom15q)
del asked15q[:]
pvSame, pvName, pvWild, pvBare = (put_at(PD_L, "asv_20260103-061000.jsonl", "127.0.0.1"),
                                  put_at(PD_L, "asv_20260103-062000.jsonl", "localhost"),
                                  put_at(PD_L, "asv_20260103-063000.jsonl", "0.0.0.0"),
                                  put_at(PD_L, "asv_20260103-064000.jsonl", None, with_host=False))
kept15q = [still15(pvSame, PD_L, host="127.0.0.1", answers=_answers15q) == pvSame,
           still15(pvName, PD_L, host="127.0.0.1", answers=_answers15q) == pvName,
           still15(pvWild, PD_L, host="127.0.0.1", answers=_answers15q) == pvWild,
           still15(pvA, PD_L, host="0.0.0.0", answers=_answers15q) == pvA,
           still15(pvA, PD_L, host="localhost", answers=_answers15q) == pvA,
           still15(pvBare, PD_L, host="127.0.0.1", answers=_answers15q) == pvBare,
           still15(pvA, PD_L, answers=_answers15q) == pvA,
           still15({"name": "asv_not_there.jsonl"}, PD_L, host="127.0.0.1", answers=_answers15q) == {"name": "asv_not_there.jsonl"}]
check("15q. A CONSOLE THAT IS STILL RUNNING IS NOT CUT SHORT: a recording whose head names ANOTHER address of the "
      "PC, where something still answers, is left alone - two consoles can hold one port number at two addresses, "
      "and the second said of the first's live recording that its console was stopped hard; one that no longer "
      "answers there, or cannot be asked, is spoken of",
      lambda: live15q is None and asked_live15q == [("192.0.2.7", 8791)] and dead15q == pvA and boom15q == pvA,
      lambda: "answering -> %s (asked %s); not answering -> %s; cannot be asked -> %s"
      % (live15q, asked_live15q, json.dumps(dead15q)[:60], json.dumps(boom15q)[:60]))
check("15q2. ... and this console's OWN address is never asked - it holds that port itself, and would be answering "
      "its own question, so a recording that WAS cut short would go unsaid: the same address, a name for it "
      "(localhost), the wildcard on either side, a head that names no address, a console that gives none, and a "
      "file that is gone are each spoken of, with nobody asked",
      lambda: all(kept15q) and asked15q == [],
      lambda: "%s; asked %s" % (kept15q, asked15q))
PD_R = STATE.path("prev_served")
os.makedirs(PD_R)
OWN_R = os.path.join(PD_R, "asv_20260103-210000.jsonl")
try:
    _lsn15r = socket.socket()
    _lsn15r.bind(("127.0.0.2", 0))
    _lsn15r.listen(2)
except OSError as _e15r:
    _lsn15r = None
    check("15r. (a second loopback address cannot be bound here: %s)" % _e15r, lambda: True)
if _lsn15r is not None:
    _port15r = _lsn15r.getsockname()[1]
    pvR = put_at(PD_R, "asv_20260103-065000.jsonl", "127.0.0.2", port=_port15r)
    said15r = []
    _late15r = getattr(A, "prev_late", None)

    def late15r():
        try:
            return _late15r(PD_R, OWN_R, _port15r, said15r.append, host="127.0.0.1")()
        except TypeError as e:
            return "TypeError: %s" % e

    up15r = still15(pvR, PD_R, host="127.0.0.1")
    late_up15r, said_up15r = late15r(), list(said15r)
    _lsn15r.close()
    down15r = still15(pvR, PD_R, host="127.0.0.1")
    late_down15r = late15r()
    check("15r. ... asked for real: with a listener at the other address the recording is left alone - by the line "
          "said at startup and by the one said late, when the logs folder comes back - and once nothing answers "
          "there it is spoken of, once",
          lambda: up15r is None and late_up15r is None and said_up15r == [] and down15r == pvR
          and isinstance(late_down15r, dict) and late_down15r.get("name") == "asv_20260103-065000.jsonl"
          and len(said15r) == 1 and "asv_20260103-065000.jsonl" in said15r[0],
          lambda: "listening: %s / %s (said %s); gone: %s / %s (said %d)"
          % (up15r, late_up15r, said_up15r, json.dumps(down15r)[:50], json.dumps(late_down15r)[:50], len(said15r)))
_i_late15 = _msrc15.find("LOG.prev_source = prev_late(LOG_DIR, LOG.path, args.port,")
check("15r2. ... and main() hands both its own address: the line at startup and the late one",
      lambda: _i_still15 > 0 and 0 < _i_late15 < _msrc15.find("flush=True), host=args.host)", _i_late15) < _i_late15 + 200,
      lambda: "at startup %d, late %d" % (_i_still15, _i_late15))
# 15s. the file that opened in the moment between main()'s look at the folder and its handing the source over
L15s = new_log()
L15s.event("one")
kill(L15s)
L15s.event("two")
settled(L15s)                                # the gap has closed, and there was no source to ask yet
_asked15s = []
L15s.prev_source = lambda: (_asked15s.append(1), dict(_LATE))[1]
_ask15s = getattr(L15s, "prev_ask", None)
if st(L15s).get("on") and callable(_ask15s):     # main()'s own two lines
    _ask15s()
first15s = (len(_asked15s), st(L15s).get("prev"))
if callable(_ask15s):
    _ask15s()
_i_ask15 = _msrc15.find("LOG.prev_ask()", _i_late15)
check("15s. a file that opened in the moment between main()'s look at the logs folder and its handing the source "
      "over had been asked too early - the recorder's ask found no source, and the recording cut short went "
      "unsaid for good: main() asks at once when the file is already open, the recorder's own method, and it is "
      "still asked once",
      lambda: first15s == (1, _LATE) and len(_asked15s) == 1 and st(L15s).get("prev") == _LATE
      and 0 < _i_late15 < _msrc15.find("if LOG.status().get(\"on\"):", _i_late15) < _i_ask15 < _i_late15 + 500,
      lambda: "%s; asked %d time(s); in main at %d" % (first15s, len(_asked15s), _i_ask15))
w16 = A.prev_unclosed_words(p15) if isinstance(p15, dict) else ""
_when = time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(T_LAST))
check("16. the words for it: the file, when its last record was (this PC's time), the run under way - its waypoint "
      "numbered from 1, as the page's readout numbers it, where the record's index counts from 0 - and that what "
      "came after is not recorded",
      lambda: "asv_20260102-063000.jsonl" in w16 and _when in w16 and "ended without a close" in w16
      and "run under way" in w16 and "rth" in w16 and "waypoint 13 of 40" in w16 and "not recorded" in w16,
      lambda: w16)
w16b = A.prev_unclosed_words(dict(p15, run="idle", armed=False)) if isinstance(p15, dict) else ""
check("16b. ... and with no run under way it does not speak of one",
      lambda: "ended without a close" in w16b and "run under way" not in w16b and "waypoint" not in w16b, lambda: w16b)
w16c = [A.prev_unclosed_words(dict(p15, wp_index=i, wp_total=n)) if isinstance(p15, dict) else ""
        for i, n in ((0, 40), (39, 40), (40, 40), (0, 0), (True, 40))]
check("16c. ... the first waypoint is 1, the number never passes the plan's own count, and a plan of none - or an "
      "index that is no number - names no waypoint",
      lambda: "waypoint 1 of 40" in w16c[0] and "waypoint 40 of 40" in w16c[1] and "waypoint 40 of 40" in w16c[2]
      and "waypoint" not in w16c[3] and "run under way (rth)" in w16c[3] and "waypoint" not in w16c[4],
      lambda: " | ".join(w[w.find("with a run"):w.find(". That")] for w in w16c))
# the manifest takes the answer main() has read already, and reads the file itself only when handed none
_real_prev, _real_log = A._prev_session, A.LOG
_calls16 = []
man16 = man16b = man16c = {}
n16 = -1
err16 = ""
try:
    A.LOG = new_log()
    A._prev_session = lambda *a, **k: (_calls16.append(1), {"name": "read.jsonl", "ended_clean": True})[1]
    ns16 = argparse.Namespace(sim=True, vcu=None, state_dir=STATE.dir, ais="http://127.0.0.1:8790",
                              no_ais_service=True, no_tide_window=False, no_weather_window=True, port=8795, vessel="x")
    man16 = A._manifest(ns16, {"name": "handed.jsonl", "ended_clean": False})
    n16 = len(_calls16)
    man16b = A._manifest(ns16)
    man16c = A._manifest(ns16, None)
except Exception as _e:                      # noqa: BLE001 - a console whose manifest takes no answer: the check says so
    err16 = "%s: %s" % (type(_e).__name__, _e)
finally:
    A._prev_session, A.LOG = _real_prev, _real_log
check("16c. the recording before this one is read ONCE at a start: the manifest takes the answer it is handed - none "
      "at all among them - and reads the file itself only when handed nothing",
      lambda: man16["prev"] == {"name": "handed.jsonl", "ended_clean": False} and n16 == 0
      and man16b["prev"] == {"name": "read.jsonl", "ended_clean": True} and len(_calls16) == 1 and man16c["prev"] is None,
      lambda: err16 or "%s; read %d then %d time(s); %s; %s" % (man16.get("prev"), n16, len(_calls16), man16b.get("prev"),
                                                                man16c.get("prev")))

# ══ 25  A WRITE THAT RETURNED IS NOT A RECORD IN THE FILE: THE FILE IS READ BACK WHEN IT OPENS AGAIN ════════════════
# In four recordings the 10 to 24 s of records before a refused write were in no file, and each gap's record said
# `lost: 0`. Windows answers a write once the line is in its cache; a drive that drops out loses what the cache had not
# yet put on it, and says so only by refusing the next write (Forgets).
_n25 = len(_LOGS)                            # the recorders made before this section: none of their files lost a line
_said_n25 = len(_HUSH.said)                  # ... and what the console's window had been told by then
_LEN25 = len(json.dumps({"t": 1767335419.123, "iso": "2026-01-02T03:30:19", "kind": "telemetry", "n": 0})) + 1


def of25(recs, kind, key="n"):
    """The `key` of every record of `kind`, in file order."""
    return [r.get(key) for r in recs if r.get("kind") == kind]


L25 = new_log()
L25.event("before")
w25 = L25.wakes
fg25 = forget(L25, keep=3, die=8)            # three lines reach the file, five more are taken and lost, the ninth is refused
_said25 = len(_HUSH.said)
for _k in range(9):
    L25._write("telemetry", {"n": _k})
ok25 = settled(L25)
L25.event("after")
r25 = read(L25)
g25 = (gaps_in(L25) or [{}])[0]
t25 = [r["t"] for r in r25 if r["kind"] == "telemetry"]
check("25. a drive that drops out LOSES LINES IT HAD TAKEN, and says so only by refusing the next write. When the file "
      "opens again it is read back, and the five lines that were written and are not in it are WRITTEN AGAIN - in the "
      "order they were made, before the line that was refused - so every record is in the file once, in order",
      lambda: ok25 and len(fg25.dropped) == 5
      and [r["kind"] for r in r25] == ["before"] + ["telemetry"] * 9 + ["log_gap", "after"]
      and of25(r25, "telemetry") == list(range(9)),
      lambda: "recording again %s; %d lines never reached the file; %s"
      % (ok25, len(fg25.dropped), [(r.get("kind"), r.get("n")) for r in r25]))
check("25b. the gap's record says it: five written again and when the first and the last of them were made, none gone, "
      "none of an unread part, none lost, the one line refused written late, no session's end among them - and "
      "last_t is still the last record the recorder had been told was written",
      lambda: g25["again"] == 5 and g25["again_from"] == t25[3] and g25["again_to"] == t25[7] and g25["gone"] == 0
      and g25["gone_from"] is None and g25["gone_to"] is None and g25["unread"] == 0 and g25["lost"] == 0
      and g25["lost_kinds"] == {} and g25["held"] == 1 and g25["last_t"] == t25[7] and g25["from"] == t25[8]
      and g25["ended"] is False,
      lambda: json.dumps(g25) + " telemetry made at %s" % t25)
s25 = st(L25)
said25 = [ln for ln in _HUSH.said[_said25:] if "recording again" in ln]
check("25c. ... and so do the recorder's own account and the console's window: the last gap wrote five again and lost "
      "none - and since nothing was lost the streams are not started again",
      lambda: s25["on"] is True and s25["gaps"] == 1 and s25["lost"] == 0 and s25["last_gap"]["again"] == 5
      and s25["last_gap"]["gone"] == 0 and s25["last_gap"]["held"] == 1 and L25.wakes == w25 and len(said25) == 1
      and "1 record(s) written late, 5 written again (the file had not kept them), 0 lost" in said25[0],
      lambda: "%s; wakes %s -> %s; said %s" % (json.dumps(s25), w25, L25.wakes, said25))
L25.event("session_end")
L25.close()
t25c = A._prev_tail(os.path.dirname(L25.path), os.path.basename(L25.path))
check("25d. a recording whose gap wrote lines again and then ended with a close ENDED WITH A CLOSE: the start after it "
      "says nothing of a recording cut short",
      lambda: t25c.get("ended_clean") is True and A.prev_unclosed_of(t25c) is None, lambda: json.dumps(t25c))

L25e = new_log()
for _k in range(3000):
    L25e._write("telemetry", {"n": _k, "pad": "x" * 100})     # half a megabyte: several blocks of a read from the end
caught_up(L25e)
_real25e = getattr(L25e, "_lines_back", None)
_seen25e = []


def _spy25e(path):
    for _ln in _real25e(path):
        _seen25e.append(len(_ln))
        yield _ln


if callable(_real25e):
    L25e._lines_back = _spy25e
kill(L25e)
L25e.event("x")
ok25e = settled(L25e)
r25e = read(L25e)
check("25e. the file is read from its END: where it kept every line the recorder looks at ONE line of three thousand, "
      "and nothing is written again",
      lambda: ok25e and callable(_real25e) and len(_seen25e) == 1 and of25(r25e, "telemetry") == list(range(3000))
      and gaps_in(L25e)[0]["again"] == 0 and gaps_in(L25e)[0]["held"] == 1,
      lambda: "read back %s; lines looked at: %d; %d records" % (callable(_real25e), len(_seen25e), len(r25e)))

L25e2 = new_log()
L25e2.READ_BLOCK = 37                        # shorter than any line: every line is read back in pieces
L25e2.event("before", pad="p" * 300)         # ... and this one in nine of them
fg25e2 = forget(L25e2, keep=3, die=8)
for _k in range(9):
    L25e2._write("telemetry", {"n": _k, "pad": "x" * (7 * _k)})     # lines of nine lengths: the pieces fall everywhere
ok25e2 = settled(L25e2)
r25e2 = read(L25e2)
check("25e2. the read from the end goes BLOCK BY BLOCK, and a line is put together from its pieces whatever the block: "
      "with a block shorter than a line the five lines the file lost are found and written again all the same",
      lambda: ok25e2 and len(fg25e2.dropped) == 5 and of25(r25e2, "telemetry") == list(range(9))
      and [r["kind"] for r in r25e2] == ["before"] + ["telemetry"] * 9 + ["log_gap"]
      and r25e2[-1]["again"] == 5 and r25e2[-1]["held"] == 1 and r25e2[-1]["lost"] == 0,
      lambda: [(r.get("kind"), r.get("n"), r.get("again")) for r in r25e2])

L25e3 = new_log()
L25e3.READ_BLOCK = 37                        # every line is read back in pieces
fg25e3 = forget(L25e3, keep=1, die=3)        # ONE line reaches the file, and it is the file's first
L25e3.event("a", k=0, pad="p" * 300)         # ... read in nine pieces
for _k in range(1, 4):
    L25e3.event("a", k=_k)                   # a1 and a2 taken and lost; a3 refused
ok25e3 = settled(L25e3)
r25e3 = read(L25e3)
check("25e3. ... and the file's FIRST line is a line like any other, though no end of line stands before it: where it "
      "is the last line the file kept it is found, and is not written a second time",
      lambda: ok25e3 and len(fg25e3.dropped) == 2
      and [(r["kind"], r.get("k")) for r in r25e3] == [("a", k) for k in range(4)] + [("log_gap", None)]
      and r25e3[-1]["again"] == 2 and r25e3[-1]["held"] == 1 and r25e3[-1]["lost"] == 0 and r25e3[-1]["gone"] == 0,
      lambda: [(r.get("kind"), r.get("k"), r.get("again"), r.get("gone")) for r in r25e3])

L25f = new_log()
L25f.RECENT_B = 2 * _LEN25 + 2               # room for two lines whole
L25f.event("before")
w25f = L25f.wakes
fg25f = forget(L25f, keep=1, die=6)          # one line reaches the file, five more are taken and lost
_said25f = len(_HUSH.said)
_b25f = []
L25f._write("telemetry", {"n": 0})           # in the file
L25f.event("ev", k=0)                        # lost: an EVENT, and by the time the file is back its text has been let go
for _k in range(1, 5):
    L25f._write("telemetry", {"n": _k})      # lost: the last two are still whole
    caught_up(L25f)
    _b25f.append(getattr(L25f, "_led_b", -1))
    time.sleep(0.002)
L25f._write("telemetry", {"n": 5})           # refused
ok25f = settled(L25f)
r25f = read(L25f)
g25f = (gaps_in(L25f) or [{}])[0]
d25f = [json.loads(x) for x in fg25f.dropped]
check("25f. the lines kept to be written again are BOUNDED IN BYTES: with room for two, the newest two of the five the "
      "file lost are written again, and the three before them - an event among them - cannot be",
      lambda: ok25f and len(d25f) == 5 and all(0 <= b <= L25f.RECENT_B for b in _b25f) and max(_b25f) > 0
      and [(r["kind"], r.get("n", r.get("k"))) for r in r25f]
      == [("before", None), ("telemetry", 0), ("telemetry", 3), ("telemetry", 4), ("telemetry", 5), ("log_gap", None)],
      lambda: "bytes kept whole %s of %s; %s" % (_b25f, L25f.RECENT_B, [(r.get("kind"), r.get("n", r.get("k"))) for r in r25f]))
check("25g. ... and those three are COUNTED, never `lost: 0`: gone, and among the lost by their kinds, with when the "
      "first and the last of them were made - before the gap began - and the two written again counted apart",
      lambda: g25f["gone"] == 3 and g25f["lost"] == 3 and g25f["lost_kinds"] == {"ev": 1, "telemetry": 2}
      and g25f["gone_from"] == d25f[0]["t"] and g25f["gone_to"] == d25f[2]["t"] and g25f["lost_from"] == d25f[0]["t"]
      and g25f["lost_to"] == d25f[2]["t"] and g25f["gone_to"] < g25f["from"] and g25f["again"] == 2
      and g25f["again_from"] == d25f[3]["t"] and g25f["again_to"] == d25f[4]["t"] and g25f["held"] == 1,
      lambda: json.dumps(g25f) + " lost lines made at %s" % [d.get("t") for d in d25f])
said25f = [ln for ln in _HUSH.said[_said25f:] if "recording again" in ln]
check("25h. records that are not in the file are a HOLE, so the streams start whole again after it, the session's "
      "count of the lost has them, and the console's window says how many of the lost they were",
      lambda: st(L25f)["lost"] == 3 and st(L25f)["last_gap"]["gone"] == 3 and st(L25f)["last_gap"]["again"] == 2
      and L25f.wakes == w25f + 1 and len(said25f) == 1
      and ("1 record(s) written late, 2 written again (the file had not kept them), 3 lost (3 of them written before "
           "it stopped, and not in the file) - ") in said25f[0],
      lambda: "%s; wakes %s -> %s; said %s" % (json.dumps(st(L25f)), w25f, L25f.wakes, said25f))

L25i = new_log()
L25i.RECENT_B = 0                            # no line is kept whole ...
L25i.RECENT_N = 3                            # ... and three are remembered at all
fg25i = forget(L25i, keep=0, die=6)          # not one line reaches the file
for _k in range(6):
    L25i.event("a", k=_k)
    time.sleep(0.002)
L25i.event("a", k=6)                         # refused
ok25i = settled(L25i)
g25i = (gaps_in(L25i) or [{}])[0]
d25i = [json.loads(x) for x in fg25i.dropped]
check("25i. the lines remembered are BOUNDED IN NUMBER too. When the file holds not one line the recorder remembers, the "
      "lines it has forgotten are not vouched for either: they are counted gone with them, under 'other', from the "
      "first of them to the last - too many may be said of a file that kept some, never too few",
      lambda: ok25i and len(d25i) == 6 and g25i["gone"] == 6 and g25i["lost"] == 6
      and g25i["lost_kinds"] == {"a": 3, "other": 3} and g25i["gone_from"] == d25i[0]["t"]
      and g25i["gone_to"] == d25i[5]["t"] and g25i["again"] == 0 and of25(read(L25i), "a", "k") == [6],
      lambda: json.dumps(g25i) + " %s" % of25(read(L25i), "a", "k"))

L25i2 = new_log()
L25i2.RECENT_N = 3                           # three lines are remembered - and there is room to keep all three whole
fg25i2 = forget(L25i2, keep=0, die=6)        # not one line reaches the file
for _k in range(6):
    L25i2.event("a", k=_k)
    time.sleep(0.002)
L25i2.event("a", k=6)                        # refused
ok25i2 = settled(L25i2)
g25i2 = (gaps_in(L25i2) or [{}])[0]
d25i2 = [json.loads(x) for x in fg25i2.dropped]
check("25i2. ... and the lines kept WHOLE are among that number, not beside it: of six the file lost, the three still "
      "kept are written again, and the three forgotten before them are counted gone, from the first to the last",
      lambda: ok25i2 and len(d25i2) == 6 and of25(read(L25i2), "a", "k") == [3, 4, 5, 6] and g25i2["again"] == 3
      and g25i2["gone"] == 3 and g25i2["lost"] == 3 and g25i2["lost_kinds"] == {"other": 3}
      and g25i2["gone_from"] == d25i2[0]["t"] and g25i2["gone_to"] == d25i2[2]["t"] and g25i2["held"] == 1,
      lambda: json.dumps(g25i2) + " %s" % of25(read(L25i2), "a", "k"))

L25i3 = new_log()
L25i3.RECENT_N = 3                           # three lines are remembered
fg25i3 = forget(L25i3, keep=5, die=6)        # five lines reach the file, three of them forgotten by now; the sixth is lost
for _k in range(6):
    L25i3.event("a", k=_k)
    time.sleep(0.002)
L25i3.event("a", k=6)                        # refused
ok25i3 = settled(L25i3)
g25i3 = (gaps_in(L25i3) or [{}])[0]
check("25i3. ... while a file that HOLDS a line the recorder remembers vouches for every line before it: the lines "
      "forgotten are not counted gone, and only the line the file lacks is written again",
      lambda: ok25i3 and len(fg25i3.dropped) == 1 and of25(read(L25i3), "a", "k") == list(range(7))
      and g25i3["again"] == 1 and g25i3["gone"] == 0 and g25i3["lost"] == 0 and g25i3["lost_kinds"] == {}
      and g25i3["gone_from"] is None and g25i3["held"] == 1,
      lambda: json.dumps(g25i3) + " %s" % of25(read(L25i3), "a", "k"))

L25j = new_log()
L25j.event("before")
fg25j = forget(L25j, keep=1, die=3)          # one line reaches the file, two are taken and lost, the fourth is refused
_blind25j = {"shut": True, "asked": 0}
_real25j = getattr(L25j, "_lines_back", None)


def _lines25j(path):
    _blind25j["asked"] += 1
    if _blind25j["shut"]:
        raise OSError(5, "Input/output error")
    return _real25j(path)


if callable(_real25j):
    L25j._lines_back = _lines25j
L25j.event("a", k=0)
caught_up(L25j)
size25j = os.path.getsize(L25j.path)         # the file as the drive left it: two lines
for _k in range(1, 4):
    L25j.event("a", k=_k)
until(lambda: _blind25j["asked"] >= 3 and fault(L25j).get("tries", 0) >= 3)
mid25j = (fault(L25j), [(r["kind"], r.get("k")) for r in read(L25j)], os.path.getsize(L25j.path))
_blind25j["shut"] = False
ok25j = settled(L25j)
r25j = read(L25j)
check("25j. A FILE THAT CANNOT BE READ BACK is not taken as open: it opens, its end cannot be seen, and NOT ONE BYTE is "
      "added to it - the gap stands, NOT RECORDING, and the file is tried again",
      lambda: callable(_real25j) and mid25j[0].get("tries", 0) >= 3 and mid25j[0].get("held") == 1
      and mid25j[1] == [("before", None), ("a", 0)] and mid25j[2] == size25j,
      lambda: "%s; in the file %s; %d bytes then %d" % (json.dumps(mid25j[0]), mid25j[1], mid25j[2], size25j))
check("25k. ... and once it can be read, what it lacks is written again and the gap closes: every record once, in order",
      lambda: ok25j and [(r["kind"], r.get("k")) for r in r25j]
      == [("before", None), ("a", 0), ("a", 1), ("a", 2), ("a", 3), ("log_gap", None)]
      and r25j[-1]["again"] == 2 and r25j[-1]["held"] == 1 and r25j[-1]["lost"] == 0 and r25j[-1]["tries"] >= 4,
      lambda: [(r.get("kind"), r.get("k"), r.get("again"), r.get("tries")) for r in r25j])

L25l = new_log()
L25l.event("before")
fg25l = forget(L25l, keep=1, die=4, cut=20)  # the second line is CUT SHORT in the file: twenty characters, no end of line
for _k in range(5):
    L25l.event("a", k=_k)
ok25l = settled(L25l)
ln25l = [x for x in lines_of(L25l) if x]
r25l = read(L25l)
check("25l. A LAST LINE CUT OFF MID-RECORD gets its end of line and stays one line that does not parse - and it is not "
      "a whole line, so its record is among the missing and is written again WHOLE after it",
      lambda: ok25l and len(fg25l.dropped) == 3 and ln25l[2] == fg25l.dropped[0][:20] and len(ln25l) == 8
      and [(r["kind"], r.get("k")) for r in r25l]
      == [("before", None)] + [("a", k) for k in range(5)] + [("log_gap", None)]
      and r25l[-1]["again"] == 3 and r25l[-1]["held"] == 1 and r25l[-1]["lost"] == 0,
      lambda: "%s; %s" % ([x[:24] for x in ln25l], [(r.get("kind"), r.get("k"), r.get("again")) for r in r25l]))

out25l2 = []
for _end in ("", "\r"):                      # the write cut before the line's end, and between its CR and its LF
    _L = new_log()
    _L.event("before")
    _fg = forget(_L, keep=1, die=4, cut=-1, cut_end=_end)
    for _k in range(5):
        _L.event("a", k=_k)
    _ok = settled(_L)
    _r = read(_L)
    out25l2.append((_ok, len(_fg.dropped), [(r["kind"], r.get("k")) for r in _r],
                    (_r[-1].get("again"), _r[-1].get("held"), _r[-1].get("lost")) if _r else None))
check("25l2. ... while a line cut AT ITS VERY END - the record whole, and its end of line missing or cut in two "
      "between the CR and the LF - is a whole record once it has its end of line: it is in the file ONCE, and only "
      "the two lines after it are written again",
      lambda: all(o == (True, 3, [("before", None)] + [("a", k) for k in range(5)] + [("log_gap", None)], (2, 1, 0))
                  for o in out25l2),
      lambda: out25l2)

L25m = new_log()
L25m.event("before")
T25m = round(time.time(), 3)
fg25m = forget(L25m, keep=3, die=5)          # [a, x, x] reach the file; the third x and b are taken and lost
twin(L25m, "a", T25m)
for _k in range(3):
    twin(L25m, "x", T25m)                    # three records alike, made in one millisecond: one line, three times
twin(L25m, "b", T25m)
twin(L25m, "c", T25m)                        # refused
ok25m = settled(L25m)
k25m = kinds(L25m)
check("25m. a line that stands MORE THAN ONCE among those written is told apart by the lines before it: the file ends "
      "with the second of three records alike, so the third is written again - three in the file, none twice, none "
      "missing",
      lambda: ok25m and len(fg25m.dropped) == 2 and k25m == ["before", "a", "x", "x", "x", "b", "c", "log_gap"]
      and gaps_in(L25m)[0]["again"] == 2 and gaps_in(L25m)[0]["held"] == 1,
      lambda: "%s %s" % (k25m, json.dumps((gaps_in(L25m) or [{}])[0])))

L25m2 = new_log()
L25m2.TWIN_LINES = 2                         # two lines before a line are read to tell it from its twins, and no more
L25m2.event("before")
T25m2 = round(time.time(), 3)
fg25m2 = forget(L25m2, keep=4, die=5)        # four of five records alike reach the file; the fifth is taken and lost
for _k in range(5):
    twin(L25m2, "x", T25m2)
twin(L25m2, "c", T25m2)                      # refused
ok25m2 = settled(L25m2)
k25m2 = kinds(L25m2)
check("25m2. ... and where the lines before it do not settle which of them the file ends with, the OLDEST is taken: a "
      "record is written a second time - here one of five alike - and never one left out without a word",
      lambda: ok25m2 and len(fg25m2.dropped) == 1 and k25m2 == ["before"] + ["x"] * 6 + ["c", "log_gap"]
      and gaps_in(L25m2)[0]["again"] == 2 and gaps_in(L25m2)[0]["lost"] == 0,
      lambda: "%s %s" % (k25m2, json.dumps((gaps_in(L25m2) or [{}])[0])))

L25m3 = new_log()
L25m3.event("before")
T25m3 = round(time.time(), 3)
twin(L25m3, "x", T25m3)                      # written, and the file's last line
kill(L25m3)
twin(L25m3, "x", T25m3)                      # refused - a record alike, made in the same millisecond
twin(L25m3, "c", T25m3)
ok25m3 = settled(L25m3)
k25m3 = kinds(L25m3)
check("25m3. a refused record ALIKE to the last one the file holds is not taken for one that landed: the file ended "
      "with its line, so the old recorder struck it as written already, and one of the two was in no file",
      lambda: ok25m3 and k25m3 == ["before", "x", "x", "c", "log_gap"] and gaps_in(L25m3)[0]["lost"] == 0,
      lambda: "%s %s" % (k25m3, json.dumps((gaps_in(L25m3) or [{}])[0])))

L25m4 = new_log()
T25m4 = round(time.time(), 3)
fg25m4 = forget(L25m4, keep=2, die=3)        # the file holds two records alike and nothing else; the third is lost
for _k in range(3):
    twin(L25m4, "x", T25m4)
twin(L25m4, "c", T25m4)                      # refused
ok25m4 = settled(L25m4)
k25m4 = kinds(L25m4)
check("25m4. ... and the same where the FILE ENDS before the lines that would settle it - it begins with them: the "
      "oldest is taken, so a record stands in the file twice, and none is left out",
      lambda: ok25m4 and len(fg25m4.dropped) == 1 and k25m4 == ["x"] * 4 + ["c", "log_gap"]
      and gaps_in(L25m4)[0]["again"] == 2 and gaps_in(L25m4)[0]["lost"] == 0,
      lambda: "%s %s" % (k25m4, json.dumps((gaps_in(L25m4) or [{}])[0])))

L25n = new_log()
L25n.event("before")
gate25n = Gate(L25n)                         # the file back takes one line for good, takes two more and LOSES them, and
gate25n.wrap = lambda f: Forgets(f, keep=1, die=3, shut=False)      # refuses the fourth: the drive has gone again
fg25n = forget(L25n, keep=1, die=3)
for _k in range(5):
    L25n.event("a", k=_k)                    # a0 in the file; a1, a2 lost; a3 refused, a4 held behind it
until(lambda: gate25n.tries >= 1)
gate25n.open()
ok25n = settled(L25n)
r25n = read(L25n)
check("25n. what one try wrote, a drive that drops again can lose again: EVERY TRY READS THE FILE BACK. A line lost a "
      "second time goes back where it came from and is written again, and the gap's record counts each record once: "
      "two written again, two written late",
      lambda: ok25n and gate25n.wrapped is not None and len(gate25n.wrapped.dropped) == 2
      and [(r["kind"], r.get("k")) for r in r25n] == [("before", None)] + [("a", k) for k in range(5)] + [("log_gap", None)]
      and r25n[-1]["again"] == 2 and r25n[-1]["held"] == 2 and r25n[-1]["lost"] == 0 and r25n[-1]["gone"] == 0
      and r25n[-1]["tries"] >= 3,
      lambda: "the file back lost %s; %s" % (len(getattr(gate25n.wrapped, "dropped", [])) if gate25n.wrapped else None,
                                              [(r.get("kind"), r.get("k"), r.get("again"), r.get("held")) for r in r25n]))

L25n2 = new_log()
L25n2.event("before")
gate25n2 = Gate(L25n2)                       # the file back keeps one line, loses the next and refuses the third
gate25n2.wrap = lambda f: Forgets(f, keep=1, die=2, shut=False)
fg25n2 = forget(L25n2, keep=1, die=5)        # a0 in the file; a1 to a4 lost; a5 refused, a6 held behind it
for _k in range(7):
    L25n2.event("a", k=_k)
until(lambda: gate25n2.tries >= 1)
gate25n2.open()
ok25n2 = settled(L25n2)
r25n2 = read(L25n2)
check("25n2. ... and a line lost a second time goes back to the FRONT of those still waiting to be written again, not "
      "behind them: the file stays in the order the records were made, whatever the drive does between two tries",
      lambda: ok25n2 and gate25n2.wrapped is not None and len(gate25n2.wrapped.dropped) == 1
      and [(r["kind"], r.get("k")) for r in r25n2] == [("before", None)] + [("a", k) for k in range(7)] + [("log_gap", None)]
      and r25n2[-1]["again"] == 4 and r25n2[-1]["held"] == 2 and r25n2[-1]["lost"] == 0,
      lambda: [(r.get("kind"), r.get("k"), r.get("again"), r.get("held")) for r in r25n2])

L25n3 = new_log()
L25n3.event("before")


def _cut25n3():
    """The drive drops again, and takes the end of the file with it: a line the first try SAW in the file, and the
    line that try wrote again."""
    with open(L25n3.path, "rb") as _f:
        _two = b"\n".join(_f.read().split(b"\n")[:2]) + b"\n"      # `before` and a0 are left
    with open(L25n3.path, "r+b") as _f:
        _f.truncate(len(_two))


gate25n3 = Gate(L25n3)                       # the file back takes the one line written again, refuses the next - and
gate25n3.wrap = lambda f: Flaky(f, 1, then=_cut25n3)     # is then shorter than the first try found it
gate25n3.open()
fg25n3 = forget(L25n3, keep=2, die=3)        # a0 and a1 in the file; a2 taken and lost; a3 refused
for _k in range(4):
    L25n3.event("a", k=_k)
    time.sleep(0.002)
ok25n3 = settled(L25n3)
r25n3 = read(L25n3)
check("25n3. ... and what one try SAW in the file the next may not find there: a line the file held at the first try "
      "and has lost by the second is written again with the rest, ahead of them, and the gap's record says when the "
      "OLDEST of the lines written again was made, whichever try wrote it",
      lambda: ok25n3 and gate25n3.wrapped is not None
      and [(r["kind"], r.get("k")) for r in r25n3] == [("before", None)] + [("a", k) for k in range(4)] + [("log_gap", None)]
      and r25n3[-1]["again"] == 2 and r25n3[-1]["held"] == 1 and r25n3[-1]["lost"] == 0 and r25n3[-1]["tries"] == 2
      and r25n3[-1]["again_from"] == r25n3[2]["t"] and r25n3[-1]["again_to"] == r25n3[3]["t"]
      and r25n3[2]["t"] < r25n3[3]["t"],
      lambda: [(r.get("kind"), r.get("k"), r.get("t"), r.get("again"), r.get("again_from"), r.get("tries")) for r in r25n3])

L25o = new_log(waits=(0.0, 30.0))            # one try at once, the next half a minute off
L25o.event("before")
gate25o = Gate(L25o)                         # the file opens ONCE, refuses the first line written to it, and is gone
gate25o.wrap = lambda f: Flaky(f, 0, then=lambda: setattr(gate25o, "shut", True))
gate25o.open()
fg25o = forget(L25o, keep=0, die=2)          # two lines taken and lost; the third refused
for _k in range(4):
    L25o.event("a", k=_k)
until(lambda: gate25o.shut and fault(L25o).get("tries", 0) >= 1)
mid25o = fault(L25o)
_err25o = io.StringIO()
with contextlib.redirect_stderr(_err25o):
    L25o.close()                             # its last try: the file cannot be opened
said25o = [ln for ln in _err25o.getvalue().splitlines() if "never written" in ln]
check("25o. while the gap stands the account counts every line waiting to be written when the file opens, the two the "
      "file had not kept among them - and a session that ends then says BOTH on the console's window: the records "
      "made since the log could not be written, and those written before that which are not in it either",
      lambda: mid25o.get("held") == 4 and mid25o.get("lost") == 0 and mid25o.get("gone") == 0 and len(said25o) == 1
      and "ended NOT RECORDING" in said25o[0] and "2 record(s) made since" in said25o[0]
      and "and 2 record(s) written before that are not in it either" in said25o[0] and kinds(L25o) == ["before"],
      lambda: "%s; said %s; %s" % (json.dumps(mid25o), said25o, kinds(L25o)))

L25o2 = new_log(waits=(0.0, 30.0))           # one try at once, the next half a minute off: the last try is the close's
L25o2.CLOSE_WAIT_S = 0.3
L25o2.event("before")
gate25o2 = Gate(L25o2, wrap=lambda f: Stall(f, 3))    # the file back takes two lines and does not answer on the third
fg25o2 = forget(L25o2, keep=0, die=4)        # a0 to a3 taken and lost; a4 refused, a5 held behind it
for _k in range(6):
    L25o2.event("a", k=_k)
until(lambda: gate25o2.tries >= 1 and fault(L25o2).get("tries", 0) >= 1)
gate25o2.open()
_err25o2 = io.StringIO()
with contextlib.redirect_stderr(_err25o2):
    L25o2.close()                            # its last try reads the file back, writes two of the four again and stalls
said25o2 = [ln for ln in _err25o2.getvalue().splitlines() if "never written" in ln]
if gate25o2.wrapped is not None:
    gate25o2.wrapped.go.set()                # the card answers - after the close
time.sleep(0.4)
check("25o2. ... counted from what is IN THE FILE: a last try that stalls among the lines being written again has put "
      "two of the four in it, so two are said to be missing from the file, and both held records never written",
      lambda: gate25o2.wrapped is not None and len(said25o2) == 1 and "2 record(s) made since" in said25o2[0]
      and "and 2 record(s) written before that are not in it either" in said25o2[0]
      and [(r["kind"], r.get("k")) for r in read(L25o2)] == [("before", None), ("a", 0), ("a", 1), ("a", 2)],
      lambda: "%s; %s" % (said25o2, [(r.get("kind"), r.get("k")) for r in read(L25o2)]))

L25p = new_log()
L25p.RECENT_B = 0                            # no line is kept whole: nothing can be written again
L25p.event("before")
gate25p = Gate(L25p)
gate25p.wrap = lambda f: Flaky(f, 0, then=lambda: setattr(gate25p, "shut", True))
gate25p.open()
fg25p = forget(L25p, keep=1, die=4)
L25p.event("a", k=0)                         # in the file
L25p.command("/api/cmd/arm", {}, 200)        # lost: an EVENT
L25p._write("telemetry", {"n": 1})           # lost
L25p._write("telemetry", {"n": 2})           # lost
L25p.event("x")                              # refused: held
until(lambda: gate25p.shut and fault(L25p).get("tries", 0) >= 1)
mid25p = dict(fault(L25p))
gate25p.open()
ok25p = settled(L25p)
g25p = (gaps_in(L25p) or [{}])[0]
check("25p. the fault says how many of the lost were GONE - written before the gap and not in the file - and how many of "
      "those were events, apart from what a full hold loses: the page may say 'its hold has filled' only of the rest",
      lambda: mid25p.get("lost") == 3 and mid25p.get("lost_events") == 1 and mid25p.get("gone") == 3
      and mid25p.get("gone_events") == 1 and mid25p.get("held") == 1 and ok25p and g25p["gone"] == 3
      and g25p["lost"] == 3 and g25p["lost_kinds"] == {"command": 1, "telemetry": 2} and g25p["again"] == 0
      and kinds(L25p) == ["before", "a", "x", "log_gap"],
      lambda: "%s; %s; %s" % (json.dumps(mid25p), json.dumps(g25p), kinds(L25p)))

L25p2 = new_log()
L25p2.RECENT_B = 0                           # nothing can be written again ...
L25p2.GAP_HOLD_B = 0                         # ... and the hold has no room for a sample
L25p2.event("before")
gate25p2 = Gate(L25p2)                       # the file opens once, is read back, refuses its first line and is gone
gate25p2.wrap = lambda f: Flaky(f, 0, then=lambda: setattr(gate25p2, "shut", True))
gate25p2.open()
fg25p2 = forget(L25p2, keep=1, die=4)
L25p2.event("a", k=0)                        # in the file
for _k in range(1, 4):
    L25p2._write("telemetry", {"n": _k})     # written before the gap, and lost: gone
L25p2.event("x")                             # refused: held
L25p2._write("telemetry", {"n": 9})          # made since, and no room for it: lost
until(lambda: gate25p2.shut and fault(L25p2).get("gone", 0) >= 3 and fault(L25p2).get("lost", 0) >= 4)
mid25p2 = dict(fault(L25p2))
_err25p2 = io.StringIO()
with contextlib.redirect_stderr(_err25p2):
    L25p2.close()                            # the file cannot be opened: the session ends NOT RECORDING
said25p2 = [ln for ln in _err25p2.getvalue().splitlines() if "never written" in ln]
check("25p2. ... and a session that ends then says them apart on the console's window too: the record held and the one "
      "the hold had no room for were made SINCE the log could not be written, and the three gone were written BEFORE "
      "that",
      lambda: mid25p2.get("lost") == 4 and mid25p2.get("gone") == 3 and mid25p2.get("held") == 1 and len(said25p2) == 1
      and "2 record(s) made since" in said25p2[0]
      and "and 3 record(s) written before that are not in it either" in said25p2[0],
      lambda: "%s; said %s" % (json.dumps(mid25p2), said25p2))

L25q = new_log()
L25q.event("before")
fg25q = forget(L25q, keep=1, die=3, lands=True)      # two lines lost - and the line REFUSED reaches the file all the same
for _k in range(5):
    L25q.event("a", k=_k)
ok25q = settled(L25q)
r25q = read(L25q)
check("25q. a refused line that LANDED is not taken for the end of what the file kept: the lines before it that the "
      "file lost are written again, and the landed line is not written a second time - every record once",
      lambda: ok25q and sorted(of25(r25q, "a", "k")) == list(range(5)) and len(r25q) == 7
      and of25(r25q, "a", "k")[:2] == [0, 3] and r25q[-1]["again"] == 2 and r25q[-1]["held"] == 2
      and r25q[-1]["lost"] == 0,
      lambda: [(r.get("kind"), r.get("k"), r.get("again"), r.get("held")) for r in r25q])

L25q2 = new_log()
L25q2.event("before")
fg25q2 = forget(L25q2, keep=1, die=3, lands=True)
for _k in range(3):
    L25q2.event("a", k=_k)                   # a0 in the file; a1 and a2 taken and lost
    time.sleep(0.002)
L25q2.event("session_end")                   # refused - and it reaches the file as the handle is let go
with contextlib.redirect_stderr(io.StringIO()):
    L25q2.close()                            # the last try: the file is read back, and the two lines written again
r25q2 = read(L25q2)
k25q2 = [(r["kind"], r.get("k")) for r in r25q2]
t25q2 = A._prev_tail(os.path.dirname(L25q2.path), os.path.basename(L25q2.path))
L25q3 = new_log()
L25q3.event("before")
fg25q3 = forget(L25q3, keep=1, die=3, lands=True)
for _k in range(3):
    L25q3.event("a", k=_k)
    time.sleep(0.002)
L25q3.event("a", k=3)                        # refused, and lands: NOT a session's end
ok25q3 = settled(L25q3)                      # ... and the file is read as it stands, as after a console killed outright
r25q3 = read(L25q3)
t25q3 = A._prev_tail(os.path.dirname(L25q3.path), os.path.basename(L25q3.path))
check("25q2. a SESSION'S END that landed stands in the file BEFORE the lines written again after it, though they were "
      "made before it: that session ended with a close. The gap's record says so (`ended`), and the start after it "
      "says nothing of a recording cut short. A gap that wrote lines again and no session's end says `ended: false`, "
      "and that recording is still cut short",
      lambda: k25q2 == [("before", None), ("a", 0), ("session_end", None), ("a", 1), ("a", 2), ("log_gap", None)]
      and r25q2[-1]["ended"] is True and t25q2.get("ended_clean") is True and A.prev_unclosed_of(t25q2) is None
      and ok25q3 and [r["kind"] for r in r25q3] == ["before", "a", "a", "a", "a", "log_gap"]
      and r25q3[-1]["ended"] is False and r25q3[-1]["again"] == 2
      and t25q3.get("ended_clean") is False and isinstance(A.prev_unclosed_of(t25q3), dict),
      lambda: "%s -> %s; the one with no end: %s" % (k25q2, json.dumps(t25q2), json.dumps(t25q3)))

L25q5 = new_log()
L25q5.event("before")
fg25q5 = forget(L25q5, keep=0, die=80, lands=True)   # eighty lines taken and lost; the session's end refused - and it lands
for _k in range(80):
    L25q5._write("telemetry", {"n": _k, "pad": "x" * 1000})     # more than the start after it reads of a recording's end
L25q5.event("session_end")
with contextlib.redirect_stderr(io.StringIO()):
    L25q5.close()
r25q5 = read(L25q5)
t25q5 = A._prev_tail(os.path.dirname(L25q5.path), os.path.basename(L25q5.path))
check("25q5. ... however much was written again after it: with more written again than the start after it reads of a "
      "recording's end, the end's own record is out of its sight - and the gap's record still says the session ended",
      lambda: [r["kind"] for r in r25q5[:2]] == ["before", "session_end"] and r25q5[-1]["kind"] == "log_gap"
      and r25q5[-1]["again"] == 80 and r25q5[-1]["ended"] is True and of25(r25q5, "telemetry") == list(range(80))
      and sum(len(json.dumps(r)) for r in r25q5[2:]) > A.PREV_TAIL_B
      and t25q5.get("ended_clean") is True and A.prev_unclosed_of(t25q5) is None,
      lambda: "%d records; %s; read of its end: %s" % (len(r25q5), json.dumps(r25q5[-1])[:300], json.dumps(t25q5)))

L25q6 = new_log()
L25q6.RECENT_B = 0                           # no line is kept whole: one the file loses cannot be written again
L25q6.event("before")
gate25q6 = Gate(L25q6)                       # the file back takes the session's end and LOSES it, and refuses the gap's
gate25q6.wrap = lambda f: Forgets(f, keep=0, die=1, shut=False)     # own record: the drive has gone again
gate25q6.open()
kill(L25q6)
L25q6.event("session_end")                   # refused and held; written late by the first try - and not in the file
ok25q6 = until(lambda: st(L25q6).get("gaps") == 1 and st(L25q6).get("on") is True)
r25q6 = read(L25q6)
with contextlib.redirect_stderr(io.StringIO()):
    L25q6.close()
t25q6 = A._prev_tail(os.path.dirname(L25q6.path), os.path.basename(L25q6.path))
check("25q6. ... and a session's end the file did NOT keep is not said to be in it: written late by one try, found "
      "missing by the next and no longer held to write again, it is counted gone - and the start after this one is "
      "told the recording ended without a close, which is the truth of the file",
      lambda: ok25q6 and gate25q6.wrapped is not None and [r["kind"] for r in r25q6] == ["before", "log_gap"]
      and r25q6[-1]["ended"] is False and r25q6[-1]["gone"] == 1 and r25q6[-1]["lost"] == 1
      and r25q6[-1]["lost_kinds"] == {"session_end": 1} and r25q6[-1]["held"] == 0
      and t25q6.get("ended_clean") is False and isinstance(A.prev_unclosed_of(t25q6), dict),
      lambda: "%s; read of its end: %s" % ([(r.get("kind"), r.get("ended"), r.get("gone"), r.get("held")) for r in r25q6],
                                           json.dumps(t25q6)))

L25q7 = new_log()
L25q7.event("before")
gate25q7 = Gate(L25q7)                       # the file back REFUSES the first line written to it - and the line reaches it
gate25q7.wrap = lambda f: Lands(f, 1)
gate25q7.open()
fg25q7 = forget(L25q7, keep=1, die=3)        # a0 in the file; a1 and a2 taken and lost; a3 refused
for _k in range(4):
    L25q7.event("a", k=_k)
ok25q7 = settled(L25q7)
r25q7 = read(L25q7)
check("25q7. a line being WRITTEN AGAIN can be refused and land as well: the next try finds it at the end of the file "
      "and does not write it a third time - every record once, and counted once",
      lambda: ok25q7 and gate25q7.wrapped is not None
      and [(r["kind"], r.get("k")) for r in r25q7] == [("before", None)] + [("a", k) for k in range(4)] + [("log_gap", None)]
      and r25q7[-1]["again"] == 2 and r25q7[-1]["held"] == 1 and r25q7[-1]["lost"] == 0 and r25q7[-1]["tries"] == 2,
      lambda: [(r.get("kind"), r.get("k"), r.get("again"), r.get("held"), r.get("tries")) for r in r25q7])

L25r = new_log()
L25r.event("one")
fg25r = forget(L25r, keep=0, die=99)         # every line after this is taken and lost, and NO write is ever refused
L25r.event("two")
L25r.event("session_end")
_err25r = io.StringIO()
with contextlib.redirect_stderr(_err25r):
    L25r.close()                             # ... the closing is
said25r = [ln for ln in _err25r.getvalue().splitlines() if "would not close" in ln]
t25r = A._prev_tail(os.path.dirname(L25r.path), os.path.basename(L25r.path))
check("25r. a closing the drive REFUSES as the session ends is said on the console's window - it was passed over - "
      "and the start after it is told the truth of the file: a recording that ended without a close",
      lambda: len(said25r) == 1 and "Invalid argument" in said25r[0] and "may not be in" in said25r[0]
      and kinds(L25r) == ["one"] and t25r.get("ended_clean") is False
      and isinstance(A.prev_unclosed_of(t25r), dict) and A.prev_unclosed_of(t25r).get("last_kind") == "one",
      lambda: "said %s; %s; %s" % (said25r, kinds(L25r), json.dumps(t25r)))

L25u = new_log()
L25u.RECENT_B = 2 * _LEN25 + 2               # room for two lines whole
for _k in range(5):
    L25u._write("telemetry", {"n": _k})
    time.sleep(0.002)
kill(L25u)                                   # the handle has gone ...
os.remove(L25u.path)                         # ... and the file with it: the folder was cleared, the card came back bare
L25u._write("telemetry", {"n": 5})           # refused
ok25u = settled(L25u)
r25u = read(L25u)
g25u = (gaps_in(L25u) or [{}])[0]
check("25u. A FILE THAT IS NOT THERE ANY MORE is a new file that holds nothing: the lines still kept whole are written "
      "into it again, and every line before them the recorder remembers is counted gone - the record of the gap is "
      "the one place that says the recording once held them",
      lambda: ok25u and of25(r25u, "telemetry") == [3, 4, 5] and g25u["again"] == 2 and g25u["gone"] == 3
      and g25u["lost"] == 3 and g25u["lost_kinds"] == {"telemetry": 3} and g25u["held"] == 1
      and g25u["gone_to"] < g25u["again_from"] < g25u["again_to"] <= g25u["from"],
      lambda: "%s; %s" % ([(r.get("kind"), r.get("n")) for r in r25u], json.dumps(g25u)))

L25v = new_log()
L25v.event("before")
fg25v = forget(L25v, keep=1, die=3)          # a0 in the file; a1 and a2 taken and lost; a3 refused
_real25v = getattr(L25v, "_lines_back", None)
_moved25v = []


def _lines25v(path):
    if not _moved25v:                        # as the file is first read back, a line leaves what the recorder remembers
        with L25v._lock:
            _moved25v.append(L25v._led_lines.popleft())
            L25v._led_b -= len(_moved25v[0][4])
    return _real25v(path)


if callable(_real25v):
    L25v._lines_back = _lines25v
for _k in range(4):
    L25v.event("a", k=_k)
ok25v = settled(L25v)
r25v = read(L25v)
check("25v. what the recorder remembers is read WITH the file, and the two must be of one moment: where the lines "
      "remembered changed while the file was being read - nothing in the recorder does that - nothing is concluded "
      "from either. The try has failed, and the next one reads both again",
      lambda: ok25v and len(_moved25v) == 1 and r25v[-1]["tries"] == 2
      and [(r["kind"], r.get("k")) for r in r25v] == [("before", None)] + [("a", k) for k in range(4)] + [("log_gap", None)]
      and r25v[-1]["again"] == 2 and r25v[-1]["held"] == 1 and r25v[-1]["lost"] == 0,
      lambda: "moved %d; %s" % (len(_moved25v), [(r.get("kind"), r.get("k"), r.get("again"), r.get("tries")) for r in r25v]))

L25w = new_log()
L25w.event("before")
gate25w = Gate(L25w)                         # the file back takes the line held, then takes the gap's own record and
gate25w.wrap = lambda f: Forgets(f, keep=1, die=3, shut=False)      # the next line and LOSES them, and refuses the fourth
gate25w.open()
kill(L25w)
L25w.event("a", k=0)                         # refused: the first gap. It is written late - and that gap's record is lost
ok25w = settled(L25w)
gaps25w = st(L25w).get("gaps")
L25w.event("b", k=0)                         # taken and lost
L25w.event("b", k=1)                         # refused: the second gap
ok25w2 = until(lambda: st(L25w).get("gaps") == 2 and st(L25w).get("on") is True)
r25w = read(L25w)
g25w = [r for r in r25w if r["kind"] == "log_gap"]
check("25w. A GAP'S OWN RECORD is a line like any other: where the file did not keep it, the next gap writes it again in "
      "its place, so the recording still says of the first gap what it was",
      lambda: ok25w and gaps25w == 1 and ok25w2 and gate25w.wrapped is not None and len(gate25w.wrapped.dropped) == 2
      and [(r["kind"], r.get("k")) for r in r25w]
      == [("before", None), ("a", 0), ("log_gap", None), ("b", 0), ("b", 1), ("log_gap", None)]
      and g25w[0]["held"] == 1 and g25w[0]["again"] == 0 and g25w[1]["again"] == 2 and g25w[1]["held"] == 1
      and g25w[1]["again_from"] == g25w[0]["t"] and g25w[1]["lost"] == 0,
      lambda: "%s; the file back lost %s" % ([(r.get("kind"), r.get("k"), r.get("again"), r.get("held")) for r in r25w],
                                             len(getattr(gate25w.wrapped, "dropped", [])) if gate25w.wrapped else None))


def lose_end(lg, keep_lines):
    """The drive drops out and takes the END of the file with it: the recorder's handle dies (kill), and the file is
    left holding its first `keep_lines` lines - what was written after them, and counted as written, is in no file."""
    caught_up(lg)
    with open(lg.path, "rb") as f:
        kept = b"\n".join(f.read().split(b"\n")[:keep_lines]) + b"\n"
    dead = kill(lg)
    with open(lg.path, "r+b") as f:
        f.truncate(len(kept))
    return dead


L25w2 = new_log()
L25w2.event("before")
kill(L25w2)
L25w2.event("a", k=0)                        # refused: the first gap, which writes it late and closes
ok25w2a = settled(L25w2)
lose_end(L25w2, 1)                           # `before` is left: the line that gap wrote late and its record are lost
L25w2.event("b", k=0)                        # refused: the second gap
ok25w2 = until(lambda: st(L25w2).get("gaps") == 2 and st(L25w2).get("on") is True)
r25w2 = read(L25w2)
g25w2 = [r for r in r25w2 if r["kind"] == "log_gap"]
check("25w2. ... and so is a line the gap before WROTE LATE: lost after that gap closed, it is the next gap's to write "
      "again, in its place, and is counted there as written again - not late a second time",
      lambda: ok25w2a and ok25w2 and len(g25w2) == 2
      and [(r["kind"], r.get("k")) for r in r25w2]
      == [("before", None), ("a", 0), ("log_gap", None), ("b", 0), ("log_gap", None)]
      and g25w2[0]["held"] == 1 and g25w2[1]["again"] == 2 and g25w2[1]["held"] == 1 and g25w2[1]["lost"] == 0
      and g25w2[1]["again_from"] == r25w2[1]["t"] and g25w2[1]["again_to"] == g25w2[0]["t"],
      lambda: [(r.get("kind"), r.get("k"), r.get("again"), r.get("held")) for r in r25w2])

_PAD25y = "x" * 1000
_LEN25y = len(json.dumps({"t": 1767335419.123, "iso": "2026-01-02T03:30:19", "kind": "a", "k": 0, "pad": _PAD25y})) + 1
L25y = new_log()
L25y.RECENT_B = 3 * _LEN25y + 700            # room for three of these lines whole, and a gap's record with them
L25y.event("before")
fg25y = forget(L25y, keep=1, die=4)          # a0 in the file; a1, a2 and a3 taken and lost; a4 refused
for _k in range(5):
    L25y.event("a", k=_k, pad=_PAD25y)
    time.sleep(0.002)
ok25ya = settled(L25y)                       # the first gap: three written again, one late
lose_end(L25y, 3)                            # `before`, a0 and a1 are left: a2, a3, a4 and that gap's record are lost
L25y.event("c")                              # refused: the second gap
ok25y = until(lambda: st(L25y).get("gaps") == 2 and st(L25y).get("on") is True)
r25y = read(L25y)
g25y = [r for r in r25y if r["kind"] == "log_gap"]
check("25y. the room for lines kept whole is counted from the lines STILL kept: those a read-back took out to write "
      "again leave it. A second drop-out soon after the first finds as many lines whole as the bound allows - the "
      "three it lost and the first gap's record are written again, and none is counted gone",
      lambda: ok25ya and ok25y and len(g25y) == 2 and len(json.dumps(g25y[0])) + 1 <= 700
      and [(r["kind"], r.get("k")) for r in r25y]
      == [("before", None)] + [("a", k) for k in range(5)] + [("log_gap", None), ("c", None), ("log_gap", None)]
      and g25y[0]["again"] == 3 and g25y[0]["held"] == 1 and g25y[1]["again"] == 4 and g25y[1]["gone"] == 0
      and g25y[1]["lost"] == 0 and g25y[1]["held"] == 1,
      lambda: [(r.get("kind"), r.get("k"), r.get("again"), r.get("gone"), r.get("held")) for r in r25y])


class Shorter:
    """A file being read back that is SHORTER THAN ITS SIZE SAYS: asked where its end is, it answers seven bytes past
    what it holds - as a file does whose end went between the two."""

    def __init__(self, f):
        self.f = f

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.f.close()
        return False

    def seek(self, pos, whence=0):
        at = self.f.seek(pos, whence)
        return at + 7 if whence == os.SEEK_END else at

    def read(self, n=-1):
        return self.f.read(n)


L25x = new_log()
L25x.event("before")
fg25x = forget(L25x, keep=1, die=3)          # a0 in the file; a1 and a2 taken and lost; a3 refused
_short25x = {"on": True, "n": 0}


def _open25x(path, mode="r", *a, **kw):
    f = open(path, mode, *a, **kw)
    if _short25x["on"] and mode == "rb" and os.path.abspath(path) == os.path.abspath(L25x.path):
        _short25x["n"] += 1
        return Shorter(f)
    return f


A.open = _open25x                            # the app's own `open`, for this one file read as bytes
try:
    L25x.event("a", k=0)
    caught_up(L25x)
    size25x = os.path.getsize(L25x.path)     # the file as the drive left it: two lines
    for _k in range(1, 4):
        L25x.event("a", k=_k)
    until(lambda: fault(L25x).get("tries", 0) >= 3)
    mid25x = (fault(L25x), os.path.getsize(L25x.path))
    _short25x["on"] = False
    ok25x = settled(L25x)
finally:
    del A.open
r25x = read(L25x)
check("25x. a file that is SHORTER THAN ITS SIZE SAYS has not been read to its end, and nothing is concluded from the "
      "bytes that did come: the try has failed and not one byte is added. Once it reads whole, what it lacks is "
      "written again",
      lambda: _short25x["n"] >= 3 and mid25x[0].get("tries", 0) >= 3 and mid25x[0].get("held") == 1
      and mid25x[1] == size25x and ok25x and r25x[-1]["again"] == 2
      and [(r["kind"], r.get("k")) for r in r25x] == [("before", None)] + [("a", k) for k in range(4)] + [("log_gap", None)],
      lambda: "short reads %d; %s; %d bytes then %d; %s"
      % (_short25x["n"], json.dumps(mid25x[0]), mid25x[1], size25x,
         [(r.get("kind"), r.get("k"), r.get("again")) for r in r25x]))

_before25 = [lg for lg in _LOGS[:_n25] if lg.path and os.path.exists(lg.path)]
_g25s = [g for lg in _before25 for g in gaps_in(lg)]
check("25s. a file that kept every line says so: every gap's record of the recorders above this section - a dead "
      "handle, a file that refuses, a line that landed - has again 0, gone 0 and unread 0, and none wrote a line twice",
      lambda: len(_g25s) >= 40 and all(g.get("again") == 0 and g.get("gone") == 0 and g.get("unread") == 0 for g in _g25s),
      lambda: "%d gap records; not so: %s" % (len(_g25s), [json.dumps(g)[:120] for g in _g25s
                                                             if not (g.get("again") == 0 and g.get("gone") == 0
                                                                     and g.get("unread") == 0)][:3]))
_again25s = [ln for ln in _HUSH.said[:_said_n25] if "recording again after" in ln]
check("25s2. ... and neither does the console's window: of the lines that said recording again above this section, not "
      "one speaks of records written again, or of records written before it stopped that are not in the file",
      lambda: len(_again25s) >= 20 and not any("written again" in ln or "not in the file" in ln for ln in _again25s),
      lambda: "%d lines; not so: %s" % (len(_again25s), [ln[:170] for ln in _again25s
                                                          if "written again" in ln or "not in the file" in ln][:3]))
check("25t. the bounds the console runs with: megabytes of lines kept whole - many minutes of a passage, against a loss "
      "of seconds - thousands of lines remembered, and a part closed before given a few tries",
      lambda: (1 << 20) <= A.SessionLogger.RECENT_B <= (16 << 20) and 2000 <= A.SessionLogger.RECENT_N <= 100000
      and 2 <= A.SessionLogger.READ_TRIES <= 10 and (4 << 10) <= A.SessionLogger.READ_BLOCK <= (1 << 20)
      and A.SessionLogger.TWIN_LINES >= 8,
      lambda: [getattr(A.SessionLogger, k, None) for k in ("RECENT_B", "RECENT_N", "READ_TRIES", "READ_BLOCK", "TWIN_LINES")])

# ══ 23  THE CONSOLE'S WINDOW CLOSED: THE ROUTINE WINDOWS CALLS ═════════════════════════════════════════════════════


def _stop_case(ctrl, done_after=None, wait_s=None, boom=False):
    calls, why = [], []
    done = threading.Event()

    def shutdown():
        calls.append(1)
        if boom:
            raise RuntimeError("the server would not stop")
        if done_after is not None:
            threading.Timer(done_after, done.set).start()

    t0 = time.time()
    out = A.console_stop_routine(shutdown, done, why.append, wait_s=wait_s)(ctrl)
    return out, len(calls), why, time.time() - t0


c23 = _stop_case(2, done_after=0.3)
check("23. the console's window closed: the routine Windows calls then stops the server - what Ctrl-C does - and "
      "WAITS for the console's own shutdown to finish before it answers, for the process ends when it does",
      lambda: c23[0] is True and c23[1] == 1 and c23[2] == ["window closed"] and 0.25 <= c23[3] < 2.0,
      lambda: "answered %s; shutdown called %d; why %s; after %.2f s" % c23)
c23b = [_stop_case(5, done_after=0.0), _stop_case(6, done_after=0.0)]
check("23b. a logoff and a system shutdown are the same, each named for the session's end",
      lambda: [c[0] for c in c23b] == [True, True] and [c[2] for c in c23b] == [["logoff"], ["system shutdown"]]
      and [c[1] for c in c23b] == [1, 1], lambda: str(c23b))
c23c = [_stop_case(0), _stop_case(1), _stop_case(9)]
check("23c. Ctrl-C and Ctrl-Break are not its business: it answers that it did nothing, at once, and Python's own "
      "handling follows",
      lambda: all(c[0] is False and c[1] == 0 and c[2] == [] and c[3] < 0.5 for c in c23c), lambda: str(c23c))
c23d = _stop_case(2, wait_s=0.3)             # a shutdown that never finishes
c23e = _stop_case(2, wait_s=0.3, boom=True)  # ... and a server that raises on being stopped
check("23d. it never waits without bound - Windows ends a closing console after about five seconds whatever it is "
      "doing - and a server that raises on being stopped costs it nothing; the wait the console runs with is seconds, "
      "and under five",
      lambda: c23d[0] is True and 0.25 <= c23d[3] < 1.5 and c23e[0] is True and c23e[1] == 1 and 0.25 <= c23e[3] < 1.5
      and 1.0 <= A.STOP_WAIT_S < 5.0,
      lambda: "%s %s; STOP_WAIT_S %s" % (c23d, c23e, getattr(A, "STOP_WAIT_S", None)))
_old23 = {}
for _n in ("SIGBREAK", "SIGTERM", "SIGHUP"):
    _sg = getattr(signal, _n, None)
    if _sg is not None:
        _old23[_sg] = signal.getsignal(_sg)
raised23 = {}
took23 = None
try:
    took23 = A.install_console_stop(lambda ctrl: False)     # a routine that leaves every event to the next in line
    for _sg in _old23:
        _h = signal.getsignal(_sg)
        try:
            _h(_sg, None)
            raised23[_sg.name] = "returned"
        except KeyboardInterrupt:
            raised23[_sg.name] = True
        except Exception as _e:              # noqa: BLE001 - the system's default is no function at all
            raised23[_sg.name] = "%s: %s" % (type(_e).__name__, _e)
finally:
    for _sg, _h in _old23.items():
        signal.signal(_sg, _h)               # this suite's own signals, as they were
check("23e. Ctrl-Break, and a terminate or hang-up signal where the system has them, stop the console as Ctrl-C does "
      "- each raises in the main thread what Ctrl-C raises, and the same shutdown follows; on Windows the routine is "
      "handed to the system",
      lambda: len(raised23) >= 1 and all(v is True for v in raised23.values()) and (took23 is True or os.name != "nt"),
      lambda: "%s; routine taken %s" % (raised23, took23))

# ══ 17-21  REAL CONSOLES: THE FIRST TWO KILLED HARD ═════════════════════════════════════════════════════════════════


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def api(port, path, timeout=8):
    with urllib.request.urlopen("http://127.0.0.1:%d%s" % (port, path), timeout=timeout) as r:
        return json.loads(r.read().decode())


def start(port, state, out, *more):
    # ⚠ A CLOSED AIS BASE (see tests/log_quiet.py): left at the default a recording console polls the operator's own
    # AIS service whenever their console is up.
    p = subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none", "--port", str(port),
                          "--no-ais-service", "--ais", "http://127.0.0.1:1", *more, *state.args()],
                         cwd=APP, stdout=out, stderr=subprocess.STDOUT)
    _PROCS.append(p)
    return p


def up(port, limit=60.0):
    t0 = time.time()
    while time.time() - t0 < limit:
        try:
            s = api(port, "/api/state")
            if (s.get("status") or {}).get("lat_deg") is not None:
                return s
        except Exception:                  # noqa: BLE001 - not serving yet
            pass
        time.sleep(0.4)
    return {}


def logs_in(d):
    return sorted(f for f in (os.listdir(d) if os.path.isdir(d) else []) if f.startswith("asv_") and f.endswith(".jsonl"))


def text_of(out):
    out.seek(0)
    t = out.read()
    out.close()
    return t


def records_of(path):
    out = []
    with open(path, "rb") as f:
        for ln in f.read().decode("utf-8", "replace").splitlines():
            try:
                r = json.loads(ln)
            except ValueError:
                continue
            if isinstance(r, dict):
                out.append(r)
    return out


def synthetic_cut_short(folder, port, back_s=3600.0):
    """A recording cut short, made by hand in `folder`: a console on `port`, an hour ago by its name, armed and
    running when its file stops. Answers its name."""
    os.makedirs(folder, exist_ok=True)
    t = time.time() - back_s
    name = time.strftime("asv_%Y%m%d-%H%M%S", time.localtime(t)) + ".jsonl"
    with open(os.path.join(folder, name), "w", encoding="utf-8") as f:
        for r in ({"t": t, "kind": "session_start", "pid": 1, "host": "127.0.0.1", "port": port},
                  {"t": t + 5.0, "kind": "state", "state": {"run": "running", "armed": True, "behavior": "transit",
                                                            "wp_index": 2, "wp_total": 9}},
                  {"t": t + 6.0, "kind": "telemetry", "run": "running", "wp_index": 3}):
            f.write(json.dumps(r) + "\n")
    return name


def port_free(port):
    s = socket.socket()
    try:
        s.bind(("127.0.0.1", port))
        return True
    except OSError:
        return False
    finally:
        s.close()


LIVE = ConsoleState(prefix="asv_test_log_survives_live_")
PORT = free_port()
# ANOTHER console's recording, cut short, in the same logs folder: a console on another port. It is not this
# console's to speak of - and it is the only other file there when the first console starts.
OTHER = synthetic_cut_short(LIVE.path("logs"), PORT + 1 if PORT < 65000 else PORT - 1)
out1 = tempfile.TemporaryFile(mode="w+")
out2 = tempfile.TemporaryFile(mode="w+")
out3 = tempfile.TemporaryFile(mode="w+")
out4 = tempfile.TemporaryFile(mode="w+")
p1 = start(PORT, LIVE, out1)
s1 = {}
s2 = {}
s4 = {}
first = None
second = None
code3 = None
try:
    s1 = up(PORT)
    time.sleep(2.5)                          # a few records, and a file name a second older than the next console's
    first = (logs_in(LIVE.path("logs")) or [None])[-1]
finally:
    p1.kill()                                # the console's window closed, the PC's power lost: no session end
    p1.wait(timeout=15)
text1 = text_of(out1)
check("17. a console with no recording of ITS OWN before it says nothing of one - not of another console's, on "
      "another port, cut short in the same folder - and its frame says it is recording",
      lambda: first is not None and first != OTHER and "ended without a close" not in text1
      and (s1.get("log_state") or {}).get("on") is True
      and (s1.get("log_state") or {}).get("fault") is None and "prev" not in s1["log_state"],
      lambda: "first=%s other=%s log_state=%s said=%s" % (first, OTHER, json.dumps(s1.get("log_state")),
                                                         [ln for ln in text1.splitlines() if "ended without" in ln]))
p2 = start(PORT, LIVE, out2)
try:
    s2 = up(PORT)
    second = ([f for f in logs_in(LIVE.path("logs")) if f != first] or [None])[-1]
    time.sleep(1.2)                          # the next console's file name a second on from this one's
    # a THIRD console, on the port the second holds: it never serves, and it must not say the line of the second's
    # live recording - which has no session end yet
    p3 = start(PORT, LIVE, out3)
    try:
        code3 = p3.wait(timeout=90)
    except subprocess.TimeoutExpired:
        p3.kill()
        p3.wait(timeout=15)
finally:
    p2.kill()
    p2.wait(timeout=15)
text2 = text_of(out2)
text3 = text_of(out3)
said18 = [ln for ln in text2.splitlines() if "ended without a close" in ln]
ls18 = s2.get("log_state") or {}
check("18. the console started after one that was killed says so on its own window - the file, by name - and on the "
      "frame, for the page",
      lambda: len(said18) == 1 and first in said18[0] and (ls18.get("prev") or {}).get("name") == first
      and isinstance(ls18["prev"]["last_t"], float) and ls18.get("on") is True,
      lambda: "said %s; log_state %s" % (said18, json.dumps(ls18)))
man18 = [r for r in (records_of(os.path.join(LIVE.path("logs"), second)) if second else []) if r.get("kind") == "manifest"]
check("18b. ... and its manifest names the same file as the one it continues, ended without a session end: one reading "
      "of it, for the line and for the record",
      lambda: len(man18) == 1 and man18[0]["prev"]["name"] == first and man18[0]["prev"]["ended_clean"] is False
      and man18[0]["prev"]["last_t"] == ls18["prev"]["last_t"],
      lambda: json.dumps(man18[0].get("prev") if man18 else None))
check("19. a console started on a port another console holds never serves, and says nothing of that console's live "
      "recording: the line is said only once the port is this console's own",
      lambda: code3 not in (None, 0) and "ended without a close" not in text3,
      lambda: "exit %s; said: %s" % (code3, [ln for ln in text3.splitlines() if "ended without" in ln or "NOT RECORDING" in ln]))
p4 = start(PORT, LIVE, out4, "--no-log")
try:
    s4 = up(PORT)
finally:
    p4.kill()
    p4.wait(timeout=15)
text4 = text_of(out4)
said20 = [ln for ln in text4.splitlines() if "ended without a close" in ln]
ls20 = s4.get("log_state") or {}
check("20. a console told not to record says it of the one before it all the same - the second console's file, killed "
      "in its turn - and its frame says recording is off and was not asked for",
      lambda: len(said20) == 1 and second in said20[0] and (ls20.get("prev") or {}).get("name") == second
      and ls20.get("on") is False and ls20.get("wanted") is False and ls20.get("fault") is None,
      lambda: "said %s; log_state %s" % (said20, json.dumps(ls20)))

# ══ 22  A REAL CONSOLE WHOSE SESSION LOG CANNOT BE OPENED WHEN IT STARTS ════════════════════════════════════════════
BLOCKED = ConsoleState(prefix="asv_test_log_survives_blocked_")
_blk = BLOCKED.path("logs")
with open(_blk, "w") as _f:
    _f.write("a file where the log folder should be")
PORT5 = free_port()
# ... and the recording BEFORE this one - cut short - is in the folder that is missing: it comes back with it
_away = BLOCKED.path("logs_away")
SYN5 = synthetic_cut_short(_away, PORT5)
out5 = tempfile.TemporaryFile(mode="w+")
p5 = start(PORT5, BLOCKED, out5)
s5 = {}
s5b = {}
try:
    s5 = up(PORT5)
    os.remove(_blk)                          # the folder is back now: the recorder's next try is seconds off
    try:
        os.rename(_away, _blk)
    except OSError:                          # the recorder made the folder in that instant: the file goes into it
        shutil.move(os.path.join(_away, SYN5), os.path.join(_blk, SYN5))
    _t5 = time.time()
    while time.time() - _t5 < 75.0:          # (the waits between tries have grown while the console was starting)
        try:
            s5b = api(PORT5, "/api/state")
        except Exception:                  # noqa: BLE001
            s5b = {}
        if (s5b.get("log_state") or {}).get("on"):
            break
        time.sleep(0.5)
    time.sleep(1.5)                          # a second of records after the gap
    try:
        s5b = api(PORT5, "/api/state")       # ... and the frame as it stands once the gap has closed
    except Exception:                      # noqa: BLE001
        pass
finally:
    p5.kill()
    p5.wait(timeout=15)
text5 = text_of(out5)
ls5 = s5.get("log_state") or {}
ls5b = s5b.get("log_state") or {}
_logs5 = [f for f in logs_in(BLOCKED.path("logs")) if f != SYN5]
recs5 = records_of(os.path.join(BLOCKED.path("logs"), _logs5[0])) if len(_logs5) == 1 else []
k5 = [r.get("kind") for r in recs5]
gap5 = ([r for r in recs5 if r.get("kind") == "log_gap"] or [{}])[0]
check("22. a console whose session log cannot be opened when it starts says so on its own window - NOT RECORDING YET - "
      "and serves all the same, its frame saying not on, wanted, and why",
      lambda: len([ln for ln in text5.splitlines() if "NOT RECORDING YET" in ln]) == 1 and ls5.get("on") is False
      and ls5.get("wanted") is True and isinstance(ls5.get("fault"), dict) and bool(ls5["fault"]["why"])
      and ls5["fault"]["held"] >= 2 and not path_in(BLOCKED.dir, ls5),
      lambda: "said %s; log_state %s" % ([ln[:90] for ln in text5.splitlines() if "NOT RECORDING" in ln], json.dumps(ls5)))
check("22b. ... and when the folder can be made the recording begins with the session's own start - the manifest, the "
      "hull, the plan, everything made meanwhile, each at its own time - then the gap's record, with no record before "
      "it to name; the frame says recording, one gap, nothing lost",
      lambda: ls5b.get("on") is True and ls5b.get("fault") is None and ls5b.get("gaps") == 1 and ls5b.get("lost") == 0
      and k5[0] == "session_start" and "manifest" in k5 and k5.count("log_gap") == 1
      and k5.index("manifest") < k5.index("log_gap") < len(k5) - 1 and gap5["last_t"] is None and gap5["lost"] == 0
      and gap5["held"] == k5.index("log_gap") and [r["t"] for r in recs5[:k5.index("log_gap") + 1]]
      == sorted(r["t"] for r in recs5[:k5.index("log_gap") + 1])
      and len([ln for ln in text5.splitlines() if "recording again" in ln]) == 1,
      lambda: "log_state %s; %d records, the first %s; gap %s" % (json.dumps(ls5b), len(k5), k5[:4], json.dumps(gap5)))

said22c = [ln for ln in text5.splitlines() if "ended without a close" in ln]
check("22c. ... and the recording BEFORE this one, which could not be looked for when the console started - its "
      "folder was the very thing missing - is asked for when the file opens: said on the window then, once, and on "
      "the frame for the page",
      lambda: "prev" not in ls5 and len(said22c) == 1 and SYN5 in said22c[0]
      and (ls5b.get("prev") or {}).get("name") == SYN5 and ls5b["prev"].get("run") == "running",
      lambda: "said %s; at startup %s; once open %s" % (said22c, json.dumps(ls5.get("prev")), json.dumps(ls5b.get("prev"))))

# ══ 24  A REAL CONSOLE WHOSE WINDOW IS CLOSED ══════════════════════════════════════════════════════════════════════
text6 = text7 = ""
if os.name == "nt":
    WIN = ConsoleState(prefix="asv_test_log_survives_window_")
    PORT6 = free_port()
    _out6 = WIN.path("window.txt")
    _flag6 = WIN.path("close_now")
    _si = subprocess.STARTUPINFO()
    _si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    _si.wShowWindow = 0                      # a console window of its own, NOT SHOWN: nothing flashes on the screen
    # ⚠ A CLOSED AIS BASE, as start() gives every console here
    hp6 = subprocess.Popen([sys.executable, os.path.join(HERE, "lib", "hidden_window.py"), _out6, _flag6,
                            sys.executable, "asv_console.py", "--sim", "--browser", "none", "--port", str(PORT6),
                            "--no-ais-service", "--ais", "http://127.0.0.1:1", *WIN.args()],
                           cwd=APP, creationflags=subprocess.CREATE_NEW_CONSOLE, startupinfo=_si)
    _PROCS.append(hp6)
    pid6 = None
    s6 = {}
    s7 = {}
    ended6 = freed6 = gone6 = False
    gone6_s = -1.0

    h6 = None                                # a HANDLE on the console's process, held from the moment its pid is known

    def proc_open(pid):
        """A handle on the process: to wait on it and, if it must be, to end it. ⚠ A PID ALONE names whatever process
        has it NOW - once the console is gone Windows may give its number to another, and a kill by number would end
        that one (the review: this cleanup sent `taskkill /PID` after the console had gone). A handle keeps the number
        from being given out. ⚠ NEVER os.kill(pid, 0): on Windows that ENDS the process it is asked about."""
        import ctypes
        k32 = ctypes.windll.kernel32
        k32.OpenProcess.restype = ctypes.c_void_p
        return k32.OpenProcess(0x00100000 | 0x0001, False, int(pid)) or None    # SYNCHRONIZE | PROCESS_TERMINATE

    def proc_gone(h):
        import ctypes
        return ctypes.windll.kernel32.WaitForSingleObject(ctypes.c_void_p(h), 0) == 0

    def proc_drop(h):
        """Ours, by its handle: ended if it is still up - the close did not do its work - and the handle let go."""
        import ctypes
        k32 = ctypes.windll.kernel32
        if not proc_gone(h):
            k32.TerminateProcess(ctypes.c_void_p(h), 1)
        k32.CloseHandle(ctypes.c_void_p(h))

    def _last6():
        names = logs_in(WIN.path("logs"))
        return (records_of(os.path.join(WIN.path("logs"), names[-1])) or [{}])[-1] if names else {}

    try:
        # its pid, and a handle on it, as soon as the helper has written it: the console is only starting then, so
        # the number is still its own - and it is ended in the `finally` below even if it never comes up
        until(lambda: os.path.getsize(_flag6 + ".pid") > 0, 20.0)
        try:
            with open(_flag6 + ".pid") as _f:
                pid6 = int(_f.read().split()[0])
        except (OSError, ValueError, IndexError):
            pid6 = None
        h6 = proc_open(pid6) if pid6 else None
        s6 = up(PORT6)
        time.sleep(1.5)
        with open(_flag6, "w"):
            pass                             # the helper closes the console's window now
        ended6 = until(lambda: _last6().get("kind") == "session_end", 20.0)
        _t_end6 = time.time()
        # ⚠ THE PROCESS, NOT THE PORT: the port is free the moment the server's socket closes, whatever the routine
        # Windows is waiting in does next - this measured the port, and a console that never told that routine passed
        gone6 = until(lambda: h6 is not None and proc_gone(h6), 15.0)
        gone6_s = time.time() - _t_end6
        freed6 = until(lambda: port_free(PORT6), 15.0)
    finally:
        if hp6.poll() is None:
            hp6.kill()
        if h6 is not None:                   # ours, by its HANDLE - gone already when the close did its work
            proc_drop(h6)
    _names6 = logs_in(WIN.path("logs"))
    recs6 = records_of(os.path.join(WIN.path("logs"), _names6[-1])) if _names6 else []
    try:
        with open(_out6) as _f:
            text6 = _f.read()
    except OSError:
        text6 = ""
    check("24. a console whose WINDOW IS CLOSED - how the launcher and the manual say to stop it - ends its session as "
          "Ctrl-C does: the summary, then a session end that says why, the last record in the file",
          lambda: (s6.get("log_state") or {}).get("on") is True and ended6 and freed6
          and [r.get("kind") for r in recs6[-2:]] == ["session_summary", "session_end"]
          and recs6[-1].get("reason") == "window closed",
          lambda: "up %s; ended %s; %d records, the last %s" % (bool(s6), ended6, len(recs6),
                                                               [(r.get("kind"), r.get("reason")) for r in recs6[-3:]]))
    check("24a. ... and the window is not held open once the session has ended: the console's own process is gone "
          "well inside the wait Windows' routine is bounded by (%.0f s)" % A.STOP_WAIT_S,
          lambda: ended6 and gone6 and freed6 and 0.0 <= gone6_s < 2.5,
          lambda: "process %s gone: %s, %.2f s after its session's end was seen; port free: %s" % (pid6, gone6, gone6_s, freed6))
    out7 = tempfile.TemporaryFile(mode="w+")
    p7 = start(PORT6, WIN, out7)
    try:
        s7 = up(PORT6)
    finally:
        p7.kill()
        p7.wait(timeout=15)
    text7 = text_of(out7)
    check("24b. ... and the console started after it says nothing of a recording cut short, on its window or on the "
          "frame: a notice raised after every ordinary stop is one nobody reads on the day it is true",
          lambda: (s7.get("log_state") or {}).get("on") is True and "prev" not in s7["log_state"]
          and "ended without a close" not in text7,
          lambda: "log_state %s; said %s" % (json.dumps(s7.get("log_state")),
                                             [ln for ln in text7.splitlines() if "ended without" in ln]))
else:
    check("24. (a console window being closed is Windows' own event: not driven on this system)", True)
check("24c. main tells the routine Windows is waiting in that its shutdown has ended - in a `finally`, with the "
      "Event it handed that routine. READ IN MAIN'S SOURCE, and it has to be: a console with nothing else holding "
      "its process is gone the moment main returns, told or not (24a passes either way - run with the line taken "
      "out, twice), so the telling shows only where a worker outlives main, as up to the routine's whole wait",
      lambda: re.search(r"\n\s+finally:\n\s+stopped\.set\(\)", _msrc15) is not None
      and re.search(r"\n\s+stopped = threading\.Event\(\)\n", _msrc15) is not None
      and re.search(r"console_stop_routine\(srv\.shutdown, stopped, ", _msrc15) is not None,
      lambda: "finally: stopped.set() %s; the Event made %s; handed to the routine %s"
      % tuple(bool(re.search(p, _msrc15)) for p in (r"finally:\s+stopped\.set\(\)", r"stopped = threading\.Event\(\)",
                                                   r"console_stop_routine\(srv\.shutdown, stopped, ")))

from server_log import exception_lines  # noqa: E402
tb = (exception_lines(text1) + exception_lines(text2) + exception_lines(text3) + exception_lines(text4)
      + exception_lines(text5) + exception_lines(text6) + exception_lines(text7))
check("21. no console logged an exception", not tb, ("%d line(s), first: %s" % (len(tb), tb[0][:120])) if tb else "")

print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails else ("\nall checks passed (%d)" % ran))
sys.stdout.flush()
_close_logs()
sys.exit(1 if fails else 0)
