#!/usr/bin/env python3
"""tests/state_dir.py - no test writes the operator's own files (review #16, 2026-09-14).

Eighteen suites started a console in the app directory, and the console keeps its plan, comms
settings, port registry, ROC registry and session logs beside the program - so every run of the
pre-commit hook wrote the operator's own files. Most suites "protected" the plan by reading
mission.json when they began and writing it back when they ended, and that write-back is a write of
its own: an edit the operator made in their own console while the hook ran was lost at the
write-back, and with plan revisions (review #10) the write-back also rolled the revision back, so the
operator's page then refused to save. Measured on 2026-09-14: three plan-backup rotations in the app
folder fell inside one hook run, while the operator's console was up.

THE RULE: a console started by a test is given its own state folder (--state-dir, through
tests/lib/console_state.py), and nothing a test does is written beside the program.

    python tests/state_dir.py      # exit 0 = pass, 1 = fail   (stdlib only)

  1.    every suite that starts a console passes a state folder - read out of the source, so a suite
        added later is covered the day it is added.
  1c.   ... and passes --no-keep-awake, in its own list or through ConsoleState.args(): no console a suite
        starts asks Windows to hold the PC running the suites awake (2026-12-13). One launch is allowed
        without it, by name and count (KEEP_AWAKE_ON): tests/http_contract.py 16e-16g, a console never
        armed that reads the default path and proves in its own log that it asked for nothing.
        PROVEN BY MUTATION (2026-12-13) - 4 mutations RUN, each on a fresh copy of tests/ with this suite cut after
        1c, 4 caught by 1c (the unchanged copy passes it):
            the allowance taken away                                       -> 1c (http_contract.py held)
            a second launch in http_contract.py without the flag           -> 1c (one by name, one held)
            a launch in another suite without the flag, its folder kept    -> 1c (log_quiet.py held)
            ConsoleState.args() without the flag                           -> 1c (every suite's launches held)
  2-3b. the flag really moves every file: a console started from a COPY of the program, so even a
        broken flag cannot reach the operator's files, writes its plan, comms settings, port registry,
        ROC registry and session log into the state folder and nothing beside the program - and
        without the flag the same copy DOES write beside the program, so check 3 can see a write there.
        The console answers a log event before the line is in its file (one thread writes the log), and stop() ends it
        with whatever that thread had still to write: the line is waited for before the console is stopped (2026-12-27).
  4-4c. --mission PATH (2026-09-30): the plan alone goes to PATH - read there, saved there with its .bak1 beside it,
        winning over --state-dir for the plan while the comms settings still land in the state folder - and a
        PATH whose folder does not exist yet is given the folder.
  5-5i. THE DEFAULT VESSEL'S FILE DOES NOT LOAD (2026-12-06; Andy, asked 2026-12-05: "Catch it, name the field"): the
        default is applied when the console's module is imported, and one wrong field in its file ended every start
        in a traceback, --vessel naming a good file included. Now the console says which file and which field and
        stops (exit 2), listing the vessels that do load; with --vessel naming a file that loads it starts on that
        hull and says the default's file is broken; it never starts on a hull the arguments did not ask for; a
        program that imports the module gets the same message; a file that is not JSON, and one that is not there,
        stop the same way. And (5g-5i, the review of b664da5) the console's own chart workers still read the chart,
        an importer naming --vessel is told the hull it is on, and the vessels listed as loading never include one
        that has just failed. Here because this suite already starts consoles from a COPY of the program: the file
        broken is the copy's, never the tree's.
PROVEN BY MUTATION - 11 mutations RUN in a scratch clone, 11 killed, no crash:
    the plan / comms settings / port registry not moved         -> 2, 2b, 3 (each)
    the session logs / ROC registry not moved                   -> 2b, 3 (each)
    the logger's folder left at its class-definition default    -> 2b, 3
    --state-dir parsed but never applied                        -> 2, 2b, 3
    the comms settings / port registry not RE-READ              -> 2 (each)
    a suite starts a console without *STATE.args()             -> 1
(and mission_store.py's own re-pointing removed -> its 2, 3, 8, 9, 10)
2b RUN AGAIN with its wait for the log line, 2026-12-27 - checks 2-3b cut out of the suite, on sidecar copies of the console
(ASV_APP). With the log's writer a second behind it passes; with the wait taken out it fails, as it did in the hook. 6
mutations RUN, 6 caught, 2b naming the one file not kept:
    the plan / comms settings / port registry not moved         -> 2, 2b, 3 (each)
    the session logs / ROC registry not moved                   -> 2b, 3 (each)
    a page event answered and never recorded                    -> 2b
5-5f PROVEN BY MUTATION, 2026-12-06 - 13 mutations RUN on a sidecar copy of the console (ASV_APP), 13 caught, none by
a crash of the suite:
    the default loaded unguarded at import again                 -> 5, 5b, 5c, 5d, 5e, 5f
    --vessel not read at import (a good one cannot start)        -> 5b, 5c
    started on the asked hull without a word about the default   -> 5b
    a broken default quietly replaced by the first hull that loads -> 5, 5c, 5d, 5e, 5f
    the message without the field                                -> 5, 5b, 5c, 5d, 5e, 5f
    the message without the file                                 -> 5, 5b, 5c, 5d, 5e, 5f
    the asked vessel's own fault not said                        -> 5c
    the stop exits 0                                             -> 5, 5c, 5d, 5e, 5f
    main's guard gone (on a hull the parser did not choose)      -> 5d
    --vessel=ID not read                                         -> 5b
    --vessel ID (two words) not read                             -> 5c
    the vessels that load not listed                             -> 5
    only a wrong field caught (a missing file is a traceback)    -> 5f

PROVEN BY MUTATION, 2026-12-06 (the fixes of the b664da5 review's findings A-M, and of their own review; Andy,
2026-12-06: "Yes, fix them") - 13 mutations RUN against this suite, each one change in a scratch clone of the tree with
this suite run there as the hook runs it; 13 caught here, none by a throw alone:
  * a chart worker stopped on a broken default (no early return) -> 5g
  * the tile worker's flag alone is a worker                     -> 5g
  * the grid worker's flag alone is a worker                     -> 5g
  * an importer with a worker flag taken for a worker            -> 5h
  * a chart worker prints the stop message                       -> 5g
  * an importer's fallback said nowhere                          -> 5h
  * the console says the fallback here too (twice in all)        -> 5h
  * the importer's note without the fault                        -> 5h
  * the importer's note without the hull                         -> 5h
  * the module's own call says nobody is starting                -> 5g, 5h
  * the default listed among the files that load                 -> 5i
  * the --vessel that just failed listed among them              -> 5i
  * the boot note's old words (not offered in the list)          -> 5b

5j PROVEN BY MUTATION, 2026-12-11 (the operator's "Start step 2 of the plan") - 2 mutations RUN on a sidecar copy of the
tree, this suite run there as the hook runs it; both caught by 5j (the console STARTED on the refused file):
  * no range rules in validate_vessel   -> 5j
  * a hull_cd of 0 allowed              -> 5j
"""

