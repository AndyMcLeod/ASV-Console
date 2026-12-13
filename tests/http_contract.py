"""tests/http_contract.py - every HTTP handler answers exactly once and never raises.

Covers BOTH servers in the project: the console (asv_console.py, GET + POST) and the
standalone AIS service (ais_service.py, GET only, its own process and port).

TWO OPPOSITE CONTRACTS live in the console, and each has its own way of going wrong:

    POST   _dispatch_post RETURNS (code, obj); do_POST sends it and logs it.
           Failure: returning anything else - most sharply, sending the response
           yourself, which returns None into the caller's unpack.
    GET    do_GET and its _serve_* helpers are VOID. Each commits its OWN response,
           via _send or - for the PNG tile and the SSE stream - raw send_response +
           end_headers + wfile.write.
           Failure: a path that commits NOTHING, leaving the client hanging.

They are mirror images: on the POST side sending is the mistake, on the GET side NOT
sending is. The AIS service follows the GET rule with a much smaller surface: two routes and
an unconditional 404 fall-through. One suite covers all three, because the question is the
same throughout - does every request get exactly one answer, and does the server survive it.

WHY THIS EXISTS. do_POST does:

    code, obj = self._dispatch_post(self.path, body)
    LOG.command(self.path, body, code, ...)
    self._send(code, json.dumps(obj))

so EVERY path through _dispatch_post must return a (code, obj) 2-tuple. /api/ais/radius
did not: it was written in the do_POST style and did `return self._send(...)`, which returns
None, so `code, obj = None` raised on every single call.

THE PART THAT MAKES THIS CLASS WORTH A SUITE OF ITS OWN: _send writes the response to the
socket BEFORE returning, so the client got a correct 200 and the raise happened afterwards.
The endpoint looked healthy from the outside. It killed its handler thread and skipped
LOG.command() - the session recorder silently lost every AIS radius change - and the only
symptom was a traceback on a console nobody was reading. A client-side assertion CANNOT see
this. You have to read the server's output.

    python tests/http_contract.py      # exit 0 = pass, 1 = fail   (stdlib only)

BOTH ROUTE LISTS ARE PARSED OUT OF THE SOURCE, never written down here. A new endpoint is
covered the day it is added rather than the day someone remembers to update this file -
the same reason tests/panel_drag.js derives its panel list from the registrations. Bodies
are best-effort: the point is to REACH each handler, not to be semantically valid, so a 400
or a 409 is a perfectly good result. What is not acceptable is no response, or a traceback.

RELATIONSHIP TO THE OTHER REAL-CONSOLE SUITES: ais_range / live_speed / completion_modes
each end with their own "the console logged no exception" check. Those cover a realistic
SEQUENCE (arm -> upload -> start -> stop), which single-shot POSTs cannot reproduce. This
one covers BREADTH - every endpoint, including the ones no other suite touches. Both are
worth having.

PROVEN BY MUTATION (verified by mutation, with the check numbers each one actually produced):

  POST side
    THE SHIPPED BUG - /api/ais/radius returns self._send(...)      -> 2, 3, 16
    the same thing applied to every /api/cmd/* handler             -> 2, 3, 16
    an endpoint returns a bare `return` (None)                     -> 2, 10, 16
    an endpoint returns a 3-tuple                                  -> 2, 10, 16
    a raise injected into a handler that is actually reached       -> 10, 16
    _dispatch_post allowed to fall off the end (except -> pass)    -> 4
  GET side
    a branch that commits NOTHING (the mirror bug)                 -> 6, 13
    the final else removed, so an unknown path answers nothing     -> 6, 7, 13
    a _serve_ helper loses its 404 path                            -> 6, 13
    the SSE stream never sends its headers                         -> 6, 15
    a handler that BLOCKS instead of returning                     -> 6, 14
      RE-RUN 2026-09-19 against BOTH kinds of route, because the networked ones are retried
      now: /api/env (local, judged on one attempt) -> 6, 14; /api/tide (networked, so it has
      to time out TWICE) -> 6, 14. The retry does not cost check 14 its rigor.
  the networked-GET budget and its retry (2026-09-19)
    NET_GETS emptied - every GET back to one 25 s attempt          -> 14b
    the retry removed                                              -> 14b
      Neither of those can be caught by a live run on a healthy network, because the branch
      never executes - which is the whole reason 14b stubs getp and exercises the DECISION
      rather than waiting for a real upstream to misbehave.
  ais_service.py (the second HTTP surface, its own process)
    THE FINDING - urllib.parse.unquote removed from the query parse -> 20
    the fall-through 404 made conditional                          -> 17, 18, 19
    /vessels returns without sending                               -> 17, 19
    the bbox ValueError guard removed (nan / broken raise)         -> 19, 22
    the max int guard removed (max=notanumber raises)              -> 19, 22

PROVEN BY MUTATION, 2026-12-06 (the follow-ups the A-M fixes left; Andy, 2026-12-06: "Fix the follow-ups") - 4 mutations
RUN against this suite, each one change in a scratch clone of the tree with this suite run there as the hook runs it; 4
caught here, none by a throw alone:
  * an address error said as the port in use        -> 9b2
  * every failure to listen said as the port in use -> 9b2
  * the port in use never said                      -> 9b
  * the address error's words: no IPv4              -> 9b2

WHY THE PAIRS ARE ALL NEEDED, which is the point of the suite:

  10 vs 16   A raise BEFORE the response leaves the client with nothing, and 10 sees it.
             A raise AFTER _send has already written a correct response - the bug that
             actually shipped - is invisible to every client-side check, and ONLY the
             server log gives it away.
  13 vs 14   A GET handler that RETURNS without sending closes the connection, so the
             client gets no response (13). One that BLOCKS holds the socket open and looks
             exactly like a slow request (14). Different symptom, different check - the
             GET mutations above all land on 13, and only a sleep produces 14.
  14 vs 14b  And "looks exactly like a slow request" is not a figure of speech: two of these
             GETs really do go to the open internet, and one of them had a budget BELOW its
             own route's bound, so a slow CO-OPS was reported as a hung handler. 14 judges
             whether a route answered; 14b judges the RULE that decides when a stall counts -
             retried once for a networked route, never for any other. The retry has to be
             narrow: give every route a second chance and 14 stops catching a blocked
             handler, which is the one thing it is for.
  6 vs 13    Static and live. 6 reads every path including ones no request here reaches;
             13 catches what the analysis is too coarse to see.

  20 alone   The percent-encoded bbox CANNOT be tested over the wire: with no AIS source the
             registry is empty, so a dropped box and an honored one both return zero
             vessels and the responses are byte-identical. The first version of check 20
             compared exactly those two responses and PASSED with the fix reverted. It now
             runs the real parsing code on both spellings instead.

TWO NOTES ON WRITING MUTATIONS AGAINST THIS CODE, both of which cost me a false result:

  * The console's handlers are a chain of `if path == ...: return`, so a raise injected
    BEFORE the branch that already handles that path is unreachable and the mutation
    silently does nothing. Inject into a handler you have confirmed is reached.
  * asv_console.py is LF and ais_service.py is CRLF. A multi-line anchor written with "\\n"
    matches one file and not the other. A runner that reports a missing anchor as SKIP
    rather than as "caught" is the only reason this surfaced instead of reading as five
    clean passes.
"""

