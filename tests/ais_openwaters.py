"""tests/ais_openwaters.py - the Open Waters AIS source (ais_service.py OpenwatersSource), and what `auto` picks.

Open Waters AIS is a network of volunteer receivers and open feeds read over a WebSocket with no key. The frames below
have the shape of ones recorded from its stream (New York Harbor and the Gulf of Maine), with made-up vessels. Nothing
here reaches the network: the source's socket is a scripted stand-in, and the two checks of the WebSocket client itself
talk to a server this suite runs on the loopback address.

  1      what is asked for: each box as [minLat, minLon, maxLat, maxLon], the heartbeat's beside it, and the snapshot
  2-2c   a position is AGED FROM ITS REPORT'S OWN TIME, a relayed one minutes old included; the codes for "not
         available"; an older position arriving later does not move her back
  3-3c   NO TIME, NO POSITION: a report whose time cannot be read is counted and not taken; a time ahead is now,
         and what follows it is still news
  4-4b   her position is the message's own: the network's last known place is not taken for it
  5-5d   particulars: message 5, both parts of message 24, message 19; a replayed one moves no position
  6      what is passed by: aids to navigation, base stations, a message marked not valid, a bad MMSI, a bad frame
  7-7e   THE NEWS RULE: a replay does not stamp the data clock, so a feed that only replays reads stalled
  8-8b   the heartbeat: its vessels are counted and never traffic
  9-9f   the credit lines: of the positions held, each once, lapsing with them, never a far end's raw text, and
         the network's own line for a position that names none
  10     the welcome frame: its limits are kept and the name of the connection is not
  11-11h the connection: the waits after a failure, a close, a refusal and an error frame, what resets them, and
         a note that keeps its wait where the far end's words are long
  12-12b who it says it is: the User-Agent, with a contact only where one is given
  13     the time reader
  14-14b the WebSocket client: an HTTP status at the handshake, and the code of a close
  15-15d build_sources: what `auto` picks, what is skipped and said, and the heartbeat said once
  16     the service's /vessels serves the credit lines with the feed's status

Run:  python tests/ais_openwaters.py

PROVEN BY MUTATION (a sidecar copy of the tree, one change at a time, the baseline passing there first; each change
fails the checks named, and none ends the suite instead). 39 of 39:
  the subscription's boxes written W,S,E,N; the snapshot not asked for ............ 1
  the position stamped "now" instead of its report's time ......................... 2, 2c
  a speed of 102.3 taken as a speed ............................................... 2b
  an untimed position stamped as just heard; a time with no zone read as UTC ...... 3
  a time ahead left ahead ......................................................... 3c
  the network's last known place taken as her position; a 0, 0 position taken ..... 4
  a type of 0 clearing a known type ............................................... 5
  an invalid part of message 24 read .............................................. 5b
  a message marked not valid taken ................................................ 6
  every event stamping the data clock; an old state of a new vessel read as news .. 7b, 7c, 7e
  a heartbeat vessel put in the registry, or not counted on the heartbeat ......... 8, 8b
  the network's own credit line said beside a longer one .......................... 9
  the credit of a position that was not taken ..................................... 9b
  the credit lines never lapsing .................................................. 9c
  the credit lines not flattened .................................................. 9e
  a position whose event names no credit left uncredited .......................... 9f
  the welcome frame kept whole .................................................... 10
  the old socket left open ........................................................ 11
  the backoff reset at a connection instead of at its first event ................. 11b
  the first event not starting the waits over ..................................... 11c
  a Retry-After not honored; a refusal's wait not doubling; no word on a 403 ...... 11d
  an error frame ignored; the numbers that explain an area refusal left out ....... 11e
  a close for policy read as an ordinary close .................................... 11f
  a quiet connection never looked at .............................................. 11g
  the far end's words not cut to the room a note has .............................. 11h
  the contact not cut down to an address's characters; other words after it ....... 12
  a line break let through in a header ............................................ 14
  the close's code not kept ....................................................... 14b
  `auto` picking aisstream where a key is found ................................... 15
  the source built without an area ................................................ 15b
"""
import base64
import hashlib
import importlib.util
import json
import os
import socket
import struct
import sys
import threading
import time
import urllib.request
from http.server import ThreadingHTTPServer


# A throw outside a check would end the process with no FAIL line, which a mutation run reads as SURVIVED. Report it
# instead, in this suite's own format (tests/turn_geometry.js 30 holds every suite to this).
def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-700:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
spec = importlib.util.spec_from_file_location("aissvc_openwaters", os.path.join(APP, "ais_service.py"))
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
    print(("  ok   " if ok else "  FAIL ") + name + ("   [%s]" % str(detail)[:900] if detail else ""))
    if not ok:
        fails += 1


said = []
m._say = said.append                    # what the service would print: kept, and read by the checks that ask
RealClient = m.WSClient                 # the service's own WebSocket client, before any check scripts one in its place

print("The Open Waters AIS source:")

# The three kinds of credit line the stream was recorded naming: its own receivers, a relayed pool, and an open government
# feed, whose line is terms in words with an abbreviation in brackets (its wording here is made up).
OW = "Open Waters AIS (https://openwaters.io/ais/)"
HUB = OW + ". AISHub (https://www.aishub.net)"
NLOD = (OW + ". Data delivered by an open government feed. Contains data under a national license for open government data "
        "(NLOD) distributed by a coastal administration.")
BOX = (-71.0, 42.0, -70.0, 43.0)                    # the operating box, W, S, E, N
HEARTBEAT = (-74.20, 40.45, -73.85, 40.75)          # busy water elsewhere
NOW = float(int(time.time()))                       # whole seconds, as most of the stream's times are


def stamp(t):
    """Epoch seconds as the stream writes a time: RFC 3339, UTC."""
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))


def position(mmsi, t, lat=42.5, lon=-70.5, sog=8.3, cog=50.2, hdg=54, nav=0, credit=OW, kind="PositionReport", **top):
    """A position report event, in the shape recorded. `t` is epoch seconds, or the text to send as its time."""
    body = {"MessageID": 1, "RepeatIndicator": 0, "UserID": mmsi, "Valid": True, "NavigationalStatus": nav,
            "RateOfTurn": 0, "Sog": sog, "PositionAccuracy": True, "Longitude": lon, "Latitude": lat, "Cog": cog,
            "TrueHeading": hdg, "Timestamp": 26, "Raim": False, "CommunicationState": 0}
    frame = {"type": "event", "id": "0123abcd", "time": stamp(t) if isinstance(t, (int, float)) else t,
             "source": "station:ed25519:TEST", "license": "CC0-1.0", "attribution": credit, "station": "TEST",
             "channel": "A", "nmea": ["!AIVDM,1,1,,A,TEST,0*00"], "mmsi": mmsi, "msg_type": kind, "lat": lat,
             "lon": lon, "message": body, "synthesized": False}
    frame.update(top)
    return frame