import ast
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

HERE = os.path.dirname(os.path.abspath(__file__))
# (ASV_APP: a sidecar copy of the app, for a console mutation run - 2026-12-06, as tests/run_link_control.py takes
#  one; without it, this tree. The suites this file audits are always this tree's: HERE.)
APP = os.environ.get("ASV_APP") or os.path.join(HERE, "..")
sys.path.insert(0, os.path.join(HERE, "lib"))
from console_state import ConsoleState  # noqa: E402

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


print("State folders - no test writes the operator's own plan, settings or logs:")

# ── 1. every suite that starts a console gives it a state folder ───────────────────────────
# By AST: a Popen CALL whose own argument list names asv_console.py - not a substring anywhere in the
# file, which is how roc_persist.py's first audit put itself in its own audit set.
# ⚠ THIS FILE IS LEFT OUT BY NAME, and on purpose: it starts consoles from a temp COPY of the program,
# one of them WITHOUT the flag - that is check 3b's acceptance case, and it never runs in the app folder.


def console_launches(src):
    try:
        tree = ast.parse(src)
    except SyntaxError:
        return None
    segs = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == "Popen":
            seg = ast.get_source_segment(src, node) or ""
            if "asv_console.py" in seg:
                segs.append(seg)
    return segs


def gives_state(seg, src):
    return '"--state-dir"' in seg or (re.search(r"\*\s*\w+\.args\(\)", seg) is not None
                                      and "ConsoleState(" in src)


launching, bare, unparsed = [], [], []
for fn in sorted(os.listdir(HERE)):
    if not fn.endswith(".py") or fn == os.path.basename(__file__):
        continue
    with open(os.path.join(HERE, fn), "r", encoding="utf-8") as f:
        src = f.read()
    segs = console_launches(src)
    if segs is None:
        unparsed.append(fn)
        continue
    for seg in segs:
        launching.append(fn)
        if not gives_state(seg, src):
            bare.append(fn)
check("1. every suite that starts a console gives it a state folder of its own - none can write the "
      "operator's plan, settings or logs",
      lambda: len(launching) >= 15 and not bare and not unparsed,
      lambda: "%d launches in %d suites%s%s" % (len(launching), len(set(launching)),
                                                 ("; NO state folder: " + ", ".join(bare)) if bare else "",
                                                 ("; could not parse: " + ", ".join(unparsed)) if unparsed else ""))

# ── 1c. ... AND NONE HOLDS THIS PC AWAKE (2026-12-13) ──────────────────────────────────────
# The console asks Windows to keep the PC awake while she is armed or a run is in progress (HostWatch). A console a
# suite starts asks nothing of the PC that runs it: every launch passes --no-keep-awake, in its own argument list or
# through ConsoleState.args() - whose list is asked here too. Wider than check 1: subprocess.run as well as Popen, and
# THIS file's own launches, since a console started from the copy is still a console on this PC.
STATE_ARGS = ConsoleState(prefix="asv_test_keepawake_").args()
# THE ONE LAUNCH ALLOWED WITHOUT THE FLAG, by name and by count: tests/http_contract.py 16e-16g read the path the
# operator runs - keep-awake on - from a console that is never armed and is sent no POST, so it asks Windows for
# nothing, and 16g fails if its log holds a host_awake record of any kind. A second such launch there, or one in any
# other suite, still fails here.
KEEP_AWAKE_ON = {"http_contract.py": 1}


def awake_launches(src):
    tree = ast.parse(src)
    out = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr in ("Popen", "run"):
            seg = ast.get_source_segment(src, node) or ""
            if "asv_console.py" in seg:
                out.append(seg)
    return out


held_by, all_launches, allowed_on = [], 0, []
for fn in sorted(os.listdir(HERE)):
    if not fn.endswith(".py"):
        continue
    with open(os.path.join(HERE, fn), "r", encoding="utf-8") as f:
        src = f.read()
    try:
        segs = awake_launches(src)
    except SyntaxError:
        held_by.append(fn + " (could not parse)")
        continue
    bare_here = 0
    for seg in segs:
        all_launches += 1
        through_state = re.search(r"\*\s*\w+\.args\(\)", seg) is not None and "ConsoleState(" in src \
            and "--no-keep-awake" in STATE_ARGS
        if '"--no-keep-awake"' not in seg and not through_state:
            bare_here += 1
            if bare_here > KEEP_AWAKE_ON.get(fn, 0):
                held_by.append(fn)
            else:
                allowed_on.append(fn)
