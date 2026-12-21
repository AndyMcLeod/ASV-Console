# ============================================================================
# ⚠⚠ ASV OWNS THIS FILE NOW (2026-09-21). DO NOT RE-VENDOR IT.
#
# Andy, 2026-08-31: "stop updating other projects. We concentrate only on ASV
# Console moving forward. There may be components of other projects that we
# pull over." The flow is ONE WAY: asv_core is a place to pull FROM, never a
# place this repo writes back to. The vendor header below is kept for
# PROVENANCE -- it records where this body came from -- and its instruction is
# now wrong for this repo, in the same dangerous way it was already wrong for
# static/js/keepouts.js, routing.js and core_turns.js:
#
#   ⚠ RUNNING `python tools/vendor.py` IN THE asv_core REPO WOULD OVERWRITE
#     THIS FILE. If a `--check` there reports this copy as DRIFTED, that is
#     correct and expected: it has drifted, on purpose, and here is the whole
#     of it.
#
#       1. `Registry._rank` (2026-09-21). `PRIORITY` is keyed by FEED, but
#          `src` carries the ENDPOINT's name so several receivers stay distinct
#          in `srcs` -- so a labeled receiver ("nmea-udp-10110") ranked 0 and
#          the boat's own AIS set lost the position to a shore relay 9 km away.
#          Fixed in asv_core at 2a0b53d and pulled across; tests/ais_sources.py.
#       2. The DATA clock, `last_report` (2026-09-21). `_ok` stamps `updated` on
#          every successful CONNECT, and a far end that accepts then hangs up
#          never reaches `_err`, so the AISHub poll deferred for ever to a
#          stream delivering nothing -- measured, 51 accepts, one report, zero
#          polls in 150 s. Fixed in asv_core at 2a0b53d and pulled across.
#       3. AND THE BIG ONE, WHICH IS THIS REPO'S OWN AND PREDATES BOTH: the
#          STATIC / VOYAGE particulars -- `STATIC_KEYS`,
#          `_static_from_aisstream`, the ITU-R M.1371 message-5 bit offsets, and
#          the serializer that stops a correctly decoded field dying in a
#          whitelist. 219 diff lines against the core, answering Andy's
#          2026-09-02 ask for vessel type, length, width and destination. A
#          `vendor.py` run would have deleted every line of it without a prompt.
#       4. `_say` and `--log-file` (2026-12-13): every line the service says
#          carries its time and is flushed, and a parent that starts it hands
#          its log's path, opened and closed for each line. tests/ais_sources.py.
#       5. The stall's reconnects back off (STALL_RETRY_MAX_S, stall_wait) and the
#          heartbeat box (--heartbeat, AisstreamSource._sort) (2026-12-21).
#          tests/ais_stall.py.
#
# ⚠⚠ AND THAT CHECK HAD BEEN LYING BY OMISSION UNTIL 2026-09-21. `vendor.py
# --check` prints the first differing line of a drifted copy; a Windows console
# is cp1252, these files are written in em dashes, and the print raised
# UnicodeEncodeError -- so the whole check died at the FIRST drifted copy whose
# sample line happened to contain one, and the run looked finished. It was
# hiding four drifts. Fixed in asv_core (2a0b53d); mentioned here because a
# green vendor check is the only thing standing between this file and being
# silently overwritten.
# ============================================================================
# ============================================================================
# VENDORED FROM asv_core -- DO NOT EDIT THIS COPY.
#
#   source : asv_core/ais_service.py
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
# THIS CONSUMER, SPECIFICALLY:
# THIS REPO WROTE ais_service.py AND THE CORE BODY IS ITS OWN, so nothing
# about the merge, the sources or the error frames changes here. One thing
# does, and it is a fix:
#
# THE AISHUB UNIT-FORMAT DETECTOR LET A SINGLE RECORD DECIDE FOR THE WHOLE
# RESPONSE. AISHub serves either decimal degrees or raw 1/600000-degree
# integers, so the format has to be settled once per response -- but it was
# settled with any(), asking whether ANY coordinate was off Earth as degrees.
# The 91/181 "not available" sentinel that every vessel without a GPS fix
# broadcasts is off Earth as degrees. One unfixed ship therefore flipped an
# ordinary human-format response into raw and divided every good position by
# 600000: measured, two vessels off Lewes came back at 0.00006 N 0.0001 W
# doing 0.5 kn, with no error raised anywhere. The sentinels are now excluded
# from the vote, and raw must win a majority of what is left.
#
# It is latent rather than live -- AishubSource does not start without a
# member username, and there is no membership yet -- but it was on the path
# the moment one existed, and it was about to be copied into a second repo.
# tests/ais_service.py in the core pins it, with every mixed-response case
# paired against a genuine raw response that must still be rescaled.
#
# This repo's own ais_sources.py and ais_error_frames.py now exercise THIS
# file, which is what proves the console really runs the core body.
#
# Edit the core file and re-run the sync. Everything below is verbatim.
# ============================================================================

#!/usr/bin/env python3
"""
AIS provider service — a standalone, stdlib-only aggregator of maritime AIS
(Automatic Identification System) vessel reports, queried by an ASV console over
HTTP. AIS is the system by which ships broadcast their identity, position,
course and speed over VHF (and onto the internet via shore/satellite receivers);
this service pulls that from open sources and hands the console a clean vessel list.

It is a SEPARATE process from the console (the console proxies it at /api/ais), so
the data feeds, any API key, and the network I/O stay out of the console and the
browser. Python 3 standard library only — no pip, no build step.

Sources (enable any combination with --source, comma-separated — every enabled
source merges into ONE vessel registry, so the console always reads a single
combined picture with per-vessel provenance):

  * digitraffic  Finland/Fintraffic open REST feed (meri.digitraffic.fi) — keyless,
                 real live vessels in Finnish/Baltic waters. CC BY 4.0.
  * aisstream    aisstream.io global real-time WebSocket feed — needs a FREE API key
                 (--aisstream-key or $AISSTREAM_KEY). Covers US waters (Erie, Lewes).
  * aishub       AISHub member pool (data.aishub.net) — HTTP poll, ≥65 s interval
                 (their hard limit is one request/minute). Needs a MEMBER username
                 (--aishub-user or $AISHUB_USER); membership is earned by
                 CONTRIBUTING a feed, so this stays skipped until one exists.
  * nmea         local AIS receiver(s) (RTL-SDR + AIS-catcher / rtl-ais) emitting
                 NMEA AIVDM — repeat --nmea udp:PORT / tcp:HOST:PORT to merge
                 several endpoints, each with its own health in `sources`.
  * opencpn      OpenCPN relaying its aggregated inputs as a TCP NMEA stream
                 (Options > Connections > add Network/TCP connection, Output
                 enabled, port 10110) — we connect and decode what it serves.

Run (zero-config): set an aisstream key up ONCE, then just start it:
  setx AISSTREAM_KEY YOUR_FREE_KEY      # one-time, machine-wide (or: echo KEY > ais_key.txt)
  python ais_service.py                 # --source auto: aisstream if a key exists, else digitraffic

Or pick sources explicitly (all of these merge):
  python ais_service.py --source aisstream,nmea --nmea udp:10110 --nmea udp:10111
  python ais_service.py --source aisstream,opencpn --opencpn-port 10110
  python ais_service.py --source aishub --aishub-user AH_USER --bbox -75.6,38.4,-74.6,39.2

Query (what the console does):
  GET /vessels?bbox=W,S,E,N[&max=N]   -> {"ok":true,"count":..,"vessels":[..],"sources":{..}}
  GET /health                          -> {"ok":true,"sources":{..},"count":..}

AIS is a public safety broadcast; this only *reads* open data. Not for navigation —
it is situational awareness, subject to feed coverage, latency and gaps.
"""

import argparse
import base64
import calendar
import gzip
import json
import math
import os
import socket
import ssl
import struct
import sys
import threading
import time
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DEFAULT_PORT = 8788
DEFAULT_TTL = 600.0            # drop a vessel UNDER WAY not heard from in this many seconds
# A MOORED OR ANCHORED VESSEL IS WHERE SHE WAS UNTIL SHE SAYS OTHERWISE (2026-09-27). KLEOS, moored on a
# survey line at New Castle, transmitted twelve minutes apart; the ten-minute TTL dropped her from the
# list between reports, the guard's keep-out model went empty of her, and the survey boat drove onto her
# position unwarned - her next report put her back in the model at 0.0 m and the helm rung fired. A
# vessel whose last report had no way on is kept for STATIONARY_TTL; one under way still ages out at
# `ttl`, because a dead-reckoned position an hour old is a guess and the model caps its own reckoning
# at a minute.
STATIONARY_KN = 0.5            # under this she is moored or anchored (the keep-out model's own AIS_MOVING_KN)
STATIONARY_TTL = 3600.0        # and she is kept for an hour
# NOT UNDER WAY, THOUGH SHE REPORTS A SPEED (2026-09-28): FRIGGA at 0.8 kn, twenty minutes between reports, at
# anchor - over STATIONARY_KN, so the ten-minute ttl would have dropped her between reports exactly as it dropped
# KLEOS. A vessel under STATIONARY_SURE_KN is kept the hour OUTRIGHT, and so is one whose navigational status says
# anchored / moored / aground. (The first draft kept her on her reporting INTERVAL - and the review pointed out that
# a vessel whose interval exceeds the ttl is purged before her second report can ever record one: FRIGGA's own
# case. The interval is still recorded, `pos_gap`, for the record.) The keep-out model's own rule agrees from the
# other side: a slow report older than three minutes is a vessel not under way, drawn where she reported herself.
STATIONARY_SURE_KN = 2.0
STATIONARY_GAP_S = 120.0       # recorded; not a condition any more
STATIONARY_NAV = (1, 5, 6)     # at anchor, moored, aground ...
STATIONARY_NAV_KN = 3.0        # ... believed only under this speed: "at anchor" left set at 6 kn is the commonest AIS error
UA = {"User-Agent": "ais-service/1.0 (+survey-asv console; open AIS aggregation)"}
# ⚠ CONNECTED, BUT NOT POPULATING (Andy, 2026-10-20: "generate an alert when the AIS card is not populating even though its
# connected to the given service. Force retry connection every minute if this condition persists."). A push feed can
# hold its connection open and deliver nothing - the subscription taken, no frame after it - and the card then reads
# "connected" over contacts that only age. Measured on the console's own subscription box (150 km round the port, +20%):
# New Castle about a report a second, never more than 3 s apart; Lewes the same; Cape Canaveral, the sparsest, 8 reports
# in 75 s with silences up to 30 s. A minute with no vessel at all is a feed that has stopped, not a quiet sea.
STALL_S = 60.0          # connected, and no vessel report for this long (the DATA clock): the feed is not populating
STALL_RETRY_S = 60.0    # ... so the connection is dropped and made again, the first time once this connection has had this long
STALL_PAUSE_S = 1.0     # the pause before that reconnect - not the error backoff: nothing failed, the link is just dry
# ⚠ AND THE WAIT DOUBLES (the corrective plan of 2026-12-21, item 3; Andy's decision: 60 s doubling to a 15 min cap, reset
# on the first vessel report). At a fixed minute one outage on 2026-12-20 made 454 reconnects, every one of them a new
# subscription asked of the far end, and the feed did not come back sooner for them. Each reconnect now waits twice the
# last (stall_wait): 60, 120, 240, 480 s, then 900 s for as long as it lasts. A vessel report starts it over at 60 s.
STALL_RETRY_MAX_S = 900.0
# THE HEARTBEAT (the same item). The subscription also covers a box of busy water near the operating area (--heartbeat),
# so a feed that has stopped can be told from a sea with nothing in it: a report from the heartbeat box is a vessel report
# on the data clock, so a live feed over an empty operating area is never `stalled`. A vessel heard ONLY in the heartbeat
# box is not traffic: she is counted and never put in the registry, so neither the card nor the guard ever holds her.


