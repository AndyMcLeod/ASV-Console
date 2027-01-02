"""tests/run_link_control.py - the five remaining unguarded routes: transit, pause,
reset, disconnect, connect.

WHY THIS EXISTS. The estop_chain audit measured the net: 20 of 33 API routes had no
behavioral test, because every suite before it was written the day something broke. This
suite covers the five Andy asked for next, chosen for consequence: transit is a whole
BEHAVIOR (the TRAN button) with route validation in front of it; pause is the difference
between holding a survey and losing it; reset is the sim's power-cycle and MUST refuse on
a real boat; and connect/disconnect is the link lifecycle everything else stands on.

    python tests/run_link_control.py    # exit 0 = pass, 1 = fail   (stdlib only)

One REAL console, one arc, in mission order rather than one boot per route (a boot is the
expensive part, and the routes genuinely interleave): a transit gets the boat under way ->
pause holds it mid-leg -> resume proves pause was not stop -> reset wipes to a fresh boot
-> disconnect kills the link -> a REAL (dead) link proves the honest refusals -> a sim
reconnect brings everything back.

WHAT EACH ROUTE'S CONTRACT ACTUALLY IS (read from the code, asserted here):
  * transit  - arm-gated like every behavior; the route is SANITIZED before the link
               sees it (the Engine never forwards an unvetted route); it runs with
               behavior="transit" and station-keeps at the end (run_completion "loiter").
  * pause    - holds the NEXT WAYPOINT: SOG to a standstill, run "paused", and the plan
               and wp_index PRESERVED, so start() resumes the same leg. PAUSE IS NOT STOP,
               and the waypoint index across the pair is what proves it.
  * reset    - SIM ONLY, and the refusal must say so honestly on a real link. In sim it
               is the power-cycle contract: fresh boat at the vessel's spawn, energy
               FULL, SAFE/idle, no plan, home dropped then RE-ARMED on the next fix, and
               a NEW boot_id - that identity change is what tells the browser to drop the
               previous trail, so losing it would splice two lives into one track.
  * disconnect - the link goes away and every command refuses "not connected"; armed
               drops. No zombie: a dead link that still accepts commands is the bug.
  * connect  - a fresh link ALWAYS comes up SAFE (armed/estop/plan cleared) with a new
               boot_id; sim telemetry resumes. A real link to a dead host is honest about
               reachability and refuses commands with the Phase-0 message, not a hang.

WHY WP1 IS CLOSE AND THE SPEED HIGH: the pause checks want wp_index >= 1 first, because
"resume did not restart the route" asserted at wp_index 0 proves nothing - a restart-from-
zero looks identical. The first leg is ~250 m at 14 kn with a 30 m approach radius, so the
boat rolls onto leg 1 inside a minute and the preserved index is a real number.

PROVEN BY MUTATION - nine mutations RUN, 9/9 caught (not planned numbers - these are the recorded
results; the runner scores a missing anchor as SKIP and a crash as its own outcome):
  * SimVcu.pause loses its halt                      -> caught by 6
  * THE SEAM CUT: Engine.pause never calls link.pause() -> caught by 6 AND 11 - the
    second catch was not designed: the REAL link's honest Phase-0 refusal travels through
    the same seam (link.pause() is what reaches RealVcu._blocked), so one cut loses two
    contracts and both checks see it.
  * THE RESTART BUG: SimVcu.start resets _wp_index   -> caught by 7 (the close first leg
    earned this - at wp_index 0 the restart would have been invisible)
  * transit forwards the route UNVETTED              -> caught by 3, 3b
  * _run_route loses its arm gate                    -> caught by 2, 3b
  * reset loses its simulator-only refusal           -> caught by 12
  * connect stops issuing a new boot identity        -> caught by 9, 13
  * THE ZOMBIE LINK: disconnect leaves _link set     -> caught by 10
  * connect stops forcing a fresh link SAFE          -> caught by 9 (reset's internal
    reconnect carries the running boat's armed state across) and 13

PROVEN BY MUTATION for 15-15f (the frame race, found fixing review #8) - 8 mutations RUN in a scratch clone
against this file trimmed to its in-process part, 8/8 caught, each by the check written for it:
  * the stale-frame check removed from Engine._run      -> caught by 15, 15b, 15c, 15d, 15e, 15f
  * the generation read AFTER the tick, not before      -> caught by 15, 15b, 15c, 15d, 15e, 15f
  * Stop / Pause / Start / E-STOP / disarm / _run_route not marking the command
                                          -> caught by 15 / 15b / 15c / 15d / 15e / 15f

PROVEN BY MUTATION for 7c, 15g and 15h (review #23, WHICH COMMANDED MOTION the page's clock is timing) - 4 mutations RUN in a
scratch clone, 4/4 caught:
  * run_seq never moves on a command                     -> caught by 15g
  * a resume counts as a new motion                      -> caught by 7c, 15g, 15h
  * a re-approach counts as a new motion                 -> caught by 15h
  * the state stops publishing run_seq                   -> caught by 7c

PROVEN BY MUTATION for 3c and 16 (review #9, the route waypoint limit) - 4 mutations RUN in a scratch clone, 4/4 caught:
  * the route cut short again with no refusal            -> caught by 3c
  * the limit back to 1000                               -> caught by 3c (it must fit the largest plan logged)
  * the saved plan's bound removed                       -> caught by 16
  * the state stops publishing the limit                 -> caught by 3c

PROVEN BY MUTATION for 17-17g (review #12, the telemetry loop survives its own faults) - 15 mutations RUN in a scratch clone
against this file trimmed to its setup and 17-17g, 15/15 caught (recorded results):
  * Engine._run with no handler again                     -> caught by 17, 17b, 17c, 17d, 17e, 17f, 17g
  * a fault not pushed to the page                        -> caught by 17
  * a fault in the state snapshot itself ends the loop    -> caught by 17d, 17e
  * the fault taken down on the first clean tick          -> caught by 17b, 17c, 17d
  * a fault does not restart the run of clean ticks       -> caught by 17c, 17d
  * a fault never taken down                              -> caught by 17b, 17c, 17d, 17e, 17g
  * printed per message rather than per raising line      -> caught by 17e
  * the state keeps the first message, not the latest     -> caught by 17e
  * every fault a new episode (count and since reset)     -> caught by 17, 17c, 17e, 17g
  * the state does not carry loop_fault                   -> caught by 17, 17d
  * a new link keeps the old link's fault                 -> caught by 17f
  * streaming always true                                 -> caught by 17f
  * printed on every fault                                -> caught by 17, 17e
  * the fault report unguarded (a closed stderr raises)   -> caught by 17g
  * the recovery report unguarded                         -> caught by 17g

PROVEN BY MUTATION for 21-21e (2026-11-10, the energy override that failed live: every new link dropped it while the console went on
showing it ON) - 5 mutations RUN, each on a scratch copy of the app with this suite run there, 5/5 caught:
  * connect() does not tell the new link                  -> caught by 21, 21b, 21d
  * the link always told OFF                              -> caught by 21, 21b, 21d
  * Reset's note silent about the override                -> caught by 21d
  * the hours and miles derived before the liters forced  -> caught by 21e
  * the click no longer tells the link in hand            -> caught by 21d

22e-22g PROVEN BY MUTATION, 2026-12-06 (a port change CLEARS a manual water level and its reply says which - Andy, asked
2026-12-05: "Clear it"; the page's note of it is tests/port_slew.js 17f, the session log's record tests/data_routes.py
12w) - 6 mutations RUN, each on a sidecar copy of the app (ASV_APP) with this suite run there, 6/6 caught:
  * the override survives the port change again           -> caught by 22e
  * cleared, but the reply does not say which             -> caught by 22e
  * the reply names it but nothing is cleared             -> caught by 22e, 22g
  * cleared before the gate (a refused change drops it)   -> caught by 22e, 22f
  * cleared before the port is known (an unknown port)    -> caught by 22e, 22f
  * the reply carries water_cleared on every change       -> caught by 22g

17i2 PROVEN BY MUTATION, 2026-12-06 (connect() tells the simulator-only weather and water-density monitors which link
is up - Andy, asked 2026-12-05: "Stop it on a real link"; what each monitor then does is tests/reading_age.py 13-13g) -
3 mutations RUN the same way, 3/3 caught, each by 17i2:
  * connect() tells the weather monitor only
  * connect() tells the density monitor only
  * connect() tells them backwards (on for a real link)

PROVEN BY MUTATION, 2026-12-06 (the fixes of the b664da5 review's findings A-M, and of their own review; Andy,
2026-12-06: "Yes, fix them") - 14 mutations RUN against this suite, each one change in a scratch clone of the tree with
this suite run there as the hook runs it; 14 caught here, none by a throw alone:
  * no frame published with no link                                      -> 22h
  * the frame published before the clear                                 -> 22h
  * the reply carries no level                                           -> 22h
  * the reply's level read before the clear                              -> 22h
  * the reply's water_cleared by truthiness (0 m dropped)                -> 22h
  * every change clears (the port already in force too)                  -> 22i, 22j
  * the base compared by its id alone                                    -> 22j
  * an add's base taken after the registry is rewritten                  -> 22e, 22g, 22j
  * the route never forgets her position                                 -> 22h
  * forget keeps the position                                            -> 22h
  * forget keeps the reading                                             -> 22h
  * the Water m post publishes no frame                                  -> 22k
  * every change of base names a level cleared (0 when none)             -> 22g
  * the position forgotten on every port switch (the base unchanged too) -> 22i

PROVEN BY MUTATION, 2026-12-06 (the follow-ups the A-M fixes left; Andy, 2026-12-06: "Fix the follow-ups") - 4 mutations
RUN against this suite, each one change in a scratch clone of the tree with this suite run there as the hook runs it; 3
caught here, 1 more caught by another suite alone, none by a throw alone:
  * every fix is a real boat's, a simulator's too                  -> 22h
  * the route forgets nothing before the restart                   -> 22h
  * the first forget made on every switch (the base unchanged too) -> 22i
  * the second forget made on every switch (the base unchanged too) -> (another suite: reading_age.py 13n)

PROVEN BY MUTATION, 2026-12-06 (the planner follow-ups; Andy, 2026-12-06: "Fix the planner follow-ups") - 5 mutations
RUN against this suite, each one change in a scratch clone of the tree with this suite run there as the hook runs it; 5
caught here, none by a throw alone:
  * every ROC home with a point chased again (a still one's route, disc and coast dropped) -> 23
  * a still ROC home driven to the console's own home, not to her point            -> 23
  * a still ROC home said as 'home', not by her name                               -> 23
  * a still ROC whose GPS link is lost said as if live                             -> 23
  * a moving ROC home not chased (every ROC home driven as a still one)            -> 23

23b PROVEN BY MUTATION, 2026-12-07 (a still ROC that gets under way during the RTH is chased; the review session's
follow-ups, "Yes, send them") - 7 mutations RUN the same way, 7 caught here, none by a throw alone:
  * the run loop never takes up the chase                                          -> 23b
  * return_home forgets the still ROC                                              -> 23b
  * any ROC that moves is chased, not only the one the RTH was planned to          -> 23b
  * the chase taken up while she still lies still                                  -> 23b
  * the chase taken up with her point as its last target (the old route kept)      -> 23b
  * the chase taken up and not said                                                -> 23b
  * the still ROC forgotten at a Stop (a Start of that RTH not chased)             -> 23b

23c PROVEN BY MUTATION, 2026-12-11 (a chase a Stop or a Pause ended is taken up again by a Start; the outstanding
list's item 6, "Start step 3 of the plan") - 10 mutations RUN the same way, 10 caught here, none by a throw alone:
  * the chase not remembered when the run loop drops it                            -> 23c
  * the remembered chase never taken up again                                      -> 23c
  * any ROC home taken up again, not only the one being chased                     -> 23c
  * taken up again only if she is moving (one come to rest left to the old point) -> 23c
  * return_home keeps an old chase's memory                                        -> 23c
  * the take-up keeps the memory (taken up again on every frame)                   -> 23c
  * return_home records no chased ROC (a chase begun at the press forgotten)       -> 23c
  * the take-up records no chased ROC (a chase taken up later forgotten)           -> 23c
  * the chase taken up again and not said                                          -> 23c
  * the again note says MOVING of a ship lying still                               -> 23c

25-25c PROVEN BY MUTATION, 2026-12-14 (every live reading starts over where she is put down; the operator: "On all mission
area moves and mission resets can the realtime data be reset and timers restarted") - 4 mutations RUN against this
suite, each one change in a sidecar copy of the app (ASV_APP), 4 caught:
  * the water level not told of a new simulator                    -> 25, 25b
  * the monitors told the port's spawn, not where she was put down -> 25
  * the monitors told after her loop has started                   -> 25b
  * a real link told too                                           -> 25c

15c2, 15c3, 18b-18d PROVEN BY MUTATION, 2027-01-01 (a supervision stand-down's latch ends with the pause it is about:
a Start alone cleared it, so a Stop and a Reset left SUPERVISION LOST on every frame) - 7 mutations RUN against this
suite, each one change in a sidecar copy of the tree, 5 caught here:
  * THE CODE AS IT SHIPPED (a Start alone clears the latch)        -> 18b, 18c, 18d
  * the run leaving paused never ends the latch                    -> 15c3 (the suite then ends at 15g, whose
                                                                      pause-and-continue that latch refuses)
  * a run that is running again does not end it                    -> 15c3
  * pause() does not mark itself (_commanded dropped)              -> 15b, 15c2
  * the loop writes the vessel's own E-STOP behind run's setter    -> 18c
  * an E-STOP, or a disconnect, writes the run behind its setter   -> NOT HERE: the real loop's next frame, or
    connect()'s own write, mends it. tests/supervision_standdown.py 15c, 15e and 15k catch the two.
And run whole against the console as committed before this: 18d, 18c and 18b fail by name, nothing else, no crash.
The endings are each asked from a stand-down of their own and followed by no Start: on that code a stand-down
left standing refuses the next ordinary pause-and-continue, which is setup here and would end the suite.

Harness rules as estop_chain: every condition is a THUNK and a throw is a failed check;
the server's output goes to a temp file and the last check reads it.
"""

import http.client
import json
import math
import os
import socket
import subprocess
import sys
import tempfile
import time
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


# (ASV_APP: a sidecar copy of the app, for a console mutation run - 2026-11-16; without it, this tree)
APP = os.environ.get("ASV_APP") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)

fails = 0
ran = 0


def check(name, cond, detail=""):
    global fails, ran
    ran += 1
    try:
        ok = bool(cond()) if callable(cond) else bool(cond)
        if callable(detail):                         # lazy details may probe live state
            detail = detail()
    except Exception as e:
        ok = False
        detail = "threw %s: %s" % (type(e).__name__, e)
    print(("  ok   " if ok else "  FAIL ") + name + ("   [" + str(detail) + "]" if detail else ""))
    if not ok:
        fails += 1


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def api(port, path, body=None, timeout=8):
    """body=None -> GET. A COMMAND MUST PASS A BODY, {} at minimum: urllib sends a GET
    when data is None, the command routes only dispatch on POST, and a GET "pause" comes
    back as a perfectly healthy-looking response that commanded NOTHING. The first run of
    this suite did exactly that - check 6 watched a "paused" boat sail on at 13.8 kn."""
    url = "http://127.0.0.1:%d%s" % (port, path)
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data,
                                 headers={"Content-Type": "application/json"} if data else {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:              # the console answers 4xx with a JSON body
        return json.loads(e.read().decode())


def cmd(port, path, body=None):
    """POST a command - the body defaults to {} so a bodyless command can never quietly
    degrade to a GET."""
    return api(port, path, body if body is not None else {})


def state(port):
    return api(port, "/api/state")


def status(port):
    return api(port, "/api/state")["status"]


def dist_m(a, b):
    dlat = (a[0] - b[0]) * 111320.0
    dlon = (a[1] - b[1]) * 111320.0 * math.cos(math.radians(a[0]))
    return math.hypot(dlat, dlon)


def wait_for(port, pred, limit=60.0, every=0.5):
    """Poll the full state until pred(state) is truthy. Returns the last state either way
    - callers assert on it, so a timeout fails the CHECK, not the harness."""
    t0 = time.time()
    st = state(port)
    while time.time() - t0 < limit:
        st = state(port)
        try:
            if pred(st):
                return st
        except Exception:
            pass                                     # a half-built frame is not an answer
        time.sleep(every)
    return st


print("Run + link control — transit, pause, reset, disconnect, connect:")

port = free_port()
# ITS OWN STATE FOLDER (review #16): this console never reads or writes the operator's plan, settings
# or logs - no snapshot of mission.json, and no write-back of one when the suite ends.
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))
from console_state import ConsoleState  # noqa: E402
STATE = ConsoleState()

srvlog = tempfile.TemporaryFile(mode="w+")
proc = subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none",
                         "--port", str(port), "--no-ais-service", "--no-log", *STATE.args()],
                        cwd=APP, stdout=srvlog, stderr=subprocess.STDOUT)
