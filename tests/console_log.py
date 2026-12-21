# -*- coding: utf-8 -*-
"""tests/console_log.py - what the console says on its window also goes to logs/console.log, each line with its time.

WHAT IT IS FOR. The console's notes and warnings were print()ed to its window and nowhere else: the recorder's own line
saying a recording had stopped, storage, the AIS notes, the startup block, a traceback. On the passage the plan of
2026-12-12 was made from, the one line that said the recording had stopped exists nowhere. And the traffic service's
log (logs/ais_service.log) had 5,636 lines and no time on any of them - every 'serving' line sat directly above a
'stopped', held in a buffer until a clean exit - so it could not say when anything happened, how many starts there
were, or why.

THE RULE NOW:
  * a TEE on sys.stdout and sys.stderr: the real stream is written FIRST and unchanged (and flushed when asked), then
    the text is gathered into whole lines per thread and queued; it never raises for the file and never touches it;
  * a WRITER THREAD appends a batch a second - open, write, close, no handle held between batches; a file that cannot
    be written keeps its lines (2,000 at most, the oldest dropped and counted) and writes them in order, with the
    count, once it can;
  * one header line per start; 'YYYY-MM-DD HH:MM:SS.mmm :PORT  text'; past CONSOLE_LOG_MAX_MB at start the file is
    rolled to console.log.1 - once;
  * put on in main() AFTER every one-shot exit (--set-password, --fetch-charts ...) and not at all under --no-log;
  * the last flush, from main's shutdown and from atexit, BOUNDED in time;
  * a worker process's output (the chart tile and grid workers) captured and printed through the tee after its name;
  * the traffic service and the GPS simulator say each line with its time, flushed, appended to the log's PATH (opened
    and closed for the line) when one is handed, a line that could not be written counted and said by the next.

DRIVEN: ConsoleLog and its tee in process, with an injected clock and opener, over BUFFERED real streams (a stand-in
with no buffer cannot tell a flush passed on from one dropped) (1-8), the last flush with no writer running too (6d);
child processes for the last flush at a death (6c) and for the one-shot exits (10); a real chart tile worker that dies
(11), a stand-in grid worker (11b) and both cut off at their timeout (11c); the traffic service's lines in process (12)
and as a real process given --log-file (13); three real consoles (9, 10b, 10c); the exact words, one fixed list (14).
ONE CHECK READS SOURCE, and says why: main's flush before it tells the window's routine it has ended (6e).

    python tests/console_log.py      # exit 0 = pass, 1 = fail   (stdlib only)
    ASV_APP=<a copy of the app> python tests/console_log.py      # a mutation run against a copy

PROVEN BY MUTATION: every check was run against a mutant of the code it guards, on a COPY of the app (ASV_APP), never
the source in place. The list and the results are in the handoff entry of this change (HANDOFF_ARCHIVE.md).
"""

import ast
import importlib.util
import inspect
import io
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-800:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    sys.stdout.flush()
    for p in globals().get("_PROCS") or []:
        try:
            p.kill()
            p.wait(timeout=5)              # it holds its window's file, in TMP, until it has gone
        except Exception:                  # noqa: BLE001
            pass
    if globals().get("out9") is not None:
        out9.close()
    # os._exit skips atexit, which is what removes a ConsoleState's folder: every folder made at module level is removed
    # here, after its console is killed (Windows will not remove a folder a live process holds) - state_dir.py 1b.
    if globals().get("TMP"):
        shutil.rmtree(TMP, ignore_errors=True)
    if globals().get("ONE") is not None:
        shutil.rmtree(ONE.dir, ignore_errors=True)
    if globals().get("LIVE") is not None:
        shutil.rmtree(LIVE.dir, ignore_errors=True)
    if globals().get("NOLOG") is not None:
        shutil.rmtree(NOLOG.dir, ignore_errors=True)
    if globals().get("BUSY") is not None:
        shutil.rmtree(BUSY.dir, ignore_errors=True)
    os._exit(1)


sys.excepthook = _crash_report

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.environ.get("ASV_APP") or os.path.join(HERE, ".."))     # ASV_APP: a copy, for a mutation run
sys.path.insert(0, APP)                     # ahead of tests/: the console's own currents.py, not the suite of that name
sys.path.insert(0, os.path.join(HERE, "lib"))
from console_state import ConsoleState  # noqa: E402
from server_log import exception_lines  # noqa: E402

_spec = importlib.util.spec_from_file_location("asv_console_console_log", os.path.join(APP, "asv_console.py"))
A = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(A)
TMP = tempfile.mkdtemp(prefix="asv_console_log_")
A.use_state_dir(TMP)                        # nothing this suite drives in process reaches the operator's own state
_PROCS = []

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


T0 = 1765600000.25                          # the injected clock's time
STAMP = time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(T0)) + ".250"
LINE_RE = re.compile(r"^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{3} :(\d+)  (.*)$")


def buffered():
    """A real stream with a buffer, as a console's own is: what it was given shows in .raw only once it is flushed."""
    raw = io.BytesIO()
    return io.TextIOWrapper(raw, encoding="utf-8", newline="\n", line_buffering=False), raw


