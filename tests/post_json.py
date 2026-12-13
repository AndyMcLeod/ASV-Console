"""tests/post_json.py - a POST must say it is JSON, and a stop is never refused (review #25, 2026-09-15).

Andy: "POST requests don't require JSON. The page already sends JSON, so requiring it costs nothing and blocks simple
posts from other websites."

A web page anywhere can make the operator's browser POST to the console without a preflight when the request is
"simple": a form, or a body labeled text/plain, form-urlencoded or multipart. A JSON label forces the browser to ask
first (OPTIONS), and the console grants no cross-origin access, so that POST never leaves the browser. So the console
refuses (415) a POST not labeled JSON - EXCEPT Stop, Pause and an E-STOP latch, honored whatever the label, because
the #10 rule stands: a garbled stop is still a stop. And an E-STOP whose body cannot be read, or does not say, now
LATCHES: the dispatcher read bool(body.get("on")), so a garbled E-STOP used to RELEASE a latched one.

DRIVEN: the console's own Handler on a Server in this process, its module ENGINE on a sim link, its state in a temp
folder (use_state_dir), and requests made with http.client so every header is exactly what the check says.

    python tests/post_json.py      # exit 0 = pass, 1 = fail   (stdlib only)

PROVEN BY MUTATION - 12 mutations RUN in a scratch clone (sidecar original, atomic writes, no bytecode, the source compared byte for
byte afterwards), 12/12 caught:
    no JSON rule (the reported fault) -> 1, 2, 5, 7     do_POST ignores the refusal -> 1, 2, 5, 7
    the label compared whole (charset/capitals) -> 3    Stop and Pause refused like the rest -> 4
    Pause refused -> 4                                  an E-STOP latch refused -> 5, 6
    an E-STOP release honored unlabeled -> 5, 7         the old reading, bool(on) -> 6
    0 not a release -> 6                                the dispatcher reads bool(on) again -> 6
    a refusal answered but not logged -> 7              cross-origin access offered -> 8
THE REVIEW OF 2026-11-29 (11-15): run on the code before (1f63658), 11, 12, 13, 14 and 15 FAIL; 11b - a stop taken
whatever it carries - passes on both, and guards the refusal that 11 adds from reaching a stop. 13 fails on the first
repair too, whose refusals named a cause they were not ("missing vessel id" for an id of 5) or spoke Python.

PROVEN BY MUTATION, 2026-12-06 (the follow-ups the A-M fixes left; Andy, 2026-12-06: "Fix the follow-ups") - 2 mutations
RUN against this suite, each one change in a scratch clone of the tree with this suite run there as the hook runs it; 2
caught here, none by a throw alone:
  * logHeaders labels nothing    -> 9
  * the port post labels nothing -> 9

LIVE (a temp console on port 8796 with logging, and a page served from port 8797 - another origin - in the in-app
browser): a no-cors fetch POSTing {"on": true} as text/plain to /api/cmd/arm was SENT by the browser and refused by the
console (the session log reads "/api/cmd/arm 415 a POST must be sent as JSON..."), the boat still disarmed; the same
POST labeled application/json never left the browser ("Failed to fetch" at the preflight, and no second arm in the
log). The console's own page then armed, latched and released E-STOP as before.

16 PROVEN BY MUTATION, 2026-12-11 (the operator's "Start step 2 of the plan") - 9 mutations RUN on a sidecar copy of the
tree, this suite run there as the hook runs it; 9 caught by 16, none by a throw alone:
  * no door in do_POST                    -> 16
  * a stop refused at the door            -> 16
  * the record keeps the NaN              -> 16
  * the door's words name no field        -> 16
  * the walk: lists not walked; only floats walked; the integer edge at 10 ** 500; a list index written as a key; a NaN
    float passed                          -> 16
13b PROVEN BY MUTATION, 2026-12-11 (the operator's "Start step 4 of the plan") - 4 mutations RUN on a sidecar copy of
the tree, this suite run there as the hook runs it; 4 caught by named checks, none by a throw alone:
  * a comms field not text taken again (no field checked) -> 13, 13b
  * the password not checked                               -> 13b
  * a tab id not text beaten again                         -> 13, 13b
  * the refusal in Python's words, not JSON's ("list")     -> 13b
On the code before (8623b23) 13b fails: each comms field not text answered 200 with nothing said - the text host
posted beside a number username taken - and a tab id that is a list or an object answered 200 with nothing said.
"""

import http.client
import importlib.util as _ilu
import json
import os
import re
import socket
import sys
import threading
import time


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.environ.get("ASV_APP") or os.path.join(HERE, "..")     # ASV_APP: a copy, for a mutation run (check 17's)
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(HERE, "lib"))
from console_state import ConsoleState  # noqa: E402

_spec = _ilu.spec_from_file_location("asv_console_post_json", os.path.join(APP, "asv_console.py"))
_C = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_C)

fails = 0
ran = 0


