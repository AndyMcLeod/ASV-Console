"""tests/passage_grid.py - the passage grid: each chart tile as a plan of the water (asv_console.py "THE PASSAGE GRID").

Andy, 2026-10-12: "Step 4" of the long-transit plan - a passage planner, coarse over the whole passage. The page plans
it (static/js/coarse.js, tests/passage_plan.js) off a GRID the server keeps beside every chart tile: 256 x 256 cells,
two layers - the shallowest danger at each cell's CENTER (C) and TOUCHING it anywhere (T) - judged as the page's
keep-out model judges. Hermetic: ENC_DIR a temp folder, NOAA stood in for (ASV_ENC_TILE_FAKE, as chart_read_stall.py).

WHAT IS PINNED:
  1    THE RASTER, each rule against what the page's keep-out model does: land HARD inside and on its edges, never
       outside; a depth area by its DEEPEST depth (DRVAL2 - the control: its DRVAL1 would block a "0 to 18 m" area the
       page sails); DRVAL1 when there is no DRVAL2; a rock by VALSOU less a meter, touching only; a buoy, a lateral mark
       and a dock line HARD where they are; soundings and contours nothing; a cell no depth area reaches NODATA (a
       float); an unread square UNREAD in both layers;
  2    THE FILE: written and read back whole - the header (bands, unread, complete), the arrays at an EVEN offset with an
       odd-length header, a file cut short not read - and the page's own decodeGrid (coarse.js, run in node) reads the
       same cells this module wrote: the format checked across the two languages, not round-tripped in one;
  3    THE TILE'S OWN CHILD makes its grid: a tile read whole has one beside it; a tile served with a layer missing,
       or a child that crashed, has none, and nothing half-written is left;
  4    A CACHED TILE WITHOUT A GRID: made in a child of its own (--enc-grid-worker), the tile NOT read into this
       process; asked again, from disk with no child; a tile not cached is read (fetch_enc_tile) and its grid comes
       with it;
  4c   A GRID IS ITS TILE'S, OR NOTHING (the 2026-11-21 review): one kept with no tile of this reader's, or made from an
       earlier read of the tile (its `read_at` not the tile's), is not served - made again from the tile kept now, also
       when the tile's own child could not replace it; a grid whose tile is past ENC_TILE_FRESH_S is served and the tile
       read again behind it;
  5    THE CORRIDOR READ WITH GRIDS: a job of its own (not the same tiles' plain read), its tally from the grids'
       headers without reading a tile into this process, its status listing the tiles; a tile that cannot be gridded
       listed failed;
  6    OVER HTTP (a console of its own): /api/enc/grid routed ahead of /api/enc; the grid's bytes as an
       octet-stream; no grid of the tile (one kept from another read of it) a 404, a malformed tile a 400; a corridor read with grids over a seeded tile makes it.

  python tests/passage_grid.py   # exit 0 = pass
"""
import json
import math
import os
import random
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-800:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

APP = os.environ.get("ASV_APP") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)
import asv_console as A                                       # noqa: E402
# the tiles below are ENCDirect-shaped fakes with no `sources`: read as the ENCDirect console's (with the cells, a tile
# with no reader of the cells' is not current, and its grid is not served - review fix 6)
A.ENC_SOURCE = "encdirect"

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


N = A.ENC_GRID_N
TILE = [-70.75, 43.0, -70.5, 43.25]
D = 0.25 / N


def cell_ll(col, row):
    return [TILE[0] + (col + 0.5) * D, TILE[1] + (row + 0.5) * D]


def sq_cells(c0, r0, c1, r1):
    """A ring over cells c0..c1, r0..r1 (edges on the cells' outer boundaries, nudged a hair inside)."""
    e = D * 0.01
    W, S, E, Nn = TILE[0] + c0 * D + e, TILE[1] + r0 * D + e, TILE[0] + (c1 + 1) * D - e, TILE[1] + (r1 + 1) * D - e
    return [[W, S], [E, S], [E, Nn], [W, Nn], [W, S]]


def ft(role, geom, **props):
    return {"role": role, "cls": role, "props": props, "geometry": geom, "oid": 1}


TMP = tempfile.mkdtemp(prefix="asv_passage_grid_")
A.ENC_DIR = TMP
print("The passage grid:")

