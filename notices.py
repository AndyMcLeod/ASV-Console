"""notices.py - THE COAST GUARD'S LOCAL NOTICE TO MARINERS, read for the Alert card's NOTICES TO MARINERS list.

Andy, 2026-12-02: "In the Alert card add a subsection for relevant Notice to Mariners warnings based on location and time
of survey." Asked, he chose: a notice within 10 nm (he first answered 50 nm, then "ok, 10 nm"), of the surveys AND the
transits. Then: "During the transit and the survey, the ASV may reach into an area of a new Notice. Make sure that is
available" - and: "In the Alert Card create a short summary of the Notice and then an HTML link to the source."

THE SOURCE: NAVCEN (the Coast Guard Navigation Center) publishes the Local Notice to Mariners of every district as the
data behind its MSI map (navcen.uscg.gov/msi): an index, fileIndexNew.json, naming each layer and how many files it is in
(<layer><n>.geojson, n = 1..counter), and the files - one feature per notice, its geometry a point, a line or an area,
its properties a title, a type, the waterway, the district (ATU), a start and an end (epoch ms), the text, and for an aid
its Light List number and status. Measured 2026-12-02: every layer is rewritten every 15 minutes whether or not a notice
changed (its Last-Modified and the index's timestamps move together), the files are served uncompressed, ~9 MB in all,
and they answer a plain client. NGA's broadcast warnings (msi.nga.mil) did not resolve from here, so they are not read.

WHAT IS READ: every layer the index names that CATEGORY names - so not two kinds: `buoys_` (the Light List's buoys, not
a notice) and the corrections (`...Cor_`: an aid's discrepancy or temporary change reported CORRECTED - it is back as
charted, so it is no warning). Each feature becomes one compact notice (`normalize`) with a SHORT SUMMARY built here (`summarize`) and a LINK
to its source: the district's Local Notice to Mariners page on navcen.uscg.gov (`source_link`) - NAVCEN gives no address
for a single notice, and that page is where the week's notices are published.

WHEN: the page asks /api/notices for a box, and says how old a read it will take (`fresh_s`: 15 minutes while a run is
under way, an hour otherwise - see asv.html NTM_FRESH_*). An older read is answered at once and a new one started BEHIND
the answer, in its own thread, one at a time; nothing is downloaded while no page asks. A read that fails is tried again
after 1, 2, 4 and then every 8 minutes (FAIL_BACKOFF_S), its cause said; the last good read is served meanwhile, said by
its age. A FILE that fails keeps that file's notices from the last read that had it, and the answer says so (`partial`).

NEW: the console keeps, per notice, when IT FIRST SAW it (`first_seen`), in its cache (notices.json, in the state
folder). The FIRST read a console ever makes sees everything at once and calls nothing new (`first_seen` null, and
`baseline_t` says when that was); after it, a notice that appears is new from the read it appeared in. The page marks a
notice NEW for a day from then - or from NAVCEN's own creation date (`created`, measured 2026-12-02 a real date per
notice: years apart, a handful within the day) - and says it the moment one enters the list while a run is under way.

Nothing here can take the console down: every failure is a field of the answer.
"""
import json
import math
import os
import re
import ssl
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

SOURCE_DEFAULT = "https://navcen.uscg.gov/sites/default/files/msi/"
INDEX_NAME = "fileIndexNew.json"
MAP_LINK = "https://navcen.uscg.gov/msi"
TIMEOUT_S = 40.0                    # one file; the largest (~0.9 MB) took 1-3 s on 2026-12-02
PARALLEL = 4
FAIL_BACKOFF_S = (60, 120, 240, 480)   # a failed read is tried again after these; then every 480 s
TEXT_MAX = 1500                     # a notice's full text, as kept (the longest measured ran to ~6000)
SUMMARY_MAX = 200
FRESH_MIN_S = 60                    # the shortest re-read a caller can ask for
USER_AGENT = "ASV-Console/1.0 (notices)"
MAX_FILE_BYTES = 16 * 1024 * 1024  # one file, at most (the largest measured ~0.9 MB): a runaway answer is refused