def check(name, cond, detail=""):
    global fails, ran
    ran += 1
    ok = False
    try:
        ok = bool(cond() if callable(cond) else cond)
        if callable(detail):
            detail = detail()
    except Exception as e:                        # a check that raises is a failed check
        detail = "THREW %s: %s" % (type(e).__name__, e)
    print(("  ok   " if ok else "  FAIL ") + name + ("   [%s]" % detail if detail else ""))
    if not ok:
        fails += 1


print("A POST must say it is JSON, and a stop is never refused:")

STATE = ConsoleState(prefix="asv_post_json_")
_C.use_state_dir(STATE.dir)


class _Log:                                        # the session recorder's command() and nothing else
    # ⚠ THE TWO THINGS THE TELEMETRY LOOP READS AS DATA, NOT CALLS (2026-09-30). `__getattr__` below answers every
    # name with a no-op function, so `LOG.quiet_after_s` arrived as a FUNCTION and the loop's log-quiet watch
    # (`now - since >= LOG.quiet_after_s`) raised a TypeError on every frame the sim boat sat home and idle - "the
    # telemetry loop raised in _log_quiet_watch ... and carries on" - while every check passed. Real values here:
    # the recorder is never quiet and never goes quiet. Check 10 holds the loop to it.
    quiet = False
    quiet_after_s = float("inf")

    def __init__(self):
        self.commands = []
        self.bodies = []                           # what each record carries (check 16: no NaN in it)
        self.kws = []                              # its attribution - the source and the reason among it (check 17)

    def command(self, path, body, code, error, **kw):   # client / rx_t / ms: the attribution (mission record, 2026-11-05)
        self.commands.append((path, code, error))
        self.bodies.append(body)
        self.kws.append(kw)

    def __getattr__(self, name):                   # every other recorder call is a no-op here
        return lambda *a, **k: None


LOG = _Log()
_C.LOG = LOG

_s = socket.socket()
_s.bind(("127.0.0.1", 0))
PORT = _s.getsockname()[1]
_s.close()
srv = _C.Server(("127.0.0.1", PORT), _C.Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()

E = _C.ENGINE
E.connect("sim", "", _C.DEFAULT_VCU_PORT, "tcp")
t0 = time.time()
while (E.status or {}).get("lat_deg") is None and time.time() - t0 < 20:
    time.sleep(0.1)


def post(path, body, ctype):
    """(status, parsed json or text). `body` is sent as given (str) or JSON-encoded; ctype None sends no label."""
    raw = body if isinstance(body, (bytes, str)) else json.dumps(body)
    raw = raw.encode("utf-8") if isinstance(raw, str) else raw
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=10)
    headers = {"Content-Length": str(len(raw))}
    if ctype is not None:
        headers["Content-Type"] = ctype
    c.putrequest("POST", path, skip_accept_encoding=True)
    for k, v in headers.items():
        c.putheader(k, v)
    c.endheaders(raw)
    r = c.getresponse()
    text = r.read().decode("utf-8", "replace")
    hdrs = dict((k.lower(), v) for k, v in r.getheaders())
    c.close()
    try:
        return r.status, json.loads(text), hdrs
    except ValueError:
        return r.status, text, hdrs


def err(obj):
    return obj.get("error", "") if isinstance(obj, dict) else str(obj)


# 1-2. the simple requests another website can send
s_plain, o_plain, _ = post("/api/cmd/arm", {"on": True}, "text/plain")
s_form, o_form, _ = post("/api/cmd/arm", "on=true", "application/x-www-form-urlencoded")
s_multi, o_multi, _ = post("/api/cmd/arm", "--x\r\nContent-Disposition: form-data; name=\"on\"\r\n\r\ntrue\r\n--x--\r\n",
                           "multipart/form-data; boundary=x")
s_none, o_none, _ = post("/api/cmd/arm", {"on": True}, None)
check("1. an Arm labeled text/plain, form-urlencoded, multipart or not labeled at all - the bodies another website can "
      "send without asking - is refused 415 in words, and the boat stays disarmed",
      lambda: (s_plain, s_form, s_multi, s_none) == (415, 415, 415, 415) and "JSON" in err(o_plain) and E.armed is False,
      lambda: "codes %s, %s, %s, %s; armed %s; '%s'" % (s_plain, s_form, s_multi, s_none, E.armed, err(o_plain)[:70]))

plan_before = open(_C.MISSION_PATH, "rb").read() if os.path.exists(_C.MISSION_PATH) else None
s_plan, o_plan, _ = post("/api/mission", json.dumps({"waypoints": [{"lat": 1, "lon": 2}], "lines": []}), "text/plain")
plan_after = open(_C.MISSION_PATH, "rb").read() if os.path.exists(_C.MISSION_PATH) else None
check("2. a plan POSTed as text/plain is refused before it is read as a plan - the plan file is untouched",
      lambda: s_plan == 415 and plan_after == plan_before,
      lambda: "code %s; plan file %s" % (s_plan, "unchanged" if plan_after == plan_before else "CHANGED"))

