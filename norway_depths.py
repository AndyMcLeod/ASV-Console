"""norway_depths.py - Norway's depth data, for water NOAA does not chart (2026-12-14).

WHAT IT IS. Norway sells its ENCs. Its mapping authority (Kartverket) publishes the depth data they are drawn from, free to
use, copy and change with the source named (CC BY 4.0): depth areas and soundings below chart datum, land, rocks, quays,
zones of confidence, for all of Norway's salt water and Svalbard. The coastal agency (Kystverket) publishes the marks (NLOD
2.0). Neither is a chart, and the mapping authority says its data is not approved for navigation - so the console says that
wherever it names this source (static/js/chartsource.js), and it stands last, as the other countries' charts do
(world_cells.py): a square of water is read from here only where no NOAA chart covers it at any scale.

NOT IN IT: bridges, overhead lines, cables, wrecks, channels. A route here is not judged against an air draft.

SQUARES, NOT CELLS. The data is served by the box, as GML and GeoJSON. The console reads it by its own chart tile's square, a
quarter of a degree: each square is fetched once (about 110 MB in a populated fjord, half a minute), cut to the square and kept
(<root>/cells/<SQUARE>_<day>.zip), and read from there. From then on a square is a cell to the rest of the console
(enc_cells.CellSource): its records carry the classes and attributes of the S-57 object each one is, so the keep-out model, the
planning grid and the guard read them as they read a cell's.
  - THE INDEX (data/world/no.json) ships which boxes of one degree hold a depth area (tools/norway_index.py counted them). A
    box none of them reaches asks nothing of anyone. A square in one that turns out to hold none is kept as that: no chart.
  - A square is asked for again after FRESH_S, a week: the depth data is reissued weekly. One that cannot be had is read from
    the copy kept, and said (`stale`).

THINNED, AND HOW. The data gives a corner of a shore or a contour every meter or so: 3 to 4 million in a square. Each line is
thinned to within THIN_M of where it was (half as much again where it doubles back), and THIN_DEEP_M where the water is
THIN_DEEP_AT_M or more on both sides; a ring that would come to nothing is kept as it was given. A line two
areas share is thinned ONCE, for both, so no gap and no overlap opens between them: the areas tile the seabed in the data
(measured over Bergen: 913,000 of 917,000 edges shared exactly) and still do after.

WATER IT SAYS NOTHING OF IS UNSURVEYED. The data stops at the coast's land areas, at a lake and at another country's water. A
part of a square that no depth area, land or drying area covers is given as an unsurveyed area (UNSARE), which the console
refuses to every vessel: never open water because nothing was said of it.
"""
import hashlib
import io
import itertools
import json
import math
import os
import re
import time
import urllib.parse
import xml.etree.ElementTree as ET
import zipfile

import enc_cells

INDEX_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "world", "no.json")
INDEX_DEG = 1                   # the side of the index's boxes, degrees
STEP = 0.25                     # a square's side, degrees: the console's chart tile (asv_console.ENC_TILE_DEG)
UNIT = 250000                   # the side in the units a square is kept in: a millionth of a degree, 0.11 m
FETCH_S = 300.0                 # one answer's whole download: the largest seen is 83 MB in 12 s
MAX_BYTES = 600 * 1000000       # an answer past this is not read
RECOUNT = 1000                  # an answer of this many features or more is checked against the service's own count of them:
                                # the service gives no count with an answer, and a limit of its own would cut one unsaid
AGENT = "chart-reader/1.0"
FRESH_S = 7 * 86400
THIN_M, THIN_DEEP_M, THIN_DEEP_AT_M = 1.5, 10.0, 20.0
BARE = 2048                     # the unsurveyed remainder is told in a raster this many across: about 7 m by 14 m
M_PER_DEG = 111320.0
FORM = 1                        # what a kept square is written as; one of another form is fetched again

DEPTHS_URL = ("https://wfs.geonorge.no/skwms1/wfs.dybdedata?service=WFS&version=2.0.0&request=GetFeature%s"
              "&srsName=urn:ogc:def:crs:EPSG::4326&bbox=%s,urn:ogc:def:crs:EPSG::4326&typeNames=app:%s")
MARKS_URL = ("https://maps.kystverket.cloudgis.no/enterprise/rest/services/PROD/nfs_sistop_ekstern_prod/MapServer/%d/query"
             "?where=1%%3D1&geometry=%s&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326"
             "&spatialRel=esriSpatialRelIntersects&outFields=objectid,sjomerke_nr,navn,type_id&orderByFields=objectid"
             "&resultOffset=%d&resultRecordCount=1000&f=geojson")