import ast
import http.client
import io
import json
import os
import re
import socket
import subprocess
import sys
import tempfile
import textwrap
import time
import urllib.error
import urllib.parse
import urllib.request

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


# (ASV_APP: a sidecar copy of the app, for a console mutation run - 2026-12-13, as tests/state_dir.py takes one;
#  without it, this tree)
APP = os.path.abspath(os.environ.get("ASV_APP") or os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
SRC = os.path.join(APP, "asv_console.py")

fails = 0
ran = 0


def check(name, cond, detail=""):
    """`cond` may be a value or a thunk; a THROW is reported as a failed check rather than
    killing the run (see tests/stored_settings.js - a harness that cannot survive the fault
    it tests for cannot report it)."""
    global fails, ran
    ran += 1
    try:
        ok = bool(cond() if callable(cond) else cond)
        note = detail() if callable(detail) else detail
    except Exception as e:
        ok, note = False, "THREW: %s" % e
    print(("  ok   " if ok else "  FAIL ") + name + ("   [" + note + "]" if note else ""))
    if not ok:
        fails += 1


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def getp(port, path, timeout=25):
    """Return (http_code, bytes). None = no response at all; "TIMEOUT" = it hung."""
    try:
        with urllib.request.urlopen("http://127.0.0.1:%d%s" % (port, path), timeout=timeout) as r:
            return r.status, len(r.read())
    except urllib.error.HTTPError as e:                  # a refusal is a real answer
        return e.code, len(e.read())
    except socket.timeout:
        return "TIMEOUT", 0
    except Exception as e:
        return None, str(e)[:60]


def post(port, path, body, timeout=8):
    """Return (http_code, text). A code of None means NO response reached us at all."""
    req = urllib.request.Request("http://127.0.0.1:%d%s" % (port, path),
                                 data=json.dumps(body).encode("utf-8"),
                                 headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:                  # a refusal is a real answer
        return e.code, e.read().decode("utf-8", "replace")
    except Exception as e:
        return None, "no response: %s" % e


# --- static: the contract, read off the source ----------------------------- #
source = io.open(SRC, encoding="utf-8").read()
tree = ast.parse(source)
FNS = {n.name: n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef)}
DISPATCH = FNS.get("_dispatch_post")


def own_nodes(fn):
    """Nodes belonging to fn itself, excluding any nested function bodies."""
    nested = {id(x) for d in ast.walk(fn)
              if isinstance(d, (ast.FunctionDef, ast.AsyncFunctionDef)) and d is not fn
              for x in ast.walk(d)}
    return [n for n in ast.walk(fn) if id(n) not in nested]


def completes(body):
    """Can this statement list finish WITHOUT returning or raising? Conservative: it only
    reports False when every path demonstrably terminates."""
    for st in body:
        if isinstance(st, (ast.Return, ast.Raise)):
            return False
        if isinstance(st, ast.If) and st.orelse:
            if not completes(st.body) and not completes(st.orelse):
                return False
        if isinstance(st, ast.With):
            if not completes(st.body):
                return False
        if isinstance(st, ast.Try):
            if st.finalbody and not completes(st.finalbody):
                return False
            main = completes(st.orelse) if st.orelse else completes(st.body)
            if not main and not any(completes(h.body) for h in st.handlers):
                return False
    return True


print("HTTP contract — every request gets exactly one answer, and the server survives it:")

check("1. _dispatch_post was found and its endpoints parsed out of the source",
      lambda: DISPATCH is not None,
      lambda: "lines %d-%d" % (DISPATCH.lineno, DISPATCH.end_lineno) if DISPATCH else "not found")

returns = [n for n in own_nodes(DISPATCH) if isinstance(n, ast.Return)]
bad_returns = []
for r in returns:
    v = r.value
    if v is None:
        bad_returns.append((r.lineno, "bare return -> None"))
    elif not isinstance(v, ast.Tuple):
        bad_returns.append((r.lineno, "not a tuple"))
    elif len(v.elts) != 2:
        bad_returns.append((r.lineno, "tuple of %d" % len(v.elts)))

check("2. EVERY return in _dispatch_post is a (code, obj) 2-tuple",
      lambda: not bad_returns,
      lambda: ("%d returns checked" % len(returns)) if not bad_returns
      else " | ".join("line %d: %s" % b for b in bad_returns))

# The specific bug: _send() writes the response and returns None, so the caller's unpack
# raises AFTER the client has already been answered.
sent = [n.lineno for n in own_nodes(DISPATCH)
        if isinstance(n, ast.Return) and isinstance(n.value, ast.Call)
        and isinstance(n.value.func, ast.Attribute) and n.value.func.attr == "_send"]
check("3. _dispatch_post never sends the response itself — that is do_POST's job",
      lambda: not sent,
      lambda: ("returns self._send(...) at line(s) %s" % sent) if sent
      else "sending here returns None into `code, obj = ...`")

check("4. _dispatch_post cannot fall off the end and return None implicitly",
      lambda: not completes(DISPATCH.body),
      "an unmatched path would unpack None exactly like the reported bug")

seg = "\n".join(source.splitlines()[DISPATCH.lineno - 1:DISPATCH.end_lineno])
ENDPOINTS = sorted(set(re.findall(r'path == "(/api/[^"]+)"', seg)))
check("5. the endpoint list came out of the source, not a list in this file",
      lambda: len(ENDPOINTS) >= 20,
      "%d endpoints — a new one is covered the day it is added" % len(ENDPOINTS))

# --- static: the GET contract, which is the exact opposite ----------------- #
# A GET handler is VOID and must commit its own response on every path. `end_headers` counts
# alongside `_send`: the PNG tile writes binary and the SSE stream writes an endless body,
# so neither goes through _send. Leaving end_headers out of this set reports both of them as
# non-responding, which is what the first version of this analysis did - a false finding,
# not a bug. The moment headers are ended, the client has an answer.
GET_FN = FNS.get("do_GET")
SENDERS = {"_send", "end_headers", "_serve_events", "_serve_tile", "_serve_log",
           "_serve_enc", "_serve_chartinfo", "_serve_ais",
           "_serve_corridor",          # the chart read along a route (2026-10-11) - itself judged below
           "_serve_grid",              # a tile's planning grid (2026-10-12, the passage planner) - judged below too
           "_serve_doc",               # one of the four documents, a PDF inline (2026-10-19; PDFs 2026-11-19) - judged below too
           "_serve_notices",           # the Local Notice to Mariners in a box (2026-12-02, the Alert card) - judged below too
           "_serve_ask"}               # the manuals' question box, /ask* (2026-12-04, tests/ask_card.py) - judged below too


def is_send_call(n):
    return (isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute)
            and n.func.attr in SENDERS)