# --------------------------------------------------------------------------- #
#  AIS ship-type categorization (ITU-R M.1371 "type of ship and cargo")       #
# --------------------------------------------------------------------------- #
def ship_category(t):
    """Map a numeric AIS ship type to a short colorable category."""
    try:
        t = int(t)
    except (TypeError, ValueError):
        return "unknown"
    if t <= 0:
        return "unknown"
    if t == 30:
        return "fishing"
    if t in (31, 32, 52):
        return "tug"                       # towing / tug
    if t == 35:
        return "military"
    if t == 36:
        return "sailing"
    if t == 37:
        return "pleasure"
    if 40 <= t <= 49:
        return "hsc"                       # high-speed craft
    if t in (50, 51, 53, 55):
        return "special"                   # pilot / SAR / port tender / law
    if 60 <= t <= 69:
        return "passenger"
    if 70 <= t <= 79:
        return "cargo"
    if 80 <= t <= 89:
        return "tanker"
    return "other"


# --------------------------------------------------------------------------- #
#  Vessel registry (thread-safe, aged out)                                     #
# --------------------------------------------------------------------------- #
class Registry:
    def __init__(self, ttl=DEFAULT_TTL):
        self._lock = threading.Lock()
        self._v = {}                       # mmsi -> dict
        self.ttl = ttl

    # the fields that describe WHERE the vessel is (dropped together when a stale
    # polled report loses to a fresher one already held)
    POS_KEYS = ("lat", "lon", "sog", "cog", "heading", "nav")

    #: The STATIC / VOYAGE particulars, carried through to the console verbatim.
    #:
    #: These are the facts that do not change between position reports - the hull and the
    #: voyage - so they are merged stickily (a position report never clears them) and are
    #: what the operator's icon, hover card and any later target analysis are built from.
    #:
    #: `length` / `beam` / `dim` / `dest` / `draught` / `imo` / `callsign` / `eta` all come
    #: straight out of AIS messages 5, 19 and 24B and cost nothing extra to have.
    #: `gt` / `dwt` / `built` do NOT exist in AIS in any message - they are registry facts
    #: and can only arrive from a vessel-particulars lookup, so they are listed here and
    #: simply stay absent until one is configured.
    STATIC_KEYS = ("length", "beam", "dim", "dest", "draught", "imo", "callsign", "eta",
                   "gt", "dwt", "built", "flag", "extra_src")

    #: Which feed's POSITION wins when several carry the same ship. Higher is
    #: stronger; anything unlisted is 0. This is the only place "primary" is
    #: expressed — a source list says what RUNS, not what is believed.
    #:
    #: ⚠ A RECEIVER OF THE OPERATOR'S OWN RANKS WITH AISHUB, NOT UNDER IT (2026-12-13, the plan of 2026-12-12, step 0).
    #: AISHub membership is given for contributing a feed, so AISHub with a receiver is the normal AISHub setup - and
    #: the receiver's own fixes come back through AISHub a poll (AishubSource.POLL_S) or more late. Ranked under it, the
    #: receiver's seconds-old fix was discarded while AISHub went on listing her, and her keep-out lagged by that much
    #: travel. At equal rank the FRESHER position wins (the freshness test in update), so a late AISHub report can still
    #: never walk a live track backwards, and AISHub carries her wherever the receiver cannot hear her.
    PRIORITY = {"aishub": 30, "nmea": 30, "opencpn": 30, "aisstream": 10,
                "digitraffic": 10}

    #: How long the primary holds a vessel without reporting before a
    #: lower-priority feed may move it. A primary that stops must not freeze the
    #: picture — that would be worse than the coin-toss this replaces.
    PRIMARY_HOLD_S = 180.0
    #: ... and how long it holds one UNDER WAY (2026-12-13, step 0): the console's keep-out model carries a vessel under
    #: way from her last fix for at most a minute (AIS_DR_MAX_S in static/js/ais_keepout.js) and past that cannot place
    #: her, so a fresher position from any feed is taken once the held one is this old. Measured from the held report's
    #: OWN time where its feed gave one, so an unchanged re-poll of it never renews the hold.
    UNDER_WAY_HOLD_S = 60.0

    @classmethod
    def _rank(cls, src):
        """A report's POSITION rank.

        ⚠ PRIORITY IS KEYED BY FEED, AND `src` IS NOT A FEED NAME. It carries the
        ENDPOINT's own name, because several receivers have to stay distinct in
        `srcs` and in the health panel — AIS-catcher on one UDP port and rtl-ais on
        another are two boxes on deck, not one. So a labeled receiver reports as
        "nmea-udp-10110", `PRIORITY.get` answered 0 for it, and the boat's own
        receiver LOST to the shore relay it exists to beat: measured, an aisstream
        position 9 km away held the ship while the deck box was reporting.

        It is the same provenance/health split `health_name` records one class
        down. "nmea-udp-10110" is still the nmea receiver, so a name PRIORITY does
        not list falls back to the feed before its first '-'.
        """
        p = cls.PRIORITY
        if src in p:
            return p[src]
        return p.get((src or "").split("-", 1)[0], 0)

    def update(self, mmsi, src, pos_time=None, **fields):
        """Merge a report into the registry. Only overwrites keys that are present
        (so a static-data update keeps the last position and vice-versa).

        MULTI-SOURCE MERGE: every enabled source lands in this ONE registry, keyed
        by MMSI, so the console sees a single merged picture however many feeds run.
        `srcs` records every feed that has reported the vessel; `src` names the feed
        whose POSITION is the one on display. A source that knows when its report
        was actually made (a polled feed - aishub hands out minute-old snapshots)
        passes `pos_time`, and a position OLDER than the one already held is dropped
        rather than walking a fresh live track backwards; its static fields (name,
        type) still merge. Push/receiver feeds pass no pos_time and count as now.

        AN ACCEPTED POSITION REPORT SETS EVERY POSITION FIELD IT CARRIES, "not available" included (2026-12-13, step 0):
        `_num` reads AIS's speed 102.3, course 360 and heading 511 as None, and the merge kept the old value for a None -
        so a fresh fix carried an older speed, course or heading her own latest report disowns, and the guard's model
        pointed and swept her by them. A key the message does not carry at all (a Class B report's navigational
        status, on the receiver's decode) is left as it was."""
        if not mmsi:
            return
        mmsi = int(mmsi)
        now = time.time()
        with self._lock:
            v = self._v.get(mmsi)
            if v is None:
                v = {"mmsi": mmsi, "src": src}
                self._v[mmsi] = v
            v.setdefault("srcs", {})[src] = now
            if fields.get("lat") is not None and fields.get("lon") is not None:
                # A REPORT TIME AHEAD OF THE CLOCK IS NOW (2026-12-13, step 0): a feed whose clock runs fast would give a
                # negative age, and would hold off every fresher position from the others until the clock caught up.
                t = min(pos_time, now) if pos_time is not None else now
                # ⚠ PRIORITY BEFORE FRESHNESS. Two feeds carrying the same ship
                # used to contest on time alone, so the displayed position was
                # whichever wrote last — a coin-toss an operator cannot see and
                # cannot influence. The member feed is the operator's OWN
                # account and is primary: while it is holding a vessel, a
                # lower-priority feed contributes static data (name, type,
                # dimensions) and its provenance in `srcs`, but does not move
                # the ship.
                #
                # ...UNLESS THE PRIMARY HAS GONE QUIET. A primary that stops
                # must not freeze the picture: past PRIMARY_HOLD_S with no
                # report, the next feed takes the position over. Coverage is the
                # whole reason the others are still running.
                #
                # ⚠ THE HOLD IS MEASURED FROM THE HELD REPORT'S OWN TIME (2026-12-13, step 0), not from when it was
                # heard: an AISHub re-poll lists an unchanged report again every minute, and measured from its receipt
                # the hold never lapsed while AISHub listed her. A vessel under way is handed over sooner (see
                # UNDER_WAY_HOLD_S).
                held_by = v.get("src")
                held_age = now - (self._fix_t(v) or 0)
                hold_s = self.PRIMARY_HOLD_S if self._stopped(v) else self.UNDER_WAY_HOLD_S
                outranked = (self._rank(src) < self._rank(held_by)
                             and held_age < hold_s)
                if outranked or t < v.get("pos_time", -1e18) - 2.0:
                    # a lower-priority feed, or a stale position from a slower
                    # one: keep the position we have, take the static fields
                    fields = {k: val for k, val in fields.items()
                              if k not in self.POS_KEYS}
                else:
                    if v.get("pos_ts"):
                        v["pos_gap"] = now - v["pos_ts"]   # how long since her last position: her reporting interval
                    v["pos_time"] = t      # when the position was MADE: the report's own time, else when heard
                    v["pos_ts"] = now      # when WE heard it
                    v["src"] = src         # position provenance follows the winner
                    for k in self.POS_KEYS:
                        if k in fields:
                            v[k] = fields.pop(k)   # None included: "not available" clears the old value
            else:
                # NO WHOLE POSITION, NO POSITION FIELD (2026-12-13, step 0): a report whose latitude or longitude is
                # "not available" moved her latitude alone, or put a new speed on her old position with no new time -
                # and could leave a vessel with a position and no clock for its age. Only her particulars merge.
                fields = {k: val for k, val in fields.items() if k not in self.POS_KEYS}
            for k, val in fields.items():
                if val is not None:
                    v[k] = val
            v["last_ts"] = now

    @staticmethod
    def _fix_t(v):
        """When her position was made - the report's own time where its feed gave one (never ahead of the clock), else
        when it was heard - or None for a vessel never fixed. The ONE clock the snapshot's age, the purge and the
        primary hold are all read from (2026-12-13, step 0)."""
        t = v.get("pos_time")
        return v.get("pos_ts") if t is None else t

    def _ttl_for(self, v):
        """How long a vessel is kept without a report: STATIONARY_TTL with no way on - no speed to speak of, a
        navigational status of anchored / moored / aground, or reports minutes apart at a low speed - else the
        registry's ttl."""
        return STATIONARY_TTL if self._stopped(v) else self.ttl

    @staticmethod
    def _stopped(v):
        """No way on, by this service's one rule: under STATIONARY_SURE_KN, or a believed status of anchored / moored /
        aground. Everything else - a speed of 2 kn or more, or none reported - is a vessel under way."""
        sog = v.get("sog")
        try:
            sog = float(sog) if sog is not None else None
        except (TypeError, ValueError):
            sog = None
        stopped = sog is not None and sog < STATIONARY_SURE_KN     # under 2 kn: not under way (STATIONARY_KN within it)
        try:
            if (v.get("nav") is not None and int(v.get("nav")) in STATIONARY_NAV
                    and (sog is None or sog < STATIONARY_NAV_KN)):
                stopped = True
        except (TypeError, ValueError):
            pass
        return stopped

    def snapshot(self, bbox=None, limit=0):
        """Current vessels with a valid recent position, optionally within bbox
        (W,S,E,N). Returns a list of plain dicts with an `age` (s since position)."""
        now = time.time()
        out = []
        with self._lock:
            # ⚠ PURGED ON HER POSITION'S AGE, NOT ON THE LAST MESSAGE (2026-12-13, step 0). `last_ts` is renewed by ANY
            # message, and a Class A vessel sends static data every six minutes - inside the ten-minute ttl - so one
            # whose position reports had stopped was never purged while her static messages came: kept in the snapshot
            # and the guard's model, under way, at an age that grew without limit. A vessel with a position goes on the
            # clock her age is read from (_fix_t); `last_ts` only for one never fixed, which the snapshot omits anyway.
            dead = [m for m, v in self._v.items()
                    if now - (self._fix_t(v) if self._fix_t(v) is not None else v.get("last_ts", 0)) > self._ttl_for(v)]
            for m in dead:
                del self._v[m]
            for v in self._v.values():
                lat, lon = v.get("lat"), v.get("lon")
                if lat is None or lon is None:
                    continue
                if bbox and not (bbox[0] <= lon <= bbox[2] and bbox[1] <= lat <= bbox[3]):
                    continue
                rec = {
                    "mmsi": v["mmsi"], "lat": round(lat, 6), "lon": round(lon, 6),
                    "sog": v.get("sog"), "cog": v.get("cog"), "heading": v.get("heading"),
                    "name": v.get("name"), "type": v.get("type"),
                    "cat": ship_category(v.get("type")), "nav": v.get("nav"),
                    # since her POSITION was made (_fix_t): a static message moves neither this nor obs_t (step 0)
                    "age": round(now - self._fix_t(v), 0),
                    "src": v.get("src"),
                    "srcs": sorted(v.get("srcs", {})),
                    # WHEN THE POSITION WAS MADE, as an epoch (the console's session record, 2026-11-05): `age`
                    # is rounded to the second and relative to this call, so a recorder could not tell a fresh
                    # report from the last one again - nor place it in time on replay. The report's own time where
                    # its feed gave one (AISHub's TIME), else when it was heard (2026-12-13, step 0).
                    # ⚠ FLOORED TO THE TENTH, NOT ROUNDED (2026-12-13): a time is never ahead of the clock it was
                    # read on (_fix_t clamps a report from the future to now), and round() put it up to 0.05 s
                    # ahead - a negative age to whoever reads it at once (tests/ais_sources.py 12f, 12g).
                    "obs_t": math.floor(self._fix_t(v) * 10.0) / 10.0,
                }
                if v.get("pos_gap") is not None:    # her own reporting interval, recorded as it was measured
                    rec["pos_gap"] = round(v["pos_gap"], 1)
                # ⚠ THIS DICT IS A WHITELIST AND IT IS WHERE A NEW FIELD GOES TO DIE.
                # The registry stores whatever a decoder reports, so a field can be parsed
                # correctly, merged correctly, held correctly - and still never reach the
                # console, because the serializer below never mentioned it. Every decoder
                # test passes; the card shows nothing. (The same shape lost `speeds` out of
                # a mission load once already.) So the particulars are enumerated ONCE, in
                # STATIC_KEYS, and both this serializer and the suite that guards it read
                # that one list - adding a field is one edit, in one place.
                for k in self.STATIC_KEYS:
                    if v.get(k) is not None:
                        rec[k] = v[k]
                out.append(rec)
        out.sort(key=lambda r: r["age"])
        if limit and len(out) > limit:
            out = out[:limit]
        return out

    def count(self):
        with self._lock:
            return len(self._v)