check("1c. every console a suite starts passes --no-keep-awake - none asks Windows to hold the PC running the suites "
      "awake, armed or not (ConsoleState.args() carries it) - but the one console tests/http_contract.py starts to read "
      "the default path, never armed",
      lambda: all_launches >= 30 and not held_by and "--no-keep-awake" in STATE_ARGS,
      lambda: "%d launches; ConsoleState.args() %s it; without it by name: %s%s" % (
          all_launches, "carries" if "--no-keep-awake" in STATE_ARGS else "does NOT carry",
          ", ".join(allowed_on) or "none", ("; WITHOUT it: " + ", ".join(held_by)) if held_by else ""))

# ── 1b. A TEMP FOLDER A SUITE MAKES, IT REMOVES (review #27, 2026-09-15) ──────────────────
# 190 empty asv_amend_* and asv_mission_store_* folders had piled up in %TEMP%, and five suites made one without ever
# removing it - amend_plan.py's was not even used. By AST, in every suite: each tempfile.mkdtemp() is assigned to a
# plain name, and that name is handed to rmtree (directly, or through atexit.register). JS suites: each
# fs.mkdtempSync() is assigned to a name that reaches fs.rmSync. A folder made inside ConsoleState (tests/lib) is
# removed at exit by the class itself - through atexit.
# os._exit (2026-10-13, Andy: "fix the speed_knots leak too"). os._exit skips atexit, and this check did not know it:
# speed_knots.py registered its rmtree with atexit and ENDED in os._exit, so every run left a folder in %TEMP% (42 by
# then), and stream_fusion.py left two ConsoleState folders a run the same way - both passed here. Now, in a suite that
# calls os._exit outside a function, only a direct rmtree counts, and a ConsoleState must be named and its .dir removed
# by hand. And a CRASH HANDLER that ends in os._exit (the crash guard most suites carry) must itself remove every folder
# the suite made at module level: ofs_s3.py's crashed runs had left two.
def temp_leaks(src):
    tree = ast.parse(src)

    def name_of(node):
        return getattr(node, "attr", getattr(node, "id", None))

    def is_exit(n):
        return isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == "_exit" \
            and getattr(n.func.value, "id", None) == "os"

    def handler(n):
        return isinstance(n, ast.FunctionDef) and any(is_exit(x) for x in ast.walk(n))

    def walk(node, skip):
        # ast.walk, less any crash handler under `node` when `skip`: the normal path's removal is never the handler's
        todo = [node]
        while todo:
            n = todo.pop()
            if skip and n is not node and handler(n):
                continue
            yield n
            todo.extend(ast.iter_child_nodes(n))

    def removed_in(node, skip=False):
        # the names whose folder an rmtree under `node` removes - rmtree(X) or rmtree(X.dir) - and those only an
        # atexit.register(rmtree, X) would
        direct, later = set(), set()
        for n in walk(node, skip):
            if not isinstance(n, ast.Call):
                continue
            args, into = list(n.args), direct
            if name_of(n.func) == "register" and args and name_of(args[0]) == "rmtree":
                args, into = args[1:], later
            elif name_of(n.func) != "rmtree":
                continue
            if args and isinstance(args[0], ast.Attribute) and args[0].attr == "dir" and isinstance(args[0].value, ast.Name):
                into.add(args[0].value.id)
            elif args and isinstance(args[0], ast.Name):
                into.add(args[0].id)
        return direct, later

    def assigned(stmt):
        if isinstance(stmt, ast.Assign) and isinstance(stmt.value, ast.Call) and id(stmt.value) in made \
                and len(stmt.targets) == 1 and isinstance(stmt.targets[0], ast.Name):
            return stmt.targets[0].id
        return None

    made = {id(n): [name_of(n.func), None] for n in ast.walk(tree)
            if isinstance(n, ast.Call) and name_of(n.func) in ("mkdtemp", "ConsoleState")}
    for n in ast.walk(tree):
        if assigned(n):
            made[id(n.value)][1] = assigned(n)
    top = {assigned(s) for s in tree.body} - {None}             # the folders made at module level
    ends_in_exit = any(is_exit(n) for s in tree.body if not isinstance(s, (ast.FunctionDef, ast.ClassDef))
                       for n in ast.walk(s))
    direct, later = removed_in(tree, skip=True)
    leaks = []
    for kind, name in made.values():
        if kind == "ConsoleState" and not ends_in_exit:
            continue                                            # the class's own atexit removes it
        if name is None:
            leaks.append("an unnamed %s()" % kind)
        elif name not in direct and (ends_in_exit or name not in later):
            leaks.append(name + (" (an atexit rmtree, and the suite ends in os._exit)" if name in later or kind == "ConsoleState" else ""))
    for fn in ast.walk(tree):
        if handler(fn):
            for name in sorted(top - removed_in(fn)[0]):
                leaks.append("%s (not removed by %s, which ends in os._exit)" % (name, fn.name))
    return leaks


temp_report = {}
for fn in sorted(os.listdir(HERE)):
    p = os.path.join(HERE, fn)
    if fn.endswith(".py"):
        with open(p, "r", encoding="utf-8") as f:
            src = f.read()
        if "mkdtemp" in src or "ConsoleState(" in src:
            temp_report[fn] = temp_leaks(src)
    elif fn.endswith(".js"):
        with open(p, "r", encoding="utf-8") as f:
            src = f.read()
        names = re.findall(r"(?:const|let|var)\s+(\w+)\s*=\s*fs\.mkdtempSync\(", src)
        if "mkdtempSync(" in src:
            temp_report[fn] = [n for n in names if not re.search(r"rmSync\(\s*%s\b" % re.escape(n), src)] \
                              + (["an unnamed mkdtempSync()"] if src.count("mkdtempSync(") > len(names) else [])