def read(path):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return f.read()
    except OSError:
        return None


def folder(name):
    d = os.path.join(TMP, name)
    os.makedirs(d, exist_ok=True)
    return d


print("What the console says goes to logs/console.log, each line with its time:")

# ══ 1. both streams, byte for byte to the window, once each in the file with a time ═════════════════════════════════
d1 = folder("one")
cl1 = A.ConsoleLog(os.path.join(d1, "console.log"), 8791, clock=lambda: T0)
err1, raw_err1 = buffered()
out1, raw_out1 = buffered()
tee_err1, tee_out1 = A._ConsoleTee(err1, cl1), A._ConsoleTee(out1, cl1)
print("the recorder's line, said on stderr", file=tee_err1, flush=True)
print("Recording session to", "C:\\some\\where.jsonl", file=tee_out1, flush=True)
shown_err1, shown_out1 = raw_err1.getvalue(), raw_out1.getvalue()
closed1 = cl1.close(5.0)
file1 = read(os.path.join(d1, "console.log"))
want1 = ("%s :8791  the recorder's line, said on stderr\n%s :8791  Recording session to C:\\some\\where.jsonl\n"
         % (STAMP, STAMP))
check("1. a line printed to stderr and one to stdout reach the real streams BYTE FOR BYTE and at once - each a "
      "buffered stream, flushed because the print asked - and the file holds each ONCE with its time and the port in "
      "front",
      lambda: shown_err1 == b"the recorder's line, said on stderr\n"
      and shown_out1 == b"Recording session to C:\\some\\where.jsonl\n" and closed1 is True and file1 == want1,
      lambda: "window %r / %r; file %r" % (shown_err1, shown_out1, file1))
check("1b. the tee answers what a stream is asked - encoding, errors, isatty, fileno - as the real stream does",
      lambda: tee_out1.encoding == out1.encoding and tee_out1.errors == out1.errors and tee_out1.isatty() is False
      and A._ConsoleTee(sys.__stdout__, cl1).fileno() == sys.__stdout__.fileno()
      and A._ConsoleTee(None, cl1).encoding == "utf-8",
      lambda: "encoding %s errors %s" % (tee_out1.encoding, tee_out1.errors))

# ══ 2. two threads printing in pieces never share a line ═════════════════════════════════════════════════════════════
d2 = folder("two")
cl2 = A.ConsoleLog(os.path.join(d2, "console.log"), 8791, clock=lambda: T0)
real2, _ = buffered()
tee2 = A._ConsoleTee(real2, cl2)
a_began, b_done = threading.Event(), threading.Event()


def thread_a():
    tee2.write("A one, ")
    a_began.set()
    b_done.wait(5)
    tee2.write("A two")
    tee2.write("\n")


def thread_b():
    a_began.wait(5)
    tee2.write("B one, ")
    tee2.write("B two\n")
    b_done.set()


ths = [threading.Thread(target=thread_a), threading.Thread(target=thread_b)]
for th in ths:
    th.start()
for th in ths:
    th.join(10)
cl2.close(5.0)
lines2 = [m.group(2) for m in (LINE_RE.match(x) for x in (read(os.path.join(d2, "console.log")) or "").splitlines()) if m]
check("2. two threads writing their lines in pieces, the pieces interleaved, never share a line in the file",
      lambda: lines2 == ["B one, B two", "A one, A two"], lambda: lines2)

# ══ 3. the file refused: print is not held up and does not raise; the lines are kept, and land in order with a count ═
d3 = folder("three")
gate3 = {"ok": False, "tries": 0}


def opener3(path, *a, **k):
    if not gate3["ok"]:
        gate3["tries"] += 1
        time.sleep(0.4)                     # a drive that answers slowly, and then not at all
        raise OSError(13, "refused")
    return open(path, *a, **k)


cl3 = A.ConsoleLog(os.path.join(d3, "console.log"), 8791, clock=lambda: T0, opener=opener3, max_lines=5)
real3, _ = buffered()
tee3 = A._ConsoleTee(real3, cl3)
raised3 = None
t3 = time.perf_counter()
try:
    for i in range(1, 9):
        print("line %d" % i, file=tee3)
except Exception as e:                      # noqa: BLE001
    raised3 = e
took3 = time.perf_counter() - t3
first3 = cl3._write_some()                   # the writer's batch, against the refusing file
kept3 = [x[2] for x in cl3._q]
gate3["ok"] = True
second3 = cl3._write_some()
lines3 = [m.group(2) for m in (LINE_RE.match(x) for x in (read(os.path.join(d3, "console.log")) or "").splitlines()) if m]
check("3. THE FILE REFUSED: eight prints return at once (the file is never touched on the print's path) and nothing "
      "raises; the batch fails and the lines stay queued - the newest five, the bound - and, the file writable again, "
      "they land in order, after a line counting the three that were not kept",
      lambda: raised3 is None and took3 < 0.3 and gate3["tries"] == 1 and first3 is False
      and kept3 == ["line %d" % i for i in range(4, 9)] and second3 is True
      and lines3 == ["[console.log] 3 line(s) before this one were not kept: the file could not be written, and 5 at "
                     "most are held for it"] + ["line %d" % i for i in range(4, 9)]
      and cl3.dropped == 0 and cl3.dropped_total == 3 and not cl3._q,
      lambda: "raised %r; took %.3f s; tries %d; first %s, kept %s; second %s; file %s"
              % (raised3, took3, gate3["tries"], first3, kept3, second3, lines3))

