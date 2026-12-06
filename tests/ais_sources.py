"""tests/ais_sources.py - many AIS feeds, ONE merged picture (2026-08-05, Andy's ask).

WHAT THIS COVERS: the multi-source AIS build-out - AISHub (member HTTP poll),
multiple local NMEA endpoints (AIS-catcher / rtl-ais over UDP, served TCP streams),
and OpenCPN as a TCP relay - all merging into the single Registry the console reads.

THE CONTRACTS, each with its own check:
  * `_parse_nmea_spec` accepts udp[:host]:port / tcp[:host]:port and REFUSES the
    rest loudly - a mis-typed endpoint must not bind the wrong thing.
  * the Registry records per-vessel PROVENANCE (`srcs` = every feed that reported
    it; `src` = the feed whose position is displayed), and a polled report OLDER
    than the position already held cannot walk a live track backwards - while its
    static fields (name, type) still merge.
  * AISHub answers faults AS DATA - [{"ERROR":true,...}] on HTTP 200 (measured
    live: "Invalid username or password!") - and that must surface as state
    "error", never ingest as an empty sea. The aisstream error-frame lesson,
    third instance of the shape.
  * AISHub's response format (human units vs raw AIS units) is detected ONCE per
    response from the coordinates, then scales EVERY field - a raw SOG of 74
    (7.4 kn) is indistinguishable from 74 kn field-by-field.
  * build_sources: one NmeaSource per --nmea spec with a DISTINCT name (each
    endpoint gets its own health in `sources`); `opencpn` is a named TCP source;
    `aishub` without a member username is SKIPPED honestly; "auto" expands
    IN PLACE inside a list, so auto,opencpn keeps the extra source.
  * the transport actually works: a real AIVDM sentence served over TCP (standing
    in for OpenCPN) and sent over UDP (standing in for AIS-catcher / rtl-ais)
    lands in the registry ONCE, merged, with BOTH feeds in `srcs`.

    python tests/ais_sources.py     # exit 0 = pass, 1 = fail  (stdlib, hermetic -
                                    # fake AISHub HTTP server + loopback sockets,
                                    # no real network, no console)

PROVEN BY MUTATION - mutations RUN with PYTHONDONTWRITEBYTECODE=1 (ais_service.py is CRLF - the
runner reads/writes newline=''), results recorded here:
  * stale-position guard comparison dropped            -> caught by 4b (old poll
    overwrote the fresh live fix)
  * AISHub ERROR head ingested as data (_err skipped)  -> caught by 6 and 6b
  * raw-format detection dropped (_aishub_normalize)   -> caught by 7b (raw sog
    74 read as 74 kn, lat off Earth discarded)
  * --nmea specs collapse to one source (loop break)   -> caught by 8
  * srcs provenance recording dropped                  -> caught by 9c
  * OpencpnSource label lost (generic "nmea")          -> caught by 9b
"""

import json
import os
import socket
import sys
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)

import importlib.util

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


spec = importlib.util.spec_from_file_location("aissvc", os.path.join(APP, "ais_service.py"))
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
        detail = "threw %s: %s" % (type(e).__name__, e)
    print(("  ok   " if ok else "  FAIL ") + name + ("   [" + str(detail) + "]" if detail else ""))
    if not ok:
        fails += 1


def wait_for(pred, timeout=6.0):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if pred():
            return True
        time.sleep(0.05)
    return pred()


def free_port(kind=socket.SOCK_STREAM):
    # ⚠ A PORT FREE FOR TCP MAY BE ONE WINDOWS WILL NOT BIND FOR UDP (the review of 2026-11-29). The excluded port
    # ranges are kept per protocol (`netsh int ipv4 show excludedportrange protocol=udp`): on the operator's machine
    # 55662-56861 is reserved for UDP, nearly all of it free for TCP (all but 56580-56779 when checked), so while the
    # OS's port counter passed through that window every port this picked by a TCP bind was refused for UDP (WinError
    # 10013), the receiver retried every 3 s and 9c failed - intermittently, and under load. A port is asked for in the
    # protocol it will be bound in.
    s = socket.socket(socket.AF_INET, kind)
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


print("Multi-source AIS — many feeds, one merged picture:")