# --------------------------------------------------------------------------- #
#  Source base + status                                                        #
# --------------------------------------------------------------------------- #
class Source(threading.Thread):
    name = "source"

    def __init__(self, reg):
        super().__init__(daemon=True)
        self.reg = reg
        # ⚠ TWO CLOCKS, AND THEY MEAN DIFFERENT THINGS. `updated` is the TRANSPORT
        # clock — when the link last changed state — and `last_report` is the DATA
        # clock, when a datum last arrived. Anything asking "is this feed carrying
        # the picture?" must read the data clock: a far end that ACCEPTS and then
        # hangs up refreshes `updated` on every reconnect and never reaches `_err`,
        # because recv() returning b"" leaves the try block normally. Measured
        # against a real loopback server: 27 reconnects, one report ever, the
        # transport clock never older than 1.5 s, and the poll that exists to carry
        # the feed when the stream drops deferred to it for ever.
        # `stalled`: connected, and no vessel report for STALL_S (stall_check); `stall_retries`: the connections
        # dropped and made again since it began; `stall_wait_s`: what the connection in hand is given before the next
        # (stall_wait). All cleared by the next vessel.
        self.status = {"state": "starting", "note": "", "updated": 0, "reports": 0,
                       "last_report": 0, "stalled": False, "stall_since": 0, "stall_retries": 0, "stall_wait_s": 0}
        self._first_connect = None       # the first connection this source made: the data clock's start before any report
        self._conn_at = None             # when the CURRENT connection was made: it gets its minute before a forced retry

    def _ok(self, note=""):
        self.status.update(state="ok", note=note, updated=time.time())

    def _err(self, note):
        # an error is its own state (the card says "feed error"): not a connected feed that is merely dry
        self.status.update(state="error", note=str(note)[:200], updated=time.time(), stalled=False)

    def _report(self, mmsi, **fields):
        self.reg.update(mmsi, self.name, **fields)
        self.status["reports"] += 1
        self._heard()

    def _heard(self, now=None):
        """A vessel report arrived, traffic or heartbeat: the DATA clock is stamped, and a stall ends with its count, so
        the next stall's reconnects start again at STALL_RETRY_S."""
        self.status["last_report"] = time.time() if now is None else now
        if self.status.get("stalled") or self.status.get("stall_retries"):
            _say("[ais] %s: vessels arriving again (after %d reconnect(s))" % (self.name, self.status["stall_retries"]))
            self.status.update(stalled=False, stall_since=0, stall_retries=0, stall_wait_s=0)

    def stall_wait(self, tries=None):
        """How long the current connection is given before the next stall reconnect: STALL_RETRY_S before the first, and
        twice the last wait before each one after it, to STALL_RETRY_MAX_S."""
        tries = self.status.get("stall_retries", 0) if tries is None else tries
        return min(STALL_RETRY_MAX_S, STALL_RETRY_S * (2 ** min(int(tries), 30)))

    def _connected(self, now=None):
        """A connection has been made. The data clock starts at the FIRST one and is not reset by the next: a far end that
        accepts and then hangs up reconnects every couple of seconds, and must still read as not populating."""
        now = time.time() if now is None else now
        self._conn_at = now
        if self._first_connect is None:
            self._first_connect = now

    def quiet_s(self, now=None):
        """Seconds since the last vessel report - or, before the first, since the first connection - or None while this
        source has never connected (a poll source never does: it has no connection to be dry on)."""
        now = time.time() if now is None else now
        ref = self.status.get("last_report") or self._first_connect
        return None if ref is None else max(0.0, now - ref)

    def stall_check(self, now=None):
        """One look at a connected feed (the read loop's, on every frame and every read timeout). None: populating, or
        not connected (an error is its own state). "stalled": connected and no vessel for STALL_S - said in the status
        and the note. "reconnect": stalled, and the current connection has had its wait (stall_wait: STALL_RETRY_S, then
        twice the last, to STALL_RETRY_MAX_S) - the caller drops it and makes it again."""
        now = time.time() if now is None else now
        q = self.quiet_s(now)
        if q is None or q < STALL_S or self.status.get("state") != "ok":
            return None
        tries = self.status.get("stall_retries", 0)
        wait = self.stall_wait(tries)
        if not self.status.get("stalled"):
            self.status.update(stalled=True, stall_since=now)
            _say("[ais] %s: connected, but no vessel report for %.0f s - reconnecting after %.0f s, each wait twice the "
                 "last up to %.0f s, while it lasts" % (self.name, q, wait, STALL_RETRY_MAX_S))
        self.status["stall_wait_s"] = wait
        self.status["note"] = ("connected, but no vessel report for %.0f s - reconnecting after %.0f s, each wait twice "
                               "the last up to %.0f s (%d so far)" % (q, wait, STALL_RETRY_MAX_S, tries))
        if self._conn_at is not None and now - self._conn_at >= wait:
            self.status["stall_retries"] = tries + 1
            self.status["stall_wait_s"] = self.stall_wait(tries + 1)      # what the connection about to be made is given
            _say("[ais] %s: still no vessel after %.0f s - reconnecting (try %d; the next after %.0f s)"
                 % (self.name, q, tries + 1, self.status["stall_wait_s"]))
            return "reconnect"
        return "stalled"

    def health(self, now=None):
        """The status the service serves (/health, /vessels `sources`), with the data clock read NOW - `quiet_s` - so the
        page needs no clock of its own (it may be on another machine)."""
        st = dict(self.status)
        q = self.quiet_s(now)
        st["quiet_s"] = None if q is None else round(q)
        hb = self.status.get("heartbeat")
        if hb:                                   # the heartbeat's own clock, read now as the feed's is
            hb = dict(hb)
            hb["quiet_s"] = (None if not hb.get("last")
                             else round(max(0.0, (time.time() if now is None else now) - hb["last"])))
            st["heartbeat"] = hb
        return st


# --------------------------------------------------------------------------- #
#  Source: Digitraffic (Finland) — keyless REST                               #
# --------------------------------------------------------------------------- #
class DigitrafficSource(Source):
    name = "digitraffic"
    LOCATIONS = "https://meri.digitraffic.fi/api/ais/v1/locations"
    VESSELS = "https://meri.digitraffic.fi/api/ais/v1/vessels"
    POLL_S = 15.0
    META_EVERY = 20                        # refresh names/types every N location polls

    def _get(self, url, timeout=25):
        # Digitraffic 406s unless the client accepts JSON + gzip, and asks callers to
        # identify themselves with a Digitraffic-User header. Responses are gzipped.
        headers = dict(UA)
        headers.update({"Accept": "application/json", "Accept-Encoding": "gzip",
                        "Digitraffic-User": "survey-asv-console/ais-service"})
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            if r.headers.get("Content-Encoding") == "gzip":
                raw = gzip.decompress(raw)
            return json.loads(raw.decode("utf-8", "replace"))

    def run(self):
        meta = {}                          # mmsi -> {name, type}
        i = 0
        while True:
            try:
                if i % self.META_EVERY == 0:
                    try:
                        for v in self._get(self.VESSELS):
                            m = v.get("mmsi")
                            if m:
                                meta[int(m)] = {"name": (v.get("name") or "").strip() or None,
                                                "type": v.get("shipType")}
                    except Exception:
                        pass               # metadata is best-effort
                fc = self._get(self.LOCATIONS)
                n = 0
                for f in fc.get("features", []):
                    m = f.get("mmsi")
                    g = f.get("geometry") or {}
                    c = g.get("coordinates") or []
                    if not m or len(c) < 2:
                        continue
                    p = f.get("properties") or {}
                    md = meta.get(int(m), {})
                    self._report(
                        m, lon=float(c[0]), lat=float(c[1]),
                        sog=_num(p.get("sog"), 102.3), cog=_num(p.get("cog"), 360.0),
                        heading=_num(p.get("heading"), 511), nav=p.get("navStat"),
                        name=md.get("name"), type=md.get("type"))
                    n += 1
                self._ok("%d vessels" % n)
            except Exception as e:
                self._err(e)
            i += 1
            time.sleep(self.POLL_S)


# --------------------------------------------------------------------------- #
#  Source: aisstream.io — global WebSocket (needs a free API key)             #
# --------------------------------------------------------------------------- #
def _frame_error(raw):
    """The upstream's own error message, or None for a data frame.

    aisstream reports faults ("Api Key Is Not Valid", connection limits, ...) as a
    TEXT frame shaped {"error": "..."} - the SAME channel as vessel data. Before this
    existed, such a frame took the read-loop path that stamps state "ok" and then hit
    _ingest, which discards anything without an MMSI: the upstream was TELLING us what
    was wrong and the card showed "connected". Anything carrying MetaData is vessel
    data, whatever other keys it has; a non-dict or unparseable frame is not an error
    REPORT (let _ingest ignore it as before)."""
    try:
        d = json.loads(raw)
    except ValueError:
        return None
    if not isinstance(d, dict) or d.get("MetaData"):
        return None
    err = d.get("error") or d.get("Error")
    return str(err)[:160] if err else None


