"""tests/console_access.py - the READ-ONLY PORT and the LOGIN (2026-12-12; the outstanding list of 2026-12-11, item 16).

The console had no login, so it listened on 127.0.0.1 alone: whatever reached it could command the boat - Start, Stop,
E-STOP. Andy wanted a port that only shows state; that, then a login, before any network or field use (the plan's
step 8).

THE READ-ONLY PORT (asv_console.py --view [HOST:]PORT; 1-5): the same page and every GET it reads - the state, its
stream, the plan - and NO POST at all, a stop included: each refused 403 in words, its body not even read, nothing done
and nothing recorded as a command. The page served there is told it is (LISTENER_TOKEN made "view"; the page's half is
tests/supervisor_page.js 12-12e). The comms card's settings are not shown there.
THE LOGIN (--login, and ALWAYS when --host is not this PC's own; 6-21): login.json keeps a salted key, never the
password, and one the console cannot use is said, not used; a wrong password is refused and a right one answered with an
HttpOnly, SameSite=Strict cookie; without it the page is sent to /login and everything else refused 401 - a stop
included, the RC transmitter is master - and with it everything is served as before; a POST from another site is
refused; a login lapses unused and renews with use; an address that fails five times in a row waits, the wait doubling;
logging out ends it. A REFUSAL REACHES WHOEVER IS REFUSED (26-27, 2026-12-16): the answer to a request refused with its
body unread is not lost when the body comes after it, and no client holds the console by it. MAIN (22-25): a console that would ask for a login with no password set does not start;
--set-password from a pipe; --view's address; and one console end to end, its login on one port and its read-only port
on another.

DRIVEN: the console's own Handler on three Servers in this process - its own port, a read-only one, and its own port
asking for the login - its module ENGINE on a sim link, its state in a temp folder (use_state_dir), requests made with
http.client so every header is exactly what the check says; and main() as a subprocess for its refusals and the run end
to end.

    python tests/console_access.py      # exit 0 = pass, 1 = fail   (stdlib only)
"""
import http.client
import importlib.util as _ilu
import io
import json
import os
import socket
import subprocess
import sys
import tempfile
import threading
import time


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, "..")
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(HERE, "lib"))
from console_state import ConsoleState  # noqa: E402

_spec = _ilu.spec_from_file_location("asv_console_access", os.path.join(APP, "asv_console.py"))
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


print("The read-only port and the login:")

STATE = ConsoleState(prefix="asv_access_")
_C.use_state_dir(STATE.dir)
PW = "harbor-pilot-42"


class _Log:                                        # the session recorder's command() and event(), and nothing else
    quiet = False
    quiet_after_s = float("inf")                  # (tests/post_json.py says why these two are values, not calls)
    enabled = False

    def __init__(self):
        self.commands = []
        self.events = []

    def command(self, path, body, code, error, **kw):
        self.commands.append((path, code))

    def event(self, kind, **kw):
        self.events.append((kind, kw))

    def __getattr__(self, name):                   # every other recorder call is a no-op here
        return lambda *a, **k: None


LOG = _Log()
_C.LOG = LOG


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def serve(role, gate=None):
    port = free_port()
    srv = _C.Server(("127.0.0.1", port), _C.Handler)
    srv.asv_role = role
    srv.asv_login = gate
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return port


CP = serve("control")                              # the console's own port, as it has always been
VP = serve("view")                                 # the read-only port

E = _C.ENGINE
E.connect("sim", "", _C.DEFAULT_VCU_PORT, "tcp")
t0 = time.time()
while (E.status or {}).get("lat_deg") is None and time.time() - t0 < 20:
    time.sleep(0.1)


def req(port, method, path, body=None, headers=None, ctype="application/json"):
    """(status, parsed JSON or text, headers lower-cased). A POST's body is sent as given (bytes) or JSON-encoded."""
    raw = b""
    h = {}
    if method == "POST":
        raw = body if isinstance(body, bytes) else json.dumps({} if body is None else body).encode("utf-8")
        h["Content-Length"] = str(len(raw))
        if ctype is not None:
            h["Content-Type"] = ctype
    h.update(headers or {})
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=15)
    c.putrequest(method, path, skip_accept_encoding=True)
    for k, v in h.items():
        c.putheader(k, v)
    c.endheaders(raw if method == "POST" else None)
    r = c.getresponse()
    data = r.read()
    hdrs = dict((k.lower(), v) for k, v in r.getheaders())
    c.close()
    text = data.decode("utf-8", "replace")
    try:
        return r.status, json.loads(text), hdrs
    except ValueError:
        return r.status, text, hdrs


def state():
    return req(CP, "GET", "/api/state")[1]


