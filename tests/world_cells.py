"""world_cells.py - OTHER COUNTRIES' CHARTS, WHERE NOAA HAS NONE (world_cells.py; asv_console.py's ENC_WORLD bands;
data/world), on sets of cells this suite builds byte by byte (tests/lib/s57_writer.py), feeds of its own, and a network
that is a function. Hermetic: no host is asked and nothing is written outside a temp folder.

WHAT IT HOLDS THE CONSOLE TO (the operator, 2026-12-14: chart sources beyond NOAA's ENCs, "but ALWAYS default to the NOAA
ENC"):
  1  NOAA FIRST: the countries' bands stand after every chart of NOAA's and the Corps'; a square any NOAA chart covers is
     read from NOAA's, the rest from the country's; a NOAA chart that could not be read leaves its water unread, never read
     from the country's in its place; a US tile asks nobody abroad;
  2  THE FEEDS: the newest file of each set named, and nothing else in them; another document, or a link to another host,
     refused;
  3  A SET: split into its cells, each with the footprint the set's own catalog gives it; another producer's cells left out;
     a set that is not whole, gives a cell no footprint, or lost half its cells refused and not asked for again at once; a
     cell that does not check refused alone;
  4  FETCHED ONCE: kept, and read from the copy until the feed names a newer issue; with the feed or the host silent the
     copy kept is read and said (`stale`), and with no copy the water is unread - never read from ENCDirect; two reads at
     once fetch it once; a host that asks for a gap between requests is given it;
  5  DEPTHS: a cell whose depths are below a low water as charted; one below any other level `mean_level` - all of it, or
     the part in an area that says so - and half a meter taken off it in the planning grid;
  6  A CELL NOT IN WGS 84 AND METERS refused;
  7  SAID: the country, publisher, license and issue with every extract, tile and chart card it is in, nothing with
     NOAA's; its failure its own;
  8  A TILE KEPT before a country's charts were read, or by another reader of them, read again where one reaches it - and
     not elsewhere; the tile's child told the folder;
  9  THE INDEXES SHIPPED (data/world) read whole; and the page's copy of the bands, words and allowance the server's.

  python tests/world_cells.py     # exit 0 = pass, 1 = fail
"""
import io
import json
import math
import os
import re
import shutil
import sys
import tempfile
import threading
import time
import urllib.error


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-900:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))
from s57_writer import Cell, catalog_031, zipped        # noqa: E402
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


TMP = tempfile.mkdtemp(prefix="asv_world_cells_")
SHIPPED = X.INDEX_DIR
E.RiverCells.SHIPPED_CATALOG = None
A.ENC_DIR = os.path.join(TMP, "enc")
A.ENC_SOURCE = "cells"
A.ENC_TILE_IN_PROCESS = True
os.makedirs(A.ENC_DIR)
DAY = 86400.0

# ── the water: one tile in the Netherlands, a NOAA approach chart over its west half (where in truth there is none) ─────
TILE = [4.75, 53.0, 5.0, 53.25]
MID = 4.875                                  # NOAA's chart ends on this meridian: the middle of the tile, a square's edge
NO_BOX = [4.70, 52.95, MID, 53.30]
NL_BOX = [4.74, 52.99, 5.01, 53.26]          # the Dutch cell, over the whole tile
NL2_BOX = [5.5, 53.0, 5.6, 53.1]             # another of the same set, outside it
PK_BOX = [5.7, 53.0, 5.8, 53.1]              # ... and a third
IN_BOX = [6.0, 52.0, 6.1, 52.1]              # the inland set's
DE_BOX = [8.0, 50.0, 8.1, 50.1]
CZ_BOX = [8.2, 50.0, 8.3, 50.1]
US_TILE = [-70.75, 43.0, -70.5, 43.25]
WEST, EAST = (4.80, 53.10), (4.95, 53.10)

noaa = Cell("US4TSTNL")
noaa.area("M_COVR", NO_BOX, {"CATCOV": "1"})
noaa.area("DEPARE", NO_BOX, {"DRVAL1": "5", "DRVAL2": "10"})
noaa.point("OBSTRN", WEST, {"VALSOU": "3"})


def dutch(name="1R7TST01", edtn="3", sdat=42, box=NL_BOX, **kw):
    c = Cell(name, edtn=edtn, sdat=sdat, **kw)
    c.area("M_COVR", box, {"CATCOV": "1"})
    c.area("DEPARE", box, {"DRVAL1": "1", "DRVAL2": "2.2"})
    return c


nl = dutch()
nl.point("OBSTRN", WEST, {"VALSOU": "1"})
nl.point("OBSTRN", EAST, {"VALSOU": "2"})
nl.point("boylat", (4.96, 53.12), {"catlam": "1", "COLOUR": "3", "OBJNAM": "MK 8"})
nl2 = dutch("1R7TST02", box=NL2_BOX)
inland = dutch("1R7TST03", sdat=33, box=IN_BOX)              # depths below a canal's mean level
inland.point("OBSTRN", (6.05, 52.05), {"VALSOU": "4"})
pocket = dutch("1R7TST04", box=PK_BOX)                       # a low-water cell, a patch within it on the land's datum
pocket.area("M_SDAT", [5.71, 53.01, 5.73, 53.03], {"VERDAT": "24"})
pocket.point("OBSTRN", (5.72, 53.02), {"VALSOU": "4"})
pocket.line("OBSTRN", (5.725, 53.09), (5.79, 53.025), {"VALSOU": "4"})   # past the patch, though its box meets it
pocket.point("OBSTRN", (5.78, 53.08), {"VALSOU": "4"})
german = dutch("1W7TST01", edtn="8", sdat=34, box=DE_BOX)
czech = dutch("9H7TST01", box=CZ_BOX)


