# ASV Simulator Console — Simulation Mode

Full description and operating instructions for **sim mode** (`--sim`) — the
built-in, hardware-free way to run, learn, and validate the entire console.

Sim mode is the console's default development and rehearsal environment. It drives
the **complete** UI and command flow — chart, survey planning, arming, upload,
run control, live telemetry, battery, autonomy state, comms card — from a software
model of the boat, so **no ASV, no radio, and no reverse-engineered VCU
protocol are required**. It is faithful where it can be (the run-control state
machine and safety gates are the *same code paths* the real link will use) and
honest where it can't (it is a plausible model, not the real vehicle).

---

## 1. Quick start

```bash
cd D:\Claude\ASV
python asv_console.py --sim
```

- Opens the console in Edge at **http://localhost:8791/** and auto-connects the
  simulator. (`--browser chrome` / `--browser none` to change or suppress this.)
- A **Quick Start** card appears on first launch (reopen any time with the `?`
  button). Nothing is required but Python 3 standard library — no `pip install`.
- The console always comes up **SAFE** (disarmed): telemetry flows immediately,
  but nothing is commanded until you explicitly arm.

Headless (no browser, e.g. for API/testing):

```bash
python asv_console.py --sim --browser none --port 8791
```

---

## 2. What the simulator models (`SimVcu`)

A model of the ASV + Autonomous Control Module good enough to exercise every
screen and command:

Every hull-specific number (speeds, turn rate, look-ahead, windage, energy, planning
defaults) comes from the active vessel profile, `vessels/<id>.json`; the default is the
**DriX H-8 with the EM712 gondola**. The figures quoted in the table below are the
**Z-Boat 1800 HS**'s (`zboat_1800hs`, ~1.9 m × 0.75 m, battery), unless a row says otherwise.

| Aspect | Behavior |
|---|---|
| **Position** | Starts at **≈42.1371 N, −80.0874 W** (Presque Isle Bay, Erie PA — operator-set launch point), heading 090°. Integrates lat/lon along heading at the current speed. |
| **Waypoint autonomy** | **Line-following** (look-ahead LOS ~3 m): the boat tracks the survey/transit line between waypoints (pulling out cross-track error) rather than steering point-to-point. The line is the one on the chart, straight in latitude and longitude, and she keeps to it on a leg of any length (`leg_place`, `tests/long_leg.py`). Turn rate ≤ **60°/s** (nimble small boat). It advances onto the next leg when it passes the waypoint along-track or comes within the **approach radius** (GUI "Approach m"; the vessel's own until typed — **2 m** here and on BEN, **4 m** on the DriX) — following the line to within that radius of each turn; applies live to a running sim. A station-keeping boat drifts up to the same radius (never less than 2 m) before she re-approaches. Ends per the plan's **completion** mode (stop / loiter / repeat). |
| **Completion / behaviors** | Station-keeps (holds) at the end of a Go-To / RTH / Hold / Transit / Loiter run; loops on Repeat. On **RTH** (the default) the sim HOLDS at the last waypoint and the console chains the real ENC-routed Return-to-Home — so with no console attached the boat stays safely on station instead of running home on an unrouted straight line. At a Go-To's, a Transit's or a passage arrival's end the chain waits the plan's **End wait** first (0 = none, the default). |
| **Speed** | Target set by the plan's speed key — **Low 1.5 kn / Survey 3.0 kn / High 6.0 kn** (manual: survey ≈ 2.8–3.5 kn). Accelerates at the hull's own `maneuvering.speedup` rate (1.5 kn/s in every shipped file, not yet measured; with a `top_kn`, tailing off toward it) and decelerates smoothly (≤ 1.5 kn/s) — except a commanded CUT on a hull with a measured slow-down (the DriX's `maneuvering.slowdown`), which is flown in gear: a 3.3 s dead time, then a decay toward her 3.65 kn idle (7 → 4 kn in ~43 m / 15.5 s), the same step the console's corner walk takes (`speed_step_kn` / coast.js `speedStep`). A stop stays on the ramp. |
| **Arrival radius** | From the plan, clamped 1–50 m — the vessel's own until typed (**2 m** here and on BEN, ~1 boat length; **4 m** on the DriX). The sim stores it with the plan; the leg change and the hold are the approach radius's. |
| **Environment** | **Real wind + sea state push the boat off course** (see §2a) — a steady crab plus a gust-driven wander the line-follower steers out. Pitch/roll are driven by the real sea. |
| **Battery** | Starts **26.5 V**, drains continuously — light at idle, heavier under thrust (up to ~High-speed rate). Feeds the battery gauge + alarm banding (see §5). |
| **Telemetry rate** | The Engine ticks the link at **4 Hz** and pushes state to the browser over SSE (`/events`). |

The simulator reacts to `upload / start / pause / stop / estop` exactly as the
real run-control flow will, so what you rehearse in sim is the real procedure.

### 2a. Environmental simulator (sim only)

On the first GPS fix the console locates **real-time weather** near the vessel —
the nearest **NOAA NDBC buoys** — and interpolates their **wind** (speed/direction)
and **sea state** (significant wave height / period / direction) to the boat
(inverse-distance weighted; refetched every 10 min / on a large move).

**What no buoy in reach reports is NOAA's forecast for the hour** (`wx_forecast.py`). It is
asked for the wind and for the sea separately, wherever no buoy within 120 km has reported
that one within two hours: the National Weather Service's forecast grid (about 2.5 km) near
the US coast, and elsewhere NOAA's global wind and wave models on a 0.5 degree grid, served
by PacIOOS. A forecast is always marked as one: its line under the compass rose ends `~`, the rose's
tip names whose forecast it is where a buoy's reading gives its age, and `/api/env`
gives `src: "forecast"` with who issued it. A report over two hours old stands where no
forecast can be read.

No wave forecast is taken where it would mislead. The global model's grid points are up to
55 km apart, so a wave height is used only where all four points round the vessel are water,
and a Weather Service cell published with no waves at all (a harbor) is read as not forecast,
never as flat calm. There, and on a lake, it **estimates the sea from the wind** as before;
offline it goes calm. A forecast wave period too short for a wave of that height to stand is
replaced by one estimated from the height.

**Along a passage the forecast is read ahead** (`GET /api/wx/along`): for each section, at the
time she is expected there, NOAA's wind and sea and the leeway this simulator would set her by on
each course (`leeway_en`, the function the tick itself calls). The Passage tab shows it, judges it
against the operator's **Wind limit kn** and **Sea limit m**, and charges it to the passage's fuel.
With the weather switched off (`enabled:false`) the forecast is still shown and no leeway is given,
so nothing is charged. A wind or sea set by hand is laid over every section.

`SimVcu` turns that into forces on the boat:

- **Wind** acts on the boat's projected **windage silhouette** — the effective
  cross-section it presents to the *apparent* wind (max broadside, min bow/stern-on),
  `F = ½·ρ_air·Cd·A_eff·V_rel²`.
- **Waves** add a mean **drift** (set) in the wave direction plus an oscillatory
  **yaw** at the wave period (the busy-rudder feel in a beam sea).
- Together they produce a steady **leeway** (the boat crabs — heading ≠ course made
  good) and, because the wind is **gusty**, a slowly-varying set the autopilot keeps
  chasing → a **natural slight wander**. The gusts' **size is the buoys' own**: each
  buoy's peak gust (NDBC `GST`) over its mean (`WSPD`) is blended like the wind, and
  the simulated gusts top out at that factor on the mean (up to twice it). Their
  **timing** and the slow **veer** are the sim's own, since a buoy reports only its
  period's peak; with no gust reported the sim uses a default (a peak of 1.33x the
  mean). Until 2026-10-09 every gust was the default. The effect is **moderate and capped**: the
  boat still holds the line in normal conditions and only struggles in genuinely
  rough seas.
- The **water's density** is the water's own (since 2026-10-09; it was fresh water,
  1000 kg/m³, at every port): salinity from a NOAA CO-OPS station within 25 km - or 0
  in the Great Lakes, else an estimated 35 PSU - and temperature from the nearest
  station or weather buoy, by the UNESCO EOS-80 equation. It sets the hull's drag and
  the wave drift; between fresh and salt water the wind-driven drift differs by about
  1%. The card's **Density** row says which parts were measured.
- The line follower rejects the disturbance like a real autopilot: **crab
  feedforward** (it measures its own drift — COG vs heading — and points the bow
  upwind by the drift triangle) plus a slow **cross-track integral trim**. So the
  boat *visibly crabs* but its ground track rides the line itself, not a parallel
  offset of it.

The **SOG** readout is the *true speed over ground* — it includes this set, so on a
hull commanded through the water (the small-class boat, and every hull's named low /
survey / high) it reads higher than the commanded speed with a following wind, lower
into a head wind, and stays non-zero when the boat is **paused and drifting** with the
motors off. On the DriX and BEN the whole knots are **ordered over the ground**
(2026-11-29): the simulator changes the shaft RPM so the SOG *is* the order, and the
mission card's **Shaft** row shows the RPM and her speed through the water moving
instead (`README.md`, "A speed ordered over the ground").

It's **sim only** (a real boat feels the real weather, so `RealVcu` is untouched).
On a real link the buoys and the water's density are not read at all (2026-12-06): both
monitors stop when a real link connects, and the next simulator link's first fix starts them
again. A manual override and the on/off switch are kept across it. Switching the forcing back
on (`enabled: true`) reads both at once, whatever woke them while it was off (2026-12-06). With
nothing read yet (after a real link, or at a start) the reply says `reading the nearest buoys`
until that first reading is in - `not read yet - the last read failed` if it failed - or
`environment switched off - not read` while it is off; after a port switch the old water's
reading stands until the new one lands.
The chart's compass rose shows the **wind** and the **sea**, and the Navigation card **Set / crab**, which is where the effect is
read. There is no ENV card: **disable** the forcing (deterministic clean tracking) or
**manually override** wind/sea for demos and tuning over the API — `POST /api/env`
with `enabled:false`, any of the wind/sea fields, or `auto:true` to restore live buoys.
Note: a *plausible force model, not validated seakeeping*.

---

## 3. The command flow (identical in sim and on real hardware)

The **Engine** owns the authoritative C2 state and enforces the safety gates; the
link (sim or real) only obeys. Order matters:

```
   Arm ──▶ Upload ──▶ Start ──▶ (Pause ⇄ Start) ──▶ Stop / Complete
    │                                                    │
    └────────────── Disarm / E-STOP (any time) ◀─────────┘
```

1. **Arm** — enables commanding. Refused if not connected or if E-STOP is latched.
   On arm, the console reminds you to confirm the RC **Autonomy switch (Sw A)** is
   forward (the real boat only accepts autonomy commands then).
2. **Upload** — sends the current plan (from `mission.json`: waypoints + arrival
   radius + speed + completion) to the VCU, first **routing the transit clear of ENC
   obstacles** (the approach from the boat to the first waypoint, and any transit
   between lines). Requires **armed**, no E-STOP, and ≥ 1 waypoint. A plan that
   starts more than 50 km from her is not uploaded yet: on a diesel hull Upload plans
   the way there as a **passage** and stages it, Start asks and sails it, and at the
   arrival the console uploads the plan and starts it. A battery hull is refused,
   with the reason.
3. **Start** — begins the survey/search run. Requires **armed**, a **plan uploaded**,
   no E-STOP. **Completion** (command bar) sets the end behavior: *RTH* (chain the
   ENC-routed Return-to-Home and station-keep at home — the default), *Complete* (stop),
   *Loiter* (station-keep at the last waypoint), or *Repeat* (loop the route).
   The chain is not a survey feature: a **Go-To** or **Transit** under *RTH* holds at its
   endpoint for a moment and then returns home too - or, with an **End wait** set (minutes, the
   field under End of plan; 0 or blank is none), holds there that long first. The wait is recorded
   in the plan on the console's clock (`end_wait`), carried on every state frame with
   `end_wait_min`, so a reload or a take-over keeps its end; RTH sends her sooner, Loiter keeps
   her, any new command ends it; the run note says the wait. A survey or search goes home at once.
   The plan's `reserve_pct` (5 to 50, 20 when it holds none; the Survey card's **RTH reserve %**) is
   what she is to arrive home with, percent of the tank. The state frame carries it, and the page
   works out the low-fuel return from it. A save with any other value is refused.
   The plan's `wind_limit_kn` (1 to 100) and `sea_limit_m` (0.1 to 15), the Passage tab's limits, are
   null until set. The page warns by them along a passage's forecast; the console carries them and
   commands nothing by them, and refuses a save with any other value.
   The vessel-status card's **Mission**
   block says so up front — *End mode* reads **RTH** for the whole run, and only reads it
   when the return can actually happen (a home is set, armed, no E-STOP, the run does end,
   and the route home was not refused).
