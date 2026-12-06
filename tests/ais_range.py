"""tests/ais_range.py - the AIS display range is a FILTER, not a re-subscription.

Andy's call (2026-08-02): give the AIS traffic card a range control the operator can change
live - and do it by collecting WIDE and filtering NARROW, rather than by re-pointing the
subscription every time the number moves.

That decoupling is the whole design, and it deletes an invariant rather than working around
one. Previously a single radius drove BOTH the service subscription and the display query,
so they "had to move together" - widening only the query filtered against vessels the
service had never subscribed to, and silently showed nothing new. Collecting a wide area
once means every radius up to that is already in hand: a range change is instant, needs no
service restart, and cannot out-run the subscription. There is no longer an invariant to
break.

    python tests/ais_range.py      # exit 0 = pass, 1 = fail   (stdlib only)

It stands up a STUB AIS provider at known ranges and points a real console at it, because
the thing under test is what the console does with a provider's answer - not whether any
real feed happens to have traffic near the test machine today.

TWO RULES THAT ARE NOT SYMMETRIC, and both are asserted:

    AT SEA        the operator's radius filters, as a true great-circle circle from the
                  boat - not the collect BOX, whose corners are ~1.4x further out.
    ON A LAKE     NO FILTER AT ALL. The area is the whole lake and every contact stands,
                  because "50 km of Lake Erie" is not a useful thing to ask for.

PROVEN BY MUTATION (verified by mutation, not assumed): drop the sea-mode filter and 3 and 4 fail. Apply
the filter on a lake too and 6 fails. Filter by the bounding BOX instead of true range and 5
fails - a vessel in the box corner is inside 1.4x the radius but outside the circle. Let the
requested radius exceed what was collected and 7 fails, which would show nothing extra while
implying the sea beyond is empty. Put the shipped default back to 50 km - or to the 5 km one
commit set on a misread of "5km" - and 11 and 8c fail; author the field at anything but the
5 the default reads and 8c fails; fall back to a literal rather than the field's own default
and 8h fails. For the card's `held`/`beyond` (2026-10-10), three mutations RUN on scratch copies:
stop reporting the held contacts beyond the range and 12 fails; put them in `vessels` (the
guard's model) and 12 fails; report every contact beyond the range, named or not, and 12 and
12b fail. For a passage's floor (2026-10-16), six RUN on a sidecar app: ignore the floor, let it
replace a wider setting, leave it unclamped, filter at the setting, drop `set_km`, or let it
move the setting - and 13 fails each time.
"""

import io
import json
import math
import os
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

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


APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)

fails = 0
ran = 0


def check(name, cond, detail=""):
    global fails, ran
    ran += 1
    print(("  ok   " if cond else "  FAIL ") + name + ("   [" + detail + "]" if detail else ""))
    if not cond:
        fails += 1


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def api(port, path, body=None, timeout=8):
    url = "http://127.0.0.1:%d%s" % (port, path)
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data,
                                 headers={"Content-Type": "application/json"} if data else {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode())


# --- the stub provider -------------------------------------------------------
# Vessels placed at exact ranges due EAST of a reference point, so the expected answer for
# any radius is arithmetic rather than a guess.
LEWES = (38.78965, -75.16094)          # the default profile's operating area (open sea)
ERIE = (42.14, -80.08)                 # inside a Great Lake box

def at_km(lat, lon, east_km, north_km=0.0):
    dlat = north_km / 111.320
    dlon = east_km / (111.320 * math.cos(math.radians(lat)))
    return {"lat": lat + dlat, "lon": lon + dlon}

# ranges chosen to straddle the 50 km the first console is started at and the 150 km collect width
SEA_RANGES = [5, 20, 49, 51, 90, 140]
SEA_VESSELS = [dict(at_km(*LEWES, east_km=r), mmsi=100 + i, name="SEA%d" % r, cog=90, sog=8)
               for i, r in enumerate(SEA_RANGES)]
