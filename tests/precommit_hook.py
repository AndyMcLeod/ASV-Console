"""tests/precommit_hook.py - the commit gate has no gaps (review #17, 2026-09-15).

WHAT WAS WRONG WITH IT:
  * its list of paths that count had drifted: a commit touching only currents.py, a vessels/*.json file or
    ports.default.json ran NO suites;
  * two failure-advice entries were written twice, so the second copy of each could never be shown - and ten
    suites had none at all;
  * a suite that hung held the commit for ever;
  * and eleven suites failed a commit whenever the console's output merely CONTAINED "Error": a DNS hiccup
    made it print "[ports] geocoder unreachable: URLError: ..." and a commit with nothing wrong was blocked.

HOW THIS IS PROVED: a copy of the real hook is run in a temp folder holding a probe suite, with a stand-in `git`
on PATH that answers `git diff --cached --name-only` with the staged names under test - so the hook's own sh
decides, and nothing is committed anywhere.

    python tests/precommit_hook.py     # exit 0 = pass, 1 = fail   (stdlib only; needs the sh Git ships)

PROVEN BY MUTATION - 11 mutations RUN in a scratch clone, 11/11 caught (recorded results):
  * the old list of paths that count restored             -> caught by 1, 2
  * nothing staged skips the suites                       -> caught by 1
  * Markdown alone runs the suites                        -> caught by 2
  * no time limit                                         -> caught by 4
  * a timeout reported as a plain failure                 -> caught by 4
  * an advice entry written twice again                   -> caught by 5
  * a suite left without advice                           -> caught by 5
  * a POST route that raised not counted                  -> caught by 6
  * any line naming an Error counted again                -> caught by 6
  * a suite back on the broad match                       -> caught by 7
  * END TO END: the water-level cast unguarded in the console -> env_water.py 7 and 9, and 9 names the line
    "[http] /api/waterlevel raised: ValueError: ..." - the finder still sees a route that raises

AND WHAT THE ADVICE ITSELF IS (2026-12-03; checks 9, 9b, 10). Each arm of advice_for() is double-quoted shell, and
inside double quotes sh still runs a backticked word as a COMMAND and expands a $name - not when the hook is read
(`sh -n` passes it) but when that suite fails and its advice prints. 78 bare backticks stood in 22 arms, 39 words:
the advice came out with "since: command not found" on stderr and the word gone from its sentence, and one of the
39, `route`, is a program on Windows - ROUTE.EXE ran, with no arguments, each time chart_box.js's advice printed.
Each is written with a backslash in front now, and:
  9   reads every arm by sh's own rule for double quotes and names each bare backtick, each $ that begins an
      expansion and each bare double quote; every line of the case statement must be one arm on one line;
  9b  holds that reader to ten refusals and six acceptances of its own;
  10  has the real sh define the hook's own advice_for and print every arm: each must come out as written, with
      nothing on stderr. Its PATH is pointed at nothing and it runs in a folder of its own, so a hook that IS
      broken starts no program here.

PROVEN BY MUTATION for 9-10 - 19 mutations RUN on scratch copies of .githooks/ and tests/ (the real files hashed unchanged
after), 19/19 caught, each failing exactly the checks named (recorded results):
  * one bare backtick pair put back in an arm                                -> 9, 10
  * the hook as it stood on master 801e382, 78 bare backticks                -> 9, 10
  * one UNPAIRED bare backtick                                               -> 9, 10 - and 1, 3, 4: sh cannot
    parse the hook once a commit stages a source file (2 passes: Markdown alone exits before the function is read)
  * a $(date) in an arm; a $fail in an arm                                   -> 9, 10 (each)
  * bare double quotes round a word in an arm                                -> 9, 10
  * a backticked word behind ESCAPED backslashes in an arm                   -> 9, 10
  * a bare backtick pair on an echo line outside advice_for                  -> 9
  * an arm written over two lines                                            -> 9
  * a bare pair that writes a file and prints nothing (stderr stays empty)   -> 9, 10, and 10 names the file
  * an arm labeled with a pattern, which 10 cannot call by name              -> 5, 10
  * a bare pair in an arm, with the reader blind to backticks                -> 9b, 10 (9 passes; 9b is why it cannot stay so)
  * the reader taking a backslash without the character behind it            -> 9, 9b
  * the reader blind to $; blind to a bare double quote; a digit beginning no expansion -> 9b (each)
  * "a backtick with no backslash in front of it" in place of the one-pass rule -> 9b
  * what sh prints, read with the escape left on a backtick                  -> 9b, 10
  * check 10's shell left with the machine's own PATH                        -> 10

PROVEN BY MUTATION for 4b (2026-12-07, a checkout whose path holds a space) - 2 mutations RUN in a scratch clone, 2/2
caught, each by 4b:
  * the limit script's path passed unquoted
  * the hook as it was (the path folded into `limit` and run unquoted)
"""

