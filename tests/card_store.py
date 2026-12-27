"""tests/card_store.py - the console keeps what is on the Survey card, so a reload of the page brings it back.

The review of bounded survey planning (2026-12-25), finding S7: the pattern being worked, its settings and its punch
were in the page's memory alone, so a reload brought the survey area back with no lines on it. The console keeps them
now, beside the plan and not in it (asv_console.py, THE SURVEY CARD). The page's half is tests/card_keep.js.

THE RULES:
  * The drawing and its punch are two files: the drawing is written at each change, the punch once.
  * The punch is one text, answered exactly as it came: the console never reads into it.
  * A punch is answered only with the drawing that names it.
  * A drawing that cannot be read is said, never taken for none; a punch that cannot be read is said, and the drawing
    is answered all the same.
  * A save that a page made before the last one written for it is not written over it.
  * A body that is not a card is refused in words and writes nothing.

  python tests/card_store.py      # exit 0 = pass, 1 = fail   (stdlib only)

Everything runs against a TEMP plan path: the module's MISSION_PATH is re-pointed before anything is read or written.
"""
import atexit
import importlib.util as _ilu
import json
import os
import shutil
import socket
import sys
import tempfile
import threading
import urllib.error
import urllib.request


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - "
          + " | ".join(traceback.format_exception_only(_t, _e)).strip())
    print("\n1 CHECK(S) FAILED (crashed before finishing)")
    sys.exit(1)


sys.excepthook = _crash_report

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)
# (ASV_APP points this at a SIDECAR copy of the tree for a mutation run)
_APP_UNDER_TEST = os.environ.get("ASV_APP") or APP
_spec = _ilu.spec_from_file_location("asv_console_under_test", os.path.join(_APP_UNDER_TEST, "asv_console.py"))
_C = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_C)

fails = 0


def check(name, cond, detail=""):
    global fails
    ok = False
    try:
        ok = bool(cond() if callable(cond) else cond)
    except Exception as e:                        # a check that raises is a failed check
        detail = "THREW %s: %s" % (type(e).__name__, e)
    print(("  ok   " if ok else "  FAIL ") + name + ("   [%s]" % detail if detail else ""))
    if not ok:
        fails += 1


TMP = tempfile.mkdtemp(prefix="asv_card_store_")
atexit.register(shutil.rmtree, TMP, True)
_C.MISSION_PATH = os.path.join(TMP, "mission.json")
_C._MISSION_CACHE = None
CARD, PUNCH = _C.card_path(), _C.card_punch_path()

A = {"lat": 44.9, "lon": -67.0}
B = {"lat": 44.91, "lon": -67.01}


def drawing(**more):
    """A drawing as the page sends one: two corners down and the settings beside them."""
    return dict({"v": 1, "pat": {"A": A, "B": B, "C": None, "align": 1}, "max_depth": "12", "punch": None}, **more)


def call(f, *a):
    """The call's answer, or what it raised, by name and in its words: a check's to judge, not the suite's to crash on."""
    try:
        return f(*a)
    except Exception as e:
        return "%s: %s" % (type(e).__name__, e)


def raw(p):
    try:
        with open(p, "rb") as f:
            return f.read()
    except FileNotFoundError:
        return None


def written_at(p):
    """When the file was last written, or None where there is none."""
    try:
        return os.path.getmtime(p)
    except FileNotFoundError:
        return None


print("The Survey card - kept on the console, beside the plan:")

# 1. no file is no card
r1 = _C.load_card()
check("1. with no file there is no card and no punch, and no file is made by reading",
      r1 == {"card": None, "punch": None} and raw(CARD) is None and raw(PUNCH) is None, repr(r1))
check("1b. the two files lie beside the plan and are named off it, so a console moved to another folder takes them along",
      (CARD, PUNCH) == (_C.MISSION_PATH + ".card.json", _C.MISSION_PATH + ".card-punch.json"))

# 2. a drawing is kept as it came
d2 = drawing(reverse=True, start=None, duration=2.5, note="corner “A” – 45°")
s2 = call(_C.save_card, {"card": d2})
check("2. a drawing with no punch is kept exactly as it came, settings the console knows nothing of included, and no "
      "punch file is made for it",
      s2 is True and _C.load_card() == {"card": d2, "punch": None} and raw(PUNCH) is None, repr(s2))

