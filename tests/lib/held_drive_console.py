"""tests/lib/held_drive_console.py - a drive a test can hold or have refuse, and a real console run over one.

NOT A SUITE (the hook runs tests/*.py, and this file lives one level down): tests/build_look.py uses both halves.

THE DRIVE. `Drive(folder).install()` puts a gate in front of the three calls the console makes to look at its own
program files - os.listdir, os.stat and open - for paths inside `folder` and nowhere else. With no rule set every call
goes straight through. `hold(seconds)` makes each call wait, as a drive that has stopped answering does;
`refuse(...)` makes each call fail at once, as a drive that has gone does; `rule = fn` decides call by call. The gate
counts every call by the thread that made it, which is how a check shows that a thread never went to the drive.

THE CONSOLE. Run as a program, this file starts a REAL console in this process - its own main(), its own 4 Hz loop, its
own HTTP server - with the console's build watch pointed at a small folder of stand-in program files, and that folder
behind a Drive. A driver thread then does what a page and an operator would, over HTTP, while it takes the drive away
and gives it back, and writes what it measured to a JSON file. It asserts nothing: tests/build_look.py reads the file.
It uses nothing of the console that the fix under test added (the folder, BUILD_RECHECK_S and the recorder's `event`
are all older), so it measures a console from before the fix as readily, and that is how the suite's checks are
shown to fail on the old code.

    python tests/lib/held_drive_console.py CONSOLE_PY OUT_JSON PROGRAM_FOLDER [the console's own arguments ...]

The console is given the arguments after the third, so the suite hands it a state folder of its own and
--no-keep-awake through ConsoleState.args() (tests/state_dir.py). Nothing beside the program is written.
"""
import builtins
import errno
import importlib.util
import json
import os
import re
import socket
import sys
import threading
import time
import traceback
import urllib.error
import urllib.request

RECHECK_S = 0.5              # the console's BUILD_RECHECK_S for the run: a look at the files twice a second
PAGE_WAIT_S = 0.5            # ... and its BUILD_PAGE_WAIT_S: how long a request for the page waits for a look in flight
BASE_S = 1.5                 # she runs this long before anything is taken away, so the passes before are known
HOLD_S = 7.0                 # how long the drive is held
ASK_AFTER_S = 1.0            # into the hold: the moment a Stop, the state and the page are asked for
SETTLE_S = 1.5               # after the drive is given back
REFUSE_S = 2.5               # how long the drive refuses: five looks at RECHECK_S
STALL_S = 4.5                # how long the loop's own thread is made to wait: over twice the console's LOOP_STALL_S
LIMIT_S = 150.0              # the whole run ends by then, whatever happened

PROGRAM_FILES = {"asv_console.py": "print('the program')\n",
                 os.path.join("static", "asv.html"): "<!doctype html>\n<title>the page</title>\n",
                 os.path.join("static", "js", "a.js"): "export const a = 1;\n",
                 os.path.join("static", "js", "b.js"): "export const b = 2;\n"}


