"""norway_depths.py - NORWAY'S DEPTH DATA, WHERE NOAA HAS NO CHART (norway_depths.py; data/world/no.json), on answers this suite
writes in the services' own forms and a network that is a function. Hermetic: no host is asked and nothing is written outside a
temp folder. tests/world_cells.py holds what every country's chart has in common: that NOAA's comes first, and what is said.

WHAT IT HOLDS THE READER TO:
  1  ASKED FOR BY THE SQUARE: every type once, the marks and the small answers first; and nothing asked of anyone by a box no
     box of the index reaches, or that only touches one;
  2  AN ANSWER THAT IS NOT WHOLE, OR NOT ONE, IS REFUSED: cut short, an error, a document type, a ring that does not close, a
     depth that is no number - and one holding fewer features than the service itself counts;
  3  CUT TO THE SQUARE: two squares either side of a line each have their part of what crosses it, the parts meeting point for
     point; a point on the line in one of them;
  4  THINNED AND STILL WHOLE: the seabed's areas tile the square as they did, no gap and no overlap, each line within its
     tolerance of where it was; an islet and the hole it lies in kept, however small;
  5  WHAT EACH THING IS on the chart: its class and attributes, in one list; every mark's, in another;
  6  WATER THE DATA SAYS NOTHING OF IS UNSURVEYED, never open; a square with no depth in it is no chart at all;
  7  FETCHED ONCE, and again after a week; with the service silent or an answer refused the copy kept is read and said; two
     reads at once fetch it once; a read kept by another version of the reader is not read;
  8  THROUGH THE CONSOLE: its depths, its unsurveyed water and its marks reach a tile, the planning grid and the chart card, and
     the answer says it is no ENC; a service that does not answer leaves the water unread;
  9  THE INDEX SHIPPED names Norway's coast and Svalbard, and no water of the US or of the two countries read before it.

  python tests/norway_depths.py     # exit 0 = pass, 1 = fail
"""
import io
import json
import math
import os
import shutil
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-900:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)
import enc_cells as E                                   # noqa: E402
import norway_depths as N                               # noqa: E402
import world_cells as X                                 # noqa: E402
import asv_console as A                                 # noqa: E402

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
    print(("  ok   " if ok else "  FAIL ") + name + ("   [" + str(detail)[:700] + "]" if detail else ""))
    if not ok:
        fails += 1


def fault(fn, *a):
    """The OSError or ValueError `fn` raises, as text, or None."""
    try:
        fn(*a)
    except (OSError, ValueError) as e:
        return str(e) or type(e).__name__
    return None


TMP = tempfile.mkdtemp(prefix="asv_norway_depths_")
SHIPPED = N.INDEX_PATH
DAY = 86400.0
U = N.UNIT
W, S = 20 * U, 241 * U                                   # the square: 60.25 N 5.00 E, in millionths of a degree
SQ, EAST = (5.0, 60.25, 5.25, 60.5), (5.25, 60.25, 5.5, 60.5)
KY = N.M_PER_DEG / 1e6
KX = KY * math.cos(math.radians(60.375))
N.INDEX_PATH = os.path.join(TMP, "no.json")
with open(N.INDEX_PATH, "w") as f:
    json.dump({"as_of": "2026-12-14", "degrees": 1, "boxes": {"60": [[5, 5]]}}, f)


# ── the services' answers ───────────────────────────────────────────────────────────────────────────────────────────
def pos(pts):
    return " ".join("%.6f %.6f" % ((S + y) / 1e6, (W + x) / 1e6) for x, y in pts)


def ring(pts):
    return "<gml:LinearRing><gml:posList>%s</gml:posList></gml:LinearRing>" % pos(list(pts) + [pts[0]])


def area(outer, *holes, **vals):
    g = "<gml:Polygon><gml:exterior>%s</gml:exterior>%s</gml:Polygon>" % (
        ring(outer), "".join("<gml:interior>%s</gml:interior>" % ring(h) for h in holes))
    return g, vals


def line(*pts):
    return "<gml:LineString><gml:posList>%s</gml:posList></gml:LineString>" % pos(pts), {}


def point(x, y, **vals):
    return "<gml:Point><gml:pos>%s</gml:pos></gml:Point>" % pos([(x, y)]), vals


def gml(kind, feats):
    out = []
    for i, (g, vals) in enumerate(feats):
        out.append('<wfs:member><app:%s gml:id="x.%d"><app:identifikasjon><app:lokalId>%s-%d</app:lokalId></app:identifikasjon>%s'
                   '<app:geo>%s</app:geo></app:%s></wfs:member>'
                   % (kind, i, kind, i, "".join("<app:%s>%s</app:%s>" % (k, v, k) for k, v in vals.items()), g, kind))
    return ('<?xml version="1.0" encoding="UTF-8"?><wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0" '
            'xmlns:gml="http://www.opengis.net/gml/3.2" xmlns:app="urn:x" numberMatched="unknown" numberReturned="0">%s'
            '</wfs:FeatureCollection>\n' % "".join(out)).encode("utf-8")


def marks(feats, more=False):
    return json.dumps({"type": "FeatureCollection", "exceededTransferLimit": more, "features": [
        {"type": "Feature", "geometry": {"type": "Point", "coordinates": [(W + x) / 1e6, (S + y) / 1e6]},
         "properties": {"objectid": i, "type_id": t, "navn": n}} for i, (x, y, t, n) in enumerate(feats)]}).encode("utf-8")


# ── the water: from the west, land, then deeper and deeper, then nothing the data speaks of ─────────────────────────────
def wave(x, amp_m, step=40):
    """A line from south to north about x, a corner every 4 m or so, up to `amp_m` either side of it: past the square both ways."""
    return [(x + round(amp_m / KX * math.sin(i * 0.7) * math.cos(i * 0.13)), y)
            for i, y in enumerate(range(-4000, U + 4001, step))]