try:
    up = False
    for _ in range(80):
        try:
            st0 = api(port, "/api/state", timeout=2).get("status") or {}
            if st0.get("speed_key") and st0.get("lat_deg") is not None:
                up = True
                break
        except Exception:
            pass
        time.sleep(0.5)
    check("1. a console comes up, with the link reporting", up)
    if not up:
        raise SystemExit(1)

    spawn0 = (st0["lat_deg"], st0["lon_deg"])        # the vessel's spawn - reset must return here
    vessel = api(port, "/api/vessel")["vessel"]
    boot0 = state(port).get("boot_id")

    # DETERMINISM: the sim's EnvMonitor pushes the boat with LIVE NDBC weather at the
    # spawn, so a paused boat drifts at the real wind's whim - check 6's standstill
    # (<= 0.15 kn) was seen failing at sog 0.16-0.18 purely because Lewes was blowing
    # that evening (2026-08-07), after passing for days in calmer air. A control suite
    # must not be hostage to the weather: run this console becalmed. The env override
    # itself is covered by env_water.py (disable RETURNS CALM is its check 5).
    cmd(port, "/api/env", {"enabled": False})

    # ---- TRANSIT ------------------------------------------------------------------- #
    # A dogleg with a SHORT first leg (see the module docstring for why), then two long
    # ones the run will never finish inside this suite - the subject is control, not
    # arrival. Offsets from spawn keep it vessel-agnostic.
    leg1 = {"lat": spawn0[0] + 0.0022, "lon": spawn0[1]}                  # ~245 m north
    leg2 = {"lat": spawn0[0] + 0.03,   "lon": spawn0[1] + 0.02}
    leg3 = {"lat": spawn0[0] + 0.05,   "lon": spawn0[1] + 0.04}
    route = [leg1, leg2, leg3]

    r = cmd(port, "/api/cmd/transit", {"route": route})
    check("2. a transit is REFUSED while disarmed - it is a behavior, so it is arm-gated",
          lambda: bool(r.get("error")) and "ARM" in r["error"].upper(),
          str(r.get("error"))[:60])

    # 3c. A ROUTE OVER THE CONSOLE'S WAYPOINT LIMIT IS REFUSED WHOLE, IN WORDS (review #9). It kept the
    # first 1000 waypoints and dropped the rest with a 200 - nine uploads in the session logs were cut
    # that way, the largest 6,435. Asked while still DISARMED so neither route can run: the one over the
    # limit must be stopped by the ROUTE check, and the one AT it must get past that check to the arm
    # gate - the pair is what shows the bound applied is the bound the state publishes.
    lim = state(port).get("route_max_wpts")
    mk = lambda n: [{"lat": spawn0[0] + i * 1e-6, "lon": spawn0[1]} for i in range(n)]
    r_over = cmd(port, "/api/cmd/transit", {"route": mk(lim + 1)}) if isinstance(lim, int) else {}
    r_at = cmd(port, "/api/cmd/transit", {"route": mk(lim)}) if isinstance(lim, int) else {}
    check("3c. a route over the console's waypoint limit is REFUSED WHOLE in words, and one AT it passes the "
          "route check - the limit the state publishes is the one applied, and it fits the largest plan logged",
          lambda: isinstance(lim, int) and lim >= 6435
          and ("%d waypoints" % (lim + 1)) in str(r_over.get("error"))
          and "refused whole" in str(r_over.get("error"))
          and "ARM" in str(r_at.get("error")).upper() and "waypoints" not in str(r_at.get("error")),
          lambda: "limit=%s; over: %s; at: %s" % (lim, str(r_over.get("error"))[:80], str(r_at.get("error"))[:40]))

    cmd(port, "/api/cmd/arm", {"on": True})
    r_bad = cmd(port, "/api/cmd/transit", {"route": [{"lat": "abc", "lon": 0}]})
    r_empty = cmd(port, "/api/cmd/transit", {"route": []})
    check("3. a malformed route is REFUSED before the link ever sees it",
          lambda: bool(r_bad.get("error")) and "lat/lon" in r_bad["error"]
          and bool(r_empty.get("error")) and "empty" in r_empty["error"],
          "%s / %s" % (str(r_bad.get("error"))[:38], str(r_empty.get("error"))[:28]))
    check("3b. ... and the refusals commanded nothing - the boat is still idle",
          lambda: state(port).get("run") == "idle",
          "run=%s" % state(port).get("run"))

    cmd(port, "/api/cmd/approach", {"m": 30})        # roll onto leg 1 without sailing 250 m to 2 m
    cmd(port, "/api/cmd/speed", {"speed": "high"})
    cmd(port, "/api/cmd/transit", {"route": route})
    st = wait_for(port, lambda s: (s["status"].get("sog_kn") or 0) > 1.0, limit=40)
    check("4. THE ACCEPTANCE: armed, the same route runs - behavior transit, 3 wpts, under way",
          lambda: st.get("behavior") == "transit" and st.get("run") == "running"
          and st.get("wp_total") == 3 and (st["status"].get("sog_kn") or 0) > 1.0
          and st.get("run_completion") == "loiter",
          "behavior=%s run=%s wpts=%s sog=%.1f end=%s"
          % (st.get("behavior"), st.get("run"), st.get("wp_total"),
             st["status"].get("sog_kn") or 0, st.get("run_completion")))
    seq_transit = st.get("run_seq")               # which commanded motion this is (review #23, checked at 7c)

    # ---- PAUSE --------------------------------------------------------------------- #
    st = wait_for(port, lambda s: (s.get("wp_index") or 0) >= 1, limit=120)
    idx_before = st.get("wp_index")
    check("5. the boat rolls onto leg 1 first - so the preserved index below is a real number",
          lambda: (idx_before or 0) >= 1, "wp_index=%s" % idx_before)

    cmd(port, "/api/cmd/pause")
    # `is None`, NOT `or`: a becalmed boat reads sog_kn 0.0, and `0.0 or 1` is 1 -
    # the old guard could not tell a PERFECT standstill from a missing field (the
    # lsGet lesson, server-side). Live weather hid it: sog never used to reach 0.
    sog_of = lambda s: (lambda v: 999.0 if v is None else v)(s["status"].get("sog_kn"))
    st = wait_for(port, lambda s: sog_of(s) <= 0.15, limit=20)
    check("6. PAUSE holds the boat: speed over ground falls to a standstill",
          lambda: sog_of(st) <= 0.15 and st.get("run") == "paused"
          and st["status"].get("paused") is True,
          "sog=%.2f run=%s link paused=%s"
          % (sog_of(st), st.get("run"), st["status"].get("paused")))
    check("6b. ... and PAUSE IS NOT STOP: the plan and the waypoint index survive it",
          lambda: state(port).get("wp_index") == idx_before
          and state(port).get("plan_uploaded") is True and state(port).get("wp_total") == 3,
          "wp_index=%s (held %s)" % (state(port).get("wp_index"), idx_before))

    pos_paused = (status(port)["lat_deg"], status(port)["lon_deg"])
    cmd(port, "/api/cmd/start")
    st = wait_for(port, lambda s: (s["status"].get("sog_kn") or 0) > 1.0, limit=40)
    check("7. START resumes the SAME leg - the index is not reset, the route not restarted",
          lambda: st.get("run") == "running" and (st.get("wp_index") or 0) >= idx_before
          and (st["status"].get("sog_kn") or 0) > 1.0,
          "run=%s wp_index=%s sog=%.1f" % (st.get("run"), st.get("wp_index"),
                                           st["status"].get("sog_kn") or 0))
    check("7c. ... and the console still calls it the SAME commanded motion - run_seq is published and did not "
          "move across the pause (review #23: the page's elapsed clock keys on it)",
          lambda: st.get("run_seq") is not None and st.get("run_seq") == seq_transit,
          "run_seq %s at the transit, %s after the resume" % (seq_transit, st.get("run_seq")))
    check("7b. ... from where it paused, not from anywhere else",
          lambda: dist_m(pos_paused, (status(port)["lat_deg"], status(port)["lon_deg"])) < 200,
          lambda: "%.0f m from the pause point" %
                  dist_m(pos_paused, (status(port)["lat_deg"], status(port)["lon_deg"])))

    # ---- RESET (sim) --------------------------------------------------------------- #
    # Let the resumed transit put REAL distance behind it first: check 9's "back at
    # spawn" tolerance is 150 m, so a boat only 250 m out would make that assertion
    # nearly vacuous. Half a kilometer is unambiguous either side.
    fuel_cap = None
    if vessel.get("power", {}).get("type") == "fuel":
        fuel_cap = float(vessel["power"]["fuel"]["capacity_l"])
    st = wait_for(port, lambda s: dist_m((s["status"]["lat_deg"], s["status"]["lon_deg"]),
                                         spawn0) > 500, limit=150)
    pos_before = (st["status"]["lat_deg"], st["status"]["lon_deg"])
    check("8. (arrange) the boat is genuinely away from spawn before the reset",
          lambda: dist_m(pos_before, spawn0) > 500,
          lambda: "%.0f m out" % dist_m(pos_before, spawn0))

    cmd(port, "/api/cmd/reset")
    # WAIT FOR THE NEW BOAT'S FIRST FRAME, not for "a position": the state keeps the OLD
    # link's last telemetry until the fresh SimVcu ticks, so sampling straight after the
    # POST reads the DEAD boat's position and fuel - this suite's first run did, and
    # reported the reset boat 248 m off spawn with 249.9 L aboard. Both numbers belonged
    # to the boat that no longer existed.
    st = wait_for(port, lambda s: s.get("boot_id") != boot0
                  and (s["status"] or {}).get("lat_deg") is not None
                  and dist_m((s["status"]["lat_deg"], s["status"]["lon_deg"]), spawn0) < 150,
                  limit=30)
    check("9. RESET is the power-cycle: back at spawn, SAFE, idle, no plan, and a NEW boot_id",
          lambda: dist_m((st["status"]["lat_deg"], st["status"]["lon_deg"]), spawn0) < 150
          and st.get("armed") is False and st.get("run") == "idle"
          and st.get("plan_uploaded") is False
          and st.get("boot_id") and st.get("boot_id") != boot0,
          "%.0f m from spawn, armed=%s run=%s plan=%s boot changed=%s"
          % (dist_m((st["status"]["lat_deg"], st["status"]["lon_deg"]), spawn0),
             st.get("armed"), st.get("run"), st.get("plan_uploaded"),
             st.get("boot_id") != boot0))
    check("9b. ... energy is FULL again - the run above burned it, the power-cycle refills it",
          lambda: fuel_cap is None or (st["status"].get("fuel_l") or 0) >= fuel_cap - 0.05,
          "fuel=%s / %s L" % (st["status"].get("fuel_l"), fuel_cap))
    st = wait_for(port, lambda s: s.get("home") is not None, limit=20)
    check("9c. ... home was dropped and RE-ARMS on the next fix, at the new position",
          lambda: st.get("home") is not None
          and dist_m((st["home"]["lat"], st["home"]["lon"]), spawn0) < 150,
          lambda: "home=%s" % (json.dumps(st.get("home")),))

    # ⚠⚠ 9d. A HOME THAT WAS A ROC DOES NOT OUTLIVE THE ROC (2026-09-23). The Engine cleared
    # `home_source` when the selected ROC went away and KEPT `home`, so a Mothership selected as
    # home in roc_config.json left its last position - 38.81 N off Delaware - standing as home
    # for the rest of the day, 500 km from where Andy was working at Erie. The first-fix seed
    # only fires while home is None, so nothing ever moved it, and RTH asked for a 420 x 375 km
    # ENC extraction before it would post. Driven the whole way through the real /api/roc.
    far = (38.8112, -75.1)
    added = api(port, "/api/roc", {"op": "add", "kind": "ship", "name": "Mothership-T",
                                   "lat": far[0], "lon": far[1]})
    rid = added.get("id")
    # A new ROC is STAGED, and "Only an ACTIVE (confirmed) ROC may be HOME" - so it is confirmed
    # first, exactly as the operator's card requires. The control clause of the check caught
    # this fixture arriving unconfirmed: home never followed, and "after clear_home the home is
    # at the boat" was a statement about a home that had never been anywhere else.
    api(port, "/api/roc", {"op": "confirm", "id": rid})
    api(port, "/api/roc", {"op": "select_home", "id": rid})
    st = wait_for(port, lambda s: s.get("home_source") == rid and s.get("home") is not None, limit=15)
    followed = (st.get("home_source") == rid and st.get("home") is not None
                and dist_m((st["home"]["lat"], st["home"]["lon"]), far) < 2000)
    api(port, "/api/roc", {"op": "clear_home"})
    st2 = wait_for(port, lambda s: s.get("home_source") is None and s.get("home") is not None
                                    and dist_m((s["home"]["lat"], s["home"]["lon"]), far) > 100000,
                   limit=15)
    check("9d. a home that WAS a ROC does not outlive the ROC - it re-arms at the present fix",
          # THE FIRST CLAUSE IS THE CONTROL: home really did follow the ship first, or the
          # clause after it is a statement about a home that was never anywhere else.
          lambda: followed and st2.get("home_source") is None and st2.get("home") is not None
                  and dist_m((st2["home"]["lat"], st2["home"]["lon"]), spawn0) < 150,
          lambda: "followed the ship: %s; after clear_home: home=%s src=%s (%.0f m from the boat)"
                  % (followed, json.dumps(st2.get("home")), st2.get("home_source"),
                     dist_m((st2["home"]["lat"], st2["home"]["lon"]), spawn0) if st2.get("home") else -1))
    api(port, "/api/roc", {"op": "remove", "id": rid})    # leave the registry as it was found

    # ---- DISCONNECT ---------------------------------------------------------------- #
    cmd(port, "/api/disconnect")
    r = cmd(port, "/api/cmd/pause")
    check("10. after DISCONNECT a command refuses 'not connected' - no zombie link",
          lambda: bool(r.get("error")) and "not connected" in r["error"],
          str(r.get("error"))[:50])
    check("10b. ... and the console reads disarmed with the link down",
          lambda: state(port).get("armed") is False,
          "armed=%s" % state(port).get("armed"))

    # ---- CONNECT (real, dead host) ------------------------------------------------- #
    # A REAL link to a port nobody listens on. connect() itself must succeed - an
    # unreachable boat is a state to report, not an exception - and then every command
    # refuses with the honest Phase-0 message rather than sending uncertain frames.
    dead = free_port()                               # bound then closed: nothing listens
    cmd(port, "/api/connect", {"mode": "real", "host": "127.0.0.1", "port": dead})
    st = state(port)
    r_pause = cmd(port, "/api/cmd/pause")
    check("11. a real link refuses commands HONESTLY - protocol pending, not a hang or a fake",
          lambda: st.get("mode") == "real" and bool(r_pause.get("error"))
          and "not yet reverse-engineered" in r_pause["error"],
          str(r_pause.get("error"))[:60])
    r_reset = cmd(port, "/api/cmd/reset")
    check("12. RESET refuses on a real boat, and says WHY - it cannot be teleported or refueled",
          lambda: bool(r_reset.get("error")) and "simulator-only" in r_reset["error"],
          str(r_reset.get("error"))[:60])

    # ---- CONNECT (sim again) ------------------------------------------------------- #
    boot_real = st.get("boot_id")
    cmd(port, "/api/connect", {"mode": "sim"})
    st = wait_for(port, lambda s: (s["status"] or {}).get("lat_deg") is not None
                  and (s["status"] or {}).get("speed_key"), limit=30)
    check("13. a sim reconnect comes up FRESH: telemetry flowing, SAFE, and a new identity",
          lambda: st.get("mode") == "sim" and st.get("armed") is False
          and st.get("estop") is False and st.get("plan_uploaded") is False
          and st["status"].get("lat_deg") is not None
          and st.get("boot_id") and st.get("boot_id") != boot_real,
          "mode=%s armed=%s boot changed=%s"
          % (st.get("mode"), st.get("armed"), st.get("boot_id") != boot_real))
    cmd(port, "/api/cmd/arm", {"on": True})
    st = wait_for(port, lambda s: s.get("armed") is True, limit=10)
    check("13b. ... and the fresh link takes commands again - the lifecycle is a circle",
          lambda: st.get("armed") is True, "armed=%s" % st.get("armed"))

    # ---- A PORT SWITCH, THEN A VESSEL SWITCH (Andy, 2026-11-11: "fix the port switch home next") ------------------ #
    # Both called connect() alone: the new boat came up at the new base and HOME, the launch grant and the old behavior
    # stayed where the old one left them - so a switch to a base far away kept home at the OLD base (the RTH refused,
    # nothing re-armed it: home is seeded only while empty). Each is now Reset's power-cycle (Engine.power_cycle).
    # This console's state folder is the suite's own, so the base it adds is written there and nowhere else.
    #
    # ⚠ 22e-22g. AND A PORT CHANGE CLEARS A MANUAL WATER LEVEL, SAYING WHICH (Andy, asked 2026-12-05: "Clear it"). The
    # number typed in the Water m box went with the console to the new base and was added to every charted depth there
    # in place of that water's own station. Set here while she is still armed from 13b, so the two changes that must
    # NOT clear it come first: one REFUSED (armed) and one MALFORMED - each returns before anything is touched.
    cmd(port, "/api/waterlevel", {"manual_offset": 1.25})
    w_set = state(port).get("water") or {}
    r_armed = cmd(port, "/api/ports", {"name": "Lab base", "lat": 10.0, "lon": 10.0})
    w_armed = state(port).get("water") or {}
    cmd(port, "/api/cmd/arm", {"on": False})
    st = wait_for(port, lambda s: s.get("armed") is False and s.get("home") is not None, limit=15)
    r_nowhere = cmd(port, "/api/ports", {"id": "no-such-port"})
    w_nowhere = state(port).get("water") or {}
    h0 = st.get("home") or {"lat": 0.0, "lon": 0.0}
    cmd(port, "/api/cmd/sethome", {"lat": h0["lat"] + 0.01, "lon": h0["lon"]})          # her home, set off the spawn
    cmd(port, "/api/cmd/berth", {"lat": h0["lat"], "lon": h0["lon"], "by": "test"})       # and a launch grant latched
    pre = state(port)
    NEW = (h0["lat"] + 1.5, h0["lon"] + 1.0)              # a base ~185 km away: past the 50 km a return is routed
    r_port = cmd(port, "/api/ports", {"name": "Lab base", "lat": NEW[0], "lon": NEW[1]})
    st = wait_for(port, lambda s: s.get("home") is not None and dist_m((s["home"]["lat"], s["home"]["lon"]), NEW) < 100,
                  limit=20)
    _hp = st.get("home") or {}
    _sp = st.get("status") or {}
    check("22b. A PORT SWITCH IS RESET'S POWER-CYCLE: she comes up at the new base and HOME with her (it stayed at the OLD "
          "base - only reset() cleared it), the launch grant dropped, the behavior a fresh boot's, and the note says so",
          lambda: r_port.get("ok") is True and pre.get("berth") is not None and pre.get("home") is not None
          and dist_m((pre["home"]["lat"], pre["home"]["lon"]), NEW) > 150000
          and dist_m((_hp["lat"], _hp["lon"]), NEW) < 100 and dist_m((_sp["lat_deg"], _sp["lon_deg"]), NEW) < 100
          and st.get("berth") is None and st.get("home_source") is None and st.get("behavior") == "survey"
          and "Base changed to Lab base" in (st.get("note") or "") and st.get("boot_id") != pre.get("boot_id"),
          lambda: "port %s | home before %s, after %s (%s m from the new base) | berth %s -> %s | behavior %s | note %r"
          % (r_port.get("ok", r_port.get("error")), pre.get("home"), _hp,
             None if not _hp else round(dist_m((_hp["lat"], _hp["lon"]), NEW)), pre.get("berth") is not None,
             st.get("berth"), st.get("behavior"), (st.get("note") or "")[:80]))
    w_after = st.get("water") or {}
    check("22e. A PORT CHANGE CLEARS A MANUAL WATER LEVEL AND SAYS WHICH: the override in force before it (1.25 m) is gone "
          "from the state after it, and the reply names the number dropped",
          lambda: w_set.get("source") == "manual" and w_set.get("offset_m") == 1.25
          and r_port.get("ok") is True and r_port.get("water_cleared") == 1.25
          and w_after.get("source") in ("station", "none") and "manual" not in (w_after.get("note") or ""),
          lambda: "before: source %s offset %s | reply water_cleared %r | after: source %s offset %s note %r"
          % (w_set.get("source"), w_set.get("offset_m"), r_port.get("water_cleared"), w_after.get("source"),
             w_after.get("offset_m"), (w_after.get("note") or "")[:50]))
    check("22f. ... and a change that did NOT go through clears nothing: refused while she was armed, and one naming no "
          "port the console has, the override stood as typed",
          lambda: "disarm" in (r_armed.get("error") or "") and "water_cleared" not in r_armed
          and w_armed.get("source") == "manual" and w_armed.get("offset_m") == 1.25
          and "unknown port" in (r_nowhere.get("error") or "") and "water_cleared" not in r_nowhere
          and w_nowhere.get("source") == "manual" and w_nowhere.get("offset_m") == 1.25,
          lambda: "armed: %r, water %s %s | unknown port: %r, water %s %s"
          % ((r_armed.get("error") or "")[:40], w_armed.get("source"), w_armed.get("offset_m"),
             (r_nowhere.get("error") or "")[:30], w_nowhere.get("source"), w_nowhere.get("offset_m")))
    # a vessel switch at that base: her home set off the spawn again, then a different hull
    cmd(port, "/api/cmd/sethome", {"lat": NEW[0] + 0.01, "lon": NEW[1]})
    cmd(port, "/api/cmd/berth", {"lat": NEW[0], "lon": NEW[1], "by": "test"})
    pre = state(port)
    other = next(v for v in ("zboat_1800hs", "drix08") if v != vessel.get("id"))
    r_ves = cmd(port, "/api/vessel", {"id": other})
    st = wait_for(port, lambda s: s.get("home") is not None and dist_m((s["home"]["lat"], s["home"]["lon"]), NEW) < 100,
                  limit=20)
    _hv = st.get("home") or {}
    check("22c. ... and so is a VESSEL switch: the new hull comes up at the base's spawn with home there, not where the "
          "old one's was set; the grant dropped; the note names the hull",
          lambda: r_ves.get("ok") is True and pre.get("berth") is not None
          and dist_m((pre["home"]["lat"], pre["home"]["lon"]), NEW) > 1000
          and dist_m((_hv["lat"], _hv["lon"]), NEW) < 100 and st.get("berth") is None
          and "Vessel switched to" in (st.get("note") or "") and st.get("boot_id") != pre.get("boot_id"),
          lambda: "vessel %s | home before %s, after %s | berth %s | note %r"
          % (r_ves.get("ok", r_ves.get("error")), pre.get("home"), _hv, st.get("berth"), (st.get("note") or "")[:80]))
    # 22g. With NO override in force the reply names none: `water_cleared` is the number dropped, not a flag that a
    # port changed (the page's note is built from it). A REAL change of base: the port the console started at, switched
    # back to by its id (the review of the 2026-12-06 fixes: this switched to the port already in force, which since
    # then is no change of base, so it held whatever the route did).
    w_pre_g = state(port).get("water") or {}
    _back = next((q["id"] for q in (r_port.get("ports") or []) if q["id"] != r_port.get("active")), None)
    r_again = cmd(port, "/api/ports", {"id": _back})
    check("22g. ... and a CHANGE OF BASE with no override in force names none: the reply carries no water_cleared at all",
          lambda: w_pre_g.get("source") != "manual" and _back is not None and r_again.get("ok") is True
          and r_again.get("active") == _back and _back != r_port.get("active") and "water_cleared" not in r_again,
          lambda: "before: %s | to %s from %s | reply: ok %s active %s water_cleared %r"
          % (w_pre_g.get("source"), _back, r_port.get("active"), r_again.get("ok", r_again.get("error")),
             r_again.get("active"), r_again.get("water_cleared", "absent")))

    # 22h-22j. WITH NO LINK UP EVERY TAB HEARS OF IT (the review of b664da5). A tab reads the level in force off a state
    # frame, and with no link nothing published one: the tab that changed the port went on showing and applying the
    # level just cleared, and no other tab heard. No link here is a real link to a dead host, then Disconnect - the
    # mode stays real, so the change does not power-cycle a simulator. The level is 0 m: an override all the same.
    cmd(port, "/api/connect", {"mode": "real", "host": "127.0.0.1", "port": free_port()})
    cmd(port, "/api/disconnect")
    st_nl = state(port)
    cmd(port, "/api/waterlevel", {"manual_offset": 0})
    w_nl = state(port).get("water") or {}

    def tide_note(timeout):
        """/api/tide's note: "waiting for a GPS fix" at once with no position, the network's answer with one."""
        try:
            return api(port, "/api/tide", timeout=timeout).get("note")
        except (socket.timeout, OSError, ValueError) as e:
            return "(no answer in %d s - it went to the network: %s)" % (timeout, type(e).__name__)

    tide_before = tide_note(40)                          # the position the simulator's fixes left: held
    r_same0 = cmd(port, "/api/ports", {"id": st_nl.get("port_id")})     # no change of base: nothing is forgotten
    tide_same0 = tide_note(40)
    _to = next((q["id"] for q in (r_again.get("ports") or []) if q["id"] != st_nl.get("port_id")), None)
    _frames, r_nl = [], {}
    _sse = http.client.HTTPConnection("127.0.0.1", port, timeout=4)
    try:
        _sse.request("GET", "/events")
        _rs = _sse.getresponse()
        _rs.readline()
        _rs.readline()                                   # the frame the stream opens with, and its blank line
        r_nl = cmd(port, "/api/ports", {"id": _to})
        _t0 = time.time()
        while not _frames and time.time() - _t0 < 3.0:
            _ln = _rs.readline()
            if not _ln:
                break
            _ln = _ln.decode("utf-8", "replace").rstrip("\r\n")
            if _ln.startswith("data: ") and '"type"' in _ln:
                _frames.append(json.loads(_ln[6:]))
    except (socket.timeout, OSError):
        pass
    finally:
        _sse.close()
    _fr = _frames[0] if _frames else {}
    tide_after = tide_note(40)
    _wn = lambda w: ((w or {}).get("source"), (w or {}).get("note"))      # noqa: E731
    WAIT = ("none", "waiting for a GPS fix")
    check("22h. WITH NO LINK UP A PORT CHANGE REACHES EVERY TAB AT ONCE: a frame follows it, at the new base with the "
          "manual level gone, and the reply names the level cleared - 0 m is one - and carries the level now in force: "
          "with the old base's position forgotten (the review of b664da5), chart datum, 'waiting for a GPS fix', and no "
          "tide chart for the old base",
          lambda: st_nl.get("streaming") is False and st_nl.get("mode") != "sim"
          and w_nl.get("source") == "manual" and w_nl.get("offset_m") == 0
          and r_nl.get("ok") is True and "water_cleared" in r_nl and r_nl["water_cleared"] == 0
          and _wn(r_nl.get("water")) == WAIT and _fr.get("port_id") == _to and _wn(_fr.get("water")) == WAIT
          and tide_before != "waiting for a GPS fix" and tide_after == "waiting for a GPS fix",
          lambda: "no link: mode %s streaming %s | before: %s %s, tide %r | reply: water_cleared %r, water %s | frames "
          "after: %d, port %s, water %s | tide after %r"
          % (st_nl.get("mode"), st_nl.get("streaming"), w_nl.get("source"), w_nl.get("offset_m"), tide_before,
             r_nl.get("water_cleared", "absent"), _wn(r_nl.get("water")), len(_frames), _fr.get("port_id"),
             _wn(_fr.get("water")), tide_after))
    cmd(port, "/api/waterlevel", {"manual_offset": 0.6})
    r_same = cmd(port, "/api/ports", {"id": _to})
    w_same = state(port).get("water") or {}
    check("22i. ... and a switch to the port already in force is no change of base: the level typed for that water "
          "stands, and the reply names none - and with no link the position held is not forgotten either (the tide "
          "chart still answers for it, where a forgotten one says 'waiting for a GPS fix')",
          lambda: r_same.get("ok") is True and r_same.get("active") == _to and "water_cleared" not in r_same
          and w_same.get("source") == "manual" and w_same.get("offset_m") == 0.6
          and r_same0.get("ok") is True and "water_cleared" not in r_same0
          and tide_before != "waiting for a GPS fix" and tide_same0 == tide_before,
          lambda: "reply: ok %s active %s water_cleared %r | after: %s %s | the same port with a position held: reply %s, "
          "tide %r -> %r" % (r_same.get("ok", r_same.get("error")), r_same.get("active"),
                             r_same.get("water_cleared", "absent"), w_same.get("source"), w_same.get("offset_m"),
                             r_same0.get("ok", r_same0.get("error")), tide_before, tide_same0))
    _p = next((q for q in (r_same.get("ports") or []) if q["id"] == _to), {"name": "", "lat": 0.0, "lon": 0.0})
    r_moved = cmd(port, "/api/ports", {"name": _p["name"], "lat": _p["lat"] + 0.01, "lon": _p["lon"]})
    w_moved = state(port).get("water") or {}
    check("22j. ... but that port saved again at another place is one: the level goes, and the reply names it",
          lambda: r_moved.get("ok") is True and r_moved.get("active") == _to and r_moved.get("water_cleared") == 0.6
          and w_moved.get("source") in ("station", "none"),
          lambda: "reply: ok %s active %s water_cleared %r | after: %s"
          % (r_moved.get("ok", r_moved.get("error")), r_moved.get("active"), r_moved.get("water_cleared", "absent"),
             w_moved.get("source")))

    # 22k. ... AND SO DOES A LEVEL TYPED OR EMPTIED IN THE WATER M BOX (the review of the 2026-12-06 fixes). A tab reads
    # the level in force off a state frame, and with no link up nothing published one: a level set in one tab was
    # applied to no other tab's depths. Still no link: a level set, then emptied, each followed by a frame saying it.
    def frame_after(body, limit=3.0):
        got, reply = [], {}
        c = http.client.HTTPConnection("127.0.0.1", port, timeout=4)
        try:
            c.request("GET", "/events")
            rs = c.getresponse()
            rs.readline()
            rs.readline()                                # the frame the stream opens with, and its blank line
            reply = cmd(port, "/api/waterlevel", body)
            t0 = time.time()
            while not got and time.time() - t0 < limit:
                ln = rs.readline()
                if not ln:
                    break
                ln = ln.decode("utf-8", "replace").rstrip("\r\n")
                if ln.startswith("data: ") and '"type"' in ln:
                    got.append(json.loads(ln[6:]))
        except (socket.timeout, OSError):
            pass
        finally:
            c.close()
        return reply, (got[0].get("water") or {}) if got else None

    st_k = state(port)
    r_kset, f_kset = frame_after({"manual_offset": 0.85})
    r_kclr, f_kclr = frame_after({"manual_offset": ""})
    check("22k. ... and with NO LINK UP a level typed in the Water m box reaches every tab at once, and so does emptying "
          "it: a frame follows each, the level set, then gone",
          lambda: st_k.get("streaming") is False and r_kset.get("ok") is True and r_kclr.get("ok") is True
          and f_kset is not None and f_kset.get("source") == "manual" and f_kset.get("offset_m") == 0.85
          and f_kclr is not None and f_kclr.get("source") in ("station", "none"),
          lambda: "no link: streaming %s | set: reply %s, frame %s | emptied: reply %s, frame %s"
          % (st_k.get("streaming"), r_kset.get("ok", r_kset.get("error")),
             f_kset and (f_kset.get("source"), f_kset.get("offset_m")), r_kclr.get("ok", r_kclr.get("error")),
             f_kclr and f_kclr.get("source")))