def particulars(mmsi, t, name="TEST TRADER", ship_type=70, **top):
    """A ship static data event (message 5), which carries no position of its own."""
    body = {"MessageID": 5, "UserID": mmsi, "Valid": True, "AisVersion": 0, "ImoNumber": 9000001,
            "CallSign": "TEST1", "Name": name, "Type": ship_type, "Dimension": {"A": 163, "B": 20, "C": 14, "D": 18},
            "FixType": 1, "Eta": {"Month": 12, "Day": 31, "Hour": 15, "Minute": 0}, "MaximumStaticDraught": 10.4,
            "Destination": "TESTPORT", "Dte": False, "Spare": False}
    frame = {"type": "event", "id": "4567ef01", "time": stamp(t), "source": "aishub", "license": "aishub-terms",
             "attribution": HUB, "mmsi": mmsi, "msg_type": "ShipStaticData", "message": body, "synthesized": True}
    frame.update(top)
    return frame


def class_b_part(mmsi, t, part, **fields):
    """A Class B static data report (message 24): part "A" carries the name, part "B" the type, call sign and size."""
    report_a = {"Valid": part == "A", "Name": fields.get("name", "") if part == "A" else fields.get("stray_name", "")}
    report_b = {"Valid": part == "B", "ShipType": fields.get("ship_type", 0), "VendorIDName": "TST",
                "CallSign": fields.get("callsign", ""), "Dimension": fields.get("dim", {"A": 0, "B": 0, "C": 0, "D": 0}),
                "FixType": 1, "Spare": 0}
    return {"type": "event", "id": "89ab2345", "time": stamp(t), "source": "udp:TEST", "license": "CC0-1.0",
            "attribution": OW, "mmsi": mmsi, "msg_type": "StaticDataReport",
            "message": {"MessageID": 24, "UserID": mmsi, "Valid": True, "PartNumber": part == "B",
                        "ReportA": report_a, "ReportB": report_b}, "synthesized": False}


def source(**kw):
    kw.setdefault("bbox", BOX)
    kw.setdefault("heartbeat", HEARTBEAT)
    kw.setdefault("heartbeat_name", "New York Harbor")
    return m.OpenwatersSource(m.Registry(), **kw)


def held(src):
    """What the registry serves, by MMSI."""
    return {v["mmsi"]: v for v in src.reg.snapshot()}


# ---- 1. what is asked for ----------------------------------------------------------------------------------------- #
s1 = source()
inside = source(heartbeat=(-70.8, 42.2, -70.4, 42.6))            # a heartbeat the operating box already holds
alone = source(heartbeat=None)
check("1. the subscription names each box as [minLat, minLon, maxLat, maxLon] - the operating box, then the heartbeat's "
      "unless the operating box holds it - asks for the snapshot, and the area is the boxes' square degrees",
      lambda: s1.subscription() == {"type": "subscribe", "snapshot": True,
                                    "bbox": [[42.0, -71.0, 43.0, -70.0], [40.45, -74.20, 40.75, -73.85]]}
              and len(inside.subscription()["bbox"]) == 1 and len(alone.subscription()["bbox"]) == 1
              and abs(s1.asked_area() - (1.0 + 0.35 * 0.30)) < 1e-9 and abs(alone.asked_area() - 1.0) < 1e-9,
      lambda: json.dumps([s1.subscription(), s1.asked_area()]))

# ---- 2. a position is aged from its report's own time ----------------------------------------------------------- #
s2 = source()
took2 = s2._event(position(367000001, NOW - 87, lat=42.51, lon=-70.52, credit=HUB), NOW)
v2 = held(s2).get(367000001, {})
check("2. A POSITION IS AGED FROM ITS REPORT'S OWN TIME: one relayed 87 s after it was transmitted is held 87 s old, at "
      "the message's own place, with her speed, course, heading and status, and named as this feed's",
      lambda: took2 is True and 85 <= v2["age"] <= 95 and v2["lat"] == 42.51 and v2["lon"] == -70.52
              and v2["sog"] == 8.3 and v2["cog"] == 50.2 and v2["heading"] == 54 and v2["nav"] == 0
              and v2["src"] == "openwaters" and abs(v2["obs_t"] - (NOW - 87)) < 1.5,
      lambda: json.dumps(v2))

s2._event(position(367000002, NOW - 1, sog=102.3, cog=360, hdg=511,
                   kind="StandardClassBPositionReport"), NOW)
v2b = held(s2).get(367000002, {})
check("2b. the codes for 'not available' are no value: a speed of 102.3, a course of 360 and a heading of 511",
      lambda: v2b.get("lat") == 42.5 and v2b.get("sog") is None and v2b.get("cog") is None
              and v2b.get("heading") is None and v2b["age"] <= 4,
      lambda: json.dumps(v2b))

s2._event(position(367000001, NOW - 2, lat=42.60, lon=-70.40), NOW)             # a live report, 2 s old
s2._event(position(367000001, NOW - 300, lat=42.10, lon=-70.90), NOW)            # ... and then a replay 5 min old
v2c = held(s2).get(367000001, {})
check("2c. an OLDER position arriving after a newer one does not move her back: the replay of a state five minutes old "
      "leaves the live report's place and age",
      lambda: v2c["lat"] == 42.60 and v2c["lon"] == -70.40 and v2c["age"] <= 5,
      lambda: json.dumps({k: v2c.get(k) for k in ("lat", "lon", "age")}))

# ---- 3. no time, no position ------------------------------------------------------------------------------------ #
s3 = source()
for n3, bad_time in enumerate(["2026-12-29T02:11:32", None, "yesterday", NOW - 1]):         # no zone; none; words; a number
    s3._event(dict(position(367000010 + n3, NOW - 1), time=bad_time), NOW)
check("3. NO TIME, NO POSITION: a report whose time has no zone, is missing, is words or is a bare number is counted and "
      "not taken - never stamped as just heard - and the quiet note says how many",
      lambda: held(s3) == {} and s3.status["untimed"] == 4 and "4 position report(s)" in s3._quiet_note()
              and "could not read" in s3._quiet_note() and source()._quiet_note().startswith("connected; no vessels"),
      lambda: json.dumps([list(held(s3)), s3.status["untimed"], s3._quiet_note()]))