def stream_frame(port, headers=None):
    """The status of GET /events and the first `data:` line it sends (or None within 10 s)."""
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    c.putrequest("GET", "/events", skip_accept_encoding=True)
    for k, v in (headers or {}).items():
        c.putheader(k, v)
    c.endheaders()
    r = c.getresponse()
    line = None
    if r.status == 200:
        t = time.time()
        while time.time() - t < 10:
            got = r.fp.readline()
            if not got:
                break
            if got.startswith(b"data:"):
                line = got
                break
    c.close()
    return r.status, line


def late_body(port, path, body, gap=0.02, headers=None):
    """The status of a POST whose body follows its headers by `gap` seconds, as it can over a network - or the name of the
    error where the connection was dropped and the answer lost."""
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=15)
    try:
        c.putrequest("POST", path, skip_accept_encoding=True)
        for k, v in dict({"Content-Length": str(len(body)), "Content-Type": "application/json"}, **(headers or {})).items():
            c.putheader(k, v)
        c.endheaders()
        time.sleep(gap)
        c.send(body)
        time.sleep(gap)
        r = c.getresponse()
        r.read()
        return r.status
    except OSError as e:
        return type(e).__name__
    finally:
        c.close()


def until_dropped(port, chunk, every_s, most_s):
    """A client that is refused and goes on sending: (the status it read, the bytes it sent after it, the seconds until
    the console dropped it - None if it had not in `most_s`)."""
    s = socket.create_connection(("127.0.0.1", port), timeout=15)
    try:
        s.sendall(b"POST /api/cmd/stop HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\n"
                  b"Content-Length: 900000000\r\n\r\n")
        head = s.recv(4096)
        t, sent = time.time(), 0
        while time.time() - t < most_s:
            try:
                s.sendall(chunk)
                sent += len(chunk)
            except OSError:
                return int(head.split()[1]), sent, time.time() - t
            time.sleep(every_s)
        return int(head.split()[1]), sent, None
    finally:
        s.close()


# ── THE READ-ONLY PORT ─────────────────────────────────────────────────────────────────────────────────────────────
st1, page_v, _ = req(VP, "GET", "/")
st2, page_c, _ = req(CP, "GET", "/")
check("1. the read-only port serves the page TOLD it is the read-only port, and the console's own port serves it told "
      "it is not",
      lambda: st1 == 200 and st2 == 200 and 'const VIEW_PORT = "view" === "view";' in page_v
      and 'const VIEW_PORT = "control" === "view";' in page_c and "__ASV_LISTENER__" not in page_v + page_c,
      lambda: "%s / %s, the page's flag: %s | %s" % (st1, st2, [l.strip() for l in str(page_v).splitlines()
                                                                if "const VIEW_PORT =" in l][:1],
                                                      [l.strip() for l in str(page_c).splitlines()
                                                       if "const VIEW_PORT =" in l][:1]))

gets = {p: req(VP, "GET", p) for p in ("/api/state", "/api/mission", "/api/vessel")}
sv, frame = stream_frame(VP)
check("2. ... and every GET the page reads to show the boat: the state - as the console's own port has it - the plan, "
      "the vessel, and the stream of state",
      lambda: all(g[0] == 200 for g in gets.values()) and sorted(gets["/api/state"][1]) == sorted(state())
      and sv == 200 and frame is not None,
      lambda: "%s; the stream %s, %s" % (dict((p, g[0]) for p, g in gets.items()), sv, (frame or b"no frame")[:40]))

before = state()
cmds_before = len(LOG.commands)
POSTS = [("/api/cmd/arm", {"on": True}), ("/api/cmd/start", {}), ("/api/cmd/stop", {}), ("/api/cmd/pause", {}),
         ("/api/cmd/estop", {"on": True}), ("/api/mission", {"rev": 0, "waypoints": [], "lines": []}),
         ("/api/supervisor", {"id": "watcher", "take": True}), ("/api/logevent", {"kind": "probe", "data": {}}),
         ("/ask", {"question": "how do I stop her"}), ("/api/enc/corridor", {"cancel": "x"}),
         ("/api/vessel", {"id": "drix08"}), ("/login", {"password": PW}), ("/logout", {})]
answers = [(p, req(VP, "POST", p, b)) for p, b in POSTS]
after = state()
check("3. NO POST on the read-only port: not Start, not Stop, not E-STOP, no plan, no setting, no supervision, no "
      "question, no chart read, no login - each refused 403 in words, nothing done, and nothing recorded as a command",
      lambda: all(a[0] == 403 and "READ-ONLY port" in (a[1] or {}).get("error", "") for _, a in answers)
      and after.get("armed") == before.get("armed") is False and after.get("estop") == before.get("estop") is False
      and (after.get("supervisor") or {}).get("holder") == (before.get("supervisor") or {}).get("holder")
      and len(LOG.commands) == cmds_before,
      lambda: "; ".join("%s %s" % (p, a[0]) for p, a in answers if a[0] != 403) + " | armed %s->%s, estop %s->%s, "
      "holder %s->%s, %d command(s) recorded" % (before.get("armed"), after.get("armed"), before.get("estop"),
                                                  after.get("estop"), (before.get("supervisor") or {}).get("holder"),
                                                  (after.get("supervisor") or {}).get("holder"),
                                                  len(LOG.commands) - cmds_before))


