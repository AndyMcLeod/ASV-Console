#!/usr/bin/env python3
"""tests/build_look.py - the console's own files are looked at off the state frame, and a loop that stands still says where.

WHAT WAS WRONG. The console fingerprints its own program files (BuildWatch) so that the page can say when the page and
the program are different versions. The look at the files was made by whichever thread was building a state frame: the
4 Hz loop's, nearly always, and under one lock that every frame took. On a drive that stopped answering, that one look
held the loop, every frame and the answer to every command - a Stop among them - until the drive answered or gave
up: passes of 5.2 s, 9.3 s and 10.0 s in three recordings. And when the drive then refused, every file read as
missing, which is a fingerprint too, so the frame said the version on disk had changed and the page said RESTART
CONSOLE of a program that had not. Nothing recorded where the loop had stood.

WHAT THIS SUITE HOLDS
  A REAL CONSOLE over a stand-in program folder, behind a drive the suite takes away (tests/lib/held_drive_console.py
  runs it and measures; the same helper measures a console from before the fix, which is how 2-3 and 5 were shown to
  fail there):
  1       it comes up: the version it runs, the version on disk and the page's agree; the frame carries build_unread;
          the two watches have threads of their own
  2-2e    THE DRIVE HELD for 7 s: the loop goes on at 4 Hz; a Stop and the state are answered at once; the loop's own
          thread never goes to the program's drive at all; the page is served within its short wait, stamped with the
          last fingerprint read; and the held look is said afterwards, once
  3-3c    THE DRIVE REFUSING: the frame's version on disk never leaves the true one; the frame says the files cannot
          be read, in the system's words and without a path; it is recorded once however many looks fail, and once
          more when the files are read again
  4-4b    A REAL CHANGE STILL SHOWS: in the frame with no page asked (the watch's own thread), and on a page asked the
          moment after a change (the request's own look)
  5-5c    THE LOOP MADE TO STAND STILL: said while the pass is still in flight, with the call it stands in and the
          calls that led there; its end said after, with how long it took; all five lines on the console's window
  THE BUILD WATCH over a drive the suite holds, in this process:
  6       current() and unread() answer from memory while a look is held by the drive: no call to the drive, no wait
  7-7b    the program's folder is asked for before the files are looked at and again after: a drive gone throughout,
          back part way through a look, or gone part way through one, has not been read; a file's contents are read
          only when its size or time has changed
  8       a refusal that is not "this file is not there" means not read - a file another program holds, a read the
          drive fails, a folder of modules that cannot be listed; a file or a folder of modules that really is gone
          is a version
  9       a caller that gives a wait is answered with the last fingerprint once it runs out, having asked the drive
          for nothing
  10-10d  said once for each time the files go out of reach, and once when they are read again; a slow look is
          said; the first look stands as it reads and says nothing; a line is said with the look's lock let go and
          after its record; a window that has gone or a recorder that takes nothing ends no look, and the watch's
          thread goes on after a look that went wrong
  THE LOOP WATCH with a clock the suite steps:
  11-11d  a pass seen in flight by five looks is a stall, said once; its end is said once, when it ends, also
          where the looks came a little early, and where the watch was held at the window while the loop ran on; the
          loop's own two calls, load_tick and load_work, begin and end a pass on the console's watch
  12      a stall is counted in looks, never read off a clock: a PC asleep in the middle of a pass is not a stall, nor
          are passes that follow each other
  13-13b  a pass is ended by the thread that began it and no other, and a pass whose thread has ended is not a stall;
          a pass the loop leaves without ending it ends as the same thread's next pass begins
  14-14b  where: the innermost call first, LOOP_WHERE_MAX calls at most, no folder named; a stall is still said
          when the threads' frames cannot be read; no place is named for a pass that ended as it was looked at; a
          window that has gone or a recorder that takes nothing ends no look, and the watch's thread goes on after a
          look that went wrong
  15-17   the lines an operator reads, the five records' keys and the seven measures, each as one exact list

    python tests/build_look.py     # exit 0 = pass, 1 = fail   (stdlib only; about a minute)
    ASV_APP=<a copy of the app> python tests/build_look.py      # a mutation run against a copy

PROVEN BY MUTATION - 70 single changes to asv_console.py, each RUN in a sidecar copy of the app with the unchanged copy run
first; 70/70 caught, none by a crash. Each change, and the checks that caught it (build_id.py's where it was run too):
  * the frame makes the look itself, as it used to                                 -> 2, 2b, 2c, 2e, 5c
  * current() waits for the look in flight                                         -> 2, 2b, 2e, 5c, 6
  * unread() waits for the look in flight                                          -> 2, 2b, 2e, 5c, 6
  * the watch's own thread is never started                                        -> 1, 2c, 2d, 3b, 3c, 4, 5c, 16
  * the frame carries no build_unread                                              -> 1, 3b
  * the frame's version on disk is the version at start                            -> 4, 4b; build_id.py 3, 4, 5
  * the page is stamped from memory, no look of its own                            -> 4b
  * the page's look waits for a look in flight without limit                       -> 2d
  * the folder is asked for before the files only                                  -> 7
  * the folder is asked for after the files only                                   -> 7
  * a file's refusal is not counted                                                -> 8
  * a look that did not read the program keeps what it computed all the same       -> 7, 8
  * the first look may be unread too                                               -> 10b
  * a size and time the drive refuses counts as a missing file                     -> 8
  * contents the drive refuses count as a missing file                             -> 8
  * a file that is not there is a refusal                                          -> 2e, 3b, 3c, 4, 4b, 5c, 7, 7b, 8, 10, 15, 16
  * a file where a folder should be is a refusal                                   -> 8
  * FileNotFoundError is a refusal                                                 -> 2e, 3b, 3c, 4, 4b, 5c, 7, 7b, 8, 10, 15, 16
  * every refusal counts as a missing file                                         -> 8
  * a folder of modules that cannot be listed is passed over                       -> 8
  * a folder of modules that is not there is a refusal                             -> 8
  * the why is the error as Python words it, path and all                          -> 3b, 3c, 5c, 7, 8, 10, 15
  * the why is not cut                                                             -> 8
  * a caller's wait is not kept to                                                 -> 2d, 9
  * looks are made side by side                                                    -> 2d, 2e, 5c, 9
  * build_unread at every look that fails                                          -> 3c, 5c, 10, 15
  * build_read is not said                                                         -> 3c, 5c, 8, 10, 15, 16
  * unread is never cleared                                                        -> 3b, 3c, 5c, 7, 8, 10, 15
  * a slow first look is said                                                      -> 10b
  * a slow look always says it read                                                -> 10
  * a look's seconds are not taken                                                 -> 2e, 5c, 10, 15, 16
  * every look is said to be slow                                                  -> 2e, 3c, 5c, 8, 10, 10d, 15
  * a line is said with the look's lock held                                       -> 10c
  * the build watch's thread ends at a look that goes wrong                        -> 10d
  * the build watch says its line before its record                                -> 10c
  * a recorder that raises ends the build watch's look                             -> 10d
  * a window that has gone ends the build watch's look                             -> 10d
  * the loop watch's thread is never started                                       -> 1, 5, 5b, 5c, 16
  * the loop does not say a pass begins                                            -> 5, 5b, 5c, 11d, 16
  * the loop does not say a pass ends                                              -> 5b, 11d
  * a stall is read off the clock                                                  -> 11b, 12
  * the count of looks does not start over for a new pass                          -> 12, 13b
  * any thread ends a pass                                                         -> 13
  * a pass whose thread has ended is still watched                                 -> 13
  * the calls that start a thread are named                                        -> 5, 11, 15
  * every call is named, however many                                              -> 14
  * a stall is said at every look                                                  -> 5b, 5c, 11, 15
  * the end of any long pass is said                                               -> 12, 13b
  * a pass is kept for its end only from LOOP_STALL_S                              -> 11b
  * every pass is kept for its end                                                 -> 11c
  * a place is named for a pass that has ended                                     -> 14
  * a stall is said one look early                                                 -> 5, 11, 11b, 13, 13b, 14, 14b
  * a call's file is named with its folder                                         -> 5, 11, 14, 15
  * the calls are named outermost first                                            -> 5, 11, 14, 15
  * the loop watch's thread ends at a look that goes wrong                         -> 14b
  * the loop watch says its line before its record                                 -> 11c
  * a recorder that raises ends the loop watch's look                              -> 14b
  * a window that has gone ends the loop watch's look                              -> 14b
  * frames that cannot be read end the look                                        -> 14, 15
  * a stall's seconds are the count of looks, not the clock's                      -> 11b
  * a pass that ends stays the pass in flight                                      -> 5b, 5c, 11d, 14
  * since is taken from a clock that is not the wall's                             -> 3b
  * build_read's seconds are not taken                                             -> 3c
  * build_read carries the version at start                                        -> 8
  * every look reads every file                                                    -> 7b
  * a refusal over files whose sizes and times read as before is not counted       -> 8
  * the sizes and times of a look are not kept                                     -> 7b
  * a stall is a pass seen in flight for 3 s                                       -> 11, 11b, 11c, 13, 13b, 14, 14b, 15, 17
  * a pass the loop left without its end is not ended by the next pass's beginning -> 13b
  * a pass's beginning ends the pass it has just begun                             -> 5, 5b, 5c, 11, 11b, 11c, 11d, 13, 13b, 14, 14b, 15, 16
"""