def must_send(stmts):
    """True if EVERY path through stmts commits a response (or raises)."""
    for i, st in enumerate(stmts):
        rest = stmts[i + 1:]
        if isinstance(st, ast.Raise):
            return True
        if isinstance(st, ast.Return):
            return bool(st.value is not None and is_send_call(st.value))
        if isinstance(st, ast.Expr) and is_send_call(st.value):
            return True
        if isinstance(st, ast.If):
            gated = (isinstance(st.test, ast.Call) and isinstance(st.test.func, ast.Attribute)
                     and st.test.func.attr == "_gate" and bool(st.body)
                     and all(isinstance(b, ast.Return) and b.value is None for b in st.body))
            then_ok = gated or must_send(st.body + rest)     # `if self._gate(...): return` - answered (6b)
            else_ok = must_send(st.orelse + rest) if st.orelse else must_send(rest)
            return then_ok and else_ok
        if isinstance(st, ast.Try):
            body_ok = must_send(st.body + (st.orelse or []) + rest)
            return body_ok and all(must_send(h.body + rest) for h in st.handlers)
        if isinstance(st, ast.With):
            return must_send(st.body + rest)
        # assignments and loops (which may not run) keep scanning
    return False


HANDLERS = ["do_GET"] + sorted(SENDERS - {"_send", "end_headers"})
silent = [h for h in HANDLERS if h in FNS and not must_send(FNS[h].body)]
check("6. every GET handler commits a response on EVERY path",
      lambda: not silent,
      lambda: ("no response on some path: %s" % ", ".join(silent)) if silent
      else "%d handlers: %s" % (len(HANDLERS), ", ".join(HANDLERS)))


# THE LOGIN'S GATE (2026-12-12, step 8 of the outstanding list: the read-only port and the login). do_GET and do_POST
# begin `if self._gate(...): return`. _gate answers the request itself - the login page, a login, a logout, a refusal
# - and returns True only then; None lets the request go on to its route. So must_send counts that bare return as a
# response committed, and 6b holds _gate to its half of the bargain: every path on which it returns True has sent one.
# PROVEN BY MUTATION (2026-12-12): a refused login's answer, or the 401 to a request with no login, taken out of _gate
# leaves its `return True` and 6b fails; the gate clause in must_send taken out turns 6 red on do_GET.
def true_means_sent(stmts, sent=False):
    """True if every path through stmts that returns True has committed a response before it."""
    for i, st in enumerate(stmts):
        rest = stmts[i + 1:]
        if isinstance(st, ast.Expr) and is_send_call(st.value):
            sent = True
            continue
        if isinstance(st, ast.Return):
            return sent or not (isinstance(st.value, ast.Constant) and st.value.value is True)
        if isinstance(st, ast.If):
            return true_means_sent(st.body + rest, sent) and true_means_sent((st.orelse or []) + rest, sent)
        if isinstance(st, ast.Try):
            return (true_means_sent(st.body + (st.orelse or []) + rest, sent)
                    and all(true_means_sent(h.body + rest, sent) for h in st.handlers))
        if isinstance(st, ast.With):
            return true_means_sent(st.body + rest, sent)
    return True                                   # off the end: None, nothing claimed


GATE_FN = FNS.get("_gate")
check("6b. the login's gate answers before it says it has: every path on which _gate returns True has committed a "
      "response",
      lambda: GATE_FN is not None and true_means_sent(GATE_FN.body),
      lambda: "no _gate in the console" if GATE_FN is None
      else "each of its %d returns of True follows a response" % sum(isinstance(n, ast.Return) and isinstance(n.value, ast.Constant) and n.value.value is True for n in ast.walk(GATE_FN))
      if true_means_sent(GATE_FN.body) else "a path through _gate returns True having sent nothing")

# do_GET dispatches on a chain of if/elif. Without a final else an unmatched path would
# fall out having sent nothing - the GET-side equivalent of falling off _dispatch_post.
def has_final_else(fn):
    node = fn.body[-1] if fn.body else None
    while isinstance(node, ast.If):
        if node.orelse and not (len(node.orelse) == 1 and isinstance(node.orelse[0], ast.If)):
            return True
        node = node.orelse[0] if node.orelse else None
    return False

check("7. do_GET's dispatch chain ends in an else — an unknown path gets a 404, not silence",
      lambda: has_final_else(GET_FN),
      "an unmatched GET would otherwise commit nothing at all")

gseg = "\n".join(source.splitlines()[GET_FN.lineno - 1:GET_FN.end_lineno])
GET_EQ = sorted(set(re.findall(r'(?:self\.path|root) == "([^"]+)"', gseg)))
GET_SW = sorted(set(re.findall(r'(?:self\.path|root)\.startswith\("([^"]+)"\)', gseg)))
check("8. the GET route list came out of the source too",
      lambda: len(GET_EQ) + len(GET_SW) >= 15,
      "%d exact + %d prefix routes" % (len(GET_EQ), len(GET_SW)))