def unsent_body(port):
    """A POST that declares 100 000 bytes and sends none: what comes back, and how soon (5 s at most)."""
    s = socket.create_connection(("127.0.0.1", port), timeout=5)
    s.sendall(b"POST /api/cmd/stop HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 100000\r\n\r\n")
    t = time.time()
    try:
        got = s.recv(64)
    except socket.timeout:
        got = b""
    s.close()
    return got, time.time() - t


got4, took4 = unsent_body(VP)
check("4. ... refused before its body is read: a POST declaring 100 000 bytes it never sends is answered at once",
      lambda: got4.startswith(b"HTTP/1.1 403") and took4 < 3,
      lambda: "%r after %.2f s" % (got4[:24], took4))

with _C.COMMS._lock:
    _C.COMMS.host, _C.COMMS.username = "relay.example", "op-one"
cc = req(CP, "GET", "/api/comms")[1]
cv = req(VP, "GET", "/api/comms")[1]
check("5. the read-only port shows the link's state, not its settings: the comms host and user name stay on the "
      "console's own port",
      lambda: cc["config"].get("host") == "relay.example" and cc["config"].get("username") == "op-one"
      and sorted(cv["config"]) == ["mode"] and "status" in cv,
      lambda: "own port %s | read-only %s" % (cc.get("config"), cv.get("config")))

# ── THE LOGIN: THE KEY ─────────────────────────────────────────────────────────────────────────────────────────────
rc = _C.set_password_cli(stream=io.StringIO(PW + "\n"))
lp = os.path.join(STATE.dir, "login.json")
text = open(lp, encoding="utf-8").read() if os.path.exists(lp) else ""
rec = _C.login_load()
check("6. --set-password keeps the key in the console's state folder - a salt and a PBKDF2-SHA256 key of %d rounds, "
      "never the password - and it loads back: the password matches, and nothing else does" % _C.LOGIN_ITERATIONS,
      lambda: rc == 0 and _C.LOGIN_PATH == lp and PW not in text and rec["kind"] == "pbkdf2-sha256"
      and rec["iterations"] == _C.LOGIN_ITERATIONS and len(rec["salt"]) == 32 and len(rec["key"]) == 64
      and _C.login_matches(rec, PW) and not _C.login_matches(rec, PW + "x") and not _C.login_matches(rec, "")
      and not _C.login_matches(rec, None) and not _C.login_matches(rec, "x" * 300),
      lambda: "exit %s, %s, keys %s" % (rc, _C._rel_to_app(_C.LOGIN_PATH), sorted(rec or {})))


def load_of(content):
    p = os.path.join(STATE.dir, "bad_login.json")
    with open(p, "w", encoding="utf-8") as f:
        f.write(content if isinstance(content, str) else json.dumps(content))
    try:
        return _C.login_load(p)
    except _C.LoginFileBad as e:
        return "REFUSED: " + str(e)


good = dict(rec)
bad = {"unreadable": "{not json", "the wrong kind": dict(good, kind="md5"),
       "too few rounds": dict(good, iterations=1000), "rounds that are true": dict(good, iterations=True),
       "a short key": dict(good, key="ab" * 8), "no salt": dict(good, salt=None), "a list": [good]}
loads = dict((k, load_of(v)) for k, v in bad.items())
check("7. a login.json the console cannot use is said in words, not used - unreadable, the wrong kind, too few rounds, "
      "a short key, no salt - and none at all is no login",
      lambda: all(isinstance(v, str) and v.startswith("REFUSED") and "--set-password" in v for v in loads.values())
      and _C.login_load(os.path.join(STATE.dir, "none.json")) is None and isinstance(load_of(good), dict),
      lambda: "; ".join("%s: %s" % (k, (v if isinstance(v, str) else "LOADED")[:40]) for k, v in loads.items()))

mtime = os.path.getmtime(lp)
short = _C.set_password_cli(stream=io.StringIO("short\n"))
check("8. a password under %d characters is refused and the password is as it was" % _C.LOGIN_MIN_CHARS,
      lambda: short == 1 and os.path.getmtime(lp) == mtime and _C.login_matches(_C.login_load(), PW),
      lambda: "exit %s" % short)

