"""world_cells.py - other countries' chart cells, for water NOAA does not chart (2026-12-14).

WHY. The operator asked for chart sources beyond NOAA's ENCs, "ALWAYS default to the NOAA ENC" wherever one covers the
water. What can be used is what its publisher lets anyone read, copy and use, and that carries depths: most countries sell
their ENCs. Two publish theirs free, as S-57 cells: the Netherlands (Rijkswaterstaat, the national waterways agency; CC0,
no rights reserved) and Germany (the federal waterways and shipping administration, on its ELWIS site; GeoNutzV, free to
use, copy and change).

NORWAY IS ITS OWN (norway_depths.py): it sells its ENCs, and gives away the depth data they are drawn from. It is read by the
square, not the cell, and stands last, after these two. What follows is of the two.

NOT NOAA ENCs, AND SAID SO. They are Inland ENCs: charts of rivers, canals, estuaries and the tidal waters behind the
coast, made for inland vessels. The page marks a chart read from here NOT A NOAA ENC and names its publisher, and the
session record names it (asv_console.py _world_info, static/js/chartsource.js).

WHERE THEY STAND. After every one of NOAA's charts and the Corps' river charts (asv_console._layered_bands): each square of
water is read from the finest NOAA chart that covers it, at any scale, and from one of these only where none does. They are
never asked of ENCDirect, and a read that fails leaves its water unread (asv_console's ENC_WORLD note).

THE PUBLISHERS SERVE SETS, NOT CELLS. Each set is one zip of many cells - three for the Netherlands, 26 to 48 MB, reissued
most weeks; one a waterway for Germany, 42 of them - and the feed that lists them names no cell and no footprint. So:
  - THE INDEX (data/world/<key>.json) ships each set's cells and their footprints, read from the sets themselves
    (tools/world_index.py). A box none of them reaches asks nothing of anyone: no US chart waits on a Dutch host.
  - A set is fetched when a box reaches one of its cells and no copy of its current issue is kept, checked, and split into
    its cells, each kept as NOAA's are (<root>/cells/<CELL>_ED<n>_UP<n>.zip) - and from there read, kept and corrected as
    they are (enc_cells.CellSource). What the set held is written beside them: <root>/set_<SET>.json.
  - The feed is asked for again after a day, as NOAA's catalog is. A set it lists under a newer issue is fetched again when
    next a box reaches one of its cells; one that cannot be had is read from the copy kept, and said (`stale`).

DEPTHS AS CHARTED, AND LESS WHERE THE LEVEL IS NOT A LOW WATER. No tide station of NOAA's says anything about this water, so
none of its levels is added (static/js/keepouts.js asCharted). A chart whose depths are below a LOW water - lowest tide, a
river's low-water reference - has at least that depth nearly always, and is read as charted. Some are below a level the
water stands ABOUT: a canal's normal level, a closed estuary's (measured 2026-12-14: 33, "local mean water reference level",
in 18 German sets and the Dutch inland one; "NAP", the land's datum, in pockets of the Dutch tidal ones). Such a depth is
marked `mean_level`, and the console takes MEAN_LEVEL_ALLOWANCE_M off it before it is judged: an allowance, not a measurement.
"""
import hashlib
import io
import json
import math
import os
import re
import threading
import time
import urllib.parse
import xml.etree.ElementTree as ET
import zipfile

import enc_cells
import norway_depths
import s57

INDEX_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "world")
SET_FETCH_S = 600.0             # a set's whole download: 48 MB is 28 s here, and 600 s is 0.64 Mbit/s
SET_MAX_BYTES = 400 * 1000000   # a set's unpacked cells past this are not read: the largest set holds 190 MB (2026-12-14)
SET_DROP_MAX = 0.5              # a set holding fewer than half as many cells as its last issue is refused
TAKE_WAIT_S = 0.5               # between looks at a set another process is fetching
AGENT = "chart-reader/1.0"
MEAN_LEVEL_ALLOWANCE_M = 0.5    # off a depth charted below a level that is not a low water (keepouts.js holds the same)
# the levels of S-57's VERDAT that are a LOW water (the IHO's 1-29, the Inland ENC catalog's 31 on): a depth below one is there
# or more nearly always. Any other - a mean level, a high water, a local datum, none given - is not taken for one.
LOW_WATER = frozenset((1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 22, 23, 27, 31, 34, 36, 38, 42, 45))
_MEMBER = re.compile(r"^([A-Z0-9]{8})\.(\d{3})$")
_tag = None