4. **Pause** — holds position, keeps the next waypoint active; **Start** resumes.
5. **Stop** — aborts the run plan (reverts to the first waypoint; re-upload/Start
   to run again).
6. **E-STOP** — latches a command-side motor cut and force-disarms. The UI states
   plainly that this is **not** the true failsafe — the **RC transmitter E-stop /
   Sw A is** (see §6). Release E-STOP to arm again.

**Plan-free behaviors** (armed, no survey plan): **Go-To** (click a point → drive
there + hold), **Transit** (`TRAN`, draw a line → **Follow**), **Hold** (station-keep
here), **Return-to-Home** (drive to home + hold; home auto-set at launch or via **Set
Home**). All are routed clear of the ENC nogo model, or refuse an unreachable target.
When a route is refused, the console **names and highlights the specific
obstruction** on the chart — pulsing the offending feature red and dropping an ✕
marker at the exact blocked spot:

- **Go-To / RTH** — says whether the *target itself* sits in a nogo (e.g. "target
  sits in water shallower than 2.5 m" / "a dock / pier" / "the shoreline" / "a
  restricted area") or the target is clear but *boxed in* (the first crossing along
  the direct path is marked).
- **Survey Upload, Transit Follow, Punch Out** — when one or more legs can't be
  routed clear, each blocked leg is highlighted and the banner names the feature(s)
  it hit (e.g. *"2 transit(s) blocked by land and water shallower than 2.3 m — UPLOAD
  BLOCKED"*), so you can see exactly which obstacle stopped which leg.

**Leaving rest, she turns first.** Every one of these begun from a hold, from idle or from a
standstill - and a survey's Start, and End of plan's return home - is flown at the hold's speed
(the slowest that makes way against the set) until her bow is within 30 degrees of the course
she steers onto her first leg, then at the run's own speed. The page's speed governor does this;
the simulator only obeys the speed it is sent (`tests/start_swing.js`).

**The plan's harbor speed.** `mission.json` carries `harbor_kn` (null is off, the default; over 0
and at most 30 kn) and `harbor_m` (null is 1000; 50 to 20000 m). While a passage or its way home
is sailed, the page holds her to `harbor_kn` within `harbor_m` of each of its ports - the
departure (her position when it was planned), each fuel stop and the arrival; on a way home its
fuel stops and home. A save with either out of bounds is refused, and nothing is written
(`tests/harbor_speed.js`).

Each gate that blocks a command returns a clear reason (HTTP **409** on the API),
e.g. *"ARM before uploading a plan"*, *"add at least one waypoint first"*.

---

## 4. Autonomy & link states

Shown in the top bar and the vessel-status card:

- **safe** — connected but disarmed (default). No commands will actuate.
- **armed** — armed, no run active.
- **auto** — running an autonomous survey / search / transit.
- **hold** — station-keeping (Go-To / RTH / Hold / Transit arrived, or a Loiter run).
- **paused** — paused mid-run.
- **e-stop** — command E-STOP latched.
- **failsafe** — telemetry lost for **12 ticks (~3 s)**; the Engine auto-disarms,
  stops commanding, and surfaces the boat's own failsafe (motors 0, steering
  straight) with *"Take the RC."* — link-loss is always resolved toward safe.