# ── THE LOGIN: THE GATE ────────────────────────────────────────────────────────────────────────────────────────────
FAST = _C.login_record(PW, iterations=_C.LOGIN_ITERATIONS_MIN)     # the same key at the fewest rounds, for speed
clock = [1000.0]
G = _C.LoginGate(FAST, clock=lambda: clock[0])
w = G.attempt("10.0.0.1", "wrong-one")
r = G.attempt("10.0.0.1", PW)
tok = r[2]
check("9. a wrong password is refused and gives nothing; the right one gives a login that holds - and nothing else holds",
      lambda: w[0] == 401 and w[2] is None and w[1]["error"] == "wrong password" and r[0] == 200 and tok
      and G.holds(tok) and not G.holds(tok + "x") and not G.holds(None) and not G.holds(""),
      lambda: "%s / %s" % (w[:2], r[:2]))

clock[0] += _C.LOGIN_IDLE_S - 10
held1 = G.holds(tok)
clock[0] += _C.LOGIN_IDLE_S - 10
held2 = G.holds(tok)
clock[0] += _C.LOGIN_IDLE_S + 1
held3 = G.holds(tok)
check("10. a login lapses after %d h unused, and each use renews it" % (_C.LOGIN_IDLE_S // 3600),
      lambda: held1 and held2 and not held3 and tok not in G.sessions,
      lambda: "used after 12 h less 10 s: %s, again: %s, then unused 12 h and 1 s: %s" % (held1, held2, held3))

seq = [G.attempt("10.0.0.7", "wrong-%d" % i) for i in range(_C.LOGIN_FAILS_MAX)]
locked = G.attempt("10.0.0.7", PW)
other = G.attempt("10.0.0.8", PW)
clock[0] += _C.LOGIN_LOCK_S + 1
later = G.attempt("10.0.0.7", PW)
check("11. an address that fails %d times in a row waits %d s - even the right password is refused meanwhile, and says "
      "how long - while another address does not; once it has waited, it logs in" % (_C.LOGIN_FAILS_MAX,
                                                                                     _C.LOGIN_LOCK_S),
      lambda: all(s[0] == 401 for s in seq) and "try again in 60 s" in seq[-1][1]["error"]
      and all(s[1]["error"] == "wrong password" for s in seq[:-1])
      and locked[0] == 429 and locked[2] is None and "try again in 60 s" in locked[1]["error"]
      and other[0] == 200 and later[0] == 200,
      lambda: "the fifth: %s | then %s | another address %s | after the wait %s" % (seq[-1][1], locked[:2], other[0],
                                                                                   later[0]))

for i in range(_C.LOGIN_FAILS_MAX):
    G.attempt("10.0.0.9", "wrong-%d" % i)
clock[0] += _C.LOGIN_LOCK_S + 1
second = [G.attempt("10.0.0.9", "again-%d" % i) for i in range(_C.LOGIN_FAILS_MAX)][-1]
clock[0] += _C.LOGIN_LOCK_S + 1
still = G.attempt("10.0.0.9", PW)
clock[0] += _C.LOGIN_LOCK_S
done = G.attempt("10.0.0.9", PW)
check("12. ... and the next wait is twice as long",
      lambda: "try again in 120 s" in second[1]["error"] and still[0] == 429 and done[0] == 200,
      lambda: "%s | 61 s on: %s | 121 s on: %s" % (second[1], still[:2], done[0]))

was_max = _C.LOGIN_SESSIONS_MAX
_C.LOGIN_SESSIONS_MAX = 3
try:
    toks = []
    for i in range(4):
        clock[0] += 1
        toks.append(G.attempt("10.0.1.%d" % i, PW)[2])
    kept = [G.holds(t) for t in toks]
finally:
    _C.LOGIN_SESSIONS_MAX = was_max
check("13. past the logins it holds at once, the one unused longest goes",
      lambda: kept == [False, True, True, True], lambda: "held: %s (the cap 3)" % kept)

# ── THE LOGIN ON THE CONSOLE'S OWN PORT ────────────────────────────────────────────────────────────────────────────
LP = serve("control", _C.LoginGate(_C.login_load()))
before = state()
cmds_before = len(LOG.commands)
g_page = req(LP, "GET", "/")
g_ctrl = req(LP, "GET", "/?panel=controls")
g_play = req(LP, "GET", "/playback")
others = dict((p, req(LP, "GET", p)) for p in ("/api/state", "/api/mission", "/static/js/routing.js",
                                                "/tiles/12/1234/1500.png", "/docs/ops"))
ev_no, _ = stream_frame(LP)
p_no = dict((p, req(LP, "POST", p, b)) for p, b in (("/api/cmd/arm", {"on": True}), ("/api/cmd/stop", {}),
                                                    ("/api/cmd/estop", {"on": True}), ("/api/logevent",
                                                                                       {"kind": "probe"})))
after = state()
check("14. a console that asks for the login: the page and the playback page are sent to /login with the way back, "
      "everything else is refused 401 in words - a STOP and an E-STOP included - and nothing is done or recorded",
      lambda: g_page[0] == 303 and g_page[2].get("location") == "/login?next=/"
      and g_ctrl[2].get("location") == "/login?next=/%3Fpanel%3Dcontrols" and g_play[0] == 303
      and all(o[0] == 401 and o[1].get("login") == "/login" for o in others.values()) and ev_no == 401
      and all(p[0] == 401 for p in p_no.values()) and after.get("armed") is False and after.get("estop") is False
      and len(LOG.commands) == cmds_before,
      lambda: "page %s %s, controls %s, playback %s | %s | stream %s | posts %s | armed %s, estop %s"
      % (g_page[0], g_page[2].get("location"), g_ctrl[2].get("location"), g_play[0],
         dict((p, o[0]) for p, o in others.items()), ev_no, dict((p, a[0]) for p, a in p_no.items()),
         after.get("armed"), after.get("estop")))

lg = dict((q, req(LP, "GET", "/login" + q)) for q in ("", "?next=%2F%3Fpanel%3Dcontrols", "?next=//evil.example",
                                                       "?next=/%5Cevil.example", "?next=https://evil.example/",
                                                       "?next=/%09/evil.example"))
nxt = dict((q, [l.strip() for l in str(v[1]).splitlines() if l.strip().startswith("const next =")][:1])
           for q, v in lg.items())
check("15. the login page itself is served without one, whole, and it goes back only to this console: another site, a "
      "path that is a site, or one with a tab in it goes to the page",
      lambda: all(v[0] == 200 and 'type="password"' in v[1] for v in lg.values())
      and nxt[""] == ['const next = "/";'] and nxt["?next=%2F%3Fpanel%3Dcontrols"] == ['const next = "/?panel=controls";']
      and all(nxt[q] == ['const next = "/";'] for q in list(lg)[2:]),
      lambda: json.dumps(nxt))

wrong = req(LP, "POST", "/login", {"password": "not-it"})
right = req(LP, "POST", "/login", {"password": PW})
cookie = (right[2].get("set-cookie") or "")
token = cookie.split(";", 1)[0].split("=", 1)[1] if "=" in cookie else ""
logged = [e for e in LOG.events if e[0] == "login"]
check("16. a wrong password is refused and sets nothing; the right one is answered with a cookie no script of a page "
      "can read and no other site's request carries - and both are in the session record, the password in neither",
      lambda: wrong[0] == 401 and "set-cookie" not in wrong[2] and right[0] == 200 and len(token) >= 40
      and cookie == "asv_login=%s; Path=/; HttpOnly; SameSite=Strict" % token
      and [(e[1]["ok"], e[1]["code"]) for e in logged[-2:]] == [(False, 401), (True, 200)]
      and all(e[1].get("client") == "127.0.0.1" for e in logged[-2:]) and PW not in json.dumps(logged),
      lambda: "%s %s | %s | recorded %s" % (wrong[0], right[0], cookie[:60], logged[-2:]))

CK = {"Cookie": "asv_login=" + token}
ORIGIN = {"Origin": "http://127.0.0.1:%d" % LP}
w_page = req(LP, "GET", "/", headers=CK)
w_state = req(LP, "GET", "/api/state", headers=CK)
ev_yes, frame_yes = stream_frame(LP, CK)
w_arm = req(LP, "POST", "/api/cmd/arm", {"on": True}, headers=dict(CK, **ORIGIN))
armed = state().get("armed")
w_dis = req(LP, "POST", "/api/cmd/arm", {"on": False}, headers=CK)       # (no Origin: a client that is not a browser)
check("17. ... and with it the page, the state, its stream and a command are served as they always were",
      lambda: w_page[0] == 200 and "const VIEW_PORT" in w_page[1] and w_state[0] == 200 and ev_yes == 200
      and frame_yes is not None and w_arm[0] == 200 and armed is True and w_dis[0] == 200
      and state().get("armed") is False,
      lambda: "page %s, state %s, stream %s, arm %s (armed: %s), disarm %s" % (w_page[0], w_state[0], ev_yes,
                                                                             w_arm[0], armed, w_dis[0]))

x_cmd = req(LP, "POST", "/api/logevent", {"kind": "probe"}, headers=dict(CK, Origin="http://evil.example"))
x_login = req(LP, "POST", "/login", {"password": PW}, headers={"Origin": "http://evil.example"})
o_cmd = req(LP, "POST", "/api/logevent", {"kind": "probe"}, headers=dict(CK, **ORIGIN))
check("18. a POST from another site is refused, the cookie or none - a login included - and one from this console's own "
      "page is not",
      lambda: x_cmd[0] == 403 and x_login[0] == 403 and "set-cookie" not in x_login[2] and o_cmd[0] == 200,
      lambda: "another site: %s, its login %s | this console's page: %s" % (x_cmd[0], x_login[0], o_cmd[0]))

form = req(LP, "POST", "/login", b"password=" + PW.encode(), ctype="application/x-www-form-urlencoded")
big = req(LP, "POST", "/login", b"{" + b" " * (_C.LOGIN_MAX_BODY + 10) + b"}")
check("19. a login is JSON or nothing: a form's post, or a body past %d bytes, is refused unread" % _C.LOGIN_MAX_BODY,
      lambda: form[0] == 415 and big[0] == 413 and "set-cookie" not in form[2] and "set-cookie" not in big[2],
      lambda: "form %s, oversize %s" % (form[0], big[0]))

out = req(LP, "POST", "/logout", {}, headers=dict(CK, **ORIGIN))
gone = req(LP, "GET", "/api/state", headers=CK)
page_again = req(LP, "GET", "/login", headers=CK)
check("20. logging out ends that login: the cookie is no longer honored, and the browser is told to forget it",
      lambda: out[0] == 200 and "Max-Age=0" in (out[2].get("set-cookie") or "") and gone[0] == 401
      and page_again[0] == 200,
      lambda: "%s %s | then %s, the login page %s" % (out[0], out[2].get("set-cookie"), gone[0], page_again[0]))

again = req(LP, "POST", "/login", {"password": PW})
CK2 = {"Cookie": "asv_login=" + (again[2].get("set-cookie") or "=;").split(";", 1)[0].split("=", 1)[1]}
back = req(LP, "GET", "/login", headers=CK2)
check("21. the login page, opened with a login that holds, goes straight back to the console",
      lambda: again[0] == 200 and back[0] == 303 and back[2].get("location") == "/",
      lambda: "%s %s" % (back[0], back[2].get("location")))

# ⚠ AN OPEN STREAM ENDS WITH ITS LOGIN (2026-12-12, found in a browser the day the login went in: a logout left the
# page showing the boat, since the gate is asked only as a request comes in and the stream is one that never ends).
# Over its own port with a clock of the suite's, so a lapse is minutes of the clock, not 12 h.
def stream_run(port, headers, steps, wait_s):
    """GET /events with `headers`: its first line read, then read on for `wait_s`, each (after_s, action) of `steps`
    done once its time has come. (status, seconds to the stream's END - None if it went on)."""
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=wait_s + 5)
    c.putrequest("GET", "/events", skip_accept_encoding=True)
    for k, v in (headers or {}).items():
        c.putheader(k, v)
    c.endheaders()
    r = c.getresponse()
    if r.status != 200:
        c.close()
        return r.status, None
    r.fp.readline()
    todo = sorted(steps, key=lambda s: s[0])
    t = time.time()
    ended = None
    try:
        while time.time() - t < wait_s:
            while todo and time.time() - t >= todo[0][0]:
                todo.pop(0)[1]()
            if not r.fp.readline():
                ended = round(time.time() - t, 1)
                break
    except (socket.timeout, OSError):
        pass
    c.close()
    return r.status, ended