# ── 1. the raster ─────────────────────────────────────────────────────────────────────────────────────────────────
whole_sea = {"type": "Polygon", "coordinates": [sq_cells(0, 0, N - 1, 199)]}
got = {"tile": TILE, "complete": True, "bands": ["enc_harbour"], "unread": [[TILE[0], TILE[1] + 220 * D, TILE[0] + 10 * D, TILE[1] + 230 * D]],
       "unread_failed": [], "partial": [],
       "features": [
           ft("depth_area", whole_sea, DRVAL1=20.0, DRVAL2=30.0),                                      # deep sea, rows 0-199
           ft("land", {"type": "Polygon", "coordinates": [sq_cells(10, 10, 19, 19)]}),                 # land 10-19
           ft("depth_area", {"type": "Polygon", "coordinates": [sq_cells(40, 10, 49, 19)]}, DRVAL1=0.0, DRVAL2=18.2),
           ft("depth_area", {"type": "Polygon", "coordinates": [sq_cells(60, 10, 69, 19)]}, DRVAL1=2.0),
           ft("hazard_point", {"type": "Point", "coordinates": cell_ll(80, 15)}, VALSOU=5.0),         # a rock, 5 m over
           ft("hazard_point", {"type": "Point", "coordinates": cell_ll(90, 15)}),                     # a buoy, no VALSOU
           ft("chan_mark", {"type": "Point", "coordinates": cell_ll(100, 15)}),
           ft("dock_line", {"type": "LineString", "coordinates": [cell_ll(110, 15), cell_ll(119, 15)]}),
           ft("sounding", {"type": "Point", "coordinates": cell_ll(130, 15)}),
           ft("depth_contour", {"type": "LineString", "coordinates": [cell_ll(140, 15), cell_ll(149, 15)]}),
           # land whose edges cross cells 160 and 165 without covering their centers: only the EDGES reach them
           ft("land", {"type": "Polygon", "coordinates": [[[TILE[0] + 160.6 * D, TILE[1] + 30.2 * D], [TILE[0] + 165.3 * D, TILE[1] + 30.2 * D],
                                                          [TILE[0] + 165.3 * D, TILE[1] + 39.8 * D], [TILE[0] + 160.6 * D, TILE[1] + 39.8 * D],
                                                          [TILE[0] + 160.6 * D, TILE[1] + 30.2 * D]]]}),
           # v2 (2026-10-12): the seabed's other Group 1 objects, islets, and what is overhead
           ft("dredged", {"type": "Polygon", "coordinates": [sq_cells(170, 10, 179, 19)]}, DRVAL1=1.2),     # kept to 1.2 m
           ft("unsurveyed", {"type": "Polygon", "coordinates": [sq_cells(190, 10, 199, 19)]}),               # no depth known
           dict(ft("extra", {"type": "Point", "coordinates": cell_ll(210, 15)}), cls="Land_Area_point"),   # stored before it had a role
           ft("bridge_span", {"type": "Polygon", "coordinates": [sq_cells(220, 10, 229, 19)]}, VERCLR=2.1, VERCCL=9.9),
           ft("overhead", {"type": "LineString", "coordinates": [cell_ll(230, 15), cell_ll(239, 15)]}, VERCLR=4.8),
           ft("bridge_span", {"type": "LineString", "coordinates": [cell_ll(240, 15), cell_ll(249, 15)]}),  # no clearance charted
           # a span from an older reader's copy: its clearance NOT READ, so nothing overhead is judged (2026-10-12)
           dict(ft("bridge_span", {"type": "Polygon", "coordinates": [sq_cells(60, 40, 69, 49)]}), clr_unread=True),
       ]}
C, T, AIR = A._tile_grid(got)
at = lambda arr, c, r: arr[r * N + c]
H, NOD, UNR = A.GRID_HARD, A.GRID_NODATA, A.GRID_UNREAD
checks1 = {
    "sea C/T 300": at(C, 30, 100) == 300 and at(T, 30, 100) == 300,
    "land C HARD inside": at(C, 15, 15) == H,
    "land T HARD on its edge cells": at(T, 10, 15) == H and at(T, 19, 12) == H,
    "land not outside": at(C, 9, 15) == 300 and at(C, 21, 15) == 300,
    "0-18.2 m area by DRVAL2: 182": at(C, 45, 15) == 182,
    "no DRVAL2: DRVAL1 2 m -> 20": at(C, 65, 15) == 20,
    "rock: T VALSOU-1 = 40, C untouched": at(T, 80, 15) == 40 and at(C, 80, 15) == 300,
    "buoy HARD (T)": at(T, 90, 15) == H and at(C, 90, 15) == 300,
    "lateral mark HARD (T)": at(T, 100, 15) == H,
    "dock line HARD (T) along it": all(at(T, c, 15) == H for c in (110, 114, 119)),
    "sounding, contour: nothing": at(T, 130, 15) == 300 and at(T, 145, 15) == 300,
    "an edge through a cell, its center not covered: T HARD, C water": at(T, 160, 35) == H and at(C, 160, 35) == 300
                                                                          and at(T, 165, 35) == H and at(C, 165, 35) == 300
                                                                          and at(C, 163, 35) == H,
    "no depth area: NODATA": at(C, 50, 210) == NOD and at(T, 50, 210) == NOD,
    "unread square: UNREAD both": at(C, 5, 225) == UNR and at(T, 5, 225) == UNR,
    # v2 (2026-10-12)
    "dredged area by its DRVAL1, 1.2 m -> 12 (not NODATA)": at(C, 175, 15) == 12 and at(T, 175, 15) == 12,
    "unsurveyed: UNSURVEYED, under every floor, not land": at(C, 195, 15) == A.GRID_UNSURVEYED and A.GRID_UNSURVEYED < 0
                                                           and A.GRID_UNSURVEYED not in (H, NOD, UNR),
    "an islet stored as `extra`: re-tagged, HARD (T)": at(T, 210, 15) == H,
    "a span: A its LOWER clearance (2.1 m -> 21) over it, the water under it still the sea": at(AIR, 225, 15) == 21
                                                                                           and at(C, 225, 15) == 300,
    "a cable: A 48 along it": all(at(AIR, c, 15) == 48 for c in (230, 235, 239)),
    "a span with no clearance charted: A 0 (too low for anyone)": at(AIR, 245, 15) == 0,
    "nothing overhead: A none": at(AIR, 30, 100) == A.GRID_NONE,
    "a span whose clearance an older reader never kept: A none (not judged)": at(AIR, 65, 45) == A.GRID_NONE,
}
check("1. THE RASTER judges as the page's keep-out model (and v2's: a dredged area by its maintained depth, unsurveyed "
      "water under every floor, an islet HARD, and the A layer the lowest clearance overhead); land HARD inside and on its edges, never outside; a depth area "
      "by its DEEPEST depth (a 0-18.2 m area is 18.2 m - its DRVAL1 would block water the page sails), DRVAL1 without a "
      "DRVAL2; a rock by VALSOU less a meter, touching only; a buoy, a lateral mark, a dock line HARD where they are; "
      "soundings and contours nothing; an edge through a cell marks it touched, its center still water; no depth area "
      "NODATA; an unread square UNREAD in both layers",
      lambda: all(checks1.values()),
      lambda: "failed: " + ", ".join(k for k, v in checks1.items() if not v) if not all(checks1.values())
              else "all %d rules" % len(checks1))