def the_set(cells, boxes, extra=None):
    """A set's zip as served: its cells under folders of their own, its catalog, and a file that is neither."""
    files = {"a/b%d/%s.000" % (i, c.name): c.w.bytes() for i, c in enumerate(cells)}
    files["ENC_ROOT/CATALOG.031"] = catalog_031({c.name: b for c, b in zip(cells, boxes)})
    files["ENC_ROOT/README.TXT"] = b"read me"
    files.update(extra or {})
    return zipped(files)


WADDEN = the_set([nl, nl2, pocket], [NL_BOX, NL2_BOX, PK_BOX])
INLAND = the_set([inland], [IN_BOX])
WW = the_set([german, czech], [DE_BOX, CZ_BOX])


def ms(day):
    return int(time.mktime(time.strptime(day + " 12", "%Y-%m-%d %H")) * 1000)


def nl_feed(wadden=(101, "2026-12-01")):
    return json.dumps([
        {"name": "Waddenzee met diepte (proef)", "fileId": wadden[0], "date": ms(wadden[1])},
        {"name": "Waddenzee met diepte", "fileId": 100, "date": ms("2026-11-01")},       # an older issue of the same
        {"name": "Nederland (excl. Waddenzee)", "fileId": 301, "date": ms("2026-11-13")},
        {"name": "Testset Waddenzee met diepte", "fileId": 900, "date": ms("2026-12-30")},
        {"name": "Havenbedrijf", "fileId": 901, "date": ms("2026-12-30")}]).encode("utf-8")


def de_feed(entries):
    return ('<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>IENC</title>'
            + "".join('<entry><title>x</title><link title="%s" href="%s"/></entry>' % e for e in entries)
            + "</feed>").encode("utf-8")


def de_url(day="2026-06-03"):
    return X.GermanCells.FILE_ROOT + "WW34_%s_0_100:zip" % day


def ww(day="2026-06-03"):
    return ("WW34_%s_0_100" % day, de_url(day))


def nl_url(i):
    return X.DutchCells.FILE_URL % i


NLF, DEF = X.DutchCells.FEED_URL, X.GermanCells.FEED_URL


def merc(lon, lat):
    r = 6378137.0
    return [math.radians(lon) * r, r * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))]


def noaa_catalog():
    w, s, e, n = NO_BOX
    return json.dumps({"type": "FeatureCollection", "features": [
        {"type": "Feature", "properties": {"enc_ed_up": "US4TSTNL_ED001_UP000", "scale_band": 4, "title": "Test"},
         "geometry": {"type": "Polygon", "coordinates": [[merc(w, s), merc(e, s), merc(e, n), merc(w, n), merc(w, s)]]}}]}).encode()


FILES = {E.CATALOG_URL: noaa_catalog(), E.CELL_URL % "US4TSTNL": noaa.zip(), NLF: nl_feed(), nl_url(101): WADDEN,
         nl_url(301): INLAND, DEF: de_feed([ww()]), de_url(): WW}


class Net:
    """The network: url -> bytes. `down` holds the URLs that do not answer; a URL it does not know answers 404."""
    def __init__(self, files=None):
        self.files = dict(FILES, **(files or {}))
        self.down, self.calls = set(), []

    def __call__(self, url):
        self.calls.append(url)
        if url in self.down:
            raise urllib.error.URLError("timed out")
        if url not in self.files:
            raise urllib.error.HTTPError(url, 404, "Not Found", {}, io.BytesIO(b""))
        return self.files[url]

    def abroad(self):
        return [u for u in self.calls if any(h in u for h in ("vaarweginformatie", "elwis", "geonorge", "kystverket"))]


# the indexes of this suite's own sets, in place of those shipped - and none of Norway's squares (tests/norway_depths.py)
X.INDEX_DIR = os.path.join(TMP, "index")
N_SHIPPED, N.INDEX_PATH = N.INDEX_PATH, os.path.join(X.INDEX_DIR, "no.json")
os.makedirs(X.INDEX_DIR)
with open(os.path.join(X.INDEX_DIR, "nl.json"), "w") as f:
    json.dump({"sets": {"wadden": {"cells": {"1R7TST01": NL_BOX, "1R7TST02": NL2_BOX, "1R7TST04": PK_BOX}},
                        "inland": {"cells": {"1R7TST03": IN_BOX}}}}, f)
with open(N.INDEX_PATH, "w") as f:
    json.dump({"boxes": {}}, f)
with open(os.path.join(X.INDEX_DIR, "de.json"), "w") as f:
    json.dump({"sets": {"WW34": {"cells": {"1W7TST01": DE_BOX}}}}, f)


class Clock:
    def __init__(self):
        self.t = time.time()

    def __call__(self):
        return self.t


def sources(net, sub, keep=False, now=None, sleep=None):
    """The console's sources on folders under TMP/sub (emptied unless `keep`), each asking `net`."""
    root = os.path.join(TMP, sub)
    if not keep:
        shutil.rmtree(root, ignore_errors=True)
    A.S57_DIR, A.IENC_DIR, A.WORLD_DIR = (os.path.join(root, d) for d in ("s57", "ienc", "world"))
    A._enc_cells_src = E.CellSource(A.S57_DIR, ssl_context=A._enc_ssl, fetch=net, now=now)
    A._enc_river_src = (E.RiverCells(A.IENC_DIR, ssl_context=A._enc_ssl, fetch=net),
                        E.RiverBuoys(A.IENC_DIR, ssl_context=A._enc_ssl, fetch=net))
    A._enc_world_src = (A.WORLD_DIR, {c.BAND: c(os.path.join(A.WORLD_DIR, c.KEY), ssl_context=A._enc_ssl, fetch=net,
                                                now=now, sleep=sleep or (lambda s: None)) for c in X.SOURCES})
    A._enc_down_until = 0.0
    return A._enc_world_src[1]