class AisstreamSource(Source):
    name = "aisstream"
    URL = "wss://stream.aisstream.io/v0/stream"
    # The socket's read timeout: how often a QUIET connection is looked at (stall_check). It was 30 s, which would have
    # made "a minute" anything up to ninety seconds. A timeout mid-frame keeps the bytes read (WSClient._recv_exact).
    READ_S = 10.0

    def __init__(self, reg, key, bbox=None, heartbeat=None, heartbeat_name=None):
        super().__init__(reg)
        self.key = key
        # aisstream wants [[[lat_min,lon_min],[lat_max,lon_max]]]; default = world
        if bbox:
            self.boxes = [[[bbox[1], bbox[0]], [bbox[3], bbox[2]]]]
        else:
            self.boxes = [[[-90.0, -180.0], [90.0, 180.0]]]
        # THE OPERATING BOX (W,S,E,N; None: the world) - a vessel reported in it is traffic - and THE HEARTBEAT'S, a box
        # of busy water near it (--heartbeat): a report there tells the feed is alive. It is subscribed to as a second box
        # unless the operating box already holds it whole.
        self.area = tuple(float(x) for x in bbox) if bbox else None
        self.heartbeat = tuple(float(x) for x in heartbeat) if heartbeat else None
        if self.heartbeat:
            if not (self.area is None or _box_holds(self.area, self.heartbeat)):
                hb = self.heartbeat
                self.boxes.append([[hb[1], hb[0]], [hb[3], hb[2]]])
            self.status["heartbeat"] = {"name": heartbeat_name or "the heartbeat box", "box": list(self.heartbeat),
                                        "reports": 0, "last": 0}

    def _sort(self, lat, lon):
        """Where a report came from: "traffic" (the operating box, or nowhere known), "heartbeat" (the heartbeat box and the
        operating box both - traffic, and counted on the heartbeat), or "heartbeat only" (not traffic)."""
        if not self.heartbeat or lat is None or lon is None or not _box_has(self.heartbeat, lat, lon):
            return "traffic"
        return "heartbeat" if (self.area is None or _box_has(self.area, lat, lon)) else "heartbeat only"

    def _heartbeat_heard(self, now=None):
        now = time.time() if now is None else now
        hb = self.status["heartbeat"]
        hb["reports"] += 1
        hb["last"] = now

    def run(self):
        backoff = 2.0
        frame_err = None                # the upstream's LAST error frame, until data flows
        while True:
            ws = None
            forced = False              # this connection was dropped because it was dry (stall_check), not because it failed
            try:
                ws = WSClient(self.URL, timeout=self.READ_S)
                ws.connect()
                sub = {"APIKey": self.key, "BoundingBoxes": self.boxes,
                       "FilterMessageTypes": ["PositionReport", "StandardClassBPositionReport",
                                              "ExtendedClassBPositionReport", "ShipStaticData"]}
                ws.send_text(json.dumps(sub))
                self._ok("connected")
                self._connected()
                self.stall_check()      # a connection remade for a stall still says so: "connected" alone would hide it
                backoff = 2.0
                frame_err = None        # a fresh subscription starts clean; a real fault re-reports
                while True:
                    try:
                        msg = ws.recv_text()
                    except (socket.timeout, TimeoutError):
                        # A QUIET BOX IS NOT AN ERROR. aisstream only pushes when a vessel
                        # INSIDE the subscribed box reports, and coverage comes from
                        # volunteer shore receivers - so a sparsely covered area (Delaware
                        # Bay / Lewes, measured) legitimately goes minutes with no frame.
                        # Treating that as a failure showed "error" in the UI and tore the
                        # socket down into an exponential-backoff reconnect, which then
                        # risked missing the first real report. Hold the connection open.
                        # BUT hold a reported upstream ERROR too: this path re-stamps every
                        # read timeout, and the quiet-box note overwriting "Api Key Is Not
                        # Valid" is how a dead key would read as a quiet sea forever.
                        if frame_err:
                            self._err("aisstream: " + frame_err)
                        else:
                            self._ok("connected; no vessels reporting in this area yet")
                        # ... UNTIL IT HAS BEEN QUIET A MINUTE (STALL_S): then it is a feed not populating, said, and
                        # the connection is made again while that lasts, a minute first and each wait twice the last
                        # up to 15 minutes (stall_check, stall_wait)
                        if self.stall_check() == "reconnect":
                            forced = True
                            break
                        continue
                    if msg is None:
                        break
                    err = _frame_error(msg)
                    if err is not None:
                        # The upstream said WHAT IS WRONG, on the data channel. Surface it
                        # instead of feeding it to _ingest, whose no-MMSI discard swallowed
                        # it silently - "connected", zero reports, forever (measured live
                        # during the 2026-08-05 empty-feed investigation).
                        frame_err = err
                        self._err("aisstream: " + err)
                        continue
                    frame_err = None    # real data flowing again - the fault has passed
                    self._ok("connected")
                    self._ingest(msg)
                    # a frame that carries no vessel (no MMSI: _ingest drops it) does not populate the card either
                    if self.stall_check() == "reconnect":
                        forced = True
                        break
            except Exception as e:
                self._err(e)
            finally:
                # THE OLD SOCKET IS CLOSED BEFORE THE NEXT IS MADE: aisstream limits the connections a key may hold, and
                # one left to the garbage collector beside a new one could be refused as a second
                close = getattr(ws, "close", None)
                if close:
                    try:
                        close()
                    except Exception:
                        pass
            if forced:
                time.sleep(STALL_PAUSE_S)
                continue
            time.sleep(backoff)
            backoff = min(60.0, backoff * 2)

    def _ingest(self, raw):
        try:
            d = json.loads(raw)
        except ValueError:
            return
        meta = d.get("MetaData") or {}
        mmsi = meta.get("MMSI") or meta.get("mmsi")
        if not mmsi:
            return
        name = (meta.get("ShipName") or "").strip() or None
        mtype = d.get("MessageType")
        body = (d.get("Message") or {}).get(mtype, {}) if mtype else {}
        lat = lon = sog = cog = hdg = nav = shiptype = None
        static = {}
        # ⚠ A POSITION ONLY FROM A POSITION REPORT (2026-12-13, the plan of 2026-12-12, step 0). Every message this feed
        # sends carries MetaData latitude/longitude - the aggregator's own copy of the last position it holds - and this
        # took it from all of them, so a static-data message (AIS messages 5 and 24 carry NO position of their own,
        # ITU-R M.1371) re-stamped an old position as just heard: a vessel whose reports had stopped read a few seconds
        # old for as long as her static data kept coming, and the guard's model carried her as placed. Static data now
        # merges her particulars and moves neither her position nor its age.
        # ⚠ THE REPORT'S OWN TIME IS NOT READ, ON THIS FEED OR DIGITRAFFIC'S, AND THAT HALF IS PARKED: the age is still
        # counted from when the service heard her. MetaData carries a time, and digitraffic a timestamp, but neither is
        # read anywhere in this file and their real form has never been captured here; reading a time whose zone and
        # format are guessed would put a wrong age on every contact. AISHub's TIME (_aishub_time) is the one read.
        if mtype in ("PositionReport", "StandardClassBPositionReport",
                     "ExtendedClassBPositionReport"):
            lat = _num(meta.get("latitude"), None)
            lon = _num(meta.get("longitude"), None)
            sog = _num(body.get("Sog"), 102.3)
            cog = _num(body.get("Cog"), 360.0)
            hdg = _num(body.get("TrueHeading"), 511)
            nav = body.get("NavigationalStatus")
            if lat is None:
                lat = _num(body.get("Latitude"), None)
                lon = _num(body.get("Longitude"), None)
        elif mtype == "ShipStaticData":
            shiptype = body.get("Type")
            name = name or ((body.get("Name") or "").strip() or None)
            # ⚠ THIS MESSAGE WAS ALREADY ARRIVING AND MOST OF IT WAS BEING THROWN AWAY.
            # The subscription has asked for ShipStaticData since the day it was written,
            # and the handler kept `Type` and `Name` and dropped the rest on the floor:
            # the hull DIMENSIONS, the DESTINATION, the draft, the IMO number and the
            # call sign are all in the same object. Andy asked (2026-09-02) for vessel
            # type, length, width and destination "from other sources"; four of those five
            # need no other source at all - they need this branch to stop discarding them.
            # (Tonnage genuinely is not in AIS, in any message. See `extra` below.)
            static.update(_static_from_aisstream(body))
        # WHERE SHE WAS HEARD decides whether she is traffic (the heartbeat, 2026-12-21): her position report's own place,
        # else the aggregator's copy in MetaData - read for that alone, never taken as her position (above).
        if lat is not None and lon is not None:
            at = (lat, lon)
        else:
            at = (_num(meta.get("latitude"), None), _num(meta.get("longitude"), None))
        kind = self._sort(*at)
        if kind != "traffic":
            self._heartbeat_heard()
        if kind == "heartbeat only":
            self._heard()               # the feed is alive; she is not traffic, so no registry, card or guard holds her
        else:
            self._report(mmsi, lat=lat, lon=lon, sog=sog, cog=cog, heading=hdg,
                         nav=nav, name=name, type=shiptype, **static)
        self.status["updated"] = time.time()


# --------------------------------------------------------------------------- #
#  Source: NMEA AIVDM — local AIS receiver (RTL-SDR + AIS-catcher / rtl-ais)   #
# --------------------------------------------------------------------------- #
_AIS6 = "@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_ !\"#$%&'()*+,-./0123456789:;<=>?"


def _payload_to_bits(payload, fill):
    """6-bit ASCII-armored AIVDM payload -> (bigint, nbits) MSB-first."""
    bits = 0
    nbits = 0
    for ch in payload:
        c = ord(ch) - 48
        if c > 40:
            c -= 8
        if c < 0 or c > 63:
            return None, 0
        bits = (bits << 6) | c
        nbits += 6
    fill = max(0, min(fill, nbits))
    return bits >> fill, nbits - fill      # drop the trailing fill bits


def _gb(bits, nbits, start, length):
    shift = nbits - (start + length)
    if shift < 0:
        return None
    return (bits >> shift) & ((1 << length) - 1)


def _gs(bits, nbits, start, length):
    """Signed (two's complement) field."""
    v = _gb(bits, nbits, start, length)
    if v is None:
        return None
    if v & (1 << (length - 1)):
        v -= (1 << length)
    return v


def _text(bits, nbits, start, nchars):
    out = []
    for k in range(nchars):
        v = _gb(bits, nbits, start + k * 6, 6)
        if v is None:
            break
        out.append(_AIS6[v])
    return "".join(out).replace("@", " ").strip() or None