sclock = [5000.0]
SP = serve("control", _C.LoginGate(_C.login_load(), clock=lambda: sclock[0]))


def login_ck(port):
    got = req(port, "POST", "/login", {"password": PW})
    return {"Cookie": (got[2].get("set-cookie") or "=;").split(";", 1)[0]}


def tick(s):
    sclock[0] += s


ck_a, ck_b, ck_c = login_ck(SP), login_ck(SP), login_ck(SP)
WAIT = 3 * _C.SUPERVISOR_BEAT_S + 2
s_out = stream_run(SP, ck_a, [(0, lambda: req(SP, "POST", "/logout", {}, headers=ck_a))], WAIT)
s_other = stream_run(SP, ck_b, [(0, lambda: req(SP, "POST", "/logout", {}, headers=ck_c))], WAIT)
s_lapse = stream_run(SP, ck_b, [(0, lambda: tick(_C.LOGIN_IDLE_S - 10)), (_C.SUPERVISOR_BEAT_S + 1, lambda: tick(20))],
                     WAIT + _C.SUPERVISOR_BEAT_S + 1)
check("21b. an open stream ends with its login: a logout ends it at once, and so does a lapse while it is open - the "
      "stream renews nothing - while one whose login holds goes on, another browser's logout notwithstanding",
      lambda: s_out[0] == 200 and s_out[1] is not None and s_out[1] <= _C.SUPERVISOR_BEAT_S + 1
      and s_other == (200, None)
      and s_lapse[0] == 200 and s_lapse[1] is not None and s_lapse[1] >= _C.SUPERVISOR_BEAT_S + 1,
      lambda: "after its logout: %s | another's logout: %s | 12 h less 10 s of the clock, a beat, then 20 s more: %s "
              "(seconds to the end; None = it went on for %d s)" % (s_out, s_other, s_lapse, WAIT))

