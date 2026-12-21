"""tests/ais_stall.py - A FEED CONNECTED BUT NOT POPULATING IS SAID, AND RETRIED EVERY MINUTE (Andy, 2026-10-20: "generate an
alert when the AIS card is not populating even though its connected to the given service. Force retry connection every
minute if this condition persists." The page half - the card's state and the alert - is tests/ais_stall.js.)

A push feed can hold its connection open and deliver nothing. ais_service.py measures it on the DATA clock: connected, and
no vessel report for STALL_S (60 s - measured, a healthy feed in the console's subscription box is never that quiet: New
Castle and Lewes about a report a second, Cape Canaveral, the sparsest, silences up to 30 s). Then the source is
`stalled`, says so, and drops and remakes its connection once each connection has had STALL_RETRY_S, until a vessel
arrives. The checks, in process (stdlib, no network):

  1. stall_check, pure, on an injected clock: nothing before a connection; populating is not stalled; 59 s quiet is not;
     60 s is "stalled" - flagged, timed, the note saying it - but a connection younger than its minute is not dropped;
     one that has had its minute is ("reconnect", the try counted), and the next is given its own minute;
  2. the DATA clock across reconnects: a far end that accepts and hangs up every 2 s still reads stalled at 60 s;
  3. a vessel report clears the stall and its count; an error is its own state - never "stalled";
  4. health() serves `quiet_s` read now, with `stalled` and `stall_retries`; a poll source (never connected) has none;
  5. the REAL aisstream loop, through a scripted fake socket, on shrunk constants: a silent subscription is dropped and
     remade again and again, each old socket CLOSED before the next connects (never two open at once), the status stalled
     with the tries counted; then one vessel frame - ingested, the stall cleared;
  6. the service's own /health and /vessels serve it (make_handler on a free port).
  7. THE WAIT DOUBLES (the corrective plan of 2026-12-21, item 3; Andy's decision: 60 s doubling to a 15 min cap, reset on
     the first vessel report): 60, 120, 240, 480 s, then 900 s; served as stall_wait_s; 7.5 h of silence makes 33
     reconnects, where the fixed minute made 454 on 2026-12-20; a vessel report starts the next stall at 60 s again;
  8. THE HEARTBEAT: a box of busy water near the operating area, subscribed beside it unless the operating box holds it
     whole. A vessel heard only there stamps the data clock and is counted, and never reaches the registry or /vessels -
     not traffic; one heard in both boxes is traffic, and counted; health() serves it with its own quiet_s;
  8b. ... so a live feed over an empty operating area is never stalled, and a dead one still is at a minute;
  8c. the real loop: the subscription carries both boxes, and a heartbeat frame ends a stall with the registry empty;
  9. build_sources hands --heartbeat to the aisstream source, and a box that is not W,S,E,N is said and not used.
  PROVEN BY MUTATION (7-9) on a sidecar copy, 16 of 16 caught: the wait never doubling -> 1, 7; no cap -> 5, 7; the fixed
  minute kept -> 1, 7; a vessel keeping the count -> 3, 5, 7, 8c, or the wait -> 7; the next wait not served -> 1, 7; the
  heartbeat box not subscribed -> 8, 8c, 9, or subscribed inside the area -> 8; a heartbeat-only vessel registered -> 8,
  8b, 8c, or off the data clock -> 8, 8b, 8c; the area's vessels kept out too -> 8; static data placed nowhere -> 8; a
  both-boxes report not counted -> 8; the heartbeat's clock not served -> 8; build_sources dropping it -> 9; a box west
  past east taken -> 9.

    python tests/ais_stall.py      # exit 0 = pass, 1 = fail   (stdlib only)
"""
import importlib.util
import json
import os
import queue
import socket
import sys
import threading
import time
import urllib.request