finally:
    try:
        proc.terminate()
        proc.wait(timeout=10)
    except Exception:
        proc.kill()

srvlog.seek(0)
server_out = srvlog.read()
srvlog.close()
# tracebacks and routes that raised - not every line that says "Error" (tests/lib/server_log.py, review #17)
from server_log import exception_lines  # noqa: E402
tb = exception_lines(server_out)
check("14. the console logged NO exception while serving those requests",
      not tb,
      ("%d line(s), first: %s" % (len(tb), tb[0][:90])) if tb
      else "an answered request can still kill its handler")

# ── 15-15f. A FRAME READ BEFORE A COMMAND IS NEVER APPLIED AFTER IT (found fixing review #8) ──
#
# Engine._run asks the link for its frame OUTSIDE the lock and applies it under the lock, so a
# command could land in between and be overwritten by a frame that described the boat before it:
# a Stop read "running" for 0.45 s and then "complete", never "stopped" - and for a holding boat
# that fed running + holding to the page's RTH chain, the re-approach gate and the moving-home
# chase. Nothing over HTTP puts a command in that window on demand, so this part is IN-PROCESS: a
# SimVcu whose tick() fires the command after computing its frame - exactly the interleaving the
# loop allows - with the run state sampled every 5 ms from the moment the command returns.
import importlib.util as _ilu

_spec = _ilu.spec_from_file_location("engine_under_test", os.path.join(APP, "asv_console.py"))
_C = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_C)


class _RacyVcu(_C.SimVcu):
    fire = None                       # a command to land between the frame's read and its use
    fired = False
    error = None

    def tick(self, dt):
        t = super().tick(dt)
        if _RacyVcu.fire is not None:
            f, _RacyVcu.fire = _RacyVcu.fire, None
            try:
                f()
            except Exception as e:    # a refused command is the fixture failing, not the race
                _RacyVcu.error = e
            _RacyVcu.fired = True
        return t


def _states_after(eng, command, secs=0.8):
    """Fire `command` from inside the link's tick; every run state seen once it has returned."""
    _RacyVcu.fired, _RacyVcu.error = False, None
    _RacyVcu.fire = command
    t0 = time.time()
    while not _RacyVcu.fired and time.time() - t0 < 3.0:
        time.sleep(0.001)
    seen, t1 = [], time.time()
    while time.time() - t1 < secs:
        r = eng.run
        if not seen or seen[-1] != r:
            seen.append(r)
        time.sleep(0.005)
    return seen + (["(command raised: %s)" % _RacyVcu.error] if _RacyVcu.error else [])