# --- live: reach every handler and read the server's own output ------------ #
# Best-effort bodies. Anything absent is POSTed {} - a 400 or 409 is a fine answer; the
# check is that the handler ANSWERS and does not take its thread down.
BODIES = {
    "/api/ais/radius": {"km": 60}, "/api/cmd/approach": {"m": 8}, "/api/cmd/arm": {"on": True},
    "/api/cmd/energy": {"pct": 90}, "/api/cmd/estop": {"on": False},
    "/api/cmd/goto": {"lat": 38.79, "lon": -75.161}, "/api/cmd/speed": {"speed": "low"},
    "/api/cmd/escape": {"lat": 38.79, "lon": -75.161},
    "/api/cmd/spawn": {"lat": 38.78965, "lon": -75.16094},
    "/api/cmd/transit": {"route": [{"lat": 38.79, "lon": -75.161}]},
    "/api/cmd/upload": {"waypoints": [{"lat": 38.79, "lon": -75.161}]},
    "/api/comms": {"rssi": -70}, "/api/env": {"wind_kn": 5}, "/api/logevent": {"text": "contract test"},
    "/api/mission": {"completion": "rth"}, "/api/roc": {"op": "add", "kind": "shore",
                                                       "lat": 38.79, "lon": -75.161},
    "/api/vessel": {"id": "drix08"}, "/api/waterlevel": {"offset_m": 0.2},
}
# One dict key routes every ROC operation, so the endpoint list alone does not reach them.
ROC_OPS = ["add", "update", "remove", "confirm", "activate", "stage", "home", "clear",
           "select", "offset", "nonsense-op"]

# ITS OWN STATE FOLDER (review #16): this console never reads or writes the operator's plan, settings
# or logs - no snapshot of mission.json, and no write-back of one when the suite ends.
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))
from console_state import ConsoleState  # noqa: E402
STATE = ConsoleState()

# This suite POSTs ROC ops against a live console. Without its own registry file
# every run left a staged ROC behind in the OPERATOR's roc_config.json - that is
# how the ROC card came to open on 198 stale rows.
import atexit  # noqa: E402
import shutil  # noqa: E402
_TMP_ROC = tempfile.mkdtemp(prefix="asv_http_contract_")
atexit.register(shutil.rmtree, _TMP_ROC, True)  # a suite leaves no temp folder behind (review #27; tests/state_dir.py 1b)
ROC_CFG = os.path.join(_TMP_ROC, "roc_config.json")
srvlog = tempfile.TemporaryFile(mode="w+")
port = free_port()
proc = subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none",
                         "--port", str(port), "--no-ais-service", "--no-log",
                         "--roc-config", ROC_CFG, *STATE.args()],
                        cwd=APP, stdout=srvlog, stderr=subprocess.STDOUT)