# THE LAYERS, by their index key with the file number and the geometry suffix taken off: the words the card shows.
CATEGORY = {
    "hazNav": "Hazard to navigation",
    "safeZone": "Safety zone",
    "navalAct": "Naval activity",
    "autoVessel": "Autonomous vessel operations",
    "marCon": "Marine construction",
    "marEvent": "Marine event",
    "msib": "Marine safety bulletin",
    "spaceOps": "Space operations",
    "tessAdv": "Protected species advisory",
    "misc": "Notice",
    "bridge": "Bridge",
    "change": "Aid change",
    "changeAdvNot": "Aid change, advance notice",
    "changeProp": "Aid change, proposed",
    "discFedAid": "Aid discrepancy",
    "discPriAid": "Private aid discrepancy",
    "tmpChange": "Aid temporary change",
}
# The Light List's discrepancy and temporary-change words, spelled out (a word not here is shown as it is).
STATUS_WORDS = {
    "LT EXT": "light extinguished", "LT IMCH": "light improper characteristic", "REDUCED INT": "light reduced intensity",
    "NIGHT LT BURNING DAY": "light burning by day",
    "STRUCT DEST": "structure destroyed", "STRUCT DMGD": "structure damaged", "STRUCT MISSING": "structure missing",
    "MISSING": "missing", "OFF STATION": "off station", "OFF STA": "off station", "ADRIFT": "adrift",
    "SINKING": "sinking", "LEANING": "leaning", "BUOY DMGD": "buoy damaged",
    "DAYMK MISSING": "daymark missing", "DAYMK DMGD": "daymark damaged", "DAYMK IMCH": "daymark improper",
    "DBD DEST": "dayboard destroyed", "DBD DMGD": "dayboard damaged", "TMK MISSING": "topmark missing",
    "SS INOP": "sound signal inoperative", "SS IMCH": "sound signal improper", "AIS INOP": "AIS inoperative",
    "AIS IMCH": "AIS improper", "RAC INOP": "racon inoperative", "RBN IMCH": "radiobeacon improper",
    "HAZ NAV": "hazard to navigation", "MSLD SIG": "misleading signal", "VEGETATION": "obscured by vegetation",
    "TRLB": "temporarily replaced by a lighted buoy", "TRUB": "temporarily replaced by an unlighted buoy",
    "TRLT": "temporarily replaced by a light", "TRDBN": "temporarily replaced by a daybeacon",
    "TRSAIS": "temporarily replaced by a synthetic AIS aid",
    "OTHER DISC AIDS IN AREA": "other aids in the area discrepant",
}
# A district's Local Notice to Mariners page (its week's notices; the source a notice links to). District 8 publishes
# two, the Western Rivers' and the Gulf's, told apart by the SECTOR in the notice's waterway record (MRN): the Western
# Rivers are the Upper and Lower Mississippi River and Ohio Valley sectors. NOT by a river in its name: measured
# 2026-12-02, all 1,513 District 8 notices in the data were of the four Gulf sectors (New Orleans, Houston-Galveston,
# Mobile, Corpus Christi) - the Atchafalaya, the Apalachicola and the Tombigbee among them - and they are the Gulf's.
_D8_RIVERS = re.compile(r":dis8:sec(uppmis|lowmis|ohi)")
DISTRICT_PAGE = "https://navcen.uscg.gov/local-notices-to-mariners?district=%d+0&subdistrict=%s"
DISTRICTS = (1, 5, 7, 8, 9, 11, 13, 14, 17)