_C.SimVcu = _RacyVcu
# This Engine runs in-process, so it reads the plan through the imported module - which, unmoved, is the
# operator's own mission.json (review #16). The suite's state folder, the same as the console above.
_C.use_state_dir(STATE.dir)
E = _C.Engine()
try:
    E.connect("sim", "", _C.DEFAULT_VCU_PORT, "tcp")
    t0 = time.time()
    while (E.status or {}).get("lat_deg") is None and time.time() - t0 < 20:
        time.sleep(0.1)
    E.set_armed(True)
    far = ((E.status or {}).get("lat_deg", 0.0) + 0.003, (E.status or {}).get("lon_deg", 0.0))  # ~330 m

    def under_way():
        E.go_to(*far)
        t0 = time.time()
        while not (E.run == "running" and (E.status.get("sog_kn") or 0.0) > 0.5) and time.time() - t0 < 10:
            time.sleep(0.05)
        return E.run == "running"

    ok = under_way()
    seen = _states_after(E, E.stop)
    check("15. a Stop landing between the link's frame and its use reads STOPPED from then on - the frame "
          "from before it is dropped, not applied",
          lambda: ok and seen == ["stopped"], "under way=%s; run after the Stop: %s" % (ok, seen))
    ok = under_way()
    seen = _states_after(E, E.pause)
    check("15b. ... a Pause reads PAUSED", lambda: ok and seen == ["paused"],
          "under way=%s; run after the Pause: %s" % (ok, seen))
    seen = _states_after(E, E.start)
    check("15c. ... a Start from that pause reads RUNNING", lambda: seen == ["running"],
          "run after the Start: %s" % seen)
    # 15c2, 15c3. THE STAND-DOWN'S LATCH UNDER THE REAL LOOP (2027-01-01). The latch ends where the run stops being
    # paused (Engine.run's setter), so it rests on 15b's rule: a frame read before the stand-down, which still says
    # "running", is never applied after it. Applied, it would put the run back for one frame and end the latch with
    # it, and the next page to come back could resume her by itself. The loop then writes "paused" on every frame:
    # that keeps it. tests/supervision_standdown.py 15-15k drive each command without a loop, and 18b-18d below
    # ask the endings the code got wrong, each from a stand-down of its own.
    STOOD = "SUPERVISION LOST - the way is off and the plan is held."

    def held_of():
        return (E.supervisor_held, E.state().get("supervisor_held") is not None)

    seen = _states_after(E, lambda: E.pause(STOOD, supervisor_held=True))
    held_raced = held_of()
    check("15c2. A CONSOLE STAND-DOWN landing between the link's frame and its use keeps its latch: she reads PAUSED "
          "from then on, and the frames the loop applies after it leave SUPERVISION LOST standing",
          lambda: seen == ["paused"] and held_raced == (True, True),
          "run after the stand-down: %s; the latch, and on the frame: %s" % (seen, held_raced))
    seen = _states_after(E, lambda: E.start(release=True))
    held_released = held_of()
    check("15c3. ... and the operator's RELEASED START, landing in that window too, reads RUNNING and ends it: no "
          "frame from before it brings the pause or the stand-down back",
          lambda: seen == ["running"] and held_released == (False, False),
          "run after the released Start: %s; the latch, and on the frame: %s" % (seen, held_released))
    seen = _states_after(E, lambda: E.set_estop(True))
    check("15d. ... an E-STOP reads IDLE", lambda: seen == ["idle"], "run after the E-STOP: %s" % seen)
    E.set_estop(False)
    E.set_armed(True)
    ok = under_way()
    seen = _states_after(E, lambda: E.set_armed(False))
    check("15e. ... a disarm reads IDLE", lambda: ok and seen == ["idle"],
          "under way=%s; run after the disarm: %s" % (ok, seen))
    E.set_armed(True)
    E.stop()
    time.sleep(0.6)
    seen = _states_after(E, lambda: E.go_to(*far))
    check("15f. ... and a Go-To from rest reads RUNNING - not 'complete', which is what a frame from before "
          "it made of a run that had just started",
          lambda: seen == ["running"], "run after the Go-To: %s" % seen)

    # 15g-15h. WHICH COMMANDED MOTION THIS IS (review #23). Andy: "`runElapsed` spans back-to-back runs" - 3:48 across
    # two Go-Tos. The page cannot key its clock on `run`, which reads "running" through a second command, a resume and
    # a re-approach alike; it keys on this counter, so what the counter counts is the whole of the fix.
    E.stop()
    time.sleep(0.4)
    seq_idle = E.run_seq
    E.go_to(*far)
    seq_goto = E.run_seq
    E.pause()
    time.sleep(0.3)
    E.start()                                     # a RESUME: the same motion carrying on
    seq_resume = E.run_seq
    E.go_to(far[0] + 0.001, far[1])               # a second command with the first still under way
    seq_second = E.run_seq
    E._run_route(E._sanitize_route([{"lat": far[0], "lon": far[1]}]), E.behavior,
                 "re-approach", continuing=True)  # a leg of the motion in progress
    seq_reapproach = E.run_seq
    check("15g. a NEW commanded motion moves run_seq - a Go-To from rest, and a second one commanded while the first "
          "is still under way, which `run` cannot tell apart",
          lambda: seq_goto == seq_idle + 1 and seq_second == seq_goto + 1,
          "idle %s -> Go-To %s -> a second Go-To under way %s" % (seq_idle, seq_goto, seq_second))
    check("15h. ... and a RESUME and a RE-APPROACH do NOT move it: they are that motion still running, and a clock "
          "that restarted on them would be lying the other way",
          lambda: seq_resume == seq_goto and seq_reapproach == seq_second,
          "resume %s (was %s); re-approach %s (was %s)" % (seq_resume, seq_goto, seq_reapproach, seq_second))

    # 15i-15l. A RE-APPROACH ASKS ITS GATES UNDER THE LOCK (2026-11-16, the adversarial review of the page's end-of-plan
    # chain, measured on a throwaway console with a link's upload slowed as a real one's is: a re-approach that reached the
    # console while the chained Return-to-Home held the lock ran AFTER it - its leg back over the RTH's route, the far way
    # home lost). The run the page planned it on rides it (`run_seq`); a command that ran first, while it waited on the
    # lock, moved that, so it is refused there and never run. Driven here by holding the Engine's own lock while the run
    # number moves underneath a re-approach already past its own early gates and waiting on it - a check made BEFORE the
    # lock passes this. 15i is the control: nothing moved, and the same wait ends in the leg back, on the same run.
    E.stop()
    time.sleep(0.4)
    here = (E.status["lat_deg"], E.status["lon_deg"])

    def held():
        t0 = time.time()
        while not E.status.get("holding") and time.time() - t0 < 20:
            time.sleep(0.05)
        return bool(E.status.get("holding"))

    E.go_to(*here)
    import threading as _th

    def raced(bump, send_seq=True, between=None):
        ok_hold, out, seq = held(), {}, E.run_seq

        def go():
            try:
                E.reapproach([{"lat": here[0], "lon": here[1]}], None, seq if send_seq else None)
                out["ok"] = E.run_seq
            except Exception as e:
                out["err"] = str(e)
        undo = None
        E._lock.acquire()
        try:
            t = _th.Thread(target=go)
            t.start()
            time.sleep(0.3)                          # past reapproach()'s own gates, waiting on the lock
            waiting = t.is_alive()
            if bump:
                E.run_seq += 1                       # what any commanded motion does, under the lock
            if between:
                undo = between()
        finally:
            E._lock.release()
        t.join(10)
        if undo:
            undo()
        return ok_hold, waiting, out, seq

    def ended_hold():
        # what a route command that ran first does under the lock (_run_route): a new run, a new command generation (a
        # frame read before it is dropped), and the applied frame's `holding` taken down - and the link's own word after
        # it, not holding, until this case is over (or a telemetry tick could put it back before the waiting re-approach
        # takes the lock)
        E.run_seq += 1
        E._cmd_gen += 1
        E.status = dict(E.status, holding=False)
        real = E._link.tick
        E._link.tick = lambda dt: (lambda f: dict(f, holding=False) if f else f)(real(dt))
        return lambda: delattr(E._link, "tick")
    rc = raced(False)
    rb = raced(True)
    rn = raced(False, send_seq=False, between=ended_hold)
    rnc = raced(False, send_seq=False)
    check("15i. a re-approach that waited on the lock with nothing moving runs, on the run it was planned on",
          lambda: rc[0] and rc[1] and rc[2].get("ok") == rc[3],
          "holding %s, waited %s, %s (planned on run %s)" % rc)
    check("15j. ... and one whose run moved while it waited is REFUSED there - another command ran first, and the way back "
          "was for a motion she is no longer on",
          lambda: rb[0] and rb[1] and "commanded since" in (rb[2].get("err") or ""),
          "holding %s, waited %s, %s (planned on run %s)" % rb)
    # 15l. ... AND AN OLDER PAGE'S, WHICH CARRIES NO RUN NUMBER, IS REFUSED BY THE OTHER GATE (the second review of the
    # page's re-approach, 2026-11-16: no committed check killed the removal of the holding re-check, and with no run_seq it
    # is the only one). Her hold ended by the command that ran first while it waited: refused there, "not
    # station-keeping", never run over that command; the same wait with nothing moved, and no run number, runs.
    check("15l. ... and one with NO run number (an older page's) is refused there too once the command that ran first ended "
          "her hold - and runs when nothing moved",
          lambda: rn[0] and rn[1] and "not station-keeping" in (rn[2].get("err") or "")
                  and rnc[0] and rnc[1] and rnc[2].get("ok") == rnc[3],
          "ended: holding %s, waited %s, %s (run %s); control: holding %s, waited %s, %s (run %s)" % (rn + rnc))
    held()
    bad = []
    for v in ("4", 4.5, True, [4]):
        try:
            E.reapproach([{"lat": here[0], "lon": here[1]}], None, v)
            bad.append((v, "accepted"))
        except _C.VcuProtocolError as e:
            bad.append((v, "refused" if "run_seq must be" in str(e) else str(e)))
    check("15k. ... and a run number that is not an integer is refused in words, never run and never a server error",
          lambda: all(b[1] == "refused" for b in bad), "%s" % bad)

    # 16. ... AND THE SAVED PLAN MEETS THE SAME BOUND (review #9). An upload with no route sends the
    # saved plan's own waypoints, which never passed the route check. In-process, with the store
    # stubbed, so no plan file is written to make one this long.
    E.stop()
    time.sleep(0.4)
    real_load = _C.load_mission
    lim = _C.ROUTE_MAX_WPTS
    pts = lambda n: [{"lat": far[0] + i * 1e-6, "lon": far[1]} for i in range(n)]
    try:
        _C.load_mission = lambda: {"waypoints": pts(lim + 1)}
        try:
            E.upload()
            over_err = None
        except _C.VcuProtocolError as e:
            over_err = str(e)
        _C.load_mission = lambda: {"waypoints": pts(lim)}
        try:
            E.upload()
            at_err = None
        except _C.VcuProtocolError as e:
            at_err = str(e)
    finally:
        _C.load_mission = real_load
    check("16. an upload of a SAVED plan over the limit is refused whole in words, and one at the limit is taken",
          lambda: over_err is not None and ("saved plan has %d waypoints" % (lim + 1)) in over_err
          and at_err is None and E.wp_total == lim,
          "over: %s; at: %s, wp_total=%s" % ((over_err or "taken")[:60], at_err or "taken", E.wp_total))

    # ── 17-17f. THE TELEMETRY LOOP SURVIVES ITS OWN FAULTS, AND SAYS SO (review #12) ──
    # One exception anywhere in a tick ended Engine._run's thread: telemetry stopped, and the event stream's
    # keep-alive comments kept the page's link dot GREEN over readouts that no longer moved. In-process, with
    # the fault put into the tick through the home provider - the callable the loop asks for the ROC's arrival
    # point on every tick - and into the state snapshot itself. The page half is tests/frame_health.js.
    import io as _io
    import queue as _queue
    import re as _re

    _fault = {"mode": None, "n": 0}

    def _provider():
        _fault["n"] += 1
        mode = _fault["mode"]
        if mode == "always" or (mode == "alternate" and _fault["n"] % 2):
            raise ZeroDivisionError("a monitor fell over")
        if mode == "varying":
            raise ValueError("reading %d" % _fault["n"])
        return None

    def _until(pred, limit):
        t0 = time.time()
        while time.time() - t0 < limit:
            if pred():
                return time.time() - t0
            time.sleep(0.01)
        return None

    def _discard(q):
        while True:
            try:
                q.get_nowait()
            except _queue.Empty:
                return

    def _drain(q, secs):
        got, t0 = [], time.time()
        while time.time() - t0 < secs:
            try:
                got.append(json.loads(q.get(timeout=0.02)))
            except _queue.Empty:
                pass
        return got

    E.set_home_provider(_provider)
    q = E.subscribe()
    err, real_err = _io.StringIO(), sys.stderr
    raised = lambda: err.getvalue().count("the telemetry loop raised")
    sys.stderr = err                      # what the loop prints about its faults, for the length of 17
    try:
        _fault["mode"] = "always"
        time.sleep(0.5)                   # past any tick that asked for home before the fault went in
        _discard(q)
        s0 = E.status
        frames = _drain(q, 1.6)
        lf = dict(E.loop_fault or {})
        alive = E._thread is not None and E._thread.is_alive()
        frozen = E.status is s0
        told = [f for f in frames if (f.get("loop_fault") or {}).get("error") == "ZeroDivisionError: a monitor fell over"]
        check("17. a fault on every tick does not end the telemetry loop: it keeps publishing, and every frame carries "
              "the fault - error, a count and the time it began - printed once, not per tick",
              lambda: alive and lf.get("error") == "ZeroDivisionError: a monitor fell over" and lf.get("count", 0) >= 6
              and _re.match(r"^\d\d:\d\d:\d\d$", lf.get("since", "")) and len(told) >= 5 and len(told) == len(frames)
              and frozen and raised() == 1,
              "loop alive=%s; fault %s; %d of %d frames carry it; telemetry frozen under it=%s; printed %d time(s)"
              % (alive, lf, len(told), len(frames), frozen, raised()))

        _fault["mode"] = None
        cleared_after = _until(lambda: E.loop_fault is None, 6.0)
        check("17b. ... when the fault stops, telemetry is applied again and the fault is taken down after a run of 8 "
              "clean ticks (2 s) - not on the first one",
              lambda: cleared_after is not None and 1.5 <= cleared_after <= 5.0 and E.status is not s0
              and err.getvalue().count("runs clean again after") == 1,
              "cleared after %s s; telemetry applied again=%s; recovery printed %d time(s)"
              % (None if cleared_after is None else round(cleared_after, 2), E.status is not s0,
                 err.getvalue().count("runs clean again after")))

        _fault["mode"] = "alternate"
        first_up = _until(lambda: E.loop_fault is not None, 3.0)
        dropped, since0, t0 = 0, (E.loop_fault or {}).get("since"), time.time()
        while time.time() - t0 < 2.5:
            if E.loop_fault is None:
                dropped += 1
            time.sleep(0.01)
        lf = dict(E.loop_fault or {})
        _fault["mode"] = None
        cleared_alt = _until(lambda: E.loop_fault is None, 6.0)
        check("17c. a fault on every other tick is ONE fault that stays up and keeps counting from when it began - "
              "the clean ticks between do not take it down",
              lambda: first_up is not None and dropped == 0 and lf.get("count", 0) >= 4 and lf.get("since") == since0
              and cleared_alt is not None,
              "up after %s s; samples with no fault while it alternated: %d; fault %s; cleared after it stopped: %s"
              % (first_up and round(first_up, 2), dropped, lf, cleared_alt is not None))

        def _no_state():
            raise RuntimeError("the state cannot be built")
        E._autonomy_label = _no_state     # the snapshot itself - and so every frame - now raises
        _drain(q, 0.3)                    # past any frame built before it went in
        during = _drain(q, 1.2)
        alive = E._thread is not None and E._thread.is_alive()
        del E._autonomy_label
        after = _drain(q, 1.0)
        said = (after[-1].get("loop_fault") or {}).get("error", "") if after else ""
        cleared_state = _until(lambda: E.loop_fault is None, 6.0)
        check("17d. a fault in the state snapshot itself publishes nothing - there is no frame to say it in, which the "
              "page reads as TELEMETRY STALE - and still does not end the loop: frames resume, carrying the fault",
              lambda: not during and alive and len(after) >= 2 and said == "RuntimeError: the state cannot be built"
              and cleared_state is not None,
              "frames while the state raised: %d; loop alive=%s; frames after: %d saying '%s'; cleared: %s"
              % (len(during), alive, len(after), said, cleared_state is not None))

        before = raised()
        _fault["mode"] = "varying"
        msgs, t0 = set(), time.time()
        while time.time() - t0 < 1.6:
            m = (E.loop_fault or {}).get("error")
            if m:
                msgs.add(m)
            time.sleep(0.01)
        lf = dict(E.loop_fault or {})
        _fault["mode"] = None
        _until(lambda: E.loop_fault is None, 6.0)
        check("17e. a fault whose message changes every tick (it carries a value) is printed ONCE for its line, and the "
              "state follows the latest message",
              lambda: raised() - before == 1 and len(msgs) >= 3 and lf.get("count", 0) >= 4
              and all(_re.match(r"^ValueError: reading \d+$", m) for m in msgs),
              "printed %d time(s); %d distinct messages carried, e.g. %s; count %s"
              % (raised() - before, len(msgs), sorted(msgs)[:2], lf.get("count")))

        _fault["mode"] = "always"
        up = _until(lambda: E.loop_fault is not None, 3.0)
        _fault["mode"] = None
        E.connect("sim", "", _C.DEFAULT_VCU_PORT, "tcp")
        fresh_fault, streaming_on = E.loop_fault, E.state().get("streaming")
        E.disconnect()
        gone = E.state()
        check("17f. a fresh link starts with no fault from the last link's loop - and the state says whether frames are "
              "streaming (true on a link, false once it is gone), which is what the page's STALE is keyed to",
              lambda: up is not None and fresh_fault is None and streaming_on is True and gone.get("streaming") is False,
              "fault before the reconnect: %s; after it: %s; streaming on a link=%s, after disconnect=%s"
              % (up is not None, fresh_fault, streaming_on, gone.get("streaming")))

        class _ClosedHandle:
            """A console window that has gone: every write raises."""
            def write(self, *_a):
                raise OSError(22, "the console handle is closed")

            def flush(self):
                raise OSError(22, "the console handle is closed")

        E.connect("sim", "", _C.DEFAULT_VCU_PORT, "tcp")
        sys.stderr = _ClosedHandle()
        _fault["mode"] = "always"
        up = _until(lambda: (E.loop_fault or {}).get("count", 0) >= 3, 4.0)
        alive = E._thread is not None and E._thread.is_alive()
        _fault["mode"] = None
        cleared = _until(lambda: E.loop_fault is None, 6.0)
        time.sleep(0.75)                  # three more ticks, for a fault the clearing report itself raised
        back = E.loop_fault
        alive_after = E._thread is not None and E._thread.is_alive()
        sys.stderr = err
        E.disconnect()
        check("17g. a report that cannot be written - the console's own window gone - does not end the loop either: "
              "the fault is still carried, still comes down, and does not come straight back",
              lambda: up is not None and alive and cleared is not None and back is None and alive_after,
              "3 faults carried: %s; loop alive under them=%s; cleared: %s; a fault 0.75 s later: %s; alive=%s"
              % (up is not None, alive, cleared is not None, back, alive_after))
    finally:
        sys.stderr = real_err
        _fault["mode"] = None
        E.unsubscribe(q)

    # ── 17g2. THE TELEMETRY LOOP COUNTS ITS MINUTE'S LOAD (host_load, 2026-12-13) ── its ticks, how late, and each tick's
    # work, into the console's HostLoad - and a counter that raises on every tick is no loop_fault: the loop runs on.
    class _LoadRaises17:
        def __getattr__(self, name):
            raise RuntimeError("the load counter fell over")

    E.connect("sim", "", _C.DEFAULT_VCU_PORT, "tcp")
    _until(lambda: E.status.get("lat_deg") is not None, 10.0)
    _load17 = _C.LOAD
    _hl17 = _C.HostLoad(None, pc=lambda: None)
    _hl17.take()
    _C.LOAD = _hl17
    time.sleep(1.5)
    _take17 = _hl17.take()
    _C.LOAD = _LoadRaises17()
    _f17a = E.loop_fault
    time.sleep(1.0)
    _f17b = E.loop_fault
    _alive17 = E._thread is not None and E._thread.is_alive()
    # a link read that holds the loop 1.2 s once: the next tick's gap passes DT_MAX_S - clamped, and late
    _hl17b = _C.HostLoad(None, pc=lambda: None)
    _hl17b.take()
    _C.LOAD = _hl17b
    _link17 = E._link
    _real17 = _link17.tick
    _once17 = [True]

    def _slow17(dt):
        if _once17[0]:
            _once17[0] = False
            time.sleep(1.2)
        return _real17(dt)
    _link17.tick = _slow17
    time.sleep(2.5)
    _link17.tick = _real17
    _take17b = _hl17b.take()
    _C.LOAD = _load17
    E.disconnect()
    check("17g2. THE TELEMETRY LOOP COUNTS ITS MINUTE'S LOAD: about four ticks a second, each tick's work, the gaps about a "
          "period; and a load counter that raises on every tick is no loop_fault - the loop runs on",
          lambda: _take17["ticks"] >= 3 and _take17["work_ms_worst"] is not None and _take17["gap_ms_mean"] is not None
          and 150.0 <= _take17["gap_ms_mean"] <= 1000.0 and _f17a is None and _f17b is None and _alive17,
          "counted %s; loop_fault %r -> %r; loop alive %s" % (json.dumps(_take17), _f17a, _f17b, _alive17))
    check("17g3. ... and a tick held 1.2 s by the link's read is counted CLAMPED - its gap passed DT_MAX_S, simulated time "
          "lost - and late, the worst gap over 1.2 s",
          lambda: _take17b["clamped"] >= 1 and _take17b["late"] >= 1 and (_take17b["gap_ms_worst"] or 0) >= 1200.0,
          "counted %s" % json.dumps(_take17b))

    # ── 17h. LINK LOST STOPS THE VESSEL IT SAYS IS STOPPED, AND THE RESTORE SAYS WHERE SHE STANDS (the 2026-10-16
    #        review, finding 5) ──
    # The loss announced "ASV failsafe: motors to 0" and told the vessel nothing: the sim sailed on under a disarmed
    # console whose guard had stood down, and a restore re-greened the link with the stale "link error" note standing.
    E.connect("sim", "", _C.DEFAULT_VCU_PORT, "tcp")
    _until(lambda: E.status.get("lat_deg") is not None, 10.0)
    if not E.armed:
        E.set_armed(True)
    E.go_to(*far)
    under_way = _until(lambda: E.status.get("running") and (E.status.get("sog_kn") or 0) > 1.0, 10.0)
    link17 = E._link
    real_tick = link17.tick

    def _tick_fell_over(dt):
        raise RuntimeError("a frame that fell over")
    link17.tick = _tick_fell_over
    lost_after = _until(lambda: E.link == E.LINK_LOST, 10.0)
    at_loss = {"armed": E.armed, "run": E.run, "note": E.note or "", "sim_running": getattr(link17, "_running", None)}
    link17.tick = real_tick
    back_after = _until(lambda: E.link == E.LINK_OK, 10.0)
    _until(lambda: E.status.get("running") is False, 5.0)
    at_back = {"armed": E.armed, "run": E.run, "note": E.note or "", "running": E.status.get("running"), "sog": E.status.get("sog_kn")}
    check("17h. LINK LOST (12 frames that fell over, under way): the console disarms, the run reads stopped, the failsafe is "
          "said - and DONE: the sim is stopped; frames again: the link is OK, she stays DISARMED (arming is the operator's), "
          "she is not running, and the note says LINK RESTORED and what to do, not the fault",
          lambda: under_way is not None and lost_after is not None and at_loss["armed"] is False and at_loss["run"] == "stopped"
          and "failsafe" in at_loss["note"] and at_loss["sim_running"] is False
          and back_after is not None and at_back["armed"] is False and at_back["running"] is False
          and "LINK RESTORED" in at_back["note"] and "ARM" in at_back["note"] and "link error" not in at_back["note"],
          "under way after %s s; lost after %s s: %s; back after %s s: %s" % (under_way, lost_after, at_loss, back_after, at_back))

    # ── 17i. A LINK THAT HAS NEVER SPOKEN IS NOT A VESSEL IN FAILSAFE (finding 24) ──
    # RealVcu in Phase 0 answers the transport and sends no frame; it was declared LINK LOST with "motors to 0, steering
    # straight. Take the RC." - a claim about a vessel the console has never heard from.
    import socket as _socket
    _lst = _socket.socket(); _lst.bind(("127.0.0.1", 0)); _lst.listen(1)
    try:
        E.connect("real", "127.0.0.1", _lst.getsockname()[1], "tcp")
        quiet_lost = _until(lambda: E.link == E.LINK_LOST, 10.0)
        quiet = {"note": E.note or "", "armed": E.armed, "run": E.run}
        wx_real = (_C.ENV.snapshot().get("source"), _C.DENSITY.snapshot().get("source"))   # 17i2
    finally:
        _lst.close()
        E.connect("sim", "", _C.DEFAULT_VCU_PORT, "tcp")
    wx_sim = (_C.ENV.snapshot().get("source"), _C.DENSITY.snapshot().get("source"))
    E.connect("serial", "", _C.DEFAULT_VCU_PORT, "serial")
    wx_serial = (_C.ENV.snapshot().get("source"), _C.DENSITY.snapshot().get("source"))
    E.connect("sim", "", _C.DEFAULT_VCU_PORT, "tcp")
    wx_sim2 = (_C.ENV.snapshot().get("source"), _C.DENSITY.snapshot().get("source"))
    # 17i2. THE SIMULATOR'S WEATHER AND WATER DENSITY GO WITH THE SIMULATOR'S LINK (Andy, asked 2026-12-05: "Stop it on a
    # real link"). connect() tells both monitors which link is up; what each then does - reads nothing, holds no reading
    # and no buoy row, starts afresh at the next simulator's first fix - is tests/reading_age.py 13-13g.
    check("17i2. connect() tells the simulator-only weather and water-density monitors which link is up: on a REAL link "
          "(TCP, and serial) both are off, and on the simulator link that follows both are on again",
          lambda: wx_real == ("off", "off") and wx_serial == ("off", "off")
          and "off" not in wx_sim and "off" not in wx_sim2,
          "weather / density - real: %s | simulator after it: %s | serial: %s | simulator after it: %s"
          % (wx_real, wx_sim, wx_serial, wx_sim2))
    check("17i. a real link that answers the transport and sends no frame is LINK LOST after 12 ticks - saying NO TELEMETRY "
          "and that the protocol is not implemented, not a failsafe; disarmed, idle",
          lambda: quiet_lost is not None and "NO TELEMETRY" in quiet["note"] and "not implemented" in quiet["note"]
          and "failsafe" not in quiet["note"] and quiet["armed"] is False and quiet["run"] == "idle",
          "lost after %s s: %s" % (quiet_lost, quiet))

    # ── 17j. NOTHING IS COMMANDED WHILE THE LINK IS LOST (the 2026-10-18 review, finding 1) ──
    # set_armed checked `link is not None` and `not estop` alone: ARM and START were ACCEPTED twelve ticks after the last
    # frame - a RealVcu that never spoke read ARMED (autonomy "failsafe"), a sim under way was restarted - and the restore
    # then said "she was stopped by the failsafe and is disarmed" over a frame that carried armed and running.
    E.connect("sim", "", _C.DEFAULT_VCU_PORT, "tcp")
    _until(lambda: E.status.get("lat_deg") is not None, 10.0)
    if not E.armed:
        E.set_armed(True)
    E.go_to(*far)
    _until(lambda: E.status.get("running") and (E.status.get("sog_kn") or 0) > 1.0, 10.0)
    link17j = E._link
    real_tick_j = link17j.tick
    link17j.tick = _tick_fell_over
    lost_j = _until(lambda: E.link == E.LINK_LOST, 10.0)
    refused = {}
    for name, fn in (("arm", lambda: E.set_armed(True)), ("upload", lambda: E.upload([{"lat": far[0], "lon": far[1]}])),
                     ("start", E.start), ("goto", lambda: E.go_to(*far)), ("rth", lambda: E.return_home())):
        try:
            fn()
            refused[name] = "ACCEPTED"
        except Exception as e:                                        # noqa: BLE001 - the refusal is the point
            refused[name] = str(e)[:90]
    while_lost = {"armed": E.armed, "run": E.run}
    link17j.tick = real_tick_j
    back_j = _until(lambda: E.link == E.LINK_OK, 10.0)
    try:
        E.set_armed(True)
        armed_after = E.armed
    except Exception as e:                                            # noqa: BLE001
        armed_after = str(e)[:90]
    check("17j. NOTHING IS COMMANDED WHILE THE LINK IS LOST: ARM, Upload, Start, Go-To and Return-to-Home are each refused "
          "saying so (LINK LOST: no frame ... nothing is commanded until one is seen) - she stays disarmed and stopped - and "
          "once frames are back, ARM is accepted again",
          lambda: lost_j is not None and refused and all("LINK LOST" in v for v in refused.values())
          and while_lost == {"armed": False, "run": "stopped"} and back_j is not None and armed_after is True,
          "lost after %s s; refused %s; while lost %s; back after %s s; ARM after: %s" % (lost_j, refused, while_lost, back_j, armed_after))
    # 17k. the restore says where she STANDS. Never armed-and-running by a command now (17j) - but if she were, the note
    # must not claim she is disarmed over a frame that says otherwise.
    with E._lock:
        E.link = E.LINK_LOST; E.armed = True; E.run = "running"
        E._link_back()
        said_running = E.note or ""
        E.link = E.LINK_LOST; E.armed = False; E.run = "stopped"
        E._link_back()
        said_stopped = E.note or ""
    check("17k. LINK RESTORED says where she stands: disarmed and stopped - 'stopped by the failsafe and is disarmed: check "
          "her, then ARM'; armed and running - ARMED, running, 'check her', and NOT 'is disarmed'",
          lambda: "is disarmed" in said_stopped and "ARM" in said_stopped and "ARMED" in said_running and "running" in said_running
          and "is disarmed" not in said_running,
          "running: %r; stopped: %r" % (said_running, said_stopped))
    E.set_armed(False)

    # ── 18. A SPAWN THAT LANDS WHILE THE OLD BOAT'S FRAME IS STILL IN FLIGHT (Andy, 2026-10-13: "spawn means reseting
    #        home. review that process") ──
    # connect() waits 2 s for the old link's loop to finish the frame it is on, and a frame can take longer: this
    # console has measured large chart JSON holding the GIL 0.5-8.6 s. Past that wait the old loop was handed the
    # SHARED stop flag connect() had just cleared for the new one, so it ran on beside the new loop - and the frame it
    # was holding, the OLD boat's, landed after reset() cleared home: home seeded where the boat no longer was, for good
    # (it is seeded only while empty), and the old position in `status`. Here the old link's frame is held 4 s, past
    # that wait, while the spawn lands.
    import threading
    E.connect("sim", "", _C.DEFAULT_VCU_PORT, "tcp")
    t0 = time.time()
    while not E.home and time.time() - t0 < 10:
        time.sleep(0.05)
    home0 = dict(E.home or {"lat": 0.0, "lon": 0.0})
    old_link, old_loop = E._link, E._thread
    held, inside = threading.Event(), threading.Event()
    real_tick = old_link.tick

    def _held_tick(dt):
        t = real_tick(dt)
        inside.set()
        held.wait(4.0)
        return t

    old_link.tick = _held_tick
    inside.wait(3.0)
    SP = {"lat": home0["lat"] - 0.05, "lon": home0["lon"] + 0.05}           # ~6.9 km off
    E.reset(spawn=SP)                       # its wait for the old loop runs out: that loop still holds its frame
    held.set()
    t0 = time.time()
    while old_loop.is_alive() and time.time() - t0 < 3.0:
        time.sleep(0.05)
    time.sleep(1.0)                         # frames from the new boat
    h, st = dict(E.home or {}), dict(E.status or {})
    home_off = dist_m((h["lat"], h["lon"]), (SP["lat"], SP["lon"])) if h else None
    pos_off = (dist_m((st["lat_deg"], st["lon_deg"]), (SP["lat"], SP["lon"]))
               if st.get("lat_deg") is not None else None)
    old_alive = old_loop.is_alive()
    check("18. A SPAWN LANDING WHILE THE OLD BOAT'S FRAME IS STILL IN FLIGHT, past connect()'s wait for that loop: home "
          "re-arms AT THE SPAWN POINT and she reports there - the old frame is dropped, not applied - and the old loop "
          "stops for good rather than running on beside the new one",
          lambda: home_off is not None and home_off < 50 and pos_off is not None and pos_off < 50 and not old_alive
                  and E._thread is not old_loop,
          "home %s m from the spawn point (the old home was %.0f m off it); she reports %s m from it; the old loop "
          "alive=%s" % (None if home_off is None else round(home_off), dist_m((home0["lat"], home0["lon"]),
                                                                             (SP["lat"], SP["lon"])),
                        None if pos_off is None else round(pos_off), old_alive))

    # 18b-18d. THE STAND-DOWN'S LATCH ENDS WITH THE PAUSE, ON THE REAL SIMULATOR (2027-01-01). A Start alone used to
    # clear it, so a Stop and a Reset left SUPERVISION LOST on every frame (seen on a live page, 2026-12-29). Three
    # endings, each from a stand-down of its own: a Stop, with the loop's frames after it; the vessel's OWN E-STOP,
    # which no command of this console gives and the loop reads off a frame; and a Reset, which brings up a fresh
    # simulator through connect(). None of them is followed by a Start, so on the code before this they FAIL BY
    # NAME and the suite runs on.
    def stand_her_down():
        E.set_armed(True)
        E.go_to(E.status["lat_deg"] + 0.003, E.status["lon_deg"])
        t0 = time.time()
        while not (E.run == "running" and (E.status.get("sog_kn") or 0.0) > 0.2) and time.time() - t0 < 15:
            time.sleep(0.05)
        E.pause("SUPERVISION LOST - the way is off and the plan is held.", supervisor_held=True)
        time.sleep(0.8)                     # three frames of the real loop, each writing "paused" again
        return (E.run, E.supervisor_held, E.state().get("supervisor_held") is not None)

    down_d = stand_her_down()
    E.stop()
    time.sleep(0.8)                         # three frames of the real loop after the Stop
    after_d = (E.run, E.supervisor_held, E.state().get("supervisor_held") is not None)
    check("18d. A STOP ends a supervision stand-down, and the frames after it bring nothing back: she reads "
          "stopped with no SUPERVISION LOST on the frame",
          lambda: down_d == ("paused", True, True) and after_d == ("stopped", False, False),
          "stood down %s; after the Stop %s" % (down_d, after_d))
    down_c = stand_her_down()
    E._link._estop = True                   # the VESSEL reports an E-STOP this console did not command
    t0 = time.time()
    while E.run != "idle" and time.time() - t0 < 10:
        time.sleep(0.05)
    after_c = (E.run, E.supervisor_held, E.state().get("supervisor_held") is not None)
    check("18c. THE VESSEL'S OWN E-STOP, read off a frame, ends a supervision stand-down: the run it held is gone, "
          "though no command of this console took it",
          lambda: down_c == ("paused", True, True) and after_c == ("idle", False, False),
          "stood down %s; after her E-STOP %s" % (down_c, after_c))
    E._link._estop = False
    down_b = stand_her_down()
    E.reset()
    after_b = (E.run, E.armed, E.supervisor_held, E.state().get("supervisor_held") is not None)
    check("18b. A RESET ends a supervision stand-down: a fresh simulator, SAFE and idle, with no SUPERVISION LOST "
          "left standing over it (it stood until the next Start)",
          lambda: down_b == ("paused", True, True) and after_b == ("idle", False, False, False),
          "stood down %s; after the Reset %s" % (down_b, after_b))
