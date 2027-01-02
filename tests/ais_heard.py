#!/usr/bin/env python3
"""tests/ais_heard.py - is her own water heard? The service's hearing clock, and the console's answer.

A feed of volunteer receivers hears only where a receiver is. With the heartbeat box, water that no receiver hears
reads as a live feed over an empty sea: the card is empty, the feed reads heard, and the guard reads clear. Checked on
the public feed on 2027-01-01: Boston Harbor 25 vessels, and Portsmouth Harbor, Delaware Bay and Lake Erie none at all.

Nothing can tell such water from a clear sea. So the console says what is known: whether any vessel has reported
within AIS_HEARD_KM of her in the last AIS_UNHEARD_S, while some feed was hearing for all of that time. The page says
it on the AIS card and on the guard's bar (tests/ais_stall.js 11). Nothing is commanded on it.

    python tests/ais_heard.py      # exit 0 = pass, 1 = fail   (stdlib only, no feed, no console process)

  1-1f. THE SERVICE'S HEARING CLOCK (ais_service.Source.listen_s, served as `listen_s`): it starts at the first vessel
        report, an error or a stall ends it, and the next report starts it over. A feed that has connected and heard
        nothing is not hearing. A report from the heartbeat box counts: the feed is alive.
  2-2j. THE ANSWER (asv_console._ais_heard_here): heard on a position inside the radius and the window; not heard only
        when a feed was hearing for the whole window; otherwise not known. Silence is never claimed on a guess.
  3-3d. THE CONSOLE SERVES IT in the area of every AIS answer, at sea and on a lake, from everything collected and not
        from what the card's range shows; a test contact is no feed's report; with the service down nothing is said.

PROVEN BY MUTATION: the list is in the handoff entry of 2027-01-01 (HANDOFF_ARCHIVE.md), each fault one change in a
sidecar copy of the program (ASV_APP).
"""

import importlib.util
import json
import math
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


# --- crash guard: a throw outside a check() must still REPORT ---------------------------
def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

# (ASV_APP: a sidecar copy of the program, for a mutation run)
APP = os.environ.get("ASV_APP") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))

fails = 0
ran = 0


def check(name, cond, detail=""):
    global fails, ran
    ran += 1
    try:
        ok = bool(cond() if callable(cond) else cond)
        if callable(detail):
            detail = detail()
    except Exception as e:                        # noqa: BLE001 - a check that throws has failed, and says why
        ok = False
        detail = "THREW %s: %s" % (type(e).__name__, e)
    print(("  ok   " if ok else "  FAIL ") + name + ("   [%s]" % detail if detail else ""))
    if not ok:
        fails += 1


print("Is her own water heard? The service's hearing clock, and the console's answer:")