# ── MAIN ───────────────────────────────────────────────────────────────────────────────────────────────────────────
own = ["127.0.0.1", "127.9.8.7", "localhost", "LOCALHOST", "::1", "[::1]"]
nets = ["0.0.0.0", "", "192.168.1.20", "10.0.0.5", "pc-name", "127.0.0.256", "127.1"]
check("22. this PC's own addresses ask for no login unless --login asks; every other address asks, always",
      lambda: all(_C.is_this_pc(h) for h in own) and not any(_C.is_this_pc(h) for h in nets)
      and not _C.login_needed("127.0.0.1", False) and _C.login_needed("127.0.0.1", True)
      and all(_C.login_needed(h, False) for h in nets),
      lambda: "this PC: %s | others: %s" % ([h for h in own if not _C.is_this_pc(h)],
                                            [h for h in nets if _C.is_this_pc(h)]))


def console(args, state_dir, stdin=None, wait=60):
    """asv_console.py run to its end (wait s at most): (exit code, stdout + stderr)."""
    p = subprocess.run([sys.executable, os.path.join(APP, "asv_console.py"), *args, "--state-dir", state_dir,
                        "--no-stream-predictions", "--notices-source", "off", "--no-keep-awake"],
                       cwd=APP, input=stdin, capture_output=True, text=True, timeout=wait)
    return p.returncode, p.stdout + p.stderr