finally:
    try:
        E.disconnect()
    except Exception:
        pass

# ── 18-20. THE 2026-10-16 REVIEW: a tick's dt bounded (finding 15), a subscriber queue still full (16), one read of the
#          link in state() (23) ──
import inspect                                                        # noqa: E402
import queue as _queue                                                # noqa: E402
_loop_src = inspect.getsource(_C.Engine._run_loop)
check("18. THE SIM TICK'S dt IS BOUNDED - never negative, never more than DT_MAX_S (a laptop asleep an hour woke to one tick "
      "of 3600 s: she moved an hour's way in one hop, through anything; a clock stepped back inverted the speed clamp) - "
      "and the loop reads a monotonic clock, which a clock step cannot move",
      lambda: _C.Engine.clamp_dt(3600.0) == _C.Engine.DT_MAX_S and _C.Engine.clamp_dt(-5.0) == 0.0
      and _C.Engine.clamp_dt(0.25) == 0.25 and 0.5 <= _C.Engine.DT_MAX_S <= 2.0
      and "now = time.monotonic()" in _loop_src and "dt = self.clamp_dt(now - last)" in _loop_src,
      lambda: "clamp 3600 -> %s, -5 -> %s, 0.25 -> %s; DT_MAX_S %s; monotonic %s"
      % (_C.Engine.clamp_dt(3600.0), _C.Engine.clamp_dt(-5.0), _C.Engine.clamp_dt(0.25), _C.Engine.DT_MAX_S,
         "now = time.monotonic()" in _loop_src))