# ══ 4. the queue stays bounded under a flood ═════════════════════════════════════════════════════════════════════════
cl4 = A.ConsoleLog(os.path.join(folder("four"), "console.log"), 8791, clock=lambda: T0,
                   opener=lambda *a, **k: (_ for _ in ()).throw(OSError(28, "full")), max_lines=100)
tee4 = A._ConsoleTee(None, cl4)
for i in range(10000):
    tee4.write("flood %d\n" % i)
cl4._write_some()
check("4. ten thousand lines against a file that cannot be written: the queue holds the newest 100 (its bound), the "
      "9,900 others counted as dropped",
      lambda: len(cl4._q) == 100 and cl4._q[0][2] == "flood 9900" and cl4._q[-1][2] == "flood 9999"
      and cl4.dropped == 9900,
      lambda: "queued %d, dropped %d" % (len(cl4._q), cl4.dropped))

# ══ 5. no handle held between batches ════════════════════════════════════════════════════════════════════════════════
d5 = folder("five")
p5 = os.path.join(d5, "console.log")
cl5 = A.ConsoleLog(p5, 8791, clock=lambda: T0)
tee5 = A._ConsoleTee(None, cl5)
print("before the move", file=tee5)
w5a = cl5._write_some()
moved5 = None
try:
    os.replace(p5, p5 + ".moved")           # Windows refuses to move a file that is held open
    moved5 = True
except OSError as e:
    moved5 = "refused: %s" % e
print("after the move", file=tee5)
w5b = cl5._write_some()
check("5. NO HANDLE IS HELD BETWEEN BATCHES: the file can be moved away between two of them, and the next batch "
      "opens console.log anew",
      lambda: w5a and moved5 is True and w5b and (read(p5 + ".moved") or "").endswith("  before the move\n")
      and (read(p5) or "").endswith("  after the move\n") and "before" not in (read(p5) or ""),
      lambda: "moved %s; now %r" % (moved5, read(p5)))

# ══ 6. the last flush: queued lines, a line not yet ended, the header first ══════════════════════════════════════════
d6 = folder("six")
cl6 = A.ConsoleLog(os.path.join(d6, "console.log"), 8791, clock=lambda: T0, batch_s=60.0)
tee6 = A._ConsoleTee(None, cl6)
cl6.start("==== a header")
print("a whole line", file=tee6)
tee6.write("a line the print never ended")
done6 = cl6.close(5.0)
lines6 = [m.group(2) for m in (LINE_RE.match(x) for x in (read(os.path.join(d6, "console.log")) or "").splitlines()) if m]
check("6. THE LAST FLUSH writes what is queued, and a line not yet ended, behind the start's header - the writer's own "
      "cadence (a minute here) never came",
      lambda: done6 is True and lines6 == ["==== a header", "a whole line", "a line the print never ended"],
      lambda: "done %s; file %s" % (done6, lines6))

# 6b. ... bounded: a drive whose open does not answer
hang6 = threading.Event()


def opener6b(*a, **k):
    hang6.wait(4.0)                         # an open that does not answer (released below, so the suite ends clean)
    raise OSError(5, "no answer")


cl6b = A.ConsoleLog(os.path.join(folder("six_b"), "console.log"), 8791, clock=lambda: T0, opener=opener6b,
                    batch_s=60.0)
cl6b.start("==== a header")
print("into a drive that does not answer", file=A._ConsoleTee(None, cl6b))
t6b = time.perf_counter()
done6b = cl6b.close(0.3)
took6b = time.perf_counter() - t6b
hang6.set()
check("6b. ... and BOUNDED: the last flush into a drive whose open does not answer gives up at its bound and says it "
      "did not finish - a shutdown is never hung on the dead drive the file is for",
      lambda: done6b is False and took6b < 1.0, lambda: "done %s after %.2f s" % (done6b, took6b))

# 6c. ... from atexit, in a process that dies of a traceback
d6c = folder("six_c")
CHILD6 = (
    "import importlib.util, os, sys\n"
    "spec = importlib.util.spec_from_file_location('asv_console_cl6c', os.path.join(sys.argv[1], 'asv_console.py'))\n"
    "A = importlib.util.module_from_spec(spec); spec.loader.exec_module(A)\n"
    "A.use_state_dir(sys.argv[2])\n"
    "A.console_log_install(sys.argv[3], 4242)\n"
    "A.CONSOLE_LOG._batch_s = 60.0     # the writer's own cadence never comes: only the last flush can write\n"
    "A.console_log_start(4242, 'six-c')\n"
    "print('a line before the fault')\n"
    "raise RuntimeError('the stand-in main died')\n")