# ── 1e-1g. A SHAPE THAT COULD NOT BE READ WHOLE (2027-01-02) ──
NAN = float("nan")
LAND1 = [cell_ll(10, 10), cell_ll(20, 10), cell_ll(20, 20), cell_ll(10, 20), cell_ll(10, 10)]


def lose(ring, k, bad=None):
    return [bad if i == k else c for i, c in enumerate(ring)]


# the page's reader and the console's, one against the other, over shapes damaged at random: the same corners, the same cover
rnd = random.Random(7)
bads = [None, [None, None], [1.0], ["1", "2"], [400.0, 10.0], [10.0, 95.0], [0.0, 0.0], [-70.7, 46.0], [-60.0, 43.0], [109.3, -43.0], [-69.5, 43.0], [178.0, 43.0]]
shapes1 = []
for _ in range(600):
    n = rnd.randint(1, 8)
    w = rnd.choice([-70.7, -70.7, 179.99])                          # (one in three across the 180th meridian)
    s = [[(w + rnd.uniform(0, 0.02) + 180) % 360 - 180, 43.0 + rnd.uniform(0, 0.02)] for _ in range(n)]
    if rnd.random() < 0.7:
        s.append(list(s[0]))
    for _ in range(rnd.choice([0, 1, 1, 2, 3])):
        bad = rnd.choice(bads)
        k = rnd.randrange(len(s))
        s[k] = bad
        if k == 0 and rnd.random() < 0.5:
            s[-1] = bad
    shapes1.append([s, rnd.random() < 0.6])
src1 = ("const K=require(process.argv[1]);const L=JSON.parse(require('fs').readFileSync(0,'utf8'));"
        "console.log(JSON.stringify(L.map(([s,closed])=>{const g={type:closed?'Polygon':'LineString',coordinates:closed?[s]:s};"
        "const r=K.readableFeatures([{geometry:g}]);const f=r.feats[0];if(f.geometry===g)return null;"
        "return [closed?f.geometry.coordinates[0]:f.geometry.coordinates,r.hurt.get(f).cover];})))")
try:
    r1 = subprocess.run(["node", "-e", src1, os.path.join(APP, "static", "js", "keepouts.js")], input=json.dumps(shapes1),
                        capture_output=True, text=True, timeout=60)
    page1 = json.loads(r1.stdout.strip() or "[]")
except (OSError, ValueError) as e:
    page1 = [str(e)]
mine1 = [A._read_shape(s, closed) for s, closed in shapes1]
mine1 = [None if m is None else [m[0], [list(c) for c in m[1]]] for m in mine1]
whole1 = sum(m is None for m in mine1)
check("1e. THE CONSOLE READS A DAMAGED SHAPE AS THE PAGE DOES: 600 rings and lines with corners lost or far off, each read by "
      "both - the same corners kept, the same gaps covered",
      lambda: len(page1) == 600 and page1 == mine1 and 60 < whole1 < 400 and A.STRAY_DEG == 1 and A.STRAY_RATIO == 0.1,
      lambda: "%d of %d differ; %d whole; first %r" % (sum(a != b for a, b in zip(page1, mine1)), len(mine1), whole1,
                                                       next(((s, a, b) for s, a, b in zip(shapes1, page1, mine1) if a != b), None)))


def grid1(*features):
    hurt = []
    try:
        return A._tile_grid({"tile": TILE, "features": [ft("depth_area", whole_sea, DRVAL1=20.0, DRVAL2=30.0)] + list(features)}, hurt) + (hurt,)
    except Exception as e:                                                          # noqa: BLE001
        return "%s: %s" % (type(e).__name__, e)


LAND = lambda ring: ft("land", {"type": "Polygon", "coordinates": [ring]})              # noqa: E731
ways = [grid1(LAND(lose(LAND1, 2, b))) for b in (None, [NAN, 43.0], [LAND1[2][0], NAN], [None, None], [1.0], [0.0, 0.0], [LAND1[2][0], LAND1[2][1] + 3])]
kept = lambda g: (not isinstance(g, str) and at(g[0], 12, 12) == H and at(g[0], 18, 18) == H and at(g[1], 20, 20) == H       # noqa: E731
                  and at(g[0], 30, 30) == 300 and at(g[1], 21, 21) == 300 and at(g[1], 100, 100) == 300 and g[3] == [1])
