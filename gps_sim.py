# ============================================================================
# ⚠ ASV OWNS THIS FILE NOW (2026-12-13). DO NOT RE-VENDOR IT. As with
# ais_service.py, the flow from asv_core is one way, and the header below is
# kept for PROVENANCE. Its one
# drift from the core: `_say` and `--log-file` - every line it says carries its
# time and is flushed, and the ROC tracker that starts it hands its log's path,
# opened and closed for each write (tests/roc_tracks.py 28). Running
# `python tools/vendor.py` in asv_core would overwrite this file.
# ============================================================================
# ============================================================================
# VENDORED FROM asv_core -- DO NOT EDIT THIS COPY.
#
#   source : asv_core/gps_sim.py
#   sync   : python tools/vendor.py            (from the asv_core repo)
#   verify : python tools/vendor.py --check    (fails if this copy drifted)
#
# NO ABSOLUTE PATH APPEARS ABOVE, AND THAT IS DELIBERATE. Two of these repos
# publish scrubbed PUBLIC mirrors, and Transit's exporter ABORTS on anything
# matching [A-Z]:\Claude -- absolute paths name private sibling projects and
# point a cloner at a drive they do not have. A header naming a path would be
# publish-safe only for as long as somebody maintained a substitution rule for
# it in each exporter separately. Naming the repo instead is safe by
# construction, in every consumer, including ones that do not exist yet.
#
# A copy rather than an import because this repo has to stand on its own: it is
# a separate repository, and this file is opened by path rather than imported
# as a package. The old trade was drift -- a vendored file did not follow its
# source, which is how the estate grew three copies of currents.py. The --check
# above removes that trade: this copy cannot diverge without failing a suite.
#
# Edit the core file and re-run the sync. Everything below is verbatim.
# ============================================================================

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""GPS data-stream simulator - a faithful stand-in for a real GPS receiver / ship
nav feed, for the survey consoles (and anything else that speaks NMEA-0183).

It dead-reckons a point from a start position along a heading at a speed (with an
optional gentle weave) and emits standard **NMEA-0183** sentences each cycle:

  * $GPRMC - time, status, position, speed over ground, course, date
  * $GPGGA - time, position, fix quality, satellites, altitude

each with a correct XOR checksum, exactly as a real GPS puck or a vessel's nav
system puts on the wire. Transport is a **TCP server** by default (clients
connect and read the stream, the way the console's GPS ingest and tools like
`nc`/OpenCPN do) or **UDP** (`--udp`, datagrams to host:port). stdlib-only.

This is the "real GPS feed" the console's ROC ingest consumes when no hardware is
present - point a ROC at it (or let sim mode auto-spawn one). See --help.

  python gps_sim.py --port 10110 --lat 42.14 --lon -80.08 --heading 270 --speed 3
  python gps_sim.py --udp --host 127.0.0.1 --port 10110 --speed 2 --turn 2