# a vessel in the CORNER of the collect box: inside the box, well outside the circle
CORNER = dict(at_km(*LEWES, east_km=120, north_km=120), mmsi=999, name="CORNER", cog=0, sog=5)
LAKE_VESSELS = [dict(at_km(*ERIE, east_km=r), mmsi=200 + i, name="LAKE%d" % r, cog=270, sog=6)
                for i, r in enumerate([10, 60, 120])]


# The provider DOWN for a check (2026-09-27): answers 503 while set, so the console's proxy takes its
# exception path - which is where the test contacts must still be served from.
DOWN = [False]


class Stub(BaseHTTPRequestHandler):
    def do_GET(self):
        if DOWN[0]:
            self.send_response(503)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        # Filter by BBOX, exactly as a real provider does. That is a different filter from
        # the console's, which is a RANGE CIRCLE - so this cannot mask the behaviour under
        # test. (An earlier version routed on substrings in the path and mis-served the lake
        # query, which failed check 6 for a reason that had nothing to do with the console.)
        import urllib.parse as _up
        q = _up.parse_qs(self.path.split("?", 1)[1] if "?" in self.path else "")
        try:
            w, s_, e, n = (float(x) for x in q["bbox"][0].split(","))
        except Exception:
            w, s_, e, n = -180.0, -90.0, 180.0, 90.0
        vs = [v for v in (SEA_VESSELS + [CORNER] + LAKE_VESSELS)
              if w <= v["lon"] <= e and s_ <= v["lat"] <= n]
        body = json.dumps({"ok": True, "vessels": vs, "count": len(vs),
                           "sources": {"aisstream": {"state": "ok", "note": ""}}}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


print("AIS range — collect wide, filter narrow, and never filter a lake:")

stub_port = free_port()
stub = HTTPServer(("127.0.0.1", stub_port), Stub)
threading.Thread(target=stub.serve_forever, daemon=True).start()

port = free_port()
# CAPTURE THE SERVER'S OUTPUT, do not discard it. This harness sent stdout and stderr to
# DEVNULL, and that is exactly how /api/ais/radius shipped broken while these checks stayed
# green: the handler returned self._send(...) instead of the (code, obj) tuple its caller
# unpacks, so every call raised - but only AFTER _send had already written a correct 200 to
# the socket. The client saw a healthy response, the traceback went to a discarded stderr,
# and nothing here could tell the difference. A server that answers correctly and THEN dies
# is not a passing test. Check 9 reads this file.
#
# A file rather than a PIPE on purpose: nothing drains a pipe while the console runs, so a
# chatty server would block on a full buffer and hang the test.
srvlog = tempfile.TemporaryFile(mode="w+")
# ITS OWN STATE FOLDER (review #16): this console never reads or writes the operator's plan, settings
# or logs - no snapshot of mission.json, and no write-back of one when the suite ends.
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))
from console_state import ConsoleState  # noqa: E402
STATE = ConsoleState()
proc = subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none",
                         "--port", str(port), "--no-log", "--no-ais-service",
                         "--ais", "http://127.0.0.1:%d" % stub_port,
                         "--ais-radius-km", "50", "--ais-collect-km", "150", *STATE.args()],
                        cwd=APP, stdout=srvlog, stderr=subprocess.STDOUT)