def circle(cx, cy, r_m, n=72):
    return [(cx + round(r_m / KX * math.cos(2 * math.pi * i / n)), cy + round(r_m / KY * math.sin(2 * math.pi * i / n)))
            for i in range(n)]


def strip(a, b):
    return a + b[::-1]


SHORE, L2, L20, L50, END = wave(50000, 1.0), wave(100000, 1.0), wave(150000, 1.0), wave(200000, 8.0), wave(225000, 0)
EDGE_W = [(-3000, -4000), (-3000, U + 4000)]
DRY, ISLET = circle(125000, 125000, 60), circle(130000, 60000, 0.6, 12)
SEA = {
    "Landareal": [area(strip(EDGE_W, SHORE)), area(ISLET)],
    "Tørrfall": [area(DRY)],
    "Dybdeareal": [area(strip(SHORE, L2), minimumsdybde="0.5", maksimumsdybde="2"),
                   area(strip(L2, L20), DRY, ISLET, minimumsdybde="2", maksimumsdybde="20"),
                   area(strip(L20, L50), minimumsdybde="20", maksimumsdybde="50"),
                   area(strip(L50, END), minimumsdybde="50", maksimumsdybde="100")],
    "Grunne": [point(110000, 20000, dybde="4"), point(112000, 22000), point(U, 30000, dybde="7")],
    "Skjær": [point(115000, 24000)],
    "Dybdepunkt": [point(120000, 26000, dybde="12.5"), point(121000, 26000, dybde="13"), point(122000, 26000)],
    "Fareområde": [area(circle(140000, 200000, 40))],
    "Datakvalitet": [area([(0, 0), (U, 0), (U, U), (0, U)], catzoc="A2")],
    "KaiBrygge": [line((49000, 100000), (60000, 100000))],
    "Molo": [line((240000, 240000), (260000, 240000))],
}
MARKS = {10: [(90000, 90000, "Styrbord Lateralbøye", "Synthetic 1")], 9: [(91000, 91000, "Vestkardinalbøye", None)], 3: []}
FMT = {"marks": N.MARKS_URL.split("?")[0]}


class Net:
    """The two services: `sea` {type: features}, `mks` {layer: marks}. `down`: no answer. `raw` {type: bytes} in an answer's
    place; `hits` {type: the number the service counts}. `calls`: what was asked, in words."""
    def __init__(self, sea=None, mks=None, raw=None, hits=None):
        self.sea, self.mks = SEA if sea is None else sea, MARKS if mks is None else mks
        self.raw, self.hits, self.down, self.calls, self.urls = raw or {}, hits or {}, False, [], []
        self.slow = 0.0

    def __call__(self, url):
        q = dict(urllib.parse.parse_qsl(url.split("?", 1)[1]))
        self.urls.append(url)
        if "MapServer" in url:
            layer = int(url.split("/query")[0].rsplit("/", 1)[1])
            self.calls.append("marks%d@%s" % (layer, q["resultOffset"]))
            if self.down:
                raise urllib.error.URLError("timed out")
            at, size = int(q["resultOffset"]), N.MARKS_PAGE
            return marks(self.mks.get(layer, [])[at:at + size])
        if "dybdedata" not in url:                       # NOAA's catalogs: no cell of theirs is here
            raise urllib.error.HTTPError(url, 404, "Not Found", {}, io.BytesIO(b""))
        kind = q["typeNames"][4:]
        self.calls.append(("count " if q.get("resultType") == "hits" else "") + kind)
        if self.down:
            raise urllib.error.URLError("timed out")
        if self.slow:
            time.sleep(self.slow)
        if q.get("resultType") == "hits":
            return b'<wfs:FeatureCollection numberMatched="%d" numberReturned="0"/>' % self.hits.get(kind, len(self.sea.get(kind, ())))
        return self.raw.get(kind) or gml(kind, self.sea.get(kind, ()))


class Clock:
    def __init__(self):
        self.t = time.time()

    def __call__(self):
        return self.t


def source(net, sub, keep=False, now=None):
    root = os.path.join(TMP, sub)
    if not keep:
        shutil.rmtree(root, ignore_errors=True)
    return N.NorwegianDepths(root, fetch=net, now=now, sleep=lambda s: time.sleep(0.01))


def read(src, box=SQ):
    return src.band_features("enc_no", box, lambda a, p: "%s/%d" % (a, p))


def units(p):
    return round(p[0] * 1e6) - W, round(p[1] * 1e6) - S


def rings_of(f):
    g = f["geometry"]
    return [[units(p) for p in r] for poly in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]) for r in poly]


def size(rings):
    """The area of a polygon, its holes taken off, in square units (doubled, so a whole number)."""
    a = [abs(sum(r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1] for i in range(len(r) - 1))) for r in rings]
    return a[0] - sum(a[1:])


def of(feats, cls):
    return [f for f in feats if f["cls"] == cls]


# ── 1. asked for by the square ──────────────────────────────────────────────────────────────────────────────────────
net1 = Net()
src1 = source(net1, "c1")
f1, info1 = read(src1)
check("1. EVERY TYPE IS ASKED FOR ONCE, for the square, the marks and the small answers before the seabed's - and as the service "
      "wants it: south and west first, and no letter of a name that is not percent-encoded",
      lambda: sorted(net1.calls) == sorted(["marks%d@0" % n for n in N.MARK_LAYERS] + list(N.TYPES))
      and [c[:5] for c in net1.calls[:3]] == ["marks"] * 3 and set(net1.calls[-len(N.SEABED):]) == set(N.SEABED)
      and all("&bbox=60.2500,5.0000,60.5000,5.2500,urn" in u for u in net1.urls[3:]) and all(u.isascii() for u in net1.urls)
      and "geometry=5.0000,60.2500,5.2500,60.5000&" in net1.urls[0], lambda: net1.calls)