# (the cover of a gap 10 cells by 10: the circle on its two corners, 7 cells in radius about cell 15, 15)
K8 = ways[0] if not isinstance(ways[0], str) else None
mx, my = D * 111320 * math.cos(math.radians(TILE[1] + 15.5 * D)), D * 111320
rad = math.hypot(10 * mx, 10 * my) / 2
off = lambda c, r: math.hypot((c - 15) * mx, (r - 15) * my)                          # noqa: E731
disc = lambda g: all((at(g[0], c, r) == H) if off(c, r) < rad * 0.97 else (at(g[0], c, r) == 300) if off(c, r) > rad * 1.03 and not (    # noqa: E731
    10 <= c <= 20 and 10 <= r <= 20) else True for c in range(2, 30) for r in range(2, 30))
# a pier of 30 m, whose cover lies within a cell or two: every cell it touches is marked, and no center need be in it
E0, N0 = TILE[0] + 50.9 * D, TILE[1] + 60.5 * D
PIER = [[E0, N0], [E0 + 0.2 * D, N0], [E0 + 0.2 * D, N0 + 0.02 * D], [E0, N0 + 0.02 * D], [E0, N0]]
small = grid1(LAND(lose(PIER, 2)))
over = grid1(ft("bridge_span", {"type": "Polygon", "coordinates": [lose(LAND1, 2)]}, VERCLR=2.1))
shoal = grid1(ft("depth_area", {"type": "Polygon", "coordinates": [lose(LAND1, 2)]}, DRVAL1=0.0, DRVAL2=2.0))
deep = grid1(ft("depth_area", {"type": "Polygon", "coordinates": [lose(LAND1, 2)]}, DRVAL1=30.0, DRVAL2=50.0))
blank = grid1(ft("depth_area", {"type": "Polygon", "coordinates": [lose(LAND1, 2)]}))
dot = grid1(LAND([LAND1[0], None, None, None, None]))
rocks = grid1(ft("hazard_point", {"type": "MultiPoint", "coordinates": [cell_ll(80, 15), None, [NAN, 1], cell_ll(90, 15)]}),
              ft("hazard_point", {"type": "Point", "coordinates": [NAN, 43.0]}), ft("sounding", {"type": "Point", "coordinates": None}))
coast = grid1(ft("shore_line", {"type": "LineString", "coordinates": [cell_ll(100, 50), None, cell_ll(110, 50), cell_ll(120, 50)]}))
whole = grid1(LAND(LAND1))
checks1f = {
    "land with one corner lost, seven ways: kept, its corner covered, one shape counted": all(kept(g) for g in ways),
    "the cover is the circle on the two corners beside the gap": K8 is not None and disc(K8),
    "a cover smaller than a cell marks the cells it touches, no center": not isinstance(small, str) and at(small[1], 50, 60) == H
                                                                         and at(small[1], 51, 60) == H and at(small[0], 51, 60) == 300,
    "a span: the cover is overhead, the water under it the sea": not isinstance(over, str) and at(over[2], 18, 18) == 21 and at(over[2], 20, 20) == 21
                                                                 and at(over[0], 18, 18) == 300 and over[3] == [1],
    "a shoal: the cover at its depth": not isinstance(shoal, str) and at(shoal[0], 18, 18) == 20 and at(shoal[1], 20, 20) == 20,
    "a deep area's cover takes no water away": not isinstance(deep, str) and deep[0] == grid1()[0] and deep[3] == [1],
    "a depth area with no depth: no cover, not counted": not isinstance(blank, str) and at(blank[1], 20, 20) == 300 and blank[3] == [],
    "one corner left: its own cell": not isinstance(dot, str) and at(dot[1], 10, 10) == H and at(dot[1], 12, 10) == 300 and dot[3] == [1],
    "points: those that read, and the lost counted": not isinstance(rocks, str) and at(rocks[1], 80, 15) == H and at(rocks[1], 90, 15) == H
                                                     and rocks[3] == [2, 1],
    "a line: both parts, and the gap": not isinstance(coast, str) and all(at(coast[1], c, 50) == H for c in range(100, 121)) and at(coast[1], 105, 53) == H
                                       and at(coast[1], 115, 53) == 300,
    "read whole: nothing counted, no cover": not isinstance(whole, str) and whole[3] == [] and at(whole[0], 24, 15) == 300,
}
check("1f. A SHAPE THAT COULD NOT BE READ WHOLE is gridded from the corners that read, and each gap in it covered by the circle "
      "on the two corners beside it, at the shape's own danger (before: the grid raised, its child failed, and the whole tile "
      "was unread)",
      lambda: all(checks1f.values()),
      lambda: "failed: " + ", ".join(k for k, v in checks1f.items() if not v) if not all(checks1f.values()) else "all %d rules" % len(checks1f))
head1g = lambda *f: A._grid_read(pg)[0].get("damaged") if A._write_grid(pg, dict(got, features=list(f))) is None else None    # noqa: E731
pg = os.path.join(TMP, "hurt.bin")
check("1g. THE FILE'S HEADER counts them, for the page to say of a passage; a tile read whole has no such count",
      lambda: head1g(LAND(lose(LAND1, 2)), LAND(lose(LAND1, 1)), LAND(LAND1)) == 2 and head1g(LAND(LAND1)) is None,
      lambda: "")