def decode_aivdm_payload(payload, fill):
    """Decode one (already reassembled) AIVDM payload. Returns a report dict with
    at least `mmsi`, plus whatever the message type carries, or None."""
    bits, nb = _payload_to_bits(payload, fill)
    if bits is None or nb < 38:
        return None
    mtype = _gb(bits, nb, 0, 6)
    mmsi = _gb(bits, nb, 8, 30)
    if not mmsi:
        return None
    r = {"mmsi": mmsi}
    if mtype in (1, 2, 3):                  # Class A position report
        r["nav"] = _gb(bits, nb, 38, 4)
        sog = _gb(bits, nb, 50, 10)
        r["sog"] = None if sog is None or sog == 1023 else sog / 10.0
        lon = _gs(bits, nb, 61, 28)
        lat = _gs(bits, nb, 89, 27)
        r["lon"] = None if lon is None or abs(lon) > 180 * 600000 else lon / 600000.0
        r["lat"] = None if lat is None or abs(lat) > 90 * 600000 else lat / 600000.0
        cog = _gb(bits, nb, 116, 12)
        r["cog"] = None if cog is None or cog == 3600 else cog / 10.0
        hdg = _gb(bits, nb, 128, 9)
        r["heading"] = None if hdg is None or hdg == 511 else hdg
    elif mtype == 5:                        # Class A static + voyage
        # ⚠ THE OFFSETS ARE ITU-R M.1371 AND ARE NOT NEGOTIABLE. This branch used to read
        # the name and the type and stop, so a receiver on deck knew less about a contact
        # than the message it had just decoded contained. Everything below was already in
        # the bits.  imo 40(30) callsign 70(42) name 112(120) type 232(8)
        # A 240(9) B 249(9) C 258(6) D 264(6)  draught 294(8, 0.1 m)  dest 302(120)
        r["name"] = _text(bits, nb, 112, 20)
        r["type"] = _gb(bits, nb, 232, 8)
        imo = _gb(bits, nb, 40, 30)
        if imo:
            r["imo"] = imo
        cs = _text(bits, nb, 70, 7)
        if cs:
            r["callsign"] = cs
        r.update(_dims(_gb(bits, nb, 240, 9), _gb(bits, nb, 249, 9),
                       _gb(bits, nb, 258, 6), _gb(bits, nb, 264, 6)))
        dr = _gb(bits, nb, 294, 8)
        if dr:
            r["draught"] = round(dr / 10.0, 1)      # broadcast in tenths of a meter
        dest = _text(bits, nb, 302, 20)
        if dest:
            r["dest"] = dest
        mo, dy = _gb(bits, nb, 274, 4), _gb(bits, nb, 278, 5)
        if mo and dy:                                # month/day/hour/min, no YEAR - see
            r["eta"] = "%02d-%02d %02d:%02d" % (    # _static_from_aisstream
                mo, dy, _gb(bits, nb, 283, 5) or 0, _gb(bits, nb, 288, 6) or 0)
    elif mtype == 18:                       # Class B position report
        sog = _gb(bits, nb, 46, 10)
        r["sog"] = None if sog is None or sog == 1023 else sog / 10.0
        lon = _gs(bits, nb, 57, 28)
        lat = _gs(bits, nb, 85, 27)
        r["lon"] = None if lon is None or abs(lon) > 180 * 600000 else lon / 600000.0
        r["lat"] = None if lat is None or abs(lat) > 90 * 600000 else lat / 600000.0
        cog = _gb(bits, nb, 112, 12)
        r["cog"] = None if cog is None or cog == 3600 else cog / 10.0
        hdg = _gb(bits, nb, 124, 9)
        r["heading"] = None if hdg is None or hdg == 511 else hdg
    elif mtype == 19:                       # Class B extended (pos + name/type)
        sog = _gb(bits, nb, 46, 10)
        r["sog"] = None if sog is None or sog == 1023 else sog / 10.0
        lon = _gs(bits, nb, 57, 28)
        lat = _gs(bits, nb, 85, 27)
        r["lon"] = None if lon is None or abs(lon) > 180 * 600000 else lon / 600000.0
        r["lat"] = None if lat is None or abs(lat) > 90 * 600000 else lat / 600000.0
        cog = _gb(bits, nb, 112, 12)
        r["cog"] = None if cog is None or cog == 3600 else cog / 10.0
        hdg = _gb(bits, nb, 124, 9)
        r["heading"] = None if hdg is None or hdg == 511 else hdg
        r["name"] = _text(bits, nb, 143, 20)
        r["type"] = _gb(bits, nb, 263, 8)
        r.update(_dims(_gb(bits, nb, 271, 9), _gb(bits, nb, 280, 9),   # A B C D
                       _gb(bits, nb, 289, 6), _gb(bits, nb, 295, 6)))
    elif mtype == 24:                       # Class B static (part A name / part B type)
        part = _gb(bits, nb, 38, 2)
        if part == 0:
            r["name"] = _text(bits, nb, 40, 20)
        else:
            # Part B: type 40(8) vendor 48(42) callsign 90(42) A 132(9) B 141(9)
            # C 150(6) D 156(6). A Class B hull broadcasts no destination and no
            # draft - it is not required to - so those stay absent rather than
            # being filled with a zero that would read as a real reading.
            r["type"] = _gb(bits, nb, 40, 8)
            cs = _text(bits, nb, 90, 7)
            if cs:
                r["callsign"] = cs
            r.update(_dims(_gb(bits, nb, 132, 9), _gb(bits, nb, 141, 9),
                           _gb(bits, nb, 150, 6), _gb(bits, nb, 156, 6)))
    else:
        return None                         # type we don't map (e.g. 4/21/base stns)
    return r


class NmeaAivdmDecoder:
    """Reassembles multi-part AIVDM sentences and decodes them.

    The parts are keyed by CHANNEL and sequential id (the 2026-10-16 review, finding 17): the id is 0-9 per channel and
    wraps, and keyed by id alone a lost datagram joined one ship's part 1 to another's part 2 and decoded a report under
    the first MMSI with the second ship's name and destination. A part not joined within PART_TTL_S is dropped (the parts
    of one sentence follow each other at once), and a part whose total disagrees starts the sentence over."""
    PART_TTL_S = 10.0

    def __init__(self):
        self._parts = {}                    # (channel, seqid) -> {total, frags:{n:payload}, fill, t}

    def _expire(self, now):
        for k in [k for k, r in self._parts.items() if now - r["t"] > self.PART_TTL_S]:
            del self._parts[k]

    def feed_line(self, line, now=None):
        line = line.strip()
        if not line or ("AIVDM" not in line and "AIVDO" not in line):
            return None
        if "*" in line:
            line = line[:line.rindex("*")]
        f = line.split(",")
        if len(f) < 7:
            return None
        try:
            total = int(f[1]); seq = int(f[2])
        except ValueError:
            return None
        payload = f[5]
        try:
            fill = int(f[6]) if f[6] else 0
        except ValueError:
            fill = 0
        if total == 1:
            return decode_aivdm_payload(payload, fill)
        now = time.time() if now is None else now
        self._expire(now)
        key = (f[4], f[3] or "0")           # the channel and the sequential message id
        rec = self._parts.get(key)
        if rec is None or rec["total"] != total:
            rec = self._parts[key] = {"total": total, "frags": {}, "fill": 0, "t": now}
        rec["frags"][seq] = payload
        rec["t"] = now
        if seq == total:
            rec["fill"] = fill              # fill bits belong to the LAST fragment
        if len(rec["frags"]) >= total:
            joined = "".join(rec["frags"].get(k, "") for k in range(1, total + 1))
            del self._parts[key]
            return decode_aivdm_payload(joined, rec["fill"])
        return None


def _tcp_keepalive(s):
    """TCP keepalive on a receiver's socket, so a peer that vanished without a FIN (power, a NAT mapping dropped, Wi-Fi)
    raises on the read within about a minute instead of reading as silence for ever. A connected socket's read timeout
    is `continue` - silence is not failure (the 2026-10-16 review, finding 18) - so nothing else ended a dead connection
    (the 2026-10-18 review, finding 9). Windows takes its own probe timing (SIO_KEEPALIVE_VALS: idle 30 s, probes 5 s
    apart, ten of them); elsewhere the TCP_KEEP* options where the platform has them. Best effort: a socket that refuses
    an option keeps working without it."""
    try:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_KEEPALIVE, 1)
        if hasattr(socket, "SIO_KEEPALIVE_VALS"):
            s.ioctl(socket.SIO_KEEPALIVE_VALS, (1, 30000, 5000))
        else:
            for opt, val in (("TCP_KEEPIDLE", 30), ("TCP_KEEPINTVL", 5), ("TCP_KEEPCNT", 10)):
                if hasattr(socket, opt):
                    s.setsockopt(socket.IPPROTO_TCP, getattr(socket, opt), val)
    except OSError:
        pass


class NmeaSource(Source):
    name = "nmea"
    TCP_CONNECT_S = 15.0
    TCP_READ_S = 5.0                        # a quiet stream is not a dead one: wait on, connected (finding 18)

    def __init__(self, reg, host="127.0.0.1", port=10110, udp=False, label=None):
        super().__init__(reg)
        # a LABEL distinguishes several endpoints running at once (AIS-catcher on
        # one UDP port, rtl-ais on another): each shows separately in `sources`
        if label:
            self.name = label
        self.host, self.port, self.udp = host, int(port), udp
        self.dec = NmeaAivdmDecoder()

    def run(self):
        if self.udp:
            self._run_udp()
        else:
            self._run_tcp()

    def _handle(self, text):
        for line in text.replace("\r", "\n").split("\n"):
            try:
                rep = self.dec.feed_line(line)
            except Exception:
                rep = None
            if rep:
                self._report(**rep)
                self.status["updated"] = time.time()

    def _run_udp(self):
        while True:
            try:
                s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
                s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                s.bind((self.host, self.port))
                self._ok("udp %s:%d" % (self.host, self.port))
                while True:
                    data, _ = s.recvfrom(4096)
                    self._handle(data.decode("ascii", "replace"))
            except Exception as e:
                self._err(e)
                time.sleep(3)

    def _run_tcp(self):
        while True:
            try:
                s = socket.create_connection((self.host, self.port), timeout=self.TCP_CONNECT_S)
                _tcp_keepalive(s)                       # a peer that died without a FIN ends the read within a minute
                # ⚠ THE CONNECT TIMEOUT STAYED ON THE SOCKET (the 2026-10-16 review, finding 18): a connected receiver with
                # nothing to say for 15 s read as "error: timed out" and was reconnected every 18 s or so. A read that times
                # out on a connected socket is silence, not failure; EOF is the end of the stream.
                s.settimeout(self.TCP_READ_S)
                self._ok("tcp %s:%d" % (self.host, self.port))
                buf = b""
                while True:
                    try:
                        chunk = s.recv(4096)
                    except socket.timeout:
                        continue
                    if not chunk:
                        break
                    buf += chunk
                    while b"\n" in buf:
                        line, buf = buf.split(b"\n", 1)
                        self._handle(line.decode("ascii", "replace"))
            except Exception as e:
                self._err(e)
            time.sleep(3)


def _parse_nmea_spec(spec):
    """'udp[:HOST]:PORT' / 'tcp[:HOST]:PORT' -> (proto, host, port).

    udp BINDS (default 0.0.0.0 - AIS-catcher / rtl-ais send datagrams TO us);
    tcp CONNECTS (default 127.0.0.1 - OpenCPN and AIS-catcher can both serve a
    TCP NMEA stream). Raises ValueError on anything else - a mis-typed endpoint
    must refuse loudly, not bind the wrong thing."""
    parts = [p.strip() for p in str(spec).split(":")]
    proto = parts[0].lower()
    if proto not in ("udp", "tcp"):
        raise ValueError("nmea spec wants udp[:host]:port or tcp[:host]:port, got %r" % (spec,))
    if len(parts) == 2:
        host, port_s = "", parts[1]
    elif len(parts) == 3:
        host, port_s = parts[1], parts[2]
    else:
        raise ValueError("nmea spec wants udp[:host]:port or tcp[:host]:port, got %r" % (spec,))
    port = int(port_s)                       # ValueError propagates, message is the spec's
    if not 0 < port < 65536:
        raise ValueError("nmea spec port out of range: %r" % (spec,))
    return proto, host or ("0.0.0.0" if proto == "udp" else "127.0.0.1"), port


class OpencpnSource(NmeaSource):
    """OpenCPN as a feed: OpenCPN aggregates its own inputs (a receiver, other
    networks) and can re-serve them as an NMEA stream - Options > Connections >
    Add Connection > Network / TCP, Output on, default port 10110. We connect to
    that as a TCP client and decode the AIVDM it relays. Nothing OpenCPN-specific
    is on the wire; this class exists so the source is NAMED for what it is in
    the console's per-source health."""
    def __init__(self, reg, host="127.0.0.1", port=10110):
        super().__init__(reg, host=host, port=port, udp=False, label="opencpn")


# --------------------------------------------------------------------------- #
#  Source: AISHub — member data-sharing pool (HTTP poll)                       #
# --------------------------------------------------------------------------- #
AIS_LAT_NA = 91.0            # ITU-R M.1371 "latitude not available"
AIS_LON_NA = 181.0           # ITU-R M.1371 "longitude not available"
AISHUB_RAW_PER_DEG = 600000.0


def _is_na(v, na):
    """True for an AIS not-available coordinate sentinel, in EITHER unit system."""
    if v is None:
        return False
    v = abs(v)
    return abs(v - na) < 1e-6 or abs(v - na * AISHUB_RAW_PER_DEG) < 0.5


