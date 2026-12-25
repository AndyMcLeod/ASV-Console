#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""tests/tile_route.py - a chart tile for the page while NOAA is slow: never held for as long as NOAA takes, and one
slow tile never refuses the others.

The operator, 2026-12-24: "On zoom levels 15 and greater ENC tiles are not completely populating the chart view."
NOAA draws a tile when it is asked, and that day one tile took 8 to 30 s and more. A read that ran out of time marked
NOAA down, so every other tile not in the cache was refused for the next minute. The page's half of the fault is
tests/map_tiles.js.

DRIVEN: asv_console.py's own _tile_from_noaa, fetch_tile, tile_for_page, its reader threads and Handler._serve_tile,
in this process. NOAA is this suite's own urlopen: each tile's answer is set before it is asked for, and a tile can be
held at a gate until the check lets it go. Nothing here reaches the network or the app's own chart cache.

  1-1c  a tile NOAA is slow with is not NOAA down; a failure to reach it still is; the prefetch's read as it was
  2-2b  a cached tile at once; a tile NOAA sends, served and kept
  3-3e  a tile NOAA is slow with: the request answered "reading" after the wait, one read for any number of requests,
        a later request waiting less, the tile there when the read lands
  4-4d  a tile NOAA did not send in time: "slow", not asked again for the hold, asked again after it, the others
        still asked for
  5-5b  NOAA out of reach: "down" at once, nothing queued; a tile waiting its turn when NOAA goes down is not asked
  6-6b  the newest tile asked for is read first; too many waiting is "busy", none started
  7-7b  a copy on disk cut short: served as it is while NOAA is down or slow, never while it is being read, and
        replaced by the whole tile
  8-8b  the route: 200 with the tile, 503 for a tile still to come, 404 for none
  9     the waits, bounded
  10    nothing here wrote to the app's own chart cache

  python tests/tile_route.py   # exit 0 = pass
"""
import io
import json
import os
import shutil
import socket
import sys
import tempfile
import threading
import time
import urllib.error


def _crash_report(_t, _e, _tb):
    import traceback
    print("  FAIL 0. the suite itself CRASHED before finishing - %s: %s" % (_t.__name__, _e))
    print("".join(traceback.format_exception(_t, _e, _tb))[-800:])
    print("\n1 CHECK(S) FAILED (crashed before finishing)")


sys.excepthook = _crash_report

APP = os.environ.get("ASV_APP") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, APP)
import asv_console as A                                       # noqa: E402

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


PNG = b"\x89PNG\r\n\x1a\n" + b"t" * 64 + b"\x00\x00\x00\x00IEND\xaeB`\x82"     # a PNG read to its end
CUT = PNG[:30]                                                                  # ... and one cut short


class _Resp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class Noaa:
    """NOAA, for these checks. `answers` gives a tile's answer (the PNG without one): bytes, or an Exception to raise.
    A tile with a gate is held there until the gate is set. `asked` is every tile asked for, in order, and `timeouts`
    the time each read was given."""

    def __init__(self):
        self.lock = threading.Lock()
        self.asked, self.timeouts = [], []
        self.answers, self.gates = {}, {}

    def urlopen(self, req, timeout=None, **_k):
        key = tuple(int(v) for v in req.full_url.rsplit("/", 3)[1:])
        with self.lock:
            self.asked.append(key)
            self.timeouts.append(timeout)
        gate = self.gates.get(key)
        if gate is not None:
            gate.wait(60)
        a = self.answers.get(key, PNG)
        if isinstance(a, Exception):
            raise a
        return _Resp(a)

    def count(self, key):
        with self.lock:
            return self.asked.count(key)


WAITS = []                                # every wait a request made on a read, as it asked for it


class _RecEvent(threading.Event):
    def wait(self, timeout=None):
        WAITS.append(timeout)
        return super().wait(timeout)


class _Read(A._TileRead):
    """The console's own record of a read, its event one that notes each wait asked of it."""

    def __init__(self):
        super().__init__()
        self.done = _RecEvent()