_COORD_LINE = re.compile(r"^\s*[-+]?\d{1,3}[-.°\s]\S*\s*[NSEW]?\s*[/,]?\s*[-+]?\d{1,3}[-.°\s]\S*\s*[NSEW]?\s*$"
                         r"|^\s*\d{1,3}(\.\d+)?\s*°?\s*[NS]\s*/\s*\d{1,3}(\.\d+)?\s*°?\s*[EW]\s*$"
                         r"|^\s*[-+]?\d{1,3}\.\d+\s*/\s*[-+]?\d{1,3}\.\d+\s*$")
_FROM_TO = re.compile(r"^\s*From:\s*\S+\s+To:\s*\S+\s*$", re.I)
_CAPS_LEAD = re.compile(r"^[^a-z]{12,}?[.:]\s+(?=[A-Z][a-z])")   # a heading in capitals the narrative runs on from
_NAME_LINE = re.compile(r"^Bridge Name\s*:\s*(\S.*)$", re.I)
_SENTENCE_END = re.compile(r"(?<=[a-z0-9\)\]][.!?])\s+(?=[A-Z(])")


def layer_key(name):
    """'hazNavPoly_1' or 'hazNavPoly_' -> 'hazNav': the index key with its file number and geometry suffix taken off."""
    k = re.sub(r"_\d*$", "", name)
    return re.sub(r"(Poly|Line|Point)$", "", k)


def layer_files(index):
    """The files to read for an index ({key: {counter, timestamp}}): every layer's 1..counter that this module can name
    (CATEGORY) - which leaves out the buoys and the corrections, whose keys ('buoys', 'discFedAidCor', ...) it does not
    name, and any layer NAVCEN adds tomorrow until it is named here."""
    out = []
    for key, v in sorted((index or {}).items()):
        if not isinstance(v, dict) or layer_key(key) not in CATEGORY:
            continue
        try:
            n = int(v.get("counter") or 0)
        except (TypeError, ValueError):
            continue
        out.extend("%s%d" % (key, i) for i in range(1, max(0, min(n, 50)) + 1))
    return out


def _null(v):
    return v is None or (isinstance(v, str) and v.strip() in ("", "None", "null"))


def _epoch_s(v):
    """NAVCEN's epoch milliseconds (a string) -> epoch seconds, or None."""
    if _null(v):
        return None
    try:
        t = float(v) / 1000.0
    except (TypeError, ValueError):
        return None
    return t if math.isfinite(t) and t > 0 else None


def status_words(code):
    """'STRUCT DEST/TRLB' -> 'structure destroyed, temporarily replaced by a lighted buoy'."""
    if _null(code):
        return ""
    parts = [p.strip() for p in str(code).split("/") if p.strip()]
    return ", ".join(STATUS_WORDS.get(p.upper(), p.lower() if p.isupper() else p) for p in parts)


def _clean_text(desc):
    t = str(desc or "").replace("\r", "")
    t = t.replace("&amp;amp;", "&").replace("&amp;", "&").replace("&#039;", "'").replace("&quot;", '"')
    return t


def _shouty(ln):
    """A line set mostly in capitals - a heading, not the narrative."""
    letters = [c for c in ln if c.isalpha()]
    return len(letters) >= 12 and sum(c.isupper() for c in letters) > 0.6 * len(letters)


