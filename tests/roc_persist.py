"""tests/roc_persist.py - the ROC registry keeps only the most recent few across a
restart, and one malformed record cannot take the card down.

WHY THIS EXISTS. Andy: "The ROC card opens with old data. The remove button on each
entry fails to remove the entry. Delete the data and allow only the most recent 3
entries to preserve through restarts."

THE REMOVE BUTTON WAS NEVER BROKEN, and that is the finding. roc_config.json had grown
to 198 identical staged ROCs, and every ROC edit ships the WHOLE registry back and
re-renders the WHOLE list: measured in a real browser, one Remove took ~1200 ms to show
at 198 entries against 28 ms at 4, and it took away 1 row out of 198 - so the operator
clicked, nothing appeared to happen, and the list looked exactly as before. A control
that is correct but smothered by data reads as a broken control.

WHERE THE 198 CAME FROM, and it is ours: tests/http_contract.py POSTs every ROC op -
including `add` - against a live console started with cwd=APP, so each run wrote one
more staged ROC into the OPERATOR'S OWN roc_config.json and nothing ever removed it.
That is the same class as the mission.json scare: a harness driving a real console in
the app directory writes the app's real files. The console now takes --roc-config and
both ROC-touching suites point it at a temp file (checks 9-10).

THE RULE: ROC_PERSIST_MAX (3) applies to what SURVIVES, not to the live registry - a
session may place as many ROCs as the work needs. Enforced on save AND on load, so a
huge file written by an older build heals itself on the next start instead of having to
be deleted by hand. HOME is the one exception to "most recent": dropping it would
quietly move where Return-to-Home goes, so it displaces the oldest kept entry instead.

    python tests/roc_persist.py     # exit 0 = pass, 1 = fail   (stdlib only)

LIVE-VERIFIED in a real browser at the Lewes base, which these checks cannot see: with
the file deleted the card opens on "No ROC yet"; five placed all stay live; Remove takes
31 ms and the row leaves the DOM; and after a real console restart exactly the three
most recent come back.

PROVEN BY MUTATION (verified by mutation, with the checks each one produces):
    the save-side cap is dropped                              -> 1, 2
    the load-side cap is dropped (no self-heal)               -> 5
    the cap keeps the OLDEST instead of the newest            -> 2, 6
    HOME is allowed to fall off the cap                       -> 3, 4
    the cap is applied to the LIVE registry too               -> 7
    the offset default is overwritten by an absent field      -> 8
    a harness stops passing --roc-config                      -> 9, 10
    the file's damaged bytes not kept / a wrong shape raising (the code before 2026-11-29, 1f63658) -> 15, 15b

A SHIP SAVED UNDER WAY COMES BACK HELD (16-16e, 2026-12-13, the plan of 2026-12-12, step 9). A ship saved active came
back active, and the sim loop steamed her from the first second of every session, from the last save's position,
knowing nothing of land. Her way is a session fact now, as HOME is: _load holds every ROC that would be dead-reckoned
(steaming()) on the Roc itself - never RocTracker.hold, which clears HOME and saves - and one Confirm starts her. 11
mutants in a scratch copy of the tree with its own copy of this suite (APP is this file's own folder, so a sidecar
console beside the real one would never be loaded), each killed by a named check:
    the hold dropped (the code before it)                     -> 16, 16b, 16e
    every active ROC held, a shore one and a still ship too   -> 16, 16d, 16e
    a ship lying still (speed 0) held                         -> 16d
    the hold clears her speed                                 -> 16, 16c
    the hold resets her heading to 000                        -> 16 (the ship on 135: the one on 000 cannot show it)
    the file written at load, once a ship is held             -> 16
    held only once the sim loop is running                    -> 16, 16b, 16e
    a Confirm does not start a ship held at load              -> 16c
    the note said of every ROC read                           -> 15b, 16d, 16e
    the note on stdout, not the console's window stream       -> 16e
    one word of the note changed                              -> 16e (the one check that holds its words)
16b is asked only once a confirmed CONTROL ship in the same tracker has moved: a fixed sleep passes on a loop that
never ticked, which a loaded machine (the hook's forty minutes) can arrange.
"""