S2 = ConsoleState(prefix="asv_access_nopw_")
code23, said23 = console(["--sim", "--browser", "none", "--port", str(free_port()), "--login", "--no-ais-service",
                          "--no-log"], S2.dir, wait=120)
check("23. a console asked for a login with no password set does not start, and says how to set one",
      lambda: code23 == 2 and "--login asks for a password and none is set" in said23 and "--set-password" in said23
      and "serving at" not in said23,
      lambda: "exit %s: %s" % (code23, said23.strip().splitlines()[-1][:140] if said23.strip() else ""))

views = {"8792": ("127.0.0.1", 8792), "0.0.0.0:8792": ("0.0.0.0", 8792), ":8792": ("127.0.0.1", 8792)}
refused = []
for spec in ("abc", "0", "70000", "host:"):
    try:
        _C.listen_address(spec)
    except ValueError:
        refused.append(spec)
port25 = free_port()
code25, said25 = console(["--sim", "--browser", "none", "--port", str(port25), "--view", str(port25), "--no-ais-service",
                          "--no-log"], S2.dir)
check("24. --view is [HOST:]PORT of its own: a bare port is this PC's, and a word, a port out of range or the "
      "console's own port is refused - at the start, before anything runs",
      lambda: all(_C.listen_address(k) == v for k, v in views.items()) and refused == ["abc", "0", "70000", "host:"]
      and code25 == 2 and "needs a port of its own" in said25,
      lambda: "refused %s; the console's own port: exit %s %s" % (refused, code25, said25.strip()[-120:]))

S3 = ConsoleState(prefix="asv_access_e2e_")
code_pw, said_pw = console(["--set-password"], S3.dir, stdin=PW + "\n")
rec3 = _C.login_load(os.path.join(S3.dir, "login.json"))
P, V = free_port(), free_port()
run_log = tempfile.TemporaryFile(mode="w+")      # a file, not a pipe: nobody reads a pipe while it runs
proc = subprocess.Popen([sys.executable, "-u", os.path.join(APP, "asv_console.py"), "--sim", "--browser", "none",
                         "--port", str(P), "--view", "127.0.0.1:%d" % V, "--login", "--no-ais-service", "--no-log",
                         *S3.args()], cwd=APP, stdout=run_log, stderr=subprocess.STDOUT)
e2e = {}
try:
    t = time.time()
    while time.time() - t < 90 and "own" not in e2e:
        try:
            e2e["own"] = req(P, "GET", "/api/state")[0]
        except OSError:
            time.sleep(0.5)
    e2e["view_state"] = req(V, "GET", "/api/state")[0]
    e2e["view_arm"] = req(V, "POST", "/api/cmd/arm", {"on": True})[0]
    e2e["view_page"] = 'const VIEW_PORT = "view" === "view";' in str(req(V, "GET", "/")[1])
    li = req(P, "POST", "/login", {"password": PW})
    ck = {"Cookie": (li[2].get("set-cookie") or "x=;").split(";", 1)[0]}
    e2e["login"] = li[0]
    e2e["own_with"] = req(P, "GET", "/api/state", headers=ck)[0]
    e2e["armed"] = req(P, "GET", "/api/state", headers=ck)[1].get("armed")
finally:
    proc.terminate()
    try:
        proc.wait(timeout=20)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait(timeout=10)
    run_log.seek(0)
    said_run = run_log.read()
check("25. END TO END: --set-password from a pipe, then a console with --login and --view - its own port asks for the "
      "login and serves with it, its read-only port beside it shows the state, asks nothing and takes no command, and "
      "it says both when it starts",
      lambda: code_pw == 0 and rec3 is not None and _C.login_matches(rec3, PW) and e2e.get("own") == 401
      and e2e.get("view_state") == 200 and e2e.get("view_arm") == 403 and e2e.get("view_page") is True
      and e2e.get("login") == 200 and e2e.get("own_with") == 200 and e2e.get("armed") is False
      and "Login: asked for on this port" in said_run and "Read-only port: http://localhost:%d/" % V in said_run,
      lambda: "set-password exit %s; %s; said: %s" % (code_pw, e2e, [l for l in said_run.splitlines()
                                                                   if "Login" in l or "Read-only" in l]))