r6c = subprocess.run([sys.executable, "-B", "-c", CHILD6, APP, folder("six_c_state"), d6c], cwd=APP,
                     capture_output=True, timeout=180)
f6c = read(os.path.join(d6c, "console.log")) or ""
lines6c = [m.group(2) for m in (LINE_RE.match(x) for x in f6c.splitlines()) if m]
check("6c. ... and a console that dies of a traceback: the traceback, printed after main, is in the file - written by "
      "the flush at exit, behind the header naming the process - and on its window with no time",
      lambda: r6c.returncode == 1 and lines6c and lines6c[0].startswith("==== the console started: pid ")
      and ", port 4242, session six-c, build " in lines6c[0] and "a line before the fault" in lines6c
      and "Traceback (most recent call last):" in lines6c and "RuntimeError: the stand-in main died" in lines6c
      and b"Traceback (most recent call last):" in r6c.stderr and not re.search(rb"\d\d:\d\d:\d\d\.\d{3}", r6c.stderr),
      lambda: "exit %s; file %s; window %r" % (r6c.returncode, lines6c[:8], r6c.stderr[-300:]))

# 6d. ... and with no writer running: a console that died before its writer started, whose drive does not answer, and
# one whose writer cannot be started at all (Python 3.12 refuses a thread at exit), its write lock held
hang6d = threading.Event()


def opener6d(*a, **k):
    hang6d.wait(4.0)
    raise OSError(5, "no answer")


cl6d = A.ConsoleLog(os.path.join(folder("six_d"), "console.log"), 8791, clock=lambda: T0, opener=opener6d, batch_s=60.0)
print("no writer was ever started", file=A._ConsoleTee(None, cl6d))
t6d = time.perf_counter()
done6d = cl6d.close(0.3)
took6d = time.perf_counter() - t6d
hang6d.set()
p6e = os.path.join(folder("six_e"), "console.log")
cl6e = A.ConsoleLog(p6e, 8791, clock=lambda: T0, batch_s=60.0)


def _no_thread(header=None):
    raise RuntimeError("can't create new thread at interpreter shutdown")


cl6e.start = _no_thread
print("written by the last flush itself", file=A._ConsoleTee(None, cl6e))
held6e, free6e = threading.Event(), threading.Event()


def _hold6e():
    with cl6e._wlock:
        held6e.set()
        free6e.wait(3.0)


th6e = threading.Thread(target=_hold6e, daemon=True)
th6e.start()
held6e.wait(5)
t6e = time.perf_counter()
done6e = cl6e.close(0.3)
took6e = time.perf_counter() - t6e
free6e.set()
th6e.join(5)
again6e = cl6e.close(0.3)
lines6e = [m.group(2) for m in (LINE_RE.match(x) for x in (read(p6e) or "").splitlines()) if m]
check("6d. ... and with no writer running: a console that died before its writer started has it started by the last "
      "flush, which still gives up at its bound on a drive that does not answer; where no writer can be started, the "
      "flush writes the lines itself - and waits for a write lock another holds no longer than its bound either",
      lambda: done6d is False and took6d < 1.0 and done6e is False and took6e < 1.0 and again6e is True
      and lines6e == ["written by the last flush itself"],
      lambda: "never started: done %s after %.2f s; no thread: held %s after %.2f s, then %s, file %s"
              % (done6d, took6d, done6e, took6e, again6e, lines6e))

# 6e. READ IN MAIN'S SOURCE, and it has to be: when the console's window is closed Windows ends the process the moment
# the routine it waits in returns, and atexit does not run then - so the last flush in main's shutdown, BEFORE the event
# that routine waits on is set, is the only one that path gets. Showing it needs a console in a window of its own,
# closed (tests/log_survives.py 24), and a line printed in the last second of its shutdown, which nothing guarantees.
_msrc6e = inspect.getsource(A.main)
_at6e = [_msrc6e.find(x) for x in ("LOG.close()\n", "console_log_close()", "stopped.set()")]
check("6e. main's shutdown flushes logs/console.log after the recorder's close and before it tells the routine Windows "
      "waits in that the session has ended",
      lambda: -1 not in _at6e and _at6e[0] < _at6e[1] < _at6e[2]
      and re.search(r"\n\s+finally:\n\s+stopped\.set\(\)", _msrc6e) is not None,
      lambda: "positions %s" % _at6e)

# ══ 7. rolled over at start past the bound - once ════════════════════════════════════════════════════════════════════
d7 = folder("seven")
p7 = os.path.join(d7, "console.log")
with open(p7, "wb") as f:
    f.write(b"x" * (A.CONSOLE_LOG_MAX_MB * 1024 * 1024 + 1))