no_response, not_json, roc_dead = [], [], []
get_dead, get_hung, get_retried, sse = [], [], [], (None, "", b"")
host_frame = {"unreadable": "the suite did not reach the read"}     # 16b-16d
try:
    up = False
    for _ in range(80):
        try:
            urllib.request.urlopen("http://127.0.0.1:%d/api/state" % port, timeout=2).read()
            up = True
            break
        except Exception:
            time.sleep(0.25)
    check("9. a console comes up to drive", up, "port %d" % port)

    # ⚠ ONE CONSOLE PER PORT (the 2026-10-16 review, finding 8). HTTPServer's SO_REUSEADDR let a second console BIND the
    # port this one serves, on Windows, with no error: it said "serving at", served nothing, and took the port when the
    # first closed - a ghost the operator's page then commanded. A second console on this port must exit, say why, and
    # leave the first answering.
    ghost_log = tempfile.TemporaryFile(mode="w+")
    ghost = subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none",
                              "--port", str(port), "--no-ais-service", "--no-log",
                              "--roc-config", ROC_CFG, *STATE.args()],
                             cwd=APP, stdout=ghost_log, stderr=subprocess.STDOUT)
    try:
        ghost_rc = ghost.wait(timeout=60)
    except subprocess.TimeoutExpired:
        ghost.kill(); ghost.wait(timeout=10); ghost_rc = "still running after 60 s"
    ghost_log.seek(0); ghost_out = ghost_log.read()
    still = None
    try:
        still = json.loads(urllib.request.urlopen("http://127.0.0.1:%d/api/state" % port, timeout=5).read().decode("utf-8")).get("type")
    except Exception as e:
        still = "no answer: %r" % (e,)
    check("9b. a SECOND console started on the port this one serves exits (code 2) saying the port is in use - it does not "
          "bind beside it as a ghost - and this one still answers",
          ghost_rc == 2 and "in use" in ghost_out and still == "state",
          "exit %r; said in use: %s; the first answers: %s" % (ghost_rc, "in use" in ghost_out, still))

    # 9b2. ... AND "IN USE" ONLY WHEN IT IS (the 2026-12-06 follow-ups). Every failure to listen was reported as the port
    # in use: `--host ::1` and a name that does not resolve are address errors (the console listens on IPv4), and an
    # address that is not this machine's is refused by the system - "another console is serving it" sent the operator
    # looking for one. Each exits 2 saying which; 192.0.2.1 is a documentation address, never a machine's own.
    hosts = {"::1": "cannot be listened on", "no-such-host.invalid": "cannot be listened on",
             "192.0.2.1": "cannot listen on"}
    bad = {}
    for h in hosts:
        lg = tempfile.TemporaryFile(mode="w+")
        bad[h] = (subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none",
                                    "--host", h, "--port", str(free_port()), "--no-ais-service", "--no-log",
                                    "--roc-config", ROC_CFG, *STATE.args()],
                                   cwd=APP, stdout=lg, stderr=subprocess.STDOUT), lg)
    said = {}
    for h, (pr, lg) in bad.items():
        try:
            rc = pr.wait(timeout=60)
        except subprocess.TimeoutExpired:
            pr.kill(); pr.wait(timeout=10); rc = "still running after 60 s"
        lg.seek(0)
        said[h] = (rc, " ".join(ln for ln in lg.read().splitlines() if "ASV Console:" in ln)[:300])
    check("9b2. ... and IN USE only when it is: a --host that is an IPv6 address or a name that does not resolve, and an "
          "address that is not this machine's, each exits (code 2) saying which - not that the port is in use",
          all(said[h][0] == 2 and w in said[h][1] and "in use" not in said[h][1] for h, w in hosts.items())
          and "IPv4 only" in said["::1"][1],
          lambda: " | ".join("%s: exit %r, %r" % (h, rc, t) for h, (rc, t) in said.items()))

    for p in ENDPOINTS:
        code, txt = post(port, p, BODIES.get(p, {}))
        if code is None:
            no_response.append(p)
            continue
        try:
            json.loads(txt)
        except Exception:
            not_json.append(p)

    for op in ROC_OPS:
        code, _ = post(port, "/api/roc", {"op": op, "kind": "shore", "lat": 38.79, "lon": -75.161})
        if code is None:
            roc_dead.append(op)

    # --- GET, including the branches that exist only to refuse ------------- #
    # The prefix routes need a concrete URL, and the malformed ones are the POINT: a 400 or
    # a 404 means the refusing branch answered. Those error branches are where a GET handler
    # is most likely to fall out having sent nothing.
    GET_PATHS = ["/", "/index.html", "/?cb=1", "/playback", "/playback?s=x"] + \
                [p for p in GET_EQ if p.startswith("/api")] + \
                ["/api/env", "/api/tide", "/api/waterlevel", "/api/ais",
                 "/api/log?name=does-not-exist",          # 404: no such log
                 "/api/enc", "/api/enc?bbox=broken",      # 400: missing / unparseable bbox
                 "/api/chartinfo", "/api/chartinfo?bbox=1,2",
                 "/tiles/bad/path.png", "/tiles/12/1/1.png",
                 "/nope", "/api/unknown"]                 # the final else
    # TWO OF THESE GETS GO TO THE OPEN INTERNET, and one of them had a budget BELOW its own
    # route's bound. /api/tide fetches CO-OPS inline - 15 s a series, plus up to 30 s for a
    # cold station list - so the 25 s every GET gets here would expire on a slow upstream and
    # be recorded as a route that HUNG: check 14 failing for the weather, on a console that
    # was working. (tests/data_routes.py met the same exposure as a suite-level CRASH, and
    # its header carries the measurements. This was found from there, 2026-09-19.)
    #
    # ⚠ A STALL IS RETRIED ONCE HERE RATHER THAN SKIPPED, and that is deliberate: check 14's
    # rigor rests on a handler that BLOCKS instead of returning, and skipping these two routes
    # would remove that rigor from them. A blocked handler blocks again. A slow upstream does
    # not, because the abandoned fetch completes server-side and the answer is cached after
    # it - tide_series holds its series 300 s, fetch_tile writes the tile to disk (measured:
    # an abandoned cold chart extract answered in 1.30 s on the next call). Only a SECOND
    # timeout is a hang, and check 14 says in its own detail line when it needed the retry.
    # 9c. a NaN floor is refused in words, never sent out as bare NaN (the 2026-10-18 review, finding 5): float("nan")
    # parses, and the encoder serving /api/enc writes NaN, which the page's JSON.parse throws on - the whole chart lost
    nan_code, _nan_n = getp(port, "/api/enc?bbox=-70.75,43.05,-70.74,43.06&min_depth=nan", timeout=25)
    check("9c. /api/enc?min_depth=nan is a 400 in words, not a chart with NaN in it", nan_code == 400, "code %r" % (nan_code,))

    # THIS PC'S BLOCK (2026-12-13), read here and judged after the console stops (16b-16d): the console every suite
    # starts passes --no-keep-awake (ConsoleState.args), so its frame must say so
    try:
        host_frame = json.loads(urllib.request.urlopen("http://127.0.0.1:%d/api/state" % port, timeout=10)
                                .read().decode("utf-8"))
    except Exception as e:                       # noqa: BLE001 - judged below, as a failed check
        host_frame = {"unreadable": "%s: %s" % (type(e).__name__, e)}

    NET_GETS = {"/api/tide": 60, "/tiles/12/1/1.png": 30}

    def probe_get(p):
        """One GET, retried ONCE if it is a networked route that ran out of budget.
        Returns (code, retried)."""
        code, _n = getp(port, p, timeout=NET_GETS.get(p, 25))
        if code != "TIMEOUT" or p not in NET_GETS:
            return code, False
        return getp(port, p, timeout=NET_GETS[p])[0], True

    for p in sorted(set(GET_PATHS)):
        code, was_retried = probe_get(p)
        if was_retried:
            get_retried.append(p)
        if code is None:
            get_dead.append(p)
        elif code == "TIMEOUT":
            get_hung.append(p)


    # The SSE stream is the one GET that never finishes: it must commit headers and a first
    # frame straight away, then hold the connection open. "Never finishes" and "never
    # answers" look identical to a plain urlopen, so it is read explicitly.
    try:
        c = http.client.HTTPConnection("127.0.0.1", port, timeout=8)
        c.request("GET", "/events")
        r = c.getresponse()
        sse = (r.status, r.getheader("Content-Type") or "", r.read(48))
        c.close()
    except Exception as e:
        sse = (None, "", repr(e).encode())

    # /static/js/ — A URL THAT BECOMES A FILE READ. Added with the Layer-0 ES-module split
    # (2026-08-09). This is the console's second route that turns a client-supplied name
    # into a path on disk (safe_log_path is the other), so it is probed LIVE: a guard being
    # present in the source says nothing about the route actually reaching it.
    js_code, js_len = getp(port, "/static/js/geodesy.js")
    try:
        with urllib.request.urlopen("http://127.0.0.1:%d/static/js/units.js" % port,
                                    timeout=10) as r:
            js_ctype = r.headers.get("Content-Type", "")
    except Exception as e:
        js_ctype = "ERROR %s" % e
    # Every traversal spelling, plus the near-misses a whitelist must reject on its own
    # terms: a real file in the parent tree, a sub-path, a different case, another extension.
    js_refused = {}
    for name in ["../asv_console.py", "..%2Fasv_console.py", "../../asv_console.py",
                 "..\\asv_console.py", "sub/geodesy.js", "Geodesy.js",
                 "geodesy.js.map", "geodesy.txt", ""]:
        js_refused[name] = getp(port, "/static/js/" + name)[0]

    # Leave the link connected so shutdown is ordinary.
    post(port, "/api/connect", {})
finally:
    proc.terminate()
    try:
        proc.wait(timeout=10)
    except Exception:
        proc.kill()

check("10. EVERY POST endpoint answered — none left the client with no response",
      lambda: not no_response,
      lambda: ("no response from: %s" % ", ".join(no_response)) if no_response
      else "%d endpoints, all answered" % len(ENDPOINTS))

check("11. ... and every POST answer was JSON, including the refusals",
      lambda: not not_json,
      lambda: ("not JSON: %s" % ", ".join(not_json)) if not_json else "400/409 bodies included")