s3._event(position(367000020, NOW + 500), NOW)                                              # a far clock running fast
v3b = held(s3).get(367000020, {})
check("3b. a time AHEAD of this clock is now, not the future: she is held as just heard",
      lambda: v3b.get("age") is not None and v3b["age"] <= 3 and v3b["obs_t"] <= NOW + 0.001,
      lambda: json.dumps(v3b))

s3c = source()
s3c._connected(NOW)
s3c._event(position(367000021, NOW + 500), NOW)                        # a far clock running fast ...
s3c._event(position(367000021, NOW + 4), NOW + 5)                      # ... and her next report, timed rightly
check("3c. ... and what FOLLOWS a time ahead is still news: her next report stamps the data clock, where a time kept "
      "ahead would have made every later report of hers older than the last one for the eight minutes it ran ahead",
      lambda: s3c.status["last_report"] == NOW + 5 and dict(s3c._newest) == {367000021: NOW + 4},
      lambda: json.dumps([s3c.status["last_report"] - NOW, {k: v - NOW for k, v in s3c._newest.items()}]))

# ---- 4. her position is the message's own ----------------------------------------------------------------------- #
s4 = source()
s4._event(position(367000030, NOW - 3, lat=91, lon=181, **{"position_at": stamp(NOW - 900)}), NOW)   # the message has none
s4._event(dict(position(367000031, NOW - 3, lat=91, lon=181), lat=42.7, lon=-70.3), NOW)             # rebuilt, no position_at
s4._event(position(367000032, NOW - 3, lat=0, lon=0), NOW)                                           # an unset receiver
earlier = position(367000030, NOW - 3, lat=91, lon=181, **{"position_at": stamp(NOW - 900)})
earlier.update(lat=42.2, lon=-70.2)                                  # the network's last known place, 15 minutes old
s4._event(earlier, NOW)
h4 = held(s4)
check("4. HER POSITION IS THE MESSAGE'S OWN: where the message carries none, the network's last known place (marked "
      "position_at, from an earlier message) is not taken for it; the frame's own place is read only when it is this "
      "message's; and 0, 0 is no position",
      lambda: 367000030 not in h4 and 367000032 not in h4 and h4[367000031]["lat"] == 42.7
              and h4[367000031]["lon"] == -70.3,
      lambda: json.dumps({k: [v["lat"], v["lon"]] for k, v in h4.items()}))

# ---- 5. particulars ---------------------------------------------------------------------------------------------- #
s5 = source()
s5._event(position(367000040, NOW - 5, lat=42.30, lon=-70.70), NOW)
s5._event(particulars(367000040, NOW - 36000, lat=40.0, lon=-60.0, **{"position_at": stamp(NOW - 36010)}), NOW)
s5._event(particulars(367000041, NOW - 36000), NOW)                                # a vessel known by her particulars alone
v5 = dict(held(s5).get(367000040, {}))
s5._event(particulars(367000040, NOW - 2, name="", ship_type=0), NOW)              # a later one with nothing in it
v5z = held(s5).get(367000040, {})
check("5. her particulars are read from message 5 - name, type, size, destination, IMO number and call sign - a "
      "replayed one ten hours old moves neither her position nor its age, a vessel known by particulars alone is not "
      "served, and a type of 0 ('not available') does not clear the type she is known by",
      lambda: v5["name"] == "TEST TRADER" and v5["type"] == 70 and v5["cat"] == "cargo" and v5["length"] == 183.0
              and v5["beam"] == 32.0 and v5["dest"] == "TESTPORT" and v5["imo"] == 9000001
              and v5["callsign"] == "TEST1" and v5["lat"] == 42.30 and v5["lon"] == -70.70 and v5["age"] <= 8
              and 367000041 not in held(s5) and v5z["type"] == 70 and v5z["name"] == "TEST TRADER",
      lambda: json.dumps(v5))

s5._event(position(367000042, NOW - 4, kind="StandardClassBPositionReport"), NOW)
s5._event(class_b_part(367000042, NOW - 4, "B", ship_type=37, callsign="TESTB", dim={"A": 12, "B": 10, "C": 3, "D": 2},
                       stray_name="GHOST"), NOW)
after_b = dict(held(s5).get(367000042, {}))
s5._event(class_b_part(367000042, NOW - 3, "A", name="TEST YACHT", ship_type=99, callsign="WRONG"), NOW)
after_a = held(s5).get(367000042, {})
check("5b. message 24 comes in two parts and only the valid one is read: part B gives her type, call sign and size and "
      "no name, though a name sits in its unused half; part A names her and changes none of the rest",
      lambda: after_b["type"] == 37 and after_b["cat"] == "pleasure" and after_b["callsign"] == "TESTB"
              and after_b["length"] == 22.0 and after_b["beam"] == 5.0 and not after_b.get("name")
              and after_a["name"] == "TEST YACHT" and after_a["type"] == 37 and after_a["callsign"] == "TESTB",
      lambda: json.dumps([after_b, after_a]))

extended = position(367000043, NOW - 2, lat=42.4, lon=-70.6, kind="ExtendedClassBPositionReport")
extended["message"].update(Name="TEST LAUNCH@@@", Type=52, Dimension={"A": 8, "B": 7, "C": 2, "D": 2})
s5._event(extended, NOW)
v5c = held(s5).get(367000043, {})
check("5c. message 19 gives a position and her particulars together",
      lambda: v5c["lat"] == 42.4 and v5c["name"] == "TEST LAUNCH" and v5c["type"] == 52 and v5c["length"] == 15.0,
      lambda: json.dumps(v5c))

check("5d. the reader of message 24 by itself: (name, type, particulars) of the valid part, and nothing of neither",
      lambda: m._static_from_class_b({"ReportA": {"Valid": True, "Name": "ABLE@@"}, "ReportB": {"Valid": False}})
              == ("ABLE", None, {})
              and m._static_from_class_b({"ReportA": None, "ReportB": "x"}) == (None, None, {}),
      lambda: json.dumps(m._static_from_class_b({"ReportA": {"Valid": True, "Name": "ABLE@@"}})))