saved7 = (sys.stdout, sys.stderr, A.CONSOLE_LOG)
try:
    cl7 = A.console_log_install(d7, 8791)
    sys.stdout, sys.stderr = saved7[0], saved7[1]
    rolled7 = os.path.getsize(p7 + ".1") if os.path.exists(p7 + ".1") else None
    left7 = os.path.exists(p7)
    with open(p7, "w", encoding="utf-8") as f:
        f.write("a small file from the start before\n")
    cl7b = A.console_log_install(d7, 8791)
    sys.stdout, sys.stderr = saved7[0], saved7[1]
    second7 = (read(p7), os.path.getsize(p7 + ".1") if os.path.exists(p7 + ".1") else None)
finally:
    sys.stdout, sys.stderr, A.CONSOLE_LOG = saved7
check("7. a console.log past CONSOLE_LOG_MAX_MB at start is renamed console.log.1; at the next start, under the bound, "
      "it is kept and appended to - rolled over once, not at every start",
      lambda: cl7 is not None and rolled7 == A.CONSOLE_LOG_MAX_MB * 1024 * 1024 + 1 and left7 is False
      and second7 == ("a small file from the start before\n", rolled7),
      lambda: "rolled %s, left %s; next start %r" % (rolled7, left7, second7))

# ══ 8. the real stream closed, or none: the file copy still lands ════════════════════════════════════════════════════
d8 = folder("eight")
cl8 = A.ConsoleLog(os.path.join(d8, "console.log"), 8791, clock=lambda: T0)
closed8, _ = buffered()
closed8.close()
raised8 = None
try:
    print("to a window that has gone", file=A._ConsoleTee(closed8, cl8), flush=True)
except ValueError as e:
    raised8 = e
none8 = A._ConsoleTee(None, cl8)
n8 = none8.write("to no window at all\n")
none8.flush()
cl8.close(5.0)
lines8 = [m.group(2) for m in (LINE_RE.match(x) for x in (read(os.path.join(d8, "console.log")) or "").splitlines()) if m]
check("8. a window that has gone raises as it always did, and the line still reaches the file; with no window at all "
      "(no stream) the print returns and the line reaches the file",
      lambda: raised8 is not None and n8 == len("to no window at all\n")
      and lines8 == ["to a window that has gone", "to no window at all"],
      lambda: "raised %r; file %s" % (raised8, lines8))

# ══ 11. a worker process's output reaches the file ═══════════════════════════════════════════════════════════════════
A.ENC_DIR = folder("enc")
bad11 = os.path.join(TMP, "fake_tile.json")
with open(bad11, "w", encoding="utf-8") as f:
    f.write("not json")                     # the worker's json.load raises: a real traceback, on a real child's stderr
cl11 = A.ConsoleLog(os.path.join(folder("eleven"), "console.log"), 8791, clock=lambda: T0)
real11, raw11 = buffered()
saved11 = sys.stderr
os.environ["ASV_ENC_TILE_FAKE"] = bad11
try:
    sys.stderr = A._ConsoleTee(real11, cl11)
    got11 = A._enc_tile_build_child([-70.75, 43.0, -70.5, 43.25])
finally:
    sys.stderr = saved11
    os.environ.pop("ASV_ENC_TILE_FAKE", None)
said11 = [x[2] for x in cl11._q]
check("11. A WORKER PROCESS'S OUTPUT (the chart tile worker, dying of a traceback) is captured and said through the "
      "console's own streams after the worker's name - so it reaches the file - beside the parent's own note",
      lambda: (got11.get("note") or "").startswith("the chart reader failed (exit ")
      and "[chart tile worker] Traceback (most recent call last):" in said11
      and any(s.startswith("[chart tile worker] ") and "JSONDecodeError" in s for s in said11)
      and b"[chart tile worker] Traceback" in raw11.getvalue(),
      lambda: "note %r; said %s" % (got11.get("note"), said11[:4]))

# 11b. ... the grid worker too (a stand-in child: what it was asked to capture, and what it said)
seen11b = {}
_run11b = A.subprocess.run


def run11b(cmd, **kw):
    seen11b.update(kw)
    return A.subprocess.CompletedProcess(cmd, 4, stdout=b"a grid worker's last words\r\n\r\n  \r\nValueError: no grid\r\n")


cl11b = A.ConsoleLog(os.path.join(folder("eleven_b"), "console.log"), 8791, clock=lambda: T0)
saved11b = (sys.stderr, A._grid_of_tile, A._read_tile_head, A._tile_not_current, A._grid_read)
try:
    A.subprocess.run = run11b
    A._grid_of_tile = lambda t, g: None
    A._read_tile_head = lambda p: {"tile": [0, 0, 1, 1]}
    A._tile_not_current = lambda h: None
    A._grid_read = lambda p: None
    sys.stderr = A._ConsoleTee(None, cl11b)
    got11b = A._grid_make([-70.75, 43.0, -70.5, 43.25], "k")
finally:
    A.subprocess.run = _run11b
    sys.stderr, A._grid_of_tile, A._read_tile_head, A._tile_not_current, A._grid_read = saved11b