# ---- 1-2. the endpoint spec parser -------------------------------------------------- #
P = m._parse_nmea_spec
check("1. udp:10110 binds any-interface by default",
      lambda: P("udp:10110") == ("udp", "0.0.0.0", 10110))
check("1b. tcp:10110 connects loopback by default",
      lambda: P("tcp:10110") == ("tcp", "127.0.0.1", 10110))
check("1c. an explicit host survives",
      lambda: P("tcp:192.168.1.5:2000") == ("tcp", "192.168.1.5", 2000))


def refuses(spec_s):
    try:
        P(spec_s)
        return False
    except ValueError:
        return True


check("2. a wrong protocol refuses", lambda: refuses("http:10110"))
check("2b. a port of 0 refuses", lambda: refuses("udp:0"))
check("2c. a bare protocol refuses", lambda: refuses("udp"))
check("2d. a non-numeric port refuses", lambda: refuses("udp:abc"))

# ---- 3-4. registry merge + provenance + the stale-position guard -------------------- #
reg = m.Registry(ttl=600)
reg.update(111000111, "aisstream", lat=38.90, lon=-75.10, sog=8.0)
reg.update(111000111, "aishub", name="MERGED ONE", type=70)   # static-only merge
snap = reg.snapshot()
check("3. one vessel, both feeds in its provenance",
      lambda: len(snap) == 1 and snap[0]["srcs"] == ["aishub", "aisstream"],
      lambda: json.dumps(snap[0]["srcs"]))
check("3b. the displayed position still belongs to the live feed",
      lambda: snap[0]["src"] == "aisstream" and abs(snap[0]["lat"] - 38.90) < 1e-6)
check("3c. ... and the static fields merged in",
      lambda: snap[0]["name"] == "MERGED ONE" and snap[0]["type"] == 70)

# ---- 3d-3e. A MOORED VESSEL IS WHERE SHE WAS UNTIL SHE SAYS OTHERWISE (2026-09-27) ---- #
# KLEOS, moored across a survey line at New Castle, transmitted twelve minutes apart; the ten-minute ttl
# dropped her between reports, the guard's model went empty of her, and the survey boat drove onto her
# position unwarned. A vessel with no way on is kept for STATIONARY_TTL; one under way still ages out.
reg_ttl = m.Registry(ttl=600)
reg_ttl.update(333000333, "aisstream", lat=43.0789, lon=-70.7062, sog=0.0, name="KLEOS")
reg_ttl.update(444000444, "aisstream", lat=43.0790, lon=-70.7070, sog=6.0, name="UNDER WAY")
for _v in reg_ttl._v.values():
    _v["last_ts"] -= 900.0                       # fifteen minutes since either was heard
_kept = sorted(v["name"] for v in reg_ttl.snapshot())
check("3d. fifteen minutes unheard: the vessel with no way on is KEPT where she was, the one under way is dropped",
      lambda: _kept == ["KLEOS"],
      lambda: "kept %s - a moored vessel that reports every twelve minutes must not vanish from the "
              "keep-out model between reports; a dead-reckoned position that old is a guess" % _kept)
for _v in reg_ttl._v.values():
    _v["last_ts"] -= 3000.0                      # over an hour now
check("3e. ... for STATIONARY_TTL (an hour), and then she goes too",
      lambda: reg_ttl.snapshot() == [] and m.STATIONARY_TTL == 3600.0 and m.STATIONARY_KN == 0.5,
      lambda: "after an hour: %d vessel(s)" % len(reg_ttl.snapshot()))