# 3. a punch: one text, back exactly as it came
TEXT = '{"v":1,"clip":[[44.9,-67.0]],"say":"runs 1\\u20132 \\"cut\\"\\n"}   \t – “not” re-written: 1.10, 1e-7, {'
s3 = call(_C.save_card, {"card": drawing(punch={"id": "p1", "for": {"buffer": 10}}), "punch": {"id": "p1", "text": TEXT}})
r3 = _C.load_card()
check("3. a punch is one text, answered character for character as it came - text that is not JSON included, so it is "
      "never read into",
      s3 is True and r3["punch"] == {"id": "p1", "text": TEXT} and r3["card"]["punch"] == {"id": "p1", "for": {"buffer": 10}},
      repr(s3))

# 4. a drawing saved again leaves the punch it names alone
m4, b4 = written_at(PUNCH), raw(PUNCH)
if m4 is not None:
    m4 -= 100                                      # (long enough ago that a write now shows)
    os.utime(PUNCH, (m4, m4))
call(_C.save_card, {"card": drawing(max_depth="14", punch={"id": "p1"})})
r4 = _C.load_card()
check("4. the drawing saved again with the same punch named does not write the punch again, and both are answered",
      lambda: b4 is not None and raw(PUNCH) == b4 and abs(written_at(PUNCH) - m4) < 5
      and r4["card"]["max_depth"] == "14" and r4["punch"] == {"id": "p1", "text": TEXT})

# 5. a punch no drawing names is no punch
call(_C.save_card, {"card": drawing()})
r5 = _C.load_card()
call(_C.save_card, {"card": drawing(punch={"id": "p2"})})
r5b = _C.load_card()
check("5. a punch is answered only with the drawing that names it: a drawing that names none has none, and one that "
      "names another the console was never sent has none either - the drawing answered, nothing raised",
      r5["punch"] is None and r5b["punch"] is None and r5b["card"]["punch"] == {"id": "p2"} and "punch_error" not in r5b,
      repr(r5b)[:160])
with open(PUNCH, "wb") as f:
    f.write(b"{ not json")
call(_C.save_card, {"card": drawing()})
r5c = call(_C.load_card)
check("5b. ... and of a drawing that names none its punch file is not read: a damaged one is not said to be this drawing's",
      isinstance(r5c, dict) and r5c["punch"] is None and "punch_error" not in r5c, repr(r5c)[:160])

# 6. the punch is on the disk before the drawing that names it
order6 = []
write0 = _C._write_json_atomic


def writes(path, obj, durable=False):
    order6.append((os.path.basename(path), durable))
    return write0(path, obj, durable)


_C._write_json_atomic = writes
try:
    call(_C.save_card, {"card": drawing(punch={"id": "p3"}), "punch": {"id": "p3", "text": "3"}})
finally:
    _C._write_json_atomic = write0
check("6. the punch is written first and the drawing that names it after, each put on the disk before it replaces the last",
      order6 == [("mission.json.card-punch.json", True), ("mission.json.card.json", True)], repr(order6))


# 6b. a drawing whose write fails leaves the drawing held as it was, and is not counted as written
def fails_at(name):
    def w(path, obj, durable=False):
        if path.endswith(name):
            raise PermissionError("a reader holds the file")
        return write0(path, obj, durable)
    return w


call(_C.save_card, {"card": drawing(max_depth="6"), "by": "page-6", "n": 1})
b6 = raw(CARD)
_C._write_json_atomic = fails_at(".card.json")
try:
    try:
        _C.save_card({"card": drawing(max_depth="7"), "by": "page-6", "n": 2})
        said6 = None
    except OSError as e:
        said6 = str(e)
finally:
    _C._write_json_atomic = write0
held6 = raw(CARD) == b6
again6 = call(_C.save_card, {"card": drawing(max_depth="7"), "by": "page-6", "n": 2})
check("6b. a drawing that could not be written is raised to the page and leaves the one held as it was, and the same save "
      "sent again is written",
      said6 is not None and held6 and again6 is True and _C.load_card()["card"]["max_depth"] == "7", "%r %r" % (said6, again6))

# 7. an older save of the same page never lands over a newer one
s7 = [call(_C.save_card, {"card": drawing(max_depth=t), "by": by, "n": n})
      for t, by, n in (("20", "page-a", 5), ("19", "page-a", 4), ("21", "page-a", 6), ("22", "page-b", 1), ("23", "page-a", 7))]
r7 = _C.load_card()["card"]["max_depth"]
s7a = [call(_C.save_card, {"card": drawing(max_depth=t), "by": by, "n": n})
       for t, by, n in (("24", "page-a", 7), ("25", "page-c", 0), ("26", "page-b", 1), ("27", "page-a", 6))]