class _Jammed:
    """A subscriber queue that is full however much is taken from it: two publishers at once on a sleeping tab's queue."""
    def __init__(self):
        self.puts = 0

    def put_nowait(self, _d):
        self.puts += 1
        raise _queue.Full()

    def get_nowait(self):
        return "stale"


_j = _Jammed()
with E._sub_lock:
    E._subscribers.append(_j)
try:
    E._publish({"x": 1})
    _pub_raised = None
except Exception as e:                                                # noqa: BLE001
    _pub_raised = e
finally:
    with E._sub_lock:
        E._subscribers.remove(_j)
check("19. A SUBSCRIBER QUEUE STILL FULL after the drop-oldest fallback does not raise out of the publish (a Stop or E-STOP "
      "that had reached the link answered 500 with an empty error): the frame is lost to that tab, both puts tried",
      lambda: _pub_raised is None and _j.puts == 2,
      lambda: "raised %r; puts %d" % (_pub_raised, _j.puts))


# 19b. THE MINUTE'S LOAD IS COUNTED ON THIS PATH TOO (host_load, 2026-12-13): _publish counts each frame a window was not
# given - a Stop's and an E-STOP's _push_state publish on their own threads, so a count that raised would answer that
# Stop 500. The loop's own count is 17g2.
class _LoadRaises:
    def __getattr__(self, name):
        raise RuntimeError("the load counter fell over")


_load0 = _C.LOAD
_hl19 = _C.HostLoad(None, pc=lambda: None)
_raised19 = []
for _L in (_LoadRaises(), _hl19):
    _C.LOAD = _L
    _j19 = _Jammed()
    with E._sub_lock:
        E._subscribers.append(_j19)
    try:
        E._publish({"x": 1})
    except Exception as e:                                            # noqa: BLE001
        _raised19.append(repr(e))
    finally:
        with E._sub_lock:
            E._subscribers.remove(_j19)
_C.LOAD = _load0
_drop19 = _hl19.take()["sse_dropped"]
check("19b. ... and the frames that tab was not given are COUNTED for the minute's load - both of them, the oldest dropped "
      "and this one lost - while a load counter that raises costs the publish nothing",
      lambda: not _raised19 and _drop19 == 2, lambda: "raised %s; counted %s" % (_raised19, _drop19))
_state_src = inspect.getsource(_C.Engine.state)
check("20. state() READS THE LINK ONCE: `self._link` appears once in it (a disconnect between two unlocked reads raised "
      "in the state read)",
      lambda: _state_src.count("self._link") == 1,
      lambda: "self._link x%d" % _state_src.count("self._link"))

# ── 21-21f. THE ENERGY OVERRIDE OUTLIVES THE LINK IT WAS CLICKED ON (Andy, 2026-11-10 live: "energy over-ride failed in
# the running instance") ──────────────────────────────────────────────────────────────────────────────────────────────
# Engine.energy_override is the CONSOLE's; SimVcu._unlimited_energy is the LINK's, and connect() builds a NEW link on a
# Reset, a Spawn, a vessel or port switch and /api/connect. Only the link in hand at the click was told: after his Reset
# the pack drained 26.5 V -> 21.31 V in 73 minutes under a gauge reading 100 % and a pill showing the override ON.
# state() reports the Engine's flag and forces the gauge full, so over HTTP a link that burns under the override looks
# exactly like one that holds (tests/energy_chartinfo.py can only turn it OFF and read the next frame): these read the
# LINK ITSELF. The loop is parked (Engine._run replaced on the instance, as 17d replaces _autonomy_label), so every tick
# is this check's own and no monitor is woken.
def _tank(link):
    return link.fuel_l if _C.POWER_TYPE == "fuel" else link.battery_v


def _full():
    return _C.FUEL_CAPACITY_L if _C.POWER_TYPE == "fuel" else _C.BATT_FULL_V


def _sim():
    E.connect("sim", "", _C.DEFAULT_VCU_PORT, "tcp")


def _hull(vid):
    _C.apply_vessel(_C.load_vessel(vid))                    # the /api/vessel route's own lines (its note aside)
    E.power_cycle(None, "Vessel switched to %s - fresh sim boot at the spawn: energy full, SAFE, no plan or home." % vid)


def _port_switch():
    _C.SPAWN_LAT, _C.SPAWN_LON = 43.07, -70.70              # what apply_port() does for a new base; then its power-cycle
    E.power_cycle(None, "Base changed to Lab - fresh sim boot at its spawn: energy full, SAFE, no plan or home.")


def _after(reconnect):
    """The NEW link after `reconnect`, and ten simulated minutes under way at the hull's top speed (2400 ticks)."""
    reconnect()
    link, note = E._link, E.note
    link.upload_plan([{"lat": link.lat + 0.5, "lon": link.lon}], 5.0, "high", 2.0, completion="loiter")
    link.start()
    tel = {}
    for _ in range(2400):
        tel = link.tick(0.25)
    return {"link": link._unlimited_energy, "frame": tel.get("unlimited_energy"), "tank": _tank(link), "full": _full(),
            "state": E.state()["status"].get("unlimited_energy"), "sog": tel.get("sog_kn") or 0.0, "note": note}


_hull0, _spawn0 = _C.VESSEL["id"], (_C.SPAWN_LAT, _C.SPAWN_LON)
_got, _toggle, _derived = {}, {}, {}
E._run = lambda stop: None                                  # no loop while these run
try:
    for _on in (True, False):
        _hull(_hull0)
        E.set_energy_override(_on)

        def _no_link(on=_on):
            E.disconnect()
            E.set_energy_override(on)                       # with no link: the Engine's flag alone
            _sim()
        _got[_on] = [("connect()", _after(_sim)), ("reset()", _after(E.reset)),
                     ("reset(spawn)", _after(lambda: E.reset(spawn={"lat": 43.0, "lon": -70.6}))),
                     ("set with no link, then connect()", _after(_no_link)),
                     ("a port switch", _after(_port_switch)),
                     ("a switch to the battery hull", _after(lambda: _hull("zboat_1800hs"))),
                     ("reset() on the battery hull", _after(E.reset))]
    # the click itself still reaches the link in hand, both ways (the one call, _tell_energy_override)
    _hull(_hull0)
    E.set_energy_override(True)
    _toggle["on"] = (E._link._unlimited_energy, E.energy_override)
    E.set_energy_override(False)
    _toggle["off"] = (E._link._unlimited_energy, E.energy_override)
    # 21e. what state() DERIVES from the tank under the override, on a link whose own tank is not full (a real link's):
    # the frame as the loop would have stored it - 100 L aboard, 8 kn
    for _on in (True, False):
        E.set_energy_override(_on)
        E.status = {"energy_type": "fuel", "fuel_l": 100.0, "battery_v": None, "sog_kn": 8.0}
        _derived[_on] = dict(E.state()["status"])
    # 21f. a link that is NOT the simulator, with the override on: connect() neither raises nor blocks, and SAYS it (the
    # gauge reads full whatever she reports, and the page's low-fuel monitor is off for her)
    E.set_energy_override(True)
    E.connect("serial", "", _C.DEFAULT_VCU_PORT, "serial")
    _real = {"note": E.note, "flag": E.energy_override, "real": isinstance(E._link, _C.RealVcu),
             "told": getattr(E._link, "_unlimited_energy", None)}
    E.disconnect()
finally:
    del E._run
    E.set_energy_override(False)
    _C.SPAWN_LAT, _C.SPAWN_LON = _spawn0
    _C.apply_vessel(_C.load_vessel(_hull0))
    _C.SPAWN_LAT, _C.SPAWN_LON = _spawn0
    E.disconnect()
_say = lambda rows: "; ".join("%s: link %s, state %s, %.4f of %.4g" % (n, r["link"], r["state"], r["tank"], r["full"])  # noqa: E731
                              for n, r in rows)
check("21. THE ENERGY OVERRIDE OUTLIVES THE LINK: on, a NEW link from connect(), reset(), reset(spawn), a connect after it "
      "was set with no link, a port switch and a vessel switch each HOLDS ITS ENERGY - the link's own flag set, and the "
      "tank or the pack exactly full after ten minutes under way at top speed (2400 ticks)",
      lambda: len(_got[True]) == 7 and all(r["link"] is True and r["frame"] is True and r["tank"] == r["full"]
                                           and r["sog"] > 1.0 for _, r in _got[True]),
      lambda: _say(_got[True]))
check("21b. ... and state() never says otherwise than the link: its unlimited_energy is the link's own after every one of "
      "them, on and off",
      lambda: all(r["state"] is r["link"] for rows in _got.values() for _, r in rows),
      lambda: "on: %s | off: %s" % ([(r["state"], r["link"]) for _, r in _got[True]],
                                    [(r["state"], r["link"]) for _, r in _got[False]]))
check("21c. ... OFF, the same seven links BURN - none is unlimited, and each is below full after the same ten minutes (the "
      "control: a link that never burned would pass 21)",
      lambda: len(_got[False]) == 7 and all(r["link"] is False and r["tank"] < r["full"] and r["sog"] > 1.0
                                            for _, r in _got[False]),
      lambda: _say(_got[False]))
_rn = {on: [r["note"] for n, r in _got[on] if n.startswith("reset")] for on in (True, False)}
_ovr_src, _con_src = inspect.getsource(_C.Engine.set_energy_override), inspect.getsource(_C.Engine.connect)
check("21d. Reset and Spawn SAY the override is still on (it is the console's, and outlives the boat it was clicked on) and "
      "say nothing of it when it is off; the click reaches the link in hand both ways; and the link is told under the lock "
      "that wrote the flag, in connect() before the new link is opened or its loop started (ONE call for both)",
      lambda: len(_rn[True]) == 3 and all("The energy override is still ON." in n for n in _rn[True])
      and len(_rn[False]) == 3 and not any("override" in n for n in _rn[False])
      and all(("Reset - fresh sim boot" in n) or ("Spawned here" in n) for n in _rn[True] + _rn[False])
      and _toggle == {"on": (True, True), "off": (False, False)}
      and _ovr_src.count("with self._lock:") == 1 and _ovr_src.count("self._tell_energy_override(self._link)") == 1
      and _con_src.count("self._tell_energy_override(self._link)") == 1
      and 0 < _con_src.index("self._tell_energy_override(self._link)") < _con_src.index("self._link.open()")
      < _con_src.index("self._thread.start()"),
      lambda: "notes on %s | off %s | toggle %s" % ([n[-40:] for n in _rn[True]], [n[-30:] for n in _rn[False]], _toggle))
_built = {on: [(n, r["note"]) for n, r in _got[on] if not n.startswith("reset")] for on in (True, False)}
_src_all = open(os.path.join(APP, "asv_console.py"), encoding="utf-8").read()
_eng = {f: inspect.getsource(getattr(_C.Engine, f)) for f in ("__init__", "connect", "disconnect")}
_ovr_lines = _ovr_src.splitlines()
_with_at = next((i for i, l in enumerate(_ovr_lines) if l.strip() == "with self._lock:"), -1)
_tell_at = next((i for i, l in enumerate(_ovr_lines) if l.strip() == "self._tell_energy_override(self._link)"), -1)
_ind = lambda l: len(l) - len(l.lstrip())  # noqa: E731
check("21f. ... and SAID on every link it is carried onto - a connect(), a port switch, a vessel switch, one set with no link - "
      "never on one it is not; onto a link that is NOT the simulator it neither raises nor blocks and says the gauge reads full "
      "whatever she reports; connect() is the ONE builder of a link (`._link =` only in __init__, connect and disconnect); "
      "and the click tells the link INSIDE the lock that writes the flag",
      lambda: len(_built[True]) == 4 and all("The energy override is still ON." in n for _, n in _built[True])
      and len(_built[False]) == 4 and not any("override" in n for _, n in _built[False])
      and _real["real"] and _real["flag"] is True
      and "The energy override is still ON: the gauge reads full whatever she reports, and the low-fuel monitor is off." in _real["note"]
      and ". The energy override is still ON:" in _real["note"]
      and _src_all.count("._link = ") == sum(s.count("self._link = ") for s in _eng.values()) == 4
      and 0 <= _with_at < _tell_at and _ind(_ovr_lines[_tell_at]) > _ind(_ovr_lines[_with_at])
      and all(_ind(l) > _ind(_ovr_lines[_with_at]) for l in _ovr_lines[_with_at + 1:_tell_at + 1] if l.strip()),
      lambda: "built on %s | off %s | real %s | _link= %d" % ([n[-45:] for _, n in _built[True]], [n[-30:] for _, n in _built[False]],
                                                              _real, _src_all.count("._link = ")))
_d1, _d0 = _derived.get(True, {}), _derived.get(False, {})
check("21e. UNDER THE OVERRIDE THE HOURS AND MILES ARE THE SHOWN TANK'S: a link reporting 100 L reads capacity, 100 % and "
      "the endurance and range OF a full tank at that speed (they were reckoned from the real 100 L beside a gauge saying "
      "full); the override off, all four are the real tank's",
      lambda: _d1.get("fuel_l") == round(_C.FUEL_CAPACITY_L, 1) and _d1.get("fuel_pct") == 100.0 and _d1.get("fuel_state") == "ok"
      and _d1.get("unlimited_energy") is True and _d0.get("fuel_l") == 100.0 and _d0.get("unlimited_energy") is False
      and _d1.get("burn_lph") == _d0.get("burn_lph") and _d1.get("burn_lph") > 0
      and _d1.get("endurance_h") == round(_C.FUEL_CAPACITY_L / (_C.FUEL_BURN_IDLE + (_C.FUEL_BURN_FULL - _C.FUEL_BURN_IDLE)
                                          * (min(1.0, 8.0 / _C.SPEED_KN["high"]) ** _C.FUEL_BURN_EXP)), 1)
      and _d0.get("endurance_h") < _d1.get("endurance_h")
      and _d1.get("range_nm") == round(_d1["endurance_h"] * 8.0, 1) and _d0.get("range_nm") == round(_d0["endurance_h"] * 8.0, 1),
      lambda: "on %s | off %s" % ({k: _d1.get(k) for k in ("fuel_l", "fuel_pct", "endurance_h", "range_nm")},
                                  {k: _d0.get(k) for k in ("fuel_l", "fuel_pct", "endurance_h", "range_nm")}))