# ---- 3f-3g. NOT UNDER WAY, THOUGH SHE REPORTS A SPEED (2026-09-28) ---- #
# FRIGGA at New Castle: 0.8 kn, twenty minutes between reports, at anchor - over STATIONARY_KN, so the ttl above
# would have dropped her between reports exactly as it dropped KLEOS. Her reporting INTERVAL says what she is (a
# transponder under way reports every few seconds), and so does her navigational status where she sends one.
reg_gap = m.Registry(ttl=600)
reg_gap.update(555000555, "aisstream", lat=43.0721, lon=-70.7079, sog=0.8, name="FRIGGA")
reg_gap._v[555000555]["pos_ts"] -= 180.0             # her previous position came three minutes ago
reg_gap.update(555000555, "aisstream", lat=43.0721, lon=-70.7079, sog=0.8, name="FRIGGA")
reg_gap.update(666000666, "aisstream", lat=43.0730, lon=-70.7090, sog=0.8, name="CRAWLER")
reg_gap._v[666000666]["pos_ts"] -= 10.0              # ten seconds between reports: under way, slowly - kept all the same
reg_gap.update(666000666, "aisstream", lat=43.0730, lon=-70.7091, sog=0.8, name="CRAWLER")
reg_gap.update(777000777, "aisstream", lat=43.0740, lon=-70.7100, sog=1.5, nav=5, name="MOORED")
reg_gap.update(999000999, "aisstream", lat=43.0750, lon=-70.7110, sog=1.9, name="FIRST REPORT")   # one report, no interval known
for _v in reg_gap._v.values():
    _v["last_ts"] -= 900.0                           # fifteen minutes since any was heard
_kept2 = sorted(v["name"] for v in reg_gap.snapshot())
check("3f. fifteen minutes unheard under 2 kn: KEPT outright - FRIGGA (three minutes between reports), CRAWLER (ten seconds), MOORED (nav 5 at 1.5 kn) and a vessel heard ONCE at 1.9 kn (the review: a vessel whose interval exceeds the ttl is purged before her second report could ever record one) - the interval recorded for the record",
      lambda: _kept2 == ["CRAWLER", "FIRST REPORT", "FRIGGA", "MOORED"] and m.STATIONARY_SURE_KN == 2.0
              and abs((reg_gap._v[555000555].get("pos_gap") or 0) - 180.0) < 2.0,
      lambda: "kept %s (pos_gap FRIGGA %.0f s)" % (_kept2, reg_gap._v[555000555].get("pos_gap") or -1))
# 3h. THE REVIEW'S CEILING (2026-09-28): a status of anchored/moored/aground is believed only under STATIONARY_NAV_KN,
# and the speed boundary is UNDER 2 kn.
reg_nav = m.Registry(ttl=600)
reg_nav.update(111000111, "aisstream", lat=43.0721, lon=-70.7079, sog=6.0, nav=1, name="LIAR")       # 'at anchor' at 6 kn
reg_nav.update(222000222, "aisstream", lat=43.0722, lon=-70.7080, sog=2.5, nav=5, name="MOORED SLOW")  # moored at 2.5 kn: believed
reg_nav.update(333000333, "aisstream", lat=43.0723, lon=-70.7081, sog=2.0, name="TWO KNOTS")           # 2.0 exactly: under way
reg_nav.update(444000444, "aisstream", lat=43.0724, lon=-70.7082, sog=1.99, name="JUST UNDER")         # 1.99: kept
for _v in reg_nav._v.values():
    _v["last_ts"] -= 900.0
_kept3 = sorted(v["name"] for v in reg_nav.snapshot())
check("3h. 'at anchor' at 6 kn is NOT believed and she is dropped like any vessel under way; moored at 2.5 kn is believed and kept; 2.0 kn is under way, 1.99 kn is kept - the boundary is under 2",
      lambda: _kept3 == ["JUST UNDER", "MOORED SLOW"] and m.STATIONARY_NAV_KN == 3.0,
      lambda: "kept %s" % _kept3)

reg_gap2 = m.Registry(ttl=600)
reg_gap2.update(888000888, "aisstream", lat=43.0721, lon=-70.7079, sog=3.0, name="SLOW STEAMER")
reg_gap2._v[888000888]["pos_ts"] -= 180.0
reg_gap2.update(888000888, "aisstream", lat=43.0725, lon=-70.7085, sog=3.0, name="SLOW STEAMER")
reg_gap2._v[888000888]["last_ts"] -= 900.0
check("3g. ... but 3 kn is a vessel under way whatever her reporting interval: dropped after the ttl",
      lambda: reg_gap2.snapshot() == [],
      lambda: "kept %d" % len(reg_gap2.snapshot()))

now = time.time()
reg.update(222000222, "nmea-udp-10110", lat=40.0, lon=-74.0, sog=5.0)
reg.update(222000222, "aishub", pos_time=now - 120.0, lat=40.5, lon=-74.5,
           sog=1.0, name="SLOW POLL")