import atexit
import errno
import hashlib
import importlib.util as _ilu
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-800:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(errors="replace")
    except Exception:                         # noqa: BLE001
        pass

HERE = os.path.dirname(os.path.abspath(__file__))
# ASV_APP: a sidecar copy of the app, for a mutation run; without it, this tree
APP = os.path.abspath(os.environ.get("ASV_APP") or os.path.join(HERE, ".."))
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(HERE, "lib"))
from console_state import ConsoleState  # noqa: E402
import held_drive_console as HD  # noqa: E402

STATE = ConsoleState(prefix="asv_build_look_")
WORK = tempfile.mkdtemp(prefix="asv_build_look_work_")
atexit.register(shutil.rmtree, WORK, True)

fails = 0
ran = 0


def check(name, cond, detail=""):
    global fails, ran
    ran += 1
    try:
        ok = bool(cond() if callable(cond) else cond)
        if callable(detail):
            detail = detail()
    except Exception as e:
        ok, detail = False, "THREW %s: %s" % (type(e).__name__, e)
    print(("  ok   " if ok else "  FAIL ") + name + ("   [%s]" % detail if detail else ""))
    if not ok:
        fails += 1


def guarded(fn):
    """(fn(), None), or (None, what it raised) - so a raise fails the checks that own it rather than ending the run."""
    try:
        return fn(), None
    except Exception as e:                    # noqa: BLE001
        return None, "%s: %s" % (type(e).__name__, e)


def wait_for(fn, timeout):
    """fn()'s first true answer within `timeout` seconds, else its last answer."""
    end = time.perf_counter() + timeout
    while True:
        answer = fn()
        if answer or time.perf_counter() >= end:
            return answer
        time.sleep(0.01)


QUICK_S = 2.5                 # "at once", generously: the same things took 5 s and more with the look on the frame
WHY_GONE = "FileNotFoundError: [Errno 2] No such file or directory"      # the system's words, and no path

print("The console's own files, looked at off the state frame - and a loop that stands still says where:")

# ══ A. A REAL CONSOLE, ITS PROGRAM FOLDER BEHIND A DRIVE THE HELPER TAKES AWAY ═══════════════════════════════════════
CHILD = os.path.join(HERE, "lib", "held_drive_console.py")
SEEN_PATH = os.path.join(WORK, "seen.json")
PROGRAM = os.path.join(WORK, "program")
WINDOW_PATH = os.path.join(WORK, "window.txt")
os.makedirs(PROGRAM)
with open(WINDOW_PATH, "w", encoding="utf-8") as _window:
    # the console the helper starts is asv_console.py's own main(), in the helper's process, on these arguments
    _proc = subprocess.Popen([sys.executable, CHILD, os.path.join(APP, "asv_console.py"), SEEN_PATH, PROGRAM,
                              *STATE.args()], cwd=APP, stdout=subprocess.DEVNULL, stderr=_window)
    try:
        child_code = _proc.wait(timeout=HD.LIMIT_S + 30)
    except subprocess.TimeoutExpired:
        _proc.kill()
        child_code = "did not end"
seen, seen_err = guarded(lambda: json.load(open(SEEN_PATH, encoding="utf-8")))
seen = seen or {}
with open(WINDOW_PATH, encoding="utf-8", errors="replace") as _window:
    window = _window.read()
start = seen.get("start") or {}
held = seen.get("held") or {}
refused = seen.get("refused") or {}
changed = seen.get("changed") or {}
paged = seen.get("page_after_change") or {}
stall = seen.get("stall") or {}
build = start.get("build")
calls_by = seen.get("drive_calls_by_thread") or {}
loop_thread = seen.get("loop_thread")


def kinds_of(records):
    return [kind for _at, kind, _fields in records or []]


check("1. a real console over a stand-in program folder comes up: the version it runs, the version on disk and the "
      "page's all agree; the frame carries build_unread, with nothing to say; and the two watches have threads of "
      "their own, build-watch and loop-watch",
      lambda: child_code == 0 and seen.get("up") and not seen.get("error") and bool(build)
      and build == start["on_disk"] == start["page"] and start["has_unread"] and start["unread"] is None
      and "build-watch" in start["threads"] and "loop-watch" in start["threads"],
      lambda: "helper ended %s%s; build %s, on disk %s, page %s; build_unread in the frame %s (%s); watch threads %s"
      % (child_code, ("; " + str(seen.get("error") or seen_err)) if (seen.get("error") or seen_err) else "", build,
         start.get("on_disk"), start.get("page"), start.get("has_unread"), start.get("unread"),
         [t for t in start.get("threads") or [] if t.endswith("-watch")]))

check("2. THE DRIVE HELD for %.0f s - every call to the program's folder waits: the 4 Hz loop goes on, no pass of it "
      "as long as %.1f s, and the frames keep coming" % (HD.HOLD_S, QUICK_S),
      lambda: held["longest_pass_s"] < QUICK_S and held["frames"] >= HD.HOLD_S * 2
      and held["longest_wait_between_frames_s"] < QUICK_S,
      lambda: "longest pass %s s; %s frames in the %.0f s; longest wait between two %s s (before the hold: longest pass "
      "%s s)" % (held.get("longest_pass_s"), held.get("frames"), HD.HOLD_S, held.get("longest_wait_between_frames_s"),
                 (seen.get("before") or {}).get("longest_pass_s")))

check("2b. a Stop given %.0f s into the hold is taken and answered at once, and so is the state asked for then"
      % HD.ASK_AFTER_S,
      lambda: held["stop_s"] < QUICK_S and held["stop_ok"] and held["stop_run"] == "stopped"
      and held["state_s"] < QUICK_S and held["state_ok"],
      lambda: "Stop answered after %s s (ok %s, run %s); the state after %s s (the drive came back %.0f s after both "
      "were asked)" % (held.get("stop_s"), held.get("stop_ok"), held.get("stop_run"), held.get("state_s"),
                       HD.HOLD_S - HD.ASK_AFTER_S))

check("2c. the loop's own thread never goes to the program's drive, held or not: every call to it over the whole run "
      "is the build watch's own thread's, or a request for the page's",
      lambda: bool(loop_thread) and calls_by.get(loop_thread, 0) == 0 and calls_by.get("build-watch", 0) > 0
      and all(name in ("build-watch", "driver") or "process_request_thread" in name for name in calls_by),
      lambda: "the loop's thread (%s) made %s call(s); by thread: %s" % (loop_thread, calls_by.get(loop_thread, 0),
                                                                         dict(sorted(calls_by.items()))))

check("2d. the page asked for during the hold is served after the request's short wait for the look in flight (%.1f s "
      "here), stamped with the last fingerprint read - not when the drive comes back" % HD.PAGE_WAIT_S,
      lambda: held["page_s"] < HD.PAGE_WAIT_S + QUICK_S and held["page"] == build,
      lambda: "served after %s s, stamped %s (the version: %s)" % (held.get("page_s"), held.get("page"), build))