MARKS_PAGE = 1000

# The depth service's types that are read: name -> (S-57 class, primitive). The seabed's own come first (SEABED): they tile it.
SEABED = ("Landareal", "Tørrfall", "MudretOmråde", "IkkeKartlagtSjømåltOmr", "Flytedokk", "Dybdeareal")
TYPES = {
    "Landareal": ("LNDARE", 3), "Tørrfall": ("DEPARE", 3), "MudretOmråde": ("DRGARE", 3), "IkkeKartlagtSjømåltOmr": ("UNSARE", 3),
    "Flytedokk": ("FLODOC", 3), "Dybdeareal": ("DEPARE", 3),
    "Tørrdokk": ("DRYDOC", 3), "Pir": ("SLCONS", 3), "Fareområde": ("OBSTRN", 3), "Datakvalitet": ("M_QUAL", 3),
    "Skjær": ("LNDARE", 1), "Grunne": ("UWTROC", 1), "Dybdepunkt": ("SOUNDG", 1),
    "KaiBrygge": ("SLCONS", 2), "Utstikker": ("SLCONS", 2), "Molo": ("SLCONS", 2), "Bølgebryter": ("SLCONS", 2),
    "Spuntvegger": ("SLCONS", 2), "Strømbryter": ("SLCONS", 2), "BygningsmessigAnleggVann": ("SLCONS", 2), "Rampe": ("SLCONS", 2),
    "Slipp": ("SLCONS", 2), "Dike": ("DYKCON", 2), "HavElvSperre": ("GATCON", 2),
}
DRYING_M = 0.5                  # a drying area (Tørrfall) is what lies shoaler than this below chart datum (its own edge's `dybde`)
CATZOC = {"A1": 1, "A2": 2, "B": 3, "C": 4, "D": 5, "U": 6}
# The coastal agency's layers: 10 floating marks, 9 fixed ones, 3 lights. A mark's `type_id` says what it is.
MARK_LAYERS = (10, 9, 3)
_HAND = {"Babord": 1, "Styrbord": 2}
_CARDINAL = {"Nord": 1, "Øst": 2, "Sør": 3, "Vest": 4}
_tag = None


def code_tag():
    """This file's own code: a kept read is another reader's when it changes (world_cells.reader_tag folds it in)."""
    global _tag
    if _tag is None:
        with open(__file__, "rb") as f:
            _tag = hashlib.sha1(f.read()).hexdigest()[:12]
    return _tag


def url_of(kind, box, hits=False):
    """The request for a type's features that reach into the box (W, S, E, N), or for their number alone."""
    return DEPTHS_URL % ("&resultType=hits" if hits else "", "%.4f,%.4f,%.4f,%.4f" % (box[1], box[0], box[3], box[2]),
                         urllib.parse.quote(kind))


def mark_class(type_id):
    """(S-57 class, attributes) of a mark by its type in the agency's words, or None for one that says nothing: a
    buoy ends in -bøye. Lateral hands are the chart's: port-hand 1, starboard-hand 2, whatever the color."""
    t = (type_id or "").strip()
    buoy = "bøye" in t.lower()
    pre = "BOY" if buoy else "BCN"
    for word, cat in _HAND.items():
        if t.startswith(word):
            return pre + "LAT", {"CATLAM": cat}
    for word, cat in _CARDINAL.items():
        if t.lower().startswith(word.lower() + "kardinal"):
            return pre + "CAR", {"CATCAM": cat}
    if t.startswith("Isolert Fare"):
        return pre + "ISD", {}
    if t.startswith("Senterled"):
        return pre + "SAW", {}
    if t.startswith("Lyktefundament"):
        return "PILPNT", {}
    return (pre + "SPP", {}) if t else None      # special, "other", unnamed kinds: an object all the same


# ── the answers ─────────────────────────────────────────────────────────────────────────────────────────────────────
def _local(tag):
    return tag.rsplit("}", 1)[-1]