v2 = [v for v in reg.snapshot() if v["mmsi"] == 222000222][0]
check("4. a minute-old polled position does not move a live track",
      lambda: abs(v2["lat"] - 40.0) < 1e-6 and abs(v2["lon"] + 74.0) < 1e-6)
check("4b. ... the fresh fix and its speed are still the displayed ones",
      lambda: v2["src"] == "nmea-udp-10110" and v2["sog"] == 5.0)
check("4c. ... but the stale report's NAME still merged (static is never stale-gated)",
      lambda: v2["name"] == "SLOW POLL")
reg.update(222000222, "aishub", pos_time=now + 5.0, lat=41.0, lon=-73.5)
v2b = [v for v in reg.snapshot() if v["mmsi"] == 222000222][0]
check("4d. a FRESHER polled position IS accepted, and provenance follows it",
      lambda: abs(v2b["lat"] - 41.0) < 1e-6 and v2b["src"] == "aishub")

# ---- 4e-4h. the rank is the FEED's, and the stream's clock is the DATA's ------------ #
#
# ⚠ 4e IS THE DEFECT REVIEW #7 FOUND, AND 4b HAD BEEN PASSING BESIDE IT ALL ALONG.
# `PRIORITY` is keyed by FEED; `src` carries the ENDPOINT's name, because several
# receivers have to stay distinct in `srcs` and in the health panel (checks 8 and 9c
# depend on exactly that). So the boat's own set reported as "nmea-udp-10110",
# `PRIORITY.get` answered 0, and an aisstream position 9 km away held the ship. 4b only
# ever saw it WIN, because a stale-gated poll loses on freshness whatever its rank.
def _merge(first, second):
    r = m.Registry(ttl=600)
    r.update(366000021, first, lat=38.70, lon=-75.00, sog=5.0)
    r.update(366000021, second, lat=38.78, lon=-75.12, sog=6.0)
    return [v for v in r.snapshot() if v["mmsi"] == 366000021][0]


_v = _merge("aisstream", "nmea-udp-10110")
check("4e. a LABELED receiver endpoint still outranks the shore relay",
      lambda: _v["src"] == "nmea-udp-10110" and abs(_v["lat"] - 38.78) < 1e-6
      and _v["sog"] == 6.0 and sorted(_v["srcs"]) == ["aisstream", "nmea-udp-10110"],
      lambda: "src=%s lat=%.2f sog=%s srcs=%s - the label exists so two boxes on deck "
              "stay distinct, not so one of them stops counting"
              % (_v["src"], _v["lat"], _v["sog"], _v["srcs"]))
_a1 = _merge("nmea-udp-10110", "aishub")
_a2 = _merge("aishub", "nmea-udp-10110")
check("4f. ... and AISHub is still primary BOTH ways - it takes the position, and holds it",
      lambda: _a1["src"] == "aishub" and abs(_a1["lat"] - 38.78) < 1e-6
      and _a2["src"] == "aishub" and abs(_a2["lat"] - 38.70) < 1e-6,
      lambda: "receiver then aishub -> %s @ %.2f; aishub then receiver -> %s @ %.2f. "
              "Andy, 2026-08-25: \"along with other sources but as the primary\""
              % (_a1["src"], _a1["lat"], _a2["src"], _a2["lat"]))
check("4g. ... and an endpoint naming no known feed still ranks 0, so the fallback has "
      "not turned UNKNOWN into a receiver",
      lambda: m.Registry._rank("garmin-9000") == 0 and m.Registry._rank(None) == 0
      and m.Registry._rank("nmea") == 20 and m.Registry._rank("nmea-udp-10110") == 20,
      lambda: "garmin-9000 -> %d, nmea -> %d, nmea-udp-10110 -> %d"
              % (m.Registry._rank("garmin-9000"), m.Registry._rank("nmea"),
                 m.Registry._rank("nmea-udp-10110")))