check("2e. the look the drive held is said once it ends - one build_look_slow, read true, with the seconds it took - "
      "and the loop, which did not stand still, is not said to have",
      lambda: kinds_of(held["records"]) == ["build_look_slow"] and held["records"][0][2]["read"] is True
      and HD.HOLD_S - 1.5 <= held["records"][0][2]["s"] <= HD.HOLD_S + 2.0 and "loop_fault" not in seen["every_record"],
      lambda: "records during the hold and just after: %s" % (held.get("records"),))

check("3. THE DRIVE REFUSING for %.1f s - every call to the program's folder fails, as with the drive gone: the frame's "
      "version on disk never leaves the true one (it read as a new version, every file missing)" % HD.REFUSE_S,
      lambda: refused["on_disk_seen"] == [build],
      lambda: "build_on_disk seen: %s (the version: %s)" % (refused.get("on_disk_seen"), build))

check("3b. ... and the frame says so while it lasts: build_unread {since, why}, the why in the system's words with no "
      "path in it, there within a second and gone again within three of the drive answering",
      lambda: sorted(refused["unread"]) == ["since", "why"] and refused["unread"]["why"] == WHY_GONE
      and abs(refused["unread"]["since"] - time.time()) < 900 and refused["unread_after_s"] < QUICK_S
      and refused["read_again_after_s"] is not None and refused["read_again_after_s"] < 3.0
      and refused["longest_pass_s"] < QUICK_S,
      lambda: "build_unread %s, first seen after %s s; read again %s s after the drive answered; longest pass %s s"
      % (refused.get("unread"), refused.get("unread_after_s"), refused.get("read_again_after_s"),
         refused.get("longest_pass_s")))

check("3c. ... and it is recorded once, however many looks fail (five here), and once more when the files are read "
      "again: build_unread {why}, then build_read {after_s, on_disk}",
      lambda: kinds_of(refused["records"]) == ["build_unread", "build_read"]
      and refused["records"][0][2] == {"why": WHY_GONE} and refused["records"][1][2]["on_disk"] == build
      and HD.REFUSE_S - 1.0 <= refused["records"][1][2]["after_s"] <= HD.REFUSE_S + 4.0,
      lambda: "records: %s" % (refused.get("records"),))

check("4. A REAL CHANGE STILL SHOWS: a module added to the program folder, no page asked - the frame's version on disk "
      "moves within 5 s (the watch's own thread found it) and the version this console runs does not",
      lambda: changed["on_disk"] not in (None, build) and changed["after_s"] < 5.0 and changed["build"] == build,
      lambda: "on disk %s after %s s; build still %s (was %s)" % (changed.get("on_disk"), changed.get("after_s"),
                                                                 changed.get("build"), build))

check("4b. ... and a page asked the moment after a second change, with the watch's own thread waiting an hour for its "
      "next look, is stamped with the files as they are now (the request's own look), and the frame then reads the same",
      lambda: paged["stamp"] not in (None, build, paged["on_disk_before"]) and paged["on_disk_then"] == paged["stamp"],
      lambda: "page stamped %s; on disk before %s, after %s; build %s" % (paged.get("stamp"), paged.get("on_disk_before"),
                                                                           paged.get("on_disk_then"), build))

_stall_recs = stall.get("records") or []
_where = (_stall_recs[0][2].get("where") or "") if _stall_recs else ""
check("5. THE LOOP MADE TO STAND STILL for %.1f s inside one pass: loop_stall is recorded while the pass is still in "
      "flight, about 2 s in, with the call it stands in and the calls that led there, innermost first, down to the "
      "loop's own first call - no folder named" % HD.STALL_S,
      lambda: kinds_of(_stall_recs)[:1] == ["loop_stall"] and sorted(_stall_recs[0][2]) == ["in", "s", "where"]
      and 1.8 <= _stall_recs[0][0] < HD.STALL_S and 1.8 <= _stall_recs[0][2]["s"] < HD.STALL_S
      and _stall_recs[0][2]["in"].startswith("held_home (held_drive_console.py:")
      and _where.startswith(_stall_recs[0][2]["in"] + " < _run_loop (asv_console.py:")
      and re.search(r" < _run \(asv_console\.py:\d+\)$", _where) is not None
      and "/" not in _where and "\\" not in _where,
      lambda: "records: %s" % (_stall_recs,))

check("5b. ... and loop_stall_end when that pass ends, with the seconds the pass took - one of each, and no more",
      lambda: kinds_of(_stall_recs) == ["loop_stall", "loop_stall_end"] and sorted(_stall_recs[1][2]) == ["s"]
      and _stall_recs[1][0] >= HD.STALL_S - 0.2 and HD.STALL_S - 0.6 <= _stall_recs[1][2]["s"] <= HD.STALL_S + 2.5
      and abs(_stall_recs[1][2]["s"] - stall["longest_pass_s"]) <= 0.2,
      lambda: "records: %s; the pass itself %s s" % ([[at, kind, {"s": f.get("s")}] for at, kind, f in _stall_recs],
                                                      stall.get("longest_pass_s")))

WINDOW_LINES = ["[build] a look at the console's own program files took ",
                "[build] the console's own program files cannot be read (%s)." % WHY_GONE,
                "[build] the console's own program files are read again, after ",
                "[engine] the telemetry loop has stood still for ",
                "[engine] the telemetry loop runs again: that pass took "]
check("5c. each of the five is said on the console's window as well, once",
      lambda: [window.count(line) for line in WINDOW_LINES] == [1] * len(WINDOW_LINES),
      lambda: "times each line is on the window: %s" % [window.count(line) for line in WINDOW_LINES])

# ══ B. THE BUILD WATCH OVER A DRIVE THE SUITE HOLDS, IN THIS PROCESS ═════════════════════════════════════════════════
_spec = _ilu.spec_from_file_location("asv_console_build_look", os.path.join(APP, "asv_console.py"))
_C = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_C)
_C.use_state_dir(STATE.dir)

PROGRAMS = os.path.join(WORK, "programs")     # one stand-in program folder a check, all behind one drive
os.makedirs(PROGRAMS)
DRIVE = HD.Drive(PROGRAMS).install()


class Told:
    """Where a watch under test says its lines and hands its records: the window and the recorder, both kept."""

    def __init__(self):
        self.lines, self.records = [], []

    def say(self, msg, err=True):
        self.lines.append(msg)

    def event(self, kind, **fields):
        self.records.append((kind, fields))

    def kinds(self):
        return [kind for kind, _ in self.records]


def watch_over(name):
    """(folder, told, watch): a build watch over a fresh stand-in program folder, its first look taken."""
    folder = HD.make_program(os.path.join(PROGRAMS, name))
    told = Told()
    return folder, told, _C.BuildWatch(folder, say_fn=told.say, log_fn=lambda: told)