def _aishub_format_is_raw(dicts):
    """Is this response in RAW AIS units? Decided ONCE, for the whole response.

    AISHub answers in HUMAN units (decimal degrees, knots) or in RAW AIS units
    (1/600000-degree integers, tenths of knots/degrees). Field-by-field guessing
    cannot work -- a raw SOG of 74 (7.4 kn) is indistinguishable from 74 kn on its
    own -- so the coordinates decide it for every field: a raw latitude is off
    Earth when read as degrees.

    ONE RECORD MUST NOT DECIDE FOR THE REST, AND THE FIRST VERSION LET IT. It asked
    `any()` whether a coordinate was off Earth as degrees -- which is true of the
    91/181 sentinel that EVERY vessel without a GPS fix broadcasts. A single unfixed
    ship in an otherwise ordinary human-format response therefore flipped the whole
    response into raw and divided every good position by 600000. Measured, two
    vessels off Lewes plus one with no fix:

        38.780 N  75.120 W  5.0 kn  ->  0.0000646 N  0.0001252 W  0.5 kn
        38.800 N  75.200 W  5.0 kn  ->  0.0000647 N  0.0001253 W  0.5 kn

    -- the whole picture moved to the Gulf of Guinea at a tenth of its real speed,
    with no error raised anywhere. The sentinels are exact and known in BOTH unit
    systems, so they are excluded from the vote rather than counted in it, and raw
    must win a majority of what remains. A response with no usable coordinate at all
    votes human, which is the reading that leaves the upstream's numbers alone.
    """
    raw = human = 0
    for r in dicts:
        for key, limit, na in (("LATITUDE", 90.0, AIS_LAT_NA),
                               ("LONGITUDE", 180.0, AIS_LON_NA)):
            v = _num(r.get(key), None)
            if v is None or _is_na(v, na):
                continue                     # no fix: says nothing about the units
            if abs(v) > limit:
                raw += 1
            else:
                human += 1
    return raw > human


def _aishub_normalize(recs):
    """AISHub records -> normalized report dicts, whichever format the account is
    served in. The unit system is decided once per response by
    `_aishub_format_is_raw`; the out-of-range guards below then drop a position the
    upstream did not have, in either format -- a raw 91-degree sentinel is 54600000,
    which scales back to 91.0 and fails the same check."""
    dicts = [r for r in recs if isinstance(r, dict)]
    raw = _aishub_format_is_raw(dicts)
    out = []
    for rec in dicts:
        m = rec.get("MMSI")
        if not m:
            continue
        lat = _num(rec.get("LATITUDE"), None)
        lon = _num(rec.get("LONGITUDE"), None)
        sog = _num(rec.get("SOG"), None)
        cog = _num(rec.get("COG"), None)
        if raw:
            lat = lat / AISHUB_RAW_PER_DEG if lat is not None else None
            lon = lon / AISHUB_RAW_PER_DEG if lon is not None else None
            sog = sog / 10.0 if sog is not None else None
            cog = cog / 10.0 if cog is not None else None
        if lat is not None and abs(lat) > 90.0:
            lat = None
        if lon is not None and abs(lon) > 180.0:
            lon = None
        if sog is not None and abs(sog - 102.3) < 1e-6:      # AIS n/a sentinel
            sog = None
        if cog is not None and abs(cog - 360.0) < 1e-6:      # AIS n/a sentinel
            cog = None
        rep = {
            "mmsi": m, "pos_time": _aishub_time(rec.get("TIME")),
            "lat": lat, "lon": lon, "sog": sog, "cog": cog,
            "heading": _num(rec.get("HEADING"), 511), "nav": rec.get("NAVSTAT"),
            "name": (str(rec.get("NAME") or "").strip() or None),
            "type": rec.get("TYPE"),
        }
        # ⚠⚠ THE PARTICULARS, which this feed threw away while being the HIGHEST-PRIORITY one
        # (Registry.PRIORITY aishub 30). Andy asked for "the type of vessel, length" in the AIS
        # capture; type was carried on every feed and length on two of four, so a hull only
        # AISHub sees arrived with no size at all - and size is most of what judging a CPA and
        # drawing an icon to scale need.
        #
        # A/B/C/D are the antenna-referenced offsets, WHOLE METERS in AIS and in AISHub's human
        # format alike, so unlike lat/lon/sog/cog they need no raw-vs-human decision. `_dims`
        # reads all-four-zero as the not-available encoding rather than as a zero-meter ship,
        # and keeps a partial set - a hull reporting A and B alone still has a known LENGTH.
        rep.update(_dims(rec.get("A"), rec.get("B"), rec.get("C"), rec.get("D")))
        # `_ais_text` reads AIS's '@' padding as ABSENT, so an unset destination does not
        # render as a blank field beside a populated one.
        for key, field in (("DEST", "dest"), ("CALLSIGN", "callsign")):
            v = _ais_text(rec.get(key))
            if v:
                rep[field] = v
        imo = _num(rec.get("IMO"), 0)
        if imo:
            rep["imo"] = int(imo)
        # ⚠ DRAFT IS DELIBERATELY NOT TAKEN. AIS carries it in TENTHS of a meter, and the
        # raw-vs-human test above reads the COORDINATES - it says nothing about the unit this
        # field arrives in. A 3.4 m draft published as 34 m on a console whose keep-out floor
        # is a depth is worse than no draft at all. It needs a live response to settle, and
        # this tree has no membership key.
        #
        # ⚠ AND THE KEYS ABOVE COME FROM AISHub's PUBLISHED OUTPUT FORMAT, not from a response
        # seen here. If one is wrong, `_dims` of four Nones returns {} and `_ais_text` of None
        # returns None - the particular is simply absent, exactly as it is today, and never
        # wrong. That bounded failure is the whole reason this is written from the published
        # format; the MarineTraffic source stays unbuilt because its shape changes what a
        # reading MEANS, which no default can make safe.
        out.append(rep)
    return out


def _aishub_time(s):
    """AISHub record TIME ('YYYY-MM-DD HH:MM:SS GMT') -> epoch seconds or None."""
    try:
        return calendar.timegm(time.strptime(str(s).replace(" GMT", "").strip(),
                                             "%Y-%m-%d %H:%M:%S"))
    except (ValueError, TypeError):
        return None


class AishubStreamSource(NmeaSource):
    """
    AISHub's member TCP stream — `data.aishub.net:4100`.

    Andy, 2026-08-25: *"host - data.aishub.net tcp port 4100."*

    **NO SECOND DECODER, AND THAT IS THE WHOLE IMPLEMENTATION.** What comes down
    that socket is NMEA AIVDM, which is exactly what `NmeaSource` already reads
    from a local RTL-SDR or from OpenCPN. This is that class with the pool's host
    and port on it, so a fix to the decoder reaches every consumer of the feed at
    once. It reports under the name `aishub`, because that is whose data it is —
    the transport is not the provenance.

    ⚠ THE PORT IS GATED BY IP, NOT BY THE USERNAME. Measured 2026-08-25 from this
    machine: DNS resolves, 80 and 443 open normally, and 4100 times out with NO
    RST — the signature of a firewall admitting only registered addresses, not of
    a refused login. The member username authenticates the HTTP API; the stream
    authorizes the SOURCE ADDRESS, registered at aishub.net. So a failure here is
    reported as an authorization problem the operator can act on, rather than as
    "no vessels", which is what an unexplained empty sea would look like.
    """

    name = "aishub"
    HOST = "data.aishub.net"
    PORT = 4100
    #: How long an unreachable port stays unexplained before the note says why.
    HINT_AFTER_S = 45.0

    def __init__(self, reg, host=None, port=None):
        super().__init__(reg, host=host or self.HOST, port=int(port or self.PORT), udp=False)
        self.name = "aishub"                     # provenance: whose data it is
        self.health_name = "aishub (stream)"     # health: which socket carried it
        self._first_err = 0.0

    def _err(self, note):
        # The bare socket error is true but useless — "timed out" on a port that
        # is silently dropped tells an operator nothing they can do.
        txt = str(note)[:120]
        now = time.time()
        if not self._first_err:
            self._first_err = now
        if now - self._first_err > self.HINT_AFTER_S:
            txt += (" — port %d is authorized BY IP at aishub.net; register this "
                    "machine's public address on the account, or the HTTP poll "
                    "will carry the feed instead" % self.PORT)
        super()._err(txt)

    def _report(self, mmsi, **fields):
        self._first_err = 0.0            # a report means the stream is through
        super()._report(mmsi, **fields)


class AishubSource(Source):
    name = "aishub"
    URL = "https://data.aishub.net/ws.php"
    POLL_S = 65.0            # AISHub's hard limit is one request per minute per account
    DENIED_S = 900.0         # an auth refusal will not heal by asking again sooner

    #: A stream that has reported this recently is carrying the feed.
    STREAM_FRESH_S = 120.0

    def __init__(self, reg, user, bbox=None, stream=None):
        super().__init__(reg)
        self.user = user
        self.bbox = bbox                     # W,S,E,N, or None for everything shared
        self.health_name = "aishub (poll)"
        # ⚠ THE POLL DEFERS TO THE STREAM RATHER THAN RACING IT. Both carry the
        # same pool, and AISHub's hard limit is one request per minute per
        # ACCOUNT — spending that quota while a live stream is already
        # delivering would buy nothing and would leave no request in hand for
        # the moment the stream drops.
        self.stream = stream

    def _stream_live(self):
        # ⚠ THE DATA CLOCK, NOT THE CONNECT CLOCK. This used to read `updated`,
        # which `_ok` refreshes on every successful CONNECT — so a far end that
        # accepted and immediately hung up looked alive for ever (it never reaches
        # `_err`: recv() returning b"" leaves the try block normally) and the poll
        # stood by against a socket delivering nothing. "Carrying the feed" is a
        # claim about DATA, and only `last_report` is evidence of data.
        st = getattr(self.stream, "status", None)
        if not st or not st.get("reports"):
            return False
        return (st.get("state") == "ok"
                and time.time() - (st.get("last_report") or 0) < self.STREAM_FRESH_S)

    def _fetch(self):
        q = {"username": self.user, "format": "1", "output": "json", "compress": "0"}
        if self.bbox:
            q.update(lonmin=self.bbox[0], latmin=self.bbox[1],
                     lonmax=self.bbox[2], latmax=self.bbox[3])
        req = urllib.request.Request(self.URL + "?" + urllib.parse.urlencode(q), headers=UA)
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode("utf-8", "replace"))

    def run(self):
        while True:
            wait = self.POLL_S
            if self._stream_live():
                # Standby, said out loud: an operator reading the card must be
                # able to tell "deferring to the stream" from "not working".
                self._ok("standby — the TCP stream is carrying the feed")
                time.sleep(wait)
                continue
            try:
                d = self._fetch()
                head = d[0] if isinstance(d, list) and d and isinstance(d[0], dict) else {}
                if head.get("ERROR"):
                    # AISHub reports faults as DATA - [{"ERROR":true,...}] - the same
                    # shape-trap as aisstream's error frames: surface the upstream's
                    # own words, never ingest them as an empty sea. Measured live:
                    # a bad username answers {"ERROR_MESSAGE":"Invalid username or
                    # password!"} on HTTP 200.
                    self._err("aishub: " + str(head.get("ERROR_MESSAGE") or "error")[:160])
                    wait = self.DENIED_S
                else:
                    recs = d[1] if (isinstance(d, list) and len(d) > 1
                                    and isinstance(d[1], list)) else []
                    n = 0
                    for rep in _aishub_normalize(recs):
                        self._report(**rep)
                        n += 1
                    self._ok("%d vessels" % n)
            except Exception as e:
                self._err(e)
            time.sleep(wait)