# 3. JSON is accepted, with or without a charset
s_json, o_json, _ = post("/api/cmd/arm", {"on": True}, "application/json")
armed_after_json = E.armed
post("/api/cmd/arm", {"on": False}, "application/json")
s_json_cs, o_json_cs, _ = post("/api/cmd/arm", {"on": True}, "Application/JSON; charset=utf-8")
check("3. the same Arm labeled application/json is obeyed - and so is 'Application/JSON; charset=utf-8'",
      lambda: s_json == 200 and armed_after_json is True and s_json_cs == 200 and E.armed is True,
      lambda: "codes %s, %s; armed %s then %s" % (s_json, s_json_cs, armed_after_json, E.armed))

# 4. a stop is never refused
far = ((E.status or {}).get("lat_deg", 0.0) + 0.003, (E.status or {}).get("lon_deg", 0.0))


def under_way():
    E.set_armed(True)
    E.go_to(*far)
    t = time.time()
    while E.run != "running" and time.time() - t < 5:
        time.sleep(0.05)
    return E.run


run0 = under_way()
s_pause, o_pause, _ = post("/api/cmd/pause", "", "text/plain")
run_paused = E.run
under_way()
s_stop, o_stop, _ = post("/api/cmd/stop", "{garbled", None)
run_stopped = E.run
under_way()
s_stop_form, _, _ = post("/api/cmd/stop", "please=stop", "application/x-www-form-urlencoded")
run_stopped_form = E.run
check("4. Pause and Stop are obeyed whatever they are labeled - text/plain, no label with a garbled body, a form - "
      "because a stop is never refused (the #10 rule)",
      lambda: run0 == "running" and (s_pause, s_stop, s_stop_form) == (200, 200, 200)
              and run_paused == "paused" and run_stopped != "running" and run_stopped_form != "running",
      lambda: "running %s; pause %s -> %s; stop %s -> %s; form stop %s -> %s"
              % (run0, s_pause, run_paused, s_stop, run_stopped, s_stop_form, run_stopped_form))

# 5-6. E-STOP: a latch is honored whatever the label, a release needs JSON, and a body that does not say latches
s_latch, _, _ = post("/api/cmd/estop", {"on": True}, "text/plain")
latched_plain = E.estop
s_release_plain, o_release_plain, _ = post("/api/cmd/estop", {"on": False}, "text/plain")
still_latched = E.estop
s_release_json, _, _ = post("/api/cmd/estop", {"on": False}, "application/json")
released_json = E.estop
check("5. an E-STOP LATCH labeled text/plain is obeyed; a RELEASE labeled text/plain is refused and it stays latched; a "
      "release labeled JSON is obeyed",
      lambda: s_latch == 200 and latched_plain is True and s_release_plain == 415 and still_latched is True
              and s_release_json == 200 and released_json is False,
      lambda: "latch %s -> %s; plain release %s -> latched %s; JSON release %s -> %s"
              % (s_latch, latched_plain, s_release_plain, still_latched, s_release_json, released_json))

outcomes = {}
for label, body in (("garbled", "{on: nope"), ("empty object", {}), ("on: null", {"on": None}), ("on: 'false'", {"on": "false"}),
                    ("form body", "on=false")):
    post("/api/cmd/estop", {"on": True}, "application/json")
    ctype = "application/x-www-form-urlencoded" if label == "form body" else "application/json"
    st, _, _ = post("/api/cmd/estop", body, ctype)
    outcomes[label] = (st, E.estop)
post("/api/cmd/estop", {"on": True}, "application/json")
s_zero, _, _ = post("/api/cmd/estop", {"on": 0}, "application/json")
released_zero = E.estop
check("6. an E-STOP whose body cannot be read, is empty, or does not say 'off' LATCHES - it used to RELEASE a latched one "
      "- and only an explicit false or 0 releases",
      lambda: all(v == (200, True) for v in outcomes.values()) and s_zero == 200 and released_zero is False,
      lambda: "; ".join("%s -> %s latched %s" % (k, v[0], v[1]) for k, v in outcomes.items())
              + "; on: 0 -> %s latched %s" % (s_zero, released_zero))

# 7. refusals are recorded
refused_logged = [c for c in LOG.commands if c[1] == 415]
check("7. every refusal is in the session log with its code and its reason",
      lambda: len(refused_logged) >= 6 and all(c[2] and "JSON" in c[2] for c in refused_logged)
              and ("/api/cmd/arm", 415) in [(c[0], c[1]) for c in refused_logged],
      lambda: "%d refusals logged, e.g. %s" % (len(refused_logged), refused_logged[:1]))

# 8. the browser's question gets no yes
c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=10)
c.request("OPTIONS", "/api/cmd/arm", headers={"Origin": "https://example.com", "Access-Control-Request-Method": "POST",
                                               "Access-Control-Request-Headers": "content-type"})