Run states: `idle · running · paused · stopped · complete`.

---

## 5. Energy model (battery or diesel fuel)

The energy model comes from the **active vessel** (`power.type`), and the sim
depletes it live so you can watch the gauge band change on a long run.

**The energy override** (click the BATT/FUEL pill; it turns magenta) reports the
tank as full and stops the sim's drain. It is the console's setting and outlives the
boat it was clicked on: every new sim boat is told (Reset, Spawn here, a vessel or
port switch, a reconnect), so it stays on until the pill is clicked again. While it
is on the low-fuel monitor is off: no RTH point, no LOW FUEL alert, no automatic RTH
(2026-11-10; before that a Reset silently dropped the hold while the gauge still read
full). A stretch recorded under it reads full, with nothing used.

**Battery vessels** (`power.type: "battery"` — `zboat_1800hs`)
report a voltage that sags with load, banded from `power.battery_v`. For
`zboat_1800hs`:

| | Voltage | Meaning |
|---|---|---|
| Full (start) | **26.5 V** | ~26–27 V at rest |
| **Warn / alarm** | **23.0 V** | low-voltage alarm — bring the boat back |
| Critical | 20.0 V | approaching loss of control |
| Empty | 18.0 V | on the boat, complete failure (steering fails first); in the sim, the propulsion goes off (below) |

**Fuel vessels** (`power.type: "fuel"` — both DriX profiles and `ben_cworker4`) report
**fuel % plus live endurance (h) and range (nm)** at the current speed instead of a
voltage. The sim burns from `power.fuel`: `burn ≈ idle + (full − idle)·(v/vmax)^exp` L/h,
with warn/crit reserve bands. The DriX's blocks are the Fuel planner's measured laws
(250 L; 1.05→7.21 L/h, exp 2.77 with the EM2040 gondola; 1.05→5.96 L/h, exp 1.62 with the
EM712), where they used to reproduce Exail's published endurances. Her 24 V lithium service
battery powers hotel/payload loads only and isn't the propulsion energy source, so it isn't
modeled as the endurance limit. BEN's block is her 100 L tank (Andy's figure) and a 5.0 L/h
full-throttle burn derived from it and her 20 h of survey at 5.5 kn; her burn below full
throttle (idle 1.0 L/h, exponent 3) is still a guess.

**Run empty, the propulsion goes off** (the review of 2026-11-29). At 0 L in the tank, or
at the pack's empty voltage, the sim orders no speed: the way comes off and she drifts
with the set, and the mission status reads **OUT OF FUEL** or **BATTERY EMPTY —
propulsion off, drifting with the environment**. Until then she ran on at the full order
with nothing in her. The energy override never runs empty.

> **Caveat carried from the manual:** on the real boat, battery voltage is
> telemetered to the **RC transmitter**, and it is not yet confirmed to be on the
> VCU data link. Sim shows a live number so the gauge is exercised; on real
> hardware this reading may instead be *"battery: on RC"* until confirmed.

---

## 6. Full walkthrough — GUI (sim)

1. **Launch:** `python asv_console.py --sim`. The boat appears and starts
   reporting position/heading/speed/battery. State is **SAFE**.
2. **Plan a survey:** click **SURV**, then three points — start corner (A),
   opposite/diagonal corner (B), and a spacing/direction point (C). Parallel lines
   fill the box automatically (boustrophedon). Drag A/B/C to adjust; **Add to plan**.
   *(Or **WPT** to place individual waypoints.)*
3. **Punch Out (optional):** trim the lines to ENC-clear water; each line-to-line
   reversal becomes a smooth turn, and the lines shorten a touch to give it room.
   Every turn is built at a radius the boat can **hold** at the run speed: a plain
   **semicircle** where the spacing is at least twice that radius, otherwise a
   **teardrop** that loops at the boat's own minimum radius and swings further
   outboard. If the spacing forces teardrops the readout and banner say by how much it
   is short, how far the loops reach past the line ends, and what spacing (or speed)
   would restore a semicircle — a big ASV on tight lines is the usual cause. Where not
   even the teardrop fits clear of the keep-outs the reversal falls back to a straight
   hop and the banner flags it as **untrackable**, not merely routed. Turns also may
   not swing into a **navigation channel** the survey lines do not enter (lines drawn
   beside a channel keep their loops out of it; a survey drawn inside a channel keeps
   using it) — a refusal names and outlines the channel and quotes the standoff needed. Turn waypoints
   (reversals + arc) draw **unlabeled** — the line's own `L#` label identifies it —
   and arcs use a coarse (~3 m) point spacing, so a wide survey keeps only a handful
   of waypoints per turn.