# ⚠ 4h: TWO CLOCKS, AND THE POLL READS THE DATA ONE. `_ok` stamps `updated` on every
# successful CONNECT, and a far end that ACCEPTS and immediately hangs up never reaches
# `_err` - recv() returning b"" leaves the try block NORMALLY. Measured against a real
# loopback server: 51 accepts, one report ever, the connect clock never older than 1.8 s,
# and the poll that exists to carry the feed when the stream drops issued ZERO requests in
# 150 s. AISHub allows one a minute, so a deferral that never lifts is a quiet sea that
# looks exactly like an empty one.
class _FakeStream(object):
    def __init__(self, **st):
        base = dict(state="ok", note="", updated=0, reports=0, last_report=0)
        base.update(st)
        self.status = base


_now = time.time()
_fresh = m.AishubSource.STREAM_FRESH_S


def _live(connected, reported, reports=1):
    return m.AishubSource(m.Registry(), user="nobody",
                          stream=_FakeStream(reports=reports, updated=connected,
                                             last_report=reported))._stream_live()


check("4h. the AISHub poll stands by on DATA, not on a reconnecting socket",
      lambda: _live(_now, _now) is True
      and _live(_now, _now - _fresh - 5) is False
      and _live(_now - _fresh - 5, _now - _fresh - 5) is False
      and _live(_now, _now, reports=0) is False,
      lambda: "delivering -> %s; reconnecting but silent -> %s; gone -> %s; never reported "
              "-> %s (STREAM_FRESH_S %.0f s)"
              % (_live(_now, _now), _live(_now, _now - _fresh - 5),
                 _live(_now - _fresh - 5, _now - _fresh - 5), _live(_now, _now, reports=0),
                 _fresh))
# ...and the two clocks really are two clocks, driven through the module's own writers.
# Without this the case above passes against a body where `last_report` is a second name
# for `updated`, which is the bug.
_src = m.Source.__new__(m.Source)
_src.reg, _src.name = m.Registry(), "nmea"
_src.status = {"state": "starting", "note": "", "updated": 0, "reports": 0, "last_report": 0}
_src._ok("connected")
_after_connect = dict(_src.status)
_src._report(366000022, lat=38.7, lon=-75.1, sog=5.0)
check("4h2. ... and a CONNECT moves only the transport clock, a REPORT only the data one",
      lambda: _after_connect["updated"] > 0 and _after_connect["last_report"] == 0
      and _src.status["last_report"] > 0 and _src.status["reports"] == 1,
      lambda: "after connect updated=%.0f last_report=%.0f; after a report last_report=%.0f"
              % (_after_connect["updated"], _after_connect["last_report"],
                 _src.status["last_report"]))

# ---- 5-7. AISHub: fault-as-data + format detection, hermetic ------------------------ #
# A response is uniformly ONE format (that premise is what makes detection sound),
# so the fixtures are two separate accounts: one served human units, one served raw.
HUB_GOOD = [
    {"ERROR": False, "USERNAME": "good", "RECORDS": 1},
    [
        {"MMSI": 333000333, "TIME": "2026-08-05 12:00:00 GMT", "LATITUDE": "38.900000",
         "LONGITUDE": "-75.100000", "COG": "123.5", "SOG": "7.4", "HEADING": "120",
         "NAVSTAT": 0, "NAME": "HUMAN UNITS", "TYPE": 70},
    ],
]
HUB_RAW = [
    {"ERROR": False, "USERNAME": "raw", "RECORDS": 1},
    [
        {"MMSI": 444000444, "TIME": "2026-08-05 12:00:01 GMT", "LATITUDE": 23340000,
         "LONGITUDE": -45060000, "COG": 1235, "SOG": 74, "HEADING": 511,
         "NAVSTAT": 0, "NAME": "RAW UNITS", "TYPE": 80},
    ],
]
HUB_BAD = [{"ERROR": True, "USERNAME": "bad", "FORMAT": "HUMAN",
            "ERROR_MESSAGE": "Invalid username or password!"}]


class HubHandler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        user = q.get("username", [""])[0]
        body = json.dumps(HUB_GOOD if user == "good" else
                          HUB_RAW if user == "raw" else HUB_BAD)
        body = body.encode()
        self.send_response(200)                    # AISHub faults ride HTTP 200
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


hub_port = free_port()
hub_httpd = ThreadingHTTPServer(("127.0.0.1", hub_port), HubHandler)
threading.Thread(target=hub_httpd.serve_forever, daemon=True).start()
m.AishubSource.URL = "http://127.0.0.1:%d/ws.php" % hub_port