r = c.getresponse()
opt_status, opt_headers = r.status, dict((k.lower(), v) for k, v in r.getheaders())
r.read()
c.close()
_, _, json_headers = post("/api/cmd/arm", {"on": False}, "application/json")
check("8. the preflight a browser sends before a cross-site JSON POST is not granted, and no response offers "
      "cross-origin access - which is what makes the JSON label a guard at all",
      lambda: opt_status >= 400 and not any(k.startswith("access-control-allow") for k in opt_headers)
              and not any(k.startswith("access-control-allow") for k in json_headers),
      lambda: "OPTIONS -> %s; allow headers: %s" % (opt_status, [k for k in list(opt_headers) + list(json_headers)
                                                                 if k.startswith("access-control")] or "none"))

# 9. nothing the console's own pages send is refused
pages = []
for rel in ["asv.html", "playback.html"] + ["js/" + f for f in sorted(os.listdir(os.path.join(APP, "static", "js")))]:
    p = os.path.join(APP, "static", rel)
    if os.path.isfile(p) and p.endswith((".html", ".js")):
        pages.append((rel, open(p, encoding="utf-8").read()))
# ... A POST WHOSE HEADERS ARE logHeaders() IS LABELED BY IT (the 2026-12-06 follow-ups: the port change and the Water m
# box send this tab's X-ASV-Client through it) - while logHeaders itself labels the body application/json.
_lh = re.search(r"function logHeaders\(\)\{(.*?)\n\}", dict(pages).get("asv.html", ""), re.S)
LH_JSON = bool(_lh) and "application/json" in _lh.group(1)
posts, unlabeled, via_lh = 0, [], 0
for rel, src in pages:
    for m in re.finditer(r"method\s*:\s*[\"']POST[\"']", src):
        posts += 1
        call = src[max(0, m.start() - 300): m.end() + 300]
        if "application/json" not in call:
            if "headers: logHeaders()" in call and LH_JSON:
                via_lh += 1
            else:
                unlabeled.append("%s@%d" % (rel, m.start()))
check("9. every POST the console's own pages make is labeled application/json, so the rule refuses nothing of theirs",
      lambda: posts >= 5 and not unlabeled,
      lambda: "%d POSTs found, %d labeled by logHeaders (which labels JSON: %s); unlabeled: %s"
      % (posts, via_lh, LH_JSON, unlabeled or "none"))
# 11-15. A BODY THAT IS NOT WHAT A ROUTE TAKES IS REFUSED IN WORDS, AND EVERY ONE IS ANSWERED (the review of 2026-11-29).
# A list, a number or null answered 500 naming a Python exception on most routes (13 of the 16 the review probed); a
# field of the wrong type did on six more; 50 000 nested brackets dropped the connection unanswered (a Stop among them); Content-Length -1 held the thread;
# an AIS test contact at Infinity made GET /api/ais serve bare Infinity, which no JSON parser takes; and a page event's
# own "t" was written over the record's time. (Before check 10, so the telemetry loop is held to all of it too.)
JS = "application/json"
shapes11 = {}
for route in ("/api/supervisor", "/api/vessel", "/api/ports", "/api/roc", "/api/cmd/goto", "/api/ais/radius",
              "/api/logevent", "/api/comms", "/api/env"):
    for raw in ("[]", "null", "5"):
        s11, o11, _ = post(route, raw, JS)
        shapes11["%s %s" % (route, raw)] = (s11, err(o11)[:40])
bad11 = {k: v for k, v in shapes11.items() if v[0] != 400 or "must be a JSON object" not in v[1]}
check("11. a body that is JSON but not an object is REFUSED IN WORDS (400) on every route that reads one - a list, null "
      "and a number, on nine routes (was: 500 naming a Python exception)",
      lambda: not bad11, lambda: "%d refused in words; not: %s" % (len(shapes11) - len(bad11), bad11 or "none"))

s11s, o11s, _ = post("/api/cmd/stop", "[]", JS)
s11e, o11e, _ = post("/api/cmd/estop", "5", JS)
latched11 = bool(E.estop)
post("/api/cmd/estop", {"on": False}, JS)
check("11b. ... except by a STOP: Stop with a list is taken, and an E-STOP that is a number LATCHES - a garbled stop is "
      "still a stop",
      lambda: s11s == 200 and s11e == 200 and latched11 and not E.estop,
      lambda: "stop %s, estop %s (latched %s, released after: %s)" % (s11s, s11e, latched11, not E.estop))

deep = "[" * 50000 + "]" * 50000
answered12 = {}
for route, ct in (("/api/cmd/stop", None), ("/api/logevent", JS), ("/api/mission", JS)):
    try:
        st12, o12, _ = post(route, deep, ct)
        answered12[route] = st12
    except Exception as e:                      # noqa: BLE001 - the connection dropped: the fault
        answered12[route] = "NO ANSWER (%s)" % type(e).__name__
_sk = socket.create_connection(("127.0.0.1", PORT), timeout=5)
_sk.settimeout(4.0)
t12 = time.time()
_sk.sendall(b"POST /api/cmd/stop HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: -1\r\n\r\n")
try:
    neg12 = _sk.recv(64).split(b"\r\n")[0].decode("ascii", "replace")
except socket.timeout:
    neg12 = "NO ANSWER in 4 s"