def summarize(desc, head=None):
    """A notice's narrative, short: the category path, the From/To line, the 'Location:' word and its coordinate lines
    taken off (the card says the dates and the distance itself), then the first sentence - or two, when the first is
    short - cut at SUMMARY_MAX. `head` (the category path, e.g. 'General/Hazards To Navigation/Obstructions') is taken
    off the front if the text opens with it. A bridge's 'Bridge Name:' line leads the summary as its name ("Triboro
    Bridge: Structural Rehabilitation ..."), and a heading in capitals ("MASSACHUSETTS - HAVERHILL - MERRIMACK RIVER -")
    is left out when plainer text follows it (measured 2026-12-02: District 1's bridge notices open with both)."""
    lines = [ln.strip() for ln in _clean_text(desc).split("\n")]
    keep, name = [], None
    for ln in lines:
        if not ln or _FROM_TO.match(ln) or _COORD_LINE.match(ln):
            continue
        if ln.lower().rstrip(":") == "location":
            continue
        if head and ln == head:
            continue
        if re.match(r"^[A-Za-z /()&,-]+(/[A-Za-z /()&,-]+){1,4}$", ln) and not keep:
            continue                                   # the category path the text opens with
        m = _NAME_LINE.match(ln)
        if m and name is None:
            name = m.group(1).strip()
            continue
        keep.append(ln)
    if any(not _shouty(ln) for ln in keep):
        keep = [ln for ln in keep if not _shouty(ln)]
    text = re.sub(r"\s+", " ", " ".join(keep)).strip()
    if not text:
        return name or ""
    m = _CAPS_LEAD.match(text)                          # "NEW HAMPSHIRE - PISCATAQUA RIVER APPROACH - ... DEPLOYMENT. The"
    if m and _shouty(m.group(0)):
        text = text[m.end():]
    parts = _SENTENCE_END.split(text)
    out = parts[0]
    if len(out) < 60 and len(parts) > 1:
        out = out + " " + parts[1]
    if name and name.lower() not in out.lower():
        out = name + ": " + out
    return _cut(out)


def _cut(out):
    if len(out) <= SUMMARY_MAX:
        return out
    cut = out[:SUMMARY_MAX - 1]
    return (cut[:cut.rfind(" ")] if " " in cut[40:] else cut).rstrip(" ,;:") + "…"


def change_summary(name, llnr, text):
    """An aid change's notice, short - the aid, its Light List number and the action, from the 'Action:' line on:
    'Wareham River Buoy 22 (LLNR 17280): relocate to: 41-44-57.664N / 070-42-14.903W.' (an action in capitals set in
    lower case; its coordinates are kept as they are). None when the text names no action."""
    m = re.search(r"^\s*Action:\s*(.*)\Z", text or "", re.S | re.M)
    if not m:
        return None
    acts = []
    for ln in (x.strip() for x in m.group(1).split("\n")):
        if not ln:
            continue
        if ln.isupper():
            ln = re.sub(r"\b[A-Z]{2,}\b", lambda w: w.group(0).lower(), ln)
        acts.append(ln.rstrip(". "))
    if not acts:
        return None
    if not name:
        nm = re.search(r"^\s*Aid Name:\s*(\S.*)$", text, re.M)
        name = nm.group(1).strip() if nm else "An aid"
    return _cut(name + (" (LLNR " + llnr + ")" if llnr else "") + ": " + "; ".join(acts) + ".")


def source_link(atu, mrn=""):
    """The district's Local Notice to Mariners page, or the MSI map when the district is not one NAVCEN pages."""
    try:
        d = int(str(atu).strip())
    except (TypeError, ValueError):
        return MAP_LINK
    if d not in DISTRICTS:
        return MAP_LINK
    sub = "n"
    if d == 8:
        sub = "r" if _D8_RIVERS.search(str(mrn or "").lower()) else "g"
    return DISTRICT_PAGE % (d, sub)