check("12. ... and every ROC operation answered (one dict key routes them all)",
      lambda: not roc_dead,
      lambda: ("no response for op: %s" % ", ".join(roc_dead)) if roc_dead
      else "%d ops incl. an unknown one" % len(ROC_OPS))

srvlog.seek(0)
server_out = srvlog.read()
srvlog.close()
tb = [ln.strip() for ln in server_out.splitlines()
      if "Traceback" in ln or "Exception occurred" in ln]
check("13. EVERY GET route answered, including the ones that exist to refuse",
      lambda: not get_dead,
      lambda: ("no response from: %s" % ", ".join(get_dead)) if get_dead
      else "the 400/404 branches answered too — that is where a void handler goes silent")

check("14. ... and none of them HUNG — a GET that never sends looks exactly like a slow one",
      lambda: not get_hung,
      lambda: ("hung: %s" % ", ".join(get_hung)) if get_hung
      else ("no route committed nothing at all"
            + ("; a networked route stalled once and answered on the retry: %s"
               % ", ".join(get_retried) if get_retried else "")))

# 14b. THE RETRY ITSELF, exercised rather than assumed - on a healthy network the branch
# never runs, so nothing else here would notice it going wrong, or going away. getp is
# stubbed because the point is the DECISION, not a real stalled upstream: a networked route
# that stalls once and then answers is the upstream, one that stalls TWICE is a hang, and a
# route with no upstream gets no second chance at all - which is where check 14's rigor lives
# (the blocking-handler mutation, above).
_calls = []


def _stub_getp(answers):
    def _g(_port, _p, timeout=25):
        _calls.append(_p)
        return (answers.pop(0), 0) if answers else ("TIMEOUT", 0)
    return _g


_real_getp = getp
try:
    getp = _stub_getp(["TIMEOUT", 200])
    _stall_once = probe_get("/api/tide")
    getp = _stub_getp(["TIMEOUT", "TIMEOUT"])
    _stall_twice = probe_get("/api/tide")
    _calls[:] = []
    getp = _stub_getp(["TIMEOUT", 200])
    _local = probe_get("/api/state")
finally:
    getp = _real_getp
check("14b. a networked route that stalls once and answers on the retry is NOT a hang; one "
      "that stalls twice IS; and a route with no upstream is judged on ONE attempt",
      lambda: _stall_once == (200, True) and _stall_twice == ("TIMEOUT", True)
      and _local == ("TIMEOUT", False) and _calls == ["/api/state"],
      lambda: "stalled once %s, twice %s, local %s (attempts on the local route: %d)"
      % (_stall_once, _stall_twice, _local, len(_calls)))

check("15. the SSE stream commits headers and a first frame immediately",
      lambda: sse[0] == 200 and "text/event-stream" in sse[1] and sse[2].startswith(b"data:"),
      lambda: "status=%s ctype=%s first=%r" % (sse[0], sse[1], sse[2][:28]))

# THE CHECK THE ORIGINAL BUG NEEDED. Everything above can pass while the server is dying on
# every request, because _send has already written a correct response by the time the handler
# raises. Read after the console is stopped, so its output is complete.
check("16. the console logged NO exception while serving ANY of them",
      lambda: not tb,
      lambda: ("%d line(s), first: %s" % (len(tb), tb[0][:90])) if tb
      else "a correctly-answered request can still kill its handler thread")

# --- THIS PC (2026-12-13): the keep-awake's own flag, on the console every suite starts ------------------------------ #
HOST_BLK = host_frame.get("host") if isinstance(host_frame, dict) else None
HOST_KEYS = {"awake", "display", "power", "sleeps_on", "asleep", "gaps"}
# every string the block may hold, by the contract: what is held, how a gap was measured, the controls that stop the PC
HOST_WORDS = {"held", "idle", "off", "unavailable", "refused", "dead", "suspend", "stall", "wall", "lid", "power button"}


def _strings(o):
    if isinstance(o, str):
        yield o
    elif isinstance(o, dict):
        for k, v in o.items():
            yield from _strings(v)
    elif isinstance(o, (list, tuple)):
        for v in o:
            yield from _strings(v)


check("16b. --no-keep-awake is accepted, and the frame's `host` block says awake \"off\" with the display not held - "
      "the console a suite starts asks Windows for nothing",
      lambda: isinstance(HOST_BLK, dict) and HOST_BLK.get("awake") == "off" and HOST_BLK.get("display") is False,
      lambda: json.dumps(HOST_BLK if HOST_BLK is not None else host_frame)[:300])
check("16c. ... and the block holds the contract's six keys and no string but the contract's own words - no PC name, "
      "no user name, no path",
      lambda: isinstance(HOST_BLK, dict) and set(HOST_BLK) == HOST_KEYS
      and all(s in HOST_WORDS for s in _strings(HOST_BLK))
      and socket.gethostname().lower() not in json.dumps(HOST_BLK).lower(),
      lambda: "keys %s; strings %s" % (sorted(HOST_BLK) if isinstance(HOST_BLK, dict) else None,
                                      sorted(set(_strings(HOST_BLK)))))
check("16d. ... and the console said so at start: \"Keep-awake: OFF (--no-keep-awake)\"",
      lambda: "Keep-awake: OFF (--no-keep-awake)" in server_out,
      lambda: next((ln.strip()[:160] for ln in server_out.splitlines() if "Keep-awake" in ln), "no Keep-awake line"))

# --- THIS PC (2026-12-13): THE PATH THE OPERATOR RUNS, on one console that is NEVER ARMED --------------------------- #
# Every other console a suite starts passes --no-keep-awake, so the default - keep-awake on - was read end to end by no
# suite. This one leaves the flag off, and so that it asks Windows for nothing it is never armed and is sent no POST:
# the watch makes a keep-awake call only on a change of what she needs (HostWatch._awake_pass), and a console that
# stays disarmed and idle needs nothing - 16g fails if its log holds a host_awake record of any kind, which every
# request, accepted or refused, writes. tests/state_dir.py 1c names this launch as the one allowed without the flag.
# On Windows it reads "idle" and records its power at start; on any other system "unavailable", and no power record.
# PROVEN BY MUTATION (2026-12-13) - 9 mutations RUN on a sidecar copy of the console (ASV_APP), 9 caught, none by a
# crash of the suite, and none able to make a keep-awake request (each moves a word, a record or the flag toward off):
#   a disarmed console's frame says held, not idle                      -> 16e
#   main() builds the watch with keep-awake off whatever the flag says  -> 16e, 16f, 16g
#   Windows said to be a system with no keep-awake                      -> 16e, 16f
#   the startup line without "or a run is in progress"                  -> 16f
#   the startup line without what the lid and the power button still do -> 16f
#   the power button left out of the startup line                       -> 16f
#   no host_power record at the start                                   -> 16g
#   a key the contract does not have in the power block and its record  -> 16g
#   host_awake "off" written at start with keep-awake on                -> 16g
AW = ConsoleState(prefix="asv_test_keepawake_on_")
aw_log = tempfile.TemporaryFile(mode="w+")
aw_port = free_port()
aw_proc = subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none", "--port", str(aw_port),
                            "--no-ais-service", "--state-dir", AW.dir, "--no-stream-predictions",
                            "--notices-source", "off"],
                           cwd=APP, stdout=aw_log, stderr=subprocess.STDOUT)