# ---- 6. what is passed by ---------------------------------------------------------------------------------------- #
s6 = source()
aid = position(993670001, NOW - 1, kind="AidsToNavigationReport")
base = position(3660001, NOW - 1, kind="BaseStationReport")
not_valid = position(367000050, NOW - 1)
not_valid["message"]["Valid"] = False
no_body = dict(position(367000051, NOW - 1), message="text")
passed = [s6._event(f, NOW) for f in (aid, base, not_valid, no_body, position(0, NOW - 1), position(True, NOW - 1),
                                      position("367000052", NOW - 1))]
kinds6 = [s6._frame(raw, NOW) for raw in ("not json", "[1, 2]", '{"type": "pong"}', "17",
                                         json.dumps(position(367000053, NOW - 1)))]
check("6. passed by, and nothing of them held: an aid to navigation, a base station, a message its decoder marked not "
      "valid, a message that is not a body, an MMSI of 0, of true or of text - and a frame that is not JSON, not an "
      "object, or of a kind this source does not know is no frame at all",
      lambda: passed == [False] * 7 and kinds6 == [None, None, None, None, "event"]
              and list(held(s6)) == [367000053] and s6.status["reports"] == 1,
      lambda: json.dumps([passed, kinds6, list(held(s6)), s6.status["reports"]]))

# ---- 7. the news rule -------------------------------------------------------------------------------------------- #
S = m.STALL_S
s7 = source()
s7._ok("connected")
s7._connected(NOW)
state = position(367000060, NOW - 10)
s7._event(state, NOW)
first = s7.status["last_report"]
check("7. a report newer than any heard from her stamps the DATA clock, the one the stall check reads",
      lambda: first == NOW, lambda: str(first))

s7._event(state, NOW + 30)                                                    # the same state, replayed by a reconnect
s7._event(particulars(367000061, NOW - 36000), NOW + 30)                      # a state ten hours old, of a vessel new to us
check("7b. A REPLAY IS NOT NEWS: the same state sent again 30 s later does not stamp the data clock, and neither does a "
      "ten-hour-old state of a vessel never heard before - though both are merged like any report",
      lambda: s7.status["last_report"] == NOW and s7.status["reports"] == 3,
      lambda: json.dumps([s7.status["last_report"] - NOW, s7.status["reports"]]))

for at in (40, 50, 59):
    s7._event(state, NOW + at)
stalled7 = s7.stall_check(NOW + S)
check("7c. so a feed whose reconnects only replay the same states READS STALLED at a minute, and its connection is "
      "dropped to be made again",
      lambda: stalled7 == "reconnect" and s7.status["stalled"] is True and s7.health(NOW + S)["quiet_s"] == S,
      lambda: json.dumps([stalled7, s7.status["stalled"], s7.health(NOW + S)["quiet_s"]]))

s7._event(position(367000060, NOW + S + 4), NOW + S + 5)                      # she reports again
check("7d. ... and the next report that is news ends the stall",
      lambda: s7.status["last_report"] == NOW + S + 5 and s7.status["stalled"] is False
              and s7.stall_check(NOW + S + 6) is None,
      lambda: json.dumps([s7.status["last_report"] - NOW, s7.status["stalled"]]))

s7e = source()
s7e._connected(NOW)
s7e._event(position(367000062, NOW - 10), NOW)
remembered = dict(s7e._newest)
s7e._tidy(NOW + m.OpenwatersSource.NEWS_HORIZON_S + 100)                      # an hour and more with nothing from her
forgotten = dict(s7e._newest)
s7e._event(position(367000062, NOW - 10), NOW + m.OpenwatersSource.NEWS_HORIZON_S + 100)
check("7e. a vessel not heard for an hour is forgotten by the news rule, and her old state replayed after that is still "
      "not news: nothing older than the horizon ever is",
      lambda: 367000062 in remembered and forgotten == {} and s7e.status["last_report"] == NOW,
      lambda: json.dumps([list(remembered), list(forgotten), s7e.status["last_report"] - NOW]))

# ---- 8. the heartbeat -------------------------------------------------------------------------------------------- #
s8 = source()
s8._connected(NOW)
s8._event(position(367000070, NOW - 1, lat=40.60, lon=-74.00, credit=NLOD), NOW)          # in the heartbeat box only
hb8 = dict(s8.status["heartbeat"])
check("8. a vessel heard only in the heartbeat box is counted there, stamps the data clock, and is NOT traffic: no "
      "registry holds her, she is no report of the area's, and her credit is not shown for a vessel that is not",
      lambda: held(s8) == {} and hb8["reports"] == 1 and hb8["last"] == NOW and s8.status["reports"] == 0
              and s8.status["last_report"] == NOW and s8.status["credits"] == [],
      lambda: json.dumps([list(held(s8)), hb8, s8.status["reports"], s8.status["credits"]]))

s8._event(position(367000071, NOW - 1), NOW + 1)                                          # in the operating box
check("8b. a vessel in the operating box is traffic and does not count on the heartbeat",
      lambda: list(held(s8)) == [367000071] and s8.status["heartbeat"]["reports"] == 1 and s8.status["reports"] == 1,
      lambda: json.dumps([list(held(s8)), s8.status["heartbeat"]]))

# ---- 9. the credit lines ----------------------------------------------------------------------------------------- #
s9 = source()
s9._event(position(367000080, NOW - 1, credit=OW), NOW)
only_own = list(s9.status["credits"])
s9._event(position(367000081, NOW - 90, credit=HUB), NOW)
s9._event(position(367000082, NOW - 2, credit=NLOD), NOW)
three = list(s9.status["credits"])
check("9. the credit lines of the positions held are served, each once and in a steady order - and the network's own "
      "line is not said twice once a line that begins with it is there",
      lambda: only_own == [OW] and three == sorted([HUB, NLOD]) and s9.health(NOW)["credits"] == three,
      lambda: json.dumps([only_own, three]))

s9b = source()
s9b._event(particulars(367000083, NOW - 5), NOW)                             # particulars alone: nothing is shown of her
s9b._event(position(367000084, "no time", credit=HUB), NOW)                  # a position that was not taken
check("9b. only a position that is taken brings its credit: not particulars alone, and not a position refused for its "
      "time",
      lambda: s9b.status["credits"] == [] and list(held(s9b)) == [],
      lambda: json.dumps([s9b.status["credits"], list(held(s9b))]))

s9f = source()
for n9f, no_credit in enumerate((None, 7, "", " \r\n\x00 ")):
    s9f._event(dict(position(367000070 + n9f, NOW - 1), attribution=no_credit), NOW)