net1b = Net()
src1b = source(net1b, "c1b")
away = [src1b.may_chart(b) for b in ((-70.75, 43.0, -70.5, 43.25), (6.0, 60.25, 6.25, 60.5), (5.0, 61.0, 5.25, 61.25), (4.75, 60.25, 5.0, 60.5))]
none1 = read(src1b, (6.0, 60.25, 6.25, 60.5))
check("1b. A BOX NO BOX OF THE INDEX REACHES, or that only touches one, asks nothing of anyone and is answered no chart; a point lies in its square",
      lambda: away == [False] * 4 and none1[0] == [] and none1[1]["cells"] == [] and not net1b.calls
      and src1b.may_chart((5.75, 60.75, 6.0, 61.0)) and src1b.may_chart((4.9, 59.9, 5.01, 60.01))
      and src1b.may_chart((5.1, 60.3, 5.1, 60.3)), lambda: (away, none1, net1b.calls))
many = Net(mks={10: [(1000 + i, 1000, "Spesialbøye", None) for i in range(5)], 9: [], 3: []})
page, N.MARKS_PAGE = N.MARKS_PAGE, 2
try:
    f1c = read(source(many, "c1c"))[0]
finally:
    N.MARKS_PAGE = page
check("1c. THE MARKS COME BY THE PAGE, and every page is asked for",
      lambda: len(of(f1c, "BOYSPP/1")) == 5 and [c for c in many.calls if "marks10" in c] == ["marks10@0", "marks10@2", "marks10@4"],
      lambda: many.calls[:6])


# ── 2. an answer that is not whole ──────────────────────────────────────────────────────────────────────────────────
def refused(sub, **kw):
    return fault(read, source(Net(**kw), sub))