try:
    up = False
    for _ in range(80):
        try:
            if (api(port, "/api/state", timeout=2).get("status") or {}).get("lat_deg") is not None:
                up = True
                break
        except Exception:
            pass
        time.sleep(0.5)
    check("1. a console comes up, pointed at the stub provider", up)
    if not up:
        raise SystemExit(1)

    sea = "/api/ais?center=%.5f,%.5f" % LEWES
    d = api(port, sea)
    check("2. at sea the area reports BOTH radii, so the card can explain itself",
          d["area"]["mode"] == "sea" and d["area"]["show_km"] == 50
          and d["area"]["collect_km"] == 150,
          json.dumps(d["area"]))

    # 3-4. THE FILTER. At the 50 km this console was started at (--ais-radius-km 50; the
    # shipped default is 5 nm, check 11) only the three inside it survive; widening to 150
    # picks up the rest WITHOUT the service being touched.
    names = sorted(v["name"] for v in d["vessels"])
    check("3. at the flag's 50 km only what is inside 50 km is shown",
          names == ["SEA20", "SEA49", "SEA5"], ",".join(names))
    api(port, "/api/ais/radius", {"km": 150})
    d2 = api(port, sea)
    n2 = sorted(v["name"] for v in d2["vessels"])
    check("4. widening to 150 km shows the further contacts, with no re-subscription",
          len(n2) == len(SEA_RANGES) and "SEA140" in n2, ",".join(n2))

    # 5. A CIRCLE, NOT THE BOX. The corner vessel is inside the collect box and 170 km from
    # the boat - filtering by the box would let it through at any radius.
    check("5. the filter is a true range circle, not the collect box",
          "CORNER" not in n2, "corner contact is ~170 km out, inside the 150 km BOX")

    # 6. LAKES ARE NOT FILTERED. Same narrow radius, a lake centre: everything stands.
    api(port, "/api/ais/radius", {"km": 5})
    dl = api(port, "/api/ais?center=%.5f,%.5f" % ERIE)
    # The invariant, not a hardcoded count: on a lake NOTHING is filtered out, so whatever
    # the provider returned for the lake box is exactly what is shown - at a 5 km setting
    # that would otherwise have left one contact.
    check("6. on a lake NO radius filter applies — shown == collected",
          dl["area"]["mode"] == "lake"
          and dl["area"]["shown"] == dl["area"]["collected"] > 1,
          "shown=%s collected=%s at a 5 km setting"
          % (dl["area"].get("shown"), dl["area"].get("collected")))

    # 5b-5d. AN EMPTY CARD MUST SAY WHICH KIND OF EMPTY. Squeeze the radius below every
    # contact: nothing is shown, but the area still knows how far off the nearest one is.
    # THE REPORTED CASE (Andy, at Lewes): aisstream was healthy and tracking 94 vessels, the
    # closest 44 nm away, and the card said "no vessels in 27 nm yet" - which reads like a
    # dead feed when the honest answer is "widen the range". The client CANNOT work this out:
    # the range filter runs here, so the browser never sees what was excluded.
    api(port, "/api/ais/radius", {"km": 1})
    d0 = api(port, sea)
    check("5b. with every contact filtered out, the area still reports the NEAREST",
          d0["area"]["shown"] == 0 and d0["area"]["collected"] > 0
          and abs(d0["area"].get("nearest_km", -1) - 5.0) < 0.5,
          json.dumps(d0["area"]))

    # It is the nearest COLLECTED, not the nearest SHOWN - those differ precisely when the
    # card is empty, which is the only time this field is read.
    api(port, "/api/ais/radius", {"km": 30})
    d1 = api(port, sea)
    check("5c. ... and it stays the nearest COLLECTED once some are shown again",
          d1["area"]["shown"] > 0 and abs(d1["area"].get("nearest_km", -1) - 5.0) < 0.5,
          "shown=%s nearest_km=%s" % (d1["area"]["shown"], d1["area"].get("nearest_km")))

    # On a lake nothing is filtered, so there is no "excluded" set to describe. Claiming a
    # nearest there would invite the card to offer a range change that does nothing.
    dlake = api(port, "/api/ais?center=%.5f,%.5f" % ERIE)
    check("5d. a lake reports no nearest — there is no filter to widen",
          "nearest_km" not in dlake["area"],
          "lake area keys: %s" % sorted(dlake["area"].keys()))

    # 6b-6c. THE SERVER DOES NOT CHOOSE A DISPLAY UNIT. `name` used to be a real place name
    # on a lake and the string "%g km" at sea - one field meaning two things, and the second
    # meaning put the CLIENT's unit in the server. The client reads in nautical miles and
    # formats its own label from show_km; the lake name it genuinely cannot derive.
    check("6b. a LAKE still reports its real name, which the client cannot derive",
          isinstance(dl["area"].get("name"), str) and "erie" in dl["area"]["name"].lower(),
          "area name = %r" % dl["area"].get("name"))

    api(port, "/api/ais/radius", {"km": 50})
    dsea = api(port, sea)
    check("6c. ... but the SEA area carries no display string at all",
          "name" not in dsea["area"] and dsea["area"].get("show_km") is not None,
          "sea area keys: %s" % sorted(dsea["area"].keys()))

    # 7. Clamped to what was actually collected. Asking to see 900 km would show nothing
    # beyond 150 and imply the sea past it is empty.
    r = api(port, "/api/ais/radius", {"km": 900})
    check("7. the radius is clamped to the collected area",
          r["show_km"] == 150 and r["collect_km"] == 150, json.dumps(r))

    # 8. The card needs both counts to say "n of m", so an operator can tell "nothing out
    # there" from "narrowed it down myself".
    api(port, "/api/ais/radius", {"km": 50})
    d3 = api(port, sea)
    check("8. the response reports collected and shown, so the card can say which",
          d3["area"]["collected"] == len(SEA_VESSELS) + 1 and d3["area"]["shown"] == 3,
          "shown=%s collected=%s" % (d3["area"]["shown"], d3["area"]["collected"]))

    # 10. TEST CONTACTS (2026-09-27): the rehearsal's moored hull, placed from the chart menu, served by
    # /api/ais beside the real traffic - age 0 (never stale), ranged, marked test - and served even while the
    # provider is DOWN, because a rehearsal must not need the live feed and an {ok:false} would read to the
    # page as a dead poll, emptying the guard's model of her.
    t = api(port, "/api/ais/test", {"lat": LEWES[0], "lon": LEWES[1] + 0.001, "heading": 45})
    d4 = api(port, sea)
    tv = [v for v in d4["vessels"] if v.get("src") == "test"]
    check("10. a test contact placed by POST /api/ais/test is served by /api/ais beside the real traffic - age 0, ranged, marked test, counted",
          t.get("ok") and len(tv) == 1 and tv[0]["age"] == 0 and 0 < (tv[0]["range_m"] or 0) < 200 and tv[0]["heading"] == 45
          and tv[0]["sog"] == 0 and tv[0]["cat"] == "test" and d4["area"]["shown"] == 4 and d4["count"] == 4,
          json.dumps({"placed": t.get("ok"), "test": tv[:1], "shown": d4["area"]["shown"], "count": d4["count"]}))
    DOWN[0] = True
    try:
        d4b = api(port, sea)
    finally:
        DOWN[0] = False
    tvb = [v for v in d4b.get("vessels") or [] if v.get("src") == "test"]
    check("10b. ... and with the provider DOWN the answer is still ok:true with the test contact in it, and says the service is offline",
          d4b.get("ok") is True and len(tvb) == 1 and d4b["count"] == 1 and "offline" in (d4b.get("note") or ""),
          json.dumps({"ok": d4b.get("ok"), "count": d4b.get("count"), "note": d4b.get("note")}))
    c = api(port, "/api/ais/test", {"clear": True})
    d5 = api(port, sea)
    check("10c. Clear removes them: none served, the count back to the real traffic",
          c.get("ok") and c.get("cleared") == 1 and not [v for v in d5["vessels"] if v.get("src") == "test"] and d5["area"]["shown"] == 3,
          json.dumps({"cleared": c.get("cleared"), "shown": d5["area"]["shown"]}))
    bad = api(port, "/api/ais/test", {"lat": "x", "lon": None})
    check("10d. a contact with no position is refused in words, and nothing is placed",
          "error" in bad and not [v for v in api(port, sea)["vessels"] if v.get("src") == "test"], json.dumps(bad))

    # 12. THE CARD'S HELD CONTACTS (2026-10-10). The AIS card keeps a contact in range until the operator removes her and
    # deletes one out of range (2026-10-13) - but one that sails out stops arriving in `vessels`, so the page's last report of her is from
    # just inside the line. Named in `held`, the ones COLLECTED beyond the range come back in `beyond`, ranged, apart
    # from `vessels` (which the guard reads, and which must not change). 102 is inside 50 km, 104/105 beyond it, 7777
    # was never collected.
    dh = api(port, sea + "&held=102,104,105,7777")
    bmm = sorted(v["mmsi"] for v in dh.get("beyond") or [])
    vnames = sorted(v["name"] for v in dh["vessels"])
    b104 = [v for v in dh.get("beyond") or [] if v["mmsi"] == 104]
    check("12. contacts the card names in `held` are reported in `beyond` when collected past the range - ranged, and "
          "apart from `vessels`, which is unchanged; one inside the range or never collected is not in it",
          bmm == [104, 105] and vnames == ["SEA20", "SEA49", "SEA5"] and b104 and abs(b104[0]["range_m"] - 90000) < 500
          and dh["area"]["shown"] == 3 and dh["count"] == 3,
          json.dumps({"beyond": bmm, "vessels": vnames, "range_104": b104[0]["range_m"] if b104 else None}))
    d_nh = api(port, sea)
    check("12b. ... and nothing is reported beyond the range unless the card names it",
          d_nh.get("beyond") == [], json.dumps({"beyond": d_nh.get("beyond")}))

    # 13. THE PASSAGE'S RANGE (Andy, 2026-10-16: "widen the AIS range to 15 nm during a passage"). The page sailing a
    # passage asks for at least 15 nm (27.78 km) - `floor_km` - and the operator's setting is not touched: at a 5 km
    # setting the poll that asks shows SEA5 and SEA20, the next one that does not is back to SEA5 with no POST between;
    # a setting wider than the floor stands; a floor past what is collected is clamped to it; one that is not a number
    # asks for nothing. The area says both: the range in force (show_km) and the setting (set_km).
    FLOOR = 15 * 1.852
    api(port, "/api/ais/radius", {"km": 5})
    df = api(port, sea + "&floor_km=%.3f" % FLOOR)
    dn = api(port, sea)
    api(port, "/api/ais/radius", {"km": 50})
    dw = api(port, sea + "&floor_km=%.3f" % FLOOR)
    dc = api(port, sea + "&floor_km=900")
    dj = api(port, sea + "&floor_km=x")
    nm = lambda d: sorted(v["name"] for v in d["vessels"])
    check("13. A PASSAGE'S FLOOR: at a 5 km setting a poll asking for 15 nm shows SEA5 and SEA20 (show_km 27.78, set_km 5), "
          "the next poll not asking is back to SEA5 with the setting untouched; a 50 km setting stands over it; 900 is "
          "clamped to the 150 collected; a floor that is not a number asks for nothing",
          nm(df) == ["SEA20", "SEA5"] and abs(df["area"]["show_km"] - FLOOR) < 0.01 and df["area"].get("set_km") == 5
          and nm(dn) == ["SEA5"] and dn["area"]["show_km"] == 5 and dn["area"].get("set_km") == 5
          and nm(dw) == ["SEA20", "SEA49", "SEA5"] and dw["area"]["show_km"] == 50
          and dc["area"]["show_km"] == 150 and "CORNER" not in nm(dc) and len(nm(dc)) == len(SEA_RANGES)
          and dj["area"]["show_km"] == 50 and nm(dj) == ["SEA20", "SEA49", "SEA5"],
          json.dumps({"floor": [nm(df), df["area"].get("show_km"), df["area"].get("set_km")], "after": [nm(dn), dn["area"].get("show_km")],
                      "wider": dw["area"].get("show_km"), "clamp": dc["area"].get("show_km"), "junk": dj["area"].get("show_km")}))

