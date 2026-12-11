#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ASV Simulator Console - a browser-only command-and-control (C2) shore station
for a small-class remotely-operated / autonomous survey ASV (surface vehicle).

It is a self-contained autonomy console and simulator:
it plans a waypoint survey on a live NOAA-ENC chart, uploads that route to the
vehicle's onboard Vehicle Control Unit (VCU), and issues Start / Pause / Stop over the
telemetry link - while continuously displaying position, heading, speed, battery
voltage and autonomy state. Autonomous-only by design: live manual driving stays
on the RC transmitter, which remains the master control and failsafe at all times.

PHASE 0 (this file) - SIM-FIRST, NO HARDWARE, NO PROPRIETARY PROTOCOL
--------------------------------------------------------------------
The vehicle's shore-side control-link wire protocol is left unspecified in this
simulator (a real integration would supply the vendor's own frame format). So
this build is designed around a clean `VcuLink` seam with a fully-working
`SimVcu` simulator, exactly the way a companion stdlib console is built:
the entire UI, the command flow, and the whole safety model are exercised and
validated in simulation with nothing attached. `RealVcu` connects the transport
(serial-over-IP by default) for reachability but its command/telemetry codecs
are deliberately stubbed - they FAIL HONESTLY until a live serial capture of
the real vehicle <-> shore link lets us implement the format. See
PLAN.md for the phasing and the capture plan.

SAFETY MODEL
------------
  * The RC transmitter is master. Nothing here can disable Sw A or the RC E-stop.
    The UI says so permanently. This console is additive shore-side C2.
  * Arming gate on every actuating command; the console comes up SAFE and
    read-only. Commanding requires an explicit ARM each session.
  * Link-loss is safe: on dropout we stop issuing commands and surface the vehicle's
    own failsafe (motors to 0, steering straight). We never auto-resume.
  * Every command is validated/clamped before it is encoded (the "must not wedge
    the boat" rule); the real encoders raise rather than emit an uncertain frame.

Uses only stdlib-only infrastructure (local NOAA chart-tile cache, radio/Starlink
comms monitor, mission store, SSE) so
this file stands alone. Requires only the Python 3 standard library. Run it, it
opens a browser tab. See --help.
"""

import argparse
import atexit
import calendar
import collections
import errno
import gc
import gzip
import hashlib
import importlib.util
import json
import math
import os
import queue
import re
import shutil
import socket
import ssl
import struct
import subprocess
import sys
import threading
import time
import http.client
import http.cookiejar
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
import zlib
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import wait as futures_wait
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import currents                            # NOAA OFS surface currents (vendored - see its header)
import stream_fusion                       # NOAA tidal current predictions + PacIOOS models, fused with the OFS
import ofs_s3                              # the same OFS files from NOAA's S3 bucket, when its model server is down
import stofs                               # NOAA STOFS-3D's surge forecast at the gauges (a passage's planning water)
import speed_zones                         # the states' no-wake / speed polygons, merged into the chart (/api/enc)
import roc_tracks                          # Remote Operations Center tracking + moving HOME
import s57                                 # NOAA's S-57 chart cells, read with the standard library (phase 1)
import enc_cells                           # ... as the chart source: NOAA's catalog, the cells, per band and box
import notices                             # the Coast Guard's Local Notice to Mariners, for the Alert card (/api/notices)
import sim_buoys                           # the simulator's floating buoys, laid by the stream within their watch circles

# --------------------------------------------------------------------------- #
#  Paths / constants                                                          #
# --------------------------------------------------------------------------- #
APP_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(APP_DIR, "static")
CHART_DIR = os.path.join(APP_DIR, "charts")
SPEED_ZONE_DIR = os.path.join(CHART_DIR, "speed")   # the states' speed zones, a tile per source (speed_zones.py)
# THE LOCAL NOTICE TO MARINERS (notices.py, 2026-12-02): the console's copy and when it first saw each notice - in the
# state folder when there is one (use_state_dir), so a harness's console never writes it beside the program.
NOTICES_PATH = os.path.join(CHART_DIR, "notices.json")
NOTICES = None                              # notices.Notices, made in main() once the state folder is known
MISSION_PATH = os.path.join(APP_DIR, "mission.json")
COMMS_CONFIG_PATH = os.path.join(APP_DIR, "comms_config.json")
# Session recordings: every command / setting / action + a telemetry trace, one
# per server run, written as append-only JSONL for a future playback mode.
LOG_DIR = os.path.join(APP_DIR, "logs")
# THE FOUR DOCUMENTS ON THE CHART'S COMMAND BAR (Andy, 2026-10-19: "In the chart window lower toolbar add 4 buttons - each
# button opens one of the 4 asv simulator word documents"), AS PDFs IN THE BROWSER since 2026-11-19 (Andy: "convert them
# from word to PDF"; asked, he chose "PDF in the browser"). By ID, never by a path from the browser: GET /docs/<id>
# serves the PDF inline, and the page opens it in a tab of its own. Nothing is opened on the console's machine any more
# (the POST /api/open_doc that opened Word there is gone): the same from every machine, and none needs Word. The PDFs
# are built from the .docx, which stay the source (tools/build_pdfs.py, by LibreOffice; tests/docs_valid.py 8).
DOCS_DIR = os.path.join(APP_DIR, "docs")
# And a fifth, the Quick Start ON ONE PAGE (Andy, 2026-12-04: "generate a one page version of the quick start. attach it to
# the question mark chip instead of the longer version."): the chart's ? button opens it, by its id, the same way.
DOC_FILES = {"quick": "asv-simulator-quick-start.pdf", "ops": "asv-simulator-operations-manual.pdf",
             "tech": "asv-simulator-technical-manual.pdf", "dev": "asv-simulator-development-guide.pdf",
             "onepage": "asv-simulator-quick-start-one-page.pdf"}
PDF_MIME = "application/pdf"


def doc_path(doc):
    """The document's file for an id the bar knows (DOC_FILES), or None: the id picks the file, never the caller."""
    name = DOC_FILES.get(str(doc or ""))
    return os.path.join(DOCS_DIR, name) if name else None


# ASK THE MANUALS (2026-12-04, phase 2 of MANUAL_ASSISTANT_PLAN.md; the operator: "I'd create the UI in a separate card in
# the controls browser"). docs/ask_manuals.py is a drop-in program that answers a question from the manuals in its own
# folder, and from nothing else, by QUOTING them. The console LOADS it from there by its path at start-up - it is the docs
# folder's file, not a module of the console's - and answers /ask* through its Library.http: the Ask card on the page
# asks it. Its index is brought up to date on a thread of its own, so the first question does not wait for the read. A
# console without the file, or with one that will not load, runs as before: /ask* says why, in words, and so does the card.
ASK = {"lib": None, "why": "it has not been loaded"}
ASK_MAX_BODY = 64 * 1024                      # the program's own cap on a question's request (MAX_BODY there)


def _rel_to_app(path):
    try:
        return os.path.relpath(path, APP_DIR).replace(os.sep, "/")
    except ValueError:                        # another drive (a test's temp folder): the path as it is
        return path


def load_ask(path=None, index=True):
    """Load the question box from `path` (default docs/ask_manuals.py): its Library over the folder the file is in, and -
    with `index` - that folder read on a daemon thread. -> the Library, or None with ASK["why"] saying why."""
    path = path or os.path.join(DOCS_DIR, "ask_manuals.py")
    rel = _rel_to_app(path)
    if not os.path.isfile(path):
        ASK.update(lib=None, why="%s is not on this console's disk" % rel)
        return None
    try:
        spec = importlib.util.spec_from_file_location("ask_manuals", path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        lib = mod.Library(os.path.dirname(os.path.abspath(path)))
    except Exception as e:                    # noqa: BLE001 - whatever the file does, the console still starts
        ASK.update(lib=None, why="%s did not load (%s: %s)" % (rel, type(e).__name__, e))
        return None
    ASK.update(lib=lib, why=None)
    if index:
        threading.Thread(target=_ask_index, args=(lib,), daemon=True, name="ask-index").start()
    return lib


def _ask_index(lib):
    try:
        lib.refresh(force=True)
    except Exception as e:                    # noqa: BLE001 - said, and the next question tries again
        print("[ask] the manuals could not be read: %s: %s" % (type(e).__name__, e), file=sys.stderr)


def ask_unavailable_js(why):
    """/ask/widget.js when the program is not loaded: the card says why, as text, in place of the question box."""
    msg = "Ask the manuals is not available on this console: %s." % why
    return ("(function(){var m=%s;function f(){Array.prototype.forEach.call(document.querySelectorAll("
            "'[data-ask-manuals]'),function(r){r.textContent=m;});}if(document.readyState==='loading')"
            "document.addEventListener('DOMContentLoaded',f);else f();})();\n" % json.dumps(msg))


def ask_model_words(lib):
    """The start-up line's word on the model: where it is, or that answers are quoted (an older program,
    or settings that name none)."""
    m = getattr(lib, "model", None)
    if not m or not getattr(m, "on", False):
        return ", quoting only (no model is set)"
    return ", summarizing with the model at %s (checked before it is shown)" % m.where()


# Per-vessel configuration files (one self-contained JSON per modeled ASV). The
# active vessel supplies every hull/propulsion/maneuvering/power parameter the
# simulator and the UI use, so those values live in ONE place (the vessel file)
# instead of being hardcoded and duplicated across server and client.
VESSELS_DIR = os.path.join(APP_DIR, "vessels")
PORTS_PATH = os.path.join(APP_DIR, "ports.json")
# THE SHIPPED SEED, SEPARATE FROM THE LIVE REGISTRY. ports.json carries the operator's OWN
# state - the bases they added and the one they are working from - so it is gitignored and
# ports.default.json is what the repository ships. Keeping both in ONE tracked file meant an
# operator simply USING the console dirtied the repo, and worse: a suite that seeded itself
# from that file inherited whoever's base happened to be active, so a check on the shipped
# defaults failed the moment someone worked from a different port. Same separation the ROC
# registry needed, for the same reason.
PORTS_DEFAULT_PATH = os.path.join(APP_DIR, "ports.default.json")
# The DriX at Lewes is the working default: it is the vessel actually being operated,
# and the default decides more than the hull. The AIS service subscribes to a box around
# the THEN-CURRENT spawn at startup, so a default that spawns elsewhere leaves the
# traffic layer scoped to the wrong water until a vessel switch re-scopes it.
# AS SHE IS FITTED: the DriX carries one of two gondolas, sized round the sonar in it, and the gondola sets her draft,
# her underwater area, her drag and so her top speed, burn, coast and slow-down. Andy, 2026-10-09: "DriX currently has
# the 712 mounted" - so the default is the EM712 profile; drix08 is the same hull with the original EM2040 gondola.
DEFAULT_VESSEL_ID = "drix08_em712"
# Unique per server run. Sent in every state so the browser can tell a page refresh
# (same run - keep the trail) from a reboot (new run - drop the stale trail; the run
# is in the session logs). Changes on every restart.
BOOT_ID = "%d-%d" % (os.getpid(), int(time.time() * 1000))

# ⚠ THE PAGE AND THE PROGRAM MUST BE THE SAME VERSION (review #15, 2026-09-14). The page and its modules are read
# from disk on every request, but the Python is read once, when the console starts - so after a commit or an edit
# while the console ran, a refresh paired a NEW page with the OLD server: fields the page sent were dropped, routes
# it called answered 404, and nothing said why. The console now fingerprints its own files (the Python it runs, the
# page and the modules it serves): once at start (`build`), and again whenever one of them changes on disk
# (`build_on_disk`). The state carries both, the page is served with the fingerprint it was read at, and the page
# says which one is behind - restart the console, or reload the page.
# ⚠ EVERY MODULE THE CONSOLE IMPORTS FROM BESIDE ITSELF IS LISTED HERE, and the suites that start a console from a COPY
# of the program (tests/state_dir.py, tests/build_id.py) copy THIS list - so a new module is added here or a copied
# console dies at import (stream_fusion.py, 2026-10-07: both suites hung on a console that never came up).
BUILD_PY = ("asv_console.py", "currents.py", "stream_fusion.py", "ofs_s3.py", "stofs.py", "roc_tracks.py", "ais_service.py",
            "gps_sim.py", "speed_zones.py", "s57.py", "enc_cells.py", "notices.py", "sim_buoys.py")
BUILD_RECHECK_S = 5.0                   # how often the files are looked at again (a stat of each, not a read)
PAGE_BUILD_TOKEN = "__ASV_PAGE_BUILD__"  # replaced in asv.html with the fingerprint it was served at


def build_files(app_dir=None):
    """The files that make this console what it is: its Python, and the pages and modules it serves."""
    app_dir = app_dir or APP_DIR
    files = [os.path.join(app_dir, n) for n in BUILD_PY]
    for sub, ext in (("static", ".html"), (os.path.join("static", "js"), ".js")):
        d = os.path.join(app_dir, sub)
        try:
            files += sorted(os.path.join(d, n) for n in os.listdir(d) if n.endswith(ext))
        except OSError:
            pass
    return files


class BuildWatch:
    """The fingerprint of the console's files as they are on disk. Re-read only when a file's size or modification
    time has changed (and those are looked at no more often than every BUILD_RECHECK_S); line endings are not part
    of it, so a checkout that only rewrites them is the same build."""

    def __init__(self, app_dir=None):
        self._app = app_dir or APP_DIR
        self._lock = threading.Lock()
        self._key = None
        self._digest = None
        self._checked = 0.0
        self.boot = self.current(force=True)

    def current(self, force=False):
        now = time.time()
        with self._lock:
            if not force and self._digest is not None and now - self._checked < BUILD_RECHECK_S:
                return self._digest
            self._checked = now
            files = build_files(self._app)
            key = []
            for f in files:
                try:
                    st = os.stat(f)
                    key.append((f, st.st_size, st.st_mtime_ns))
                except OSError:
                    key.append((f, None, None))
            key = tuple(key)
            if key != self._key:
                h = hashlib.sha256()
                for f in files:
                    h.update(os.path.relpath(f, self._app).replace(os.sep, "/").encode("utf-8") + b"\0")
                    try:
                        with open(f, "rb") as fh:
                            h.update(fh.read().replace(b"\r\n", b"\n"))
                    except OSError:
                        h.update(b"(missing)")
                self._key, self._digest = key, h.hexdigest()[:12]
            return self._digest


BUILD = BuildWatch()

# 8791 (not 8781) so this simulator never collides with the branded sibling console it
# was derived from - both default to their own port and can run side by side.
DEFAULT_WEB_PORT = 8791
# Base URL of the standalone AIS provider service (ais_service.py). The console
# proxies it at /api/ais; override with --ais. The AIS layer is opt-in in the UI.
AIS_BASE = "http://127.0.0.1:8788"
# What the auto-started service is told to run (--ais-source / --ais-nmea /
# --ais-opencpn pass-throughs). Module globals, not locals of main(), because
# _rescope_ais_service() rebuilds the child after a vessel switch and must
# reproduce the SAME source configuration, not fall back to a default.
AIS_SOURCE_ARG = "auto"
AIS_NMEA_SPECS = []            # e.g. ["udp:10110", "tcp:127.0.0.1:2000"]
AIS_OPENCPN = ""               # "[HOST:]PORT" for --source ...,opencpn
# AIS display radius at sea (km). On a Great Lake the whole lake is used instead, so this
# only applies to open water. Configurable because feed coverage is wildly uneven: the
# aisstream receivers near the Delaware Bay are inland, so at Lewes a 50 km radius sees
# ~1 vessel while the traffic sits 60-120 km up-river. Set with --ais-radius-km; it scales
# BOTH the service subscription and the display query, which have to move together.
# TWO RADII, deliberately decoupled (2026-08-02, Andy's call).
#   COLLECT is what the AIS service SUBSCRIBES to. Wide and fixed, set once at boot.
#   SHOW    is what the operator wants to look at. Narrow, and changed live from the card.
# They used to be one value, so widening the view meant restarting the child process to
# re-subscribe - and the invariant "they must move together" existed only because of that
# coupling. Collecting wide and filtering narrow removes the invariant entirely: the data
# for any radius up to COLLECT is already in hand, so a range change is instant and cannot
# out-run the subscription.
# NOT APPLIED ON A GREAT LAKE. There the area is the whole lake and EVERY contact is shown,
# because "50 km of Lake Erie" is not a useful thing to ask for.
AIS_COLLECT_RADIUS_KM = 150.0
# THE CARD OPENS AT 5 nm (Andy, 2026-09-30: "oops. I meant 5nm not 5 km"; it was 50 km, then 5 km for one
# commit on his first word, "change AIS default range to 5km"). The card reads in nautical miles, so it
# shows 5; the wire and the flags stay metric, so the constant holds its kilometers. The collect radius is
# unchanged, so widening from here is still instant. The guard's AIS keep-outs are built from what this
# filter lets through, and need far less: its horizon is 45 s, and a contact closing at 30 kn covers under
# 700 m in that.
AIS_SHOW_RADIUS_KM = 5 * 1852 / 1000.0          # 5 nm = 9.26 km
# TEST CONTACTS (2026-09-27, simulator only): synthetic AIS vessels the operator places from the chart menu
# to rehearse the contact avoidance - a moored hull across a survey line - without waiting for the live feed
# to put one there. Merged into every /api/ais answer with age 0 (never stale) and served even while the AIS
# service is down; they never enter the AIS registry, and they are marked "test" wherever they appear.
AIS_TEST_CONTACTS = []
_AIS_TEST_LOCK = threading.Lock()


def _ais_test_snapshot(lat, lon):
    """The test contacts as /api/ais serves vessels: a fresh copy each, age 0, ranged from (lat, lon)."""
    out = []
    with _AIS_TEST_LOCK:
        for v in AIS_TEST_CONTACTS:
            c = dict(v)
            c["age"] = 0.0
            try:
                c["range_m"] = round(_haversine_km(lat, lon, float(v["lat"]), float(v["lon"])) * 1000.0)
            except (TypeError, ValueError):
                c["range_m"] = None
            out.append(c)
    return out
# Serial-over-IP default for the VCU control link (PortServer-style). The real
# address depends on the boat's radio/serial-server config; override on the CLI.
DEFAULT_VCU_HOST = ""
DEFAULT_VCU_PORT = 4001

STARLINK_HOST, STARLINK_PORT = "192.168.100.1", 9200

def clamp(v, lo, hi):
    """Constrain v to [lo, hi].

    ⚠⚠ NaN PASSES THROUGH UNCHANGED, and that is deliberate rather than overlooked.
    `NaN < lo` and `NaN > hi` are both False, so a NaN takes the `else` arm. Substituting a
    value here looks like the fix and is not: there is no single right one. `lo` is the
    conservative end of a percentage and is a HARD TURN at
    `clamp(d_cross / v_thru, -0.9, 0.9)`, and a silent substitution inside the steering
    integrator is worse than the NaN, because nothing downstream can tell it happened.

    The guarantee belongs at the BOUNDARIES, and both are built:
      * nothing non-finite reaches the page - see `finite_only`, applied to `Engine.state()`
        and to every published event. A NaN in a frame is INVALID JSON (`json.dumps` writes a
        bare `NaN`), so one of them stops the browser parsing the whole frame and the console
        stops updating entirely.
      * the plan's own radii are checked where they are read, which is the reachable entry:
        `json.loads` accepts a bare `NaN` out of mission.json and `float()` keeps it.
    """
    return lo if v < lo else hi if v > hi else v


def _finite(v, dflt):
    """`v` as a float when it is one and is finite, else `dflt`.

    ⚠ A PLAN FIELD IS NOT TRUSTED TO BE A NUMBER. `json.loads` accepts a bare `NaN`, and
    `float("nan")` succeeds - so neither the parse nor the cast refuses one. This is the check
    that does.
    """
    try:
        f = float(v)
    except (TypeError, ValueError):
        return float(dflt)
    return f if math.isfinite(f) and f != 0 else float(dflt)


def finite_only(obj):
    """The same structure with every non-finite float replaced by None.

    ⚠⚠ `NaN` AND `Infinity` ARE NOT JSON. `json.dumps` writes them bare and happily;
    `JSON.parse` in the browser then throws on the WHOLE frame, so a single bad number in the
    telemetry stream does not blank one field - it stops the console updating at all, with
    nothing on screen to say why. `None` serializes as `null`, which every one of these
    readouts already treats as "not reported".

    ⚠ THIS IS A BACKSTOP, NOT A LICENSE. It keeps a bug from taking the page down; it does
    not make the number right, and a field that goes quietly null is still a defect upstream.
    """
    if isinstance(obj, float):
        return obj if math.isfinite(obj) else None
    if isinstance(obj, dict):
        return {k: finite_only(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [finite_only(v) for v in obj]
    return obj


# --------------------------------------------------------------------------- #
#  Vessel configuration - the single source of truth for a modeled ASV        #
# --------------------------------------------------------------------------- #
# Every vessel-specific parameter (hull/windage, speeds, turn rate, guidance
# gains, battery banding + drain, planning defaults, spawn) is loaded from a
# self-contained vessels/<id>.json and applied to the module globals below via
# apply_vessel(). SimVcu, the mission store and the UI all read these globals /
# the served /api/vessel, so a vessel is defined in exactly one file. Swap the
# active vessel with --vessel <id> (or POST /api/vessel) to study another ASV.

# Globals filled by apply_vessel() (defaults are placeholders, overwritten at
# import once the default vessel is loaded).
BATT_FULL_V = BATT_WARN_V = BATT_CRIT_V = BATT_EMPTY_V = 0.0
SPEED_KN = {}
SPEED_STEPS_KN = []        # the operator's whole-knot speeds, low rounded up to high rounded down (apply_vessel)
WP_APPROACH_M = WP_LOOKAHEAD_M = 0.0
XTE_KI_DEG = XTE_I_MAX_DEG = 0.0
BOAT_LEN_M = BOAT_BEAM_M = BOAT_ABOVE_H = BOAT_DRAFT_M = 0.0
WIND_CD = HULL_CD = WIND_A_SIDE = WIND_A_FRONT = HULL_A_LAT = 0.0
# None until a vessel with a coast datum is applied. None means this hull does not coast.
COAST_LENGTH_M = None
# None until a vessel with a measured IN-GEAR slow-down (maneuvering.slowdown) is applied: then
# {"U": idle m/s, "Lg": decay length m, "lag": dead time s}. None means this hull sheds a commanded
# speed change on the engine's ramp, as every hull did before 2026-10-03 - see speed_step_kn.
SLOW_LAW = None
MAX_TURN_RATE_DEG_S = 60.0
# Energy model: "battery" (draining voltage) or "fuel" (diesel liters burned).
POWER_TYPE = "battery"
DRAIN_IDLE = DRAIN_LOAD = 0.0                            # battery: per-second voltage drain
FUEL_CAPACITY_L = 0.0                                    # fuel: tank size (L)
FUEL_BURN_IDLE = FUEL_BURN_FULL = 0.0                    # fuel: L/h at idle vs at top speed
FUEL_BURN_EXP = 3.0                                      # fuel: burn ~ idle + (full-idle)*(v/vmax)^exp
FUEL_WARN_FRAC = 0.25
FUEL_CRIT_FRAC = 0.10
SPAWN_LAT = SPAWN_LON = 0.0
# --------------------------------------------------------------------------- #
#  OPERATING PORTS                                                            #
# --------------------------------------------------------------------------- #
# A PORT IS WHERE YOU ARE; THE VESSEL IS WHAT YOU ARE DRIVING. They were one thing
# until now - each vessel file carried its own `spawn`, so choosing the DriX chose
# Lewes - which meant the console could not be pointed at a different base without
# editing a hull's configuration, and the chart opened on a hard-coded Erie center
# that belonged to neither. Andy, 2026-08-15: "change initialization to select port
# and ASV. the ASV selection is a good model."
#
# So ports are a registry of their own, in the SAME shape as the vessel picker:
# a list, an active id, and a switch that only happens when it is safe. The vessel's
# own `spawn` remains the FALLBACK for a console with no port selected, so nothing
# that already worked stops working.
#
# ENTRIES THE OPERATOR ADDS ARE RETAINED. `ports.json` is written back, so a base
# typed once is in the dropdown for good - the "retained values" half of the ask.
PORTS = {"active": None, "ports": []}
PORT_ID_RE = re.compile(r"[^a-z0-9]+")


def _port_id(name):
    """A stable id from a display name: "New Castle, NH" -> "new_castle_nh"."""
    return PORT_ID_RE.sub("_", (name or "").strip().lower()).strip("_") or "port"


def validate_port(p, source="port"):
    """Raise ValueError unless `p` is a usable port. Same spirit as validate_vessel:
    a malformed entry is refused at the door, not discovered when the boat spawns
    in the Gulf of Guinea because a latitude was a string."""
    if not isinstance(p, dict):
        raise ValueError("%s: must be a JSON object" % source)
    # ⚠ TEXT, OR REFUSED IN WORDS (the review of 2026-11-29): a name, model or note that was a NUMBER raised
    # AttributeError from .strip() - out of load_ports at import, so a ports.json hand-edited that way stopped the
    # console starting at all. An id that was one was taken as a number; it is refused with the rest now.
    for k in ("name", "ofs", "note", "id"):
        if p.get(k) is not None and not isinstance(p.get(k), str):
            raise ValueError("%s: its %s must be text (got %r)" % (source, k, p.get(k)))
    name = (p.get("name") or "").strip()
    if not name:
        raise ValueError("%s: needs a name" % source)
    try:
        lat = float(p["lat"]); lon = float(p["lon"])
    except (KeyError, TypeError, ValueError):
        raise ValueError("%s: needs numeric lat and lon" % source)
    # NaN fails every comparison, so this rejects it too - the same guard set_home needs.
    if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lon <= 180.0):
        raise ValueError("%s: lat/lon off the globe (%r, %r)" % (source, lat, lon))
    # A BASE DECLARES ITS OWN FORECAST MODEL. A NOAA OFS is REGIONAL: dbofs stops at the
    # Delaware, so a console pointed at New Castle NH under the dbofs default asked for a
    # box the model does not contain and logged a failure every poll (caught by
    # data_routes check 13 the first time this shipped). The model belongs to the PLACE.
    # Blank = the model named by --currents-ofs, or NONE - never the last port's (apply_port, 2026-10-09).
    return {"id": (p.get("id") or _port_id(name)), "name": name,
            "lat": lat, "lon": lon, "ofs": (p.get("ofs") or "").strip().lower(),
            "note": (p.get("note") or "").strip()}


# --------------------------------------------------------------------------- #
#  Finding a port BY NAME                                                     #
# --------------------------------------------------------------------------- #
# Andy, 2026-08-28: "The position function is not just to memorize a manually found
# spot, but to initialize a survey area from the name entered. it would require
# internet access to identify a survey home port like Nome, Alaska and then the chart
# goes there."
#
# So a base can be created from a PLACE NAME. Two steps, and the second is the one that
# matters:
#
#   1. GEOCODE the name (OpenStreetMap Nominatim - keyless, global, stdlib).
#   2. SNAP THE RESULT TO CHARTED NAVIGABLE WATER, because a geocoder returns the center
#      of a TOWN and a town center is on LAND. "Nome, Alaska" resolves to 64.4975,
#      -165.4062 - a street corner. Taking that as a survey home port would spawn the
#      boat inland and refuse every route out of it, which is exactly the failure the
#      seeded New Castle position hit (a pierside guess that sat in a charted 1.8 m area,
#      inside the DriX's floor).
#
# The snap searches the ENC's own depth areas for the nearest water deep enough for THIS
# vessel, so the answer is a berth the boat can actually sit in rather than a coordinate
# that merely looks coastal. Everything degrades in the open: no geocoder, no chart, or
# no deep-enough water each come back saying so, and the un-snapped place center is still
# offered - the operator can drag the chart and save the view instead.
GEOCODER = "https://nominatim.openstreetmap.org/search"
_GEO_CACHE = {}


def geocode_place(name, timeout=20.0):
    """(lat, lon, display_name) for a place name, or None. Never raises.

    Nominatim asks callers to identify themselves and to keep the rate modest; the
    console asks once per port the operator adds, and caches, so it is a well-behaved
    client by construction rather than by promise."""
    key = (name or "").strip().lower()
    if not key:
        return None
    if key in _GEO_CACHE:
        return _GEO_CACHE[key]
    url = GEOCODER + "?" + urllib.parse.urlencode(
        {"q": name, "format": "json", "limit": 1})
    req = urllib.request.Request(url, headers={
        "User-Agent": "asv-console/1.0 (survey ASV shore station; operating-port lookup)",
        "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=_enc_ssl()) as r:
            hits = json.loads(r.read().decode("utf-8", "replace"))
    except Exception as e:
        print("[ports] geocoder unreachable: %s: %s" % (type(e).__name__, e),
              file=sys.stderr)
        return None
    if not hits:
        _GEO_CACHE[key] = None
        return None
    h = hits[0]
    try:
        out = (float(h["lat"]), float(h["lon"]), h.get("display_name") or name)
    except (KeyError, TypeError, ValueError):
        return None
    _GEO_CACHE[key] = out
    return out


def _rings_of(geom):
    """Every polygon ring in a GeoJSON geometry, as [[lon,lat], ...] lists."""
    if not isinstance(geom, dict):
        return []
    t, co = geom.get("type"), geom.get("coordinates") or []
    if t == "Polygon":
        return [r for r in co if isinstance(r, list)]
    if t == "MultiPolygon":
        return [r for poly in co if isinstance(poly, list)
                for r in poly if isinstance(r, list)]
    return []


def _in_ring(ring, lat, lon):
    inside = False
    n = len(ring)
    for i in range(n):
        try:
            x1, y1 = ring[i][0], ring[i][1]
            x2, y2 = ring[(i + 1) % n][0], ring[(i + 1) % n][1]
        except (TypeError, IndexError):
            return False
        if (y1 > lat) != (y2 > lat):
            xin = (x2 - x1) * (lat - y1) / ((y2 - y1) or 1e-12) + x1
            if lon < xin:
                inside = not inside
    return inside


def snap_to_water(lat, lon, min_depth, radius_km=12.0, timeout=90.0):
    """Nearest charted water at least `min_depth` deep, as {lat, lon, depth_m, note},
    or a dict explaining why not. Never raises.

    Searches the ENC's depth areas around the point and walks OUTWARD in rings, so the
    berth chosen is the closest usable water rather than the first polygon in the file.

    ⚠ `timeout` BOUNDS THE CHART READ (the review of 2026-11-29). It was never read: the port-by-name route, which
    counts on "snap_to_water (90 s)", waited as long as the chart read took - a tile read is allowed 15 minutes - with
    the operator's request held open. Past it the answer is `failed` (the water not checked) and the read carries on
    behind it, so the tiles are on disk for the next try.
    """
    d = min(0.35, max(0.05, radius_km / 111.0))
    # ⚠ A CHART THAT COULD NOT BE READ IS NOT A PLACE WITH NO WATER (2026-11-21). NOAA's chart host went dark and this
    # answered "no charted depth areas within 12 km" for Nome - a harbor - so the port was flagged with a reason about
    # the place that was really about the service. A failed read says so (`failed`), and the route passes it on.
    got = {}

    def read():
        try:
            got["data"] = fetch_enc_features((lon - d, lat - d, lon + d, lat + d), min_depth)
        except Exception as e:
            got["error"] = e
    reader = threading.Thread(target=read, name="snap-to-water", daemon=True)
    reader.start()
    reader.join(timeout)
    if reader.is_alive():
        return {"ok": False, "failed": True,
                "note": "the chart was not read within %.0f s - the water was not checked" % timeout}
    if "error" in got:
        return {"ok": False, "failed": True,
                "note": "the chart could not be read (%s) - the water was not checked" % type(got["error"]).__name__}
    data = got["data"]
    if data.get("failed"):
        return {"ok": False, "failed": True,
                "note": "%s - the water was not checked" % (data.get("note") or "the chart could not be read")}
    areas = [f for f in (data.get("features") or []) if f.get("role") == "depth_area"]
    if not areas:
        return {"ok": False, "note": "no charted depth areas within %.0f km" % radius_km}
    # deep-enough polygons only; DRVAL1 is the shoalest depth in the area
    deep = []
    for f in areas:
        p = f.get("props") or {}
        try:
            drval1 = float(p.get("DRVAL1"))
        except (TypeError, ValueError):
            continue
        if drval1 >= min_depth:
            deep.append((drval1, f))
    if not deep:
        return {"ok": False,
                "note": "nothing charted deeper than %.1f m within %.0f km" % (min_depth, radius_km)}
    # the point itself may already be in deep water - check before moving anything
    for drval1, f in deep:
        for ring in _rings_of(f.get("geometry")):
            if _in_ring(ring, lat, lon):
                return {"ok": True, "lat": lat, "lon": lon, "depth_m": drval1,
                        "moved_m": 0.0, "note": "already in charted %.1f m water" % drval1}
    # else walk outward: sample rings of increasing radius and take the first hit
    mlat = 111320.0
    mlon = 111320.0 * math.cos(math.radians(lat))
    best = None
    for step_m in range(200, int(radius_km * 1000) + 1, 200):
        for k in range(36):                       # every 10 degrees
            a = math.radians(k * 10)
            tlat = lat + (step_m * math.cos(a)) / mlat
            tlon = lon + (step_m * math.sin(a)) / (mlon or 1e-9)
            for drval1, f in deep:
                for ring in _rings_of(f.get("geometry")):
                    if _in_ring(ring, tlat, tlon):
                        best = {"ok": True, "lat": round(tlat, 6), "lon": round(tlon, 6),
                                "depth_m": drval1, "moved_m": float(step_m),
                                "note": "moved %.0f m to charted %.1f m water"
                                        % (step_m, drval1)}
                        break
                if best:
                    break
            if best:
                break
        if best:
            break
    return best or {"ok": False,
                    "note": "no water deeper than %.1f m found within %.0f km"
                            % (min_depth, radius_km)}


def _quarantine_file(path, raw_b):
    """Copy an unreadable file aside - once per distinct content - before anything can replace it, and return the
    copy's path: `<path>.corrupt-<the first 10 hex of its bytes' sha1>`."""
    out = "%s.corrupt-%s" % (path, hashlib.sha1(raw_b).hexdigest()[:10])
    if not os.path.exists(out):
        with open(out, "wb") as f:
            f.write(raw_b)
    return out


def _read_settings_json(path, tag, then, keep=True):
    """A settings file this console WRITES BACK (ports.json, comms_config.json) as a dict, or None - and never raises.

    ⚠ A FILE THAT IS THERE BUT IS NOT ONE IS COPIED ASIDE FIRST (the review of 2026-11-29). Each of these was read as
    "none" when it would not parse - ports.json with a line, comms_config.json without a word - and the next save
    then wrote a fresh file over it: a truncated registry, measured, and the operator's bases survived in no file at
    all. And one that parsed to the wrong SHAPE (a list, a name that was a number) raised out of the loader and the
    console did not start. The plan file has kept its damaged bytes since review #5; these now do too, as
    `<file>.corrupt-<hash>`, and say so - `then` is what the console does instead. `keep` False reads a file this
    console never writes (the shipped ports.default.json), which is said and not copied. An EMPTY file holds nothing to
    keep: it is said as empty and never copied - a copy of nothing kept nothing, and the ROC store's copy of the null
    device a suite names as its file left `nul.corrupt-da39a3ee5e` in the folder the suite ran from."""
    name = os.path.basename(path)
    try:
        with open(path, "rb") as f:
            raw_b = f.read()
    except FileNotFoundError:
        return None
    except OSError as e:
        print("[%s] %s could not be read (%s) - %s" % (tag, name, e, then), file=sys.stderr)
        return None
    if not raw_b.strip():
        print("[%s] %s is empty - %s" % (tag, name, then), file=sys.stderr)
        return None
    try:
        data = json.loads(raw_b.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError("its top level is %s, not an object" % type(data).__name__)
        return data
    except ValueError as e:                        # UnicodeDecodeError is one
        kept = ""
        if keep:
            try:
                kept = " - kept as %s" % os.path.basename(_quarantine_file(path, raw_b))
            except OSError as qe:
                kept = " - and it could not be copied aside (%s)" % qe
        print("[%s] %s is not readable (%s)%s; %s" % (tag, name, e, kept, then), file=sys.stderr)
        return None


def _keep_partly_read(path, tag, what="rows skipped"):
    """A settings file that parsed but could not be taken WHOLE - a row skipped as not one, a field of the wrong type
    read as its default - is copied aside as it is, because the next save writes it back without them (the review of
    2026-11-29). `what` is what was not taken, as it is said."""
    try:
        with open(path, "rb") as f:
            kept = os.path.basename(_quarantine_file(path, f.read()))
        print("[%s] %s, %s and all, is kept as %s - the next save writes it without them"
              % (tag, os.path.basename(path), what, kept), file=sys.stderr)
    except OSError as e:
        print("[%s] %s could not be copied aside (%s) - the next save writes it without the %s"
              % (tag, os.path.basename(path), e, what), file=sys.stderr)


def load_ports():
    """Read ports.json into PORTS. Never raises: a missing or corrupt registry leaves
    the console working off the vessel's own spawn rather than refusing to start - and a
    corrupt one is copied aside before the next save can write over it (_read_settings_json)."""
    global PORTS
    path = PORTS_PATH
    if not os.path.exists(path) and os.path.exists(PORTS_DEFAULT_PATH):
        path = PORTS_DEFAULT_PATH        # first run: start from what the repo ships
    raw = _read_settings_json(path, "ports", "falling back to the vessel spawn", keep=(path == PORTS_PATH))
    if raw is None:
        PORTS = {"active": None, "ports": []}
        return PORTS
    rows = raw.get("ports")
    skipped = "ports" in raw and not isinstance(rows, list)     # ports null too: no file this console writes says that
    if skipped:
        print("[ports] %s: its ports are not a list - none is read" % os.path.basename(path), file=sys.stderr)
        rows = None
    out = []
    for i, p in enumerate(rows or []):
        try:
            out.append(validate_port(p, "ports.json[%d]" % i))
        except ValueError as e:      # one bad row must not cost the whole registry
            print("[ports] skipping %s" % e, file=sys.stderr)
            skipped = True
    if skipped and path == PORTS_PATH:
        _keep_partly_read(path, "ports")
    ids = [p["id"] for p in out]
    active = raw.get("active")
    PORTS = {"active": active if active in ids else (ids[0] if ids else None), "ports": out}
    return PORTS


def save_ports():
    """Persist the registry - this is what makes an operator's own port RETAINED."""
    try:
        tmp = "%s.%d.%d.part" % (PORTS_PATH, os.getpid(), threading.get_ident())
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"active": PORTS["active"], "ports": PORTS["ports"]}, f, indent=2)
            f.write(chr(10))
        _replace_retrying(tmp, PORTS_PATH)   # atomic, and RETRIED: a reader holding the file refuses the replace (finding 26)
        return True
    except OSError as e:
        print("[ports] could not save: %s" % e, file=sys.stderr)
        return False


def active_port():
    for p in PORTS.get("ports") or []:
        if p["id"] == PORTS.get("active"):
            return p
    return None


def base_in_force():
    """The active port as (id, lat, lon), None with none: what /api/ports measures a change of base against - a
    switch to the port already in force, at the same place, is not one (the review of b664da5)."""
    p = active_port()
    return (p["id"], p["lat"], p["lon"]) if p else None


#: The model named by --currents-ofs: the fallback for a port that names none ("" = no model). Set by main().
CURRENTS_CLI_OFS = ""


def apply_port():
    """Point the sim spawn at the active port. Called after apply_vessel (which sets
    SPAWN from the hull file) so the PORT WINS when one is selected - the vessel's own
    spawn is only the fallback."""
    global SPAWN_LAT, SPAWN_LON
    p = active_port()
    if p:
        SPAWN_LAT, SPAWN_LON = p["lat"], p["lon"]
        # ... and the current forecast follows the base to its own regional model - OR TO NONE (Andy, 2026-10-09:
        # "fix the port with no model issue"). A blank "ofs" used to be skipped here, so the console kept whichever
        # model the LAST port had named: Portland, Maine read gomofs arriving from New Castle and dbofs arriving from
        # Lewes, and the current at a port depended on the order the ports were visited. Now a port that names no
        # model gets the one named on the command line (--currents-ofs), else none: NOAA's station predictions and
        # PacIOOS carry the stream, and the card says no model is named. CURRENTS may not exist yet (import order).
        if "CURRENTS" in globals():
            CURRENTS.set_ofs(p.get("ofs") or CURRENTS_CLI_OFS)
    return p

ARRIVAL_DEFAULT_M = 2.0
# THE MOST WAYPOINTS ONE COMMAND'S ROUTE MAY CARRY - a sanity bound on a request, not a vessel
# limit, and a route over it is REFUSED WHOLE (review #9, 2026-09-14). It was 1000 and the rest
# were dropped without a word; the session logs hold nine uploads cut that way, the largest
# 6,435 waypoints (2026-08-01). Sized at three times that. Published on the state so the page
# can say so before it draws a plan the vessel would not take.
ROUTE_MAX_WPTS = 20000


def too_many_wpts(n, limit, what="route"):
    """The refusal for a route (or a saved plan) over ROUTE_MAX_WPTS - one wording everywhere."""
    return ("the %s has %d waypoints and the console takes at most %d - nothing was sent to the "
            "vessel, because a route is refused whole rather than cut short; reduce the plan and "
            "upload again" % (what, n, limit))


NOGO_BUFFER_DEFAULT_M = 3.0
# The most /api/enc will extract in one request, degrees on a side (~2.0 deg is ~220 km N-S).
# The page's operating area is a 10 km box; a return home ten times that is refused on the
# page before it gets here. This is the server's own floor under any caller. See _serve_enc.
# 2.0 SINCE 2026-10-14 (Andy: "increase that limit. its causing problems. investigate ramifications"; he chose 2.0 of
# 2.0 / 2.5 / 3.0). 1.5 refused the read open water first asked for on his 120 km Go-To from Portland (1.71 x 0.73 deg).
# What it was put here for (57a34cc, 2026-09-23) still holds: a state-sized box - 5.05 x 3.38 deg, from a home 500 km
# away - is refused in words. What a wider box costs: up to 64 of the 0.25-deg chart tiles (about 11 MB each on his
# Maine coast - his 21-tile read took 65 s and built 14,534 keep-out zones), and the page's model, its zoom redraws and
# the route search grow with the area. A passage is not read as a box at all (the corridor, below) and is not held to it.
ENC_MAX_SPAN_DEG = 2.0
UNDER_KEEL_CLEARANCE_M = 0.9
# Minimum navigable water depth (m) for the active vessel = draft + under-keel
# clearance. Water shallower than this is nogo. The client reads it via /api/vessel
# and rebuilds the nogo model on a vessel switch, so a deep-draft boat avoids more.
MIN_NAV_DEPTH_M = 1.0

# The active vessel (parsed dict). Set by apply_vessel().
VESSEL = None

# Schema for validation: (dotted path, python type). Every one is required; a
# missing key or wrong type makes the vessel file load fail with a clear error
# so a malformed profile never silently runs with placeholder physics.
_VESSEL_SCHEMA = [
    ("id", str), ("name", str),
    ("hull.loa_m", (int, float)), ("hull.beam_m", (int, float)),
    ("hull.above_water_h_m", (int, float)), ("hull.draft_m", (int, float)),
    ("hull.wind_cd", (int, float)), ("hull.hull_cd", (int, float)),
    ("propulsion.speeds_kn.low", (int, float)),
    ("propulsion.speeds_kn.survey", (int, float)),
    ("propulsion.speeds_kn.high", (int, float)),
    ("maneuvering.max_turn_rate_deg_s", (int, float)),
    ("maneuvering.approach_m", (int, float)),
    ("maneuvering.lookahead_m", (int, float)),
    ("maneuvering.arrival_radius_m", (int, float)),
    ("autopilot.xte_ki_deg", (int, float)),
    ("autopilot.xte_i_max_deg", (int, float)),
    ("planning.nogo_buffer_m", (int, float)),
    ("planning.under_keel_clearance_m", (int, float)),
    ("spawn.lat", (int, float)), ("spawn.lon", (int, float)),
]

# THE HIGHEST TOP SPEED A VESSEL FILE MAY GIVE, KNOTS (2026-12-06). The whole knots from a hull's low to its high are
# listed one by one (apply_vessel: SPEED_STEPS_KN, a SPEED_KN key and a selector entry each), so a high with no bound
# was a list nothing could hold: 1e300 raised OverflowError out of apply_vessel and 1e9 asked for the machine's
# memory, where every other wrong number is refused in a sentence. 100 kn is past any hull this console models.
SPEED_HIGH_MAX_KN = 100.0

# The `power` block is validated conditionally on power.type (see validate_vessel).
_POWER_BATTERY_SCHEMA = [
    ("power.battery_v.full", (int, float)), ("power.battery_v.warn", (int, float)),
    ("power.battery_v.crit", (int, float)), ("power.battery_v.empty", (int, float)),
    ("power.drain.idle", (int, float)), ("power.drain.load", (int, float)),
]
_POWER_FUEL_SCHEMA = [
    ("power.fuel.capacity_l", (int, float)),
    ("power.fuel.burn_lph_idle", (int, float)), ("power.fuel.burn_lph_full", (int, float)),
    ("power.fuel.burn_exp", (int, float)),
    ("power.fuel.warn_frac", (int, float)), ("power.fuel.crit_frac", (int, float)),
]


def _dig(d, path):
    """Fetch a dotted path from nested dicts; raise KeyError if any hop missing."""
    cur = d
    for key in path.split("."):
        if not isinstance(cur, dict) or key not in cur:
            raise KeyError(path)
        cur = cur[key]
    return cur


def _past_float(x):
    """Is `x` an integer past a float's range? json.load reads a run of digits as an exact int however long it is, and
    float() and math.isfinite() both RAISE OverflowError on one past about 1.8e308 - which is how one number in a
    vessel file became a traceback where every other wrong value was a sentence (validate_vessel, 2026-12-06)."""
    if isinstance(x, bool) or not isinstance(x, int):
        return False
    try:
        float(x)
    except OverflowError:
        return True
    return False


def _finite_number(x):
    """Is `x` a number the model can do arithmetic on: an int or a float, not a bool, FINITE, and inside a float's
    range. NaN and Infinity are not JSON, and json.load reads both."""
    return isinstance(x, (int, float)) and not isinstance(x, bool) and not _past_float(x) and math.isfinite(x)


def _unservable_number_at(x):
    """WHERE A NUMBER THE PAGE CANNOT BE SERVED SITS (2026-12-11; the vessel-file audit of 2026-12-07): the path of the
    first NaN, infinity or integer past a float's range anywhere in `x`, in the order it was read, and the number;
    or None. json reads
    all three; it writes NaN and Infinity back out bare, which is not JSON, so the page that asks for the vessel
    (GET /api/vessel, the whole file) could not parse what it got, and a run of 400 digits reaches it as Infinity.
    Its second reader is do_POST: a body posted with one is refused at the door. Walked without recursion: json reads
    nesting deeper than a recursive walk goes. ⚠ EVERY POSTED BODY IS WALKED, so the path is built only for the
    number found (_where_at): a path formatted for every value took 310 ms on a 35 000-point plan, this 137 ms - a
    2000-waypoint plan 7 ms."""
    stack = [(x, None)]
    while stack:
        cur, where = stack.pop()
        if isinstance(cur, dict):
            stack.extend([(cur[k], (where, k, False)) for k in reversed(list(cur))])
        elif isinstance(cur, list):
            stack.extend([(cur[i], (where, i, True)) for i in range(len(cur) - 1, -1, -1)])
        elif isinstance(cur, float):
            if not math.isfinite(cur):
                return _where_at(where), cur
        elif isinstance(cur, int) and not isinstance(cur, bool) and not -_INT_FLOAT_EDGE < cur < _INT_FLOAT_EDGE \
                and not _finite_number(cur):
            return _where_at(where), cur
    return None


_INT_FLOAT_EDGE = 10 ** 308      # every integer inside it a float holds; one past it, _finite_number decides


def _where_at(where):
    """The path _unservable_number_at kept as links (parent, key, is_index), written out: "a.b[2].c"."""
    keys = []
    while where is not None:
        where, k, idx = where
        keys.append((k, idx))
    at = ""
    for k, idx in reversed(keys):
        at = "%s[%d]" % (at, k) if idx else ("%s.%s" % (at, k) if at else str(k))
    return at or "the value itself"


def _got(x):
    """A refused value as its refusal quotes it: whole, unless it is long - a 400-digit integer or a pasted paragraph
    would bury the name of the field - and then its start and its length."""
    r = repr(x)
    return r if len(r) <= 60 else "%s... (%d characters)" % (r[:40], len(r))


def _check_fields(v, schema, source):
    for path, typ in schema:
        try:
            val = _dig(v, path)
        except KeyError:
            raise ValueError("%s: missing required field '%s'" % (source, path))
        if isinstance(val, bool) or not isinstance(val, typ):
            names = typ.__name__ if isinstance(typ, type) else "/".join(t.__name__ for t in typ)
            raise ValueError("%s: field '%s' must be %s (got %r)" % (source, path, names, val))
        # AN INTEGER PAST A FLOAT'S RANGE IS REFUSED HERE, FIRST (2026-12-06), because every rule after this one does
        # arithmetic on these numbers and that arithmetic RAISES on one: math.isfinite and `+ 1e-9` in validate_vessel
        # itself, float() in apply_vessel - an OverflowError, which nothing that loads a vessel catches.
        if _past_float(val):
            raise ValueError("%s: field '%s' must be a finite number (got %s)" % (source, path, _got(val)))


def _check_finite(v, schema, source):
    """A REQUIRED NUMBER IS A FINITE ONE (2026-12-06): asked LAST, of fields _check_fields has already found, so that a
    rule which refuses a NaN or an infinity in its own words (the waypoint radii, the whole knots, the battery's
    order) still does. The type alone let both through: they ran as the hull's physics, and were served to the page,
    which cannot parse either."""
    for path, typ in schema:
        if typ is not str and not _finite_number(_dig(v, path)):
            raise ValueError("%s: field '%s' must be a finite number (got %s)" % (source, path, _got(_dig(v, path))))


def validate_vessel(v, source="<vessel>"):
    """Raise ValueError with a clear, path-pointed message if v is malformed.

    ⚠ A ValueError IS THE ONLY THING THIS MAY RAISE, AND WHAT IT ACCEPTS apply_vessel MUST TAKE (2026-12-06). Every
    caller - boot_vessel at import, main() for --vessel, POST /api/vessel, the vessel picker's list - catches OSError
    and ValueError and nothing else, on purpose: a fault in the CODE must still show its traceback. So a shape of
    FILE that raised anything else here, or passed here and then raised in apply_vessel, was a traceback at the
    start, a 500 on a switch with the new hull half applied, and one such file failed the picker's list for every
    hull. The audit of that day found these, each now refused in words naming its field: a `maneuvering.coast` that
    is not an object (AttributeError); an integer past a float's range in any number read (OverflowError, from
    float() or math.isfinite()); an infinity or a NaN in speeds_kn.low or .high (OverflowError, and a ValueError
    naming nothing, from the whole-knot arithmetic); a top speed no list of whole knots could hold; and an entry in
    speeds_kn that is not a number (TypeError). tests/speed_knots.py 11-11j ask every field of every shipped file."""
    if not isinstance(v, dict):
        raise ValueError("%s: vessel config must be a JSON object" % source)
    _check_fields(v, _VESSEL_SCHEMA, source)
    # THE WAYPOINT RADII ARE EVERY UNTYPED PLAN'S (the review of 2026-11-30): maneuvering.arrival_radius_m and approach_m
    # are the radius of every plan the operator has not typed (_radii_of), so a 0, a negative, NaN or an infinity here
    # would be flown, served to the page (NaN and Infinity are not JSON) and refused back by check_plan_body on every
    # save - and the page reads anything but a positive number as 2 m (hullRadiusM), so the two ends would part. Refused
    # at load, in words, as the other safety inputs are. AND WITHIN THE RANGE THE LINK FLIES (the review of the review):
    # upload_plan clamps arrival to 1-50 m and approach to 0.5-50 m, so a hull's 0.5 m arrival was flown as 1 m while the
    # page and the plan file said 0.5.
    for key, lo in (("arrival_radius_m", 1.0), ("approach_m", 0.5)):
        a = v["maneuvering"][key]
        if not (math.isfinite(a) and lo <= a <= 50.0):
            raise ValueError("%s: maneuvering.%s must be a number from %g to 50 meters (got %r)" % (source, key, lo, a))
    # OPTIONAL MEASURED AREAS (Andy, 2026-10-09: "fix the DriX windage height in the vessel file", then "fix the DriX
    # underwater lateral area"). Without them a hull's windage is its length, or its beam, times ONE height, and its
    # underwater lateral area its length times its draft - which describe neither a long low hull under a tall narrow
    # mast nor a 2.0 m draft that is a gondola on a slender drop keel. Off iXblue's own dimensioned starboard view the
    # DriX shows the wind about 6.2 m^2 side-on (6.5 with the H-8's additions) and the water 4.2 m^2 below the design
    # waterline, where 7.71 m x 2.0 m said 15.4. Each may be given alone.
    # (A FINITE one, as every number here is since 2026-12-06: an integer past a float's range passed `a > 0` and then
    # raised OverflowError in apply_vessel's float(), and an infinity ran as her windage.)
    for key in ("wind_area_side_m2", "wind_area_front_m2", "underwater_lateral_area_m2"):
        if key in v["hull"]:
            a = v["hull"][key]
            if not _finite_number(a) or not a > 0:
                raise ValueError("%s: hull.%s must be a number > 0 (got %s)" % (source, key, _got(a)))
    # OPTIONAL OVERHEAD (2026-10-12): the hull's height above the water (hull.air_draft_m) and the margin it keeps under a
    # bridge or a cable (planning.overhead_clearance_m). The page holds a span lower than the two together as a
    # keep-out (keepouts.js); absent, a hull has no overhead check. A safety input: a wrong type is refused, not read.
    # (_finite_number, not math.isfinite alone: that RAISES OverflowError on an integer past a float's range.)
    for blk, key in (("hull", "air_draft_m"), ("planning", "overhead_clearance_m")):
        if key in v[blk]:
            a = v[blk][key]
            if not _finite_number(a) or a < 0:
                raise ValueError("%s: %s.%s must be a number >= 0 (got %s)" % (source, blk, key, _got(a)))
    # OPTIONAL SUPERVISION STAND-DOWN (2026-11-02, HONOLULU): how long this hull may run armed with NO browser tab
    # supervising her before the console takes the way off, and whether it does. Absent is the default (see
    # supervisor_lost_setting). A SAFETY INPUT, so a wrong type or an unknown word is REFUSED at load rather than
    # read - a NaN here would compare false against every quiet time and silently never stand her down, which is
    # the shape of fault set_approach's own note records for a NaN approach radius.
    if "supervisor_lost_s" in v["planning"]:
        a = v["planning"]["supervisor_lost_s"]
        if not _finite_number(a) or a <= 0:
            raise ValueError("%s: planning.supervisor_lost_s must be a number > 0 seconds (got %s)" % (source, _got(a)))
    if "supervisor_lost_action" in v["planning"]:
        a = v["planning"]["supervisor_lost_action"]
        if a not in ("pause", "none"):
            raise ValueError("%s: planning.supervisor_lost_action must be \"pause\" (take the way off) or \"none\" "
                             "(alarm only) - got %r. \"hold\" is deliberately not offered: with no page there is no "
                             "certified clear disc, so a hold would command a direct drive with no guard running"
                             % (source, a))
    # THE THREE OPTIONAL BLOCKS apply_vessel READS FORGIVINGLY (2026-12-06): maneuvering.coast, maneuvering.slowdown and
    # planning.roc. A block of these that cannot be read is no coast, no slow-down law, the recovery standoff's own
    # fallback - the honest degrade, and coast.js reads the first two the same way - so what is REFUSED here is only
    # what that reading could not survive:
    #   * a `coast` that is not an object. The reader asks it for its fields, and a number, a word or a list has
    #     none: AttributeError, out of apply_vessel. null, and the key left out, are a hull with no coast datum;
    #   * in any of the three, a number past a float's range. The readers catch the errors a wrong TYPE raises and
    #     not the OverflowError float() raises on one (roc_tracks.default_ship_recovery_m is the third).
    mv = v["maneuvering"]
    if mv.get("coast") is not None and not isinstance(mv["coast"], dict):
        raise ValueError("%s: maneuvering.coast must be an object - from_kn, to_kn and distance_m - or left out, for a "
                         "hull with no coast datum (got %s)" % (source, _got(mv["coast"])))
    for where, blk, keys in (("maneuvering.coast", mv.get("coast"), ("from_kn", "to_kn", "distance_m")),
                             ("maneuvering.slowdown", mv.get("slowdown"), ("idle_kn", "length_m", "lag_s")),
                             ("planning.roc", v["planning"].get("roc"), ("ship_recovery_m",))):
        for key in keys if isinstance(blk, dict) else ():
            if _past_float(blk.get(key)):
                raise ValueError("%s: %s.%s is a number past a float's range (got %s)"
                                 % (source, where, key, _got(blk[key])))
    # The operator selects speed in WHOLE KNOTS between the hull's low and high (apply_vessel), so a hull must have one.
    # (BOTH FINITE, asked before the rounding - 2026-12-06: math.floor and math.ceil RAISE on an infinity, an
    #  OverflowError, and on a NaN high a ValueError that named neither the file nor the field.)
    lo, hi = v["propulsion"]["speeds_kn"]["low"], v["propulsion"]["speeds_kn"]["high"]
    if not (math.isfinite(lo) and math.isfinite(hi) and lo > 0 and math.floor(hi + 1e-9) >= math.ceil(lo - 1e-9)):
        raise ValueError("%s: propulsion.speeds_kn needs low > 0 and a whole knot from low (%r) to high (%r) - speed "
                         "is selected in whole knots" % (source, lo, hi))
    # EVERY ENTRY IN speeds_kn IS A SPEED (2026-12-06): apply_vessel makes a SPEED_KN key of each one, not of the named
    # three alone, so a `source` note or a null beside them was float()'s TypeError or its own nameless ValueError,
    # and "5" or true was quietly a speed. A number, like the three.
    for key, kn in v["propulsion"]["speeds_kn"].items():
        if not _finite_number(kn):
            raise ValueError("%s: propulsion.speeds_kn.%s must be a finite number (got %s) - every entry in speeds_kn "
                             "is a speed she can be ordered at" % (source, key, _got(kn)))
    # OPTIONAL SHAFT AND SPEED ORDER (2026-11-29, Andy: "Generate an interface that allows the user to select speed over
    # ground and allows the SRPM to change in order to achieve the ordered speed"). propulsion.shaft is the hull's shaft
    # RPM against her speed through the water - [rpm, kn] points, both rising, joined by straight lines - and
    # propulsion.speed_order says what the operator's whole knots ARE: "stw" (absent: through the water, as every hull
    # was) or "sog" (over the ground: the simulator changes the RPM to hold them - SimVcu.tick, sog_hold_kn). A hull
    # ordered over the ground needs a shaft, and a shaft must reach the hull's own top speed - else her top has no RPM.
    # A wrong shape is REFUSED, never read: these numbers set the throttle.
    pr = v["propulsion"]
    order = pr.get("speed_order", "stw")
    if order not in ("stw", "sog"):
        raise ValueError("%s: propulsion.speed_order must be \"stw\" (through the water) or \"sog\" (over the ground) - "
                         "got %r" % (source, order))
    if "shaft" in pr:
        sh = pr["shaft"]

        def _num(x):
            # (an integer past a float's range is no RPM either: math.isfinite RAISES on one, and the vessel picker
            # catches a ValueError, not an OverflowError - one such file would have failed the list for every hull)
            try:
                return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)
            except OverflowError:
                return False
        pts = sh.get("points") if isinstance(sh, dict) else None
        if not (isinstance(sh, dict) and _num(sh.get("rpm_idle")) and sh["rpm_idle"] > 0
                and isinstance(pts, list) and len(pts) >= 2
                and all(isinstance(q, list) and len(q) == 2 and _num(q[0]) and _num(q[1]) and q[1] > 0 for q in pts)
                and all(b[0] > a[0] and b[1] > a[1] for a, b in zip(pts, pts[1:]))
                and pts[0][0] >= sh["rpm_idle"]):
            raise ValueError("%s: propulsion.shaft needs rpm_idle > 0 and points: two or more [rpm, kn] pairs, the rpm "
                             "from rpm_idle up and both rising" % source)
        if pts[-1][1] < hi - 1e-6:
            raise ValueError("%s: propulsion.shaft.points stop at %r kn, short of the hull's top speed (%r kn) - her "
                             "top would have no RPM" % (source, pts[-1][1], hi))
    elif order == "sog":
        raise ValueError("%s: propulsion.speed_order \"sog\" needs propulsion.shaft - the RPM is what holds a speed "
                         "over the ground" % source)
    # ... AND NOT MORE WHOLE KNOTS THAN A LIST CAN HOLD (SPEED_HIGH_MAX_KN, where it is defined; 2026-12-06). Asked
    # after the shaft's own rule, which already refuses a top speed its curve does not reach, in its own words.
    if hi > SPEED_HIGH_MAX_KN:
        raise ValueError("%s: propulsion.speeds_kn.high must be at most %g knots (got %s) - every whole knot up to it "
                         "is listed, one selector entry each" % (source, SPEED_HIGH_MAX_KN, _got(hi)))
    # Energy model: power.type selects which sub-block is required. Default
    # "battery" when absent (back-compat with the earliest profiles).
    ptype = v.get("power", {}).get("type", "battery") if isinstance(v.get("power"), dict) else None
    if ptype not in ("battery", "fuel"):
        raise ValueError("%s: power.type must be 'battery' or 'fuel' (got %r)" % (source, ptype))
    if ptype == "battery":
        _check_fields(v, _POWER_BATTERY_SCHEMA, source)
        b = v["power"]["battery_v"]
        if not (b["full"] > b["warn"] > b["crit"] > b["empty"]):
            raise ValueError("%s: power.battery_v must satisfy full > warn > crit > empty" % source)
    else:
        _check_fields(v, _POWER_FUEL_SCHEMA, source)
        f = v["power"]["fuel"]
        if f["capacity_l"] <= 0:
            raise ValueError("%s: power.fuel.capacity_l must be > 0" % source)
        if not (0 <= f["crit_frac"] < f["warn_frac"] <= 1):
            raise ValueError("%s: power.fuel requires 0 <= crit_frac < warn_frac <= 1" % source)
    # ... and every required number a FINITE one (_check_finite: last, so each rule above keeps its own words).
    _check_finite(v, _VESSEL_SCHEMA + (_POWER_BATTERY_SCHEMA if ptype == "battery" else _POWER_FUEL_SCHEMA), source)
    # ... IN ITS RANGE (2026-12-11; the vessel-file audit of 2026-12-07: "a hull.loa_m of -1 loads"). Asked after
    # _check_finite, so a NaN or an infinity is still refused as one. Three of these were faults in the simulator, not
    # only numbers no hull has: a hull_cd of 0 or below, and a length or draft of 0 or below on a hull with no measured
    # underwater area, divide by zero or take the root of a negative in the leeway (SimVcu.tick), and a burn_exp below
    # 0 raises ZeroDivisionError at the first idle tick (0 ** a negative). The rest are numbers that mean nothing below
    # their bound - a negative beam, turn rate, gain or margin - and each is refused in words naming it.
    rng = [("hull.loa_m", 0, False), ("hull.beam_m", 0, False), ("hull.above_water_h_m", 0, False),
           ("hull.draft_m", 0, False), ("hull.wind_cd", 0, True), ("hull.hull_cd", 0, False),
           ("propulsion.speeds_kn.survey", 0, False), ("maneuvering.max_turn_rate_deg_s", 0, False),
           ("maneuvering.lookahead_m", 0, False), ("autopilot.xte_ki_deg", 0, True),
           ("autopilot.xte_i_max_deg", 0, True), ("planning.nogo_buffer_m", 0, True),
           ("planning.under_keel_clearance_m", 0, True)]
    rng += ([("power.drain.idle", 0, True), ("power.drain.load", 0, True)] if ptype == "battery" else
            [("power.fuel.burn_lph_idle", 0, True), ("power.fuel.burn_exp", 0, True)])
    for path, lo, eq in rng:
        a = _dig(v, path)
        if not (a >= lo if eq else a > lo):
            raise ValueError("%s: %s must be a number %s %g (got %s)" % (source, path, ">=" if eq else ">", lo, _got(a)))
    if ptype == "fuel" and not v["power"]["fuel"]["burn_lph_full"] >= v["power"]["fuel"]["burn_lph_idle"]:
        raise ValueError("%s: power.fuel.burn_lph_full must be at least burn_lph_idle (got %s, idle %s)"
                         % (source, _got(v["power"]["fuel"]["burn_lph_full"]), _got(v["power"]["fuel"]["burn_lph_idle"])))
    for key, lim in (("lat", 90.0), ("lon", 180.0)):
        if not -lim <= v["spawn"][key] <= lim:
            raise ValueError("%s: spawn.%s must be from %g to %g degrees (got %s)" % (source, key, -lim, lim,
                                                                                   _got(v["spawn"][key])))
    # ... AND EVERY NUMBER IN THE FILE, read or not, ONE THE PAGE CAN BE SERVED (2026-12-11): the file goes to the page
    # whole (GET /api/vessel), and a NaN or an infinity in a field the console does not read - planning.search, the
    # display block, a note of the operator's own - went out as bare NaN and Infinity, which the page cannot parse.
    # Last, so every field a rule above asks keeps that rule's words.
    bad = _unservable_number_at(v)
    if bad is not None:
        raise ValueError("%s: %s must be a finite number - the vessel file is served to the page as JSON, which has no "
                         "NaN or Infinity (got %s)" % (source, bad[0], _got(bad[1])))
    return v


def vessel_path(vessel_id):
    return os.path.join(VESSELS_DIR, "%s.json" % vessel_id)


def load_vessel(vessel_id):
    """Read + validate vessels/<id>.json. Raises ValueError/OSError on failure."""
    path = vessel_path(vessel_id)
    with open(path, "r", encoding="utf-8") as f:
        try:
            v = json.load(f)
        except ValueError as e:
            raise ValueError("%s: invalid JSON (%s)" % (os.path.basename(path), e))
        except RecursionError:
            # (2026-12-06: brackets nested past the parser's depth are a RecursionError, which is no ValueError - so
            #  that one shape of file was a traceback at every place a vessel is loaded)
            raise ValueError("%s: invalid JSON (nested too deeply to read)" % os.path.basename(path))
    return validate_vessel(v, source=os.path.basename(path))


def list_vessels():
    """[{id,name,class}] for every valid vessels/*.json (invalid ones skipped)."""
    out = []
    try:
        names = sorted(n for n in os.listdir(VESSELS_DIR) if n.endswith(".json"))
    except OSError:
        return out
    for name in names:
        try:
            with open(os.path.join(VESSELS_DIR, name), "r", encoding="utf-8") as f:
                v = json.load(f)
            validate_vessel(v, source=name)
            out.append({"id": v["id"], "name": v["name"], "class": v.get("class", "")})
        except (OSError, ValueError, RecursionError):      # (RecursionError: json.load, on a file nested too deeply)
            continue
    return out


def apply_vessel(v):
    """Publish a validated vessel dict to the module globals SimVcu/UI read."""
    global VESSEL, BATT_FULL_V, BATT_WARN_V, BATT_CRIT_V, BATT_EMPTY_V, SPEED_KN, SPEED_STEPS_KN
    global WP_APPROACH_M, WP_LOOKAHEAD_M, XTE_KI_DEG, XTE_I_MAX_DEG
    global BOAT_LEN_M, BOAT_BEAM_M, BOAT_ABOVE_H, BOAT_DRAFT_M, WIND_CD, HULL_CD
    global WIND_A_SIDE, WIND_A_FRONT, HULL_A_LAT, MAX_TURN_RATE_DEG_S, DRAIN_IDLE, DRAIN_LOAD
    global COAST_LENGTH_M, SLOW_LAW, SHAFT, SOG_KEYS
    global SPAWN_LAT, SPAWN_LON, ARRIVAL_DEFAULT_M, NOGO_BUFFER_DEFAULT_M
    global POWER_TYPE, FUEL_CAPACITY_L, FUEL_BURN_IDLE, FUEL_BURN_FULL, FUEL_BURN_EXP
    global FUEL_WARN_FRAC, FUEL_CRIT_FRAC, UNDER_KEEL_CLEARANCE_M, MIN_NAV_DEPTH_M
    VESSEL = v
    h, p, m, a = v["hull"], v["propulsion"], v["maneuvering"], v["autopilot"]
    pw, pl, sp = v["power"], v["planning"], v["spawn"]
    POWER_TYPE = pw.get("type", "battery")
    if POWER_TYPE == "battery":
        BATT_FULL_V = float(pw["battery_v"]["full"]); BATT_WARN_V = float(pw["battery_v"]["warn"])
        BATT_CRIT_V = float(pw["battery_v"]["crit"]); BATT_EMPTY_V = float(pw["battery_v"]["empty"])
        DRAIN_IDLE = float(pw["drain"]["idle"]); DRAIN_LOAD = float(pw["drain"]["load"])
    else:                                                      # fuel (diesel)
        fu = pw["fuel"]
        FUEL_CAPACITY_L = float(fu["capacity_l"])
        FUEL_BURN_IDLE = float(fu["burn_lph_idle"]); FUEL_BURN_FULL = float(fu["burn_lph_full"])
        FUEL_BURN_EXP = float(fu["burn_exp"])
        FUEL_WARN_FRAC = float(fu["warn_frac"]); FUEL_CRIT_FRAC = float(fu["crit_frac"])
    SPEED_KN = {k: float(pk) for k, pk in p["speeds_kn"].items()}
    # SPEED IS SELECTED IN WHOLE KNOTS (Andy, 2026-10-09: "Change speed selection to knots in integer increments. This
    # is commanded speed that environmental forcing will affect. All ASV's."). The operator's three role speeds are
    # each a whole knot from the hull's LOW rounded up to its HIGH rounded down: a speed the hull has, never below its
    # slowest nor above its top. Each is a key of SPEED_KN beside the named three ("7" -> 7.0), so everything that
    # turns a key into a speed - the sim's throttle, the page's estimates, the turn radius - takes it unchanged.
    # THE NAMED THREE STAY, AND MEAN WHAT THEY MEANT: they are the CONSOLE'S speeds now, not choices on a selector -
    # the guard's LOW, the escape's HIGH, hold_speed_kn's ladder. And every one of them is a COMMANDED speed, through
    # the water: the stream and the wind are added to it, and her speed over the ground is what results.
    lo, hi = SPEED_KN["low"], SPEED_KN["high"]
    SPEED_STEPS_KN = list(range(math.ceil(lo - 1e-9), math.floor(hi + 1e-9) + 1))
    SPEED_KN.update({str(n): float(n) for n in SPEED_STEPS_KN})
    # Published WITH the vessel so the page's selectors offer exactly these: derived here, never written to a file.
    p["speed_steps_kn"] = list(SPEED_STEPS_KN)
    # THE SHAFT, AND WHAT THE WHOLE KNOTS ARE (Andy, 2026-11-29: "Generate an interface that allows the user to select
    # speed over ground and allows the SRPM to change in order to achieve the ordered speed ... This also works with
    # BEN, but not the [small-class boat]. for [the small-class boat] stay with the existing paradigm for now"). This REPLACES, for a hull whose file
    # says propulsion.speed_order "sog", his rule of 2026-10-09 above ("commanded speed that environmental forcing will
    # affect"): on such a hull the OPERATOR'S speeds - the whole knots, SOG_KEYS - are over the ground, and the
    # simulator changes the shaft RPM to hold them against the stream and the wind (SimVcu.tick, sog_hold_kn), as the
    # DriX's own guidance does in its regulated mode (measured: vessels/drix08.json, propulsion.shaft.source).
    # ⚠ THE NAMED THREE STAY THROUGH THE WATER ON EVERY HULL: the guard's LOW, an escape's HIGH and the hold's ladder
    # are the console's own, and everything that reasons about them - the way a slow-down makes against the set, the
    # hold's margin - reasons about a speed through the water. A hull with no speed_order (the small-class boat) has no
    # SOG_KEYS at all and is exactly as it was.
    _sh = p.get("shaft")
    SHAFT = ({"rpm_idle": float(_sh["rpm_idle"]), "pts": [(float(r), float(k)) for r, k in _sh["points"]]}
             if isinstance(_sh, dict) else None)
    SOG_KEYS = (frozenset(str(n) for n in SPEED_STEPS_KN) if SHAFT and p.get("speed_order") == "sog"
                else frozenset())
    WP_APPROACH_M = float(m["approach_m"]); WP_LOOKAHEAD_M = float(m["lookahead_m"])
    MAX_TURN_RATE_DEG_S = float(m["max_turn_rate_deg_s"])
    ARRIVAL_DEFAULT_M = float(m["arrival_radius_m"])
    XTE_KI_DEG = float(a["xte_ki_deg"]); XTE_I_MAX_DEG = float(a["xte_i_max_deg"])
    BOAT_LEN_M = float(h["loa_m"]); BOAT_BEAM_M = float(h["beam_m"])
    BOAT_ABOVE_H = float(h["above_water_h_m"]); BOAT_DRAFT_M = float(h["draft_m"])
    WIND_CD = float(h["wind_cd"]); HULL_CD = float(h["hull_cd"])
    # beam-on and bow/stern-on windage silhouettes (m^2): the hull file's measured areas where it gives them
    # (validate_vessel), else length or beam times its one above-water height
    WIND_A_SIDE = float(h.get("wind_area_side_m2") or BOAT_LEN_M * BOAT_ABOVE_H)
    WIND_A_FRONT = float(h.get("wind_area_front_m2") or BOAT_BEAM_M * BOAT_ABOVE_H)
    # underwater lateral area (m^2), for the leeway drag: the hull file's measured area where it gives one, else
    # length times draft (a full-length plate as deep as the deepest point)
    HULL_A_LAT = float(h.get("underwater_lateral_area_m2") or BOAT_LEN_M * BOAT_DRAFT_M)
    # THE HULL'S COAST LENGTH, or None when this vessel carries no coast datum - which is the
    # honest degrade, and the default: two of the three shipped hulls have none and so do not
    # coast at all.
    #
    # ⚠ HULL_CD AND HULL_A_LAT ABOVE ARE LATERAL QUANTITIES AND ARE NOT THIS. Pressed into
    # service fore-and-aft they give the DriX a 1.6 m stopping distance, out by a factor of
    # fifteen. Nor can Lc be inferred from the hull box: this hull's block coefficient is
    # 0.109 (its 2.0 m "draft" is a slender strut, not a beam of water), so loa*beam*draft
    # overstates the displacement ninefold. It has to be a measurement, and the vessel file
    # says so in its own `source` string.
    _c = m.get("coast") or {}
    try:
        COAST_LENGTH_M = (float(_c["distance_m"]) / math.log(float(_c["from_kn"]) / float(_c["to_kn"]))
                          if float(_c.get("from_kn", 0)) > float(_c.get("to_kn", 0)) > 0
                          and float(_c.get("distance_m", 0)) > 0 else None)
    except (KeyError, TypeError, ValueError, ZeroDivisionError):
        COAST_LENGTH_M = None
    # THE HULL'S IN-GEAR SLOW-DOWN (2026-10-03), the same block and the same refusals as coast.js
    # `slowLaw` - the page's AIS reach and its corner walk read it there, and this model and that
    # walk must shed a commanded speed change the same way or the walk certifies corners she does
    # not fly. Anything that is not a positive, finite idle and length and a finite lag of zero or
    # more is no law: None, and the engine's ramp, exactly as before. REAL NUMBERS ONLY on both
    # sides (not a bool, not a string): float() and JS `+` coerce different sets of strings and
    # lists, and on a hand-edited file the two parted (review; tests/coast_sim.py 15 asks both).
    _s = m.get("slowdown") or {}

    def _real(x):
        return isinstance(x, (int, float)) and not isinstance(x, bool)
    try:
        _ok = (isinstance(_s, dict) and _real(_s.get("idle_kn")) and _real(_s.get("length_m"))
               and (_s.get("lag_s") is None or _real(_s.get("lag_s"))))
        _idle = float(_s["idle_kn"]) if _ok else 0.0
        _lg = float(_s["length_m"]) if _ok else 0.0
        _lag = (0.0 if _s.get("lag_s") is None else float(_s["lag_s"])) if _ok else -1.0
        SLOW_LAW = ({"U": _idle * 0.514444, "Lg": _lg, "lag": _lag}
                    if _ok and all(math.isfinite(x) for x in (_idle, _lg, _lag))
                    and _idle > 0 and _lg > 0 and _lag >= 0 else None)
    except (KeyError, TypeError, ValueError, AttributeError):
        SLOW_LAW = None
    NOGO_BUFFER_DEFAULT_M = float(pl["nogo_buffer_m"])
    UNDER_KEEL_CLEARANCE_M = float(pl["under_keel_clearance_m"])
    MIN_NAV_DEPTH_M = BOAT_DRAFT_M + UNDER_KEEL_CLEARANCE_M   # water shallower than this is nogo
    SPAWN_LAT = float(sp["lat"]); SPAWN_LON = float(sp["lon"])
    # ROC defaults are vessel-dependent too (astern-recovery standoff scales with the
    # hull; the closing check needs the boat's top speed). Re-derived HERE so a LIVE
    # vessel switch updates them - the module-global staleness trap that bit HULL_A_LAT.
    roc_tracks.configure_vessel(v)
    # THE PORT HAS THE LAST WORD on where the sim starts. apply_vessel has just
    # set SPAWN from the hull file; if a port is selected it overrides, because the
    # operator chose a BASE and a BOAT separately and the base is the location.
    apply_port()
    return v


def _asked_vessel(argv):
    """The vessel a command line asks for: `--vessel ID` or `--vessel=ID`, the last one given (as argparse reads it), or
    None. Read by hand because the vessel is applied at IMPORT, before main() has parsed anything (boot_vessel)."""
    asked = None
    args = [a for a in (argv or []) if isinstance(a, str)]
    for i, a in enumerate(args):
        if a == "--vessel" and i + 1 < len(args):
            asked = args[i + 1]
        elif a.startswith("--vessel="):
            asked = a.split("=", 1)[1]
    return asked


def loadable_vessel_ids():
    """Every id `--vessel` can name: each vessels/<id>.json that loads, sorted. The FILE's name is the id asked by."""
    try:
        names = sorted(n[:-5] for n in os.listdir(VESSELS_DIR) if n.endswith(".json"))
    except OSError:
        return []
    out = []
    for vid in names:
        try:
            load_vessel(vid)
            out.append(vid)
        except (OSError, ValueError):
            continue
    return out


def boot_vessel(argv, program="import"):
    """Apply the vessel every module global is read from, at import: the default's - or, ONLY when the default's own
    file cannot be loaded, the one `--vessel` names in `argv`. Returns the default file's fault in words (None when it
    loaded). Raises SystemExit(2), the fault printed and no traceback, when there is no vessel to start on.

    ⚠ A DEFAULT VESSEL FILE THAT CANNOT BE READ USED TO END EVERY START IN A TRACEBACK (Andy, asked 2026-12-05: "Catch
    it, name the field"). This load runs at import and was unguarded: one wrong field in vessels/<default>.json - a
    hand edit, a bad merge - raised out of the module before main() had read an argument, so `--vessel` naming a GOOD
    file died the same way, because the default was loaded first whatever was asked. load_vessel's own message already
    names the file and the field; it is what is said now, without the traceback around it.
      * the command line names another vessel and its file loads: the console starts on THAT hull - the one main()
        was about to switch to - and main() says the default's file is broken;
      * otherwise there is no hull to describe the boat with, and neither the console nor a program that imports
        this module can run without one: the message, the vessels that DO load, and exit 2. An importer gets the
        message in place of the traceback, never a console quietly running on some other hull. The vessels named
        never include the default or a --vessel that has just failed: loadable_vessel_ids only reads and validates,
        so a file that passes and still cannot be applied would be offered as one that loads. (validate_vessel is
        meant to accept only what apply_vessel takes - 2026-12-06, tests/speed_knots.py 11 - so this is the second
        guard, for a shape it misses.)

    `program` SAYS WHO IS STARTING (the review of b664da5; tests/state_dir.py 5g-5i):
      * "worker": one of the console's own chart workers (dispatched at the foot of this file). It reads charts and
        never a hull - its tile and grid were measured identical with no hull applied - so it goes on, and says
        nothing: the console it works for has said the fault. It used to stop here with exit 2, so a console started
        on --vessel over a broken default could read no chart it had not cached. It relies on nothing on the chart
        path reading a hull global: one that did would read the placeholders, and 5g would not see it.
      * "import": a program that imports this module. main() never runs in it, so a fallback to its own command
        line's --vessel is said here, on stderr (its stdout may be parsed), or never.
      * "console": the console itself; main() says the fault."""
    try:
        apply_vessel(load_vessel(DEFAULT_VESSEL_ID))
        return None
    except (OSError, ValueError) as e:
        fault = "the default vessel's file, vessels/%s.json, could not be loaded: %s" % (DEFAULT_VESSEL_ID, e)
    if program == "worker":          # a chart worker reads charts, never a hull: the console it works for said this
        return fault
    asked = _asked_vessel(argv)
    if asked and asked != DEFAULT_VESSEL_ID:
        try:
            apply_vessel(load_vessel(asked))
            if program == "import":      # main() never runs in an importer: it is told here, or never
                print("[vessel] NOTE: %s. Imported on --vessel %s, as this program's own command line asks - not on "
                      "the default." % (fault, asked), file=sys.stderr, flush=True)
            return fault
        except (OSError, ValueError) as e:
            fault += "; and the vessel asked for (--vessel %s) could not be loaded either: %s" % (asked, e)
    good = [vid for vid in loadable_vessel_ids() if vid not in (DEFAULT_VESSEL_ID, asked)]   # those two just failed
    print("ASV console cannot start: %s.\nFix that file, or start on a vessel whose file loads: --vessel ID (%s)."
          % (fault, ("the files that load: " + ", ".join(good)) if good else "no file in vessels/ loads"),
          file=sys.stderr, flush=True)
    raise SystemExit(2)


# Load the default vessel at import so every module global is populated before
# any class method or the mission store reads it. --vessel overrides in main().
load_ports()                      # before the first apply_vessel: the boot spawn
# WHO IS STARTING, for boot_vessel: one of the console's own chart workers (dispatched at the foot of this file by the
# same first argument - a worker flag added there goes here too, or that worker stops on a broken default), the console
# itself (main() says a fault), or a program that imported this module. `__name__` decides the last, so an importer
# whose own first argument is a worker flag is still an importer, and is stopped or told as one.
_BOOT_PROGRAM = (("worker" if sys.argv[1:2] in (["--enc-tile-worker"], ["--enc-grid-worker"]) else "console")
                 if __name__ == "__main__" else "import")
VESSEL_BOOT_FAULT = boot_vessel(sys.argv[1:], _BOOT_PROGRAM)   # None, or why the default's file did not load


# --------------------------------------------------------------------------- #
#  Session recorder (JSONL event log -> future playback)                      #
# --------------------------------------------------------------------------- #
# Append-only, line-delimited JSON recorder for the whole console session. It is
# the single record that a future "playback" mode replays. Two intertwined
# streams land in one time-ordered file:
#   * every COMMAND / SETTING / ACTION - each POST the console receives (arm,
#     upload, start/pause/stop, e-stop, goto/hold/rth/transit, sethome, approach,
#     connect/disconnect, mission edits, comms + water-level settings) with its
#     input body and outcome code. This is the explicit "record everything the
#     operator did" the log exists for; secrets are redacted.
#   * a TELEMETRY / STATE trace - the same state snapshots the browser sees over
#     SSE: a full snapshot on every salient transition (armed/run/behavior/link/
#     note/wp...) plus a slim ~1 Hz motion sample (position/heading/speed/battery)
#     in between, so playback can reconstruct where the boat actually went.
# Works for BOTH the sim and a real VCU link - it taps the Engine/HTTP layer, not
# SimVcu - so "logging in the sim, and by extension the active console" is one and
# the same mechanism. Best-effort by construction: any logging failure is
# swallowed so the recorder can never disturb the C2 path.

def _redact(body):
    """Copy a request body with secrets masked (comms password)."""
    if isinstance(body, dict) and body.get("password"):
        b = dict(body)
        b["password"] = "***"
        return b
    return body


LOG_QUIET_AFTER_S = 600.0        # sim boat home and idle this long -> the recording goes quiet (see SessionLogger)
LOG_QUIET_HOME_M = 25.0          # "home" for that rule: within this of the home point


def _rec_num(v, nd):
    """A number for the record, rounded - or None. ⚠ A NaN LINE IS A LOST LINE: _write serializes with allow_nan, and
    playback's JSON.parse drops a line holding a bare NaN without a word, so every number a NEW record carries is
    made finite here (or by finite_only) before it is written. A bool is not a number here."""
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return None
    f = float(v)
    return round(f, nd) if math.isfinite(f) else None


def _plan_digest(doc):
    """sha256 of a plan's CANONICAL JSON (sorted keys, no spaces): the same plan digests the same whatever wrote it,
    so a `mission` record and a `mission_saved` record can be matched without carrying the body twice. ⚠ Both digest
    the plan AS RESOLVED for the hull in force (_radii_of, 2026-11-30): a radius the operator did not type is the
    hull's, so after a vessel switch, or a restart with another --vessel, the same revision on disk digests
    differently - match a pair by its revision and the hull in force, not by the digest alone."""
    return hashlib.sha256(json.dumps(doc, sort_keys=True, separators=(",", ":"),
                                     default=str).encode("utf-8")).hexdigest()


LOG_PLACES_KEEP = 64                # bases kept in a session's places (the newest): a label, not a history


def place_step(places, kind, rec):
    """WHERE A SESSION RAN, one record at a time (2026-11-10): a `port` record puts its base on `places` (in order; a
    record naming the base already in force again is not a second visit), a `run_start` counts against the base in
    force. ONE rule for the live logger (SessionLogger._note_place) and for a recording read back (_head_places)."""
    if kind == "port":
        pe = rec.get("port") if isinstance(rec.get("port"), dict) else None
        if not pe or not (pe.get("id") or pe.get("name")):
            return
        if places and places[-1]["id"] == pe.get("id"):
            places[-1]["name"] = pe.get("name") or places[-1]["name"]
            return
        places.append({"id": pe.get("id"), "name": pe.get("name"), "runs": 0})
        del places[:-LOG_PLACES_KEEP]
    elif kind == "run_start" and places:
        places[-1]["runs"] += 1


class SessionLogger:
    # top-level state fields whose change marks a "salient" transition worth a
    # full snapshot (vs. a routine motion sample between transitions).
    # ⚠ `berth` IS SALIENT BECAUSE THE RECORDING MUST ANSWER "WHY DID THE CONSOLE NOT ACT"
    # as well as "why did it act". A launch grant standing down against a pier is the console
    # deliberately declining to escape; without it in the snapshot stream a replay shows an
    # alarm, no action and no reason - which is exactly what made the recorded escape frames
    # ambiguous in the first place.
    SALIENT = ("mode", "link", "armed", "estop", "plan_uploaded", "run",
               "autonomy", "behavior", "completion", "wp_index", "wp_total",
               "note", "home", "berth")
    STATE_MIN_INTERVAL = 1.0        # s: cap the between-transition motion trace
    STATE_FULL_INTERVAL = 10.0      # s: a FULL snapshot at least this often, salient or not (playback's cards)
    # `speed_key` rides the motion trace, not just the salient snapshots, so a playback
    # can put COMMANDED speed alongside the speed actually made good. (A live speed change
    # is salient anyway - it sets `note`, which is in SALIENT above - but the trace is what
    # lets you see the boat accelerating onto the new command.)
    # ⚠ THE 1 Hz TRACE CARRIES WHAT DESCRIBES THE MISSION BETWEEN SNAPSHOTS (Andy, 2026-11-05: "add in data that fully
    # describes any given mission"). The set she was carried by, her crab, pitch and roll, the speed she was told, the
    # fuel of a fuel hull (the DriX logged battery_v: null and nothing else) and the sim's own forcing all moved in 10 s
    # steps or not at all. `if k in st` below already leaves out what a frame does not carry, so a real link's frame
    # adds only what it reports. env_set_kn stays THE SUM (tests/currents.py pins it); `forcing` is the split.
    TELEM_FIELDS = ("lat_deg", "lon_deg", "heading_deg", "cog_deg", "sog_kn", "speed_key",
                    "battery_v", "battery_pct", "battery_state", "holding", "laps",
                    "env_set_kn", "env_set_deg", "env_set_src", "crab_deg", "pitch_deg", "roll_deg",
                    "speed_target_kn", "fuel_l", "fuel_pct", "fuel_state", "off_station_m", "drifting", "forcing",
                    # (2026-11-29, a hull with a shaft: what the speed ordered is, her speed through the water, the
                    # shaft RPM ordered for it, and whether an order over the ground is held - SimVcu.tick)
                    "speed_order", "stw_kn", "srpm", "sog_hold",
                    # (the review of 2026-11-29: the tank or pack empty, the propulsion off - SimVcu.tick)
                    "energy_out")
    # ⚠ THE ENVIRONMENT IS ITS OWN STREAM, WRITTEN ON A VALUE CHANGE (2026-11-05). The four blocks were 43% of every
    # logged state and 95% repeats - only their ages ticked. They go into `env` records when a value changes (ages,
    # fetch stamps and page URLs are not values; a monitor_error IS one), in full at the first state after start and
    # after every wake, and the LOGGED state leaves them out. The SSE frame keeps them: the page reads them there.
    ENV_BLOCKS = ("env", "water", "current", "density")
    ENV_KEY_SKIP = ("age_s", "fetched_at", "page", "page_for", "sampled_t")
    # ⚠ A RESAMPLE THAT CHANGED NOTHING STILL SAYS SO, THIS OFTEN (review 2026-11-05). The current is computed again
    # every minute, and near max flood its 2 dp speed holds for 10-20 minutes - no change, no record, so the replay aged
    # the last block from its OWN sample: '12 min', '18 min', where the live card never read past a minute. A block whose
    # sampled_t moved this far past the last one written gets a small record of its own (that block alone, not full).
    ENV_RESAMPLE_LOG_S = 60.0
    ENV_CHECK_S = 1.0               # the change key is looked at no more often than this - never per 4 Hz frame
    # "Active" in the Engine's own vocabulary (idle | running | paused | stopped | complete): a run is under way, or
    # paused and resumable. Station-keeping at a Go-To's end is still `running`, and still that run.
    RUN_ACTIVE = ("running", "paused")
    # ⚠ THE 4 Hz FRAMES AROUND A SAFETY EVENT ARE KEPT (2026-11-05). The guard acts on 4 Hz frames; the log keeps 1 Hz
    # and 10 s, so a guard frame replay (replay_hold.cjs, idx-1/idx/idx+1) had nothing to replay. A ring of slim
    # frames, the last INCIDENT_PRE_S of them, and on a trigger INCIDENT_POST_S more: ONE `incident` record.
    INCIDENT_PRE_S = 60.0
    INCIDENT_POST_S = 30.0
    # ⚠ A TRIGGER INSIDE THE WINDOW EXTENDS IT (review 2026-11-05): an E-STOP 28 s after a guard override kept 2 s of
    # 4 Hz frames, and its own edge was spent. Each joining trigger gets its INCIDENT_POST_S - up to this long after
    # the FIRST, so a storm of triggers cannot hold one window open without end.
    INCIDENT_MAX_POST_S = 120.0
    # (speed_order, stw_kn, sog_hold - 2026-11-29, LAST so a reader by position is undisturbed: the guard's look-ahead
    # branches on the vessel's own speed_order, so a replay of these frames without it walks a different boat. None
    # on a hull with no shaft.)
    INCIDENT_COLS = ("t", "lat", "lon", "hdg", "cog", "sog", "wp_index", "run", "autonomy", "behavior",
                     "env_set_kn", "env_set_deg", "holding", "hold_clear_m", "speed_key", "speed_target_kn",
                     "avoiding", "speed_order", "stw_kn", "sog_hold")
    # the page's own safety episodes, as they arrive at /api/logevent (berth_grant only when the guard took the helm)
    INCIDENT_PAGE_KINDS = ("avoiding", "ais_avoid", "ais_around", "guard_override", "guard_low", "hold_disc")

    def __init__(self, enabled=True, log_dir=LOG_DIR, quiet_after_s=LOG_QUIET_AFTER_S):
        self._lock = threading.Lock()
        # ⚠ QUIET (Andy, 2026-09-25: "once the model is complete and the ASV is back home, wait 10 minutes
        # and stop the simulation so the file does not grow with useless information. Do not log again until
        # a new mission is planned"). A sim boat holding at home writes a telemetry line a second all night
        # for nothing. Engine._log_quiet_watch calls quiet_on() once she has been home and idle for
        # `quiet_after_s`; the routine stream (state, telemetry, the page's client events) then stops and
        # ONE record says so, commands and lifecycle events still land, and wake() - a plan uploaded or
        # saved, any commanded motion - resumes it with a record of its own. The simulation itself keeps
        # running: the console stays ready, and it is the FILE the rule is about. Sim only, by the caller.
        self.quiet = False
        self.quiet_after_s = float(quiet_after_s)
        self._f = None
        self.path = None
        self.session_id = None
        self.enabled = bool(enabled)
        # ⚠ WHERE THIS SESSION RAN (2026-11-10): each base it was at, in order, and how many runs started while it was
        # in force - kept from the records this logger WRITES (`port`, `run_start`, _note_place), so it cannot drift
        # from the file. The playback picker names a recording by it (places_label): it named the base the console
        # BOOTED at, and his overnight Eastport survey - booted at Pago Pago, switched 21 s later - was listed as
        # "pago pago", so he took it for a recording that did not exist.
        self._places = []
        self._last_salient = None
        self._last_state_t = 0.0
        self._last_full_t = 0.0
        # A stream that keyframes reads this: every wake() moves it, so a quiet gap however short is seen (TargetRecorder).
        self.wakes = 0
        # Hooks main() sets, so this class reads no module state of its own and a suite can drive it with stubs:
        # env_extra(blocks) -> {buoys, stations} beside an `env` record; mission_source() -> the plan on disk.
        self.env_extra = None
        self.mission_source = None
        self._env_key = None
        self._env_full_due = True
        self._env_check_t = 0.0
        self._env_sampled = {}      # block -> the sampled_t last written (see ENV_RESAMPLE_LOG_S)
        self._run_lock = threading.Lock()
        self._run = None
        self._runs_closed = False   # end_runs() ran: the disconnect's frames after it start nothing
        self._seq_hi = None         # the highest run_seq seen, and the highest that has ENDED (see _track_run)
        self._seq_ended = None
        self._inc_lock = threading.Lock()
        self._ring = collections.deque()
        self._inc = None
        self._prev_frame = {}
        if self.enabled:
            try:
                os.makedirs(log_dir, exist_ok=True)
                self.session_id = time.strftime("%Y%m%d-%H%M%S")
                self.path = os.path.join(log_dir, "asv_%s.jsonl" % self.session_id)
                # line-buffered append: each event is on disk immediately, so a
                # crash / kill still leaves a complete record up to the last line.
                self._f = open(self.path, "a", encoding="utf-8", buffering=1)
            except OSError:
                self.enabled = False
                self._f = None

    def _write(self, kind, payload, routine=False):
        if not self.enabled or self._f is None:
            return
        if routine and self.quiet:
            return
        rec = {"t": round(time.time(), 3),
               "iso": time.strftime("%Y-%m-%dT%H:%M:%S"),
               "kind": kind}
        if payload:
            rec.update(payload)
        try:
            line = json.dumps(rec, default=str) + "\n"
            with self._lock:
                # ⚠ A ROUTINE RECORD ASKS AGAIN UNDER THE LOCK. The env, targets and incident writers run on threads
                # of their own, and quiet_on() raises the flag BEFORE it writes `log_quiet`: asked here, no routine
                # line can land after that record, whichever thread got the lock first.
                if routine and self.quiet:
                    return
                if self._f is not None:
                    self._f.write(line)
                    self._note_place(kind, rec)
        except (ValueError, TypeError):
            pass
        except OSError as e:
            # ⚠ A LOG THAT CANNOT BE WRITTEN SAYS SO ONCE AND STOPS (the 2026-10-16 review, finding 27): every OSError
            # was swallowed for ever, so a full drive ended the recording silently while the state still said it was on.
            self.enabled = False
            try:
                print("[log] the session log cannot be written (%s): recording stopped at %s" % (e, self.path),
                      file=sys.stderr, flush=True)
            except Exception:               # noqa: BLE001 - a console window that has gone
                pass

    def event(self, kind, **payload):
        """Record a lifecycle marker (session_start/end, connect, disconnect)."""
        self._write(kind, payload)

    def _note_place(self, kind, rec):
        """Under the lock, after `rec` was written: the session's places stepped by it (place_step - the same rule a
        recording's head is read back with, _head_places)."""
        place_step(self._places, kind, rec)

    def places(self):
        """The bases this session has been at so far ([{id, name, runs}], a copy) - the `session_summary` record's, and
        the live recording's label in /api/logs."""
        with self._lock:
            return [dict(p) for p in self._places]

    def routine(self, kind, payload):
        """Record one ROUTINE stream record (env, targets, track_info, incident). ⚠ DROPPED WHILE QUIET, BY THIS CALL:
        event() does not ask, because lifecycle records must land whatever - so a routine writer that used event()
        would bring back the overnight growth the quiet rule exists to stop."""
        self._write(kind, payload, routine=True)

    def command(self, path, body, code, error=None, client=None, rx_t=None, ms=None):
        """Record one received command/setting/action + its outcome.

        ⚠ WHO ASKED, AND WHEN (2026-11-05). `client` is the first 8 characters of the tab's X-ASV-Client - the same cut
        the supervisor_* records make, so a command joins the tab that held the post - `rx_t` the epoch it was received
        and `ms` how long it took. The record's own `t` is stamped AFTER dispatch, which put file order up to 1.74 s
        out of time order (measured); rx_t is the moment the operator's request arrived."""
        p = {"path": path, "body": _redact(body), "code": code}
        if error:
            p["error"] = error
        if client:
            p["client"] = str(client)[:8]
        if rx_t is not None:
            p["rx_t"] = _rec_num(rx_t, 3)
        if ms is not None:
            p["ms"] = _rec_num(ms, 1)
        self._write("command", p)

    def state(self, event):
        """Record a state snapshot: full on any salient transition, else a
        throttled slim motion sample. Called on every Engine state publish."""
        if not self.enabled or self._f is None:
            return
        now = time.time()
        # ⚠ THE RUN BOOKKEEPING COMES BEFORE THE QUIET RETURN. A run cannot START while quiet (a start wakes), but a
        # bookkeeping that depended on the log being awake would lose the end of one that outlived a wake race.
        try:
            self._track_run(event, now)
        except Exception:           # noqa: BLE001 - the recorder never disturbs the C2 path
            pass
        if self.quiet:
            return
        try:
            salient = tuple(event.get(k) for k in self.SALIENT)
        except Exception:
            return
        try:
            self._incident_frame(event, now)
        except Exception:           # noqa: BLE001
            pass
        # ⚠ A FULL SNAPSHOT AT LEAST EVERY STATE_FULL_INTERVAL, salient or not (2026-09-25). Playback
        # populates every card - wind, sea, water, current, comms, ROCs, supervisor - from the last full
        # snapshot at its cursor, and between two salient transitions there used to be none for as long
        # as a run: a replay read the wind the boat launched in all the way home. Ten seconds is the
        # cards' own cadence; the file grows for it, and Andy said that is all right.
        if salient != self._last_salient or (now - self._last_full_t) >= self.STATE_FULL_INTERVAL:
            self._last_salient = salient
            self._last_state_t = now
            self._last_full_t = now
            self._env_check(event, now)
            # the LOGGED copy only: the env stream carries the four blocks (see ENV_BLOCKS); the SSE frame keeps them.
            # ⚠ FINITE, AS THE FRAME IS: _publish sends finite_only(event), and this copy was written raw - one NaN in
            # the status and playback's JSON.parse dropped the whole snapshot the operator's page had shown.
            self._write("state", {"state": finite_only({k: v for k, v in event.items() if k not in self.ENV_BLOCKS})})
        elif (now - self._last_state_t) >= self.STATE_MIN_INTERVAL:
            self._last_state_t = now
            self._env_check(event, now)
            st = event.get("status") or {}
            self._write("telemetry", {
                "run": event.get("run"),
                "wp_index": event.get("wp_index"),
                "status": finite_only({k: st.get(k) for k in self.TELEM_FIELDS if k in st}),
            })

    # -- the environment stream (A9) ------------------------------------------------------------------------------ #
    @classmethod
    def _env_key_of(cls, block):
        if not isinstance(block, dict):
            return block
        return {k: v for k, v in block.items() if k not in cls.ENV_KEY_SKIP}

    def _env_check(self, ev, now):
        """An `env` record when a block's VALUE changed - or in full, after start and after every wake."""
        try:
            if not self._env_full_due and now - self._env_check_t < self.ENV_CHECK_S:
                return
            self._env_check_t = now
            blocks = finite_only({k: ev[k] for k in self.ENV_BLOCKS if isinstance(ev.get(k), dict)})
            if not blocks:
                return
            extra = {}
            if callable(self.env_extra):
                try:
                    extra = finite_only(self.env_extra(blocks) or {})
                except Exception as e:      # noqa: BLE001 - said in the record, never raised into the loop
                    extra = {"error": "%s: %s" % (type(e).__name__, e)}
            key = {k: self._env_key_of(v) for k, v in blocks.items()}
            key["_extra"] = extra
            full = self._env_full_due
            if not full and key == self._env_key:
                self._env_resampled(blocks)
                return
            prev = self._env_key or {}
            changed = sorted(k for k in blocks if prev.get(k) != key[k])
            if prev.get("_extra") != extra:
                changed.append("extra")
            self._env_key = key
            self._env_full_due = False
            self._note_sampled(blocks)
            self._write("env", {"blocks": blocks, "extra": extra, "full": full, "changed": changed}, routine=True)
        except Exception:           # noqa: BLE001 - the recorder never disturbs the C2 path
            pass

    @staticmethod
    def _sampled_of(block):
        s = block.get("sampled_t") if isinstance(block, dict) else None
        return s if isinstance(s, (int, float)) and not isinstance(s, bool) and math.isfinite(s) else None

    def _note_sampled(self, blocks):
        for k, v in blocks.items():
            s = self._sampled_of(v)
            if s is not None:
                self._env_sampled[k] = s

    def _env_resampled(self, blocks):
        """The blocks recomputed with the same value, ENV_RESAMPLE_LOG_S past the last written: one partial record."""
        part = {}
        for k, v in blocks.items():
            s = self._sampled_of(v)
            last = self._env_sampled.get(k)
            if s is not None and (last is None or s - last >= self.ENV_RESAMPLE_LOG_S):
                part[k] = v
        if part:
            self._note_sampled(part)
            self._write("env", {"blocks": part, "extra": {}, "full": False, "changed": [], "resampled": sorted(part)},
                        routine=True)

    # -- runs (A6) ------------------------------------------------------------------------------------------------ #
    @staticmethod
    def _run_frame(ev, st):
        return {"run": ev.get("run"), "note": ev.get("note"), "autonomy": ev.get("autonomy"),
                "behavior": ev.get("behavior"), "wp_index": ev.get("wp_index"), "wp_total": ev.get("wp_total")}

    @staticmethod
    def _energy_of(st):
        """(kind, unit, value) of the gauge this hull uses: a fuel hull's liters, else the pack's percent (volts when
        no percent is reported)."""
        kind = st.get("energy_type") or POWER_TYPE
        if kind == "fuel":
            return "fuel", "L", _rec_num(st.get("fuel_l"), 2)
        pct = _rec_num(st.get("battery_pct"), 2)
        if pct is not None:
            return "battery", "%", pct
        return "battery", "V", _rec_num(st.get("battery_v"), 3)

    def _track_run(self, ev, now):
        """⚠ A RUN HAS A START AND AN END IN THE FILE (2026-11-05). A mission existed in the log only implicitly, and its
        end table only if a chart page was open and awake. `run_seq` names the motion (Engine: a new one for every
        commanded motion, never for a resume or a re-approach), so a new run_seq ends the run before it - superseded -
        and a run leaving running/paused ends in the state it reached. Distance is summed between the fixes seen."""
        if not isinstance(ev, dict):
            return
        seq, run = ev.get("run_seq"), ev.get("run")
        st = ev.get("status") or {}
        # ⚠ MONOTONIC IN run_seq (review 2026-11-05). Frames reach here from the telemetry thread AND every command
        # thread, outside the Engine's lock, so one built before a Go-To bumped run_seq can arrive after it: that ended
        # the new run 'superseded' by the OLD one and opened both again. An older run_seq than one already seen is a
        # late frame, and a run_seq that has ended never opens again (a resume keeps its run_seq but is never ended:
        # paused is active). Engine numbers motions with ints; anything else is taken as it comes.
        num = isinstance(seq, int) and not isinstance(seq, bool)
        with self._run_lock:
            if self._runs_closed:
                return
            if num and self._seq_hi is not None and seq < self._seq_hi:
                return
            if num:
                self._seq_hi = seq
            cur = self._run
            if cur is not None and seq != cur["seq"]:
                # (and WHAT superseded it - this frame is the new run's: the review of 2026-11-29 found the playback
                # saying "SUPERSEDED - <her last note>", which reads as the cause; the note is only where she was)
                self._end_run(cur, dict(cur["last"] or {}, run="superseded"), now, next_run_seq=seq,
                              next_behavior=ev.get("behavior"))
                cur = self._run = None
            active = run in self.RUN_ACTIVE
            if cur is None and active and num and self._seq_ended is not None and seq <= self._seq_ended:
                return                          # a late 'running' frame of a run that has already ended
            if cur is None and active:
                cur = self._run = {"seq": seq, "id": "%s:%s" % (self.session_id, seq), "t0": now, "dist_m": 0.0,
                                   "fix": None, "e": None, "last": None}
                self._write("run_start", {"run_id": cur["id"], "run_seq": seq, "behavior": ev.get("behavior"),
                                          "completion": ev.get("run_completion"), "wp_total": ev.get("wp_total"),
                                          "speed_key": st.get("speed_key"), "vessel_id": ev.get("vessel_id")})
            if cur is None:
                return
            # this frame counts toward the run it belongs to - the one that ENDS it included (its fix, its gauge)
            lat, lon = _rec_num(st.get("lat_deg"), 7), _rec_num(st.get("lon_deg"), 7)
            if lat is not None and lon is not None:
                if cur["fix"] is not None:
                    cur["dist_m"] += _haversine_km(cur["fix"][0], cur["fix"][1], lat, lon) * 1000.0
                cur["fix"] = (lat, lon)
            kind, unit, val = self._energy_of(st)
            if val is not None:
                if cur["e"] is None:
                    cur["e"] = {"kind": kind, "unit": unit, "start": val, "end": val}
                elif cur["e"]["kind"] == kind and cur["e"]["unit"] == unit:
                    cur["e"]["end"] = val
            cur["last"] = self._run_frame(ev, st)
            if not active:
                self._end_run(cur, cur["last"], now)
                self._run = None

    def _end_run(self, cur, frame, now, **extra):
        s = cur.get("seq")
        if isinstance(s, int) and not isinstance(s, bool) and (self._seq_ended is None or s > self._seq_ended):
            self._seq_ended = s
        e = cur.get("e")
        energy = (dict(e, used=_rec_num(e["start"] - e["end"], 2)) if e else None)
        p = {"run_id": cur["id"], "run_seq": cur["seq"], "run": frame.get("run"), "note": frame.get("note"),
             "autonomy": frame.get("autonomy"), "behavior": frame.get("behavior"),
             "dur_s": _rec_num(now - cur["t0"], 1), "dist_m": _rec_num(cur["dist_m"], 1),
             "wp_index": frame.get("wp_index"), "wp_total": frame.get("wp_total"), "energy": energy}
        p.update(extra)
        self._write("run_end", finite_only(p))

    def end_runs(self, why="session_end"):
        """The session is ending: a run still active gets its run_end (run = `why`), an open incident is written as it
        stands. Called before the Engine disconnects, so the run is not first ended as the disconnect's `idle`."""
        with self._run_lock:
            cur, self._run = self._run, None
            self._runs_closed = True
            if cur is not None:
                self._end_run(cur, dict(cur["last"] or {}, run=why), time.time())
        with self._inc_lock:
            inc, self._inc = self._inc, None
        if inc is not None:
            self._write_incident(inc)

    # -- incidents (A11) ------------------------------------------------------------------------------------------ #
    def _incident_frame(self, ev, now):
        st = ev.get("status") or {}
        sup = ev.get("supervisor") or {}
        fr = [round(now, 3), _rec_num(st.get("lat_deg"), 6), _rec_num(st.get("lon_deg"), 6),
              _rec_num(st.get("heading_deg"), 1), _rec_num(st.get("cog_deg"), 1), _rec_num(st.get("sog_kn"), 2),
              ev.get("wp_index"), ev.get("run"), ev.get("autonomy"), ev.get("behavior"),
              _rec_num(st.get("env_set_kn"), 2), _rec_num(st.get("env_set_deg"), 0), bool(st.get("holding")),
              _rec_num(st.get("hold_clear_m"), 1), st.get("speed_key"), _rec_num(st.get("speed_target_kn"), 2),
              bool(isinstance(sup, dict) and sup.get("avoiding")),
              st.get("speed_order"), _rec_num(st.get("stw_kn"), 2), st.get("sog_hold")]
        p = self._prev_frame
        aut = ev.get("autonomy")
        fired = []
        if p is None:
            pass                                # the first frame after a wake seeds the edges (see wake)
        else:
            if ev.get("estop") and not p.get("estop"):
                fired.append("estop")
            if aut in ("failsafe", "e-stop") and aut != p.get("autonomy"):
                fired.append("autonomy:" + aut)
            if ev.get("loop_fault") and not p.get("loop_fault"):
                fired.append("loop_fault")
            if ev.get("supervisor_held") and not p.get("supervisor_held"):
                fired.append("supervisor_stand_down")
        self._prev_frame = {"estop": bool(ev.get("estop")), "autonomy": aut,
                            "loop_fault": bool(ev.get("loop_fault")), "supervisor_held": bool(ev.get("supervisor_held"))}
        done = None
        with self._inc_lock:
            self._ring.append(fr)
            while self._ring and self._ring[0][0] < now - self.INCIDENT_PRE_S:
                self._ring.popleft()
            if self._inc is not None:
                self._inc["post"].append(fr)
            for name in fired:
                self._incident_open(name, now)
            if self._inc is not None and now >= self._inc["until"]:
                done, self._inc = self._inc, None
        if done is not None:
            # ⚠ SERIALIZED OFF THE TELEMETRY THREAD: ~360 frames is a few tens of KB of JSON, and this is the loop
            # the guard's frames come from.
            threading.Thread(target=self._write_incident, args=(done,), daemon=True).start()

    def _incident_open(self, name, now):
        """Under _inc_lock. One open window at a time; a trigger inside it joins it."""
        if self._inc is None:
            self._inc = {"first": name, "fired": [[round(now, 3), name]], "t0": now, "until": now + self.INCIDENT_POST_S,
                         "pre": [f for f in self._ring if f[0] >= now - self.INCIDENT_PRE_S], "post": []}
        else:
            self._inc["fired"].append([round(now, 3), name])
            self._inc["until"] = min(self._inc["t0"] + self.INCIDENT_MAX_POST_S,
                                     max(self._inc["until"], now + self.INCIDENT_POST_S))

    def incident_trigger(self, kind, data=None, now=None):
        """A page safety episode arrived at /api/logevent: open (or join) the incident window. Quiet-gated: the
        page's events are dropped while quiet, and so is what they would trigger. `now` is the frames' clock (a suite's)."""
        if not self.enabled or self.quiet:
            return
        if not (kind in self.INCIDENT_PAGE_KINDS
                or (kind == "berth_grant" and isinstance(data, dict) and data.get("event") == "helm_taken")):
            return
        with self._inc_lock:
            self._incident_open(kind if kind != "berth_grant" else "berth_grant:helm_taken",
                                time.time() if now is None else now)

    def _write_incident(self, inc):
        names = []
        for _t, n in inc["fired"]:
            if n not in names:
                names.append(n)
        p = {"trigger": inc["first"], "triggers": names, "fired": inc["fired"],
             "cols": list(self.INCIDENT_COLS), "frames": inc["pre"] + inc["post"],
             "pre_s": self.INCIDENT_PRE_S, "post_s": self.INCIDENT_POST_S}
        if inc.get("cut"):
            p["cut"] = inc["cut"]               # the window was closed early - by the log going quiet
        self._write("incident", p, routine=True)

    def quiet_on(self, reason):
        """Stop the routine stream until wake(). One record marks the pause so a reader of the file
        knows the silence is deliberate and what ends it."""
        if self.quiet or not self.enabled:
            return
        # ⚠ AN OPEN INCIDENT IS WRITTEN NOW, AS IT STANDS (review 2026-11-05) - before the flag, while a routine record
        # still lands. Left open, its window could not reach `until` (no frames while quiet): it was written at the wake,
        # hours on, with a frame from the far side of the gap - or dropped, when the console ended quiet.
        with self._inc_lock:
            inc, self._inc = self._inc, None
            self._ring.clear()
        if inc is not None:
            inc["cut"] = "log_quiet"
            self._write_incident(inc)
        # the flag FIRST: a routine writer on another thread asks it under the write lock (see _write)
        self.quiet = True
        self._write("log_quiet", {"reason": reason,
                                  "resumes": "when a mission is planned or saved, or the boat is commanded"})

    def wake(self, reason):
        """Resume the routine stream. The first frame after the pause is a full snapshot again - and the environment,
        the targets (wakes) and the plan on disk are written in full again, so a reader may start at the resume."""
        if not self.quiet:
            return
        self.quiet = False
        self._last_salient = None
        self._env_full_due = True
        # ⚠ THE EDGES ARE RE-SEEDED, NOT FIRED (review 2026-11-05): no frame reaches _incident_frame while quiet, so the
        # last one seen is from before the gap - an E-STOP latched at the dock while quiet fired an 'estop' incident at
        # the wake, hours after it was pressed. The first frame after a wake seeds; and the ring starts empty, so a
        # post-wake incident never takes pre-quiet frames as its `pre`.
        with self._inc_lock:
            self._ring.clear()
        self._prev_frame = None
        self.wakes += 1
        self._write("log_resume", {"reason": reason})
        # ⚠ THE PLAN IS READ OFF THIS THREAD: wake() is called under Engine._lock (upload, start, route), and a
        # 65-140 KB plan file read there would stall every command behind it.
        if callable(self.mission_source):
            threading.Thread(target=self.write_mission, args=("log_resume",), daemon=True).start()

    def write_mission(self, why):
        """A `mission` record: the plan on disk as the console reads it, with its digest - or {error}, never a raise."""
        src = self.mission_source
        if not callable(src):
            return
        try:
            m = src()
            p = {"why": why, "rev": m.get("rev") if isinstance(m, dict) else None, "sha256": _plan_digest(m),
                 "mission": finite_only(m)}
        except Exception as e:      # noqa: BLE001 - MissionUnavailable and the rest: said, never a failed boot
            p = {"why": why, "error": "%s: %s" % (type(e).__name__, e)}
        self._write("mission", p)

    def close(self):
        with self._lock:
            if self._f is not None:
                try:
                    self._f.close()
                except OSError:
                    pass
                self._f = None


# The live recorder. Created in main() (so --help / --fetch-charts don't spawn a
# log file); None-guarded everywhere it is used.
LOG = None


# --------------------------------------------------------------------------- #
#  Mission store (waypoints + planned survey lines + run params)              #
# --------------------------------------------------------------------------- #
# Shared with the browser and persisted across restarts so a plan made at the
# dock is there at sea. `arrival_radius_m` and `speed` are the run parameters the
# VCU route plan needs: arrival radius the hull's own unless the operator typed one
# (see _RADII), speed one of Low / Survey / High.
_mission_lock = threading.RLock()     # the READS hold it too - see _read_mission_file


def _completion_value(v):
    """An end-of-plan value, validated (rth when it is not one of the four). Reads nothing, writes nothing."""
    return v if v in ("complete", "loiter", "repeat", "rth") else "rth"


def _cache_plan_completion(v):
    """Validate an end-of-plan value and refresh the cache. Every mission read and write
    funnels through here, so `plan_completion()` cannot drift from what is on disk."""
    global _PLAN_COMPLETION
    _PLAN_COMPLETION = _completion_value(v)
    return _PLAN_COMPLETION


# --------------------------------------------------------------------------- #
#  SPEED BY ROLE: transit, turn, survey                                        #
# --------------------------------------------------------------------------- #
# Andy, 2026-08-31: "Vessel speed should be selectable for various modes. Allow
# separate speed selection for transits, turns, and survey. These values may be
# temporarily over-ridden for safety of vessel situations."
#
# A survey run is three different jobs and they do not want the same speed. The
# coverage lines want the speed the SENSOR is specified at; the reversals between
# them want a speed whose turn radius the hull can hold - and a slower turn reaches
# LESS FAR outboard, which is exactly what the wharf incident earlier the same day
# was about; the transits out and home want whatever wastes least time.
#
# ⚠ `speeds` IS THE OPERATOR'S SETTING, AND `speed` BESIDE IT IS WHAT THE BOAT IS
# COMMANDED RIGHT NOW. Two fields on purpose. The console GOVERNS speed as the run
# moves between the three jobs and the clearance guard overrides all of it, so the
# commanded value changes several times a minute; folding that back into the
# operator's setting is the "two places holding one intent" fault this repo already
# learned from the completion field (see plan_completion), and here it would quietly
# eat the operator's choice.
SPEED_ROLES = ("transit", "turn", "survey")

# THE NO-WAKE SPEED (Andy, 2026-11-20: "ASV speed reductions though no wake zones should be anchored on actual vessel
# speed rather than the 'low' state"): the knots a speed zone with no number is flown at - the plan's `no_wake_kn`, the
# page's own (static/js/speedzones.js NO_WAKE_DEFAULT_KN, noWakeKnOf). A save with a bad one is refused
# (check_plan_body); a file holding a bad one or none reads as the default.
NO_WAKE_DEFAULT_KN = 5.0
NO_WAKE_MAX_KN = 30.0


def _no_wake_kn(v):
    """The plan's No-wake speed, knots to a tenth: what it holds if that is a speed in (0, NO_WAKE_MAX_KN], else the
    default."""
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or not 0 < v <= NO_WAKE_MAX_KN:
        return NO_WAKE_DEFAULT_KN
    return round(float(v), 1)


def speed_step_key(kn):
    """The operator's whole-knot speed nearest `kn` knots, inside the hull's range, as its SPEED_KN key ("7"), or
    None on a hull with no steps. Halves round up (4.5 kn becomes 5), then the range holds it: BEN's 5.5 kn survey
    speed rounds to 6 and is held to her top whole knot, 5."""
    if not SPEED_STEPS_KN or kn is None:
        return None
    return str(min(max(int(math.floor(float(kn) + 0.5)), SPEED_STEPS_KN[0]), SPEED_STEPS_KN[-1]))


def _speed_kn_of(v):
    """Knots for a speed as a plan file holds it: a key this hull has, or a bare number - which is what another hull's
    whole-knot key is to this one. None for anything else."""
    if isinstance(v, str) and v in SPEED_KN:
        return SPEED_KN[v]
    if isinstance(v, bool) or not isinstance(v, (str, int, float)):
        return None
    try:
        kn = float(v)
    except ValueError:
        return None
    return kn if math.isfinite(kn) and kn > 0 else None


def speed_txt(key):
    """A speed key as the operator reads it: a whole knot is "7 kn"; a named speed gives its name and its knots."""
    kn = SPEED_KN.get(key)
    if kn is None:
        return str(key)
    return "%d kn" % kn if str(key).isdigit() else "%s (%.1f kn)" % (key, kn)


def _norm_speeds(raw, fallback="survey"):
    """Three role speeds, each one of the hull's WHOLE-KNOT speeds (apply_vessel).

    A role holding anything else is moved to the whole knot nearest it: a named speed from a plan saved before
    2026-10-09 (Low / Survey / High were the choices then), another hull's knot after a vessel switch ("10" on a boat
    whose top is 6 becomes "6"). A role with nothing usable takes the legacy single `speed`, so all three start where
    the one used to be. The named speeds that are not whole knots move: BEN's survey and high 5.5 -> 5 (her top whole
    knot), the small-class hull's low 1.5 -> 2 (its slowest) and the EM2040's high 11.5 -> 11 (its top one).
    A hull with no steps (a test that installs a bare SPEED_KN) keeps the named keys, as before.
    """
    out = {}
    for role in SPEED_ROLES:
        v = (raw or {}).get(role)
        if SPEED_STEPS_KN:
            kn = _speed_kn_of(v)
            kn = kn if kn is not None else _speed_kn_of(fallback)
            out[role] = speed_step_key(kn if kn is not None else SPEED_KN.get("survey"))
        else:
            out[role] = v if (isinstance(v, str) and (not SPEED_KN or v in SPEED_KN)) else fallback
    return out


class MissionUnavailable(Exception):
    """The plan file is there but cannot be read as a plan right now - locked past every retry,
    or not a JSON object. Deliberately NOT an empty plan: see _read_mission_file."""


class PlanRefused(ValueError):
    """A body posted as the plan that is not one - refused in words, nothing written (review #10)."""


class PlanConflict(Exception):
    """A save made to an older revision of the plan than the one on disk (review #10)."""

    def __init__(self, msg, rev):
        super().__init__(msg)
        self.rev = rev


def _is_position(p):
    # (_finite_number, not math.isfinite: that RAISES OverflowError on an integer past a float's range, which json
    #  reads exactly - a 500 naming the exception where a position that is not one is refused in words. 2026-12-11,
    #  tests/mission_store.py 22)
    return (isinstance(p, dict)
            and all(_finite_number(p.get(k)) for k in ("lat", "lon"))
            and -90.0 <= p["lat"] <= 90.0 and -180.0 <= p["lon"] <= 180.0)


def check_plan_body(m):
    """Refuse a posted plan that is not a plan, BEFORE anything is written (review #10, 2026-09-14).

    POST /api/mission saved whatever arrived: an unreadable body came back from _read_json as {},
    and {} was written as an EMPTY PLAN over the real one - the one outcome review #5 spent a
    whole item making impossible on the READ side. A plan now has to carry its waypoints list (an
    explicitly empty list is a real edit - CLR PLAN - and is saved), every waypoint, line end and
    boundary vertex has to be a position, and the numeric settings have to be numbers."""
    if not isinstance(m, dict) or not isinstance(m.get("waypoints"), list):
        raise PlanRefused("a plan must carry its list of waypoints - nothing was saved (an empty or "
                          "unreadable body is never saved as an empty plan)")
    for i, w in enumerate(m["waypoints"]):
        if not _is_position(w):
            raise PlanRefused("waypoint %d is not a position (%r) - nothing was saved" % (i + 1, w))
    lines = m.get("lines")
    if lines is not None:
        if not isinstance(lines, list):
            raise PlanRefused("the plan's survey lines are not a list - nothing was saved")
        for i, ln in enumerate(lines):
            if not (isinstance(ln, dict) and _is_position(ln.get("a")) and _is_position(ln.get("b"))):
                raise PlanRefused("survey line %d is missing a position at one end - nothing was saved" % (i + 1))
    boundary = m.get("boundary")
    if boundary is not None and not (isinstance(boundary, list) and all(_is_position(p) for p in boundary)):
        raise PlanRefused("the survey-area boundary is not a list of positions - nothing was saved")
    _check_surveys(m)
    _check_breaks(m)
    _check_strikes(m)
    _check_passage(m)
    for k in ("arrival_radius_m", "approach_radius_m", "buffer_m", "min_depth_m", "lead_in", "lead_out"):
        v = m.get(k)
        if v is not None and (not _finite_number(v) or v < 0):      # (overflow-safe: mission_store.py 22)
            raise PlanRefused("%s must be a finite, non-negative number (got %s) - nothing was saved" % (k, _got(v)))
    for k in ("arrival_radius_set", "approach_radius_set"):   # the operator typed it, or the hull's (_radii_of)
        v = m.get(k)
        if v is not None and not isinstance(v, bool):
            raise PlanRefused("%s must be true or false (got %r) - nothing was saved" % (k, v))
    v = m.get("no_wake_kn")
    if v is not None and (not _finite_number(v) or not 0 < v <= NO_WAKE_MAX_KN):
        raise PlanRefused("no_wake_kn must be a speed in knots over 0 and at most %g (got %s) - nothing was saved"
                          % (NO_WAKE_MAX_KN, _got(v)))
    rev = m.get("rev")
    if rev is not None and (isinstance(rev, bool) or not isinstance(rev, int) or rev < 0):
        raise PlanRefused("rev must be the revision of the plan this edit was made to (got %r) - "
                          "nothing was saved" % (rev,))


SURVEY_ID_MAX = 32          # characters in a survey's id - the page's own bound (static/js/surveys.js)
SURVEY_NAME_MAX = 120
SURVEY_DEFERRED_MAX = 2000  # runs of the lines a survey's window deferred - the page's own cap (asv.html deferredRecord)


BREAKS_MAX = 3              # survey break-offs a plan keeps, newest first (the page keeps one per survey)
BREAK_ROUTE_MAX = 20000     # waypoints in a break-off's remainder - the console's own route bound (route_max_wpts)


def _finite_num(v):
    # (the vessel file's own test, overflow-safe: math.isfinite RAISES on an integer past a float's range - the
    #  vessel-file audit of 2026-12-07; fixed 2026-12-11, tests/mission_store.py 22)
    return _finite_number(v)


def _check_breaks(m):
    """THE SURVEYS BROKEN OFF FOR A RETURN HOME (Andy, 2026-10-11: "When an ASV breaks off a survey to RTH for refueling
    the survey departure point must be recorded. On refuel, the option to regain the survey from the break off point
    minus 100m for overlap coverage must be presented."). The page records each break-off on the PLAN - so a page
    reloaded, or a console restarted, while she is refueled still offers Continue - as {id, t, why, sv, no, name,
    line_no, line: {a, b, along, fwd} or null, at, route: [the waypoints she had still to fly], level, unit}.

    TYPES ONLY, as the surveys are checked: every position a position, every number finite, every text short, the
    remainder a non-empty list no longer than the console flies, and no more than BREAKS_MAX of them. What the page
    does with a record (which survey it names, whether she has been refueled) is the page's."""
    breaks = m.get("breaks")
    if breaks is None:
        return
    if not isinstance(breaks, list) or len(breaks) > BREAKS_MAX:
        raise PlanRefused("the plan's survey break-offs must be a list of at most %d - nothing was saved" % BREAKS_MAX)
    for i, b in enumerate(breaks):
        if not isinstance(b, dict):
            raise PlanRefused("survey break-off %d is not a record - nothing was saved" % (i + 1))
        route = b.get("route")
        if not (isinstance(route, list) and 0 < len(route) <= BREAK_ROUTE_MAX and all(_is_position(w) for w in route)):
            raise PlanRefused("survey break-off %d's remainder is not a list of 1 to %d positions - nothing was saved"
                              % (i + 1, BREAK_ROUTE_MAX))
        if b.get("at") is not None and not _is_position(b.get("at")):
            raise PlanRefused("survey break-off %d's position is not a position - nothing was saved" % (i + 1))
        ln = b.get("line")
        if ln is not None and not (isinstance(ln, dict) and _is_position(ln.get("a")) and _is_position(ln.get("b"))
                                   and _finite_num(ln.get("along")) and ln.get("fwd") in (1, -1)):
            raise PlanRefused("survey break-off %d's line is not {a, b, along, fwd} - nothing was saved" % (i + 1))
        for k in ("id", "why", "sv", "name", "unit"):
            v = b.get(k)
            if v is not None and not (isinstance(v, str) and len(v) <= SURVEY_NAME_MAX):
                raise PlanRefused("survey break-off %d's %s must be text of at most %d characters - nothing was saved"
                                  % (i + 1, k, SURVEY_NAME_MAX))
        for k in ("t", "level", "no", "line_no"):
            v = b.get(k)
            if v is not None and not _finite_num(v):
                raise PlanRefused("survey break-off %d's %s must be a finite number (got %r) - nothing was saved"
                                  % (i + 1, k, v))


STRIKES_MAX = 12            # struck-coverage records a plan keeps, newest first (the page's bankStrike)
STRIKE_WPS_MAX = 2000       # waypoints one struck stretch may name


def _check_strikes(m):
    """COVERAGE STRUCK FOR A VESSEL SITTING ON IT (Andy, 2026-11-04, the pier convergence: "the ASV should abandon
    this section of the survey and proceed on to the rest"). The page banks each forward-strike on the PLAN - so a
    page reloaded, or a console restarted, still knows what was abandoned and why - as {id, t, n, m, lines, by,
    wps: [the struck waypoints]}. TYPES ONLY, as the break-offs are checked; what a record means is the page's."""
    strikes = m.get("strikes")
    if strikes is None:
        return
    if not isinstance(strikes, list) or len(strikes) > STRIKES_MAX:
        raise PlanRefused("the plan's struck-coverage records must be a list of at most %d - nothing was saved" % STRIKES_MAX)
    for i, s in enumerate(strikes):
        if not isinstance(s, dict):
            raise PlanRefused("struck-coverage record %d is not a record - nothing was saved" % (i + 1))
        wps = s.get("wps")
        if not (isinstance(wps, list) and 0 < len(wps) <= STRIKE_WPS_MAX and all(_is_position(w) for w in wps)):
            raise PlanRefused("struck-coverage record %d's waypoints are not a list of 1 to %d positions - nothing was saved"
                              % (i + 1, STRIKE_WPS_MAX))
        v = s.get("id")
        if v is not None and not (isinstance(v, str) and len(v) <= SURVEY_NAME_MAX):
            raise PlanRefused("struck-coverage record %d's id must be text of at most %d characters - nothing was saved"
                              % (i + 1, SURVEY_NAME_MAX))
        for k in ("t", "n", "m"):
            v = s.get(k)
            if v is not None and not _finite_num(v):
                raise PlanRefused("struck-coverage record %d's %s must be a finite number (got %r) - nothing was saved"
                                  % (i + 1, k, v))
        ln = s.get("lines")
        if ln is not None and not (isinstance(ln, list) and len(ln) <= STRIKE_WPS_MAX and all(_finite_num(x) for x in ln)):
            raise PlanRefused("struck-coverage record %d's lines must be a list of numbers - nothing was saved" % (i + 1))
        by = s.get("by")
        if by is not None and not (isinstance(by, list) and len(by) <= 64
                                   and all(isinstance(x, str) and len(x) <= 200 for x in by)):
            raise PlanRefused("struck-coverage record %d's vessels must be a list of short texts - nothing was saved" % (i + 1))


PASSAGE_SECTIONS_MAX = 600          # sections of a passage the plan keeps (~20 km each: 12,000 km)
PASSAGE_VIA_MAX = 2000              # turning points one section keeps
PASSAGE_POINTS_MAX = 200            # the drawn points of a passage
PASSAGE_STATES = ("ready", "running", "holding", "at_port", "diverting", "diverted", "stopped", "done")


def _check_passage(m):
    """THE PASSAGE BEING SAILED (Andy, 2026-10-12: "Step 5" of the long-transit plan). The page keeps the passage it is
    sailing on the PLAN - so a page reloaded, or a console restarted, mid-passage still knows which section she is on,
    where she left it, and what Continue does - as {id, t, kn, floor_m, points: [{lat, lon, port, t}], sections:
    [{from, to, via, end, port, lengthM, water_m, water}], state, sent, sec, base, end, route, breakoff: {sec, at, t,
    why, port} or null, note}; the way home along one (step 6) adds kind "rth", path, home, homeEnd and from.

    TYPES ONLY, as the break-offs are checked: positions positions, numbers finite, text short, the lists bounded, the
    state one the page knows. What the page does with it is the page's."""
    P = m.get("passage")
    if P is None:
        return
    def bad(what):
        raise PlanRefused("the plan's passage: %s - nothing was saved" % what)
    if not isinstance(P, dict):
        bad("not a record")
    if P.get("state") not in PASSAGE_STATES:
        bad("its state must be one of %s" % ", ".join(PASSAGE_STATES))
    pts = P.get("points")
    if not (isinstance(pts, list) and 1 < len(pts) <= PASSAGE_POINTS_MAX and all(_is_position(q) for q in pts)):
        bad("its points must be 2 to %d positions" % PASSAGE_POINTS_MAX)
    def sections(secs, what, ends):
        if not (isinstance(secs, list) and 0 < len(secs) <= PASSAGE_SECTIONS_MAX):
            bad("its %ss must be a list of 1 to %d" % (what, PASSAGE_SECTIONS_MAX))
        for i, c in enumerate(secs):
            if not (isinstance(c, dict) and _is_position(c.get("from")) and _is_position(c.get("to"))):
                bad("%s %d has no from and to" % (what, i + 1))
            via = c.get("via")
            if not (isinstance(via, list) and len(via) <= PASSAGE_VIA_MAX and all(_is_position(q) for q in via)):
                bad("%s %d's turning points are not a list of at most %d positions" % (what, i + 1, PASSAGE_VIA_MAX))
            if c.get("end") not in ends:
                bad("%s %d must end at %s" % (what, i + 1, " or ".join("a " + e for e in ends)))
            for k in ("port", "lengthM", "water_m"):
                if c.get(k) is not None and not _finite_num(c.get(k)):
                    bad("%s %d's %s must be a finite number" % (what, i + 1, k))
            if c.get("water") is not None and not (isinstance(c.get("water"), str) and len(c.get("water")) <= 400):
                bad("%s %d's water must be text of at most 400 characters" % (what, i + 1))
    # THE WAY HOME ALONG A PASSAGE (step 6, 2026-10-12): kind "rth", its sections home ending at "home", the passage
    # it goes home along (`path`, that passage's own sections), home, which end of it home is at, and where it left it.
    if P.get("kind") not in (None, "rth"):
        bad("its kind must be rth or none")
    sections(P.get("sections"), "section", ("hold", "port", "home") if P.get("kind") == "rth" else ("hold", "port"))
    if P.get("kind") == "rth":
        sections(P.get("path"), "passage section", ("hold", "port"))
        if not _is_position(P.get("home")):
            bad("its home is not a position")
        if P.get("homeEnd") not in ("start", "end"):
            bad("its homeEnd must be start or end")
        fr = P.get("from")
        if not (isinstance(fr, dict) and isinstance(fr.get("id"), str) and len(fr["id"]) <= 400 and _finite_num(fr.get("sec"))):
            bad("its from must name the passage it left and the section")
    route = P.get("route")
    if route is not None and not (isinstance(route, list) and len(route) <= ROUTE_MAX_WPTS
                                  and all(_is_position(w) for w in route)):
        bad("its route is not a list of at most %d positions" % ROUTE_MAX_WPTS)
    if P.get("end") is not None and not _is_position(P.get("end")):
        bad("its end is not a position")
    bo = P.get("breakoff")
    if bo is not None:
        if not (isinstance(bo, dict) and _is_position(bo.get("at"))):
            bad("its break-off has no position")
        if bo.get("port") is not None and not _is_position(bo.get("port")):
            bad("its break-off's port is not a position")
        if bo.get("to") is not None and not _is_position(bo.get("to")):
            bad("its break-off's hold point is not a position")
        for k in ("sec", "t"):
            if bo.get(k) is not None and not _finite_num(bo.get(k)):
                bad("its break-off's %s must be a finite number" % k)
        if bo.get("why") is not None and not (isinstance(bo.get("why"), str) and len(bo.get("why")) <= SURVEY_NAME_MAX):
            bad("its break-off's why must be short text")
    for k in ("t", "kn", "floor_m", "sent", "sec", "base"):
        if P.get(k) is not None and not _finite_num(P.get(k)):
            bad("its %s must be a finite number (got %r)" % (k, P.get(k)))
    for k in ("id", "note"):
        v = P.get(k)
        if v is not None and not (isinstance(v, str) and len(v) <= 400):
            bad("its %s must be text of at most 400 characters" % k)


def _is_survey_id(v):
    return isinstance(v, str) and 0 < len(v) <= SURVEY_ID_MAX


def _check_surveys(m):
    """The plan's SURVEYS and the tags that name them (sequenced surveys, phase 1, 2026-10-02) are what they claim, or
    nothing is saved. `surveys` lists them in run order, each with an id and a whole-number `no` - the survey's number,
    which stays with it - both unique; a name, a pattern (its corners positions, its alignment 0-2) and `punched` are
    optional, and so is `turn_r_m`, the radius its punch built the turns at (a positive number of meters; the page's
    turn-speed check reads it). A line or waypoint may carry `sv`, its survey's id.

    TYPES ONLY, deliberately. Whether the tags name listed surveys and sit together is the PAGE's to judge on load
    (normalizeSurveys), and a plan that fails it is flown as ONE survey - the plan as it was before surveys were kept -
    rather than refused here: the grouping decides how lines are counted and labeled, the positions decide where the
    boat goes, and only the positions are worth refusing an operator's save over."""
    surveys = m.get("surveys")
    if surveys is not None:
        if not isinstance(surveys, list):
            raise PlanRefused("the plan's surveys are not a list - nothing was saved")
        ids, nos = set(), set()
        for i, s in enumerate(surveys):
            if not isinstance(s, dict):
                raise PlanRefused("survey record %d is not a survey - nothing was saved" % (i + 1))
            sid, no = s.get("id"), s.get("no")
            if not _is_survey_id(sid):
                raise PlanRefused("survey record %d has no usable id (%r) - nothing was saved" % (i + 1, sid))
            if isinstance(no, bool) or not isinstance(no, int) or no < 1:
                raise PlanRefused("survey %s's number must be a whole number from 1 (got %r) - nothing was saved"
                                  % (sid, no))
            if sid in ids or no in nos:
                raise PlanRefused("two surveys share the id %s or the number %d - nothing was saved" % (sid, no))
            ids.add(sid)
            nos.add(no)
            name = s.get("name")
            if name is not None and not (isinstance(name, str) and len(name) <= SURVEY_NAME_MAX):
                raise PlanRefused("survey %s's name must be text of at most %d characters - nothing was saved"
                                  % (sid, SURVEY_NAME_MAX))
            pat = s.get("pattern")
            if pat is not None:
                if not isinstance(pat, dict):
                    raise PlanRefused("survey %s's pattern is not a pattern - nothing was saved" % sid)
                for k in ("A", "B", "C"):
                    if pat.get(k) is not None and not _is_position(pat[k]):
                        raise PlanRefused("survey %s's pattern corner %s is not a position - nothing was saved"
                                          % (sid, k))
                al = pat.get("align")
                if al is not None and (isinstance(al, bool) or al not in (0, 1, 2)):
                    raise PlanRefused("survey %s's pattern alignment must be 0, 1 or 2 (got %r) - nothing was saved"
                                      % (sid, al))
            if s.get("punched") is not None and not isinstance(s.get("punched"), bool):
                raise PlanRefused("survey %s's punched flag must be true or false - nothing was saved" % sid)
            # THE AREA IT WAS DEFINED FROM (2026-11-27): "<list key>/<row id>" of the areas imported from a file - how the
            # Survey tab's list knows the area is in the plan. The page's to read; text only here.
            ar = s.get("area")
            if ar is not None and not (isinstance(ar, str) and 0 < len(ar) <= AREA_TAG_MAX):
                raise PlanRefused("survey %s's area must be text of at most %d characters - nothing was saved"
                                  % (sid, AREA_TAG_MAX))
            _check_survey_settings(sid, s.get("settings"))
            # THE WATER IT WAS CUT AT (phase 3a): the level the punch judged its depth window at, and when.
            wm = s.get("water_m")
            if wm is not None and (isinstance(wm, bool) or not isinstance(wm, (int, float)) or not math.isfinite(wm)):
                raise PlanRefused("survey %s's water level must be a finite number of meters (got %r) - nothing was saved"
                                  % (sid, wm))
            wsay = s.get("water")              # ... and where that level came from (2026-11-07, the predicted low)
            if wsay is not None and not (isinstance(wsay, str) and len(wsay) <= 400):
                raise PlanRefused("survey %s's water must be text of at most 400 characters - nothing was saved" % sid)
            if s.get("hold") is not None and not isinstance(s.get("hold"), bool):   # the hold before it (3b)
                raise PlanRefused("survey %s's hold flag must be true or false - nothing was saved" % sid)
            # how she waits for its start (the survey window phase 4): near it (loiter, the default) or at home
            if s.get("wait") is not None and s.get("wait") not in ("loiter", "home"):
                raise PlanRefused("survey %s's wait must be \"loiter\" or \"home\" (got %s) - nothing was saved"
                                  % (sid, repr(s.get("wait"))[:40]))
            pa = s.get("punched_at")
            if pa is not None and not (isinstance(pa, str) and len(pa) <= 40):
                raise PlanRefused("survey %s's punch time must be a time stamp (got %r) - nothing was saved" % (sid, pa))
            # THE RADIUS ITS TURNS WERE BUILT AT: the punch's own, which the page's turn-speed check reads
            tr = s.get("turn_r_m")
            if tr is not None and (isinstance(tr, bool) or not isinstance(tr, (int, float)) or not math.isfinite(tr)
                                   or tr <= 0):
                raise PlanRefused("survey %s's turn radius must be a positive number of meters (got %r) - nothing was "
                                  "saved" % (sid, tr))
            _check_survey_deferred(sid, s)
    for what, items in (("waypoint", m.get("waypoints") or []), ("survey line", m.get("lines") or [])):
        for i, x in enumerate(items):
            if isinstance(x, dict) and x.get("sv") is not None and not _is_survey_id(x.get("sv")):
                raise PlanRefused("%s %d's survey tag is not a survey id (%r) - nothing was saved"
                                  % (what, i + 1, x.get("sv")))


def _check_survey_deferred(sid, s):
    """The lines a survey's WINDOW DEFERRED (the survey window phase 2, 2026-11-19): `deferred`, a run each of the lines
    its start time or duration left out - {i: the line of its drawing, a, b: positions, why: "tide" | "time"} - and
    `deferred_high_m`, the high water a tide line's outline was cut at. The page draws them; they are no line or waypoint
    of the plan and nothing here or aboard flies them. Types only, as the rest of a survey's record."""
    dfr = s.get("deferred")
    if dfr is not None:
        if not isinstance(dfr, list) or len(dfr) > SURVEY_DEFERRED_MAX:
            raise PlanRefused("survey %s's deferred lines must be a list of at most %d - nothing was saved"
                              % (sid, SURVEY_DEFERRED_MAX))
        for k, d in enumerate(dfr):
            i = d.get("i") if isinstance(d, dict) else None
            # (phase 3: `need_m`, the water the line needs - the least level it is clear end to end at - or none)
            nd = d.get("need_m") if isinstance(d, dict) else None
            # (... and `need_floor`: that need is only the lowest level the line was ASKED at - it was clear there)
            nf = d.get("need_floor") if isinstance(d, dict) else None
            if not (isinstance(d, dict) and _is_position(d.get("a")) and _is_position(d.get("b"))
                    and d.get("why") in ("tide", "time")
                    and (nf is None or isinstance(nf, bool))
                    and (i is None or (isinstance(i, int) and not isinstance(i, bool) and i >= 0))
                    and (nd is None or (isinstance(nd, (int, float)) and not isinstance(nd, bool) and math.isfinite(nd)))):
                raise PlanRefused("survey %s's deferred line %d is not a run of its drawing (%s) - nothing was saved"
                                  % (sid, k + 1, repr(d)[:80]))
    # ... and how many deferred lines that record could not hold (the review of 2026-11-29: the page cut them unsaid)
    dc = s.get("deferred_cut")
    if dc is not None and (isinstance(dc, bool) or not isinstance(dc, int) or dc < 0):
        raise PlanRefused("survey %s's count of deferred lines left unrecorded must be a whole number (got %r) - "
                          "nothing was saved" % (sid, dc))
    dh = s.get("deferred_high_m")
    if dh is not None and (isinstance(dh, bool) or not isinstance(dh, (int, float)) or not math.isfinite(dh)):
        raise PlanRefused("survey %s's deferred lines' high water must be a finite number of meters (got %r) - "
                          "nothing was saved" % (sid, dh))


def _check_survey_settings(sid, st):
    """A survey's own SETTINGS (sequenced surveys phase 2, 2026-10-02): what its drawing was punched with - its
    boundary, Max depth, leads and turn shape (Andy's per-survey list) - so the page's edit can put them back. TYPES
    ONLY, like the rest of the survey record: nothing the boat flies reads them (the lines already carry their effect),
    so the only thing worth refusing is a value the page could not put back on its card."""
    if st is None:
        return
    if not isinstance(st, dict):
        raise PlanRefused("survey %s's settings are not settings - nothing was saved" % sid)
    b = st.get("boundary")
    if b is not None and not (isinstance(b, list) and all(_is_position(p) for p in b)):
        raise PlanRefused("survey %s's boundary must be a list of positions - nothing was saved" % sid)
    for k, said in (("max_depth_m", "Max depth"), ("lead_in", "lead-in"), ("lead_out", "lead-out")):
        v = st.get(k)
        if v is not None and (isinstance(v, bool) or not isinstance(v, (int, float))
                              or not math.isfinite(v) or v < 0):
            raise PlanRefused("survey %s's %s must be a finite, non-negative number (got %r) - nothing was saved"
                              % (sid, said, v))
    if st.get("lead_mode") is not None and st.get("lead_mode") not in ("m", "s"):
        raise PlanRefused("survey %s's lead mode must be m or s (got %r) - nothing was saved" % (sid, st.get("lead_mode")))
    if st.get("turn_ease") is not None and st.get("turn_ease") not in ("arc", "eased"):
        raise PlanRefused("survey %s's turn shape must be arc or eased (got %r) - nothing was saved"
                          % (sid, st.get("turn_ease")))
    if st.get("reverse") is not None and not isinstance(st.get("reverse"), bool):
        raise PlanRefused("survey %s's backwards flag must be true or false - nothing was saved" % sid)
    # its start time and duration (the survey window, 2026-11-19): the start an epoch, the duration hours within the
    # one day a tide read spans (WATER_WINDOW_MAX_S)
    v = st.get("start_t")
    if v is not None and (isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or v <= 0):
        raise PlanRefused("survey %s's start time must be a time (got %r) - nothing was saved" % (sid, v))
    v = st.get("duration_h")
    if v is not None and (isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v)
                          or not 0 < v <= WATER_WINDOW_MAX_S / 3600.0):
        raise PlanRefused("survey %s's duration must be more than 0 and at most %g hours (got %r) - nothing was saved"
                          % (sid, WATER_WINDOW_MAX_S / 3600.0, v))
    # A PLAN B (the survey window phase 3): the lines of its drawing it flies - indices, at most as many as a survey's
    # record holds - and the outline level they were judged against
    v = st.get("only")
    if v is not None and not (isinstance(v, list) and len(v) <= SURVEY_DEFERRED_MAX
                              and all(isinstance(i, int) and not isinstance(i, bool) and i >= 0 for i in v)):
        raise PlanRefused("survey %s's Plan B lines must be a list of at most %d line numbers (got %s) - nothing was saved"
                          % (sid, SURVEY_DEFERRED_MAX, repr(v)[:80]))
    v = st.get("outline_m")
    if v is not None and (isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v)):
        raise PlanRefused("survey %s's Plan B outline must be a finite number of meters (got %r) - nothing was saved"
                          % (sid, v))
    # ... and the level its FIRST plan was cut at, which a Plan B's Max depth stays anchored to (the phase 3 review)
    v = st.get("outline_low_m")
    if v is not None and (isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v)):
        raise PlanRefused("survey %s's Plan B anchor level must be a finite number of meters (got %r) - nothing was saved"
                          % (sid, v))


_MISSION_CACHE = None      # the last plan read or written successfully - see mission_params
_MISSION_IO_TRIES = 6      # a Windows sharing violation clears in milliseconds: ~0.3 s in all
_MISSION_IO_WAIT_S = 0.05
MISSION_BACKUPS = 5        # mission.json.bak1 (newest) .. .bak5 - earlier PLANS, see _keep_previous_plan


def _quarantine_mission(raw_b):
    """Copy an unreadable plan file aside - once per distinct content - before anything can
    replace it, and return the copy's path."""
    return _quarantine_file(MISSION_PATH, raw_b)


def _read_mission_file():
    """The plan file as a dict, or None when there is NO file. Raises MissionUnavailable when it
    is there but locked past every retry, or is not a JSON object - copied aside first.

    ⚠ THE READ HOLDS THE WRITER'S LOCK, AND ONLY A MISSING FILE IS "NO PLAN" (review #5,
    2026-09-14). On Windows a read landing mid-replace raises PermissionError - 34 times in 10 s
    under contention - and load_mission used to answer that, and a corrupt file, with an EMPTY
    plan; set_speed then saved what it had loaded, over the real one. The lock removes the
    in-process race outright; the retry covers a reader in another process."""
    last = None
    for _attempt in range(_MISSION_IO_TRIES):
        with _mission_lock:
            try:
                with open(MISSION_PATH, "rb") as f:
                    raw_b = f.read()
            except FileNotFoundError:
                return None
            except OSError as e:
                last = e
            else:
                try:
                    m = json.loads(raw_b.decode("utf-8"))
                    if isinstance(m, dict):
                        return m
                    raise ValueError("the top level is not an object")
                except ValueError as e:
                    try:
                        kept = os.path.basename(_quarantine_mission(raw_b))
                    except OSError as qe:
                        kept = "nowhere (%s)" % qe
                    raise MissionUnavailable("mission.json is not a valid plan (%s) - kept as %s, "
                                             "and nothing was written over it" % (e, kept))
        time.sleep(_MISSION_IO_WAIT_S)
    raise MissionUnavailable("mission.json could not be read (%s)" % last)


def _plan_geometry(d):
    """What a backup slot is spent on: the plan's waypoints, lines and boundary - or None for a plan with no
    waypoints and no lines (an empty plan never takes a slot). A survey TAG is not geometry (2026-10-02): the first save
    of a plan from before surveys were kept tags every line and waypoint with S1 and moves nothing, and taking a backup
    slot for it would push a real earlier plan out of .bak5 for a plan that has not changed."""
    if not isinstance(d, dict) or not (d.get("waypoints") or d.get("lines")):
        return None

    def untagged(items):
        return [{k: v for k, v in x.items() if k != "sv"} if isinstance(x, dict) else x for x in (items or [])]
    return json.dumps([untagged(d.get("waypoints")), untagged(d.get("lines")), d.get("boundary") or []],
                      sort_keys=True)


# THE FILE AS THIS CONSOLE LAST WROTE IT: (its bytes, its revision, its geometry) - so the next save, finding those
# bytes on disk, need not parse them back under the lock (the review of 2026-11-29). Anything else on disk is parsed.
_LAST_SAVED = None


def _plan_on_disk():
    """The plan file as a save meets it, under _mission_lock: (raw bytes or None, its revision or None, its geometry
    or None, corrupt). The revision is 0 for a plan saved before revisions existed and None when there is no plan to be
    stale against (no file, one that is not JSON, or not an object). A file that stays LOCKED is retried and then
    refused, like every other read (review #5): a failed read must not restart the count."""
    for _attempt in range(_MISSION_IO_TRIES):
        try:
            with open(MISSION_PATH, "rb") as f:
                raw_b = f.read()
            break
        except FileNotFoundError:
            return None, None, None, False
        except OSError:
            time.sleep(_MISSION_IO_WAIT_S)
    else:
        raise MissionUnavailable("mission.json could not be read to check its revision, so nothing was saved")
    if _LAST_SAVED is not None and _LAST_SAVED[0] == raw_b:
        return raw_b, _LAST_SAVED[1], _LAST_SAVED[2], False
    try:
        old = json.loads(raw_b.decode("utf-8"))
    except ValueError:
        return raw_b, None, None, True
    if not isinstance(old, dict):
        return raw_b, None, None, False
    r = old.get("rev")
    return raw_b, (r if isinstance(r, int) and not isinstance(r, bool) and r >= 0 else 0), _plan_geometry(old), False


def _move_retrying(src, dst):
    """os.replace of a backup slot, retried as _replace_retrying is (any reader holding either file refuses it on
    Windows) - but on its last failure it RAISES and removes nothing: the file it could not move is a plan."""
    for i in range(_MISSION_IO_TRIES):
        try:
            os.replace(src, dst)
            return
        except PermissionError:
            if i == _MISSION_IO_TRIES - 1:
                raise
            time.sleep(_MISSION_IO_WAIT_S)


def _keep_previous_plan(raw_b):
    """AFTER a save has replaced the file: shift the plan it replaced (`raw_b`, its bytes) into mission.json.bak1..bakN.
    Settings-only saves do not call it, and an empty plan never takes a slot - so a real plan saved over by an empty one
    is always one file away (save_mission decides both).

    ⚠ AFTER, NOT BEFORE (the review of 2026-11-29). It ran before the replace, so a save REFUSED there (a reader
    holding the file: 503) had already turned the backups over - three refusals, and .bak1-.bak5 read P6 P6 P6 P6 P5,
    P1-P4 gone. And a slot held by a reader stopped the turn half way with a bare os.replace: the plan replaced was then
    kept in no file at all, and the save answered 200. Each move is retried now; a slot that will still not move stops
    the turn there with nothing removed, and the plan replaced is kept under a name of its own
    (mission.json.kept-<time>-<pid>) - never written over the plan still in .bak1. A backup that cannot be written is
    reported and does not cost the operator the save (the plan itself is already on disk)."""
    try:
        for i in range(MISSION_BACKUPS, 1, -1):
            older = "%s.bak%d" % (MISSION_PATH, i - 1)
            if os.path.exists(older):
                _move_retrying(older, "%s.bak%d" % (MISSION_PATH, i))
        dst = MISSION_PATH + ".bak1"
    except OSError as e:
        dst = "%s.kept-%s-%d" % (MISSION_PATH, time.strftime("%Y%m%d-%H%M%S"), os.getpid())
        print("[mission] a backup slot could not be moved (%s): the plan replaced is kept as %s"
              % (e, os.path.basename(dst)), file=sys.stderr)
    try:
        with open(dst, "wb") as f:
            f.write(raw_b)
    except OSError as e:
        print("[mission] could not keep a backup of the previous plan: %s" % e, file=sys.stderr)


def _replace_retrying(tmp, dst):
    """os.replace, retried. On Windows ANY reader holding the destination open makes it fail with
    WinError 5 - measured 2460 failures to 112 successes in 10 s with one reader thread."""
    for i in range(_MISSION_IO_TRIES):
        try:
            os.replace(tmp, dst)
            return
        except PermissionError:
            if i == _MISSION_IO_TRIES - 1:
                try:
                    os.remove(tmp)
                except OSError:
                    pass
                raise
            time.sleep(_MISSION_IO_WAIT_S)


def _write_json_atomic(path, obj):
    """Write a cache file whole or not at all (review #27, 2026-09-15). The ENC caches (extract, metadata, layer map)
    and the water-station list all wrote `<path>.part`, ONE name per cache - so two writers of one file, a fetch and
    its background top-up, wrote into the same temp file, and one either replaced the cache with what the interleaving
    left or failed on a temp the other had already moved. And the NDBC station list was written straight over the old
    file, so an interrupted write left a truncated cache. Each writer has a temp of its own now (process and thread),
    and the replace retries, because on Windows any reader holding the file refuses it."""
    d = os.path.dirname(path)
    if d:
        os.makedirs(d, exist_ok=True)
    tmp = "%s.%d.%d.part" % (path, os.getpid(), threading.get_ident())
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(obj, f)
        _replace_retrying(tmp, path)
    except BaseException:
        try:
            os.remove(tmp)
        except OSError:
            pass
        raise


def _cache_json(path, obj):
    """_write_json_atomic for a CACHE. The data is already in hand, so a write that fails - the replace retries run out
    while a reader holds the file, or the disk refuses - is said and let go, never raised into the fetch that produced
    it. Measured (tests/cache_writes.py 1): with a reader looping on the file, 12 of 300 writes still ran out of retries;
    the ENC extract and layer map let that raise into their fetch, and the water-station list returned [] - throwing
    away the stations it had just fetched."""
    try:
        _write_json_atomic(path, obj)
        return True
    except OSError as e:
        print("[cache] could not write %s: %s" % (os.path.basename(path), e), file=sys.stderr)
        return False


# ── THE AREAS FROM A FILE (2026-11-27) ────────────────────────────────────────────────────────────────────────────
# Andy: "a GEOJSON boundary survey file may come in with multiple survey areas. Generate a process to define each
# independently and sequence them for survey." The page lists a file's areas under the Survey tab's Area row, loads each
# onto the card in turn and adds it to the plan as a survey of its own. The list is kept HERE, beside the plan and not
# in it - every POST /api/mission is written WHOLE into the session log (the command record), and a list is the
# corners of every area in its file - and nothing the boat flies reads it: a survey made from an area carries its own
# boundary in the plan, as every survey does, and its `area` tag ("<key>/<id>") is how the list knows it is there.
# TWO FILES, named off the plan's own path, so --state-dir and --mission move them with the plan as they move its
# backups:
#   * THE LIST (areas_path, ".areas.json"): the file's name and every area's corners, written when a file is imported
#     and not again. Its corners make it big - his first file of survey areas held 10 382 in 13 areas, and a list may
#     hold up to AREA_CORNERS_MAX - and JSON that size takes this process a few hundred milliseconds to read and
#     write (measured 2026-11-27: 100 000 corners,
#     about 0.1 s to parse and 0.25 s to write), every link it serves waiting with it. So a list holds at most
#     AREA_CORNERS_MAX, and it is written once.
#   * ITS STATE (area_state_path, ".areas-state.json"): the run order, the area on the card and the spacing carried to
#     the next - a few hundred bytes, written each time an area is added to the plan, moved or loaded. It names its list
#     (`key`): a state that is not its list's is no state - the list then runs in its file's order with nothing on the
#     card - and the areas it names that the list does not hold are dropped from it as it is read (load_areas). A state
#     POSTED for a list this console does not hold is refused, 409 (save_area_state).
# TYPES ONLY, as the plan's records are checked: what a list means is the page's. A list or a state that cannot be read
# is said (MissionUnavailable), never taken for none - the page would save over it.
AREA_LIST_MAX = 200          # areas in one list (static/js/boundary_file.js AREA_LIST_MAX)
AREA_PTS_MAX = 20000         # corners in one area (boundary_file.js BOUNDARY_FILE_MAX_PTS)
AREA_CORNERS_MAX = 150000    # corners in one list, all its areas together (boundary_file.js AREA_LIST_CORNERS_MAX)
AREA_TAG_MAX = 240           # a survey's `area` tag: "<key>/<id>"
AREA_KEY_MAX = 200           # a list's key, and its file's name
AREA_ID_MAX = 32             # an area's id in its list
_areas_lock = threading.Lock()


class AreasRefused(ValueError):
    """A posted area list or state that is not one: refused in words, nothing written."""


class AreasStale(AreasRefused):
    """A posted state for a list this console does not hold: refused in words (409), nothing written."""


def areas_path():
    """Where this console keeps the areas imported from a file - the list, its corners: beside its plan, named off it."""
    return MISSION_PATH + ".areas.json"


def area_state_path():
    """... and the list's state - its run order, the area on the card, the spacing carried: beside it."""
    return MISSION_PATH + ".areas-state.json"


def _short_text(v, n, empty_ok=False):
    return isinstance(v, str) and len(v) <= n and (empty_ok or len(v) > 0)


def check_area_list(a):
    """The list as imported: {v: 1, key, file, made?, rows: [{id, name, pts, holes?, in_file?, dropped?}]}. Its ids, or
    raises AreasRefused in words."""
    if not isinstance(a, dict) or a.get("v") != 1:
        raise AreasRefused("the area list is not one (no version 1) - nothing was saved")
    if not _short_text(a.get("key"), AREA_KEY_MAX):
        raise AreasRefused("the area list has no key of at most %d characters - nothing was saved" % AREA_KEY_MAX)
    if not _short_text(a.get("file"), AREA_KEY_MAX, empty_ok=True):
        raise AreasRefused("the area list's file name must be text of at most %d characters - nothing was saved"
                           % AREA_KEY_MAX)
    if a.get("made") is not None and not _short_text(a.get("made"), 40):
        raise AreasRefused("the area list's time must be text of at most 40 characters - nothing was saved")
    rows = a.get("rows")
    if not isinstance(rows, list) or not 0 < len(rows) <= AREA_LIST_MAX:
        raise AreasRefused("the area list must hold 1 to %d areas - nothing was saved" % AREA_LIST_MAX)
    ids, total = set(), 0
    for i, r in enumerate(rows):
        if not isinstance(r, dict) or not _short_text(r.get("id"), AREA_ID_MAX) or r["id"] in ids:
            raise AreasRefused("area %d has no id of its own - nothing was saved" % (i + 1))
        ids.add(r["id"])
        if not _short_text(r.get("name"), SURVEY_NAME_MAX, empty_ok=True):
            raise AreasRefused("area %s's name must be text of at most %d characters - nothing was saved"
                               % (r["id"], SURVEY_NAME_MAX))
        pts = r.get("pts")
        if not (isinstance(pts, list) and 3 <= len(pts) <= AREA_PTS_MAX and all(_is_position(p) for p in pts)):
            raise AreasRefused("area %s's corners must be 3 to %d positions - nothing was saved" % (r["id"], AREA_PTS_MAX))
        total += len(pts)
        for k in ("holes", "in_file", "dropped"):
            v = r.get(k)
            if v is not None and (isinstance(v, bool) or not isinstance(v, int) or v < 0):
                raise AreasRefused("area %s's %s must be a whole number from 0 (got %r) - nothing was saved"
                                   % (r["id"], k, v))
    if total > AREA_CORNERS_MAX:
        raise AreasRefused("the area list holds %d corners, more than %d - nothing was saved" % (total, AREA_CORNERS_MAX))
    return ids


def check_area_state(st, ids=None):
    """A list's state: {v: 1, key, order: [area ids], card: an id | None, carry?: {sp, ang, align}}. Against its list's
    ids when they are given (an import); else types only - the list is not read for a state (load_areas drops what it
    does not hold). Raises AreasRefused in words."""
    if not isinstance(st, dict) or st.get("v") != 1:
        raise AreasRefused("the area list's state is not one (no version 1) - nothing was saved")
    if not _short_text(st.get("key"), AREA_KEY_MAX):
        raise AreasRefused("the area list's state names no list (a key of at most %d characters) - nothing was saved"
                           % AREA_KEY_MAX)
    order = st.get("order")
    if not (isinstance(order, list) and len(order) <= AREA_LIST_MAX and len(order) == len(set(map(str, order)))
            and all(_short_text(x, AREA_ID_MAX) and (ids is None or x in ids) for x in order)):
        raise AreasRefused("the area list's order must name its own areas, each once - nothing was saved")
    card = st.get("card")
    if card is not None and not (_short_text(card, AREA_ID_MAX) and (ids is None or card in ids)):
        raise AreasRefused("the area on the card (%r) is not one of the list's - nothing was saved" % (card,))
    carry = st.get("carry")
    if carry is not None:
        if not isinstance(carry, dict) or not (_finite_num(carry.get("sp")) and carry["sp"] > 0
                                               and _finite_num(carry.get("ang"))
                                               and carry.get("align") in (0, 1, 2) and not isinstance(carry.get("align"), bool)):
            raise AreasRefused("the area list's spacing to carry must be {sp > 0, ang, align 0-2} - nothing was saved")


_LIST_KEYS = ("v", "key", "file", "made", "rows")


def _read_json_or_none(p, what):
    """A file's JSON; None for one not there. One that cannot be read raises MissionUnavailable in words - and one that
    will not PARSE is copied aside first (the review of 2026-11-29), because the next import or state save writes over
    it; the plan file has kept its damaged bytes so since review #5."""
    try:
        with open(p, "rb") as f:
            raw_b = f.read()
    except FileNotFoundError:
        return None
    except OSError as e:
        raise MissionUnavailable("%s (%s) could not be read: %s" % (what, os.path.basename(p), e))
    try:
        return json.loads(raw_b.decode("utf-8"))
    except ValueError as e:
        if not raw_b.strip():                      # nothing in it to keep: said, never copied (_read_settings_json)
            raise MissionUnavailable("%s (%s) could not be read: it is empty - nothing to keep"
                                     % (what, os.path.basename(p)))
        try:
            kept = "kept as %s" % os.path.basename(_quarantine_file(p, raw_b))
        except OSError as qe:
            kept = "and it could not be copied aside (%s)" % qe
        raise MissionUnavailable("%s (%s) could not be read: %s - %s" % (what, os.path.basename(p), e, kept))


def load_areas():
    """The area list this console keeps, with its state - {v, key, file, made, rows, order, card, carry} - or None. A
    state that is not this list's is no state: the file's order, nothing on the card, no carry; the areas a state names
    that the list does not hold are dropped. A file that cannot be read or is not one raises MissionUnavailable in
    words - the page then says so, and never takes it for no list."""
    with _areas_lock:
        a = _read_json_or_none(areas_path(), "the area list")
        st = _read_json_or_none(area_state_path(), "the area list's state") if a is not None else None
    if a is None:
        return None
    try:
        ids = check_area_list(a)
    except AreasRefused as e:
        raise MissionUnavailable("the area list on disk is not one: %s" % e)
    if st is not None:
        try:
            check_area_state(st)
        except AreasRefused as e:
            raise MissionUnavailable("the area list's state on disk is not one: %s" % e)
    out = {k: a.get(k) for k in _LIST_KEYS}
    if st is not None and st.get("key") == a.get("key"):
        out.update(order=[x for x in st["order"] if x in ids], card=st.get("card") if st.get("card") in ids else None,
                   carry=st.get("carry"))
    else:
        out.update(order=[r["id"] for r in a["rows"]], card=None, carry=None)
    return out


def save_areas(a):
    """An IMPORT: the list and its state, both written whole or not at all (None: no list - both files say so).
    Refuses (AreasRefused) one that is not a list, or a state that is not its own."""
    if a is not None:
        ids = check_area_list(a)
        st = {"v": 1, "key": a.get("key"), "order": a.get("order"), "card": a.get("card"), "carry": a.get("carry")}
        check_area_state(st, ids)
    with _areas_lock:
        if a is None:
            _write_json_atomic(area_state_path(), None)
            _write_json_atomic(areas_path(), None)
        else:
            # ⚠ AN IMPORT LANDS WHOLE, OR THE LIST IT REPLACED IS PUT BACK (the review of 2026-11-29). The list was
            # written, then its state; a state write that failed (a reader holding the file) left the NEW list on disk
            # beside the OLD list's state - the page told 503, the new list's own states refused 409, and the old
            # list's accepted 200 over a list no longer there. The state write is atomic, so on its failure the old
            # state is still on disk: the old list's bytes go back beside it, and the two agree again.
            try:
                with open(areas_path(), "rb") as f:
                    prev = f.read()
            except FileNotFoundError:
                prev = None                     # no list held before: putting it back is removing the new one
            _write_json_atomic(areas_path(), {k: a.get(k) for k in _LIST_KEYS})
            try:
                _write_json_atomic(area_state_path(), st)
            except OSError:
                try:
                    if prev is None:
                        os.remove(areas_path())
                    else:
                        tmp = "%s.%d.%d.part" % (areas_path(), os.getpid(), threading.get_ident())
                        with open(tmp, "wb") as f:
                            f.write(prev)
                        _replace_retrying(tmp, areas_path())
                except OSError as e:
                    print("[areas] the import failed at its state, and the list it replaced could not be put back "
                          "(%s): import the file again" % e, file=sys.stderr)
                raise


def save_area_state(st):
    """The list's state alone (an area added to the plan, moved, loaded): written whole or not at all. Types only - the
    list is not read for it (the store's header). ⚠ ONLY FOR THE LIST THIS CONSOLE HOLDS (the review of 2026-11-27,
    finding 2): a state naming another - its list's import failed here, or another tab's list - is refused (AreasStale)
    and nothing written. Written over the held list's state, it named a list not on disk, and the next load read the
    held list in its file's order, its card and carry gone. Which list is held is read from the STATE file, written
    with the list by every import (save_areas) and small, not from the list."""
    check_area_state(st)
    st = {"v": 1, "key": st["key"], "order": list(st["order"]), "card": st.get("card"), "carry": st.get("carry")}
    with _areas_lock:
        cur = _read_json_or_none(area_state_path(), "the area list's state")
        held = cur.get("key") if isinstance(cur, dict) else None
        if held != st["key"]:
            raise AreasStale("this state is for an area list the console does not hold (%s) - it holds %s - nothing was "
                             "saved; import the file again" % (st["key"][:80], "none" if held is None
                                                               else "another (%s)" % str(held)[:80]))
        _write_json_atomic(area_state_path(), st)


def _command_body(path, body):
    """The body a command record carries: the posted body, except an AREA LIST's, which is summarized - its corners are
    what the list is for and the log has no use for them (the store's header). A state is small, and recorded whole.
    And the SIMULATOR'S BUOYS (/api/sim/buoys, 2026-12-04): a count - the chart holds their places."""
    if path == "/api/sim/buoys" and isinstance(body, dict) and isinstance(body.get("buoys"), list):
        return {"buoys": len(body["buoys"])}           # (the simulator's buoys: a count - the chart has their places)
    if path == "/api/areas" and isinstance(body, dict):
        a = body.get("areas")
        if isinstance(a, dict):
            rows = a.get("rows") if isinstance(a.get("rows"), list) else []
            return {"areas": {"key": a.get("key"), "file": a.get("file"), "rows": len(rows),
                              "corners": sum(len(r.get("pts") or []) for r in rows if isinstance(r, dict)),
                              "order": a.get("order"), "card": a.get("card")}}
    return body


# ⚠ THE WAYPOINT RADII ARE THE HULL'S UNTIL THE OPERATOR TYPES ONE (2026-11-30, Andy's defaults for waypoints and the
# end of plan: Arrival m and Approach m 2 m on the small-class boat and BEN, 4 m on both DriX variants). Each hull
# file's maneuvering.arrival_radius_m and approach_m are that hull's DEFAULTS (ARRIVAL_DEFAULT_M,
# WP_APPROACH_M). A plan carries each radius with a flag - `arrival_radius_set`, `approach_radius_set`: True, the
# operator typed it, and it is kept whatever the hull; False, it is the hull's, and it FOLLOWS the hull in force. So it
# is resolved at every READ (load_mission, mission_params) against the hull in force then - a hull switch, or a restart
# with another --vessel on the same store, moves it with no write.
#   A PLAN WITH NO FLAG (saved before them, or by a writer that sends none) cannot say which it was, so its VALUE
# decides. One that a default path ever wrote is the hull's: the page's own 2 m / 1 m (a new plan, Reset, a field it
# could not read); a hull file's numbers as they stood before 2026-11-30 (2/1 on the small-class boat, 5/3 on BEN and
# the 4 m example before her, 5/6 on the DriX - the view of a store with no plan handed them to the page, and its
# first save wrote them); and EVERY shipped hull's numbers now, 2 m and 4 m, besides the hull in force's own (a tab
# loaded before this echoes what it was sent - resolved for whichever hull flew when it read the plan, and a switch
# made in another tab, or a restart with another --vessel, may have changed her since: read against the hull in force
# alone, the DriX's echoed 4/4 saved on the small-class boat, or her 2 m approach saved on a DriX, was pinned as TYPED
# and never followed a hull again - the review of 2026-11-30). Any other value was typed, and is the operator's - so a
# 2 or 4 typed before the flags reads as the hull's, the direction already taken for the old defaults. A radius that is
# not a positive finite number (None, 0 - check_plan_body lets both through) is the hull's as well. ⚠ The page reads a
# view with no flags by this same rule (asv.html RADIUS_DEFAULTS, tests/plan_save.js 14e holds the two lists equal).
_RADII = (("arrival_radius_m", "arrival_radius_set", (2.0, 4.0, 5.0)),
          ("approach_radius_m", "approach_radius_set", (1.0, 2.0, 3.0, 4.0, 6.0)))


def _radii_of(m):
    """Both waypoint radii of a plan dict and their flags, resolved as above: {key: meters, set_key: bool}."""
    out = {}
    for key, set_key, legacy in _RADII:
        hull = ARRIVAL_DEFAULT_M if key == "arrival_radius_m" else WP_APPROACH_M
        v, s = m.get(key), m.get(set_key)
        ok = isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and v > 0
        own = ok and (s if isinstance(s, bool) else float(v) not in legacy and float(v) != hull)
        out[key] = float(v) if own else hull
        out[set_key] = own
    return out


def mission_params():
    """The last good plan, for command paths that must not fail on a file read - a Go-To, a hold,
    the in-extremis escape. Reads the file only when nothing has been read yet, and answers {}
    (every caller supplies its own defaults) rather than raise. Its waypoint radii are resolved
    against the hull in force NOW (_radii_of): a radius the operator did not type is the hull's."""
    if _MISSION_CACHE is None:
        try:
            return load_mission()
        except MissionUnavailable:
            return {}
    c = dict(_MISSION_CACHE)
    c.update(_radii_of(c))
    return c


def load_mission(refresh=True):
    """The plan, normalized. A missing file is the empty plan; a file that is there but cannot be
    read as a plan RAISES MissionUnavailable - see _read_mission_file for why never an empty one.

    ⚠ refresh=False IS A PURE READ (review 2026-11-05): the session record's mission source. A read that refreshed
    _MISSION_CACHE and _PLAN_COMPLETION from a background thread, with no lock held after the file read, could land
    an OLDER revision on top of a save that finished in between - and those two caches are what the console commands
    (end-of-plan, arrival and approach radii). A logging thread must never change what the boat is told."""
    global _MISSION_CACHE
    m = _read_mission_file()
    if m is not None:
        rad = _radii_of(m)                     # the hull's where the operator typed none (see _RADII)
        view = {
            "waypoints": m.get("waypoints") or [],
            "lines": m.get("lines") or [],
            "arrival_radius_m": rad["arrival_radius_m"], "arrival_radius_set": rad["arrival_radius_set"],
            "approach_radius_m": rad["approach_radius_m"], "approach_radius_set": rad["approach_radius_set"],
            "speed": m.get("speed") or "survey",
            "speeds": _norm_speeds(m.get("speeds"), m.get("speed") or "survey"),
            # plan-run completion semantics (Survey/search as a typed behavior):
            # complete (stop) | loiter (station-keep at the last wp) | repeat (loop)
            # | rth (chain the ENC-routed Return-to-Home). Default: rth.
            "completion": _completion_value(m.get("completion")),
            # keep-clear buffer (m) around every nogo zone - the tightness the
            # ASV threads between piers; smaller for tight marinas.
            "buffer_m": m.get("buffer_m", NOGO_BUFFER_DEFAULT_M),
            # the knots a speed zone with no number is flown at (2026-11-20)
            "no_wake_kn": _no_wake_kn(m.get("no_wake_kn")),
            # operator MIN DEPTH (m) - a routing floor for EVERY behavior, not just
            # survey coverage (2026-09-07). The client takes the deeper of this and the
            # hull's own navigability limit, so a value below what the hull needs cannot
            # narrow its clearance. There is no max here on purpose: deep water is not a
            # keep-out, and the survey Max depth stays a coverage window.
            "min_depth_m": m.get("min_depth_m", 2.0),
            # LEAD-IN / LEAD-OUT (2026-09-08) - how far the boat runs ON a survey
            # line before the coverage starts, and past where it ends, so steering
            # and IMU are settled through the coverage. The stored value is the one
            # the operator typed IN THE UNIT THEY CHOSE: lead_mode "m" (meters) or
            # "s" (seconds, converted client-side at the survey speed). All three
            # travel together or none of them mean anything - a 20 that loses its
            # "s" is 20 m instead of ~41 m, silently.
            #
            # The per-line lengths ACTUALLY APPLIED ride in "lines" as lead_in_m /
            # lead_out_m, which pass through untouched: they are what the chart
            # allowed, not what was asked for, and only the client's Punch Out can
            # know the difference.
            "lead_mode": ("s" if m.get("lead_mode") == "s" else "m"),
            "lead_in": m.get("lead_in", 0),
            "lead_out": m.get("lead_out", 0),
            # EASED TURNS (2026-09-08): "arc" is the plain reversal this console has
            # always drawn, "eased" ramps the curvature in and out over a clothoid so
            # the steering rate is finite. A SETTING, not geometry - the spiral length
            # is derived client-side from the vessel's steering settle time and the
            # turn speed, so a mission carried to a different hull eases by that hull's
            # numbers rather than by the one it was planned on.
            "turn_ease": ("eased" if m.get("turn_ease") == "eased" else "arc"),
            # arbitrary survey-area boundary (CAMP SurveyArea) - persisted so a
            # plan drawn at the dock survives a reload / a session at sea.
            "boundary": m.get("boundary") or [],
            "boundary_closed": bool(m.get("boundary_closed")),
            # THE SURVEY TAB'S SWITCH (2026-10-16, Andy: a bounded survey "should have a draw mode or an input mode for
            # pre-drawn surveys. Otherwise, allow the unbounded survey pattern 3 point draw"): True = Bounded (the lines
            # fill the area), False = Pattern (the 3-click box; the area kept but not applied). None = a plan saved before
            # the switch - the page then reads a closed area as Bounded, as it always applied. Carried in both dicts.
            "survey_bounded": m.get("survey_bounded") if isinstance(m.get("survey_bounded"), bool) else None,
            # THE SURVEYS, in run order (sequenced surveys, phase 1, 2026-10-02) - carried here AND in save_mission,
            # because each builds its dict from a list of names and a field missing from either is dropped on the
            # next save (the `speeds` lesson). The page judges them (normalizeSurveys); this only carries them.
            "surveys": m.get("surveys") if isinstance(m.get("surveys"), list) else [],
            # THE SURVEY BREAK-OFFS (2026-10-11) - carried in both dicts for the same reason as the surveys
            "breaks": m.get("breaks") if isinstance(m.get("breaks"), list) else [],
            # THE STRUCK COVERAGE (2026-11-04) - carried in both dicts for the same reason
            "strikes": m.get("strikes") if isinstance(m.get("strikes"), list) else [],
            "passage": m.get("passage") if isinstance(m.get("passage"), dict) else None,
            "passage_hold": m.get("passage_hold") if isinstance(m.get("passage_hold"), dict) else None,
            # the revision a page sends back with its next save - see save_mission (review #10)
            "rev": (m.get("rev") if isinstance(m.get("rev"), int) and not isinstance(m.get("rev"), bool)
                    and m.get("rev") >= 0 else 0),
        }
        if refresh:
            _MISSION_CACHE = view
            _cache_plan_completion(view["completion"])
        return dict(view)
    view = {"waypoints": [], "lines": [], **_radii_of({}), "speed": "survey",
            "speeds": _norm_speeds(None), "completion": "rth",
            "buffer_m": NOGO_BUFFER_DEFAULT_M, "min_depth_m": 2.0, "no_wake_kn": NO_WAKE_DEFAULT_KN,
            "lead_mode": "m", "lead_in": 0, "lead_out": 0, "turn_ease": "arc",
            "boundary": [], "boundary_closed": False, "survey_bounded": None, "surveys": [], "breaks": [], "strikes": [], "passage": None, "passage_hold": None,
            "rev": 0}
    if refresh:
        _MISSION_CACHE = view
    return dict(view)


# The operator's END-OF-PLAN setting, cached so the 4 Hz telemetry loop never touches
# the disk. Refreshed wherever the mission is read or written, which is every path that
# can change it. This is the SETTING - it is emphatically not "what the current run does
# at its end", and conflating those two is what this cache exists to keep impossible.
_PLAN_COMPLETION = "rth"


def plan_completion():
    return _PLAN_COMPLETION


def save_mission(m):
    """Write the plan and return its new revision. Refuses (PlanRefused) a body that is not a plan,
    and (PlanConflict) an edit made to an older revision than the one on disk.

    ⚠ THE REVISION (review #10). Every save bumps `rev`, and a page sends back the revision it
    loaded or last saved. Two pages - two tabs, or a window left open overnight - each loaded the
    same plan, and whichever autosaved LAST wrote its copy over the other's edits without a word.
    A save carrying an older revision is refused now and nothing is written; a save carrying NO
    revision (a script, a test, a page from before this) is written as before."""
    global _MISSION_CACHE
    check_plan_body(m)
    rad = _radii_of(m)                         # with its flags; one the operator did not type is read as the hull's
    doc = {
        "waypoints": m.get("waypoints") or [],
        "lines": m.get("lines") or [],
        "arrival_radius_m": rad["arrival_radius_m"], "arrival_radius_set": rad["arrival_radius_set"],
        "approach_radius_m": rad["approach_radius_m"], "approach_radius_set": rad["approach_radius_set"],
        "speed": m.get("speed") or "survey",
        "speeds": _norm_speeds(m.get("speeds"), m.get("speed") or "survey"),
        # Validated here, CACHED only once the file is written (below): a save refused as stale must not
        # change the End-of-Plan setting the console reports and runs by (review #10).
        "completion": (m.get("completion") if m.get("completion") in ("complete", "loiter", "repeat", "rth")
                       else "rth"),
        "buffer_m": m.get("buffer_m", 3.0),
        "no_wake_kn": _no_wake_kn(m.get("no_wake_kn")),
        "min_depth_m": m.get("min_depth_m", 2.0),
        "lead_mode": ("s" if m.get("lead_mode") == "s" else "m"),
        "lead_in": m.get("lead_in", 0),
        "lead_out": m.get("lead_out", 0),
        "turn_ease": ("eased" if m.get("turn_ease") == "eased" else "arc"),
        "boundary": m.get("boundary") or [],
        "boundary_closed": bool(m.get("boundary_closed")),
        "survey_bounded": m.get("survey_bounded") if isinstance(m.get("survey_bounded"), bool) else None,   # see load_mission
        "surveys": m.get("surveys") or [],          # checked by check_plan_body above; see load_mission
        "breaks": m.get("breaks") or [],            # the survey break-offs (2026-10-11); checked above, see load_mission
        "strikes": m.get("strikes") or [],          # the struck coverage (2026-11-04); checked above, see load_mission
        "passage": m.get("passage") if isinstance(m.get("passage"), dict) else None,   # the passage sailed (2026-10-12)
        # the hold a dropped passage left her at (2026-10-16): {lat, lon, run_seq, t}; carried in load_mission too
        "passage_hold": m.get("passage_hold") if isinstance(m.get("passage_hold"), dict) else None,
    }
    # ⚠ THE LOCK THE READS NOW HOLD TOO, the previous plan kept (_keep_previous_plan), a temp
    # file per writer, and the replace retried - review #5, see _read_mission_file. The revision is
    # read and written inside the same lock, so two saves cannot both pass as the next one.
    #
    # ⚠⚠ AND NOTHING SLOW IS DONE INSIDE IT (the review of 2026-11-29). The plan was serialized there (json.dumps with
    # an indent is Python's slow encoder: 7.5 s for an area list's 150 000 corners), the file read and PARSED twice (the
    # revision, then the backup's geometry), and an Upload's load_mission waited on the lock inside the Engine's own -
    # measured: a Stop answered after 2124 ms and the telemetry stalled 2.09 s on a 1.86 MB plan. Now the plan is
    # serialized and its geometry taken BEFORE the lock (the revision, the one thing that needs it, is spliced in as the
    # last key, exactly where `doc["rev"] = ...` put it), the file is read once and parsed only when it is not the bytes
    # this console last wrote, and the backups turn after the replace.
    body = json.dumps(doc, indent=1)
    geo_new = _plan_geometry(doc)
    global _LAST_SAVED
    with _mission_lock:
        raw_b, cur, geo_old, corrupt = _plan_on_disk()
        if m.get("rev") is not None and cur is not None and m["rev"] != cur:
            raise PlanConflict("the plan was changed from somewhere else after this page loaded it - "
                               "another tab or window saved revision %d, and this edit was made to "
                               "revision %d - so nothing was saved; reload to pick up the newer plan"
                               % (cur, m["rev"]), cur)
        doc["rev"] = (cur or 0) + 1
        data = body[:-2] + ',\n "rev": %d\n}' % doc["rev"]          # = json.dumps(doc, indent=1), rev its last key
        payload = data.replace("\n", os.linesep).encode("utf-8")      # the bytes a text-mode write put on disk
        if corrupt:
            _quarantine_mission(raw_b)                                  # (and a copy that fails stops the save)
        tmp = "%s.%d.%d.part" % (MISSION_PATH, os.getpid(), threading.get_ident())
        with open(tmp, "wb") as f:
            f.write(payload)
        _replace_retrying(tmp, MISSION_PATH)
        _LAST_SAVED = (payload, doc["rev"], geo_new)
        if geo_old is not None and geo_old != geo_new:
            _keep_previous_plan(raw_b)
        _MISSION_CACHE = doc
        _cache_plan_completion(doc["completion"])
    return doc["rev"]


# --------------------------------------------------------------------------- #
#  Telemetry-link (comms) monitor: Ubiquiti airOS WiFi bullet, or Starlink     #
# --------------------------------------------------------------------------- #
# Carried over verbatim from the companion console (first cut 2026-07-18, NOT yet
# verified against real hardware). The WiFi prober speaks a genuine airOS
# protocol; the Starlink path is reachability-only (a full SNR/obstruction read
# needs gRPC+protobuf, deliberately not hand-written without a dish to test).
# Config persists to comms_config.json (no secrets); the password is memory-only.

def _load_comms_config():
    """The comms settings, or the defaults. A file that will not parse is copied aside first (_read_settings_json),
    and a field that is not text is the default - SAID, and the file kept as it was (the review of 2026-11-29: it was
    read as the default without a word, and the next save wrote the default over it)."""
    c = _read_settings_json(COMMS_CONFIG_PATH, "comms", "the comms settings start from their defaults") or {}
    bad = [k for k in ("mode", "host", "username") if c.get(k) is not None and not isinstance(c.get(k), str)]
    if bad:
        print("[comms] %s: its %s %s not text - read as the default" % (
            os.path.basename(COMMS_CONFIG_PATH), ", ".join(bad), "is" if len(bad) == 1 else "are"), file=sys.stderr)
        _keep_partly_read(COMMS_CONFIG_PATH, "comms", "fields read as their defaults")

    def txt(k, dflt):
        v = c.get(k)
        return v if isinstance(v, str) and v else dflt
    return {"mode": txt("mode", "auto"), "host": txt("host", ""), "username": txt("username", "")}


def _save_comms_config(mode, host, username):
    """Whole or not at all: a temp of this process and thread, and the replace retried - on Windows a reader holding the
    file refuses it (the mission store measured 2,460 refusals in 10 s with one reader; finding 26, 2026-10-16)."""
    data = json.dumps({"mode": mode, "host": host, "username": username}, indent=1)
    tmp = "%s.%d.%d.part" % (COMMS_CONFIG_PATH, os.getpid(), threading.get_ident())
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(data)
    _replace_retrying(tmp, COMMS_CONFIG_PATH)


def _signal_pct_from_dbm(dbm, floor=-95.0, ceil=-50.0):
    if dbm is None:
        return None
    return round(clamp((dbm - floor) / (ceil - floor) * 100.0, 0.0, 100.0), 1)


def probe_ubiquiti_airos(host, username, password, timeout=4.0):
    """Log into an Ubiquiti airOS bullet and read /status.cgi. Never raises."""
    if not host:
        return {"ok": False, "note": "no host configured"}
    last_err = "unreachable"
    for scheme, ctx in (("http", None), ("https", ssl._create_unverified_context())):
        try:
            jar = http.cookiejar.CookieJar()
            opener = urllib.request.build_opener(
                urllib.request.HTTPCookieProcessor(jar),
                urllib.request.HTTPSHandler(context=ctx) if ctx else urllib.request.HTTPHandler())
            base = "%s://%s" % (scheme, host)
            login_data = urllib.parse.urlencode(
                {"username": username or "ubnt", "password": password or "", "uri": "/status.cgi"}
            ).encode("ascii")
            opener.open(urllib.request.Request(base + "/login.cgi", data=login_data), timeout=timeout)
            with opener.open(base + "/status.cgi", timeout=timeout) as r:
                raw = r.read()
            info = json.loads(raw)
            wl = info.get("wireless", {}) if isinstance(info, dict) else {}
            dbm = wl.get("signal")
            ccq = wl.get("ccq")
            ccq_pct = round(ccq / 10.0, 1) if isinstance(ccq, (int, float)) and ccq > 100 else ccq
            essid = wl.get("essid") or wl.get("ssid")
            detail = "AirOS %s" % (essid or "bullet")
            if ccq_pct is not None:
                detail += ", CCQ %.0f%%" % ccq_pct
            return {"ok": True, "signal_pct": _signal_pct_from_dbm(dbm),
                    "rssi_dbm": dbm, "ccq_pct": ccq_pct, "essid": essid, "detail": detail}
        except urllib.error.HTTPError as e:
            last_err = "HTTP %d (check credentials)" % e.code
        except (urllib.error.URLError, OSError, ValueError, TimeoutError) as e:
            last_err = str(e) or type(e).__name__
        except (AttributeError, TypeError, KeyError) as e:
            # ⚠ THE RADIO SUPPLIES THE SHAPE, NOT ONLY THE BYTES. Everything above reaches
            # into a JSON body the bullet returned - `wl.get(...)`, an index, an arithmetic
            # on a field - so a firmware that answers 200 with a different structure raises
            # here, not in the transport errors named above. This function's whole contract
            # is "a reading or a refusal in words", and a raise is neither.
            last_err = "unexpected status shape: %s: %s" % (type(e).__name__, e)
    return {"ok": False, "note": last_err}


def probe_starlink_reachability(host=STARLINK_HOST, port=STARLINK_PORT, timeout=3.0):
    """Reachability-only Starlink check: TCP-connect to the dish's local gRPC port."""
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return {"ok": True, "detail": "Starlink dish reachable at %s:%d "
                    "(reachability only - full SNR/obstruction telemetry not yet wired up)"
                    % (host, port)}
    except OSError as e:
        return {"ok": False, "note": "no dish at %s:%d (%s)" % (host, port, e)}


class CommsMonitor:
    """Background poll of the ASV's telemetry uplink (WiFi bullet or Starlink),
    independent of the command link. `snapshot()` rides the SSE state stream."""

    POLL_S = 5.0

    def __init__(self):
        cfg = _load_comms_config()
        self._lock = threading.Lock()
        self.mode = cfg["mode"]                 # auto | wifi | starlink | none
        self.host = cfg["host"]
        self.username = cfg["username"]
        self._password = ""                     # memory only - never persisted
        self._last = {"mode": "none", "ok": False, "note": "not polled yet"}
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._loop, daemon=True)
        self._thread.start()

    def configure(self, mode=None, host=None, username=None, password=None):
        with self._lock:
            if mode is not None:
                self.mode = mode if mode in ("auto", "wifi", "starlink", "none") else self.mode
            if host is not None:
                self.host = host
            if username is not None:
                self.username = username
            if password is not None:
                self._password = password
            m, h, u = self.mode, self.host, self.username
        _save_comms_config(m, h, u)

    def snapshot(self):
        with self._lock:
            return dict(self._last)

    def _loop(self):
        while not self._stop.is_set():
            with self._lock:
                mode, host, user, pw = self.mode, self.host, self.username, self._password
            try:
                result = self._poll_once(mode, host, user, pw)
            except Exception as e:      # noqa: BLE001 - recorded and survived, never swallowed
                # ⚠⚠ A PASS THAT RAISES MUST NOT END THIS MONITOR. `_poll_once` reaches into
                # a JSON body the radio supplies - `wl.get(...)` on whatever arrived - so a
                # firmware that answers 200 with a different shape raises AttributeError or
                # TypeError, which the probe's own except tuple does not name. The thread
                # then ended, and with it every future poll: `_last` FROZE at the last good
                # reading and the vessel card went on showing a live uplink - "COMMS 87%" -
                # for a link that was gone. A monitor that dies quietly is worse than one
                # that reports badly, and this one died GREEN.
                #
                # ⚠ THE LAST VALUE IS DELIBERATELY NOT KEPT, which is where this differs from
                # the water/weather/current loops and their `_monitor_pass`. There, a stale
                # reading with its age beside it is still useful. Here the reading IS the
                # link's health, so the honest answer is ok:False with the fault named - the
                # card already paints that red and prints the note.
                #
                # ⚠ AND IT IS NOT `_monitor_pass`, for a reason that was measured rather than
                # assumed: that helper is defined ~900 lines below, while `COMMS =
                # CommsMonitor()` starts this thread at module level before it exists, so a
                # first pass that raised would hit NameError instead.
                result = {"mode": mode, "ok": False,
                          "note": "%s: %s" % (type(e).__name__, e)}
            with self._lock:
                self._last = result
            self._stop.wait(self.POLL_S)

    @staticmethod
    def _poll_once(mode, host, user, pw):
        if mode == "none":
            return {"mode": "none", "ok": False, "note": "comms monitoring disabled"}
        if mode == "wifi":
            r = probe_ubiquiti_airos(host, user, pw); r["mode"] = "wifi"; return r
        if mode == "starlink":
            r = probe_starlink_reachability(host or STARLINK_HOST); r["mode"] = "starlink"; return r
        sl = probe_starlink_reachability()
        if sl.get("ok"):
            sl["mode"] = "starlink"; return sl
        if host:
            wf = probe_ubiquiti_airos(host, user, pw); wf["mode"] = "wifi"; return wf
        return {"mode": "none", "ok": False,
                "note": "no link reachable (Starlink not found; no WiFi host configured)"}


COMMS = CommsMonitor()

# --------------------------------------------------------------------------- #
#  Local NOAA chart-tile cache (offline operation at sea)                     #
# --------------------------------------------------------------------------- #
# Served to the browser at /tiles/{z}/{x}/{y}.png from charts/ when cached; on a
# miss, fetched from NOAA's ENC export endpoint, stored, then served. Carried
# over from the companion console.
ENC_EXPORT = ("https://gis.charttools.noaa.gov/arcgis/rest/services/MCS/"
              "NOAAChartDisplay/MapServer/exts/MaritimeChartService/MapServer/export")
_HALF_3857 = math.pi * 6378137.0
_noaa_down_until = 0.0


def enc_tile_url(z, x, y):
    size = 2 * _HALF_3857
    n = 2 ** z
    x0 = -_HALF_3857 + x * size / n
    y1 = _HALF_3857 - y * size / n
    return (ENC_EXPORT + "?bbox=%f,%f,%f,%f" % (x0, y1 - size / n, x0 + size / n, y1) +
            "&bboxSR=3857&imageSR=3857&size=256,256&format=png&transparent=true&f=image")


def tile_cache_path(z, x, y):
    return os.path.join(CHART_DIR, str(z), str(x), "%d.png" % y)


_PNG_END = b"\x00\x00\x00\x00IEND\xaeB`\x82"      # a PNG's last chunk: IEND, no data, its fixed CRC


def _png_whole(data):
    """A PNG read to its end. Every encoder closes the file with the same 12-byte IEND chunk (measured 2026-11-29: 911 of
    911 of NOAA's tiles in a working cache), so one cut short in transit has a signature and no end."""
    return data.startswith(b"\x89PNG") and data.endswith(_PNG_END)


def fetch_tile(z, x, y, timeout=12.0):
    """Tile PNG bytes from the local cache, else NOAA (caching it). None offline.

    ⚠ ONLY A WHOLE PNG IS SERVED FROM NOAA OR KEPT (the review of 2026-11-29). A body cut mid-read raised IncompleteRead
    - an http.client.HTTPException, not an OSError - past the catch below, out of the tile route and the chart prefetch;
    with no Content-Length the cut bytes were taken as the tile and cached for good. A copy on disk cut short (by an
    older build) is read again, and served as it is only when that read fails."""
    global _noaa_down_until
    path = tile_cache_path(z, x, y)
    cut = None
    try:
        with open(path, "rb") as f:
            kept = f.read()
        if _png_whole(kept):
            return kept
        cut = kept
    except OSError:
        pass
    if time.monotonic() < _noaa_down_until:
        return cut
    # ⚠ ONE TLS CONTEXT, THE CHART QUERIES' OWN (2026-11-14, the Castine Upload). This was the one NOAA fetch left building
    # a context per request (Windows' certificate store loaded every call): measured 6 at a time, as the page asks,
    # 9-11 tiles/s and ~85 ms of CPU a tile; shared, 22-40 tiles/s and ~8 ms. An Upload's chart-image read asks ~140
    # tiles a stretch and waits CHART_INK_DEADLINE_MS (15 s) for them - at ~7 tiles/s nearly every stretch was refused,
    # and read again after the open-water widen.
    try:
        req = urllib.request.Request(enc_tile_url(z, x, y),
                                     headers={"User-Agent": "ASV-Console/1.0"})
        with urllib.request.urlopen(req, timeout=timeout, context=_enc_ssl()) as r:
            data = r.read()
    except (OSError, ValueError, http.client.HTTPException):
        _noaa_down_until = time.monotonic() + 60.0
        return cut
    if not _png_whole(data):
        return cut
    # ⚠ A CACHE WRITE THAT FAILS IS NOT NOAA DOWN (2026-11-14). It shared the fetch's `except`, so a write that failed
    # marked NOAA down for 60 s and every tile in that minute came back None - and on Windows os.replace FAILS while any
    # other request has the tile open to read it (measured here: 487 of 588 replaces raised PermissionError beside a
    # reader). The tile is good either way: it is served, and cached when it can be.
    tmp = path + ".part.%d" % threading.get_ident()
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(tmp, "wb") as f:
            f.write(data)
        os.replace(tmp, path)
    except OSError:
        try:
            os.remove(tmp)
        except OSError:
            pass
    return data


def prefetch_charts(lat, lon, radius_km, zmin, zmax, max_tiles=6000):
    fetched = cached = failed = 0
    dlat = radius_km / 111.32
    dlon = radius_km / (111.32 * max(0.05, math.cos(math.radians(lat))))
    total = 0
    for z in range(zmin, zmax + 1):
        n = 2 ** z

        def tx(lo):
            return int((lo + 180.0) / 360.0 * n)

        def ty(la):
            s = math.sin(math.radians(la))
            return int((0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n)

        x0, x1 = sorted((tx(lon - dlon), tx(lon + dlon)))
        y0, y1 = sorted((ty(lat + dlat), ty(lat - dlat)))
        for x in range(x0, x1 + 1):
            for y in range(max(0, y0), min(n - 1, y1) + 1):
                total += 1
                if total > max_tiles:
                    print("  tile cap (%d) reached - raise max_tiles or shrink the area" % max_tiles)
                    return fetched, cached, failed
                if os.path.exists(tile_cache_path(z, x, y)):
                    cached += 1
                    continue
                data = fetch_tile(z, x, y, timeout=20.0)
                if data is None:
                    failed += 1
                else:
                    fetched += 1
                if (fetched + failed) % 25 == 0 and fetched + failed:
                    print("  z%d: %d fetched, %d cached, %d failed" % (z, fetched, cached, failed))
    return fetched, cached, failed


# --------------------------------------------------------------------------- #
#  ENC vector features (NOAA ENCDirect) - for chart-feature "Punch Out"        #
# --------------------------------------------------------------------------- #
# The raster tiles above are pixels only. To trim survey lines to real chart
# features (shorelines, docks, aids, hazards, and water shallower than a limit),
# we pull ENC VECTOR features from NOAA's ENCDirect ArcGIS MapServer - the same
# chart data, as geometry. The services are scale-banded; we pick the finest band
# that actually has coverage for the requested bbox. Depth_Area polygons carry
# DRVAL1/DRVAL2 (shallowest/deepest depth, m) - the basis of the min-depth test.
# Verified live 2026-07-20. Assembled results cache to charts/enc/ for offline
# missions (like the tile cache), with a short circuit breaker when offline.
ENC_BASE = "https://gis.charttools.noaa.gov/arcgis/rest/services/encdirect/%s/MapServer"
# ⚠ SIX BANDS ARE PUBLISHED AND FOUR WERE READ UNTIL 2026-10-12. The OVERVIEW band (usage 1) is the coarsest and is now
# the last fill: water charted only at that scale read as UNREAD and the planners refused it. The BERTHING band (usage
# 6, 65 cells - one of them at Eastport, US6ME56M) is finer than harbor and is read as a SUPPLEMENT where it reaches
# (ENC_BERTHING, _enc_tile_build): added whole, never displacing the harbor chart, so the seabed-gap check keeps the
# harbor chart's exact topology and both charts' hazards apply - more chart, never less.
ENC_BANDS = ["enc_harbour", "enc_approach", "enc_coastal", "enc_general", "enc_overview"]  # finest first
ENC_BERTHING = "enc_berthing"
ENC_LAYER_MAP_MAX_AGE_S = 86400         # a band's layer list is asked for again after this (_enc_layer_map): a day - the
                                         # listing is one 0.2 s request, and a republished service numbers its layers anew
                                         # (NOAA republished every band with group layers and prefixed names, 2026-10-19)
ENC_DIR = os.path.join(CHART_DIR, "enc")
# ⚠ NOAA'S CELLS FIRST, ENCDIRECT WHERE THEY CANNOT BE HAD (2026-11-21, Andy: "go ahead with phase 2, adding the cells
# to the console as a chart source", and "the console should show the pontoons and the other features ENCDirect never
# served"). ENCDirect - every answer below this line was its - stopped answering that day; NOAA's S-57 cells, the same
# charts, did not. A band's features and its coverage are read from the cells (enc_cells.py, s57.py, kept in S57_DIR)
# in ENCDirect's shape, and from ENCDirect only when a cell can be neither downloaded nor found kept (_cells_extract,
# _cells_coverage). Measured against his cached ENCDirect reads (tools/s57_match.py, 14 harbor areas): every feature
# ENCDirect served from a current cell pairs with one read here, the same geometry and every kept property equal. What
# the cells add: every class they hold, named as ENCDirect named it (_cell_namer) - the pontoons above all
# (Pontoon_line / Pontoon_area: docks, kept clear), and the virtual AIS marks, pipelines and boundaries, carried as
# `extra` like ENCDirect's other informational layers; NOAA's weekly corrections the week they are issued (ENCDirect
# lagged by days to weeks); and no canceled cell (ENCDirect served two). "encdirect" reads ENCDirect alone
# (`--enc-source encdirect`: an operator's way back, and a harness's that serves its own seeded chart cache).
ENC_SOURCE = "cells"
S57_DIR = os.path.join(CHART_DIR, "s57")
# ⚠ THE CORPS' RIVER CHARTS, A BAND OF THEIR OWN (2026-11-23, Andy: "add US Army Corps of Engineers (US inland rivers)
# to the available charts in the Console"). The U.S. Army Corps of Engineers' Inland ENCs of the rivers it keeps
# navigable (enc_cells.RiverCells: 109 cells on 21 rivers) and its buoy overlay (RiverBuoys) are read, with the cells
# the source, as ONE BAND, ENC_RIVER, kept in IENC_DIR. WHERE IT STANDS IS HIS CALL (asked 2026-11-23: "NOAA harbor
# wins"): below NOAA's harbor chart - and its berthing chart, a supplement to the harbor chart - and above NOAA's
# approach chart and every coarser one (_layered_bands). Where the two overlap - the lower Mississippi at Baton Rouge
# and New Orleans, the Atchafalaya at Morgan City, the Illinois at Chicago, the Tombigbee at Mobile - NOAA's harbor
# chart is read; up the rivers, where NOAA charts at most at approach scale or not at all, the Corps' is.
#   NEVER ENCDIRECT'S. ENCDirect serves NOAA's charts alone: a river band whose cells cannot be read is UNKNOWN
#   (`coverage_failed`), never asked of ENCDirect, and its squares are water that failed to read (_enc_leaves) - never
#   read from NOAA's coarser chart in its place. With `--enc-source encdirect` it is not read at all: that console reads
#   ENCDirect's charts and nothing more, as it did before this band.
#   DEPTHS AS CHARTED. A river cell's depths are below the river's own low-water reference plane, not the tide's datum:
#   no tide station's level is added to them (static/js/keepouts.js asCharted), whatever station is near.
ENC_RIVER = enc_cells.RIVER_BAND
IENC_DIR = os.path.join(CHART_DIR, "ienc")


def _layered_bands():
    """The bands the layered read reads, finest first (the berthing chart is read beside them, ENC_BERTHING): NOAA's,
    and with the cells the source the Corps' river band after NOAA's harbor chart (ENC_RIVER's note)."""
    if ENC_SOURCE != "cells":
        return list(ENC_BANDS)
    return ENC_BANDS[:1] + [ENC_RIVER] + ENC_BANDS[1:]        # NOAA's harbor chart is ENC_BANDS[0], its finest

# S-57 object classes we fetch, grouped by the punch-out ROLE they play. Layer ids
# differ per band, so we resolve them by class name at runtime (the ENCDirect
# layer name minus its "<Band>." prefix).
ENC_ROLES = {
    "land":          ["Land_Area"],
    "shore_line":    ["Coastline_line"],
    # Physical over-water STRUCTURES an ASV must go around, as AREAS: piers/wharves
    # (SLCONS), floating docks (FLODOC), dolphins/mooring facilities (MORFAC),
    # breakwaters/training walls (DYKCON), causeways, lock gates (GATCON), dams
    # (DAMCON), and permanently-moored hulks (HULKES).
    "dock":          ["Shoreline_Construction_area", "Floating_Dock_area",
                      "Mooring_Warping_Facility_area", "Dyke_area", "Causeway_area",
                      "Gate_area", "Dam_area", "Hulk_area",
                      # A DRY DOCK is a basin walled from the water, gated at its seaward end: a structure, and
                      # served only as `extra` until 2026-10-12 (the review: "all ENC components understood").
                      "Dry_Dock_area",
                      # A PONTOON AS AN AREA (2026-11-21): ENCDirect publishes no such layer in any band, so the
                      # harbor chart's 231 of them over 14 areas never reached the model; NOAA's cells hold them.
                      "Pontoon_area"],
    # ... and the same structures as LINES - finger piers are typically charted as
    # Shoreline_Construction_line / Mooring_Warping_Facility_line.
    # ⚠ PONTOON IS PUBLISHED IN ONE BAND ONLY - THE COASTAL ONE - AND THIS SAID "IN NO BAND" FOR SIX WEEKS. It was
    # dropped from this list because the harbor and approach maps carry no such layer, and the comment generalized
    # that to every band; the live service lists `Pontoon_line` in enc_coastal (measured 2026-10-12, all six bands'
    # layer lists in tests/fixtures/enc_layer_maps.json). A class is resolved PER BAND - and checked in every band.
    # ⇒ AND ENCDIRECT NEVER SERVED THE HARBOR BAND'S (2026-11-21): 1,584 pontoon lines over 14 harbor areas, Salem 486,
    # Portsmouth 359 - the console's model of a marina was its seabed's gaps (skin.js). NOAA's cells hold every one.
    "dock_line":     ["Shoreline_Construction_line",
                      "Floating_Dock_line", "Mooring_Warping_Facility_line",
                      "Dyke_line", "Causeway_line", "Gate_line", "Dam_line", "Pontoon_line"],
    # ── LAND TOO SMALL TO DRAW AS AN AREA (2026-10-12) ──────────────────────────────────────────────────────────────
    # LNDARE is charted as a POINT where an islet or a rock above high water is too small for an area at the cell's
    # scale, and as a LINE for a strip of land too narrow for one. Both were `extra` - and an extra is nothing to the
    # keep-out model - so the 151 islets of the Portsmouth tiles were in no keep-out at all. At low water the drying
    # area round each one (DRVAL1 -2.7) held them off; at +1.5 m of tide that area is navigable for a 1 m floor and
    # every one of the 151 read as open water to the small-class boat and the C-Worker (measured with the shipped keepouts.js).
    # They are LAND, under the land toggle, never passable by any tide. One role each, because a role gets one
    # geometry branch (tests/enc_roles.js 8).
    "land_point":    ["Land_Area_point"],
    "land_line":     ["Land_Area_line"],
    # ── WATER NOBODY HAS SOUNDED (2026-10-12) ───────────────────────────────────────────────────────────────────────
    # UNSARE is one of S-57's Group 1 objects: it tiles the seabed IN PLACE OF a depth area, so where it lies there is
    # NO Depth_Area - and the depth test, reading depth areas alone, saw no shallow water there: open water, for every
    # hull (11 of 11 at Erie). Its depth is UNKNOWN, and unknown is the conservative case here as everywhere: the page
    # holds it as water under every floor (keepouts.js depthExcluded), so it is refused under the depth toggle.
    "unsurveyed":    ["Unsurveyed_Area"],
    "depth_area":    ["Depth_Area"],
    "depth_contour": ["Depth_Contour_line"],
    "sounding":      ["Sounding_point"],
    # LATERAL channel marks (buoys + beacons) - the port/starboard-hand marks that
    # define the sides of a marked channel/fairway. Kept SEPARATE from generic
    # hazard points so the console can use them as channel walls (COLREGS Rule 9:
    # keep right between them) and extend the fairway out to the seaward gate.
    # CATLAM gives the side; the client also treats them geometrically per travel.
    "chan_mark":     ["Buoy_Lateral_point", "Beacon_Lateral_point"],
    # point obstructions: mid-channel/danger aids, piles/dolphins, isolated pier/hulk
    # points, rocks/wrecks (NOT lateral channel marks - those are chan_mark above).
    "hazard_point":  ["Buoy_Isolated_Danger_point",
                      "Buoy_Safe_Water_point", "Buoy_Special_Purpose_General_point",
                      "Beacon_Safe_Water_point",
                      "Beacon_Special_Purpose_General_point",
                      "Mooring_Warping_Facility_point", "Pile_point",
                      "Shoreline_Construction_point", "Hulk_point",
                      "Pylon_Bridge_Support_point",
                      # A CARDINAL MARK IS BOTH A PHYSICAL OBJECT AND A HAZARD INDICATOR:
                      # it is placed to say the safe water lies to the named side of it,
                      # so there is something to avoid on the other. The lateral,
                      # isolated-danger, safe-water and special-purpose buoys were all
                      # fetched and this one was not (Andy, 2026-08-31).
                      "Buoy_Cardinal_point",
                      "Underwater_Awash_Rock_point", "Obstruction_point", "Wreck_point",
                      # ── THINGS IN THE WATER THAT WERE ONLY EVER `extra` (2026-10-12) ─────────────────────────────
                      # The BEACON forms of the isolated-danger and cardinal marks (the approach band publishes them;
                      # the buoy forms were already here) - a beacon stands ON the danger it marks; a light float; and
                      # three charted objects whose extent the point does not give - an offshore platform, an
                      # aquaculture site, a fishing facility (stake, trap, weir). keepouts.js sizes those three by the
                      # assumed extent and never passes them on a sounding: they stand at the surface.
                      "Beacon_Isolated_Danger_point", "Beacon_Cardinal_point", "Light_Float_point",
                      "Offshore_Platform_point", "Marine_Farm_Culture_point", "Fishing_Facility_point"],
    # Aquaculture sites and offshore platforms as AREAS: half the sampled marine farms in his cached areas read as open
    # water to the model (2026-10-12), e.g. off Rye at 42.958 N 70.713 W. A fishing facility charted as an area is a
    # trap or weir field. A RIVER ROCK CHARTED AS AN AREA (2026-11-23): the Corps' catalog lets a rock be one, the IHO's
    # does not (s57.RULE_NAME_EXCEPTIONS) - named by its own words it reached no keep-out.
    "hazard_area":   ["Obstruction_area", "Wreck_area",
                      "Offshore_Platform_area", "Marine_Farm_Culture_area", "Fishing_Facility_area",
                      "Underwater_Awash_Rock_area"],
    # OBSTRUCTIONS AS LINES. The point and area forms were fetched and the line was not,
    # so a linear obstruction - a submerged barrier, a ruined training wall, a line of
    # piles charted as one object - was invisible to the keep-out model. The same for a fish weir, an aquaculture
    # longline and an oil boom charted as a line (2026-10-12).
    "hazard_line":   ["Obstruction_line", "Marine_Farm_Culture_line", "Fishing_Facility_line", "Oil_Barrier_line"],
    # ⚠ BRIDGES SPLIT IN TWO, AND THE SPLIT IS THE WHOLE POINT.
    #   the SUPPORTS are a hard obstruction at the waterline - a pylon is a pier that
    #     happens to hold something up, and hitting one is the same as hitting a pier;
    #   the SPAN is OVERHEAD. A Bridge_area covers the water it crosses, and enforcing it
    #     as a keep-out would refuse every passage under a bridge - which for a hull with
    #     1 m of air draft is wrong on every bridge there is.
    # So both are FETCHED (the span is worth having cached and drawable) and only the
    # supports are enforced unconditionally.
    # ⚠ THE SPAN IS ENFORCED WHEN IT IS TOO LOW FOR HER (2026-10-12). "Wrong on every bridge there is" held for a hull
    # with a meter of air draft; it does not for a DriX standing 2.85 m above the water, and New Castle's fixed bridges
    # clear 1.8, 2.1 and 2.4 m (VERCLR, measured live). So the span carries its clearances (VERCLR, VERCCL for an
    # opening bridge shut - she cannot ask for an opening - VERCOP, HORCLR: the kept properties below) and keepouts.js holds it as
    # a keep-out where that clearance is under the hull's air draft plus its overhead clearance (vessels/*.json
    # hull.air_draft_m, planning.overhead_clearance_m), or where no clearance is charted. A hull with no air draft
    # declared gets no overhead check, as before.
    # AREA only - the pylon POINT class sits in `hazard_point` above, because the
    # client's keep-out dispatch is an if/else chain on geometry and a role can belong to
    # exactly one branch. A point in the ring branch yields no rings and is dropped.
    "bridge":        ["Pylon_Bridge_Support_area"],
    "bridge_span":   ["Bridge_area", "Bridge_line"],
    # OVERHEAD LINES AND STRUCTURES, judged exactly as a span: a power cable at 4.8 m over the Piscataqua is a wall to a
    # 2.85 m hull with a meter of margin. Cables were `extra` until 2026-10-12.
    "overhead":      ["Cable_Overhead_line", "Pipeline_Overhead_line", "Conveyor_line", "Conveyor_area"],
    "dredged":       ["Dredged_Area"],
    # ⚠ "Restricted_Area_area", NOT "Restricted_Area" - the published layer carries the
    # geometry suffix like the rest of them. The name was wrong from the day this role was
    # added, and because an unresolved class is SILENTLY SKIPPED (`if cls in lm` in the
    # fetch), the role fetched nothing, ever: ZERO restricted features across 110 real
    # cached extracts. The operator's "Dredged / restricted" enforcement checkbox has only
    # ever enforced the dredged half of what it says.
    # ⚠⚠ AND IN THE COASTAL, GENERAL AND OVERVIEW BANDS IT IS "Restricted_Area" (measured 2026-10-12). The fix above
    # was right for the two bands it was checked in and wrong for the other three, so the layered read - which fills
    # from the coarse bands wherever there is no harbor chart - fetched no restricted area there: 45 coastal and 13
    # general polygons in the Gulf of Maine alone. BOTH names: each band resolves the one it publishes.
    "restricted":    ["Restricted_Area_area", "Restricted_Area"],
    # ── WHERE COLREGS RULE 9 APPLIES, READ OFF THE CHART ────────────────────
    # Andy, 2026-08-31: "Rule 9 is being improperly applied ... It applies only
    # within narrow channels. ... In open bay or open ocean transits and while
    # running various survey patterns the rule should not be considered."
    #
    # He is right, and the old test was the reason: the lane fired wherever a
    # perpendicular ray-march found SOMETHING within reach on both sides -
    # max(120, buffer*30) = 150 m at the shipped buffer, so any water with banks
    # 300 m apart was treated as a narrow channel. That is most of a bay.
    #
    # A narrow channel is not a shape you can infer from two distances. It is a
    # CHARTED OBJECT, and S-57 names it. Rule 9's own words are "a narrow channel
    # or fairway":
    #   FAIRWY (Fairway_area)  - the designated lane for larger vessels. This IS
    #                            the object the rule is written about.
    #   DRGARE (Dredged_Area)  - depth artificially maintained, so a deep-draft
    #                            vessel "can safely navigate only within" it,
    #                            which is Rule 9(b)'s own test.
    # Already extracted above as "dredged" for the survey depth window; named
    # here too because the ROLE is different - one clips coverage, the other
    # decides whether a rule of the road is in force.
    #
    # DELIBERATELY NOT HERE, and it is not an oversight:
    #   TCTSBL / Traffic_Separation_* - that is RULE 10, a different rule with
    #     different duties. Andy: "There are other rules that should apply which
    #     we'll deal with later."
    #   RECTRC / Recommended_Track   - a recommended route is neither a narrow
    #     channel nor a fairway. Following one is good practice, not Rule 9.
    #   DWRTPT / Deep_Water_Route    - a routing measure, same reasoning.
    "fairway":       ["Fairway_area"],
    # ── THE CHART'S ROUTING MEASURES (Andy, 2026-12-04: "In the ENC there is other types of channels that the ASV is
    # not recognizing. Approaches to harbors have Fairways, Recommended Tracks, Navigation Lines, Two-Way Route, etc.
    # Take these ENC components and apply them to the path following routines so the ASV recognizes them.") ─────────
    # The "later" the note above kept TSS and the deep-water routes for: their own roles, NOT the fairway's - a routing
    # measure is no Rule 9 object, and the survey's channel rules, the Rule 9 scope and deep water first read the
    # fairway role and nothing here (keepouts.js routeAreas: `ko.routes`, beside `ko.chans`, not in it). His calls:
    #   a TWO-WAY ROUTE and a DEEP-WATER ROUTE are ridden like a fairway - three quarters across, she is brought into
    #     one beside her, and in one wider than 800 m she keeps to its starboard half (Portland's whole harbor approach
    #     is charted as a deep-water route; Boston's whale-avoidance routes as two-way routes 2.6-3.7 km wide);
    #   a TRAFFIC SEPARATION SCHEME's lanes are used WITH THE FLOW (ORIENT, kept below), on the lane's starboard edge,
    #     never against it; never along the separation zone; crossed square to the flow (a recommended traffic lane
    #     part, one-way by its own definition, the same);
    #   a PRECAUTIONARY AREA is named on the plan; the route is not changed for it (harbor entrances lie inside them).
    # NOT READ: a separation line, a scheme crossing or roundabout, an inshore traffic zone, a recommended route
    # centerline - none in the 336 cells his charts are read from (2026-12-04); a ferry route, a deep-water route's
    # centerline and a scheme's boundary - no rule asked of them. All stay `extra`, held and drawable.
    "route":         ["Two_Way_Route_Part_area", "Deep_Water_Route_Part_area",
                      "Traffic_Separation_Scheme_Lane_Part_area", "Recommended_Traffic_Lane_Part_area"],
    "tss_zone":      ["Traffic_Separation_Zone_area"],
    "precaution":    ["Precautionary_Area"],
}
# CATLAM = category of lateral mark (1 port-hand, 2 starboard-hand, 3 pref-chan-to-
# stbd, 4 pref-chan-to-port); COLOUR for the buoy symbol. Kept for chan_mark use.
# ⚠ AND WHAT THE REST OF THE MODEL READS (2026-10-12). keepouts.js and routing.js read CATREA and INFORM (a restricted
# area's identity, which merges the pieces the service cuts at cell seams) and RESTRN, and none of the three was ever
# kept - so every restricted piece keyed on its name alone. routing.js said the service "publishes no attribute that
# tells" a no-discharge zone from the Naval Shipyard's restricted area; it does - INFORM reads "40 CFR 140" for one and
# "33 CFR 334.50" for the other - and that claim was measured through this filter. Also kept now:
#   WATLEV  water level effect (1 partly submerged at high water, 2 always dry, 3 always under water, 4 covers and
#           uncovers, 5 awash, 7 floating) - a rock always dry is never passed on a sounding (keepouts.js hazPassable);
#   QUASOU  quality of the sounding - a doubtful, unreliable or only reported VALSOU passes nothing (hazPassable);
#   EXPSOU, CATWRK, CATOBS, CATCAM, CONDTN, TRAFIC - what the object is, carried for the operator and later rules;
#   VERCLR VERCCL VERCOP HORCLR CATBRG - a bridge's and an overhead line's clearances (the `bridge_span` note above).
#   CATSLC CATSCF CATHAF (2026-10-16, Massachusetts' 150 ft of "a marina, boat launching facility, raft or float",
#           static/js/speedzones.js): what a shoreline construction is (a "ramp" from a "pier"), a small-craft facility
#           and a harbor facility ("yacht harbor" from "ferry terminal") - text, as ENCDirect publishes them. A tile read
#           before carries none of the three; it is read again within ENC_TILE_FRESH_S.
#   CATGAT (2026-10-18, the lock transit - static/js/locks.js): what a gate is - "lock gate" at Canaveral, whose two are
#           the lock's only charted trace (no Lock_Basin_area); text. A gate that says it is no lock gate is never paired
#           into a lock; a tile read before carries none, and its gates may still pair (the operator's opt-in checks it).
#   CATMOR (2026-11-01, AIS contacts alongside - static/js/ais_keepout.js chartBerth): what a mooring facility is - a
#           dolphin, bollard, tie-up wall or post is a berth a vessel lies at; a mooring buoy (7) is one she swings round.
#           Never kept until today, so every dolphin read as no berth. Code or text, as ENCDirect publishes it; a tile
#           read before carries none until it is read again within ENC_TILE_FRESH_S.
#   ORIENT (2026-12-04, the routing measures - ENC_ROLES "route"): the direction of a traffic lane's flow, or the line a
#           two-way route or a deep-water route runs on, degrees true - a NUMBER (ENC_NUMERIC_PROPS). A tile written before
#           it was kept carries none on any route, and is read again behind the copy served (_enc_route_unread): a
#           lane whose direction is unread is kept out of, never guessed (keepouts.js routeAreas).
#   CATNAV (2026-12-04, Andy: "keep CATNAV"): what a range line (Navigation_Line) is - a leading line bearing a
#           recommended track (3), a transit line (2) or a clearing line (1), which marks the edge of a danger, not a
#           lane. Kept for the page; no rule reads it yet - a leading line lays no lane of its own (static/js/keepouts.js,
#           A RANGE IS LAID BY ITS TRACK: read in a box, one cut short of its track laid corridors toward its lights).
#           Code or text, as ENCDirect publishes it; a tile read before carries none until it is read again within
#           ENC_TILE_FRESH_S.
ENC_KEEP_PROPS = ("DRVAL1", "DRVAL2", "VALSOU", "VALDCO", "OBJNAM", "CATLAM", "COLOUR",
                  "CATREA", "INFORM", "RESTRN", "WATLEV", "QUASOU", "EXPSOU", "CATWRK", "CATOBS", "CATCAM",
                  "CONDTN", "TRAFIC", "ORIENT", "VERCLR", "VERCCL", "VERCOP", "HORCLR", "CATBRG", "CATSLC", "CATSCF",
                  "CATHAF", "CATMOR", "CATNAV", "CATGAT")
# ...and the ones the nogo model does ARITHMETIC or comparison on, which have to be NUMBERS.
ENC_NUMERIC_PROPS = frozenset(("DRVAL1", "DRVAL2", "VALSOU", "VALDCO", "WATLEV",
                               "VERCLR", "VERCCL", "VERCOP", "HORCLR", "ORIENT"))
# A CLASS'S ROLE IS DECIDED HERE AND APPLIED WHERE A FEATURE IS SERVED (2026-10-12), not only where it was fetched: a tile
# written before a class had a role carries it as `extra`, and the 151 islets in his Portsmouth tiles were exactly that.
# fetch_enc_layered and the passage grid re-tag every feature by this table (_enc_retag), so a role given to a class
# reaches every tile already on disk - which is what holding every layer was for (fetch_enc_features' v5 note).
_ENC_ROLE_OF = {c: r for r, cs in ENC_ROLES.items() for c in cs}
# THE LAYERS THE MODEL ACTS ON: every named class but the two that are only ever drawn (soundings and contours reach no
# keep-out, lane or rule). One of these failing makes its tile water not read (fetch_enc_layered, _corridor_one).
_ENC_DRAWN_ONLY_ROLES = ("sounding", "depth_contour")
# ... AND THE CLASSES A RULE READS WITHOUT A ROLE (the 2026-10-18 review, finding 6). Massachusetts' 150-ft band stands off a
# marina or a launch: static/js/speedzones.js maFacility reads Small_Craft_Facility_* and Harbour_Facility_*, which no role
# names (they ride as `extra`). A read that lost one of them was served, used and said to be whole - the band not built and
# nothing saying so. tests/enc_acquire.py holds this list to what speedzones.js reads.
_ENC_RULE_CLASSES = ("Small_Craft_Facility_area", "Small_Craft_Facility_point", "Harbour_Facility_area", "Harbour_Facility_point")
_ENC_ACTED_ON = (frozenset(c for r, cs in ENC_ROLES.items() if r not in _ENC_DRAWN_ONLY_ROLES for c in cs)
                 | frozenset(_ENC_RULE_CLASSES))


def _enc_retag(ft):
    """The feature with its class's role today (a copy when that differs from the one it was stored with)."""
    r = _ENC_ROLE_OF.get(ft.get("cls"))
    return dict(ft, role=r) if r and r != ft.get("role") else ft


# ⚠ A CLEARANCE AN OLDER READER NEVER KEPT IS NOT READ - IT IS NOT "NONE CHARTED" (2026-10-12, Andy's Go-To to Adams
# Point). The page holds a span with no charted clearance as too low (keepouts.js overheadBlocks), which is right for a
# span the CHART gives none. A tile kept before that day carries no clearance on ANY span - the reader dropped them - and
# served as the fallback it made every bridge on the Piscataqua a wall to the DriX: Memorial, Sarah Mildred Long and
# I-95 alike, so a Go-To upriver was refused at her own floor while the console sat on the older copy. Such a span is
# marked `clr_unread`: nothing overhead is judged on it - the answer before overhead was judged at all - and the OLD
# CHART note says so.
def _clr_unread(ft):
    return dict(ft, clr_unread=True) if ft.get("role") in ("bridge_span", "overhead") else ft


def _enc_num(value):
    """A numeric ENC attribute as a number, or None if it will not read as one."""
    if isinstance(value, bool):          # True is an int in Python; it is not a depth
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value.strip())
        except ValueError:
            return None
    return None


def _enc_keep_props(props):
    """
    The properties worth carrying, with the numeric ones AS NUMBERS.

    A TRIP-WIRE, NOT A FIX: this console cannot have the fault today, and this
    is here so it cannot acquire one silently.

    WHAT HAPPENED NEXT DOOR, 2026-08-26. WorldView drew a mission that detoured
    around a charted rock with 5.1 m of water over it. `hazExtent` - the same
    body this console runs, adopted from asv_core - exempts a point hazard the
    chart has sounded, and it tests `typeof vs === 'number'`. S-57 attributes
    come off a CELL as text, so the value it saw was the string "5.1", the test
    failed, the rock read as unsounded and took the full 50 m assumed radius.

    WHY IT IS NOT US, MEASURED. This console has ONE chart source - `_enc_query`
    with `f=geojson` - and ArcGIS types its numeric fields. Run over this
    console's own cache: 629 point hazards, 48 of them sounded, ZERO with a
    string VALSOU, and ZERO kept as a hazard despite having enough water over
    them. There is no local S-57 reader here and no operator chart-file import;
    both are WorldView's, and they are the only two roads the text traveled.

    SO WHAT IS THIS FOR. The day a second source appears - a cell read off a
    disk, an imported GeoJSON, a different service - the fault lands again and
    NOTHING would catch it, because every fixture in this estate feeds VALSOU as
    a NUMBER. That is the shape of the whole defect: the tests agreed with code
    that could not read the wire. Coercing here makes a new source safe by
    construction, and `tests/enc_extract.py` feeds this the string form so the
    guarantee is checked rather than asserted.

    THAT DAY CAME (2026-11-21): NOAA's cells, read here by s57.py (_cells_extract).
    s57.py gives a float or integer attribute as a number already - ENCDirect's
    form, tests/s57_reader.py - and every feature it reads still comes through
    this function, so a cell that carries a number as text is caught here too.

    An unreadable numeric attribute is DROPPED, not carried as text: absent
    means unknown and unknown is the conservative case, which is the answer the
    string was accidentally producing anyway - now for a stated reason instead
    of a type test failing quietly.
    """
    kept = {}
    for k in ENC_KEEP_PROPS:
        v = (props or {}).get(k)
        if v is None:
            continue
        if k in ENC_NUMERIC_PROPS:
            n = _enc_num(v)
            if n is None:
                continue
            kept[k] = n
        else:
            kept[k] = v
    return kept


_enc_layermaps = {}          # band -> {className: layerId}
_enc_layermap_lock = threading.Lock()
_enc_down_until = 0.0        # circuit breaker (monotonic deadline)

# ⚠ ONE TLS CONTEXT FOR EVERY CHART QUERY (2026-10-12, Andy: "is reader speed a function of the hardware it's running
# on?"). Measured on one Portsmouth tile, 616 requests: 36 s of CPU in a 45 s read, and cProfile put 22.5 s of it in
# building a TLS context per request - urlopen without one makes a fresh default context each call, and on Windows
# that loads the certificate store twice (load_verify_locations 13.2 s, enum_certificates 9.3 s, 1,232 calls). One
# context, made once and shared (an SSLContext is safe across threads), is the same verification, loaded once.
# ⇒ AND EVERY OTHER urlopen OF THE CONSOLE'S (2026-11-14): the name is its first use. The chart image's tiles came
# next (fetch_tile), then NOAA's water, tide, buoy and density readers, the geocoder, the model-server probe and the
# AIS proxy - each a few requests a pass (2-8 measured, under half a second of CPU saved a pass: small), but one
# rule is one test (tests/enc_acquire.py 10d: no urlopen in the console's own modules without context=). ofs_s3,
# stofs and stream_fusion keep one each (`_tls()`, they cannot import this); currents.py and ais_service.py are
# VENDORED from asv_core and are changed there, not here.
_enc_ssl_lock = threading.Lock()
_enc_ssl_ctx = None


def _enc_ssl():
    global _enc_ssl_ctx
    with _enc_ssl_lock:
        if _enc_ssl_ctx is None:
            _enc_ssl_ctx = ssl.create_default_context()
        return _enc_ssl_ctx


def _enc_listing(band, timeout=20.0):
    """The band's MapServer listing (?f=json) - raising on NOAA's HTTP-200 fault, or a listing without layers, so that
    _enc_retry asks again (2026-10-19: the fault came on every other request, and one answer decided a day's map)."""
    req = urllib.request.Request(ENC_BASE % band + "?f=json", headers={"User-Agent": "ASV-Console/1.0"})
    with urllib.request.urlopen(req, timeout=timeout, context=_enc_ssl()) as r:
        info = json.loads(r.read())
    if not isinstance(info, dict) or not info.get("layers"):
        err = (info.get("error") or {}) if isinstance(info, dict) else {}
        raise ValueError("ENC %s: %s" % (band, (err.get("message") if isinstance(err, dict) else None) or "a listing without layers"))
    return info


def _enc_layer_map(band, timeout=20.0):
    """Return {className: layerId} for a band, cached in memory + on disk. A class is the layer's name past any group
    prefix ("Harbor.Depth_Area" is Depth_Area: NOAA's 2026-10-19 republish put every layer under a group), group layers
    (no geometryType) skipped."""
    with _enc_layermap_lock:
        if band in _enc_layermaps:
            return _enc_layermaps[band]
    path = os.path.join(ENC_DIR, band, "_layers.json")
    m = None
    try:
        with open(path, "r", encoding="utf-8") as f:
            m = json.load(f)
        # ⚠ A LAYER MAP IS ASKED FOR AGAIN ONCE A MONTH (2026-10-12). It was kept for ever, and a republished service
        # can number its layers anew: a stale map then asks layer 227 for depth areas and gets something else under the
        # depth role. Measured: his maps of July 22 and August 5 still matched the live service exactly - this is a
        # renewal, not a repair. A renewal that fails keeps the old map.
        old = m if time.time() - os.path.getmtime(path) > ENC_LAYER_MAP_MAX_AGE_S else None
        if old is not None:
            m = None
    except (OSError, ValueError, http.client.HTTPException):
        old = None
    if m is None:
        try:
            info = _enc_retry(_enc_listing, band, timeout)
        except (OSError, ValueError, http.client.HTTPException):
            info = None
        m = {}
        for L in (info or {}).get("layers", []):
            if L.get("geometryType"):            # skip group layers
                m[(L.get("name") or "").split(".")[-1]] = L["id"]
        if not m and old:
            with _enc_layermap_lock:
                _enc_layermaps[band] = old
            return old
        if info is None:
            return {}
        # ⚠⚠ A FAILED SERVICE IS NOT A LAYERLESS ONE. ArcGIS REST answers its own faults with
        # HTTP 200 and {"error": ...} and no "layers" - which parses fine and leaves this map
        # EMPTY. This file carries no version and no TTL, so caching that makes one bad minute
        # at NOAA the permanent truth about the whole band: every later extract reads back an
        # empty map, builds no jobs, and the console has no ENC there for ever. Refused the
        # same way the transport failure above is - return {} and write nothing.
        if not m:
            print("[enc] REFUSING TO CACHE an empty layer map for %s - the service answered "
                  "with no usable layers; re-fetched next time" % band, flush=True)
            return {}
        _cache_json(path, m)
    with _enc_layermap_lock:
        _enc_layermaps[band] = m
    return m


def _enc_query(band, layer_id, bbox, timeout=25.0, count_only=False, max_records=2000):
    """Query one ENCDirect layer for a bbox -> GeoJSON dict (or {'count':n})."""
    xmin, ymin, xmax, ymax = bbox
    params = {
        "geometry": "%f,%f,%f,%f" % (xmin, ymin, xmax, ymax),
        "geometryType": "esriGeometryEnvelope", "inSR": "4326", "outSR": "4326",
        "spatialRel": "esriSpatialRelIntersects",
    }
    if count_only:
        params["returnCountOnly"] = "true"
        params["f"] = "json"
    else:
        # outFields=* : a per-layer field list 400s on any layer missing a field
        # (e.g. VALSOU on Depth_Area). We keep only ENC_KEEP_PROPS after parsing.
        params["outFields"] = "*"
        params["returnGeometry"] = "true"
        params["f"] = "geojson"
        params["resultRecordCount"] = str(max_records)
    url = ENC_BASE % band + "/%d/query?" % layer_id + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": "ASV-Console/1.0"})
    with urllib.request.urlopen(req, timeout=timeout, context=_enc_ssl()) as r:
        d = json.loads(r.read())
    # ⚠ THE SAME HTTP-200 FAULT _enc_query_ids REFUSES (2026-10-19): on the count probe a fault has no `count`, which read
    # as 0 - "no coverage here" - and the band pick fell to the coarser band for water the finer chart covers.
    if isinstance(d, dict) and isinstance(d.get("error"), dict):
        raise ValueError("ENC %s/%d: %s" % (band, layer_id, d["error"].get("message") or "service error"))
    return d


def _enc_query_ids(band, layer_id, bbox, timeout=25.0):
    """Object IDs intersecting bbox (returnIdsOnly). This is the RELIABLE spatial
    query: several NOAA ENC layers (e.g. Shoreline_Construction_line - the finger
    piers) return the correct count/ids here but ZERO features to a spatial query
    that also asks for geometry, so we must resolve ids first then fetch by id."""
    xmin, ymin, xmax, ymax = bbox
    params = {
        "geometry": "%f,%f,%f,%f" % (xmin, ymin, xmax, ymax),
        "geometryType": "esriGeometryEnvelope", "inSR": "4326",
        "spatialRel": "esriSpatialRelIntersects", "returnIdsOnly": "true", "f": "json",
    }
    url = ENC_BASE % band + "/%d/query?" % layer_id + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": "ASV-Console/1.0"})
    with urllib.request.urlopen(req, timeout=timeout, context=_enc_ssl()) as r:
        d = json.loads(r.read())
    # ⚠⚠ AN ARCGIS ERROR PAYLOAD IS NOT AN EMPTY LAYER. The REST service reports its own
    # faults as HTTP 200 with {"error": {...}} and no objectIds, which parses perfectly and
    # falls straight through the `or []` below - so a refusal arrived at the caller wearing
    # the exact shape of "there is nothing of this class here". That is the hole the extract's
    # `ok` flag exists to see, and it cannot see it unless this raises. Both callers already
    # catch (OSError, ValueError), so nothing above needs changing.
    if isinstance(d.get("error"), dict):
        raise ValueError("ENC %s/%d: %s"
                         % (band, layer_id, d["error"].get("message") or "service error"))
    return d.get("objectIds") or (d.get("properties") or {}).get("objectIds") or []


def _enc_query_by_ids(band, layer_id, ids, timeout=30.0, batch=200):
    """Fetch GeoJSON geometry for explicit object ids (batched). Reliable where the
    bbox+returnGeometry query flakes to empty."""
    feats = []
    for i in range(0, len(ids), batch):
        chunk = ids[i:i + batch]
        params = {
            "objectIds": ",".join(str(x) for x in chunk),
            "outFields": "*", "returnGeometry": "true", "outSR": "4326", "f": "geojson",
        }
        url = ENC_BASE % band + "/%d/query?" % layer_id + urllib.parse.urlencode(params)
        req = urllib.request.Request(url, headers={"User-Agent": "ASV-Console/1.0"})
        with urllib.request.urlopen(req, timeout=timeout, context=_enc_ssl()) as r:
            d = json.loads(r.read())
        # ⚠⚠ THE SAME HTTP-200 FAULT _enc_query_ids REFUSES, ON THE OTHER HALF OF THE READ (2026-10-12). This answered
        # an {"error": ...} payload with `.get("features", [])` - no features, no exception - and the caller's length
        # test ran only on its fallback path, so a layer whose geometry NOAA refused was marked whole and the tile kept
        # for good (a stubbed answer of 0 of 5 features came back `complete: True`). Raised here; the caller retries.
        if isinstance(d, dict) and isinstance(d.get("error"), dict):
            raise ValueError("ENC %s/%d by id: %s" % (band, layer_id, d["error"].get("message") or "service error"))
        if isinstance(d, dict) and d.get("exceededTransferLimit"):
            raise ValueError("ENC %s/%d by id: the service cut the answer short" % (band, layer_id))
        feats.extend((d or {}).get("features") or [])
    return feats


# ⚠ A READ IS TRIED TWELVE TIMES BEFORE A LAYER IS CALLED FAILED (2026-10-19; three since 2026-10-12). Measured
# 2026-08-16: at 8 queries in flight a 39-layer extract lost 1-4 random layers on every run, while 4 in flight with 4
# attempts came back whole. Measured 2026-10-19, with NOAA mid-republish: 47 of 94 sequential requests answered the
# "Could not find service" fault, each in 0.14 s, at random - and at 2, 4 or 8 in flight alike, so it is no rate limit
# and no node to stick to. A tile is some six hundred queries and fails WHOLE for one acted-on layer (fetch_enc_layered:
# its squares are unread), so three tries at a 45 percent loss left a tenth of its layers failed; twelve, each
# independent, leave 0.45^12 - one query in fourteen thousand. The waits grow, so a service that is truly overloaded is
# not hammered; a dead link (OSError) is not tried again at all (_enc_retry). A failed layer is never cached.
ENC_QUERY_ATTEMPTS = 12
ENC_QUERY_BACKOFF_S = (0.2, 0.3, 0.5, 0.8, 1.2, 1.5, 2.0)


def _enc_fault_say(e):
    """NOAA's fault in words the operator can act on. ENCDirect answers a stopped or restarting instance of a service with
    HTTP 200 and {"error": {"code": 500, "message": "Error handling service request :Could not find service. Service may
    be stopped or it may not be configured."}} - measured 2026-10-19 on 47 of 94 requests over 75 s, at random (not in
    bursts; 2, 4 and 8 in flight lost alike; a kept connection no better), while the folder listed six new enc_gp_*
    services: a server mid-republish. The raw sentence reached the page's banner."""
    s = str(e)
    if "Could not find service" in s:
        return ("NOAA's chart service answered 'Could not find service' - a stopped or restarting service on its server; "
                "each query is tried again, up to %d times" % ENC_QUERY_ATTEMPTS)
    return s[:200]


def _enc_retry(fn, *args):
    """fn(*args), again after a short wait when the SERVICE refused (an error payload, a short answer, an HTTP error
    status, a body cut mid-read), ENC_QUERY_ATTEMPTS times in all; the last raises. A link that is down (a timeout, no
    route) raises at once: three 25 s timeouts on a dead link would hold every chart read 75 s before the copy on disk
    is served.
    ⚠ http.client.IncompleteRead IS NEITHER AN OSError NOR A ValueError (the 2026-10-16 review, finding 9): a body cut
    mid-read - ordinary on a satellite link, and caught by the water-level readers - was caught by NOTHING in this reader,
    and one such cut among a tile's ~600 queries unwound the whole build: the child exited 1, the stale copy was not
    served, and nothing was held, so the next read built it again. Every except in the reader takes HTTPException now."""
    for k in range(ENC_QUERY_ATTEMPTS):
        try:
            return fn(*args)
        except (urllib.error.HTTPError, ValueError, http.client.HTTPException):
            if k == ENC_QUERY_ATTEMPTS - 1:
                raise
            time.sleep(ENC_QUERY_BACKOFF_S[min(k, len(ENC_QUERY_BACKOFF_S) - 1)])


def _enc_count(band, layer_id, bbox):
    return int(_enc_query(band, layer_id, bbox, count_only=True).get("count", 0))


def _band_word(band):
    """The operator's word for an ENC band key: the key stripped of its enc_ prefix, respelled American -
    NOAA spells its harbor-scale band "harbour" and the operator reads "harbor" (Andy, 2026-11-01, on the
    strings printing the key as it comes: "Change them"). Served NOTES say the word; keys stay keys
    everywhere data flows - wire fields ("band"/"bands"/"coverage_failed", the corridor tally), cache
    paths, URLs, and the "ENC %s/%d" fault family. An unknown key passes through stripped (suites feed
    synthetic bands). The page's bandWord is this function's mirror for page-built strings, and
    tests/spelling.js 7b + tests/enc_acquire.py pin both the map and that no served note bypasses it."""
    if not band:
        return "?"
    w = str(band).replace("enc_", "", 1)
    return "harbor" if w == "harbour" else w


def _enc_pick_band(bbox, errors=None):
    """Finest ENC band with Depth_Area or Land_Area coverage in the bbox - or None: no band reaches it, OR a band's probe
    FAILED (noted in `errors`, a list, when given: band and fault), so a caller can tell "no chart here" from "the
    service did not answer" (the 2026-10-18 review, finding 7).
    ⚠ A FAILED PROBE NEVER FALLS TO A COARSER BAND (2026-10-19). A harbor probe NOAA refused read as "the harbor chart
    does not reach here" and the pick went on to the approach band: the same water on a coarser chart, its piers and
    dredged edges gone from the model - and with the fault on every other request, half the picks. Each probe is tried
    again (_enc_retry); a band that still fails ends the pick, and so does a band whose layer list cannot be had."""
    for band in ENC_BANDS:
        lm = _enc_layer_map(band)
        if not lm:
            if errors is not None:
                errors.append("%s: its layer list could not be read" % _band_word(band))
            return None
        for cls in ("Depth_Area", "Land_Area"):
            lid = lm.get(cls)
            if lid is None:
                continue
            try:
                if _enc_retry(_enc_count, band, lid, bbox) > 0:
                    return band
            except (OSError, ValueError, http.client.HTTPException) as e:
                if errors is not None:
                    errors.append("%s: %s" % (_band_word(band), _enc_fault_say(e)))
                return None
    return None


def _bbox_key(bbox):
    """The cache key for a bbox, %.4f per edge. ONE function on purpose: the features
    cache and the chartinfo cache used to carry byte-identical copies of this format
    string, which is how a mutation runner once matched its anchor TWICE and skipped -
    the duplication was invisible until something tried to hold one copy still. A key
    format change now moves both caches together, and both suites' cache checks watch it."""
    return "%.4f_%.4f_%.4f_%.4f" % tuple(bbox)


# ── THE CELLS AS THE SOURCE (ENC_SOURCE, 2026-11-21) ─────────────────────────────────────────────────────────────────
# A band's features and coverage read from NOAA's cells (enc_cells.CellSource), answered as ENCDirect answered them, so
# a cell's answer stands where ENCDirect's stood: the same roles, the same kept properties, the same layer names.
#   NAMES. The page finds a feature by its layer name (Gate_line, Wreck_point, Mooring_Warping_Facility_point...), so a
#   class read from a cell takes the name ENCDirect gave it IN THAT BAND, else another band's name for it, else the
#   rule's (s57.layer_name) - data/s57/encdirect_layers.json, every band's list as published 2026-10-12. The two forms
#   of Restricted_Area come out as each band served them; a class ENCDirect never served (Pontoon_area) by the rule.
#   WHAT ENCDIRECT NEVER SERVED is read too (Andy, 2026-11-21: "the console should show the pontoons and the other
#   features ENCDirect never served"): the harbor band's pontoon lines and areas take the dock roles (ENC_ROLES) - kept
#   clear and drawn as structures - and every other class arrives `extra`, as every layer the roles do not name always
#   has: carried, never a keep-out. Among them the virtual AIS marks (NEWOBJ): a mark broadcast by radio with nothing in
#   the water, so not an obstacle.
#   ⚠ A BAND'S COVERAGE AND ITS FEATURES COME FROM ONE SOURCE (_enc_tile_build). ENCDirect's coverage with the cells'
#   features says a band charts squares it holds nothing for (ENCDirect still served cells NOAA had canceled), and a square
#   a band "covers" with no land and no depth in it reads as open water. So the layered read asks the cells for a
#   band's coverage first and then reads that band's features from whichever source answered it - never the other.
#   FAILURES. A cell that can be neither downloaded nor found kept, or will not read, raises here; the caller reads
#   ENCDirect instead (fetch_enc_features) or reads that band from ENCDirect whole (_enc_tile_build). A cell read from an
#   older copy (`stale_cells`) is served, never kept.
_enc_cells_src = None
_enc_cells_lock = threading.Lock()
_ENC_LAYER_NAMES_PATH = os.path.join(APP_DIR, "data", "s57", "encdirect_layers.json")
_enc_namers = {}


def _cells():
    """The process's one cell source (kept in S57_DIR, the console's shared TLS context)."""
    global _enc_cells_src
    with _enc_cells_lock:
        if _enc_cells_src is None or _enc_cells_src.root != S57_DIR:
            _enc_cells_src = enc_cells.CellSource(S57_DIR, ssl_context=_enc_ssl)
        return _enc_cells_src


_enc_river_src = None


def _river_sources():
    """(river cells, buoy overlay): the process's one pair of the Corps' sources (kept in IENC_DIR, ENC_RIVER's note)."""
    global _enc_river_src
    with _enc_cells_lock:
        if _enc_river_src is None or _enc_river_src[0].root != IENC_DIR:
            _enc_river_src = (enc_cells.RiverCells(IENC_DIR, ssl_context=_enc_ssl),
                              enc_cells.RiverBuoys(IENC_DIR, ssl_context=_enc_ssl))
        return _enc_river_src


def _band_source(band):
    """The source a band's cells are read from: the Corps' river cells for ENC_RIVER, NOAA's for every other band."""
    return _river_sources()[0] if band == ENC_RIVER else _cells()


def _inland_only(only):
    """`only` (class acronyms) with each one's inland form beside it ("depare" for DEPARE): a river cell may chart its
    depth, its land or its coverage under the inland catalog's class (s57.inland_twin)."""
    if only is None:
        return None
    acr = s57.catalog()["acr_objl"]
    return set(only) | {a.lower() for a in only
                        if acr.get(a.lower(), 0) >= s57.INLAND_FIRST_CODE and s57.inland_twin(a.lower()) == a}


class RiverCellsFailed(OSError):
    """The Corps' river cells (or its buoy overlay) could not be had or read: never answered from ENCDirect, which
    serves NOAA's charts alone (ENC_RIVER's note)."""


def _band_features(band, box, namer, only=None):
    """enc_cells' band_features for any band: NOAA's cells, or for ENC_RIVER the Corps' river cells and - when every
    class is asked for (`only` None) - its buoy overlay, the one answer (enc_cells' section header: the buoys are in no
    river cell). Raises as band_features does - the river band's failure, the overlay's among it, as RiverCellsFailed.
    ⚠ THE OVERLAY ONLY WHERE A RIVER CELL IS. Its one cell's footprint is the whole of RIVER_REACH - the Gulf coast and
    the Great Lakes' among it - so asked for every box there, every coast tile with no river cell near downloaded and
    read it, and with the Corps' host silent failed its river band: the tile unread beyond NOAA's harbor chart, and a
    catalog past its age said as the river chart's where there is none. The buoys reach the chart only where the river
    cells cover the water (enc_cells' section header), so a box no river cell reaches does not ask for them."""
    if band != ENC_RIVER:
        return _cells().band_features(band, box, namer, only)
    rc, rb = _river_sources()
    try:
        feats, info = rc.band_features(band, box, namer, _inland_only(only))
        if only is not None or not info["cells"]:
            return feats, info
        bf, bi = rb.band_features(band, box, namer)
    except Exception as e:                       # ⚠ ANY FAULT, NOT AN OSError ALONE (2026-11-23, review): a KeyError or a
        # MemoryError in the river path went out as itself - said as NOAA's, and read from ENCDirect in its place
        raise RiverCellsFailed(str(e) or type(e).__name__)
    out = dict(info, cells=info["cells"] + bi["cells"], stale=info["stale"] + bi["stale"],
               partial=sorted(set(info["partial"]) | set(bi["partial"])), failed_cells=info["failed_cells"] + bi["failed_cells"])
    cs = [d for d in (info.get("catalog_stale"), bi.get("catalog_stale")) if d]
    out["catalog_stale"] = min(cs) if cs else None
    return feats + bf, out


def _cell_namer(band):
    """namer(acronym, prim) for a cell read in `band`: ENCDirect's name for the class in that band, else in any band,
    else the rule's (the block header); None for an object with no geometry of its own (a collection)."""
    with _enc_cells_lock:
        got = _enc_namers.get(band)
        if got is not None:
            return got
        with open(_ENC_LAYER_NAMES_PATH, "r", encoding="utf-8") as f:
            lists = json.load(f)["bands"]
        mine = frozenset(lists.get(band) or ())
        every = frozenset(n for names in lists.values() for n in names)
        memo = {}

        def namer(acronym, prim):
            k = (acronym, prim)
            if k not in memo:
                memo[k] = (s57.encdirect_class(acronym, prim, mine) or s57.encdirect_class(acronym, prim, every)
                           or s57.layer_name(acronym, prim))
            return memo[k]
        _enc_namers[band] = namer
        return namer


def _cells_extract(band, bbox, extras=True):
    """One band's features reaching into the box, from its cells (NOAA's; the Corps' for ENC_RIVER, _band_features), in
    fetch_enc_features' answer: role, cls, the
    kept properties, geometry and `oid` ("<CELL>_ED<n>_UP<n>:<record>": the update read is in it, so a tile read
    from an older update never shares an id with the current one). Raises when a cell cannot be had or read."""
    feats, info = _band_features(band, bbox, _cell_namer(band))
    out, counts = [], {}
    for ft in feats:
        cls = ft["cls"]
        role = _ENC_ROLE_OF.get(cls) or ("extra" if extras else None)
        if role is None:
            continue
        out.append({"role": role, "cls": cls, "props": _enc_keep_props(ft["properties"]),
                    "geometry": ft["geometry"], "oid": ft["oid"]})
        counts[cls] = counts.get(cls, 0) + 1
    # a class a feature of which could not be built (enc_cells._parse) is a layer that did not arrive whole: `partial`,
    # as ENCDirect's failed layer was - a tile missing one the model acts on is unread water, and is not kept
    data = {"band": band, "features": out, "counts": counts, "partial": list(info.get("partial") or []),
            "source": "cells", "cells": info["cells"]}
    if info.get("failed_cells"):
        data["note"] = "%s of %s could not be read whole" % (", ".join(data["partial"][:4]),
                                                           ", ".join(info["failed_cells"][:4]))
    if info["stale"]:
        data["stale_cells"] = info["stale"]
    if info.get("catalog_stale"):
        data["catalog_stale"] = info["catalog_stale"]
    if not info["stale"] and not info.get("catalog_stale") and not data["partial"]:
        data["complete"] = True
    return data


def _cells_pick_band(bbox):
    """_enc_pick_band's answer from the cells: the finest band whose cells chart depth or land in the box, or None when
    no band's do. A band whose cells cannot be read RAISES - never a coarser band in its place (_enc_pick_band's rule).
    The Corps' river band is one of them, after NOAA's harbor chart (_layered_bands)."""
    for band in _layered_bands():
        feats, info = _band_features(band, bbox, _cell_namer(band), only={"DEPARE", "LNDARE"})
        if info.get("partial"):                  # its depth or land not read whole: not known to chart none here
            why = "%s of %s could not be read whole" % (", ".join(info["partial"]), ", ".join(info["failed_cells"][:4]))
            # the river band's is the Corps' failure (2026-11-23, review): said as NOAA's it was read from ENCDirect,
            # whose answer is NOAA's coarser chart in the river chart's place, or "no chart here" on a charted river
            raise RiverCellsFailed(why) if band == ENC_RIVER else OSError(why)
        if feats:
            return band
    return None


def _cells_answer(bbox, band, extras):
    """fetch_enc_features' answer from the cells - the band picked when not forced - or a `failed` one saying why the
    cells could not be read. "No band charts this water" is an answer about the place, not a failure."""
    try:
        if band is None:
            band = _cells_pick_band(bbox)
            if band is None:
                return {"band": None, "features": [], "note": "no ENC coverage here", "source": "cells"}
        return _cells_extract(band, bbox, extras)
    except Exception as e:                       # a cell that will not read is a failed read, whatever the fault
        # the Corps' river cells failing is said as theirs, and is never read from ENCDirect (`river`): ENCDirect's
        # answer here would be NOAA's coarser chart in the river chart's place (fetch_enc_features). So is any fault in
        # a read of the river band, forced or picked (2026-11-23, review): a forced river read failing outside the cells'
        # read was said as NOAA's - and with no source given, sent to ENCDirect for the river band, which came back here
        # (band == ENC_RIVER), without end.
        river = isinstance(e, RiverCellsFailed) or band == ENC_RIVER
        return dict({"band": None, "features": [], "failed": True,
                     "note": "%s could not be read (%s)" % ("the Corps' river chart cells" if river else "NOAA's chart cells",
                                                            str(e) or type(e).__name__)}, **({"river": True} if river else {}))


def _cells_then(cells_why, encdirect_why):
    """The note of a read the cells failed and ENCDirect, read in their place, failed too: both causes, the cells'
    first. ⚠ THE CELLS' OWN FAILURE IS SAID (the 2026-11-21 review): every served note - the tile's, snap-to-water's,
    the chart card's - named ENCDirect's failure alone, and the cells' reason, the source the console reads, reached
    only its log."""
    return "%s, and ENCDirect in their place: %s" % (cells_why, encdirect_why)


def _cells_coverage(band, tile, stale=None, catalog=None):
    """_enc_coverage's answer from the cells: the band's M_COVR polygons reaching into the tile that say "coverage
    available" (the same test), as [[ring, ...], ...]. A cell read from an older copy is added to `stale`, a list; the
    catalog copy's date to `catalog`, a list, when it was read past its age."""
    feats, info = _band_features(band, tile, _cell_namer(band), only={"M_COVR"})
    if info.get("partial"):                      # a coverage area not built: what the band covers is not known
        raise OSError("the coverage of %s could not be read whole" % ", ".join(info["failed_cells"][:4]))
    if stale is not None:
        stale.extend(info["stale"])
    if catalog is not None and info.get("catalog_stale"):
        catalog.append(info["catalog_stale"])
    polys = []
    for ft in feats:
        if str((ft.get("properties") or {}).get("CATCOV", "")).strip().lower() not in _ENC_NOT_COVERED:
            polys.extend(_geom_polys(ft["geometry"]))
    return polys


def fetch_enc_features(bbox, min_depth=0.0, band=None, extras=True, use_cache=True, source=None):
    """Fetch + role-tag ENC vector features for a bbox, from the finest band with
    coverage. Returns {'band', 'features':[{role,cls,props,geometry}], 'counts'}.
    The assembled geometry caches to charts/enc/features_<key>.json; the min-depth
    'shallow' tag is applied per request so one fetch serves any depth limit.

    `band` FORCES the band (the layered read, fetch_enc_tile, asks each band in turn and
    never wants the finest-with-any-coverage pick); `extras` False fetches the named roles
    only (a coarser band filling in where no finer chart exists); `use_cache` False neither
    reads nor writes this function's own cache (the layered read caches the assembled
    tile instead). Each feature carries `oid`, the service's object id, so a feature
    fetched by two tiles is kept once.

    `source` "cells" or "encdirect" reads that source alone - the layered read takes a band's coverage and its features
    from ONE source (_cells_extract's header); None reads ENC_SOURCE's way: NOAA's cells, and ENCDirect only when they
    cannot be read. A read from the cells keeps no copy here - each cell's read is kept beside it (enc_cells)."""
    global _enc_down_until
    key = _bbox_key(bbox)
    forced = band
    if (source or ENC_SOURCE) == "cells" or band == ENC_RIVER:
        data = _cells_answer(bbox, band, extras)
        # the Corps' river cells failing (`river`) is not read from ENCDirect: it serves NOAA's charts alone, and its
        # answer would be a coarser NOAA chart in the river chart's place (ENC_RIVER's note)
        if not data.get("failed") or source == "cells" or data.get("river"):
            return _enc_mark_shallow(data, min_depth)
        print("[enc] %s for %s - reading ENCDirect instead" % (data.get("note"), key), flush=True)
        got = fetch_enc_features(bbox, min_depth, band, extras, use_cache, source="encdirect")
        return dict(got, note=_cells_then(data.get("note"), got.get("note"))) if got.get("failed") else got
    # cache version: v2 adds id-first fetch (piers/structures that the old spatial
    # query silently dropped) + the expanded structure classes; v3 splits lateral
    # channel marks into their own 'chan_mark' role and keeps CATLAM/COLOUR; v4 adds
    # the 'fairway' role (FAIRWY, for COLREGS Rule 9) and fixes 'restricted' to the
    # layer's real published name; v5 adds the 'hazard_line', 'bridge' and 'bridge_span'
    # roles, cardinal buoys, and EVERY REMAINING PUBLISHED LAYER as 'extra'. Bumping the
    # version ignores older caches that lack the new role/props.
    #
    # v5 SHOULD BE THE LAST BUMP FOR A ROLE ADDED, and that is the point of it: the extract
    # now holds every layer the band publishes, so classifying one later is a decision about
    # data already on disk rather than a refetch of every area.
    #
    # ⚠ THE BUMP IS PART OF ADDING A ROLE, NOT AN AFTERTHOUGHT. The fairway role shipped
    # without one and the omission was invisible: 110 cached v3 extracts covered every
    # operating area in use, every one served happily, and NOT ONE contained a fairway
    # feature - so Rule 9 would never have applied anywhere the console had already been,
    # and nothing would have said so. A cache does not know what it does not contain.
    # Found by auditing the published layer list against what the extracts actually
    # returned; tests/enc_extract.py now fails if a declared class does not resolve.
    cache = os.path.join(ENC_DIR, "features_v5_%s.json" % key) if not forced else \
        os.path.join(ENC_DIR, "features_v5_%s%s_%s.json" % (forced, "" if extras else "_named", key))
    data = None
    if use_cache:
        try:
            with open(cache, "r", encoding="utf-8") as f:
                data = json.load(f)
        except OSError:
            pass
    if data is None:
        if time.monotonic() < _enc_down_until:
            return {"band": None, "features": [], "failed": True, "note": "ENC offline (no cache for this area)"}
        if forced is None:
            # ⚠ "NO CHART HERE" AND "THE SERVICE DID NOT ANSWER" ARE TWO ANSWERS (2026-11-21). This said "no ENC coverage
            # here (or offline)" for both, and snap_to_water passed it on as "no charted depth areas within 12 km": NOAA's
            # chart host went dark and the console told the operator Nome has no charted water. The pick's own `errors`
            # tell them apart. A FAILED pick is `failed` and arms the 30 s breaker; a whole answer of "no band reaches
            # here" (Denver) is a fact about the place and arms nothing - before, it armed the breaker too, so the next
            # area's read within 30 s came back "ENC offline", an outage that had not happened.
            pick_errors = []
            band = _enc_pick_band(bbox, pick_errors)
            if band is None:
                if pick_errors:
                    _enc_down_until = time.monotonic() + 30.0
                    return {"band": None, "features": [], "failed": True,
                            "note": "NOAA's chart service did not answer (%s)" % "; ".join(pick_errors)}
                return {"band": None, "features": [], "note": "no ENC coverage here"}
        lm = _enc_layer_map(band)
        if not lm:
            # A forced band whose layer list cannot be had is a failed read, not an empty one.
            return {"band": None, "features": [], "failed": True,
                    "note": "the %s layer list could not be read" % _band_word(band)}
        jobs = [(role, cls, lm[cls]) for role, classes in ENC_ROLES.items()
                for cls in classes if cls in lm]
        # ── EVERY OTHER PUBLISHED LAYER, FETCHED AND CACHED (Andy, 2026-08-31: "download
        # all layers when entering a new area") ──────────────────────────────────────────
        #
        # 203 layers are published for the harbor band and the roles above name 43. The
        # rest come down too, tagged `extra` - and the reason is the defect that prompted
        # this: a role added later cannot see an area already cached, so `fairway` shipped
        # and would never have applied anywhere the console had already been. Holding the
        # whole extract makes the cache COMPLETE for the area rather than complete for
        # whatever the roles happened to be on the day it was written. Classifying a layer
        # afterwards then becomes a client-side decision over data already on disk.
        #
        # ⚠ `extra` IS NOT A KEEP-OUT, AND CANNOT BECOME ONE BY ACCIDENT. buildKeepouts
        # dispatches on the named roles and an unmatched role falls out of the bottom with
        # the depth areas and the soundings - so an airfield, a built-up area or a territorial
        # -sea boundary arriving in the extract changes no route. Turning one of these into an
        # obstacle is a deliberate act: give it a role above and teach the model about it.
        #
        # THE COST IS PAID ONCE PER AREA, on the first extract, in parallel with the rest.
        _named = {c for cs in ENC_ROLES.values() for c in cs}
        if extras:
            jobs += [("extra", cls, lid) for cls, lid in lm.items() if cls not in _named]

        def _one(job):
            # ⚠⚠ A FAILED LAYER IS NOT AN EMPTY ONE, AND ANSWERING [] FOR BOTH POISONED THE
            # CACHE PERMANENTLY. Every one of the ~200 per-layer jobs used to return [] on any
            # network or service error, which is indistinguishable from "this layer has no
            # features here" - and the assembled dict was then written to disk with no success
            # accounting, no TTL and no revalidation, so one bad minute became the chart for
            # that bbox for ever. IT HAD ALREADY HAPPENED: an extract in this operator's own
            # cache holds 1591 features - 806 of them depth - and ZERO land, shoreline or dock,
            # while its neighbor 80 m west, over the same south/east/north edges, holds 252
            # structures. Land does not vanish over 80 m. Served, `band` is still set, so the
            # client's "we have chart data" fact is TRUE, the Nogo row reads healthy, and
            # Go-To / RTH / punch-out route across a shoreline that is not in the model.
            # A refusal was indistinguishable from success.
            #
            # Hence (ok, cls, features). The caller refuses to CACHE an extract with a failed
            # layer in it, which is what makes a bad minute last one request instead of for
            # ever. ⚠ `_enc_query_ids` widens the same hole and is why `ok` is not merely
            # "did we throw": it answers [] for an ArcGIS error payload too.
            role, cls, lid = job
            # ID-first: resolve object ids (the reliable spatial query), then fetch
            # geometry by id. This is what makes the finger piers actually appear -
            # the plain bbox+geometry query returns them EMPTY on some line layers.
            try:
                ids = _enc_retry(_enc_query_ids, band, lid, bbox)
            except (OSError, ValueError, http.client.HTTPException):
                return (False, cls, [])
            if not ids:
                return (True, cls, [])                 # genuinely nothing of this class here
            try:
                features = _enc_retry(_enc_query_by_ids, band, lid, ids)
            except (OSError, ValueError, http.client.HTTPException):
                try:                                   # last resort: the direct query
                    d = _enc_query(band, lid, bbox)
                    if isinstance(d.get("error"), dict) or d.get("exceededTransferLimit"):
                        return (False, cls, [])
                    features = d.get("features", [])
                except (OSError, ValueError, http.client.HTTPException):
                    return (False, cls, [])
            # ⚠⚠ A SHORT ANSWER IS A FAILED LAYER, NOT A THIN ONE. `resultRecordCount` is
            # a REQUEST; the service caps at its own maxRecordCount - 1000 on ENCDirect -
            # and says so in `exceededTransferLimit`. `ids` came from the ID query, which
            # is NOT capped, so it is the count to beat. Cached as complete, a truncated
            # layer is a chart missing everything past the cap with nothing to show for
            # it: TWO extracts in this operator's cache hold exactly 1000 soundings.
            # ⚠ ON BOTH PATHS (2026-10-12): this test ran only after the fallback, so the by-id answer - the one every
            # read takes - was never counted against its ids.
            short = len(features) < len(ids)
            out = []
            for ft in features:
                g = ft.get("geometry")
                if not g:
                    continue
                # Through `_enc_keep_props`, which makes the numbers numbers -
                # a no-op for this console's one source, and the trip-wire for
                # any second one. See its docstring.
                kept = _enc_keep_props(ft.get("properties"))
                out.append({"role": role, "cls": cls, "props": kept, "geometry": g, "oid": ft.get("id")})
            # A truncated layer reports as a FAILURE, so the extract is served once and
            # never cached - the same rule a dead socket gets, for the same reason.
            return (not short, cls, out)

        feats = []
        failed = []
        with ThreadPoolExecutor(max_workers=8) as ex:
            for ok, cls, res in ex.map(_one, jobs):
                if not ok:
                    failed.append(cls)
                feats.extend(res)
        counts = {}
        for ft in feats:
            counts[ft["cls"]] = counts.get(ft["cls"], 0) + 1
        data = {"band": band, "features": feats, "counts": counts,
                "partial": sorted(set(failed))}
        # ⚠⚠ A PARTIAL EXTRACT IS NEVER WRITTEN TO THE CACHE. This is the whole repair: the
        # data is still RETURNED (a chart with a hole in it, this once, beats no chart at all
        # on a flaky link) but nothing durable is made of it, so the next request re-fetches
        # and a transient failure cannot become the permanent truth about that water.
        # `partial` rides on the response so a caller can refuse to trust it as a keep-out
        # source - which is the follow-up this fix deliberately does not reach into.
        if failed:
            print("[enc] REFUSING TO CACHE a partial extract for %s: %d of %d layer(s) failed "
                  "(%s) - it is served once and re-fetched next time"
                  % (_bbox_key(bbox), len(failed), len(jobs), ", ".join(sorted(set(failed))[:6])),
                  flush=True)
        else:
            data["complete"] = True
            if use_cache:
                _cache_json(cache, data)
    return _enc_mark_shallow(data, min_depth)


def _enc_mark_shallow(data, min_depth):
    """The min-depth 'shallow' tag, per request (fetch_enc_features' docstring)."""
    md = float(min_depth or 0.0)
    for ft in data["features"]:
        if ft["role"] == "depth_area":
            d1 = ft["props"].get("DRVAL1")
            ft["shallow"] = (d1 is not None and float(d1) < md)
    data["min_depth"] = md
    return data


# --------------------------------------------------------------------------- #
#  THE CHART IN LAYERS: each band where it is the best there is (2026-10-11)  #
# --------------------------------------------------------------------------- #
# Andy, 2026-10-11 (step 2 of the long-transit plan, "yes" to the squares): read the chart in fixed tiles and,
# within each, use the most detailed scale wherever it exists and fill the rest from the next coarser one; water no
# chart covers is UNREAD - refused by the planners, never clear.
#
# ⚠⚠ WHY. fetch_enc_features serves the FINEST band with ANY coverage in the box, and only that band - so inside the
# box, wherever that band has no cell, there is nothing at all: no land, no depth, no hazard, which every planner and
# the guard read as open water. Measured on his own cache: an extract from Portsmouth to Cape Cod (1.33 deg tall)
# served at harbor band has depth or land under 43% of its box; two other wide reads 81% and 88%. NOAA's harbor
# cells are a 0.075 deg grid, and each one's data covers an irregular part of it.
#
# HOW, with the standard library alone (his choice - no geometry library):
#   COVERAGE. Each band's M_COVR polygons (Coverage_area, CATCOV "coverage available") say where its data is. A band's
#   cells do not overlap and meet along grid lines, so its union is bounded by every coverage edge NOT shared between
#   two cells: shared edges cancel - vertex for vertex, or as collinear axis-aligned intervals where two cells split
#   the line at different vertices (_cov_index). A cancellation that fails errs one way only: an edge left standing
#   makes the squares beside it PARTIAL, which ADDS the coarser chart there (below) and never takes a chart away.
#   SQUARES. A tile is cut as a quadtree down to ENC_LEAF_DEPTH (0.25 / 128 deg, ~217 m north-south). A square is FULL
#   for a band when no union edge crosses its interior and a point inside it is in the union, NONE when no edge crosses
#   and the point is outside, PARTIAL otherwise. A square takes the finest band FULL in it plus every finer band PARTIAL
#   in it. One that no band covers whole, at the smallest size, takes every band partial in it and is UNREAD (part of
#   it no chart covers); one no band touches is UNREAD outright. So a coarser chart appears inside a finer one's
#   coverage only in the squares that chart's edge runs through - a strip at most one square wide where BOTH charts'
#   hazards apply - and nowhere is a chart left out that covers the water.
#   CLIPPING. The finest band (harbor) is served WHOLE: nothing finer exists to give way to, and the seabed-gap check
#   (static/js/skin.js) reads its exact topology. A coarser band's feature is cut to the squares its band applies in
#   (Sutherland-Hodgman against each rectangle, lines by Liang-Barsky), and kept whole when it lies inside one; a cut
#   piece carries `clip`, its rectangle, so the page draws no outline along the cut and the chart-image check does not
#   take the cut for charted ink.
#   TILES. ENC_TILE_DEG on a fixed grid: the unit fetched and cached (_ENC_TILE_FMT, complete tiles only), so
#   overlapping reads share them and a corridor (the next step) is a list of tiles. A read is the union of its tiles'
#   features that reach into its box, a whole feature two tiles both fetched kept once (band, class, object id).
#   EVERY LAYER OF EVERY BAND (2026-10-12). A coarser band filling in was asked for its NAMED roles only, so wherever
#   no harbor chart exists some 70-200 published layers per band never came down at all - and a role given to one of
#   them later could not see that water without a re-read. Every band now reads every layer it publishes.
#   HOW OLD A TILE IS (2026-10-12). A tile carries `read_at` and `reader` (_ENC_TILE_READER). NOAA corrects its cells
#   week by week, and a tile was kept for ever: one older than ENC_TILE_FRESH_S is served and read again behind it
#   (_tile_refresh_later); one written by an older reader is read again BEFORE it is served, because it lacks what
#   this reader holds (the clearances, the new roles, the coarse bands' layers) - and, when that read fails, served
#   anyway with `stale` saying so, because a whole chart a reader older beats a hole (_older_tile).
ENC_TILE_DEG = 0.25
ENC_LEAF_DEPTH = 7
ENC_TILE_MEM_MAX = 16          # assembled tiles kept in memory: an operating area's reads reuse them
ENC_TILE_WORKERS = 3           # tiles read at once - from disk, or waiting their turn to be built (below)
# ⚠ ONE TILE BUILT FROM NOAA AT A TIME (2026-10-12, found sailing step 5). With every band's every layer read (some six
# hundred queries a tile, each child 8 at a time), three children at once put ~24 queries in flight, and NOAA dropped
# layers - Depth_Area, Coastline_line among them - on the SAME three tiles off Portsmouth on every read, so they were
# never kept and a passage through them could not be planned. Read on its own, one of them came back whole in 12.8 s.
# Tiles already on disk still read three at a time; only the builds queue (_tile_build_now).
ENC_TILE_BUILDS = 1
_enc_build_sem = threading.BoundedSemaphore(ENC_TILE_BUILDS)
ENC_TILE_FRESH_S = 7 * 86400   # a tile older than this is read again (behind the copy served): NOAA's weekly corrections
# ⚠ A TILE OF THE CORPS' RIVER CHART IS READ AGAIN AFTER A DAY (2026-11-23, review): its buoy overlay is reissued most
# days as the Coast Guard moves the buoys with the river (enc_cells' section header), and a river tile was served as
# current a week - a buoy moved onto a new shoal edge kept out where it was, nothing where it is, and nothing said.
ENC_RIVER_FRESH_S = 86400


def _tile_fresh_s(got):
    """How long a kept tile (or its grid, by its header) is served before it is read again behind it: a day where the
    river band charts any of it (`bands`, ENC_RIVER_FRESH_S), else ENC_TILE_FRESH_S."""
    return ENC_RIVER_FRESH_S if ENC_RIVER in ((got or {}).get("bands") or ()) else ENC_TILE_FRESH_S


def _tile_aged(read_at, got, now):
    """Past its age (_tile_fresh_s) - OR STAMPED IN THE FUTURE (the review of 2026-11-29). `now - read_at > fresh` is
    never true of a read stamped ahead of this clock (a clock set back, a tile copied from a machine ahead of this one),
    so such a tile was served for good and never read again; the catalog has held this rule since 2026-11-21
    (enc_cells.CLOCK_SLACK_S)."""
    age = now - read_at
    return age > _tile_fresh_s(got) or age < -enc_cells.CLOCK_SLACK_S
ENC_TILE_RETRY_S = 120         # a tile served from an older copy is not read again for this long (offline: no hammering)
# 4 (2026-11-21): NOAA's cells - a tile of 3 lacks what ENCDirect never served (the harbor band's pontoons above all).
_ENC_TILE_READER = 4           # the reader a tile was written by; an older one is read again before it is served
_ENC_NOT_COVERED = ("no coverage available", "2")
_enc_tile_locks = {}
_enc_tile_locks_lock = threading.Lock()
_enc_tile_mem = {}


def _enc_tiles(bbox):
    """The fixed ENC_TILE_DEG tiles a bbox [W, S, E, N] reaches into, each [W, S, E, N]."""
    W, S, E, N = bbox
    d = ENC_TILE_DEG
    i0, i1 = int(math.floor(W / d)), int(math.floor(E / d - 1e-12))
    j0, j1 = int(math.floor(S / d)), int(math.floor(N / d - 1e-12))
    return [[i * d, j * d, (i + 1) * d, (j + 1) * d]
            for j in range(j0, max(j0, j1) + 1) for i in range(i0, max(i0, i1) + 1)]


def _geom_polys(g):
    """GeoJSON Polygon / MultiPolygon -> [[ring, ...], ...], each ring a closed list of [x, y]."""
    t = (g or {}).get("type")
    c = (g or {}).get("coordinates") or []
    return [c] if t == "Polygon" else list(c) if t == "MultiPolygon" else []


def _geom_bbox(g):
    """[W, S, E, N] over every coordinate of a GeoJSON geometry, or None for an empty one."""
    xs, ys = [], []

    def walk(c):
        if isinstance(c, (list, tuple)) and c and isinstance(c[0], (int, float)):
            xs.append(c[0])
            ys.append(c[1])
        elif isinstance(c, (list, tuple)):
            for k in c:
                walk(k)
    walk((g or {}).get("coordinates"))
    return [min(xs), min(ys), max(xs), max(ys)] if xs else None


def _enc_coverage(band, tile):
    """The band's M_COVR polygons that reach into `tile` - where its data is - as [[ring, ...], ...]; raises when the
    service cannot say (a coverage not known is not a coverage of nothing). Cached per band and tile."""
    path = os.path.join(ENC_DIR, "cov_v1_%s_%s.json" % (band, _bbox_key(tile)))
    try:
        # A coverage as old as a tile that is read again is read again with it: a new cell changes where a band's data is.
        if time.time() - os.path.getmtime(path) <= ENC_TILE_FRESH_S:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
    except (OSError, ValueError, http.client.HTTPException):
        pass
    lm = _enc_layer_map(band)
    if not lm:
        raise OSError("the %s layer list could not be read" % _band_word(band))
    lid = lm.get("Coverage_area")
    if lid is None:
        raise ValueError("%s publishes no Coverage_area layer" % _band_word(band))
    ids = _enc_retry(_enc_query_ids, band, lid, tile)
    feats = _enc_retry(_enc_query_by_ids, band, lid, ids) if ids else []
    if len(feats) < len(ids):
        raise ValueError("%s coverage arrived short (%d of %d)" % (_band_word(band), len(feats), len(ids)))
    polys = []
    for ft in feats:
        # Every M_COVR the service serves carries CATCOV; one that says anything but "no coverage" is coverage.
        cat = str((ft.get("properties") or {}).get("CATCOV", "")).strip().lower()
        if cat not in _ENC_NOT_COVERED:
            polys.extend(_geom_polys(ft.get("geometry")))
    _cache_json(path, polys)
    return polys


def _enc_coverage_old(band, tile):
    """The band's cached coverage for `tile`, whatever its age - None when there is none. The fallback when the live read
    fails (2026-10-19): a band's cells change rarely, and last month's coverage beats refusing the tile."""
    path = os.path.join(ENC_DIR, "cov_v1_%s_%s.json" % (band, _bbox_key(tile)))
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def _cov_index(polys):
    """A band's coverage as {"polys": [(bbox, rings)], "edges": [(x1, y1, x2, y2)]}: `edges` bound the band's union -
    every coverage edge not shared by two of its cells, canceled vertex for vertex or, on an axis-aligned line, by
    the parity of the intervals laid on it."""
    pl, cnt = [], {}
    for rings in polys:
        if not rings or len(rings[0]) < 4:
            continue
        xs = [p[0] for p in rings[0]]
        ys = [p[1] for p in rings[0]]
        pl.append(((min(xs), min(ys), max(xs), max(ys)), rings))
        for r in rings:
            for i in range(len(r) - 1):
                a = (round(r[i][0], 9), round(r[i][1], 9))
                b = (round(r[i + 1][0], 9), round(r[i + 1][1], 9))
                if a == b:
                    continue
                k = (a, b) if a <= b else (b, a)
                cnt[k] = cnt.get(k, 0) + 1
    edges, axis = [], {}
    for (a, b), n in cnt.items():
        if n % 2 == 0:
            continue                              # laid twice - once by each cell either side: inside the union
        if a[0] == b[0]:
            axis.setdefault(("x", a[0]), []).append((min(a[1], b[1]), max(a[1], b[1])))
        elif a[1] == b[1]:
            axis.setdefault(("y", a[1]), []).append((min(a[0], b[0]), max(a[0], b[0])))
        else:
            edges.append((a[0], a[1], b[0], b[1]))
    for (ax, c), ivs in axis.items():
        cuts = sorted({v for iv in ivs for v in iv})
        for lo, hi in zip(cuts, cuts[1:]):
            m = (lo + hi) / 2.0
            if sum(1 for u, v in ivs if u < m < v) % 2:
                edges.append((c, lo, c, hi) if ax == "x" else (lo, c, hi, c))
    return {"polys": pl, "edges": edges}


def _pip_rings(x, y, rings):
    """Even-odd: is (x, y) inside the polygon whose rings these are."""
    inside = False
    for r in rings:
        j = len(r) - 1
        for i in range(len(r)):
            xi, yi, xj, yj = r[i][0], r[i][1], r[j][0], r[j][1]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                inside = not inside
            j = i
    return inside


def _seg_crosses_rect(x1, y1, x2, y2, W, S, E, N):
    """Does the segment pass through the rectangle's INTERIOR (not merely along its boundary or through a corner)?"""
    t0, t1, dx, dy = 0.0, 1.0, x2 - x1, y2 - y1
    for p, q in ((-dx, x1 - W), (dx, E - x1), (-dy, y1 - S), (dy, N - y1)):
        if p == 0:
            if q < 0:
                return False
            continue
        t = q / p
        if p < 0:
            if t > t1:
                return False
            t0 = max(t0, t)
        else:
            if t < t0:
                return False
            t1 = min(t1, t)
    if t1 - t0 <= 1e-12:
        return False
    tm = (t0 + t1) / 2.0
    mx, my = x1 + dx * tm, y1 + dy * tm
    return W < mx < E and S < my < N


def _enc_leaves(tile, idx, depth_max=ENC_LEAF_DEPTH):
    """The tile cut into squares, each (rect, bands, read[, why]): `bands` the ranks (_layered_bands order) whose features
    apply there, `read` False where some or all of it no chart covers - `why` "none" then, or "unknown" (2026-10-19)
    where a band whose coverage is UNKNOWN (idx[j] None: its coverage could not be read, no copy) might cover it: such a
    square is never read from a coarser band in that band's place; it is water that failed to read. See the header."""
    leaves, nb = [], len(idx)
    unknown = [j for j in range(nb) if idx[j] is None]
    why_none = "unknown" if unknown else "none"

    def near(b, r):
        return b[0] <= r[2] and b[2] >= r[0] and b[1] <= r[3] and b[3] >= r[1]

    def walk(rect, depth, E, P):
        W, S, Ea, N = rect
        # A point off the square's exact center - the center can fall exactly on a grid line two cells share.
        px, py = W + (Ea - W) * 0.5000137, S + (N - S) * 0.4999263
        st, E2, P2 = [], [], []
        for j in range(nb):
            ej = [e for e in E[j] if near((min(e[0], e[2]), min(e[1], e[3]), max(e[0], e[2]), max(e[1], e[3])), rect)]
            pj = [p for p in P[j] if near(p[0], rect)]
            if any(_seg_crosses_rect(e[0], e[1], e[2], e[3], W, S, Ea, N) for e in ej):
                st.append("partial")
            elif any(b[0] <= px <= b[2] and b[1] <= py <= b[3] and _pip_rings(px, py, rings) for b, rings in pj):
                st.append("full")
            else:
                st.append("none")
            E2.append(ej)
            P2.append(pj)
        full = [j for j in range(nb) if st[j] == "full"]
        part = [j for j in range(nb) if st[j] == "partial"]
        if not full and not part:
            leaves.append((rect, (), False, why_none))
            return
        js = full[0] if full else None
        # settled on band js (no finer band partial here, or the walk at its depth): a finer band UNKNOWN means this is
        # not js's water to read - it failed; a finer band still partial subdivides first, as before
        if js is not None and not any(j < js for j in part):
            if any(u < js for u in unknown):
                leaves.append((rect, (), False, "unknown"))
            else:
                leaves.append((rect, (js,), True))
            return
        if depth >= depth_max:
            if js is not None and any(u < js for u in unknown):
                leaves.append((rect, (), False, "unknown"))
            elif js is not None:
                leaves.append((rect, tuple(j for j in part if j < js) + (js,), True))
            else:
                leaves.append((rect, tuple(part), False, why_none))
            return
        mx, my = (W + Ea) / 2.0, (S + N) / 2.0
        for sub in ((W, S, mx, my), (mx, S, Ea, my), (W, my, mx, N), (mx, my, Ea, N)):
            walk(sub, depth + 1, E2, P2)

    walk(tuple(tile), 0, [ix["edges"] if ix else [] for ix in idx], [ix["polys"] if ix else [] for ix in idx])
    return leaves


def _merge_rects(rects):
    """Rectangles that share a whole edge merged, row by row and then column by column, until none do."""
    rs = sorted({tuple(r) for r in rects})
    while True:
        n0 = len(rs)
        for key, lo, hi in ((lambda r: (r[1], r[3]), 0, 2), (lambda r: (r[0], r[2]), 1, 3)):
            groups = {}
            for r in rs:
                groups.setdefault(key(r), []).append(r)
            out = []
            for g in groups.values():
                g.sort(key=lambda r: r[lo])
                cur = list(g[0])
                for r in g[1:]:
                    if r[lo] == cur[hi]:
                        cur[hi] = r[hi]
                    else:
                        out.append(tuple(cur))
                        cur = list(r)
                out.append(tuple(cur))
            rs = out
        if len(rs) == n0:
            return rs


def _in_edge(p, k, r):
    return p[0] >= r[0] if k == 0 else p[0] <= r[2] if k == 1 else p[1] >= r[1] if k == 2 else p[1] <= r[3]


def _cut(a, b, k, r):
    if k < 2:
        X = r[0] if k == 0 else r[2]
        return (X, a[1] + (b[1] - a[1]) * (X - a[0]) / (b[0] - a[0]))
    Y = r[1] if k == 2 else r[3]
    return (a[0] + (b[0] - a[0]) * (Y - a[1]) / (b[1] - a[1]), Y)


def _clip_ring(ring, r):
    """One ring cut to the rectangle (Sutherland-Hodgman): a closed ring, or None when nothing of area is left."""
    pts = [(p[0], p[1]) for p in (ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else ring)]
    for k in range(4):
        if not pts:
            return None
        inp, pts = pts, []
        prev = inp[-1]
        for cur in inp:
            ci, pi = _in_edge(cur, k, r), _in_edge(prev, k, r)
            if ci:
                if not pi:
                    pts.append(_cut(prev, cur, k, r))
                pts.append(cur)
            elif pi:
                pts.append(_cut(prev, cur, k, r))
            prev = cur
    if len(pts) < 3:
        return None
    a = sum(pts[i - 1][0] * pts[i][1] - pts[i][0] * pts[i - 1][1] for i in range(len(pts)))
    if abs(a) < 1e-16:
        return None
    return [list(p) for p in pts] + [list(pts[0])]


def _clip_seg(a, b, r):
    """The part of segment a-b inside the closed rectangle (Liang-Barsky): (p, q, ends_inside) or None."""
    t0, t1, dx, dy = 0.0, 1.0, b[0] - a[0], b[1] - a[1]
    for p, q in ((-dx, a[0] - r[0]), (dx, r[2] - a[0]), (-dy, a[1] - r[1]), (dy, r[3] - a[1])):
        if p == 0:
            if q < 0:
                return None
            continue
        t = q / p
        if p < 0:
            if t > t1:
                return None
            t0 = max(t0, t)
        else:
            if t < t0:
                return None
            t1 = min(t1, t)
    if t1 - t0 <= 1e-12:
        return None
    pa = list(a) if t0 == 0.0 else [a[0] + dx * t0, a[1] + dy * t0]
    pb = list(b) if t1 == 1.0 else [a[0] + dx * t1, a[1] + dy * t1]
    return pa, pb, t1 == 1.0


def _clip_lines(lines, r):
    out = []
    for ln in lines:
        cur = None
        for i in range(len(ln) - 1):
            c = _clip_seg(ln[i], ln[i + 1], r)
            if c is None:
                cur = None
                continue
            pa, pb, ends_in = c
            if cur is not None and cur[-1] == pa:
                cur.append(pb)
            else:
                cur = [pa, pb]
                out.append(cur)
            if not ends_in:
                cur = None
    return out


def _clip_feature(ft, rects):
    """A coarser band's feature cut to the rectangles its band applies in: whole when it lies inside one, else one
    piece per rectangle it reaches into, each carrying `clip` (its rectangle). A geometry this cannot cut is kept
    whole - more chart, never less."""
    g = ft.get("geometry") or {}
    b = _geom_bbox(g)
    if b is None:
        return []
    hits = [r for r in rects if b[0] <= r[2] and b[2] >= r[0] and b[1] <= r[3] and b[3] >= r[1]]
    if not hits:
        return []
    for r in hits:
        if r[0] <= b[0] and b[2] <= r[2] and r[1] <= b[1] and b[3] <= r[3]:
            return [ft]
    t, c, out = g.get("type"), g.get("coordinates"), []
    for r in hits:
        if t in ("Polygon", "MultiPolygon"):
            ps = []
            for rings in _geom_polys(g):
                outer = _clip_ring(rings[0], r) if rings else None
                if outer is None:
                    continue
                ps.append([outer] + [h for h in (_clip_ring(x, r) for x in rings[1:]) if h is not None])
            if not ps:
                continue
            ng = {"type": "Polygon", "coordinates": ps[0]} if len(ps) == 1 else {"type": "MultiPolygon", "coordinates": ps}
        elif t in ("LineString", "MultiLineString"):
            ls = _clip_lines([c] if t == "LineString" else c, r)
            if not ls:
                continue
            ng = {"type": "LineString", "coordinates": ls[0]} if len(ls) == 1 else {"type": "MultiLineString", "coordinates": ls}
        elif t == "MultiPoint":
            keep = [p for p in c if r[0] <= p[0] < r[2] and r[1] <= p[1] < r[3]]
            if not keep:
                continue
            ng = {"type": "MultiPoint", "coordinates": keep}
        else:
            return [ft]
        nf = dict(ft)
        nf["geometry"] = ng
        nf["clip"] = list(r)
        out.append(nf)
    return out


def _enc_tile_build(tile):
    """One tile, read band by band: the features that apply in it and the squares no chart covers. See the header."""
    global _enc_down_until
    fail = {"tile": tile, "features": [], "unread": [], "unread_failed": [tile], "bands": [], "partial": []}
    cells_on = ENC_SOURCE == "cells"
    if time.monotonic() < _enc_down_until and not cells_on:
        return dict(fail, note="ENC offline (no cache for this tile)")
    # EVERY BAND'S COVERAGE, OR WHAT IS KNOWN OF IT (2026-10-19). A tile failed WHOLE when any one band's coverage could
    # not be read - the overview band's, for a harbor tile - and NOAA was answering every other request with its fault.
    # Now a band whose live read fails serves its cached coverage of any age (`coverage_stale`); one with no copy is
    # UNKNOWN (`coverage_failed`): the squares a finer, known band covers are read as before, a square an unknown band
    # might cover is water that FAILED to read (never read from a coarser band in its place), and the tile is served but
    # not kept. The finest band unknown with no copy is the one case nothing can be read.
    # THE CELLS FIRST (2026-11-21, the cells block above _cells_extract): a band's coverage is asked of NOAA's cells, and
    # ENCDirect's path below is the band's only when they cannot answer it - and then the band's features are ENCDirect's
    # too (`sources`): ONE SOURCE A BAND. ENCDirect's breaker stops ENCDirect alone; the cells are read through it.
    covs, cov_failed, cov_stale, sources, cells_stale, cat_stale = [], {}, [], {}, [], []
    river_stale, river_cat = [], []                # the Corps' cells read from an older copy, its catalogs past their age
    cells_why = {}                                 # band -> why its cells could not be read (said with ENCDirect's, below)

    def stale_of(b):                               # (older copies, catalog dates) of band b's producer
        return (river_stale, river_cat) if b == ENC_RIVER else (cells_stale, cat_stale)

    def said(b, why):                              # ENCDirect's failure of band b, the cells' before it (_cells_then)
        return _cells_then("its cells could not be read (%s)" % cells_why[b], why) if b in cells_why else why
    bands = _layered_bands()                       # with the cells the source, the Corps' river band among them
    for b in bands + [ENC_BERTHING]:
        if cells_on:
            try:
                covs.append(_cells_coverage(b, tile, *stale_of(b)))
                sources[b] = "cells"
                continue
            except Exception as e:                 # a cell that will not read fails the cells' answer, whatever the fault
                cells_why[b] = str(e) or type(e).__name__
                if b == ENC_RIVER:
                    # ⚠ THE RIVER BAND IS THE CORPS' CELLS OR UNKNOWN (ENC_RIVER's note): never ENCDirect's, which
                    # serves no river chart - its squares are water that failed to read, and ENCDirect's breaker is
                    # not armed by a host it never asked
                    print("[enc] tile %s: the Corps' river cells could not be read (%s) - the water they would chart "
                          "is unread" % (_bbox_key(tile), cells_why[b]), flush=True)
                    sources[b] = "cells"
                    covs.append(None)
                    cov_failed[b] = "the Corps' river cells could not be read (%s)" % cells_why[b]
                    continue
                print("[enc] tile %s: the %s cells could not be read (%s) - reading that band from ENCDirect"
                      % (_bbox_key(tile), _band_word(b), cells_why[b]), flush=True)
        sources[b] = "encdirect"
        offline = cells_on and time.monotonic() < _enc_down_until
        try:
            if offline:                            # ENCDirect's breaker is armed: not asked (and not armed again)
                raise OSError("ENC offline")
            covs.append(_enc_coverage(b, tile))
        except (OSError, ValueError, http.client.HTTPException) as e:
            if isinstance(e, OSError) and not offline:
                _enc_down_until = time.monotonic() + 30.0
            old = _enc_coverage_old(b, tile)
            if old is not None:
                covs.append(old)
                cov_stale.append(b)
            else:
                covs.append(None)
                cov_failed[b] = said(b, _enc_fault_say(e))
    berth = covs.pop()
    if covs[0] is None:
        return dict(fail, note="the chart's coverage could not be read here (%s: %s)" % (_band_word(ENC_BANDS[0]), cov_failed[ENC_BANDS[0]]))
    idx = [_cov_index(c) if c is not None else None for c in covs]
    leaves = _enc_leaves(tile, idx)
    feats, failed, present = [], set(), []
    # THE BERTHING CHART, WHERE IT REACHES (ENC_BANDS' note): every layer, whole, beside the harbor chart.
    bb = [_geom_bbox({"type": "Polygon", "coordinates": rings}) for rings in (berth or []) if rings]
    bb = [b for b in bb if b and b[0] < tile[2] and b[2] > tile[0] and b[1] < tile[3] and b[3] > tile[1]]
    if bb:
        region = [max(tile[0], min(b[0] for b in bb)), max(tile[1], min(b[1] for b in bb)),
                  min(tile[2], max(b[2] for b in bb)), min(tile[3], max(b[3] for b in bb))]
        d = fetch_enc_features(region, 0.0, band=ENC_BERTHING, extras=True, use_cache=False,
                               **({"source": sources[ENC_BERTHING]} if cells_on else {}))
        if d.get("band") is None:
            return dict(fail, note="the %s chart could not be read here (%s)" % (_band_word(ENC_BERTHING),
                                                                                  said(ENC_BERTHING, d.get("note") or "no answer")))
        failed.update(d.get("partial") or [])
        cells_stale.extend(d.get("stale_cells") or [])
        cat_stale.extend([d["catalog_stale"]] if d.get("catalog_stale") else [])
        present.append(ENC_BERTHING)
        for ft in d.get("features") or []:
            ft = dict(ft)
            ft["band"] = ENC_BERTHING
            ft.pop("shallow", None)
            feats.append(ft)
    for r, band in enumerate(bands):
        rects = _merge_rects([lf[0] for lf in leaves if r in lf[1]])
        if not rects:
            continue
        region = [min(x[0] for x in rects), min(x[1] for x in rects), max(x[2] for x in rects), max(x[3] for x in rects)]
        # Every band's every layer (the block header, 2026-10-12): the finest whole, a coarser one cut to its squares.
        d = fetch_enc_features(region, 0.0, band=band, extras=True, use_cache=False,
                               **({"source": sources[band]} if cells_on else {}))
        if d.get("band") is None:
            return dict(fail, note="the %s chart could not be read here (%s)" % (_band_word(band),
                                                                                  said(band, d.get("note") or "no answer")))
        failed.update(d.get("partial") or [])
        st, cat = stale_of(band)
        st.extend(d.get("stale_cells") or [])
        cat.extend([d["catalog_stale"]] if d.get("catalog_stale") else [])
        present.append(band)
        for ft in d.get("features") or []:
            ft = dict(ft)
            ft["band"] = band
            ft.pop("shallow", None)
            if r == 0:
                feats.append(ft)
            else:
                feats.extend(_clip_feature(ft, rects))
    not_read = [lf for lf in leaves if not lf[2]]
    out = {"tile": tile, "features": feats, "bands": present, "partial": sorted(failed),
           "unread_failed": [list(x) for x in _merge_rects([lf[0] for lf in not_read if len(lf) > 3 and lf[3] == "unknown"])],
           "unread": [list(x) for x in _merge_rects([lf[0] for lf in not_read if len(lf) < 4 or lf[3] == "none"])],
           "leaves": len(leaves), "read_at": time.time(), "reader": _ENC_TILE_READER, "orient": True,
           "coverage_failed": sorted(cov_failed), "coverage_stale": sorted(cov_stale), "sources": sources,
           "stale_cells": sorted(set(cells_stale) | set(river_stale)),
           "cells_reader": enc_cells.reader_tag() if cells_on else None}
    # ⚠ A BAND READ FROM ENCDIRECT IS NOT THE CELLS' CHART (the 2026-11-21 review). With the cells the source, a band whose
    # cells could not be had - a download that timed out, and DOWN_S then holding the next band's off too - is read from
    # ENCDirect whole (ONE SOURCE A BAND), and the tile was kept as whole: served a week as the cells' chart, without the
    # pontoons and NOAA's corrections since ENCDirect's read, even once the cells could be read again. It is served and
    # said (`stale`), never kept, so it is read from the cells again after ENC_TILE_RETRY_S.
    # A band whose coverage could not be read either (`coverage_failed`) was read from nowhere: it is not named as read
    # from ENCDirect (fix 10 of that review).
    fell = [b for b in bands + [ENC_BERTHING]
            if sources.get(b) == "encdirect" and b not in cov_failed] if cells_on else []
    stale = []
    if cat_stale or river_cat:
        out["catalog_stale"] = min(cat_stale + river_cat)
    if cat_stale:
        # NOAA'S CATALOG COULD NOT BE REFRESHED (the 2026-11-21 review): the cells were read as its copy of that day
        # names them, and a correction NOAA issued since is not in them. Served and said - `stale`, which the page shows
        # as an older chart in use - and never kept, so the tile is read again once the catalog is.
        stale.append("NOAA's cell catalog could not be refreshed: the chart is read as its copy of %s named the "
                     "cells - a correction NOAA issued since is not in it" % min(cat_stale))
    if river_cat:
        # ... and the Corps' (ENC_RIVER): the same, said as theirs
        stale.append("the Corps' river chart catalog could not be refreshed: the river chart is read as its copy of %s "
                     "named the cells - a correction or a buoy moved since is not in it" % min(river_cat))
    for cs, who in ((sorted(set(cells_stale)), "NOAA"), (sorted(set(river_stale)), "the Corps")):
        if not cs:
            continue
        # ⚠ A CELL READ FROM AN OLDER COPY IS AN OLDER CHART IN USE (the 2026-11-21 review). It was said in the tile's
        # note alone, which the layered read passes on only when no band was read or a coverage is unknown - and the
        # page reads `stale`: the chart was a correction or more behind and nothing on the page said so.
        stale.append("the current edition or update of %s could not be downloaded: %s read from an older copy - a "
                     "correction %s issued since is not in it"
                     % (", ".join(cs[:4]) + (" and %d more" % (len(cs) - 4) if len(cs) > 4 else ""),
                        "it is" if len(cs) == 1 else "they are", who))
    cells_stale = cells_stale + river_stale        # (one list from here: the note and the log name every one)
    cat_who = " and ".join(w for w, l in (("NOAA's", cat_stale), ("the Corps'", river_cat)) if l)   # (the log's)
    cat_stale = cat_stale + river_cat
    if fell:
        out["encdirect_bands"] = fell
        stale.append("NOAA's cells could not be read here for the %s chart%s: %s from NOAA's ENCDirect service, which "
                     "lags NOAA's corrections and never served the harbor chart's pontoons, among others"
                     % (" / ".join(_band_word(b) for b in fell), "s" if len(fell) > 1 else "",
                        "they are read" if len(fell) > 1 else "it is read"))
    if stale:
        out["stale"] = "; ".join(stale)
    if cov_failed:
        # ⚠ THE BERTHING CHART'S COVERAGE UNKNOWN LEAVES NOTHING UNREAD (the 2026-11-21 review): it is read beside the
        # harbor chart, never in its place, so where it would reach the harbor chart alone is read - the berths not
        # charted finer. The note said what it would cover was unread, of water read whole.
        cf = [b for b in sorted(cov_failed) if b != ENC_BERTHING]
        says = []
        if cf:
            says.append("read without the %s chart's coverage (%s): what it would cover is unread" % (
                " / ".join(_band_word(b) for b in cf), cov_failed[cf[0]]))
        if ENC_BERTHING in cov_failed:
            says.append("read without the %s chart's coverage (%s): the %s chart alone is read where it would chart "
                        "the berths finer" % (_band_word(ENC_BERTHING), cov_failed[ENC_BERTHING],
                                              _band_word(ENC_BANDS[0])))
        out["note"] = "; ".join(says)
    elif cov_stale:
        out["note"] = "the %s chart's coverage from an older read (its live read failed)" % " / ".join(_band_word(b) for b in cov_stale)
    elif cells_stale:
        # A cell whose current edition or update could not be downloaded, read from the copy kept: a whole chart, a
        # correction or more behind - served, never kept, so the next read asks for the current one again.
        out["note"] = "read from an older copy of %s (the current one could not be downloaded)" % ", ".join(sorted(set(cells_stale))[:4])
    elif stale:
        out["note"] = out["stale"]
    if failed or cov_failed or cov_stale or cells_stale or cat_stale or fell:
        print("[enc] REFUSING TO CACHE tile %s: %d layer(s) failed (%s)%s%s%s%s%s - served once and re-read next time"
              % (_bbox_key(tile), len(failed), ", ".join(sorted(failed)[:6]),
                 ("; coverage unknown: " + ", ".join(sorted(cov_failed))) if cov_failed else "",
                 ("; coverage from an older read: " + ", ".join(cov_stale)) if cov_stale else "",
                 ("; cells from an older copy: " + ", ".join(sorted(set(cells_stale)))) if cells_stale else "",
                 ("; %s catalog not refreshed since %s" % (cat_who, min(cat_stale))) if cat_stale else "",
                 ("; bands from ENCDirect: " + ", ".join(fell)) if fell else ""), flush=True)
    else:
        out["complete"] = True
    return out


# ── A CHART READ MUST NOT STOP THE CONSOLE (2026-10-11, Andy: "the telemetry-pause fix") ─────────────────────────────
# Measured (scratchpad stall_probe.py, a 4 Hz thread standing in for the telemetry loop): opening a cached tile -
# `json.load` of a 29.6 MB file - held the GIL 1.5 s in ONE C call, and the ticker with it; a fresh build parses each of
# NOAA's answers the same way (0.15-0.35 s apiece) and a live read runs about two dozen at once, so the telemetry
# stream stopped for 2-6 s at a time - the page said TELEMETRY STALE, and for those seconds the clearance guard judged
# nothing. Three changes, each measured:
#   A TILE IS BUILT IN A CHILD PROCESS (`asv_console.py --enc-tile-worker`, _enc_tile_build_child): NOAA's answers
#   are fetched, parsed, classified and cut there, and the console waits on the process, which holds nothing;
#   A TILE IS KEPT ONE FEATURE PER LINE (tile_v2_<key>.jsonl, _write_tile_jsonl / _read_tile_jsonl): read back as
#   thousands of small parses, between which the interpreter hands the other threads their turn;
#   THE GARBAGE COLLECTOR is held while a tile is read, and the tile frozen out of its walk after (_GcHeld, below).
# A tile kept by an older reader (tile_v2_<key>.jsonl, or tile_v1_<key>.json before 2026-10-11) is the FALLBACK when
# the tile cannot be read again (2026-10-12, _older_tile): the child serves it with `stale`, and it is never kept as
# a tile of this reader. ENC_TILE_IN_PROCESS builds in this process instead - for the suites that stub the service here.
ENC_TILE_IN_PROCESS = False
ENC_TILE_BUILD_TIMEOUT_S = 900
# tile_v4 (2026-11-21): read from NOAA's cells (the cells block above _cells_extract). A tile_v3 is ENCDirect's: whole,
# its clearances kept, and none of what that service never served - the harbor chart's pontoons above all.
_ENC_TILE_FMT = "tile_v4_%s.jsonl"
_ENC_OLDER_TILE_FMTS = ("tile_v3_%s.jsonl", "tile_v2_%s.jsonl", "tile_v1_%s.json")   # newest first


def _tile_path(tile):
    return os.path.join(ENC_DIR, _ENC_TILE_FMT % _bbox_key(tile))


def _legacy_tile_path(tile):
    """A tile as kept before 2026-10-11: one JSON file. Not read here - the worker falls back to it (_older_tile)."""
    return os.path.join(ENC_DIR, "tile_v1_%s.json" % _bbox_key(tile))


def _older_tile_paths(tile):
    """Every copy of this tile an older reader kept, newest format first."""
    return [os.path.join(ENC_DIR, f % _bbox_key(tile)) for f in _ENC_OLDER_TILE_FMTS]


def _tile_not_current(got):
    """Why a whole tile_v4 kept is not this console's chart - (how it was read, for "a copy read <day> ...", and what
    it lacks or "") - or None when it is: every band read from ENC_SOURCE, and with the cells, by this cell reader
    (enc_cells.reader_tag, kept as `cells_reader`).
    ⚠ A KEPT TILE IS THE CHART OF THE SOURCE AND READER THAT WROTE IT (the 2026-11-21 review). A tile_v4 was served as
    current whatever wrote it: one a console run with --enc-source encdirect kept, read later with the cells the
    source; and one a build of the cell reader before this one kept (reader_tag hashes the reader so that no one has to
    bump a number - and a tile carried none, so a reader change never reached the tiles kept)."""
    src, order = got.get("sources") or {}, _layered_bands() + [ENC_BERTHING]
    other = sorted((b for b, s in src.items() if s != ENC_SOURCE),            # finest first, as the bands are read
                   key=lambda b: (order.index(b) if b in order else len(order), b))
    if other and ENC_SOURCE == "cells":
        return ("with the %s chart%s from NOAA's ENCDirect service" % (" / ".join(_band_word(b) for b in other),
                                                                       "s" if len(other) > 1 else ""),
                "it lags NOAA's corrections and lacks what that service never served: the harbor chart's pontoons, "
                "among others")
    if other:
        return "from NOAA's cells, where this console reads NOAA's ENCDirect service", ""
    # a tile kept before the Corps' river band was read (2026-11-23, ENC_RIVER's note) names no source for it: inside
    # the reach of the Corps' cells (enc_cells.RIVER_REACH) it is not this console's chart wherever a river cell charts
    # the water, and not known not to be anywhere else, so not current. Outside it no river cell can chart the tile -
    # it lacks nothing, and a tile served as current there stays so (a tile naming no box is taken as inside).
    # (The change that brought the river band changed the cell reader too - s57.py and enc_cells.py - so every
    # tile kept before it, inside the reach or out, is read again once all the same, by the reader's tag below.)
    if ENC_SOURCE == "cells" and ENC_RIVER not in src and enc_cells.river_reaches(got.get("tile") or enc_cells.RIVER_REACH):
        return "before the Corps' river charts were read", "it lacks the river chart wherever one charts the water"
    if ENC_SOURCE == "cells" and got.get("cells_reader") != enc_cells.reader_tag():
        return "by an earlier build of the cell reader", ""
    return None


def _older_tile(tile):
    """A whole tile an older reader kept, re-tagged, with `stale` saying what it lacks - or None. Read in the CHILD
    (one of them is a single 25-30 MB JSON parse). Never kept as a tile of this reader. The first copy asked is this
    format's own when it is not this console's chart (_tile_not_current): it is newer than any older reader's."""
    for p in [_tile_path(tile)] + _older_tile_paths(tile):
        try:
            if p.endswith(".jsonl"):
                got = _read_tile_jsonl(p)
            else:
                with open(p, "r", encoding="utf-8") as f:
                    got = json.load(f)
        except (OSError, ValueError):
            got = None
        if not (isinstance(got, dict) and got.get("complete") and isinstance(got.get("features"), list)):
            continue
        # ⚠ NO COPY KEPT BEFORE THE RIVER BAND WHERE A RIVER CELL MAY CHART THE WATER (2026-11-23, review): this is
        # reached when the read has just failed - the Corps' among it - and such a copy has NOAA's coarser chart in the
        # river chart's place, served as a chart to act on: what ENC_RIVER's note never allows. The read's own answer
        # (that water unread) is served instead. Where no river cell reaches, the copy is the fallback it always was.
        if ENC_SOURCE == "cells" and ENC_RIVER not in (got.get("sources") or {}) \
                and _river_sources()[0].may_chart(tile):
            continue
        why = _tile_not_current(got) if p == _tile_path(tile) else None
        if p == _tile_path(tile) and why is None:
            continue                               # this console's own chart: never a fallback for itself
        got.pop("n", None)
        when = got.get("read_at")
        if not isinstance(when, (int, float)):
            try:
                when = os.path.getmtime(p)
            except OSError:
                when = None
        day = time.strftime("%Y-%m-%d", time.localtime(when)) if when else "earlier"
        got["read_at"] = when
        got["complete"] = False
        if why is not None:
            got["stale"] = "the chart could not be read again here; a copy read %s %s is used%s" % (
                day, why[0], " - " + why[1] if why[1] else "")
        elif (got.get("reader") or 0) >= 3:
            # ENCDirect's reader (tile_v3, 2026-10-12 to 11-21) kept every clearance and every layer that service
            # served: what it lacks is what the service never served (_ENC_TILE_FMT's note).
            got["features"] = [_enc_retag(ft) for ft in got["features"]]
            got["stale"] = ("the chart could not be read again here; a copy read %s from NOAA's ENCDirect service is used - "
                            "it lacks what that service never served: the harbor chart's pontoons, among others" % day)
        else:
            got["features"] = [_clr_unread(_enc_retag(ft)) for ft in got["features"]]
            got["stale"] = ("the chart could not be read again here; a copy read %s by an older reader is used - it holds "
                            "no bridge or cable clearances, so nothing overhead is judged against her air draft, and it "
                            "lacks the coarse charts' other layers" % day)
        got["note"] = got["stale"]
        return got
    return None


def _write_tile_jsonl(path, got):
    """A tile, whole or not at all: a header line (everything but the features, with their count `n`), then one feature
    per line. Each writer has its own temp, and the replace retries (as _write_json_atomic)."""
    d = os.path.dirname(path)
    if d:
        os.makedirs(d, exist_ok=True)
    head = {k: v for k, v in got.items() if k != "features"}
    feats = got.get("features") or []
    head["n"] = len(feats)
    tmp = "%s.%d.%d.part" % (path, os.getpid(), threading.get_ident())
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(json.dumps(head) + "\n")
            for ft in feats:
                f.write(json.dumps(ft) + "\n")
        _replace_retrying(tmp, path)
    except BaseException:
        try:
            os.remove(tmp)
        except OSError:
            pass
        raise


# ⚠ AND THE GARBAGE COLLECTOR HELD, THEN TOLD TO LEAVE THE TILE BE. Read line by line, a 22 MB tile still stopped a
# 20 Hz thread 0.45 s: three FULL collections ran while its features arrived (0.29, 0.36, 0.43 s - each walks every
# object in the process, and cannot be interrupted). Held, the worst gap was 0.18 s. But a hold only DEFERS: a tile
# then lives in memory (ENC_TILE_MEM_MAX of them), and the collections after walk its million-odd objects - with three
# tiles held, the first collection after a read took 0.98 s, and a full one at any later moment 0.93 s. So what was
# read is FROZEN (gc.freeze): later collections skip it, and the same full collection took 0.014 s (scratchpad
# freeze_probe.py). Its features hold no cycles, so a tile dropped from memory is still freed, by its references. The
# cost: whatever is cyclic garbage at the moment of a freeze is frozen with it and never freed - a few objects, once
# per tile read from disk. Counted, because three tiles are read at once.
_gc_hold_lock = threading.Lock()
_gc_hold = {"n": 0, "was": True}


class _GcHeld:
    def __enter__(self):
        with _gc_hold_lock:
            if _gc_hold["n"] == 0:
                _gc_hold["was"] = gc.isenabled()
                gc.disable()
            _gc_hold["n"] += 1

    def __exit__(self, *exc):
        with _gc_hold_lock:
            _gc_hold["n"] -= 1
            if _gc_hold["n"] == 0:
                gc.freeze()
                if _gc_hold["was"]:
                    gc.enable()
        return False


def _read_tile_jsonl(path):
    """A tile written by _write_tile_jsonl, read back line by line - or None when it is missing, unreadable, or not
    whole (a line that does not parse, or fewer features than its header counts): a tile not read is read again."""
    try:
        f = open(path, "r", encoding="utf-8")
    except OSError:
        return None
    with f, _GcHeld():
        try:
            got = json.loads(f.readline())
            feats = [json.loads(line) for line in f if line.strip()]
        except (ValueError, OSError):
            return None
    if not isinstance(got, dict) or got.get("n") != len(feats):
        return None
    got["features"] = feats
    return got


def _enc_tile_build_child(tile):
    """_enc_tile_build in a CHILD PROCESS (the block header): the result comes back as a tile file, read here line by
    line; a complete one is moved into the cache. A child that fails, or runs past ENC_TILE_BUILD_TIMEOUT_S, leaves the
    tile unread (failed), as a coverage that cannot be read does; one that found NOAA unreachable trips the breaker."""
    global _enc_down_until
    fail = {"tile": tile, "features": [], "unread": [], "unread_failed": [tile], "bands": [], "partial": []}
    older = [p for p in _older_tile_paths(tile) if os.path.exists(p)]
    if (time.monotonic() < _enc_down_until and not older and ENC_SOURCE != "cells"
            and not os.path.exists(_tile_path(tile))):     # (a tile_v4 not this console's chart is a fallback too)
        return dict(fail, note="ENC offline (no cache for this tile)")
    out = "%s.%d.%d.build" % (_tile_path(tile), os.getpid(), threading.get_ident())
    gout = "%s.%d.%d.build" % (_grid_path(tile), os.getpid(), threading.get_ident())   # its grid (THE PASSAGE GRID)
    cmd = [sys.executable, os.path.abspath(__file__), "--enc-tile-worker", "--tile=" + ",".join(repr(float(v)) for v in tile),
           "--enc-dir", ENC_DIR, "--out", out, "--grid-out", gout, "--s57-dir", S57_DIR, "--ienc-dir", IENC_DIR,
           "--enc-source", ENC_SOURCE]
    # ⚠ ENCDIRECT'S BREAKER GOES WITH THE CHILD (the 2026-11-21 review): a child is a new process, its breaker at 0, and
    # one spawned while it was armed here (the cells are read through it) asked ENCDirect again when a cell failed -
    # a listing, up to 20 s against a silent host, a tile. Its time left is passed; the child holds ENCDirect off as long.
    left = _enc_down_until - time.monotonic()
    if left > 0:
        cmd += ["--enc-down-s", "%.1f" % left]
    try:
        r = subprocess.run(cmd, timeout=ENC_TILE_BUILD_TIMEOUT_S, cwd=APP_DIR)
    except subprocess.TimeoutExpired:
        return dict(fail, note="the chart read for this tile ran past %d s" % ENC_TILE_BUILD_TIMEOUT_S)
    except OSError as e:
        return dict(fail, note="the chart reader could not be started (%s)" % e)
    got = _read_tile_jsonl(out) if r.returncode == 0 else None
    if got is None:
        for f in (out, gout):
            try:
                os.remove(f)
            except OSError:
                pass
        return dict(fail, note="the chart reader failed (exit %s)" % r.returncode)
    if got.pop("offline", False):
        _enc_down_until = time.monotonic() + 30.0
    try:
        if got.get("complete"):
            _replace_retrying(out, _tile_path(tile))
            if os.path.exists(gout):
                _replace_retrying(gout, _grid_path(tile))
            for p in older:                      # read again whole by this reader: the older copies go
                if os.path.exists(p):
                    os.remove(p)
        else:
            for f in (out, gout):
                if os.path.exists(f):
                    os.remove(f)
    except OSError as e:
        print("[enc] could not keep tile %s: %s" % (_bbox_key(tile), e), file=sys.stderr)
    got.pop("n", None)
    return got


def _enc_tile_worker_main(argv):
    """`asv_console.py --enc-tile-worker --tile=W,S,E,N --enc-dir DIR --out PATH`: build one tile (_enc_tile_build) - or,
    when it cannot be read whole, fall back to a copy an older reader kept (_older_tile, served `stale`, never kept) -
    and write it to PATH as a tile file, complete or not; the console decides what to keep. ASV_ENC_TILE_FAKE (a JSON file:
    coverage / features / partial per band, `offline`, `crash`, or `exit_after_write`: a tile written, then a failing
    exit) stands in for NOAA, for tests/chart_read_stall.py."""
    global ENC_DIR, S57_DIR, IENC_DIR, ENC_SOURCE, _enc_down_until
    import argparse as _ap
    ap = _ap.ArgumentParser()
    ap.add_argument("--tile", required=True)   # =W,S,E,N - a western longitude reads as an option otherwise
    ap.add_argument("--enc-dir", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--grid-out")              # the tile's planning grid, when it is read whole (THE PASSAGE GRID)
    ap.add_argument("--s57-dir")               # the console's cells (S57_DIR) and its source (ENC_SOURCE): the child
    ap.add_argument("--enc-source", choices=("cells", "encdirect"))   # reads what the console would
    ap.add_argument("--ienc-dir")              # ... and the Corps' river cells (IENC_DIR, ENC_RIVER's note)
    ap.add_argument("--enc-down-s", type=float)  # ENCDirect's breaker, armed in the console for this much longer
    a = ap.parse_args(argv)
    tile = [float(v) for v in a.tile.split(",")]
    # The console's breaker, held here too (at most the 30 s it is armed for). `inherited` is its end: the child says it
    # found NOAA unreachable (`offline`, below) only when IT armed the breaker - one handed in, reported back, would be
    # armed anew by the console with every tile, and ENCDirect never asked again while tiles were read.
    if a.enc_down_s and a.enc_down_s > 0:
        _enc_down_until = time.monotonic() + min(a.enc_down_s, 30.0)
    inherited = _enc_down_until
    ENC_DIR = a.enc_dir
    if a.s57_dir:
        S57_DIR = a.s57_dir
    if a.ienc_dir:
        IENC_DIR = a.ienc_dir
    if a.enc_source:
        ENC_SOURCE = a.enc_source
    fake = os.environ.get("ASV_ENC_TILE_FAKE")
    if fake:
        ENC_SOURCE = "encdirect"               # the fake stands in for ENCDirect's two answers, below
        with open(fake, "r", encoding="utf-8") as f:
            F = json.load(f)
        if F.get("crash"):
            return 3
        g = globals()

        def cov(band, t):
            if F.get("offline"):
                raise OSError("fake: the chart service is unreachable")
            return F.get("coverage", {}).get(band, [])
        g["_enc_coverage"] = cov

        def feats(region, md=0.0, band=None, extras=True, use_cache=True, source=None):
            if F.get("parse_mb"):                  # an answer as big as NOAA's, parsed as one (the stall it moves here)
                json.loads("[" + ",".join(["[1.2345678, 42.1234567]"] * int(F["parse_mb"] * 40000)) + "]")
            return {"band": band, "features": [dict(x) for x in F.get("features", {}).get(band, [])],
                    "partial": F.get("partial", {}).get(band, [])}
        g["fetch_enc_features"] = feats
    # ⚠ A TILE AN OLDER READER KEPT IS READ AGAIN, NOT CARRIED OVER (2026-10-12). Until today the one-JSON tile_v1 was
    # carried over as it was. A tile of this reader holds what no older one does - the clearances bridges and cables are
    # judged by, every coarse band's layers, the roles given since - so an older copy is the FALLBACK when NOAA cannot
    # be read: served with `stale` naming what it lacks (its parse made here, where it stops nothing), never kept.
    # Without the fallback, every area read before the change would have no chart offline until it was read again.
    got = _enc_tile_build(tile)
    if _fresh_falls_back(got):
        old = _older_tile(tile)
        if old is not None:
            got = old
    got["offline"] = _enc_down_until > inherited and time.monotonic() < _enc_down_until
    _write_tile_jsonl(a.out, got)
    if a.grid_out and got.get("complete"):
        _write_grid(a.grid_out, got)
    return int(F.get("exit_after_write", 0)) if fake else 0


def _tile_build_now(tile):
    """A read of the tile - in a child, or in this process for the suites that stub the service (ENC_TILE_IN_PROCESS) -
    with the older reader's copy as its fallback, exactly as the child does it."""
    if not ENC_TILE_IN_PROCESS:
        with _enc_build_sem:                      # one build from NOAA at a time (ENC_TILE_BUILDS)
            return _enc_tile_build_child(tile)
    got = _enc_tile_build(tile)
    if got.get("complete"):
        try:
            _write_tile_jsonl(_tile_path(tile), got)
            for p in _older_tile_paths(tile):
                if os.path.exists(p):
                    os.remove(p)
        except OSError as e:
            print("[cache] could not write %s: %s" % (os.path.basename(_tile_path(tile)), e), file=sys.stderr)
        return got
    old = _older_tile(tile) if _fresh_falls_back(got) else None
    return old if old is not None else got


def _fresh_falls_back(got):
    """Does a fresh read give way to an older reader's copy? Only when it is no chart to act on: it failed outright (its
    squares unread), or a layer the model ACTS ON did not arrive (2026-10-12). It gave way whenever it was not whole, and a
    read of six bands' every layer - some six hundred queries a tile - loses an `extra` now and then: one building layer
    failing threw the fresh chart away for the old copy, clearances, roles and coarse layers with it. (Andy's console sat
    on the old copy from startup on the morning of 12 October until a retry eight minutes later; WHICH layer failed is
    printed by the console, not kept in the session log, so this is the likely cause, not the measured one.) A fresh read
    missing only layers nothing acts on is served as it is - not kept, and read again after ENC_TILE_RETRY_S."""
    if got.get("complete"):
        return False
    if got.get("unread_failed") or not got.get("bands"):
        return True
    return any(c in _ENC_ACTED_ON for c in (got.get("partial") or []))


def _tile_keep(key, got):
    with _enc_tile_locks_lock:
        _enc_tile_mem.pop(key, None)
        _enc_tile_mem[key] = got
        while len(_enc_tile_mem) > ENC_TILE_MEM_MAX:
            _enc_tile_mem.pop(next(iter(_enc_tile_mem)))


_enc_tile_refreshing = set()


_ENC_ROUTE_ROLES = ("route", "tss_zone")


def _enc_route_unread(got):
    """A tile written before ORIENT was kept (2026-12-04: no `orient` in its header) that holds a routing measure - a
    traffic lane, a two-way or deep-water route, a separation zone. Its lanes' directions were never kept, so it is read
    again BEHIND the copy served (_tile_refresh_later), and until then the page keeps out of a one-way lane whose
    direction it cannot read (keepouts.js routeAreas) - never guessed. A tile with none is served as it was: nothing
    in it needs the direction."""
    if (got or {}).get("orient"):
        return False
    return any(_ENC_ROLE_OF.get(ft.get("cls")) in _ENC_ROUTE_ROLES for ft in (got or {}).get("features") or ())


def _tile_refresh_later(tile):
    """Read the tile again BEHIND the copy being served (ENC_TILE_FRESH_S): one read per tile at a time, kept - on disk by
    the read itself, in memory here - only when it is whole. A read that fails leaves the copy as it was."""
    key = _bbox_key(tile)
    with _enc_tile_locks_lock:
        if key in _enc_tile_refreshing or (ENC_SOURCE != "cells" and time.monotonic() < _enc_down_until):
            return
        _enc_tile_refreshing.add(key)

    def run():
        ok = False
        try:
            got = _tile_build_now(tile)
            if got.get("complete"):
                _tile_keep(key, got)
                ok = True
        except Exception as e:                     # a refresh must never take anything else with it
            print("[enc] the re-read of tile %s failed: %s" % (key, e), file=sys.stderr)
        finally:
            # ⚠ A RE-READ THAT FAILED HOLDS THE COPY ENC_TILE_RETRY_S (the 2026-10-16 review, finding 14): nothing recorded
            # the failure, so every chart read - the nogo refresh, a Go-To, the guard's reads - started another child of
            # some six hundred queries behind the served copy, back to back for as long as NOAA stayed short, with the
            # one build slot busy on it while the tiles a passage needed queued behind.
            with _enc_tile_locks_lock:
                _enc_tile_refreshing.discard(key)
                if not ok:
                    mem = _enc_tile_mem.get(key)
                    if mem is not None:
                        mem["retry_at"] = time.time() + ENC_TILE_RETRY_S
    threading.Thread(target=run, name="enc-refresh", daemon=True).start()


def fetch_enc_tile(tile):
    """One tile, from memory, from disk, or read - complete tiles only are kept (the block header). A tile older than
    ENC_TILE_FRESH_S is served and read again behind it; one this reader did not write is read again first, and served
    from the older copy (`stale`) only when that read fails - held ENC_TILE_RETRY_S before it is tried again."""
    key = _bbox_key(tile)
    with _enc_tile_locks_lock:
        lk = _enc_tile_locks.setdefault(key, threading.Lock())
    with lk:
        now = time.time()
        with _enc_tile_locks_lock:
            got = _enc_tile_mem.get(key)
        if got is not None and got.get("retry_at") is not None:
            if now < got["retry_at"]:
                return got
            got = None
        if got is None:
            path = _tile_path(tile)
            got = _read_tile_jsonl(path)
            if got is not None:
                got.pop("n", None)
                if not got.get("complete") or _tile_not_current(got) is not None:
                    got = None                     # not this console's chart: read again first (_older_tile serves it
                                                   # if that read fails)
                elif not isinstance(got.get("read_at"), (int, float)):
                    try:
                        got["read_at"] = os.path.getmtime(path)
                    except OSError:
                        got["read_at"] = now
            if got is not None:
                _tile_keep(key, got)
        if got is not None:
            if _tile_aged(got.get("read_at", now), got, now) or _enc_route_unread(got):
                _tile_refresh_later(tile)
            return got
        got = _tile_build_now(tile)
        if got.get("complete"):
            _tile_keep(key, got)
        else:
            # An older copy, a fresh read short of a layer - AND a read that got no chart at all (its coverage refused
            # by the service: the 2026-10-16 review, finding 14) - is HELD ENC_TILE_RETRY_S before it is read again: each
            # read is a child and some six hundred queries, and the page asks for its tiles every time it reads the chart.
            # (A link that is DOWN sets the breaker instead, _enc_tile_build.)
            got["retry_at"] = now + ENC_TILE_RETRY_S
            _tile_keep(key, got)
        return got


_CELL_OID_RE = re.compile(r"^(\w+?_ED\d+)_UP(\d+):(.+)$")


def _enc_identity(ft):
    """(key, update): one feature's identity across the tiles that hold it, and the update it was read from. A cell's
    oid ("<CELL>_ED<n>_UP<n>:<record>", enc_cells) keys on the cell, EDITION and record: an update changes a record in
    place, so two tiles read from different updates of one edition hold ONE feature, and the newer update's copy is
    the chart (2026-11-21 review: the layered read kept the first copy, an older tile's, and an update that moved an
    obstruction across a tile edge was dropped - it stood where the older update charted it). A new edition renumbers
    its records, so two editions' copies are two features, both kept until the older tile is read again. Any other
    oid (ENCDirect's number) is its own key, update 0."""
    oid = ft.get("oid")
    m = _CELL_OID_RE.match(oid) if isinstance(oid, str) else None
    if m:
        return (ft.get("band"), ft.get("cls"), m.group(1), m.group(3)), int(m.group(2))
    return (ft.get("band"), ft.get("cls"), oid), 0


def fetch_enc_layered(bbox, min_depth=0.0):
    """The chart over a bbox, layered (the block header): every feature of its tiles that reaches into the box, the
    min-depth `shallow` tag applied per request, and the squares no chart covers (`unread`) or whose chart could not
    be read (`unread_failed`), each cut to the box. `band` is the finest band present - the page's readout - and
    None when nothing was read at all."""
    W, S, E, N = bbox
    tiles = _enc_tiles(bbox)
    with ThreadPoolExecutor(max_workers=ENC_TILE_WORKERS) as ex:
        got = list(ex.map(fetch_enc_tile, tiles))
    md = float(min_depth or 0.0)
    feats, seen, unread, unread_failed, partial, bands, notes = [], {}, [], [], set(), set(), []
    stale, read_at, aged, cov_failed, cov_stale, cells_stale = set(), [], 0, set(), set(), set()
    aged_river = 0

    def into(rs, dst):
        for r in rs:
            c = [max(r[0], W), max(r[1], S), min(r[2], E), min(r[3], N)]
            if c[0] < c[2] and c[1] < c[3]:
                dst.append(c)
    now = time.time()
    for d in got:
        if d.get("note"):
            notes.append(d["note"])
        partial.update(d.get("partial") or [])
        bands.update(d.get("bands") or [])
        into(d.get("unread") or [], unread)
        into(d.get("unread_failed") or [], unread_failed)
        # ⚠⚠ A TILE THAT ARRIVED WITHOUT A LAYER THE MODEL ACTS ON IS WATER NOT READ (2026-10-12). Such a tile was served
        # with its features and the failed layers named in `partial` - and the page's ordinary read took it as the chart:
        # a Depth_Area that failed meant no shallow water anywhere in it, and the readout said nothing. Its squares are
        # now `unread_failed`: the planners refuse to route there (drawn gray, dashed) while the guard still holds every
        # feature that did arrive. A layer nothing acts on (`extra`, soundings, contours) failing is reported, and refuses
        # nothing (_ENC_ACTED_ON).
        if any(c in _ENC_ACTED_ON for c in (d.get("partial") or [])) and d.get("tile"):
            into([d["tile"]], unread_failed)
        if d.get("stale"):
            stale.add(d["stale"])
        cov_failed.update(d.get("coverage_failed") or [])
        cov_stale.update(d.get("coverage_stale") or [])
        cells_stale.update(d.get("stale_cells") or [])
        if isinstance(d.get("read_at"), (int, float)):
            read_at.append(d["read_at"])
            if _tile_aged(d["read_at"], d, now):
                aged += 1
                aged_river += ENC_RIVER in (d.get("bands") or ())
        for ft in d.get("features") or []:
            b = _geom_bbox(ft.get("geometry"))
            if b is None or b[0] > E or b[2] < W or b[1] > N or b[3] < S:
                continue
            k = had = None
            if "clip" not in ft and ft.get("oid") is not None:
                k, upd = _enc_identity(ft)
                had = seen.get(k)
                if had is not None and had[0] >= upd:
                    continue                       # held already, from this update or a newer one
            nf = _enc_retag(ft)
            nf = dict(nf) if nf is ft else nf
            if nf.get("role") == "depth_area":
                d1 = (nf.get("props") or {}).get("DRVAL1")
                nf["shallow"] = (d1 is not None and float(d1) < md)
            if had is not None:
                feats[had[1]] = nf                 # a newer update's copy replaces an older tile's
                seen[k] = (upd, had[1])
                continue
            if k is not None:
                seen[k] = (upd, len(feats))
            feats.append(nf)
    counts = {}
    for ft in feats:
        counts[ft["cls"]] = counts.get(ft["cls"], 0) + 1
    finest = next((b for b in _layered_bands() if b in bands), None)
    out = {"band": finest, "bands": [b for b in _layered_bands() if b in bands], "layered": True, "features": feats,
           "counts": counts, "partial": sorted(partial), "unread": unread, "unread_failed": unread_failed,
           "min_depth": md, "tiles": len(tiles),
           # THE CHART'S AGE, SAID (2026-10-12): the oldest tile's read, how many are past their age (_tile_fresh_s, each
           # being read again behind it) - `aged_river` those of the river chart, past a day - and the tiles served from
           # an older reader's copy because a read failed.
           "read_at": min(read_at) if read_at else None, "aged": aged, "aged_river": aged_river, "stale": sorted(stale),
           "supplement": [ENC_BERTHING] if ENC_BERTHING in bands else [],
           # the failed layers the model ACTS ON - the ones that made their tiles unread water
           "partial_named": sorted(c for c in partial if c in _ENC_ACTED_ON),
           # the bands whose coverage could not be read (their squares unread_failed) or came from an older read (2026-10-19)
           "coverage_failed": sorted(cov_failed), "coverage_stale": sorted(cov_stale),
           # cells read from an older copy - their current edition or update could not be downloaded (2026-11-21)
           "stale_cells": sorted(cells_stale)}
    if finest is None:
        out["note"] = notes[0] if notes else "no ENC coverage here"
    elif cov_failed:
        out["note"] = next((n for n in notes if n.startswith("read without")), notes[0] if notes else "")
    # a band's coverage unknown is not the whole chart, even where no square is unread for it (the berthing chart's)
    if not partial and not unread_failed and not stale and not cells_stale and not cov_failed:
        out["complete"] = True
    return out


# --------------------------------------------------------------------------- #
#  THE CHART ALONG A ROUTE: a corridor of tiles, read ahead (2026-10-11)       #
# --------------------------------------------------------------------------- #
# Andy, 2026-10-11 (step 3 of the long-transit plan): read a corridor, not a box - for a passage, only the tiles within
# a few km of the route, a few dozen for 500 nm. A box read stops at ENC_MAX_SPAN_DEG (1.5 deg); a corridor is a LIST
# of the layered read's own tiles (fetch_enc_tile), read in the background, each cached as it lands - so the passage's
# chart is on disk before she sails (and there for the guard's own 10 km reads, which come from the same tiles, when
# the link is not). A job reports as it goes: tiles read, failed, the scale each tile is charted at, and the squares
# inside the corridor no chart covers.
ENC_CORRIDOR_HALF_KM = 5.0      # either side of the route, by default
ENC_CORRIDOR_MAX_HALF_KM = 25.0
ENC_CORRIDOR_MAX_TILES = 600    # ~3,500 nm of route at the default width
ENC_CORRIDOR_MAX_PTS = 20000
ENC_CORRIDOR_UNREAD_MAX = 2000  # unread squares a status carries (the count is always whole)
_corridor_jobs = {}
_corridor_lock = threading.Lock()


def _seg_rect_dist_m(a, b, r):
    """Meters from segment a-b ([lon, lat] each) to rectangle r [W, S, E, N], in a flat frame at the segment's middle
    latitude: 0 when they meet."""
    k = 111320.0 * math.cos(math.radians((a[1] + b[1]) / 2.0))
    ax, ay, bx, by = a[0] * k, a[1] * 111320.0, b[0] * k, b[1] * 111320.0
    W, S, E, N = r[0] * k, r[1] * 111320.0, r[2] * k, r[3] * 111320.0
    if W <= ax <= E and S <= ay <= N or W <= bx <= E and S <= by <= N:
        return 0.0
    if _seg_crosses_rect(ax, ay, bx, by, W, S, E, N):
        return 0.0

    def p2s(px, py, x1, y1, x2, y2):
        dx, dy = x2 - x1, y2 - y1
        L = dx * dx + dy * dy
        t = 0.0 if L == 0 else max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / L))
        return math.hypot(px - (x1 + dx * t), py - (y1 + dy * t))
    corners = ((W, S), (E, S), (E, N), (W, N))
    d = min(p2s(cx, cy, ax, ay, bx, by) for cx, cy in corners)
    for x1, y1 in ((ax, ay), (bx, by)):
        cx, cy = min(max(x1, W), E), min(max(y1, S), N)
        d = min(d, math.hypot(x1 - cx, y1 - cy))
    return d


def _corridor_tiles(route, half_m):
    """The fixed tiles (fetch_enc_tile's grid) within `half_m` of the route [[lon, lat], ...], in route order."""
    d, out, seen = ENC_TILE_DEG, [], set()
    segs = [(route[i], route[i + 1]) for i in range(len(route) - 1)] or [(route[0], route[0])]
    for a, b in segs:
        mid = math.radians((a[1] + b[1]) / 2.0)
        plat, plon = half_m / 111320.0, half_m / (111320.0 * max(0.01, math.cos(mid)))
        W, E = min(a[0], b[0]) - plon, max(a[0], b[0]) + plon
        S, N = min(a[1], b[1]) - plat, max(a[1], b[1]) + plat
        for j in range(int(math.floor(S / d)), int(math.floor(N / d)) + 1):
            for i in range(int(math.floor(W / d)), int(math.floor(E / d)) + 1):
                if (i, j) in seen:
                    continue
                t = [i * d, j * d, (i + 1) * d, (j + 1) * d]
                if _seg_rect_dist_m(a, b, t) <= half_m:
                    seen.add((i, j))
                    out.append(t)
    return out


def _corridor_parse(body):
    """The route and half-width a corridor request asks for, or ValueError in words."""
    pts = body.get("route")
    if not isinstance(pts, list) or not pts:
        raise ValueError("a corridor needs `route`: a list of {lat, lon} points")
    if len(pts) > ENC_CORRIDOR_MAX_PTS:
        raise ValueError("a corridor route of %d points; at most %d" % (len(pts), ENC_CORRIDOR_MAX_PTS))
    route = []
    for p in pts:
        try:
            lat, lon = float(p["lat"]), float(p["lon"])
        except (TypeError, KeyError, ValueError):
            raise ValueError("every corridor point needs a numeric lat and lon")
        if not (math.isfinite(lat) and math.isfinite(lon) and -90 <= lat <= 90 and -180 <= lon <= 180):
            raise ValueError("a corridor point off the earth: %r, %r" % (p.get("lat"), p.get("lon")))
        # ⚠ A LEG ACROSS THE ANTIMERIDIAN IS REFUSED IN ITS OWN WORDS (the review of 2026-11-29). The tiles are found
        # with longitudes at face value, so an 11 km leg from 179.9 E to 179.9 W reached 2880 tiles - the whole way
        # round - and was refused as "read it in parts", which no part could cure. The chart read does not wrap at 180
        # degrees (the planner's own frame does since this review: geodesy.js wrapLon); until it does, the operator is
        # told that, not something else.
        if route and abs(lon - route[-1][0]) > 180.0:
            raise ValueError("this route crosses the 180th meridian, which the chart read does not handle - nothing "
                             "was read (plan each side of 180 degrees on its own)")
        route.append([lon, lat])
    try:
        half = float(body.get("half_km", ENC_CORRIDOR_HALF_KM))
    except (TypeError, ValueError):
        raise ValueError("half_km must be a number of kilometers")
    if not (0 < half <= ENC_CORRIDOR_MAX_HALF_KM):
        raise ValueError("half_km must be above 0 and at most %g km" % ENC_CORRIDOR_MAX_HALF_KM)
    return route, half


class CorridorOver(ValueError):
    """A corridor past the limit its own asker set (`max_tiles`): refused with the count - nothing started, nothing
    joined, nothing stopped."""

    def __init__(self, total, cap):
        ValueError.__init__(self, "that corridor reaches %d chart tiles, past the %d its asker reads at most "
                                  "(max_tiles) - not read" % (total, cap))
        self.total, self.cap = total, cap


def corridor_start(body):
    """Start (or rejoin) the read of the tiles along a route: its status, or ValueError in words (corridor_post: a
    400). The SAME tiles are the same job, whoever asks - and a two-point route's tiles are the same whichever way it
    runs: one already running is rejoined (and that ask counted on it: `asks`, corridor_cancel), one finished is read
    again - its cached tiles answer at once and the ones that failed are tried again. A read being STOPPED is not
    rejoined: the ask is a new read under the same name, and the stopped one winds down on its own.

    ⚠ `max_tiles`, THE ASKER'S OWN LIMIT (2026-11-15): a corridor of more tiles than it is refused BEFORE anything is
    looked up (CorridorOver, with the count). The page's coarse field home has no use for a read past 60 tiles; it
    asked without a limit, got the job, and STOPPED it ({cancel}) - and because a job is named by its tiles, that job
    was the far RTH's own read of the way home (her position to home, the same line the other way: the same tiles),
    whose "canceled" was a final refusal of the way home. An asker that would not use the read now says so in the ask
    and is told the count; it never holds a job it would have to stop. The limit is the asker's, not the job's: it is
    no part of the job's name, so an ask within its limit still shares the one read."""
    route, half = _corridor_parse(body)
    grids = bool(body.get("grids"))              # each tile's planning grid made too (THE PASSAGE GRID)
    cap = body.get("max_tiles")
    if cap is not None and (isinstance(cap, bool) or not isinstance(cap, int) or cap < 1):
        raise ValueError("max_tiles must be a whole number of chart tiles, 1 or more")
    tiles = _corridor_tiles(route, half * 1000.0)
    if cap is not None and len(tiles) > cap:     # (first: past the console's own limit too, the asker is told its count)
        raise CorridorOver(len(tiles), cap)
    if len(tiles) > ENC_CORRIDOR_MAX_TILES:
        raise ValueError("that corridor reaches %d chart tiles; at most %d are read at once - read it in parts"
                         % (len(tiles), ENC_CORRIDOR_MAX_TILES))
    jid = hashlib.sha1((json.dumps(tiles) + ("|grids" if grids else "")).encode("utf-8")).hexdigest()[:12]
    # ⚠ THE STATUS IS READ AFTER THE LOCK IS LET GO: corridor_status takes the same lock, which is not reentrant - a
    # running job rejoined from inside it hung the request for good (tests/enc_corridor.py 4 found it).
    # ⚠ JOINED OR MADE UNDER ONE HOLD OF THE LOCK, AND NEVER A READ BEING STOPPED (2026-11-15, the adversarial review of
    # the asker's limit). A job stays "running" after its cancel until the tiles in flight land - seconds, or a build's
    # 15 minutes - and an ask in that time REJOINED it: the asker waited those tiles out and was then told "canceled",
    # for a cancel made before it asked. It is a new read now (the dying job keeps its own record and winds down; the
    # per-tile locks keep the two from reading one tile twice at once). Each ask that joins is counted (`asks`), so a
    # cancel knows whether anyone else is waiting (corridor_cancel).
    with _corridor_lock:
        job = _corridor_jobs.get(jid)
        rejoin = job is not None and job["state"] == "running" and not job["cancel"]
        if rejoin:
            job["asks"] += 1
        else:
            # the last few jobs are kept for their status; the oldest FINISHED ones make way
            for old in [k for k, j in sorted(_corridor_jobs.items(), key=lambda kv: kv[1]["started"])
                        if j["state"] != "running"][:max(0, len(_corridor_jobs) - 19)]:
                _corridor_jobs.pop(old, None)
            job = {"id": jid, "tiles": tiles, "route": route, "half_m": half * 1000.0, "total": len(tiles), "done": 0,
                   "failed": [], "bands": {}, "unread": [], "unread_n": 0, "state": "running", "cancel": False,
                   "started": time.time(), "finished": None, "grids": grids, "asks": 1}
            _corridor_jobs[jid] = job
    if not rejoin:
        threading.Thread(target=_corridor_run, args=(job,), daemon=True, name="corridor-" + jid).start()
    return corridor_status(jid)


def _corridor_run(job):
    """Read a job's tiles, ENC_TILE_WORKERS at a time, tallying each as it lands."""
    from concurrent.futures import as_completed
    with ThreadPoolExecutor(max_workers=ENC_TILE_WORKERS) as ex:
        futs = {ex.submit(_corridor_one, job, t): t for t in job["tiles"]}
        for f in as_completed(futs):
            t = futs[f]
            try:
                d = f.result()
            except Exception as e:                     # a tile that raised is a tile not read, and said
                d = {"failed": True, "note": "%s: %s" % (type(e).__name__, e)}
            with _corridor_lock:
                job["done"] += 1
                if d is None:                          # canceled before it was read
                    continue
                if d.get("failed") or not d.get("complete"):
                    job["failed"].append({"tile": t, "note": d.get("note") or ("partial: " + ", ".join(d.get("partial") or []))})
                fin = next((b for b in _layered_bands() if b in (d.get("bands") or [])), None)
                key = (fin or "none").replace("enc_", "")
                job["bands"][key] = job["bands"].get(key, 0) + 1
                for r in (d.get("unread") or []) + (d.get("unread_failed") or []):
                    if _near_route(job, r):
                        job["unread_n"] += 1
                        if len(job["unread"]) < ENC_CORRIDOR_UNREAD_MAX:
                            job["unread"].append(list(r))
    with _corridor_lock:
        job["state"] = "canceled" if job["cancel"] else "done"
        job["finished"] = time.time()


def _near_route(job, r):
    """Is the square r within the job's half-width of its route? The route's legs whose padded box reaches it, only."""
    h = job["half_m"]
    plat = h / 111320.0
    plon = h / (111320.0 * max(0.01, math.cos(math.radians((r[1] + r[3]) / 2.0))))
    route = job["route"]
    for i in range(max(1, len(route) - 1)):
        a, b = route[i], route[min(i + 1, len(route) - 1)]
        if (min(a[0], b[0]) - plon > r[2] or max(a[0], b[0]) + plon < r[0]
                or min(a[1], b[1]) - plat > r[3] or max(a[1], b[1]) + plat < r[1]):
            continue
        if _seg_rect_dist_m(a, b, r) <= h:
            return True
    return False


def _corridor_one(job, tile):
    if job["cancel"]:
        return None
    if job.get("grids"):
        # A GRID'S HEADER CARRIES THE TALLY (bands, unread squares, whole or not): a passage already gridded is planned
        # again without reading a tile's 5-32 MB into this process.
        head, raw = fetch_enc_grid(tile)
        if head is None:
            return {"failed": True, "note": raw, "bands": [], "unread": [], "unread_failed": [tile]}
        return dict(head, failed=bool(head.get("unread_failed")))
    d = fetch_enc_tile(tile)
    # A layer the model acts on that failed makes the tile water not read, as in fetch_enc_layered.
    uf = list(d.get("unread_failed") or [])
    if any(c in _ENC_ACTED_ON for c in (d.get("partial") or [])):
        uf.append(list(tile))
    return dict(d, unread_failed=uf, failed=bool(uf))


def corridor_cancel(jid):
    """{cancel: id}: ONE ASK TAKEN BACK - the read is stopped when no ask is left on it, and goes on for whoever else
    asked. Its status (`asks`: the asks still on it), or None for no such job.
    ⚠ A CANCEL USED TO STOP THE READ FOR EVERYONE (2026-11-15). A job is named by its tiles, so two askers of the same
    tiles hold ONE job - and one of them stopping it stopped it under the other: the page's coarse field home, canceling
    the read it shared with the far RTH's way home, whose "canceled" was a final refusal of the way home. The page asks
    with its limit now and sends no cancel; but a window left on an OLDER page still sends its ask and its cancel, every
    minute, and an older page still takes "canceled" as final - so the console keeps the count. An asker's cancel takes
    back the ask it made: with another's ask still on the read, nothing is stopped. It errs one way only - an ask
    counted twice (posted again when its answer was lost) or never taken back (a withdrawn RTH, a closed window) leaves
    a read running to its end, which is tiles kept, never a way home refused. A request of the operator's own stops a
    shared read by canceling until `asks` is 0."""
    with _corridor_lock:
        job = _corridor_jobs.get(jid)
        if job is None:
            return None
        job["asks"] = max(0, job["asks"] - 1)
        if job["asks"] == 0:
            job["cancel"] = True
    return corridor_status(jid)


def corridor_post(body):
    """POST /api/enc/corridor, whole: (HTTP status, answer). {cancel: id} takes back one ask on a read; anything else
    asks for one (corridor_start), a request it refuses a 400 in words - and a corridor past the asker's own
    `max_tiles` a 400 that carries the count ({error, over: true, total, max_tiles}). One function for the handler and
    for the suites that put the page's own asks to the console's own job code (tests/lib/corridor_console.py).
    ⚠ {cancel} TAKES BACK ONE ASK (corridor_cancel) - a job is named by its tiles, the same tiles asked by two are one
    job, and a cancel used to stop it under both. The page sends none since 2026-11-15 (see corridor_start); the door
    stays for a window still on an older page and a request of the operator's own, and the page's planner takes a read
    stopped under it as one to ask for again, not a refusal."""
    if body.get("cancel"):
        st = corridor_cancel(str(body.get("cancel")))
        if st is None:
            return 404, {"error": "no such corridor read"}
        return 200, st
    try:
        return 200, corridor_start(body)
    except CorridorOver as e:
        return 400, {"error": str(e), "over": True, "total": e.total, "max_tiles": e.cap}
    except ValueError as e:
        return 400, {"error": str(e)}


def corridor_status(jid):
    """What a job has read so far: {id, state, total, done, failed: [{tile, note}], bands: {finest band: tiles},
    unread: [[W, S, E, N]] (the first ENC_CORRIDOR_UNREAD_MAX), unread_n, seconds, eta_s, asks: the asks still on it
    (corridor_cancel)} - or None for no such job."""
    with _corridor_lock:
        job = _corridor_jobs.get(jid)
        if job is None:
            return None
        now = job["finished"] or time.time()
        secs = now - job["started"]
        eta = (secs / job["done"] * (job["total"] - job["done"])) if job["done"] and job["state"] == "running" else None
        st = {"id": job["id"], "state": job["state"], "total": job["total"], "done": job["done"],
              "failed": list(job["failed"]), "bands": dict(job["bands"]), "unread": list(job["unread"]),
              "unread_n": job["unread_n"], "half_km": job["half_m"] / 1000.0, "seconds": round(secs, 1),
              "eta_s": round(eta, 1) if eta is not None else None, "asks": job["asks"]}
        if job.get("grids"):                     # the tiles whose grids the passage planner fetches (/api/enc/grid)
            st["grids"] = True
            st["tiles"] = [list(t) for t in job["tiles"]]
        return st


# --------------------------------------------------------------------------- #
#  THE PASSAGE GRID: each tile as a plan of the water (2026-10-12)             #
# --------------------------------------------------------------------------- #
# Andy, 2026-10-12: "Step 4" of the long-transit plan - a passage planner, coarse over the whole passage, the console's
# own planner only where the detail is (departure, arrival, fuel stops, narrow water). A 500 nm passage is 60-80 tiles
# of 5-32 MB, and along this coast the HARBOR chart covers nearly all of it (measured on the cached Gulf of Maine
# tiles: 95-100% of each tile's features) - so a coarse plan cannot be read off the coarse charts, which the layered
# read has cut away there. It is read off the tile ITSELF, made small: a GRID of ENC_GRID_N x ENC_GRID_N cells
# (0.25/256 deg: 108 m north-south, ~80 m east-west at 43 N), two layers, each cell the SHALLOWEST danger
#   C  at the cell's CENTER (an area containing it), and
#   T  TOUCHING the cell anywhere (an area, its edges, a line, a point),
# in decimeters of water, judged the way the page's keep-out model judges (static/js/keepouts.js buildKeepouts):
#   land, docks, bridge supports, shoreline, dock lines, lateral marks, buoys, piles  -> GRID_HARD (never water);
#   a depth area                         -> its DEEPEST depth (DRVAL2, else DRVAL1) - shallow only when even that is
#                                           under the floor (depthExcluded);
#   a rock, wreck or obstruction         -> its VALSOU less WRECK_CLEAR_MARGIN (the page passes one only with a meter
#                                           of water over it: hazPassable), GRID_HARD with no VALSOU;
#   a cell no depth area and no land reaches  -> GRID_NODATA (a gap in the seabed: a float - skin.js);
#   the squares no chart covers          -> GRID_UNREAD.
# The page then needs only its floor: a cell is BLOCKED where C is under it, PARTLY where only T is, CLEAR otherwise.
# Built in the tile's own child process (_enc_tile_worker_main: 0.4-2.2 s a tile, measured), or from a cached tile in
# a child of its own (_enc_grid_worker_main), and kept beside it: grid_v2_<key>.bin = b"ASVG", a uint32 header length,
# a JSON header (the tile's bands, unread squares, completeness) padded to an even length, then C, T and A as int16 LE.
# ⚠⚠ v2 (2026-10-12): THE SEABED'S OTHER GROUP 1 OBJECTS, AND WHAT IS OVERHEAD. A dredged area and an unsurveyed area
# tile the seabed IN PLACE OF a depth area, so v1 read every cell of them as "neither land nor a depth area" - a FLOAT,
# blocked: the Piscataqua's 10.6 m ship channel among them. A dredged area is now its maintained depth (DRVAL1, the
# depth area's rule); an unsurveyed one GRID_UNSURVEYED, under every floor (keepouts.js depthExcluded). Islets
# (land_point, land_line) are hard. A THIRD LAYER, A, is the lowest overhead clearance touching the cell (dm; a span or
# line with no charted clearance 0; GRID_NONE where nothing is overhead): the page blocks a cell whose A is under the
# hull's air draft plus its overhead clearance (coarse.js tileLevels), as keepouts.js does a span.
ENC_GRID_N = 256
_ENC_GRID_FMT = "grid_v2_%s.bin"
GRID_HARD, GRID_NODATA, GRID_UNREAD, GRID_NONE = -30000, -31000, -32000, 32767
GRID_UNSURVEYED = -29500         # no depth known: under every floor, but not land (a v2 value; depths clamp at -29000)
GRID_HAZ_MARGIN_M = 1.0          # keepouts.js WRECK_CLEAR_MARGIN_M
_GRID_HARD_ROLES = ("land", "dock", "bridge", "shore_line", "dock_line", "chan_mark", "land_point", "land_line")
_GRID_HAZ_ROLES = ("hazard_point", "hazard_area", "hazard_line")
_GRID_DEPTH_ROLES = ("depth_area", "dredged")
_GRID_OVERHEAD_ROLES = ("bridge_span", "overhead")


def _grid_path(tile):
    return os.path.join(ENC_DIR, _ENC_GRID_FMT % _bbox_key(tile))


def _grid_danger(ft):
    """The water a feature leaves, decimeters (GRID_HARD: none at all), or None for a feature that is no danger."""
    r, p = ft.get("role"), ft.get("props") or {}
    if r in _GRID_HARD_ROLES:
        return GRID_HARD
    if r in _GRID_DEPTH_ROLES:
        v = p.get("DRVAL2") if isinstance(p.get("DRVAL2"), (int, float)) else p.get("DRVAL1")
        return max(-29000, min(32000, int(round(v * 10)))) if isinstance(v, (int, float)) and math.isfinite(v) else None
    if r == "unsurveyed":
        return GRID_UNSURVEYED
    if r in _GRID_HAZ_ROLES:
        v = p.get("VALSOU")
        if isinstance(v, (int, float)) and math.isfinite(v):
            return max(-29000, min(32000, int(round((v - GRID_HAZ_MARGIN_M) * 10))))
        return GRID_HARD
    return None


def _grid_overhead(ft):
    """The clearance under a span or an overhead line, decimeters - 0 when none is charted (keepouts.js: unknown is too
    low) - or None for a feature that is nothing overhead. The LOWER of VERCLR and VERCCL (an opening bridge shut), as
    keepouts.js overheadClearance takes it."""
    if ft.get("role") not in _GRID_OVERHEAD_ROLES or ft.get("clr_unread"):
        return None                                # nothing overhead, or a clearance an older reader never kept
    p = ft.get("props") or {}
    vs = [p[k] for k in ("VERCLR", "VERCCL")
          if isinstance(p.get(k), (int, float)) and not isinstance(p.get(k), bool) and math.isfinite(p[k])]
    return 0 if not vs else max(0, min(32000, int(round(min(vs) * 10))))


def _tile_grid(got):
    """A tile (fetch_enc_tile's dict) as its planning grid: (C, T, A) arrays of int16, row 0 the southern edge."""
    from array import array
    N = ENC_GRID_N
    W, S, E, Nn = got["tile"]
    dx, dy = (E - W) / N, (Nn - S) / N
    C = array("h", [GRID_NONE]) * (N * N)
    T = array("h", [GRID_NONE]) * (N * N)
    A = array("h", [GRID_NONE]) * (N * N)
    wet = bytearray(N * N)                      # a depth area's interior reaches the cell's center

    def mark_t(j, v):
        if v < T[j]:
            T[j] = v

    def mark_a(j, v):
        if v < A[j]:
            A[j] = v

    def walk(pts, v, mark=mark_t):
        """Every cell a polyline passes through (sampled at half a cell)."""
        for k in range(len(pts) - 1):
            x0, y0 = (pts[k][0] - W) / dx, (pts[k][1] - S) / dy
            x1, y1 = (pts[k + 1][0] - W) / dx, (pts[k + 1][1] - S) / dy
            n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
            last = -1
            for s in range(n + 1):
                cx, cy = int(math.floor(x0 + (x1 - x0) * s / n)), int(math.floor(y0 + (y1 - y0) * s / n))
                if 0 <= cx < N and 0 <= cy < N:
                    j = cy * N + cx
                    if j != last:
                        if v is not None:
                            mark(j, v)
                        last = j

    def fill(rings, v, put=None):
        """Even-odd over every ring of one polygon, at the cells' centers (`put(j)` for each, when given)."""
        ys = [q[1] for ring in rings for q in ring]
        if not ys:
            return
        r0 = max(0, int(math.floor((min(ys) - S) / dy - 0.5)))
        r1 = min(N - 1, int(math.ceil((max(ys) - S) / dy - 0.5)))
        rows = {}
        for ring in rings:
            for k in range(len(ring) - 1):
                x0, y0 = ring[k][0], ring[k][1]
                x1, y1 = ring[k + 1][0], ring[k + 1][1]
                if y0 == y1:
                    continue
                if y0 > y1:
                    x0, y0, x1, y1 = x1, y1, x0, y0
                a = max(r0, int(math.ceil((y0 - S) / dy - 0.5)))
                b = min(r1, int(math.ceil((y1 - S) / dy - 0.5)) - 1)
                slope = (x1 - x0) / (y1 - y0)
                for row in range(a, b + 1):
                    rows.setdefault(row, []).append(x0 + (S + (row + 0.5) * dy - y0) * slope)
        for row, xs in rows.items():
            xs.sort()
            base = row * N
            for i in range(0, len(xs) - 1, 2):
                c0 = max(0, int(math.ceil((xs[i] - W) / dx - 0.5)))
                c1 = min(N - 1, int(math.floor((xs[i + 1] - W) / dx - 0.5)))
                for col in range(c0, c1 + 1):
                    j = base + col
                    if put is not None:
                        put(j)
                        continue
                    if v is None:
                        wet[j] = 1
                        continue
                    if v < C[j]:
                        C[j] = v
                    mark_t(j, v)
                    if v != GRID_HARD:
                        wet[j] = 1

    for ft in got.get("features") or []:
        ft = _enc_retag(ft)                     # a tile kept before a class had its role is gridded by today's table
        r = ft.get("role")
        g = ft.get("geometry") or {}
        ty, co = g.get("type"), g.get("coordinates")
        a = _grid_overhead(ft)
        if a is not None:                       # OVERHEAD: the A layer only - the water under it is judged as ever
            if co and ty in ("Polygon", "MultiPolygon"):
                for rings in ([co] if ty == "Polygon" else co):
                    fill(rings, None, put=lambda j, a=a: mark_a(j, a))
                    for ring in rings:
                        walk(ring, a, mark_a)
            elif co and ty in ("LineString", "MultiLineString"):
                for ln in ([co] if ty == "LineString" else co):
                    walk(ln, a, mark_a)
            continue
        v = _grid_danger(ft)
        if v is None and r not in _GRID_DEPTH_ROLES:
            continue
        if not co:
            continue
        if ty in ("Polygon", "MultiPolygon"):
            for rings in ([co] if ty == "Polygon" else co):
                fill(rings, v)
                for ring in rings:
                    walk(ring, v)
        elif ty in ("LineString", "MultiLineString"):
            for ln in ([co] if ty == "LineString" else co):
                walk(ln, v)
        elif ty in ("Point", "MultiPoint") and v is not None:
            for q in ([co] if ty == "Point" else co):
                cx, cy = int(math.floor((q[0] - W) / dx)), int(math.floor((q[1] - S) / dy))
                if 0 <= cx < N and 0 <= cy < N:
                    mark_t(cy * N + cx, v)
    for j in range(N * N):                      # neither land nor a depth area: a gap in the seabed, a float
        if C[j] == GRID_NONE and not wet[j]:
            C[j] = GRID_NODATA
            mark_t(j, GRID_NODATA)
    for u in (got.get("unread") or []) + (got.get("unread_failed") or []):
        c0, c1 = max(0, int(math.floor((u[0] - W) / dx + 1e-9))), min(N, int(math.ceil((u[2] - W) / dx - 1e-9)))
        r0, r1 = max(0, int(math.floor((u[1] - S) / dy + 1e-9))), min(N, int(math.ceil((u[3] - S) / dy - 1e-9)))
        for row in range(r0, r1):
            for col in range(c0, c1):
                C[row * N + col] = T[row * N + col] = GRID_UNREAD
    return C, T, A


def _grid_bytes(got):
    """The grid file's bytes for a tile (the block header)."""
    C, T, A = _tile_grid(got)
    if sys.byteorder != "little":
        C.byteswap()
        T.byteswap()
        A.byteswap()
    head = {"v": 2, "n": ENC_GRID_N, "tile": got["tile"], "bands": got.get("bands") or [],
            "unread": got.get("unread") or [], "unread_failed": got.get("unread_failed") or [],
            "partial": got.get("partial") or [], "complete": bool(got.get("complete")),
            "read_at": got.get("read_at")}
    hb = json.dumps(head).encode("utf-8")
    hb += b" " * (len(hb) % 2)                  # the arrays start on an even byte: an Int16Array needs it
    return b"ASVG" + struct.pack("<I", len(hb)) + hb + C.tobytes() + T.tobytes() + A.tobytes()


def _grid_read(path):
    """A grid file's (header, bytes), or None when it is missing or not whole."""
    try:
        with open(path, "rb") as f:
            raw = f.read()
    except OSError:
        return None
    if len(raw) < 8 or raw[:4] != b"ASVG":
        return None
    n = struct.unpack("<I", raw[4:8])[0]
    try:
        head = json.loads(raw[8:8 + n].decode("utf-8"))
    except ValueError:
        return None
    if not isinstance(head, dict) or len(raw) != 8 + n + 6 * ENC_GRID_N * ENC_GRID_N:
        return None
    return head, raw


def _write_grid(path, got):
    tmp = "%s.%d.%d.part" % (path, os.getpid(), threading.get_ident())
    try:
        with open(tmp, "wb") as f:
            f.write(_grid_bytes(got))
        _replace_retrying(tmp, path)
    except BaseException:
        try:
            os.remove(tmp)
        except OSError:
            pass
        raise


def _enc_grid_worker_main(argv):
    """`asv_console.py --enc-grid-worker --tile=W,S,E,N --enc-dir DIR --out PATH`: a CACHED tile's grid, made here so
    the tile's 5-32 MB are read by this process, not the console's. Exit 4: the tile is not cached whole."""
    global ENC_DIR
    import argparse as _ap
    ap = _ap.ArgumentParser()
    ap.add_argument("--tile", required=True)
    ap.add_argument("--enc-dir", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args(argv)
    tile = [float(v) for v in a.tile.split(",")]
    ENC_DIR = a.enc_dir
    got = _read_tile_jsonl(_tile_path(tile))
    if got is None or not got.get("complete"):
        return 4
    _write_grid(a.out, got)
    return 0


_enc_grid_locks = {}


def _grid_of_tile(tile, got):
    """`got` - a grid file's (header, bytes), or None - when it was made from the tile kept now: the same read
    (`read_at`) of this reader's whole tile. Else None.
    ⚠ A GRID IS ITS TILE'S, OR NOTHING (the 2026-11-21 review). A grid on disk was served whatever tile it was made from,
    and never aged: one made from a tile an older reader kept (ENCDirect's tile_v3, no pontoons) was served after this
    reader's tiles came in; a tile read again whole whose grid could not be replaced (a Windows reader held the old one)
    left the old grid served beside the new tile; and a grid was never read again, so a passage was planned on a chart
    the tiles had long since moved past. The page plans a passage on the grid alone."""
    if got is None:
        return None
    head = _read_tile_head(_tile_path(tile))
    if not (isinstance(head, dict) and head.get("complete") and head.get("read_at") == got[0].get("read_at")):
        return None
    if _tile_not_current(head) is not None:        # the tile itself not this console's chart: nor is its grid
        return None
    return got


def fetch_enc_grid(tile):
    """A tile's grid: (header, bytes) - or (None, note) when the tile cannot be read whole. From disk when made from the
    tile kept now (_grid_of_tile); else made from the cached tile in a child; else the tile read (fetch_enc_tile, whose
    child makes the grid too). A grid whose tile is past its age (_tile_fresh_s, by the grid's header) is served and the
    tile read again behind it, as fetch_enc_tile serves a tile."""
    key = _bbox_key(tile)
    with _enc_tile_locks_lock:
        lk = _enc_grid_locks.setdefault(key, threading.Lock())
    with lk:
        got = _grid_make(tile, key)
    when = got[0].get("read_at") if got[0] is not None else None
    if isinstance(when, (int, float)) and _tile_aged(when, got[0], time.time()):
        _tile_refresh_later(tile)
    return got


def _grid_make(tile, key):
    """fetch_enc_grid's grid, under its lock."""
    got = _grid_of_tile(tile, _grid_read(_grid_path(tile)))
    if got is not None:
        return got
    head = _read_tile_head(_tile_path(tile))
    if head is None or _tile_not_current(head) is not None:     # no tile of this console's: read it
        d = fetch_enc_tile(tile)
        if not d.get("complete"):
            return None, d.get("note") or ("the tile was not read whole: " + ", ".join(d.get("partial") or [])
                                           if d.get("partial") else "the tile was not read")
        got = _grid_of_tile(tile, _grid_read(_grid_path(tile)))
        if got is not None:
            return got
    out = "%s.%d.%d.build" % (_grid_path(tile), os.getpid(), threading.get_ident())
    cmd = [sys.executable, os.path.abspath(__file__), "--enc-grid-worker",
           "--tile=" + ",".join(repr(float(v)) for v in tile), "--enc-dir", ENC_DIR, "--out", out]
    try:
        r = subprocess.run(cmd, timeout=ENC_TILE_BUILD_TIMEOUT_S, cwd=APP_DIR)
    except (subprocess.TimeoutExpired, OSError) as e:
        return None, "the grid for this tile could not be made (%s)" % type(e).__name__
    got = _grid_read(out) if r.returncode == 0 else None
    if got is None:
        try:
            os.remove(out)
        except OSError:
            pass
        return None, "the grid for this tile could not be made (exit %s)" % r.returncode
    try:
        _replace_retrying(out, _grid_path(tile))
    except OSError as e:
        print("[enc] could not keep the grid %s: %s" % (key, e), file=sys.stderr)
    return got


def _read_tile_head(path):
    """A tile file's header line (everything but the features), or None - without reading the features."""
    try:
        with open(path, "r", encoding="utf-8") as f:
            head = json.loads(f.readline())
    except (OSError, ValueError):
        return None
    return head if isinstance(head, dict) else None


# --- CHART SOURCE (the S-57 META objects = an ENC's answer to a paper title block)
# M_COVR ("Coverage_area") carries the cell identity - DSNM "US5PA1CF.000", whose
# 3rd character is the usage band (5 = harbor). M_QUAL ("Quality_of_Data_area")
# carries the zone of confidence and the survey dates as POLYGONS, which is the
# part a paper title block cannot express: confidence varies WITHIN a sheet, so
# serving the polygons lets the client report the ZOC under the VESSEL.
#
# Deliberately a SEPARATE endpoint rather than extra roles in /api/enc: those would
# bloat the routing keep-out cache and force a features_v3 -> v4 bump, invalidating
# every cached extract on disk - for data no route ever consults.
ENC_META_CLASSES = {"cells": "Coverage_area", "quality": "Quality_of_Data_area"}
META_KEEP_PROPS = ("DSNM", "TITLE", "CATCOV", "CATZOC", "SURSTA", "SUREND",
                   "SORDAT", "SORIND", "POSACC", "SOUACC", "TECSOU", "VERDAT")
# ENC usage band from the cell name's 3rd character (S-57 dataset naming).
ENC_USAGE = {"1": "Overview", "2": "General", "3": "Coastal",
             "4": "Approach", "5": "Harbor", "6": "Berthing", "7": "River"}   # 7: an Inland ENC's river cell (U37...)


def _cells_chart_info(bbox):
    """fetch_chart_info's answer from NOAA's cells (ENC_SOURCE): the picked band's M_COVR and M_QUAL in ENCDirect's
    shape, each cell's TITLE from NOAA's catalog (ENCDirect served none; the card shows it), or a `failed` answer
    saying why the cells could not be read. Not kept: each cell's read is (enc_cells)."""
    band = None
    try:
        band = _cells_pick_band(bbox)
        if band is None:
            return {"band": None, "cells": [], "quality": [], "note": "no ENC coverage here", "source": "cells"}
        feats, info = _band_features(band, bbox, _cell_namer(band), only={"M_COVR", "M_QUAL"})
        titles = {e["name"]: e.get("title") for e in _band_source(band).cells_for(band, bbox)}
    except Exception as e:                       # a cell that will not read is a failed read, whatever the fault
        # (the Corps' river cells failing: never ENCDirect's, fetch_chart_info) - and any fault once the river band is
        # picked: its catalog's titles asked after its features (2026-11-23, review)
        river = isinstance(e, RiverCellsFailed) or band == ENC_RIVER
        return dict({"band": None, "cells": [], "quality": [], "failed": True,
                     "note": "%s could not be read (%s)" % ("the Corps' river chart cells" if river else "NOAA's chart cells",
                                                            str(e) or type(e).__name__)}, **({"river": True} if river else {}))
    out = {"band": band, "cells": [], "quality": [], "note": "", "source": "cells"}
    slot = {cls: k for k, cls in ENC_META_CLASSES.items()}
    for ft in feats:
        k = slot.get(ft["cls"])
        if k is None:
            continue
        props = dict(ft["properties"])
        if k == "cells" and props.get("TITLE") in (None, "", " "):
            props["TITLE"] = titles.get(str(props.get("DSNM") or "")[:8])
        kept = {p: props.get(p) for p in META_KEEP_PROPS if props.get(p) not in (None, "", " ")}
        if kept:
            out[k].append({"props": kept, "geometry": ft["geometry"]})
    if info["stale"]:
        out["stale_cells"] = info["stale"]
        out["note"] = "read from an older copy of %s (the current one could not be downloaded)" % ", ".join(info["stale"][:4])
    if info.get("catalog_stale"):
        out["catalog_stale"] = info["catalog_stale"]
        out["note"] = ((out["note"] + "; ") if out["note"] else "") + (
            "%s cell catalog could not be refreshed: the cells are read as its copy of %s named them"
            % (_band_source(band).WHO, info["catalog_stale"]))      # NOAA's, or the Corps' for the river band
    if info.get("partial"):
        out["partial"] = info["partial"]
        out["note"] = ((out["note"] + "; ") if out["note"] else "") + (
            "%s of %s could not be read whole" % (", ".join(info["partial"]), ", ".join(info["failed_cells"][:4])))
    return out


def fetch_chart_info(bbox, source=None):
    """Chart-source metadata for a bbox: the ENC cells covering it + the
    zone-of-confidence polygons within it. Cached on disk like the feature
    extract, and it never raises - an empty answer degrades the card, not the run.
    NOAA's cells first (ENC_SOURCE, _cells_chart_info); ENCDirect's read, below, only when they cannot be read -
    and when it fails too, both are said (_cells_then). `source` "encdirect" reads ENCDirect's alone."""
    global _enc_down_until
    key = _bbox_key(bbox)
    if (source or ENC_SOURCE) == "cells":
        got = _cells_chart_info(bbox)
        if not got.get("failed") or got.get("river"):   # the Corps' cells failing is theirs to say (_cells_chart_info)
            return got
        print("[enc] %s for %s - reading ENCDirect's chart information instead" % (got.get("note"), key), flush=True)
        alt = fetch_chart_info(bbox, source="encdirect")
        return dict(alt, note=_cells_then(got.get("note"), alt.get("note"))) if alt.get("failed") else alt
    cache = os.path.join(ENC_DIR, "chartinfo_v1_%s.json" % key)
    try:
        # As old as a tile that is read again, read again (ENC_TILE_FRESH_S): new cells and new surveys change it.
        if time.time() - os.path.getmtime(cache) <= ENC_TILE_FRESH_S:
            with open(cache, "r", encoding="utf-8") as f:
                return json.load(f)
    except (OSError, ValueError, http.client.HTTPException):
        pass
    # ⚠ A FAILURE IS NOT "NO CHART HERE" (the 2026-10-18 review, finding 7): the breaker's "ENC offline" and a band pick
    # whose every query raised both answered band None like an honest empty, and the page kept either for as long as she
    # stayed in the box. `failed` says which it was; the SRC card shows a failed answer and asks again (CHART_RETRY_MS).
    if time.monotonic() < _enc_down_until:
        return {"band": None, "cells": [], "quality": [], "note": "ENC offline", "failed": True}
    errs = []
    band = _enc_pick_band(bbox, errs)
    if band is None:
        if errs:
            return {"band": None, "cells": [], "quality": [], "note": "the chart service did not answer (%s)" % errs[0][:220],
                    "failed": True}
        return {"band": None, "cells": [], "quality": [], "note": "no ENC coverage here"}
    lm = _enc_layer_map(band)
    out = {"band": band, "cells": [], "quality": [], "note": ""}
    failed = []
    for key_name, cls in ENC_META_CLASSES.items():
        lid = lm.get(cls)
        if lid is None:                       # layer absent in this band - skip, don't fail
            continue
        try:
            ids = _enc_retry(_enc_query_ids, band, lid, bbox)
            feats = _enc_retry(_enc_query_by_ids, band, lid, ids) if ids else []
            if len(feats) < len(ids):
                raise ValueError("short")
        except (OSError, ValueError, http.client.HTTPException):
            failed.append(cls)
            continue
        for ft in feats:
            props = ft.get("properties") or {}
            kept = {k: props.get(k) for k in META_KEEP_PROPS if props.get(k) not in (None, "", " ")}
            if not kept:
                continue
            out[key_name].append({"props": kept, "geometry": ft.get("geometry")})
    # ⚠ AN ANSWER WITH A FAILED QUERY IS SERVED ONCE AND NOT KEPT (2026-10-12) - the rule every other chart cache here
    # follows. This one kept it: a quality layer that failed once was an empty zone-of-confidence card for ever.
    if failed:
        out["note"] = "not read whole (%s)" % ", ".join(failed)
        # ... and which, as data (2026-10-17): the page shows such an answer, says what is missing and asks again,
        # where it had kept it - one NOAA failure was an empty SRC card for as long as she stayed in that water
        out["partial"] = list(failed)
    else:
        _cache_json(cache, out)
    return out


# --------------------------------------------------------------------------- #
#  Real-time water level (NOAA CO-OPS) - correct ENC charted depths to "now"   #
# --------------------------------------------------------------------------- #
# ENC soundings/DEPARE are referenced to a fixed chart datum: Low Water Datum
# (LWD) in the Great Lakes, MLLW in the oceans. The real water surface sits some
# offset above (or below) that datum right now, so the ACTUAL available depth =
# charted_depth + (water level above datum). We read that offset live from the
# nearest NOAA CO-OPS water-level station and add it to the depth calc.
# Verified live 2026-07-20: Great Lakes stations answer datum=LWD (e.g. Buffalo
# +0.887 m), ocean stations datum=MLLW (The Battery +0.551 m); MLLW errors on the
# Lakes, so datum is chosen by the station's `greatlakes` flag.
COOPS_STATIONS_URL = ("https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/"
                      "stations.json?type=waterlevels")
COOPS_DATA_URL = "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter"
COOPS_APP = "asv_console"
# The operator-facing CO-OPS page for ONE station - the THIRD browser window. It takes a
# single station id, so when the correction is an IDW blend this page can only show the
# PRIMARY (the nearest station actually returning data). The console prints the whole
# blend when it opens the window, so a blended correction is visible rather than implied.
COOPS_PAGE_URL = "https://tidesandcurrents.noaa.gov/waterlevels.html?id=%s"
# Tide series: hours of OBSERVED past + PREDICTED future to fetch.
TIDE_PAST_H = 12
TIDE_PRED_H = 24


def tide_station_url(station_id):
    """CO-OPS water-levels page for a station id, or None when there is no id.

    ONE place, because the id is DERIVED from the vessel's own fix rather than
    configured: hardcoding a station anywhere would pin the console to whatever water it
    happened to be written in. The DriX spawn resolves to Lewes, Delaware - that is a
    measurement, not a default."""
    sid = str(station_id or "").strip()
    return COOPS_PAGE_URL % sid if sid else None
WATER_STATIONS_CACHE = os.path.join(CHART_DIR, "coops_stations.json")
_water_stations = None
_water_stations_lock = threading.Lock()

# Interpolation: blend the K nearest stations by inverse-distance weighting to
# capture the spatial gradient (seiche tilt across a lake, tide phase along a
# coast) instead of assuming the single nearest station's level everywhere.
WATER_K = 3
WATER_MAX_KM = 200.0        # ignore stations farther than this
WATER_IDW_POWER = 2.0
# Great Lakes datum (LWD) is defined PER LAKE, so LWD offsets must NOT be blended
# across lakes. These rough boxes (lat_min, lat_max, lon_min, lon_max) let us keep
# interpolation within one lake. Oceans (MLLW) are not box-restricted.
GREAT_LAKES_BOXES = {
    "superior": (46.0, 49.5, -92.5, -84.0),
    "michigan": (41.5, 46.3, -88.5, -84.5),
    "huron":    (43.0, 46.5, -84.8, -79.5),
    "erie":     (41.2, 43.05, -83.7, -78.7),
    "ontario":  (43.05, 44.5, -79.9, -76.0),
}


def _lake_of(lat, lon):
    for name, (a, b, c, d) in GREAT_LAKES_BOXES.items():
        if a <= lat <= b and c <= lon <= d:
            return name
    return None


def _haversine_km(lat1, lon1, lat2, lon2):
    R, p = 6371.0, math.pi / 180.0
    return 2 * R * math.asin(math.sqrt(
        math.sin((lat2 - lat1) * p / 2) ** 2 +
        math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lon2 - lon1) * p / 2) ** 2))


def _load_water_stations(timeout=30.0):
    """CO-OPS water-level station list (id/name/lat/lng/greatlakes), cached."""
    global _water_stations
    with _water_stations_lock:
        if _water_stations is not None:
            return _water_stations
    data = None
    try:
        with open(WATER_STATIONS_CACHE, "r", encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):       # a cache that cannot be read as JSON is fetched again, not raised
        data = None
    if data is None:
        try:
            req = urllib.request.Request(COOPS_STATIONS_URL, headers={"User-Agent": "ASV-Console/1.0"})
            with urllib.request.urlopen(req, timeout=timeout, context=_enc_ssl()) as r:
                raw = json.loads(r.read())
            data = [{"id": s["id"], "name": s.get("name"),
                     "lat": float(s["lat"]), "lng": float(s["lng"]),
                     "gl": bool(s.get("greatlakes"))}
                    for s in raw.get("stations", []) if s.get("lat") and s.get("lng")]
            if data:
                _cache_json(WATER_STATIONS_CACHE, data)
        except (OSError, ValueError, KeyError, http.client.HTTPException):
            return []
    with _water_stations_lock:
        _water_stations = data
    return data


def _coops_get(station_id, datum, product, timeout=15.0):
    """One CO-OPS datagetter call for `product` (water_level | predictions) above
    `datum`, returning the value nearest 'now'. Never raises."""
    params = {"product": product, "application": COOPS_APP, "station": station_id,
              "datum": datum, "time_zone": "gmt", "units": "metric", "format": "json"}
    if product == "predictions":
        # projected: a short window from now (computer clock), 6-min interval
        params["begin_date"] = time.strftime("%Y%m%d %H:%M", time.gmtime())
        params["end_date"] = time.strftime("%Y%m%d %H:%M", time.gmtime(time.time() + 1800))
        params["interval"] = "6"
        key = "predictions"
    else:
        params["date"] = "latest"
        key = "data"
    try:
        req = urllib.request.Request(COOPS_DATA_URL + "?" + urllib.parse.urlencode(params),
                                     headers={"User-Agent": "ASV-Console/1.0"})
        with urllib.request.urlopen(req, timeout=timeout, context=_enc_ssl()) as r:
            d = json.loads(r.read())
    except (OSError, ValueError, http.client.HTTPException) as e:
        # HTTPException too: a connection cut mid-body (IncompleteRead - ordinary on a satellite link)
        # is neither of the other two, and it used to come up through fetch_water_level and end the
        # water monitor's thread (review #13).
        return {"ok": False, "note": "fetch failed: %s: %s" % (type(e).__name__, e)}
    if isinstance(d, dict) and d.get("error"):
        return {"ok": False, "note": (d["error"].get("message") or "CO-OPS error").strip()}
    rows = (d.get(key) if isinstance(d, dict) else None) or []
    if not rows:
        return {"ok": False, "note": "no %s data" % product}
    row = rows[-1] if product == "water_level" else rows[0]   # obs=latest, pred=nearest now
    try:
        return {"ok": True, "offset_m": float(row.get("v")), "t": row.get("t")}
    except (TypeError, ValueError):
        return {"ok": False, "note": "bad value"}


def _coops_series(station_id, datum, product, begin, end, interval=None, timeout=15.0):
    """CO-OPS datagetter over a TIME RANGE (begin/end are 'YYYYMMDD HH:MM' GMT).
    Returns {'ok':bool, 'series':[{'t','v'}...], 'note':str}. Never raises."""
    params = {"product": product, "application": COOPS_APP, "station": station_id,
              "datum": datum, "time_zone": "gmt", "units": "metric", "format": "json",
              "begin_date": begin, "end_date": end}
    if interval:
        params["interval"] = interval
    try:
        req = urllib.request.Request(COOPS_DATA_URL + "?" + urllib.parse.urlencode(params),
                                     headers={"User-Agent": "ASV-Console/1.0"})
        with urllib.request.urlopen(req, timeout=timeout, context=_enc_ssl()) as r:
            d = json.loads(r.read())
    except (OSError, ValueError, http.client.HTTPException) as e:
        return {"ok": False, "note": "fetch failed: %s: %s" % (type(e).__name__, e)}
    if isinstance(d, dict) and d.get("error"):
        return {"ok": False, "note": (d["error"].get("message") or "CO-OPS error").strip()}
    key = "predictions" if product == "predictions" else "data"
    rows = (d.get(key) if isinstance(d, dict) else None) or []
    out = []
    for row in rows:
        try:
            out.append({"t": row.get("t"), "v": round(float(row.get("v")), 3)})
        except (TypeError, ValueError):
            pass
    if not out:
        return {"ok": False, "note": "no %s data" % product}
    return {"ok": True, "series": out}


def fetch_tide_series(lat, lon, timeout=15.0):
    """Water-level TIME SERIES for the tide chart at the nearest CO-OPS station:
    OBSERVED for the past TIDE_PAST_H hours + PREDICTED for the next TIDE_PRED_H.
    Great Lakes stations have observed levels but NO astronomical tide predictions
    (the predicted series comes back empty with a note). Never raises."""
    sts = _load_water_stations()
    if not sts:
        return {"ok": False, "note": "CO-OPS station list unavailable (offline?)"}
    nearest = min(sts, key=lambda s: _haversine_km(lat, lon, s["lat"], s["lng"]))
    datum = "LWD" if nearest["gl"] else "MLLW"
    now = time.time()
    fmt = lambda ts: time.strftime("%Y%m%d %H:%M", time.gmtime(ts))
    past_args = (nearest["id"], datum, "water_level", fmt(now - TIDE_PAST_H * 3600), fmt(now), None, timeout)
    if nearest["gl"]:
        # Great Lakes water level is weather-driven (seiche / wind setup), not
        # astronomical - CO-OPS has NO tide predictions here and the predictions call
        # just 400s. Skip it and say so cleanly rather than surfacing a raw HTTP error.
        past = _coops_series(*past_args)
        pred = {"ok": False, "note": "no tide forecast at Great Lakes stations (levels are weather-driven)"}
    else:
        # tidal station: fetch observed + predicted in parallel to keep it snappy
        with ThreadPoolExecutor(max_workers=2) as ex:
            fp = ex.submit(_coops_series, *past_args)
            fd = ex.submit(_coops_series, nearest["id"], datum, "predictions",
                           fmt(now), fmt(now + TIDE_PRED_H * 3600), "30", timeout)
            past, pred = fp.result(), fd.result()
    res = {"ok": bool(past.get("ok") or pred.get("ok")),
           "station": nearest["id"], "name": nearest["name"], "datum": datum,
           "gl": bool(nearest["gl"]), "units": "m", "tz": "GMT",
           "now": time.strftime("%Y-%m-%d %H:%M", time.gmtime(now)), "now_epoch": int(now),
           "past_h": TIDE_PAST_H, "pred_h": TIDE_PRED_H,
           "observed": past.get("series", []), "predicted": pred.get("series", [])}
    note = tide_note(past, pred)
    if note:
        res["note"] = note
    return res


def tide_note(past, pred):
    """What the tide card should say about two series that may have failed, or None.

    ONE CAUSE, SAID ONCE. The observed and predicted series are two independent calls to the
    SAME upstream, so an outage there fails both with an identical message. Joining them
    printed the sentence twice:

        no observed data (fetch failed: HTTP Error 502: Bad Gateway) · fetch failed: HTTP
        Error 502: Bad Gateway

    The repetition tells the operator nothing extra, and it HIDES the part that matters -
    that BOTH series are gone, not just the observed one. Reported live (Andy, 2026-08-04);
    the cause was a transient NOAA CO-OPS 502, with every request shape verified good.

    Split out of fetch_tide so it can be exercised without the network."""
    pnote, dnote = past.get("note"), pred.get("note")
    if not past.get("ok") and not pred.get("ok") and pnote and pnote == dnote:
        return "no observed data and no predictions (%s)" % pnote
    notes = []
    if not past.get("ok"):
        notes.append("no observed data (%s)" % (pnote or "?"))
    if not pred.get("ok"):
        notes.append(dnote or "no predictions")
    return " · ".join(notes) if notes else None


def _fetch_station_level(station_id, datum, timeout=15.0):
    """Water level above `datum` at one station: real-time OBSERVED first, else
    PROJECTED tide predictions (tidal stations only - Great Lakes have none).
    `kind` is 'obs' or 'pred'. Never raises."""
    r = _coops_get(station_id, datum, "water_level", timeout=timeout)
    if r.get("ok"):
        r["kind"] = "obs"
        return r
    p = _coops_get(station_id, datum, "predictions", timeout=timeout)
    if p.get("ok"):
        p["kind"] = "pred"
        return p
    return {"ok": False, "note": r.get("note") or p.get("note")}


def _water_pool(sts, lat, lon):
    """The stations a level at (lat, lon) is blended from: (nearest, datum, lake, [up to WATER_K stations]) - the
    nearest's datum region, within WATER_MAX_KM, in the same lake in the Great Lakes, nearest first; the nearest alone
    when none is within the cap."""
    def dist(s):
        return _haversine_km(lat, lon, s["lat"], s["lng"])

    nearest = min(sts, key=dist)
    datum = "LWD" if nearest["gl"] else "MLLW"
    lake = _lake_of(nearest["lat"], nearest["lng"]) if nearest["gl"] else None

    # candidate pool: same datum region, within the distance cap, same lake if GL
    cand = [s for s in sts if bool(s["gl"]) == bool(nearest["gl"]) and dist(s) <= WATER_MAX_KM]
    if lake is not None:
        cand = [s for s in cand if _lake_of(s["lat"], s["lng"]) == lake]
    cand.sort(key=dist)
    return nearest, datum, lake, cand[:WATER_K] or [nearest]


def fetch_water_level(lat, lon, timeout=15.0):
    """Water level above the CHART datum (LWD in the Great Lakes, MLLW elsewhere),
    INTERPOLATED from the nearest CO-OPS stations by inverse-distance weighting, to
    capture the spatial gradient. `offset_m` is what to ADD to charted ENC depths
    to get the real-time available depth. Only stations sharing the vessel's datum
    are blended - and, in the Great Lakes, only stations in the SAME lake (LWD is
    per-lake). Never raises."""
    sts = _load_water_stations()
    if not sts:
        return {"ok": False, "note": "CO-OPS station list unavailable (offline?)"}

    def dist(s):
        return _haversine_km(lat, lon, s["lat"], s["lng"])

    nearest, datum, lake, cand = _water_pool(sts, lat, lon)

    def _job(s):
        r = _fetch_station_level(s["id"], datum, timeout=timeout)
        r["_s"] = s
        return r

    got = []
    with ThreadPoolExecutor(max_workers=min(4, len(cand))) as ex:
        for r in ex.map(_job, cand):
            if r.get("ok"):
                s = r["_s"]
                got.append({"id": s["id"], "name": s["name"], "dist_km": round(dist(s), 1),
                            "offset_m": round(r["offset_m"], 3), "t": r.get("t"),
                            "kind": r.get("kind")})
    # FALLBACK TIER 3: no real-time or projected data anywhere -> default to the
    # ENC chart datum (offset 0), the safe choice (charted depths as surveyed).
    if not got:
        return {"ok": False, "datum": datum, "station": nearest["id"], "name": nearest["name"],
                "data_kind": "chart", "note": "no live or predicted data — using ENC chart datum"}
    # TIER 1 preferred over TIER 2: use OBSERVED stations if any returned; only
    # fall to PROJECTED (predictions) when no observed data is available at all.
    obs = [g for g in got if g["kind"] == "obs"]
    use = obs if obs else got
    data_kind = "observed" if obs else "predicted"
    use.sort(key=lambda g: g["dist_km"])

    if len(use) == 1 or use[0]["dist_km"] < 0.05:
        offset, method = use[0]["offset_m"], "single"
    else:
        num = den = 0.0
        for g in use:
            w = 1.0 / max(g["dist_km"], 0.01) ** WATER_IDW_POWER
            num += w * g["offset_m"]
            den += w
        offset, method = num / den, "idw%d" % len(use)
    prim = use[0]
    return {"ok": True, "offset_m": round(offset, 3), "datum": datum, "method": method,
            "data_kind": data_kind, "station": prim["id"], "name": prim["name"],
            "dist_km": prim["dist_km"], "t": prim["t"], "lake": lake, "stations": use}


# ── THE WATER ALONG A PASSAGE'S SECTION (2026-10-12, step 6 of the long-transit plan) ─────────────────────────────
# WATER (below) follows HER: the level at the stations nearest the boat, now. A passage's section is planned ahead of
# her and sailed over the hours after, along water that can be 30 km from the boat's stations - so it is planned at
# the level THERE, WHILE SHE SAILS IT: at each of its points, the LOWEST PREDICTED level over the window, blended from
# the stations nearest THAT point as fetch_water_level blends them for her (_water_pool: the same K, the same cap, the
# same lake). The Great Lakes have no tide predictions: there the latest observed level stands for the window. Each
# point carries its nearest station's distance; the PAGE judges the trust (chart.js WATER_REMOTE_KM) and takes the
# lowest (asv.html sectionWater). /api/water/along serves it.
WATER_ALONG_MAX_PTS = 60
WATER_WINDOW_MAX_S = 24 * 3600         # the window is clipped to this (a section is hours)
WATER_PRED_TTL_S = 6 * 3600            # a station's predictions are read again after this (a failed read after a minute)
WATER_PRED_SLOT_S = 360                # CO-OPS' 6-minute predictions
_water_pred = {}                       # (station, datum, utc day) -> (read at, [(epoch, m)] or None)
_water_pred_lock = threading.Lock()


def _station_predictions(sid, datum, t0, timeout=15.0):
    """One station's predicted levels every 6 minutes from the start of t0's UTC day, for two days - [(epoch, m)] - or
    None. Kept WATER_PRED_TTL_S."""
    day = int(t0 // 86400) * 86400
    key = (sid, datum, day)
    now = time.time()
    with _water_pred_lock:
        hit = _water_pred.get(key)
        if hit and now - hit[0] < (WATER_PRED_TTL_S if hit[1] is not None else 60):
            return hit[1]
    r = _coops_series(sid, datum, "predictions", time.strftime("%Y%m%d %H:%M", time.gmtime(day)),
                      time.strftime("%Y%m%d %H:%M", time.gmtime(day + 2 * 86400)), interval="6", timeout=timeout)
    ser = None
    if r.get("ok"):
        ser = [(e, p["v"]) for p in r["series"] for e in [_coops_epoch(p.get("t"))] if e is not None] or None
    with _water_pred_lock:
        if len(_water_pred) > 2000:
            _water_pred.clear()
        _water_pred[key] = (now, ser)
    return ser


# ── NOAA STOFS-3D'S SURGE IN A PASSAGE'S WATER (Andy, 2026-10-13: "approve 1, 1b, 2 and 6") ─────────────────────────
# Each tide station's predictions are LOWERED by the surge NOAA's Surge and Tide Operational Forecast System forecasts
# there, where that is negative - never raised (stofs.py: the forecast held, the gauge tied by its observations or, when
# it has too few, by NOAA's datums). Only what is already held is read, every station in parallel, by
# STOFS_ALONG_DEADLINE_S: a station not answered by then plans on its prediction, as every station did before. With no
# STOFS cycle held at all nothing here runs, and fetch_water_along answers exactly as it did.
STOFS = stofs.Stofs(os.path.join(CHART_DIR, "stofs"))      # inert until main() starts it (no fetch at import)
STOFS_ALONG_DEADLINE_S = 8.0
STOFS_OUTLOOK_S = 24 * 3600                                # the card's surge outlook looks this far ahead
COOPS_DATUMS_URL = "https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations/%s/datums.json?units=metric"
# A BORROWED SURGE (Andy, 2026-10-13, approving the proposal): a station STOFS has no point at takes the surge of the
# nearest point within stofs.BORROW_KM, worked out at THAT point's own gauge (stofs.surge_borrowed). STOFS names a point
# by the first six digits of its gauge's id, and the gauge need not be on the water-level list above (Fort Point, whose
# point serves Seavey Island, is not) - so the gauge is found on NOAA's harmonic tide-prediction stations (type R: the
# ones with 6-minute predictions), read only for this and kept TIDEPRED_TTL_S.
COOPS_TIDEPRED_URL = "https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=tidepredictions"
TIDEPRED_STATIONS_CACHE = os.path.join(CHART_DIR, "coops_tidepred_stations.json")
TIDEPRED_TTL_S = 30 * 86400
TIDEPRED_RETRY_S = 600                                     # a failed read is not tried again before this
_tidepred = {"t": 0.0, "list": None, "failed": 0.0}
_tidepred_lock = threading.Lock()


def _tidepred_stations(timeout=30.0):
    """NOAA's harmonic tide-prediction stations [{id, name, lat, lng}] - the disk cache while it is younger than
    TIDEPRED_TTL_S, else NOAA - or None (a failed read is not tried again for TIDEPRED_RETRY_S). Never raises."""
    now = time.time()
    with _tidepred_lock:
        if _tidepred["list"] is not None and now - _tidepred["t"] < TIDEPRED_TTL_S:
            return _tidepred["list"]
        if now - _tidepred["failed"] < TIDEPRED_RETRY_S:
            return _tidepred["list"]
    data, t = None, now
    try:
        if now - os.path.getmtime(TIDEPRED_STATIONS_CACHE) < TIDEPRED_TTL_S:
            with open(TIDEPRED_STATIONS_CACHE, "r", encoding="utf-8") as f:
                data = json.load(f)
            t = os.path.getmtime(TIDEPRED_STATIONS_CACHE)
    except (OSError, ValueError):            # no cache, or one that is not JSON: read NOAA's
        data = None
    if not isinstance(data, list) or not data:
        data = None
        try:
            req = urllib.request.Request(COOPS_TIDEPRED_URL, headers={"User-Agent": "ASV-Console/1.0"})
            with urllib.request.urlopen(req, timeout=timeout, context=_enc_ssl()) as r:
                raw = json.loads(r.read())
            data = [{"id": str(s["id"]), "name": s.get("name"), "lat": float(s["lat"]), "lng": float(s["lng"])}
                    for s in raw.get("stations", []) if s.get("type") == "R" and s.get("lat") and s.get("lng")]
            if data:
                _cache_json(TIDEPRED_STATIONS_CACHE, data)
            t = now
        except (OSError, ValueError, KeyError, TypeError, http.client.HTTPException):
            data = None
    with _tidepred_lock:
        if data:
            _tidepred.update(t=t, list=data)
        else:
            _tidepred["failed"] = now
        return _tidepred["list"]


def _stofs_gauge(name, lat, lon):
    """The NOAA gauge the STOFS point `name` at (lat, lon) stands at: the harmonic station whose id begins with the name,
    within stofs.MATCH_KM of the point, nearest first - {id, name, lat, lng} or None."""
    best = None
    for s in _tidepred_stations() or []:
        if not s["id"].startswith(str(name)):
            continue
        d = stofs.km(lat, lon, s["lat"], s["lng"])
        if d <= stofs.MATCH_KM and (best is None or d < best[0]):
            best = (d, s)
    return best[1] if best else None


def _stofs_surge(sid, datum, lat, lon, pred, t0, now=None):
    """Station `sid`'s surge, its own or borrowed (stofs.surge_borrowed), with the console's own NOAA readers; a borrowed
    gauge's predictions are read for t0's days, as the station's were."""
    return STOFS.surge_borrowed(sid, datum, lat, lon, pred, _stofs_obs, _stofs_datums, _stofs_gauge,
                                lambda gid, dt: _station_predictions(gid, dt, t0), now)


def _stofs_obs(sid, datum, t0, t1):
    """A gauge's observed levels over [t0, t1]: [(epoch, m)], [] when it has none (it is down)."""
    fmt = lambda e: time.strftime("%Y%m%d %H:%M", time.gmtime(e))
    r = _coops_series(sid, datum, "water_level", fmt(t0), fmt(t1), timeout=8.0)
    if not r.get("ok"):
        return []
    return [(e, p["v"]) for p in r["series"] for e in [_coops_epoch(p.get("t"))] if e is not None]


def _stofs_datums(sid):
    """NOAA's datums at a station, {name: m} on its own station datum, or None."""
    req = urllib.request.Request(COOPS_DATUMS_URL % urllib.parse.quote(str(sid)), headers={"User-Agent": "ASV-Console/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=8.0, context=_enc_ssl()) as r:
            d = json.loads(r.read())
    except (OSError, ValueError, http.client.HTTPException):
        return None
    out = {}
    for x in (d.get("datums") if isinstance(d, dict) else None) or []:
        try:
            out[str(x["name"])] = float(x["value"])
        except (KeyError, TypeError, ValueError):
            pass
    return out or None


def _stofs_lowered(got, need, t0):
    """{station key: its predictions lowered by STOFS} and what was asked ({cycle, age_h, used, borrowed, notes}), or
    ({}, None) when no STOFS cycle is held for any of these stations - the answer before STOFS, unchanged. `borrowed`:
    {station: the gauge whose STOFS surge it took}."""
    tidal = [k for k, ser in got.items() if ser and not k[2]]
    tidal = [k for k in tidal if STOFS.held(need[k]["lat"], need[k]["lng"])[0] is not None]
    if not tidal:
        return {}, None
    ex = ThreadPoolExecutor(max_workers=min(6, len(tidal)))
    futs = {ex.submit(_stofs_surge, k[0], k[1], need[k]["lat"], need[k]["lng"], got[k], t0): k for k in tidal}
    done, _late = futures_wait(futs, timeout=STOFS_ALONG_DEADLINE_S)
    ex.shutdown(wait=False, cancel_futures=True)
    lowered, notes, borrowed, info = {}, {}, {}, None
    for f, k in futs.items():
        if f not in done:
            notes[k[0]] = "not answered within %g s" % STOFS_ALONG_DEADLINE_S
            continue
        try:
            sg, meta = f.result()
        except Exception as e:                      # noqa: BLE001 - that station plans on its prediction
            notes[k[0]] = "%s: %s" % (type(e).__name__, e)
            continue
        if sg is None:
            notes[k[0]] = meta
            continue
        lowered[k] = stofs.lower_by_surge(got[k], sg)
        if meta.get("from_id"):
            borrowed[k[0]] = meta["from_id"]
        info = meta
    return lowered, {"cycle": info and info["cycle"], "age_h": info and info["age_h"],
                     "used": sorted(k[0] for k in lowered), "borrowed": borrowed, "notes": notes}


def surge_outlook(res, now=None, pos=None):
    """The card's surge (item 2): STOFS's level minus the prediction over the next STOFS_OUTLOOK_S at the tide station
    nearest her that STOFS forecasts - {ok, low_m, low_t, high_m, high_t, station, name, km, cycle, age_h, how, fit_m} or
    {ok: False, note}. Her own stations (`pos`: the pool a passage's water is blended from at her position), nearest
    first; without `pos`, the water level's own station. STOFS stands at a gauge, and the nearest may have none: at New
    Castle the level's station is Seavey Island (Fort Point is not on the water-level list) and STOFS's point is at Fort
    Point - so Seavey Island BORROWS Fort Point's surge (_stofs_surge; from_id / from_name / from_km say so, and `km` is
    her distance from the gauge the surge is at). Reads only what is held: with no STOFS cycle held it asks nothing of
    NOAA."""
    now = time.time() if now is None else now
    if not (res or {}).get("ok") or not res.get("station"):
        return {"ok": False, "note": "no tide station"}
    sts = _load_water_stations() or []
    if pos:
        _n, datum, _l, cands = _water_pool(sts, pos[0], pos[1]) if sts else (None, None, None, [])
        cands = [(s, datum) for s in cands]
    else:
        st0 = next((s for s in sts if s["id"] == res["station"]), None)
        cands = [(st0, res.get("datum"))] if st0 else []
    if not cands:
        return {"ok": False, "note": "station not in the list"}
    if cands[0][0]["gl"]:
        return {"ok": False, "note": "no tide to forecast a surge on"}
    h, why = STOFS.held(cands[0][0]["lat"], cands[0][0]["lng"], now)
    if h is None:
        return {"ok": False, "note": why}
    notes = []
    for st, datum in cands:
        sid = st["id"]
        pred = _station_predictions(sid, datum, now)
        if not pred:
            notes.append("no predictions at %s" % sid)
            continue
        sg, meta = _stofs_surge(sid, datum, st["lat"], st["lng"], pred, now, now)
        if sg is None:
            notes.append(str(meta))
            continue
        ahead = [(t, m) for t, m in sg if now <= t <= now + STOFS_OUTLOOK_S]
        if not ahead:
            notes.append("the STOFS forecast does not reach the next hours at %s" % sid)
            continue
        lo, hi = min(ahead, key=lambda x: x[1]), max(ahead, key=lambda x: x[1])
        at = (meta.pop("from_lat", None), meta.pop("from_lng", None))
        at = at if at[0] is not None else (st["lat"], st["lng"])      # km: to the gauge the surge is AT (borrowed or own)
        return dict(meta, ok=True, low_m=round(lo[1], 2), low_t=lo[0], high_m=round(hi[1], 2), high_t=hi[0],
                    station=sid, name=st.get("name"),
                    km=round(_haversine_km(pos[0], pos[1], at[0], at[1]), 1) if pos else None)
    return {"ok": False, "note": "; ".join(notes) or "no surge forecast"}


def _water_gather(points, t0, timeout=15.0):
    """THE STATIONS ALONG `points` AND WHAT THEY GIVE (fetch_water_along's and fetch_water_series' one read, 2026-11-19):
    (pools, got, lowered, sinfo) - each point's pool [(lat, lon, datum, [(station, km)])], each station's levels
    {(id, datum, gl): [(epoch, m)] or None} read once for every point it serves, those STOFS lowered and what STOFS was
    asked (_stofs_lowered) - or None with no station list."""
    sts = _load_water_stations()
    if not sts:
        return None
    pools, need = [], {}
    for lat, lon in points:
        _n, datum, _l, cand = _water_pool(sts, lat, lon)
        pools.append((lat, lon, datum, [(s, _haversine_km(lat, lon, s["lat"], s["lng"])) for s in cand]))
        for s in cand:
            need[(s["id"], datum, bool(s["gl"]))] = s

    def _job(k):
        sid, datum, gl = k
        if gl:                                # no tide to predict: the level now stands for the window
            r = _coops_get(sid, datum, "water_level", timeout=timeout)
            return k, ([(t0, r["offset_m"])] if r.get("ok") else None)
        return k, _station_predictions(sid, datum, t0, timeout=timeout)

    got = {}
    if need:
        with ThreadPoolExecutor(max_workers=min(6, len(need))) as ex:
            for k, ser in ex.map(_job, list(need)):
                got[k] = ser
    lowered, sinfo = _stofs_lowered(got, need, t0)    # ({}, None) with no STOFS cycle held: the answer as before
    return pools, got, lowered, sinfo


def _water_use(cand, datum, got):
    """A point's stations that gave levels, nearest first - [(station, km, levels)] - and their keys."""
    use = [(s, km, got.get((s["id"], datum, bool(s["gl"])))) for s, km in cand]
    use = [(s, km, ser) for s, km, ser in use if ser]
    return use, [(s["id"], datum, bool(s["gl"])) for s, _k, _v in use]


def _water_slots(use, t0, t1, gl):
    """The window's slots - and the one either side of it: a low between two slots is not missed at an edge - with each
    station's levels in them (Great Lakes: the one observed level, at t0)."""
    vals = [{e: v for e, v in ser if t0 - WATER_PRED_SLOT_S <= e <= t1 + WATER_PRED_SLOT_S} for _s, _k, ser in use]
    return vals, ([t0] if gl else sorted(set().union(*[set(v) for v in vals])))


def _water_blend_at(use, vals, e, gl):
    """A point's level at slot `e`: its stations' inverse-distance blend, as fetch_water_level blends hers - or None when
    none has the slot. ONE blend for the lowest water along a line and for the series over a window."""
    num = den = 0.0
    for (_s, km, ser), v in zip(use, vals):
        x = ser[0][1] if gl else v.get(e)
        if x is None:
            continue
        w = 1.0 / max(km, 0.01) ** WATER_IDW_POWER
        num += w * x
        den += w
    return num / den if den > 0 else None


def fetch_water_along(points, t0, t1, timeout=15.0):
    """The lowest water above chart datum at each of `points` [(lat, lon)] between epochs t0 and t1 (a passage's
    section, while she sails it): {ok, low_m, at, t, points: [{lat, lon, km, low_m, t, kind, datum, stations}], note}.
    A point no station gives a level at has low_m None; `km` is its nearest station's distance. Never raises."""
    t1 = max(t0, min(t1, t0 + WATER_WINDOW_MAX_S))
    g = _water_gather(points, t0, timeout)
    if g is None:
        return {"ok": False, "note": "CO-OPS station list unavailable (offline?)", "points": []}
    pools, got, lowered, sinfo = g

    def _low(use, gl):
        vals, slots = _water_slots(use, t0, t1, gl)
        low = None
        for e in slots:
            v = _water_blend_at(use, vals, e, gl)
            if v is not None and (low is None or v < low[0]):
                low = (v, e)
        return low

    out = []
    for lat, lon, datum, cand in pools:
        row = {"lat": lat, "lon": lon, "km": round(cand[0][1], 1), "low_m": None, "t": None, "kind": None,
               "datum": datum, "stations": []}
        use, keys = _water_use(cand, datum, got)
        if use:
            gl = bool(use[0][0]["gl"])
            low = _low(use, gl)
            if low is not None:
                row.update(low_m=round(low[0], 3), t=low[1], kind="observed" if gl else "predicted",
                           km=round(use[0][1], 1), name=use[0][0]["name"], stations=[s["id"] for s, _k, _v in use])
                if not gl and any(k in lowered for k in keys):
                    plan = _low([(s, km, lowered.get(k, ser)) for (s, km, ser), k in zip(use, keys)], gl)
                    if plan is not None and plan[0] < low[0] - 0.0005:     # STOFS set this point's lowest water
                        row.update(low_m=round(plan[0], 3), t=plan[1], src="stofs", tide_low_m=round(low[0], 3))
        out.append(row)
    have = [r for r in out if r["low_m"] is not None]
    if not have:
        return dict({"ok": False, "note": "no station gave a level along it", "points": out}, **({"stofs": sinfo} if sinfo else {}))
    lo = min(have, key=lambda r: r["low_m"])
    return dict({"ok": True, "low_m": lo["low_m"], "at": {"lat": lo["lat"], "lon": lo["lon"]}, "t": lo["t"], "points": out},
                **({"stofs": sinfo} if sinfo else {}))


def fetch_water_series(points, t0, t1, trust_km=None, timeout=15.0):
    """THE WATER OVER A SURVEY'S WINDOW, SLOT BY SLOT (2026-11-19; Andy: "During survey planning, institute a start time
    and duration functionality. Using this feature, examine tide level at start and total change through the duration
    of the survey"). At each 6-minute slot from the one before t0 to the one after t1, the LOWEST of `points`' levels -
    each blended from its own stations and lowered by STOFS's surge where it is held, by _water_blend_at, the blend
    fetch_water_along takes its lows from - so the series' lowest is that read's low over the same window. A point whose
    nearest station that answered is beyond `trust_km` (the page's WATER_REMOTE_KM, beyond which sectionLevel stands
    chart datum in) is left out of the curve and counted in `far`; one no station gives a level at, in `unread`. The
    Great Lakes have no predictions: there the observed level stands for the window, a flat line.
    {ok, t0, t1, series: [[epoch, m]], start: {t, m}, end: {t, m}, low: {t, m}, high: {t, m}, kind, points, counted,
    far, unread, stofs?} - start and end interpolated at t0 and t1 - or {ok: False, note, series: [], ...}. The window is
    clipped to WATER_WINDOW_MAX_S, as the lows are. Never raises."""
    t1 = max(t0, min(t1, t0 + WATER_WINDOW_MAX_S))
    base = {"t0": t0, "t1": t1, "points": len(points), "counted": 0, "far": 0, "unread": 0, "series": []}
    g = _water_gather(points, t0, timeout)
    if g is None:
        return dict(base, ok=False, note="CO-OPS station list unavailable (offline?)")
    pools, got, lowered, sinfo = g
    curves, stofs_used = [], False             # [(gl, {slot: m} or the observed level)]
    for _lat, _lon, datum, cand in pools:
        use, keys = _water_use(cand, datum, got)
        if not use:
            base["unread"] += 1
            continue
        if trust_km is not None and round(use[0][1], 1) > trust_km:
            base["far"] += 1
            continue
        gl = bool(use[0][0]["gl"])
        if not gl and any(k in lowered for k in keys):             # STOFS only ever lowers a prediction
            use = [(s, km, lowered.get(k, ser)) for (s, km, ser), k in zip(use, keys)]
            stofs_used = True
        vals, slots = _water_slots(use, t0, t1, gl)
        if gl:
            v = _water_blend_at(use, vals, t0, gl)
            if v is not None:
                curves.append((True, v))
            continue
        at = {}
        for e in slots:
            v = _water_blend_at(use, vals, e, gl)
            if v is not None:
                at[e] = v
        if at:
            curves.append((False, at))
    base["counted"] = len(curves)
    if not curves:
        why = ("no station within %g km gave a level along it" % trust_km) if base["far"] and trust_km is not None \
            else "no station gave a level along it"
        return dict(base, ok=False, note=why, **({"stofs": sinfo} if stofs_used and sinfo else {}))
    tidal = sorted(set().union(*[set(c) for g_, c in curves if not g_]))
    slots = tidal or [t0, t1]
    series = []
    for e in slots:
        vs = [c if g_ else c.get(e) for g_, c in curves]
        vs = [v for v in vs if v is not None]
        if vs:
            series.append((e, min(vs)))

    def _at(t):
        # the level at t, between the two slots round it (the series' own end slot beyond it)
        if t <= series[0][0]:
            return series[0][1]
        for (ea, va), (eb, vb) in zip(series, series[1:]):
            if ea <= t <= eb:
                return va + (vb - va) * ((t - ea) / (eb - ea) if eb > ea else 0.0)
        return series[-1][1]

    lo, hi = min(series, key=lambda x: x[1]), max(series, key=lambda x: x[1])
    return dict(base, ok=True, series=[[e, round(v, 3)] for e, v in series],
                start={"t": t0, "m": round(_at(t0), 3)}, end={"t": t1, "m": round(_at(t1), 3)},
                low={"t": lo[0], "m": round(lo[1], 3)}, high={"t": hi[0], "m": round(hi[1], 3)},
                kind="observed" if not tidal else "predicted", **({"stofs": sinfo} if stofs_used and sinfo else {}))


def _water_along_query(path, route="/api/water/along"):
    """/api/water/along?pts=LAT,LON;LAT,LON...&t0=EPOCH&t1=EPOCH -> (points, t0, t1); ValueError in words. (`route`:
    the one asked, for its usage line - /api/water/series takes the same query.)"""
    q = urllib.parse.parse_qs(urllib.parse.urlparse(path).query)
    try:
        pts = [tuple(float(v) for v in p.split(",")) for p in q["pts"][0].split(";") if p.strip()]
        t0, t1 = float(q["t0"][0]), float(q["t1"][0])
    except (KeyError, ValueError, IndexError):
        raise ValueError("usage: %s?pts=LAT,LON;LAT,LON...&t0=EPOCH&t1=EPOCH" % route)
    if not 0 < len(pts) <= WATER_ALONG_MAX_PTS:
        raise ValueError("1 to %d points" % WATER_ALONG_MAX_PTS)
    for p in pts:
        if len(p) != 2 or not all(math.isfinite(v) for v in p) or not (-90 <= p[0] <= 90 and -180 <= p[1] <= 180):
            raise ValueError("each point LAT,LON, in range")
    if not (math.isfinite(t0) and math.isfinite(t1) and t1 >= t0):
        raise ValueError("t0 and t1 epochs, t1 not before t0")
    return pts, t0, t1


def _water_series_query(path):
    """/api/water/series?pts=...&t0=EPOCH&t1=EPOCH[&trust_km=KM] -> (points, t0, t1, trust_km or None); ValueError in
    words."""
    pts, t0, t1 = _water_along_query(path, "/api/water/series")
    raw = urllib.parse.parse_qs(urllib.parse.urlparse(path).query).get("trust_km")
    if not raw:
        return pts, t0, t1, None
    try:
        km = float(raw[0])
    except ValueError:
        km = float("nan")
    if not (math.isfinite(km) and km > 0):
        raise ValueError("trust_km must be a positive number of kilometers")
    return pts, t0, t1, km


def _monitor_pass(mon, name, body):
    """One pass of a background monitor's loop - the water level, the weather, the current.

    ⚠ A PASS THAT RAISES NO LONGER ENDS THE MONITOR (review #13, 2026-09-14). None of the three loops
    had a handler: one exception ended the thread and the reading FROZE at whatever it last held, still
    marked ok and carrying no time - and the page went on adding a frozen water level to every charted
    depth. Reproduced before the fix: an http.client.IncompleteRead (a connection cut mid-body) came up
    through fetch_water_level and the level never changed again. Now the failure is kept on the monitor
    as `_error` (its snapshot says `monitor_error`), printed when its text changes, and the last good
    reading is kept - its AGE, not its value, tells the page it has gone stale; the next pass that
    completes clears it."""
    try:
        body()
    except Exception as e:                  # noqa: BLE001 - recorded and survived, never swallowed
        msg = "%s: %s" % (type(e).__name__, e)
        with mon._lock:
            changed, mon._error = msg != mon._error, msg
        if changed:
            try:
                print("[%s] an update failed, and the monitor carries on: %s" % (name, msg),
                      file=sys.stderr, flush=True)
            except Exception:               # noqa: BLE001 - a console window that has gone
                pass
        return
    with mon._lock:
        mon._error = None


def _coops_epoch(t):
    """CO-OPS' GMT "YYYY-MM-DD HH:MM" -> epoch seconds, or None when it cannot be read."""
    try:
        return calendar.timegm(time.strptime(str(t), "%Y-%m-%d %H:%M"))
    except (TypeError, ValueError):
        return None


def _age_s(at, now=None):
    """Whole seconds since `at` (epoch), never negative (a prediction's slot can lie just ahead), or None."""
    if at is None:
        return None
    return max(0, int((time.time() if now is None else now) - at))


class WaterLevel:
    """Background link to the nearest CO-OPS stations (inverse-distance interpolated).
    On each vessel fix it learns the position; it refetches on start-up, every 6 min
    (CO-OPS' update cadence), on a >3 km move, or on demand. A manual override can
    stand in when offline. `snapshot()` rides Engine.state() as `water`, so the
    browser always has the current offset to apply to charted depths."""

    POLL_S = 360.0
    WAITING = {"ok": False, "note": "waiting for a GPS fix", "source": "none"}
    _gen = 0        # forget_position's count: a read begun before the last one is not kept (a class default, as the
                    # weather's, for a subclass a suite builds)

    def __init__(self):
        self._lock = threading.Lock()
        self._pos = None
        self._pos_real = False        # the position held was reported by a real boat (update_position's `real`)
        self._manual = None
        self._manual_by = None        # the tab whose request last set or cleared the manual level (set_manual's `by`)
        self._last = dict(self.WAITING)
        self._fetched_at = None       # when _last was fetched (epoch)
        self._error = None            # the last pass's failure, if it raised - see _monitor_pass
        self._tide_cache = None       # (epoch, result) for the tide-chart series
        self._surge = {"ok": False, "note": "waiting for a tide station"}   # surge_outlook - the card's SURGE row
        self._force = threading.Event()
        self._stop = threading.Event()
        threading.Thread(target=self._loop, daemon=True).start()

    def update_position(self, lat, lon, real=False):
        """Her fix. `real`: reported by a real boat (Engine._run, any link but the simulator's) - a position no change
        of base can move, which forget_position(keep_real=True) keeps (the 2026-12-06 follow-ups)."""
        with self._lock:
            old = self._pos
            self._pos = (lat, lon)
            self._pos_real = bool(real)
        if old is None or _haversine_km(old[0], old[1], lat, lon) > 3.0:
            self._force.set()

    def set_manual(self, offset, by=None):
        """The operator's level, or None to clear it. `by`: the tab that asked (the first 8 characters of its
        X-ASV-Client), named in every snapshot as `manual_by` - so a tab can tell its own change from another tab's on
        the frame that carries it, whatever else it has in flight (the 2026-12-06 follow-ups)."""
        # (a finite number or nothing - the 2026-10-16 review, finding 10: json.loads reads `Infinity`, float() keeps it)
        if offset is not None and not math.isfinite(float(offset)):
            raise ValueError("manual water level must be a finite number of meters")
        with self._lock:
            self._manual = None if offset is None else float(offset)
            self._manual_by = by

    def clear_manual(self, by=None):
        """Drop the manual override and return the number it held (meters) - None when there was none. For a caller
        that has to SAY what it dropped: a port change (/api/ports, 2026-12-06). `by` as set_manual's, named only when
        there was a level to clear."""
        with self._lock:
            was, self._manual = self._manual, None
            if was is not None:
                self._manual_by = by
        return was

    def refresh_now(self):
        self._force.set()

    def forget_position(self, keep_real=False):
        """FORGET WHERE SHE WAS, AND WHAT WAS READ THERE (the review of b664da5): for a change of base with no boat
        reporting her position. The position held is the last fix fed - the old base's, with no link up - and the level
        read there went on standing as "the nearest station's" in /api/ports' reply and on every tab, at a base it was
        never read for. Back to a console with no fix: nothing read, no surge, no tide chart, no failure, until a fix
        lands (update_position, which reads at once). A read begun before this is not kept when it lands - neither its
        level, its surge, its failure nor a tide chart (`_gen`). tests/reading_age.py 13l-13l3, tests/run_link_control.py
        22h and 22i (a switch to the port already in force forgets nothing).
        ⚠ keep_real: NOT A POSITION A REAL BOAT REPORTED (the 2026-12-06 follow-ups). Her water is where she is, whatever
        the base, and on a real link that was up a port change forgot it too: chart datum was said until her next fix's
        read landed. Kept, and so is what was read there. Only a simulator's position goes - the old base's, wherever
        the change sends the simulator next. Returns whether it forgot. tests/reading_age.py 13m, 13n."""
        with self._lock:
            if keep_real and self._pos_real:
                return False
            self._gen += 1
            self._pos = None
            self._pos_real = False
            self._last = dict(self.WAITING)
            self._fetched_at = None
            self._error = None
            self._tide_cache = None
            self._surge = {"ok": False, "note": "waiting for a tide station"}
        return True

    def _stale(self, gen):
        """True when `gen` is not the generation in force: the read was begun before forget_position. (None is a
        caller that took no generation - tests/stofs.py's one-argument _surge_pass - and is never stale.)"""
        with self._lock:
            return gen is not None and gen != self._gen

    def snapshot(self):
        with self._lock:
            base = dict(self._last)
            m, by = self._manual, self._manual_by
            fetched, err = self._fetched_at, self._error
            base["surge"] = dict(self._surge)
        if m is not None:
            base = dict(base, ok=True, offset_m=round(m, 3), source="manual",
                        note="manual override (%.2f m)" % m)
            base["age_s"] = None          # the operator's own number has no age
        else:
            base["source"] = "station" if base.get("ok") else "none"
            # HOW OLD THE LEVEL IS, from the station's OWN observation time - not from when the console
            # fetched it, which is minutes later (review #13). The page stops applying it past
            # WATER_STALE_S. A reading whose time cannot be read is aged from its fetch.
            base["age_s"] = (_age_s(_coops_epoch(base.get("t")) or fetched) if base.get("ok") else None)
        # the station's own time as an EPOCH: CO-OPS' "YYYY-MM-DD HH:MM" is GMT, which a browser's Date reads as local
        base["obs_t"] = _coops_epoch(base.get("t")) if base.get("t") else None
        base["fetched_at"] = fetched
        base["monitor_error"] = err
        base["manual_by"] = by            # the tab that last set or cleared the manual level (set_manual), or None
        # THE STATION'S OWN PAGE, BUILT HERE AND NOWHERE ELSE. The console page opens and
        # re-points the tide window, and it must not carry a second copy of this URL
        # template - two spellings of the same address is how the window ends up on a page
        # the console is not attributing its correction to. Absent when there is no
        # station, so "no page" and "a page for nothing" are not the same value.
        base["page"] = tide_station_url(base.get("station"))
        return base

    def tide_series(self, force=False):
        """Tide-chart series (past observed + future predicted) for the vessel's
        nearest station. Cached ~5 min (CO-OPS' cadence) unless `force`."""
        with self._lock:
            pos, gen = self._pos, self._gen
            cached = self._tide_cache
        if not pos:
            return {"ok": False, "note": "waiting for a GPS fix"}
        now = time.time()
        if cached and not force and now - cached[0] < 300:
            return cached[1]
        res = fetch_tide_series(pos[0], pos[1])
        with self._lock:
            if gen == self._gen:          # a place forgotten while it was read (forget_position): not cached
                self._tide_cache = (now, res)
        return res

    def _loop(self):
        while not self._stop.is_set():
            with self._lock:
                pos, gen = self._pos, self._gen
            if pos:
                _monitor_pass(self, "water", lambda: self._fetch(pos, gen))
                self._surge_pass(pos, gen)
            # Cleared only when the wait says it was SET: clearing after a wait that timed out swallowed a
            # refresh, or a 3 km move, that landed between the two calls - until the next poll (review #13).
            if self._force.wait(self.POLL_S):
                self._force.clear()

    def _fetch(self, pos, gen=None):
        try:
            res = fetch_water_level(pos[0], pos[1])
        except Exception:                           # noqa: BLE001 - re-raised for _monitor_pass, unless forgotten
            if self._stale(gen):
                return                              # a place forgotten: its failure is not said either
            raise
        with self._lock:
            if gen is not None and gen != self._gen:
                return                              # a place forgotten (forget_position): not kept
            self._last = res
            self._fetched_at = time.time()

    def _surge_pass(self, pos, gen=None):
        """The card's surge outlook (surge_outlook), with failures of its own: a STOFS answer that cannot be had must
        never mark the LEVEL as failed (_monitor_pass's `_error` is the level's). Asks the STOFS thread for her domain at
        sea - never on a Great Lake, where STOFS has no gauge. Never raises."""
        with self._lock:
            res = dict(self._last)
        try:
            if res.get("ok") and not res.get("lake"):
                STOFS.wants(pos[0], pos[1])
            out = surge_outlook(res, pos=pos)
        except Exception as e:                      # noqa: BLE001 - said on the card, the level untouched
            out = {"ok": False, "note": "the surge outlook failed: %s: %s" % (type(e).__name__, e)}
        with self._lock:
            if gen is not None and gen != self._gen:
                return                              # a place forgotten (forget_position): not kept
            self._surge = out


WATER = WaterLevel()
STOFS.on_new = WATER.refresh_now          # a new STOFS cycle held: the card's surge is worked out again at once


# --------------------------------------------------------------------------- #
#  Environmental simulator (SIM ONLY): real wind + sea state -> forces on the ASV
# --------------------------------------------------------------------------- #
# On the first GPS fix the console locates the nearest NOAA NDBC buoys, IDW-
# interpolates their wind + sea-state observations to the vessel, and SimVcu.tick
# turns those into a wind force (on the boat's projected windage silhouette) and a
# wave drift + oscillatory yaw. The net is a steady set (crab) plus a slight weave
# the line-follower must continually steer out - i.e. a realistic "the boat never
# tracks perfectly" feel. RealVcu is untouched: a real boat feels the real weather.
NDBC_STATIONS_CACHE = os.path.join(CHART_DIR, "ndbc_stations.json")
NDBC_STATIONS_URL = "https://www.ndbc.noaa.gov/activestations.xml"
# The operator-facing NDBC page for ONE buoy - the FOURTH browser window, the weather
# twin of COOPS_PAGE_URL. Same rule: the id is derived from the vessel fix, and the page
# shows the PRIMARY buoy while the forcing may be an IDW blend of ENV_K of them.
NDBC_PAGE_URL = "https://www.ndbc.noaa.gov/station_page.php?station=%s"


def ndbc_station_url(station_id):
    """NDBC station page for a buoy id, or None when there is no id. The twin of
    tide_station_url - see it for why no id is ever hardcoded."""
    sid = str(station_id or "").strip()
    return NDBC_PAGE_URL % sid if sid else None
NDBC_OBS_URL = "https://www.ndbc.noaa.gov/data/realtime2/%s.txt"
ENV_K = 3                      # IDW: blend up to this many nearest stations
ENV_STALE_S = 2 * 3600         # a buoy report older than this is left out while a fresher one is in reach
ENV_MAX_KM = 120.0             # ignore buoys farther than this
ENV_IDW_POWER = 2.0
_ENV_UA = {"User-Agent": "asv-console/1.0 (+sim environmental data)"}

# --- physics constants (moderate, capped - the boat still holds the line in
#     normal conditions and only struggles in genuinely rough seas) ---------- #
RHO_AIR = 1.225                # kg/m^3
RHO_WATER = 1000.0             # kg/m^3 - the FALLBACK since 2026-10-09: the sim reads DENSITY.rho(), the water's
                               # own density at her position; this only until a reading exists
G_ACCEL = 9.81
# Above-water windage silhouette + hull drag come from the active vessel's `hull`
# block (loa/beam/above_water_h/draft/wind_cd/hull_cd); BOAT_*, WIND_A_*, HULL_A_LAT
# and the Cd's are published by apply_vessel() (recomputed on a vessel switch too).
# See vessels/<id>.json.
WAVE_DRIFT_CD = 0.03          # mean wave-drift coeff (small boat, mostly wave-transparent;
                              # kept small so the gusty WIND drives the wandering, not waves)
COAST_END_KN = 1.0            # a coast hands back to powered control here - see the speed
                              # block in SimVcu.tick. Quadratic drag never reaches zero, so
                              # a coast without a speed floor never ends.
SPENT_SET_TAU_S = 5.0         # the cap after a spent coast reads the set low-passed over this long, never tick by
                              # tick (SimVcu.tick: a speed that follows the set a tick late makes her bow hunt)
SPEED_RAMP_KN_S = 1.5         # the engine's ramp on a speed change (turns.js SPEED_RAMP_KN_S)
SLOW_IDLE_MARGIN_KN = 0.25    # coast.js SLOW_IDLE_MARGIN_MS: in gear she cannot be cut below idle + this
SLOW_LAG_RAMP_KN = 0.5        # coast.js SLOW_LAG_RAMP_MS: the dead time is whole from this far over the target


def speed_step_kn(v_kn, want_kn, dt, lag_left=None, law=None):
    """ONE TICK OF THE THROTTLE: -> (speed kn, dead time left in the cut, or None).

    ⚠ THE SAME STEP AS coast.js `speedStep`, which the page's corner walk (turns.js flownTrack) takes,
    and the same law as coast.js `slowRun`, which the AIS reach takes. Three places, one law: if this
    sheds speed faster than the walk, the walk certifies corners she rounds wider than it says; if
    slower, the sim rehearses a boat the plan was not made for.

    A CUT IN GEAR (Andy, 2026-10-03, measured from the DriX's own logs: 20 of 20 commanded cuts kept the
    clutch in): when `law` is set and the target is below the speed but at or above idle +
    SLOW_IDLE_MARGIN_KN, she holds her speed for a dead time - `lag`, ramped in over the
    SLOW_LAG_RAMP_KN above the target, fixed when the cut begins and NOT restarted while it lasts -
    then the way comes off against the idle prop's thrust, dv/dt = -(v^2 - U^2)/Lg, stepped by its
    exact solution v = U / tanh(atanh(U/v0) + U t/Lg) so the answer does not depend on the tick. The
    governor catches her at the target.

    EVERYTHING ELSE IS THE ENGINE'S RAMP, as it was: a speed-up, a hull with no law, and a cut below
    idle + margin - a STOP, which she cannot make in gear and which was never measured (the neutral
    coast is a different maneuver, and the drift-in has its own branch in tick).

    ⚠ A CUT THAT FOLLOWS A STOP STARTS WITH NO DEAD TIME: coming down on the ramp the throttle is
    already off, so the dead time left is 0, not None, and a target that then rises to LOW while she is
    still above it (the station-keep's re-approach, half way through her stop) carries on from there.
    Only holding or gaining speed, or being caught at the target, ends a cut. Without it, in the first
    cut of this step, the farthest she overshot a hold point grew from 12.4 to 15.7 m arriving at 7 kn
    and from 24.5 to 33.1 m at 14 (calm water).

    ⚠ THE FLOOR IS TESTED IN THE PAGE'S OWN ARITHMETIC (m/s, the margin times 0.514444): tested in
    knots after a round trip it fell the other way from coast.js at an exact tie (LOW = idle + 0.25 kn)
    for 58 of 399 idle speeds - the sim in gear and the walk on the ramp, or the reverse (review)."""
    if law:
        if want_kn * 0.514444 >= law["U"] + SLOW_IDLE_MARGIN_KN * 0.514444 and v_kn > want_kn:
            if lag_left is None:                         # the cut begins: its dead time is fixed now
                lag_left = law["lag"] * min(1.0, (v_kn - want_kn) / SLOW_LAG_RAMP_KN)
            used = min(dt, lag_left)
            lag_left -= used
            rest = dt - used
            if rest > 0:
                u, v = law["U"], v_kn * 0.514444
                v_kn = u / math.tanh(math.atanh(u / v) + u * rest / law["Lg"]) / 0.514444
            if v_kn <= want_kn:
                return want_kn, None                     # caught at the target: the cut is over
            return v_kn, lag_left
    return (v_kn + clamp(want_kn - v_kn, -SPEED_RAMP_KN_S * dt, SPEED_RAMP_KN_S * dt),
            0.0 if want_kn < v_kn else None)             # coming down on the ramp: the throttle is off
LEEWAY_CAP_MS = 0.9           # cap the set (~1.75 kn) - only bites in extreme conditions,
                              # so normal gusts still modulate the set (-> the wander)
WAVE_YAW_DEG = 3.0            # peak oscillatory yaw (deg/s) per m Hs, beam seas
WIND_YAW_DEG = 1.2            # steady weathervane yaw (deg/s) at full beam wind load
GUST_SPEED_AMP = 0.22        # gust factor amplitude (fraction of mean wind) - the FALLBACK since 2026-10-09: used only
                             # when no buoy in the blend reports a gust and the operator has set none
GUST_VEER_DEG = 12.0         # slow wind-direction veer amplitude (deg) - still the sim's own: no buoy reports it
GUST_SHAPE_PEAK = 1.5        # the gust shape's own peak, sin(a) + 0.5 sin(b): amplitude = (gust factor - 1) / this
GUST_MIN_WSPD_MS = 1.0       # a buoy's GST / WSPD says nothing below this mean: near calm a puff is "factor 4"
GUST_FACTOR_MAX = 3.0        # a buoy's GST / WSPD above this (or below 1) is a bad row, not a gust
GUST_SIM_FACTOR_MAX = 2.0    # the symmetric shape's lull reaches calm at 2x: the sim's peak stops there


# --------------------------------------------------------------------------- #
#  A speed ordered OVER THE GROUND, held by the shaft RPM (2026-11-29)
# --------------------------------------------------------------------------- #
# Andy: "The commanded speeds of ASV vessels are a simple simulation of their speed through water. For DriX in both
# configurations a shaft RPM is ordered to match a speed through water that compensates for environmental forcing of
# wind/wave/currents ... Generate an interface that allows the user to select speed over ground and allows the SRPM to
# change in order to achieve the ordered speed. This also works with BEN, but not the [small-class boat]."
#
# THE CHAIN IS THE FUEL PLANNER'S (its engine: required SOG -> the speed through the water that makes it -> the RPM):
# the hull must make through the water the ground velocity LESS the water's own - here the whole of what the simulator
# sets her by, the stream and the wind and wave leeway together (SimVcu._drift_en) - and the shaft RPM is that speed
# read off the hull's own curve (propulsion.shaft). THE CLOCK FOLLOWS THE ORDER AND THE FUEL FOLLOWS THE RPM: a leg
# takes its length over the speed ordered, and burns at the speed through the water it took to hold it.
#
# MEASURED, the DriX's own logs (vessels/drix08.json, propulsion.shaft.source): regulated at 6 kn she held 6.0 kn
# over the ground on every heading while the RPM ran 1500 to 1830; at a fixed 1650 rpm her speed over the ground ran
# 5.7 kn down a line and 6.8 kn back.
#
# ⚠ WHAT IT CANNOT HOLD, IT SAYS (the `state`): "top" - the stream on her nose wants more than her top speed, so she
# runs at the top and makes LESS than the order; "floor" - the stream astern wants less than the slowest she is run
# (her LOW - sog_floor_kn), so she runs at that and makes MORE. Neither is hidden as a held speed.
#
# ⚠⚠ THREE THINGS THE REVIEW OF THE FIRST CUT FOUND (2026-11-29, before it was merged), each measured on the simulator:
#   * THE SPEED IS ASKED OF THE COURSE, NOT OF THE HEADING. Asked of the heading she had, the speed depended on the
#     crab and the crab (asin of the cross set over the speed, one tick late) on the speed: a loop whose gain is
#     -tan^2(crab). From a 45 degree crab on it never settled - BEN told 2 kn in 2 kn across her swung her bow 6
#     degrees on every tick for as long as she ran, her RPM sawing through 180. The course she is steered down and
#     the drift know nothing of her heading, so there is no loop: sog_hold_kn takes the COURSE.
#   * SHE IS NEVER RUN SLOWER THAN HER LOW. The floor was her idle in gear where a slow-down had been measured and
#     NOTHING where it had not, and BEN - told 2 kn with 2 kn astern - was taken to no way on at all, beam-on to her
#     track, the frame saying "holding". It was also below the guard's own slow-down on the DriX (the EM712: 3.30 kn
#     against her 4 kn low), so with the stream astern "slowing" her to low SPED HER UP - 4.0 kn over the ground to
#     4.7 - and five of the page's commands send low with no such test. At her low and no slower, a slow-down to low
#     can never be faster than the order it replaces.
#   * A FRAME SAYS "sog" ONLY WHILE THE ORDER SETS THE THROTTLE: under the spent-coast cap it said the order was held
#     for two minutes at a walking pace, and the page's guard, taking her word, walked her at the order.
SOG_CRAB_MAX_SIN = 0.9         # the line-follower's crab stops here (tick: clamp(d_cross / v_thru, -0.9, 0.9)) - 64 degrees


def shaft_rpm_for(kn, shaft=None):
    """The shaft RPM for `kn` through the water on the hull's own curve - propulsion.shaft's [rpm, kn] points joined by
    straight lines, the first stretch carried on down to her idle - never under her idle RPM nor over her last
    point's; None on a hull with no shaft."""
    sh = SHAFT if shaft is None else shaft
    if not sh:
        return None
    pts, idle = sh["pts"], sh["rpm_idle"]
    if not (isinstance(kn, (int, float)) and math.isfinite(kn)) or kn <= 0:
        return idle
    if kn >= pts[-1][1]:
        return pts[-1][0]
    seg = (pts[0], pts[1])
    for a, b in zip(pts, pts[1:]):                       # the stretch `kn` falls on - the first, for one below them all
        seg = (a, b)
        if kn <= b[1]:
            break
    (r0, k0), (r1, k1) = seg
    return max(idle, r0 + (kn - k0) * (r1 - r0) / (k1 - k0))


def sog_floor_kn():
    """The slowest she is run through the water while a speed over the ground is held: her LOW - the slowest speed her
    file gives her, where the whole knots begin, and the guard's own slow-down. No slower, so that she keeps the way
    she steers by (BEN's jet steers by its thrust; a DriX in gear makes about this at idle) and so that a slow-down
    to low is never FASTER through the water than the order it replaces (see the note above)."""
    return SPEED_KN["low"]


def sog_hold_kn(order_kn, course_deg, drift_e, drift_n, floor_kn, top_kn):
    """THE SPEED THROUGH THE WATER THAT MAKES `order_kn` OVER THE GROUND DOWN `course_deg` -> (kn, state).

    The Fuel planner's triangle: what she makes through the water is the ground velocity wanted less the water's own
    (m/s east and north: the stream and the leeway together),
        s = |order along the course - drift| = hypot(order - a, x),   a the drift along the course (+ with her),
                                                                       x the drift across it,
    and the bow that goes with it is the line-follower's own crab (sin = x / s). ⚠ THE COURSE SHE IS STEERED DOWN,
    NEVER THE HEADING SHE HAS: see the note above - asked of the heading, the speed and the crab chase each other.

    Held to what her file gives her. `top_kn`: she runs at her top and makes LESS than the order ("top").
    The least she is run - `floor_kn`, or what keeps the follower's crab inside its stop (x / SOG_CRAB_MAX_SIN: any
    slower and the set across her carries her off the line) - and she makes MORE than the order ("floor"); that is
    also the answer when the drift down her course is the order or more (order - a <= 0), which no speed with her bow
    forward of the beam can take off. Otherwise "holding"."""
    cb = math.radians(course_deg)
    along = (drift_e * math.sin(cb) + drift_n * math.cos(cb)) / 0.514444
    cross = (drift_e * math.cos(cb) - drift_n * math.sin(cb)) / 0.514444
    fwd = order_kn - along                               # what she must make through the water down the course
    need = math.hypot(fwd, cross) if fwd > 0 else 0.0
    least = max(floor_kn, abs(cross) / SOG_CRAB_MAX_SIN)
    if need > top_kn:
        return top_kn, "top"
    if need < least:
        return min(least, top_kn), "floor"
    return need, "holding"


def gust_multiplier(t, gust_factor=None):
    """The wind's gust multiplier at sim time t (s), applied to the blended mean wind each tick.

    ITS SIZE IS THE BUOYS' (Andy, 2026-10-09: "Wind gusts are made up by the simulator; the buoys' gust readings
    are never used. Correct this"). The peak, 1 + amplitude x GUST_SHAPE_PEAK, is the measured gust factor - GST over
    WSPD, blended (fetch_environment) - so the simulated gusts top out at the gust the buoys reported, up to twice
    the mean (GUST_SIM_FACTOR_MAX: past that the symmetric lull would go below calm). With no gust measured, the
    default GUST_SPEED_AMP (a peak of 1.33x). Its TIMING is still the sim's own, as is the veer: a buoy reports the
    peak gust of its averaging period, not when the gusts came or how the direction swung."""
    if gust_factor is None:
        amp = GUST_SPEED_AMP
    else:
        amp = (min(max(gust_factor, 1.0), GUST_SIM_FACTOR_MAX) - 1.0) / GUST_SHAPE_PEAK
    return 1.0 + amp * (math.sin(t / 17.0) + 0.5 * math.sin(t / 6.3 + 1.7))


def _env_http_get(url, timeout=15.0):
    req = urllib.request.Request(url, headers=_ENV_UA)
    with urllib.request.urlopen(req, timeout=timeout, context=_enc_ssl()) as r:
        return r.read().decode("utf-8", "replace")


def _load_ndbc_stations(timeout=30.0):
    """Active NDBC station list (id/lat/lon), cached weekly to charts/."""
    try:
        with open(NDBC_STATIONS_CACHE, "r", encoding="utf-8") as f:
            data = json.load(f)
        if data and time.time() - data.get("_ts", 0) < 7 * 86400:
            return data.get("stations", [])
    except (OSError, ValueError):
        pass
    try:
        xml = _env_http_get(NDBC_STATIONS_URL, timeout)
    except Exception:
        return []
    stations = []
    for tag in re.findall(r"<station\b[^>]*>", xml):
        sid = re.search(r'id="([^"]+)"', tag)
        la = re.search(r'lat="([-0-9.]+)"', tag)
        lo = re.search(r'lon="([-0-9.]+)"', tag)
        if sid and la and lo:
            # NDBC lists coastal/C-MAN ids in lowercase (lwsd1, cman4), but the
            # realtime2 data files are served under UPPERCASE ids - normalize here so
            # the id is canonical for the data URL, the display, and the cache.
            stations.append({"id": sid.group(1).upper(), "lat": float(la.group(1)),
                             "lon": float(lo.group(1))})
    if stations:
        _cache_json(NDBC_STATIONS_CACHE, {"_ts": time.time(), "stations": stations})
    return stations


def _fetch_ndbc_obs(station_id, timeout=15.0):
    """Latest realtime2 row -> {field: float|None}. 'MM' (missing) -> None."""
    try:
        # realtime2 filenames are UPPERCASE; upper() here too so a stale lowercase
        # cache (written before id normalization) still resolves instead of 404ing.
        txt = _env_http_get(NDBC_OBS_URL % station_id.upper(), timeout)
    except Exception:
        return None
    rows = [ln for ln in txt.splitlines() if ln.strip()]
    if len(rows) < 3 or not rows[0].startswith("#"):
        return None
    hdr = rows[0].lstrip("#").split()
    vals = rows[2].split()                      # rows[1] is the units line
    rec = {}
    for k, v in zip(hdr, vals):
        if v == "MM":
            rec[k] = None
        else:
            try:
                rec[k] = float(v)
            except ValueError:
                rec[k] = None
    return rec


# The NDBC realtime2 columns a buoy's own row carries into the session record (fetch_environment's `buoys`): wind,
# gust, sea, pressure, air and water temperature, dew point, visibility. A column the row lacks is left out.
NDBC_ROW_KEYS = ("WDIR", "WSPD", "GST", "WVHT", "DPD", "APD", "MWD", "PRES", "ATMP", "WTMP", "DEWP", "VIS")


def _ndbc_epoch(rec):
    """An NDBC realtime2 row's own time (#YY MM DD hh mm, UTC) -> epoch seconds, or None."""
    try:
        return calendar.timegm((int(rec["YY"]), int(rec["MM"]), int(rec["DD"]),
                                int(rec["hh"]), int(rec["mm"]), 0))
    except (KeyError, TypeError, ValueError):
        return None


def _idw_weights(items):
    """items: [(dist_km, value...)] -> list of inverse-distance weights (sum 1)."""
    ws = [1.0 / max(0.25, d) ** ENV_IDW_POWER for d, *_ in items]
    s = sum(ws) or 1.0
    return [w / s for w in ws]


def _sea_from_wind(speed_ms):
    """Fetch-limited wind-sea estimate when no buoy reports waves (winter/offline).
    A conservative Pierson-Moskowitz-style relation, deliberately damped for a
    fetch-limited lake. Returns (Hs_m, Tp_s)."""
    hs = min(2.5, 0.015 * speed_ms * speed_ms)  # ~0.7 m at 7 m/s, capped
    tp = max(2.0, 0.55 * speed_ms + 1.5)        # rough period
    return round(hs, 2), round(tp, 1)


def fetch_environment(lat, lon):
    """Nearest-buoy IDW wind + sea state at (lat,lon). Sea state falls back to a
    wind-derived estimate when no buoy reports waves; wind-only if no waves at all;
    honest 'no data' when nothing is reachable."""
    stations = _load_ndbc_stations()
    if not stations:
        return {"ok": False, "source": "none", "note": "no NDBC station list (offline?)"}
    cand = sorted(((_haversine_km(lat, lon, s["lat"], s["lon"]), s) for s in stations),
                  key=lambda t: t[0])
    cand = [(d, s) for d, s in cand if d <= ENV_MAX_KM][:8]
    if not cand:
        return {"ok": False, "source": "none",
                "note": "no NDBC buoy within %d km" % int(ENV_MAX_KM)}
    obs = []
    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = {ex.submit(_fetch_ndbc_obs, s["id"]): (d, s) for d, s in cand}
        for fut in futs:
            d, s = futs[fut]
            try:
                rec = fut.result()
            except Exception:
                rec = None
            if rec:
                obs.append((d, s["id"], rec))
    obs.sort(key=lambda t: t[0])
    # EVERY BUOY'S OWN ROW, as it was read - stale ones too, each with its own time (the 2026-11-05 mission record). The
    # blend below keeps only wind, sea and water temperature; pressure, air temperature, dew point and visibility were
    # parsed and thrown away. Riding the session record only (EnvMonitor.buoys), never the state frame.
    _pos = {s["id"]: s for _d, s in cand}
    buoys = []
    for d, sid, r in obs:
        row = {"id": sid, "dist_km": round(d, 1), "lat": _pos.get(sid, {}).get("lat"), "lon": _pos.get(sid, {}).get("lon"),
               "t": _ndbc_epoch(r)}
        for k in NDBC_ROW_KEYS:
            if r.get(k) is not None:
                row[k] = _rec_num(r[k], 2)
        buoys.append(row)
    # ⚠ A LAGGING BUOY DOES NOT DATE THE BLEND (Andy, 2026-09-24: "the mission card wind entry is
    # more than an hour out of date. it should be the most recent data"). Every reachable buoy's LATEST
    # row went into the blend whatever its time, and the blend is honestly dated by its oldest input -
    # so one station whose last report was seven hours old made the card read 7 h 23 min while the
    # buoys beside it had reported within the hour. A report older than ENV_STALE_S is left out while
    # anything fresher is in reach (hourly stations pass: an hour plus the poll is under two); when
    # nothing fresher is, they are all used - a six-hour wind beats none - and the note says so.
    now_t = time.time()
    fresh = [(d, sid, r) for d, sid, r in obs
             if _ndbc_epoch(r) is not None and now_t - _ndbc_epoch(r) <= ENV_STALE_S]
    all_stale = bool(obs) and not fresh
    if fresh:
        obs = fresh
    # --- wind: IDW the nearest ENV_K stations reporting WDIR+WSPD (as vectors) ---
    windset = [(d, sid, r) for d, sid, r in obs
               if r.get("WDIR") is not None and r.get("WSPD") is not None][:ENV_K]
    wind = None
    if windset:
        ws = _idw_weights(windset)
        u = v = 0.0
        for w, (d, sid, r) in zip(ws, windset):
            toward = math.radians(r["WDIR"] + 180.0)     # WDIR is FROM (meteorological)
            u += w * r["WSPD"] * math.sin(toward)         # east
            v += w * r["WSPD"] * math.cos(toward)         # north
        speed = math.hypot(u, v)
        frm = (math.degrees(math.atan2(u, v)) + 180.0) % 360.0
        wind = {"speed_ms": round(speed, 2), "speed_kn": round(speed * 1.9438, 1),
                "dir_from_deg": round(frm, 0), "stations": [sid for _, sid, _ in windset]}
        # THE BUOYS' OWN GUSTS (Andy, 2026-10-09: "Wind gusts are made up by the simulator; the buoys' gust
        # readings are never used. Correct this"). GST - NDBC's peak 5- or 8-second gust in the period WSPD averages -
        # was parsed with every other column and then dropped. Each buoy's gust FACTOR, GST / WSPD, is blended over the
        # same buoys and weights as the wind (renormalized over those reporting one), and the gust is that factor on
        # the blended mean. A buoy near calm (WSPD under 1 m/s) or with a factor below 1 or over 3 says nothing about
        # gustiness and is left out. No buoy reporting a gust = no gust here, and the simulator falls back to its own
        # default size (gust_multiplier) - which the card does not dress up as a reading.
        gset = [(w, r["GST"] / r["WSPD"]) for w, (d, sid, r) in zip(ws, windset)
                if r.get("GST") is not None and r["WSPD"] >= GUST_MIN_WSPD_MS
                and 1.0 <= r["GST"] / r["WSPD"] <= GUST_FACTOR_MAX]
        if gset:
            gf = sum(w * f for w, f in gset) / sum(w for w, _ in gset)
            wind.update({"gust_factor": round(gf, 3), "gust_ms": round(speed * gf, 2),
                         "gust_kn": round(speed * gf * 1.9438, 1), "gust_src": "buoy"})
    # --- sea: IDW WVHT/DPD + MWD (as a direction vector) ------------------------
    seaset = [(d, sid, r) for d, sid, r in obs if r.get("WVHT") is not None][:ENV_K]
    sea = None
    derived = False
    if seaset:
        ws = _idw_weights(seaset)
        hs = tp = 0.0
        du = dv = 0.0
        has_dir = False
        for w, (d, sid, r) in zip(ws, seaset):
            hs += w * r["WVHT"]
            tp += w * (r.get("DPD") or r.get("APD") or 4.0)
            if r.get("MWD") is not None:
                has_dir = True
                a = math.radians(r["MWD"])
                du += w * math.sin(a)
                dv += w * math.cos(a)
        wdir = (math.degrees(math.atan2(du, dv)) % 360.0) if has_dir else \
               (wind["dir_from_deg"] if wind else 0.0)
        sea = {"hs_m": round(hs, 2), "tp_s": round(tp, 1),
               "dir_from_deg": round(wdir, 0), "derived": False,
               "stations": [sid for _, sid, _ in seaset]}
    elif wind:
        hs, tp = _sea_from_wind(wind["speed_ms"])         # no buoy waves -> derive
        sea = {"hs_m": hs, "tp_s": tp, "dir_from_deg": wind["dir_from_deg"],
               "derived": True, "stations": []}
        derived = True
    # THE BUOYS' WATER TEMPERATURE (WTMP), for the water density (2026-10-09): blended like the sea state, over the
    # nearest ENV_K buoys reporting it. WaterDensity uses it where no CO-OPS station near the boat reports one.
    tset = [(d, sid, r) for d, sid, r in obs if r.get("WTMP") is not None][:ENV_K]
    water_temp = None
    if tset:
        wts = _idw_weights(tset)
        water_temp = {"c": round(sum(w * r["WTMP"] for w, (d, sid, r) in zip(wts, tset)), 2),
                      "stations": [{"id": sid, "dist_km": round(d, 1)} for d, sid, _ in tset]}
    if not wind and not sea:
        return {"ok": False, "source": "none",
                "note": "buoys reachable but reporting no wind/wave right now", "buoys": buoys}
    src = "derived" if (derived and not (sea and not sea["derived"])) else "buoy"
    note = ("NDBC buoys" + (" (sea state estimated from wind)" if derived else "")
            + (" - every report in reach is older than %d h" % (ENV_STALE_S // 3600) if all_stale else ""))
    # WHICH BUOYS, WITH DISTANCES. wind/sea each already carry their own id list, but an
    # id alone cannot say how much a station contributed, and the fourth browser window
    # has to name the PRIMARY (nearest reporting) and disclose the blend behind it - the
    # same shape the water reading has always returned. The wind set leads because wind
    # is what actually pushes the boat; sea is the fallback when only waves are reported.
    used = windset or seaset
    # WHEN IT WAS OBSERVED: the OLDEST observation in the blend - a blend is no fresher than its
    # stalest input (review #13). Buoys report hourly or so, so an hour is ordinary here.
    times = [t for t in (_ndbc_epoch(r) for _, _, r in used) if t is not None]
    return {"ok": True, "source": src, "note": note, "wind": wind, "sea": sea,
            "obs_t": (min(times) if times else None),
            "station": (used[0][1] if used else None),
            "stations": [{"id": sid, "dist_km": round(d, 1)} for d, sid, _ in used],
            "water_temp": water_temp, "buoys": buoys}


class EnvMonitor:
    """SIM-ONLY ambient environment. Locates the nearest NDBC buoys on the vessel
    fix (IDW-interpolated), refreshing every 10 min / on a >5 km move / on demand.
    SimVcu reads `field()` each tick for the wind + wave vectors it pushes the boat
    with. A manual override (set any of wind/sea by hand) and an enable toggle make
    it easy to demo the effect or run a deterministic (calm) sim. `snapshot()` rides
    Engine.state() as `env`.

    ⚠ IT WORKS ONLY WHILE THE LINK IS A SIMULATOR'S (Andy, asked 2026-12-05: "Stop it on a real link"). Its fix is fed
    by a simulator link alone, but a fix once fed was KEPT: after one simulator session, a console moved onto a real
    link went on reading the buoys at the simulator's last position every ten minutes, and each new buoy row went
    into the recording beside the real vessel's own readings. Engine.connect() says which link is up (set_active): on
    a real link this reads nothing and holds neither a reading nor a buoy row, and the next simulator link's first
    fix starts it afresh. tests/reading_age.py 13-13e, tests/run_link_control.py 17i2."""

    POLL_S = 600.0                   # 10 min: a buoy's new row is on the card within it (was 20)
    WAITING = {"ok": False, "source": "none", "note": "waiting for a GPS fix"}
    OFF = {"ok": False, "source": "off", "note": "simulator only - not read on a real link"}
    # WHAT WAITING SAYS ONCE A FIX IS IN HAND (2026-12-06): "waiting for a GPS fix" was said with one held - in the
    # reply that switched the environment on, and on the Density row through a whole calm run. _effective, and
    # WaterDensity.snapshot with its own READING_NOTE.
    READING_NOTE = "reading the nearest buoys"
    SWITCHED_OFF_NOTE = "environment switched off - not read"
    # ... and with the last read FAILED (the review of the 2026-12-06 fixes): "reading" promised a reading on its way
    # while the read had raised and the next one is a poll away. `monitor_error` says what failed. Both monitors.
    FAILED_NOTE = "not read yet - the last read failed"
    _active, _gen, _pos = True, 0, None   # (class defaults: a monitor a suite builds without __init__ is an active one)

    def __init__(self):
        self._lock = threading.Lock()
        self._pos = None
        self._last = dict(self.WAITING)
        self._manual = {}                # partial override: any of wind/sea fields
        self._fetched_at = None          # when _last was fetched (epoch)
        self._error = None               # the last pass's failure, if it raised - see _monitor_pass
        self._enabled = True
        self._force = threading.Event()
        self._stop = threading.Event()
        threading.Thread(target=self._loop, daemon=True).start()

    def update_position(self, lat, lon):
        with self._lock:
            if not self._active:         # not a simulator's link: its fix is not this monitor's (set_active)
                return
            old = self._pos
            self._pos = (lat, lon)
        if old is None or _haversine_km(old[0], old[1], lat, lon) > 5.0:
            self._force.set()

    def set_active(self, on):
        """Whether the link is a SIMULATOR'S - Engine.connect() says, with the mode it sets. A change EITHER WAY drops
        the fix and the reading with it: a real link holds neither, and a simulator link that follows one starts as a
        console just booted does (waiting for a fix; the first fix reads at once). The manual override and the
        Environment switch are the operator's, and are kept. A simulator link after a simulator link (a Reset, a
        Spawn, a port or vessel switch) changes nothing here: the reading in hand is still that water's."""
        on = bool(on)
        with self._lock:
            if on == self._active:
                return
            self._active = on
            self._gen += 1               # a read in flight was for the link that went: its answer is dropped (_fetch)
            self._pos = None
            self._last = dict(self.WAITING if on else self.OFF)
            self._fetched_at = None
            self._error = None

    def set_enabled(self, on):
        """The Environment switch. SWITCHED ON, THE WEATHER AND THE WATER DENSITY ARE READ AT ONCE (2026-12-06): a
        wake that came while it was off - a first fix, a move of more than 5 km - was spent reading nothing, so after a
        real link (which drops the reading) or a port switch made with it off, switching it on applied no wind, or the
        old water's, for up to POLL_S. tests/reading_age.py 13h, 13i."""
        on = bool(on)
        with self._lock:
            was, self._enabled = self._enabled, on
        if on and not was:
            self._force.set()
            DENSITY.refresh_now()        # its loop asks this switch too (WaterDensity._loop)

    def is_enabled(self):
        """The rehearsal switch (POST /api/env {"enabled": false}): off is a DETERMINISTIC CALM run - no wind, no
        waves, and since 2026-10-07 no tidal stream applied either (SimVcu.tick asks this before it asks CURRENTS)."""
        with self._lock:
            return self._enabled

    def set_manual(self, fields):
        """fields: dict possibly with wind_kn, wind_from, gust_kn, hs_m, tp_s, wave_from;
        None/'' clears a field; {'clear': True} drops the whole override."""
        with self._lock:
            if fields.get("clear"):
                self._manual = {}
                return
            m = dict(self._manual)
            for k in ("wind_kn", "wind_from", "gust_kn", "hs_m", "tp_s", "wave_from"):
                if k in fields:
                    v = fields[k]
                    if v in (None, ""):
                        m.pop(k, None)
                    else:
                        # ⚠ FINITE, OR REFUSED (the 2026-10-16 review, finding 10). `json.loads` accepts a bare
                        # Infinity or NaN and float() keeps it; the sim's trig then raised on every tick - twelve of
                        # them read as LINK LOST - and a NaN drift left her position NaN until Reset.
                        fv = float(v)
                        if not math.isfinite(fv):
                            raise ValueError("%s must be a finite number" % k)
                        m[k] = fv
            self._manual = m

    def refresh_now(self):
        self._force.set()

    def _effective(self):
        """Merge the manual override over the fetched observation -> the env in
        effect. Returns the display dict."""
        with self._lock:
            base = dict(self._last)
            man = dict(self._manual)
            enabled = self._enabled
            fetched, err, pos = self._fetched_at, self._error, self._pos
        if base == self.WAITING and pos is not None:      # nothing read yet, with a fix in hand
            base["note"] = (self.SWITCHED_OFF_NOTE if not enabled else self.FAILED_NOTE if err
                            else self.READING_NOTE)
        wind = dict(base.get("wind") or {}) if base.get("wind") else None
        sea = dict(base.get("sea") or {}) if base.get("sea") else None
        if man:
            if "wind_kn" in man or "wind_from" in man:
                wind = wind or {"dir_from_deg": 0.0, "speed_kn": 0.0, "speed_ms": 0.0}
                if "wind_kn" in man:
                    wind["speed_kn"] = round(man["wind_kn"], 1)
                    wind["speed_ms"] = round(man["wind_kn"] / 1.9438, 2)
                    for k in ("gust_factor", "gust_ms", "gust_kn", "gust_src"):   # the buoys' gust was the buoys' wind's
                        wind.pop(k, None)
                if "wind_from" in man:
                    wind["dir_from_deg"] = round(man["wind_from"], 0)
            if "gust_kn" in man and wind and wind.get("speed_ms", 0.0) > 0.0:   # the operator's gust (2026-10-09)
                gf = min(GUST_FACTOR_MAX, max(1.0, (man["gust_kn"] / 1.9438) / wind["speed_ms"]))
                wind.update({"gust_factor": round(gf, 3), "gust_ms": round(wind["speed_ms"] * gf, 2),
                             "gust_kn": round(wind["speed_ms"] * gf * 1.9438, 1), "gust_src": "manual"})
            if "hs_m" in man or "tp_s" in man or "wave_from" in man:
                sea = sea or {"hs_m": 0.0, "tp_s": 4.0, "dir_from_deg": 0.0, "derived": False}
                if "hs_m" in man:
                    sea["hs_m"] = round(man["hs_m"], 2)
                if "tp_s" in man:
                    sea["tp_s"] = round(man["tp_s"], 1)
                if "wave_from" in man:
                    sea["dir_from_deg"] = round(man["wave_from"], 0)
        return {"ok": bool(wind or sea) if (base.get("ok") or man) else False,
                "enabled": enabled,
                "source": "manual" if man else base.get("source", "none"),
                "note": ("manual override" if man else base.get("note", "")),
                "wind": wind, "sea": sea,
                # WHICH BUOYS the reading came from, carried through the override layer
                # so the fourth browser window (and the WIND row's provenance) can name
                # the primary and disclose the blend. Kept even under a MANUAL override:
                # the operator has replaced the VALUES, not the geography, and the buoy
                # page is still the right page for where the vessel is.
                "station": base.get("station"),
                "stations": base.get("stations") or [],
                # HOW OLD (review #13): from the oldest buoy observation in the blend, else from the
                # fetch; none under a manual override, whose values are the operator's.
                "age_s": (None if man or not base.get("ok") else _age_s(base.get("obs_t") or fetched)),
                # WHEN THE BUOYS SAW IT, and the water they measured - computed by fetch_environment and dropped here
                # until 2026-11-05: an `env` record ages a block from its own observation, not from a frozen age_s
                "obs_t": base.get("obs_t"),
                "water_temp": base.get("water_temp"),
                "monitor_error": err}

    def buoys(self):
        """Each buoy's own latest row from the last fetch (fetch_environment's `buoys`) - for the session record only.
        NOT in snapshot(): that rides every 4 Hz frame, and the blend is what the page reads."""
        with self._lock:
            rows = (self._last or {}).get("buoys")
        return [dict(r) for r in rows] if rows else []

    def water_temp(self):
        """The buoys' blended water temperature from the last reading, {c, stations} or None (for WaterDensity)."""
        with self._lock:
            wt = (self._last or {}).get("water_temp")
        return dict(wt) if wt else None

    def snapshot(self):
        eff = dict(self._effective())
        # Same rule as the water monitor's `page`: the buoy's own NDBC page, built from the
        # one URL template, so the window and the card can never name different stations.
        eff["page"] = ndbc_station_url(eff.get("station"))
        return eff

    def field(self):
        """Physics view for SimVcu: the wind + wave vectors in effect, or None when
        disabled / calm (so calm reproduces today's clean tracking exactly)."""
        eff = self._effective()
        if not eff["enabled"]:
            return None
        wind = eff.get("wind")
        sea = eff.get("sea")
        ws = (wind or {}).get("speed_ms", 0.0)
        hs = (sea or {}).get("hs_m", 0.0)
        if ws < 0.1 and hs < 0.02:
            return None
        return {
            "wind_from_deg": (wind or {}).get("dir_from_deg", 0.0),
            "wind_speed_ms": ws,
            "gust_factor": (wind or {}).get("gust_factor"),       # None = no gust measured (2026-10-09)
            "wave_from_deg": (sea or {}).get("dir_from_deg", 0.0),
            "hs_m": hs,
            "tp_s": (sea or {}).get("tp_s", 4.0),
        }

    def _loop(self):
        while not self._stop.is_set():
            with self._lock:
                pos = self._pos              # (None on a real link: set_active drops it, update_position refuses one)
                enabled = self._enabled
                gen = self._gen
            if pos and enabled:
                _monitor_pass(self, "weather", lambda: self._fetch(pos, gen))
            if self._force.wait(self.POLL_S):          # cleared only when set - see WaterLevel._loop
                self._force.clear()

    def _fetch(self, pos, gen=None):
        res = fetch_environment(pos[0], pos[1])
        with self._lock:
            if gen is not None and gen != self._gen:
                return                   # the link changed while this was read (set_active): not this link's reading
            self._last = res
            self._fetched_at = time.time()


ENV = EnvMonitor()


# --------------------------------------------------------------------------- #
#  The water's DENSITY at the boat (sim only)                                 #
# --------------------------------------------------------------------------- #
# Andy, 2026-10-09: "Water density is set to fresh water (1000 kg/m3) at every port, salt water included. Estimate
# or find realtime sources or models for water density based on time and position" - asked how far to go, he chose
# MEASURED + ESTIMATE. What exists, measured that day: NOAA CO-OPS stations that report SALINITY (and its specific
# gravity) every 6 min - Seavey Island 2.6 km from New Castle (29.02 PSU), Lewes 3.7 km from Lewes (28.14) - and
# water TEMPERATURE at nearly every port; the weather buoys' WTMP besides. So: salinity from a CO-OPS station within
# DENSITY_SAL_REACH_KM (an estuary changes in kilometers: Seavey's 29.0 against the model's 32.5 at the river mouth
# 2.6 km off), 0 inside the Great Lakes, else DENSITY_OCEAN_PSU - said to be an ESTIMATE; temperature from the
# nearest station, else the buoys, else DENSITY_DEFAULT_C; the density by UNESCO EOS-80 at the surface.
# WHAT IT MOVES, so nobody over-reads it: the sim's hull drag and wave drift. The wave drift's density cancels in
# the leeway; the wind's does not, so between fresh (1000) and Gulf of Maine water (1024) the WIND-driven drift is
# 1.2% smaller. Sim only, like the wind: a real hull is drifted by real water.
DENSITY_SAL_REACH_KM = 25.0       # a salinity station farther than this is other water
DENSITY_TEMP_REACH_KM = 50.0      # temperature varies more slowly than salinity across a harbor
DENSITY_STALE_S = 3 * 3600        # a station reading older than this is not used
DENSITY_OCEAN_PSU = 35.0          # the open-ocean estimate where no station measures salinity
DENSITY_DEFAULT_C = 15.0          # the estimate where nothing nearby reports a water temperature
PHYSOCEAN_STATIONS_URL = ("https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/"
                          "stations.json?type=physocean")
PHYSOCEAN_CACHE = os.path.join(CHART_DIR, "coops_physocean.json")
PHYSOCEAN_MAX_AGE_S = 7 * 86400
_physocean = None
_physocean_lock = threading.Lock()


def rho_eos80(S, T):
    """Seawater density (kg/m^3) at the surface from practical salinity S (PSU) and temperature T (deg C): UNESCO
    EOS-80 (1981), pressure 0. Its published check values: (0, 5) 999.96675, (35, 5) 1027.67547, (35, 25) 1023.34306."""
    rw = (999.842594 + 6.793952e-2 * T - 9.095290e-3 * T ** 2 + 1.001685e-4 * T ** 3
          - 1.120083e-6 * T ** 4 + 6.536332e-9 * T ** 5)
    A = 8.24493e-1 - 4.0899e-3 * T + 7.6438e-5 * T ** 2 - 8.2467e-7 * T ** 3 + 5.3875e-9 * T ** 4
    B = -5.72466e-3 + 1.0227e-4 * T - 1.6546e-6 * T ** 2
    return rw + A * S + B * S ** 1.5 + 4.8314e-4 * S ** 2


def _load_physocean_stations(timeout=30.0):
    """CO-OPS physical-oceanography stations (id/name/lat/lng), cached a week. A failed fetch keeps a stale cache
    rather than none, and is not remembered - the next pass asks again."""
    global _physocean
    with _physocean_lock:
        if _physocean is not None and time.time() - _physocean[0] < PHYSOCEAN_MAX_AGE_S:
            return _physocean[1]
    cached = None
    try:
        with open(PHYSOCEAN_CACHE, "r", encoding="utf-8") as f:
            cached = json.load(f)
    except (OSError, ValueError):
        cached = None
    if isinstance(cached, dict) and time.time() - float(cached.get("fetched") or 0) < PHYSOCEAN_MAX_AGE_S:
        stations = cached.get("stations") or []
    else:
        try:
            req = urllib.request.Request(PHYSOCEAN_STATIONS_URL, headers={"User-Agent": "ASV-Console/1.0"})
            with urllib.request.urlopen(req, timeout=timeout, context=_enc_ssl()) as r:
                raw = json.loads(r.read())
            stations = [{"id": s["id"], "name": s.get("name"), "lat": float(s["lat"]), "lng": float(s["lng"])}
                        for s in raw.get("stations", []) if s.get("lat") and s.get("lng")]
            if stations:
                _cache_json(PHYSOCEAN_CACHE, {"fetched": time.time(), "stations": stations})
        except (OSError, ValueError, KeyError, TypeError, http.client.HTTPException):
            stations = (cached or {}).get("stations") or [] if isinstance(cached, dict) else []
    if stations:
        with _physocean_lock:
            _physocean = (time.time(), stations)
    return stations


def _coops_physocean_latest(station_id, product, timeout=15.0):
    """CO-OPS's latest row of `product` (salinity -> {t, s, g} | water_temperature -> {t, v}) at a station, or None.
    Never raises."""
    params = {"product": product, "application": COOPS_APP, "station": station_id, "date": "latest",
              "time_zone": "gmt", "units": "metric", "format": "json"}
    try:
        req = urllib.request.Request(COOPS_DATA_URL + "?" + urllib.parse.urlencode(params),
                                     headers={"User-Agent": "ASV-Console/1.0"})
        with urllib.request.urlopen(req, timeout=timeout, context=_enc_ssl()) as r:
            d = json.loads(r.read())
    except (OSError, ValueError, http.client.HTTPException):
        return None
    rows = (d.get("data") if isinstance(d, dict) else None) or []
    return rows[-1] if rows else None


def fetch_density(lat, lon, buoy_temp=None):
    """The water's density at (lat, lon): {ok, rho, salinity, temp, estimated, obs_t, note}. Never raises.
    `buoy_temp` is the weather buoys' blended WTMP ({c, stations}), used where no station reports a temperature."""
    now_t = time.time()
    stations = _load_physocean_stations()
    near = sorted(((_haversine_km(lat, lon, s["lat"], s["lng"]), s) for s in stations), key=lambda t: t[0])

    def first(product, key, reach):
        """The nearest station within `reach` whose latest `product` row is fresh and readable."""
        for d, s in [(d, s) for d, s in near if d <= reach][:3]:
            row = _coops_physocean_latest(s["id"], product)
            t = _coops_epoch((row or {}).get("t"))
            try:
                v = float((row or {}).get(key))
            except (TypeError, ValueError):
                continue
            if t is None or now_t - t > DENSITY_STALE_S or not math.isfinite(v):
                continue
            return {"source": "measured", "station": s["id"], "name": s.get("name"), "dist_km": round(d, 1),
                    "obs_t": t, "value": v}
        return None

    lake = _lake_of(lat, lon)
    if lake:
        sal = {"psu": 0.0, "source": "fresh", "note": "Lake %s - fresh water" % lake.capitalize()}
    else:
        hit = first("salinity", "s", DENSITY_SAL_REACH_KM)
        if hit:
            sal = dict(hit, psu=round(min(max(hit.pop("value"), 0.0), 42.0), 2))
        else:
            sal = {"psu": DENSITY_OCEAN_PSU, "source": "estimate",
                   "note": "no CO-OPS salinity station within %d km - open ocean assumed" % int(DENSITY_SAL_REACH_KM)}
    hit = first("water_temperature", "v", DENSITY_TEMP_REACH_KM)
    if hit:
        temp = dict(hit, c=round(min(max(hit.pop("value"), -2.0), 40.0), 2))
    elif buoy_temp and buoy_temp.get("c") is not None:
        temp = {"c": round(min(max(float(buoy_temp["c"]), -2.0), 40.0), 2), "source": "buoy",
                "stations": buoy_temp.get("stations") or []}
    else:
        temp = {"c": DENSITY_DEFAULT_C, "source": "estimate",
                "note": "no water temperature reported within %d km" % int(DENSITY_TEMP_REACH_KM)}
    times = [x["obs_t"] for x in (sal, temp) if x.get("obs_t")]
    estimated = sal["source"] == "estimate" or temp["source"] == "estimate"
    return {"ok": True, "rho": round(rho_eos80(sal["psu"], temp["c"]), 2), "salinity": sal, "temp": temp,
            "estimated": estimated, "obs_t": (min(times) if times else None),
            "note": "UNESCO EOS-80 at the surface" + (" - partly estimated" if estimated else "")}


class WaterDensity:
    """SIM-ONLY water density at the boat, refreshed every 10 min, on a >5 km move or on demand - on its own
    thread, so no tick or request ever waits on NOAA. SimVcu reads `rho()` every tick; `snapshot()` rides
    Engine.state() as `density`. Fetches nothing while the environment is switched off (the calm run uses no
    water density at all) - and nothing on a REAL LINK, where it holds no reading either (set_active, as the
    weather's: EnvMonitor says why. tests/reading_age.py 13f, 13g)."""

    POLL_S = 600.0
    REFETCH_KM = 5.0
    WAITING = {"ok": False, "source": "none", "note": "waiting for a GPS fix"}
    OFF = {"ok": False, "source": "off", "note": "simulator only - not read on a real link"}
    READING_NOTE = "reading the nearest stations"     # WAITING's note once a fix is in hand (EnvMonitor says why)
    _active, _gen, _pos = True, 0, None   # (class defaults, as EnvMonitor's)

    def __init__(self):
        self._lock = threading.Lock()
        self._pos = None
        self._last = dict(self.WAITING)
        self._sampled_at = None
        self._error = None
        self._force = threading.Event()
        self._stop = threading.Event()
        threading.Thread(target=self._loop, daemon=True).start()

    def update_position(self, lat, lon):
        with self._lock:
            if not self._active:         # not a simulator's link (set_active)
                return
            old = self._pos
            self._pos = (lat, lon)
        if old is None or _haversine_km(old[0], old[1], lat, lon) > self.REFETCH_KM:
            self._force.set()

    def set_active(self, on):
        """Whether the link is a SIMULATOR'S (Engine.connect() says). A change either way drops the fix and the
        reading: nothing is read or held on a real link, and the next simulator link's first fix reads at once -
        rho() is the fallback until then, as it is on a console just booted. EnvMonitor.set_active is the same rule."""
        on = bool(on)
        with self._lock:
            if on == self._active:
                return
            self._active = on
            self._gen += 1               # a read in flight was for the link that went: its answer is dropped (_pass)
            self._pos = None
            self._last = dict(self.WAITING if on else self.OFF)
            self._sampled_at = None
            self._error = None

    def refresh_now(self):
        self._force.set()

    def rho(self):
        """kg/m^3 for the physics: the reading's, or RHO_WATER until there is one."""
        with self._lock:
            r = self._last.get("rho") if self._last.get("ok") else None
        return float(r) if r else RHO_WATER

    def snapshot(self):
        with self._lock:
            out = dict(self._last)
            at, err, pos = self._sampled_at, self._error, self._pos
        if out == self.WAITING and pos is not None:       # nothing read yet, with a fix in hand
            out["note"] = (EnvMonitor.SWITCHED_OFF_NOTE if not ENV.is_enabled() else EnvMonitor.FAILED_NOTE if err
                           else self.READING_NOTE)
        # aged from the oldest station reading in it; a wholly estimated one from when it was worked out
        out["age_s"] = _age_s(out.get("obs_t") or at) if out.get("ok") else None
        out["monitor_error"] = err
        return out

    def _pass(self, pos, gen=None):
        res = fetch_density(pos[0], pos[1], ENV.water_temp())
        with self._lock:
            if gen is not None and gen != self._gen:
                return                   # the link changed while this was read (set_active): not this link's reading
            self._last = res
            self._sampled_at = time.time()

    def _loop(self):
        while not self._stop.is_set():
            with self._lock:
                pos = self._pos              # (None on a real link, as the weather's)
                gen = self._gen
            if pos and ENV.is_enabled():
                _monitor_pass(self, "density", lambda: self._pass(pos, gen))
            if self._force.wait(self.POLL_S):          # cleared only when set - see WaterLevel._loop
                self._force.clear()


DENSITY = WaterDensity()


# THE CURRENT'S OWN PAGE (Andy, 2026-10-09: "add web page link to top bar for the page to the water current data
# used in the model"). The reading is a BLEND (stream_fusion): NOAA's tidal-current PREDICTIONS at the stations
# round the boat, and a gridded model away from them, weighted by distance to the nearest station. The page is the
# source carrying MORE of the number: the heaviest-weighted prediction station, at the BIN the fusion read (a station
# predicts at several depths and the page shows one), or the OFS's own page where the model carries more, or - since
# 2026-10-09 - PacIOOS's own dataset page where a PacIOOS model does (it has no NOAA page). A model that is neither
# gets none: no page is better than a page that is not the data. WITH NO READING AT ALL (Andy, 2026-10-09: "show the
# pill but ghost it if theres no available data") a port that names a model still gets that model's page, said to
# have no reading from it now, and the page shows the pill GHOSTED. Nothing is configured: the id comes off the
# reading, so the page follows the boat the way the tide's and the weather's do (STATION_WINDOWS re-points one tab).
COOPS_CURRENT_PAGE_URL = "https://tidesandcurrents.noaa.gov/noaacurrents/predictions?id=%s"
OFS_PAGE_URL = "https://tidesandcurrents.noaa.gov/ofs/%s/%s.html"


def current_page(snap, ofs):
    """(url, what) for the source carrying a current reading, or (None, None) when there is none to show.

    `snap` is CurrentsMonitor's reading: the fused one carries `stations` [(id, name, dist_m, share, bin)],
    `w_stations` and `model` {label}; the OFS-alone one carries only `source`. `ofs` is the monitor's model id."""
    snap = snap or {}
    ofs = re.sub(r"[^a-z0-9]", "", str(ofs or "").lower())
    if not snap.get("ok"):
        # no reading: the named model's page, ghosted by the page (2026-10-09) - or nothing, with no model named
        if ofs:
            return (OFS_PAGE_URL % (ofs, ofs), "the %s forecast model - no reading from it right now" % ofs.upper())
        return None, None
    used = [s for s in (snap.get("stations") or []) if len(s) >= 4 and str(s[0] or "").strip()]
    w = snap.get("w_stations")
    if w is None:                                   # the OFS-alone reading: the model's entirely
        w = 1.0 if used else 0.0
    label = str((snap.get("model") or {}).get("label") or snap.get("source") or "")
    model_page = bool(ofs) and label.lower().startswith(ofs) and (1.0 - w) > 0.005
    # a PacIOOS model carrying part of it: its own ERDDAP dataset page (verified 2026-10-09, all four answer)
    pac = next((m for m in stream_fusion.ERDDAP_MODELS if m["label"] in label), None) \
        if not model_page and (1.0 - w) > 0.005 else None
    if used and w > 0.005 and (w >= 0.5 or not (model_page or pac)):
        top = max(used, key=lambda s: s[3] or 0)
        sid = re.sub(r"[^A-Za-z0-9]", "", str(top[0]))
        b = top[4] if len(top) > 4 else None
        b = str(b) if isinstance(b, int) or (isinstance(b, str) and b.isdigit()) else ""
        if sid:
            return (COOPS_CURRENT_PAGE_URL % (sid + ("_" + b if b else "")),
                    "NOAA current predictions at %s (%s%s) - the stations carry %d%% of the reading"
                    % (top[1] or sid, sid, ", bin " + b if b else "", round(100 * w)))
    if model_page:
        return (OFS_PAGE_URL % (ofs, ofs),
                "the %s forecast model - it carries %d%% of the reading" % (ofs.upper(), round(100 * (1.0 - w))))
    if pac:
        return (pac["url"] + ".html",
                "the %s model - it carries %d%% of the reading" % (pac["label"], round(100 * (1.0 - w))))
    return None, None


# What a reading says when no forecast model is named - by the port's "ofs" or by --currents-ofs (2026-10-09).
NO_OFS_NOTE = "no forecast model named for this port"


class CurrentsMonitor:
    """Surface CURRENT at the vessel's own position, from a NOAA Operational
    Forecast System (`currents.py`, vendored — see its header).

    SAME SHAPE AS EnvMonitor ON PURPOSE: a position goes in, a background thread does
    the networking, `snapshot()` rides Engine.state(). Nothing here ever blocks a
    request or a telemetry tick — a cycle fetch is a multi-megabyte OPeNDAP read and
    would otherwise stall the console mid-run.

    WHAT IT IS NOT. This is a FORECAST MODEL read at the boat's position, not a
    measurement and not the sim's applied set. The vessel card's SET row is what the
    simulator is actually pushing the boat with; this is what NOAA predicts the water
    is doing there. On a real hull the two answer different questions and both are
    worth having, so they are separate readouts and neither is derived from the other.

    HONESTY, in the order the answers degrade — every one of these is reported rather
    than smoothed into a number:
      * no cycle cached yet (first run, or no network)      -> ok False, "no cycle"
      * the position is outside the model's water (land,
        masked node, or beyond the domain)                  -> ok False, "no model water"
      * the time is outside the cached span                  -> a value, `projected_h`
        non-zero, flagged: `at_best` shifts by whole M2 tidal cycles (0.14-0.21 kt RMS
        against the model's own output, capped at 3 cycles), which beats holding the
        last value or assuming slack. Past the cap it refuses instead of guessing.

    ⚠⚠ AND SINCE 2026-10-07 THE OFS IS ONE LAYER OF THREE (stream_fusion.py; Andy: "The bottom line goal is to simulate
    wind/wave/current effects on the passage of a given ASV through the water"). His Little Bay session ran with NO
    stream - the Piscataqua's model is 3-hourly, which the shared reader could not read until later that day (see
    _ensure_cycle), and has no water cells from the Memorial Bridge up -
    while NOAA predicted 3.8 kn of flood and 4.0 kn of ebb at the General Sullivan Bridge. Now NOAA's own tidal current
    PREDICTIONS at the stations round the boat (26 within 25 km of New Castle) come first, a gridded model (this OFS, or
    a PacIOOS model at Honolulu and Samoa) gives the pattern away from them, CALIBRATED to them where it reaches them,
    and the two are blended by distance to the nearest station. A position with neither still refuses in words.
    `field_at` is the same answer at ANY position, cheap enough for the simulator to ask every tick, so the stream
    she is set by changes as she moves through it - from one value for the whole run to the river's own.
    """

    POLL_S = 900.0                       # how often the cycle is looked for - the model is hourly
    # ... but the READING is a forecast for NOW, recomputed from the cached cycle this often. It was taken
    # only every POLL_S, so it could be a quarter of an hour behind the tide it describes (review #13).
    SAMPLE_S = 60.0
    PROBE_TIMEOUT_S = 10.0               # the one GET that says WHY there is no cycle (_why_no_cycle)
    CYCLE_WAIT_S = 20.0                  # a pass waits this long for the look before sampling (_look_for_cycle)
    REFETCH_KM = 15.0                    # a move this far re-scopes the fetch bbox
    BBOX_DEG = 0.35                      # ~39 km half-box around the boat

    def __init__(self, ofs=""):                # "" = no model until a port or --currents-ofs names one (2026-10-09)
        self._lock = threading.Lock()
        self._pos = None
        self._ofs = ofs
        self._tag = None
        self._cur = None                 # a currents.Currents, or None
        self._box_at = None              # position the cached cycle was scoped to
        self._last = {"ok": False, "source": "none", "note": "waiting for a GPS fix"}
        self._sampled_at = None          # when _last was computed (epoch)
        self._error = None               # the last pass's failure, if it raised - see _monitor_pass
        self._no_cycle_why = None        # why the last look found no cycle - see _pass
        self._look = None                # the look for a cycle in flight - see _look_for_cycle
        self._relook = False             # look again at once when the look in flight is collected
        self._aside = set()              # the cycles set aside as unreadable, once each - see _ensure_cycle
        self._force = threading.Event()
        self._stop = threading.Event()
        # THE OTHER LAYERS, ON THEIR OWN THREAD (stream_fusion.StreamSources): NOAA's station predictions and a PacIOOS
        # window, cached under charts/ beside the other shared lookups. Their fetches take seconds and must never hold
        # up this monitor's minute or the simulator's tick.
        self._sources = stream_fusion.StreamSources(os.path.join(CHART_DIR, "coops_currents"),
                                                    model_provider=self._ofs_provider)
        threading.Thread(target=self._loop, daemon=True).start()

    def update_position(self, lat, lon):
        with self._lock:
            old = self._pos
            self._pos = (lat, lon)
        src = getattr(self, "_sources", None)
        if src is not None:
            src.update_position(lat, lon)
        if old is None or _haversine_km(old[0], old[1], lat, lon) > self.REFETCH_KM:
            self._force.set()

    def refresh_now(self):
        src = getattr(self, "_sources", None)
        if src is not None:
            src.refresh_now()
        self._force.set()

    def disable_sources(self):
        """The OFS alone, as before the fusion: no station predictions, no PacIOOS window (`--no-stream-predictions`).
        A deterministic or offline rehearsal - and every test harness's console (tests/lib/console_state.py): thirty
        suites drive a console at New Castle, where the stream is now the river's own, and a suite that passes at slack
        water and fails at full ebb proves nothing either way."""
        src = getattr(self, "_sources", None)
        self._sources = None
        if src is not None:
            src.stop()

    # -- the fusion -----------------------------------------------------------------
    def _ofs_uv(self, cur):
        """The OFS as a field (lat, lon, epoch) -> (east, north) m/s | None: `at_best`, so past the cached span it is
        projected by whole tidal cycles as the readout has always been, and refused past the cap."""
        def uv(lat, lon, t):
            try:
                vals, _shift = cur.at_best(lat, lon, datetime.fromtimestamp(t, timezone.utc))
            except Exception:
                return None
            return (vals[2], vals[3]) if vals is not None else None
        return uv

    def _ofs_provider(self):
        """For the sources thread's calibration: the OFS held now, as (field, label, key)."""
        cur = self._cur
        if cur is None:
            return None, None, None
        return self._ofs_uv(cur), self._ofs, ("ofs", self._ofs, self._tag)

    def _model(self):
        """The gridded layer at the boat: the OFS where it has water, else the PacIOOS window. (field, label)."""
        cur = getattr(self, "_cur", None)
        src = getattr(self, "_sources", None)
        patch = src.patch() if src is not None else None
        if cur is None and patch is None:
            return None, None
        ofs_uv = self._ofs_uv(cur) if cur is not None else None
        if patch is None:
            return ofs_uv, self._ofs
        if ofs_uv is None:
            return patch.at, patch.label

        def uv(lat, lon, t):
            r = ofs_uv(lat, lon, t)
            return r if r is not None else patch.at(lat, lon, t)
        return uv, "%s / %s" % (self._ofs, patch.label)

    def field_at(self, lat, lon, t=None):
        """THE STREAM AT ANY POSITION - what the simulator is set by, asked every tick at her own position. (knots,
        set degrees true) or None where no layer has water. Never raises and never touches the network."""
        try:
            src = getattr(self, "_sources", None)
            uv, label = self._model()
            f = stream_fusion.fuse(lat, lon, time.time() if t is None else t,
                                   src.tables() if src is not None else (), uv,
                                   src.cals() if src is not None else {}, label,
                                   rejected=src.rejected() if src is not None else {})
        except Exception:
            return None
        return (f["speed_kn"], f["set_deg"]) if f else None
    def set_ofs(self, ofs):
        """Point at another NOAA model - an operating port carries its own (see
        validate_port) - or at NONE: a blank id is no model (2026-10-09; it used to be
        ignored, which kept the last port's). Drops the cached cycle: it belongs to the old grid."""
        ofs = (ofs or "").strip().lower()
        if ofs == self._ofs:
            return
        with self._lock:
            self._ofs = ofs
            self._cur = None
            self._tag = None
            self._last = ({"ok": False, "source": ofs, "note": "switching to %s" % ofs} if ofs
                          else {"ok": False, "source": "none", "note": NO_OFS_NOTE})
        self._force.set()


    def snapshot(self):
        with self._lock:
            out = dict(self._last)
            at, err, ofs = self._sampled_at, self._error, self._ofs
        out["age_s"] = _age_s(at) if out.get("ok") else None      # since it was computed (review #13)
        out["sampled_t"] = round(at, 1) if at is not None else None   # WHEN it was computed (the env record ages from it)
        out["monitor_error"] = err
        out["page"], out["page_for"] = current_page(out, ofs)   # the top bar's Current window (2026-10-09)
        return out

    def _sample(self, lat, lon):
        """The reading at (lat, lon) NOW - the fused stream, or an honest refusal. Never raises.

        Where no station is in reach, no PacIOOS window is held and no station has calibrated the OFS here, this IS the
        OFS reading, field for field, as it always was. Otherwise it is the fusion, carrying what it was built from: the
        stations and their weights, the model and its gain and lag, and the OFS cycle's span and projection flag where
        the OFS took part."""
        ofs = self._ofs_sample(lat, lon)
        src = getattr(self, "_sources", None)
        if src is None:
            return ofs
        now_t = time.time()
        tables, cals = src.tables(), src.cals()
        st = stream_fusion.stations_field(tables, lat, lon, now_t)
        _g, _lag, ncal = stream_fusion.calibration_at(cals, lat, lon)
        if st is None and src.patch() is None and ncal == 0:
            if ofs.get("ok"):
                return ofs
            # a refusal says that the stations were looked for too, and why they are not in it
            why = ["no NOAA current-prediction station within %d km" % int(stream_fusion.STATION_REACH_M / 1000),
                   src.status().get("note"), ofs.get("note")]
            return dict(ofs, note="; ".join(w for w in why if w))
        uv, label = self._model()
        f = stream_fusion.fuse(lat, lon, now_t, tables, uv, cals, label, rejected=src.rejected())
        status = src.status()
        if f is None:
            why = ["no NOAA current-prediction station within %d km" % int(stream_fusion.STATION_REACH_M / 1000)]
            if status.get("note"):
                why.append(status["note"])
            if not ofs.get("ok") and ofs.get("note"):
                why.append(ofs["note"])
            return {"ok": False, "source": label or self._ofs or "none", "note": "; ".join(why)}
        out = {"ok": True, "source": f["source"], "speed_kn": round(f["speed_kn"], 2), "set_deg": round(f["set_deg"], 1),
               "projected_h": 0.0, "w_stations": f["w_stations"], "stations": f["stations"],
               "near_station_m": f["near_station_m"], "model": f["model"], "sources": status}
        if f.get("model_left_out"):
            # the stations here reject the model, so it is not in the reading - said where the page says "No model in
            # it" (stream_fusion.fuse, 2026-10-09)
            out["model_note"] = f["model_left_out"]
        if (ofs.get("ok") and self._ofs and f["model"] is not None and f["w_stations"] < 0.995
                and (label or "").startswith(self._ofs)):
            for k in ("tag", "cycle_start_utc", "cycle_end_utc", "projected_h", "note", "via"):
                if ofs.get(k) is not None:
                    out[k] = ofs[k]
        return out

    def _ofs_sample(self, lat, lon):
        """The OFS reading at (lat, lon) NOW, or an honest refusal. Never raises."""
        if not self._ofs:                    # no model named (2026-10-09): nothing to read, and nothing was fetched
            return {"ok": False, "source": "none", "note": NO_OFS_NOTE}
        cur = self._cur
        if cur is None:
            return {"ok": False, "source": self._ofs, "note": "no cycle cached yet"}
        now = datetime.now(timezone.utc)
        try:
            vals, shift_h = cur.at_best(lat, lon, now)
        except ValueError as e:            # past MAX_PROJECT_CYCLES - a guess has a range
            return {"ok": False, "source": self._ofs, "tag": cur.tag,
                    "note": "no forecast covers now (%s)" % e}
        except Exception as e:
            return {"ok": False, "source": self._ofs, "note": "%s" % type(e).__name__}
        if vals is None:
            return {"ok": False, "source": self._ofs, "tag": cur.tag,
                    "note": "no model water at this position"}
        speed_kn, set_deg = vals[0], vals[1]
        out = {"ok": True, "source": self._ofs, "tag": cur.tag,
               "speed_kn": round(speed_kn, 2), "set_deg": round(set_deg, 1),
               "projected_h": round(shift_h, 2),
               "cycle_start_utc": cur.start.isoformat().replace("+00:00", "Z"),
               "cycle_end_utc": cur.end.isoformat().replace("+00:00", "Z")}
        if (getattr(cur, "meta", None) or {}).get("via") == "s3":
            out["via"] = "s3"                    # read from NOAA's S3 copy (ofs_s3, 2026-10-09)
        if abs(shift_h) > 1e-6:
            # NOT a measurement of now - say so in words, not just a number nobody reads
            out["note"] = ("projected %.1f h by tidal cycle (no forecast frame covers now)"
                           % abs(shift_h))
        return out

    def _ensure_cycle(self, lat, lon):
        """Cache a cycle covering NOW, scoped to a box around the boat. Best effort: returns why no
        cycle could be had, or None."""
        if not self._ofs:                    # no model named: no NOAA request at all (2026-10-09)
            return NO_OFS_NOTE
        ofs = self._ofs                      # the model this look is for (it runs behind the pass: _look_for_cycle)
        now = datetime.now(timezone.utc)
        bbox = (lat - self.BBOX_DEG, lon - self.BBOX_DEG,
                lat + self.BBOX_DEG, lon + self.BBOX_DEG)
        try:
            tag, _fetched = currents.ensure_cycle_covering(
                now, now, bbox=bbox, ofs=self._ofs, allow_fetch=True, quiet=True)
        except Exception as e:
            # EVERY LOOKUP FAILURE IS A READOUT STATE, NOT A LOG LINE. What can go wrong
            # here is a property of the DATA, not a bug in the console: the position is
            # outside a regional model's domain, NOAA has posted nothing yet, or a cycle is
            # missing frames. (Until 2026-10-07 a 3-hourly model like GOMOFS landed here too,
            # as "not hourly"; the shared reader reads any OFS now, so a FRAME refusal can
            # only be a hole - frames more than currents.MAX_FRAME_GAP_S apart.)
            # None of that is an exception in serving a request, and printing it as one
            # both spammed the server log every poll AND tripped the "console logged no
            # exception" check four suites rightly enforce. The operator learns about it
            # where they would look for a current - in the current readout.
            msg = "%s" % e
            if "does not overlap" in msg or "outside" in msg:
                note = "%s does not cover this position" % self._ofs
            elif msg.startswith("frames are more than"):
                note = "%s cycle is missing frames - %s" % (self._ofs, msg.split(": ", 1)[-1])
            else:
                note = "%s: %s" % (type(e).__name__, msg[:90])
            with self._lock:
                self._last = {"ok": False, "source": self._ofs, "note": note}
            return note
        if not tag:
            why = self._why_no_cycle()
            if not why:
                return None
            # NOAA'S MODEL SERVER IS DOWN, so the same files from its open-data S3 bucket (Andy, 2026-10-09: "add an S3
            # fallback for NOAA's model server"). ofs_s3 reads them with the standard library - only the surface rows
            # in this box, by range request - and writes currents' own cache, so the cycle loads below exactly as a
            # THREDDS one does and the next look finds it cached. Measured that evening: a WCOFS cycle in 15 s, LEOFS's
            # 127 hourly frames in 71 s. On the monitor's own thread, like the THREDDS fetch it stands in for.
            try:
                tag = ofs_s3.ensure_cycle_covering(now, now, bbox, self._ofs)
            except Exception as e:
                if "does not overlap" in str(e):
                    return "%s does not cover this position" % self._ofs
                return "%s; its S3 copy could not be read either (%s: %s)" % (why, type(e).__name__, str(e)[:80])
            if not tag:
                return "%s; its S3 copy holds no %s cycle covering now" % (why, self._ofs.upper())
            print("[currents] NOAA's model server is down - %s read from its S3 copy" % tag, file=sys.stderr)
        if self._ofs != ofs:
            return None                      # the model was switched while this look ran: its cycle is the old grid's
        if tag != self._tag or self._cur is None:
            try:
                self._cur = currents.Currents(tag=tag)
                self._tag = tag
                self._box_at = (lat, lon)
                print("[currents] cycle %s (%s .. %s)"
                      % (tag, self._cur.start.strftime("%Y-%m-%d %H:%MZ"),
                         self._cur.end.strftime("%H:%MZ")), file=sys.stderr)
            except Exception as e:
                # ⚠ A CYCLE THAT CANNOT BE READ IS SET ASIDE (the 2026-10-16 review, finding 13). The reader writes
                # <tag>_meta.json before <tag>_uv.bin.gz: a console killed between the two left a cycle every look
                # returned (covering_cycle reads the meta alone), Currents refused, this line printed, and she had no
                # model current for as long as its span covered now - nothing deleted it or fetched it again. Its files
                # are renamed .unreadable and it is fetched again: at once the first time, at the next look after that
                # (a cycle that comes back unreadable - a full disk - must not be fetched every pass).
                moved = self._set_aside(tag)
                aside = getattr(self, "_aside", None)
                first = aside is not None and tag not in aside
                if aside is not None:
                    aside.add(tag)
                when = "now" if first else "at the next look"
                print("[currents] cycle %s unreadable: %s - set aside (%s), fetched again %s"
                      % (tag, e, ", ".join(moved) or "no file to move", when), file=sys.stderr)
                if first:
                    self._relook = True
                return "%s cycle %s could not be read (%s): set aside, fetched again %s" % (self._ofs, tag, type(e).__name__, when)
        return None

    def _set_aside(self, tag):
        """A cycle's cache files renamed .unreadable, so no look returns it again; the names moved, for the log."""
        moved = []
        for name in ("%s_meta.json" % tag, "%s_uv.bin.gz" % tag):
            p = currents.CACHE / name
            try:
                if p.exists():
                    os.replace(str(p), str(p) + ".unreadable")
                    moved.append(name)
            except OSError as e:
                moved.append("%s not moved: %s" % (name, e))
        return moved

    def _look_for_cycle(self, lat, lon):
        """The look for a cycle (_ensure_cycle) on its own thread, waited for CYCLE_WAIT_S: its answer, or that it has
        not answered yet.

        ⚠ THE LOOK HELD THE PASS (the 2026-10-16 review, finding 12). currents._get asks a stalled THREDDS four times at
        180 s, in series, with no deadline - and the READING, recomputed from the cached cycle every SAMPLE_S, follows
        the look in the same pass: a server that accepted and never answered froze the readout for up to 24 minutes.
        The look goes on behind the pass now (the cycle it finds is installed by the look itself, so the reading has it
        the moment it lands); the passes between keep the reading moving, and the readout says the look is still out.
        One look at a time: a pass due while one runs waits for it and does not start another. A look collected after
        she moved REFETCH_KM from where it looked, or one that set a cycle aside, is followed by another at once."""
        lk = getattr(self, "_look", None)
        if lk is None:
            lk = {"thread": None, "result": None, "error": None, "started": time.time(), "pos": (lat, lon)}

            def run():
                try:
                    lk["result"] = self._ensure_cycle(lat, lon)
                except Exception as e:             # noqa: BLE001 - carried to the pass, which raises it as before
                    lk["error"] = e
            lk["thread"] = threading.Thread(target=run, name="currents-look", daemon=True)
            self._look = lk
            lk["thread"].start()
        lk["thread"].join(self.CYCLE_WAIT_S)
        if lk["thread"].is_alive():
            return ("the look for a %s cycle has not answered in %.0f s - it goes on behind this reading"
                    % (self._ofs.upper() if self._ofs else "model", time.time() - lk["started"]))
        self._look = None
        if getattr(self, "_relook", False) or _haversine_km(lk["pos"][0], lk["pos"][1], lat, lon) > self.REFETCH_KM:
            self._relook = False
            self._force.set()
        if lk["error"] is not None:
            raise lk["error"]
        return lk["result"]

    def _why_no_cycle(self):
        """WHY THERE IS NO CYCLE, in NOAA's terms, when the reader found none - or None to keep the generic note.

        Andy, 2026-10-09: "make the readout say NOAA's model server is down". The vendored reader swallows a failed
        catalog fetch and reports no cycles, so on 2026-10-08 and 09 - the CO-OPS THREDDS answering 503 all day - the
        Los Angeles readout said "no cycle cached yet", as if the cache had merely not filled. One small GET of the
        same catalog page the reader asks for says which it is. Only a SERVER error (HTTP 5xx) or no connection at all
        is named; a server that answers - a 200, or a 404 for a day it has not posted yet - keeps the generic note,
        because the reader looks back two days and the server has not been shown to be at fault."""
        ofs = self._ofs
        if not ofs:
            return None
        url = "%s/catalog/NOAA/%s/MODELS/%s/catalog.html" % (
            currents.THREDDS, ofs.upper(), datetime.now(timezone.utc).strftime("%Y/%m/%d"))
        host = urllib.parse.urlparse(currents.THREDDS).netloc
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "ASV-Console/1.0"})
            with urllib.request.urlopen(req, timeout=self.PROBE_TIMEOUT_S, context=_enc_ssl()) as r:
                r.read(1)
        except urllib.error.HTTPError as e:
            if e.code >= 500:
                return ("NOAA's model server is down (HTTP %d from %s) - %s cannot be read"
                        % (e.code, host, ofs.upper()))
            return None
        except (OSError, http.client.HTTPException) as e:
            return "NOAA's model server cannot be reached (%s) - %s cannot be read" % (type(e).__name__, ofs.upper())
        return None

    def _loop(self):
        due = 0.0                                    # when the cycle is next looked for
        while not self._stop.is_set():
            with self._lock:
                pos = self._pos
            if pos:
                look = time.time() >= due
                _monitor_pass(self, "currents", lambda: self._pass(pos, look))
                if look:
                    due = time.time() + self.POLL_S
            if self._force.wait(self.SAMPLE_S):     # a move, a refresh or a model switch: look at once
                self._force.clear()                  # only when set: a clear after a timeout swallowed a refresh
                due = 0.0                            # landing between the two - it failed a commit, under load

    def _pass(self, pos, look):
        lk = getattr(self, "_look", None)
        if look or (lk is not None and not lk["thread"].is_alive()):   # due, or a look that finished behind a pass
            self._no_cycle_why = self._look_for_cycle(pos[0], pos[1])
        res = self._sample(pos[0], pos[1])
        if self._no_cycle_why and self._cur is None:
            # WHY THERE IS NO CYCLE, not "no cycle cached yet": _ensure_cycle's reason used to be overwritten
            # by the sample on the same pass, so a port whose model does not cover the vessel read as a cache
            # that had merely not filled yet (seen live at New Castle, 2026-09-14). Kept from the last look
            # through every sample until the next one - not only on the pass that looked, which is what a
            # first version of this did, and the row went back to "no cycle cached yet" a minute later.
            #
            # ⚠ AND ON A FUSED READING IT IS NOT THE READING'S NOTE (2026-10-07). Since the stations came in, a reading
            # can be good with no cycle at all (New Castle with no gomofs cycle: the NOAA predictions alone); the page reads
            # a note on a good reading as the projection warning, so the model's reason rides in its own field there.
            # On a refusal it replaces the generic "no cycle cached yet" wherever that stands in the sentence.
            if res.get("ok"):
                # beside a PacIOOS window the stations reject, not in place of it (2026-10-09)
                res = dict(res, model_note="; ".join(n for n in (res.get("model_note"), self._no_cycle_why) if n))
            elif self._no_cycle_why in (res.get("note") or ""):
                pass                         # the sample already says why - and keeps the stations' reason beside it
            elif "no cycle cached yet" in (res.get("note") or ""):
                res = dict(res, note=res["note"].replace("no cycle cached yet", self._no_cycle_why))
            else:
                res = dict(res, note=self._no_cycle_why)
        with self._lock:
            self._last = res
            self._sampled_at = time.time()


CURRENTS = CurrentsMonitor()
# BUOYS DRIFT IN THE SIMULATOR (2026-12-04, sim_buoys.py): the chart page's floating buoys (POST /api/sim/buoys), laid by
# the stream within their watch circles each SimVcu tick, and her passes by where they really lie. Nothing but the
# simulator's frame reads them: the planner and the guard keep the charted positions.
SIM_BUOYS = sim_buoys.SimBuoys()
# The active port names its own forecast model, but apply_port ran during import - before
# this line existed - so its CURRENTS.set_ofs was a no-op. Re-apply now that the monitor
# is here. (Boot ORDER, not logic: the same class of trap as the module-global staleness
# that bit HULL_A_LAT.)
apply_port()


def with_forecast_set(telem, snap=None):
    """The link's frame with a SET on it: its own where it reports one, else the tidal-stream FORECAST under the boat.

    ⚠⚠ ONLY THE SIMULATOR WROTE `env_set_kn` (2026-09-29, an open item since 2026-09-26). Every consumer of the set
    - the guard's drift projection and its standoff (guardStandoffM), the slowest speed that makes way, the hold
    margins, the coast solver - reads it off this frame, and a link that reports none read as SLACK WATER: on the
    real boat the planner clipped at the bare buffer and the guard projected no drift at all, "consistent, and
    blind". The console already fetches NOAA's forecast of the stream under the boat in BOTH modes (CURRENTS is fed
    the real fix too), so a frame with no set of its own carries that, marked `env_set_src: "stream"`, and the card
    says it is a forecast. What it is NOT is the whole set: the wind's leeway is the simulator's model only, and in a
    blow it can be most of it (1.75 kn of the small-class boat's set in 29 kn, with no stream at all). No forecast,
    no set: absent stays absent rather than becoming a claim of slack water.
    """
    if not isinstance(telem, dict) or telem.get("env_set_kn") is not None:
        return telem
    snap = CURRENTS.snapshot() if snap is None else snap
    if not (snap and snap.get("ok") and snap.get("speed_kn") is not None):
        return telem
    out = dict(telem)
    out["env_set_kn"] = round(max(0.0, float(snap["speed_kn"])), 2)
    out["env_set_deg"] = round(float(snap.get("set_deg") or 0.0) % 360.0, 1)
    out["env_set_src"] = "stream"
    return out


def _json_body_yielding(obj):
    """Serialize a LARGE response without holding the GIL for the whole of it.

    ⚠⚠ `json.dumps` IS ONE C CALL THAT NEVER YIELDS, AND THE CONTROL LOOP IS IN THIS PROCESS.
    Measured on this machine against real cached extracts, with a 4 Hz thread running beside
    it: a 10.6 MB extract stalled that thread for 0.52 s, and a 165 MB one for 8.56 s. For
    those 8.5 seconds the telemetry loop does not run, which means the clearance ladder does
    not run - the guard is not slow, it is absent. `JSONEncoder().iterencode` is the
    PURE-PYTHON encoder: it yields between fragments, so the interpreter switches threads.
    Same measurement: worst gap 0.26 s and 0.28 s, i.e. the tick keeps its cadence.

    ⚠ IT COSTS ABOUT 4x WALL TIME ON THIS REQUEST, and that is the trade, stated rather than
    buried: 0.54 -> 2.03 s on the ordinary extract, 8.55 -> 34.6 s on the 165 MB outlier. A
    chart fetch happens on an area change, not per frame, so it is paid rarely; a guard
    blackout is paid at the one moment nobody can afford it.

    ⚠ AND THE 165 MB EXTRACT IS ITSELF SUSPECT - its bbox spans two operating areas
    (-80.09 W to -70.65 W, Erie to New Castle), which no single fetch should ever produce.
    Worth its own look; it is not the reason this function exists.
    """
    out = bytearray()
    for piece in json.JSONEncoder().iterencode(obj):
        out += piece.encode("utf-8")
    return bytes(out)


def _opt_float(v):
    """None/"" -> None; else a FINITE float(v) - a NaN or an infinity is refused (ValueError), as _coord refuses them: one
    posted to /api/roc as a range or a heading reached roc_config.json (the 2026-10-16 review, finding 21)."""
    if v in (None, ""):
        return None
    fv = float(v)
    if not math.isfinite(fv):
        raise ValueError("%r is not a finite number" % (v,))
    return fv


def _coord(v, what):
    """A lat/lon off a JSON body, validated as INPUT.

    ⚠⚠ ONE RANGE GUARD, AND IT COVERS THE NON-FINITE VALUES TOO. inf, -inf and nan all make
    this comparison False - every nan comparison is - which is the same trick `set_home` and
    `_sanitize_route` already rely on. It is not cosmetic on the ROC route either: a ROC can
    BE home, Return-to-Home drives to its arrival point, and a nan reaching there makes every
    /api/state body and every SSE frame INVALID JSON. The page cannot parse those, so it
    drops every frame and raises TELEMETRY STALE - and because the registry is persisted, the
    state survives a page reload AND a console restart.
    """
    f = float(v)
    lim = 90.0 if what == "lat" else 180.0
    if not (-lim <= f <= lim):
        raise ValueError("roc %s out of range: %r" % (what, f))
    return f


def _opt_coord(v, what):
    """None/"" -> None; else _coord(v, what). For the optional lat/lon in JSON bodies."""
    return None if v in (None, "") else _coord(v, what)


# Remote Operations Centers. Global like COMMS / WATER / ENV; the Engine pulls
# ROC.home_intent() every telemetry tick, so a selected ROC owns HOME and - when it
# is a ship - HOME moves and Return-to-Home chases it. Nothing auto-seeds: the
# operator places ROCs by clicking the chart. Its vessel-dependent defaults are
# (re)derived by apply_vessel() -> roc_tracks.configure_vessel().
ROC = roc_tracks.RocTracker(log_dir=LOG_DIR)


# --------------------------------------------------------------------------- #
#  Geodesy helpers (local ENU around a reference latitude - fine at survey scale)
# --------------------------------------------------------------------------- #
M_PER_DEG_LAT = 111320.0


def dest_point(lat, lon, bearing_deg, dist_m):
    """Move dist_m along bearing from (lat,lon) using a local flat approximation."""
    b = math.radians(bearing_deg)
    dn = dist_m * math.cos(b)
    de = dist_m * math.sin(b)
    return (lat + dn / M_PER_DEG_LAT,
            lon + de / (M_PER_DEG_LAT * math.cos(math.radians(lat))))


def range_bearing(lat1, lon1, lat2, lon2):
    """Distance (m) and bearing (deg, 0=N CW) from point 1 to point 2, flat approx."""
    mlat = M_PER_DEG_LAT
    mlon = M_PER_DEG_LAT * math.cos(math.radians((lat1 + lat2) / 2.0))
    dn = (lat2 - lat1) * mlat
    de = (lon2 - lon1) * mlon
    dist = math.hypot(dn, de)
    brg = (math.degrees(math.atan2(de, dn))) % 360.0
    return dist, brg


# --------------------------------------------------------------------------- #
#  VCU command link (the seam) - SimVcu + a honest RealVcu stub               #
# --------------------------------------------------------------------------- #

# SPEED_KN (low/survey/high, knots) comes from the active vessel's `propulsion`
# block, published by apply_vessel(). See vessels/<id>.json.


class VcuProtocolError(Exception):
    """Raised when a real-hardware command/telemetry codec is not yet available.
    Fails honestly rather than emitting an uncertain frame to the boat."""


class VcuLink:
    """Abstract shore-side link to the Autonomous Control Module (serial control link).

    Command methods mutate internal targets; `tick(dt)` advances one telemetry
    cycle and returns a telemetry dict (or {} when nothing to report). The Engine
    owns arming/gating; the link only obeys. Subclasses: SimVcu (full model) and
    RealVcu (transport + honest protocol stubs)."""

    def open(self): ...
    def close(self): ...
    def tick(self, dt):  # -> dict telemetry
        return {}

    # command surface (Engine gates these before calling)
    def upload_plan(self, waypoints, arrival_radius_m, speed, approach_radius_m=None,
                    completion="complete", hold_clear_m=None, coast_from_m=None,
                    name="unknown"): ...
    def amend_plan(self, waypoints): ...     # replace the UNFLOWN remainder, keep the run; returns the index it spliced at

    # THE LOADED PLAN, for a page that did not upload it - see SimVcu.plan_points. A link that cannot read its
    # own plan back answers an empty list, and the endpoint then says the route is not available rather than
    # serving a short one: a WRONG waypoint count is what indexedRoute's whole length test exists to refuse.
    plan_points = ()
    def start(self): ...
    def pause(self): ...
    def stop(self): ...
    def estop(self, on): ...
    def set_neutral(self): ...
    def set_approach(self, m): ...          # live-tune the waypoint approach radius
    def set_hold_clear(self, m): ...        # re-certify the clear disc round the hold point (2026-09-30)
    def set_speed(self, key): ...        # live-tune the commanded speed (low|survey|high)
    def set_unlimited_energy(self, on): ... # sim testing aid (no-op on real hardware)
    def set_energy_level(self, level): ...   # rehearsal aid: the sim's tank (L) or pack (V); a real link has none
    # True while an uploaded plan waits for start() because the link was running when it
    # arrived (SimVcu). A link that cannot stage never reports one.
    plan_staged = False
    # WHAT THE LOADED PLAN IS FOR, and what it does at its end. Read back by the Engine at
    # Start, because after a Stop, an E-STOP or a disarm the console has no other way to know
    # WHICH plan the link is holding: `_apply_plan`'s first line is `self._staged = None`, and
    # it runs INSIDE stop(), estop() and set_neutral() - so a halt that consumes a staged plan
    # destroys the evidence in the same call that installs the plan.
    #
    # ⚠ `loaded_name` IS SHORE-SIDE BOOKKEEPING WEARING A VESSEL'S CLOTHES. No VCU will ever
    # report "this plan is an escape" - that is a console concept, invented by the console's own
    # guard and meaningful only to the page's chainable-behavior whitelist. The link RECORDS
    # what it was handed; it does not learn it from the boat. `loaded_completion` IS a real plan
    # parameter the vessel is told. A link that implements upload_plan must record both, or
    # every run on it starts nameless.
    #
    # ⚠⚠ AND THE DEFAULT IS DELIBERATELY NOT "survey". "survey" is chainable, so a call site
    # that forgot to name its plan would hand the end-of-plan Return-to-Home chain a run it may
    # fire from - rebuilding the very defect this mechanism exists to fix, inside the fix. An
    # unnamed plan fails SAFE and fails VISIBLY: the card reads it as unknown and nothing chains.
    loaded_name = "unknown"
    loaded_completion = "rth"


# SCALE: these defaults are sized for the actual boat - a survey ASV
# class ASV, ~2 m long x 0.75 m beam, used for SHORT surveys in constrained
# waters. Guidance/approach/buffer/pattern defaults are ~boat-length scaled (a
# 2 m boat threads tight marinas), NOT sized for a large survey vessel.
# How close the ASV approaches a waypoint before turning onto the next leg - the
# "approach radius". Kept SEPARATE from the survey arrival_radius_m and entirely
# separate from the Punch-Out obstacle buffer. All of the guidance scale figures
# below are vessel-specific and come from the active vessel file (published by
# apply_vessel()); the comments explain what each one does:
#   WP_APPROACH_M   (maneuvering.approach_m) - how close the ASV follows the line
#     before turning onto the next leg: the hull's default for the plan's approach
#     radius, which the operator may type over (see _RADII). Andy's defaults
#     (2026-11-30): 2 m on the small-class boat and BEN, 4 m on the DriX - the corner
#     each cuts grows with it.
#   WP_LOOKAHEAD_M  (maneuvering.lookahead_m) - line-following look-ahead: the
#     guidance aims this far ahead ON the line so the boat tracks the line
#     (correcting cross-track error) instead of steering point-to-point.
#   XTE_KI_DEG / XTE_I_MAX_DEG (autopilot.*) - disturbance rejection for the line
#     follower. The look-ahead LOS alone is proportional-only, so under a CONSTANT
#     wind/wave drift it holds a standing cross-track offset. A slow integrator
#     (PI structure, clamped for anti-windup, reset on upload/start) biases the aim
#     upwind to zero the residual, on top of the crab feedforward in tick().
# See vessels/<id>.json.


def _finite_or(x, dflt):
    """`x` as a float when it is a finite number, else `dflt` (None, NaN, an infinity, text)."""
    try:
        f = float(x)
    except (TypeError, ValueError):
        return dflt
    return f if math.isfinite(f) else dflt


def _finite_env(env):
    """THE ENVIRONMENT THE SIM APPLIES, NUMBERS ONLY (the review of 2026-11-29). A wind with no direction raised in the tick
    (a None plus the veer) and counted a link fault; a wave the same. A wind or a sea whose speed, height or direction is
    not a finite number is applied as none this tick; a period that is not one is the default 4 s; a gust factor that is
    not one is none measured. None stays None (calm)."""
    if not env:
        return env
    e = dict(env)
    wd, ws = _finite_or(e.get("wind_from_deg"), None), _finite_or(e.get("wind_speed_ms"), None)
    e["wind_from_deg"], e["wind_speed_ms"] = (wd, max(0.0, ws)) if wd is not None and ws is not None else (0.0, 0.0)
    vd, hs = _finite_or(e.get("wave_from_deg"), None), _finite_or(e.get("hs_m"), None)
    e["wave_from_deg"], e["hs_m"] = (vd, max(0.0, hs)) if vd is not None and hs is not None else (0.0, 0.0)
    e["tp_s"] = _finite_or(e.get("tp_s"), 4.0)
    if e.get("gust_factor") is not None:
        e["gust_factor"] = _finite_or(e["gust_factor"], None)
    return e


class SimVcu(VcuLink):
    """A model of the ASV + VCU good enough to drive and validate the whole
    console with no hardware: a GPS fix from t0, a battery that drains under load,
    and line-following waypoint autonomy that reacts to upload/start/pause/stop/
    estop exactly as the real run-control flow will."""

    # Spawn defaults to the active vessel's `spawn` (SPAWN_LAT/SPAWN_LON); an
    # explicit start_lat/lon still overrides it.
    def __init__(self, start_lat=None, start_lon=None):
        if start_lat is None:
            start_lat = SPAWN_LAT
        if start_lon is None:
            start_lon = SPAWN_LON
        self.lat = start_lat
        self.lon = start_lon
        self.heading = 90.0
        self.sog_kn = 0.0
        self.pitch = 0.0
        self.roll = 0.0
        # Energy state: a draining battery voltage OR a diesel fuel tank (liters),
        # per the active vessel's power.type. Only the relevant one is used.
        self.battery_v = BATT_FULL_V
        self.fuel_l = FUEL_CAPACITY_L
        self.t0 = time.time()
        self._t_sim = 0.0              # accumulated sim time (drives wave/attitude phase)

        self._plan = []                # [{lat,lon}]
        self._arrival_m = ARRIVAL_DEFAULT_M   # the hull's (nothing in the sim reads it: the approach decides; see _RADII)
        self._approach_m = WP_APPROACH_M   # waypoint approach radius (GUI-tunable)
        self._speed_key = "survey"
        self._wp_index = 0
        self._seg_start = {"lat": start_lat, "lon": start_lon}   # current leg origin
        self._completion = "rth"       # complete (stop) | loiter (station-keep) | repeat (loop) | rth
        self._holding = False          # currently station-keeping (loiter reached the end)
        self._staged = None            # a plan uploaded while running, applied by start()
        # WHAT THE LOADED PLAN IS FOR (VcuLink.loaded_name). Declared here as well as written
        # in _apply_plan because `_plan` is also assigned in __init__, so the first telemetry
        # frame before any upload would otherwise read a missing attribute.
        self._plan_name = "unknown"
        # THE HOLD DISC. `_hold_clear_m` is the radius around the hold point the CONSOLE
        # certified clear of the keep-out model at the operator's buffer (hold.js), or None
        # when no model was consulted. Inside it a straight re-approach is clear by
        # construction; beyond it this model cannot know, so it takes the way off and asks
        # for a routed re-approach (`_hold_wants_route`) - see the station-keep branch.
        self._hold_clear_m = None
        self._hold_wants_route = False # set beyond the certified water: needs a routed return
        # THE DRIFT-IN. `_coast_from_m` is the range LEFT ALONG THE PLAN at which the
        # console asked for the prop to be stopped; None (the default) is today's behavior
        # exactly. Once inside it `_coasting` latches and the way comes off under hull drag
        # instead of the engine-governed ramp - see the speed block in tick().
        self._coast_from_m = None
        self._plan_coast_from_m = None # the loaded plan's own arming range (stop() gives it back)
        self._coasting = False
        self._coast_s0 = None          # (lat,lon) at release, for the run made good
        self._coast_spent = False      # this plan has had its drift-in: no plan speed back
        self._spent_set = None         # the set the spent-coast cap reads, (east, north) m/s low-passed; None until asked
        # THE DEAD TIME LEFT IN AN IN-GEAR CUT, or None outside one - see speed_step_kn. Only a hull
        # with a measured slow-down (SLOW_LAW) ever sets it.
        self._slow_lag = None
        self._laps = 0                 # completed loops (repeat mode)
        self._running = False
        self._paused = False
        self._estop = False
        self._xte_i = 0.0              # XTE integral trim (deg) - see XTE_KI_DEG
        self._drift_en = (0.0, 0.0)    # last tick's environmental drift (m/s east,north)
        self._unlimited_energy = False # testing override: hold energy full, no drain/burn

    def open(self):
        pass

    def close(self):
        pass

    # -- commands ---------------------------------------------------------- #
    def upload_plan(self, waypoints, arrival_radius_m, speed, approach_radius_m=None,
                    completion="complete", hold_clear_m=None, coast_from_m=None,
                    name="unknown"):
        """Load a plan. AN UPLOAD NEVER CHANGES WHAT THE BOAT IS DOING - only start() does.

        ⚠ IT USED TO, and that is review #3 (2026-09-14). This replaced the active plan and
        cleared `_holding` but left `_running` set, so a boat station-keeping at a Go-To point
        drove off toward the new plan at the upload's own (transit) speed the moment Upload
        was pressed - measured 3.9 -> 9.9 kn in 4 s with no Start, still labeled goto. So a
        plan that arrives while the link is RUNNING (holding, paused, or under way on a
        command that uploads and starts in one step) is STAGED and the boat carries on;
        start() applies it, and stop() keeps it as the loaded plan. An idle link takes it at
        once, exactly as before. Values are normalized HERE, so a bad one is refused at the
        upload rather than at a later start()."""
        plan = {
            "plan": [{"lat": w["lat"], "lon": w["lon"]} for w in (waypoints or [])],
            # ⚠ FINITE FIRST, because clamp is NaN-transparent and this is the reachable
            # entry: `json.loads` accepts a bare `NaN` out of mission.json, `float()` keeps
            # it, and it would be published straight into the state frame. A plan that says
            # nothing usable falls back to the same default an absent field does.
            "arrival_m": clamp(_finite(arrival_radius_m, ARRIVAL_DEFAULT_M), 1.0, 50.0),
            "approach_m": clamp(_finite(approach_radius_m, WP_APPROACH_M), 0.5, 50.0),
            "speed_key": speed if speed in SPEED_KN else "survey",
            # completion semantics at the last waypoint (goto/rth/hold -> loiter)
            "completion": completion if completion in ("complete", "loiter", "repeat", "rth") else "rth",
            # WHAT THIS PLAN IS FOR, normalized here like every other plan value so an
            # unrecognized name becomes "unknown" - which is NOT chainable - rather than
            # silently becoming a survey. See VcuLink.loaded_name for why that matters.
            "name": name if name in ("survey", "search", "goto", "rth", "hold",
                                     "transit", "escape") else "unknown",
            # None means "no model consulted" and keeps the direct re-approach - the same honest
            # degrade as a Go-To with no route. A number is the console's certified clear disc.
            "hold_clear_m": None if hold_clear_m is None else max(0.0, float(hold_clear_m)),
            # A FRESH PLAN IS NEVER MID-COAST. None keeps the engine-governed approach exactly
            # as it was; a number is the range left along the plan at which to stop the prop.
            "coast_from_m": None if coast_from_m is None else max(0.0, float(coast_from_m)),
        }
        if self._running:
            self._staged = plan
        else:
            self._apply_plan(plan)

    @property
    def plan_staged(self):
        return self._staged is not None

    @property
    def plan_total(self):
        """How many waypoints the LOADED plan holds - what the next tick's telemetry reports as wp_total."""
        return len(self._plan)

    @property
    def plan_points(self):
        """THE LOADED PLAN ITSELF - the array `wp_index` counts into, as [{lat, lon}, ...] (2026-11-02).

        ⚠ READ FROM THE LINK, NOT KEPT A SECOND TIME BY THE ENGINE. The Engine held only wp_index and wp_total
        (it threw the waypoints away after link.upload_plan), so a page that loaded mid-run could not name the
        leg she was on - indexedRoute() answered null, the speed governor stood down, and after Honolulu it also
        announced a hand-back it never sent. The obvious repair is for the Engine to keep a copy of what it
        uploads; that copy would be WRONG after a staged plan is applied on Start and after every amend, which
        splice the link's array and not the Engine's. This is the array itself, so there is nothing to keep in
        step. A COPY is returned, because a caller must not be able to splice the plan the vessel is flying."""
        return [{"lat": p["lat"], "lon": p["lon"]} for p in self._plan]

    @property
    def loaded_name(self):
        return self._plan_name

    @property
    def loaded_completion(self):
        # A PROPERTY, NOT A COPY. `_completion` is what tick() steers on at the last waypoint;
        # a second attribute holding the same thing would be a second truth.
        return self._completion

    def _apply_plan(self, p):
        self._staged = None
        self._plan = p["plan"]
        self._plan_name = p["name"]    # the identity arrives WITH the plan, at every install
        self._arrival_m = p["arrival_m"]
        self._approach_m = p["approach_m"]
        self._speed_key = p["speed_key"]
        self._wp_index = 0
        self._completion = p["completion"]
        self._holding = False
        self._hold_clear_m = p["hold_clear_m"]
        self._hold_wants_route = False
        self._coast_from_m = p["coast_from_m"]
        self._plan_coast_from_m = p["coast_from_m"]   # the plan's own, for Stop to give back (stop())
        self._coasting = False
        self._coast_s0 = None
        self._coast_spent = False      # a FRESH plan runs at its own speed
        self._laps = 0
        self._xte_i = 0.0              # fresh plan: drop the old trim

    def _route_left_m(self, dist_b, cap):
        """Meters LEFT ALONG THE PLAN: `dist_b` to the waypoint she is steering for, then leg by leg to the last one -
        summed only until it passes `cap`, the drift-in's arming range, which is all it is ever asked against (a laned
        route is ~60 m legs, so a few legs, never the whole plan, at every tick)."""
        left = dist_b
        for i in range(self._wp_index, len(self._plan) - 1):
            if left > cap:
                break
            a, b = self._plan[i], self._plan[i + 1]
            left += range_bearing(a["lat"], a["lon"], b["lat"], b["lon"])[0]
        return left

    def amend_plan(self, waypoints):
        """Replace the UNFLOWN remainder of the running plan. The run is the same run.

        THE CONSOLE HAD NO WAY TO NUDGE A TRACK, and that is why its clearance guard could
        only slow or stop. Every commanded motion here goes through `upload_plan`, which
        resets `_wp_index` to zero - so the only way to change a running plan was to start
        it again from waypoint one, and the only intervention cheap enough to make in
        anger was the throttle. A hold beside a structure then took the way off a hull the
        tide was already setting (a stopped boat in a 2 kn stream makes 2.00 kn over the
        ground, tests/currents.py), and the survey had to be re-run from the beginning.

        So: the flown prefix is history and is kept, the remainder is replaced, and the
        index does not move. `wp_total` may change - a deviation that splices in a via
        point really does make the plan one waypoint longer, and a card that hid that
        would be lying about the route the boat is flying.

        ⚠ `_seg_start` BECOMES THE BOAT'S PRESENT POSITION, and this is not tidiness. The
        along-track advance test measures from `_seg_start`, so leaving it on the old
        waypoint measures progress along a leg that no longer exists - which on a
        deviation that shortens the leg reads as ALREADY PAST the new waypoint and skips
        it in the same tick it arrived. The new leg starts here, because here is where
        the boat is.

        ⚠ AND IT REFUSES WHEN THERE IS NOTHING TO AMEND. A plan that is not running, or
        one already flown to its end, has no unflown remainder; silently accepting would
        leave the caller believing a deviation had been taken when the boat is
        station-keeping and about to do nothing of the kind.

        ⚠ IT RETURNS THE INDEX IT SPLICED AT (2026-10-06, the review of the Little Bay fix).
        The console planned the tail at the index it read from its last state frame; this
        splices at the LIVE index, which is one later whenever the boat advanced a waypoint
        between that frame and this call (one tick in ~36 per 65 m leg at 14 kn). The two
        splices then differ by one, the console's drawn route is one shorter than the plan
        aboard for the rest of the motion, and its clearance guard - which projects no route
        whose length is not the plan's - has no route to walk. With the index returned the
        Engine knows the plan's new length exactly, and the console splices where the boat did.
        """
        wps = [{"lat": w["lat"], "lon": w["lon"]} for w in (waypoints or [])]
        if not wps:
            raise VcuProtocolError("empty amendment")
        if not self._running or self._holding:
            raise VcuProtocolError("no running plan to amend")
        if self._wp_index >= len(self._plan):
            raise VcuProtocolError("the plan has no unflown remainder")
        at = self._wp_index                 # the LIVE index, which the console's may trail by one
        self._plan = self._plan[:at] + wps
        self._seg_start = {"lat": self.lat, "lon": self.lon}
        self._xte_i = 0.0              # a new leg: the old cross-track trim is not its trim
        # ⚠ AN AMENDMENT ENDS THE DRIFT-IN, AND DOES NOT RE-ARM IT. coast.js's own rule is
        # that the coast runs only where the safety ladder is silent - it is an optimization
        # for benign conditions, and the prop is off, so a coasting hull cannot take a
        # deviation at all. An amendment is the ladder speaking. She powers the last of it
        # under control instead, which is the same arrival every plan had before the coast
        # existed; the console re-solves and re-issues a release range if it still wants one.
        self._coast_from_m = None
        self._plan_coast_from_m = None   # (and the amended plan has none for Stop to give back)
        self._coasting = False
        self._coast_s0 = None
        self._coast_spent = False
        return at

    def set_approach(self, m):             # live tuning of the approach radius
        self._approach_m = clamp(float(m), 0.5, 50.0)
        # A radius typed AFTER an upload is the radius the staged plan starts with, as set_speed's speed is (the review
        # of the review, 2026-11-30): start() and stop() install the staged plan whole, and its own approach_m undid an
        # Approach m the operator typed while she held.
        if self._staged is not None:
            self._staged["approach_m"] = self._approach_m

    def set_hold_clear(self, m):
        """THE DISC RE-CERTIFIED WHILE SHE HOLDS (Engine.hold_clear, 2026-09-30). Only the radius changes - the hold
        point, the plan and the run are the ones she has - and the station-keep branch reads it on its next tick: beyond
        the new disc she takes the way off and raises `hold_wants_route`, exactly as for a disc sent with the plan."""
        self._hold_clear_m = None if m is None else max(0.0, float(m))

    def set_speed(self, key):
        """Live speed change. The commanded speed used to arrive ONLY through
        upload_plan(), so changing it mid-run did nothing at all - the operator moved the
        selector, every planning figure recomputed, and the boat carried on at the speed it
        was uploaded with. Speed is a live command, not a property of the last upload."""
        if key in SPEED_KN:
            self._speed_key = key
            # A speed commanded AFTER an upload is the speed the staged plan starts at. The
            # console's guard-hold resume pauses, uploads, commands LOW and only then starts;
            # letting start() apply the upload's own transit speed would undo that LOW.
            if self._staged is not None:
                self._staged["speed_key"] = key

    @property
    def speed_key(self):                   # what the boat is ACTUALLY doing, for the state
        return self._speed_key

    def _energy_out(self):  # (see tick: an empty tank or pack takes the propulsion off)
        """The tank (fuel) or the pack (battery) is EMPTY - a configured one only: the module's unconfigured zeros are
        not an empty vessel."""
        if self._unlimited_energy:
            return False
        if POWER_TYPE == "fuel":
            return FUEL_CAPACITY_L > 0 and self.fuel_l <= 0.0
        return BATT_FULL_V > BATT_EMPTY_V and self.battery_v <= BATT_EMPTY_V

    def set_unlimited_energy(self, on):    # testing aid: full energy, no drain/burn (any time)
        self._unlimited_energy = bool(on)
        if on:                             # snap the active source to full immediately on enable
            self.battery_v = BATT_FULL_V
            self.fuel_l = FUEL_CAPACITY_L

    def set_energy_level(self, level):     # rehearsal aid (2026-10-11): the tank in L, or the pack in V
        if POWER_TYPE == "fuel":
            self.fuel_l = clamp(float(level), 0.0, FUEL_CAPACITY_L)
        else:
            self.battery_v = clamp(float(level), BATT_EMPTY_V, BATT_FULL_V)

    def start(self):
        if self._staged is not None:           # the plan uploaded while running starts NOW
            self._apply_plan(self._staged)
        if not self._plan:
            raise VcuProtocolError("no waypoints uploaded")
        # ⚠ START NEVER LEAVES THE BOAT WITH NOTHING TO STEER FOR (review #8, 2026-09-14). This
        # cleared `_holding` unconditionally and left `_wp_index` where it was, so a start at the
        # END of a plan gave the tick no leg to steer and no hold to keep, and the boat drove off
        # on whatever heading it had at the commanded speed. Measured 6 s after each Start: a
        # paused station-keeping boat resumed (6.9 kn, 9 m off station), a finished "complete"
        # run started again (6.9 kn, 19 m past its end), a boat E-STOPped while holding then
        # released and started (6.9 kn, 7 m off). So a RESUMED hold is still a hold, and a plan
        # run to its end runs again from the first waypoint - what Start after Stop always did.
        if self._wp_index >= len(self._plan) and not self._holding:
            self._wp_index = 0
        self._running = True
        self._paused = False
        self._estop = False
        self._laps = 0
        self._xte_i = 0.0
        # ⚠ START DELIBERATELY DOES NOT CLEAR THE COAST STATE, and that was MEASURED rather
        # than assumed. A coast interrupted from the front panel (pause/stop/estop all set
        # `sog_kn = 0.0`) used to come back with the way already off and NEVER MOVE AGAIN -
        # 3009 s of simulated time at 0.0000 kn with `running: True`, the console showing a
        # run under way. Clearing `_coasting` HERE looks like the fix and is inert:
        # `_coast_from_m` survives Start, so the latch re-takes it on the very next tick and
        # the release immediately re-spends it. What actually frees her is the release
        # DISARMING the range (see the speed block) - a mutation says so, because dropping
        # this block reddens nothing while dropping that one reddens four checks. The spent-
        # coast cap then holds her at walking pace for the rest of the plan, which is the
        # safe answer beside a berth; uploading a new plan lifts it, and so does Stop, which sends
        # her back to the plan's first waypoint (stop(); the review of 2026-11-29).
        self._seg_start = {"lat": self.lat, "lon": self.lon}    # first leg: here -> wp0

    def pause(self):
        self._paused = True
        self.sog_kn = 0.0

    # A staged plan that meets Stop, E-STOP or a disarm becomes THE loaded plan rather than a
    # lost one: the operator uploaded it, and Start from rest should run it.
    #
    # ⚠ AND NONE OF THE THREE LEAVES THE BOAT STATION-KEEPING (review #8). `_holding` used to
    # survive them all, so the telemetry went on saying "holding" - `hold_wants_route` still up
    # if she had been set off - and the console took a re-approach that restarted a boat the
    # operator had just stopped: Go-To, hold, Stop, re-approach, HTTP 200 and 3.9 kn.
    def _end_hold(self):
        self._holding = False
        self._hold_wants_route = False

    def stop(self):
        self._running = False
        self._paused = False
        self._end_hold()
        if self._staged is not None:
            self._apply_plan(self._staged)
        self._wp_index = 0
        self.sog_kn = 0.0
        # ⚠ STOP SENDS HER BACK TO THE PLAN'S FIRST WAYPOINT, SO THE PLAN'S DRIFT-IN IS ITS OWN AGAIN (the review of
        # 2026-11-29). The spent-coast cap is the LAST approach's - and it outlived Stop: a drift-in spent, Stop, Start,
        # and the whole plan was flown again from waypoint 0 at walking pace (1.00 kn, 152 m of 849 in five minutes, a
        # 7 kn order); stopped DURING the coast, the same. The plan's own arming range comes back and the coast state
        # goes, as a fresh plan's does. Start alone still keeps it (see start()): a pause or E-STOP resumes where she is.
        # A Go-To stopped inside its own arming range re-takes the coast at once and spends it - she creeps in at the
        # cap, as before.
        self._coast_from_m = self._plan_coast_from_m
        self._coasting = False
        self._coast_s0 = None
        self._coast_spent = False
        self._spent_set = None

    def estop(self, on):
        self._estop = bool(on)
        if on:
            self._running = False
            # ⚠⚠ AND IT CLEARS THE PAUSE, as stop() and set_neutral() both do and this one
            # did not. A pause the E-STOP ended is not a pause: with the flag left set, the
            # console reported `run = "paused"` the moment the latch was released - MEASURED:
            # E-STOP a paused boat and she comes back reading paused, armed False - and the
            # page routes Start into its RESUME path on exactly that word, so the operator was
            # offered a resume that posts a backtrack amendment for a pause that no longer
            # exists.
            # ⚠ AND DELIBERATELY NOT `_wp_index = 0` AS WELL. The asymmetry against stop() is
            # the point: a Stop ABORTS the run, so a later Start re-flies it from waypoint one,
            # whereas an E-STOP released and started continues from where she was. start()'s
            # own guard only zeroes the index for a plan already fully flown, so it does not
            # rescue the mid-plan case either way.
            self._paused = False
            self._end_hold()
            if self._staged is not None:
                self._apply_plan(self._staged)
            self.sog_kn = 0.0

    def set_neutral(self):
        self._running = False
        self._paused = False
        self._end_hold()
        if self._staged is not None:
            self._apply_plan(self._staged)
        self.sog_kn = 0.0

    # -- physics tick ------------------------------------------------------ #
    def tick(self, dt):
        moving = self._running and not self._paused and not self._estop and self._plan
        target_kn = SPEED_KN[self._speed_key] if moving else 0.0
        course = None                  # the ground course of the leg she steers: where a speed over the ground is held

        if moving and self._wp_index < len(self._plan):
            wp = self._plan[self._wp_index]
            a = self._seg_start
            seg_len, seg_brg = range_bearing(a["lat"], a["lon"], wp["lat"], wp["lon"])
            dist_b, brg_b = range_bearing(self.lat, self.lon, wp["lat"], wp["lon"])
            if seg_len < 1.0:
                desired, along = brg_b, seg_len           # degenerate leg: aim at wp
                xte = 0.0
            else:
                d_a, brg_a = range_bearing(a["lat"], a["lon"], self.lat, self.lon)
                rel = math.radians(brg_a - seg_brg)
                along = d_a * math.cos(rel)               # along-track distance from A
                xte = d_a * math.sin(rel)                 # signed cross-track (+ = right of line)
                # LINE-FOLLOWING: aim a look-ahead ahead ON the line, so the boat
                # tracks the survey line (pulling out any cross-track error) rather
                # than steering straight at the waypoint.
                tgt = min(seg_len, max(along, 0.0) + WP_LOOKAHEAD_M)
                tlat, tlon = dest_point(a["lat"], a["lon"], seg_brg, tgt)
                _d, desired = range_bearing(self.lat, self.lon, tlat, tlon)
            # `desired` is the ground COURSE we want. A proportional-only LOS must
            # hold a standing XTE under constant wind/wave drift, so:
            # (1) CRAB FEEDFORWARD - solve the drift triangle with last tick's
            #     measured drift and point the bow upwind of the course;
            # (2) XTE INTEGRAL TRIM - slow bias that zeroes the residual.
            self._xte_i = clamp(self._xte_i + XTE_KI_DEG * xte * dt,
                                -XTE_I_MAX_DEG, XTE_I_MAX_DEG)
            course = desired                               # the course wanted, before the bow is crabbed off it
            de, dn = self._drift_en
            if de or dn:
                v_thru = max(0.4, self.sog_kn * 0.514444)  # through-water speed m/s
                chi = math.radians(desired)
                d_cross = de * math.cos(chi) - dn * math.sin(chi)   # drift, + = right of course
                desired -= math.degrees(math.asin(clamp(d_cross / v_thru, -0.9, 0.9)))
            desired -= self._xte_i
            self.heading = _turn_toward(self.heading, desired, MAX_TURN_RATE_DEG_S * dt)  # vessel turn-rate cap
            # ── THE DRIFT-IN: STOP THE PROP ─────────────────────────────────────────────
            # Latched at the range the console solved for, measured ALONG WHAT IS LEFT OF THE
            # PLAN (`_route_left_m`). It is tested HERE, before the waypoint advance below,
            # because that advance sets `_holding` and the station-keep branch is an `elif` -
            # entering from there would be one tick late by construction, and one tick at 4 kn
            # is half a meter.
            #
            # ⚠⚠ NOT ON THE LAST LEG ONLY (2026-10-08). It was, and on a laned route the last
            # leg is 28-56 m while a drift-in from 14 kn needs 74-150 m: the console refused the
            # coast on every Go-To and RTH of his two sessions of 2026-10-07/08, and she ran
            # onto every hold point at 14 kn (Andy: "it hits the final waypoint at full ordered
            # speed"). Measured along the plan, the release falls where it was solved to,
            # whatever legs lie between, and the waypoints go on advancing under her as she
            # drifts.
            #
            # ⚠ NEVER stop()/pause()/set_neutral() to achieve this. All three clear
            # `_running`, which switches OFF both the wind forcing and the tidal stream in
            # the block below - the boat would stop being SET at all, which is the exact
            # opposite of a drift-in, and env_set_kn would read 0.00 while the truth is
            # "the set is no longer modeled". A coast is a state inside a running link.
            if (self._coast_from_m is not None and not self._coasting
                    and COAST_LENGTH_M
                    and self._route_left_m(dist_b, self._coast_from_m) <= self._coast_from_m):
                self._coasting = True
                self._coast_s0 = (self.lat, self.lon)
            # advance once the boat passes the waypoint along-track, or is within the
            # tight approach radius - it follows the line to ~WP_APPROACH_M of the turn
            if along >= seg_len - self._approach_m or dist_b <= self._approach_m:
                self._seg_start = wp
                self._wp_index += 1
                if self._wp_index >= len(self._plan):
                    if self._completion in ("loiter", "rth"):
                        # loiter AND rth: hold here. For "rth" the CONSOLE chains the
                        # real (ENC-routed) Return-to-Home on seeing this hold - so with
                        # no console connected the boat stays safely on station instead
                        # of dashing home on an unrouted straight line.
                        self._holding = True
                    elif self._completion == "repeat":
                        self._wp_index = 0         # loop the route from the present position
                        self._seg_start = {"lat": self.lat, "lon": self.lon}
                        self._laps += 1
                    else:
                        self._running = False      # complete: stop
                        target_kn = 0.0
        elif moving and self._holding and self._plan:
            # STATION-KEEP at the last waypoint, re-approaching when set off it.
            #
            # ⚠ THE RE-APPROACH USED TO BE A RAW BEARING AT ANY RANGE, and that straight
            # return leg through a pier IS the loop Andy photographed at Eastport
            # (2026-09-02). This model has no keep-out model of its own, so it cannot route;
            # what it has is the CONSOLE'S word, given with the plan, on how much water is
            # clear around the hold point (`_hold_clear_m`, hold.js). Inside that disc a
            # straight chord back to the center is clear by construction - every point of a
            # disc is in the disc - so the direct drive is honest there. Beyond it the boat
            # takes the way off and says so (`hold_wants_route`), and the console answers
            # with a ROUTED re-approach through the same planner every other commanded
            # motion uses (/api/cmd/reapproach). With no certified disc at all (no console,
            # no model) the direct drive stays, exactly as a Go-To with no route drives
            # direct: an honest degrade, not a silent one.
            hp = self._plan[-1]
            dist_h, brg_h = range_bearing(self.lat, self.lon, hp["lat"], hp["lon"])
            if dist_h <= max(self._approach_m, 2.0):
                target_kn = 0.0                    # arrived - hold position
                self._hold_wants_route = False
            elif self._hold_clear_m is None or dist_h <= self._hold_clear_m:
                # ⚠⚠ THE RE-APPROACH HAS TO MAKE WAY AGAINST THE SET (2026-09-29). It was driven at LOW, bow
                # straight at the hold point - and the small-class boat's LOW is 1.5 kn. In Andy's 1.75 kn set
                # off FRIGGA that is 0.25 kn LOST over the ground on every re-approach: measured in his log,
                # holding 48 m off her, the station crept 0.1 m/s toward her for as long as she held (53.9 m to
                # 48.8 m in 41 s, then on), which is the drift a hold exists to stop. Now the slowest speed that
                # beats the set by HOLD_MAKES_WAY_KN - the page's own margin for a slow-down that still makes way
                # (slowestMakingWayKey) - and the bow CRABBED so the ground track runs at the point, the same
                # drift-triangle feedforward the line-follower uses. Calm water is LOW, exactly as before; the
                # hold radius and the certified disc are untouched.
                de, dn = self._drift_en
                desired = brg_h
                if de or dn:
                    v_thru = max(0.4, self.sog_kn * 0.514444)
                    chi = math.radians(desired)
                    d_cross = de * math.cos(chi) - dn * math.sin(chi)   # set, + = right of the way back
                    desired -= math.degrees(math.asin(clamp(d_cross / v_thru, -0.9, 0.9)))
                self.heading = _turn_toward(self.heading, desired, MAX_TURN_RATE_DEG_S * dt)
                target_kn = hold_speed_kn(math.hypot(de, dn))
                self._hold_wants_route = False
            else:
                target_kn = 0.0                    # beyond the certified water: no blind drive
                self._hold_wants_route = True
        elif moving:
            # NO LEG LEFT AND NO HOLD TO KEEP: no way on. start() no longer leaves the link here
            # (review #8); this makes the rule structural rather than remembered, because the
            # speed above is set before any branch has decided there is something to steer for.
            target_kn = 0.0

        # ── THE ORDER IS OVER THE GROUND, AND THE SHAFT HOLDS IT (2026-11-29, Andy: "select speed over ground and
        # allows the SRPM to change in order to achieve the ordered speed") ─────────────────────────────────────────
        # On a hull ordered over the ground the OPERATOR'S speed (SOG_KEYS: the whole knots) is what she is to make
        # over the ground, and what the throttle is asked for is the speed through the water that makes it - down the
        # COURSE she is steered along (never the heading she has: sog_hold_kn), in the drift of the last tick, the same
        # one-tick-late estimate the crab above steers by. ONLY WHILE SHE STEERS A LEG UNDER POWER: a hold's way back
        # onto station, a drift-in and the console's own named speeds (the guard's LOW, an escape's HIGH) are through
        # the water, as they always were - and the spent-coast cap below still has the last word. `sog_state` says
        # whether the order is held.
        # ⚠ THE TICK SHE ARRIVES ON (`_holding` is set in the leg's own branch above): the frame is a hold's - one
        # saying both "keeping station" and "an order over the ground" says two things - but the throttle is still
        # asked what the order NEEDS, not the order's bare knots: left to those for that one tick, with 2 kn astern she
        # was stepped UP toward 7 kn through the water at the hold point itself (the review, 2026-11-29).
        sog_state = None
        if course is not None and target_kn > 0 and not self._coasting and self._speed_key in SOG_KEYS:
            target_kn, sog_state = sog_hold_kn(target_kn, course, self._drift_en[0], self._drift_en[1],
                                               sog_floor_kn(), SPEED_KN["high"])
            if self._holding:
                sog_state = None

        # ⚠⚠ A SPENT COAST DOES NOT GET THE PLAN SPEED BACK. The handover below exists so the
        # coast ENDS - not so the engine can put the shed energy straight back in over the
        # last few meters. Measured on the drix08 approach this suite drives: the coast
        # releases 11.6 m off the berth at 1.00 kn, and ordinary powered control then ramped
        # her to 4.00 kn to cover that 11.6 m, arriving with SIXTEEN TIMES the kinetic energy
        # the maneuver exists to remove.
        #
        # ⚠ AND THE OLD RE-ARM BUG WAS HIDING IT. While the latch re-took the coast on every
        # tick the boat kept decaying and crept in at 0.73 kn, so the suite's "she arrives
        # gently" check passed - on a frame that also reported `drifting: False`. Fixing the
        # latch honestly is what exposed this, and one without the other is a worse console
        # than the bug: it powers a hull into a dock at the plan speed.
        #
        # The cap lives until a new plan or a Stop (which sends her back to the plan's first waypoint
        # and re-arms its drift-in), which is the same life as the coast it belongs to: an approach
        # that has spent its coast ends at walking pace.
        #
        # ⚠⚠ BUT NOT ONCE SHE IS STATION-KEEPING (2026-10-08). The cap is the APPROACH's - the
        # last meters to the hold point - and the station-keep branch above already asks for
        # no more than the slowest speed that makes way against the set (hold_speed_kn). Capped
        # at a walking pace there too, a boat that coasted in could not hold station in any set
        # over a knot: in his 2.36 kn set she would be carried off at 1.36 kn or more to the edge
        # of her disc and routed back, again and again. Unseen only because the coast refused
        # every Go-To and RTH in his logs (see the latch above).
        #
        # ⚠⚠ AND NEVER BELOW THE SET ON HER NOSE (2026-10-08). A walking pace through the water
        # is no pace at all against a stronger set: a coast spent short of the berth in 2 kn of
        # head set left her capped at 1 kn, SET ASTERN at 1 kn over the ground for as long as
        # anyone watched - 260 m from the berth within ten minutes, never arriving, never
        # holding, so no station-keep and no routed re-approach ever engaged. So the cap is the
        # walking pace OR the set against her course plus the margin a hold makes way by
        # (HOLD_MAKES_WAY_KN), the greater: still a walking pace over the ground in a head set,
        # and exactly COAST_END_KN in slack water or a set astern - the measured case above.
        # (2026-11-29: ... and ON THE TICK SHE ARRIVES it still holds - `_holding` is set in the leg's own branch above,
        # `course` says that branch ran this tick, and the station-keep takes over on the next. Skipped for that one
        # tick, the plan speed was the target at the hold point: a quarter second of ramp, 1.0 to 1.4 kn, that the
        # shaft's RPM on the frame now shows as one frame at the plan speed's RPM.)
        #
        # ⚠⚠ NOR BELOW THE SET ACROSS HER (2026-11-29, a review's measurement). The rule above counted the part of the
        # set AGAINST her and nothing of the part ACROSS her - and at a walking pace all of her way goes into the crab.
        # Measured on the EM712, a 400 m leg north with the drift-in armed 120 m out, 1 kn setting 090: the coast spent
        # 74 m short, then 1.00 kn through the water and 0.43 falling to 0.00 kn over the ground - her bow on 270,
        # stemming the set, and at the end of a half-hour run still 16 m short of the hold point and 5 m off her
        # line: never arriving, never holding, no routed re-approach asked. And with 2 kn or more across her she
        # could not hold the line at all (the follower's crab stops at 64 degrees): set 251 m off it and gone.
        # So the cap is what MAKES HOLD_MAKES_WAY_KN GOOD DOWN THE COURSE SHE IS STEERED ALONG in the set as it is -
        # the triangle an order over the ground is held by (sog_hold_kn: hypot of the set across her and of the set
        # against her plus that margin), and never so slow that the set across her is more than her crab can take
        # off (its `least`) - or a walking pace, the greater. Dead ahead that is the rule above, to the knot; in slack
        # water and with the set dead astern it is COAST_END_KN exactly, as it was. Of the COURSE, not of the
        # waypoint's bearing as it was: the crab is solved against the course, and off her line the two differ.
        # ⚠ A STRONG SET ON HER QUARTER IS THE PRICE: to hold her line there she is run faster than a walking pace
        # (the crab's stop: the set across her / 0.9 - the least that holds the line) and the set astern carries
        # her on. 2 kn setting 060 brings her to the hold point at 1.7 kn over the ground, where the rule this
        # replaces never brought her there at all; and 2 kn setting 030, which that rule did bring in - at 1.4-2.0 kn,
        # clawing back to the point from down-set of it - now arrives on her line at 2.2 kn.
        #
        # ⚠⚠ AND THE SET IT READS IS LOW-PASSED (SPENT_SET_TAU_S), NEVER LAST TICK'S AS IT STANDS. Found by tracing
        # the first cut of this in WIND, where the set is a leeway that depends on her heading: 35 kn on the EM712's
        # beam, and her bow swung 2.4 degrees one way and 2.5 the other on alternate ticks for as long as the cap held
        # (3.4 degrees a tick on average; the rule this replaces, 1.6). The cap followed the set one tick late, and
        # the follower's crab is the set across her over the speed she HAS - so the crab's sine was this tick's set
        # over a speed asked for last tick's: 0.918 (at its stop), 0.885, 0.918, 0.885 ... the set, the speed and her
        # bow each alternating, each a tick behind the other. Read over a few seconds the speed no longer answers
        # one tick's set, and the same wind is 0.8 degrees a tick - under the old rule's, and 249 s under the cap
        # where that rule took 1016. In a steady stream the low-passed set IS the set, and nothing above changes by
        # a digit (the 244 swept cases, line for line).
        if self._coast_spent and COAST_END_KN and (not self._holding or course is not None):
            cap = COAST_END_KN
            if self._wp_index < len(self._plan) and course is not None:
                se, sn = self._spent_set or self._drift_en
                k = 1.0 - math.exp(-dt / SPENT_SET_TAU_S)
                se, sn = se + k * (self._drift_en[0] - se), sn + k * (self._drift_en[1] - sn)
                self._spent_set = (se, sn)
                cap = sog_hold_kn(HOLD_MAKES_WAY_KN, course, se, sn, COAST_END_KN, SPEED_KN["high"])[0]
            if cap < target_kn:
                # ⚠ THE CAP, NOT THE ORDER, NOW SETS HER SPEED - and the frame must not say the order is held (the
                # review, 2026-11-29): it said "sog ... holding" at 1.0 kn for the two minutes of a 7 kn approach, and
                # the page's guard, taking that word, walked her at 7.
                sog_state = None
            target_kn = min(target_kn, cap)

        # ⚠ AN EMPTY TANK OR PACK TAKES THE PROPULSION OFF (the review of 2026-11-29). The sim ran on at the full order
        # with nothing in it - 0.0 L and 11 kn for ten minutes on the DriX, the small-class boat at its 18.0 V
        # "complete failure" at 6 kn - so a rehearsal never showed what running a plan past its energy does. Empty,
        # nothing is ordered: the way comes off at the engine's ramp, she drifts with the set, and the frame says why
        # (`energy_out`). The unlimited-energy override never empties (it holds the source full above).
        if self._energy_out():
            target_kn = 0.0
            sog_state = None

        # ── SPEED: THE THROTTLE (RAMP, OR A CUT IN GEAR), OR HULL-GOVERNED DECAY WHILE COASTING
        #
        # The flat 1.5 kn/s ramp is what an ENGINE does to a speed change, and it stays the
        # default for a speed-up, for a stop, and for every hull with no measured slow-down. A
        # hull that declares one (the DriX, 2026-10-03) takes a commanded CUT in gear - a dead
        # time, then a decay toward her idle speed - see speed_step_kn. A coast is not a speed
        # change - it is the absence of one - and the hull, not the governor, decides how the way
        # comes off:  m dv/dt = -k v²  ->  dv = -(v²/Lc) dt, one length for the whole curve.
        #
        # ⚠ THE TWO ARE DISTINGUISHABLE AND A SUITE PINS IT. Under drag the distance to HALVE
        # speed is Lc·ln2 whatever you release at; under a ramp it goes as v0², so halving
        # from 14 kn would cost four times halving from 7. tests/coast.js check 3 is that
        # discrimination, and it is what stops the ramp quietly standing in for the physics.
        was_coasting = self._coasting           # the prop was stopped THIS tick, even if the coast ends in it (the RPM below)
        if self._coasting and COAST_LENGTH_M:
            self._slow_lag = None               # the prop is out: no cut in gear is in progress
            v = self.sog_kn * 0.514444
            v = max(0.0, v - (v * v / COAST_LENGTH_M) * dt)
            self.sog_kn = v / 0.514444
            # ⚠ THE COAST ENDS ON A SPEED, AND WITHOUT THIS IT WOULD NEVER END AT ALL.
            # Quadratic drag only asymptotes - the way never reaches zero - so a coast with
            # no exit leaves a boat that has stopped short of its berth gliding for ever,
            # never arriving, never holding, with the prop off. Below a walking pace there
            # is no more energy worth shedding, so ordinary powered control takes back
            # whatever distance is left. That handover is also what makes the coast robust
            # to an ESTIMATED coast length: the error moves where this happens, never how
            # fast she is going when it does.
            if self.sog_kn <= COAST_END_KN:
                # ⚠⚠ THE RELEASE IS ONE-SHOT, AND DISARMING `_coast_from_m` IS WHAT MAKES IT
                # ONE. Clearing `_coasting` alone left the arming range set while the boat was
                # still inside it on the last leg, so the latch above re-took it on the very
                # next tick - taken and dropped inside the same tick, for ever. The boat never
                # got its power back: measured at 0.993 kn with 72.3 m still to run, she kept
                # decaying and took 457 s more to arrive, while every frame reported
                # `drifting: False` and `speed_target_kn: 7.0` - the card said "under power at
                # 7 kn" with the DRIFT branch dark and the prop off in the model.
                self._coasting = False
                self._coast_from_m = None
                self._coast_s0 = None
                self._coast_spent = True        # ...and she does not get the plan speed back
                self._spent_set = None          # ... and the cap reads THIS approach's set, from its first tick
        else:
            # THE ENGINE'S RAMP - OR, ON A HULL WITH A MEASURED SLOW-DOWN, A CUT FLOWN IN GEAR (2026-10-03).
            # Until then every hull came down 1.5 kn/s, and the DriX was taken from 7 to 4 kn in 2 s and
            # 5.7 m where her own logs say 13 s and 32.5 m - so a sim rehearsal of the AIS guard, which now
            # budgets the measured law, slowed ~90 m out and crept the rest at LOW. One step, shared with
            # the page's corner walk: speed_step_kn.
            self.sog_kn, self._slow_lag = speed_step_kn(self.sog_kn, target_kn, dt,
                                                        self._slow_lag, SLOW_LAW)
        # THE SHAFT RPM ORDERED, on a hull with a shaft (2026-11-29): the speed through the water the throttle is asked
        # for, read off her own curve (shaft_rpm_for) - whether that speed is the operator's order held over the ground
        # or one of the console's own through the water. At her idle with the prop stopped (a drift-in) or no way asked;
        # and, on a hull that slows in gear, for as long as she is more than SLOW_LAG_RAMP_KN over a lower speed she has
        # been told: her logs show the revs start down toward idle 0.3-0.7 s after the order and stay there while she
        # decays (vessels/drix08.json, maneuvering.slowdown.source). ⚠ It is the ORDER, not a tachometer: the engine's
        # own response between the two is not modeled.
        # ⚠ "HOLDING" IS SAID OF A SPEED SHE HAS, NOT OF ONE SHE IS COMING TO (the review, 2026-11-29): told 4 kn from 11
        # the frames said "holding" through the 13 s of the cut, at up to 11 kn. While she is still more than
        # SLOW_LAG_RAMP_KN from what the order needs, the word is "settling" - and of her top and her floor the same
        # (the lab, the same day: cut from 10 kn toward her 4 kn low with the wind astern, the card read AT HER
        # SLOWEST at 9 kn through the water for the ten seconds she took to get there).
        if sog_state and abs(self.sog_kn - target_kn) > SLOW_LAG_RAMP_KN:
            sog_state = "settling"
        srpm = None
        shaft = SHAFT                           # read ONCE: a vessel switch re-points the global from another thread
        if shaft:
            in_cut = SLOW_LAW is not None and self.sog_kn - target_kn > SLOW_LAG_RAMP_KN
            srpm = (shaft["rpm_idle"] if (was_coasting or self._coasting or target_kn <= 0 or in_cut)
                    else shaft_rpm_for(target_kn, shaft))
        self._t_sim += dt
        tt = self._t_sim                                  # sim-time phase (tick-rate independent)

        # --- ENVIRONMENTAL FORCING (SIM ONLY) --------------------------------- #
        # Wind on the projected windage silhouette + a wave drift set + an oscillatory
        # wave yaw. The net pushes the boat off course so the line-follower steers
        # continuously (a steady crab + a slight weave). Only when enabled;
        # calm/disabled -> None -> today's clean tracking exactly.
        #
        # ⚠⚠ THE LEEWAY IS REPORTED WHENEVER IT IS BLOWING, AND APPLIED ONLY WHILE DEPLOYED
        # (running / holding / paused, not stopped or e-stopped). Until 2026-09-26 the field
        # itself was gated on `_running`, so a boat that had not been started published
        # env_set_kn = 0.00 in a 21 kn wind - the same POSITIVE CLAIM OF SLACK WATER the
        # stream half below was cured of, at the one moment the planner asks: punchOut clips
        # its coverage at guardStandoffM(buffer, set) at COMMAND time, with the boat idle.
        # His 09:38 New Castle mission: every punch clipped at the bare 3 m, the set read
        # 1.75 kn the instant she started, the guard's standoff became 19.5 m, and four line
        # ends fired the helm rung. `deployed` gates the yaw, the motion and the position
        # integration exactly as `_running` did; the REPORT is no longer gated.
        deployed = self._running and not self._estop
        env = _finite_env(ENV.field())
        drift_e = drift_n = set_kn = 0.0
        set_dir = None
        rel_w = beam = 0.0
        ws = wfrom = gust = rho_w = None                     # the forcing as APPLIED, for status.forcing below
        if env:
            rho_w = DENSITY.rho()                            # the water's own density at her position (2026-10-09)
            vb = self.sog_kn * 0.514444                      # boat speed m/s
            hb = math.radians(self.heading)
            vbe, vbn = vb * math.sin(hb), vb * math.cos(hb)
            fe = fn = 0.0
            # Natural gustiness: a slowly-varying gust factor + directional veer on
            # the mean wind (sim-time). A CONSTANT wind gives a constant crab (flat
            # track); a gusty one makes the crab lag and the track meander - THIS is
            # what produces the natural slight wandering the line-follower chases.
            # Since 2026-10-09 the gusts' SIZE is the buoys' measured gust factor; their timing is still ours.
            gust = gust_multiplier(tt, env.get("gust_factor"))
            veer = GUST_VEER_DEG * (math.sin(tt / 23.0 + 0.5) + 0.4 * math.sin(tt / 8.0))
            ws = max(0.0, env["wind_speed_ms"] * gust)
            wfrom = env["wind_from_deg"] + veer
            if ws > 0.05:                                    # WIND on apparent-wind silhouette
                wt = math.radians(wfrom + 180.0)   # blowing TOWARD
                ae, an = ws * math.sin(wt) - vbe, ws * math.cos(wt) - vbn
                arel = math.hypot(ae, an)
                if arel > 0.05:
                    awdir = math.degrees(math.atan2(ae, an))
                    theta = math.radians(((awdir - self.heading + 180.0) % 360.0) - 180.0)
                    a_eff = WIND_A_SIDE * abs(math.sin(theta)) + WIND_A_FRONT * abs(math.cos(theta))
                    fw = 0.5 * RHO_AIR * WIND_CD * a_eff * arel * arel
                    fe += fw * ae / arel
                    fn += fw * an / arel
            hs = env["hs_m"]
            if hs > 0.02:                                    # WAVE mean drift ~ Hs^2, toward propagation
                rel_w = math.radians(env["wave_from_deg"] - self.heading)
                beam = abs(math.sin(rel_w))
                wvt = math.radians(env["wave_from_deg"] + 180.0)
                fd = 0.5 * rho_w * G_ACCEL * (hs * 0.5) ** 2 * BOAT_BEAM_M * WAVE_DRIFT_CD
                fe += fd * math.sin(wvt)
                fn += fd * math.cos(wvt)
            fmag = math.hypot(fe, fn)
            if fmag > 0.01:                                  # terminal leeway from quadratic hull drag
                vdr = min(LEEWAY_CAP_MS, math.sqrt(fmag / (0.5 * rho_w * HULL_CD * HULL_A_LAT)))
                drift_e, drift_n = vdr * fe / fmag, vdr * fn / fmag
        # THE MOTION - weathervane yaw, wave yaw, pitch and roll - only while deployed. A
        # boat lying stopped at a berth reports the set above and does none of this.
        if env and deployed:
            yaw = 0.0                                        # weathervane + oscillatory wave yaw
            if ws > 0.05:
                lat_f = -math.sin(hb) * fe + math.cos(hb) * fn
                yaw += WIND_YAW_DEG * clamp(lat_f / 25.0, -1.0, 1.0)
            if hs > 0.02:
                yaw += WAVE_YAW_DEG * hs * beam * math.sin(2 * math.pi * tt / max(2.0, env["tp_s"]))
            self.heading = (self.heading + yaw * dt) % 360.0
            self.pitch = round(0.4 * math.sin(tt * 0.5) + 1.6 * hs * math.cos(rel_w) * math.sin(tt * 1.1), 1)
            self.roll = round(0.6 * math.sin(tt * 0.37 + 1.0) + 3.5 * hs * beam * math.sin(tt * 0.9 + 1.0), 1)
        else:
            self.pitch = round(1.2 * math.sin(tt * 0.5), 1)
            self.roll = round(2.0 * math.sin(tt * 0.37 + 1.0), 1)

        # ── TIDAL STREAM: ADVECTION, NOT A FORCE ─────────────────────────────────────
        #
        # Andy, 2026-09-02: *"current should absolutely drive sim drift too."*
        #
        # ⚠ IT IS ADDED TO THE GROUND VELOCITY DIRECTLY, AND SUMMING IT INTO `fe`/`fn`
        # WITH THE WIND WOULD HAVE MADE IT ALL BUT VANISH. Wind and waves push a hull
        # THROUGH the water, so they reach a terminal leeway set by quadratic hull drag -
        # that is what the block above computes. A current does nothing of the kind: it
        # moves the water the hull is floating in. A boat lying stopped in a 3 kn stream
        # goes 3 kn over the ground with NO force on it at all, and pushed through the
        # leeway equation that same 3 kn would come out a small fraction of a knot.
        #
        # This is also what makes "stop the boat" an unsafe answer near a structure, which
        # is the whole reason the run-time guard is allowed the helm: with way off, the
        # vessel does not hold - it is set, bodily, at the stream's own rate.
        #
        # ⚠⚠ THE STREAM AT HER OWN POSITION, EVERY TICK (2026-10-07). This read the monitor's ONE reading at the boat,
        # recomputed once a minute, so a boat running up the Piscataqua at 14 kn - 430 m a minute, past stations whose
        # predictions differ by 2 kn a kilometer apart - was set by a single value, and in his Little Bay session by
        # none at all. `field_at` is the fused stream (NOAA's station predictions, the model calibrated to them) at
        # whatever position she has reached, at the present moment.
        #
        # ⚠ AND THE CALM SWITCH IS CALM. The operations manual has always called the environment switch off "a
        # deterministic calm run"; with the stream at New Castle now the river's own (up to ~4 kn), a calm run that
        # still carried the tide was neither. The READOUT still reports the forecast - the switch is the simulator's.
        fld = CURRENTS.field_at(self.lat, self.lon) if ENV.is_enabled() else None
        cur_e = cur_n = 0.0
        # ⚠ A STREAM SPEED THAT IS NOT A NUMBER IS NO STREAM THIS TICK (the review of 2026-11-29). `if fld and fld[0]` let
        # a NaN through (NaN is truthy): one bad sample from the monitor and her position was NaN for good - the frame's
        # lat NaN, the run still "running" - and an infinite one took the link down ("math domain error"). A SET that is
        # not a number is taken as 000, as a missing one always was.
        sk = _finite_or(fld[0] if fld else None, 0.0)
        sd = _finite_or(fld[1] if fld and len(fld) > 1 else None, 0.0)
        if sk:
            # the second value is the mariner's SET: the direction the stream flows TOWARD.
            cv = sk * 0.514444
            ct = math.radians(sd)
            cur_e, cur_n = cv * math.sin(ct), cv * math.cos(ct)
        # ⚠⚠ REPORTED ALWAYS, INTEGRATED ONLY WHILE DEPLOYED. The SNAPSHOT itself used to be
        # gated on `_running`, so a boat that had not been started published env_set_kn as
        # 0.00 - not "unknown", but a POSITIVE CLAIM OF SLACK WATER. That number is what
        # holdOpts() sizes every hold point against and what solveCoastFor() solves every
        # release range against, and BOTH are asked at COMMAND time - which is precisely when
        # the boat is stopped. So the one moment the margin is chosen was the one moment the
        # set read zero: holdMarginM(0) gives the 6 m floor where 1 m/s of stream needs 20 m.
        #
        # The paragraph above is the argument FOR this: a hull lying stopped in a 3 kn stream
        # goes 3 kn over the ground with no force on it at all. She is in the stream whether
        # or not the operator has pressed Start. The POSITION integration below stays gated
        # exactly as it was, so a stopped sim boat still does not wander.
        #
        # ⚠ AND THE LEEWAY HALF STAYED GATED FOR THREE MORE WEEKS. The wind block above kept
        # `env = ENV.field() if running else None` after this was written, so at a berth with
        # no readable stream (New Castle, 2026-09-26: "gomofs frames are not hourly") the whole
        # set still read 0.00 - see the wind block for what that cost. `deployed` now gates the
        # INTEGRATION of both halves here and the REPORT of neither.
        lee_e, lee_n = drift_e, drift_n                     # the leeway alone, before the stream joins it (forcing)
        set_e, set_n = drift_e + cur_e, drift_n + cur_n
        if deployed:
            drift_e, drift_n = set_e, set_n
        else:
            drift_e = drift_n = 0.0          # reported (set_kn below), never integrated
        # THE CARD SAYS "SET", SO IT MUST REPORT THE WHOLE SET. Reported from the summed
        # ground drift - leeway plus stream - rather than from the wind/wave force alone,
        # which is what it used to show under a label that promises more than that.
        dmag = math.hypot(set_e, set_n)
        if dmag > 1e-4:
            set_kn = dmag * 1.9438
            set_dir = math.degrees(math.atan2(set_e, set_n)) % 360.0

        # integrate position: forward thrust along heading + environmental leeway set
        p_lat, p_lon = self.lat, self.lon
        if self.sog_kn > 0.02:
            self.lat, self.lon = dest_point(self.lat, self.lon, self.heading,
                                            self.sog_kn * 0.514444 * dt)  # kn -> m/s
        if drift_e or drift_n:
            self.lat += drift_n * dt / M_PER_DEG_LAT
            self.lon += drift_e * dt / (M_PER_DEG_LAT * math.cos(math.radians(self.lat)))
        # remember this tick's drift for next tick's crab feedforward (one-tick lag
        # = the same delayed estimate a real boat gets from COG-vs-heading)
        self._drift_en = (drift_e, drift_n)
        # Energy burn: battery voltage sags linearly with load; diesel burns fuel at
        # a rate that climbs ~cubically with speed (idle hotel load -> full-throttle).
        # The unlimited-energy testing override holds the active source at full and
        # skips the drain/burn entirely (both sources, so it works on any vessel).
        if self._unlimited_energy:
            self.battery_v = BATT_FULL_V
            self.fuel_l = FUEL_CAPACITY_L
        elif POWER_TYPE == "fuel":
            frac = clamp(self.sog_kn / max(1e-6, SPEED_KN["high"]), 0.0, 1.0)
            burn_lph = FUEL_BURN_IDLE + (FUEL_BURN_FULL - FUEL_BURN_IDLE) * (frac ** FUEL_BURN_EXP)
            self.fuel_l = max(0.0, self.fuel_l - burn_lph * dt / 3600.0)
        else:
            drain = (DRAIN_IDLE + DRAIN_LOAD * (self.sog_kn / max(1e-6, SPEED_KN["high"]))) * dt
            self.battery_v = max(BATT_EMPTY_V, self.battery_v - drain)

        # COG + true SOG from the ACTUAL ground track (forward thrust + environmental
        # leeway): SOG over ground includes the drift, so it differs from the boat's
        # commanded through-water speed (`self.sog_kn`, kept for the dynamics/battery),
        # and is non-zero even when drifting with the motors stopped. COG differs from
        # heading by the crab angle when wind/waves set the boat off its bow line.
        gd, gb = range_bearing(p_lat, p_lon, self.lat, self.lon)
        sog_ground = (gd / dt) * 1.9438 if dt > 1e-6 else 0.0   # m/s -> kn
        # Range to the hold point, measured HERE from the position just integrated rather
        # than remembered from the station-keep branch - which on the arrival tick has not
        # run yet, and would publish a hold with no range beside it.
        off_station = (range_bearing(self.lat, self.lon, self._plan[-1]["lat"], self._plan[-1]["lon"])[0]
                       if self._holding and self._plan else None)
        cog = gb if gd > 0.02 else (self.heading if self.sog_kn > 0.05 else None)
        crab = (((self.heading - cog + 180.0) % 360.0) - 180.0) if cog is not None else None
        # BUOYS DRIFT (2026-12-04, sim_buoys.py): the page's floating buoys near her, laid by the stream at each - the
        # field she is set by, so none in a calm run - and her passes by where they really lie, each in the session
        # log. Whatever fails here, her frame does not: the error rides the block.
        try:
            calm = not ENV.is_enabled()
            for rec in SIM_BUOYS.step(dt, self.lat, self.lon, self.heading,
                                      (lambda la, lo: None) if calm else CURRENTS.field_at, BOAT_LEN_M, BOAT_BEAM_M):
                if LOG is not None:
                    LOG.event("sim_buoy_pass", **{k: v for k, v in rec.items() if k != "t"})
            SIM_BUOYS.error = None
        except Exception as e:  # noqa: BLE001 - a rehearsal aid never takes the simulator's tick down
            SIM_BUOYS.error = "%s: %s" % (type(e).__name__, e)
        try:
            sim_b = SIM_BUOYS.telemetry()
        except Exception as e:  # noqa: BLE001
            sim_b = {"error": "%s: %s" % (type(e).__name__, e)}
        out = {
            "lat_deg": round(self.lat, 6),
            "lon_deg": round(self.lon, 6),
            "heading_deg": round(self.heading, 1),
            "cog_deg": round(cog, 1) if cog is not None else None,
            "sog_kn": round(sog_ground, 2),        # true speed over ground (incl. drift)
            # The COMMANDED speed the boat is running to, and its value in knots. Published
            # so the console can show the operator's selector against what the boat is
            # actually doing rather than assuming they agree - they did not, for as long as
            # a live speed change went nowhere.
            "speed_key": self._speed_key,
            "speed_target_kn": round(SPEED_KN.get(self._speed_key, 0.0), 2),
            "pitch_deg": self.pitch,
            "roll_deg": self.roll,
            "energy_type": POWER_TYPE,
            # battery vessels report a voltage; fuel vessels report tank liters (the
            # other stays None so state()/UI shows only the relevant gauge)
            "battery_v": round(self.battery_v, 2) if POWER_TYPE == "battery" else None,
            "fuel_l": round(self.fuel_l, 1) if POWER_TYPE == "fuel" else None,
            "unlimited_energy": self._unlimited_energy,
            "time": time.strftime("%H:%M:%S", time.gmtime()),
            "wp_index": self._wp_index,
            "wp_total": len(self._plan),
            "running": self._running,
            "paused": self._paused,
            "estop": self._estop,
            "holding": self._holding,
            # THE DRIFT-IN, STATED. `drifting` is the propulsion-off state the mission card
            # has had a branch for since long before anything could set it - "DRIFT -
            # propulsion off, drifting with the environment" was unreachable until this
            # maneuver gave it a producer. `coast_run_m` is what she has actually made good
            # since the prop stopped, which is the number a coast-down trial reads off.
            "drifting": bool(self._coasting),
            # ... and no propulsion at all: the tank or pack is empty (tick(); the review of 2026-11-29)
            "energy_out": self._energy_out(),
            # ... and the drift-in still ARMED: the range left along the plan at which the prop will stop, or None
            # (none sent, spent, or disarmed by an amendment). The page's governor slows her in gear to the speed
            # the drift-in was solved from by THIS point, and to the hold point itself when there is none
            # (2026-10-08) - the vessel is the one authority on whether it is still armed.
            "coast_from_m": (None if self._coast_from_m is None else round(self._coast_from_m, 1)),
            "coast_run_m": (round(range_bearing(self._coast_s0[0], self._coast_s0[1],
                                                self.lat, self.lon)[0], 1)
                            if self._coasting and self._coast_s0 else None),
            "coast_length_m": (round(COAST_LENGTH_M, 1) if COAST_LENGTH_M else None),
            # THE HOLD, STATED: where it is, how far off it the boat is, how much water the
            # console certified around it, and whether the boat is beyond that water and
            # waiting for a routed way back. Published so the console can act on the last
            # of these and the operator can read all four.
            "hold": ({"lat": self._plan[-1]["lat"], "lon": self._plan[-1]["lon"]}
                     if self._holding and self._plan else None),
            "off_station_m": round(off_station, 1) if off_station is not None else None,
            "hold_clear_m": (round(self._hold_clear_m, 1)
                             if self._hold_clear_m is not None else None),
            "hold_wants_route": bool(self._holding and self._hold_wants_route),
            "completion": self._completion,
            "laps": self._laps,
            "env_set_kn": round(set_kn, 2),
            "env_set_deg": round(set_dir, 0) if set_dir is not None else None,
            "crab_deg": round(crab, 1) if crab is not None else None,
            # ⚠ THE TRUTH OF A SIM RUN, SPLIT - AND NEW FIELDS ONLY (2026-11-05). env_set_kn stays THE SUM: tests/currents.py
            # pins it and ~20 page consumers act on it, so no page code reads this. What it adds is what the sum hides:
            # the wind the hull felt (the buoys' mean, gusted and veered), the leeway it made against the stream that
            # carried her, and the sea and density applied - so a replay can say whether wind or tide set her off the
            # line. SimVcu only: a real link's frame has no `forcing`, because nothing here forces a real hull.
            "forcing": self._forcing(env, ws, wfrom, gust, rho_w, lee_e, lee_n, cur_e, cur_n),
            # the buoys as the stream has laid them, and her passes (sim_buoys.py telemetry), or None with none loaded
            "sim_buoys": sim_b,
        }
        # THE SHAFT'S HALF OF THE SPEED (2026-11-29) - on a hull with a shaft only, so the small-class boat's frame is
        # what it was. `speed_order`: what the speed she runs to IS on this frame - "sog", the operator's whole knots
        # held over the ground on a leg; "stw", through the water (a named speed, a hold, a drift-in, a spent coast's
        # walking pace, no way on). `stw_kn`: her speed through the water - what the burn and the RPM follow. `srpm`:
        # the shaft RPM ordered. `sog_hold`: "settling" while she is still coming to what an order over the ground
        # asks of her; then "holding" it, short of it at her "top", or over it at her "floor" (her low: the slowest
        # she is run) - or None.
        if shaft:
            out.update({"speed_order": "sog" if sog_state else "stw",
                        "stw_kn": round(self.sog_kn, 2),
                        "srpm": int(round(srpm)) if srpm is not None else None,
                        "sog_hold": sog_state})
        return out

    @staticmethod
    def _forcing(env, ws, wfrom, gust, rho_w, lee_e, lee_n, cur_e, cur_n):
        def kn_deg(e, n):
            mag = math.hypot(e, n)
            return (_rec_num(mag * 1.9438, 2),
                    _rec_num(math.degrees(math.atan2(e, n)) % 360.0, 1) if mag > 1e-4 else None)
        lee_kn, lee_deg = kn_deg(lee_e, lee_n)
        st_kn, st_deg = kn_deg(cur_e, cur_n)
        return {"wind_kn": _rec_num(ws * 1.9438, 2) if ws is not None else 0.0,
                "wind_from_deg": _rec_num(wfrom % 360.0, 1) if wfrom is not None else None,
                "gust_mult": _rec_num(gust, 3),
                "leeway_kn": lee_kn, "leeway_deg": lee_deg, "stream_kn": st_kn, "stream_deg": st_deg,
                "hs_m": _rec_num(env.get("hs_m"), 2) if env else 0.0,
                "tp_s": _rec_num(env.get("tp_s"), 1) if env else None,
                "wave_from_deg": _rec_num(env.get("wave_from_deg"), 0) if env else None,
                "rho": _rec_num(rho_w, 2)}


def _turn_toward(cur, target, max_step):
    """Rotate heading `cur` toward `target` by at most max_step degrees."""
    d = ((target - cur + 540.0) % 360.0) - 180.0
    d = clamp(d, -max_step, max_step)
    return (cur + d) % 360.0


# The station-keep's re-approach speed: the slowest of the vessel's speeds that beats the modeled set (leeway plus
# stream, m/s) by this much, so a boat set off her hold point always makes good her way back to it. The page's own
# margin for a slow-down that still makes way (slowestMakingWayKey's SLOW_MAKES_WAY_KN).
HOLD_MAKES_WAY_KN = 0.5


def hold_speed_kn(set_ms):
    """Through-water speed (kn) for the way back onto station in a set of `set_ms` m/s: LOW in calm water, as it always
    was; the next speed up once LOW no longer beats the set by HOLD_MAKES_WAY_KN; the fastest when none does - the
    most she has, and a boat that still cannot hold is set off and says so (hold_wants_route) at the disc's edge."""
    need = max(0.0, set_ms) * 1.9438 + HOLD_MAKES_WAY_KN
    for k in ("low", "survey", "high"):
        kn = SPEED_KN.get(k)
        if kn is not None and kn > need:
            return kn
    return max(SPEED_KN.values()) if SPEED_KN else 0.0


class RealVcu(VcuLink):
    """Shore-side link to a real VCU over serial-over-IP (TCP) or a serial COM
    port. PHASE 0: the transport is opened for reachability, but the command and
    telemetry codecs are NOT yet implemented - the serial control link wire format is
    proprietary and must be reverse-engineered from a live capture (PLAN.md §8).
    Every command therefore raises VcuProtocolError instead of sending an
    uncertain frame, and tick() returns no fake telemetry."""

    def __init__(self, host, port, transport="tcp", timeout=2.0):
        self.host, self.port, self.transport, self.timeout = host, int(port), transport, timeout
        self.sock = None
        self.reachable = False
        self.note = "protocol pending"

    def open(self):
        if self.transport != "tcp":
            self.note = "serial COM transport not wired in Phase 0 - use --transport tcp"
            self.reachable = False
            return
        try:
            self.sock = socket.create_connection((self.host, self.port), timeout=self.timeout)
            self.reachable = True
            self.note = ("transport reachable at %s:%d - VCU wire protocol not yet "
                         "implemented (Phase 0). Telemetry/commands disabled; run --sim."
                         % (self.host, self.port))
        except OSError as e:
            self.reachable = False
            self.note = "unreachable at %s:%d (%s)" % (self.host, self.port, e)

    def close(self):
        try:
            if self.sock:
                self.sock.close()
        except OSError:
            pass
        self.sock = None

    def tick(self, dt):
        # No telemetry codec yet - do not fabricate a position.
        return {}

    def _blocked(self):
        raise VcuProtocolError(
            "VCU serial control link wire protocol not yet reverse-engineered - commanding a "
            "real boat is disabled in Phase 0. Capture ASV Control <-> boat "
            "traffic to unblock (see PLAN.md §8). Use --sim to rehearse.")

    def upload_plan(self, *a, **k): self._blocked()
    def start(self): self._blocked()
    def pause(self): self._blocked()
    def stop(self): self._blocked()
    def estop(self, on): self._blocked()
    def set_speed(self, key): self._blocked()
    def set_hold_clear(self, m): self._blocked()
    def set_neutral(self): pass


# ⚠ HER TRACK THIS BOOT, KEPT HERE FOR A CHART PAGE THAT MISSED SOME OF IT (Andy, 2026-10-17: "When the chart window is
# offscreen, the path history does not load when it comes back. This is misleading to the viewer. The playback does show
# the path generating."). The page lays its trail from the frames it handles, and a page the browser has frozen handles
# none - the frames it misses are dropped here (a subscriber's queue holds four). So this keeps every TRACK_HISTORY_STEP_M
# of her - the page's own step, as many points as the page keeps - and GET /api/track hands a page the stretch it missed
# (asv.html layTrack / trackBackfill). One boot's track: a new link session is a new trail, here as on the page (checkBoot).
TRACK_HISTORY_STEP_M = 2.0       # the page's TRACK_STEP_M
TRACK_HISTORY_MAX = 40000        # the page's MAX_TRACK: 80 km at that step


class TrackHistory:
    def __init__(self, cap=TRACK_HISTORY_MAX):
        self._lock = threading.Lock()
        self._boot = None
        self._pts = collections.deque(maxlen=cap)      # (t, lat, lon), oldest first

    def note(self, boot, t, lat, lon):
        """One fix of boot `boot` at time `t` (this process's clock): kept once she is TRACK_HISTORY_STEP_M from the
        last point kept. Another boot starts the track again."""
        with self._lock:
            if boot != self._boot:
                self._boot = boot
                self._pts.clear()
            if self._pts:
                _, la, lo = self._pts[-1]
                if _haversine_km(la, lo, lat, lon) * 1000.0 < TRACK_HISTORY_STEP_M:
                    return
            self._pts.append((t, lat, lon))

    def between(self, boot, t0, t1):
        """(the boot this holds, its points strictly between t0 and t1, oldest first) - none for another boot."""
        with self._lock:
            if boot != self._boot:
                return self._boot, []
            return self._boot, [p for p in self._pts if t0 < p[0] < t1]


TRACK_HISTORY = TrackHistory()


def _track_query(path):
    """/api/track?boot=ID&since=EPOCH[&until=EPOCH] -> (boot, since, until); ValueError in words."""
    q = urllib.parse.parse_qs(urllib.parse.urlparse(path).query)
    try:
        boot = q["boot"][0]
        since = float(q["since"][0])
        until = float(q["until"][0]) if "until" in q else time.time() + 1.0
    except (KeyError, ValueError, IndexError):
        raise ValueError("usage: /api/track?boot=ID&since=EPOCH[&until=EPOCH]")
    if not (math.isfinite(since) and math.isfinite(until) and until >= since):
        raise ValueError("since and until epochs, until not before since")
    return boot, since, until


# --------------------------------------------------------------------------- #
#  Engine: link ownership, SSE pub/sub, arming + run-control state machine     #
# --------------------------------------------------------------------------- #

class Engine:
    LINK_IDLE = "idle"
    LINK_OK = "ok"
    LINK_LOST = "lost"
    # ⚠ NOTHING IS COMMANDED WHILE THE LINK IS LOST (the 2026-10-18 review, finding 1). set_armed checked `link is not
    # None` and `not estop` alone, so ARM and START were ACCEPTED twelve ticks after the last frame - a RealVcu that never
    # spoke read ARMED (autonomy "failsafe"), a sim under way was restarted - and _link_back then told the operator "she is
    # disarmed" while the same frame carried armed and running. Every command that arms her, loads a plan or moves her asks
    # this first; Stop, Pause, disarm and E-STOP never do.
    LINK_LOST_REFUSAL = "LINK LOST: no frame from the vessel - nothing is commanded until one is seen (check her first)"
    # ⚠ AND NOTHING RESTARTS A BOAT THIS CONSOLE STOOD DOWN until the operator releases it. Asked by start()
    # alone: ARM, an upload and a Stop are all still taken, because the latch is about RESUMING THIS RUN
    # unsupervised, not about taking the boat away from the operator.
    SUPERVISOR_HELD_REFUSAL = ("STOOD DOWN: this console took the way off because no browser tab was supervising "
                               "her. Look at the water, then press CONTINUE THE SURVEY on the SUPERVISION LOST "
                               "alert - that is the one Start that releases it")

    TICK_HZ = 4.0
    DT_MAX_S = 1.0                       # the most one tick may advance her (clamp_dt)
    MISS_LOST = 12          # ticks with no telemetry -> link lost

    def __init__(self):
        self._lock = threading.Lock()
        self._link = None
        self._mode = None          # "sim" | "tcp" | "serial"
        self._host = None
        self._port = None
        self._stop = threading.Event()
        self._thread = None

        self._subscribers = []
        self._sub_lock = threading.Lock()

        # authoritative C2 state (Engine owns; link obeys)
        self.armed = False
        self.estop = False
        self.plan_uploaded = False
        self.run = "idle"          # idle | running | paused | stopped | complete
        # ⚠ THE SUPERVISION STAND-DOWN'S LATCH (2026-11-02, HONOLULU). Set when THIS CONSOLE took the way off
        # because no browser tab was supervising an armed running boat; cleared only by a Start that carries the
        # operator's release, or by a Stop / E-STOP / disarm. It exists because "we never auto-resume" (line 34)
        # has to be true of a returning PAGE too: the page that comes back after a crash must not start her
        # before the operator has seen why she stopped. Published in state() so the page can say so on the chart.
        self.supervisor_held = False
        self.supervisor_held_t = None
        self.supervisor_held_why = ""
        # ⚠ THE LIST WAS STALE: `escape` has been a behavior since the guard was given the
        # helm, and `/api/cmd/escape` sets it (see the escape route). A comment that omits the
        # one behavior the CONSOLE commands on its own authority is the one worth having.
        self.behavior = "survey"   # survey | goto | rth | hold | escape (active behavior)
        # ⚠ WHICH COMMANDED MOTION THIS IS (review #23, 2026-09-15). Andy: "`runElapsed` spans back-to-back runs" -
        # measured at 3:48 across two Go-Tos. The page had nothing else to key the clock on: `run` is "running" for
        # both, because _run_route sets it unconditionally, so a Go-To commanded while another is under way produces
        # NO transition at all. This counter names the motion: it moves when a NEW one is commanded (a staged plan
        # started, a Go-To, an RTH, a Transit, a Hold, the guard's escape) and deliberately does NOT move for a
        # RESUME (the same motion, after a pause) or a re-approach leg (`continuing`), which are that motion still
        # running. The elapsed clock, and only it, is keyed on this; the ETA and the percentage stay keyed on the
        # route's own geometry, because an amendment mid-motion rebases those and must not restart the clock.
        self.run_seq = 0
        # WHAT THE RUN CURRENTLY IN PROGRESS DOES AT ITS END - transient, and rewritten
        # by every command. It is NOT the operator's end-of-plan SETTING: that lives in
        # the mission store and is read via plan_completion(). One field serving both
        # roles is exactly how "End of Plan: RTH" came back as loiter - a Go-To sets
        # loiter (correctly, for a Go-To) and used to clobber the setting with it.
        self.run_completion = "rth"   # complete | loiter | repeat | rth
        self.home = None           # {lat,lon} launch/home point (auto-set on 1st fix)
        # ⚠ THE LAUNCH GRANT LIVES HERE, NOT IN THE PAGE (DEPARTURE_PARADIGM.md R16). A
        # page-local grant is dropped silently by a supervision handover, and the inheriting
        # tab - which never saw the launch - then commands an escape from the berth with
        # nothing in its own UI able to explain it: the reconstruction failure happening live.
        # Published beside `run_seq` and set through a supervisor-gated POST /api/cmd/berth,
        # so a handover or a page reload inherits it with its budget where it was.
        # {at:{lat,lon}, t, by} - ONE instant, never re-derived (R1).
        self.berth = None
        # A selected ROC OWNS home: its arrival point overrides the first-fix launch
        # point, and for a ship (Mothership) it moves every tick, so a running RTH
        # re-targets the boat at it. Injected in main() - see set_home_provider.
        self.home_provider = None      # callable -> {roc_id,name,kind,moving,point} | None
        self.home_release = None       # callable: drop the ROC that owns HOME (reset / spawn)
        self._idle_home_since = None   # when the SIM boat was last seen arriving home and idle (log quiet rule)
        self.home_source = None        # None (first fix / manual) | the active ROC id
        self._rth_follow = False       # True while RTH is chasing a moving home
        self._rth_last_target = None   # last arrival point issued to the link (drift throttle)
        self._rth_params = None        # captured run params (arrival/speed/approach) for the chase
        self._rth_lost_link = False    # the ROC's GPS link died MID-chase; said once per outage
        self._rth_still_roc = None     # the ROC an RTH was planned to while she lay still: chased if she moves (kept
                                       # over a Stop, as the RTH plan is: a Start resumes it; return_home sets it anew)
        self._rth_chasing = None       # the ROC the chase is following (set with _rth_follow)
        self._rth_chase_roc = None     # the ROC a chase was following when a Stop or a Pause ended it: a Start of that
                                       # RTH chases her again, from where she is then (return_home sets it anew)
        # The chase's re-targets as `plan_loaded` records, at most one per CHASE_LOG_S (see _log_chase).
        self._chase_pending = None
        self._chase_logged = None
        self._chase_logged_t = 0.0
        self.link = self.LINK_IDLE
        self.note = "Not connected."
        self.status = {}           # latest telemetry
        self.wp_index = 0
        self.wp_total = 0
        self._misses = 0
        self._frames_seen = False  # has THIS link ever produced a frame (a lost link that never spoke is not in failsafe)
        # THE COMMAND GENERATION. Bumped, under the lock, by every command that changes what the
        # run is doing; the telemetry loop notes it before it asks the link for a frame, and a
        # frame read before a command is never applied after it - see _commanded and _run.
        self._cmd_gen = 0
        # A fault the telemetry loop survived, for the page to show - see _run (review #12).
        self.loop_fault = None
        self._loop_clean_ticks = 0
        self._loop_fault_sites = set()
        # Identity of the current link session. A fresh value on every connect() -
        # and Reset reconnects - so the browser can tell a power-cycle from a resume
        # and drop the stale trail (see checkBoot in asv.html). Starts at BOOT_ID.
        self.boot_id = BOOT_ID
        # Energy override (testing aid): report the pack/tank as full regardless of
        # the real reading, and (in sim) stop the drain/burn. Applies in EVERY mode
        # and to every behavior - see set_energy_override / state().
        self.energy_override = False

    # -- SSE plumbing ------------------------------------------------------ #
    def subscribe(self):
        q = queue.Queue(maxsize=4)
        with self._sub_lock:
            self._subscribers.append(q)
        return q

    def unsubscribe(self, q):
        with self._sub_lock:
            if q in self._subscribers:
                self._subscribers.remove(q)

    def _publish(self, event):
        # ⚠⚠ NOTHING NON-FINITE GOES OUT. `json.dumps` writes a bare `NaN`, which is not
        # JSON - the browser's JSON.parse throws on the whole frame, so one bad number in the
        # 4 Hz stream stops the console updating entirely rather than blanking one field.
        data = json.dumps(finite_only(event))
        with self._sub_lock:
            subs = list(self._subscribers)
        for q in subs:
            try:
                q.put_nowait(data)
            except queue.Full:
                try:
                    q.get_nowait(); q.put_nowait(data)
                except (queue.Empty, queue.Full):     # a second publisher refilled it between the two: this frame is
                    pass                              # lost to that sleeping tab, not raised out of a Stop (finding 16)

    def _push_state(self):
        ev = self.state()
        self._publish(ev)
        if LOG is not None:
            LOG.state(ev)

    # -- connection -------------------------------------------------------- #
    def connect(self, mode, host, port, transport, spawn=None):
        """`spawn` = {"lat":..,"lon":..} places a NEW sim boat there instead of at the
        active vessel's configured spawn - the click-to-spawn path. Ignored for a real
        link. The per-vessel default still lives in vessels/<id>.json - each profile
        carries its own operating area."""
        self.disconnect()
        with self._lock:
            self._mode = mode
            # ⚠ THE SIMULATOR'S WEATHER AND WATER DENSITY GO WITH THE SIMULATOR'S LINK (Andy, asked 2026-12-05: "Stop it
            # on a real link"). Only a simulator link feeds them a fix (_run), but a fix once fed was kept: a console
            # moved from the simulator onto a real link went on reading the buoys and the salinity stations at the
            # simulator's last position every ten minutes, and each new buoy row went into the recording (the `env`
            # record's extra) beside the real vessel's readings. Told HERE, with the mode: on a real link both read
            # nothing and hold nothing, and the next simulator link's first fix starts them afresh. A simulator link
            # after a simulator link (Reset, Spawn, a port or vessel switch) changes nothing in either.
            ENV.set_active(mode == "sim")
            DENSITY.set_active(mode == "sim")
            self._host = host
            self._port = int(port) if port else DEFAULT_VCU_PORT
            if mode == "sim":
                self._link = (SimVcu(float(spawn["lat"]), float(spawn["lon"]))
                              if spawn else SimVcu())
                self.note = "Simulator connected. No hardware in the loop."
            else:
                self._link = RealVcu(host, self._port, transport=transport)
                self.note = "Connecting to VCU %s:%s (%s)..." % (host, self._port, transport)
            # ⚠ THE ENERGY OVERRIDE IS THE CONSOLE'S, SO EVERY NEW LINK IS TOLD (Andy, 2026-11-10: "energy over-ride
            # failed in the running instance"). Only the link in hand when the pill was clicked was told
            # (set_energy_override), and a Reset, a spawn, a port switch and a vessel switch each bring up a FRESH
            # SimVcu holding nothing: state() went on reporting a full pack and the override ON from this console's
            # flag while the simulator drained the real one - 26.5 V to 21.31 V in the 73 minutes after his Reset, under
            # the hull's 23 V alarm, the gauge reading 100 % throughout. Told HERE, under the lock and before the loop
            # starts, so not one tick drains; set_energy_override reads the link under the same lock it writes the
            # flag, so neither order of a click and a reconnect leaves a link untold. tests/run_link_control.py 21-21d.
            self._tell_energy_override(self._link)
            self._link.open()
            if isinstance(self._link, RealVcu):
                self.note = self._link.note
            # ... and SAID on every link it is carried onto (2026-11-10 review: only Reset and Spawn said it - a vessel or
            # port switch and /api/connect were silent, and onto a REAL link, whose gauge then reads full whatever she
            # reports while the page's low-fuel monitor is off). reset() writes its own note after this, and says it there.
            if self.energy_override:
                # joined as a sentence: two of RealVcu.open()'s notes end without a period
                self.note = self.note.rstrip() + ("" if self.note.rstrip().endswith(".") else ".")
                self.note += (" The energy override is still ON." if mode == "sim" else
                              " The energy override is still ON: the gauge reads full whatever she reports, and the "
                              "low-fuel monitor is off.")
            # a fresh link always comes up SAFE
            self.armed = False
            self.estop = False
            self.plan_uploaded = False
            self.run = "idle"
            self.wp_index = self.wp_total = 0
            self._misses = 0
            self._frames_seen = False
            self.loop_fault = None           # it described the previous link's loop
            self._loop_clean_ticks = 0
            # ... and with NO telemetry: status was only ever ASSIGNED on a frame, so
            # the previous link's last fix survived into the new link's life - and a
            # link that never produces telemetry (RealVcu in Phase 0) served the DEAD
            # boat's position to anything that read status, Set-Home included. The new
            # boot_id already tells the browser to drop the old trail; this is the same
            # rule server-side.
            self.status = {}
            # new link session = new identity (a Reset reconnects, so the browser
            # sees the id change and drops the previous trail)
            self.boot_id = "%d-%d" % (os.getpid(), int(time.time() * 1000))
            self.link = self.LINK_IDLE
            # ⚠⚠ A STOP FLAG OF ITS OWN FOR EACH LOOP, AND THE OLD LINK'S FRAMES DROPPED (Andy, 2026-10-13: "spawn means
            # reseting home. review that process"). disconnect() waits 2 s for the old loop to finish the frame it is
            # on, and a frame can take longer - this process has measured large chart JSON holding the GIL 0.5-8.6 s
            # (_json_body_yielding). The flag was SHARED and cleared here, so a loop that outlived the wait was handed
            # the new link's clear flag and ran on beside the new loop; and the frame it was holding - the OLD boat's -
            # was applied after reset() cleared home, which seeded home where the boat no longer was, for good (home is
            # seeded only while empty). Now the old loop keeps its own flag, set, and stops at its next look; and a new
            # link is a command like any other (_commanded): a frame read before it is never applied after it.
            # tests/run_link_control.py 18.
            self._commanded()
            self._stop = threading.Event()
            self._thread = threading.Thread(target=self._run, args=(self._stop,), daemon=True)
            self._thread.start()
        if LOG is not None:
            LOG.event("connect", mode=mode, host=host or None,
                      port=self._port, transport=transport)
        self._push_state()

    def disconnect(self):
        with self._lock:
            self._stop.set()
            t = self._thread
        if t is not None:
            t.join(timeout=2.0)
        if t is not None and LOG is not None:      # only when a link really existed
            LOG.event("disconnect", mode=self._mode)
        with self._lock:
            if self._link is not None:
                try:
                    self._link.set_neutral(); self._link.close()
                except Exception:
                    pass
            self._link = None
            self._thread = None
            self.armed = False
            self.run = "idle"
            self.link = self.LINK_IDLE
            self.note = "Disconnected."
        self._push_state()

    # -- command surface (arming + gates) ---------------------------------- #
    def _require(self, cond, msg):
        if not cond:
            raise VcuProtocolError(msg)

    def _commanded(self):
        """Mark a command that changes what the run is doing. Call it UNDER THE LOCK, in the
        block that commands the link, so the telemetry loop drops any frame it read before it."""
        self._cmd_gen += 1

    def set_home_provider(self, fn, release=None):
        """Inject the ROC tracker's home_intent getter (see main()) and the call that
        RELEASES its home selection. reset() needs the second: a spawn that nulls `home`
        while a ROC still owns it is undone on the next tick."""
        self.home_provider = fn
        self.home_release = release

    def set_armed(self, on):
        with self._lock:
            link = self._link
            self._require(link is not None, "not connected")
            if on:
                self._require(not self.estop, "clear E-STOP before arming")
                self._require(self.link != self.LINK_LOST, self.LINK_LOST_REFUSAL)
                self.armed = True
                self.note = "ARMED. Confirm the RC Autonomy switch (Sw A) is forward."
            else:
                self.armed = False
                self.run = "idle"
                if link:
                    link.set_neutral()
                self._commanded()
                self.note = "SAFE (disarmed)."
        self._push_state()

    @staticmethod
    def _hold_clear(v):
        """The console's certified clear radius around a hold point, or None when it sent
        none. Validated as INPUT here, for the same reason set_home validates a coordinate:
        a non-numeric value would otherwise become a 500 from the dispatch catch-all - the
        handler falling over rather than refusing - and a negative or non-finite one would
        reach the vessel's own arithmetic."""
        if v is None or v == "":
            return None
        try:
            f = float(v)
        except (TypeError, ValueError):
            raise VcuProtocolError("hold_clear_m must be numeric (meters), or absent")
        if not math.isfinite(f) or f < 0.0:
            raise VcuProtocolError("hold_clear_m must be a finite, non-negative number of meters")
        return f

    @staticmethod
    def _coast_from(v):
        """The range at which to stop the prop, or None for a powered approach. Validated
        here for the same reason as _hold_clear: a bad value must be a refusal in words, not
        a 500 from the dispatch catch-all, and must never reach the vessel's arithmetic."""
        if v is None or v == "":
            return None
        try:
            f = float(v)
        except (TypeError, ValueError):
            raise VcuProtocolError("coast_from_m must be numeric (meters), or absent")
        if not math.isfinite(f) or f < 0.0:
            raise VcuProtocolError("coast_from_m must be a finite, non-negative number of meters")
        return f

    def upload(self, route=None, hold_clear_m=None, completion=None):
        """`completion` (sequenced surveys, the hold before a survey, 2026-10-02): the page may ask for ONE end action
        in place of the plan's own - "loiter", and only that: the first part of a plan split at a held survey ends at
        that survey's start, where she station-keeps until the operator's Continue uploads the rest. Anything else is
        refused in words; absent, the plan's End of plan setting applies as it always has."""
        hold_clear_m = self._hold_clear(hold_clear_m)
        if completion is not None and completion != "loiter":
            raise VcuProtocolError("an upload may only ask to LOITER at its end (a hold before a survey), not %r - "
                                   "nothing was uploaded" % (completion,))
        # ⚠ THE PLAN IS READ BEFORE THE ENGINE'S LOCK, NOT UNDER IT (the review of 2026-11-29). The read waits on the
        # plan file's own lock, and a big plan's autosave holds that lock: read under self._lock, every Stop, Hold and
        # telemetry frame queued behind the save - measured, a Stop answered after 2124 ms and the frames stalled
        # 2.09 s. A read that fails is still said AFTER the refusals below, in the order it always was.
        try:
            m, m_err = load_mission(), None
        except MissionUnavailable as e:
            m, m_err = None, e
        with self._lock:
            link = self._link
            self._require(link is not None, "not connected")
            self._require(self.link != self.LINK_LOST, self.LINK_LOST_REFUSAL)
            self._require(self.armed, "ARM before uploading a plan")
            self._require(not self.estop, "clear E-STOP first")
            # ⚠ AN UPLOAD NEVER CHANGES WHAT THE BOAT IS DOING (review #3, 2026-09-14). Under
            # way on a plan it is REFUSED - a plan never swaps beneath a moving boat, and the
            # console's projection of the route ahead would be indexed into the wrong one.
            # Station-keeping or paused, the link STAGES it and the boat carries on until Start.
            self._require(not (self.run == "running" and not self.status.get("holding")),
                          "the vessel is running a plan - Hold or Stop it first; an upload never "
                          "changes what the boat is doing, and Start applies the new plan")
            if m_err is not None:
                raise VcuProtocolError("the plan could not be read, so nothing was uploaded: %s" % m_err)
            # `route` (if given) is the client's ENC-aware run path: the mission
            # waypoints with obstacle-avoidance detours inserted AND the approach
            # from the present position routed clear of land / nogo. Fall back to
            # the raw mission waypoints when no routed plan is supplied.
            wpts = self._sanitize_route(route) if route else (m.get("waypoints") or [])
            self._require(len(wpts) >= 1, "add at least one waypoint first")
            # The saved plan's own waypoints (an upload with no route) meet the same bound.
            self._require(len(wpts) <= ROUTE_MAX_WPTS, too_many_wpts(len(wpts), ROUTE_MAX_WPTS, "saved plan"))
            # a plan run honors the setting - or LOITERS at the start of a held survey (the split upload)
            completion = "loiter" if completion == "loiter" else plan_completion()
            # THE RUN STARTS WITH AN APPROACH, so it is uploaded at the TRANSIT speed. The
            # console's governor re-asserts the right role on the first telemetry frame
            # either way, but starting the boat at the survey speed for a 30-minute transit
            # out is a real cost for the seconds before that frame arrives, and it is the
            # value that shows on the vessel card the instant the plan is uploaded.
            _sp = _norm_speeds(m.get("speeds"), m.get("speed", "survey"))
            link.upload_plan(wpts, m.get("arrival_radius_m", ARRIVAL_DEFAULT_M), _sp["transit"],
                             m.get("approach_radius_m", WP_APPROACH_M), completion=completion,
                             hold_clear_m=hold_clear_m, name="survey")
            # what the link was GIVEN, recorded after the lock (an upload is flown by the NEXT run: Start bumps run_seq)
            plan_rec = {"behavior": "survey", "name": "survey", "arrival_radius_m": m.get("arrival_radius_m", ARRIVAL_DEFAULT_M),
                        "approach_radius_m": m.get("approach_radius_m", WP_APPROACH_M), "speed_key": _sp["transit"],
                        "completion": completion, "hold_clear_m": hold_clear_m, "coast_from_m": None,
                        "staged": bool(link.plan_staged), "run_seq": self.run_seq,
                        "source": "route" if route else "mission", "_route": wpts}
            self.plan_uploaded = True
            self._log_wake("plan uploaded")
            if link.plan_staged:
                # The run in progress keeps its own completion and waypoint count until Start;
                # the staged plan carries its own completion in its own dict, so there is
                # nothing to shadow here - `link.loaded_completion` still reports the RUN's.
                # ⚠ AND THE SENTENCE NAMES WHAT SHE IS ACTUALLY DOING. The gate above admits TWO
                # states - station-keeping OR paused - because `pause()` leaves the link running,
                # so the old wording told a PAUSED operator the boat was carrying on
                # station-keeping, which is not what a paused boat is doing.
                self.note = ("Run plan uploaded (%d waypoints%s, %s) and STAGED: the boat %s "
                             "until Start." % (
                                 len(wpts), " · ENC-routed" if route else "", completion,
                                 "stays paused" if self.run == "paused"
                                 else "carries on station-keeping"))
            else:
                # What the LINK normalized and holds, not what the console asked for.
                self.run_completion = link.loaded_completion
                self.wp_total = len(wpts)
                self.wp_index = 0
                self.note = "Run plan uploaded (%d waypoints%s, %s)." % (
                    len(wpts), " · ENC-routed" if route else "", self.run_completion)
        self._plan_loaded(plan_rec)
        self._push_state()

    # ⚠ WHAT THE LINK WAS ACTUALLY GIVEN GOES INTO THE RECORD, FROM EVERY CALL SITE (2026-11-05). The command record
    # holds the page's BODY; the arrival and approach radii, the speed, the completion and the routes the console
    # built itself (an upload from the saved plan, a hold at her fix, a direct Go-To or RTH, the escape, the chase's
    # targets) were never written anywhere. A `plan_loaded` is built UNDER the lock at each site - upload, _run_route,
    # amend and the RTH chase - and written here, AFTER it: no file I/O, and no hashing of a 20,000-point route, may
    # hold the lock every command and the telemetry loop wait on.
    PLAN_LOG_MAX_PTS = 5000             # a route longer than this is recorded by its digest and length only
    CHASE_LOG_S = 10.0                  # the chase re-targets ~1/s; a record of it at most this often

    def _plan_loaded(self, rec):
        if LOG is None or not rec:
            return
        try:
            rec = dict(rec)
            pts = [[round(float(p["lat"]), 6), round(float(p["lon"]), 6)] for p in (rec.pop("_route", None) or [])]
            rec["n"] = len(pts)
            rec["route_sha"] = hashlib.sha1(json.dumps(pts, separators=(",", ":")).encode("utf-8")).hexdigest()
            if len(pts) <= self.PLAN_LOG_MAX_PTS:
                rec["route"] = pts
            LOG.event("plan_loaded", **finite_only(rec))
        except Exception:               # noqa: BLE001 - the recorder never disturbs the C2 path
            pass

    def _log_chase(self):
        """The RTH chase's latest re-target, at most every CHASE_LOG_S - on the telemetry thread, after its lock. A
        re-target inside the throttle waits here, so the LAST target of a chase is written even when nothing follows."""
        tgt = self._chase_pending
        if tgt is None or LOG is None:
            return
        now = time.time()
        if now - self._chase_logged_t < self.CHASE_LOG_S:
            return
        try:
            prev = self._chase_logged
            moved = (range_bearing(prev["lat"], prev["lon"], tgt["lat"], tgt["lon"])[0] if prev else None)
            self._chase_pending, self._chase_logged, self._chase_logged_t = None, dict(tgt), now
            LOG.event("plan_loaded", behavior="rth_chase", run_seq=self.run_seq,
                      target={"lat": _rec_num(tgt.get("lat"), 6), "lon": _rec_num(tgt.get("lon"), 6)},
                      moved_m=_rec_num(moved, 1))
        except Exception:               # noqa: BLE001
            self._chase_pending = None

    def set_approach(self, m):
        """Live-tune the waypoint approach radius on the connected link (sim).

        ⚠⚠ VALIDATED HERE, BECAUSE IT WAS THE ONE COMMAND INPUT THAT WAS NOT. Every other
        numeric the console takes is checked for finiteness and refused in WORDS; this one went
        straight into `float()` at the endpoint, so a non-numeric radius surfaced as a 500 -
        which kills the handler's session-log entry - and a non-finite one was accepted.

        ⚠ AND NaN GOT PAST THE CLAMP, WHICH IS WHY ACCEPTING IT MATTERED. `clamp` is written
        as two comparisons, `lo if v < lo else hi if v > hi else v`, and EVERY comparison
        against NaN is False - so the clamp returns NaN unchanged. Infinity and negatives clamp
        correctly; NaN alone escapes.

        MEASURED: with the approach radius NaN, a boat driving an 80 m two-leg plan is still at
        waypoint 0 after 120 s. Both arrival tests compare against this number - the along-track
        one and the range one - so she never reaches a waypoint, never holds, and the plan never
        completes. She drives through every waypoint for ever.

        The same trap `set_home` records for coordinates: "a non-finite value reaching HOME does
        not merely set a bad home, it stops the console"."""
        try:
            m = float(m)
        except (TypeError, ValueError):
            raise VcuProtocolError("the approach radius must be a number of meters")
        if not math.isfinite(m):
            raise VcuProtocolError("the approach radius must be a finite number of meters")
        with self._lock:
            if self._link is not None:
                try:
                    self._link.set_approach(m)
                except Exception:
                    pass

    def set_speed(self, key):
        """Live speed change: command the link. NOTHING IS WRITTEN.

        ⚠ THIS USED TO LOAD, EDIT AND SAVE THE WHOLE PLAN FILE, AND SAVE IT FIRST (review #5,
        2026-09-14). `speed` is what the vessel was last told - the console's governor changes it
        several times a minute and the clearance guard overrides it - so it was a plan-file write
        on the hottest command path there is, and on Windows a read in flight made that write fail
        with WinError 5: a 500, and the command never reached the boat (1 in 60 when a speed
        command met a Go-To). The commanded speed is the VESSEL'S (`speed_key` on its telemetry),
        and a Go-To now takes it from the link rather than from the file. `speeds`, the operator's
        three role choices, is still written only by the survey card through save_mission.
        """
        if key not in SPEED_KN:
            named = sorted(k for k in SPEED_KN if not k.isdigit())
            raise VcuProtocolError("unknown speed %r (want a whole knot from %s to %s, or one of %s)"
                                   % (key, SPEED_STEPS_KN[0] if SPEED_STEPS_KN else "-",
                                      SPEED_STEPS_KN[-1] if SPEED_STEPS_KN else "-", ", ".join(named)))
        with self._lock:
            if self._link is not None:
                try:
                    self._link.set_speed(key)
                except VcuProtocolError:
                    raise
                except Exception:
                    pass
            self.note = "Speed: %s - applied live." % speed_txt(key)
        self._push_state()

    def set_berth(self, berth):
        """Latch or drop the launch grant (DEPARTURE_PARADIGM.md R16).

        ⚠ ONE INSTANT, NEVER RE-DERIVED. The caller passes the point and the moment; this
        stores them and nothing else. A berth that the server recomputed from the boat's
        CURRENT position would follow her out of the slip and certify whatever she reached,
        which is precisely the license R1 exists to withhold.
        """
        with self._lock:
            self.berth = berth
            # `note` is in SALIENT, so writing it here is what puts the latch and the
            # drop into the session recording as their own snapshots.
            self.note = "launch grant " + ("dropped" if berth is None else "latched")

    def set_energy_override(self, on):
        """Energy override (testing aid): report the pack/tank as full regardless of
        the real reading, and - in sim - stop the drain/burn. Applies in EVERY mode and
        to every behavior, mission running or not: it just forces the energy the console
        sees (battery voltage or fuel tank, whichever the vessel uses). Not gated on
        connection or mode. It is the CONSOLE's setting, not the link's: it outlives the
        link, and connect() tells every new one (_tell_energy_override)."""
        on = bool(on)
        with self._lock:
            self.energy_override = on
            # told UNDER the lock that wrote the flag (it was told after the lock was dropped): connect() tells a new
            # link under the same lock, so a click and a reconnect - or two clicks - in either order leave the flag
            # and the link in hand agreeing
            if self._link is not None:
                self._tell_energy_override(self._link)
            self.note = ("Energy override ON - reporting full (all modes)." if on
                         else "Energy override OFF - actual energy reported.")
        self._push_state()

    def _tell_energy_override(self, link):
        """Tell `link` the console's energy override (the simulator holds its pack/tank at full and stops the
        drain; a real link has nothing to hold). The ONE call, for the pill (set_energy_override) and for every new
        link (connect) - two were how a fresh link came up untold."""
        try:
            link.set_unlimited_energy(self.energy_override)
        except Exception:               # noqa: BLE001 - a link that cannot be told changes nothing the console reports
            pass

    def set_energy_level(self, level):
        """REHEARSAL, SIMULATOR ONLY (2026-10-11): put the sim's tank (liters) or pack (volts) at `level`, so the
        page's fuel monitor can be brought to its RTH point on purpose - the alert and the shift to RTH rehearsed in
        a minute, not after hours of running. A real link reports its own level and has nothing to set; the energy
        override reports a full tank whatever is set, so it must be off."""
        with self._lock:
            link = self._link
            self._require(self._mode == "sim" and link is not None,
                          "setting the fuel is a simulator rehearsal - a real link reports its own")
            self._require(not self.energy_override,
                          "turn the energy override off first - it reports a full tank whatever is set")
        link.set_energy_level(level)
        with self._lock:
            self.note = "Sim energy set to %s %s (rehearsal)." % (round(float(level), 2),
                                                                 "L" if POWER_TYPE == "fuel" else "V")
        self._push_state()

    def start(self, release=False):
        with self._lock:
            link = self._link
            self._require(link is not None, "not connected")
            self._require(self.link != self.LINK_LOST, self.LINK_LOST_REFUSAL)
            self._require(self.armed, "ARM before starting")
            self._require(self.plan_uploaded, "upload a run plan first")
            self._require(not self.estop, "clear E-STOP first")
            # ⚠ AND A CONSOLE-SIDE STAND-DOWN IS NOT RESUMED BY WHOEVER ASKS FIRST (2026-11-02). Every automatic
            # resume in the page - the AIS return, the held-survey resume, a passage section - is this same POST,
            # so the console cannot tell a human's Continue from a page's bookkeeping. The release flag can: the
            # standing SUPERVISION LOST alert on the chart is the only thing that sends it, which puts the undo
            # in the one place that explains what happened.
            # ⚠⚠ AND THE GATE IS KEYED ON `run == "paused"`, WHICH IS THE WHOLE POINT. The latch alone would be a
            # flag with six other writers to audit - connect, disconnect, disarm, stop, estop, _link_lost all
            # abandon the run - and a gate keyed on a flag those six do not clear refuses a Start the operator is
            # entitled to the first one of them I missed. The stand-down IS a pause; the moment she is anything
            # else, every one of those paths has already taken the run away and there is nothing to refuse.
            self._require(not (self.supervisor_held and self.run == "paused") or release,
                          self.SUPERVISOR_HELD_REFUSAL)
            # ⚠ A RESUME IS THE SAME RUN, AND KEEPS ITS NAME (review #8). Every Start used to rename
            # the run "survey" - so a paused ESCAPE or HOLD came back as a chainable run, and the
            # page chains the end-of-plan Return-to-Home from a survey that is holding: straight
            # back toward whatever the escape had just steered clear of. A staged plan is a new run.
            resuming = self.run == "paused" and not link.plan_staged   # read BEFORE start() clears it
            # ⚠ A START WHILE SHE RUNS, WITH NOTHING STAGED, CHANGES NOTHING (the review of 2026-11-29). It was taken: the
            # run renumbered ("Survey started" again, run_seq + 1), a frame pushed at waypoint 0, and the link's leg begun
            # afresh from where she was. The page grays Start while she runs; any other caller is told, and nothing moves.
            if self.run == "running" and not link.plan_staged:
                self.note = "Already running - Start changes nothing (Pause or Stop first, or upload a new plan)."
                return
            # ⚠ SPENT ON EVERY START THAT GETS THROUGH, released or not, so the latch can never go stale. The gate
            # above is keyed on `run == "paused"`, so a Start after a Stop passes it without a release - and a flag
            # left set there would refuse the operator's NEXT ordinary pause-and-continue for no reason at all.
            self._clear_supervisor_hold()
            link.start()
            self.run = "running"
            self._commanded()
            self._log_wake("start")
            # ⚠⚠ THE RUN'S IDENTITY IS THE LOADED PLAN'S, read back AFTER link.start() has
            # applied any staged plan. Not remembered from the upload, and not derived from
            # `plan_staged`: `_apply_plan`'s first line is `self._staged = None`, and it runs
            # INSIDE stop(), estop() and set_neutral() - so a halt that consumed a staged plan
            # destroys the console's only evidence in the very call that installs the plan.
            #
            # MEASURED before this: an escape, then Stop, then Start left `behavior` "survey" on
            # the escape's own one-waypoint plan (wp 1/1), holding at the escape point. That
            # handed the page a CHAINABLE name for the guard's own maneuver, so the end-of-plan
            # Return-to-Home chain fired a return from a point chosen only to be clear of a
            # hazard - the Eastport shape the whitelist exists to prevent - and it re-derived
            # `run_completion` from nothing, leaving it describing the run the Stop had canceled.
            #
            # A RESUME KEEPS ITS NAME BY CONSTRUCTION: it applies no plan, so these two reads
            # return what was already loaded. `resuming` no longer guards the name at all - it
            # does its one real job, which is not bumping `run_seq`.
            self.behavior = link.loaded_name
            self.run_completion = link.loaded_completion
            if not resuming:
                self.run_seq += 1          # a staged plan is a new motion; a resume is the old one carrying on
                # ⚠⚠ THE FRAME PUSHED BELOW MUST DESCRIBE THE PLAN JUST APPLIED (2026-09-27). `self.status` is
                # the last TICK's telemetry, and with a staged plan applied it still read the old hold's
                # `wp 1/1, holding` beside the new run's chainable name - one tick before the vessel had
                # flown a meter of the new plan. On Andy's console at New Castle the held resume's Start
                # was answered 7 ms later by the page's "End of plan - chaining Return-to-Home", and she
                # went home instead of back to line 4. The tick overwrites these fields on its next pass;
                # until then the frame says what the command did: index zero of the new plan, not holding.
                total = getattr(link, "plan_total", None)
                if total is not None:
                    st = dict(self.status or {})
                    st.update({"wp_index": 0, "wp_total": int(total), "holding": False,
                               "hold_wants_route": False, "running": True, "paused": False})
                    self.status = st
                    self.wp_index, self.wp_total = 0, int(total)
            if resuming:
                self.note = "Resumed."
            else:
                # The run says what it IS. An unnamed plan says so rather than claiming to be a
                # survey; the survey wording is byte-identical to what it was.
                noun = {"survey": "Survey", "search": "Search", "goto": "Go-To",
                        "rth": "Return-to-Home", "hold": "Station-keep",
                        "transit": "Transit", "escape": "Escape"}.get(self.behavior,
                                                                      "Run (plan not named)")
                self.note = noun + {"complete": " started.",
                                    "loiter": " started (will loiter / station-keep at the end).",
                                    "repeat": " started (will repeat the route).",
                                    "rth": " started (will Return-to-Home at the end)."}.get(
                                        self.run_completion, " started.")
        self._push_state()

    # -- generalized behaviors (route + station-keep) ---------------------- #
    def _run_route(self, route, behavior, note, hold_clear_m=None, coast_from_m=None, continuing=False, gate=None):
        """Arm-gated: push a behavior route to the link and run it, holding at the
        end. Shared by Go-To / Return-to-Home / Hold / Transit / the routed re-approach.
        `hold_clear_m` is the console's certified clear disc around the end point (see
        SimVcu's station-keep branch); None keeps the vessel's direct re-approach.
        `coast_from_m` is the range left along the route at which to stop the prop and
        come in on the drift (coast.js solved it); None powers in exactly as before.
        `continuing` marks a leg of the run in progress (the re-approach): refused unless that
        run is still under way, and checked here, under the lock, so a Stop that lands between
        the caller's own gates and this upload cannot be overtaken by it. `gate` (the re-approach's)
        is asked here too, under the lock, and answers the behavior to run under: see reapproach()."""
        hold_clear_m = self._hold_clear(hold_clear_m)
        coast_from_m = self._coast_from(coast_from_m)
        with self._lock:
            link = self._link
            self._require(link is not None, "not connected")
            self._require(self.link != self.LINK_LOST, self.LINK_LOST_REFUSAL)   # every motion: goto, rth, hold, transit, escape, reapproach
            self._require(self.armed, "ARM before commanding the boat")
            self._require(not self.estop, "clear E-STOP first")
            self._require(not continuing or self.run == "running",
                          "the run is not under way (%s) - a re-approach only continues a run in "
                          "progress; resuming or restarting it is the operator's" % self.run)
            if gate is not None:
                behavior = gate()                    # the re-approach's own gates, after anything that held the lock
            # The last good plan settings, never a file read that could fail a Go-To, a hold or
            # the escape - and the speed the vessel is ACTUALLY running, not a copy of it on disk.
            m = mission_params()
            speed = getattr(link, "speed_key", None) or m.get("speed", "survey")
            link.upload_plan(route, m.get("arrival_radius_m", ARRIVAL_DEFAULT_M), speed,
                             m.get("approach_radius_m", WP_APPROACH_M), completion="loiter",
                             hold_clear_m=hold_clear_m, coast_from_m=coast_from_m,
                             name=behavior)
            link.start()
            self._commanded()
            self.plan_uploaded = True
            # goto/rth/hold/transit always station-keep at their own endpoint. This is
            # the RUN's completion only - the operator's end-of-plan setting is untouched.
            # ⚠ ONE SOURCE: `self.behavior` and `self.run_completion` are assigned from
            # `link.loaded_*` and nowhere else, so grepping those two assignments is the whole
            # audit. Here the link was handed this plan and started on it one line above, under
            # the same lock, so the read-back IS the value just stamped - passed through the
            # link's own normalizer, which is what stops an unrecognized behavior string
            # reaching the page's chainable whitelist as a live name.
            self.run_completion = link.loaded_completion
            self.wp_total = len(route)
            self.wp_index = 0
            self.run = "running"
            self._log_wake("route: " + str(behavior))
            if not continuing:
                self.run_seq += 1          # a re-approach is this motion still running, not another one
            # ⚠⚠ AND THE LAST FRAME'S `holding` IS NOW A FACT ABOUT WHERE SHE WAS. Dropping
            # the frame read ACROSS this command is only half of it: the frame already
            # APPLIED describes the station-keep this command has just ENDED, and
            # reapproach()'s gate - `self._require(bool(st.get("holding")), ...)` - reads
            # exactly that copy. So for up to two ticks a re-approach arriving behind the
            # guard's escape passed "the vessel is station-keeping" and drove the boat back
            # to the hold point the escape had just steered it clear of.
            #
            # State an event has invalidated is not state - the same rule connect() applies
            # when it clears status for a new link. Rebound rather than mutated in place,
            # because the telemetry loop publishes this dict by reference.
            if self.status.get("holding"):
                self.status = dict(self.status, holding=False)
            self.behavior = link.loaded_name        # see the completion read-back above
            self.note = note
            plan_rec = {"behavior": self.behavior, "name": behavior, "arrival_radius_m": m.get("arrival_radius_m", ARRIVAL_DEFAULT_M),
                        "approach_radius_m": m.get("approach_radius_m", WP_APPROACH_M), "speed_key": speed,
                        "completion": "loiter", "hold_clear_m": hold_clear_m, "coast_from_m": coast_from_m,
                        "staged": False, "run_seq": self.run_seq, "continuing": bool(continuing), "_route": route}
        self._plan_loaded(plan_rec)
        self._push_state()

    @staticmethod
    def _sanitize_route(route, limit=None):
        """Validate a client-supplied waypoint route (ENC-aware detour path) into a
        clean list of {lat,lon} floats. Raises if malformed - the Engine never
        forwards an unvetted route to the link.

        ⚠ NOR A PART OF ONE (review #9). This kept the first 1000 waypoints and dropped the rest:
        HTTP 200, `wp_total` 1000, and a survey that ended wherever waypoint 1000 fell - which is
        also where an end-of-plan Return-to-Home would have fired. See ROUTE_MAX_WPTS."""
        limit = ROUTE_MAX_WPTS if limit is None else limit
        if not isinstance(route, list) or not route:
            raise VcuProtocolError("empty or malformed route")
        if len(route) > limit:
            raise VcuProtocolError(too_many_wpts(len(route), limit))
        out = []
        for p in route:
            try:
                lat, lon = float(p["lat"]), float(p["lon"])
            except (TypeError, KeyError, ValueError):
                raise VcuProtocolError("route waypoint missing numeric lat/lon")
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                raise VcuProtocolError("route waypoint out of range")
            out.append({"lat": lat, "lon": lon})
        return out

    def go_to(self, lat, lon, route=None, hold_clear_m=None, coast_from_m=None):
        # route (if given) is the client's ENC-aware detour path ending at the point;
        # else drive straight to the point (honest degrade when no nogo model).
        # ⚠⚠ THE DIRECT POINT GOES THROUGH THE SAME VALIDATOR AS A ROUTE. The SAME coordinate
        # was refused inside a `route` and accepted as a bare lat/lon - `float()` alone takes
        # inf, nan and 1e12 happily. A nan reaching the plan makes every /api/state body and
        # every SSE frame invalid JSON, which the page cannot parse, so the console goes
        # TELEMETRY STALE with no way back short of a restart. `route or [...]` keeps the
        # existing truthiness exactly - an empty route still falls through to the point - and
        # the `note` below reads `route`, not `r`, so both Go-To sentences are unchanged.
        r = self._sanitize_route(route or [{"lat": lat, "lon": lon}])
        note = ("Go-To: following the ENC-aware route to the point (%d wpts), will station-keep on arrival." % len(r)
                if route else "Go-To: driving to point, will station-keep on arrival.")
        self._run_route(r, "goto", note, hold_clear_m, coast_from_m)

    def escape(self, lat, lon, hold_clear_m=None):
        """The in-extremis clearance guard's OWN maneuver (guard.js escapeCourse, the helm
        rung of clearanceGuard in the page) - never the operator's, and kept structurally
        distinct from go_to() for exactly one reason: `behavior` is "escape", not "goto",
        so its arrival can never be mistaken for an ordinary commanded run.

        An escape that looked like a Go-To used to arrive, hold, and - because the operator's
        standing end-of-plan setting is still "rth" - immediately re-fire the chained
        Return-to-Home, sending the boat straight back toward whatever it had just been
        steered clear of. Measured live, 2026-09-03, at Eastport: escape at 74.8 s, chained
        RTH at 83.9 s, a second escape at 86.9 s - the safety intervention and its own
        undoing, on repeat. The chain-fire condition and rthPending() in the page both
        refuse to act on behavior "escape"; see tests/end_action.js 5b/16b and tests/escape_chain.py.

        Taking the helm is meant to buy the operator's attention, not hand the console
        straight back to whatever was already running - so this holds at the escape point
        and waits. Nothing here re-arms automatically; the operator re-commands."""
        # The same validator, for the same reason as goto above - and it matters more here:
        # this is the safety rung's own command, issued without an operator in the loop.
        r = self._sanitize_route([{"lat": lat, "lon": lon}])
        self._run_route(r, "escape",
                        "In extremis: steered clear. Holding here - the end-of-plan return "
                        "does not chain from an escape; re-command when ready.", hold_clear_m)

    def transit(self, route, hold_clear_m=None, coast_from_m=None):
        # Follow a single- or multi-segment transit line (ENC-aware route from the
        # client), station-keeping at the end. Independent of any survey plan. Like Go-To and
        # RTH it may come in on the drift (`coast_from_m`, 2026-10-08): its end is a hold too.
        r = self._sanitize_route(route)
        self._run_route(r, "transit",
                        "Transit: following the route (%d wpts), will station-keep at the end." % len(r),
                        hold_clear_m, coast_from_m)

    def hold(self, hold_clear_m=None):
        st = self.status
        if st.get("lat_deg") is None:
            raise VcuProtocolError("no position fix to hold at")
        self._run_route([{"lat": st["lat_deg"], "lon": st["lon_deg"]}], "hold",
                        "Hold: station-keeping at present position.", hold_clear_m)

    def reapproach(self, route, hold_clear_m=None, run_seq=None):
        """The ROUTED way back onto station, supplied by the console when the vessel reports
        it has been set beyond the water certified clear around its hold point
        (`hold_wants_route` on the telemetry - see SimVcu's station-keep branch).

        IT KEEPS THE BEHAVIOR. A Go-To would do the same driving, and would also rename a
        boat holding at HOME after a Return-to-Home as a "goto" on every card - the run is
        still the run it was; this is a leg of it. Gated on the vessel actually HOLDING,
        because outside that state a route arriving here is a command nobody gave.

        ⚠ AND ON THE RUN STILL BEING UNDER WAY (review #8), because the vessel's own flag is not
        enough: the simulator's `holding` survived Stop, E-STOP and a disarm, and a real vessel
        may go on reporting its last station-keeping state - so a re-approach from a stale frame
        restarted a boat the operator had just stopped. A PAUSED run is not under way either:
        a re-approach would un-pause it, and resuming is the operator's. See `continuing`.

        ⚠⚠ AND ITS GATES ARE ASKED AGAIN UNDER THE LOCK (2026-11-16, the adversarial review of the
        chain's re-arm, measured on a throwaway console). These read `holding` and the run's behavior
        BEFORE the lock, so a re-approach that reached the console while another command held it -
        the end-of-plan Return-to-Home, its upload slowed as a real link's is - waited, then ran
        after it: its route over the RTH's, her run still numbered the RTH's, labeled with the
        behavior read before it ("rth 200, reapproach 200 -> goto ... holding 55.8 m from home, at
        the plan's end"). The far way home was lost with it. `gate` asks them again where nothing
        can land between it and the upload (_run_route): she is still station-keeping (a command
        that ran first ended that), she is still on the run the way back was planned on - `run_seq`,
        from the frame the console read (every commanded motion moves it; a re-approach does not;
        absent, from an older page, it is not asked) - and the behavior is the one read there."""
        st = self.status
        self._require(bool(st.get("holding")), "the vessel is not station-keeping")
        self._require(not self._rth_follow, "a moving home is re-targeted by the chase, not here")
        if run_seq is not None and (isinstance(run_seq, bool) or not isinstance(run_seq, int)):
            raise VcuProtocolError("run_seq must be the run's number (an integer), or absent")
        r = self._sanitize_route(route)

        def gate():
            self._require(bool(self.status.get("holding")), "the vessel is not station-keeping")
            self._require(run_seq is None or run_seq == self.run_seq,
                          "she has been commanded since the frame this re-approach was planned on (run %s, now %s)"
                          " - the way back was for a motion she is no longer on" % (run_seq, self.run_seq))
            return self.behavior
        self._run_route(r, None,
                        "Set off station - re-approaching on a routed path (%d wpts)." % len(r),
                        hold_clear_m, continuing=True, gate=gate)

    def hold_clear(self, hold_clear_m=None, note=None):
        """THE HOLD DISC, RE-CERTIFIED WHILE SHE HOLDS (Andy, 2026-09-30, item 7 of his list: "Re-checking the hold disc
        when a contact moves in. It's checked only when the command is sent.").

        `hold_clear_m` is the disc round the hold point inside which the vessel drives a STRAIGHT chord back to it -
        clear by construction, because the console measured nothing in it - and it was certified once, when the hold was
        commanded. A contact that moors inside it afterwards, or a falling tide that dries a bank into it, left her
        driving straight back through water that was no longer clear. The page re-measures the disc while she holds
        (holdDiscTick) and sends the new radius here. The hold POINT, the plan and the run are untouched: only the radius
        she may drive straight within changes, and beyond it she takes the way off and asks for a routed way back.

        Gated as the re-approach is - armed, not e-stopped, the run under way, the vessel station-keeping, not chasing a
        moving home - because a disc for a boat that is not holding is a number nothing reads."""
        m = self._hold_clear(hold_clear_m)
        self._require(m is not None, "hold_clear_m is required: the radius of the certified clear disc, in meters")
        with self._lock:
            link = self._link
            self._require(link is not None, "not connected")
            self._require(self.link != self.LINK_LOST, self.LINK_LOST_REFUSAL)
            self._require(self.armed, "ARM before commanding the boat")
            self._require(not self.estop, "clear E-STOP first")
            self._require(self.run == "running", "the run is not under way (%s)" % self.run)
            self._require(bool(self.status.get("holding")), "the vessel is not station-keeping")
            self._require(not self._rth_follow, "a moving home is re-targeted by the chase, not here")
            link.set_hold_clear(m)
            self._commanded()                  # a frame read before this carries the old disc: drop it
            self.note = "Hold disc re-certified: %.1f m clear round the hold point%s." % (
                m, (" - " + str(note)[:200].rstrip(".")) if note else "")
        self._push_state()

    def amend(self, route, note=None):
        """Deviate the RUNNING plan: replace its unflown remainder, keep everything else.

        The clearance guard's `edge` rung (guard.js edgeAround, clearanceGuard in the page).
        Andy, 2026-09-04: *"Investigate forcing slight deviations in a given track to prevent
        holds when there is still plenty of available water away from the nogo."*

        IT KEEPS THE BEHAVIOR AND THE RUN, for the same reason reapproach() does: a Go-To
        would do the same driving and would rename a survey a "goto" on every card. This is
        not a new command, it is the same command with a few meters taken out of it - and a
        deviation that re-labeled the run would also re-arm the end-of-plan chain, which is
        the trap the in-extremis escape was rebuilt to avoid.

        ⚠ GATED ON AN UNDER-WAY, NON-HOLDING PLAN. A route arriving while the boat is
        station-keeping or stopped is a command nobody gave, and the vessel says so rather
        than quietly accepting it: `amend_plan` refuses the same case a second time, so the
        seam cannot leak if this gate is ever loosened.

        ⚠⚠ AND PAUSED COUNTS AS UNDER WAY, BECAUSE THE CONSOLE ITSELF IS THE CALLER. This
        gate read `run == "running"` and refused the operator's own Resume: `resumeRun`
        rewrites the remainder to back the hull down the line BEFORE it presses Start, and
        the page states that ordering as its own deliberate decision - "amend_plan needs a
        RUNNING plan and pause leaves `_running` true while stopping the prop, so the
        remainder can be rewritten before anything moves. Resuming first would give the boat
        a frame or more of the OLD plan."

        The page's premise is about the LINK's flag, and it is correct: pause leaves
        `_running` true. This gate is the ENGINE's, added later, and the two disagreed about
        what running means. Measured in-process on a paused boat: `amend_plan` ACCEPTED and
        `Engine.amend` answered 409 "the vessel is not running a plan", so the backtrack was
        dead and the operator read "could not amend the plan … resumed where it lay" instead
        of the overlap the feature promises.

        The link's gate is untouched and still refuses a stopped, idle, holding or
        fully-flown plan - and nothing moves until Start, so widening this one cannot put
        way on a hull: an amendment to a paused boat adds NO THRUST to her.

        ⚠ "NO THRUST" IS NOT "NO MOTION", and the difference cost a blocked commit. The
        measurement that first stood here - "leaves her at 0.00 m and ~0.06 kn" - was taken
        on slack water and then read as a property of this gate. A paused hull is still IN
        the stream: pause leaves `_running` true, the summed set is integrated, and her
        speed over the GROUND is the weather's number rather than this gate's. Measured
        2026-09-22 on the same sequence: 0.80 m and 0.64 kn against a published set of
        0.64 kn - the SAME number, which is what being set rather than driven looks like.
        tests/amend_plan.py 15b asks it that way now."""
        # ARM FIRST, THEN E-STOP, THEN THE RUN - the same order _run_route uses. Ordering
        # matters to the OPERATOR, not to the logic: whichever gate answers is the sentence
        # they read, and "ARM before commanding the boat" is more use to someone who has not
        # armed than "the vessel is not running a plan" would be.
        self._require(self.armed, "ARM before commanding the boat")
        self._require(not self.estop, "clear E-STOP first")
        # ⚠⚠ AND A PAUSED BOAT WITH A PLAN STAGED IS NOT A CONTINUATION. `Engine.start`
        # already draws exactly this line - `resuming = self.run == "paused" and not
        # link.plan_staged` - and the amend gate has to draw it too, because the console
        # deliberately keeps Upload enabled while paused ("the plan is STAGED, and Start
        # stays live for it") and routes Start-while-paused into `resumeRun`. So
        # pause -> upload a revised plan -> Start is a supported sequence, and resumeRun
        # posts its backtrack amendment against the plan being ABANDONED.
        #
        # Accepting it would be worse than refusing it: `start()` applies the staged plan
        # and throws the amendment away, but the page reads the 200 as truth - it splices
        # `runRoute` and says "backed up NN m so the coverage overlaps" when nothing backed
        # up at all. Measured on a live console: amend accepted 1/3 -> 1/6, then Start gave
        # wp 0/5 while the page drew six waypoints. `guardTrack` projects the clearance
        # ladder along that array, so this is the chart-vessel divergence review #7 recorded
        # at the edge rung - re-opened through the resume door. Found by an adversarial
        # re-read of this very fix, after it was committed.
        link0 = self._link
        staged = bool(link0 is not None and link0.plan_staged)
        self._require(self.run == "running" or (self.run == "paused" and not staged),
                      "a new plan is staged - Start flies that, so there is no remainder to "
                      "amend" if staged and self.run == "paused"
                      else "the vessel is not running a plan")
        st = self.status
        self._require(not st.get("holding"), "the vessel is station-keeping, not running a plan")
        r = self._sanitize_route(route)
        with self._lock:
            link = self._link
            self._require(link is not None, "not connected")
            at = link.amend_plan(r)
            # ⚠⚠ THE REPLY SAYS HOW LONG THE PLAN ABOARD NOW IS (2026-10-06, the review of the Little
            # Bay fix, findings LT-1 and LT-4). The link splices at ITS live index and says which, so
            # the plan is that prefix plus this amendment and its length is a fact, not a guess: it
            # used to be read back on the next tick, and the frame this call pushed carried the OLD
            # count for one tick. The console needs the count NOW: it planned the tail at the index
            # it read from its last frame, the vessel splices at its live one, and when she advanced
            # a waypoint in between the console's drawn route was one shorter than the plan aboard
            # for the rest of the motion - and its guard projects no route whose length is not the
            # plan's. From the count in this reply the console splices where the boat did
            # (asv.html spliceAt). The index itself stays the tick's to report.
            if isinstance(at, int) and at >= 0:
                self.wp_total = at + len(r)
            # A frame read across this command carries the pre-amend count and position: dropped,
            # as for every other command that changes what the run is doing (see _run_loop).
            self._commanded()
            self.note = note or ("Deviation: the remaining track was amended (%d wpts) to keep clear." % len(r))
            # the route REPLACES the plan aboard from `splice_at` on (the link's live index), the rest of it kept
            plan_rec = {"behavior": self.behavior, "name": "amend", "staged": False, "run_seq": self.run_seq,
                        "splice_at": at if isinstance(at, int) and not isinstance(at, bool) else None,
                        "wp_total": self.wp_total, "_route": r}
        self._plan_loaded(plan_rec)
        self._push_state()

    def set_home(self, lat=None, lon=None):
        """Set HOME at an explicit point, or at the vessel's present position.

        TWO SOURCES FOR ONE FIELD, AND THEY FAIL DIFFERENTLY - which is why the branches
        below stay separate rather than merging. Until 2026-08-08 a supplied position was
        DISCARDED and only the live fix was ever used; the operator asked for the chart's
        right-click point to set HOME, so an explicit lat/lon is now honored.

        WHAT THAT CHANGES, stated plainly because RETURN-TO-HOME DRIVES TO HOME: an
        explicit point is OPERATOR INPUT landing in a field the vessel will later be sent
        to, and nothing here has checked it against the chart. Two things carry that
        weight instead - the CLIENT warns when the chosen point sits inside the keep-out
        model, and RTH still refuses a route it cannot plan clear. This layer validates it
        as INPUT - numeric, and on the globe, which rejects inf and NaN along with anything
        else out of range because every comparison against NaN is false - and that is all a
        coordinate can honestly be checked for here. It is not cosmetic: a non-finite value
        reaching HOME does not merely set a bad home, it stops the console (see the mutation
        note in tests/home_spawn.py).

        WHAT IT DOES NOT CHANGE: the present-position path keeps BOTH of its guards, and
        they still catch DIFFERENT lies. Without the link check, Set-Home after a
        disconnect "succeeded" - reading the DEAD boat's last fix out of self.status and
        reporting "Home set to present position" about a boat that no longer existed. The
        fix guard stays for a link that is up but has not fixed yet (a real link in Phase 0
        produces no telemetry at all; see connect(), which clears self.status so the
        previous boat's fix cannot stand in). An explicit point is immune to both by
        construction - it never came from telemetry - but still needs a link, because
        setting HOME is commanding where the vessel will return to.
        """
        with self._lock:
            self._require(self._link is not None, "not connected")
            given = (lat is not None) + (lon is not None)
            if given == 1:
                # Half a coordinate is a MALFORMED REQUEST, not an instruction to fall
                # back to the present position. Quietly setting HOME somewhere other than
                # the caller named is the substitution this whole method exists to avoid.
                raise VcuProtocolError("home needs both lat and lon, or neither")
            if given == 0:
                # ⚠ AND NOT FROM A LINK THAT IS LOST (the review of 2026-11-29): the fix in hand is the last one before the
                # link went, and she has moved since - measured 1.5-16.9 m off where she was. A point on the chart is
                # still taken (it never came from telemetry).
                self._require(self.link != self.LINK_LOST,
                              "the link is lost - her last fix is not where she is now: set home at a point on the chart, "
                              "or at her position once the link is back")
                st = self.status
                if st.get("lat_deg") is None:
                    raise VcuProtocolError("no position fix to set home")
                self.home = {"lat": st["lat_deg"], "lon": st["lon_deg"]}
                self.note = "Home set to present position."
            else:
                try:
                    hlat = float(lat)
                    hlon = float(lon)
                except (TypeError, ValueError):
                    raise VcuProtocolError("home needs a numeric lat/lon")
                # ONE range guard, and it covers non-finite values too: inf, -inf and nan
                # all make this comparison False (every nan comparison is), so they are
                # refused here. An isfinite() check alongside it was written first and
                # SURVIVED its own mutation - nothing could reach it that this line did not
                # already reject - so it went. The local guard above matters for a
                # different reason: _dispatch_post has a catch-all that would turn a bare
                # float() failure into a 500, which is the handler falling over rather than
                # refusing, and the session log records the difference.
                if not (-90.0 <= hlat <= 90.0 and -180.0 <= hlon <= 180.0):
                    raise VcuProtocolError("home lat/lon out of range")
                self.home = {"lat": hlat, "lon": hlon}
                self.note = "Home set to the chosen point."
        self._push_state()

    def pause(self, why=None, supervisor_held=False):
        """⚠ `why` AND THE LATCH ARE SET INSIDE THE SAME LOCK AND ONE STATE FRAME (2026-11-02). The supervision
        stand-down is a pause, and two things have to be true of it that are not true of the operator's own:
        the operator must be told WHICH pause this was - setting `note` afterwards would publish "Paused (next
        waypoint held)" first and the reason on a later frame, and the first of the two is the one a page
        catches - and it must LATCH, because this file's rule from line 34 is that we never auto-resume. A page
        coming back must not start her; the operator presses Continue, having seen why she stopped.
        Every other caller passes neither argument and reads exactly as before.
        ⚠ THE LINK IS TOLD FIRST AND NOTHING IS LATCHED IF IT REFUSES, which is _link_lost's ordering. A RealVcu
        raises for pause (RealVcu._blocked), so on a real link the stand-down can only be SAID - and a latch that
        refused the operator's Start for a boat that was never stopped would be the worst of both."""
        with self._lock:
            link = self._link
            self._require(link is not None, "not connected")
            if link:
                link.pause()
            self.run = "paused"
            if supervisor_held:
                self.supervisor_held = True
                self.supervisor_held_t = time.time()
                self.supervisor_held_why = why or ""
            self._commanded()
            self.note = why or "Paused (next waypoint held)."
        self._push_state()

    def run_route(self):
        """The plan the vessel HOLDS, for a page that did not upload it. Served by /api/run_route.

        ⚠ BOTH COUNTS ARE RETURNED AND NEITHER IS TRUSTED OVER THE OTHER. `wp_total` is this console's mirror of
        the vessel's own telemetry; `len(route)` is the link's array. They agree in every ordinary case, and when
        they do not the page must adopt nothing - that disagreement is exactly what indexedRoute's length test
        exists to catch, and a page that adopted the shorter array would measure the wrong water confidently.
        `staged` says a plan is loaded but not yet started, so its waypoints are NOT what her index counts into."""
        with self._lock:
            link = self._link
            pts = [dict(p) for p in (getattr(link, "plan_points", ()) or ())] if link is not None else []
            return {"route": pts, "wp_total": self.wp_total, "wp_index": self.wp_index,
                    "behavior": self.behavior, "run": self.run, "run_seq": self.run_seq,
                    "staged": bool(link is not None and getattr(link, "plan_staged", False))}

    def _clear_supervisor_hold(self):
        """Called under the lock by every path that abandons or re-authorizes the run. The latch is NOT a
        second E-STOP: a Stop, an E-STOP or a disarm has already taken the run away, so holding it after
        them would only refuse the operator a Start she is entitled to."""
        self.supervisor_held = False
        self.supervisor_held_t = None
        self.supervisor_held_why = ""

    def stop(self):
        with self._lock:
            link = self._link
            self._require(link is not None, "not connected")
            if link:
                link.stop()
            self.run = "stopped"
            self._commanded()
            self.note = "Stopped - run plan aborted."
        self._push_state()

    def set_estop(self, on):
        # ⚠ THE VESSEL IS TOLD FIRST, AND WHAT IT SAID DECIDES WHAT THE CONSOLE SHOWS (review #27, 2026-09-15). The flag
        # was set before the link was commanded, so a link that refused - the real VCU link refuses every command
        # today - left `estop` saying whatever was asked: a LATCH showed E-STOP with the console still armed and the
        # run still under way (the disarm below the raise never ran), and a RELEASE cleared the flag on a boat nobody
        # had released. Now a latch holds on the console whatever the link did - disarmed, idle, the flag set - and
        # says the vessel did not take it; a release clears the flag only when the vessel has taken it. The refusal
        # is still raised, so the operator is answered in words.
        on = bool(on)
        refused = None
        with self._lock:
            link = self._link
            if link:
                try:
                    link.estop(on)
                except Exception as e:
                    refused = e
            self._commanded()
            if on:
                self.estop = True
                self.armed = False
                self.run = "idle"
                self.note = ("COMMAND E-STOP latched. NOTE: the RC transmitter E-stop "
                             "is the true failsafe - use it for a real emergency.") if refused is None else (
                             "E-STOP latched on the console, but the vessel did not take the command (%s) - use the "
                             "RC transmitter E-stop." % refused)
            elif refused is None:
                self.estop = False
                self.note = "Command E-STOP released (still SAFE/disarmed)."
            else:
                self.note = "E-STOP NOT released - the vessel did not take the command (%s)." % refused
        self._push_state()
        if refused is not None:
            raise refused

    def reset(self, spawn=None):
        """Simulator power-cycle: a clean slate as if the boat were shut down and
        restarted. Brings up a FRESH SimVcu (energy full, back at the spawn point,
        no plan) and returns the console to SAFE / idle with no home - a ROC that owned
        it is released, so home re-arms on the next fix AT THE SPAWN POINT. SIM ONLY - a
        real boat can't be teleported and
        its battery/fuel can't be refilled from the console, so refuse honestly.
        `spawn` = {"lat":..,"lon":..} brings the boat up THERE instead of at the active
        vessel's configured spawn (click-to-spawn); everything else is identical, so
        placing the boat reuses the power-cycle rather than teleporting a live one."""
        with self._lock:
            mode = self._mode
        self._require(mode == "sim", "Reset is a simulator-only convenience - a real "
                      "boat can't be teleported to spawn or have its energy refilled.")
        self.power_cycle(spawn, "Spawned here - fresh sim boot: energy full, SAFE, no plan or home."
                                if spawn else
                                "Reset - fresh sim boot: energy full, SAFE, no plan or home.",
                         event="spawn" if spawn else "reset")

    def power_cycle(self, spawn, note, event=None):
        """THE SIMULATOR POWER-CYCLE - one body for every caller that brings up a FRESH SimVcu: Reset, Spawn here, and
        a PORT or VESSEL switch (2026-11-11, Andy: "fix the port switch home next"). The two switches called connect()
        alone, which brings up the new boat at the new base and leaves everything the OLD one was holding: HOME, its
        source (a ROC still selected re-planted ITS point every tick), the launch grant and the old behavior. So a
        switch from one base to another, thousands of kilometers apart, kept HOME at the old base: the RTH was refused
        ("home is N km away"), the fuel monitor read her out of range, and nothing re-armed it - home is seeded only
        while empty. Reset had the clean slate all along; it is here now, and Reset, Spawn and both switches ask it.
        `note` is what the operator is told; `event`, the recording's own record of it (the switches log theirs as a
        port or vessel record). The caller checks the mode and the switch gate (disarmed, idle, no E-STOP) first.
        tests/run_link_control.py 22-22c."""
        # ⚠⚠ RELEASE THE ROC THAT OWNS HOME, AND DO IT BEFORE THE NEW LINK'S FIRST FRAME.
        # Nulling `home` below was never enough: _run re-reads home_intent() every tick and a
        # ROC still selected re-planted ITS point on the very next frame - so every spawn Andy
        # asked for at Erie brought the boat up there and home stayed 500 km away, at the
        # Mothership's Aug position. The release goes first so no frame between connect() and
        # the block below can plant it; home_source is nulled with home so the else branch in
        # _run has nothing to announce and the first-fix seed fires on the spawn point. The file
        # is not read for home either - see RocTracker._load.
        if self.home_release is not None:
            self.home_release()
        # A fresh sim link IS the power-cycle: new SimVcu (full energy, spawn
        # position) + SAFE state. connect() takes its own lock, so call it unlocked.
        self.connect("sim", self._host, self._port, "tcp", spawn=spawn)
        with self._lock:
            self.home = None
            self.home_source = None
            # ⚠ THE ONE DOCUMENTED EXCEPTION to "identity is read back off the link". This is a
            # power-cycle onto a FRESH link that holds no plan at all, so there is nothing to
            # read: connect() cleared `plan_uploaded`, and Start is gated on it.
            # The grant is latched at ONE launch. A reset is a new power-cycle and a new
            # launch, so the old one may not survive it - see R1: the latch is at the launch
            # and only there, and that single rule is what stops this being a license.
            self.berth = None
            self.behavior = "survey"
            self.run_completion = "complete"
            self.wp_index = self.wp_total = 0
            self.note = note
            # the override is the console's and outlives the boat it was clicked on (connect): said, not left to the
            # color of a pill
            if self.energy_override:
                self.note += " The energy override is still ON."
        if LOG is not None and event:
            LOG.event(event, **(spawn or {}))
        self._push_state()

    def return_home(self, route=None, hold_clear_m=None, coast_from_m=None):
        # A selected ROC owns HOME? Then RTH targets its LIVE arrival point. For a ship
        # (Mothership) that point moves, so we drive direct and let the run loop chase it
        # - an ENC detour to a moving recovery point would be stale on arrival. A static
        # home keeps the classic behavior (honor the client's ENC-aware route if given).
        # ⚠ AND NOW IT DOES (2026-12-06). `follow` was set for ANY ROC with a point, so an
        # RTH to a shore station or a ship lying still drove straight at her arrival point:
        # the route the page laid round the chart and the vessels not under way, the point
        # it held off a moored ship and the disc it certified there were all dropped, while
        # the page drew and said them. Only a MOVING home is chased now; a still one is
        # driven like the console's own home, to the same point (the run loop keeps
        # `self.home` on it, and the page planned to that). tests/run_link_control.py 23.
        intent = self.home_provider() if self.home_provider else None
        roc = bool(intent and intent["point"])
        follow = roc and bool(intent.get("moving"))
        with self._lock:
            home = intent["point"] if roc else self.home
        if not home:
            raise VcuProtocolError("no home set (no GPS fix yet)")
        if follow:
            r = [{"lat": home["lat"], "lon": home["lon"]}]
            # A moving recovery point the boat cannot overhaul is a plan that never
            # ends - say so rather than let it chase forever. Vessel-dependent: the
            # same ship speed is a non-issue for a fast USV and impossible for a slow one.
            chase = ""
            if intent["moving"]:
                chase = " (MOVING)" if intent.get("closable", True) else (
                    " (MOVING - WARNING: closing at only %.1f kn, the ASV may never overhaul it)"
                    % max(0.0, intent.get("closing_kn", 0.0)))
                # ⚠⚠ AND WHETHER THE POINT IS STILL EVIDENCE. Nothing in roc_tracks clears a
                # ROC when its NMEA feed stops - the reader retries every 3 s for ever - so
                # `point`, `moving` and `closing_kn` all FREEZE at their last value and this
                # sentence read identically on a live link and a dead one. The card beside it
                # was already red. It says so now, because the difference between "chasing a
                # ship" and "driving to where a ship was forty seconds ago" is the whole
                # decision: measured, 40 m of error at 20 s and growing 123 m/min.
                if intent.get("link") == "lost":
                    chase += (" - WARNING: the ROC's GPS LINK IS LOST (%s s old), so this is "
                              "where she WAS, not where she is"
                              % intent.get("age_s"))
            note = "Return-to-Home: %s %s%s," % (
                "chasing" if intent["moving"] else "returning to",
                intent["name"] or "the ROC", chase)
        else:
            r = self._sanitize_route(route) if route else [{"lat": home["lat"], "lon": home["lon"]}]
            to = ("to " + (intent["name"] or "the ROC")) if roc else "to home"
            note = ("Return-to-Home: following the ENC-aware route %s (%d wpts), will station-keep on arrival." % (to, len(r))
                    if route else "Return-to-Home: driving %s, will station-keep on arrival." % to)
            # a still ROC whose feed has stopped may not be still: the age of the evidence, as the chase says it
            if roc and intent.get("link") == "lost":
                note += (" WARNING: the ROC's GPS LINK IS LOST (%s s old), so this is where she WAS, not where she is."
                         % intent.get("age_s"))
        # A moving home is chased by re-targeting, so no disc is certified for it.
        # A moving recovery point is chased by re-targeting, so neither a certified disc nor
        # a solved coast means anything for it - both are computed against a fixed berth.
        self._run_route(r, "rth", note, None if follow else hold_clear_m,
                        None if follow else coast_from_m)
        with self._lock:
            self._rth_follow = follow
            # ⚠ A STILL ROC IS REMEMBERED (2026-12-07): if she gets under way during this RTH, the run loop takes
            # up the chase (_rth_take_up_chase). tests/run_link_control.py 23b.
            self._rth_still_roc = intent["roc_id"] if roc and not follow else None
            self._rth_chasing = intent["roc_id"] if follow else None
            self._rth_chase_roc = None
            if follow:
                m = mission_params()
                self._rth_params = {"arrival": m.get("arrival_radius_m", ARRIVAL_DEFAULT_M),
                                    "speed": getattr(self._link, "speed_key", None) or m.get("speed", "survey"),
                                    "approach": m.get("approach_radius_m", WP_APPROACH_M)}
                self._rth_last_target = dict(home)
                # the chase's records measure from the target _run_route just recorded, and wait their CHASE_LOG_S
                self._chase_pending, self._chase_logged, self._chase_logged_t = None, dict(home), time.time()

    def _rth_take_up_chase(self, intent, again=False):
        """The still ROC this RTH was planned to has got under way: chase her from here. The run loop calls it, under
        its lock, on the frame that first reads her moving - and, `again`, on the first frame a Start of this RTH
        runs after a Stop or a Pause ended its chase (_rth_chase_roc), moving or not.

        ⚠⚠ A CHASE STOPPED AND STARTED AGAIN DROVE TO WHERE SHE HAD BEEN (2026-12-11; the outstanding list's item 6).
        The run loop drops the chase on any frame that is not an RTH under way, and a Start of that RTH resumed the
        link's plan - the single point the chase last uploaded - so the boat drove to the water the ship had left,
        while a still ROC's memory was kept over a Stop (23b). Now the ROC the chase was following is kept over a Stop
        and a Pause, and a Start chases her again from where she is then: re-aimed as she moves, or driven to where she
        has come to rest. Only while she is still the home it was chasing. tests/run_link_control.py 23c.

        ⚠⚠ SHE WAS NOT CHASED, AND THE BOAT WENT ON TO EMPTY WATER (2026-12-07). Only a home MOVING when RTH was pressed
        was chased (return_home). A ship lying still was driven the page's route to where she lay - round the chart and
        the vessels, to an end held off her, with a disc certified there - and when she got under way the boat drove on
        to that water and station-kept in it while the ship steamed off. Now the same RTH becomes the chase: the
        `_rth_last_target` left empty makes the chase below re-upload her point alone on this same frame, so the route,
        its held-off end, the disc and the coast all go, as return_home drops them for a moving home. Only the ROC the
        RTH was planned to: another one selected meanwhile is the operator's to re-home to. And it is not undone if she
        stops again - a chase to a point that has stopped is a drive to it. tests/run_link_control.py 23b."""
        m = mission_params()
        self._rth_still_roc = None
        self._rth_chase_roc = None
        self._rth_chasing = intent.get("roc_id")
        self._rth_follow = True
        self._rth_params = {"arrival": m.get("arrival_radius_m", ARRIVAL_DEFAULT_M),
                            "speed": getattr(self._link, "speed_key", None) or m.get("speed", "survey"),
                            "approach": m.get("approach_radius_m", WP_APPROACH_M)}
        self._rth_last_target = None
        self._chase_logged, self._chase_logged_t = None, 0.0
        warn = "" if intent.get("closable", True) else (
            " - WARNING: closing at only %.1f kn, the ASV may never overhaul it" % max(0.0, intent.get("closing_kn", 0.0)))
        # a link already lost is said here, once, and the chase's own once-per-outage latch is set to match
        self._rth_lost_link = intent.get("link") == "lost"
        if self._rth_lost_link:
            warn += (" - WARNING: the ROC's GPS LINK IS LOST (%s s old), so this is where she WAS, not where she is"
                     % intent.get("age_s"))
        if again:
            self.note = ("Return-to-Home: chasing %s again (%s)%s, from where she is now - not where she was when the "
                         "chase stopped. The boat drives straight at her arrival point, re-aimed as she moves, untested "
                         "against the chart and the vessels between."
                         % (intent.get("name") or "the ROC", "MOVING" if intent.get("moving") else "she lies still now",
                            warn))
            return
        self.note = ("Return-to-Home: %s GOT UNDER WAY - now chasing her (MOVING)%s. The route planned to where she lay "
                     "is dropped: the boat drives straight at her arrival point, re-aimed as she moves, untested against "
                     "the chart and the vessels between." % (intent.get("name") or "the ROC", warn))

    # -- telemetry loop ---------------------------------------------------- #
    # ⚠ THE TELEMETRY LOOP SURVIVES ITS OWN FAULTS, AND SAYS SO (review #12, 2026-09-14). It had no
    # handler: one exception anywhere in a tick - a monitor fed a position, the state snapshot, the
    # moving-home chase - ended the thread. Telemetry stopped, and because the event stream keeps its
    # connection alive with comments, the page's link dot stayed GREEN over readouts that no longer
    # moved. Now the fault is carried on the state as `loop_fault` (the latest error, a count, and when
    # it began), the loop restarts on the next tick, and the fault is taken down only after
    # LOOP_FAULT_CLEAR_TICKS clean ticks in a row - so a fault that fires on every other tick is one
    # fault, not a flicker. Each distinct fault site is printed and logged once per episode, never 4 Hz.
    LOOP_FAULT_CLEAR_TICKS = 8          # 2 s of clean ticks at 4 Hz
    LOOP_FAULT_SITES_MAX = 8            # distinct sites printed per episode; the count keeps counting

    def _log_wake(self, reason):
        """A mission planned or the boat commanded: the recording resumes AND the home-and-idle clock
        restarts, so a plan saved by a boat still sitting at home buys a fresh LOG_QUIET_AFTER_S before it
        goes quiet again. Without the restart a clock already past the delay re-quieted the log on the
        very next frame - one `log_resume` record with nothing after it (tests/log_quiet.py 4)."""
        self._idle_home_since = None
        if LOG is not None:
            LOG.wake(reason)

    def _log_quiet_watch(self, telem):
        """⚠ THE RECORDING GOES QUIET ONCE THE SIM BOAT IS HOME AND IDLE (Andy, 2026-09-25). Sim only -
        a real vessel's record never pauses. Home (within LOG_QUIET_HOME_M of the home point), not under
        way (idle, stopped, or holding) for LOG.quiet_after_s -> SessionLogger.quiet_on().
        Leaving home or getting under way resets the clock; a plan uploaded or saved, or any commanded
        motion, wakes the log (see the wake() callers). The boat keeps simulating throughout."""
        if LOG is None or self._mode != "sim" or not self.home:
            self._idle_home_since = None
            return
        lat, lon = telem.get("lat_deg"), telem.get("lon_deg")
        if lat is None or lon is None:
            return
        # Under way = a run in progress that is not holding. Not a speed test: a boat station-keeping in
        # wind reads over half a knot all the while she holds, and a stopped one drifts - "home" (the
        # distance test below) is what says whether either has left.
        under_way = self.run == "running" and not telem.get("holding")
        at_home = _haversine_km(lat, lon, self.home["lat"], self.home["lon"]) * 1000.0 <= LOG_QUIET_HOME_M
        if under_way or not at_home:
            self._idle_home_since = None
            return
        now = time.time()
        if self._idle_home_since is None:
            self._idle_home_since = now
            return
        if now - self._idle_home_since >= LOG.quiet_after_s and not LOG.quiet:
            LOG.quiet_on("sim boat home and idle for %d s" % int(LOG.quiet_after_s))

    def _run(self, stop):
        while not stop.is_set():                # THIS loop's flag, never the next link's (connect)
            try:
                self._run_loop(stop)
                return
            except Exception as e:      # noqa: BLE001 - reported and survived, never swallowed
                self._loop_faulted(e)

    def _loop_faulted(self, e):
        import traceback
        msg = "%s: %s" % (type(e).__name__, e)
        tb = traceback.extract_tb(e.__traceback__)
        where = "%s line %d" % (tb[-1].name, tb[-1].lineno) if tb else "?"
        with self._lock:
            if self.loop_fault is None:
                self.loop_fault = {"error": msg, "count": 0, "since": time.strftime("%H:%M:%S")}
                self._loop_fault_sites = set()
            self.loop_fault["count"] += 1
            self.loop_fault["error"] = msg      # the LATEST error: the one to look into now
            self._loop_clean_ticks = 0
            # keyed on the raising line, not the message: a message carrying a value differs every tick
            site = (type(e).__name__, where)
            fresh = site not in self._loop_fault_sites and len(self._loop_fault_sites) < self.LOOP_FAULT_SITES_MAX
            if fresh:
                self._loop_fault_sites.add(site)
        if fresh:
            try:                        # this runs in _run's except: a report that raised would end the loop after all
                print("[engine] the telemetry loop raised in %s, and carries on: %s%s%s"
                      % (where, msg, os.linesep, "".join(traceback.format_exception(type(e), e, e.__traceback__))[-1500:]),
                      file=sys.stderr, flush=True)
            except Exception:           # noqa: BLE001 - a closed console handle; the state still carries it
                pass
            if LOG is not None:
                LOG.event("loop_fault", error=msg, where=where)
        try:
            self._push_state()          # tell the page, if the state can still be built
        except Exception:               # noqa: BLE001 - the fault itself may be in the state
            pass

    def _loop_clean(self):
        """One clean tick. A fault is taken down only after a run of them, so one that fires on every
        other tick reads as a fault rather than flickering on and off."""
        if self.loop_fault is None:
            return
        with self._lock:
            self._loop_clean_ticks += 1
            if self._loop_clean_ticks < self.LOOP_FAULT_CLEAR_TICKS or self.loop_fault is None:
                return
            gone, self.loop_fault = self.loop_fault, None
        try:
            print("[engine] the telemetry loop runs clean again after %d fault(s): %s" % (gone["count"], gone["error"]),
                  file=sys.stderr, flush=True)
        except Exception:               # noqa: BLE001 - as in _loop_faulted
            pass
        if LOG is not None:
            LOG.event("loop_recovered", error=gone["error"], count=gone["count"])

    @classmethod
    def clamp_dt(cls, dt):
        """A tick's dt, bounded: never negative, never more than DT_MAX_S.

        ⚠ THE LOOP'S dt WAS THE WALL CLOCK, UNCLAMPED (the 2026-10-16 review, finding 15): a laptop asleep for an hour
        woke to one tick of 3600 s and the sim moved her an hour's way in one hop, through anything; a clock stepped
        back made it negative, which inverts the speed clamp. The loop reads a monotonic clock now (a clock step cannot
        move it), and a long gap is worth one tick's dt at most."""
        return min(max(float(dt), 0.0), cls.DT_MAX_S)

    def _run_loop(self, stop):
        period = 1.0 / self.TICK_HZ
        last = time.monotonic()
        while not stop.is_set():
            time.sleep(period)
            now = time.monotonic()
            dt = self.clamp_dt(now - last)
            last = now
            with self._lock:
                link = self._link
                gen = self._cmd_gen
            if link is None:
                continue
            try:
                telem = link.tick(dt)
            except Exception as e:
                telem = {}
                with self._lock:
                    self.note = "link error: %s" % e
            # Resolved OUTSIDE the lock: the ROC tracker takes its own, and taking the
            # two in opposite orders anywhere would deadlock the telemetry loop.
            intent = self.home_provider() if self.home_provider else None
            with self._lock:
                if telem and gen != self._cmd_gen:
                    # ⚠ A FRAME READ BEFORE A COMMAND IS NEVER APPLIED AFTER IT. The link is asked
                    # for its frame OUTSIDE the lock - a real link's read can block, and a Stop must
                    # not wait on it - so a command can land between that read and this block.
                    # Applied, the frame put the run back the way it was: a Stop read "running" for
                    # 0.45 s and then "complete", never "stopped" (review #8, reproduced in-process).
                    # For a holding boat that carried running + holding to the page's end-of-plan RTH
                    # chain, past the re-approach gate, and into the moving-home chase below, which
                    # uploads and STARTS the link. The link did answer, so this is not a miss; the
                    # next frame is read after the command and describes it.
                    self._misses = 0
                    self._link_back()
                elif telem:
                    self._misses = 0
                    self._frames_seen = True
                    self._link_back()
                    # the link's own set where it reports one, else the stream forecast under her (with_forecast_set)
                    telem = with_forecast_set(telem)
                    self.status = telem
                    # A selected ROC drives HOME: its arrival point overrides the
                    # first-fix launch point and, for a ship, moves every tick.
                    if intent is not None:
                        self.home_source = intent["roc_id"]
                        if intent["point"] is not None:
                            self.home = intent["point"]
                    else:
                        # ⚠⚠ A HOME THAT WAS A ROC DOES NOT OUTLIVE THE ROC. This cleared the
                        # SOURCE and kept the POINT, so when the Mothership went away the home it
                        # had been dragging along stayed exactly where the ship last was - 38.81 N
                        # off Delaware - and nothing ever moved it: the first-fix seed below only
                        # fires while home is None. Andy then spent an evening at Erie with a home
                        # 500 km away and an RTH that could not say why it did nothing. Nulling it
                        # here lets that seed re-plant home at the PRESENT fix on this same frame,
                        # which is the only home that is still true once the ship is not.
                        if self.home_source is not None:
                            self.home = None
                            self.note = ("Home was following a ROC that is no longer selected - "
                                         "home is now the present position.")
                        self.home_source = None
                    # feed the vessel fix to the water-level link (drives station
                    # selection + refetch); computer clock is implicit (date=latest)
                    if telem.get("lat_deg") is not None and telem.get("lon_deg") is not None:
                        # her track this boot, for a chart page that was asleep (TrackHistory)
                        TRACK_HISTORY.note(self.boot_id, time.time(), telem["lat_deg"], telem["lon_deg"])
                        # (a real boat's fix is hers wherever the base is: a port change keeps it - forget_position)
                        WATER.update_position(telem["lat_deg"], telem["lon_deg"], real=self._mode != "sim")
                        # SIM-ONLY: locate real weather near the sim vessel so SimVcu
                        # can push it around. Not fed in real mode (real boat, real wx).
                        if self._mode == "sim":
                            ENV.update_position(telem["lat_deg"], telem["lon_deg"])
                            DENSITY.update_position(telem["lat_deg"], telem["lon_deg"])   # the water's (2026-10-09)
                        # The CURRENT is fed in BOTH modes, unlike the wind: a real hull
                        # sits in real water, and what NOAA forecasts the tide is doing
                        # under it is exactly as useful there as in the sim (more so).
                        CURRENTS.update_position(telem["lat_deg"], telem["lon_deg"])
                        # first fix = launch/home point - only when no ROC owns HOME
                        if self.home is None and self.home_source is None:
                            self.home = {"lat": telem["lat_deg"], "lon": telem["lon_deg"]}
                        # the recording goes quiet once the sim boat has been home and idle a while
                        self._log_quiet_watch(telem)
                    self.wp_index = telem.get("wp_index", self.wp_index)
                    self.wp_total = telem.get("wp_total", self.wp_total)
                    # reflect the boat's reported run state (e.g. survey completed)
                    if telem.get("estop"):
                        self.run = "idle"
                    elif telem.get("paused"):
                        self.run = "paused"
                    elif telem.get("running"):
                        self.run = "running"
                    elif self.run == "running":
                        self.run = "complete"     # ran out of waypoints
                    # MOVING-HOME chase: while an RTH follows a ROC home, keep re-aiming
                    # the boat at the ROC's current arrival point. Re-issue a fresh
                    # single-waypoint plan only when the point has drifted past ~half the
                    # arrival radius - reusing the link's own waypoint-follow, no separate
                    # pursuit controller. Any command that leaves RTH/running clears it.
                    # An RTH planned to a still ROC becomes this chase on the frame she first reads
                    # moving (_rth_take_up_chase), and re-targets on this same frame below.
                    # And a chase a Stop or a Pause ended is taken up again on the frame a Start of this RTH runs
                    # (_rth_chase_roc, tests/run_link_control.py 23c).
                    if self.behavior == "rth" and self.run == "running" and intent and intent["point"]:
                        if self._rth_chase_roc is not None and intent.get("roc_id") == self._rth_chase_roc:
                            self._rth_take_up_chase(intent, again=True)
                        elif (self._rth_still_roc is not None and intent.get("moving")
                              and intent.get("roc_id") == self._rth_still_roc):
                            self._rth_take_up_chase(intent)
                    if not (self.behavior == "rth" and self.run == "running"):
                        if self._rth_follow and self._rth_chasing is not None:
                            self._rth_chase_roc = self._rth_chasing
                        self._rth_follow = False
                        self._rth_last_target = None
                        self._rth_lost_link = False
                    elif self._rth_follow and intent and intent["point"]:
                        # ⚠⚠ THE LINK CAN DIE MID-CHASE, AFTER THE NOTE WAS WRITTEN, and the
                        # command-time warning above cannot cover that. Worse, this loop
                        # re-targets only when the point MOVES - and a frozen point never
                        # does, so the chase falls silent at exactly the moment it stops
                        # meaning anything. Said ONCE per outage, not once a tick: a link
                        # that reconnects every 3 s would otherwise fill the operator's log.
                        #
                        # ⚠ IT QUALIFIES, IT DOES NOT REFUSE. The rung above is the repo's
                        # idiom for an unreachable moving home - "say so rather than let it
                        # chase forever" - and a refusal here would take away the operator's
                        # only recovery action over a 16-second dropout.
                        if intent.get("link") == "lost":
                            if not self._rth_lost_link:
                                self._rth_lost_link = True
                                self.note = ("RTH chase: the ROC's GPS LINK IS LOST (%s s) - "
                                             "holding the last known recovery point. It is "
                                             "where %s WAS, not where she is. Take the RC or "
                                             "re-home."
                                             % (intent.get("age_s"),
                                                intent.get("name") or "the ROC"))
                        else:
                            self._rth_lost_link = False
                        tgt = intent["point"]
                        p = self._rth_params or {}
                        thresh = max(2.0, float(p.get("arrival", ARRIVAL_DEFAULT_M)) * 0.5)
                        prev = self._rth_last_target
                        moved = (prev is None or
                                 range_bearing(prev["lat"], prev["lon"],
                                               tgt["lat"], tgt["lon"])[0] > thresh)
                        if moved:
                            try:
                                # ⚠⚠ THE LIVE SPEED, NEVER THE CAPTURED ONE. `_rth_params["speed"]`
                                # is taken ONCE, when RTH is commanded, and this chase re-uploads on
                                # every re-target - so a frozen key drove the boat back up to its
                                # pre-guard speed about once a second while chasing a moving
                                # recovery point. Measured against SimVcu: RTH at high, the guard
                                # commands low, one chase re-target -> high again. SimVcu.set_speed's
                                # own protection (it patches `_staged["speed_key"]`) cannot help,
                                # because this uploads and starts inside the same lock and leaves no
                                # window for a speed command to land between them. Read the LINK,
                                # exactly as _run_route does.
                                # ⚠ AND IT NAMES THE PLAN. This is the third upload_plan call
                                # site and it re-uploads about once a second while chasing a
                                # moving recovery point, so without the stamp the loaded plan
                                # goes nameless on every re-target and a Stop-then-Start during
                                # a chase would read "unknown" instead of "rth".
                                link.upload_plan([{"lat": tgt["lat"], "lon": tgt["lon"]}],
                                                 p.get("arrival", ARRIVAL_DEFAULT_M),
                                                 getattr(link, "speed_key", None)
                                                 or p.get("speed", "survey"),
                                                 p.get("approach", WP_APPROACH_M),
                                                 completion="loiter", name="rth")
                                link.start()
                                self._rth_last_target = dict(tgt)
                                self._chase_pending = dict(tgt)      # written after the lock (_log_chase)
                            except Exception:
                                pass
                else:
                    self._misses += 1
                    if self._misses >= self.MISS_LOST and self.link != self.LINK_LOST:
                        self._link_lost(link)
            self._log_chase()
            self._push_state()
            self._loop_clean()

    def _link_lost(self, link):
        """MISS_LOST ticks with no frame, under the lock. Link-loss is safe: commanding stops and the failsafe is said -
        AND DONE (the 2026-10-16 review, finding 5): this said "motors to 0" and told the vessel nothing, so the simulated
        boat sailed on under a disarmed console whose guard had stood down. The link is told to stop (the sim stops; a real
        link in Phase 0 refuses, and its own failsafe is the vessel's). A link that has NEVER produced a frame (finding 24:
        RealVcu answers the transport and no frame) is not a vessel in failsafe - it is one the console has never heard
        from, and the note says that instead."""
        self.link = self.LINK_LOST
        self.armed = False
        if not self._frames_seen:
            self.run = "idle"
            self.note = ("NO TELEMETRY from the vessel since connecting: the link answers the transport and sends no "
                         "frame (the VCU wire protocol is not implemented yet - run --sim). Nothing is commanded.")
            return
        try:
            link.stop()
        except Exception as e:                # a link that refuses: the failsafe is the vessel's own, and still said
            print("[link] lost: the link did not take the stop: %s: %s" % (type(e).__name__, e), file=sys.stderr)
        self.run = "stopped"
        self._commanded()
        self.note = ("LINK LOST - commanding halted. ASV failsafe: "
                     "motors to 0, steering straight. Take the RC.")

    def _link_back(self):
        """A frame after a loss, under the lock (finding 5): the link reads OK again, she stays DISARMED - the failsafe
        stopped her, and arming is the operator's - and the note says so, in place of the loss (or the fault that caused
        it), which stood for ever."""
        if self.link == self.LINK_LOST:
            if not self.armed and self.run != "running":
                self.note = ("LINK RESTORED. She was stopped by the failsafe and is disarmed: check her, then ARM to continue.")
            else:                                 # not by a command (each refuses while lost) - said as she stands, not as she should be
                self.note = ("LINK RESTORED. She reads %s, run %s: check her." % ("ARMED" if self.armed else "disarmed", self.run))
        elif self.link == self.LINK_OK and str(self.note or "").startswith("link error: "):
            self.note = "Link OK again."
        self.link = self.LINK_OK

    # -- state snapshot for SSE ------------------------------------------- #
    def _autonomy_label(self):
        if self.link == self.LINK_LOST:
            return "failsafe"
        if self.estop:
            return "e-stop"
        if not self.armed:
            return "safe"
        if self.run == "running" and self.status.get("holding"):
            return "hold"          # station-keeping (Hold/Go-To/RTH, or a Survey that loitered)
        return {"running": "auto", "paused": "paused"}.get(self.run, "armed")

    def state(self):
        st = dict(self.status)
        link = self._link                    # read ONCE: a disconnect between two reads raised in here (finding 23)
        etype = st.get("energy_type", POWER_TYPE)
        # ⚠ THE OVERRIDE'S LITERS GO IN FIRST, so the hours and miles derived from the tank are derived from the one
        # SHOWN (2026-11-10): they were reckoned from the link's own liters and the liters then replaced (the block
        # below), so a tank that was not full read "250 L (100%)" beside the endurance and range of the real one.
        # Only where the link reported a level: with none, nothing is derived, as before.
        if self.energy_override and etype == "fuel" and st.get("fuel_l") is not None:
            st["fuel_l"] = round(FUEL_CAPACITY_L, 1)
        if etype == "fuel" and st.get("fuel_l") is not None and FUEL_CAPACITY_L > 0:
            # Diesel: report tank %, and a live endurance (hrs) + range (nm) at the
            # CURRENT speed's burn rate, plus a warn/crit band on the reserve.
            fl = st["fuel_l"]
            st["fuel_pct"] = round(clamp(fl / FUEL_CAPACITY_L * 100.0, 0, 100), 0)
            # THE BURN FOLLOWS HER SPEED THROUGH THE WATER where the link reports one (2026-11-29, a hull with a
            # shaft: `stw_kn`) - holding 7 kn over the ground against 2 kn of stream she burns at 9, and the tank and
            # the range said from 7 would be the planner's "current moves the fuel, never the clock" got backward.
            # A frame with none is reckoned from her speed over the ground, as every frame was. The RANGE below is
            # the endurance at her speed over the ground either way: that is what covers it.
            tw = st.get("stw_kn")
            frac = clamp((tw if isinstance(tw, (int, float)) and not isinstance(tw, bool) else (st.get("sog_kn") or 0.0))
                         / max(1e-6, SPEED_KN["high"]), 0.0, 1.0)
            burn_lph = FUEL_BURN_IDLE + (FUEL_BURN_FULL - FUEL_BURN_IDLE) * (frac ** FUEL_BURN_EXP)
            st["burn_lph"] = round(burn_lph, 2)
            st["endurance_h"] = round(fl / burn_lph, 1) if burn_lph > 0 else None
            st["range_nm"] = (round(st["endurance_h"] * (st.get("sog_kn") or 0.0), 1)
                              if st.get("endurance_h") is not None else None)
            st["fuel_state"] = ("critical" if st["fuel_pct"] < FUEL_CRIT_FRAC * 100 else
                                "warn" if st["fuel_pct"] < FUEL_WARN_FRAC * 100 else "ok")
        bv = st.get("battery_v")
        if bv is not None and BATT_FULL_V > BATT_EMPTY_V:
            st["battery_pct"] = round(clamp((bv - BATT_EMPTY_V) / (BATT_FULL_V - BATT_EMPTY_V)
                                            * 100.0, 0, 100), 0)
            st["battery_state"] = ("critical" if bv < BATT_CRIT_V else
                                   "warn" if bv < BATT_WARN_V else "ok")
        elif etype != "fuel":
            st["battery_state"] = "unknown"
        # Energy override forces a full reading in every mode (even when the link
        # reports no energy telemetry), so it holds regardless of behavior. It
        # tops up whichever gauge the active vessel uses.
        if self.energy_override:
            if etype == "fuel":
                st["fuel_l"] = round(FUEL_CAPACITY_L, 1)
                st["fuel_pct"] = 100.0
                st["fuel_state"] = "ok"
            else:
                st["battery_v"] = round(BATT_FULL_V, 2)
                st["battery_pct"] = 100.0
                st["battery_state"] = "ok"
        st["unlimited_energy"] = self.energy_override
        lf = self.loop_fault            # read ONCE: the loop can clear it between a test and a copy
        return {
            "type": "state",
            "boot_id": self.boot_id,
            # this process's clock as the frame goes out: a page that missed frames knows from it which (TrackHistory)
            "server_t": round(time.time(), 3),
            # the version this process started from, and the one on disk now (review #15)
            "build": BUILD.boot,
            "build_on_disk": BUILD.current(),
            "mode": self._mode,
            "host": self._host,
            "link": self.link,
            "note": self.note,
            "armed": self.armed,
            "estop": self.estop,
            "plan_uploaded": self.plan_uploaded,
            # An uploaded plan waiting for Start while the boat carries on (station-keeping or
            # paused) - the page enables Start for it even though the run reads "running".
            "plan_staged": bool(link is not None and link.plan_staged),
            "route_max_wpts": ROUTE_MAX_WPTS,          # a longer route is refused whole (review #9)
            # a fault the telemetry loop survived: {error, count, since}, or None (review #12)
            "loop_fault": dict(lf) if lf else None,
            "log_quiet": bool(LOG is not None and LOG.quiet),
            # The loop publishes a frame on EVERY tick while a link exists, healthy or lost, so frames
            # that stop while this is true mean the console stopped - the page says TELEMETRY STALE.
            "streaming": link is not None,
            "run": self.run,
            "autonomy": self._autonomy_label(),
            "behavior": self.behavior,
            "run_seq": self.run_seq,                   # which commanded motion this is (review #23)
            # WHICH HULL AND WHICH BASE - ids only: this is the 4 Hz frame to every tab, and the profile and the port
            # entry are written once, as `vessel` and `port` records, when they change (the mission record, 2026-11-05)
            "vessel_id": (VESSEL or {}).get("id") if isinstance(VESSEL, dict) else None,
            "port_id": PORTS.get("active"),
            "berth": self.berth,                       # the launch grant, if one is latched (R16)
            "supervisor": SUPERVISION.snapshot(),      # which tab is in charge, and whether it is still there (#14)
            # ⚠ THE STAND-DOWN HAS TO BE ON THE CHART, NOT ONLY IN `note` (2026-11-02). The server's standing note
            # is deliberately not painted on the chart page (see its own comment there), so a stand-down whose only
            # output was `note` would leave the operator looking at a paused boat with no reason given. Published
            # as its own field for the page to raise as a standing alert, the way the AIS stall is.
            "supervisor_held": ({"t": self.supervisor_held_t, "why": self.supervisor_held_why,
                                 "paused": self.run == "paused"} if self.supervisor_held else None),
            # Two DIFFERENT things, deliberately both published:
            #   completion      - the operator's END-OF-PLAN SETTING (the mission store).
            #                     The command-bar selector and the end-of-plan RTH chain
            #                     read this, so a Go-To can never appear to change it.
            #   run_completion  - what the run in progress does at ITS end (a Go-To
            #                     station-keeps). The RUN MODE readout shows this.
            "completion": plan_completion(),
            "run_completion": self.run_completion,
            "home": self.home,
            "home_source": self.home_source,      # None (first-fix/manual) | active ROC id
            "home_following": self._rth_follow,   # True while RTH is chasing a moving ROC
            "roc": ROC.snapshot(),                # the ROC set + which one is HOME
            "wp_index": self.wp_index,
            "wp_total": self.wp_total,
            "status": st,
            "comms": COMMS.snapshot(),
            # WHICH STATION WINDOWS THE OPERATOR ASKED FOR. The PAGE owns those windows
            # now (it is the only thing that can re-point one in place), so the
            # --no-tide-window / --no-weather-window flags have to reach it - a flag the
            # server honors and the client does not is a control that half works.
            "station_windows": {"tide": STATION_WINDOWS_ON["tide"],
                                "weather": STATION_WINDOWS_ON["weather"]},
            "water": WATER.snapshot(),
            "env": ENV.snapshot() if self._mode == "sim" else {"ok": False, "source": "off",
                     "enabled": False, "note": "environmental sim (sim mode only)"},
            # The water's density at the boat (2026-10-09) - sim only, like the wind it scales.
            "density": DENSITY.snapshot() if self._mode == "sim" else {"ok": False, "source": "off",
                                                                         "note": "sim only"},
            # Real water, both modes - see CurrentsMonitor. Not gated on `sim`.
            "current": CURRENTS.snapshot(),
            # What the console keeps on disk and the room left - measured on its own thread, never here (review #24).
            "storage": STORAGE.snapshot(),
        }


ENGINE = Engine()

# --------------------------------------------------------------------------- #
#  HTTP + SSE server                                                          #
# --------------------------------------------------------------------------- #

def load_static(name):
    with open(os.path.join(STATIC_DIR, name), "r", encoding="utf-8") as f:
        return f.read()


INDEX_HTML = load_static("asv.html")


# --------------------------------------------------------------------------- #
#  Playback: read-only access to the recorded session logs (logs/*.jsonl)     #
# --------------------------------------------------------------------------- #
def _gz_raw_size(path):
    """What a .gz says it holds, from its own trailer (ISIZE - exact for anything under 4 GiB), or None. A compressed
    recording is listed at the size of the RECORD, not of the file: the operator picks a session off that list by when
    it ran and how long it is, and neither of those changed when the file did.

    ⚠ A TRAILER IS A SIZE ONLY IN A FILE THAT BEGINS AS A GZIP, AND ONLY ONE DEFLATE COULD HAVE PACKED INTO IT (the review
    of 2026-11-29). Its last four bytes were read whatever the file was: one that is not a gzip at all (25 bytes) was
    listed at 1.90 GB, and one that begins with a gzip's header and goes on as text (20 bytes, the reviewer's) at 1.89
    GB. Deflate packs at most 1,032 bytes into one - a run of its longest matches at two bits each; a real gzip of zeros
    reaches 1,028 - so a trailer claiming more than 1,032 times the file is not a size. (A gzip cut short mid-stream ends
    in data, not a trailer, and can still pass: it is listed by those bytes.)"""
    try:
        size = os.path.getsize(path)
        if size < 18:
            return None
        with open(path, "rb") as f:
            if f.read(2) != b"\x1f\x8b":       # not a gzip at all: its last 4 bytes are not a size
                return None
            f.seek(-4, os.SEEK_END)
            n = int.from_bytes(f.read(4), "little")
        return n if n <= 1032 * size else None
    except OSError:
        return None


def list_logs():
    """Newest-first list of session recordings in LOG_DIR (name/size/mtime). A recording compressed by
    compress_old_logs is listed ONCE, under its own .jsonl name, with compressed:true and what it takes on disk - so
    the playback page names and fetches it exactly as it did before it was compressed."""
    out, seen = [], set()
    try:
        names = sorted(os.listdir(LOG_DIR))     # .jsonl sorts before .jsonl.gz: an interrupted pass lists the original
    except OSError:
        return out
    for name in names:
        gz = name.endswith(".gz")
        base = name[:-3] if gz else name
        if not (base.startswith("asv_") and base.endswith(".jsonl")) or base in seen:
            continue
        p = os.path.join(LOG_DIR, name)
        try:
            stat = os.stat(p)
        except OSError:
            continue
        seen.add(base)
        row = {"name": base, "size": stat.st_size, "mtime": stat.st_mtime}
        if gz:
            row["compressed"], row["on_disk"] = True, stat.st_size
            row["size"] = _gz_raw_size(p) or stat.st_size
        row.update(_log_label(p, base, stat.st_size, stat.st_mtime))
        # where it RAN (2026-11-10): the live recording from its own logger, every other from its file (_log_places)
        live = LOG is not None and LOG.path and os.path.basename(LOG.path) == base and not gz
        row["places"] = places_label(LOG.places()) if live else _log_places(p, base, stat.st_size, stat.st_mtime)
        out.append(row)
    out.sort(key=lambda r: r["mtime"], reverse=True)
    return out


# ⚠ THE PICKER SAYS WHICH CONSOLE MADE EACH RECORDING (2026-11-05). 37 of 371 sessions were written into the same logs/
# by verification consoles on other ports, and the list named only a time and a size. Each file's HEAD is read once per
# (name, size, mtime) - the first LOG_LABEL_HEAD_B bytes, never the whole file (a field log runs to 80 MB) - for the
# HTTP port, the mode, the hull and the base: from the new manifest / vessel / port records, else from session_start's
# argv and the first connect, which every recording since July has.
LOG_LABEL_HEAD_B = 16384
_LOG_LABELS = {}
_LOG_LABELS_LOCK = threading.Lock()


def _argv_value(argv, flag):
    try:
        i = argv.index(flag)
        return argv[i + 1] if i + 1 < len(argv) else None
    except (ValueError, AttributeError):
        for a in argv or []:
            if isinstance(a, str) and a.startswith(flag + "="):
                return a.split("=", 1)[1]
    return None


def _log_label(path, name, size, mtime):
    key = (name, size, mtime)
    with _LOG_LABELS_LOCK:
        hit = _LOG_LABELS.get(key)
    if hit is not None:
        return dict(hit)
    lab = {"port": None, "mode": None, "vessel": None, "argv": None, "base": None}
    try:
        if path.endswith(".gz"):
            with gzip.open(path, "rb") as f:
                head = f.read(LOG_LABEL_HEAD_B)
        else:
            with open(path, "rb") as f:
                head = f.read(LOG_LABEL_HEAD_B)
    except (OSError, EOFError, zlib.error):
        head = b""
    for line in head.decode("utf-8", "replace").splitlines():
        try:
            r = json.loads(line)
        except ValueError:
            continue                            # the cut last line, or a line that is not a record
        if not isinstance(r, dict):
            continue
        k = r.get("kind")
        if k == "session_start":
            lab["port"] = r.get("port")
            lab["argv"] = r.get("argv") if isinstance(r.get("argv"), list) else None
        elif k == "manifest" and lab["mode"] is None:
            lab["mode"] = r.get("mode")
        elif k == "vessel" and lab["vessel"] is None:
            lab["vessel"] = r.get("id")
        elif k == "port" and lab["base"] is None:
            pe = r.get("port") if isinstance(r.get("port"), dict) else {}
            lab["base"] = pe.get("name") or pe.get("id")
        elif k == "connect" and lab["mode"] is None:
            lab["mode"] = "sim" if r.get("mode") == "sim" else ("real" if r.get("mode") else None)
    argv = lab["argv"] or []
    if lab["vessel"] is None and lab["argv"] is not None:
        lab["vessel"] = _argv_value(argv, "--vessel")
    if lab["base"] is None and lab["argv"] is not None:
        lab["base"] = _argv_value(argv, "--base")
    if lab["mode"] is None and lab["argv"] is not None:
        lab["mode"] = "sim" if "--sim" in argv else ("real" if _argv_value(argv, "--vcu") else None)
    # ⚠ THE ARGV IS READ, NOT SERVED (review 2026-11-05): the picker reads port, mode, vessel and base, and a recording
    # older than the redaction carries its command line raw - an AIS base with user:password in it.
    del lab["argv"]
    with _LOG_LABELS_LOCK:
        if len(_LOG_LABELS) > 4096:
            _LOG_LABELS.clear()
        _LOG_LABELS[key] = lab
    return dict(lab)


# ⚠ THE PICKER NAMES WHERE A SESSION RAN, NOT WHERE THE CONSOLE BOOTED (Andy, 2026-11-10: "Overnight a long survey in
# Eastport was run but the file does not exist"). It did - asv_20261109-194359, 57 MB, the whole survey - listed as
# "pago pago": `base` is the FIRST port record, and the console boots at the base it last had, so a session switched
# after its boot (that one 21 s in; 11-08's Castine -> New Castle, 18 runs, the same) is listed under a base it never
# ran at. `places` (places_label) is the bases its runs started at, in order - or, with no run, every base it was at:
# from the `session_summary` record a session writes before session_end (read from the tail), else - a session that
# did not end cleanly, or one recorded before 2026-11-10 - from its head as far as its FIRST run (every switch before a
# run measured within the first 50 KB, the first run within 0.7 MB). ⚠ A session recorded before the summary that moved
# base AFTER a run is named by where its first run started. A recording older than the `manifest` record (2026-11-05)
# has no port records at all: nothing (`base`, from its argv, as before).
LOG_PLACES_CHUNK_B = 65536
LOG_PLACES_HEAD_MAX_B = 2 * 1024 * 1024
_LOG_PLACES = {}
_LOG_PLACES_LOCK = threading.Lock()


def places_label(places):
    """The names a recording is listed under, from its places ([{id, name, runs}]): the bases a run started at, in
    order - or, where none did, every base it was at - each once in a row."""
    ps = [p for p in (places or []) if isinstance(p, dict) and (p.get("name") or p.get("id"))]
    ran = [p for p in ps if isinstance(p.get("runs"), int) and p["runs"] > 0]
    out = []
    for p in (ran or ps):
        nm = str(p.get("name") or p.get("id"))
        if not out or out[-1] != nm:
            out.append(nm)
    return out


def _summary_places(path):
    """The places of the `session_summary` record in a plain recording's last PREV_TAIL_B, or None without one."""
    try:
        with open(path, "rb") as f:
            f.seek(0, os.SEEK_END)
            start = max(0, f.tell() - PREV_TAIL_B)
            f.seek(start)
            lines = f.read().split(b"\n")
    except OSError:
        return None
    if start > 0 and lines:
        lines = lines[1:]                      # the first line of a tail is cut
    for ln in reversed(lines):
        if b'"session_summary"' not in ln:
            continue
        try:
            r = json.loads(ln)
        except ValueError:
            continue
        if isinstance(r, dict) and r.get("kind") == "session_summary" and isinstance(r.get("places"), list):
            return r["places"]
    return None


def _head_places(path, gz):
    """The places read from a recording's head, as far as its first run (place_step over its `port` and `run_start`
    records), at most LOG_PLACES_HEAD_MAX_B; [] for one with no `manifest` in its first chunk (no port records)."""
    places = []
    try:
        with (gzip.open(path, "rb") if gz else open(path, "rb")) as f:
            buf, read, first = b"", 0, True
            while read < LOG_PLACES_HEAD_MAX_B:
                chunk = f.read(LOG_PLACES_CHUNK_B)
                read += len(chunk)
                buf += chunk
                lines = buf.split(b"\n")
                buf = lines.pop() if chunk else b""
                for ln in lines:
                    if b'"kind": "port"' not in ln and b'"kind": "run_start"' not in ln:
                        continue
                    try:
                        r = json.loads(ln)
                    except ValueError:
                        continue
                    if not isinstance(r, dict):
                        continue
                    place_step(places, r.get("kind"), r)
                    if r.get("kind") == "run_start":
                        return places
                if first and b'"kind": "manifest"' not in chunk:
                    return []
                first = False
                if not chunk:
                    break
    except (OSError, EOFError, zlib.error):
        pass
    return places


def _log_places(path, name, size, mtime):
    """`places` for one recording (places_label), kept per (path, size, mtime) as _log_label's are."""
    key = (path, size, mtime)
    with _LOG_PLACES_LOCK:
        hit = _LOG_PLACES.get(key)
    if hit is not None:
        return list(hit)
    gz = path.endswith(".gz")
    found = None if gz else _summary_places(path)      # a .gz is read from the start or not at all
    out = places_label(found if found is not None else _head_places(path, gz))
    with _LOG_PLACES_LOCK:
        if len(_LOG_PLACES) > 4096:
            _LOG_PLACES.clear()
        _LOG_PLACES[key] = out
    return list(out)


def safe_log_path(name):
    """Resolve a client-supplied log filename to a path inside LOG_DIR, or None.
    Guards against path traversal - only a bare asv_*.jsonl basename is valid.
    A recording that has been compressed answers to THE SAME NAME: the .gz beside it is returned and read_log_text
    decompresses it, so nothing that asks for a recording has to know which way it is stored."""
    base = os.path.basename(name or "")
    if base != name or not (base.startswith("asv_") and base.endswith(".jsonl")):
        return None
    p = os.path.join(LOG_DIR, base)
    if os.path.isfile(p):
        return p
    return p + ".gz" if os.path.isfile(p + ".gz") else None


def read_log_text(path):
    """The recording's text, stored either way. ⚠ A BYTE THAT IS NOT UTF-8 IS REPLACED, NOT FATAL (the review of
    2026-11-29): one raised UnicodeDecodeError past _serve_log's catch and dropped the connection, so a recording with
    one damaged byte could not be played at all. Replaced, the line it is in fails to parse and playback skips that
    line, as it skips any other it cannot read."""
    if path.endswith(".gz"):
        with gzip.open(path, "rt", encoding="utf-8", errors="replace") as f:
            return f.read()
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        return f.read()


# The page's ES modules (static/js/*.js). SAME GUARD SHAPE AS safe_log_path, and for the
# same reason: this turns a URL into a filesystem read, so the only defense that holds is
# refusing anything that is not a bare basename from one directory with one extension.
# `os.path.basename(name) != name` rejects every traversal spelling at once (`../`, a
# nested path, an absolute path, a drive letter) without trying to enumerate them.
JS_DIR = os.path.join(STATIC_DIR, "js")
_JS_NAME_RE = re.compile(r"^[a-z][a-z0-9_]*\.js$")      # geodesy.js, units.js, ...


def safe_js_path(name):
    """Resolve a client-supplied module name to a path inside static/js, or None."""
    base = os.path.basename(name or "")
    if base != name or not _JS_NAME_RE.match(base):
        return None
    p = os.path.join(JS_DIR, base)
    return p if os.path.isfile(p) else None


# ⚠ A POST MUST SAY IT IS JSON (review #25, 2026-09-15). Andy: "POST requests don't require JSON. The page already sends
# JSON, so requiring it costs nothing and blocks simple posts from other websites."
# A web page on ANY site can make the operator's browser POST to this console without asking anybody, so long as the
# request is a "simple" one: a form, or a fetch labeled text/plain, form-urlencoded or multipart. Anything else -
# application/json included - makes the browser ask the console first (an OPTIONS preflight), and this console answers
# no OPTIONS and sends no Access-Control header, so that POST is never sent. The page labels every POST JSON, and so
# does every suite.
# ⚠ EXCEPT A STOP. The #10 rule stands - a garbled Stop is still a Stop - so Stop, Pause and an E-STOP LATCH are
# honored whatever they are labeled: another website stopping the boat is a nuisance, while refusing a stop typed by
# hand in an emergency (curl without -H labels its body form-urlencoded) would be a hazard. RELEASING an E-STOP is not
# a stop, and needs JSON.
POST_ANY_TYPE = ("/api/cmd/stop", "/api/cmd/pause")


def post_is_json(content_type):
    return (content_type or "").split(";", 1)[0].strip().lower() == "application/json"


def _client_tab(handler):
    """The tab that sent this request: the first 8 characters of its X-ASV-Client - the cut every record names it by -
    or None (no header; a suite's in-process call, with no request at all)."""
    h = getattr(handler, "headers", None)
    return ((h.get("X-ASV-Client") or "")[:8] or None) if h is not None else None


def _switch_blocked(st, what):
    """Why a vessel or port switch is refused, in the operator's own terms - or None.

    ⚠⚠ THE LATCH GETS ITS OWN SENTENCE, because it is the one condition that makes the
    other two LOOK satisfied. `set_estop` disarms and sets run "idle" as it latches - measured:
    an E-STOP leaves armed False, run "idle", estop True - so all three gates tripped on the
    estop term and then told the operator to "disarm and stop the run", which they had just
    done, while never naming the thing actually holding it. A message naming a cause the
    operator cannot act on is worse than no message."""
    if st.get("estop"):
        return ("release the E-STOP before %s - she is already disarmed and idle, and the "
                "latch is what is holding this" % what)
    if st.get("armed") or st.get("run") != "idle":
        return "disarm and stop the run before %s" % what
    return None


def estop_wants_latch(body):
    """What an E-STOP request asks for. ONLY an explicit off - false, or 0 - releases. The dispatcher used to read
    `bool(body.get("on"))`, and an unreadable body reads as {} (_read_json), so a garbled E-STOP RELEASED a latched
    one; a body that cannot be read, is not an object, or does not say, latches now."""
    on = body.get("on") if isinstance(body, dict) else None
    return not (on is False or (type(on) is int and on == 0))


def post_refusal(path, content_type, body):
    """None when this POST may be dispatched; (415, {"error": ...}) when its body is not labeled JSON."""
    if post_is_json(content_type) or path in POST_ANY_TYPE:
        return None
    if path == "/api/cmd/estop" and estop_wants_latch(body):
        return None
    return 415, {"error": "a POST must be sent as JSON (Content-Type: application/json) - this console refuses other "
                          "bodies so that a web page elsewhere cannot command it through a browser"}


class Server(ThreadingHTTPServer):
    """Threaded HTTP server that swallows benign client-disconnect errors.

    A browser that refreshes/closes a tab, or drops an SSE (`/events`) stream,
    resets the socket while the server is mid-read; stdlib's socketserver then
    prints a scary ConnectionReset/Aborted traceback to stderr even though nothing
    is wrong (each request is its own thread; the server keeps running). Suppress
    exactly those; let any real error surface as usual."""

    daemon_threads = True
    # ⚠ ONE CONSOLE PER PORT (the 2026-10-16 review, finding 8). HTTPServer sets SO_REUSEADDR, and on Windows that lets a
    # SECOND listening socket bind the same address with no error: a console started on a port another one serves
    # printed "serving at", opened its browser windows (which talked to the OLD console), started its own engine and
    # session log, and served nothing - until the first console closed, when it took every connection; a console
    # restarted then bound beside it and served nothing either, the page commanding a stale process. Reproduced on a
    # scratch port. SO_EXCLUSIVEADDRUSE refuses the second bind (WinError 10048), and main() says so and exits.
    allow_reuse_address = False
    # ⚠ A PAGE LOAD MUST NOT BE REFUSED AT THE DOOR (2026-10-18). Everything is sent no-store, so every load of the page
    # asks for all its modules at once, and Windows answers a connection the full listen queue cannot hold with a RESET -
    # ERR_CONNECTION_REFUSED in the browser, no retry - where Linux would let it wait. The stdlib's queue is 5. Measured,
    # a fresh Edge profile (nothing cached) opened the moment the console first answered: 21 of the page's module loads
    # refused (1 another time - one is enough, the module graph fails), the page never started and no Chart held the
    # post, so its guard never ran; at 64, none, twice, the post held. tests/station_windows.py 36.
    request_queue_size = 64

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()

    def handle_error(self, request, client_address):
        exc = sys.exc_info()[1]
        if isinstance(exc, (ConnectionResetError, ConnectionAbortedError, BrokenPipeError)):
            return  # client went away mid-request - normal, not an error
        super().handle_error(request, client_address)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def _send(self, code, body, ctype="application/json"):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        # ⚠ AN UNREADABLE BODY STILL READS AS {} HERE, AND THAT IS DELIBERATE. Refusing every
        # malformed body at this layer would refuse a garbled Stop as well; each route checks the
        # fields it needs instead, and the PLAN route refuses a body that is not a plan
        # (check_plan_body, review #10) - {} was being saved there as an empty plan.
        # ⚠ AND SO DOES ONE NESTED TOO DEEP TO PARSE, AND A LENGTH BELOW ZERO (the review of 2026-11-29). 50 000 nested
        # brackets raised RecursionError out of here - past every catch, the connection dropped unanswered, a Stop among
        # them not taken - and Content-Length -1 read to the end of a stream that never ends, holding the thread.
        try:
            n = int(self.headers.get("Content-Length", 0))
            raw = self.rfile.read(n) if n > 0 else b"{}"
            return json.loads(raw or b"{}")
        except (ValueError, RecursionError):        # JSONDecodeError and UnicodeDecodeError are ValueErrors
            return {}

    def _serve_doc(self, doc):
        """GET /docs/<id>: one of the documents as a PDF, INLINE, for the browser's own viewer (the command bar's
        buttons, 2026-10-19; PDFs since 2026-11-19), with its file name; an id the bar does not know is a 404 in words, as
        is a file not on disk, which names the rebuild."""
        p = doc_path(doc)
        if not p:
            return self._send(404, json.dumps({"error": "no such document: one of %s" % ", ".join(sorted(DOC_FILES))}))
        try:
            with open(p, "rb") as f:
                data = f.read()
        except OSError as e:
            return self._send(404, json.dumps({"error": "the document is not on the console's disk (%s): rebuild the "
                                                        "documents - cd tools && node build_docs.js" % e}))
        self.send_response(200)
        self.send_header("Content-Type", PDF_MIME)
        self.send_header("Content-Disposition", 'inline; filename="%s"' % DOC_FILES[doc])
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _serve_ask(self, method, path, body=b""):
        """/ask* - the manuals' question box (load_ask): its widget, its status, a question, a document by its index id.
        The program answers; this only carries its (code, headers, body) out. Not loaded: the widget says why on the
        card, and every other route is a 503 that says it. A QUESTION'S ANSWER IS STREAMED (phase 3): http_stream
        hands back its lines as they happen - the sources at once, a model's progress while it writes (minutes on a
        small machine), then the answer - and each is written and flushed as it comes, the connection closed after,
        so the card shows the sources while the model is still writing. This request's own thread waits on the model;
        no lock is held and no other request waits with it."""
        lib = ASK["lib"]
        if lib is None:
            if method == "GET" and path == "/ask/widget.js":
                return self._send(200, ask_unavailable_js(ASK["why"]), "text/javascript; charset=utf-8")
            return self._send(503, json.dumps({"error": "Ask the manuals is not available on this console: %s"
                                                        % ASK["why"]}))
        answer = getattr(lib, "http_stream", None) or lib.http   # http: a phase-1 program, which does not stream
        code, headers, data = answer(method, path, body)
        self.send_response(code)
        for k, v in headers:
            self.send_header(k, v)
        if isinstance(data, bytes):
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        self.send_header("Connection", "close")    # no length: the end of the answer is the end of the connection
        self.end_headers()
        self.close_connection = True
        try:
            for chunk in data:
                self.wfile.write(chunk)
                self.wfile.flush()
        except OSError:                   # the reader closed the card or the page: nobody is left to tell
            pass

    def _ask_post(self):
        """POST /ask - a QUESTION, NOT A COMMAND: answered for any tab, the controls window and a view-only tab alike
        (nothing in it moves the boat), and kept out of the session record, which is the record of what was commanded.
        It is held to the console's own rule for a POST all the same: labeled JSON, or refused 415 (post_refusal - a page
        on another site cannot make a browser ask it), and a body over ASK_MAX_BODY is refused unread."""
        refused = post_refusal("/ask", self.headers.get("Content-Type"), {})
        if refused:
            return self._send(refused[0], json.dumps(refused[1]))
        try:
            n = int(self.headers.get("Content-Length", 0))
        except ValueError:
            n = 0
        if n > ASK_MAX_BODY:
            self.close_connection = True      # the body is not read, so this connection cannot carry another request
            return self._send(413, json.dumps({"error": "a question's request is limited to %d bytes" % ASK_MAX_BODY}))
        self._serve_ask("POST", "/ask", self.rfile.read(n) if n > 0 else b"")

    def do_GET(self):
        root = self.path.split("?", 1)[0]            # tolerate a ?cb= cache-buster on the page URL
        if root == "/" or root.startswith("/index"):
            # Read the page fresh each request so edits show up on a browser
            # refresh without a server restart (a single-operator console - the
            # tiny re-read is free, and it avoids serving a stale cached UI).
            try:
                html = load_static("asv.html")
            except OSError:
                html = INDEX_HTML
            # the fingerprint of the files as they are NOW, so the page knows what it was served from (review #15)
            html = html.replace(PAGE_BUILD_TOKEN, BUILD.current(force=True))
            self._send(200, html, "text/html; charset=utf-8")
        elif root.startswith("/static/js/"):
            # The page's ES modules. Served fresh per request for the same reason the page
            # is (edits show up on refresh, no restart), and with an explicit JavaScript
            # MIME TYPE because a module script is REFUSED by the browser on anything else
            # - a wrong content type here fails as a blank console, not as a 404.
            p = safe_js_path(root[len("/static/js/"):])
            if not p:
                self._send(404, json.dumps({"error": "no such module"}))
            else:
                try:
                    with open(p, "r", encoding="utf-8") as f:
                        self._send(200, f.read(), "text/javascript; charset=utf-8")
                except OSError:
                    self._send(404, json.dumps({"error": "no such module"}))
        elif root.startswith("/docs/"):              # one of the documents, a PDF inline (the bar's buttons, the ? button)
            self._serve_doc(root[len("/docs/"):])
        elif root == "/ask" or root.startswith("/ask/"):   # the manuals' question box (load_ask; the Ask card)
            self._serve_ask("GET", root)
        elif self.path == "/playback" or self.path.startswith("/playback?"):
            try:
                html = load_static("playback.html")
            except OSError:
                return self._send(404, json.dumps({"error": "playback.html missing"}))
            self._send(200, html, "text/html; charset=utf-8")
        elif self.path == "/api/logs":
            self._send(200, json.dumps({"logs": list_logs()}))
        elif self.path.startswith("/api/log?"):
            self._serve_log()
        elif self.path == "/api/state":
            # ⚠ THE POLLED ROUTE TOO, not only the stream: a page that fetches /api/state on load
            # would hit the same invalid-JSON frame and fail before the stream ever opened.
            self._send(200, json.dumps(finite_only(ENGINE.state())))
        elif self.path == "/events":
            self._serve_events()
        elif self.path.startswith("/tiles/"):
            self._serve_tile()
        elif self.path.startswith("/api/enc/grid"):          # BEFORE /api/enc, which would take it
            self._serve_grid()
        elif self.path.startswith("/api/enc/corridor"):      # BEFORE /api/enc, which would take it
            self._serve_corridor()
        elif self.path.startswith("/api/enc"):
            self._serve_enc()
        elif self.path.startswith("/api/chartinfo"):
            self._serve_chartinfo()
        elif self.path == "/api/track" or self.path.startswith("/api/track?"):   # the trail a page missed (TrackHistory)
            try:
                boot, since, until = _track_query(self.path)
            except ValueError as e:
                return self._send(400, json.dumps({"error": str(e)}))
            held, pts = TRACK_HISTORY.between(boot, since, until)
            self._send(200, json.dumps({"boot_id": held,
                                        "points": [[round(t, 3), round(la, 7), round(lo, 7)] for t, la, lo in pts]}))
        elif self.path.startswith("/api/water/along"):       # a passage's section, while she sails it (step 6)
            try:
                pts, t0, t1 = _water_along_query(self.path)
            except ValueError as e:
                return self._send(400, json.dumps({"error": str(e)}))
            self._send(200, json.dumps(finite_only(fetch_water_along(pts, t0, t1))))
        elif self.path.startswith("/api/water/series"):      # a survey's window, slot by slot (the tide strip, 2026-11-19)
            try:
                pts, t0, t1, trust = _water_series_query(self.path)
            except ValueError as e:
                return self._send(400, json.dumps({"error": str(e)}))
            self._send(200, json.dumps(finite_only(fetch_water_series(pts, t0, t1, trust))))
        elif self.path.startswith("/api/waterlevel"):
            self._send(200, json.dumps(WATER.snapshot()))
        elif self.path.startswith("/api/tide"):     # tide-chart series (ENV card)
            force = "force=1" in self.path or "force=true" in self.path
            self._send(200, json.dumps(WATER.tide_series(force=force)))
        elif self.path.startswith("/api/env"):
            self._send(200, json.dumps(ENV.snapshot()))
        elif self.path.startswith("/api/currents"):
            # ?force=1 kicks the background thread rather than fetching inline - a cycle
            # download is multi-megabyte and must never sit on a request.
            if "force=1" in self.path or "force=true" in self.path:
                CURRENTS.refresh_now()
            self._send(200, json.dumps(CURRENTS.snapshot()))
        elif self.path.startswith("/api/ais"):
            self._serve_ais()
        elif self.path == "/api/mission":
            # A plan that cannot be read right now is a 503 in words - never an empty plan the
            # page would adopt and later save back over the real one (review #5).
            try:
                self._send(200, json.dumps(load_mission()))
            except MissionUnavailable as e:
                self._send(503, json.dumps({"error": str(e)}))
        elif root == "/api/notices":
            self._serve_notices()
        elif self.path == "/api/areas":
            # THE AREAS FROM A FILE (2026-11-27; load_areas): {areas: the list with its state, or null}; one that
            # cannot be read is a 503 in words, never "no list"
            try:
                self._send(200, json.dumps({"areas": load_areas()}))
            except MissionUnavailable as e:
                self._send(503, json.dumps({"error": str(e)}))
        elif self.path == "/api/run_route":
            # ⚠ THE ARRAY THE VESSEL'S WAYPOINT NUMBER COUNTS INTO (2026-11-02, HONOLULU). /api/mission serves the
            # DRAWN plan from the mission store, which is not the same thing: on the failing run it held 451
            # waypoints while the vessel was flying a 388-waypoint way round an AIS contact, so a page loaded
            # mid-run had no way to place her - indexedRoute() answered null and the speed governor stood down for
            # the rest of the session. Read-only, and read from the LINK, so it cannot drift from what she holds.
            self._send(200, json.dumps(ENGINE.run_route()))
        elif self.path == "/api/vessel":
            # active vessel (full params for the UI) + the available list (picker)
            self._send(200, json.dumps({"vessel": VESSEL, "active": VESSEL["id"],
                                        "available": list_vessels()}))
        elif self.path == "/api/ports":
            # active operating port + the whole retained list (the picker)
            self._send(200, json.dumps({"active": PORTS.get("active"),
                                        "ports": PORTS.get("ports") or []}))
        elif self.path == "/api/vessels":
            self._send(200, json.dumps({"vessels": list_vessels(), "active": VESSEL["id"]}))
        elif self.path == "/api/comms":
            with COMMS._lock:
                cfg = {"mode": COMMS.mode, "host": COMMS.host, "username": COMMS.username}
            self._send(200, json.dumps({"config": cfg, "status": COMMS.snapshot()}))
        elif self.path == "/api/roc":
            self._send(200, json.dumps(ROC.snapshot()))
        else:
            self._send(404, json.dumps({"error": "not found"}))

    def _serve_tile(self):
        try:
            z, x, y = self.path[len("/tiles/"):-len(".png")].split("/")
            z, x, y = int(z), int(x), int(y)
        except ValueError:
            return self._send(404, json.dumps({"error": "bad tile path"}))
        data = fetch_tile(z, x, y)
        if data is None:
            return self._send(404, json.dumps({"error": "tile unavailable offline"}))
        self.send_response(200)
        self.send_header("Content-Type", "image/png")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "max-age=86400")
        self.end_headers()
        self.wfile.write(data)

    def _serve_log(self):
        # /api/log?file=asv_<ts>.jsonl -> the raw JSONL recording (read-only).
        q = urllib.parse.parse_qs(self.path.split("?", 1)[1])
        p = safe_log_path((q.get("file") or [""])[0])
        if not p:
            return self._send(404, json.dumps({"error": "log not found"}))
        try:
            data = read_log_text(p)             # served as the recording either way - compressed is not a second format
        except (OSError, EOFError, gzip.BadGzipFile, zlib.error) as e:
            return self._send(500, json.dumps({"error": str(e)}))
        self._send(200, data, "application/x-ndjson; charset=utf-8")

    def _serve_ais(self):
        # /api/ais?center=LAT,LON -> proxy to the standalone AIS service (ais_service.py,
        # AIS_BASE). The console queries the service so the browser never touches the
        # AIS feeds or any API key directly. It also picks the AREA here: on a Great
        # Lake, pull the WHOLE lake (enclosed water); at sea, the COLLECT box around the
        # boat, filtered below to the display radius. Returns the service's vessels + an
        # `area` tag, or {ok:false} when the service isn't running (the layer just shows
        # "AIS offline").
        qs = self.path.split("?", 1)[1] if "?" in self.path else ""
        params = urllib.parse.parse_qs(qs)
        lat = lon = None
        if params.get("center"):
            try:
                lat, lon = (float(x) for x in params["center"][0].split(","))
            except (ValueError, TypeError):
                lat = lon = None
        # THE CONTACTS THE CARD IS HOLDING (2026-10-10): its list keeps a contact on her last report while she is in
        # range, and deletes one that is out of range (2026-10-13) - but a contact that sails out of range simply stops
        # arriving here, so the page's last report of her is from just INSIDE the line. Named here, the ones collected
        # but beyond the range come back in `beyond`, apart from `vessels`, so the card can delete her. Nothing else
        # reads `beyond`: the guard's model stays the in-range contacts.
        held = set(x for x in (params.get("held") or [""])[0].split(",")[:400] if x)
        try:                                      # a passage's floor (ais_traffic says why)
            floor_km = float((params.get("floor_km") or ["0"])[0])
        except ValueError:
            floor_km = 0.0
        if not math.isfinite(floor_km):
            floor_km = 0.0
        if floor_km > 0:                          # ONLY AN ASK is remembered (see _AIS_FLOOR_ASKED for why)
            _AIS_FLOOR_ASKED[:] = [floor_km, time.monotonic()]     # the session record asks with it (_ais_targets)
        if lat is None:
            return self._send(200, json.dumps({"ok": False, "vessels": [], "count": 0,
                              "area": {"mode": "none"}, "note": "no position for the AIS area"}))
        # ⚠ THE ANSWER IS ais_traffic's, THE SAME FUNCTION THE SESSION RECORD ASKS (2026-11-05): the page and the record
        # cannot disagree about the radius, the lake, or the test contacts with the service up or down. This handler
        # writes NOTHING to the log any more - the TargetRecorder does, round the boat, whether or not a page polls.
        # finite_only (the review of 2026-11-29, finding 19): nothing non-finite leaves by this GET either - the rule
        # of the 2026-10-16 review's finding 21
        self._send(200, json.dumps(finite_only(ais_traffic(lat, lon, held=held, floor_km=floor_km))), "application/json")

    def _serve_notices(self):
        """/api/notices?bbox=W,S,E,N[&fresh=S][&now=1] -> the Local Notice to Mariners in the box (notices.py): each
        notice with its summary, link, dates, geometry and when this console first saw it, and how the read stands. The
        page filters them to its plan (asv.html ntmMatch). `fresh`: the oldest read the page will take, s; `now=1`:
        read again now (the card's Read now). A read older than `fresh` is started BEHIND this answer."""
        try:
            bbox, q = self._bbox_from_query()
            fresh = float(q.get("fresh", ["3600"])[0])
            if not math.isfinite(fresh):
                raise ValueError("fresh is not finite")
        except (KeyError, ValueError, IndexError):
            return self._send(400, json.dumps({"error": "usage: /api/notices?bbox=W,S,E,N[&fresh=S][&now=1]"}))
        if NOTICES is None:
            return self._send(503, json.dumps({"error": "the notices are not set up"}))
        force = q.get("now", ["0"])[0] == "1"
        self._send(200, json.dumps(finite_only(NOTICES.query(bbox, fresh_s=fresh, force=force))))

    def _bbox_from_query(self):
        """Parse ?bbox=W,S,E,N off self.path - plain commas or %2C, parse_qs decodes
        both. Returns (bbox, query_dict) so a caller can read its own extra params from
        the SAME parse. Raises KeyError/ValueError/IndexError on anything malformed;
        each caller owns its own usage message. ONE function on purpose - _serve_enc and
        _serve_chartinfo carried byte-identical copies of this block (the anchor-x2
        lesson), and a parser fixed in one and not the other is exactly how the
        ais_service percent-decoding bug got to ship."""
        q = urllib.parse.parse_qs(self.path.split("?", 1)[1])
        bbox = [float(v) for v in q["bbox"][0].split(",")]
        if len(bbox) != 4:
            raise ValueError("bbox wants four edges")
        # ⚠ EDGES THAT ARE NUMBERS (the review of 2026-11-29, finding 57): float() reads "nan" and "inf", and a box of
        # them went on to the tile arithmetic, where int() raised - answered 502 in Python's words ("cannot convert float
        # NaN to integer"). Refused here, so each route answers its own usage.
        if not all(math.isfinite(v) for v in bbox):
            raise ValueError("bbox edges must be finite")
        return bbox, q

    def _serve_enc(self):
        # /api/enc?bbox=W,S,E,N&min_depth=X -> role-tagged ENC vector features.
        try:
            bbox, q = self._bbox_from_query()
            min_depth = float(q.get("min_depth", ["0"])[0])
            if not math.isfinite(min_depth):      # float("nan") parses: a NaN floor went out as bare NaN, which the page cannot parse
                raise ValueError("min_depth is not finite")
        except (KeyError, ValueError, IndexError):
            return self._send(400, json.dumps({"error": "usage: /api/enc?bbox=W,S,E,N&min_depth=X"}))
        # ⚠⚠ A BOX THE SIZE OF A STATE IS REFUSED, NOT EXTRACTED. The page asked for
        # bbox=-80.15,38.81,-75.10,42.18 - 5.05 x 3.38 degrees, Erie to Delaware Bay - because a
        # stale home sat 500 km from the boat, and this handler passed it straight to
        # fetch_enc_features. The operating area the page works in is a 10 km box; nothing the
        # console does legitimately needs more than a few of those. Refused in words so the
        # caller (and the operator reading its banner) learns WHY, instead of a request that
        # never returns and a chart page that stops responding on it.
        span_w, span_h = abs(bbox[2] - bbox[0]), abs(bbox[3] - bbox[1])
        if span_w > ENC_MAX_SPAN_DEG or span_h > ENC_MAX_SPAN_DEG:
            return self._send(400, json.dumps({"error": (
                "the requested area spans %.2f x %.2f degrees; the console extracts at most "
                "%.1f degrees on a side (about %d km) - set home nearer, or transit in legs"
                % (span_w, span_h, ENC_MAX_SPAN_DEG, int(ENC_MAX_SPAN_DEG * 111)))}))
        try:
            # LAYERED since 2026-10-11 (fetch_enc_layered's header): every band where it is the best there is,
            # and the water no chart covers said, not served as open water.
            data = fetch_enc_layered(bbox, min_depth)
        except Exception as e:  # never take the server down on a chart fetch
            return self._send(502, json.dumps({"error": str(e)}))
        # THE STATES' SPEED ZONES, MERGED INTO THE CHART (2026-10-16, Andy: "Try ingesting local data from state GIS portals
        # and merge into the NOAA environment"): their no-wake / speed polygons for this box, as features of role
        # "speed_zone", and `speed_sources` saying which state services answered (speed_zones.py). It never fails the chart.
        data = speed_zones.merge_into_chart(data, bbox, SPEED_ZONE_DIR, _enc_ssl())
        self._send(200, _json_body_yielding(data))

    def _serve_corridor(self):
        # /api/enc/corridor?id=<job> -> how far the read of the chart along a route has got (corridor_status).
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        st = corridor_status((q.get("id") or [""])[0])
        if st is None:
            return self._send(404, json.dumps({"error": "no such corridor read (usage: /api/enc/corridor?id=<job>)"}))
        self._send(200, json.dumps(st))

    def _serve_grid(self):
        # /api/enc/grid?tile=W,S,E,N -> a tile's planning grid (THE PASSAGE GRID), as made by a corridor read with
        # `grids` - served from disk only: a grid that is not made yet is a 404, never a chart read held in a GET.
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        try:
            tile = [float(v) for v in q["tile"][0].split(",")]
            if len(tile) != 4 or not all(math.isfinite(v) for v in tile):
                raise ValueError("four edges")
        except (KeyError, ValueError, IndexError):
            return self._send(400, json.dumps({"error": "usage: /api/enc/grid?tile=W,S,E,N (one 0.25 degree chart tile)"}))
        got = _grid_of_tile(tile, _grid_read(_grid_path(tile)))     # a grid of the tile kept now, or none
        if got is None:
            return self._send(404, json.dumps({"error": "no grid for that tile: read the chart along the passage first"}))
        self._send(200, got[1], "application/octet-stream")

    def _serve_chartinfo(self):
        # /api/chartinfo?bbox=W,S,E,N -> ENC cells + zone-of-confidence polygons
        # for the Chart source card. Separate from /api/enc by design (see
        # fetch_chart_info): no routing cache is touched.
        try:
            bbox, _ = self._bbox_from_query()
        except (KeyError, ValueError, IndexError):
            return self._send(400, json.dumps({"error": "usage: /api/chartinfo?bbox=W,S,E,N"}))
        try:
            data = fetch_chart_info(bbox)
        except Exception as e:                    # never take the server down on a chart fetch
            return self._send(502, json.dumps({"error": str(e)}))
        self._send(200, json.dumps(data))

    def do_POST(self):
        if self.path.split("?", 1)[0] == "/ask":   # a question to the manuals, not a command (_ask_post): before the
            return self._ask_post()                 # body is parsed as one, refused as one or recorded as one
        rx_t = time.time()                       # when the operator's request ARRIVED (the record's own t is later)
        body = self._read_json()
        refused = post_refusal(self.path, self.headers.get("Content-Type"), body)   # review #25: JSON, or a stop
        # ⚠ A BODY THAT IS JSON BUT NOT AN OBJECT IS REFUSED IN WORDS - EXCEPT BY A STOP (the review of 2026-11-29).
        # Nearly every route reads body.get(...), so a list, a number or null answered 500 naming a Python exception: 13
        # of the 16 routes the review's probe sent one. A stop is still taken whatever it carries, and an E-STOP that
        # cannot say "off" latches (estop_wants_latch), so those three read it as {}.
        if not refused and not isinstance(body, dict):
            if self.path in SUPERVISOR_ANY:
                body = {}
            else:
                refused = 400, {"error": "the request must be a JSON object, not %s - nothing was done"
                                         % ("null" if body is None else type(body).__name__)}
        # ⚠ AND SO IS A NUMBER JSON DOES NOT CARRY, OR ONE NO FLOAT HOLDS - EXCEPT BY A STOP (2026-12-11). json reads NaN,
        # Infinity, 1e999 (an infinity) and an integer of any length; a browser's JSON.stringify writes none of them, so
        # only a body made by hand carries one. A route checks the fields it reads, and no more: a NaN in a passage
        # point's time was SAVED, and the plan file then held a bare NaN the page could not parse; math.isfinite raises
        # OverflowError on an integer past a float's range (a 500 naming it). Refused here, naming where - and the
        # record carries the body with each such float null, for a NaN line is a lost line (_rec_num). Not by making
        # the body UNREADABLE: that reads as {}, and a route then took a field-less command where it had refused the
        # NaN in words (an approach radius). A stop takes such a body as {}, as it does a garbled one.
        if not refused and isinstance(body, dict):
            bad = _unservable_number_at(body)
            if bad and self.path in SUPERVISOR_ANY:
                body = {}
            elif bad:
                n = bad[1]
                refused = 400, {"error": "the request's %s is %s, which is not a number JSON carries (NaN, an infinity, or "
                                         "one past a float's range) - nothing was done"
                                         % (bad[0], "NaN" if n != n else "Infinity" if n == math.inf
                                            else "-Infinity" if n == -math.inf else _got(n))}
                body = finite_only(body)
        if not refused:              # review #14: one tab supervises; the others watch (a stop is still taken)
            refused = supervisor_refusal(self.path, self.headers.get("X-ASV-Client"), body)
        # perf_counter, NOT monotonic: on Windows monotonic is GetTickCount64, which steps every 15.6 ms - the first live
        # recording wrote ms 0.0 for nearly every command and 16.0 for the rest (2026-11-05)
        t0 = time.perf_counter()
        try:
            code, obj = refused if refused else self._dispatch_post(self.path, body)
        except Exception as e:
            # ⚠ EVERY ROUTE ANSWERS, AND IS RECORDED (review #10). Eight routes - the plan, the session
            # log, vessel, ports, comms, water level, environment and ROC - sit above the dispatcher's
            # own try, and an exception in any of them dropped the connection: no response for the page
            # (a "network error"), and nothing in the session log, because this line was never reached.
            code, obj = 500, {"error": "the console failed handling %s: %s: %s" % (self.path, type(e).__name__, e)}
            print("[http] %s raised: %s: %s" % (self.path, type(e).__name__, e), file=sys.stderr)
        # Record every command / setting / action + its outcome for playback. ⚠ EXCEPT THE HEARTBEAT (review #14):
        # a supervising tab reports in every SUPERVISOR_BEAT_S, and thirty records a minute of "a tab is still here"
        # would bury the record the operator actually reads. What MATTERS about supervision - a tab taking the post,
        # taking over, letting it go, going quiet, coming back - is written by the registry itself, as events.
        # ... and the page's own event posts are not commands at all: /api/logevent is in LOG_QUIET_POSTS (2026-11-05),
        # because its `client:<kind>` record already holds every byte of the body - each one was written TWICE.
        if LOG is not None and self.path not in LOG_QUIET_POSTS:
            LOG.command(self.path, _command_body(self.path, body), code,
                        obj.get("error") if isinstance(obj, dict) else None,
                        client=(self.headers.get("X-ASV-Client") or "")[:8] or None,
                        rx_t=rx_t, ms=(time.perf_counter() - t0) * 1000.0)
        self._send(code, json.dumps(finite_only(obj)))   # nothing non-finite leaves by a POST either (finding 21)

    def _dispatch_post(self, path, body):
        """Route a POST to its handler; return (http_code, response_obj). Split
        out of do_POST so the session recorder can log a single uniform outcome."""
        if path == "/api/mission":
            try:
                rev = save_mission(body)
                # A plan with lines or waypoints being saved IS a mission being planned (the log quiet rule).
                if body.get("lines") or body.get("waypoints"):
                    ENGINE._log_wake("mission planned")
            except PlanRefused as e:
                return 400, {"error": str(e)}
            except PlanConflict as e:
                return 409, {"error": str(e), "rev": e.rev}
            except (OSError, MissionUnavailable) as e:
                return 503, {"error": "the plan could not be saved: %s" % e}
            log_mission_saved(rev)
            return 200, {"ok": True, "rev": rev}
        if path == "/api/areas":
            # THE AREAS FROM A FILE (2026-11-27): {areas: the list and its state, or null for none} - an import
            # (save_areas) - or {state: ...}, the run order, the card and the carry alone (save_area_state). Not a
            # command: it moves nothing. A list's command record is summarized (_command_body).
            if not isinstance(body, dict) or ("areas" in body) == ("state" in body):
                return 400, {"error": "an area list must come as {areas: ...} or its state as {state: ...} - nothing was saved"}
            try:
                if "areas" in body:
                    save_areas(body.get("areas"))
                else:
                    save_area_state(body.get("state"))
            except AreasStale as e:
                return 409, {"error": str(e)}
            except AreasRefused as e:
                return 400, {"error": str(e)}
            except MissionUnavailable as e:
                return 503, {"error": "the area list's state could not be saved: %s" % e}
            except OSError as e:
                return 503, {"error": "the area list could not be saved: %s" % e}
            return 200, {"ok": True}
        if path == "/api/enc/corridor":
            # READ THE CHART ALONG A ROUTE (2026-10-11, step 3 of the long-transit plan): {route: [{lat, lon}], half_km}
            # starts - or rejoins - the read of every tile within half_km of it ({max_tiles}: refused with the count
            # past the asker's own limit); {cancel: id} takes back one ask on one (it stops when none is left). Not a
            # command: it moves nothing, and any tab may ask. (corridor_start's block header; corridor_post.)
            code, out = corridor_post(body)
            return code, out             # (a literal pair, as every return here is: tests/http_contract.py 2)
        if path == "/api/supervisor":
            # A tab reporting in (review #14). `take` claims the post; `release` gives it up on unload. An id that is
            # not text is no id (the review of 2026-11-29): a list was taken as the tab "['tabA']", and took the post.
            cid = body.get("id") if isinstance(body.get("id"), str) else None
            snap = (SUPERVISION.release(cid) if body.get("release")
                    else SUPERVISION.beat(cid, take=bool(body.get("take")), busy_s=_busy_seconds(body.get("busy_s")),
                                          # the supervising page's AVOIDING flag, for every other page (2026-11-03).
                                          # PRESENCE, not value: only the beat speaks about it - see beat's note.
                                          avoiding=body.get("avoiding"), set_avoiding=("avoiding" in body)))
            return 200, {"ok": True, "supervisor": snap, "you": bool(cid and snap.get("holder") == str(cid)[:64])}
        if path == "/api/logevent":
            # Client-supplied structured event for the session log (e.g. the
            # per-survey-line plan-vs-actual table). Recorded as a clean event.
            kind = str(body.get("kind") or "client_event")[:64]
            data = body.get("data") if isinstance(body.get("data"), dict) else {"value": body.get("data")}
            # `data` is CLIENT-supplied and reaches event() as **kwargs, where the keys
            # "kind" and "self" collide with the signature - a legal JSON body was a
            # TypeError that dropped the connection with no response and killed the
            # handler thread (this branch sits before the dispatch try, so nothing
            # caught it; reproduced live before fixing). RENAME rather than refuse: a
            # session log should swallow an odd field name, not reject the operator's
            # event over it - and the flat record shape stays intact for playback.
            # ... and "t" and "iso" too (the review of 2026-11-29): rec.update(payload) wrote a page's own "t" over the
            # record's time, and playback then placed the event wherever that value said.
            data = {(k + "_" if k in ("kind", "self", "t", "iso") else k): v for k, v in data.items()}
            # WHICH TAB SAID IT (2026-11-05): the first 8 characters of X-ASV-Client, the cut the supervisor_* records
            # make. A key the page cannot send (it would arrive as data); absent when the page sent no header.
            tab = (self.headers.get("X-ASV-Client") or "")[:8] if getattr(self, "headers", None) is not None else ""
            if tab:
                data["_tab"] = tab
            # ... but not while the recording is quiet: the page's activity and health rows every
            # 30 s are exactly the growth the quiet rule stops. Answered 200 either way.
            if LOG is not None and not LOG.quiet:
                LOG.event("client:" + kind, **data)
                LOG.incident_trigger(kind, data)    # a page safety episode keeps the 4 Hz frames round it (incident)
            return 200, {"ok": True}
        if path == "/api/vessel":
            # Switch the active vessel. Only when SAFE (disarmed, not e-stopped,
            # idle) - swapping physics under a running boat is incoherent. In sim
            # mode we respawn so the new spawn/params take effect immediately.
            # (the review of 2026-11-29: an id that was a number answered 500 - and then "missing vessel id", which it
            #  was not)
            vid = body.get("id")
            if vid is not None and not isinstance(vid, str):
                return 400, {"error": "a vessel id must be text (got %r)" % (vid,)}
            vid = (vid or "").strip()
            if not vid:
                return 400, {"error": "missing vessel id"}
            st = ENGINE.state()
            why = _switch_blocked(st, "switching vessel")
            if why:
                return 409, {"error": why}
            try:
                v = load_vessel(vid)
            except (OSError, ValueError) as e:
                return 400, {"error": "vessel '%s': %s" % (vid, e)}
            apply_vessel(v)
            log_vessel_record("switch")             # the hull in force from here on, as a record of its own
            if st.get("mode") == "sim":
                # a POWER-CYCLE, not a bare reconnect: HOME, its ROC, the launch grant and the behavior go with the old
                # boat, as at a Reset (Engine.power_cycle)
                ENGINE.power_cycle(None, "Vessel switched to %s - fresh sim boot at the spawn: energy full, SAFE, no "
                                         "plan or home." % (VESSEL.get("name") or vid))
            # the new profile may spawn in a completely different sea area - re-point the
            # AIS subscription, or the layer keeps streaming the previous one
            _rescope_ais_service()
            return 200, {"ok": True, "vessel": VESSEL}
        if path == "/api/ports":
            # TWO OPERATIONS, ONE ROUTE, told apart by what the body carries:
            #   {id}            -> switch to a port already in the registry
            #   {name,lat,lon}  -> ADD one and select it (the operator's own entry,
            #                      persisted, which is what "retained values" means)
            # Both are gated exactly like a vessel switch: moving the base under a
            # running boat is as incoherent as swapping its physics.
            st = ENGINE.state()
            why = _switch_blocked(st, "changing port")
            if why:
                return 409, {"error": why}
            found = None
            if body.get("name") is not None:
                if not isinstance(body.get("name"), str):               # (the review of 2026-11-29: a 500)
                    return 400, {"error": "a port's name must be text (got %r)" % (body.get("name"),)}
                if body.get("lat") is None or body.get("lon") is None:
                    # NAME ONLY -> FIND THE PLACE. This is the difference between a
                    # bookmark and a way of starting work somewhere: the operator types
                    # "Nome, Alaska" and the console goes there, rather than requiring
                    # them to have navigated there already.
                    #
                    # SYNCHRONOUS ON PURPOSE, and bounded. It is one operator-initiated
                    # lookup (a geocode, then an ENC extract to find water), not a poll,
                    # and the answer IS the thing being created - deferring it would mean
                    # creating a port with no position and correcting it later.
                    g = geocode_place(body["name"])
                    if not g:
                        return 400, {"error": "could not find a place called %r "
                                              "(no geocoder, or no such place)" % body["name"]}
                    glat, glon, disp = g
                    # A GEOCODER RETURNS A TOWN CENTER, WHICH IS ON LAND. Snap to charted
                    # water this hull can float in, or say plainly that it could not.
                    snap = snap_to_water(glat, glon, MIN_NAV_DEPTH_M)
                    if snap.get("ok"):
                        body = dict(body, lat=snap["lat"], lon=snap["lon"])
                        found = {"geocoded": disp, "place": {"lat": glat, "lon": glon},
                                 "snapped": True, "depth_m": snap.get("depth_m"),
                                 "moved_m": snap.get("moved_m"), "note": snap.get("note")}
                    else:
                        # Still create it at the place center - the operator can see the
                        # chart and move it - but do NOT pretend it is a berth.
                        body = dict(body, lat=glat, lon=glon)
                        found = {"geocoded": disp, "place": {"lat": glat, "lon": glon},
                                 "snapped": False, "note": snap.get("note")}
                        if snap.get("failed"):
                            # the chart could not be read: the water was NOT checked - a different
                            # message to the operator, and to data_routes a skip, not a finding
                            found["chart_failed"] = True
                # ⚠⚠ THE GATE ABOVE IS NOW UP TO ~110 s OLD - a geocode (20 s) plus
                # snap_to_water (90 s) - and the operator had the console for all of it.
                # RE-TAKE it against the state this mutation will actually meet. Arming and
                # Starting during the lookup was answered ok:True while the respawn below
                # (Engine.power_cycle) tore the running SimVcu down and put the boat at the new base,
                # thousands of kilometers away, mid-run.
                # ⚠ IT HAS TO BE HERE AND NOT LOWER: by the time PORTS is rewritten the
                # in-memory registry has already changed, so a refusal there would leave the
                # console half-moved. Nothing has been mutated at this point.
                st = ENGINE.state()
                why = _switch_blocked(st, "changing port")
                if why:
                    return 409, {"error": why}
                try:
                    p = validate_port(body, "port")
                except ValueError as e:
                    return 400, {"error": str(e)}
                if found:
                    p["note"] = (("%s. " % found["geocoded"]) +
                                 (found.get("note") or ""))[:400]
                    p["unverified"] = not found["snapped"]
                # An id collision REPLACES rather than duplicating: re-adding "Lewes, DE"
                # with a corrected position must fix the entry, not leave two of them.
                base_was = base_in_force()
                PORTS["ports"] = [q for q in PORTS["ports"] if q["id"] != p["id"]] + [p]
                PORTS["active"] = p["id"]
            else:
                pid = body.get("id")                    # (2026-11-29: a number was a 500, then "unknown port ''")
                if pid is not None and not isinstance(pid, str):
                    return 400, {"error": "a port id must be text (got %r)" % (pid,)}
                pid = (pid or "").strip()
                if not any(q["id"] == pid for q in PORTS["ports"]):
                    return 400, {"error": "unknown port '%s'" % pid}
                base_was = base_in_force()
                PORTS["active"] = pid
            saved = save_ports()
            apply_port()
            # ⚠ A MANUAL WATER LEVEL DOES NOT GO WITH THE CONSOLE TO ANOTHER BASE (Andy, asked 2026-12-05: "Clear it").
            # The number typed in the Water m box is the level of the water it was typed for. It used to survive the
            # change, and was then added to every charted depth at the new base IN PLACE OF that water's own station -
            # one harbor's figure under another's chart - until someone emptied the box. It is dropped HERE, once the
            # change has gone through: a refused or malformed one returned above and touched nothing. The reply says
            # which number went, so the page's port-change note can, and the port's record keeps it. The monitor
            # polls its stations under an override too; what it holds for the old base is dealt with below.
            # ... AND ONLY WHEN THE BASE CHANGED (the review of b664da5): a switch to the port already in force, at the same
            # place - a second tab whose picker had not followed - cleared the level typed for that very water.
            changed = base_in_force() != base_was
            water_cleared = WATER.clear_manual(by=_client_tab(self)) if changed else None
            # the base in force, its spawn and model, as a record of its own
            log_port_record("switch", found=found, water_cleared=water_cleared)
            # ⚠ AND THE LEVEL READ AT THE OLD BASE GOES WITH A SIMULATOR'S POSITION THERE (the review of b664da5; the
            # 2026-12-06 follow-ups). The monitor's position for her is the last fix it was fed. A simulator's is the old
            # base's: with no link up the level read there stood in this reply and on every tab as "the nearest
            # station's" at a base it was never read for, and a simulator restarted below at the new base carried it for
            # a few seconds more, until its first fix's read landed. It is forgotten: chart datum, said "waiting for a
            # GPS fix", until a fix lands, which reads at once. Forgotten before the restart, so the frame it publishes
            # says so too (and once more after it: below). A REAL BOAT'S IS KEPT (keep_real): her water is where she is,
            # whatever the base - on a real link that was up it was forgotten too, and chart datum said until her next
            # fix's read landed.
            if changed:
                WATER.forget_position(keep_real=True)
            if st.get("mode") == "sim":
                # respawn at the new base - a POWER-CYCLE, not a bare reconnect: HOME stayed at the OLD base (only
                # reset() cleared it), so the RTH was refused and nothing re-armed it (Engine.power_cycle)
                _act = next((q for q in PORTS["ports"] if q["id"] == PORTS["active"]), None) or {}
                ENGINE.power_cycle(None, "Base changed to %s - fresh sim boot at its spawn: energy full, SAFE, no "
                                         "plan or home." % (_act.get("name") or PORTS["active"]))
                # ... AND AGAIN ONCE THE OLD SIMULATOR HAS STOPPED: its link was stopped inside power_cycle, and a frame it
                # was handling then could still feed the old base's fix after the forgetting above, and that fix's read
                # land as the new base's level. At worst this forgets the new simulator's first fix too - her next one
                # feeds it again, and reads at once. ONLY WHEN THE BASE CHANGED, as the forgetting above (22i's rule).
                # tests/reading_age.py 13n.
                if changed:
                    WATER.forget_position()
            else:
                # ⚠ EVERY TAB HEARS OF IT NOW, LINK OR NONE (the review of b664da5). A tab reads the level in force off a
                # state frame, and with no link up nothing published one: the tab that changed the port went on showing
                # and applying the level just cleared, and no other tab heard. The power-cycle above publishes its own.
                ENGINE._push_state()
            # a different base is a different sea area - re-point the AIS subscription
            _rescope_ais_service()
            out = {"ok": True, "active": PORTS["active"], "ports": PORTS["ports"],
                   "saved": saved, "spawn": {"lat": SPAWN_LAT, "lon": SPAWN_LON},
                   "water": WATER.snapshot()}          # the level in force now: the page adopts it, as /api/waterlevel's
            if water_cleared is not None:
                out["water_cleared"] = round(water_cleared, 3)   # the manual level dropped, m (absent: there was none)
            if found:
                out["found"] = found          # what the name resolved to, and whether
            return 200, out                   # it had to be moved to reach water
        if path == "/api/comms":
            # TEXT, OR LEFT AS IT WAS (the review of 2026-11-29): a host that was an object was stored, written to
            # comms_config.json and handed to the prober.
            def _txt(k):
                v = body.get(k)
                return v if isinstance(v, str) else None
            COMMS.configure(mode=_txt("mode"), host=_txt("host"), username=_txt("username"), password=_txt("password"))
            return 200, {"ok": True}
        if path == "/api/waterlevel":
            if "manual_offset" in body:
                mo = body.get("manual_offset")
                # Guarded like /api/env's floats. This branch sits BEFORE the dispatch's
                # try/except, so a bare float("abc") here did not become a 4xx - it
                # unwound _dispatch_post, dropped the connection with NO response and
                # killed the handler thread with a traceback (reproduced live before
                # fixing). The client saw nothing at all - worse than the ais/radius
                # shape, which at least answered before dying.
                try:
                    WATER.set_manual(None if mo in (None, "") else float(mo), by=_client_tab(self))
                except (TypeError, ValueError):
                    return 400, {"error": "manual_offset must be numeric (meters), or empty to clear"}
                # ⚠ EVERY TAB HEARS OF IT NOW, LINK OR NONE (the review of the 2026-12-06 fixes), as of a port change: a
                # tab reads the level in force off a state frame, and with no link up nothing published one - a level
                # typed, or emptied, in one tab was applied to no other tab's depths until a link came up.
                # tests/run_link_control.py 22k.
                ENGINE._push_state()
            if body.get("refresh"):
                WATER.refresh_now()
            return 200, {"ok": True, "water": WATER.snapshot()}
        if path == "/api/sim/buoys":
            # BUOYS DRIFT (2026-12-04, sim_buoys.py): {buoys: [{lat, lon, r, name}]} - the chart page's floating buoys,
            # their watch circles' radii and names, added to the simulator's (a buoy held keeps where it lies). The
            # simulator's only: a real boat meets her buoys where the water has put them.
            if ENGINE._mode != "sim":
                return 409, {"error": "drifting buoys are a simulator rehearsal - a real boat meets the real ones"}
            try:
                got = SIM_BUOYS.load(body.get("buoys"))
            except ValueError as e:
                return 400, {"error": "%s - nothing was loaded" % e}
            return 200, dict(got, ok=True)
        if path == "/api/env":
            # SIM environmental override / control (see EnvMonitor).
            if "enabled" in body:
                ENV.set_enabled(bool(body.get("enabled")))
            if body.get("auto"):                    # drop the manual override -> live buoys
                ENV.set_manual({"clear": True})
            man = {k: body[k] for k in ("wind_kn", "wind_from", "gust_kn", "hs_m", "tp_s", "wave_from")
                   if k in body}
            if man:
                try:
                    ENV.set_manual(man)
                except (TypeError, ValueError):
                    return 400, {"error": "env override values must be numeric"}
            if body.get("refresh"):
                ENV.refresh_now()
            return 200, {"ok": True, "env": ENV.snapshot()}
        if path == "/api/roc":
            # ROC registry + the position DATA-STREAM ingest. `op:"feed"` is the
            # external HTTP push (any GPS bridge / ship nav PC posts here); the rest
            # are card actions. Every op returns the fresh snapshot so the UI syncs.
            op = body.get("op")
            try:
                if op == "add":
                    if body.get("offset") is not None and not isinstance(body.get("offset"), dict):
                        # (the review of 2026-11-29: text here was a 500, then a 400 in Python's own words)
                        return 400, {"error": "a ROC's offset must be an object {range_m, bearing_deg, ref} (got %r)"
                                              % (body.get("offset"),)}
                    rid = ROC.add(body.get("kind", "shore"), body.get("name"),
                                  lat=_opt_coord(body.get("lat"), "lat"),
                                  lon=_opt_coord(body.get("lon"), "lon"), offset=body.get("offset"))
                    return 200, {"ok": True, "id": rid, "roc": ROC.snapshot()}
                if op == "update":
                    ok = ROC.update(body.get("id"), name=body.get("name"),
                                    lat=_opt_coord(body.get("lat"), "lat"),
                                    lon=_opt_coord(body.get("lon"), "lon"))
                    return (200 if ok else 404), {"ok": ok, "roc": ROC.snapshot()}
                if op == "offset":
                    ok = ROC.set_offset(body.get("id"), range_m=_opt_float(body.get("range_m")),
                                        bearing_deg=_opt_float(body.get("bearing_deg")),
                                        ref=body.get("ref"))
                    return (200 if ok else 404), {"ok": ok, "roc": ROC.snapshot()}
                if op == "motion":                       # ship heading/speed (applies live when active)
                    ok = ROC.set_motion(body.get("id"), heading=_opt_float(body.get("heading")),
                                        speed_kn=_opt_float(body.get("speed_kn")))
                    return (200 if ok else 404), {"ok": ok, "roc": ROC.snapshot()}
                if op == "confirm":                      # staged -> active (a ship starts steaming)
                    ok = ROC.confirm(body.get("id"))
                    return (200 if ok else 409), {"ok": ok, "roc": ROC.snapshot()}
                if op == "hold":                         # active -> staged (stop a ship)
                    ok = ROC.hold(body.get("id"))
                    return (200 if ok else 404), {"ok": ok, "roc": ROC.snapshot()}
                if op == "gps_attach":                   # drive a ROC from a real GPS NMEA feed
                    ok = ROC.attach_gps(body.get("id"), host=body.get("host"),
                                        port=body.get("port"), udp=bool(body.get("udp")),
                                        sim=bool(body.get("sim")))
                    return (200 if ok else 409), {"ok": ok, "roc": ROC.snapshot()}
                if op == "gps_detach":
                    ok = ROC.detach_gps(body.get("id"))
                    return (200 if ok else 404), {"ok": ok, "roc": ROC.snapshot()}
                if op == "remove":
                    ok = ROC.remove(body.get("id"))
                    return (200 if ok else 404), {"ok": ok, "roc": ROC.snapshot()}
                if op == "select_home":
                    ok = ROC.select_home(body.get("id"))
                    return (200 if ok else 404), {"ok": ok, "roc": ROC.snapshot()}
                if op == "clear_home":
                    ROC.clear_home()
                    return 200, {"ok": True, "roc": ROC.snapshot()}
                if op == "feed":
                    # ⚠ THE EXTERNAL PUSH IS THE LEAST TRUSTED INPUT ON THIS CONSOLE - any
                    # GPS bridge or ship nav PC posts here - and it was the only coordinate
                    # path with no range guard at all.
                    ok = ROC.feed(body.get("id"), _coord(body["lat"], "lat"),
                                  _coord(body["lon"], "lon"),
                                  cog=_opt_float(body.get("cog")), sog=_opt_float(body.get("sog")))
                    return (200 if ok else 404), {"ok": ok}
                return 400, {"error": "unknown roc op: %r" % op}
            except (KeyError, TypeError, ValueError, AttributeError) as e:    # (an offset that was text: a 500, 2026-11-29)
                return 400, {"error": "bad roc request: %s" % e}
        try:
            if path == "/api/connect":
                ENGINE.connect(body.get("mode", "sim"), body.get("host", ""),
                               body.get("port", DEFAULT_VCU_PORT), body.get("transport", "tcp"))
            elif path == "/api/disconnect":
                ENGINE.disconnect()
            elif path == "/api/cmd/arm":
                ENGINE.set_armed(bool(body.get("on")))
            elif path == "/api/cmd/upload":            # optional ENC-aware run path
                ENGINE.upload(body.get("route"), body.get("hold_clear_m"), body.get("completion"))
            elif path == "/api/cmd/start":
                # `supervisor_release`: only the chart's SUPERVISION LOST alert sends it - see Engine.start
                ENGINE.start(release=bool(body.get("supervisor_release")))
            elif path == "/api/cmd/pause":
                ENGINE.pause()
            elif path == "/api/cmd/stop":
                ENGINE.stop()
            elif path == "/api/cmd/estop":
                ENGINE.set_estop(estop_wants_latch(body))  # only an explicit off releases (review #25)
            # `hold_clear_m` on the four holding behaviors is the console's certified clear
            # disc around the end point (hold.js) - absent means the vessel re-approaches
            # direct, exactly as it always did.
            elif path == "/api/cmd/rth":               # optional ENC-aware detour route
                ENGINE.return_home(body.get("route"), body.get("hold_clear_m"),
                                   body.get("coast_from_m"))
            elif path == "/api/cmd/goto":              # behavior: drive to a point + hold
                ENGINE.go_to(body.get("lat"), body.get("lon"), body.get("route"),
                             body.get("hold_clear_m"), body.get("coast_from_m"))
            elif path == "/api/cmd/transit":           # behavior: follow a transit line + hold
                ENGINE.transit(body.get("route"), body.get("hold_clear_m"), body.get("coast_from_m"))
            elif path == "/api/cmd/hold":              # behavior: station-keep here
                ENGINE.hold(body.get("hold_clear_m"))
            elif path == "/api/cmd/reapproach":        # the routed way back onto station
                ENGINE.reapproach(body.get("route"), body.get("hold_clear_m"), body.get("run_seq"))
            elif path == "/api/cmd/hold_clear":        # the hold disc re-certified while she holds
                ENGINE.hold_clear(body.get("hold_clear_m"), body.get("note"))
            elif path == "/api/cmd/escape":            # the in-extremis guard's OWN maneuver
                ENGINE.escape(body.get("lat"), body.get("lon"), body.get("hold_clear_m"))
            elif path == "/api/cmd/amend":             # deviate the RUNNING plan, keep the run
                ENGINE.amend(body.get("route"), body.get("note"))
            elif path == "/api/cmd/sethome":           # home = the chosen point, or the present fix
                ENGINE.set_home(body.get("lat"), body.get("lon"))
            elif path == "/api/cmd/approach":          # live-tune waypoint approach radius
                # ⚠ NOT `float(...)` HERE. That raised ValueError on a non-numeric body and the
                # handler answered 500; the Engine validates it and refuses in words, like
                # every other command input.
                ENGINE.set_approach(body.get("m", WP_APPROACH_M))
            elif path == "/api/cmd/speed":             # live speed change (low|survey|high)
                ENGINE.set_speed(str(body.get("speed", "survey")))
            elif path == "/api/ais/radius":            # live AIS DISPLAY radius (km)
                # Display only. It never restarts the service: the subscription already
                # collects AIS_COLLECT_RADIUS_KM, so every radius up to that is in hand
                # and a change is instant. Clamped to the collected area, because asking
                # to see further than was collected would show nothing extra and quietly
                # imply the sea beyond is empty.
                global AIS_SHOW_RADIUS_KM
                try:                                    # a word or a list answered 500 (the review of 2026-11-29)
                    km = float(body.get("km", AIS_SHOW_RADIUS_KM))
                except (TypeError, ValueError):
                    km = float("nan")
                if not math.isfinite(km):
                    return 400, {"error": "km must be a number of kilometers"}
                km = max(1.0, min(AIS_COLLECT_RADIUS_KM, km))
                AIS_SHOW_RADIUS_KM = km
                # RETURN THE TUPLE, never send from here. _dispatch_post's contract is
                # (code, obj) and do_POST both sends it AND logs it. Sending directly
                # returned None into `code, obj = ...`, which raised AFTER the client
                # already had its 200 - so the endpoint looked perfectly healthy while
                # every call killed the handler thread and skipped the session log.
                return 200, {"ok": True, "show_km": km, "collect_km": AIS_COLLECT_RADIUS_KM}
            elif path == "/api/ais/test":              # sim only: place a moored test contact, or clear them
                # A REHEARSAL, NEVER A LIVE FEED'S PEER (2026-09-27): a real link gets real traffic only, so a
                # synthetic hull can never sit in the model beside a real one on the water.
                if ENGINE._mode != "sim":
                    return 409, {"error": "test contacts are a simulator rehearsal - a real link gets real traffic"}
                if body.get("clear"):
                    with _AIS_TEST_LOCK:
                        n = len(AIS_TEST_CONTACTS)
                        del AIS_TEST_CONTACTS[:]
                    return 200, {"ok": True, "cleared": n}
                try:
                    lat, lon = float(body.get("lat")), float(body.get("lon"))
                except (TypeError, ValueError):
                    return 400, {"error": "the test contact needs a position (lat, lon)"}
                if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
                    return 400, {"error": "the test contact needs a position on the globe"}
                # ⚠ NUMBERS, FINITE, OR REFUSED IN WORDS (the review of 2026-11-29). A word answered 500; Infinity was
                # taken, and GET /api/ais then served it as bare Infinity/NaN, which no JSON parser takes - the page's
                # AIS poll failed every time until the contacts were cleared.
                nums = {}
                for k in ("sog", "cog", "heading", "length", "beam"):
                    x = body.get(k)
                    if x is None:
                        nums[k] = None
                        continue
                    if isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x):
                        return 400, {"error": "the test contact's %s must be a finite number (got %r)" % (k, x)}
                    nums[k] = float(x)
                dim = body.get("dim")
                if dim is not None and not (isinstance(dim, dict) and set(dim) <= {"a", "b", "c", "d"} and all(
                        isinstance(d, (int, float)) and not isinstance(d, bool) and math.isfinite(d)
                        for d in dim.values())):
                    return 400, {"error": "the test contact's dim must be {a, b, c, d}: finite meters from its antenna"}
                with _AIS_TEST_LOCK:
                    n = len(AIS_TEST_CONTACTS) + 1
                    v = {"mmsi": 990000000 + n, "name": str(body.get("name") or ("TEST-%d" % n))[:20],
                         "lat": lat, "lon": lon,
                         "sog": max(0.0, nums["sog"] or 0.0), "cog": nums["cog"],
                         "heading": nums["heading"] if nums["heading"] is not None else 90.0,
                         "type": None, "cat": "test", "nav": None, "src": "test", "srcs": ["test"],
                         "dim": dim, "length": nums["length"], "beam": nums["beam"]}
                    AIS_TEST_CONTACTS.append(v)
                return 200, {"ok": True, "vessel": v, "count": len(AIS_TEST_CONTACTS)}
            elif path == "/api/cmd/reset":             # sim power-cycle: full energy, spawn, clean slate
                ENGINE.reset()
                _ais_follow(SPAWN_LAT, SPAWN_LON, at_spawn=True)   # back at the spawn: the AIS area too
                                                                  # (a click-spawn may have moved it)
            elif path == "/api/cmd/spawn":             # sim: place the boat at a clicked point
                try:
                    slat = float(body.get("lat")); slon = float(body.get("lon"))
                except (TypeError, ValueError):
                    raise VcuProtocolError("spawn needs a numeric lat/lon")
                if not (-90.0 <= slat <= 90.0 and -180.0 <= slon <= 180.0):
                    raise VcuProtocolError("spawn lat/lon out of range")
                ENGINE.reset(spawn={"lat": slat, "lon": slon})
                _ais_follow(slat, slon)                # outside the subscribed box: the AIS area follows her
            elif path == "/api/cmd/berth":             # the launch grant (R16): latch, or drop
                # ⚠ THE SERVER STORES IT AND DOES NOT INTERPRET IT. Every rule about what a
                # grant covers, where it applies and when it ends is the page's, against the
                # chart the page holds; the server has no keep-out model and must not appear
                # to have an opinion. What it owns is that the fact SURVIVES a handover.
                if body.get("drop"):
                    ENGINE.set_berth(None)
                else:
                    try:
                        blat = float(body.get("lat")); blon = float(body.get("lon"))
                    except (TypeError, ValueError):
                        raise VcuProtocolError("berth needs a numeric lat/lon")
                    if not (-90.0 <= blat <= 90.0 and -180.0 <= blon <= 180.0):
                        raise VcuProtocolError("berth lat/lon out of range")
                    by = str(body.get("by") or "operator")[:32]
                    ENGINE.set_berth({"at": {"lat": blat, "lon": blon},
                                      "t": time.time(), "by": by})
            elif path == "/api/cmd/energy":            # energy override (report full) on/off, all modes
                # ... or, in the simulator, `level` - the tank (L) or pack (V) put where a rehearsal of the fuel
                # RTH wants it (2026-10-11)
                # A body that is not an object ([], "unlimited", 5) is the same 400 in words - it fell to the catch-all as
                # a 500 naming a Python attribute (2026-11-10 review)
                if not isinstance(body, dict):
                    return 400, {"error": "energy needs unlimited: true or false (the override) - or level: a "
                                          "number, the simulator's fuel rehearsal"}
                if "level" in body:
                    try:
                        lv = float(body.get("level"))
                    except (TypeError, ValueError):
                        lv = float("nan")
                    if not math.isfinite(lv):
                        return 400, {"error": "level must be a number - liters of fuel, or the pack's volts"}
                    ENGINE.set_energy_level(lv)
                else:
                    # ⚠ TRUE OR FALSE, OR IT IS REFUSED (2026-11-10). bool(body.get("unlimited")) read a body that
                    # named neither key - an empty one, a mistyped one - as OFF and answered 200 "Energy override OFF":
                    # a post that never mentioned the override could drop it. And the string "false" read as ON.
                    if not isinstance(body.get("unlimited"), bool):
                        return 400, {"error": "energy needs unlimited: true or false (the override) - or level: a "
                                              "number, the simulator's fuel rehearsal"}
                    ENGINE.set_energy_override(body["unlimited"])
            else:
                return 404, {"error": "not found"}
            return 200, {"ok": True, "state": ENGINE.state()}
        except VcuProtocolError as e:
            return 409, {"error": str(e), "state": ENGINE.state()}
        except Exception as e:
            return 500, {"error": str(e)}

    def _serve_events(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        q = ENGINE.subscribe()
        try:
            self.wfile.write(b"data: " + json.dumps(finite_only(ENGINE.state())).encode() + b"\n\n")
            self.wfile.flush()
            while True:
                try:
                    data = q.get(timeout=SUPERVISOR_BEAT_S)
                    self.wfile.write(b"data: " + data.encode() + b"\n\n")
                except queue.Empty:
                    # ⚠ AN IDLE STREAM TICKS WHERE IT USED TO SEND A COMMENT (2026-09-16). The page reports in to the
                    # supervision registry as it handles THIS stream, so a console with no frame to send - no link
                    # yet, a link lost - must still send something the page can see, once a beat. A named event is
                    # that and no more: it never reaches onmessage, so it cannot pass for a telemetry frame and hold
                    # a link dot green over readouts that have stopped (review #12).
                    self.wfile.write(b"event: tick\ndata: {}\n\n")
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            ENGINE.unsubscribe(q)


BROWSER_EXES = {
    "edge": ["msedge", r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
             r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"],
    "chrome": ["chrome", r"C:\Program Files\Google\Chrome\Application\chrome.exe",
               r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"],
}


def _browser_exe(pref):
    """The browser's own executable, where it can be found: on the PATH, or at its usual Windows install paths."""
    for c in BROWSER_EXES.get(pref, []):
        p = c if os.path.isabs(c) else shutil.which(c)
        if p and os.path.exists(p):
            return p
    return None


def pick_browser(pref):
    """The browser the console opens its windows in.

    ⚠ EACH WINDOW ITS OWN, NEVER TWO TABS OF ONE (2026-10-17, the performance review). Python's `webbrowser` takes its
    `new=1` ("a new window") as a hint, and Edge on Windows ignores it: the Controls window opened as a second TAB beside
    the Chart (his screenshot of 16 October), and a tab behind another is a page the browser throttles and then puts to
    sleep. The Chart page runs the clearance guard, the speed governor and the RTH chain, and his last 40 sessions logged
    4.75 hours of it asleep. So where the executable is found it is launched itself, with --new-window, for every URL:
    the Chart and the Controls each open as a window of their own, to be put side by side or on two screens."""
    exe = _browser_exe(pref)
    if exe:
        return webbrowser.BackgroundBrowser([exe, "--new-window", "%s"])
    candidates = []
    if pref == "edge":
        candidates = ["microsoft-edge", "msedge"]
    elif pref == "chrome":
        candidates = ["google-chrome", "chrome", "chromium", "chromium-browser"]
    for name in candidates:
        try:
            return webbrowser.get(name)
        except webbrowser.Error:
            continue
    return None


# --- third window: the CO-OPS page for the station driving the correction ---- #
# WHY IT IS DEFERRED, and why it cannot simply be opened next to the other two: the
# station is DERIVED FROM THE VESSEL'S GPS, and at process start there is no fix yet, so
# there is no station to open. This waits for the water monitor to resolve one.
#
# WHICH station: the PRIMARY - the nearest one actually returning data. That is the same
# station the chart-source card attributes the correction to, so the window and the card
# can never disagree. When three stations are in range the correction is an IDW blend of
# all of them (WATER_K / WATER_IDW_POWER, which predate this window), and a page showing
# one station would quietly misrepresent that - so the blend is PRINTED here, every
# contributor with its weight. `ok` is deliberately not required: a station with no data
# still names the right page, and "which water are we in" is worth answering even when
# the reading failed.
# --- WHO OPENS THESE WINDOWS, AND WHY IT IS NOT THIS PROCESS --------------- #
#
# Andy, 2026-09-02: first *"the weather browser tab and the tide browser tab do not update
# when ports are changed"*, then, on being shown that re-opening leaves a stale tab behind,
# *"switch to one tab that re-points itself."*
#
# ⚠ ONLY THE PAGE CAN DO THAT, AND THE REASON IS A BROWSER BOUNDARY. `webbrowser` hands a
# URL to the operating system and gets NO HANDLE BACK, so this process can open a tab and
# can never afterwards re-point or close it. A window handle held by a page CAN be
# navigated cross-origin by whoever opened it, so the console page owns both windows now -
# see `STATION_WINDOWS` in static/asv.html. It costs one click each, because `window.open`
# without a user gesture is blocked (measured, not assumed), and framing the pages instead
# is impossible: NDBC sends `X-Frame-Options: deny` with `frame-ancestors 'none'`.
#
# ⚠ SO THERE IS EXACTLY ONE OPENER, AND IT IS NOT HERE. A server-side opener kept "as a
# fallback" would put the duplicate tab straight back at start-up - two mechanisms racing
# to open the same window is the whole fault being fixed. What the server still owes the
# operator is the SENTENCE about which station is in use and what the correction is made
# of; `watch_station_report` prints that and opens nothing.
STATION_WATCH_POLL_S = 5.0        # a report line, not a control loop


def station_window_report(w, label, power, noun="reading", applied="value"):
    """One human line describing the reading behind an opened station page: the primary
    station, and the full IDW blend when there is one. Pure, so it is testable without a
    network or a browser.

    Shared by both station windows because the disclosure problem is identical - a page
    that shows ONE station standing in front of a reading blended from three - and the
    only differences are the label and the IDW power the monitor actually used. Two
    copies would drift the moment one of them learned something."""
    sid = w.get("station")
    if not sid:
        return None
    bits = ["station %s" % sid]
    if w.get("name"):
        bits.append(str(w["name"]))
    if w.get("dist_km") is not None:
        bits.append("%.1f km off" % w["dist_km"])
    line = "  %s window: " % label + " · ".join(bits)
    used = [g for g in (w.get("stations") or []) if g.get("id")]
    method = w.get("method") or ("idw%d" % len(used) if len(used) > 1 else "single")
    if len(used) > 1:
        ws = [1.0 / max(g.get("dist_km") or 0.01, 0.01) ** power for g in used]
        tot = sum(ws) or 1.0
        # ONE DECIMAL, not zero: inverse-SQUARE weighting means a station four times
        # further away contributes a sixteenth as much, so at Lewes (3.7 km against 22
        # and 26) the blend rounds to "100%, 0%, 0%" at integer precision and hides that
        # the far stations are in it at all. The decimal shows the primary dominating.
        blend = ", ".join("%s %.1f%%" % (g["id"], 100.0 * x / tot) for g, x in zip(used, ws))
        line += "\n    %s is %s over %d stations: %s" % (noun, method, len(used), blend)
        line += ("\n    the page shows the PRIMARY only - the applied %s is the blend"
                 % applied)
    else:
        line += " · %s from this station alone (%s)" % (noun, method)
    return line


# The two station windows, as DATA rather than two near-identical functions: each names
# where its reading comes from, how to turn a station id into a page, the IDW power its
# monitor used, and how far it looks. Adding a third would be another entry, not another
# copy of the wait loop.
#: Whether each station window is offered at all - set from --no-tide-window /
#: --no-weather-window at start-up and read by the console page, which owns the windows.
STATION_WINDOWS_ON = {"tide": True, "weather": True}

STATION_WINDOWS = {
    "tide":    {"label": "Tide", "url": lambda sid: tide_station_url(sid),
                "snap": lambda: WATER.snapshot(), "power": WATER_IDW_POWER,
                "max_km": WATER_MAX_KM, "what": "water-level station",
                "noun": "correction", "applied": "offset"},
    "weather": {"label": "Weather", "url": lambda sid: ndbc_station_url(sid),
                "snap": lambda: ENV.snapshot(), "power": ENV_IDW_POWER,
                "max_km": ENV_MAX_KM, "what": "weather buoy",
                "noun": "wind and sea", "applied": "forcing"},
}


def watch_station_report(kind, stop=None):
    """Say which station is being used, and what the correction behind it is made of -
    every time the resolved station CHANGES.

    ⚠ THIS OPENS NOTHING, AND THAT IS THE POINT. The console PAGE owns the tide and
    weather windows now (Andy, 2026-09-02: *"switch to one tab that re-points itself"*),
    because only a page can hold a window handle and navigate it in place - `webbrowser`
    hands a URL to the OS and gets none back, so the server could open a second tab and
    never re-point the first. Two openers would put the duplicate straight back.

    What the server still owes the operator is the SENTENCE. The applied water correction
    may be an inverse-distance blend of up to three gauges reported under the nearest
    one's name, and "the number on the card is not this station's own level" has to be
    STATED rather than left to be inferred. That is worth printing whether or not anyone
    ever opens the window, so this is not gated on --no-tide-window: the correction is
    applied to charted depths either way.
    """
    spec = STATION_WINDOWS[kind]
    last = None
    while not (stop is not None and stop.is_set()):
        try:
            w = spec["snap"]() or {}
            sid = w.get("station")
        except Exception:                      # a monitor mid-refresh is not an error
            sid = None
        if sid and sid != last:
            if last is not None:
                print("  %s station moved: %s -> %s" % (spec["label"], last, sid))
            report = station_window_report(w, spec["label"], spec["power"],
                                           spec["noun"], spec["applied"])
            if report:
                print(report)
            last = sid
        time.sleep(STATION_WATCH_POLL_S)
    return last


# --- STORAGE: what the console keeps on disk, and the room it has left (review #24) --- #
# Andy: "Logs and caches grow without limit. `logs/` is 471 MB across 190 files, and `charts/` is 4.4 GB."
# ⚠ NOTHING HERE DELETES A RECORD OR A CACHED CHART. The measurement removes nothing whatsoever. The one action the
# console takes is the one the operator asked for on 2026-09-15, having been shown the figures: "1. Compress logs over
# 30 days. 2. Do not limit chart cache size." So a session recording older than STORAGE_OLD_DAYS is COMPRESSED IN PLACE
# (compress_old_logs) - the same record at a thirty-fifth of the size, still listed and still served to playback under
# its own name, and readable with any gzip tool - and the original is removed only after the compressed copy has been
# read back and compared byte for byte. THE CHART CACHE IS NOT CAPPED, by the same decision: it is what lets an area
# already seen plan with the network down, and on his drive it costs 4.6 GB of 477.
# What the console owes him besides is to SAY - how much each holds, how much of the log is older than a month - and to
# warn when a drive it writes to runs low, which is the moment growth turns into a fault: a plan save refused (review
# #10's PLAN NOT SAVED), a session that stops recording.
# The trees are walked, and the compression runs, on a thread started by main(), never at import: tests import this
# module by the dozen, and the chart cache runs to a hundred thousand files.
STORAGE_CHECK_S = 1800.0          # re-measured this often
STORAGE_OLD_DAYS = 30             # a session log older than this is counted apart - and compressed
STORAGE_LOW_MB = 2048.0           # less free than this on a drive the console writes to is low
LOG_COMPRESS = True               # --no-log-compress leaves the old recordings as they are
LOG_COMPRESS_BUDGET_S = 30.0      # one pass spends at most this long; the rest waits for the next check


def _cluster_bytes(path):
    """The allocation unit of the drive holding `path` on Windows (GetDiskFreeSpaceW), else None - where os.stat's
    st_blocks says what a file occupies instead."""
    if os.name != "nt":
        return None
    try:
        import ctypes
        root = os.path.splitdrive(os.path.abspath(path))[0] + "\\"
        spc, bps = ctypes.c_ulong(), ctypes.c_ulong()
        if ctypes.windll.kernel32.GetDiskFreeSpaceW(ctypes.c_wchar_p(root), ctypes.byref(spc), ctypes.byref(bps),
                                                    None, None):
            return (spc.value * bps.value) or None
    except Exception:
        pass
    return None


_REPARSE_POINT = 0x400             # FILE_ATTRIBUTE_REPARSE_POINT: a junction, a symbolic link or a mounted volume


def _tree_size(root, old_before=None):
    """What the files under `root` hold and what they OCCUPY: {bytes, disk, files, old_bytes, old_disk, old_files,
    cluster}. An entry that vanishes or cannot be read mid-walk is skipped - a measurement never raises. Files modified
    before `old_before` (an epoch) are also counted as old.
    ⚠ OCCUPY, BECAUSE THAT IS WHAT THE DRIVE LOSES, AND IT CAN BE SEVERAL TIMES THE CONTENT. Measured on Andy's D: (256 KB
    clusters), 2026-09-15: charts/ holds 861 MB in 15,838 tile files and occupies 4.6 GB, so the "4.4 GB" in the review
    can only have been what it occupied. A readout of content alone would have contradicted the operator's own number.
    ⚠ A ROOT THAT IS A LINK IS MEASURED WHERE IT LEADS, AND PRICED BY THAT DRIVE. Found live: a charts/ junction on C:
    leading to D:\\Claude\\ASV\\charts was priced at C:'s 4 KB allocation unit and read 897 MB on disk - it occupies
    4.6 GB. A link or junction INSIDE the tree is not walked: is_dir(follow_symlinks=False) is True for a Windows junction
    (it is not a symlink), so the old walk counted another folder's files as this one's - or its own again, round a loop."""
    root = os.path.realpath(root)
    cluster = _cluster_bytes(root)
    t = {"bytes": 0, "disk": 0, "files": 0, "old_bytes": 0, "old_disk": 0, "old_files": 0, "cluster": cluster}
    stack = [root]
    while stack:
        d = stack.pop()
        try:
            with os.scandir(d) as it:
                for e in it:
                    try:
                        if e.is_dir(follow_symlinks=False):
                            if not getattr(e.stat(follow_symlinks=False), "st_file_attributes", 0) & _REPARSE_POINT:
                                stack.append(e.path)
                        elif e.is_file(follow_symlinks=False):
                            st = e.stat(follow_symlinks=False)
                            size = st.st_size
                            disk = (-(-size // cluster) * cluster if cluster
                                    else getattr(st, "st_blocks", None) * 512 if getattr(st, "st_blocks", None) is not None
                                    else size)
                            t["bytes"] += size
                            t["disk"] += disk
                            t["files"] += 1
                            if old_before is not None and st.st_mtime < old_before:
                                t["old_bytes"] += size
                                t["old_disk"] += disk
                                t["old_files"] += 1
                    except OSError:
                        continue
        except OSError:
            continue
    return t


def _fmt_mb(mb):
    return ("%.1f GB" % (mb / 1024.0)) if mb >= 1024 else ("%d MB" % round(mb))


_LOG_NAME_RE = re.compile(r"^asv_[0-9]{8}-[0-9]{6}\.jsonl$")   # a session recording, and nothing else in logs/


def _compress_one(path, st):
    """Gzip ONE recording beside itself, read the compressed copy back, compare it byte for byte, and only then remove
    the original. True when the recording is now compressed; on any failure the recording is left exactly as it was and
    the temp file is taken away. The mtime comes across, because the age of a record is the record's, not today's."""
    gz = path + ".gz"
    tmp = "%s.%d.%d.gz.part" % (path, os.getpid(), threading.get_ident())
    try:
        with open(path, "rb") as f:
            raw = f.read()
    except OSError as e:
        print("[logs] %s could not be read, left as it is: %s" % (os.path.basename(path), e), file=sys.stderr)
        return False
    try:
        with open(tmp, "wb") as f:
            # filename="" and an explicit mtime: the header carries no name or clock, so the same recording always
            # compresses to the same bytes and a re-run is not a different file.
            with gzip.GzipFile(filename="", mode="wb", fileobj=f, mtime=int(st.st_mtime)) as g:
                g.write(raw)
        with gzip.open(tmp, "rb") as g:
            back = g.read()
        if back != raw:
            raise OSError("the compressed copy does not read back as the recording (%d of %d bytes)" % (len(back), len(raw)))
        _replace_retrying(tmp, gz)
        os.utime(gz, (st.st_atime, st.st_mtime))
        os.remove(path)                                        # the record exists compressed before this line runs
        return True
    except (OSError, EOFError, gzip.BadGzipFile, zlib.error) as e:
        print("[logs] %s NOT compressed, left as it is: %s" % (os.path.basename(path), e), file=sys.stderr)
        return False
    finally:
        if os.path.exists(tmp):
            try:
                os.remove(tmp)
            except OSError:
                pass


def compress_old_logs(now=None, budget_s=None):
    """Compress the session recordings older than STORAGE_OLD_DAYS, one at a time, and report what was done:
    {files, raw, gz, failed, left}.
    ⚠ ANDY ASKED FOR THIS ON 2026-09-15, shown review #24's figures: 118 recordings older than 30 days held 309.6 MB and
    gzip to 8.9 MB - 35x. It is the only thing in this console that takes a file away, and it takes away only a
    recording it has already written a verified copy of (_compress_one).
    NEVER the session being recorded now, and never anything in logs/ that is not a session recording: the child
    processes append to their own logs in here while this runs. One pass always compresses at least one recording and
    then stops at the budget, so a slow disk cannot starve the work and cannot hold the thread either."""
    out = {"files": 0, "raw": 0, "gz": 0, "failed": 0, "left": 0}
    if not LOG_COMPRESS:
        return out
    now = time.time() if now is None else now
    budget = LOG_COMPRESS_BUDGET_S if budget_s is None else budget_s
    cut = now - STORAGE_OLD_DAYS * 86400.0
    started = time.monotonic()
    current = os.path.abspath(LOG.path) if (LOG is not None and getattr(LOG, "path", None)) else None
    try:
        names = sorted(os.listdir(LOG_DIR))
    except OSError:
        return out
    for name in names:
        if not _LOG_NAME_RE.match(name):
            continue
        path = os.path.join(LOG_DIR, name)
        try:
            st = os.stat(path)
        except OSError:
            continue
        if st.st_mtime >= cut or os.path.abspath(path) == current:
            continue
        if (out["files"] or out["failed"]) and time.monotonic() - started >= budget:
            out["left"] += 1
            continue
        if _compress_one(path, st):
            out["files"] += 1
            out["raw"] += st.st_size
            try:
                out["gz"] += os.path.getsize(path + ".gz")
            except OSError:
                pass
        else:
            out["failed"] += 1
    return out


def _fmt_bytes(n):
    """MB for the figures that matter (his backlog is 309.6 MB), KB below that - "0 MB -> 0 MB" says nothing.
    ⚠ The megabyte is written 1048576.0 rather than 1048576 throughout this file on purpose: tests/station_windows.py 1
    refuses any 7-DIGIT INT constant in the console, because that is the shape of a NOAA station id. It caught this."""
    mb = n / 1048576.0
    return _fmt_mb(mb) if mb >= 1 else ("%d KB" % max(1, round(n / 1024.0)))


def run_log_compression():
    """A pass, said once if it did anything - and written to the session log, because a record that changed shape
    without the recording saying so is exactly what an operator cannot reconstruct afterwards."""
    res = compress_old_logs()
    if res["files"] or res["failed"]:
        print("[logs] compressed %d session recording(s) older than %d days: %s -> %s%s%s"
              % (res["files"], STORAGE_OLD_DAYS, _fmt_bytes(res["raw"]), _fmt_bytes(res["gz"]),
                 (", %d left for the next pass" % res["left"]) if res["left"] else "",
                 (", %d left as they are after a failure" % res["failed"]) if res["failed"] else ""), flush=True)
        if LOG is not None:
            LOG.event("logs_compressed", files=res["files"], raw_mb=round(res["raw"] / 1048576.0, 1),
                      gz_mb=round(res["gz"] / 1048576.0, 1), failed=res["failed"], left=res["left"])
    return res


class StorageWatch:
    def __init__(self):
        self._lock = threading.Lock()
        self._snap = {"ok": False, "note": "not measured yet"}
        self._low_said = None
        self._thread = None

    def measure(self, now=None):
        """Walk logs/ and charts/, and ask each drive the console writes to how much room it has. Returns the snapshot."""
        now = time.time() if now is None else now
        logs = _tree_size(LOG_DIR, now - STORAGE_OLD_DAYS * 86400.0)
        charts = _tree_size(CHART_DIR)
        drives = {}
        for use, path in (("the plan", os.path.dirname(os.path.abspath(MISSION_PATH))), ("the session log", LOG_DIR),
                          ("the chart cache", CHART_DIR)):
            p = os.path.realpath(path)          # named by the drive the files are ON - a link's own letter is not it
            while not os.path.exists(p) and os.path.dirname(p) != p:
                p = os.path.dirname(p)
            try:
                usage, dev = shutil.disk_usage(p), os.stat(p).st_dev
            except OSError:
                continue
            name = os.path.splitdrive(p)[0] or p
            d = drives.setdefault(dev, {"drive": name, "free_mb": usage.free / 1048576.0,
                                        "total_mb": usage.total / 1048576.0, "uses": []})
            d["uses"].append(use)
        try:                                  # how many of the recordings are compressed (his retention decision)
            gz_files = sum(1 for n in os.listdir(LOG_DIR) if n.startswith("asv_") and n.endswith(".jsonl.gz"))
        except OSError:
            gz_files = 0
        tightest = min(drives.values(), key=lambda d: d["free_mb"]) if drives else None
        mb = lambda b: round(b / 1048576.0, 1)  # noqa: E731
        snap = {"ok": True, "at": now,
                # ON DISK is what each holds on the drive; the content is what a copy elsewhere would take
                "logs_mb": mb(logs["disk"]), "logs_content_mb": mb(logs["bytes"]), "logs_files": logs["files"],
                "logs_old_mb": mb(logs["old_disk"]), "logs_old_files": logs["old_files"], "old_days": STORAGE_OLD_DAYS,
                "logs_gz_files": gz_files, "log_compress": bool(LOG_COMPRESS),
                "charts_mb": mb(charts["disk"]), "charts_content_mb": mb(charts["bytes"]), "charts_files": charts["files"],
                "cluster_kb": (charts["cluster"] or logs["cluster"] or 0) // 1024,
                "free_mb": round(tightest["free_mb"], 1) if tightest else None,
                "free_drive": tightest["drive"] if tightest else None,
                "free_uses": list(tightest["uses"]) if tightest else [],
                "low": bool(tightest and tightest["free_mb"] < STORAGE_LOW_MB)}
        with self._lock:
            self._snap = snap
        return snap

    def snapshot(self):
        with self._lock:
            s = dict(self._snap)
        if s.get("ok"):
            s["age_s"] = round(time.time() - s.pop("at"), 1)
        return s

    def report(self, snap=None):
        s = snap or self.snapshot()
        if not s.get("ok"):
            return "[storage] not measured yet"
        def held(name, disk, content, files):
            # the content is named only when the drive's allocation units cost more than the content itself
            unit = (" %d KB" % s["cluster_kb"]) if s.get("cluster_kb") else ""
            extra = (" (%s of content: each small file takes a whole%s allocation unit)" % (_fmt_mb(content), unit)
                     if disk >= 2 * content and disk - content >= 64 else "")
            return "%s %s on disk in %d files%s" % (name, _fmt_mb(disk), files, extra)
        line = ("[storage] %s (%s of it older than %d days%s); %s; %s free on %s"
                % (held("logs", s["logs_mb"], s["logs_content_mb"], s["logs_files"]), _fmt_mb(s["logs_old_mb"]),
                   s["old_days"], (", %d compressed" % s["logs_gz_files"]) if s.get("logs_gz_files") else "",
                   held("charts", s["charts_mb"], s["charts_content_mb"], s["charts_files"]),
                   _fmt_mb(s["free_mb"] or 0), s["free_drive"]))
        if s.get("low"):
            # ⚠ WHAT IT SAYS HERE MUST BE WHAT THE CONSOLE DOES. It compresses old recordings (his decision) and
            # deletes nothing - and with --no-log-compress it does not even do that.
            line += (" - LOW: %s write%s there, and %s"
                     % (", ".join(s["free_uses"]), "" if len(s["free_uses"]) > 1 else "s",
                        ("recordings over %d days are compressed, but nothing is deleted" % s["old_days"])
                        if s.get("log_compress") else "nothing is removed automatically"))
        return line

    def check_once(self):
        snap = self.measure()
        if self._low_said is None or snap["low"] != self._low_said:     # the first measurement, and any change
            print(self.report(snap), file=sys.stderr if snap["low"] else sys.stdout, flush=True)
            if LOG is not None and snap["low"] != bool(self._low_said):
                LOG.event("storage_low" if snap["low"] else "storage_ok", free_mb=snap["free_mb"],
                          drive=snap["free_drive"], logs_mb=snap["logs_mb"], charts_mb=snap["charts_mb"])
            self._low_said = snap["low"]
        return snap

    def start(self):
        if self._thread is not None:
            return

        def loop():
            while True:
                try:
                    run_log_compression()         # his retention decision, and the only writer here
                    self.check_once()             # measured after it, so the readout is of what is there now
                except Exception as e:            # neither must ever end the watch
                    print("[storage] %s: %s" % (type(e).__name__, e), file=sys.stderr)
                time.sleep(STORAGE_CHECK_S)
        self._thread = threading.Thread(target=loop, name="storage-watch", daemon=True)
        self._thread.start()


STORAGE = StorageWatch()


# --- SUPERVISION: WHICH TAB IS IN CHARGE (review #14, 2026-09-15) ----------- #
# Andy: "All supervision lives in one browser tab."
# ⚠ TWO PAGES ARE TWO SUPERVISORS. The clearance guard, the speed governor and the end-of-plan RTH chain all live in
# the PAGE, so a second tab is a second safety ladder commanding the same boat - and a tab the browser has throttled
# or put to sleep is a ladder that has quietly stopped, with nothing on screen to say so. The console could see
# neither from the commands alone: they arrive looking identical. So every page says which tab it is and keeps a
# heartbeat, and the console grants supervision to exactly ONE of them. The rest are view-only and say so; any of them
# can TAKE OVER, which is deliberate, immediate, and written into the session log.
# ⚠ A STOP IS NEVER REFUSED - review #25's rule, extended: Stop, Pause and E-STOP are taken from any tab, supervising
# or not. A control that reduces risk must never be gated on bookkeeping.
# ⚠ AND A LAPSE IS AN ALARM, NOT A HOLD. When the supervising tab stops beating, the console says so on every page,
# prints it and logs it - it does not stop the boat. A browser hiccup halting a survey mid-line is its own hazard, and
# nothing the VESSEL does depends on the page. Whether a lapse should ever hold the boat is the operator's call.
#
# ⚠ WHAT WAS WRONG WITH IT, 2026-09-16. Andy: "the supervisory tab process is broken." His session had the post change
# hands ten times in twelve minutes, between the two windows this console opens itself, and three things did it:
#   * THE CONTROLS WINDOW REPORTED IN. It is the same page under ?panel=controls, it opens no event stream and runs no
#     ladder, and every control in it is carried out BY the chart window. Holding the post, it made the chart window
#     view-only - which then refused the very clicks the controls window forwarded to it - and left NO page running the
#     guard, the governor or the RTH chain - 3 min 33 s at a stretch with the boat armed. It no longer reports in.
#   * THE PAGE REPORTED FROM A TIMER. A browser slows the timers of a page that is off screen to one wake-up a minute,
#     but keeps delivering this console's event stream to it, and the ladder runs on that stream - so a running ladder
#     was called stale once a minute and its post handed to whoever reported next. The page reports as it handles the
#     stream now, and an idle stream sends a named `tick` (_serve_events), so "has not reported" means "is not running".
#   * A TAB THAT HAD ITSELF BEEN SILENT COULD TAKE THE POST. Two throttled windows each woke once a minute, found the
#     other stale, and took over - and went quiet again. A stale post now goes only to a tab that is reporting STEADILY
#     (its previous report within SUPERVISOR_STALE_S); the first report after a silence only says the tab is back.
# And SUPERVISOR_STALE_S went from 6 s to 10 s: every lapse in that session was 6.3-6.9 s old - one late beat - and a
# page carrying his plan (465 waypoints, 1,460 keep-out features) was measured stalling 1.5-4.1 s at a time while idle.
#
# ⚠ AND A TAB THAT IS PLANNING IS NOT A TAB THAT STOPPED (2026-10-12). Andy: "another browser tab is grabbing the
# process so cannot start a mission". His Go-To up the Piscataqua held the supervising page's thread 11 s, read the
# chart wider, and held it 17.8 s more (the route search runs on the page's thread); a page that is computing cannot
# report in, so each time the post went STALE and the other open chart tab - steady - took it, and the Go-To the
# planning tab then sent was REFUSED as another tab's. So the page now says it is about to plan (`busy_s` on its
# report, just before each search), and while that holds - at most SUPERVISOR_BUSY_MAX_S - the post is not handed
# away and its silence is not called a lapse. Its next ordinary report ends it. A deliberate TAKE OVER still moves it.
#
# ⚠⚠ AND NOW A LAPSE CAN STAND HER DOWN - THE OPERATOR'S CALL, MADE (Andy, 2026-11-02). The paragraph above left the
# question open and HONOLULU answered it. Edge's renderer was killed by a machine-wide out-of-memory abort 1 h 56 m
# into a 9.3 h run (commit charge 99.64% of the limit; three 0xE0000008 aborts in three minutes), the tab Edge
# reloaded was killed the same way 2.5 minutes later, and after the last lapse at t=7,011.5 s NO page ever took the
# post again. This console then flew an ARMED boat on survey for 7 h 21 m - 2,664 state records at run=running,
# behavior=survey, armed=True - with no clearance guard, no speed governor and no AIS answer anywhere in the system:
# 104 client:guard records before the lapse, ZERO after. She ran 8.10 nm across Honolulu Harbor at a mean 1.099 kn
# (the governor's last command was `low` and only the dead page could release it) and spent 19 minutes inside the
# broadcast hull box of a moored 265 m container ship the guard had called IN EXTREMIS and routed 530 m around half
# an hour earlier. The paragraph above is still right that a browser hiccup halting a survey mid-line is its own
# hazard - which is why the stand-down waits out four to five stale windows, not one, and is a per-vessel setting.
#
# ⚠ IT TAKES THE WAY OFF; IT COMMANDS NO MOTION. `pause` is the only one of the four answers that commands LESS
# motion rather than DIFFERENT motion: the vessel's own pause zeroes her speed and `run="paused"` keeps the plan and
# her place in it ("Paused (next waypoint held)"), so the operator's Continue resumes the survey with nothing lost.
# A `hold` was considered and REFUSED: ENGINE.hold replaces the plan with a one-waypoint route, and with no page
# there is no certified clear disc (hold.js), so the vessel re-approaches DIRECT - a new commanded motion, through
# whatever is in the way, with no ladder running. Commanding motion with nothing watching the water is the fault
# being repaired; the repair must not do it. For the same reason "hold" is not offered as a setting value.
# ⚠ AND IT NEVER AUTO-RESUMES, which is this file's rule from line 34: a page coming back does not start her. The
# operator presses Continue. The latch is cleared only by that - see StandDown.
# ⚠ AND IT IS KEYED ON `tabs == 0`, NOT ON `stale`. _prune clears the holder when it forgets it, so the moment the
# prune moved onto the watch loop (below) a dead holder stops being a holder at SUPERVISOR_FORGET_S and `stale`
# goes FALSE - the condition would evaporate exactly when it mattered most. "No tab has reported within
# SUPERVISOR_STALE_S" is true whether a holder is named or not, and it also catches the case nobody had noticed:
# the operator CLOSING the only chart window mid-survey is a clean release(), leaves no holder, and until now was
# just as unprotected and just as silent as a crash.
# ⚠ AND ONLY AFTER A PAGE HAS ACTUALLY SUPERVISED THIS SESSION. A suite, a script or curl drives this console with
# no page at all and arms and runs - see Supervision.knows - and standing those down would be a harness breaking
# itself. The clock starts at the last report from ANY tab, and there is no clock until there has been one.
SUPERVISOR_BEAT_S = 2.0          # what a supervising page keeps to - published, so one number governs both ends
SUPERVISOR_STALE_S = 10.0        # no report for this long and that tab is not running its ladder - published too
SUPERVISOR_FORGET_S = 120.0      # silent this long and the tab is forgotten: it was closed
SUPERVISOR_BUSY_MAX_S = 60.0     # the longest a supervising tab may say it will be busy planning
SUPERVISOR_RESAY_S = 60.0        # armed and running with no tab at all: say it again this often, not once for 7 h
SUPERVISOR_LOST_DEFAULT_S = 45.0  # ... and take the way off after this long (4-5 stale windows; per-vessel override)
SUPERVISOR_UI_RETRY_S = 120.0    # ... and then try ONCE for a fresh chart window, after she is already stopped
SUPERVISOR_ANY = ("/api/cmd/stop", "/api/cmd/pause", "/api/cmd/estop")
LOG_QUIET_POSTS = ("/api/supervisor",    # the heartbeat is not a command; the registry logs what matters about it
                   "/api/enc/corridor",  # a chart read moves nothing; the page logs the operator's own (corridor_read)
                   # ⚠ A PAGE EVENT IS RECORDED ONCE, AS ITS client:<kind> (2026-11-05): every one was ALSO written as a
                   # `command` carrying the same body - 777 duplicates, 5.4% of a three-hour log
                   "/api/logevent")


def supervisor_lost_setting():
    """(seconds, action) for the stand-down, from the running vessel's `planning` block.

    ⚠ READ HERE, NOT CACHED IN apply_vessel, for two reasons. The constants above are defined 9,700 lines after
    apply_vessel's first call, so a global set there would be overwritten by the definition at import; and a LIVE
    vessel switch must change the setting - the module-global staleness trap that bit HULL_A_LAT. It is also
    deliberately NOT in _VESSEL_SCHEMA, which is the REQUIRED-field list: a hull file written before today, or
    anyone else's, must still load. Absent means the default. `supervisor_lost_action` takes "pause" or "none"
    ("none" is today's behavior: alarm only); anything else reads as "pause", because an unrecognized word in a
    safety setting must not resolve as "do nothing"."""
    pl = (VESSEL or {}).get("planning") or {} if isinstance(VESSEL, dict) else {}
    s = pl.get("supervisor_lost_s")
    secs = (float(s) if isinstance(s, (int, float)) and not isinstance(s, bool)
            and math.isfinite(s) and s > 0 else SUPERVISOR_LOST_DEFAULT_S)
    act = str(pl.get("supervisor_lost_action") or "pause").strip().lower()
    return secs, (act if act in ("pause", "none") else "pause")


class Supervision:
    """WHICH TAB IS IN CHARGE, AND WHETHER ANY IS STILL REPORTING.

    ⚠ EVERY AGE HERE IS ON THE MONOTONIC CLOCK (the review of 2026-11-29). They were time.time(), the wall clock, and a
    wall clock STEPS - an NTP correction, a clock set by hand, a laptop's first sync after a night off the network.
    Measured with the real watch thread and a tab beating every 2 s: a +60 s step stood her down 8.1 s into the run
    ("No browser tab has supervised for 62 s") while the tab was still beating, and a -300 s step after the tab died
    left her running unwatched past 80 s (45 s is the setting). `now`, where a caller passes one, is on the same
    clock as every other `now` it passes - the suites drive this with their own. `since` alone is served as a wall
    epoch, for a person to read."""

    def __init__(self):
        self._lock = threading.Lock()
        self._holder = None          # the tab in charge
        self._since = None           # when it took charge - WALL clock, served, never subtracted (see the class note)
        self._seen = {}              # every tab that has spoken -> when it last did
        self._said_stale = False
        self._busy_until = 0.0       # the holder said it is planning until then (0: it did not)
        self._said_busy = False
        self._said_lost_at = 0.0     # when the "no tab at all" line was last said (0: not said this episode)
        # ⚠ SURVIVES _prune, WHICH IS THE WHOLE POINT. `_seen` is emptied as tabs are forgotten, so it cannot
        # answer "when did anyone last report"; this can, and it is what the stand-down's clock runs on. It is
        # also the test for "has a page EVER supervised this session" - 0.0 means no, and a console nobody has
        # opened a page on is a harness, not an unwatched boat.
        self._last_any = 0.0
        # ⚠⚠ THE SUPERVISING TAB'S "AVOIDING" RECORD, SO EVERY OTHER PAGE CAN SHOW IT (2026-11-03). The flag is a
        # judgment only the supervising page can make - it is the one running the ladder and the one that moved
        # her - so it was DOM in that page alone: a second chart tab, the controls window and a supervisor
        # watching the same boat showed nothing while the console had her off her planned track. It rides the
        # heartbeat that is already there rather than a channel of its own, which also means it inherits this
        # class's staleness and its prune: a record whose author stops reporting stops being published, and the
        # stand-down says the rest. Published for every page; only the HOLDER may write it.
        self._avoiding = None
        # When THIS console first saw the record standing now - one clock for every page's elapsed time, because
        # the raising page's own `since` is wrong on any other machine by whatever two clocks disagree by.
        self._avoiding_at = 0.0
        # ⚠⚠ A HANDOVER DOES NOT END THE MANEUVER (2026-11-03, review). The record used to be dropped the moment
        # the post changed hands, on the argument that nobody was left who could lower it - and the measured
        # consequence was that pressing TAKE OVER mid-way-round, or simply reloading the supervising tab, took
        # the AVOIDING flag off EVERY chart in the building while the console still had her off her planned
        # track, with no path back: every raise sits inside a command's own reply handler, and the new holder
        # commanded nothing. The flag is a fact about the BOAT, so it is kept and offered to the new holder,
        # which adopts it on its next frame and can lower it like any other afterwards. This window is how long
        # the record is OFFERED as `inherited` - long enough for a new holder that is mid route search (11 s and
        # 17.8 s measured, on its own thread) to come back and take it.
        # ⚠⚠ AND IT IS NOT WHAT PROTECTS THE RECORD FROM AN EMPTY BEAT: exactly ONE beat needs that, the
        # one that GRANTS the post, because that beat was built before its reply carried the record (the page
        # adopts in that very reply handler, applySupervisor). Every later beat from the new holder has seen
        # the record, so its null is a real lowering - and holding those off for the whole window DISCARDED
        # the operator's own Hold, Stop, Resume-from-here or upload, which the page's adoption then put back
        # (2026-11-03, the fourth review, measured). See `granted` in beat.
        self._avoiding_orphan_until = 0.0
        # ⚠⚠ AND A RECORD WITH NO HOLDER AT ALL IS FORGOTTEN ON THE SAME CLOCK A SILENT TAB IS (the fourth
        # review). `release` keeps the record, because `pagehide` fires on a RELOAD and sends the same beacon as
        # a close; this is when that kept record stops being a fact about the boat. SUPERVISOR_FORGET_S after the
        # post went empty - exactly the bound the forgotten-holder path has always imposed, measured from the
        # same instant: a tab killed mid-maneuver keeps its record until _prune forgets it, 120 s after its last
        # beat. Without it a console whose last chart window was closed serves a 24-hour-old maneuver to the
        # first tab opened the next morning (measured). 0.0 means a tab holds the post and answers for it.
        self._avoiding_forget_at = 0.0

    def _drop_holder(self, keep_avoiding_until=None):
        """The post is open again. Written once rather than at the sites that used to do it by hand - but the
        AVOIDING record does NOT go with it unconditionally, because the two callers are not the same event:
        `keep_avoiding_until` is the instant a kept record stops being one (see _avoiding_forget_at).

        ⚠⚠ A TAB SAYING IT IS LEAVING IS NOT A TAB THAT IS GONE (2026-11-03, the fourth review, measured).
        `pagehide` fires on a RELOAD as readily as on a close and sends the same beacon, so nulling the record
        here took AVOIDING off every chart in the building the moment the operator pressed F5 - the one case
        this class's comment, the README, both built manuals and the commit message all said it kept. The
        reloaded page mints a new CLIENT_ID, takes the empty post and has no path back: every raise sits inside
        a command's own reply handler and a fresh page commanded nothing. So RELEASE keeps it, bounded, and
        the PRUNE - a holder silent for SUPERVISOR_FORGET_S - drops it, which is where "nobody is left who can
        lower it" is actually true. Nothing is published to nobody meanwhile: snapshot's `reporting` gate
        serves no record while there is no holder.
        ⚠ A HANDOVER is NOT this at all: there the post never opens (see beat)."""
        self._holder, self._since, self._said_stale = None, None, False
        self._busy_until, self._said_busy = 0.0, False
        self._avoiding_orphan_until = 0.0     # the adoption handshake belonged to the holder that just went
        if keep_avoiding_until is None or self._avoiding is None:
            self._avoiding, self._avoiding_at, self._avoiding_forget_at = None, 0.0, 0.0
        else:
            self._avoiding_forget_at = keep_avoiding_until

    @staticmethod
    def _clean_avoiding(a):
        """CLIENT-SUPPLIED, so it is rebuilt field by field rather than stored (the page could be anything on the
        other end of a POST). None for anything that is not one of the three maneuvers the flag names - and never
        an exception: this is the heartbeat, and a safety channel must not be breakable by a bad body."""
        try:
            if not isinstance(a, dict):
                return None
            why = str(a.get("why") or "")[:32]
            if why not in ("deviated", "steered clear", "routed round"):
                return None
            kind = str(a.get("kind") or "something in her way")[:120]
            # ⚠ `since` IS NO LONGER TAKEN FROM THE PAGE (2026-11-03, review). It had no reader on any page, and
            # it was the RAISING page's clock: an elapsed time built from it is wrong on every other machine by
            # whatever two clocks disagree by. The console stamps the record's arrival itself (see beat) and
            # serves `for_s`, so every reader gets one clock's answer - and that is one fewer client-supplied
            # number stored on a safety channel, which is the standard the rest of this class holds to.
            out = {"why": why, "kind": kind}
            # ⚠⚠ AND THE REJOIN POSITION, WHICH IS WHAT MAKES AN ADOPTED RECORD LOWERABLE AT ALL
            # (2026-11-03, the fourth review). The holder's rejoin INDEX is still refused - it counts into one
            # page's array and means nothing in another's - but the lat/lon it points at is a fact about the
            # water, so the page that INHERITS the record finds the same waypoint in the route it holds and
            # lowers the flag at the pick-up like any other. Without it an adopted record had no lever the
            # maneuver itself could pull: measured at waypoints 0-4 of a five-waypoint route with for_s past
            # 7199 s, over a boat back on her planned track since minute one. Two floats, finite and in range,
            # rebuilt field by field like everything else here - and the key is OMITTED rather than stored as
            # None where there is none, because this dict is compared and served WHOLE (_same_avoiding,
            # snapshot), and the escape legitimately has no pick-up.
            ll = a.get("rejoin_ll")
            if isinstance(ll, dict):
                try:
                    lat, lon = float(ll.get("lat")), float(ll.get("lon"))
                except (TypeError, ValueError):
                    lat, lon = None, None
                # the range test refuses NaN and both infinities on its own: every comparison with them is False
                if lat is not None and -90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0:
                    out["rejoin_ll"] = {"lat": lat, "lon": lon}
            return out
        except Exception:
            return None

    @staticmethod
    def _same_avoiding(a, b):
        """The same maneuver, so its clock keeps running? Compared on what the page actually sends."""
        if a is None or b is None:
            return a is b
        return a.get("why") == b.get("why") and a.get("kind") == b.get("kind")

    def _prune(self, now):
        for cid in [c for c, t in self._seen.items() if now - t > SUPERVISOR_FORGET_S]:
            del self._seen[cid]
            if cid == self._holder:  # the supervising tab was closed or crashed: the post is open again
                self._drop_holder()      # ... and ITS record goes with it: see _drop_holder, this is that case
        # ⚠ AND THE BOUND ON A RECORD KEPT ACROSS A RELEASE IS HERE, not on a holder's silence - there is no
        # holder to forget. Same constant, same origin: see _avoiding_forget_at. This runs on the 1 Hz watch as
        # well as in beat() (see check_once, HONOLULU), so a console nobody ever opens a page on again still
        # forgets it - which is the whole of the closed-the-last-window case.
        if self._avoiding_forget_at and now > self._avoiding_forget_at:
            self._avoiding, self._avoiding_at, self._avoiding_forget_at = None, 0.0, 0.0

    def beat(self, client_id, take=False, busy_s=None, avoiding=None, set_avoiding=False, now=None):
        """A tab reports in. It becomes the supervisor if the post is empty, if it asked to TAKE OVER, or if the
        holder has gone stale while this tab has been reporting steadily - a tab that is not running its ladder
        cannot keep the post from one that is, and a tab that has only just come back from its own silence is not
        yet one that is. A holder that has SAID it is planning (`busy_s`) is not stale until that runs out.

        `avoiding` is the holder's AVOIDING record, or None when it has none - see _avoiding. Taken from the
        HOLDER ONLY, and from every one of its beats including the empty ones, because "she is back on her track"
        has to be able to arrive: a view-only tab cannot raise the flag and must not be able to lower it.
        ⚠ AND ONLY WHERE THE CALLER MADE A STATEMENT (`set_avoiding`), which is the key being PRESENT in the body
        rather than its value. The page POSTs this endpoint for three different things - the beat, a TAKE OVER
        and "I am about to plan" (SUPERVISOR_BUSY_MAX_S) - and a None default would have let the busy POST, which
        says nothing about the flag, erase a maneuver that was still being flown."""
        now = time.monotonic() if now is None else now
        cid = str(client_id or "")[:64]
        if not cid:
            return self.snapshot(now)
        with self._lock:
            prev = self._seen.get(cid)
            self._seen[cid] = now
            self._last_any = max(self._last_any, now)   # the stand-down's clock; see _last_any
            self._prune(now)
            held = self._holder
            stale = (held is not None and held != cid and (now - self._seen.get(held, 0.0)) > SUPERVISOR_STALE_S
                     and now >= self._busy_until)
            # ⚠ STEADY, NOT MERELY PRESENT (2026-09-16): two throttled windows woke once a minute, each found the other
            # stale, took the post, and went quiet again - ten handovers in twelve minutes. A tab's first report after
            # a silence of its own proves it is back, not that it will stay; its next one, within a beat, does.
            steady = prev is not None and now - prev <= SUPERVISOR_STALE_S
            granted = False          # this beat is the one that handed this tab the post - see set_avoiding
            if held != cid and (held is None or take or (stale and steady)):
                self._holder, self._since, self._said_stale = cid, time.time(), False
                self._busy_until, self._said_busy = 0.0, False
                granted = True
                # ⚠ THE RECORD IS KEPT AND OFFERED, NOT DROPPED - see _avoiding_orphan_until for the measurement.
                # The new holder adopts it in THIS beat's own reply; the window is how long it is offered for.
                # ⚠ AND THE NO-HOLDER CLOCK STOPS HERE (see _avoiding_forget_at). A record kept across a
                # release is forgotten SUPERVISOR_FORGET_S later; from this frame a tab holds the post and
                # answers for it, and leaving that clock running prunes a LIVE maneuver's record out from under
                # a reporting holder at 120 s - measured on a way round flown across a reload.
                self._avoiding_forget_at = 0.0
                if self._avoiding is not None:
                    self._avoiding_orphan_until = now + SUPERVISOR_STALE_S
                why = "took over from a tab that had stopped reporting" if stale else (
                    "took over" if take else "is supervising")
                print("[supervisor] a browser tab %s (%s)" % (why, cid[:8]), flush=True)
                if LOG is not None:
                    LOG.event("supervisor_took", tab=cid[:8], took_over=bool(take or stale),
                              from_tab=(held or "")[:8], stale=bool(stale))
            if self._holder == cid:   # the holder's own report: planning for a while, or (any other report) done
                self._busy_until = now + min(float(busy_s), SUPERVISOR_BUSY_MAX_S) if busy_s else 0.0
                if not busy_s:
                    self._said_busy = False
                if set_avoiding:
                    new = self._clean_avoiding(avoiding)
                    if new is None and self._avoiding is not None and granted:
                        pass        # the beat that granted the post was built before it saw the record
                    else:
                        if not self._same_avoiding(new, self._avoiding):
                            self._avoiding_at = now if new is not None else 0.0
                        self._avoiding = new
                        self._avoiding_orphan_until = 0.0
        return self.snapshot(now)

    def quiet_s(self, now=None):
        """How long NO tab at all has been reporting, or None while one is (or while none ever has).

        ⚠ THIS, NOT `stale`, IS THE "NOBODY IS WATCHING" SIGNAL - see the paragraph above the constants. `stale`
        needs a named holder and the prune takes that away; a count of tabs seen within SUPERVISOR_STALE_S does
        not, so this answers the same for a crashed tab, a frozen tab and a window the operator closed."""
        now = time.monotonic() if now is None else now
        with self._lock:
            if not self._last_any:                 # no page has ever supervised: a harness, not a lost operator
                return None
            if any(now - t <= SUPERVISOR_STALE_S for t in self._seen.values()):
                return None
            return max(0.0, now - self._last_any)

    def release(self, client_id, now=None):
        """A tab says it is going away. The post is open for the next heartbeat - and the AVOIDING record is
        KEPT for SUPERVISOR_FORGET_S, because this is a RELOAD as often as it is a close: `pagehide` fires on
        both and sends the same beacon, and the page cannot tell them apart. See _drop_holder."""
        now = time.monotonic() if now is None else now
        cid = str(client_id or "")[:64]
        with self._lock:
            self._seen.pop(cid, None)
            if self._holder == cid:
                self._drop_holder(keep_avoiding_until=now + SUPERVISOR_FORGET_S)
                if LOG is not None:
                    LOG.event("supervisor_released", tab=cid[:8], kept_avoiding=self._avoiding is not None)
        return self.snapshot(now)

    def snapshot(self, now=None):
        now = time.monotonic() if now is None else now
        with self._lock:
            held, since = self._holder, self._since
            last = self._seen.get(held) if held else None
            tabs = sum(1 for t in self._seen.values() if now - t <= SUPERVISOR_STALE_S)
            busy = bool(held is not None and now < self._busy_until)
            av, av_at = self._avoiding, self._avoiding_at
            orphan = bool(now < self._avoiding_orphan_until)
        age = round(now - last, 1) if last else None
        stale = bool(held is not None and age is not None and age > SUPERVISOR_STALE_S and not busy)
        # ⚠ NOT PUBLISHED FROM A TAB THAT HAS STOPPED REPORTING. The record is a promise that something is
        # putting her back, and the one thing that can do that is the ladder in the tab that raised it; while
        # that tab is silent nothing is lowering the flag either, so a badge from it would be a claim nobody is
        # behind. The supervision banners and the stand-down are what speak then.
        # ⚠⚠ AND THE TEST IS THE HOLDER'S OWN REPORTING AGE, NOT `stale` (2026-11-03, review, measured). `stale`
        # carries `and not busy`, and `busy` is what supervisorBusy() POSTs for 60 s immediately before every
        # on-thread route search - 11 s and 17.8 s measured, and a page is killed during a long synchronous
        # search more readily than at any other moment (the machine-OOM kill is on this console's record). So a
        # holder that died while planning went on having its badge served to every page: measured at t+46 s with
        # `tabs: 0, busy: True, stale: False` and the record still published - one second before the supervision
        # stand-down takes the way off an armed running boat. `busy` exists to protect the POST from a takeover
        # and the stand-down from a false alarm; it was never a reason to certify a promise.
        reporting = bool(held is not None and age is not None and age <= SUPERVISOR_STALE_S)
        av_out = None
        if av is not None and reporting:
            av_out = dict(av)
            av_out["for_s"] = round(max(0.0, now - av_at), 1) if av_at else None
            av_out["inherited"] = orphan
        return {"holder": held, "since": since, "age_s": age, "tabs": tabs, "busy": busy,
                "stale": stale,
                "avoiding": av_out,
                "beat_s": SUPERVISOR_BEAT_S, "stale_s": SUPERVISOR_STALE_S, "busy_max_s": SUPERVISOR_BUSY_MAX_S}

    def is_holder(self, client_id):
        with self._lock:
            return bool(client_id) and self._holder == str(client_id or "")[:64]

    def knows(self, client_id):
        """A tab this console has heard from. An anonymous caller - a script, a suite, curl - is not what this guards
        against, and refusing one would break every harness that drives the console directly."""
        with self._lock:
            return str(client_id or "")[:64] in self._seen

    def check_once(self, now=None):
        """Said once when supervision lapses, and once when it comes back - and said AGAIN, on
        SUPERVISOR_RESAY_S, for as long as an armed boat is running with no tab reporting at all."""
        now = time.monotonic() if now is None else now
        # ⚠ THE PRUNE RUNS HERE NOW, AND NOT ONLY IN beat() (2026-11-02, HONOLULU). _prune was reachable from
        # beat() alone, so TOTAL page death was the one case it could never run: with no tab ever reporting again,
        # SUPERVISOR_FORGET_S never fired, the dead holder was never forgotten, and the snapshot published it as
        # the holder with age_s climbing to 26,479.2 s - 220 times the forget time - beside tabs: 0. A single beat
        # from anywhere would have cleared it. On the watch loop it clears itself.
        with self._lock:
            self._prune(now)
        snap = self.snapshot(now)
        self._say_unwatched(snap, now)
        with self._lock:
            if snap["holder"] is None:
                self._said_stale = False
                return snap
            # planning past the stale time: said once, as what it is - not a lapse, and no tab takes the post
            if snap["busy"] and (snap["age_s"] or 0) > SUPERVISOR_STALE_S and not self._said_busy:
                self._said_busy = True
                print("[supervisor] the supervising tab is planning a route (silent %.0f s): its clearance guard runs "
                      "again when the plan is done. It keeps supervision meanwhile." % (snap["age_s"] or 0), flush=True)
                if LOG is not None:
                    LOG.event("supervisor_busy", tab=(snap["holder"] or "")[:8], age_s=snap["age_s"])
            if snap["stale"] and not self._said_stale:
                self._said_stale = True
                # ⚠ "Nothing was stopped." WAS THE WHOLE OF THIS SENTENCE, AND IT IS NO LONGER TRUE OF EVERY CASE
                # (2026-11-02). A lapse with another tab still reporting stops nothing, as before; a lapse with NO
                # tab reporting now has a clock on it, and the line says which of the two this is and what follows.
                _secs, _act = supervisor_lost_setting()
                print("[supervisor] ⚠ the supervising tab has not reported for %.0f s - the page's clearance guard "
                      "and speed governor are not running.%s" % ((snap["age_s"] or 0),
                      (" Nothing is stopped: another tab is reporting." if snap["tabs"] else
                       (" NO tab is reporting: the way comes off at %.0f s unwatched." % _secs)
                       if _act == "pause" and armed_and_running() else
                       " Nothing is stopped." if _act == "pause" else
                       " Nothing is stopped (this vessel's supervisor_lost_action is \"none\").")),
                      file=sys.stderr, flush=True)
                if LOG is not None:
                    LOG.event("supervisor_lapsed", tab=(snap["holder"] or "")[:8], age_s=snap["age_s"],
                              tabs=snap["tabs"], action=_act)
            elif not snap["stale"] and self._said_stale:
                self._said_stale = False
                print("[supervisor] the supervising tab is reporting again", flush=True)
                if LOG is not None:
                    LOG.event("supervisor_back", tab=(snap["holder"] or "")[:8])
        return snap

    def _say_unwatched(self, snap, now):
        """THE REPEAT. One stderr line and one log event per SUPERVISOR_RESAY_S for as long as an ARMED boat is
        RUNNING with no tab reporting at all.

        ⚠ GATED ON ARMED AND RUNNING, AND THAT IS NOT TIDINESS. The 2026-10-30 session lapsed 46 times over 11.2 h
        with the boat IDLE at the dock, armed=False, wp 0/0 - a repeat there writes 660 lines about nothing and
        teaches the operator to ignore the one line that matters. The condition worth repeating is the one that
        cost 7 h 21 m: a boat under autonomous command with nobody watching the water."""
        q = self.quiet_s(now)
        if q is None or not armed_and_running():
            with self._lock:
                self._said_lost_at = 0.0
            return
        with self._lock:
            if self._said_lost_at and now - self._said_lost_at < SUPERVISOR_RESAY_S:
                return
            first = not self._said_lost_at
            self._said_lost_at = now
        print("[supervisor] ⚠⚠ %sNO BROWSER TAB HAS SUPERVISED FOR %.0f s and the boat is ARMED and RUNNING. No "
              "clearance guard, no speed governor and no AIS answer is running anywhere."
              % ("" if first else "STILL ", q), file=sys.stderr, flush=True)
        if LOG is not None:
            LOG.event("supervisor_unwatched", quiet_s=round(q, 1), first=first,
                      holder=(snap["holder"] or "")[:8], tabs=snap["tabs"])

    def start(self):
        def loop():
            while True:
                try:
                    snap = self.check_once()
                    STAND_DOWN.tick(self.quiet_s(), snap)
                except Exception as e:                # the watch must outlive a bad check
                    print("[supervisor] %s: %s" % (type(e).__name__, e), file=sys.stderr)
                time.sleep(1.0)
        threading.Thread(target=loop, name="supervisor-watch", daemon=True).start()


SUPERVISION = Supervision()


def unwatched_run():
    """(run, armed, estop) as this console holds them. One function, so a suite can replace it."""
    return (str(getattr(ENGINE, "run", "") or ""), bool(getattr(ENGINE, "armed", False)),
            bool(getattr(ENGINE, "estop", False)))


def armed_and_running():
    """A boat under autonomous command: the only state in which an absent supervisor is a hazard."""
    run, armed, estop = unwatched_run()
    return run == "running" and armed and not estop


# ⚠ HOW THE CONSOLE REACHES A BROWSER AFTER STARTUP. `opener` and `url` are locals of main(), and the launch block
# is the only place that knows whether a browser was wanted at all (--browser none) and which one. It leaves the one
# call needed here. Empty means "do not open windows", which is what a headless run, a suite and --browser none all
# want, and reopen_chart_window says so rather than guessing.
UI_REOPEN = {"open": None}


def reopen_chart_window(quiet_s):
    """ONE attempt at a fresh chart window, AFTER she is already stopped. True if the opener was called.

    ⚠ ONCE PER EPISODE, AND SECOND IN THE ORDER, ON PURPOSE. A window is a convenience; taking the way off is the
    safety action, it needs no browser, and it goes first. And the window may well fail for the reason the last one
    died - on 2026-11-01 the machine was at 99.64% of its commit limit and Edge had just lost three processes, so
    spawning renderers in a loop would have been the worst thing this console could do. One try, logged, and the
    latch is cleared only when a tab reports again (StandDown.rearm).
    ⚠ IT CANNOT RE-POINT THE DEAD TAB. `webbrowser` hands a URL to the OS and gets no handle back - see the launch
    block's own note - so this opens a NEW window and the dead one is left for the operator to close. Edge usually
    reloads a crashed tab by itself (it did, twice, that night); this is for when it does not."""
    fn = UI_REOPEN.get("open")
    if fn is None:
        print("[supervisor] no browser window was opened by this console (--browser none), so none is re-opened. "
              "Open %s to get a clearance guard back." % (UI_REOPEN.get("url") or "the console URL"),
              file=sys.stderr, flush=True)
        if LOG is not None:
            LOG.event("supervisor_window", opened=False, why="no browser launched by this console")
        return False
    try:
        fn()
    except Exception as e:
        print("[supervisor] could not open a chart window: %s: %s" % (type(e).__name__, e),
              file=sys.stderr, flush=True)
        if LOG is not None:
            LOG.event("supervisor_window", opened=False, why="%s: %s" % (type(e).__name__, e))
        return False
    print("[supervisor] opened a fresh chart window after %.0f s with no supervisor - its first beats take the post "
          "and the clearance guard runs again. She stays paused until you press Continue." % quiet_s, flush=True)
    if LOG is not None:
        LOG.event("supervisor_window", opened=True, quiet_s=round(quiet_s, 1))
    return True


class StandDown:
    """WHAT THE CONSOLE DOES WHEN THE OPERATOR'S PAGE IS GONE - see the paragraph above SUPERVISOR_BEAT_S for the
    decision and the incident behind it. Two steps, in this order and no other:
        1. at the vessel's `supervisor_lost_s` (default SUPERVISOR_LOST_DEFAULT_S), TAKE THE WAY OFF - ENGINE.pause,
           which zeroes her speed and holds the plan and her place in it. Nothing is commanded to move.
        2. at SUPERVISOR_UI_RETRY_S, ask ONCE for a fresh chart window, so the guard comes back with no human there.
    The episode ends when a tab reports again or she is no longer an armed running boat - and ENDING IT DOES NOT
    START HER. That is this file's rule from line 34, and it is the whole reason the pause is latched: the operator
    presses Continue, having seen why she stopped."""

    def __init__(self):
        # all three on the MONOTONIC clock, as Supervision's ages are (see its class note): a step of the wall clock
        # must neither stand her down early nor hold off a retry for as long as the step
        self._at = 0.0           # when she was stood down (0: not this episode)
        self._tried_at = 0.0     # when the pause was last attempted - a refusal is retried, not latched
        self._ui_at = 0.0        # when a window was asked for (0: not this episode)

    def rearm(self):
        """The episode is over. ⚠ THIS DOES NOT RESUME HER: the pause stands until Continue."""
        self._at = self._tried_at = self._ui_at = 0.0

    def state(self):
        return {"stood_down_at": self._at or None, "window_at": self._ui_at or None}

    def tick(self, quiet_s, snap=None, now=None):
        """Called once a second from the supervision watch. `quiet_s` is Supervision.quiet_s()."""
        now = time.monotonic() if now is None else now
        # ⚠ `or self._at` IS NOT BELT AND BRACES. The stand-down makes her PAUSED, so armed_and_running() goes
        # false on the very next tick - and keyed on that alone the window retry was dead code in exactly the
        # case it exists for: she would be stopped, nobody would be watching, and no page would ever be asked
        # for. The episode stays open while THIS console is holding her, and ends when a tab reports (quiet_s
        # None) or the operator takes her somewhere. Caught by tests/supervision_standdown.py 7b.
        if quiet_s is None or not (armed_and_running() or self._at):
            self.rearm()
            return self.state()
        secs, action = supervisor_lost_setting()
        if action == "pause" and not self._at and quiet_s >= secs \
                and now - self._tried_at >= SUPERVISOR_RESAY_S:
            self._tried_at = now
            self._take_the_way_off(quiet_s, secs, now, snap)
        if not self._ui_at and quiet_s >= SUPERVISOR_UI_RETRY_S:
            self._ui_at = now
            reopen_chart_window(quiet_s)
        return self.state()

    def _take_the_way_off(self, quiet_s, secs, now, snap):
        why = ("SUPERVISION LOST - the way is off and the plan is held. No browser tab has supervised for %.0f s, "
               "so no clearance guard or speed governor has been running. Press Continue when a chart window is "
               "back and you have looked at the water." % quiet_s)
        try:
            ENGINE.pause(why, supervisor_held=True)
        except Exception as e:
            # ⚠ NOT LATCHED ON A REFUSAL. pause() raises on a link that is gone or refusing, and a boat still
            # running unwatched is still the hazard - so this is tried again on the re-say cadence, each attempt
            # in the log, rather than failing once and going quiet for ever.
            print("[supervisor] ⚠⚠ COULD NOT STAND HER DOWN after %.0f s with no supervisor: %s: %s - she is still "
                  "running. Trying again in %.0f s." % (quiet_s, type(e).__name__, e, SUPERVISOR_RESAY_S),
                  file=sys.stderr, flush=True)
            if LOG is not None:
                LOG.event("supervisor_stand_down", done=False, quiet_s=round(quiet_s, 1),
                          why="%s: %s" % (type(e).__name__, e))
            return False
        self._at = now
        print("[supervisor] ⚠⚠ STOOD HER DOWN: %s" % why, file=sys.stderr, flush=True)
        if LOG is not None:
            LOG.event("supervisor_stand_down", done=True, action="pause", quiet_s=round(quiet_s, 1),
                      after_s=secs, holder=((snap or {}).get("holder") or "")[:8])
        return True


STAND_DOWN = StandDown()


def _busy_seconds(v):
    """A report's `busy_s` ("about to plan, for this long"): a finite positive number of seconds, or None - a string, a
    boolean, a NaN or a negative says nothing."""
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and v > 0 else None


def supervisor_refusal(path, client_id, body=None):
    """(409, {error}) when a tab the console KNOWS, and which is not the supervisor, commands anything but a stop.
    An anonymous caller passes: this guards the operator's own second tab, not the API.

    ⚠ AN E-STOP IS TAKEN FROM ANY TAB; ITS RELEASE ONLY FROM THE SUPERVISING ONE (the 2026-10-16 review, finding 22).
    SUPERVISOR_ANY let the whole estop path through, both directions, so a second tab could release a latch the
    supervising tab had set. The latch stays ungated by design; the release is a command like any other."""
    if not path.startswith("/api/cmd/"):
        return None
    release = path == "/api/cmd/estop" and body is not None and not estop_wants_latch(body)
    if path in SUPERVISOR_ANY and not release:
        return None
    cid = str(client_id or "")[:64]
    if not cid or SUPERVISION.is_holder(cid) or not SUPERVISION.knows(cid):
        return None
    return 409, {"error": ("another browser tab is supervising this console: the E-STOP stays latched. Release it from "
                           "that tab, or press TAKE OVER here - an E-STOP is taken from any tab, its release only from "
                           "the supervising one." if release else
                           "another browser tab is supervising this console. Command from that tab, or press "
                           "TAKE OVER here - Stop, Pause and E-STOP are taken from any tab."),
                 "supervisor": SUPERVISION.snapshot()}


# --- auto-started AIS provider (ais_service.py as a child process) ---------- #
_ais_proc = None
# ⚠ A SERVICE THAT DIES IS STARTED AGAIN (review #27, 2026-09-15). It was started once, at launch, and nothing looked at
# it after: a crash left the AIS layer empty for the rest of the session, reading exactly like a quiet sea. The
# watchdog looks every AIS_WATCH_S, waits AIS_RESTART_MIN_S before the first restart, doubles the wait on each one up
# to AIS_RESTART_MAX_S so a service that dies at start does not spin, and goes back to the shortest wait once a
# restarted service has stayed up AIS_STABLE_S. It restarts only a service THIS console started and has not stopped:
# `_ais_wanted` is cleared by _stop_ais_service (exit, and the stop half of a rescope).
AIS_WATCH_S, AIS_RESTART_MIN_S, AIS_RESTART_MAX_S, AIS_STABLE_S = 2.0, 5.0, 300.0, 120.0
# ⚠ AND ONE THAT HANGS (2026-12-01, Andy: "fix the AIS hung service gap"). The watchdog asked only proc.poll(), so a
# service that stopped working without exiting - its HTTP wedged, or a feed's thread ended inside it, which never
# reconnects - was left alone for the session, and a TCP connect cannot tell: a wedged process's listening socket still
# completes the handshake. So every AIS_PROBE_S it asks the service's own /health, outside the lock, for at most
# AIS_PROBE_TIMEOUT_S (_ais_probe); AIS_HUNG_PROBES unwell answers IN A ROW - about a minute - make it HUNG: said with
# the last reason, logged (ais_service_hung), stopped, and started again by the exit path's own wait and doubling. One
# good answer starts the count over, so a service busy for a moment is not killed for it; and a count of looks, not a
# span of the clock, so a machine that slept is not judged by the gap.
AIS_PROBE_S, AIS_PROBE_TIMEOUT_S, AIS_HUNG_PROBES = 10.0, 5.0, 6
_ais_lock = threading.RLock()
_ais_wanted = False
_ais_started_at = None
_ais_down_since = None
_ais_restart_wait = AIS_RESTART_MIN_S
_ais_restarts = 0
_ais_watchdog = None
_ais_probe_at = 0.0             # when the service was last asked (monotonic)
_ais_unwell = 0                 # unwell answers in a row
_ais_unwell_why = None          # ... and the first one's reason


# WHERE THE SUBSCRIPTION IS, AND WHERE A SPAWN PUT IT (Andy, 2026-10-13: "on spawn, the app should read charts associated
# with new position and reference from there"). The service subscribes to a box round the port's or vessel's spawn; a
# click-spawn outside that box left it streaming the water she had left. `AIS_AREA` is where a spawn moved it (None: the
# spawn), and `_ais_sub_bbox` the box the service this console started subscribed to (W, S, E, N).
AIS_AREA = None
_ais_sub_bbox = None


def _ais_sub_bbox_for(lat, lon):
    """The box a service started for (lat, lon) subscribes to: the whole lake on a Great Lake, else the COLLECT radius
    (+20% margin) with the historical 1.5 deg as a floor - the wide net; the display radius is filtered out of it later
    and never needs the subscription to change."""
    lake = _lake_of(lat, lon)
    if lake:
        a, b, c, d = GREAT_LAKES_BOXES[lake]
        return (c, a, d, b)
    dlat = max(1.5, (AIS_COLLECT_RADIUS_KM * 1000.0 / 111320.0) * 1.2)
    dlon = max(1.5, (AIS_COLLECT_RADIUS_KM * 1000.0 / (111320.0 * max(0.15, math.cos(math.radians(lat))))) * 1.2)
    return (lon - dlon, lat - dlat, lon + dlon, lat + dlat)


def _ais_query_bbox(lat, lon):
    """The box /api/ais asks the service about for a boat at (lat, lon): the whole lake, or the COLLECT box round her."""
    lake = _lake_of(lat, lon)
    if lake:
        a, b, c, d = GREAT_LAKES_BOXES[lake]
        return (c, a, d, b)
    rm = AIS_COLLECT_RADIUS_KM * 1000.0
    dlat = rm / 111320.0
    dlon = rm / (111320.0 * max(0.15, math.cos(math.radians(lat))))
    return (lon - dlon, lat - dlat, lon + dlon, lat + dlat)


def _ais_follow(lat, lon, at_spawn=False):
    """A spawn (or a sim Reset, `at_spawn`: back at the configured spawn) put the boat at (lat, lon): re-point the
    subscription when the water /api/ais will ask about round her is not inside the box it subscribed to. True when it
    was re-pointed. Never a service this console did not start (_rescope_ais_service)."""
    have, need = _ais_sub_bbox, _ais_query_bbox(lat, lon)
    if (have is not None and have[0] <= need[0] and have[1] <= need[1]
            and have[2] >= need[2] and have[3] >= need[3]):
        return False
    _rescope_ais_service(None if at_spawn else (lat, lon))
    return True


def _ais_local_port():
    """(host, port) if AIS_BASE is a local service we should auto-start, else None."""
    try:
        u = urllib.parse.urlparse(AIS_BASE)
        host, port = (u.hostname or "127.0.0.1"), (u.port or 8788)
    except ValueError:
        return None
    return ("127.0.0.1", port) if host in ("127.0.0.1", "localhost", "0.0.0.0") else None


def _port_alive(host, port):
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(0.4)
    try:
        s.connect((host, port))
        return True
    except OSError:
        return False
    finally:
        s.close()


def _start_ais_service():
    """Launch the bundled ais_service.py alongside the console so the AIS layer just
    works - no separate command. Skips a remote --ais or an already-running service,
    scopes the aisstream subscription to the operating area (whole lake on a Great
    Lake, else a box around spawn), and is reaped when the console exits (the service
    runs a --parent-pid watchdog, robust to a hard kill)."""
    global _ais_proc, _ais_wanted, _ais_sub_bbox
    hp = _ais_local_port()
    if not hp:
        return                                    # remote --ais: the user runs their own
    host, port = hp
    if _port_alive(host, port):
        print("[ais] using the AIS service already on %s:%d" % (host, port))
        with _ais_lock:
            _ais_wanted = False                   # not ours to restart
        return
    script = os.path.join(APP_DIR, "ais_service.py")
    if not os.path.isfile(script):
        print("[ais] ais_service.py not found next to the console; AIS layer stays offline")
        return
    # Round the spawn - or where a spawn put her since (AIS_AREA, _ais_follow).
    sub = _ais_sub_bbox_for(*(AIS_AREA or (SPAWN_LAT, SPAWN_LON)))
    bbox = "%.4f,%.4f,%.4f,%.4f" % sub
    try:
        os.makedirs(LOG_DIR, exist_ok=True)
        logf = open(os.path.join(LOG_DIR, "ais_service.log"), "a", encoding="utf-8")
    except OSError:
        logf = subprocess.DEVNULL
    cmd = [sys.executable, script, "--source", AIS_SOURCE_ARG, "--host", host,
           "--port", str(port), "--bbox=" + bbox, "--parent-pid", str(os.getpid())]
    for spec in AIS_NMEA_SPECS:
        cmd += ["--nmea", spec]
    if AIS_OPENCPN:
        # "[HOST:]PORT" - a bare port keeps the service's 127.0.0.1 default
        h, _, p = AIS_OPENCPN.rpartition(":")
        if h:
            cmd += ["--opencpn-host", h]
        cmd += ["--opencpn-port", p]
    try:
        with _ais_lock:
            _ais_proc = subprocess.Popen(cmd, cwd=APP_DIR, stdout=logf,
                                         stderr=subprocess.STDOUT)
            _ais_wanted_now(_ais_proc)
            _ais_sub_bbox = sub
        atexit.register(_stop_ais_service)
        print("[ais] auto-started ais_service.py on %s:%d (source %s, bbox %s)"
              % (host, port, AIS_SOURCE_ARG, bbox))
    except Exception as e:
        print("[ais] could not auto-start ais_service.py: %s" % e)


def _ais_wanted_now(proc):
    """Mark `proc` as the service this console wants running, and make sure something is watching it."""
    global _ais_wanted, _ais_started_at, _ais_down_since, _ais_watchdog, _ais_probe_at, _ais_unwell
    with _ais_lock:
        _ais_wanted = proc is not None
        _ais_started_at = _ais_probe_at = time.monotonic()      # first asked AIS_PROBE_S after its start
        _ais_down_since = None
        _ais_unwell = 0                                         # a new service owes nothing of the last one's count
        if _ais_watchdog is None:
            _ais_watchdog = threading.Thread(target=_ais_watch_loop, name="ais-watchdog", daemon=True)
            _ais_watchdog.start()


def _ais_watch_loop():
    while True:
        time.sleep(AIS_WATCH_S)
        try:
            _ais_watch_once()
        except Exception as e:                    # the watchdog must not die of what it is watching
            print("[ais] watchdog: %s: %s" % (type(e).__name__, e), file=sys.stderr)


def _ais_probe():
    """Ask the service this console started whether it is WORKING, not just running: None when it answers /health
    within AIS_PROBE_TIMEOUT_S, ok, with no feed whose thread has ended (ais_service: `feed_ended`); else why not.
    Asked where the console STARTED it (_ais_local_port: 127.0.0.1 and the port), not at AIS_BASE's spelling - an
    `--ais http://0.0.0.0:8788` starts it there too, and a connect to 0.0.0.0 fails on Windows, every time."""
    hp = _ais_local_port()
    if not hp:
        return None                                    # not a service this console starts, so not one it watches
    try:
        req = urllib.request.Request("http://%s:%d/health" % hp, headers={"User-Agent": "asv-console/ais-watchdog"})
        with urllib.request.urlopen(req, timeout=AIS_PROBE_TIMEOUT_S, context=_enc_ssl()) as r:   # shared (enc_acquire 10d)
            d = json.loads(r.read().decode("utf-8", "replace"))
    except Exception as e:
        cause = getattr(e, "reason", None)                 # a URLError names the failure it wraps
        return "no answer to /health (%s)" % type(cause if isinstance(cause, BaseException) else e).__name__
    if not isinstance(d, dict) or d.get("ok") is not True:
        return "/health answered, but not ok"
    srcs = d.get("sources") if isinstance(d.get("sources"), dict) else {}
    ended = sorted(str(n) for n, s in srcs.items() if isinstance(s, dict) and s.get("feed_ended") is True)
    if ended:
        return "its %s feed%s stopped (the thread ended)" % (", ".join(ended), "s have" if len(ended) > 1 else " has")
    return None


def _ais_watch_once(now=None):
    """One look at the service this console started. Returns None (nothing to do), "down" (it has exited and a
    restart is waiting out its delay), "restarted", "unwell" (it is running and did not answer well, not yet
    AIS_HUNG_PROBES times in a row) or "hung" (it had not, and was stopped: its restart waits as an exit's does)."""
    global _ais_proc, _ais_down_since, _ais_restart_wait, _ais_restarts, _ais_probe_at, _ais_unwell, _ais_unwell_why
    now = time.monotonic() if now is None else now
    with _ais_lock:
        proc = _ais_proc
        if not _ais_wanted or proc is None:
            _ais_down_since = None
            return None
        code = proc.poll()
        if code is not None:
            if _ais_down_since is None:             # set already when the watchdog stopped it as hung (below)
                _ais_down_since = now
                print("[ais] the AIS service exited (code %s) - starting it again in %.0f s" % (code, _ais_restart_wait))
                if LOG is not None:
                    LOG.event("ais_service_exit", code=code, restart_in_s=_ais_restart_wait)
                return "down"
            if now - _ais_down_since < _ais_restart_wait:
                return "down"
            _ais_down_since = None
            _ais_restart_wait = min(AIS_RESTART_MAX_S, _ais_restart_wait * 2)
            _ais_restarts += 1
            _start_ais_service()      # replaces _ais_proc when it starts; a failed start leaves the dead one to try again
            return "restarted" if _ais_proc is not proc else "down"
        if _ais_unwell == 0 and _ais_started_at is not None and now - _ais_started_at >= AIS_STABLE_S:
            _ais_restart_wait = AIS_RESTART_MIN_S      # it has stayed up, and well: the next failure starts short again
        _ais_down_since = None
        if now - _ais_probe_at < AIS_PROBE_S:
            return None
        _ais_probe_at = now
    why = _ais_probe()                                  # OUTSIDE the lock: a hung service holds this look for seconds
    with _ais_lock:
        if _ais_proc is not proc or not _ais_wanted:
            return None                                 # stopped or replaced while it was asked: not this one's answer
        if why is None:
            if _ais_unwell:
                print("[ais] the AIS service answers again (after %d unwell look(s))" % _ais_unwell)
            _ais_unwell = 0
            return None
        if _ais_unwell == 0:
            _ais_unwell_why = why                       # where the streak BEGAN
        _ais_unwell += 1
        if _ais_unwell < AIS_HUNG_PROBES:
            return "unwell"
        looks, _ais_unwell = _ais_unwell, 0
        _ais_down_since = now                           # the exit path's wait, without its "exited (code)": not the cause
        # ⚠ SAID BY WHERE IT BEGAN, and the last look's beside it when that differs: a frozen service's queue (5 deep)
        # fills with the looks it never took, and the later ones are REFUSED - which alone reads as nothing there
        # (measured on a suspended service, 2026-12-01: timeouts, then "ConnectionRefusedError" at the sixth).
        first = _ais_unwell_why or why
        said = first if why == first else "%s; at the last look %s" % (first, why)
        print("[ais] the AIS service is running but not working - %s, %d looks in a row - stopping it, starting it "
              "again in %.0f s" % (said, looks, _ais_restart_wait))
        if LOG is not None:
            LOG.event("ais_service_hung", why=first, last=why, looks=looks, restart_in_s=_ais_restart_wait)
        try:
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except Exception:
                proc.kill()
        except Exception as e:                          # still running: the next look asks it again, and stops it again
            print("[ais] could not stop the hung AIS service: %s: %s" % (type(e).__name__, e), file=sys.stderr)
        return "hung"


def _stop_ais_service():
    global _ais_proc, _ais_wanted
    with _ais_lock:
        _ais_wanted = False                       # a service we stopped is not one that died
        if _ais_proc and _ais_proc.poll() is None:
            try:
                _ais_proc.terminate()
                try:
                    _ais_proc.wait(timeout=3)
                except Exception:
                    _ais_proc.kill()
            except Exception:
                pass
        _ais_proc = None


def _rescope_ais_service(at=None):
    """Re-point the AIS subscription after the OPERATING AREA moves (a vessel switch, a port change - round the new
    spawn - or a click-spawn outside the subscribed box, `at` = where she now is: _ais_follow).

    The service subscribes ONCE, at start, to a box around the then-current spawn. A
    live vessel switch can move the boat a continent away - the shipped profiles spawn
    in Erie and at Lewes - and without this the service happily keeps streaming the OLD
    area, so the layer sits empty next to the boat no matter how healthy the feed is.
    (Measured: switching to the Lewes profile left the registry full of Lake Erie
    traffic and nothing within 150 km of the boat.)

    Only ever restarts a service THIS console started; a remote --ais or one the
    operator is running themselves is left alone, with a note that its area is stale."""
    global _ais_proc, AIS_AREA
    AIS_AREA = at
    if _ais_proc is None:
        hp = _ais_local_port()
        if hp and _port_alive(*hp):
            print("[ais] the operating area moved, but the AIS service is not ours "
                  "to restart - its subscription still covers the previous area")
        return
    _stop_ais_service()
    for _ in range(20):                           # let the port come free before rebinding
        hp = _ais_local_port()
        if not hp or not _port_alive(*hp):
            break
        time.sleep(0.1)
    _start_ais_service()


def use_state_dir(d):
    """Keep this console's own state in `d`, not beside the program (review #16, 2026-09-14).

    THE FILES A CONSOLE WRITES ABOUT ITS OPERATOR'S WORK: the plan (mission.json with its .bak1..5,
    any .corrupt- or .kept- copy and the per-writer .part), comms_config.json, ports.json, roc_config.json and
    the session logs (logs/, which also takes ais_service.log and each gps_sim log). The chart and
    station CACHES stay in charts/ - shared lookups, not anybody's work.

    ⚠ WHY. Eighteen suites started a console in the app directory, so every pre-commit run wrote the
    operator's own files: test plans POSTed into mission.json, and the file then put back from a
    snapshot taken when the suite began. An edit made in the operator's own console while that ran was
    lost at the put-back - and with plan revisions (review #10) the put-back also rolled the revision
    back, so the operator's page then refused to save. Every harness now passes a temp folder
    (tests/lib/console_state.py), and tests/state_dir.py holds them to it.

    Re-read here, because three of these were read at IMPORT: the ports registry, the comms settings
    and the ROC registry. A file not yet in `d` is the same first run as a fresh app folder - no plan,
    the ports from ports.default.json."""
    global MISSION_PATH, COMMS_CONFIG_PATH, LOG_DIR, PORTS_PATH, _MISSION_CACHE, NOTICES_PATH
    d = os.path.abspath(d)
    os.makedirs(d, exist_ok=True)
    MISSION_PATH = os.path.join(d, "mission.json")
    COMMS_CONFIG_PATH = os.path.join(d, "comms_config.json")
    LOG_DIR = os.path.join(d, "logs")
    PORTS_PATH = os.path.join(d, "ports.json")
    NOTICES_PATH = os.path.join(d, "notices.json")   # the Local Notice to Mariners' copy (notices.py)
    with _mission_lock:
        _MISSION_CACHE = None
        _cache_plan_completion(None)
    cfg = _load_comms_config()
    with COMMS._lock:
        COMMS.mode, COMMS.host, COMMS.username = cfg["mode"], cfg["host"], cfg["username"]
    ROC.use_config(os.path.join(d, "roc_config.json"))
    ROC._log_dir = LOG_DIR
    load_ports()
    apply_port()
    print("[state] this console keeps its plan, settings and logs in %s" % d, flush=True)
    return d


def use_mission_path(path):
    """Keep this console's PLAN at `path` rather than mission.json (the --mission flag, 2026-09-30).

    ⚠ WHY A FLAG OF ITS OWN WHEN --state-dir ALREADY MOVES THE PLAN. --state-dir moves the whole of a console's
    state - the plan, the comms settings, the port registry, the ROC registry and the session logs - which is the
    right tool for a harness and the wrong one for running ONE plan: a second console on a copy of the operator's
    plan, a fixture plan for a rehearsal, a plan kept with a job's own files. That used to mean hand-copying
    mission.json in and out of the app folder, and the OPEN list records what hand-copying cost: a 212-waypoint
    plan lost on 2026-09-07 to a test mission POSTed over it, protected by fourteen hand-written backups rather
    than by construction. So the plan gets the single-file override the port registry (--ports-config) and the
    ROC registry (--roc-config) already have, and like theirs it wins over --state-dir for its own file alone.

    Everything the plan writes goes with it, because each is named off MISSION_PATH at the moment it is written:
    the .bak1..5 plan history, a .corrupt- or .kept- copy and the per-writer .part. The folder is made if it is missing, as
    --state-dir's is; a file not there yet is a first run with no plan, as a fresh app folder is."""
    global MISSION_PATH, _MISSION_CACHE
    path = os.path.abspath(path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    MISSION_PATH = path
    with _mission_lock:
        _MISSION_CACHE = None
        _cache_plan_completion(None)
    print("[state] this console keeps its plan in %s" % path, flush=True)
    return path


LEFTOVER_MIN_AGE_S = max(3600.0, 2.0 * ENC_TILE_BUILD_TIMEOUT_S)
# ⚠ EVERY WRITER'S TEMP NAME (the 2026-10-18 review, finding 8): speed_zones._write_json names its temp <file>.<pid>.<tid>.tmp
# and stream_fusion._write_json_atomic <file>.<pid>.part - neither matched, so a killed read left them under charts/ for
# good; and CurrentsMonitor._set_aside renames an unreadable cycle's two files .unreadable (tens of MB a cycle) under
# ofs_cache, which nothing removed. All three swept once old.
_LEFTOVER_RE = re.compile(r"(\.\d+\.\d+\.(part|build|tmp)|\.\d+\.part|\.part\.\d+|\.gz\.part|\.unreadable"
                          r"|^comms_config\.json\.part|^ports\.json\.tmp)$")


def _sweep_leftovers(dirs=None, min_age_s=None, now=None):
    """The temp files a KILLED process leaves - <file>.<pid>.<tid>.part, .build and .tmp, <file>.<pid>.part, <file>.part.<tid>,
    the compressor's .gz.part, the old comms_config.json.part and ports.json.tmp, and a currents cycle set aside as
    .unreadable (ofs_cache, its top level) - removed at startup once they are older than
    `min_age_s` (the 2026-10-16 review, finding 28: nothing swept them). The age is what keeps another console's LIVE
    temp: two consoles share charts/, a .build lives at most ENC_TILE_BUILD_TIMEOUT_S, a .part seconds. The state folder
    is swept at its top level only (by default it is the app folder); charts/ and logs/ throughout. The paths removed."""
    now = time.time() if now is None else now
    min_age_s = LEFTOVER_MIN_AGE_S if min_age_s is None else min_age_s
    if dirs is None:
        dirs = ((os.path.dirname(MISSION_PATH), False), (CHART_DIR, True), (LOG_DIR, True), (str(currents.CACHE), False))
    gone = []
    for d, recurse in dirs:
        if not d or not os.path.isdir(d):
            continue
        for root, subdirs, files in os.walk(d):
            if not recurse:
                subdirs[:] = []
            for fn in files:
                if not _LEFTOVER_RE.search(fn):
                    continue
                p = os.path.join(root, fn)
                try:
                    if now - os.path.getmtime(p) < min_age_s:
                        continue
                    os.remove(p)
                    gone.append(p)
                except OSError:
                    pass
    return gone


# =================================================================================================================== #
#  THE MISSION RECORD (2026-11-05)                                                                                     #
# =================================================================================================================== #
# Andy, 2026-11-05: "The playback function should display targets from AIS and any other sensor we may add. It should
# have all the environmental data for playback. Look at the logging function(s) and add in data that fully describes
# any given mission."
#
# The recording logged motion and commands well and almost no CONTEXT: which hull, which base, the plan on disk at
# boot, what the link was actually given, the console's own build and clock, and the file this one continues. And the
# only target record was the page's AIS poll, written only while a page polled. What follows describes the mission
# once, as records of their own, and records targets from the console itself for any sensor that registers.
#
# ⚠ NO SECRETS, BY WHITELIST. _redact masks one top-level password in a command body and nothing else, so nothing here
# dumps a config file or an object's attributes: every field is named. COMMS._password, the aisstream key and a ROC's
# GPS host and port appear in none of THESE records. (A ROC's do appear in the file: the logged `state` carries the ROC
# set with its `gps` block, as it did before, and the gps_attach command its body - review 2026-11-05, refuted as a
# regression, kept as a fact. Neither is a credential.)

PREV_TAIL_B = 65536                      # the previous recording is read from its last 64 KB, never whole
_ARG_SECRET_RE = re.compile(r"pass|secret|token|key$", re.I)


def _url_no_userinfo(url):
    """A URL with any user:password@ taken out - an AIS base typed with credentials in it is not written down."""
    try:
        u = urllib.parse.urlsplit(str(url))
        if u.username is None and u.password is None:
            return url
        host = u.hostname or ""
        return urllib.parse.urlunsplit((u.scheme, host + (":%d" % u.port if u.port else ""), u.path, u.query, u.fragment))
    except ValueError:
        return None


_USERINFO_RE = re.compile(r"^[^/@:\s]+:[^/@\s]*@")


def _value_scrub(v):
    """One command-line value as it may be written down: a URL without its user:password@ (a scheme-less
    `user:pw@host` too). Anything else is returned as it is."""
    if not isinstance(v, str) or "@" not in v:
        return v
    if "://" in v:
        s = _url_no_userinfo(v)
        return s if s is not None else "<redacted>"
    return _USERINFO_RE.sub("", v)


def _argv_redacted(argv):
    """⚠ THE COMMAND LINE AS THE RECORD MAY CARRY IT (review 2026-11-05). session_start wrote sys.argv raw, two records
    before a manifest that filters the very same flags - so `--ais http://bob:pw@host` was in the file anyway, and in
    every /api/logs row. ONE redaction for both: the value after a flag whose name reads as a secret (_ARG_SECRET_RE, as
    the manifest's args) is replaced, `--flag=value` alike, and every other value goes through _value_scrub."""
    out = []
    hide_next = False
    for a in argv or []:
        a = str(a)
        if hide_next:
            out.append("<redacted>")
            hide_next = False
            continue
        if a.startswith("--"):
            name, eq, val = a[2:].partition("=")
            if _ARG_SECRET_RE.search(name):
                if eq:
                    out.append("--%s=<redacted>" % name)
                else:
                    out.append(a)
                    hide_next = True
                continue
            out.append(("--%s=%s" % (name, _value_scrub(val))) if eq else a)
            continue
        out.append(_value_scrub(a))
    return out


def _path_for_record(p, app_rel=True):
    """⚠ A PATH AS THE RECORD MAY CARRY IT (review 2026-11-05): relative to the app (`<app>/...`) or to the user's home
    (`~/...`), so a checkout under the user profile does not put the account name in every shared recording. A path
    under neither (another drive, a shared folder) is written as it is. app_rel=False skips the app root - for the app
    directory itself."""
    if not p:
        return None
    try:
        # ⚠ realpath BOTH SIDES: Windows hands the temp folder over in its 8.3 form (C:\Users\<NAME~1>\...), which
        # relpath does not see as under C:\Users\<the long name> - and the short form names the account too.
        ap = os.path.realpath(os.path.abspath(str(p)))
        roots = ((APP_DIR, "<app>"),) if app_rel else ()
        for root, tag in roots + ((os.path.expanduser("~"), "~"),):
            try:
                rel = os.path.relpath(ap, os.path.realpath(root))
            except ValueError:                 # another drive
                continue
            if rel == ".":
                return tag
            if not (rel == ".." or rel.startswith(".." + os.sep)):
                return tag + "/" + rel.replace(os.sep, "/")
        return ap
    except (TypeError, ValueError):
        return None


def _git_ident(app_dir=None):
    """{head, branch} of the checkout this console runs from, READ FROM .git BY FILE - never by spawning git (a console
    that shells out at boot is one that hangs at boot). A worktree's .git is a FILE ("gitdir: <path>"); its HEAD is
    there and its refs in the common dir (`commondir`). Anything unreadable is null, never a failed boot."""
    out = {"head": None, "branch": None}
    try:
        app_dir = app_dir or APP_DIR
        dotgit = os.path.join(app_dir, ".git")
        if os.path.isfile(dotgit):
            with open(dotgit, "r", encoding="utf-8") as f:
                first = f.readline().strip()
            if not first.startswith("gitdir:"):
                return out
            gitdir = first[len("gitdir:"):].strip()
            if not os.path.isabs(gitdir):
                gitdir = os.path.normpath(os.path.join(app_dir, gitdir))
        elif os.path.isdir(dotgit):
            gitdir = dotgit
        else:
            return out
        common = gitdir
        cd = os.path.join(gitdir, "commondir")
        if os.path.isfile(cd):
            with open(cd, "r", encoding="utf-8") as f:
                c = f.read().strip()
            common = c if os.path.isabs(c) else os.path.normpath(os.path.join(gitdir, c))
        with open(os.path.join(gitdir, "HEAD"), "r", encoding="utf-8") as f:
            head = f.read().strip()
        sha_re = re.compile(r"^[0-9a-f]{40}([0-9a-f]{24})?$")
        if head.startswith("ref:"):
            ref = head[4:].strip()
            out["branch"] = ref[len("refs/heads/"):] if ref.startswith("refs/heads/") else ref
            sha = None
            for base in (gitdir, common):
                p = os.path.join(base, *ref.split("/"))
                if os.path.isfile(p):
                    with open(p, "r", encoding="utf-8") as f:
                        sha = f.read().strip()
                    break
            if sha is None:
                pr = os.path.join(common, "packed-refs")
                if os.path.isfile(pr):
                    with open(pr, "r", encoding="utf-8") as f:
                        for line in f:
                            parts = line.strip().split(" ")
                            if len(parts) == 2 and parts[1] == ref:
                                sha = parts[0]
                                break
            out["head"] = sha if sha and sha_re.match(sha) else None
        elif sha_re.match(head):
            out["head"] = head
    except (OSError, ValueError, UnicodeDecodeError):
        pass
    return out


def _tz_info():
    """The CONSOLE's zone - `iso` and the file name are its local time with no offset, and the boat may sail in another
    (every measured log: a New York console, a Honolulu mission). The offset is the one in force now, DST included."""
    lt = time.localtime()
    dst = lt.tm_isdst > 0
    off = getattr(lt, "tm_gmtoff", None)
    if off is None:
        off = -(time.altzone if dst else time.timezone)
    return {"name": time.tzname[1 if dst else 0], "utc_offset_s": int(off)}


PREV_SCAN_N = 64                         # how many of the newest recordings are looked at for this console's own


def _prev_session(log_dir, own_path, port=None):
    """The recording this one CONTINUES: the newest other asv_*.jsonl, read from a bounded tail. One file per process
    and no link between them - 124 file pairs began under ten minutes after the last ended, 11 ended armed and
    running (measured over 371 recordings) - so the mission a crashed console left running is named here.

    ⚠ THIS CONSOLE'S OWN, BY ITS PORT (review 2026-11-05). 37 of those 371 were verification consoles on other ports
    writing into the same logs/: the newest file of ANY console hid the crashed, armed mission behind a clean
    verification run, or called a verification console still running a crash. With `port`, the newest file whose
    session_start names that port (its head, as /api/logs reads it) - and not one that never served (another console
    already held the port). port=None is the newest file of any."""
    try:
        own = os.path.basename(own_path or "")
        names = sorted(n for n in os.listdir(log_dir) if n.startswith("asv_") and n.endswith(".jsonl") and n != own)
    except OSError:
        return None
    if not names:
        return None
    if port is None:
        return _prev_tail(log_dir, names[-1])
    for name in reversed(names[-PREV_SCAN_N:]):
        path = os.path.join(log_dir, name)
        try:
            st = os.stat(path)
        except OSError:
            continue
        if _log_label(path, name, st.st_size, st.st_mtime).get("port") != port:
            continue
        out = _prev_tail(log_dir, name)
        if out.pop("never_served", False):
            continue
        return out
    return None


def _prev_tail(log_dir, name):
    """The end of one recording, read from its last PREV_TAIL_B: how it ended, and the run it was on."""
    out = {"name": name, "ended_clean": False, "last_t": None, "last_kind": None, "run": None, "armed": None,
           "behavior": None, "wp_index": None, "wp_total": None}
    try:
        with open(os.path.join(log_dir, name), "rb") as f:
            f.seek(0, os.SEEK_END)
            size = f.tell()
            start = max(0, size - PREV_TAIL_B)
            f.seek(start)
            tail = f.read()
    except OSError as e:
        out["error"] = "%s: %s" % (type(e).__name__, e)
        return out
    lines = tail.decode("utf-8", "replace").splitlines()
    if start > 0 and lines:
        lines = lines[1:]                      # the first line of a tail is cut
    recs = []
    for ln in lines:
        try:
            r = json.loads(ln)
        except ValueError:
            continue
        if isinstance(r, dict):
            recs.append(r)
    if not recs:
        return out
    last = recs[-1]
    out.update(last_t=last.get("t"), last_kind=last.get("kind"), ended_clean=last.get("kind") == "session_end")
    if last.get("kind") == "session_end" and last.get("reason") == "port in use":
        out["never_served"] = True
    st = tel = None
    for r in reversed(recs):
        k = r.get("kind")
        if st is None and k == "state" and isinstance(r.get("state"), dict):
            st = r
        elif tel is None and k == "telemetry":
            tel = r
        if st is not None and tel is not None:
            break
    if st is not None:
        s = st["state"]
        out.update(run=s.get("run"), armed=s.get("armed"), behavior=s.get("behavior"),
                   wp_index=s.get("wp_index"), wp_total=s.get("wp_total"))
    # a slim sample AFTER the last snapshot is the newer word on the run and the waypoint
    if tel is not None and (st is None or (tel.get("t") or 0) >= (st.get("t") or 0)):
        if "run" in tel:
            out["run"] = tel["run"]
        if "wp_index" in tel:
            out["wp_index"] = tel["wp_index"]
    return finite_only(out)


def _manifest(args):
    """The console's own description of itself: build and git, runtime, zone, every parsed flag, where its state
    lives, the AIS and current configuration, and the file it continues."""
    import platform
    a = {k: ([_value_scrub(x) for x in v] if isinstance(v, list) else _value_scrub(v))
         for k, v in vars(args).items() if not _ARG_SECRET_RE.search(k)}
    return finite_only({
        "build": {"fingerprint": BUILD.boot, "git": _git_ident()},
        "runtime": {"python": platform.python_version(), "platform": platform.platform()},
        "tz": _tz_info(),
        "mode": "sim" if args.sim else ("real" if args.vcu else None),
        "session_id": LOG.session_id if LOG is not None else None,
        "boot_id": BOOT_ID,
        "args": a,
        "paths": {"app_dir": _path_for_record(APP_DIR, app_rel=False),
                  "state_dir": _path_for_record(args.state_dir) if args.state_dir else None,
                  "mission": _path_for_record(MISSION_PATH), "ports": _path_for_record(PORTS_PATH),
                  "roc": _path_for_record(getattr(ROC, "_config_path", None)),
                  "log": _path_for_record(LOG.path if LOG is not None else None)},
        "ais": {"base": _url_no_userinfo(AIS_BASE), "source": AIS_SOURCE_ARG, "show_km": AIS_SHOW_RADIUS_KM,
                "collect_km": AIS_COLLECT_RADIUS_KM, "nmea": list(AIS_NMEA_SPECS), "opencpn": AIS_OPENCPN or None,
                "service": not args.no_ais_service},
        "currents_cli_ofs": CURRENTS_CLI_OFS or None,
        "station_windows": {"tide": not args.no_tide_window, "weather": not args.no_weather_window},
        "quiet_after_s": LOG.quiet_after_s if LOG is not None else None,
        "comms": {"mode": getattr(COMMS, "mode", None)},
        "prev": _prev_session(LOG_DIR, LOG.path if LOG is not None else None, port=getattr(args, "port", None)),
    })


def log_vessel_record(why):
    """The hull in force: its file's digest (the file under one id can be edited between a session and its replay), the
    validated profile, and what apply_vessel derived from it - the numbers that turn a recorded wind into leeway."""
    if LOG is None:
        return
    try:
        v = VESSEL if isinstance(VESSEL, dict) else {}
        sha = None
        try:
            with open(vessel_path(v.get("id")), "rb") as f:
                sha = hashlib.sha256(f.read()).hexdigest()
        except (OSError, TypeError):
            pass
        secs, act = supervisor_lost_setting()
        derived = {"min_nav_depth_m": MIN_NAV_DEPTH_M, "coast_length_m": COAST_LENGTH_M,
                   "speed_steps_kn": list(SPEED_STEPS_KN), "supervisor_lost": {"s": secs, "action": act},
                   "power_type": POWER_TYPE, "slow_law": SLOW_LAW,
                   "WIND_A_SIDE": WIND_A_SIDE, "WIND_A_FRONT": WIND_A_FRONT, "WIND_CD": WIND_CD, "HULL_CD": HULL_CD,
                   "HULL_A_LAT": HULL_A_LAT, "BOAT_BEAM_M": BOAT_BEAM_M, "LEEWAY_CAP_MS": LEEWAY_CAP_MS}
        LOG.event("vessel", why=why, id=v.get("id"), sha256=sha, profile=finite_only(v), derived=finite_only(derived))
    except Exception as e:                    # noqa: BLE001 - a description that cannot be built says so
        LOG.event("vessel", why=why, error="%s: %s" % (type(e).__name__, e))


def log_port_record(why, found=None, water_cleared=None):
    """The base in force: its registry entry (named fields only), where the sim spawns, and the current model it
    put in force - and, for a base found by name, what the name resolved to; and the manual water level the change
    dropped, when it dropped one (`water_cleared_m`, 2026-12-06)."""
    if LOG is None:
        return
    try:
        p = active_port() or {}
        pay = {"why": why,
               "port": ({k: p.get(k) for k in ("id", "name", "lat", "lon", "ofs", "note")} if p else None),
               "spawn": {"lat": SPAWN_LAT, "lon": SPAWN_LON},
               "ofs_in_force": (getattr(CURRENTS, "_ofs", None) or None)}
        if p.get("unverified") is not None:
            pay["unverified"] = bool(p.get("unverified"))
        if found:
            pay["found"] = found
        if water_cleared is not None:
            pay["water_cleared_m"] = round(float(water_cleared), 3)
        LOG.event("port", **finite_only(pay))
    except Exception as e:                    # noqa: BLE001
        LOG.event("port", why=why, error="%s: %s" % (type(e).__name__, e))


def log_mission_saved(rev):
    """After a SUCCESSFUL save: the new revision and its digest. The body is already in the command record."""
    if LOG is None:
        return
    try:
        doc = mission_params()
        if doc.get("rev") == rev:
            LOG.event("mission_saved", rev=rev, sha256=_plan_digest(doc), n_wpts=len(doc.get("waypoints") or []),
                      n_lines=len(doc.get("lines") or []), n_surveys=len(doc.get("surveys") or []))
        else:                                 # another save landed between the two: say so rather than digest the wrong one
            LOG.event("mission_saved", rev=rev, sha256=None, note="a later save replaced it before it was read")
    except Exception:                         # noqa: BLE001
        pass


def log_session_context(args):
    """manifest, then port, vessel and the plan on disk - right after session_start, NOT quiet-gated. The port before
    the vessel: /api/logs labels a file from its first 16 KB, and a vessel profile runs to 12 KB."""
    if LOG is None or not LOG.enabled:
        return
    try:
        LOG.event("manifest", **_manifest(args))
    except Exception as e:                    # noqa: BLE001 - never a failed boot
        LOG.event("manifest", error="%s: %s" % (type(e).__name__, e))
    log_port_record("boot")
    log_vessel_record("boot")
    LOG.write_mission("boot")


# -- the environment's companions (A9): the buoys' own rows and the stations' positions ------------------------------ #
_WATER_POS = {"src": None, "map": {}}


def _water_station_pos():
    """id -> (name, lat, lon) from the CO-OPS station list ALREADY in memory - never a fetch or a file read here."""
    with _water_stations_lock:
        sts = _water_stations
    if not sts:
        return {}
    if _WATER_POS["src"] is not sts:
        _WATER_POS["map"] = {s["id"]: (s.get("name"), s.get("lat"), s.get("lng"))
                             for s in sts if isinstance(s, dict) and "id" in s}
        _WATER_POS["src"] = sts
    return _WATER_POS["map"]


def _env_extra(blocks):
    """Beside an `env` record: each buoy's own row, and where the water and current stations ARE (the blocks name them
    by id and distance only, so a replay could not put them on its chart)."""
    w = blocks.get("water") or {}
    ids = [s.get("id") for s in (w.get("stations") or []) if isinstance(s, dict)] or (
        [w["station"]] if w.get("station") else [])
    pos = _water_station_pos()
    water = [{"id": i, "name": pos[i][0], "lat": pos[i][1], "lon": pos[i][2]} for i in ids if i in pos]
    c = blocks.get("current") or {}
    cids = [r[0] for r in (c.get("stations") or []) if isinstance(r, (list, tuple)) and r]
    tabs = {}
    src = getattr(CURRENTS, "_sources", None)
    if src is not None and cids:
        for tab in src.tables() or ():
            tabs[tab.id] = tab
    current = [{"id": i, "name": tabs[i].name, "lat": tabs[i].lat, "lon": tabs[i].lon, "bin": tabs[i].bin}
               for i in cids if i in tabs]
    return {"buoys": ENV.buoys(), "stations": {"water": water, "current": current}}


# -- TARGETS (A10): the generic, sensor-agnostic target stream -------------------------------------------------------- #
# ⚠ ONE STREAM FOR EVERY SENSOR, WRITTEN BY THE CONSOLE (2026-11-05). The only target record was `ais`, written by the
# /api/ais handler: only while a page polled, with no center, cut to the 80 freshest by AGE (the moored ships nearest
# her were the ones dropped), nothing on the service-offline branch, and a passage-point poll could be logged as the
# boat's traffic. Now a TargetRecorder asks every registered sensor round the BOAT's own fix every TARGETS_LOG_S and
# writes `targets` (membership, health and the rows that changed) and `track_info` (the static facts, on change). A new
# sensor - radar ARPA, a camera, sonar contacts, manual marks - is ONE register_target_sensor call: no recorder or
# playback change. A sensor fn(fix) answers {ok, note, center, area, health, tracks: [{id, obs_t, lat, lon, sog, cog,
# hdg, nav, name, cls, feed, len_m, beam_m, dim, info}]}; `hdg` null means NOT REPORTED and is never written as 0.
TARGETS_LOG_S = 10.0             # how often every sensor is asked
TARGETS_HEARTBEAT_S = 60.0       # a sensor holding nothing, unchanged, still writes this often
TRACK_HEARTBEAT_S = 60.0         # a row is re-written when its report's obs_t moved this far past the last one logged
TARGETS_KEYFRAME_S = 600.0       # every id gets a row this often (and on the first record after start and every wake)
_TARGET_SENSORS = collections.OrderedDict()


def register_target_sensor(name, fn):
    """Add a target source to the session record: fn(fix) -> the answer above. fix = {lat, lon} of the boat, or None."""
    _TARGET_SENSORS[str(name)] = fn


def ais_traffic(lat, lon, held=(), floor_km=0.0):
    """⚠ THE ONE ANSWER TO "WHAT TRAFFIC IS ROUND (lat, lon)": the /api/ais handler serves it and the session record
    logs it, so the two cannot disagree - the radius, the lake, and the test contacts with the service up or DOWN.

    The console queries the AIS service so the browser never touches the feeds or any API key. It picks the AREA here:
    on a Great Lake the WHOLE lake (enclosed water); at sea the COLLECT box round the boat, filtered to the display
    radius. `held` - the contacts the card is holding (2026-10-10) - come back in `beyond` when collected past the range,
    apart from `vessels`, so the card can delete her; nothing else reads `beyond`."""
    held = set(str(x) for x in (held or ()))
    # THE PASSAGE'S RANGE (Andy, 2026-10-16: "widen the AIS range to 15 nm during a passage"). Offshore on his night
    # passage the card's 5 nm showed nothing for 64% of the night - the nearest ship 10-40 km off - so while the page
    # sails a passage it asks for at least `floor_km`. The operator's setting (AIS_SHOW_RADIUS_KM) is NOT touched: a
    # wider one stands, and it is back in force on the first poll that does not ask. Clamped to what is collected, as
    # the setting is. The area reports both (`show_km` in force, `set_km` the setting) so the card can say why.
    show_km = (max(AIS_SHOW_RADIUS_KM, min(AIS_COLLECT_RADIUS_KM, floor_km)) if floor_km > 0
               else AIS_SHOW_RADIUS_KM)
    lake = _lake_of(lat, lon)
    bbox = _ais_query_bbox(lat, lon)              # the whole lake, or the COLLECT box (_ais_follow asks the same)
    if lake:                                     # whole enclosed lake
        area = {"mode": "lake", "name": "Lake " + lake.capitalize()}
    else:                                         # open water: the COLLECT box
        # NO display string here. The lake branch's "name" is a real place name the
        # client cannot derive; this one used to be "%g km", which put the CLIENT's
        # choice of unit in the server and made one field mean two different things.
        # The client formats its own label from show_km (it reads in nautical miles).
        area = {"mode": "sea", "show_km": show_km, "set_km": AIS_SHOW_RADIUS_KM,
                "collect_km": AIS_COLLECT_RADIUS_KM}
    url = "%s/vessels?bbox=%.4f,%.4f,%.4f,%.4f&max=2000" % (
        AIS_BASE.rstrip("/"), bbox[0], bbox[1], bbox[2], bbox[3])
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "asv-console/ais-proxy"})
        # plain HTTP to 127.0.0.1 by default, where a context does nothing (it costs ~0.7 ms an opener); it is the
        # shared one for an --ais that names an https:// service, polled as often as the page polls
        with urllib.request.urlopen(req, timeout=6, context=_enc_ssl()) as r:
            data = json.loads(r.read().decode("utf-8", "replace"))
        # FILTER TO THE OPERATOR'S RADIUS - at sea only. A true great-circle range
        # from the boat, not the collect BOX, so "50 km" means a 50 km circle and the
        # corners of the box are not quietly included. Filtering here rather than in
        # the browser keeps ONE decision about what is displayed, so the chart overlay,
        # the table and the count cannot disagree with each other.
        # On a lake there is no filter: the area IS the lake and every contact stands.
        vs = data.get("vessels") or []
        area["collected"] = len(vs)
        if area.get("mode") == "sea" and show_km > 0:
            kept = []
            beyond = []                       # the held contacts collected beyond the range (above)
            nearest = None
            for v in vs:
                try:
                    d_km = _haversine_km(lat, lon, float(v["lat"]), float(v["lon"]))
                except (KeyError, TypeError, ValueError):
                    continue                  # no usable position: not placeable, not shown
                # The nearest of everything COLLECTED, not of what survives the filter.
                # It is what makes an empty card actionable: "none within 27 nm" reads
                # like a dead feed, while "nearest 44 nm" says widen the range. Measured
                # at Lewes, where aisstream has no receiver inside 44 nm - the feed was
                # healthy and the card still looked broken.
                if nearest is None or d_km < nearest:
                    nearest = d_km
                if d_km <= show_km:
                    v["range_m"] = round(d_km * 1000.0)
                    kept.append(v)
                elif str(v.get("mmsi")) in held:
                    v["range_m"] = round(d_km * 1000.0)
                    beyond.append(v)
            vs = kept
            data["vessels"] = vs
            data["count"] = len(vs)
            data["beyond"] = beyond
            if nearest is not None:
                area["nearest_km"] = round(nearest, 1)
        tests = _ais_test_snapshot(lat, lon)
        if tests:                                 # the rehearsal's moored hulls, beside the real traffic
            vs = list(vs) + tests
            data["vessels"] = vs
            data["count"] = len(vs)
        area["shown"] = len(vs)
        data["area"] = area
        return data
    except Exception as e:
        # THE TEST CONTACTS STAND WITHOUT THE SERVICE: a rehearsal must not need the live feed, and an
        # {ok:false} here would read as a dead poll to the page, emptying the guard's model of them.
        tests = _ais_test_snapshot(lat, lon)
        if tests:
            area["collected"] = area["shown"] = len(tests)
            return {"ok": True, "vessels": tests, "count": len(tests), "area": area,
                    "sources": {}, "note": "AIS service offline - test contacts only"}
        return {"ok": False, "vessels": [], "count": 0, "area": area,
                "note": "AIS service unreachable at %s (%s)" % (_url_no_userinfo(AIS_BASE), type(e).__name__)}


# ⚠ THE `info` BAG IS EVERY PARTICULAR THE SERVICE SERVES, BY EXCLUSION - not a list of its own here. The service's
# serializer (ais_service Registry.snapshot, STATIC_KEYS) is already the whitelist, and a second list of the same
# particulars in this file is one more place a new field goes to die. What is left out: the track's own fields, and
# what moves on every report (`age`, `range_m`, `pos_gap`) - in the bag, those would re-write track_info every 10 s.
AIS_NOT_INFO = ("mmsi", "lat", "lon", "sog", "cog", "heading", "nav", "name", "cat", "src", "length", "beam", "dim",
                "obs_t", "age", "range_m", "pos_gap")


def _ais_track(v, now):
    """One AIS contact as a track. obs_t is when the SERVICE heard her (its obs_t; else now - age, a test contact now)."""
    obs = v.get("obs_t")
    if isinstance(obs, bool) or not isinstance(obs, (int, float)):
        age = v.get("age")
        obs = now - float(age) if isinstance(age, (int, float)) and not isinstance(age, bool) else now
    test = v.get("src") == "test" or v.get("cat") == "test"
    return {"id": str(v.get("mmsi")), "obs_t": obs, "lat": v.get("lat"), "lon": v.get("lon"),
            "sog": v.get("sog"), "cog": v.get("cog"), "hdg": v.get("heading"), "nav": v.get("nav"),
            "name": v.get("name"), "cls": "test" if test else v.get("cat"), "feed": v.get("src"),
            "len_m": v.get("length"), "beam_m": v.get("beam"), "dim": v.get("dim"),
            "info": {k: val for k, val in v.items() if k not in AIS_NOT_INFO and val is not None}}


def _ais_health(sources):
    """The service's `sources`, WHITELISTED: per feed, its state, stalled, quiet_s and report count - no notes (they can
    carry an address), no URLs, no keys."""
    out = {}
    for name, s in (sources or {}).items() if isinstance(sources, dict) else ():
        if isinstance(s, dict):
            out[str(name)[:40]] = {"state": s.get("state"), "stalled": bool(s.get("stalled")),
                                   "quiet_s": _rec_num(s.get("quiet_s"), 0), "n": s.get("reports")}
    return out


# ⚠ THE RECORD ASKS WITH THE PAGE'S RANGE (review 2026-11-05). On a passage the page polls with floor_km (15 nm) and
# its card and the guard's keep-outs hold ships 10-28 km off; a recorder asking with no floor wrote 5 nm of them, and
# the replay drew an empty sea under rings with no contact. The last floor a poll asked for, while it is fresh: a
# page that stopped polling (closed, asleep) stops widening the record after AIS_FLOOR_TTL_S.
# ⚠ A POLL THAT ASKS NO FLOOR SAYS NOTHING ABOUT IT (2026-11-11). The handler wrote [0, now] for every poll, so the
# last poller won: a second chart tab, the passage page's own reads along its route (readPassageAis asks none), or a
# stale tab left on the port canceled the passage page's ask until its next poll - and a stray tab polling every 5 s
# kept the record at 5 nm for a whole run (tests/mission_record.py 11b, red from the evening of 2026-11-10). Only an ask
# is written now; a passage that ends stops asking, so the record is back at the setting within AIS_FLOOR_TTL_S.
AIS_FLOOR_TTL_S = 30.0
_AIS_FLOOR_ASKED = [0.0, None]            # [floor_km, time.monotonic() of the poll]


def _ais_floor_in_force(now=None):
    km, at = _AIS_FLOOR_ASKED[0], _AIS_FLOOR_ASKED[1]
    if at is None or km <= 0:
        return 0.0
    return km if ((time.monotonic() if now is None else now) - at) <= AIS_FLOOR_TTL_S else 0.0


def _ais_targets(fix):
    if not fix:
        return {"ok": False, "note": "no position for the AIS area", "center": None, "area": None, "health": {},
                "tracks": []}
    data = ais_traffic(fix["lat"], fix["lon"], floor_km=_ais_floor_in_force())
    now = time.time()
    return {"ok": bool(data.get("ok")), "note": str(data.get("note") or ""), "center": dict(fix),
            "area": data.get("area"), "health": _ais_health(data.get("sources")),
            "tracks": [_ais_track(v, now) for v in (data.get("vessels") or []) if isinstance(v, dict)]}


def _roc_targets(fix):
    """The ROC set (shore stations, the Mothership) as tracks - and NOT their GPS host or port."""
    snap = ROC.snapshot()
    now = time.time()
    tracks = []
    for r in snap.get("rocs") or []:
        if r.get("lat") is None or r.get("lon") is None:
            continue
        age = r.get("age_s")
        tracks.append({"id": r.get("id"), "obs_t": (now - float(age)) if isinstance(age, (int, float)) else None,
                       "lat": r.get("lat"), "lon": r.get("lon"), "sog": r.get("sog"), "cog": r.get("cog"),
                       "hdg": r.get("heading"), "nav": None, "name": r.get("name"),
                       "cls": "roc:%s" % (r.get("kind") or "?"), "feed": r.get("source"),
                       "len_m": None, "beam_m": None, "dim": None,
                       "info": {"status": r.get("status"), "arrival": r.get("arrival"),
                                "arrival_bearing": r.get("arrival_bearing"), "link": r.get("link"),
                                "moving": r.get("moving"), "speed_kn": r.get("speed_kn"), "offset": r.get("offset"),
                                "home": r.get("id") == snap.get("home_id")}})
    return {"ok": True, "note": "", "center": dict(fix) if fix else None, "area": None,
            "health": {"home_id": snap.get("home_id")}, "tracks": tracks}


def _boat_fix():
    st = ENGINE.status or {}
    lat, lon = _rec_num(st.get("lat_deg"), 6), _rec_num(st.get("lon_deg"), 6)
    return {"lat": lat, "lon": lon} if lat is not None and lon is not None else None


class TargetRecorder:
    """Asks every registered sensor every TARGETS_LOG_S, round the boat's own fix, and writes `targets` and `track_info`.
    A daemon thread, started in main() only when the recording is on; ROUTINE records, so nothing while quiet - and the
    first record after a wake is a keyframe with every track_info again, so a reader may start there."""
    KIN = ("lat", "lon", "sog", "cog", "hdg", "nav")
    STATIC = ("name", "cls", "feed", "len_m", "beam_m", "dim", "info")

    def __init__(self, log, fix=None, sensors=None, clock=None):
        self.log = log
        self.fix = fix or _boat_fix
        self.sensors = _TARGET_SENSORS if sensors is None else sensors
        self.clock = clock or time.time
        self._st = {}
        self._wakes = None
        self._stop = threading.Event()

    def start(self):
        threading.Thread(target=self._loop, daemon=True, name="target-recorder").start()
        return self

    def stop(self):
        self._stop.set()

    def _loop(self):
        while not self._stop.wait(TARGETS_LOG_S):
            try:
                self.tick()
            except Exception:                 # noqa: BLE001 - the recorder never stops for a bad answer
                pass

    def tick(self):
        """One pass over every sensor. False when nothing was asked (no recording, or quiet)."""
        log = self.log
        if log is None or not log.enabled or log.quiet:
            return False
        restart = log.wakes != self._wakes
        self._wakes = log.wakes
        now = self.clock()
        try:
            fix = self.fix()
        except Exception:                     # noqa: BLE001
            fix = None
        for name, fn in list(self.sensors.items()):
            try:
                res = fn(fix)
                if not isinstance(res, dict):
                    raise TypeError("the sensor answered %s, not a dict" % type(res).__name__)
            except Exception as e:            # noqa: BLE001 - said in the record, on change
                res = {"ok": False, "note": "%s: %s" % (type(e).__name__, e), "tracks": []}
            self._record(name, res, now, restart)
        return True

    @staticmethod
    def _norm(t):
        if not isinstance(t, dict) or t.get("id") in (None, ""):
            return None
        lat, lon = _rec_num(t.get("lat"), 6), _rec_num(t.get("lon"), 6)
        if lat is None or lon is None:
            return None
        nav = t.get("nav")
        if isinstance(nav, float) and nav.is_integer():
            nav = int(nav)
        if isinstance(nav, bool) or not (nav is None or isinstance(nav, (int, str))):
            nav = None
        dim = t.get("dim") if isinstance(t.get("dim"), dict) else None
        if dim:
            dim = {k: _rec_num(dim.get(k), 1) for k in ("a", "b", "c", "d") if dim.get(k) is not None} or None

        def s(k, n=64):
            return str(t[k])[:n] if t.get(k) is not None else None
        return {"id": str(t["id"])[:64], "obs_t": _rec_num(t.get("obs_t"), 1), "lat": lat, "lon": lon,
                "sog": _rec_num(t.get("sog"), 2), "cog": _rec_num(t.get("cog"), 1), "hdg": _rec_num(t.get("hdg"), 1),
                "nav": nav, "name": s("name"), "cls": s("cls"), "feed": s("feed"),
                "len_m": _rec_num(t.get("len_m"), 1), "beam_m": _rec_num(t.get("beam_m"), 1), "dim": dim,
                "info": finite_only(t["info"]) if isinstance(t.get("info"), dict) else {}}

    def _record(self, name, res, now, restart):
        s = self._st.get(name)
        if s is None or restart:
            s = self._st[name] = {"ids": [], "rows": {}, "info": {}, "ok": None, "note": None,
                                  "write_t": float("-inf"), "key_t": float("-inf"), "key_due": True, "info_due": True}
        ok, note = bool(res.get("ok")), str(res.get("note") or "")[:300]
        center = res.get("center") if isinstance(res.get("center"), dict) else None
        by = {}
        for t in res.get("tracks") or []:
            n = self._norm(t)
            if n is not None:
                by[n["id"]] = n
        c_lat = _rec_num((center or {}).get("lat"), 7)
        c_lon = _rec_num((center or {}).get("lon"), 7)

        def rng(n):
            return (_haversine_km(c_lat, c_lon, n["lat"], n["lon"]) if c_lat is not None and c_lon is not None else 0.0)
        tracks = sorted(by.values(), key=lambda n: (rng(n), n["id"]))   # ids sorted by RANGE - and NO cap
        ids = [n["id"] for n in tracks]
        gone = [i for i in s["ids"] if i not in by]
        status_changed = (ok, note) != (s["ok"], s["note"])
        if not (ids or s["ids"] or status_changed or s["key_due"] or now - s["write_t"] >= TARGETS_HEARTBEAT_S):
            return
        keyframe = s["key_due"] or now - s["key_t"] >= TARGETS_KEYFRAME_S
        rows, infos = [], []
        for n in tracks:
            last = s["rows"].get(n["id"])
            moved = last is None or any(last[k] != n[k] for k in self.KIN)
            beat = (last is not None and n["obs_t"] is not None and last["obs_t"] is not None
                    and n["obs_t"] - last["obs_t"] >= TRACK_HEARTBEAT_S)
            if keyframe or moved or beat:
                row = {"id": n["id"], "obs_t": n["obs_t"]}
                row.update((k, n[k]) for k in self.KIN)
                rows.append(row)
                s["rows"][n["id"]] = row
            info = {"sensor": name, "id": n["id"]}
            info.update((k, n[k]) for k in self.STATIC)
            if s["info_due"] or s["info"].get(n["id"]) != info:
                infos.append(info)
                s["info"][n["id"]] = info
        for i in gone:                        # gone is gone: her return is a first sight, with her particulars again
            s["rows"].pop(i, None)
            s["info"].pop(i, None)
        for info in infos:
            self.log.routine("track_info", info)
        self.log.routine("targets", finite_only({
            "sensor": name, "ok": ok, "note": note, "center": center, "area": res.get("area"),
            "health": res.get("health") or {}, "ids": ids, "rows": rows, "gone": gone, "keyframe": bool(keyframe)}))
        s.update(ids=ids, ok=ok, note=note, write_t=now, key_due=False, info_due=False)
        if keyframe:
            s["key_t"] = now


register_target_sensor("ais", _ais_targets)
register_target_sensor("roc", _roc_targets)


def main():
    global AIS_BASE, AIS_COLLECT_RADIUS_KM, AIS_SHOW_RADIUS_KM
    global AIS_SOURCE_ARG, AIS_NMEA_SPECS, AIS_OPENCPN
    global PORTS_PATH, ENC_SOURCE, NOTICES
    ap = argparse.ArgumentParser(description="ASV Simulator Console (Phase 0, sim-first).")
    ap.add_argument("--host", default="127.0.0.1", help="bind address for the web UI")
    ap.add_argument("--port", type=int, default=DEFAULT_WEB_PORT, help="web UI port")
    ap.add_argument("--browser", choices=["edge", "chrome", "default", "none"],
                    default="edge", help="which browser to open")
    ap.add_argument("--ais-radius-km", type=float, default=AIS_SHOW_RADIUS_KM,
                    help="AIS range at sea, km (default %g - %g nm on the card, which reads nm) - the "
                         "starting value of the range control on the AIS card, changeable live from there. "
                         "Ignored on a Great Lake, where the whole lake is shown."
                         % (AIS_SHOW_RADIUS_KM, AIS_SHOW_RADIUS_KM * 1000 / 1852))
    ap.add_argument("--ais-collect-km", type=float, default=AIS_COLLECT_RADIUS_KM,
                    help="AIS COLLECT radius at sea, km (default %d) - what the service "
                         "SUBSCRIBES to, and the most the display control can be widened to. "
                         "Raise it where the feed is sparse and the traffic sits far off - "
                         "e.g. the Delaware Bay mouth, whose traffic is 60-120 km up-river. "
                         "Costs a wider subscription, so it is set at boot, not live."
                         % AIS_COLLECT_RADIUS_KM)
    ap.add_argument("--single-window", action="store_true",
                    help="open only the main window (skip the separate controls window)")
    ap.add_argument("--sim", action="store_true", help="auto-connect the simulator at start")
    ap.add_argument("--vcu", default=None, help="auto-connect to this VCU host (serial-over-IP)")
    ap.add_argument("--transport", choices=["tcp", "serial"], default="tcp",
                    help="VCU link transport (serial-over-IP default)")
    ap.add_argument("--vcu-port", type=int, default=DEFAULT_VCU_PORT)
    ap.add_argument("--vessel", default=DEFAULT_VESSEL_ID,
                    help="vessel profile id from vessels/<id>.json (default: %s)" % DEFAULT_VESSEL_ID)
    ap.add_argument("--ais", default=AIS_BASE, metavar="URL",
                    help="AIS provider service base URL (ais_service.py; default %(default)s)")
    ap.add_argument("--no-ais-service", action="store_true",
                    help="don't auto-start the bundled ais_service.py (use an external one)")
    ap.add_argument("--ais-source", default=AIS_SOURCE_ARG, metavar="LIST",
                    help="sources for the bundled AIS service (its --source): auto, or a "
                         "comma list of aisstream,digitraffic,aishub,nmea,opencpn - every "
                         "enabled source merges into the one displayed picture")
    ap.add_argument("--ais-nmea", action="append", default=None, metavar="PROTO[:HOST]:PORT",
                    help="local NMEA AIVDM endpoint for --ais-source ...,nmea; repeatable "
                         "(udp:10110 binds for AIS-catcher / rtl-ais, tcp:host:port connects)")
    ap.add_argument("--ais-opencpn", default="", metavar="[HOST:]PORT",
                    help="OpenCPN TCP NMEA server to read with --ais-source ...,opencpn "
                         "(default 127.0.0.1:10110 if the source is named without this)")
    ap.add_argument("--ports-config", default="", metavar="PATH",
                    help="operating-port registry to use instead of ports.json. EVERY "
                         "SUITE THAT TOUCHES PORTS MUST PASS THIS: switching or adding a "
                         "port SAVES, and a test run against the app directory would "
                         "rewrite the operator's own bases (the roc_config lesson - a "
                         "suite once wrote 198 records into the real ROC registry)")
    ap.add_argument("--base", default="", metavar="PORT_ID",
                    help="operating port to start at (an id from ports.json, e.g. "
                         "new_castle_nh or lewes_de). Named --base, not --port, because "
                         "--port is already the HTTP port. Omitted = whatever ports.json "
                         "has as active")
    ap.add_argument("--currents-ofs", default=None, metavar="MODEL",
                    help="NOAA Operational Forecast System for the surface current where the "
                         "active port names none in ports.json (default: none - the NOAA "
                         "station predictions and PacIOOS alone). One model only: the console asks "
                         "for the current at the VESSEL'S position, not along a line that "
                         "might cross a model boundary. cbofs/ngofs2/sfbofs/... for a hull "
                         "working elsewhere")
    ap.add_argument("--no-stream-predictions", action="store_true",
                    help="the surface current from the OFS alone: no NOAA tidal current predictions and no PacIOOS "
                         "model window (stream_fusion.py). A deterministic or offline rehearsal; every test harness's "
                         "console passes it (tests/lib/console_state.py)")
    ap.add_argument("--fetch-charts", metavar='"LAT,LON,RADIUS_KM"',
                    help="prefetch chart tiles around a position into charts/ and exit")
    ap.add_argument("--zooms", default="8-16", help="zoom range for --fetch-charts (default 8-16)")
    ap.add_argument("--no-log", action="store_true",
                    help="disable the session recorder (logs/*.jsonl for future playback)")
    ap.add_argument("--log-quiet-s", type=float, default=LOG_QUIET_AFTER_S, metavar="S",
                    help="in the sim, the recording goes quiet once the boat has been home and idle this "
                         "long (default %d s) and resumes when a mission is planned or the boat is commanded; "
                         "a harness shortens it" % int(LOG_QUIET_AFTER_S))
    ap.add_argument("--no-log-compress", action="store_true",
                    help="leave session recordings older than %d days as they are. By default they are gzipped in "
                         "place - the same record, listed and played back under the same name, readable with any gzip "
                         "tool - and the original goes only once the copy has been read back and compared"
                         % STORAGE_OLD_DAYS)
    ap.add_argument("--no-tide-window", action="store_true",
                    help="do not offer the Tide pill (the top bar's one-click window on the "
                         "NOAA CO-OPS page for the water-level station nearest the vessel)")
    ap.add_argument("--no-weather-window", action="store_true",
                    help="do not offer the Weather pill (the top bar's one-click window on "
                         "the NOAA NDBC page for the weather buoy nearest the vessel)")
    ap.add_argument("--roc-config", metavar="PATH",
                    help="ROC registry file to use instead of roc_config.json (a test "
                         "harness points this at a temp file so it cannot write to the "
                         "operator's own ROCs)")
    ap.add_argument("--state-dir", default="", metavar="DIR",
                    help="keep this console's own state - the plan (mission.json and its "
                         "backups), comms_config.json, ports.json, roc_config.json and the "
                         "session logs - in DIR instead of beside the program. EVERY TEST "
                         "HARNESS THAT STARTS A CONSOLE PASSES THIS (tests/lib/console_state.py). "
                         "--mission, --ports-config and --roc-config still name their own file")
    ap.add_argument("--mission", default="", metavar="PATH",
                    help="the plan file to read and write instead of mission.json - its backups "
                         "(.bak1..5) sit beside it. For running one plan without touching the "
                         "operator's: a second console on a copy, a fixture for a rehearsal. Wins "
                         "over --state-dir for the plan alone, as --ports-config and --roc-config "
                         "do for theirs")
    ap.add_argument("--enc-source", choices=("cells", "encdirect"), default=ENC_SOURCE,
                    help="where the chart is read from: 'cells' (the default since 2026-11-21: NOAA's "
                         "S-57 cells, kept in charts/s57, and NOAA's older vector service, ENCDirect, "
                         "only where they cannot be had) or 'encdirect' (that service alone, as before). "
                         "A test harness that seeds the chart cache passes 'encdirect', so its console "
                         "never reads or downloads the cells")
    ap.add_argument("--notices-source", default=notices.SOURCE_DEFAULT, metavar="URL",
                    help="where the Local Notice to Mariners is read for the Alert card: NAVCEN's MSI data folder "
                         "(the default), another folder of the same files (a test's file:// fixture), or 'off' - "
                         "nothing read, nothing listed. Every test harness's console passes 'off' "
                         "(tests/lib/console_state.py)")
    args = ap.parse_args()
    ENC_SOURCE = args.enc_source               # before any chart is read; a tile's child is told it (--enc-source)

    # FIRST, before anything reads or writes state: a harness's console must never open the
    # operator's plan, even to read it (review #16). The single-file flags below still win.
    if args.state_dir:
        use_state_dir(args.state_dir)
    if args.mission:
        use_mission_path(args.mission)
    NOTICES = notices.Notices(args.notices_source, NOTICES_PATH)   # after the state folder: its copy goes there

    # A harness that drives a real console MUST be able to keep its ROCs out of the
    # operator's registry. Without this every run of the HTTP-contract suite, which POSTs
    # every ROC op including `add` against a live console in the app directory, left one
    # more staged ROC behind in roc_config.json - 198 of them by the time the card was
    # reported as opening on stale data. Re-pointed here rather than at import so --help
    # and --fetch-charts still touch nothing.
    if args.roc_config:
        ROC.use_config(args.roc_config)

    # Load the requested vessel profile (default already applied at import). Fail
    # loudly on a bad id / malformed file rather than silently running the default.
    if args.vessel != DEFAULT_VESSEL_ID:
        try:
            apply_vessel(load_vessel(args.vessel))
        except (OSError, ValueError) as e:
            print("vessel '%s' could not be loaded: %s" % (args.vessel, e))
            raise SystemExit(2)
    # THE DEFAULT'S FILE DID NOT LOAD (boot_vessel, 2026-12-06): the console is on the hull --vessel named, and says so.
    # And never on a hull nobody asked for: if the arguments as argparse reads them come to the DEFAULT after all (an
    # abbreviated flag is one way), there is nothing to start on.
    if VESSEL_BOOT_FAULT:
        if args.vessel == DEFAULT_VESSEL_ID:
            print("ASV console cannot start: %s.\nFix that file, or start on a vessel whose file loads: --vessel ID."
                  % VESSEL_BOOT_FAULT, file=sys.stderr, flush=True)
            raise SystemExit(2)
        # (it said "not offered in the vessel list": the list validates each file, and one that passes its checks and
        # still cannot be applied is offered there - the review of the 2026-12-06 fixes)
        print("[vessel] NOTE: %s. Started on --vessel %s, as asked. Do not switch to the default until its file is "
              "fixed." % (VESSEL_BOOT_FAULT, args.vessel), flush=True)

    if args.fetch_charts:
        try:
            lat, lon, rad = (float(v) for v in args.fetch_charts.split(","))
            zmin, zmax = (int(v) for v in args.zooms.split("-"))
        except ValueError:
            print('usage: --fetch-charts "LAT,LON,RADIUS_KM" [--zooms 8-16]')
            return
        print("Prefetching NOAA ENC tiles: %.5f, %.5f  radius %.1f km  z%d-%d"
              % (lat, lon, rad, zmin, zmax))
        f, c, x = prefetch_charts(lat, lon, rad, zmin, zmax)
        print("done: %d fetched, %d cached, %d failed" % (f, c, x))
        return

    # Session recorder: capture every command/setting/action + telemetry trace
    # for a future playback mode. Created here (not at import) so --help /
    # --fetch-charts never spawn a log file. Best-effort; never fatal.
    global LOG, LOG_COMPRESS
    LOG_COMPRESS = not args.no_log_compress
    AIS_BASE = args.ais
    # The service's runtime shape must be FINAL before the child starts: the collect
    # radius scales the subscription bbox and the source flags are its command line.
    # (The radii used to be applied AFTER _start_ais_service, so a --ais-collect-km
    # wider than the default never widened the FIRST subscription - only the one
    # rebuilt after a vessel switch. Ordering defect, fixed 2026-08-05.)
    AIS_COLLECT_RADIUS_KM = max(5.0, min(500.0, float(args.ais_collect_km)))
    # The display radius can never exceed what is collected - see the endpoint.
    AIS_SHOW_RADIUS_KM = max(1.0, min(AIS_COLLECT_RADIUS_KM, float(args.ais_radius_km)))
    if args.ports_config:
        PORTS_PATH = os.path.abspath(args.ports_config)
        load_ports()
        apply_port()
    if args.base:
        base = args.base.strip()
        if any(q["id"] == base for q in PORTS.get("ports") or []):
            PORTS["active"] = base
            apply_port()
        else:
            have = ", ".join(q["id"] for q in PORTS.get("ports") or []) or "(none)"
            print("[ports] no such port '%s' - have: %s" % (base, have), file=sys.stderr)
    AIS_SOURCE_ARG = (args.ais_source or "auto").strip() or "auto"
    # The currents monitor is constructed at import (like ENV), so the model choice is
    # applied here rather than passed to a constructor that already ran.
    # THE CLI IS THE FALLBACK, THE PORT IS THE AUTHORITY. This assignment used to run
    # AFTER apply_port and silently overwrote the base's own model with the dbofs
    # default - so a console started at New Castle NH asked the Delaware model for a
    # Gulf of Maine position. Set the fallback first, then let the active port have the
    # last word. (Boot ORDER again, twice in one feature.)
    # ⚠ AND NO IMPLICIT dbofs (2026-10-09): the flag defaulted to the Delaware model, so a port that named none -
    # Portland, Honolulu, Vladivostok - asked dbofs for water it does not have. Unset now means no model.
    global CURRENTS_CLI_OFS
    CURRENTS_CLI_OFS = (args.currents_ofs or "").strip().lower()
    CURRENTS._ofs = CURRENTS_CLI_OFS
    if args.no_stream_predictions:                       # before any fix reaches the monitor: nothing is fetched
        CURRENTS.disable_sources()
    apply_port()
    AIS_NMEA_SPECS = list(args.ais_nmea or [])
    AIS_OPENCPN = (args.ais_opencpn or "").strip()
    # Naming an endpoint IS asking for its source - don't make the operator say it twice.
    if AIS_NMEA_SPECS and "nmea" not in AIS_SOURCE_ARG:
        AIS_SOURCE_ARG += ",nmea"
    if AIS_OPENCPN and "opencpn" not in AIS_SOURCE_ARG:
        AIS_SOURCE_ARG += ",opencpn"
    if not args.no_ais_service:
        _start_ais_service()                      # bundled AIS provider - no separate command
    # A selected ROC owns HOME, resolved by the Engine on every telemetry tick (see
    # Engine._run). In sim, steam every ACTIVE ship ROC on its own heading/speed so
    # Return-to-Home against a MOVING recovery point can be exercised with no hardware.
    # Nothing auto-seeds - the operator places ROCs by clicking the chart and confirms
    # them. On a real link, ROCs are added/fed from the card or the API.
    ENGINE.set_home_provider(ROC.home_intent, release=ROC.clear_home)
    if args.sim:
        ROC.start_sim()
        atexit.register(ROC.stop)
    # log_dir PASSED, not defaulted: the default was bound when the class was defined, before
    # --state-dir could move LOG_DIR (review #16).
    LOG = SessionLogger(enabled=not args.no_log, log_dir=LOG_DIR, quiet_after_s=args.log_quiet_s)
    swept = _sweep_leftovers()                    # what a killed process left behind (finding 28)
    if swept:
        print("[state] %d temp file(s) a killed process had left were removed" % len(swept), file=sys.stderr)
    STORAGE.start()                               # sizes of logs/ and charts/, and a warning when a drive runs low
    SUPERVISION.start()                           # says when the supervising tab stops reporting (review #14)
    STOFS.start()                                 # NOAA STOFS-3D's surge forecast, fetched for the domain she is in
    load_ask()                                    # the manuals' question box (the Ask card), its index read alongside
    if LOG.enabled:
        LOG.event("session_start", pid=os.getpid(), argv=_argv_redacted(sys.argv[1:]),
                  host=args.host, port=args.port)
        # THE MISSION RECORD (2026-11-05): what this session IS - manifest, port, vessel, the plan on disk - once,
        # here; and the hooks the logger reads its context through (it reads no module state of its own)
        LOG.env_extra = _env_extra
        LOG.mission_source = lambda: load_mission(refresh=False)     # a PURE read: see load_mission
        log_session_context(args)

    try:
        srv = Server((args.host, args.port), Handler)
    except OSError as e:
        # (the Server's note: another console is serving this port - say so instead of a traceback, or worse, a ghost)
        # ⚠ ... AND ONLY WHEN IT IS (the 2026-12-06 follow-ups). Every failure to listen was reported as the port in use:
        # `--host ::1`, or a name that does not resolve, is an address error (the Server is IPv4), and an address that
        # is not this machine's is refused by the system - "another console is serving it" sent the operator looking
        # for one. tests/http_contract.py 9b2.
        if isinstance(e, socket.gaierror):
            why = "host cannot be used"
            msg = ("--host %s cannot be listened on: it is not an IPv4 address, or a name that resolves to one (%s). The "
                   "console listens on IPv4 only - 127.0.0.1 by default, or an address of this machine." % (args.host, e))
        elif e.errno in (errno.EADDRINUSE, errno.EACCES, getattr(errno, "WSAEADDRINUSE", errno.EADDRINUSE),
                         getattr(errno, "WSAEACCES", errno.EACCES)):
            why = "port in use"
            msg = ("port %d on %s is in use - another console (or something else) is serving it. Close it, or start this "
                   "one with --port <another>." % (args.port, args.host))
        else:
            why = "cannot listen"
            msg = ("cannot listen on %s port %d: %s. --host must be an address of this machine - 127.0.0.1 by default."
                   % (args.host, args.port, e.strerror or e))
        print("ASV Console: " + msg, file=sys.stderr)
        if LOG.enabled:
            LOG.event("session_end", reason=why, error=str(e))
            LOG.close()
        _stop_ais_service()
        sys.exit(2)
    url = "http://%s:%d/" % ("localhost" if args.host in ("0.0.0.0", "127.0.0.1") else args.host, args.port)
    UI_REOPEN["url"] = url      # named even under --browser none, so the "cannot open one" line can print it

    if args.sim:
        ENGINE.connect("sim", "", DEFAULT_VCU_PORT, "tcp")
    elif args.vcu:
        ENGINE.connect(args.transport, args.vcu, args.vcu_port, args.transport)
    # the targets of every registered sensor, round the boat, written by the console - only while recording (A10)
    targets_rec = TargetRecorder(LOG).start() if LOG.enabled else None

    print("ASV Simulator Console serving at %s" % url)
    print("  Vessel: %s (%s)" % (VESSEL["name"], VESSEL["id"]))
    print("  RC transmitter is master - this console is additive shore-side C2.")
    if LOG.enabled:
        print("  Recording session to %s" % LOG.path)
    print("  Ask the manuals: %s" % (("answering from %s" % _rel_to_app(ASK["lib"].root)) + ask_model_words(ASK["lib"])
                                     if ASK["lib"] else "NOT AVAILABLE - %s" % ASK["why"]))
    print("  (Ctrl-C to stop)")

    # ⚠ SET BEFORE, AND OUTSIDE, THE BROWSER BLOCK. These say whether the station windows
    # are OFFERED at all, which is a question about the operator's flags and not about how
    # the console happened to be launched. Inside the block, `--browser none` (every
    # headless harness, and anyone opening the page by hand) would silently ignore
    # --no-tide-window, and a flag the server honors only sometimes is worse than none.
    STATION_WINDOWS_ON["tide"] = not args.no_tide_window
    STATION_WINDOWS_ON["weather"] = not args.no_weather_window

    # NAME THE STATION AND ITS BLEND, whenever it changes. Not gated on the window flags
    # and not on --browser: the water correction is applied to charted depths whether or
    # not anyone opens a page, so which gauge it came from is worth saying either way.
    # Daemon threads - they can never hold shutdown.
    for _kind in ("tide", "weather"):
        threading.Thread(target=watch_station_report, args=(_kind,), daemon=True).start()

    if args.browser != "none":
        b = None if args.browser == "default" else pick_browser(args.browser)
        opener = b or webbrowser
        # ⚠ THE ONE CALL THE SUPERVISION WATCH NEEDS, LEFT WHERE IT CAN REACH IT. Only this block knows whether a
        # browser was wanted (--browser none) and which one, and both are locals; reopen_chart_window must not
        # re-derive either. `new=1` for the same reason the launch below uses it: each window its own, never two
        # tabs of one (2026-10-17).
        UI_REOPEN["open"] = lambda: opener.open(url, new=1)
        try:
            opener.open(url)                                  # main window: chart + status + command bar
            if not args.single_window:
                # Second window: ONLY the control column + its pop-out panels, for a
                # multi-monitor setup (drag it to the other screen). The server opening
                # it sidesteps the browser pop-up blocker. Slight delay so it lands as a
                # separate window after the first is up.
                threading.Timer(1.0, lambda: opener.open(url + "?panel=controls", new=1)).start()
                # ⚠ THE THIRD AND FOURTH WINDOWS ARE NOT OPENED FROM HERE ANY MORE, AND
                # THE REASON IS THE WHOLE POINT OF THE CHANGE. Andy, 2026-09-02, having
                # seen the re-open leave a stale tab behind: *"switch to one tab that
                # re-points itself."*
                #
                # A tab this process opens cannot be re-pointed BY this process:
                # `webbrowser` hands a URL to the OS and gets no handle back. Only the
                # page can hold a window handle and navigate it in place, so the page owns
                # these two now - see `stationWindows` in static/asv.html. The cost is one
                # click each, because a pop-up needs a user gesture, and the console asks
                # for it with a pill on the top bar rather than opening tabs the operator
                # then has to close.
                #
                # The flags still mean what they meant; they reach the page through
                # STATION_WINDOWS_ON in /api/state, and are set OUTSIDE this block - see
                # just above the browser launch.
        except Exception:
            print("  Could not auto-open a browser; open the URL above manually.")

    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down...")
    finally:
        if targets_rec is not None:
            targets_rec.stop()
        # ⚠ THE RUN ENDS AS "session_end" BEFORE THE DISCONNECT: disconnect() pushes a frame with run "idle", and a
        # run ended by it would read as the boat having stopped, when it was the console that went
        if LOG is not None:
            LOG.end_runs("session_end")
        ENGINE.disconnect()
        srv.shutdown()
        if LOG is not None:
            # where the session ran, for the playback picker (places_label) - read from the tail, BEFORE session_end
            # so the last record is still that (_prev_tail)
            LOG.event("session_summary", places=LOG.places())
            LOG.event("session_end")
            LOG.close()


if __name__ == "__main__":
    # A CHART TILE BUILT FOR THE CONSOLE in a process of its own (_enc_tile_build_child) - nothing else starts.
    # (A worker flag added here goes in _BOOT_PROGRAM too: boot_vessel lets a chart worker run on a broken default.)
    if len(sys.argv) > 1 and sys.argv[1] == "--enc-tile-worker":
        sys.exit(_enc_tile_worker_main(sys.argv[2:]))
    if len(sys.argv) > 1 and sys.argv[1] == "--enc-grid-worker":       # a cached tile's grid (THE PASSAGE GRID)
        sys.exit(_enc_grid_worker_main(sys.argv[2:]))
    main()