neg12_s = time.time() - t12
_sk.close()
check("12. a body nested too deep to parse is answered like any unreadable one - a Stop taken, a plan refused - and a "
      "Content-Length below zero is no body, answered at once (was: the connection dropped, and a held thread)",
      lambda: answered12 == {"/api/cmd/stop": 200, "/api/logevent": 200, "/api/mission": 400}
      and neg12.endswith("200 OK") and neg12_s < 2.0,
      lambda: "%s; Content-Length -1: %r in %.1f s" % (answered12, neg12, neg12_s))

post("/api/cmd/arm", {"on": False}, JS)            # check 3 armed her: a port is changed only on a SAFE boat (409)
typed13, words13 = {}, {}
# each with the words its refusal must carry: the field and what it must be - never a Python exception's own words, and
# never a cause it is not ("missing vessel id" for an id that was given; "unknown port ''" for one that was a number)
for route, body, want in (("/api/vessel", {"id": 5}, "a vessel id must be text"),
                          ("/api/ports", {"id": 5}, "a port id must be text"),
                          ("/api/ports", {"name": 5, "lat": 43.0, "lon": -70.7}, "a port's name must be text"),
                          ("/api/roc", {"op": "add", "kind": "ship", "offset": "far"}, "a ROC's offset must be an object"),
                          ("/api/ais/radius", {"km": "wide"}, "km must be a number"),
                          ("/api/ais/radius", {"km": [5]}, "km must be a number")):
    s13, o13, _ = post(route, body, JS)
    k13 = "%s %s" % (route, json.dumps(body))
    typed13[k13] = (s13, err(o13)[:60])
    words13[k13] = want in err(o13) and not re.search(r"object has no attribute|could not convert|argument of type|"
                                                      r"invalid literal|has no attribute", err(o13))
host13 = _C.COMMS.host
post("/api/comms", {"host": {"a": 1}, "mode": ["wifi"]}, JS)
s13s, o13s, _ = post("/api/supervisor", {"id": ["tabA"], "take": True}, JS)
check("13. a field of the wrong type is refused in words (400) that name the field and what it must be, never a 500 nor a "
      "Python exception's words - a vessel or port id that is a number, a port name that is a number, a ROC offset that "
      "is text, an AIS radius that is a word or a list - and a comms host that is not text, or a tab id that is a list, "
      "is not taken (was: stored, and the list took the post; then 'missing vessel id', \"unknown port ''\" and "
      "\"'str' object has no attribute 'get'\")",
      lambda: all(v[0] == 400 for v in typed13.values()) and all(words13.values()) and _C.COMMS.host == host13
      and (o13s.get("supervisor") or {}).get("holder") != "['tabA']",
      lambda: "%s; comms host %r; holder %r" % (typed13, _C.COMMS.host, (o13s.get("supervisor") or {}).get("holder")))

# ── 13b. ... AND A COMMS FIELD OR A SUPERVISOR TAB ID THAT IS NOT TEXT IS REFUSED IN WORDS (2026-12-11) ─────────────────
# The review's leftover under 18 (the outstanding list's item 12): such a field was set aside and answered 200 {"ok": true},
# so the sender was told its setting was taken. Now each is a 400 naming the field and what was sent, and nothing is
# changed; a field left out or null is still left as it was (200), and a text one still taken.
_C.COMMS.configure(mode="wifi", host="10.1.2.3", username="op")
was13b = (_C.COMMS.mode, _C.COMMS.host, _C.COMMS.username)
got13b = {}
for body, want in (({"host": {"a": 1}}, "the comms host must be text (got an object)"),
                   ({"mode": ["wifi"]}, "the comms mode must be text (got a list)"),
                   ({"username": 7, "host": "10.9.9.9"}, "the comms username must be text (got a number)"),
                   ({"password": True}, "the comms password must be text (got true)")):
    s, o, _ = post("/api/comms", body, JS)
    got13b[json.dumps(body)] = (s, err(o)[:80], want in err(o))
after13b = (_C.COMMS.mode, _C.COMMS.host, _C.COMMS.username)
s13n, _o, _ = post("/api/comms", {"host": None, "username": "op2"}, JS)
null13b = (_C.COMMS.host, _C.COMMS.username)
_C.SUPERVISION.beat("tab13b", take=True)
s13t, o13t, _ = post("/api/supervisor", {"id": ["tab13b-x"], "take": True}, JS)
s13r, o13r, _ = post("/api/supervisor", {"id": {"t": 1}, "release": True}, JS)
holder13b = _C.SUPERVISION.snapshot().get("holder")
s13k, o13k, _ = post("/api/supervisor", {"id": "tab13b", "take": True}, JS)
check("13b. ... AND A COMMS FIELD OR A SUPERVISOR TAB ID THAT IS NOT TEXT IS REFUSED IN WORDS (was: set aside and answered "
      "200 ok, nothing said): a comms host that is an object, a mode that is a list, a username that is a number - the "
      "host beside it not taken either - a password that is true: each 400 naming the field and what was sent, the "
      "settings as they were; a field left null is left as it was and a text one taken (200); a tab id that is a list "
      "or an object refused in words, the post its holder's still, and a text id beats as before",
      lambda: all(v[0] == 400 and v[2] for v in got13b.values()) and after13b == was13b
      and s13n == 200 and null13b == ("10.1.2.3", "op2")
      and s13t == 400 and "a supervisor tab id must be text (got a list)" in err(o13t)
      and s13r == 400 and "(got an object)" in err(o13r) and holder13b == "tab13b"
      and s13k == 200 and o13k.get("you") is True,
      lambda: "%s; settings %r -> %r; null post %s %r; tab id: %s %r / %s %r; holder %r; text beat %s %r"
              % (got13b, was13b, after13b, s13n, null13b, s13t, err(o13t)[:60], s13r, err(o13r)[:60], holder13b, s13k,
                 o13k if isinstance(o13k, dict) and len(str(o13k)) < 200 else "..."))