# ── A REFUSAL REACHES WHOEVER IS REFUSED (2026-12-16) ───────────────────────────────────────────────────────────────
# Every one of these is answered with its body unread, and the connection was then closed at once: a body still on its way
# reset it, and the client lost the answer. A full run of the hook crashed this suite that way on 2026-12-16, at the POSTs
# check 14 reads.
LP2 = serve("control", _C.LoginGate(_C.login_load()))
late = {
    "no login": ([late_body(LP2, "/api/cmd/stop", b"{}") for _ in range(8)], 401),
    "another site": ([late_body(LP2, "/api/cmd/stop", b"{}", headers={"Origin": "http://elsewhere.test"})
                      for _ in range(8)], 403),
    "a login not JSON": ([late_body(LP2, "/login", b"{}", headers={"Content-Type": "text/plain"}) for _ in range(8)], 415),
    "a login too long": ([late_body(LP2, "/login", b"{" + b" " * 9000 + b"}") for _ in range(8)], 413),
    "the read-only port": ([late_body(VP, "/api/cmd/stop", b"{}") for _ in range(8)], 403),
    "a question too long": ([late_body(CP, "/ask", b"{" + b" " * 200000 + b"}") for _ in range(8)], 413),
}
check("26. a request refused with its body unread gets its answer, though the body comes after it: no login, a POST from "
      "another site, a login that is not JSON or is too long, the read-only port, a question too long - 8 of 8 each",
      lambda: all(got == [want] * 8 for got, want in late.values()),
      lambda: "; ".join("%s: %s" % (k, sorted(set(map(str, got)))) for k, (got, _w) in late.items()))
was_linger = _C.UNREAD_LINGER_S, _C.UNREAD_LINGER_MAX
was_finish, finished = _C.Handler.finish, []


def _finish(self):                                 # when the console lets a connection go, seen from its own side
    was_finish(self)
    finished.append(self.client_address[1])


try:
    _C.UNREAD_LINGER_S, _C.UNREAD_LINGER_MAX = 0.5, 1 << 30
    _C.Handler.finish = _finish
    mute = socket.create_connection(("127.0.0.1", LP2), timeout=15)    # reads its answer, then neither sends nor closes
    mute.sendall(b"POST /api/cmd/stop HTTP/1.1\r\nHost: x\r\nContent-Length: 2\r\n\r\n")
    mute.recv(4096)
    t_m = time.time()
    while mute.getsockname()[1] not in finished and time.time() - t_m < 15:
        time.sleep(0.05)
    let_go = mute.getsockname()[1] in finished
    mute.close()
    slow = until_dropped(LP2, b" ", 0.05, 20)          # a byte at a time: the time ends it
    _C.UNREAD_LINGER_S, _C.UNREAD_LINGER_MAX = 60.0, 1 << 18
    flood = until_dropped(LP2, b" " * 65536, 0.0, 20)  # as fast as it can: the amount ends it
    waits = socket.create_connection(("127.0.0.1", LP2), timeout=15)   # sends no body, and waits for the connection's end
    waits.sendall(b"POST /api/cmd/stop HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: 2\r\n\r\n")
    t_w, got_w = time.time(), b""
    try:
        while True:
            part = waits.recv(4096)
            if not part:
                break
            got_w += part
        t_w = time.time() - t_w
    except OSError:
        t_w = None
    waits.close()
finally:
    _C.UNREAD_LINGER_S, _C.UNREAD_LINGER_MAX = was_linger
    _C.Handler.finish = was_finish
check("27. ... and no client holds the console after its answer: one that says nothing more and never closes is let go, one "
      "that goes on sending is dropped when the time is up, however little it sends, and at the amount, however long is left; one that sends no body at all sees the answer "
      "and the end of the connection at once",
      lambda: let_go and slow[0] == 401 and slow[2] is not None and 0.3 < slow[2] < 15
      and flood[0] == 401 and flood[2] is not None and flood[1] < (1 << 26) and 0 < was_linger[0] <= 5
      and 0 < was_linger[1] <= 1 << 22 and got_w.split()[1:2] == [b"401"] and t_w is not None and t_w < 5,
      lambda: "silent let go %s; slow %s; flood %s; waiting %s s; the console's own bounds %s" % (let_go, slow, flood, t_w, was_linger))

print("\nall checks passed (%d)" % ran if not fails else "\n%d of %d CHECK(S) FAILED" % (fails, ran))
sys.exit(1 if fails else 0)