def _geom(g):
    """GeoJSON geometry -> {"t": "pt"|"ln"|"pg", "parts": [[[lon, lat], ...], ...]} (rounded to 1e-5 deg, ~1 m), or
    None. A polygon keeps its outer ring; a multi-polygon each outer ring; a multi-line each line."""
    if not isinstance(g, dict):
        return None
    t, c = g.get("type"), g.get("coordinates")

    def ring(r):
        out = []
        for p in r or []:
            try:
                lon, lat = float(p[0]), float(p[1])
            except (TypeError, ValueError, IndexError):
                continue
            if math.isfinite(lon) and math.isfinite(lat) and -180 <= lon <= 180 and -90 <= lat <= 90:
                out.append([round(lon, 5), round(lat, 5)])
        return out
    try:
        if t == "Point":
            parts, kind = [ring([c])], "pt"
        elif t == "MultiPoint":
            parts, kind = [ring(c)], "pt"
        elif t == "LineString":
            parts, kind = [ring(c)], "ln"
        elif t == "MultiLineString":
            parts, kind = [ring(x) for x in c], "ln"
        elif t == "Polygon":
            parts, kind = [ring(c[0])], "pg"
        elif t == "MultiPolygon":
            parts, kind = [ring(p[0]) for p in c], "pg"
        else:
            return None
    except (TypeError, IndexError):
        return None
    parts = [p for p in parts if p]
    return {"t": kind, "parts": parts} if parts else None


def _bbox(geom):
    xs = [p[0] for part in geom["parts"] for p in part]
    ys = [p[1] for part in geom["parts"] for p in part]
    return [min(xs), min(ys), max(xs), max(ys)]


def normalize(layer, feature):
    """One NAVCEN feature -> one notice, or None (no geometry, or a layer not named here). `layer` is the file name
    without its extension ('hazNavPoly_1')."""
    key = layer_key(layer)
    cat = CATEGORY.get(key)
    if not cat or not isinstance(feature, dict):
        return None
    p = feature.get("properties") or {}
    geom = _geom(feature.get("geometry"))
    if geom is None:
        return None
    uid = next((str(p[k]) for k in ("MSI_UID", "LNM_UID", "ESRI_OID") if not _null(p.get(k))), None)
    if uid is None:
        return None
    aid = key.startswith(("disc", "tmpChange"))
    waterway = "" if _null(p.get("WATERWAY_NAME")) else str(p["WATERWAY_NAME"]).strip()
    llnr = next((str(p[k]).strip() for k in ("LLNR", "PRIMARY_LIGHT_LIST_NUMBER") if not _null(p.get(k))), "")
    if aid:
        name = "" if _null(p.get("NAME")) else str(p["NAME"]).strip()
        status = status_words(p.get("DISCREP_STATUS") if key.startswith("disc") else p.get("TC_STATUS"))
        kind = status or "status unreported"
        title = name or waterway
        summary = (name or "An aid") + (" (LLNR " + llnr + ")" if llnr else "") + ": " + kind + "."
        text = summary + (" Waterway: " + waterway + "." if waterway else "")
    else:
        kind = next((str(p[k]).strip() for k in ("TYPE", "SUB_CATEGORY") if not _null(p.get(k))), "")
        title = waterway
        head = "/".join(str(p[k]) for k in ("MSI_GROUP", "SUB_CATEGORY", "TYPE") if not _null(p.get(k)))
        text = _clean_text(p.get("DESCRIPTION")).strip()
        # an aid change (change, changeAdvNot, changeProp): the aid and the action, from its own fields and text
        aid_name = "" if _null(p.get("AID_NAME")) else str(p["AID_NAME"]).strip()
        summary = ((change_summary(aid_name, llnr, text) if key.startswith("change") else None)
                   or summarize(text, head) or (kind + (" - " + waterway if waterway else "")))
        if len(text) > TEXT_MAX:
            text = text[:TEXT_MAX - 1].rstrip() + "…"
    try:
        atu = int(str(p.get("ATU")).strip())
    except (TypeError, ValueError):
        atu = None
    bnm = "" if _null(p.get("BNM_NUM")) else str(p["BNM_NUM"]).strip()
    return {"id": key + ":" + uid, "layer": key, "cat": cat, "kind": kind, "title": title, "waterway": waterway,
            "district": atu, "begin": _epoch_s(p.get("BEGIN_DATE")), "end": _epoch_s(p.get("END_DATE")),
            "created": _epoch_s(p.get("CREATE_DATE")), "modified": _epoch_s(p.get("MODIFIED_DATE")),
            "llnr": llnr, "bnm": bnm, "summary": summary, "text": text,
            "link": source_link(p.get("ATU"), p.get("MRN")), "geom": geom, "bbox": _bbox(geom)}