def read_gml(data, kind, at):
    """(One type's answer as [[id, values, rings or lines or a point], ...] in the square's own units, cut to the square; how
    many features it held), or ValueError. `at`: (W, S) in units. Positions are latitude first, in EPSG:4326 as asked."""
    if b"<!DOCTYPE" in data:                                # no entity of its own making
        raise ValueError("it declares a document type")
    if not data.rstrip().endswith(b"FeatureCollection>"):   # nor one hidden in UTF-16, which does not end in these bytes
        raise ValueError("it is cut short, or not a feature collection")
    prim, W, S, out = TYPES[kind][1], at[0], at[1], []
    root, n = None, 0
    try:
        for ev, el in ET.iterparse(io.BytesIO(data), events=("start", "end")):
            if root is None:
                root = el
            if ev == "start" or _local(el.tag) != "member":
                continue
            ident, vals, shapes = None, {}, []
            for c in el.iter():
                t = _local(c.tag)
                if t == ("pos" if prim == 1 else "posList"):
                    v = c.text.split()
                    ys = [round(float(q) * 1e6) - S for q in v[::2]]
                    xs = [round(float(q) * 1e6) - W for q in v[1::2]]
                    if len(xs) != len(ys) or not xs:
                        raise ValueError("a position of it has no pair")
                    if prim == 3 and (len(xs) < 4 or xs[0] != xs[-1] or ys[0] != ys[-1]):
                        raise ValueError("a ring of it does not close")
                    inside = min(xs) >= 0 and max(xs) <= UNIT and min(ys) >= 0 and max(ys) <= UNIT
                    away = not inside and (max(xs) <= 0 or min(xs) >= UNIT or max(ys) <= 0 or min(ys) >= UNIT)
                    (shapes[-1] if prim == 3 else shapes).append(None if away else (list(zip(xs, ys)), inside))
                elif t == "exterior":
                    shapes.append([])              # a polygon: its outline first, then its holes
                elif t == "lokalId":
                    ident = (c.text or "").strip()
                elif t in ("minimumsdybde", "maksimumsdybde", "dybde"):
                    vals[t] = float(c.text)
                    if not math.isfinite(vals[t]):
                        raise ValueError("a depth of it is %s" % c.text)
                elif t == "catzoc":
                    vals[t] = (c.text or "").strip()
            n += 1
            if not shapes:
                raise ValueError("a feature of it has no position")
            if prim == 3:
                for rings in shapes:
                    outer = cut_ring(*rings[0]) if rings and rings[0] else None
                    if outer:
                        holes = (cut_ring(*h) for h in rings[1:] if h)
                        out.append([ident, vals, [pack(outer)] + [pack(h) for h in holes if h]])
            elif prim == 2:
                geom = [ln for p in shapes if p for ln in ([p[0]] if p[1] else cut_line(p[0]))]
                if geom:
                    out.append([ident, vals, [pack(ln) for ln in geom]])
            else:
                x, y = shapes[0][0][0] if shapes[0] else (-1, -1)
                if 0 <= x < UNIT and 0 <= y < UNIT:
                    out.append([ident, vals, [[x, y]]])
            root.clear()
    except ET.ParseError as e:
        raise ValueError("it is not XML (%s)" % e)
    except (TypeError, IndexError, AttributeError, OverflowError) as e:
        raise ValueError("a feature of it does not read (%s)" % e)
    return out, n


def read_hits(data):
    """The number of features the service counts, of its answer to a request for that alone, or ValueError."""
    m = re.search(rb'numberMatched="(\d+)"', data[:4096])
    if not m:
        raise ValueError("it gives no count")
    return int(m.group(1))


def pack(pts):
    """A run of points as one flat list, the first as it is and each after it as its step from the one before."""
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    out = [0] * (2 * len(pts))
    out[::2] = xs[:1] + [b - a for a, b in zip(xs, xs[1:])]
    out[1::2] = ys[:1] + [b - a for a, b in zip(ys, ys[1:])]
    return out


def unpack(flat):
    return list(zip(itertools.accumulate(flat[::2]), itertools.accumulate(flat[1::2])))


def _cross(a, b, axis, at):
    """Where the segment meets the square's side - the same point whichever way round it is run: the units are whole, so the
    product is exact and one that falls halfway is halfway from both ends."""
    o = 1 - axis
    v = round(a[o] + (b[o] - a[o]) * (at - a[axis]) / (b[axis] - a[axis]))
    return (at, v) if axis == 0 else (v, at)