said11b = [x[2] for x in cl11b._q]
check("11b. ... and the chart grid worker's: its output is asked for through a pipe, the two streams as one, unbuffered "
      "(a worker killed at its timeout keeps what it said), and each line it said is printed after its name - a blank "
      "line not",
      lambda: seen11b.get("stdout") == subprocess.PIPE and seen11b.get("stderr") == subprocess.STDOUT
      and (seen11b.get("env") or {}).get("PYTHONUNBUFFERED") == "1"
      and said11b == ["[chart grid worker] a grid worker's last words", "[chart grid worker] ValueError: no grid"]
      and got11b[0] is None,
      lambda: "asked %s; said %s; got %s" % ({k: seen11b.get(k) for k in ("stdout", "stderr")}, said11b, got11b))

# 11c. ... and a worker cut off at its timeout: what it had said is said all the same, for both workers
def run11c(cmd, **kw):
    raise subprocess.TimeoutExpired(cmd, 1, output=b"a worker cut off at its timeout\n")


cl11c = A.ConsoleLog(os.path.join(folder("eleven_c"), "console.log"), 8791, clock=lambda: T0)
saved11c = (sys.stderr, A._grid_of_tile, A._read_tile_head, A._tile_not_current, A._grid_read)
try:
    A.subprocess.run = run11c
    A._grid_of_tile = lambda t, g: None
    A._read_tile_head = lambda p: {"tile": [0, 0, 1, 1]}
    A._tile_not_current = lambda h: None
    A._grid_read = lambda p: None
    sys.stderr = A._ConsoleTee(None, cl11c)
    tile11c = A._enc_tile_build_child([-70.75, 43.0, -70.5, 43.25])
    grid11c = A._grid_make([-70.75, 43.0, -70.5, 43.25], "k")
finally:
    A.subprocess.run = _run11b
    sys.stderr, A._grid_of_tile, A._read_tile_head, A._tile_not_current, A._grid_read = saved11c
said11c = [x[2] for x in cl11c._q]
check("11c. ... and a worker cut off at its timeout has what it had said printed after its name all the same - the tile "
      "worker and the grid worker",
      lambda: said11c == ["[chart tile worker] a worker cut off at its timeout",
                          "[chart grid worker] a worker cut off at its timeout"]
      and "ran past" in (tile11c.get("note") or "") and grid11c[0] is None,
      lambda: "said %s; tile %r; grid %s" % (said11c, tile11c.get("note"), grid11c))

# ══ 12. the traffic service's lines: a log made unwritable, and writable again, says how many it lost ═══════════════
_sa = importlib.util.spec_from_file_location("ais_service_console_log", os.path.join(APP, "ais_service.py"))
S = importlib.util.module_from_spec(_sa)
_sa.loader.exec_module(S)
gone12 = os.path.join(TMP, "gone_for_now")
S.LOG_FILE = os.path.join(gone12, "ais_service.log")
for i in range(3):
    S._say("[ais] a line into a folder that is not there (%d)" % i)
lost12 = S._say_lost
os.makedirs(gone12)
S._say("[ais] serving again")
S.LOG_FILE = None
f12 = (read(os.path.join(gone12, "ais_service.log")) or "").splitlines()
TS = r"\d{4}-\d\d-\d\d \d\d:\d\d:\d\d "
check("12. THE TRAFFIC SERVICE'S LOG GONE AND BACK: three lines that could not be written are counted, never raised; "
      "the first that lands says how many were lost, each line with its time",
      lambda: lost12 == 3 and len(f12) == 2
      and re.match("^" + TS + r"\[log\] 3 line\(s\) before this one could not be written to this log$", f12[0])
      and re.match("^" + TS + r"\[ais\] serving again$", f12[1]) and S._say_lost == 0,
      lambda: "lost %s; file %s" % (lost12, f12))

# ══ 13. the traffic service as a process, handed --log-file ══════════════════════════════════════════════════════════
d13 = folder("thirteen")
log13 = os.path.join(d13, "ais_service.log")
_u13 = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
_u13.bind(("127.0.0.1", 0))
udp13 = _u13.getsockname()[1]
_u13.close()
# a feed that needs no network (a UDP port of this PC's own, which nothing sends to), then an address the service
# cannot listen on: the fault it does not catch
r13 = subprocess.run([sys.executable, "-B", os.path.join(APP, "ais_service.py"), "--source", "nmea", "--nmea",
                      "udp:127.0.0.1:%d" % udp13, "--host", "256.256.256.256", "--port", "1", "--log-file", log13],
                     cwd=d13, capture_output=True, timeout=60)
f13 = (read(log13) or "").splitlines()
check("13. THE SERVICE HANDED ITS LOG'S PATH writes there and to no window: what it says, and the traceback of a "
      "fault it did not catch (an address it cannot listen on), each line with its time - through the path, never the "
      "handle a parent passed it",
      lambda: r13.returncode != 0 and not r13.stdout.strip() and not r13.stderr.strip() and f13
      and all(re.match("^" + TS, x) for x in f13)
      and any(re.match("^" + TS + r"Traceback \(most recent call last\):$", x) for x in f13)
      and any(re.match("^" + TS + r"(socket\.gaierror|OSError|UnicodeError)", x) for x in f13),
      lambda: "exit %s; window %r %r; file %s" % (r13.returncode, r13.stdout[-200:], r13.stderr[-200:], f13[-6:]))