def until(cond, limit_s=30.0):
    """Wait for `cond` to hold: a check asks about a thing once it has happened, not after a guessed sleep."""
    end = time.monotonic() + limit_s
    while time.monotonic() < end:
        if cond():
            return True
        time.sleep(0.01)
    return bool(cond())


def idle():
    """Every read begun has ended."""
    return until(lambda: not A._tile_reads)


def keep(z, x, y, data):
    p = A.tile_cache_path(z, x, y)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "wb") as f:
        f.write(data)


def kept(z, x, y):
    try:
        with open(A.tile_cache_path(z, x, y), "rb") as f:
            return f.read()
    except OSError:
        return None


WAS = dict(CHART_DIR=A.CHART_DIR, urlopen=A.urllib.request.urlopen, url=A.enc_tile_url, read=A._TileRead,
           wait=A.TILE_WAIT_S, rewait=A.TILE_REWAIT_S, cap=A.TILE_READS_MAX, down=A._noaa_down_until)
SHIPPED = (A.TILE_WAIT_S, A.TILE_REWAIT_S, A.TILE_NOAA_TIMEOUT_S, A.TILE_READERS, A.TILE_SLOW_HOLD_S)
APP_TILES = os.path.join(APP, "charts")
app_before = set(os.listdir(APP_TILES)) if os.path.isdir(APP_TILES) else set()
TILES = tempfile.mkdtemp(prefix="asv_tile_route_")
N = Noaa()
A.CHART_DIR = TILES
A.urllib.request.urlopen = N.urlopen
A.enc_tile_url = lambda z, x, y: "http://noaa.test/%d/%d/%d" % (z, x, y)
A._TileRead = _Read
A.TILE_WAIT_S, A.TILE_REWAIT_S = 0.2, 0.05          # the waits' lengths are 9's; what is waited on is what is asked here
A._noaa_down_until = 0.0
Z = 15
print("A chart tile for the page while NOAA is slow:")