def cut_ring(ring, inside=False):
    """A ring cut to the square [0, UNIT]^2 (Sutherland-Hodgman), open (its first point not repeated), or None."""
    pts = ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else list(ring)
    for axis, at, low in () if inside else ((0, 0, True), (0, UNIT, False), (1, 0, True), (1, UNIT, False)):
        if not pts:
            return None
        out, prev = [], pts[-1]
        pin = (prev[axis] >= at) if low else (prev[axis] <= at)
        for cur in pts:
            cin = (cur[axis] >= at) if low else (cur[axis] <= at)
            if cin != pin:
                out.append(_cross(prev, cur, axis, at))
            if cin:
                out.append(cur)
            prev, pin = cur, cin
        pts = out
    out = [p for i, p in enumerate(pts) if p != pts[i - 1]]
    if len(out) < 3 or not sum(out[i - 1][0] * out[i][1] - out[i][0] * out[i - 1][1] for i in range(len(out))):
        return None
    return out


def cut_line(line):
    """The parts of a line inside the square."""
    out, cur = [], []
    for a, b in zip(line, line[1:]):
        seg = _cut_seg(a, b)
        if seg is None:
            continue
        if cur and cur[-1] == seg[0]:
            cur.append(seg[1])
        else:
            cur = [seg[0], seg[1]]
            out.append(cur)
    return out


def _cut_seg(a, b):
    for axis, at, low in ((0, 0, True), (0, UNIT, False), (1, 0, True), (1, UNIT, False)):
        ia, ib = ((p[axis] >= at) if low else (p[axis] <= at) for p in (a, b))
        if not ia and not ib:
            return None
        if not ia:
            a = _cross(a, b, axis, at)
        elif not ib:
            b = _cross(a, b, axis, at)
    return None if a == b else (a, b)


def read_marks(data, at):
    """([[id, type, name, (x, y)], ...], whether the service has more) of one page of marks, or ValueError."""
    try:
        d = json.loads(data.decode("utf-8"))
    except ValueError as e:
        raise ValueError("it is not JSON (%s)" % e)
    fs = d.get("features") if isinstance(d, dict) else None
    if not isinstance(fs, list):
        raise ValueError("it lists no marks (%s)" % json.dumps(d)[:120])
    out = []
    for f in fs:
        try:
            p, (lon, lat) = f["properties"], f["geometry"]["coordinates"][:2]
            x, y = round(lon * 1e6) - at[0], round(lat * 1e6) - at[1]
            ident = int(p["objectid"])
        except (KeyError, TypeError, ValueError, OverflowError) as e:
            raise ValueError("a mark of it does not read (%s)" % e)
        if 0 <= x < UNIT and 0 <= y < UNIT:
            out.append([ident, p.get("type_id"), (p.get("navn") or "").strip() or None, (x, y)])
    return out, len(fs) >= MARKS_PAGE or bool(d.get("exceededTransferLimit") or (d.get("properties") or {}).get("exceededTransferLimit"))


# ── thinning ────────────────────────────────────────────────────────────────────────────────────────────────────────
def thin_line(pts, tol, kx, ky):
    """The points of a line that keep it within `tol` meters of where it was (half as much again where it doubles back), its
    ends always. One pass: from
    the last point kept, the directions that pass within `tol` of every point since are a cone, narrowed at each; the first
    point outside it, or lying nearer than one already passed, ends the run at the point before it."""
    n = len(pts)
    if n < 3:
        return list(pts)
    atan2, asin, hypot, pi = math.atan2, math.asin, math.hypot, math.pi
    out, a = [pts[0]], 0
    while True:
        ax, ay = pts[a]
        base, lo, hi, far, k = None, -10.0, 10.0, 0.0, a + 1
        while k < n:
            dx, dy = (pts[k][0] - ax) * kx, (pts[k][1] - ay) * ky
            d = hypot(dx, dy)
            if d < far - tol / 2:
                break
            if d > tol:
                t = atan2(dy, dx)
                if base is None:
                    base, t = t, 0.0
                else:
                    t -= base
                    if t > pi:
                        t -= 2 * pi
                    elif t < -pi:
                        t += 2 * pi
                if t < lo or t > hi:
                    break
                w = asin(tol / d)
                if t - w > lo:
                    lo = t - w
                if t + w < hi:
                    hi = t + w
            if d > far:
                far = d
            k += 1
        if k >= n:
            out.append(pts[-1])
            return out
        a = k - 1
        out.append(pts[a])