import ast
import json
import os
import sys
import tempfile

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)

import roc_tracks as R                                  # noqa: E402

# --- crash guard: a throw outside a check() must still REPORT ---------------------------
# check() turns an exception inside its own thunk into a failed check. Scenario SETUP is
# not inside one - booting a console, driving an endpoint, waiting on a fix - and an
# exception there would end the process before a single FAIL line printed. "No FAIL lines"
# and "the process died" are indistinguishable to anything reading stdout, so a mutation
# that crashes this suite would score as SURVIVED rather than caught. Report it instead, in
# this suite's normal format; Python still exits non-zero on its own.
def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report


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


def names(path):
    with open(path, "r", encoding="utf-8") as f:
        return [r.get("name") for r in json.load(f).get("rocs", [])]


import atexit  # noqa: E402
import shutil  # noqa: E402
TMP = tempfile.mkdtemp(prefix="asv_roc_persist_")
atexit.register(shutil.rmtree, TMP, True)  # a suite leaves no temp folder behind (review #27; tests/state_dir.py 1b)


def fresh(fname):
    return os.path.join(TMP, fname)


print("ROC persistence — only the most recent %d survive a restart:" % R.ROC_PERSIST_MAX)

# ---- the cap, on the way out --------------------------------------------- #
p1 = fresh("cap.json")
t1 = R.RocTracker(config_path=p1)
for i in range(6):
    t1.add("shore", name="R%d" % i, lat=38.79, lon=-75.161)
check("1. placing six writes only %d to the file" % R.ROC_PERSIST_MAX,
      lambda: len(names(p1)) == R.ROC_PERSIST_MAX, lambda: str(names(p1)))
check("2. and they are the MOST RECENT, in order",
      lambda: names(p1) == ["R3", "R4", "R5"], lambda: str(names(p1)))

# ---- HOME is never dropped by the cap ------------------------------------ #
p2 = fresh("home.json")
t2 = R.RocTracker(config_path=p2)
hid = t2.add("shore", name="HOME_ONE", lat=38.79, lon=-75.161)
t2.confirm(hid)
t2.select_home(hid)
for i in range(5):
    t2.add("shore", name="later%d" % i, lat=38.79, lon=-75.161)
with open(p2, "r", encoding="utf-8") as f:
    saved2 = json.load(f)
check("3. HOME survives the cap even when it is the oldest ROC of all",
      lambda: "HOME_ONE" in names(p2) and len(names(p2)) == R.ROC_PERSIST_MAX,
      lambda: str(names(p2)))
check("3b. ... by displacing the OLDEST kept entry, not the newest "
      "(the newest is what the operator just placed)",
      lambda: names(p2) == ["HOME_ONE", "later3", "later4"], lambda: str(names(p2)))
# ⚠⚠ 4 USED TO ASSERT THE OPPOSITE - "home_id is still pointed at it after a restart, so
# Return-to-Home goes where it went before" - and that promise is what put home 500 km from the
# boat at Erie on 2026-09-23: an Aug demo's Mothership, restored as HOME at every boot, planted
# over the first fix, and no spawn could shift it. The ROC survives (3, 3b); the SELECTION is
# the operator's to make again in this session, from where the boat actually is.
check("4. ... but the SELECTION does not: the file names no home and a fresh tracker "
      "selects none - a restart re-arms home at the first fix, not at last week's ship",
      lambda: "home_id" not in saved2
      and R.RocTracker(config_path=p2).snapshot().get("home_id") is None,
      lambda: "saved home_id=%s reloaded=%s" % (saved2.get("home_id", "<absent>"),
                                                R.RocTracker(config_path=p2).snapshot().get("home_id")))