aw_frame = {"unreadable": "the console did not come up"}
try:
    for _ in range(160):
        try:
            aw_frame = json.loads(urllib.request.urlopen("http://127.0.0.1:%d/api/state" % aw_port, timeout=2)
                                  .read().decode("utf-8"))
            break
        except Exception as e:                   # noqa: BLE001 - judged below, as a failed check
            aw_frame = {"unreadable": "%s: %s" % (type(e).__name__, e)}
            time.sleep(0.25)
finally:
    aw_proc.terminate()
    try:
        aw_proc.wait(timeout=10)
    except Exception:                            # noqa: BLE001
        aw_proc.kill()
aw_log.seek(0)
aw_out = aw_log.read()
aw_log.close()
AW_WIN = os.name == "nt"
AW_BLK = aw_frame.get("host") if isinstance(aw_frame, dict) else None
AW_LINE = next((ln.strip() for ln in aw_out.splitlines() if "Keep-awake:" in ln), "")
try:
    _aw_dir = AW.path("logs")
    _aw_file = sorted(f for f in os.listdir(_aw_dir) if f.endswith(".jsonl"))[-1]
    with io.open(os.path.join(_aw_dir, _aw_file), encoding="utf-8") as _f:
        AW_RECS = [json.loads(ln) for ln in _f if ln.strip()]
except Exception as e:                           # noqa: BLE001 - judged below, as a failed check
    AW_RECS = [{"kind": "unreadable", "why": "%s: %s" % (type(e).__name__, e)}]
AW_POWER = [r for r in AW_RECS if r.get("kind") == "host_power"]
AW_AWAKE = [r for r in AW_RECS if r.get("kind") == "host_awake"]
POWER_KEYS = {"ac", "battery_pct", "charging", "saver", "left_s", "no_battery", "why"}


def _aw_line_ok():
    """The startup line agrees with the frame: what it says the lid and the power button still do is what sleeps_on
    lists (Windows), or it says keep-awake is not available (any other system)."""
    if not AW_WIN:
        return AW_LINE == "Keep-awake: not available on this system - its own sleep settings apply"
    on = AW_BLK.get("sleeps_on") if isinstance(AW_BLK, dict) else "no block"
    if not AW_LINE.startswith("Keep-awake: this PC is held awake while she is armed or a run is in progress"):
        return False
    if on is None:
        return "What the lid and the power button do could not be read" in AW_LINE
    low = AW_LINE.lower()
    return isinstance(on, list) and ("closing the lid still" in low) == ("lid" in on) \
        and ("pressing the power button still" in low) == ("power button" in on)


check("16e. WITHOUT --no-keep-awake - the path the operator runs - a console that is not armed says awake \"idle\" "
      "(\"unavailable\" on a system that is not Windows), the display not held: not \"off\", and not \"held\"",
      lambda: isinstance(AW_BLK, dict) and set(AW_BLK) == HOST_KEYS
      and AW_BLK.get("awake") == ("idle" if AW_WIN else "unavailable") and AW_BLK.get("display") is False,
      lambda: json.dumps(AW_BLK if AW_BLK is not None else aw_frame)[:300])
check("16f. ... and its startup line says this PC is held awake while she is armed or a run is in progress, and names "
      "what the lid and the power button still do as the frame's sleeps_on lists them (or that keep-awake is not "
      "available on this system)",
      _aw_line_ok,
      lambda: "%r; sleeps_on %s" % (AW_LINE[:200], json.dumps(AW_BLK.get("sleeps_on") if isinstance(AW_BLK, dict)
                                                              else None)))
check("16g. ... and its session log: a host_power with why \"start\" first, with the contract's fields (none on a system "
      "that is not Windows) - and NO host_awake record of any kind: never armed, it asked Windows for nothing",
      lambda: any(r.get("kind") == "session_start" for r in AW_RECS) and not AW_AWAKE
      and (bool(AW_POWER) and AW_POWER[0].get("why") == "start"
           and set(AW_POWER[0]) - {"t", "iso", "kind"} == POWER_KEYS if AW_WIN else not AW_POWER),
      lambda: "host_power %s; host_awake %s; %d records" % (json.dumps(AW_POWER[:1])[:200],
                                                            json.dumps(AW_AWAKE)[:160], len(AW_RECS)))

# --- the SECOND HTTP surface: ais_service.py ------------------------------- #
# It is a separate process on its own port with its own handler, so the console's checks say
# nothing about it. Same contract as the console's GET side - a void handler that must commit
# its own response - but a much smaller surface: GET only, two routes, an unconditional 404
# fall-through. Driven with --source nmea at a dead port so nothing here touches the network.
AIS_SRC = os.path.join(APP, "ais_service.py")
ais_source = io.open(AIS_SRC, encoding="utf-8").read()
ais_tree = ast.parse(ais_source)
AIS_FNS = [n for n in ast.walk(ais_tree) if isinstance(n, ast.FunctionDef)]
AIS_GET = next((n for n in AIS_FNS if n.name == "do_GET"), None)
AIS_VERBS = sorted({n.name for n in AIS_FNS if n.name.startswith("do_")})

check("17. the AIS service's do_GET commits a response on EVERY path",
      lambda: must_send(AIS_GET.body),
      lambda: "lines %d-%d" % (AIS_GET.lineno, AIS_GET.end_lineno))

# No if/else chain here - it is `if path == ...: send; return` and then a bare send. That
# last statement IS the fall-through, so it must be an unconditional send, not another if.
check("18. ... and its last statement is an UNCONDITIONAL send, so an unknown path 404s",
      lambda: isinstance(AIS_GET.body[-1], ast.Expr) and is_send_call(AIS_GET.body[-1].value),
      lambda: "GET-only service; verbs implemented: %s" % ", ".join(AIS_VERBS))