def thin_rings(areas, kx, ky):
    """[[ring, ...], ...] of `areas` [(rings, depth), ...], thinned: `depth`, an area's shallowest - the line it shares with a
    shallower one is thinned as that one's, so the areas must come shallowest first. A point where more than two lines meet, or
    on the square's side, is always kept; and a ring that thins to nothing - an islet, a shoal, the hole one lies in - is kept
    as it was given."""
    nb, nodes = {}, set()
    for rings, _d in areas:
        for r in rings:
            p, v = r[-2], r[-1]
            for n in r:
                pair = (p, n) if p < n else (n, p)
                if nb.setdefault(v, pair) != pair or v[0] in (0, UNIT) or v[1] in (0, UNIT):
                    nodes.add(v)
                p, v = v, n
    del nb
    done, out = {}, []

    def arc(a, depth):
        """One run between two nodes, thinned the same whichever area asks: the first to ask sets the tolerance."""
        rev = (a[-1], a[-2]) < (a[0], a[1])
        if rev:
            a = a[::-1]
        key = (a[0], a[1], a[-2], a[-1], len(a))
        got = done.get(key)
        if got is None:
            got = done[key] = thin_line(a, THIN_DEEP_M if depth >= THIN_DEEP_AT_M else THIN_M, kx, ky)
        return got[::-1] if rev else got

    for rings, depth in areas:
        mine = []
        for r in rings:
            at = [i for i, v in enumerate(r) if v in nodes]
            if not at:                             # a loop of its own: from its least point, and the point farthest from it
                i = min(range(len(r)), key=r.__getitem__)
                r = r[i:] + r[:i]                  # - of two as far, the same one whichever way round it was given
                f = max(range(len(r)), key=lambda k: (((r[k][0] - r[0][0]) * kx) ** 2 + ((r[k][1] - r[0][1]) * ky) ** 2, r[k]))
                new = arc(r[:f + 1], depth)[:-1] + arc(r[f:] + [r[0]], depth)[:-1]
            else:
                r = r[at[0]:] + r[:at[0]]
                cuts = [i - at[0] for i in at] + [len(r)]
                loop, new = r + [r[0]], []
                for i, j in zip(cuts, cuts[1:]):
                    new += (arc(loop[i:j + 1], depth) if j - i > 1 else loop[i:j + 1])[:-1]
            area = sum(new[i - 1][0] * new[i][1] - new[i][0] * new[i - 1][1] for i in range(len(new)))
            mine.append(new if len(new) > 2 and area else r)
        out.append(mine)
    return out


def bare_rects(areas):
    """The parts of the square that no area covers, as rectangles of the BARE raster (its squares' centers tested, and a
    square the edge of the data runs through counted bare where its center is)."""
    n, cell = BARE, UNIT / BARE
    rows = [0] * n
    for rings in areas:
        cross = {}
        for r in rings:
            p = r[-1]
            for q in r:
                (x0, y0), (x1, y1) = (p, q) if p[1] < q[1] else (q, p)
                p = q
                a, b = math.ceil(y0 / cell - 0.5), math.ceil(y1 / cell - 0.5)
                for k in range(max(a, 0), min(b, n)):
                    cross.setdefault(k, []).append(x0 + (x1 - x0) * ((k + 0.5) * cell - y0) / (y1 - y0))
        for k, xs in cross.items():
            xs.sort()
            for lo, hi in zip(xs[::2], xs[1::2]):
                i, j = max(0, math.ceil(lo / cell - 0.5)), min(n, math.ceil(hi / cell - 0.5))
                if j > i:
                    rows[k] |= ((1 << (j - i)) - 1) << i
    out, open_ = [], {}
    for k in range(n + 1):
        runs = set()
        bits = ~rows[k] & ((1 << n) - 1) if k < n else 0
        while bits:                                # the lowest run of ones: where it begins, and how many
            i = (bits & -bits).bit_length() - 1
            up = (bits >> i) + 1
            j = i + (up & -up).bit_length() - 1
            runs.add((i, j))
            bits = bits >> j << j
        for run in [r for r in open_ if r not in runs]:
            out.append((round(run[0] * cell), round(open_.pop(run) * cell), round(run[1] * cell), round(k * cell)))
        for run in runs:
            open_.setdefault(run, k)
    return sorted(out)