# 4b. THE FILE HIS CONSOLE HAD: an older build's file that still carries "home_id". It loads the
# ROC and ignores the selection - the operator does not have to edit it to boot with a true home.
p2b = fresh("legacy_home.json")
with open(p2b, "w", encoding="utf-8") as f:
    json.dump({"rocs": [{"id": "ship-1", "name": "Mothership", "kind": "ship", "status": "active",
                         "lat": 38.8, "lon": -75.1}], "home_id": "ship-1"}, f)
snap2b = R.RocTracker(config_path=p2b).snapshot()
check("4b. an old file that still names a home_id loads the ROC and selects NOTHING",
      lambda: [r["id"] for r in snap2b["rocs"]] == ["ship-1"] and snap2b.get("home_id") is None,
      lambda: "rocs=%s home_id=%s" % ([r["id"] for r in snap2b["rocs"]], snap2b.get("home_id")))

# ---- the cap, on the way IN (self-heal) ---------------------------------- #
# THE CASE THAT WAS ACTUALLY REPORTED: a file already holding 198 entries, written by a
# build with no cap. Loading must not need the operator to delete anything. These
# records also carry NO offset fields, which is the malformed shape check 8 covers.
p3 = fresh("legacy.json")
with open(p3, "w", encoding="utf-8") as f:
    json.dump({"rocs": [{"id": "shore-%d" % i, "name": "old%d" % i, "kind": "shore",
                         "lat": 38.79, "lon": -75.161} for i in range(198)],
               "home_id": None}, f)
t3 = R.RocTracker(config_path=p3)
# snapshot() LAZILY, inside the thunks. Called eagerly here it killed the whole suite
# under the very mutation check 8 exists for (a record with no offset fields raises
# inside snapshot), so the process died at check 5 and printed no FAIL line at all -
# scored as a surviving mutant. A harness that cannot survive the fault it tests for
# cannot report it; this file's own rule, relearned.
check("5. THE REPORTED CASE: a 198-entry file left by an older build loads as %d, "
      "so the card cannot open on a wall of stale rows" % R.ROC_PERSIST_MAX,
      lambda: len(t3.snapshot()["rocs"]) == R.ROC_PERSIST_MAX,
      lambda: "%d loaded" % len(t3.snapshot()["rocs"]))
check("6. ... and it kept the NEWEST of them",
      lambda: [r["name"] for r in t3.snapshot()["rocs"]] == ["old195", "old196", "old197"],
      lambda: str([r["name"] for r in t3.snapshot()["rocs"]]))
def heal_p3():
    t3.add("shore", name="new", lat=38.79, lon=-75.161)   # the save is what rewrites it
    return names(p3) == ["old196", "old197", "new"]


# The add() is INSIDE the thunk for the same reason the snapshots above are: saving walks
# every kept ROC, so under the malformed-record fault it throws, and at module level that
# killed the process before checks 8+ ever ran.
check("6b. ... and the oversized file is rewritten at the next save (it heals, it does "
      "not just read short)", heal_p3, lambda: str(names(p3)))

# ---- the LIVE registry is not capped ------------------------------------- #
# The cap is a property of what survives. Removing a ROC the operator is still using
# because they placed a fourth would be a surprise mid-session.
p4 = fresh("live.json")
t4 = R.RocTracker(config_path=p4)
for i in range(6):
    t4.add("shore", name="L%d" % i, lat=38.79, lon=-75.161)
check("7. the LIVE registry is unbounded — six placed, six usable this session",
      lambda: len(t4.snapshot()["rocs"]) == 6,
      lambda: "%d live vs %d persisted" % (len(t4.snapshot()["rocs"]), len(names(p4))))

# ---- one malformed record must not take the card down -------------------- #
# A record written before the offset fields existed arrives as {"range_m": None, ...};
# `in`-based merging overwrote the default with None, set_offset() skips None, and the
# attribute was then never assigned - so the first read of the arrival point raised
# INSIDE snapshot(), taking out the ROC card and every /api/state frame with it.
p5 = fresh("partial.json")
with open(p5, "w", encoding="utf-8") as f:
    json.dump({"rocs": [{"id": "shore-1", "name": "no-offset-fields", "kind": "shore",
                         "lat": 38.79, "lon": -75.161}], "home_id": None}, f)