# --------------------------------------------------------------------------- #
#  Minimal RFC-6455 WebSocket client (stdlib only)                            #
# --------------------------------------------------------------------------- #
class WSClient:
    def __init__(self, url, timeout=30):
        if not url.startswith("wss://"):
            raise ValueError("only wss:// supported")
        rest = url[6:]
        host, _, path = rest.partition("/")
        self.host = host.split(":")[0]
        self.port = int(host.split(":")[1]) if ":" in host else 443
        self.path = "/" + path
        self.timeout = timeout
        self.sock = None
        self._buf = b""

    def connect(self):
        raw = socket.create_connection((self.host, self.port), self.timeout)
        ctx = ssl.create_default_context()
        self.sock = ctx.wrap_socket(raw, server_hostname=self.host)
        key = base64.b64encode(os.urandom(16)).decode()
        req = ("GET %s HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\n"
               "Connection: Upgrade\r\nSec-WebSocket-Key: %s\r\n"
               "Sec-WebSocket-Version: 13\r\n\r\n") % (self.path, self.host, key)
        self.sock.sendall(req.encode())
        # read until end of headers
        hdr = b""
        while b"\r\n\r\n" not in hdr:
            chunk = self.sock.recv(1024)
            if not chunk:
                raise IOError("ws handshake closed")
            hdr += chunk
        head, _, self._buf = hdr.partition(b"\r\n\r\n")
        if b" 101 " not in head.split(b"\r\n", 1)[0]:
            raise IOError("ws handshake failed: " + head.split(b"\r\n", 1)[0].decode("latin1"))

    def _recv_exact(self, n):
        while len(self._buf) < n:
            chunk = self.sock.recv(4096)
            if not chunk:
                return None
            self._buf += chunk
        out, self._buf = self._buf[:n], self._buf[n:]
        return out

    def send_text(self, data):
        payload = data.encode("utf-8")
        n = len(payload)
        hdr = bytearray([0x81])             # FIN + text
        if n < 126:
            hdr.append(0x80 | n)
        elif n < 65536:
            hdr.append(0x80 | 126); hdr += struct.pack(">H", n)
        else:
            hdr.append(0x80 | 127); hdr += struct.pack(">Q", n)
        mask = os.urandom(4)
        hdr += mask
        self.sock.sendall(bytes(hdr) + bytes(b ^ mask[i % 4] for i, b in enumerate(payload)))

    def _send_frame(self, opcode, payload=b""):
        hdr = bytearray([0x80 | opcode, 0x80 | len(payload)])
        mask = os.urandom(4)
        hdr += mask
        self.sock.sendall(bytes(hdr) + bytes(b ^ mask[i % 4] for i, b in enumerate(payload)))

    def close(self):
        """A close frame (best effort) and the socket shut - so the far end counts one connection, not two, when the
        caller makes the next (the stall's reconnect)."""
        if self.sock is None:
            return
        try:
            self._send_frame(0x8, struct.pack(">H", 1000))
        except Exception:
            pass
        try:
            self.sock.close()
        finally:
            self.sock = None

    def recv_text(self):
        """Return the next text message (reassembling continuations), or None on close.
        Replies to pings transparently and skips non-text frames."""
        chunks = []
        while True:
            h = self._recv_exact(2)
            if h is None:
                return None
            fin = h[0] & 0x80
            opcode = h[0] & 0x0F
            masked = h[1] & 0x80
            ln = h[1] & 0x7F
            if ln == 126:
                b = self._recv_exact(2)
                if b is None:
                    return None
                ln = struct.unpack(">H", b)[0]
            elif ln == 127:
                b = self._recv_exact(8)
                if b is None:
                    return None
                ln = struct.unpack(">Q", b)[0]
            mask = self._recv_exact(4) if masked else None
            payload = self._recv_exact(ln) if ln else b""
            if payload is None:
                return None
            if mask:
                payload = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
            if opcode == 0x8:               # close
                return None
            if opcode == 0x9:               # ping -> pong
                self._send_frame(0xA, payload)
                continue
            if opcode == 0xA:               # pong
                continue
            if opcode in (0x0, 0x1, 0x2):   # continuation / text / binary
                chunks.append(payload)
                if fin:
                    try:
                        return b"".join(chunks).decode("utf-8", "replace")
                    finally:
                        chunks = []
            # else: unknown opcode -> ignore


# --------------------------------------------------------------------------- #
#  Static / voyage particulars — what AIS already carries and we used to drop  #
# --------------------------------------------------------------------------- #
#
# Andy, 2026-09-02: *"add to the AIS capture data the type of vessel, length, width,
# tonnage. Add destination."*
#
# ⚠ FOUR OF THOSE FIVE NEED NO EXTRA SOURCE. AIS message 5 (Class A static and voyage),
# message 24 part B (Class B static) and message 19 (Class B extended) all carry the hull
# DIMENSIONS and the ship TYPE; message 5 also carries DESTINATION, draft, IMO and call
# sign. Both of this service's decoders were reading `name` and `type` out of those
# messages and discarding every other field. Nothing was missing from the feed - it was
# being parsed and thrown away.
#
# ⚠ TONNAGE IS THE EXCEPTION AND IT IS NOT IN AIS AT ALL - no message carries GT or DWT.
# It is a REGISTRY fact, not a broadcast one, so it can only come from a vessel-particulars
# database. See `enrich.py` / the `extra` fields for how that is plugged in, and the note
# in the README about which providers permit it.
#
# DIMENSIONS ARE REFERENCED TO THE GNSS ANTENNA, NOT TO THE HULL: A is the distance from
# the antenna to the bow, B to the stern, C to port, D to starboard. So the hull is
# A + B long and C + D wide, and the antenna's offset within it is known too - which is
# why the parts are kept as well as the sums. A vessel that reports 0 for a dimension is
# saying "not available", not "zero meters"; an all-zero set is no information.

#: AIS "not available" for the 20-character text fields.
_AIS_TEXT_NA = ("", "@", "UNKNOWN", "N/A", "NIL")


def _ais_text(v):
    """A trimmed AIS string, or None when it is the not-available filler.

    AIS pads text with '@'. A destination of '@@@@@@@@' is not a destination, and a name
    of '' is not a name - both must read as ABSENT rather than as an empty string the UI
    would then render as a blank field beside a populated one.
    """
    if v is None:
        return None
    t = str(v).replace("@", " ").strip()
    return None if not t or t.upper() in _AIS_TEXT_NA else t


def _dims(a, b, c, d):
    """{length, beam, dim} from the four antenna-referenced offsets, or {} if unknown.

    All four zero is the not-available encoding, not a zero-meter ship. A partial set is
    still worth having: a hull that reports A and B but not C and D has a known LENGTH,
    and length alone is most of what sizing an icon and judging a CPA needs.
    """
    vals = [_num(x, None) for x in (a, b, c, d)]
    a, b, c, d = [0.0 if v is None else float(v) for v in vals]
    if a == b == c == d == 0:
        return {}
    out = {"dim": {"a": a, "b": b, "c": c, "d": d}}
    if a + b > 0:
        out["length"] = round(a + b, 1)
    if c + d > 0:
        out["beam"] = round(c + d, 1)
    return out


def _static_from_aisstream(body):
    """Static + voyage particulars out of an aisstream ShipStaticData message.

    Field names are aisstream's own (`Dimension.A`, `MaximumStaticDraught`, ...) - see
    their published type-definition. Every one is optional here: a partial message must
    contribute what it has rather than being dropped whole.
    """
    out = {}
    dim = body.get("Dimension") or {}
    out.update(_dims(dim.get("A"), dim.get("B"), dim.get("C"), dim.get("D")))
    dest = _ais_text(body.get("Destination"))
    if dest:
        out["dest"] = dest
    call = _ais_text(body.get("CallSign"))
    if call:
        out["callsign"] = call
    imo = _num(body.get("ImoNumber"), 0)
    if imo:
        out["imo"] = int(imo)
    dr = _num(body.get("MaximumStaticDraught"), 0)
    if dr:
        out["draught"] = round(dr, 1)
    eta = body.get("Eta") or {}
    # ETA is broadcast as month/day/hour/minute with no YEAR - it is a voyage field, not a
    # timestamp, and rendering it as one would invent a year the vessel never sent.
    if eta.get("Month") and eta.get("Day"):
        out["eta"] = "%02d-%02d %02d:%02d" % (eta.get("Month") or 0, eta.get("Day") or 0,
                                              eta.get("Hour") or 0, eta.get("Minute") or 0)
    return out


def _box_has(box, lat, lon):
    """Is (lat, lon) inside `box` (W, S, E, N), edges included."""
    return box[0] <= lon <= box[2] and box[1] <= lat <= box[3]


def _box_holds(outer, inner):
    """Does `outer` (W, S, E, N) hold `inner` whole."""
    return outer[0] <= inner[0] and outer[1] <= inner[1] and outer[2] >= inner[2] and outer[3] >= inner[3]


def _parse_box(text):
    """'W,S,E,N' -> a 4-tuple of floats with W < E and S < N, both within the world; None for anything else."""
    try:
        b = tuple(float(x) for x in str(text).split(","))
    except ValueError:
        return None
    if (len(b) != 4 or not all(math.isfinite(x) for x in b) or not (-180 <= b[0] < b[2] <= 180)
            or not (-90 <= b[1] < b[3] <= 90)):
        return None
    return b


def _num(v, na):
    """Float or None; treat the AIS not-available sentinel `na` as None."""
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    if na is not None and abs(f - na) < 1e-6:
        return None
    return f


# --------------------------------------------------------------------------- #
#  HTTP query interface                                                        #
# --------------------------------------------------------------------------- #
def make_handler(reg, sources):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *a):
            pass                             # quiet

        def _send(self, code, obj):
            body = json.dumps(obj).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            try:
                self.wfile.write(body)
            except (ConnectionError, BrokenPipeError):
                pass

        def _src_status(self):
            # ⚠ KEYED BY `health_name`, NOT `name`. Both AISHub transports report
            # vessels as "aishub" — that IS the provenance, whatever socket they
            # arrived on — so keying health by name collapsed them into one row
            # and hid which one was carrying the feed, and with it the stream's
            # "authorize this IP" hint. Provenance and health are different
            # questions; only the second needs the transport.
            # ... with the data clock read now (Source.health: `quiet_s`), so the page needs no clock of its own
            out = {}
            for s in sources:
                st = s.health() if hasattr(s, "health") else dict(s.status)
                # ⚠ A FEED WHOSE THREAD HAS ENDED SAYS SO (2026-12-01, Andy: "fix the AIS hung service gap"). Every
                # feed's loop catches its own errors, so its thread ends only on a fault that escaped it - and then
                # it never reconnects, while its last status ("connected") stood on the card and the service still
                # answered. STARTED and ended, not merely never started (a source built and not run, as a test does).
                if getattr(s, "ident", None) is not None and not s.is_alive():
                    st.update(state="error", feed_ended=True,
                              note="this feed has stopped (its thread ended) - it will not reconnect until the AIS "
                                   "service is started again")
                out[getattr(s, "health_name", s.name)] = st
            return out

        def do_GET(self):
            path, _, qs = self.path.partition("?")
            # PERCENT-DECODE THE VALUES. Without this a caller that encodes the commas -
            # bbox=1%2C2%2C3%2C4, which is a perfectly legal way to write it - had its box
            # silently ignored and got the WHOLE registry back rather than an error. The
            # console sends plain commas so nothing was broken in practice, but "you asked
            # for a box and got everything" is the wrong way for this to fail. Strictly more
            # permissive: a plain value decodes to itself.
            q = {}
            for kv in qs.split("&"):
                if "=" in kv:
                    k, v = kv.split("=", 1)
                    q[k] = urllib.parse.unquote(v)
            if path == "/health":
                self._send(200, {"ok": True, "count": reg.count(),
                                 "sources": self._src_status()})
                return
            if path == "/vessels":
                bbox = None
                if q.get("bbox"):
                    try:
                        parts = [float(x) for x in q["bbox"].split(",")]
                        if len(parts) == 4:
                            bbox = parts    # W,S,E,N
                    except ValueError:
                        bbox = None
                try:
                    limit = int(q.get("max", "0"))
                except ValueError:
                    limit = 0
                vessels = reg.snapshot(bbox=bbox, limit=limit)
                self._send(200, {"ok": True, "count": len(vessels),
                                 "generated": time.time(), "vessels": vessels,
                                 "sources": self._src_status()})
                return
            self._send(404, {"ok": False, "error": "not found"})

    return Handler