"""

import argparse
import math
import os
import socket
import sys
import threading
import time

M_PER_DEG_LAT = 111320.0
KN_TO_MS = 0.514444


def dest_point(lat, lon, bearing_deg, dist_m):
    """Move dist_m along bearing from (lat,lon) using a local flat approximation."""
    b = math.radians(bearing_deg)
    dn = dist_m * math.cos(b)
    de = dist_m * math.sin(b)
    return (lat + dn / M_PER_DEG_LAT,
            lon + de / (M_PER_DEG_LAT * math.cos(math.radians(lat))))


def _checksum(body):
    c = 0
    for ch in body:
        c ^= ord(ch)
    return "%02X" % c


def _sentence(body):
    """Wrap an NMEA body ('GPRMC,...') as a full '$...*CS\\r\\n' line."""
    return "$" + body + "*" + _checksum(body) + "\r\n"


def _lat_str(lat):
    h = "N" if lat >= 0 else "S"
    lat = abs(lat)
    d = int(lat)
    m = (lat - d) * 60.0
    return "%02d%07.4f" % (d, m), h


def _lon_str(lon):
    h = "E" if lon >= 0 else "W"
    lon = abs(lon)
    d = int(lon)
    m = (lon - d) * 60.0
    return "%03d%07.4f" % (d, m), h


def build_sentences(lat, lon, cog, sog_kn, t=None):
    """The $GPRMC + $GPGGA pair for a fix, as a single wire string."""
    t = time.gmtime(t if t is not None else time.time())
    hhmmss = time.strftime("%H%M%S", t)
    ddmmyy = time.strftime("%d%m%y", t)
    la, ns = _lat_str(lat)
    lo, ew = _lon_str(lon)
    rmc = "GPRMC,%s.00,A,%s,%s,%s,%s,%.1f,%.1f,%s,,,A" % (
        hhmmss, la, ns, lo, ew, sog_kn, cog % 360.0, ddmmyy)
    gga = "GPGGA,%s.00,%s,%s,%s,%s,1,08,0.9,10.0,M,-34.0,M,," % (
        hhmmss, la, ns, lo, ew)
    return _sentence(rmc) + _sentence(gga)


class TcpServer:
    """Accept clients and broadcast each fix to all of them."""

    def __init__(self, host, port):
        self._clients = []
        self._lock = threading.Lock()
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.sock.bind((host, port))
        self.sock.listen(8)
        threading.Thread(target=self._accept, daemon=True).start()

    def _accept(self):
        while True:
            try:
                c, addr = self.sock.accept()
            except OSError:
                return
            with self._lock:
                self._clients.append(c)
            _say("[gps] client connected: %s:%d" % addr)

    def broadcast(self, data):
        b = data.encode("ascii")
        with self._lock:
            dead = []
            for c in self._clients:
                try:
                    c.sendall(b)
                except OSError:
                    dead.append(c)
            for c in dead:
                self._clients.remove(c)
                try:
                    c.close()
                except OSError:
                    pass


# The program's own lines (2026-12-13), as ais_service.py says its own: the time in front, flushed; with --log-file each
# write APPENDED to the file, opened and closed for it - a handle a sleep killed cannot leave the log dead - and a
# write that fails COUNTED, never raised, the next one that lands saying how many lines were lost.
LOG_FILE = None                 # --log-file: the path; None - the window
_say_lock = threading.Lock()
_say_lost = 0                   # lines that could not be written since the last that was


def _log_append(text, lines=1):
    """`text` appended to LOG_FILE (the lost count's line ahead of it when there is one). Never raises."""
    global _say_lost
    with _say_lock:
        if _say_lost:
            text = ("%s[log] %d line(s) before this one could not be written to this log\n"
                    % (time.strftime("%Y-%m-%d %H:%M:%S "), _say_lost)) + text
        try:
            # (newline="": the stream's sentences end in CR LF and go in as they are, not CR CR LF)
            with open(LOG_FILE, "a", encoding="utf-8", errors="replace", newline="") as f:
                f.write(text)
            _say_lost = 0
        except Exception:                   # noqa: BLE001 - a log line never stops the stream
            _say_lost += max(1, lines)


def _say(msg):
    """One line: the time in front, then to LOG_FILE - or to stderr, flushed. Never raises."""
    text = time.strftime("%Y-%m-%d %H:%M:%S ") + str(msg) + "\n"
    if LOG_FILE:
        _log_append(text)
        return
    try:
        sys.stderr.write(text)
        sys.stderr.flush()
    except Exception:                       # noqa: BLE001 - a window that has gone
        pass


class _SayStream:
    """sys.stdout and sys.stderr under --log-file: whatever else Python writes, a line at a time through _say."""

    def __init__(self):
        self._parts = {}
        self._lock = threading.Lock()

    def write(self, s):
        try:
            with self._lock:
                have = self._parts.pop(threading.get_ident(), "") + str(s)
                lines = have.split("\n")
                rest = lines.pop()
                if rest:
                    self._parts[threading.get_ident()] = rest
            for ln in lines:
                if ln.strip():
                    _say(ln.rstrip("\r"))
        except Exception:                   # noqa: BLE001
            pass
        return len(s) if isinstance(s, str) else 0

    def flush(self):
        pass

    def isatty(self):
        return False


def _pid_alive(pid):
    """Cross-platform liveness check. os.kill(pid, 0) is NOT reliable on Windows -
    there it never raises for a dead pid (and TerminateProcess for a live one), so a
    watchdog built on it would never self-reap. Mirrors ais_service._pid_alive."""
    if os.name == "nt":
        import ctypes
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        k = ctypes.windll.kernel32
        h = k.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, int(pid))
        if not h:
            return False
        code = ctypes.c_ulong()
        k.GetExitCodeProcess(h, ctypes.byref(code))
        k.CloseHandle(h)
        return code.value == 259           # STILL_ACTIVE
    try:
        os.kill(int(pid), 0)
        return True
    except OSError:
        return False