# ══ 14. the words, one fixed list ════════════════════════════════════════════════════════════════════════════════════
WORDS = {
    "asv_console.py": [
        "==== the console started: pid %d, port %s, session %s, build %s%s",
        "[console.log] %d line(s) before this one were not kept: the file could not be written, and %d at most are held "
        "for it",
        "[%s] %s", "chart tile worker", "chart grid worker",
        # (the heartbeat after the box since 2026-12-21: tests/ais_restart.py 10b, 17)
        "%s [console] starting the AIS service (%s): console pid %d, port %d, box %s, heartbeat %s\n", "no reason given",
        "the first start", "the operating area moved", "a restart after it exited (code %s)",
        "a restart after it hung: %s",
        "disable the session recorder (logs/*.jsonl for future playback) and logs/console.log, the file that keeps "
        "what this window says",
    ],
    "ais_service.py": [
        "%s[log] %d line(s) before this one could not be written to this log\n", "%Y-%m-%d %H:%M:%S ",
        "append this service's lines to PATH, each with its time - the file opened and closed for each line, so a "
        "handle a sleep killed cannot leave the log dead. Without it, the lines go to the window, each with its time",
    ],
    "gps_sim.py": [
        "%s[log] %d line(s) before this one could not be written to this log\n", "%Y-%m-%d %H:%M:%S ",
        "append the stream and this program's lines to PATH, opened and closed for each write (the lines each with its "
        "time), instead of the window",
    ],
}


def constants(path):
    with open(path, encoding="utf-8") as f:
        tree = ast.parse(f.read())
    return {n.value for n in ast.walk(tree) if isinstance(n, ast.Constant) and isinstance(n.value, str)}


missing14 = {}
for fn, words in WORDS.items():
    have = constants(os.path.join(APP, fn))
    gone = [w for w in words if w not in have]
    if gone:
        missing14[fn] = gone
check("14. THE WORDS: every new line the console, the traffic service and the GPS simulator say - and the new help "
      "texts - exactly as this fixed list has them (a word changed fails here)",
      lambda: not missing14, lambda: json.dumps(missing14)[:600])

# ══ 9-10. REAL CONSOLES ══════════════════════════════════════════════════════════════════════════════════════════════


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def start(port, state, out, *more):
    # ⚠ A CLOSED AIS BASE (see tests/log_quiet.py): left at the default a recording console polls the operator's own
    # AIS service whenever their console is up.
    p = subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none", "--port", str(port),
                          "--no-ais-service", "--ais", "http://127.0.0.1:1", *more, *state.args()],
                         cwd=APP, stdout=out, stderr=subprocess.STDOUT)
    _PROCS.append(p)
    return p


def up(port, limit=90.0):
    t0 = time.time()
    while time.time() - t0 < limit:
        try:
            with urllib.request.urlopen("http://127.0.0.1:%d/api/state" % port, timeout=5) as r:
                s = json.loads(r.read().decode())
            if (s.get("status") or {}).get("lat_deg") is not None:
                return s
        except Exception:                  # noqa: BLE001 - not serving yet
            pass
        time.sleep(0.4)
    return {}


def file_lines(path):
    return [(int(m.group(1)), m.group(2)) for m in (LINE_RE.match(x) for x in (read(path) or "").splitlines()) if m]


def only_the_head(window, said):
    """Every line of `window` is in the file but the few at its head. (What is printed before the tee goes on - the state
    folder's line, a vessel file's note - is the window's alone: the tee waits for the one-shot exits, and the state
    folder is settled before them.)"""
    pre = [w for w in window if w not in said]
    return (bool(window) and pre == window[:len(pre)] and len(pre) <= 3
            and all(w.startswith(("[state] ", "[vessel] ")) for w in pre))


# 10. the one-shot runs make no file
ONE = ConsoleState(prefix="asv_test_console_log_oneshot_")
r10a = subprocess.run([sys.executable, "asv_console.py", "--set-password", *ONE.args()], cwd=APP, input=b"\n",
                      capture_output=True, timeout=180)
r10b = subprocess.run([sys.executable, "asv_console.py", "--fetch-charts", "not,a,place", *ONE.args()], cwd=APP,
                      capture_output=True, timeout=180)
check("10. THE ONE-SHOT RUNS MAKE NO FILE: --set-password (refused: an empty password) and --fetch-charts (refused: "
      "not a position) each say their line and exit, and the state folder has no logs/console.log",
      lambda: r10a.returncode == 1 and b"a password of" in r10a.stderr and b"usage: --fetch-charts" in r10b.stdout
      and not os.path.exists(ONE.path("logs", "console.log")),
      lambda: "set-password exit %s %r; fetch-charts exit %s %r; console.log %s"
              % (r10a.returncode, r10a.stderr[-120:], r10b.returncode, r10b.stdout[-120:],
                 os.path.exists(ONE.path("logs", "console.log"))))