finally:
    try:
        proc.terminate()
        proc.wait(timeout=10)
    except Exception:
        proc.kill()

# 11. THE SHIPPED DEFAULT (Andy, 2026-09-30: "oops. I meant 5nm not 5 km" - it was 50 km, then 5 km
# for one commit on a misread of "change AIS default range to 5km"). 5 nm is 9.26 km on the wire. The
# console above is started WITH --ais-radius-km 50, which is how 2-8 test the flag and the filter at
# known ranges - so it cannot say what an operator who passes no flag gets. This one passes neither
# radius flag, against the same stub, in a state folder of its own.
srvlog2 = tempfile.TemporaryFile(mode="w+")
STATE2 = ConsoleState()
port2 = free_port()
proc2 = subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none",
                          "--port", str(port2), "--no-log", "--no-ais-service",
                          "--ais", "http://127.0.0.1:%d" % stub_port, *STATE2.args()],
                         cwd=APP, stdout=srvlog2, stderr=subprocess.STDOUT)
shipped = {}
try:
    for _ in range(80):
        try:
            if (api(port2, "/api/state", timeout=2).get("status") or {}).get("lat_deg") is not None:
                break
        except Exception:
            pass
        time.sleep(0.5)
    try:
        shipped = api(port2, "/api/ais?center=%.5f,%.5f" % LEWES).get("area") or {}
    except Exception as e:
        shipped = {"error": str(e)}
    check("11. a console started with NO radius flag opens the card at the shipped 5 nm - 9.26 km on the wire (it was 50 km) - collecting 150",
          shipped.get("mode") == "sea" and abs((shipped.get("show_km") or 0) - 5 * 1.852) < 1e-9
          and shipped.get("collect_km") == 150,
          json.dumps(shipped))