# ── 21g. AN EMPTY TANK OR PACK TAKES THE PROPULSION OFF (the review of 2026-11-29) ──────────────────────────────────────
# The sim ran on at the full order with nothing in it: 0.0 L and 11 kn for ten minutes on the DriX, the small-class boat
# at 18.0 V at 6 kn. Now, empty, nothing is ordered - the way comes off and she drifts - and the frame says `energy_out`;
# the override (never empty) and a tank with fuel in it run as before. Each hull's own link, a Go-To 3 km north.
def _empty_run(vid, level, unlimited=False):
    _C.apply_vessel(_C.load_vessel(vid))
    v = _C.SimVcu(43.07, -70.71)
    end = _C.dest_point(v.lat, v.lon, 0.0, 3000.0)
    v.upload_plan([{"lat": end[0], "lon": end[1]}], 5.0, "survey", 2.0, completion="loiter")
    v.start()
    for _ in range(240):
        v.tick(0.25)
    if _C.POWER_TYPE == "fuel":
        v.fuel_l = level
    else:
        v.battery_v = level
    v.set_unlimited_energy(unlimited)
    fr = None
    for _ in range(480):                                     # two minutes on
        fr = v.tick(0.25)
    return round(v.sog_kn, 2), bool(fr and fr.get("energy_out"))


_vidE = _C.VESSEL["id"]
_E0 = {vid: _empty_run(vid, 0.0 if vid != "zboat_1800hs" else 18.0) for vid in ("drix08", "ben_cworker4", "zboat_1800hs")}
_E1 = {"fuel": _empty_run("drix08", 50.0), "override": _empty_run("drix08", 0.0, unlimited=True)}
_C.apply_vessel(_C.load_vessel(_vidE))                     # the hull the rest of the suite was on
check("21g. AN EMPTY TANK OR PACK TAKES THE PROPULSION OFF: the DriX and BEN at 0.0 L and the small-class boat at "
      "18.0 V make no way two minutes on, and their frames say energy_out (was: the order flown, 7 / 5.5 / 3 kn); 50 L "
      "in the tank, or the override on, runs at the order as before",
      lambda: all(sog < 0.05 and out for sog, out in _E0.values())
      and _E1["fuel"][0] > 3.0 and not _E1["fuel"][1] and _E1["override"][0] > 3.0 and not _E1["override"][1],
      lambda: "empty %s | %s" % (_E0, _E1))


# ── 21h. NO PRESENT-POSITION HOME FROM A LOST LINK; NO SECOND START WHILE SHE RUNS (the review of 2026-11-29) ──────────
# A bodyless Set Home while the link was LOST took the last fix before it went (1.5-16.9 m off where she was by then); a
# second Start while she ran, nothing staged, renumbered the run and began her leg afresh from where she was. The loop
# is parked, as in 21: each call is this check's own.
E._run = lambda stop: None
_sh = {}
try:
    _sim()
    E.status = dict(E.status or {}, lat_deg=43.07, lon_deg=-70.71)
    _link0 = E.link
    E.link = E.LINK_LOST
    try:
        E.set_home()
        _sh["present"] = "taken"
    except Exception as _e:                                   # noqa: BLE001 - a refusal is the answer
        _sh["present"] = str(_e)
    try:
        E.set_home(43.08, -70.72)
        _sh["point"] = "taken" if E.home and abs(E.home["lat"] - 43.08) < 1e-9 else "not set"
    except Exception as _e:                                   # noqa: BLE001
        _sh["point"] = str(_e)
    E.link = _link0
    _calls = []
    _ln = E._link
    _start0 = _ln.start
    _ln.start = lambda *a, **k: _calls.append(1)
    E.armed, E.plan_uploaded, E.run = True, True, "running"
    _seq0 = E.run_seq
    E.start()
    _sh["second"] = (len(_calls), E.run_seq - _seq0, E.note)
    _ln.start = _start0
finally:
    del E._run
    E.armed, E.plan_uploaded, E.run = False, False, "idle"
    E.disconnect()
check("21h. WHILE THE LINK IS LOST a Set Home at her present position is refused, saying why, and one at a point on the "
      "chart is taken; A SECOND START WHILE SHE RUNS, nothing staged, changes nothing - the link is not told, the run keeps "
      "its number - and says so (was: home from the last fix; the run renumbered and her leg begun afresh)",
      lambda: "link is lost" in _sh.get("present", "") and _sh.get("point") == "taken"
      and _sh.get("second", (None,))[:2] == (0, 0) and "Already running" in (_sh["second"][2] or ""),
      lambda: repr(_sh))

# ── 22, 22d. A PORT OR VESSEL SWITCH IS RESET'S POWER-CYCLE (Andy, 2026-11-11: "fix the port switch home next") ──────
# 22b-22c drive the two routes over HTTP; here the one body they share, with the slate an operator's session leaves -
# a home off the spawn, a ROC owning it, a launch grant, a Go-To's behavior - and the release of the ROC counted.
_rel, _slate = [], {}
_hp0, _hr0 = E.home_provider, E.home_release
E._run = lambda stop: None                                  # no loop: no first fix re-seeds home under the check
E.set_home_provider(lambda: None, release=lambda: _rel.append(1))
try:
    for _name, _do in (("reset()", E.reset), ("a port switch", _port_switch), ("a vessel switch", lambda: _hull(_hull0))):
        _sim()
        with E._lock:
            E.home, E.home_source = {"lat": 10.0, "lon": 10.0}, "roc-x"
            E.berth = {"at": {"lat": 10.0, "lon": 10.0}, "t": 1.0, "by": "op"}
            E.behavior = "goto"
        _n0 = len(_rel)
        _do()
        _slate[_name] = {"home": E.home, "src": E.home_source, "berth": E.berth, "behavior": E.behavior,
                         "released": len(_rel) - _n0, "note": E.note[:40]}
finally:
    del E._run
    E.set_home_provider(_hp0, release=_hr0)
    _C.SPAWN_LAT, _C.SPAWN_LON = _spawn0
    _C.apply_vessel(_C.load_vessel(_hull0))
    E.disconnect()
check("22. ONE POWER-CYCLE FOR RESET AND BOTH SWITCHES: from a home off the spawn owned by a ROC, a launch grant and a "
      "Go-To, each releases the ROC once and leaves no home, no source, no grant and a fresh boot's behavior",
      lambda: len(_slate) == 3 and all(s["home"] is None and s["src"] is None and s["berth"] is None
                                       and s["behavior"] == "survey" and s["released"] == 1 for s in _slate.values()),
      lambda: json.dumps(_slate))
_routes = _src_all[_src_all.index('        if path == "/api/vessel":'):_src_all.index('        if path == "/api/comms":')]
_reset_src = inspect.getsource(_C.Engine.reset)
check("22d. THE WIRING: the vessel and port routes power-cycle (Engine.power_cycle) and neither calls connect() itself; "
      "reset() is the same body (it calls power_cycle and holds no slate of its own)",
      lambda: _routes.count("ENGINE.power_cycle(None, ") == 2 and "ENGINE.connect(" not in _routes
      and "self.power_cycle(spawn, " in _reset_src and "self.home = None" not in _reset_src
      and "self.connect(" not in _reset_src,
      lambda: "routes: power_cycle x%d, connect x%d | reset calls power_cycle %s, own slate %s"
      % (_routes.count("ENGINE.power_cycle(None, "), _routes.count("ENGINE.connect("),
         "self.power_cycle(spawn, " in _reset_src, "self.home = None" in _reset_src))

# ── 23. RTH TO A HOME ON A ROC THAT IS NOT MOVING KEEPS THE PAGE'S PLAN (2026-12-06) ──────────────────────────────────
# `follow` was set for ANY ROC with a point: an RTH to a shore station, or to a ship lying still, drove straight at her
# arrival point - the route the page laid round the chart and the vessels not under way, the point it held off a moored
# ship and the disc it certified there all dropped while the page drew and said them. Only a MOVING home is chased now.
# _run_route is stood in for, so what return_home hands it is read with no link: the route, the disc and the coast.
_P23 = {"lat": 38.79, "lon": -75.16}
_R23 = [{"lat": 38.80, "lon": -75.17}, {"lat": 38.795, "lon": -75.165}, {"lat": 38.7905, "lon": -75.1605}]
_hp23, _hr23, _home23 = E.home_provider, E.home_release, E.home
_got23, _seen23 = {}, []
E._run_route = lambda r, beh, note, hold=None, coast=None, **k: _seen23.append(
    {"route": r, "beh": beh, "note": note, "hold": hold, "coast": coast})


def _rth23(intent, route=_R23):
    E.set_home_provider((lambda: intent) if intent is not None else None, release=_hr23)
    del _seen23[:]
    E.return_home(route, 31.0, 14.0)
    out = dict(_seen23[-1], follow=E._rth_follow)
    with E._lock:
        E._rth_follow, E._rth_last_target, E._chase_pending = False, None, None
    return out


try:
    with E._lock:
        E.home = {"lat": 38.70, "lon": -75.10}
    _still = {"roc_id": "shore-1", "name": "Shore station", "kind": "shore", "moving": False, "link": "ok",
              "age_s": 0.4, "closing_kn": 0.0, "closable": True, "point": dict(_P23)}
    _got23["still"] = _rth23(_still)
    _got23["still_direct"] = _rth23(_still, None)
    _got23["still_lost"] = _rth23(dict(_still, link="lost", age_s=21.0))
    _got23["moving"] = _rth23(dict(_still, roc_id="ship-1", name="Mothership", kind="ship", moving=True))
    _got23["console"] = _rth23(None)
finally:
    del E._run_route
    E.set_home_provider(_hp23, release=_hr23)
    with E._lock:
        E.home = _home23
_g = _got23
check("23. RTH TO A HOME ON A ROC THAT IS NOT MOVING keeps the page's routed plan, its held-off end and the certified disc "
      "and coast, and is said as a route to her (was: straight at her arrival point, all three dropped); with no route, "
      "straight to her point; a still ROC whose GPS link is lost is said to be where she WAS; a MOVING one is still chased "
      "(her point alone, no disc, no coast); and the console's own home is unchanged",
      lambda: len(_g) == 5
      and _g["still"]["route"] == _R23 and _g["still"]["hold"] == 31.0 and _g["still"]["coast"] == 14.0
      and _g["still"]["follow"] is False and _g["still"]["beh"] == "rth"
      and "following the ENC-aware route to Shore station (3 wpts)" in _g["still"]["note"]
      and "LINK IS LOST" not in _g["still"]["note"]
      and _g["still_direct"]["route"] == [_P23] and "driving to Shore station" in _g["still_direct"]["note"]
      and _g["still_direct"]["follow"] is False
      and _g["still_lost"]["route"] == _R23 and "GPS LINK IS LOST (21.0 s old)" in _g["still_lost"]["note"]
      and "where she WAS" in _g["still_lost"]["note"]
      and _g["moving"]["route"] == [_P23] and _g["moving"]["hold"] is None and _g["moving"]["coast"] is None
      and _g["moving"]["follow"] is True and "chasing Mothership (MOVING)" in _g["moving"]["note"]
      and _g["console"]["route"] == _R23 and _g["console"]["hold"] == 31.0 and _g["console"]["follow"] is False
      and "following the ENC-aware route to home (3 wpts)" in _g["console"]["note"],
      lambda: json.dumps({k: {"wpts": len(v["route"]), "hold": v["hold"], "coast": v["coast"], "follow": v["follow"],
                              "note": v["note"][:96]} for k, v in _g.items()}))

# ── 23b. ... AND ONE THAT GETS UNDER WAY DURING THE RTH IS CHASED FROM THEN ON (2026-12-07) ───────────────────────────
# Only a home MOVING when RTH was pressed was chased. A ship lying still was driven the page's route to where she lay, and
# when she got under way the boat drove on to that empty water and station-kept in it. Run on the live loop and the sim:
# a still ROC is driven her route and not chased while she lies still; another ROC selected meanwhile that is moving is
# not chased either (re-homing to it is the operator's); and when the ROC the RTH was planned to reads moving, the RTH
# becomes the chase on that frame - her point alone, no disc - and the note says so. Also after a Stop and a Start of
# that RTH: the Start resumes the plan to where she lay, and she is still the ROC it was planned to.
def _wait23(pred, limit=10.0):
    t0 = time.time()
    while time.time() - t0 < limit:
        if pred():
            return True
        time.sleep(0.02)
    return False


_hp23b, _hr23b = E.home_provider, E.home_release
_i23b, _o23b = {}, {}


def _snap23b():
    lk = E._link
    with E._lock:
        return {"follow": E._rth_follow, "still": E._rth_still_roc, "behavior": E.behavior, "run": E.run,
                "plan": [dict(w) for w in (getattr(lk, "_plan", None) or [])],
                "disc": getattr(lk, "_hold_clear_m", None), "note": E.note or ""}


try:
    _sim()
    _wait23(lambda: (E.status or {}).get("lat_deg") is not None)
    if not E.armed:
        E.set_armed(True)
    _la, _lo = E.status["lat_deg"], E.status["lon_deg"]
    _P0 = {"lat": _la + 0.004, "lon": _lo}                           # ~440 m north, where she lies
    _P1 = {"lat": _la + 0.0045, "lon": _lo + 0.0006}                 # where she has got to, under way
    _R23b = [{"lat": _la + 0.0015, "lon": _lo + 0.001}, {"lat": _la + 0.003, "lon": _lo + 0.001}, dict(_P0)]
    _i23b.update(roc_id="ship-1", name="Mothership", kind="ship", moving=False, link="ok", age_s=0.4,
                 closing_kn=9.0, closable=True, point=dict(_P0))
    E.set_home_provider(lambda: dict(_i23b, point=dict(_i23b["point"])), release=_hr23b)
    for _case, _change in (("other", dict(roc_id="ship-2", name="Second ship", moving=True, point=dict(_P1))),
                           ("same", dict(moving=True, point=dict(_P1))), ("restart", dict(moving=True, point=dict(_P1)))):
        _i23b.update(roc_id="ship-1", name="Mothership", moving=False, point=dict(_P0))
        E.return_home(_R23b, 31.0, None)
        time.sleep(1.0)                                               # some ticks with her still
        if _case == "restart":
            E.stop()
            _wait23(lambda: E.run != "running", 5.0)
            time.sleep(0.5)
            E.start()
            _wait23(lambda: E.run == "running" and E.behavior == "rth", 5.0)
            time.sleep(0.5)
        _o23b[_case + "_still"] = _snap23b()
        _i23b.update(_change)
        if _case != "other":
            _wait23(lambda: E._rth_follow and len(getattr(E._link, "_plan", None) or []) == 1, 5.0)
        else:
            time.sleep(1.0)
        _o23b[_case] = _snap23b()
        E.stop()
        _wait23(lambda: E.run != "running", 5.0)
finally:
    E.set_home_provider(_hp23b, release=_hr23b)
    try:
        E.stop()
    except Exception:
        pass
    E.disconnect()
_s0, _so, _ss = _o23b.get("same_still", {}), _o23b.get("other", {}), _o23b.get("same", {})
_r0, _rs = _o23b.get("restart_still", {}), _o23b.get("restart", {})


def _near23b(w, p):
    return abs(w["lat"] - p["lat"]) < 1e-9 and abs(w["lon"] - p["lon"]) < 1e-9


check("23b. ... AND A STILL ROC THAT GETS UNDER WAY DURING THE RTH IS CHASED FROM THEN ON (was: the boat drove on to the "
      "empty water where she lay): while she lies still the route and disc stand and nothing is chased; another ROC "
      "moving is not chased; when she reads moving the RTH becomes the chase on that frame - her new point alone, no "
      "disc, still an RTH under way - and the note says she got under way; and so after a Stop and a Start of that RTH",
      lambda: len(_o23b) == 6
      and _s0["follow"] is False and _s0["still"] == "ship-1" and len(_s0["plan"]) == 3 and _s0["disc"] == 31.0
      and _so["follow"] is False and len(_so["plan"]) == 3 and _so["disc"] == 31.0
      and _ss["follow"] is True and _ss["still"] is None and len(_ss["plan"]) == 1 and _near23b(_ss["plan"][0], _P1)
      and _ss["disc"] is None and _ss["behavior"] == "rth" and _ss["run"] == "running"
      and "Mothership GOT UNDER WAY - now chasing her (MOVING)" in _ss["note"]
      and "untested against the chart and the vessels" in _ss["note"]
      and _r0["follow"] is False and _r0["still"] == "ship-1" and _r0["run"] == "running" and len(_r0["plan"]) == 3
      and _rs["follow"] is True and len(_rs["plan"]) == 1 and _near23b(_rs["plan"][0], _P1) and _rs["disc"] is None
      and "GOT UNDER WAY" in _rs["note"],
      lambda: json.dumps({k: {"follow": v["follow"], "still": v["still"], "wpts": len(v["plan"]), "disc": v["disc"],
                              "run": v["run"], "note": v["note"][:70]} for k, v in _o23b.items()}))