unnamed = position(367000075, NOW - 1)
del unnamed["attribution"]
s9f._event(unnamed, NOW)
check("9f. NOTHING FROM THIS FEED IS SHOWN UNCREDITED: a taken position whose event names no credit - the field "
      "missing, empty, or not text - is credited to the network itself, in the words its stream uses for its own "
      "receivers",
      lambda: s9f.status["credits"] == [OW] and m.OpenwatersSource.NETWORK_CREDIT == OW and len(held(s9f)) == 5,
      lambda: json.dumps([s9f.status["credits"], sorted(held(s9f))]))

hold = m.OpenwatersSource.CREDIT_HOLD_S
s9._event(position(367000080, NOW + hold - 10, credit=OW), NOW + hold - 10)   # the network's own receivers, heard again
s9._tidied_at = 0
s9._tidy(NOW + hold + 30)
check("9c. a credit line LAPSES once no position that carried it can still be shown (an hour, the longest a moored "
      "vessel is kept): the relayed lines go, and the line still in use stays",
      lambda: s9.status["credits"] == [OW] and hold == m.STATIONARY_TTL,
      lambda: json.dumps([s9.status["credits"], hold]))

s9d = source()
s9d._event(position(367000086, NOW - 1, credit="Line one\r\nSet-Cookie: x\x00\x07 " + "y" * 400), NOW)
for n9 in range(12):
    s9d._event(position(367000087, NOW - 1 + n9 * 0.01, credit="Feed %02d (https://example.org/%d)" % (n9, n9)), NOW + n9)
flat = [c for c in s9d.status["credits"] if c.startswith("Line one")]
check("9d. a credit line is a far end's text: it is kept as one line of printable characters no longer than 300, and no "
      "more than eight lines are held, the ones longest unused making room",
      lambda: len(s9d.status["credits"]) == m.OpenwatersSource.CREDITS_MAX == 8 and flat == []
              and all(len(c) <= 300 and "\n" not in c and "\r" not in c and "\x00" not in c for c in s9d.status["credits"])
              and "Feed 11 (https://example.org/11)" in s9d.status["credits"]
              and m._credit_lines(["b", "a", "a", "a and more", 7, ""]) == ["a and more", "b"],
      lambda: json.dumps(s9d.status["credits"]))

s9e = source()
s9e._event(position(367000088, NOW - 1, credit="Line one\r\nSet-Cookie: x\x00\x07 " + "y" * 400), NOW)
check("9e. ... the flattened line itself: one line, its control characters gone, cut at 300",
      lambda: len(s9e.status["credits"]) == 1 and s9e.status["credits"][0].startswith("Line one Set-Cookie: x y")
              and len(s9e.status["credits"][0]) == 300,
      lambda: json.dumps(s9e.status["credits"]))

# ---- 10. the welcome frame --------------------------------------------------------------------------------------- #
ADDRESS = "2001:db8:1234:5678::9abc"                                           # a documentation address, as its `sub`
s10 = source()
kind10 = s10._frame(json.dumps({"type": "welcome", "sub": "anon:" + ADDRESS, "role": "anonymous",
                                "terms": "https://openwaters.io/terms/",
                                "limits": {"conns": 2, "rate": 20, "area": 100, "mmsis": 10, "publish": False,
                                           "connects_per_min": 10}}), NOW)
everything = json.dumps(s10.health(NOW)) + repr(sorted((k, repr(v)) for k, v in vars(s10).items() if k != "reg"))
check("10. the welcome frame's limits are kept, and the name it gives the connection - for a connection without a token "
      "the network address it came from - is kept nowhere: not in the status served, not on the source",
      lambda: kind10 == "welcome" and s10._limits.get("area") == 100 and ADDRESS not in everything
              and "anon:" not in everything and s10._frame('{"type": "welcome", "limits": "many"}', NOW) == "welcome"
              and s10._limits == {},
      lambda: everything[:300])

# ---- 11. the connection: waits, refusals, closes ------------------------------------------------------------------ #
class Stop(BaseException):
    """Ends a scripted run: not an Exception, so the source's own handler cannot swallow it."""


TIMEOUT = object()                       # a script step: the read times out
real_time = m.time


class Clock:
    """The service's clock for a scripted run: sleeps are recorded and pass at once."""

    def __init__(self, at):
        self.at, self.waits = at, []

    def time(self):
        return self.at

    def sleep(self, seconds):
        self.waits.append(seconds)
        self.at += seconds

    def __getattr__(self, name):
        return getattr(real_time, name)


class Scripted:
    """The source's socket, scripted: `plan` is a list of connections, each ("fail", exception) or ("frames", [frames],
    close code, close reason). A frame is text, TIMEOUT, or None for a close. A run ends when the plan does."""
    plan, made, clock = [], [], None

    def __init__(self, url, timeout=30, headers=None):
        if not Scripted.plan:
            raise Stop()
        self.url, self.timeout, self.headers = url, timeout, headers
        self.step = Scripted.plan.pop(0)
        self.frames = list(self.step[1]) if self.step[0] == "frames" else []
        self.close_code = self.step[2] if len(self.step) > 2 else None
        self.close_reason = self.step[3] if len(self.step) > 3 else ""
        self.sent, self.closed = [], False
        self.open_before = sum(1 for other in Scripted.made if not other.closed)     # sockets still open when this is made
        Scripted.made.append(self)

    def connect(self):
        if self.step[0] == "fail":
            raise self.step[1]

    def send_text(self, text):
        self.sent.append(json.loads(text))

    def recv_text(self):
        if not self.frames:
            raise Stop()
        frame = self.frames.pop(0)
        if frame is TIMEOUT:
            Scripted.clock.at += self.timeout
            raise socket.timeout()
        return frame

    def close(self):
        self.closed = True


def run(plan, **kw):
    """Run a source over a scripted plan of connections. Returns (source, the waits it slept, the sockets it made)."""
    Scripted.plan, Scripted.made, Scripted.clock = list(plan), [], Clock(NOW)
    m.time, m.WSClient = Scripted.clock, Scripted
    src = source(**kw)
    try:
        src.run()
    except Stop:
        pass
    finally:
        m.time = real_time
    return src, Scripted.clock.waits, Scripted.made


WELCOME = json.dumps({"type": "welcome", "sub": "anon:" + ADDRESS, "role": "anonymous",
                      "limits": {"conns": 2, "rate": 20, "area": 100}})


def live(mmsi=367000090):
    """A live event for a scripted run: stamped a second before the scripted clock's `NOW`."""
    return json.dumps(position(mmsi, NOW - 1))