LIVE = ConsoleState(prefix="asv_test_console_log_live_")
PORT = free_port()
# a named file, opened again to be read: the console's stdout is this handle, its place in the file with it, and a
# seek here would move where the console writes next
WINDOW9 = os.path.join(TMP, "window9.txt")
out9 = open(WINDOW9, "w", encoding="utf-8")
p9 = start(PORT, LIVE, out9)
s9 = {}
window9, said9, waited9 = [], [], None
NOLOG = ConsoleState(prefix="asv_test_console_log_nolog_")
BUSY = ConsoleState(prefix="asv_test_console_log_busy_")
r10b2 = r10c = None
try:
    s9 = up(PORT)
    # 10b-10c: two more consoles on the port this one holds: neither ever serves
    r10b2 = subprocess.run([sys.executable, "asv_console.py", "--sim", "--browser", "none", "--port", str(PORT),
                            "--no-ais-service", "--ais", "http://127.0.0.1:1", "--no-log", *NOLOG.args()],
                           cwd=APP, capture_output=True, timeout=180)
    r10c = subprocess.run([sys.executable, "asv_console.py", "--sim", "--browser", "none", "--port", str(PORT),
                           "--no-ais-service", "--ais", "http://127.0.0.1:1", *BUSY.args()],
                          cwd=APP, capture_output=True, timeout=180)
    # ⚠ THE WINDOW AS IT STANDS NOW, AND THE WAIT IS FOR ITS LINES. This slept 2.5 s, killed the console and compared
    # the WHOLE window with the file: a line said in the last second before the kill is one the batches had not had
    # their turn at - what a hard kill may lose, by design - and it failed the check (it stopped a commit,
    # 2026-12-14). What the window holds at this moment must reach the file; what it says after is not asked about.
    with open(WINDOW9, "r", encoding="utf-8", errors="replace") as f:
        text9 = f.read()
    text9 = text9[:text9.rfind("\n") + 1]   # (a line still being written is not one it has said)
    window9 = [x for x in text9.splitlines() if x.strip()]
    t9 = time.monotonic()
    while time.monotonic() - t9 < 20.0:     # a batch a second; the limit is a busy PC's
        said9 = [s for _, s in file_lines(LIVE.path("logs", "console.log"))]
        if only_the_head(window9, said9):
            waited9 = time.monotonic() - t9
            break
        time.sleep(0.1)
finally:
    p9.kill()                               # a hard kill: no last flush - what the file holds is what the batches wrote
    p9.wait(timeout=15)
    out9.close()
f9 = file_lines(LIVE.path("logs", "console.log"))
said9 = [s for _, s in f9]
pre9 = [w for w in window9 if w not in said9]
check("9. A REAL CONSOLE: logs/console.log holds the header naming this start - its pid, port and session - and the "
      "startup block, each line with its time and the port; every line of its window is in the file but the few at its "
      "head printed before the tee goes on (the state folder's, a vessel file's note), written by the batches - a second "
      "apart, what a hard kill can lose - with no last flush; the window's own text carries no time, and neither shows "
      "an exception",
      lambda: s9 and said9 and said9[0].startswith("==== the console started: pid %d, port %d, session " % (p9.pid, PORT))
      and all(port == PORT for port, _ in f9)
      and "ASV Simulator Console serving at http://localhost:%d/" % PORT in said9
      and any(s.startswith("  Recording session to ") for s in said9)
      and waited9 is not None and only_the_head(window9, said9) and A.CONSOLE_LOG_BATCH_S <= 1.0
      and not any(LINE_RE.match(w) or re.match(r"^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d", w) for w in window9)
      and exception_lines(text9) == [] and exception_lines("\n".join(said9)) == [],
      lambda: "up %s; its %d window lines %s; not in the file %s; file %s; exceptions %s"
              % (bool(s9), len(window9), "in the file after %.1f s" % waited9 if waited9 is not None
                 else "NOT all in the file in 20 s", pre9[:4], said9[:4], exception_lines(text9)))
f10c = file_lines(BUSY.path("logs", "console.log"))
check("10b. --no-log means no log of any kind: a console told not to record, stopped at a port in use, leaves no "
      "logs/console.log",
      lambda: r10b2 is not None and r10b2.returncode == 2 and b"is in use" in r10b2.stderr
      and not os.path.exists(NOLOG.path("logs", "console.log")),
      lambda: "exit %s %r; console.log %s" % (r10b2 and r10b2.returncode, r10b2 and r10b2.stderr[-150:],
                                              os.path.exists(NOLOG.path("logs", "console.log"))))
check("10c. ... and one that does record, stopped there, has its last words in its console.log - written by the flush "
      "at exit, behind its header",
      lambda: r10c is not None and r10c.returncode == 2 and f10c
      and f10c[0][1].startswith("==== the console started: pid ")
      and any("ASV Console: port %d on 127.0.0.1 is in use" % PORT in s for _, s in f10c),
      lambda: "exit %s; file %s" % (r10c and r10c.returncode, [s for _, s in f10c][-3:]))

shutil.rmtree(TMP, ignore_errors=True)
print("\n" + ("%d CHECK(S) FAILED (%d ran)" % (fails, ran) if fails else "all checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