leaky = {k: v for k, v in temp_report.items() if v}
check("1b. every temp folder a suite makes, the suite removes - each mkdtemp is named, and the name reaches rmtree "
      "(or rmSync); in a suite that ends in os._exit, by a direct rmtree (atexit never runs), a ConsoleState's too; and "
      "a crash handler ending in os._exit removes every folder the suite made at module level",
      lambda: len(temp_report) >= 8 and not leaky,
      lambda: "%d suites make temp folders; leaking: %s" % (len(temp_report),
                                                          "; ".join("%s: %s" % (k, ", ".join(v)) for k, v in leaky.items())
                                                          or "none"))

# ── 2-3b. the flag moves every file - proved on a COPY of the program ─────────────────────
COPY = tempfile.mkdtemp(prefix="asv_program_copy_")
# THE PROGRAM'S MODULES ARE THE CONSOLE'S OWN LIST (asv_console.BUILD_PY), read from its source, not restated here: a
# hand-kept list here missed stream_fusion.py (2026-10-07), the copied console died at import, and this suite waited
# out its start loop against a dead port for minutes before failing.
_BUILD_PY = ast.literal_eval(re.search(r"^BUILD_PY = (\([^)]*\))",
                                       open(os.path.join(APP, "asv_console.py"), encoding="utf-8").read(), re.M).group(1))
for name in tuple(_BUILD_PY) + ("ports.default.json",):
    shutil.copy2(os.path.join(APP, name), os.path.join(COPY, name))
for name in ("vessels", "static"):
    shutil.copytree(os.path.join(APP, name), os.path.join(COPY, name))