# ── 2. the file ───────────────────────────────────────────────────────────────────────────────────────────────────
gp = os.path.join(TMP, "g.bin")
A._write_grid(gp, got)
back = A._grid_read(gp)
raw = open(gp, "rb").read()
hlen = struct.unpack("<I", raw[4:8])[0]
odd = dict(got, bands=["enc_harbour", "x"])                         # a header length of the other parity
gp2 = os.path.join(TMP, "g2.bin")
A._write_grid(gp2, odd)
raw2 = open(gp2, "rb").read()
open(os.path.join(TMP, "cut.bin"), "wb").write(raw[:-10])
cut = A._grid_read(os.path.join(TMP, "cut.bin"))
node_src = ("const C=require(process.argv[1]);const fs=require('fs');const b=fs.readFileSync(process.argv[2]);"
            "const g=C.decodeGrid(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));const N=C.GRID_N;"
            "const at=(a,c,r)=>a[r*N+c];console.log(JSON.stringify({bands:g.head.bands,v:[at(g.C,30,100),at(g.C,15,15),"
            "at(g.C,45,15),at(g.T,80,15),at(g.C,50,210),at(g.T,5,225),at(g.C,175,15),at(g.A,225,15),at(g.A,30,100)]}))")
try:
    js = subprocess.run(["node", "-e", node_src, os.path.join(APP, "static", "js", "coarse.js"), gp2],
                        capture_output=True, text=True, timeout=60)
    jsv = json.loads(js.stdout.strip() or "{}")
except (OSError, ValueError) as e:
    jsv = {"error": str(e)}
want = [300, H, 182, 40, NOD, UNR, 12, 21, A.GRID_NONE]
check("2. THE FILE: read back whole (header and arrays), the arrays at an EVEN offset whichever the header's length, a file "
      "cut short NOT read - and the page's own decodeGrid (coarse.js, in node) reads the same cells this module wrote",
      lambda: back is not None and back[0]["complete"] and back[0]["unread"] == got["unread"] and back[1] == raw
              and (8 + hlen) % 2 == 0 and (8 + struct.unpack("<I", raw2[4:8])[0]) % 2 == 0 and cut is None
              and jsv.get("v") == want and jsv.get("bands") == ["enc_harbour", "x"],
      lambda: "header %d / %d bytes; cut %s; node %s (want %s)" % (hlen, struct.unpack("<I", raw2[4:8])[0], cut, jsv, want))

# ── 3. the tile's own child ───────────────────────────────────────────────────────────────────────────────────────
inner = [[-70.70, 43.05], [-70.55, 43.05], [-70.55, 43.20], [-70.70, 43.20], [-70.70, 43.05]]
outer = [[-71.0, 42.9], [-69.0, 42.9], [-69.0, 43.4], [-71.0, 43.4], [-71.0, 42.9]]
FAKE = {"coverage": {"enc_harbour": [[inner]], "enc_coastal": [[outer]]},
        "features": {"enc_harbour": [{"role": "depth_area", "cls": "Depth_Area", "props": {"DRVAL1": 5.0, "DRVAL2": 10.0}, "oid": 1,
                                      "geometry": {"type": "Polygon", "coordinates": [inner]}}],
                     "enc_coastal": [{"role": "depth_area", "cls": "Depth_Area", "props": {"DRVAL1": 20.0, "DRVAL2": 50.0}, "oid": 2,
                                      "geometry": {"type": "Polygon", "coordinates": [outer]}}]}}
fake_path = os.path.join(TMP, "fake.json")
runs = []
_run = A.subprocess.run


def counted(*a, **k):
    runs.append(a[0])
    return _run(*a, **k)


A.subprocess.run = counted
tiles_read = []
_fet = A.fetch_enc_tile


def fet(t):
    tiles_read.append(list(t))
    return _fet(t)


A.fetch_enc_tile = fet


def with_fake(fake):
    json.dump(fake, open(fake_path, "w", encoding="utf-8"))
    os.environ["ASV_ENC_TILE_FAKE"] = fake_path
    A._enc_tile_mem.clear()
    A._enc_down_until = 0.0