def _write_json(path, obj):
    """Whole or not at all: a temp of this process and thread (the name asv_console._LEFTOVER_RE sweeps), replaced."""
    tmp = "%s.%d.%d.tmp" % (path, os.getpid(), threading.get_ident())
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(obj, fh)
    for i in range(20):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if i == 19:
                try:
                    os.remove(tmp)
                except OSError:
                    pass
                raise
            time.sleep(0.05)


_tls_ctx = None
_tls_lock = threading.Lock()


def _tls():
    """The module's one TLS context (tests/enc_acquire.py 10d: every urlopen of the console's shares one)."""
    global _tls_ctx
    with _tls_lock:
        if _tls_ctx is None:
            _tls_ctx = ssl.create_default_context()
        return _tls_ctx


def _fetch(url, timeout=TIMEOUT_S, limit=MAX_FILE_BYTES):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout, context=_tls()) as r:
        body = r.read(limit + 1)
    if len(body) > limit:
        raise ValueError("over %d bytes" % limit)
    return body


def _why(e):
    """A failure in a few words, for the card."""
    s = getattr(e, "reason", None) or e
    return (type(e).__name__ + ": " + str(s))[:200]


class Notices:
    """The console's copy of the Local Notice to Mariners: read from `source` (a URL ending in '/', or "off"), kept in
    `cache_path`. Thread-safe: query() is called from the HTTP threads, the read runs in its own."""

    def __init__(self, source=SOURCE_DEFAULT, cache_path=None, fetch=None, clock=time.time):
        self.source = source if source == "off" or str(source).endswith("/") else str(source) + "/"
        self.cache_path = cache_path
        self._fetch = fetch or _fetch
        self._clock = clock
        self._lock = threading.Lock()
        self._files = {}             # file name -> [notice, ...] from the last read that had that file
        self._first_seen = {}        # notice id -> epoch s this console first saw it (None: in the baseline read)
        self.fetched_t = None        # the last read that got the index
        self.baseline_t = None       # this console's first read
        self.error = None            # the last read's failure, in words (None when it was whole)
        self.partial = []            # files the last read could not get
        self._reading = False
        self._fails = 0
        self._next_try = 0.0
        if self.source != "off":                    # off reads nothing and serves nothing, not an old cache
            self._load()

    # -- the cache ------------------------------------------------------------------------------------------------
    def _load(self):
        if not self.cache_path:
            return
        try:
            with open(self.cache_path, encoding="utf-8") as fh:
                d = json.load(fh)
        except (OSError, ValueError):
            return
        if not isinstance(d, dict) or d.get("v") != 1:
            return
        self._files = {k: v for k, v in (d.get("files") or {}).items() if isinstance(v, list)}
        self._first_seen = {k: v for k, v in (d.get("first_seen") or {}).items()}
        self.fetched_t = d.get("fetched_t")
        self.baseline_t = d.get("baseline_t")

    def _save(self):
        if not self.cache_path:
            return
        try:
            os.makedirs(os.path.dirname(os.path.abspath(self.cache_path)), exist_ok=True)
            _write_json(self.cache_path, {"v": 1, "fetched_t": self.fetched_t, "baseline_t": self.baseline_t,
                                          "files": self._files, "first_seen": self._first_seen})
        except OSError as e:
            self.error = (self.error + "; " if self.error else "") + "the cache was not written (" + _why(e) + ")"

    # -- the read ---------------------------------------------------------------------------------------------------
    def read(self):
        """One whole read, here and now (the background thread calls it; a test may too). True when the index was got."""
        now = self._clock()
        try:
            index = json.loads(self._fetch(self.source + INDEX_NAME))
            names = layer_files(index)
            if not names:
                raise ValueError("the index names no notice layer")
        except Exception as e:                       # noqa: BLE001 - every failure is said, none raised
            with self._lock:
                self.error = "the index was not read: " + _why(e)
                self._failed(now)
            return False
        got, missed = {}, []

        def one(name):
            try:
                g = json.loads(self._fetch(self.source + name + ".geojson").decode("utf-8-sig"))
                feats = g.get("features") if isinstance(g, dict) else None
                if not isinstance(feats, list):
                    raise ValueError("no features")
                return name, [n for n in (normalize(name, f) for f in feats) if n], None
            except Exception as e:                   # noqa: BLE001
                return name, None, _why(e)

        with ThreadPoolExecutor(max_workers=PARALLEL) as ex:
            for name, items, err in ex.map(one, names):
                if items is None:
                    missed.append(name + " (" + err + ")")
                else:
                    got[name] = items
        with self._lock:
            first = self.baseline_t is None
            files = {n: v for n, v in self._files.items() if n in names}   # a file the index dropped is gone
            files.update(got)
            ids = set()
            for items in files.values():
                for it in items:
                    ids.add(it["id"])
                    if it["id"] not in self._first_seen:
                        self._first_seen[it["id"]] = None if first else now
            self._first_seen = {k: v for k, v in self._first_seen.items() if k in ids}
            self._files = files
            self.fetched_t = now
            if first:
                self.baseline_t = now
            self.partial = missed
            self.error = ("%d of %d files not read: %s" % (len(missed), len(names), "; ".join(missed[:3]))) if missed else None
            if missed and not got:
                self._failed(now)
            else:
                self._fails, self._next_try = 0, 0.0
            self._save()
        return True

    def _failed(self, now):
        self._fails += 1
        self._next_try = now + FAIL_BACKOFF_S[min(self._fails, len(FAIL_BACKOFF_S)) - 1]

    def _run_read(self):
        try:
            self.read()
        finally:
            with self._lock:
                self._reading = False

    def maybe_read(self, fresh_s, force=False):
        """Start a read behind the answer when the last is older than `fresh_s` (or `force`), none is running, and a
        failure's wait is over. True when one was started."""
        if self.source == "off":
            return False
        now = self._clock()
        with self._lock:
            if self._reading or now < self._next_try:
                return False
            age = None if self.fetched_t is None else now - self.fetched_t
            if not force and age is not None and age < max(FRESH_MIN_S, fresh_s):
                return False
            self._reading = True
        threading.Thread(target=self._run_read, name="notices-read", daemon=True).start()
        return True

    # -- the answer -------------------------------------------------------------------------------------------------
    def query(self, bbox, fresh_s=3600, force=False):
        """The notices whose box meets `bbox` [W, S, E, N], each with its `first_seen`, and how the read stands."""
        started = self.maybe_read(fresh_s, force)
        W, S, E, N = bbox
        now = self._clock()
        with self._lock:
            items = []
            for name in sorted(self._files):
                for it in self._files[name]:
                    b = it["bbox"]
                    if b[2] < W or b[0] > E or b[3] < S or b[1] > N:
                        continue
                    d = dict(it)
                    d["first_seen"] = self._first_seen.get(it["id"])
                    items.append(d)
            # a notice published in two files (a split layer's seam) is listed once
            seen, uniq = set(), []
            for it in items:
                if it["id"] in seen:
                    continue
                seen.add(it["id"])
                uniq.append(it)
            return {"source": "off" if self.source == "off" else "navcen", "map": MAP_LINK,
                    "fetched_t": self.fetched_t, "age_s": None if self.fetched_t is None else max(0.0, now - self.fetched_t),
                    "baseline_t": self.baseline_t, "reading": self._reading or started, "error": self.error,
                    "partial": len(self.partial), "next_try_t": self._next_try or None,
                    "now_t": now, "items": uniq}