# ── the source ──────────────────────────────────────────────────────────────────────────────────────────────────────
class NorwegianDepths(enc_cells.CellSource):
    """Norway's squares under `root` (charts/world/no), answering as a cell source does: the module header."""
    BAND, KEY, COUNTRY = "enc_no", "no", "Norway"
    WHO = "Norway's"
    DATA = "depth data"
    PUBLISHER = "Kartverket, the Norwegian Mapping Authority, and Kystverket, the Norwegian Coastal Administration"
    LICENSE = "CC BY 4.0 and NLOD 2.0"
    IS_ENC = False              # depth data, and its publisher does not approve it for navigation: said wherever it is named
    FRESH_S = FRESH_S

    def __init__(self, root, ssl_context=None, fetch=None, now=None, sleep=None):
        enc_cells.CellSource.__init__(self, root, ssl_context, fetch or self._fetch_answer, now)
        self._sleep = sleep or time.sleep
        self._boxes = None

    def _fetch_answer(self, url):
        return self._urlopen(url, self._ssl() if callable(self._ssl) else self._ssl, FETCH_S, AGENT)

    @staticmethod
    def _reader_tag():
        """A kept read is another reader's when this file changes, or the cells' (enc_cells)."""
        return hashlib.sha1((enc_cells.reader_tag() + code_tag()).encode()).hexdigest()[:12]

    # -- which squares ------------------------------------------------------------------------------------------------
    def _shipped(self):
        """{(west, south)}: the boxes of INDEX_DEG that hold a depth area; empty, and said once, where the index is not there or
        does not read (world_cells.SetCells._shipped_cells has why)."""
        if self._boxes is None:
            try:
                with open(INDEX_PATH, "r", encoding="utf-8") as f:
                    rows = json.load(f)["boxes"]
                got = {(w, int(s)) for s, row in rows.items() for lo, hi in row for w in range(lo, hi + 1)}
            except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
                print("[cells] %s depth data is not read: %s does not (%s: %s)" % (self.WHO, INDEX_PATH, type(e).__name__, e),
                      flush=True)
                got = set()
            self._boxes = got
        return self._boxes

    def _reaching(self, box):
        """The squares the box lies over (not those it only touches) that are in a box of the index, by their south-west
        corner in STEPs."""
        have = self._shipped()
        w, s = (max(math.floor(v / STEP + 1e-9), m) for v, m in ((box[0], -720), (box[1], -360)))
        e, n = (min(math.ceil(v / STEP - 1e-9), m) for v, m in ((box[2], 720), (box[3], 360)))
        k = round(INDEX_DEG / STEP)
        return [(i, j) for j in range(s, n) for i in range(w, e) if (i // k, j // k) in have]

    def may_chart(self, box):
        return bool(self._reaching(box))

    @staticmethod
    def _name(sq):
        """A square's name, as a cell's: NOD, then its south latitude from 50 N and its west longitude from 16 W, in quarters of
        a degree, as two hexadecimal digits each - 60.25 N 5.00 E is NOD2954."""
        return "NOD%02X%02X" % (sq[1] - 200, sq[0] + 64)

    @staticmethod
    def _title(sq):
        return "Depth data, %.2f to %.2f N, %s" % (sq[1] * STEP, (sq[1] + 1) * STEP, " to ".join(
            "%.2f %s" % (abs(v), "W" if v < 0 else "E") for v in (sq[0] * STEP, (sq[0] + 1) * STEP)))

    def cells_for(self, band, box):
        return [{"name": self._name(q), "key": self._name(q), "band": band, "title": self._title(q), "square": q,
                 "bbox": (q[0] * STEP, q[1] * STEP, (q[0] + 1) * STEP, (q[1] + 1) * STEP)}
                for q in (self._reaching(box) if band == self.BAND else ())]

    # -- a square's copy ----------------------------------------------------------------------------------------------
    def _kept(self, name):
        """[(day, path), ...] of the copies of the square kept, newest first."""
        out = []
        try:
            for n in os.listdir(self.cells_dir):
                m = re.match(r"^(%s)_F%d_(\d{4}-\d{2}-\d{2})\.zip$" % (re.escape(name), FORM), n)
                if m:
                    out.append((m.group(2), os.path.join(self.cells_dir, n)))
        except OSError:
            pass
        return sorted(out, reverse=True)

    def cell_path(self, entry):
        """(path, stale): the square's copy, fetched when none is kept or it is FRESH_S old; an older one, stale, when it cannot
        be; OSError with neither. One read fetches a square at a time, this process's or another's, and the rest wait for it: the
        mark on the disk says so."""
        name = entry["name"]
        busy, refused = "square_%s.busy" % name, "refused_%s.mark" % name
        path = os.path.join(self.root, busy)
        while True:
            kept = self._kept(name)
            if kept and self._age(kept[0][1]) < FRESH_S:
                return kept[0][1], False
            if self._marked(refused, enc_cells.REFUSED_S):
                if kept:
                    return kept[0][1], True
                raise OSError("square %s: its last download was refused - asked again shortly" % name)
            try:
                os.makedirs(self.root, exist_ok=True)
                os.close(os.open(path, os.O_CREAT | os.O_EXCL))
                break
            except FileExistsError:
                if self._marked(busy, 2 * FETCH_S):
                    self._sleep(0.5)
                else:                          # left by a process that ended in the middle of it
                    enc_cells._discard(path)
        try:
            kept = self._kept(name)            # again: another process may have kept it between that look and this mark
            if kept and self._age(kept[0][1]) < FRESH_S:
                return kept[0][1], False
            try:
                return self._take(name, entry["square"]), False
            except ValueError as e:
                self._mark(refused)
                print("[cells] %s square %s refused: %s" % (self.WHO, name, e), flush=True)
                raise OSError("square %s was refused: %s" % (name, e))
        except OSError:
            if kept:
                return kept[0][1], True
            raise
        finally:
            enc_cells._discard(path)

    def _age(self, path):
        try:
            return abs((self._now() if self._now else time.time()) - os.path.getmtime(path))
        except OSError:
            return float("inf")

    def _take(self, name, sq):
        """The square fetched, type by type, cut and kept; its path. ValueError for an answer that does not read or is not whole.
        The marks and the small answers first: a service that fails has then cost the least."""
        w, s = sq[0] * STEP, sq[1] * STEP
        box, at = (w, s, w + STEP, s + STEP), (sq[0] * UNIT, sq[1] * UNIT)
        bio = io.BytesIO()
        with zipfile.ZipFile(bio, "w", zipfile.ZIP_DEFLATED) as z:
            for layer in MARK_LAYERS:
                got, more, off = [], True, 0
                while more:
                    page, more = read_marks(self._get(MARKS_URL % (layer, "%.4f,%.4f,%.4f,%.4f" % box, off)), at)
                    got, off = got + page, off + MARKS_PAGE
                z.writestr("marks%d.json" % layer, json.dumps(got, separators=(",", ":")))
            for kind in sorted(TYPES, key=lambda k: k in SEABED):
                data = self._get(url_of(kind, box))
                if len(data) > MAX_BYTES:
                    raise ValueError("its %s is %d MB" % (kind, len(data) // 1000000))
                try:
                    got, n = read_gml(data, kind, at)
                    del data
                    if n >= RECOUNT:
                        held = read_hits(self._get(url_of(kind, box, hits=True)))
                        if held != n:
                            raise ValueError("it gives %d features of %d" % (n, held))
                except ValueError as e:
                    raise ValueError("its %s: %s" % (kind, e))
                z.writestr(kind + ".json", json.dumps(got, separators=(",", ":")))
        day = time.strftime("%Y-%m-%d", time.gmtime(self._now() if self._now else time.time()))
        to = os.path.join(self.cells_dir, "%s_F%d_%s.zip" % (name, FORM, day))
        enc_cells._write(to, bio.getvalue())
        print("[cells] %s square %s of %s kept: %.1f MB" % (self.WHO, name, day, len(bio.getvalue()) / 1e6), flush=True)
        return to

    def _prune_cells(self, path):
        name = os.path.basename(path)[:7]
        for _day, p in self._kept(name):
            if os.path.basename(p) < os.path.basename(path):
                enc_cells._discard(p)

    def days(self, box):
        """The day each square in the box was fetched, oldest first (the chart card's)."""
        return sorted({k[0][0] for k in (self._kept(self._name(q)) for q in self._reaching(box)) if k})

    # -- a square's read ----------------------------------------------------------------------------------------------
    def _parse(self, path, rpath):
        """(records, []) of the square, as CellSource's: thinned, each with the class and attributes of the S-57 object it is."""
        name = os.path.basename(path)[:7]
        key = os.path.basename(path)[:-4]
        try:
            with zipfile.ZipFile(io.BytesIO(enc_cells._read_file(path))) as z:
                got = {n[:-5]: json.loads(z.read(n)) for n in z.namelist()}
            recs = self._build(name, key, got)
        except MemoryError:
            raise
        except OSError:
            raise
        except Exception as e:
            enc_cells._discard(path)
            raise ValueError("square %s: the copy %s does not read (%s: %s)" % (name, key, type(e).__name__, e))
        body = [json.dumps({"cell": name, "n": len(recs), "failed": []}) + "\n"]
        body += ["%s\t%s\n" % (r["a"], json.dumps(r, separators=(",", ":"))) for r in recs]
        try:
            enc_cells._write(rpath, "".join(body).encode("utf-8"))
        except OSError:
            pass
        self._prune_reads(name, keep=rpath)
        return recs, []

    @staticmethod
    def _build(name, key, got):
        j, i = int(name[3:5], 16) + 200, int(name[5:7], 16) - 64
        W, S = i * UNIT, j * UNIT
        ky = M_PER_DEG / 1e6
        kx = ky * math.cos(math.radians((j + 0.5) * STEP))

        def ll(p):
            return [(W + p[0]) / 1e6, (S + p[1]) / 1e6]
        recs = []

        def add(a, p, props, geometry):
            recs.append({"properties": props, "geometry": geometry, "rcid": len(recs) + 1, "oid": "%s:%d" % (key, len(recs) + 1),
                         "a": a, "p": p})

        def poly(rings):
            return {"type": "Polygon", "coordinates": [[ll(p) for p in r] + [ll(r[0])] for r in rings]}
        if not got["Dybdeareal"] and not got["Tørrfall"]:
            return recs                            # it holds no depth: no chart of this water (the index's boxes are wider)
        add("M_COVR", 3, {"CATCOV": 1, "DSNM": name}, poly([[(0, 0), (UNIT, 0), (UNIT, UNIT), (0, UNIT)]]))
        areas = []
        for kind in SEABED:
            a, _p = TYPES[kind]
            for _id, vals, rings in got[kind]:
                lo, hi = vals.get("minimumsdybde"), vals.get("maksimumsdybde")
                if kind == "Tørrfall":
                    props = {"DRVAL2": DRYING_M}
                else:
                    props = {k: v for k, v in (("DRVAL1", lo), ("DRVAL2", hi)) if v is not None}
                areas.append(([unpack(r) for r in rings], -1.0 if a != "DEPARE" or lo is None else lo, a, props))
        areas.sort(key=lambda x: x[1])
        thin = thin_rings([x[:2] for x in areas], kx, ky)
        for (_r, _d, a, props), rings in zip(areas, thin):
            add(a, 3, props, poly(rings))
        for r in bare_rects(thin):
            add("UNSARE", 3, {}, poly([[(r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3])]]))
        for kind, (a, p) in TYPES.items():
            if kind in SEABED:
                continue
            deep, lines = [], [[unpack(g) for g in geom] for _id, _v, geom in got[kind]]
            if p == 3:
                lines = thin_rings([(rings, 0.0) for rings in lines], kx, ky)
            for (_id, vals, _g), geom in zip(got[kind], lines):
                if p == 3:
                    add(a, 3, {"CATZOC": CATZOC[vals["catzoc"]]} if vals.get("catzoc") in CATZOC else {}, poly(geom))
                elif p == 2:
                    for ln in geom:
                        add(a, 2, {}, {"type": "LineString", "coordinates": [ll(q) for q in thin_line(ln, THIN_M, kx, ky)]})
                elif a == "SOUNDG":
                    if "dybde" in vals:
                        deep.append(ll(geom[0][0]) + [vals["dybde"]])
                else:
                    props = {"VALSOU": vals["dybde"]} if a == "UWTROC" and "dybde" in vals else {}
                    add(a, 1, props, {"type": "Point", "coordinates": ll(geom[0][0])})
            for n in range(0, len(deep), 200):
                add(a, 1, {}, {"type": "MultiPoint", "coordinates": deep[n:n + 200]})
        seen = set()
        for layer in MARK_LAYERS:
            for _id, type_id, navn, at in got["marks%d" % layer]:
                cls = mark_class(type_id)
                if cls is None or (tuple(at), cls[0]) in seen:
                    continue
                seen.add((tuple(at), cls[0]))
                add(cls[0], 1, dict(cls[1], **({"OBJNAM": navn} if navn else {})), {"type": "Point", "coordinates": ll(at)})
        return recs