try:
    with_fake(FAKE)
    d1 = A.fetch_enc_tile(TILE)
    g1 = A._grid_read(A._grid_path(TILE))
    gC = None
    if g1:
        n = struct.unpack("<I", g1[1][4:8])[0]
        from array import array
        gC = array("h")
        gC.frombytes(g1[1][8 + n:8 + n + 2 * N * N])
    t2 = [-70.5, 43.0, -70.25, 43.25]
    with_fake(dict(FAKE, partial={"enc_coastal": ["Depth_Area"]}))
    d2 = A.fetch_enc_tile(t2)
    t3 = [-70.25, 43.0, -70.0, 43.25]
    with_fake({"crash": True})
    d3 = A.fetch_enc_tile(t3)
    left = [f for f in os.listdir(TMP) if f.endswith(".build") or f.endswith(".part")]
    check("3. THE TILE'S OWN CHILD makes its grid: read whole, the grid beside it (its header the tile's; the harbor "
          "chart's 10 m inside its outline, the coastal 50 m outside); a layer missing, or a child that crashed: no grid, "
          "and nothing half-written left",
          lambda: d1.get("complete") and g1 is not None and g1[0]["bands"] == d1["bands"] and g1[0]["complete"]
                  and gC[128 * N + 128] == 100 and gC[5 * N + 5] == 500
                  and not d2.get("complete") and not os.path.exists(A._grid_path(t2))
                  and d3.get("unread_failed") and not os.path.exists(A._grid_path(t3)) and not left,
          lambda: "whole %s grid %s (center %s, corner %s); partial grid %s; crash grid %s; leftovers %s"
                  % (d1.get("complete"), g1 is not None, gC and gC[128 * N + 128], gC and gC[5 * N + 5],
                     os.path.exists(A._grid_path(t2)), os.path.exists(A._grid_path(t3)), left))

    # ── 4. a cached tile without a grid ─────────────────────────────────────────────────────────────────────────
    t4 = [-70.0, 43.0, -69.75, 43.25]
    A._write_tile_jsonl(A._tile_path(t4), {"tile": t4, "features": FAKE["features"]["enc_coastal"], "bands": ["enc_coastal"],
                                           "unread": [], "unread_failed": [], "partial": [], "complete": True})
    with_fake({"crash": True})                       # NOAA can give nothing: only the cached tile can answer
    del runs[:]
    del tiles_read[:]
    h4, b4 = A.fetch_enc_grid(t4)
    first_runs, first_reads = list(runs), list(tiles_read)
    del runs[:]
    h4b, b4b = A.fetch_enc_grid(t4)
    again_runs = list(runs)
    t5 = [-69.75, 43.0, -69.5, 43.25]
    with_fake(FAKE)
    del tiles_read[:]
    h5, b5 = A.fetch_enc_grid(t5)
    check("4. A CACHED TILE WITHOUT A GRID: made in a child of its own (--enc-grid-worker), the tile NOT read into this "
          "process; asked again, from disk with no child; a tile not cached is read (fetch_enc_tile) and its grid comes "
          "with it",
          lambda: h4 is not None and h4["bands"] == ["enc_coastal"] and len(first_runs) == 1
                  and "--enc-grid-worker" in first_runs[0] and not first_reads and not again_runs and b4b == b4
                  and h5 is not None and tiles_read == [t5] and os.path.exists(A._grid_path(t5)),
          lambda: "grid %s; children %s; tiles read %s; again children %d; uncached: grid %s, read %s"
                  % (h4 and h4["bands"], [r[2] for r in first_runs], first_reads, len(again_runs), h5 is not None, tiles_read))

    # ── 4c. a grid is its tile's, or nothing ────────────────────────────────────────────────────────────────────
    def tile_got(t, read_at, feats):
        return {"tile": t, "features": feats, "bands": ["enc_coastal"], "unread": [], "unread_failed": [],
                "partial": [], "complete": True, "read_at": read_at}

    def tile_read_at(t):
        return (A._read_tile_head(A._tile_path(t)) or {}).get("read_at")

    now4 = time.time()
    t7 = [-69.25, 43.0, -69.0, 43.25]                # a grid kept, its tile not: made from a tile an older reader kept
    A._write_grid(A._grid_path(t7), tile_got(t7, 1000.0, []))
    orphan_served = A._grid_of_tile(t7, A._grid_read(A._grid_path(t7))) is not None
    with_fake(FAKE)
    del tiles_read[:]
    h7, _b7 = A.fetch_enc_grid(t7)
    reads7 = list(tiles_read)
    t10 = [-68.5, 43.0, -68.25, 43.25]               # the same, and the tile's child cannot replace the grid kept
    A._write_grid(A._grid_path(t10), tile_got(t10, 1000.0, []))
    _replace0 = A._replace_retrying

    def held_grid(src, dst, *a, **k):
        if dst == A._grid_path(t10):
            raise OSError("held open by a reader")
        return _replace0(src, dst, *a, **k)
    A._replace_retrying = held_grid
    try:
        h10, _b10 = A.fetch_enc_grid(t10)
    finally:
        A._replace_retrying = _replace0
    for f in os.listdir(TMP):
        if f.endswith(".build"):
            os.remove(os.path.join(TMP, f))
    t8 = [-69.0, 43.0, -68.75, 43.25]                # the tile read again; its grid from the read before
    A._write_tile_jsonl(A._tile_path(t8), tile_got(t8, now4, FAKE["features"]["enc_coastal"]))
    A._write_grid(A._grid_path(t8), tile_got(t8, now4 - 3600.0, []))
    with_fake({"crash": True})                       # NOAA can give nothing: only the cached tile can answer
    del runs[:]
    del tiles_read[:]
    h8, _b8 = A.fetch_enc_grid(t8)
    runs8, reads8 = [r[2] for r in runs], list(tiles_read)
    refreshed = []
    _refresh0 = A._tile_refresh_later
    A._tile_refresh_later = lambda t: refreshed.append(list(t))
    try:
        t9 = [-68.75, 43.0, -68.5, 43.25]            # a tile and its grid, read 8 days ago
        old9 = tile_got(t9, now4 - 8 * 86400.0, FAKE["features"]["enc_coastal"])
        A._write_tile_jsonl(A._tile_path(t9), old9)
        A._write_grid(A._grid_path(t9), old9)
        del runs[:]
        h9, _b9 = A.fetch_enc_grid(t9)
        runs9, refreshed9 = len(runs), list(refreshed)
        del refreshed[:]
        h8b, _b8b = A.fetch_enc_grid(t8)             # the grid made just now, of a fresh tile
        refreshed8 = list(refreshed)
    finally:
        A._tile_refresh_later = _refresh0
    check("4c. A GRID IS ITS TILE'S, OR NOTHING: one kept with no tile of this reader's (made from a tile an older reader "
          "kept) is not served - the tile is read and the grid made from it; one made from an earlier read of the tile "
          "is made again from the tile kept now, in a child, nothing read from NOAA - also when the tile's own child "
          "could not replace the grid kept (a reader held it); a grid whose tile is older than "
          "ENC_TILE_FRESH_S is served and the tile read again behind it, a fresh one not. A grid on disk was served "
          "whatever tile it was made from, and never aged: the page plans a passage on the grid alone (the 2026-11-21 "
          "review)",
          lambda: not orphan_served and h7 is not None and reads7 == [t7] and h7.get("read_at") != 1000.0
                  and h7.get("read_at") == tile_read_at(t7)
                  and h10 is not None and h10.get("read_at") == tile_read_at(t10) is not None
                  and h8 is not None and h8.get("read_at") == now4 and not reads8 and len(runs8) == 1
                  and "--enc-grid-worker" in runs8[0]
                  and h9 is not None and h9.get("read_at") == old9["read_at"] and refreshed9 == [t9] and runs9 == 0
                  and h8b is not None and not refreshed8,
          lambda: "orphan served %s; then read_at %s (tile %s) tiles read %s; grid held: read_at %s (tile %s); earlier "
                  "read's grid: read_at %s (tile %s) children %s tiles read %s; aged: served %s re-read %s children %d; "
                  "fresh re-read %s"
                  % (orphan_served, h7 and h7.get("read_at"), tile_read_at(t7), reads7, h10 and h10.get("read_at"),
                     tile_read_at(t10), h8 and h8.get("read_at"), now4,
                     runs8, reads8, h9 is not None, refreshed9, runs9, refreshed8))

    # ── 5. the corridor read with grids ─────────────────────────────────────────────────────────────────────────
    with_fake({"crash": True})
    route = [{"lat": 43.10, "lon": -69.95}, {"lat": 43.10, "lon": -69.70}]    # t4 and t5, both gridded now
    plain = A.corridor_start({"route": route, "half_km": 1})
    for _ in range(80):
        if A.corridor_status(plain["id"])["state"] != "running":
            break
        time.sleep(0.1)
    del tiles_read[:]
    st = A.corridor_start({"route": route, "half_km": 1, "grids": True})
    for _ in range(80):
        st = A.corridor_status(st["id"])
        if st["state"] != "running":
            break
        time.sleep(0.1)
    reads5 = list(tiles_read)
    t6 = [-69.5, 43.0, -69.25, 43.25]                # not cached, NOAA "crashes": no grid
    st6 = A.corridor_start({"route": [{"lat": 43.10, "lon": -69.40}], "half_km": 1, "grids": True})
    for _ in range(200):
        st6 = A.corridor_status(st6["id"])
        if st6["state"] != "running":
            break
        time.sleep(0.1)
    check("5. THE CORRIDOR READ WITH GRIDS: a job of its own (not the plain read of the same tiles), done, its tally from "
          "the grids' headers - NO tile read into this process - its status listing the tiles; a tile that cannot be "
          "gridded listed failed",
          lambda: st["id"] != plain["id"] and st["state"] == "done" and st.get("grids") is True
                  and sorted(map(tuple, st.get("tiles") or [])) == sorted([tuple(t4), tuple(t5)]) and not reads5
                  and sum(st["bands"].values()) == 2 and not st["failed"]
                  and st6["state"] == "done" and len(st6["failed"]) == 1,
          lambda: "ids %s/%s; state %s grids %s tiles %s; tiles read %s; bands %s failed %s; ungriddable failed %s"
                  % (plain["id"], st["id"], st["state"], st.get("grids"), st.get("tiles"), reads5, st["bands"], st["failed"],
                     st6["failed"]))