r7a = _C.load_card()["card"]["max_depth"]
call(_C.save_card, {"card": drawing(max_depth="30", punch={"id": "p7"}), "by": "page-a", "n": 9})
s7b = call(_C.save_card, {"card": drawing(max_depth="29", punch={"id": "p7"}), "punch": {"id": "p7", "text": "seven"}, "by": "page-a", "n": 8})
r7b = _C.load_card()
check("7. a save counted behind the last one written for its page is not written, one counted after it is, and another "
      "page's count is its own",
      s7 == [True, False, True, True, True] and r7 == "23", "%r then %r" % (s7, r7))
check("7a. ... nor is the same save come twice, or one of a page that has been left, once the page after it has saved",
      s7a == [False, True, False, False] and r7a == "25", "%r then %r" % (s7a, r7a))
check("7b. ... but a punch that comes with one is written: the newer drawing may name it",
      s7b is False and r7b["card"]["max_depth"] == "30" and r7b["punch"] == {"id": "p7", "text": "seven"}, repr(s7b))
s7c = call(_C.save_card, {"card": drawing(max_depth="31")})
check("7c. a save with no count is written whatever was held", s7c is True and _C.load_card()["card"]["max_depth"] == "31")
for k in range(3 * _C.CARD_PAGES_MAX):
    call(_C.save_card, {"card": drawing(), "by": "load-%d" % k, "n": 1})
s7d = [call(_C.save_card, {"card": drawing(), "by": "load-%d" % k, "n": 1}) for k in (3 * _C.CARD_PAGES_MAX - 1, 2 * _C.CARD_PAGES_MAX)]
check("7d. the counts of the last %d page loads are remembered, and no more" % _C.CARD_PAGES_MAX,
      s7d == [False, False] and len(_C._card_counts) == _C.CARD_PAGES_MAX, "%r, %d held" % (s7d, len(_C._card_counts)))

call(_C.save_card, {"card": drawing(max_depth="50"), "by": "a page in use", "n": 1})
for k in range(_C.CARD_PAGES_MAX - 1):
    call(_C.save_card, {"card": drawing(), "by": "before-%d" % k, "n": 1})
call(_C.save_card, {"card": drawing(max_depth="51"), "by": "a page in use", "n": 5})
for k in range(_C.CARD_PAGES_MAX - 1):
    call(_C.save_card, {"card": drawing(), "by": "after-%d" % k, "n": 1})
s7e = call(_C.save_card, {"card": drawing(max_depth="49"), "by": "a page in use", "n": 4})
check("7e. ... counted from each page's last save, so a page in use is not forgotten for others that came and went",
      s7e is False, repr(s7e))

# 8. no card
call(_C.save_card, {"card": drawing(punch={"id": "p8"}), "punch": {"id": "p8", "text": "8"}})
s8 = call(_C.save_card, {"card": None})
check("8. no card is kept as none, and its punch goes with it: both files say so",
      s8 is True and _C.load_card() == {"card": None, "punch": None} and json.loads(raw(CARD)) is None
      and json.loads(raw(PUNCH)) is None, repr(s8))

# 9. refusals write nothing
call(_C.save_card, {"card": drawing(punch={"id": "p9"}), "punch": {"id": "p9", "text": "nine"}})
b9 = (raw(CARD), raw(PUNCH))
big = {"id": "p9", "text": "x" * 20}
BAD = [
    None, [], {}, {"punch": None}, {"card": []}, {"card": "none"}, {"card": {}}, {"card": drawing(v=2)}, {"card": drawing(v=True)},
    {"card": drawing(pat=[])}, {"card": drawing(pat={"A": {"lat": 91, "lon": 0}, "B": None, "C": None, "align": 0})},
    {"card": drawing(pat={"A": A, "B": "there", "C": None, "align": 0})},
    {"card": drawing(pat={"A": A, "B": B, "C": {"lat": 1}, "align": 0})},
    {"card": drawing(pat={"A": A, "B": B, "C": None, "align": 3})}, {"card": drawing(pat={"A": A, "B": B, "C": None, "align": True})},
    {"card": drawing(pat={"A": A, "B": B, "C": None})},
    {"card": drawing(punch="p9")}, {"card": drawing(punch={})}, {"card": drawing(punch={"id": ""})},
    {"card": drawing(punch={"id": "x" * 65})}, {"card": drawing(punch={"id": 9})},
    {"card": drawing(note="x" * _C.CARD_MAX_CHARS)},
    {"card": drawing(), "punch": big}, {"card": None, "punch": big}, {"card": drawing(punch={"id": "other"}), "punch": big},
    {"card": drawing(punch={"id": "p9"}), "punch": "text"}, {"card": drawing(punch={"id": "p9"}), "punch": {"id": "p9"}},
    {"card": drawing(punch={"id": "p9"}), "punch": {"id": "p9", "text": ["x"]}},
    {"card": drawing(punch={"id": "p9"}), "punch": {"id": "p9", "text": "x", "more": 1}},
    {"card": drawing(punch={"id": "p9"}), "punch": {"id": "p9", "text": "x" * (_C.CARD_PUNCH_MAX_CHARS + 1)}},
    {"card": drawing(), "by": "page"}, {"card": drawing(), "n": 3}, {"card": drawing(), "by": "page", "n": True},
    {"card": drawing(), "by": "page", "n": -1}, {"card": drawing(), "by": "page", "n": 1.5}, {"card": drawing(), "by": "", "n": 1},
    {"card": drawing(), "by": "x" * 65, "n": 1}, {"card": drawing(), "more": 1}]