import os
import glob
import re
import shutil
import subprocess
import sys
import tempfile
import time


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, "..")
HOOK = os.path.join(APP, ".githooks", "pre-commit")
sys.path.insert(0, os.path.join(HERE, "lib"))
from server_log import exception_lines  # noqa: E402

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


def find_sh():
    for cand in (shutil.which("sh"), r"C:\Program Files\Git\bin\sh.exe", r"C:\Program Files\Git\usr\bin\sh.exe"):
        if cand and os.path.exists(cand):
            return cand
    return None


print("The commit gate has no gaps:")

SH = find_sh()
WORK = tempfile.mkdtemp(prefix="asv_hook_")
BIN = os.path.join(WORK, "bin")
REPO = os.path.join(WORK, "repo")
os.makedirs(BIN)
os.makedirs(os.path.join(REPO, "tests"))
with open(os.path.join(BIN, "git"), "w", newline="\n") as f:
    f.write('#!/bin/sh\nprintf "%s" "$FAKE_STAGED"\n')
os.chmod(os.path.join(BIN, "git"), 0o755)
PROBE = os.path.join(REPO, "tests", "probe.py")


def probe(body):
    with open(PROBE, "w", newline="\n") as f:
        f.write(body)


def hook(staged, limit=None, timeout=120, path=None, cwd=None):
    """Run the real hook in the temp repo with `staged` as the staged paths: (exit code, output, seconds).
    `path` and `cwd` (2026-12-07, check 4b): a copy of the hook, and the repo it runs in, elsewhere."""
    env = dict(os.environ)
    env["PATH"] = BIN + os.pathsep + env.get("PATH", "")
    env["FAKE_STAGED"] = "\n".join(staged)
    if limit is not None:
        env["ASV_SUITE_LIMIT_S"] = str(limit)
    t0 = time.time()
    r = subprocess.run([SH, path or HOOK], cwd=cwd or REPO, env=env, capture_output=True, text=True, encoding="utf-8",
                       errors="replace", timeout=timeout)
    return r.returncode, r.stdout + r.stderr, time.time() - t0