STATE_FILES = ("mission.json", "comms_config.json", "ports.json", "roc_config.json", "logs")


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def post(port, path, body):
    req = urllib.request.Request("http://127.0.0.1:%d%s" % (port, path), data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")


def start(extra):
    """A console from the COPY, on a free port, logging ON; (port, proc, output file, came up)."""
    port = free_port()
    out = tempfile.TemporaryFile(mode="w+")
    proc = subprocess.Popen([sys.executable, os.path.join(COPY, "asv_console.py"), "--sim", "--browser", "none",
                             "--port", str(port), "--no-ais-service", "--no-tide-window", "--no-weather-window",
                             "--no-keep-awake"] + extra, cwd=COPY, stdout=out, stderr=subprocess.STDOUT)
    up = False
    for _ in range(120):
        try:
            with urllib.request.urlopen("http://127.0.0.1:%d/api/state" % port, timeout=2) as r:
                if (json.loads(r.read().decode()).get("status") or {}).get("lat_deg") is not None:
                    up = True
                    break
        except Exception:
            pass
        time.sleep(0.25)
    return port, proc, out, up


def stop(proc):
    try:
        proc.terminate()
        proc.wait(timeout=10)
    except Exception:
        proc.kill()


def beside_program():
    return sorted(n for n in STATE_FILES if os.path.exists(os.path.join(COPY, n)))


def read(*parts):
    try:
        with open(STATE.path(*parts), "r", encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def log_names():
    folder = STATE.path("logs")
    return sorted(n for n in (os.listdir(folder) if os.path.isdir(folder) else [])
                  if n.startswith("asv_") and n.endswith(".jsonl"))


def probe_logged():
    return any("state_dir_probe" in read("logs", n) for n in log_names())


STATE = ConsoleState()
# SEEDED, so the folder is READ as well as written: three of these files were loaded at import, and a
# console that wrote the folder while still reading beside the program would be two consoles at once.
SEED_PLAN = {"waypoints": [{"lat": 38.70, "lon": -75.10}, {"lat": 38.71, "lon": -75.10}], "lines": []}
with open(STATE.path("mission.json"), "w", encoding="utf-8") as f:
    json.dump(SEED_PLAN, f)
with open(STATE.path("comms_config.json"), "w", encoding="utf-8") as f:
    json.dump({"mode": "starlink", "host": "192.0.2.77", "username": "seeded"}, f)
with open(os.path.join(COPY, "ports.default.json"), "r", encoding="utf-8") as f:
    seed_ports = json.load(f)
seed_ports["active"] = "lewes_de"                     # not the shipped default's active port
with open(STATE.path("ports.json"), "w", encoding="utf-8") as f:
    json.dump(seed_ports, f)
port, proc, out, up = start(STATE.args())
answers, seen = {}, {}
try:
    out.seek(0)
    said = out.read()
    acked = ("keeps its plan, settings and logs in %s" % STATE.dir) in said
    # ONLY once the console has said where its state is does this suite write anything through it.
    if up and acked:
        for route in ("/api/mission", "/api/comms", "/api/ports"):
            with urllib.request.urlopen("http://127.0.0.1:%d%s" % (port, route), timeout=15) as r:
                seen[route] = json.loads(r.read().decode())
        answers["plan"] = post(port, "/api/mission", {"waypoints": [{"lat": 38.79, "lon": -75.16}], "lines": []})
        answers["comms"] = post(port, "/api/comms", {"mode": "wifi", "host": "10.20.30.40",
                                                     "username": "state-dir-test"})
        answers["port"] = post(port, "/api/ports", {"id": "new_castle_nh"})
        answers["roc"] = post(port, "/api/roc", {"op": "add", "kind": "shore", "name": "state-dir-probe",
                                                 "lat": 38.79, "lon": -75.161})
        answers["log"] = post(port, "/api/logevent", {"kind": "state_dir_probe", "data": {"n": 1}})
        give_up = time.monotonic() + 20           # the answer comes before the line is in the file: wait for the line
        while not probe_logged() and time.monotonic() < give_up:
            time.sleep(0.05)
finally:
    stop(proc)

logs = log_names()
plan_in = json.loads(read("mission.json") or "{}")
ports_in = json.loads(read("ports.json") or "{}")
comms_in = json.loads(read("comms_config.json") or "{}")
seen_plan = seen.get("/api/mission") or {}
seen_comms = (seen.get("/api/comms") or {}).get("config") or seen.get("/api/comms") or {}
seen_ports = seen.get("/api/ports") or {}
check("2. a console given --state-dir READS the plan, comms settings and port registry already in that folder",
      lambda: up and acked and len(seen_plan.get("waypoints") or []) == 2
      and seen_comms.get("host") == "192.0.2.77" and seen_ports.get("active") == "lewes_de",
      lambda: "plan waypoints %s, comms host %s, active port %s"
      % (len(seen_plan.get("waypoints") or []), seen_comms.get("host"), seen_ports.get("active")))
kept = {"plan": len(plan_in.get("waypoints") or []) == 1, "comms": comms_in.get("host") == "10.20.30.40",
        "port": ports_in.get("active") == "new_castle_nh", "roc": "state-dir-probe" in read("roc_config.json"),
        "log": probe_logged()}
check("2b. ... and keeps its plan, comms settings, port registry, ROC registry and session log in that folder",
      lambda: up and acked and all(c == 200 for c, _ in answers.values()) and all(kept.values()),
      lambda: "up=%s acked=%s answers=%s; not kept: %s; in the folder: %s, logs %s"
      % (up, acked, {k: c for k, (c, _) in answers.items()}, ", ".join(k for k in kept if not kept[k]) or "none",
         sorted(n for n in os.listdir(STATE.dir)), logs))
check("3. ... and wrote NONE of them beside the program",
      lambda: up and acked and beside_program() == [],
      lambda: "beside the program: %s" % (beside_program() or "nothing"))

port, proc, out, up_b = start(["--no-log"])
try:
    plain = post(port, "/api/mission", {"waypoints": [{"lat": 38.79, "lon": -75.16}], "lines": []}) if up_b else None
finally:
    stop(proc)
check("3b. ... while the same program WITHOUT the flag writes its plan beside itself - so check 3 can see a "
      "write there",
      lambda: up_b and plain and plain[0] == 200 and os.path.exists(os.path.join(COPY, "mission.json")),
      lambda: "came up=%s answer=%s beside the program: %s" % (up_b, plain and plain[0], beside_program()))

# ── THE PLAN'S OWN FILE: --mission PATH (2026-09-30) ──────────────────────────────────────────────────────────────
# The single-file override --ports-config and --roc-config already are, for the plan: given with --state-dir, the
# plan goes to PATH and everything else to the state folder. SEEDED, so the file is READ as well as written - a
# console that saved to PATH while still reading mission.json would be two plans at once.
for n in os.listdir(COPY):                           # 3b's plan beside the program, so 4b can see a write there
    if n.startswith("mission.json"):
        os.remove(os.path.join(COPY, n))
MSTATE = ConsoleState(prefix="asv_test_mission_")
A_DIR = MSTATE.path("state")
PLAN_FILE = MSTATE.path("jobs", "job-7", "plan.json")
os.makedirs(os.path.dirname(PLAN_FILE))
with open(PLAN_FILE, "w", encoding="utf-8") as f:
    json.dump({"waypoints": [{"lat": 38.70, "lon": -75.10}, {"lat": 38.71, "lon": -75.10},
                             {"lat": 38.72, "lon": -75.10}], "lines": []}, f)
NEW_FILE = MSTATE.path("fresh", "deeper", "plan.json")     # its folder does not exist yet


def jload(p):
    try:
        with open(p, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


m_seen, m_answers, m_said = {}, {}, ""
port, proc, out, up_m = start(["--state-dir", A_DIR, "--mission", PLAN_FILE])
try:
    out.seek(0)
    m_said = out.read()
    if up_m:
        with urllib.request.urlopen("http://127.0.0.1:%d/api/mission" % port, timeout=15) as r:
            m_seen = json.loads(r.read().decode())
        m_answers["plan"] = post(port, "/api/mission", {"waypoints": [{"lat": 38.79, "lon": -75.16}], "lines": []})
        m_answers["comms"] = post(port, "/api/comms", {"mode": "wifi", "host": "10.20.30.41",
                                                       "username": "mission-test"})
finally:
    stop(proc)
in_file, in_bak = jload(PLAN_FILE), jload(PLAN_FILE + ".bak1")
check("4. a console given --mission PATH READS its plan there and SAVES it there, the plan it replaced kept beside it "
      "(.bak1) - with --state-dir given too, so the single-file flag is seen to win for the plan",
      lambda: up_m and ("keeps its plan in %s" % os.path.abspath(PLAN_FILE)) in m_said
      and len(m_seen.get("waypoints") or []) == 3 and m_answers.get("plan", (0,))[0] == 200
      and len(in_file.get("waypoints") or []) == 1 and len(in_bak.get("waypoints") or []) == 3,
      lambda: "up=%s said-where=%s read %d wpts, saved %s; the file now %d wpts, .bak1 %d wpts"
      % (up_m, ("keeps its plan in %s" % os.path.abspath(PLAN_FILE)) in m_said, len(m_seen.get("waypoints") or []),
         m_answers.get("plan", (None,))[0], len(in_file.get("waypoints") or []), len(in_bak.get("waypoints") or [])))
check("4b. ... and nothing else moved with it: no plan in the state folder or beside the program, while the comms "
      "settings still land in the state folder",
      lambda: up_m and not any(n.startswith("mission.json") for n in os.listdir(A_DIR))
      and "mission.json" not in beside_program() and m_answers.get("comms", (0,))[0] == 200
      and jload(os.path.join(A_DIR, "comms_config.json")).get("host") == "10.20.30.41",
      lambda: "state folder %s; beside the program %s; comms %s"
      % (sorted(os.listdir(A_DIR)) if os.path.isdir(A_DIR) else "missing", beside_program() or "nothing",
         jload(os.path.join(A_DIR, "comms_config.json")).get("host")))
port, proc, out, up_n = start(["--state-dir", A_DIR, "--mission", NEW_FILE, "--no-log"])
try:
    fresh = post(port, "/api/mission", {"waypoints": [{"lat": 38.80, "lon": -75.17}], "lines": []}) if up_n else None
finally:
    stop(proc)
check("4c. ... and a --mission path whose folder does not exist yet is given the folder and starts with no plan, "
      "as a fresh app folder does - the plan saved lands there",
      lambda: up_n and fresh and fresh[0] == 200 and len(jload(NEW_FILE).get("waypoints") or []) == 1,
      lambda: "came up=%s answer=%s; the file %s" % (up_n, fresh and fresh[0], jload(NEW_FILE) or "missing"))

# ── 5-5i. THE DEFAULT VESSEL'S FILE DOES NOT LOAD (Andy, asked 2026-12-05: "Catch it, name the field") ────────────────
# The default vessel is applied when the console's module is IMPORTED, before main() has read an argument, and that
# load was unguarded: one wrong field in vessels/<default>.json ended every start in a traceback - `--vessel` naming a
# good file included, because the default was loaded first whatever was asked. Now (asv_console.boot_vessel): no
# traceback, and the file and the field are named. With --vessel naming a file that loads, the console starts on
# that hull and says the default's file is broken; with none, it stops (exit 2) with the message. Here because this
# suite already starts consoles from a COPY of the program: the file broken below is the COPY's, never the tree's.
with open(os.path.join(APP, "asv_console.py"), "r", encoding="utf-8") as f:
    DEFAULT_ID = re.search(r'^DEFAULT_VESSEL_ID = "([^"]+)"', f.read(), re.M).group(1)
DEF_FILE = os.path.join(COPY, "vessels", DEFAULT_ID + ".json")
with open(DEF_FILE, "r", encoding="utf-8") as f:
    DEF_TEXT = f.read()
OTHER_ID = next(n[:-5] for n in sorted(os.listdir(os.path.join(COPY, "vessels")))
                if n.endswith(".json") and n[:-5] != DEFAULT_ID)
with open(os.path.join(COPY, "vessels", OTHER_ID + ".json"), "r", encoding="utf-8") as f:
    OTHER_INNER = json.load(f)["id"]
VSTATE = ConsoleState(prefix="asv_test_vesselboot_")
QUIET = ["--no-log"] + VSTATE.args()


def write_default(text):
    if text is None:
        os.remove(DEF_FILE)
    else:
        with open(DEF_FILE, "w", encoding="utf-8") as f:
            f.write(text)


def run_to_end(argv, limit=90):
    """A program started in the COPY and left to END BY ITSELF: (its exit code - None when it was still running at
    the limit and had to be stopped - and everything it printed)."""
    o = tempfile.TemporaryFile(mode="w+")
    pr = subprocess.Popen([sys.executable] + argv, cwd=COPY, stdout=o, stderr=subprocess.STDOUT)
    try:
        code = pr.wait(timeout=limit)
    except subprocess.TimeoutExpired:
        code = None
        stop(pr)
    o.seek(0)
    return code, o.read()


def console_to_end(extra):
    return run_to_end([os.path.join(COPY, "asv_console.py"), "--sim", "--browser", "none", "--port", str(free_port()),
                       "--no-ais-service", "--no-tide-window", "--no-weather-window"] + QUIET + extra)


_bad = json.loads(DEF_TEXT)
_bad["hull"]["loa_m"] = "seven"                      # a wrong type: validate_vessel names the field
write_default(json.dumps(_bad))
NAMES_IT = "vessels/%s.json" % DEFAULT_ID
c_none, o_none = console_to_end([])
check("5. THE DEFAULT VESSEL'S FILE BROKEN, and no --vessel: the console STOPS (exit 2) saying which file and which "
      "field, and which vessels do load - no traceback",
      lambda: c_none == 2 and "Traceback" not in o_none and "cannot start" in o_none and NAMES_IT in o_none
      and "'hull.loa_m'" in o_none and "'seven'" in o_none and ("--vessel ID" in o_none) and OTHER_ID in o_none,
      lambda: "exit %s; said: %s" % (c_none, " | ".join(o_none.strip().splitlines()[-3:])[:400]))

port, proc, out, up_v = start(QUIET + ["--vessel=" + OTHER_ID])
try:
    active = None
    if up_v:
        with urllib.request.urlopen("http://127.0.0.1:%d/api/vessels" % port, timeout=15) as r:
            active = json.loads(r.read().decode()).get("active")
finally:
    stop(proc)
out.seek(0)
o_other = out.read()
check("5b. ... with --vessel naming a file that LOADS, it STARTS on that hull - and says the default's file is "
      "broken, the file and the field named, and not to switch to it until it is fixed - no traceback",
      lambda: up_v and active == OTHER_INNER and "Traceback" not in o_other and "[vessel] NOTE:" in o_other
      and NAMES_IT in o_other and "'hull.loa_m'" in o_other and ("Started on --vessel %s" % OTHER_ID) in o_other
      and "Do not switch to the default until its file is fixed." in o_other,
      lambda: "came up=%s on %s (asked %s); said: %s"
      % (up_v, active, OTHER_ID, " | ".join(l for l in o_other.splitlines() if "[vessel]" in l)[:300] or "nothing of it"))

c_both, o_both = console_to_end(["--vessel", "no_such_hull"])
check("5c. ... with --vessel naming a file that does NOT load either, it stops (exit 2) naming BOTH faults - no "
      "traceback, and no console quietly on some third hull",
      lambda: c_both == 2 and "Traceback" not in o_both and NAMES_IT in o_both and "'hull.loa_m'" in o_both
      and "--vessel no_such_hull" in o_both and "could not be loaded either" in o_both and "no_such_hull.json" in o_both,
      lambda: "exit %s; said: %s" % (c_both, " | ".join(o_both.strip().splitlines()[-3:])[:500]))

c_abbr, o_abbr = console_to_end(["--vessel", OTHER_ID, "--vess", DEFAULT_ID])
c_same, o_same = console_to_end(["--vessel", DEFAULT_ID])
check("5d. ... and it never starts on a hull the arguments did not ask for: --vessel naming the default itself, or "
      "arguments that come to the default as the console's own parser reads them (an abbreviated flag given last), "
      "stop the same way",
      lambda: c_same == 2 and "Traceback" not in o_same and NAMES_IT in o_same and "'hull.loa_m'" in o_same
      and c_abbr == 2 and "Traceback" not in o_abbr and "cannot start" in o_abbr and NAMES_IT in o_abbr,
      lambda: "the default named: exit %s | abbreviated flag last: exit %s; said: %s"
      % (c_same, c_abbr, " | ".join(o_abbr.strip().splitlines()[-2:])[:300]))

c_imp, o_imp = run_to_end(["-c", "import asv_console; print('IMPORTED on', asv_console.VESSEL['id'])"])
check("5e. a PROGRAM THAT IMPORTS the console's module gets the same message in place of the traceback, and no "
      "module quietly on another hull",
      lambda: c_imp == 2 and "Traceback" not in o_imp and "IMPORTED" not in o_imp and NAMES_IT in o_imp
      and "'hull.loa_m'" in o_imp,
      lambda: "exit %s; said: %s" % (c_imp, " | ".join(o_imp.strip().splitlines()[-2:])[:300]))

# ── 5g. A BROKEN DEFAULT DOES NOT STOP THE CONSOLE'S OWN CHART WORKERS (the review of b664da5) ────────────────────────
# THE CONSOLE'S OWN CHART WORKERS (the finding: started on --vessel with the default broken, every child the console
# runs for a chart died at the import's vessel guard, exit 2). Each is run here as the console runs it
# (_enc_tile_build_child, _grid_make), from the COPY whose default is broken; NOAA stood in for by ASV_ENC_TILE_FAKE.
WENC = os.path.join(COPY, "worker_enc")
os.makedirs(WENC)
W_TILE = [-70.75, 43.0, -70.5, 43.25]
W_ARG = "--tile=" + ",".join(repr(float(v)) for v in W_TILE)


def w_sq(W, S, E, N):
    return [[W, S], [E, S], [E, N], [W, N], [W, S]]


W_FAKE = {"coverage": {"enc_harbour": [[w_sq(-70.70, 43.05, -70.55, 43.20)]],
                       "enc_coastal": [[w_sq(-70.75, 43.0, -69.25, 43.25)]]},
          "features": {"enc_harbour": [{"role": "dock", "cls": "Shoreline_Construction_area", "props": {}, "oid": 1,
                                        "geometry": {"type": "Polygon", "coordinates": [w_sq(-70.66, 43.10, -70.659, 43.101)]}}],
                       "enc_coastal": [{"role": "land", "cls": "Land_Area", "props": {}, "oid": 2,
                                        "geometry": {"type": "Polygon", "coordinates": [w_sq(-70.74, 43.11, -70.51, 43.14)]}}]}}
with open(os.path.join(WENC, "fake.json"), "w", encoding="utf-8") as f:
    json.dump(W_FAKE, f)
W_OUT, W_GRID = os.path.join(WENC, "tile.build"), os.path.join(WENC, "grid.build")
os.environ["ASV_ENC_TILE_FAKE"] = os.path.join(WENC, "fake.json")
try:
    c_tw, o_tw = run_to_end([os.path.join(COPY, "asv_console.py"), "--enc-tile-worker", W_ARG, "--enc-dir", WENC,
                             "--out", W_OUT, "--grid-out", W_GRID, "--enc-source", "encdirect"])
finally:
    os.environ.pop("ASV_ENC_TILE_FAKE", None)
try:
    with open(W_OUT, "r", encoding="utf-8") as f:
        w_head = json.loads(f.readline())
except (OSError, ValueError):
    w_head = {}
c_gw, o_gw = run_to_end([os.path.join(COPY, "asv_console.py"), "--enc-grid-worker", W_ARG,
                         "--enc-dir", os.path.join(WENC, "none_cached"), "--out", os.path.join(WENC, "g2.build")])
check("5g. ... and the console's OWN CHART WORKERS still read the chart: the tile worker run as the console runs it "
      "builds the tile whole and its grid, and the grid worker answers for itself (exit 4: that tile is not cached) "
      "- neither stops at the vessel guard, and neither says 'cannot start' in the console's window",
      lambda: c_tw == 0 and w_head.get("complete") is True and w_head.get("n", 0) > 0 and os.path.exists(W_GRID)
      and c_gw == 4 and "cannot start" not in o_tw + o_gw and "[vessel]" not in o_tw + o_gw
      and "Traceback" not in o_tw + o_gw,
      lambda: "tile worker exit %s (complete %s, %s features, grid %s) | grid worker exit %s | said: %s"
      % (c_tw, w_head.get("complete"), w_head.get("n"), os.path.exists(W_GRID), c_gw,
         " | ".join((o_tw + o_gw).strip().splitlines()[-2:])[:300] or "nothing"))

# ── 5h. A PROGRAM THAT IMPORTS THE MODULE IS TOLD WHICH HULL IT IS ON (the review of b664da5) ─────────────────────────
# boot_vessel let a program that imports the module, naming --vessel on its own command line, run on that
# hull without a word: main() says the fault, and main() never runs in an importer. It is said on stderr now
# (an importer's stdout may be parsed). An importer whose first argument is a worker flag is still an importer
# (`__name__` decides), so it stops as one.
IMP = "import asv_console as C; print('IMPORTED on', C.VESSEL['id'])"
c_wimp, o_wimp = run_to_end(["-c", IMP, "--enc-tile-worker"])
c_vimp, o_vimp = run_to_end(["-c", IMP, "--vessel", OTHER_ID])
check("5h. a PROGRAM THAT IMPORTS the module and names --vessel on its own command line is on that hull and SAYS so "
      "(the default's file and field, the hull it is on, not the default) - where the console says it once; and an "
      "importer is never taken for a chart worker",
      lambda: c_vimp == 0 and ("IMPORTED on %s" % OTHER_INNER) in o_vimp and "[vessel] NOTE:" in o_vimp
      and NAMES_IT in o_vimp and "'hull.loa_m'" in o_vimp and ("--vessel %s" % OTHER_ID) in o_vimp
      and "not on the default" in o_vimp and o_other.count("[vessel] NOTE:") == 1
      and c_wimp == 2 and "IMPORTED" not in o_wimp and "cannot start" in o_wimp,
      lambda: "--vessel: exit %s, said %r | the console's NOTEs %d | worker flag: exit %s"
      % (c_vimp, " ".join(o_vimp.split())[:260], o_other.count("[vessel] NOTE:"), c_wimp))

write_default(DEF_TEXT[: len(DEF_TEXT) // 2])       # not JSON at all: half the file
c_json, o_json = console_to_end([])
write_default(None)                                  # and no file
c_gone, o_gone = console_to_end([])
write_default(DEF_TEXT)                              # THE CONTROL: the file as shipped - the stop was the file's
c_ok, o_ok = run_to_end(["-c", "import asv_console as C; print('IMPORTED on', C.VESSEL['id'], C.VESSEL_BOOT_FAULT)"])
check("5f. a default file that is not JSON, and one that is NOT THERE, stop the same way, each named - and with the "
      "file as shipped the same program imports on the default with no fault to report",
      lambda: c_json == 2 and "Traceback" not in o_json and NAMES_IT in o_json and "invalid JSON" in o_json
      and c_gone == 2 and "Traceback" not in o_gone and NAMES_IT in o_gone and (DEFAULT_ID + ".json") in o_gone
      and c_ok == 0 and ("IMPORTED on %s None" % json.loads(DEF_TEXT)["id"]) in o_ok,
      lambda: "not JSON: exit %s (%s) | missing: exit %s (%s) | as shipped: exit %s (%s)"
      % (c_json, " ".join(o_json.split())[:110], c_gone, " ".join(o_gone.split())[:110], c_ok,
         " ".join(o_ok.split())[-60:]))

# ── 5i. THE VESSELS LISTED AS LOADING NEVER INCLUDE ONE THAT HAS JUST FAILED (the review of b664da5) ──────────────────
# loadable_vessel_ids reads and validates, so a default - or a --vessel hull - that passes the file's checks
# and cannot be APPLIED was offered as a file that loads. apply_vessel is made to refuse both here.
with open(DEF_FILE, "r", encoding="utf-8") as f:
    DEF_INNER = json.load(f)["id"]
BOOT_BOTH_FAIL = ("import asv_console as C\n"
                  "real = C.apply_vessel\n"
                  "def refuse(v):\n"
                  "    if v['id'] in (%r, %r):\n"
                  "        raise ValueError('could not convert string to float: ' + repr('sea trial'))\n"
                  "    return real(v)\n"
                  "C.apply_vessel = refuse\n"
                  "C.boot_vessel(['--vessel', %r])\n") % (DEF_INNER, OTHER_INNER, OTHER_ID)
c_app, o_app = run_to_end(["-c", BOOT_BOTH_FAIL])
_m = re.search(r"the files that load: ([^)]*)\)", o_app)
listed = _m.group(1).split(", ") if _m else []
check("5i. a default that passes the file's checks but cannot be APPLIED, and a --vessel hull the same: the stop names "
      "both faults and lists the files that load WITHOUT those two - it never offers a file that has just failed",
      lambda: c_app == 2 and "Traceback" not in o_app and "could not be loaded either" in o_app and listed
      and DEFAULT_ID not in listed and OTHER_ID not in listed,
      lambda: "exit %s; the files that load: %s" % (c_app, listed or " ".join(o_app.split())[-200:]))

# ── 5j. --vessel NAMING A FILE THAT DOES NOT LOAD, OVER A HEALTHY DEFAULT (2026-12-11; the vessel-file audit of
# 2026-12-07: "no suite covers main()'s own --vessel refusal with a healthy default"). main() stops with exit 2, saying
# which vessel and why in the validator's own words - never a traceback, never quietly on the default. The file here is
# refused by a rule of 2026-12-11 (a drag coefficient of 0, which the simulator's leeway divides by: it loaded, and
# the console STARTED on it), and the second names no file at all.
_probe = json.loads(DEF_TEXT)
_probe["id"] = "refused_probe"
_probe["hull"]["hull_cd"] = 0
PROBE_FILE = os.path.join(COPY, "vessels", "refused_probe.json")
with open(PROBE_FILE, "w", encoding="utf-8") as f:
    json.dump(_probe, f)
c_rule, o_rule = console_to_end(["--vessel", "refused_probe"])
c_none5j, o_none5j = console_to_end(["--vessel=no_such_hull"])
os.remove(PROBE_FILE)
check("5j. OVER A HEALTHY DEFAULT, --vessel naming a file that is REFUSED stops the start (exit 2) saying the vessel, "
      "the file and the field in the validator's words (a hull_cd of 0: it used to start); one naming no file stops "
      "the same, saying so - no traceback, never on the default",
      lambda: c_rule == 2 and "Traceback" not in o_rule and "vessel 'refused_probe' could not be loaded" in o_rule
      and "refused_probe.json: hull.hull_cd must be a number > 0 (got 0)" in o_rule
      and c_none5j == 2 and "Traceback" not in o_none5j and "vessel 'no_such_hull' could not be loaded" in o_none5j,
      lambda: "refused: exit %s (%s) | no file: exit %s (%s)" % (c_rule, " ".join(o_rule.split())[-160:], c_none5j,
                                                                 " ".join(o_none5j.split())[-120:]))

shutil.rmtree(COPY, ignore_errors=True)
print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails else ("\nall checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