said9 = [call(_C.save_card, b) for b in BAD]
check("9. a body that is not a card is refused in words and writes nothing: no card field, no version, a corner that is "
      "no position, an alignment that is none, a punch that is not the one named, too much text, a count that is none, "
      "an unknown field",
      all(isinstance(x, str) and x.startswith("CardRefused") and "nothing was saved" in x for x in said9)
      and (raw(CARD), raw(PUNCH)) == b9,
      "not refused: %r" % [i for i, x in enumerate(said9) if not (isinstance(x, str) and "nothing was saved" in x)])
s9b = [call(_C.save_card, {"card": c}) for c in
       (drawing(pat=None), drawing(pat={"A": A, "B": None, "C": None, "align": 0}), {"v": 1})]
check("9b. a card with no pattern, one with one corner down, and one with nothing but its version are cards",
      s9b == [True, True, True], repr(s9b))

# 10. a drawing that cannot be read is never "no card"
call(_C.save_card, {"card": drawing(punch={"id": "p10"}), "punch": {"id": "p10", "text": "ten"}})
good = (raw(CARD), raw(PUNCH))
said10, aside10 = [], []
for bad in (b"{ not json", b"", b"[1, 2]", b'{"v": 2}', b'{"v": 1, "pat": {"A": 7}}', b'"none"'):
    with open(CARD, "wb") as f:
        f.write(bad)
    said10.append(call(_C.load_card))
    aside10.append(raw(CARD) == bad)
kept10 = sorted(n for n in os.listdir(TMP) if ".card.json.corrupt-" in n)
with open(CARD, "wb") as f:
    f.write(good[0])
check("10. a drawing that will not parse, is empty or is not a card is said in words, never answered as no card, and is "
      "left as it is; the bytes that will not parse are copied aside, once",
      lambda: all(isinstance(x, str) and x.startswith("MissionUnavailable") and "survey card" in x for x in said10)
      and all(aside10) and len(kept10) == 1 and raw(os.path.join(TMP, kept10[0])) == b"{ not json", "%r | %r" % (kept10, said10[0]))
call(_C.load_card)
with open(CARD, "wb") as f:
    f.write(b"{ not json")
s10b = call(_C.save_card, {"card": drawing(max_depth="33")})
check("10b. ... and a new drawing is written over one that cannot be read: the card is worked on, and its damaged bytes are "
      "kept aside", lambda: s10b is True and _C.load_card()["card"]["max_depth"] == "33"
      and os.path.exists(os.path.join(TMP, kept10[0])))

# 11. a punch that cannot be read is said, and the drawing answered
got11 = []
for bad in (b"{ not json", b"[]", b'{"v": 1, "id": "p10", "text": 7}', b'{"v": 2, "id": "p10", "text": "ten"}', b"null"):
    with open(CARD, "wb") as f:
        f.write(good[0])
    with open(PUNCH, "wb") as f:
        f.write(bad)
    got11.append(call(_C.load_card))
if raw(PUNCH) is not None:
    os.remove(PUNCH)
got11.append(call(_C.load_card))
check("11. a punch file that is damaged, is not one, or is not there leaves the drawing answered with no punch, and the "
      "one that will not parse is said",
      all(isinstance(g, dict) and g["card"]["punch"] == {"id": "p10"} and g["punch"] is None for g in got11)
      and "Punch Out" in got11[0].get("punch_error", "") and not any("punch_error" in g for g in got11[1:]),
      repr(got11[0])[:200])