ais_port, dead_port = free_port(), free_port()
aislog = tempfile.TemporaryFile(mode="w+")
ais_proc = subprocess.Popen([sys.executable, "ais_service.py", "--source", "nmea",
                             "--nmea-host", "127.0.0.1", "--nmea-port", str(dead_port),
                             "--port", str(ais_port)],
                            cwd=APP, stdout=aislog, stderr=subprocess.STDOUT)
ais_dead, verb_codes = [], {}
try:
    for _ in range(60):
        if getp(ais_port, "/health", timeout=2)[0] == 200:
            break
        time.sleep(0.25)

    # Malformed queries are the point: every one of these must be answered, not thrown on.
    AIS_PATHS = ["/health", "/vessels",
                 "/vessels?bbox=-80.3,42.0,-79.9,42.3",
                 "/vessels?bbox=broken", "/vessels?bbox=1,2,3", "/vessels?bbox=1,2,3,4,5",
                 "/vessels?bbox=nan,nan,nan,nan", "/vessels?bbox=1e400,2,3,4",
                 "/vessels?max=notanumber", "/vessels?max=-5", "/vessels?max=99999",
                 "/vessels?", "/vessels?novalue", "/vessels?=x",
                 "/nope", "/", "/health/extra"]
    for p in AIS_PATHS:
        code, _n = getp(ais_port, p, timeout=10)
        if code is None or code == "TIMEOUT":
            ais_dead.append(p)

    # Both spellings of the bbox must at least be ANSWERED; whether the encoded one is
    # actually decoded is check 20, which cannot be tested from out here (see below).
    tiny = "0.0,0.0,0.0001,0.0001"
    for spelling in (tiny, tiny.replace(",", "%2C")):
        if getp(ais_port, "/vessels?bbox=" + spelling, timeout=10)[0] != 200:
            ais_dead.append("bbox=" + spelling)

    for m in ("POST", "PUT", "DELETE"):
        try:
            c = http.client.HTTPConnection("127.0.0.1", ais_port, timeout=8)
            c.request(m, "/vessels")
            verb_codes[m] = c.getresponse().status
            c.close()
        except Exception as e:
            verb_codes[m] = "no response: %s" % e
finally:
    ais_proc.terminate()
    try:
        ais_proc.wait(timeout=10)
    except Exception:
        ais_proc.kill()

check("19. the AIS service answered every route, malformed queries included",
      lambda: not ais_dead,
      lambda: ("no response from: %s" % ", ".join(ais_dead)) if ais_dead
      else "%d routes incl. nan / inf / bad arity / missing values" % len(AIS_PATHS))

# THE FINDING THIS AUDIT PRODUCED, tested at the parser rather than over the wire.
# Percent-encoded commas are a legal way to write the bbox. The query parser never decoded
# them, so the box was silently dropped and the caller got the WHOLE registry instead -
# asking for a box and getting everything is the wrong way to fail.
#
# WHY NOT END-TO-END: with no AIS source the registry is EMPTY, so a dropped bbox and an
# honored one both return zero vessels and the responses are byte-identical. The first
# version of this check compared those two responses and PASSED with the fix reverted -
# measured, not guessed. A test that cannot distinguish the bug from the fix is worse than
# none, so this runs the real parsing code on both spellings instead.
parse_src = textwrap.dedent("\n".join(
    ais_source.splitlines()[AIS_GET.lineno:AIS_GET.lineno + 12]).split("if path ==")[0])


def parse_query(path):
    ns = {"self": type("FakeRequest", (), {"path": path})(), "urllib": urllib}
    exec(parse_src, ns)
    return ns.get("q", {})


check("20. a PERCENT-ENCODED bbox is DECODED, not silently dropped",
      lambda: parse_query("/vessels?bbox=1%2C2%2C3%2C4").get("bbox") == "1,2,3,4"
      and parse_query("/vessels?bbox=1,2,3,4").get("bbox") == "1,2,3,4",
      lambda: "encoded -> %r, plain -> %r"
      % (parse_query("/vessels?bbox=1%2C2%2C3%2C4").get("bbox"),
         parse_query("/vessels?bbox=1,2,3,4").get("bbox")))

check("21. an unimplemented verb is REFUSED, not left hanging",
      lambda: all(isinstance(v, int) for v in verb_codes.values()),
      lambda: ", ".join("%s=%s" % kv for kv in sorted(verb_codes.items())))

aislog.seek(0)
ais_out = aislog.read()
aislog.close()
ais_tb = [ln.strip() for ln in ais_out.splitlines()
          if "Traceback" in ln or "Exception occurred" in ln]
check("22. the AIS service logged NO exception either",
      lambda: not ais_tb,
      lambda: ("%d line(s), first: %s" % (len(ais_tb), ais_tb[0][:90])) if ais_tb
      else "a second process, so the console's log says nothing about this one")

check("23. the page's ES modules are served",
      lambda: js_code == 200 and js_len > 500,
      lambda: "geodesy.js -> %s, %s bytes" % (js_code, js_len))

# A module script is REFUSED by the browser on a wrong content type, and that failure shows
# up as a BLANK CONSOLE rather than a 404 - so the type is part of the contract, not a detail.
check("24. ... with a JavaScript content type, or the browser refuses the module",
      lambda: "javascript" in js_ctype,
      lambda: "Content-Type: %s" % js_ctype)

check("25. every traversal and near-miss spelling is refused, none reaches disk",
      lambda: all(c == 404 for c in js_refused.values()),
      lambda: ", ".join("%s->%s" % (k or "(empty)", v)
                        for k, v in js_refused.items() if v != 404)
              or "all %d spellings refused with 404" % len(js_refused))

# ... and the guard has the SAME SHAPE as the log one, so a reader who has understood
# safe_log_path has understood this too. Source-shape, because the live checks above can see
# THAT it refused but not WHY - a route that 404s because the file is missing would pass them.
check("26. safe_js_path refuses on the basename identity, like safe_log_path",
      lambda: "safe_js_path" in FNS
      and "basename" in ast.dump(FNS["safe_js_path"])
      and "_JS_NAME_RE" in ast.dump(FNS["safe_js_path"]),
      "os.path.basename(name) != name rejects every traversal spelling at once")

print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails
      else ("\nall checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