t5 = R.RocTracker(config_path=p5)
check("8. a record with NO offset fields keeps the defaults and still snapshots "
      "(one malformed ROC used to take out the whole card)",
      lambda: t5.snapshot()["rocs"][0]["offset"]["range_m"] == 0.0
      and t5.snapshot()["rocs"][0]["arrival"] is not None,
      lambda: json.dumps(t5.snapshot()["rocs"][0]["offset"]))

# ---- no harness may write to the operator's registry --------------------- #
# Parsed out of the source, so a suite that later grows a ROC call is covered the day it
# is added rather than the day someone remembers this rule.
def launches_console(src):
    """True when the source actually CALLS subprocess.Popen on the console.

    By AST, not by substring, and the reason is this file: it names asv_console.py
    (check 10 reads it) and it names the launch call (in this very predicate), so a
    substring test put roc_persist.py into its own audit set - where it passed only
    because the literal "--roc-config" appears in check 10. A source-shape check whose
    pattern occurs in its own source cannot tell the two apart. The AST sees a CALL;
    a string in a function body is not one.
    """
    try:
        tree = ast.parse(src)
    except SyntaxError:
        return False
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call):
            continue
        f = node.func
        if isinstance(f, ast.Attribute) and f.attr == "Popen" and "asv_console.py" in src:
            return True
    return False


def passes_roc_config(src):
    # A console given a state folder of its own (--state-dir, tests/lib/console_state.py) keeps its ROC
    # registry there too - review #16, proved by tests/state_dir.py 2b.
    return '"--roc-config"' in src or "ConsoleState(" in src


roc_suites, unisolated = [], []
for fn in sorted(os.listdir(os.path.join(APP, "tests"))):
    if not fn.endswith(".py"):
        continue
    with open(os.path.join(APP, "tests", fn), "r", encoding="utf-8") as f:
        src = f.read()
    if launches_console(src) and "/api/roc" in src:
        roc_suites.append(fn)
        if not passes_roc_config(src):
            unisolated.append(fn)
check("9. every suite that drives a real console AND touches /api/roc passes "
      "--roc-config, so none of them can write to the operator's ROCs",
      lambda: roc_suites and not unisolated,
      lambda: "checked %s%s" % (", ".join(roc_suites),
                                ("; NOT isolated: " + ", ".join(unisolated)) if unisolated else ""))

# 10. the flag has to actually reach the registry, not just be accepted.
with open(os.path.join(APP, "asv_console.py"), "r", encoding="utf-8") as f:
    console_src = f.read()
check("10. the console wires --roc-config through to the registry",
      lambda: "--roc-config" in console_src and "ROC.use_config(args.roc_config)" in console_src)

# 11. use_config really isolates: the previous file is left exactly as it was.
pa, pb = fresh("a.json"), fresh("b.json")
t6 = R.RocTracker(config_path=pa)
t6.add("shore", name="inA", lat=38.79, lon=-75.161)
t6.use_config(pb)
t6.add("shore", name="inB", lat=38.79, lon=-75.161)
check("11. use_config() re-points the registry and leaves the old file untouched",
      lambda: names(pa) == ["inA"] and names(pb) == ["inB"]
      and [r["name"] for r in t6.snapshot()["rocs"]] == ["inB"],
      lambda: "A=%s B=%s live=%s" % (names(pa), names(pb),
                                     [r["name"] for r in t6.snapshot()["rocs"]]))