down = OSError("the network is down")
src11, waits11, made11 = run([("fail", down)] * 7)
check("11. a connection that fails is tried again after 5 s, then twice the last wait up to a minute - never at once - "
      "each try sends the subscription first, and the old socket is closed before the next is made",
      lambda: waits11 == [5, 10, 20, 40, 60, 60, 60] and src11.status["state"] == "error"
              and all(sock.closed and sock.open_before == 0 for sock in made11),
      lambda: json.dumps([waits11, src11.status["state"], [s.open_before for s in made11]]))

src11b, waits11b, made11b = run([("frames", [WELCOME, None])] * 4)
check("11b. A FAR END THAT ACCEPTS AND HANGS UP is not a tight loop: a connection alone does not start the waits over, "
      "so they still grow - and each connection asked for its boxes before anything else",
      lambda: waits11b == [5, 10, 20, 40] and src11b.status["closes"] == 4
              and all(sock.sent == [src11b.subscription()] for sock in made11b),
      lambda: json.dumps([waits11b, src11b.status["closes"]]))

src11c, waits11c, _ = run([("fail", down), ("fail", down), ("frames", [WELCOME, live(), None]), ("fail", down)])
check("11c. the waits start over once a connection has brought an event: 5 and 10 s after two failures, then 5 s again "
      "after the connection that carried data closed, and 10 s after the failure that follows",
      lambda: waits11c == [5, 10, 5, 10] and list(held(src11c)) == [367000090],
      lambda: json.dumps(waits11c))

refusals = [("fail", m.WSRefused("HTTP/1.1 429 Too Many Requests", 429, 120.0, "rate limited")),
            ("fail", m.WSRefused("HTTP/1.1 429 Too Many Requests", 429, None, "too many streams")),
            ("fail", m.WSRefused("HTTP/1.1 403 Forbidden", 403, None, "a User-Agent is required")),
            ("fail", m.WSRefused("HTTP/1.1 429 Too Many Requests", 429, 100000.0, "")),
            ("fail", m.WSRefused("HTTP/1.1 429 Too Many Requests", 429, 1.0, ""))]
src11d, waits11d, _ = run(refusals[:3])
note403 = src11d.status["note"]
_, waits_all, _ = run(refusals)
src_named, _, _ = run(refusals[:3], contact="https://example.org/boat")
check("11d. A REFUSAL AT THE HANDSHAKE WAITS AS IT IS TOLD: the far end's Retry-After is honored whole (120 s; a day at "
      "most; never under 5 s), and with none the wait is a minute and doubles - and a 403 with no contact set says "
      "what Open Waters asks of a client, which a source with a contact does not",
      lambda: waits11d == [120, 120, 240] and waits_all == [120, 120, 240, 86400, 5]
              and src11d.status["state"] == "error" and "(403)" in note403 and "a User-Agent is required" in note403
              and "trying again in 240 s" in note403 and "AIS_CONTACT" in note403 and "--ais-contact" in note403
              and "(--contact here)" in note403
              and "contact" not in src_named.status["note"].lower(),
      lambda: json.dumps([waits11d, waits_all, note403]))

ERROR = json.dumps({"error": "bbox not allowed for this key", "type": "error"})
wide = (-90.0, 20.0, -60.0, 50.0)                                              # 900 square degrees
src11e, waits11e, made11e = run([("frames", [WELCOME, ERROR, live()])] * 2, bbox=wide, heartbeat=None)
check("11e. AN ERROR FRAME IS A REFUSAL, said in the far end's words with the two numbers that explain it, and the "
      "connection is given up: nothing more is read from it, and the next is asked for after a minute, then two",
      lambda: waits11e == [60, 120] and src11e.status["state"] == "error"
              and "bbox not allowed for this key" in src11e.status["note"]
              and "asks for 900 square degrees and this connection allows 100" in src11e.status["note"]
              and held(src11e) == {} and all(sock.closed and len(sock.frames) == 1 for sock in made11e),
      lambda: json.dumps([waits11e, src11e.status["note"]]))

src11f, waits11f, _ = run([("frames", [WELCOME, live(), None], 1008, "client too slow"),
                           ("frames", [WELCOME, live(367000091), None], 1001, "going away")])
check("11f. A CLOSE FOR POLICY (1008) IS A REFUSAL - the feed's error, with the far end's reason, and a minute before "
      "the next try - while any other close is a connection to make again after the short wait, and no error",
      lambda: waits11f == [60, 5] and src11f.status["closes"] == 2 and src11f.status["state"] == "ok"
              and "1001 going away" in src11f.status["note"]
              and any("1008 client too slow" in line for line in said),
      lambda: json.dumps([waits11f, src11f.status["state"], src11f.status["note"]]))

quiet = [WELCOME, live()] + [TIMEOUT] * 8
src11g, waits11g, made11g = run([("frames", quiet), ("frames", [WELCOME])])
check("11g. a connection that goes quiet is not an error: it is held, looked at on every read timeout, and after a "
      "minute with no news it reads stalled and is dropped for a new one, after the stall's own short pause",
      lambda: waits11g == [m.STALL_PAUSE_S] and src11g.status["stalled"] is True and made11g[0].closed
              and src11g.status["state"] == "ok" and src11g.status["stall_retries"] == 1,
      lambda: json.dumps([waits11g, src11g.status["stalled"], src11g.status["state"], src11g.status["note"]]))

# A far end with a great deal to say: its answer to a refused handshake fills the 160 characters kept of it, its error
# frame is longer than a note, and its reason for a close is as long as a close frame can carry.
LONG = "The request was refused because " + "a very long explanation follows, " * 9
src11d2, _, _ = run([("fail", m.WSRefused("HTTP/1.1 403 Forbidden", 403, None, LONG[:160]))])
src11d3, _, _ = run([("frames", [WELCOME, json.dumps({"type": "error", "error": LONG}), live()])], bbox=wide,
                    heartbeat=None)