# ── what sh does with the text of an advice arm, besides print it (checks 9-10) ─────────────────────────────
#
# An arm is   <suite>)  echo "  ...text..." ;;   and the text is DOUBLE-QUOTED SHELL: a backticked word is run as a
# command and its output put in the word's place, a $name is expanded, and a bare " ends the text. Inside double
# quotes a backslash keeps its meaning only in front of  $  `  "  \  - and takes that character with it - so the
# text is read in ONE pass, a backslash and the character behind it together. "A backtick with no backslash in
# front of it" is not the rule: in  \\`  the backslash is itself escaped and the backtick is BARE.
ARM = re.compile(r'^(\s+)(\S+)\)(\s+)echo "(.*)"\s*;;\s*$')
BEGINS_EXPANSION = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_({@*#?!$-")


def shell_reads(body):
    """Every place sh would do more than print inside these double quotes: [(offset, what it is)]."""
    found, i, n = [], 0, len(body)
    while i < n:
        c = body[i]
        if c == "\\":
            if i + 1 >= n:
                found.append((i, "a backslash that escapes the closing quote"))
            i += 2
            continue
        if c == "`":
            found.append((i, "a bare backtick (sh runs the word as a command)"))
        elif c == "$" and i + 1 < n and body[i + 1] in BEGINS_EXPANSION:
            found.append((i, "a $ that begins an expansion"))
        elif c == '"':
            found.append((i, "a bare double quote (the text leaves its quotes there)"))
        i += 1
    return found


def shell_prints(body):
    """What sh prints for these double quotes when nothing in them expands: the text with its escapes taken off."""
    out, i, n = [], 0, len(body)
    while i < n:
        if body[i] == "\\" and i + 1 < n and body[i + 1] in '$`"\\':
            out.append(body[i + 1])
            i += 2
        else:
            out.append(body[i])
            i += 1
    return "".join(out)


def asc(s, n=260):
    """A detail that prints on any console: the advice holds characters a Windows code page does not."""
    s = str(s).encode("ascii", "backslashreplace").decode("ascii")
    return s if len(s) <= n else s[:n] + " ..."


def first_difference(got, want):
    """Where two texts part, shown both ways."""
    k = next((i for i, (x, y) in enumerate(zip(got, want)) if x != y), min(len(got), len(want)))
    return "sh printed %r where the hook writes %r" % (got[max(0, k - 30):k + 20], want[max(0, k - 30):k + 20])


try:
    # ── 1-2. what makes the suites run ─────────────────────────────────────────────────────
    probe('print("probe ran")\n')
    RUNS = [["currents.py"], ["vessels/drix08.json"], ["ports.default.json"], ["static/js/units.js"],
            ["tools/build_docs.js"], ["README.md", "asv_console.py"], []]
    SKIPS = [["README.md"], ["CLAUDE.md", "docs/README_PLAYBACK.md"], [".gitignore"]]
    ran_for = {}
    for staged in RUNS + SKIPS:
        code, out, _ = hook(staged) if SH else (None, "", 0)
        ran_for[", ".join(staged) or "(nothing staged)"] = (code, "pre-commit: probe.py ..." in out)
    check("1. the suites run for a commit touching only the current model, a vessel file, the default ports, a module "
          "or a tool - the paths the old list never named - and for a commit that stages nothing",
          lambda: SH and all(ran_for[", ".join(s) or "(nothing staged)"] == (0, True) for s in RUNS),
          lambda: "sh: %s; %s" % (SH, {k: v for k, v in ran_for.items() if k in [", ".join(s) or "(nothing staged)" for s in RUNS]}))
    check("2. ... and are skipped only when every staged path is one no suite reads - Markdown or git's own metadata",
          lambda: SH and all(ran_for[", ".join(s)] == (0, False) for s in SKIPS),
          lambda: {k: v for k, v in ran_for.items() if k in [", ".join(s) for s in SKIPS]})

    # ── 3-4. what blocks a commit ───────────────────────────────────────────────────────────
    probe('import sys\nprint("  FAIL 1. a probe that fails")\nsys.exit(1)\n')
    code_f, out_f, _ = hook(["asv_console.py"])
    probe('print("probe ran")\n')
    code_p, out_p, _ = hook(["asv_console.py"])
    check("3. a suite that fails blocks the commit, with its advice; one that passes lets it through",
          lambda: code_f == 1 and "pre-commit: probe.py FAILED." in out_f and "commit blocked" in out_f
          and "See the suite's own docstring" in out_f and code_p == 0,
          lambda: "failing: exit %s; passing: exit %s" % (code_f, code_p))
    probe('import time\nprint("probe hangs", flush=True)\ntime.sleep(60)\n')
    try:
        code_h, out_h, secs = hook(["asv_console.py"], limit=3, timeout=90)
    except subprocess.TimeoutExpired:           # the hook itself held on: that IS the defect, reported as a check
        code_h, out_h, secs = None, "the hook was still running after 90 s", 90.0
    check("4. a suite that HANGS is stopped after the time limit and blocks the commit as TIMED OUT - not held for ever",
          lambda: code_h == 1 and "pre-commit: probe.py TIMED OUT after 3 s" in out_h and secs < 30,
          lambda: "exit %s after %.1f s; %s" % (code_h, secs, (re.findall(r"pre-commit: probe\.py [A-Z ]+[^\n]*", out_h) or ["no verdict"])[0]))

    # ── 4b. A CHECKOUT WHOSE PATH HOLDS A SPACE (2026-12-07) ──────────────────────────────────────────────────
    # The hook ran its limit script as  $limit $runner "$suite"  with the script's path folded, unquoted, into
    # `limit`: under "C:/Users/Some One/ASV" sh split it at the space, python was handed a file that does not exist,
    # and every suite "FAILED" in under a second - 1, 3 and 4 above all failed from such a copy and passed from the
    # same copy's short 8.3 path. Here the hook and its limit script are copied under a folder whose name holds
    # spaces, and run in a repo under it too: a passing probe RUNS and passes, a failing one fails as itself, and a
    # hanging one is stopped at the limit. (The failing probe prints no suite's "FAIL n." line: this check's report
    # quotes the probe's output, and a reader of suite output - the mutation harness, a person - would take it for
    # one of this suite's own checks failing.)
    SPACED =os.path.join(WORK, "a checkout with spaces")
    SHOOK = os.path.join(SPACED, ".githooks", "pre-commit")
    SREPO = os.path.join(SPACED, "the repo")
    os.makedirs(os.path.dirname(SHOOK))
    os.makedirs(os.path.join(SPACED, "tests", "lib"))
    os.makedirs(os.path.join(SREPO, "tests"))
    shutil.copyfile(HOOK, SHOOK)
    shutil.copyfile(os.path.join(HERE, "lib", "limit.py"), os.path.join(SPACED, "tests", "lib", "limit.py"))
    SPROBE = os.path.join(SREPO, "tests", "probe.py")
    sp = {}
    for kind, body, lim in (("pass", 'print("probe ran")\n', None),
                            ("fail", 'import sys\nprint("probe: a probe that fails")\nsys.exit(1)\n', None),
                            ("hang", 'import time\nprint("probe hangs", flush=True)\ntime.sleep(60)\n', 3)):
        with open(SPROBE, "w", newline="\n") as f:
            f.write(body)
        try:
            sp[kind] = hook(["asv_console.py"], limit=lim, timeout=90, path=SHOOK, cwd=SREPO) if SH else (None, "", 0)
        except subprocess.TimeoutExpired:
            sp[kind] = (None, "the hook was still running after 90 s", 90.0)
    check("4b. ... AND FROM A CHECKOUT WHOSE PATH HOLDS A SPACE: the limit script's path is kept whole, so a passing "
          "suite runs and passes, a failing one fails as itself, and a hanging one is stopped as TIMED OUT (was: every "
          "suite FAILED at once, python handed half a path)",
          lambda: SH and " " in SHOOK and " " in SREPO
          and sp["pass"][0] == 0 and "probe ran" in sp["pass"][1]
          and sp["fail"][0] == 1 and "a probe that fails" in sp["fail"][1] and "pre-commit: probe.py FAILED." in sp["fail"][1]
          and sp["hang"][0] == 1 and "pre-commit: probe.py TIMED OUT after 3 s" in sp["hang"][1] and sp["hang"][2] < 30,
          lambda: "; ".join("%s: exit %s in %.1f s, %s" % (k, v[0], v[2], asc(" | ".join(
              ln for ln in v[1].splitlines() if "probe" in ln or "can't open" in ln or "No such file" in ln)[:160]))
              for k, v in sp.items()))

    # ── 5. the advice ──────────────────────────────────────────────────────────────────────
    text = open(HOOK, encoding="utf-8").read()
    labels = re.findall(r"^    ([a-z_0-9]+\.(?:js|py))\)", text, re.M)
    dupes = sorted({x for x in labels if labels.count(x) > 1})
    suites = sorted(n for n in os.listdir(HERE) if n.endswith((".js", ".py")))
    missing = [n for n in suites if n not in labels]
    check("5. every suite has ONE advice entry - none written twice, where the second copy can never be shown, and "
          "none left to the generic line",
          lambda: not dupes and not missing and len(suites) >= 70,
          lambda: "%d suites, %d entries; twice: %s; missing: %s" % (len(suites), len(labels), dupes or "none", missing or "none"))

    # ── 6-7. what counts as an exception in a console's output ──────────────────────────────
    SAMPLE = "\n".join([
        "[ports] geocoder unreachable: URLError: <urlopen error [Errno 11001] getaddrinfo failed>",
        "[water] an update failed, and the monitor carries on: KeyError: 'lng'",
        "[currents] cycle gomofs_x unreadable: OSError: [Errno 2] No such file",
        "----------------------------------------",
        "Exception occurred during processing of request from ('127.0.0.1', 51000)",
        "Traceback (most recent call last):",
        '  File "asv_console.py", line 10, in do_GET',
        "    raise TypeError('boom')",
        "TypeError: boom",
        "[http] /api/waterlevel raised: ValueError: could not convert string to float: 'abc'",
    ])
    got = exception_lines(SAMPLE)
    check("6. an exception while serving is found - a traceback (named by its error line), socketserver's report, and "
          "a POST route that raised - and a deliberate note that merely names an error is not",
          lambda: got == ["Exception occurred during processing of request from ('127.0.0.1', 51000)", "TypeError: boom",
                          "[http] /api/waterlevel raised: ValueError: could not convert string to float: 'abc'"],
          lambda: got)
    broad, using = [], []
    for n in suites:
        if not n.endswith(".py") or n == "precommit_hook.py":       # this file names the pattern it looks for
            continue
        src = open(os.path.join(HERE, n), encoding="utf-8").read()
        if re.search(r'"Error" in ln', src):
            broad.append(n)
        if "exception_lines(" in src:
            using.append(n)
    check("7. no suite still fails on any line containing \"Error\"; the console-output checks use the shared finder",
          lambda: not broad and len(using) >= 11, lambda: "broad match left in: %s; using the finder: %d" % (broad or "none", len(using)))

    # ── 8. EVERY SUITE THAT READS THE PAGE CAN BE POINTED AT A SIDECAR ──────────────────
    #
    # A mutation sweep writes its mutants to a copy of static/asv.html and points the suite
    # at it with ASV_HTML. A suite that reads a FIXED path never sees them and scores every
    # mutant as SURVIVED - which is worse than having no rigor at all, because the header
    # then claims rigor it never had. Three suites were caught this way in two days
    # (port_slew.js, off_track.js, turn_geometry.js), each time by a sweep that came back
    # unanimously clean.
    #
    # ⚠ AND IT IS THE `readFileSync` CALL THAT IS CHECKED, NOT THE FILE. The first audit of
    # this grepped each suite for the WORD "ASV_HTML" and counted turn_geometry.js as
    # covered - it has the word, twice, in COMMENTS explaining that a DIFFERENT file has no
    # override. Every read of the page is tested on its own here, so a suite with one
    # guarded read and one bare one is caught too, which is what turn_geometry had.
    page_reads, unguarded = 0, []
    for js in sorted(glob.glob(os.path.join(HERE, "*.js"))):
        src = open(js, encoding="utf-8", errors="replace").read()
        for m in re.finditer(r"readFileSync\(", src):
            arg = src[m.end():m.end() + 240]
            depth, end = 1, 0
            for k, c in enumerate(arg):                 # the call's own argument list
                if c == "(":
                    depth += 1
                elif c == ")":
                    depth -= 1
                    if not depth:
                        end = k
                        break
            arg = arg[:end]
            if "asv.html" not in arg:
                continue
            page_reads += 1
            if "process.env.ASV_HTML" not in arg:
                unguarded.append("%s:%d" % (os.path.basename(js), src.count("\n", 0, m.start()) + 1))
    check("8. every read of static/asv.html in a suite goes through ASV_HTML, so a mutation "
          "sweep can point it at a sidecar - a suite reading a fixed path scores every "
          "mutant SURVIVED and its proven-by-mutation table is fiction",
          # the floor proves the SCAN found them: a parser that matched nothing would
          # otherwise report "all guarded" and pass for ever. 32 today.
          lambda: not unguarded and page_reads >= 25,
          lambda: "%d page read(s) across the suites, %s"
                  % (page_reads, ("all guarded" if not unguarded
                                  else "UNGUARDED: " + ", ".join(unguarded))))

    # ── 9-10. THE ADVICE IS DOUBLE-QUOTED SHELL, AND sh READS IT BEFORE IT PRINTS IT ────────────────────────
    #
    # MEASURED 2026-12-03 on the hook as it stood: 78 bare backticks - 39 words in 22 arms. When one of those
    # suites failed, its advice came out with "since: command not found" on stderr and the word gone from the
    # sentence. And one of the 39, `route`, is a program on Windows: ROUTE.EXE ran, with no arguments, every time
    # chart_box.js's advice printed. `sh -n` passes all of it - the word is run only when the advice prints.
    #
    # 9 READS the arms, 9b is that reader's own proof by mutation, and 10 ASKS sh: advice_for() is lifted out of the hook as
    # text, defined by the real sh and called once for every arm. Two things keep 10 harmless on a hook that IS
    # broken: PATH is pointed at a folder that does not exist, so a word sh would run finds no program, and it
    # runs in a folder of its own, where a file a redirection made would be seen (and goes with the folder).
    hook_lines = text.split("\n")
    lo = next((k for k, ln in enumerate(hook_lines) if ln.strip() == "advice_for() {"), None)
    cs = next((k for k in range(lo, len(hook_lines)) if hook_lines[k].strip().startswith("case ")), None) if lo is not None else None
    hi = next((k for k in range(cs, len(hook_lines)) if hook_lines[k].strip() == "esac"), None) if cs is not None else None
    close = next((k for k in range(hi, len(hook_lines)) if hook_lines[k] == "}"), None) if hi is not None else None
    arms, not_arms = [], []
    for k in (range(cs + 1, hi) if close is not None else []):
        m = ARM.match(hook_lines[k])
        if m:
            arms.append((k + 1, m.group(2), m.group(4)))
        elif hook_lines[k].strip() and not hook_lines[k].lstrip().startswith("#"):
            not_arms.append(k + 1)
    arm_labels = [label for _, label, _ in arms]
    reads = [(no, label, what, body[max(0, i - 24):i + 24]) for no, label, body in arms for i, what in shell_reads(body)]
    by_arm = {}
    for no, label, what, near in reads:
        by_arm.setdefault((no, label), []).append((what, near))
    ticks_to_print = sum(shell_prints(body).count("`") for _, _, body in arms)
    echo_lines, elsewhere = 0, []
    for k, ln in enumerate(hook_lines):                 # every other echo line: the count's own rule
        if 'echo "' not in ln or ln.lstrip().startswith("#"):
            continue
        echo_lines += 1
        if not (close is not None and cs < k < hi) and re.search(r"(?<!\\)`", ln[ln.index('echo "') + 6:]):
            elsewhere.append(k + 1)
    check("9. no advice arm holds text sh would run or expand: inside an arm's double quotes every backtick is "
          "escaped, no $ begins an expansion and no quote ends the text early; no other echo line holds a bare "
          "backtick; and every line of advice_for's case statement was read, as one arm on one line",
          lambda: close is not None and not not_arms and not reads and not elsewhere
          and "*" in arm_labels and set(labels) <= set(arm_labels),
          lambda: asc("%d arm(s) read%s, %d backtick(s) to print, %d echo line(s) in the hook; %s%s%s"
                      % (len(arms), (" on lines %d-%d" % (arms[0][0], arms[-1][0])) if arms else " - advice_for() not found",
                         ticks_to_print, echo_lines,
                         ("nothing sh would run or expand" if not reads else "%d PLACE(S) IN %d ARM(S): " % (len(reads), len(by_arm))
                          + "; ".join("line %d %s - %d, the first %s at %r" % (no, label, len(v), v[0][0], v[0][1])
                                      for (no, label), v in list(by_arm.items())[:5])
                          + ("" if len(by_arm) <= 5 else "; and %d more arm(s)" % (len(by_arm) - 5))),
                         ("" if not not_arms else "; NOT ONE ARM ON ONE LINE: line(s) %s" % not_arms),
                         ("" if not elsewhere else "; A BARE BACKTICK ON ANOTHER ECHO LINE: line(s) %s" % elsewhere)), 900))

    REFUSED = [
        ("a backticked word", r"the test on `since`."),
        ("an unpaired backtick", r"the test on `since."),
        ("a backticked word behind ESCAPED backslashes", r"a path C:\\`dir\\` here"),
        ("a command substitution", r"printed $(date) here"),
        ("a parameter in braces", r"under ${HOME} here"),
        ("a named parameter", r"the $fail flag"),
        ("a positional parameter", r"costs $5 a day"),
        ("the shell's own process id", r"pid $$ here"),
        ("a bare double quote", r'the "word" here'),
        ("a backslash before the closing quote", "ends in a backslash" + "\\"),
    ]
    ACCEPTED = [
        ("escaped backticks", r"the test on \`since\`.", "the test on `since`."),
        ("an escaped dollar", r"costs \$5 a day, \$(not run), \${HOME}", "costs $5 a day, $(not run), ${HOME}"),
        ("an escaped quote", r'the \"word\" here', 'the "word" here'),
        ("an escaped backslash", r"a path C:\\dir here", "a path C:" + "\\" + "dir here"),
        ("a dollar that begins nothing", "costs $ 5, 5$ and $.", "costs $ 5, 5$ and $."),
        ("an apostrophe and the rest of sh's punctuation", "the suite's own (check 3) | a > b; c & d * ? ~ # !",
         "the suite's own (check 3) | a > b; c & d * ? ~ # !"),
    ]
    let_through = [name for name, sample in REFUSED if not shell_reads(sample)]
    wrongly = [name for name, sample, prints in ACCEPTED if shell_reads(sample) or shell_prints(sample) != prints]
    check("9b. ... and the reader that says so is rigorous: it refuses a backticked word, an unpaired backtick, a "
          "backticked word behind escaped backslashes, $( ), ${ }, $name, a positional parameter, $$, a bare quote and "
          "a backslash before the closing quote - and accepts each escaped form, reading it as sh prints it",
          lambda: not let_through and not wrongly,
          lambda: "refused %d of %d%s; accepted %d of %d%s"
                  % (len(REFUSED) - len(let_through), len(REFUSED), (" - LET THROUGH: %s" % let_through) if let_through else "",
                     len(ACCEPTED) - len(wrongly), len(ACCEPTED), (" - WRONG ON: %s" % wrongly) if wrongly else ""))

    NOBODY = "no_such_suite.zz"                          # matches no arm: the default advice
    PLAIN = re.compile(r"[A-Za-z0-9_.-]+")
    uncallable = [label for label in arm_labels if label != "*" and not PLAIN.fullmatch(label)]
    want = {}
    for _, label, body in arms:
        if PLAIN.fullmatch(label):
            want.setdefault(label, shell_prints(body) + "\n")
        elif label == "*":
            want.setdefault(NOBODY, shell_prints(body) + "\n")
    printed, adv_code, adv_err, left, stray = {}, None, "", [], ""
    if SH and close is not None:
        ADV = os.path.join(WORK, "advice")
        os.makedirs(ADV)
        script = os.path.join(ADV, "run.sh")
        with open(script, "w", encoding="utf-8", newline="\n") as f:
            f.write("PATH=/asv-no-such-dir\nexport PATH\n")
            # ... and the script says so itself if that ever stops being true: with PATH pointed at nothing sh
            # finds no program called sh, and anything printed before the first arm fails the check.
            f.write('command -v sh >/dev/null 2>&1 && printf \'%s\\n\' "a program can still be found on PATH"\n')
            f.write("\n".join(hook_lines[lo:close + 1]) + "\n")
            f.write('for n in "$@"; do\n  printf \'%s\\n\' "@@ARM $n"\n  advice_for "$n"\ndone\n')
        r = subprocess.run([SH, script] + list(want), cwd=ADV, capture_output=True, timeout=120)
        adv_code, adv_err = r.returncode, r.stderr.decode("utf-8", "replace")
        parts = re.split(r"^@@ARM (.*)\n", r.stdout.decode("utf-8", "replace").replace("\r\n", "\n"), flags=re.M)
        stray, printed = parts[0], dict(zip(parts[1::2], parts[2::2]))
        left = sorted(os.listdir(ADV))
    differ = [n for n in want if printed.get(n) != want[n]]
    ticks_printed = sum(v.count("`") for v in printed.values())
    check("10. ... and sh agrees: every arm's advice, printed by the hook's own advice_for under the real sh, is its "
          "text as written, backticked words and all - nothing on stderr, nothing run, nothing dropped, no file made",
          lambda: SH and close is not None and arms and not uncallable and adv_code == 0 and adv_err == "" and stray == ""
          and len(printed) == len(want) and not differ and ticks_printed == ticks_to_print and left == ["run.sh"],
          lambda: asc("sh: %s; %d of %d arm(s) printed as written, %d of %d backtick(s); exit %s; stderr: %s%s%s%s%s"
                      % (SH, len(want) - len(differ), len(want), ticks_printed, ticks_to_print, adv_code,
                         ("empty" if not adv_err else "%d line(s), the first: %s"     # sh's own words, less the folder it ran in
                          % (len(adv_err.strip().split("\n")), adv_err.strip().split("\n")[0].split("run.sh: ", 1)[-1][:120])),
                         ("" if not differ else "; DIFFERENT: " + "; ".join(
                             "%s - %s" % (n, first_difference(printed[n], want[n]) if n in printed else "not printed at all") for n in differ[:3])),
                         ("" if not stray else "; BEFORE THE FIRST ARM: %s" % stray.strip()[:120]),
                         ("" if not uncallable else "; AN ARM THIS CHECK CANNOT CALL BY NAME: %s" % uncallable),
                         ("" if left in ([], ["run.sh"]) else "; FILES LEFT IN ITS FOLDER: %s" % left)), 1100))

finally:
    shutil.rmtree(WORK, ignore_errors=True)

print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails else ("\nall checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