# 12. remove() still does what the card asks of it - the button was never the bug, and a
# regression here would be blamed on the UI again.
p7 = fresh("rm.json")
t7 = R.RocTracker(config_path=p7)
a = t7.add("shore", name="keep", lat=38.79, lon=-75.161)
b = t7.add("shore", name="drop", lat=38.79, lon=-75.161)
gone = t7.remove(b)
check("12. remove() removes the entry, reports True, and persists the removal",
      lambda: gone is True and [r["id"] for r in t7.snapshot()["rocs"]] == [a]
      and names(p7) == ["keep"],
      lambda: "returned %s, live=%s, file=%s" % (gone, [r["name"] for r in t7.snapshot()["rocs"]],
                                                 names(p7)))
check("12b. ... and removing an unknown id is False, not a crash",
      lambda: t7.remove("no-such-roc") is False)

# 13. ROC_PERSIST_MAX is the operator's number, read from the source rather than assumed.
check("13. the cap is %d, as asked" % 3, lambda: R.ROC_PERSIST_MAX == 3,
      lambda: "ROC_PERSIST_MAX=%s" % R.ROC_PERSIST_MAX)

# ---- 14. the file is written whole or not at all (the 2026-10-16 review, finding 25) ------------------------------ #
p4 = fresh("torn.json")
t4 = R.RocTracker(config_path=p4)
t4.add("shore", name="A", lat=38.79, lon=-75.161)
before4 = open(p4, "rb").read()
_real_dump = R.json.dump


def _torn_dump(obj, fh, **k):
    fh.write('{"rocs": [{"id": "half')
    raise OSError(28, "No space left on device")


R.json.dump = _torn_dump
try:
    t4.add("shore", name="B", lat=38.80, lon=-75.160)                 # the save fails part way
finally:
    R.json.dump = _real_dump
after4 = open(p4, "rb").read()
left4 = [f for f in os.listdir(TMP) if f.startswith("torn.json.")]
t4.add("shore", name="C", lat=38.81, lon=-75.159)                     # the disk is back
check("14. A SAVE INTERRUPTED PART WAY (the disk full) leaves the file as it was, byte for byte, and no temp file - it was "
      "written in place, and a crash mid-write left a file that loaded as an empty registry without a word; the next save "
      "writes every ROC",
      lambda: after4 == before4 and left4 == [] and names(p4) == ["A", "B", "C"],
      lambda: "file %s; temp files %s; then %s" % ("unchanged" if after4 == before4 else "CHANGED: %r" % after4[:60], left4, names(p4)))

# ---- 15. a file that is not one is KEPT and said, and a wrong shape cannot stop the console (the review of 2026-11-29) #
# It was read as an empty registry without a word, and the next ROC placed wrote a fresh file over it; and a file in the
# wrong shape raised out of _load - at import, so the console did not start.
import contextlib  # noqa: E402
import hashlib  # noqa: E402
import io  # noqa: E402


def _load_said(path):
    """(the tracker or the exception, what it said on stderr)."""
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        try:
            got = R.RocTracker(config_path=path)
        except Exception as e:                      # noqa: BLE001 - reported by the check
            got = e
    return got, err.getvalue()


BAD15 = b'{"rocs": [{"id": "shore-1", "name": "Pier office", "kind": "shore", "lat": 38.79, "lon": -75.1'
p15 = fresh("trunc.json")
with open(p15, "wb") as f:
    f.write(BAD15)
t15, said15 = _load_said(p15)
kept15 = "%s.corrupt-%s" % (p15, hashlib.sha1(BAD15).hexdigest()[:10])
if isinstance(t15, R.RocTracker):
    t15.add("shore", name="New", lat=38.79, lon=-75.161)                    # the next placement writes a fresh file
check("15. a roc_config.json that will not parse is COPIED ASIDE byte for byte and SAID before the next placement writes "
      "over it (was: an empty registry without a word, and the operator's cards kept in no file)",
      lambda: isinstance(t15, R.RocTracker) and os.path.exists(kept15) and open(kept15, "rb").read() == BAD15
      and "kept as trunc.json.corrupt-" in said15 and names(p15) == ["New"],
      lambda: "loaded %s; kept %s; said %r" % (type(t15).__name__, os.path.exists(kept15), said15.strip()[:100]))