finally:
    A.subprocess.run = _run
    A.fetch_enc_tile = _fet
    os.environ.pop("ASV_ENC_TILE_FAKE", None)

# ── 5b. one tile built from NOAA at a time ────────────────────────────────────────────────────────────────────────
# (2026-10-12, found sailing step 5: three children at once - ~24 queries in flight with every layer read - lost layers on
# the same tiles on every read, so a passage through them could not be planned.)
import threading as _th                                        # noqa: E402
live, peak = [0], [0]
_lk = _th.Lock()


def slow_build(t):
    with _lk:
        live[0] += 1
        peak[0] = max(peak[0], live[0])
    time.sleep(0.4)
    with _lk:
        live[0] -= 1
    return {"tile": t, "features": [], "unread": [], "unread_failed": [t], "bands": [], "partial": []}


_child, _inproc = A._enc_tile_build_child, A.ENC_TILE_IN_PROCESS
A._enc_tile_build_child, A.ENC_TILE_IN_PROCESS = slow_build, False
try:
    tiles5b = [[-60.0 - 0.25 * i, 10.0, -59.75 - 0.25 * i, 10.25] for i in range(3)]
    ths = [_th.Thread(target=A.fetch_enc_tile, args=(t,)) for t in tiles5b]
    for x in ths:
        x.start()
    for x in ths:
        x.join(10)
    peak_console = peak[0]
    live[0] = peak[0] = 0
    ths = [_th.Thread(target=slow_build, args=(t,)) for t in tiles5b]   # THE CONTROL: the same builds, called at once
    for x in ths:
        x.start()
    for x in ths:
        x.join(10)
    peak_direct = peak[0]
finally:
    A._enc_tile_build_child, A.ENC_TILE_IN_PROCESS = _child, _inproc
check("5b. ONE TILE BUILT FROM NOAA AT A TIME: three tiles not on disk, asked for at once, are built one after another "
      "(ENC_TILE_BUILDS) - where the same three builds called at once (the control) overlap",
      lambda: A.ENC_TILE_BUILDS == 1 and peak_console == 1 and peak_direct == 3,
      lambda: "at once through the console %d, called directly %d" % (peak_console, peak_direct))