def _strict(text):
    """Parsed as a browser parses JSON - Infinity and NaN are not JSON - or the reason it is not."""
    def _no(c):
        raise ValueError("not JSON: %s" % c)
    try:
        return json.loads(text, parse_constant=_no)
    except ValueError as e:
        return "NOT STRICT JSON (%s)" % e


def _get(path):
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=10)
    c.request("GET", path)
    r = c.getresponse()
    t = r.read().decode("utf-8", "replace")
    c.close()
    return r.status, t


s14w, o14w, _ = post("/api/ais/test", {"lat": 43.0, "lon": -70.7, "sog": "fast"}, JS)
s14i, o14i, _ = post("/api/ais/test", '{"lat": 43.0, "lon": -70.7, "sog": Infinity}', JS)
s14h, o14h, _ = post("/api/ais/test", {"lat": 43.0, "lon": -70.7, "heading": "east"}, JS)
with _C._AIS_TEST_LOCK:                             # and one put there by no route at all: the serving layer's own guard
    _C.AIS_TEST_CONTACTS.append({"mmsi": 990000999, "name": "NAN", "lat": 43.0, "lon": -70.7, "sog": float("inf"),
                                 "cog": float("nan"), "heading": 90.0, "type": None, "cat": "test", "nav": None,
                                 "src": "test", "srcs": ["test"], "dim": None, "length": None, "beam": None})
g14, t14 = _get("/api/ais?center=43,-70.7")
parsed14 = _strict(t14)
post("/api/ais/test", {"clear": True}, JS)
check("14. an AIS test contact whose speed or heading is a word, or Infinity, is REFUSED in words - and GET /api/ais is "
      "strict JSON even with a non-finite contact in hand (was: 500 for the word, and Infinity taken and served bare, "
      "so the page's AIS poll failed every time)",
      lambda: (s14w, s14i, s14h) == (400, 400, 400) and g14 == 200 and isinstance(parsed14, dict),
      lambda: "sog word %s, Infinity %s, heading word %s; GET %s %s" % (s14w, s14i, s14h, g14,
                                                                       parsed14 if isinstance(parsed14, str) else "strict"))

events15 = []
LOG.event = lambda kind, **kw: events15.append((kind, kw))
s15, _o15, _ = post("/api/logevent", {"kind": "probe", "data": {"t": "not a time", "iso": "x", "v": 1}}, JS)
del LOG.event
kw15 = events15[0][1] if events15 else {}
check("15. a page event's own \"t\" and \"iso\" are renamed, never written over the record's time (was: the record's t "
      "replaced by whatever the page sent, and playback placed the event there)",
      lambda: s15 == 200 and "t" not in kw15 and "iso" not in kw15 and kw15.get("t_") == "not a time"
      and kw15.get("iso_") == "x" and kw15.get("v") == 1,
      lambda: "%s %s" % (s15, sorted(kw15)))

# 16. A NUMBER JSON DOES NOT CARRY, OR ONE NO FLOAT HOLDS, IS REFUSED AT THE DOOR, NAMING WHERE (2026-12-11). json
# reads NaN, Infinity, 1e999 and an integer of any length; a browser's JSON.stringify writes none of them. A route
# checks only the fields it reads - so an Arm carrying a NaN beside its "on" ARMED - and each such number was a NaN
# saved, a 500 naming OverflowError, or a session-log line playback could not read. Refused 400 in words naming the
# path, nothing done, and the record carries the body with each such float null; a stop still takes such a body (as
# {}), and an E-STOP whose release is not JSON latches.
E.set_armed(False)
door16, recs16 = {}, {}
for tag, route, raw, where in (
        ("an Arm's NaN beside its on", "/api/cmd/arm", '{"on": true, "why": NaN}', "why is NaN"),
        ("a Go-To's 1e999", "/api/cmd/goto", '{"lat": 1e999, "lon": -70.7}', "lat is Infinity"),
        ("an AIS radius past a float", "/api/ais/radius", '{"nm": 1%s}' % ("0" * 400), "nm is 1000"),
        ("a page event's -Infinity in a list", "/api/logevent", '{"kind": "probe", "data": {"v": [1, -Infinity]}}',
         "data.v[1] is -Infinity")):
    n16 = len(LOG.bodies)
    s16, o16, _ = post(route, raw, JS)
    door16[tag] = (s16, err(o16), where)
    recs16[tag] = LOG.bodies[n16:]