# 12. over HTTP
_s = socket.socket()
_s.bind(("127.0.0.1", 0))
PORT = _s.getsockname()[1]
_s.close()
srv = _C.Server(("127.0.0.1", PORT), _C.Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()


def http(path, body=None):
    req = urllib.request.Request("http://127.0.0.1:%d%s" % (PORT, path), method="GET" if body is None else "POST",
                                 data=None if body is None else (body if isinstance(body, bytes) else json.dumps(body).encode()),
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")


try:
    d12 = drawing(punch={"id": "p12"}, note="à – ok")
    c_set, j_set = http("/api/card", {"card": d12, "punch": {"id": "p12", "text": TEXT}, "by": "page-h", "n": 3})
    c_old, j_old = http("/api/card", {"card": drawing(), "by": "page-h", "n": 2})
    c_get, j_get = http("/api/card")
    c_bad, j_bad = http("/api/card", {"card": drawing(v=3)})
    c_cut, j_cut = http("/api/card", b'{"card": {"v": 1, "pat"')          # (a page left with its save half sent)
    c_get2, j_get2 = http("/api/card")
    check("12. over HTTP: a POST is kept and GET answers the drawing and its punch as they came; an older save says it was "
          "not written; a body that is not a card, or was cut off on its way, is a 400 in words that changes nothing",
          c_set == 200 and j_set == {"ok": True, "kept": True} and c_old == 200 and j_old == {"ok": True, "kept": False}
          and c_get == 200 and j_get == {"card": d12, "punch": {"id": "p12", "text": TEXT}} and c_bad == 400 and c_cut == 400
          and "nothing was saved" in j_bad.get("error", "") and "nothing was saved" in j_cut.get("error", "")
          and (c_get2, j_get2) == (c_get, j_get),
          "%s %s, old %s, get %s, bad %s, cut %s %s" % (c_set, j_set, j_old, c_get, c_bad, c_cut, j_cut))
    with open(CARD, "wb") as f:
        f.write(b"{ not json")
    c_g3, j_g3 = http("/api/card")
    _C._write_json_atomic = fails_at(".card.json")
    try:
        c_p3, j_p3 = http("/api/card", {"card": drawing()})
    finally:
        _C._write_json_atomic = write0
    check("13. a drawing that cannot be read is a 503 in words on the GET, and one that cannot be written is a 503 in words "
          "on the POST",
          c_g3 == 503 and "survey card" in j_g3.get("error", "") and c_p3 == 503
          and "the survey card could not be saved" in j_p3.get("error", ""),
          "GET %s, POST %s %s" % (c_g3, c_p3, j_p3.get("error", "")[:90]))
finally:
    srv.shutdown()

# 14. the command record says what was kept, never the drawing or the text
b14 = [_C._command_body("/api/card", b) for b in (
    {"card": drawing(punch={"id": "p"}), "punch": {"id": "p", "text": "12345"}, "by": "page", "n": 1},
    {"card": drawing(pat=None)}, {"card": None}, {"card": 7, "punch": [1]})]
check("14. the recording holds whether the card has a pattern and names a punch, and how long a punch came with it - not "
      "the drawing, and not the text",
      b14 == [{"card": {"pattern": True, "punch": True}, "punch_chars": 5}, {"card": {"pattern": False, "punch": False}, "punch_chars": 0},
              {"card": None, "punch_chars": 0}, {"card": None, "punch_chars": 0}], repr(b14))

# 15. what the page asks of the water level: has the console read its station yet? (asv.html waterUnread)
W15, read15, said15 = _C.WaterLevel(), _C.fetch_water_level, []


def unread15():
    s = json.loads(json.dumps(W15.snapshot()))
    said15.append(s["source"] == "none" and s["fetched_at"] is None and not s["monitor_error"])


def fetch15(answer):
    """One pass of the monitor over a read that answers `answer`, or raises it."""
    def read(*_at):
        if isinstance(answer, Exception):
            raise answer
        return dict(answer)
    _C.fetch_water_level = read
    try:
        _C._monitor_pass(W15, "water", lambda: W15._fetch((44.9, -67.0)))
    finally:
        _C.fetch_water_level = read15


unread15()
fetch15(ValueError("the station's answer was cut short"))
unread15()
W15.forget_position()
unread15()
fetch15({"ok": False, "note": "no station near her"})
unread15()
W15.forget_position()
W15.set_manual(0.0)
unread15()
W15._stop.set()
W15._force.set()
check("15. until its station is read once the console says so in the words the page asks, a boat put down elsewhere "
      "included; a read that failed, one that found no level and a level set by hand are answers",
      said15 == [True, False, True, False, False], repr(said15))

print("\n" + ("%d CHECK(S) FAILED" % fails if fails else "all checks passed"))
sys.exit(1 if fails else 0)