4. **Set run params:** arrival radius, the transit speed (whole knots, the hull's own range), and **completion**
   (RTH / Complete / Loiter / Repeat; RTH is the default) in the command bar.
4b. **(Optional) Set a ROC as HOME:** open **ROC**, click **+ Shore** or **+ Ship**,
   then click the chart to place it. Set its recovery offset (range + bearing; a ship's
   is normally *relative* to its course, i.e. astern) and, for a ship, its heading and
   speed. **Confirm** it, then pick its HOME radio. A confirmed ship steams, so HOME
   becomes a **moving** point and Return-to-Home chases it — a mothership recovery,
   exercisable with no hardware. If the ship outruns the ASV the card says so: the
   closing rate is computed against the **active vessel's** top speed.
5. **Arm → Upload → Start.** Upload routes the transit to the survey clear of
   obstacles (green path). Watch the boat drive the survey, the waypoint counter
   advance (`wp x / N`), the track paint, and the battery drain.
6. **Try a behavior:** with the boat Armed, click **Go-To** and pick a point, or
   `TRAN` → draw a line → **Follow**, or **RTH** — each drives clear of the nogo and
   station-keeps at the end. No survey plan needed.
7. **Rehearse safety:** hit **Pause**/**Start**, **Stop**, and **E-STOP**; note how
   the autonomy state and banners respond. Disconnect/reconnect to see the
   **failsafe** link-loss path.

---

## 7. Full walkthrough — headless API (curl)

Every control is a POST; state is readable at `/api/state` (or streamed at
`/events`). Useful for testing without a browser. Assuming `--port 8791`:

```bash
# plan lives in mission.json (waypoints, arrival_radius_m, speed) - set it in the
# GUI, or write it directly. Then:
curl -s -X POST localhost:8791/api/cmd/arm    -H "Content-Type: application/json" -d '{"on":true}'
curl -s -X POST localhost:8791/api/cmd/upload
curl -s -X POST localhost:8791/api/cmd/start
curl -s localhost:8791/api/state | python -m json.tool     # run, autonomy, wp x/N, telemetry
curl -s -X POST localhost:8791/api/cmd/pause
curl -s -X POST localhost:8791/api/cmd/start               # resume
curl -s -X POST localhost:8791/api/cmd/stop
curl -s -X POST localhost:8791/api/cmd/estop  -H "Content-Type: application/json" -d '{"on":true}'
curl -s -X POST localhost:8791/api/cmd/estop  -H "Content-Type: application/json" -d '{"on":false}'
```

Command endpoints: `/api/connect` · `/api/disconnect` · `/api/cmd/arm` ·
`/api/cmd/upload` · `/api/cmd/start` · `/api/cmd/pause` · `/api/cmd/stop` ·
`/api/cmd/estop` · `/api/cmd/rth` · `/api/cmd/goto` · `/api/cmd/transit` ·
`/api/cmd/hold` · `/api/cmd/reapproach` · `/api/cmd/escape` · `/api/cmd/amend` ·
`/api/cmd/sethome` · `/api/cmd/approach`. The behavior commands (`goto`/`rth`/`transit`) accept an ENC-aware
`{route:[…]}` computed by the browser; `upload` accepts one too. **Every holding command
also accepts `hold_clear_m`** — the radius round the hold point the browser certified clear
of the keep-out model. The sim re-approaches DIRECT inside that disc (a chord of a clear
disc is clear); set beyond it, it takes the way off and reports `hold_wants_route`, and the
browser answers with `/api/cmd/reapproach {route, hold_clear_m}` — a routed way back that
keeps the run's behavior. With no `hold_clear_m` at all (no browser, no model) the direct
re-approach stays, as a Go-To with no route drives direct. While holding, `status` carries
`hold` (the point), `off_station_m`, `hold_clear_m` and `hold_wants_route`.

**Who gave each command, and why.** A command may carry two request headers, never in its body: `X-ASV-Src`, who
gave it - `operator` for an operator's own press, or one of the console's own: `governor` (the speed governor),
`guard` (the clearance guard's rungs), `passage` (a passage's next section), `chain` (the end-of-plan RTH), `fuel`
(the low-fuel RTH), `ais` (the way round a contact), `hold` (the hold's upkeep: its disc, the routed re-approach),
`lock` (kept for a lock transit's own orders: each leg of one is an operator's press, so none is recorded with it),
`grant` (the launch grant), `resume` (a held run handed back), `resend` (a speed sent again, its reason naming
the order it repeats) - and `X-ASV-Why`, the reason in a few words, URL-encoded. The console records them on the
command's record (`src`, `why`) and acts on neither. A command with no source, or with one that is not a lower-case
token of at most 24 characters, is recorded `src: "unknown"`: a `curl` like the ones above, or a page from before
commands carried a source. The reason is cut to 200 characters, its control characters read as spaces.

**`transit` and `rth` take an optional `note`**, display text only: it takes the place of the run note's promise at
the end of the route (`will station-keep at the end`), so a passage's section says what happens at its end - the next
section sent before she reaches it, a fuel stop, the arrival. It is cut to 200 characters; with none the run note is
the one it always was, and the route, the hold disc and the coast are the same either way.

**A hold point needs WORKING MARGIN, not merely to be outside the buffer.** The browser
sizes it from the live set: the water the drift moves the boat through while the guard is
deciding (the ladder's own `HOLD_S` budget), floored at hull scale. A target with less than
that — even one that is technically clear — is moved to the nearest berth that has it, and
where the geometry offers a choice the berth is taken DOWN-SET of the hazard, so residual
drift carries the boat off the structure and the station-keeping correction is made heading
into the set. Measured at Eastport, 2026-09-03: HOME had **1.47 m** of clear water, was not
blocked, was used as it stood, and the boat reached 1.74 m from it at 6.07 kn.

**COMING IN ON THE DRIFT.** A Go-To or Return-to-Home that ends at a berth also carries
**`coast_from_m`** — the range at which to stop the prop and let hull drag plus the set carry
her the rest of the way. The vessel then sheds way under quadratic drag (`v(x) = v0·e^(-x/Lc)`,
one length per hull) instead of the engine's flat ramp, publishes `drifting`, and hands back
to powered control at one knot. Measured on the same berth: powered arrival 4.00 kn / 2,922 J,
drift-in 0.73 kn / 97 J — a **30× cut in the energy that reaches the pier**.

**A coast that ends SHORT of the berth comes on at a walking pace, and it makes way in a set.**
She does not get the plan speed back: for the rest of the approach her speed through the water
is capped at 1 kn (`COAST_END_KN`) — or, where the set would leave her less than half a knot
made good down her course (`HOLD_MAKES_WAY_KN`), at what makes that half knot good: the
triangle an order over the ground is held by (`sog_hold_kn`: the set across her, squared up
with the set against her plus the margin), and no slower than her crab can take the set across
her off (the follower's crab stops at 64°). Dead ahead that is the set plus half a knot; in
slack water and with the set dead astern it is the 1 kn it always was. Until 2026-11-29 only
the part of the set AGAINST her counted, and on a leg ACROSS a 1 kn set all of her knot went
into the crab (measured on the EM712, a 400 m leg): 0.0 kn over the ground, bow into the set,
16 m short of the hold point for as long as the run lasted — and 2 kn across her carried her
off her line altogether. Now she makes the half knot good at 1.12 kn through the water and
arrives (`tests/coast_sim.py` 17c–17h). The price is a strong set on her QUARTER: to hold her
line there she is run faster than a walking pace — the least that holds the line — and the
set astern carries her on. 2 kn from 60° on the quarter brings her to the hold point at
1.7–1.8 kn over the ground, where the old rule never brought her there at all; and 2 kn from
30° on the quarter, which the old rule did bring in at 1.4–2.0 kn (clawing back to the point
from down-set of it), now arrives on her line at 2.2 kn.

**The set the cap reads is low-passed over 5 s (`SPENT_SET_TAU_S`), never last tick's as it
stood.** A stream does not care which way she points; WIND does — the leeway depends on her
heading — and a speed that follows the set one tick late is a tick behind the crab that
divides by it. Traced on the first cut of this rule, 35 kn on the EM712's beam: the crab's
sine read 0.918, 0.885, 0.918 ... and her bow swung 2.4° one way and 2.5° the other on
alternate ticks for as long as the cap held. Read over a few seconds, the same wind is
0.4–0.8° a tick on the suite's leg (the first cut 2.9–3.1°; the old rule 1.5–1.8°, and it
never brought her in), and in a steady stream the low-passed set is the set to the digit
(`tests/coast_sim.py` 17i, 17j).

`Lc` comes from a **measurement a mariner can take**, `maneuvering.coast` in the vessel file:
run up to `from_kn` in slack water, stop the prop, and log the distance to `to_kn`. It cannot
be derived from anything else the profiles hold — mass is absent from two of the three hulls
and prose-only in the third, and the leeway constants are lateral (used fore-and-aft they give
the DriX a 1.6 m stopping distance). **A vessel with no coast block does not coast at all**,
which is the shipped default for two of the three. The DriX's is MEASURED (2026-10-03, from her
own Aug 2026 logs: 40.3 m from 6 to 2 kn with the clutch in neutral, Lc 36.7 m) and says so in
its own `source` string. Note that this is the PROP-OUT coast: the AIS guard's slow-down to LOW is
flown in gear and is a different law (`maneuvering.slowdown`, coast.js `slowRun`), and since
2026-10-03 the sim flies it too: a commanded cut on that hull holds her speed for the dead time and
then decays toward her idle speed (`speed_step_kn`), where it used to come down on the engine's ramp
several times faster than the real boat.

**`/api/cmd/amend {route, note}`** DEVIATES A RUNNING PLAN: it replaces the unflown
remainder and keeps everything else — the flown prefix, the waypoint index, the behavior,
the run. It exists because every other commanded motion goes through `upload`, which resets
the index to zero, so the only way to change a running plan was to start it again from
waypoint one — which is why the clearance guard could only ever slow or stop. `wp_total` may
grow: a deviation that splices in a via point really does make the plan one waypoint longer.
Refused, in words, when there is no running plan to amend, when the vessel is
station-keeping, or when the route is malformed. **An amendment ends a drift-in and does not
re-arm it** — the coast runs only where the safety ladder is silent, and a hull with the prop
off cannot take a deviation at all.

**THE LOOK-AHEAD FOLLOWS THE PLAN.** The run-time ladder is now `clear → edge → slow → hold
→ helm`, and its projection walks the ROUTE from the boat's actual position and heading, at
the hull's own turn rate, with the drift added at every step. It used to extrapolate the
present ground velocity in a straight line for up to 45 s — a maneuver nobody intends to
make — while every planner here clips or routes to the buffer edge and then TURNS, so a plan
was correct precisely when it grazed the buffer and the guard alarmed 40–60 m before that
same edge. Measured at a pier, 5 m buffer, dead calm, no set at all: a correctly punched
survey line was **stopped with 33 m of its own certified water still to run**, and a routed
Go-To was held **39 m short of its own turn**. A false hold is not a harmless pause — it takes
the way off a hull the tide is already setting, and it destroys the run.

**`edge`** is the new first rung: where an entry is predicted and there is open water
alongside, the console amends the track by the smallest offset that puts the whole projected
path clear, verified by re-projecting it at a buffer LARGER than the one that triggered it
(so one answer holds instead of chattering), into water at least the buffer plus its own
margin. It goes where the trouble is — on a routed detour usually a corner two or three
waypoints ahead — and **the console may move a corner, never a destination**. Its authority
is bounded by `edgeCapM(buf)` = max(3×buffer, 15 m), which is also the per-episode budget.
Measured live at New Castle NH over 1,324 real keep-out zones, at a corner a DriX cannot turn
at: **slow → edge, moving the corner 5.0 m to starboard into 12.4 m of water**; for a hull
that can make the turn, **slow → clear**, nothing commanded at all.

**PROCEED** is the operator's override, on the guard bar. It suppresses exactly the two rungs
that impede the boat — the slow-down and the hold — and nothing else: not the alarm, not the
clearance readout, not a deviation (that IS forward progress), and not the helm. It is one
decision about one situation, recorded in the session log, and it lapses on its own three
ways: when the episode ends, when the clearance falls materially below what the operator
looked at, and the moment the situation goes in extremis.

**`/api/cmd/escape`** is the in-extremis clearance guard's OWN maneuver (the helm rung of
the run-time ladder, `static/js/guard.js`) — never the operator's, and structurally distinct
from `goto` for exactly one reason: it sets `behavior` to `"escape"`, not `"goto"`, so its
arrival can never be mistaken for an ordinary commanded run by the end-of-plan RTH chain.
A Go-To-shaped escape used to arrive, hold, and — because the operator's standing End of
Plan setting is untouched by an emergency — immediately re-fire the chained Return-to-Home,
sending the boat straight back toward whatever it had just been steered clear of (measured
live at Eastport, 2026-09-03: escape, chained RTH nine seconds later, a second escape three
seconds after that). Taking the helm is meant to buy the operator's attention: an escape
holds at the point it reaches and waits — nothing chains from it, and the operator
re-commands when ready.
Data: `/api/state` · `/events` (SSE) · `/api/mission` ·
`/api/card` (the pattern on the Survey card and its Punch Out, kept until it is in the plan) ·
`/api/enc?bbox=…` (ENC features) · `/api/chartinfo?bbox=…` (chart-source metadata:
ENC cells + zone-of-confidence polygons, for the Chart source card); both name in
`world` any chart read that is another country's, not a NOAA ENC (`enc: false`: Norway's depth data, no chart at all) ·
`/api/waterlevel` · `/api/env` (sim wind/sea +
POST override/enable/refresh) ·
`/api/wx/along?kn=…&pts=…` (NOAA's forecast along a passage: a row a place, with the leeway on
each course asked). A blocked gate returns **409** with the reason.

**Live telemetry (position, heading, SOG/COG, battery, attitude) is nested under
the `status` key of `/api/state`**, alongside the top-level C2 state
(`armed`/`run`/`behavior`/…).

**Vessel profiles:** `GET /api/vessel` returns the active vessel (full parameters
for the UI) plus the `available` list; `GET /api/vessels` returns just the list;
`POST /api/vessel {"id":"…"}` switches the active vessel — allowed only when
disarmed, not e-stopped, and idle (otherwise **409**), and it respawns the sim
boat with the new physics. A vessel switch and a port switch (`POST /api/ports`) are
each the *same* power-cycle as Reset (`Engine.power_cycle`, 2026-11-11): a fresh
`SimVcu` at the spawn, SAFE, no plan or home - Home is re-seeded at her first fix, the
ROC that owned it released and the launch grant dropped. Before, both only reconnected,
and Home stayed where the old boat had it - at the old base, after a port switch.

**Click-to-spawn:** `POST /api/cmd/spawn {"lat":…,"lon":…}` places the sim boat at a
point (**Spawn here** on the chart's right-click menu, at the point the menu was opened
over — there is no longer a toolbar button to arm first). The server
runs the *same* power-cycle as Reset with a spawn override, so a fresh `SimVcu` comes
up there — full energy, SAFE, no plan or home, and a new `boot_id`. **That id is what
drops the trail**, and the browser now tests it on *every* frame rather than once per page
load: the clear lands on the frame reporting the new boot, so a stale fix from the old
link — one arrives ~160 ms after the command, measured — is wiped instead of being joined
to the new position by a line. The boat is never teleported while live; placing it is a re-boot, which is why
a real link refuses it (**409**), as it does for a bad or out-of-range lat/lon. The
active vessel's configured spawn (`vessels/<id>.json` — Erie for `zboat_1800hs`, Lewes
for `drix08`) is untouched and comes back on the next start or vessel switch.

```bash
curl -s localhost:8791/api/vessel | python -m json.tool          # active + available
curl -s -X POST localhost:8791/api/vessel -d '{"id":"ben_cworker4"}'  # switch (must be safe/idle)
```

---

## 8. Command-line flags

| Flag | Default | Purpose |
|---|---|---|
| `--sim` | off | Auto-connect the simulator at start. |
| `--host` | `127.0.0.1` | Web UI bind address. The console opens its windows at it - at `localhost` for `127.0.0.1` and `0.0.0.0`. An address it cannot listen on stops it at the start, saying which: a name that does not resolve, or an IPv6 address (it listens on IPv4 only); an address that is not this machine's; or the port in use. |
| `--port` | `8791` | Web UI port. |
| `--view [HOST:]PORT` | off | Also serve the READ-ONLY port: the page and the state, no POST of any kind (a stop included) and no login. A bare port listens on `127.0.0.1`; `0.0.0.0:PORT` lets other PCs watch. |
| `--login` | off | Ask for the password on this port. Always on when `--host` is not this PC's own address. |
| `--set-password` | - | Set or change the password (asked twice, unseen, or one line from a pipe), keep its key in `login.json` beside the plan, and exit. |
| `--browser` | `edge` | `edge` / `chrome` / `default` / `none`. |
| `--vessel ID` | `drix08` | Active vessel profile from `vessels/<id>.json` (hull/speeds/turn/battery/…). |
| `--vcu HOST` | — | Auto-connect to a **real** VCU (serial-over-IP) instead of sim. |
| `--transport` | `tcp` | `tcp` (serial-over-IP) or `serial` (COM port) for a real VCU. |
| `--vcu-port` | `4001` | Real-VCU port. |
| `--fetch-charts "LAT,LON,RADIUS_KM"` | — | Pre-cache NOAA ENC tiles for offline use, then exit. |
| `--zooms` | `8-16` | Zoom range for `--fetch-charts`. |
| `--no-log` | off | Disable the session recorder (see §9) and `logs/console.log`, the copy of what the console's window says. Both are on by default. |
| `--no-keep-awake` | off | Do not ask Windows to keep this PC awake. By default the console holds the PC's idle timer off while she is armed or a run is in progress, and the display on while a run is, and lets go at disarm; it cannot stop the lid, the power button or the hibernate at critical battery, and says which of them apply at its start. Every console a suite starts passes this flag. |

---

## 9. Session recording

Every run — sim **or** real — is recorded to `logs/asv_<timestamp>.jsonl`, an
append-only, line-delimited JSON event stream created fresh each server launch.
It is written by a thread of the recorder's own through a bounded queue, so no
caller - the 4 Hz loop least of all - waits on the file, and it rolls into a part
each hour of the session: `asv_<timestamp>.part002.jsonl`, `part003` and on, read
back as one recording (`tests/log_writer.py`).
The built-in **playback** viewer replays it (see `README_PLAYBACK.md`). Since
2026-11-05 the file describes the whole mission, not only its motion and its
commands: which hull, which base, which build, the plan on disk, what the link was
actually given, each run's start and end, the environment, every sensor's targets,
and the 4 Hz frames round a safety event.

Each line is `{"t": epoch, "iso": "...", "kind": "...", ...}`. `iso` is the
console's local time with no offset; the `manifest` record names the zone. Because
it taps the HTTP and Engine layers (not `SimVcu`), the mechanism is identical for
the sim and a real VCU link. It is best-effort — a logging failure never disturbs
the C2 path — and line-buffered, so a crash or hard kill still leaves a complete,
valid file. A write that is refused does not end it (2026-12-12): the console
opens the file again by itself, holds what happens meanwhile and writes it late,
and marks the span with one `log_gap` record (**A gap**, below). When the file opens again it is read back, and what it did not keep of the records written before is written again (2026-12-28). Every number the console itself writes is finite: a `NaN` line is
one playback cannot read, and it skips it. A command body and a page post are
written as they arrived; a browser never sends a `NaN`, but a hand-made POST can.
`logs/` is gitignored.

**What a session writes.**

| Kind | What it is for | When it is written |
|---|---|---|
| `session_start`, `manifest`, `port`, `vessel`, `mission` | What this session IS. `manifest`: the build fingerprint and git commit (read from `.git` by file, never by running git), Python and the platform, the console's time zone and UTC offset, the mode, every parsed flag (any whose name reads as a secret left out, a URL's user:password removed), where its state lives (relative to the app, `<app>/...`, or to the home folder, `~/...`: no account name in a shared recording), the AIS and current setup, and `prev`, the recording this one continues (the newest other file of THIS console's port that served, read from its tail: did it end cleanly, was a run under way). `port`: the base's entry, where the sim spawns, the current model in force. `vessel`: the profile, a digest of its file, and what the console derived from it (minimum depth, speed steps, wind and hull areas). `mission`: the plan on disk with its revision and digest, or why it could not be read. | Once, right after `session_start`, in that order. `port` and `vessel` again on every switch; `mission` again after every wake. |
| `connect` / `disconnect` / `session_end` | Lifecycle markers that bracket each boat session. A `session_end` is the last record a session makes (only a `log_gap` may follow it), and carries a `reason` when the session did not end at Ctrl-C: `window closed`, `logoff`, `system shutdown`, or why the console never served (`port in use`, `host cannot be used`, `cannot listen`, `no password`). | As they happen. |
| `command` | One per POST the console receives (arm, upload, start/pause/stop, E-STOP, goto/hold/rth/transit, amend, re-approach, sethome, approach, connect/disconnect, mission edits, settings) with its input `body` and HTTP outcome `code` (so a rejected **409** gate is recorded too), the tab that sent it (`client`, the first 8 characters of its `X-ASV-Client` header), when it arrived (`rx_t`) and how long it took (`ms`). A `/api/cmd/*` record also says who gave the order (`src`: `operator`, one of the console's own sources, or `unknown` when the POST named none - a `curl`, an older page) and why (`why`, when the page gave a reason); any other POST carries them only when it named a source. A body's `password` is masked. The supervisor heartbeat, chart-corridor reads and the page's own event posts are not commands and are not written here. | Every POST. |
| `mission_saved` | A saved plan's new revision and digest, and how many waypoints, lines and surveys it holds. The body is in the command. | After every successful `/api/mission` save. |
| `plan_loaded` | What the link was actually GIVEN: the route (to 6 dp, with its digest; a route over 5,000 points by its digest and length only), the arrival and approach radii, the speed, the completion, the hold disc, staged or not, and the `run_seq` in force when it was loaded (an upload is flown by the next run: Start begins it). It covers the routes the console builds itself, which no command body carries: an upload from the saved plan, a hold at her fix, a direct Go-To or RTH, the escape, an amend's splice. An RTH chase's re-target is `behavior: rth_chase`. | On every upload, route and amend; a chase's re-target at most every 10 s. |
| `run_start` / `run_end` | Each run with a start and an end: `run_id` (`<session>:<run_seq>`), behavior, completion, speed, vessel; at the end the state it reached (or `superseded` by the next commanded motion, or `session_end`), the duration, the distance sailed, the waypoint reached and the energy used; and `guard_s`, the run's seconds by the clearance guard's rung (`off`, `blind`, `clear`, `slow`, `hold`, `edge`, `helm`) as the supervising tab posted it, with `unreported` for time no tab reported: no tab holding the post, the holder silent past `SUPERVISOR_STALE_S` (10 s), a holder that has posted this console no rung, or more than 5 s between two frames (the console itself was not running). Only the rungs with time, to 0.1 s; together they make the duration. A change is counted from when the console receives it, under about a second late (up to about 2 s for one the page held back under its 500 ms rule). `blind` is what the guard reads while she lies stopped, so a run that ends in a long hold reports blind time, and a run driven with no chart page open is all `unreported`: neither is a fault. `guard_s` is absent when its count failed, and in a recording made before it. A late frame of an earlier `run_seq` neither ends the run nor opens one again. | When a run begins and when it ends, from the Engine, page or no page. |
| `state` | A full snapshot of what the browser sees over SSE, less the four environment blocks (the `env` stream carries them). | On every salient transition (armed/run/behavior/link/note/wp…) and at least every 10 s. |
| `telemetry` | A slim motion sample: position, heading, COG, SOG, the speed key and target, battery or fuel, holding, laps, the set applied (`env_set_kn` / `env_set_deg` and its source), crab, pitch, roll, the rudder angle (`rudder_deg`, + to starboard), distance off station, drifting, and in the sim `forcing` (the wind as applied, the leeway and the stream apart, the sea, the water density). A field the link does not report is left out. | ~1 Hz between snapshots. |
| `env` | The environment: the `env` (wind and sea), `water`, `current` and `density` blocks; each nearby NDBC buoy's own row (wind, gust, sea, pressure, air and water temperature, dew point, visibility, each with its own time); and where the tide and current stations are. Every record carries all four blocks; `changed` names the ones that changed; `full` marks the forced write at start and after a wake. A current recomputed with the same answer writes its block alone (`resampled`) every 60 s, so its age is said again. | On a change of VALUE, looked at no more than once a second. Ages, fetch stamps and page links are not values; a monitor error is. In full at the first snapshot after start and after every wake. |
| `targets` / `track_info` | Every registered target sensor's picture round the boat, written by the console whether or not a page is open. Built in: `ais` (the AIS service's contacts within the display range — a passage's widened range while a chart page polls with it, and for 30 s after — or the whole lake on a Great Lake, plus any test contacts) and `roc` (the ROC set). `targets` carries the sensor's health, its `area` (for `ais` that holds `heard`: whether any vessel has reported within 10 nm of the boat in the last 15 minutes while a feed was hearing, its `unheard` true, false, or null where that is not known), the ids it holds sorted by range from the boat (no cap), the rows that changed (`id`, the report time `obs_t`, lat, lon, sog, cog, hdg, nav; a heading not reported is null, never 0) and who is `gone`. `track_info` carries each track's particulars: name, class, feed, size, and the rest of what the sensor serves. A new sensor is one `register_target_sensor` call. | Each sensor every 10 s. A row when a track first appears, when it moves, when its report is 60 s past the last row, and on a keyframe (every 10 minutes, and the first record after start and after every wake). A sensor holding nothing writes on a change and on a 60 s heartbeat. `track_info` on first sight, on a change, and for every track after a wake. |
| `incident` | The 4 Hz frames round a safety event, in one record: `cols` names each frame's fields (time, position, heading, COG, SOG, waypoint, run, autonomy, behavior, set, hold, speed, avoiding), `frames` holds the 60 s before and the 30 s after the last trigger inside it (at most 120 s after the first), `triggers` what fired, and `cut` when the log going quiet closed it early. A trigger is an E-STOP, autonomy going to failsafe or e-stop, a telemetry loop fault, a supervisor stand-down, or one of the page's own events: `avoiding`, `ais_avoid`, `ais_around`, `guard_override`, `guard_low`, `hold_disc`, and a `berth_grant` whose guard took the helm. A trigger inside an open window joins it and extends it. After a wake the first frame seeds the edges: a state that arose while quiet fires nothing. | 30 s after the last trigger (at most 120 s after the first); a window still open at session end, or when the log goes quiet, is written as it stands. |
| `client:<kind>` | What only the page knows, posted to `/api/logevent` and written once, with `_tab` (the posting tab, as `client` above): the nogo readout, History rows, the guard bar's rung and reason (`guard`), the run's activity, the LINES table every 30 s while running and at the run's end (`lines`, `survey_lines`; each row with `done`, the share of its coverage actually run), and page stalls and sleeps (with `role`: the chart window or the controls window), and each read of the chart image along a way (`route_ink`, `plan_ink`: the stretches asked, `read`; those read, `got`; those not, `unread`, past the 16-stretch cap, `left`, or the 30 s budget, `budget`). From the SUPERVISING tab only, each on its own change: `model` (the keep-out model's identity: band, box, depth floor, buffer, the enforce toggles, the water level it was built at, its counts, whether its read landed whole, `read`, and the chart features it holds, `n_features`), `chart_ink` (the structures read off the chart image, and `folded`: whether the model took them in; `refused`, the latest words of water asked for and not read, and `unread`, every such stretch with its box and words), `ais_model` (the AIS keep-outs the guard was handed, each ring in lat/lon; each post names every contact held, `ids`, and carries only the contacts that changed — a ring when she joined or her keep-out moved, at most every 10 s — with a keyframe, `key`, of every ring every 10 minutes and at every wake; each contact carries `placed`, whether the guard can place her, and `obs_t`, her fix's epoch from the traffic service - never an age, which a change-only record would freeze - and each post `unplaced`, how many of its keep-outs are not placed) and `guard_level` (the guard's rung, keyed on the contact by her MMSI, at most twice a second; said again, unchanged, by a tab that takes the post, and with the page's other change-only records after a wake, after a gap that lost records and on a new console boot id (a console started again begins a new file); the console totals it into `run_end`'s `guard_s`, and remembers it while the recording is quiet without writing it). A passage's own records: `passage_plan` (its chart read and its plan), `passage_preread`, `passage_sail`, `passage_section` (each section sent, `k` counted from 0, and the water it was planned at), `passage_<state>` on each change of its state, `passage_breakoff`, `passage_rejoin`, `passage_continue`, `passage_divert`, `passage_drop` and `passage_rth` (the way home along it); and, from the supervising tab every 5 minutes and at the first tick in each new section, while she sails a section under way and the passage owns the route, `passage_progress`: the section (`sec`, from 0 as `k` is; `sent`; `n`), `way` (`home` or `passage`), the distances (`total_m`; `left_m`, the route aboard and the sections not sent; `made_m`; to the next port, `port_m`, `port`), her speed over the ground and made good since the last record of the same send (`sog_kn`, `made_kn`, null on the first), the plan's speed and an ETA at each, the fuel aboard, what she reaches the next port with and whether that is enough by the rule Continue refuses on (`fuel`, `fuel_port`, `fuel_ok`, null with no reading; `override` when judged from a full tank), what the forecast held for the passage charged that way (`fuel_wind`), the card's figure for the route aboard (`fuel_route_end`) and `text`, the line the card showed; with no fix of her own the distances and ETAs are null; and `passage_wx`, each read of the forecast along a passage (`when`: plan or under way): the sections read and late, the strongest wind and highest sea and their sections, the limits and what is above them (`over`), what each leg was charged (`fuel_wind`) and `text`, with `why` where the read failed; each question put to the operator (`sail`, `continue`: `asked`, and his answer, `sailed`); each banner under way (`ahead`); and, once her first section is sent, the forecast she sailed on (`sailed`), written after the command because a quiet recorder keeps nothing the page posts before it. | On change, or on the slow tick named. |
| `log_gap` | A span the file could not be written: `from` and `to`, `why` (the system's error, the file's path left out), `held` (records kept in memory and written late - they stand BEFORE this record, each with the time it was made), `lost` and `lost_kinds` (records the hold had no room for, counted by kind), `lost_from` / `lost_to`, `tries`, and `last_t`, the time of the last record written before the gap (null when the file could not be opened at startup). And what reading the file back found: `again` (records written before the gap that the file had not kept, written again ahead of the held ones), `again_from` / `again_to` (when the first and the last of them were made), `unread` (how many of them came out of a closed part that could not be read: those may be in the recording twice), `gone` (written before the gap, not in the file and no longer kept to write again: they are in `lost` and `lost_kinds` too), `gone_from` / `gone_to`, and `ended` (true when the session's own end is among the lines the gap's catching up put in the file). | Once, when the file is back and the held records are written. |
| `host_gap` | The console's PC slept, or the console did not run: `from` and `to` (the wall clock at the watch's last pass before and its first after), `asleep_s` (how long, to 0.1 s), `how` (`suspend`: two clocks, one counting the time asleep and one not, half a second or more apart; `wall`: with no such pair, the wall clock 30 s or more ahead of the monotonic one - probably a sleep; `stall`: a pass 30 s or more late with the clocks agreeing), and `armed`, `run`, `behavior` as she was before it. | Once a gap, at the first pass after it. Recorded while the log is quiet too. |
| `host_power` | The PC's power: `ac` (true, false, or null when Windows cannot tell), `battery_pct` (0-100 or null), `charging`, `saver`, `left_s`, `no_battery`, and `why` - `start`, `source` (onto mains or battery, or no longer readable), `critical` and `low` (entering Windows' own levels), `saver`. Windows only. | At the start, then at most one a pass on a change, in that order. |
| `host_awake` | What the console holds the PC awake for: `held` (the system), `display`, and `why` - `armed`, `run`, `run over`, `disarmed`, `stopping` (let go as the console stops), `refused` (Windows answered 0; `held` and `display` are then what is still in force), `off` (`--no-keep-awake`, once at the start, on any system). The rest on Windows only. | On each change of what is held. |
| `host_load` | The console's minute: `span_s` (the span it really covers), `ticks` of the 4 Hz loop, `late` (a gap past 1.5 periods), `gap_ms_mean` / `gap_ms_worst`, `work_ms_mean` / `work_ms_worst` (each tick's own work), `clamped` (a gap past the 1 s clamp: simulated time lost), `cpu_s` / `cpu_pct` (this process, of one core: the AIS service and the browser are not in it), `pc_cpu_pct` (the whole PC: Windows' busy share over the minute, elsewhere the load average per core; null where neither can be read), `threads`, `sse` (windows streaming) and `sse_dropped` (frames a slow window was not given). A mean or worst with nothing to measure is null. | Once a minute while recording; a ROUTINE record, so not while quiet. |
| `client:perf` | The page's minute, from every chart window on the control port: `span_s`, `frames` and `frame_ms_mean` / `frame_ms_worst` (handling each frame), `render_n` and `render_ms_mean` / `render_ms_worst` (each redraw), `long_n`, `long_ms` and `long_worst_ms` (the long tasks the browser reports), `heap_mb`, `lag_ms_min` / `lag_ms_max` (this PC's clock less the frame's `server_t`: exact on the console's own PC), `timer_gap_ms_worst` (the stall timer's worst gap), `hidden_s`, `role`, `sup` (whether it supervises) and `track` (the trail's length). A figure the browser does not offer (the long tasks and the heap are Chromium's) is null, never 0. | Once a minute (a hidden tab's timer runs about once a minute, and later); not while quiet. |
| `loop_stall` / `loop_stall_end` | One pass of the console's 4 Hz loop did not end: `s` (the seconds it had been in flight), `in` (the call the loop's thread stood in, as `function (file:line)`) and `where` (that call and the calls that led to it, innermost first, 12 at most, no folder named). Then `s`, the seconds the whole pass took. | `loop_stall` once a pass has been seen in flight for 2 s, while it is still in flight; `loop_stall_end` when it ends. |
| `build_unread` / `build_read` / `build_look_slow` | The console's own program files. `build_unread`: `why` they could not be read (the system's error, the path left out); the state's `build_on_disk` is then the last version read, and the state carries `build_unread` (`since`, `why`). `build_read`: `after_s` and `on_disk`, the version read. `build_look_slow`: a look at the files that took 2 s or more, `s` and `read` (whether it read them). | `build_unread` once each time the files go out of reach, `build_read` when they are read again, `build_look_slow` when the look ends. |
| `log_quiet` / `log_resume`, `supervisor_*`, `storage_*`, `loop_fault`, `spawn` … | The console's own events. | As they happen. |

**Quiet.** When the sim boat has sat home and idle for 10 minutes, the console
writes `log_quiet` and stops the ROUTINE records — `state`, `telemetry`, `env`,
`targets`, `track_info`, `incident`, `host_load` and the page's `client:*` — until a mission is
planned or saved or the boat is commanded (`log_resume`). The lifecycle records
still land: commands, the session's description, `plan_loaded`, a run's end. A
reader may start at `log_resume`: the next snapshot is full, the environment is
written in full, each sensor's first record is a keyframe with every track's
particulars, the plan on disk is written again, and the page posts what it holds
again. It is the file that stops, never the simulation.

**A gap.** When a write is refused — the drive gone, the folder gone, the PC
asleep with the file open on a removable drive — the recorder tries the same file
again on a thread of its own: at once, then after 1, 2, 5 and 10 s, then every
30 s. Every record made meanwhile is held in memory, in order, and written when
the file opens, so the file stays in time order and a short gap loses nothing.
The hold is about 8 MB of records; past it the samples (`state`, `telemetry`,
`env`, `targets`, `track_info`, and the minute's load, `host_load` and `client:perf`) are lost and counted, and events — commands, the
page's records, a run's start and end — are held for 2 MB more. After a gap that
lost records the next snapshot is full, the environment is written in full, each
sensor's next record is a keyframe and the plan on disk is written again, as
after `log_resume`: a reader may start after the hole. A file that cannot be
opened at startup is the same gap, and the session's head is the first thing in
the file when it opens. A session that ends in a gap its close can still write
ends `session_end`, `log_gap` — the gap's record follows the late ones — and
counts as ended with a close. **What the file did not keep.** A write returns
once the system has the line, and a drive that drops out loses what the system
had not yet put on it. So the recorder remembers the lines it has written (whole
for the newest 2 MB, then by a fingerprint, 8,192 lines in all), and when the
file opens again it reads the file back from its end before it adds anything:
every line after the last one the file really holds is written again, ahead of
the held ones, and a line no longer kept whole is counted lost and `gone`. A
file that cannot be read back is not added to, and is tried again. Where a
refused line reached the drive and lines were written again after it, a
session's end can stand before them: the gap's record says `ended`. `/api/state` carries the recorder's own account as
`log_state` — `on`, `wanted`, `fault` (`since`, `why`, `held`, `lost`,
`lost_events`, `tries`, `gone`, `gone_events`), `gaps`, `lost`, and `last_gap`
(`from`, `to`, `why`, `lost`, `held`, `again`, `gone`) and `prev` when there is
one — and the page shows NOT RECORDING while a fault stands. `prev` is the
recording before this one when it ended without a `session_end`: the console
says so once on its own window at startup. Closing the console's window ends
the session as Ctrl-C does, with its `session_end`; a start that never served
is not a recording before this one.

**The console's PC.** `/api/state` also carries `host`, the PC the console runs
on as its watch reads it once a second - `awake` (`held`, `idle`, `off`,
`unavailable`, `refused` or `dead`), `display`, `power` (the fields of
`host_power` but `why`, or null), `sleeps_on` (`lid`, `power button`, both,
none, or null when it could not be read), `asleep` (the last gap: `from`, `to`,
`s`, `how`) and `gaps` - or null where the console keeps no watch. The address
the link was connected to, which was the frame's `host`, is `link_host`. In a
recording made before, a state record's `host` is that address, a string or
null: a reader takes a `host` that is not an object as no block. Its records,
`host_gap`, `host_power` and `host_awake`, are in the table above.

**What is NOT recorded.**

- **A real link's wind, sea and density.** The console has no such feed on a real
  link (those blocks read off), and `forcing` is the sim's alone. The water level
  and the current are recorded in both modes. No buoy row is recorded on a real link
  either (2026-12-06): a console that had flown the simulator first used to go on
  reading the buoys at the simulator's last position and writing their rows.
- **Raw AIS reports.** The record holds the AIS service's merged picture round the
  boat, asked every 10 s, not the position reports or the feed's static reports
  themselves. A contact the service holds with no position yet (heard only by a
  static report) is not in it; her particulars are recorded once they reach a
  contact that has one. Only the display range is asked (a passage's widened range while a chart page
  polls with it): a contact beyond it is not recorded.
- **The charted keep-out zones themselves.** `client:model` records the model's
  identity, not its polygons. The chart ink and the AIS keep-out rings are recorded.
- **Anything no page posted.** The page's streams need an open console page, and
  the four model streams the supervising one. With none open there are none.
- **Secrets the console knows by name.** A command body's `password` is masked.
  The AIS key and the feeds' notes are left out of every record. A ROC's GPS
  host and port are left out of the `targets` stream, not out of the file: a
  full `state` snapshot carries the ROC set with its `gps` block, as it always
  has, and the command that attached the feed carries them in its body. The manifest's copy of the flags leaves out any flag whose name
  reads as a secret (a name filter, not a whitelist), and its AIS URL is written
  without its user:password. The command line in `session_start` is redacted by
  the same rule: a secret-named flag's value is `<redacted>`, and a URL's
  user:password is removed. `/api/logs` serves no command line (an older
  recording carries its own raw). A credential under a flag name the filter does
  not catch is still in the file: keep credentials off the command line.

**The console's own lines are not the recording.** Everything the console prints on its
window also goes to `logs/console.log` - each line with its date and time to the millisecond
and the console's port, the lines of each start under one header line (pid, port, session,
build, git head) - so what it said is still there when the window has closed. It is written
by a thread of its own once a second, opened and closed for each batch; a print never waits
on it, and a batch the file refuses is held (to 2000 lines, the oldest dropped and counted)
and written once it can. At a start a file over 5 MB becomes `console.log.1`. A hard kill
can lose the last second; output written below Python is not caught. It holds full paths,
so it is not served and is not sent with a recording without reading it first. The traffic
service writes `logs/ais_service.log` and each simulated ROC GPS `logs/gps_sim_<roc>.log`,
each line with its time, opened and closed for each line; the console writes one line in the
service's log before each start, saying why.

Inspect the latest recording (kinds histogram):

```bash
python -c "import json,collections,glob; f=sorted(glob.glob('logs/*.jsonl'))[-1]; \
c=collections.Counter(json.loads(l)['kind'] for l in open(f,encoding='utf-8')); \
print(f, dict(c))"            # the newest PART of the newest session
```

**Playback.** These recordings are replayed by the built-in **playback viewer** at
**`/playback`** (link in the live console's top bar) — the boat drives her track
on the chart among every sensor's targets, commands and transitions scroll on a
timeline, and the Session, Vessel, Mission, Environment, Runs, Lines, Targets and
History cards read the record at the cursor, with play/pause, speed and a
scrubber; read-only. See **`README_PLAYBACK.md`**.

---

## 10. What sim mode does NOT do (honest boundaries)

- **It is not the real VCU protocol.** `SimVcu` is a plausible model, not the
  serial control link wire format. The real link (`RealVcu`) is a Phase-0 stub: it
  opens the transport but **refuses every command** (raising an error rather than
  sending an uncertain frame) until the protocol is captured from a live ASV
  Control ↔ boat session (see `PLAN.md` §8).
- **No live manual driving.** The console is autonomous-only by design; live
  manual control stays on the **RC transmitter** (the RC remains master).
- **ENC routing is a planning aid, not certified.** Behaviors route clear of
  *charted* ENC obstacles; ENC scale/currency varies and there may be uncharted
  hazards, so the operator still verifies the routed path (and the Start confirm
  asks). With no ENC coverage the console routes direct and warns.
- **The RC is the true failsafe.** Sim's E-STOP and link-loss handling are honest
  rehearsals, but on the water the RC transmitter's E-stop and Sw A are the
  authoritative safety controls — never the browser.

---

See **`README.md`** for the overall project, **`README_PLAYBACK.md`** for the
session-playback viewer, **`PLAN.md`** for phasing and the protocol-capture plan,
and **`CLAUDE.md`** for implementation notes.