# ENCDirect is never asked here: its coverage, features and chart information are spies that say what was asked
ED = []
_feat0, _info0 = A.fetch_enc_features, A.fetch_chart_info


def ed_cov(band, tile):
    ED.append(("coverage", band))
    raise OSError("ENCDirect is not asked in this suite")


def ed_feats(bbox, min_depth=0.0, band=None, extras=True, use_cache=True, source=None):
    if source == "encdirect":
        ED.append(("features", band))
        return {"band": None, "features": [], "failed": True, "note": "ENCDirect is not asked in this suite"}
    return _feat0(bbox, min_depth, band, extras, use_cache, source)


def ed_info(bbox, source=None):
    if source == "encdirect":
        ED.append(("chartinfo", None))
        return {"band": None, "cells": [], "quality": [], "failed": True, "note": "ENCDirect is not asked in this suite"}
    return _info0(bbox, source)


A._enc_coverage, A.fetch_enc_features, A.fetch_chart_info = ed_cov, ed_feats, ed_info


def at(feats, p):
    """The point features at p (lon, lat)."""
    return [f for f in feats if f["geometry"]["type"] == "Point"
            and abs(f["geometry"]["coordinates"][0] - p[0]) < 1e-6 and abs(f["geometry"]["coordinates"][1] - p[1]) < 1e-6]


NAMER = A._cell_namer("enc_nl")

# ── 1. NOAA first ───────────────────────────────────────────────────────────────────────────────────────────────────
net1 = Net()
sources(net1, "c1")
order = A._layered_bands()
t1 = A._enc_tile_build(TILE)
f1 = t1["features"]
deep1 = [(f["band"], A._geom_bbox(f["geometry"])) for f in f1 if f["role"] == "depth_area"]
check("1. NOAA FIRST: the countries' bands stand after every one of NOAA's and the Corps'",
      lambda: order == ["enc_harbour", "enc_river", "enc_approach", "enc_coastal", "enc_general", "enc_overview", "enc_nl", "enc_de", "enc_no"],
      lambda: order)
check("1b. ... a tile NOAA's chart covers the west half of: the hazard there NOAA's and NOAA's alone - the Dutch chart's at the "
      "same place not served - and the one in the east half the Dutch chart's; NOAA's depths stop at its edge and the Dutch "
      "ones begin there; every square read",
      lambda: [f["band"] for f in at(f1, WEST)] == ["enc_approach"] and [f["band"] for f in at(f1, EAST)] == ["enc_nl"]
      and all(b[2] <= MID + 1e-9 for k, b in deep1 if k == "enc_approach")
      and all(b[0] >= MID - 1e-9 for k, b in deep1 if k == "enc_nl") and {k for k, b in deep1} == {"enc_approach", "enc_nl"}
      and t1["bands"] == ["enc_approach", "enc_nl"] and not t1["unread"] and not t1["unread_failed"] and t1["complete"],
      lambda: "west %s, east %s, bands %s, depths %s, unread %d / %d, %s" % (
          [f["band"] for f in at(f1, WEST)], [f["band"] for f in at(f1, EAST)], t1["bands"], deep1[:4], len(t1["unread"]),
          len(t1["unread_failed"]), t1.get("note")))
net1c = Net()
net1c.down.add(E.CELL_URL % "US4TSTNL")
sources(net1c, "c1c")
t1c = A._enc_tile_build(TILE)
check("1c. ... AND A NOAA CHART THAT COULD NOT BE READ leaves the water it may chart unread, never read from the Dutch chart in "
      "its place: what it covers is said in the cell not had, so nothing of the Dutch chart is served in the tile",
      lambda: "enc_approach" in (t1c.get("coverage_failed") or []) and t1c["unread_failed"] and not t1c.get("complete")
      and not [f for f in t1c["features"] if f["band"] == "enc_nl"],
      lambda: "failed %s; %d features; unread_failed %s; note %s" % (
          t1c.get("coverage_failed"), len(t1c["features"]), t1c["unread_failed"][:2], t1c.get("note")))
net1d = Net()
sources(net1d, "c1d")
t1d = A._enc_tile_build(US_TILE)
check("1d. A US TILE ASKS NOBODY ABROAD and says nothing of them: no request to either feed, no source of theirs named",
      lambda: not net1d.abroad() and not any(b in t1d["sources"] for b in X.BANDS) and "world_reader" not in t1d
      and not os.path.exists(os.path.join(A.WORLD_DIR, "nl")),
      lambda: "asked %s; sources %s" % (net1d.abroad(), t1d["sources"]))
try:
    A.ENC_SOURCE = "encdirect"
    none1 = A._world_reaching(TILE), A._layered_bands()
finally:
    A.ENC_SOURCE = "cells"
check("1e. ... and a console reading ENCDirect's charts (--enc-source encdirect) reads none of theirs",
      lambda: none1[0] == [] and not set(none1[1]) & set(X.BANDS), lambda: none1)

# ── 2. the feeds ────────────────────────────────────────────────────────────────────────────────────────────────────
D, G = X.DutchCells, X.GermanCells
ent, named = D._catalog_entries(D._decode_catalog(nl_feed()))
ent = {e["name"]: e for e in ent}
check("2. THE DUTCH FEED: the newest file of each set it names - a test set, a harbor's own and an older issue not taken",
      lambda: sorted(ent) == ["inland", "wadden"] and (ent["wadden"]["issue"], ent["wadden"]["url"], ent["wadden"]["day"])
      == ("101", nl_url(101), "2026-12-01") and named == 2, lambda: ent)
