# ASV Simulator — project guide (CLAUDE.md)

Browser-only command-and-control (C2) shore station **and simulator** for a
small-class **survey ASV** (autonomous surface vehicle, ~2 m × 0.75 m, battery,
short surveys in constrained water). Single-file stdlib-Python server
(`asv_console.py`) + one vanilla-JS page (`static/asv.html`), plus a read-only
`static/playback.html` session-review page. No pip, no build step, Python 3
standard library only.

This project is a **sanitized, generic derivative** — it carries no vendor,
model, or proprietary-protocol identity. Keep it that way: do **not** reintroduce
brand names, model numbers, vendor manual citations, or a specific wire-protocol
format. The onboard controller is the generic **VCU (Vehicle Control Unit)**; the
shore link is a generic serial-over-IP control link.

**Where the line falls** (settled 2026-08-01, see the sanitization section): the **sibling
console's identity never appears in code** — it is the thing this derivative is sanitized
from, so refer to it as "the sibling console". A **modeled vessel's name is DATA** and
belongs in `vessels/*.json`; the core may name a profile *id* (`DEFAULT_VESSEL_ID`) because
that is a data key, not branding. Standing check:

`grep -rniP "teledyne|z-?boat(?!_[a-z0-9])" --include=*.py --include=*.html --include=*.js . | grep -v vessels/`

**⚠ THE LOOKAHEAD IS THE DATA-KEY ALLOWANCE, AND THE CHECK WAS WRONG WITHOUT IT
(fixed 2026-08-26).** The rule above has always permitted a profile *id*; the
grep did not, so it reddened on the six `zboat_1800hs` lines in `data_routes.py`
— a check that flags what its own rule allows is one people learn to ignore, and
this one had been ignored long enough that nine REAL prose hits were sitting
behind the noise. `(?!_[a-z0-9])` says: the brand followed by an id tail is a
data key; the brand standing alone is branding. **`-P`, not `-E`** — a negative
lookahead needs PCRE. It still catches a line carrying BOTH, which is why this
is one command rather than a second `grep -v` that would hide such a line.

**⇒ `tests/sanitization.py` RUNS THIS NOW, so this section no longer claims a date.**
The 2026-08-26 grep fix surfaced NINE prose hits the `zboat_1800hs` noise had been
hiding — `static/js/state.js`, `static/asv.html`, and seven in
`tests/survey_card.js` — and they were scrubbed, Andy's call, quotes included.

**⚠⚠ AND BY 2026-09-23 NINE MORE HAD DRIFTED BACK**, in seven different files,
every one from a commit AFTER that scrub, and **one of them baked into the shipped
technical manual `.docx`** — where the same entry said *"It is deliberately NOT the
small-class boat"* two clauses after naming the vendor. This section had said
*"IT IS CLEAN AS OF 2026-08-26"* throughout. **A dated claim beside a check nobody
runs is not a check; it is a date.** The suite checks the code, the GENERATED
DOCUMENTS (which is what an outsider is handed), and that these notes still name the
sibling — that last one is the positive control, and if it ever reads zero then either
the notes were scrubbed by mistake or the pattern has stopped matching anything.

**⚠ A QUOTATION IS ALTERED IN BRACKETS, NEVER SILENTLY.** Four of them quoted
him verbatim, and the replacement reads *"for the [small-class boat] this would
be fine"* with a line beside it saying the brackets are a substitution.
Reworded without saying so, a quotation stops being evidence of what was
actually asked for — which is the only reason to keep quoting him at all.

**⇒ THE HOUSE WORD IS "the small-class boat"**, matching `vessels/*.json`'s own
`"class": "small survey ASV"`. Where a check wants to name the thing exactly,
the PROFILE ID is the sanitized way to do it and the grep now permits it:
`17b`'s detail line reads `drix08=80 zboat_1800hs=0`.

**⚠ IT USED TO BE TRUE THAT NOTHING RAN THIS.** It lived here as prose, so it was a
check only when somebody typed it — which is how it stayed wrong, twice. The hook globs
`tests/*.py`, so `tests/sanitization.py` has run every commit since the day it was
written.

**The rule is scoped to CODE.** THIS FILE deliberately names the sibling and its path — a
maintainer has to be able to find it — which is why the check above filters by source
extension. Don't "finish the job" by scrubbing the maintainer notes.

## Where things stand (2027-01-02)

- **Phase 0: everything runs against the simulator.** The real link refuses to actuate until the boat's control
  protocol is captured: a live session recorded between the boat and its existing control software.
- **The outstanding-issues plan of 2026-12-11** (its steps are the newest entries of `HANDOFF_ARCHIVE.md`): steps 1-8
  landed on master - the way home, vessel files, a chase and the way in, reliability, the end legs, survey imports
  and polish, housekeeping (this file cut to a guide, its history moved to the archive) - and a stand-down fix found
  staged and never committed in an old worktree. **Step 8, the read-only port and the login**: `--view [HOST:]PORT`
  shows the boat to other PCs and takes no command, Stop and E-STOP included; `--login`, and any `--host` that is not
  this PC's own, asks for the password set with `--set-password`. It is plain HTTP: across a network that is not
  wholly the operator's, reach the console through a VPN or an encrypted tunnel. The page has no Log out button
  yet (a login ends after 12 h unused, at a restart, or at `POST /logout`). **Step 9 is parked, waiting on
  others**: the protocol capture, where the Ask-the-manuals model runs, and water trials to check the simulator
  against the boat.
- **The mission's tide under the chart's compass rose** (2026-12-15, the newest entries of `HANDOFF_ARCHIVE.md`): the
  Survey Window's strip for the whole mission, a dot at its start and its end, and since 2026-12-16 the boat's own at now
  in her icon's color; display only (`roseTideTick`, `tests/survey_window.js` 13-13h). A mission longer than the curve's
  three days starts 1.5 h in from its left (2026-12-19, 13g2); it had drawn the three days before the start.
- **The plan of 2026-12-12, from a review of that day's passage** (nine steps, listed in `HANDOFF_ARCHIVE.md`'s
  entry for its step 1; what changed in the plan since is in the entries after it). **Step 1, the recorder survives
  and says when it is not recording**: a write that is refused no longer ends the recording - the console opens the
  file again by itself, holds what happens meanwhile, writes it late and marks the span with one `log_gap` record; the
  page says NOT RECORDING in red (a pill, and a bar in the ALERTS card); and the start after a recording that was cut
  short says so (`tests/log_survives.py`, `tests/rec_pill.js`). **Step 2, the guard keeps watch over an empty
  chart**: a whole chart read that found nothing to keep out of is a model, so the guard watches the traffic in open
  water and commands are planned there, held to the water read as they are near a coast; a model that built nothing
  from features that should be keep-outs is NOT trusted; every `run_end` carries `guard_s`, the run's seconds by the
  guard's rung; the page says GUARD OFF in red while a run is in progress with no model
  (`tests/guard_open_water.js`). **Step 3, the PC held awake while she runs, and a sleep recorded**: the console holds
  the PC it runs on awake while she is armed (the display too while a run is in progress) and lets go at disarm; it
  records every sleep or stall of that PC (`host_gap`), its power (`host_power`) and what it holds (`host_awake`), reads
  what the lid and the power button do and changes neither; the page says NOT KEPT AWAKE and ON BATTERY while she is
  armed and one banner at a wake, and the stand-down names a sleep (`tests/host_watch.py`, `tests/host_page.js`).
  Keep-awake stops only the idle timer: the lid, the power button and Windows' hibernate at critical battery still
  sleep the PC. The real sleep is the operator's to check (the operations manual's pre-mission checklist).
  **Step 4, every order says who gave it**: every command the page sends names its source in two request headers -
  `X-ASV-Src` (operator, or the console's own: governor, guard, passage, chain, fuel, ais, hold, lock, grant, resume,
  resend) and `X-ASV-Why` (a reason) - recorded on the command record as `src` / `why` and never acted on; an order with
  none is "unknown", never operator. Leaving rest no longer reads as the end of a guard slow-down (no second speed
  order nobody gave), and a passage section's Transit note says what happens at its end (`tests/command_source.js`).
  **Step 7, the chart image check split along the route, not skipped**: the planning's wider reads go along a path,
  an operator's Go-To / RTH / Transit / Set Home too large for one box along its straight line, the ends first under
  the 16-box cap, a 30 s budget between boxes, a Stop ends the reading, and unread water is a list the readout and
  one COMPARED IN PART banner say (`tests/ink_reads.js`, `tests/chart_ink.js`).
  **From step 4 on, two steps land in one commit** (the operator's word, 2026-12-13): 4 with 7, 5 with 6, 8 with 9; and
  mutation testing is spent on behavior, the words an operator reads held by one exact list each.
  **Step 5, leaving a hold, turn first** (S1): from rest onto a new first leg she is held at her slowest speed
  making way until her bow is within 30 degrees of the follower's own aim, or a clock of 180 / turn rate + settle
  + 5 s runs out (`tests/start_swing.js`); **and the plan's harbor speed** (S2, off until set; on the Engineering card since 2026-12-24): Route rules' Harbor
  kn rings the passage's departure and each port or home end it stops at, a ceiling for the governor, its fuel and
  time charged (`tests/harbor_speed.js`). **Step 6, vessels under way**: the traffic service takes a position only
  from a position report and ages it from the report's own time where a feed gives one; a vessel at 2 kn or more
  on a fix over 60 s old is NOT PLACED, said on the card's new age column, the chart, the guard bar and the note;
  the closest-approach advisory and encounter records are PARKED until a receiver is fitted.
  **Step 9**: a ship ROC read from the file comes up held (Confirm starts her), and the speed-up law is in the vessel
  file, every hull at today's 1.5 kn/s, unmeasured (its measured values, and turn rate with speed, PARKED until the
  operator says his logged sessions may be read).
  **Step 8, landed with 9**: what the console says on its window also goes to `logs/console.log`, each line timed,
  and the traffic service's and the GPS simulator's logs are timed and survive a sleep (`tests/console_log.py`); a
  passage records its progress every five minutes and at each section (`client:passage_progress`); and the minute's
  load is recorded - the console's loop and CPU (`host_load`) and the page's frames and long tasks (`client:perf`),
  a playback row for a bad minute.
  **Step 5's S3, landed with 8 and 9**: Route rules' End wait (minutes, 0 off) holds her at the end of a Go-To, a
  Transit or a passage's arrival before End of plan's RTH sends her home, timed on the console's clock and never
  restarted by a reload, a take-over or the guard's hold (`tests/end_wait.js`). **Every step of the plan has landed.**
  The six decisions in step 1's entry were taken by best recommendation, on the operator's word to carry on without
  him; each is one line to change, and his to change.
- **2026-12-14: a click on a survey area's first corner closes it** - the press had grabbed the corner to drag it, so the
  closing test never ran (`tests/survey_area.js` 11-11d).
- **2026-12-14: charts beyond NOAA's, where no NOAA ENC covers the water** (the operator's word: "ALWAYS default to the
  NOAA ENC"). `world_cells.py`: the Dutch and German Inland ENCs, two bands after every one of NOAA's and the Corps', in
  sets fetched when a box reaches one of their cells (`data/world`), kept in `charts/world`; marked NOT A NOAA ENC on the
  page and in the record (`static/js/chartsource.js`). No US tide level on their depths; 0.5 m off those below a mean level
  (`tests/world_cells.py`, `tests/chart_source.js`). NGA's public ENCs are in NOAA's catalog and always were read. The
  S-57 reader's three faults found with them are mended, so every kept cell and tile is read again once. **Norway**
  (`norway_depths.py`) is depth data, not a chart: no bridges, lines, cables, wrecks or channels in it, and its publisher
  does not approve it for navigation - the page says both (`tests/norway_depths.py`). The drawing of any of them stops at
  the box it was read for.