# ── 23c. ... AND A CHASE A STOP OR A PAUSE ENDED IS TAKEN UP AGAIN BY A START, FROM WHERE SHE IS THEN (2026-12-11) ─────
# The run loop drops the chase on any frame that is not an RTH under way, and a Start of that RTH resumed the link's plan
# - the point the chase last uploaded - so the boat drove to the water the ship had left (the outstanding list's item 6),
# while a still ROC was remembered over a Stop (23b). Run on the live loop and the sim, as 23b: a chase begun at the press
# (she was moving) and one taken up when a still ROC got under way are each stopped, she moves on, and a Start chases her
# again at her new point - her point alone, no disc, the note saying so; a Pause and a Start the same; stopped and come
# to rest meanwhile, a Start drives to where she lies now; re-homed meanwhile to another ROC, a Start does not chase the
# old one; and a new RTH forgets the old chase (the still route kept).
_i23c, _o23c = {}, {}


def _snap23c():
    s = _snap23b()
    with E._lock:
        s["mem"] = getattr(E, "_rth_chase_roc", "absent")
    return s


def _chasing23c(p):
    def at():
        pl = getattr(E._link, "_plan", None) or []
        return E._rth_follow and E.run == "running" and len(pl) == 1 and _near23b(pl[0], p)
    return _wait23(at, 5.0)


try:
    _sim()
    _wait23(lambda: (E.status or {}).get("lat_deg") is not None)
    if not E.armed:
        E.set_armed(True)
    _la, _lo = E.status["lat_deg"], E.status["lon_deg"]
    _Q0 = {"lat": _la + 0.004, "lon": _lo}                           # ~440 m north, where she lies (a still RTH)
    _Q1 = {"lat": _la + 0.0045, "lon": _lo + 0.0006}                 # under way: where the chase first aims
    _Q2 = {"lat": _la + 0.0052, "lon": _lo + 0.0016}                 # where she has got to by the Start (~110 m on)
    _R23c = [{"lat": _la + 0.0015, "lon": _lo + 0.001}, {"lat": _la + 0.003, "lon": _lo + 0.001}, dict(_Q0)]
    _i23c.update(roc_id="ship-1", name="Mothership", kind="ship", moving=True, link="ok", age_s=0.4,
                 closing_kn=9.0, closable=True, point=dict(_Q1))
    E.set_home_provider(lambda: dict(_i23c, point=dict(_i23c["point"])), release=_hr23b)

    def _begin23c(how):
        """A chase under way at _Q1: begun at the press ("press"), or taken up when the still ROC got under way."""
        if how == "press":
            _i23c.update(roc_id="ship-1", name="Mothership", moving=True, point=dict(_Q1))
            E.return_home(_R23c, 31.0, None)
        else:
            _i23c.update(roc_id="ship-1", name="Mothership", moving=False, point=dict(_Q0))
            E.return_home(_R23c, 31.0, None)
            time.sleep(0.6)
            _i23c.update(moving=True, point=dict(_Q1))
        return _chasing23c(_Q1)

    for _case, _how, _halt, _then in (
            ("stop", "press", "stop", dict(moving=True, point=dict(_Q2))),
            ("taken", "taken", "stop", dict(moving=True, point=dict(_Q2))),
            ("pause", "press", "pause", dict(moving=True, point=dict(_Q2))),
            ("rest", "press", "stop", dict(moving=False, point=dict(_Q2))),
            ("other", "press", "stop", dict(roc_id="ship-2", name="Second ship", moving=True, point=dict(_Q2)))):
        _began = _begin23c(_how)
        if _halt == "stop":
            E.stop()
        else:
            E.pause()
        _wait23(lambda: E.run != "running", 5.0)
        time.sleep(0.5)                                               # some frames halted: the chase dropped
        _o23c[_case + "_halted"] = dict(_snap23c(), began=_began)
        _i23c.update(_then)
        E.start()
        _wait23(lambda: E.run == "running" and E.behavior == "rth", 5.0)
        if _case != "other":
            _chasing23c(_Q2)
        else:
            time.sleep(1.0)
        _o23c[_case] = _snap23c()
        E.stop()
        _wait23(lambda: E.run != "running", 5.0)
    # a new RTH forgets the old chase: chased, stopped (remembered), then RTH pressed to her lying still at _Q0
    _begin23c("press")
    E.stop()
    _wait23(lambda: E.run != "running", 5.0)
    time.sleep(0.5)
    _i23c.update(roc_id="ship-1", name="Mothership", moving=False, point=dict(_Q0))
    E.return_home(_R23c, 31.0, None)
    time.sleep(1.0)
    _o23c["fresh"] = _snap23c()
    E.stop()
    _wait23(lambda: E.run != "running", 5.0)
finally:
    E.set_home_provider(_hp23b, release=_hr23b)
    try:
        E.stop()
    except Exception:
        pass
    E.disconnect()
_h23c = {k: _o23c.get(k + "_halted", {}) for k in ("stop", "taken", "pause", "rest", "other")}
_g23c = {k: _o23c.get(k, {}) for k in ("stop", "taken", "pause", "rest", "other", "fresh")}


def _again23c(k):
    g = _g23c[k]
    return (g.get("follow") is True and g.get("mem") is None and len(g.get("plan") or []) == 1
            and _near23b(g["plan"][0], _Q2) and g.get("disc") is None and g.get("behavior") == "rth"
            and g.get("run") == "running" and "not where she was when the chase stopped" in (g.get("note") or ""))


check("23c. ... AND A CHASE A STOP OR A PAUSE ENDED IS TAKEN UP AGAIN BY A START, FROM WHERE SHE IS THEN (was: the Start "
      "drove her to the point the chase last uploaded, the water the ship had left): begun at the press or taken up when a "
      "still ROC got under way, stopped or paused, a Start chases her again at her new point - her point alone, no disc, the "
      "note saying so; one come to rest meanwhile is driven to where she lies now; re-homed to another ROC meanwhile, the "
      "old one is not chased; and a new RTH forgets the old chase",
      lambda: len(_o23c) == 11
      and all(h.get("began") and h.get("follow") is False and h.get("mem") == "ship-1" for h in _h23c.values())
      and all(_again23c(k) for k in ("stop", "taken", "pause", "rest"))
      and all("chasing Mothership again (MOVING)" in _g23c[k]["note"] for k in ("stop", "taken", "pause"))
      and "chasing Mothership again (she lies still now)" in _g23c["rest"]["note"]
      and _g23c["other"].get("follow") is False and _g23c["other"].get("mem") == "ship-1"
      and len(_g23c["other"].get("plan") or []) == 1 and _near23b(_g23c["other"]["plan"][0], _Q1)
      and _g23c["other"].get("run") == "running"
      and _g23c["fresh"].get("follow") is False and _g23c["fresh"].get("mem") is None
      and len(_g23c["fresh"].get("plan") or []) == 3 and _g23c["fresh"].get("disc") == 31.0,
      lambda: json.dumps({k: {"follow": v.get("follow"), "mem": v.get("mem"), "began": v.get("began"),
                              "wpts": len(v.get("plan") or []), "disc": v.get("disc"), "run": v.get("run"),
                              "note": (v.get("note") or "")[:90]} for k, v in _o23c.items()}))

# ── 24. A PASSAGE SECTION'S RUN NOTE SAYS WHAT HAPPENS AT THE END OF ITS ROUTE (2026-12-13, the plan of 2026-12-12) ─────
# Every Transit was "following the route (N wpts), will station-keep at the end" - and on a passage's middle section she
# does not station-keep there: the next section is sent before she reaches it. The console cannot see the passage, so the
# page says it: /api/cmd/transit and /api/cmd/rth take an optional `note`, DISPLAY TEXT ONLY, which takes the place of the
# promise - str() of whatever came, cut to 200, its own full stop dropped - and with none the sentence is the one it always
# was, to the character. It changes that sentence and nothing else: the route, the behavior, the disc and the coast
# _run_route is handed are the same with and without it (the plan record _run_route writes is made from those, and holds
# no note). Through the console's own dispatcher, its ENGINE this suite's Engine with _run_route stood in (as 23).
# PROVEN BY MUTATION (2026-12-13, a sidecar app): a Transit's note ignored, an RTH's ignored, the page's text taken as the
# whole note, no 200-character cut, a note that is not a string raising, and the note reaching _run_route's disc, each -> 24.
import types as _types
_seen24 = []
E._run_route = lambda r, beh, note, hold=None, coast=None, **k: _seen24.append(
    {"route": r, "beh": beh, "note": note, "hold": hold, "coast": coast, "k": k})
_eng24, _hp24, _home24 = _C.ENGINE, E.home_provider, E.home
_H24 = _types.SimpleNamespace(headers=None)
R24 = [{"lat": 38.80, "lon": -75.17}, {"lat": 38.795, "lon": -75.165}]
CL24 = ("ends at the end of passage section 2 of 5: the next section is sent before she reaches it; she holds there "
        "if it is not")
_g24 = {}


def _post24(path, body):
    del _seen24[:]
    code, _obj = _C.Handler._dispatch_post(_H24, path, body)
    got = dict(_seen24[-1]) if _seen24 else {}
    return dict(got, code=code)


try:
    _C.ENGINE = E
    E.set_home_provider(None, release=_hr23)
    with E._lock:
        E.home = {"lat": 38.70, "lon": -75.10}
    base24 = {"route": R24, "hold_clear_m": 31.0, "coast_from_m": 14.0}
    for name, note in (("none", None), ("clause", CL24), ("stop", CL24 + "."), ("long", "z" * 500), ("number", 5),
                       ("list", [1, 2]), ("empty", "")):
        _g24["tr_" + name] = _post24("/api/cmd/transit", dict(base24, **({} if note is None else {"note": note})))
        _g24["rth_" + name] = _post24("/api/cmd/rth", dict(base24, **({} if note is None else {"note": note})))
    _g24["rth_direct"] = _post24("/api/cmd/rth", {"note": CL24})
    _mv24 = {"roc_id": "ship-1", "name": "Mothership", "kind": "ship", "moving": True, "link": "ok", "age_s": 0.4,
             "closing_kn": 9.0, "closable": True, "point": {"lat": 38.79, "lon": -75.16}}
    E.set_home_provider(lambda: _mv24, release=_hr23)
    _g24["rth_chase"] = _post24("/api/cmd/rth", dict(base24, note=CL24))
finally:
    _C.ENGINE = _eng24
    del E._run_route
    E.set_home_provider(_hp24, release=_hr23)
    with E._lock:
        E.home = _home24
        E._rth_follow, E._rth_last_target, E._chase_pending = False, None, None
_T24 = "Transit: following the route (2 wpts)"
_R24 = "Return-to-Home: following the ENC-aware route to home (2 wpts)"
_same24 = lambda a, b: all(a.get(k) == b.get(k) for k in ("route", "beh", "hold", "coast", "k", "code"))
check("24. A TRANSIT'S AND A STATIC RTH'S RUN NOTE TAKES THE PAGE'S CLAUSE FOR THE END OF ITS ROUTE in place of the promise "
      "- its own full stop dropped, cut to 200, a number or a list read as text, the console's head and waypoint count "
      "kept - and with none (or an empty one) the sentence it always wrote, to the character; a moving home's chase takes "
      "none; and the route, behavior, disc and coast _run_route is handed are the same with and without it",
      lambda: _g24["tr_none"]["note"] == _T24 + ", will station-keep at the end."
      and _g24["tr_empty"]["note"] == _T24 + ", will station-keep at the end."
      and _g24["tr_clause"]["note"] == _T24 + " - " + CL24 + "." and _g24["tr_stop"]["note"] == _T24 + " - " + CL24 + "."
      and _g24["tr_long"]["note"] == _T24 + " - " + "z" * 200 + "."
      and _g24["tr_number"]["note"] == _T24 + " - 5." and _g24["tr_list"]["note"] == _T24 + " - [1, 2]."
      and _g24["rth_none"]["note"] == _R24 + ", will station-keep on arrival."
      and _g24["rth_empty"]["note"] == _R24 + ", will station-keep on arrival."
      and _g24["rth_clause"]["note"] == _R24 + " - " + CL24 + "." and _g24["rth_long"]["note"] == _R24 + " - " + "z" * 200 + "."
      and _g24["rth_number"]["note"] == _R24 + " - 5."
      and _g24["rth_direct"]["note"] == "Return-to-Home: driving to home - " + CL24 + "."
      and "chasing Mothership (MOVING)" in _g24["rth_chase"]["note"] and CL24 not in _g24["rth_chase"]["note"]
      and all(_same24(_g24["tr_" + n], _g24["tr_none"]) for n in ("clause", "stop", "long", "number", "list", "empty"))
      and all(_same24(_g24["rth_" + n], _g24["rth_none"]) for n in ("clause", "stop", "long", "number", "list", "empty"))
      and _g24["tr_none"]["code"] == 200 and _g24["tr_none"]["beh"] == "transit" and _g24["tr_none"]["hold"] == 31.0
      and _g24["tr_none"]["coast"] == 14.0 and _g24["rth_none"]["beh"] == "rth" and _g24["rth_none"]["route"] == R24,
      lambda: json.dumps({k: {"note": (v.get("note") or "")[:110], "code": v.get("code"), "hold": v.get("hold")}
                          for k, v in _g24.items()}))

# ── 25-25c. EVERY LIVE READING STARTS OVER WITH A NEW SIMULATOR (the operator, 2026-12-14: "On all mission area moves and
# mission resets can the realtime data be reset and timers restarted") ─────────────────────────────────────────────────
# A Reset, a Spawn, a port switch and a vessel switch all bring up a new simulator in connect(), which told no monitor: at
# Bellingham, two port switches on, the water density still rested on a buoy off Cape Canaveral. Each of the four is told
# where she is put down now (put_down; what each then does is tests/reading_age.py 13p-13w), before her first frame. The
# monitors' own put_down is stood in for, so nothing here reads the network.
_LIVE25 = ("WATER", "ENV", "DENSITY", "CURRENTS")
_put25, _t25, _order25 = [], {}, []
_SPOT25 = {"lat": 48.743391, "lon": -122.492849}
E._run = lambda stop: _order25.append("loop")               # no loop: no frame feeds a fix under the check
for _m25 in _LIVE25:
    getattr(_C, _m25).put_down = (lambda la, lo, _n=_m25: (_put25.append((_n, round(la, 6), round(lo, 6))), _order25.append(_n)))
try:
    for _name, _do in (("reset", E.reset), ("spawn", lambda: E.reset(spawn=_SPOT25)), ("port", _port_switch),
                       ("vessel", lambda: _hull(_hull0)), ("connect", _sim)):
        _sim()
        del _put25[:], _order25[:]
        _do()
        _until(lambda: "loop" in _order25, 2.0)
        _t25[_name] = {"told": list(_put25), "at": (round(E._link.lat, 6), round(E._link.lon, 6)), "order": list(_order25)}
    del _put25[:]
    E.connect("serial", "", _C.DEFAULT_VCU_PORT, "serial")
    _t25["real"] = list(_put25)
finally:
    for _m25 in _LIVE25:
        del getattr(_C, _m25).put_down
    del E._run
    _C.SPAWN_LAT, _C.SPAWN_LON = _spawn0
    _C.apply_vessel(_C.load_vessel(_hull0))
    E.disconnect()
_moves25 = ("reset", "spawn", "port", "vessel", "connect")
check("25. A RESET, A SPAWN, A PORT SWITCH AND A VESSEL SWITCH EACH TELL ALL FOUR LIVE READINGS - water level, weather, "
      "density, current - where she is put down, once each, at the new simulator's own position",
      lambda: all(sorted(n for n, _, _ in _t25[k]["told"]) == sorted(_LIVE25)
                  and all((la, lo) == _t25[k]["at"] for _, la, lo in _t25[k]["told"]) for k in _moves25)
      and _t25["spawn"]["at"] == (_SPOT25["lat"], _SPOT25["lon"]) and _t25["port"]["at"] == (43.07, -70.70),
      lambda: json.dumps(_t25))
check("25b. ... before her loop starts, so her first frame carries nothing of the last place's",
      lambda: all(_t25[k]["order"][-1] == "loop" and len(_t25[k]["order"]) == 5 for k in _moves25),
      lambda: json.dumps({k: _t25[k]["order"] for k in _moves25}))
check("25c. CONTROL - a real link is told nothing: her water is where she is, not where a simulator was put",
      lambda: _t25["real"] == [], lambda: str(_t25["real"]))

print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails
      else ("\nall checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