evil = [ww("2026-06-03"), ww("2026-07-01"), ("WW9_2026-07-01_0_1", "https://example.com/WW9_2026-07-01_0_1:zip"),
        ("readme", G.FILE_ROOT + "readme")]
gent, gn = G._catalog_entries(G._decode_catalog(de_feed(evil)))
check("2b. THE GERMAN FEED: a set by its waterway's number at its newest day; an entry on another host, or not a set's, not taken",
      lambda: [(e["name"], e["issue"], e["url"]) for e in gent] == [("WW34", "2026-07-01", de_url("2026-07-01"))] and gn == 4,
      lambda: gent)
check("2c. ... and a feed that is another document is refused: no list, no Atom, a document type declared",
      lambda: all([fault(D._decode_catalog, b'{"a": 1}'), fault(G._decode_catalog, b"<html></html>"),
                   fault(G._decode_catalog, b'<!DOCTYPE feed [<!ENTITY a "b">]><feed xmlns="http://www.w3.org/2005/Atom"/>')]))

# ── 3. a set ────────────────────────────────────────────────────────────────────────────────────────────────────────
src3 = sources(Net(), "c3")["enc_de"]
de3 = src3.cells_for("enc_de", DE_BOX)
kept3 = src3._kept_set("WW34")
check("3. A SET SPLIT INTO ITS CELLS: the German cell kept by its name, edition and update with the footprint the set's catalog "
      "gives - and the Czech cell in the same set left out",
      lambda: [(e["name"], e["key"], [round(v, 6) for v in e["bbox"]], e["day"]) for e in de3]
      == [("1W7TST01", "1W7TST01_ED008_UP000", DE_BOX, "2026-06-03")]
      and [c["name"] for c in kept3["cells"]] == ["1W7TST01"] and kept3["issue"] == "2026-06-03"
      and os.path.exists(os.path.join(A.WORLD_DIR, "de", "cells", "1W7TST01_ED008_UP000.zip")), lambda: (de3, kept3))


def set_fault(files, sub):
    """(what the first ask for the set said, times it was fetched by then, and after a second ask, the source)."""
    net, url = Net({nl_url(101): files}), nl_url(101)
    s = sources(net, sub)["enc_nl"]
    first = fault(s.cells_for, "enc_nl", TILE)
    n = net.calls.count(url)
    fault(s.cells_for, "enc_nl", TILE)
    return first, n, net.calls.count(url), s