# A throw outside a check would end the process with no FAIL line, which a mutation run reads as SURVIVED. Report it
# instead, in this suite's own format (tests/turn_geometry.js 30 holds every suite to this).
def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-500:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
spec = importlib.util.spec_from_file_location("aissvc_stall", os.path.join(APP, "ais_service.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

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
        detail = "THREW %s: %s" % (type(e).__name__, e)
    print(("  ok   " if ok else "  FAIL ") + name + ("   [%s]" % detail if detail else ""))
    if not ok:
        fails += 1


print("A feed connected but not populating:")
S, R = m.STALL_S, m.STALL_RETRY_S


def fresh():
    s = m.AisstreamSource(m.Registry(), key="k", bbox=(-71, 42, -70, 43))
    s._ok("connected")
    return s


# ---- 1. stall_check, pure --------------------------------------------------------------------------------------- #
T = 1_000_000.0
a = m.AisstreamSource(m.Registry(), key="k")
never = a.stall_check(T + 500)                                       # never connected: nothing to be dry on
a._ok("connected"); a._connected(T)
at59 = a.stall_check(T + S - 1)
at60 = a.stall_check(T + S)                                          # dry a minute; the connection is a minute old too
st60 = dict(a.status)
b = fresh(); b._connected(T); b._connected(T + S - 5)                # reconnected 5 s before the minute was up
young = b.stall_check(T + S)                                         # stalled - but this connection has not had its minute
old = b.stall_check(T + S - 5 + R)                                   # ... now it has
r_old = b.status["stall_retries"]
b._connected(T + S - 5 + R + 1)                                      # the forced reconnect made
nxt = [b.stall_check(T + S - 5 + R + 1 + k) for k in (10, 2 * R - 1, 2 * R)]
check("1. stall_check: nothing before a connection; 59 s dry is not stalled; 60 s is - flagged, timed, the note saying "
      "so with the wait and the tries - and the connection dropped only once IT has had its minute; the next one gets "
      "twice that (7)",
      lambda: never is None and at59 is None and at60 == "reconnect" and st60["stalled"] is True
              and st60["stall_since"] == T + S and st60["stall_retries"] == 1 and st60["stall_wait_s"] == 2 * R
              and "no vessel report for 60 s - reconnecting after 60 s, each wait twice the last up to 900 s (0 so far)"
              in st60["note"]
              and young == "stalled" and old == "reconnect" and r_old == 1
              and nxt == ["stalled", "stalled", "reconnect"] and b.status["stall_retries"] == 2,
      lambda: json.dumps({"never": never, "at59": at59, "at60": at60, "st60": st60, "young": young, "old": old,
                          "next": nxt, "r_old": r_old, "retries": b.status["stall_retries"]}))

# ---- 2. the DATA clock across reconnects ------------------------------------------------------------------------- #
h = fresh()
seen = []
for k in range(0, 64, 2):                                            # accepts, hangs up, reconnects - every 2 s
    h._connected(T + k)
    seen.append(h.stall_check(T + k + 1))
check("2. A FAR END THAT ACCEPTS AND HANGS UP EVERY 2 s STILL READS STALLED at a minute: the quiet is timed from the "
      "last vessel (or the first connection), not from the last reconnect - which never lets a connection reach its "
      "minute, so it is flagged but not dropped (it is already being remade)",
      lambda: all(x is None for x in seen[:29]) and seen[-1] == "stalled" and h.status["stalled"] is True
              and h.quiet_s(T + 63) == 63,
      lambda: json.dumps({"seen": seen, "quiet": h.quiet_s(T + 63)}))

# ---- 3. a vessel clears it; an error is its own state ---------------------------------------------------------- #
c = fresh(); c._connected(time.time() - 200)
c.stall_check(); c.stall_check()                                     # stalled, and (an old connection) retried
before = dict(c.status)
c._report(366999999, lat=43.0, lon=-70.7)
after = dict(c.status)
quiet_after = c.health()["quiet_s"]
e = fresh(); e._connected(T)
e.stall_check(T + S)
e._err("aisstream: Api Key Is Not Valid")
err_st = dict(e.status)
err_look = e.stall_check(T + 10 * S)
check("3. A VESSEL CLEARS IT - stalled false, its time and its tries back to 0, the data clock at 0 s; AN ERROR IS ITS "
      "OWN STATE: the error clears the stalled flag and the next look stays out of it (the card says 'feed error')",
      lambda: before["stalled"] and before["stall_retries"] >= 1
              and after["stalled"] is False and after["stall_since"] == 0 and after["stall_retries"] == 0
              and quiet_after == 0 and err_st["state"] == "error" and err_st["stalled"] is False and err_look is None,
      lambda: json.dumps({"before": before, "after": after, "quiet_after": quiet_after, "error": err_st, "look": err_look}))

# ---- 4. the served status ----------------------------------------------------------------------------------------- #
g = fresh(); g._connected(time.time() - 75); g.stall_check()
srv = g.health()
poll = m.DigitrafficSource(m.Registry()).health()
check("4. health() SERVES the data clock read now - quiet_s (75 s here) - with stalled and stall_retries, so the page needs "
      "no clock of its own; a poll source, never connected, has quiet_s null and is never stalled",
      lambda: srv["quiet_s"] in (75, 76) and srv["stalled"] is True and srv["stall_retries"] == 1
              and poll["quiet_s"] is None and poll["stalled"] is False,
      lambda: json.dumps({"served": srv, "poll": poll}))

# ---- 5. the real loop, through a scripted fake socket ------------------------------------------------------------ #
# shrunk: the loop's logic, not its minute - and no doubling here (the cap at the first wait): 7 is the doubling
m.STALL_S, m.STALL_RETRY_S, m.STALL_RETRY_MAX_S, m.STALL_PAUSE_S = 0.4, 0.4, 0.4, 0.05
script = queue.Queue()
LOG = {"open": 0, "max_open": 0, "connects": 0, "closed": 0, "subs": 0}


class FakeWS:
    def __init__(self, url, timeout=30):
        self.timeout, self.open = timeout, False

    def connect(self):
        LOG["connects"] += 1
        LOG["open"] += 1
        LOG["max_open"] = max(LOG["max_open"], LOG["open"])
        self.open = True

    def send_text(self, t):
        if json.loads(t).get("APIKey"):
            LOG["subs"] += 1

    def recv_text(self):
        try:
            step = script.get(timeout=0.05)                          # silence unless the test feeds a frame
        except queue.Empty:
            raise socket.timeout()
        return step

    def close(self):
        if self.open:
            self.open = False
            LOG["open"] -= 1
            LOG["closed"] += 1


m.WSClient = FakeWS
m.AisstreamSource.READ_S = 0.05
reg = m.Registry()
src = m.AisstreamSource(reg, key="test-key", bbox=(-71, 42, -70, 43))
threading.Thread(target=src.run, daemon=True).start()
t0 = time.time()
while time.time() - t0 < 2.5 and LOG["connects"] < 4:
    time.sleep(0.02)
dry = dict(src.status, quiet=src.quiet_s())
frame = {"MessageType": "PositionReport", "MetaData": {"MMSI": 366999001, "latitude": 42.5, "longitude": -70.5,
                                                       "ShipName": "TEST"},
         "Message": {"PositionReport": {"Sog": 3.0, "Cog": 90.0, "TrueHeading": 90, "NavigationalStatus": 0}}}
script.put(json.dumps(frame))
t1 = time.time()
while time.time() - t1 < 2.0 and src.status.get("stalled"):
    time.sleep(0.02)
wet = dict(src.status)
got = reg.snapshot()
check("5. THE REAL LOOP: a silent subscription is dropped and remade again and again (4 connections, each subscribed), "
      "every old socket CLOSED before the next connects - never two open at once - the status stalled with the tries "
      "counted; then one vessel frame: ingested, and the stall and its count cleared",
      lambda: LOG["connects"] >= 4 and LOG["subs"] == LOG["connects"] and LOG["max_open"] == 1
              and LOG["closed"] >= LOG["connects"] - 1 and dry["stalled"] is True and dry["stall_retries"] >= 3
              and "reconnecting after" in dry["note"] and dry["state"] == "ok"
              and wet["stalled"] is False and wet["stall_retries"] == 0 and wet["note"].startswith("connected")
              and "reconnecting" not in wet["note"]
              and [v["mmsi"] for v in got] == [366999001],
      lambda: json.dumps({"log": LOG, "dry": dry, "wet": wet, "vessels": [v["mmsi"] for v in got]}))

# ---- 6. the service's own HTTP serves it -------------------------------------------------------------------------- #
from http.server import ThreadingHTTPServer                           # noqa: E402
held = fresh(); held._connected(time.time() - 90); held.stall_check()
srvr = ThreadingHTTPServer(("127.0.0.1", 0), m.make_handler(m.Registry(), [held]))
threading.Thread(target=srvr.serve_forever, daemon=True).start()
port = srvr.server_address[1]
hh = json.loads(urllib.request.urlopen("http://127.0.0.1:%d/health" % port, timeout=5).read().decode("utf-8"))
vv = json.loads(urllib.request.urlopen("http://127.0.0.1:%d/vessels" % port, timeout=5).read().decode("utf-8"))
srvr.shutdown()
check("6. THE SERVICE SERVES IT: /health and /vessels carry the source's stalled, stall_retries and quiet_s (read when "
      "asked), which the console's /api/ais passes to the page whole",
      lambda: all(x["sources"]["aisstream"]["stalled"] is True and x["sources"]["aisstream"]["quiet_s"] >= 90
                  and x["sources"]["aisstream"]["stall_retries"] >= 0 for x in (hh, vv)),
      lambda: json.dumps({"health": hh["sources"], "vessels": vv["sources"]}))

# ---- 7. the wait doubles, to a cap, and starts over ------------------------------------------------------------- #
m.STALL_S, m.STALL_RETRY_S, m.STALL_RETRY_MAX_S, m.STALL_PAUSE_S = S, R, 900.0, 1.0      # the real values again


def run_dry(src, t0, span, step=10.0):
    """The read loop's looks every `step` s (READ_S) over `span` s of silence from a connection made at t0: when each
    reconnect is made (at once: the pause aside), and the wait served for the connection made after it."""
    src._connected(t0)
    at, waits, t = [], [], t0
    while t < t0 + span:
        t += step
        if src.stall_check(t) == "reconnect":
            at.append(round(t - t0))
            waits.append(src.status["stall_wait_s"])
            src._connected(t)
    return at, waits


d = fresh()
times7, served7 = run_dry(d, T, 7.5 * 3600)
gaps7 = [b_ - a_ for a_, b_ in zip([0] + times7, times7)]
tv = T + 7.5 * 3600 + 5
d._heard(tv)                                                       # one vessel
after7 = dict(d.status)
d._connected(tv)
again7 = [d.stall_check(tv + S - 1), d.stall_check(tv + S)]
check("7. THE WAIT DOUBLES TO 15 MIN: reconnects after 60, 120, 240, 480 s, then every 900 s, each wait served "
      "(stall_wait_s) for the connection made; 7.5 h of silence is 33 reconnects (454 at a fixed minute, 2026-12-20); a "
      "vessel report clears the count and the wait, and the next stall's first reconnect is at 60 s again",
      lambda: gaps7[:6] == [60, 120, 240, 480, 900, 900] and set(gaps7[4:]) == {900} and len(times7) == 33
              and served7[:5] == [120, 240, 480, 900, 900] and set(served7[3:]) == {900}
              and after7["stalled"] is False and after7["stall_retries"] == 0 and after7["stall_wait_s"] == 0
              and again7 == [None, "reconnect"],
      lambda: json.dumps({"gaps": gaps7[:8], "n": len(times7), "served": served7[:6], "after": after7, "again": again7}))

# ---- 8. the heartbeat ------------------------------------------------------------------------------------------- #
AREA = (-71.0, 42.0, -70.0, 43.0)                                  # the operating box (W, S, E, N)
HB_OUT = (-74.2, 40.45, -73.85, 40.75)                             # New York Harbor: outside it
HB_IN = (-70.9, 42.2, -70.7, 42.4)                                 # a box inside it
HB_OVER = (-71.1, 42.25, -70.8, 42.42)                             # Boston Harbor: across its west edge


def pos(mmsi, lat, lon):
    return json.dumps({"MessageType": "PositionReport",
                       "MetaData": {"MMSI": mmsi, "latitude": lat, "longitude": lon, "ShipName": "V%d" % mmsi},
                       "Message": {"PositionReport": {"Sog": 9.0, "Cog": 90.0, "TrueHeading": 90, "NavigationalStatus": 0}}})


def static(mmsi, lat=None, lon=None):
    meta = {"MMSI": mmsi, "ShipName": "S%d" % mmsi}
    if lat is not None:
        meta.update(latitude=lat, longitude=lon)
    return json.dumps({"MessageType": "ShipStaticData", "MetaData": meta,
                       "Message": {"ShipStaticData": {"Type": 70, "Name": "S%d" % mmsi}}})


out8 = m.AisstreamSource(m.Registry(), key="k", bbox=AREA, heartbeat=HB_OUT, heartbeat_name="New York Harbor")
in8 = m.AisstreamSource(m.Registry(), key="k", bbox=AREA, heartbeat=HB_IN, heartbeat_name="inside")
over8 = m.AisstreamSource(m.Registry(), key="k", bbox=AREA, heartbeat=HB_OVER, heartbeat_name="Boston Harbor")
none8 = m.AisstreamSource(m.Registry(), key="k", bbox=AREA)
boxes8 = {"out": out8.boxes, "in": in8.boxes, "over": over8.boxes, "none": none8.boxes}
out8._ok("connected")
out8._ingest(pos(1001, 40.6, -74.0))                               # heard only in the heartbeat box
hb_only = {"reg": [v["mmsi"] for v in out8.reg.snapshot()], "reports": out8.status["reports"],
           "last": out8.status["last_report"] > 0, "hb": dict(out8.status["heartbeat"])}
out8._ingest(static(1001, 40.6, -74.0))                            # her static data, MetaData placing her there
out8._ingest(pos(1002, 42.5, -70.5))                               # in the operating box: traffic
over8._ok("connected")
over8._ingest(pos(2001, 42.3, -70.9))                              # in both boxes: traffic, and the heartbeat's
over8._ingest(pos(2002, 42.3, -71.05))                             # in the heartbeat box only (west of the area)
out8._ingest(static(1003))                                         # no place known at all: as before, merged
reg8 = sorted(out8.reg._v)
served8 = out8.health()["heartbeat"]
snap_over = [v["mmsi"] for v in over8.reg.snapshot()]
hb_over = over8.status["heartbeat"]["reports"]
check("8. THE HEARTBEAT: subscribed beside the operating box when outside it or across its edge, not when the box holds it "
      "whole; a vessel heard only in it stamps the data clock and is counted - never in the registry or the snapshot, "
      "her static data neither; one in both boxes is traffic and counted; health() serves it with its own quiet_s",
      lambda: boxes8["out"] == [[[42.0, -71.0], [43.0, -70.0]], [[40.45, -74.2], [40.75, -73.85]]]
              and boxes8["over"][1] == [[42.25, -71.1], [42.42, -70.8]] and len(boxes8["in"]) == 1
              and len(boxes8["none"]) == 1 and "heartbeat" not in none8.status
              and hb_only["reg"] == [] and hb_only["reports"] == 0 and hb_only["last"] and hb_only["hb"]["reports"] == 1
              and reg8 == [1002, 1003] and out8.status["heartbeat"]["reports"] == 2
              and served8["name"] == "New York Harbor" and served8["box"] == list(HB_OUT) and served8["quiet_s"] == 0
              and snap_over == [2001] and hb_over == 2,
      lambda: json.dumps({"boxes": boxes8, "hb_only": hb_only, "reg": reg8, "served": served8, "over": snap_over,
                          "hb_over": hb_over}))

# ---- 8b. a live feed over an empty operating box is not stalled; a dead one is -------------------------------------- #
clock = [T]
_real_time = m.time
m.time = type("FakeTime", (), {"time": staticmethod(lambda: clock[0]), "strftime": staticmethod(time.strftime),
                               "sleep": staticmethod(time.sleep), "monotonic": staticmethod(time.monotonic)})
try:
    e8 = m.AisstreamSource(m.Registry(), key="k", bbox=AREA, heartbeat=HB_OUT, heartbeat_name="New York Harbor")
    e8._ok("connected")
    e8._connected(T)
    looks_live = []
    for k in range(1, 61):                                         # 10 min: a heartbeat report every 20 s, none in the area
        clock[0] = T + 10 * k
        if k % 2 == 0:
            e8._ingest(pos(3000 + k, 40.6, -74.0))
        looks_live.append(e8.stall_check(clock[0]))
    live8 = {"looks": sorted(set(map(str, looks_live))), "reg": e8.reg.snapshot(), "stalled": e8.status["stalled"],
             "quiet": e8.health(clock[0])["quiet_s"], "hb": e8.health(clock[0])["heartbeat"]["reports"]}
    t_dead = clock[0]
    looks_dead = []
    for k in range(1, 8):                                          # then nothing at all: the feed has stopped
        clock[0] = t_dead + 10 * k
        looks_dead.append(e8.stall_check(clock[0]))
    dead8 = {"looks": looks_dead, "stalled": e8.status["stalled"], "hb_quiet": e8.health(clock[0])["heartbeat"]["quiet_s"]}
finally:
    m.time = _real_time
check("8b. A LIVE FEED OVER AN EMPTY OPERATING AREA IS NOT STALLED: ten minutes of heartbeat reports and nothing in the area "
      "never read stalled, and nothing reaches the registry; A DEAD FEED STILL IS: with the heartbeat silent too it is "
      "stalled a minute after its last report (and, its connection older than a minute, remade), and the heartbeat's own "
      "clock says how long",
      lambda: live8["looks"] == ["None"] and live8["reg"] == [] and live8["stalled"] is False and live8["quiet"] <= 10
              and live8["hb"] == 30
              and looks_dead[:5] == [None] * 5 and looks_dead[5] == "reconnect" and dead8["stalled"] is True
              and dead8["hb_quiet"] == 70,
      lambda: json.dumps({"live": live8, "dead": dead8}))

# ---- 8c. the real loop: both boxes subscribed, a heartbeat frame ends a stall -------------------------------------- #
m.STALL_S, m.STALL_RETRY_S, m.STALL_RETRY_MAX_S, m.STALL_PAUSE_S = 0.4, 0.4, 0.4, 0.05
for k_ in ("open", "max_open", "connects", "closed", "subs"):
    LOG[k_] = 0
LOG["boxes"] = None
script8c = queue.Queue()     # its own, read on its own thread: 5's loop still runs, and makes its sockets from WSClient too


class FakeWS8c(FakeWS):
    def send_text(self, t):
        super().send_text(t)
        if threading.current_thread().name == "src8c":
            LOG["boxes"] = json.loads(t).get("BoundingBoxes")

    def recv_text(self):
        if threading.current_thread().name != "src8c":
            return super().recv_text()
        try:
            return script8c.get(timeout=0.05)
        except queue.Empty:
            raise socket.timeout()


m.WSClient = FakeWS8c
reg8c = m.Registry()
src8c = m.AisstreamSource(reg8c, key="test-key", bbox=AREA, heartbeat=HB_OUT, heartbeat_name="New York Harbor")
threading.Thread(target=src8c.run, name="src8c", daemon=True).start()
t0 = time.time()
while time.time() - t0 < 2.5 and not src8c.status.get("stalled"):
    time.sleep(0.02)
dry8c = dict(src8c.status)
script8c.put(pos(4001, 40.6, -74.0))                               # a heartbeat vessel
t1 = time.time()
while time.time() - t1 < 2.0 and src8c.status.get("stalled"):
    time.sleep(0.02)
wet8c = dict(src8c.status, heartbeat=dict(src8c.status["heartbeat"]))
check("8c. THE REAL LOOP: the subscription carries the operating box and the heartbeat's; a heartbeat frame on a stalled "
      "feed ends the stall and its count, and nothing reaches the registry",
      lambda: LOG["boxes"] == [[[42.0, -71.0], [43.0, -70.0]], [[40.45, -74.2], [40.75, -73.85]]]
              and dry8c["stalled"] is True and wet8c["stalled"] is False and wet8c["stall_retries"] == 0
              and wet8c["heartbeat"]["reports"] == 1 and reg8c.snapshot() == [],
      lambda: json.dumps({"boxes": LOG["boxes"], "dry": dry8c, "wet": wet8c, "reg": reg8c.snapshot()}))
m.STALL_S, m.STALL_RETRY_S, m.STALL_RETRY_MAX_S, m.STALL_PAUSE_S = S, R, 900.0, 1.0


# ---- 9. build_sources hands it on ------------------------------------------------------------------------------- #
class Args9:
    source = "aisstream"
    bbox = "-71,42,-70,43"
    aisstream_key = "TESTKEY"
    aishub_user = ""
    nmea = None
    heartbeat = "-74.2,40.45,-73.85,40.75"
    heartbeat_name = "New York Harbor"


said9 = []
_real_say = m._say
m._say = lambda msg, err=True: said9.append(str(msg))
try:
    good9 = m.build_sources(m.Registry(), Args9())
    bad = Args9()
    bad.heartbeat = "-74.2,40.45,-73.85"
    bad9 = m.build_sources(m.Registry(), bad)
    flip = Args9()
    flip.heartbeat = "-73.85,40.45,-74.2,40.75"                    # west of east: not a box
    flip9 = m.build_sources(m.Registry(), flip)
finally:
    m._say = _real_say
check("9. build_sources HANDS --heartbeat TO THE aisstream SOURCE, named; a box that is not W,S,E,N (three numbers, or "
      "west past east) is said and not used, and the source still runs",
      lambda: len(good9) == 1 and good9[0].heartbeat == (-74.2, 40.45, -73.85, 40.75)
              and good9[0].status["heartbeat"]["name"] == "New York Harbor" and len(good9[0].boxes) == 2
              and len(bad9) == 1 and bad9[0].heartbeat is None and len(flip9) == 1 and flip9[0].heartbeat is None
              and sum("is not W,S,E,N - no heartbeat" in x for x in said9) == 2
              and any(x.startswith("[ais] heartbeat: New York Harbor") for x in said9),
      lambda: json.dumps(said9))

print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails else ("\nall checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