reg_bad = m.Registry(ttl=600)
src_bad = m.AishubSource(reg_bad, "bad")
src_bad.start()
check("6. a fault answered AS DATA surfaces as state error",
      lambda: wait_for(lambda: src_bad.status["state"] == "error"),
      lambda: src_bad.status["note"])
check("6b. ... wearing the upstream's own words, and nothing was ingested",
      lambda: "Invalid username" in src_bad.status["note"] and reg_bad.count() == 0)

reg_hub = m.Registry(ttl=600)
src_hub = m.AishubSource(reg_hub, "good")
src_hub.start()
src_raw = m.AishubSource(reg_hub, "raw")
src_raw.start()
check("7. a good poll ingests its vessels",
      lambda: wait_for(lambda: reg_hub.count() == 2),
      lambda: "count=%d state=%s" % (reg_hub.count(), src_hub.status["state"]))
hv = {v["mmsi"]: v for v in reg_hub.snapshot()}
check("7b. RAW-format fields all rescaled together (the per-field trap)",
      lambda: abs(hv[444000444]["lat"] - 38.90) < 1e-4
              and abs(hv[444000444]["lon"] + 75.10) < 1e-4
              and abs(hv[444000444]["sog"] - 7.4) < 1e-6
              and abs(hv[444000444]["cog"] - 123.5) < 1e-6
              and hv[444000444]["heading"] is None,
      lambda: json.dumps(hv.get(444000444)))
check("7c. ... human-format record read straight, src named aishub",
      lambda: abs(hv[333000333]["lat"] - 38.90) < 1e-6
              and hv[333000333]["sog"] == 7.4 and hv[333000333]["src"] == "aishub")

# ---- 8. build_sources: the shapes the flags produce --------------------------------- #
class Args:
    source = "nmea"
    bbox = ""
    aisstream_key = ""
    aishub_user = ""
    nmea = None
    nmea_host = "127.0.0.1"
    nmea_port = 10110
    nmea_udp = False
    opencpn_host = "127.0.0.1"
    opencpn_port = 10110


_orig_env = m._win_persisted_env
m._win_persisted_env = lambda name: None           # hermetic: no machine credentials
os.environ["AISSTREAM_KEY"] = "TESTKEY"            # deterministic auto expansion
os.environ.pop("AISHUB_USER", None)

a = Args()
a.nmea = ["udp:31234", "tcp:127.0.0.1:31235"]
srcs8 = m.build_sources(m.Registry(), a)
check("8. one source PER --nmea spec, each named for its endpoint",
      lambda: [s.name for s in srcs8] == ["nmea-udp-31234", "nmea-tcp-31235"]
              and srcs8[0].udp and not srcs8[1].udp,
      lambda: json.dumps([s.name for s in srcs8]))

a2 = Args()
a2.source = "opencpn"
a2.opencpn_port = 31236
srcs_oc = m.build_sources(m.Registry(), a2)
check("8b. opencpn is a NAMED tcp source at its endpoint",
      lambda: len(srcs_oc) == 1 and srcs_oc[0].name == "opencpn"
              and not srcs_oc[0].udp and srcs_oc[0].port == 31236)

a3 = Args()
a3.source = "aishub"
srcs_hub = m.build_sources(m.Registry(), a3)
check("8c. aishub without a member username is SKIPPED, not half-started",
      lambda: srcs_hub == [])

a4 = Args()
a4.source = "auto,opencpn"
srcs_auto = m.build_sources(m.Registry(), a4)
check("8d. auto expands IN PLACE inside a list - auto,opencpn keeps both",
      lambda: [s.name for s in srcs_auto] == ["aisstream", "opencpn"],
      lambda: json.dumps([s.name for s in srcs_auto]))
m._win_persisted_env = _orig_env

# ---- 9. the transports, end to end: TCP (OpenCPN's shape) + UDP (receiver's) -------- #
# Canonical AIVDM type-1 example (GPSd AIVDM docs): MMSI 477553000, a Seattle-area
# fix (47.58 N, -122.35 E) - verified against the decoded output, MMSI exact.
SENTENCE = b"!AIVDM,1,1,,B,177KQJ5000G?tO`K>RA1wUbN0TKH,0*5C\r\n"