finally:
    try:
        proc2.terminate()
        proc2.wait(timeout=10)
    except Exception:
        proc2.kill()
    stub.shutdown()

# 9. THE SERVER SURVIVED EVERY REQUEST ABOVE. Runs after the consoles are stopped, so their
# output is complete. This is the check that would have caught /api/ais/radius returning
# self._send(...) instead of its (code, obj) tuple: the response was already correct and on
# the wire, so 1-8 could not see it - only the traceback afterwards gave it away, and that
# was going to DEVNULL. Any endpoint that answers and then takes down its handler thread
# fails here. Both consoles' output is read.
srvlog.seek(0)
server_out = srvlog.read()
srvlog.close()
srvlog2.seek(0)
server_out += srvlog2.read()
srvlog2.close()
# tracebacks and routes that raised - not every line that says "Error" (tests/lib/server_log.py, review #17)
from server_log import exception_lines  # noqa: E402
tb = exception_lines(server_out)
# --- 8b-8d. THE CONTROL READS IN NAUTICAL MILES, THE WIRE STAYS IN KILOMETRES --------- #
# The contact list has always reported range in nm, so a selector in km meant filtering in
# one unit and reading distances in another. The conversion happens at the display edge; a
# wrong factor here would silently show the wrong range rather than fail, so it is checked
# against the definition (1 nm = 1852 m exactly) rather than a copied constant.
HTML = io.open(os.path.join(APP, "static", "asv.html"), encoding="utf-8").read()