src11d4, _, _ = run([("frames", [WELCOME, live(), None], 1008, LONG[:123])])
long_notes = [src.status["note"] for src in (src11d2, src11d3, src11d4)]
check("11h. THE WORDS AN OPERATOR CAN ACT ON ARE NEVER THE ONES CUT: a note is one line of the card, and where the far "
      "end has more to say than fits, its words are cut - never the wait before the next try, the two numbers that "
      "explain a subscription refused for its area, or what to set where it asks for a contact. The log holds the far "
      "end's words whole",
      lambda: all(len(note) <= m.NOTE_MAX_CHARS and "trying again in 60 s" in note
                  and "The request was refused because" in note for note in long_notes)
              and "(403)" in long_notes[0] and "--ais-contact on the console" in long_notes[0]
              and "asks for 900 square degrees and this connection allows 100" in long_notes[1]
              and long_notes[2].startswith("openwaters: closed the connection (1008 The request")
              and any(LONG[:160] in line and "(403)" in line for line in said)
              and any(" ".join(LONG.split())[:160] in line and "900 square degrees" in line for line in said),
      lambda: json.dumps([[len(note) for note in long_notes], long_notes]))

# ---- 12. who it says it is --------------------------------------------------------------------------------------- #
_, _, made12 = run([("frames", [WELCOME])])
_, _, made12c = run([("frames", [WELCOME])], contact="  https://example.org/my-boat\r\nX-Injected: 1 (\"x\") ")
agent12c = made12c[0].headers["User-Agent"]
check("12. WHO IT SAYS IT IS: with no contact set the User-Agent is the service's generic one and nothing is made up "
      "for it; with one it names the contact, cut down to the characters an address is written with - nothing that "
      "could end the header or the comment it sits in",
      lambda: made12[0].headers == {"User-Agent": m.UA["User-Agent"]} and made12[0].url == m.OpenwatersSource.URL
              and agent12c == "ais-service/1.0 (https://example.org/my-boatX-Injected:1x)"
              and m._user_agent("someone@example.org") == "ais-service/1.0 (someone@example.org)"
              and m._clean_contact("") is None and m._clean_contact("()\r\n \"'<>") is None
              and len(m._clean_contact("a" * 500)) == 120
              and m._clean_contact("someone@example.org") == "someone@example.org",
      lambda: json.dumps([made12[0].headers, agent12c]))


class Flags:
    source = "auto"
    bbox = "-71,42,-70,43"
    aisstream_key = ""
    aishub_user = ""
    aishub_transport = "http"            # the member pool's poll alone: one source, named "aishub"
    nmea = None
    opencpn_host = "127.0.0.1"
    opencpn_port = 10110
    heartbeat = ""
    heartbeat_name = ""
    contact = ""


saved_env = {k: os.environ.pop(k, None) for k in ("AIS_CONTACT", "AISSTREAM_KEY", "AISHUB_USER")}
saved_persisted = m._win_persisted_env
m._win_persisted_env = lambda name: None                 # hermetic: this PC's own settings decide nothing here
saved_keyfile = m.resolve_aisstream_key
by_flag, none_set = Flags(), Flags()
by_flag.contact = " https://example.org/flag "
os.environ["AIS_CONTACT"] = "https://example.org/env"
from_flag, from_env = m.resolve_contact(by_flag), m.resolve_contact(none_set)
del os.environ["AIS_CONTACT"]
m._win_persisted_env = lambda name: "https://example.org/kept" if name == "AIS_CONTACT" else None
from_kept = m.resolve_contact(none_set)
m._win_persisted_env = lambda name: None
check("12b. the contact is the flag's, else $AIS_CONTACT's, else the value kept for this account - and none where none "
      "of them is set",
      lambda: from_flag == "https://example.org/flag" and from_env == "https://example.org/env"
              and from_kept == "https://example.org/kept" and m.resolve_contact(none_set) is None,
      lambda: json.dumps([from_flag, from_env, from_kept, m.resolve_contact(none_set)]))

# ---- 13. the time reader ----------------------------------------------------------------------------------------- #
whole = m._rfc3339_time("2026-12-29T02:11:32Z")
check("13. the time reader takes the stream's forms - whole seconds, a fraction to the nanosecond, an offset - as the "
      "same instant, and refuses a time with no zone, a month of 13, the 30th of February, an hour of 24, and anything "
      "that is not text",
      lambda: whole == 1798510292.0
              and abs(m._rfc3339_time("2026-12-29T02:11:32.657952243Z") - (whole + 0.657952243)) < 1e-6
              and m._rfc3339_time("2026-12-29T03:11:32+01:00") == whole
              and m._rfc3339_time("2026-12-28T21:11:32-05:00") == whole
              and m._rfc3339_time("2026-12-29t02:11:32z") == whole
              and all(m._rfc3339_time(bad) is None for bad in
                      ("2026-12-29T02:11:32", "2026-13-29T02:11:32Z", "2026-02-30T02:11:32Z", "2026-12-29T24:11:32Z",
                       "2026-12-29 02:11:32Z", "", None, 1798510292, ["2026-12-29T02:11:32Z"])),
      lambda: json.dumps([whole, m._rfc3339_time("2026-12-29T03:11:32+01:00")]))

# ---- 14. the WebSocket client: a refusal at the handshake, and a close's code -------------------------------------- #
class NoTls:
    """Stands in for the ssl module in these two checks: the loopback server below speaks no TLS."""

    @staticmethod
    def create_default_context():
        return NoTls()

    def wrap_socket(self, raw, server_hostname=None):
        return raw


real_ssl = m.ssl
m.ssl = NoTls
Client, Refused = RealClient, m.WSRefused                                 # the service's own client, not the scripted one
asked = {}


def serve_once(answer):
    """A loopback server for one connection: reads the request's head, then `answer(connection, head)`."""
    listener = socket.socket()
    listener.bind(("127.0.0.1", 0))
    listener.listen(1)

    def work():
        connection, _ = listener.accept()
        head = b""
        while b"\r\n\r\n" not in head:
            head += connection.recv(4096)
        answer(connection, head.decode("latin1"))
        connection.close()
        listener.close()

    threading.Thread(target=work, daemon=True).start()
    return listener.getsockname()[1]


def refuse(connection, head):
    asked["refused"] = head
    body = b'{"error": "rate limited"}'
    connection.sendall(b"HTTP/1.1 429 Too Many Requests\r\nRetry-After: 30\r\nContent-Type: application/json\r\n"
                       b"Content-Length: %d\r\n\r\n%s" % (len(body), body))


refused = None
client = Client("wss://127.0.0.1:%d/v1/stream" % serve_once(refuse), timeout=5,
                headers={"User-Agent": "ais-service/1.0 (test)", "X-Bad": "a\r\nInjected: yes"})
try:
    client.connect()
except Refused as e:
    refused = e
finally:
    client.close()
only_tls = None
try:
    Client("ws://127.0.0.1:1/v1/stream")
except ValueError as e:
    only_tls = str(e)