def _watch_parent(pid):
    """Exit when the parent (the console that auto-started us) is gone - however it
    died. Mirrors ais_service._watch_parent so an auto-spawned sim never orphans
    (orphaned sims each squat a port + stream, and pile up across a test session)."""
    while True:
        time.sleep(5)
        if not _pid_alive(pid):
            _say("[gps] parent %s gone -> exiting" % pid)
            os._exit(0)


def main():
    ap = argparse.ArgumentParser(description="NMEA-0183 GPS data-stream simulator.")
    ap.add_argument("--host", default="127.0.0.1", help="TCP bind / UDP destination host")
    ap.add_argument("--port", type=int, default=10110, help="TCP/UDP port (default 10110)")
    ap.add_argument("--udp", action="store_true", help="send UDP datagrams instead of a TCP server")
    ap.add_argument("--lat", type=float, default=42.14, help="start latitude (deg)")
    ap.add_argument("--lon", type=float, default=-80.08, help="start longitude (deg)")
    ap.add_argument("--heading", type=float, default=0.0, help="course (deg true)")
    ap.add_argument("--speed", type=float, default=2.0, help="speed over ground (knots)")
    ap.add_argument("--turn", type=float, default=0.0, help="turn rate (deg/s) for a gentle weave")
    ap.add_argument("--rate", type=float, default=1.0, help="fix rate (Hz, default 1)")
    ap.add_argument("--parent-pid", type=int, default=0, help="exit when this pid is gone")
    ap.add_argument("--log-file", default="", metavar="PATH",
                    help="append the stream and this program's lines to PATH, opened and closed for each write (the "
                         "lines each with its time), instead of the window")
    args = ap.parse_args()
    if args.log_file:
        global LOG_FILE
        LOG_FILE = args.log_file
        # everything else Python writes (a traceback) the same way: through a handle a parent handed us it would land
        # at that handle's own place in the file, over what was appended since
        sys.stdout = sys.stderr = _SayStream()

    if args.parent_pid:
        threading.Thread(target=_watch_parent, args=(args.parent_pid,), daemon=True).start()

    lat, lon, hdg = args.lat, args.lon, args.heading
    period = 1.0 / max(0.1, args.rate)
    server = None
    udp = None
    if args.udp:
        udp = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        _say("[gps] UDP -> %s:%d  %.5f,%.5f hdg %.0f spd %.1f kn"
             % (args.host, args.port, lat, lon, hdg, args.speed))
    else:
        try:
            server = TcpServer(args.host, args.port)
        except OSError as e:
            _say("[gps] cannot bind %s:%d - %s" % (args.host, args.port, e))
            return 1
        _say("[gps] TCP server on %s:%d  %.5f,%.5f hdg %.0f spd %.1f kn"
             % (args.host, args.port, lat, lon, hdg, args.speed))

    t = 0.0
    while True:
        data = build_sentences(lat, lon, hdg, args.speed)
        if LOG_FILE:
            _log_append(data, data.count("\n"))
        else:
            sys.stdout.write(data)
            sys.stdout.flush()
        if udp is not None:
            try:
                udp.sendto(data.encode("ascii"), (args.host, args.port))
            except OSError:
                pass
        elif server is not None:
            server.broadcast(data)
        time.sleep(period)
        t += period
        if args.turn:                                   # gentle S-weave
            hdg = (hdg + args.turn * math.sin(t / 20.0) * period) % 360.0
        dist = args.speed * KN_TO_MS * period
        lat, lon = dest_point(lat, lon, hdg, dist)


if __name__ == "__main__":
    sys.exit(main() or 0)