- **2026-12-14: three checks no longer fail for reasons of their own** - `stream_fusion.py` 20 read the operator's cached
  forecast, `console_log.py` 9 and `enc_acquire.py` 5 raced a clock (and `currents.py` 9 a forecast loading between its
  two reads, 2026-12-16; `state_dir.py` 2b, `supervisor.py` 10 and `target_record.py` 27h the recorder's writer thread,
  2026-12-27: a post is answered before its line is in the file; `reading_age.py` 13h, 2026-12-27: a monitor whose thread
  starts late reads twice for its first fix; `live_speed.py` 5, 2026-12-28: the day's own wind held her under the speed she
  was told, so its console is becalmed, as `run_link_control.py`'s is). A check waits for the thing it asks about, and a
  suite gets folders of its own, the forecast's (`currents.CACHE`) included.
- **2026-12-14: every Reset and every move starts the live readings over** (the operator's word). `Engine.connect` tells the
  water level, the weather, the water density and the current where each new simulator is put down (`put_down`): read at
  once, the poll from zero, and what was read in other water dropped there and then; the same water's stands until the new
  reading lands. Her passes by the simulator's buoys start over with the boat (`tests/reading_age.py` 13p-13w,
  `tests/run_link_control.py` 25, `tests/sim_buoys.py` 4i-4n).
- **2026-12-16: the guard no longer traps her at the end of a plan** (an Eastport mission). The first frame of a Go-To, a
  return or a transit is judged along the route just sent, read off the frame (`routeAboard`), not along her course of that
  instant; and a charted way round begun inside the keep-clear buffer is let take her out of it at the slow speed
  (`leavingBuffer`, `projectRoute`'s `opts.leave`). No clearance changed (`tests/ais_avoid.js` 35-35h,
  `tests/clearance_guard.js` 19h-19k).
- **2026-12-16: a charted hold with no way round carries on by itself** (the operator's word: "Let her resume"). On station,
  the way round refused, she goes on with the kept plan at LOW once it reads clear from where she lies for 4 s
  (`aisReturnChartTick`, `heldLowBlock`): no override, the guard's own slow-down until she is 12 lengths away, one try per
  place until the operator's next command. After an escape, or held again at that place, she waits for an order;
  and since 2026-12-17 (the operator's word: "Wait for the feed") she waits while the AIS model is stale or torn (36m)
  (`tests/ais_avoid.js` 36-36l).
- **2026-12-16: a refusal reaches whoever is refused.** A POST answered with its body unread (no login, the read-only port, another
  site) could lose its answer to a connection reset; `Handler.finish` closes it in two steps now (`body_unread`,
  `tests/console_access.py` 26-27). It had been a suite that failed now and then.
- **2026-12-18: the line direction of shortest total path, and Auto or Manual for the spacing and the direction** (the
  operator's words are in the archive's entry). The Survey tab's Shortest turns a bounded area's lines to the direction
  `static/js/linedirection.js` estimates to be the shortest after Punch Out's cuts, with water left uncovered charged at
  twice its line; it stands like Auto spacing, is off until chosen, and leaves a direction he set alone. An estimate for
  ranking: Punch Out makes the plan (`dirShortestAsk`, `setSpacingAuto`, `tests/line_direction.js`).
- **2026-12-18: Inverted runs the whole pattern in reverse, with or without a punch** (the Survey tab's Backwards,
  renamed at the operator's word). The box dropped the punch on the card and made none, and a drawing added without a
  punch was committed forwards while recorded as reversed. A standing punch is made again now (`invertChanged`), and
  `patternWaypoints` inverts an un-punched drawing; the saved key is still `settings.reverse`
  (`tests/survey_table.js` 25b-25e). **The card's drawing shows the way it will be run**, punched or not: a solid ring
  at its start, a dashed ring at its end, an arrowhead on each run (`drawPatDirection`, read off `patternWaypoints`;
  25f-25j).
- **2026-12-20: two faults an overnight watch of a run found.** The guard read clear for hours on an AIS feed that was
  connected and sending nothing: a run now stands an amber TRAFFIC NOT WATCHED bar, and the silence is in the
  `guard_level` (`traffic`) and `ais_model` (`silent`) records; it is said, and commands nothing (`trafficSilent`,
  `trafficSay`, `tests/ais_stall.js` 6-7). And a boat moved out of the forecast's cached box read no current until NOAA's
  next cycle: the same cycle fetched again for her new water is read now (`CurrentsMonitor._cycle_file`,
  `tests/currents.py` 6f).
- **2026-12-21: the AIS silence escalated, notify only** (item 3 of the corrective plan of 2026-12-21; the operator's words
  are in the archive's entry; merged to master from `feat/ais-silence-escalation` at his word). After 15 min of TRAFFIC NOT
  WATCHED one banner tells the operator, and a note says when the feed is heard again; nothing is commanded
  (`trafficNotice`, `TRAFFIC_NOTIFY_MS`, `tests/ais_stall.js` 8-10). Silence is the feed's: an empty range with reports
  arriving is a clear sea, and the empty card says the feed was heard (`aisFeedHeard`). A heartbeat box of busy water near
  the operating area (`--ais-heartbeat`, default the nearest of `AIS_HEARTBEATS`) keeps a live feed from reading silent;
  its vessels never reach the registry (`AisstreamSource._sort`). A stall's reconnects wait 60 s doubling to 15 min,
  reset by a vessel report (`stall_wait`, `tests/ais_stall.py` 7-9, `tests/ais_restart.py` 10b).
- **2026-12-21: a recorder a reader cannot stall** (item 4 of the corrective plan of 2026-12-21; merged to
  master from `feat/recorder-thread-roll` at his word). A caller only hands its record to a bounded queue; one
  writer thread (`log-writer`) writes it, so a copy of the open file holds the writer, never the loop. A full queue loses and counts,
  says NOT RECORDING meanwhile and one `log_gap` after (`QUEUE_B`, `QUEUE_WHY`). The log rolls each hour of the session:
  `asv_<id>.jsonl`, then `asv_<id>.part002.jsonl` and on (`ROLL_S`, `log_part_name`), and every reader reads a session
  in parts as one (`log_sessions`, `safe_log_parts`, `_parts_tail`). `close()` drains the queue (`tests/log_writer.py`).
- **2026-12-21: the preflight at Start** (item 1 of the corrective plan of 2026-12-21; merged to master from
  `feat/preflight-at-start` at his word). Start asks first when HOME is open water, the plan needs more than one
  sortie, or a ROC is on land or off the chart, and says when the low-fuel return fires, day or night; Confirm starts
  her, Cancel sends nothing (`static/js/preflight.js`, `startRun` / `preflightAsk`, `tests/preflight_start.js`).
- **2026-12-21: Punch Out for a survey area wider than one chart read** (item 2 of the corrective plan of 2026-12-21;
  merged to master from `feat/punch-out-chart-tiles` at his word). Where
  the read Punch Out asks would be wider than 2.0° - the area itself, or an area offshore joined to the model's water
  round the dock - the chart is read over the survey area in boxes of 2.0° or less, 4 at most, for the punch alone, and
  every line is trimmed against every box; the keep-out model is left as it is. A box that cannot be read ends the
  punch NOT trimmed, said under the card while the drawing lies there; a survey added without a punch whose lines span
  more than 2.0° says ⚠ not trimmed on its row and Upload refuses it. Upload still reads the model as one box, so a
  plan wider than 2.0° is refused there (`static/js/punchboxes.js`, `punchChartOwn`, `untrimmedRefusal`,
  `tests/punch_boxes.js`).
- **2026-12-21: a large survey area cut into tiles of one tank each** (the operator's words are in the archive's
  entry; merged to master from `feat/survey-tiles` at his word). The Area row's Tile cuts the bounded area
  on the card into the fewest tiles she can leave HOME for, survey and come home from on one tank (10% in hand beyond
  the reserve, 600 lines, half the route limit's waypoints, 200 tiles at most), in bands of whole lines cut across where that makes fewer tiles: rectangles laid to the lines. **A
  tile keeps the line direction it was cut at** (2026-12-24: `tile.dir` / `dir_lat`, `bearingAtLat`, `tileDirOnCard`;
  `areaLoad` lays its lines at it, Shortest is refused for a tile, Tile is refused while Shortest searches; 3n-3p,
  6s-6v, `tests/line_direction.js` 16t). The rows-only cut of 2026-12-23 was a misreading and is reverted (`2a7596f`, merged); the tiles are
  rows of the area list (shown on the Tiles card alone since 2026-12-24), ordered like any, numbered in the order they are listed (row 1 is tile 1) with each number
  written on the chart in the middle of its tile (2026-12-23, `drawAreaList`, 6o-6r), **an arrow joining each tile to
  the tile listed next** (2026-12-24, `tileRunLeg`, 6w-6z). A survey added from a tile is
  marked `sortie: true`, and Upload sends one
  sortie at a time (`static/js/surveytiles.js`, `tileAreaAsked`, `tilesToList`, `sortieSplit`,
  `tests/survey_tiles.js`, `tests/pause_resume.js` 1s2-1s6). An estimate in still water: Punch Out makes each plan.
- **2026-12-23: the Tiles card** (the operator's word: the tile steps were "complex and confusing"). `#tilesPanel`, the
  `TILES` button, opened by a tiling: every tile in the order listed with where it stands, and ONE step to take next
  in a sentence and a button - Plan all tiles, Upload tile N, Start tile N, with End of plan set to RTH first. The
  order listed is the order flown. It sends nothing of its own: the page's `punchNow` / `commitPattern`, `doUpload`
  from the tile's survey and `startRun`; a tile whose punch was refused or did not finish is never added
  (`static/js/tilecard.js`, `renderTilesCard`, `tileRunNow`, `tilesPlanAll`, `tests/tile_card.js`).
- **2026-12-22: a long leg between two lines is flown as a transit** (item 17 of the corrective plan of 2026-12-21;
  the operator's words are in the archive's entry; merged to master from `feat/long-connector-transit` at his
  word). A leg of a reversal longer than 1,000 m - the straight between a staggered reversal's two arcs, or the one leg that joins two
  line ends on a drawing added without a punch - is flown at the Transit speed while she is on it; the arcs stay the
  turn's, the record stays one turn record, and a slow-radius reversal is flown at LOW throughout (`turnLegLong`,
  `LONG_CONNECTOR_M`, `routeSpeedKeys`, `committedRoleLengths`, `tests/survey_transit_roles.js` 18-18h). The Transit
  speed itself is the operator's setting.
- **2026-12-23: Notices to Mariners is a card of its own** (the operator's word: "Move Notice to Mariners to a new
  card"). `#ntmCard`, out of the Alerts card: mirrored to the controls window, wrapped, resized and dragged like the
  others, shown once the console answers and hidden while the source is off. Its × closes it and the NOTICES pill, with
  the count listed, brings it back; the choice is kept and a closed card stops nothing ("Add a close button to the
  card"). The matching and the console's side are as they were (`renderNtm`, `ntmSetClosed`, `UI_BUTTON_ROOTS`,
  `tests/ntm_alert.js` 7-8f).
- **2026-12-24: the AIS chip works in the controls window.** A click on it there did nothing and the Alerts card lay
  over it: it is named in `UI_BUTTON_ROOTS` beside the NOTICES pill, and stands under that pill, left of the first card
  (`tests/ui_split.js` 24-24b).
- **2026-12-24: a survey any distance away** (the operator's word: "the goto or transit or passage mode should be
  selected"; merged to master from `feat/far-survey-passage` at his word). Upload of a plan that starts
  more than 50 km from her no longer refuses on a diesel hull: it plans the way there as a passage and stages it, Start
  asks once and sails it, and at the arrival the console uploads the plan and starts it, asking nobody
  (`mission.passage.then`). A tide risk or no keep-out model at the arrival is never answered for him: not uploaded,
  said, and she holds. A battery hull is refused as before, with the reason (`static/js/outbound.js`,
  `uploadByPassage`, `outboundStart`, `outboundArrive`, `tests/far_survey.js`, `tests/pause_resume.js` 1c5-1c10).
- **2026-12-24: GUI cleaning** (the operator's four-part word is in the archive's entry; merged to master from
  `feat/gui-cleaning` at his word). **The tiles are listed on the Tiles card alone**: the
  list under the Area row holds the areas that are not tiles, and the card opens by itself - an area tiled, a tile on
  the Survey tab's card, an area too large for one sortie (its step is then Tile the area) - and closes again if the
  page opened it (`tilesCardWanted`, `tileNeedCheck`, `tilesCardSettle`, `tests/tile_card.js` 10d-11k). **Two cards**:
  NAVIGATION (`#navCard`: SOG, HDG, COG, Pitch, Roll, Set / crab) and ENGINEERING (`#engCard`: the energy pill, Shaft,
  Fuel, RTH point, and the speeds - Survey, Turn, Transit, No-wake, Harbor kn and Harbor m - set nowhere else but the
  survey speed, on the Survey card too since 2026-12-27). Every
  element kept its id; the top bar's readouts are POS, HOME, WPT, UNITS and TIME. NAV and ENG show and hide them,
  and with a controls window open each stays on the chart until sent with TO CONTROLS (`STATUS_CARDS`,
  `statusCardWhere`, `engBtnState`, `tests/status_cards.js`). **A chart tile that has not come**: the console answers
  a tile request within 2 s (503 with why) and reads on behind on 6 threads, a slow tile no longer marks NOAA down,
  and the page asks again and shows the coarser chart meanwhile (`tile_for_page`, `static/js/maptiles.js`,
  `tests/tile_route.py`, `tests/map_tiles.js`).
- **2026-12-25: the rudder angle, the status bar on one line, and the Notices card found again** (the operator's three
  messages are in the archive's entry; merged to master from `feat/nav-rudder` at his word). **Rudder** on the
  Navigation card: whole degrees and the side, from the frame's `rudder_deg` - in the simulator the share of her turn
  rate in use
  (`SimVcu._steer`), of the vessel file's optional `maneuvering.rudder.max_deg` (35, 35, 35 and 30 degrees, none
  measured); `--` with no limit (`rudderSay`, `tests/rudder_angle.py`, `tests/status_cards.js` 1b). **The status bar is
  one line where the window holds its two groups** and two lines otherwise, the readouts packed from the right on
  either. It needed about 1,720 px then, and was cut to hold a 1,536 px screen on 2026-12-26 (below).
  **The `NTM` chip** in the button column shows and hides the Notices card, lit, amber or dim as the card stands
  (`ntmBtnPressed`, `tests/ntm_alert.js` 9-9d). The card had been buried in the controls window under the two new
  cards: **there the card last touched is in front now**, and a chip pressed for a covered card raises it instead of
  closing it (`uiCardFront`, `uiChipFronts`, `tests/ui_split.js` 26-26f).
- **2026-12-25: an area may be cut into 200 tiles, and the refusal past that says why** (the operator: Tile refused a
  bounded area with "it takes about 23 tanks as it stands"; nothing was wrong with the fuel).
  The area lay 75 to 185 km from HOME, so each sortie spent 31% to 54% of its fuel on the way out and back and the 23
  tanks of lines took 82 to 129 tiles, past the old cap of 100. `TILING.MAX_TILES` is 200, the area list's own size,
  and the refusal gives the lines' tanks and the way's share (`workShare`, `nearShare`, `farShare`,
  `tests/survey_tiles.js` 3i-3i2, 5e).
- **2026-12-25: tiles that each fill a tank, larger near HOME** (the operator's words are in the archive's entry). An
  even grid is sized by its farthest tile; `fillTiles` sizes each band of whole lines by its own distance from HOME
  (`squareSideM`) and runs each tile along the band as far as one sortie reaches. It is tried first, the even grid is
  searched for no more tiles, and of two cuts of as many the squarer is taken (`squareness`; `plan.cut` is "fill" or
  "grid"). His area: 54 tiles where the grid made 82 to 126 (`tests/survey_tiles.js` 3r-3r11).
- **2026-12-25: tiles sized for a HOME that has moved, and Run all tiles** (the operator's words are in the archive's
  entry; merged to master from `feat/tiles-run-all` at his word). A session cut nine tiles from a HOME 183 km off, moved her to the area 43 s later, and flew tiles of a third
  of a tank. A tile now carries the HOME it was sized for (`tile.home_lat` / `home_lon`) and the row it was cut from
  (`from`; an area drawn is kept as the row `whole`); once HOME has moved by 2% of a sortie's fuel out and back the
  Tiles card says so first and offers Tile again (`tilesStaleNow`, `tilesAgainAsked`, `homeMovedShare`). A line's
  waypoints are counted with its turn's points (`lineWpts`: the count was 2 a line where the plan held 137). **Run all
  tiles**, on the card, off until turned on behind one question: she at HOME, armed, with the next tile's fuel, a 60 s
  count, then that tile uploaded and started as the console's own (`chain`); a Stop, Pause, Hold or E-STOP, a part
  surveyed tile, a refused send or a reload turns it off (`tileAutoStep`, `tileAutoTick`, `tileAutoSend`,
  `tests/tile_card.js` 12-12n, `tests/survey_tiles.js` 13-13g).
- **2026-12-25: a review of bounded survey planning, and its step 1** (`docs/survey-planning-review-2026-12-25.md`: about
  60 findings and a plan of six steps; the operator's direction for step 4 is a Survey card of its own, with Go-To,
  Transit and Passage left together). **Step 1, Run all tiles made safe**: she is at rest only holding at the end of a
  way she was sent (`TILE_REST_BEHAVIORS`); held by the guard, an escape, a Hold or a passage nothing is sent
  (`tileRunNow`'s `held`); the count is dropped on every pass that does not count it; a stop or an E-STOP seen on the
  frame turns it off, whoever gave it (`cut`, `estop`); it waits for another command in hand; and a tile past 50 km
  turns it off in words (`tests/tile_card.js` 12o-12t; merged to master at his word).
- **2026-12-25: the review's step 2, nothing lost without a word** (`e15e1e9`; merged to master from
  `fix/nothing-lost-silently` at his word). **A save that is not kept stands and is sent again**: a red PLAN NOT SAVED pill and a bar on
  the ALERTS card, a retry every 5 s, and a plan loaded again (TAKE OVER) saves again; each save names itself
  (`save_id`, kept with the plan) so a save whose answer was lost is not taken for another window's
  (`planSaveSay`, `missionConflictOurs`, `tests/plan_save.js` 15-15e, `tests/mission_store.py` 24). **A pattern moved
  while the model reads its chart is punched again** as it lies, and a reset of the pattern takes down the pattern's
  own banner and no other warning (`tests/punch_boxes.js` 8a2-8a3). **A press that discards work on the Survey card
  asks first and names what goes**, by one rule (`cardLoses`, `cardAreaKept`): Clear, a one-area import, Reset over a
  punch or an edit, an edit over an area nothing else holds, CLR PLAN; Punch all and Inverted put the card's area back
  as it was (`tests/boundary_file.js` 10-10d, `tests/survey_table.js` 9f-9h, `tests/plan_save.js` 10b). A change of
  Spacing, Direction, Align, Max depth or the window, a handle drag and the Pattern / Bounded switch still drop a
  punch unasked: his to change.
- **2026-12-26: the review's step 3, tiles that keep their record** (`20cd69a`; merged to master from
  `fix/tiles-keep-record` at his word). **Which lines are run is kept on the console**, beside the plan (`mission.json.coverage.json`,
  `GET` / `POST /api/coverage`, `cov_rev` on every frame): a page's stretches are joined to what is held, a browser's
  old record goes to a console that holds none, and a console that does not answer is said, the record kept in the
  browser and sent again (`save_coverage`, `covSend`, `covLoad`, `covTick`; `tests/coverage_store.py`,
  `tests/coverage_record.js`). **A survey marked by hand**: Mark surveyed and Mark not surveyed on a tile's row, Mark
  done on the survey table, asked first, refused under way (`markSurvey`, `tileMarks`, `tests/tile_card.js` 13-13f).
  **Tile again** counts only the rows it keeps and offers to remove the old cut's surveys never flown
  (`oldCutSurveysAsked`); the same file imported again keeps its tiles; **Upload on the command bar** passes the
  surveyed tiles by (`sortieNext`, `tests/pause_resume.js` 1s7-1s9); Plan all tiles lays a pattern for a tile on the
  card that has none; the lines record is written at each pause with lines run since the last (`logLinesIfRun`;
  `tests/survey_tiles.js` 4c-4e, 14-14f).
- **2026-12-26: the review's step 4 begun, the Survey card** (the operator: "Perhaps survey functionality should be
  separate card from other path planning. Go to, transit and passage belong together"; a mock-up shown, then "Build
  this layout"; `e182211`, merged to master from `feat/survey-card` at his word). `#surveyPanel`, the `SURV` chip: the Survey, Search and Waypoints
  tabs, every control's id kept, nothing changed in what a control does. `#pathPanel` keeps Transit, Passage and
  Go-To, Route rules, end of plan and the plan's foot. **A card shows the tab last chosen on it and has its own Draw
  and fold; the chart still draws for one tab** (`PATH_CARDS`, `pathCardOf`, `pathCardTab`, `pathDraw(card)`,
  `setSurveyCard`). The Survey tab is in the order worked: 1 Area, 2 Lines, Lead and turns, 3 Limits (Max depth, and
  `#sv_limits_note` naming the Min depth and Buffer in force and where they are set), Survey window,
  4 Punch Out, 5 Add to plan, the survey table last; Lead and turns and the Survey window start folded. The Survey card has the panels' own place at the left edge and
  the Path planning card stands right of it (290 px); the ROC and Tiles cards open clear of both. Every `#pathPanel`
  CSS rule has a `#surveyPanel` twin on the next line (`tests/path_card.js` 1f-1g, 2h-2j, 13, 14b,
  `tests/nogo_key.js` 6).
- **2026-12-26: the Survey card's steps strip** (the operator: "Start the steps strip"; `55c278a`, merged to master from
  `feat/survey-steps` at his word). At the top of the Survey tab, six chips - Area, Lines, Limits, Punch Out, Add to plan, Upload - each done,
  todo or the step to take, with ONE sentence and ONE button. `static/js/surveysteps.js` is pure (`surveyStepNow`,
  `surveySteps`, `cardHolds`); the page's `surveyStepsNow` reads how things stand, `renderSurveySteps` writes on
  change, and `surveyStepAct` presses the card's own control (Draw, the Punch Out and Add to plan buttons, Tile,
  `doUpload`, `startRun`), so Upload and Start can be pressed on the card behind the command bar's gates. The order
  of `surveyStepNow`'s cases is the behavior (`tests/survey_steps.js`, its check 6 the one list of its sentences).
- **2026-12-26: the status bar cut to one line on a 1,536 px screen** (the operator, asked whether to cut its content
  until it fits: "Yes, cut it to one line"; `53776d1`, merged to master from `feat/status-bar-one-line` at his word).
  Out of the bar: its name ("ASV Status"), the POS, UNITS and TIME labels (each pill's tooltip names it, and the
  manuals say "the units pill"), the pickers' width (the port's 127 px, the vessel's 183 px, an ellipsis where a name
  is cut) and 2 px from each side of every pill and from every gap. It is 1,474 px on a page just opened, 1,488 with a
  controls window open and 1,531 with its cards brought to the chart, where a page just opened had been 1,837. A
  warning up at 1,536 px still moves the readouts down a line. `tests/status_bar.js` 1b adds the bar up from the
  page's own rules, so a rule that widens it fails there; 1c holds the pickers. **With it, a check that failed on
  master**: `tests/chart_ink.js` 12b counted 11,000 characters into `punchOut`, which since `e15e1e9` reached the call
  it looks for where the page has LF line ends and stopped 80 short where it has CRLF, as git checks it out on this
  PC. It reads the whole function now.
- **2026-12-26: the Survey card's Kind row** (the operator: "Start the Kind row"; `670bcd3` and `74e1418`, merged to
  master from `feat/survey-kind` at his word, by `3e665fa`). `#sv_kindrow`: Kind, then Bounded, Pattern and Search in
  place of the Survey and Search tabs and the switch inside section 1 (`#pp_tab_survey` and `#sv_moderow` are gone; the
  three buttons kept their ids). `surveyKind` sets `surveyBounded` FIRST and then selects the `survey` tab, so an empty
  card brought to the chart arms it for that kind.
  Waypoints is a button on the card's head and goes back to what the card showed before (`surveyWptToggle`,
  `svKindBack`). While Search or Waypoints shows, the survey's own kind is outlined: that press only goes back, the
  other one changes the kind (`renderSurveyKind`, run from `updatePatReadout` too, so the row follows a loaded plan).
  The tab names in the code and the stored keys are unchanged (`tests/path_card.js` 1h-1p, 14c; that a plan load
  writes the row, `tests/plan_save.js` 5b2). **A titled control inside a titled one**, a button on a card's head, shows
  its own tip (`tipOuter`, `tests/ui_tooltips.js` 7b, 19-19k, 20).
- **2026-12-27: the survey speed on the Survey card** (the operator, asked whether to start on it next: "Yes";
  `bdfc0f7`, merged to master from `feat/survey-kn` at his word). `#sv_spd_survey`, in 3 Limits under Max depth: ONE setting with
  the Engineering card's `#sp_spd_survey`, the whole plan's survey speed. `SPEED_SELECTS` lists every speed field with
  its role, all bound to `setRoleSpeed`, and `updateSpeedNote` is the one place that writes them, so nothing may find a
  field by its role. It is live: a change punches a standing punch again and is ordered on the lines she is running,
  and the note under it says so while she is under way on the survey (`surveySpeedSay`; `tests/speed_knots.js` 3e-3g,
  `tests/path_card.js` 13c, `tests/survey_steps.js` 3e, 4f, 5e). **A card in the controls window no longer stands still
  while one of its fields has the focus**: a pick leaves the focus on its list, so after a speed picked there the
  Engineering card's fuel and shaft waited for the next click in that window. It is patched around the field, which is
  never written over, except a list left for the other window (`uiKeeps`, `applyUISync`, `tests/ui_tooltips.js`
  18b-18g).
- **2026-12-27: the Survey card kept through a reload** (S7; the operator, asked whether to start on it: "Yes, start on
  the reload fix"; `fdbe8f2`, merged to master from `feat/pattern-reload` at his word). The pattern, its settings, the runs struck off and the Punch Out
  are kept by the console, beside the plan and never in it (`mission.json.card.json`, `mission.json.card-punch.json`,
  `GET` / `POST /api/card`, `save_card`), and put back when the page opens or comes into charge (`cardTick`, `cardNow`,
  `cardPutBack`; `static/js/cardkeep.js` is pure). **The punch comes back as it was made**, never made again, and only
  where nothing it was cut by has changed (`cardStand`, `standChange`): **a new thing a punch is cut by belongs in
  `cardStand`, and a new page variable that a pattern or a punch sets in `cardNow` and `cardPutBack`.** Otherwise the
  note and Add to plan say why (`patGone`, `goneRefusal`). Only the window in charge writes, and work in a window is never
  replaced by an older copy (`cardWorked`). Not kept: one corner alone, a Search datum, a clearing's standoff. **A console
  that has not read its tide station yet moves no water** (`waterUnread`, `levelBeforeRead`): each restart had thrown the
  punch away (`tests/card_keep.js`, `tests/card_store.py`).
  **Still to come in step 4**: Edit lines, S9, S1 and one word for one thing. Steps 5 and 6 wait on his word.
- **2026-12-27: she keeps to the line of a long leg** (the operator, told of it: "Fix the steering"; `99b75cd`,
  merged to master from `fix/long-line-steering` at his word). The simulator measured a leg with one map scale and her place on it with another. On a
  25.7 km diagonal line she rode up to 14 m to one side: past the 5 m Buffer, and by its end past the 16 m within which
  the page counts a line as run on this hull, so the last kilometer of some long lines is missing from the record. And at the
  end of a line run away from the equator, from about 20 km up, she circled a point up to 22 m short of the waypoint until a
  current took her past it. **Pause, then Resume, frees her on a console still running the old steering.**
  `leg_place` measures a leg with one scale, and **a leg is the line straight in latitude and longitude**, as the page
  draws and checks it (`SimVcu.tick`, `tests/long_leg.py`). A record made before this keeps its gaps: mark the survey
  done, or run those ends again. **For the real link**: a controller that sails great circles is 13 m off such a line at
  25.7 km and 70 m at 60 km; a waypoint every 5 km keeps that under half a meter.
- **2026-12-28: the RTH reserve, set on the Survey card** (the operator: "RTH fuel levels appear to be hard coded at 30%.
  Add a control on the Survey card so the user may adjust this value"; `09abf9c`, merged to
  master from `feat/rth-reserve` at the operator's word). What was fixed was 20%
  of the tank on arrival home; the 28% a tile sortie is planned to come home with is that and the tiles' own 10%. **RTH
  reserve %**, `#sv_reserve` in 3 Limits: 5 to 50, 20 until set, the plan's `reserve_pct`, on every state frame
  (`plan_reserve_pct`). **Every rule and sentence that keeps fuel back reads it off the energy model** (`model.reserve`,
  `reserveFracOf`, `reservePctSay`): a new one must do the same, and `tests/rth_reserve.js` 8c looks for a figure written
  in. The frame's value comes before this page's own plan's (`reservePctNow`), or a page just opened sends her home on the
  default. It is live: a change that would send her home at once, or put home out of range, is asked first (`reserveAsk`);
  a changed point is watched afresh (`reserveNewWatch`); a passage planned is judged again (`passageJudge`); tiles cut with
  another reserve are said on the Tiles card (`tilesReserve`, `tests/tile_card.js` 12u-12v).
- **2026-12-28: a question, and the MOVING BASE notice, over every card** (the operator: "fix the confirmation boxes hidden
  under the manuals card", then "fix the moving base notice too"; in the same commit). `.cfmwrap` is at level 65, over every card and under the tooltip; it had been at 12, under the five pop-out
  cards, and `.portmove`, at 11, is at 50. **A new card's level goes below both**: `tests/panel_drag.js` 32a and 32a2 read
  every level the page names.
- **2026-12-28: what no buoy reports is NOAA's forecast for the hour** (the operator asked whether data from Windy.com
  could improve the simulator's weather; told that the site gives a program nothing it may read while NOAA's own forecasts
  are free: "Start step 1"; `51842b1`, merged to master with step 2 at the operator's word). `wx_forecast.py` reads the National Weather
  Service's grid near the US coast and NOAA's global wind and wave models, served by PacIOOS, elsewhere.
  `fetch_environment` asks it for the wind, the sea or both, only where no buoy in reach has reported that half within
  `ENV_STALE_S`; the half says `src: "forecast"`, and the Wind and Sea rows, the rose and playback say so. **A wave height
  is refused unless all four grid points round her are water, and a harbor cell published as one 0 is not a calm**: there
  the sea is still estimated from the wind (`tests/wx_forecast.py`, `tests/reading_age.js` 6h, `tests/panel_drag.js` 27f,
  `tests/playback_env.js` 4b). Step 2 is the entry of 2026-12-29 below, the forecast along a passage.
- **2026-12-28: Open Waters AIS is the public feed** (the operator, shown why the AIS card stayed empty: "Add Open
  Waters"; merged to master from `feat/ais-openwaters` at his word, in one merge with the forecast weather, 2026-12-29:
  every suite had passed on them joined). His aisstream feed had brought no vessel since 2026-12-22 (a world box brought
  2,341 vessels in a minute, none in US water), and aisstream.io says its service ends on 2026-12-31. **`--ais-source auto`
  is `openwaters` over the operating area, with no key**, and `aishub` beside it where its user is set; aisstream runs only
  where it is named (`OpenwatersSource`, an `AreaFeed` like aisstream's). **A position is aged from its report's own
  time**, one whose time cannot be read is not taken, a replayed state is never news to the stall's clock (`_newest`),
  and a refusal is waited out: 60 s doubling to 15 min, the far end's Retry-After whole. The welcome frame names the
  connection by this PC's address: it is kept nowhere. **Its credit is shown wherever its traffic is**: the AIS card's
  foot, the chart's corner (`#aisChartCredit`), the playback page, and each `targets` record's `health`
  (`static/js/aiscredit.js`, `aisCreditPaint`, `targetCreditText`, `_ais_health`). **`--ais-contact` / `AIS_CONTACT`**
  is where he can be reached, sent in the User-Agent: Open Waters says it refuses a client that names none from
  1 February 2027, and nothing is sent in its place until he sets it. **It covers the water its receivers hear.**
  Portsmouth Harbor, Delaware Bay and Lake Erie were covered only by the list it relays from AISHub, whose positions
  arrive minutes old (a vessel under way reads NOT PLACED) and which it says it carries until 1 January 2027: a
  receiver of his own (`--ais-nmea`) is the source that lasts there. A connection with no account takes at most 100 square
  degrees (a collected radius just under 400 km at 43° N) and a subscription past that is refused, with both numbers said.
  Its terms: free where the use is not commercial, nothing for navigation (`tests/ais_openwaters.py`,
  `tests/ais_credit.js`, `tests/target_record.py` 15b). **A suite that lifts `pollAIS` or `setAIS` into a world of its
  own names `aisCredits`, `aisCreditLines` and `aisCreditPaint` there** (`tests/ais_stall.js`, `tests/ais_avoid.js`).
  Its commits are `2370d2c` and `b113a06`, and `156a941` is the merge that brought it and the forecast weather to
  master.
- **2026-12-28: the session log is read back when it opens again** (the task of another session: in four hour-parts of
  two passages the 10 to 24 s of records before a refused write were in no file, and each gap's record said `lost: 0`;
  `d173be5`, merged to master from `fix/log-gap-readback` at the operator's word). A write
  returns once Windows has the line, and a
  removable drive that drops out loses what was not yet on it. The recorder remembers the lines it wrote (`_wrote`: whole
  for the newest 2 MB, `RECENT_B`, then by a fingerprint, 8,192 lines in all, `RECENT_N`), and `_reopen_once` reads each
  part back from its end (`_settle`) before anything is added: what the file lacks is written again ahead of the held
  lines, and a line no longer kept whole is counted `lost` and `gone`. A file that cannot be read back is not added to
  and stays NOT RECORDING. `log_gap` gains `again`, `again_from`, `again_to`, `unread`, `gone`, `gone_from`, `gone_to`
  and `ended`; the frame's `log_state`, the console's window, the page's bar and note, playback's row and `_prev_tail`
  follow. **A new place that writes a line to the session file must call `_wrote`**, or the read-back cannot vouch for
  it. Recordings made before this keep their holes; playback marks each from the gap's `last_t` (`gapUnkept`). Not read
  back: a session that ends with no refused write (`tests/log_survives.py` 25-25y, `tests/log_writer.py` 9-9l,
  `tests/rec_pill.js` 9-9e, `tests/playback_cards.js` 9d2-9d6).
- **2026-12-29: the forecast along a passage** (the operator, 2026-12-28: "Start step 2", the step put to him as "Put
  the forecast along a passage. Show wind and sea at each section's expected time, warn above limits you set, and allow
  for the wind in the fuel"; `0ffb8a5`, merged to master from `feat/passage-forecast` at the operator's word).
  Once a passage is planned the page asks the console for NOAA's forecast at the middle of each section,
  for the time she is expected there in still water at the passage's speed, leaving now (`GET /api/wx/along`,
  `fetch_wx_along`, `static/js/passagewx.js`). The Passage tab shows a line and a row a section, and its **Wind limit
  kn** and **Sea limit m** (the plan's `wind_limit_kn`, `sea_limit_m`; off until set) are judged against the sustained
  wind and the wave height. **Above a limit the page warns and asks, and commands nothing**: the tab, a triangle on the
  chart, the plan's banner or a note, a question at Sail passage and at Continue passage (in the simulator too), one
  banner under way. **The fuel is charged what the weather costs her and never credited** (`passageFuel`'s `wind`,
  `windCharge`; the plan's line on the tab says how much), by the simulator's own law of her set: `leeway_en`, which
  `SimVcu.tick` calls too. **A new term in her set goes into `leeway_en`, or the plan and the simulator part.** A
  forecast that cannot be read blocks nothing, a way home is neither read nor charged, and a sea estimated from the wind
  is shown, charged and not judged. What she sailed on is recorded after the command (`passageWxSailed`): a quiet
  recorder keeps nothing the page posts before it (`tests/passage_wx.js`, `tests/wx_along.py`, `tests/wx_forecast.py`
  16-17, `tests/plan_save.js` 5b4).
- **2026-12-29: the console's own files are looked at off the telemetry loop, and a loop that stands still says where**
  (the operator: "Look into it", then "Build it"; `f6f2544`, merged to master from `fix/loop-build-look` at his word).
  Three recordings
  each hold one pass of the 4 Hz loop of 5 to 10 s, at a drop-out of the drive the program ran from: the frame's
  `build_on_disk` was a look at the program files, made on the loop's thread and on every command's, under one lock.
  `BuildWatch.current()` and `unread()` answer from memory now. The files are looked at by `look()`, on the watch's own
  thread (`build-watch`) and on a page request's (`BUILD_PAGE_WAIT_S` at most for a look in flight). **A look that
  cannot read the program is not a new version**: with the drive gone every file read as missing, which is a
  fingerprint too, and the page said RESTART CONSOLE. A refusal that is not `BUILD_ABSENT`, or a program folder that
  cannot be listed before or after the files, keeps the last fingerprint: the frame carries `build_unread` (`since`,
  `why`), the record `build_unread`, `build_read` and `build_look_slow`. The page shows nothing for it: his to decide.
  `LoopWatch` (`loop-watch`, fed by `load_tick` and `load_work`) writes `loop_stall` once a pass has been seen in
  flight for 2 s, with the call the loop's thread stands in and the calls that led there, then `loop_stall_end`; a
  stall is counted in looks, never read off a clock, so a PC asleep is not one. **A call that reads a file does not
  belong on the loop's thread or in `Engine.state()`**: `tests/build_look.py` 2c counts the loop's calls to the
  program's drive (`tests/lib/held_drive_console.py` runs the real console behind a drive it holds). Not mended: a
  request that reads or writes its own file still waits for the drive, on its own thread.
- **2026-12-29: the way home round a headland** (the operator, of that day's run: "when commanded to RTH it couldn't find
  a way home even when the home point was moved. It seems like it could follow the same path home"; `d1e26c1`, merged to
  master from `fix/leg-search-cap` at his word). She lay north of a
  cape and HOME south of it, 23 km in a straight line and 37 km by water. The way round the point was inside the widest
  region `legPath` searches (8,100 m beyond the two ends), and every grid search stopped at `POP_CAP` (900,000 cells
  taken off its queue) with a wide sea still to look at. **A search the cap ends has not shown there is no way**, and it
  answered like one that had. `routeAround` now says where the cap ended it (`tell.cut`), and `legPath`'s `region()` asks
  the widest region again 1,000 cells a side, then 500 (`WIDEST_M`, `COARSER_DIMS`), only while the cap ended the
  search before: in the ladder, its escape rungs and the search by regions, not in `opts.quick`. Both refused returns,
  replayed on that chart, are routed home in about 6 s, and pressed on a page they are planned in 7 s and sent. The old
  code finds the same leg from HOME's end in 3 s: the work depends on the end the search starts from. A refusal says what
  is known (`noRouteSay`: the straight line crosses it, and no way round it was found), and the RTH's advice for it
  starts with a Go-To to a point on the way home (`tests/wide_search.js`). **Not built: a retrace of the way she came**,
  his to decide. Still refused: a way more than 8,100 m beyond the box of the two ends, and one only through a gap the
  coarser grids close.
- **2026-12-29: the line tip on a transit** (the operator: "The survey line feature where the line duration is displayed
  when the cursor is hovering on the line should be expanded to transit lines"; `8bb6c07`, merged to master from
  `feat/transit-line-tip` at his word).
  The pointer over the transit she is on shows the time and the distance to its end: the route's last waypoint for a
  Go-To, an RTH or a Transit, and in a survey (the approach, a hop, a long leg between two lines) the start of the next
  line, which it names. At her speed over the ground, or stopped at the plan's transit speed. Nothing in a turn, on a
  staged route, holding or paused, and the line's own tip is as it was. Only the transit under way speaks, as only the
  line being run does: his to change (`transitStretch`, `transitAtPx`, `transitTipText`, `updateLineTip`,
  `tests/survey_transit_roles.js` 19-19j).
- **2026-12-29: the wind's gust and the sea under the compass rose, and no Wind, Sea or Buoys row on the Mission Status
  card** (the operator: "move sea state data to the compass rose graphic and remove from mission status. Remove wind data
  from mission status but add the gust value to the compass rose wind text. Remove buoys from mission status. Shrink
  compass rose graphic and text by 20%"; `405815f`, merged to master from `feat/rose-sea-state` at his word).
  The rose is a fifth smaller (`ROSE_R` 73.6, every
  size its own). Four lines hang under it, wind, sea, current, set (`ROSE_READ`), a missing one's place taken by the next
  and the tide's curve under the last: `wind 8.2 G12.4 kn 270°` (`roseWindSay`), `sea 0.45 m 6.1 s 270°` (`roseSeaSay`),
  a `~` ending a forecast or an estimate. **Where a reading is from and how old it is are in the rose's tip** (`#roseTip`,
  `roseOver`, `updateRoseTip`, `roseTipRows`), no longer read at a glance. The card's rows are gone, `updateEnvUI` writes
  the Set / crab row alone, and a simulator buoy strike is still said on the banner (`simBuoyStrikeSay`); the last pass is
  on the frame and in the record, on no card. The rose's own place is still the bottom right corner, where the card
  covers it during a run: his to move. 69 seeded faults, all caught (`tests/panel_drag.js` 27g-27n,
  `tests/reading_age.js` 6-6h, `tests/watch_circles.js` 23-23b).
- **2026-12-31: the sea has an arrow of its own on the compass rose** (the operator, shown the four calls the change of
  2026-12-29 took for him: "1. leave alone. 2. record buoy data, do not display. 3. sea arrow with its own color. 4. leave
  alone."; `7178155`, merged to master from `feat/rose-sea-arrow` at his word). A green no other reading has
  (`ROSE_SEA`), its line's color too. It points where
  the waves are GOING, its line's direction turned about (`roseSeaToward`): a shaft with two open heads on the ring
  (`ROSE_SEA_ARROW`), drawn first of the four, so the needle and the current's arrow lie whole on top of it. **An arrow
  wherever its line gives a direction**, a sea written `0.00 m` included: his to change. The buoys needed nothing: every
  pass is in the record (`sim_buoy_pass`, `tests/sim_buoys.py` 7g-7h) and on no card, and a strike is still said on the
  banner. The tip and the rose's own place are as they were. 30 seeded faults, all caught (`tests/panel_drag.js` 27o-27r).
- **2026-12-31: the Working wheel** (the operator: "I need the GUI to display a rotating wheel to let the user know
  the application is still calculating or working on the last user click/request/etc."; `24993a0`, merged to
  master from `feat/busy-wheel` at his word).
  `#busyWheel`, under the left end of the top bar and at the top center of the controls window: a ring, `Working:` and
  what the work is, a count from 3 s. Unseen for work under 0.4 s, down while a question waits. What is in hand is READ,
  never kept: `busyFlags` reads the page's own flags, and Go-To, RTH, Transit, Set Home, Start, Spawn, a vessel change,
  Reset and `cmd` are counted by `busyCall`, which replaces each under its own name and leaves its body alone; a press
  counts until its handler has returned. **The browser turns it, not the page**: the ring and the fade-in animate
  `transform` and `opacity` alone and the 0.4 s is the fade's delay, so it turns while the page's thread is held (watched
  in a real browser). Another animated property, a transition, or a timer that shows it would stop it then. **A new
  `...Busy` flag must be placed**: read in `busyFlags`, or named in the suite's `NOT_SHOWN` with the reason
  (`tests/busy_wheel.js` 17). The controls window shows the supervising chart's work (`{t: "busy"}`, sent on a change
  and in answer to `{t: "busy?"}` on `uiBus`); the playback page has the wheel for its two reads (`busyWhile`). Its
  key listener stands aside for every field: **a new key listener on the page must, and `tests/ask_card.py` 15 lists
  each one.** His to change: its place, its words, the 0.4 s, and which of the console's own work is left out
  (`static/js/busy.js`).
- **2026-12-31: the five manuals in plainer words** (the operator: "Use the humanizer skill on these documents", then
  "targeted" for the two long ones; `a7782e5`, merged to master and pushed at his word). Wording only, made in the
  builders. **New manual text follows it**: short sentences, one idea each; no slogans or closing lines made for effect;
  no human qualities given to a device or the software (the vessel is still "she"). Some headings were renamed at his
  word and none renumbered; the operations manual's 6.3, 7.2, 11.5 and 15.1 were not, because the page's help bubbles
  quote them. The technical manual's 2.3 is "No build step" now: it had said the client was one file.
- **2027-01-01: a wreck, an obstruction or a rock charted as an area is passed over on its sounding, as a point is**
  (the operator asked whether she avoids a wreck or a rock deep enough not to matter; told that a point passes on a
  trusted sounding and an area never did: "Pass them over"; `c175c3e`, merged to master from
  `feat/area-hazard-soundings` at his word).
  `hazPassable` answers for `HAZ_SOUNDED_AREA` (`Wreck_area`, `Obstruction_area`, `Underwater_Awash_Rock_area`) by the
  point's own test. `buildKeepouts` leaves such an area out and counts it once in `passed`; one with less than 2 m over
  the floor is margin water for deep water first, over its own extent with no berth (`deepKeepouts`,
  `counts.hazAreas`); the keep-out layer does not hatch it and the chart layer still draws it (`drawNogo`'s
  `D.hazPassable`, handed by the page's wrapper and by the chart worker). **The sounding is read at the live water
  level, as a point's is**: an area passed over at high water is a keep-out again as the tide falls. Still keep-outs: an
  area with no sounding or a doubtful one, the area of a platform, an aquaculture site or a fishing facility, and every
  hazard charted as a line. Not changed: the passage grid (`_grid_danger`, any hazard's sounding less a meter), and a
  punch kept from before keeps its cuts until Punch Out is pressed again. **A new place that draws or judges a hazard
  area asks `hazPassable`**, or it parts from the model. 49 seeded faults, all caught (`tests/area_soundings.js`,
  `tests/layer_worker.js` 1 and 4, `tests/enc_cache.js` 11b).
- **2027-01-01: the outstanding items, reviewed and put in order** (the operator: "Review your response and generate a
  plan to address all these issues one at a time with commit, merge push. Go for critical first. Then iterate.").
  **`docs/outstanding-plan-2027-01-01.md` is the plan: 47 items then, 62 since items 2, 3, 4 and 54 found fifteen more,
  the critical first, each with its State, which the commit that lands the item changes.** His word there is the word to
  merge and push each of its items as it passes the hook, and it covers nothing else. What deletes, posts in his name or
  reads what is his still waits for him (the plan's section 7). **Checked that day: Open Waters no longer relays
  AISHub's list.** Portsmouth Harbor, Delaware Bay and Lake Erie show no vessel where Boston Harbor shows 25, and with
  the heartbeat box such water reads as a clear sea. That is the plan's item 1.
- **2027-01-01: her own water not heard is said** (item 1 of the plan of 2027-01-01; `754aebf`, merged to master at the
  operator's word for that plan). A feed of shore receivers hears only where a receiver is, and with the heartbeat such water read
  as a live feed over a clear sea, the guard reading clear. The service serves how long each source has been hearing
  (`Source.listen_s`), and every AIS answer's area carries `heard` (`_ais_heard_here`): whether any vessel has reported
  within 10 nm of her in 15 minutes while a source was hearing for all of it (`AIS_HEARD_KM`, `AIS_UNHEARD_S`; 0 turns
  it off). Where none has: a line at the end of the AIS card's status, the amber bar as **TRAFFIC NOT HEARD HERE**
  during a run, ONE banner for as long as her water stays unheard, a note when a vessel is heard there again, and the
  record (`aisUnheard`, `trafficSilent`'s "unheard", `trafficHereSay`). Notify only. **The radius is the console's own,
  never the card's range: an empty range alone still raises nothing.** Portsmouth Harbor, Delaware Bay and Lake Erie
  read this way since Open Waters stopped relaying AISHub's list; the cure is a receiver of his own (`--ais-nmea`).
  **A suite that lifts `trafficSay` or `renderAisTable` into a world of its own names `aisUnheard` and `aisHereSay`
  there** (`tests/ais_heard.py`, `tests/ais_stall.js` 11-11i).
- **2027-01-01: a supervision stand-down ends with the run it held** (item 2 of the plan of 2027-01-01; `82ca76f`, merged
  to master at the operator's word for that plan). A Start alone cleared the stand-down's latch, so a Stop, an E-STOP, a
  disarm, a Reset, a lost link or a new order left `supervisor_held` on the frame, and the page put SUPERVISION LOST
  back on every frame over whatever else it said. `Engine.run` is a property now, and its setter ends the latch
  whenever the run becomes anything but "paused". **A line that writes `_run_state` anywhere but that setter goes
  round the rule** (`tests/supervision_standdown.py` 15k counts them). The latch is one value (`_sup_hold`, set in
  `pause()` alone, read once by `_held_frame`), and a released Start the link refuses spends nothing. The page's note
  says released when the run that was held is running again, and ended with the run it held otherwise
  (`supHeldOver`; `tests/supervision_standdown.py` 15-15k, `tests/run_link_control.py` 15c2, 15c3, 18b-18d,
  `tests/host_page.js` 7d-7g). **Not changed, and his to decide** (the plan's items 48 and 49): an order that is not
  a Start is taken while she is stood down, the page's low-fuel return included; and the stand-down's words say
  "press Continue" where the page's control reads Resume.
- **2027-01-02: a chart corner that cannot be read is never clear water** (item 3 of the plan of 2027-01-01; `ad6242b`,
  merged to master at the operator's word for that plan). The keep-out model made each shape from the chart's corners
  as they came: the middle of an island with one corner that is not a number read as clear water with 50 m of room, and a
  corner written null became a corner at 0, 0. `static/js/keepouts.js` reads every corner first (`cornerReadable`,
  `readableFeatures`): a damaged shape is kept from the corners that read, each gap in a keep-out is covered by a
  keep-out circle on the two corners beside it (`GAP_KIND`, `keepHurt`), and the model counts what it met
  (`ko.damaged`). **The cover is not a bound**: a sharp corner, or several lost in a row, can reach beyond it, so the
  operator is told - `· DAMAGED` on the Nogo row, the model's note, the record's `damaged`, playback's line, and ONE
  banner (⚠ CHART DAMAGED) at each change for a damaged keep-out of a model in force, said last by a chart read
  (`damagedSay`, `damagedNotice`, `rebuildNogo(true)`). A launch grant never covers a gap (`UNGRANTABLE_KINDS`).
  **A chart read is made readable once where it enters the page**, since the drawing, the seabed walk and the depth
  under a point check no corner (one corner written null threw in the drawing on every telemetry frame of a live
  page): `chartFeatures` at the page's five chart reads, and the chart worker's parse (`skin_worker.js`). The model
  is built from that list and knows each mended geometry again (`MENDED`). **A new place that takes `features` off a
  chart reply goes through `chartFeatures`; a new builder in `keepouts.js` that walks a chart feature's corners reads
  them through `readableFeatures` or `readGeometry`; a new place that classes a feature a keep-out calls `keepHurt`;
  and a chart feature is never deep-copied before the model is built from it. A suite that lifts one of the five
  chart reads into a world of its own names `chartFeatures` and `readableFeatures` there** (`tests/damaged_shapes.js`,
  `tests/layer_worker.js` 1b, `tests/nogo_readout.js` 40-40e, `tests/page_model_posts.js` 2d, `tests/berth_grant.js`
  4e, `tests/playback_mission.js` 4c3). **Not done** (the plan's item 53): a drawing fault that fails the telemetry frame.
- **2027-01-02: a route the lane gate gives up on is asked and counted** (item 4 of the plan of 2027-01-01; `f3627c7`,
  merged to master at the operator's word for that plan). Where the gate cannot mend a route it hands back the search's
  own, and that was neither asked nor counted. `gateUnclear` (`static/js/routing.js`) lists the legs of a route that do
  not pass the gate's law and the clearance they do not keep. The gate says it of a fallback it ships (`unclear`,
  `unclearM`), `channelLaneRoute` and `keepStandoff` of the route they ship after their prune, and `planNogoRoute` and
  `routePlan` count such a leg as one inside the standoff, once (`unclear`, `unclearLegs`, `unclearM`, `bufferM`).
  **Nothing is mended by it: the route that ships is the same, and now it is said.** A Go-To's, a return's, a drawn
  transit's and an Upload's banner say why she is inside the standoff: "no route at that clearance", or "the planner's
  own route does not keep it", on how many legs, and that it passes inside the buffer where it does. A transit's banner
  had said nothing of the standoff, nor a Go-To's or a return's held off. The two way-in notes say it and record
  `unclear_legs`. It is said where the standoff is no more than the buffer too, which the planners never answered
  before. **A new place that reads `insideStandoff` off a plan says which of the two it is (`unclear`); a new pipeline
  that prunes a fallback the gate shipped asks the route it ships again; and a suite that lifts `gateLegClear` into a
  world of its own names `gateUnclear` there.** Measured then: out of a berth 1 m off a pier, in a set, she was sent
  through a row of piles 0.71 m off one of them with a 3 m buffer. Item 54, below, mended that, so the checks of the
  count make such a route with a search of their own (`tests/gate_endpoint.js` 28-28p, `tests/command_result.js`
  59-59d, `tests/pause_resume.js` 1j3, `tests/ais_avoid.js` 5t2, 5s3).
- **2027-01-02: a way out of a berth inside the buffer keeps the buffer off everything else** (item 54 of the plan of
  2027-01-01; `85a05d2`, merged to master at the operator's word for that plan). The search led her out of such a berth
  by one leg asked only to come no nearer what blocked her than she lay, the gate's run let every feature off, and in a
  set the standoff's re-gate gave every such route up: she was sent through a row of piles 0.71 m off one of them with a
  3 m buffer. **Only what blocks the endpoint itself is let off now** (`lessBlockers` in `static/js/keepouts.js`;
  `gateLegClear`'s `exempt`, and `underFloor` in a gate given a floor). The search asks the gate's own law of its leg to
  its first cell (`endLegLaw`), on a model the planner arms with the buffer first (`armBuffer`, `ko.bufferM`). A berth
  the search's grid cannot see, its cells being 3 m or more, is led out on a fine one, one way for each open water in
  reach and three at most (`berthLead`, `legPath`'s `led`, `tell.lead`). A refusal says when the buffer is why: "she
  lies inside your 3.0 m buffer, and no leg out of that water was found that keeps the buffer" (`shutInSay`, a plan's
  `shutIn`, the page's `planShutIn`). A local track's legs are asked whole, and the route with a track in it is asked
  again. `gateUnclear` is one ask, and `opts.runsFree` is gone. On 100 made-up berths and 30 at a charted harbor's docks
  no route breaks the law, and none of the made-up berths refused in calm water had a way. **A planner that searches
  arms the buffer on its model first, and a model it derives carries `bufferM`; a new test in `blocked` goes into
  `blockersInto` too (`tests/berth_way_out.js` 2b holds the two together); a suite that lifts the search into a world of
  its own names `endLegLaw`, `gatherLaw`, `lessBlockers`, `lessStamp`, `blockersInto` and `berthLead` there, with their
  constants (`tests/buoy_lane.js` does); and one that lifts `doTransit` or `doUpload` names `planShutIn`.** **Not done**
  (the plan's items 57 to 62): in a set a run out of a start inside the standoff keeps only the buffer off other things;
  her own pier's whole face is let off; a narrow way beyond the fine grid's reach, or a fourth open water, is refused;
  the lane's gate gives up an arrival it could mend; and a last leg 3 cm inside the standoff was seen once
  (`tests/berth_way_out.js`, `tests/gate_endpoint.js` 25e, 28-28p, `tests/local_tracks.js` 4b, `tests/wide_search.js`
  9).
- **2027-01-02: what the operator is told** (items 5, 48, 49 and 55 of the plan of 2027-01-01, grouped at his word;
  `dcc79cb`, merged to master at his word for that plan). **A value that is no current is no value**:
  a forecast node, a station's sample or a model window's node that is not a number, or is past 50 m/s, is passed over
  as land is (`is_current` in `stream_fusion.py`; `read_cycle` screens the forecast cycle and leaves `currents.py` as
  asv_core has it). NOAA's files held none when they were read. **A new source of the stream asks `is_current`**
  (`tests/currents.py` 6g-6j, H2, J, `tests/stream_fusion.py` 24-24e). **A passage says where a section has legs inside
  the transit standoff**, on its banners, on the Passage tab and in its records (`sectionInside`, `c.inside`;
  `tests/passage_sail.js` 18c). **A low-fuel return sent while she is stood down says so** (`stoodDownAt`,
  `tests/fuel_rth.js` 8z). **The stand-down's words say Resume**, the label its button has (`tests/host_page.js` 7h).
- **2027-01-02: a guard in the console is designed, not built** (item 6 of the plan of 2027-01-01):
  `docs/console-guard-design-2027-01-02.md` recommends a small one that can only slow and pause her, and asks the
  operator seven questions.
- **2027-01-02: damaged chart shapes, the rest** (items 50, 51 and 52 of the plan of 2027-01-01, in one commit;
  `414f7fe`, merged to master at the operator's word for that plan). **A corner that is two numbers and lies far off is
  lost like one that is none**: over 1 degree from both corners beside it, those two nearer each other than a tenth of
  that (`strays`, `STRAY_DEG`, `STRAY_RATIO`). A shape too wide to file is in every cell's answer, where the filing had
  ended the build and nothing routed (`GRID_FILE_MAX`, `filedAt`). **The console reads corners as the page does**
  (`_read_shape` beside keepouts.js's `readShape`: a rule changed in one is changed in the other, and
  `tests/passage_grid.py` 1e puts 600 shapes to both). The passage grid covers each gap and counts it (`damaged` in its
  header, said on the plan), and a value that is not a number leaves as null. The covers are drawn on the NOGO layer
  (`nogo.gaps`), a punch over its own boxes says their damage, an entry that is no feature is one lost keep-out, and a
  reply that names its chart and has no list of features is a read that failed (`chartReplyWhy`): **a new place that
  reads a chart reply asks it before `chartFeatures`** (`tests/damaged_shapes.js` 8-8f, `tests/punch_boxes.js` 5f-5g,
  `tests/enc_layered.py` 5b, `tests/enc_extract.py` 13c, `tests/passage_plan.js` 16h9).
- **For the next review** (the 2026-11-29 review suspected these but never showed one failing): two consoles sharing `charts/` deleting each other's files; two chart tabs editing the survey
  areas, the last save winning. (The keep-out shape with a corner that is not a number was shown, and mended, as
  item 3 above.) And a route across the 180th meridian is refused, said in words - it matters only near the
  dateline. All of these are items of the plan of 2027-01-01, with the eleven that review also suspected.

## How work is done here

- **This file loads by itself and stays short: no session logs here.** `HANDOFF_ARCHIVE.md` is the history, the
  newest first - every handoff and dated note, moved out of this file verbatim. It is large: search it with Grep for
  the topic at hand rather than reading it whole. A code comment that says "see CLAUDE.md" or "recorded in CLAUDE.md"
  was written before 2026-12-12, and the note it means is in the archive now.
- **Every fix lands with a test that fails on the old code, proven by mutation**: sidecar copies of the tree, one
  change at a time, never the real files; a survivor gets a test, or is shown unable to change a result.
- **The documents change in the same commit**: `cd tools && node build_docs.js` rebuilds the five and their PDFs
  (`tests/docs_valid.py` checks them); the README and the hook's advice too. In the manuals: American spelling
  (`tests/spelling.js` reads the suites, the hook and the Python files as well), no vendor names (above), no dates of
  when a thing went in, and no heading renamed or renumbered.
- **Commits go through `.githooks/pre-commit`**: every suite in `tests/` (about 200, some 40 minutes) unless only
  Markdown is staged. Where git refuses a worktree as "dubious ownership" (a drive owned by another account), pass
  `-c safe.directory=<worktree>` on each command and leave the global setting alone.
- **A handoff** is an entry at the top of `HANDOFF_ARCHIVE.md`, under its header, and this file's "Where things stand"
  brought up to date (Keep docs current, below, says when).

## Run it

```bash
python asv_console.py --sim --browser none --port 8791          # headless, for testing
python asv_console.py --sim                                     # opens a browser tab
python asv_console.py --sim --vessel ben_cworker4               # study a different ASV
```

**Windows double-click: `start_sim.bat` at the repo root, and `tools/make_shortcut.ps1`
puts a shortcut to it on the desktop.** Both resolve the project from their OWN location —
the bat via `%~dp0`, the script via `$PSScriptRoot`'s parent — so nothing knows where the
project lives and a moved or freshly cloned copy needs no editing. Re-running the script
overwrites rather than duplicating. Three things worth knowing before changing it:

- **It verifies by reading the `.lnk` back** (target *and* working directory). `Save()`
  accepts a path that does not exist and only fails on double-click, so a save-and-trust
  version would report success for a broken shortcut.
- **The Desktop path is asked of Windows** via `GetFolderPath('Desktop')`, not assembled
  from `%USERPROFILE%`. This profile's desktop is redirected to `OneDrive\Desktop`, and the
  assembled path silently creates a folder nobody sees.
- **The `.lnk` is deliberately NOT tracked.** It is a binary carrying absolute paths for one
  machine, so a committed copy is wrong for every other clone. `tools/make_shortcut.ps1` +
  `tools/asv.ico` are what the repo carries, and they reproduce it anywhere.

This is the mirror of the fuel planner's `tools/make_shortcut.ps1`, which was itself
modeled on `start_sim.bat` — the launcher went that way, the shortcut builder came back,
and the two projects now behave identically at the point an operator touches them.

- Web UI at `http://localhost:<port>/`; playback at `/playback`.
- Commands: `POST /api/cmd/{arm,upload,start,pause,stop,estop,rth,goto,hold,sethome,transit,speed,approach,energy,reset,spawn}`.
  `speed` and `approach` are LIVE tuning — they apply to a run in progress.
- Vessels: `GET /api/vessel` (active + params + available list), `GET /api/vessels` (list), `POST /api/vessel {id}` (switch — only when disarmed & idle).
- State + telemetry stream over SSE at `/events`; snapshot at `/api/state` (live telemetry is nested under `status`).
- Session recorder writes `logs/*.jsonl` (disable with `--no-log`); playback reads them via `/api/logs`, `/api/log?file=`.
- `--vcu <host>` (generic VCU host) + `--transport {tcp,serial}` for a real link; `RealVcu` opens the transport but **refuses to actuate** (no wire format implemented — honest 409, never a fabricated frame).
- **AIS layer (2026-07-25):** selectable **AIS** on/off overlay of nearby vessels + an openable/closable draggable **AIS traffic table** (range/bearing/speed, nearest-first). Data from a **separate stdlib script `ais_service.py`** the console proxies at `/api/ais` (`--ais URL`, default `http://127.0.0.1:8788`). **Area is lake-aware, decided server-side** from the boat center via `_lake_of`/`GREAT_LAKES_BOXES`: whole lake on a Great Lake, else a 50 km box (response carries an `area` tag). Sources: **digitraffic** (keyless REST), **aisstream** (global WS, minimal stdlib WS client), **nmea** (RTL-SDR/AIS-catcher AIVDM; bundled stdlib AIVDM decoder verified vs canonical vectors). **Zero-config key:** `ais_key.txt` (gitignored) or `$AISSTREAM_KEY`; `--source auto` picks aisstream if a key exists else digitraffic; [2026-12-28: `auto` is Open Waters over the operating area now, with no key, and aisstream runs only where it is named - Where things stand has it;] `--bbox` needs `=` for a leading minus. Feeds + key live in the service, never the browser. **The console AUTO-STARTS `ais_service.py`** as a child in `main()` (`_start_ais_service`, after `apply_vessel` so the spawn is current): scopes `--bbox` to the operating area (whole lake via `_lake_of`, else a box around `SPAWN_LAT/LON`), reuses an already-running one, and passes `--parent-pid` so the service watchdog reaps itself on console exit — robust to a hard kill. `--no-ais-service` opts out. Same generic `ais_service.py` in the Z-Boat console. MarineTraffic scraping ruled out (ToS); no keyless US source. **LIVE-VERIFIED on Lake Erie (Z-Boat, 2026-07-25):** aisstream + the stdlib WS client work against the real server; whole-lake path returned `area: Lake Erie` with ~56 real vessels (lakers/tankers/tour/USCG). Gotcha: ship TYPE lags (~6-min AIS static cycle) — `cat` is "unknown" until a static msg arrives, then classifies right. Client draw/table still want a real-browser eyeball.

## Architecture

- **`VcuLink` seam** with two implementations: `SimVcu` (full boat model — GPS
  fix, waypoint-following autonomy, battery drain, wind/wave environmental
  effects) and `RealVcu` (transport + honest protocol stubs).
- **`Engine`** owns authoritative C2 state (armed / e-stop / run / plan) and the
  arming gates. The console comes up SAFE and read-only; every actuating command
  requires an explicit ARM.
- **Safety model:** the RC transmitter is master; this console is additive and
  cannot touch the RC autonomy switch or E-stop. Link-loss is safe (stop
  commanding, surface the vehicle failsafe: motors 0 / steering straight; never
  auto-resume). Commands are validated/clamped before encode.

## Vessel configuration (the single source of truth for a modeled ASV)

Every vessel-specific parameter lives in one self-contained `vessels/<id>.json`
file — hull/windage, speeds, turn rate, guidance gains, an **energy model**,
planning defaults (incl. under-keel clearance), and spawn. The console studies ASV
behavior **across vessel types**: `--vessel <id>` picks the active profile at
startup, and the UI's vessel picker (or `POST /api/vessel`) switches live when
disarmed & idle (the sim respawns with the new physics).

**Energy model** — `power.type` is `"battery"` (voltage that sags with load; block
`battery_v` + `drain`) or `"fuel"` (diesel liters burned at ~`idle + (full-idle)·
(v/vmax)^exp`; block `fuel`). Battery vessels report V/%, fuel vessels report
fuel %/endurance/range. Validation branches on the type. The DriX is `fuel`.

**Speed-up** (2026-12-13) — `maneuvering.speedup` is REQUIRED: `ramp_kn_s` (> 0), `measured` (a boolean, asked by
`validate_vessel` itself: the schema refuses booleans), `source`, and an optional `top_kn` (at least her highest
speed + `SPEEDUP_TOP_MARGIN_KN`; the gain then tails off, stepped exactly through tanh). Every shipped file declares
1.5 kn/s, `measured: false` - the core's old flat ramp, so nothing flies differently (checked bit for bit). Server
`UP_LAW` (re-derived in `apply_vessel`) into `speed_step_kn(..., up)`; page `upLaw` / `speedStep(..., up)` in coast.js
and `hullUpLaw` in turns.js. A file without the block is left out of the picker and SAID (`_vessel_unoffered`). The
measured values wait on the operator's logged sessions (D1's second commit, PARKED). Tests: coast_sim 19-19f.

**Vessel-aware nogo** — the nogo depth floor is `hull.draft_m +
planning.under_keel_clearance_m` (a deep-draft boat avoids more shallow water). The
client reads it via `/api/vessel` and **re-extracts** the nogo model on a switch.

**COLREGS Rule 9 keep-right — SUPERSEDED 2026-07-31 by the CHANNEL LANE (see
`HANDOFF_ARCHIVE.md`); the description below is the retired color design, now dead code.**
(IALA-B buoy-line generation, backported 2026-07-28) —
every transit offsets to the starboard side of a channel. The primary channel model
is the **buoy lines**: lateral marks (ENC `chan_mark` role = buoys + beacons, with
`CATLAM`) carry their channel identity in OBJNAM — `markId()` strips the designator
to get the SYSTEM name + buoy NUMBER, `markSystems()` groups and sorts each system's
port-hand and starboard-hand marks into two polylines (the red line and the green
line), and `buoyageDir()` correlates buoy number against along-track distance to
read the **direction of travel** (numbers rising = INBOUND, red kept to starboard;
falling = OUTBOUND, green to starboard; ambiguous/short hop = no claim). At each
path sample `buoyLaneAt()` gives a SIGNED offset to the line that must be kept to
starboard — so a path on the wrong side is pulled back **across** the line, which a
purely geometric wall search can never see. Where no buoyage answers, a wall-based
tier takes over (both channel walls within reach → lane 20% right of center), and
in open water an approach-alignment query (`buoyLaneAt` with an extended fairway
projection) lines the track up with an upcoming buoyed channel instead of a blind
bias. The reach is `planning.channel_reach_m` (optional vessel override; falls back
to `nogo_buffer_m*10`, the tight-marina scale — the DriX sets 120 m for the ~150 m
Lewes fairway). The offset never trades away obstacle clearance (fast occupancy
grid + exact check), a curvature limit keeps the result followable, and
`channelEndExtend()` stands the track straight on out of a channel mouth.
(⚠ 2026-10-01: neither `channelEndExtend()` nor `gateProject()` exists any more - the
lane stands on through a mouth with `extendCenterline`, and `pairGates()` now only
feeds the survey's channel corridors, pairing marks of ONE channel.) Marks are small keep-outs (don't hit a buoy) and
drawn green (port-hand) / red (starboard-hand) with their buoy lines; Go-To/RTH/
Transit banners report the reading ("buoy lane INBOUND (red to starboard)").
Regression harness: `node tests/buoy_lane.js` — **run it after ANY routing change**
(it exercises the real page functions against synthetic marked/unmarked channels).

- **Server:** `load_vessel()` reads + `validate_vessel()` checks a profile at
  load (missing/mistyped field → clear, path-pointed error; a bad file never runs
  with placeholder physics). `apply_vessel()` publishes the values to the module
  globals `SimVcu` reads (`SPEED_KN`, `MAX_TURN_RATE_DEG_S`, `BATT_*`/`DRAIN_*` or
  `FUEL_*`, `POWER_TYPE`, `MIN_NAV_DEPTH_M`, `WP_*`, `WIND_*`, `SPAWN_*`, etc.).
  **Do not reintroduce hardcoded vessel constants** — add/adjust the vessel file.
- **Client:** `loadVessel()` fetches `/api/vessel` and drives the JS mirrors
  (`SPEED_KN`, `MAX_TURN_RATE_DEG_S`, `NOGO_BUFFER_M`, `NOGO_MIN_DEPTH_M`,
  search-pattern sizes) and the energy gauge (BATT vs FUEL), so server and UI agree.
- **Adding a vessel:** drop a new `vessels/<id>.json` (copy an existing one; it
  must be complete — validation requires every field). `vessels/zboat_1800hs.json`
  models the small survey ASV; `vessels/drix08.json` models the Exail DriX H-8 (7.71 m diesel USV; see
  its `notes` for official-spec vs doc-derived vs estimated figures), `drix08_em712.json` the same hull with the
  EM712 gondola (the default); `vessels/ben_cworker4.json` models BEN, the 4 m C-Worker 4 (measured off ASV Global's
  GA; its `notes` name every estimate), which replaced the illustrative `example_usv_4m` on 2026-10-10. A profile may name a real modeled
  vessel (it's data); keep the console *core* generic (no vendor protocol / manual figures).

## Behaviors (all ENC-aware, arm-gated)

Go-To, Return-to-Home, Hold/station-keep, Set-Home, Transit (multi-vertex),
Search patterns (expanding box / sector / parallel), and Survey (CAMP-style
boustrophedon with Punch-Out clipping to NOAA ENC features + arbitrary polygon
clip). Punch-Out also **excludes a navigation channel when the survey spans across
it** (`channelSpanKeepouts`): a coverage line that runs outside→into the channel
→outside gets a gap there. The channel is the ENC **dredged area** or **fairway**,
OR the **buoy-gate fairway** where the chart charts none — `pairGates()` pairs the
lateral marks OF ONE CHANNEL (by name, `markRoots`' prefix merge; 2026-10-01) and sweeps each gate line up to ±one gate-width into a corridor
polygon, stopping where it would touch a charted channel (`gateSweep`, 2026-09-30;
a gate whose own line touches one sweeps nothing), so a marked inlet with no dredged
polygon is covered too and a charted channel is never swallowed. It applies ONLY to the survey-line clip, not to the transit
routing — so normal transits still cross the channel, and a survey confined *within*
a channel (never out→in→out) is unaffected. Every commanded motion routes
clear of a startup-built **nogo model**
(shoreline + manmade features + water shallower than a 1 m corrected floor),
with COLREGS Rule-9 keep-right in channels. Real-time water-level datum
correction from NOAA CO-OPS; wind/wave sim from NOAA NDBC buoys, and NOAA's forecast for what no buoy reports.

**Survey operational awareness & editing:** (1) hovering the survey line the ASV is
currently on (running survey) shows a time-to-end-of-line tooltip (remaining dist /
live SOG), and hovering the transit she is on shows the same to that transit's end
(`transitStretch`, 2026-12-29); (2) WPT mode edits a punched plan before Upload — drag a waypoint (its
line endpoint follows), click a waypoint to delete, click a line to delete it (+ its
endpoints), click open water to add; (3) the **LINES** panel shows a per-line table
(length, planned time = length/speed, and ACTUAL time accrued while running — keyed
off the boat's active line, robust to Upload re-routing), written to the session log
as a `client:survey_lines` event on run end (`POST /api/logevent`).

Public data sources (kept): NOAA ENC / ENCDirect ArcGIS, the Corps' and the Dutch and German Inland ENCs, Norway's depth data, NOAA CO-OPS water
levels, NOAA NDBC buoys, NOAA chart tiles. All cached under `charts/`
(gitignored, regenerated at runtime). NOAA's forecasts - the National Weather Service's grid, and the global wind
and wave models served by PacIOOS - are read as they are wanted and kept in memory alone (`wx_forecast.py`).

## Testing notes

- Headless: `python asv_console.py --sim --browser none --port 8791`, then drive
  via the `/api/cmd/*` endpoints and read `/api/state` / `/events`.
- Geometry/routing regressions run offline against `static\asv.html` with plain
  Node (no deps, no server): `node tests/turn_geometry.js`, `node tests/buoy_lane.js`.
  **The pre-commit hook runs EVERY suite in `tests/`** unless only Markdown is staged
  (`.githooks/pre-commit`, ported from the sibling 2026-07-31; enable per clone with
  `git config core.hooksPath .githooks`; `--no-verify` only at Andy's word). `.gitattributes`
  pins `.githooks/**` to LF — a CRLF shebang breaks the interpreter on checkout.
- The map page canvas animates continuously — **browser-pane screenshots time
  out**; verify via DOM/`read_page` or the state endpoints instead.
- **CANVAS PIXEL SAMPLING is the way to check anything DRAWN** (found 2026-08-01, and it
  found the buried move grip). `canvas.getContext("2d").getImageData(x, y, w, h)` over a
  small box at a known screen point, then count pixels matching the feature's own color —
  one `javascript_tool` call, no screenshot, immune to the animation. Two traps: the boat
  is drawn at the same place as several handles, so **place synthetic geometry AWAY from
  the boat** unless burial is what you are testing (an accidental overlap is what made the
  grip look broken, then proved it was); and `javascript_tool` caps at ~30 s, so long waits
  belong in a `setInterval` sampler read back by a later call — but note a **hidden browser
  pane throttles timers to ~1/min**, so trust the outcome, not the sample density.
- **Every console a suite starts passes `--no-keep-awake`** (`ConsoleState.args()` carries it): without it the console
  asks Windows to hold this PC awake while it is armed. `tests/state_dir.py` 1c reads every launch in `tests/` and
  allows exactly one without it - `tests/http_contract.py`'s, which is never armed and so asks for nothing.
- Windows/store-Python gotcha: a stray server process can hold the port and serve
  stale code. Check `netstat -ano | grep :<port>` and `taskkill //F //PID <n>`
  before retesting server changes.

## ROC + MOVING HOME (ported from the sibling 2026-08-01)

`roc_tracks.py` — Remote Operations Center tracking, GPS ingest, and a HOME that can
MOVE. Self-contained: it owns all ROC state and imports NOTHING from the console (the
console injects the boat-fix getter). Wired in at four points in `asv_console.py`:
`ROC = roc_tracks.RocTracker(...)` global · `GET/POST /api/roc` · `ENGINE.set_home_provider(
ROC.home_intent)` in `main()` · the Engine tick, which resolves HOME every telemetry
frame and runs the moving-HOME chase.

**Shore vs ship.** A shore ROC is a fixed antenna whose ARRIVAL POINT is offset by an
operator-entered range/bearing (the ramp). A ship (mothership) ROC moves, and its offset
is normally `relative` — measured from the ship's COURSE, so "50 m astern" stays astern
as she turns. `PLACE → EDIT → CONFIRM`: staged ROCs are editable and **cannot be HOME**;
confirming activates (and starts a ship steaming). Hold reverts to staged.

**A ship read from the file comes up HELD** (2026-12-13, `RocTracker._load`): a ROC that would be dead-reckoned is
held on the Roc itself (`Roc.hold`, never `RocTracker.hold`, which clears HOME and saves) - staged where the file has
her, heading and speed kept, one stderr line, one Confirm starts her. Nothing is written at load. Her way is a session
fact, as HOME is; before, a ship saved active steamed on through every simulator session, for ever. Tests:
roc_persist 16-16e.

**The chase.** While an RTH follows a ROC, the run loop re-aims the boat at the current
arrival point, re-issuing a single-waypoint plan only once it has drifted past ~half the
arrival radius — reusing the link's own waypoint-follow, no separate pursuit controller.
A ROC home is driven DIRECT, not ENC-routed: a detour to a moving point is stale on
arrival. Any command leaving RTH/running clears the chase.

**VESSEL-DERIVED — the divergence from the sibling.** The sibling hardcodes a 50 m astern
standoff and has no closing check. Neither survives contact with this console's vessel
system, so both are re-derived in `apply_vessel()` via `roc_tracks.configure_vessel(v)`:
- `SHIP_RECOVERY_M` = `planning.roc.ship_recovery_m` if declared, else `max(20, 6×LOA)`.
  1.9 m boat → 20 m, 7.71 m → 46.3 m. Existing ROCs keep operator-entered offsets; only
  the default for NEW ships moves.
- `ASV_MAX_SPEED_KN` = `propulsion.speeds_kn.high`, backing `Roc.closing_kn()`/`closable()`.
  RTH to a moving mothership only converges with a real overtake margin; below
  `CLOSE_MARGIN_KN` the card, `home_intent` and the RTH note all say it is unreachable.
**This is the `HULL_A_LAT` staleness trap** — an import-time-only derived constant goes
stale on a live vessel switch. Verified live: DriX→small boat moved the new-ship default
46.3→20 m and re-based the closing check 14→6 kn.

`gps_sim.py` — NMEA-0183 emitter (RMC/GGA, XOR checksums, TCP server or UDP), the "real
GPS feed" stand-in. The tracker can spawn one per ROC (`--parent-pid` reaped). Ingest
verifies the checksum and rejects a void fix: a GPS feed is untrusted input.

**Test:** `python tests/roc_tracks.py` — 17 assertions, proven by mutation (drop the relative
branch → 4 fails; let a staged ROC be HOME → 6 fails; hardcode the standoff → 9 fails;
skip `configure_vessel` → 11 fails; skip the checksum → 14 fails). Run by the pre-commit
hook. Also ported in the same pass: the **Mission card** (then `#missionPanel`, one readout
for every commanded run; **merged into the vessel-status card later the same day** — see
that section) and the **SURV whole-pattern MOVE GRIP** (`patDrag==="M"` — crosshair
at the A-B center translates all CAMP anchors by one delta; corner handles win hit-test
ties — **but it was buried under the boat marker and unmentioned in the hint until
2026-08-01; see that section**). **NOT ported, by decision:** the sonar/payload subsystem — it hardcodes a specific
two-sonar fit and would need a vessel-declared `payloads` block first, and the single-beam
echosounder console is built from vendor manual citations and proprietary telegrams that
this console's sanitization rules forbid.

## Keep docs current

**THE START HERE HANDOFF IS REFRESHED IN THE SAME COMMIT AS THE WORK — Andy's standing
instruction (2026-08-02). Not as a follow-up commit.** Five separate "refresh the handoff"
commits were made in one session, and **each one immediately falsified its own `HEAD` line**,
because the refresh moved the tip it had just named. Folding it in ends that: the handoff
lands with the change it describes, and there is no trailing docs commit to invalidate it.

**Since 2026-12-12 the handoff is an entry at the top of `HANDOFF_ARCHIVE.md`**, with "Where things stand" at
the top of this file brought up to date. One that records its own work's commit hash and hook run follows in a
Markdown-only commit right after the work: the hook runs no suites for it, and the hash it names exists.

**Which is why the "Repo" line no longer quotes a hash.** A self-referential pointer cannot
be right — a commit cannot name itself. The session list carries hashes, which are
historical facts that never rot, and the tip is one `git log --oneline -5` away.

**Every commit that changes behavior updates, in that same commit:** the handoff (an entry at
the top of `HANDOFF_ARCHIVE.md`, and "Where things stand" above) · any section the change touches · the suite table if a suite was
added · the relevant README(s) — `README.md` (overview + "Using it"), `README_SIM.md` (sim
model / command flow / endpoints / walkthrough), `README_PLAYBACK.md` · and
`node build_docs.js` if a generated document covers it. Internal-only refactors need none of
it — say so in the commit rather than silently skipping.

**THE WHOLE `docs/` DOCX SET IS GENERATED** (docx-js; `npm install` in `tools/` first; output
paths are script-relative). **Never hand-edit a docx** — edit its script and rebuild. If
one does get hand-edited in Word, diff the text against the generated version and fold the
edits back INTO the script. All four are brand-free by rule: the console core names no
vendor; vessel FILES may name real vessels, since that is data rather than branding.
**A fifth generated artifact sits beside them:** `ASV-Console-Programming-by-Conversation.pptx`
(added 2026-08-05, Andy's request) — a presentation on this project + the DES schema for a
graduate audience. **Its generator is `tools/build_deck.js`** (`npm install` covers it —
pptxgenjs is in `tools/package.json`); a rebuild was verified to reproduce the committed
deck's slide XML byte-for-byte. Same never-hand-edit + only-commit-on-change rules as the
docx set, with the hash check on `ppt/slides/*.xml` instead of `word/document.xml`. Its
icons are pre-rendered into `tools/deck_icons.json` — regenerate ONLY when changing them
(`tools/build_deck_icons.js`; its heavy deps are deliberately not in `package.json`).
It is NOT covered by `docs_valid.py` (which globs `*.docx` and asserts exactly four), and it
names real outside projects and vendors by design (the Starlink / Q-Hub / DeltaT case-study
series; NOT the sibling) — presentation content is Andy's authored material, like the
maintainer notes in this file, and the sanitization rule is scoped to CODE.

```
cd tools && node build_docs.js     # rebuilds all five
```

| script | → `docs/` | for |
|---|---|---|
| `build_quickstart.js` | `asv-simulator-quick-start.docx` | first-time users, ~20 min to a running survey |
| `build_quickstart_page.js` | `asv-simulator-quick-start-one-page.docx` | the Quick Start on one page, the chart's `?` button (2026-12-04); ONE page is the point - doc_buttons.js 7b counts them |
| `build_ops_manual.js` | `asv-simulator-operations-manual.docx` | operators: safety, display, every behavior, contingencies, checklists (17 ch) |
| `build_tech_manual.js` | `asv-simulator-technical-manual.docx` | engineers: architecture, API, formats, extension (15 ch) |
| `build_dev_guide.js` | `asv-simulator-development-guide.docx` | contributors: testing philosophy, defect shapes, case studies (10 ch) |

**`tools/docx_kit.js` holds the shared formatting** — extracted 2026-08-02 when the set
grew to four, and the tech manual's `word/document.xml` is **byte-identical across that
extraction**, which is the only reason the refactor was safe. Add a document by writing
`build_<name>.js` against the kit, listing it in `build_docs.js`, and adding it to the
document-set table in the tech manual AND `README.md`. **A review REPORT is not a set document:**
it is a dated Markdown file in `docs/` rendered to Word by `tools/review_to_docx.js docs/<report>.md`
(2026-10-16); `docs_valid.py` globs the manuals by name, so a report's `.docx` beside them is fine.

## Not yet done

Git repo with a PRIVATE GitHub remote, `AndyMcLeod/ASV-Console` (branch `master`; this line said "no GitHub
remote" long after one existed - corrected in review #27). [2026-12-03: the remote is PUBLIC now - it answers
`git ls-remote` with no credentials - so nothing private goes into a tracked file: no email address, no path under
a user profile, none of his data.] `RealVcu` command/telemetry codecs are
unimplemented by design (this is a simulator). Design docs: `PLAN.md`,
`ASV_BEHAVIORS_PLAN.md`, `ENC_PUNCHOUT_PLAN.md`.

---