shapes15 = {"a list": b"[]", "rocs null": b'{"rocs": null}',
            "an id that is a number": b'{"rocs": [{"id": 5, "name": "X"}, '
                                      b'{"id": "shore-2", "name": "Good", "lat": 38.79, "lon": -75.16}]}',
            "a name, a position and a heading that are not what they claim":
                b'{"rocs": [{"id": "ship-3", "kind": "ship", "name": ["x"], "lat": "abc", "lon": -75.16, '
                b'"heading": "east"}]}',
            "a whole one, as this console writes it":
                b'{"rocs": [{"id": "ship-4", "name": "Fine", "kind": "ship", "status": "staged", "range_m": 50.0, '
                b'"bearing_deg": 180.0, "ref": "relative", "lat": 38.79, "lon": -75.16, "heading": 90.0, '
                b'"speed_kn": 0.0}, {"id": "shore-5", "name": "Unplaced", "kind": "shore", "status": "staged", '
                b'"range_m": 30.0, "bearing_deg": 0.0, "ref": "true", "lat": null, "lon": null}]}'}
got15, said15b = {}, {}
for k, raw in shapes15.items():
    pk = fresh("shape-%d.json" % len(got15))
    with open(pk, "wb") as f:
        f.write(raw)
    t, said15b[k] = _load_said(pk)
    got15[k] = (sorted(r["id"] for r in t.snapshot()["rocs"]) if isinstance(t, R.RocTracker)
                else "RAISED %s: %s" % (type(t).__name__, t))
    if os.path.exists("%s.corrupt-%s" % (pk, hashlib.sha1(raw).hexdigest()[:10])):
        got15[k] = (got15[k], "kept")
_odd15 = "a name, a position and a heading that are not what they claim"
check("15b. a roc_config.json in the wrong SHAPE does not stop the console: a list or rocs null is no ROC, a record whose id "
      "is not text is skipped and the good one loads, and a name, position or heading that is not what it claims is the "
      "default - each SAID, and the file KEPT as it was, since the next save writes it without them; a whole file is "
      "neither (was: AttributeError / TypeError out of the registry at import; then rocs null and the defaults unsaid, "
      "and written over)",
      lambda: got15 == {"a list": ([], "kept"), "rocs null": ([], "kept"), "an id that is a number": (["shore-2"], "kept"),
                        _odd15: (["ship-3"], "kept"), "a whole one, as this console writes it": ["ship-4", "shore-5"]}
      and "its rocs are not a list" in said15b["rocs null"]
      and "ship-3's position, name, heading not what it claims" in said15b[_odd15]
      and said15b["a whole one, as this console writes it"] == "",
      lambda: "%s; said %s" % (got15, {k: s.strip()[:110] for k, s in said15b.items()}))

# ---- 15c. ... and an EMPTY file is said, and NOT copied: there is nothing in it to keep ------------------------------ #
# The copy of 15 made a `.corrupt-` of nothing - and tests/roc_tracks.py names os.devnull ("nul" on Windows) as its
# file, so the review's own sweep, run from the repo root, left nul.corrupt-da39a3ee5e there (2026-11-29). The null
# device is read here with a scratch folder as the working directory, and that folder must stay empty.
said15c, left15c = {}, {}
for k, raw in {"empty": b"", "blank": b"  \r\n"}.items():
    pk = fresh("empty-%s.json" % k)
    with open(pk, "wb") as f:
        f.write(raw)
    t, said15c[k] = _load_said(pk)
    left15c[k] = (sorted(r["id"] for r in t.snapshot()["rocs"]) if isinstance(t, R.RocTracker) else repr(t),
                  sorted(n for n in os.listdir(TMP) if n.startswith(os.path.basename(pk) + ".")))
cwd15c = fresh("cwd15c")                            # inside TMP, which goes at exit (tests/state_dir.py 1b)
os.makedirs(cwd15c)
_here15c = os.getcwd()
os.chdir(cwd15c)
try:
    t_null, said_null = _load_said(os.devnull)