armed16 = E.armed
bad16 = {k: (s, e[:80]) for k, (s, e, w) in door16.items()
         if not (s == 400 and ("the request's " + w) in e and "nothing was done" in e)}
strict16 = {}
for k, rs in recs16.items():
    try:
        strict16[k] = [json.dumps(r, allow_nan=False) for r in rs]
    except ValueError as x:
        strict16[k] = "NOT JSON: %s" % x
under_way()
s16s, _, _ = post("/api/cmd/stop", '{"why": NaN}', JS)
stopped16 = E.run
s16e, _, _ = post("/api/cmd/estop", '{"on": false, "x": Infinity}', JS)
latched16 = bool(E.estop)
post("/api/cmd/estop", {"on": False}, JS)
E.set_armed(False)
check("16. A NUMBER JSON DOES NOT CARRY, OR ONE NO FLOAT HOLDS, IS REFUSED AT THE DOOR NAMING WHERE: an Arm with a NaN "
      "beside its on (it ARMED), a Go-To's 1e999, an AIS radius 401 digits long, a -Infinity in a page event's list - "
      "each 400 in words naming the path, nothing done, the record strict JSON; and a Stop carrying one is taken, an "
      "E-STOP release carrying one LATCHES",
      lambda: not bad16 and not armed16
      and all(isinstance(v, list) and len(v) == (0 if k.startswith("a page event") else 1) for k, v in strict16.items())
      and s16s == 200 and stopped16 != "running" and s16e == 200 and latched16 and not E.estop,
      lambda: "not refused at the door: %s; armed %s; records %s; stop %s (%s), estop %s (latched %s)"
      % (bad16 or "none", armed16, {k: (v if isinstance(v, str) else len(v)) for k, v in strict16.items()}, s16s,
         stopped16, s16e, latched16))

# 17. WHO GAVE THE ORDER, AND WHY (2026-12-13, the plan of 2026-12-12). The page names each command's source in two request
# headers - X-ASV-Src, a token of its closed list, and X-ASV-Why, the reason percent-encoded - and the console RECORDS them
# beside the tab and acts on neither: the same Stop sent six ways answers 200 with the same state every time, the
# dispatcher is handed exactly (path, body), and the recorded body holds no source. ONE RULE FOR A TOKEN - lowercase
# ASCII matching [a-z][a-z0-9_]{0,23}, matched EXACTLY - so an upper-case token, one too long, raw non-ASCII bytes and no
# header at all each record "unknown" (never "operator"); the reason is decoded (percent-encoded UTF-8, or raw UTF-8
# bytes from a hand-made client), one line, cut to 200. A path off /api/cmd/* records a source only when one was sent.
# PROVEN BY MUTATION (2026-12-13, a sidecar app - this suite reads ASV_APP since): the token written unchecked, the token
# case-folded, an order with no source recorded operator, the reason not cut, the source handed to the dispatcher in the
# body, and the source and reason not handed to the record, each -> 17 (the last -> 17b too); the helper raising on an
# undecodable reason -> 17b; control characters kept -> 17b, once it carried an escape (str.split() closes up a line
# break and a tab by itself, so with those alone that mutant survived).
def post_h(path, body, extra):
    raw = json.dumps(body).encode("utf-8")
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=10)
    c.putrequest("POST", path, skip_accept_encoding=True)
    c.putheader("Content-Length", str(len(raw)))
    c.putheader("Content-Type", "application/json")
    for k, v in extra:
        c.putheader(k, v)
    c.endheaders(raw)
    r = c.getresponse()
    text = r.read().decode("utf-8", "replace")
    c.close()
    return r.status, json.loads(text)


_dispatched = []
_real_dispatch = _C.Handler._dispatch_post


def _spy_dispatch(self, path, body):
    _dispatched.append((path, body))
    return _real_dispatch(self, path, body)


_C.Handler._dispatch_post = _spy_dispatch
WHY17 = "arrival lead 92 m — drift-in"
SIX17 = [("operator", [("X-ASV-Src", "operator"), ("X-ASV-Why", "arrival%20lead%2092%20m%20%E2%80%94%20drift-in")]),
         ("governor", [("X-ASV-Src", "governor"), ("X-ASV-Why", "y" * 500)]),
         ("upper", [("X-ASV-Src", "GOVERNOR")]),
         ("long", [("X-ASV-Src", "g" * 25)]),
         ("raw", [("X-ASV-Src", "govérnor".encode("utf-8")), ("X-ASV-Why", "été".encode("utf-8"))]),
         ("none", [])]