# The nm definition moved OUT of the page into static/js/units.js with the Layer-0 module
# split (2026-08-09): it is the display edge's own constant, so it lives with the display
# edge. Read it there - and assert the page does NOT redeclare one, because two definitions
# of a conversion factor is exactly how a display edge drifts from the wire.
UNITS_JS = io.open(os.path.join(APP, "static", "js", "units.js"), encoding="utf-8").read()
m_per_nm = re.search(r"export const M_PER_NM = (\d+)", UNITS_JS)
check("8b. the client converts with the DEFINED nautical mile, 1852 m exactly",
      m_per_nm is not None and int(m_per_nm.group(1)) == 1852
      and "M_PER_NM =" not in HTML,
      "units.js M_PER_NM = %s; page redeclares it: %s"
      % (m_per_nm.group(1) if m_per_nm else "not found", "M_PER_NM =" in HTML))

# THE SHIPPED DEFAULT PRESENTS EXACTLY, and it is the value the markup opens with - if those two
# disagree the field jumps the first time the poll lands. The field shows a range the way the contact
# list does, to a tenth of a mile below 10 nm (units.js nmField), so the 9.26 km default reads 5.
# Compared with what check 11's console REPORTED, not a copied constant. (It was 50 km, 27 nm, until
# 2026-09-30; then 5 km, 2.7 nm, for one commit.)
def field_nm(km):
    nm = km * 1000.0 / 1852.0
    return math.floor(nm * 10 + 0.5) / 10 if nm < 10 else math.floor(nm + 0.5)