good = gml("Dybdeareal", SEA["Dybdeareal"])
open_ring = good.replace(b"</gml:posList>", b" 60.3 5.1</gml:posList>", 1)
BAD = {
    "cut short": good[:len(good) // 2],
    "cut between features": good[:good.index(b"</wfs:member>") + 13],
    "an error": b'<?xml version="1.0"?><ows:ExceptionReport xmlns:ows="x"><ows:Exception/></ows:ExceptionReport>',
    "a document type": good.replace(b"<wfs:Feat", b'<!DOCTYPE x [<!ENTITY a "60">]><wfs:Feat', 1),
    "a ring that does not close": open_ring,
    "a depth that is no number": good.replace(b">0.5<", b">nan<"),
    "a depth in words": good.replace(b">0.5<", b">shoal<"),
    "a position without its pair": good.replace(b"<gml:posList>", b"<gml:posList>60.3 ", 1),
    "a feature with no position": good.replace(b"<wfs:member>", b"<wfs:member><app:Dybdeareal/></wfs:member><wfs:member>", 1),
    "another document": b"<html><body>Service unavailable</body></html>",
    "a document type in UTF-16": good.decode("utf-8").replace("UTF-8", "UTF-16").replace(
        "<wfs:Feat", '<!DOCTYPE x [<!ENTITY a "60">]><wfs:Feat', 1).encode("utf-16"),
}
got2 = {k: refused("c2" + k.replace(" ", "")[-12:], raw={"Dybdeareal": v}) for k, v in BAD.items()}
odd2 = refused("c2odd", raw={"KaiBrygge": gml("KaiBrygge", [line((1000, 1000), (2000, 2000))]).replace(b"<gml:posList>", b"<gml:posList>60.3 ", 1)})
check("2. AN ANSWER THAT IS CUT SHORT, AN ERROR, OR DOES NOT READ refuses the square, its type named (%d kinds)" % len(BAD),
      lambda: all(v and "square NOD2954 was refused: its Dybdeareal" in v for v in got2.values()) and "its KaiBrygge" in (odd2 or ""),
      lambda: (got2, odd2))
recount, N.RECOUNT = N.RECOUNT, 3
try:
    net2b, net2c = Net(hits={"Dybdeareal": 9}), Net()
    short2, whole2 = fault(read, source(net2b, "c2b")), read(source(net2c, "c2c"))[0]
finally:
    N.RECOUNT = recount
check("2b. ... and one that gives fewer features than the service counts - asked of a large answer only - is refused: a limit of the "
      "service's own would cut one without a word",
      lambda: "it gives 4 features of 9" in (short2 or "") and len(whole2) == len(f1) and N.RECOUNT <= 1000
      and [c for c in net2c.calls if c.startswith("count")] == ["count Grunne", "count Dybdepunkt", "count Dybdeareal"], lambda: (short2, net2c.calls))
most, N.MAX_BYTES = N.MAX_BYTES, len(good) - 1
huge2 = refused("c2d")
N.MAX_BYTES = most
asked2 = []
plain2 = N.NorwegianDepths(os.path.join(TMP, "c2e"))
plain2._urlopen = lambda *a: asked2.append(a) or b"x"
plain2._get("https://wfs.example/one")
check("2d. ... and one past MAX_BYTES; each is given FETCH_S to arrive, and asked for under a name that says no more than what it is",
      lambda: "its Dybdeareal is 0 MB" in (huge2 or "") and most >= 5e8 and [(a[0],) + a[2:] for a in asked2]
      == [("https://wfs.example/one", 300.0, "chart-reader/1.0")], lambda: (huge2, asked2))
mk2 = fault(N.read_marks, b'{"error": {"code": 500, "message": "x"}}', (W, S)), fault(N.read_marks, b"<html>", (W, S))
check("2c. ... and marks answered as an error, or in another form", lambda: all(mk2), lambda: mk2)

# ── 3. cut to the square ────────────────────────────────────────────────────────────────────────────────────────────
slant = area([(200000, 50000), (300000, 80000), (310000, 170000), (210000, 150000)], circle(250000, 110000, 300), minimumsdybde="5",
             maksimumsdybde="10")
net3 = Net(sea={"Dybdeareal": [slant], "Grunne": [point(U, 1000, dybde="1"), point(U - 1, 1000, dybde="1")],
                "KaiBrygge": [line((240000, 1000), (260000, 2000), (240000, 3000))]},
           mks={10: [(x, 5000, "Styrbord Lateralbøye", None) for x in (U, U - 1)]})
west3 = read(source(net3, "c3"))[0]
east3 = [f for f in read(source(net3, "c3", keep=True), EAST)[0]]
on = [sorted({p[1] for f in of(fs, "DEPARE/3") for r in rings_of(f) for p in r if p[0] == U}) for fs in (west3, east3)]
whole3 = size([[units(p) for p in zip(*[iter([float(v) for v in t.split()][::-1])] * 2)] for t in
               __import__("re").findall(r"<gml:posList>([^<]*)<", slant[0])])
check("3. CUT TO THE SQUARE: an area over the line between two squares is in each by its part, its hole with it, the parts meeting "
      "point for point and their areas the whole's",
      lambda: len(on[0]) == 4 and on[0] == on[1]
      and abs(sum(size(rings_of(f)) for fs in (west3, east3) for f in of(fs, "DEPARE/3")) - whole3) < 2e-4 * whole3
      and all(0 <= p[0] <= U for f in west3 for r in (rings_of(f) if f["geometry"]["type"] == "Polygon" else []) for p in r),
      lambda: (on, [size(rings_of(f)) for fs in (west3, east3) for f in of(fs, "DEPARE/3")], whole3))
check("3b. ... a point or a mark on that line in one square, the eastern; and a quay that crosses it and comes back in two parts, then one",
      lambda: [len(of(fs, c)) for fs in (west3, east3) for c in ("UWTROC/1", "BOYLAT/1")] == [1] * 4 and [len(of(fs, "SLCONS/2")) for fs in (west3, east3)] == [2, 1],
      lambda: [[f["geometry"] for f in of(fs, c)] for fs in (west3, east3) for c in ("UWTROC/1", "BOYLAT/1", "SLCONS/2")])


# ── 4. thinned, and still whole ─────────────────────────────────────────────────────────────────────────────────────
def off_line(pts, line_):
    """The farthest any of `pts` lies from the line, meters."""
    far = 0.0
    for px, py in pts:
        best = 1e9
        for (ax, ay), (bx, by) in zip(line_, line_[1:]):
            dx, dy, qx, qy = (bx - ax) * KX, (by - ay) * KY, (px - ax) * KX, (py - ay) * KY
            n = dx * dx + dy * dy
            t = 0.0 if not n else max(0.0, min(1.0, (qx * dx + qy * dy) / n))
            best = min(best, (qx - t * dx) ** 2 + (qy - t * dy) ** 2)
        far = max(far, best)
    return math.sqrt(far)


def near_x(f, x, by=3000):
    return [p for r in rings_of(f) for p in r if abs(p[0] - x) < by]


sea4 = {(f["properties"].get("DRVAL1"), f["properties"].get("DRVAL2")): f for f in of(f1, "DEPARE/3")}
land4 = of(f1, "LNDARE/3")
given = sum(len(r) for r in (SHORE, L2, L20, L50))
kept4 = {x: sorted(set(near_x(sea4[k], x))) for x, k in ((50000, (0.5, 2.0)), (100000, (0.5, 2.0)), (150000, (2.0, 20.0)), (200000, (20.0, 50.0)))}
other = {50000: land4[0] if size(rings_of(land4[0])) > size(rings_of(land4[1])) else land4[1], 100000: sea4[(2.0, 20.0)],
         150000: sea4[(20.0, 50.0)], 200000: sea4[(50.0, 100.0)]}
check("4. THINNED ALIKE: the line two areas share is the same points in both, a tenth of those given or fewer",
      lambda: all(kept4[x] == sorted(set(near_x(other[x], x))) and len(kept4[x]) > 2 for x in kept4)
      and sum(len(v) for v in kept4.values()) < given / 10, lambda: (given, {x: len(v) for x, v in kept4.items()}))
tiled = sum(size(rings_of(f)) for f in of(f1, "DEPARE/3") + land4)
check("4b. ... SO THE AREAS STILL TILE THE SEABED, no gap and no overlap: theirs sum to the water and land given, to the unit",
      lambda: tiled == 2 * 225000 * U, lambda: (tiled, 2 * 225000 * U))
drift = {x: (off_line([p for p in ln if 0 <= p[1] <= U][::7], sorted(kept4[x], key=lambda p: p[1])), len(kept4[x]))
         for x, ln in ((50000, SHORE), (150000, L20), (200000, L50))}
DEEP4 = area(strip(L50, END), minimumsdybde="30", maksimumsdybde="100")
for what, beside in (("19 m", {"Dybdeareal": [area(strip(EDGE_W, L50), minimumsdybde="19", maksimumsdybde="30"), DEEP4]}),
                     ("a cliff", {"Landareal": [area(strip(EDGE_W, L50))], "Dybdeareal": [DEEP4]})):
    fs4 = read(source(Net(sea=beside, mks={}), "c4" + what[:2].strip()))[0]
    drift[what] = (off_line([p for p in L50 if 0 <= p[1] <= U][::7], sorted(near_x(of(fs4, "DEPARE/3")[0], 200000), key=lambda p: p[1])), 0)
check("4c. ... each line within THIN_M of where it was, and THIN_DEEP_M only where both sides are THIN_DEEP_AT_M deep: the line at "
      "20 m is the shallower side's, and one with 19 m beside it, or land, is not deep",
      lambda: drift[50000][0] <= N.THIN_M * 1.01 and drift[150000][0] <= N.THIN_M * 1.01 and N.THIN_M < drift[200000][0] <= N.THIN_DEEP_M * 1.01
      and 0 < drift["19 m"][0] <= N.THIN_M * 1.01 and 0 < drift["a cliff"][0] <= N.THIN_M * 1.01
      and (N.THIN_M, N.THIN_DEEP_M, N.THIN_DEEP_AT_M) == (1.5, 10.0, 20.0), lambda: drift)
rough = [(0, 0), (30, 4), (60, -9), (500, 3), (900, 40), (1000, 900), (990, 1400), (700, 1390), (690, 100), (705, 95), (702, 2000)]
thin4 = [N.thin_line(rough, t, KX, KY) for t in (1.5, 10.0, 60.0)]
spur = [(0, 0), (1000, 0), (5000, 0), (2000, 10), (1500, 0)]                   # a tongue: out along a line and back beside it
tip4 = N.thin_line(spur, 10.0, KX, KY)
check("4d. ... a line that doubles back too, within half as much again, its ends kept, and the same points whichever way it runs",
      lambda: all(off_line(rough, p) <= 1.5 * t and p[0] == rough[0] and p[-1] == rough[-1] and set(p) <= set(rough)
                  for p, t in zip(thin4, (1.5, 10.0, 60.0))) and len(thin4[2]) < len(rough) and off_line(spur, tip4) <= 10,
      lambda: ([(len(p), round(off_line(rough, p), 2)) for p in thin4], tip4))
lobe = [(a / 50, 300 * (1 - ((a / 50) ** 2 - 0.16) ** 2)) for a in range(-40, 41)]       # two smooth ends, as far from the point of it
fan = [(9000, 9000)] + [(9000 + round(r * math.cos(q) / KX), 9000 + round(r * math.sin(q) / KY)) for q, r in lobe]
fan4 = N.thin_rings([([fan], 2.0), ([fan[5::-1] + fan[:5:-1]], 5.0)], KX, KY)
check("4f. ... and a loop two areas share, its two farthest points as far as each other, is the same points given either way round",
      lambda: set(fan4[0][0]) == set(fan4[1][0]) and 3 < len(fan4[0][0]) < 30, lambda: fan4)
holes4 = [size([r]) for r in rings_of(sea4[(2.0, 20.0)])[1:]]
dry4 = sea4[(None, 0.5)]
check("4e. AN ISLET A METER ACROSS IS KEPT, and the hole it lies in, whole; the drying bank thinned, with its hole alike",
      lambda: sorted(holes4) == sorted([size([ISLET + ISLET[:1]]), size(rings_of(dry4))])
      and size(rings_of(land4[1])) == size([ISLET + ISLET[:1]]) and 8 < len(rings_of(dry4)[0]) < 60,
      lambda: (holes4, size([ISLET + ISLET[:1]]), len(rings_of(dry4)[0])))

# ── 5. what each thing is ───────────────────────────────────────────────────────────────────────────────────────────
sea5 = {k: [point(1000, 1000, dybde="3") if p == 1 else line((1000, 1000), (9000, 1000)) if p == 2 else area(circle(99999, 99999, 500))]
        for k, (_c, p) in N.TYPES.items()}
sea5["Dybdeareal"] = [area(circle(99999, 99999, 500), minimumsdybde="5", maksimumsdybde="10")]
sea5["MudretOmråde"] = [area(circle(19999, 99999, 500), minimumsdybde="7")]
sea5["Datakvalitet"] = [area(circle(99999, 99999, 500), catzoc="B"), area(circle(19999, 99999, 500), catzoc="Z")]
WHAT = {"Landareal": "LNDARE/3 {}", "Tørrfall": "DEPARE/3 {'DRVAL2': 0.5}", "MudretOmråde": "DRGARE/3 {'DRVAL1': 7.0}",
        "IkkeKartlagtSjømåltOmr": "UNSARE/3 {}", "Flytedokk": "FLODOC/3 {}", "Dybdeareal": "DEPARE/3 {'DRVAL1': 5.0, 'DRVAL2': 10.0}",
        "Tørrdokk": "DRYDOC/3 {}", "Pir": "SLCONS/3 {}", "Fareområde": "OBSTRN/3 {}", "Datakvalitet": "M_QUAL/3 {'CATZOC': 3} M_QUAL/3 {}",
        "Skjær": "LNDARE/1 {}", "Grunne": "UWTROC/1 {'VALSOU': 3.0}", "Dybdepunkt": "SOUNDG/1 {}", "KaiBrygge": "SLCONS/2 {}",
        "Utstikker": "SLCONS/2 {}", "Molo": "SLCONS/2 {}", "Bølgebryter": "SLCONS/2 {}", "Spuntvegger": "SLCONS/2 {}",
        "Strømbryter": "SLCONS/2 {}", "BygningsmessigAnleggVann": "SLCONS/2 {}", "Rampe": "SLCONS/2 {}", "Slipp": "SLCONS/2 {}",
        "Dike": "DYKCON/2 {}", "HavElvSperre": "GATCON/2 {}"}


def alone(kind):
    """What one type's features come out as, with nothing else of the data in the square but a depth area far off."""
    sea = {"Dybdeareal": [area(circle(200000, 200000, 500), minimumsdybde="1", maksimumsdybde="2")]}
    n0 = len(read(source(Net(sea=sea, mks={}), "c5"))[0]) if kind != "Dybdeareal" else 0
    fs = read(source(Net(sea={**sea, kind: sea5[kind]}, mks={}), "c5"))[0]
    return " ".join("%s %s" % (f["cls"], f["properties"]) for f in fs
                    if f["cls"] != "M_COVR/3" and not (f["cls"] == "UNSARE/3" and len(f["geometry"]["coordinates"][0]) == 5)
                    and f["properties"] != {"DRVAL1": 1.0, "DRVAL2": 2.0}), n0


got5 = {k: alone(k)[0] for k in N.TYPES}
check("5. WHAT EACH THING IS: its class and attributes, every type of the service's that is read (%d)" % len(WHAT),
      lambda: got5 == WHAT, lambda: {k: (v, WHAT.get(k)) for k, v in got5.items() if v != WHAT.get(k)} or "all")
MARK_IS = {
    "Babord Lateralbøye": ("BOYLAT", {"CATLAM": 1}), "Styrbord Lateralbøye": ("BOYLAT", {"CATLAM": 2}),
    "Babord Lateralmerke": ("BCNLAT", {"CATLAM": 1}), "Styrbord Lateralmerke": ("BCNLAT", {"CATLAM": 2}),
    "Nordkardinalbøye": ("BOYCAR", {"CATCAM": 1}), "Østkardinalbøye": ("BOYCAR", {"CATCAM": 2}),
    "Sørkardinalbøye": ("BOYCAR", {"CATCAM": 3}), "Vestkardinalbøye": ("BOYCAR", {"CATCAM": 4}),
    "Isolert Farebøye": ("BOYISD", {}), "Isolert Fare Fastmerke": ("BCNISD", {}), "Senterledbøye": ("BOYSAW", {}),
    "Senterled Fastmerke": ("BCNSAW", {}), "Spesialbøye": ("BOYSPP", {}), "Spesial Fastmerke": ("BCNSPP", {}),
    "Andre Fastmerker": ("BCNSPP", {}), "Udefinert": ("BCNSPP", {}), "Installasjonsbøye": ("BOYSPP", {}), "Lyktefundament": ("PILPNT", {}),
    "": None, None: None}
check("5b. ... AND EVERY KIND OF MARK the agency lists, a lateral one by its hand (%d)" % len(MARK_IS),
      lambda: all(N.mark_class(k) == v for k, v in MARK_IS.items()),
      lambda: {k: N.mark_class(k) for k, v in MARK_IS.items() if N.mark_class(k) != v} or "all")
snd, boy, rocks = of(f1, "SOUNDG/1"), of(f1, "BOYLAT/1"), of(f1, "UWTROC/1")
check("5c. the soundings are given with their depths, one with none not at all, a mark with its name, a rock with no depth as one whose depth is not known - and "
      "each record by an id of its own that names the square and the day",
      lambda: [p[2] for p in snd[0]["geometry"]["coordinates"]] == [12.5, 13.0] and boy[0]["properties"] == {"CATLAM": 2, "OBJNAM": "Synthetic 1"}
      and [r["properties"] for r in rocks] == [{"VALSOU": 4.0}, {}] and len({f["oid"] for f in f1}) == len(f1)
      and all(f["oid"].startswith("NOD2954_F%d_20" % N.FORM) for f in f1), lambda: (snd[0]["geometry"], boy[0], f1[0]["oid"]))
both = [(70000, 70000, "Lyktefundament", "A"), (70000, 70000, "Babord Lateralmerke", "A")]
f5d = read(source(Net(mks={9: both[1:], 3: both}), "c5d"))[0]
check("5d. a mark both layers list is one mark, and a light's base at the same place another object",
      lambda: len(of(f5d, "BCNLAT/1")) == 1 and len(of(f5d, "PILPNT/1")) == 1, lambda: [f["cls"] for f in f5d if f["cls"][:3] in ("BCN", "PIL")])

# ── 6. water the data says nothing of ───────────────────────────────────────────────────────────────────────────────
bare6 = [rings_of(f)[0] for f in of(f1, "UNSARE/3")]
check("6. WATER THE DATA SAYS NOTHING OF IS UNSURVEYED: from the last depth area's edge to the square's, and nowhere else",
      lambda: len(bare6) == 1 and abs(min(p[0] for p in bare6[0]) - 225000) <= 125
      and max(p[0] for p in bare6[0]) == U and {p[1] for p in bare6[0]} == {0, U}, lambda: bare6)
ell = N.bare_rects([[[(0, 0), (U, 0), (U, U // 2), (0, U // 2)]], [[(0, U // 2), (U // 2, U // 2), (U // 2, U), (0, U)]]])
hole = N.bare_rects([[[(0, 0), (U, 0), (U, U), (0, U)], [(U // 4, U // 4), (U // 2, U // 4), (U // 2, U // 2), (U // 4, U // 2)]]])
check("6b. ... its corner, and the hole in an area that nothing fills; all of a square with nothing in it, none of one covered",
      lambda: ell == [(U // 2, U // 2, U, U)] and hole == [(U // 4 + 0, round(U / 4), U // 2, U // 2)] and N.bare_rects([]) == [(0, 0, U, U)]
      and N.bare_rects([[[(0, 0), (U, 0), (U, U), (0, U)]]]) == [], lambda: (ell, hole))
net6 = Net(sea={"Landareal": [area(circle(99999, 99999, 5000))]}, mks={10: [(5, 5, "Spesialbøye", None)]})
src6 = source(net6, "c6")
f6, i6 = read(src6)
n6 = len(net6.calls)
read(src6)
check("6c. A SQUARE WITH NO DEPTH IN IT IS NO CHART: nothing of it given, its water no more charted than before - and that kept, not "
      "asked for again", lambda: f6 == [] and i6["cells"] == ["NOD2954"] and len(net6.calls) == n6 == len(N.TYPES) + 3, lambda: (f6[:2], i6, n6))

# ── 7. fetched once ─────────────────────────────────────────────────────────────────────────────────────────────────
clock = Clock()
net7 = Net()
src7 = source(net7, "c7", now=clock)
read(src7)
n7 = len(net7.calls)
f7b = read(source(net7, "c7", keep=True, now=clock))[0]
again7 = len(net7.calls)
clock.t += 6.5 * DAY
read(src7)
week7 = len(net7.calls)
clock.t += 1.0 * DAY
f7c, i7c = read(src7)
for n in os.listdir(src7.cells_dir):                   # its day is the clock's, its file's time the disk's
    os.utime(os.path.join(src7.cells_dir, n), (clock.t, clock.t))
check("7. FETCHED ONCE, the next read and the next process's answered from the copy kept - AND AGAIN AFTER A WEEK, the older copy gone",
      lambda: again7 == week7 == n7 and len(f7b) == len(f1) and len(net7.calls) == 2 * n7 and not i7c["stale"] and len(os.listdir(src7.cells_dir)) == 1,
      lambda: (n7, again7, week7, len(net7.calls), os.listdir(src7.cells_dir)))
clock.t += 8 * DAY
net7.down = True
f7d, i7d = read(src7)
asked7 = len(net7.calls)
i7e = read(src7)[1]
check("7b. WITH THE SERVICE SILENT THE COPY KEPT IS READ AND SAID, and the service not asked again at once",
      lambda: len(f7d) == len(f1) and i7d["stale"] == i7e["stale"] == ["NOD2954"] and asked7 == 2 * n7 + 1 == len(net7.calls)
      and src7.days(SQ) == [time.strftime("%Y-%m-%d", time.gmtime(clock.t - 8 * DAY))], lambda: (i7d, asked7, n7, src7.days(SQ)))
net7f = Net(raw={"Dybdeareal": good[:900]})
src7f = source(net7f, "c7f")
twice = [fault(read, src7f), fault(read, src7f)]
check("7c. A SQUARE REFUSED is not asked for again at once, and with no copy its read fails",
      lambda: "was refused" in twice[0] and "asked again shortly" in twice[1] and net7f.calls.count("Dybdeareal") == 1, lambda: twice)
net7g = Net()
net7g.slow = 0.02
a7, b7 = source(net7g, "c7g"), source(net7g, "c7g", keep=True)
os.makedirs(a7.root, exist_ok=True)
got7g = []
ts = [threading.Thread(target=lambda s=s: got7g.append(len(read(s)[0]))) for s in (a7, b7, a7)]
[t.start() for t in ts]
[t.join(60) for t in ts]
check("7d. THREE READS AT ONCE, one of them another process's, fetch it ONCE", lambda: got7g == [len(f1)] * 3 and len(net7g.calls) == n7,
      lambda: (got7g, len(net7g.calls)))
net7k = Net()
late, early = source(net7k, "c7k"), source(net7k, "c7k", keep=True)
marked, ended = late._marked, []


def between(name, secs):
    """The other process ends its fetch just after this one has looked for a copy, and before it takes the mark."""
    if name.startswith("refused_") and not ended:
        ended.append(len(read(early)[0]))
    return marked(name, secs)


late._marked = between
late7 = len(read(late)[0])
check("7d2. ... nor is it fetched again by one that looked for a copy just before the other had kept its own",
      lambda: ended == [len(f1)] == [late7] and len(net7k.calls) == n7 and not os.path.exists(os.path.join(late.root, "square_NOD2954.busy")),
      lambda: (ended, late7, len(net7k.calls), n7))
left = source(Net(), "c7h")
os.makedirs(left.root, exist_ok=True)
busy = os.path.join(left.root, "square_NOD2954.busy")
open(busy, "w").close()
os.utime(busy, (time.time() - 2 * N.FETCH_S - 60,) * 2)
check("7e. ... and the mark of a process that ended in the middle of it does not hold the square for ever",
      lambda: len(read(left)[0]) == len(f1) and not os.path.exists(busy))
kept7 = os.listdir(src1.read_dir)


def tags():
    X._tag = None
    return N.NorwegianDepths._reader_tag(), X.reader_tag()


was7 = N._tag
tags7 = [tags()]
N._tag = "another"
tags7.append(tags())
N._tag = was7
tags7.append(tags())
check("7f. a kept read is named by its reader, this file's code and the cells': one kept by another version is not read",
      lambda: len(kept7) == 1 and N.NorwegianDepths._reader_tag() in kept7[0] and N.NorwegianDepths._reader_tag() != E.reader_tag()
      and X.reader_tag() not in (E.reader_tag(), N.code_tag()) and tags7[0] == tags7[2] and not set(tags7[0]) & set(tags7[1]),
      lambda: (kept7, tags7))
torn = source(Net(), "c7i")
read(torn)
for d in (torn.cells_dir, torn.read_dir):
    for n in os.listdir(d):
        with open(os.path.join(d, n), "r+b") as f:
            f.truncate(200)
torn2 = source(Net(), "c7i", keep=True)
t7i = fault(read, torn2)
check("7g. a copy damaged on the disk fails its read, said, and is had again by the next",
      lambda: "does not read" in (t7i or "") and len(read(torn2)[0]) == len(f1), lambda: t7i)

# ── 8. through the console ──────────────────────────────────────────────────────────────────────────────────────────
E.RiverCells.SHIPPED_CATALOG = None
A.ENC_DIR, A.ENC_SOURCE, A.ENC_TILE_IN_PROCESS = os.path.join(TMP, "enc"), "cells", True
os.makedirs(A.ENC_DIR)


def merc(lon, lat):
    r = 6378137.0
    return [math.radians(lon) * r, r * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))]


def console(net, sub):
    """The console's sources on folders of this suite: NOAA's catalog with one cell, on the other side of the ocean."""
    root = os.path.join(TMP, sub)
    far = [(-70.0, 43.0), (-69.0, 43.0), (-69.0, 44.0), (-70.0, 43.0)]
    cat = json.dumps({"type": "FeatureCollection", "features": [
        {"type": "Feature", "properties": {"enc_ed_up": "US4TSTNO_ED001_UP000", "scale_band": 4, "title": "Test"},
         "geometry": {"type": "Polygon", "coordinates": [[merc(*p) for p in far]]}}]}).encode()

    def ask(url):
        return cat if url == E.CATALOG_URL else net(url)
    A.S57_DIR, A.IENC_DIR, A.WORLD_DIR = (os.path.join(root, d) for d in ("s57", "ienc", "world"))
    A._enc_cells_src = E.CellSource(A.S57_DIR, ssl_context=A._enc_ssl, fetch=ask)
    A._enc_river_src = (E.RiverCells(A.IENC_DIR, ssl_context=A._enc_ssl, fetch=ask), E.RiverBuoys(A.IENC_DIR, ssl_context=A._enc_ssl, fetch=ask))
    A._enc_world_src = (A.WORLD_DIR, {c.BAND: c(os.path.join(A.WORLD_DIR, c.KEY), ssl_context=A._enc_ssl, fetch=net) for c in X.SOURCES})
    A._enc_down_until = 0.0


net8 = Net()
console(net8, "c8")
t8 = A._enc_tile_build(list(SQ))
roles = {}
for f in t8["features"]:
    roles.setdefault(f["role"], []).append(f)
deps = {(f["props"].get("DRVAL1"), f["props"].get("DRVAL2")): A._grid_danger(f) for f in roles.get("depth_area", ())}
check("8. THROUGH THE CONSOLE: the square is a tile's chart - its depths, land, rocks, structures and marks each in its role, its "
      "unsurveyed water as that, every square of it read",
      lambda: t8.get("complete") and not t8["unread_failed"] and {f["band"] for f in t8["features"]} == {"enc_no"}
      and {k: len(v) for k, v in roles.items() if k not in ("extra",)} == {
          "land": 2, "land_point": 1, "depth_area": 5, "unsurveyed": 1, "hazard_point": 3, "hazard_area": 1, "sounding": 1, "dock_line": 2,
          "chan_mark": 1},
      lambda: ({k: len(v) for k, v in roles.items()}, t8.get("unread_failed"), t8.get("note")))
check("8b. ... THE PLANNING GRID reads its depth areas as it reads every chart's, by the deepest water in one, nothing taken off: its "
      "depths are below about the lowest tide",
      lambda: deps == {(None, 0.5): 5, (0.5, 2.0): 20, (2.0, 20.0): 200, (20.0, 50.0): 500, (50.0, 100.0): 1000}
      and not any(f.get("mean_level") for f in t8["features"]), lambda: deps)
w8, c8 = A.fetch_enc_layered([5.1, 60.3, 5.12, 60.32])["world"], A.fetch_chart_info([5.1, 60.3, 5.12, 60.32])
today = time.strftime("%Y-%m-%d", time.gmtime())
SAID = [{"band": "enc_no", "country": "Norway", "publisher": "Kartverket, the Norwegian Mapping Authority, and Kystverket, the Norwegian "
         "Coastal Administration", "license": "CC BY 4.0 and NLOD 2.0", "enc": False, "issued": [today]}]
check("8c. ... AND SAID TO BE NO ENC, with whose it is, on what terms and from what day - on the tile and the chart card, whose square is "
      "named by where it lies; the other countries' are ENCs",
      lambda: w8 == SAID and c8["world"] == SAID and c8["cells"][0]["props"]["TITLE"] == "Depth data, 60.25 to 60.50 N, 5.00 E to 5.25 E"
      and c8["quality"][0]["props"] == {"CATZOC": 2} and [c.IS_ENC for c in X.SOURCES] == [True, True, False],
      lambda: (w8, c8["cells"], c8["quality"][:1]))
net8d = Net()
net8d.down = True
console(net8d, "c8d")
t8d, c8d = A._enc_tile_build(list(SQ)), A.fetch_chart_info([5.1, 60.3, 5.12, 60.32])
check("8d. A SERVICE THAT DOES NOT ANSWER leaves the water unread, and the failure is Norway's depth data's, named without its query",
      lambda: t8d["unread_failed"] and not t8d.get("complete") and "enc_no" in t8d["coverage_failed"] and c8d["failed"] and c8d["world_band"] == "enc_no"
      and c8d["note"].startswith("Norway's depth data could not be read (") and "resultOffset" not in c8d["note"], lambda: (t8d.get("note"), c8d))

# ── 9. the index shipped ────────────────────────────────────────────────────────────────────────────────────────────
N.INDEX_PATH = SHIPPED
ship = source(Net(), "c9")
THERE = {"Oslo": (10.6, 59.8), "Bergen": (5.2, 60.4), "Lofoten": (13.6, 68.1), "Vardo": (31.1, 70.4), "Longyearbyen": (15.5, 78.25)}
NOT_THERE = {"Portsmouth NH": (-70.7, 43.07), "Nome": (-165.4, 64.5), "Juneau": (-134.4, 58.3), "Puerto Rico": (-66.1, 18.5),
             "the Wadden Sea": (5.2, 53.2), "Hamburg": (9.9, 53.5), "Duisburg": (6.7, 51.4)}


def on_index(p):
    return ship.may_chart((p[0] - 0.01, p[1] - 0.01, p[0] + 0.01, p[1] + 0.01))


check("9. THE INDEX SHIPPED names Norway's coast and Svalbard, and no water of the US, the Netherlands or Germany's rivers",
      lambda: all(on_index(p) for p in THERE.values()) and not any(on_index(p) for p in NOT_THERE.values()) and len(ship._shipped()) > 150,
      lambda: ({k: on_index(p) for k, p in {**THERE, **NOT_THERE}.items()}, len(ship._shipped())))
gone = []
for i, text in enumerate((None, '{"boxes": {"60": [[5', '{"boxes": {"60": [["x", 5]]}}', "[]")):
    N.INDEX_PATH = os.path.join(TMP, "gone%d.json" % i)
    if text is not None:
        with open(N.INDEX_PATH, "w") as f:
            f.write(text)
    gone.append(source(Net(), "c9b").may_chart(SQ))
check("9b. ... and one that is missing, cut short or in another form names no box and stops no read", lambda: gone == [False] * 4, lambda: gone)

shutil.rmtree(TMP, ignore_errors=True)
if fails:
    print("\n%d CHECK(S) FAILED (%d ran)" % (fails, ran))
    sys.exit(1)
print("\nall checks passed (%d)" % ran)