# ---- 1. the service's hearing clock ------------------------------------------------------------------------------- #
spec = importlib.util.spec_from_file_location("aissvc_heard", os.path.join(APP, "ais_service.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

T = 1_000_000.0


def feed():
    """A push feed over a box off Portsmouth Harbor with Boston Harbor as its heartbeat, connected at T."""
    s = m.AisstreamSource(m.Registry(), key="k", bbox=(-70.9, 42.9, -70.5, 43.2),
                          heartbeat=(-71.10, 42.25, -70.80, 42.42), heartbeat_name="Boston Harbor")
    s._ok("connected")
    s._connected(T)
    return s


a = feed()
never = (a.listen_s(T + 500), a.health(T + 500).get("listen_s", "absent"))
a._heard(T + 10)
first = (a.listen_s(T + 10), a.listen_s(T + 110.25), a.health(T + 110.25).get("listen_s", "absent"))
a._heard(T + 50)                                          # a later report does not move its start
later = (a.listen_s(T + 110), a.health(T + 110).get("listen_s", "absent"), a.health(T + 110)["quiet_s"])
check("1. THE HEARING CLOCK: a feed that has connected and heard nothing is not hearing (None, and served as None); "
      "the first vessel report starts it, a later one does not move its start, and health() serves it in whole seconds "
      "beside quiet_s, which is another thing: 100 s of hearing, 60 s since the last report",
      lambda: never == (None, None) and first == (0.0, 100.25, 100) and later == (100.0, 100, 60),
      lambda: json.dumps({"never": never, "first": first, "later": later}))

b = feed()
b._heard(T + 10)
b._err("the far end hung up")
in_err = b.listen_s(T + 100)
b._ok("connected")
back_ok = b.listen_s(T + 200)                             # connected again, and nothing heard yet
b._heard(T + 300)
after = b.listen_s(T + 350)
b2 = feed()
b2._heard(T + 10)
b2._err("the far end said what is wrong")
b2._heard(T + 150)                                        # a report while it still reads error
still_err = b2.listen_s(T + 160)
b2._ok("connected")
from_report = b2.listen_s(T + 160)
check("1b. AN ERROR ENDS IT: in error it is None, connected again with nothing heard it is still None, and the next "
      "report starts it over from that report - never from the first one. A source that still reads error is not "
      "hearing whatever arrives; once it reads ok it has been hearing since that report",
      lambda: in_err is None and back_ok is None and after == 50.0 and still_err is None and from_report == 10.0,
      lambda: json.dumps({"in_err": in_err, "back_ok": back_ok, "after": after, "still_err": still_err,
                          "from_report": from_report}))

c = feed()
c._heard(T + 10)
short = c.stall_check(T + 10 + m.STALL_S - 1)             # a second short of the stall: still hearing
mid = c.listen_s(T + 10 + m.STALL_S - 1)
stalled = c.stall_check(T + 10 + m.STALL_S)
dry = c.listen_s(T + 10 + m.STALL_S + 5)
c._heard(T + 400)                                          # the report that ends the stall
wet = (c.status["stalled"], c.listen_s(T + 430))
check("1c. A STALL ENDS IT: up to the stall it counts on; stalled it is None; the report that ends the stall starts it "
      "over, so time spent dry is never counted as hearing",
      lambda: short is None and mid == m.STALL_S - 1 and stalled in ("stalled", "reconnect") and dry is None
      and wet == (False, 30.0),
      lambda: json.dumps({"short": short, "mid": mid, "stalled": stalled, "dry": dry, "wet": wet}))


def pos(mmsi, lat, lon):
    return json.dumps({"MessageType": "PositionReport",
                       "MetaData": {"MMSI": mmsi, "latitude": lat, "longitude": lon, "ShipName": "V%d" % mmsi},
                       "Message": {"PositionReport": {"Sog": 9.0, "Cog": 90.0, "TrueHeading": 90, "NavigationalStatus": 0}}})


d = feed()
d._ingest(pos(366000001, 42.35, -71.00))                   # Boston Harbor: the heartbeat box only, no traffic
hb_only = (d.listen_s() is not None, d.reg.count(), d.status["heartbeat"]["reports"])
check("1d. A REPORT FROM THE HEARTBEAT BOX COUNTS AS HEARING, though its vessel is no traffic and no registry holds "
      "her: the feed is alive, which is all this clock says",
      lambda: hb_only == (True, 0, 1), lambda: json.dumps(hb_only))

e = feed()
e._heard(time.time() - 120)                               # hearing for two minutes by the real clock
srvr = ThreadingHTTPServer(("127.0.0.1", 0), m.make_handler(m.Registry(), [e]))
threading.Thread(target=srvr.serve_forever, daemon=True).start()
import urllib.request                                     # noqa: E402
hh = json.loads(urllib.request.urlopen("http://127.0.0.1:%d/health" % srvr.server_address[1], timeout=5).read().decode("utf-8"))
vv = json.loads(urllib.request.urlopen("http://127.0.0.1:%d/vessels" % srvr.server_address[1], timeout=5).read().decode("utf-8"))
srvr.shutdown()
srvr.server_close()
check("1e. THE SERVICE SERVES IT: /health and /vessels carry each source's listen_s, read when asked",
      lambda: all(isinstance(x["sources"]["aisstream"].get("listen_s"), int)
                  and 119 <= x["sources"]["aisstream"]["listen_s"] <= 180 for x in (hh, vv)),
      lambda: json.dumps({"health": hh["sources"]["aisstream"].get("listen_s", "absent"),
                          "vessels": vv["sources"]["aisstream"].get("listen_s", "absent")}))

p = m.DigitrafficSource(m.Registry())
p._ok("3 vessels")
p_before = p.listen_s(T)
p._report(230000001, lat=60.1, lon=24.9, sog=0.0)
p_after = p.listen_s() is not None
check("1f. A POLLED SOURCE HAS THE SAME CLOCK: nothing before its first vessel, hearing from it on",
      lambda: p_before is None and p_after is True, lambda: json.dumps({"before": p_before, "after": p_after}))

# ---- 2. the console's answer -------------------------------------------------------------------------------------- #
# The console module, pointed at a temp state folder before anything reads one (review #16).
from console_state import ConsoleState  # noqa: E402
STATE = ConsoleState()
import asv_console as A  # noqa: E402
A.use_state_dir(STATE.dir)

HER = (43.0700, -70.7100)                                  # off Portsmouth Harbor: open sea to the console
KM, WIN = A.AIS_HEARD_KM, A.AIS_UNHEARD_S


def at_km(east_km, north_km=0.0, **more):
    """A vessel `east_km` east and `north_km` north of her."""
    v = {"lat": HER[0] + north_km / 111.320, "lon": HER[1] + east_km / (111.320 * math.cos(math.radians(HER[0])))}
    v.update(more)
    return v


def hearing(listen_s, **more):
    s = {"state": "ok", "stalled": False, "listen_s": listen_s}
    s.update(more)
    return s


def ask(vessels, sources):
    return A._ais_heard_here(HER[0], HER[1], vessels, sources)


LIVE = {"openwaters": hearing(5000)}
check("2. THE TWO NUMBERS: within 10 nautical miles (18.52 km) of her, in the last 15 minutes",
      lambda: abs(KM - 18.52) < 1e-9 and WIN == 900.0, lambda: "%r km, %r s" % (KM, WIN))

heard = ask([at_km(5, mmsi=1, age=100)], {"openwaters": hearing(10)})
check("2b. HEARD: a position inside the radius and the window says her water is heard, however short a time the feed "
      "has been hearing; the block carries the radius, the window, her age and the feed's hearing time",
      lambda: heard == {"km": 18.52, "window_s": 900.0, "age_s": 100, "listen_s": 10, "unheard": False},
      lambda: json.dumps(heard))

none_long, none_short = ask([], {"openwaters": hearing(WIN)}), ask([], {"openwaters": hearing(WIN - 1)})
check("2c. NOT HEARD, AND ONLY ON A WHOLE WINDOW OF HEARING: no vessel in the radius and a feed hearing for 15 min is "
      "True; one second short of it is None - not known, and nothing is said",
      lambda: none_long["unheard"] is True and none_long["age_s"] is None and none_short["unheard"] is None,
      lambda: json.dumps({"whole": none_long, "short": none_short}))

edge_in, edge_out = ask([at_km(5, mmsi=1, age=WIN)], LIVE), ask([at_km(5, mmsi=1, age=WIN + 1)], LIVE)
check("2d. THE WINDOW'S EDGE: a position 15 min old is heard; one a second older is not, and its age is still told "
      "(a moored vessel the service holds for an hour proves nothing once her reports have stopped)",
      lambda: edge_in["unheard"] is False and edge_out["unheard"] is True and edge_out["age_s"] == WIN + 1,
      lambda: json.dumps({"in": edge_in, "out": edge_out}))

near, far = ask([at_km(KM - 0.1, mmsi=1, age=5)], LIVE), ask([at_km(KM + 0.1, mmsi=1, age=5)], LIVE)
corner = ask([at_km(14, 14, mmsi=1, age=5)], LIVE)         # 19.8 km off: inside the square, outside the circle
check("2e. THE RADIUS IS A CIRCLE: a fresh vessel 100 m inside it is heard, 100 m outside it is not her water, and "
      "one in the corner of the square round it is outside",
      lambda: near["unheard"] is False and far["unheard"] is True and far["age_s"] is None and corner["unheard"] is True,
      lambda: json.dumps({"near": near, "far": far, "corner": corner}))

newest = ask([at_km(3, mmsi=1, age=2000), at_km(6, mmsi=2, age=40), at_km(9, mmsi=3, age=700)], LIVE)
check("2f. THE NEWEST POSITION IN THE RADIUS DECIDES, whatever order the service lists them in",
      lambda: newest["unheard"] is False and newest["age_s"] == 40, lambda: json.dumps(newest))

guess = [ask([at_km(5, mmsi=1)], LIVE), ask([at_km(5, mmsi=1, age="old")], LIVE), ask([at_km(5, mmsi=1, age=True)], LIVE),
         ask([at_km(5, mmsi=1, age=float("nan"))], LIVE)]
nowhere = ask([{"mmsi": 1, "age": 5}, {"mmsi": 2, "lat": "x", "lon": 1, "age": 5}, "not a vessel"], LIVE)
check("2g. SILENCE IS NEVER CLAIMED ON A GUESS: a vessel in the radius whose age cannot be read counts as just heard; "
      "one with no position is nowhere and proves nothing of this water",
      lambda: all(g["unheard"] is False and g["age_s"] == 0 for g in guess) and nowhere["unheard"] is True,
      lambda: json.dumps({"guess": [g["unheard"] for g in guess], "nowhere": nowhere}))

not_hearing = {
    "stalled": ask([], {"openwaters": hearing(5000, stalled=True)}),
    "in error": ask([], {"openwaters": hearing(5000, state="error")}),
    "no listen_s (an older service)": ask([], {"openwaters": {"state": "ok", "stalled": False}}),
    "listen_s true": ask([], {"openwaters": hearing(True)}),
    "listen_s not a number": ask([], {"openwaters": hearing("5000")}),
    "no sources": ask([], {}),
    "sources not a map": ask([], ["openwaters"]),
}
check("2h. A FEED THAT IS NOT HEARING CLAIMS NOTHING: stalled, in error, one that does not say how long it has been "
      "hearing, or none at all - each answers None, with no hearing time",
      lambda: all(v["unheard"] is None and v["listen_s"] is None for v in not_hearing.values()),
      lambda: json.dumps({k: [v["unheard"], v["listen_s"]] for k, v in not_hearing.items()}))

two = ask([], {"openwaters": hearing(120), "nmea-udp-10110": hearing(WIN + 60), "aishub (poll)": hearing(9000, state="error")})
check("2i. OF SEVERAL FEEDS THE ONE HEARING LONGEST IS TAKEN, and one in error is not counted however long it says",
      lambda: two["unheard"] is True and two["listen_s"] == WIN + 60, lambda: json.dumps(two))

was = (A.AIS_COLLECT_RADIUS_KM, A.AIS_UNHEARD_S)
try:
    A.AIS_COLLECT_RADIUS_KM = 8.0
    small = (ask([at_km(7, mmsi=1, age=5)], LIVE), ask([at_km(9, mmsi=1, age=5)], LIVE))
    A.AIS_COLLECT_RADIUS_KM = was[0]
    A.AIS_UNHEARD_S = 0.0
    off = ask([], LIVE)
finally:
    A.AIS_COLLECT_RADIUS_KM, A.AIS_UNHEARD_S = was
check("2j. WHERE LESS THAN THE RADIUS IS COLLECTED, THE COLLECTED RADIUS IS THE ONE LOOKED IN AND SAID; and a window "
      "of 0 turns the question off (no block at all)",
      lambda: small[0]["km"] == 8.0 and small[0]["unheard"] is False and small[1]["unheard"] is True and off is None,
      lambda: json.dumps({"small": small, "off": off}))

# ---- 3. the console serves it in every AIS answer ------------------------------------------------------------------ #
STUB = {"vessels": [], "sources": {"openwaters": hearing(5000)}, "down": False}


class Stub(BaseHTTPRequestHandler):
    def do_GET(self):
        if STUB["down"]:
            self.send_response(503)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        body = json.dumps({"ok": True, "vessels": STUB["vessels"], "count": len(STUB["vessels"]),
                           "sources": STUB["sources"]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


stub = ThreadingHTTPServer(("127.0.0.1", 0), Stub)
threading.Thread(target=stub.serve_forever, daemon=True).start()
base_was, tests_was = A.AIS_BASE, list(A.AIS_TEST_CONTACTS)
ERIE = (42.14, -80.08)                                     # inside a Great Lake's box: the whole lake, no range filter
try:
    A.AIS_BASE = "http://127.0.0.1:%d" % stub.server_address[1]
    # Boston Harbor's traffic, 80 km off: collected, far outside the card's 5 nm and outside the radius
    STUB["vessels"] = [at_km(-25, -78, mmsi=10 + k, age=3, sog=0.0) for k in range(4)]
    quiet = A.ais_traffic(*HER)
    STUB["vessels"] = STUB["vessels"] + [at_km(12, mmsi=99, age=30, sog=7.0)]     # 6.5 nm off: beyond the card's 5 nm
    beyond_card = A.ais_traffic(*HER)
    check("3. AT SEA THE AREA CARRIES IT, FROM EVERYTHING COLLECTED: four vessels 80 km off and none in the radius is "
          "not heard, with the card empty; a vessel 12 km off - beyond the card's 5 nm, inside the radius - is heard, "
          "with the card still empty",
          lambda: quiet["area"]["heard"]["unheard"] is True and quiet["area"]["shown"] == 0 and quiet["area"]["collected"] == 4
          and beyond_card["area"]["heard"] == {"km": 18.52, "window_s": 900.0, "age_s": 30, "listen_s": 5000, "unheard": False}
          and beyond_card["area"]["shown"] == 0,
          lambda: json.dumps({"quiet": quiet["area"], "beyond_card": beyond_card["area"]}))

    STUB["vessels"] = [dict(lat=ERIE[0] + 0.5, lon=ERIE[1] + 1.5, mmsi=20, age=3)]          # 135 km down the lake
    lake_far = A.ais_traffic(*ERIE)
    STUB["vessels"] = STUB["vessels"] + [dict(lat=ERIE[0] + 0.05, lon=ERIE[1], mmsi=21, age=60)]   # 5.6 km off
    lake_near = A.ais_traffic(*ERIE)
    check("3b. ON A LAKE TOO, where the whole lake is shown: a vessel 135 km down the lake is on the card and is not "
          "her water; one 5.6 km off is",
          lambda: lake_far["area"]["mode"] == "lake" and lake_far["area"]["shown"] == 1
          and lake_far["area"]["heard"]["unheard"] is True
          and lake_near["area"]["heard"]["unheard"] is False and lake_near["area"]["heard"]["age_s"] == 60,
          lambda: json.dumps({"far": lake_far["area"], "near": lake_near["area"]}))

    STUB["vessels"] = []
    A.AIS_TEST_CONTACTS.append({"mmsi": 990000001, "lat": HER[0] + 0.01, "lon": HER[1], "sog": 0.0, "cog": 0.0,
                                "name": "TEST 1", "src": "test", "cat": "test"})
    with_test = A.ais_traffic(*HER)
    check("3c. A TEST CONTACT IS NO FEED'S REPORT: placed 1 km from her, it is on the card and her water is still "
          "not heard",
          lambda: with_test["area"]["shown"] == 1 and with_test["vessels"][0]["src"] == "test"
          and with_test["area"]["heard"]["unheard"] is True and with_test["area"]["heard"]["age_s"] is None,
          lambda: json.dumps(with_test["area"]))
    del A.AIS_TEST_CONTACTS[:]

    STUB["down"] = True
    down = A.ais_traffic(*HER)
    STUB["down"] = False
    STUB["sources"] = {"openwaters": {"state": "ok", "stalled": False}}                      # a service of an older build
    older = A.ais_traffic(*HER)
    check("3d. WITH THE SERVICE DOWN NOTHING IS SAID OF IT (the answer is not ok and its area has no block); and a "
          "service that does not serve listen_s is answered None",
          lambda: down["ok"] is False and "heard" not in down["area"] and older["area"]["heard"]["unheard"] is None,
          lambda: json.dumps({"down": down["area"], "older": older["area"]}))
finally:
    A.AIS_BASE = base_was
    A.AIS_TEST_CONTACTS[:] = tests_was
    stub.shutdown()
    stub.server_close()

print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails else ("\nall checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