bare = set_fault(the_set([nl, nl2, pocket], [NL_BOX, None, PK_BOX]), "c3b")
torn = set_fault(WADDEN[:len(WADDEN) // 2], "c3c")
few = set_fault(the_set([nl], [NL_BOX]), "c3d")
check("3b. A SET THAT IS NOT WHOLE IS REFUSED, and not asked for again at once: one that gives a cell no footprint, one cut "
      "short, one holding one cell where the last issue held three",
      lambda: "no footprint for 1R7TST02" in bare[0] and "not a whole zip" in torn[0] and "holds 1 cells, the last issue 3" in few[0]
      and all(x[1] == x[2] == 1 for x in (bare, torn, few)) and all(x[3]._kept_set("wadden") is None for x in (bare, torn, few)),
      lambda: [x[:3] for x in (bare, torn, few)])
cap = X.SET_MAX_BYTES
try:
    X.SET_MAX_BYTES = 1000
    big = fault(X.read_set, WADDEN, ("1R",))
finally:
    X.SET_MAX_BYTES = cap
check("3c. ... nor one whose cells unpack past SET_MAX_BYTES", lambda: big and "unpack to" in big, lambda: big)
sg = sources(Net({nl_url(101): the_set([nl, nl2, pocket], [NL_BOX, NL2_BOX, PK_BOX], {"a/b1/1R7TST02.000": b"not a cell"})}),
             "c3e")["enc_nl"]
good_there = [e["name"] for e in sg.cells_for("enc_nl", TILE)]
fs_bad = fault(sg.band_features, "enc_nl", NL2_BOX, NAMER)
check("3d. A CELL THAT DOES NOT CHECK IS REFUSED ALONE: the set's others read, and a read reaching it fails, naming it and why",
      lambda: good_there == ["1R7TST01"] and (fs_bad or "").startswith("cell 1R7TST02: not a")
      and len(sg.band_features("enc_nl", TILE, NAMER)[0]) > 3,
      lambda: (good_there, fs_bad))

# ── 4. fetched once ─────────────────────────────────────────────────────────────────────────────────────────────────
clock = Clock()
net4 = Net()
s4 = sources(net4, "c4", now=clock)["enc_nl"]
s4.cells_for("enc_nl", TILE)
s4.cells_for("enc_nl", TILE)
again4 = list(net4.calls)
s4b = sources(net4, "c4", keep=True, now=clock)["enc_nl"]          # the next process
c4b = s4b.cells_for("enc_nl", TILE)
calls4b = list(net4.calls)
check("4. FETCHED ONCE: the feed and the set asked for once, the next read and the next process's answered from the copy kept - "
      "and only the set a cell of which reaches the box",
      lambda: again4 == [NLF, nl_url(101)] and calls4b == again4 and [e["name"] for e in c4b] == ["1R7TST01"] and not c4b[0]["stale"],
      lambda: calls4b)
net4.files[NLF] = nl_feed((102, "2026-12-08"))
moved = (PK_BOX[0], PK_BOX[1] + 3.0, PK_BOX[2], PK_BOX[3] + 3.0)     # where no shipped footprint is
net4.files[nl_url(102)] = the_set([dutch(edtn="4"), nl2, pocket], [NL_BOX, NL2_BOX, moved])
new4 = [s4b.may_chart(moved)]
clock.t += 1.1 * DAY
c4c = s4b.cells_for("enc_nl", TILE)
new4.append(s4b.may_chart(moved))
check("4b. ... and a NEWER ISSUE the feed names, once its copy is a day old, fetched and read - and where it charts water "
      "the last did not, that water is its",
      lambda: new4 == [False, True] and c4c[0]["key"] == "1R7TST01_ED004_UP000" and c4c[0]["day"] == "2026-12-08" and nl_url(102) in net4.calls,
      lambda: (new4, c4c))
net4.files[NLF] = nl_feed((103, "2026-12-15"))
net4.down.add(nl_url(103))
clock.t += 1.1 * DAY
f4d, i4d = s4b.band_features("enc_nl", TILE, NAMER)
said4 = [A._enc_tile_build(TILE).get("stale") or ""]
net4.down.add(NLF)
clock.t += 1.1 * DAY
f4e, i4e = s4b.band_features("enc_nl", TILE, NAMER)
said4.append(A._enc_tile_build(TILE).get("stale") or "")
check("4c. WITH THE HOST SILENT THE COPY KEPT IS READ AND SAID: the newer set not had - the cell named as an older copy; the feed "
      "not had - the day its copy was read, past its age; and each with the tile",
      lambda: len(f4d) == 2 and i4d["stale"] == ["1R7TST01"] and len(f4e) == 2 and i4e["catalog_stale"]
      and "the current issue of the Netherlands' chart could not be had: 1R7TST01 read from an older copy" in said4[0]
      and "the Netherlands' list of charts could not be refreshed" in said4[1],
      lambda: (i4d, i4e, said4))
net4f = Net()
net4f.down.add(NLF)
sources(net4f, "c4f")
del ED[:]
t4f = A._enc_tile_build(TILE)
check("4d. AND WITH NO COPY the water it would chart is UNREAD, never read from ENCDirect - whose breaker a host it never asked "
      "does not arm - while NOAA's half is read",
      lambda: t4f["coverage_failed"] == ["enc_nl"] and t4f["sources"]["enc_nl"] == "cells" and not ED and A._enc_down_until == 0.0
      and [f["band"] for f in at(t4f["features"], WEST)] == ["enc_approach"] and not at(t4f["features"], EAST)
      and t4f["unread_failed"] and all(r[0] >= MID - 1e-9 for r in t4f["unread_failed"]) and not t4f.get("complete"),
      lambda: "failed %s ENCDirect %s unread %s" % (t4f.get("coverage_failed"), ED, t4f["unread_failed"][:2]))


class Slow(Net):
    def __call__(self, url):
        if url == nl_url(101):
            time.sleep(0.3)
        return Net.__call__(self, url)


net4g = Slow()
s4g = sources(net4g, "c4g", sleep=time.sleep)["enc_nl"]
other = X.DutchCells(s4g.root, fetch=net4g, sleep=time.sleep)        # another process's source, on the same folder
got4g = []
threads = [threading.Thread(target=lambda s=s: got4g.append([e["name"] for e in s.cells_for("enc_nl", TILE)]))
           for s in (s4g, s4g, other)]
for t in threads:
    t.start()
for t in threads:
    t.join(30)
check("4e. THREE READS AT ONCE, one of them another process's, fetch the set ONCE, and each is answered",
      lambda: net4g.calls.count(nl_url(101)) == 1 and got4g == [["1R7TST01"]] * 3
      and not os.path.exists(os.path.join(s4g.root, "set_wadden.busy")), lambda: (net4g.calls, got4g))
net4k = Net()
late = sources(net4k, "c4k", sleep=time.sleep)["enc_nl"]
early = X.DutchCells(late.root, fetch=net4k, sleep=time.sleep)
marked = late._marked


def between(name, secs):
    """The other process ends its fetch just after this one has looked for a copy, and before it takes the mark."""
    if name.startswith("refused_set_") and not between.done:
        between.done = True
        early.cells_for("enc_nl", TILE)
    return marked(name, secs)


between.done = False
late._marked = between
late4 = [e["name"] for e in late.cells_for("enc_nl", TILE)]
check("4e2. ... nor is it fetched again by one that looked for a copy just before the other had kept its own",
      lambda: between.done and net4k.calls.count(nl_url(101)) == 1 and late4 == ["1R7TST01"]
      and not os.path.exists(os.path.join(late.root, "set_wadden.busy")), lambda: (net4k.calls, late4))
left = sources(Net(), "c4h")["enc_nl"]
os.makedirs(left.root)
busy = os.path.join(left.root, "set_wadden.busy")
with open(busy, "w"):
    pass
old = time.time() - X.SET_FETCH_S - 200
os.utime(busy, (old, old))
check("4f. ... and a fetch whose process ended in the middle of it holds nobody up: its mark is past its age, and the set is had",
      lambda: [e["name"] for e in left.cells_for("enc_nl", TILE)] == ["1R7TST01"])
waits = []


def nap(s):
    """A wait that takes no time: the host's mark is made that much older instead."""
    waits.append(s)
    p = os.path.join(TMP, "c4i", "world", "de", "asked.mark")
    st = os.stat(p)
    os.utime(p, (st.st_mtime - s, st.st_mtime - s))


s4i = sources(Net(), "c4i", sleep=nap)["enc_de"]
s4i.cells_for("enc_de", DE_BOX)
check("4g. THE GERMAN SITE IS GIVEN THE 30 S IT ASKS FOR between requests: the set asked for that long after the feed",
      lambda: G.MIN_GAP_S == 30.0 and 28.0 <= sum(waits) <= 32.0, lambda: sum(waits))
gone4 = os.path.join(s4i.cells_dir, "1W7TST01_ED008_UP000.zip")
os.remove(gone4)
net4j = Net()
s4j = sources(net4j, "c4i", keep=True, sleep=nap)["enc_de"]
s4j.cells_for("enc_de", DE_BOX)
check("4h. A CELL WHOSE COPY IS GONE is had again with its set", lambda: de_url() in net4j.calls and os.path.exists(gone4),
      lambda: net4j.calls)



class Drip:
    """An answer whose bytes come in four parts, a quarter of a second apart."""
    length = 0

    def __init__(self, data):
        n = len(data) // 4 + 1
        self.parts = [data[i:i + n] for i in range(0, len(data), n)]

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def read1(self, _n):
        time.sleep(0.25)
        return self.parts.pop(0) if self.parts else b""


asked4, agents4 = [], []


def dripping(req, timeout=None, context=None):
    asked4.append(req.full_url)
    agents4.append(req.get_header("User-agent"))
    return Drip(FILES[req.full_url])


def own_net(sub, limit):
    """The Dutch source on its own network code, the answers dripping, with `limit` s for a whole answer of the usual kind."""
    was = E.urllib.request.urlopen, E.FETCH_TIMEOUT_S
    E.urllib.request.urlopen, E.FETCH_TIMEOUT_S = dripping, limit
    try:
        src = D(os.path.join(TMP, sub), ssl_context=None)
        if sub == "c4k":                                                      # the feed had already, and the set to come
            src._fetch = lambda url: FILES[url]
        return [c["name"] for c in src.cells_for("enc_nl", NL_BOX)]
    except Exception as e:
        return "%s: %s" % (type(e).__name__, e)
    finally:
        E.urllib.request.urlopen, E.FETCH_TIMEOUT_S = was


slow_feed, slow_set = own_net("c4j", 0.6), own_net("c4k", 0.6)
check("4i. A SET IS GIVEN SET_FETCH_S FOR ITS WHOLE DOWNLOAD and the feed the usual time - the one read through a slow answer, the "
      "other given up - and both are asked for under a generic name",
      lambda: X.SET_FETCH_S >= 300 and slow_set == ["1R7TST01"] and "Error" in slow_feed and asked4 == [NLF, nl_url(101)]
      and agents4 == ["chart-reader/1.0"] * 2, lambda: (slow_feed, slow_set, asked4, agents4))

# ── 5. the depths ───────────────────────────────────────────────────────────────────────────────────────────────────
sources(Net(), "c5")


def feats(box, band="enc_nl"):
    return A.fetch_enc_features(box, 0.0, band=band, use_cache=False, source="cells")["features"]


low, canal, part, de5 = feats(NL2_BOX), feats(IN_BOX), feats(PK_BOX), feats(DE_BOX, "enc_de")
kept5 = [n for s in A._enc_world_src[1].values() if isinstance(s, X.SetCells) for n in os.listdir(s.read_dir)]
check("5a. a cell's kept read is named by its reader, this file's code as well as the cell reader's: one kept before a change to "
      "either is not read",
      lambda: X.reader_tag() != E.reader_tag() and len(kept5) == 4 and all(X.reader_tag() in n for n in kept5), lambda: kept5)
check("5. DEPTHS BELOW A LOW WATER ARE AS CHARTED - the Dutch lowest tide (42), a German river's low water (34) - and depths "
      "below any other level are marked `mean_level`, the area's and the rock's",
      lambda: low and de5 and not any(f.get("mean_level") for f in low + de5)
      and sorted(f["cls"] for f in canal if f.get("mean_level")) == ["Depth_Area", "Obstruction_point"],
      lambda: [(f["cls"], f.get("mean_level")) for f in canal])
check("5b. ... and in a low-water cell only what lies in the area that gives another level (M_SDAT): its rock, and the depth area "
      "round it - not the rock outside, nor a line that passes it by",
      lambda: [f.get("mean_level") for f in at(part, (5.72, 53.02))] == [True]
      and [f.get("mean_level") for f in part if f["cls"] == "Obstruction_line"] == [None]
      and [bool(f.get("mean_level")) for f in at(part, (5.78, 53.08))] == [False]
      and [f.get("mean_level") for f in part if f["role"] == "depth_area"] == [True],
      lambda: [(f["cls"], f.get("mean_level")) for f in part])
dep_l = [f for f in low if f["role"] == "depth_area"][0]
dep_c = [f for f in canal if f["role"] == "depth_area"][0]
rock_c = at(canal, (6.05, 52.05))[0]
check("5c. THE PLANNING GRID takes half a meter off a `mean_level` depth and a rock's, and nothing off one below a low water: 2.2 m "
      "is 2.2, and 1.7; a rock at 4.0, its meter's margin kept, is 2.5",
      lambda: (A._grid_danger(dep_l), A._grid_danger(dep_c), A._grid_danger(rock_c)) == (22, 17, 25),
      lambda: (A._grid_danger(dep_l), A._grid_danger(dep_c), A._grid_danger(rock_c)))
check("5d. ... and each level S-57 gives is on the side decided: mean sea level, the land's datum, high waters and a mean water no "
      "low water; the lowest tides and the rivers' low-water references low; none given, not low",
      lambda: not X.LOW_WATER & {None, 3, 16, 17, 18, 19, 20, 21, 24, 25, 26, 28, 29, 30, 32, 33, 35, 37}
      and X.LOW_WATER >= {1, 2, 5, 8, 12, 22, 23, 31, 34, 36, 42})

# ── 6. another datum, another unit ──────────────────────────────────────────────────────────────────────────────────
for key, kw in (("horizontal datum 3", {"hdat": 3}), ("depth unit 2", {"duni": 2})):
    odd = dutch("1R7TST02", box=NL2_BOX, **kw)
    s6 = sources(Net({nl_url(101): the_set([nl, odd, pocket], [NL_BOX, NL2_BOX, PK_BOX])}), "c6" + key[:5])["enc_nl"]
    why6 = fault(s6.band_features, "enc_nl", NL2_BOX, NAMER)
    check("6. A CELL NOT IN WGS 84 AND METERS is refused, and the set's others read (%s)" % key,
          lambda: "not WGS 84 and meters" in (why6 or "") and len(s6.band_features("enc_nl", TILE, NAMER)[0]) > 3, lambda: why6)

# ── 7. said ─────────────────────────────────────────────────────────────────────────────────────────────────────────
sources(Net(), "c7")
A.ENC_DIR = os.path.join(TMP, "enc7")
os.makedirs(A.ENC_DIR)
both = A.fetch_enc_layered(TILE)
WHO = {"band": "enc_nl", "country": "Netherlands", "publisher": D.PUBLISHER, "license": "CC0 1.0", "enc": True, "issued": ["2026-12-01"]}
check("7. SAID WITH THE CHART: an extract a Dutch chart is in names its country, publisher, license and the day its set was issued",
      lambda: both["world"] == [WHO] and both["bands"] == ["enc_approach", "enc_nl"], lambda: both["world"])
info_nl = A.fetch_chart_info(NL2_BOX)
info_us = A.fetch_chart_info([4.76, 53.01, 4.80, 53.05])
check("7b. ... and so does the chart card's answer, with its cell - and where NOAA's chart covers, the card's is NOAA's and names "
      "nobody else",
      lambda: info_nl["world"] == [WHO] and info_nl["band"] == "enc_nl"
      and [str(c["props"]["DSNM"])[:8] for c in info_nl["cells"]] == ["1R7TST02"]
      and info_us["world"] == [] and info_us["band"] == "enc_approach", lambda: (info_nl, info_us.get("band"), info_us.get("world")))
net7 = Net()
net7.down.add(NLF)
sources(net7, "c7c")
del ED[:]
bad7, bad7f = A.fetch_chart_info(NL2_BOX), A.fetch_enc_features(NL2_BOX, 0.0, use_cache=False)
check("7c. ... and a FAILURE is said as theirs (`world_band`), ENCDirect never asked in their place",
      lambda: bad7["failed"] and bad7["world_band"] == "enc_nl" and "the Netherlands' chart cells could not be read" in bad7["note"]
      and bad7f["failed"] and bad7f["world_band"] == "enc_nl" and not ED,
      lambda: (bad7, {k: v for k, v in bad7f.items() if k != "features"}, ED))
check("7d. the country is the word the chart's band is called by",
      lambda: (A._band_word("enc_nl"), A._band_word("de"), A._band_word("no"), A._band_word("enc_harbour"))
      == ("Netherlands", "Germany", "Norway", "harbor"))

# ── 8. a tile kept ──────────────────────────────────────────────────────────────────────────────────────────────────
sources(Net(), "c8")
kept = A._enc_tile_build(TILE)
before = dict(kept, sources={k: v for k, v in kept["sources"].items() if k != "enc_nl"})
reader = dict(kept, world_reader="another")
us8 = A._enc_tile_build(US_TILE)
why8 = [A._tile_not_current(t) for t in (kept, before, reader, us8)]
check("8. A TILE KEPT before the Dutch charts were read, or by another reader of them, is not this console's where one reaches it - "
      "and a US tile, which names neither, is",
      lambda: why8[0] is None and "before the Netherlands' charts were read" in why8[1][0] and "earlier build" in why8[2][0]
      and why8[3] is None, lambda: why8)
seen8 = []
saved8 = A.subprocess.run, A.subprocess.Popen


def spy(cmd, *a, **k):
    seen8.append(list(cmd))
    raise OSError("not started: this suite only reads the command")


try:
    A.subprocess.run = A.subprocess.Popen = spy
    try:
        A._enc_tile_build_child(TILE)
    except Exception:
        pass
finally:
    A.subprocess.run, A.subprocess.Popen = saved8
fake8, told8 = os.path.join(TMP, "fake8.json"), os.path.join(TMP, "child8")
with open(fake8, "w") as f:
    json.dump({"crash": True}, f)                     # the worker stops once its arguments are read
was8 = A.ENC_DIR, A.S57_DIR, A.IENC_DIR, A.WORLD_DIR, A.ENC_SOURCE
os.environ["ASV_ENC_TILE_FAKE"] = fake8
try:
    rc8 = A._enc_tile_worker_main(["--tile=" + ",".join(repr(float(v)) for v in TILE), "--enc-dir", A.ENC_DIR,
                                   "--out", os.path.join(TMP, "out8"), "--world-dir", told8])
    read8 = A.WORLD_DIR
finally:
    os.environ.pop("ASV_ENC_TILE_FAKE", None)
    A.ENC_DIR, A.S57_DIR, A.IENC_DIR, A.WORLD_DIR, A.ENC_SOURCE = was8
check("8b. the tile's child is told the folder the countries' cells are kept in, and reads it",
      lambda: seen8 and seen8[0][seen8[0].index("--world-dir") + 1] == A.WORLD_DIR and rc8 == 3 and read8 == told8,
      lambda: (seen8, rc8, read8))
fresh = A._tile_fresh_s({"bands": ["enc_nl"]}), A._tile_fresh_s({"bands": ["enc_approach"]})
check("8c. ... and one with a Dutch chart in it is read again after a day, as the Corps' is, and NOAA's after a week",
      lambda: fresh == (A.ENC_RIVER_FRESH_S, A.ENC_TILE_FRESH_S), lambda: fresh)
old8 = []
for t in (dict(before, complete=True), dict(reader, complete=True)):
    A._write_tile_jsonl(A._tile_path(TILE), t)
    old8.append(A._older_tile(TILE))
os.remove(A._tile_path(TILE))
check("8d. ... and when a read fails, a copy kept before the Dutch charts were read does not stand in for them - it has no chart of "
      "their water to act on - and one another reader of them kept does, said",
      lambda: old8[0] is None and "earlier build of the cell reader" in old8[1]["stale"], lambda: [o and o.get("stale") for o in old8])
EAST8 = [TILE[0] + 0.25, TILE[1], TILE[2] + 0.25, TILE[3]]
fetch8, A.fetch_enc_tile = A.fetch_enc_tile, lambda t: {
    "tile": t, "features": [], "unread": [], "unread_failed": [], "partial": [], "complete": True, "read_at": time.time() - 2 * DAY,
    "bands": ["enc_nl"] if list(t) == TILE else ["enc_approach"]}
try:
    lay8 = A.fetch_enc_layered([TILE[0] + 0.1, TILE[1] + 0.1, EAST8[2] - 0.1, TILE[3] - 0.1])
finally:
    A.fetch_enc_tile = fetch8
check("8e. ... and a chart's age counts the Dutch tile past its day as theirs, NOAA's beside it not old",
      lambda: (lay8["aged"], lay8["aged_world"], lay8["aged_river"]) == (1, 1, 0),
      lambda: (lay8["aged"], lay8["aged_world"], lay8["aged_river"]))

# ── 9. what ships ───────────────────────────────────────────────────────────────────────────────────────────────────
X.INDEX_DIR, N.INDEX_PATH = SHIPPED, N_SHIPPED
ship = {c.BAND: c(os.path.join(TMP, "ship", c.KEY)) for c in X.SOURCES if issubclass(c, X.SetCells)}
cells9 = {b: {n: bx for s in src._shipped_cells().values() for n, bx in s.items()} for b, src in ship.items()}
check("9. THE INDEXES SHIPPED READ WHOLE: 190 Dutch cells in 3 sets and 477 German in 42, every footprint a box, every name its own "
      "country's, every set one the feed can name",
      lambda: [(len(cells9[b]), len(ship[b]._shipped_cells())) for b in ship] == [(190, 3), (477, 42)]
      and all(X._box(bx) == bx for c in cells9.values() for bx in c.values())
      and all(n.startswith(s.PRODUCERS) for b, s in ship.items() for n in cells9[b])
      and set(ship["enc_nl"]._shipped_cells()) == {k for k, _p in D.SETS}
      and all(re.match(r"WW\d{1,4}$", k) for k in ship["enc_de"]._shipped_cells()),
      lambda: {b: len(c) for b, c in cells9.items()})
saved9 = X.INDEX_DIR
try:
    X.INDEX_DIR = os.path.join(TMP, "noindex")
    gone9 = G(os.path.join(TMP, "gone"))
    os.makedirs(X.INDEX_DIR)
    with open(os.path.join(X.INDEX_DIR, "nl.json"), "w", encoding="utf-8") as f9:
        f9.write('{"sets": {"wadden": ')
    bad9 = [D(os.path.join(TMP, "bad")).may_chart((5.0, 53.0, 5.25, 53.25)), gone9.may_chart((9.0, 50.0, 9.25, 50.25))]
except Exception as e:
    bad9 = "%s: %s" % (type(e).__name__, e)
finally:
    X.INDEX_DIR = saved9
check("9a2. ... and an index cut short, or not there, names no cell and stops no read: every US tile asks it",
      lambda: bad9 == [False, False], lambda: bad9)
HOME = ([-71, 42, -70, 43], [-91, 29, -90, 30], [-84, 41, -80, 43], [-158, 21, -157, 22], [144, 13, 145, 14])
check("9b. ... and by them the Wadden Sea, the Scheldt and the Main are charted, and New England, the Gulf, the Great Lakes, Hawaii "
      "and Guam are asked of nobody",
      lambda: ship["enc_nl"].may_chart([4.8, 53.1, 4.9, 53.2]) and ship["enc_nl"].may_chart([3.5, 51.4, 3.6, 51.5])
      and ship["enc_de"].may_chart([8.2, 50.0, 8.3, 50.1]) and not any(s.may_chart(b) for s in ship.values() for b in HOME))


def text(*path):
    with open(os.path.join(APP, *path), encoding="utf-8") as f:
        return f.read()


js = text("static", "js", "chartsource.js")
bands_js = re.findall(r'"(enc_[a-z]+)"', re.search(r"WORLD_BANDS = new Set\(\[([^\]]*)\]\)", js).group(1))
words = {p: dict(re.findall(r'w === "([a-z]+)"\)? (?:\?|return) "([A-Za-z]+)"',
                            re.search(r"function bandWord\(b\)\{(.*?)\n\}", text("static", p), re.S).group(1)))
         for p in ("asv.html", "playback.html")}
scales = re.findall(r'"([a-z]+)"', re.search(r"const CORRIDOR_SCALES = \[([^\]]*)\]", text("static", "asv.html")).group(1))
check("9c. THE PAGE'S COPIES ARE THE SERVER'S: the bands, the allowance, the words of both pages, and the corridor read's scales",
      lambda: bands_js == list(X.BANDS) and float(re.search(r"MEAN_LEVEL_ALLOWANCE_M = ([\d.]+)", js).group(1)) == X.MEAN_LEVEL_ALLOWANCE_M
      and all({k: w for k, w in p.items() if "enc_" + k in X.BANDS} == {c.BAND[4:]: c.COUNTRY for c in X.SOURCES}
              for p in words.values())
      and all(b[4:] in scales for b in X.BANDS), lambda: (bands_js, words, scales))

shutil.rmtree(TMP, ignore_errors=True)
print("\nall checks passed (%d)" % ran if not fails else "\n%d CHECK(S) FAILED (%d ran)" % (fails, ran))
sys.exit(1 if fails else 0)