# ── 6. over HTTP ──────────────────────────────────────────────────────────────────────────────────────────────────
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))
from console_state import ConsoleState                         # noqa: E402


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def http(port, path, body=None):
    req = urllib.request.Request("http://127.0.0.1:%d%s" % (port, path), method="POST" if body is not None else "GET",
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json"} if body is not None else {})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, r.headers.get("Content-Type"), r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("Content-Type"), e.read()


# a mid-ocean tile seeded in the app's chart cache - so its grid can only have come from it - removed after, with the
# grid the console makes of it
ENC_DIR = os.path.join(APP, "charts", "enc")
os.makedirs(ENC_DIR, exist_ok=True)
OT = [-150.0, 20.0, -149.75, 20.25]
A.ENC_DIR = ENC_DIR
SEED, SEED_GRID = A._tile_path(OT), A._grid_path(OT)
A.ENC_DIR = TMP
A._write_tile_jsonl(SEED, {"tile": OT, "features": [{"role": "depth_area", "cls": "Depth_Area", "oid": 1,
                                                     "props": {"DRVAL1": 3000.0, "DRVAL2": 4000.0},
                                                     "geometry": {"type": "Polygon", "coordinates": [[[-150.0, 20.0], [-149.75, 20.0], [-149.75, 20.25], [-150.0, 20.25], [-150.0, 20.0]]]}}],
                           "bands": ["enc_general"], "unread": [], "unread_failed": [], "partial": [], "complete": True,
                           # a tile of the console's own reader of the cells (its default), or it is read again from NOAA
                           "sources": {"enc_general": "cells"}, "cells_reader": A.enc_cells.reader_tag()})
# a grid kept from another read of that tile (a read_at the seeded tile does not have): not the tile's, so not served
A._write_grid(SEED_GRID, {"tile": OT, "features": [], "bands": ["enc_general"], "unread": [], "unread_failed": [],
                          "partial": [], "complete": True, "read_at": 1000.0})
STATE = ConsoleState()
port = free_port()
log = tempfile.TemporaryFile(mode="w+")
# ⚠ THE RECORDING CONSOLE ASKS AN AIS BASE EVERY 10 s (its TargetRecorder, since 2026-11-05): left at the default it
# polled the OPERATOR'S bundled service on 127.0.0.1:8788 whenever his console was up, and filled this suite's
# recording with his live contacts. A closed port: the AIS sensor records "unreachable", the same every run.
NO_AIS = ["--ais", "http://127.0.0.1:1"]
proc = subprocess.Popen([sys.executable, "asv_console.py", "--sim", "--browser", "none", "--port", str(port),
                         "--no-ais-service", *NO_AIS, *STATE.args()], cwd=APP, stdout=log, stderr=subprocess.STDOUT)
try:
    up = False
    for _ in range(80):
        try:
            if http(port, "/api/state")[0] == 200:
                up = True
                break
        except Exception:
            pass
        time.sleep(0.5)
    q = "/api/enc/grid?tile=" + ",".join(str(v) for v in OT)
    before = http(port, q) if up else (0, None, b"")
    bad = http(port, "/api/enc/grid?tile=1,2,3") if up else (0, None, b"")
    s0 = http(port, "/api/enc/corridor", {"route": [{"lat": 20.10, "lon": -149.90}], "half_km": 1, "grids": True}) if up else (0, None, b"{}")
    st = json.loads(s0[2] or b"{}")
    for _ in range(120):
        if st.get("state") != "running":
            break
        time.sleep(0.25)
        st = json.loads(http(port, "/api/enc/corridor?id=" + str(st.get("id")))[2] or b"{}")
    after = http(port, q) if up else (0, None, b"")
    src = open(os.path.join(APP, "asv_console.py"), encoding="utf-8").read()
    gi, ei = src.find('elif self.path.startswith("/api/enc/grid"):'), src.find('elif self.path.startswith("/api/enc"):\n            self._serve_enc()')
    order = 0 <= gi < ei
    disk = open(SEED_GRID, "rb").read() if os.path.exists(SEED_GRID) else None
    check("6. OVER HTTP (a console of its own): /api/enc/grid routed AHEAD of /api/enc; no grid of the tile yet - one "
          "kept from another read of it - a 404 in words, a malformed tile a 400; a corridor read with grids over a "
          "seeded mid-ocean tile makes its grid, which is then served as an octet-stream, the file's own bytes",
          lambda: up and order and before[0] == 404 and b"read the chart" in before[2] and bad[0] == 400
                  and st.get("state") == "done" and st.get("tiles") == [OT] and after[0] == 200
                  and after[1] == "application/octet-stream" and disk is not None and after[2] == disk,
          lambda: "up %s order %s; before %s; bad %s; job %s; after %s %s %d bytes"
                  % (up, order, before[0], bad[0], st.get("state"), after[0], after[1], len(after[2])))
finally:
    proc.terminate()
    try:
        proc.wait(10)
    except Exception:
        proc.kill()
    for f in (SEED, SEED_GRID):                  # (the suite wrote the grid itself - the one kept from another read)
        try:
            os.remove(f)
        except OSError:
            pass
    STATE.cleanup() if hasattr(STATE, "cleanup") else None

shutil.rmtree(TMP, ignore_errors=True)
print("\n" + ("%d CHECK(S) FAILED (%d ran)" % (fails, ran) if fails else "all checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