def _win_persisted_env(name):
    """Windows only: the value `setx` persisted, read straight from the registry.

    A process inherits its environment from its PARENT, so a console launched from a
    shell (or Explorer session) that predates the `setx` never sees the variable - the
    value is stored, but invisible, and the feed silently falls back to the keyless
    source. Windows only refreshes the block for NEW top-level sessions, so without this
    an env-var setup appears not to work until the terminal, or the machine, is
    restarted. Reading HKCU/HKLM makes it take effect on the very next launch."""
    if os.name != "nt":
        return None
    try:
        import winreg
    except ImportError:
        return None
    for root, sub in ((winreg.HKEY_CURRENT_USER, "Environment"),
                      (winreg.HKEY_LOCAL_MACHINE,
                       r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment")):
        try:
            with winreg.OpenKey(root, sub) as k:
                val, _ = winreg.QueryValueEx(k, name)
        except OSError:
            continue
        if val and str(val).strip():
            return str(val).strip()
    return None


def resolve_aisstream_key(args):
    """aisstream key, set once and forgotten: --aisstream-key, then $AISSTREAM_KEY
    (preferred - one value for every console on the machine), then an `ais_key.txt`
    file next to this script (first non-comment line)."""
    if args.aisstream_key:
        return args.aisstream_key.strip()
    if os.environ.get("AISSTREAM_KEY"):
        return os.environ["AISSTREAM_KEY"].strip()
    persisted = _win_persisted_env("AISSTREAM_KEY")     # setx'd but not yet inherited
    if persisted:
        return persisted
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ais_key.txt")
    try:
        with open(path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#"):
                    return line
    except OSError:
        pass
    return None


def resolve_aishub_user(args):
    """AISHub member username: --aishub-user, then $AISHUB_USER (setx'd value read
    from the registry too, same as the aisstream key). AISHub is a data-sharing
    POOL - API access is granted to accounts that CONTRIBUTE a feed (aishub.net),
    and the credential is a username, not a password."""
    if args.aishub_user:
        return args.aishub_user.strip()
    if os.environ.get("AISHUB_USER"):
        return os.environ["AISHUB_USER"].strip()
    return _win_persisted_env("AISHUB_USER")


def build_sources(reg, args):
    bbox = None
    if args.bbox:
        try:
            bbox = [float(x) for x in args.bbox.split(",")]
            if len(bbox) != 4:
                bbox = None
        except ValueError:
            bbox = None
    key = resolve_aisstream_key(args)
    hub_user = resolve_aishub_user(args)
    names = [s.strip() for s in args.source.split(",") if s.strip()]
    if "auto" in names:
        # zero-config: the global push feed if a key is set up, else the keyless one -
        # plus aishub alongside if ITS credential is set up (it is poll-and-merge, so
        # it only ever adds coverage). Local receivers are never auto-enabled: an
        # endpoint nobody is feeding would sit in the card as a permanent error.
        # Expanded IN PLACE so "auto,opencpn" means auto's picks PLUS OpenCPN.
        # ⚠ AISHUB RUNS ALONGSIDE THE OTHERS, AND IS PRIMARY AMONG THEM. Andy,
        # 2026-08-25: *"along with other sources but as the primary."* Every
        # enabled feed still merges into the one registry — more coverage is
        # strictly better — but when two of them report the SAME ship, the
        # member feed's position is the one displayed. That is a registry rule,
        # not a source list: see `Registry.PRIORITY`. Dropping the others would
        # have thrown away coverage; leaving them equal would have made the
        # displayed position a coin-toss on whichever wrote last.
        expanded = ["aisstream"] if key else ["digitraffic"]
        if hub_user:
            expanded.append("aishub")
        names = [x for n in names for x in (expanded if n == "auto" else [n])]
        seen = set()
        names = [n for n in names if not (n in seen or seen.add(n))]
        why = (" (aishub is primary)" if hub_user else
               ("" if key else " (no aisstream key found; set $AISSTREAM_KEY for global coverage)"))
        _say("[ais] source 'auto' -> %s%s" % (",".join(names), why))
    out = []
    for n in names:
        if n == "digitraffic":
            out.append(DigitrafficSource(reg))
        elif n == "aisstream":
            if not key:
                _say("[ais] aisstream needs a key (--aisstream-key, $AISSTREAM_KEY, or ais_key.txt); skipping")
                continue
            hb_text = getattr(args, "heartbeat", "") or ""
            hb_name = (getattr(args, "heartbeat_name", "") or "").strip() or None
            hb = _parse_box(hb_text) if hb_text else None
            if hb_text and hb is None:
                _say("[ais] --heartbeat %r is not W,S,E,N - no heartbeat" % hb_text)
            out.append(AisstreamSource(reg, key, bbox=bbox, heartbeat=hb, heartbeat_name=hb_name))
            if hb:
                _say("[ais] heartbeat: %s (%s) - its reports tell a live feed from an empty sea; its vessels are not "
                     "traffic" % (hb_name or "the heartbeat box", ",".join("%.4f" % x for x in hb)))
        elif n == "aishub":
            if not hub_user:
                _say("[ais] aishub needs a member username (--aishub-user or $AISHUB_USER; "
                     "membership requires contributing a feed - aishub.net); skipping")
                continue
            # BOTH TRANSPORTS, STREAM PREFERRED. The stream is live and costs no
            # quota; the poll stands by behind it and takes over the moment it
            # stops — see AishubSource._stream_live. `--aishub-transport` pins
            # one when an operator needs to.
            mode = getattr(args, "aishub_transport", "auto") or "auto"
            stream = None
            if mode in ("auto", "tcp"):
                stream = AishubStreamSource(reg, host=args.aishub_host,
                                            port=args.aishub_port)
                out.append(stream)
            if mode in ("auto", "http"):
                out.append(AishubSource(reg, hub_user, bbox=bbox, stream=stream))
        elif n == "nmea":
            specs = args.nmea or []
            if specs:
                for spec in specs:
                    try:
                        proto, host, port = _parse_nmea_spec(spec)
                    except ValueError as e:
                        _say("[ais] %s; skipping" % e)
                        continue
                    out.append(NmeaSource(reg, host=host, port=port, udp=(proto == "udp"),
                                          label="nmea-%s-%d" % (proto, port)))
            else:
                out.append(NmeaSource(reg, host=args.nmea_host, port=args.nmea_port,
                                      udp=args.nmea_udp))
        elif n == "opencpn":
            out.append(OpencpnSource(reg, host=args.opencpn_host, port=args.opencpn_port))
        else:
            _say("[ais] unknown source '%s' (want auto|digitraffic|aisstream|aishub|nmea|opencpn)" % n)
    return out


# --------------------------------------------------------------------------- #
#  The service's own lines (2026-12-13)                                       #
# --------------------------------------------------------------------------- #
# Every line it says goes through _say: the time in front, flushed. They were print()s with no time, stdout into a
# file is held in a buffer, and a log of 5,636 lines could not say when anything happened - every 'serving' line sat
# directly above a 'stopped', written only at a clean exit. With --log-file (a parent that starts it hands the path)
# each line is APPENDED to the file, opened and closed for the line: a handle a sleep killed cannot leave the log dead
# for the rest of the service's life. A line that cannot be written is never raised into a feed's thread - it is
# COUNTED, and the next line that lands says how many were lost.
LOG_FILE = None                 # --log-file: the path each line is appended to; None - the window (stderr or stdout)
_say_lock = threading.Lock()
_say_lost = 0                   # lines that could not be written since the last that was


def _say(msg, err=True):
    """One line (or a few, a traceback's): the time in front, then to LOG_FILE - or to stderr (stdout with err=False),
    flushed. Never raises."""
    global _say_lost
    with _say_lock:
        stamp = time.strftime("%Y-%m-%d %H:%M:%S ")
        text = stamp + str(msg) + "\n"
        if _say_lost:
            text = "%s[log] %d line(s) before this one could not be written to this log\n" % (stamp, _say_lost) + text
        try:
            if LOG_FILE:
                with open(LOG_FILE, "a", encoding="utf-8", errors="replace") as f:
                    f.write(text)
            else:
                out = sys.stderr if err else sys.stdout
                out.write(text)
                out.flush()
            _say_lost = 0
        except Exception:                   # noqa: BLE001 - a log line never ends a feed
            _say_lost += 1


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
    """Cross-platform: is process `pid` still running? (stdlib only)."""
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
    died (Ctrl+C, hard kill, crash). This keeps an auto-started service from being
    orphaned and squatting the port, on any platform."""
    while True:
        time.sleep(5)
        if not _pid_alive(pid):
            _say("[ais] parent %s gone -> exiting" % pid)
            os._exit(0)


def main():
    ap = argparse.ArgumentParser(description="Open-AIS aggregator queried by the console.")
    ap.add_argument("--parent-pid", type=int, default=0,
                    help="exit automatically when this process (the console) exits")
    ap.add_argument("--source", default="auto",
                    help="auto (default: aisstream if a key is set up, else digitraffic; "
                         "+aishub if $AISHUB_USER is set), or a comma list of "
                         "digitraffic,aisstream,aishub,nmea,opencpn - all enabled sources "
                         "merge into one vessel registry")
    ap.add_argument("--port", type=int, default=DEFAULT_PORT, help="HTTP query port")
    ap.add_argument("--host", default="127.0.0.1", help="HTTP bind host")
    ap.add_argument("--ttl", type=float, default=DEFAULT_TTL,
                    help="drop a vessel unheard this many seconds")
    ap.add_argument("--bbox", default="", help="W,S,E,N area for aisstream subscribe")
    ap.add_argument("--heartbeat", default="", metavar="W,S,E,N",
                    help="a box of busy water near the area, also subscribed to on aisstream: its reports tell a feed "
                         "that is alive from an empty sea, and its vessels are never served as traffic")
    ap.add_argument("--heartbeat-name", default="", metavar="NAME", help="what the heartbeat box is called")
    ap.add_argument("--aisstream-key", default="", help="aisstream.io API key (or $AISSTREAM_KEY)")
    ap.add_argument("--aishub-user", default="",
                    help="AISHub member username (or $AISHUB_USER) for --source aishub")
    ap.add_argument("--nmea", action="append", default=None, metavar="PROTO[:HOST]:PORT",
                    help="an NMEA AIVDM endpoint for --source nmea; repeatable, so several "
                         "receivers merge (udp:10110 binds for AIS-catcher / rtl-ais, "
                         "tcp:host:port connects to a served stream)")
    ap.add_argument("--aishub-transport", default="auto", choices=("auto", "tcp", "http"),
                    help="how to reach AISHub: auto (TCP stream, HTTP poll behind it), "
                         "tcp (stream only), http (poll only). Default auto.")
    ap.add_argument("--aishub-host", default=AishubStreamSource.HOST,
                    help="AISHub stream host (default %s)" % AishubStreamSource.HOST)
    ap.add_argument("--aishub-port", type=int, default=AishubStreamSource.PORT,
                    help="AISHub stream port (default %d)" % AishubStreamSource.PORT)
    ap.add_argument("--nmea-host", default="127.0.0.1", help="NMEA AIVDM source host (legacy single endpoint)")
    ap.add_argument("--nmea-port", type=int, default=10110, help="NMEA AIVDM source port (legacy single endpoint)")
    ap.add_argument("--nmea-udp", action="store_true", help="bind UDP instead of TCP-connect (legacy single endpoint)")
    ap.add_argument("--opencpn-host", default="127.0.0.1",
                    help="OpenCPN NMEA server host for --source opencpn")
    ap.add_argument("--opencpn-port", type=int, default=10110,
                    help="OpenCPN NMEA server port for --source opencpn (its TCP default)")
    ap.add_argument("--log-file", default="", metavar="PATH",
                    help="append this service's lines to PATH, each with its time - the file opened and closed for "
                         "each line, so a handle a sleep killed cannot leave the log dead. Without it, the lines go "
                         "to the window, each with its time")
    args = ap.parse_args()
    if args.log_file:
        global LOG_FILE
        LOG_FILE = args.log_file
        # AND EVERYTHING ELSE PYTHON WRITES - a traceback, a request handler's error - goes the same way: through the
        # handle a parent handed us it would land at that handle's own place in the file, over the lines written since
        sys.stdout = sys.stderr = _SayStream()

    if args.parent_pid:
        threading.Thread(target=_watch_parent, args=(args.parent_pid,), daemon=True).start()

    reg = Registry(ttl=args.ttl)
    sources = build_sources(reg, args)
    if not sources:
        _say("[ais] no sources enabled — nothing to serve. Use --source ...")
        return 2
    for s in sources:
        s.start()

    httpd = ThreadingHTTPServer((args.host, args.port), make_handler(reg, sources))
    httpd.daemon_threads = True
    _say("[ais] serving http://%s:%d/vessels  sources=%s"
         % (args.host, args.port, ",".join(s.name for s in sources)), err=False)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        _say("[ais] stopped", err=False)
    return 0


if __name__ == "__main__":
    sys.exit(main())