def reader_tag():
    """The cell reader's tag, this file's and Norway's reader's: a tile built of any of these is another reader's when one
    changes."""
    global _tag
    if _tag is None:
        with open(__file__, "rb") as f:
            _tag = hashlib.sha1((enc_cells.reader_tag() + norway_depths.code_tag()).encode() + f.read()).hexdigest()[:12]
    return _tag


def _box(v):
    """A footprint (W, S, E, N) as given, its edges whichever way round, or None for one that is no box."""
    try:
        w, s, e, n = (float(x) for x in v)
    except (TypeError, ValueError):
        return None
    if not all(math.isfinite(x) for x in (w, s, e, n)):
        return None
    w, e, s, n = min(w, e), max(w, e), min(s, n), max(s, n)
    return (w, s, e, n) if -180.0 <= w < e <= 180.0 and -90.0 <= s < n <= 90.0 else None


def _meet(a, b):
    return not (a[2] < b[0] or a[0] > b[2] or a[3] < b[1] or a[1] > b[3])


def read_set(data, producers):
    """A set's zip as {cell name: {"files": {member: bytes}, "box": (W, S, E, N) or None}} and the names of the cells of
    another producer than `producers` (left out), or ValueError. The footprints are the set's own catalog's
    (CATALOG.031, its CATD records: every one of the 667 cells of 2026-12-14 names its, and it holds the cell's coverage).
    A Dutch set lays its cells under any depth of folders and puts other files beside them; a member is a cell's by its
    name alone."""
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            members, cats, size = {}, [], 0
            for i in z.infolist():
                base = i.filename.replace("\\", "/").rsplit("/", 1)[-1].upper()
                m = _MEMBER.match(base)
                if m and base != "CATALOG.031":
                    members.setdefault(m.group(1), {})[base] = i
                    size += i.file_size
                elif base == "CATALOG.031":
                    cats.append(i)
                    size += i.file_size
            if size > SET_MAX_BYTES:
                raise ValueError("its cells unpack to %d MB" % (size // 1000000))
            boxes = {}
            for i in cats:
                for rec in s57._iso8211_records(z.read(i)):
                    for occ in rec.get("CATD") or []:
                        for g in occ:
                            f = _MEMBER.match(str(g.get("FILE") or "").replace("\\", "/").rsplit("/", 1)[-1].upper())
                            if f and f.group(2) == "000":
                                boxes[f.group(1)] = _box([g.get("WLON"), g.get("SLAT"), g.get("ELON"), g.get("NLAT")])
            out, other = {}, []
            for name, files in sorted(members.items()):
                if not name.startswith(tuple(producers)):
                    other.append(name)
                elif name + ".000" in files:
                    out[name] = {"files": {b: z.read(i) for b, i in files.items()}, "box": boxes.get(name)}
    except ValueError:
        raise
    except Exception as e:                    # BadZipFile, a zlib error inside a member, a catalog cut short
        raise ValueError("not a whole zip (%s: %s)" % (type(e).__name__, e))
    if not out:
        raise ValueError("it holds no cell")
    return out, other


class SetCells(enc_cells.CellSource):
    """One country's cells under `root` (charts/world/<key>): the module header. The base class's catalog is the FEED here -
    an entry a set, {"name": the set, "issue": what tells one issue from the next, "day", "url"} - and cells_for, cell_path
    and band_features answer cells, as its own do. `sleep` waits (the suites')."""
    BAND = None            # the band key its chart is read as
    KEY = None             # its folder under charts/world, and its index's name
    COUNTRY = None         # the word its chart is called by
    WHO = None             # whose the cells are, in what is said
    PUBLISHER = None       # the agency, named in full
    LICENSE = None
    IS_ENC = True          # Norway's is not (norway_depths.py): what is said of a chart follows it
    FEED_URL = None
    PRODUCERS = ()         # the first letters of the names of the cells read: another's, in the same set, are left out
    MIN_GAP_S = 0.0        # the host's own asked-for gap between requests (its robots.txt)

    def __init__(self, root, ssl_context=None, fetch=None, now=None, sleep=None):
        enc_cells.CellSource.__init__(self, root, ssl_context, fetch or self._fetch_feed, now)
        self._fetch_set = fetch or self._fetch_whole
        self._sleep = sleep or time.sleep
        self._index_kept = {}      # set -> ((mtime, size) of its file, its index)
        self._shipped_sets = None
        self._take_locks = {}

    # -- the network ------------------------------------------------------------------------------------------------
    def _context(self):
        return self._ssl() if callable(self._ssl) else self._ssl

    def _fetch_feed(self, url):
        return self._urlopen(url, self._context(), None, AGENT)

    def _fetch_whole(self, url):
        return self._urlopen(url, self._context(), SET_FETCH_S, AGENT)

    def _get(self, url, fetch=None):
        """As CellSource's, the host asked no sooner than MIN_GAP_S after the last request of any process (asked.mark)."""
        while self.MIN_GAP_S and self._marked("asked.mark", self.MIN_GAP_S):
            self._sleep(1.0)
        if self.MIN_GAP_S:
            self._mark("asked.mark")
        return enc_cells.CellSource._get(self, url, fetch)

    def _catalog_url(self):
        return self.FEED_URL

    # -- the sets ---------------------------------------------------------------------------------------------------
    def index_path(self):
        return os.path.join(INDEX_DIR, self.KEY + ".json")

    def _shipped_cells(self):
        """{set: {cell: (W, S, E, N)}} as shipped with the console (the module header, THE INDEX). An index that is not there
        or does not read names no set, and is said once: every tile asks this, NOAA's water too, and a file of another
        country's must cost no US chart."""
        if self._shipped_sets is None:
            try:
                with open(self.index_path(), "r", encoding="utf-8") as f:
                    d = json.load(f)
                got = {s: {n: tuple(b) for n, b in v["cells"].items()} for s, v in d["sets"].items()}
            except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
                print("[cells] %s charts are not read: %s does not (%s: %s)" % (
                    self.WHO, self.index_path(), type(e).__name__, e), flush=True)
                got = {}
            self._shipped_sets = got
        return self._shipped_sets

    def _set_path(self, name):
        return os.path.join(self.root, "set_%s.json" % name)

    def _kept_set(self, name):
        """What the copy of the set kept holds - {"issue", "day", "cells": [{"name", "ed", "up", "bbox", "bad"}]} - or None."""
        path = self._set_path(name)
        try:
            st = os.stat(path)
            key = (st.st_mtime, st.st_size)
            had = self._index_kept.get(name)
            if had and had[0] == key:
                return had[1]
            d = json.loads(enc_cells._read_file(path).decode("utf-8"))
            cells = [dict(c, bbox=_box(c["bbox"])) for c in d["cells"]]
            if not cells or any(c["bbox"] is None for c in cells) or not d.get("issue"):
                return None
            got = dict(d, cells=cells)
        except (OSError, ValueError, KeyError, TypeError):
            return None
        self._index_kept[name] = (key, got)
        return got

    def _reaching(self, box):
        """The sets a known cell of which reaches into the box: by the copy kept, else by the index shipped."""
        out = []
        for name, cells in sorted(self._shipped_cells().items()):
            kept = self._kept_set(name)
            boxes = [c["bbox"] for c in kept["cells"]] if kept else list(cells.values())
            if any(_meet(b, box) for b in boxes):
                out.append(name)
        return out

    def may_chart(self, box):
        """May a cell of this source chart water in the box, by what is kept and shipped alone - the network never asked."""
        return bool(self._reaching(box))

    def _feed(self):
        """{set: its entry} of the feed, or an OSError."""
        return {e["name"]: e for e in self.catalog()}

    def _take(self, name, entry):
        """Fetch the set's issue `entry`, check it, keep its cells and what it held - or OSError. One process at a time: a
        set another is fetching is waited for, and its copy read."""
        with self._lock:
            lock = self._take_locks.setdefault(name, threading.Lock())
        busy, refused = "set_%s.busy" % name, "refused_set_%s.mark" % name
        path = os.path.join(self.root, busy)
        with lock:
            while True:
                kept = self._kept_set(name)
                if kept and kept["issue"] == entry["issue"] and not self._missing(kept):
                    return kept
                if self._marked(refused, enc_cells.REFUSED_S):
                    raise OSError("the %s set's last download was refused - asked again shortly" % name)
                try:
                    os.makedirs(self.root, exist_ok=True)
                    os.close(os.open(path, os.O_CREAT | os.O_EXCL))
                    break
                except FileExistsError:
                    if self._marked(busy, SET_FETCH_S + 120.0):
                        self._sleep(TAKE_WAIT_S)
                    else:                          # left by a process that ended in the middle of it
                        enc_cells._discard(path)
            try:
                kept = self._kept_set(name)        # again: another process may have kept it between that look and this mark
                if kept and kept["issue"] == entry["issue"] and not self._missing(kept):
                    return kept
                try:
                    data = self._get(entry["url"], self._fetch_set)
                except OSError as e:
                    raise OSError("the %s set could not be downloaded (%s)" % (name, e))
                try:
                    return self._split(name, entry, data, kept)
                except ValueError as e:
                    self._mark(refused)
                    print("[cells] %s %s set of %s refused: %s" % (self.WHO, name, entry["day"], e), flush=True)
                    raise OSError("the %s set downloaded was refused: %s" % (name, e))
            finally:
                enc_cells._discard(path)

    def _missing(self, kept):
        """Cells the copy kept says it holds whose zip is gone (deleted, or one that did not read: _parse discards it)."""
        return [c["name"] for c in kept["cells"] if not c.get("bad")
                and not os.path.exists(os.path.join(self.cells_dir, _key(c) + ".zip"))
                and not self._marked("refused_%s.mark" % c["name"], enc_cells.REFUSED_S)]

    def _split(self, name, entry, data, kept):
        """The set's cells written one zip each, then what it held: the index is written last, so a set is whole or not
        there. A cell that does not check (a gap in its updates, a damaged member) is kept in the index as `bad`: a read
        reaching it fails, and the others are read. A cell the set gives no footprint for makes the set refused - water
        it charts would not be known to be charted."""
        cells, other = read_set(data, self.PRODUCERS)
        was = [c["name"] for c in kept["cells"]] if kept else list(self._shipped_cells().get(name) or ())
        if len(cells) < (1.0 - SET_DROP_MAX) * len(was):
            raise ValueError("it holds %d cells, the last issue %d" % (len(cells), len(was)))
        bare = [n for n, c in cells.items() if c["box"] is None]
        if bare:
            raise ValueError("it gives no footprint for %s" % ", ".join(bare[:4]))
        held = []
        for n, c in cells.items():
            bio = io.BytesIO()
            with zipfile.ZipFile(bio, "w", zipfile.ZIP_DEFLATED) as z:
                for b, raw in sorted(c["files"].items()):
                    z.writestr(b, raw)
            one = {"name": n, "ed": 0, "up": 0, "bbox": list(c["box"])}
            try:
                one["ed"], one["up"] = enc_cells._check_cell_zip(bio.getvalue(), n)
            except ValueError as e:
                one["bad"] = str(e)
                print("[cells] %s %s set of %s: %s" % (self.WHO, name, entry["day"], e), flush=True)
            else:
                to = os.path.join(self.cells_dir, _key(one) + ".zip")
                if not os.path.exists(to):
                    enc_cells._write(to, bio.getvalue())
                enc_cells._discard(os.path.join(self.root, "refused_%s.mark" % n))
            held.append(one)
        enc_cells._write(self._set_path(name), json.dumps(
            {"set": name, "issue": entry["issue"], "day": entry["day"], "cells": held}).encode("utf-8"))
        gone = sorted(set(was) - set(cells))
        print("[cells] %s %s set of %s kept: %d cells%s%s" % (
            self.WHO, name, entry["day"], len(held),
            "; no longer in it: " + ", ".join(gone[:6]) if gone else "",
            "; another producer's, not read: " + ", ".join(other[:6]) if other else ""), flush=True)
        got = self._kept_set(name)
        if got is None:
            raise OSError("the %s set could not be kept" % name)
        return got

    def _set(self, name):
        """(what the set holds, why it is not the current issue or None). OSError when it can be neither had nor found."""
        kept = self._kept_set(name)
        why = None
        try:
            entry = self._feed().get(name)
            if entry is None:
                why = "%s feed lists no %s set" % (self.WHO, name)
            elif kept is None or kept["issue"] != entry["issue"] or self._missing(kept):
                return self._take(name, entry), None
        except OSError as e:
            why = str(e)
        if kept is None:
            raise OSError(why)
        return kept, why

    # -- the base class's questions ---------------------------------------------------------------------------------
    def cells_for(self, band, box):
        """The current cells whose footprint reaches into the box, by name - nothing asked of the network or the feed where
        no known cell does."""
        out = []
        for name in self._reaching(box) if band == self.BAND else ():
            got, why = self._set(name)
            for c in got["cells"]:
                if _meet(c["bbox"], box):
                    out.append({"name": c["name"], "ed": c["ed"], "up": c["up"], "key": _key(c), "band": band, "title": None,
                                "bbox": c["bbox"], "bad": c.get("bad"), "stale": why, "set": name, "day": got["day"]})
        return sorted(out, key=lambda e: e["name"])

    def cell_path(self, entry):
        """(path, stale) as CellSource's: the cell from its set's copy, `stale` when that is not the current issue - or an
        older copy of the cell when this one does not read; OSError with neither."""
        want = os.path.join(self.cells_dir, entry["key"] + ".zip")
        if not entry.get("bad") and os.path.exists(want):
            return want, bool(entry.get("stale"))
        older = [k for k in self._kept(entry["name"]) if k[2] != want]
        if older:
            return older[0][2], True
        raise OSError(entry.get("bad") or "cell %s: its copy did not read" % entry["name"])

    def band_features(self, band, box, namer, only=None):
        """CellSource's answer - where no cell of this source reaches, with nothing asked of anyone (cells_for) and nothing said
        of the feed's age."""
        out, info = enc_cells.CellSource.band_features(self, band, box, namer, only)
        if not info["cells"]:
            info["catalog_stale"] = None
        return out, info

    def days(self, box):
        """The day of issue of each set read in the box, oldest first (the chart card's)."""
        return sorted({s["day"] for s in (self._kept_set(n) for n in self._reaching(box)) if s})

    # -- what a cell must be, and what is said of its depths -----------------------------------------------------------
    @staticmethod
    def _reader_tag():
        return reader_tag()

    def _check_cell(self, cell):
        """⚠ ONE HORIZONTAL DATUM AND ONE UNIT (S-57 3.1: HDAT 2, WGS 84; DUNI and HUNI 1, meters). Every Dutch and German
        cell says both (2026-12-14). One that did not would be drawn and judged beside the truth: refused."""
        p = cell.dspm
        if p.get("HDAT") != 2 or p.get("DUNI") != 1 or p.get("HUNI") != 1:
            raise s57.S57Error("its positions or units are not WGS 84 and meters (HDAT %s, DUNI %s, HUNI %s)"
                               % (p.get("HDAT"), p.get("DUNI"), p.get("HUNI")))

    def _mark_records(self, cell, recs):
        """`mean_level` on every record whose depths are below a level that is not a low water (the module header): the
        cell's own sounding datum, or an area of the chart that gives another (M_SDAT) and that the feature reaches."""
        own = cell.dspm.get("SDAT") not in LOW_WATER
        pockets = []
        if not own:
            for f in cell.features_out({"M_SDAT", "m_sdat"}):
                if _code(f["attrs"].get("VERDAT"), f["attrs"].get("verdat")) not in LOW_WATER and f["geometry"]:
                    for poly in _polys(f["geometry"]):
                        pockets.append((enc_cells._bbox({"coordinates": poly[0]}), poly))
        for r in recs:
            if r["a"].upper() in _DEPTH_CLASSES and (own or pockets and _touches(r["geometry"], pockets)):
                r["mean_level"] = True


_DEPTH_CLASSES = frozenset(("DEPARE", "DRGARE", "DEPCNT", "SOUNDG", "OBSTRN", "WRECKS", "UWTROC", "SWPARE", "FAIRWY", "GATCON",
                            "DRYDOC", "BERTHS"))


def _key(c):
    return "%s_ED%03d_UP%03d" % (c["name"], c["ed"], c["up"])


def _code(*vals):
    for v in vals:
        try:
            return int(v)
        except (TypeError, ValueError):
            continue
    return None


def _polys(g):
    return [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"] if g["type"] == "MultiPolygon" else []


def _inside(poly, p):
    return s57._in_ring(poly[0], p[0], p[1]) and not any(s57._in_ring(h, p[0], p[1]) for h in poly[1:])


def _touches(g, pockets):
    """Does the geometry reach into one of the pockets: a corner of either inside the other."""
    b = enc_cells._bbox(g)
    if b is None:
        return False
    pts = None
    for pb, poly in pockets:
        if not _meet(b, pb):
            continue
        if pts is None:
            pts = list(enc_cells._pts(g["coordinates"]))
        if any(pb[0] <= p[0] <= pb[2] and pb[1] <= p[1] <= pb[3] and _inside(poly, p) for p in pts):
            return True
        if any(_inside(mine, poly[0][0]) for mine in _polys(g)):
            return True
    return False


# ── THE NETHERLANDS ─────────────────────────────────────────────────────────────────────────────────────────────────
class DutchCells(SetCells):
    """Rijkswaterstaat's Inland ENCs: the Wadden Sea and Ems, the Scheldt estuaries, and the inland waterways. The feed is
    its download page's list, a JSON array of files - a name, a date and a number for the file - other files among them
    (a test set, closed editions, two harbors' own cells of 2016 and 2017, and the Port of Rotterdam's, whose terms are
    not stated: not read)."""
    BAND, KEY, COUNTRY = "enc_nl", "nl", "Netherlands"
    WHO = "the Netherlands'"
    PUBLISHER = "Rijkswaterstaat, the Netherlands' waterways agency"
    LICENSE = "CC0 1.0"
    CATALOG_FILE, CATALOG_MARK = "feed.json", "feed.mark"
    FEED_URL = "https://vaarweginformatie.nl/frp/api/webcontent/downloads?pageId=infra/enc"
    FILE_URL = "https://vaarweginformatie.nl/fdd/main/wicket/resource/org.apache.wicket.Application/downloadfileResource?fileId=%d"
    PRODUCERS = ("1R",)
    SETS = (("wadden", re.compile(r"^waddenzee met diepte\b", re.I)), ("zeeland", re.compile(r"^zeeland met diepte\b", re.I)),
            ("inland", re.compile(r"^nederland \(excl\b", re.I)))

    @staticmethod
    def _decode_catalog(data):
        d = json.loads(data.decode("utf-8"))
        if not isinstance(d, list):
            raise ValueError("it is not a list of files")
        return d

    @classmethod
    def _catalog_entries(cls, d):
        """(entries, n): the newest file of each set the feed names, and how many of them it names at all."""
        best, named = {}, set()
        for f in d:
            title = f.get("name") if isinstance(f, dict) else None
            for key, pat in cls.SETS:
                if not isinstance(title, str) or not pat.match(title.strip()):
                    continue
                named.add(key)
                fid, ms = f.get("fileId"), f.get("date")
                if isinstance(fid, bool) or not isinstance(fid, int) or fid <= 0 or not isinstance(ms, (int, float)):
                    continue
                if key not in best or ms > best[key][0]:
                    best[key] = (ms, {"name": key, "issue": str(fid), "url": cls.FILE_URL % fid,
                                      "day": time.strftime("%Y-%m-%d", time.gmtime(ms / 1000.0))})
        return [best[k][1] for k in sorted(best)], len(named)


# ── GERMANY ─────────────────────────────────────────────────────────────────────────────────────────────────────────
class GermanCells(SetCells):
    """The federal waterways and shipping administration's Inland ENCs, one set a waterway, on its ELWIS site. The feed is
    Atom: an entry a set, its link titled "WW<number>_<day of issue>_<from km>_<to km>" - the waterway's number is the
    set's name here, and the day its issue. The site's robots.txt asks for 30 s between requests: held (MIN_GAP_S).
    The Elbe's set carries two cells of the Czech administration's, whose own terms are not stated: left out (PRODUCERS)."""
    BAND, KEY, COUNTRY = "enc_de", "de", "Germany"
    WHO = "Germany's"
    PUBLISHER = "the German Federal Waterways and Shipping Administration (ELWIS)"
    LICENSE = "GeoNutzV"
    CATALOG_FILE, CATALOG_MARK = "feed.xml", "feed.mark"
    FEED_URL = "https://www.elwis.de/DE/dynamisch/IENC/enc-dateien/ienc_feed.xml"
    FILE_ROOT = "https://www.elwis.de/DE/dynamisch/IENC/File:"
    PRODUCERS = ("1W", "DE")
    MIN_GAP_S = 30.0
    _TITLE = re.compile(r"^(WW\d{1,4})_(\d{4}-\d{2}-\d{2})_\d+_\d+$")
    _ATOM = "{http://www.w3.org/2005/Atom}"

    @classmethod
    def _decode_catalog(cls, data):
        """The feed's root element, or ValueError; a document type is refused, as RiverCells refuses one."""
        if b"<!DOCTYPE" in data or b"<!ENTITY" in data:
            raise ValueError("it declares a document type")
        try:
            root = ET.fromstring(data)
        except ET.ParseError as e:
            raise ValueError("it is not XML (%s)" % e)
        if root.tag != cls._ATOM + "feed":
            raise ValueError("it is a %s, not a feed" % root.tag[:40])
        return root

    @classmethod
    def _catalog_entries(cls, root):
        out, n = {}, 0
        for e in root.findall(cls._ATOM + "entry") if root is not None else ():
            n += 1
            link = e.find(cls._ATOM + "link")
            m = cls._TITLE.match((link.get("title") or "").strip()) if link is not None else None
            href = (link.get("href") or "") if link is not None else ""
            if not m or not href.startswith(cls.FILE_ROOT + m.group(0)):      # its own file, on its own host
                continue
            if m.group(1) not in out or m.group(2) > out[m.group(1)]["issue"]:
                out[m.group(1)] = {"name": m.group(1), "issue": m.group(2), "day": m.group(2),
                                   "url": urllib.parse.quote(href, safe=":/%")}
        return [out[k] for k in sorted(out)], n


# in the order they are read: where the Dutch and German charts overlap, the Dutch; then Norway's depth data (norway_depths.py)
SOURCES = (DutchCells, GermanCells, norway_depths.NorwegianDepths)
BANDS = tuple(c.BAND for c in SOURCES)
BY_BAND = {c.BAND: c for c in SOURCES}