markup = re.search(r'id="aisRange"[^>]*?value="([\d.]+)"', HTML)
shipped_km = shipped.get("show_km")
check("8c. the field's authored default is the shipped default as the field shows it (9.26 km = 5 nm)",
      markup is not None and shipped_km is not None and float(markup.group(1)) == field_nm(shipped_km),
      "markup value=%s, shipped %s km = %s nm"
      % (markup.group(1) if markup else "?", shipped_km,
         ("%.3f" % (shipped_km * 1000 / 1852)) if shipped_km is not None else "?"))

# 8h. A BLANK ENTRY TAKES THE FIELD'S OWN DEFAULT, and a typed range is cut to the field's precision
# BEFORE it is sent, so the echo reads back what was typed. The fallback was a literal 27 that nothing
# tied to the server's default - with the default at 5 nm, clearing the box would have widened the
# view to 27 nm. It reads the markup's value now, which 8c ties to what the server reports.
fallback = re.search(r'async function setAisRange\(nm\)\{[\s\S]*?const v=Math\.max\(1, nmField\('
                     r'parseFloat\(nm\) \|\| parseFloat\(el && el\.defaultValue\)', HTML)
check("8h. a blank entry takes the field's authored default, and a typed range is sent at the field's own precision",
      fallback is not None and "||27" not in HTML,
      "setAisRange: nmField(parseFloat(nm) || the field's defaultValue) %s; a literal ||27 %s"
      % ("found" if fallback else "NOT FOUND", "remains" if "||27" in HTML else "gone"))

# The unit shown beside the box, and the wire it posts on, must not drift apart: the label
# says nm and the request body must still be keyed "km".
unit_label = re.search(r'id="aisRange"[\s\S]*?/>\s*<span[^>]*>(\w+)</span>', HTML)
check("8d. the label beside the field reads nm",
      unit_label is not None and unit_label.group(1) == "nm",
      "label=%s" % (unit_label.group(1) if unit_label else "?"))

# BOTH DIRECTIONS OR NEITHER. Asserting only that the body is KEYED "km" is not enough - a
# body of {km: v} with v in nm still matches that, and is the worst failure available here:
# type 27, the server stores 27 km, the field redraws as 15 nm. Silently wrong by 1.852,
# with a plausible number on screen. Mutation-checked in both directions.
posts_converted = re.search(r'"/api/ais/radius"[\s\S]*?body:\s*JSON\.stringify\(\{km:\s*kmFromNm\(',
                            HTML)
echo_converted = re.search(r'el\.value\s*=\s*nmRound\(d\.show_km\)', HTML)
check("8e. the value is CONVERTED on the way out, and back again on the way in",
      posts_converted is not None and echo_converted is not None,
      "posts kmFromNm(...)=%s, echoes nmRound(show_km)=%s"
      % (bool(posts_converted), bool(echo_converted)))

# 8f-8g. The client half of the same idea: an empty card must distinguish "the feed has
# nothing anywhere" from "there is traffic, just further out than your range". Verified live
# in a browser, where the four states read:
#   none within 27 nm · nearest 44 nm of 94 tracked      (the Lewes case)
#   no vessels in 27 nm yet                              (nothing tracked at all)
#   no vessels in Lake Erie yet                          (a lake: no filter to widen)
#   1 vessel · 27 nm · nearest 3.0 nm                    (unchanged with traffic in range)
check("8f. the EMPTY card names the nearest tracked contact when there is one",
      re.search(r'none within \$\{aisAreaLabel\(\)\}[^`]*nearest \$\{nmRound\(near\)\} nm', HTML)
      is not None,
      "'none within 27 nm' alone reads like a dead feed")

check("8g. ... and still says plainly when NOTHING is tracked, which is a different fault",
      re.search(r'no vessels in \$\{aisAreaLabel\(\)\} yet', HTML) is not None,
      "a quiet feed and a narrow range are not the same problem")

check("9. the console logged NO exception while serving those requests",
      not tb,
      ("%d line(s), first: %s" % (len(tb), tb[0][:90])) if tb
      else "a request that is answered correctly can still kill its handler")

print(("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran)) if fails
      else ("\nall checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