try:
    # ── 1. slow is not down ──────────────────────────────────────────────────────────────────────────────────────────
    N.answers[(Z, 1, 1)] = socket.timeout("The read operation timed out")
    r1 = A._tile_from_noaa(Z, 1, 1, 7.0)
    down1 = A._noaa_down_until
    f1 = A.fetch_tile(Z, 1, 1)                       # the prefetch's read of the same tile: asked again, slow again
    f2 = A.fetch_tile(Z, 1, 2)                       # ... and the next tile is still asked for, and comes
    check("1. A TILE NOAA IS SLOW WITH IS NOT NOAA DOWN: a read that ran out of time waiting for the answer is 'slow', "
          "NOAA is not held off, and the next tile is still asked for and served",
          lambda: r1 == (None, "slow") and down1 == 0.0 and A._noaa_down_until == 0.0 and f1 is None and f2 == PNG
          and N.asked == [(Z, 1, 1), (Z, 1, 1), (Z, 1, 2)],
          lambda: "read %r, down %s, then %s, asked %s" % (r1, down1, f2 == PNG, N.asked))
    check("1b the read is given the time it was handed, and the prefetch's own is 12 s as it was",
          lambda: N.timeouts == [7.0, 12.0, 12.0], lambda: "timeouts %s" % N.timeouts)
    N.answers[(Z, 1, 3)] = urllib.error.URLError("no route to host")
    r3 = A._tile_from_noaa(Z, 1, 3, 7.0)
    down3 = A._noaa_down_until
    n3 = len(N.asked)
    f4 = A.fetch_tile(Z, 1, 4)
    check("1c A FAILURE TO REACH NOAA IS STILL NOAA DOWN: 'down', no tile asked of it for the next 60 s, and the next "
          "tile answered None without asking",
          lambda: r3 == (None, "down") and 55.0 < down3 - time.monotonic() <= 60.0 and f4 is None and len(N.asked) == n3,
          lambda: "read %r, down for %.1f s, next %r, asked %d more" % (r3, down3 - time.monotonic(), f4, len(N.asked) - n3))
    A._noaa_down_until = 0.0

    # ── 2. the cache, and a tile NOAA sends ───────────────────────────────────────────────────────────────────────────
    keep(Z, 2, 1, PNG)
    n0, w0 = len(N.asked), len(WAITS)
    p1 = A.tile_for_page(Z, 2, 1)
    check("2. A CACHED TILE is served at once: NOAA not asked, nothing waited on, no read begun",
          lambda: p1 == (PNG, "") and len(N.asked) == n0 and len(WAITS) == w0 and not A._tile_reads,
          lambda: "answer %s, asked %d more, waits %d more" % (p1[1] or "tile", len(N.asked) - n0, len(WAITS) - w0))
    p2 = A.tile_for_page(Z, 2, 2)
    idle()
    check("2b A TILE NOAA SENDS in time is served, kept in the cache it was given, and read with the page's own time "
          "limit - longer than a slow tile takes, because nothing is held waiting for it",
          lambda: p2 == (PNG, "") and kept(Z, 2, 2) == PNG and N.asked[-1] == (Z, 2, 2)
          and N.timeouts[-1] == A.TILE_NOAA_TIMEOUT_S and A.tile_cache_path(Z, 2, 2).startswith(TILES),
          lambda: "answer %s, kept %s, timeout %s" % (p2[1] or "tile", kept(Z, 2, 2) == PNG, N.timeouts[-1]))

    # ── 3. a tile NOAA is slow with ───────────────────────────────────────────────────────────────────────────────────
    gate = N.gates[(Z, 3, 1)] = threading.Event()
    w0 = len(WAITS)
    t0 = time.monotonic()
    s1 = A.tile_for_page(Z, 3, 1)
    took1 = time.monotonic() - t0
    check("3. A TILE NOAA HAS NOT SENT YET: the request waits the wait and no longer, and is answered 'reading' with no "
          "tile - the read goes on behind it",
          lambda: s1 == (None, "reading") and WAITS[w0:] == [A.TILE_WAIT_S] and took1 >= A.TILE_WAIT_S - 0.05
          and (Z, 3, 1) in A._tile_reads and N.count((Z, 3, 1)) == 1,
          lambda: "answer %r, waits %s, took %.2f s, asked %d" % (s1, WAITS[w0:], took1, N.count((Z, 3, 1))))
    s2 = A.tile_for_page(Z, 3, 1)
    s3 = A.tile_for_page(Z, 3, 1)
    check("3b ASKED AGAIN WHILE IT IS READ: the same read, NOAA asked once however often the page asks",
          lambda: s2 == (None, "reading") and s3 == (None, "reading") and N.count((Z, 3, 1)) == 1 and len(A._tile_reads) == 1,
          lambda: "answers %s %s, NOAA asked %d, reads %d" % (s2[1], s3[1], N.count((Z, 3, 1)), len(A._tile_reads)))
    check("3c ... and a later request waits less: the read has been waited on once already",
          lambda: WAITS[w0:] == [A.TILE_WAIT_S, A.TILE_REWAIT_S, A.TILE_REWAIT_S] and A.TILE_REWAIT_S < A.TILE_WAIT_S,
          lambda: "waits %s" % WAITS[w0:])
    gate.set()
    idle()
    n0 = len(N.asked)
    s4 = A.tile_for_page(Z, 3, 1)
    check("3d WHEN THE READ LANDS the tile is in the cache and the next request is served it, NOAA not asked again",
          lambda: s4 == (PNG, "") and kept(Z, 3, 1) == PNG and len(N.asked) == n0,
          lambda: "answer %s, kept %s, asked %d more" % (s4[1] or "tile", kept(Z, 3, 1) == PNG, len(N.asked) - n0))
    gate2 = N.gates[(Z, 3, 2)] = threading.Event()
    got = []
    th = threading.Thread(target=lambda: got.append(A.tile_for_page(Z, 3, 2)))
    A.TILE_WAIT_S = 30.0
    th.start()
    until(lambda: N.count((Z, 3, 2)) == 1)
    gate2.set()
    th.join(30)
    A.TILE_WAIT_S = 0.2
    check("3e a tile that lands WHILE a request waits on it is that request's answer",
          lambda: got == [(PNG, "")], lambda: "answer %r" % (got and got[0][1]))

    # ── 4. a tile NOAA did not send in time ───────────────────────────────────────────────────────────────────────────
    N.answers[(Z, 4, 1)] = socket.timeout("The read operation timed out")
    q1 = A.tile_for_page(Z, 4, 1)
    idle()
    hold = A._tile_slow.get((Z, 4, 1), 0.0) - time.monotonic()
    check("4. A TILE NOAA DID NOT SEND IN TIME is 'slow', with no tile, and NOAA is not marked down",
          lambda: q1 == (None, "slow") and A._noaa_down_until == 0.0, lambda: "answer %r, down %s" % (q1, A._noaa_down_until))
    n0, w0 = len(N.asked), len(WAITS)
    q2 = A.tile_for_page(Z, 4, 1)
    check("4b ... AND IT IS NOT ASKED OF NOAA AGAIN FOR THE HOLD: the next request is answered 'slow' at once, with no "
          "read begun and nothing waited on",
          lambda: q2 == (None, "slow") and len(N.asked) == n0 and len(WAITS) == w0 and not A._tile_reads
          and A.TILE_SLOW_HOLD_S - 10.0 < hold <= A.TILE_SLOW_HOLD_S,
          lambda: "answer %r, asked %d more, hold %.1f s of %s" % (q2, len(N.asked) - n0, hold, A.TILE_SLOW_HOLD_S))
    q3 = A.tile_for_page(Z, 4, 2)
    check("4c THE OTHER TILES ARE STILL ASKED FOR while one is slow, and come",
          lambda: q3 == (PNG, "") and N.asked[-1] == (Z, 4, 2), lambda: "answer %s, last asked %s" % (q3[1] or "tile", N.asked[-1]))
    A._tile_slow[(Z, 4, 1)] = time.monotonic() - 0.01             # the hold over
    N.answers[(Z, 4, 1)] = PNG
    q4 = A.tile_for_page(Z, 4, 1)
    idle()
    check("4d AFTER THE HOLD the tile is asked of NOAA again, and served when it comes",
          lambda: q4 == (PNG, "") and N.count((Z, 4, 1)) == 2, lambda: "answer %s, asked %d" % (q4[1] or "tile", N.count((Z, 4, 1))))

    # ── 5. NOAA out of reach ──────────────────────────────────────────────────────────────────────────────────────────
    N.answers[(Z, 5, 1)] = urllib.error.URLError("no route to host")
    d1 = A.tile_for_page(Z, 5, 1)
    idle()
    n0, w0 = len(N.asked), len(WAITS)
    d2 = A.tile_for_page(Z, 5, 2)
    check("5. NOAA OUT OF REACH: the tile that found it so is 'down', and the next is 'down' at once - NOAA not asked, "
          "no read begun, nothing waited on",
          lambda: d1 == (None, "down") and d2 == (None, "down") and A._noaa_down_until > time.monotonic()
          and len(N.asked) == n0 and len(WAITS) == w0 and not A._tile_reads,
          lambda: "answers %r %r, asked %d more, waits %d more" % (d1[1], d2[1], len(N.asked) - n0, len(WAITS) - w0))
    A._noaa_down_until = 0.0

    # ── 6. the newest first; too many waiting; and a tile waiting its turn when NOAA goes down ───────────────────────
    held = [(Z, 6, i) for i in range(A.TILE_READERS)]           # one for every reader, each held at its gate
    for k in held:
        N.gates[k] = threading.Event()
    for k in held:
        A.tile_for_page(*k)
    until(lambda: all(N.count(k) == 1 for k in held))
    queued = [(Z, 6, 100), (Z, 6, 101), (Z, 6, 102)]            # asked for in this order, with every reader busy
    N.gates[queued[2]] = threading.Event()
    answers6 = [A.tile_for_page(*k) for k in queued]
    asked_before = [N.count(k) for k in queued]
    A.TILE_READS_MAX = len(A._tile_reads)
    n0, w0 = len(N.asked), len(WAITS)
    busy = A.tile_for_page(Z, 6, 200)
    busy_queued = (Z, 6, 200) in A._tile_reads
    busy_waits = len(WAITS) - w0
    A.TILE_READS_MAX = WAS["cap"]
    N.gates[held[0]].set()                                       # one reader freed
    until(lambda: any(N.count(k) for k in queued))
    first_read = [k for k in queued if N.count(k)]
    check("6. THE NEWEST TILE ASKED FOR IS READ FIRST: with every reader busy three more wait their turn, none asked "
          "of NOAA, and the reader that comes free takes the last of them - the one in the view now",
          lambda: [a for a in answers6] == [(None, "reading")] * 3 and asked_before == [0, 0, 0] and first_read == [queued[2]],
          lambda: "answers %s, asked before %s, read first %s" % ([a[1] for a in answers6], asked_before, first_read))
    check("6b TOO MANY WAITING is 'busy': no read begun for it, nothing waited on, NOAA not asked",
          lambda: busy == (None, "busy") and not busy_queued and busy_waits == 0 and N.count((Z, 6, 200)) == 0,
          lambda: "answer %r, queued %s, waits %d" % (busy, busy_queued, busy_waits))
    A._noaa_down_until = time.monotonic() + 60.0                 # NOAA goes down with two tiles still waiting their turn
    N.gates[queued[2]].set()
    until(lambda: queued[0] not in A._tile_reads and queued[1] not in A._tile_reads)
    left = [N.count(k) for k in queued[:2]]
    A._noaa_down_until = 0.0
    for k in held:
        N.gates[k].set()
    idle()
    check("5b A TILE WAITING ITS TURN WHEN NOAA GOES DOWN is not asked of it: its read ends 'down' without a request",
          lambda: left == [0, 0] and not A._tile_reads and kept(*queued[0]) is None,
          lambda: "asked %s, reads left %d" % (left, len(A._tile_reads)))

    # ── 7. a copy on disk cut short ───────────────────────────────────────────────────────────────────────────────────
    keep(Z, 7, 1, CUT)
    A._noaa_down_until = time.monotonic() + 60.0
    c_down = A.tile_for_page(Z, 7, 1)
    A._noaa_down_until = 0.0
    N.answers[(Z, 7, 1)] = socket.timeout("The read operation timed out")
    c_slow1 = A.tile_for_page(Z, 7, 1)
    idle()
    c_slow2 = A.tile_for_page(Z, 7, 1)
    check("7. A COPY ON DISK CUT SHORT is served as it is while NOAA is down, and while NOAA is slow with that tile: it "
          "is the chart there is",
          lambda: c_down == (CUT, "down") and c_slow1 == (CUT, "slow") and c_slow2 == (CUT, "slow"),
          lambda: "down %r, slow %r %r" % (c_down[1], c_slow1[1], c_slow2[1]))
    A._tile_slow.clear()
    N.answers[(Z, 7, 1)] = PNG
    g7 = N.gates[(Z, 7, 1)] = threading.Event()
    c_read = A.tile_for_page(Z, 7, 1)
    g7.set()
    idle()
    c_whole = A.tile_for_page(Z, 7, 1)
    check("7b ... never while the whole tile is being read (the page asks again and gets the whole one), and the whole "
          "tile replaces it in the cache",
          lambda: c_read == (None, "reading") and c_whole == (PNG, "") and kept(Z, 7, 1) == PNG,
          lambda: "reading %r, then %s, disk whole %s" % (c_read, c_whole[1] or "tile", kept(Z, 7, 1) == PNG))

    # ── 8. the route ──────────────────────────────────────────────────────────────────────────────────────────────────
    class _Page:
        """What Handler._serve_tile uses of a request, and what it answered."""

        def __init__(self, path):
            self.path, self.code, self.body, self.headers, self.wfile = path, None, None, {}, io.BytesIO()

        def _send(self, code, body, ctype="application/json", headers=()):
            self.code, self.body = code, body

        def send_response(self, code):
            self.code = code

        def send_header(self, k, v):
            self.headers[k] = v

        def end_headers(self):
            pass

    def route(answer, path="/tiles/15/8/1.png"):
        asked = []
        real = A.tile_for_page
        A.tile_for_page = lambda z, x, y: (asked.append((z, x, y)), answer)[1]
        try:
            pg = _Page(path)
            A.Handler._serve_tile(pg)
        finally:
            A.tile_for_page = real
        return pg, asked

    ok_pg, ok_asked = route((PNG, ""))
    cut_pg, _ = route((CUT, "slow"))
    check("8. THE ROUTE serves a tile as a PNG with its length, for the tile the address names - and a cut copy handed "
          "to it as the chart there is",
          lambda: ok_pg.code == 200 and ok_pg.wfile.getvalue() == PNG and ok_pg.headers.get("Content-Type") == "image/png"
          and ok_pg.headers.get("Content-Length") == str(len(PNG)) and ok_asked == [(15, 8, 1)]
          and cut_pg.code == 200 and cut_pg.wfile.getvalue() == CUT,
          lambda: "code %s, %d bytes, asked %s, cut code %s" % (ok_pg.code, len(ok_pg.wfile.getvalue()), ok_asked, cut_pg.code))
    codes = {why: route((None, why))[0] for why in ("reading", "slow", "busy", "down", "cut")}
    check("8b A TILE STILL TO COME IS 503, naming why - reading, slow or busy - so the page asks again; a tile there is "
          "none of (NOAA down, or cut short) is 404; and an address that names no tile is 404 without asking",
          lambda: all(codes[w].code == 503 and json.loads(codes[w].body).get("why") == w for w in ("reading", "slow", "busy"))
          and all(codes[w].code == 404 for w in ("down", "cut"))
          and route((PNG, ""), "/tiles/bad/path.png")[0].code == 404 and route((PNG, ""), "/tiles/bad/path.png")[1] == [],
          lambda: "codes %s" % {w: codes[w].code for w in codes})

    # ── 9. the waits ──────────────────────────────────────────────────────────────────────────────────────────────────
    check("9. THE WAITS AS SHIPPED: a request is held 2 s at most and a later one on the same read less, so the page's "
          "six connections come free for a command; a read of NOAA is given longer than the 30 s a slow tile was "
          "measured to take; as many readers as the page asks at once; and a slow tile is held off for less than a minute",
          lambda: 0.0 < SHIPPED[1] < SHIPPED[0] <= 2.0 and SHIPPED[2] >= 40.0 and SHIPPED[3] == 6 and 5.0 <= SHIPPED[4] < 60.0,
          lambda: "wait %s, rewait %s, NOAA %s, readers %s, hold %s" % SHIPPED)
finally:
    for g in N.gates.values():
        g.set()
    idle()
    A.CHART_DIR, A.urllib.request.urlopen, A.enc_tile_url, A._TileRead = WAS["CHART_DIR"], WAS["urlopen"], WAS["url"], WAS["read"]
    A.TILE_WAIT_S, A.TILE_REWAIT_S, A.TILE_READS_MAX, A._noaa_down_until = WAS["wait"], WAS["rewait"], WAS["cap"], WAS["down"]
    A._tile_slow.clear()
    shutil.rmtree(TILES, ignore_errors=True)

app_after = set(os.listdir(APP_TILES)) if os.path.isdir(APP_TILES) else set()
check("10. nothing here wrote to the app's own chart cache", lambda: app_after == app_before,
      lambda: "new in charts/: %s" % sorted(app_after - app_before))

print("\n" + ("%d CHECK(S) FAILED (%d ran)" % (fails, ran) if fails else "all checks passed (%d)" % ran))
sys.exit(1 if fails else 0)