finally:
    os.chdir(_here15c)
check("15c. ... and an EMPTY roc_config.json is said as empty and NOT copied aside - there is nothing in it to keep - nor "
      "is the null device a suite names as its file (was: a `.corrupt-` copy of nothing, and nul.corrupt-da39a3ee5e "
      "in the folder the suite ran from)",
      lambda: all(v == ([], []) for v in left15c.values())
      and all("is empty - no ROC is restored" in s for s in said15c.values())
      and isinstance(t_null, R.RocTracker) and "is empty" in said_null and os.listdir(cwd15c) == [],
      lambda: "left %s; said %s; the null device: %s, said %r, left in its folder %s"
              % (left15c, {k: s.strip()[:60] for k, s in said15c.items()}, type(t_null).__name__,
                 said_null.strip()[:60], os.listdir(cwd15c)))

# ---- 16-16e. A SHIP SAVED UNDER WAY COMES BACK HELD (2026-12-13, the plan of 2026-12-12, step 9) ------------------- #
# A ship saved ACTIVE came back active, and the sim loop steamed her from the first second of every session - from the
# last save's position, on her heading, knowing nothing of land - so a test mothership ran on, a session at a time, for
# hundreds of kilometers inland, and the recorder wrote her every ten seconds. Her way is a session fact now, as HOME
# is: read HELD where the file has her, heading and speed kept, and one Confirm starts her. THE FIXTURE IS MADE UP - a
# position in open ocean and names of no vessel - in the shape this console writes; the repository is public.
import time  # noqa: E402

SHIP16 = {"id": "ship-7", "name": "Test Tender", "kind": "ship", "status": "active", "range_m": 30.0,
          "bearing_deg": 180.0, "ref": "relative", "lat": 10.25, "lon": -20.5, "heading": 0.0, "speed_kn": 1.5}
SHORE16 = {"id": "shore-8", "name": "Test Quay", "kind": "shore", "status": "active", "range_m": 20.0,
           "bearing_deg": 90.0, "ref": "true", "lat": 10.2, "lon": -20.45}
CONTROL16 = {"id": "ship-9", "name": "Control Ship", "kind": "ship", "status": "staged", "range_m": 30.0,
             "bearing_deg": 180.0, "ref": "relative", "lat": 10.3, "lon": -20.6, "heading": 90.0, "speed_kn": 3.0}
p16 = fresh("under_way.json")
with open(p16, "w", encoding="utf-8") as f:
    json.dump({"rocs": [SHIP16, SHORE16, CONTROL16]}, f, indent=2)
bytes16 = open(p16, "rb").read()
t16, said16 = _load_said(p16)


def roc16(rid):
    return next(r for r in t16.snapshot()["rocs"] if r["id"] == rid)


s16, q16 = roc16("ship-7"), roc16("shore-8")
# ... and her heading kept when it is not the default 000 a new ship is given: another under way on 135 at 2.0 kn
p16h = fresh("under_way_135.json")
with open(p16h, "w", encoding="utf-8") as f:
    json.dump({"rocs": [dict(SHIP16, heading=135.0, speed_kn=2.0)]}, f, indent=2)
h16 = _load_said(p16h)[0].snapshot()["rocs"][0]
check("16. A SHIP SAVED UNDER WAY COMES BACK HELD: an active ship at 1.5 kn on 000 is read STAGED and still, at the file's "
      "position, her heading and speed kept on the card (and another's 135 at 2.0 kn); the active shore ROC beside her "
      "still active; and the file's bytes unchanged - nothing written at load (was: active and steaming from the first "
      "second of every session)",
      lambda: s16["status"] == "staged" and s16["moving"] is False and s16["sog"] == 0.0
      and (s16["lat"], s16["lon"]) == (10.25, -20.5) and s16["heading"] == 0.0 and s16["speed_kn"] == 1.5
      and (h16["status"], h16["heading"], h16["speed_kn"]) == ("staged", 135.0, 2.0)
      and q16["status"] == "active" and open(p16, "rb").read() == bytes16,
      lambda: "ship %s moving=%s sog=%s at %s,%s hdg %s spd %s; the other %s hdg %s spd %s; shore %s; file %s"
              % (s16["status"], s16["moving"], s16["sog"], s16["lat"], s16["lon"], s16["heading"], s16["speed_kn"],
                 h16["status"], h16["heading"], h16["speed_kn"], q16["status"],
                 "unchanged" if open(p16, "rb").read() == bytes16 else "WRITTEN"))