check("14. an HTTP status in place of the connection is a refusal that carries the status, the Retry-After and what the "
      "far end said - and the client's extra headers are sent, with no line break let through in one",
      lambda: refused is not None and refused.status == 429 and refused.retry_after == 30.0
              and "rate limited" in refused.said and "429" in str(refused)
              and "User-Agent: ais-service/1.0 (test)\r\n" in asked["refused"]
              and "\r\nInjected: yes" not in asked["refused"] and "Upgrade: websocket" in asked["refused"]
              and only_tls == "only wss:// supported",
      lambda: json.dumps([str(refused), getattr(refused, "retry_after", None), asked.get("refused", "")[:300]]))


def accept_then_close(connection, head):
    key = [line.split(":", 1)[1].strip() for line in head.split("\r\n") if line.lower().startswith("sec-websocket-key")][0]
    token = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest())
    connection.sendall(b"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                       b"Sec-WebSocket-Accept: " + token + b"\r\n\r\n")
    hello = b'{"type": "welcome"}'
    connection.sendall(bytes([0x81, len(hello)]) + hello)                       # one text frame
    reason = struct.pack(">H", 1008) + b"client too slow"
    connection.sendall(bytes([0x88, len(reason)]) + reason)                     # then a close, with its code and reason
    time.sleep(0.2)


client = Client("wss://127.0.0.1:%d/v1/stream" % serve_once(accept_then_close), timeout=5)
client.connect()
first_frame, second_frame = client.recv_text(), client.recv_text()
client.close()
m.ssl = real_ssl
check("14b. a close from the far end ends the reading and its code and reason are kept for whoever asks why",
      lambda: json.loads(first_frame) == {"type": "welcome"} and second_frame is None and client.close_code == 1008
              and client.close_reason == "client too slow",
      lambda: json.dumps([first_frame, second_frame, client.close_code, client.close_reason]))

# ---- 15. build_sources ------------------------------------------------------------------------------------------- #
def built(**flags):
    """build_sources for a set of flags: (the sources' names, the sources, what was said)."""
    args = Flags()
    for name, value in flags.items():
        setattr(args, name, value)
    del said[:]
    sources = m.build_sources(m.Registry(), args)
    return [src.name for src in sources], sources, list(said)


m.resolve_aisstream_key = lambda args: getattr(args, "aisstream_key", "") or None      # no key file of this PC's
names15, built15, said15 = built()
names_key, _, _ = built(aisstream_key="a-key-that-is-set")
names_hub, _, _ = built(aishub_user="member")
check("15. `auto` IS OPEN WATERS OVER THE AREA, which needs no key - and it is still Open Waters where an aisstream key "
      "is found, with the member pool beside it where a member's name is set; the source is built on the box given",
      lambda: names15 == ["openwaters"] and names_key == ["openwaters"] and names_hub == ["openwaters", "aishub"]
              and built15[0].area == BOX and any("source 'auto' -> openwaters" in line for line in said15),
      lambda: json.dumps([names15, names_key, names_hub, said15]))

names_nobox, _, said_nobox = built(bbox="")
names_named, _, said_named = built(source="openwaters", bbox="")
names_bad, _, _ = built(source="openwaters", bbox="-71,42,-70")
check("15b. Open Waters is asked for an area, so with no box `auto` is the keyless feed that needs none and says so, "
      "and the source named without a box - or with one that is not four numbers - is skipped and said, never built "
      "to ask for the world",
      lambda: names_nobox == ["digitraffic"] and any("no --bbox" in line for line in said_nobox)
              and names_named == [] and names_bad == []
              and any("openwaters needs an area" in line and "skipping" in line for line in said_named),
      lambda: json.dumps([names_nobox, said_nobox, names_named, said_named, names_bad]))

names_two, built_two, said_two = built(source="openwaters,aisstream", aisstream_key="a-key-that-is-set",
                                       heartbeat="-74.20,40.45,-73.85,40.75", heartbeat_name="New York Harbor")
_, built_bad, said_bad = built(source="openwaters,aisstream", aisstream_key="a-key-that-is-set", heartbeat="north")
check("15c. aisstream still runs where it is named, and both area feeds take the one heartbeat: it is read once and "
      "said once, and a heartbeat that is not a box is said once and leaves both without",
      lambda: names_two == ["openwaters", "aisstream"]
              and all(src.heartbeat == HEARTBEAT and src.status["heartbeat"]["name"] == "New York Harbor"
                      for src in built_two)
              and sum(line.startswith("[ais] heartbeat: New York Harbor") for line in said_two) == 1
              and sum("is not W,S,E,N - no heartbeat" in line for line in said_bad) == 1
              and all(src.heartbeat is None for src in built_bad),
      lambda: json.dumps([names_two, said_two, said_bad]))

_, _, said_none = built()
_, built_named, said_contact = built(contact="https://example.org/my-boat")
check("15d. with no contact set the service says once what Open Waters asks of a client; with one it says nothing of "
      "it - the contact is in the User-Agent and in no line the service prints",
      lambda: sum("no contact is set" in line for line in said_none) == 1
              and not any("contact" in line for line in said_contact)
              and not any("example.org" in line for line in said_contact)
              and "https://example.org/my-boat" in built_named[0].user_agent,
      lambda: json.dumps([said_none, said_contact]))

m.resolve_aisstream_key = saved_keyfile
m._win_persisted_env = saved_persisted
for name, value in saved_env.items():
    if value is not None:
        os.environ[name] = value

# ---- 16. the credit lines over HTTP ------------------------------------------------------------------------------ #
s16 = source()
s16._ok("connected")
s16._event(position(367000099, time.time() - 2, credit=HUB), time.time())
server = ThreadingHTTPServer(("127.0.0.1", 0), m.make_handler(s16.reg, [s16]))
threading.Thread(target=server.serve_forever, daemon=True).start()
with urllib.request.urlopen("http://127.0.0.1:%d/vessels?bbox=-71,42,-70,43" % server.server_address[1], timeout=10) as r:
    answer16 = json.loads(r.read().decode("utf-8"))
server.shutdown()
feed16 = answer16.get("sources", {}).get("openwaters", {})
check("16. the service's /vessels serves the feed's credit lines with its status, beside the vessels they are for",
      lambda: feed16.get("credits") == [HUB] and feed16.get("state") == "ok"
              and [v["mmsi"] for v in answer16["vessels"]] == [367000099] and answer16["vessels"][0]["src"] == "openwaters",
      lambda: json.dumps(feed16))

print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails else ("\nall checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