n17 = len(LOG.commands)
out17 = []
for name, hdrs in SIX17:
    del _dispatched[:]
    st17, obj17 = post_h("/api/cmd/stop", {"note": "x"}, hdrs)
    out17.append({"name": name, "code": st17, "run": (obj17.get("state") or {}).get("run") if isinstance(obj17, dict) else None,
                  "dispatched": list(_dispatched)})
rec17 = LOG.kws[n17:n17 + len(SIX17)]
bodies17 = LOG.bodies[n17:n17 + len(SIX17)]
st_m, _ = post_h("/api/ais/radius", {"km": 25}, [])
st_m2, _ = post_h("/api/ais/radius", {"km": 25}, [("X-ASV-Src", "Operator")])
rec17m = LOG.kws[-2:]
_C.Handler._dispatch_post = _real_dispatch
srcs17 = [k.get("src") for k in rec17]
whys17 = [k.get("why") for k in rec17]
check("17. WHO GAVE THE ORDER, AND WHY, IS RECORDED AND NEVER ACTED ON: the same Stop with X-ASV-Src operator, governor, "
      "an upper-case token, 25 characters, raw non-ASCII bytes and none - each 200 with the same run state, the "
      "dispatcher handed exactly (path, body), the recorded body holding no source - records operator, governor, unknown, "
      "unknown, unknown, unknown; the reason decoded (percent-encoded UTF-8, raw UTF-8) and cut to 200; off /api/cmd/* "
      "a source only when one was sent",
      lambda: all(o["code"] == 200 for o in out17) and len(set(o["run"] for o in out17)) == 1
      and all(o["dispatched"] == [("/api/cmd/stop", {"note": "x"})] for o in out17)
      and all(b == {"note": "x"} for b in bodies17)
      and srcs17 == ["operator", "governor", "unknown", "unknown", "unknown", "unknown"]
      and whys17[0] == WHY17 and whys17[1] == "y" * 200 and whys17[2:4] == [None, None]
      and whys17[4] == "été" and whys17[5] is None
      and st_m == 200 and st_m2 == 200 and rec17m[0].get("src") is None and rec17m[1].get("src") == "unknown",
      lambda: json.dumps({"codes": [o["code"] for o in out17], "runs": [o["run"] for o in out17], "srcs": srcs17,
                          "whys": [(w[:30] + "...%d" % len(w)) if isinstance(w, str) else w for w in whys17],
                          "dispatched": [o["dispatched"] for o in out17][:2], "bodies": bodies17[:2],
                          "off_cmd": [rec17m[0].get("src"), rec17m[1].get("src")]}, ensure_ascii=True))

# 17b. A REASON THAT IS NOT CLEAN TEXT IS STILL RECORDED, AND THE ORDER STILL ANSWERED (2026-12-13). The record is written
# after the order was carried out and before its answer goes back (do_POST), so a raise in _order_source would leave an
# order the console had executed unanswered. Raw bytes that are not UTF-8, the percent-encoding of such bytes, and a
# reason holding a line break, a tab, an escape and a right-to-left override each answer 200 and are recorded: U+FFFD
# where a byte would not decode, a space for each control character, the format character dropped - one line a reader
# can trust. (The escape is the one that proves the control-character step: str.split() already closes up a line break
# and a tab, so a reason holding only those reads the same without it.)
def _post17b(hdrs):
    try:
        return post_h("/api/cmd/stop", {}, hdrs)[0]
    except Exception as e:                  # noqa: BLE001 - a connection dropped unanswered is the fault, reported
        return type(e).__name__


BAD17 = [[("X-ASV-Src", "guard"), ("X-ASV-Why", b"ok \xff\xfe end")],
         [("X-ASV-Src", "guard"), ("X-ASV-Why", "ok%20%FF%FE%20end")],
         [("X-ASV-Src", "guard"), ("X-ASV-Why", "a%0Ab%E2%80%AEc%09d%1Be")]]
n17b = len(LOG.commands)
codes17b = [_post17b(h) for h in BAD17]
rec17b = LOG.kws[n17b:n17b + len(BAD17)]
check("17b. ... and a reason that is not clean text is still recorded and the order still answered: raw bytes that are not "
      "UTF-8 and their percent-encoding read with U+FFFD in their place, a line break, a tab and an escape read as "
      "spaces, a right-to-left override dropped - each Stop answered 200",
      lambda: codes17b == [200, 200, 200] and [k.get("src") for k in rec17b] == ["guard"] * 3
      and [k.get("why") for k in rec17b] == ["ok \ufffd\ufffd end", "ok \ufffd\ufffd end", "a bc d e"],
      lambda: json.dumps({"codes": codes17b, "whys": [k.get("why") for k in rec17b]}, ensure_ascii=True))

check("10. ... and the console's telemetry loop ran this whole suite without a fault - a stand-in recorder that answers "
      "a value the loop reads with a function makes it raise on every frame while every check above still passes",
      lambda: E.loop_fault is None,
      lambda: "loop_fault %s" % (E.loop_fault,))

E.disconnect()
srv.shutdown()
print("\n" + ("%d CHECK(S) FAILED (%d ran)" % (fails, ran) if fails else "all checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