def make_program(folder):
    """A small stand-in for the console's program folder: its Python, a page and two page modules."""
    for name, text in PROGRAM_FILES.items():
        path = os.path.join(folder, name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
    return folder


class Drive:
    """The drive under one folder (see the header). `rule(call, tail, n)` is asked before each call to a path in the
    folder: `call` is "listdir", "stat" or "open", `tail` the path below the folder with forward slashes ("" for the
    folder itself), `n` the count of calls since the rule was set. It may wait, and it answers None (the call goes
    through) or an exception (the call raises it)."""

    def __init__(self, folder):
        self.folder = os.path.normcase(os.path.abspath(folder))
        self.lock = threading.Lock()
        self.rule = None
        self.n = 0                    # calls since the rule in force was set
        self.by_thread = {}           # thread name -> calls it made to the folder, rule or no rule
        self._free = None             # the event a held call waits on
        self._real = None

    # -- which paths are the drive's ---------------------------------------------------------------------------------- #
    def tail(self, path):
        """The path below the folder, or None for anything that is not inside it (a descriptor, another folder)."""
        if isinstance(path, int):
            return None
        try:
            text = os.fspath(path)
        except TypeError:
            return None
        if isinstance(text, bytes):
            text = os.fsdecode(text)
        text = os.path.normcase(os.path.abspath(text))
        if text == self.folder:
            return ""
        if text.startswith(self.folder + os.sep):
            return text[len(self.folder) + 1:].replace(os.sep, "/")
        return None

    def gate(self, call, path):
        tail = self.tail(path)
        if tail is None:
            return
        name = threading.current_thread().name
        with self.lock:
            self.by_thread[name] = self.by_thread.get(name, 0) + 1
            rule = self.rule
            if rule is None:
                return
            self.n += 1
            n = self.n
        verdict = rule(call, tail, n)
        if isinstance(verdict, BaseException):
            raise verdict

    # -- the rules a test sets ---------------------------------------------------------------------------------------- #
    def set_rule(self, rule):
        with self.lock:
            self.rule, self.n = rule, 0

    def hold(self, seconds):
        """Every call waits until free(), or for `seconds` from now: a drive that has stopped answering."""
        freed = threading.Event()
        until = time.perf_counter() + seconds

        def rule(call, tail, n):
            freed.wait(max(0.0, until - time.perf_counter()))
            return None
        self._free = freed
        self.set_rule(rule)

    def absent(self, tail=""):
        """What the system raises for a file that is not there, naming the path as the system does."""
        return FileNotFoundError(errno.ENOENT, "No such file or directory", os.path.join(self.folder, tail))

    def refuse(self, make_error=None):
        """Every call fails at once: a drive that has gone. `make_error(tail)` builds the error; absent() otherwise."""
        make = make_error or self.absent
        self.set_rule(lambda call, tail, n: make(tail))

    def free(self):
        """The drive answers again, and every call held is let go."""
        self.set_rule(None)
        if self._free is not None:
            self._free.set()

    def calls_by(self, prefix=""):
        """{thread name: calls} for the threads whose name starts with `prefix`."""
        with self.lock:
            return {name: n for name, n in self.by_thread.items() if name.startswith(prefix)}

    def forget(self):
        with self.lock:
            self.by_thread.clear()

    # -- in front of the three calls ---------------------------------------------------------------------------------- #
    def install(self):
        real_listdir, real_stat, real_open = os.listdir, os.stat, builtins.open
        drive = self

        def listdir(path="."):
            drive.gate("listdir", path)
            return real_listdir(path)

        def stat(path, *args, **kwargs):
            drive.gate("stat", path)
            return real_stat(path, *args, **kwargs)

        def open_(file, *args, **kwargs):
            drive.gate("open", file)
            return real_open(file, *args, **kwargs)

        self._real = (real_listdir, real_stat, real_open)
        os.listdir, os.stat, builtins.open = listdir, stat, open_
        return self

    def uninstall(self):
        if self._real is not None:
            os.listdir, os.stat, builtins.open = self._real
            self._real = None


# ══ THE CONSOLE, RUN OVER A DRIVE ════════════════════════════════════════════════════════════════════════════════════
def _free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def _ask(port, path, body=None, timeout=30.0, raw=False):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request("http://127.0.0.1:%d%s" % (port, path), data=data,
                                 headers={"Content-Type": "application/json"} if data else {})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        text = r.read().decode("utf-8", "replace")
    return text if raw else json.loads(text)


def _page_build(port, timeout=30.0):
    """The fingerprint the page was served with (tests/build_id.py reads it the same way)."""
    m = re.search(r'const PAGE_BUILD = "([^"]*)";', _ask(port, "/", timeout=timeout, raw=True))
    return m.group(1) if m else None


def _timed(fn):
    """(seconds, answer or the error's words) of one call."""
    began = time.perf_counter()
    try:
        answer = fn()
    except Exception as e:                    # noqa: BLE001 - a refusal or a time-out is a measurement here
        answer = "FAILED %s: %s" % (type(e).__name__, e)
    return round(time.perf_counter() - began, 3), answer


class Run:
    """What the console did, as the wrappers below saw it."""

    def __init__(self):
        self.passes = []              # [the clock at its start, seconds] of every pass of the 4 Hz loop that ended
        self.begun = None             # the clock at the start of the pass in flight
        self.loop_thread = None       # the name of the loop's own thread
        self.said = []                # [the clock, kind, fields] of every build_* and loop_* record handed to the recorder
        self.frames = []              # [the clock on arrival, build_on_disk, build_unread] of every state frame streamed
        self.stall_until = 0.0        # the loop's thread waits in held_home until then

    def longest_pass(self, since, until):
        """The longest pass that began in [since, until], with the pass still in flight counted as far as it has got."""
        took = [s for at, s in list(self.passes) if since <= at <= until]
        begun = self.begun
        if begun is not None and since <= begun <= until:
            took.append(time.perf_counter() - begun)
        return round(max(took), 3) if took else None

    def frames_in(self, since, until):
        return [f for f in list(self.frames) if since <= f[0] <= until]


def _stream(port, run):
    """Every state frame the console streams, with when it arrived."""
    try:
        with urllib.request.urlopen("http://127.0.0.1:%d/events" % port, timeout=LIMIT_S) as events:
            for line in events:
                if not line.startswith(b"data: "):
                    continue
                try:
                    ev = json.loads(line[6:])
                except ValueError:
                    continue
                if isinstance(ev, dict) and ev.get("type") == "state":
                    run.frames.append([time.perf_counter(), ev.get("build_on_disk"), ev.get("build_unread")])
    except Exception:                         # noqa: BLE001 - the stream ends with the console
        pass


def _script(module, drive, port, folder, run):
    """What an operator's page would do, in order, with the drive taken away and given back. Returns what was seen."""
    out = {"up": False}
    for _ in range(240):
        try:
            _ask(port, "/api/state", timeout=2.0)
            out["up"] = True
            break
        except Exception:                     # noqa: BLE001
            time.sleep(0.25)
    if not out["up"]:
        return out
    threading.Thread(target=_stream, args=(port, run), name="frames", daemon=True).start()
    s = _ask(port, "/api/state")
    build = s.get("build")
    out["start"] = {"build": build, "on_disk": s.get("build_on_disk"), "has_unread": "build_unread" in s,
                    "unread": s.get("build_unread"), "page": _page_build(port),
                    "threads": sorted(t.name for t in threading.enumerate())}

    # she is armed and sent on her way, so the Stop below has a run to stop
    _ask(port, "/api/cmd/arm", {"on": True})
    fix = None
    for _ in range(80):
        status = _ask(port, "/api/state").get("status") or {}
        if status.get("lat_deg") is not None and status.get("lon_deg") is not None:
            fix = (status["lat_deg"], status["lon_deg"])
            break
        time.sleep(0.25)
    if fix is None:
        out["error"] = "no fix from the simulator"
        return out
    _ask(port, "/api/cmd/goto", {"lat": fix[0] + 0.02, "lon": fix[1] + 0.02})
    began = time.perf_counter()
    time.sleep(BASE_S)
    out["before"] = {"longest_pass_s": run.longest_pass(began, time.perf_counter()), "run": _ask(port, "/api/state").get("run")}

    # ── 1. THE DRIVE HELD: every call to the program's folder waits HOLD_S ──────────────────────────────────────────
    said_from = len(run.said)
    t_hold = time.perf_counter()
    drive.hold(HOLD_S)
    time.sleep(ASK_AFTER_S)
    asked = {}

    def asker(name, fn):
        asked[name] = _timed(fn)
    askers = [threading.Thread(target=asker, args=one, daemon=True) for one in (
        ("stop", lambda: _ask(port, "/api/cmd/stop", {})),
        ("state", lambda: _ask(port, "/api/state")),
        ("page", lambda: _page_build(port)))]
    for t in askers:
        t.start()
    for t in askers:
        t.join(40.0)
    while time.perf_counter() < t_hold + HOLD_S:
        time.sleep(0.05)
    t_back = time.perf_counter()
    drive.free()
    time.sleep(SETTLE_S)
    frames = run.frames_in(t_hold, t_back)
    waits = [later[0] - earlier[0] for earlier, later in zip(frames, frames[1:])]
    stop_s, stop_answer = asked.get("stop", (None, "never asked"))
    state_s, state_answer = asked.get("state", (None, "never asked"))
    page_s, page_answer = asked.get("page", (None, "never asked"))
    out["held"] = {
        "hold_s": HOLD_S, "longest_pass_s": run.longest_pass(t_hold - 0.5, t_back),
        "frames": len(frames), "longest_wait_between_frames_s": round(max(waits), 3) if waits else None,
        "stop_s": stop_s, "stop_ok": isinstance(stop_answer, dict) and bool(stop_answer.get("ok")),
        "stop_run": (stop_answer.get("state") or {}).get("run") if isinstance(stop_answer, dict) else str(stop_answer)[:200],
        "state_s": state_s, "state_ok": isinstance(state_answer, dict) and "run" in state_answer,
        "page_s": page_s, "page": page_answer,
        "on_disk_seen": sorted({str(f[1]) for f in frames}),
        "records": [[round(at - t_hold, 2), kind, fields] for at, kind, fields in run.said[said_from:]]}

    # ── 2. THE DRIVE REFUSING: every call to the program's folder fails at once, as with the drive gone ──────────────
    said_from = len(run.said)
    t_ref = time.perf_counter()
    drive.refuse()
    seen, unread_first, unread_after = set(), None, None
    while time.perf_counter() < t_ref + REFUSE_S:
        s = _ask(port, "/api/state")
        seen.add(str(s.get("build_on_disk")))
        if s.get("build_unread") and unread_first is None:
            unread_first, unread_after = s.get("build_unread"), round(time.perf_counter() - t_ref, 2)
        time.sleep(0.15)
    t_back = time.perf_counter()
    drive.free()
    read_again = None
    while time.perf_counter() < t_back + 8.0:
        s = _ask(port, "/api/state")
        seen.add(str(s.get("build_on_disk")))
        if not s.get("build_unread"):
            read_again = round(time.perf_counter() - t_back, 2)
            break
        time.sleep(0.15)
    time.sleep(RECHECK_S * 3)                 # two more looks, both good: they must say nothing more
    out["refused"] = {
        "refuse_s": REFUSE_S, "on_disk_seen": sorted(seen), "unread": unread_first, "unread_after_s": unread_after,
        "read_again_after_s": read_again, "longest_pass_s": run.longest_pass(t_ref, time.perf_counter()),
        "records": [[round(at - t_ref, 2), kind, fields] for at, kind, fields in run.said[said_from:]]}

    # ── 3. A CHANGE ON DISK, AND NO PAGE ASKED: the watch's own thread must find it ─────────────────────────────────
    with open(os.path.join(folder, "static", "js", "c.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("export const c = 3;\n")
    t_change = time.perf_counter()
    moved, moved_after = None, None
    while time.perf_counter() < t_change + 8.0:
        s = _ask(port, "/api/state")
        if s.get("build_on_disk") != build:
            moved, moved_after = s.get("build_on_disk"), round(time.perf_counter() - t_change, 2)
            break
        time.sleep(0.1)
    out["changed"] = {"on_disk": moved, "after_s": moved_after, "build": _ask(port, "/api/state").get("build")}

    # ── 4. A CHANGE, AND THE PAGE ASKED AT ONCE: the page's own look, with the watch's thread parked for an hour ─────
    module.BUILD_RECHECK_S = 3600.0
    time.sleep(RECHECK_S * 2 + 0.5)           # the wait in flight ends, one last look, and the next wait is the hour
    with open(os.path.join(folder, "static", "js", "d.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("export const d = 4;\n")
    stamp = _page_build(port)
    out["page_after_change"] = {"stamp": stamp, "on_disk_before": moved,
                                "on_disk_then": _ask(port, "/api/state").get("build_on_disk")}

    # ── 5. THE LOOP MADE TO STAND STILL: its own thread waits STALL_S inside one pass ───────────────────────────────
    real_home = module.ENGINE.home_provider

    def held_home():
        # THE LOOP'S OWN THREAD WAITS HERE, once: the stall the console's loop watch has to find, and name
        left = run.stall_until - time.perf_counter()
        if left > 0:
            time.sleep(left)
        return real_home() if real_home else None
    said_from = len(run.said)
    module.ENGINE.home_provider = held_home
    t_stall = time.perf_counter()
    run.stall_until = t_stall + STALL_S
    time.sleep(STALL_S + 2.0)
    module.ENGINE.home_provider = real_home
    out["stall"] = {"stall_s": STALL_S, "longest_pass_s": run.longest_pass(t_stall - 0.5, time.perf_counter()),
                    "records": [[round(at - t_stall, 2), kind, fields] for at, kind, fields in run.said[said_from:]]}

    out["loop_thread"] = run.loop_thread
    out["drive_calls_by_thread"] = drive.calls_by()
    out["every_record"] = [kind for _, kind, _ in run.said]
    return out


def main():
    console_path, out_path, folder = sys.argv[1:4]
    console_args = sys.argv[4:]
    app = os.path.dirname(os.path.abspath(console_path))
    make_program(folder)
    drive = Drive(folder).install()
    os.chdir(app)
    sys.path.insert(0, app)
    spec = importlib.util.spec_from_file_location("asv_console", console_path)
    module = importlib.util.module_from_spec(spec)
    sys.modules["asv_console"] = module
    spec.loader.exec_module(module)

    # THE CONSOLE'S BUILD WATCH, POINTED AT THE STAND-IN FOLDER and made to look twice a second
    module.BUILD_RECHECK_S = RECHECK_S
    module.BUILD_PAGE_WAIT_S = PAGE_WAIT_S
    module.BUILD = module.BuildWatch(folder)
    drive.forget()                            # the calls of that first look are not the run's

    run = Run()
    real_event = module.SessionLogger.event

    def event(self, kind, **payload):
        if kind.startswith(("build_", "loop_")):
            run.said.append([time.perf_counter(), kind, dict(payload)])
        return real_event(self, kind, **payload)
    module.SessionLogger.event = event

    real_tick, real_work = module.load_tick, module.load_work

    def timed_tick(clamped):
        run.loop_thread = threading.current_thread().name
        run.begun = time.perf_counter()
        return real_tick(clamped)

    def timed_work(since):
        answer = real_work(since)
        begun, run.begun = run.begun, None
        if begun is not None:
            run.passes.append([begun, time.perf_counter() - begun])
        return answer
    module.load_tick, module.load_work = timed_tick, timed_work

    port = _free_port()

    def driver():
        try:
            out = _script(module, drive, port, folder, run)
        except Exception as e:                # noqa: BLE001 - written down for the suite, which fails on it
            out = {"up": True, "error": "%s: %s" % (type(e).__name__, e), "trace": traceback.format_exc()[-1500:]}
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(out, f, indent=1)
        sys.stdout.flush()
        sys.stderr.flush()
        os._exit(0)

    threading.Thread(target=driver, name="driver", daemon=True).start()
    limit = threading.Timer(LIMIT_S, lambda: os._exit(3))
    limit.daemon = True
    limit.start()
    sys.argv = [console_path, "--sim", "--browser", "none", "--port", str(port), "--no-ais-service"] + console_args
    module.main()


if __name__ == "__main__":
    main()