tcp_port = free_port()


def tcp_server():
    srv = socket.socket()
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("127.0.0.1", tcp_port))
    srv.listen(1)
    while True:
        try:
            c, _ = srv.accept()
            for _i in range(3):
                c.sendall(SENTENCE)
                time.sleep(0.1)
            c.close()
        except OSError:
            return


threading.Thread(target=tcp_server, daemon=True).start()
reg_x = m.Registry(ttl=600)
src_oc = m.OpencpnSource(reg_x, host="127.0.0.1", port=tcp_port)
src_oc.start()
check("9. a real AIVDM sentence served over TCP lands in the registry",
      lambda: wait_for(lambda: reg_x.count() == 1),
      lambda: "count=%d" % reg_x.count())
vx = (reg_x.snapshot() or [{}])[0]
check("9b. ... decoded to the documented vessel, provenance 'opencpn'",
      lambda: vx.get("mmsi") == 477553000 and vx.get("src") == "opencpn"
              and 47.0 < vx.get("lat", 0) < 48.0 and -123.0 < vx.get("lon", 0) < -122.0,
      lambda: json.dumps(vx))

udp_port = free_port(socket.SOCK_DGRAM)
src_udp = m.NmeaSource(reg_x, host="127.0.0.1", port=udp_port, udp=True,
                       label="nmea-udp-%d" % udp_port)
src_udp.start()


def _udp_merged():
    # keep sending until the bound socket has taken one (bind may lag the send)
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.sendto(SENTENCE, ("127.0.0.1", udp_port))
        s.close()
    except OSError:
        pass
    snap = reg_x.snapshot()
    return len(snap) == 1 and snap[0]["srcs"] == ["nmea-udp-%d" % udp_port, "opencpn"]


check("9c. the SAME vessel over UDP merges - one entry, both feeds in srcs",
      lambda: wait_for(_udp_merged),
      lambda: json.dumps((reg_x.snapshot() or [{}])[0].get("srcs")))


# ---- 10. multi-part sentences: keyed by channel and id, expired, their total honored (the 2026-10-16 review, 17) ---- #
# The canonical type-5 example (GPSd AIVDM docs), two parts; the decoder's own read of the joined payload is the truth.
P5A = "55P5TL01VIaAL@7WKO@mBplU@<PDhh000000001S;AJ::4A80?4i@E53"
P5B = "1@0000000000000"
exp5 = m.decode_aivdm_payload(P5A + P5B, 2)
dec = m.NmeaAivdmDecoder()
r1 = dec.feed_line("!AIVDM,2,1,3,A,%s,0*00" % P5A, now=100.0)          # ship X: channel A, id 3, part 1
r2 = dec.feed_line("!AIVDM,2,2,3,B,%s,2*00" % P5B, now=100.1)          # another ship's part 2: channel B, the same id
r3 = dec.feed_line("!AIVDM,2,2,3,A,%s,2*00" % P5B, now=100.2)          # X's own part 2
check("10. MULTI-PART SENTENCES ARE KEYED BY CHANNEL AND ID: a part 2 on the other channel with the same id does not "
      "complete ship X's sentence (keyed by id alone it did, and decoded a report under X's MMSI with the other ship's "
      "name); X's own part 2 does, to the decoder's own read of the joined payload",
      lambda: exp5 and exp5.get("mmsi") and r1 is None and r2 is None and r3 == exp5,
      lambda: json.dumps({"exp": exp5, "r1": r1, "r2": r2, "r3": r3}))
dec2 = m.NmeaAivdmDecoder()
ttl = m.NmeaAivdmDecoder.PART_TTL_S
e1 = dec2.feed_line("!AIVDM,2,1,3,A,%s,0*00" % P5A, now=200.0)
e2 = dec2.feed_line("!AIVDM,2,2,3,A,%s,2*00" % P5B, now=200.0 + ttl + 1.0)   # part 1 is gone by now
e3 = dec2.feed_line("!AIVDM,2,1,3,A,%s,0*00" % P5A, now=200.0 + ttl + 1.5)   # a fresh part 1 joins the waiting part 2
check("10b. A PART NOT JOINED WITHIN PART_TTL_S (%g s) IS DROPPED: part 2 arriving after it does not complete the "
      "sentence (it did - a part 1 never expired); a fresh part 1 then does" % ttl,
      lambda: e1 is None and e2 is None and e3 == exp5,
      lambda: json.dumps({"e1": e1, "e2": e2, "e3": e3}))