# 16b. AND THE SIM LOOP LEAVES HER WHERE SHE IS - asked only once a confirmed CONTROL ship in the same tracker has moved,
# so a loop that never ticked (a loaded machine, the 40-minute hook) cannot pass it.
t16.confirm("ship-9")
c0 = (roc16("ship-9")["lat"], roc16("ship-9")["lon"])
t16.start_sim(period_s=0.05)
_end16 = time.monotonic() + 15.0
while time.monotonic() < _end16 and (roc16("ship-9")["lat"], roc16("ship-9")["lon"]) == c0:
    time.sleep(0.02)
c1 = (roc16("ship-9")["lat"], roc16("ship-9")["lon"])
h1 = (roc16("ship-7")["lat"], roc16("ship-7")["lon"])
check("16b. ... and the sim loop leaves her where the file has her: once the confirmed control ship beside her has moved, "
      "the held ship has not (was: steamed north from the first tick)",
      lambda: c1 != c0 and h1 == (10.25, -20.5) and roc16("ship-7")["status"] == "staged",
      lambda: "control %s -> %s; held ship at %s" % (c0, c1, h1))

# 16c. ONE CONFIRM STARTS HER: she steams on 000 - north, her longitude unchanged (polled, with a bound).
t16.confirm("ship-7")
_end16 = time.monotonic() + 15.0
while time.monotonic() < _end16 and roc16("ship-7")["lat"] == 10.25:
    time.sleep(0.02)
s16c = roc16("ship-7")
t16.stop()
check("16c. ... and one Confirm starts her: active, moving, steaming on 000 - north of the file's position, her longitude "
      "unchanged",
      lambda: s16c["status"] == "active" and s16c["moving"] is True and s16c["lat"] > 10.25
      and abs(s16c["lon"] - (-20.5)) < 1e-9,
      lambda: "%s moving=%s at %s,%s" % (s16c["status"], s16c["moving"], s16c["lat"], s16c["lon"]))

# 16d. A SHIP LYING STILL IS NOT HELD: at speed 0 nothing moves her, so she comes back active, as saved - and can be HOME.
p16d = fresh("still.json")
with open(p16d, "w", encoding="utf-8") as f:
    json.dump({"rocs": [dict(SHIP16, speed_kn=0.0)]}, f, indent=2)
t16d, said16d = _load_said(p16d)
check("16d. a ship saved active at speed 0 comes back ACTIVE, as saved - she does not move, and may be selected as HOME "
      "(tests/home_spawn.py boots on one) - and nothing is said of her",
      lambda: t16d.snapshot()["rocs"][0]["status"] == "active" and t16d.select_home("ship-7") is True and said16d == "",
      lambda: "status %s; said %r" % (t16d.snapshot()["rocs"][0]["status"], said16d.strip()[:120]))

# 16e. WHAT IS SAID, WORD FOR WORD: the one line a held ship is given, and nothing else. A word changed fails here.
WORDS16 = ["[roc] under_way.json: ship-7 (Test Tender) was under way when saved - read HELD where the file has her; "
           "Confirm starts her"]
check("16e. the note a held ship is given, word for word, once, on the console's window - and nothing else is said",
      lambda: said16.splitlines() == WORDS16,
      lambda: "said %r" % said16)

print("%d checks, %d failed" % (ran, fails))
sys.exit(1 if fails else 0)
