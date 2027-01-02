# ASV Simulator Console

A browser-only command-and-control (C2) shore station and simulator for **survey ASVs**
(autonomous surface vehicles), from a ~1.9 m battery boat to the 7.7 m diesel **DriX H-8**.
Each hull is a profile under `vessels/` (see *Vessel profiles*); **the default is the DriX
H-8 with the Kongsberg EM712 gondola**. Plan a survey (or
search pattern, or a transit line) on a live NOAA-ENC chart, and run it — or a
one-off **Go-To / Return-to-Home / Hold / Transit** behavior — on the boat's
Vehicle Control Unit (VCU), while watching position (decimal degrees),
heading, speed, **energy** (fuel, endurance and range on a diesel hull; battery voltage
on an electric one) and autonomy state.

Every commanded motion is planned **clear of charted ENC obstacles** (shoreline,
piers/docks, and shallow water) — the console extracts a **nogo model** at startup
and routes Go-To, RTH, search, transit and survey transits around it.

Python-3 standard library only. **No pip, no build step, no bundler** — the page
and its ES modules under `static/js/` are served exactly as written. Seven of those
modules (`core_geodesy.js`, `core_geometry.js`, `core_turns.js`, `raster.js`,
`keepouts.js`, `routing.js`, `contracts.js`) began as copies **vendored from `asv_core`**.
The `core_` prefix marks the three whose natural name is already taken by a module of this
console's own.

> **⚠ Two of them are this repository's files now** (2026-08-31): `core_turns.js` and
> `keepouts.js` carry local safety changes — the turn that goes *away* from a dock rather
> than being abandoned, and the live clearance measure — that `asv_core` does not have.
> Their vendor headers still say *"DO NOT EDIT THIS COPY"* and name `tools/vendor.py`;
> **that instruction is wrong here and running it would silently delete the fix.** Each
> file opens with a note saying so, and `tests/clearance_guard.js` is what would catch it.
> A drift report from that repo is correct and expected. The other five are still plain
> copies and are still best changed at the source.

The console's own modules beside them include `guard.js` (what is AHEAD of the boat and
the four-rung ladder that answers it) and `hold.js` (where a boat is asked to hold, and how
much water it has there: a target inside a keep-out is held OFF at the nearest clear water
in any direction, and every holding command tells the vessel the radius certified clear
round its hold point (clear of the chart and of the AIS contacts the guard sees), so a boat set off station re-approaches direct only inside that
water and is routed back beyond it).

Run it, a
browser tab opens. Defaults (speeds, turn rate, keep-clear buffer, search-pattern sizes)
come from the active vessel profile, so they are the DriX's unless you start on another
hull with `--vessel <id>`.

> **The RC transmitter is master.** This console is *additive* shore-side C2. It
> never replaces the RC transmitter, whose Autonomy switch (Sw A) and E-stop are
> the true failsafe. Autonomous-only by design — live manual driving stays on
> the RC.

## Status — Phase 0 (sim-first, no hardware)

The VCU's shore-side wire protocol is left unspecified in this simulator (a real
integration would supply the vehicle's own frame format). This build runs the **entire UI, command flow and
safety model against a built-in simulator** (`SimVcu`). The real-hardware path
(`RealVcu`) opens the transport for reachability but **refuses to send commands**
until the protocol is captured — it fails honestly rather than emitting an
uncertain frame to a real boat. See [PLAN.md](PLAN.md) for phasing.

Sim mode drives the whole console with no hardware — see
**[README_SIM.md](README_SIM.md)** for a full description and step-by-step
operating instructions (GUI + headless API), the boat model, the command flow,
and the safety gates. Sim mode also runs an **environmental simulator**: it pulls
**real-time wind + sea state** from the nearest NOAA buoys - and, for what no buoy in reach reports,
**NOAA's forecast for the hour**, which its line under the compass rose then ends `~` - and pushes the boat off
course (a steady crab + a gust-driven wander the autopilot steers out) — toggle or
read the wind and the sea under the chart's **compass rose** and the effect on the Navigation card's **Set / crab** row (sim only; a real
boat feels real weather). **On a real link neither the buoys nor the water's density is read at
all (2026-12-06):** both monitors stop when a real link connects and hold no reading, where they
used to go on reading at the simulator's last position every ten minutes; the next simulator
link's first fix starts them again, and a manual override and the on/off switch are kept. There is no ENV card — override or disable the forcing over
the API (`POST /api/env`); disabled, the simulator applies no wind, no waves and no tidal
stream, which is what a calm, repeatable rehearsal needs. **Switched back on, it reads the buoys and the
water's density at once (2026-12-06):** a switch that was off at the next simulator link's first fix, or
through a move of more than 5 km such as a port switch, used to leave the wind off, or the old water's
density, for up to ten minutes. With nothing read yet - after a real link, or at a start -
`/api/env` and the Density row say `reading the nearest buoys` / `reading the nearest stations`
until the first reading is in, `not read yet - the last read failed` when that read failed, or
`environment switched off - not read` while it is off; `waiting for a GPS fix` is said only with
no fix.
**Every Reset, Spawn here, port switch and vessel switch starts the live readings over (2026-12-14):**
the wind and sea, the water's density, the water level with its surge and tide chart, and the current
are each read again at once where she is put down, and their timers start from zero. What was read in
other water - more than 5 km off for the wind and the density, 3 km for the water level, 1 km for the
current - is dropped there and then, so no row goes on naming the last place's buoy or station; what
was read nearer is the same water's, and stands until the new reading lands, so a Reset at her dock
with NOAA out of reach keeps what it had, its age growing. The density is also read again as soon as
the buoys are in, for their water temperature: it used to take the last place's, and keep it for ten
minutes. A level typed in the Water m box, a wind set over the API and the on/off switch are the
operator's own, not readings, and a Reset keeps them (`Engine.connect`, `put_down`,
`tests/reading_age.py`, `tests/run_link_control.py`).
A **wind rose** sits on the chart itself — a graduated
compass ring with the wind needle and `wind N.N GN.N kn DDD°` (speed, the gust after a G where one is reported, from-direction) beneath it,
both red (gray with no live wind), the needle's solid half pointing where the wind goes and its pale half where it is from,
drawn with a transparent background (no card, no chip) and **draggable anywhere on
the chart**; it remembers where you put it and is clamped back into view if the
window shrinks. **The sea has the line under the wind's**, `sea H.HH m T.T s DDD°` (significant wave height, period,
from-direction), **and an arrow of its own on the ring, in a green that is its line's color too**: a shaft with two open
heads, pointing where the waves are going (the line's direction turned about), drawn under the needle so a wind along it
stays whole, and there wherever the line gives a direction (`roseSeaToward`, `ROSE_SEA_ARROW`;
`tests/panel_drag.js` 27o-27r). A line ends `~` where it is a forecast or an estimate from
the wind. The Mission Status card has no Wind row and no Sea row: the rose is where both are read, and **a pointer resting
on the rose or its lines brings up a tip** that says where each was read from, the age of the oldest buoy report behind
them, what the G is, and a monitor whose last update failed (`roseWindSay`, `roseSeaSay`, `roseTipRows`,
`updateRoseTip`; `tests/panel_drag.js` 27g-27n, `tests/reading_age.js` 6-6h). The rose's radius is 73.6 px
(`ROSE_R`, the one number its rings, arrows, lettering and tide curve are all sized from).

**The status bar is one line on a screen 1,536 px wide, and two lines where the window has not
the room** (2026-12-25, Andy: "Compress ASV Status bar to one line if possible."; 2026-12-26,
asked whether to cut its content until it fits that screen: "Yes, cut it to one line"). It is a
wrapping row of two groups, and one line needs their two widths side by side: 1,474 px on a page
just opened (the Controls pill and the three station windows' pills showing), 1,488 px with a
controls window open, 1,531 px with its cards brought to the chart, and a warning's own width
more. What was cut to get there: the bar's name ("ASV Status"), the POS, UNITS and TIME labels
(each value says what it is, and its tooltip names it), the two pickers' width (each was as wide
as its longest row; the port picker is 127 px now, 16 characters of a name, and the vessel
picker 183 px, 25 characters, with an ellipsis where a name is cut), and 2 px from each side of
every pill and from every gap. In a narrower window, or with a warning up at 1,536 px, the
readouts go down a line as one block, still packed from the right, so their place across the
window is the same on either line (39 px tall on one line, 65 on two). `tests/status_bar.js`
1b adds the bar up from the page's own rules and 1c holds the pickers.

**The two groups (2026-10-14).** From the left is the console:
the port and vessel pickers, the link, the autonomy state, Playback, Controls, the station
windows, and last any warning that comes and goes (`RESTART CONSOLE`, `DISK LOW`, the
supervisor's pill), so one appearing moves nothing already there (only a warning too long for
the room left can add a line, and that moves the readouts down, never sideways). From the
right is the vessel's live data - her position, HOME→, WPT, the units (METRIC / SAE) and the
time - each at a fixed width sized to its longest value, so nothing in either group moves as the numbers change. (Her
speed, heading, course, pitch and roll are on the Navigation card and the energy pill on the
Engineering card since 2026-12-24: see *The Navigation and Engineering cards*, below.) Until then it was one line that wrapped inside the
readouts on most screens, and the readouts jumped between lines as their widths changed. The
readouts are about 606 px long and fit a window wider than about 640 px; a narrower one wraps
them, always at the same place.

**Operating port + vessel — two choices, not one.** The top bar carries two pickers.
The **port** is *where you are*; the **ASV** is *what you are driving*. Selecting a port
sets the chart's opening view and, in sim, where the boat spawns — switching hull no
longer moves the boat, and switching base does. Shipped bases: **New Castle, NH**
(primary — Piscataqua River off the UNH Judd Gregg Marine Research Complex) and
**Lewes, DE** (the UDel Hugh R. Sharp Campus pier). `--base <port_id>` picks one at
launch.

**Ports you add are retained**, and there are two ways to add one:

* **⊕ Find port by name…** — type a place (`Nome, Alaska`) and the console *goes there*.
  The name is geocoded, and then — this is the part that matters — the result is
  **snapped to charted water deep enough for the selected hull**. A geocoder returns the
  center of a *town*, and a town center is on land: Nome resolves to a street corner, and
  the console moves it 600 m to charted 3.6 m water before calling it a berth. If no
  navigable water is charted nearby (somewhere landlocked, or off-chart) the port is
  still created at the place center but **flagged unverified with the reason**, never
  presented as a berth. A name that matches nothing is refused outright. **If the chart
  itself cannot be read** (NOAA's chart service not answering) the console says so: the
  port is created at the place center with the water *not checked*, and the banner says to
  find it again once the chart answers - an outage is never reported as "no water here"
  (since 21 November 2026; `tests/enc_extract.py` 14, `tests/port_slew.js` 17e, and
  `tests/data_routes.py` 12g/12i SKIP on it rather than failing or passing on the outage).
* **+ Save this view as a port…** — pins the chart's current center under a name you
  give it. This is the refinement step: once you can see the berth, put it exactly there.

Either way the entry is written to `ports.json` and is in the list from then on. That file is your **live registry** and is not tracked by git — the repository ships `ports.default.json`, which is copied to it on first run, so the bases you add are yours and never show up as repository changes. Both
pickers refuse while armed or running, for the same reason: moving the base under a live
boat is as incoherent as swapping its physics.

**In the simulator either switch is a power-cycle, the same one as Reset** (2026-11-11). The
boat comes up fresh at the base's spawn and **Home goes with her**, re-seeded at her first fix
there; the launch grant and her old behavior go with the old boat. Before, both switches only
reconnected, and the new boat came up at the new base with everything the old one held: Home
stayed at the OLD base (a base past the 50 km a return is routed left the RTH refused, and
nothing re-armed it - Home is seeded only while it is empty), a ROC that owned Home kept
planting its point there, and the grant stood. A Home you set by hand, or a ROC you chose for
it, is dropped as at Reset: set it again at the new base. `tests/run_link_control.py` 22-22d.

**Changing base is shown as the journey it is.** A **MOVING BASE** card comes up over
every other card the moment you pick — before the console has even been told where the new base is — and stays up
through the whole change, naming what is still outstanding: the lookup, the slew, then
reading the chart for the new area. It clears when the area is *ready*, not on a timer.
Under it the chart **slews**: it zooms out until both bases are on screen, crosses at a
constant speed across the glass, and zooms back in over the new one, with the two bases
ringed and named and the leg drawn between them. That last part matters because the tiles
for a place the console has never visited do not exist yet — the leg is drawn on the
overlay, so the move is legible over empty chart. The pan holds a constant *screen* speed,
so a 5 km hop and a 14,000 km one look the same and differ in time by the log of the
distance; touching the chart at any point ends the slew immediately **on the destination**.
Arriving is the quick part: the new area's keep-out model is extracted before the card
comes down, so the console is never sitting at a new base with the old sea's zones — or
with none, which is what it used to do.

*Previously the console opened on a hard-coded Lake Erie position belonging to neither
the vessel nor any base, and each hull file owned its own spawn.*

**The vessel marker is an isosceles triangle** with the sharp end down the **line of
travel** — course over ground while making way, falling back to heading when stopped
(below ~0.3 kn the COG is fix noise, and a marker that spins with it is worse than one
that holds). It replaced a circle, which showed where the boat was and nothing else.

Its color is **the hull's own**, carried in `vessels/<id>.json` as `display.hull_color`
(and an optional `hull_color2` for a two-tone livery, filled across the aft third) — a
property of the boat, so it lives with the boat rather than in a table of vessel ids in
the page. Shipped: **yellow** for the small survey launch, **red** for the DriX. A vessel
file that names no color falls back to the chart's default, so older profiles are
unchanged.

**AIS contacts use the same glyph**, smaller — they are boats, and drawing them as a
different shape would say they were a different kind of thing. Each points down its own
line of travel and is colored by ship type: **green** cargo, **gray** military, **blue**
fishing, **black** tug / tug-and-tow, **pink** sailing. The remaining categories are
chosen only so no two collide. A contact reporting neither course nor heading is drawn
bow-north with no speed stalk — the missing stalk is what says it has no track.

The outline is picked from the fill's own luminance, light on a dark hull and dark on a
light one. That is not decoration: the chart ground is near-black, and a black tug drawn
with a dark edge measured as *invisible* on the live canvas.

**Surveying is not the same thing as being on a survey.** The vessel card carries two
rows, and the distinction between them is a paradigm the rest of the system follows:

* **Mode** — the behavior the *run* is in (`survey`, `goto`, `rth`, `transit`). It stays
  the same for the whole run.
* **Doing** — what the vessel is doing *at this moment*. **SURVEYING means it is on a
  coverage line, and nothing else does.** The approach out of the harbor, every reversal
  between lines, a hop between separated coverage regions, a Go-To, a Return-to-Home —
  all **TRANSITING**: under way, but not acquiring coverage. Holding and idle are their
  own states, and a boat holding station *on* a line is holding, not surveying.

So a run can read `Mode SURVEY · Doing TRANSITING — approach to the survey area`, which is
the honest description of a boat an hour from its first line.

**Why it is drawn this sharply:** sonar is collected *continuously*, so nothing downstream
can tell coverage from transit by looking at the data — it has to be told. Every change of
activity is written to the session log with its time and position, so a recorded run can
be segmented into "these pings are coverage on line 7" and "these were acquired on the way
there" without re-deriving the classification from the track. One classifier, one answer:
anything that needs it reads `currentActivity()` rather than deciding for itself.

**And the recording describes the whole mission (2026-11-05).** Each session opens with what it
is: the hull, the base, the build and git commit, the clock zone, and the plan on disk. Every
plan the link is given is a `plan_loaded` record, and every run has a `run_start` and a
`run_end` (time, distance, energy, how it ended, and `guard_s`: the run's seconds by the
clearance guard's rung, off and blind among them, counted by the console from the supervising
tab's posts, with `unreported` for time no tab reported - a run driven with no chart page open is
all of it). A full `state` snapshot is written at least
every 10 s (comms, ROCs, the supervising tab). The environment is its own `env` stream, written
when a value changes (wind, sea, set, current, water level, density and each buoy's own row -
the buoys' rows on a simulator link only: a real link's recording carries none, 2026-12-06).
Targets are recorded by the console itself, every 10 s, with no page needed: AIS and the ROCs
today, and any sensor registered later. Sixty seconds before and thirty after a safety event
are kept at 4 Hz. The page posts what only it knows on change: the nogo readout, History rows,
the guard bar and its rung, the LINES table, and the keep-out model, chart ink and AIS keep-outs
the guard was steering by. Playback (`/playback`) resolves all of it at its cursor and puts
every other record kind on its timeline, so a replay populates the same cards the operator
watched. [README_SIM.md](README_SIM.md) §9 lists every record.

**And the recording goes quiet when there is nothing to record.** In the simulator, once the
boat has been home and idle for ten minutes (holding or stopped within 25 m of the home point),
the routine stream — state, telemetry, the page's activity and health rows — stops,
with one `log_quiet` record saying so; commands and lifecycle events still land. Planning a
mission (a plan saved with lines, or uploaded) or commanding the boat (Start, Go-To, RTH,
Transit) writes `log_resume` and the stream is back. The simulation itself keeps running and
the console stays ready; it is the file the rule is about. A real vessel's record never
pauses. `/api/state` carries `log_quiet`; `--log-quiet-s` shortens the wait for a harness
(`tests/log_quiet.py`).

**Intent — what, why, and what next.** The section under Run on the **Mission Status** card,
answering the question a moving track raises: *why is it doing that?* Three parts, updated
every telemetry frame. It was its own draggable pop-out behind an `INTENT` chip until
2026-09-05; the chip and the pop-out are gone, and it sits under the Run section on the
card that already carries the boat, for the same reason that readout moved there —
the boat and what it intends were on two cards the operator had to keep apart on the chart.
It is a long readout in a narrow card, so **the card scrolls** (its header sticks, and the
card is resizable and remembers its size):

* **Now** — **what it is doing** (surveying or transiting, and which line or why), the
  mode beneath that, which waypoint of how many and what that waypoint is, bearing and
  range to it, **off track**, speed. Off track is the signed displacement from the leg the
  boat is *actually flying* — the waypoint it last passed to the one it is running to —
  **named with its subject**: `12.4 m right of line 3` while a coverage line is the active
  leg, `12.4 m right of leg 7→8` on an approach, a reversal, a Go-To or an RTH. It is the
  perpendicular to that line of advance, not the range to the segment, so it does not
  decay into range-to-waypoint as the boat closes a turn; and before the first waypoint is
  passed it reads `— no leg of advance yet` rather than a `0.0` an operator would read as
  dead on track.
* **Speed** — three rows, because one number answers none of the questions once there are
  three speeds. What the boat is **making good** and what it was **told** (`6.8 kn · told
  7 kn`); the **role** that value is for and why (`SURVEY — on coverage line 7 of
  22`), so 14 kn in the middle of a survey reads as *TRANSIT — approach to the survey area*
  rather than as a fault; and all three **settings** with the live one in bold, so a value
  can be checked without opening the survey card. When the clearance guard has the throttle
  the middle row says **SAFETY OVERRIDE** instead — the role is not why the boat is slow.

  **Transit speed covers everything that is not coverage and not a reversal**: Go-To, RTH,
  the transit out to the start of a survey, hops between separated coverage regions, a drawn
  transit line, and the Return-to-Home that chains after a survey ends.

  **A reversal and a region hop are told apart from the plan, not from where the boat is.**
  The gap between two consecutive lines is a reversal when it is within four times the plan's
  own median end-to-start gap, and a transit otherwise — so a gap where a line was struck or
  dropped (two or three times the spacing) is still flown as the reversal it is, while a hop
  to another region, which is many times it, is flown as a transit. **A long leg of a reversal
  is a transit too**: where two neighboring lines end at different extents the reversal has a
  straight between its two arcs, and a drawing added without a punch joins the two ends with
  one straight leg. A leg of more than 1 km is flown at the transit speed while she is on it;
  the arcs stay at the turn speed, and a reversal that only fitted at the slow radius is flown
  at the low speed throughout. For every transit at full throttle, set **Transit kn** (the
  Engineering card) to the hull's highest speed. The committed plan's
  duration estimate is billed by the same rule, which is why the vessel card's **Survey** row
  can read `@ survey/low/high`: each part of the run is timed at the speed it will be run at.

* **Clearance** — beside off track, and the other half of *where is the boat*: its live
  distance to the **keep-out model**, named (`4.2 m to a dock / pier`), with `CLOSING` and
  `SLOWED` when either applies. Shown whenever the model is loaded and not only when it is
  tight, so the alarm is never the first you hear of the quantity.

  **This is the buffer applied to the boat rather than only to the plan.** Every other
  keep-out check in the console runs at *plan* time — Go-To, RTH, transit, Punch Out,
  Upload — so until 2026-08-31 a boat wide of its own track for any reason closed on
  charted structure unwatched. Inside the buffer the console **alarms and names the
  feature**; inside it *and closing*, it **commands the low speed**, handing it back at
  1.5× the buffer. It slows and it **never steers**: slowing cuts the energy of a contact
  and buys turning room without taking a control from the RC transmitter, which is master
  and is the true failsafe. It commands nothing at all unless the boat is running, armed,
  not E-STOPped and not holding.
* **Why this route** — the planner's own reasoning, **captured when the plan was
  committed**: routed clear of the keep-out model via *N* waypoints, or direct because
  the straight line was already clear; whether it rode the keep-right lane and whether that
  lane was only **partial**; legs with **no clear detour** (unsafe, in red); a plan built
  with **no nogo model loaded**, which is not the same as a clean direct run. Plus mean
  **waypoint spacing** — the fastest way to tell a resampled smooth track (points meters
  apart, bearings swinging between neighbors) from a genuinely erratic route.
* **Then** — the next three waypoints with bearing, range and role, and what happens at
  the end of the plan (return home, hold, or a return that has already been refused).

The reasoning is recorded *with* the route and dropped with it — never re-derived, since
a re-derivation would describe the console's current state rather than the route being
flown. A plan committed before the page was loaded therefore says so outright rather than
showing an empty section. And it goes with the SESSION: a console restarted under a page
that stayed open comes back with nothing running, so the page gives up the route, its unsafe
legs and this reasoning, and the section says so (`Cleared with the route — the console
restarted, so this is a new session`). Until 2026-10-09 the last session's intent stood until
the first command of the new one. The **History** section under it is NOT cleared by a
restart: it is the last 20 things the console did, each with its time, kept in the browser
across a reload and a restart - until the next mission starts (below).

**History — last 20.** Below Intent, the Mission Status card lists what the console **did**,
newest first, each line with its time: every command it sent with the answer it got — the
server's own words (`Upload — Run plan uploaded (719 waypoints · ENC-routed, rth).`) or the
refusal (`Return home — refused: ARM before commanding the boat`, in red) — every note it
flashed, and every banner it posted (in amber). A note is on screen for four seconds and some
fifty messages share the one banner slot; the history keeps them. Twenty are kept per
browser, and a reload keeps them. A command sent again straight away is one line counted up
(`Speed low ×5`); a banner posted again moves its line to the top and counts up rather than
taking another, matched with its numbers set aside, so the two banners every page load posts
stay two lines (`Nogo established (583 nogo zone(s) …) ×3`). Commands are never merged past
the newest line, because their order is the record. Hover a line for the full text and date.

**A new mission starts its own history (2026-10-14).** When you command a new mission - an
Upload, a Go-To, the RTH button, a Transit, Sail passage - and the vessel takes it, the lines
from before your press go, and the new mission's history opens with its own planning and its
own command. The last mission's lines (why it ended, the hold she sits in) stay readable until
then. A refused command clears nothing: she is still on the mission she had. The end-of-plan
RTH, the low-fuel RTH, Resume, Continue passage, Upload from here and the Continue past a held
survey carry on the mission she is on and keep its history. Nothing is lost: every line is in
the session record, where playback shows it and marks where each mission began
(`MISSION NEW`). The Intent was already replaced by each new mission's plan. Another window
of the console (the controls window, a second chart page) takes up the cleared list too
(`tests/action_history.js` 14-16, `tests/command_result.js` 54).

**Surface current** (Mission Status card, `Current` row). The console also reads the surface
current **at the boat's own position**, and since 7 October 2026 it is **fused** from
station predictions and a model (`stream_fusion.py`) rather than read from one model:

- **NOAA's tidal current predictions** at the stations round the boat
  (tidesandcurrents.noaa.gov) come first. Each station gives a signed speed on its own
  flood and ebb axis, at its shallowest published depth. The tables are fetched a week ahead
  and kept under `charts/coops_currents/`, so the stream is there at sea and for any time a
  plan reaches. A subordinate station publishes only its slacks and strengths; between them
  the curve is the tide's own shape, a quarter sine from slack and a quarter cosine to it,
  not a straight line. Between stations the vectors are weighted by inverse distance
  squared, out to 3 km.
- **A gridded model** gives the pattern away from the stations: the NOAA **Operational
  Forecast System** the port names (where it names none, the one given with `--currents-ofs`;
  with neither, no model: the stations and PacIOOS carry the stream, and the card says no model
  is named, never the previous port's model, which a blank port kept until 2026-10-09), or a
  **PacIOOS** regional ocean model at Honolulu, Samoa, the main Hawaiian Islands and the
  western North Pacific. Where stations lie inside it, the model is **calibrated** to them
  by a gain and a time lag along each station's axis, and only where the fit is a fit.
  **A model the stations reject is left out near them** (2026-10-09): where no station
  within 15 km fits it and one there rejects it - the model has water at that station and
  the fit fails - a station reading stands alone and the tooltip says why; past the
  stations' 3 km reach the model still fills in. Measured at New Castle that evening with
  the console's own calibration: GOMOFS has water at only 7 of the 26 stations within 25 km,
  all at the harbor mouth, and there runs at about a tenth of NOAA's predicted strength
  (peaks 0.09-0.33 kn against 0.97-2.17), so none accepts it; blended in raw it had taken
  the port's reading from 0.64 kn to 0.47. DBOFS at Lewes, the same test: r 0.88-1.00,
  15 of 16 stations accept it.
- The two are **blended by distance** to the nearest station.

The simulator is **set by this stream at her own position, every tick**, so a boat running
up a river meets the river's own current as it changes, instead of one value for the whole
run. The row's tooltip names what the reading was built from: the stations with their
distances and shares, the model with its gain and lag, or why no model is in it. River
discharge is not a layer (it adds about 0.01 kn in the tidal water measured), nor yet the
global ocean model or live current meters; a position with no station in reach and no
model water still reads `--` with the reason. A source that cannot be read - a model's
server or NOAA's station list not answering - is in that reason with what failed (a
timeout, a refused connection, an HTTP status) and when it is asked again: after 1, 2, 4
and 8 minutes, then every 15 (2026-11-30; it had waited the whole 15 from the first
failure). `--no-stream-predictions` runs on the model
alone, as before: a deterministic or offline rehearsal, and what every test harness's
console is given, so no suite passes at slack water and fails at full ebb. Set is **where the water goes**, degrees true. Unlike the wind and the sea this is
**not** simulator-only: a real hull sits in real water, and while the simulator invents
the wind, nobody invents the tide. It is a *model prediction*, not a measurement, and a
different question from the **Set / crab** row above it — that is the leeway the boat is
actually fighting, except on a vessel link that reports no set of its own, where the row carries
this forecast and says "stream forecast" (see the last four open items, below). Every way it can fail to be a live reading is stated rather than
dressed up as a number: NOAA's model server down (a server error or no connection, said as
such since 2026-10-09 - it used to read "no cycle cached yet"), no cycle cached yet, no
model water at that position, or a value
**projected by whole tidal cycles** because no forecast frame covers now (marked `~`,
and refused outright past three cycles). The model fetch runs on a background thread, so
a multi-megabyte download never sits on a request. **When NOAA's model server is down the
console reads the same files from NOAA's open-data S3 bucket** (`ofs_s3.py`, 2026-10-09) -
still the standard library only: a small reader for exactly the HDF5 structures those
netCDF-4 files use, range-reading only the surface rows in the box round the boat (tens of
kilobytes a frame; a WCOFS cycle in about 15 s, LEOFS's 127 hourly frames in about 70 s),
written into the same cache so everything downstream is unchanged. Its range reads share one
TLS context (2026-11-14): one built per request, as before, loaded Windows' certificate store
for each of a cycle's hundreds of reads, and a Delaware Bay cycle (440 reads) took 42-44 s;
shared, 15-18 s (`tests/ofs_s3.py` 10). The tooltip says when a
cycle came from there. It reads each file's own time units, which differ by model (LEOFS
counts from 2015, SSCOFS from 2018, the rest from 2016) - **and since the same evening so
does the model-server path**: the vendored `currents.py` (fixed in `asv_core`) took every
model as counting from 2016, so it cached Erie's model a year late and Bellingham's two
years early and no frame ever covered now. It reads the units from each file's own
attributes now, and a cycle whose frames land outside the hours its file names give is
refused in words rather than cached misdated. A grid point or a station's sample whose value cannot be a
current (not a number, or a placeholder written as a very large number) is passed over, as land is. `GET /api/currents` (`?force=1` to
kick a refresh) serves the same reading headlessly. The **chart's wind rose carries it
too**: a single-headed **sea-blue arrow** riding the ring, pointing where the water goes,
with `current N.NN kn DDD°` beneath the wind's line, in the same format - the **Current** row's reading, labeled
so (it said `set`, and read as a second, disagreeing **Set / crab** row: that one is the whole set,
the wind's and the sea's leeway in it). It is a different *shape* from the
wind needle on purpose — wind is named by where it blows **from**, a current's set is
where it **goes**, and two needles differing only in color is exactly how one gets read
as the other. A projected (estimated) current draws **hollow** and keeps its `~`. And the
**Set / crab** row's own value is on the rose too: a shorter **amber arrow** out from the hub,
with `set N.NN kn DDD°` beneath (in the current line's place when there is none). Each reading
has one color, its arrow's and its line's. It is always
there - the vessel reports its set every tick - where the current needs a forecast: none at a
port whose entry names no model (`ofs`), nor while NOAA's model server is down.

Under those lines is **the mission's tide**: a small violet curve, one tide long at least, with a dot at the mission's
start and a dot at its end and the part between them drawn heavy. **The boat's own dot** is on it too, at the time now and
in the color of her icon on the chart. With no mission the curve is the tide round now where she lies, with her dot alone.
It is the Survey Window's tide strip read along
the route (`/api/water/series`, at each time the lowest of the route's points). Before Start the mission is the plan
drawn, from now or from its first survey's start time; under way its end moves with the card's own projection, the
way home in it when End of plan is RTH; after it, the dots stay where it began and ended until another plan is drawn
or another mission starts. So that her dot is always on it, the curve reaches on to now after a mission and back to now
before one that is still to start, up to three days in all; past that the oldest water goes, and a plan whose start is
days off shows its own tide without her dot. A mission longer than three days starts 1.5 h in from the curve's left, and the
curve runs on from there. Where her dot and one of the mission's fall together, as they do for a plan
that starts now, the mission's is a violet ring round hers. The start is kept across a reload.
A repeating run has no end dot, and a page opened on a
run it did not see start has no start dot. The curve carries no numbers, and a tide of less than 1 m is drawn low
rather than stretched to fill the height. `tide not read` stands in its place when the water could not be read.
Display only (`roseTideTick` / `drawRoseTide`, `tests/survey_window.js` 13-13h).

**Page-thread performance (2026-10-17).** Measured from 40 session logs and an instrumented copy of
the page: the chart page's thread had stopped 267 times in 40 sessions (892 s, median 2 s), mostly
as the keep-out model arrived and as Go-Tos re-read the chart, and its fuel row cost about 100 ms
every second for the whole of a run. Three fixes, no GPU: the mission card walks the fuel projection
every 10 s (at once for a new plan or a jump in the level) instead of every second; the controls and
chart are always separate windows (above); and the walk over the chart's seabed edges that finds the
floats NOAA leaves out (266-528 ms of the page's thread per chart read) runs in a worker
(`static/js/skin_worker.js`) on the extract's own bytes, with the page walking it itself exactly as
before whenever the worker cannot answer for that extract. A chart read lands up to about a quarter
of a second later and the page no longer stops for it. The extract's parse and the model's build stay
on the page: measured, receiving them from a worker cost as much as doing them.

**The chart's layers off the page, and the route's grid faster (2026-10-17, items 4 and 5).** The ENC,
keep-out and shore-band layers are drawn in the same worker, from its own copy of the extract, with the
page's own drawing (`static/js/chartlayers.js`); the page shows the last picture, moved or scaled,
until the new one arrives, and draws a layer itself as before whenever the worker cannot. At New
Castle a zoom held the page for one frame of 96-197 ms; now the longest is about 10 ms, and the
worker's picture is the page's to the byte. The route search's grid (`static/js/raster.js`) is built
in about half the time and is the same grid, so the routes are the same. A GPU version of it was
weighed and not built: it cannot draw the same cells, and the grid must never under-draw a keep-out.

**Bug and reliability review (2026-10-16).** Six area reviews of the whole project, every finding
re-verified, 28 findings repaired the same day, each with a check that failed on the code before it; the
report, with file and line for each, is [docs/review-2026-10-16.md](docs/review-2026-10-16.md). What an
operator can see of it: a route is never shipped across a charted line from a berth alongside it, nor under
its buffer; a passage's hold survives a page reload, a take-over and Drop passage (End of plan does not send
her home from it); LINK LOST stops the run and says so, and LINK RESTORED says she is stopped and disarmed -
check her, then ARM; a second console on the same port exits saying so instead of serving nothing; the
states' speed zones never hold a chart read past 6 s (a slow service's tiles arrive behind the answer, said
as still being read); the current readout keeps refreshing while NOAA's model server is slow (the look goes
on behind it, said), an unreadable cycle is set aside and fetched again, and a boat moved out of the water a
cycle was read for has it read again where she is now; an E-STOP is taken from any tab
but released only from the supervising one; a session log that cannot be written says so once and stops
rather than silently (since 2026-12-12 it does not stop: the file is opened again and what happens meanwhile
is held and written late - *Session recording*, under "Using it"); and a sleeping laptop no longer moves the
simulated boat an hour's way in one tick.

**Review of the updates (2026-10-18).** Six area reviews of every change since the 2026-10-16 review
(26 commits: the chart read's partial handling, the lock transit, the planner changes, the page's
workers and windows, the server, the tests and documents), every finding re-verified, 33 of its
34 findings repaired the same day with checks that fail on the code before them (the 34th, a spelling rule's
gaps, handed to a parallel session); the report is
[docs/review-2026-10-18.md](docs/review-2026-10-18.md). What an operator can see of it: a lock transit
ends only once she is past the far gate, is ended by any other command, waives one gate at a time and
takes its points exactly or not at all; nothing is commanded while the link is LOST, and LINK RESTORED
says where she stands; a chart answer that came from a failure is asked again, not kept as "no chart
here"; a read that lost a marina's layer is unread water, not a whole chart; the NOGO row keeps saying
a failed read in place of the earlier read's zones, and its retry no longer dies on a tide tick; the NOGO key
names the floor the overlay is drawn at; every long distance follows the units pill; the controls
window does not read red while the console restarts; a ship anchored just outside the chart box is in
the plan's model; a dead NMEA peer is noticed within a minute.

**Robustness and polish review (2026-11-29).** Six area reviews of the whole application at `1f63658`
(131 commits past the 2026-10-18 review), every finding re-verified, the planner's repairs reviewed
adversarially twice, 57 of its 60 findings repaired in the same session, each repair to the code with a
check that fails on the code before it (31 and 51 by checks that failed there only now and then, 53 by
the checks that read its renamed fixtures, green on both); the three open, and what other repairs leave,
are listed in its Outcome; the report is [docs/review-2026-11-29.md](docs/review-2026-11-29.md). What an
operator can see of it: a route keeps its buffer on the leg from each end into the search's grid, and
from a berth alongside is led out no nearer what she lies alongside than she is, less a quarter of the
buffer, never under 0.05 m - held exactly, and again after the smoothing, since 2026-12-11 (58 and 59: a
leg out of a berth that near came 0.019 m off a pier between two of the check's points, and a Go-To's
smoothed first leg 0.8 mm off); a berth far up a long slip is refused, in words that do not yet say why; a row of rocks
too close to pass between reads as a wall, and the raster closes some narrow water it used to leave
open; a goal across the 180th meridian no longer sends the planner round the world (the chart read
across 180 degrees is still open, so a Go-To there is still refused), and a passage
across it is refused in words; after a drift-in, Stop and Start fly the plan at its own speed; an empty
tank or pack takes the way off and she drifts; Stop and the other commands no longer wait behind a big
plan's autosave; a clock step neither stands her down nor holds the stand-down off; a refused save
turns no backups, and a backup held open loses no plan; a settings file that will not parse is said in
the console's window and, if it holds anything, copied aside - never written over unseen (one that cannot
be opened is said, not copied) - and one in the wrong shape no longer stops the console starting; a
chart-cell host (NOAA's or the Corps') that drips the body of its answer is given up at the deadline; a
cut chart tile is never written to the cache; a survey that defers more lines than 2,000 runs can
record says so; a CSV with a column naming its areas comes in as those areas (and since 2026-12-11 a
name that comes back further down as another area of that name: 33); an area outline that
crosses itself is refused at the crossing, as is one spanning 180 degrees or in a coordinate system the
page does not know (and since 2026-12-11 a GeoJSON naming EPSG:4326 written latitude first is read so
where that puts it nearer her, and said: 36), and a port row whose id is a number is refused; the Duration field shows the
duration it took, and 0, a negative or a word keeps the one that stood (only a blank clears it); a span
of time reads in the page's own words, "1 h 5 min" (since 2026-12-11; 1 h 59 min 30 s read "1h 60m":
46); on a
narrow window the command bar wraps inside the window and is drawn over the vessel card, so the card
no longer covers HOLD, RTH and E-STOP, and the RC banner, the readout, the NOGO key and the alerts card
rise with it - and since 2026-12-11 a card dragged onto the bar stops above it, the cards over the bar
end above it, the NOGO key steps clear of the Path planning card, and the chart's credit stands beside
the bar (39); a plan's buffer over 200 m loads at the control's 200 m cap (a hull's own larger buffer
still floors it); the depth floor is said as the one in force; a reload during a chart read logs no
failure; and the spelling suite, which now reads every page module and the playback and catches a stem
after a short list of prefixes ("relabelled") and five words its list lacked ("manoeuvring", "learnt" and
three more), finds none of its British spellings in the page, its modules, the playback, the server or
the manuals' builders (a name in code, such as `roseCentre`, and a word its list still lacks, such as
"maths", pass it; it does not read this README or the notes beside it, or the tools' JavaScript besides
the builders; and since 2026-12-11 it reads the suites, the commit hook and the other Python files too,
all but the copies vendored from asv_core, whose spelling is asv_core's).

## Run

```
python asv_console.py --sim            # simulator, opens a browser tab
python asv_console.py --sim --browser none --port 8791   # headless, no auto-open
python asv_console.py --sim --vessel ben_cworker4        # start on a different vessel profile
python asv_console.py --sim --single-window               # one window (no controls window)
python asv_console.py --sim --ais-collect-km 250          # collect a wider AIS area (sparse feed coverage)
python asv_console.py --sim --ais-heartbeat new_york      # the AIS heartbeat: busy water that tells a live feed
python asv_console.py --sim --no-keep-awake               # do not keep this PC awake while she runs
```

**Windows: `start_sim.bat`** is the same thing for a double-click, and is what a desktop
shortcut should point at. It finds the project from **its own location**, so the repo can be
moved or cloned anywhere without editing it, and resolves the interpreter through `PATH`
rather than a pinned path (the Microsoft Store build of Python lives under a
version-stamped directory, so naming the executable outright breaks at the next upgrade).
It **forwards any extra arguments** to `asv_console.py`, so one launcher also serves a
variant shortcut — `start_sim.bat --vessel ben_cworker4`, or `--port 8792` for a second
console beside the first. The window it opens *is* the console: closing it stops the run.

To put it on the desktop, run the script that builds it:

```
powershell -ExecutionPolicy Bypass -File tools\make_shortcut.ps1
```

It resolves the project from **its own location** and writes that into the shortcut, so
there is no path to edit and no way to end up pointing at a folder that has moved — clone
or copy the repo anywhere, re-run it, and the shortcut is right. It picks up
`tools\asv.ico`, asks Windows where the Desktop actually is (this matters on a
OneDrive-redirected profile, where `%USERPROFILE%\Desktop` is not it), and **verifies by
reading the shortcut back** — `Save()` accepts a target that does not exist and would
otherwise only fail on double-click. Re-running overwrites rather than making a second one.

`-Name` and `-Arguments` make a variant shortcut beside the first, since `start_sim.bat`
forwards everything through:

```
powershell -ExecutionPolicy Bypass -File tools\make_shortcut.ps1 -Name "ASV Console (BEN)" -Arguments "--vessel ben_cworker4"
```

The `.lnk` is not tracked in the repo — it is a binary holding absolute paths for one
machine. The script and the icon are what travel; between them the shortcut is
reproducible on any clone. (The old manual route still works: right-drag `start_sim.bat`
to the desktop → *Create shortcuts here*, then Properties → *Change Icon* → `tools\asv.ico`.)

**Multi-monitor.** On start the server opens **two** windows: the **main** window
(chart, status, command bar) and a **controls** window (`?panel=controls`) holding
*only* the control column and its pop-out panels — drag it to a second screen for a
clean chart. The tabs name themselves **ASV Chart** and **ASV Controls** so they are
easy to tell apart. The two are bridged over a same-origin BroadcastChannel: the main
window runs all the logic and owns the chart, the controls window mirrors its controls
and forwards your clicks and edits back. You still draw on the main window's chart. In
the controls window the buttons become a vertical column on the left and each panel or
table becomes a **draggable, resizable card**; the layout is saved to `localStorage`
(the chart's own buttons - `+`, `−`, `BOAT`, `CHRT`, `NOGO` - are on the command bar, left of
ARM, since 2026-10-15, Andy: "They are used for the chart so they should live there"; they stay
with the chart in either layout, and the column carries the rest; and since 2026-10-19 four more at
the bar's left end - `QUICK`, `OPS`, `TECH`, `DEV` - each open its document as a PDF in a new tab
(since 2026-11-19; the browser's own viewer shows it, from `/docs/<id>`, on this machine or any
other, and a tab the browser blocks is said with the address)
and restored next session. **The ALERTS card lives in the controls window** (2026-09-28, Andy:
"the pop-up alert messages are blocking each other or covering standing messages at the bottom
center of the chart screen"): the guard's bar with its buttons (PROCEED, CONTINUE AT LOW, RESUME,
ROUTE ROUND HER NOW, RELEASE LOW, CANCEL, LEAVE IT HOLDING), the standing banner and the flash
note are one card now, stacked so they never cover one another or the RC banner, with the last
six banners, notes and refusals listed beneath them so a note that faded is still there to read.
The card is mirrored to the controls window and hidden on the chart while that window is alive;
**ON CHART** on the card's head puts it above the command bar instead (and **TO CONTROLS** sends
it back). One place at a time: the choice is a single browser-storage key both windows read.
With no controls window — `--single-window`, or it closed — the chart shows the card whatever the
choice says, so the alerts never vanish. On the chart it drags anywhere by its head and keeps its
width wherever it is put (at most half the chart), and every line in it wraps (29 September, Andy:
"locks to the left of the frame and cannot be moved around. also, not all the lines wrap" — the
drag left the card's centering on, so it was drawn half its width left of where it was put and
held there, and the recent rows were cut off). The **Mission Status card stays on the chart window** — it is
not mirrored, because two copies of one card is a second place to look rather than a
second view; the chart window has the card, the top bar has the quick read, and the
controls window is the toolbar. The Navigation and Engineering cards stay on the chart with it
until one is sent to the controls window (2026-12-24). **A card in the controls window goes on while a
field on it has the focus** (2026-12-27): a list keeps the focus after a pick, so the card is brought
up to date around it, and a pick or a number half typed is never written over (`uiKeeps`,
`tests/ui_tooltips.js` 18b-18g). **Every card on the chart window is resizable** —
drag its bottom-right corner; the size is remembered per card, and only a size you
actually changed is stored, so a card's default can still be improved later. If the controls window is closed the toolbar and panels
return to the main window automatically, and a **⏏ Controls** pill appears on the top
bar to reopen it — so the console is never left without its controls. **They move only when
the window CLOSES** (2026-10-18, Andy: "Stop moving cards to chart automatically unless the
browser window closes. allow button to swap back and forth."): the controls window holds a
browser lock (Web Locks) for as long as it is open, and the chart waits on it, so the cards
come back the moment it is closed, reloaded or crashes - and never while it is merely slowed,
covered or asleep in the browser (it used to be 6-7 s of silence). A controls page from before
this, holding no lock, still goes by its silence. **To move them yourself**, while both windows
are open: the **⇄ Cards here** pill on the chart's top bar (it reads **⇄ Cards to Controls**
while they are on the chart), or the **⇄ Cards to chart** button at the top right of the controls
window, which then shows only a note and **⇄ Bring the controls here**. A controls window
opened after none takes the cards again. **More than two pages** (2026-10-10, Andy: closing the controls
window left the chart without its cards, and the alert card flashed): every start of the
console opens a chart and a controls window, and pages left open from before reconnect on
their own. **Each is a window of its own, never a tab** (2026-10-17): the console launches Edge (or
Chrome) itself with `--new-window` for both, because Python's request for a new window is a hint Edge
ignores and the controls window had been opening as a tab in front of the chart - and a page behind
another tab is one the browser throttles and then puts to sleep, while the chart page runs the
clearance guard, the speed governor and the RTH chain (40 sessions of logs held 4.75 hours of it
asleep). The ⏏ Controls pill reopens it as a window too. **A page load is never refused at the door**
(2026-10-18): the console sends every file uncached, so each load of the page asks for all its
modules at once, and with Python's standard listen queue of 5 Windows refused the overflow - in a
browser with nothing cached, opened as the console started, the page never started and no chart
window took supervision. The queue is 64. The controls window **watches the chart**
(2026-10-17): it asks the console every 2 s, and if the chart has stopped handling the console's
telemetry - closed, asleep in the browser or stuck - it says so in red across its top. While the
chart is only covered or minimized, slowed by the browser but still answering, a small amber note
in its corner says that. (The first version put up the red banner whenever the chart was covered,
so with the controls window maximized over the chart it stood through a whole run that went well.)
And the chart's **trail** has no hole where its window slept (2026-10-17): the console keeps her
track this boot, every 2 m, and a chart window that missed some of it - frozen by the browser, or
closed and opened again - fills in the stretch from the console (`/api/track`).
Only the **supervising** chart drives the controls window - it alone mirrors into
it, carries out its clicks and hides its own cards; a view-only chart keeps its own, and
TAKE OVER moves the controls window with supervision. Of two controls windows the
**newer steps aside**: it closes itself, or, where the browser will not let it, goes silent
and says ANOTHER CONTROLS WINDOW IS ALREADY OPEN. And the mirror is sent only when it
changes - it used to go out four times a second regardless. **A tip you are reading holds
still** (2026-10-14, Andy: "hovering tool tips flash rather than hold steady so I can read
them"): the controls window brings each card up to date IN PLACE after its first picture,
so the control under a still pointer is the same one through every reading change (it was
rebuilt, and its tip restarted, on each); and in either window a readout that rewrites its
tip while you read it changes the tip's words, never brings the browser's own tip back
under the pointer. **A tip is two sentences** (2026-12-01, Andy: they were "far too long and involved"),
then a line of its own naming the Operations manual section that says more -
`More: Operations manual 9.5 Punch Out`; what the tips no longer say is in those sections.
`tests/tip_brevity.js` holds every tip in the chart page's markup to it and every
reference in the page to a section the manual has. Pass
`--single-window` to skip the second window. Those two are all the console opens at
start-up. The official pages behind its readings are **offered, not opened** (2026-09-02):
a **`⏏ Tide`** pill on the top bar opens the NOAA CO-OPS water-levels page for the station
nearest the vessel — the station is derived from the live GPS fix, not configured, and the
depth correction behind it is an inverse-distance blend of up to 3 stations in range
(`--no-tide-window` withdraws the pill). A **`⏏ Weather`** pill does the same for weather —
the NDBC page for the nearest buoy, whose wind and waves drive the sim forcing
(`--no-weather-window`). Each pill appears once the vessel has a fix, and hides while its
window is open.

**Both of those windows follow the boat, in place.** The station is re-derived whenever the
vessel moves far enough — changing port, or simply steaming until a different gauge is
nearest — and when it changes, **the same tab re-points itself**. The trigger is the
*station*, not the port, so a port change that resolves to the same gauge correctly does
nothing, and a long transit that crosses into another gauge's range is followed even though
no port changed.

Each window costs **one click** the first time, from a `⏏ Tide` / `⏏ Weather` pill on the
top bar, and never again. That click is unavoidable: a browser blocks `window.open` without
a user gesture, and the pages cannot be framed instead (NDBC sends `X-Frame-Options: deny`).
Only a page can hold a window handle and navigate it, which is why the console — not the
server — opens these; the server gets no handle back from the operating system and could
only ever open a second tab beside the stale one. If the browser blocks the pop-up anyway,
the console says so and gives you the URL rather than leaving a pill that appears to do
nothing.

A **`⏏ Current`** pill (2026-10-09) does the same for the CURRENT, through the same one-tab
mechanism. The current is a blend — NOAA's tidal-current *predictions* at the stations round
the boat, and a gridded forecast model away from them — so the page is the source carrying
more of the reading: the heaviest station's NOAA predictions page, at the depth bin the
console read (`noaacurrents/predictions?id=DEB2102_21`), or the OFS model's own page
(`ofs/dbofs/dbofs.html`) where the model carries more. Hover the pill to see which, and its
share. Where a PacIOOS model carries it, PacIOOS's own dataset page opens instead. The pill
always shows: with no current data at the boat it is **ghosted**, still opening the page of
the model the port names (the console has no reading from it right now), or nothing when the
port names none (2026-10-09).

Independently of any window, the console **prints which gauge the correction came from and
what it is made of** whenever the station changes — that correction is applied to charted
depths whether or not a browser is open at all.

### Watching from another PC, and the login

```
python asv_console.py --sim --view 0.0.0.0:8792    # and a READ-ONLY port: other PCs watch, nothing commands
python asv_console.py --set-password               # the console's password, asked twice, not shown
python asv_console.py --sim --host 0.0.0.0         # other PCs command it - after the login
```

The console listens on `127.0.0.1` by default, because whatever reaches it can command the boat. **`--view`**
opens a second, READ-ONLY port: the same page and every GET it reads - the state, its stream, the plan - and no POST
at all, Stop and E-STOP included, each refused 403 in words. The page there knows it (the console makes its
`LISTENER_TOKEN` "view"): its command bar is dead to the last button and the top bar reads READ-ONLY PORT. It asks no
password, so it goes on a network only where everyone may watch.

**The login** guards the console's own port when `--login` asks for it, and always when `--host` is not this PC's own:
the console does not start such a port until `--set-password` has kept a salted PBKDF2 key (never the password) in
`login.json` beside the plan. Without a login the page goes to `/login` and everything else - a stop included, the RC
transmitter being master - is refused 401; a POST from another site is refused 403; a login lapses after 12 h unused
or at a restart; five wrong passwords in a row make that address wait, longer each time. **It is plain HTTP**: across
a network that is not wholly yours, reach the console through a VPN or an encrypted tunnel. Operations manual 15.6,
Technical manual 10.4; `tests/console_access.py`.

### Vessel profiles

The console studies ASV behavior **across different vessel types**. Every
vessel-specific parameter — hull/windage, speeds, turn rate, autopilot gains, an
**energy model** (battery *or* diesel fuel), planning defaults (incl. under-keel
clearance), spawn — lives in one self-contained file under `vessels/<id>.json`,
and that file is the single source of truth (the server and the UI both read it,
nothing is hardcoded twice). **The default is `drix08_em712`** — the DriX H-8 at Lewes as
she is fitted now, with the Kongsberg EM712 gondola. Profiles that ship: `zboat_1800hs` (a
small ~1.9 m battery survey ASV), the Exail DriX H-8 - a 7.71 m **diesel** survey USV that
shows fuel/endurance/range, not battery - as **`drix08_em712`** and as **`drix08`** (the same
hull with the original EM2040 gondola), and **`ben_cworker4`** - BEN, a 4.2 m diesel-waterjet
ASV Global C-Worker 4 surveying with an EM2040P (2026-10-10; it replaces `example_usv_4m`, an
illustrative hull). Add your own by dropping a new complete `vessels/<id>.json`: every
required field, `maneuvering.speedup` among them. A file that lacks one is left out of the
vessel picker, and the console's window says which file and why, once until it is mended.

**The rudder limit is optional** (`maneuvering.rudder`): `max_deg`, the angle the rudder or a
waterjet's nozzle goes to each way (above 0, 90 at most), `measured` true or false, and a `source`.
It scales the Navigation card's Rudder row and nothing else; a file with none reads `--` there.

**How fast she gains speed is the hull's own** (`maneuvering.speedup`): `ramp_kn_s` in kn/s,
`measured` true or false, and a `source` saying where it came from. Every shipped file declares
1.5 kn/s, `measured: false` - the one flat ramp every hull had before the block - so nothing flies
differently until a hull's own logs or a trial give hers. An optional `top_kn` (at least her
highest speed plus 0.25 kn) makes the gain tail off toward it, caught at the ordered speed. The
simulator and the page's corner walk take the same step (`speed_step_kn` / coast.js `speedStep`);
a stop, and the slow-down of a hull with no measured `slowdown`, keep the core's 1.5 kn/s
(`tests/coast_sim.py` 19-19f, `tests/corner_slow.js` 28e).

A hull's **windage** is its length, and its beam, times one above-water height, and its
**underwater lateral area** (the leeway drag's) its length times its draft - unless the file
gives measured areas: `hull.wind_area_side_m2`, `hull.wind_area_front_m2` and
`hull.underwater_lateral_area_m2` (2026-10-09). The DriX needs all three. Off iXblue's own
dimensioned starboard view (in the DriX training notes; the method and ranges are in the
file's `hull.wind_source` and `hull.underwater_source`), the wind sees **6.5 m^2 side-on**
(with the H-8's radar dome and stern pole) and **1.8 m^2 end-on**, and the water **4.2 m^2**
below the design waterline: its 2.0 m draft is a gondola on a slender drop keel, where
length x draft said 15.4 m^2 - so every DriX leeway ran about 1.9 times too slow. BEN gives
all three too (below); the small-class profile gives none and is unchanged.

**The DriX's gondola is sized round the sonar in it**, and it sets more than the payload
(2026-10-09). The original **EM2040** gondola (`drix08`; iXblue drawing 920C12-1-DWG-002) is
2.0 m long and 0.31 m deep - the one in iXblue's general drawing, and the one fitted for every
log measurement. The **EM712** gondola (`drix08_em712`, fitted now; 922C01-DWG-002) is 2.25 x
0.56 x 1.21 m and 577 kg in air. Off the drawings and the measured laws, the EM712 profile has a
**2.25 m draft** (depth floor 3.15 m, against 2.9), 4.5 m^2 underwater (4.2), a top speed of
**10 kn at 3100 rpm** (Andy's own figure; 11.5 kn with the EM2040), and its own fuel law - about
a quarter fewer miles a liter at 8 kn. Both burn curves are the Fuel planner's measured laws
now, not Exail's endurances, which had the DriX burning 1.65 L/h at 7 kn against 2.61 measured.
The EM712's coast and slow-down are **estimated** from the EM2040's measured ones (scaled by
mass over drag) until EM712 logs can measure them; each file's `*.source` fields say where
every number came from.

**BEN** (`ben_cworker4`, 2026-10-10) is the Bathymetric Explorer and Navigator, an ASV Global
C-Worker 4 built in 2016: a Yanmar 3YM30AE diesel through a centrifugal clutch, direct drive to
a waterjet, with a Kongsberg EM2040P on a ram amidships. Measured off ASV Global's general
arrangement (ASV-396-7-000-i0001-01-C, rev C), she is **4.21 m** overall and 3.90 m on the
waterline, the wind sees **3.46 m^2** side-on and the water **1.39 m^2** below the waterline;
the 1.7 m^2 end-on is estimated, since no front view is drawn. Her top speed is **5.5 kn**
through the water and she surveys at it (Andy's own figure), so she is selectable at 2-5 kn.
Her **0.66 m draft is the sonar's, not the hull's** (0.404 m): to survey, the ram lowers the
EM2040P's face to 0.66 m below the waterline (UNH CCOM's 2018 offsets: 0.36 m retracted, a 300 mm
stroke), and the depth floor is judged at the deepest point - 0.66 + 0.65 = 1.31 m.
Her tank is **100 L** (Andy's figure), and her full-throttle burn of **5.0 L/h** follows from
it and her 20 h of survey at full throttle; the burn below full throttle is still a guess. The
file's `notes` and `*.source` fields name every estimate.

**Speed is selected in whole knots** (2026-10-09, every hull). The three role speeds - the
Engineering card's Survey, Turn and Transit kn, the survey speed on the Survey card as well - offer the hull's
whole knots, from its low speed rounded up to its high speed rounded down: 4-10 kn on the DriX
with the EM712 gondola, 4-11 with the EM2040, 2-5 on BEN and 2-6 on the small-class
hull. On the small-class hull the speed picked is **commanded through the water**: the current
and the wind act on it, so the speed over the ground is the commanded speed plus the set - 4 kn
into a 1 kn head current makes good about 3. On the DriX and BEN it is **ordered over the ground**
(2026-11-29, the paragraph after this one). The hull's named low / survey / high stay as the **console's own** speeds -
the guard's LOW, the escape's HIGH, the slowest speed a hold makes way at - and are on no
selector, so advice to slow down names the slowest whole knot instead. A plan saved before this
reads back at the nearest whole knot (only BEN's 5.5 kn survey and high speeds, held to her
top whole knot of 5, the small-class hull's 1.5 kn low and the EM2040's 11.5 kn high move), and a vessel switch brings
each speed inside the new hull's range.

**A speed ordered over the ground, held by the shaft RPM** (2026-11-29; Andy: "Generate an
interface that allows the user to select speed over ground and allows the SRPM to change in order
to achieve the ordered speed. This also works with BEN, but not the ZBoat. for ZBoat stay with the
existing paradigm for now"). On the DriX with either gondola and on BEN - a hull whose file says
`propulsion.speed_order: "sog"` and gives its `propulsion.shaft` - the whole knots of the three
selectors, a speed zone's and the No-wake speed are what she is to make **over the ground**, and
the simulator changes her shaft RPM to hold them. On each leg it asks the throttle for the speed
through the water that makes the order good down the course she is steered along, in the stream
and the leeway she is set by, and reads the RPM off her own curve. Told 7 kn, the DriX on the
EM712 gondola
makes 7.0 kn over the ground at 2,235 rpm in slack water, at 2,579 rpm (8.0 kn through the water)
with a knot of stream on her nose, and at 1,854 rpm (6.0 kn) with it astern. This is her
guidance's own regulated mode, **measured in her logs** (Aug 2026, the EM2040 gondola): ordered
6 kn she held 6.0 kn over the ground on every heading for 36 minutes while the RPM ran 1,500 to
1,830; at a fixed 1,650 rpm she made 5.7 kn down a line and 6.8 kn back. It replaces, on these
hulls, the rule of 2026-10-09 above; the small-class hull keeps it.

- *The interface.* The note under the selectors and their tooltips say what the knots are on the
  hull. The mission card's **Speed** row reads "7 kn over ground", and a **Shaft** row under it
  shows the RPM ordered and her speed through the water ("2,579 rpm · 8.0 kn through the water").
  While she is still coming to a new order its tip says so; with no way asked it reads idle, and a
  drift-in is said as one.
- *What she cannot hold, she says*, in the card's warning color. **AT HER TOP**: the stream on her
  nose wants more than her top speed, so she makes less than ordered and is late on the leg.
  **AT HER SLOWEST**: with the stream astern the order wants less through the water than her low
  speed (4 kn on the DriX, 2 kn on BEN), and she is never run slower than that - she is faster than
  the plan's speed, a turn is wider and a keep-out nearer in time. The floor is her low for two
  reasons: it keeps the way she steers by, and a slow-down to LOW can then never be faster than
  the order it replaces.
- *The clock follows the order and the fuel follows the shaft* (the Fuel planner's chain): a leg
  takes its length over the speed ordered and burns at the speed through the water it took. The
  mission's fuel, the RTH point, the AIS route clock, and the tank's burn and range all take it so.
- *The console's own speeds stay through the water on every hull* - the guard's LOW, an escape's
  HIGH, a hold's. The guard judges a slow-down through the water, and offers none that is not
  slower there. In a set too strong for LOW, where the slowest named speed that makes way is
  survey, it offers none that would be faster than her order on another course either. The
  governor compares a named speed with an order through the water too (its lead to a LOW leg, its
  refusal to raise, a speed zone's cap), and a drift-in is released from the most the order can
  have her through the water.
- *The guard's look-ahead walks the order round every turn.* Coming up to a faster speed she is
  taken as there at once; coming down she is walked as her own throttle takes her (a cut in gear
  on the DriX), and not slowed at all while her bow swings through a square corner - so the walk
  never has her slower than she can be. Walked at one speed through the water, as it was, a hazard
  after a turn into 2 kn of stream was read more than two minutes late.
- *The shaft curves* (`propulsion.shaft.points`, [rpm, kn through the water]). The EM2040's is the
  Fuel planner's measured law (8 kn at 2,158 rpm). The EM712's is the 2024 trials' law to
  2,500 rpm and then a straight line to her top as Andy has seen it, 10 kn at 3,100 rpm: that last
  stretch is two sources joined, not a measurement. BEN's is an **estimate** - a straight line to
  5.5 kn at her engine's rated 3,200 rpm - until her own RPM is logged against her speed.

`asv_console.py` (`sog_hold_kn`, `shaft_rpm_for`), `static/js/sogorder.js`, `tests/sog_order.py`,
`tests/sog_order.js`.

Selecting a vessel also changes the **nogo model**: the minimum navigable depth is
that vessel's `draft + under-keel clearance`, so the deep-draft DriX (2.9 m floor with the
EM2040 gondola, 3.15 m with the EM712)
avoids shallow water that BEN (1.31 m, surveying) and the shallow-draft `zboat_1800hs` (1.0 m)
can cross.

**If the default vessel's own file does not load (2026-12-06)** - a wrong field, not JSON, or
missing - the console no longer ends in a traceback, which it did on every start, `--vessel`
naming a good file included, because the default is loaded first. It names the file - and the
field, where the file's checks find it - and stops (exit code 2), listing the vessels whose
files do load; with `--vessel` naming one of those it starts on that hull and says the
default's file is broken. A console started
that way reads the chart as on any other start: its chart workers (the child processes that read
a tile and make its grid) need no hull, and the broken file no longer stops them. A program that
imports the console's module is held to the same rule: it stops with the same message, or, when
its own command line names `--vessel` with a file that loads, it is on that hull and says so on
stderr. The vessels listed as loading never include the default or a `--vessel` that has just
failed.

**Every number in a vessel file is checked (2026-12-11).** Each required number must be in its
range: a length, beam, height, draft, drag coefficient, survey speed, turn rate or look-ahead
above 0; a windage coefficient, autopilot gain, margin, battery drain, idle burn or burn
exponent of 0 or more; the full-throttle burn at least the idle; the spawn on the globe. Three
of these crashed the simulator once loaded: a drag coefficient of 0, a length or draft of 0 on a
hull with no measured underwater area, and a negative burn exponent. And no number anywhere in
the file, read or not, may be NaN, an infinity or too long for a float: the page is sent the
whole file and could not read one. `--vessel` naming a file refused for any of these stops the
start (exit code 2), saying the file and the field (`tests/speed_knots.py` 11k-11l,
`tests/state_dir.py` 5j).

Pick the active vessel with `--vessel <id>`, or switch live from the **vessel
selector** in the top bar (allowed only when disarmed and stopped — swapping
physics under a running boat is refused). Switching in sim respawns the boat with
the new vessel's parameters, so you can run the same mission on different hulls
and compare. Since 2026-11-09 **every chart tab follows the switch, whichever tab made
it**: each state frame names the hull the console flies (`vessel_id`), and a tab holding
another one reads her and adopts her (her parameters, a new trail, and the guard's chart
rebuilt for her floor, buffer, wreck radius and air draft), and says so. A Punch Out on
its card, cut for the old hull, is thrown away, and Add to plan says so until Punch Out
runs again. Before, a tab read the hull once, when it opened, and went on planning and
guarding for the old one.

Each profile also carries its own **spawn** position, so a vessel comes up in its own
work area — `zboat_1800hs` in **Erie** (Presque Isle Bay) and both DriX profiles at **Lewes**
(the UDel facility on the Lewes-Rehoboth Canal). To place the boat anywhere else,
right-click the chart and choose **Spawn here**: the sim boat comes up there
instead, with the same clean slate as Reset (full energy, SAFE, no plan or home; an
energy override that was on stays on, and the note says so).
That spawn override lasts for the current sim boot only — the profile's spawn is untouched
and is restored on the next start or vessel switch. Sim only; a real boat can't be
teleported. **A spawn makes the new position the reference** (2026-10-13): HOME is planted
at the spawn point on her first fix (a mothership that owned home is released), the chart
is read round the spawn point at once - outside the last read's box the old keep-out model
is dropped first, since it describes other water - so the model and the plane it is measured
in are referenced there, and the AIS subscription is re-pointed round her when she lands
outside the box it covers (a Reset puts it back round the profile's spawn). And a frame of
the OLD boat still in flight when the spawn lands is dropped, not applied: it had seeded home
at the old position for good.

Real link (Phase 2+, once the protocol is known), serial-over-IP by default:

```
python asv_console.py --vcu 192.168.x.y --vcu-port 4001 --transport tcp
```

Offline chart prep (bulk-cache NOAA ENC tiles for a survey area):

```
python asv_console.py --fetch-charts "42.137,-80.087,3" --zooms 8-16
```

**A chart tile that has not come yet (2026-12-24).** A tile the console has no copy of is read from
NOAA, which draws it when asked and on a slow day takes tens of seconds, most of all zoomed far in. A
tile request now waits two seconds at most and is then answered "still being read" while the read goes
on behind, so commands never wait behind tiles, and one slow tile no longer refuses the others. The
page asks again by itself and shows the coarser chart over the same water, enlarged, until the tile
arrives (`tile_for_page`, `static/js/maptiles.js`; `tests/tile_route.py`, `tests/map_tiles.js`).

The `?` button, lower left, opens the **Quick Start on one page** (a PDF, in a tab of
its own; lit until you first press it), and QUICK on the command bar the full Quick
Start. The survey-planning and command steps are below.

### The Navigation and Engineering cards

Two cards carry what used to be spread over the top status bar, the Mission Status card and the
Path planning card (2026-12-24, Andy: "Create a Navigation card" and "Put them onto a new
Engineering card").

- **NAVIGATION** is how she is moving: SOG, HDG, COG, Rudder, Pitch, Roll and Set / crab.
  **Rudder** (2026-12-25, Andy: "Add rudder angle value to Navigation card") is the angle in whole
  degrees and the side it is put over to (`12° stbd`, `3° port`, `0°`). The simulator has no rudder:
  the angle is the share of her turn rate in use, of the limit in the vessel file's optional
  `maneuvering.rudder` block (`max_deg`, `measured`, `source`; 35° in three shipped files and 30° in
  BEN's, none measured), so full rudder is her turning at her turn rate. The frame carries it as
  `rudder_deg`, positive to starboard, and the session record's trace keeps it. A vessel whose
  file gives no limit reads `--` (`SimVcu._steer`, `rudderSay`; `tests/rudder_angle.py`,
  `tests/status_cards.js` 1b).
- **ENGINEERING** is her energy and propulsion: the FUEL or BATT pill (click it for the energy
  override), the Shaft row, the mission's Fuel and the RTH point, and under **Speeds** the Survey,
  Turn and Transit kn selectors, No-wake kn, Harbor kn and Harbor m. The speeds are set here, and
  the survey speed on the Survey card as well (2026-12-27).

The **NAV** and **ENG** buttons beside the chart show and hide them, the × in a card's header
closes it, and the choice is kept. The ENG button's edge is magenta under the energy override,
amber on low fuel and red when it is critical, so a closed card hides nothing. While the controls
window is open each card stays on the chart with Mission Status, so the chart window alone still
gives the vessel's quick read; **TO CONTROLS** in its header sends it to the controls window with
the other cards, and **ON CHART** brings it back. Every reading and setting kept its id, so the
code that writes and reads it is unchanged (`STATUS_CARDS`, `statusCardSet`, `statusCardWhereSet`,
`engBtnState`; `tests/status_cards.js`; operations manual 4.8 and 4.9).

### The Working wheel

A small pill with a turning ring comes up under the left end of the top status bar while the
console works on something the operator asked for, and says what: `Working: reading the chart`,
`Working: uploading the plan`, and from three seconds on a count of the seconds (2026-12-31, Andy:
"I need the GUI to display a rotating wheel to let the user know the application is still
calculating or working on the last user click/request/etc.").

- **What turns it.** The page's own flags for its work, read and never kept (`busyFlags`): a chart
  read, a route search for a command, Punch Out and its clearing, the direction and spacing reads,
  an upload, a passage plan and its weather and chart reads, a tile cut and Plan all tiles, a base
  move. Go-To, RTH, Transit, Set Home, Start, Spawn, a vessel change, Reset and every command to
  the console are counted from call to end (`busyCall`). A press on a button counts until its
  handler has returned, which is what covers work done on the page's own thread.
- **What does not.** Work the console starts by itself on a clock: the AIS poll, the tide under
  the compass rose, the Notices read, the hold's upkeep. `tests/busy_wheel.js` 17 lists each
  with its reason, and fails for a new flag that is in neither list.
- **It is not seen for work under 0.4 s**, it is down while a question waits for an answer, and
  where several things are in hand it names what was asked for, not each step inside it.
- **It turns while the page is held.** The ring's turn and the wheel's fade-in are CSS animations
  of `transform` and `opacity` alone, which the browser runs off the page's thread, and the 0.4 s
  is the fade's delay. Watched once in a real browser: with the chart page's thread held for five
  seconds, the wheel changed in every frame the browser made and nothing else on the page did.
- **The controls window** shows the chart window's work at its top center: the supervising chart
  sends the names in hand when they change and in answer to a question, and a press there stands
  until the chart window has carried it out. **The playback page** has the same wheel while the
  list of recordings or a recording is read (`busyWhile`).

`static/js/busy.js` is pure (`BUSY_JOBS`, `busyJobs`, `busyStep`, `busySay`); the page's side is
`busyFlags`, `busyCall`, `busyPressed`, `busyTell`, `busyBus`, `busyTick` and `busyStart`
(`tests/busy_wheel.js`; operations manual 4.4.4).

### Notices to Mariners (a card of its own)

The **NOTICES TO MARINERS** card (2026-12-02, Andy: "In the Alert card add a subsection
for relevant Notice to Mariners warnings based on location and time of survey"; 2026-12-23: "Move
Notice to Mariners to a new card") lists the Coast
Guard's Local Notice to Mariners that matter to what she is doing: every notice within **10 nm**
(his call) of her position, her plan, the route she was sent, a passage, each survey in the plan or
the survey on the card, **and in force while she is there** - a survey's time is its own window from
its start time, and while a run is under way every window starts now. A notice with no dates is
always listed; NAVCEN dates a notice by the day (in UTC), so its days are taken half a day wider
each side and it is not dropped before its last day is over. Each row says what the notice is, where
it lies from the plan, a **short summary** and a **link to its source** - the district's Local
Notice to Mariners on navcen.uscg.gov, in a new tab ("In the Alert Card create a short summary of
the Notice and then an HTML link to the source"). Six rows show, NEW ones first; SHOW ALL lists the
rest. The card is `#ntmCard`, a card like the others: mirrored to the controls window, on the chart at
the top when the chart holds the cards, dragged by its header and resized from its corner, hidden
until the console answers and while the source is off. The × in its header closes it and the
**NOTICES** pill, which carries the count listed, brings it back; the choice is kept over a reload,
and a closed card stops nothing - the notices are still read, matched and said.

**The NTM button** beside the chart shows and hides the card too (2026-12-25, Andy: "Notice to
Mariners has disappeared. Add a chip and card for it."). It is lit while the card is up, its edge
is amber while a listed notice is NEW, and it is dim with nothing to show - no answer yet, or the
source off - when a press says which. The card had not gone: in the controls window the
Navigation and Engineering cards, sent there, took the two places after the Notices card's and lay
over its list, and every card of that window had one level. **In the controls window the card last
touched is in front now**: a card that comes up, or is pressed or dragged, is drawn over the others,
and a button pressed for a card that is up but covered brings the card to the front where it used
to close it - NTM, NAV, ENG, TILES, SRC, LINES and ROC (`ntmBtnPressed`, `uiCardFront`,
`uiCardCovered`, `uiChipFronts`; `tests/ntm_alert.js` 9-9d, `tests/ui_split.js` 26-26f).

The console reads the data behind NAVCEN's MSI map (`notices.py`): every district's notices, not
the buoys and not an aid reported back on station. NAVCEN rewrites it every 15 minutes; the
console reads it again when its copy is more than 15 minutes old while a run is under way, an hour
otherwise, and only while a page asks (`/api/notices`). **During a run** ("the ASV may reach into
an area of a new Notice. Make sure that is available") a notice that comes onto the list - newly
published, or reached because the plan changed - is said at once: a note beginning NOTICE TO
MARINERS, kept in the history and the Alerts card's Recent list, and `client:ntm_alert` in the session
log. A notice NAVCEN created, or this console first saw, within a day is marked NEW. **It is a list,
not a keep-out**: nothing in it reaches the nogo model, the route or the guard.

### AIS layer (nearby vessels)

**What each contact carries.** Beyond position, course and speed, every contact carries
the **particulars AIS itself broadcasts**: ship type, **length and beam**, **destination**,
draught, IMO number, call sign and ETA. None of that needs a second service — message 5
(Class A static and voyage) and messages 19 / 24B (Class B) have carried it all along, and
the console simply had not been keeping it. All of it reads on **hover**, and the **icon is
drawn to the hull's true size** whenever the chart is zoomed in far enough to show it,
anchored on the **GNSS antenna** rather than centered: AIS reports the antenna's offsets
within the hull, and on a 295 m ship with the bridge aft, centering the box would put the
stem 77 m from where it actually is. Zoomed out, where a 300 m ship is seven pixels, it
falls back to the standard glyph. **Each ship points the way her bow does**, by the same rule
as her keep-out: her true heading; her course over the ground only while she is under way; a
dashed circle when she is stopped and reports no heading (see *Two drawings of one ship* below).

**Contacts are keep-outs (2026-09-25).** Every AIS contact near the boat is a keep-out the
clearance guard steers clear of, exactly as it does a pier: the **hull she broadcasts** (or
**20 m x 8 m** about her antenna where she broadcasts none), oriented by her heading, grown by
**half her length** - her clear water (2026-10-17: 100 m round a 200 m ship, 10 m round a 20 m
boat; until then the hull alone, and a survey line ran 28.8 m off a 200 m ship at anchor) - with
the vessel's own keep-clear buffer outside that. A boat already inside a ship's clear water (a ship
anchoring beside her) is guarded against that ship's bare hull, so the guard never takes the helm
to escape water she was already in; a passage that starts inside it is laid out of it the short
way.

**A vessel under way on an old fix is NOT PLACED (2026-12-13).** Her keep-out is dead-reckoned
from her last report at most 60 s (`AIS_DR_MAX_S`) and swept on from there, so past a minute at
2 kn or more the guard cannot place her (`aisMotion`'s `placed`, the one rule the keep-out, the
chart, the card and playback read). On an internet feed that is common: a vessel under way can be
heard minutes apart. Nothing is moved; it is SAID - a note names each such vessel once (again no
sooner than ten minutes on, and "placed again" only when a fresh model holds her placed, never on a
stale model or her leaving it), only from the supervising tab; her keep-out is drawn dotted with the
age of her last fix and her ship dimmed; the traffic card's **age** column (the fix's age now,
sortable) turns amber and its headline counts the modeled vessels under way NOT PLACED; and the
guard bar's reason ends with her fix's age when she is the contact it answers. A receiver of your
own places the vessels in its range. Behind it, the traffic service dates a position by the report
itself: a static message (AIS 5 and 24 carry no position) no longer re-stamps an old one, the purge
runs on the position's age, a speed, course or heading reported "not available" clears the old
value, and a local receiver ranks with AISHub - the fresher position wins - a public feed taking
over once the held fix is a minute old under way (three minutes stopped), by the held report's own
time.

**Her navigational status sets her clear water (2026-11-01).** A Class A contact reports a
navigational status. Two of them replace the half-length rule, in three ways:

- **Moored (status 5), still and alongside**: her hull grown by **20 m**. Still is a reported
  speed under 0.5 kn. Alongside is her hull within 30 m of a charted berth or shore: land, the
  shoreline, a pier, wharf, floating dock or pontoon, a charted pile, or a dolphin, bollard, tie-up
  wall or post. A mooring buoy is not a berth.
- **Moored and still, not alongside** (no charted berth within 30 m, or no chart read there): she
  may lie to a mooring buoy and swing round it as the tide turns. Her **swing circle** plus
  **10 m**, worked as the watch circle below, with a mooring's cable: 3 m of mooring line and the
  riser's horizontal swing, 1.118 x the depth (a bottom chain about 1.5 x the depth, laid taut).
  These are a small-craft mooring field's figures; a ship on a terminal buoy rides to a longer
  hawser and swings wider.
- **At anchor (status 1)**: her **watch circle** plus **10 m**. Tide, current and wind swing her
  round her anchor, so the whole circle is water she may be in. The cable is not in AIS, so it is
  estimated by the (3D + 90) m rule from the depth under her: the deeper bound of the charted depth
  area at her position, plus any rise of the water above chart datum, capped at 80 m; 30 m is
  assumed where no chart is read there. The rule matches the cable ships veer in winds up to
  15 m/s; ships veer more above that, and the boat is not surveying in it. The circle round her
  anchor is the cable plus her length (and half her beam). Her anchor is placed the cable's length
  ahead of her bow along her heading; the circle kept out holds every anchor position within 20° of
  her heading. With no heading reported the circle is centered on her antenna and reaches her bow,
  the cable and the watch radius. A 200 m ship in a charted 12 m keeps 379 m from a point 118 m
  ahead of her bow. A 20 m boat on a mooring in a charted 10 m keeps 49 m.

**Stopped alongside, whatever she broadcasts (2026-11-01).** Many vessels at a pier do not broadcast
status 5. A Class B position report carries no status at all, and Class A crews often leave status 0
("under way using engine") set alongside. On the live feed in Honolulu Harbor, 15 Class B boats and 6
Class A vessels at the piers kept half their length; a 217 m ship broadcasting 0 at 0 kn was kept 109 m
off her hull. So a vessel reporting under 0.5 kn, with her hull within 30 m of a charted berth, is read
as moored and kept 20 m off her hull when her status is none, 0, 7 (fishing), 8 (sailing) or 15
(undefined). Status 2, 3, 4, 6 and 14 declare a condition and keep half her length; status 1 keeps the
watch circle. The label adds "alongside" to her name and the hover tip says the 20 m was read from the
chart. A stopped vessel that reports no heading and lies alongside is drawn and kept out along the
berth's face, held either way round, instead of as a circle of every orientation (a 64 m cutter kept
52 m off every way is now 52 m off along the berth and 24.5 m off abeam). A dolphin, bollard, tie-up wall or post now counts as a berth: the server
keeps the chart's mooring-facility category (CATMOR), which it used to drop; a tile read before
carries none until it is read again.

A status of 5 with no reported speed, or at 0.5 kn or more, keeps the half-length rule. The status
counts only where it is already believed: under 3 kn ("at anchor" at 6 kn is a vessel under way). A
Class B report carries no status, so the rules never reach her. The chart draws the circle as her
red outline, marks the estimated anchor or mooring with a cross and labels it "· watch circle 379 m"
or "· swing circle 49 m"; the hover tip gives the cable and the depth it was sized from. The escape
from a ship alongside keeps the same 20 m; from a circle it keeps the circle and a ship-length round
her hull. The way round her is laid outside the 20 m or the circle, with the buffer and the standoff
outside that. A passage plans round all three. A boat already inside a ship's circle (a survey
through an anchorage or a mooring field, or a ship anchoring near her) is guarded against the
half-length clear water instead, and against the bare hull only when she is inside that too.

While she is under way the
keep-out is **dead-reckoned** between polls and **swept** over the guard's look-ahead — the
water she will occupy within the next 45 s — so a contact crossing ahead holds the boat
before her track and one bearing down reads in extremis while there is still water to escape
in. The contacts are polled whenever the console is armed, **layer or no layer**, and drawn in
the keep-out red whenever the guard has them (dashed where it is the sweep). **The poll rides the
telemetry stream** (2026-10-13): every frame asks whether one is due, as the guard itself runs once a
frame. It ran on a timer, and a chart window covered by the controls window - one screen - has its
timers throttled by the browser while its telemetry still arrives, so the guard ran on contacts gone
stale: **AIS KEEP-OUTS BLIND**, and a test contact ahead was driven through. A poll that never answers
is abandoned after 15 s rather than holding out every later one, and the **controls window polls
nothing**: it never knows where the boat is, so its own poll ranged everything from New Castle (a
contact under a mile away read 26 nm and never closed); its AIS card is the chart's. They reach the
**guard's model only** while they are under way: the punch, the router and the plan never see one, so **a ship
crossing the survey area reconfigures nothing**. A vessel **not under way** - moored, at anchor or stopped - is
the one exception, and only for a **passage** (2026-10-07): a Go-To, an RTH, a drawn transit and an Upload's
transit legs are planned round her at the standoff, as round a pier, from the traffic read along the whole route
as it is planned - and read again before a plan made again after a wider chart read (2026-12-06) - and the
banner names her. Each command plans with its own read of that traffic, which another command planning at the
same time neither empties nor replaces, and its age is judged as of the moment the route search was asked for,
however long the search then waits (2026-12-06). A plan laid on a read of them more than 40 s old (one made again whose read got no answer)
lays round none of them, as with no read at all, and the Go-To's, RTH's or Transit's banner says so with the
read's age (`NOT laid round the vessels not under way - the AIS read is 52 s old`), never as a quiet sea
(2026-12-06). The END of a Go-To, an RTH, a drawn transit and a passage section is held off her as off a
pier (a transit's last point and a section's end since 2026-12-06). A Transit says its held-off last point in
the same banner as its route and the ship it passes; it said it on a banner of its own, which the route's
banner replaced at once. A detour, a Transit's or an Upload's, is said as `routed clear of keep-outs`, not "of
ENC obstacles": it may be round a ship. A survey's own committed lines are never moved for
her - though since 4 November a NEW pattern's **Punch Out** clips its coverage round every vessel
not under way at punch time (the summary counts them; a stale feed clips round nothing and says
so), and coverage she settles on later is struck at the resume. Since 2026-12-06 two more ends and a pattern are
asked against her as well: the end an Upload split at a held survey with no start time loiters at until Continue
(its start - held off her, or the Upload refused, nothing sent); the end of a held Go-To, RTH or transit as it is
resumed (a vessel berthed there since refuses the resume in words, nothing sent - re-command her); and a **Search**
pattern, whose legs clip round her as a punch's lines do. The Passage tab's two ends are planned on the chart alone,
and its banner says so: each section's end is held off her as the section is sent. Since 2026-12-07 the **way in** of a
held survey or leg - from where she is to the first waypoint of the way on - is laid round her too on **RESUME AT LOW
SPEED** and on the console's own return, from the guard's live feed as the punch reads it (Resume from here and the way
round already had her, in the guard's model): the banner says so (`round AIS: <her>, not under way`), a waypoint she
sits on is struck there as on the way round, a point to back up to inside her clear water gives up the backtrack (never
the resume) with her name, and a stale read says the way in was `NOT laid round the vessels not under way`.
After a contact has stopped or steered the boat off a survey line, the console **brings her back itself** once
the contact is clear of
the line for 4 s: it rejoins **100 m back down the line** over water already run, so the
coverage overlaps, and carries on — with none of the operator's resume latches (no LOW
hold, no override). A contact that **stays on the line** gets the three answers Andy set out
(2026-09-27): the same line where she left it is **refused** — she would meet the contact again;
the operator may right-click the line **beyond** the contact (*Resume from here*, below) and the
console routes her round it and continues the survey from there; and the console routes round the
contact **itself**, as if it were a buoy or a dock, to the first point of the line beyond her that
is clear by the standoff with the rest of the line clear too, and carries on. A contact covering
the rest of the line leaves that line whole, and - since 4 November - the plan is picked up at the
first next waypoint **nobody is sitting on**: waypoints a vessel not under way occupies are
**struck** (the test is the refusal's own, so exactly what would have been refused is struck), said
with their line numbers, logged (`struck_wpts`) and banked on the plan (`mission.strikes`); with
every remaining waypoint occupied the refusal stands, in those words, because abandoning the whole
remainder is the operator's call. Since 5 November the banked coverage is **offered back**:
**Re-fly** appears beside Continue at the strike, and the console watches the water over **every**
banked stretch by the strike's own test — when a stretch's waypoints read clear of moored traffic
on a fresh AIS read it says so once (a berth that re-occupies re-arms the announcement) and the
button lights and flashes. The press routes her from wherever she is to the struck stretch and
flies it, with Continue's own questions and re-checks: the water is asked again after the route
plans, so a vessel that berths back meanwhile refuses the upload, and while the guard holds the
plan she was flying Re-fly stands down rather than spend that banked remainder. Flying it is still
the operator's press, never automatic; a torn, stale or unanswered feed reads "cannot tell", never
"clear"; the × drops a record, and every failure keeps it.

**It no longer waits to be asked** (1 November: *"remove the wait for operator rule for ais target
avoiding. go to immediate maneuver to avoid"*). There was a decision budget - a minute until 28
September, 30 s until 29 September, 10 s until now - and it is gone: the console maneuvers on the
first frame she is on station. The stop itself stayed - the guard's hold is what banks the plan,
and it is the answer that needs no router to succeed - until **4 November**: a contact met UNDER
WAY is now routed round **without stopping**. At the SLOW rung - the first moment the governor
slows her for a contact on her track - the console lays the way round (the taut path on the page,
the router's search in the **route worker**, never on the page's thread), re-validates the answer
against the world when it lands (anything the operator or the ladder did meanwhile outranks it),
and splices it into the running plan: she turns onto it with way on and the run never leaves
'running'. The stop is the **fallback** now - no way round in time, no worker, a stale feed, or
the guard already acting - and once she is on station everything here stands word for word. A
charted feature keeps the stop: a pier cannot move. What this costs is coverage under a contact that was merely passing: she is routed round one
who would have cleared the line a few seconds later, where the 100 m return used to take it back
over water already run. The return still has two seas of its own - a contact clear of the line by
the time she reaches station, and one that clears while she keeps holding because no way round could
be found - and a contact that clears while she still has **way on** needs no answer at all: the
guard reads clear water and releases her. The guard bar says the console routes round her **now**,
and **counts nothing at all** — since 2026-11-02 there is no timing of any kind left in this
maneuver (Andy: *"this over rides previous directive to wait for a certain amount of time. Delete
that"*). `AIS_AROUND_RETRY_MS` is gone, constant and all. Never on a stale feed, never while you
have her **paused** (a paused hold keeps the offer, and the bar says the console waits), and a try
that found nothing is asked again **as soon as the model moves** — a fresh AIS poll, a fresh chart
read, a changed route, or her own position changing — and not on a clock. That is strictly faster
than the 10 s it replaces: a contact that shifts two meters is answered on the next poll. It is a
gate rather than a free run because an ON-STATION try that gets as far as the way in asks
`planNogoRoute` *synchronously on the page's thread* (the underway splice's search runs in the
route worker instead), and a route search there was measured at 11 s and then 17.8 s
on the Piscataqua Go-To — one at 4 Hz would wedge the page and the ladder with it. It also fixes
what the clock got wrong for charted water: a pier does not move, so re-running a doomed search
against one every 10 s bought nothing. Where no way round is found it says so **once** — the
refusal is latched per episode, keyed on the reason, so a new reason is still heard — and keeps
holding (`koWithAis`, `aisAroundPlan`, `aisAroundTick`,
the held path of `resumeHeldRun`). **The way round keeps one ship-length from her, and no more than it has
to** (Andy, 2026-09-27: "an avoidance maneuver of a radius equal to the length or the estimated
length of the vessel"; 2026-09-28: "Too much distance from the AIS target and a long failure to
regain the survey line"). The radius is about her **center**: the way round, and the way in to a
point chosen beyond her, keep at least her length from her center and at least the guard's
standoff plus the buffer from her hull, whichever is further. Only **she** — the contact being
routed round, named by her MMSI or else the first one the line ahead runs into — gets that ring;
every other contact is the bare hull the guard itself measures to. The survey is picked up at
the first point of the line past her ring, unless another hull sits on the line inside the hold
horizon after it (then past that one too), and the way in is the **taut** path round her ring,
checked leg by leg against the whole model at the standoff, with the router's own search as the
fallback wherever something else is in the way; a boat held inside her standoff first moves
straight away from her. The escape's own search keeps the wider berth, her hull grown by her
length, because getting well clear is an escape's whole job (`aisRoundKeepout`, `aisHerPoly`,
`koRoundHer`, `tautRoundHer`; the escape's `aisAvoidKeepout`). A point within a ship-length of
her center is "the near side", and Resume from here refuses it. **His 28 September run showed
what the first version did:** KLEOS on line 6 and FRIGGA anchored 35 m off its far end, in a
1.75 kn set. Every contact in range was grown by her length and the whole rest of the line held
clear of all of them, so FRIGGA pushed the rejoin to 587 m along, 375 m of coverage skipped; and
the router's 19.5 m standoff was added *outside* KLEOS's grown hull, so the way round passed
48 to 63 m off a 20 m vessel and was off the line for 109 s. Replayed on a throwaway console with
the same boat, set and contacts: rejoined at 301 m with 90 m skipped, 28 m off her, back on the
line in 24 s. **Four
things his 27 September session taught** (KLEOS, moored across line 8 at New Castle): a moored
vessel that transmits every twelve minutes was **dropped from the AIS proxy's list** by its
ten-minute time-to-live between reports, so the guard's model went empty of her and the boat
drove onto her position unwarned — a vessel with no way on is now kept for an hour
(`STATIONARY_TTL` in `ais_service.py`), one under way still ages out at ten minutes, both counted
since 2026-12-13 from her last POSITION report, which a static message no longer renews — and
since 28 September **a contact whose last report is more than about seven minutes old at under
2 kn, or whose status says anchored, moored or aground while she is doing under 3 kn, is not
under way**: no dead reckoning, no sweep, and the registry
keeps any vessel under 2 kn the hour outright (FRIGGA at New Castle: 0.8 kn, twenty minutes
between reports, at anchor, and 43 m of phantom hull swept up her course reached the way round
her; kept on her reporting *interval* she would still have been purged before her second report
could record one); her next
report put her back at 0.0 m, the helm rung escaped her and **the hold rung canceled the escape
0.44 s later**, because from inside the buffer every track "enters in 0 s" — the slow and hold
rungs now stand down while an escape is in flight (`escaping` in `clearanceGuard`); and the
banked survey is **not spent by a frame inside its own command's round trip** (`HELD_GRACE_MS`),
which is what emptied the guard bar and hid *Resume from here* that evening. A feed that stops
answering is an **empty model that says so** — a
banner while a run is under way, never a quiet sea (`static/js/ais_keepout.js`; the guard's
`koAll`, `aisReturnTick` and `resumeHeldRun` in `static/asv.html`).

**From 50 m, and the same way round on every leg** (29 September: "The
buffer zone on approach to an AIS target appears to be 150m. confirm distance and modify to 50m";
"the avoidance maneuver used on survey lines for avoidance of AIS contact should have identical
avoidance behavior when running a GOTO, RTH or transit line"; "reduce the wait for user input from
30 seconds to 10 seconds"; "extend for drix if necessary"). The 150 m was the guard's 45 s
look-ahead: a contact was a keep-out like a pier, so she was answered wherever the next 45 s of
track reached her hull - 139 m at 6 kn - and his session slowed for TEST-1 132 m out and crept at
LOW to her. The ladder now answers a contact only once her keep-out (her hull, swept along her own
track while she is under way) is within **50 m** of the boat - and from further out on a hull that
needs the water to come down to LOW first. For the DriX that water is **measured** (2026-10-03, from
her own Aug 2026 logs): the guard's SLOW is flown at idle with the clutch still in gear - not a
prop-out coast - so after a dead time her speed decays toward her idle-in-gear speed (3.6-3.7 kn),
and 6.2 to 4.0 kn took **32.5 m and 13 s** (n=20), about twice what the coast law allowed. Her
`maneuvering.slowdown` block (idle 3.65 kn, decay length 23.8 m, lag 3.3 s - the slower measured
response) now sets her reach: **about 90 m at the 6.2 kn her 7-kn setpoint really makes, 96 m at a
literal 7 kn, 131 m at 14 kn** (an extrapolation - she never logged above ~10.6 kn; 14 kn was her
high setting until 2026-10-09, and her profiles now top out at 11.5 kn, or 10 kn with the EM712,
whose slow-down is estimated), more in a set -
the console's own 1 s command delay included, since she runs on for it before the SLOW reaches her.
It was 65-70 m. Her prop-out coast datum, which the drift-in uses, is measured too: 40.3 m from 6 to
2 kn (Lc 36.7 m, against the 35.1 m estimate). The simulator flies the same law (see *the lead*
below), so a sim rehearsal of the guard slows her as the real boat slows. A hull with no datum, or one already at LOW, is
answered from 50 m. Charted keep-outs keep the whole look-ahead, and the escape,
the way round and the hold disc still see every contact. A **Go-To, a Return-to-Home or a
transit** held for a contact is now banked like a survey: the bar says GO-TO / RETURN-TO-HOME /
TRANSIT HELD, with ROUTE ROUND HER NOW, RESUME <leg> AT LOW SPEED and LEAVE IT HOLDING; once the
rest of the leg reads clear of her for 4 s she carries on from where she stopped, and if she stays
the console routes round her itself - one ship-length off her, the leg picked up beyond her - and
re-issues the leg's OWN command, so she still holds at its end point. Right-clicking a contact on a
running leg amends it round her. There is no wait before the console routes round her itself since
1 November - it goes on the first frame she is on station, and since 4 November a leg still under
way is spliced round her at the SLOW rung without stopping at all - and since 2 November its retries are not
spaced either: a try that found nothing is asked again when the model moves, never on a clock. Rehearsed on a throwaway console with the DriX, when the wait was still
10 s: a Go-To, the Return-to-Home chained after it and a drawn transit each met a moored test
contact at 7 kn, were slowed 67-69 m off her, held 44-45 m off, and were routed round her in their
own command - 10 s later then, at once now. The rehearsal found one more thing: slowed to LOW 58 m off her - outside the DriX's
50 m at LOW - the guard released her, she sped back into her 70 m and was slowed again; the
release now asks the reach at the speed it would restore.

**A hold for CHARTED water is routed round too, and an AVOIDING badge says when she is off her
track** (2 November, his "do not wait for operator input to avoid an AIS or any other contact...
yes, any contact including charted on legs too"). Everything above was built for traffic; a pier, a
shoal, a wreck or a restricted area that stopped her still waited for the operator. Now a charted
hold opens the same maneuver, on a coverage line and on a Go-To, an RTH or a transit leg alike. The
feature is the ring the **ladder already blocked on**, not a second search of the model:
`chartedHerPoly` asks `blockedInfo` at the ladder's entry point with the buffer and then, because a
hold has no entry point on most of its frames and the boat lying 30 m off reads open water, at the
boat with the clearance the readout measured - `guardHazardKey`'s own two reaches, in its order. The
walk lays the way past that one feature with the rest of the model standing (`aroundOthers`, by
**object identity**, so a second feature sharing a ring's numbers is not dropped with it, and in
every bucket: a pier drawn as a LINE or a rock as a POINT is her too, and `polys` would have the
clearance read its missing ring as open water), and a charted feature gets **no ship-length
growth** - so `std` is the entire margin, and it is the standoff the plan being resumed was laid
at: `aroundStd()`, which is `(ep.chart && (g.leg || !aroundLine(g))) ? transitStandoffM() :
patClipBufM()`. A coverage line keeps
the guard's 3.0 m, because coverage is yours and a line's turns are built on the radius already; a
leg - a Go-To, an RTH, a transit, **and a survey's own approach and inter-survey transits**, which
`g.leg` does not name - keeps the 20.6 m its planner required. Review caught three halves of that:
the first version would have laid a pick-up 10 m off a pier where the plan needed 20.6 m; the
first fix still laid one 5.0 m off a dock face on a survey's approach; and the third review found
the **gate** that decides whether the way in's detour is built at all still asking for the guard's
3.0 m while every certification below it asked for the plan's. A straight run in merely clear at
3.0 m was therefore certified and the whole block below - the detour and the refusal alike - never
ran: measured on a survey held off her lines for a pier, the run in passed **10.0 m off the pier
face** on a plan her own planner required 20.6 m for, with the governor free to raise her to the
transit speed whose turn radius that 20.6 m is. The same shape three times down one line of
reasoning - fix the reader, miss a writer - and 208 green checks each time.

**And one standoff cannot govern both her and the rest of the chart.** The pick-up is a point on
*your* plan, and that plan was punched against the chart already - a line clipped 6 m off a quay
wall is legal by the planner's own rule - so demanding the leg's 20.6 m of every other feature at
that point demands the plan be re-planned. Measured: a survey held off her lines for a dock, with a
quay 6 m off the line she was running, came back REFUSED along that line's whole length, naming the
dock, which was 20.6 m clear ten meters on; she then sat station-keeping indefinitely under a
banner blaming the wrong feature. `aroundOthers` returns two models now: the **contacts**, which
arrived after the plan was laid and so meet the full standoff, and everything the plan was already
punched against, which meets `nogo.buffer` - the ladder's own hold threshold, which is exactly "the
rung would not have held her here either". A contact episode passes the same list twice, so nothing
about a contact's way round moves. A way round that would pick
her up **where she stopped** is refused and said, because performing it cancels the guard's own
hold and spends the remainder with nothing moved; one walk step on is a real maneuver and is
flown, which the first gate refused too (`> AIS_AROUND_STEP_M` rejects the nearest point the walk
can ever return). **The gate asked the tail and could not see the way in** - the third review's finding: two
branches of the walk return a non-zero `skipM` with a tail *identical* to the remainder the guard
condemned, because a step that lands on her first unflown waypoint nulls `to` and leaves `j` where
it was. Measured at `skipM` 5, with the uploaded route equal to the condemned one, the episode and
your offer both spent, under "ROUTED ROUND a rock ... picked up 5.0 m on from where she left it":
the hold / ROUTED ROUND / hold loop the gate exists to stop, bought back by the gate that replaced
it. Both resumes build the tail with one function (`aroundTail`) and refuse through one more
(`aroundNoOpWhy`) - **in the resume, not in the gate**, which is the fourth review's finding: the
tail is only half the route the resume uploads, and `via`, the routed way in, is where a charted
maneuver does its work. Measured: a quay read across line 1 ahead of her with the line's own end
point as her first unflown waypoint, so the tail WAS the condemned remainder - and the gate refused
a maneuver whose way in the router laid round the quay in four waypoints, which 0d5a5d0 had
performed, under a banner whose stated cause was false. The gate keeps the distance test only,
which a zero-length way in cannot change. And where the router could find the way in only at the
bare keep-clear buffer - no water for the plan's own margin - both resumes now SAY so
(`insideStandoff`), as the Go-To, RTH and Upload banners have since 6 October 2026.

And a doomed charted try waits for the chart, for her own position, or for the traffic to **report**
something new - never for a clock, and no longer for the dead-reckoned boxes either. The third
review measured that one: the signature digested each contact's swept box, which the keep-out layer
projects forward from the last poll to *now*, so it changed on 32 of 39 consecutive frames for a
single contact 848 m off and in nobody's way - and a charted hold beside a dock bought **17 fresh
tries in five seconds** against a hazard that cannot move, each one a synchronous route search on
the page thread (11 s and 17.8 s measured on the Piscataqua), with the stand-down waiting at 45 s of
silence. It digests what the contacts *reported* now, sorted, and her own position **live** rather
than frozen at the moment the rung banked - which had been answering "nothing has moved" to the one
try that mattered, her first settled station frame, and to a 1.75 kn set carrying her 40 m off the
hold point. The standoff and the keep-out buffer are in it too, so dropping the transit speed to
make a way round possible is a fresh question rather than the same one. The episode is classified by whether a contact is at the entry point at all and
deliberately **not** by `aisCaused`, which carries the contact's velocity and so reads false on
every on-station frame - the exact frame a hold is judged on - and had been marking a contact's own
episode charted the moment she stopped. The staleness gate is scoped to contact episodes (a dead
feed cannot move a pier) and the 100 m automatic return stands aside for a charted one (a pier does
not clear the line; what it has instead is below, under *Where there is no way round a charted hold*). **The limit is in both manuals:** the planner clipped that line at the same
standoff the walk keeps, so a charted hold usually means the two models have come apart - the chart
read moved, was discarded, or she is off her line - and walking the same line past the feature can
repeat whatever the plan got wrong. What it adds is distance from the feature the guard is
measuring; it is not a second opinion about the chart.

**Stopped inside the keep-clear buffer, the way round is also the way out of it** (16 December, from a
mission out of Eastport). From inside the buffer every track enters it "in 0 s", so the guard used to hold her
again a quarter of a second after each start of the console's own way round, whichever way that route led, and
each new way round was planned through the detour of the one before it. Now a charted way round begun inside the
buffer is walked first as a way out (`wayOutOf`): clear of the buffer within 20 s and for the rest of the
look-ahead, and never more than 0.25 m nearer the feature than she lies, nor inside half the buffer. Where it
is one, that route alone reads SLOW instead of HOLD until she is out, walked again on every frame, with the
guard keeping the throttle. Where it is not, because her bow is still toward the feature, she is held and
started as before, and each pass turns her a little until it is. The clearances are the ones they always were,
and every other order from inside the buffer, your own Go-To included, is judged as it was.

**Where there is no way round a charted hold, she carries on by herself, slowly** (16 December). The guard holds
her for the track she is on at that instant, and a bow swinging past a shoal is often all there was to it: minutes
later she lay still beside a plan that led clear, waiting for an order. Now, on station and with the way round
refused, the console reads the plan it kept from where she lies (`heldLowBlock`): the straight way in, the guard's
own ladder at the slowest speed that makes way, and the route farther on against the chart at the water now. Once
all three have read clear for four seconds she carries on at that speed (`aisReturnChartTick`), a survey line picked
up twelve boat lengths back where that way is clear too. The guard watches her as on any plan, with no override, and
gives the plan's speed back once she is twelve lengths away and the way reads clear at it. It is tried **once from
each place**: held there again, she holds for you, and your next command starts the count afresh. Until the way reads
clear the bar says what is in it. She still waits for you after an escape, where the set was carrying her in.
**She also waits for the AIS feed** (17 December, the operator's word): while the traffic model is stale, or a failed
poll has emptied it, she does not carry on by herself, because an empty model reads as a quiet sea. On a console with no
AIS service that means she always waits for you there.

The badge is one record (`avoiding`) read through one function (`avoidingNow`), because two surfaces
show it - the chart badge and the Mission card's Doing row - and a flag that contradicts itself
about whether she is off her track is worse than none. It reads `⚠ AVOIDING — DEVIATED ROUND <what>`
/ `STEERED CLEAR OF <what>` / `ROUTED ROUND <what>`. **Five raises**, each inside the branch where
the vessel **accepted** the maneuver: the edge rung's amend, the helm rung's escape, both
held-resume ways round, and the running plan's amendment - which review found raising nothing, so
the one maneuver you watch happen in real time was the one the chart said nothing about.

**It comes down at a waypoint index in the route the raise itself uploaded** - the spliced dog-leg's
rejoin, the pick-up the walk chose (`via.length`, not `0`, once the way in has been unshifted in
front of it), the splice plus the detour for a running amendment - which is one notion of "on
track" for a line and a leg alike. The first version read `runLineIdx >= 0 && lineSwing < 0`, which
is the state a surveying boat on a line is **already** in when the console moves her: the badge was
erased by the next card redraw, inside the edge rung's own statement list, and never appeared for a
deviation or for IN EXTREMIS at all; on a leg `runLineIdx` is `-1` by construction and nothing
lowered it. **The record carries the waypoint itself, not only its index** (3 November): an index is worth no
more than the array standing still, and two of your own commands rewrite it without passing through
`setPlanIntent`. A pause and a resume *insert* a backtrack waypoint in front of everything ahead of
her, so every index past it shifts by one - measured, a deviation raised at index 12 of 21 whose via
waypoint moved to 13 of 22, the badge going dark on the very frame she turned off her track and the
record destroyed, so nothing could put it back. A resume from a chosen point *replaces* the
remainder, so the index can land past the end and the badge stood through the rest of the survey,
through arrival and through station-keeping. The reader finds the waypoint again each frame, so an
insert re-bases itself; a route that no longer holds it cannot answer the question, so the record
stands, and the two commands that leave the route that way clear it themselves - resume-from-here,
and `giveUpRoute`, which the Hold, the Stop, the E-STOP, a respawn and a cleared plan all go
through. Where the route holds no waypoint beyond the rejoin (a one-waypoint tail reports index
0 for its whole run) it is **arrival** at the pick-up, measured; and the escape, which uploads one
waypoint and chains nothing, records no index and ends with your next command - which the resume of
a held survey now counts as, that one command deliberately keeping the run's Intent card and so
never passing through `setPlanIntent`.

Two more came out of the second review. The reader paired the vessel's `wp_index` with this page's
`runRoute` **without the length test** every other indexed reader applies: the guard's own hold
uploads a one-waypoint plan, so a station-keeping vessel reports wp 1/1 while the page still holds
the route the rejoin belongs to, and `1 > 0` lowered the badge on the first station frame of every
way round whose detour added nothing in front of the pick-up. And a single bad frame **spent** the
record rather than merely answering null - one `armed:false`, a re-arm, the moment between an
e-stop and its reset - erasing a maneuver still being flown with nothing able to put it back; it is
derived every frame now, as the held offer's own predicate is.

**Since 3 November it is not page-local.** Only the supervising tab can raise it, so the badge was
invisible in every other window - a second chart tab, the controls window, another machine watching
the same console. It now rides the supervision heartbeat that was already there (the field's
*presence*, not its value, so the "about to plan" POST cannot erase a live maneuver), is served to
every page in the supervision snapshot, is taken from the **holder** only, and is not served while
that tab is stale or forgotten - a badge whose author has stopped reporting is a promise nobody is
behind. A tab that says it is LEAVING is a different event, because a reload says exactly the same
thing: the record is kept, bounded by the same two-minute clock a silent tab is forgotten on, so
the tab that comes back inherits it and a console whose last chart window was closed forgets it. A view-only page renders the served record and holds none of its own at all: the record goes with
the post, in both directions, cleared on the event rather than on a frame's state word.

The third review found three more in that half. **Both surfaces now ask one function:** only the
chart badge had been made supervision-aware, so a view-only tab painted "AVOIDING — ROUTED ROUND
the tug" over the chart while the Doing row beside it read plain green "surveying", and a tab that
had been taken over blanked the badge while the row stayed red and unlowerable for the rest of the
run. **A handover no longer ends the maneuver:** the record used to be dropped the moment the post
changed hands, so pressing TAKE OVER mid-way-round - or just reloading the supervising tab - took
the flag off every chart in the building while the console still had her off her planned track, with
no path back. The console keeps it, marks it inherited, and the new holder adopts it with the pick-up's
POSITION (`rejoin_ll`) and the console's own clock - no index, because an index counts into one
page's array - so it comes down when she passes the pick-up, exactly as it would have in the tab
that raised it, and the elapsed time it shows is the maneuver's, not the handover's. **And `busy` no longer certifies it:** a holder that
said it was planning and then died went on having its badge served for up to a minute - measured at
t+46 s with no tabs reporting, one second before the supervision stand-down takes the way off an
armed running boat. The gate is the holder's own reporting age. The wire carries `why`, `kind` and the pick-up's bare `rejoin_ll`
and nothing else: the console stamps the record's arrival on its own clock and serves the elapsed
time, which both surfaces show, so two machines agree where the difference of two clocks would not.
**And the controls window shows it too**, which it could not do while three documents said it did -
that window opens no stream and hides both of the chart's surfaces, so the badge is drawn from the
once-a-second check it already makes on the console, as an element its own stylesheet cannot hide.

The flag is asserted in five suites - `ais_avoid` (the maneuvers and the badge's own reader),
`guard_resume` (the held resume), `clearance_guard` (the escape), `supervisor_page` (which tab
speaks) and `supervisor.py` (the console's half) - and **seventeen mutants of the raises, the
lowering, the index pairing, the non-destruction and the console's half were run against them,
all seventeen killed**: thirteen on the page through a sidecar copy, four on the console's own
class. Nine more were run against the first design, two of which were bugs review had missed.

**On station the guard judges the drift; the hold disc is re-measured while she holds; a way round
that fails says so** (30 September, items 1, 2, 5 and 7 of his list). A boat already
station-keeping - at a plan's end point, on the operator's Hold, at an escape's point - is being
steered back to her point, so her own velocity flown on for 45 s is a track she will never make.
At home after an RTH the DriX hunted at 3.9 kn and that line reached a keep-out 89 m off: SLOW and
"Clear ahead again" every 19 s. At the end of a line run at HIGH with the set behind her, the
moment she reported holding the line at 7.7 kn read "entry in 16 s", and the guard held her at
present position - replacing the plan's own end hold, so its end-of-plan RTH never fired. On
station the ladder now judges the **drift**: the helm decides on it exactly as before (and no longer
reads a boat sitting still as clear before the drift is even tested); a drift that reaches the
hazard beyond a decision's worth of time reads HOLD, said once as the hold she is on answering
it; and slow and hold command nothing, because a hold at present position only moves her point.
The guard's own hold keeps its rules. **The hold disc** - the water round her hold point in which
she drives a straight chord back to it - was certified once, with the command; while she holds it
is now re-measured every 2 s against the chart and the contacts, and when a contact moors inside
it the vessel is sent the smaller disc (`/api/cmd/hold_clear`), so a boat set off beyond it takes
the way off and is routed back round the contact. It grows back when the water opens, never past
the disc it began with, and a disc under the working margin a hold point needs is said once as a
**CROWDED** hold point. **A Route round** - or any chart-menu row - that fails with an error is
now a banner naming it and saying whether anything was sent; it was a click that silently did
nothing. Rehearsed on a throwaway console: a survey arrived on its end point with a contact
moored 38 m beyond it and chained its RTH, and her disc was re-certified from 104 m to 38 m for
it; at home a contact moored 11 m off shrank the disc from 143 m to 4 m - CROWDED - and the drift
reading stood on the bar with nothing commanded.

**Two drawings of one ship, and one rule for which way she points** (30 September, at the Port
of Los Angeles: "The AIS targets at the pier ... show 2 separate states. The red outlines are
perfectly alongside their respective pier as expected, while the green targets are rotated.") A
contact near the boat is drawn twice, and the two drawings mean different things:

- the **ship in her type color** (green for cargo, to scale when the chart can show her) is the
  AIS target as she reports herself;
- the **red outline** over her is the clearance guard's **keep-out** - her clear water, half her
  length round her hull (labeled "· 100 m clear"), with the hull itself filled inside it, dashed
  ahead where she will be within the look-ahead while she is under way. Moored alongside and still it
  is 20 m round her hull; moored elsewhere, her swing circle; at anchor, her watch circle - each
  circle with a cross at her estimated anchor or mooring.

The two were turned by two different rules. The keep-out pointed the hull along her **heading**;
the layer pointed it along her **course over the ground** first - and a moored ship's course is
GNSS noise, not a direction. On his own feed round Pier 300, CMA CGM AMAZON lay moored at 0.0 kn,
heading 251° (her berth) and course 327.5°: her keep-out lay along the pier and her ship was drawn
76° across it, and 21 of the 45 contacts nearest the pier were drawn more than 10° off their own
keep-out. Both now ask one function (`aisMotion`, `static/js/ais_keepout.js`), which has three
answers: **her true heading** where she reports one; **her course only while she is under way**;
and, stopped with **no heading**, no direction at all - she can lie any way round, so the ship is
a **dashed circle** and her keep-out the disc that fits her every way round. The speed stalk alone
follows the course: the hull says where she points, the stalk where she is going. The keep-outs are
drawn **over** the ships now, because once the two agree a moored ship's hull lies exactly on her
red outline and would otherwise paint it over. Hover a ship and the tip says which way she is
drawn and why, and marks a stopped ship's course as noise. (That disc is half her hull's diagonal
about her antenna; for a ship with her antenna far forward or aft it does not cover her bow's
whole swing - recorded, not changed, because it is the guard's model rather than a drawing.)

**The guard can no longer undo the way round halfway through it** (his 28 September run, FRIGGA).
Held 48 m off her in a 1.75 kn set, the console released the hold rung's own latch six seconds
into the hold, because a station-keeping boat reads clear. When he pressed for the way round, the
resume paused her and uploaded the route round her, and paused she drifted toward FRIGGA. The
ladder read a fresh HOLD and posted its own hold 51 ms after the upload, which replaced the route
round on the vessel. The Start then started that hold ("Station-keep started"), the page announced
ROUTED ROUND anyway and spent the held survey, and every later press resumed only the hold. Now the
rungs below helm **stand by** while a held resume is in flight, for its four steps and at most
10 s, so a resume stalled on a dead link hands the ladder back; the helm rung never stands by. The
resume counts the guard's own stops, holds and escapes, and will not upload, set LOW or Start over
one. It also reads the vessel's own answer to Start for the plan it actually started. Anything but
the remainder says **THE WAY ROUND IS NOT RUNNING** with the cause, keeps the held survey and the
contact's hold, and the console keeps trying itself (`heldResumeOwns`, `guardMove` and
the checks in `resumeHeldRun`). His wait before pressing was not the cause: the latch was gone six
seconds into the hold, and the automatic way round takes the same path. Rehearsed on a throwaway
console with his line, boat, set and FRIGGA across the line: held 51 m short of her, the latch
released four seconds later, and at 30 s the way round went, started the remainder and passed her
30 to 45 m from her center. That race needs a telemetry frame carrying her paused drift to land
inside a quarter-second window, and neither that run nor a control on the previous version landed
one, so it is pinned by replaying his exact sequence (`tests/ais_avoid.js` 20-20h).

**And the hold the guard commands now stands until she leaves it** (29 September, the three items his
FRIGGA run left open). The guard no longer ends its own hold because a station-keeping boat reads
clear. That frame used to say "Clear ahead again", hand the throttle back and wipe the hold rung's
record of having acted, so every later frame reading HOLD was a first action - the one that
undid the way round, and each Pause answered by a fresh hold where the set had carried her, 48 m
off FRIGGA, then 41, 33, 25. The hold now ends only with a new commanded motion: the resume,
which also ends the rung's record, or any new plan. A hold coming onto station is flown at the
slowest speed that makes way against the set, not the transit speed that used to leave her at
HIGH for the whole hold. A **Pause** on the guard's hold no longer ratchets her in: if the set
carries her toward the hazard, the guard resumes the hold she is paused on, which drives her back
to its own point ("BACK ON STATION"). With a plan staged on the vessel it holds her where she is,
as before, because a Start would apply the staged plan; a **Stop** ends the hold, and then only
the in-extremis rung acts. In the **simulator** station-keeping no longer creeps: the way back
onto station was driven at LOW, which is 1.5 kn on the small-class boat, so a 1.75 kn set carried
her toward FRIGGA at about 0.1 m/s for as long as she held. It now takes the slowest speed that
beats the set by half a knot, with the bow crabbed so her track runs home (`hold_speed_kn` in
`asv_console.py`; a real vessel's station-keeping is its own). Rehearsed on a throwaway console
with his line, boat and set and FRIGGA on the line: held within 2 m of her point for 20 s where she
used to creep, and paused, she drifted 4.7 m toward FRIGGA before the guard put her back on station.

**And the last four open items** (29 September, "Fix the open items, push and merge"). **The
deviation chatter.** The guard's look-ahead walked the route with the bow swung straight at each
waypoint and the set added on top, so in a cross-set it predicted a boat carried downstream of
every leg, while the vessel's own line-follower crabs into the set and holds the line. Beside a
structure with the set toward it, that phantom track read an entry the vessel was never going
to make, and the guard deviated her off a line she was holding. Driven through the page's own
guard, a line held 8 m off a pier with half a knot to a knot and a half of set toward it was
deviated 2 to 4 times in 90 s. His 26 September record has 62 deviations in six minutes, with
the bow 25 to 37 degrees off the course made good, which fits; it came from an older build and
was not replayed. The projection now crabs the bow into the set the way the vessel does, up to
about 64 degrees (a set too strong to cancel still carries her, and the projection says so).
The line 8 m off is now left alone, and one 2 m off, inside the buffer, is still deviated,
once. **Every station-keep takes the hold speed.** At a Go-To point, at home after a
Return-to-Home or at the end of a plan she kept the speed her last leg ran at (HIGH, after a
Go-To or a Return-to-Home), because the speed governor stood down whenever the vessel reported
holding. It now acts there and commands the slowest speed that makes way against the set; a
speed selector pressed during the hold sets the next leg's speed. An in-extremis escape's hold
keeps the escape's speed. **The clear water round a hold point counts the contacts.** Every
holding command tells the vessel the radius certified clear round its point, inside which she
drives straight back when set off station. It was measured against the chart alone, so a moored
ship near the point was inside it: held 51 m short of FRIGGA, the vessel was told 64 m. It now
counts the contacts the guard sees - for the guard's own hold, the Hold button, an escape, the end
of an uploaded plan, and a Go-To, Return-to-Home or drawn transit, whose planned disc is cut to
the smaller of the two before anything reads it - and a boat set beyond it is routed back round
the contact too. Plans still never see a contact under way (since 2026-10-07 they count those not
under way). **A link that reports no set is given the
stream forecast.** Only the simulator wrote the set (`env_set_kn`), so a vessel link that
reports none read as slack water to everything that uses it: the guard's drift and standoff, the
slowest speed that makes way, the hold margins. The console already fetches NOAA's forecast of
the stream at the boat's position in both modes, so a frame with no set of its own now carries
that, marked `env_set_src: "stream"`, and the **Set / crab** row says "stream forecast". It is
not the whole set: the wind's leeway is modeled only in the simulator, and in a blow it can be
most of it. A link's own set is never replaced, and no forecast leaves the set absent rather than
claiming slack water. **The real link still sends no telemetry at all** (Phase 0), so this takes
effect with its first frame; the simulator reports its own set and is unchanged. Rehearsed on a
throwaway console with his line, boat and set and a moored test contact 45 m north of HOME: the
Return-to-Home ran at HIGH and, arrived, held at SURVEY - the slowest speed that makes way in
1.75 kn - where HIGH used to stay on; it told the vessel 38.0 m of clear water round home, and
143.2 m once the contact was cleared.

**Avoidance you can see and trigger** (2026-09-27, Andy: "There is no button or right-click
selection to initiate or manually avoid an AIS target"). Three additions, none of which changes
the automatic answer above. **Right-click a contact** — her red hull on the chart — and the
menu offers **Route round <name>**, her length in the key: while the guard holds the survey for
her it is the way round *now*, the held path without waiting out the 10 s; on a survey still
**running or paused** it **amends** the plan round her — the remainder from the first point of
her line beyond her ring, the way in routed with the contacts in the model at the standoff — with
no hold and no re-upload, and the guard's ladder settles while the amendment lands (`contactAt`,
`avoidContactAt`, `aisAroundRunning`; the row says why when it cannot: not on a coverage line,
held for a charted feature, arm first). The held bar carries **ROUTE ROUND HER NOW** beside
RESUME SURVEY AT LOW SPEED while she is held for a contact still on the line (`aisAroundNow`
forces `aisAroundTick`; refused in words while you have her paused). And in the **simulator**
the menu offers **Place a test contact here** — a moored 20 x 8 m hull snapped onto the nearest
survey line within reach and lying across it (at the click itself where no line is near), served
by `/api/ais` with age 0 beside the real traffic, with or without the AIS
service running — and **Clear test contacts** (`POST /api/ais/test`; a real link refuses it).
**To rehearse the whole thing:** run a survey in the sim, right-click the line a few hundred
meters ahead of the boat and place a test contact, and watch the console route round her while
still under way - ROUTED ROUND on the banner, no stop at all (since 4 November; the 10 s countdown
this passage once described died on 1 November). Place her close aboard instead - inside the hold
reach, about 90 m at 7 kn on the DriX - and the guard holds first (SURVEY HELD on the bar); then
press ROUTE ROUND HER NOW, or right-click the contact and choose Route round, or right-click the
line beyond her and choose Resume from here - each ends with the survey carrying on beyond her,
one ship-length off. **The first rehearsal caught a defect the suites could not** (their router is a
stub): the way in to the rejoin point was judged as a place to *hold* — the 6 m hold margin and
the hold disc — so a point a standoff beyond her ring was moved off the line and the resume
refused with "inside a keep-out"; the automatic way round would have failed the same
way. A rejoin point is a waypoint the boat passes through, so the three way-in sites now ask the
router for a **fly-through** target (`flyThrough` in `holdTarget`): clear at the buffer it stands
where it is, blocked it is refused by name, nothing is relocated (`planner_guard_seam` 7e). **And
the second rehearsal caught the next one:** held while *swinging onto* the return line, with no
coverage line under her, the way round had no line to walk beyond her and refused, while the bar
went on promising the console would route round her. Held on a turn, the way round now picks the
plan up at its **next waypoint**, routed round her (a next waypoint inside her ring is refused by
name), and the bar says she was stopped on a turn (ais_avoid 17h). **And a live run caught the
gap in that (2026-10-16):** a test contact dropped on the survey's *approach*, where the next waypoint
lay 33 m before her and the plan's next leg ran 3 m from her center - the guard held her, the
console's way round went, and the next leg brought her straight back, ten times in three minutes.
Held anywhere off the coverage lines (a turn or a transit), the way round now **walks the route past
her** as a held Go-To's does - from where she stopped, through the waypoints still to fly, to the end
of the first coverage line - and picks the plan up at the first point clear of her ring with the
rest of that stretch clear of it, the way in routed round her (ais_avoid 17h-17j); the bar says she
was stopped off the coverage lines.

**A charted hold past the line's end is walked past too (2026-11-07, Andy's S1 at Castine).** The
guard looks ahead along the *route*, so what it holds her for can lie beyond the end of the line
she is on: in the turn, the hop or the next line. On line 9 a shoal the falling tide had raised
into the west-end turn held her. The way round asked only the rest of line 9, which read clear of
that shoal, so the first point it offered was where she already was, and the console refused that,
correctly, for 14.5 minutes on end. For a charted feature the way round now walks the route (the
rest of this line, its end, the turn, the hop and the next line to its end) and picks the plan up
past the feature, the way in routed round it. The rest of the held line is left, since the turn
out of it is what ran into the feature, and the note says how much was left and which part ran
into it: the turn, the next line, or the held line itself (ais_avoid 5w-5w9). The walk stays on
the held survey. It never walks on into another survey's line or into a transit, which is planned
at the transit standoff. When nothing lies on the way to the next line's end, it looks one hold
horizon further and says what is out there (beyond the survey's last line, or past the next line)
instead of offering a way round that would move nothing. A contact keeps the line walk: it moves.
**And the bar says when the way round was refused.** It used to go on saying the console routes
round it itself while every try was refused, and the refusal reached the session log nowhere but
a once-only banner. The bar now reads *the console's way round it was REFUSED (the reason) - it
tries again by itself only when something its answer depends on changes (the chart, the water, the
traffic, her position, the plan or the standoff)*. For a contact it tries at the next AIS poll.
Paused, it tries nothing until you resume the hold. A try that could not start reads *did NOT
RUN*; one that failed partway (a command refused or unanswered, or an error) reads *FAILED*, with
its cause. Each one is logged as `ais_around_refused`, with its stage (`plan`, `resume`,
`not_running`, `failed`) and reason. The console's own tries are logged once per reason per episode,
its numbers aside, and a press every time.

**CPA and TCPA** — the closest the two vessels will come, and how long until that happens —
are shown for every contact with a track. The contact is projected on its present course and
speed. So is your boat, **unless she is being steered along a route** (a running plan, a
Go-To, a transit, an RTH): then she is walked **along that route** — every turn, each leg at
the speed the plan commands on it and the set along it — and holds at its end (2026-10-10;
Andy: *"the ASV path should be known through the whole mission barring avoidance
maneuvers"*). The route is the one the clearance guard projects, so a deviation it splices
in is the route, and a hold, a stop or the transmitter is not: then her present course and
speed stand in. Along a route the CPA is the closest over the **whole** route, not the first
close pass; a contact the route only opens from shows its range now and no time (her route
behind her is not walked); and the hover tip says *along her route* when it is. They are recomputed
from the live kinematics every time they are read, so a **maneuver by either vessel is
reflected immediately**; there is no cached figure to go stale. A contact already drawing
away says so rather than showing its past closest approach as though it were ahead, and two
vessels holding station on each other report a range with **no** time rather than an
enormous one divided out of report jitter. CPA is a *prediction* on the assumption that the
contact holds its course and your boat its plan — an input to a watch, never a substitute
for one, and the console reports it
without ever steering on it.

**TCPA has its own column, beside CPA** (2026-09-08). It used to ride only in the row's
hover title, which put the one number that says *how long you have* behind a hover. The
sign is carried rather than clamped: a closing contact counts down (`2m16s`), one already
opening reads negative (`-1m37s`) to match the arrow on its CPA, and two vessels holding
station show an en dash because there is no moment of closest approach to name.

**The traffic table sorts on any column, including CPA and TCPA.** Range is the default,
and the card opens closest-first. Sorting by
CPA orders by *state* first — closing contacts, then those holding station, then those
already opening, then those reporting no track — and by distance only within a state, with
ties broken by time-to-CPA. The state order does **not** flip when the column is reversed,
because a plain numeric sort would put a vessel that passed 10 m astern a minute ago above
a ship closing to 400 m, which is backwards for the one job a collision-ordered list has.
An opening contact's CPA is marked with an arrow so the number is not misread.

**The card is stable between updates, and each value moves on its own.** Rows are keyed
by MMSI and reused, cells are EDITED rather than replaced, and the status line is three
fixed spans rather than a rebuilt one — so a poll writes only the characters that
changed. Measured on a six-contact feed: 51 DOM node insertions and removals per three
updates became 6, with the writes landing as in-place text edits instead. And **a
contact missing from a single update is no longer deleted** — AIS is intermittent and
the range filter runs on the server, so a ship near the edge dropped out of one snapshot
and returned in the next, blinking every 8 s. Since 2026-10-10 a contact that falls silent
inside the range is not removed except by the operator: it stays in its place on its last
report, dimmed as not reporting (the table's order, below; out of range it is deleted), and its CPA and
TCPA read "–", so stale numbers are never shown as live.

**Tonnage is the one thing AIS does not carry.** No AIS message contains gross or deadweight
tonnage — it is a registry fact rather than a broadcast one — so `gt`, `dwt`, `built` and
`flag` are carried through the pipeline and stay **absent** until a licensed
vessel-particulars source is configured. **MagicPort is not that source**: it publishes no
API, and its terms prohibit *"the use of any robot, spider, scraper or other device,
program, tool, algorithm, code, process or methodology"* without written permission, so
nothing here queries it.

Marine **AIS** (Automatic Identification System) is how ships broadcast their
identity, position, course and speed — over VHF, and onto the internet via shore
and satellite receivers. The **AIS** button is a simple on/off overlay of the vessel traffic around the boat —
the **whole lake** when you're on an enclosed lake (e.g. a Great Lake), or **within
5 nm** (9.26 km) at sea by default, which the card's range control widens or narrows:
each vessel drawn pointing the way she is heading, colored by ship type
(cargo / tanker / passenger / fishing / tug / …), with the name (or MMSI) beside it
and full details on hover — **and** in an **AIS traffic table** (each vessel by
range / bearing / speed / CPA / TCPA / age of her fix) that opens with the layer and can be closed to a
chip / reopened at will. **The table keeps its own order.** Contacts stand in the order the
console acquired them (a batch first seen together goes nearest first, card open or not),
and nothing the feed does reshuffles them: a new contact joins at the bottom however near
she is. **Drag a row by its grip (⠿) to put it where you want it**, the top included, and
**× removes one**; she comes back, at the bottom, once she has left the range and come back
into it. A header click sorts the list once, and it then stays in that order. A contact
**out of the selected range is deleted from the list** (since 2026-10-13; it used to be
struck through in red and keep her place): she comes back, at the bottom, the next time she
reports from inside the range. Each poll names the contacts the card is holding (`held` on
`/api/ais`), and the console reports the ones it still collects beyond the range (`beyond`,
apart from `vessels`, so the guard's model is untouched): one that sails out is deleted then,
not left on her last report from just inside the line. One that falls silent inside the range
is dimmed as *not reporting*. Nothing else leaves the list but by the operator's ×; there is no row cap, the
card scrolls, and the order and the removals survive a reload. The table always carries a **status line naming
the live feed and its coverage** — e.g. *connected · openwaters (volunteer receivers) · no vessels in
5 nm yet*, or *connected · digitraffic (Finland/Baltic only)* — so an empty list tells
you whether the service is down, still warming up, genuinely quiet, or simply on a feed
that cannot cover where you are. **While a passage is being sailed the card shows at least
15 nm** (Andy, 2026-10-16: "widen the AIS range to 15 nm during a passage"; offshore on a
night passage, 5 nm showed nothing for most of the night). Each poll asks the console for it
(`floor_km` on `/api/ais`). The range field keeps your own setting, the note beside it reads
*15 nm on passage*, a wider setting of yours stands, and your setting is back on the first
poll after the passage is done or dropped. The guard's AIS keep-outs are built from the same
contacts, as they are at any range you set. It is **situational awareness only** — subject to
feed coverage, latency and gaps — not a navigation or collision-avoidance system.

The data comes from a **separate service, `ais_service.py`**, which the console
queries (proxied at `/api/ais`); the feeds and any API key stay out of the console
and the browser. It began as a copy vendored from `asv_core` and is this repository's own file now (its header lists what it has added): change it here. **The console auto-starts it** — you never run it yourself. It's
scoped to your operating area (the whole lake, or a box around the boat) and is reaped
when the console exits (a parent-PID watchdog, robust even to a hard kill). It reads
**[Open Waters AIS](https://openwaters.io/ais/) over the operating area, with no key**: a network of
volunteer shore receivers and open government feeds. The one piece of setup is a way to reach
you, which Open Waters asks of every client; it says it refuses a client without one from 1 February 2027:

```
setx AIS_CONTACT https://example.org/my-boat    # a web address or an email address, one time (or: --ais-contact ...)
```

The contact goes to Open Waters in the `User-Agent` of each connection and nowhere else, and
nothing is sent in its place when it is not set.

`--no-ais-service` disables the auto-start (to use an external one); `--ais URL` points
at it.

**Multiple sources merge into ONE picture.** Every enabled feed lands in a single
vessel registry keyed by MMSI, so the chart and table always show one combined
layer: each vessel carries `srcs` (every feed that has reported it) and `src` (the
feed whose *position* is displayed), a stale polled report can never walk a live
track backwards (static fields like the name still merge), and each source has its
own health entry — one dead feed beside a live one is a note, not an outage. Pick
sources for the auto-started service straight from the console:

```
python asv_console.py --sim --ais-nmea udp:10110                                # + AIS-catcher / rtl-ais receiver
python asv_console.py --sim --ais-opencpn 10110                                 # + OpenCPN relaying its inputs
python asv_console.py --sim --ais-source openwaters,nmea --ais-nmea udp:10110 --ais-nmea udp:10111
```

(Naming an endpoint is asking for its source — `--ais-nmea`/`--ais-opencpn` enable
`nmea`/`opencpn` by themselves.) Running `ais_service.py` by hand is only for
advanced/standalone use:

```
python ais_service.py --source openwaters,nmea --bbox=-71.9,42.0,-69.5,44.1 --nmea udp:10110 --nmea tcp:127.0.0.1:2000
```

Sources (any combination, comma-separated — all merge):

- **digitraffic** — Finland/Fintraffic open REST feed ([meri.digitraffic.fi](https://www.digitraffic.fi/en/marine-traffic/)),
  keyless, CC BY 4.0. Real live vessels in Finnish/Baltic waters — proves the pipeline
  out of the box.
- **openwaters** — [Open Waters AIS](https://openwaters.io/ais/), a network of volunteer shore
  receivers and open government feeds, read over its real-time WebSocket (a bundled stdlib
  WebSocket client — no pip) with **no key**. `--source auto` uses it, over the operating area.
  Each position is aged from the time its report was transmitted, not from when it was heard.
  **It covers the water one of its receivers hears, and no other.** Measured on 2026-12-28: the
  Gulf of Maine box held 219 vessels three seconds after connecting, and 213 s over New York
  Harbor and the Gulf of Maine together were never silent longer than 2.2 s. Portsmouth Harbor,
  Delaware Bay and Lake Erie were covered then only by a list it relayed from AISHub, which it
  said it would carry until 1 January 2027. Checked on that day, the list was gone: Boston Harbor
  25 vessels, and those three no vessel at all. Water none of its receivers hears now shows no
  public traffic, the console says so (*Her own water not heard*, below), and a receiver of your
  own (**nmea**, below) is the source there. **Its credit is shown wherever
  its traffic is**, as its terms ask: written out whole at the foot of the AIS card, in the
  chart's lower right corner while contacts are on the chart or held for the guard, and under
  the playback page's Targets list. Its terms allow free use that is not commercial and say none
  of its data is for navigation ([terms](https://openwaters.io/terms/)). A refusal — too many
  connections, an area over its cap — is shown in its own words and asked again after a wait,
  never in a loop. On a Great Lake the console pulls the
  **whole lake and shows every contact in it**; at sea it **collects a wide area (150 km)
  and shows a narrower radius out of it — 5 nm (9.26 km) by default, changed LIVE from the
  range control on the AIS traffic card**. The card reads in nautical miles, to a tenth of a
  mile below 10 nm as the contact list does. Because the wide area is already collected, widening
  the view is instant and never re-subscribes; the control clamps to the collected width,
  and the card reports *"3 of 6 in 81 nm"* so *nothing out there* is distinguishable from
  *I narrowed it down myself*. `--ais-radius-km` sets the control's starting value and
  `--ais-collect-km` the collected width — raise the latter where receiver coverage is
  thin: at the Delaware Bay mouth 50 km sees almost nothing because the receivers are
  inland, while 150 km picks up the Bay and river traffic. Scope a
  standalone service to your area with `--bbox W,S,E,N` — note the leading-minus form needs an `=`, e.g. Lake
  Erie: `--bbox=-83.7,41.2,-78.7,43.05`.
- **aisstream** — [aisstream.io](https://aisstream.io/) real-time WebSocket, which needs an
  API key (`AISSTREAM_KEY`, a per-project `ais_key.txt` or `--aisstream-key`). Its service says
  it closes on 31 December 2026 and it issues no new keys, and it had stopped carrying North
  American waters before that. It still runs where it is named (`--ais-source aisstream`);
  `auto` no longer picks it.
- **aishub** — the [AISHub](https://www.aishub.net/) member data-sharing pool, HTTP-polled
  at their one-request-per-minute limit. Access needs a **member username**
  (`setx AISHUB_USER AH_XXXX` or `--aishub-user`), and membership is earned by
  **contributing a feed** — so this source stays skipped until a receiver is feeding
  AISHub. An upstream refusal (measured: `Invalid username or password!` on HTTP 200)
  surfaces on the card in the upstream's own words, never as an empty sea.
- **nmea** — local **RTL-SDR + [AIS-catcher](https://github.com/jvde-github/AIS-Catcher) / rtl-ais**
  receiver(s) emitting NMEA **AIVDM** (VHF 161.975 / 162.025 MHz) — the real onboard
  receiver path, decoded by the service (a bundled stdlib AIVDM decoder; no pip).
  Repeat `--nmea udp:PORT` / `--nmea tcp:HOST:PORT` (`--ais-nmea` on the console) to
  merge **several endpoints at once** — say AIS-catcher on one UDP port and rtl-ais on
  another — each with its own named health entry (`nmea-udp-10110`, …). `udp` binds and
  listens (what both decoders send by default); `tcp` connects to a served stream.
- **opencpn** — **[OpenCPN](https://opencpn.org/)** relaying everything it aggregates
  (its own receivers, other networks) as an NMEA stream. In OpenCPN: *Options →
  Connections → Add Connection → Network, TCP*, port 10110, **Output** enabled; then
  `--ais-opencpn 10110` (console) or `--source opencpn` (service) connects and decodes
  what it serves. Nothing OpenCPN-specific is on the wire — the source is named so the
  card says where the picture is coming from.

Point the console at a non-default service with `--ais http://host:port` (default
`http://127.0.0.1:8788`). If the service isn't running, the layer simply shows
"AIS service offline" and no vessels.

**A service the console started that exits is started again** — 5 s after it goes, the wait
doubling on each failure up to 5 minutes and dropping back to 5 s once a restarted service has
run two minutes, so one that dies at start does not spin. Each exit is printed with its code
and written to the session log. The console restarts only a service it started and has not
stopped; one already listening on the port when the console starts is used, and never taken
on. Until this a crashed service left the layer empty for the rest of the session, reading
exactly like a quiet sea.

**And one that hangs is stopped and started again** (2026-12-01, Andy: "fix the AIS hung service
gap"). A service that stops working without exiting - its HTTP wedged, or a feed's thread ended
inside it, so that feed never reconnects - used to run on unwatched: the watchdog asked only
whether the process had exited, and a wedged process's port still takes connections. Now the
console asks the service's own `/health` every 10 s, giving it 5 s to answer. Six answers in a
row that are missing, not ok, or name a feed whose thread has ended - about a minute - and the
service is stopped, said with the reason the trouble began (and the last look's, when that
differs), written to the session log as `ais_service_hung`, and started again after the same
wait an exit gets. One good answer starts the count over, so a service busy for a moment is not
stopped for it. The service's `/health` says when a feed's thread has ended: that feed's row
reads as an error, *this feed has stopped (its thread ended) - it will not reconnect until the
AIS service is started again*.

**A feed that is connected but not populating is said, and its connection made again** (2026-10-20, Andy: "generate an alert when the AIS card is not populating even though its connected to the given service. Force retry connection every minute if this condition persists."). A push feed can
keep its connection open and send nothing, and the card then read "connected" over contacts that
only aged. A push source (Open Waters, or aisstream where it is named) times the silence from its last vessel report, across
reconnects, so a far end that accepts and hangs up counts too. After a minute with no vessel the
source is *stalled*: the AIS card reads **connected, not populating**, with how long and how many
tries, and a standing alert **AIS NOT POPULATING** names the source. The service then drops the
connection and makes it again, closing the old socket first: after a minute, then after twice the
last wait each time, up to 15 minutes (2026-12-21: one outage on 20 Dec made 454 reconnects at a
fixed minute). A vessel report starts the next silence at a minute again. The card's note gives the
wait in force. The contacts it still holds stay on the chart as the last ones heard, and the guard
ages each by its own report. Vessels arriving lift the alert with a note. Another message
covering the alert does not bury it: the next try raises it again. One dry source beside a
populating one is not a stall, and a feed reporting an error is its own state. A minute is far
outside a healthy feed's quiet: measured on the console's own subscription box, New Castle and
Lewes deliver about a report a second, and Cape Canaveral, the sparsest, went 30 s at most.
While a run is in progress the guard says it too: an amber **TRAFFIC NOT WATCHED** bar stands on the
ALERTS card for as long as the feed is silent or failing, and the session record carries it beside the
guard's level. The guard still watches the chart and the vessels last heard, and does nothing different.

**After 15 minutes of TRAFFIC NOT WATCHED the operator is told, and nothing more is done** (the corrective plan of
2026-12-21, item 3; Andy: "The 15 minute suggestion is fine.", and for the action, "notify only"). One banner,
**⚠ TRAFFIC NOT WATCHED FOR 15 MIN**, names the feed and its heartbeat; it is in the history and the session record
with every banner. The console sends the boat no command because of it. When vessel reports arrive again the banner
comes down and a note says **TRAFFIC WATCHED AGAIN**. The 15 minutes are the bar's own: a bar that goes down (the run
ended, no model) starts the next one's over.

**Silence is the feed's, never the range's, and a heartbeat tells a dead feed from an empty sea** (the same item;
Andy: "Also consider that there are no contacts within the selected range and this could appear like a fault.").
No vessel report from anywhere the service subscribes to is a fault; no contact within the card's range while reports
still arrive is a clear sea, and raises nothing. The subscription also covers a box of busy water near the operating
area, the **heartbeat**: `--ais-heartbeat auto` (the default) takes the nearest of a list of major ports and lanes,
Boston Harbor for the Gulf of Maine, chosen again wherever the operating area moves; a key from the list takes that
one, `--ais-heartbeat=W,S,E,N` a box of your own, and `off` none. Its reports keep a live feed from reading as silent;
its vessels are counted and never kept, so neither the card nor the guard holds one. An empty card says when the
feed and its heartbeat were last heard. The list is chosen for traffic and not measured on this feed: where one
proves quiet, name another.

**Her own water not heard** (2027-01-01). A feed of shore receivers hears only where a receiver is, and the
heartbeat that keeps it from reading silent is busy water somewhere else. Water that no receiver hears therefore
read as a live feed over an empty sea, with the guard reading clear. No reading can tell such water from a clear
sea, so the console says what can be measured: whether any vessel has reported within 10 nm of her in the last 15
minutes, while a feed was hearing for all of that time (`_ais_heard_here`, the `heard` block of every AIS answer's
area; the service serves how long each source has been hearing as `listen_s`). When none has, the AIS card's
status line ends *none heard within 10 nm in 15 min: a clear sea, or water no receiver hears*, a run stands the
amber bar as **TRAFFIC NOT HEARD HERE**, and one banner says it, once for as long as her water stays unheard. A
vessel heard there again is said in a note. The record carries it (`guard_level.traffic`, `ais_model.silent`, and
each `targets` record's `area`). Nothing is commanded on it. The radius is the console's own and never the card's
range, so an empty range alone still raises nothing. `AIS_HEARD_KM` and `AIS_UNHEARD_S` in `asv_console.py` are
the two numbers, and a window of 0 turns it off (`tests/ais_heard.py`, `tests/ais_stall.js` 11-11i).

## Using it

**One tab is in charge.** The clearance guard, the speed governor and the end-of-plan
Return-to-Home all run in the PAGE, so a second browser tab would be a second set of them
commanding the same boat — and a tab the browser has put to sleep is a set that has quietly
stopped, with nothing on screen to say so. Each chart window tells the console which tab it
is and reports in as it handles the console's telemetry stream (at most every 2 s); the
console grants supervision to ONE of them, refuses the others' commands in words (HTTP 409),
and says on its own window when the supervising tab has not reported for 10 s. A view-only
tab shows **👁 VIEW ONLY · TAKE OVER** in the top bar, grays its command bar, and draws
everything else exactly as before — a second screen is what it is for, and you can still
draw and save a plan from it. Click the pill to supervise from there instead; the handover
is immediate and recorded. Taking over reads the console's vessel again (since 2026-11-09:
see the vessel selector) and then the plan as the other tab saved it, and
since 2026-11-09 **the guard's chart follows the Min depth it carries**: where that moves the
routing floor, the chart is rebuilt at it on the spot (`floorFollows`, which the hull's floor
from a vessel profile goes through too), and a Punch Out still on the card - cut on the old
chart - is thrown away and Add to plan says so until Punch Out runs again. Before, the chart
stayed at the old floor until a punch, a control or the tide rebuilt it. **Stop, Pause and E-STOP work from every tab**, in both
directions — the page never withholds them and the console never refuses them. A lapse with
**another tab still reporting** is an **alarm, not a hold**: nothing the vessel does depends
on the page, and a browser hiccup halting a survey mid-line would be its own hazard.

**No tab at all is a different condition, and since 2026-11-02 the console answers it.** On
the overnight Honolulu Harbor run the browser's renderer was killed by the machine running
out of memory 1 h 56 m in, the tab it reloaded was killed the same way 2.5 minutes later,
and no page ever took the post again: the console then flew an **armed boat on survey for
7 h 21 m** with no clearance guard, no speed governor and no AIS answer running anywhere —
8.10 nm of harbor at a mean 1.1 kn, repeatedly through water the guard had refused half an
hour earlier — and had said so exactly once. Now, while she is armed and running with no tab
reporting: the lapse is **re-said every 60 s** rather than once; a dead holder is **forgotten
on the console's own 1 Hz watch** instead of only when some tab reports (nothing pruned it
before, so the state named a tab silent for 26,479 s beside `tabs: 0`); at the hull's
`planning.supervisor_lost_s` (45 s by default) the console **pauses her itself** — the way
off, the plan and her place in it held, nothing commanded to move — **latches** it, writes
`supervisor_stand_down`, and raises a standing SUPERVISION LOST alert on the chart; and at
120 s it opens **one** fresh chart window, whose first beats restore the guard with nobody
there. She does not resume by herself and a returning page cannot resume her: the operator's
**Continue** is the one Start that carries the release. The latch holds that pause and no
more: a Stop, an E-STOP, a disarm, a Reset, a lost link or a new order ends the run it held,
and the alert comes down with it. `planning.supervisor_lost_action` is
`pause` or `none` per hull (`none` is the behavior above this paragraph). **A hold is
deliberately not offered** — with no page there is no certified clear disc, so it would
command a direct bearing through whatever lies between with no ladder watching; a pause is
the only answer that commands *less* motion rather than *different* motion, and the cost is
that she drifts on the set while she is stopped.

**Start asks first when the run starts unsafely (the preflight at Start).** Pressing Start asks
for a confirmation when HOME is open water (no charted shore, dock, port on the list or berth
within 1 km of it; also a HOME on the chart's land, or off the chart that was read), when the
plan needs more than one tank (the fuel card's walk of the plan, flown sortie by sortie as the
low-fuel rule flies it, refueled at HOME and run back out each time; it names the number of
sorties), or when a ROC sits on land (a ship ROC or any ROC's arrival point, staged ones
included; a shore ROC's antenna is on land by design; a ROC off the chart that was read is
named as not checked). The same question always says when the low-fuel return is expected to
fire: the clock time, and day or night at her expected position then. Confirm starts her;
Cancel sends nothing. It is asked in the simulator too, only on the Start button (a survey
row's Go-To, Continue and Re-fly ask their own question; the console's own starts are not
held), and what it found and the answer go to the session log as `client:preflight`
(`static/js/preflight.js`, `tests/preflight_start.js`; operations manual 11.2.2).

**Before a mission, put the console's PC on mains power, and read what its lid and power button
do.** While she is armed or a run is in progress the console holds the PC's idle timer off, and it
says at its start and in the HISTORY list at each arm what that cannot stop: the lid and the power
button where Windows' settings make them sleep the PC, and the hibernate at critical battery. A
sleep anyway is recorded and said when the PC wakes; one longer than 45 s usually stands her down,
and SUPERVISION LOST then names the sleep. Ops manual 16.1.1 is the one check no suite can make: a
real sleep of about a minute with the simulator armed and running, and what should then be seen.

A page that **loaded mid-run** can also now name the leg she is on. `runRoute` is the array
*this page* installed, so a reloaded tab had none, `indexedRoute()` answered null for the
rest of the session, and the speed governor, every line readout and — worse — the clearance
guard's own projection of the track ahead all stood down. `GET /api/run_route` serves the
array her waypoint index counts into, read from the link rather than from any copy the
console keeps, and the page adopts it under an exact count agreement (a staged plan is
refused, and it is re-read when a deviation changes the count). The release note that used
to announce "speed back to 6 kn" as a completed fact now asks one function — `govHeldBy` —
whether the governor will really hand the throttle back, and says which condition holds it
instead when it will not.

The **controls window** the console opens beside the chart is not a second tab in this sense:
it runs none of those checks, and every control in it is carried out BY the chart window
supervising in the same browser, so it never takes supervision itself. (Until 2026-09-16 it
did report in, and took the post from the chart window ten times in twelve minutes of one
session; while it held it, nothing ran the guard.) A window
that is merely **out of sight** keeps supervising: the browser slows its timers but keeps
delivering the telemetry stream, and the checks run on the stream. A tab the browser actually
put to **sleep** is the lapse — when it wakes it says how long it was gone and writes
`page_asleep` to the session log — so keep the console out of Edge's sleeping tabs: add the
address the console's windows are at under Settings → System and performance → "Never put these
sites to sleep" (`edge://settings/system/managePerformance`), once, for every console window on
any port. That is `localhost` as the console opens them with the default `--host` (and with
`--host 0.0.0.0`); started with `--host <address>` it opens them at that address, and a second
PC watching it is at the server's address. Edge takes `localhost` and `127.0.0.1` for two sites,
so a window opened at another address - `127.0.0.1` typed by hand, say - needs that address
added as well. It is not a per-tab switch - Edge has none - and the console cannot set it from
the page; the controls window's red banner names it, by the address that window is at
(2026-12-06). (Measured 2026-10-18: a chart tab behind another, Edge's sleeping
tabs on, stopped at five minutes.) A tab that has only
just come back from a silence of its own cannot take supervision on that report
(`tests/supervisor.py`, `tests/supervisor_page.js`).

**A tab that is planning keeps the post (2026-10-12).** A Go-To's route search runs on the page
itself, and over a wide chart it can hold the page for many seconds; a page that is computing
cannot report in. On a Go-To up the Piscataqua the supervising tab went silent for 11 s and then
17.8 s, a second chart tab took the post each time, and the Go-To was refused when it went. The
supervising tab now tells the console just before each search that it is planning, and the
console keeps its post through the silence (at most 60 s; its next report ends that), says on its
own window that the tab is planning rather than that it stopped, and the page does not call the
gap a sleep. Meanwhile a view-only tab's pill reads **👁 VIEW ONLY · the other tab is planning**,
and TAKE OVER still moves the post at once. While another chart tab is open, the supervising
tab's top bar shows **⚠ 2 CHART TABS**: close the chart tabs you are not using
(`tests/supervisor.py` 13-13c, `tests/supervisor_page.js` 5 and 9-9c).

**The route search runs in a worker (2026-10-12).** Go-To, RTH, a drawn transit, Upload, Continue,
Resume from here, a passage's section, the ETA rows and (since 4 November) the underway way round
a contact now search for their route in a background
worker (`static/js/route_worker.js`), so the chart, the clearance guard, the controls and
supervision's report keep running while it searches. The worker runs the planner's own code and its
answer is the page's own, field for field: on a Go-To from New Castle up the Piscataqua, the
299-waypoint route the worker returned was identical to the same search run on the page. The chart's
keep-out model goes to the worker once per model, its points packed into one array of numbers and
handed over rather than copied: a few hundredths of a second, where copying it took up to 0.7 s.
Reading the chart wider still pauses the page about a second while it takes the read in. On a two-core
laptop the search itself takes somewhat longer in the worker than it did on the page, because the
page keeps working beside it. If the worker cannot answer, the page plans on its own thread as
before, and `?route_worker=off` on the page's address does that every time. Either way the search
is judged by the vessels' read and the time it was asked with (2026-12-06): a search that waited
behind another, or one planned on the page after the worker failed (up to two minutes later), no
longer finds that read too old to count, or plans with another command's read. **A Stop, Pause, Hold or
E-STOP pressed while a route is being planned withdraws it**, whenever it is pressed - while the chart or
the vessels along the route are read, during a wait, or while the route is searched: the banner says so, and
nothing is sent (`tests/route_worker.js` 5b-5c and 12, `tests/chart_box.js` 10g, 10l and 10m).

**Planning is several times faster (2026-10-13).** Every keep-out test used to check every feature on
the chart, and on a long Go-To that was most of what the plan cost. Each list of chart features now
has a grid of 250 m cells, so a test reads only the features near the point it asks about, and gets
the same answer (`tests/keepout_index.js` holds the grid against the plain walk, on two of his own
charts among others). The 61 km Go-To from New Castle to Gloucester now plans in 5.5 s with deep
water first, where it took 23.2 s; each the mean of three runs alternating with the code before it, and the route is identical.

**A river's long charted areas no longer slow the plan (2026-11-24).** The Corps' river charts
draw each river area as one feature of up to 25,000 vertices, and every keep-out distance test
walked kilometers of its bank, every crossing test all of it. Each big area now also has a grid
of its edges, in cells the length of its edges and no smaller than 32 m, and its inside test reads
bands no more than 32 m tall, so a test reads only the edges near the point or along the leg, and
gets the same answer. `tests/keepout_index.js` holds it against the plain walk on a 24,000-vertex
river, through a cell's very corner and from a point thousands of kilometers off, and on what two
adversarial reviews of the change found before it was merged: corrupt vertices, a buffer of
exactly a cell, a ring of long edges. The first also found the crossing test counting an edge on
the leg's own line, past its end, as a crossing, from rounding; it no longer does. Four legs of a Pine Bluff river Go-To at a 12.8 m standoff now plan in 47 s together, where they took 180 s, each the mean of four runs alternating with the code before it, and every route is identical; NOAA's harbor charts, whose areas are small, plan as they did.

**Two waters are not a reversal (2026-09-25).** When the chart splits a line into runs on both
sides of a land mass, Punch Out's order finishes one side and crosses to the other, and the join
between the last run on one side and the first on the other used to be judged a *reversal* by
geometry alone — neighboring lines, opposite headings, ends within the turn ladder's span. The
ladder was then asked for a loop that could only cross the land, and the pair went red with its
straight join drawn straight over the land (a Fort Point survey, on the console). Now a join with
**more than a spacing's worth of charted keep-out on it** is a **region hop**: routed round, at the
transit speed, counted in the punch's readout as "pair(s) of runs on different waters", and never
refused as a turn. A join that merely grazes a shore, or crosses a finger pier, keeps its turn
ladder and its trim; a navigation channel between two runs keeps the turn-water rule's own remedy.

**Ask the chart what a line is.** Right-click a line → **What is this line?** and the console
names the layer it belongs to: a committed survey line (yellow, with its number, length and
heading), the uploaded route (green, the only green), the **pattern preview** (cyan, *not in the
plan* — ADD TO PLAN commits it, Reset on the Survey tab clears it), a **red join** in that preview (which two
runs it joins, and whether it is a reversal with no flyable turn — Add to plan refused — or a
hop Upload will route again), the survey area (lilac on a dark casing, banded inside; one still
being drawn is dashed and said to be not closed yet) and each other area of a file's list, by its
number and name, a measurement you
drew (magenta, never uploaded), the vessel's trail, or a keep-out read off the chart. The
NEAREST thing within 14 px wins, and a click near nothing says so rather than naming the nearest
line. The row reads rather than commands, so it is never gated on the link, the arm state or
which tab is supervising (`tests/identify_layer.js`).

**And a page that stops responding leaves evidence.** A watchdog on its own timer measures how
late it was, so a freeze the operator felt becomes a record instead of a memory: a gap of more
than 1.5 s that BEGAN while the page was on screen writes `page_stall` — wherever it ended —
with the gap, the editing mode, which pattern corners were down, how much geometry was on the
chart (waypoints, lines, route, track, keep-out zones, zoom) and the operator's last action;
over 5 s it also says so on a page that is on screen, once per half minute. A gap that began
OFF screen is the browser's throttling, not a stall, even when the page is back on screen by
its end. This does not fix the hang reported while placing survey corners; it makes each one
diagnosable (`tests/frame_health.js`).

**And the freeze it kept recording on every Upload and Return-to-Home is gone** (29 September,
"Fix the routing freeze, push and merge"). It was never the router: routing his 25-line plan takes
about 100-300 ms, and a Return-to-Home route 40 ms. It was the chart-image read that runs before
every Upload, Go-To, Return-to-Home and drawn transit (the one that finds the piers the ENC does not
carry). Once the tiles had arrived, everything after them ran as ONE task, with the clearance guard
blind for all of it: 3.0 s on a Return-to-Home from the far end of his line 8, 6.6 s in the
rehearsal log, 4-9 s on his Uploads. Two thirds of it was one search. To decide whether a mark is
ATTACHED to a charted structure, the read measured both ends of every mark against every structural
segment in the whole extract, 97,753 of them for 70 marks, of which 2,904 lay anywhere near the
picture. That search now uses a grid, and it gives EXACTLY the old answers: the scan's output
compared byte for byte on his chart, and 5,642 probes (every tie at a shared vertex included) gave
the same distance and the same segment. The read also paints only the features that can touch the
picture (214 of 5,530 there, with an identical mask), and it hands the page back between its steps
so the guard judges the telemetry in between. Measured with the browser's own long-task record, the
longest single task is now 137 ms on that Return-to-Home, and 378 ms on his plan's Upload, where
the plan's own routing is what remains.

**And every telemetry frame costs about a fifth of what it did** (29 September, "#1", then
"definitely push and merge"). With his 25-line plan loaded, drawing the chart took 22.9 ms of each
23.9 ms telemetry frame, four times a second, whether or not anyone could see the page, and 18.6 ms
of that was the keep-out layer, redrawn from every feature of the extract on every frame. The chart
layer beside it was cached, but keyed to the view to the pixel, and the view follows the boat, so
under way it missed as well. Both layers are now drawn over the view plus a 256-pixel margin and
slid into place as the view moves. They are redrawn only when the view leaves the margin, the zoom
changes, or something they are drawn from changes (the tide, the depth floor and survey window, the
enforce toggles, a new chart read). Measured on a throwaway console with his plan: a frame costs
5.1 ms with the boat idle (was 23.9), and 7.3-8.0 ms under way at 7.7 kn with the view following,
at zoom 13 and 17 (was 27.0); neither layer was redrawn once in 30 s. The chart still draws on every
frame, hidden or not: pausing it in a covered window would risk a chart that stops updating in front
of the operator.

**THE PATH PLANNING CARD (2026-10-13).** Every way a path is drawn is one card, always loaded - in
the ASV Controls window when it is open, otherwise on the chart (where ▾ folds it to its tabs).
Five tabs: **Survey** (the plan's surveys in run order, the pattern, its **Area**, Max depth, the
survey and turn speeds, leads, turn shape, Punch Out), **Search**, **Transit** (Follow, or plan
and sail it as a passage), **Go-To** and **Waypoints**. A tab only chooses what the card shows;
**Draw** in the card's head arms the chart for it, so a click to look at the chart is never a
point added to a plan. A tab with nothing drawn yet arms itself (Waypoints never does: a click
there adds a waypoint); **Esc**, Add to plan, Follow, Sail passage and Go put the chart back to
panning, and while it draws the chart says so (*DRAWING SURVEY PATTERN · ESC TO STOP*).
**Route rules** under every tab is what every behavior routes by - Min depth, Water, Buffer,
Open water, Channel first, Natural channels, Channel rocks, the chart features - and the only copy: the command bar no longer
repeats Buffer or Min depth, and the speeds are on the Engineering card (2026-12-24). **Waypoints and end of plan**, under every tab after Route
rules (2026-10-14, Andy: "Move waypoint approach and arrival status and end of plan to the Path
Planning card"), holds what the command bar did: the arrival radius (Arrival m), the approach
radius (Approach m) and the End of plan; it folds to one line like Route rules. **The two radii
are the vessel's own until one is typed** (2026-11-30, Andy's defaults: 2 m each on the small-class
boat and BEN, 4 m each on both DriX variants): a radius typed - even the number the field already
shows - stays with the plan whatever the
vessel (a 0 is held to the field's minimum, as 80 is to 50), emptying the field puts the vessel's
back, and a radius left untyped follows a vessel switch - and a console restarted with the vessel's
file changed - though a field you are typing in when a vessel arrives, or a plan loads, is left as you
have it until you leave it. A plan saved before this reads the numbers a default ever wrote (the page's 2 m / 1 m,
a vessel file's old values, any vessel's own now) as the vessel's, and any other number as typed.
A larger approach radius changes leg sooner, so it cuts each corner wider; a station-keeping vessel
drifts that far (never less than 2 m) before she re-approaches, so a hold point the console
chooses - the end of a Go-To, a return home or a plan, or a wait point - is chosen with that much
more clear water round it, measured from the edge of the circle she holds in (in calm water 10 m
on the DriX, 8 m on the small-class boat and BEN, where it was 6 m; a wait point, judged as if in a
set of at least 1 m/s, 24 m and 22 m, where it was 20 m); so is the point her routed
way back goes to when she is set off a station - but where no point near it has that much, she is
brought back to one with the margin measured from the point, as before, and the console says SET
OFF STATION IN TIGHT WATER (refused, she was left drifting with the way off); the mission card's
hold line names that circle; and an eased
turn is offered only where its settle length is four times the radius (at the new defaults: never
on the small-class boat or BEN, on the DriX from 8 kn) - the Ease note and the Survey tab's Speeds,
lead and turns line, folded, say NOT ATTEMPTED where it is not; type a smaller one to get it back, or, where
even the least the field takes (0.5 m) is too wide at that turn speed, the faster turn speed the note names. An End of plan
picked is kept until the console reports it: the console's echo of the old one, every frame
until the save lands, used to put the old one back - picked in the controls window, the pick was
lost. The plan as a whole (waypoints, length, CLR PLAN) is the card's foot. The WPT / SURV / BND /
SRCH / TRAN buttons are gone. **Folded to start (2026-11-21, Andy: "Review the path planning panel
and try to make it more clear and user friendly"):** both shared sections start folded to one line
that names their values - Route rules reads *min 2 m · buffer 5 m · water auto · transit 7 kn ·
no-wake 5 kn* - and a click on the title opens one; a fold set by hand is kept in this browser.
Open, the rows below say the same, so the line is not shown. Every tab's own buttons (Punch Out,
Add to plan, Go, Follow, Plan passage) run the card's width, and the fields are wide enough to show
what they hold. **The readouts** - what a tab's drawing works out to: a survey's lines, line length
and width; a search route's waypoints and length; a transit's or passage's points, length and time;
a Go-To's bearing and range and time; the plan's waypoints, lines and length - sit in ONE strip per
tab, a caption over each value, so they no longer read as more rows to set. Search's waypoint count
is captioned **Route** (it said Legs, under the Legs setting). `tests/path_card.js`. **A gray note
only when it adds something**: a note that only repeated its control - "lead: none" under two
zeros, "turns: arc" under Arc, "all three at 7 kn" under selectors saying 7, the Area row's "Press
Draw..." under the Survey switch's own note - is written empty and takes no room. A lead set still
says the run it adds, Eased its spiral (or, on a hull that cannot ease, NOT AVAILABLE in amber); the
speed note says what the knots are - commanded through the water or, on the DriX and BEN, ordered
over the ground - and names any speed its selector cannot show. `tests/path_card.js` 12, `tests/speed_knots.js` 3b-3d. **The Survey tab in three
sections**, headed and folding like Route rules: **Pattern** (the switch, Align, Inverted, Spacing,
Direction, the readouts, the Area and Max depth), **Lead and turns** (Lead in/out,
Turn shape - set for a hull and a sensor, then mostly left, so it starts FOLDED to one
line naming each: "lead none · arc turns", an eased turn the hull cannot
fly said NOT AVAILABLE there; it held Survey kn and Turn kn until 2026-12-24, when the speeds went
to the Engineering card) and **Survey window** (Start, Duration h, the water strip). Punch Out,
Add to plan, what they report and the Plan B note stay outside them: no fold hides what the punch
says. A fold set by hand is kept in that browser. `tests/path_card.js` 13. **The survey rows in
words**: each row's line read "⏸⚠2L(+2) 668m"; it now says "⏸ hold · ⚠ water fell · 2 lines +2
deferred · 668 m" (and "3/6 run" or "✓ done" once she has run some), wrapping onto a second line -
only between parts - rather than being cut off. `tests/survey_table.js` 30b. **Larger type**: every
size on the card is one px larger (captions 8.5, labels 10, notes 10.5, values and fields 12), and
the card is 264 px wide (236 before) so the rows that fitted still fit; the ROC card's default spot
moved with it (left 292 px, 14 px clear). The head's, the Area row's and the plan foot's buttons size
to their words. `tests/path_card.js` 14. **Section titles that stand out** (2026-11-21, Andy: "the
new drop down section titles should be larger, and more colorful with distinct separator lines"):
every folding section's title - Route rules, Waypoints and end of plan, the Survey tab's three - is
12 px, bold and light blue (the track color), over a light blue line; the folded line under it stays
plain. `tests/path_card.js` 15. **The Survey card (2026-12-26, Andy: "Perhaps survey functionality
should be separate card from other path planning. Go to, transit and passage belong together"):** the
Survey, Search and Waypoints tabs stand on a card of their own, `SURV` on the button column showing and
hiding it, and the Path planning card keeps Transit, Passage and Go-To with Route rules, Waypoints and
end of plan and the plan's foot. Each card has its own Draw and fold and shows the tab last chosen on
it; the chart draws for the tab chosen last on either. The Survey tab is laid out in the order it is
worked - **1 Area**, **2 Lines** (Lead and turns under it), **3 Limits** (the Survey window under it),
then **4 Punch Out** and **5 Add to plan**, and the surveys in the plan last - and its Limits section
names the Min depth and the Buffer in force and the card they are set on. The Survey
card opens at the chart's left edge and the Path planning card to its right. Every
control kept its id and nothing changed in what a control does. `tests/path_card.js` 1f-1g, 2h-2j, 13,
14b; `tests/nogo_key.js` 6. **The Kind row (2026-12-26):** the Survey card's tab row is
`Kind: Bounded | Pattern | Search` - one press where it was a Survey tab and a switch inside it - and
Waypoints is a button on the card's head that goes back to what the card showed before (`surveyKind`,
`surveyKindNow`, `surveyWptToggle`, `tests/path_card.js` 1h-1m). While Search or Waypoints shows, the
survey's own kind is outlined: that press only goes back, where the other one changes the kind and,
with an area closed, drops a Punch Out (`renderSurveyKind`, 1n-1p, 14c; that a plan load writes the row,
`tests/plan_save.js` 5b2). **The steps strip (2026-12-26):** at the top of the Survey tab, the six
steps of a survey - Area, Lines, Limits, Punch Out, Add to plan, Upload - each ticked when done, the
one to take next lit, with one sentence and one button that presses the card's own control for it
(Draw, Punch Out, Add to plan, Upload, Start, or Tile for an area too large for one tank). It says
why a button cannot be pressed, the click a drawing waits for, and the lines run while she is under
way. `static/js/surveysteps.js`, `surveyStepsNow`, `renderSurveySteps`, `surveyStepAct`,
`tests/survey_steps.js`. **The survey speed on the card (2026-12-27):** **Survey kn** stands in the Limits
section under Max depth, and it is the same setting as the Engineering card's - set it on either card
and both show it. It is one speed for every survey in the plan, and it is live: a change orders the
lines she is running and works out the pattern on the card again, so while she is under way on the
survey a note under the field says so (`SPEED_SELECTS`, `updateSpeedNote`, `surveySpeedSay`;
`tests/speed_knots.js` 3e-3g, `tests/path_card.js` 13c, `tests/survey_steps.js` 3e, 4f and 5e).
**The RTH reserve (2026-12-28):** **RTH reserve %**, in the same section, is what she is to have left on
arrival home: 5 to 50% of the tank, 20 until it is changed, kept with the plan (`reserve_pct`). The RTH
point, the alert out of range, the passage planner's legs, the tiles and the preflight all keep it back,
and none has a figure of its own. It is live. The line under it says where the RTH point is now, a change
that would send her home at once or put home out of range is asked about first, and a changed point is
watched afresh. Tiles cut with another reserve are named on the Tiles card (`RESERVE`, `reservePctNow`,
`setReserve`, `plan_reserve_pct`; `tests/rth_reserve.js`, `tests/tile_card.js` 12u and 12v).
**The card through a reload (2026-12-27):** a pattern that is not in the plan yet is kept on the console,
so a reload of the page or a restart of the console brings the Survey card back as it was left - the
pattern, its settings, the runs struck off and its Punch Out - and a note says so. The punch comes back
only where nothing it was cut by has changed (the vessel, Min depth, Buffer, the leads, a speed, a
checkbox under Route rules ...). Otherwise the pattern comes back without it, the note names what
changed, and Add to plan is refused until Punch Out is pressed again. Only the window in charge keeps its
card, and a pattern drawn in a window is never replaced by the console's older copy. Not kept: one
corner on its own, and a search pattern not yet added. The console holds it beside the plan, not in it
(`mission.json.card.json` and `mission.json.card-punch.json`, `GET`/`POST /api/card`); nothing she sails
is read from it. A console that has just started has no water level until its tide station is read, and
a punch is kept while it waits and judged by that first reading (`static/js/cardkeep.js`, `cardTick`,
`cardPutBack`, `levelBeforeRead`, `save_card`; `tests/card_keep.js`, `tests/card_store.py`; operations
manual 9.8.3).

1. **Plan** — on the **Survey card**: **Waypoints** on its head to drop/remove
   waypoints, or **Pattern** on its **Kind** row (the default; **Bounded** fills an area
   instead, below) for a **CAMP-style 3-click survey pattern**: press
   **Draw**, then click the start corner, the opposite (diagonal)
   corner, then a third point that sets the **line spacing** (distance from the
   start) and **orientation** (its bearing). Parallel lines fill the box
   automatically as a boustrophedon (lawnmower) route — the line *count* is
   derived from width ÷ spacing, not entered by hand. All three control points
   stay draggable and the pattern regenerates live, and the **crosshair grip at the
   center moves the whole pattern** — every anchor by one delta, so shape, spacing and
   direction are preserved exactly. An alignment option
   (start / center / finish) positions the leftover margin. Both **Spacing** and
   **Direction** are editable fields — type a value to force the spacing or rotate
   the whole pattern to a bearing.

   **Until you set the spacing, it is 3 × the shallowest charted depth in the box** (or in the
   area, Bounded): the shallowest sounding or depth contour charted inside it, and a depth
   band's lower limit only where it has neither. Depths are as charted (at datum, no tide), and
   water the punch would not keep is not counted (shallower than its floor, which is the hull's or
   the survey's Min depth if deeper, or past its Max depth). Two clicks lay the box, and its
   lines move to that spacing as soon as the chart answers. An area's lines start at 5 m until it
   does. The note under **Spacing** says the depth, whether it is a sounding, a contour or a band,
   and the floor it was read against. When there is nothing to read, it says why: nothing charted,
   a read that failed, or part of the water with no chart. The spacing is then left as it was,
   and the note asks you to set it. Placing C, dragging it or typing a Spacing makes the spacing
   yours, and the default never moves it again. While it is still the default, dragging A, B, the
   grip or an area's corner, switching Bounded or typing a Direction reads the water again. A
   Punch Out that lands first stands, and the note says what the default would have been. The
   read takes the keep-out model's features where they cover the water, else an extract of the
   water's own box, waited as long as any chart read of that box; it never changes the model.
   `tests/depth_spacing.js`.

   **Auto or Manual, for the spacing and for the direction.** Two small switches sit beside the
   fields. For **Spacing**, Auto is the default above and Manual is your own figure; typing a
   Spacing or placing C chooses Manual, and pressing Auto goes back to the default. For
   **Direction**, **Shortest** turns a bounded area's lines to the direction with the shortest
   total path, and Manual leaves the direction yours.

   The line it takes to cover an area is about the same whichever way the lines run. The number
   of turns, the hops between the stretches of water the chart cuts the lines into, and the
   water lost at the line ends are not, and in an irregular area they are often several percent
   of the survey. Shortest measures every whole degree: it lays the lines, cuts them where Punch
   Out would, orders them as the vessel flies them, and adds up lines, turns and hops. Water a
   direction leaves uncovered is counted against it at twice the line it would take to cover it,
   so a direction cannot win by covering less. The note under Direction gives the direction
   found, its path and coverage, and what it replaced. The figures are an estimate for comparing
   directions; Punch Out makes the plan. Shortest stands until you choose Manual: it is searched
   again when the area or the spacing changes, and a direction you type yourself is left alone.
   It applies to a Bounded survey only, since a three-click box changes shape with its direction.
   The method follows the coverage planning literature (Choset 2000; Huang 2001; Galceran and
   Carreras 2013; cited in full in the technical manual, 8.3). `static/js/linedirection.js`,
   `tests/line_direction.js`.

   `Add to plan` commits the lines + waypoints. Set the
   arrival and approach radii and **completion** (the End of plan, below) under the card's
   **Waypoints and end of plan**, and the transit speed (whole knots, the hull's own range) under
   Route rules. The plan persists server-side (`mission.json`). Reads and writes are locked and
   retried; a file that is there but cannot be read as a plan is refused rather than treated as
   empty (a corrupt one is copied aside as `mission.json.corrupt-*`); and each change to the
   plan's geometry keeps the previous plan as `mission.json.bak1`..`bak5`. A live speed command
   never writes the file - the commanded speed is the vessel's. **The file is written compactly**
   (2026-12-11): no indent and no spaces, which Python's fast encoder writes - a plan of 200
   imported areas took 7.5 s to save indented. Open it in any JSON viewer to read it; a plan
   written the old way still loads. **And it is on the disk before it replaces the plan kept**
   (os.fsync), as the area list, ports, comms settings, ROC registry, a compressed recording and
   the chart catalog are: a power cut cannot leave one of them empty (`tests/durable_writes.py`).
   A plan save's record in the session recording carries a corner count for each survey bounded
   by an imported area, not the corners - they are in the area list.

   **The backups turn only after the new plan is written** (the review of 2026-11-29). They used
   to turn first, so each save refused while another program held `mission.json` pushed one
   more plan out of the history, and a backup slot that would not move lost the plan it was to
   keep while the save answered as kept. Each move is retried now; a slot that still will not
   move stops the turn there, and the plan replaced is kept as `mission.json.kept-<time>-<pid>`.
   **The other settings files are kept the same way:** a `ports.json`, `roc_config.json`,
   `comms_config.json` or area list (`mission.json.areas.json`, `.areas-state.json`) that is
   there but does not read is copied aside as `<file>.corrupt-<hash>` before the next save can
   write over it (an empty one holds nothing to keep: it is said, never copied), and it is said -
   in the console's output, or for the area list in the page's banner. A list or a field of the
   wrong type is read as none or as its default, said, and the file kept the same way before the
   next save writes it without them; one in the wrong shape no longer stops the console starting.
   An area import whose state cannot be written puts the list it replaced back.

   **A save is checked, and it is said when it is not kept.** A body posted as the plan that is
   not one - no waypoint list, a position that is not a position, a negative buffer - is refused
   in words and writes nothing (an explicitly empty plan, CLR PLAN, is still saved). The plan
   carries a **revision**: every save bumps it and the page sends back the one it holds, so a
   page whose copy is older than the plan on disk - another tab, or a window left open - is
   refused rather than writing over the newer plan, and it says **PLAN NOT SAVED** and stops
   saving until it is reloaded or TAKE OVER loads the plan again. Any other failed save is sent again
   every 5 s. While a save is not kept a red **PLAN NOT SAVED** pill and a bar on the ALERTS card stand.
   A save whose answer was lost is told from another window's by the name each save carries (`save_id`).
   A press that would discard work on the Survey card asks first and names what goes: Reset over a punch or
   an edit, the Area row's Clear and a one-area import over a punch or an area nothing else holds, an edit
   whose own area would replace such an area, and CLR PLAN (`cardLoses`, `tests/boundary_file.js` 10-10d). A page that could not LOAD the plan - the console still starting, the file locked for a
   moment - saves nothing until it has, says **PLAN NOT LOADED**, and tries again every 3 s, so an
   empty page can never be saved over a real plan. And what destroys work asks first even in the
   simulator, where every other confirmation answers itself: **Reset**, **CLR PLAN** (naming what it
   deletes) and dropping a held survey's remainder. And every request the console serves answers: an error in any of them is a 500 in
   words, never a dropped connection with nothing in the session log.

   **Chart source (`SRC`).** The ENC's answer to a paper chart's title block, as a
   card: **every cell in view, one row each** (broadest scale first, usage band
   spelled out), with the cell the vessel is actually in marked and named — where
   scales overlap it is the **largest-scale** cell covering the vessel, the sheet
   you are bound to navigate by. Then the **usage band**, the **chart datum** with the *live* water-level
   correction being applied, and WGS 84 / Mercator. It states the **sounding units
   on both sides**, because they differ: the chart image prints **feet**, while the
   ENC data and every depth the console computes — including this vessel's
   draft-derived nogo floor — are **meters**. Below that, the part a printed title
   block can't give you: the IHO **zone of confidence under the vessel right now**,
   with the **survey dates** and source behind it, read from the chart's own
   `M_QUAL` polygons and re-evaluated as the vessel moves. It matters — the DriX
   operating area at Lewes returns a mix of ZOC B and **ZOC D** (the lowest
   confidence class), and the card flags the poor ones in amber as you enter them. Where NOAA does
   not answer whole for the water she is in - its chart-cell or confidence query fails - the card
   says which and asks again every 30 s (2026-10-17: it had kept the empty answer for as long as she
   stayed there).

   **Units (METRIC / SAE).** A pill on the top bar switches the display
   units (2026-10-17; it was the DIST pill, km / nm): **METRIC** reads every **long**
   distance — route lengths, distance remaining, HOME range, station distances — in
   **kilometers** and fuel in **liters**; **SAE** reads them in **nautical miles** and
   **US gallons** (persisted, both windows; a choice saved before carries over).
   Display only: every stored and transmitted value stays metric. Deliberately
   outside it: short distances (spacing, buffers, depths, the LINES table) always
   read meters, chart tiles print feet as charted, the AIS card always reads nm,
   and a battery reads volts.

   **Times of day read HH:mm:ss** (2026-11-29), 24-hour, in this computer's time,
   on every card, banner, tooltip and selector. The weekday is added where the day
   matters ("Fri 14:05:09": a survey's start, a wait, a tide low, the surge peak), and
   the date where it is a record ("2026-11-29 14:05:09": a history row's tooltip, the
   Survey window's folded line). A UTC time says so with **Z** (the TIME pill's second
   clock, and an AIS ETA, broadcast in UTC: "05-15 14:00:00Z"). The Survey window's
   **Start** is typed the same way, 24-hour, `YYYY-MM-DD HH:mm:ss` (2026-11-29: the
   browser's own date-time field drew 12-hour with AM/PM on an English (US) browser).
   The seconds may be left off; a time that does not read changes nothing - the field
   goes back to the start that stands and a note says what was not read. Durations keep their own forms ("1 h 09 min", "3m 05s"). One formatter
   (`clockHMS`, with `surgeWhen` and `dateHMS`), `tests/clock_hms.js`.

   **The line tip.** Hold the pointer over the survey line she is running and a tip beside it gives the
   time and the distance to that line's end (`line 3 end · ~4m 38s · 1000 m @ 7.0 kn`). Over the transit
   she is on it gives them to the transit's end: the route's last waypoint for a Go-To, a
   Return-to-Home or a Transit (`transit end · ~6m 29s · 1.20 km @ 6.0 kn`), and in a survey - the
   approach, a hop to the next coverage region, a long leg between two lines - the start of the next
   line, which it names (`transit to line 4 · ...`). The time is at her speed over the ground, or at
   the plan's speed for that leg while she is stopped, and the tip says which. Only the line or the
   transit under way speaks: not a turn, not a leg still to come, not a plan staged behind the run in
   progress (`updateLineTip`, `transitStretch`, `tests/survey_transit_roles.js` 19-19j).

   **The Lines card (`LINES`).** A per-survey-line table: each line's length, its
   planned time at the plan speed, and the actual time once flown (actuals accrue
   while the survey runs and land in the session log, with the turns timed as their
   own components — and, since 2026-09-25, the **transits** too: every gap between
   lines that is not a reversal, the hop to the next coverage region, has its own row
   with the committed route's meters, a plan at the transit speed and the clocked actual,
   and the transit and RTH rows carry their actuals once flown). **A line is the line you drew**: when Punch Out cuts one around a
   keep-out, it stays one row, read as its parts with the gap between them
   (`833 + 1115 (392 m gap)`), and the chart's labels, the turn table, the survey
   card's line count and spacing, and every "line N of M" count it the same way. Above and below the table sit the **transit and RTH rows**:
   the **ENC-routed** time and distance from the boat to line 1, and from the last
   line back home — routed by the same planner every behavior flies (keep-outs +
   the keep-right channel lane), because at this console's home water the straight
   line to the survey area crosses land and a straight-line "estimate" would be a
   different route's time. Each row degrades alone and honestly: no fix, no
   transit row; no home, no RTH row; planner refusal, the refusal itself in the
   row ("unroutable — the target sits in land"); nogo not loaded, the figure
   marked **direct**. A plan-speed change re-times both rows instantly from the
   cached routed distance — no re-route — and the transit row stays **live during
   the run**, re-routing once per 50 m of real motion as the boat closes on line 1.
   The RTH row's actual is the return from the LAST line she ran, and only that (the review of
   2026-11-29: an RTH flown before the survey, or one broken off and the survey taken up again,
   was added in). **The table is updated in place**: a telemetry frame rewrites only the figures
   that changed — a line's clock, the highlight on the line under way, the transit
   rows — so a tooltip, a selection and the scroll position survive the run (it
   used to be rebuilt four times a second). It is built afresh only when the plan,
   its leads or its number of turns change.

   **The chart menu + the measuring tool (right-click).** Right-clicking the chart
   opens the **point commands** — its header names the position you clicked:
   **Measure distance**, **Go-To here**, **Set Home here**, **Spawn here**,
   **Copy position** — and, only while a run is PAUSED, **Resume from here** (see
   *Resume from here* under the run controls). Go-To, Set Home and Spawn are **no longer on the command bar**;
   each was a two-step control (arm a button, then click the chart) and the menu
   already carries the point. It is a shortcut past the arming *step*, never past the
   arm *gate*: every row asks the console's own predicate — `canCommand()` (armed, no
   E-STOP), `canSetHome()` (a live link), `canSpawn()` (simulator only) — and says why
   beside the row when it is closed (`arm first`, `no link`, `sim only`), so each rule
   still exists exactly once. **Set Home moves HOME to the clicked point** — `set_home`
   takes an explicit lat/lon (validated numeric and on the globe — which rejects `inf` and
   `NaN` too, since every comparison against them is false) or, given none,
   still captures the vessel's own live fix with both its stale-telemetry guards intact.
   **Because RTH *drives* to HOME, the client tests the chosen point against the same
   keep-out model every behavior routes by and WARNS on the banner** when it is not water
   the vessel can sit in — it widens the ENC extract to cover the point first, so a distant
   home can't read as "clear" merely because nothing is loaded near it. It warns rather
   than refuses: the point you picked is the point you asked for, and RTH still refuses a
   route it cannot plan. **The test is the hold-point test a return is planned with, and it
   warns for tight water too (2026-12-06):** a return holds her *off* a HOME inside a
   keep-out, or in clear water too tight to hold in, at the nearest clear water within
   max(150 m, 20 x the buffer) of it, and the test refuses a HOME with no such water inside
   that reach. The banner says which of the two the test makes of the point, and why (what
   the point sits in, or how little clear water it has): `would hold her N m off it, at the
   nearest clear water, if it finds a route to that water`, or `would be REFUSED`. **It tests
   the point, not the way to it (2026-12-06):** the nearest clear water is the nearest to the
   *point*, and a return then needs a route to it from wherever she is when she returns - the
   water of a basin behind a lock, or of a lagoon not joined to hers at the buffer, has none,
   and the return is refused there (`no clear route to the target`). Set Home does not look for
   that route: it is the slow part of a plan (a refusal runs the whole search, 18 to 20 s
   measured on a closed lagoon), and where it would start is not known until she returns. So a
   HOME held off is said with that condition, and one left where it is is said plainly set,
   which promises no route either (`tests/measure_tool.js` 15b8). With survey lines on the
   plan, the Survey lines table, while it is open, plans the way home from the plan's last
   waypoint in its RTH row and shows a refusal there. The Set Home test is
   judged in the model a return would be planned in at that moment: the chart, **the
   vessels not under way that AIS reports round the point**, the hold radius and the set
   she is in. The vessels are read for this test as a return's plan reads them, before the
   point is sent (one read, 4 s at most), so for a HOME inside the clear water kept round a
   ship moored, at anchor or stopped the banner says what a return would do about her: hold
   her off it, or refuse it where the ship leaves no clear water in reach (deep inside the
   watch circle of one at anchor, say). It names the ship, unless the point also lies in a
   charted keep-out area, which is named in her place. A HOME just outside that water, with
   too little room to hold in, is said as too tight to hold in, as it is beside any keep-out.
   A vessel under way is not counted (the
   guard answers her), and an AIS feed that does not answer leaves the chart alone, which is
   all a return planned at that moment would have. **The vessels are counted at any distance
   from her (2026-12-06).** From more than 50 km the way home is a passage (or is refused,
   where none can be planned), and a passage section's end is now tested in the model its
   route is laid in - the vessels not under way included - as a drawn transit's last point
   is; both were tested against the chart alone, so for a HOME that far the vessels were
   neither read nor counted. And a return whose chart read has to be widened (53 to 65 s on
   the live checks), or read out to an approach's end, now reads the vessels again before it
   plans again, along the route that read covers (where the feed answers: a read made again
   that gets no answer leaves the first): it planned again with the vessels it had read
   first, and counted none of them once that read was over 40 s old. One difference
   stays: a passage tests a section's end at the lowest water predicted while she sails it,
   where this test takes the water now (`tests/measure_tool.js` 15b7-15b7f,
   `tests/chart_box.js` 10b-10k, `tests/ais_keepout.js` M10-M11, `tests/route_worker.js` 3c).
   Before,
   the test asked only whether the point lay inside a keep-out, so the banner said
   `may be REFUSED` of a HOME the return merely holds her off, and nothing of one in tight
   water or beside a moored ship. A point that could not be checked (the keep-out model not
   loaded, or the chart not read over it) still says so, and that a return `may be REFUSED`.
   **Measure** is click → move → click: the leg follows the
   pointer and the reading — **distance and true bearing** — is drawn **along the
   line**, rotated to it and flipped so it never reads upside-down. Distance goes
   through the same `fmtDist()` as every other long distance, so a measurement follows
   the units pill. Legs accumulate until cleared; `Esc` peels one layer at a time
   (menu → half-drawn leg → all measurements → the tool), and **dragging still pans**.
   Drawn in **magenta** — S-52's color for the mariner's own information, and the one
   chart color this console had not spent — because a measurement is an *annotation*:
   it is never uploaded, saved to the mission, sent to the vessel, or logged. (Since
   2026-11-20 what she has *run* of a survey line is magenta too: what she has driven,
   never what she will.)

   **A return round a headland (2026-12-29).** A Go-To, a return or a transit leg looks for a way
   round what is in its way in regions about her and the target, the widest 8.1 km beyond the two,
   and each search is bounded by a cap on its work. On a return from a survey north of a cape to a
   harbor south of it (23 km in a straight line, 37 km by water) the way round the point lay inside
   the widest region, but with a wide sea on her side of the cape the cap ended every search before
   it got there. The return was refused as `every path crosses water shallower than 3.1 m`, and
   refused again with HOME moved, as the banner advised. Where the cap ends the widest region's
   search, the region is now searched again on a coarser grid (1,000 cells a side, then 500), where
   the same cap covers four times the water, and what that finds is refined leg by leg like any wide
   route. Both returns, replayed on the chart of that water, are routed home round the point in
   about 6 s. A search that found its way, or ran to its end with none, is not asked again, so a
   route found before is found as it was. A refusal now says what is known, `the straight line
   crosses <what>, and no way round it was found`: the search looks within its regions, and a way
   may lie beyond them. The RTH's advice for it starts with a Go-To to a point on the way home, then
   moving HOME (`tests/wide_search.js`).

   **Search patterns.** The card's **Search** tab generates a canned search route (à la CCOM's
   Project 11 `track_patterns`): **Expanding box**, **Sector**, or **Parallel /
   creeping-line**. Click a datum, tune the params (leg / radius / spacing /
   heading / turn), and `Add to plan`. Legs clip to the nogo zones just like a
   survey (cyan kept / amber routed-around / red blocked) - and since 2026-12-06 round every vessel
   not under way in the AIS feed, as a punch's lines do, the hops between the pieces routed round her
   too; the waypoint count says how many, or that a stale feed clipped round none.

   **A preview never looks like the route.** A pattern not yet added to the plan - a survey
   before or after Punch Out, a search - is drawn **cyan** and labeled **PREVIEW — not in
   plan** on the chart. **Green** is only ever the route uploaded to the boat, and the committed
   plan's lines are **yellow** with their L# labels. (A punched preview used to be green, the same
   green as the route under way.) What she has **run** of a line turns **magenta** - each stretch as
   she runs it, and a done line (90% of it run, the table's ✓) magenta whole - and it holds through a
   refresh and a console restart, which drop the blue trail.

   **Punch Out (chart-feature clipping).** Draw a survey rectangle, set the survey
   **depth window** (Min depth, optional Max — blank surveys deep water), and click
   **Punch Out**: the console trims every survey line to safe water using the same
   **nogo model** every behavior avoids — off land / shoreline / **piers & docks**,
   outside the depth window, clear of fixed aids, hazards and (optionally)
   vessels the AIS shows **not under way** at punch time (since 4 November; counted on the
   summary, skipped with a said reason on a stale feed), and (optionally)
   dredged/restricted areas, each expanded by the keep-clear **Buffer**. The buffer
   and the enforce toggles are **shared** (edit the buffer under the Path planning card's
   **Route rules**, shown on every tab); lowering it (to ~1.5–2 m) lets the small boat thread a
   tight marina. The buffer can never drop **below the active vessel's own**
   `planning.nogo_buffer_m` — a plan saved against a small boat must not quietly narrow
   a bigger one's clearance.

   **A survey area wider than one chart read is read in boxes (2026-12-21).** One chart read
   covers 2.0° on a side at most, and Punch Out reads the survey's box joined to the water the
   keep-out model already holds. Where that read would be too wide - the area itself, or an
   area offshore punched from the dock - Punch Out now reads the chart over the survey area in
   boxes of 2.0° or less, for that punch alone, and trims every line against every box by the
   rules of any punch. A feature across a seam counts once. The keep-out model is left as it
   is. It reads four boxes at most (an area up to 4.0° × 4.0° or 8.0° × 2.0°); a box never read
   before is up to 81 tiles and can take up to about two hours, and every tile is kept. A box
   that cannot be read ends the punch with the lines NOT trimmed, as any failed chart read
   does, and the line under the card keeps saying NOT TRIMMED and what to do while the drawing
   lies there. An area of more than four boxes is not read: split it. Lines that run through
   squares the boxes could not read are counted and placed in one banner, TRIMMED IN PART. A
   survey added without a punch whose lines span more than 2.0° says **⚠ not trimmed** on its
   row, and Upload refuses it before anything is read or sent. Upload itself still reads the
   keep-out model as one box over the vessel and the plan it sends, so a plan wider than 2.0°
   is refused there for its size, trimmed or not (`static/js/punchboxes.js`,
   `punchChartOwn`, `tests/punch_boxes.js`; operations manual 9.5.9, technical manual 8.3.7).

   **A survey area too large for one tank is cut into tiles (2026-12-21).** A large survey met
   the console's 20,000-waypoint limit at Upload, and no single plan of it could be flown on one
   tank in any case. The Area row's **Tile** cuts the bounded area on the card into the fewest
   tiles she can each leave HOME for, survey and come home from on one tank or charge: the
   lines at the Survey speed, a half turn per line, and the way out from HOME and back, with the
   RTH reserve (20% unless set) kept on arrival and 10% more in hand; 600 lines and about half the waypoint
   limit at most per tile; 200 tiles at most. The tiles are larger near HOME: each band of whole
   lines is as high as the square that fills a tank at its distance from HOME, and each tile of a
   band runs as far as one sortie reaches, so all but a band's last burn a full sortie. The cuts lie along the survey lines, in bands of
   whole lines, and across them where that makes fewer tiles or a band is still too long: a
   tile is a rectangle laid to the lines. **Each tile keeps the line direction it was cut at**
   (`tile.dir`): its lines are laid at it when it comes onto the card, so they run along its
   sides, and Shortest does not turn them. With Shortest on, every tile loaded had been
   searched again and turned a degree or two off its own sides, and an area tiled while the
   search ran was cut along lines the search then turned away. Tile is now refused while the
   search runs. It asks first. The tiles are
   listed on the Tiles card, and only there since 2026-12-24 (an area of a list is replaced by its
   tiles where it stood, and the list under the Area row shows the areas that are not tiles), in
   the shortest run from HOME, and are moved, shown or removed from that card. They are numbered in the order they are listed (row 1 is
   tile 1), and each tile's number is written on the chart in the middle of the tile. **An arrow joins
   each tile to the tile listed next**, so the order of the sorties can be read off the chart
   (`tileRunLeg`, drawn by `drawAreaList`). **A tile is sized for the HOME of the cut**, and carries it:
   once HOME has moved by 2% of a sortie's fuel out and back, the Tiles card says so first and
   offers **Tile again**, which cuts the area, kept in the list, afresh from the HOME of now
   (`tilesStaleNow`, `tilesAgainAsked`). **Run all tiles**, on the card, uploads and starts each
   tile by itself once she lies at HOME, armed, with the fuel for it, after a count of 60 s; a
   Stop, Pause, Hold or E-STOP turns it off, from this window or another, and it sends nothing while
   she is held on station by the guard, an escape or a Hold (`tileAutoStep`, `tileAutoTick`, `tileAutoSend`, `TILE_REST_BEHAVIORS`). A survey added from a tile is marked **⛽ new sortie**: Upload
   sends one sortie at a time and names the survey that waits, and that row's **Upload from**
   sends the next once she is home and refueled. The row's **Sortie** button sets or clears
   the mark. The figures are an estimate in still water; Punch Out makes each plan and the
   preflight at Start checks its fuel (`static/js/surveytiles.js`, `tileAreaAsked`,
   `sortieSplit`, `tests/survey_tiles.js`, `tests/pause_resume.js` 1s2-1s6; the **Tiles card** (`TILES`) lists every tile with where it
   stands and gives the one step to take next - Plan all tiles, Upload tile N, Start tile N - and opens
   by itself when an area is tiled, when a tile is on the Survey tab's card, and when the area on that
   card is too large for one sortie (its step is then Tile the area); Shortest run and Clear tiles are
   at its foot (`static/js/tilecard.js`, `tilesCardWanted`, `tileNeedCheck`,
   `tests/tile_card.js`). **Which tiles are surveyed is kept on the console**, beside the plan
   (`mission.json.coverage.json`, `GET`/`POST /api/coverage`), so every browser reads the same; a
   tile's row on the card has **Mark surveyed** and **Mark not surveyed**, asked first; **Tile again**
   offers to remove the old cut's surveys that were never flown; the same file imported again keeps
   its tiles; and **Upload** on the command bar passes the surveyed tiles by (`save_coverage`,
   `covSend`, `covLoad`, `markSurvey`, `oldCutSurveysAsked`, `sortieNext`,
   `tests/coverage_store.py`, `tests/coverage_record.js`); operations manual
   9.3.5, technical manual 8.4.6).

   **Two of the toggles DISREGARD a rule, and both start armed (2026-09-30).** The survey
   card lists six: the four it always had — *Land / shore / docks*, *Water shallower than
   floor*, *Aids & hazards*, *Dredged / restricted* — and **Shipwrecks** and **Shipping
   channels**. Both new boxes are checked on a fresh page, so nothing changes until the
   operator unchecks one, and each says so wherever it shapes a plan.
   - **Shipwrecks** unchecked drops every charted wreck — wreck points and wreck areas —
     from the keep-out model that **every** behavior shares: survey, Go-To, RTH, search
     and the guard. It only ever narrows: a wreck that *Aids & hazards* or *Land / shore /
     docks* has already switched off stays off whatever this box says, and a wreck the
     chart proves passable is counted as passed, not disregarded. The no-go row adds
     **· wrecks off**, its tooltip counts the charted wrecks the model no longer holds, a
     disregarded wreck keeps its chart symbol but loses its keep-out (a point's dashed
     circle, an area's red fill), and every punch made with it off says how many charted
     wrecks it disregarded.
   - **Shipping channels** unchecked disregards the survey's own two channel rules: a
     channel that a survey line runs all the way across is no longer cut out of the
     coverage, and the reversal turns and the line order may use channel water that no
     coverage line enters. It is **survey-only** — Go-To, RTH and transits still keep
     right in a channel — and the punch summary says *shipping-channel
     rules OFF*.

   **Charted hazards have a SIZE, not just a position.** A wreck symbol on a chart is a
   *position*: the casualty under it can be a 100 m ship, and the ENC says nothing about
   its extent or which way it lies. So wrecks, hulks, obstructions and awash rocks carry
   an intrinsic **10 m radius** (vessel-configurable via `planning.wreck_radius_m`), and
   the buffer is added on top of that as the margin it was always meant to be. Objects
   that genuinely *are* point-sized — piles, buoys, beacons — are unaffected. A sized
   hazard draws its circle on the chart, so you can see why a route swings wide.
   The radius was 50 m until 2026-10-09, when Andy set it to 10 m for all four kinds,
   wrecks and hulks included. A casualty bigger than 10 m plus the buffer is therefore
   NOT covered by the default; a vessel that wants more berth sets it in its own file.

   Where the chart gives a **sounding over** the hazard (`VALSOU`) that clears the floor
   in force by a meter — tide-corrected, the same as depth areas — the boat can pass over
   it, and the hazard is **dropped from the keep-out model entirely**. **No sounding means
   unknown**, and unknown takes the full berth rather than the benefit of the doubt.

   *That used to say "collapses back to a point", and a point in this model still carries
   the buffer — so the boat could not pass over it after all.* Andy, 2026-09-09, on a
   survey line cut in two beside a rock with **8.8 m** charted over it, on a hull drawing
   **0.12 m**: *"The avoidance maneuver circled in red for a rock on the chart is
   unnecessary."* It was. The sounding test had fired and the assumed 50 m extent had
   already collapsed to zero — but the feature stayed in the model, the 3 m buffer made it
   a dot, the dot sat 0.2 m off the line, and the clip split a 350.4 m line into 334.5 m
   plus an 8.0 m offcut. Punch Out then serviced that offcut like any other line: **77 m
   of track across 16 waypoints to collect 7.8 m of coverage**. A hazard the console has
   decided is passable is now simply not in the model.

   **A wreck, an obstruction or a rock charted as an AREA passes on the same test
   (2027-01-01, Andy: "Pass them over").** Until then every hazard area was a keep-out
   whatever was charted over it: a fish haven 400 m square with 19.8 m on it turned a
   3,000 m Go-To into 3,928 m and cut a survey line across it in two. Of the hazard areas
   in 200 cached chart tiles, 72 obstruction areas and 11 wreck areas carry a sounding,
   and 62 and 5 of them clear the small-class boat's floor (33 and 3 the DriX's). Such an
   area is now left out of the model and counted once in the tooltip's *Passed over*. Its
   red keep-out hatching goes with it and its chart symbol stays. One with less than 2 m
   over the floor is margin water for *deep water first*, over its own charted extent,
   with no berth added. Still keep-outs: an area with no sounding or one the chart calls
   doubtful, the area of a platform, an aquaculture site or a fishing facility, and every
   hazard charted as a line. The passage planner's coarse grid has its own, older rule
   (any hazard's sounding less a meter); each section is still planned against the model
   (`tests/area_soundings.js`).

   It is **still drawn on the chart** — the overlay reads the extract, not the keep-out
   model — so you can see what you are passing over, and the Nogo row's tooltip says how
   many were dropped and why. Two questions, deliberately separate: *may the vessel be
   here* is the model; *what is charted here* is the chart. Depth areas that merely *straddle* the minimum are kept (classified
   by the band's deepest edge). `CHRT` / `NOGO` show the chart features / the red nogo
   overlay. (Finger piers are charted as line features that NOAA's server returns
   empty to a naïve query — the console fetches them by object-id so they aren't
   silently missed.)

   **A charted shape with a corner that is not a position is never read as clear water.**
   Every chart corner is read before the model is built from it. A corner more than a
   degree (111 km) from both corners beside it, which are themselves close together, does
   not read either: it is not where the shape is. A shape is kept from the corners that
   read, each gap in a keep-out is covered by a circle on the two corners beside the gap,
   and the Nogo row reads `· DAMAGED` in amber. Its tooltip says how many shapes, how many
   of them are keep-outs and where the first is, and one `⚠ CHART DAMAGED` banner is raised
   for a damaged keep-out. Each circle is drawn on the `NOGO` layer with a dashed edge. The
   circle is a cover, not a bound: the water by a damaged keep-out is not known to be
   clear, so check the chart there by eye. A Punch Out over chart boxes of its own says the
   damage those boxes held, and a passage's plan how many shapes along it could not be read
   whole: the coarse grid it is planned on covers each gap too. The chart is made readable
   where it arrives, on the page and in its chart worker, so the drawing is handed the same
   corners the model is (`tests/damaged_shapes.js`, `tests/punch_boxes.js` 5f,
   `tests/passage_grid.py` 1e-1g).

   **How the plan becomes the route the boat runs.** The plan runs in the order its
   waypoints were committed, and nothing re-orders it afterwards — not Upload, not the
   boat. Five steps decide that order (the operations manual's 9.9 is the operator's
   version, the technical manual's 8.3 has the rules in full, and
   `tests/survey_order.js` pins them):

   - *The pattern.* Line 1 starts at your first click and runs square to the bearing of
     your third; every further line is one spacing further toward your second click and
     runs back the other way. So the drawn pattern is already a serpentine from the
     start corner — and **that is the order an un-punched plan commits in**, with no
     generated turns, no leads and nothing clipped by the chart. A pattern in an **area**
     (Bounded) is the exception: where the area's shape cuts a line into pieces, as an
     area of several arms does, an un-punched plan is run **cell by cell** just as Punch
     Out runs it (below), so the boat is never sent along a line from one arm to the
     next over the water outside the area. It still starts on line 1 as drawn, and a
     drawing whose lines already make one serpentine (each line one piece, overlapping
     the next) runs exactly as drawn. (2026-11-28, Andy: "The
     path planner generated lines that went outside of the intended boundary" - an area
     added without a punch had been run line by line, piece after piece.)
   - *Punch Out's order* (Boustrophedon Cellular Decomposition), so the boat never runs
     a leg straight through a punched-out area. The clipped runs are numbered across the
     pattern starting from the **outermost line on the side away from your third
     click**. That is line 1 at the start corner when the pattern fills *toward* that
     click — and the **far side of the box** when it fills *away* from it, in which case
     the survey works back toward the start corner. Where a keep-out splits lines, the
     runs on either side become separate **cells**: each is run as its own serpentine,
     always starting from its line nearest the survey's first line, and the next cell is
     whichever has a run end nearest to where the last one finished — so a cell passed
     over early is reached last, with a transit back to it. Every run after the first is
     entered at its end nearer the previous exit, and a line with no runs left (struck
     off, or clipped away whole) does not break a cell.
   - *Trimming and joining.* Every run loses half a line spacing (at least 2 m) at each
     end to give the turn room, runs under the hull's minimum survey line are dropped,
     and the lead-in / lead-out are added. Each consecutive pair is then joined: a
     **generated turn** when the next run is a reversal (headings 180° ± 50°, less than
     about four and a half spacings away, so a reversal across a missing line still gets
     one), which rolls the boat onto the next line *aligned* with its heading instead of
     pivoting hard; otherwise a straight leg if that is clear, a routed **detour** (amber)
     if not, and **red** if nothing gets through. A red *reversal* keeps the pattern out of
     the plan until it is fixed. A red hop is put to Upload's own router at once, in the
     background and a few at a time, so a Go-To or an RTH is not kept waiting behind it.
     One it routes turns amber, and one it cannot route keeps the pattern out too. One
     whose only way round leaves the chart as read is left to Upload, which reads the
     chart wider before it routes.
   - *Add to plan* **appends** (once nothing red is a reversal, and not after the water
     level has moved since Punch Out): each run's two ends, then its joining points to the
     next run. A second pattern runs after the first, in the order you added them. Editing
     never re-orders: a Waypoints-tab click adds a waypoint at the **end**, and SHIFT-deleting a
     committed line removes its two ends but **leaves the turns either side** — so the
     boat still travels that line's track, uncounted. Strike the run off *before* Add to
     plan to have the order, the turns and the transits rebuilt around the gap.
   - *Each pattern added is a survey* (2026-10-02, the first phase of sequenced surveys;
     no new controls yet). The plan lists its surveys in the order it runs them, and every
     line and every waypoint a survey put in the plan carries that survey's id. A survey's
     **number** is one past the highest the plan holds and **stays with it**: S2 is never handed
     out again in that plan, and nothing renumbers by order. Two things read the grouping. A
     gap **between two surveys is always a transit**, flown at the transit speed and timed in
     the LINES card's transit rows, however close the next survey lies. And each survey's
     reversals are judged by **its own spacing**: one plan-wide median let a tightly spaced
     survey set the scale for a wide one, so an 80 m survey added after an 8 m one had every
     reversal read as a hop and flown at the transit speed. A plan saved before this loads as
     **one survey, S1**, and is judged exactly as it was. Two patterns added before today stay
     one survey, because nothing recorded where one ended. A plan whose grouping does not hold
     (a hand-edited file, a tag naming no survey, one survey's lines split by another's) is
     flown as one survey, and the page says **PLAN LOADED AS ONE SURVEY** and why. Dragging a
     waypoint now keeps what it was: its survey, and for a turn point the fact that it is one.
   - *The survey table* (2026-10-02, the second phase of sequenced surveys). The top of the
     Survey card lists the plan's surveys **in the order they run**, one row each: the number,
     a **name** you type (shown on the chart and in the LINES card), its line count and
     coverage, and four buttons. **▲ ▼** run it a place earlier or later - its lines and every
     waypoint it put in the plan move with it, a free waypoint (one added on the Waypoints tab, a search) between two
     surveys stays between them, and Upload sends the new order. **✎** loads the survey back
     onto the card - its drawing **and its own settings**: its boundary, Max depth, leads and
     turn shape, which each survey now records at Add to plan. Punch Out, and the button reads
     **Update S*n***: it replaces that survey **where it stands**, keeping its number, name and
     place in the run. **For a survey that was punched, Update S*n* stays gray until Punch Out
     has punched the edit (2026-12-06)**, with the reason on the button and in the note under it:
     ✎ loads the drawing back with no punch on it, and an Update pressed then replaced the
     survey's clipped runs and its turns with its lines as drawn. A Punch Out that gets no chart
     for the edit (no ENC there, the chart source not reached, a read that failed) punches
     nothing, so the button stays gray - as Punch all leaves a survey it cannot punch as it was -
     and the note says what that punch found and the ways on: Punch Out again once the chart can
     be read there, with the pattern over charted water (and smaller, if the read was refused
     for its size), or Reset, which keeps the survey as it is. Once the drawing is moved, the
     note asks for Punch Out, as for any edit not yet punched: that punch found nothing of the
     water it is over now (2026-12-06). A survey that was added
     un-punched can still be updated as drawn. Reset cancels. **✕** deletes the survey (it asks; the others keep their
     numbers and order, and the plan as it was is kept as `mission.json.bak1`). The buffer, the
     three speeds, End of plan and Min depth stay **plan-wide** - Min depth is the routing floor
     every behavior and the guard use. Click a row to have the card's Spacing, Direction, Line
     len and Lines describe that survey; a plan of surveys at different headings used to read
     blank there. A survey added before 2 October has no recorded drawing, so its ✎ is grayed:
     draw it again and delete the old one. On the chart each survey is labeled at its first
     line ("S2 Rye ledge"; cyan, "editing", while ✎ has it), and the LINES card puts a heading
     with the survey's own plan and actual times in front of each survey's lines when there is
     more than one.
   - *Running the surveys* (2026-10-02, phase 3a). Click a row and it shows four more
     buttons. **Go-To** runs the survey: one press uploads the plan *from* that survey on - the
     approach routed from the boat to its first line, then its lines and everything after it - and
     starts it, as **Upload from** and **Start** would (since 2026-12-01: it used to send her only
     to the survey's first waypoint, where a Go-To ends, and End of plan RTH took her home from
     there). Start's question comes first, and Upload's gates stand: she must be at rest, holding or
     paused, and with the survey's Hold on she waits at its start for Continue. **Upload from** uploads the plan *from* that survey on - it and everything after it,
     the approach routed from the boat; the surveys before it are left out, and the banner says
     so. **Invert** punches the survey again with the whole pattern run in reverse - entered at the far
     end of its last line, the last line first and each line the other way - and puts it back where it
     stands (it then reads **Forwards**); the card's own **Inverted** box does the same for a
     drawing - a punch on the card is made again when it changes, and a drawing added without a
     punch is inverted too - and it is one of the settings each survey records. **The drawing shows
     the way it will be run**, before a punch and after one: a solid ring where she starts, a dashed
     ring where she ends, an arrowhead on each line (`drawPatDirection`, `tests/survey_table.js`
     25f-25j). **Clear** forgets the survey's
     progress. **Progress**: each row reads ✓ when every line is done, **n/m** while some are,
     from what this page has seen her run ON each line - 90% of a line's coverage, leads left
     out, makes it done; it is kept in this browser and survives a reorder, a refresh and a
     re-punch over the same water. **The water each survey was cut at** is recorded at Add to
     plan, with where that level came from. Since 2026-11-07 a survey is cut at the lowest water
     predicted over its own flight (see *The water a survey is punched at*, below), so the water
     stands above that level for most of the run. The row shows ⚠ only once the level has
     **fallen** a quarter meter under it, and its tip says what that means: its lines were cut
     for deeper water than there is now. A rise is not flagged.
     **Punch all** (beside the table's heading) punches every survey with a recorded drawing
     again, each with its own settings, against the chart and the water now, and replaces each
     where it stands; a survey the punch refuses is left exactly as it was, and the banner names
     it and why - for one with no chart under it, what the punch found there (it quoted the
     card's drag hint before, 2026-12-06).
   - *A hold before a survey* (2026-10-02, phase 3b). A clicked row's **Hold: off/on** marks the
     survey held (⏸ on its row and its chart label). The vessel can only act at the END of a
     route, so **Upload splits the plan** there: it sends the plan only as far as the held
     survey's first waypoint and asks her to **loiter** at it - your End of plan setting is not
     touched - and the banner says the rest is not aboard. She waits there; nothing releases her
     by itself. The held survey's row shows **Continue S*n* ▶** once she is holding (before
     that it reads "on her way"): it uploads the plan from that survey on and starts it through
     the Start button (its question included); a later held survey splits it again. The
     end-of-plan Return-to-Home does **not** fire at a hold (it did on the first live run - she
     was sent home from the point she was told to wait at), and a guard-held resume of the way
     there still ends in the loiter. Upload from a held survey goes to its start and waits too.
     (Also fixed: with the chart model not loaded, Upload from a survey - or a split - used to
     send no route at all, and the console then flew the WHOLE saved plan.)
   - *A survey's start time and duration* (2026-11-19, the survey window, phase 1). The Survey
     tab has a **Start** (date and time, in this computer's time, typed `YYYY-MM-DD HH:mm:ss`,
     24-hour; blank = as soon as she gets there) and a **Duration h** (the survey time only, not the transit to it; blank = its own
     flight at the survey speed; 24 h at most). Under them a **tide strip** draws the water over
     the survey's window: the level at its start and its end, the change between, the low
     (marked) and the high, and, once punched, the level it is cut at (dashed). It is read when
     the start or the duration changes, at Punch Out, at ✎ and at **↻**, not as the drawing
     moves. A strip read for another drawing is drawn faint and says so. The window runs from
     the start for the **longer** of the duration and the flight, so a duration never shortens
     it, and an hour more as a margin, which the strip says (4 h from 23:30 reads to 04:30). **Punch Out** then cuts the lines at the lowest water predicted over that window, not
     from now. A survey planned at low water for a start at high water keeps the lines the high
     water allows. Both settings ride the survey (✎ puts them back).
     The boat has no clock to wait on, so **a start is kept only by the hold**: Add to plan turns
     the survey's **Hold** on when its start is later than she can be there, and says so. Upload
     sends her as far as its start, where she loiters until you press **Continue** (which says
     the start time). A start she cannot reach in time is read from her arrival and gets no hold.
     **Upload never judges a survey from its start time**: whatever it sends is flown at once,
     so a survey sent before its start (its hold turned off, or Continue pressed early) is asked
     about against the water she flies it in now, and the question names its start. Where she
     waits for the start is **the wait** (below). While its start is ahead, the water now
     does not drop the punch on the card, does not flag the survey's row, and does not price the
     hops between its lines; once the start has passed, it does all three again. The server's
     `GET /api/water/series` gives the strip its curve (the lowest of the lines' points at each
     6-minute slot, so its low is the low the punch cuts at). A second plan for the lines a
     window defers is **Plan B** (below).
   - *Which lines a survey's window flies* (2026-11-19, the survey window, phase 2: conservative,
     whole lines). With a **Start** or a **Duration** on the card, Punch Out also reads the
     **highest** water predicted over the 24 h from the window's start, and cuts each line at
     it too: that is the line's **outline**, the most of it any water ahead allows. A line is
     flown only if its cut at the window's **low** covers its outline (to half a meter), and
     only if it ends within the **Duration** on the route the punch made, its turns and the
     hops between lines at the turn speed. **Every other line is deferred whole**, never cut
     short and never flown: it is drawn **dashed lavender** at its outline, on the card and,
     after Add to plan, faint on the chart, and the survey's row counts it (**8L(+3)**) and its
     tip says why. A line the low cuts no shorter than the high does (a pier at its end, say) is
     flown in part, as before. The punch note says how many lines are deferred and why, and the
     high it outlined them at; a punch with every line deferred is refused, naming the low or
     the duration and the fixes (a start nearer high water, a longer duration, or clearing both).
     If the high cannot be read, nothing is deferred for the tide and the note says so. Deferred
     lines are **never** in the plan Upload sends: they are recorded with the survey (their ends,
     the reason and the water each needs), and striking a line stays its own act. With neither
     a Start nor a Duration, Punch Out is exactly as before.
   - *Plan B: the lines a window deferred* (2026-11-19, the survey window, phase 3; reviewed
     2026-11-20). Each line deferred for the tide gets the **water it needs**: the least level,
     on 5 cm steps up to its outline's, at which it is clear end to end, found with the same
     keep-out model and sample grid the punch cuts with (no second depth rule). A line deferred
     for the duration was clear at the level the punch was cut at, so it needs that at most:
     its need is found going **down** from the cut, to chart datum (or to the lowest water of
     the next 24 h when the tide goes under it). A line clear all the way down has no need
     found; that is recorded and said as "clear down to" that level, never as a need. The
     punch note and the row's tip say each kind. The picked row of a survey with deferred lines
     has **Plan B**: it loads just those lines onto the card as a **new** survey (the first one
     is left as it is), judged against the outline they were deferred at, with no duration, and
     sets its **Start** to the earliest start in the next 24 h whose lowest water over the
     flight covers every line's need. The earliest start is when she can be at them: after the
     plan ahead as she flies it (survey lines at the survey speed, not the transit speed) and
     after any survey waiting for a later start, plus ten minutes. The low of a start is read
     as the console's own predictions are, the six-minute slot before the start included. Then
     it punches. What the search found stays on the card's Plan B line until Reset. If no start
     gives every line its water, the start is the earliest one that gives the most of them
     theirs and the punch defers the rest whole: **Plan B** on the new survey's row plans those
     (Plan C). If no start gives any line its water, it says so and nothing can be added on
     that tide. If the flight is longer than the 24 h read, no start is searched and it says
     so. The punch judges every line again at its own low, so a line the start search was wrong
     about is deferred, never flown short. If the water cannot be read, there is no start and
     the note says so. Add to plan names it "Plan B of S3 ...", and its start turns its hold on
     as any start does.
     A Plan B is lines of **one drawing**: its channel rule is asked of the whole drawing (a
     line that ends in a fairway the drawing's other lines span stays cut out of it), its Max
     depth stays anchored at the level its first plan was cut at (the same seabed is too deep
     for both), and a geometry edit on its card (Spacing, Align, a handle, the boundary) ends
     the Plan B, said: the card is then an ordinary survey of every line drawn. Punch all and
     Invert do not put a discarded Plan B back on the empty card.
     **The record holds 2,000 deferred runs**, and a window that defers more keeps the whole
     lines that fit and SAYS the rest (the review of 2026-11-29: they were dropped from the
     record, the dashes and Plan B with no word). The punch note says how many of the lines it
     defers are too many to record (the card dashes them all until Add to plan), and the row's
     tip and Plan B how many more deferred lines were: on the plan they are not dashed, and in no
     Plan B, and the survey wants splitting to plan them. The plan carries the count as
     `deferred_cut`.
   - *The wait* (2026-11-20, the survey window, phase 4; reviewed before the merge). A held
     survey whose start is still ahead has a **Wait** button on its row. **Wait: loiter** (the
     default): Upload sends the plan as far as a **wait point** near the survey's start, and she
     holds there. It is the nearest water within 500 m of the start that holds her at the
     **lowest** water predicted there from now until a full tide (12 h 25 min) after the start,
     or the water now if that is lower: deep water first's margin over her floor where there is
     room, else clear of every depth area shoaler than her floor (a coarse band counted by its
     shallowest depth); out of navigation channels - charted, buoyed, and a river's channel at
     any floor - while Shipping channels is checked; clear of vessels the AIS feed shows there; only in water the chart was read
     over; and with room for her hold against a set of at least 1 m/s. A level that could not be
     read searches the deep tier only. Its hold disc is the one it was found with, never wider
     than the water now allows. The chart rings it in amber, "S2 waits here". If no water holds
     her, Upload is refused and nothing is sent; if the chart there could not be read, or where
     she waits could not be judged, it says so and nothing is sent (press Upload again). The banner says where she waits, the level, what was **not**
     checked (Depth or Shipping channels unchecked, no AIS answer), the fuel, and that a wait is
     watched only while a chart window supervises her. **Wait: home**: Upload sends the plan as
     far as the end of what comes before the survey, with no hold, so End of plan RTH takes her
     home to wait and be refueled. It needs End of plan RTH and a fixed home in range. If she
     would be home no sooner than she must leave (reckoned at the speeds she flies), she waits
     near its start instead, and the banner says why; with the hold off or no start ahead the
     button reads **Wait: home (off)**. With nothing before the survey, nothing is sent and the
     wait is recorded. The **fuel** at Upload: the wait at the hold speed's burn, the survey and
     the way home with the reserve, and HOME suggested when that is short. **The release is
     the operator's press**: the row counts down to the start, or for a wait at home to the
     **leave time** (the start less the straight way from where she is at her fastest with the
     set where she is behind her; a stronger stream on the way brings her sooner). From then
     Continue flashes and one banner says so (never over an advisory or a refusal: a note
     then). **Continue** asks first if the fuel is short for the way out, its flight and the way
     home, then Start's own question, uploads the rest (Upload reads the water again: the
     released survey is judged over its own window from her arrival at her fastest once she is
     more than five minutes from it, lowered by as much as the water now stands under the
     prediction where she is) and starts it; if the plan it staged was replaced before it
     started, nothing is started and it says so. Set
     off her wait point, the guard's re-approach finds it again as Upload did, with the AIS
     contacts, or says it could not. **Said, not changed**: the console pauses a boat no chart
     window supervises, and a paused boat drifts; at home, Stop her and make her fast before
     leaving the window. A survey's `wait` is saved with the plan (`"loiter"` or `"home"`).
   - *Upload* walks the waypoints in order from where the boat is **now**. The
     **approach** is routed clear of the chart and keeps to the starboard side of any
     channel, and so is the **leg into each later survey** (2026-10-02: routed exactly as a
     Go-To over that leg would be - at the guard's standoff where the water allows, keeping
     right in a buoyed channel - where it used to keep the bare buffer like a hop inside a
     pattern); every other leg keeps its planned track and gets a detour only if it now
     crosses a keep-out (a survey line that needs one is no longer counted as a line —
     punch again instead). A leg with no way through blocks the upload. The boat then
     runs the waypoints strictly in order, turning onto each next leg within the
     approach radius, and the End of plan setting applies at the last one. While it
     runs, a leg is a **survey line** only when it runs between the two ends of a
     committed line; everything else is timed and speed-set as a turn or a transit.
     Where more than one line's ends lie within the 5 m match of a leg's, the
     **nearest** is the line it runs (2026-10-02). The first one used to win, and on a
     pattern spaced 5 m or less the line before - run the other way, its ends a spacing
     off - matched too and came first: at 4 m every line after the first was credited to
     the one before it, so the LINES table timed the wrong lines, "line N of M" named
     them, a slow turn and a pause were keyed to them, and **Resume from here** could take
     the line before's leg and run the chosen line backwards. The plan-time estimate's
     walk also takes each line's two ends as a pair now, so a turn point close to a line's
     start no longer makes it give up.

   **Speed is chosen per job, not once for the plan.** A survey run is three different
   things and they do not want the same speed, so the Path planning card carries three: **Survey**
   (the coverage lines — the speed the sensor is specified at, and what the per-line plan
   times are computed from), **Turn** (the reversals between them) and **Transit** (the
   approach out, hops between regions, and Go-To / RTH / Transit). The console commands
   whichever the boat's current job wants as the run moves between them, and hands the
   value back when it changes. They start **equal**, so a console that has never been told
   otherwise behaves exactly as it always did.

   *The turn speed is not only a throttle.* A hull can only hold `v/ω`, so it also sets the
   **radius every generated turn is built at** — a slower turn is a tighter one that reaches
   less far outboard, which is what buys clearance from a dock at the end of a line. Changing
   it re-checks the committed plan and says so if its reversals no longer fit. Each survey
   records the radius its punch built the turns at (Add to plan, 2026-12-06), so a survey
   punched or updated at the turn speed set now, or a faster one, is not reported - under twice
   that radius its turns are teardrops at it, which she holds; before, the Update that rebuilt
   a survey as the banner asked was answered by the same banner, word for word. A survey with
   no record (added before then, or added un-punched) is judged by its spacing alone, as
   before; ✎, Punch Out and Update, or Punch all, give it one. A waypoint of a survey dragged
   or deleted by hand in WPT mode, or a line of it deleted, takes its record away - those turns
   are no punch's - and a plan whose surveys cannot be told apart, folded into one, keeps the
   tightest of their records, or none if any had none or an entry of the plan belonged to no
   survey (2026-12-06).

   Two overrides sit above the operator's choice, in this order: the **clearance guard**
   (see the Intent card's clearance row) drops the boat to low speed when it is inside the
   buffer and closing, and a turn the planner could **only fit at the slow radius** is flown
   at that speed. Both are temporary; the run returns to the role's speed when clear.

   **A refused turn is retried, not abandoned.** The normal turn loops *outboard*,
   past the end of the line just run. Where a keep-out stands in that water the
   console tries the same turn swept the **other way** — back over water the plan has
   just surveyed, and so known clear — and then both sides again at the **slow-speed
   radius**, which reaches less far. Only if every one of those is refused is there no
   turn, and then the pair is flagged **unsafe** — drawn red — and **Add to plan is
   refused** while it stands. The button grays out, and the note under it names the pairs
   (right-click a red join to see which runs it joins), what refused each turn, and only
   the fixes that can work there: draw the box so those lines end short of what refused
   it, or strike off one of the two runs; a slower **Turn** speed where the boat could not
   *track* the loop; a wider spacing where every turn is a teardrop; standoff from a
   navigation channel. Never a shorter lead — the ladder has already tried the pair with
   none. A red **hop** (two runs that do not reverse, with no detour found) is put to
   **Upload's own router** as soon as the punch finishes (since 2026-11-06; until then it
   was left for Upload to find). If that router finds a way round, the hop is redrawn
   **amber** and passes. If it cannot, Add to plan is refused for that hop as well,
   because Upload would refuse the plan. Since 2026-11-08 the router is asked on the chart
   at the water the punch was cut for, which is the chart Upload routes the survey's own legs
   on.

   ⚠ Until 2026-09-16 **nothing stopped a red reversal being added and uploaded**: the red
   was not carried into the plan, and at Upload the straight leg left between the two
   line ends was clear of the chart model, so the boat was sent a 180° it cannot track,
   beside whatever refused the turn — 17 times in one Honolulu plan uploaded that
   evening. A plan added before then can still carry them, and so can one whose turn
   points were deleted on the Waypoints tab (nothing re-checks a committed turn): clear it and draw
   it again. And **a punch the water level throws away** — every tide update does, since
   the runs were cut against the old level — now keeps Add to plan refused until Punch
   Out runs again; it used to leave the *un-punched* pattern to be added in its place,
   lines straight through the piers and no turns at all.

   **A punch that leaves no survey line is refused too (2026-10-01).** It used to end
   *"clear of keep-outs … Add to plan."*, and Add to plan then committed nothing, set the
   plan to a survey, and threw the drawn pattern away. Now the summary says *NOTHING LEFT
   TO SURVEY*, Add to plan is grayed out, and the note under it names what took the lines,
   from the punch's own count of each stage:
   - the chart, when nothing at all was left of them (every line in a keep-out or outside
     the depth window);
   - the operator's own strikes;
   - slivers under a meter the clip left;
   - lines under the vessel's minimum survey line.

   It offers only the fixes that answer those causes: the box over survey-able water, the
   struck runs put back, or lines long enough for the hull's minimum.

   *This matters more than it looks.* Until 2026-08-31 a refused reversal fell back to
   a straight leg between the two line ends. That leg is genuinely clear of the model —
   and it is a 180° the hull cannot track, so the boat loops on its own, uncommanded,
   **outboard**: into the very feature that refused the turn. Refusing the turn was
   what steered the boat at the obstacle, because it removed the only geometry keeping
   it away. One recorded run put a DriX 0.6 m off a wharf on a plan that cleared it by
   14.3 m. Note that *slowing* only reshapes a **teardrop**; a semicircle's radius is
   half the line spacing and no speed changes it — there, widening the spacing is the
   lever.

   **Minimum survey line (per vessel).** A survey line costs two turns whatever its
   length, so below some length the boat spends longer maneuvering onto the line
   than surveying it. That length belongs to the *hull*, so it is vessel
   configuration — `planning.min_survey_line_m`. Any segment shorter than it is cut
   from the plan and the boat runs straight on to the next one. The length judged is
   the segment **as run**, after the turn margin comes off both ends, since that is
   the water actually surveyed. **0 (or an absent setting) keeps every line** — a
   small survey launch is built for exactly the short lines a large vessel should
   skip. Whatever is dropped is named in the Punch Out readout with the count and the
   threshold: coverage is never removed silently. **Surveys only** — transits, search
   patterns and hand-drawn lines are never filtered. Shipped values: the 7.7 m DriX
   **80 m**, the 4.2 m BEN **25 m**, the 1.9 m Z-Boat **0**.

   **Lead-in and lead-out (the run is longer than the coverage).** The first stretch of
   a survey line is not usable data: coming out of the reversal the steering is still
   settling onto the track and the IMU is still settling with it. The Survey tab takes a
   **lead-in** and a **lead-out**, and a **unit** — meters or seconds. Punch Out extends
   every run by that much past both ends of the coverage, so the boat rolls out, steadies,
   and the coverage the operator drew starts exactly where they drew it. A duration is
   converted at the **survey** speed, because that is the speed the lead is flown at;
   flying it at anything else is what the settling is there to avoid. The value stored is
   the one typed, in the unit chosen — so a lead set as *20 s* stays 20 s and re-derives
   its meters when the survey speed changes, rather than freezing into a distance that no
   longer settles anything.

   *A lead is flown water, so it is clipped like flown water.* A punched run ends either
   where the operator's box ran out or where the chart said stop, and nothing can tell
   those apart from the endpoint alone — so the extension is checked against the same
   keep-out model the turn it leads into uses, sample by sample. Where it will not fit it
   comes back **short**, and the readout says by how much against how much was asked
   (`lead 40 m in / 25 m out (+409 m of 455 m asked, run only — not coverage), 3 run(s)
   cut short of the full lead by the chart`). The ENC extract is padded by the lead for
   the same reason: outside the fetched chart the keep-out model is *empty*, which reads
   as clear rather than as unknown.

   *The reversal is built from the two line ends' HEADINGS, not from the chord between
   them.* A lead-in longer than the lead-out leaves the two ends offset along-track, and
   the turn runs that offset out **on the line** before it arcs — so the boat leaves the
   line it has just run on that line's heading and joins the next one on its heading,
   whatever the offset. (Before 2026-09-08 the semicircle was drawn on the E–F chord, which
   is the same shape only while the ends are abeam; a 40 m lead-in against a 25 m lead-out
   threw the boat off the line at 19° and put it onto the next at 22°.) The water a reversal
   needs past the coverage end is then `max(lead_in, lead_out) + R`, which the Punch Out
   readout quotes.

   *And the lead gives way to the turn, not the other way round.* A lead can take a
   reversal that fitted and make it not fit. Rather than block Upload over a settling
   distance, Punch Out shortens **both** leads on that pair — 60%, 30%, none — retrying the
   whole turn ladder at each step, and says so (`N reversal(s) had the lead shortened to fit
   the turn water`). The last rung is zero on purpose: with no lead the pair is the pair the
   console punched before the feature existed, so a lead can never be the reason a plan has
   an unflyable turn.

   *And when the lead has nothing left to give, the line ends do.* A reversal a keep-out still
   refuses on every rung (every loop the boat could fly enters it, or the hull flown along the
   loop enters the buffer) has **both** line ends pulled back at the turn end, one meter at a
   time, the whole ladder retried at each step, until a turn flies — the first step that does
   is the one kept, so the survey loses the least that buys a flyable turn. When the chart has
   clipped the two runs to different extents, every loop turns around beyond the *further* end
   — in the very shallows that clipped it — so the run whose end reaches past the other gives
   first, up to the stagger (the stub its neighbor never had), and only then do both give
   equally: the loop's apex moves back to the shorter run's level, over the survey's own water.
   The far run may give its whole stub (down to a remainder the hull can still survey), since
   that is coverage the pair could not turn at anyway; the equal phase on top is capped at 60 m
   and a third of what is left. Past that the pair is red and Add to plan is refused as before.
   The banner says so (`N reversal(s) had both line ends pulled back (up to 23 m) to fit the
   turn water`), the LINES table shows the coverage as trimmed, and a strike still finds the run
   by the midpoint it was drawn with (`tests/turn_refusal.js` 15–15d).

   *And the join is judged by the walk that will judge it at Upload.* Upload walks the whole
   routed plan with the follower model and flags corners the hull would round inside the
   buffer (`cornerSlowPlan`); until 2026-09-24 it walked every corner at the plan's **fastest**
   speed, so a 3 m arc the punch had built for 3 kn was walked at 6 kn and six corners of a
   certified punch came back "inside the 3 m buffer EVEN AT THE LOW SPEED". Now the walk takes
   the speed the run will command on each leg — transit onto the plan, survey along a line,
   turn across a join (`routeSpeedKeys`) — and Punch Out asks that same walk of every join
   before presenting it: onto the line end at the survey speed, across the join at the turn
   speed, then with the join at LOW flown exactly as Upload's second pass flies it (the slow
   command withheld for the console's own latency, then ramped). A join that clears only at
   low ships marked `slow`, so the run commands low there; one that clears at neither is
   refused as `track` and the line ends are pulled back another meter. What Punch Out
   presents is what Upload accepts (`tests/turn_refusal.js` 16–17b, `tests/corner_slow.js`
   14b–14c).

   *And the walk asks each leg's speed once* (2026-11-06). The walk asks for the leg's speed at
   every time step, and each answer scanned every committed line, so a 44-line plan froze the
   page for about two seconds between the router's answer and the post. Upload now hands the
   walk each leg's speed asked once (`memoLegKeys`): the same walk to the last deviation, the
   freeze about a fifth of what it was. It is used at Upload's call only; the governor's own
   per-leg table must see a line dragged in place, which a remembered answer would not
   (`tests/corner_slow.js` 14e).

   *And on a hull that slows in gear, the governor slows AHEAD of a slower leg* (2026-10-03,
   Andy: "Model the in-gear slow-down in the sim", then "Lead + walk + sim"). The DriX does not
   shed a commanded cut on the 1.5 kn/s ramp the walk used to assume: measured from her own logs
   she holds her speed for a dead time and then decays in gear toward her idle speed, so 7 to 4 kn
   takes **~43 m and 15.5 s**, not 2 s. The governor used to command a turn's speed on the frame
   she reached the turn, so she entered every LOW turn at survey speed. Now, on a hull with a
   `maneuvering.slowdown` block and on a survey, it commands a slower leg's speed where the cut
   must begin - her in-gear run from the speed she is doing plus the console's 1 s command latency,
   **~46 m before a LOW turn at 7 kn** - and the mission card says why ("SLOWING to low 46 m before
   the leg to waypoint N - in gear she needs that water to come down"). The corner walk flies the
   same step and the same lead (coast.js `speedStep`, `leadWant`), Punch Out walks a join from
   where the lead begins, and the simulator sheds speed with the same step (asv_console.py
   `speed_step_kn`, held to the page's tick for tick). The lead is measured from the faster of her
   speed and her leg's own target (so it never lets go on the way in, and a run already at LOW is
   not raised only to be cut again), carries a following set for the cut's time, and latches the leg
   it is slowing for. Measured on synthetic DriX plans, without the lead every corner Upload answered
   by slowing came back "EVEN AT THE LOW SPEED"; with it the punch's verdicts are what the ramp gave
   and Upload answers more. Hulls with no slow-down block - the Z-Boat and BEN - are commanded as
   before, and their walk steps as before; but the walk's table of what each leg is commanded at now
   keys a slow-radius turn LOW and a routed hop's vias at TRANSIT, which is how the governor has
   always flown them (it keyed both at the turn speed - the hop an under-flag since 2026-09-24), so a
   few of their corner verdicts move. A stop is still flown on the ramp: it was never measured
   (`tests/coast.js` 17, 19–25, `tests/coast_sim.py` 10–15, `tests/corner_slow.js` 14d, 19g–19o,
   28–30, `tests/turn_refusal.js` 17c).

   *And at the end of a Go-To, a return home or a drawn transit, she comes in slow* (2026-10-08,
   Andy: "AS the ASV approaches end of RTH or GOTO, it hits the final waypoint at full ordered
   speed ... it would be best to slow gradually on approach until it is at or near dead stop prior
   to triggering the loiter command", then "build it with the coast"). She did: the drift-in -
   where the prop stops so she arrives with the way off - armed on the route's LAST LEG only, a
   laned route's last leg is 28–56 m, and from her 14 kn transit the DriX needs 74–150 m of drift,
   so it was refused on all eight Go-Tos and RTHs of his sessions of 2026-10-07/08 and she ran onto
   each hold point at 14 kn. Now, on a hull that slows in gear, the end of a passage is its one
   slower leg: the governor commands the hold speed (the slowest that makes way against the set -
   LOW, 4 kn, in calm water) where her in-gear cut must begin to have her there by the drift-in's
   release - about 133 m before the end of a 14 kn Go-To in slack water - and the drift-in is solved
   from that speed (about 52 m in slack water, shorter against a set) and measured ALONG THE ROUTE
   LEFT. The vessel arms it on the range left along her plan, round whatever legs lie between, and
   publishes it (`coast_from_m`) for the governor to lead to; she comes in at about a knot, and
   station-keeping takes over. Where the route is too short for the cut and the drift both, the
   drift-in is solved from her higher speed, as it always was (she stops short - the safe side);
   where the solver refuses the slow drift-in (a keep-out on its track) there is none, and she is
   brought down to the hold speed at the hold point itself. The Intent card says which, and the RUN
   block says "SLOWING to low N m before the drift-in". The hold disc no longer decides whether to
   coast (four of those eight had discs of 87–140 m), and a drawn transit comes in on the drift too.
   Two faults of the coast that could not show while it never fired are fixed with it: after a
   spent drift-in the walking-pace cap (1 kn) no longer applies once she is station-keeping - she
   could not hold station in a set over a knot - and on the approach it is never below the set on
   her nose plus half a knot (in 2 kn of head set she was set astern, never arriving). Hulls with
   no slow-down block are commanded as before (`tests/coast.js` 8e–8h, 12, 29–32,
   `tests/coast_sim.py` 7c, 16–18, `tests/corner_slow.js` 19p–19r).

   *Nor below the set ACROSS her* (2026-11-29, a review's measurement on the simulator). That
   rule counted the part of the set against her and nothing of the part across her, and at a
   walking pace all of her way goes into the crab: after a drift-in spent 74 m short on a leg
   across a 1 kn set the EM712 made 1.0 kn through the water and 0.0 kn over the ground - bow
   into the set, 16 m short of the hold point - for the rest of a half-hour run, never arriving,
   never holding, no routed re-approach asked; with 2 kn across her she was carried off her line
   altogether. The cap is now what makes half a knot good down the course she is steered along,
   in the set as it is - the same triangle an order over the ground is held by (`sog_hold_kn`),
   and no slower than her crab can take the set across her off - or a walking pace, the greater:
   1.12 kn through the water in that 1 kn set, 0.5 kn made good, on her line, holding 283 s after
   the coast was spent. Dead ahead it is the rule above, and in slack water and with the set dead
   astern the 1 kn it always was. A strong set on her quarter is the price - held on her line she
   is run faster than a walking pace (the least that holds the line) and the set astern carries
   her on: 2 kn from 60 degrees on the quarter brings her to the hold point at 1.7 kn over the
   ground, where the old rule never brought her there; and 2 kn from 30 degrees on the quarter,
   which the old rule did bring in at 1.4–2.0 kn, clawing back to the point from down-set of it,
   now arrives on her line at 2.2 kn (`tests/coast_sim.py` 17c–17h). And the set the cap reads is
   low-passed over 5 s, never last tick's as it stood: in WIND the set is a leeway that depends on
   her heading, and a speed that followed it a tick late had her bow swinging 2.9 degrees a tick
   with 35 kn on the beam (the old rule: 1.5, and never arriving); read over a few seconds it is
   0.4 to 0.8, and in a steady stream nothing changes by a digit (17i, 17j).

   *A Stop ends the drift-in's spending* (the review of 2026-11-29). Stop sends her back to the
   plan's first waypoint, but the spent drift-in was kept, so a Stop and Start after it - or a
   Stop during it - re-flew the whole plan at a walking pace, 1.00 kn on a 7 kn order, with no
   drift-in at its end. Stop now clears the coast and arms the plan's own drift-in again: the
   same Start runs at the plan's speed and comes in on the drift (`tests/coast_sim.py` 6d3).

   *A lead is not coverage, but it is the survey speed.* The LINES table keeps `len m` as
   coverage and adds a `lead m` column beside it — the `plan` column times the whole run,
   because `actual` is clocked over the whole run — and the survey card's **Line len**
   stays coverage. The chart draws the lead stubs thin and dashed, so the point where data
   starts counting is visible on the water. The Mission card reads **LEAD-IN** — *settling
   onto line 3 of 9 — 18 m to coverage* — and is **not** acquiring coverage, while the
   commanded speed stays the survey speed across both boundaries. Measured on a real
   7-line punch: coverage 1316 m before the lead and 1316 m after, run 1316 → 1725 m.

   **Eased turns (clothoid transitions).** Every reversal above steps its curvature from
   nothing to `1/R` the instant the boat leaves the line — an infinite rudder rate, which
   no hull can answer, so it overshoots and settles. That settling is exactly what the
   lead-in exists to hide. Setting **Turn shape → Eased** replaces the plain semicircle
   with a **clothoid – arc – clothoid**: curvature ramps linearly over a spiral, holds
   through a circular core, and ramps back, so the steering rate is constant and finite and
   the boat rolls onto the next line with the helm already amidships.

   The spiral length is a **vessel** property times the speed the turn is flown at —
   `maneuvering.steering_settle_s`, how long the steering takes to reach the commanded rate.
   A profile that doesn't declare one cannot ease, and the card says so rather than quietly
   planning plain arcs under an "Eased" label. *The shipped settle times are estimates and
   no trial has been flown*; to replace one with a real number, run up steady at the turn
   speed in slack water, command a hard turn, and read off the recorded track the time from
   the order to the moment the yaw rate stops rising.

   *It is a rung on top of the turn ladder, never a replacement.* Where the eased shape
   won't fit — it needs a little more outboard water and a slightly tighter radius — the
   plan gets exactly the turn it would have got with easing off, and the readout counts
   both. **Off by default**, so a console that has never been told otherwise plans the
   turns it always did.

   *What it costs and what it buys, measured on a live 7-line punch:* the three reversals
   that took the eased shape went from a worst per-waypoint curvature change of **0.049 to
   0.0071 per meter — about 7× gentler** — for 29 waypoints each instead of 20 (90 → 117
   over the plan). A fourth pair, where the eased shape didn't fit, is byte-for-byte the
   racetrack it was. Note the sampling matters as much as the curve: a curvature ramp
   emitted at the ordinary 3 m arc step is an arc wearing the word "eased", so the spirals
   are emitted at `Ls/8` and the core at the normal step.

   **Striking a run off by hand.** A minimum line length drops short coverage by
   *rule*; this is the same decision one line at a time, because "not worth
   surveying" is a judgment about this water and this vessel that no threshold
   makes. On a punched plan, **click a survey run to select it** — it highlights
   amber — and press **Delete** to strike it off. Escape, or a click on open water,
   deselects. The run leaves the plan and the survey is **re-punched around the
   gap**: the running order, the reversals and the inter-line transits are all
   rebuilt, so nothing downstream can tell how a run left. The card counts what has
   been struck and carries a **Put them back** button, since a struck run is not on
   the chart to click a second time. Strikes are remembered as *midpoints*, not
   indices, and they **evaporate** when the pattern or the chart changes — carrying
   one across a reshape would delete a run nobody chose.

   Two consequences worth knowing. A reversal onto a survivor two spacings away is
   **wider** than a normal one and reaches further outboard; those are counted and
   named in the readout, because whether that water is acceptable is the operator's
   call. And the rebuild is **coalesced** — strike five runs in a row and the plan
   is re-solved once, at the end. Anything that reads the plan as a result (Add to
   plan) waits for that rebuild first.

   **Clearing blocked lines, automatically (2026-11-06).** When **Punch Out** leaves
   anything that blocks Add to plan or Upload, the console strikes the runs off for
   you, **one at a time**, and waits for each re-punch before it judges the next. Three
   things block: a red reversal; a red hop that Upload's own router cannot route either;
   and a join that a dry run of Upload's route of the whole plan refuses. The Survey card
   shows a row under the refusal (*CLEARING BLOCKED LINES — strike 2: run 41 (12 m) for
   the red turn 41–42 …*) with a **Stop** button. Each run is flashed magenta on the
   chart before it is struck, and each strike is logged.

   The clearing chooses which run to strike in this order:
   1. the run beside the most blocked joins;
   2. then a run at either end of the pattern;
   3. then the shortest run.

   It stops when nothing is blocked. It also stops after 20 strikes or 2% of the
   coverage (**Keep clearing** carries on), after four strikes in a row that cleared
   nothing, when you press Stop, or when you strike or restore a run by hand or press
   Add to plan. Whatever it struck stays struck either way, and **Put them back**
   restores it. A stop for a change says which: the pattern, a chart read, the buffer,
   the chart image, an enforce box or the depth window. When it is done, it routes the
   whole plan as Upload would and says so: *Cleared: N line(s) struck (X m, Y% of the
   coverage). Add to plan and Upload are not blocked (Upload's own route of the whole
   plan, on the chart as read now; Upload reads the chart again before it sends).* If
   Upload's route still refuses a leg, the banner says which: a join striking has not
   cleared, a leg along one of the survey's own lines, or a leg outside the survey. It
   never presses Add to plan or Upload itself. Once you take over (a strike by hand,
   Put them back, Add to plan), a finished clearing does not start again at the next
   tide step.

   *Why striking by hand worked only some of the time.* Each punch was cut at the
   **live** standoff, which the current moves from second to second. On one plan it
   swung from 11.8 to 12.5 m, so three punches seconds apart gave 333, 332 and 331 runs
   and three different sets of red joins. And any water-level update threw the punch
   away, strikes and all. The clearing therefore **holds** both inputs for the whole
   run:
   - **the standoff** is held at the highest live value of the last two minutes,
     rounded up to 0.1 m. It is raised if the current rises, and never lowered.
   - **the water level** is held at the level the first punch was cut at (since 2026-11-07,
     the survey's predicted low; see below). It is only ever lowered: the runs are cut again
     when the water falls 0.1 m under it, or when an update rebuilds the chart model (it was
     built at another level). A rise changes nothing the cut depends on.

   Both are taken once the chart has been read, so a change during the read is in the
   cut. The strikes now survive a water change, and every re-cut: a struck run is
   matched by the point it was struck at lying **on** it, so a re-cut that moves its
   ends (a raised hold, a tide step) no longer brings it back to be struck a second time.
   It comes back only if the re-cut takes more than half of it off one end, or makes it
   more than twice as long (and 50 m longer). That happens when a rising tide merges it
   with the next piece of its line. Either way it is a different run and is judged again.

   *The water a survey is punched at (2026-11-07).* A survey used to be cut at the water of
   the minute Punch Out was pressed. Andy's S1 at Castine was punched near high water
   (+3.43 m) and flown for hours: once the tide fell through the DriX's draft plus its
   under-keel clearance, 37 stretches of what was left (line ends and turns at both shores)
   lay inside the guard's buffer, and the guard held her at the first one. ENC depth bands
   switch whole, so this is a cliff, not a slope. Each punch is now cut at the **lowest water
   predicted along the survey's own lines over its flight**, read the way a passage's section
   is (`/api/water/along`, `sectionLevel`: a point counts at its low only with a station near
   it, else at chart datum; chart datum when nothing could be read; a lower manual level
   wins). The flight is the window from when she reaches the survey (the plan before it, at
   the transit or survey speed, whichever is faster) to when she finishes it: the lines at the
   survey speed and the turns at the turn speed, with slack. The turns the punch lays are far
   longer than the drawing shows (eight 200 m lines 10 m apart drew 1670 m and flew 2493 m),
   so once the punch has laid them the water is read again over the route it made, and the
   survey is punched again if that is lower. The predictions are read 24 h ahead at most, and the summary says so when
   that cuts the window short. It is never cut above the water she is in now. The punch summary
   says the level it was cut at and where it came from, and, when the water now is higher,
   that water deep enough only nearer high water is left out of the lines. That is the cost:
   coverage, said. The read is kept ten minutes per drawing and survey speed, so a clearing's
   strikes are all judged at one level. A failed read is tried again after a minute, and a
   Punch Out or Unblock press always reads afresh. A cut is held at the level it was cut at:
   if the drawing or the survey speed changes while the water is being read, the punch is cut
   at chart datum and says to Punch Out again. While a clearing holds its level below the
   prediction, the summary says the cut is at the level the clearing is held at, not the
   water now. **Upload asks** when a survey it sends was cut
   0.1 m or more above the lowest water predicted along it over its own flight window (for
   example, uploaded the next day, or after a long approach): *Upload — survey cut for deeper
   water* names each one, its cut level and that low. Only points with a station near them
   count. With nothing that could be read, it is judged against the water now and says so.
   Cancel sends nothing, and the note says which surveys to punch again. A survey cut before
   this change is judged the same way. *Not yet:* chart datum stands in when no station
   answers, as it does for a passage's sections, so a tide predicted below chart datum is not
   allowed for then.

   *A survey's own legs at the water it was cut for (2026-11-08).* Punch Out cut the lines and
   turns at the survey's low, but Upload still routed the hops between them, and Punch Out
   still asked Upload's router about its red hops, on the chart at the water now. Near high
   water a hop that was clear now and shoal at the low read "Upload routes it" (amber, no
   blocker), and Upload then routed it over the shoal. Now Upload routes each survey's own
   legs on the chart at the level that survey was cut at (its recorded `water_m`, or the water
   now if that is lower), and Punch Out asks about its red hops on the same chart. The clearing's
   dry run of Upload does the same for the survey on the card. A survey is routed on the
   guard's own chart only when that chart was drawn at or below the survey's level, never on
   one drawn at higher water. The chart at a level is built once for each chart the guard
   draws (three levels at most) and shared by Punch Out's question, the dry run and an Upload
   pressed before the chart changes. Every punch redraws the guard's chart, so each punch,
   and each strike of a clearing, builds its level again and asks its red hops again. A leg
   refused at a survey's level is highlighted where it is blocked at that level, and the
   banner says which level that was, or that it was the water now when that has fallen under
   the survey's cut.
   *Not yet:* the approach and the leg into each later survey are transits, routed at the water
   now, not at the water she will be in when she flies them; so is a leg into a waypoint that
   belongs to no survey. A survey that Upload asked about (its low under its cut) and that you
   upload as it is goes at its cut or the water now, not at the low that question found.

   *Punch Out no longer freezes the page.* Joining the runs (a turn ladder for each
   reversal, a route round each hop) used to hold the page for the whole punch, 10–20 s
   on a 115-run survey and longer on bigger ones. The chart, the clearance guard and the
   supervisor's heartbeat all stopped, so the other tab took over. Now the punch hands
   the page back every 0.1 s. Add to plan says *Punch Out is still joining the runs*
   meanwhile, and the hint counts the joins. If you change the pattern, a setting or a
   speed mid-punch, the punch stops; a speed change punches again at the new speed, and
   Add to plan, if you pressed it meanwhile, waits for that punch. A number half-typed
   in a box does not count until you leave the box. If the chart is read again, or the
   water moves past the cut, it starts again, up to three times, and then says it
   stopped part-way. In a hidden tab the clearing skips its show-the-run pause.
   A committed survey holding a leg
   **between its own lines** that Upload refused gets an **Unblock** button on its
   Surveys row. It loads the survey (unless it is already on the card) and presses
   Punch Out for you. The clearing then checks Upload's route even when nothing is red,
   and Update S# puts the survey back. After the Update, the button stays away until
   Upload refuses again. A leg that only *ends* in a survey (the approach, or the leg
   from the survey before) gets no button, because no strike of its lines changes
   that water.
   Every turn is built at a radius the boat can actually **hold** at the run speed
   (from the vessel file's `max_turn_rate_deg_s`), in one of two shapes:

   - **Semicircle** — where the line spacing is at least twice the minimum turn
     radius. One 180° arc of radius *half the spacing*, reaching no further than that
     past the line ends. The classic boustrophedon turn, and what a small ASV gets at
     any realistic spacing (the 1.9 m survey ASV needs only ~2 m of radius at survey speed).
   - **Teardrop** — where the spacing is *tighter* than that. A semicircle at half the
     spacing would be tighter than the boat can hold, so the turn instead loops at the
     boat's **own minimum radius**: a short arc away from the next line, a >180° loop
     back over the top, and a short arc onto the line. Decoupling the turn radius from
     the line spacing is the point — an 8 m USV at 7 kn needs ~14 m of radius, which a
     15 m line spacing can never supply as a semicircle. The trade is outboard water:
     a teardrop reaches up to ~2.75× the minimum radius past the line ends, so the
     readout and banner quote the excursion, the spacing a semicircle *would* need,
     and the spacing needed at low speed.

   - **Racetrack (direct)** — what the ladder flies when the gentle arc has been
     **refused**. Two quarter-circles at the boat's own minimum radius joined by a
     straight run across the gap. It exists because a semicircle's radius is *half the
     line spacing* and that is often far wider than the hull needs: on a Z-Boat at
     31.5 m spacing the arc is 15.75 m against a hull radius of **2.06 m**, and it has
     to bulge somewhere. It needs its full 15.75 m of clear water past the line end to
     bulge outboard, and where a wharf takes that water away the old fallback was the
     **same arc swept the other way** — back across 33 m of just-surveyed water. The
     racetrack is **32% shorter** and reaches only `minR` past the line end **at any
     spacing** (2.06 m instead of 15.75 m), so a turn that previously had to invert now
     stays outboard, away from the feature. The card names these separately, because a
     racetrack only appears where the water past those line ends is tight.

   The ladder, when a reversal is refused: outboard arc → outboard racetrack →
   racetrack at the slow-speed radius → **inboard** arc → inboard at the slow radius.
   The gentle arc is always tried first and every unobstructed turn still flies it.

   **⚠ THE TWO INBOARD RUNGS NO LONGER PRODUCE ANYTHING, AND THAT IS THE 2026-09-19 FIX.**
   They were meant to be "the same semicircle swept the other way" — turning *away* from a
   feature, back over surveyed water. They are not that shape. Reversing the sweep about a
   center that stays midway between the two lines keeps both endpoints and reverses **both
   tangents**, so what came back was the arc for the *opposite* transition: the boat was
   told to reverse ~175° at the line end, fly the arc backwards, and reverse ~175° again
   onto the next line. Nothing caught it, because every chord of it is lawful water and a
   reversal cusp in open water projects perfectly cleanly. Ten such turns shipped in saved
   plans, and an in-extremis escape fired four vertices inside one of them.

   A generated reversal must now **leave the line on its own heading and arrive on the next
   line's** before any rung is accepted. The rule has two parts: a turn may not begin by
   sending the boat back down the line it has just run (a quarter turn is the boundary —
   the worst legitimate join measures 45°, the mirrored shape 175°), and a join may not be
   tighter than the hull's own turn rate over the leg it has to turn on, judged at the
   *plan's* speed so a slowed rung cannot buy itself a join. What answers "turn away from
   the dock" is the **racetrack** rung above it, which reaches only `minR` past the line
   end. The inboard rungs are kept so the ladder still asks, and because they are the only
   specimen the suites have of a shape that joins neither line.

   Both shapes are **nogo-validated** before use. Where no rung of the ladder fits, the
   pair is flagged red instead of given a turn, and Add to plan refuses the pattern until
   it is fixed — see *A refused turn is retried, not abandoned* above for the remedies it
   offers. A shorter lead is never one of them: the ladder has already tried the pair with
   no lead. **This is the path those ten turns now take** — a real change to plans that
   used to punch clean, and one that is only safe because a refused reversal stopped
   shipping as a straight 180 the hull cannot track.

   **What is AHEAD, and taking the helm in extremis.** Every telemetry frame the console
   projects the vessel's *ground* track forward and asks what it warrants, on five rungs:

   - **clear** — nothing within the look-ahead. Show the number, command nothing.
   - **edge** — entry predicted, but a few meters of deviation clears it. Go a little wide.
   - **slow** — entry predicted, and taking the way off would avoid it. Buy time — at the
     slowest speed that still *makes way* against the set (since 2026-09-26: LOW below the
     set is a stall, not a slow-down; the live check stood 24 minutes at waypoint 0 on it).
   - **hold** — the same, but close enough that slowing alone is no longer enough.
   - **helm** — entry predicted, **and** stopping would not answer it. The console steers.

   And two states that are **not** rungs:

   - **blind** — the vessel reports no course over the ground, so nothing can be projected at
     all. Until 2026-09-19 this read **clear**: `groundVel(null, sog)` returns null, the guard
     substituted a clear verdict, the bar keys on `clear` and went out, and the console showed
     the operator the same nothing it shows in genuinely clear water — at the one moment it
     could not see. A *stopped* vessel reports exactly that, so this was the state a boat
     lying alongside a pier was in. Worse, those frames counted toward the four-second dwell
     that hands the throttle back, so a boat the guard had slowed and which then lost her
     course got her speed returned on the strength of frames that had measured nothing. The
     bar now reads **GUARD BLIND**, carries the clearance it can still state (a distance from
     a model needs no course), and offers no buttons — there is no rung to proceed past.
   - **off** — no keep-out model in force (or no position fix, or no frame of the ladder's
     yet), so the guard assesses nothing, the AIS contacts included. While a run is in
     progress the ALERTS card says so in red, **GUARD OFF**, with the reason in the Nogo row's
     own words and what is not being watched — shore, depth and other vessels — on the
     supervising tab only, and into the History once an episode. It is a bar of its own beside
     the guard bar, not a rung on it: the guard bar is drawn only by the ladder, and its one
     slot belongs to the buttons that answer it. Open water read whole is a model, so the guard
     is not off over it (`tests/guard_open_water.js` 14-14h).

   The rung that matters is the last two, and what separates them is a **second projection
   made with the engines notionally stopped**. If the boat would drift clear, stopping
   answers the situation and the console has no business steering. If it would not,
   stopping is the one thing that *certainly* fails — because the water is doing the
   carrying. That isn't a theory: a hull lying stopped in a 2 kn stream makes 2.00 kn over
   the ground with no force on it at all, so "take the way off" hands a boat being set onto
   a pier to the tide with no steerage. That is why the console, which for every other
   purpose only ever commands a **speed**, is permitted the helm at this one rung — and why
   it is not permitted it anywhere else.

   **What the look-ahead walks, and from where (2026-10-06).** On a plan the projection
   does not fly a straight line: it walks the boat down the route the vessel is steering,
   from the waypoint the vessel reports it is steering toward, swinging the bow at the
   hull's turn rate and advancing waypoints by the vessel's own two tests (inside the
   approach radius, or past it along the leg). Three things about that index had to be
   learned on the water. Every 4 Hz state frame carries it and the vessel advances it once
   a tick, so a frame can still name a waypoint she is at, or up to 1.8 m past at 14 kn;
   the walk used to ask the two tests only *after* its first step, from her own position,
   so a waypoint 0.6 m astern read as not yet reached, the bow was swung back toward it,
   and the model boat flew a loop astern — into a charted rock's 50 m disc 30 m abeam, on
   a Go-To whose route passed that rock 26 m off: a HOLD at 13.6 kn (and a 4 s slow-down
   on the Return-to-Home at a bend 2.3 km away, off another charted rock). Now the first
   target is judged by the same two tests before the first step, measured from where the
   leg began, which the page hands over with the route: the waypoint she was steered
   *from*, or, exactly as the vessel measures it, her own position at a start and at every
   amendment — after a Pause/Resume the backtrack point lies astern, between the waypoint
   before and her, and measured from that waypoint it read as already passed, so the walk
   ran up the line while she turned to run down it. And a plan's index belongs to its
   plan: when a new Go-To, Return-to-Home, transit or re-approach is taken by the vessel,
   its reply frame carries the new plan's index before the page has swapped the drawn
   route, and the console once sliced the old 106-point route at the new plan's index 0 —
   a waypoint 80 m astern — and held her 80 ms after the vessel had taken the new plan,
   which the hold then replaced. So the page reads off the frame itself which plan is
   aboard. While one of those commands is between its send and its reply it walks the old
   route until the frame's run number moves with the new behavior and the new count, and
   from then on the route it sent. Where the frame cannot tell (two such commands at once,
   a re-approach as long as the plan before it, a count that fits neither route) no route
   is walked and the straight projection stands in, as for any boat not on a plan. The
   straight projection once judged the first frame of every Go-To and return, and a return
   begun while she was turning past a shoal was stopped by it 20 ms after it began, for a
   track she was never going to fly. For the lengths to
   agree the page and the vessel must splice an amendment at the same waypoint, and the
   vessel's reply now says how long the plan aboard is, so the page splices where the
   vessel did even when she advanced a waypoint while the amendment was on its way.

   **⚠ "Would not answer it" is a test about danger, and until 2026-09-19 it was a test
   about reach.** The top rung fired on the mere *existence* of a drift-only entry anywhere
   inside the 45 s look-ahead, with no margin and no dwell — so its trigger distance was
   exactly `buffer + 45 s × set`: **15.7 m at a 0.46 kn set and 45.5 m at 1.75 kn** on a 5 m
   buffer, which are the sets in the recorded sessions, against a planner that clips plans to
   the buffer to within centimeters. Measured on the old rung, a drift track passing
   **5.001 m** off read *clear* and one passing **4.999 m** off read *in extremis* — 2 mm,
   skipping every rung in between. It now asks two more questions, each anchored to something
   already established rather than to a new dial:

   - **soon enough** — the drift must reach it inside the same decision margin the hold rung
     has always used (20 s). If stopping buys more than that there is a hold's worth of time
     to decide in, and the hold rung is the right answer.
   - **deep enough** — the drift must reach within **half the operator's own buffer** of the
     feature, not merely graze the outside of their standoff.

   **And since the guard owns those two numbers, the planner now reads them.** The planner
   used to clip a survey to the operator's buffer and nothing else — measured on a real
   plan, to within **three centimeters** (a 5.03 m minimum waypoint clearance against a 5 m
   buffer, with nothing inside it). The guard then judged the boat against a band reaching
   further, so **96% of that plan's waypoints sat inside the band the guard alarms in**. A
   plan could be legal by construction and still be one the console would take the helm on.

   The obvious explanation — that the boat's own tracking eats the margin — is wrong, and
   was measured to be wrong. Across **19,128 running frames in 18 upload windows** (each cut
   at every escape, hold, RTH and Go-To, because each of those *replaces* the route), the
   boat is **0.03 m from its commanded line at the median and 0.30 m at p95**. It holds the
   line. What the planner never asked about is the **set**: a line 5 m off a pier is legal
   however hard the water is setting onto it.

   So the coverage clip now happens at the standoff the guard requires for the set actually
   running — `max(buffer, buffer/2 + 20 s × set)`, which is 8.5 m at a 0.58 kn set and
   20.5 m at 1.75 kn on a 5 m buffer. It is **derived from the guard's own constants, not
   written down a second time**: two numbers meant to agree, kept in two files, is the seam
   itself. With no weather reading the set is zero and the clip is the plain buffer, so a
   console that has never seen one plans exactly as it always did.

   **It costs coverage, so the card says so** — the standoff used, the buffer it replaced
   and the set that caused it. A thin survey with no explanation reads as a chart problem.
   It applies to **the coverage lines, the leads and the turns** — the turns since
   2026-09-26, when the 09:38 New Castle record showed the promise *"not on a line"* kept
   and the boat escaped from the turn at the end of it. Measured against the real extract,
   26 of 56 line ends and 91 of 207 turn legs of that plan sat inside the 19.5 m the guard
   demanded once the 1.75 kn set was running, and a fly-through of the uploaded route at
   that set read helm 115 times in the turns against 28 on the lines. The reversal ladder,
   the lead give and the trim rung now judge at the standoff, so a shoreward reversal that
   would loop into the guard's band is trimmed back until it flies clear. Transits still go
   where the router sends them at the plain buffer, and the guard covers them. A plan built
   this way cannot have the helm rung fire on a line, a lead or a turn in that set; it can
   still fire on a transit, or if the set rises afterwards.

   **And the set the planner reads is the set she will see.** The simulated leeway used to
   be published only while the boat was deployed, so a console planning at the berth read
   *0.00 kn* — a positive claim of slack water — clipped every survey at the bare buffer,
   and met a 19.5 m standoff the moment she started. The set is now reported whenever it
   is blowing and applied (yaw, motion, position) only while deployed: an idle boat reports
   the leeway it would suffer and does not wander on it.

   **And a boat with no way on is judged in the same window.** A boat station-keeping at
   the end of a run, engines stopped, being set down onto a pier, has a drift track that
   *is* its ground track, so "take the way off" is no answer for her. She used to go to the
   helm on *reach* alone — the drift entering anywhere inside the 45 s look-ahead — which
   made the escape's own stopping rule (a whole horizon of water) the boundary of the rung
   that judged her afterwards: on 2026-09-26 she was escaped, held by drifting 2 m and
   driving back, and escaped again 18 s later from the point the console had just chosen.
   She is now in extremis exactly when a moving boat would be — the drift within half the
   buffer inside 20 s — and reads *hold* further out than that, which is what she is doing;
   the sitting point is 25 s of drift inside that rung rather than on its edge.

   **And a slow-down has to make way.** The live check of all this found the last piece: on
   the approach the SLOW rung read *"a keep-out ahead in 43 s"* and commanded LOW, and the
   Z-Boat's LOW is 1.5 kn in a 1.75 kn set — she was set backward at 0.39 kn over the ground
   with a 125° crab, 24 minutes at waypoint 0. The 09:38 record has the same thing seven times
   over: every PROCEED on that approach was pressed with the SOG reading 0.25 kn. Taking the
   way off *below* the set is surrendering the track, so the slow rung, the hold rung's
   slow-in-lieu and every resume now take the **slowest speed that still exceeds the set** by
   half a knot (survey here), say why, and say when there is nothing slower to take off.

   **And a transit tries the standoff first.** The second live run escaped from the
   *approach*: a detour routed at the bare 3 m buffer ran 9.9 m off Fort Point in the same
   set, and that is the helm rung's band. The approach, a Go-To, RTH, the transit line and
   the punch's own hops are now routed at the guard's standoff where the water allows it and
   at the buffer only where it does not — counted and said on the card and in the banner
   ("N transit leg(s) run inside the 19.5 m transit standoff — expect the guard to slow or
   hold her there"), so a hug is a stated decision rather than a surprise. **And since
   6 October 2026 a transit's standoff is also the water she needs to turn away at the
   speed she will be flown** — his call after two holds at Little Bay ("if the ASV is near
   a danger, it should open the distance from said danger by workable distances within
   constraints toward deeper water"; of the numbers offered, "use the turn radius at the
   plan speed"): the guard's standoff or the hull's turn radius at the transit role's speed,
   whichever is larger (`transitStandoffM` in `static/js/guard.js`, read by the page and
   never re-derived). On the DriX at 20°/s that is 5.9 m at 4 kn, 10.3 m at 7 and 20.6 m at
   14 — where a transit in calm water used to be laid at the bare 5 m buffer, passing a
   charted rock's 50 m disc 5.9 m off at 13.7 kn in a river 400 m wide. It applies to a
   Go-To, a Return-to-Home, a drawn transit and the Upload's transit legs; the coverage
   lines keep the guard's standoff (coverage is the operator's, and a line's turns are built
   on the radius already), and so do the re-approach onto station and the way round a
   contact. Where the water will not allow it the leg is found at the buffer and said, as
   before. The legs between a
   plan's own waypoints keep the buffer: they are the punch's geometry, already built at the
   standoff where it matters. **And the standoff survives the finishing pass** (2026-09-28): the
   Go-To / RTH / resume router searched at the standoff and then ran the keep-right lane, the
   smoothing, the gate and the knot prune at the bare buffer, so every corner they cut was cut
   back to 3 m — round a hull-sized block in a 1.75 kn set, the search's 20 to 23 m came out at
   6 to 14 m. Its result is re-gated at the margin the leg was found at (`keepStandoff` in
   `static/js/passage.js`); the lane stands wherever it is clear of that. The Upload router
   (`routePlan`) had the same pass for its transit legs, and since 28 September its result is
   re-gated the same way. A leg found only at the buffer, where no line keeps the standoff,
   keeps its keep-right lane as in calm water. **The trade this makes, deliberately:** in a buoyed
   channel between two and four standoffs wide (39 to 78 m in a 1.75 kn set), a transit runs
   the centerline rather than the keep-right lane, because the lane a quarter of the width in
   would pass inside the guard's standoff from the starboard bank and the centerline keeps it;
   the lane note reads PARTIAL (`planner_guard_seam` 7g, 7h).

   **And the floor is under every command.** The third live run cleared the approach and then
   stood at the first line's end: the TURN role's speed is LOW, a turn at 1.5 kn in a 1.75 kn
   set does not turn, and the governor flapped low / survey once a second while the role
   classifier flapped turn / line. So `commandSpeed` floors whatever it is asked — the
   governor's turn speed, the corner slow, every resume — at the slowest speed that makes
   way, says so once per asked key, and the punch builds its turns at the speed they will
   actually be flown so the radius it draws is the radius she flies. Calm water is untouched.

   **And the banner says what was measured.** It used to read *"IN EXTREMIS — being set onto
   a dock / pier"*, which the console had never established: it measures that the drift-only
   projection reaches the feature, never how much of the set is closing it. A set 98.9%
   *parallel* to a pier, closing it at 0.02 kn, produced exactly that sentence. It now quotes
   the projection — and calls it the drift rather than a current, because `current.ok` was
   false at every port in the record and what moves the boat there is the wind and wave
   forcing.

   **The guard is cheap enough to run at 4 Hz on a real harbor chart (2026-09-26).** The
   console froze on the water three sessions running: 2 to 6 s stalls whenever the guard read
   *slow* or *hold*, then 123 s solid. Measured on the New Castle chart at the boat's recorded
   position, one deviation search cost 4.6 s — some 5,000 sample points, each walked through
   every edge of land and shallow-water rings 5,000 to 9,000 vertices long — it answered
   "no deviation", and the page asked it again on the very next frame, because only a
   deviation that was *commanded* had ever been put on the 2 s clock. Two changes: the
   keep-out model indexes any ring or shoreline of 256 vertices or more by horizontal band on
   first use, so a point test touches only the edges near it (identical answers, proved side by
   side over 24,500 asks in `tests/keepout_index.js`; that search is now 0.1 s), and the search
   itself runs at most once per `EDGE_REASSESS_MS`, found or not. A slower machine made the
   stalls longer, but the work was the page's own.

   **The ladder is asymmetric: fast to protect, slow to release.** It slows on the frame it
   sees the trouble; it hands the throttle back only once the water has read clear for four
   seconds. One frame's opinion used to be enough, and on 2026-09-10 that put **36 speed
   commands into 35 seconds** — low, survey, low, survey, about once a second — before the
   survey was stopped. The release counterfactual is the *correctness* test ("would the speed
   I am about to restore trigger it again?"); the dwell is the *settling* test, and they
   answer different questions. The dwell restarts every time the water goes bad, so an
   alternating reading never releases at all.

   **And since 2026-09-19 the top rung is damped too — the only one that never was.** It
   alarms on the frame it reads and takes the helm a beat later (1.5 s, about two telemetry
   frames), so one frame's opinion cannot steer the boat. The dwell is on the *action*, never
   on the alarm: the operator is told the moment the console knows, because they may be able
   to answer it themselves. It restarts whenever a frame reads anything else, so two bad
   frames either side of good water do not add up to an escape.

   **And before it stops the boat it asks whether going slower would do.** A deviation cannot
   answer a turn — the console may move a corner, and a reversal is a run of vertices a meter
   apart — but a turn's trouble is *tracking*, and the lever on tracking is speed. Measured on
   a real plan, from the point the guard stopped a survey: at 3.0 kn the projected track
   entered in 14 s; at 1.5 kn it was clear through the whole look-ahead. So the hold rung
   re-asks the question at the low speed first and slows instead of stopping when that
   answers it — a hold destroys the run and hands a stopped hull to the tide, and it has to
   keep answering: if the slow-down is not taken within 2 s (the vessel's `speed_key`, or its
   speed over ground where no key is reported), or stops answering from where the boat now is,
   the hold fires after all.
   It is not offered when the boat is already slow (that answer has been tried) or when the
   drift-only track enters too (that is the helm's case).

   **On a hull that slows in gear the guard asks it as she flies it** (2026-10-03, Andy: "fix the
   guard's model of slowing down"). The DriX takes the console's 1 s command delay, a 3.3 s dead
   time and ~12 s of decay to come from 7 kn to LOW, and the guard took all of it as instant: the
   slow-instead-of-hold walked her at LOW from the moment it decided (at 7 kn it accepted a
   slow-down 41 m from the buffer edge where she needs ~54 m, so in between the hold fired ~7 m
   late), and both slow rungs judged "already slow" by the speed she had been TOLD - which the
   governor's lead puts on the wire ~15 s before she is there. Now the check and its every-frame
   re-check walk her down from the speed she is doing, through the delay and the dead time still to
   run, in gear (`slowProfile`); "already slow" is her speed through the water. A cut counts as
   running - so she is offered the slow-down while she comes down, the slow-instead-of-hold is
   still asked after the SLOW rung has sent LOW, and the time it has run comes off the delay - only
   on evidence (`cutAge`): the console's own last command is that speed, the vessel reports it, and
   her speed through the water is on the curve from the speed she had when it was sent. A LOW sent
   long ago that she has not come down on, or a faster command still on its way (which the SLOW
   rung now replaces), is no cut. And the AIS reach counts the console's command delay, ramped in
   over the last half knot so it stays continuous at LOW (the DriX's ~90 / 96 / 131 m at 6.2 / 7 /
   14 kn). A hull with no measured slow-down is exactly as it was (`tests/coast.js` 26-28b,
   `tests/ais_keepout.js` 11b3, `tests/ais_avoid.js` 24c, 24e2, 24f-24k).

   The escape is its own behavior, never a Go-To — a Go-To's arrival used to re-chain the
   end-of-plan return straight back toward the hazard — and you can see it on the card, stop
   it, or override it from the RC transmitter, which remains the true failsafe throughout. It
   is scored *with the set in it*: a heading that is clear through the water and downstream
   into the pier is not a way out. Among the headings that are clear, it takes the one that
   keeps the **most water between the boat and trouble** along the whole track, not the one
   that makes the most ground: with the set running along a face, the fastest heading over
   the ground runs along the face.

   **It works from inside the buffer too**, which is where it is most likely to be needed.
   From there a heading is a way out when its track never touches the feature, gets out of
   the buffer within the look-ahead, and then stays out for a whole look-ahead — however
   slowly it gets out, because deep in a wide buffer in a strong set, straight out is a slow
   crawl and still the way out. The escape ends a whole look-ahead past the buffer's edge, not
   a few meters outside it. And if **no** heading qualifies, the console **refuses** and says
   TAKE MANUAL CONTROL, naming which refusal it was (every heading enters a keep-out, or none
   gets out of the buffer), rather than offering a confident-looking direction that still
   ends at the pier.

   **The guard's own bar, and the two ways past it.** (Since 2026-09-28 the bar is the top of
   the ALERTS card, in the controls window by default — see the two-window split above.) While the guard is intervening, the
   rung, the reason, the clearance and the operator's way through it all sit in one box on
   the chart — a sentence that scrolls past, with the control it refers to somewhere else on
   the page, is how a survey ends up power-cycled. It offers two answers, and only at the
   two rungs that actually impede the boat:

   - **CONTINUE AT LOW SPEED** — keep surveying, slowly. The console stops *stopping* the
     boat for this situation and holds it at the low speed until you press **RELEASE LOW**
     on the bar (or change a speed selector).
   - **PROCEED — I have assessed it** — the same, at the speed the run's role calls for.

   Neither one switches the guard off. Both keep the alarm, the clearance readout, the
   deviations where there is water, and the helm in extremis; both are recorded in the
   session log as an operator override; and both **stand for the whole approach to that
   hazard** (2026-09-28) and end four ways: it goes in extremis (*"keep going"* was never an
   answer to *"the water is carrying you in"*); a *different* hazard is ahead, said with both
   named; the guard *releases* her — the water reads clear at the speed the plan would restore,
   and has for four seconds, so the hazard is behind her; or a hazard that is *closing on her* — a
   contact under way — is more than 5 m nearer than the range you assessed. A hazard that stays
   put is passed, not closed on; and a press made against clear water that meets no hazard within
   45 s was about nothing, and is dropped rather than kept for whatever comes next. **The treadmill this replaced**, from
   Andy's 28 September log: 58 presses in fifty minutes against one vessel parked on his
   line. The override used to be spent by a single clear frame, and the ladder chatters
   between SLOW and CLEAR around the horizon (slowing pushes the entry beyond 45 s, so it
   reads clear and restores the speed, and the entry comes back inside), so 21 of 35 PROCEEDs
   landed on a clear frame and were thrown away the frame after; the rest lapsed on the 5 m
   give every 6 m down the line, because a parked hazard on the track shrinks the clearance
   by exactly the distance run. The chatter itself had a second cause: the release's
   counterfactual (would the speed we restore put the hazard back inside the horizon?) was
   gated on the *guard* having slowed her, and every press hands the throttle back by
   clearing exactly that flag — so after a press the release fired without it. It is asked
   now whoever holds the throttle. **And the low speed has a home on the bar**: whenever a run
   is held at low on your word (CONTINUE AT LOW, RESUME AT LOW, a pause resume) the bar
   carries **RELEASE LOW — BACK TO THE PLAN'S SPEED**, on its own as *LOW — OPERATOR'S
   AUTHORITY* when the ladder reads clear; it ends a CONTINUE AT LOW override with the latch
   (the hold rung is not left suppressed at the plan's speed on a decision taken about the
   low one); CANCEL OVERRIDE releases it too; and the release note says "still at LOW on
   your authority" instead of promising a speed the latch will not give. Before this the only release was a speed selector in another panel, which fires only
   when its value actually changes.

   **If the guard has already stopped the survey, the bar hands it back.** A `hold` uploads
   a one-waypoint plan over the running plan, so the moment it lands the vessel's plan *is*
   the hold point and the unflown remainder exists nowhere but the console — which is why
   the console keeps it, in the frame before the hold command goes out. And because the
   `hold` rung is only ever reached when the drift-only track is *clear*, a station-keeping
   boat reads clear, so the box that named the hazard used to go out within a frame of the
   survey being stopped and nothing on screen said the run was over. It now stays up as
   **SURVEY HELD — LOITERING**, naming what the boat was stopped off and how many waypoints
   are unflown, with **RESUME SURVEY AT LOW SPEED** and **LEAVE IT HOLDING** (which asks
   first, because the remainder really is gone after it).

   Resuming re-uploads the remainder and starts it, **pausing first** — an upload clears the
   holding state and adopts the *transit* role's speed while the run is still live, so an
   upload sent to a station-keeping boat releases it at the fastest speed on the card before
   the Start that was meant to release it is ever sent. Measured in the simulator: 3.0 kn
   station-keeping → **8.2 kn within four seconds** of the upload, still climbing toward the
   14 kn transit setting, with no Start command sent. Paused first, the same exchange holds
   her at 0.08 kn until the Start. Everything after that is the pause resume: twelve boat
   lengths back down the line, the way back checked against the chart (and *"no chart"* is
   not *"clear"*) and, since 2026-12-07, the way in laid round the vessels not under way in
   the AIS feed, the backtrack — never the resume — given up when that water is foul or the
   point it backs up to lies in such a vessel's clear water, and
   low speed until you press RELEASE LOW on the bar.

   **RESUME AT LOW SPEED is refused when the way on runs into the chart (2026-11-07).** The
   press hands her the same remainder with your override, which is right for a hold you have
   judged (a contact you can see is no threat, a buffer a few meters too wide). It is wrong
   when the remainder itself runs *into* a charted keep-out at the water now. On Andy's S1 the
   falling tide had raised a shoal into line 9's turn, and three presses drove her down the
   same 92 m into the same turn, held again each time. The override lets a hazard pass at LOW;
   it does not make a shoal deep. So before anything is commanded, the route she would be
   handed (backtrack and way in included) is walked against the guard's model, from where she
   is to the end of the first coverage line after hers. If it enters a keep-out (or comes
   within a meter of one), the press is refused: *NOT RESUMED AT LOW SPEED* names what it runs
   into, how far it is from her and how far along the way on (she is backed up first), and
   the water now. It offers the first later line whose whole run (the line, the turn out of it
   and the next line) is clear: *Right-click line N, beyond it, and Resume from here*. With no
   such line it says so and offers none. ROUTE ROUND HER NOW is offered when the hold is a
   charted one, and Stop and punch the survey again at the water it will be flown in always.
   She stays station-keeping and the remainder stays held. A held Go-To, RTH or transit is
   refused the same way and is planned again when you re-command it. A boat already inside a
   keep-out is walked from where the way on leaves it: the way out is the way in's job and is
   not judged, but a way back in after it is, and so is a way out straight across the
   keep-out she is beside. The console's own resume and Resume from here
   are not affected. The refusal is logged (`resume_low_refused`, with both distances). It
   refuses a way on that enters a keep-out, not one that only passes inside the buffer.

   **The banner NAMES what refused each one** — blocked by a keep-out, more than 15° off
   a true reversal, line ends too close together, or a fold an obstacle forced on a
   detour — because a loop exists at *any* spacing, so a shortfall of turning radius is
   never the reason. `Widen the spacing` is offered only when the spacing is actually
   below what a semicircle needs; above that there is nothing to widen towards. The same
   holds for a **teardrop**: its banner blames the line spacing only when the spacing is
   below what a semicircle needs. On a wider pattern a teardrop is one join whose own two
   line ends lie closer together across the line (an area's edge or a keep-out cut the
   neighbors at different places), and the banner says so (2026-11-28; a 500 m survey was
   told its "500.0 m line spacing is below the 29 m").

   **The "not a reversal pair" cap comes from the line spacing, not from the hull**
   (`max(60 m, spacing × 1.6)`, the same factor the reversal gate uses). It was a bare
   60 m until 2026-08-20, which silently threw away *every* generated turn above 122 m
   of line spacing — ordinary deep-water spacing for a larger vessel — while the banner
   blamed a keep-out for it.

   **What counts as a channel is the chart's, first (2026-09-30).** The survey's channel
   rules read one list: the charted **dredged areas and fairways**, plus a corridor swept
   from each port / starboard buoy pair for water the chart charts no channel in (an
   inlet mouth, typically). A buoy pair that brackets a charted channel sweeps **no**
   corridor, and a corridor stops where it would meet charted channel water. It used to
   sweep every pair two gate widths along, however wide: at the Northward Channel
   (Portsmouth) buoys 244 m apart either side of a charted strip about 20 m wide made a
   corridor holding the strip and both banks, so a survey drawn across the channel there
   read as *inside* a channel and was never cut. The keep-right lane reads the same list; the
   transits checked through both harbors route identically before and after (the lane
   engaged on the Lewes routes, and on none of the Portsmouth paths tried).

   **And a buoy pair is two marks of ONE channel (2026-10-01).** A mark used to be paired
   with the nearest mark of the other hand whatever channel that one marked. At Portsmouth
   four of seven pairs crossed channels: three paired Sagamore Creek with the Northward
   Channel where they meet, and one paired Goat Island Ledge with Henderson Point. That
   last one kept a 612 x 678 m corridor over water no channel runs through, so a survey
   drawn across it there was cut. Now a mark pairs only within its own channel, by its
   charted name, with a channel's entrance buoys counted as part of it (the same rule the
   keep-right lane groups buoys by). Unnamed marks pair only with each other. Lewes and
   Bellingham pair exactly as before, and the lane routes there are identical.

   **Turn water.** The keep-out set the turns answer to is *stricter* than the one
   transits use: channel polygons (the charted ones, plus buoy-pair corridors where the
   chart charts none) that none of the clipped survey lines occupy are keep-outs for the
   reversal turns, the reversal straight-hop check and the serpentine ordering — a
   loop may not swing into a navigation channel the survey does not enter, even
   though the channel is deep, is not an enforced keep-out, and a charted pile row
   (individual point features) cannot block a loop that threads between the points.
   A survey drawn *inside* a channel keeps each fragment its lines reach, and routed
   region-hop transits may still cross the channel as ordinary navigation. Refusals
   name the channel in the banner, outline it as a violation, and quote the standoff
   the turns need (`tests/turn_channel.js`).

   **A turn is verified as a TRACK, not as a drawing** (2026-09-10). Every candidate shape
   on the ladder is projected exactly as the runtime clearance guard will project it — same
   integrator, same turn rate, same approach radius, same keep-out model — and a shape the
   hull would fly *through* a keep-out is refused even when the drawn polyline is clear. The
   two used to answer different questions about the same turn, and where they disagreed the
   boat got a plan it was then stopped for flying.

   That also puts a floor under the **waypoint spacing**: no two turn waypoints closer than
   the approach radius. Both the vessel and the guard advance to the next waypoint the moment
   they are within the approach radius of it, so a cluster of vertices 0.20 m apart is
   consumed in one step and the boat is left steering at a point half way round the loop —
   it flies a chord across the inside of its own turn. Measured on a real plan: the same
   reversal, drawn 3.75 m off a keep-out either way, put the *flown* track **1.42 m** from
   the feature at 0.20 m spacing and **4.01 m** at 1 m spacing. Sampling a curve finer than
   the thing that follows it makes the boat fly it worse, not better. An eased turn whose
   settle length cannot ramp across that spacing is not offered at all; the plain arc takes
   the turn, exactly as it would have before easing existed.

   The turn waypoints — the line reversals and the arc points — are drawn
   **unlabeled** (each line already carries its own `L#` label, so per-point `W#`
   numbers are just clutter), and arcs are sampled coarsely (~3 m) so a wide-spacing
   survey doesn't flood the plan with turn waypoints. An arc point is **drawn only where
   it shows**: one off the chart is skipped, and so is one within a pixel of the arc point
   drawn just before it in the same color. Zoomed out, a whole turn lands on a pixel or two,
   and a large area at wide spacing carries tens of thousands of arc points; drawn every
   one, once a second, they took the chart page 2-3 s a frame and it stopped answering
   (Andy, 2026-11-28: *"It seems locked up and is not answering commands"*). Line ends and
   labeled waypoints are always drawn. Turns and any longer transit are
   **nogo-validated**: a transit that would cross a keep-out is **auto-routed around
   it** (grid A\*, drawn amber); only a transit with *no* clear route stays **red**
   and flagged.

   **Real-time water level.** ENC depths are charted to a fixed datum (Low Water
   Datum in the Great Lakes, MLLW in the oceans), which can differ from the actual
   water level by tenths of a meter to over a meter. On startup the console takes
   the vessel's GPS position + the clock, finds the **nearest NOAA CO-OPS tide
   stations**, **interpolates their live water levels** (inverse-distance weighted)
   to the vessel — capturing the spatial gradient (seiche tilt across a lake, tide
   phase along a coast) rather than assuming one station's level everywhere — and
   **adds that to the charted depths** so Punch Out uses the depth available *right
   now* (it refetches every 6 min and on a large move). The keep-out model that every behavior and the
   clearance guard read is rebuilt from the same features once the level moves
   `TIDE_REBUILD_M` (0.1 m) from the level it was built at (`applyWaterOffset`), so a
   falling tide brings drying water and charted rocks back into it mid-run. Only stations sharing the
   vessel's datum are blended, and in the Great Lakes only stations in the *same
   lake* (LWD is defined per lake). **Fallback chain:** real-time *observed* levels
   → NOAA tide *predictions* (projected; ocean/tidal stations only) → the *ENC chart
   datum* itself (offset 0) as the safe default. The panel/card mark predicted (`~`)
   and chart-datum (`!`) fallbacks in amber so you always know which you're on. The applied offset shows in the
   command panel and vessel-status card; a **Water m** field lets you override it
   (e.g. offline), and ↻ forces a refresh. Falls back to the chart datum if no
   station is reachable. It is a
   **planning aid, not a hydrographic-certified ENC engine** — ENC scale/currency
   varies and the operator remains responsible for the plan (a banner says so).
   Needs a connection the first time an area is fetched; features cache to
   `charts/enc/` for offline reuse.

   **Pattern or Bounded** (Andy, 2026-10-16: "For some surveys the boundary box is critical and
   should have a draw mode or an input mode for pre-drawn surveys. Otherwise, allow the unbounded
   survey pattern 3 point draw functionality"). The Survey card's **Kind** row chooses.
   **Pattern** (the default for a new plan) is the three-click survey above. No area applies and
   the Area row is hidden; an area already drawn is kept for Bounded but neither drawn nor used.
   **Bounded** fills an area with the lines: draw it on the chart, or **Import** one drawn
   elsewhere. With no area yet, the card's Draw arms the chart for the area, and so does pressing Bounded
   when that changes the kind or brings the survey back from Search or Waypoints.
   Once it is closed, Draw moves A, B and C, which then set only the lines' start, spacing and
   direction. The choice is saved with the plan (`survey_bounded`); a plan saved before it loads
   Bounded only when its area was closed, which is when an area applied then. A survey brought back
   with its edit (✎) brings its own choice back: Bounded if it was drawn in an area, Pattern if not.

   **Import a survey area** (Bounded): a **GeoJSON** (`.geojson`, `.json`), **KML** (`.kml`) or
   **CSV** (`.csv`, `.txt`) file, read by `static/js/boundary_file.js`. GeoJSON and KML give each
   Polygon's outer ring (a closed line counts as an area, and a MultiPolygon's polygons are areas
   of their own). A CSV has one corner a line, latitude then longitude, or a header naming the
   columns (lat/latitude/y, lon/long/lng/longitude/x). With no header, a first column past 90 can
   only be longitude and is read so, and said. A file of ONE area replaces the card's. What it does
   not use is said in the banner: a hole it cannot use, a column order it swapped. The banner also gives
   the corners, the area in km² and where its middle is from her, and the chart is taken to it. A
   file it cannot read changes nothing and says why. Refused files: a KMZ (unzip it), a projected
   file (not degrees), a line that does not close, under 3 or over 20,000 corners, corners on one
   line, and anything over 20 MB. In the controls window the picker opens there; the file is read
   there and its text sent to the chart, which imports it.
   **Since the review of 2026-11-29:** a CSV whose header has a column naming each corner's area
   (an id, an area, a block, a target, a polygon, or a name) is read as one area for each of its
   values, named by it, and said - it was one ring joined across them all; a line ending in its
   separator is a corner, not a header. A value that comes back after another's is another area of
   that name, numbered (since 2026-12-11; it was read as one ring and refused as crossing itself). An outline that crosses itself is refused naming where (it was refused as "its
   corners lie on one line", or taken with the difference of its lobes as its area), an area over the
   180th meridian is refused in those words, and a GeoJSON whose `crs` names anything but degrees
   of longitude and latitude is refused by that name. Names left alike in a list are numbered,
   "North (2)", so its surveys can be told apart.

   **An area's holes, its file's spacing, and a file written latitude first** (2026-12-11, step 6 of the
   outstanding-issues list; the operator's calls: "Cut lines at holes", and a file's
   `line_half_width_m` is the spacing itself). An area's holes - a GeoJSON polygon's inner rings, a
   KML polygon's inner boundaries, up to 200 - come in with it, and no survey line runs through
   one: each line is cut at a hole's edges and the pieces either side kept (`patSourceAll`, through a
   grid of each hole's edges), and the chart draws the hole open inside the area. A hole that crosses
   itself, encloses nothing or lies outside its area is left out, and said. The holes are saved with
   the plan (`boundary_holes`), a survey's settings and the area list, and the session log records
   them as counts. A file's `line_half_width_m` - a GeoJSON property, a KML placemark's extended
   data, or a CSV column holding one value down the area - is the area's line spacing, 0.1 to
   10,000 m, laid as a spacing set, so the depth's default never replaces it, unless a spacing set on
   the card stands, which the banner says. A GeoJSON naming EPSG:4326 written latitude first is read
   so where that puts it nearer her, and said (it landed at 70 S). And a default spacing never asks
   for more lines than a pattern draws (600): it is raised to the least tenth of a meter whose lines
   fill the area or box, and the note under Spacing says so (`tests/boundary_file.js` 9g-9k, 5t, 5u,
   5e8, `tests/survey_area.js` 10-10d, `tests/depth_spacing.js` 23-24, `tests/mission_store.py`
   16t, 16u, 19i, 23b).

   **The corners on a straight edge go** (2026-11-27; Andy's survey area of 5,999 corners was
   refused at the 2,000 there were then). An exported area often carries corners part way along a
   straight edge: a densified line, or a raster outline's steps. A corner within 1 mm of the edge
   that replaces it is dropped (at most 256 in a row), so a curve keeps every corner its outline
   needs. The 20,000-corner limit counts the corners kept, and the banner gives both counts. On the
   chart an area's ring is drawn through every corner and, while it is edited, its corner dots one
   every 8 px; the
   lines are clipped to it through a grid of its edges (`ringGrid`, `static/js/geometry.js`), each
   line asking only the edges near it, with the full scan's answer bit for bit
   (`tests/survey_area.js` 9).

   **The area stands out on the chart** (2026-11-30; Andy: "Imported boundary lines need to be
   more distinct in the display"). The area was a thin lilac line with no casing, under the 3:1
   contrast WCAG asks of a graphic against the chart's white water, and it was lost under the
   pattern it frames, among the chart's own thin magenta lines and the keep-out hatching; a list's
   other areas were fainter still. Its line is now drawn on the passage's dark casing (below), with
   a band of lilac along the inside of its edge, a mark no other line on the chart carries. A list's
   other areas are dashed, in a dash no other line on the chart draws, on the same casing and
   banded the same way (an area too small on the chart for the band keeps its line), their numbers
   on a dark halo, and an area already in the plan is dimmed. An area drawn by hand looks the same;
   one still being drawn is dashed, with no band. The corner dots, the handles a corner is dragged
   by, show only while the area is edited (the Area row's Draw): drawn all the time, a dense
   imported ring's dots beaded over its line. The areas are drawn over the chart and its keep-out
   hatching but under the marks, the AIS contacts, the trail and the plan, so the heavier ink
   never covers a channel mark on an area's edge or the line labels of the survey laid in it; the
   chart's other buoys, beacons and dangers - its red crosses - are drawn again over an area while
   one is shown. The band and the tint are even-odd, as the pattern is clipped, so a ring drawn by
   hand that crosses itself is not banded where no line runs.
   **What is this line?** names an area as the survey area, banded inside, or as one still being
   drawn and not closed yet, and a list's other areas by their number, name and whether they are
   in the plan. The playback page draws a recorded area in the same ink, under the plan's lines,
   wherever the plan was Bounded (`tests/boundary_file.js` 5e-5e7, `tests/identify_layer.js`
   3d-3f).

   **A file of several areas is a list** (2026-11-27; Andy: "a GEOJSON boundary survey file may
   come in with multiple survey areas. Generate a process to define each independently and
   sequence them for survey"). Every area in it, up to 200 and 150,000 corners in all, is listed
   under the Area row. Each is named by its feature: a name or title, an id (`area_id`,
   `target_id`, `survey_id`, the feature's own), or both ("P01 North Ledge"); else "Area n".
   The list runs **in the shortest run from her** (`areaRunOrder`): nearest first, then every
   crossing in the run undone. The first area is put on the card, Bounded, its pattern laid across
   it. Then, area by area: set up its pattern, **Punch Out**, **Add to plan**. The survey added is
   named after the area and tagged with it (`area`: "<list>/<area>"), and the next area comes onto
   the card by itself at the same line direction (the default, said so, when the survey added had
   no spacing point), its spacing its file's own where the file gives one, else 3 × the shallowest
   charted depth in its own water (both above): every
   area is different. The carried spacing stands only until that lands, or where the chart gives
   none. The plan's order is the run order. A row's **Load** puts any area
   on the card (not while Punch all runs), asking first when that would throw away an edit, a Punch
   Out or a pattern moved since it was laid; an import of a list over an edit or a punch asks the
   same, and declined leaves the card as it was. **↑ ↓** move it in the
   order, and **Remove** takes it out of the list (importing the file again brings it back).
   **Shortest run** puts the list in order again from where she is now. **Clear list** asks, then
   drops the list, its tiles on the Tiles card with it; the surveys already added stay in the plan. A row reads ✓ and its survey once
   the area is in the plan. That is read from the plan, so deleting the survey puts the area back
   in the list's work. The same file imported again is the same list, its order kept; another file
   replaces it. Only the area the list put on the card is the list's, and only while it IS that
   area: the ring the list put there (a corner dragged is still the area) or, after a reload, one
   that matches it corner for corner - a corner count alone would take another area of the same
   count. On Pattern, or with a corner added or taken away by hand, the survey added is an ordinary
   one, neither named nor tagged, and nothing advances; a one-area import, Clear, or a survey's own
   area brought back to edit ends the link. The console keeps the list beside the plan, not in it - nothing the boat flies reads
   it: `mission.json.areas.json` (the areas, written once, at the import) and
   `mission.json.areas-state.json` (the order, the area on the card, the spacing carried), served
   by `GET`/`POST /api/areas`. A state posted for a list the console does not hold is refused (409),
   and the page sends no state after a list the console did not take. A list's command record in the
   session log is a summary, not its corners. **Reset** clears it with the plan.

   **Several files at once** (2026-11-29; Andy: "Is it possible to select multiple boundary files
   simultaneously"). **Import** takes several files in one pick (Ctrl- or Shift-click them), and
   their areas make one list, as a file of several does (`mergeBoundaryFiles`). The files are taken
   in the order of their names, so the same files picked again are the same list, its order kept.
   An area keeps its own name; a file's lone unnamed area is named after the file, and the areas of
   a file of several carry the file's name first ("blocks · Alpha"). The list's limits hold for the
   files together: 200 areas, 150,000 corners and 20 MB. A file that cannot be read refuses the
   whole pick, naming it, and nothing is imported: a list quietly short of an area would leave that
   area unsurveyed. One file picked works as before.

   **Arbitrary survey-area boundary.** The Survey tab's **Area** row (Bounded) draws a **CAMP-style
   survey-area polygon** — press its **Draw**, click the chart to drop points, click the first point to close
   (vertices are draggable while Draw is on, and their dots show only then). The survey lines are clipped exactly to that polygon,
   including concave shapes (legs crossing a notch split into two). **With a boundary
   closed, the lines are laid across the boundary itself** (2026-10-11), at the pattern's
   bearing and spacing, so it stays full of lines end to end through any change of
   Direction or Spacing. They used to be the A-B box's lines clipped to it, and a new
   bearing reshaped the box: turned, it stopped reaching the boundary's corners and the
   outer lines vanished. A, B and C still set the bearing and spacing, the start side
   (A's) and the alignment of the leftover margin; Line len, Width and the line count
   are then the boundary's. Next to an edge the lines are not parallel to, the strip
   between the edge and the nearest line can be up to one spacing wide (true of any
   parallel lines); inside, every point is within half a spacing of a line. It **composes
   with Punch Out**: the boundary keeps lines *inside* the area, ENC features keep
   them *out* of hazards / shallow water. The boundary **persists** (saved in
   `mission.json`, so it survives a reload / a session at sea), and the Area row's
   **Show** shows / hides the boundary overlay — hidden, it still clips the lines;
   drawing the area always shows it.

   **ENC nogo — every behavior avoids it.** On the first GPS fix the console
   extracts the ENC for the operating area and builds a persistent **nogo model**:
   shoreline + manmade structures (piers, docks, dolphins, breakwaters, locks…) +
   water shallower than **1 m corrected** (charted depth + live water level). `NOGO`
   toggles the red overlay, and while it shows, a **NOGO KEY** at the bottom left of the
   chart names each of its symbols (2026-10-18): the keep-out and its edge, speed-limited water
   and a charted speed zone's dashed edge, the survey's depth window, water no chart
   covers or could not be read, the seabed's gaps, and what was read off the chart's picture -
   drawn in the overlay's own colors, the depth floor in force in its first line. **Since
   2026-10-19 the console's two rules are hatched, not washed** (Andy: the key "reveals user
   interpretation limits with the current color pattern versus the ENC"): a keep-out is a faint
   red wash under near-opaque red lines at 45 degrees, and speed-limited water - a state's shore
   band or a charted zone - the same in amber at 135 degrees, so the two read as two textures
   before they read as two colors, a keep-out inside a speed band shows as a cross-hatch, and
   either stays legible over any fill of the chart's own (land's tan, a dock's orange, the white
   of the water) where a second wash only muddied the first. The survey window, a planning aid
   and not a rule, is a teal wash (it shared the rules' amber). Why hatching: a thematic overlay
   reads best in a visual variable the base map does not use (Bertin, *Semiology of Graphics*);
   orientation and hue are separable pre-attentive features, so the two rules stay apart for an
   operator who cannot tell red from amber (Treisman and Gelade; Ware, *Information
   Visualization: Perception for Design*); fine lines need luminance contrast to be seen at all,
   so the lines are near-opaque over a faint wash (Ware); and the ENC presentation standard
   itself (IHO S-52) draws a regulated area as a hatched, bounded region, the symbol a mariner
   already reads as "an area with a rule". Checked in simulation: the hatch survives
   deuteranopia, protanopia and a luminance-only rendering. Drag it anywhere by its title, resize it by its corner (both kept, like
   every chart card), and fold it with its ▾ button. *Every* commanded motion routes clear of it — Go-To and
   RTH route around it (or refuse an unreachable target), search and survey legs clip
   to clear water, and the transit **to** a survey (boat → first waypoint) plus every
   inter-line transit is routed around obstacles at **Upload** (the ENC-clear path is
   drawn green from the boat, shrinking as it goes). Where no chart covers the water at
   any scale the console warns and routes direct — verify the plan. Where a chart
   exists but NOAA did not serve it (2026-10-18, after a Go-To at the Canaveral lock
   ran over land), nothing is routed, not even straight: the command is refused saying
   so, and the chart is read again every 30 s while she has a position fix - with none (no
   link, or a link that reports no position) nothing reads it again by itself, and the Nogo
   row's tip says to press `NOGO`, which reads it at once, round the place the failed read was
   for (2026-12-06). The earlier read's zones are not drawn or planned round meanwhile: the
   NOGO row says, in their place, that the chart over her could not be read, and shows zones
   again once it is.

   **Locks (2026-10-18).** A lock's gates are keep-outs like any structure, so no route
   runs through a lock by itself. When a Go-To is refused and a lock lies between the
   boat and the point (two lock gates facing across a chamber, found on the chart; not
   for a refusal about depth, nor for a way that merely passes beside the lock), the
   alerts card offers **TRANSIT THE LOCK** (**NO** declines it). Taken: the way on from
   beyond the far gate is planned first (a lock she could not be taken out of is not one
   to take her into); she goes to hold 60 m short of the near gate; **GATE OPEN - GO IN**
   takes her slowly along the chamber's axis to hold in the chamber, the NEAR gate alone
   taken out of the keep-out model for this - the guard's and the planner's alike; the
   closed far gate stays a wall; **FAR GATE OPEN - GO ON** takes the far gate out and the
   near one back, and sends her out slowly along the axis and on to the point; once she
   is past the far gate the gates are keep-outs again and the speed is released. Nothing
   passes a gate but on your word, and the transit's own points are taken exactly or not
   at all: a hold point the planner would move is a refusal, never a run through a waived
   gate. The transit owns no run but its own leg: Stop, Pause, Hold, E-STOP, a Go-To, an
   RTH, an Upload or a passage ends it, the gates coming back unless she is inside the
   lock, and the end-of-plan RTH chain and a passage's rejoin stand down while it holds
   her. **CANCEL TRANSIT** ends a taken transit at any stage (on her way at a gate, she is
   held first); inside the lock the gates stay out of the model until she is out of it.
   The console does not talk to the lock: calling it is yours. A reload ends a transit
   (the gates come back, and the guard holds her if one is ahead), and a boat found INSIDE
   a lock is offered GO ON from where she is. Seen live on a scratch console at Canaveral,
   with NOAA serving that chart only in part all evening (17 reads, never whole): a Go-To
   through the lock was refused, "the target lies in water whose chart could not be
   read", where the evening's had gone over land, and the lock was found as charted - two
   lock gates 200 m apart, 27.4 m wide. A whole transit has not yet been run live: it
   needs that chart served whole; tests/lock_transit.js drives every stage through the
   page's own code. The 2026-10-18 review found three defects in the first build and
   repaired them the same day (done declared inside the chamber; nothing ending a transit
   another command replaced; a moved hold point run to through a waived gate):
   docs/review-2026-10-18.md.

   **Speed zones: the law's limit holds her speed** (Andy, 2026-10-16: "Build a bounded area that
   overrides commanded speed and lowers to legal speed. this releases once the ASV is clear of the
   area and it returns to commanded speed"). A speed zone is water where a rule sets her speed. The
   console reads them from two places:
   - **The chart's own.** A restricted area whose text gives a speed, for example the right whale
     Seasonal Management Areas (10 kn, binding only vessels 65 ft / 19.8 m and over, so not these
     hulls) or "5 knot speed limit". A regulated area the chart names only by its citation is read
     from the regulation: **33 CFR 165.101, Kittery, Maine**, by the Naval Shipyard beside New
     Castle, is 5 mph (4.3 kn). NOAA's chart has a no-wake category but uses it nowhere in the US.
   - **The states' GIS**, merged into the chart the console serves (`speed_zones.py`, cached under
     `charts/speed/` for a week): Florida FWC boating restricted areas and manatee zones, North
     Carolina WRC no-wake zones, Maryland DNR speed zones and DC no-wake zones. A seasonal or
     conditional rule is applied at all times, the most restrictive of its regimes, with its
     condition kept in the zone's text. A record that is not a speed rule (no entry, no anchoring) is
     skipped and counted. **New Hampshire, Maine and Massachusetts publish none**: their rules are
     distances, and all three are modeled from the chart's own features (next).
   - **New Hampshire's, Maine's and Massachusetts' rules** (Andy, 2026-10-16: "model the NH and ME
     shore distance rules", then "model the MA shore distance rules").
     **New Hampshire** (RSA 270-D:2 VI): headway speed within **150 ft** (45.7 m)
     of shore and docks, except in the federal channel of the Piscataqua between buoys R2 (Wood
     Island) and R12 (opposite Sprague Terminal). The channel is the chart's "Piscataqua River
     Channel" fairway and its reaches dredged to 8 m or deeper, not the shallow side channels. Also
     headway passing under every bridge (RSA 270-D:2 I). **Maine** (12 MRSA 13068-A(13)): headway
     within **200 ft** (61 m) of any shoreline, mainland or island. A dock is not shoreline there.
     **Massachusetts** (323 CMR 2.07(3), headway capped at 6 mph by 2.02): headway within **150 ft**
     of a marina, boat launching facility or float, and **in every channel**, and under bridges.
     On the chart, marinas are its harbor facilities ("yacht harbor", or no category given) and
     small-craft facilities. Launches are shoreline constructions of category "ramp" or
     "slipway", and floats are floating docks. Channels are the fairways and dredged areas, except
     those named as anchorages. The law lets a channel post a higher speed, but the chart can't
     say which channels do, so every one is held to headway (his choice when asked).
     The shore is the chart's land, islets and coastline (and in New Hampshire its docks, piers and
     wharves). Which state's water she is in comes from the US Census state boundaries, served
     with the chart (`speed_zones.py`, cached a month), each state asked only where its rough box
     reaches the chart. New Hampshire and Maine meet down the middle of the Piscataqua. Where a
     state's line could not be read, that state's rules apply in its box, wherever no line that
     was read says the water is another's; water that could be either of two states gets both
     states' rules. Not modeled, because the chart does not say where they are: rafts, swimmers,
     swimming areas, mooring fields and other vessels in New Hampshire; marinas and approved
     anchorages in Maine; rafts, swimmers, shorelines used for swimming, bends and blind turns in
     Massachusetts. On the chart each shore or facility band is hatched amber (a faint wash under
     amber lines at 135 degrees - the speed rules' own texture since 2026-10-19, the keep-outs'
     red runs the other way) in its state's own water, with a solid amber line at the rule's
     distance; the exempt channel is left clear. Massachusetts' channels and bridges are drawn
     as amber dashed areas, hatched the same. The ramp and marina
     categories are new to the chart reader, so a chart area cached before today gets them when
     it is re-read, within a week.

   The **speed governor** commands the slower of the job's speed and the zone's. It starts before
   the zone, by her slow-down distance plus a margin, so she is at the zone's speed on its edge. It
   holds that speed until she is clear of the zone by her own length (10 m at least), then her
   commanded speed comes back. A zone she is slowing for stays held while her route still meets
   it, however short her slowing makes the slow-down distance. If her route turns away from it, the
   banner says the zone "is no longer on her way", not that she is clear of it. A numeric limit
   takes her fastest speed at or under it, and a no-wake zone that gives its speed ("5 knot no
   wake", "No wake - 5 MPH") is that limit. "No wake", "headway", "idle", "slow" and "speed
   restricted" with no number are flown at the plan's **No-wake kn** (the Engineering card; 5 kn unless
   set - since 2026-11-20, before which they took her slowest): her fastest speed at or under it,
   and under a law's own cap where it has one (Massachusetts' 6 mph). New Hampshire, Maine and
   Massachusetts define headway as the slowest speed that keeps steerage way: set No-wake kn to
   her slowest to follow that. A zone never raises her speed.
   It stands aside for the guard's slow-down and hold, a drift-in, and an escape (collision avoidance
   comes first). A page that cannot say which leg she is on still caps her by position and puts her
   speed back when she is clear. The zone taking her speed and letting it go are each said in a
   banner and logged (`speed_zone`). The Mission Status card's "for" row says which zone and until
   when. Zones are drawn in amber with their rule - hatched at 135 degrees since 2026-10-19, the
   one texture for every water a speed rule holds her slow in, the shore bands too. One that does
   not bind this hull is not drawn (Andy, 2026-11-28: "don't display these" - the right whale
   areas, gray and labeled "10 kn (65 ft+)"); in one, a note says once that it does not bind her.

   **The plan's harbor speed** (2026-12-13; the Engineering card's **Harbor kn**, blank = off, the default,
   and **Harbor m**, 1000 m unless set; `harbor_kn` / `harbor_m` in the plan). While a passage or
   its way home is sailed, a ring of Harbor m round each of its ports - the departure (her
   position when it was planned), each fuel stop and the arrival; on a way home its fuel stops
   and home, never where it started - is a zone like these: led before, held inside, released
   clear by her length, never a raise. Said and drawn as HARBOR SPEED (a pale blue dashed ring,
   not hatched), its records marked `harbor: true`. The passage's fuel charges the ringed miles at
   the dearer of the two burns, and a section's tide window counts the slower minutes. A Go-To, an
   RTH or a survey is never held by one. Ops manual 6.2.2, 8.7.3, 8.7.4, 11.1.3; tech manual 6.1.1,
   7.4.3 (`tests/harbor_speed.js`).

   **Entering a new area downloads *every* published layer.** The extract used to fetch
   only the ~45 classes the keep-out roles named, and that was the wrong trade: a cache
   cannot know what it doesn't contain, so a role added later was invisible to every area
   already cached. The extract now holds all 203 layers the harbor band publishes — the
   named ones role-tagged as before, the rest carried as `extra` — which makes
   classifying a new class a decision about data already on disk rather than a refetch of
   every operating area. `extra` is chart *context* and reaches the keep-out model as
   nothing; `tests/enc_roles.js` check 7 is what keeps it that way, since a harbor where
   those 1,556 features became obstacles would be one solid keep-out. Pre-warm the cache
   for every port in the registry with:

   ```bash
   python tools/warm_enc.py
   ```

   It reports **per role, not just a total**, and that is deliberate: ENCDirect reports
   failure as a normal-looking *empty* layer, so a bare feature count cannot tell a quiet
   harbor from a fetch that half-failed. A coastal extract with soundings but no
   shoreline is flagged rather than reported as open water. `--list` inventories what is
   cached and at which version; `--base <id>` warms one port.

   Three kinds of feature joined the model in the same pass, each previously fetched by
   nothing: **obstruction *lines*** (a submerged barrier or a line of piles charted as
   one object — the point and area forms were already fetched, the line was not),
   **bridge supports** (a pylon is a pier that happens to hold something up), and
   **cardinal buoys** (which are placed to mark a danger, so they are hazards —
   deliberately *not* lateral marks, which would let them invent a channel out of
   a warning). The bridge **span** is fetched to draw and is *never* a keep-out: a
   `Bridge_area` covers the water it crosses, so enforcing it would refuse passage under
   every bridge on the chart. Also fixed here: `Restricted_Area` had never resolved to a
   real published layer name, so the operator's "Dredged / restricted" enforcement had
   only ever enforced the dredged half of what it said.

   **Floats the vector service leaves out are read off the seabed's own gaps.** At
   Pepperrell Cove (Kittery Point), survey lines and transits ran straight across the
   floats off the town piers. They are **pontoons**, and NOAA's vector service publishes no
   pontoon layer at harbor scale (only the coastal band lists one), so the extract held nothing there. The chart-image read
   didn't catch them either: their outlines lay exactly under the depth areas' own
   boundaries, which counted as "already charted". But S-57 tiles the seabed with depth
   areas, land, dredged areas, floating docks, hulks, pontoons and unsurveyed areas, with
   **no gaps and no overlaps**. So every pontoon is cut out of the depth areas around it,
   and the depth areas *are* served. On each extract the console cancels every edge two of
   those polygons share. What's left outlines the holes, and every hole wholly inside the
   extract becomes a keep-out with its exact charted shape. On his New Castle extract that
   is exactly the two floats (62 m² and 194 m²) plus one more at the shipyard. Lewes has
   none; Los Angeles has seven, the San Pedro waterfront's floats. The gaps follow the
   structures toggle, are outlined in **orange dashes** on the NOGO layer, and are counted on
   the Nogo row as *+N seabed*. An extract that arrived without one of its seabed layers is
   **refused**, because a missing depth layer would read as one gap over the whole area. The
   row says the check was not made. Since 2026-11-21 the chart is read from NOAA's cells, which
   carry the pontoons themselves (below). A pontoon area fills its own hole, so on the cells the
   check finds a gap only where the chart holds something the console still does not.

   **A dashed line whose dashes each end in a dot is a symbol, not a pier (2026-10-01).** At
   Bellingham a survey was cut along a 1.4 km line the chart draws southwest from the Whatcom
   Waterway: short dashes, each with a dot on one end, the chart's mark for a cable way.
   NOAA's vector service carries no object along it, so nothing explained its ink. The
   chart-image read, which joins a pier drawn in pieces into one, chained 103 of the dashes
   into a single 1,440 m "structure" counted as attached to the shore. A chained line at
   least half of whose pieces end in a dot is now refused as a **dash-dot line symbol**. It
   is never a keep-out and never a footprint (a bending one would otherwise have been read as
   a marina), and it is never reported as a detached structure. A single piece with a dot at
   its head is still a pier. Over the same tiles the read now finds nothing at Bellingham; over
   the Kittery Point, New Castle and Fort Point piers it finds exactly what it found before.

   **Every chart read is kept, and a plan spread over a harbor is read in pieces (2026-10-02).**
   The page used to keep only the LAST chart-image read. A read of other water replaced it, and
   a refused read emptied it, so every pier found before left the keep-out model the planners and
   the clearance guard use. The read's budget is 256 tiles: at 43° N about a 0.9 km square at
   full detail and about 3.5 km at the coarsest zoom it accepts. An Upload read ONE box over the
   boat and every waypoint, so a plan spread wider than that read nothing at all and dropped the
   piers each survey's own punch had found. Now every read of the present chart extract is kept,
   and the reads are merged: a pier two reads both found counts once, the finer read's (at the
   same zoom, the later one's). Water already read at the detail it would get, or at zoom 18, is
   not read again. A refused or failed read adds nothing and takes nothing away; the banner and
   the Nogo row say which water was not read, and stop saying so once it is. A structure only a
   coarse read found is kept even where a finer read looked, because a tile that read never
   received is blank paper and reads exactly like open water. An Upload reads the whole box when
   it can, and otherwise its **transits leg by leg** (the boat, then each survey's first and last
   waypoint, in boxes that can each be read, at most 16, and it says so if the route ran past
   them). It then reads **each survey's own water** at its own detail, unless the punch's read
   already holds it. Since 2026-11-14 an Upload reads only the boxes where the read can find
   something, as a passage section does (below); the 16 are counted among those. A Go-To, a
   Return-to-Home and a drawn transit still read their one box, and a box too big is refused at
   once, as before. A new extract still drops every read.

   **A route stays inside the water the chart was read over (2026-10-03).** The keep-out model
   holds the features of one box, the extract's, and outside that box it holds nothing, which
   every clearance test reads as open water. A Go-To, an RTH, a transit or an Upload reads the
   chart over a box round the boat and the target (padded 300 m and joined to the operating
   area), but the router's search can reach kilometers past the straight line between them. On
   a fresh console, a Go-To from New Castle up the Piscataqua to Adams Point ran 429 m past its
   box; replayed against the full chart, 21 of its 402 legs crossed land, rocks or water too
   shallow. The planner now refuses any route that comes within 100 m of the box's edge, and the
   command reads the chart over the route it was refused (padded 1 km) and plans again: up to
   three reads, each over the water the last route used, with the banner saying which read it is
   on. On that Go-To one read was enough, and the replanned route is clear on the full chart. Over
   96 commands on his chart, the old code sent foul legs on 28 of them; no route the new code
   sends has any, and none is more than 2% longer than a plan on the full chart. Go-To, RTH, a
   drawn transit, Upload and Resume-from-here all read further this way. A read that fails (the
   chart service offline, an extract missing a layer) leaves the model of the water already read
   in place, and the command is refused, saying why. A wider read of the same chart keeps the
   piers and floats the chart-image reads found earlier. A command whose own target lies past what
   the console can read (the server extracts at most 2.0° on a side; 1.5° until 2026-10-14) is refused at once, without
   planning, and the refusal names the extract it would take. A box that size used to be asked
   for anyway: the server refused it, the refusal emptied the model, and the Go-To was planned
   straight, unchecked, with the guard blind. The hold disc a command carries is kept inside the
   water read, too. The transit estimate on the Lines card marks a route over water not yet read
   as an estimate, not as unroutable. The automatic way round an AIS contact and the vessel's
   re-approach to her hold do not read further: a way that runs past the chart is refused by
   name, and she stays where she is.

   **The chart in layers, and water no chart covers (2026-10-11).** The server used to read each
   box at ONE scale: NOAA's most detailed usage band with any data anywhere in the box. Inside the
   box, wherever that band has no chart, the extract held nothing at all (no land, no depths, no
   hazards), and every planner and the clearance guard read that as open water. Measured on the
   operator's own cache: an extract from Portsmouth to Cape Cod, read at harbor scale, had depth or
   land under 43% of its box; two other wide reads, 81% and 88%; the 10 km operating box at
   Portsmouth, 99%. Now the chart is read in fixed **0.25° tiles**, each cached once complete. Each
   band's coverage outline (NOAA's M_COVR) says where its data is, and within a tile every square
   (down to 0.25/128°, about 217 m north-south) takes the most detailed band that covers it whole:
   harbor, then approach, coastal and general. The harbor chart is served whole; a coarser chart
   is cut to the squares it applies in. In the squares a finer chart's outline runs through, both
   charts' hazards apply: a strip at most one square wide with a few extra keep-outs, never one
   missing. The edges two cells of one chart share cancel, so the seams of NOAA's harbor-cell grid
   cost nothing (checked on the six real Portsmouth cells). Water no chart covers at any scale is
   **unread**: drawn gray with the NOGO zones, named on the Nogo row (*unread*), and a route through
   it, or within 100 m of it, is refused at once ("the route runs through water no chart covers"),
   because no wider read can chart it. A square whose chart could not be read is outlined as well,
   and the refusal says to command it again once it can be read. Only the boat's own first 100 m is
   excused (2026-10-18): a route that runs on through unread water, the square she is in included,
   is refused until the chart there is read - RTH as well. (The whole square she was in used to be
   excused, and at the Canaveral lock that square was a 25 km chart tile: the Go-To ran 856 m over
   land the model never had.) A band whose coverage could not be read (2026-10-19) makes the water
   it might cover unread water that FAILED - the tile is read with the bands whose coverage is known,
   and never from a coarser band in the unknown one's place; its cached coverage of any age stands
   in first; the finest band's coverage unknown with no copy fails the tile whole. A tile with a
   failed layer is served once and not cached. A read asked to plan a route further that
   arrives without some of its layers is USED (2026-10-18), with the earlier read's features of those
   layers kept; it used to be thrown away whole, with the land it had brought. The seabed-gap check runs on the harbor chart
   alone, which is served whole, and a hole a coarser chart's seabed fills is where the harbor chart
   ends, not a float. A coarser chart's piece is drawn with no outline along its cut, and the
   chart-image read doesn't take the cut for charted ink. The first read of the Portsmouth operating
   box took 59 s (two tiles, every layer of the harbor chart); a box offshore toward the Isles of
   Shoals (six tiles) took 57 s more and filled the water past the harbor cells from the coastal
   chart. Read again, both come from the tile cache. The older per-box caches (`features_v5_*`) are
   no longer read, so an area visited only before this change has no chart offline until it has been
   read online once.

   **NOAA's chart cells, read here (2026-11-21, phase 1 of an S-57 chart source).** ENCDirect's host
   stopped answering on 21 November; NOAA's S-57 cells (charts.noaa.gov/ENCs, the same charts) did
   not. `s57.py` reads a cell with the standard library alone - ISO 8211, the base cell and its
   update files in order, vector topology to points, lines and rings, the area's holes - and gives
   its features as ENCDirect serves them: the same layer names, the same value forms (ENCDirect's
   own words for a category, its blanks, INFORM cut at 254). The S-57 object and attribute
   catalog is GDAL's three tables, in `data/s57/` with GDAL's MIT notice; NOAA's cells are not
   kept in the repository. `tools/s57_match.py` checks it against a cached ENCDirect read: on 14
   harbor areas, every feature ENCDirect served from a current cell paired with one read here, the
   same geometry and every kept property equal; what did not pair lies at the read's edge, in a
   cell NOAA re-issued after the read, or in a canceled cell ENCDirect still served. ENCDirect
   also lags the cells' weekly updates by days to weeks, and never served some classes at all -
   pontoons above all. Since phase 2 (below) the console reads its chart from them.
   `tests/s57_reader.py`.

   **NOAA's cells as the console's chart source (2026-11-21, phase 2).** The console now reads its
   chart from NOAA's cells (`enc_cells.py`, over `s57.py`), and ENCDirect only where they cannot be
   had. Each band of a tile comes whole from ONE source: when a band's cells cannot be had, its
   coverage and its features both come from ENCDirect, never half from each. A cell is downloaded the
   first time it is needed (`charts/s57/cells`, one zip an edition, the superseded one removed) and
   parsed once; its read is kept in `charts/s57/read` (about 2.5 MB a cell) and read back after.
   NOAA's catalog of cells is fetched again once a day. When a cell's current edition cannot be
   downloaded and an older one is kept, the older one is used, the chart answer says so, and the tile
   is not kept, so it is read again. A host that does not answer is left alone for 30 s, by every
   process. Each class takes the name ENCDirect gave it in that band, so every role, rule and page
   check reads the cells unchanged. What ENCDirect never served now arrives: the harbor chart's
   PONTOONS are docks, kept clear and drawn like piers (a pontoon area is a `dock`, a pontoon line a
   `dock_line`), and every other class it did not serve, in any band or in that one (virtual AIS
   aids, magnetic variation areas, a submarine pipeline on the harbor chart among them), is carried
   as `extra`, never a keep-out. On the Portsmouth tile
   (-70.75, 43.0) the harbor band matches his ENCDirect read role for role, plus 339 pontoon lines
   and 3 pontoon areas. The 3 areas are exactly the 3 floats the seabed-gap check found there
   (Pepperrell Cove's two among them): held now as the chart's own pontoons, so the check finds no
   gap. A tile read cold took 10 to 17 s; one read with the cells' reads kept, 4.6 s. The chart
   card (`SRC`) is read from the cells too, its titles from NOAA's catalog. Tiles are now `tile_v4_`.
   An ENCDirect tile (`tile_v3_`) is read again from the cells before it is served. It is served,
   clearances and all, only when that read fails, so the first look at each cached area after this
   change waits for a read. Two things still come from ENCDirect's host: the chart picture (`CHRT`),
   which is blank while that host is down, and the fallback above. `--enc-source encdirect` puts
   the old source back. `tests/enc_cells.py`.

   **The review before the merge (2026-11-21, phase 3).** An adversarial review of phase 2, its
   fixes one commit each. *A feature read from two updates.* Each feature now names the edition
   and update it was read from (`<CELL>_ED<n>_UP<n>:<record>`). Two neighboring tiles can hold one
   cell read at different updates until the older tile is read again. The chart over both used to
   keep the first tile's copy of each feature, so an update that moved an obstruction across the
   tile edge was dropped, and the obstruction stood where the old update had charted it. Now the
   newer update's copy is kept. A new edition renumbers its features, so two editions' copies are
   both kept until then. `tests/enc_cells.py` 4c, 4d. *A catalog that cannot be refreshed.* Only
   the process whose refresh failed knew. The next tile's process, held off from asking again,
   read the old copy as current, and its tile was kept a week as whole. Now any process that reads
   a catalog copy past its day says so. The tile is served but not kept, so it is read again once
   the catalog is. The chart readout shows "OLDER CHART IN USE" with the copy's date, and the
   chart card says it too. A catalog copy dated in the future (a clock set back since) is now
   refreshed, where before it was taken as new until the clock caught up. A hold-off mark a moment
   in the future now counts. On Windows one freshly written file in eleven read that way, so a
   hold-off was sometimes skipped. `tests/enc_cells.py` 5d, 5e. *A feature that cannot be built.*
   A point, line or area whose geometry the reader cannot build (an update deleted a wreck's
   position and left the wreck, or an area's outline does not close) was dropped without a word,
   and the read was kept and served as whole. Now its class counts as a layer that did not arrive
   whole, the way a failed layer from ENCDirect always did. Where the class is one the console acts
   on, that water is unread until it is read again; the tile is not kept, and the readout says
   NOT READ WHOLE. A coverage area that cannot be built makes the band's coverage unknown. The
   failure is kept with the cell's read, so every process says it. None of the 115 NOAA cells
   read here has such a feature. `tests/enc_cells.py` 6c. *A download not checked against what it
   holds.* A cell's zip was kept under the edition and update the catalog named, whatever it held,
   and only its base file was looked for. A zip NOAA served behind its catalog was kept as current
   and, its name taken, not downloaded again until the next update. A zip with a damaged file
   inside replaced the good older copy, and the cell could not be read until the next update. Now
   every download is checked: each file whole by its checksum, the base's edition, an unbroken run
   of updates. It is kept under the name of what it holds. One behind the catalog is served as an
   older copy, its tile not kept, and is asked for again two minutes later. One ahead of the
   catalog is the chart. A refused download leaves the older copy in place. A copy an earlier build
   kept under the wrong name is renamed to what it holds. An update that changes a feature the
   cell does not hold (its base and updates not one chain) now makes that feature's class a failed
   read, as a feature that cannot be built does; before, the change was dropped and the read
   served as whole. All 115 of NOAA's zips kept here pass; the 35 kept under an edition and update
   hold the one their name says, and none has such an update. `tests/enc_cells.py` 5f, 5g, 6d.
   *A passage grid not tied to its tile.* The passage planner plans on each tile's grid alone, and
   a grid on disk was served whatever tile it was made from, and never aged. A grid made from a
   tile an older reader kept (ENCDirect's, without the pontoons) was served after the cells came
   in. A tile read again whole whose grid could not be replaced (Windows refuses while a reader
   holds the file) left the old grid beside the new tile. Nothing read a grid's tile again, so a
   passage could be planned on a chart the tiles had long since moved past. Now a grid is served
   only when it was made from the tile kept now, the same read of it; any other is made again from
   that tile. A grid whose tile is older than a week is served and the tile read again behind it,
   as a tile is. `tests/passage_grid.py` 4c, 6.
   *A chart read from ENCDirect kept as the cells'.* With the cells the source, a band whose cells
   could not be had (a download that timed out, and the hold on the network then keeping the next
   band's off too) is read from ENCDirect whole, and the tile was kept as whole: served for a week
   as the cells' chart, without the pontoons and NOAA's corrections since ENCDirect's read, even
   once the cells could be read again. A tile kept by a console run with ENCDirect the source
   (`--enc-source encdirect`) was served the same way once the cells were, and one kept by an
   earlier build of the cell reader was served after the reader changed. Now a band read from
   ENCDirect is served and said (OLDER CHART IN USE) and never kept, so the cells are asked again
   two minutes later. Each tile records the reader that wrote it, a hash of `s57.py`,
   `enc_cells.py` and the tables, so no one has to bump a number. A kept tile of the other source,
   or of another reader, is read again first; when that read fails it is served as an older chart
   that says how it was read, and its grid is not served. `tests/enc_cells.py` 3, 10 to 10g.
   *An older cell copy the page never showed.* A cell whose current edition or update could not
   be downloaded is read from the copy kept, and the tile is served, not kept. That was said only
   in the tile's note, which the chart read passes on when no chart was read at all, so the page
   said nothing while the chart was a correction or more behind. Now it is said where the page
   reads it: OLDER CHART IN USE, naming the cell. `tests/enc_cells.py` 4.
   *A catalog kept unread.* A refresh of NOAA's cell catalog was kept whenever it was JSON with an
   entry in it. A cell left out of it, or an entry that did not read, was taken as canceled: the
   harbor chart gone and the tile kept as whole. A renamed field overwrote the good copy, and every
   read failed until a day had passed. Now a refresh is read before it is kept. One with more than
   1 in 20 of its entries unreadable, or naming fewer than 19 in 20 as many cells as the copy kept,
   is refused: the copy kept is read and said as a catalog that could not be refreshed. NOAA's
   catalog of 2026-11-21 names 7,114 cells and every entry reads. `tests/enc_cells.py` 5h.

   *A download that will not read.* The older copy of a cell was removed as soon as a new download
   was kept. A download whole by its checksums whose records the reader could not read was then
   the cell's only copy, and every read of the cell failed until NOAA's next edition. Now the older
   copy stays until the new one has read. A copy that will not read is removed and not asked for
   again for two minutes; the older copy is read meanwhile and said as an older chart. A read that
   runs out of memory is not taken as the copy's fault. `tests/enc_cells.py` 5i-5i3.

   *A berthing chart's coverage that could not be read.* The berthing chart is read beside the
   harbor chart, never in its place. When its coverage could not be read at all, the note said
   what it would cover was unread (none was), named the band as read from ENCDirect (it was read
   from nowhere), and the layered read called itself whole. Now the note says the harbor chart
   alone is read where the berthing chart would chart the berths finer, no band is named as read
   from ENCDirect unless it was, and the read is not called whole. `tests/enc_cells.py` 11.

   *Corrections the reader suite did not make.* The review changed the reader six ways that the
   suite let pass: a delete one place late, and an edge's node, a national attribute, a node's
   attribute or an object pointer left uncorrected, and a boundary at the edge of a cell's data
   taken as a hole. A second test cell now makes each of those corrections, and each check says
   the cell before and after it. `tests/s57_reader.py` 3n-3u.

   *A hole in the wrong ring, and a re-issued cell.* In an area of more than one outer ring, a hole
   went to the first ring holding its first point. A hole may touch its own ring at that point, and
   an outer ring also holds the pond on an island in its lake; either way the hole's water was read
   as the area's. Now each hole goes to the smallest ring that holds it. A cell NOAA re-issues holds
   its updates so far: its next update was refused as a gap, and an update it held was applied
   twice. Neither case is in any of the 116 cells kept here, and their reads are unchanged.
   `tests/s57_reader.py` 2s-2u, 3v-3x.

   *What is missing, said as what it is.* When an update deleted a node, every line and area
   through it was said to be missing its edge, which was there. Now the reader names the node.
   `tests/s57_reader.py` 2v.

   *A boom, named.* NOAA charts a boom with a code newer than the catalog the reader carries, so
   it came out as "10" where ENCDirect says "boom". Now it says "boom". `tests/s57_reader.py` 4v.

   *The warm tool's mark.* `tools/warm_enc.py` marked a port "(cached)" by a file the cells never
   write, so every port read from them looked fetched afresh. It now says where each answer came
   from. `tests/enc_extract.py` 11f.

   *A file being replaced, waited out.* On Windows a file cannot be opened for a moment while
   another process replaces it. That failed a chart read, and in one place threw a good cell copy
   away. The read now waits it out, and opens each cell once. `tests/enc_cells.py` 12.

   *A national name in its own encoding.* NOAA writes the national attributes in Latin-1; the
   reader took them for UCS-2, so a note such as a dumping ground's "Continuing use." read as
   nonsense. Each is now read in the encoding its file declares. `tests/s57_reader.py` 2w.

   *The cells' own failure, said.* When NOAA's cells could not be read and ENCDirect failed in
   their place too, the console's notes named ENCDirect's failure alone. They now name the cells'
   first, then ENCDirect's. `tests/enc_cells.py` 13, 13b.

   *The breaker goes with the tile's reader.* A tile is read in a process of its own, which did
   not know the console had stopped asking ENCDirect for a while: when a cell failed there, it
   asked again, up to 20 s a tile against a silent host. It is now told. `tests/enc_cells.py` 14.

   *One cell's download holds only that cell.* The console's request threads share one cell
   source, and one lock held every download: a read of a cell already in memory waited out
   another cell's download, up to a minute against a silent host. A download now holds its own
   cell's lock, and the catalog's refresh its own. `tests/enc_cells.py` 15.

   *After the merge: a replace another process holds is waited out.* On Windows a file cannot
   be replaced while another process has it open. The catalog's daily refresh, landing as a
   tile's reader opened the catalog, failed, and every tile said the catalog out of date for
   two minutes. The replace is now tried again over 0.75 s, as a read already was.
   `tests/enc_cells.py` 16.

   **The Corps' river charts (2026-11-23).** Andy: "add US Army Corps of Engineers (US inland
   rivers) to the available charts in the Console". The console now also reads the Corps' Inland
   ENC river cells (ienccloud.us): 109 cells on 21 rivers, from the Gulf to the Great Lakes, and
   the Corps' buoy overlay, one cell of the river buoys reissued daily. They are one chart band,
   `enc_river`, kept in `charts/ienc` the way NOAA's cells are kept in `charts/s57`. Where the two
   overlap it is his call: NOAA's harbor and berthing charts win, and the river chart ranks above
   NOAA's approach chart and every coarser one. So the layers are harbor, river, approach,
   coastal, general, overview, in the tile and the band pick (snap-to-water, the chart card), and
   a chart read along a passage names the river scale it read. The buoys are read only where a river cell is, since the
   overlay's one footprint is the whole reach. A river cell's classes are the Inland ENC Feature
   Catalogue's; one whose acronym is an IHO class in lower case (`uwtroc`, `bcnlat`) is named as
   that class, so the inland rock is a hazard and the inland beacon a channel mark, read as
   NOAA's are (`data/s57/README.md`). A river cell's depths are below the river's own low-water
   reference, which the river stands above nearly all the time, not the tide's datum: they are
   read AS CHARTED, no tide station's level added, and the chart card says so (Datum: river
   low-water reference; Correction: none). The Corps' cells are not read from ENCDirect, which
   serves NOAA's charts alone: when they cannot be had, the water they would chart is unread
   and said as the Corps', never filled from NOAA's coarser chart - nor from a tile kept before
   this change, wherever a river cell may chart its water. Every tile kept before this change
   is read again once, everywhere, because the cell reader changed with it (its tag). After
   that, inside the rivers' reach, a tile that names no river chart is never current. A river
   tile is read again after a day, not a week: the Corps reissues its buoys most days as they
   are moved. A refresh of the Corps' catalog with
   even one entry that does not read is refused, the copy kept read and the entry named in the log:
   NOAA's 1 in 20 is a cell or two of its 7,114, but of the Corps' 109 it is five rivers' reaches.
   The catalog of 2026-11-23 reads whole. That catalog ships with the console
   (`data/ienc/u37.xml`) for a first run with the Corps' host silent: with no copy kept, the river
   band was unknown across the whole reach, and the Gulf coast and Great Lakes tiles were unread
   beyond NOAA's harbor charts though no river is near most of them. The shipped copy is read as a
   catalog past its age. Where it names no river cell, NOAA's charts are read as before; where it
   names one, that cell is asked for, and with the host silent its water is unread. A catalog that
   is read and kept replaces it. `--enc-source encdirect` reads no river band.
   `tests/ienc_cells.py`.

   **Other countries' charts, where no NOAA ENC covers the water (2026-12-14).** Andy asked for
   chart sources beyond NOAA's ENCs, and to "ALWAYS default to the NOAA ENC" wherever one covers
   the water. NGA's public ENCs (Haiti, Palau, Micronesia, the Marshall Islands, part of Guatemala and
   the Bahamas) come in NOAA's own catalog, so the console read those already. Most other countries
   sell their ENCs. Two publish theirs free to read, copy and use, as
   S-57 cells with depths: the Netherlands (Rijkswaterstaat, CC0: three sets, 190 cells) and
   Germany (the federal waterways administration's ELWIS site, GeoNutzV: 42 sets, 477 cells). Both
   are Inland ENCs: rivers, canals, estuaries and the tidal water behind the coast. Their two
   bands, `enc_nl` and `enc_de`, stand after every one of NOAA's and the Corps', so a square of
   water is theirs only where no NOAA chart covers it at any scale. Each publisher serves SETS,
   zips of many cells up to 48 MB, and a feed that names no footprint: `data/world/*.json` ships
   every cell's box, so water none reaches asks nothing of anyone, and one a cell reaches fetches
   that set alone, once, into `charts/world` (`world_cells.py`, over `enc_cells.py`).
   *Not a NOAA ENC, and said so*: the chart's corner, the NOGO row, the SRC card, the banner and
   the session record all say NOT A NOAA ENC and name the country, its agency, the license and the
   issue. NOAA's chart picture is blank there, so the console draws the chart from its own data
   (depths filled, land solid, soundings in meters) and the chart image check says it did not run.
   Channel marks are colored the European way round, red to port. *Depths*: no US tide level is
   added. One charted below a low water is read as charted; one below a MEAN level - a canal's, a
   closed estuary's - has 0.5 m taken off it, an allowance and not a measurement. Most of the Dutch
   inland set gives no depth at all, so it is shown in gray and refused; the Dutch tidal sets and
   the German waterways give them. *A failure is the country's*: its water is unread and refused,
   never filled from another source. A tile of theirs is read again after a day.
   Reading them found faults in the S-57 reader, mended with it: a record whose leader gives no
   length, the Inland ENC product's own record tag, and an edge that names no node at its ends,
   which had cost three German cells their coverage. The reader's tag changed, so every kept cell
   read and tile is read again once, with nothing downloaded again. `tests/world_cells.py`,
   `tests/chart_source.js`, `tests/s57_reader.py` 2x-2zb.

   **Norway's depth data, where no NOAA ENC covers the water (2026-12-14).** Norway sells its ENCs, but its
   mapping authority (Kartverket, CC BY 4.0) gives away the depth data they are drawn from, and its
   coastal agency (Kystverket, NLOD 2.0) the marks: all of the coast, Jan Mayen and Svalbard. It is
   NOT A CHART, its publisher does not approve it for navigation, and it holds no bridges, overhead
   lines, cables, wrecks or channels; the page says so wherever it names it, beside NOT A NOAA ENC.
   The band `enc_no` stands last. `norway_depths.py` reads it by the chart tile's square, a quarter of
   a degree: fetched whole the first time (up to about 140 MB, a minute or two), cut to the square,
   kept in `charts/world/no`, asked for again after a week. Each thing is given the S-57 class and
   attributes of what it is, so the keep-outs, the planning grid and the guard read it as they read a
   cell. The data gives a corner every meter or so, 3 to 4 million a square: each line is thinned once
   for both the areas it divides, to within 1.5 m (10 m in deep water), so no gap opens between them.
   What no area covers - a lake, a river, Sweden's water - is given as unsurveyed and refused.
   `tests/norway_depths.py`, `tests/chart_source.js`.

   **The river buoys' lanes (2026-11-23).** Andy: "do the river buoy lanes". The Corps' buoy
   overlay charts each buoy's hand and no name, so no river buoy had a number or a channel and the
   marks stage read every one as "direction of buoyage not known": no route up a river kept a buoy
   on its hand. `keepouts.js` `numberRiverBuoys` now reads each unnamed lateral buoy of
   `enc_river` against the river cells' sailing line (`Recommended_Track_line`, "Primary Sailing
   Line"), whose pieces - cut at each tile's edge - `riverSailingLines` joins end to end where they
   run on. Measured on the Arkansas and the White, every buoy lies on its own hand's side of it:
   218 of 218 in two cells. The buoys along a line vote the direction of buoyage (three at least,
   nine in ten agreeing) and are numbered along it as a chart numbers a channel, port-hand odd and
   starboard-hand even, in a channel of the line's own that no charted name can begin; each also
   carries the direction of buoyage at it (`along`), which `markPassRoute` reads for a buoy with no
   numbered mark near it along her route - the next buoy of a hand is a median 850-950 m on and one
   in ten more than 4 km. They stand staggered, one in four within 500 m of a buoy of the other
   hand, so they make no pair lane (`ko.sys`): she rides the buoyed reach between them. Replayed at
   Pine Bluff on the console's own river extract, two legs each way passed 9, 10, 6 and 6 buoys
   on the wrong hand before and none after; the marks stage roughly doubles a river leg's planning
   time (1.7 s to 4.3 s, 2.9 s to 6.4 s). In a lab console a Go-To 4.5 km up the river from Pine
   Bluff left its four starboard-hand buoys to starboard and its two port-hand buoys to port. The chart draws no number for them: the numbers are the
   console's, not the Corps'. Not numbered: beacons, a buoy more than 200 m off a sailing line (the river's own stand within 157 m),
   the buoys of a line too few or split. The river's lights and daybeacons, which the Corps names and
   does not number, are kept off the danger beside them as offshore marks, as before: the numbered
   buoys about them make no channel of them. A river buoy's number is its own line's: it is read
   only from that line's buoys, never from a charted count beside it. At a confluence, a buoy near two lines is read from the one
   it stands on its own hand's side of, and is read with a direction only by a route running its own
   river: up the main river past a tributary, the tributary's buoys are not kept on a hand. And a
   river buoy is never
   brought close: the Corps sets its buoys outside the channel they mark - at Pine Bluff every one
   stands 14 to 56 m outside the 9 ft channel, in the 0 to 2.74 m water - so each is kept on its hand
   at a berth (30 m at a 5 m buffer) on its channel side, where a close pass put her in that water at
   all 20 of them on the four replayed legs. Nor is a river reach ridden out to the bank: the buoys
   stand staggered, so where no starboard-hand buoy's line bounded her the far bank was her edge, and
   three quarters of the way across to it was the shallows (55 to 133 m outside the channel at Pine
   Bluff). A river reach is laid only where her starboard-hand buoys bound it. Less of a leg runs in
   the channel too, where that lane had crossed it by chance: the river's channel is charted only as
   its deepest depth area, which the buoys' lane could not see (it reads it now: the river's channel
   first, below). `tests/river_marks.js`.

   **The river's channel first (2026-11-23).** Andy: "make the planner prefer the deep area, but
   keeping right is still a valid action that should be considered as a priority". The Corps' river
   cells chart the 9 ft channel only as the river's deepest depth area (`Depth_Area` DRVAL1 2.74, no
   DRVAL2), and the water from it to each bank as one 0 to 2.74 m area. At a floor over 0.74 m both
   are under deep water first's margin (2 m over her floor), so it found no deeper way and a leg up
   the river ran where the search drew it: at Pine Bluff 4.0 to 6.4 km of each 9.5 to 10.4 km leg in
   the channel, the rest up to 112 m outside it, among the buoys. `keepouts.js` `riverChannelArea`
   names that area and the margin layer keeps it apart (`sayOnly`): never water deep water first
   avoids - nothing deeper is charted - so the 0 to 2.74 m water beside it is the margin water it
   plans round. The plan still says the channel, as a stretch of its own ("deep water first: 9.37 km
   with the margin not kept (1 in a river's channel)"; on the chart MARGIN NOT KEPT ... in a river's
   channel), and the Intent card warns of it wherever she starts. A stretch is judged by where she
   is - inside the channel it is the channel's, unless a rock, a shoal sounding or another chart's
   margin water is within her clearance - and each kind is joined across the other, so a route that
   dips in and out of the band is two stretches, not one at each crossing. A survey's wait point
   keeps out of the channel as out of any navigation channel, at any floor, while Shipping channels
   is checked: at a 2.0 m floor the channel was the only water in the river the wait's floor tier
   let her lie in, and she held there, in the barge lane, "out of navigation channels". Where the
   channel is all that would hold her - at Pine Bluff, where the band beside it is charted from 0
   m, from a start in the channel or beside it - Upload is refused and says so: the only water
   that would hold her is a river's navigation channel, kept out of a wait; Wait: HOME is the way
   on, and no shorter wait is offered (reviewed before the merge). With Shipping channels unchecked it is the margin water it is - deep water
   first's tier never stands her in it - and where the floor's tier does, the banner says the
   channels were not kept out (`tests/survey_wait.js` 25b-25c). And
   keeping right is still her priority: from inside the channel, `buoyedReachLane` reads the
   channel's own edges either side of her - where its water ends, or the river's margin water
   begins, released or not - so a cross-section is three quarters of the way across the channel, not
   the river; where no buoy's line bounds her starboard hand, the channel's edge does; and the
   channel is a reach of its own, buoys or none, wherever both its edges are its own (a channel
   charted against one bank too). Only from inside it: read from a sample in the 0 to 2.74 m water,
   a Go-To from a berth 120 m to starboard of the sailing line was laned out in that water and the
   lane dropped for all 8 km. Never another chart's water: a coastal chart's margin water is no
   edge, nor at a floor of 0.74 m or less (the channel then no margin water) the bank, and a buoy
   that stands inside the charted channel outranks its edges - read as the first river margin area a
   ray met, with no depth area charted to starboard of the channel she was laned 76 m outside a line
   of starboard-hand buoys 1,520 m apart (the review before the merge). In a set the standoff grows
   and the channel does not: deep water first's search grids at a quarter of her clearance
   (`DEEP_CELL_DIV`), not the half every other search takes - at half, from an 18 m standoff (1.5 kn
   of set) the 40 m it leaves of the channel's 76 m did not join where the channel ran diagonal to
   the grid, and the legs ran as before. Replayed at Pine Bluff on the console's own extract, at a
   2.0 m floor and the standoffs the console plans a Go-To at: at 5 m (no set), 12.8 m (1 kn of
   set), 16 m (1.3 kn), 18 m (1.5 kn) and 20 m (1.7 kn) every meter of the four legs in the channel, where the
   build before ran 4.0 to 6.5 km of each in it at every standoff; 92 to 100 % of each on her
   starboard side of the sailing line (28 to 72 % before, calm); and all 40 buoy passes on their
   hands and on the channel side, she in the channel at every one (32 of 40 before). From 23 m (2 kn
   of set) the quarter's cell (5.8 m) does not join what the standoff leaves of the channel (a
   3.85 m cell joined it on a probed stretch of one leg, but the four legs planned whole at 3.85 m
   released 13 stretches, as at 5.8 m), so where deep water first finds no deeper way at the
   standoff it asks again with the river's own 0 to 2.74 m water kept at her buffer about that
   stretch, not the standoff (Andy: "fix (b) for 2 kn and up"; `passage.js` `DEEP_SOFT_M`,
   `keepouts.js` `deepSoftAt`) - her floor's own hazards, and any other chart's margin water,
   still at the standoff. Where that finds the way, the river's shallows keep her buffer along the
   whole leg, and the lane reads the channel's edges at it, so she still keeps right: read at the
   standoff, 28.2 m left the lane 3 m of the 76 m channel and she rode its middle. It is asked at
   any standoff over the buffer, but only where the stretch would otherwise be released through
   that water: at Pine Bluff's 76 m nothing below 2 kn is, and in a channel 40 m wide it is at
   1.7 kn (20 m). The banner adds "the river's shallow water held at her buffer, 5 m, not the standoff,
   over" the leg's length, and the Intent card warns of it; the route is not said to be in that
   water for keeping only her buffer off it. Replayed at Pine Bluff at 23.1 m and at 28.2 m
   (2.5 kn): every meter of the four legs in the channel (5.2 to 6.6 km of each at 23.1 m before),
   92 to 100 % of each on her starboard side of the sailing line (a median 13 to 14 m to
   starboard, 20 m on leg C out at 28.2 m), all 40 buoy passes on their hands and in the channel, at least 29.9 m off her floor's own keep-outs and 6.7 m off the river's 0 to 2.74 m water; at 28.2 m leg C
   fits the standoff nowhere and is planned at the buffer, as any such leg is, and said so
   (`insideStandoff`). A leg planned in 11 to 19 s at 23.1 m (9 to 53 s before, 13 stretches released) and 14 to
   19 s at 28.2 m (7 to 17 s before, with leg B 2.8 and 2.9 km outside the channel, up to 79 m out). From 12.8 to 20 m (1 to 1.7 kn) nothing is softened and every route is the build before's,
   point for point (the four legs at 12.8 m planned in 48 s, 45 s before, run back to back). And a Go-To from a berth in that band no longer
   dog-legs out of it: rounding her first turn moved it out of the water released about her start,
   and the gate's patch from there dove back to the channel, a 102 degree turn. `smoothTrack` now
   refuses a move that brings a leg into the margin water the unmoved leg kept out of: 46 degrees
   at the sharpest now, 65 the other way round (102 and 88 before), and 26 to 59 in a set of 1.5
   to 2 kn. On the coastal charts the suites replay it changed one Go-To, at Biddeford (its
   sharpest turn 46 degrees to 14 one way and 23 to 22 the other, 60 m or more off her floor's
   keep-outs both ways, as before), and planning Biddeford's eight took 0.7 s (0.5 s before). The cost of
   the river's channel is time:
   calm, a leg planned in 36 to 65 s where the build before took 29 to 42 s, the two run one after
   the other on an idle machine (at 12.8 m the quarter's grid planned the same routes in 30 to 44 s,
   the half's in 33 to 46 s); profiled before the review's fixes, three quarters of the slowest
   leg's time was in the keep-out distance and crossing tests, walking the Corps' river areas,
   whole features of up to 25,240 vertices and 131 km round (since 24 November a grid of their
   edges answers those tests, and the four legs at 12.8 m plan in 8.5 to 20 s each, where they took 30 to 76 s). Maneuvers
   (round traffic, back onto a line) are laid as before. `rasterKeepouts` now clears a release
   segment by segment, the same cells: clearing each release's whole box was 112 s of a 353 s plan
   of one of those legs, profiled. `tests/deep_first.js` (25, 30-39b), `tests/survey_wait.js` (25b),
   `tests/raster_exact.js` (3b).

   **The Passage tab, and a long Go-To as a passage (2026-10-14).** Andy: "consider another path
   planning behavior called 'passage' that disregards the 9-23 directive and allows for long path
   planning", and "do it in segments starting with beginning and end and then working inward". The
   Path planning card's **Passage** tab has its own line - her position, then the points dropped on
   the chart or typed (**Add**), the last the arrival (P1, P2 ... ARRIVAL, in violet); a point
   clicked again is a fuel stop - and **Read chart**, **Plan passage** and **Sail passage**, which
   were on the Transit tab (Transit is Follow again). A passage is read as a corridor of chart
   tiles, never one box, so the box cap is not in its way; the corridor reaches a fifth of the
   longest leg either side (5 to 25 km - a long straight leg along the Maine coast crosses the
   peninsulas). **Ends first:** Plan passage plans the first and last sections in detail as soon as
   the coarse plan is in, each on a chart read of its own beside the page's (the guard's model is
   never swapped), in the route worker - and a harbor she cannot leave or enter makes the passage
   NOT SAILABLE, said with why, before she sails. They are planned on the chart alone, with no AIS read, and the
   banner says so (2026-12-06): a plan may be sailed hours later, and each section is laid round - and its end held
   off - the vessels not under way in the read taken as it is sent. **A long Go-To:** the operator's Go-To (the chart
   menu's row, the Go-To tab's Go) past 50 km on a diesel hull is planned as a passage - the tab's
   line set to the point, read, planned, both ends planned, and sailed; refused at any step, it
   says why and leaves the plan on the tab. A battery hull's long Go-To is the box Go-To it was
   (Andy's choice), within the box cap. Live on a scratch console, his Portland -> Penobscot Bay
   Go-To (118 km): 27 tiles read, planned in 7 sections, both ends planned in detail (leaving
   20.5 km, arriving 7.9 km), section 1 sent. `tests/passage_tab.js`.

   **The box cap: 2.0° (2026-10-14).** Andy: "increase that limit. its causing problems.
   investigate ramifications"; he chose 2.0 of 2.0 / 2.5 / 3.0. 1.5° refused the wider read open
   water asked for on his 120 km Go-To from Portland (1.71 x 0.73). What a wider box costs, measured:
   his 21-tile read (0.25° tiles, about 11 MB each on the Maine coast) took 65 s and built 14,534
   keep-out zones; the page stalled 1.6 to 12.9 s on zoom changes with them, the guard blind
   meanwhile. So the chart layers now draw only what is on screen, no finer than a pixel (the
   model the planners and the guard use is untouched): on a 22,661-zone model each zoom change
   took 0.32 to 1.07 s, against 0.73 to 3.22 s on 20,078 before. Building a model that size still
   holds the page for several seconds (6.5 s measured). The state-sized box the cap was put there
   for (5.05 x 3.38°, 2026-09-23) is still refused. `tests/enc_cache.js` 15-17b, `tests/chart_box.js` 5.

   **Reading the chart along a passage (2026-10-11).** A box read stops at 2.0° on a side (1.5°
   until 2026-10-14), about 120 nm; a passage needs the chart along its route, not a box round it.
   The Passage tab's **Read chart** (the transit panel's until 2026-10-14) reads every chart tile within 5 km of the boat and the line's points, in the background,
   with its progress on the panel ("reading chart: 12 of 67 tiles · ~4:10 left"), and ends with a
   summary: how many tiles, the most detailed scale charting each, the water no chart covers near the
   line (drawn gray, as above), and any tile that could not be read (press Read chart again; tiles
   already read answer at once). The tiles are kept, so the passage's chart is on hand before she
   sails, offline too. A line from Portsmouth past Cape Cod to Cape Henry, about 450 nm, is 67 tiles.
   While she runs, the supervising window also reads ahead of her: the tiles along the next 30 km of
   her route, again every 2 km she makes good, so the guard's own 10 km chart reads round her come
   from tiles already read. Neither moves the boat; the planners still read their own boxes. The
   console's side is `POST /api/enc/corridor {route, half_km}` (a background job; the same tiles asked
   again rejoin it) and `GET /api/enc/corridor?id=` for its progress; it reads at most 600 tiles at
   once and is not logged as a command. A read that has not finished 30 minutes after it was asked
   for is given up, and said so with how much was read (2026-11-14; see the passage home below).
   An asker with a limit of its own sends `max_tiles`: a corridor of more tiles is answered with
   the count (a 400 with `over`, `total` and `max_tiles`) and nothing is read, joined or stopped
   (2026-11-15). The same tiles are one read, whoever asks, and the console counts the asks on it
   (`asks` in the status). `{cancel: id}` takes back one ask: the read stops only when none is left,
   and an ask never joins a read that is being stopped. The page sends one cancel only: a Plan
   passage withdrawn for the way home takes back its own ask (2026-12-11). A route with a
   leg across the 180th meridian is refused in those words, with nothing read (the review of
   2026-11-29: its longitudes were taken at face value, the tiles counted the long way round the
   world, and the refusal said to read it in parts, which no part could): plan each side of 180
   degrees on its own.

   **A chart read no longer stops the console (2026-10-11).** Reading the chart used to stop the
   telemetry stream for seconds at a time. Opening a cached tile (one JSON file of up to 30 MB) held
   the Python interpreter 1.5 s in a single call, and a fresh read parsed each of NOAA's answers the
   same way, a couple of dozen at once, so the frames stopped for 2 to 6 s. The page said TELEMETRY
   STALE, and for those seconds the clearance guard judged nothing. Three changes, each measured:
   a tile is **built in a child process** (`asv_console.py --enc-tile-worker`; the console starts it,
   nothing to run by hand), so NOAA's answers are parsed there; a tile is **kept one feature per
   line** (`charts/enc/tile_v2_<key>.jsonl`; `tile_v3_` since 2026-10-12, `tile_v4_` since 2026-11-21), read back in thousands of small parses the other
   threads run between; and the **garbage collector is held** while a tile is read, and what was read
   is frozen out of its later walks (with three tiles in memory, a full collection took 0.93 s before
   and 0.014 s after). **And what is garbage is collected first** (2026-12-11): a freeze takes every
   object the collector tracks, not the tile's alone, so cyclic garbage not yet collected was frozen
   with the tile and never freed - 1.7 KB a read, measured on a console under way. The first reader
   now collects before it holds (0.010 s at worst: the tiles in memory are frozen, so it walks only
   what is young), and 0.7 KB a read is still kept - what other threads make while the read holds
   the collector, which only a walk of every tile held could free. A thread ticking at 20 Hz in place of the telemetry loop: reading a 22 MB tile,
   worst gap 0.06 s (1.6 to 2 s as one parse); a build whose answers are as big as NOAA's, 0.05 s
   (about 1 s in the console's own process). On a live console (frames every 0.25 s; 0.40 s worst
   with no read at all): a fresh corridor read from NOAA, five tiles and 77 MB, worst gap 0.57 s; a
   box read carrying over two old tiles, 0.74 s. The page calls the telemetry stale at 2 s. A tile
   kept by an older reader is read again (since 2026-10-12, below); only when that read fails is
   the older copy served, offline too, and said so. A child that fails, or runs past 15 minutes, leaves the tile
   unread with the reason, as a chart that could not be read does. `tests/chart_read_stall.py`.

   **Plan passage: a long passage, its fuel leg by leg (2026-10-12, diesel hulls).** The Passage
   tab's **Plan passage** plans its line as a passage of any length: her position (or P1
   with no fix) is the departure, the last point the arrival, and a **click on a point** makes it a
   **fuel stop** (an amber ring and "FUEL"; click again to undo). It reads the chart along the line
   (as Read chart) with each tile's **planning grid** made, then plans the whole passage coarse in a
   background worker, off the guard's thread: a route of straight runs through water that is clear
   at this vessel's depth floor, round islands and headlands, kept off water a danger touches where
   there is room - and, open water first (2026-10-14, below), up to 1 km off it where the water
   allows. Then the fuel, leg by leg between fuel stops, at the transit speed in still water:
   the first leg from what is aboard now, each leg after a fuel stop from a full tank. A leg that
   arrives with less than the **RTH reserve** (20% of the tank unless set) says how far she gets before she is down to it, marked
   red on the chart: put a fuel stop before there. The plan is drawn (pale dashed, on a dark
   casing - 2026-10-14, Andy: "the passage line drawn on the chart is hard to see": the pale dash
   alone was 1.3:1 against a NOAA tile's white water; the Passage tab's violet line and the passage
   being sailed are cased the same way, their labels haloed), with a circle round each port and a
   yellow mark on each narrow stretch, and said on the banner and the panel.
   **What it does not plan**: the water within 4 km of each port, and the narrow stretches, are left
   to the console's own planner (lanes, the chart image, moored AIS) as she comes to them; the
   coarse route runs on cells of about 100 m, so the route she sails will be a little longer.
   **Out of a port by water** (2026-11-09, Andy: "\"Passage\" feature is not operating as defined.
   It does not route out of Pago Pago properly"): inside a port's 4 km circle the coarse route may
   cross cells its grid calls land or too shallow - a berth, or a channel narrower than its ~100 m
   cells - but a meter of them is priced as a kilometer of water, so in practice only where no water
   way leads out, and then as little of it as it can; no diagonal step between two cells of water
   slips past a land cell's corner, and the pull never shortcuts over one. Until then such a cell
   cost 8 times a meter of water, so land was crossed whenever the way round ran more than 8 times
   as far: his Go-To north from Pago Pago (63 km, so a passage)
   was planned straight over Tutuila - from the bay to the north shore, 1,273 m of land, all of it
   inside the circle - so its first section ended north of the island, and the harbor's Go-To,
   planned on a chart read round that section, found no way out
   inside it (NOT SAILABLE: "leaving: the chart is not read over all of it"). Replayed on his
   grids, the passage now runs out of the bay and round the island's east end, 80.8 km in four
   sections, and a scratch console plans both ends in detail and sends section 1. The fuel
   monitor's coarse way home (below) asks the same grid the same way, so north of the island her
   distance home is the 38 km round, not the 9 km over the land, and her RTH point comes in time.
   Over every other harbor his console had grids for (New Castle, Portland, Castine, Honolulu,
   Bellingham, Cape Canaveral; 8 directions, out and in), no route crosses more land than before,
   and none runs more than 2% longer; a crossing that cannot be avoided still runs straight through
   the land, not in square steps round each cell's corner. `tests/passage_plan.js` 5b, 5c, 6b, 6c.
   **A section that leaves or makes a port is planned as a Go-To is** (2026-10-14, Andy: "ASV exit
   from port through channel looks like the ASV is drunk ... should all harbor entrance/exit be
   goto?"): in one leg to its end - the keep-right lane, the marks and open water first over all of it -
   with none of the coarse route's turning points, which cross a port's water on ~100 m cells (and
   blocked ones, where no water way leads out); its chart is still read, and its water judged, along
   them. The sections out at
   sea, hold to hold, still run through them. His Portland departure, flown from his wharf on a
   scratch console: 15 coarse points and five turns past 45 degrees before, none of either after.
   **And the Go-To is the harbor's only** (2026-10-15, Andy: "The GOTO should not need to parallel
   the passage line for such a great distance ... should meld into the passage path just outside
   the harbor marker buoy 2KR and meld into the passage line at the near bend to the long straight
   passage northeast ... generalize this"): she joins the passage line at its **join point** - the
   first point of the line (its cell steps folded, 150 m) at least 3 km from the port, 200 m from
   every danger (buoys aside), with the stretch beyond it clear, that begins a run of 3 km with no
   turn of 20 degrees - and follows the line from there, open water only round what blocks it. No
   such point: the whole section one Go-To, as before. Flown from New Castle: 15.1 km of the 8df6ab6
   route ran more than 300 m off the line, none of the new one; it joins at the bend 3.5 km out,
   past 2KR. The line runs nearer the coast than the Go-To did there: more of it within 500 m of a
   danger (4.1 km against 2.9). A
   battery hull is refused ("long passages are for the diesel hulls"). Nothing moves the boat.
   Measured: a 287 nm passage, Portsmouth to the New York approaches (39 tiles), read from NOAA in
   8.6 minutes the first time and planned in 0.8 s; with open water first, New Castle to Castine
   over his 40 cached grids plans in 2.9 s (0.9 s without), 222.3 km against 224.9, its cells within
   two of a danger 99 against 385. **The grid** (`asv_console.py`, "THE PASSAGE
   GRID"): each tile becomes 256 x 256 cells, about 108 m by 80 m at 43 N. Each cell holds the
   shallowest danger at its center and anywhere touching it, judged as the keep-out model judges: a
   depth area by its deepest depth, a rock by its sounding less a meter, land, structures and buoys
   always. It is built in the tile's own child process (0.4-2.2 s a tile), or from a tile already
   read in a child of its own, and kept as `charts/enc/grid_v2_<key>.bin` beside the tile. The
   corridor read takes `grids: true` (`POST /api/enc/corridor`), and `GET /api/enc/grid?tile=W,S,E,N`
   serves a grid. `tests/passage_grid.py`, `tests/passage_plan.js`.

   **Sail passage: the passage sailed a section at a time (2026-10-12, diesel hulls).** Once a
   passage is planned (its fuel legs all arriving with the reserve), **Sail passage** on the Passage tab
   sails it. The coarse plan is cut into **sections** of about 20 km, each ending at a port (a fuel
   stop or the arrival) or at a point with water clear all round it to hold in, and never beside a
   danger or inside a port's 4 km circle. Each section is planned in detail by the console's own
   planner as a Transit is (lanes, the chart image, moored AIS - its end held off a vessel not under
   way, as a Transit's last point is, since 2026-12-06 - against the guard's own chart), and
   sent as a Transit of what she has left plus the section, so the new end carries its own hold disc
   and arrival coast. A section's end that is **held off** (a pier, a ship moored there) is said on
   the banner of the send - Sail passage's, the next section's sent ahead of her (a banner then, not
   a passing note), Continue passage's and the way home's - with where she holds, how far off and
   why; one with no clear water to hold at in reach is refused **by its cause** - the ship, the
   land, too little water - not in a fixed "not clear water to hold at" (2026-12-06; the Passage
   tab's planned ends the same). In the supervising window the next section is planned and sent **a whole
   section ahead of her** (2026-10-15, Andy: "between passage segments there should be no pause"):
   right after Sail, and as she enters each section, so she always has the rest of hers and one
   more, about an hour at 10 kn. It used to go out with 10 km left, and his boat held 25 minutes at
   the end of section 1 because the chart tab, where the next section is planned, had been asleep
   for 70 minutes; a tab the browser freezes plans nothing. **Section 1's chart image is read when
   the passage is planned** (the same day: "On goto transition to passage ... there should be no
   pause"), not at Sail, so Sail sends at once; Sail waits for it only while it is still being read.
   It is never sent while the guard has something of its
   own in hand, never to a route that changed while it was being planned, and never to a boat
   already holding. A section that cannot be planned is said, and tried again every minute.
   **At the end of the last section sent, she holds** (Andy, 2026-10-12: "she should hold"). That
   happens when no window is open to plan the next section, or when it could not be planned. At a
   fuel stop she also holds and waits. Nothing moves her on from a hold but **Continue passage**,
   beside Start. At a port, Continue passage is refused until the fuel aboard reaches the next port
   with the RTH reserve, and the refusal says so with the numbers (under the energy override the
   leg is judged from a full tank, as Plan passage judges it). A Go-To, an RTH, a Hold or a Stop
   while she sails records where she left the passage, and Continue passage brings her back to that
   point and sails the rest of the section. **A Go-To given while she sails ends back on the
   passage** (Andy, 2026-10-16: "Follow the plan without adding another layer of confirmation"): at
   the Go-To's end the end-of-plan RTH chain stands down, and she rejoins the passage where she left
   it on her own, as Continue passage would, without asking. A newer Go-To before then is followed
   to its end. An RTH, a Hold or a Stop given after the Go-To leaves the passage for Continue
   passage, as before. If the rejoin cannot be sent, she holds at the Go-To's end, the banner says
   why, and it is tried again every minute. A guard escape is not a leaving: the passage waits for
   the guard to give the route back. **Divert the passage to here** (the chart's right-click menu) is
   a Go-To to a port with the leaving recorded. The passage is kept on the plan (`passage` in
   `mission.json`), so a reload or a console restart mid-passage keeps the section she is on and
   where she left it. The end-of-plan RTH chain stands down at a passage's hold, and at the port
   it was diverted to: there she waits for the refuel and Continue passage. **The arrival is not a
   hold: it is the end of the mission** (2026-11-12, Andy: "all end of mission should RTH unless
   over-ridden by user"; an overnight passage from Pago Pago held at its arrival for 7.5 hours). End
   of plan answers there as at the end of any plan: with RTH she goes home, along the passage when
   home is more than 50 km away and by a routed RTH when it is closer; with Loiter she holds. The
   arrival banner says which. The × beside Continue
   passage drops the passage (she is not stopped). Live (scratch console, DriX): New Castle to
   offshore of Portsmouth, 36 km in 2 sections. Section 1 was sent as 314 waypoints with a 295 m
   hold disc at its end. With 10 km left, after a reload of the page, section 2 was sent ahead of
   her and she held 7.2 kn straight through it. A Divert held her at the port, and Continue brought
   her back to where she left the passage. **One tile is built from NOAA at a time** (`ENC_TILE_BUILDS`): with
   every layer read, three at once lost layers on the same tiles on every read. `tests/passage_sail.js`.

   **The forecast along a passage (2026-12-28, diesel hulls).** The operator: "Put the forecast along a
   passage. Show wind and sea at each section's expected time, warn above limits you set, and allow
   for the wind in the fuel." Once a passage is planned the console reads NOAA's forecast at each
   section for the time she is expected there, leaving now (`GET /api/wx/along`, `fetch_wx_along`),
   and the Passage tab shows one line and a row a section. **Wind limit kn** and **Sea limit m**, on
   the tab, are off until set and kept with the plan (`wind_limit_kn`, `sea_limit_m`). Above one, the
   tab and the chart mark the section, the plan's banner or a note says which and when, **Sail
   passage** and **Continue passage** ask first (in the simulator too), and under way one banner says
   when a section ahead goes above it. Nothing is commanded by it. **The fuel is charged what the
   weather costs her and never credited**, and the plan's line on the tab says what was allowed.
   The leeway is the simulator's own law (`leeway_en`, the function its tick calls),
   so what the plan allows is what the simulator then does to her, and a leg that no longer arrives
   with the RTH reserve is refused as any such leg is, saying when the weather alone is the cause.
   The times are still water's at the passage's speed. A sea estimated from the wind is shown and
   not judged, a forecast that cannot be read blocks nothing, and a way home is neither read nor
   charged. `static/js/passagewx.js`, `passageFuel`'s `wind`, `passageWxPlan`, `sailWxCheck`,
   `passageWxSail`; `tests/passage_wx.js`, `tests/wx_along.py`, `tests/wx_forecast.py` 16-17,
   `tests/plan_save.js` 5b4.

   **Home along the passage, and each section at its own water (2026-10-12, step 6, diesel hulls).**
   An RTH with home more than 50 km away is refused: no chart box holds the water between. From a
   passage's water, with home at one end of it, **RTH now goes home along the passage**. If home is
   where the passage left from, she goes back the way it came; if home is where it arrives (she left
   from a visiting harbor), she carries on. A passage that comes back to its start goes home whichever
   way is shorter. She rejoins the passage where she is (at a section's end, the whole next section
   home), sails its own sections in their turn, and the last ends at home. Each is planned in detail
   as she comes to it, sent ahead of her **as an RTH**, and she holds at the end of the last one
   sent, or waits at a port for Continue passage, exactly as a passage is sailed. The way home is
   kept on the plan as a passage of its own (`kind: "rth"`, with the passage it runs along), so a
   reload, a Go-To, Divert and Continue treat it as any passage. The operator's RTH goes this way,
   and so does the end-of-plan chain at the passage's arrival, or at the end of a plan given after
   it (2026-11-12; before, only the operator's did). Anywhere else on the passage a far end-of-plan
   RTH is refused as before: a hold the passage does not name, such as the end of a Go-To from a
   fuel stop, may be the middle of it. The chain fires in every console tab; only the supervising
   tab sends, and a reply that was lost is said as unanswered, never as a refusal. With home more
   than 50 km from a plan's end, the Fuel row shows what is left at the end of the plan, not one
   tank's worth "at home", and its tip says how the way home goes. The low-fuel
   monitor does not send her home along a passage: while one is being sailed it only alerts at
   the RTH reserve (Andy, 2026-10-11), because the passage's fuel is planned port to port. A ROC's home moves,
   so it is refused, and so is a way home that does not reach the first port on it with the
   reserve.

   **A passage home, planned from where she is (2026-11-13, diesel hulls).** Andy's Castine
   survey ran 87 lines of 45 km offshore with End of plan RTH. His intent: "let the fuel low
   trigger a RTH. It will refuel in Castine and then resume the survey". The low-fuel RTH point
   fell 50.5 km from home and the plan's end 71.5 km. Past 50 km with no passage on the plan, the
   monitor only alerted and End of plan was refused, so the run could not work. Asked, he chose
   "Plan a passage home". Past 50 km, with no way home along a passage and no passage being
   sailed, **every RTH is planned as a passage from her position**: the operator's, the
   end-of-plan chain's and the low-fuel monitor's. It is planned by Plan passage's own planner
   (the chart read along the way as a corridor, the passage planned coarse, its two ends planned
   in detail) and sailed as the way home along a passage is: a passage record of kind `rth`, each
   section planned in detail as she comes to it and sent as an RTH. The last section ends at home,
   not at a port: she holds there, and End of plan does not send her home again from home. Until
   the first section is sent she carries on as she was. The Passage tab shows the planning and
   its own plan is left alone. Refused, and said, when: its ends cannot be planned in detail, part
   of it cannot be planned, home is a ROC's (it moves), the hull runs on a battery, or the fuel is
   short. The operator's RTH and End of plan need the RTH reserve on arrival, as Continue passage
   does. The low-fuel RTH goes if she reaches home at all: the reserve she is turned at is what the
   RTH point is for, and the planned way home can come out a little longer than the monitor's
   estimate. That way home keeps its rule wherever its fuel is asked again: its first section's
   send, Continue after a Stop, and RTH pressed again along it. A survey broken off for low fuel
   is banked as before, taken again when the first section is sent (she surveyed on while it
   planned), so after the refuel Continue picks it up 100 m back. A survey that ran to its last
   waypoint while the way home planned banks nothing, since nothing is left to fly. That rule only
   applies to the way home the low-fuel monitor sent while that trip is under way: a record of one
   sailed and done passes no rule to a later RTH. **The press is kept** (the
   review, the same day): the way home is planned for minutes, so it is withdrawn, said, with
   nothing sent, when before its first section goes a Stop, Pause, Hold or E-STOP is pressed, a
   new link comes up, home moves, the guard commands its in-extremis escape (taken or not), this
   console commands another motion (a survey uploaded over the survey counts, though the behavior
   does not change), or she is commanded elsewhere. When two of these happened before the planner
   next looked, a press or a command of this console's, a new link and, for End of plan, her run
   stopped or End of plan switched away are named ahead of the escape and a moved home; a command
   seen only as her behavior changing (one from another window) is named after them. A hold is
   waited through, at the press or while it
   plans, and so is the guard's own upkeep of her plan (the routed re-approach, its own resume of a
   leg it held). End of plan is stricter. It is withdrawn by any change of behavior, a hold
   included, and when End of plan is no longer RTH, since that is the operator's over-ride. It is
   withdrawn too when she is no longer running her plan: a Pause or a Stop from another window
   (which this window's own press count does not see), a disarm, a lost link, or the console
   standing an unwatched boat down. A
   low-fuel RTH is withdrawn too when the energy override is turned on while it plans, as the
   boxed one is. When the way home is withdrawn because home moved, or by the guard's escape, the
   monitor asks again: for the new home, and once the escape is over. **End of plan asks again
   too (2026-11-16).** Neither of those is the operator's word against going home. A moved home
   used to end End of plan's return for good, with the card reading REFUSED, and so did an escape
   the guard commanded that she did not take. Now the banner says End of plan RTH WAITING and it
   is asked again 15 s later: for the home she has now (the boxed return when that is within
   50 km), along a passage or planned as one. Those 15 s are fenced as the planning is: a Stop,
   Pause, Hold or E-STOP pressed in this window, another command it gives (a plan uploaded
   counts) or a new link in that time ends it, and so do End of plan switched away, her run
   paused or stopped from another window, or a hold, if still so when the 15 s are up. The end is said in the banner, in place of the waiting
   banner; if something else has been raised since (the guard's alarm), it is said in a note and
   the alarm stays up. The waits after busy and after an unfinished chart read are fenced the same
   way. After an escape it is asked again only if the guard has been quiet since: reading clear,
   and not in extremis again since the wait began. Otherwise it ends there and she is commanded by
   hand, as after any in-extremis episode. It is asked again once per run: if the guard commands
   another escape while that second way home plans, End of plan's return ends there, said, until
   she is under way again. After an escape she took, she holds where the guard put her and nothing
   is sent home from that hold; the plan she is next commanded on goes home at its end. A Stop,
   Pause, Hold or E-STOP, another command, End of plan switched away, a new link, and a hold while
   it plans still end it, as before. Two limits are older than this change. **The first is fixed
   (2026-11-16).** An end recorded this way lasted until she was next under way, and the
   console's own routed re-approach (she was set off her hold) counted as under way. So a return
   that had been refused, or already sent, was cleared, and was sent again when she came back on
   station, even over a plan staged at that hold. The console does not number the re-approach as
   a new motion, so now the page counts it as the same one carrying on: an end recorded at that
   hold stays recorded through it, and a 15 s wait still stands. A new motion still clears it:
   another Go-To while she is under way, the guard's escape, a new run or a new link. The
   re-approach also no longer waits while End of plan plans its way home or waits to ask again
   (the far one plans for minutes, and she sat off station with the way off all that time), and
   only the window that supervises her sends it. It never replaces a command still on its way.
   A re-approach that reached the console while the RTH was being taken used to run after it,
   over the way home (measured with a link's slow upload). Now it is not sent while another route
   command waits for its answer, it carries the run it was planned on, and the console refuses it
   once she is on another run or no longer holding. An answer that comes after another plan is
   drawn draws nothing. And a new motion the window first sees at its hold (she arrived before a
   frame of her under way reached it) clears the record too, where it used to leave the new run
   with no return at its end. The guard's own hold and its resume of the leg it held are new
   motions as well, so they clear a recorded end the same way: that errs toward the return home.
   Two holes the second review found are closed too. An Upload the console took while the
   re-approach was being drawn was not counted as your command, because its plan was not drawn,
   so a way home that was planning, or waiting out its 15 s, was sent over the plan you had just
   staged. An Upload the console takes now counts whether or not the chart can show it. And at
   the hold the guard's escape left her on, the re-approach counted as another escape, so an RTH
   pressed there was withdrawn each time she was set off and routed back. It counts as the
   guard's own upkeep now, like every re-approach. A withdrawal also names the command you
   gave, not the plan drawn last: of an Upload at a Go-To's hold it had said "commanded her
   elsewhere (goto)".
   **The second is fixed too (2026-11-16): the return within 50 km is kept the same way.** It is planned in one chart box, in seconds (a minute when the chart is read
   wider). In that time it used to be sent whatever happened but a Stop, Pause, Hold or E-STOP
   pressed after the first chart read, and, for a low-fuel one, the energy override. The RTH
   button's, End of plan's and the low-fuel monitor's were sent after the guard's escape began
   while they planned, after home moved, after End of plan was switched away, after a Go-To, and
   after a Stop pressed during that first read. Now it is withdrawn, said, with nothing sent and no
   survey break-off kept, by what withdraws the far return. That is asked after the first chart
   read, before the route search, after it, and once more before the route is judged, so a route
   refused to a home since moved is withdrawn, not refused. End of plan asks again after home moved
   and after the guard's escape, as it does for the far return, and records every other
   withdrawal. The low-fuel monitor asks again after those, as it does after an E-STOP. After the
   guard's escape it waits until the guard is quiet: no escape commanded for two of its re-solves,
   whatever level the guard last showed. Asked the next frame, an escape she did not take
   withdrew every try, one a lap. A hold is waited through for the button and the monitor, not for
   End of plan. The guard's
   own upkeep of her plan is not another command, and since this change neither is a passage's
   next section going out, nor the passage rejoined by itself at a Go-To's end. For the button and
   the monitor, another command is one pressed after the RTH. A Go-To pressed first (a lock
   transit's leg, say) that lands while the RTH plans is the older word, and the RTH is sent over
   it, as before the fence; so is the frame that shows her on it, or on the console's own upkeep
   (the passage rejoined at a Go-To's end). A command from another window is seen only as her
   behavior changing, and still withdraws it. End of plan's RTH is withdrawn by any command that
   lands. A ROC's home moves with the ship and the console chases it itself, so only a switch to
   another home counts as home moved. The withdrawal is said in the banner. While one of the
   guard's alarms stands (in extremis, an escape refused or not acknowledged, the HELM warning) it
   is said in a note, and the alarm stays up. A window that
   does not supervise asks nothing: End of plan's RTH plans nothing there, as the far return's
   never did, and the button's is refused before it is sent. One more limit stands: End of plan's return is decided in each window at the frame she
   arrives. A window that is only watching sends nothing, and taking over later does not send her
   either, so if no window supervised her when she arrived, press RTH. **One way home is planned
   at a time.** A second far RTH while one plans takes its answer about the way home (sent,
   refused, busy), and the low-fuel rule goes with it. A withdrawal or the override is the first
   press's own reason. The second asks its own press: if that still stands, its way home is
   planned again as its own. If it does not, it is withdrawn by what it names. While the Passage tab plans a passage, or a section is being sent, End of
   plan and the low-fuel monitor wait and ask again 15 s later; the RTH button says to press again.
   **The chart read along the way has an end (2026-11-14).** The read was waited on for as long as
   it ran. A read the console never finished (a stalled server, a request never answered) held
   the way home being planned, and with it every RTH that joined it, until a Stop.
   It held Plan passage the same way, and with it every far RTH, which waited as busy. Now each
   chart read along a line is given up 30 minutes after it was asked for, timed by the clock and
   not by its polls (a hidden tab may poll only once a minute): the way home, Plan passage, Read
   chart and the water distance home the fuel monitor measures. Thirty minutes is several times
   the longest read measured. The refusal says how much was read and that the tiles read are kept. The read goes on in the console, so the next
   ask picks it up. End of plan and the low-fuel monitor ask again 15 s later, as for busy, and
   End of plan does not record it as refused. The RTH button and Plan passage say to press again.
   Each ask of the console has an end too: one not answered in 30 s is dropped and asked again,
   and so is one that fails (the network, a reply that is not a status). One failed poll used to
   make a far RTH a final refusal, and one unanswered ask held the whole 30 minutes with a Stop
   unseen behind it. The 30 minutes are judged on an answer asked for after they pass, so a read
   that finished in the last wait is taken. When the console never answered the ask at all, the
   refusal does not say the tiles are kept.
   A console that has stopped answering is given up sooner: after 2 minutes and 3 asks in a row
   with nothing it could use, rather than holding Read chart and Plan passage grayed for the whole
   30 minutes. The refusal says how long, how much was read when it last answered, and what the
   last ask got. The console's own failure (an HTTP 500) counts as no answer and is asked again,
   where one used to end End of plan's return for good. A refusal in words (a bad route) is still
   an answer. A tile the console could not read is counted apart (the console counts it done), and
   only a tile known to be read is said kept. After a give-up, or a line edited while it was being
   read, the Passage tab's line says the read was given up instead of "reading chart". An edit
   during the request that decides the give-up is said as the edit. Where End of plan or the
   low-fuel monitor will ask again, the banner says RTH WAITING, not refused. A chain that joined a
   way home already being planned, whose End of plan was switched away meanwhile, is withdrawn when
   the read is given up, not asked again.
   **The rest of the plan has an end too (2026-11-15).** With the chart read bounded, what
   follows it was not: the fetch of each tile's planning grid, the coarse search in its worker,
   and the chart read of each end. A console that stopped answering any of them held the way home
   being planned, and Plan passage, for good. Each has a limit now. A grid's fetch is dropped at
   30 s and asked again, and a batch the console answers nothing of ends the round, so the rest
   are not asked of a console that is not answering. After such a batch the grids are asked one
   at a time: six at once share the link, and a browser away from the console on a slow link
   had every batch cut and asked again whole. The grids are given up when the console has
   answered none for 2 minutes and 3 asks in a row, or when they are not all in after 5 minutes.
   A grid that could not be fetched is no longer counted as a missing chart tile: that had
   planned "part of it could not be planned", a final refusal that blamed the chart. Only the
   console's own answer that it has no grid for a tile counts as missing, and that is asked once
   more first (the console says the same of a grid it could not open while swapping in a new
   one). The coarse search is stopped at 5 minutes (the worker is ended, and a new one is made
   for the next plan). An end's chart read is dropped at 5 minutes, and an end whose route search
   was stopped at the route worker's 2 minutes is no longer said "not planned in the route
   worker". Each of these give-ups is answered as the slow chart read is: the banner names what
   did not answer, End of plan and the low-fuel monitor ask again 15 s later, and the RTH button
   says to press again. On the Passage tab an end that was given up leaves the coarse plan on
   the chart, marked not sailable, with what did not answer and to press Plan passage again. The
   second end is not waited on after the first was given up, and a line edited meanwhile is said
   as the edit. Where the console itself says an end's chart could not be read, its reason is now
   said with it. The water distance home the fuel monitor measures is
   built the same way and bounded the same way: its grids and its search give up, and the build
   is tried again a minute later with the distance it had kept. The limits
   are sized from measurements: a grid arrives in about 30 ms (1.2 s the slowest of 636), the
   coarse search took 0.2 to 4.5 s (12.5 s the slowest of 293 field builds), and an end's chart
   read took 11 to 16 s with every tile on disk.
   **A console restarted during a read (2026-11-15).** The console keeps its chart reads in
   memory, so after a restart it no longer knows the read the page is polling. That was a final
   refusal, said with a developer's usage string. Now the page asks for the read again as it
   first asked, in the same poll: the console starts it again, and the tiles already read answer
   at once. A read lost over and over still ends at the same 30 minutes, and the refusal says how
   many times the console lost it. A read that ends with the console's refusal no longer leaves
   the Passage tab saying "reading chart".
   The read-ahead's ask is bounded at 30 s and dropped too: a request a stalled console never answered held one of the browser's
   few connections to it. `tests/passage_plan.js` 16w-16z2, `tests/corridor_read.js` 1f, 1h, 1i,
   4b, `tests/passage_tab.js` 4d, 5c, `tests/fuel_rth.js` 11l, 11m, `tests/route_worker.js` 9f.
   **The page's own chart read has an end too (2026-11-16).** Once the way home is planned,
   sending its first section reads the chart round it through the page's own chart read: the
   read behind Go-To, RTH, Upload, Transit, Punch Out, Set Home, Sail passage and the guard's own
   area. It had no limit. A console that never answered it held the way home, so every later RTH
   was said busy; End of plan's return was neither refused nor asked again; and a Stop did not
   release it. Now the read is given up at 30 minutes, or at 90 s for each of the console's 0.25°
   tiles the box reaches when that is longer (up to about 2 hours for the widest box the console
   reads). The limit is sized from the session logs: 608 reads, median 4.6 s, 121 s at the 99th
   percentile, the slowest 877 s. The console's own error (an HTTP 5xx), a network failure and a
   reply that is not a chart count as no answer too, and each is said by its cause. A Stop,
   Pause, Hold or E-STOP pressed while a read is waited on ends it within a second (later in a
   hidden tab), and so does the way home's own press no longer standing (home moved, another
   command). A read given up is not asked again within the same command: the command is refused,
   or waits, by that cause. End of plan and the low-fuel RTH wait (RTH WAITING) and ask again
   15 s later. Your RTH, a Go-To, a Transit, an Upload and Sail passage say to command it again.
   Punch Out says the lines were not trimmed and to punch again. Set Home says the point was not
   checked. A read that timed out goes on in the console, which keeps the tiles it reads, so the
   next try picks up from there; the message says so only then. A command whose read was given
   up is refused even when all its points lie in water already read. A read of
   other water does not blind the guard: the model it has stands. The operating area's own read,
   given up while she is in the water the last read covered, keeps that model, says so on the
   Nogo row and is asked again every 30 s while she has a position fix, not on every frame. A
   read given up after another read
   has covered the same water meanwhile is not reported. A second Set Home given while the
   first is still being checked replaces it, and the first sends nothing. A Stop pressed while a
   passage's next section is read is not reported as a section that could not be planned. Sending
   a section also no longer takes a network
   failure of its read as a refusal, and a lost reply to the section's post is asked again 15 s
   later by End of plan and the low-fuel RTH. If she took it, her next frames say so and nothing
   more is sent, but only that first section is sailed: the rest of the way home is not followed
   (a known limit). `tests/unread_water.js` 3c-3g, 7b-7c, `tests/nogo_readout.js` 35-35h,
   `tests/passage_sail.js` 4c2, 5w, 17y, `tests/command_result.js` 55-55d, `tests/fuel_rth.js` 8y3,
   `tests/measure_tool.js` 15b4-15b5, `tests/turn_refusal.js` 14f, `tests/passage_plan.js` 16h2.
   **Where these changes met (2026-11-16, the review of their merge).** The return within 50 km
   now lets go of its chart read as soon as its press no longer stands (home moved, the guard's
   escape, another command), as the far return does, rather than when the read ends. After it is
   planned, what withdrew it is answered first, then the energy override, then a read given up:
   a Go-To pressed while the read was given up withdraws it instead of having it asked again,
   and under the override a low-fuel return whose read was given up is withdrawn by the override
   instead of said WAITING. An Upload the console took without drawing its plan withdraws an RTH
   pressed before it, the button's and the low-fuel monitor's as well as End of plan's. The
   guard's re-approach to her hold is drawn as the plan she is running, not a plan staged since,
   so a Start of that staged plan after an RTH press withdraws the RTH. When a lost reply's wait
   ends without asking again, the end replaces the "asked again in 15 s" banner. `tests/command_result.js`
   54k, 54l, 55d, `tests/pause_resume.js` 1n2, `tests/passage_sail.js` 16u, 17y, `tests/track_edge.js` 23.
   **A plan this console refuses is not a command (2026-11-16, a defect the merge's review named).**
   A Transit or an Upload with a leg that has no clear detour is refused here, before anything is
   sent, and drawn so the blocked legs can be highlighted. It was counted as a command all the
   same. An RTH being planned at that moment was withdrawn by it: the RTH button's was lost, End
   of plan's return was recorded as failed, and the low-fuel monitor kept its latch, so below her
   RTH point she was never sent home. A plan refused here now counts as nothing, and a way home
   being planned stands. A Start pressed after a blocked Upload runs the plan already aboard, and
   that still withdraws an RTH pressed before it. `tests/command_result.js` 54m,
   `tests/pause_resume.js` 1n3, `tests/end_action.js` 18c.
   **The page never stops the way home's chart read (2026-11-15, a safety defect a review found).**
   The coarse home field (below) reads the same chart the passage home does: home to her, where the
   passage home reads her to home. The console names a read by its tiles, so from about 125 km out,
   where both read 25 km either side, the two were one read. Past 60 tiles (330 to 400 km from home
   at 43° N, by heading), the coarse field canceled the read it had no use for, and again every minute. That
   read was the passage home's own, and the passage home took it as a refusal: final for End of
   plan's return and for the low-fuel monitor. Now the coarse field sends its limit with the ask
   (`max_tiles`). The console answers a longer way home with the count and reads nothing, and the
   coarse field sends no cancel at all (the page's one cancel, since 2026-12-11, takes back a
   withdrawn Plan passage's own ask). Within the limit the two still share the one read. The console
   guards it too, because a window left open on an older page goes on sending its cancel every
   minute: it counts the asks on a read, a cancel takes back one, and the read stops only when none
   is left. An ask made while a read is being stopped starts a new read instead of joining it. A
   read that is stopped all the same (a request of the operator's own) is asked for again as a read
   given up is: RTH WAITING, not refused, and the next ask is a new read.
   **The operator's plan makes way for the way home (2026-12-11, open since the 2026-11-13
   review).** The planner takes one plan at a time, and Plan passage holds it for as long as its
   chart read takes, up to 30 minutes. A low-fuel RTH past 50 km waited behind it all that time,
   asked again every 15 s, while she went on surveying; the RTH button asked to be pressed again.
   Now the low-fuel RTH and the RTH button withdraw a Plan passage being planned, or a far Go-To
   being planned as a passage. The banner says it was not planned and which RTH took the planner,
   and the tiles read are kept. Its read's ask is taken back by the read's own id: the console
   counts the asks on a read, so a read another window asked for goes on. The way home is planned
   as soon as the plan lets go. End of plan's return still waits for it, as before. A Stop, home
   moved or another command while it lets go withdraws the RTH, nothing sent. A plan that has not
   let go within a minute (`PASSAGE_YIELD_MAX_MS`) leaves the RTH waiting as before, and is still
   withdrawn when it ends. A section being sent is never withdrawn. `tests/passage_sail.js` 17z,
   `tests/passage_plan.js` 16z3.
   **The 50 km stays as the line
   between the two planners, not as a refusal.** Within it the return is planned in one chart box,
   as before. A box of the water between stalls the page from not far past it: the Castine plan's
   1.0° × 0.7° Upload read took about 15 minutes, with the telemetry stale 47 times. While a
   passage is being sailed nothing changes: it goes home along itself or not at all. The fuel
   monitor's range follows the same test (`passageHomeRefusal`). Past 50 km home is in range
   where a passage home can be planned and a full tank reaches it with the RTH reserve. The coarse
   water distance home is built past 50 km there too, so the RTH point is measured by water. The
   Fuel row charges the way home from a far plan end when no passage is being sailed.
   `tests/passage_sail.js` 13b, 16h, 16i, 16j, 16k, 16s, 16t, 16u, 17-17x, `tests/end_action.js` 14-16g, `tests/hold_point.js` 11,
   `tests/escape_chain.py` 11-12, `tests/run_link_control.py` 15i-15l, `tests/fuel_rth.js` 8v, 8w, 8x, 8x2, 8y, 8y2, 9m, 11d, 11f, 11j, 11k, `tests/end_action.js` 18b, `tests/pause_resume.js` 1n2, `tests/command_result.js` 5, 54e-54l, `tests/chart_box.js` 6, `tests/passage_plan.js` 16b, 16j-16u (16s-16u run the page against the console's own job code, `tests/lib/corridor_console.py`), `tests/enc_corridor.py` 4c-4g, `tests/corridor_read.js` 1c-1g, `tests/passage_tab.js` 3c. **Each section is planned at its own water.** The
   live water level follows the boat: the stations nearest her, now. A section is planned ahead of
   her and sailed over the hours after, often tens of km from those stations. So each section is
   planned at the **lowest level predicted along it over the hours she is expected in it**, from
   the stations nearest each of its points (`GET /api/water/along`; the Great Lakes on their observed
   level), at chart datum where no station is within 75 km or nothing could be read, and never
   above a manual water level. The chart it is planned on is built at that level for the planning
   alone. The guard's own chart is not touched and goes on judging the water she is in. The level
   is said on the passage's line and banners, and kept on the section. The coarse plan stays at
   chart datum. Live (scratch console, DriX, 2026-10-12, 16:4x EDT): the boat's level read
   +1.35 m (Seavey Island, observed) with low water predicted at -0.07 m three hours on. A 69 km
   passage offshore of New Castle had its first section planned at -0.07 m. She was spawned 62 km
   out and RTH pressed. She went home along the passage: the first 3 km section home was planned at
   +0.19 m (its 1.3 h window), and the next 20 km section was sent ahead at once, at -0.07 m. Both
   were sent as RTHs (the console: behavior rth, a 295 m hold disc). A reload kept the way home.
   `tests/passage_sail.js` 12-14e, `tests/water_along.py`, `tests/mission_store.py` 17e-17f.

   **NOAA's surge forecast in a section's water (2026-10-13).** Tide predictions carry no storm
   surge and no wind setdown, so a section is now planned on the **lower** of each station's
   prediction and NOAA's Surge and Tide Operational Forecast System (STOFS-3D, built on the SCHISM
   model; `stofs.py`) where STOFS stands at that station - never higher. Its station file (about
   16 MB, once a day) is fetched in the background for the domain she is in and cached under
   `charts/stofs/`. Each station's STOFS series is tied to the gauge by its own observations, or by
   NOAA's published NAVD88 offset where the gauge is not reporting, and its difference from the
   prediction is averaged over one tide before the negative part lowers the prediction (the
   model's tide runs minutes off the prediction's, which alone reads as tenths of a meter on a
   steep tide). With no STOFS forecast held, or at a station STOFS has no point at, the water is
   planned exactly as before. A section STOFS lowered says so ("the lowest forecast ... NOAA's
   surge forecast (STOFS) puts it 0.28 m under the tide prediction"), and the Mission Status
   card's **SURGE** row shows the surge at the nearest tide station STOFS stands at, over the next
   24 h. Measured on the 2026-10-13 cycle over the 12 hours it shared with the gauges' own
   observations: 0.04 m RMS at Lewes where the tide prediction ran 0.28 m, 0.22 m at Portland
   against 0.35 m. A station
   STOFS has no point at **borrows** the surge of the nearest point within 5 km, worked out at that
   point's own gauge against its own prediction (two stations' tides are never compared), and the
   card's tooltip names both: at New Castle the console's tide station is Seavey Island, which STOFS
   has no point at, so it takes Fort Point's, 2.6 km off. A station STOFS does stand at keeps its
   own answer, even when its fit is refused. `tests/stofs.py`, `tests/passage_sail.js` 14f,
   `tests/reading_age.js` 10-10b.

   **A section's chart image, read where it can find something (2026-10-12).** Every passage
   section raised "CHART IMAGE NOT COMPARED - the area is too large to read the chart image ...
   command it again once the chart has drawn in": a 20 km section's one box is past the image
   read's 256-tile budget at any useful zoom, so nothing was compared, and commanding again would
   ask for the same box. A section is now read as an Upload reads its transits, leg by leg in boxes
   that fit, and **only the boxes where the read can keep anything**. The read keeps a mark only
   when it is attached to charted land, a shoreline or a dock (one end within the larger of 6 m
   and the mark's own length), and no mark is longer than the box it is read in. So a box with
   none of those within its own diagonal of it cannot add to the keep-out model, and is not read.
   Open water raises no warning; the water near a shore is read at the detail each box allows. A
   refusal for a box too large to read no longer says "command it again" (for any command), and
   a section the console sent itself is never told to. Live (scratch console, DriX): leaving New
   Castle, section 1 was read in 3 of its 5 stretches (156-207 tiles at z17; 4 small uncharted
   marks found and kept), the 2 offshore not read; the 20 km section home offshore: 4 stretches, all
   open water, nothing read, no warning. `tests/ink_reads.js` 9-13, `tests/chart_ink.js` 14g, 22f.

   **And every chart image read is split along the way, not skipped (2026-12-13).** The reads the
   planning makes for itself were still asked as ONE box: the widening along a refused route (the
   command's points and the route's, padded 1000 m - 992 tiles on one passage's section, refused
   for its size, so the strip it added on the harbor side was checked against the ENC alone) and
   the approach's seaward end (a 7 km square, refused every time). They are read along their way
   now, at the command's own 300 m pad - the refused route from her end; her, the approach's end
   and the destination, and the old route - while the ENC is read as before. A Go-To, Return-to-
   Home, Transit or Set Home whose one box is too large is read along its straight line ("along
   the straight line": the route planned is the router's). Under the 16-stretch cap the ENDS are
   read first - the destination's, then hers, then inward - where it was the first 16 from her
   end. A command reads the chart image for at most 30 s after its first stretch (a section the
   passage sends ahead has only the cap), and Stop ends the reading between stretches. After the
   plan, the route as planned is read where no read covers it. What is not read is LISTED (the
   readout counts every stretch, each until a later read holds it; a wider extract keeps the
   list) and said once: "CHART IMAGE COMPARED IN PART - G of W stretches near charted land or a
   dock read; K not (why), nearest the destination / nearest her / on both halves of the way".
   A box asked while another read is in flight is listed, not passed as read, and a read whose
   extract was replaced while it ran is dropped. `client:chart_ink` carries the list (`unread`),
   `route_ink`/`plan_ink` carry `got` and `unread`, and playback says both what was read and what
   was not. `tests/ink_reads.js` 5, 7-8, 13, 16-21, `tests/chart_ink.js` 14j-14n,
   `tests/chart_box.js` 10p, `tests/page_model_posts.js` 4c, `tests/playback_cards.js` 10b.

   **An Upload without the long waits (2026-11-14, the Castine survey).** A survey 45 km off
   Castine waited minutes on the chart image before its Run plan. In a lab replay, the Upload took
   657 s from the press, nearly all of it reading the chart image of the transits. Four changes:
   - *Only where the read can find something.* An Upload asks the same test a section does (above)
     of its box, each stretch of its transits and each survey's water. Castine's transits cut into
     32 stretches: 14 in open water are no longer read, 18 pass the bay's islands and shores, and
     the 16 an Upload reads are counted among those 18 (the last 2 are said).
   - *A read that changes nothing rebuilds nothing.* Every read rebuilt the keep-out model, 1-4 s
     each offshore, even a refusal or a read that found nothing. Now only a read that changed the
     merged read's lines and footprints rebuilds it: 18 rebuilds became 12 in the lab.
   - *One TLS context for the chart image's tiles.* Each tile built its own, about 7 tiles a
     second, so nearly every stretch of ~140 tiles missed its 15 s deadline and was refused, then
     read again after the open-water widen. Shared, 22-40 tiles a second. And a tile cache write
     that fails (Windows refuses a replace while another request reads the tile) no longer marks
     NOAA down for a minute.
   - *The turns are messages.* The read's analysis and the Upload's corner walk hand the page back
     in slices, and they did it by a timer. A hidden tab holds a timer to a second, then (measured
     from about two minutes hidden) to 27-81 s. Once every read completed, every read reached the
     analysis: with the tile fix alone the hidden lab took 1667 s, and the same routing took
     1128 s hidden with the timer turn against 22-27 s with a message. Both now turn by message
     (the punch's own turn).

   The lab replay with all four, its tiles fetched from NOAA: 259 s from the press with the page
   visible through its reads, 363 s with it hidden from 35 s - every read completed, none
   refused. Still slow: the open-water widen (~75 s), which stalls the page for a few seconds
   (TELEMETRY STALE once or more), as it did before. `tests/ink_reads.js` 14-15,
   `tests/chart_ink.js` 14h-14i, `tests/enc_acquire.py` 10b-10c, `tests/corner_slow.js` 31.

   **Every layer read, and what each charted thing means to each hull (2026-10-12).** A review of
   how the console reads the chart and what its keep-out model makes of it found charted things that
   reached the model as nothing - each measured on the cached Portsmouth tiles with the code as it
   shipped - and they are now read and applied, for each hull by its own vessel file:
   - **Dredged channels.** S-57 lays a dredged area IN PLACE OF a depth area, and the depth test read
     depth areas alone, so a dredged channel shallower than the hull's floor was open water: New
     Castle's Back Channel (1.8 m) and Northward Channel (0.9 m) for a DriX drawing 2.25 m; 333 such
     channels across the cache. A dredged area is now judged by the depth it is kept to (DRVAL1),
     corrected for the live tide like any depth area, under the depth toggle; the Dredged / restricted
     toggle still only adds the deep ones.
   - **Unsurveyed water** - the same, the other object that stands in for a depth area: open for every
     hull (11 of 11 sampled at Erie). Now refused at every floor and tide, under the depth toggle.
   - **Islets charted as a point or a line** were `extra`. The drying flat round each held a boat off
     at low water; at +1.5 m of tide it stopped holding the 1 m hulls, and all 151 at Portsmouth read
     as open water to the Z-Boat and the C-Worker. Now land, sized by the assumed extent (10 m), never
     passed, and passed either side by the channel lane like a rock.
   - **Overhead.** No hull had an air draft and the server dropped every clearance, so a DriX 2.85 m
     tall was routed under New Castle's 1.8, 2.1 and 2.4 m fixed bridges. Each vessel file now carries
     `hull.air_draft_m` (DriX 2.85 m off iXblue's drawing, both gondolas; C-Worker 1.97 m off the GA;
     Z-Boat 1.1 m, its user guide's whole height) and `planning.overhead_clearance_m` (1.0 m). A bridge
     span, an overhead cable, pipeline or conveyor charted lower than the two together - or with NO
     clearance charted - is a keep-out; an opening bridge is judged shut. At New Castle the 1.8 m
     bridge refuses all three hull types, the 2.4 m one the C-Worker and the DriX, and the Sarah
     Mildred Long lift span shut (4.9 m) passes the DriX. A hull with no air draft is judged as before.
   - **Things in the water**: aquaculture sites, offshore platforms, fishing facilities (stakes, traps,
     weirs), oil booms, light floats, the isolated-danger and cardinal BEACONS and dry docks are
     keep-outs named for what they are (half the sampled aquaculture sites had read as open water).
   - **A rock is passed on a sounding only when the chart stands behind it**: not on a sounding the
     chart calls doubtful, unreliable or only reported, and never when it says the rock is always dry
     or floating.

   Reading the chart:
   - **Every layer of every band.** A coarser chart filling in was asked for its named layers only;
     every band now reads everything it publishes. The **overview** band is read as the last fill
     (water charted only at that scale was refused as unread), and the **berthing** band (65 cells,
     one at Eastport) is read whole beside the harbor chart where it reaches. Restricted areas are
     read under both of NOAA's names - the coastal, general and overview bands call the layer
     `Restricted_Area`, which left 58 polygons in the Gulf of Maine unread - and the coastal band's
     pontoon layer is read too.
   - **What each feature carries**: clearances (vertical, shut, open, horizontal), the water level
     and sounding quality of a rock, a wreck's and an obstruction's category, a restricted area's
     category, notes and restrictions (`INFORM` tells a no-discharge zone, "40 CFR 140", from the
     Naval Shipyard's restricted area, "33 CFR 334.50").
   - **Read whole, or said not to be.** A layer whose geometry came back as an error, or short of the
     objects asked for, was taken as whole and kept for good; now it fails, and a refusal by the
     service is tried up to twelve times, the waits short and growing (a dead link is not tried
     again). Twelve since 2026-10-19: NOAA, republishing its services, answered every other request
     with "Could not find service" - each request on its own, at random, at any number in flight -
     and three tries left a tenth of a tile's layers failed; twelve, each independent, leave one
     query in fourteen thousand. The fault reaches the Nogo row in words. A probe NOAA refuses never
     falls to a coarser chart band for the same water. A tile missing a layer the model acts on is
     **unread water** - the planners refuse it, the guard keeps everything that did arrive - and the
     Nogo row says **incomplete** and the banner names the layers.
   - **The chart's age.** A tile carries when it was read. One past a week is served and read again
     behind it (NOAA corrects its charts week by week); one written by an older reader is read again
     first, and only if that fails is the older copy served, the row saying **old chart**. The layer
     lists are asked for again daily (2026-10-19; NOAA republished every band with group layers and
     prefixed names - the class is the name past the prefix), the chart-source card weekly, and a card answer with a failed
     query is never kept. The row's tooltip gives the oldest tile's date. **On an old chart, nothing
     overhead is judged**: the older reader kept no clearances, so its bridges are not treated as too low
     (they were, for a few hours on 12 October, and every bridge on the Piscataqua was a wall to the DriX
     while his console sat on the older copy - his Go-To to Adams Point was refused). A fresh read that
     failed only on layers the model does not act on is used rather than the older copy; anything not read
     whole is held two minutes before it is read again.
   - **Speed.** Every request built its own TLS context, and on Windows that loads the certificate
     store each time: 22 s of a tile's 36 s of CPU. One shared context read the same tile in 21 s
     instead of 45 (616 requests to NOAA). Since 2026-11-14 every request the console's own code
     makes shares one: the chart image's tiles, the model reads from NOAA's bucket (above), and the
     tide, water-level, buoy, density and current-station readers. Those last are a few requests a
     pass, so the saving there is small. `tests/enc_acquire.py` 10d reads every module for an
     `urlopen` without one; 10e runs the readers. The two copies vendored from `asv_core`
     (`currents.py`, `ais_service.py`) still build one a request, to be changed there.
   - **Plan passage** judges the same things: its grid (`grid_v2`) holds dredged channels by their
     depth, unsurveyed water under every floor, islets, and a third layer of overhead clearance, so a
     coarse passage goes round a bridge too low for the hull.

   Measured on a scratch console: the Portsmouth to New Castle box read whole from NOAA in 104 s
   (before the TLS change); the page's own planner, run over it for each hull: the run upriver under
   the I-95 bridge unchanged; at +1.0 m of tide the Z-Boat's and the C-Worker's routes into the Back
   Channel unchanged; at chart datum both refused - Northward Channel is 0.9 m, and the other way in
   runs under the fixed span beside the Little Harbor bascule, which has no charted clearance (where
   the committed code ran the Z-Boat through 0.9 m of water against its 1.02 m floor, and the C-Worker
   through four channels shallower than its own). `tests/enc_awareness.js` (each hull against New
   Castle's real chart, `tests/fixtures/enc_newcastle.json`), `tests/enc_acquire.py`; and
   `enc_roles.js`, `enc_layered.py`, `enc_extract.py` (the six bands' layer lists,
   `tests/fixtures/enc_layer_maps.json`), `chart_read_stall.py`, `passage_grid.py`, `passage_plan.js`,
   `nogo_readout.js`, `enc_cache.js` updated.

   The vessel-status card's **Nogo** row names which thing is true, because they
   are not interchangeable: *reading chart… 6 s* (with the seconds climbing, so a chart
   service that has stopped answering doesn't look like a slow first fetch), *334 zones ·
   floor 2.9 m* (the depth floor is **this vessel's** — draft + under-keel clearance — and
   the tooltip breaks the count down by kind: docks, shoreline, hazards, shallow water,
   land, buoys), *clear — none charted · floor 2.9 m*, *nothing enforced* (amber: nothing is
   a keep-out and a class of them is switched off), or the reason there is **no model at
   all**. That last one is the one that matters: "the chart was read and there's nothing to
   avoid" and "nothing has been checked and every route is direct" both look like zero zones
   and mean opposite things, so only the second is flagged amber and says so.

   Open water read **whole** is a model like any other: the clearance guard watches the AIS
   traffic over it, and the chart is read again as she moves. A read with a square that
   failed, a layer the model acts on missing or a band's coverage unread is not whole, and an
   empty model that built no keep-out from chart features that should be keep-outs is not
   trusted: neither is in force, and the row says why. *NOT re-read*, in amber, follows a
   model kept through a re-read that failed while she is in the water it read
   (`tests/guard_open_water.js`).

   **Keeping right in channels.** On a **transit** — Go-To, RTH, the drawn Transit
   line, and the approach out to a pattern — the vessel keeps to the **starboard side
   of any channel she runs along**, for the way she is going. Those ride a
   **channel lane** — and only for as long as the route is genuinely *in* that channel.

   *What a channel is changed on 2026-12-02.* Andy, of a Go-To into Portland Harbor
   that ran beside the charted channel instead of in it: *"Lets remove the specific
   phrasing of the 'Rule 9 Stay Right' and just try to identify channels marked on
   charts and natural channels wherein the ASV should stay to the right based on its
   direction of travel."* Until then this section was headed "Keep right in narrow
   channels (COLREGS Rule 9)", the banner began "Rule 9:", and a channel was a charted
   fairway or dredged area, a buoyed one, or water under about 150 m wide — and
   nothing else. Now a channel is also a **natural** one — water that is a channel by
   its shape (item 6 below) — and a route that runs **beside** a charted channel is
   brought into it (**channel first**, below). The COLREGS reasoning further down is
   still why the lane lies where it does; it is no longer the feature's name, nor the
   limit of where she keeps right. What stands from his earlier calls: only a transit,
   never a survey pattern; the chart before the buoys; and a route leaving a channel
   for a destination beside it is not held in it.
   The lane is spliced over the stretch inside the buoys plus a fixed standoff, and the
   rest of the leg is handed back to the routed path, so the vessel keeps right
   **through** the channel and then **aims at its destination**. That standoff is a
   distance from the **buoy line**, never a multiple of the channel's width: it used to
   be `2.5 × half-width`, which on a 150 m half-width reached **225 m beyond the buoys**,
   so a 681 m approach that had left the channel a third of the way along was captured
   whole, held on the channel edge to the end and then cut back across — turning 681 m of
   already-clear water into **829 m and 20 waypoints**.

   The lane itself:

   > offset to **starboard of the channel centerline**, half way out to the edge on
   > that side — a **quarter of the channel width in from the edge**.

   So the **centerline always stays to port**. Outbound that puts the green marks to
   starboard; inbound it puts the red ones there ("red right returning") — but for a
   lane **color is never an input to the calculation**. It falls out, because lateral
   marks sit on fixed sides. Which side is "starboard" comes from the **direction of
   travel**, so the two directions ride opposite halves of the same channel and
   opposing traffic passes **port-to-port**. (A single mark, with no channel drawn
   round it, is the one place the color and the numbering are read - see 4 below.)

   **Where it does NOT apply**, and this is as much of the rule as the offset is:
   an **open bay or open ocean** transit, and **anything inside a survey or search
   pattern** — coverage lines, the reversals between them, and the routed hops that
   join them. A pattern is positioned deliberately; a keep-right offset applied
   inside one is neither lawful nor wanted.

   *This was wrong until 2026-08-31 and is worth knowing if you are reading old
   tracks.* There was no width test at all: the console marched perpendicular and
   called the water a channel if anything answered within 150 m on both sides, so a
   bay with shores 300 m apart was laned and the card reported compliance with a rule
   of the road. Routed detours inside a plan were laned too, which laned patterns.
   (Since 2026-12-02 water 300 m between two shores is laned again where it is a
   **natural channel** — both banks seen, for three widths or more — by a test of its
   own, said on the banner as its own kind, and with its own switch. Patterns are
   still never laned.)

   **A narrow channel is a charted object**, not a shape inferred from two distances.
   Rule 9 is written about "a narrow channel or fairway", and S-57 names both:

   * **FAIRWY** (`Fairway_area`) — the designated lane for larger vessels.
   * **DRGARE** (`Dredged_Area`) — a maintained depth, so a deep-draft vessel
     "can safely navigate only within" it, which is Rule 9(b)'s own test.

   Either makes the water Rule 9 water **at any width**. Failing both, the rule still
   applies where the water is **genuinely narrow** — under **150 m edge to edge** —
   because Rule 9 does not require a channel to be charted, and a 100 m cut between
   two banks is a narrow channel whether or not an ENC draws a fairway over it. That
   150 m is a **policy number**: COLREGS defines no width, so it is named
   (`NARROW_MAX_M`) and documented rather than buried in a comparison. (It is the
   narrow-water lane's limit still, and that lane measures it inside her buffer:
   153 m from bank to bank at a 3 m buffer and 159 m at 5 m, measured on the final
   build, 2026-12-03. Wider water between two banks is a natural
   channel's to read, item 6 below.)

   Traffic separation schemes (**TCTSBL**) are **Rule 10**, and recommended tracks
   (**RECTRC**) are neither a narrow channel nor a fairway; neither is treated as
   Rule 9 water. (Since 2026-12-04 each is read by a rule of its own - the chart's
   routing measures, below - and still not as Rule 9 water.)

   **Rule 9(b) always binds here.** Every hull this console drives is well under
   20 m (DriX 7.71 m, Z-Boat 1.9 m), so "shall not impede a vessel which can safely
   navigate only within a narrow channel" is never a case to test for. Its two
   actions are both implemented: keeping to the starboard outer limit is the lane,
   and not obstructing by crossing is Punch Out clipping a survey line that **spans**
   a channel — while leaving one **contained within** it alone, because surveying a
   channel is a normal thing to be asked for.

   **What defines the channel, in order** (2026-10-04 — Andy: *"Any given ASV should
   recognize a channel from the ENC before relying on buoy placement"*, and *"Often,
   there are not paired buoys but single buoys of a particular color"*):

   1. **The chart's own channel.** Where she proceeds along a charted fairway or
      dredged area, she rides **three quarters of the way across the polygon** — a
      quarter of its width in from its starboard edge — whatever the buoys or the
      banks would make of that water. The cross-section is the polygon's, taken square
      to her **course** (over 75 m either way, so a short jog of the routed path does
      not tilt it). A fairway is measured on its own rings, so a dredged berth or patch
      beside it is not part of it. Side water that opens abeam — a berth, a side
      channel, a basin — is an *opening*, and the channel's edges are carried across
      it; a short gap between two rings is bridged; and the lane is capped so it never
      stands outside a narrower stretch ahead or behind. She holds the line to the
      channel's **end** and eases off past it; leaving through its **side**, she eases
      off inside it. The line is held past the end only where it is to **starboard** of
      her path: where her path runs outside the channel's starboard edge, the line is to
      port of it, and she eases in to it inside the channel instead. Held past the end
      as an offset from a path that bends there, it put her on the **port** side of the
      water beyond - bound up the Piscataqua, through the south half of the Memorial
      Bridge's lift span and along the south side of the reach below it (2026-10-10;
      tests/channel_end.js, on that chart and that path). A crossing, a path beside the channel that never enters it, a
      basin about as wide as it is long, and a patch shorter than 120 m are not water
      she is proceeding along. A cross-section cut by the channel's own end — where her
      path turns within 75 m of it — is the end's, not the channel's, and does not
      narrow the lane; a channel that really narrows at its end (an entrance channel)
      is laned to its end. The cap reads each stretch's limits as that stretch measured
      them across its own track, round a bend too, so a narrowing just round a bend is
      eased toward before it - but not a cross-section where her path is still turning,
      or one that does not hold her: where two charted rings join at a bend, those are
      cut short by the ring she is leaving, and are no narrowing. It takes the lane to
      port of the channel's middle only for a narrowing on the stretch she runs straight
      along, where staying in the charted water needs it; a routed path that steps off
      the channel cannot drag the lane to port.
      An end is her lane leaving that end's own polygon, even into a dredged basin
      beyond it; but where her route itself ends in the channel, she
      leaves the lane inside it rather than carry it to the end and hook back. Where a
      mark's run brings her into the channel, the chart's line is the line from there.
      In a set, the lane's points are laid clear of the guard's standoff wherever the
      channel has such a point right of its middle.
   2. **Buoy pairs**, where the chart draws no channel — the paired-buoy centerline,
      below.
   3. **Unmarked narrow water** — the banks, below.
   4. **Single marks** — lateral buoys and beacons standing alone, in water the chart
      does not own. *Red right returning*: each is read from the numbered marks **of
      its own hand** before and after it along her route, its own named channel first.
      A buoy kept to starboard is passed **close** — `max(10 m, 2 × buffer)`, and
      outside the guard's standoff in a set; one kept to port gets a wider berth; a
      beacon is never brought close. A mark is **left alone** — neither passed close nor
      counted; the plan's own list (`plan.marks`) records why —
      when it is a junction mark, in charted water (the chart's lane governs), across
      land, unnumbered or alone, when the marks either side of it disagree, when its
      own named channel crosses her route, and when her channel goes on without her past
      it or she joins its channel only beyond it. Each pass is put in **one at a time**
      and kept only if no mark she already has on its proper hand ends up on its wrong
      hand — a mark it would cross brings its own pass along, or the pass is refused —
      and a mark on its wrong hand is seen to before a close pass is made. A mark that
      cannot be kept is **counted and said**. One too near her route's start or end to be
      moved for is excused the move — and the count too where it lies beside her berth
      or her destination (no further along than 1.5 times its distance off); one
      further along is counted, and so is one at a waypoint between two legs of a
      drawn transit, so a waypoint beside a mark does not hide it. Each transit leg's
      marks are judged on
      that leg's own part of the route, and every pass counts (up a channel and back, each
      mark twice); a mark beside the waypoint two legs share is one pass, counted once. A
      gate partner — the other hand's mark numbered one off, within 400 m, however her
      track crosses the line between them — is never read as the mark before or after,
      and another named channel's numbers speak for a mark only where they continue its
      count, numbered on from it (a cove numbered again from 1 beside a harbor's red does
      not). A pass is tried along the channel's course and, failing that, along her own
      track there; and where a mark would be left on its **wrong hand** because its pass
      cannot be joined to the one before it (or after it) within the turn limit, the two
      are laid again **aimed at each other** — buoy to buoy, which is the channel's
      course, where her own track is the shortest way and may cut across what the buoy
      guards. Only where the line between the two runs along her route: two marks
      abeam of each other across the channel are a gate, and she is not sent across to
      the far one. A pass that could not be joined is asked again each time another has
      been placed, until a round places nothing. The stage is bounded by **work** (80
      routed legs), not by the clock, so the same Go-To plans the same route on a busy
      machine as on an idle one. The bound is a **hard stop**: once it is spent no pass
      is tried again, not even one laid buoy to buoy to put a mark right — that mark is
      counted where it stands, and said.
   5. **A buoyed reach** — the stretch of her route between two such marks (no more
      than 1.5 km apart along it), where the chart draws no channel. The marks are
      what make it a channel; leaving each on its proper hand does not by itself put
      her on the starboard side of the water between them (a mark kept to port is only
      given a berth, and a beacon on the starboard hand is never brought close). So
      between the marks she rides **three quarters of the way across** the water they
      buoy, only ever moved to starboard. Its edge on each hand is the nearest of the
      **bank** (side water — a basin, a back channel — read across: what is judged is
      the water's *width* against its width nearby, never one bank's distance from her,
      which changes with every swing of her own path), a **local charted restricted
      area** wherever she is outside it, and that hand's **marks**: the line from one to
      the next where the water runs straight between them, and beside a mark the line
      through it along the water's course. Round a bend the line between two marks is
      no edge — the bank is. A stretch of it must be a channel: water two edges bound
      along at least 150 m, laned no further off her path than it is long at the
      lane's slope — a rock or an islet off an open shore, or two buoys forty meters
      apart, make no channel. The lane is read every 35 m along her route, and those
      places are **anchored at the reach's own marks** (2026-10-10): read from her
      route's first point, every one of them fell where the route's length before it
      put it, so a change kilometers back moved the lane - 27 m at Fox Point when the
      route got 10.9 m longer below the Memorial Bridge, and up to 68 m elsewhere on
      that run. Past the first of its marks the lane is now where her path round it
      says, wherever her route begins (enc_channel 90b).

      *Never across a mark, never round the far side of the bank.* Every lateral mark
      on her starboard hand stays there — a buoy kept to starboard is passed close, any
      other mark (a beacon, an unnumbered or junction buoy, a mark she is already on
      the wrong side of) is given a mark's berth. What of the bank she stands off is
      read between her cross-sections as well as along them — a pier's head, a point
      of the shore — and held over the smoothing, so it is rounded at the lane's own
      clearance (twice the buffer and two meters, or more), on the side the shortest
      route passed it. The chart still comes first: this lane is laid after the
      chart's own, and in charted water moves her no further than the chart's line.
      And it is kept only where the route that ships is no worse for it: no mark on its
      wrong hand that the route without it has right (mark by mark, not by the count),
      no lane the gate had to abandon where the route without it was not, no uncounted
      mark (no number, a junction buoy) between the two routes, no turn over the marks'
      own 45 degree limit where the route without it has none as sharp (within 5
      degrees) within 30 m, and no keep-out passed nearer than the lane's own clearance
      (a rock: its model's floor, below) and nearer, by more than the buffer or 3 m
      (the less), than the route without it passed it. A lane that fails only that
      last test is laid again held off what it grazed — not moved anywhere a shift
      could bring her inside that hazard's floor, eased off and back on either side —
      and judged again, up to three times; it is dropped for the whole route only if
      it still grazes, or fails any other test (dropped whole at its first graze, one
      dock at the Memorial Bridge cost an RTH its keep-right past Pierce Island and
      Henderson Point, and in Little Bay). In a set, where the planner
      re-gates the route at the standoff, the route without the lane is re-gated too,
      and two of these are asked again of what comes out — a mark on its wrong hand
      that the other has right, and a lane the gate abandoned — but not the turn, the
      uncounted marks or the clearance. A restricted area the chart cuts into pieces
      at its cell boundaries is judged whole.

      *A rock is a shallow point, not an edge* (his call on the review: "hold the lane
      and pass the rock wide. do not use a rock as an assumed buoy for path planning
      purposes"). A charted rock, wreck or obstruction, a shoal patch or a small islet —
      no more than 150 m across, with water all round it (twice its floor clear of
      anything else, measured from its outline) and no lateral mark within 50 m of its
      outline — neither bounds the lane nor stops it where it is held past a reach's
      end: she holds her lane and passes it wide. (Read as a bank, a rock 130 m off her
      path in a 500 m buoyed river pulled the lane in from 276 m to 112 m off her path,
      to pass it 18 m off; held, the lane passes it 146 m off.) Rocks closer together
      than twice the floor, outline to outline, are one rock. Which hazards may be
      rocks is read from the chart's class, because the chart charts a pile as a hazard
      point just as it does a rock: a pile, a dolphin, a bridge pylon, a hulk, a shore
      construction and every aid charted as a hazard point (a cardinal, isolated-danger,
      safe-water or special-purpose buoy or beacon) are the bank. So is anything built,
      however small — a pier, a float, a bridge support: the chart serves no floats, so
      a pier head standing off on its own may be joined to the shore by one that is not
      drawn — and so is a rock off a bank, a ledge longer than 150 m, and a hazard a
      lateral mark stands beside. The one exception is something built that the chart
      gives only as an obstruction, with nothing to say what it is: a fish weir, or a
      tidal turbine, cannot be told from a rock on the chart the console reads, and is
      passed as one, on either side (kept so for now, 2026-10-06).

      Only where the lane would bring her nearer to a rock than its floor, and nearer
      than her path without the lane passed it, is it passed — asked of the lane's line
      and of the route **as it will be smoothed**, because the smoothing rounds a bend
      in the river, or the knee where the lane eases in or off, sideways onto a rock the
      line cleared. It is passed on whichever side is the smaller move from the line,
      by moving **the lane's own line** over by what the rock needs abeam of it and no
      more: up past it on the far side (only inside a reach, and only where the lane
      may stand that far over), down short of it on the near side, as far as her own
      path. (Held instead at the rock's offset from her path, a rock on the lane's line
      where her path crosses the river on a diagonal toward a charted fairway held the
      lane 61 to 73 m off its line for hundreds of meters before it.) Where her own path
      passes the rock inside its floor, the lane can come no nearer her path than her
      path, so it rides her path past the rock over the whole of the pass, as the route
      without the lane would, rather than be given up for it. Its width across her
      line is read from its outline, so a shoal 15 m wide and 140 m long lying along
      her course is passed at its floor, not as if it were 141 m wide. The pass runs
      over the rock's own length along her route and, beyond it
      either side, its floor, two smoothing steps and a sample step (outside a set,
      about 120 m either side of a rock of no extent at a 3 m buffer, 175 m at 5; a
      charted rock with no sounding over it is sized by the assumed radius above, 10 m
      by default (50 m until 2026-10-09), and that is added too), so the smoothing that follows rounds nothing
      back toward it. A far pass that another rock's near pass has made
      impossible gives way to a near one (a side only ever changes far to near), a
      pass the smoothing still cuts into is widened by what it cut, and the line is
      laid again — twelve rounds at most (`ROCK_ROUNDS`). What is left after them is
      for the test above that keeps or drops the lane, at the rock's floor.

      **Channel rocks**, under *Turn shape* on the survey card, picks that floor, for
      trying both — for the lane between single marks (4, above) and nothing else, by
      design: in the chart's own channel, between buoy pairs and in unmarked narrow
      water a rock is passed at the ordinary keep-clear whichever is chosen. *Land*
      (the default) passes a rock at the lane's own clearance from a bank: the keep-clear (the
      buffer, or the guard's standoff in a set) and a
      further buffer and two meters, 6 m at the least — 9 m off at a 3 m buffer, and
      12 m at 5. *Shoal* passes it at the keep-clear and a march step, 2 m or half the
      buffer where that is more, as any spot of water shallower than the floor — 5 m
      off at a 3 m buffer, 7.5 m at 5; where a set puts the guard's standoff at 12 m,
      at a 3 m buffer, 14 m to Land's 18 m. Twice the floor is also what makes a
      cluster and what water all round means, so the two can read the same water
      differently: at a 3 m buffer two rocks 15 m apart are one rock as Land and two
      as Shoal. It changes no keep-out
      and rebuilds nothing: the next Go-To, RTH, transit, survey approach or leg into
      a later survey is planned with what it says, the transit and RTH estimates on
      the Lines card are worked out again for it, and a fresh page starts on *Land*
      (it is not saved with the mission).

      *Restricted areas are facts, not walls.* Whether one is a keep-out is still the
      operator's **Dredged / restricted** toggle. But the lane between single marks is
      not laid **into** a local one (no bigger than 1 km²) — a shipyard's waterfront, a
      security zone, a barrier — wherever she is outside it; where the shortest route
      runs through one she is moved there only toward its nearer edge. A regional one
      (a no-discharge zone covering half a river) bounds nothing. The chart's own
      channel, a buoy-pair lane, the banks' lane and a mark's own pass are laid where
      the chart, the buoys or the banks put them, restricted area or not.

   6. **A natural channel** (2026-12-02) — water no chart and no buoy marks, which is
      a channel by its **shape**: a bank on **each** hand (the shore, a pier, shoal
      water below the depth floor — a rock is never an edge), no more than **500 m**
      apart as they typically stand — **bank to bank**, whatever her buffer and
      whatever standoff the set gives her — for at least **three times that width**
      along her route and 300 m, measured over water with both banks seen. She rides
      three quarters of the way across it, as in a buoyed reach, and is **only ever
      moved to starboard**: a route already right of that line is left where the
      search put it. One bank, a gap between two islands she passes straight through,
      a cove, a basin and wider water are not channels; water under about 150 m wide
      keeps the narrow-water lane, with this rule on or off.
      *What is a channel is the chart's to say*, and each review of 2026-12-03 found
      a place where it was not. The **width** was measured over the water left inside
      her clearances, so the limit moved with her speed and the set: 524 m of river
      was a natural channel at a 5 m buffer and 560 m in a 2.4 kn set. And the
      **length** was counted in steps of her route from wherever it began: a river
      400 m wide and 1,180 m long was a natural channel at a 3 m buffer and none at
      5 m. Both are measured off the chart's own outline now — that river is a
      channel at 1,203 m and not at 1,197 m, at each of eight buffer and standoff
      settings on three tracks (`tests/natural_channel.js` 5c).
      *A limit to know:* a natural channel **under about 200 m wide** is read as one
      only from about **600 m** of length (680 m at a 10 m buffer), not from its
      three widths: her banks' typical distance is taken over a window 600 m either
      way, and over a shorter channel most of that window is open water. A shorter
      one is not laned — she sails her own route, as before this lane — and the
      300 m floor never binds.
      *A rock in one is given a wide berth* (2026-12-03): a charted rock, wreck or
      obstruction is passed **50 m** from its charted extent (`NATURAL_BERTH_M`, deep
      water first's own berth), where between marks the lane passes one at its own
      floor — marks vouch for the water between them, and nothing vouches for a
      natural channel but the chart's depths. The sweep found it off Honolulu: two
      charted obstructions and a wreck passed 22–28 m off where her own route passed
      them 49–97 m off. And it is passed **on the side her line passes it**, not on
      whichever is the smaller move: a rock on the line, or to starboard of it, on her
      own route's side — toward the middle — and never nearer than that route passes
      it; a rock the line already leaves to port is left to port, but only where the
      berth holds both ways, off the rock and off the bank beyond.
      *And so is everything else on her starboard hand* (the review, 2026-12-03). A
      buoyed reach's lane stands a few meters inside its bank and passes a channel
      buoy close, because the marks vouch for the water between them. Nothing vouches
      for a natural channel but the chart, and the natural lane had inherited those
      margins: a charted rock with a buoy 40 m from it was passed 35 m off where the
      same rock with no buoy was given 60 m, and a lone red buoy in a river 400 m
      wide was passed 9 m off, as a channel buoy is. So where the **natural** lane
      moves her:
      the bank, and all that is the bank to the lane — a pier, a pile, a bridge
      support, a jetty charted as a line, an islet charted as a point, a rock with a
      buoy beside it — is given the same **50 m**, held on into a buoyed reach that
      adjoins it (in a natural channel under about 200 m wide she therefore rides the
      berth's line, nearer the middle than three quarters across; and where her own
      route is already nearer the bank than the berth she is not moved at all). A
      charted channel's own line is the exception: the chart vouches for that water.
      *And the berth is asked of the route that ships* (the second review,
      2026-12-03). The lane laid its **line** 50 m off, and the smoothing after it
      rounded the foot of an ease back toward what the limit was for: a river's bank
      was passed 48.7 m off in a river 160 m wide, and a pile the line cleared by
      50 m was passed 46.0 m off by the route — where her route without the lane
      passes it 55.0. So the line is laid a little further off than the berth (3 m,
      and half a bank ray's step: about 53 to 55 m off the bank in a river 170 to
      190 m wide at a 3 or 5 m buffer), and the judge asks the berth of the
      **route**: a lane that would ship inside it — nearer than her route without
      the lane passes the same thing there, by more than the 3 m of slack every
      floor is asked with — is laid again held further off, by degrees, and failing
      that the natural stretch is left out. With the line laid further off the
      judge is a backstop: of some 5,700 worlds tried it decided one that a chart
      could draw, which is its fixture (`tests/natural_channel.js` 12z).
      *How near that comes, end to end:* in 110 plans up seeded rivers built from
      chart features (piers, piles, bridge supports, islets, a rock with a buoy),
      the natural lane's nearest pass of anything her own route passes wider was
      47.0 m — inside the berth by that slack and no more — and a pier head her own
      route passes 93.5 m off was passed 47.6 m off, where the first build passed
      it 24.3 m off. *A known limit beside it:* where the **narrow-water**
      lane already rides her inside the berth, a natural stretch elsewhere on the
      route can move that finished pass by a few meters through the finishing of
      the route — the smoothing, and the gate and the prune after it
      (45.9 to 41.7 m off a pile was the most; never under her buffer). That is the
      narrow lane's line, which this lane does not own.
      An **offshore mark** keeps its whole berth, as in open water (30 m at a 5 m
      buffer), and is never passed close. A mark **no reach vouches for** — one whose
      hand was not read, or an offshore mark — holds her inside its line, a mark's
      berth inside it, for 1,500 m either side of the mark, so she does not ride
      beyond a buoy's line and swing in to round it. And a stretch between marks too
      short to be a reach, which the natural lane carries her through at its own
      line, is the natural channel's in all of this.
      *A charted channel through part of a river governs there* (Andy, the same day:
      *"A river may be treated as a natural channel, but may also have a designated
      charted channel through a portion of it"*): in it she rides the chart's own line;
      beside one she is not in she keeps the river's line, but **never in that
      channel's port half** — there she takes the charted channel's own line. (Her
      *line*, that is. The ease onto it and off it is a slant, and a route that ends
      at a charted channel's port edge comes off the river's line through that half:
      one of the last sweep's 643 routed Go-Tos did, at Newburyport — its last 315 m
      up to 44 m inside a fairway's port edge, where the route with Natural channels
      off runs 1 to 21 m outside it. Leaving her on her own route there is an open
      call.) Charted water the chart's lane leaves alone (a basin) is left alone by
      this lane too.
      The Intent card adds *"and right of center in a charted channel through part of
      it"* only where her line rode one (`plan.how.naturalCut`; the second review: it
      was said of every natural channel, a river with no charted water among them). A
      buoyed channel across the water, and the Corps' river water, stand it down; and a
      natural channel **costs her no buoyed reach**: from about 300 m inside a reach's
      end marks the lane between the marks is the same, asked or not. At a reach's
      ends she comes to the marks' lane from the natural channel's line and not from
      her own route (12 m further to starboard at the first mark of a reach in a river
      400 m wide), and the berth of a rock in the natural water just outside a reach
      carries a little way into it — toward the marked channel's middle, never past
      it, the rock given its 50 m. The lane is judged whole on the route
      that ships, so where one natural stretch is at fault the lane is laid again
      without the stretch nearest the fault (within 1 km of it, three rounds at most),
      and failing that she gets the lane she had before natural channels.
      *A known limit, older than this lane:* the rock pass reads each rock at one
      station on her route, the nearest. Where a rock lies nearer **another leg** of
      the same route — a Go-To round the end of a breakwater, the rock beside the leg
      beyond it — the pass is laid at the wrong leg, the judge refuses the lane or
      holds it off the rock, and she sails her own route past the rock instead of the
      lane. A buoyed reach's lane has always been lost the same way; a natural
      channel's wider berth makes it likelier. It costs her the lane there, not the
      berth: the route that ships is still asked the rock's floor.
      *A limit of the berth itself, found by the last real-chart sweep (2026-12-03):*
      "the route that ships", above, is the route as the lane stage finishes it.
      Where her standoff stands above her buffer, the standoff's re-gate runs after
      it (`passage.js` `keepStandoff`): a leg not clear of the standoff is replaced
      by a patch of the search's own, pruned and not smoothed, from wherever the
      lane left her — so past a splice she is not quite on the route she would
      sail with the rule off, beyond the lane's own water as well as in it. That
      re-gate asks the marks again, and an offshore mark's berth; a danger's berth
      it does not ask. In 643 routed real-chart Go-Tos the most it came to was 6 m:
      off Honolulu a shoal patch passed 35 m off where the route with Natural
      channels off passes it 41 m off — at a splice 190 m beyond the last water
      the lane had moved her in, both routes more than 50 m from the shoal before
      the re-gate spliced each of them — on a plan whose nearest pass of anything
      is no nearer with the rule than without. The banner says PARTIAL of such a
      plan. Not mended here: shipping the route without the lane wherever the
      re-gated lane passes a danger the nearer would cost her the lane wherever it
      fired — an open call.
      Nor is the lane's turn test asked again there (it never was, of a reach's
      lane). Over the 643 the turns over 45 degrees fall from 527 to 503 with the
      rules on — more on 2 plans, fewer on 15 — but a plan can ship one the judge
      would not pass: 56 degrees eleven meters out of her start on the Piscataqua,
      at a splice, and 48 and 49 degrees in a buoyed reach off Honolulu.
      *What it costs to plan:* the lane is judged on the route that ships, and laid and judged
      again for each hold and each stretch left out, so a plan through natural water
      takes longer. Measured on a two-core laptop with the planner's clock stopped: a
      20 nm Go-To into Portland with no natural channel on it, 12.6 s against 11.6 s
      without the rule (the cost of looking); and the slowest of the real-chart
      sweep's plans with a natural lane on them, 6.4 km at Honolulu with 1.7 km of it
      moved by the lane, 51 to 65 s against 21 s — the lane's own laying and judging, and more of the standoff's
      re-gate after it. The numbers
      are **policy numbers**, named in `routing.js` (`NATURAL_MAX_WIDTH_M`,
      `NATURAL_RATIO`, `NATURAL_MIN_M`, `NATURAL_JOIN_M`, `NATURAL_FAULT_M`,
      `NATURAL_DROP_ROUNDS`, `NATURAL_BERTH_M`). *Route rules → Natural channels* (Keep right / Off);
      `tests/natural_channel.js`.

   **Channel first (2026-12-02).** Every lane above answers *where in a channel* she
   rides, and each starts from the search's own route — which knows no channel. A
   route that ran **beside** a charted channel stayed beside it: into Portland Harbor,
   outside the fairway for 2.1 km and up to 264 m from it, with a green buoy on its edge
   204 m on her wrong hand. So on a passage leg, before the lanes, a stretch where a
   charted channel (no wider than 800 m) runs beside her — within 500 m — and along
   her way for 150 m or more is moved into the channel, eased in and out, and the
   chart's lane then keeps her right in it. It is taken only where the channel is **on
   her way**: water outside a channel is priced at three times water in it, the moved
   stretch must cost a fifth less than the one it replaces, and it stays inside deep
   water first's detour cap — so a crossing, a brush past a channel's end, and a route
   leaving it for a destination off to one side (*"stay right and then aim right at
   the beginning of the survey"*, 2026-09-01) are left exactly as they were. Where a
   channel runs beside her on each hand, each is its own stretch — she is never led
   out of the one, across her own track and into the other — and where the two
   crowd each other the one with more of her route beside it is asked (and a
   stretch left for one that is then itself left is asked again: the second
   review, 2026-12-03). And it is
   **judged on the route that ships**: what is laid is a path for the stages after
   it — deep water first, the lanes, the standoff's re-gate — and what they make of
   it is what she sails. So the leg is planned both ways, and the channel is taken
   only where the route it comes to is **in a charted channel for at least 50 m
   more** than the route her own path comes to, and is no worse than it:
   no buoy of its own count on its wrong hand, or inside its berth, that her own
   route keeps — mark by mark (a buoy abeam of the charted channel she is brought
   into is the chart's to answer for, as for any route up that channel: the chart
   before the buoys); no danger passed closer, inside the lanes' own floor, than her
   own route passes that part of it; no sharp turn where her own route makes none;
   no more shallow water outside every charted channel than her own route has, 50 m
   aside; and nothing beyond the water the chart was read over. Where a leg has more
   than one stretch taken, a fault costs only the stretch nearest it: the leg is
   planned again without that one, twice at most — and a shallow-water fault is
   placed in the water her own route does **not** cross, so the stretch given up is
   the one that took her there (the second review: placed at the moved route's
   largest run, a bar that both routes cross cost a leg both of its stretches).
   (The review of 2026-12-03 found the first build judging only the marks and the
   dangers. Measured after it over the sweep's 31 Go-Tos with a stretch taken, 7
   shipped a route no more in a charted channel than her own, and 8 a turn of 46 to
   60 degrees her own route does not make.) The banner says what **shipped**,
   against the route that ships with Channel first **off** — *"channel first:
   4.01 km more of her route in the charted channel beside it, 116 m longer"*, the
   length only where it differs by 50 m or more. (A stretch is judged against her
   own route on the same leg; but where open water first's leg is used the buoys
   can leave a different leg standing with channel first than without it, and said
   against her own route on the leg a Go-To at Boston read *"2.23 km more … 76 m
   longer"* on a plan 1.63 km more in a channel, and 1.80 km longer, than the plan
   with Channel first off. The second review.) The Intent card says how far outside
   the channel she ran and each stretch left as routed, and why: not on her way; too
   long a way round; no clear way into it; no room to bring her into it; a buoy on
   its wrong hand, an offshore buoy inside its berth, a danger, a sharp turn or
   shallow water that her own route does not have; beyond the water the chart was
   read over; or the route it came to no more in the charted channel than her own.
   Open water first is asked before it, so a leg open water takes wide of a danger
   near a channel may no longer have the channel beside it; and a danger in a
   channel's middle refuses that stretch whole. *A limit to know, and an open call:*
   of a danger the judge asks the lanes' own floor and no more, as the lanes do of
   themselves. So a land islet inside a charted fairway that the chart's lane and
   the standoff take her round outside that floor does not stop the stretch, and she
   then passes it at that distance: 25.3 m off at a 14.7 m standoff, in a world of
   the second review's, where her route beside the channel passed it 360 m off. (An
   islet nearer the channel's middle, in the lane's way, refuses the stretch; and a
   charted rock in that islet's place refused it too — a sharp turn her own route
   does not make — and her own route shipped.) The chart vouches for a charted
   channel's water, as it does for a route already in one. *What it costs to plan:*
   a leg with a stretch taken is planned both ways — her own route and the route
   brought into the channel — and again for each stretch given up; and every leg the
   planner tries for a passage (open water first's wider way, the router's own) is
   asked in its turn. Measured on a two-core laptop with the planner's clock stopped:
   the 20 nm Go-To into Portland, 21.6 s against 11.6 s with channel first off; that
   6.4 km Go-To at Honolulu, 36 s against 21 s, where the stretch was on a leg that
   did not ship — and about 80 s with natural channels
   kept right as well. A leg with no charted channel beside it is planned once, as
   before. *Route rules → Channel first* (First /
   Off); `static/js/channelfirst.js`, `tests/channel_first.js`.

   **Joined at its seaward end (2026-12-04).** Andy, of a Go-To into Portland from
   offshore: *"The ASV did not seek out a fairway/channel ENC feature until close
   into shore, then it followed as expected"* — and, asked, *"yes, join at the
   seaward end"*. Channel first moves a stretch that runs **beside** a channel; a
   route that closes on a harbor's approach at an angle has no such stretch until it
   is nearly in. Replayed from 7 nm off Portland Head on bearings 120 to 180 degrees,
   her route first entered the deep-water route or the fairway 1.8 to 3.9 nm from the
   entrance, where the route's seaward end lies 5.7 nm out. Now **the approach she
   arrives by** — the charted channels channel first reads (a fairway, a dredged area,
   a recommended track's corridor, a two-way or deep-water route; never a one-way
   lane), joined where they meet or across a junction's precautionary area, that her
   destination lies in — is measured along its length to her destination, and its
   **ends** are where that distance peaks and the charted water ends: where the
   approach goes on as a traffic separation scheme's one-way lanes, or meets its
   separation zone, the piece there is no end. An end is joined where it lies at
   least 500 m farther out along the approach than where her own route takes it up,
   is no farther from her destination than her start is (never back out to sea for
   it), is reached without crossing the approach, and keeps within channel first's
   limit on added length — asked of the straight way to it and again of the way the
   planner finds; of those, the one that costs least. She is taken to a point 250 m
   outside the end, lined up with it, in to its middle and up the approach to where
   her own route takes it up, and the chart's lane keeps her right in it. It is
   judged on the route that ships as a moved stretch is — no buoy left wrong, no
   danger passed nearer, no new sharp turn — but for the turn she makes onto the
   approach outside its end, in water the search found clear.
   **An end near the edge of the water read is read first.** The page reads the
   chart round her start and her destination, and beside them as far as open water
   first looks; from due south of Portland Head the route's seaward end lay 845 m
   past that. And where that read cuts the approach at a junction, what is left of it
   ends there: from due east of Portland such an end, 2.2 km inside the water read,
   was joined in the middle of the route (the review). So an end within 3 km of the
   edge of the water read is not joined. The plan hands it back, the page reads the
   chart 3.5 km round it (*"reading the chart out to the seaward end of the
   approach…"*) and plans again, once, and that plan ships; where the read cannot be
   had, her route is planned without the end and the Intent card says so (*"its end
   lies past the water the chart was read over"*). Replayed over the chart as the
   page reads it, from 7 nm off on bearings 80 to 210 degrees: from 100 to 180
   degrees she joins the deep-water route at its seaward end and rides it on the
   starboard side to the entrance, 0.2 to 3.7 nm longer than before (100 degrees the
   most, 13.5 nm against 9.9); from 80 to 95 and 190 to 210 degrees her route is as
   before. From 85 to 95 and 190 to 210 degrees the first read reaches a junction,
   and read, the end lies past it in turn and is not read again — so those Go-Tos
   plan twice for the same route. Where the water out to the end is read already —
   the console keeps what earlier commands read — they join it too: over the whole
   chart, from 95 and 190 to 210 degrees, 3.2 to 4.6 nm longer (210 degrees: 16.3
   nm against 11.7). The banner: *"channel first: joined the charted
   approach at its seaward end, 8.55 nm out along it - …"*, then what the route
   gained and cost against channel first **Off**. Planning on this machine, both
   plans, the planner's clock stopped: 8 to 32 s where she joins it against 4 to
   10 s, and up to 61 s against 34 s where she plans twice for her own route. The
   line table's transit and RTH rows, which read no chart, are planned without that
   read, so they can show a shorter route than the one the command sails. Channel
   first **Off** turns it off as well. `tests/channel_first.js` 18–18n,
   `tests/chart_box.js` 4q–4u.

   **Local tracks (2026-12-03).** Here and there the shape of a channel defeats the
   general rules. Seaward past Henderson Point on the Piscataqua the bend is so
   sharp that the line from green 11 to green 9 runs along the point's shore and
   red 10 stands on the point, so every lane built from the marks rode the inside
   of the bend: an RTH of 3 December passed almost on the point's shoreline. A
   *local track* (`static/js/localtracks.js`, `LOCAL_TRACKS`) is a way past one
   feature, drawn by hand in one direction. Last of a passage's stages, where her
   finished route passes within 60 m of a track's first point and then of its last,
   and keeps within 300 m of it between, that stretch is replaced by the track; the
   route before and after it is untouched. It is taken only where every 2 m of it
   is clear at the clearance her route was planned at, no join turns her more than
   45°, no mark her route kept is left on its wrong hand (nor a mark the chart's
   lane passed on its proper hand, nor an offshore mark inside its berth), and it
   lies inside the water the chart was read over;
   otherwise her route stands and the Intent card says why. The banner adds "on
   the local track past …" for a track taken. One track ships: Henderson Point,
   seaward — red 10 left to port, green 9 to starboard. Upriver the lanes keep her
   right on the Henderson Point side, and there is no track. Once the chart's
   recommended track there placed the lane (4 December 2026), the passage was planned
   again without the local track: the chart's lane holds her off the point, but
   nearer it and nearer red 10 than the local track does, so the track stays as the
   last resort. A new track is drawn
   on the chart and replayed through a plan on the real chart before it ships. Not
   asked of a drawn transit or Upload's legs (`routePlan`); `tests/local_tracks.js`.

   **The two buoy-made channels, geometrically:**

   * **Marked channels** — each port-hand buoy is paired with its nearest
     starboard-hand buoy; the pair midpoints, in number order, are the centerline,
     and half the pair spacing is the local half-width. The console picks the
     channel by the **longest stretch of the routed path that actually runs along
     it**, so a channel merely passed nearby is ignored. A mark of the pairs is
     "ridden as a pair" only where that lane really leaves it on its proper hand;
     otherwise it is read as a single mark.
   * **Unmarked, channel-like water** — a basin exit, a canal, a cut between banks.
     The centerline comes from **the water's own edges**: the console looks out both
     sides and takes the middle of what it finds. This engages **only where both
     edges answer** within the vessel's channel reach — genuinely confined water.
     Open water and a single bank nearby are left alone, so a plain open-water Go-To
     is never bent toward a channel that isn't there. The reach is buffer-scaled, and
     `planning.channel_reach_m` may **widen** it for a big boat in a wide fairway; it
     is a maximum, never a substitute, so an override *below* the buffer-scaled
     default cannot narrow the search.

   **Where the lane lets go.** A channel does not end at its last buoy, and neither
   may the lane — releasing at the final mark cuts back across the fairway exactly
   where converging traffic expects the vessel to stand on. So the centerline is
   **extended** along its own terminal axis before the lane is built on it, and the
   full quarter-width offset is held right through that extension, **entering and
   leaving alike**. How far: as far as the **charted channel** continues, or **one
   full channel width** past the final pair — whichever reaches further, capped so a
   dredged area running well beyond the buoyage cannot drag the lane along water the
   marks never claimed. Two separate channels with a gap between them stay separate.

   A **lone buoy is not a wall.** Marks are kept clear (don't hit a buoy) but never
   bound the channel on their own — you may pass either side of a mark. Only
   *paired* marks define a fairway.

   **Safety first, every time.** The lane is *spliced into* the ENC-routed path, so
   the routing that gets the boat out of a basin or around a breakwater is preserved
   — the lane only replaces the stretch running along the channel. The offset is the
   largest that keeps the boat in **clear water**, rate-limited so the track eases in
   and out where one side is shoal. Every leg is clearance-checked; if a leg cannot
   be routed the lane is **abandoned entirely** and the plain routed path is used.
   A leg that can be routed only the long way round — more than twice the search's
   own way between the same two points, plus 200 m — takes the search's own way there
   instead (a lane leg 89 m long was once patched round the land, 10.6 km). A boat
   starting or arriving **inside the buffer** is led out of the water she lies in
   without a splice, as long as the leg does not close on what she lies beside; past
   that water the leg is checked like any other, so a pile or a dolphin a few meters
   beyond her berth is not waved through with it. **Only what she lies beside is let
   off:** a pile, a float or the next pier that does not block her own berth keeps the
   whole buffer along that leg (`lessBlockers`). In a set, the standoff's re-gate lets
   that water come as near as the buffer (the law the route has already passed), and
   routes a patch out of her start, or into her goal, at that endpoint's own clearance,
   so it neither hooks round her nor jumps to the far side of a point of land. A leg
   into or out of an endpoint inside the margin never runs through a keep-out: where
   the only way in at the standoff would, the route is found at the buffer and the
   plan says it runs inside the standoff.
   Where the gate gives a lane up, the search's own route ships in its place, and its
   legs are asked under the gate's law too (`gateUnclear`). A leg that does not keep the
   clearance it was found at counts as inside the standoff. The banner of a Go-To, a
   return, a drawn transit or an Upload then says on how many legs, and whether it
   passes inside the buffer (`tests/gate_endpoint.js` 28-28p).

   **A way out of a berth inside the buffer keeps the buffer off everything else.** The
   search's own leg out of such a berth, or into it, keeps the gate's law too, so the
   two cannot come to differ. Measured from a berth 1 m off a pier with a row of piles
   14 m out and a 3 m buffer: in a 19.5 m standoff the route that shipped passed 0.71 m
   off a pile, and it is 3 m or more off every pile now. Where the only water out is
   too narrow for the search's grid (2.8 m of clear water between a finger pier and a
   float), the way is found on a fine grid about the berth (`berthLead`), one way for
   each open water in reach. Where no way keeps the buffer, the command is refused and
   the refusal says why: `she lies inside your 3.0 m buffer, and no leg out of that
   water was found that keeps the buffer`. Lower **Buffer m**, or move her clear by
   hand, and give the command again. A local track is laid after the lane's gate, so
   each of its legs is asked whole and the route with a track in it is asked again
   (`tests/berth_way_out.js`, `tests/local_tracks.js` 4b).
   And every shipped route is **flyable**: a splice seam can fold a reversal a few
   meters long — a turn no hull can make, which a vessel answers by orbiting the
   waypoint — so the producer prunes any such fold whose neighbors connect clear (a
   mark's run gives way at its ends; its pass point never does).
   The clear-water condition means a corner that exists to dodge an obstacle stays.
   The console never plans a leg it has not verified. Survey coverage lines and
   teardrop turns are never offset (planned geometry). The track is resampled at a
   fixed spacing and lightly smoothed, and generated Go-To / RTH / Transit waypoints
   draw as unlabeled diamonds.

   **The banner says what was ridden, and how much of it** — for example *"Keeping
   right: right of center in the charted channel; channel lane, centerline to port;
   7 marks left to starboard, 6 marks left to port"* (and *"right of center in the
   natural channel"* between two banks). Each part is claimed only where it
   stands on the route that ships (after the smoothing, the gate and, in a set, the
   standoff re-gate): the chart's lane where the finished route crosses its water
   more than half way over (and not at all where most of that water was crossed short
   of it), the pair lane, the banks' lane and the buoyed reach's lane (*"right of
   center in the buoyed channel"*) only where their moves lie outside water the chart
   owns — the last only where it was kept — and the marks counted where the finished
   route leaves them. The
   Intent card says how many of the buoys kept to starboard were passed close —
   *"(5 of the 6 buoys kept to starboard passed close)"* — rather than claiming it of
   every one. A mark on
   its wrong hand is said as that — *"1 mark NOT left on the proper hand"*. **PARTIAL**
   is said when a stretch was handed back to the router, a second buoyed channel was
   neither kept mark by mark nor ridden by the chart, the charted water was ridden
   less than half way across for more than a few samples, or a stretch of the
   keep-right lane was left out for a fault the judge found in it. A banner claiming
   keep-right over a route that is not keeping right is worse than no banner: it is a
   claim you would otherwise have checked yourself. So a lane with **nothing left to
   say of it is no banner** (2026-12-03): where the only lane a plan had — a natural
   channel's, a buoyed reach's — is not on the route that ships (in a set the
   standoff's re-gate shipped the route without it) and no mark is counted, nothing
   is claimed, where the banner used to read *"Keeping right: "* and stop. A route
   with **no kind of lane left on it that is PARTIAL** — the chart's lane ridden
   short, say, or a stretch the standoff's re-gate handed back to the router —
   says so: *"Keeping right: no lane kept — PARTIAL: some of this route is not
   laned"*, and the Intent card with it, *"no lane kept - PARTIAL"* (the second
   review, 2026-12-03: the card read *"keeping right, but PARTIAL"* under that
   banner).

   **A maneuver is laned as it always was.** The way round a contact, the way back
   onto a line and the way back onto station are a few hundred meters of avoidance,
   not a passage up a channel: no chart lane, no marks, no channel first and no
   natural channel.

   **Offshore marks are kept off their dangers, not followed (2026-10-12).** A
   lateral mark whose direction of buoyage cannot be read, with no channel about it, is
   an **offshore mark**: it guides a vessel away from the danger beside it rather than
   down a constrained path. The route keeps each one **between her and the charted
   danger beside it** (a rock, a shoal below her floor, land), on whichever hand that
   puts it, at its whole berth (30 m at the DriX's 5 m buffer, even where her route already
   passes on its safe side) and never close - where the water gives her less, the banner
   and the Intent card say the mark was passed inside its berth; it is no channel's edge and makes no
   buoyed reach. A mark of another name more than 1.5 km along her route no longer gives
   a single its direction, since singles that far apart are each numbered for their own
   danger. On a Go-To past Thacher Island off Rockport the route had run 90 m outside
   Oak Rock Buoy 2 and Thacher Island Buoy 1; it now passes between them, with Oak Rock 2
   its berth to starboard. The banner and the Intent card count offshore marks apart
   from the channel marks ("2 offshore marks kept between her and their dangers"), and
   one NOT so kept is always said (`tests/offshore_marks.js`).

   **Buoys and beacons are read by role (2026-12-03).** A safe-water buoy marks the
   middle of a safe passage, with water all round it; the other aids mark a channel's
   edge, a danger, a rule or a tie-up spot. Each aid is now read for what it is, from
   its chart class (`static/js/aids.js`): lateral and junction marks, safe-water,
   isolated-danger, cardinal and special-purpose marks, mooring buoys and light floats,
   each a floating buoy or a fixed beacon. Before, every lane took all but the lateral
   marks for the bank, so a safe-water buoy in a channel pushed her lane off the water
   it marks as safe. Now a safe-water mark is never a bank. Where a buoyed channel is
   about it, she keeps it **close to port** whichever way she runs, so the two
   directions pass port to port; a safe-water beacon, which stands on a structure, gets
   a port mark's berth. In open water, in a charted channel (the chart's lane governs
   there) or with land between, it is left alone. The banner and the Intent card say it
   ("1 safe-water mark kept to port"), and one NOT kept to port is always said. A
   special-purpose mark carries a rule the planner does not read (a speed limit, a
   no-entry or swim area), so the Intent card warns of those within 200 m of her
   route, the nearest five by name, to check the chart (`tests/aid_roles.js`). A
   safe-water buoy in a natural channel with no lateral marks is not governed, since no
   channel is read about it there.

   **Buoys are passed outside their watch circles (2026-12-03).** A buoy floats on a
   chain, so it can lie anywhere within its watch circle, not only at its charted
   position. A passage (a Go-To, an RTH, a transit, the leg into a survey) is planned
   with each floating buoy as a circle whose diameter is twice the charted depth there:
   the radius is the depth (the deeper bound of the depth area, capped at 80 m). She
   passes outside it on its proper hand: a buoy she keeps close is passed a close pass
   out from the circle's edge, and a mark kept to port gets its berth from the edge. A
   mooring buoy's circle is a moored boat's swing: its watch circle, 3 m of mooring line
   and 12 m for the boat. A beacon stands on its rock and stays a point, and so does a
   buoy with no charted depth. Where a circle would close water she could use, that buoy
   is passed at the usual distance and named on the Intent card:
   - a red and a green buoy whose circles leave less than two close passes between them;
   - a lateral buoy whose circle leaves less than that in ANY passage past it, to the
     shore, a danger or a beacon. Which side of a lateral mark the channel lies on is the
     buoyage's to say, not the water's: the water between it and the shore may be the
     channel it marks;
   - any other buoy whose circle leaves less than that in its widest passage, unless it
     has open water beside it (she goes round it);
   - and a buoy within 200 m of her start or her end, so she leaves and reaches her berth
     as before.
   Otherwise a mooring's swing circle is never given up. The circles never take her round
   a buoy to its other side: where the way outside them would, or where no way outside
   them is found, the leg is planned as before, and the Intent card says which. The card
   counts the buoys her route passes outside their circles, measured on the route, and
   warns of any it passes inside one: with hazards off, a buoy no stage moves her for is
   not held off. The guard, the punch, a survey's own lines and the way round a contact
   are unchanged: the circles are a planning margin, not a wall the boat is held off
   (`tests/watch_circles.js`).

   **Buoys drift in the simulator (2026-12-04).** In the simulator a buoy is not where the
   chart prints it. The chart page sends the simulator its floating buoys, each with its
   watch circle, and each buoy within 2 km of her is laid downstream of its charted
   position by the modeled stream at the buoy: at the circle's edge in a stream of 1 kn or
   more, that share of the radius in a weaker one, and at its charted position at slack
   or in a calm run. It swings round as the stream turns, over a couple of minutes. The
   chart draws each buoy that lies off its charted position as an orange ring, with a
   dashed line back to where it is charted. As she passes a buoy the simulator writes
   down her hull's least clearance from where it really lay, and from where it is
   charted, in the session log (`sim_buoy_pass`). A pass within a meter of her hull is a strike,
   said on the banner (`simBuoyStrikeSay`); no card lists her passes (the Mission Status card's Buoys
   row was taken off it). A Reset, a Spawn here, and a port or vessel switch start her passes over
   (2026-12-14), where the simulator went on naming a buoy at the last port, and being lifted
   away from a buoy is no pass of it. A mooring
   buoy moves within its own circle, with no boat modeled on it, and a buoy with no
   charted depth stays put. The planner, the guard and the punch still use the charted
   positions: the drift tests the margins they plan with and does not steer her
   (`sim_buoys.py`, `tests/sim_buoys.py`).

   **One stretch at fault costs her that stretch alone (2026-12-04).** The keep-right
   lane (a buoyed reach, a river's channel, a natural channel) is judged on the route
   that will be flown against the route without it. A fault anywhere on it used to cost
   her the lane for the whole route: a mark the lane would leave on its wrong hand, a mark
   it would carry her across, a turn sharper than her route without it makes there, or a
   hazard passed nearer than its berth. Now the lane is laid again without the stretch
   nearest the fault, within 1 km of the water that stretch moves her through (its ease
   in and out included), and judged again, up to three times. The first laying that
   passes is flown. Her route as planned runs through each stretch left out, the banner
   says PARTIAL, and the Intent card names each stretch: where its fault was found and
   what the lane would have done there. Where the planner's re-gate at the standoff leaves
   a mark on its wrong hand, the stretch nearest that mark is left out the same way, once.
   Where leaving stretches out does not clear the fault, no lane is kept, as before
   (`tests/reach_stretch.js`).

   **The chart's lanes first, and the buoy's hand the final check (2026-12-04).** On a
   sea chart, a recommended track or a range now places the keep-right lane, as a
   Fairway or a Dredged Area does. Each recommended track lays a corridor about its
   line. The corridor reaches as far either side as the water runs (the nearer side's
   width on both sides, 150 m at most), and stops at the edge of a Fairway or Dredged Area
   beside it: there the polygon is the channel. It stops short of any lateral or safe-water
   buoy abeam of it, by the buoy's watch circle. The lane rides three quarters of the way
   across, right of the line. The banner says "right of the recommended track", or
   "right of the range line" where the track lies on a range. A range line with no track
   on it lays nothing - not even one the chart calls a leading line (its category, CATNAV,
   is kept in the chart read). The chart is read in a box and a range line is cut at cell
   edges, so a box holding a range's far piece without its track laid corridors toward the
   range's lights; read whole, every leading line on NOAA's charts has a track on it. A
   river's sailing line and the water inside a Fairway lay no corridor.
   Channel first brings her into Fairways and Dredged Areas (and, since the routing
   measures below, onto a recommended track and into a two-way route). So on each chart
   read the chart's lanes come first, then the buoyed channel, the natural channel and
   the single-mark pass. The buoy's hand is the final check: a lateral buoy's side is a
   hard veto, and a safe-water buoy on a recommended track or in the chart's water is kept
   close to port. A buoy with land between her and it marks other water and is not asked,
   nor is one beside her start or her end. Where the chart's lane would
   leave a buoy in its water on the wrong hand,
   the lane is laid again giving way to that buoy for 300 m either side of it along her
   path. There the marks bring her past it on its proper hand, and the Intent card says
   where the lane gave way. The second laying is flown only where no mark either laying
   passes is the worse for it. Otherwise the first is flown: the banner counts the buoy
   among the marks not left on the proper hand, the plan is PARTIAL, and the card names
   the buoy (`tests/chart_order.js`).

   **The chart's routing measures (2026-12-04).** A harbor approach is charted with more
   than Fairways: two-way routes, deep-water routes, traffic separation schemes and
   precautionary areas. Each is now read, by the rule Andy chose for it:
   - A **two-way route**, or a deep-water route used both ways, is ridden like a fairway:
     three quarters of the way across for the way she is going, and only where she runs
     along the line the chart gives it (its ORIENT, within 30 degrees). Channel first brings
     her into one beside her, as it does a Fairway. One wider than 800 m has no middle to
     ride (Boston's whale-avoidance routes are 2.6-3.7 km wide): there she keeps to its
     starboard half, anywhere an eighth of its width clear of its middle and of its
     starboard edge, and is moved only when she is outside that band.
   - A **traffic separation scheme's lane** is used with its flow, on its starboard edge,
     an eighth of its width in from it. A passage never runs in a lane against its flow,
     never runs along the separation zone, and crosses a lane or the zone square to the
     flow: a leg in a lane runs within 45 degrees of its flow or within 25 degrees of
     square across it, and a leg in the zone only square across. A recommended traffic
     lane, and a deep-water route the chart marks one-way, are held the same way. Only
     the planner of a passage holds this rule (a Go-To, an RTH, a transit, the leg into a
     survey); the clearance guard, Punch Out and a maneuver never see it. A leg under
     30 m is not judged.
   - A lane whose **direction the chart copy does not carry** is kept out of, not guessed,
     and the plan says so - unless her route starts or ends in it. A chart tile read before
     this change carries no direction on any route; the console reads it again behind the
     copy it serves.
   - Channel first also brings her **onto a recommended track**, into its corridor, and
     never into a one-way lane.
   - A **precautionary area** her route enters is named on the Intent card and the banner.
     The route is not changed for it.
   - A route charted **around a Fairway, a dredged channel or a recommended track** leaves
     that water to the channel: she is brought into the channel as before, and the route's
     lane is not ridden there.
   - A Go-To or transit leg **refused for a traffic lane names the lane**, not "a nogo zone".

   The banner names what placed the lane: "right of center in the two-way route", "in the
   starboard half of the two-way route", the same of a deep-water route, and "on the
   starboard edge of the traffic lane, with its flow". The Intent card says each stretch
   in a lane with its flow, each lane crossed, and any lane kept out of
   (`tests/routing_measures.js`).

   **Deep water first (2026-10-12).** The chart is an excellent source of data but can be
   wrong, so a passage (a Go-To, an RTH, a transit, the leg into a survey) is planned
   first keeping **2 m of water over her depth floor and 50 m off charted rocks and shoal
   soundings**. A charted depth band counts as that shallow only when it is no wider than
   **10 m** (2026-10-13): a coastal chart's 0-18.2 m band runs from the shoreline to the
   10-fathom line, its 0 is the shore, and read by it a Go-To off Biddeford Pool went
   970 m round water whose soundings beside the line were 15.5 m and deeper; inside such a band the shoal
   soundings and rocks still get their 50 m. Today's floor and buffer are used only on stretches with no deeper way
   (none within half again the distance, or 1 km more), and where a deeper way would put
   a buoy on its wrong hand: a buoy outranks the chart's margin. Each such stretch is
   said on the banner ("deep water first: 1.34 km with the margin not kept (1 with no deeper
   way, 1 for a buoy)") and listed with its position on the Intent card, as a
   warning where it lies between her start and her end - and **marked on the chart**
   (2026-10-13): a wide orange band over the route (it reads yellow-orange over pale water),
   labeled **MARGIN NOT KEPT** with its length and why, drawn while she has it ahead of her.
   The margin not kept is the 2 m over the floor and the 50 m off rocks and shoal soundings;
   the floor and the buffer still are, and most of the stretch may be well deeper. (Until
   2026-10-14 it said "at her floor", which read as water at her floor's depth.) Where she starts or ends in
   shallower water she leaves it the short way; the hold point is unchanged, and the
   clearance guard never sees the margin. On the Go-To past Thacher Island the route now
   passes between Oak Rock Buoy 2 and Thacher Island Buoy 1 clear of the 5.4-9.1 m patch,
   and over that whole 61 km Go-To the water within the margin fell from 2,981 m in six
   stretches to 1,340 m in two, for a route 1.0 % longer. Maneuvers (the way round a
   contact, back onto a line or onto station) and a survey's own lines are laid as before
   (`tests/deep_first.js`).

   **Open water first (2026-10-14).** Planned close in, a passage threads islands, ledges
   and shoals by the shortest clear way - technically good, but the chart may carry a
   positional error or miss a rock. So a passage leg of **3 km or more** (a Go-To, an RTH,
   Continue, the leg out to a survey and into each later one, a drawn transit's legs, every
   section of a long passage) is searched over the whole water between its ends, each meter
   costing more the nearer it runs to a charted danger out to a **1 km berth** (500 m, then
   250 m, where the widest is past the cap), and pulled into long straight legs that never
   come nearer a danger than the search ran. It is taken where it cuts the route's exposure
   by 10% or more at no more than twice its length - safety before efficiency - and
   otherwise the close-in route stands exactly. **The buoys help**: a buoyed or charted
   channel, the water round a red or green mark and along the reach between two marks of
   one channel, and the water round a safe-water buoy are safer water, so a marked channel
   is taken over an unmarked gap; an isolated-danger buoy is kept clear; and a buoy's own
   nearness never pushes the route off the channel it marks. And a **buoy outranks open
   water**: where the wider way would leave a mark on its wrong hand that the close-in route
   keeps, the close-in way is kept past that mark (open water either side), or the close-in
   leg is planned. The search uses only water the
   chart was read over, and the page reads the chart over that wider water before it plans
   ("reading the chart over the open water round the way there"). The banner and the Intent
   card say the berth and what it added or saved ("open water first: a 1.00 km berth off
   charted dangers where the water allows, 3.70 km shorter than the close-in route");
   **Open water** under Route rules (First / Off) turns it off. **Ends first (2026-10-14):** the
   search's grid grows with the leg - 152 m cells on his 120 km Go-To from a Portland wharf, where
   every cell within 900 m of her was blocked and the search could not start ("no open-water
   path", the threading route shipped, whatever chart was read). A harbor end is now searched on a
   fine grid of its own (27 m), every exit into open water offered to the leg's search with what
   reaching it cost, so the way out is the one that does the whole leg best; and the spine never
   cuts a corner nearer a hazard than the path it straightens. That Go-To, replayed on his charts:
   132.2 km against 128.6, 4.8 km of it within 250 m of a charted danger against 22.7 km (10.4 km
   within 500 m against 55.3), 16 turns against 29. Open water's own route keeps 56.6 m or more off
   every danger; the keep-right lane through Hussey Sound's buoyed channel then passes a shoal at its
   edge 22 m off. The banner says how far each harbor end was planned in detail. Plan passage's coarse route
   and the fuel monitor's way home keep the same berth. His Go-To from Castine to the Fox
   Islands Thorofare now runs down the open bay west of North Haven, as his drawing did:
   38.5 km against 42.5, 2.6 km of it within 250 m of a charted danger against 19.3 km, no
   turn against 41 (replayed with ends first, 2026-10-14). Across 13 Go-Tos in his four areas
   (Penobscot, Casco, the Piscataqua, Cape Ann - his own two and eleven more across the same
   waters) it was taken on 12 (Shoals to Rye kept: no safer way), and the routes ran 8.3 km
   within 250 m of a charted danger instead of 71.3 km (0.9 km within 100 m instead of 13.7),
   with 28 turns instead of 113 and no buoy on its wrong hand instead of one, for 5.1% more
   distance in all - from 10% shorter (Castine) to 30% longer (Gloucester
   to Rockport, outside Thacher Island). `tests/open_water.js`; the Go-Tos in his own waters:
   `node tools/open_water_missions.js --charts <his chart cache>`.

   > **History.** This replaced two earlier designs that both rode the *wrong side of
   > the buoys* on the water: a color buoy lane that inferred direction from IALA
   > numbering, and a geometric keep-right that measured its offset by probing for the
   > channel edges. Measuring from a **paired-buoy centerline** instead is what made it
   > hold. Retired with them, and not currently implemented: standing on past a channel
   > mouth by the channel's own width, and steering through the outermost buoy gate.
   > On 2026-10-03 his Go-To up the Piscataqua kept right only where there were buoy
   > pairs; the chart's channel and the single marks came first and fourth in the
   > order above on 2026-10-04.

2. **Behaviors (no survey plan needed).** Beyond a survey/search plan, the command
   bar drives one-off autonomy behaviors, all available once **Armed**:
   - **Go-To** — the card's **Go-To** tab (click a point or type it, then **Go**; it
     shows the bearing, range and time first), or right-click the chart; the boat
     drives there (around obstacles) and holds - or, with **End of plan** RTH (the default),
     returns home from it, after the plan's **End wait** if one is set (below). A Go-To from the chart menu fills the tab's
     latitude and longitude with its point (2026-10-14), before it is commanded - so a refused
     one leaves the point there for **Go**.
   - **Transit** — the card's **Transit** tab, draw a single- or multi-segment line, then **Follow**; the
     boat drives the line clear of obstacles and station-keeps at the end - or, with **End of
     plan** RTH, returns home from it.
   - **Hold** — station-keep at the present position.
   - **RTH** — Return-to-Home: drive to the home point (auto-set at launch, or **Set
     Home**) and station-keep.

3. **Arm** — comes up **SAFE**. `Arm` confirms an operator is on the RC with Sw A
   forward. Every actuating command is gated behind arming.
4. **Upload → Start** — push the plan to the boat, then start the run. An upload never
   changes what the boat is doing: under way on a plan it is refused (Hold or Stop first);
   station-keeping or paused, the plan is **staged** and the boat carries on until Start. With no
   position fix Upload refuses. A plan whose first waypoint is more than 50 km from her (the
   distance past which a Go-To becomes a passage) **goes out by a passage** on a diesel hull:
   Upload plans a passage to the plan's first waypoint and sends nothing, the banner says its
   length, its time and what it leaves for the survey once the way home is charged, Start asks
   once and sails it, and at the arrival the console uploads the plan and starts it. End of plan
   answers where that plan ends, and a return from past 50 km is a passage home as before. The
   console's own upload at the arrival asks no question: a survey cut for deeper water, or a
   plan with no chart model to route it on, is not sent, and it says so. A Stop, a Hold, another
   command or a disarm before the arrival's Start withdraws it. On a battery hull, which plans no
   passage, such a plan is refused in words before anything is read for it, as a plan left from
   another port is. An Upload from a survey is measured to that survey's first waypoint, so a
   tile far from HOME goes out the same way (`static/js/outbound.js`, `uploadByPassage`,
   `outboundStart`, `outboundArrive`, `tests/far_survey.js`, `tests/pause_resume.js` 1c2-1c10;
   operations manual 9.5.5). With the chart model not loaded it asks first (in the simulator
   too) and keeps an UNROUTED banner up. A plan goes whole or not at all: one whose routed path
   is longer than the console's waypoint limit is blocked before anything is sent, and the
   banner gives both numbers (the console used to keep the first 1000 waypoints and drop the
   rest). The transit is
   routed clear of obstacles at Upload, which never re-orders the plan (see *How the plan
   becomes the route the boat runs*, above); **completion** (the Path planning card's End of plan) sets what happens
   at the end — **RTH** (chain the ENC-routed Return-to-Home and station-keep at home;
   the default), **Complete** (stop), **Loiter** (station-keep at the last waypoint), or
   **Repeat** (loop the route). Watch waypoint progress, track, and battery.

   **The card says where the run leaves the boat.** With End of Plan = **RTH** the
   console chains a real ENC-routed Return-to-Home at the end of a **Go-To** or
   **Transit** exactly as it does at the end of a survey — so the vessel-status card's
   **Mission** block reads *End mode: **RTH*** for all three from the moment the run
   starts, and its status line calls the last moments *"END OF PLAN — returning home
   (RTH)"* instead of a loiter. It only says RTH when the return can actually happen:
   no home set, disarmed, E-STOP latched, a **Repeat** run that never ends, or a return
   that was routed and refused all read as what the boat will really do instead.

   **End wait** (2026-12-13; the field under End of plan, 0-240 minutes, blank or 0 = none, the
   default; `end_wait_min` in the plan). With End of plan RTH, at the end of a **Go-To**, a
   **Transit** or a passage's arrival she holds that many minutes before the return is chained; a
   finished survey or search goes home at once, and a passage's section end or fuel stop still waits
   for Continue passage. The supervising window records the wait in the plan on the console's clock
   (`end_wait`: boot, run, start, until), so a reload, a take-over, the guard's hold and resume and
   the re-approach keep its end; RTH sends her sooner, Loiter keeps her and ends it, any new command
   ends it. End mode, the status line, the Intent card and the arrival banner say *holding N min,
   then home at hh:mm:ss*. Fuel near her RTH point (the monitor's RTH rule) ends it early - a
   convenience; the low-fuel monitor is untouched. Ops manual 8.1, 8.7.4, 11.1, 11.5; tech manual
   5.1.2, 6.1.2 (`tests/end_wait.js`).

   That **Mission** block — type, waypoint progress, routed length, distance and time to
   the end, end mode, run time, and a plain-language status line — is the one readout
   every commanded run shares (survey, search, Go-To, RTH, transit). It used to be its
   own pop-out card, which put the boat on one card and its run on another; it is now a
   section of the **vessel-status** card that appears only while there is a run to
   describe.

   **Fuel, and the point she must turn for home (2026-10-11).** The block carries two
   more rows. **Fuel** (Battery on an electric hull) is the projected fuel for the rest of
   the mission and what she will have left at its end, or at home when the run ends in an
   RTH: each leg at the speed the plan flies it (survey, turn, transit), its time over the
   ground in the set now running, its burn at the speed through the water, by the hull's
   own burn law, the one the simulator burns by. **RTH point** is the level at which she
   must turn for home to arrive with the **RTH reserve** (20% of her tank until it is set on the
   Survey card): the fuel home from where she is,
   by water at the transit speed, plus that reserve. When the plan would bring her down to
   it, the row says how far ahead ("reached in 3.2 km"). When she reaches it the console
   **alerts** (banner, alerts card, history and the session log's `fuel_rth`) and **shifts
   the mission to RTH**: once per crossing, from the supervising window, and an RTH you
   then change stands. Reached while she cannot be sent (disarmed, E-STOP, the guard's
   in-extremis escape) it is said, and she is sent the frame she can be. The reserve is a
   fraction of the TANK, not of what is aboard, as the Fuel planner and the Transit
   Calculator take it. The DriX's burn is MEASURED (the Fuel planner's laws); BEN's and the
   Z-Boat's are ESTIMATES until there are measurements. A battery's empty, for a mission,
   is its factory low-voltage alarm (the Z-Boat's 23 V, at which the maker says to bring
   her back to shore), not its gauge's 0%, and the Z-Boat's drain is fitted to the maker's
   guide: 90 minutes from full to that alarm at survey speed.

   The water distance home is a field built once per home and chart model in a **Web
   Worker** (`static/js/home_field.js`): the RTH planner is far too slow to ask from every
   point of a mission, and the clearance guard shares the page's thread. It runs a little
   short of the planner's route, which keeps right in channels; the reserve covers that.
   Each point reads the field at its **own** cell. Only a point on a blocked cell (alongside,
   inside the buffer) steps to the nearest open cell, never to one across land that is nearer
   home (2026-11-06). That lookup used to scan every cell within 300 m. Asked at every step of
   an 814-waypoint survey, it froze the page for 2.3 s every 12 s.
   Until it is built, or where it cannot reach her, the rows say **straight line**. In the
   simulator, the chart menu's **Set fuel to the RTH point** puts the tank just below it,
   to rehearse the alert and the shift home (`/api/cmd/energy {level}`, sim only). **While she is
   armed and running it asks first** (2026-10-16): it sat directly under *Clear test contacts*, and
   a click meant for that row during an AIS rehearsal set the fuel and sent her home mid-survey. It
   is set apart by a separator now, and the history names it (it was logged "Unlimited energy off").

   **Under the energy override nothing is monitored (2026-11-10).** Clicking the BATT/FUEL pill
   reports the tank as full and, in the simulator, stops the drain (`/api/cmd/energy {unlimited}`:
   a JSON true or false, anything else a 400). It is the **console's** setting, not the boat's:
   `Engine.connect` tells every new link, so it holds through Reset, Spawn here, a vessel or port
   switch and a reconnect, and the note each of them leaves says it is still on. While it is on
   the monitor is **off**: `fuel.js` `rthDecision` answers `override` (never a send, the latch
   dropped) and `energyLevel`
   reads no level, so there is no RTH point, no LOW FUEL and no automatic RTH; the two rows read
   NOT MONITORED and what the plan takes; the rehearsal row is grayed; a low-fuel RTH still being
   routed is withdrawn. The frame it goes off is judged as a first look, with her real level.
   Before this the forced-full gauge was read as her level. A battery hull is watched against the
   RTH point at any range, and past the reach of a full pack that point stands above full, so
   with the override on she was sent home 3.46 nm out, over the Go-To she was flying - three
   sessions in five days in the recordings, one of them 20 RTHs in 26 s. And a Reset dropped the
   simulator's hold while the console still showed the override on: the pack drained from 26.5 V
   to 21.31 V behind a gauge reading 100%. Since then only **one low-fuel RTH is in flight** at a
   time (`fuelFlight`, at most `FUEL_FLIGHT_MS`), the alert's sentence reckons what she arrives
   with instead of asserting the reserve, and the pill's click waits for the console's answer.
   The review of that change closed two more ways the monitor's latch outlived what it answered:
   a **view-only window** no longer counts a crossing as answered (taking over with her still
   below the point, it sends her home), and **a new link is a new watch** (`boot_id`: a page not
   reloaded through a Spawn, a switch or a reconnect watches the new boat afresh). And what reads
   the level was made to agree: under the override **Continue passage** judges the next leg from a
   full tank (as Plan passage does), a survey broken off for low fuel is not held for the refuel
   and no **REFUELED** is said off no reading (nor at all until a level is read: its mark is also
   capped at full, so one broken off at a full pack can be continued), the RTH row's tip says the
   RTH will be **refused** where home is past 50 km, and the note when it goes off says the monitor
   is no longer held off - not that it is watching, which it may have nothing to do. The last of
   the review: a crossing **said** where she could not be sent (disarmed at the dock, a window that
   does not supervise) re-arms as one acted on does, so her next alert - out of range, the 20%
   reserve alert, the monitor's whole answer there - is not swallowed; a low-fuel RTH **refused
   because she was disarmed** (or put in E-STOP) while it was routed, or **never sent** because the
   window lost the post meanwhile, is sent the frame she can be (one refused for another reason,
   no link say, is not re-routed every few seconds); and each frame is judged at **its own fix**,
   not where the previous boat was - though a window with no position of its own yet (its first
   frame) still decides nothing: doRTH would have sent her home in a straight line no chart saw.
   A refusal is judged on the console's own answer, not the window's frame-old copy. An RTH
   withdrawn because **E-STOP** was pressed in this window while it was routed is sent the frame
   she can be, like one refused in E-STOP; withdrawn by a **Stop, Pause or Hold** it stands, as any
   command you give after it does. **Open, for Andy to decide:** a window that takes the post and
   never saw her go home sends her home, even over a command you gave her after the first RTH -
   by TAKE OVER, or with no click at all when the supervising window is closed, reloaded or quiet
   for 10 s. The latch is each page's own, and the console does not yet record which crossing
   was answered. She arrives with the reserve either way; before, a dead supervising tab meant
   nobody sent her.
   `tests/fuel_rth.js` 6e, 8k-8u, 9f2, 9h-9j, 10g-10h; `tests/run_link_control.py` 21-21f;
   `tests/energy_chartinfo.py` 14-15; `tests/command_result.js` 54b-54d, 54g; `tests/survey_break.js` 3b;
   `tests/passage_sail.js` 8b2.

   **Home along the passage, not the straight line (2026-10-12).** The field covers only the chart
   box round her, so on a passage, with home tens or hundreds of km off, the monitor measured the
   straight line home: her RTH point too low wherever a headland stands between, and a full tank
   said to reach a home it does not. Now, past the field, when a passage on the plan has home at
   one end and she is near it, her way home is measured **along the passage**, back to it and its
   sections home: the way her RTH goes home along it (the same answer, `passageHome`, as the RTH
   button). Its fuel is summed stretch by stretch, each in the set along its own direction
   (`fuel.js pathEnergy`). The rows, the pill and the alert say "along the passage". The straight
   line is left only where nothing better is known (no passage, she far off it, a ROC's home, home
   at neither end), and it says why. The 50 km test is the straight line still: past it the RTH
   is planned as a passage home, or refused where none can be (2026-11-13). Live (scratch console, DriX): from the end of section 1
   of a passage offshore of New Castle, "home 19.99 km along the passage" against a 19.25 km
   straight line (the harbor approach's turning points). `tests/fuel_rth.js` 10-10e.

   **The coarse home field: by water past the chart box, passage or none (2026-10-12).** With no
   passage leading home, the distance past the field was still the straight line - an RTH point too
   late wherever land stands between. Now, while she is within the 50 km the monitor sends her home
   in (or past it where a passage home can be planned, since 2026-11-13) and the field round home
   does not reach her, the console reads the chart along the way between
   home and her (the corridor read, with each tile's planning grid; tiles already read answer at
   once) and searches outward from home over those grids in the coarse worker, at the coarse
   planner's own costs (~100 m cells, a blocked cell crossed only in home's own 4 km circle, unread
   water never entered, no corner cut, knight's moves so open water is within ~3% of straight). Her
   distance home is then read off it: **"by water (coarse grid)"**. The order is the field round
   home, the coarse grid, the passage, the straight line; the straight line says when the coarse
   grid is being read or why its build failed. It is built in the background, again at once when
   home or her floor moves, and a failed build keeps the field it had and is tried again after a
   minute. A way home of more than 60 chart tiles is not measured this way. The ask carries that
   limit, the console answers with the count and reads nothing, and the straight line says so
   (2026-11-15: it used to start the read and cancel it, which stopped the passage home's own read
   of the same tiles; see the passage home above). Live (scratch console, DriX): off Plum Island with home in Gloucester Harbor, the far side
   of Cape Ann, "home 34.67 km by water (coarse grid)" against a 24.51 km straight line - round the
   Cape, the Annisquam cut shut at her 3.15 m floor; 4 tiles, the search 0.1-0.2 s.
   `static/js/coarse.js` coarseHomeField / coarseHomeDistM, `tests/fuel_rth.js` 10f, 11-11h.
   **After a port switch (2026-12-11).** The field is built from the position in the frame that
   brought the switch. It was built from the position the page last held, so on the first frame
   after a switch it read the chart from the new home to the old port: 41 tiles, 257 s of the
   console's one tile builder, ahead of her own reads, for a field that did not reach her
   (`tests/fuel_rth.js` 11d2).

   **Home out of range: an alert at the reserve, nothing commanded (2026-10-11, diesel hulls only).** On a
   diesel hull the automatic RTH applies only while home is **in range**: within the 50 km the console
   will route a return in one box, or past it where a passage home can be planned (2026-11-13), and
   near enough that a full tank gets her there with the RTH reserve. Otherwise (a passage being
   sailed, work from a visiting harbor with home the far end of one, a ROC's home, or no home set)
   the second row is labeled **Low fuel** and watches the reserve itself: when she comes down to
   it the console alerts once (banner, alerts card, history, `fuel_rth` with `watch: "alert"`) so you
   can find a port to refuel, and commands nothing; she carries on with what she was doing. The rule
   is decided from where she is, for the monitor and for every step of the card's projection alike. A
   boat alerted out of range that then comes into range already below its RTH point is not sent home
   on top of the port you chose; once refueled, the RTH point applies again. Before this the RTH point
   applied at any range: with home at the far end of a passage it sits near or above a full tank, so
   the console read LOW FUEL at or soon after the start and sent an RTH that it then refused past
   50 km. The chart menu's rehearsal row reads **Set fuel to the low-fuel alert** while home is out
   of range. **A battery-powered hull is not for long-range work** (Andy's call) and keeps the RTH
   point at any range: with home out of its reach the console reads LOW FUEL and sends her home, and
   an RTH past 50 km is refused with "Set Home where she is".

   **A survey broken off for a return home, and Continue (2026-10-11).** When an RTH takes her
   off a survey under way (the fuel RTH above, or your own RTH press) the console records where
   she broke off: the survey, the line, how far along it and which way she was running it, the
   rest of the survey she still had to fly, and the fuel aboard. A paused survey's point is the
   one taken at the press of Pause, not where she has drifted since. The record is banked only
   once she has taken the RTH, and kept with the plan (`mission.breaks`, saved and loaded with
   it), so a page reloaded or a console restarted while she is refueled still has it. Each
   survey keeps its newest; the plan keeps three. The end-of-plan RTH records nothing (nothing
   was left to fly), and neither does an RTH from a hold. **Continue** then appears beside
   **Start**. It routes her from wherever she is to her line **100 m back** from where she broke
   off, on the side she came from and never past the line's start, so the new coverage overlaps
   the old; then she flies the rest of the survey and End of plan. The point and the rest come
   from the record, not the plan, so an edit made meanwhile does not change what she completes.
   A fuel break-off waits until she is **refueled** (her level 2% of the tank above what it was
   when she broke off, or full again if she broke off full and has used some since): until then
   the button is grayed and its tip says what she has aboard; once she is, a **REFUELED**
   banner says the survey can be continued and the button flashes. A vessel that reports no
   level, or the energy override, leaves that to you: the button's tip says why, and no
   REFUELED is said (nothing was read). Continue asks first, routes the way in
   round the keep-outs, uploads, starts a fresh run and then spends the record. If the way in
   cannot be routed, the point is one the keep-out model would hold her off, the upload or the
   Start does not take, or she was commanded meanwhile, nothing more is sent and the record is
   kept. It is live while she is stopped or holding (at home, after the RTH), not while she is
   under way. With more than one survey broken off, a selector beside it picks which; the **×**
   drops the selected record. This is not the survey table's **Continue S*n* ▶**, which releases
   a held survey. Session log: `survey_break`, `survey_continue`, `survey_break_drop`.
5. **Pause / Stop / E-STOP** — Pause holds the next waypoint; Stop aborts the
   plan; the command E-STOP latches motors to zero and disarms. Link-loss also
   halts commanding automatically and surfaces the boat's own failsafe.

   **Another website cannot command the console.** Every POST must be labeled
   `Content-Type: application/json`, or it is refused `415` in words and logged: a web page
   on any site can make a browser send a form or a `text/plain` body without asking, but it
   must ask before sending JSON, and the console never says yes. The console's own pages
   label every POST JSON. **A stop is never refused:** Stop, Pause and an E-STOP *latch* are
   honored whatever they are labeled (a `curl` without `-H` labels its body a form), and an
   E-STOP body that cannot be read or does not say *off* **latches** — only `"on": false`
   (or `0`) releases, and a release must be JSON. It used to read a garbled E-STOP as a
   release. **And the body must be a JSON object** (the review of 2026-11-29): a list, a
   number or `null` is refused `400` - "the request must be a JSON object" - with nothing done,
   where most routes answered `500` naming a Python exception (every one that read a field, the
   commands among them: thirteen of the sixteen the review probed); a stop still takes whatever it
   carries. A vessel or port id, a port name, a ROC offset or an AIS radius of the wrong type is
   refused in words too, a body nested too deep to read is no body, and a negative
   `Content-Length` is read as none. **A body holding NaN, an infinity (`1e999` is one) or an
   integer too long for a float is refused `400` (2026-12-11)**, naming where it sits - "the
   request's waypoints[0].lat is NaN ... - nothing was done". A browser never sends one; a
   script can. A route reads only its own fields, so an Arm with a NaN beside its `on` armed, a
   NaN in a passage point's time was saved into a plan the page could not then read, and an
   integer that long was a `500`. A stop still takes such a body (an E-STOP release that
   carries one latches). (`tests/post_json.py` 16, `tests/mission_store.py` 22-22b.)

   **An E-STOP the vessel does not take still latches the console** — disarmed, idle, the
   flag set — and the note says the vessel did not take it (use the RC transmitter); a
   release the vessel does not take leaves it latched, and says so. The console used to set
   the flag before telling the vessel, so a refused latch left it armed with its run under
   way, and a refused release cleared the flag on a boat nobody had released.

   **None of them leaves a boat station-keeping behind your back.** Stop, E-STOP and a
   disarm end the hold along with the run, and the console's routed way back onto station
   (the re-approach) is accepted only while a run is under way — so nothing can restart a
   boat you have stopped. A station-keeping boat that is paused and resumed goes back to
   keeping station under the run it was on: an in-extremis escape stays an escape, and never
   becomes a run the end-of-plan Return-to-Home chains from. And Start on a plan that has
   already run to its end runs it again from the first waypoint, rather than setting off on
   whatever heading the boat had.

   **A console that has stopped is never shown as a live one.** Every telemetry frame runs the
   clearance guard, the speed governor and the end-of-plan chain, and the console's telemetry loop
   produces the frames - and a failure in either used to be invisible: the page caught and dropped
   every error, and a dead loop left the link dot green over readouts that no longer moved. Now no
   frame for 2 s while the console is streaming reads **TELEMETRY STALE** (the dot red, the pill
   `stale`); a page that fails to process three frames says **CONSOLE FAULT**, naming the error and
   logging it once; and the console's loop survives its own faults and reports them on the state
   (`loop_fault`: the latest error, a count and when it began) as **CONSOLE FAULT** too. A fault
   comes down only after 2 s without a failure, so one that fails on every other frame is a fault,
   not a flicker. A pass of the loop that does not end raises nothing, so it is recorded while it
   is still in flight: after 2 s the console writes a `loop_stall` record and says on its window
   where the loop's thread stands (the call it is in, and the calls that led there), and
   `loop_stall_end` when the pass ends.

   **A page and a console of different versions say so.** The page and its modules are read from
   disk on every request, but the console's own program only when it starts - so a refresh after an
   update, while the console ran, paired a new page with the old program, and controls quietly did
   nothing. The console now reports the version it started from and the version on disk, and serves
   the page with the version it was read at. A top-bar pill says **RESTART CONSOLE** when the program
   on disk has changed since the console started (or the console is too old to report a version), and
   **RELOAD PAGE** when the console was restarted with a version this page was not loaded from. A
   checkout that only rewrites line endings is not a new version. The console looks at its files on
   a thread of its own and never while it builds a frame, so a drive that is slow to answer delays
   no frame and no command. While the files cannot be read (the drive gone, or refusing), it keeps
   the last version it read, shows no RESTART CONSOLE for that, and says so on its window and in the
   record (`build_unread`, then `build_read`).

   **Pause is a toggle, and it flashes until it is answered.** A held run is a boat
   sitting in the tide with the prop stopped and a hole growing in its coverage, so the
   one control that ends it says so: while paused the button reads **RESUME** and blinks
   (a steady amber under `prefers-reduced-motion` — the state is a safety readout, not
   decoration). Pressing it again resumes; so does Start, which has always been enabled
   while paused, and both go through the same path so the behavior cannot depend on which
   button you reach for.

   **Resuming closes the hole.** A pause is not a freeze: the boat is set by wind and
   stream while it waits, and picking the plan up from wherever it drifted to would butt
   two runs of coverage together at an angle with a gap between them. So if the pause
   happened on a coverage line, the resume rejoins that line **twelve boat lengths behind
   the point the button was pressed** — 92.5 m on the 7.7 m ASV, 22.8 m on the 1.9 m launch,
   because what a hull needs to settle and to lay down overlap scales with the hull — and
   runs forward through it, so the new coverage overlaps the old before it reaches the gap.
   That is the lead-in's argument answered at a different moment.

   The mark is taken at the **press**, never re-derived (re-reading the position on resume
   would return the drift). The direction to back up in is read off the route, not assumed,
   because backing the wrong way would drive the boat into water never surveyed. Backing
   past the start of the run is clamped to the run. The plan's remainder is **amended**
   rather than re-uploaded — an upload resets the waypoint index and would re-run the survey
   from its first line — and the amendment is made while still paused, before the run is
   released, so the boat never makes way under the old plan. A way back that is not clear
   gives up the *backtrack*, not the resume, and says so.

   **And the run continues at low speed until you release it** — **RELEASE LOW** on the
   guard bar, which stays up for as long as the latch holds (2026-09-28), or any of the three
   role selectors, including selecting `low` yourself. The governor stands down
   meanwhile, so it cannot re-assert the role's speed in the act of carrying the instruction
   out; the Intent card and the clearance chip both say the hold is on. A pause off a
   coverage line — mid-turn, on the approach, between regions — gets the low speed but no
   backtrack, because there is no line to back down.

   **Resume from here** (2026-09-26) picks the survey up at a point *you* choose. While the run
   is paused — and only then — the chart's right-click menu carries **Resume from here**:
   right-click a committed survey line and the click is snapped to the nearest point ON that
   line (within the same 14 pixels *What is this line?* uses), the key beside the row naming
   the line and how far along it the point is. Choosing it routes the vessel to that point
   with the same planner Go-To flies, at the guard's standoff, and then runs the line **in the
   direction the plan runs it**, then the rest of the plan from there — a line still ahead
   skips what lay between, a line already flown is run again from the point. The direction is
   read off the route aboard, never assumed, so a line the route does not run is refused in
   words (a resumed remainder holds only the lines still to fly). The remainder is **amended**
   while still paused, exactly as the pause resume does. **The speed is the governor's, not a
   LOW hold:** the transit to the point is flown at the transit speed and the line at the survey
   speed, as after Upload and Start — the pause resume holds LOW because it backs a drifted
   boat a few meters down her own line, whereas this is a chosen re-entry whose way in can be
   long (on the live check the LOW it first shipped with crawled at 0.85 kn over the ground
   against a 0.76 kn set, seven minutes for 200 m). Select LOW yourself if you want the survey
   slow; a LOW hold you had already set stands. A way in the router cannot find, or a point the
   keep-out model would hold the vessel off, refuses before anything is sent; a boat paused
   **on a hold with nothing banked** (she was holding at a Go-To point) is refused in words,
   because a held plan cannot be amended — a survey the guard holds goes a different way, next;
   and a run that stopped being paused during the routing — an escape, a Resume in another
   tab — sends nothing, because the plan it would amend is no longer the one she is on.

   **Resume from here while the guard holds the survey** (2026-09-27). When the guard has
   stopped a survey it can hand back — for a contact or a charted feature — the row is live
   too, whether or not you pressed Pause: the remainder is **re-uploaded** from the point you
   choose (the plan aboard is the hold point, so there is nothing to amend), the way in is routed
   round the charted keep-outs **and the AIS contacts**, at the standoff, and the governor has the
   throttle. A pause on that hold no longer spends the banked survey. A point on the **near side**
   of the contact she is holding for is refused in words — the line from there runs into her
   and she would only be stopped again — the console routes round her itself; see the AIS layer
   above for what it does then. **A frame that starts a motion cannot
   also end it** (2026-09-27): the state the console pushes on the Start of a staged plan describes
   the plan just applied (index zero, not holding), and the end-of-plan chain never fires on the
   frame that moved the run counter — on Andy's console the held resume's Start was answered
   seven milliseconds later by a chained Return-to-Home read off the old hold's 1/1.

   **Route round a contact** (2026-09-27). Right-click the contact herself — running, paused or
   held — and choose *Route round <name>*; on the held bar, *ROUTE ROUND HER NOW*. See the
   AIS layer above; the simulator's *Place a test contact here* is how to rehearse it. The way
   in to any resume's rejoin point is a fly-through target now, not a berth (2026-09-27).

   **Every speed the console commands is checked against the speed the vessel reports**
   (`commandSpeed` / `speedReconcile`): re-sent after a second of disagreement, with a banner
   after three tries. A resume whose LOW is refused does not start - it says so and, off a
   guard hold, puts the boat back on station.

   **The clearance guard has the same resume.** If the guard STOPS a survey rather than the
   operator, the guard's own bar keeps the unflown remainder and offers **RESUME SURVEY AT
   LOW SPEED**, which goes back down the line exactly as this one does - see the clearance
   guard's ladder above. Pause is the operator's hole; that one is the console's.

   **And after an AIS contact, the console resumes it itself** (2026-09-25). A survey stopped
   or steered clear for a contact comes back on its own once the contact is clear of the line,
   100 m back down it over water already run — see the AIS layer above. The operator's
   RESUME on the bar still works the whole time, and either spends the held remainder.
   Two things every resume needed and now has: **a remainder of a line is that line** — the
   leg from the rejoin point to the line's end used to match no line, so the rest of the
   coverage was flown and timed as a turn — and **the swing onto a line is a turn**: while
   the vessel is steering for a line's end and the hull is not yet on it (the reversal at a
   rejoin point, a hop arriving at an angle), the governor flies the turn speed, not the
   transit speed.

**Session recording (for a future playback mode).** Every run is recorded
automatically to `logs/asv_<timestamp>.jsonl` — one JSON event per line: every
command / setting / action the console receives (arm, upload, start/pause/stop,
E-STOP, Go-To/Hold/RTH/Transit, Set-Home, approach + buffer + completion changes,
connect/disconnect, mission edits, comms & water-level settings) with its input
and outcome code, interleaved with a telemetry trace of the same state the browser
sees (a full snapshot on every transition, plus a ~1 Hz position/heading/speed/
battery sample in between). It works identically in sim and against a real VCU.
Passwords are redacted; the file is append-only and line-buffered, so a crash or
kill still leaves a complete record up to the last line its writer thread wrote (it runs
milliseconds behind the console; a kill loses what was still waiting in its queue, a clean
stop writes it). It's on by default (both sim and live);
`--no-log` disables it, and `logs/console.log` with it. `logs/` is gitignored.

**A recording that cannot be written is not over (2026-12-12).** A passage of 14 hours was recorded
for 7: the PC slept with the session log open on a removable drive, the first write after the wake was
refused, and the recorder switched itself off for the rest of the session - one line on the console's
own window, nothing on the page, and a file that ended without a close. The drive was back before that
write was tried. Now a refused write opens a **gap**, and the recording goes on:

- **The file is opened again by the recorder itself** - at once, then after 1, 2, 5 and 10 s, then
  every 30 s - on a thread of its own, never on the loop that flies the boat.
- **Everything that happens meanwhile is held in memory and written when the file is back**, each
  record with the time it was made, so a gap of seconds or minutes loses nothing. The hold is
  bounded: about 8 MB of records (an hour and a half of a passage), past which the 1 Hz and 10 s
  streams are lost and counted while commands, the page's records and each run's start and end are
  still held, for 2 MB more.
- **One `log_gap` record marks the gap**, after the records written late: from, to, why, how many
  were held and how many lost, of which kinds and between which times, how many tries it took, and
  the time of the last record written before it. Playback shows it as a RECORDING GAP row where the
  gap began.
- **The page says NOT RECORDING in red** - a pill at the end of the top bar's upper row (hover it
  for why, since when, and how many records are held and lost) and a bar in the ALERTS card, which
  the controls window shows too - and RECORDS LOST once the hold has filled, the bar saying whether
  commands and events are still held or have been lost with them. When the file is back
  both come down and a note says how long the gap was and what it cost. The frame carries the
  recorder's account as `log_state` (`on`, `wanted`, `fault`, `gaps`, `lost`, `last_gap`, `prev`),
  with no path in it. A console started with `--no-log` shows a dim REC OFF pill.
- **A session log that cannot be opened when the console starts is the same gap**: the console
  starts, says NOT RECORDING YET on its own window, and the recording begins with the start of the
  session when the file opens.
- **Closing the console in a gap gives the file a last try**: what was held - the session's own end
  among it - is written if the file opens by then, and that session counts as ended with a close.
  If it does not open, the console says on its own window how many records were never written, and
  the next start says that recording was cut short.
- **A recording cut short is said at the next start**: when the recording before this one - this
  console's own, by its port - ended without a close, the console says so in one line on its own
  window, and the page shows an amber LAST RECORDING CUT SHORT pill naming the file, its last
  record's time and the run under way, until it is clicked. A start that never served (its port in
  use, no password) is not the recording before this one, nor is the recording of a console still
  running on the same port number at another address of the PC; and a console started while its
  logs folder cannot be reached says it when the folder is back.
- **Closing the console's window ends the session, as Ctrl-C does**: the launcher says to stop the
  console that way, and on Windows a closed window used to end the process where it stood, with
  no `session_end` - every ordinary stop would have raised the notice above. Windows now calls a
  routine of the console's, which runs the same shutdown and waits for it; the session's end says
  `window closed` (or `logoff`, `system shutdown`). Nothing is recorded after a session's end. A
  console ended from the Task Manager, or by a loss of power, is still cut short.

Keep the console's folder (or `--state-dir`) on a fixed drive: a memory card or a USB drive can drop
out when the PC sleeps (`tests/log_survives.py`, `tests/rec_pill.js`, `tests/playback_cards.js` 9b-9d).

**A write that returned is not yet a record in the file (2026-12-28).** In four hour-parts of two
passages the 10 to 24 s of records made before a refused write were in no file, and each gap's record
said `lost: 0`. Windows answers a write once the line is in its cache; a removable drive that drops out
loses what the cache had not yet put on it, and says so only by refusing the next write. Now the file is
read back when it opens again:

- **What the file did not keep is written again.** The recorder remembers the lines it has written:
  whole for the newest 2 MB of them (many minutes of a passage, against a loss of seconds), then by a
  fingerprint, 8,192 lines in all. When the file opens it is read from its end, the last line it really
  holds is found, and every line after it is written again, in the order made and ahead of the held
  ones. A part closed at its hour is read the same way while one of its lines is still kept whole, and
  what it lacks goes into the open part.
- **`log_gap` never says `lost: 0` over a hole.** A line the recorder no longer has whole cannot be
  written again: it is counted in `lost` and `lost_kinds`, and apart as `gone`, with `gone_from` and
  `gone_to`. The record also gives `again` (the lines written again, made from `again_from` to
  `again_to`), `unread` (how many of those came out of a closed part that could not be read, so they
  may be in the recording twice) and `ended` (the session's own end is among the lines the gap's
  catching up put in the file).
- **A file whose end cannot be seen is not added to.** One that cannot be read back, or is shorter than
  its size says, fails the try: NOT RECORDING stands and the file is tried again. A last line cut off
  mid-record gets its end of line, and its record is written again whole. A closed part that cannot be
  read is given three tries, then its lines still kept whole are written again (`unread`); one that is
  not there has been moved by the operator, and nothing is said of it.
- **The page, the console's window and playback follow.** The NOT RECORDING bar says its hold has
  filled only of what the hold lost, and has a sentence of its own for records written before the gap
  that are missing from the file; the note at the end says how many were written again. Playback's
  RECORDING GAP row stands where the hole begins - at the first record gone, where that is before the
  gap - and in a recording made before this it finds such a hole from the gap's `last_t` and says how
  much is not in the file. Those recordings keep their holes: what a drive lost cannot be put back.
- **Not read back**: a session that ends with no refused write (`tests/log_survives.py` 25,
  `tests/log_writer.py` 9, `tests/rec_pill.js` 9, `tests/playback_cards.js` 9d2-9d6).

**The console never waits on its recording, and the recording is kept in parts (2026-12-21).** On 20 Dec
a 19-hour run grew its session log to 178 MB, and each time a watcher on the PC copied the open file the
console's loop stood still for the length of the copy: 4.9, 5.3 and 6.4 s, telemetry gaps of 5.2 to
8.3 s. Every caller of the recorder wrote its own line, the loop among them.

- **A caller only hands its record over.** It goes on a bounded queue, and one writer thread of the
  recorder's own writes it - and through a gap holds it, as above. A copy of the file holds the writer,
  never the loop: the frames go on at 4 Hz.
- **A full queue never waits.** About 4 MB of records can wait (some twenty-five minutes of a passage at
  that day's rate), events 1 MB more. Past that a record is lost and counted: the page says NOT
  RECORDING while records are being lost, and one `log_gap` record marks the hole where it was, with
  the queue's why. After it the streams start whole again.
- **A part an hour.** The first part is the session's own file, `asv_<ts>.jsonl`; each hour of the
  session after that starts `asv_<ts>.part002.jsonl`, `part003` and on. A part is by when its records
  were made, every record is in exactly one part, in order, and an hour with nothing in it makes no
  file. A part that is no longer being written is closed: it can be copied while the console runs.
- **A session in parts is one recording**: `/api/logs` lists it once under the session's name with
  the size of all its parts and `parts`, `/api/log?file=` serves its parts in order, playback plays it
  whole, the recording before this one is read across its parts, and each part is compressed by its
  own age. A clean stop drains the queue before the file is closed (`tests/log_writer.py`).

**The PC is held awake while she runs, and a sleep is recorded (2026-12-13).** The same passage
lost half its record to the PC sleeping under the console, and nothing said so: the run loop cuts
any long step to one second, so the only trace of a sleep in a recording was a jump in the
records' times. Now the console watches its PC once a second (`HostWatch`, on a thread of its own):

- **A sleep is measured, not guessed**: two clocks, one that counts the time asleep and one that
  does not (`GetTickCount64` and `QueryUnbiasedInterruptTime` on Windows, `CLOCK_BOOTTIME` and
  `CLOCK_MONOTONIC` on Linux), half a second or more apart across one pass is a sleep of the
  difference; a pass 30 s late with the clocks agreeing is the console stalling. Each is one
  `host_gap` record, one line on the console's window, and one banner on the page -
  `⚠ THIS PC WAS ASLEEP for 1 min 0 s (14:02:11 to 14:03:11): the console did not run` - in
  place of the page's own stall and tab-asleep banners for the same gap.
- **It is held awake while she is armed or a run is in progress**: the console asks Windows
  (`SetThreadExecutionState`, from the watch's own thread) to hold off the idle timer, and the
  display too while a run is in progress, and lets go at disarm; each change is a `host_awake`
  record. **It stops the idle timer and nothing else**: closing the lid, the power button and
  Windows' hibernate at critical battery still sleep the PC. The console READS what the lid and
  the power button do (through powrprof, never written) and says it at its start and in the
  HISTORY list at each arm; changing them is the operator's (ops manual 16.1.2).
- **The power is recorded**: the source and the battery at the start and at each change - onto
  battery, back on mains, low, critical, battery saver - as `host_power`. While she is armed the
  ALERTS card shows an amber ON BATTERY bar off mains power, and a red NOT KEPT AWAKE bar when
  Windows refused the request or the watch has stopped.
- **A stand-down at the wake says why**: a sleep longer than the hull's supervision limit (45 s)
  leaves no tab supervising her, and SUPERVISION LOST now names the sleep, or the stall, instead of
  blaming a browser tab.
- **The frame carries `host`** - `{awake, display, power, sleeps_on, asleep, gaps}`, `awake` one of
  `held`, `idle`, `off`, `unavailable`, `refused`, `dead` - and the link's address, which was the
  frame's `host`, is now `link_host`. Playback shows the sleeps, stalls and power changes as rows,
  and the PC on the Session card.
- While a run is in progress the supervising chart page also holds a Screen Wake Lock, so the
  screen in front of it does not dim or lock; the read-only port never does.

Ops manual 13.8.3 and 16.1, tech manual 5.3.14 and 6.3 (`tests/host_watch.py`, `tests/host_page.js`,
`tests/playback_mission.js` 8b-8g, `tests/supervision_standdown.py` 14-14e, `tests/http_contract.py`
16b-16g).

**Leaving a hold, she turns first (2026-12-13).** In the same passage the end-of-plan return home
was sent while she held with her bow about 145 degrees off its first leg, and the transit speed
13 ms after it: she swung round while gathering way to nearly 10 kn, and ran about 8 m to starboard
of the leg before she settled. Outside a survey line nothing tied her speed to her heading at a
start. Now a motion begun from a hold, from idle or from a standstill - a Go-To, an RTH, a Transit,
a survey's Start, End of plan's return home, a passage's next section - is flown at the hold's
speed, the slowest that makes way against the set, until her bow is within 30 degrees of the course
she steers onto her first leg: her line-follower's own look-ahead point, crabbed for the set at her
speed of the moment, judged against her heading and never her course over the ground. Then the
run's own speed goes out, once. A boat already making way is not slowed; a new motion inside the
swing starts it again; an amend never starts it; and if her bow has not come round within 180 / her
turn rate + her steering settle + 5 s (18 s on the DriX, 9.5 s on the small-class boat) it is let go
and a note says so. The Intent card names the swing and its speed, and the Mission card's Speed row
agrees with it. It is the second exception, after a departure from a berth, to the transit speed on
a Go-To, an RTH and the transits to and from a survey. Ops manual 8.1.3, 8.4.1, 8.7.4, 11.1.4 and
11.5, tech manual 8.3.6 (`tests/start_swing.js`).

**What the console says on its window is kept (2026-12-13).** Everything the console prints
also goes to `logs/console.log`, each line with its date and time and the console's port, the
lines of each start under a header naming its pid, port, session and build - so the console's
own account of a night is still there when its window has closed. The window's text does not
change. A thread of the console's own appends a batch once a second, opening and closing the
file each time, so no print waits on a drive and a sleep cannot leave the file dead; a batch
the file refuses is held, to 2000 lines, and written once it can, after a line counting any
dropped. The last batch is written at shutdown, and after the traceback of a console that died,
waiting a second at most. At a start a file over 5 MB becomes `console.log.1`. The one-shot runs
(`--set-password`, `--fetch-charts`) and `--no-log` make no file. A chart tile or grid worker's
lines are said through it, after the worker's name.

- **The traffic service and the GPS simulator log with the time**: each line carries its time and
  is flushed. The console hands each its log's path, and each line is appended to it - opened and
  closed for it - so a handle a sleep killed no longer leaves the log dead for the rest of the
  night; a line that could not be written is counted and said by the next. Before each start the
  console writes one line in `logs/ais_service.log` saying why: the first start, the operating
  area moved, an exit with its code, or a hang.
- **`console.log` names this PC's folders** - the startup block's `Recording session to <path>` -
  so it is not served to playback, is gitignored with `logs/`, and the operations manual says not
  to send it with a recording without reading it first.

Ops manual 13.8.1 and 14.3.1, tech manual 5.3.13, 11.2.1 and 12 (`tests/console_log.py`,
`tests/ais_restart.py` 17-17d, `tests/ais_sources.py` 13-13c, `tests/roc_tracks.py` 28-28c).

**What the console keeps on disk, and the room left.** Nothing is ever deleted. The console
MEASURES - at start and every 30 minutes, on its own thread - what `logs/` and
`charts/` occupy on the drive and what they hold (on a drive with large allocation units,
thousands of small chart tiles occupy several times their content, and the on-disk figure is
the one a folder's Properties shows as "size on disk"), how much of `logs/` is older than 30
days, and the room left on the drive the plan, the session log and the chart cache are written
to. It prints one `[storage]` line at start, and again only when a drive goes low or recovers,
and publishes the measurement as `storage` in `/api/state`. With under 2 GB free on a drive it
writes to, the page raises **⚠ DISK SPACE LOW** once - the room left, the drive, what writes
there, and what the two folders occupy - and keeps a **⚠ DISK LOW** pill on the top bar for as
long as it lasts (hover it for the whole warning; the banner slot is shared, and the next
banner can take it within seconds). The session log records `storage_low` / `storage_ok`. A
folder that is a link or junction is measured and named by the drive it leads to
(`tests/storage_watch.py`, `tests/storage_banner.js`).

**Old recordings are compressed, and that is the only retention there is.** On the same thread,
a session recording older than 30 days is gzipped in place: `asv_<ts>.jsonl` becomes
`asv_<ts>.jsonl.gz` and keeps its own date (each part of a session by its own age). Measured on a real `logs/`: 118 recordings, 309.6 MB
to 8.9 MB, about 35x. **It is still the same record, and it still opens the same way** -
`/api/logs` lists it under its own name at the size of the RECORD (read to its end once, in the
background: one cut short by a failed copy is listed at its bytes on disk, never at what its last
four bytes happen to say), the playback view picks it and
plays it with no idea it was ever compressed, and outside the console any gzip tool reads it
(`gzip -d`, 7-Zip, `gzip.open` in Python). The original is removed ONLY after the compressed copy
has been written, read back and compared byte for byte; a failure at any step leaves the
recording exactly as it was and says so on stderr. The recording being written now is never
touched, nor is anything in `logs/` that is not a session recording. A pass compresses at least
one recording and then stops after 30 seconds, carrying on at the next check, and prints and logs
what it did (`logs_compressed`). **`--no-log-compress`** turns it off - and the readouts then say
so, rather than claiming a policy the console no longer has. **The chart cache is not capped**:
it is what lets an area already seen plan with the network down (`tests/log_compress.py`).

**`--state-dir DIR`** keeps this console's own state - the plan (`mission.json`, its backups and the
files named after it: the area list, the lines run and the Survey card),
`comms_config.json`, `ports.json`, `roc_config.json` and `logs/` - in DIR instead of beside the
program. Every test that starts a console passes a temp folder this way
(`tests/lib/console_state.py`), so running the suites or committing never writes your own plan,
settings or logs; `tests/state_dir.py` fails if a suite starts a console without one, and if a
suite leaves a temp folder behind - a crash included. A suite that ends in `os._exit` removes its
folders by hand: `os._exit` skips `atexit`, so a cleanup registered there never ran
(`tests/speed_knots.py` had left one folder in your temp folder per run).

**`--no-keep-awake`** stops the console asking Windows to keep this PC awake while she is armed or
a run is in progress (see "The PC is held awake while she runs" above). The console then says
`Keep-awake: OFF` at its start, and the PC may sleep on its idle timer in the middle of a mission.
Every console a suite starts passes it (`tests/lib/console_state.py`), so no suite holds the PC
awake; `tests/state_dir.py` 1c fails a launch without it - but for the one console
`tests/http_contract.py` 16e-16g starts on the default path, never armed and sent no POST, to read
what the operator runs.

**`--mission PATH`** keeps this console's **plan** at PATH instead of `mission.json` - its
`.bak1..5` history beside it - and everything else where it would be. It wins over `--state-dir`
for the plan alone, as `--ports-config` and `--roc-config` do for theirs, so a second console can
run a copy of a plan, or a rehearsal a fixture, without touching yours; a PATH whose folder does not
exist yet is given the folder (`tests/state_dir.py` 4-4c).

**`--enc-source cells|encdirect`** says where the chart is read from. `cells`, the default since
2026-11-21, reads NOAA's S-57 cells (kept in `charts/s57`) and NOAA's older vector service,
ENCDirect, only where they cannot be had; `encdirect` reads that service alone, as before. A suite
that seeds the chart cache passes `encdirect`, so its console never reads or downloads the cells
(`tests/energy_chartinfo.py`).

**`--notices-source URL|off`** says where the Notices to Mariners card's Local Notice to Mariners is read from:
NAVCEN's MSI data folder (the default), another folder of the same files (a test's `file://`
fixture), or `off` - nothing read, nothing listed, and the card's subsection hidden. Every test
harness's console passes `off` (`tests/lib/console_state.py`); `tests/notices.py` gives its own.

**Playback.** Open **`/playback`** (or the **▶ Playback** link in the top bar) to
replay any recording on the same chart: the boat drives its recorded track, the
plan and commanded routes appear as they were sent, a timeline lists every command
and state transition (rejected ones in red), and the vessel card shows the state at
the cursor — with play/pause, speed, and a scrubber. It's **read-only** (no
commanding) and works for sim and real sessions alike. See
[README_PLAYBACK.md](README_PLAYBACK.md).

**Water level you can trust at a glance.** The live level is only the tide near the
station it came from, and the console interpolates the nearest few. So the readout shows
its own confidence **graphically**: within 25 km it reads normally; beyond that it is
**ghosted and italic** (indicative only — tidal range and phase drift over tens of km);
beyond 75 km it is **heavily ghosted with a warning**, because that is simply another
area's tide. The nearest contributing station decides, so a blend dominated by a close
station still reads as local. Hover for the station list with distances.

Beyond 75 km the level is also **not applied to charted depths** — routing falls back
to **chart datum**, the same as when there is no data at all. A tide from another coast
would otherwise credit the boat with depth nobody has measured here. A *far* reading is
still applied (indicative), and a **manual override always is** — it is your own number.
**A change of operating port clears it (2026-12-06):** switching to another port, finding one
or adding one drops the manual level, so the level is read from the tide stations nearest her
again - chart datum while the console has no position for her - and the port-change note says
which level was cleared and which of those now stands (the session log's `port` record keeps it
as `water_cleared_m`). Every other open chart tab says so too, as it learns of it, with or
without a link, naming the change of base only when the base it was set at changed - and so does
a tab with a port change or a Water m entry of its own on the way, since each request names the
tab it came from (2026-12-06). A level typed or emptied in the Water m box reaches every tab at
once too, with or without a link. A position a simulator gave her goes with the old base: with
no boat link (none since the start, or a link disconnected after a simulator) the console
forgets it, so the old base's station is not read for the new one, and chart datum stands until
a fix comes in; a simulator, connected or disconnected, is started again at the new base, and
chart datum stands until its first reading there lands. A position a real boat reported is kept,
and what was read there with it: her water is where she is, whatever the base (2026-12-06).
Type it in the Water m box again if it holds at the new base. A change the console refuses
clears nothing, and nor does a switch to the port already in force, at the same place.

**And how old it is.** The water level, the weather and the surface current each carry their
**age**. The WATER LVL row reads `+0.19 m · 11 min`, timed from the station's own observation
(a live level is normally 5–17 minutes old); the compass rose's tip gives the age of the wind's oldest buoy
report — a buoy whose last report is over 2 hours old is left out of the blend while a fresher
one is in reach (when none is, they are all used and the note says so), and the buoys are polled
every 10 minutes; and the current, which is recomputed every minute, shows an age once it is more than
5 minutes old. A water level **older than 25 minutes is not applied to charted depths** — it is
shown ghosted with its age, and routing falls back to chart datum, as for a remote one. The
monitors behind these readings no longer stop on an error: a failed update is named in the
row's tooltip and the last reading stands, aging, until a new one arrives. And when no current
forecast can be had, the row says why (the port's model does not cover this position, say)
rather than "no cycle cached yet".

**ROC · HOME — Remote Operations Centers and a moving recovery point.** Missions are
commanded from one or more **Remote Operations Centers**, and the `ROC` card tracks
them. Click **+ Shore** or **+ Ship**, then click the chart to place one:

- A **shore ROC** is a (usually fixed) antenna position. The real launch/recovery
  point is **offset** from it by an operator-entered range and bearing — *"the ramp
  is 40 m at 210° from the antenna"*.
- A **ship ROC (mothership)** is aboard a vessel near the mission area, so it is a
  **moving** point. Its offset is normally taken **relative to the ship's course**,
  so *"50 m astern"* stays astern as the ship turns.

Each ROC comes up **STAGED** — edit its position (and a ship's heading and speed)
while it sits still, then **Confirm** to make it **ACTIVE**. A confirmed ship starts
steaming; **Hold** stops it and returns it to staged. A ship read back from the file
comes up **held** - staged where the file has her, her heading and speed kept, said on the
console's window - and one **Confirm** starts her: her way, like HOME, is a session fact
(the simulator used to steam a ship saved under way from the first second of every session,
over land and all). Nothing is written at load; the file says she is held at the next
ordinary save of the list (a Reset, a Spawn, a vessel switch), and no code edits
`roc_config.json` otherwise. A shore ROC and a ship lying still come back as saved, and
on a real link a confirmed ship with no feed still reads under way without moving
(`tests/roc_persist.py` 16-16e). Only an active ROC may be
selected as **HOME**, and when HOME is a ship under way, **Return-to-Home chases it live**.
A ship lying still is returned to on the routed path like any HOME, and chased from the
frame she gets under way: the route to where she lay is dropped, and the note says so.
A chase you Stop or Pause is taken up again by Start (2026-12-11): the boat chases her from
where she is then, not the point she was at when you stopped - unless another ROC has been
made home meanwhile (`tests/run_link_control.py` 23c).

Two things scale with the **active vessel**, because a single number cannot serve a
2 m ASV and a 20 m one:

- The default **astern-recovery standoff** for a new ship ROC scales with the hull
  (overridable per vessel with `planning.roc.ship_recovery_m`).
- A **closing check** compares the ship's speed against the ASV's top speed. A
  mothership a fast ASV overhauls easily is one a slow ASV never catches, so the card
  and the RTH banner report the closing rate and flag a recovery point that cannot be
  reached — rather than letting the boat chase it indefinitely.

A ROC's position can be typed in, **pushed** by any external process to `/api/roc`,
or read from a real **NMEA-0183 GPS feed** over TCP or UDP (checksum-verified; a void
fix is rejected). `gps_sim.py` is a faithful stand-in emitter for when no hardware is
present, and the console can spawn one per ROC on request.

## Documentation

Four documents in `docs/`, each aimed at a different reader:

| Document | For | Covers |
|---|---|---|
| **Quick Start** | first-time users | Running it, a first commanded behavior, a first survey — about twenty minutes |
| **Quick Start on one page** | first-time users | The Quick Start cut to one page; the chart's `?` button opens it |
| **Operations Manual** | operators | Safety model, the display, chart awareness, every behavior, planning depth, contingencies, checklists, glossary |
| **Technical Manual** | engineers | Architecture, the vessel-configuration system, subsystems, the HTTP API, formats, constants, extension recipes |
| **Development Guide** | contributors | How the project is built and verified: testing philosophy and its failure modes, recurring defect shapes, worked case studies, extension recipes |

All five are **generated** from scripts in `tools/`, sharing one formatting module
(`tools/docx_kit.js`). **Never hand-edit a document** — edit its script and rebuild:

```
cd tools && npm install && node build_docs.js
```

Each generator is standalone (`build_quickstart.js`, `build_quickstart_page.js`,
`build_ops_manual.js`, `build_tech_manual.js`, `build_dev_guide.js`) if you only want to
rebuild one.

The `.docx` are the source; the command bar's buttons and the `?` button open each one's **PDF** beside it in
`docs/`. `build_docs.js` ends by running `tools/build_pdfs.py`, which converts with LibreOffice
headless (once per machine: `winget install --id TheDocumentFoundation.LibreOffice -e`, or set
`ASV_SOFFICE` to its `soffice`). It converts only a document whose content changed - the hash of its
text and images, kept in `docs/pdf_sources.json` - and the run fails if LibreOffice is missing, so a
stale PDF is never left looking current; `tests/docs_valid.py` 8 checks each PDF against its `.docx`.
After a single generator, run `python tools/build_pdfs.py` from the repository root.

Then, from the repository root, check what was built:

```
python tests/docs_valid.py
node tests/spelling.js
node tests/manual_form.js
python tests/sanitization.py
```

**Review reports** are dated Markdown files beside the set - `docs/review-2026-10-16.md` is the
2026-10-16 bug and reliability review, `docs/review-2026-10-18.md` the 2026-10-18 review of the updates
since it, `docs/review-2026-11-29.md` the 2026-11-29 robustness and polish review of the whole application -
each with a Word rendering made from it:

```
node tools/review_to_docx.js docs/review-2026-10-16.md
```

The Markdown is the source; edit it and rerun, never the `.docx`. `docs_valid.py` checks the four
manuals by name (`asv-simulator-*.docx`); `sanitization.py` reads a report's `.docx` with the rest.

`docs_valid.py` asks whether each document will open — every part well-formed and
declared, every relationship resolving — and whether its content reached it;
`spelling.js` holds the builders to American spelling, the only place a spelling fix
survives the next rebuild; `manual_form.js` holds them to the manuals' form - a lead-in in bold
sentence case, no date of when a feature went in, a line for each suite in the technical
manual's 13.1, the banner table in Operations 16.5 and the map of 6.4; `sanitization.py` keeps the vendor's name out of the code,
the builders and the generated documents. **No PDF is made**, and none is needed to
confirm a change: the rebuilt text reads straight out of the `.docx` (python-docx).

`docs/` also holds `ASV-Console-Programming-by-Conversation.pptx`, a
presentation on this project and the Domain-Expert Specification (DES) schema
for a graduate audience. It has its **own generator**, separate from
`build_docs.js` and not covered by `tests/docs_valid.py`:

```
cd tools && npm install && node build_deck.js
```

Its icon set is pre-rendered in `tools/deck_icons.json`; regenerate that only
when changing icons (`tools/build_deck_icons.js`, which documents its own
extra dependencies).

### Asking the manuals (`docs/ask_manuals.py`)

A question box over the manuals, answered **only from them** (phase 1 of `MANUAL_ASSISTANT_PLAN.md`). It is one
standard-library file that reads the folder it sits in and every folder under it, indexes the documents with
SQLite's full-text search, and answers by **quoting** the best-matching sections, each under its heading path with a
link that opens the document's PDF. A "how do I..." question over a list of steps is quoted as a **procedure**, word
for word; a question the manuals do not cover gets "not in the manuals" and the nearest sections, never an answer
from anywhere else. Without a model nothing is generated; with one (phase 3, below) it can summarize, checked.

```
python docs/ask_manuals.py                 # its own page on 127.0.0.1:8765, opened in the browser
python docs/ask_manuals.py --ask "How do I draw a survey pattern?"
python docs/ask_manuals.py --index         # what was read, what was skipped and why
```

`docs/ask_manuals.json` says which files are manuals (the four documents, not the one-page Quick Start, the
reviews or the deck) and their short names. The index is kept in `docs/.ask_manuals/` (ignored by git) and
follows a rebuilt document on the next question. The program names no application: copied into another
application's document folder, it answers from that folder's manuals instead.

**In the console, the Ask card** (phase 2). The console loads `docs/ask_manuals.py` at start-up and answers
`/ask`, `/ask/status`, `/ask/doc/<id>` and `/ask/widget.js` through it; its start-up lines say
`Ask the manuals: answering from docs`, or `NOT AVAILABLE` and why, in which case only the card is lost. The card
is its own card in the controls window: **ASK** at the controls window's lower left opens and closes it, as does
**ASK** on the chart's command bar, and it moves with **⇄ Cards to chart** like the other cards, its conversation
with it. It is a local card, not mirrored from the chart: each window runs its own and asks the console itself,
nothing typed in it reaches the console's shortcuts or the controls relay, and a question is not a command, so any
tab may ask and questions are not written to the session record. Operations manual 15.4 is the operator's view;
Technical manual 6.2 and 10 the design and the routes. `tests/ask_card.py` holds it.

**With a model, summarized and checked** (phase 3). A local language model can summarize what the search found.
It is optional and set on each PC, in `docs/ask_manuals.local.json`, which git ignores:

```
{"model": {"url": "http://127.0.0.1:8081/v1", "chat": "qwen2.5-1.5b-instruct"}}
```

Any OpenAI-compatible server will do: llama.cpp's `llama-server`, Ollama, LM Studio, here or on another machine on
the network. On this PC, with llama.cpp's portable CPU build and a small model downloaded outside the repository:

```
llama-server -m qwen2.5-1.5b-instruct-q4_k_m.gguf --host 127.0.0.1 --port 8081 -c 4096 -np 1 --cache-ram 0 -t 2
```

(one slot and no prompt cache: with its defaults it ran out of memory on 8 GB). The model is sent the passages and the
question and nothing else, and its answer is shown only after every sentence has been found in a passage it cites -
its numbers with their units, its names in capitals, quotes or file names, and most of its words; a sentence it left
uncited is cited by the checks to the passage that has it. Anything else, or a model that is down or slow, is the
quoted answer with the reason in words. The card shows the sources at once and the summary when it is checked: on this
PC that is a minute or more, so it is for trying the idea, not for use at sea. Score a model with

```
python docs/ask_manuals.py --eval tests/fixtures/ask_manuals_eval.json --answers --save answers.json
```

On this PC, with Qwen2.5-1.5B-Instruct, 19 of the 28 in-scope questions that reach the model got a summary that passed
every check (68%; the plan asks for 90%), in 58 s at the median. Read by hand, 2 of those 19 still join true phrases
into a claim the passages do not make - checks of words cannot see that - so the sources stay on the card under every
summary. `--no-model` quotes whatever the settings say. `tests/ask_model.py` holds the checks against a stub model, so
no model is needed to run it; `MANUAL_ASSISTANT_PLAN.md` section 17 has the measurements and the decisions.

**On a second PC: the helper** (`MANUAL_ASSISTANT_PLAN.md` section 18). A model good enough to meet the 90% will not
run on this PC, so the question box can run on another PC on the network, in a browser window of its own, with the
model (Ollama) beside it. It is the same program, started as the helper:

```
python ask_manuals.py --helper                 # its page on 127.0.0.1:8765; SETTINGS there
python ask_manuals.py --helper --check "What does Return-to-Home do?"
python ask_manuals.py --helper --eval questions/ask_manuals_eval.json --answers --save results.json
```

It serves several folders of manuals, each its own question box at `/lib/<id>/`, the applications they are for, and
one model for all of them, as `ask_helper.json` beside it says; its **SETTINGS** panel changes them, only on the PC
it runs on. A folder may be another PC's share (`\\PC-A\asv-docs`): it is read by its own `ask_manuals.json` but not
its `ask_manuals.local.json`, its index is kept in the helper's user folder, and while the share is away the helper
answers from that index. An application is an address the helper only looks at - one GET, to show whether it answers.
The console listens only on its own PC unless it is started otherwise, so the helper shows it as not answering; give
the helper the console's read-only port (`--view`, under Run) and it finds the console there, where nothing can command
her. `--host 0.0.0.0` lets other PCs ask the helper (never change it).

To carry it to the other PC:

```
python tools/make_helper_package.py            # dist/asv-helper and dist/asv-helper.zip (git-ignored)
```

The package holds the program, its settings (this PC's share and console, a local Ollama model), `start_helper.bat`,
`check_helper.bat`, `measure_helper.bat`, a copy of the manuals, the question set and `HELPER_SETUP.txt`, the steps on
each PC. On this PC, `tools\helper\share_manuals.ps1` (as Administrator) shares `docs\` read-only and changes nothing
else. `tests/ask_helper.py` holds the helper and the package.

How well it finds things is measured, not assumed: `tests/fixtures/ask_manuals_eval.json` holds 36 questions the
manuals answer and 12 they do not, and

```
python docs/ask_manuals.py --eval tests/fixtures/ask_manuals_eval.json --verbose
```

scores them (2026-12-04: 34 of 36 found in the top 5, 12 of 12 stopped; 33 of 36 once the manuals described
the Ask card, `MANUAL_ASSISTANT_PLAN.md` section 16 says why). `tests/ask_manuals.py` holds that score
to at least 90% and every out-of-scope question stopped, in the pre-commit suite.

## Tests & git hooks

The regression suites in `tests/` guard behavior that has bitten — and, since the
E-STOP suite, behavior whose failure would be worst, whether or not it has failed yet.
**The directory is the authority**: the pre-commit hook derives its run list from
`tests/` itself, so a new suite runs from the day it is written, and each suite's own
docstring says what it guards and how it was verified by mutation. This section describes a
representative sample, not the full set. Most suites run the real page code against
synthetic worlds with stdlib Node and no server; the Python ones include several that
drive a **real console** over the API. Run everything at once with:

```
for f in tests/*.js; do node $f || break; done
for f in tests/*.py; do python $f || break; done
```

```
python tests/estop_chain.py
```

**E-STOP chain** — the most safety-critical control in the console, and the first suite
written for *consequence* rather than in reaction to a bug. With the boat genuinely under
way it proves the latch reaches the vessel (speed over ground falls to a standstill **and
the vessel itself reports the stop** — the console's own flags agreeing with each other is
not evidence the seam carried it), force-disarms, refuses arming and commands while held,
and releases cleanly: clearing the latch leaves the boat SAFE and disarmed, never silently
re-armed, while a deliberate re-arm runs again — E-STOP is not a one-way trip.

```
node tests/berth_grant.js
```

The **launch grant** — leaving a berth, and the only place in this console where the
clearance ladder is deliberately given less authority than it has everywhere else. A boat a
person has just placed alongside a pier is in extremis *by construction*: the look-ahead
returns zero time-to-entry from inside a buffer before any threshold is consulted, so the
ladder reaches its steering rung with no number weighed and answers a boat lying safely at a
dock by commanding an escape at the hull's highest speed out of a slip. There is nothing to
tune, because nothing was read. What changes instead is the keep-out **model** the ladder is
asked about: the console records the launch as one point at the one instant it can be sure of
it, works out at plan time the way *out* of it along the planner's own route, and while the
boat is on that checked way out it assesses against a model with the launched-against features
removed. `static/js/guard.js` is not modified at all, and check 1 asserts that rather than
claiming it. Four things must hold together for a single frame's suppression — the feature
must be one of those that makes the launch uncertifiable *and* of a kind a person on a float
could have certified (a wreck, a channel buoy, a dredged area and a restricted area never
qualify, and the operator cannot name them either); the boat must be inside the corridor,
whose half-width is the hull's own scale and deliberately carries no reference to the
operator's buffer; the grant must not have ended; and the depth half needs the vessel
reporting its slowest speed, with a missing key failing closed. Giving ground ends it
outright, with a give that scales to the water she has actually made — a flat five meters
could never arm at the berth this was measured on, which had under a meter. Running out of
time, or making no ground at all, does something different and the difference is the design:
she is **stopped** and the standing-down **continues**, because the console does not steer a
boat off a berth a person deliberately put her on. Only the ends that genuinely restore the
ladder hold its steering rung for twenty announced seconds first, with a live count and two
opposite answers to it. Throughout, the clearance the operator reads, the alarm, the escape
search and the one clear-water figure the vessel acts on without further check are all on the
**true** model and are never inflated.

```
node tests/buoy_lane.js
```

The **keep-right channel lane** — the ASV riding starboard of the channel centerline, in
marked *and* unmarked channels, both directions, with a lone buoy correctly *not* treated
as a wall.

```
node tests/turn_geometry.js
```

**Survey line-to-line turns** — that each reversal ends on the next line *aligned*, that no
part of it asks the boat to hold a radius tighter than it can at the plan speed (checked
along the whole path, not just at the nominal radius), that the outboard excursion reported
to the operator is what the path actually does, and that a keep-out over the loop refuses
the turn. Both a fast-turning small hull and a slow-turning larger one are exercised, since
the turn shape is chosen from the **active vessel's** minimum turn radius. It also guards
the **junction seam**: a routed inter-line transit whose first waypoint folds back against
the line end in less water than any hull can turn in (a reversal knot — the boat orbits
trying to capture it) is pruned where the transit is built, kept when an obstacle genuinely
forces it, and reported to the operator rather than shipped silently.

```
python tests/roc_tracks.py
```

**ROC arrival geometry and moving HOME** — that a recovery point lands where the offset
says (including a *relative* offset following the ship round), that only an **active** ROC
can be HOME, that a steaming ship's HOME actually moves, that corrupt NMEA is rejected
rather than fed to the boat, and that every vessel-derived default **re-derives on a
vessel switch** rather than going stale.

```
node tests/water_trust.js
```

**Water-level trust** — that a tide reading from another coast is flagged rather than
shown as if it were local, and that the *nearest* contributing station decides.

```
python tests/completion_modes.py
```

**End-of-plan setting vs the run in progress** — that commanding a Go-To (which correctly
station-keeps at its own endpoint) can never change the operator's **End of Plan**
selection, and that a plan run actually *adopts* that selection. This one drives a real
console over the API, because the failure it guards was an interaction between a command
and persisted state.

```
node tests/command_source.js
```

**Who gave each order** — that every command says who gave it, and why: the operator's own
press, or the console's own (its speed governor, the guard's rungs, a passage's next section,
the end-of-plan and low-fuel returns, the hold's upkeep, the launch grant, a held run handed
back, the way round a contact, a speed sent again). The page sends the source and the reason as
two request headers, never in the body, and the recording keeps them beside the tab; a command
that named no one is recorded as from `unknown`, never as the operator's. The suite drives the
page's own `cmd()`, and holds the exact list of every call site with the source it carries, so
a new one that carries none fails until it is decided - and every reason's wording, so one
reworded is decided too.

```
node tests/end_action.js
```

**End action** — that the card names where the run actually leaves the boat: an
end-of-plan Return-to-Home shows as **RTH** on a Go-To, a Transit and a survey alike,
from the start of the run rather than the moment it fires; that it is *not* promised
when the chain cannot fire (no home, disarmed, E-STOP, a Repeat run, a refused route);
and that the one-shot re-arms for a run commanded while the boat is already under way.

```
node tests/nogo_readout.js
```

**Nogo readout** — that the row stops saying "reading chart" once the extract has actually
landed (it used to be painted one statement too early and stuck there forever, on the one
path that ends in a working model), and that *"clear water"* and *"no chart at all"* — both
of which look like zero keep-outs — never read as the same thing. The seabed's gaps are
counted from the model (so a gap the structures toggle has switched off isn't claimed). A
refused check warns, and an extract replaced by another fetch while the check waits is
not the one the model is built from. A box wider than the server will extract is not asked for, so the
model of the water already read survives it, and an extract the server refused is named in
the server's own words. Open water read whole reads *clear* with its floor; an empty model
that is not in force never does.

```
node tests/guard_open_water.js
```

**Open water is a model** — that a chart read that landed whole and found nothing to keep
out of counts as a keep-out model, so the clearance guard keeps assessing AIS contacts and
the chart is read again as she moves; and that a read that failed or is not whole, and a
model that built to nothing from features that should be keep-outs, do not. The guard
never reads "clear" over water nobody read. And where there is no model while she runs, the
page says so: the red GUARD OFF bar on the ALERTS card, with the reason, for as long as the run
lasts and the guard is off, on the supervising tab only, and once in the History.

```
python tests/host_watch.py
node tests/host_page.js
```

**The console's PC** — that the console watches the PC it runs on, and holds it awake only while
she is armed or a run is in progress: a sleep measured by two clocks, one that counts the time
asleep and one that does not, and never guessed from lateness, is one `host_gap` record, one line
on the console's window and one banner on the page; the power is recorded at the start and at each
change; the keep-awake is asked only on the watch's own thread, only on a change, and let go at
disarm and as the console stops. Every clock and Windows call there is a fake but reads - the
clocks, the power status, and the lid and power button settings, which it reads and changes none -
and one release that asks for nothing. On the page, the red NOT KEPT AWAKE and amber ON BATTERY
bars stand on the ALERTS card while she is armed, each arm says what keep-awake cannot stop, the
page's own stall and tab-asleep banners give way to the PC's for the same gap, and SUPERVISION
LOST names a sleep when that is why no tab supervised her. A real console started without
`--no-keep-awake`, never armed, says idle and records its power at the start on Windows
(`tests/http_contract.py` 16e-16g). No suite puts the PC to sleep: ops manual 16.1.1 is a check
made once on each PC the console runs on.

```
node tests/harbor_speed.js
```

**The plan's harbor speed** - that while a passage or its way home is sailed she is held to Harbor
kn within Harbor m of its ports (its departure, fuel stops and arrival; on a way home its fuel
stops and home, not its start), a ceiling released clear by her length; blank is off; the rings
follow the plan on the next frame; both settings through every whitelist and refused out of
bounds by the server; the fuel and the tide window allow for the slower miles; every word said,
exactly.

```
node tests/start_swing.js
```

**Leaving rest, she turns first** - that a motion begun from a hold, from idle or from a standstill
sends nothing above the hold's speed until her bow is within 30 degrees of the course she steers
onto her first leg, and then one command at the run's own speed. The aim is the line-follower's own
look-ahead point crabbed for the set at her speed of the moment, judged against her heading, never
her course over the ground; a boat with way on is never armed; a hold, a stop, a new motion and the
hull's own clock release it; no aim and no release while the route in hand is not the plan aboard;
an amend never arms it; and a tab that does not supervise drops it when the vessel reports a faster
key. The page's own classifier, governor and tick are driven, frame by frame in onState's order, and
every word the operator reads of it is held to an exact list.

```
python tests/console_log.py
```

**The console's own lines** — that what the console says on its window also goes to
`logs/console.log`, each line with its time and port, and the window's text does not change:
both streams reach the window at once and byte for byte, flushes passed on; two threads never
share a line; a file that refuses its batch never holds up a print, keeps the newest lines to a
bound and writes them in order behind a count of those dropped; no handle is held between
batches; the last flush has a bound and writes a dying console's traceback; the file is rolled
over once past 5 MB. A real console's file holds its header, its startup block and every window
line, and the one-shot runs and `--no-log` make none. A chart worker's traceback is said after its
name, and the traffic service's log says how many lines it could not write.

```
node tests/end_wait.js
```

**The End wait** - that with End of plan RTH and an End wait set, the end of a Go-To, a Transit or a
passage's arrival sends nothing and records the wait once, on the console's clock, and the chain
fires once at its end; none set is the rule as it was; a survey or search goes at once and a
passage's own holds begin none; Loiter, a new command or a new link ends it; a reload, a take-over
and the guard's hold and resume keep its end; a window that does not supervise, or has not read the
plan, sends nothing; a refused save goes at once; fuel near the RTH point under the RTH rule ends it
early; the minutes changed shorten it, never lengthen it; both fields through every whitelist, a
real console refusing bad values; every word said, exactly.

```
node tests/rth_reserve.js
```

**The RTH reserve** - what she is to have left on arrival home, set on the Survey card: a percentage
from 5 to 50, anything else refused and put back; kept with the plan, in force at once, followed in
every window off the console's frame, and never the default while a page's plan is still loading; every
rule that keeps fuel back on the one value, on both kinds of hull; a change that would send her home at
once, or put home out of range, asked first and nothing changed on Cancel; the moved point a new watch;
the passage planned judged again; no sentence with a figure of its own; a real console refusing bad
values and publishing the plan's.

```
node tests/chart_box.js
```

**Chart box** — that a route is judged against the box the chart was read over (every point at
least 100 m inside every edge) and refused when it is not, with no route left in the refusal
for a caller to fly by mistake. On a miniature world, a wall of land the small extract only
half holds, the router shown that half goes round the wrong end, through land it was never
shown; the page's own loop reads the chart over that route and plans the right way round.
It also checks that a read too wide for the server is never asked for, that a command whose
own target cannot be read is refused without planning, that a read which fails leaves the model
up, that the hold disc stays inside the water read, and that every command path plans through
the loop and refuses before it draws or sends anything. (The Transit's, the Upload's and the
end-of-plan RTH's refusals are driven in `command_result.js` and `pause_resume.js`.)

```
node tests/skin_gaps.js
```

**Seabed gaps** — that a hole in one depth area is a gap, and so is a gap *between* two
of them that neither has as a hole (the Z-shaped float's own topology). It also checks
that a hole filled by land, a dredged area, an unsurveyed area or a floating dock is not
a gap, whatever way the rings are wound. A pier drawn over a hole does not fill it. A hole
reaching outside the extract is not judged, and a partial extract is refused. Gaps
touching at one corner stay separate from every starting vertex. A gap becomes a keep-out
with its own kind and follows the structures toggle.

```
node tests/pattern_move_grip.js
```

**Survey move grip** — that the center handle for moving a whole pattern is both reachable
(hit test, with corner handles still winning ties so a small pattern stays reshapeable) and
**visible**: it is drawn last, above the boat marker, because the boat sits at the center of
a survey box more often than not and used to cover it completely.

```
node tests/survey_card.js
```

**Survey card** — that a COMMITTED plan is still described on the survey card instead of
blanking the moment its pattern anchors are dropped, and that the figures are derived from
the committed lines rather than remembered (so they cannot drift from the plan, survive a
refresh, and follow a plan edited on the Waypoints tab).

```
node tests/survey_lead.js
```

**Lead-in / lead-out** — the seam the extension opens: that a lead is *distance or
duration* and a duration converts at the **survey** speed and no other; that it is clipped
against the chart like any other flown water, comes back short rather than crossing a
keep-out, and only counts the stretch reachable along the line; that it is applied after
the minimum-line and strike filters and before the turns; and that a lead is never counted
as coverage — the line lengths, the card's line length and the `surveying` flag all still
mean coverage, while the speed role stays `survey` across both boundaries. The seam is
driven end to end in `survey_transit_roles.js` (15–15e) and at the strike midpoint in
`strike_run.js` (24b–24e).

```
node tests/speed_recalc.js
```

**Speed recalculation** — that changing the plan speed actually recalculates (the console
advises on speed, so acting on that advice has to change something), and that a plan already
committed is re-checked against the turn radius the new speed implies: slowing down is always
safe, speeding up can make a committed reversal untrackable while the plan looks identical - and
that a survey rebuilt for the speed set now is not reported again (the radius its turns were
built at is recorded at Add to plan).

```
python tests/live_speed.py
```

**Live speed** — that a speed change actually reaches the boat: with the boat under way,
speed over ground follows the commanded speed both up and down. It drives a real console and
lets the boat accelerate, because accepting the command proves nothing — the bug it guards
accepted it too and never told the boat.

```
python tests/ais_range.py
```

**AIS range** — that the display range filters the collected area as a true range circle
(not the collect box), that it is clamped to what was actually collected, and that it is
**never applied on a lake**, where every contact stands. Runs against a stub provider at
known ranges, so it tests the console rather than today's real traffic. And that a console
started with no radius flag opens at the shipped 5 nm (9.26 km), which the card's field
shows as 5, and that a blank field goes back to that default. And that a passage's floor
(`floor_km`) widens the range for the poll that asks, never moving the setting.

```
node tests/speed_zones.js
python tests/speed_zone_sources.py
```

**Speed zones**: that the chart's own speed text is read (the right whale areas' 10 kn for
65 ft and over in each of NOAA's spellings, a "5 knot speed limit", the Kittery regulated area
by its citation), that a zone binds a hull only by its length rule, that it allows the fastest
speed at or under its limit and the slowest for a rule with no number, and that the real speed
governor lowers to it before the zone, holds it until she is clear by her length, gives her
commanded speed back, never raises her, and stands aside for the guard. And that each state's
records are read as its law says (Florida, North Carolina, Maryland, DC), paged, cached, served
stale when a service is down and merged into the chart without ever failing it. And New
Hampshire's and Maine's shore rules. Each holds at its own distance, in its own state's water
only: New Hampshire's counts docks and Maine's does not. The Piscataqua's federal channel is
exempt only between R2 and R12; shallow side channels, a channel 5 km off the buoys' line and one
1 km past R12 are not. New Hampshire's bridges are zones. Massachusetts': 150 ft of each kind of
marina, launch and float as the chart publishes them, and not of a pier, a ferry terminal or an
uncategorized shoreline construction; inside a marina's own area; headway in every channel in
its water, not in one named as an anchorage, not in a channel's hole; its bridges; headway at
6 mph at most. Where a state line is unread, that state's rules apply in its box, never in water
another state's line was read for. The shore index matches brute force. A zone she is
slowing for stays held as her slowing shortens the lead; that last one was found live, where the
page said "Clear of speed zone" of water she had not reached. The governor is driven past an
island and through a channel. And the state boundaries are clipped to the chart, cached a
month, named unread when never read, and asked for only where each state's box reaches.

```
node tests/ui_split.js
```

**UI split** — that every selector the two-window bridge names still resolves against the
page (a stale one fails silently: a panel just stops mirroring), and that the vessel-status
card stays on the chart window — not mirrored into the controls window, and not stripped
from the chart either.

```
node tests/survey_blocks.js
```

**Surveys in the plan** — that a plan saved before surveys were kept loads as one survey, S1;
that a sound plan is kept as it is, and one whose grouping does not hold is run as one survey
with the reason given; that Add to plan makes each pattern a survey numbered one past the
highest the plan holds, never a number handed out before, and tags exactly what it put in the
plan; and that dragging a waypoint keeps its survey and its turn flag.

```
node tests/ink_reads.js
```

**Chart reads kept and merged** — that a pier two chart reads both found counts once, and one
only a coarse read found is kept; that water already read is recognized; that a plan too big
for one read is cut into boxes that each fit and between them hold the whole route; and that
an Upload reads its box (or its transits leg by leg) and then each survey's own water, only where
the read can find something, while a Go-To reads its one box as before; that a read that changes
nothing rebuilds nothing; and that the read hands the page back by message, not by timer.

A pre-commit hook runs all of them automatically whenever anything but Markdown is staged, and
blocks the commit if an invariant regresses. It used to run only for a list of covered paths, and
that list had drifted: a commit touching only `currents.py`, a vessel file or `ports.default.json`
ran nothing - so now only Markdown and git's own metadata files skip it. A suite that hangs is
stopped after 10 minutes and blocks the commit as timed out, every suite has its own line of
failure advice, and the suites that read a console's output count a real exception - a traceback,
or a route that raised - rather than any line that happens to contain "Error". That advice is
double-quoted shell text, where the shell runs a backticked word as a command when the advice
prints: a backtick, a dollar sign or a double quote in it is written with a backslash in front, and
`tests/precommit_hook.py` fails on a bare one (2026-12-03: 78 backticks stood bare in 22 of those
lines, so a failing suite's advice printed "command not found" and lost the word). The hook is
versioned in `.githooks/`; **enable it once per clone**:

```
git config core.hooksPath .githooks
```

Bypass in a pinch with `git commit --no-verify`.

## Architecture

Forked from the sibling **companion Console**, reusing its proven stdlib
infrastructure: the slippy NOAA-ENC map + local tile cache, the Ubiquiti-airOS /
Starlink comms monitor, the mission store, and the SSE state stream. The new
piece is the `VcuLink` seam (`SimVcu` + honest `RealVcu` stub) and the C2 layer.

```
Browser (asv.html) ── HTTP + SSE ── asv_console.py
                                         ├── VcuLink (SimVcu | RealVcu)
                                         ├── CommsMonitor (WiFi / Starlink)
                                         ├── Mission store (mission.json)
                                         ├── SessionLogger (logs/*.jsonl)
                                         └── Chart tile cache (charts/)
```

The **SessionLogger** taps the two choke points every command and every state
update already pass through — `do_POST` (commands/settings) and the Engine's
state publish (telemetry) — so recording is transport-agnostic (sim or real) and
adds nothing to the command path but a best-effort append.