dec3 = m.NmeaAivdmDecoder()
dec3.feed_line("!AIVDM,2,1,5,A,%s,0*00" % P5A, now=300.0)
dec3.feed_line("!AIVDM,3,1,5,A,%s,0*00" % P5A, now=300.1)
rec5 = dec3._parts.get(("A", "5")) or {}
check("10c. A PART WHOSE TOTAL DISAGREES starts the sentence over: a 3-part first part after a 2-part one leaves a 3-part "
      "record holding that part alone",
      lambda: rec5.get("total") == 3 and set(rec5.get("frags", {})) == {1},
      lambda: json.dumps({"total": rec5.get("total"), "frags": sorted(rec5.get("frags", {}))}))

# ---- 11. a connected but quiet TCP stream is not a dead one (the 2026-10-16 review, finding 18) ------------------- #
q_port = free_port()
accepts = {"n": 0}


def quiet_server():
    srv = socket.socket()
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("127.0.0.1", q_port))
    srv.listen(1)
    while True:
        try:
            c, _ = srv.accept()
            accepts["n"] += 1
            time.sleep(1.0)                        # five read timeouts of silence, connected
            c.sendall(SENTENCE)
            time.sleep(1.0)
            c.close()
        except OSError:
            return


threading.Thread(target=quiet_server, daemon=True).start()
m.NmeaSource.TCP_READ_S = 0.2
reg_q = m.Registry(ttl=600)
src_q = m.NmeaSource(reg_q, host="127.0.0.1", port=q_port, udp=False)
src_q.start()
landed_q = wait_for(lambda: reg_q.count() == 1, 6.0)
accepts_q, status_q = accepts["n"], dict(src_q.status)
check("11. A CONNECTED BUT QUIET TCP STREAM IS NOT A DEAD ONE: a second of silence at a 0.2 s read timeout (the socket "
      "kept its 15 s connect timeout: a quiet receiver read as 'error: timed out' and was reconnected every 18 s) - the "
      "source stays connected, one accept, and the sentence that follows the silence lands",
      lambda: landed_q and accepts_q == 1 and status_q.get("state") == "ok",
      lambda: "landed %s; accepts %d; status %s" % (landed_q, accepts_q, json.dumps(status_q)))

# ---- 11b. a peer that died without a FIN ends the read: TCP keepalive on the receiver's socket (the 2026-10-18 review) --- #
# Since finding 18 a read timeout on a connected socket is silence (`continue`), so nothing else ended a dead connection:
# a host that vanished (power, a NAT mapping dropped, Wi-Fi) read as a quiet receiver, status ok, for ever.
import inspect as _inspect
import re as _re
ka_srv = socket.socket()
ka_srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
ka_srv.bind(("127.0.0.1", 0))
ka_srv.listen(1)
ka_cli = socket.create_connection(ka_srv.getsockname(), timeout=2)
m._tcp_keepalive(ka_cli)
ka_on = ka_cli.getsockopt(socket.SOL_SOCKET, socket.SO_KEEPALIVE)
ka_cli.close()
ka_srv.close()
ka_src = _inspect.getsource(m.NmeaSource._run_tcp)
check("11b. A PEER THAT DIES WITHOUT A FIN is not silence for ever: the receiver's socket has TCP keepalive on (Windows' own "
      "probe timing where it has it), set right after the connect and before the first read",
      lambda: ka_on != 0 and _re.search(r"create_connection\([^\n]*\n\s*_tcp_keepalive\(s\)", ka_src) is not None,
      lambda: "SO_KEEPALIVE %r; wired %s" % (ka_on, "_tcp_keepalive(s)" in ka_src))

print()
if fails:
    print("FAILED: %d of %d checks" % (fails, ran))
    sys.exit(1)
print("all checks passed (%d)" % ran)