def rewrite(folder, name, text):
    with open(os.path.join(folder, *name.split("/")), "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


# ── 6 and 9. A LOOK HELD BY THE DRIVE, AND WHAT TWO OTHER CALLERS GET MEANWHILE ───────────────────────────────────────
def block_6_9():
    folder, told, watch = watch_over("c6")
    fingerprint = watch.current()
    out = {"fingerprint": fingerprint}
    DRIVE.forget()
    DRIVE.hold(30.0)
    try:
        looker = threading.Thread(target=lambda: guarded(watch.look), name="looker6", daemon=True)
        looker.start()
        out["look_in_flight"] = bool(wait_for(lambda: DRIVE.calls_by("looker6"), 5.0))
        # 6: the state frame's read, two hundred times, on a thread of its own so that a wait is seen and not shared
        answers = []
        asker = threading.Thread(target=lambda: answers.extend((watch.current(), watch.unread()) for _ in range(200)),
                                 name="asker6", daemon=True)
        began = time.perf_counter()
        asker.start()
        asker.join(4.0)
        out["asker_s"], out["asker_stuck"] = time.perf_counter() - began, asker.is_alive()
        out["answers"], out["asker_calls"] = list(answers), DRIVE.calls_by("asker6")
        # 9: a caller that gives a wait - the request for the page
        got = []
        waiter = threading.Thread(target=lambda: got.append(watch.look(wait_s=0.3)), name="waiter9", daemon=True)
        began = time.perf_counter()
        waiter.start()
        waiter.join(6.0)
        out["waiter_s"], out["waiter_stuck"] = time.perf_counter() - began, waiter.is_alive()
        out["waiter_got"], out["waiter_calls"] = list(got), DRIVE.calls_by("waiter9")
    finally:
        DRIVE.free()
    looker.join(5.0)
    out["looker_ended"] = not looker.is_alive()
    return out


b6, e6 = guarded(block_6_9)
check("6. current() and unread(), the state frame's two reads, answer from memory while a look is held by the drive: "
      "two hundred answers at once, each the last fingerprint read and nothing unread, and not one call to the drive",
      lambda: e6 is None and b6["look_in_flight"] and not b6["asker_stuck"]
      and b6["answers"] == [(b6["fingerprint"], None)] * 200
      and b6["asker_s"] < 1.0 and not b6["asker_calls"] and b6["looker_ended"],
      lambda: e6 or "a look in flight %s; %d answers in %.3f s (stuck %s), all the last fingerprint %s; calls to the "
      "drive by that thread %s" % (b6["look_in_flight"], len(b6["answers"]), b6["asker_s"], b6["asker_stuck"],
                                   set(b6["answers"]) == {(b6["fingerprint"], None)}, b6["asker_calls"] or "none"))

# ── 7. THE FOLDER IS ASKED FOR BEFORE THE FILES ARE LOOKED AT, AND AGAIN AFTER ────────────────────────────────────────
def block_7():
    folder, told, watch = watch_over("c7")
    out = {"fingerprint": watch.current()}

    def one(rule):
        DRIVE.set_rule(rule)
        try:
            answered = watch.look()
            return {"answered": answered, "now": watch.current(), "unread": watch.unread(), "calls": DRIVE.n}
        finally:
            DRIVE.free()
    # the drive gone for the whole look
    out["gone"] = one(lambda call, tail, n: DRIVE.absent(tail))
    out["after_gone"] = one(None)
    # back part way through: the first three calls refused, every later one answered
    out["back"] = one(lambda call, tail, n: DRIVE.absent(tail) if n <= 3 else None)
    out["after_back"] = one(None)
    # gone part way through: the first four calls answered, every later one refused
    out["went"] = one(lambda call, tail, n: None if n <= 4 else DRIVE.absent(tail))
    out["after_went"] = one(None)
    return out


b7, e7 = guarded(block_7)


def kept7(name):
    seen7 = b7[name]
    return seen7["answered"] == seen7["now"] == b7["fingerprint"] and seen7["unread"] is not None \
        and seen7["unread"]["why"] == WHY_GONE


def read7(name):
    return b7[name]["now"] == b7["fingerprint"] and b7[name]["unread"] is None


check("7. the program's folder is asked for before the files are looked at and again after - with the drive gone for "
      "the whole look, back part way through it (its first three calls refused), or gone part way through it (its "
      "first four answered), the files were not read: the last fingerprint stands, unread() says why with no path, "
      "and the next look that can read them clears it",
      lambda: e7 is None and kept7("gone") and kept7("back") and kept7("went") and b7["went"]["calls"] > 5
      and read7("after_gone") and read7("after_back") and read7("after_went")
      and "c7" not in b7["gone"]["unread"]["why"] and "programs" not in b7["gone"]["unread"]["why"],
      lambda: e7 or "fingerprint %s; gone -> %s; back part way -> %s; gone part way -> %s (in %s calls); read again "
      "after each %s" % (b7["fingerprint"], (b7["gone"]["now"], b7["gone"]["unread"]),
                         (b7["back"]["now"], bool(b7["back"]["unread"])), (b7["went"]["now"], bool(b7["went"]["unread"])),
                         b7["went"]["calls"], [read7(k) for k in ("after_gone", "after_back", "after_went")]))

# ── 7b. THE CONTENTS ARE READ ONLY WHEN A SIZE OR A TIME HAS CHANGED ─────────────────────────────────────────────────
def block_7b():
    folder, told, watch = watch_over("c7b")
    out = {"fingerprint": watch.current()}

    def calls_of_a_look():
        made = []
        DRIVE.set_rule(lambda call, tail, n: made.append(call))       # every call noted, and answered
        try:
            watch.look()
        finally:
            DRIVE.free()
        return {call: made.count(call) for call in ("listdir", "stat", "open")}
    out["unchanged"] = calls_of_a_look()
    out["after_unchanged"] = watch.current()
    rewrite(folder, "static/js/b.js", "export const b = 2000;\n")
    out["changed"] = calls_of_a_look()
    out["after_changed"] = watch.current()
    out["unchanged_again"] = calls_of_a_look()
    return out


b7b, e7b = guarded(block_7b)
check("7b. a look asks each file's size and time and reads no file while they are what the last look kept; a module "
      "rewritten is read, with the rest, and the look after that reads none again",
      lambda: e7b is None and b7b["unchanged"]["open"] == 0 and b7b["unchanged"]["stat"] >= 4
      and b7b["unchanged"]["listdir"] >= 3 and b7b["after_unchanged"] == b7b["fingerprint"]
      and b7b["changed"]["open"] >= 4 and b7b["after_changed"] not in (None, b7b["fingerprint"])
      and b7b["unchanged_again"]["open"] == 0,
      lambda: e7b or "nothing changed -> %s; a module rewritten -> %s (%s, was %s); nothing changed again -> %s"
      % (b7b["unchanged"], b7b["changed"], b7b["after_changed"], b7b["fingerprint"], b7b["unchanged_again"]))

# ── 8. NOT THERE, AND NOT READ, ARE TWO THINGS ────────────────────────────────────────────────────────────────────────
def block_8():
    folder, told, watch = watch_over("c8")
    out = {"fingerprint": watch.current()}

    def one(rule):
        DRIVE.set_rule(rule)
        try:
            watch.look()
            return {"now": watch.current(), "unread": watch.unread()}
        finally:
            DRIVE.free()
    # a module changed, and another program holding it: its size and time are read, its contents are refused
    rewrite(folder, "static/js/a.js", "export const a = 100;\n")
    out["held_file"] = one(lambda call, tail, n: PermissionError(errno.EACCES, "Permission denied", tail)
                           if call == "open" and tail == "c8/static/js/a.js" else None)
    out["let_go"] = one(None)                 # ... and let go: the change is read
    out["let_go_records"] = list(told.records)
    # a read the drive fails: the size and time of the program's Python
    out["io_error"] = one(lambda call, tail, n: OSError(errno.EIO, "Input/output error", tail)
                          if call == "stat" and tail == "c8/asv_console.py" else None)
    out["after_io"] = one(None)
    # ... and the same of a file that was not there at the last look: its size and time read as they did then, none
    out["io_absent"] = one(lambda call, tail, n: OSError(errno.EIO, "Input/output error", tail)
                           if call == "stat" and tail == "c8/currents.py" else None)
    out["after_io_absent"] = one(None)
    # the folder of page modules is there and cannot be listed
    out["no_listing"] = one(lambda call, tail, n: OSError(errno.EIO, "Input/output error", tail)
                            if call == "listdir" and tail == "c8/static/js" else None)
    out["after_listing"] = one(None)
    # a refusal in very many words: what is kept of it is BUILD_WHY_MAX characters
    out["wordy"] = one(lambda call, tail, n: OSError(errno.EIO, "the drive says " + "no " * 200, tail)
                       if call == "stat" and tail == "c8/asv_console.py" else None)
    out["after_wordy"] = one(None)
    # the program's Python really gone: the system says it is not there, and the folder lists
    os.remove(os.path.join(folder, "asv_console.py"))
    out["deleted"] = one(None)
    # the folder of page modules really gone ...
    shutil.rmtree(os.path.join(folder, "static", "js"))
    out["no_modules"] = one(None)
    # ... and a FILE of that name in its place: no folder of modules either, and the system has its own error for it
    rewrite(folder, "static/js", "not a folder\n")
    out["modules_a_file"] = one(None)
    return out


b8, e8 = guarded(block_8)
check("8. a refusal that is not the system saying a file is not there means the files were not read, and the last "
      "fingerprint stands with the system's words for why (BUILD_WHY_MAX characters of them at most): a changed "
      "module another program holds (read once it is let go, and build_read then carries the fingerprint read), a "
      "read the drive fails - of a file that is there, and of one that was not there before - and a folder of "
      "modules that cannot be listed. What really is gone is a version, a new fingerprint and nothing unread: the "
      "program's Python, the folder of modules, and that folder with a file of its name in its place",
      lambda: e8 is None and b8["held_file"]["now"] == b8["fingerprint"]
      and b8["held_file"]["unread"]["why"] == "PermissionError: [Errno 13] Permission denied"
      and b8["let_go"]["now"] not in (None, b8["fingerprint"]) and b8["let_go"]["unread"] is None
      and b8["io_error"]["now"] == b8["let_go"]["now"]
      and b8["io_error"]["unread"]["why"] == "OSError: [Errno 5] Input/output error"
      and b8["after_io"] == b8["let_go"]
      and b8["let_go_records"] == [("build_unread", {"why": "PermissionError: [Errno 13] Permission denied"}),
                                   ("build_read", {"after_s": b8["let_go_records"][1][1]["after_s"],
                                                   "on_disk": b8["let_go"]["now"]})]
      and b8["io_absent"]["now"] == b8["let_go"]["now"]
      and b8["io_absent"]["unread"]["why"] == "OSError: [Errno 5] Input/output error"
      and b8["after_io_absent"] == b8["let_go"]
      and b8["no_listing"]["now"] == b8["let_go"]["now"] and b8["no_listing"]["unread"] is not None
      and b8["after_listing"] == b8["let_go"]
      and b8["wordy"]["now"] == b8["let_go"]["now"] and len(b8["wordy"]["unread"]["why"]) == _C.BUILD_WHY_MAX == 160
      and b8["wordy"]["unread"]["why"].startswith("OSError: [Errno 5] the drive says no no ")
      and b8["after_wordy"] == b8["let_go"]
      and b8["deleted"]["now"] not in (None, b8["fingerprint"], b8["let_go"]["now"]) and b8["deleted"]["unread"] is None
      and b8["no_modules"]["now"] not in (None, b8["fingerprint"], b8["let_go"]["now"], b8["deleted"]["now"])
      and b8["no_modules"]["unread"] is None and b8["modules_a_file"] == b8["no_modules"],
      lambda: e8 or "start %s; module held -> %s; let go -> %s; a stat the drive fails -> %s; modules not listed -> %s; "
      "a refusal of %d characters kept as %d; the Python deleted -> %s; no folder of modules -> %s; a file in its "
      "place -> %s" % (b8["fingerprint"], (b8["held_file"]["now"], b8["held_file"]["unread"]),
                       (b8["let_go"]["now"], b8["let_go"]["unread"]),
                       (b8["io_error"]["now"], b8["io_error"]["unread"]),
                       (b8["no_listing"]["now"], bool(b8["no_listing"]["unread"])),
                       len("OSError: [Errno 5] the drive says " + "no " * 200), len(b8["wordy"]["unread"]["why"]),
                       (b8["deleted"]["now"], b8["deleted"]["unread"]),
                       (b8["no_modules"]["now"], b8["no_modules"]["unread"]),
                       (b8["modules_a_file"]["now"], b8["modules_a_file"]["unread"])))

check("9. a caller that gives a wait (the request for the page) is answered with the last fingerprint read once the "
      "wait runs out, while the look in flight is still held - and has asked the drive for nothing itself",
      lambda: e6 is None and not b6["waiter_stuck"] and b6["waiter_got"] == [b6["fingerprint"]]
      and 0.25 <= b6["waiter_s"] < 3.0 and not b6["waiter_calls"],
      lambda: e6 or "a wait of 0.3 s: answered %s after %.2f s (stuck %s); its own calls to the drive %s"
      % (b6["waiter_got"], b6["waiter_s"], b6["waiter_stuck"], b6["waiter_calls"] or "none"))

# ── 10. SAID ONCE, AND AGAIN WHEN READ; A SLOW LOOK; THE FIRST LOOK ───────────────────────────────────────────────────
def block_10():
    folder, told, watch = watch_over("c10")
    out = {"fingerprint": watch.current(), "at_first": (list(told.records), list(told.lines))}
    DRIVE.refuse()
    try:
        for _ in range(3):
            watch.look()
    finally:
        DRIVE.free()
    out["while_gone"] = (list(told.records), len(told.lines))
    watch.look()
    watch.look()
    out["read_again"] = (list(told.records), len(told.lines))
    out["lines"] = list(told.lines)
    keep = _C.BUILD_LOOK_SLOW_S
    _C.BUILD_LOOK_SLOW_S = 0.2
    try:
        del told.records[:], told.lines[:]
        watch.look()
        out["quick"] = list(told.records)
        DRIVE.set_rule(lambda call, tail, n: time.sleep(0.4) if n == 1 else None)     # the first call waits
        watch.look()
        out["slow"] = list(told.records)
        out["slow_line"] = list(told.lines)
        del told.records[:]
        DRIVE.set_rule(lambda call, tail, n: (time.sleep(0.4), DRIVE.absent(tail))[1])  # waits, and is then refused
        watch.look()
        out["slow_and_gone"] = list(told.records)
    finally:
        DRIVE.free()
        _C.BUILD_LOOK_SLOW_S = keep
    return out


b10, e10 = guarded(block_10)
check("10. said once for each time the files go out of reach, not once a look - three looks refused are one "
      "build_unread and one line - and once when they are read again, build_read with the seconds and the "
      "fingerprint; a look that took BUILD_LOOK_SLOW_S is said, read or not, and a quick one is not",
      lambda: e10 is None and b10["at_first"] == ([], [])
      and b10["while_gone"] == ([("build_unread", {"why": WHY_GONE})], 1)
      and [k for k, _ in b10["read_again"][0]] == ["build_unread", "build_read"] and b10["read_again"][1] == 2
      and b10["read_again"][0][1][1]["on_disk"] == b10["fingerprint"]
      and 0.0 <= b10["read_again"][0][1][1]["after_s"] < 5.0
      and b10["quick"] == [] and [k for k, _ in b10["slow"]] == ["build_look_slow"]
      and b10["slow"][0][1]["read"] is True and 0.3 <= b10["slow"][0][1]["s"] < 5.0
      and [k for k, _ in b10["slow_and_gone"]] == ["build_unread", "build_look_slow"]
      and b10["slow_and_gone"][1][1]["read"] is False,
      lambda: e10 or "three refused looks -> %s; read again -> %s; quick -> %s; slow -> %s; slow and refused -> %s"
      % (b10["while_gone"], b10["read_again"][0][1:], b10["quick"], b10["slow"], b10["slow_and_gone"]))


def block_10b():
    told = Told()
    keep = _C.BUILD_LOOK_SLOW_S
    _C.BUILD_LOOK_SLOW_S = 0.2
    DRIVE.set_rule(lambda call, tail, n: time.sleep(0.4) if n == 1 else None)         # the first call waits
    try:
        watch = _C.BuildWatch(os.path.join(PROGRAMS, "no_such_program"), say_fn=told.say, log_fn=lambda: told)
    finally:
        DRIVE.free()
        _C.BUILD_LOOK_SLOW_S = keep
    every_file_missing = hashlib.sha256(b"".join(n.encode("utf-8") + b"\0(missing)" for n in _C.BUILD_PY)).hexdigest()[:12]
    first = (watch.boot, watch.current(), watch.unread(), list(told.records), list(told.lines))
    watch.look()
    return {"first": first, "every_file_missing": every_file_missing, "second": (watch.current(), bool(watch.unread()))}


b10b, e10b = guarded(block_10b)
check("10b. the first look has no fingerprint to keep, so it stands as it reads and says nothing, slow or not: over a "
      "folder that is not there it is the fingerprint of every file missing, and it is the second look that reads "
      "as unread",
      lambda: e10b is None and b10b["first"] == (b10b["every_file_missing"], b10b["every_file_missing"], None, [], [])
      and b10b["second"] == (b10b["every_file_missing"], True),
      lambda: e10b or "first look %s (every file missing is %s); second %s" % (b10b["first"][:3],
                                                                             b10b["every_file_missing"], b10b["second"]))


def block_10c():
    # a window that does not take the line (a console in its select mode holds every write to it): the look that has
    # something to say waits there, and the next look must not wait behind it
    told = Told()
    window_taken = threading.Event()
    at_window = threading.Event()

    def held_say(msg, err=True):
        if threading.current_thread().name == "says10c":      # the first look's line alone is held at the window
            at_window.set()
            window_taken.wait(20.0)
        told.lines.append(msg)
    folder = HD.make_program(os.path.join(PROGRAMS, "c10c"))
    watch = _C.BuildWatch(folder, say_fn=held_say, log_fn=lambda: told)
    DRIVE.refuse()
    try:
        first = threading.Thread(target=lambda: guarded(watch.look), name="says10c", daemon=True)
        first.start()                         # ... finds the files out of reach, and goes to say so
        reached = at_window.wait(5.0)
        recorded = told.kinds()               # what the recorder holds while the line still waits at the window
    finally:
        DRIVE.free()
    try:
        got = []
        second = threading.Thread(target=lambda: got.append(watch.look()), name="looks10c", daemon=True)
        second.start()
        second.join(4.0)
        stuck = second.is_alive()
    finally:
        window_taken.set()
    first.join(5.0)
    return {"reached": reached, "stuck": stuck, "got": got, "fingerprint": watch.current(), "lines": len(told.lines),
            "recorded": recorded}


b10c, e10c = guarded(block_10c)
check("10c. a line is said with the look's lock let go, and after its record: while one look waits at a window that "
      "does not take its line, the record is in the recorder already and the next look is made and answered",
      lambda: e10c is None and b10c["reached"] and not b10c["stuck"] and b10c["got"] == [b10c["fingerprint"]]
      and b10c["recorded"] == ["build_unread"],
      lambda: e10c or "the first look reached the window %s, its record in by then %s; the second look stuck %s, "
      "answered %s" % (b10c["reached"], b10c["recorded"], b10c["stuck"], b10c["got"]))


class Closed:
    """A recorder that takes nothing."""

    def event(self, kind, **fields):
        raise RuntimeError("the recorder is closed")


def no_window(msg, err=True):
    raise OSError(errno.EBADF, "Bad file descriptor")


def fails_once(calls, answer):
    """A look that goes wrong the first time it is made and answers after that; `calls` counts them."""
    def look(*args, **kwargs):
        calls.append(time.perf_counter())
        if len(calls) == 1:
            raise RuntimeError("a look that went wrong")
        return answer
    return look


def block_10d():
    out = {}
    # a window that has gone, a recorder that takes nothing, and no recorder at all: a look that has something to say
    for name, say, log in (("no_window", no_window, None), ("closed", None, Closed()), ("no_recorder", None, False)):
        told = Told()
        folder = HD.make_program(os.path.join(PROGRAMS, "c10d_" + name))
        watch = _C.BuildWatch(folder, say_fn=say or told.say,
                              log_fn=(lambda: None) if log is False else (lambda log=log, told=told: log or told))
        DRIVE.refuse()
        try:
            answered, error = guarded(watch.look)
        finally:
            DRIVE.free()
        out[name] = {"error": error, "answered": answered == watch.boot, "unread": bool(watch.unread()),
                     "records": told.kinds(), "lines": len(told.lines)}
    # the watch's own thread, and a look that goes wrong on it
    folder, told, watch = watch_over("c10d_thread")
    calls = []
    watch.look = fails_once(calls, watch.current())
    keep = _C.BUILD_RECHECK_S
    _C.BUILD_RECHECK_S = 0.05
    try:
        out["started"] = watch.start() is watch
        out["looked_again"] = bool(wait_for(lambda: len(calls) >= 3, 5.0))
    finally:
        _C.BUILD_RECHECK_S = keep
    out["thread"] = sum(t.name == "build-watch" for t in threading.enumerate())
    return out


b10d, e10d = guarded(block_10d)
check("10d. neither a window that has gone nor a recorder that takes nothing ends a look or keeps the other from being "
      "told, and with no recorder at all the line is still said; and the watch's own thread, build-watch, goes on "
      "looking after a look that went wrong",
      lambda: e10d is None
      and b10d["no_window"] == {"error": None, "answered": True, "unread": True, "records": ["build_unread"], "lines": 0}
      and b10d["closed"] == {"error": None, "answered": True, "unread": True, "records": [], "lines": 1}
      and b10d["no_recorder"] == {"error": None, "answered": True, "unread": True, "records": [], "lines": 1}
      and b10d["started"] and b10d["looked_again"] and b10d["thread"] == 1,
      lambda: e10d or "the window gone -> %s; the recorder closed -> %s; no recorder -> %s; the thread looked again "
      "after a look that went wrong %s" % (b10d["no_window"], b10d["closed"], b10d["no_recorder"], b10d["looked_again"]))


# ══ C. THE LOOP WATCH, WITH A CLOCK THE SUITE STEPS ══════════════════════════════════════════════════════════════════
class Stepped:
    """A clock that moves only when the suite steps it."""

    def __init__(self, t=100.0):
        self.t = float(t)

    def __call__(self):
        return self.t

    def step(self, seconds):
        self.t += seconds


def held_inner(gate):
    gate.acquire()                            # THE THREAD WAITS HERE: the innermost call a stall must name
    gate.release()


def held_outer(gate, deeper):
    if deeper > 0:
        return held_outer(gate, deeper - 1)
    return held_inner(gate)


class Pass:
    """One pass of a loop: begun on a thread of its own, which then waits inside held_inner until let go, and ends it.
    With `linger`, an event, the thread then stays alive, waiting on it: a loop between two passes."""

    def __init__(self, watch, clock, deeper=0, linger=None):
        self.watch, self.clock, self.deeper, self.linger = watch, clock, deeper, linger
        self.ended = threading.Event()
        self.gate = threading.Lock()
        self.gate.acquire()
        self.thread = threading.Thread(target=self._run, name="loop-under-test", daemon=True)
        self.thread.start()
        # ... until that thread stands in held_inner, so that where it stands is one known place
        self.standing = bool(wait_for(lambda: getattr(sys._current_frames().get(self.thread.ident), "f_code", None)
                                      is held_inner.__code__, 5.0))

    def _run(self):
        self.watch.begin(self.clock())
        held_outer(self.gate, self.deeper)
        self.watch.end(self.clock())
        self.ended.set()
        if self.linger is not None:
            self.linger.wait(20.0)

    def end_pass(self):
        """The pass ends now, and its thread lives on (see `linger`)."""
        self.gate.release()
        return self.ended.wait(5.0)

    def let_go(self):
        self.gate.release()
        self.thread.join(5.0)


def loop_watch(**more):
    told, clock = Told(), Stepped()
    return _C.LoopWatch(log_fn=lambda: told, say_fn=told.say, clock=clock, **more), told, clock


def looks(watch, clock, n):
    """n looks, the clock stepped one wait of the watch's after each. Returns what each look answered."""
    answers = []
    for _ in range(n):
        answers.append(watch.look())
        clock.step(_C.LOOP_WATCH_S)
    return answers


def block_11():
    watch, told, clock = loop_watch()
    one_pass = Pass(watch, clock)
    try:
        answers = looks(watch, clock, 8)
    finally:
        one_pass.let_go()
    in_flight = list(told.records)
    after = [watch.look(), watch.look()]
    return {"standing": one_pass.standing, "answers": answers, "in_flight": in_flight, "records": list(told.records),
            "lines": list(told.lines), "after": after}


b11, e11 = guarded(block_11)
check("11. a pass seen in flight by five looks running - four waits of LOOP_WATCH_S, which is LOOP_STALL_S - is a "
      "stall: said by the fifth look and by no other, with the seconds in flight, the call the thread stands in and "
      "the calls that led there; and its end is said once, by the look after it ends, with the seconds it took",
      lambda: e11 is None and b11["standing"] and [a is not None for a in b11["answers"]] == [False] * 4 + [True] + [False] * 3
      and b11["in_flight"] == [("loop_stall", b11["answers"][4])] and b11["answers"][4]["s"] == 2.0
      and b11["answers"][4]["in"].startswith("held_inner (build_look.py:")
      and re.fullmatch(r"held_inner \(build_look\.py:\d+\) < held_outer \(build_look\.py:\d+\) < _run \(build_look\.py:\d+\)",
                       b11["answers"][4]["where"]) is not None
      and b11["records"][1:] == [("loop_stall_end", {"s": 4.0})] and b11["after"] == [None, None]
      and len(b11["lines"]) == 2,
      lambda: e11 or "looks that said a stall %s; records %s" % ([i + 1 for i, a in enumerate(b11["answers"]) if a],
                                                                b11["records"]))


def block_11b():
    watch, told, clock = loop_watch()
    one_pass = Pass(watch, clock)
    try:
        said = []
        for _ in range(5):                    # five looks, each a little early: 0.45 s apart by the pass's clock
            said.append(watch.look() is not None)
            clock.step(0.45)
    finally:
        clock.t = 101.9                       # ... and the pass ends 1.9 s after it began, under LOOP_STALL_S
        one_pass.let_go()
    watch.look()
    return {"said": said, "records": list(told.records)}


b11b, e11b = guarded(block_11b)
check("11b. a stall is said by the count of looks, and the seconds it carries are the pass's own clock's: with the "
      "looks a little early the stall says 1.8 s, and its pass can end under LOOP_STALL_S by that clock - its end is "
      "said all the same, a pass being kept for that from one wait short of a stall",
      lambda: e11b is None and b11b["said"] == [False] * 4 + [True]
      and [k for k, _ in b11b["records"]] == ["loop_stall", "loop_stall_end"] and b11b["records"][0][1]["s"] == 1.8
      and b11b["records"][1][1] == {"s": 1.9},
      lambda: e11b or "looks that said a stall %s; records %s" % (b11b["said"], [(k, f.get("s")) for k, f in b11b["records"]]))


def block_11c():
    # the window takes no line (its text is being selected) just as the stall is said: the watch's thread waits there,
    # the stalled pass ends, and the loop runs on for forty passes before the window is let go
    told, clock = Told(), Stepped()
    window_taken, at_window = threading.Event(), threading.Event()

    def held_say(msg, err=True):
        if not at_window.is_set():            # the first line, the stall's, is held at the window
            at_window.set()
            window_taken.wait(20.0)
        told.lines.append(msg)
    watch = _C.LoopWatch(log_fn=lambda: told, say_fn=held_say, clock=clock)
    one_pass = Pass(watch, clock)
    try:
        looks(watch, clock, 4)
        fifth = threading.Thread(target=lambda: guarded(watch.look), name="watch11c", daemon=True)
        fifth.start()                         # the look that says the stall
        reached = at_window.wait(5.0)
        recorded = told.kinds()               # what the recorder holds while the line still waits at the window
    finally:
        one_pass.let_go()
    for _ in range(40):
        watch.begin(clock())
        clock.step(0.01)
        watch.end(clock())
    window_taken.set()
    fifth.join(5.0)
    watch.look()
    return {"reached": reached, "recorded": recorded, "records": told.kinds(), "lines": len(told.lines)}


b11c, e11c = guarded(block_11c)
check("11c. a stall is in the recording before its line is said, and its end is not lost to the passes that follow: "
      "with the watch held at a window that takes no line while the stalled pass ends and forty more are run, the "
      "stall's record is there already, and its end is said once the window is let go",
      lambda: e11c is None and b11c["reached"] and b11c["recorded"] == ["loop_stall"]
      and b11c["records"] == ["loop_stall", "loop_stall_end"] and b11c["lines"] == 2,
      lambda: e11c or "reached the window %s with %s recorded; in the end %s, %d lines"
      % (b11c["reached"], b11c["recorded"], b11c["records"], b11c["lines"]))


def block_11d():
    # the console's own watch, fed by the two calls its loop makes each pass (no thread of the watch's runs here)
    own = _C.LOOP_WATCH
    out = {"before": own._pass}
    since = _C.load_tick(False)
    held = own._pass
    out["begun"] = held is not None and held[0] is threading.current_thread() and held[1] == since
    _C.load_work(since)
    out["after"] = own._pass
    return out


b11d, e11d = guarded(block_11d)
check("11d. the loop's own two calls feed the console's watch: load_tick begins a pass on this thread, at the time it "
      "answers, and load_work ends it - no pass is in flight between two passes",
      lambda: e11d is None and b11d == {"before": None, "begun": True, "after": None},
      lambda: e11d or "%s" % (b11d,))


def block_12():
    # the PC asleep in the middle of a pass: two looks, then two hours by the clock with no look, then the wake
    watch, told, clock = loop_watch()
    one_pass = Pass(watch, clock)
    try:
        looks(watch, clock, 2)
        clock.step(7200.0)
        at_wake = watch.look()                # the watch wakes first, and sees the pass it saw before the sleep
    finally:
        one_pass.let_go()                     # ... then the loop's thread ends it: two hours long by the clock
    after_wake = looks(watch, clock, 3)
    asleep = {"at_wake": at_wake, "after_wake": after_wake, "records": list(told.records)}
    # passes that follow each other, a look falling inside each: twenty of them, never the same pass twice
    watch, told, clock = loop_watch()
    for _ in range(20):
        watch.begin(clock())
        watch.look()
        clock.step(0.25)
        watch.end(clock())
    return {"asleep": asleep, "in_turn": list(told.records)}


b12, e12 = guarded(block_12)
check("12. a stall is counted in looks, never read off a clock: a PC asleep in the middle of a pass makes it two hours "
      "long by any clock and is not a stall (the sleep is the host watch's to say), at the wake or after; and twenty "
      "passes one after another, a look inside each, are twenty passes and not one long one",
      lambda: e12 is None and b12["asleep"] == {"at_wake": None, "after_wake": [None, None, None], "records": []}
      and b12["in_turn"] == [],
      lambda: e12 or "asleep: %s; passes in turn: %s" % (b12["asleep"], b12["in_turn"]))


def block_13():
    # ended by another thread: the loop that is leaving at a reconnect calls end() while the new loop's pass is in flight
    watch, told, clock = loop_watch()
    one_pass = Pass(watch, clock)
    try:
        watch.end(clock())                    # this thread did not begin it
        by_another = [a is not None for a in looks(watch, clock, 5)]
    finally:
        one_pass.let_go()
    # begun by a thread that has since ended, mid pass (a loop that returned at a disconnect)
    watch, told, clock = loop_watch()
    gone = threading.Thread(target=lambda: watch.begin(clock()), name="loop-that-ended", daemon=True)
    gone.start()
    gone.join(5.0)
    return {"by_another": by_another, "thread_ended": [a is not None for a in looks(watch, clock, 7)],
            "ended_records": list(told.records)}


b13, e13 = guarded(block_13)
check("13. a pass is ended by the thread that began it and by no other - end() from another thread leaves it in "
      "flight, and it is still found to be a stall - and a pass whose thread has ended is no stall, however many "
      "looks see it",
      lambda: e13 is None and b13["by_another"] == [False] * 4 + [True] and b13["thread_ended"] == [False] * 7
      and b13["ended_records"] == [],
      lambda: e13 or "ended by another thread, looks that said a stall: %s; begun by a thread that ended: %s"
      % (b13["by_another"], b13["thread_ended"]))


def block_13b():
    # the loop leaves a pass without ending it - a tick with no link to read, or a pass that raised - and begins the next
    watch, told, clock = loop_watch()
    gate, begun, left, go_on = threading.Lock(), threading.Event(), threading.Event(), threading.Event()
    gate.acquire()

    def loop():
        watch.begin(clock())                  # a pass begins ...
        begun.set()
        held_inner(gate)                      # ... stands still ...
        watch.begin(clock())                  # ... and is left with no end(): the same thread begins the next pass
        left.set()
        go_on.wait(20.0)                      # the new pass, in flight
        watch.end(clock())
    thread = threading.Thread(target=loop, name="loop-under-test", daemon=True)
    thread.start()
    out = {"begun": begun.wait(5.0)}
    try:
        out["said"] = [a is not None for a in looks(watch, clock, 5)]
    finally:
        gate.release()
    out["left"] = left.wait(5.0)
    out["next_pass"] = [a is not None for a in looks(watch, clock, 3)]     # the look after it, and the new pass afresh
    out["records"] = [(kind, fields.get("s")) for kind, fields in told.records]
    go_on.set()
    thread.join(5.0)
    watch.look()
    out["in_the_end"] = told.kinds()
    return out


b13b, e13b = guarded(block_13b)
check("13b. a pass the loop leaves without ending it - a tick with no link to read, or a pass that raised - ends as the "
      "same thread's next pass begins: the stall said of it is said to be over, with the seconds to that moment, and "
      "the pass that follows is watched afresh",
      lambda: e13b is None and b13b["begun"] and b13b["left"] and b13b["said"] == [False] * 4 + [True]
      and b13b["records"] == [("loop_stall", 2.0), ("loop_stall_end", 2.5)] and b13b["next_pass"] == [False] * 3
      and b13b["in_the_end"] == ["loop_stall", "loop_stall_end"],
      lambda: e13b or "%s" % (b13b,))


def block_14():
    watch, told, clock = loop_watch()
    deep = Pass(watch, clock, deeper=30)
    try:
        record = looks(watch, clock, 5)[4]
    finally:
        deep.let_go()

    def no_frames():
        raise RuntimeError("the threads' frames cannot be read")
    watch, told, clock = loop_watch(frames_fn=no_frames)
    blind = Pass(watch, clock)
    try:
        unplaced = looks(watch, clock, 5)[4]
    finally:
        blind.let_go()
    unplaced_line = list(told.lines)
    # the pass ends in the moment it is looked at: the thread lives on, and where it stands by then is another place
    holder, lingering = {}, threading.Event()

    def frames_as_the_pass_ends():
        holder["ended"] = holder["pass"].end_pass()
        return sys._current_frames()
    watch, told, clock = loop_watch(frames_fn=frames_as_the_pass_ends)
    holder["pass"] = Pass(watch, clock, linger=lingering)
    try:
        just_ended = looks(watch, clock, 5)[4]
    finally:
        lingering.set()
        holder["pass"].thread.join(5.0)
    return {"record": record, "unplaced": unplaced, "unplaced_line": unplaced_line, "just_ended": just_ended,
            "it_ended": holder.get("ended")}


b14, e14 = guarded(block_14)
check("14. where the thread stands: the innermost call first and LOOP_WHERE_MAX calls at most, each a function with "
      "its file and line and no folder; a stall is still said, with no place, when the threads' frames cannot be "
      "read; and no place is named for a pass that ended in the moment it was looked at",
      lambda: e14 is None and len(b14["record"]["where"].split(" < ")) == _C.LOOP_WHERE_MAX == 12
      and b14["record"]["where"].split(" < ")[0] == b14["record"]["in"]
      and b14["record"]["in"].startswith("held_inner (build_look.py:")
      and all(c.startswith("held_outer (build_look.py:") for c in b14["record"]["where"].split(" < ")[1:])
      and "/" not in b14["record"]["where"] and "\\" not in b14["record"]["where"]
      and b14["unplaced"] == {"s": 2.0, "in": None, "where": None} and len(b14["unplaced_line"]) == 1
      and b14["it_ended"] is True and b14["just_ended"] == {"s": 2.0, "in": None, "where": None},
      lambda: e14 or "%d calls named, the first %s; with no frames: %s; ended as it was looked at (%s): %s"
      % (len(b14["record"]["where"].split(" < ")), b14["record"]["in"], b14["unplaced"], b14["it_ended"],
         b14["just_ended"]))


def block_14b():
    out = {}
    for name, say, log in (("no_window", no_window, None), ("closed", None, Closed()), ("no_recorder", None, False)):
        told, clock = Told(), Stepped()
        watch = _C.LoopWatch(log_fn=(lambda: None) if log is False else (lambda log=log, told=told: log or told),
                             say_fn=say or told.say, clock=clock)
        one_pass = Pass(watch, clock)
        try:
            answers, error = guarded(lambda: looks(watch, clock, 5))
        finally:
            one_pass.let_go()
        end_error = guarded(watch.look)[1]
        out[name] = {"error": error or end_error, "said": [a is not None for a in answers or []],
                     "records": told.kinds(), "lines": len(told.lines)}
    # the watch's own thread, and a look that goes wrong on it
    watch, told, clock = loop_watch()
    calls = []
    watch.look = fails_once(calls, None)
    keep = _C.LOOP_WATCH_S
    _C.LOOP_WATCH_S = 0.05
    try:
        out["started"] = watch.start() is watch
        out["looked_again"] = bool(wait_for(lambda: len(calls) >= 3, 5.0))
    finally:
        _C.LOOP_WATCH_S = keep
    out["thread"] = sum(t.name == "loop-watch" for t in threading.enumerate())
    return out


b14b, e14b = guarded(block_14b)
check("14b. neither a window that has gone nor a recorder that takes nothing ends a look at the loop or keeps the "
      "other from being told, and with no recorder at all the lines are still said; and the watch's own thread, "
      "loop-watch, goes on looking after a look that went wrong",
      lambda: e14b is None
      and b14b["no_window"] == {"error": None, "said": [False] * 4 + [True], "records": ["loop_stall", "loop_stall_end"],
                                "lines": 0}
      and b14b["closed"] == {"error": None, "said": [False] * 4 + [True], "records": [], "lines": 2}
      and b14b["no_recorder"] == {"error": None, "said": [False] * 4 + [True], "records": [], "lines": 2}
      and b14b["started"] and b14b["looked_again"] and b14b["thread"] == 1,
      lambda: e14b or "the window gone -> %s; the recorder closed -> %s; no recorder -> %s; the thread looked again "
      "after a look that went wrong %s" % (b14b["no_window"], b14b["closed"], b14b["no_recorder"], b14b["looked_again"]))


# ══ D. THE WORDS AND THE KEYS, EACH AS ONE EXACT LIST ════════════════════════════════════════════════════════════════
def numbers_out(line):
    return re.sub(r"\d+(\.\d+)?", "N", line)


WORDS = [
    "[build] the console's own program files cannot be read (FileNotFoundError: [Errno N] No such file or directory). "
    "The version on disk is not known, and the last one read stands. Do not reload the page until they can be: it is "
    "read from the same files.",
    "[build] the console's own program files are read again, after N s",
    "[build] a look at the console's own program files took N s: the drive that holds them was slow to answer. No "
    "state frame waited for it.",
    "[engine] the telemetry loop has stood still for N s, in held_inner (build_look.py:N). No state frame goes out "
    "until it moves. Its calls, innermost first: held_inner (build_look.py:N) < held_outer (build_look.py:N) < _run "
    "(build_look.py:N)",
    "[engine] the telemetry loop runs again: that pass took N s",
    "[engine] the telemetry loop has stood still for N s. No state frame goes out until it moves.",
]
words, e15 = guarded(lambda: [numbers_out(line) for line in b10["lines"] + b10["slow_line"] + b11["lines"]
                              + b14["unplaced_line"]])
check("15. the lines an operator reads on the console's window, numbers aside: the files out of reach, read again, a "
      "slow look, the loop standing still (with its place, and with none) and running again - one exact list",
      lambda: e15 is None and words == WORDS,
      lambda: e15 or "; ".join("line %d differs: %r" % (i + 1, got) for i, (got, want) in enumerate(zip(words, WORDS))
                               if got != want) or "%d lines, %d wanted" % (len(words), len(WORDS)))

KEYS = {"build_unread": ["why"], "build_read": ["after_s", "on_disk"], "build_look_slow": ["read", "s"],
        "loop_stall": ["in", "s", "where"], "loop_stall_end": ["s"]}
keys, e16 = guarded(lambda: {kind: sorted(fields) for kind, fields in
                             b10["read_again"][0] + b10["slow"] + b11["records"]})
check("16. the five records and the keys each carries, one exact list - the same five kinds the real console wrote, "
      "and no other",
      lambda: e16 is None and keys == KEYS and sorted(set(seen["every_record"])) == sorted(KEYS),
      lambda: e16 or "in this process: %s; from the real console: %s" % (keys, sorted(set(seen.get("every_record") or []))))

MEASURES = {"BUILD_RECHECK_S": 5.0, "BUILD_PAGE_WAIT_S": 2.0, "BUILD_LOOK_SLOW_S": 2.0, "BUILD_WHY_MAX": 160,
            "LOOP_STALL_S": 2.0, "LOOP_WATCH_S": 0.5, "LOOP_WHERE_MAX": 12}
measures, e17 = guarded(lambda: {name: getattr(_C, name) for name in MEASURES})
check("17. the measures the manuals give, one exact list: how often the files are looked at, a page's wait for a look "
      "in flight, a slow look, the most of a refusal that is kept; a stall, the loop watch's own period, the calls "
      "it names",
      lambda: e17 is None and measures == MEASURES,
      lambda: e17 or "%s" % ({name: (measures.get(name), want) for name, want in MEASURES.items()
                              if measures.get(name) != want} or measures,))

DRIVE.uninstall()
print("\n" + ("%d CHECK(S) FAILED (%d ran)" % (fails, ran) if fails else "all checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
