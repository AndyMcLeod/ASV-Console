// Build: ASV Simulator - Operations Manual (operators)
//
// GENERATED - edit this script and rebuild; never hand-edit the docx.
//   cd tools && npm install && node build_ops_manual.js
// Writes ../docs/asv-simulator-operations-manual.docx (path is script-relative).
//
// AUDIENCE: the person at the console with a vessel in the water. It answers "what do I
// press, what will happen, and how do I know it worked" - not "how is it built", which is
// the technical manual's job. Where the two overlap, this one states the OPERATIONAL
// consequence and leaves the mechanism to the other.
//
// BRAND-FREE BY RULE - see docx_kit.js.
const { P, H1, H2, H3, H4, B, B2, STEPS, CODE, TBL, SP, NOTE, FIG, TITLE, write } = require("./docx_kit");

const c = [];

c.push(TITLE("ASV Simulator"));
c.push(P("Operations Manual — planning, commanding and monitoring an autonomous surface vessel", { size: 24, color: "2e5f8a" }));
c.push(P("For the operator at the console. Covers the safety model, the display, chart awareness, every commanded behavior, survey and search planning, mission execution, contingencies, and session review. The console drives a simulated vessel and a real one identically, so everything here applies to both — the differences are called out where they exist.", { italics: true }));
c.push(SP());

c.push(H1("Contents"));
[
  "1  Before you start — what this console is, and is not",
  "2  The safety model",
  "3  Starting the console",
  "4  Reading the display",
  "5  Choosing the vessel",
  "6  Chart awareness and the keep-out model",
  "7  Environment, tide and the water level",
  "8  Direct behaviors — Go-To, Transit, Hold, Return-to-Home, Set Home",
  "9  Planning a survey",
  "10  Search patterns",
  "11  Running a mission",
  "12  Remote Operations Centers and a moving HOME",
  "13  Contingencies — what goes wrong and what to do",
  "14  Session recording and playback",
  "15  Working across your screens",
  "16  Checklists and quick reference",
  "17  Glossary",
].forEach(t => c.push(B(t)));

// 1 ---------------------------------------------------------------------------
c.push(H1("1  Before you start — what this console is, and is not"));
c.push(P("This is a SHORE STATION. It plans work, sends commanded motion to the vessel, and shows you what the vessel reports back. It is deliberately ADDITIVE to the vessel's own control chain: it cannot touch the radio-control transmitter's autonomy switch, it cannot override the vessel's own emergency stop, and it never assumes command it has not been explicitly given."));
c.push(P("It also drives a full simulator of the same vessel. The simulated vessel follows waypoints with the same guidance law, drains the same energy model, and is pushed off track by real wind and wave observations — so a mission can be rehearsed end to end, against the real chart of the real operating area, before anything gets wet. Everything in this manual works the same way in both modes. Three controls are simulator-only and are marked as such."));
c.push(H2("1.1  What the console will not do for you"));
c.push(B("It will not decide that a plan is SAFE. It routes clear of what the chart knows about and - at Punch Out, best-effort, when the AIS feed is fresh - of the vessels not under way at that moment. The chart still does not know about the workboat that moors there five minutes after you punch."));
c.push(B("It will not act on a chart it does not have. With no chart coverage it says so, plainly, and drives direct — see 13.4."));
c.push(B("It will not recover the vessel for you if the radio link fails. It stops commanding and surfaces the vessel's own failsafe. The transmitter is the recovery tool."));
c.push(B("It will not guess. Every refusal names its reason and highlights the offending feature on the chart. A refusal is information, not an obstacle to work around."));
c.push(NOTE("CAUTION", "Nothing in this manual replaces a competent operator watching the vessel. Charted data is a planning aid with a known confidence (6.3) and a known age. Keep eyes on the water."));

// 2 ---------------------------------------------------------------------------
c.push(H1("2  The safety model"));
c.push(P("Five rules govern everything the console can do. They are not configurable, and no procedure in this manual asks you to work around them."));
c.push(H2("2.1  The transmitter is master"));
c.push(P("The radio-control transmitter holds the autonomy switch and the true emergency stop. The console is downstream of both. If the transmitter takes manual control, commanded motion stops mattering; if the transmitter's emergency stop is used, the vessel stops regardless of anything on screen. The console's own E-STOP is a COMMAND-SIDE cut — it is genuinely useful and it is not the last line of defense."));
c.push(H2("2.2  The console comes up SAFE"));
c.push(P("On connection the console is read-only and DISARMED. It shows position, heading, speed, energy and link state, and it will not actuate anything. The autonomy pill reads SAFE."));
c.push(P("Every command that could move the vessel is gated behind an explicit ARM. Arming is a deliberate act: before it takes effect it asks you to confirm that the transmitter's autonomy switch is forward and that an operator is holding the transmitter."));
c.push(H3("2.2.1  Arming and disarming the console"));
c.push(P("Before you command any motion:"));
c.push(STEPS([
  "Check the top status bar (4.2): the link is up and no E-STOP is latched. `Arm` is grayed until both are true.",
  "Press `Arm` on the command bar at the bottom of the chart.",
  "Read the confirmation. Confirm only when the transmitter's autonomy switch is forward and an operator is holding the transmitter.",
  "Check the autonomy pill: it reads ARMED, and the button now reads `Disarm`.",
  "When you are done commanding, press `Disarm`: the pill returns to SAFE.",
]));
c.push(H2("2.3  Link loss resolves toward safe"));
c.push(P("If telemetry stops arriving for roughly three seconds the console auto-disarms, stops commanding, and reports the vessel's own failsafe behavior — motors to zero, steering straight. It NEVER auto-resumes when the link returns. Recovering an autonomous run after a dropout is an operator decision, taken with eyes on the vessel."));
c.push(P("**While the link is down** the autonomy pill reads FAILSAFE, the link dot is red and the text beside it ends in `lost`. ARM, UPLOAD, START and every motion are refused with LINK LOST: no frame from the vessel - nothing is commanded until one is seen. When frames return the text ends in `ok` and the pill reads SAFE: she stays disarmed, and the run she was on stays stopped. To pick it up again, see 13.1.1."));
c.push(H2("2.4  A refusal is a result"));
c.push(P("When a commanded motion cannot be planned clear of the keep-out model, the console refuses it, names the reason in plain language, and pulses the offending feature on the chart with a cross. It does not silently plan something else, and it does not quietly degrade to a straight line without saying so. If you see a refusal, the answer is to change the plan, relax a keep-out deliberately, or accept manual control — not to retry until it takes."));
c.push(TBL(["Safety state", "What it means", "How you leave it"], [
  ["`safe`", "Connected, disarmed. Nothing will actuate.", "Arm"],
  ["`armed`", "Commanding enabled, no run active.", "Command a behavior, or disarm"],
  ["`auto`", "Running an autonomous survey / search / transit.", "Pause, Stop, or let it finish"],
  ["`hold`", "Station-keeping — arrived at a point, or a loiter.", "Command something else"],
  ["`paused`", "Mid-run, holding the next waypoint.", "Start resumes; Stop aborts"],
  ["`paused` STOOD DOWN", "The console paused her ITSELF, because no browser tab was supervising an armed, running boat (section 15.2). The plan and her place in it are held, and a standing SUPERVISION LOST alert on the chart says when and why.", "Look at the water, then Continue - that is the only Start that releases it. Stop aborts"],
  ["`e-stop`", "Command-side motor cut latched, force-disarmed. It latches on the console even when the vessel does not take the command - the note then says so - and a release the vessel does not take leaves it latched.", "Clear E-STOP, then re-arm; if the vessel did not take it, use the transmitter"],
  ["`failsafe`", "Telemetry lost ~3 s. Auto-disarmed, vessel failsafe surfaced.", "Take the transmitter"],
], [1500, 5560, 2300]));
c.push(H2("2.5  An unwatched boat does not keep running"));
c.push(P("The clearance guard, the speed governor and the answer to AIS traffic all run in the chart window, not in the console process. So a browser window that has died is not a cosmetic loss: nothing is judging the water. "));
c.push(P("If no browser tab reports for forty-five seconds while she is armed and running, the console takes the way off itself and holds the plan where it is, and says why on the chart. It does not resume when a window comes back — you do, when you have looked at the water. Section 15.2 has the detail, including how to change the timer or turn it off for a particular hull, and why the console pauses her rather than commanding her to station-keep."));

// 3 ---------------------------------------------------------------------------
c.push(H1("3  Starting the console"));
c.push(H2("3.1  Launching"));
c.push(CODE([
  "python asv_console.py --sim                 # simulator, opens a browser",
  "python asv_console.py --sim --single-window # simulator, one window only",
  "python asv_console.py --vcu <host>          # a real vessel over the control link",
  "python asv_console.py --sim --vessel <id>   # start on a specific vessel profile",
  "python asv_console.py --sim --browser none  # headless (testing)",
]));
c.push(P("The console serves its interface on a local web port and opens it for you. By default it opens TWO windows, a chart window and a controls window, covered in section 15."));
c.push(P("The official NOAA pages for the water-level station and the weather buoy nearest the vessel, and for the water current the console is using, are not opened for you: each is one click on the ⏏ Tide, ⏏ Weather or ⏏ Current pill on the top bar (section 15.3). `--single-window` keeps the console itself in one window; `--no-tide-window` and `--no-weather-window` withdraw the tide and weather pills."));
c.push(H3("3.1.1  Starting the console for the first time"));
c.push(STEPS([
  "In the console's folder, run `python asv_console.py --sim` for the simulator, or `python asv_console.py --vcu <host>` for a real vessel. Python 3 and its standard library are all it needs.",
  "The browser opens on the console: a chart window, and a second CONTROLS window. Drag the controls window to another screen if you have one (section 15), or start with `--single-window` to keep everything together.",
  "Press the lit `?` button at the lower left for the Quick Start on one page (3.3).",
  "Check the top status bar (4.2): the link dot and text, and the autonomy pill reading SAFE (2.2).",
  "Choose the operating port and the vessel on the top bar if they are not the ones you want (4.2, 5).",
  "Wait for the vessel-status card's Nogo row to report the zone count, or `clear — none charted`, and the depth floor (6.2.1). Do not plan until it has: the chart and its keep-out model are still loading.",
]));
c.push(H2("3.2  Useful start-up options"));
c.push(TBL(["Option", "Effect"], [
  ["`--vessel <id>`", "Start on a named vessel profile instead of the default.\n\nIf the default vessel's own file does not load, the console names the file and the field at fault, lists the vessels that do load, and stops. Start it with `--vessel` naming one of those to run on that hull meanwhile, and do not switch to the default until its file is fixed (5)."],
  ["`--port <n>`", "Serve the interface on a different port"],
  ["`--host <address>`", "The address the console serves on and opens its windows at: by default `127.0.0.1`, which it opens as `localhost` (15.2.5). An address it cannot listen on stops it at the start, saying which: a name that does not resolve, an IPv6 address (it listens on IPv4 only), an address that is not this computer's, or a port already in use. An address other PCs reach makes it ask for the password (15.6), and it does not start that way until one is set."],
  ["`--view <[host:]port>`", "Also serve the READ-ONLY port, on a port of its own: the chart and the cards, no command of any kind and no password (15.6). A bare port is for this computer alone; `0.0.0.0:<port>` lets every PC on its networks watch."],
  ["`--login`", "Ask for the password on the console's own address too (15.6). Any other `--host` asks for it anyway."],
  ["`--set-password`", "Set or change the console's password, then exit (15.6). It is asked twice and not shown."],
  ["`--single-window`", "Do not open the separate controls window"],
  ["`--browser <name>`", "Which browser the console opens its windows in: `edge` (the default), `chrome`, `default` (the computer's own) or `none` (it opens nothing; open the address it prints yourself)"],
  ["`--ais-radius-km <n>`", "Where the AIS card's range opens, in km (default 9.26, which the card shows as 5 nm); change it live on the card. The area the service subscribes to is `--ais-collect-km` (default 150): widen that where receiver coverage is sparse"],
  ["`--no-ais-service`", "Do not start the traffic provider"],
  ["`--ais <url>`", "Where the console asks for traffic: by default `http://127.0.0.1:8788`, the service it starts for itself. With `--no-ais-service`, give the address of one you run yourself"],
  ["`--ais-source <list>`", "The traffic sources, as a comma list: `auto` (the default), `aisstream`, `digitraffic`, `aishub`, `nmea`, `opencpn`. Every source named is merged into the one picture (6.5.3). `auto` is aisstream where a key for it is set up, else digitraffic, with aishub added where its user is set up; it never adds a local receiver"],
  ["`--ais-nmea <proto[:host]:port>`", "A local receiver's NMEA feed: `udp:10110` listens on UDP port 10110, `tcp:<host>:<port>` connects to a stream served there. Give it once for each receiver. Naming one adds `nmea` to the sources by itself"],
  ["`--ais-opencpn <[host:]port>`", "Read the traffic OpenCPN relays, from its TCP output at this port (host 127.0.0.1 unless you give one). Naming it adds `opencpn` to the sources by itself; `--ais-source auto,opencpn` without it reads 127.0.0.1:10110"],
  ["`--no-log`", "Do not record the session, and do not keep what the console's window says (console.log, 14.3.1)"],
  ["`--no-keep-awake`", "Do not keep this PC awake. Without it, the console asks Windows to hold off the PC's own sleep while she is armed or a run is in progress, and lets go when she is disarmed (13.8.3). With it, the PC may sleep on its idle timer in the middle of a mission: the console says so at the start, and each time she is armed."],
  ["`--state-dir <folder>`", "Keep the plan, settings and session logs in another folder instead of beside the program. The test suites use this so they never touch your own files."],
  ["`--mission <file>`", "Keep the PLAN in this file instead of mission.json (its backups beside it), and everything else where it would be. It wins over --state-dir for the plan alone: a second console on a copy of a plan, or a rehearsal on a fixture, never touches yours."],
  ["`--fetch-charts \"LAT,LON,RADIUS_KM\"`", "Download the chart PICTURE - the tiles the chart displays - for a circle of RADIUS_KM kilometers round the point, into the chart cache (the charts folder beside the program), then exit: the console itself does not start. It ends by saying how many tiles it fetched, already had and could not fetch, and stops at 6,000 tiles: if it says the cap was reached, shrink the circle.\n\nIt does not fetch the chart features the keep-out model is built from: to cache those for an area, see 13.4.1."],
  ["`--zooms <a-b>`", "The zoom levels `--fetch-charts` downloads (default 8-16)"],
], [2600, 6760]));
c.push(NOTE("BEFORE A JOB", "If the operating area has poor connectivity, cache its chart while you still have a network (13.4.1). `--fetch-charts` caches only the chart's picture, the tiles it displays, not the chart features the keep-out model is built from."));
c.push(H2("3.3  First-run orientation"));
c.push(P("The `?` button in the lower-left corner opens the Quick Start on one page, a PDF in a tab of its own (QUICK on the command bar opens the full Quick Start); until you first press it, it is lit. The console remembers your window layout, card positions and display toggles between sessions."));
c.push(P("**Every help bubble names its section.** Rest the pointer on a control or a readout and a bubble says, in two sentences or so, what it is and the one thing to know about it. Its last line names the section of this manual that says more - More: Operations manual 9.5 Punch Out is section 9.5, Punch Out."));
c.push(P("Saved card positions are always kept on the chart. If you place a card near the edge on a large display and later open the console in a smaller window, it is drawn at the nearest position that keeps it fully visible instead of off the edge where you could not reach it. Your saved position is not overwritten — widen the window again and the card returns to exactly where you put it. If a card ever appears to be missing, reloading the page brings it back."));
c.push(P("The CONTROLS WINDOW’S cards keep the same promise: a card whose saved position falls outside a smaller window is drawn at the nearest reachable spot — grip and resize handle on screen — while its saved position is preserved for the larger display it was set on. Dragging a card re-places it for good."));
c.push(P("**Opening a card never changes what you are drawing.** A card — `LINES`, `AIS`, `SRC`, `ROC` — is a thing to look at, not a tool: opening one leaves the Path planning card drawing whatever it was drawing (chapter 8), so you can check HOME or a contact mid-layout and carry straight on. Arming a ROC PLACEMENT with `+ Shore` or `+ Ship` is the exception, and deliberately so: the next click on the chart has to mean “put it here”, so it takes over from the tool you were using."));

// 4 ---------------------------------------------------------------------------
c.push(H1("4  Reading the display"));
c.push(FIG("chart-window.jpg", "The chart window during a survey, with the controls window closed so its cards sit on the chart: the top status bar (4.2), the Path planning card (chapters 8 to 10) on the left, the vessel-status card (4.3) and the card buttons on the right, and the command bar (4.1) along the bottom. The committed survey lines are yellow; the green line is the route uploaded to her."));
c.push(H2("4.1  The chart"));
c.push(P("A slippy nautical chart centered on the vessel. `+` / `−` zoom; drag to pan; BOAT re-centers and keeps the vessel centered as it moves. These, with CHRT and NOGO, are on the command bar at the bottom of the chart, left of ARM: they work the chart, so they stay with it."));
c.push(P("At the bar's left end, four more buttons - QUICK, OPS, TECH, DEV - open this console's four documents, each as a PDF in a new browser tab: the Quick Start, this Operations Manual, the Technical Manual and the Development Guide. It is the same on the console's own machine and on any other, and the note at the bottom of the chart says it opened; if the browser blocks the new tab, the note gives the address to open instead."));
c.push(FIG("command-bar.png", "The command bar: the four documents, ASK, the chart's own controls (+, −, BOAT, CHRT, NOGO), then the commands from Arm to E-STOP and the simulator's Reset. Arm reads Disarm while armed."));
c.push(H3("4.1.1  The vessel and her track"));
c.push(P("The vessel draws as a filled marker with a heading line. Its track paints behind it and persists across a page refresh within a session; a chart window the browser put to sleep, or one closed and opened again, fills in the stretch it missed from the console's own record of the run — it is dropped when the simulator is power-cycled, because that track belongs to a run that no longer exists."));
c.push(P("After a zoom, the charted features, keep-out zones and shore bands show the previous picture, enlarged or shrunk, for a moment while the new one is drawn; the chart, the readouts and the clearance guard keep running meanwhile."));
c.push(P("The track keeps a point every 2 meters and the last 80 km of them - longer than the longest day in this console's own session logs (68 km) - and it is saved while the boat moves: every few seconds, and again whenever the page is reloaded, closed or hidden, so a refresh in the middle of a survey brings the whole track back."));
c.push(H3("4.1.2  The chart menu"));
c.push(P("**Right-click anywhere on the chart** for a menu of the point commands. Its header shows the position you clicked. GO-TO, SPAWN and SET HOME are here rather than on the command bar because the menu already carries the point: one right-click does what would otherwise take two steps."));
c.push(FIG("chart-menu.png", "The chart menu, opened by a right-click. Its header is the position clicked; a row that cannot act now is grayed and says why.", { maxIn: 3.2 }));
c.push(TBL(["Row", "Does"], [
  ["Measure distance", "The chart ruler — click, move, click. See 4.6"],
  ["Clear measurements", "Removes every measurement drawn"],
  ["Go-To here", "Drives to the clicked point and station-keeps - or, with End of plan RTH (the default), returns home from it (8.1, 11.5). Needs ARMED, no E-STOP"],
  ["Set Home here", "Moves HOME to the clicked point (8.5). Needs a live link; warns if a return could not hold her at the point - it would hold her off it, or be refused"],
  ["Spawn here", "Simulator: places the vessel at the clicked point (8.6)"],
  ["Copy position", "Puts the clicked coordinate on the clipboard"],
], [2100, 7260]));
c.push(P("A row that cannot act right now is grayed and SAYS WHY beside itself — `arm first`, `no link`, `sim only`. The menu is a shortcut past the arming STEP, never past the arm GATE: the rules are the same ones the safety model applies everywhere else, and they are checked as the menu opens, so a row closes the moment an E-STOP is latched."));
c.push(P("Escape closes the menu, as does clicking elsewhere. A click that closes the menu does nothing else, so you cannot dismiss it and place something by accident."));
c.push(H2("4.2  The top status bar"));
c.push(FIG("top-bar-upper.png", "The upper line of the top status bar: the port and vessel pickers, the link, the autonomy state, Playback, Controls and the station-window pills."));
c.push(FIG("top-bar-lower.png", "The lower line: the vessel's live data, from POS to TIME."));
c.push(P("Always visible, and the fastest read on the vessel. It is two lines."));
c.push(P("The UPPER line, from the left, is the console - the port and vessel pickers, the link, the autonomy state, Playback, Controls, the station windows, and last any warning that comes and goes, so one appearing moves nothing already there (only a warning too long for the room left can add a line, which moves the readouts down, never sideways)."));
c.push(P("The LOWER line, from the right, is the vessel's live data, each reading at a fixed width, so nothing moves as the numbers change. A window narrower than about 1,200 px wraps a line, always at the same place:"));
c.push(TBL(["Field", "Meaning"], [
  ["link dot + text", "Connection mode and health. The dot turns red and the text reads `stale` when no update has arrived for two seconds - see 13.8"],
  ["`RESTART CONSOLE` / `RELOAD PAGE`", "Shown only when this page and the running console are different versions - see 13.9"],
  ["`DISK LOW`", "Shown only while a drive the plan, the session log or the chart cache is written to has less than 2 GB free; hover it for the whole warning - see 4.4"],
  ["`NOT RECORDING`", "Red, and shown only while the session log cannot be written. Hover it for why, since when, and how many records the console is holding and has lost - see 14"],
  ["`REC OFF`", "Dim, and shown when the console was started with `--no-log`: nothing of this session is recorded"],
  ["`LAST RECORDING CUT SHORT`", "Amber, and shown when the recording before this one ended without a close. Hover it for the file and its last record; click it to dismiss - see 14"],
  ["autonomy pill", "SAFE / ARMED / AUTO / HOLD / E-STOP — the safety state from 2.4"],
  ["`POS`", "Position"],
  ["`SOG`", "Speed over ground"],
  ["`HDG` / `COG`", "Heading, and course actually made good. They differ by the crab angle when wind or sea sets the vessel off its bow line."],
  ["`HOME→`", "Bearing and range from HOME to the vessel"],
  ["`PITCH` / `ROLL`", "Attitude"],
  ["`BATT` or `FUEL`", "Energy remaining. Which one appears depends on the vessel. Clicking the pill toggles the energy OVERRIDE — the gauge reports full and, in the simulator, the drain/burn stops; the pill shows magenta while it is on.\n\nWHILE IT IS ON THE LOW-FUEL MONITOR IS OFF: no RTH point is watched, and there is no LOW FUEL alert and no automatic RTH (4.3.2); the mission card's two rows say so. It stays on until you click the pill again - through a Reset, a Spawn here, a change of vessel or port and a reconnect (each says it is still on) - and the monitor watches again from the moment it goes off.\n\nThe note that follows a click is the console's own answer: in a view-only window the click sends nothing and says why. A testing aid, applied in every mode, running or not, connected or not."],
  ["`WPT`", "Waypoint progress through the uploaded route"],
  ["`⏏ Tide` / `⏏ Weather` / `⏏ Current`", "Open the NOAA page behind the tide correction, the wind and sea, and the current, in one tab each that follows the boat - see 15.3. Tide and Weather show only while there is a page to open; Current always shows, ghosted when there is no current data at the boat. Each hides while its tab is open"],
  ["`UNITS`", "The display units — click to switch between METRIC (every LONG distance in kilometers, fuel in liters) and SAE (nautical miles and US gallons); persisted. See the note below for what deliberately does not follow it."],
  ["`TIME`", "Local · UTC"],
], [1900, 7460]));
c.push(P("**What the console's PC says is not on this bar.** While she is armed, a PC that is not being kept awake, or that is running on its battery, is said by a bar on the ALERTS card: NOT KEPT AWAKE in red, ON BATTERY in amber (13.8.3). The card and everything else it carries are in 11.1.7."));
c.push(NOTE("DISPLAY UNITS", "The UNITS pill (METRIC or SAE) changes DISPLAY only — every stored and transmitted value stays metric, so nothing about the mission, the vessel files or the wire changes with it."));
c.push(P("It applies to LONG distances - route lengths, distance remaining, HOME range, off-track distance and tide-station distances, in kilometers or nautical miles - and to FUEL, in liters or US gallons: the mission card's fuel and RTH point, the fuel pill, the low-fuel alerts and a passage's refuel words."));
c.push(P("Some readings deliberately do NOT follow it: SHORT distances (line spacing, buffers, draft, depths and the LINES table) always read in meters, because 25 m of spacing is an unusable 0.0135 nm; chart-tile soundings stay in feet, as charted; and the AIS card always reads nautical miles, whatever the pill says; and a battery reads volts in both. In the two-window layout the choice applies to both windows at once."));
c.push(NOTE("TIMES OF DAY", "Every time of day on a card, a banner, a tooltip or a selector reads HH:mm:ss, 24-hour, in this computer's time - 14:05:09, never 2:05 PM."));
c.push(P("A coming event also gives its weekday (Fri 14:05:09: a survey's start, a wait, a tide low, the surge peak), and a record its date (2026-11-29 14:05:09). A time in UTC is marked Z: the TIME pill's second clock, and a ship's AIS ETA, which AIS broadcasts in UTC (05-15 14:00:00Z; a ship that sends no time of arrival shows the date alone). The Survey window's Start is typed the same way, 24-hour: 2026-11-30 14:05:09. Durations are not times of day and keep their own forms: a span in minutes and hours (7 min, 2 h 15 min, under a minute), and an ETA to the second (3m 05s)."));
c.push(P("`PITCH` and `ROLL` read in degrees, bow up and starboard down positive. In the simulator both follow the sea state, so head seas pitch her most and beam seas roll her most."));
c.push(H3("4.2.1  Choosing or adding the operating port"));
c.push(P("**The port picker**, first on the upper line, chooses the operating port: where the console opens and, in the simulator, where she spawns. The port and the vessel are picked separately - the port is where you are, the vessel is what you are driving (5)."));
c.push(STEPS([
  "Disarm first: a change of port is refused while she is armed or a run is under way.",
  "Open the port picker, first on the upper line of the top status bar.",
  "Pick a port from the list. In the simulator a change of port is the same power-cycle as Reset (8.6).",
  "To add a port by name, choose `⊕ Find port by name…` and type the place name. The console puts the port on charted water deep enough for this vessel, or says plainly that it could not.",
  "To add the place the chart is showing, center the chart on it and choose `+ Save this view as a port…`: the port is saved at the chart's current center.",
]));
c.push(P("A port you add stays in the list from then on."));
c.push(P("**A change of port clears a water level you typed.** Switching, finding or adding a port that moves the base drops the level in the `WATER M` box (7.3.1), and the port-change note says which level was cleared and which now stands. Type it again if it holds at the new port. A change the console refuses, or a pick of the port already in force, clears nothing."));
c.push(H2("4.3  The vessel-status card"));
c.push(P("The detailed read, in one card headed MISSION STATUS: wind, sea state, water density, the BUOYS row (simulator only: the last buoy she passed and her clearance from it - see 7.4), set and crab, current, water level, surge and the keep-out model state; the RUN block, INTENT and HISTORY; and a communications signal bar. Speed, heading, course, range from home, attitude and energy are on the top status bar (4.2). Drag its header to move it; close it with the `×` and bring it back with the MISSION pill."));
c.push(FIG("vessel-status-card.png", "The vessel-status card (MISSION STATUS) during a survey: the environment rows, the RUN block, then INTENT - WHAT AND WHY.", { maxIn: 6.0 }));
c.push(H3("4.3.1  The RUN block"));
c.push(P("While any run is planned or active, a RUN block appears in the same card — one readout that covers EVERY commanded run, whether it is a survey, a search, a Go-To, a transit or a return home:"));
c.push(TBL(["Row", "Reads"], [
  ["Doing", "What she is doing at this moment; only SURVEYING is acquiring coverage"], ["Mode", "The behavior the run is in - it stays the same for the whole run"], ["Speed", "The speed the VESSEL reports she is running to - see 11.1"], ["Shaft", "On a hull with a shaft only: the RPM ordered and her speed through the water - see 11.1"],
  ["Waypoint", "Progress along the uploaded route, or the planned count before Upload"],
  ["Length", "Total routed run length, including the approach"],
  ["To end", "Distance and time remaining, from live speed when moving"],
  ["Fuel", "PROJECTED FUEL for the rest of the mission, and what she will have left at its end (at home, when the run ends in an RTH), with the percentage of the tank. BATTERY on an electric hull. Hover for how each part was reckoned."],
  ["RTH point", "The level at which she must turn for home to arrive with 20% of her tank, and how far above it she is - or, when the plan would bring her down to it, how far ahead. Under the energy override it reads NOT MONITORED. See 4.3.2."],
  ["End mode", "WHERE THIS RUN LEAVES THE VESSEL — see 11.5"],
  ["Run time", "Elapsed, estimated remaining, percent complete — all three for the COMMANDED MOTION under way. A Go-To, a return home or a transit ordered while the boat is already running starts a new one, and the clock starts with it; a pause and resume do not. Hover the row for the total since the boat last got under way, when that is a different number"],
  ["Survey / Approach", "Estimated coverage time and transit-in time from the last Punch Out"],
  ["status line", "Plain language: running with percent, paused, loading, arrived, drifting, or the end state"],
], [1900, 7460]));
c.push(P("The INTENT section below the RUN block says what the vessel is doing now, WHY the route is the way it is - the planner's reasoning, captured when you commanded it - and what comes next. It belongs to the session: when the console restarts, a page that stayed open drops the last session's route and reasoning, and the section reads \"Cleared with the route — the console restarted, so this is a new session\" until you command something new. The HISTORY section below it is not cleared: it is the last 20 things the console did, each with its time, kept in this browser across a reload and a restart (4.4)."));
c.push(P("**Doing and mode are different rows.** Mode is the behavior the run is in - survey, search, goto, rth or transit - and it stays the same for the whole run. Doing is what she is doing at this moment, and only SURVEYING means she is acquiring coverage: on a coverage line, or on a search pattern's legs. The approach from home, the turns between lines, a hop between coverage regions, a Go-To and a Return-to-Home all read TRANSITING - under way, not acquiring coverage - and the run onto a line and out past its coverage read LEAD-IN and LEAD-OUT. Segment any continuously logged sensor data by the Doing row, not by Mode."));
c.push(P("AVOIDING in front of the Doing row means the console has her off her track to get past something (11.4). "));
c.push(P("The Waypoint row counts from 1, as the INTENT section numbers the waypoints. To end times the rest of the plan at her live speed over ground while she is moving, and at the plan's speed when she is not. The Approach row is a straight line from her to the survey's start, timed at the transit speed: the approach she actually runs is routed clear of the chart's keep-outs at Upload, and can be longer."));
c.push(H3("4.3.2  Fuel, and the RTH point"));
c.push(P("The FUEL row projects the rest of the mission leg by leg: each leg at the speed the plan flies it - survey, turn or transit - its time over the ground in the set now running, and its burn at the speed through the water, by the vessel's own burn law. Station-keeping at the end is not included. It turns amber when she would end the mission below her reserve, and red when she would run out."));
c.push(H4("How the RTH point is measured"));
c.push(P("**The RTH point** is the fuel home from where she is - by water, round the land, at the transit speed - plus a reserve of 20% of the TANK, which is what she arrives home with."));
c.push(P("On a passage with home at one end of it, once home is past the water measured round it, her way home is measured along the passage, as her RTH would sail it, and the row says so; it says STRAIGHT LINE only where nothing better is known."));
c.push(P("Past the water measured round home with no passage to go by, while she is within 50 km of home, the console measures her way home by water on the coarse chart grid instead (the row says \"by water (coarse grid)\"): it reads the chart between home and her in the background, which can take a minute the first time in new water. A way home longer than 60 chart tiles is not measured this way: her distance home is then the straight line, and the row says so."));
c.push(H4("What the console does at the RTH point"));
c.push(P("When she comes down to it, the console ALERTS (a banner, the alerts card, the history and the session log) and SHIFTS THE MISSION TO RTH, routed home exactly as if you had pressed RTH; the banner that follows begins LOW FUEL. The alert says what she has, what home takes and what that leaves on arrival: the reserve when she is at the point; less, and that it is short of the reserve, when she is already below it; or that home takes more than she has."));
c.push(P("It does this once each time she crosses the point, and while that RTH is still being routed it sends no second one. If you then command her somewhere else, your command stands - the RTH POINT row stays red to remind you. If she reaches it while she cannot be sent - disarmed, in E-STOP, or held clear in extremis by the guard - the console says so and sends her home as soon as it can."));
c.push(P("Only the supervising window sends; every window shows the alert. A window that TAKES OVER supervision while she is still below the point, and not yet going home, sends her then. A new boat is a new watch: after a Spawn here, a change of vessel or port, or a reconnect, the point is watched afresh."));
c.push(P("While the water distance home is being measured - a few seconds after the chart loads or home moves - the rows say STRAIGHT LINE, which is shorter than the way home wherever land is in the way. They say it too where the boat is outside the water measured round home, or where the chart shows no way home from her at all."));
c.push(H4("Measured and estimated burn"));
c.push(P("The DriX's burn is MEASURED. BEN's and the small-class boat's are ESTIMATES until they have been measured, and the tooltip says which. For a battery, empty is the factory low-voltage alarm - 23 V on the small-class boat, where her maker says to bring her back to shore - not the battery gauge's 0%."));
c.push(H4("Diesel and battery hulls"));
c.push(P("**On a diesel hull, only while home is in range.** A diesel hull is sent home by the console only when home is in range: within 50 km, or past 50 km where a passage home can be planned, and near enough that a full tank gets her there with the 20% reserve. While a passage is being sailed, working from a visiting harbor with home at the far end, with home on a ROC, or with no home set, the row is labeled LOW FUEL and watches 20% of the tank instead."));
c.push(P("When she comes down to it the console ALERTS ONCE, so that you can find a port to refuel, and commands nothing: she carries on with what she was doing. If she then comes within range of home while still below its RTH point, the console does not send her home on top of the port you chose; once she is refueled, the RTH point applies again."));
c.push(P("**A battery-powered hull is not for long-range work.** It keeps the RTH point at any range: with home out of its reach the console reads LOW FUEL and sends her home, and an RTH past 50 km is refused with SET HOME WHERE SHE IS."));
c.push(H4("Under the energy override"));
c.push(P("**Under the energy override nothing is monitored.** While the BATT or FUEL pill is magenta the console reports a full tank whatever she has, so there is no level to watch: no alert and no automatic RTH, at any distance from home, and both rows say so - the RTH POINT row reads NOT MONITORED, and the Fuel row shows what the plan takes but not what is left. A LOW FUEL alert standing on the screen when the override goes on is taken down."));
c.push(P("The moment you turn it off the monitor takes a first look with her real level. Past the reach of a full pack a battery hull is at her RTH point at once (the paragraph above), so that click raises the alert and, if she is armed, sends her home: the RTH POINT row's tip says so before you click (and, with home past the 50 km the console will route a return, that the RTH will be refused: Set Home where she is)."));
c.push(P("While it is on, a survey broken off for low fuel is not held for the refuel, and Continue passage judges the next leg from a full tank. A low-fuel RTH the console is still routing when you turn the override on is withdrawn, and she carries on as she was; one she has already been given stands until you command something else."));
c.push(H4("Which window answers"));
c.push(P("**Which window answers a low-fuel crossing.** Only the supervising window sends her home; the others say it. A window that takes the post (TAKE OVER, or with no click at all because the supervising one was closed, reloaded or went quiet for 10 seconds) with her still below her RTH point sends her home on its next frame if it never saw her going home - even over a command you gave her after the first RTH. She arrives with the reserve either way; command her again if you meant otherwise."));
c.push(P("A low-fuel RTH that was refused because she was disarmed or put in E-STOP while it was being routed - or that your own E-STOP press withdrew - is sent the moment she can be sent again; one withdrawn by your Stop, Pause or Hold stands, as any command you give after it does. A window that has only just opened decides nothing until it has her position."));
c.push(H4("Rehearsing the RTH point in the simulator"));
c.push(STEPS([
  "Turn the energy override off if the BATT or FUEL pill is magenta: the row is grayed while it is on, because a level cannot be set under a gauge that reports full.",
  "Right-click the chart and choose SET FUEL TO THE RTH POINT.",
  "If she is under way, answer the question: it asks first because it ends what she is doing, and a no leaves the fuel as it was.",
  "The tank is put just below the point. On the next update the console alerts and, if she is armed and running, sends her home.",
]));
c.push(H3("4.3.3  Continuing a survey broken off"));
c.push(P("When a return home takes her off a survey under way - the fuel RTH above, or your own RTH - the console RECORDS WHERE SHE BROKE OFF: the survey, the line, how far along it and which way she was running it, the rest of the survey she still had to fly, and the fuel aboard."));
c.push(P("If the survey was paused, the point is the one taken when you pressed Pause, not where she has drifted since. The record is kept with the plan, so it survives a page reload and a console restart. Each survey keeps its newest record and the plan keeps three. The return home at the end of the plan records nothing, because nothing was left to fly."));
c.push(P("CONTINUE then appears beside START. It routes her from wherever she is to her line 100 METERS BACK from where she broke off - on the side she came from, never past the start of the line - so the new coverage overlaps the old, and then she flies the rest of the survey and End of plan. The point and the rest come from the record, not from the plan, so an edit made to the plan meanwhile does not change what she completes."));
c.push(P("**After a fuel RTH, CONTINUE waits until she is refueled:** the button stays gray, and its tooltip says what she has aboard and what she had when she broke off. Once she has been refueled - 2% of the tank above what she had, or full again if she broke off full and has used some since - a REFUELED banner says the survey can be continued and the button flashes. A vessel that reports no fuel or battery level, or the energy override, leaves that judgment to you: the button's tooltip says why, and no REFUELED banner is raised, since nothing was read."));
c.push(H4("Continuing the survey"));
c.push(STEPS([
  "Wait until she is stopped or holding - at home, after the RTH. CONTINUE is not live while she is under way.",
  "After a fuel RTH, refuel her. CONTINUE stays gray until she has been, and then a REFUELED banner says the survey can be continued and the button flashes.",
  "With more than one survey broken off, pick which in the selector beside CONTINUE.",
  "Press CONTINUE, beside START, and confirm.",
  "Read the banner: the console routes the way in round the keep-outs, uploads, and starts a fresh run 100 m back along her line.",
]));
c.push(P("To drop a record instead, select it and press the × beside the selector."));
c.push(P("Continue asks first, routes the way in round the keep-outs, uploads, starts a fresh run, and only then drops the record. If the way in cannot be routed, the point is one the keep-out model would hold her off, the upload or the start does not take, or she was commanded while the way in was being planned, nothing more is sent and the record is kept."));
c.push(P("Continue is live while she is stopped or holding - at home, after the RTH - and not while she is under way. With more than one survey broken off, a selector beside it picks which; the × beside it drops the selected record. This is not the Continue on a held survey's row in the survey table (9.9), which releases a survey held before it starts."));
c.push(H2("4.4  Banners and the note line"));
c.push(P("A banner across the chart reports what a command actually did — the route it planned, how many waypoints, whether it rode a channel lane, and any warning attached to it. The note line under the status bar carries the vessel's own last message. READ THE BANNER AFTER EVERY COMMAND. It is where the console tells you it degraded something. The banners by how they begin, with what each means and what to do, are in 16.5."));
c.push(H3("4.4.1  The HISTORY list"));
c.push(P("**Nothing it said is lost.** The HISTORY section at the bottom of the vessel-status card lists the last 20 things the console did, newest first, with the time: each command with the vessel's answer or the refusal in words (refusals in red), each note and each banner (banners in amber) - so a banner that another one replaced, or a note that faded after four seconds, can still be read."));
c.push(P("A command sent again straight away counts up on its own line (×5); a banner posted again moves its line to the top and counts up. The list is kept in this browser across a reload. Hover a line for its full text and date."));
c.push(P("**Each mission starts its own history:** when you command a new mission - an Upload, a Go-To, the RTH button, a Transit, Sail passage - and the vessel takes it, the lines from before your press are cleared, and the list opens with the new mission's own planning and command. The finished mission's lines stay until then, so you can still read why it ended."));
c.push(P("A refused command clears nothing. The end-of-plan RTH, the low-fuel RTH, Resume, Continue passage, Upload from here and the Continue past a held survey carry on the mission you are on and keep its history. Nothing is lost: playback shows every line, and marks where each mission began (MISSION NEW)."));
c.push(H3("4.4.2  Disk space low"));
c.push(P("⚠ DISK SPACE LOW means a drive the console writes to - where the plan, the session log or the chart cache is kept - has less than 2 GB free. The banner says how much room is left and on which drive, what writes there, and what the logs and chart folders occupy, with how much of the log is older than 30 days. A ⚠ DISK LOW pill stays on the top status bar for as long as the drive is low, because another banner can take the banner's place within seconds; hover the pill for the whole warning."));
c.push(P("**The console deletes nothing:** it compresses recordings over thirty days (14.2) and that is all, so free space on that drive yourself - moving old recordings somewhere else is the usual first step - before a plan save or the session recording is refused. The drive is measured every 30 minutes, so the pill can stay up for up to half an hour after you have made room."));
c.push(H3("4.4.3  When the banner says the lane gave way"));
c.push(P("Where a route rides a channel lane, the lane always YIELDS to the nogo model: if the buoyed fairway’s geometry would cross a charted obstruction — a seawall the channel hugs, a pier inside the fairway line — the route detours around it and rejoins the lane, and every leg of the shipped plan passes the same clearance test the obstacle search uses. If no lawful lane is possible, the plan falls back to the plain obstacle-clear route and the banner drops its keep-right note rather than claim a lane that was abandoned."));
c.push(P("The lane also yields to the TRANSIT STANDOFF - the clearance guard's margin for the set, or the water she needs to turn away at the transit speed (the hull's turn radius: 20.6 m at 14 kn on the DriX), whichever is larger. In a buoyed channel between two and four standoffs wide (39 to 78 m in a 1.75 kn set), where the lane a quarter of the width in would pass inside that margin from the bank and the centerline keeps it, the transit runs the centerline and the lane note reads PARTIAL."));
c.push(P("In a channel too narrow for the standoff anywhere, the lane stands at the buffer, and the banner says the leg runs inside the transit standoff."));
c.push(H2("4.5  ASKING WHAT A LINE IS"));
c.push(P("The console draws seven things that look like lines, and only their COLOR tells them apart:"));
c.push(B("The committed survey lines are YELLOW, and are what the vessel runs. What she has RUN of them turns MAGENTA (a done line magenta whole)."));
c.push(B("The uploaded route is GREEN, and is the only green on the chart."));
c.push(B("The pattern PREVIEW is CYAN, and is not in the plan until you press ADD TO PLAN."));
c.push(B("The survey-area boundary is its own outline."));
c.push(B("A measurement you drew is MAGENTA too, labeled with its length and bearing."));
c.push(B("The vessel's trail is blue."));
c.push(B("The keep-outs read off the chart are red."));
c.push(P("You do not have to remember that. RIGHT-CLICK A LINE AND CHOOSE \"WHAT IS THIS LINE?\" — the console names the layer it belongs to, in the same words, with what to do about it."));
c.push(P("A survey line answers with its number, length and heading; the preview answers that it is NOT in the plan and that SURV then RESET clears it; a RED JOIN in the preview answers which two runs it joins, and whether it is a reversal with no flyable turn (Add to plan is refused until it is fixed, 9.5.1) or a hop that Upload will route again; a measurement answers that it is an annotation and never uploaded. A click that is not near anything says so rather than naming the nearest line on the chart."));
c.push(NOTE("IT ASKS, IT DOES NOT COMMAND", "The row is available with no link, disarmed, and in a view-only tab. If a line on your chart ever surprises you — as one did at Eastport, heading out to the north-west — this is the first thing to click, and the answer goes in the session record with everything else on the banner."));
c.push(H2("4.6  Measuring on the chart"));
c.push(STEPS([
  "Right-click the chart and choose MEASURE DISTANCE.",
  "Click the first point.",
  "Move the pointer. The line follows it, and the reading runs ALONG it - distance and true bearing - so you read it without taking your eye off the leg you are measuring.",
  "Click the second point. The measurement stays on the chart, and the tool stays armed for the next one; dragging still pans the chart, so you can measure across water wider than the screen.",
  "To clear, press Escape, or right-click and choose CLEAR MEASUREMENTS.",
]));
c.push(P("The distance follows the UNITS pill on the top status bar, exactly like every other long distance on the console: switch to SAE and every measurement on the chart converts with it. Anything under a kilometer reads in meters in both modes. The bearing is TRUE, in three digits."));
c.push(P("Escape works through the measurements one layer at a time — first a half-drawn line, then the finished measurements, then the tool itself — so a single press never takes more than you were looking at."));
c.push(NOTE("A MEASUREMENT IS YOURS, NOT THE VESSEL'S", "The ruler is an annotation and nothing more. It is drawn in magenta — the color a paper chart reserves for the mariner's own markings, and never anything ahead of her: the only other magenta on this display is what she has already RUN of a survey line, a heavy stroke along the yellow line — so it can never be confused with something the vessel will drive. Measurements are not uploaded, not saved with the mission, not sent to the vessel, and not written to the session record. They disappear when you reload the page."));
c.push(H2("4.7  Notices to Mariners"));
c.push(P("The alerts card's NOTICES TO MARINERS list shows the Coast Guard's Local Notice to Mariners that matter to what she is doing: every notice within 10 nautical miles of her position, her plan, the route she was sent, a passage, each survey in the plan, or the survey on the card - and in force while she is there."));
c.push(P("A notice that starts after she has left that part of the plan, or ends before she reaches it, is not listed; a notice with no dates is always listed. NAVCEN dates a notice by the day, so the list takes its days half a day wider each side - a notice stays listed until its last day is over wherever it is - and the row shows the days as NAVCEN gives them."));
c.push(FIG("alerts-card.png", "The alerts card with its NOTICES TO MARINERS list and, below it, the recent messages."));
c.push(P("A survey's time is its own window, from its start time if it has one, as Punch Out reads the water; while a run is under way every window starts now, so nothing she is already in drops off the list."));
c.push(H3("4.7.1  Reading a notice"));
c.push(P("**Each row** says what the notice is, where it lies from the plan - inside a survey, over her route, on it, or how far from it - a short summary, the waterway and the dates, and a link to its SOURCE: the district's Local Notice to Mariners on navcen.uscg.gov, opened in a new tab. The summary is the console's own, the first sentence or two of the notice cut at 200 characters, so read the source before you rely on the detail."));
c.push(P("Six rows are shown, NEW ones first and then the nearest; SHOW ALL lists the rest. The MSI MAP link opens NAVCEN's map of every notice. The card shows the same list in the controls window, and a link opens from whichever window you click it in."));
c.push(H3("4.7.2  Where the notices come from"));
c.push(P("**Where it comes from.** The console reads the data behind NAVCEN's MSI map, every district's notices: hazards to navigation, safety zones, naval and autonomous-vessel operations, marine construction and events, bridges, aid discrepancies and changes, and the rest. An aid reported back on station is not listed."));
c.push(P("NAVCEN rewrites the data every 15 minutes. While a run is under way the console reads it again when its copy is more than 15 minutes old, and otherwise once an hour; the card asks every 5 minutes, and its last line says how old the read is. READ NOW asks for a read at once."));
c.push(P("A read that fails is tried again after 1, 2 and 4 minutes, then every 8, and the last line says why; the last good read stays on the list meanwhile, and so do the notices of any one file that could not be read."));
c.push(H3("4.7.3  New notices"));
c.push(P("NEW. A notice NAVCEN created in the last day, or that this console first saw in the last day, is marked NEW. WHILE A RUN IS UNDER WAY, a notice that comes onto the list - published while she is out, or reached because the plan changed - is said at once: a note beginning NOTICE TO MARINERS, kept in the history and the card's Recent list, and an entry in the session record. Each notice is said once in a session."));
c.push(NOTE("A LIST, NOT A KEEP-OUT", "Nothing on this list changes the keep-out model, the route or the guard: a safety zone or a hazard listed here is NOT avoided by the planner. Read the notice and plan round it yourself. With no Internet connection the list stays as it was last read, and says how old that is."));

// 5 ---------------------------------------------------------------------------
c.push(H1("5  Choosing the vessel"));
c.push(P("The console models a specific vessel, and almost everything downstream depends on which one: speeds, turn rate, how tight a turn a survey can ask for, how much energy is left, how deep the water must be before it is navigable, and how far off charted structures the vessel plans."));
c.push(P("Pick the active profile from the vessel selector in the top bar. THE SWITCH IS GATED: it is only allowed when disarmed and with no run in progress."));
c.push(P("How fast she gains speed is the vessel's too. Every vessel shipped gains 1.5 kn a second, a figure not yet measured on any of them, and her file says so."));
c.push(NOTE("WHY IT MATTERS", "Selecting a vessel changes the keep-out model. The minimum navigable depth is that vessel's own draft plus its under-keel clearance — so a deep-draft vessel refuses water a shallow-draft one crosses without comment. Never plan against one profile and run against another."));
c.push(H2("5.1  Switching the vessel"));
c.push(P("To change the vessel the console models:"));
c.push(STEPS([
  "Stop the run (11.3) and disarm: the switch is refused while she is armed or a run is in progress.",
  "Pick the profile from the vessel selector in the top bar.",
  "She comes up fresh, as at a Reset: at the spawn, SAFE, with no plan, and with HOME set where she comes up. In the simulator she respawns at the new profile's own operating area.",
  "Set Home again (8.5) if you want it elsewhere: a Home you set by hand, a recovery point chosen as Home and a launch grant are all dropped.",
  "Check the Nogo row (6.2.1): its floor is now the new vessel's draft plus her under-keel clearance.",
  "On any other chart tab that had a Punch Out on its card, press Punch Out again before Add to plan.",
]));
c.push(P("A vessel switch, and a change of operating port, is the same power-cycle as Reset: she comes up fresh at the spawn, SAFE, with no plan, and HOME is set again where she comes up. A Home you set by hand, a recovery point chosen as Home, and a launch grant are all dropped, as they are at a Reset. In the simulator the live readings start over too (8.6)."));
c.push(P("**Every chart tab follows the switch**, whichever tab made it: within a frame the others read the new hull, plan and guard for her, and say so. A Punch Out on their card was cut for the old hull: it is thrown away, and Add to plan says so until you press Punch Out again."));

// 6 ---------------------------------------------------------------------------
c.push(H1("6  Chart awareness and the keep-out model"));
c.push(H2("6.1  Layers"));
c.push(TBL(["Toggle", "Shows"], [
  ["`CHRT`", "Charted features fetched for the operating area — shoreline, structures, depth areas, hazards, marks"],
  ["`NOGO`", "The keep-out overlay: everything commanded motion will refuse to cross. While it shows, the NOGO KEY names what each of its symbols is (below)"],
  ["`AREA`", "The survey-area boundary polygon"],
  ["`AIS`", "Nearby traffic, with an openable table"],
  ["`SRC`", "The chart's own title block and survey confidence"],
], [1400, 7960]));
c.push(P("**How NOGO is drawn.** The console's two rules are hatched, not washed. A keep-out is red lines leaning right (45 degrees) over a faint red wash. Water a speed rule holds her slow in - a state's shore band or a charted zone (6.2.2) - is amber lines leaning left (135 degrees) over a faint amber wash."));
c.push(P("Two textures, so they tell apart at a glance and without color; where both apply you see a cross-hatch. Either reads over any fill of the chart's own, where a second wash would only muddy the first."));
c.push(P("**The NOGO key** sits at first at the bottom left of the chart. Drag it anywhere by its title, resize it by its corner - both are kept - and fold it with its ▾ button."));
c.push(H3("6.1.1  Showing and hiding the chart layers"));
c.push(P("Each layer has its own button, and the console remembers them between sessions:"));
c.push(STEPS([
  "For the chart features or the keep-out overlay, press `CHRT` or `NOGO` on the command bar at the bottom of the chart, left of ARM. Press it again to hide the layer.",
  "For traffic or the chart's title block, press `AIS` or `SRC`: each opens its card (6.5, 6.3), and a second press closes it.",
  "For the survey-area boundary, press Show on the Survey tab's AREA row (9.3). Hidden, the boundary still clips the lines.",
  "With NOGO on, read the NOGO KEY to tell its symbols apart.",
]));
c.push(H3("6.1.2  When the chart cannot be read"));
c.push(NOTE("WHEN THE CHART CANNOT BE READ", "Where a chart exists but could not be read, nothing is routed, not even straight: the command is refused saying so, and the chart is read again every 30 seconds while she has a position fix (with none, press NOGO to read it now). Command again once the Nogo row no longer says so."));
c.push(P("When a command is refused because the chart could not be read:"));
c.push(STEPS([
  "Read the Nogo row and the chart-source card: they say what could not be read, with NOAA's fault in words.",
  "Wait. While she has a position fix, the console reads the chart again every 30 seconds by itself, and tries each query up to twelve times before it calls a layer failed.",
  ["With no position fix (no link, or a link that reports no position), nothing reads it again by itself: press NOGO, which reads it at once round the place the failed read was for."],
  "When the Nogo row no longer says the chart could not be read, give the command again.",
]));
c.push(P("NOAA's chart service sometimes fails, whole or in part. Where no chart covers the water at any scale, commands still go direct with a warning. A route through water whose chart could not be read is refused too, apart from the boat's own first 100 m."));
c.push(P("While a read has failed, the earlier read's zones are not drawn or planned round: the NOGO row says in their place that the chart over the boat could not be read, and shows zones again once it is. A read that arrives with some layers missing is used, keeping the earlier read's features of those layers."));
c.push(NOTE("WHEN NOAA'S CHART SERVICE IS FAULTING", "NOAA's chart service sometimes answers a request with its own fault - 'Could not find service' - for a stopped or restarting service on its server, and it can do so to every other request for hours while it republishes its services. Nothing is needed of you but patience."));
c.push(P("The console tries each query again, up to twelve times, before it calls a layer failed, so a read takes longer and usually arrives whole. What you may see meanwhile:"));
c.push(B("the Nogo row saying the chart could NOT be read, with NOAA's fault in words, and the read tried again every 30 seconds while she has a position fix;"));
c.push(B("the chart established with COVERAGE NOT READ for one chart band: the water that band would cover is unread (gray, refused by the planners) until the next read;"));
c.push(B("the chart-source card saying the service did not answer, asked again every 30 seconds."));
c.push(P("A Go-To refused for unread water can be commanded again once the row no longer says so."));
c.push(H3("6.1.3  Taking her through a lock"));
c.push(P("A lock's gates are keep-outs, so no route runs through a lock by itself: each stage of a transit is taken only on your word. To take her through:"));
c.push(STEPS([
  "Command a Go-To to a point beyond the lock. Where a lock lies between the boat and the point, the refusal comes with an offer on the alerts card: TRANSIT THE LOCK.",
  ["It is not offered for a refusal about depth, nor for a way that passes beside the lock.", "NO declines the offer."],
  "Press TRANSIT THE LOCK. She goes to hold 60 m short of the near gate; the way on from beyond the far gate is planned first.",
  "Call the lock yourself.",
  "When the near gate is open, press GATE OPEN - GO IN. She goes in slowly along the chamber's axis and holds in the chamber.",
  ["Only the near gate is taken out of the keep-out model for this; the closed far gate stays a wall."],
  "When the far gate is open, press FAR GATE OPEN - GO ON. She goes out slowly and on to the point.",
  ["The far gate is taken out and the near one put back. Once she is past the far gate, the gates are keep-outs again."],
  "To end the transit at any stage, press CANCEL TRANSIT. If she is on her way at a gate, she is held first.",
]));
c.push(NOTE("LOCKS - A TRANSIT ON YOUR WORD", "Any other command - Stop, Pause, Hold, E-STOP, a Go-To, Return-to-Home, an Upload, a passage - ends the transit, and the gates come back unless she is inside the lock. STOP, HOLD and the RC are where they always are."));
c.push(P("The transit's own points are taken exactly or not at all: a hold point the planner would move is refused, never run to through a waived gate. The end-of-plan Return-to-Home does not chain from its holds."));
c.push(P("A reload of the page ends a transit. A boat found inside a lock is offered GO ON from where she is (a refused Go-To beyond the gate shows it)."));
c.push(H3("6.1.4  While the link is lost"));
c.push(NOTE("WHILE THE LINK IS LOST, NOTHING IS COMMANDED", "Twelve ticks without a frame from the vessel read LINK LOST: the run is stopped and she is disarmed, and the failsafe is said. Until a frame is seen again, ARM, Upload, Start, Go-To, Return-to-Home and Hold are refused saying so; Stop, Pause, disarm and E-STOP are never refused."));
c.push(P("LINK RESTORED says where she stands: check her, then ARM. Link loss is covered in full in 2.3 and 13.1."));
c.push(H2("6.2  What the keep-out model contains"));
c.push(P("The keep-out model is built automatically on the first position fix, and re-extracted as the vessel moves out of the area it was built for. It contains charted land and shoreline; docks, piers and other structures; charted hazards — wrecks, obstructions, awash rocks — carrying their real extent rather than being treated as pin-pricks; and any water shallower than THIS vessel's floor, corrected for the live water level."));
c.push(P("Every commanded motion plans clear of it: Go-To and Return-to-Home route around it or refuse an unreachable target, survey and search legs clip out of it, and the transit to the survey plus every inter-line transit are routed clear at Upload."));
c.push(P("Open water read whole is a model too, with nothing in it to keep out of. Routes are planned inside the water it read, the clearance guard watches the traffic over it (6.5.4), and the chart is read again as she moves, exactly as among keep-outs."));
c.push(P("A read that did not arrive whole is NOT counted as clear water, even when nothing in it is a keep-out. That is a read with a square that failed, a layer the model uses missing, or a band whose coverage could not be read. Nor is a model that built no keep-out from chart features that should be keep-outs. Either way there is no model (6.2.1)."));
c.push(H3("6.2.1  Reading the Nogo row"));
c.push(P("The vessel-status card's Nogo row names which situation you are in. They are NOT interchangeable:"));
c.push(TBL(["Reads", "Means"], [
  ["`reading chart… 6 s`", "An extract is in progress. The seconds count up, so a chart service that has stopped answering does not look like one that is merely slow."],
  ["`334 zones · floor 2.9 m`", "Model built. The floor is this vessel's own — its draft plus its under-keel clearance from the vessel file (the DriX H-8: 2.0 + 0.9 m). Hover for a breakdown by kind — structures, shoreline, hazards, shallow water, land, marks."],
  ["`clear — none charted · floor 2.9 m`", "The chart WAS read, whole, and nothing in it is a keep-out at the floor shown: open water. This is a model like a zone count. Routes are planned inside the water it read, the clearance guard watches the traffic, and the chart is read again as she moves. Hover the row: it says how many chart features were read."],
  ["`nothing enforced · floor 2.9 m`, in amber", "Nothing in the model is a keep-out, and you have switched OFF at least one of Land / shore / docks, Water shallower than floor and Aids & hazards. Nothing of what is off is kept out of, by your choice: this is NOT open water. Hover the row: it names what is off."],
  ["`· NOT re-read`, in amber, after either", "The chart round her could NOT be read again. The model shown is the earlier read's, kept while she is in the water it read and read again every 30 seconds while she has a position fix. If she leaves that water first, the next read drops it and the row gives the reason."],
  ["a reason, in amber", "There is NO model. Where no chart covers the water, every route will be direct and unverified: check the path by eye.\n\nWhere the chart could not be read (the chart service did not answer, or the area is not cached and the console is offline), nothing is routed, not even straight. The console reads the chart again every 30 seconds while she has a position fix (with none, press NOGO); command again once the row clears (13.4).\n\nWhere the chart WAS read but not whole, or its model is NOT trusted (6.2), every route goes direct and the clearance guard does not assess contacts. Press NOGO to read it again.\n\nHover the row: its tip says which it is."],
], [2400, 6960]));
c.push(NOTE("THE DISTINCTION THAT MATTERS", "“Clear water” and “no chart” both mean zero keep-outs and mean opposite things. Only one of them is safe to plan against, and only clear water is a model the guard works over. The row is amber for the other."));
c.push(H4("Checking the model before you plan"));
c.push(P("On the vessel-status card:"));
c.push(STEPS([
  "Read the Nogo row. While it reads `reading chart… N s`, an extract is in progress: wait. The seconds count up, so a service that has stopped answering does not look merely slow.",
  "If it shows a reason in amber, there is NO model. Hover it: the tip says whether no chart has been read for this water (every route goes DIRECT and unverified), the chart could NOT be read (nothing is routed until it is), or it was read but not whole (every route goes DIRECT and the guard does not assess). Do not plan against it: command again once the row reads a zone count or `clear — none charted`.",
  "If it reads a zone count, check the floor: this vessel's draft plus her under-keel clearance, or your Min depth where that is deeper. Hover the row to see which, and for a breakdown by kind.",
  "If it reads `clear — none charted`, the chart was read whole and there is genuinely nothing to avoid here. If it reads `nothing enforced`, you have switched a class of keep-outs off: switch it back on before you plan, unless you mean to work without it.",
  "If it shows NOT re-read, the model is the earlier read's: plan only inside the water it read.",
  "If it shows +N SEABED, or says the seabed was NOT checked, check the water round any floats by eye (below).",
]));
c.push(H4("Pontoons and +N SEABED"));
c.push(P("Pontoons - the floats you tie up to off a pier - are docks. NOAA's vector service publishes no layer for them, but its chart cells (the same charts, read whole) carry them, and the console reads its chart from the cells. Each pontoon is kept clear and drawn like a pier, under the same Land / shore / docks toggle."));
c.push(P("+N SEABED, on the row after the zone count, means the console found N floats that the chart carries and the chart data it read leaves out, and has made each one a keep-out; without that, survey lines and transits would run straight across them. The chart's seabed is cut round every float, so the console finds them as holes in the charted seabed and keeps their exact charted shape."));
c.push(P("A pontoon charted as an area fills its own hole in the seabed, so the row is usually absent. Where it does appear, the chart holds something the console still does not: check that water by eye. Turn on NOGO to see them: they are filled like every structure and outlined in ORANGE DASHES, so you can tell them from the structures NOAA publishes. They follow the Land / shore / docks toggle; hover the row for their sizes."));
c.push(P("If the row says the seabed was NOT checked, the chart data for this area arrived incomplete. Command the plan again once it has re-fetched, and check the water round any floats by eye until then."));
c.push(P("The chart picture (CHRT) still comes from NOAA's older service, and is blank while that service is down; the keep-outs do not depend on it."));
c.push(H4("What the tooltip adds"));
c.push(P("The floor on the row is the one in force: this vessel's own - her draft plus her under-keel clearance - or your Min depth where that is deeper, and the tooltip says which."));
c.push(P("A charted wreck, obstruction or awash rock whose charted sounding clears that floor by a margin at the live water level is PASSED OVER: it is left out of the keep-out model, so she goes over it rather than round it, and it is still drawn on the chart. A hazard with no charted sounding is unknown, and keeps its full berth."));
c.push(P("A structure read from the chart image is kept out as a filled shape, so the water between a marina's floats is refused too. CHART IMAGE: NOT COMPARED HERE YET means the chart picture has not been read over this water; it is read over each commanded plan's water just before the route is built, in pieces along the way where one reading cannot hold it all (9.5.4), and the Nogo row says how many stretches asked for were not read."));
c.push(H3("6.2.2  Speed zones: where the law sets her speed"));
c.push(P("A speed zone is water where a rule limits speed: a no-wake zone, a regulated area with a limit, a manatee zone. The console reads them from the chart (a restricted area whose text gives a speed, and the Kittery, Maine regulated area off the Naval Shipyard, 33 CFR 165.101, 5 mph) and from the states that publish them: Florida, North Carolina, Maryland and DC. New Hampshire, Maine and Massachusetts publish none. Their rules are distances and channels, and the console applies all three states' (below)."));
c.push(P("**On the chart** each zone that binds her is hatched amber - lines leaning left over a faint wash, the one symbol for every water a speed rule holds her slow in, the shore bands too - with its rule, “5 kn” or “no wake”. One that does not bind this hull is not drawn at all - the right whale areas, for example, which bind vessels 65 ft and over; when she is in one, a note says once that it does not bind her and her speed is unchanged."));
c.push(H4("How she is slowed"));
c.push(P("**Under way** the console holds her to the zone's speed on its own. It slows her before she reaches the zone, far enough ahead that she is at the zone's speed on its edge. It holds that speed until she is clear of the zone by her own length, then gives her commanded speed back."));
c.push(P("A banner says when a zone takes her speed and when it lets go, and the Mission Status card's FOR row names the zone while it holds her. If her route turns away from a zone she was slowing for, the banner says the zone is no longer on her way."));
c.push(P("**Which speed.** A limit in knots takes her fastest speed at or under it, and a no-wake zone that gives its speed (“5 knot no wake”, “No wake - 5 MPH”) is that limit. No wake, headway, idle, slow and “speed restricted” with no number are flown at the NO-WAKE KN set under Route rules - 5 kn unless you set it, saved with the plan: her fastest speed at or under it, and under a law's own cap where it has one (Massachusetts' 6 mph)."));
c.push(P("The banner names the No-wake speed when it is what holds her. If even her slowest speed is over the limit or the No-wake speed, the banner says so. A zone never speeds her up."));
c.push(P("**What comes before a zone.** The guard's slow-down and hold, a drift-in and an escape keep control of the throttle: avoiding a collision comes before a speed limit."));
c.push(P("If the clearance guard has just moved her when a zone lets go, the banner says she is NOT back to the plan's speed yet, and why. Raising her within a couple of seconds of a deviation would mean flying a turn that was verified at the slower speed, so the governor holds the raise until the guard has read the water again."));
c.push(H4("Setting the No-wake speed"));
c.push(P("Under ROUTE RULES on the Path planning card:"));
c.push(STEPS([
  "Find No-wake kn. It is 5 kn unless you set it, and it is saved with the plan.",
  "Set the speed she is to fly where a zone gives no number. To follow the states' definition of headway speed (below), set it to her slowest speed.",
  "Read the banner when a zone takes her speed: it names the No-wake speed when that is what holds her, and says so if even her slowest speed is over it.",
]));
c.push(H4("New Hampshire and Maine: the shore rules"));
c.push(P("In New Hampshire she is held to headway speed within 150 ft of shore and docks (RSA 270-D:2 VI), and while passing under any bridge (RSA 270-D:2 I). The Piscataqua's federal channel between buoy R2 at Wood Island and R12 opposite Sprague Terminal is exempt from the 150 ft rule; the shallow side channels are not."));
c.push(P("In Maine she is held to headway speed within 200 ft of any shoreline, mainland or island (12 MRSA 13068-A(13)); a dock is not shoreline there."));
c.push(P("Both states define headway speed as the slowest speed that keeps steerage way. The console flies it at the No-wake kn (5 kn unless set), so set No-wake kn to her slowest speed to follow that definition."));
c.push(P("The console measures the distance from the chart's own shore, and takes which state's water she is in from the US Census state boundaries. The two states meet in the middle of the Piscataqua."));
c.push(H4("Massachusetts"));
c.push(P("She is held to headway speed (six miles per hour at most) within 150 ft of a marina, a boat launch or a float, in every channel, and under bridges (323 CMR 2.07(3)). On the chart a marina is a harbor facility or small-craft facility, a launch is a ramp or slipway, and a float is a floating dock. A channel is a fairway or dredged area, except one named as an anchorage."));
c.push(P("The law lets a channel post a higher speed, but the chart cannot say which channels do, so EVERY charted channel holds her to headway, including Boston's main channels and the Cape Cod Canal. Plan transit times with that in mind."));
c.push(P("**Massachusetts defines headway the same way:** the slowest speed that keeps steerage way, six miles per hour at most. The console flies it at the No-wake kn, under that cap, so set No-wake kn to her slowest speed to follow the definition there too."));
c.push(H4("The state rules on the chart, and their limits"));
c.push(P("**On the chart** each state's shore or facility band is hatched amber in its own water (the speed rules' texture: lines leaning left over a faint wash), with a solid amber line at the rule's distance. The exempt channel is left clear. Massachusetts' channels and bridges are drawn as amber dashed areas marked “headway speed”, hatched the same."));
c.push(NOTE("WHAT THE SHORE RULES DO NOT SEE", "The chart does not say where swimmers, rafts, swimming areas, mooring fields, Maine's marinas or approved anchorages are, or where other vessels, bends and blind turns are. Those rules are yours to keep."));
c.push(P("If a state's boundary could not be read, the console applies that state's rules wherever the water could be that state's, so water that could be either of two states gets both states' rules. A chart area read before the console knew ramp and marina categories has none until it is read again, within a week."));
c.push(NOTE("A STATE'S CONDITIONS ARE APPLIED ALL THE TIME", "A zone that applies only during flooding, on weekends, at night or in one season is held at all times, at the strictest of its rules. The console knows neither the flood nor the holiday. The zone's text keeps the condition, so you can read what the law says."));
c.push(P("**A slow state service never holds the chart.** The states' zones are asked for together and waited for six seconds at most; a tile that has not arrived by then is read behind the chart and served with the next chart read, and the chart answer's source report says it is still being read."));
c.push(H4("The plan's harbor speed"));
c.push(P("**Harbor kn**, under ROUTE RULES, holds her to a speed near the ports of a passage while she sails it or its way home. Blank, the default, is off, and a plan saved before it reads as off. **Harbor m** is how near: 1000 m unless you set it. Both are saved with the plan; 5 kn is a fair start."));
c.push(P("**Which ports.** A ring of Harbor m is set round the passage's departure - her position when the passage was planned - each fuel stop, and its arrival. On a way home along the passage the rings are round its fuel stops and home, never where it started, which is often open water. The rings stand only while the passage or its way home is being sailed: a Go-To, an RTH or a survey through one is not slowed by it."));
c.push(P("**She is slowed as she is for a zone:** before the ring, held inside it, and given her speed back when she is clear of it by her own length. A ring never speeds her up, and where Harbor kn is under her slowest speed she runs her slowest. The banner and the Mission Status card's FOR row say HARBOR SPEED, not SPEED ZONE, and the chart draws each ring as a pale blue dashed circle, not hatched, labeled with its speed (“harbor 5 kn”)."));
c.push(P("**The passage's plan allows for it.** The fuel check charges the miles inside the rings at whichever speed burns more a mile, and the tide each section is planned at allows for the slower minutes inside them."));
c.push(H2("6.3  Survey confidence — the SRC card"));
c.push(P("The chart's answer to a paper chart's title block: which cell you are in, its scale band, the depth datum and the live correction being applied, and — the part a printed title block cannot give you — the zone of confidence UNDER THE VESSEL RIGHT NOW, with the survey dates behind it, re-evaluated as the vessel moves. Poor confidence classes are flagged amber as you enter them."));
c.push(NOTE("UNITS", "The rendered chart image prints soundings in FEET. Everything the console computes, logs and displays — the depth floor, corrected depths, the keep-out model — is in METERS. The card states both. This is a property of the chart service, not an error."));
c.push(H3("6.3.1  Checking the chart under the boat"));
c.push(P("Press `SRC` to open the chart-source card, then:"));
c.push(STEPS([
  "Find the cell marked with a bullet and named underneath in words: it is the one the vessel is in, the sheet you are bound to navigate by.",
  "Read the zone of confidence under the vessel and the survey dates behind it. A poor confidence class is flagged amber as you enter it.",
  "Read the rest of the list: every chart in view, with its usage band. The cells your lines will run over may differ from the one you are floating on.",
  "Check the depth datum and the live correction being applied (7.1, 7.2).",
  "If the card says the vessel is inside none of the listed cells, or that NOAA or the Corps did not answer, read 6.3.2 and 6.3.3.",
]));
c.push(P("**Every chart in view is listed**, one per line, broadest scale first, with its usage band spelled out beside it. The cell the vessel is actually in is marked with a bullet and named underneath in words. This matters because a survey routinely spans several cells: the sheet you are floating on says nothing about the scale, survey dates or currency of the ones your lines are about to run over."));
c.push(P("Where several charts of different scales overlap the same water, the one named as the vessel's is the LARGEST-SCALE cell covering it — the sheet you are bound to navigate by — and the card says how many cover the vessel in total. If the vessel is inside none of the listed cells, the card says that too rather than promoting a neighbor."));
c.push(H3("6.3.2  The Corps' river charts"));
c.push(P("On the inland rivers the console also reads the US Army Corps of Engineers' river charts (cells named U37...). The card lists them with the usage River and gives each one's river and reach as its title. Their depths take no water-level correction (7.1)."));
c.push(P("Where a river chart and NOAA's charts cover the same water, NOAA's harbor and berthing charts are used, and the river chart is used ahead of NOAA's approach chart and every coarser one. If the Corps' charts cannot be read, the card says the Corps did not answer, and the water they would chart is left unread: it is never filled in from NOAA's coarser chart."));
c.push(H3("6.3.3  When NOAA does not answer whole"));
c.push(P("**If the card says NOAA did not answer whole**, the chart service failed part of its read for the water you are in - the chart cells or the zones of confidence. The card shows what did come and asks again every 30 seconds by itself; you need do nothing."));
c.push(P("A failure answered as no chart at all - the service offline, or not answering - is shown and asked again the same way. It is never kept as 'no ENC coverage here' for as long as the boat stays in that water."));
c.push(H3("6.3.4  Where no NOAA chart covers the water"));
c.push(P("**NOAA's chart always comes first.** Wherever a NOAA ENC covers the water, at any scale, the console uses it. Only where none does, and the water lies in the Netherlands or Germany, it reads that country's own Inland ENC: charts of rivers, canals, estuaries and the tidal waters behind the coast, made for inland vessels and published free by the agency that runs the waterways. Where the water is Norway's, it reads depth data in place of a chart, described at the end of this section. Anywhere else abroad there is no chart, and 13.4 applies."));
c.push(P("NOAA's own list also carries ENCs of some foreign water, made by the US National Geospatial-Intelligence Agency: Haiti, Palau, Micronesia, the Marshall Islands, and parts of Guatemala and the Bahamas. Those are NOAA ENCs like any other, and nothing in this section applies to them."));
c.push(NOTE("NOT A NOAA ENC", "A chart from another country's agency is marked NOT A NOAA ENC, with the country, in the chart's corner, on the NOGO row, on the SRC card and in the banner that says the chart is read. The session record names it too. It is issued and corrected by that agency, on its own terms, and NOAA stands behind none of it."));
c.push(P("What is different on such a chart:"));
c.push(B("**The picture.** NOAA's chart picture is blank there, so the console draws the chart itself from the data it read: depths filled from green (dries) through dark to pale blue (deep), land solid, soundings as numbers in METERS. Water for which the chart gives no depth is gray. It draws only the box it has read, round her and round a route. Past the edge of that box the screen is blank: not clear water, but water not yet read."));
c.push(B("**The marks.** The buoyage is the other way round from the United States: a channel's port-hand marks are RED and its starboard-hand marks GREEN. The console draws them so and passes each on its proper side."));
c.push(B("**The depths.** No US tide station's level is added, nor one you type. Depths charted below a low water are read as charted. Where a depth is charted below a MEAN level - a canal's normal level, a closed estuary's - the console takes 0.5 m off it before it judges it: an allowance, not a measurement. The SRC card's Datum and Correction rows say which applies."));
c.push(B("**The chart image check** (9.5.4) does not run: there is no NOAA picture to compare. The NOGO row's tooltip says `not compared`."));
c.push(P("**Water with no depth charted is refused.** Most of the Dutch INLAND chart gives no depth for its canals and rivers, only their shape. The console shows that water in gray and will not route her through it. The Dutch tidal charts (the Wadden Sea and Zeeland) and the German waterways give depths."));
c.push(P("**The first read takes a while.** The agencies publish their charts in sets, up to 48 MB each, and the console fetches the one it needs the first time she is in its water, then keeps it. While one is still on its way the console may say that it got no answer to its chart read; nothing is routed, and it asks again by itself every 30 seconds until the chart is there. It asks once a day whether a newer issue is out. With no answer it uses the copy kept and says OLD CHART; with no copy, the water is unread and routes through it are refused, as for NOAA's."));
c.push(P("**Norway: depth data, not a chart.** Norway sells its ENCs. Its mapping authority gives away the depth data they are drawn from, for the coast, Jan Mayen and Svalbard, and its coastal agency gives away the marks. Where no NOAA chart covers that water the console reads both and builds its keep-outs from them as it does from a chart. The corner then says NOT A NOAA ENC, Norway, depth data only, and everything above applies, with these differences:"));
c.push(NOTE("NOT FOR NAVIGATION", "The mapping authority does not approve this data for navigation. It holds no bridges, overhead lines, cables, wrecks or channels. The console cannot show one or keep her clear of it, and it judges no air draft there. Check the whole of every route against Norway's own chart before you send her.", "FFF4E5"));
c.push(B("**What it holds:** depth areas and soundings, land, drying ground, rocks and shoals, danger areas, quays and breakwaters, buoys, beacons and lights."));
c.push(B("**Its depths** are below the Norwegian chart datum, about the lowest tide, and are read as given. A shoal or a rock with no depth given is kept clear of whatever she draws."));
c.push(B("**Where the data stops** - at a lake, a river, or another country's water - the water is unsurveyed: it is shown in gray, and she is not sent through it."));
c.push(B("**The first read** of each square of water, a quarter of a degree on a side, fetches up to about 140 MB and can take two minutes. The console keeps the square and asks for it again after a week. With no answer it reads the copy kept and says OLD CHART."));
c.push(P("The Corps' river charts (6.3.2) are a US agency's and are not marked so."));
c.push(H2("6.4  Keeping right in channels"));
c.push(P("Every TRANSIT keeps to the STARBOARD side of any channel she runs along, for the way she is going: about a quarter of the channel's width in from its starboard edge, so the middle of the channel always stays to port and opposing traffic passes port to port. A transit here is a Go-To, a Return-to-Home, a drawn transit line, the way out to a survey and the leg into each later one, and every section of a long passage."));
c.push(P("A channel is any water she should keep right in: a channel the chart draws (a fairway or a dredged area), a channel the buoys mark, narrow water between two banks, and a NATURAL CHANNEL - a river or a pass with a bank on each hand that nothing marks (6.4.4). A route that runs beside a charted channel is first brought into it (Channel first, 6.4.5)."));
c.push(P("The banner says where a plan kept right, and in what kind of channel (6.4.12). Survey lines, the turns between them and the hops that join them are never offset - they are the work, not a transit."));
c.push(P("Four settings under ROUTE RULES on the Path planning card change how a route is laid: Open water, Channel first, Natural channels and Channel rocks (6.4.14). Each is read by the next plan."));
c.push(P("Where each part of keeping right is described:"));
c.push(TBL(["To find out", "Read"], [
  ["How she keeps right where the chart draws a channel, and between single marks", "6.4.1"],
  ["What each kind of mark asks of her: channel marks (red right returning), safe-water and special-purpose buoys, offshore buoys, and watch circles", "6.4.2"],
  ["How she passes a rock, a wreck or a pile in a buoyed channel, and what the Channel rocks setting changes", "6.4.3"],
  ["Narrow water with a bank on each hand that nothing marks, and the berth she gives its dangers", "6.4.4"],
  ["How a route beside a charted channel is brought into it, and how she joins a harbor approach at its seaward end", "6.4.5, 6.4.6"],
  ["Recommended tracks, ranges, two-way routes, deep-water routes and traffic lanes", "6.4.7"],
  ["Why a long leg is laid wide of charted dangers, and why a route keeps more water under her than your depth floor", "6.4.8, 6.4.9"],
  ["Rivers: the river charts' channel, and their buoys", "6.4.10"],
  ["A place where the shape of a channel defeats the general rules, and a track drawn by hand is sailed instead", "6.4.11"],
  ["What the banner says, and what to look at before you send her", "6.4.12, 6.4.13"],
  ["The four ROUTE RULES settings, and how to change them", "6.4.14"],
], [7160, 2200]));
c.push(H3("6.4.1  The chart first, then the buoys"));
c.push(P("Where the chart draws a FAIRWAY or DREDGED AREA she is proceeding along, the route rides THREE QUARTERS OF THE WAY ACROSS IT, whatever the buoys or the banks would make of that water. It holds that line to the channel's end and eases off past it."));
c.push(P("Where her route ends in the channel, she leaves the lane inside it. Where her route comes in outside the channel's starboard edge, she eases in to the line inside the channel. She eases off at the end because a line held past it can be dangerous: held past the end, one would take her through the south half of the Memorial Bridge's lift span."));
c.push(P("Where the chart draws no channel, buoy pairs and then narrow unmarked water make the lane."));
c.push(H4("Between single marks"));
c.push(P("Where single marks buoy a channel the chart does not draw, she rides the STARBOARD SIDE OF THE WATER BETWEEN THEM - three quarters of the way across, between the banks and the lines of marks - so the two directions pass port to port. A buoy kept to starboard is still passed close; any other mark on her starboard hand (a beacon, an unnumbered buoy) is given a wider berth and never crossed."));
c.push(P("A pier's head or a point of the shore between her route and that lane is passed on the side the shortest route passed it, at the lane's own clearance. A rock or an islet in open water, or two buoys a few tens of meters apart, make no channel, and no lane is laid for them (a buoy among them kept to starboard is still passed close)."));
c.push(P("This lane is not laid into a LOCAL charted restricted area (a shipyard's waterfront, a security zone) wherever she is outside it. The chart's own channel and the buoy-pair lane are laid there as usual, and restricted areas are otherwise advisory unless you enforce them."));
c.push(H3("6.4.2  Buoys and marks"));
c.push(P("A mark is passed on its proper hand, at a berth that depends on what it is and what it marks."));
c.push(H4("Single marks: red right returning"));
c.push(P("**Single marks** count too - red right returning. A buoy kept to starboard is passed CLOSE (10 m, or twice the buffer, or just outside the guard's standoff in a set), one kept to port at a wider berth, a beacon never close, and a mark the route had on its wrong hand is crossed to its proper side."));
c.push(P("A mark that is not hers is left alone: neither passed close nor counted. That is a junction mark, one in a channel crossing her route or one she leaves or joins beyond, one across land, or one with no numbered neighbor of its hand."));
c.push(P("A mark too near the start or end of her route to be moved for is not moved. Where it lies beside her berth or her destination (no further along than 1.5 times its distance off) it is not counted either; one further along is, and so is one at a waypoint of a drawn transit - so a transit with a waypoint beside a buoy on its wrong hand says so. A transit up a channel and back counts each mark once each way."));
c.push(H4("Safe-water and special-purpose buoys"));
c.push(P("**Buoys are read for what they mark.** A safe-water buoy (red and white, also called a fairway or mid-channel buoy) marks the middle of a safe passage, with water all round it; the other buoys mark a channel's edge, a danger, a rule or a place to tie up."));
c.push(P("Where a buoyed channel is about a safe-water buoy, the route keeps it close on her PORT side whichever way she runs, so boats going each way pass port to port; a safe-water beacon, which stands on a structure, is passed at a port buoy's berth. The same holds for one on a recommended track's line."));
c.push(P("In a charted channel, buoyed or not, the chart's lane places her and the mark is still kept to port (6.4.7). Where that lane already leaves it to port she passes it where the lane runs, and it is not counted; where the lane would leave it to starboard, the lane gives way and she passes it as in a buoyed channel. In open water or with land between, it is left alone, and it is never treated as the edge of a channel."));
c.push(P("The banner and the Intent card say \"1 safe-water mark kept to port\", and say so if one was NOT kept to port: look at that one on the chart before you send her."));
c.push(P("A special-purpose buoy (yellow) may mark a rule the route does not read - a speed limit, a no-entry or swim area, a cable - so the Intent card warns of those within 200 m of the route, the nearest five by name: check the chart for what each marks."));
c.push(H4("Offshore buoys"));
c.push(P("**Offshore buoys are kept off their dangers, not followed.** A buoy standing alone - one whose direction of buoyage cannot be read from a channel's own numbering, with no channel about it, like Oak Rock Buoy 2 and Thacher Island Buoy 1 off Rockport - marks a danger beside it rather than a channel to run down."));
c.push(P("The route keeps each such buoy between the boat and the charted danger beside it (a rock, a shoal below your depth floor, the shore), on whichever side that puts it. It passes it at least a buoy's berth off - 30 m at the DriX's 5 m buffer - even where the route already passes on its safe side, and never lays a lane between two of them. If the water there will not give her that berth, the banner says the mark was passed inside it."));
c.push(P("The banner counts them apart from the channel marks - \"2 offshore marks kept between her and their dangers\" - and says so if one could NOT be kept off its danger: look at that one on the chart before you send her. A buoy among a channel's numbered marks is a channel buoy and is handled as one."));
c.push(H4("Watch circles"));
c.push(P("**Buoys are passed outside their watch circles.** A buoy swings on its chain and can lie anywhere within its watch circle. A Go-To, an RTH or a transit is planned with each buoy as a circle whose radius is the charted depth there, and the route passes outside it: a buoy she keeps close is passed a close pass out from the circle's edge."));
c.push(P("A mooring buoy's circle includes the boat that swings on it. Beacons, and buoys where the chart gives no depth, are passed as points."));
c.push(P("The Intent card says how many buoys near the route were passed outside their circles. It warns, by name, of any passed at the usual distance, and why: the circle would have closed water she could use (a narrow gate between a red and a green buoy, or the water between a buoy and the shore), or the buoy lies near her start or her end."));
c.push(P("It warns of any buoy the route passes inside its circle, and of buoys near the route with no charted depth. Where no way outside the circles was found, or the way outside them passed a buoy on its other side, it says the route was planned with every buoy a point: check that route against the chart before you send her."));
c.push(H3("6.4.3  A rock in a buoyed channel"));
c.push(P("**A rock in that channel is passed, not followed.** A ROCK is a charted rock, wreck or obstruction, a shoal patch or a small islet - no more than 150 m across, with water all round it and no channel mark within 50 m of it. It is not the channel's edge: she holds her lane past it."));
c.push(P("Where the lane would take her nearer a rock than CHANNEL ROCKS allows - and nearer than her route without the lane passes it - she passes it wide, on whichever side is the smaller move the water allows. Where her route without the lane already passes it closer than that, the lane comes back onto that route past it rather than be given up."));
c.push(P("A pile, a dolphin, a bridge pylon, a hulk, a pier or a float is not a rock but the bank, and so is a buoy or a beacon that is not a channel mark; a channel mark is passed as a mark. The one exception: a fish weir or other structure the chart gives only as an obstruction, with nothing to say what it is, cannot be told from a rock, and is passed as one - on either side."));
c.push(H4("The Channel rocks setting"));
c.push(P("**Channel rocks**, under the Path planning card's ROUTE RULES, says how wide. LAND (the default) passes a rock at the lane's own clearance from a bank - twice the buffer and two meters, or more (12 m at a 5 m buffer). SHOAL takes it as a shallow point of the sea bottom and passes it at the buffer - the guard's standoff in a set - and two meters, or half the buffer where that is more (7.5 m at a 5 m buffer)."));
c.push(P("The setting is there for trying both. It changes no keep-out and re-plans nothing already planned (only the LINES table's transit and RTH rows follow it); the next Go-To, RTH, transit, survey approach or leg into a later survey is planned with it, and a fresh page starts on Land."));
c.push(P("It is the floor of this lane only, between single marks. In a natural channel the berth is 50 m (6.4.4), or this floor where a strong set makes it the greater. In a charted channel, between buoy pairs or in unmarked narrow water, a rock is passed at the ordinary keep-clear, whichever is chosen."));
c.push(H3("6.4.4  Natural channels"));
c.push(P("A river, a gut or a pass between islands is a channel whether or not anything marks it. Where her route runs along water with a bank on EACH hand - the shore, a pier, shoal water below your depth floor - no more than 500 m apart from bank to bank (whatever your buffer, and whatever standoff the set gives her), for at least three times that width and at least 300 m, she rides three quarters of the way across it."));
c.push(P("That is to starboard of the middle for the way she is going, as between single marks: up a river and back down it she rides opposite sides. With Natural channels Off she keeps right only where the chart draws a channel, buoys mark one, or the water is under about 150 m wide; up a river 400 m wide she then runs wherever the search draws her, often down its middle or its port side."));
c.push(P("She is only ever moved to starboard - a route already right of that line is left where the search put it. One bank with open water on the other hand is no channel, nor is a gap between two islands she passes straight through, nor wider water. Water under about 150 m wide keeps its narrow-water lane, with Natural channels on or off (that width is measured inside your buffer, so it is a few meters more from bank to bank)."));
c.push(H4("A charted channel through part of a river"));
c.push(P("**A charted channel through part of a river governs there.** Where she is in a charted fairway or dredged area she rides its own line, three quarters of the way across IT, and the river's line takes over where the charted channel ends."));
c.push(P("Beside a charted channel she is not in, she keeps the river's line - but never in that channel's port half: where the river's line would fall there she rides the charted channel's own line instead. That is her line: easing onto it or off it she slants across the water between, so a route that ends on a charted channel's port side comes off the river's line through that half."));
c.push(H4("Buoyed reaches and river charts"));
c.push(P("A buoyed channel keeps its own lane, and a channel of the Corps' river charts is deep water first's (6.4.10). A natural channel never costs her a buoyed one: between the marks the lane is the one it always was, from about 300 m inside the first and the last mark."));
c.push(P("At the two ends of a buoyed reach she comes to the marks' lane from the river's line instead of from her own route, and the berth of a rock just outside the reach carries a little way into it - toward the middle of the marked channel and never past it."));
c.push(H4("Dangers in a natural channel get a wide berth"));
c.push(P("A rock, a wreck or an obstruction in a natural channel is passed, not followed (6.4.3), and it is GIVEN A WIDE BERTH: 50 m from its charted extent - the berth deep water first keeps off the same dangers - where between marks the lane passes one at CHANNEL ROCKS' closer limit. Marks vouch for the water between them; nothing vouches for a natural channel but the chart's depths, and a charted danger is where a chart is least to be trusted."));
c.push(P("She passes it on the side her lane already passes it, not on whichever is the shorter way round. A rock on her lane, or to starboard of it, she leaves to starboard: the lane comes toward her own route for it - toward the middle of the channel - and never takes her nearer the rock than that route would. Where her route already passes inside 50 m, the lane lets her go to it past the rock and brings her back to the right beyond."));
c.push(P("A rock her lane already leaves to port - one in the middle of the channel - she still leaves to port, 50 m off, and so keeps her side; but only where there are 50 m to the bank beyond it as well, and where there are not she passes it on her own route's side. A rock the lane already clears by 50 m, on either side, changes nothing."));
c.push(H4("The bank, structures and buoys"));
c.push(P("**Everything else on her starboard hand has that berth too.** Between marks the lane stands a few meters inside the bank and passes a channel buoy close, because the marks vouch for that water; in a natural channel nothing does. So where the natural lane moves her, the bank and whatever stands off it - a pier, a pile, a bridge support, a jetty, an islet, a rock with a buoy beside it - is given the same 50 m, and that is held on into a buoyed reach that adjoins the natural channel."));
c.push(P("The 50 m is asked of the route she will sail and not only of the lane's line. The line is laid a few meters further off, and a lane that would still take her more than 3 m inside 50 m of something her route without it passes wider is laid again further off, or left out for that stretch - so a pier head or a pile can be passed as near as 47 m."));
c.push(P("In a natural channel under about 200 m wide she therefore rides nearer the middle than three quarters of the way across; and where her own route is already nearer the bank than 50 m, she is not moved at all. Where she rides a charted channel's own line, the chart vouches for the water and the lane's usual standoff applies."));
c.push(P("A lone buoy that marks a danger (offshore buoys, 6.4.2) keeps its whole berth in a natural channel - 30 m at a 5 m buffer - and is never passed close as a channel buoy is. And a buoy or beacon whose side cannot be read holds her inside its line for 1.5 km either side of it, so she does not ride beyond a buoy and then swing in to round it."));
c.push(H4("Three limits to know"));
c.push(P("**Short channels.** A natural channel under about 200 m wide is read as one only where it runs for about 600 m or more (680 m at a 10 m buffer), whatever three times its width comes to; a shorter one is not laned, and she sails her own route through it."));
c.push(P("**A rock beside another leg.** A rock that lies nearer another leg of the same route than the leg her lane runs on - a Go-To round the end of a breakwater, with a rock beside the leg beyond it - can cost her the lane there, and she sails her own route past the rock. A buoyed reach has the same limit; the wider berth makes it likelier here."));
c.push(P("**A patch of the planner's own.** The 50 m is the lane's own. Where holding your standoff makes the planner replace a stretch of her route with a patch of its own - the banner then says PARTIAL - she sails the patch there, and it can pass a few meters nearer a danger than the route she would sail with Natural channels off, beyond the natural channel as well as in it."));
c.push(P("On real charts in testing, in more than 600 plans, the most it came to was 6 m: a shoal patch passed 35 m off instead of 41, just beyond the water the lane had moved her in."));
c.push(H4("How it is checked, and what the banner says"));
c.push(P("Like every lane it is judged on the route that will be flown - no buoy left on its wrong hand, no sharp new turn, nothing passed closer than her own route passes it. Where one stretch of natural channel fails that, the lane is laid again without the stretch nearest the fault (within 1 km of it), keeping the others; failing that, she keeps right as with Natural channels Off."));
c.push(P("The banner says \"right of center in the natural channel\", and the Intent card \"keeping right in the NATURAL channel - right of center between its banks\", adding \"and right of center in a charted channel through part of it\" where she rode one. To keep right only in charted and buoyed channels and narrow water, set Natural channels to Off under Route rules (the summary then ends \"natural channels off\"); a fresh page starts on Keep right."));
c.push(H3("6.4.5  Channel first"));
c.push(P("The route search on its own takes the shortest clear way and knows no channel, so its route can run beside a charted channel for kilometers and never enter it. One Go-To into Portland Harbor, planned that way, ran outside the charted fairway for 2.1 km, up to 264 m from it, and passed a green buoy on the fairway's edge 204 m on its wrong hand."));
c.push(P("Channel first brings a stretch of her route that runs BESIDE a charted channel and ALONG it into the channel: within 500 m of it, for 150 m or more, the channel no wider than 800 m. The stretch is eased in and out no steeper than one across for three along, and she then keeps right in it as in any charted channel."));
c.push(P("It is asked of a Go-To, an RTH, the way out to a survey and into each later one, every section of a long passage, and a leg of a drawn transit the planner has to bend round something (your own line stands wherever it is clear)."));
c.push(H4("Only where it is on her way"));
c.push(P("The channel is taken only where it is on her way: a meter outside charted water is priced as three inside it, the moved stretch must cost a fifth less than the one it replaces, and it may be no more than half again as long, or 1 km longer. So a route that crosses a channel, one that only passes its end, and one leaving it for a destination off to one side - drawing away from it by 4 degrees or more - are left as they were."));
c.push(P("Where a charted channel runs beside her on each hand, each is taken on its own - she is never led out of one, across her own track and into the other. Where the two are too near each other to ease her into both, the one with more of her route beside it is taken and the other is left as routed (if the one taken is then itself given up, the other is asked again)."));
c.push(H4("Judged on the route she will sail"));
c.push(P("The leg is planned both ways - with the stretch brought into the channel, and as the search found it - and the channel is taken only where the route it comes to is in a charted channel for at least 50 m more than her own route would be, and is no worse than it."));
c.push(P("**A buoy outranks it:** it may leave no buoy on its wrong hand, or inside its berth, that her own route keeps. (A buoy beside the charted channel she is brought into is the chart's to answer for, as for any route up that channel - the chart first, then the buoys.) SO DOES A DANGER: it may pass no rock, wreck or shore closer than the lane's own floor that her own route passes wider there."));
c.push(P("It may make no sharp turn that her own route does not make, take her through no more shallow water outside the channel than her own route does (50 m aside), and not run beyond the water the chart was read over."));
c.push(P("Where two or more stretches of one leg were brought in and one is at fault, only the stretch nearest the fault is given up, and the leg is planned again without it. For shallow water the fault is taken to lie where her own route does not go, so the stretch given up is the one that took her there."));
c.push(H4("What the banner and the Intent card say"));
c.push(P("The banner says what the route gained over the route she would sail with Channel first off - \"channel first: 4.01 km more of her route in the charted channel beside it, 116 m longer\", the length said only where it differs by 50 m or more. The Intent card says how far outside the channel she ran, and counts each stretch beside a charted channel that was left as routed, and why:"));
c.push(B("not on her way;"));
c.push(B("too long a way round;"));
c.push(B("no clear way into it;"));
c.push(B("no room to bring her into it;"));
c.push(B("it would leave a buoy on its wrong hand that her own route keeps;"));
c.push(B("it would pass an offshore buoy inside its berth, which her own route does not;"));
c.push(B("it would pass a danger closer than her own route does;"));
c.push(B("it would turn her sharply where her own route does not;"));
c.push(B("it would take her through more shallow water outside the channel than her own route;"));
c.push(B("it would take her beyond the water the chart was read over;"));
c.push(B("the route it came to is no more in the charted channel than her own."));
c.push(H4("Three things to know"));
c.push(P("**Planning takes longer.** A leg with a stretch beside a charted channel is planned both ways - her own route and the route brought into the channel - so a long Go-To can take about twice as long to plan: one of 20 nm that planned in 12 seconds took 22 on a small laptop. Keeping right in natural channels adds to it where one is found: one plan in testing, 6.4 km through a harbor, took about 80 seconds with both rules on and 21 with both off."));
c.push(P("**Open water first is asked before it.** Where open water takes a long leg wide of a danger near a channel, the channel may no longer be beside her to be taken."));
c.push(P("**A channel with a rock or an islet in its middle** is left whole, as a danger, rather than taken in part. An islet elsewhere in a charted channel does not stop her being brought in where the lane can take her past it outside the clearance every lane keeps from a danger (your buffer or the guard's standoff, and a margin)."));
c.push(P("She then passes it at that clearance, which can be much nearer than the route beside the channel went: 25 m off in one test case, at a 14.7 m standoff, where that route passed 360 m off. The chart's channel is taken as good water; look at the route before you send it."));
c.push(P("To plan without it, set Channel first to Off under Route rules (the rules' one-line summary then ends \"channel first off\"); a fresh page starts on First."));
c.push(H3("6.4.6  Joining an approach at its seaward end"));
c.push(P("A route that closes on a harbor's charted approach at an angle has no stretch beside it to bring in until it is nearly in. From 7 nm off Portland Head, a route left to the search would meet the deep-water route 2 to 4 nm from the entrance, where that route begins 5.7 nm out."));
c.push(P("So where the charted channels she arrives by lead to her destination, she is taken to the seaward end of that approach, lined up with it 250 m outside it, and up it on her starboard side. Those channels are fairways, dredged areas, recommended tracks, two-way and deep-water routes, joined where they meet or across a junction's precautionary area."));
c.push(P("An end is where the charted water ends: where the approach goes on as a traffic separation scheme's one-way lanes, or meets its separation zone, there is none. It is joined only where that end lies at least 500 m farther out along the approach than where her own route would take it up."));
c.push(P("It never takes her back out to sea for it (the end is no farther from her destination than she is), never across the approach to reach it, and only within channel first's limit on added length on the way the planner finds to it. It is judged on the route she will sail, as any stretch brought into a channel is (6.4.5)."));
c.push(P("The banner says so - \"channel first: joined the charted approach at its seaward end, 8.55 nm out along it\" - with what the route gained and cost against Channel first Off, and the Intent card says when an end was not joined, and why."));
c.push(H4("Where the end lies near the edge of the chart read"));
c.push(P("The console reads the chart round her and her destination. Where the approach's end lies within 3 km of the edge of that, or past it, the banner says \"reading the chart out to the seaward end of the approach…\" and then \"planning again over the chart read out to the approach's end…\": that Go-To is planned twice, and the plan made again is the one sent."));
c.push(P("If that read cannot be had, her route is planned without the end (\"its end lies past the water the chart was read over\")."));
c.push(H4("What it costs"));
c.push(P("It makes a route longer and its planning slower: from 7 nm off Portland, 0.2 to 3.7 nm longer from 100 to 180 degrees, and 8 to 32 s of planning against 4 to 10 s."));
c.push(P("Where the first read reaches only a junction (from 85 to 95 and 190 to 210 degrees) the end, past it, is not read again: the Go-To plans twice and keeps her own route. If the water out to the end was read already, as the console keeps what earlier commands read, it joins the end too, up to 4.6 nm longer."));
c.push(P("The transit and RTH rows of the line table are planned without that read, so they can show a shorter route than the one the command sails. Setting Channel first to Off turns this off as well."));
c.push(H3("6.4.7  The chart's lanes and routing measures"));
c.push(H4("Recommended tracks and ranges"));
c.push(P("**The chart's lanes first.** On a sea chart a recommended track or a range places the keep-right lane, as a charted Fairway or Dredged Area does. She keeps right of the line, up to 75 m off it where the water is wide, less where it is narrow or a buoy stands near the line. The banner says \"right of the recommended track\" or \"right of the range line\"."));
c.push(P("A lateral buoy's side is still a hard rule, and a safe-water buoy is kept to port (6.4.2). One on a recommended track's line leaves no room for the track's lane there, and she passes it close to port whichever way she runs. Elsewhere in the chart's lanes she passes it where the lane runs, if that leaves it to port: about a quarter of the channel's width off, for a buoy in the middle of a charted channel."));
c.push(P("Where the chart's lane would leave a buoy on its wrong hand, the planner lays the lane again so that she passes that buoy on its proper hand (a safe-water buoy close to port), and the Intent card says \"the chart's lane gave way at\" the buoy."));
c.push(P("If laying it again would leave another mark on its wrong hand, the first lane is flown instead: the banner counts the buoy among the marks NOT left on the proper hand, the plan is PARTIAL, and the Intent card names the buoy. Check that stretch on the chart before you send her."));
c.push(H4("Two-way routes, deep-water routes and traffic lanes"));
c.push(P("**The chart's routing measures.** A harbor approach is charted with more than Fairways, and each of these is read. A two-way route, or a deep-water route used both ways, is ridden like a fairway: right of center for the way she is going, and she is brought into one beside her. In one wider than 800 m she keeps to its starboard half."));
c.push(P("A traffic lane is used only with its flow, on its starboard edge. A passage never runs in a traffic lane against its flow, never along the separation zone between two lanes, and crosses a lane or the zone square to the flow. Heading against a lane's flow, she leaves it square and runs outside it."));
c.push(P("A lane whose direction the chart copy does not carry is kept out of, and the Intent card says so; the console reads that chart again in the background."));
c.push(P("She is also brought onto a recommended track, as onto a Fairway. Where a route is charted around a Fairway, a dredged channel or a recommended track, that water is the channel's: she is brought into it as usual, and the route's lane is not ridden there."));
c.push(P("When a Go-To or a transit leg is refused because of a traffic lane, the banner names it: \"a traffic lane against its flow\", or \"a traffic lane whose direction this chart copy does not carry\". A local track is not taken where it would run in a traffic lane against its flow."));
c.push(P("A precautionary area her route enters is named on the Intent card and the banner, and the route is not changed for it: navigate with particular caution there. The clearance guard, Punch Out and the way round a contact do not hold her to a lane's flow."));
c.push(P("The banner says \"right of center in the two-way route\", \"in the starboard half of the two-way route\" (the same of a deep-water route) or \"on the starboard edge of the traffic lane, with its flow\"."));
c.push(H3("6.4.8  Open water first"));
c.push(P("A passage leg of 3 km or more is planned over the whole water between her and the point, keeping a berth of up to 1 km off charted dangers (land, rocks, shoal water, wrecks) wherever the water allows, rather than threading islands, ledges and shoals by the shortest way: the chart may be wrong by tens of meters, or miss a rock."));
c.push(P("That applies to a Go-To, an RTH, Continue, the way out to a survey and into each later one, a drawn transit's legs, and every section of a long passage."));
c.push(H4("Buoys and open water"));
c.push(P("**The buoys help.** A buoyed or charted channel, the water round a red or green mark and along the reach between two marks of one channel, and the water round a safe-water buoy count as safer water, so the route takes a marked channel over an unmarked gap; an isolated-danger buoy is kept clear. A buoy itself is passed as the keep-right lane passes it - it does not push the route off the channel it marks."));
c.push(P("**A buoy outranks open water.** Where the wider way would leave a buoy on its wrong hand that the close-in way keeps, the console keeps the close-in way past that buoy and the open water either side of it (the banner adds \"the close-in way kept past 1 buoy for its proper hand\"). If that cannot be done cleanly, it plans the close-in way for that leg."));
c.push(H4("When open water is taken, and what it costs"));
c.push(P("Open water is taken only where it cuts the route's time near dangers by 10% or more, at no more than twice the length. Where it was taken the banner says the berth and what it added or saved (\"open water first: a 1.00 km berth off charted dangers where the water allows, 3.70 km shorter than the close-in route\"), and the Intent card says it too, with any long leg that kept the close-in route and why."));
c.push(P("A drawn transit keeps your own line wherever it is clear: only a leg the planner has to bend round something takes the open water round it."));
c.push(P("Before planning a long leg the console reads the chart over the wider water its search looks at (the banner says \"reading the chart over the open water round the way there\"), so a long Go-To can take a little longer to start; the route never runs over water the chart was not read over."));
c.push(P("Plan passage keeps the same berth on the coarse route, and the fuel monitor measures the way home the same way. Maneuvers - the way round a contact, back onto station - are laid without it. To plan the shortest clear way, set Open water to Off under Route rules (the rules' one-line summary then ends \"open water off\"); a fresh page starts on First."));
c.push(H4("From a harbor, ends first"));
c.push(P("On a long leg open water's search works on a coarser grid, and a harbor's docks and banks could fill every cell round her, leaving the search nowhere to start. So a harbor end is planned on a fine grid of its own, and the way out is chosen with the open water beyond it: the banner says how far at each end was planned in detail."));
c.push(H3("6.4.9  Deep water first"));
c.push(P("The chart is an excellent source of data but it can be wrong, so a Go-To, an RTH, a transit and the run to a survey are planned first keeping 2 m of water more than your depth floor and 50 m off charted rocks and shoal soundings."));
c.push(P("A depth band on the chart counts as that shallow only when it is no wider than 10 m. A coastal chart draws one band from the shoreline to the 10-fathom line (0-18.2 m), and that band's shoal soundings and rocks are what is kept off, not the whole band."));
c.push(H4("Where the margin is not kept"));
c.push(P("The console uses your floor and buffer alone only where there is no deeper way (none within half again the distance, or 1 km more), or where the deeper way would put a buoy on its wrong side - a buoy outranks the chart's margin. When it does, the banner says how much and why - \"deep water first: 1.34 km with the margin not kept (1 with no deeper way, 1 for a buoy)\" - and the Intent card lists each stretch with its position, in amber where it lies between the start and the end."));
c.push(P("On the chart each stretch is a wide orange band over the route (it reads yellow-orange over pale water), labeled MARGIN NOT KEPT with its length and why (\"no deeper way\", \"for a buoy\", \"where she starts\"), drawn until she has passed it."));
c.push(P("The margin not kept is the extra 2 m over the floor and 50 m off rocks and shoal soundings: the floor and the buffer are still kept, and most of the stretch may be well deeper than the floor. Look at those stretches on the chart before you send her: they are the places the chart's depths are taken at their word."));
c.push(P("A stretch where she starts or ends in shallower water is normal (a harbor, a survey area) and is said plainly; she leaves such water the short way. The hold point, the clearance guard and the survey's own lines are unchanged."));
c.push(H3("6.4.10  Rivers: the Corps' charts"));
c.push(H4("On a river, the channel first"));
c.push(P("The Corps' river charts draw a river's 9 ft channel only as their deepest depth band, 2.74 m and over, and the water from it to each bank as one band of 0 to 2.74 m. With your depth floor over 0.74 m both bands are inside deep water first's 2 m margin, so that rule alone finds no deeper way, and a Go-To up a river would run wherever the route search drew it: partly in the channel, partly up to 110 m outside it among the buoys."));
c.push(P("So on a river chart the channel is the deep water a river route is planned in, and the shallower band beside it is the water kept out of, except where she starts or ends in it."));
c.push(P("The margin is still not kept in the channel - at a 2.0 m floor it is only 0.74 m deeper - so the banner says so, as a stretch of its own: \"deep water first: 9.37 km with the margin not kept (1 in a river's channel)\", and the chart's orange band reads MARGIN NOT KEPT with its length - in a river's channel. The Intent card warns of the stretch in the channel."));
c.push(H4("Keeping right in a river's channel"));
c.push(P("Inside the channel she keeps to its starboard side, three quarters of the way across it, measured from the channel's own edges - not from the river's banks, and not from the buoys, which the Corps set outside the channel. That holds whether or not there are buoys, wherever both of its edges are the river's own; where the chart draws other water beside the channel, or a buoy stands inside it, the buoys bound her."));
c.push(P("Where the chart draws the channel against one bank, she keeps to the starboard side of the water between that bank and the channel's other edge. From a berth outside the channel she goes straight into it, and at the end straight out."));
c.push(H4("In a strong set"));
c.push(P("In a set of about 2 kn or more (a transit standoff of 23 m or more) - or in a lighter set, where a channel is too narrow for its standoff - the standoff leaves too little of the channel clear of the shallow band beside it."));
c.push(P("There the planner keeps only your buffer off the river's shallow band, not the standoff, for that Go-To - your depth floor's own hazards, and any other chart's shallow water, are still kept at the standoff - and she keeps to the channel's starboard side as usual. The banner adds \"the river's shallow water held at her buffer, 5 m, not the standoff\" with the distance, and the Intent card warns of it."));
c.push(P("Where the channel leaves room for the standoff, nothing changes. On NOAA's charts deep water first works as in 6.4.9."));
c.push(H4("The Corps' river buoys are kept on their hands"));
c.push(P("The Corps' river charts give each buoy its side and no number. The console reads them against the river's sailing line, which the river charts draw down the channel - on the Arkansas and the White every buoy lies on its own side of it - and the buoys along a line tell which way the buoyage runs: upstream."));
c.push(P("Where a tributary's line meets the river's, a buoy near both is read from the one it stands on its own side of. A buoy is kept on its hand only by a route running its own river: up the main river past a tributary, the tributary's buoys are not."));
c.push(P("Going upstream a starboard-hand (red) buoy is left to starboard and a port-hand (green) one to port; going downstream, the other way round. She rides the starboard side of the water between them as in any buoyed channel."));
c.push(H4("Passing river buoys"));
c.push(P("A river buoy is never brought close: the Corps sets its buoys outside the channel they mark, in water shallower than the channel, so each is given a berth on its channel side - 30 m at a 5 m buffer - whichever hand she keeps it on."));
c.push(P("Between them she rides no further out than her starboard-hand buoys. Where none bounds her starboard hand she is not moved toward the bank, which on a river is shallow water - the river's channel bounds her there instead."));
c.push(P("The banner and the Intent card count them with the other channel marks. The chart shows a river buoy without a number: the console numbers them for the route, and those are not the Corps' numbers."));
c.push(P("Some river buoys are passed with no direction read for them: one more than 200 m off the sailing line, and the buoys beside a sailing line with fewer than three buoys or whose buoys disagree which side they lie on. A river light or daybeacon, which the Corps names but does not number, is kept off the danger beside it as an offshore mark (6.4.2)."));
c.push(H3("6.4.11  Local tracks"));
c.push(P("Here and there the shape of a channel defeats the general rules. Seaward past Henderson Point on the Piscataqua the bend is so sharp that lanes built from the marks alone run her along the inside of it, almost onto the point's shore."));
c.push(P("A local track is a way past one such feature, drawn by hand in one direction. Where her route runs past it that way, the track replaces that stretch, and the rest of the route is unchanged."));
c.push(P("It is taken only where it is clear of the chart at the clearance her route was planned at, turns her no more than 45 degrees where she joins and leaves it, leaves no mark on its wrong hand that her route kept, nor one the chart's lane passed on its proper hand (nor an offshore mark inside its berth), and lies inside the water the chart was read over. Otherwise she sails the route as planned, and the Intent card says the track was not taken, and why."));
c.push(P("A track taken is named on the Intent card, and the banner adds \"on the local track past Henderson Point, seaward\". One track ships, at Henderson Point going seaward; going upriver the lanes keep her right on the Henderson Point side."));
c.push(P("The chart's recommended track there places the keep-right lane (6.4.7). Planned without the local track, that lane holds her off the point, but nearer it than the track does, so the track stays."));
c.push(H3("6.4.12  Reading the banner"));
c.push(P("The keep-right part of the banner begins \"Keeping right:\" and says each part only where the route that will be flown actually does it:"));
c.push(B("\"right of center in the charted channel\";"));
c.push(B("\"right of center in the buoyed channel\" (between single marks);"));
c.push(B("\"right of center in the natural channel\" (between two banks);"));
c.push(B("\"channel lane, centerline to port\" (buoy pairs or narrow water);"));
c.push(B("\"N marks left to starboard, M left to port\"."));
c.push(P("\"1 mark NOT left on the proper hand\" means a mark that could not be kept - look at it on the chart before you send the boat. The Intent card says how many of the buoys kept to starboard are passed close (\"5 of the 6 buoys kept to starboard passed close\"); the rest stand further off where the route could not bring her in."));
c.push(P("PARTIAL means a stretch was handed back to the router, charted water was ridden short, or a stretch of the keep-right lane was left out for a fault (below)."));
c.push(P("Where no kind of lane is left on the route and it is PARTIAL - the charted channel ridden short, say, or a stretch handed back to the router - the banner says so, \"Keeping right: no lane kept — PARTIAL: some of this route is not laned\", and the Intent card with it, \"no lane kept - PARTIAL\"."));
c.push(P("Where the only lane a plan had is not on the route that will be flown, the route is not PARTIAL and no mark is counted: there is NO keep-right banner. The way round a contact, back onto a line and back onto station are laned between buoy pairs and in narrow water only: without the chart's lane, the marks, channel first or natural channels."));
c.push(H4("One stretch at fault costs her that stretch alone"));
c.push(P("The keep-right lane - a buoyed reach, a river's channel, a natural channel - is checked against her route without it before it is flown. A fault is a mark the lane would leave on its wrong hand, a mark it would carry her across, a turn sharper than her route without it makes there, or a hazard passed nearer than its berth."));
c.push(P("Only the stretch of the lane nearest the fault is left out (within 1 km of the water that stretch moves her through), up to three stretches, and she keeps right everywhere else. Where leaving stretches out does not clear the fault, no lane is kept."));
c.push(P("Where a stretch is left out, the banner says PARTIAL and the Intent card warns: \"keep-right lane left out over 1 stretch, her route as planned there - near\" a position, and what the lane would have done there. Look at that stretch on the chart before you send her: she runs it on her route as planned, not right of center."));
c.push(H3("6.4.13  Checking a route before you send her"));
c.push(P("Read the banner and the Intent card, then look on the chart at whatever they flag:"));
c.push(STEPS([
  "Read the banner's \"Keeping right:\" part: it names each kind of lane the route that will be flown keeps (6.4.12).",
  "If it says PARTIAL, find on the Intent card each stretch that is not laned or was left out for a fault, and look at it on the chart: she runs it on her route as planned, not right of center.",
  "Look on the chart at any mark counted as NOT left on the proper hand, any offshore mark NOT kept off its danger, and any safe-water mark NOT kept to port (6.4.2).",
  "Look at each MARGIN NOT KEPT band: there the chart's depths are taken at their word (6.4.9).",
  "On the Intent card, check the buoys: any passed at the usual distance or inside its watch circle, any with no charted depth, and any special-purpose (yellow) buoy within 200 m of the route, for what it marks.",
  "Where Channel first brought her into a channel, look at the route past any islet in it: she passes it at the lane's clearance, which can be much nearer than the route beside the channel went (6.4.5).",
  "Note any precautionary area the Intent card names: the route is not changed for it, so navigate with particular caution there.",
]));
c.push(H3("6.4.14  Changing how routes keep right"));
c.push(P("Under ROUTE RULES on the Path planning card:"));
c.push(STEPS([
  "Set the rule you want to change:",
  ["Open water: First, or Off to plan the shortest clear way (6.4.8).", "Channel first: First, or Off to leave her route as the search found it; Off also stops her joining an approach at its seaward end (6.4.5, 6.4.6).", "Natural channels: Keep right, or Off to keep right only in charted and buoyed channels and water under about 150 m wide (6.4.4).", "Channel rocks: Land, or Shoal to pass a lone rock between single marks at only the buffer and 2 m (6.4.3)."],
  "Read the rules' one-line summary: it ends \"open water off\", \"channel first off\" or \"natural channels off\" for each of those turned off.",
  "Command the route again: the next plan reads the setting.",
  "On a fresh page, expect the defaults again: Open water and Channel first on First, Natural channels on Keep right, Channel rocks on Land.",
]));
c.push(H2("6.5  Traffic"));
c.push(P("`AIS` overlays nearby vessels in their type colors - to scale when the chart can show them - each pointing the way her bow does: her true heading; her course over the ground only while she is under way (a stopped ship's course is noise, and the hover tip says so); a dashed circle when she is stopped and reports no heading, because she can then lie any way round. An openable table lists them, giving range, bearing, speed, CPA, TCPA and the age of her last position report, in the order the console acquired them (6.5.1)."));
c.push(P("**A ship stopped at a charted berth** with no heading reported is drawn along the berth she lies at, not as a circle; which end is her bow is not known, and her hover tip says so."));
c.push(NOTE("TWO DRAWINGS OF ONE SHIP", "A contact near your boat is drawn twice, and the two mean different things. The ship in her type color (green for cargo) is the AIS target as she reports herself; the RED OUTLINE over her is the clearance guard's KEEP-OUT."));
c.push(P("The red outline is her CLEAR WATER: half her length round her hull (100 m round a 200 m ship, 10 m round a 20 m boat; the label says how much), with her hull filled inside it, dashed ahead where she will be within the look-ahead while she is under way. A survey line inside it goes round her; the guard slows and holds at its edge; a passage is laid outside it."));
c.push(P("If she anchors or passes so that your boat is already inside it, the guard answers that ship by her hull alone, and does not take the helm to drive you out."));
c.push(P("Both drawings point by the same rule: her true heading; her course only while she is under way; neither for a ship stopped with no heading, which is a dashed circle inside a red disc. A moored ship's course is GPS noise, so it never turns her. The red is drawn over the ship, so a moored ship's outline stays visible on her hull. Hover a ship to read which way she is drawn and why."));
c.push(H3("6.5.1  The traffic card: range, order and CPA"));
c.push(P("**Range.** The traffic card has a range control in NAUTICAL MILES — the same unit the contact list reports each vessel's range in. It opens at 5 nm. Below 10 nm it reads to a tenth of a mile, as the list does, and clearing the box puts it back to 5. The clearance guard's AIS keep-outs are built from the contacts inside this range, and it needs far less: its look-ahead is 45 s."));
c.push(P("The range is a FILTER on an area the service has already collected, not a new subscription — so widening it is instant, and it will not go beyond what was collected (the control snaps back if you ask for more). The row beside it reads something like “3 of 6 in 81 nm”, so you can tell an empty sea from a view you narrowed yourself."));
c.push(P("**During a passage the card shows at least 15 nm:** offshore, 5 nm can show nothing for hours. The range box keeps your own setting and the row beside it starts “15 nm on passage”; a wider setting of yours stands; and when the passage arrives or you drop it, your setting is back on the next update. The guard's AIS keep-outs use the same contacts, as they would if you had set 15 nm yourself."));
c.push(P("**On a Great Lake the control does not apply:** the area is the whole lake and every contact is shown, and the card says so rather than appearing to ignore you."));
c.push(NOTE("STARTING UP", "The two command-line flags that set the AIS area are in kilometers and say so in their names — --ais-radius-km sets what the card opens showing, --ais-collect-km how wide an area the service subscribes to. The card converts for display, so the default --ais-radius-km 9.26 opens the control at 5 nm, and --ais-radius-km 50 would open it at 27 nm."));
c.push(H4("The table's order"));
c.push(P("**The traffic table's order.** The table keeps its own order and does not reshuffle. Contacts stand in the order the console acquired them, whether the card was open or not: a batch first seen together goes nearest first, and a new contact joins at the bottom however near she is."));
c.push(P("To put one where you want her, at the top for instance, drag her row by the grip at its left edge; the rest of the row stays selectable, so an MMSI can still be copied. Clicking a column header sorts the list once by that column, and it then stays in that order."));
c.push(P("A contact beyond the selected range is DELETED from the table, and comes back, at the bottom, the next time she reports from inside it; narrowing the range deletes the contacts it leaves outside. One that sails out of range is deleted as soon as she has crossed, not left on her last report from just inside the line, because the console asks for the contacts the table is holding and reports the ones it still collects beyond the range."));
c.push(P("One that falls silent inside the range is dimmed as not reporting, and keeps her place. You can remove a contact yourself: the x at the end of a row removes her, and she comes back, at the bottom, once she has left the range and come back into it."));
c.push(P("There is no limit on rows; the card scrolls, and the order and your removals are kept across a reload. The headline counts what the table shows: vessels in range, and not reporting; and, when there are any, how many of the vessels the guard is modeling are under way and not placed (6.5.4)."));
c.push(P("**The age column** is how long ago her last position report was made, counted on between updates: seconds under a minute (30s), whole minutes beyond it (5m); for a contact not reporting, her last report's age. It turns amber when she is under way at 2 knots or more on a report over a minute old, which the guard cannot place (6.5.4). Click its header to sort the list by it once."));
c.push(H4("CPA and TCPA"));
c.push(P("The closest each contact will come, and when, assume the contact holds its present course and speed. Your boat is walked ALONG HER PLANNED ROUTE whenever she is being steered along one - a running plan, a Go-To, a transit, an RTH - every turn, each leg at the speed the plan commands on it and the set along it, holding at the route's end; the hover tip says “along her route”."));
c.push(P("On a hold, a stop or the RC transmitter she has no route, and her present course and speed stand in. Along a route the CPA is the closest over the whole route, not the first close pass, and a contact the route only opens from shows its range now and no time."));
c.push(H3("6.5.2  When the card is empty, or the feed is faulting"));
c.push(P("Coverage depends on the data source: it is crowd-sourced in places and genuinely sparse in some operating areas, and an empty table can mean an empty sea or no receiver nearby. The table says which."));
c.push(P("**An empty card tells you which kind of empty.** If the service is tracking traffic but all of it lies beyond your range, the card reads “none within 5 nm · nearest 44 nm of 94 tracked” — the feed is healthy and the answer is to widen the range. If it reads “no vessels in 5 nm yet”, nothing is being tracked anywhere in the collected area at all."));
c.push(P("That is not necessarily a fault either: the public AIS feed is assembled from volunteer shore receivers, and some waters simply have no receiver near them. Measured at the Lewes base, where the feed was healthy and tracking 94 vessels with the closest 44 nm away — nothing in the lower Delaware Bay was reported at all. Where local traffic matters, feed the console a receiver of your own (6.5.3), which runs alongside the public feed."));
c.push(P("**And a third kind**, which is neither: if the feed itself reports a fault — an invalid API key, a connection limit — the layer status shows the upstream’s own message, for example “aisstream: Api Key Is Not Valid”, instead of “connected”. An error the upstream names is never displayed as a quiet sea; if you see one, the fix is at the key or account, not the chart."));
c.push(P("**And a fourth:** CONNECTED, BUT NOT POPULATING. A feed can stay connected and send nothing. When a minute passes with no vessel report at all, the AIS card reads “connected, not populating”, with how long and how many tries, and the alerts card shows a standing alert, “AIS NOT POPULATING”, naming the feed."));
c.push(P("The console then drops the connection and makes it again every minute until vessels arrive; when they do, the alert comes down and a note says “AIS populating again”. If another message covers the alert, the next try puts it back. The contacts still on the chart are the last ones heard, not current positions."));
c.push(P("A minute is far longer than a working feed is ever quiet: at New Castle and Lewes reports arrive about once a second, and at Cape Canaveral, the sparsest water measured, never more than 30 seconds apart."));
c.push(P("**And a fifth, one vessel rather than the feed:** a vessel under way whose position reports come minutes apart. The public feed relays what shore receivers hear, and a vessel beyond their clear range is heard only now and then. Her age cell turns amber past a minute and the guard says it cannot place her (6.5.4); the feed is working. A receiver of your own places the vessels in its range (6.5.3)."));
c.push(H3("6.5.3  Adding your own AIS receiver"));
c.push(P("**Many feeds, one picture.** The layer can run several sources at once and always shows ONE merged picture — a vessel reported by two feeds is one triangle, not two. To add a source:"));
c.push(STEPS([
  "Set the source up:",
  ["a local receiver: an RTL-SDR running AIS-catcher or rtl-ais;", "OpenCPN, relaying everything it aggregates: enable an Output network connection (TCP, port 10110) in its Connections options;", "an AISHub member account: set its username (setx AISHUB_USER ...). Membership requires contributing a feed."],
  "Start the console with the source's option (3.2). Naming an endpoint enables its source by itself:",
  ["--ais-nmea udp:10110 for a local receiver, repeatable for several receivers at once;", "--ais-opencpn 10110 for OpenCPN;", "--ais-source auto,aishub for AISHub."],
  "Read the traffic table's status line: each feed keeps its own health there.",
]));
c.push(P("One dead feed beside a live one reads as a note, not an outage — the layer only calls itself in error when EVERY feed is failing. A slow feed can never drag a live one backwards: a polled report older than the position already shown is discarded, though its vessel name and type still fill in."));
c.push(P("**Which feed's position is shown.** A receiver of your own and an AISHub account rank together, above the public feeds: between those two the fresher position is shown. A public feed's position takes over once the one shown has gone a minute without a report while she is under way, or three minutes while she is stopped, counted from when that report was made, not from when a feed last listed it again."));
c.push(H3("6.5.4  How the clearance guard answers a contact"));
c.push(P("Contacts are also KEEP-OUTS the clearance guard acts on: the hull each broadcasts, or 20 x 8 m assumed, swept ahead while she moves. A contact on the survey line slows, holds or steers the vessel exactly as a pier does."));
c.push(P("The guard watches contacts wherever a keep-out model is in force, open water read clean included (6.2.1). Where there is NO model - the Nogo row gives a reason in amber - it does not assess contacts at all: keep the lookout yourself."));
c.push(P("While a run is in progress with the guard off, the alerts card says so in red - GUARD OFF, with the reason and what is not being watched: shore, depth and other vessels (11.1.7)."));
c.push(P("The guard answers once she comes within 50 m of the vessel, or further out on a hull that needs the water to shed her speed first. For the DriX that is about 90 m at her real 6.2 kn, 96 m at 7 kn and 131 m at 14 kn, measured from her own logs: she slows to LOW in gear, at idle, and needs about twice the water a coast would. The console's own one-second delay in getting the command to her is included."));
c.push(P("Once the contact has cleared the line, the survey comes back on its own, 100 m back down it."));
c.push(P("**A Go-To, a return-to-home or a transit** held for a contact gets the same answers in its own words (GO-TO HELD and so on): it carries on by itself once the rest of its way reads clear of her, the console routes round her as soon as she is on station, and either way the vessel still holds at the leg's end point."));
c.push(H4("Which contacts count, and for how long"));
c.push(P("A vessel with no way on stays in the model for an hour after her last position report; one under way for ten minutes. Her name and particulars come in messages of their own, and they do not make her position any younger. A contact whose last report is more than about seven minutes old at under 2 knots, or whose status says anchored, moored or aground while she is doing under 3 knots, counts as not under way: her hull stays where she reported it, with no dead reckoning and no sweep ahead of her."));
c.push(P("**A vessel under way on an old fix** is carried at most a minute: her keep-out stands where her last report puts her, carried 60 seconds along her course and swept ahead from there. Past a minute at 2 knots or more the guard cannot place her, and says so. A note names her once, and again no sooner than ten minutes on; her keep-out is drawn dotted with the age of her last fix; her ship is dimmed and her age cell amber; and the card's headline counts the modeled vessels under way NOT PLACED. If the guard is answering her, the guard bar's reason ends by saying how old her fix is. A note says when she is placed again."));
c.push(P("Keep the lookout on such a vessel yourself. Internet AIS fixes can come minutes apart; a receiver of your own places the vessels in its range (6.5.3)."));
c.push(H4("The way round keeps one ship-length from her center"));
c.push(P("The way round, and the way in to a point chosen beyond her, keep at least her broadcast length (20 m where it is assumed) from her center and at least the guard's standoff plus the buffer from her hull, whichever is further, on the shorter side of her. Only the contact being routed round gets that margin, and the survey is picked up at the first point of the line past it."));
c.push(P("Held OFF the lines - on a turn, or on a transit such as the way out to the first line - it is picked up at the first point of the route past her, never at a waypoint short of her (the bar says she was stopped off the coverage lines). The escape keeps a wider berth: her hull grown by her length."));
c.push(H3("6.5.5  Getting past a contact on the survey line"));
c.push(P("When she is held for a contact that STAYS on the line:"));
c.push(STEPS([
  "Read the guard bar: it says she is held for the contact, and that the console routes round her NOW.",
  "To leave it to the console, do nothing. As soon as she is on station it routes round the contact itself, as if she were a buoy or a dock, to the first clear point of the line beyond her.",
  "To choose where she picks the line up, right-click the line BEYOND the contact and choose RESUME FROM HERE before she has stopped. She is routed round the contact to that point and carries on.",
  ["Resuming the same line where she left it is refused: it would meet the contact again."],
  "If the bar says the way round is NOT RUNNING or was REFUSED, read the cause, and press ROUTE ROUND HER NOW to try again at once.",
  "To end the hold instead, press STOP.",
]));
c.push(P("**The console does not wait for your answer:** it routes round her as soon as she is on station, so the window for answering yourself is the time she takes to stop, not a count of seconds. The guard bar says the console routes round her NOW, and carries no count at all."));
c.push(H4("Met under way, she is routed round without stopping"));
c.push(P("A contact met UNDER WAY is routed round WITHOUT stopping. The moment the guard first slows the vessel for a contact on her track - twenty to forty-five seconds before she would reach her - the console lays the way round (the route search runs beside the page, never under it) and splices it into the RUNNING plan, so she turns onto it with way on and the run never leaves 'running'."));
c.push(P("The stop is the FALLBACK, taken exactly where it earns its keep: no way round found in time, the route worker unavailable, a stale feed, or the guard already acting. The stop is what banks the remainder for the way round to resume, and once she IS on station, everything in this section stands word for word. A charted feature keeps the stop: a pier cannot move (6.5.8)."));
c.push(H4("Route round her now"));
c.push(P("ROUTE ROUND HER NOW asks for a try THIS frame and tells you why if that try cannot run, where the console's own tries say nothing until the answer changes."));
c.push(P("**If the way round is not running** the console says so, with the cause: the guard itself held or steered her while it was being set up, or the vessel answered Start with its station-keep plan. The survey remainder and the hold for her stay as they were; ROUTE ROUND HER NOW tries again at once, and the console keeps trying itself, with no spacing between tries and no timing of any kind in this maneuver."));
c.push(P("A try that found nothing is asked again as soon as anything that could change the answer has changed: a fresh AIS report, a fresh chart read, a different route, or her own position. Round CHARTED water the AIS clock is not one of those, because a pier does not move: there it waits for the chart, for her own position, or for the traffic to be somewhere else. A report that puts every contact where the last one did changes nothing and earns no second try, so the console does not re-run a doomed search against a pier."));
c.push(P("It is not simply asked on every frame because a try which gets as far as planning the way in runs a route search on the page's own thread, and one of those has been measured at eleven and then nearly eighteen seconds - at four a second it would stall the page and the clearance ladder with it."));
c.push(P("While the way round is being set up the guard stands by below its in-extremis rung, for at most 10 seconds; in extremis it still takes the helm, and the way round then stands aside."));
c.push(H4("Route round a contact from her own menu"));
c.push(P("Right-click the contact herself and the menu offers ROUTE ROUND <name>. While the guard holds the survey for her, it is the way round now; on a survey still running or paused, the plan is amended round her at one ship-length, with no hold."));
c.push(H3("6.5.6  Rehearsing a contact in the simulator"));
c.push(P("In the simulator the chart's right-click menu can place traffic for the guard to meet, so the whole sequence can be rehearsed before it matters:"));
c.push(STEPS([
  "Right-click the chart by a survey line and choose PLACE A TEST CONTACT HERE: a moored 20 x 8 m hull is snapped onto the nearest survey line, lying across it.",
  "Run the survey. The guard treats the test contact as real traffic, so you see it slow, hold and route round her (6.5.4, 6.5.5).",
  "When you are done, right-click the chart and choose CLEAR TEST CONTACTS.",
]));
c.push(H3("6.5.7  Holding station: the hold stands"));
c.push(P("**While she holds, the hold stands:** the guard does not end its own hold because a station-keeping boat reads clear, and a hold is flown at the slowest speed that still makes way against the set, never the transit speed."));
c.push(P("**Pause on the guard's hold** stops the prop, but if the set then carries her toward the hazard the guard resumes the hold she was paused on, which takes her back to its own point, and says BACK ON STATION; it does not hold her where she has drifted to. STOP ends the hold."));
c.push(P("**On station the guard judges the drift.** A boat already station-keeping - at a plan's end point, on your Hold, at an escape's point - is being steered back to her point, so the guard does not fly her own hunting or arriving speed out 45 s: it asks whether the drift would carry her in."));
c.push(P("In extremis the helm still acts; a drift that reaches a hazard beyond a decision's worth of time reads HOLD on the bar, said once and commanding nothing, because she is already holding. So a boat hunting round her home point does not flash SLOW and \"Clear ahead again\", and a survey that arrives on its end point with a hazard beyond it is not held there - its end-of-plan RTH fires."));
c.push(P("While she holds, the certified clear water round her hold point (the disc she may drive straight back within) is re-measured every 2 s against the chart and the contacts. When a contact moors inside it she is sent the smaller disc and a note says so, and a disc too small for a hold point in the set is flagged once as a CROWDED hold point - move her, or take the transmitter."));
c.push(P("A Route round, or any chart-menu row, that fails with an error says so in a banner, and says whether anything was sent."));
c.push(H3("6.5.8  A hold for charted water"));
c.push(P("**A hold for charted water is routed round the same way.** A pier, a shoal, a wreck or a restricted area that stops the vessel opens the same maneuver a contact's does, on a survey line and on a Go-To, a Return-to-Home or a transit leg alike: the console lays the way past the feature and picks the plan up beyond it as soon as she is on station."));
c.push(P("The margin is the one THAT PLAN was laid at, and a leg and a coverage line are not laid at the same one. A Go-To, a Return-to-Home, a drawn transit and an Upload's transit legs keep the turn radius at the transit speed (about 21 m on the DriX at HIGH); the coverage lines keep the guard's own standoff, which in calm water is your keep-clear buffer."));
c.push(P("The way round keeps whichever of those the plan it is picking up was built with, so it can never hand the vessel back onto water that plan refused. The run IN to the pick-up is held to the same margin: judged at the guard's buffer instead, the straight leg from where she was stopped to the pick-up could drive her in 10 m off a pier face on a plan that required 21."));
c.push(P("**That margin is hers alone, though.** Every OTHER charted feature at the pick-up is judged at your keep-clear buffer, not at the plan's margin, because the pick-up is a point on the plan you already approved. Holding a coverage line clipped 6 m off a quay wall to 21 m from that quay would refuse the whole maneuver along the line's length and leave her stopped indefinitely, blaming a dock that was 21 m clear ten meters further on."));
c.push(P("It is NOT a ship-length, which is a contact's rule: a ship swings and may get under way, and she broadcasts a length to measure it from; a pier does neither and is already its own shape on the chart. The banner says the distance it kept, in meters, rather than naming a ship-length it does not have."));
c.push(P("**Where there is no way round, she carries on by herself, slowly.** A pier does not clear the line, so the return a contact gets is not offered for one. Where the way round was refused, the console reads the plan it kept from where she lies. Once that has read clear at the slowest speed that makes way for four seconds, she carries on with it at that speed. A survey line is picked up twelve boat lengths back where that way is clear too, and otherwise where she was stopped."));
c.push(P("The guard watches her as on any plan, and gives the plan's speed back once she is twelve boat lengths away and the way reads clear at that speed. The console tries this once from each place. Held there again, she holds for you, and a banner says so. Your next command gives every place its one try again."));
c.push(P("Until the way on reads clear the guard bar says what is in the way: the AIS feed is not answering, at low speed she would come within the buffer, the straight way in is not clear, the plan runs into the chart farther on, or no speed of hers makes way against the set. She does not carry on by herself while the traffic round her cannot be checked, so on a console with no AIS service she always waits for you. She also waits for you while she is paused, and after the console has steered her clear of charted water in extremis: there the set was carrying her in. Your own ways out are always there: the buttons on the bar, RESUME FROM HERE at a point beyond the feature, or a new command."));
c.push(P("**Stopped inside the keep-clear buffer, the way round is also the way out of it.** The console walks that route before it lets her go. Where it takes her out within 20 s, and no more than a quarter of a meter nearer the feature on the way, she flies it at the slowest speed that makes way, and the guard bar reads SLOW: 'inside the keep-clear buffer, and the route she is on takes her out of it'."));
c.push(P("With her bow still toward the feature there is no such way out yet. She is held and started again, a little farther round each time, until there is one, so you may see several short holds in a row. Only the console's own way round is let go like this: any other order you give her from inside the buffer, a Go-To included, is held as it would be anywhere."));
c.push(P("ROUTE ROUND <name> over a CONTACT is refused while she is held for charted water, because that contact is not what stopped her."));
c.push(NOTE("WHAT A CHARTED HOLD USUALLY MEANS", "The route was already planned to keep the same standoff off that feature which the way round keeps, so a hold for charted water means the chart and the plan have come apart. If a charted hold happens somewhere you did not expect one, look at the chart and the Nogo row before you let the run carry on, and consider Hold, Upload and Start to re-plan against what the console can see now."));
c.push(P("It is worth understanding before you trust the maneuver. The two models come apart when the chart was read again and moved, a read was discarded, or she is off her line in a set. The way round puts distance between her and the feature the guard is actually measuring - that is real, and it is why it runs without asking. What it is NOT is a second opinion about the chart."));
c.push(P("**Where it would put her back at the same place it refuses and says so**, naming what the hold is really about. A line already clear of the feature along its whole length gives the walk nothing to find. A way round that moves her nowhere would cancel the guard's own hold, spend the remainder and hand her back onto the track she was stopped on - hold, 'ROUTED ROUND', hold, with nothing changed and the offer on the bar destroyed each time round."));
c.push(P("She keeps holding instead, until the way on reads clear from where she lies, and the remainder stays banked and the bar stays live. One step along the plan IS somewhere, though: a pick-up a few meters on, clear of the feature at the standoff her plan was laid at, is a real maneuver and is flown."));
c.push(H4("Past the line's end"));
c.push(P("The guard looks ahead along the ROUTE, so what it holds her for can lie beyond the end of the line she is on: in the turn, the hop, or the next line. A shoal the falling tide raises into a line's turn is one; a way round that asked only the rest of that line would find nothing to route round, and be refused for as long as she held there."));
c.push(P("So for a charted feature it walks the route past the line's end and picks the plan up beyond the feature, the way in routed round it. The rest of the held line is left, and the note says how much, and whether the turn, the next line or the line itself ran into it."));
c.push(P("It walks only the survey she is on: never on into another survey's line, or into a transit, which is planned at the transit standoff. With nothing on the way to the next line's end, it says what lies further on instead of offering a way round that would move nothing. A contact keeps the walk along the line, since she moves."));
c.push(H4("When the way round is refused"));
c.push(P("The bar says when the way round was REFUSED, with the reason, and when it tries again by itself: for charted water only when something its answer depends on changes (the chart, the water, the traffic, her position, the plan or the standoff); for a contact at the next AIS poll. Paused, it tries nothing until you resume the hold."));
c.push(P("A try that could not start reads did NOT RUN, and one that failed partway (a command refused or unanswered) reads FAILED, with its cause. Each one goes into the session log."));
c.push(H3("6.5.9  Coverage a moored vessel is sitting on"));
c.push(P("**Coverage a vessel is sitting on is struck.** Where survey lines run in among berths, the plan's own next waypoints can lie under a moored or anchored vessel. The way round strikes that coverage rather than refuse (CANNOT RESUME FROM HERE) and leave her station-keeping until you act: the occupied waypoints come off the front of the way on, and the survey resumes at the first waypoint nobody is on."));
c.push(P("The test is the same one a refusal would use, so exactly what would have been refused is what is struck. The banner says how many waypoints and on which lines, and names who is sitting on them."));
c.push(P("The struck stretch is recorded on the plan (it survives a reload and a console restart), and the console WATCHES THE WATER for you over every banked stretch. RE-FLY appears beside Start at the strike - disabled, saying why, while a berth is occupied."));
c.push(P("When a stretch's waypoints test clear of moored traffic on a fresh AIS read (the same test that struck them), a banner says so once and the button lights and FLASHES. A berth that re-occupies re-arms its announcement, so the clearing you can act on is never the one left unsaid."));
c.push(H4("Re-flying struck coverage"));
c.push(P("When the banner says a struck stretch is clear:"));
c.push(STEPS([
  "If more than one stretch is banked, pick the one you want in the selector beside RE-FLY.",
  "Press RE-FLY, lit and flashing beside Start. She is routed from wherever she is to the struck stretch and flies it, with Continue's own questions and protections (4.3.3).",
  "To drop a record you no longer want, press the x beside RE-FLY.",
]));
c.push(P("Flying it is always your press, never automatic, and every failure keeps the record. A torn, stale or unanswered AIS feed reads 'cannot tell', never 'clear', so RE-FLY waits for a real read; and while the clearance guard is holding the plan she was flying, RE-FLY stands down rather than spend that held remainder."));
c.push(P("Only a vessel NOT under way strikes coverage - one under way clears the water herself and nothing of the plan is given up for her. When EVERY remaining waypoint is under somebody, the console still refuses, in those words: abandoning the whole remainder is your decision, not its."));
c.push(H3("6.5.10  Ships at a berth are routed round"));
c.push(P("**A ship at her berth is routed round.** A Go-To, a Return-to-Home, a drawn Transit and the transit legs of an Upload are planned clear of every vessel the AIS shows NOT under way - moored, at anchor, or simply stopped - as clear as of a pier, at the same standoff. The END of a Go-To, a Return-to-Home, a Transit and a passage section is held off her as off a pier (8.1.3)."));
c.push(P("The banner names the ones the route passes near: “clear of NORD LOGOS (132 x 22 m, moored) (AIS)”. The console reads the traffic along the whole route as it plans, not only near the boat, and reads it again before a plan made again after a wider chart read. Each command plans with its own read: another command planning at the same time does not empty or replace it. A vessel under way is not planned round - she will not be where she was - and the clearance guard answers her on the water."));
c.push(P("**A stale read is said.** A read of the traffic more than 40 seconds old - a plan made again whose read got no answer, say - is laid round none of them, as with no read at all. The Go-To's, Return-to-Home's or Transit's banner then says so with the read's age: `NOT laid round the vessels not under way - the AIS read is 52 s old`. The age is judged when the route search was asked for, however long the search then waits."));
c.push(P("Survey lines already committed are never moved for a ship. A NEW pattern's Punch Out clips its coverage round every vessel the AIS shows not under way at that moment, exactly as it clips round a pier, and the punch summary says how many it clipped round."));
c.push(P("**Four more places are checked against them:** the point an Upload split at a held survey waits at (9.9.6); the end of a held Go-To, Return-to-Home or transit when you resume it - a vessel berthed there since refuses the resume, and nothing is sent (11.1.8); the way back in when a held survey or leg resumes, which is routed round them (11.1.8); and a Search pattern, whose legs clip round them as a punch's lines do (10.1). The Passage tab plans a passage's ends on the chart alone: each section's end is held off them as the section is sent (8.7.4)."));
c.push(P("A vessel that arrives after the punch is answered on the water - and coverage she settles on is struck at the resume - your RESUME as well as the console's own - and offered back by RE-FLY when she sails (6.5.9), never silently flown through. With the AIS service not running, routes are planned from the chart alone."));
c.push(H3("6.5.11  Arriving: she comes in slow"));
c.push(P("**She comes in slow.** At the end of a Go-To, a Return-to-Home or a drawn Transit the hold point may be close in to a dock or a ship, so she does not run onto it at her transit speed."));
c.push(P("On a hull that slows in gear (the DriX) the console slows her to the speed she holds station at - LOW in calm water, faster only if the set needs it - where her slow-down must begin, then stops the prop and lets her drift the last stretch, so she arrives at about a knot and station-keeping takes over. From 14 knots in slack water she begins slowing about 130 m out and the prop stops about 50 m out."));
c.push(P("If the drift ends short of the hold point she comes on under power at a walking pace - one knot through the water, or as much more as makes half a knot good against a current on her nose or across her. So in such a current she comes in slowly and crabbed, never stopped short of the point, and the Shaft row shows her speed through the water."));
c.push(P("A strong current on her quarter is different: to stay on her line she is run faster than a walking pace, the current carries her on as well, and she can reach the hold point at two knots over the ground or more."));
c.push(P("The Intent card says how she will arrive (“coming in on the drift - slowed in gear to low first, then the prop stopped ...”), the RUN block says when she is slowing for it (“SLOWING to low ... before the drift-in”), and the mission card says DRIFT while the prop is off and how far she has left to drift."));
c.push(P("Where the drift cannot be flown safely - a keep-out on its track - she is still slowed to that speed, at the hold point itself, and the Intent card says the prop is not stopped. A hull with no measured slow-down arrives without this slow approach."));

// 7 ---------------------------------------------------------------------------
c.push(H1("7  Environment, tide and the water level"));
c.push(H2("7.1  The water level is part of the safety model"));
c.push(P("Charted depths are referenced to a datum, not to the water that is there now. The console fetches the live level from public tide stations and ADDS it to charted depths before deciding what is too shallow. That correction is not a readout — it changes which water the vessel will enter. It is kept current: as the level changes during a run, the keep-out model is rebuilt, so water and charted rocks that a falling tide makes too shallow come back into the model the routes and the clearance guard use."));
c.push(P("**On a river chart no level is added.** The US Army Corps of Engineers' river charts give their depths below the river's own low-water reference plane, which the river stands above nearly all the time - not below the tide's datum. A tide station's level has nothing to do with that plane, so the console reads a river chart's depths, rocks and soundings as charted, whatever the WATER LVL row says."));
c.push(P("Where NOAA's charts cover the water, their depths still take the correction. The chart source card says which applies: on a river chart, Datum reads river low-water reference and Correction reads none."));
c.push(P("**Nor on another country's chart** (6.3.4). Its depths are read as charted, or with 0.5 m taken off where they are charted below a mean level. A level you type is not added either."));
c.push(H2("7.2  How far away is the tide you are using"));
c.push(P("A tide gauge reports the level near ITS OWN station. The console interpolates the nearest few and bands the result by distance to the nearest contributing one:"));
c.push(TBL(["Band", "Shown as", "Applied to depths?"], [
  ["local", "Normal", "Yes"],
  ["far", "Ghosted and italic — indicative only", "Yes"],
  ["remote", "Heavily ghosted, amber, stated plainly", "NO — routing falls back to chart datum"],
  ["stale (any distance)", "Heavily ghosted, amber, with its age", "NO — routing falls back to chart datum"],
], [1400, 4960, 3000]));
c.push(P("The reading also says how OLD it is: the WATER LVL row reads `+0.19 m · 11 min`, timed from the station's own observation. A live level is normally five to seventeen minutes old. One older than 25 minutes means nothing newer has reached the console, and it is treated like a remote reading - shown, with its age, and not applied."));
c.push(P("**Surge.** The row under WATER LVL is NOAA's surge forecast (STOFS-3D) at the nearest tide station it covers: how far its forecast water runs from the tide prediction over the next 24 hours - the lowest and when, or the highest when it never runs under. It is in the caution color when it runs 0.15 m or more under."));
c.push(P("Hover the Surge row for the station, how far it is from you and how old the forecast is. Where your tide station has no STOFS point of its own, the nearest point within 5 km stands in, and the tooltip names both (at New Castle, Fort Point's for Seavey Island)."));
c.push(P("The surge forecast changes no depth: the water now is still the gauge's. A passage's sections are planned on the lower of the tide prediction and this forecast, and say so when the forecast set it."));
c.push(P("A reading from another stretch of coast is shown so you can see what it says, and is not allowed to credit the vessel with depth nobody has measured here. An operator's manual override is always applied and never ghosted — it is your number."));
c.push(NOTE("RESIDUAL RISK", "The chart datum is a LOW-water reference, so when no correction is applied, charted depths are conservative — except when the real tide is BELOW datum, where they become optimistic. If you are working a big negative tide, set the water level manually."));
c.push(H3("7.2.1  Checking the tide you are using"));
c.push(P("On the vessel-status card:"));
c.push(STEPS([
  "Read the WATER LVL row: the level, and its age timed from the station's own observation - `+0.19 m · 11 min`.",
  "Check the age. A live level is normally five to seventeen minutes old; one older than 25 minutes is shown with its age and NOT applied.",
  "Check how it is drawn: normal is local; ghosted and italic is far, indicative only but applied; heavily ghosted and amber is remote or stale, and routing falls back to chart datum.",
  "Read the Surge row under it, and hover it for the station, its distance and the forecast's age. In the caution color, the forecast runs 0.15 m or more under the tide prediction.",
  "If the level is not applied and you need a correction, or you are working a big negative tide, enter the level by hand (7.3.1).",
]));
c.push(H3("7.2.2  When the console ignores the water level"));
c.push(P("The console adds the live water level to charted depths except in these cases, where it ignores the level and routes on chart datum, the depths as charted:"));
c.push(B("**Remote:** the nearest station in the reading is more than 75 km away. The WATER LVL row is heavily ghosted, amber and italic, and ends `⚠ (datum)`; hover it for how far away the station is. If you know the local level, enter it by hand (7.3.1)."));
c.push(B("**Stale:** the reading is more than 25 minutes old, timed from the station's own observation. The row shows its age and ends `⚠ (datum)`, drawn the same way. What to do: 13.7.1."));
c.push(B("**No reading:** no station near her has a live or predicted level, the tide service gives no answer, or she has no position fix yet. The row reads `--!` in amber, and the note under `WATER M` on the Path planning card says why. If you need a level, enter it by hand (7.3.1)."));
c.push(B("**On a river chart:** the Corps' river charts' depths take no level at all, not even one you type (7.1). With her in one, the chart-source card reads Datum `river low-water reference` and Correction `none: river depths as charted`."));
c.push(B("**On another country's chart:** the Dutch and German charts' depths, and Norway's depth data, take no level either, live, predicted or typed (6.3.4)."));
c.push(P("A far reading, from 25 to 75 km away, IS applied: ghosted and italic, indicative only. A predicted level, used when no station near her has an observed one, is applied too, marked `~` in amber. A level you type is always applied, marked `*`."));
c.push(P("**Both rows say whether it is applied.** `⚠ (datum)` on the WATER LVL row says chart datum is in use. The chart-source card's Correction row leads with what is added to the charted depths: `+0.19 m live`, `+0.19 m predicted` or `+0.40 m manual override` - or, in amber, `none: +0.19 m NOT applied` and why: the station's distance, or the reading's age."));
c.push(P("Planning ahead uses other water than the live level: Punch Out cuts a survey's lines at the lowest water predicted over its flight (9.5.3), and a passage's sections are planned on the lower of the tide prediction and the surge forecast (7.2)."));
c.push(H2("7.3  When the tide service cannot be reached"));
c.push(P("The console keeps asking the public tide service for the level, and simply falls back to chart datum when it cannot get one — the conservative direction. The WATER LVL row on the vessel-status card is where you see what is being applied, and the chart-source card states the correction together with the datum it corrects to."));
c.push(P("A failure at the far end therefore costs you the correction, not the run. If you need one while the service is down, enter the water level by hand (7.3.1): a manual override is always applied, and it is the answer for a big negative tide."));
c.push(NOTE("NOT A VESSEL FAULT", "A tide failure is an outage at a public data service, not a problem with the boat. The console keeps running and simply falls back to chart datum for depth decisions, which is the conservative direction."));
c.push(H3("7.3.1  Entering the water level by hand"));
c.push(P("Under ROUTE RULES on the Path planning card:"));
c.push(STEPS([
  "Type the level, in meters above chart datum, into `WATER M` and press Enter.",
  "Check the WATER LVL row on the vessel-status card: it shows your level marked `*`, with no age, never ghosted, and the note under the box reads `manual override` and the level. A manual override is always applied; the chart-source card's Correction row reads `manual override` after it.",
  "To go back to the live level from the tide stations, delete the number from the box and press Enter. The row shows the station's level and its age again.",
]));
c.push(P("**Your level stays in force** until you clear it, and while it is in force the row shows it, not the station's: clear it to see the live level again. The box shows it after a page reload too, and a level typed or cleared in one chart tab reaches every other at once. Restarting the console clears it, and so does a change of port."));
c.push(P("**A change of port clears it.** Switching to another port, finding one or adding one drops your level, and the port-change note, in every open chart tab, says which level was cleared and which now stands. The level is then read from the stations nearest her: with the simulator, chart datum until its first reading at the new port; with a real vessel, the reading where she is, which a change of port does not move. Type your level again if it holds at the new port. A refused change, or a pick of the port already in force, clears nothing."));
c.push(H2("7.4  Wind and sea"));
c.push(P("Real wind and wave observations from nearby public buoys push the SIMULATED vessel off track. There is no environment card: what the weather is DOING to the vessel is reported on the vessel-status card, which is what you steer by - WIND (speed and the direction it blows FROM), SEA (height, period and direction), and SET / CRAB, the resulting drift and the angle the vessel is holding into it to stay on the line."));
c.push(NOTE("SIMULATOR ONLY", "Environmental forcing is a property of the simulator. Against a real vessel the console reports no wind, sea or density: the WIND and DENSITY rows read `-- (sim only)` and SEA reads `--` (7.4.1). The WATER LVL, Current and SET / CRAB rows are still reported, but nothing the console does changes how the vessel behaves — the water does that."));
c.push(P("On a real link the console does not read the buoys or the water's density at all, and the session recording carries no buoy rows. The next simulator link starts both again. A wind or sea you set yourself, and the on/off switch below, are kept across it."));
c.push(P("The forcing can be overridden or switched off, but over the API only: `POST /api/env` with any of the wind and sea fields, or `enabled:false` for a deterministic calm run - no wind, no waves and no tidal stream applied to the simulated vessel, while the Current row still shows the forecast. Switched back on (`enabled:true`), it reads the buoys and the water's density at once. Nothing on screen changes it, which is deliberate: it is a rehearsal control, not a helm control."));
c.push(H3("7.4.1  Reading the weather rows"));
c.push(P("**The current row is not the set.** Current is a FORECAST of the stream at her position - a prediction, not a measurement - given as its speed and the direction the water flows TOWARD, in degrees true. SET / CRAB is the drift she is actually fighting, wind leeway and stream together, with the direction it sets her toward, and her crab angle: her heading minus her course made good."));
c.push(P("**The set on a vessel that does not report one.** The guard, the planner and the hold margins all size themselves to the set on the telemetry. A vessel link that reports no set of its own is given NOAA's FORECAST of the tidal stream at the vessel's position instead, and the SET / CRAB row says “stream forecast”."));
c.push(P("That is what the console then works to, and the wind's leeway is not in it: in a strong wind the set the vessel is actually fighting is larger than the row says, and so are the margins she needs."));
c.push(P("**The wind and sea rows** are blended from the nearest NOAA buoys, and the age on the row is that of the oldest report in the blend; a buoy whose last report is over two hours old is left out while a fresher one is in reach."));
c.push(P("G on the WIND row is the buoys' own peak gust, blended like the wind: the simulator's gusts reach it, up to twice the mean, with their own timing and veer, and with no gust reported they take the simulator's default size."));
c.push(P("**The density row** is the water's density at the surface at the vessel, worked out from the salinity and temperature measured at the nearest stations, or an estimate. A `~` after it means part of it is estimated, and the tooltip says which. The simulated hull's drag and wave drift use it; between fresh and salt water it changes the wind-driven drift by about 1%, and until the first reading the simulator uses fresh water. Like WIND and SEA it is a simulator row: on a real link it reads `-- (sim only)`."));
c.push(P("**Before the first reading** the Density row says why it has none: `waiting for a GPS fix`, `reading the nearest stations`, `not read yet - the last read failed`, or `environment switched off - not read`."));
c.push(H3("7.4.2  The current the simulator sets her by"));
c.push(P("The Current row is the tidal stream at the vessel's position, built from NOAA's tidal current predictions at the stations round her and, where a model covers the water, that model calibrated to those stations. The simulated vessel is set by the stream at wherever she is, moment by moment, so a run up a river meets the flood or the ebb as it strengthens and slackens along the way."));
c.push(P("Hover the row to see what it was built from: the stations, how far off each is and its share, and the model with its correction, or why no model is in it. Where there is neither a station within 3 km nor model water, the row says so and the simulator applies no stream there."));
c.push(P("If a source cannot be read - a model's server not answering - the row says what failed and when it will be asked again: after a minute, then after 2, 4 and 8 minutes, then every 15 minutes."));
c.push(P("At New Castle the stream is NOAA's predictions for the Piscataqua; at Lewes, the Delaware Bay model with the stations; at Honolulu and Pago Pago, the PacIOOS models."));
c.push(H3("7.4.3  Buoys drift in the simulator"));
c.push(P("A floating buoy lies anywhere within its watch circle (6.4.2), and in the simulator it is not where the chart prints it. The chart page gives the simulator its floating buoys, each with its circle, and each buoy within 2 km of her is laid downstream of its charted position by the stream at the buoy."));
c.push(P("It lies at the edge of its circle in a stream of 1 knot or more, that share of the radius in a weaker one, and at its charted position at slack or in a calm run. It swings round as the stream turns, over a couple of minutes."));
c.push(P("The chart draws each buoy that lies off its charted position as an orange ring, with a dashed line back to where it is charted. A mooring buoy moves within its own circle, with no boat modeled on it; a buoy whose depth the chart does not give stays where it is charted."));
c.push(P("**Her passes by them.** As she passes a buoy the simulator writes down, in the session log, her hull's least clearance from where the buoy really lay and from where it is charted, how far off its charted position it lay, and its circle."));
c.push(P("The BUOYS row on the vessel-status card (4.3) reads the last pass: the buoy, her clearance from where it lay and, in brackets, from its charted position. A pass within a meter of her hull is a STRIKE: the row counts it and the banner says it. The planner, the clearance guard and Punch Out still use the charted positions: the drift tests the margins they plan with, and does not steer her."));
c.push(P("Her passes and strikes are counted from where she was last put down. A Reset, a Spawn here, and a change of port or vessel start them over, and the row reads `no pass yet`; the session log keeps every pass."));

// 8 ---------------------------------------------------------------------------
c.push(H1("8  Direct behaviors"));
c.push(P("These need no survey plan. All of them require ARM, and all of them route clear of the keep-out model."));
c.push(H4("The Path planning card"));
c.push(P("Everything you draw a path with is on ONE card, always loaded: in the controls window when it is open, otherwise on the chart, where ▾ folds it to its tabs. Its tabs are Survey (chapter 9), Search (10), Transit (8.2), Passage (8.7), Go-To (8.1) and Waypoints (9.6), in two rows."));
c.push(NOTE("A TAB ONLY CHOOSES WHAT THE CARD SHOWS", "DRAW, in the card's head, is what makes a click on the chart draw - so a click to look at the chart is never a point added to a plan."));
c.push(H4("Drawing a path on the chart"));
c.push(P("On the Path planning card:"));
c.push(STEPS([
  "Choose the tab for what you are drawing. A tab with nothing drawn yet arms the chart itself when you choose it.",
  "Otherwise press DRAW in the card's head. Waypoints never arms itself, because a click there ADDS a waypoint: its button reads EDIT.",
  "Click the chart. While the chart is drawing it says so at its top: DRAWING SURVEY PATTERN · ESC TO STOP.",
  "Press ESC, or Draw again, to put the chart back to panning. Add to plan, Follow, Sail passage and Go do the same.",
]));
c.push(H4("Route rules"));
c.push(P("ROUTE RULES, under every tab, is what every behavior routes by: Min depth, Water, Buffer, Transit kn, No-wake kn, Open water, Channel first, Natural channels, Channel rocks and the chart features kept clear of. It is the only place they are set: the command bar has no Buffer, Min depth or Transit kn."));
c.push(P("Open water, Channel first, Natural channels and Channel rocks each change how the NEXT route is planned, and re-plan nothing already planned. The LINES table's transit and RTH rows are the exception: they are routed again when any of the four changes."));
c.push(P("Route rules starts FOLDED to one line that names its values - “min 2 m · buffer 5 m · water auto · transit 7 kn · no-wake 5 kn” - so a tab's own controls are not buried under it. Click its heading to open it, and again to fold it. A fold you set is kept in that browser."));
c.push(H4("Waypoints and end of plan, and the rest of the card"));
c.push(P("WAYPOINTS AND END OF PLAN, under Route rules on every tab, holds the arrival radius (Arrival m), the approach radius (Approach m) and the End of plan (11.1, 11.5). It starts folded the same way. The plan as a whole - its waypoints, its length and CLR PLAN - is at the card's foot."));
c.push(P("The card's type is large, and the card wide enough to keep its rows on one line; the ROC card opens beside it. Each folding section's title - these two and the Survey tab's three - is larger, bold and light blue, over a light blue line, so the sections read apart at a glance."));
c.push(P("A gray note under a control appears only when it adds to what the control shows - the run a lead adds, an eased turn's spiral, a speed no selector can show - and not to repeat it: with no lead, or Arc, there is no note."));
c.push(H2("8.1  Go-To"));
c.push(P("Go-To sends the vessel to a point. She drives there, around anything in the way, and station-keeps on arrival - unless End of plan is RTH, the default, which then sends her home (11.5), after the plan's End wait if one is set. Give it from the chart menu (8.1.1) or from the card's Go-To tab (8.1.2)."));
c.push(FIG("path-planning-goto.png", "The Path planning card on its Go-To tab: click the point or type it, and the tab gives its bearing, range and time before anything moves.", { maxIn: 4.6 }));
c.push(H3("8.1.1  Sending the boat to a point on the chart"));
c.push(P("From the chart menu:"));
c.push(STEPS([
  "ARM the console (2.2) and make sure the transmitter's autonomy switch is forward. The GO-TO HERE row is grayed until the vessel is armed and clear of E-STOP, and says so beside itself.",
  "Right-click the point on the chart and choose GO-TO HERE.",
  "Read the banner: it says whether the route was direct or routed, and how many waypoints it used.",
  ["If no clear route exists the command is REFUSED and the blocking feature is highlighted: see 13.2. The point stays on the Go-To tab, to correct and send with GO (8.1.2)."],
  "On arrival she station-keeps there, unless End of plan is RTH (11.5): then she goes home, after the End wait if one is set.",
]));
c.push(P("The menu row is a shortcut to the command, never past the arm gate. Before it commands, GO-TO HERE fills the Go-To tab with its point - latitude, longitude, bearing and range - so a Go-To the console refuses (a point well inland, say: 8.1.3) leaves the point there to correct and send with GO. A point on the shore or a pier, within reach of water she can hold in, is held off, not refused (8.1.3)."));
c.push(H3("8.1.2  Sending the boat to a typed latitude and longitude"));
c.push(P("The card's Go-To tab takes a typed or clicked point, and shows the run before anything moves:"));
c.push(STEPS([
  "Choose the Go-To tab on the Path planning card.",
  "Type the point's latitude and longitude, or click it on the chart: the tab arms itself while it has no point, and Draw moves it. A click only PLACES the point.",
  "Read the bearing, range and time at the transit speed that the tab shows. They are in a straight line: the route Go plans goes round the keep-outs and can be longer.",
  "ARM the vessel: GO is live once she is armed.",
  "Press GO. It commands exactly what the menu's GO-TO HERE does (8.1.1).",
]));
c.push(H3("8.1.3  Where she holds at the point"));
c.push(P("**The point you pick is where the vessel will hold**, so it is treated as a hold point and not merely a destination. Where the chart was read, only a point with no water she can hold in within 150 m of it, or 20 times the buffer if that is more, is refused for where it lies: a point well inland, say, or far into a wide shoal. The banner names the distance searched."));
c.push(P("**A point inside a keep-out but within that reach** — on a pier, on the shore or a little inland, on a charted hazard, in water too shallow for the hull — is not refused: the vessel holds OFF it, at the nearest clear water in any direction, with the whole circle it is allowed to wander clear of the buffer. The banner and the Intent card say what the point sat in and how far off it the vessel will hold."));
c.push(P("**A vessel moored at the point counts like a pier.** A point inside the clear water kept round a vessel the AIS shows not under way - moored, at anchor or stopped - is held off her in the same way, and the banner names her (6.5.10). This holds for a Go-To's point, HOME, a Transit's last point and a passage section's end."));
c.push(P("**Where no chart was read.** With no chart coverage at all (13.4), the point is not checked: she drives straight to it and holds there, and the console says she is driving direct, unverified. Where the chart over the point could not be read, or the point lies in a gray UNREAD square, the command is refused and nothing is sent (9.5.6)."));
c.push(P("**The clear water round the hold point.** The vessel is also told how much clear water there is round its hold point. Inside that circle it comes straight back when the tide sets it off station. Set BEYOND it, it takes the way off rather than drive a blind bearing back, and the console plans a routed return through the same planner as everything else; the vessel card says SET OFF STATION while that is happening."));
c.push(P("That circle is measured clear of the AIS contacts the console can see as well as the chart, so a vessel moored near the hold point shrinks it, and the routed return goes round her."));
c.push(P("**The speed on station.** Station-keeping — at a Go-To point, at HOME, at the end of a plan or on the guard's hold — is flown at the slowest speed that makes way against the set, not the speed the vessel arrived at; the speed selectors set the next leg's speed. The one exception is an in-extremis escape's hold, which keeps the escape's speed."));
c.push(P("**Leaving it, she turns first.** A motion begun from a hold, from idle or from a standstill - a Go-To, an RTH, a Transit, a survey's Start, End of plan's return home, a passage's next section - keeps that slow speed until her bow is within 30 degrees of the course she steers onto her first leg, and then takes the run's own speed. The course she steers is her line-follower's own: a point a little way along the leg, crabbed into the set. The Intent card says she is turning onto her first leg and at what speed, and the RUN block's Speed row agrees with it."));
c.push(P("A vessel already making way when you give the command is not slowed by this. If her bow has not come round within 180 divided by her turn rate, plus her steering settle, plus 5 seconds - 18 s on the DriX, 9.5 s on the small-class boat - the slow start is let go, a note says so (kept in the history), and the run's own speed follows."));
c.push(H3("8.1.4  Finding the Intent card"));
c.push(P("The Intent card is a section of the MISSION STATUS card, not a card of its own. To find it:"));
c.push(STEPS([
  "Look at the MISSION STATUS card on the chart window (4.3). If it is closed, click the MISSION pill where it stood.",
  "Read its section headed INTENT — WHAT AND WHY, below the RUN block and above HISTORY. Scroll the card if it runs long.",
  "Command a Go-To, Transit or RTH, or Upload a plan: the section then says what she is doing, why the route was planned the way it was, and what she intends next. With nothing committed or commanded it reads “No plan committed”.",
]));
c.push(H3("8.1.5  Previewing a route before she moves"));
c.push(P("A Go-To, a Transit or an RTH cannot be previewed: GO, GO-TO HERE, Follow and RTH each plan the route and send it in the same press. A survey plan and a passage can be seen before she moves. To see one:"));
c.push(STEPS([
  "For a survey or search plan, ARM and press `Upload` (11.2), but not Start. The approach and every transit are routed and drawn, the banner and the Intent card (8.1.4) say how, and the plan waits for Start: Upload never changes what she is doing.",
  "For a passage (diesel hulls), press PLAN PASSAGE but not SAIL PASSAGE: the plan is drawn, and planning it moves nothing (8.7.3).",
  "For a Go-To, read the bearing, range and time on the Go-To tab before GO (8.1.2). They are a straight line, not the route.",
  "For a plan's way out and way home, open `LINES`: its transit and RTH rows give the routed length and time to line 1 and home from the last line (9.7). Those two routes are not drawn.",
  "Before Start or SAIL PASSAGE, look on the chart at whatever the banner and the Intent card flag (6.4.13).",
]));
c.push(P("For a Go-To, Transit or RTH the nearest thing is the simulator: send it there and watch it (8.6)."));
c.push(H2("8.2  Transit"));
c.push(P("A transit is a line you draw for the vessel to follow. Use it when you want her to take a specific path rather than the one the router would choose."));
c.push(H3("8.2.1  Following a line you draw"));
c.push(P("On the card's Transit tab:"));
c.push(STEPS([
  "Choose the Transit tab. It arms itself while it has no line; press Draw to add to one.",
  "Click the chart to lay down a single- or multi-segment line.",
  ["`Undo` removes the last point; `Clear` discards the line."],
  "ARM the vessel and press `Follow`.",
]));
c.push(P("The drawn line is a guide, not a guarantee — each leg is still routed clear of keep-outs, and the vessel keeps right in channels. The LAST point is where the vessel holds (with End of plan RTH, the default, her return home starts there: 11.5), and is held off a keep-out, or a vessel moored there, exactly as a Go-To point is (8.1.3). The banner that gives the route also says where she will hold and why, and a detour is said as `routed clear of keep-outs`."));
c.push(H2("8.3  Hold"));
c.push(P("Station-keeps at the present position. The immediate answer to “stop where you are but stay under command”."));
c.push(H3("8.3.1  Holding her where she is"));
c.push(STEPS([
  "Make sure the vessel is armed: Hold, like every direct behavior, requires ARM.",
  "Press `Hold` on the command bar. She station-keeps at her present position.",
]));
c.push(P("The vessel is told how much clear water it has where it stopped, so a hold beside a structure re-approaches straight only within that water (8.1.3)."));
c.push(H2("8.4  Return-to-Home"));
c.push(P("Drives to HOME on a routed path and station-keeps there. HOME is set automatically at the first fix, moved by SET HOME HERE on the chart menu (8.5), or taken from a Remote Operations Center (section 12). A ROC under way is a MOVING home, and the return chases it; one lying still is returned to like any other HOME, and chased once she gets under way (12.3)."));
c.push(P("A HOME set at a berth, on a pier, on the shore, in water too tight to hold in or beside a ship moored there is HELD OFF when water she can hold in lies within reach of it (150 m, more on a wide buffer): the return ends at the nearest clear water to it and the banner says so (8.1.3). A HOME beyond that reach - well inland, say - is refused, as is one no clear route reaches: that is why 8.5 asks you to read the banner when you place one."));
c.push(H3("8.4.1  Sending her home"));
c.push(STEPS([
  "Make sure the vessel is armed: RTH, like every direct behavior, requires ARM.",
  "Press `RTH` on the command bar.",
  "Read the banner while the way home is planned: seconds, or a minute when the chart is read wider. If something withdraws the press meanwhile, nothing is sent and the banner says what withdrew it (8.4.2).",
  "She drives to HOME on a routed path and station-keeps there.",
  ["From a hold or a standstill she first turns onto the way home at her slow speed, and takes the transit speed once her bow is on it (8.1.3).",
   "With no position fix she is sent straight home, untested against the chart and the vessels, and the banner says so: verify the path by eye."],
]));
c.push(H3("8.4.2  While the way home is planned"));
c.push(P("**The press is kept while it is routed.** With HOME within 50 km the way home is planned in one chart box, in seconds, or a minute when the chart is read wider. The press stands through that time unless something withdraws it; then nothing is sent, and the banner says what withdrew it."));
c.push(P("**What withdraws it** is what withdraws the way home planned as a passage (11.5): STOP, PAUSE, HOLD or E-STOP, a new link, HOME moved, the guard's escape (whether or not she takes it), another command from this console, or her being commanded elsewhere. A survey she would have broken off is not recorded. A route refused to a HOME that has since moved is withdrawn, not refused. A hold is waited through, except by End of plan."));
c.push(P("**What counts as moved, or as another command.** A HOME taken from a ROC moves with the ship, so only a change to another HOME counts as moved. For your RTH and the low-fuel RTH, another command is one pressed after the RTH: a Go-To pressed first (a lock transit's leg, say) that lands while the RTH is routed is the older word, and the RTH is sent over it."));
c.push(P("The guard's own upkeep of her plan, a passage's next section going out and the passage rejoined by itself at a Go-To's end are the console's own upkeep, not another command, so the RTH is sent over them too. A command from another window is seen only as her behavior changing, and still withdraws it. End of plan's RTH is withdrawn by any command that lands."));
c.push(P("**Asked again.** End of plan's RTH and the low-fuel RTH are asked again after HOME moved or the guard's escape, since neither is your word against going home; End of plan's banner says End of plan RTH WAITING. After a withdrawal by the guard's escape, the low-fuel RTH waits until the guard has commanded no escape for two of its re-solves (about 12 seconds), whatever level it last showed, before it is asked again. A window that does not supervise plans nothing for End of plan."));
c.push(P("While one of the guard's alarms stands (IN EXTREMIS, an escape REFUSED or NOT ACKNOWLEDGED, the HELM warning), the withdrawal is said in a note and the alarm stays up."));
c.push(H2("8.5  Set Home"));
c.push(P("HOME is where Return-to-Home drives to (8.4). It is set automatically at the first fix, and you move it from the chart menu."));
c.push(H3("8.5.1  Setting HOME"));
c.push(P("From the chart menu:"));
c.push(STEPS([
  "Right-click the chart and choose SET HOME HERE. HOME moves to the point you clicked.",
  ["To make the vessel's own position HOME, right-click over the vessel itself. Do that at the launch point, before arming, unless HOME is coming from a Remote Operations Center."],
  "Read the banner. The console tests the point as a return's hold point is tested - against the chart, the vessels the AIS shows not under way round it, the hold radius and the set - and WARNS if a Return-to-Home now would not hold her at it, or if no chart was read there to check it against.",
  ["A warning says what the return would do: `would hold her N m off it, at the nearest clear water, if it finds a route to that water`, or `would be REFUSED`. It says why: what the point sits in - a ship moored there, by name - or how little clear water it has.", "Set Home does not look for the route to that water: a basin behind a lock, or a lagoon not joined to hers, has none, and a return there is refused. With survey lines on the plan, open `LINES`: its RTH row plans the way home from the plan's last waypoint and shows a refusal there (9.7)."],
  "If it warns, set HOME again on water she can sit in. For HOME on a dock, a tender or a ship, place a Remote Operations Center instead (section 12).",
]));
c.push(NOTE("CHECK WHERE YOU PUT IT — RETURN-TO-HOME DRIVES THERE",
  "HOME is not a label, it is a destination. A HOME on land, inside a charted structure, in water too shallow for this vessel or too tight to hold in, or beside a ship moored there, is HELD OFF to the nearest clear water when water she can hold in lies within reach of it (150 m, more on a wide buffer: 8.4). Beyond that reach (well inland, say) it is a return that will be REFUSED — and you will find that out mid-mission, at the moment it is least useful."));
c.push(P("The warning does not stop you, because the point you picked is the point you asked for: read that banner. A Remote Operations Center is confirmed before it takes effect, and a ship-borne one lets HOME move."));
c.push(P("The command refuses when no link is up. It also still captures the vessel's own reported fix if it is ever called without a point, and refuses THAT when the link has produced no fix yet — a HOME taken from stale telemetry is a place the boat is not."));
c.push(H2("8.6  Simulator-only controls"));
c.push(TBL(["Control", "Does"], [
  ["SPAWN HERE (chart menu)", "Right-click a point to place the vessel there — a clean slate where you choose. HOME becomes the spawn point, the chart is read round it at once (the old area's keep-outs are dropped first when the spawn is outside them), and the AIS feed is re-pointed round her when she lands outside the area it covers"],
  ["`Reset`", "Power-cycle the simulator: full energy, back at the operating port's spawn (the vessel's own where no port is chosen), plans cleared, SAFE. The energy override, if it was on, stays on, and the note says so. It asks first - the one simulator confirmation that does not answer itself, with CLR PLAN and dropping a held survey"],
  ["energy pill", "Click to report energy as full and stop the drain, for rehearsing a long mission quickly. While it is on the low-fuel monitor is off; it stays on through Reset, Spawn here and a vessel or port change, until clicked again"],
], [1500, 7860]));

c.push(P("After a Reset the page reloads itself fresh, as if the console had been shut down and restarted, so the track and the plan are gone from the chart."));
c.push(P("**The live readings start over** at a Reset, a Spawn here, and a change of port or vessel. The wind and sea, the water density, the water level with its surge, and the current are read again at once where she is put down, and their timers start from zero."));
c.push(P("What was read in other water is dropped at once, and the row shows no reading, usually for a few seconds, until the new one is in. What was read close by stays up until then, its age beside it. The Buoys row reads `no pass yet` until she passes a buoy there (7.4.3)."));
c.push(P("A water level you typed is yours, not a reading: a Reset keeps it, and a change of port clears it (7.2)."));
c.push(H3("8.6.1  Putting the boat somewhere else"));
c.push(P("In the simulator, to put the boat where you want her:"));
c.push(STEPS([
  "Right-click the point on the chart and choose Spawn here. On a real link the row is grayed and reads sim only.",
  ["To bring her up at another operating port's spawn instead, disarm and pick the port on the top bar (4.2.1)."],
  "Read the note: “Spawned at” the point, “energy full, SAFE, no plan; home is the spawn point.” She comes up there at once, as from a fresh start, and any run she had is gone; a ROC that was HOME no longer is.",
  "If the banner reads “Reading the chart round the spawn point…”, wait until the Nogo row reports the zone count, or `clear — none charted`, and the depth floor (6.2.1).",
  "ARM her again before you command her (2.2). The committed plan is kept: Upload it again to run it (11.2).",
]));
c.push(H3("8.6.2  Resetting the simulator"));
c.push(P("To put the simulator back to a fresh start:"));
c.push(STEPS([
  "Press `Reset` on the command bar. It is grayed on a real link.",
  "Read the question, Reset the mission: it clears ALL plans and lines, the survey area list and the trail, refills the energy, returns her to her spawn point and reloads the page. Press Confirm to go on, or Cancel.",
  "Wait for the page to reload. She is at the operating port's spawn (the vessel's own where no port is chosen), SAFE, with full energy, no plan and HOME at the spawn point.",
  "If the note ends “The energy override is still ON.”, click the energy pill to turn it off, unless you want it on.",
]));
c.push(P("A plan that Reset cleared can be put back from its backup, mission.json.bak1 (9.8.2)."));
c.push(H3("8.6.3  Rehearsing in calm conditions"));
c.push(P("Nothing on screen turns the weather off: it is a request you send the console, from a PowerShell window on the computer it runs on (7.4). To rehearse with no wind, waves or stream:"));
c.push(STEPS([
  "Start the console in the simulator (3.1). Its port is 8791 unless you started it with `--port`: put yours in the requests below.",
  "Send the first request below. The reply's environment reads enabled=False: no wind, no waves and no tidal stream are applied to her, and the Current row still shows the forecast.",
  "Rehearse. The switch holds through Reset and Spawn here, until you turn it back on or restart the console.",
  "Send the second request to put the wind, the sea and the stream back.",
]));
c.push(CODE([
  "# calm: no wind, no waves, no tidal stream",
  "Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8791/api/env -ContentType application/json -Body '{\"enabled\": false}'",
  "# the weather and the stream again",
  "Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8791/api/env -ContentType application/json -Body '{\"enabled\": true}'",
]));
c.push(P("To set the wind and sea yourself instead, send any of `wind_kn`, `gust_kn`, `wind_from`, `hs_m` (the wave height, meters), `tp_s` (the period, seconds) and `wave_from` the same way - the directions in degrees, where it comes from - for example `{\"wind_kn\": 15, \"wind_from\": 270}`; `{\"auto\": true}` puts the buoys' readings back. The session record lists each request as ENV CFG."));
c.push(H2("8.7  Passages"));
c.push(P("**The passage tab.** A long passage has its own tab and its own line, on diesel hulls. Its points are dropped on the chart or typed - the last point is the ARRIVAL, and a point clicked again is a FUEL STOP - and READ CHART, PLAN PASSAGE and SAIL PASSAGE are on it. A passage is read along its way as a corridor of chart tiles, never one box, so the box limit does not apply to it."));
c.push(P("**Plan passage plans its two ends first:** the harbor she leaves and the one she makes for are planned in detail as soon as the coarse plan is in, each on a chart read of its own, so a harbor she cannot leave or enter is said - NOT SAILABLE, and why - before she sails. The ends are planned on the chart alone, with no AIS read, and the banner says so: a plan may be sailed hours later, and each section's end is held off the vessels not under way in the read taken as it is sent (8.7.4)."));
c.push(P("**A Go-To past 50 km on a diesel hull is planned as a passage:** the Passage tab's line is set to the point, read, planned, both ends planned, and sailed a section at a time; refused at any step, the banner says why and the plan stays on the tab. A battery hull's long Go-To is planned in one chart box of up to 2 degrees on a side."));
c.push(H3("8.7.1  Planning and sailing a passage"));
c.push(P("On the card's Passage tab (diesel hulls):"));
c.push(STEPS([
  "Press Draw and click the chart to drop the passage's points, or type a latitude and longitude and press ADD. Her position is the departure; the last point is the ARRIVAL.",
  "Click a point again to make it a FUEL STOP: an amber ring and FUEL. Click it again to undo.",
  "Press READ CHART, before departure: a long passage can take several minutes the first time. Move the line clear of any water it draws gray (8.7.2).",
  "Press PLAN PASSAGE. Every fuel leg must arrive with 20% of the tank; where one does not, put a fuel stop before the point marked red and plan again (8.7.3).",
  "Read what it reports: a harbor she cannot leave or enter is said NOT SAILABLE, and why.",
  "ARM her and press SAIL PASSAGE (8.7.4).",
  "At a fuel stop she holds and waits: press CONTINUE PASSAGE, beside Start, to send her on.",
]));
c.push(H3("8.7.2  Reading the chart along a passage"));
c.push(P("A chart read round a box stops at 2 degrees on a side, about 120 nautical miles. For a passage, draw it on the card's Passage tab and press READ CHART on it. The console reads every chart tile within 5 km of the boat and the line's points, and shows its progress on the panel."));
c.push(P("It ends with a summary: how many tiles, the most detailed scale that charts each, any water no chart covers near the line (drawn gray), and any tile it could not read (press READ CHART again; tiles already read answer at once). Everything read is kept, so the passage's chart is on hand before she sails, offline too."));
c.push(P("Reading a long passage for the first time can take several minutes; do it before departure. While she runs, the console also reads the chart ahead of her by itself, so the clearance guard's own chart reads round her come from tiles already read. Reading the chart moves nothing."));
c.push(P("**Read the chart before you plan.** A route through water no chart covers, or within 100 m of it, is refused, and a passage's is no exception: READ CHART draws that water gray near the line, so the line can be moved clear of it before you press PLAN PASSAGE."));
c.push(H3("8.7.3  Planning a passage and its fuel"));
c.push(P("PLAN PASSAGE plans a long passage and checks its fuel (diesel hulls). Draw the passage on the Passage tab - her position is the departure, the last point the arrival - and click a point to make it a FUEL STOP (an amber ring and FUEL; click it again to undo). Press PLAN PASSAGE. The console reads the chart along the line and plans the whole passage in the background. A low-fuel RTH or an RTH you press past 50 km while it plans withdraws it (11.5.2)."));
c.push(P("**The fuel** is checked leg by leg between the fuel stops, at the transit speed: the first leg from what is aboard now, each leg after a fuel stop from a full tank. Every leg must arrive with 20% of the tank. One that does not says how far she gets before she is down to it, marked red on the chart - put a fuel stop before there and plan again. With a Harbor kn set (6.2.2), the miles inside each port's ring are charged at the harbor speed where it burns more a mile."));
c.push(P("**On the chart** the plan is drawn as a pale dashed line on a dark casing, so it stands out on the pale chart, with a circle round each port and a yellow mark on each narrow stretch. The Passage tab's own violet line, and the passage once sailed, are drawn on the same casing."));
c.push(P("The violet line is the draft - from her position through your points - so once the passage is planned it is no longer drawn, and it does not follow her while she sails: the white line is the passage, and your numbered points stay. Edit a point, or drop the passage, and the violet line is back."));
c.push(P("**Out of a port the plan leaves by water.** The water round each port and the narrow stretches are planned in detail as she comes to them, by the console's own planner. Inside the 4 km circle round each port the plan may cross what its 100 m grid calls land - a berth, or a channel too narrow for the grid - only where no water way leads out, and then as little as it can. The fuel monitor's way home is judged the same way, so from beyond an island her distance home is the way round."));
c.push(P("A first plan of a long passage reads every chart tile along it and can take several minutes; plan it again and it takes seconds. Changing the line drops the plan. Planning a passage moves nothing."));
c.push(H3("8.7.4  Sailing a passage a section at a time"));
c.push(P("SAIL PASSAGE sails the passage a section at a time (diesel hulls). With a passage planned and every fuel leg arriving with 20%, ARM her and press SAIL PASSAGE on the Passage tab. The passage is cut into sections of about 20 km, each ending at a port or at clear water she can hold in."));
c.push(P("**Each section goes out ahead of her.** The console plans each section in detail, against its own chart, and sends it a whole section ahead of her, in the window that supervises: the second right after the first, and each next one as she enters the one before, so she always has about an hour of route beyond the section she is on. The chart image over the first section is read when the passage is planned, so SAIL PASSAGE sends at once."));
c.push(NOTE("KEEP THE CHART WINDOW AWAKE", "Keep the chart window from being put to sleep by the browser: a window that sleeps longer than the hour of route she has in hand plans nothing, and she holds at the end of what she has."));
c.push(P("**Through a harbor.** A section that leaves or makes a port is planned the way a Go-To is through the harbor, so she leaves and enters a harbor by the console's own way through it - the channel's starboard side, its buoys - rather than along the passage's first rough line. Just outside the harbor she joins the passage line at the bend onto its long straight run (at least 3 km out, in clear water) and follows it from there. The sections out at sea follow that line. With a Harbor kn set, she is held to it within Harbor m of each port she leaves or makes (6.2.2)."));
c.push(P("**Each section is planned at its own water:** the lowest tide predicted along it over the hours she will be in it, from the stations nearest it - not the level at the boat now - and at chart datum where no station is within 75 km. A manual water level can lower it, never raise it. The passage's line and banners say the level each section was planned at. The clearance guard still judges the water she is in at the level she is in."));
c.push(P("**A section's end is held off** a pier, or a ship moored there, as a Transit's last point is (8.1.3), and the banner of the send says so - Sail passage's, the next section's sent ahead of her, Continue passage's and the way home's - with where she holds, how far off and why. An end with no clear water to hold at within reach is refused by its cause: the ship, the land, too little water."));
c.push(P("**Where she holds.** At the end of the last section sent she HOLDS: when no console window is open to plan the next section, or when it could not be planned (the banner says why). At a fuel stop she holds and waits for you. CONTINUE PASSAGE, beside Start, sends her on. She leaves a hold as she leaves any: turned onto her first leg at her slow speed, then the transit speed (8.1.3). At a port it waits until the fuel aboard reaches the next port with 20% of the tank, and says how much she needs (under the energy override the leg is judged from a full tank, as at planning)."));
c.push(P("**The recording follows the passage:** every five minutes, and as she enters each section, the window that supervises records where she is on it - the section, what is left to its end and to the next port, her speed made good and the fuel she will reach that port with (14.1)."));
c.push(P("**At the arrival the mission is over**, and End of plan answers as it does at the end of any plan: with RTH she goes home - after the End wait, if one is set (11.5) - along the passage when home is more than 50 km away (8.7.7); with Loiter she holds there. The arrival banner says which. The passage is kept with the plan, so a reload or a restart keeps it. The x beside Continue passage drops the passage; it does not stop her."));
c.push(H3("8.7.5  Leaving the passage and coming back to it"));
c.push(P("If you command anything else while she sails - a Go-To, an RTH, Hold, Stop - the console records where she left the passage, and CONTINUE PASSAGE brings her back to that point and on."));
c.push(P("**A Go-To given while she sails ends back on the passage:** at the Go-To's end End of plan RTH does not send her home, and she goes back to where she left the passage and sails on by herself, without asking you. Give a second Go-To before she gets there and she goes back after that one instead. An RTH, Hold or Stop after the Go-To leaves the passage waiting for CONTINUE PASSAGE. If the way back cannot be planned she holds at the Go-To's end, the banner says why, and the console tries again every minute."));
c.push(H3("8.7.6  Diverting a passage to refuel"));
c.push(P("To refuel somewhere the passage did not plan:"));
c.push(STEPS([
  "Right-click the port on the chart and choose DIVERT THE PASSAGE TO HERE. She goes there and waits: End of plan RTH does not send her home from it.",
  "Press CONTINUE PASSAGE, beside Start, to send her on. At a port it waits until the fuel aboard reaches the next port with 20% of the tank, and says how much she needs.",
]));
c.push(H3("8.7.7  Home along the passage"));
c.push(P("HOME ALONG THE PASSAGE (diesel hulls). On a passage with home at one end of it - where it left from, or where it arrives - RTH with home more than 50 km away takes her home ALONG THE PASSAGE: back the way she came, or on to its end. It goes a section at a time, each planned as she comes to it and sent ahead of her as an RTH, exactly as the passage itself is sailed. She holds at the end of the last section sent, and waits at a port for CONTINUE PASSAGE."));
c.push(P("Your RTH does this, and so does End of plan RTH at the passage's arrival, or at the end of a plan you give after it. Anywhere else on the passage - the end of a Go-To from a fuel stop, say - a far End of plan RTH is refused, because she may be in the middle of it. Home along the passage is also refused when home is a ROC's (it moves), when she is far off the passage, and when the fuel aboard does not reach the first port on the way with 20% of the tank."));
c.push(P("**The fuel on a passage.** With home more than 50 km from the plan's end and a passage on the plan, the Fuel row shows what is left at the end of the plan, not the whole way home on one tank. While a passage is being sailed the low-fuel alert does not send her home: it alerts at 20%."));
// 9 ---------------------------------------------------------------------------
c.push(H1("9  Planning a survey"));
c.push(H2("9.1  The three-click pattern"));
c.push(P("**Pattern or bounded.** The Survey tab's SURVEY switch chooses how the lines are laid. PATTERN, the default, is the three-click survey below: nothing bounds the lines, and the Area row is hidden. BOUNDED fills a survey area with the lines; draw it or import it (9.3). An area drawn earlier is kept while you are on Pattern, but it is not shown and not used. The switch is saved with the plan, and a survey you bring back with its edit button brings its own switch back with it."));
c.push(FIG("path-planning-survey.png", "The Path planning card on its Survey tab with one survey committed (S1): the survey table at the top, then the PATTERN, SPEEDS, LEAD AND TURNS and SURVEY WINDOW sections, and Punch Out, Add to plan and Reset at the foot.", { maxIn: 7.0 }));
c.push(H4("The Survey tab's sections"));
c.push(P("Under the survey table the Survey tab is in three sections, headed and folding like ROUTE RULES: click a heading to fold or open it, and a fold you set is kept in that browser. Punch Out, Add to plan, what they report and the Plan B note are outside the three, so no fold hides what the punch says."));
c.push(P("PATTERN holds the SURVEY switch, Align, Backwards, Spacing, Direction, what the pattern works out to, the Area (Bounded) and Max depth."));
c.push(P("SPEEDS, LEAD AND TURNS holds Survey kn, Turn kn, Lead in/out and Turn shape. You set these for a hull and a sensor and then mostly leave them, so it starts FOLDED to one line naming each - “survey 7 kn · turn 7 kn · lead none · arc turns” - and an eased turn this hull cannot fly says NOT AVAILABLE on that line. SURVEY WINDOW holds Start, Duration h and the water strip (9.9.7)."));
c.push(H4("Drawing a survey pattern"));
c.push(P("On the Path planning card:"));
c.push(STEPS([
  "Choose the Survey tab. A tab with no pattern arms itself; otherwise press Draw.",
  "Click the START CORNER of the area — the corner the lines are laid out from. Where the vessel actually starts the survey is decided at Punch Out (9.9).",
  "Click the OPPOSITE (diagonal) corner.",
  "Click a third point that sets the LINE SPACING — its distance from the start — and the LINE DIRECTION — its bearing.",
  "Check the lines. All three control points stay draggable: drag one to adjust, and the pattern regenerates live.",
  "Press `Punch Out` (9.5), then `Add to plan` (9.8).",
]));
c.push(P("Parallel lines fill the box automatically as a lawnmower route. The line COUNT is derived from width divided by spacing; you never type it."));
c.push(NOTE("THREE INKS, THREE MEANINGS", "A pattern not yet added to the plan is CYAN and labeled PREVIEW — not in plan - before Punch Out and after it, and a search pattern too. The committed plan's lines are YELLOW, with their L# labels, and what she has RUN of them is MAGENTA: each stretch as she runs it, and a done line (the table's ✓) magenta whole. It is this page's record of each line, so it holds through a refresh and a console restart - which drop the blue trail. GREEN is only ever the route uploaded to the vessel."));
c.push(H3("9.1.1  Moving the whole pattern"));
c.push(P("A crosshair grip sits at the center of the pattern, labeled `move`. Use it when the pattern is right but positioned wrong — redrawing by hand will not reproduce the same spacing."));
c.push(STEPS([
  "Find the crosshair grip labeled `move` at the center of the pattern. The corner handles win where the two overlap, so reshaping a small pattern stays possible.",
  "Drag the grip. It translates every control point by one delta, so the pattern moves with its shape, spacing and direction preserved EXACTLY.",
]));
c.push(H3("9.1.2  The default spacing"));
c.push(P("Until you set the spacing, it is 3 × the SHALLOWEST CHARTED DEPTH in the box (in the area, on Bounded). That depth is the shallowest sounding or depth contour charted inside it, and a depth band's lower limit only where it has neither. It is the depth as charted, at chart datum, with no tide. Water the punch would not keep is not counted: shallower than its floor (the hull's, or the survey's Min depth if that is deeper) or past its Max depth."));
c.push(P("After the first two clicks the lines move to that spacing as soon as the chart answers; an area's lines start at 5 m until then. The note under Spacing says the depth and where it came from. When there is none - nothing charted, a chart read that failed, or water with no chart - the note says so in amber, the spacing is left as it was, and you set it."));
c.push(P("Placing C, dragging it, or typing a Spacing makes the spacing yours, and the default never changes it again. While it is still the default, moving the box or the area, switching Bounded, or typing a Direction reads the water again. A Punch Out made before the chart answers stands, and the note says what the default would have been. The default is a starting point: set the spacing your sensor and the job need."));
c.push(P("**A default never asks for more lines than the pattern draws.** A pattern draws at most 600 lines. Where the default would ask for more - a wide area at a shallow depth's spacing - it is raised to the least tenth of a meter whose lines fill the area or box, still the default, and the note under Spacing says so; when the box or the area changes it starts again from the default. A spacing you set, or one an area's file gives it (9.3.2), is never raised: the pattern then stops short, and the hint under it says THE PATTERN DOES NOT COVER THE AREA YOU DREW."));
c.push(H2("9.2  Adjusting the pattern"));
c.push(TBL(["Control", "Effect"], [
  ["Align (Start / Center / Finish)", "Where the leftover margin across the area goes"],
  ["Spacing m", "Type to force a spacing instead of setting it by the third click. Until you do, it is 3 × the shallowest charted depth in the box or area (9.1.2), and the note under it says where that came from"],
  ["Direction°", "Type to rotate the whole pattern to a bearing, keeping spacing and box"],
  ["Lines / Line len / Width", "Derived readouts — what the current pattern actually is, in one strip of captions over values under Direction (every tab has one: its readings, not settings)"],
], [2400, 6960]));
c.push(H3("9.2.1  Adding a lead-in and lead-out"));
c.push(P("On the Survey tab:"));
c.push(STEPS([
  "Open SPEEDS, LEAD AND TURNS: it starts folded, so click its heading.",
  "Type the Lead in/out figures, and choose meters or seconds with the selector beside them. Seconds are converted at the survey speed, and 0 is none.",
  "Press Punch Out. It applies the leads and checks the extra water is clear, and the note under them gives the run they add to each line.",
]));
c.push(P("Lead in/out makes each line's RUN longer than its COVERAGE. The lead-in is run on the line before the coverage starts, so her steering and IMU have settled by the first usable ping. The lead-out carries her past the end of the coverage before the turn begins. Each survey keeps its own leads and turn shape."));
c.push(H3("9.2.2  Choosing the turn shape"));
c.push(P("Turn shape, in the same section, chooses the reversal between lines. ARC, the default, steps straight into its curve at the line end, so the hull overshoots and settles onto the next line - the settling a lead-in is there to hide."));
c.push(P("EASED ramps into and out of the curve, so the helm moves at a steady rate and she rolls onto the next line already straight, for a little more water past the line ends and about twice the waypoints. Eased needs a vessel that declares a steering settle time, and is offered only where the approach radius allows it (11.1); where it is not, the note under Turn shape says so."));
c.push(H2("9.3  Constraining the area"));
c.push(P("On BOUNDED, the survey's lines fill an area you draw or import, rather than the box of the three clicks. With the Survey switch on BOUNDED and no area yet, the card's Draw (and choosing the tab) arms the chart to draw the area. Once it is closed, Draw moves A, B and C instead, which then set only where the lines start and their spacing and direction."));
c.push(H3("9.3.1  Drawing a survey area"));
c.push(P("The Survey tab's AREA row draws an arbitrary boundary polygon:"));
c.push(STEPS([
  "Set the Survey tab's SURVEY switch to BOUNDED.",
  "Press the Area row's Draw. With no area yet, choosing the tab or the card's Draw arms the chart to draw the area too.",
  "Click the chart to drop the area's corners.",
  "Click the first point to close it (Close does the same).",
  "Set the lines with A, B and C: once the area is closed, the card's Draw moves them, and they set only where the lines start and their spacing and direction.",
]));
c.push(P("While its Draw is on, the corners show as dots and a dot can be dragged; out of Draw the area is its line alone. Survey lines clip to that polygon rather than the rectangle. Show hides or shows it — it still clips while hidden; Clear deletes it."));
c.push(H4("How the lines fill the boundary"));
c.push(P("**With a boundary closed, the lines fill the boundary.** They are laid across the whole of it at the survey's Direction and Spacing, so turning the lines or changing the spacing keeps the boundary full of lines, edge to edge - none drop out at its corners. A, B and C still set the direction and spacing, which side the survey starts from, and where the leftover margin goes (Align)."));
c.push(P("Line len, Width and Lines then describe the boundary. Along an edge the lines are not parallel to, the gap between the edge and the nearest line can be up to one line spacing."));
c.push(H3("9.3.2  Importing a survey area from a file"));
c.push(P("IMPORT brings in an area drawn somewhere else:"));
c.push(STEPS([
  "Set the Survey tab's SURVEY switch to BOUNDED, so the Area row shows.",
  "Press the Area row's IMPORT and pick a GeoJSON, KML or CSV file of up to 20 MB. Ctrl- or Shift-click to pick several files (9.3.4).",
  "Read the banner: it says what was read. The chart is taken to the area.",
  "A file of ONE area replaces the area on the card: set up the pattern, Punch Out and Add to plan as usual. A file of several areas becomes a list (9.3.3).",
]));
c.push(H4("What a file may hold"));
c.push(P("**What a file holds.** From GeoJSON and KML each polygon is an area (a line that closes on itself counts). A CSV holds one corner a line, latitude then longitude, or a header that names the columns (lat or latitude, lon or longitude, or Y and X). A header column naming each corner's area - an id, a block, a target, a name - makes one area of each of its values, named by it. An area whose name comes back further down a CSV, after another's, is another area of that name, numbered: North, South, North (2)."));
c.push(P("**What is refused.** An outline that crosses itself, or an area over the 180th meridian, is refused in those words, and names left alike in a list are numbered: North, North (2). A file that cannot be used changes nothing, and the banner says why. A KMZ is a zipped KML: unzip it and import the .kml inside. A file in projected coordinates must be exported in WGS 84 (latitude and longitude)."));
c.push(P("**An area of many corners.** Corners that lie on a straight edge are dropped as the file is read (within 1 mm of the edge), so an exported outline keeps only the corners its shape needs; the banner gives how many the file had. An area may keep up to 20,000 corners."));
c.push(P("**Holes.** An area's holes - a GeoJSON polygon's inner rings, a KML polygon's inner boundaries - come in with it, up to 200. No survey line runs through a hole: each line is cut at its edges and the pieces either side are kept, and the chart draws the hole open inside the area. A hole that crosses itself, encloses nothing or lies outside its area is left out, and so is each past the 200th; the banner says which."));
c.push(P("**The file's line spacing.** A file may give an area its line spacing as `line_half_width_m`: a GeoJSON property, a KML placemark's extended data, or a CSV column holding one value down the area. The value is taken as the spacing itself, in meters, and set as if you had typed it, so the depth's default never replaces it (9.1.2); the banner and the note under Spacing say where it came from. Where a spacing you set on the card stands, the file's is not laid, and the banner says so and how to use it. A value that is not a number from 0.1 to 10,000 m is said and not used."));
c.push(P("**Latitude first.** GeoJSON gives longitude first. A file that names EPSG:4326 and writes latitude first, as some exports do, is read latitude first where that puts its area nearer her, and the banner says so; one written longitude first, or naming CRS84, is read longitude first."));
c.push(H4("What the banner and the chart show"));
c.push(P("**The banner** says what was read: the corners, the area, where it is from her, and anything left out or not used, such as a hole it cannot use or a spacing that is not one, and anything read another way: a CSV read longitude first, or a GeoJSON read latitude first. In the controls window the file picker opens there, and the area appears on the chart."));
c.push(P("**On the chart** the area is a lilac line on a dark casing, with a lilac band just inside it, so it stands out on any chart and against the pattern it frames. It is drawn under the buoys, beacons and charted dangers, the AIS contacts and the plan, so it never hides them. An area drawn by hand is drawn the same way, and What is this line? (a right-click on the line) names either."));
c.push(H3("9.3.3  Surveying a file of several areas"));
c.push(P("**A file of several areas** becomes a list under the Area row: one survey for each area, in the order to run them. Each row is named from the file (a name, an id, or both). The list starts in the SHORTEST RUN from her: nearest first, with no leg of the run crossing another. The first area comes onto the card, ready. For each area in turn:"));
c.push(STEPS([
  "Set up its pattern on the card.",
  "Press Punch Out.",
  "Press Add to plan. The survey added takes the area's name, and the next area comes onto the card by itself at the same line direction, its spacing its file's own where the file gives one (9.3.2), else the default for its own water: 3 × its shallowest charted depth (9.1.2).",
  "Check the next area's spacing before you punch it. The last survey's spacing stands only until the default lands, or where the chart gives no depth, and every area is different.",
]));
c.push(H4("Working through the list"));
c.push(P("A survey added without a spacing point passes no direction on: the next area gets the default direction, and the banner says so. Importing a list while you are editing a survey, or with a punched pattern on the card, asks before it puts the first area there. The plan runs the surveys in the order you add them."));
c.push(P("On the chart the list's other areas are dashed, in the same lilac on the same dark casing with the band inside, each with its number in the run (✓ once it is in the plan, and dimmed). What is this line? names each by its number and name, and says whether it is in the plan."));
c.push(TBL(["In the list", "What it does"], [
  ["Click a row", "Shows its actions"],
  ["Load", "Puts that area on the card instead - asking first if that would discard an edit, a Punch Out or a pattern you moved (not while Punch all is running)"],
  ["↑ / ↓", "Moves the area earlier or later in the run"],
  ["Remove", "Takes the area out of the list; importing the file again brings it back"],
  ["Shortest run", "Puts the list back in the shortest run from where she is now"],
  ["Clear list", "Asks, then drops the list; the surveys already added stay in the plan"],
], [2400, 6960]));
c.push(SP());
c.push(P("A row reads ✓ and its survey once that area is in the plan; delete the survey and the row is open again. Importing the same file again brings the same list back in your order; a different file replaces it."));
c.push(P("On Pattern, with a corner added to the area by hand, after importing a single area or after Clear, the area on the card is no longer the list's: what you then add is an ordinary survey, and the next area does not come on. The list is kept by the console, so it is still there after a reload; RESET clears it with the plan."));
c.push(H3("9.3.4  Importing several files at once"));
c.push(P("In Import's file picker, Ctrl- or Shift-click to pick several files; their areas make ONE list, just as a file of several areas does. The files are taken in the order of their names, so picking the same files again gives the same list, its order kept. An area keeps its own name; an unnamed area alone in its file is named after the file, and the areas of a file of several carry the file's name first (blocks · Alpha)."));
c.push(P("The limits are for the files together: 200 areas, 150,000 corners and 20 MB. If any file cannot be read, NONE is imported and the banner names it: pick again without it, or fix it, so that no area is left out of the list without your knowing. Picking one file works as described above (9.3.2)."));
c.push(H2("9.4  Depth limits for coverage"));
c.push(P("`Max depth` on the Survey tab is a COVERAGE limit — do not survey deeper than this; blank means deep water is fine. `Min depth`, under Route rules, is both the shallow edge of the coverage and the floor every route keeps above — never below the hull's own navigability floor, which every behavior always avoids and which you cannot survey your way around."));
c.push(H2("9.5  Punch Out"));
c.push(P("`Punch Out` trims the pattern to water the vessel can actually work. It fetches the chart for the survey area and clips every line out of land, structures, hazards, water outside your depth limits and the footprint of every vessel the AIS shows not under way, when the feed is fresh (a stale feed clips round nothing, and the summary says so rather than claiming an empty sea). It reports what it did, including how many vessels it clipped round, and this is the point at which a plan becomes trustworthy."));
c.push(H4("Punching out a pattern"));
c.push(P("On the Survey tab, with the pattern drawn (9.1) and its depth limits set (9.4):"));
c.push(STEPS([
  "Press `Punch Out`.",
  "Read what it reports: what it clipped and why, how many vessels it clipped round, and the water level it cut at (9.5.3).",
  "Look for RED joins on the chart. A reversal with no flyable turn, or a hop no router can route, blocks Add to plan; the console then strikes the blocking runs off for you, one at a time (9.5.1).",
  "When nothing blocks, press `Add to plan` (9.8).",
]));
c.push(H4("Navigation channels"));
c.push(P("Punch Out EXCLUDES A NAVIGATION CHANNEL where a survey spans across one — a coverage line that runs outside, into the channel and out again gets a gap there. A survey contained entirely within a channel is unaffected, and normal transits still cross it."));
c.push(P("**The channel is the one the chart draws.** A charted dredged area or fairway is the channel. A pair of channel buoys stands in for one only where the chart charts none, such as an inlet mouth, and only up to the charted channel's edge. A PAIR OF BUOYS MEANS TWO BUOYS OF THE SAME CHANNEL: buoys are paired only within their own channel, by their charted names, so two channels that meet, or two harbors' buoys that stand near each other, make no channel between them."));
c.push(P("**The turns follow a stricter rule:** a reversal turn may only use channel water that the survey lines themselves occupy. If your lines run BESIDE a charted channel — or were clipped out of one — the loops that connect them are not allowed to swing into it, even where the water is deep and the channel is not an enforced keep-out."));
c.push(P("A row of charted pilings will NOT stop a turn on its own (piles are charted as individual points tens of meters apart, and a loop can pass lawfully between them), so the channel boundary itself is the line that is held. A survey drawn INSIDE the channel keeps full use of it, and routed transits between separated survey regions may still cross the channel as ordinary navigation."));
c.push(H4("What the route rules enforce"));
c.push(P("Six checkboxes under Route rules, on the Path planning card, say what the keep-out model holds: `Land / shore / docks`, `Water shallower than floor`, `Aids & hazards`, `Dredged / restricted`, `Shipwrecks` and `Shipping channels`. They are SHARED: every behavior plans against the same model. `Shipwrecks` and `Shipping channels` start CHECKED, and unchecking one DISREGARDS a rule:"));
c.push(TBL(["Unchecked", "What the console then does"], [
  ["`Shipwrecks`", "Every charted wreck, point and area alike, leaves the keep-out model for EVERY behavior: survey, Go-To, RTH, search and the clearance guard. It only ever narrows. A wreck that `Aids & hazards` or `Land / shore / docks` has switched off stays off, and a wreck a charted sounding proves passable is counted as passed.\n\nA disregarded wreck keeps its chart symbol and loses its keep-out: a point's dashed red circle, an area's red fill. The no-go row reads `· wrecks off`, and every punch says how many charted wrecks it disregarded. Check the chart and the water before relying on it."],
  ["`Shipping channels`", "The two channel rules above are disregarded: a line keeps its coverage across a channel, and the reversal turns and the line order may use channel water. SURVEY ONLY: Go-To, RTH and transits still keep right in a channel (6.4). The punch summary says `shipping-channel rules OFF`."],
], [2400, 6960]));
c.push(H3("9.5.1  What Punch Out tells you about the turns"));
c.push(P("The reversal at the end of each line has to be a turn the VESSEL CAN HOLD at the plan speed. Where the line spacing is wide enough it is a simple half-circle. Where it is tighter than the vessel's own minimum radius, the console builds a teardrop loop instead, which reaches further past the line ends — and it reports that excursion, along with the spacing a simple turn would need, and the spacing needed at low speed."));
c.push(P("A teardrop can also appear in a widely spaced pattern, at a join where an area's edge or a keep-out left the two line ends closer together across the line than a half-circle needs; the console then says so and does not blame the spacing."));
c.push(H4("Fixing a turn that will not fly"));
c.push(NOTE("READ THIS ONE", "If no turn fits clear of the keep-outs, that pair is drawn RED and the console says it has NO FLYABLE TURN — and ADD TO PLAN IS REFUSED until it is fixed."));
c.push(P("The button grays out, and the note under it names the pairs (right-click a red join to see which runs it joins), what refused each turn, and only the fixes that can work there:"));
c.push(B("draw the box so those lines end short of what refused the turn, or strike off one of the two runs;"));
c.push(B("slow the TURN speed where the vessel could not track the loop;"));
c.push(B("widen the spacing where every turn is a teardrop;"));
c.push(B("keep the lines back from a navigation channel."));
c.push(P("It never offers a shorter lead, because the console has already tried the pair with no lead at all."));
c.push(P("When a reversal is refused because its loop would enter a navigation channel, the console says so in those words, the offending channel is OUTLINED on the chart with the blocked spot marked, and the note under Add to plan says how far short of the channel the lines should end — or, if the channel itself is meant to be covered, to draw the survey into it."));
c.push(H4("Clearing blocked lines"));
c.push(NOTE("CLEARING BLOCKED LINES", "When Punch Out leaves anything that blocks Add to plan or Upload, the console strikes the runs off for you, ONE AT A TIME, and waits for each re-punch before it judges the next. It never presses Add to plan or Upload: you do."));
c.push(P("When the punch reports a block:"));
c.push(STEPS([
  "Watch the row under the refusal on the Survey card: it shows each step, and each run is flashed magenta on the chart before it goes. Its STOP button stops the clearing.",
  "Wait for the banner that says it is done: \"Cleared: N line(s) struck (X m, Y% of the coverage). Add to plan and Upload are not blocked (Upload's own route of the whole plan, on the chart as read now; Upload reads the chart again before it sends).\"",
  ["If it stopped after 20 strikes or 2% of the coverage, KEEP CLEARING carries on.", "If Upload's route still refuses a leg, the banner says which (below)."],
  "Press Add to plan (or Update, when you are editing a committed survey), then Upload.",
  ["Put them back restores what it struck."],
]));
c.push(P("**Three things block:** a red reversal, a red hop that Upload's own router cannot route either, and a join that a dry run of Upload's route of the whole plan refuses. Each strike is logged. The clearing strikes the run beside the most blocked joins first, then a run at either end of the pattern, then the shortest."));
c.push(P("**When it stops.** It stops when nothing is blocked. It also stops after 20 strikes or 2% of the coverage (KEEP CLEARING carries on), after four strikes in a row that cleared nothing, when you press Stop, or when you strike or restore a run by hand or press Add to plan. A stop for a change names it: the pattern, a chart read, the buffer, the chart image, an enforce box or the depth window. What it struck stays struck either way, and PUT THEM BACK restores it."));
c.push(P("**When it is done**, it routes the whole plan as Upload would and says so in the banner. If Upload's route still refuses a leg, the banner says which: a join striking has not cleared, a leg along one of the survey's own lines, or a leg outside the survey. Once you take over (a strike by hand, Put them back, Add to plan), a finished clearing does not start again at the next tide step."));
c.push(P("**The punch is held** while it runs, so every re-punch cuts the runs the same way: the live standoff moves with the current second to second, and a punch cut at it could leave a different set of red joins after the same strike. The standoff is held at the highest live value of the last two minutes, rounded up to 0.1 m, and is only ever raised."));
c.push(P("The water level is held at the level when Punch Out was pressed, and the runs are cut again only once it moves 0.1 m or more, or when the update rebuilds the chart model. Both are taken once the chart has been read, so a change during the read is in the cut. A struck run stays struck through a water change."));
c.push(H4("Unblocking a committed survey"));
c.push(P("A committed survey holding a leg BETWEEN ITS OWN LINES that Upload refused has an UNBLOCK button on its Surveys row:"));
c.push(STEPS([
  "Press UNBLOCK on the survey's row. It loads the survey (unless it is already on the card) and presses Punch Out.",
  "Let the clearing run. It checks Upload's route even when nothing is red.",
  "When it is done, press UPDATE S#: it replaces the survey.",
  "Upload.",
]));
c.push(P("After the Update the button stays away until Upload refuses again. A leg that only ends in a survey, such as the approach from the boat, gets no button: no strike of its lines changes that water."));
c.push(H4("Staggered reversals"));
c.push(P("**Staggered reversals are flown as reversals.** Two lines that genuinely reverse but whose ENDS are far apart ALONG the line are what you get when the chart clips two neighboring runs to different extents. The console asks how far apart the two lines are ACROSS the track, which is what \"one line spacing apart\" actually means, and separately whether a generated turn can reach between their ends. When both are true, the pair gets a generated turn."));
c.push(P("The second test is what keeps this safe: a pair too far apart for any turn is a hop, routed as one, rather than being attempted and then refused — which would flag it red and refuse the whole pattern."));
c.push(P("**What remains reported, and it is not the same thing as a red pair.** A staggered pair judged as a HOP rather than as a reversal gets NO turn between its lines, and the boat is asked to come about at a single point. The punch readout counts these and says how far back along the previous line the next one starts, because that is what makes one recognizable on the chart: a pair 82 m apart along track and 10 m across looks, at a glance, like an ordinary neighbor."));
c.push(NOTE("WHAT TO DO ABOUT A STAGGERED REVERSAL", "Add to plan is NOT refused — the plan is flyable in the sense that the vessel will attempt it, and on open water she will simply swing wide at that point. Judge it the way you would judge any turn you can see: if the water beside that join is tight, extend the shorter of the two lines so the ends sit abeam of each other, or strike one of the runs off."));
c.push(P("The console does not widen its own reversal gate to catch these, because doing so would change routes on plans that are running correctly today."));
c.push(H4("Red hops"));
c.push(P("**A red hop** — two lines that do not reverse, with no detour found between them — is put to UPLOAD'S OWN ROUTER as soon as the punch finishes. That router searches further than Punch Out does. If it finds a way round, the hop is redrawn amber and passes. If it cannot, Add to plan is refused for that hop too, because Upload would refuse the plan. While the router is still being asked, the note under Add to plan says it is checking."));
c.push(P("It is asked in the background, a few hops at a time, so a Go-To or an RTH pressed meanwhile is not kept waiting. A hop whose only way round leaves the chart as read is left to Upload, which reads the chart wider before it routes."));
c.push(P("The router is asked on the chart at the water the punch was cut for, not the water now, because that is how Upload routes the survey (9.9.12). Near high water, a hop that is clear now but crosses water too shallow at the survey's low is refused."));
c.push(H3("9.5.2  A punch that leaves no survey line"));
c.push(P("**A punch that leaves no survey line is refused.** The summary says NOTHING LEFT TO SURVEY, Add to plan grays out, and the note under it says what took the lines, and what to do about it:"));
[
  "Everything lay in keep-outs or outside the depth window: draw the box over water the vessel can survey, or check the depth window.",
  "You struck every run off: put them back.",
  "Every run was shorter than the vessel's minimum survey line: draw longer lines.",
].forEach(t => c.push(B(t)));
c.push(H3("9.5.3  The water a survey is punched at"));
c.push(P("A survey is flown over hours, often over a whole tide, so Punch Out cuts the lines at the LOWEST water predicted along the survey's own lines over its flight, not at the water of the minute you press it. The flight runs from when she reaches the survey, after the plan before it, to when she finishes it at the survey speed."));
c.push(P("The predictions are read 24 hours ahead at most, and the summary says so when that cuts a long flight short. They are read the way a passage's sections are: a point counts at its low only with a tide station near it, else at chart datum, and chart datum when nothing could be read, so a tide predicted below chart datum is not allowed for then. A manual level you type into `Water m` wins when it is lower. It is never cut above the water she is in now."));
c.push(P("The punch summary says the level it cut at and where it came from. The cost is coverage, and it is said: water deep enough only nearer high water is left out of the lines."));
c.push(P("**When the level is read.** The level is read once a drawing and survey speed and kept ten minutes, so every punch of one clearing is cut at the same level; a read that failed is tried again after a minute, and pressing Punch Out reads it afresh. If you change the drawing or the survey speed while it is being read, the punch is cut at chart datum and says to Punch Out again."));
c.push(P("The flight counts the turns at the turn speed, and the turns the punch lays are far longer than the drawing shows, so once the punch has laid them the water is read again over the route it made, and the survey is punched again if that is lower. While a clearing holds its level below the prediction, the summary says the cut is at the level the clearing is held at, not the water now."));
c.push(P("**A punch goes stale when the water falls under it.** A tide-station update or a level you type keeps the punch while the water stays above the level it was cut at. It throws the punch away when the water falls 0.1 m under that level, or when the update rebuilds the guard's chart: the preview goes back to the pattern as drawn, and Add to plan stays refused, saying so, until you Punch Out again. Adding at that point would otherwise commit the pattern UN-punched — its lines straight through anything in the way, with no turns between them."));
c.push(H3("9.5.4  Reading the chart image"));
c.push(P("**The approach is checked against the same chart reading as the survey.** The console reads structures off the chart IMAGE that the published chart data does not carry — finger piers, float systems — and draws them in magenta. Water nobody has read shows up as clear rather than as unknown, with no warning, so the reading has to cover every leg she will run."));
c.push(P("Upload reads the chart over the boat AND the whole plan before it routes, the way Go-To, Return-to-Home and a drawn Transit do. If the boat is already lying in the surveyed water this costs nothing; if it is some way off, Upload may take a moment longer while the chart there is read, and any structure found is bannered and drawn in magenta as usual."));
c.push(P("**A dashed line whose dashes each end in a dot is a symbol, not a structure.** The chart draws a cable way that way. The chart reading joins a pier drawn in pieces into one pier, but a chained line at least half of whose pieces end in a dot is left alone: it is not drawn in magenta, it is not a keep-out, and it is not counted on the Nogo row. A pier with a single dot at its head is still a pier."));
c.push(P("**Every chart reading is kept.** Every reading of the chart image in use is kept, and a structure two readings both found counts once. Water already read is not read again. A reading that cannot be made takes nothing away: every stretch of water not read is listed, and the Nogo row counts them until a later reading covers each one."));
c.push(P("**How much one reading covers.** One reading covers at most about a 0.9 km square at full detail, or about 3.5 km at the coarsest detail it accepts. Water too large for one reading is read along the way, in pieces that each fit. Upload reads the whole plan in one box when it can; when it cannot, it reads the transits leg by leg and then each survey's own water. Go-To, Return-to-Home, a drawn Transit and Set Home read their one box when it fits, and otherwise along the straight line to the point you commanded (a Transit, along the legs you drew); the route planned is the router's own, so the banner says \"along the straight line\". The extra readings the planning makes for itself, along a route that ran past the water read and out to an approach's seaward end, are read along those ways too."));
c.push(P("A passage's sections are read along their route the same way. A reading along a way reads only where it can find something: it keeps a structure only when it is attached to charted land, a shoreline or a dock, so open water is not read and raises no warning, while the water near a shore is read. It reads at most 16 stretches, the two ends first (the destination's, then her own) and then inward, so a harbor at either end is read before the open water between. A command reads the chart image for at most 30 seconds after its first stretch, and Stop ends the reading; a section the passage sends ahead while she sails is read to the 16 with no time limit. Once the route is planned, its own stretches that no reading covers are read too, within what is left of the 30 seconds."));
c.push(P("**A reading along a way that leaves stretches unread says so once.** The banner CHART IMAGE COMPARED IN PART says how many of its stretches near charted land or a dock were read, how many were not and why (past the 16, past the 30 seconds, tiles late, too large, another reading in progress), and whether they lie nearest the destination, nearest her, or on both halves of the way. Verify that water visually. A reading refused because the area is too large does not tell you to command it again - it would be as large."));
c.push(H3("9.5.5  Routes stay inside the chart that was read"));
c.push(P("**A route stays inside the water the chart was read over.** The console reads the chart over a box round the boat and the point you command her to, and outside that box it knows nothing. A route that has to go a long way round can reach past the box, into water the console has never read. So a route that comes within 100 m of the edge of the water read is never sent."));
c.push(P("Go-To, Return-to-Home, a drawn Transit, Upload and Resume from here read the chart over that route instead and plan again, and the banner says so while it reads (\"reading the chart along it (1 of 3)\") and while it plans again. A read can take most of a minute when the chart service has to fetch the water, and each plan a few seconds more."));
c.push(P("If the route still runs past after three reads, or the chart cannot be read there, the command is refused and the banner says which: command a point part of the way first, or, when the chart service did not answer, command it again once it does. A read that fails never takes away the chart already read: the console keeps it, and so does the clearance guard."));
c.push(P("A target further off than the console can read at all (2 degrees on a side) is refused at once. Resume from here reads further the same way. The automatic way round a contact and the vessel's own way back onto station do not: a way that would leave the chart is refused by name, and she stays where she is."));
c.push(P("**A plan far from the vessel is refused.** Switching ports keeps the plan you had, and Upload reads the chart over a box that holds the vessel and the whole plan. An Upload of a survey left from another port would ask the chart service for one box spanning both ports: from New Castle to Castine that is most of two degrees, about 20 minutes of reading with the Nogo row saying only \"reading chart\"."));
c.push(P("So a plan whose first waypoint is more than 50 km from the vessel - the distance past which a Go-To is planned as a passage - is refused before anything is read for it, and the banner says how far it is: UPLOAD REFUSED, nothing read or sent. An Upload from a survey is measured to that survey's own first waypoint. Clear the plan or load the one for where she is, or survey there as below."));
c.push(H4("Surveying far from where she is"));
c.push(STEPS([
  "For a survey more than 50 km from her, plan a passage to the survey's start on the Passage tab (8.7.1).",
  "Sail it.",
  "Upload the plan once she is there.",
]));
c.push(H3("9.5.6  The chart in layers, and what it says for each vessel"));
c.push(P("**The chart in layers.** NOAA charts the coast at several scales - harbor, approach, coastal and general, the overview chart beyond them, and the berthing chart where one is published. The console reads the chart in fixed tiles and, square by square, uses the most detailed scale that covers that water, filling the rest from the next coarser one. Along the edge of a detailed chart, in a strip about 200 m wide, both scales' hazards apply - a few extra keep-outs, never a missing one."));
c.push(P("**Water no chart covers.** Water that no chart covers at any scale is UNREAD: it is drawn GRAY with the NOGO zones, the Nogo row says UNREAD, and a route through it, or within 100 m of it, is refused at once with the words THE ROUTE RUNS THROUGH WATER NO CHART COVERS. Reading the chart further cannot help there, so choose a point inside charted water or route round it."));
c.push(P("A gray square with a dashed outline is water whose chart could not be read (NOAA did not answer): command it again once it can be read. The squares round the boat herself never block a command, so she is never stranded by them. The first reading of a new area takes a while - about a minute for the operating area at Portsmouth - and is kept, so the same water is read instantly afterwards."));
c.push(P("**What the chart says, for each vessel.** The console reads every layer of every chart it fetches, and judges what is charted for the vessel loaded, by her own file:"));
c.push(B("a DREDGED CHANNEL shallower than her depth floor is shallow water to her;"));
c.push(B("UNSURVEYED water is refused to every vessel at any tide;"));
c.push(B("a small ISLET charted as a point is land at any tide;"));
c.push(B("AQUACULTURE sites, OFFSHORE PLATFORMS, FISHING FACILITIES, OIL BOOMS, LIGHT FLOATS, DRY DOCKS and danger BEACONS are keep-outs named for what they are;"));
c.push(B("a rock is passed over on its charted depth only when the chart does not call that depth doubtful or the rock always dry."));
c.push(P("Each is drawn with the NOGO zones and named when it refuses a route."));
c.push(P("**Bridges and overhead lines.** Each vessel has an air draft - the DriX 2.85 m, the C-Worker 1.97 m, the small-class boat 1.1 m - and keeps 1.0 m below a span or a cable. A bridge, or an overhead cable, pipeline or conveyor, charted lower than the two together is a keep-out for her, drawn red, and so is one whose clearance is not charted at all; an opening bridge is judged shut, because the vessel cannot ask for it to be opened."));
c.push(P("At New Castle the 1.8 m bridge refuses every vessel and the 2.4 m bridge the C-Worker and the DriX, while the Sarah Mildred Long Bridge, shut at 4.9 m, passes the DriX. The Nogo row's tooltip says what she needs overhead."));
c.push(NOTE("A ROUTE YOU HAVE RUN BEFORE MAY BE REFUSED", "Into water you have taken a small vessel before - New Castle's Back Channel at low water, for one - a route may be refused: the channel there is kept to 0.9 m, below her floor, and the other way in runs under a fixed bridge span with no charted clearance. Wait for the tide (at +1.0 m the route is planned), or choose another way."));
c.push(P("The refusal names the first thing on the straight line, which is not always the one that closes the last way through."));
c.push(H3("9.5.7  The chart's age, and a chart that did not arrive whole"));
c.push(P("**The chart's age.** NOAA corrects its charts week by week. A chart tile is read again once it is a week old - the copy in hand is used meanwhile - and the Nogo row's tooltip gives the date of the oldest tile in use. A tile of the Corps' river chart is read again once it is a day old, because the Corps reissues its river buoys most days as they are moved. So is a tile of another country's chart (6.3.4), whose agency is asked once a day what it has issued."));
c.push(P("OLD CHART. When the current chart cannot be downloaded and an older copy is used, the Nogo row adds `old chart`, and its tooltip says OLDER CHART IN USE. On an old chart, bridges and overhead lines carry no clearances, so they are NOT judged against her air draft: check them by eye before passing under one."));
c.push(P("The older copy is never kept, so the console reads that water again the next time it reads the chart, and the row clears once it has."));
c.push(P("The row also says OLD CHART for two more reasons, and on both the clearances are kept and judged: a copy read from NOAA's ENCDirect service, used when NOAA's cells cannot be read, and a chart read from the cells while NOAA's list of current cells could not be refreshed - a correction NOAA issued since may be missing from it, and the tooltip gives that list's date."));
c.push(P("INCOMPLETE. When a read arrives without one of the layers the console acts on - its depth areas, say - the row says INCOMPLETE, the banner names what is missing, and that water is treated as unread (drawn gray, dashed) until it is read again. The console does not report the chart established over a chart missing its depths."));
c.push(H3("9.5.8  Reading the chart without stopping the console"));
c.push(P("**The telemetry keeps coming while the chart is read.** The chart is read in a separate process and kept in a form the console reads in small steps, so a chart read, READ CHART along a passage included, delays a frame by a fraction of a second at most. A tile saved in an older form is read again from the chart service the first time it is used; only when that cannot be done is the saved copy used, offline too, and the Nogo row says OLD CHART."));
c.push(P("**The page stays responsive while it reads the chart.** The read that runs before every Upload, Go-To, Return-to-Home and drawn transit does its work in short steps and gives the page back between them, so the clearance guard keeps watching the vessel throughout. While a page is held the guard judges nothing, and the console says so afterwards as THE PAGE STOPPED RESPONDING. In a browser tab that is not in front, the read can take a few seconds longer."));
c.push(H2("9.6  Editing the plan before Upload"));
c.push(P("The card's Waypoints tab edits a punched plan directly on the chart - press EDIT, then:"));
c.push(TBL(["Gesture", "Does"], [
  ["Drag a waypoint", "Moves it; its line endpoint follows. It stays what it was - part of its survey, and a turn point if it was one"],
  ["Click a waypoint", "Deletes it"],
  ["SHIFT-click a survey line", "Deletes that line and its endpoints — the turns either side of it stay (9.9)"],
  ["Click open water", "Adds a waypoint at the END of the plan"],
], [2600, 6760]));
c.push(NOTE("A COMMITTED TURN IS NOT CHECKED AGAIN", "A generated turn is a run of waypoints, and the check that refuses a pattern with an unflyable reversal happens at Add to plan only. Clicking one of a turn's points deletes that point and nothing else: the turn you now have is one the console never checked."));
c.push(P("Deleting all of a turn's points leaves a straight 180° between two line ends, and deleting either line of the pair does not give the turn back. The same goes for a plan saved by an older console, which may carry refused reversals as straight legs. To get a committed survey's turns back, or change them, press ✎ on its row in the survey table, Punch Out, and press Update S# (9.9.4): the punch builds all its turns again and checks each reversal, and Update replaces the survey where it stands in the run."));
c.push(P("The punch starts again from the survey's recorded drawing, so a line you deleted here comes back, and so does a run struck off before Add to plan, and a waypoint you dragged goes back where the punch puts it. Strike a line off again before Update (9.9). A survey whose ✎ is grayed recorded no drawing, so only drawing it again rebuilds its turns: draw it, Punch Out, Add to plan, and delete the old survey with ✕ (9.9.3), or, if it is the whole plan, CLR PLAN before you draw."));
c.push(H3("9.6.1  Moving, deleting or adding a waypoint"));
c.push(P("On the Path planning card:"));
c.push(STEPS([
  "Choose the Waypoints tab and press EDIT. The tab never arms itself, because a click there adds a waypoint.",
  "Make the change on the chart with the gestures in the table above: drag a waypoint to move it, click one to delete it, SHIFT-click a survey line to delete it, or click open water to add a waypoint at the END of the plan.",
  "Press ESC, or EDIT again, to put the chart back to panning.",
  "Upload the plan (11.2).",
]));
c.push(H2("9.7  The LINES table"));
c.push(P("**A line is the line you drew.** When Punch Out cuts a survey line around a keep-out, the line keeps its one row and its one number: its length reads as its parts with the gap between them - `833 + 1115 (392 m gap)` - and its planned and actual times are the parts' totals. The chart's L# labels (both parts carry the same one), the turn table, the survey card's line count and spacing, and the status line's “line N of M” all count lines the same way."));
c.push(FIG("lines-table.png", "The LINES table during a run: each line's length and planned time, the transit in and the RTH out, and the actual times as she flies them.", { maxIn: 4.2 }));
c.push(P("`LINES` opens a per-line table: length, planned time at the plan speed, and — once running — the ACTUAL time accrued on each line. Actuals are keyed to the leg the vessel is genuinely on, so a transit across or alongside a line does not bank time against it. The table is written into the session record when the run ends."));
c.push(P("**Tight patterns are credited to the right lines.** The console decides which line a leg of the route runs by matching the leg's two ends to a line's within 5 m. Where the lines are 5 m apart or less, two lines can match, and the nearest match wins. That keeps the LINES table, the status line, the slowing of a turn that only fits at the slow speed, and Resume from here on the right line, the right way."));
c.push(P("The table is UPDATED IN PLACE while the survey runs: each telemetry frame rewrites only the figures that changed - a line's clock, the highlight on the line under way, the transit rows - so a tooltip you are reading, a figure you are selecting to copy and the scrolled position all stay put. It is built afresh only when the plan, its leads or its number of turns change."));
c.push(P("**The two transit legs** are in the table too, timed at the transit speed and routed clear of the chart: the way out from the boat to line 1, and the Return-to-Home from the last line. Each shows its actual time once she has flown it, and reads unroutable, with the planner's reason, when no route was found."));
c.push(P("When the plan has a lead-in or lead-out, the table adds a lead m column: the run on each line that is not coverage. The plan column times the whole run, leads included; len m is the coverage inside it."));
c.push(H2("9.8  Committing"));
c.push(P("`Add to plan` commits the lines and waypoints — unless the punch holds a reversal with no flyable turn, the water level has moved since Punch Out, or, editing a survey that was punched, Punch Out has not punched the edit; the button is then grayed out and the note under it says which (9.5.1, 9.5.3, 9.9.4). The plan persists on the server, so a browser refresh does not lose it. `CLR PLAN` clears it, after asking - it names how many waypoints and survey lines it will delete."));
c.push(P("**Backups.** Each time the plan's lines, waypoints or survey area change, the previous plan is kept beside it - mission.json.bak1 is the newest, back to mission.json.bak5 - so a plan cleared or overwritten by mistake can be put back (9.8.2)."));
c.push(P("**Saving.** The plan carries a revision: if it was changed from another tab or window after this page loaded it, this page's next save is refused and a banner says PLAN NOT SAVED - reload the page to pick up the newer plan before editing again. Any other save that fails is also said, and is tried again with your next change."));
c.push(P("If the page could not LOAD the plan when it opened - the console still starting, say - it says PLAN NOT LOADED, saves nothing until it has, and tries again every few seconds, so an empty page never overwrites your plan."));
c.push(H3("9.8.1  Committing a pattern to the plan"));
c.push(P("On the Survey tab:"));
c.push(STEPS([
  "Punch Out the pattern (9.5) and read what it reports.",
  "Press `Add to plan`. If it is grayed, the note under it says why. The commonest reasons are a reversal with no flyable turn (9.5.1) and a punch the water level threw away (9.5.3); 13.10.2 lists them all. Fix it, and Punch Out again.",
  "Check the card: its spacing, direction, line length, width and line count now describe the committed plan.",
  "Upload (11.2).",
]));
c.push(P("Committing removes the draggable pattern overlay, but THE CARD KEEPS DESCRIBING THE PLAN — spacing, direction, line length, across-plan width and line count stay on it through Upload and across a page refresh, so you can check what you are about to run. The figures are read back off the committed lines, so if you edit the plan on the Waypoints tab they describe what the plan now IS. They clear when the plan does, with `CLR PLAN`."));
c.push(P("The Survey tab's own `Reset` discards only a pattern you are part-way through drawing. A plan already committed is untouched, and the card goes back to describing it."));
c.push(H3("9.8.2  Getting back a plan you cleared"));
c.push(P("A plan cleared with `CLR PLAN`, or by Reset in the simulator, is kept in mission.json.bak1. To put a backup back:"));
c.push(STEPS([
  "Open the console's state folder: the console's own folder, the one holding asv_console.py. If it was started with `--state-dir`, it is that folder, which the console's window named at start (“this console keeps its plan, settings and logs in”); with `--mission`, the backups are beside that file (3.2).",
  "Choose the backup. mission.json.bak1 is the plan as it was before the last change, mission.json.bak5 the oldest, and each file's date is when its plan was replaced.",
  "Copy mission.json to another name, such as mission-before-restore.json: the backup you put back replaces the plan in the file, and no backup is kept of it.",
  "Copy the backup you chose over mission.json. The console need not be stopped: it reads the file each time a window loads the plan.",
  "Reload every console window, the chart and the controls window: each loads the plan from the file. A window not reloaded refuses to save over it and says PLAN NOT SAVED.",
  "Check the plan on the chart, then Upload it as usual (11.2): putting the file back does not change a plan already uploaded to her.",
]));
c.push(P("Only a change to the plan's lines, waypoints or survey area takes a backup: a change of settings does not, and nor does an empty plan. Each change that does moves the others down one place, and the plan that was in mission.json.bak5 is then gone."));

c.push(H2("9.9  The order the vessel runs the plan in"));
c.push(P("The plan runs in the order its waypoints were committed, and nothing re-orders it afterwards — not Upload, and not the vessel. That order is decided at PUNCH OUT:"));
c.push(B("**The first line** is the outermost line on the side AWAY from your third click. If the lines fill from the start corner toward the side the third click is on, that is the line through your start corner, run the way it was drawn. If they fill the OTHER way, the survey starts on the FAR side of the box and works back toward the start corner. After Add to plan, L1 on the chart is the first line the vessel will run."));
c.push(B("**Each line after the first** starts at the end nearer to where the last one finished, so the lines are run alternately in opposite directions and the vessel turns at alternate ends."));
c.push(B("**Where a keep-out splits lines**, the survey is broken into separate regions. Each region is run as its own back-and-forth, always starting from its line nearest the survey's first line. The next region is the one with a line end nearest to where the last one finished, so a region passed over early is picked up at the end, with a transit back to it."));
c.push(B("**Between two lines** the vessel gets a generated turn when the next line is a reversal a few line spacings away (9.5.1), even across a missing line. Anything else — the hop to another region, or two lines at a skew — is a straight leg if that is clear, a detour around the obstacle (amber) if not, and a blocked leg (red) if there is no detour."));
c.push(B("A red hop does not stop Add to plan by itself: it is put to Upload's own router, and only a hop that router cannot route either refuses it, because Upload would refuse the plan. A red REVERSAL keeps the pattern out of the plan until it is fixed (9.5.1)."));
c.push(NOTE("EDITING DOES NOT RE-ORDER THE PLAN","A waypoint added on the Waypoints tab goes on the END of the plan. Deleting a committed survey line removes its two ends but leaves the turns on either side of it, so the vessel still travels where that line was — from one turn to the other — without it counting as survey."));
c.push(P("To take a line out and have the order, the turns and the transits rebuilt around the gap, strike the run off BEFORE Add to plan: click it, press Delete."));
c.push(H3("9.9.1  Without Punch Out, and more than one pattern"));
c.push(P("**Without Punch Out**, `Add to plan` commits the lines as drawn: starting at the start corner, alternating, with no generated turns, no leads and nothing clipped by the chart. It still starts on the first line as drawn, and a drawing whose lines already make one back-and-forth (each line one piece, overlapping the next) is run exactly as drawn. A survey that was punched is never updated as drawn: while you edit one, Update stays gray until Punch Out has punched the edit (9.9.4)."));
c.push(P("A pattern in an AREA (Bounded) is run REGION BY REGION, as Punch Out runs it, wherever the area's shape cuts its lines into pieces - an area of several arms - so the vessel is never sent along a line from one arm to the next over the water outside the area. An unpunched pattern is never what you get in place of a punch the water level threw away — Add to plan refuses that until you Punch Out again (9.5.3)."));
c.push(P("**Adding more than one pattern** appends each to the plan, and they run in the order you added them. The leg from one to the next is routed at Upload."));
c.push(H3("9.9.2  Several surveys in one plan"));
c.push(P("**Each pattern you add is a survey.** The plan numbers its surveys S1, S2 and so on as you add them, and a survey's NUMBER STAYS WITH IT: S2 is never given to another survey in that plan, and nothing renumbers them."));
c.push(P("Two things follow. The leg from the last line of one survey to the first line of the next is ALWAYS a transit - flown at the Transit speed and timed in the LINES table's transit rows - however close the next survey lies. And each survey's turns are judged by ITS OWN line spacing, so a widely spaced survey added after a tightly spaced one flies its reversals at the Turn speed."));
c.push(P("A plan saved by an older console, before plans recorded their surveys, loads as ONE survey, S1, and runs exactly as it did, because nothing recorded where one pattern ended. If a plan's surveys cannot be told apart - a file edited by hand, say - the page says PLAN LOADED AS ONE SURVEY, gives the reason, and runs it as one survey."));
c.push(H3("9.9.3  The survey table"));
c.push(P("**The survey table**, at the top of the Survey tab, lists the plan's surveys in the order they run. Each row has the survey's number, a NAME you can type (it labels the survey on the chart and in the LINES table), a line in words, and four buttons. Click a row and the card's Spacing, Direction, Line len and Lines describe that survey."));
c.push(P("**The line in words** reads like “⏸ hold · ⚠ water fell · 3/6 run · 2 lines +2 deferred · 668 m”: held before it, the water fallen since it was punched, how much of it she has run (✓ done when all of it), its lines and those its window deferred, and its coverage, each shown only when it applies."));
c.push(P("**The four buttons.** ▲ and ▼ run the survey one place earlier or later. ✎ loads the survey back onto the card to edit it (9.9.4). ✕ deletes the survey after asking; the others keep their numbers and order, and the plan as it was is kept on the console as mission.json.bak1."));
c.push(P("To change the order of the surveys:"));
c.push(STEPS([
  "Press ▲ or ▼ on the survey's row: it moves one place earlier or later in the order. Its lines and waypoints move with it; a free waypoint between two surveys stays where it is.",
  "Upload: the next Upload sends the new order.",
]));
c.push(H3("9.9.4  Editing a committed survey: changing one already in the plan"));
c.push(P("To change a survey that is already in the plan - its turns, leads, spacing, corners or area - from the survey table:"));
c.push(STEPS([
  "Press ✎ on the survey's row. It loads the survey back onto the card: its drawing and the settings it was punched with - its boundary, Max depth, leads and turn shape.",
  "Change what you need.",
  "Press Punch Out.",
  ["It builds all the survey's turns again, for the Turn speed set now: a reversal with no flyable turn grays Update as it grays Add to plan (9.5.1).", "Do not skip it. For a survey that was punched, Update stays gray until Punch Out has punched the edit, and the note under it begins UPDATE S2 REFUSED. A survey added un-punched can still be updated as drawn (9.9.1).", "If Punch Out gets no chart for the edit - no chart there, the chart source not reached, a read that failed - it punches nothing, Update stays gray, and the note says what the punch found. Punch Out again once the chart can be read there, with the pattern over charted water (smaller, if the read was refused for its size), or press Reset to keep the survey as it was."],
  "Press Update S2 - Add to plan's name while you edit, with the survey's own number. The survey is replaced WHERE IT STANDS, keeping its number, name and place in the run.",
  ["Reset cancels the edit instead."],
  "Upload (11.2).",
]));
c.push(P("Each survey keeps its drawing, boundary, Max depth, leads and turn shape for itself; the buffer, the three speeds, End of plan and Min depth (the routing floor) stay plan-wide. A survey's turns stay as built for the Turn speed at its punch, so a change of Turn kn rebuilds them only when it is punched again (✎, Punch Out and Update, or PUNCH ALL). A survey from a plan that recorded no drawing has its ✎ grayed: draw it again and delete the old one."));
c.push(P("PUNCH ALL, beside the table's heading, punches every survey with a recorded drawing again against the chart and the water now and replaces each where it stands; a survey the punch refuses is left exactly as it was and named in the banner, with why: for one with no chart under it, what the punch found there."));
c.push(H3("9.9.5  Running one survey on its own: Go-To and Upload from"));
c.push(P("A clicked row shows four more buttons: Go-To, Upload from, Backwards and Clear. To run one survey of the plan now:"));
c.push(STEPS([
  "ARM her. She must be at rest, holding or paused.",
  "Click the survey's row in the survey table.",
  "Press Go-To. One press uploads the plan from that survey on - the approach routed from the vessel to its first line, then its lines and everything after it - and starts it, as Upload from and Start would.",
  ["With the survey's Hold on, she waits at its start for Continue (9.9.6)."],
]));
c.push(H4("The row's other buttons and marks"));
c.push(P("UPLOAD FROM uploads the plan from that survey on - the surveys before it are left out, and the banner says so; press Start as usual."));
c.push(P("BACKWARDS punches the survey again from its other end - entered at the far end of its last line, the lines in reverse order and each the other way - and puts it back where it stands; the button then reads Forwards. The card's Backwards box does the same for a pattern you are drawing, and each survey keeps it with its other settings. CLEAR forgets the survey's progress."));
c.push(P("**Progress.** A row reads ✓ when every one of its lines has been run and n/m while some have: a line counts as run once she has covered 90% of it ON the line (its leads left out), as this page saw it; the record is kept in this browser."));
c.push(P("**The water it was punched at.** Each survey also records the water level it was punched at, and where that level came from. The row shows ⚠ once the water has FALLEN a quarter meter under it, and its tip says what that means: its lines were cut for deeper water than there is now. A rise is not flagged: the lines are cut at the predicted low (9.5.3), so the water stands above it for most of the run by design."));
c.push(H3("9.9.6  Holding her before a survey"));
c.push(P("**A hold before a survey** stops her at its start until you release her:"));
c.push(STEPS([
  "Click the survey's row and press Hold: off, to make it Hold: on. The row and its chart label show ⏸.",
  "Upload. The plan goes only as far as that survey's first waypoint, where the vessel station-keeps (loiters) and waits; the banner says the rest of the plan is not aboard.",
  ["With no start time set, that point is checked against the vessels the AIS shows not under way: with one lying there she waits held off her, or the Upload is refused and nothing is sent. The banner says which."],
  "When she is holding there, press Continue on the survey's row. It uploads the plan from that survey on and starts it (Start's own confirmation appears).",
]));
c.push(P("Nothing releases her by itself. Your End of plan setting is unchanged, and the end-of-plan Return-to-Home does not fire at a hold. A later held survey splits the plan again."));
c.push(H3("9.9.7  Setting a survey's start time and duration"));
c.push(P("In the Survey tab's SURVEY WINDOW section, Start sets when the survey is to be flown, in this computer's time, and Duration h how long you mean to give it:"));
c.push(STEPS([
  "Open the SURVEY WINDOW section of the Survey tab (click its heading if it is folded).",
  "Type the Start as year-month-day and a 24-hour time: 2026-11-30 14:05:09. The seconds may be left off (14:05 is 14:05:00), and it is written back in full.",
  ["A Start that does not read as a date and time - a typo, 2:05 PM, February 30 - changes nothing: the field goes back to the start that stands and a note quotes what you typed.", "Clear it for as soon as she gets there."],
  "Type Duration h: how long you mean to give the survey.",
  "Press Punch Out, and read the punch note and the tide strip.",
  "Press Add to plan. When the lines were cut for a start she will wait for, it turns the survey's Hold on and says so (9.9.8).",
]));
c.push(H4("How the window cuts the lines"));
c.push(P("**How the window cuts the lines.** With neither a Start nor a Duration, the lines are cut at the low predicted from when she gets there over the time the lines take (9.5.3). With a Start she can reach in time, the lines are cut at the low predicted over the window from that start to the start plus the longer of the Duration and the time the lines take, and an hour more as a margin, so a survey planned at high water for a falling tide is cut for the water it will be flown in."));
c.push(P("A Start she cannot reach in time, or one already passed, is read from when she gets there instead, and the punch note says so. A Duration with no Start lengthens the window from when she gets there."));
c.push(H4("The tide strip"));
c.push(P("**The tide strip** beside them draws the level predicted over that window: at each 6 minutes, the lowest of the levels along the survey's lines. The low is marked and the level the lines were cut at is dashed across it. ↻ reads it again. A strip read for another drawing, start or speed is drawn faint and says so."));
c.push(P("Its note gives the level at the start and the end, how far it falls, the low and the high, that the end is the hour's margin past the survey's own time (a 4 h survey from 23:30 reads to 04:30), and any points with no tide station near enough to count. Start and Duration are kept with the survey's other settings and come back with ✎; Reset clears them."));
c.push(H3("9.9.8  Waiting for the start"));
c.push(P("**The start is kept by the hold.** The vessel cannot wait partway along a route, so a start is kept only by a hold before the survey (9.9.6). Add to plan turns the survey's Hold on when its lines were cut for a start she will wait for, and says so. Upload then sends her as far as the survey's first waypoint, where she station-keeps, and its row's Continue names the start: Continue S2 ▶ · start 14:30:00."));
c.push(NOTE("NOTHING RELEASES HER AT THE START BY ITSELF", "Press Continue when the time comes (9.9.9)."));
c.push(P("**While a start is still ahead**, the water now does not change the survey: its lines are not dropped, its own legs are routed at the level it was cut for, and its row is not flagged ⚠. Continue before the start and Upload judges the lines again against the water from now, asking if they were cut for deeper water. Upload never sends a plan timed to a start: its tide check reads the water from when she gets there, and its question names the start a survey was cut for."));
c.push(NOTE("WATCH THE WAIT", "The console pauses a boat no chart window supervises, and a paused boat drifts. Keep a chart window open through a loiter; at home, Stop her and make her fast before you close the window (Continue opens from stopped)."));
c.push(H4("Choosing where she waits"));
c.push(P("**Where she waits.** A held survey whose start is still ahead has a Wait button on its row:"));
c.push(STEPS([
  "Click the held survey's row. Its Wait button reads Wait: loiter, the default, for a wait near the start.",
  "To wait at home instead, press it to read Wait: home. That needs End of plan RTH and a fixed home.",
  "Upload, and read the banner: it says where she waits.",
]));
c.push(P("With the hold off, or no start ahead, the button reads Wait: home (off)."));
c.push(H4("Waiting near the start: Wait: loiter"));
c.push(P("WAIT: LOITER, the default: Upload sends her to a WAIT POINT near the survey's start and she station-keeps there. It is the nearest water within 500 m of the start that holds her at the lowest water predicted from now until a full tide after the start: deep water first where there is room, out of navigation channels - a river's channel too - while Shipping channels is checked, clear of vessels the AIS feed shows there, and only where the chart was read. The chart rings it in amber: S2 waits here."));
c.push(P("If no water there holds her, Upload is refused and nothing is sent: set Wait to HOME, or Upload nearer the start. If the chart round the start could not be read, or where she waits could not be judged, nothing is sent: press Upload again. The banner says where she waits, the level it was judged at, what was not checked, and the fuel."));
c.push(P("**The fuel for a wait.** When Upload sends her to wait near a survey's start, its banner weighs the fuel aboard against the wait at the station-keeping burn, the survey's flight and the way home with the 20% reserve. If she is short, it says so and suggests setting the row's Wait to HOME, so that she refuels while she waits. It is a suggestion only: the low-fuel monitor is still what protects her."));
c.push(H4("Waiting at home: Wait: home"));
c.push(P("WAIT: HOME: Upload sends the plan only as far as the end of what comes before the survey, and End of plan RTH takes her home to wait and refuel. It needs End of plan RTH and a fixed home. If she would be home no sooner than she must leave, she waits near the start instead and the banner says why."));
c.push(H3("9.9.9  Releasing her at the start"));
c.push(P("**The release is yours.** Nothing releases her by itself:"));
c.push(STEPS([
  "Watch the survey's row. It counts down to the start, or for a wait at home to the time to leave.",
  "When Continue flashes and the banner says so, press Continue.",
  "Answer its questions: it asks first if the fuel is short for the way out, the survey and the way home, then asks Start's own question.",
  "It uploads the rest, reading the water again, and starts it.",
  ["If her way back onto station replaced the plan Continue staged before it started, nothing is started: press Continue again."],
]));
c.push(P("The time to leave is reckoned at her fastest, with the stream where she is behind her. Behind land or against the stream she arrives later, and with a stronger stream on the way, sooner."));
c.push(H3("9.9.10  The window chooses the lines"));
c.push(P("**The window chooses the lines.** With a Start or a Duration on the card, Punch Out flies only the lines that fit the window, and defers every other line whole. It also reads the highest water predicted over the 24 hours from the window's start and cuts each line at that level as well: that is the line's outline, the most of it any water ahead allows."));
c.push(P("A line is flown only if its cut at the window's low covers its outline, to half a meter, and only if it ends within the Duration on the route the punch made, counting its turns and the hops between lines at the turn speed. A deferred line is never cut short and never flown. A line the low cuts no shorter than the high water does, a pier at its end for example, is flown in part, as any punched line is."));
c.push(P("**On the card and the chart.** A deferred line is drawn dashed lavender at its outline on the card, and faint on the chart after Add to plan; the survey's row counts it, 8L(+3), and its tip says why. The punch note gives how many lines are deferred, for the tide and for the duration, and the high they were outlined at."));
c.push(P("If every line is deferred, the punch is refused with its fixes: a start nearer high water, a longer Duration, or clear both to cut every line at the low. If the high water cannot be read, nothing is deferred for the tide, and the note says so. Deferred lines are never sent by Upload; they are kept with the survey for later planning (9.9.11). Striking a line off is a separate act. With neither a Start nor a Duration, Punch Out defers nothing."));
c.push(H3("9.9.11  Flying the deferred lines: Plan B"));
c.push(P("**Plan B flies the deferred lines**, as a new survey on the water they need:"));
c.push(STEPS([
  "Click the row of a survey with deferred lines and press Plan B. It loads just those lines onto the card as a NEW survey, leaving the first survey as it is.",
  "Read the card's Plan B line. Plan B sets the Start to the earliest time in the next 24 hours when the lowest water over the flight covers every line's need, then punches. What the search found stays on that line until you press Reset.",
  "Press Add to plan. It names the survey Plan B of S3 (with the first survey's name), and its start turns its hold on, as any start does (9.9.8).",
  "If the punch deferred some lines again, press Plan B on the new survey's row to plan those (Plan C).",
]));
c.push(H4("The water each line needs"));
c.push(P("For each line deferred for the tide, Punch Out also works out the water it needs: the lowest level, in 5 cm steps up to its outline's level, at which the line is clear from end to end. It uses the same chart model and the same sample points as the cut itself, so there is no second depth rule. A line deferred for the Duration was clear at the level the punch was cut at, so it needs that at most."));
c.push(P("Its need is found going down from the cut, to chart datum, or to the lowest water of the next 24 hours when the tide goes under chart datum. A line clear all the way down has no need found, and the note says it is clear down to that level; that is never said as a need. The punch note and the survey row's tip say each kind."));
c.push(H4("The start Plan B sets"));
c.push(P("The lines are judged against the outline they were deferred at, with no Duration. The earliest time is when she can be at those lines: after the plan ahead as she flies it (survey lines at the survey speed, not the transit speed), after any survey that has a later start, plus ten minutes for you to Add to plan and Upload."));
c.push(P("If no start gives every line its water, Plan B takes the earliest start that gives the most of them theirs, and the card says how many and the low; the punch defers the rest whole. If no start in the 24 hours gives any line its water, the card says so, the punch defers every line, and nothing can be added on that tide: press Plan B on the first survey's row again on a later tide."));
c.push(P("When a punch defers every line, there is nothing to add, and the note says what water the lines need instead of sending you to Add to plan."));
c.push(P("If the flight is longer than the 24 hours the predictions are read over, no start is searched and the card says so; a Duration on the card keeps what fits. If the water cannot be read, Plan B sets no start and says so. If a manual water level is set and it is lower than the predictions, the search uses it, as Punch Out does. The punch always judges every line again at its own low, so a line the search got wrong is deferred, never flown short."));
c.push(H4("A Plan B is lines of one drawing"));
c.push(P("Its shipping-channel rule is asked of the whole drawing, so a line that ends in a fairway the drawing's other lines cross stays cut out of that fairway. Its Max depth stays anchored at the water level its first survey was cut at, so the same seabed is too deep for both."));
c.push(P("If you change the drawing on a Plan B's card (Spacing, Direction, Align, a handle, the boundary), the Plan B ends and a note says so: its line numbers were of the drawing as it was, and the card is now an ordinary survey of every line drawn. To plan the deferred lines again, press Reset and then Plan B on their survey's row. Punch all and Backwards do not put a discarded Plan B back on the empty card."));
c.push(H3("9.9.12  At Upload, and while she runs"));
c.push(P("**At Upload** the console adds the APPROACH from wherever the vessel is at that moment — keeping to the starboard side of any channel on the way — and routes any leg that would cross a keep-out. The leg into each LATER survey is routed the same way as the approach: it is a transit, kept at the transit standoff where the water allows - the guard's margin for the set, or the water she needs to turn away at the transit speed, whichever is larger - and to starboard in a channel."));
c.push(P("The survey's own legs are never moved to the side of a channel. If a survey line itself has become blocked since Punch Out (a wider buffer, a lower tide), it gets a detour like any other leg and is not counted as a line while it runs: punch the pattern again instead."));
c.push(P("**Upload asks about a survey cut for deeper water.** A survey is cut at the low predicted from the minute it is punched, but flown whenever it is uploaded: the next day, after a long approach, or after other surveys. So Upload reads each survey it sends again, along its own waypoints, over the time she will be flying it, counting only points with a tide station near them."));
c.push(P("One cut 0.1 m or more above that low, or above the water now, is named in a question, Upload — survey cut for deeper water, with its cut level and the low, even in the simulator. Cancel sends nothing, and the note names the surveys to punch again: ✎ the survey, Punch Out, and Update it (9.9.4). Upload it as it is if you have judged it. With no prediction that could be read, the survey is judged against the water now, and the question says so. Your answer goes into the session log."));
c.push(P("**Upload routes each survey's own legs at the water it was cut for.** The hops between a survey's lines and its turns are routed on the chart at the level the survey was cut at, or at the water now if that is lower, so a way round found near high water is not flown over a shoal at the low. The approach from the boat and the leg into each later survey are routed at the water now."));
c.push(P("If one of a survey's own legs has no way round at its level, Upload is blocked as for any leg: what is in the way at that level is highlighted, and the banner ends with the level, for example \"S1's legs are judged at -0.30 m, the water it was cut for (+1.00 m now).\""));
c.push(P("Where the water has since fallen under the level the survey was cut at, its legs are judged at the water now, and the banner says so: \"S1's legs are judged at +0.95 m, the water now, under the +1.30 m it was cut for.\""));
c.push(P("Unblock on the survey's row clears it the way it clears any blocked leg between its lines (9.5.1). The clearing's own check of Upload's route judges the survey on the card the same way."));
c.push(P("**The vessel** then runs the waypoints strictly in order, turning onto each next leg when it comes within the approach radius (`Approach m`). At the last one, the End of plan setting applies (11.5)."));
c.push(P("**While it runs**, a leg counts as a survey line only when it runs between the two ends of a committed line. Everything else is a turn or a transit, and is timed and speed-set as one: the LINES table, the RUN block and the Survey / Turn / Transit speeds all read the same answer."));

// 10 --------------------------------------------------------------------------
c.push(H1("10  Search patterns"));
c.push(P("The card's Search tab builds a canned search around a datum you click (the tab arms itself while it has none; Draw moves it). Three patterns, each with its own parameters:"));
c.push(TBL(["Pattern", "Parameters", "Use"], [
  ["Expanding box", "Heading, turn direction, leg step, legs", "Datum known, drift small — work outward from the last known position"],
  ["Sector", "Radius, sectors, rotation", "Datum known, good detection range — repeated passes through the center"],
  ["Parallel", "Heading, lane length, spacing, lanes", "Large area, uncertain datum — systematic coverage"],
], [1700, 3200, 4460]));
c.push(P("Legs clip to the keep-out model exactly as survey lines do, and round every vessel the AIS shows not under way, as a punch's lines are clipped; the hops between the pieces are routed round her too. The waypoint count says how many it clipped round, or that a stale feed clipped round none. `Add to plan` commits the pattern, and from that point it runs as a plan like any other."));
c.push(H2("10.1  Laying a search pattern"));
c.push(P("On the Path planning card:"));
c.push(STEPS([
  "Choose the Search tab.",
  "Click the chart to set the datum. The tab arms itself while it has none; Draw moves it.",
  "Choose the Pattern - Expanding box, Sector or Parallel - and set its parameters (the table above).",
  "Press `Add to plan`. From that point the pattern runs as a plan like any other: Upload, then Start (11.2).",
]));

// 11 --------------------------------------------------------------------------
c.push(H1("11  Running a mission"));
c.push(H2("11.1  Run parameters"));
c.push(P("On the Path planning card, under WAYPOINTS AND END OF PLAN on every tab:"));
c.push(TBL(["Field", "Sets"], [
  ["`Arrival m`", "Arrival radius uploaded with the route — how close counts as reaching a waypoint. The vessel's own until you type one: 2 m on the small-class boat and BEN, 4 m on the DriX"],
  ["`Approach m`", "Approach radius — how closely the vessel follows the line before turning onto the next leg. The vessel's own until you type one, the same as the arrival radius. Applies live."],
  ["End of plan", "What happens when the plan finishes — see 11.5"],
  ["End wait", "Minutes End of plan RTH holds her at the end of a Go-To, a Transit or a passage's arrival before it sends her home; blank or 0 is none, the default — see 11.5"],
], [1400, 7960]));
c.push(H3("11.1.1  Typed radii and the vessel's own"));
c.push(P("A radius you type - even the number the field already shows - stays with the plan whatever the vessel. A 0 is held to the field's minimum, and emptying the field puts the vessel's own back."));
c.push(P("A radius you have not typed follows a vessel switch, and a console restarted with the vessel's file changed. A field you are typing in when a vessel arrives, or a plan loads, is left as you have it until you leave it."));
c.push(P("A plan saved by an older console reads the radii a default wrote (the page's 2 m and 1 m, a vessel's old values, or any vessel's own now) as the vessel's, and any other value as typed."));
c.push(H3("11.1.2  What the approach radius changes"));
c.push(P("A larger approach radius changes leg sooner, so it cuts each corner wider, and a station-keeping vessel drifts that far (never less than 2 m) before she re-approaches. So a hold point the console chooses - the end of a Go-To, a return home or a plan, or a wait point - is chosen with that much more clear water round it, measured from the edge of the circle she holds in."));
c.push(P("In calm water that clear water is 10 m on the DriX and 8 m on the small-class boat and BEN. A wait point is always judged as if in a set of at least 1 m/s: 24 m on the DriX and 22 m on the others. The mission card's hold line names that circle (holds within)."));
c.push(P("The point her way back goes to when she is set off a station is chosen the same way. Where no point near it has that much water, she is brought back to one with the margin measured from the point, and the console says SET OFF STATION IN TIGHT WATER - take her to open water when you can."));
c.push(P("**Eased turns.** An eased turn is offered only where its settle length is four times the approach radius. So at these defaults the small-class boat and BEN are never offered one, and the DriX only at a turn speed of 8 kn or more."));
c.push(P("Where it is not offered, the Ease note under the turn shape, and the SPEEDS, LEAD AND TURNS line while it is folded, say NOT ATTEMPTED: type a smaller approach radius to have it back. Where even the least the field takes (0.5 m) is too wide at that turn speed, the note names the turn speed that would serve, and the folded line says NOT ATTEMPTED (turn speed)."));
c.push(H3("11.1.3  Route rules and speeds"));
c.push(P("The keep-clear Buffer, Min depth and the Transit speed are not on the command bar: they are under the Path planning card's ROUTE RULES (chapter 8), shown on every tab. Speeds are whole knots from the hull's own range - its low speed rounded up to its high speed rounded down (4-10 kn on the DriX with the EM712 gondola). The Survey tab carries the survey and turn speeds the same way, under SPEEDS, LEAD AND TURNS."));
c.push(P("The note under them says what the knots are: on the DriX and BEN ORDERED OVER THE GROUND, the shaft RPM changing to hold them; on the small-class boat COMMANDED through the water, the current and the wind changing her speed over the ground. It also names any speed a selector cannot show - a plan saved before the knots, or a knot this hull has no step for: the selector reads blank."));
c.push(P("**Harbor kn and Harbor m**, under ROUTE RULES too, hold her to a speed within that distance of each port of a passage while she sails it. Harbor kn blank is off (6.2.2)."));
c.push(NOTE("THE BUFFER HAS A FLOOR", "The vessel's own profile sets a minimum buffer. A plan saved against a smaller vessel cannot quietly give this one less standoff than its profile demands. You can always widen it by hand."));
c.push(H3("11.1.4  Speed applies immediately"));
c.push(NOTE("SPEED APPLIES IMMEDIATELY", "Changing the speed selector commands the vessel THERE AND THEN, mid-run included — it does not wait for the next Upload."));
c.push(P("On the DriX and BEN every speed you select is a whole knot ORDERED OVER THE GROUND, and the shaft RPM changes to hold it (11.1.5). On the small-class boat it is COMMANDED THROUGH THE WATER: the current and the wind act on it, so the speed over the ground is the commanded speed plus the set - 4 kn into a 1 kn head current makes good about 3."));
c.push(P("Speed over ground will follow within a few seconds - a cut on a vessel that slows in gear, such as the DriX, takes about fifteen. The RUN block's Speed row shows the speed the VESSEL reports it is running to, so you can confirm the command landed rather than assuming it. If that row ever disagrees with the selector, the row is the one moving the vessel."));
c.push(P("**One wait: leaving rest.** The Transit speed applies to a Go-To, an RTH, the transit to a survey's start and the way home after it, with two exceptions at the start: a departure from a berth under a launch grant, and the turn onto her first leg from a hold or a standstill, which keeps her slow speed until her bow is within 30 degrees of the course she steers (8.1.3). The speed you select applies from then, and the Speed row's tip says why it waits."));
c.push(P("The console checks this itself: a speed it commanded that the vessel has not taken within about a second is sent again, and after three tries a warning goes up — THE VESSEL IS NOT TAKING THE SPEED COMMAND. A resume that cannot get the low speed does not start, and says so."));
c.push(NOTE("CHANGING SPEED RE-PLANS THE TURNS", "Speed is an input to the plan, not a label on it: the minimum radius the vessel can hold scales with it, and so does the shape of every line-to-line reversal. Change it and the console recalculates — turns, durations, per-line times. If the plan is already COMMITTED it cannot rebuild the turn waypoints, so it re-checks each survey against the new speed and tells you when speeding up has put a reversal beyond what the vessel can hold. Slowing down is always safe."));
c.push(P("Each survey records the radius its punch built the turns at, so one punched or updated at the Turn speed set now, or a faster one, is not reported. To rebuild one that is, press ✎ on its row, Punch Out, then Update (9.9.4). A survey with no record - one added un-punched - is judged by its line spacing alone. Dragging or deleting one of its waypoints in WPT mode, or deleting one of its lines, takes its record away: those turns are no longer the punch's."));
c.push(H3("11.1.5  Speed over the ground, held by the shaft"));
c.push(P("On the DriX with either gondola, and on BEN, the knots you select are the speed she is to make OVER THE GROUND, and the vessel changes her shaft RPM to hold it, as the DriX's own guidance does in its regulated mode. Against the current the RPM comes up; with it astern the RPM comes down; her speed over the ground stays where you put it."));
c.push(P("Told 7 kn, the DriX on the EM712 gondola runs about 2,235 rpm in slack water, 2,580 with a knot of current on her nose and 1,850 with it astern. The RUN block's Speed row reads 7 kn over ground, and the SHAFT row under it shows the RPM ordered and her speed through the water."));
c.push(P("A line takes the same time whichever way she runs it. What the current changes is the fuel, which follows the Shaft row: the FUEL row, the point she must turn for home and the tank's range are all worked from her speed through the water."));
c.push(P("Two things she cannot do, and the Shaft row says each in amber. AT HER TOP: the current on her nose wants more than her top speed, so she makes less than you ordered and is late on that leg - order a speed she can hold."));
c.push(P("**At her slowest:** with the current astern the speed you ordered wants less through the water than her low speed - 4 kn on the DriX, 2 kn on BEN - and she is never run slower than that, which keeps the way she steers by. She is then FASTER over the ground than the plan's speed, so a turn is wider and a keep-out is nearer in time: allow for it, or turn the pattern so its slow legs stem the current."));
c.push(P("**At her slowest** she is also never run slower than holds her on her line in a set across her, so in a strong cross-set the slowest she is run can be above her low speed."));
c.push(P("While she is still coming to a speed you have just ordered the row's tip says so, and a slow-down on the DriX shows the shaft at idle until she is down. With no way asked of her - not started, paused, stopped - the row reads idle, and a drift-in is said as one."));
c.push(P("The console's own speeds are through the water on every vessel - the guard's slow-down, an escape, a hold - and the small-class boat's knots are through the water too. Because she is never run slower than her low speed, the guard's slow-down never speeds her up."));
c.push(H3("11.1.6  A vessel that slows in gear"));
c.push(NOTE("A VESSEL THAT SLOWS IN GEAR IS SLOWED EARLY", "On a survey the console commands a slower turn's speed - or a slowed corner's - where a vessel that slows in gear, such as the DriX, must begin to come down: about 46 m before it at seven knots. The RUN block says so: SLOWING to low ... before the leg to waypoint N. That is the plan working, not a fault."));
c.push(P("The DriX does not shed speed the moment she is told: measured from her own logs, she holds her speed for about three seconds and then slows in gear toward her idle speed, so seven knots to four takes about 43 m and fifteen seconds. Punch Out and Upload judge every turn at the speed that lead delivers, and the simulator slows her the same way. A vessel that slows on the engine's ramp - the small-class boat, the 4 m example USV - is commanded at the turn."));
c.push(NOTE("THE GUARD KNOWS SHE SLOWS IN GEAR", "When the clearance guard offers to slow the DriX instead of holding her, it asks whether slowing would work the way she really slows - the console's one-second delay, about three seconds before the speed starts to fall, then the slow decay - not as if she were at LOW the instant it decided. So close to a hazard the guard holds her a little sooner than an instant slow-down would suggest, which is the honest answer."));
c.push(P("A boat already told LOW (the console slowing her ahead of a turn) but still well above it is treated as slowing, not as slow: the guard can still choose to slow rather than stop her, and it keeps the throttle low until the water ahead is clear at the speed she would go back to."));
c.push(H3("11.1.7  The alerts card and the guard bar"));
c.push(NOTE("THE ALERTS CARD", "Every message the console puts up, and every button that answers one, is on ONE card: the guard bar, the standing banner, the flash note, and beneath them the last six banners, notes and refusals with their times."));
c.push(P("**Bars stand on it while there is something to put right:** GUARD OFF (below), a lock transit's (6.1.3), NOT KEPT AWAKE and ON BATTERY while she is armed (13.8.3), and NOT RECORDING (14). With none of them up and no banner, it reads Nothing standing."));
c.push(P("The guard bar on it carries the rung, the reason and the buttons that answer it: PROCEED / CONTINUE AT LOW SPEED / RESUME SURVEY AT LOW SPEED / ROUTE ROUND HER NOW / RELEASE LOW / CANCEL OVERRIDE / LEAVE IT HOLDING."));
c.push(P("When the contact the guard is answering is under way on a fix over a minute old, the reason ends “her fix is 5 min old: she may not be where her keep-out stands”, and a flash note names each such vessel once (6.5.4)."));
c.push(NOTE("GUARD OFF", "While a run is in progress and the clearance guard is not watching her, a red GUARD OFF bar stands on the card beside the guard bar. It says why - no keep-out model in force, in the Nogo row's words; no position fix; or the guard has not yet looked at her - and that shore, depth and other vessels are not being watched."));
c.push(P("It stays through a pause, and goes when the run ends or the guard is back. It goes into the HISTORY list once each time it begins. Only the tab in charge shows it: not a view-only tab, and not the read-only port. While it stands, keep the lookout yourself, ready on the transmitter, and put right what it names. Where it says there is no keep-out model, press NOGO to read the chart again, unless it says the chart is being read now (6.2.1)."));
c.push(P("The card lives in the controls window. ON CHART on its head moves it to the chart above the command bar, and TO CONTROLS sends it back - one place at a time, remembered. With no controls window the chart shows it regardless. Drag it by its head; resize it by its corner (on the chart, up to half the chart wide). Every line in it wraps."));
c.push(P("**The guard bar's answers:**"));
c.push(B("PROCEED says you have assessed the water ahead and take responsibility for it: the console stops slowing and stopping her for that hazard."));
c.push(B("CONTINUE AT LOW SPEED is the same answer at the low speed: she is held at LOW rather than stopped."));
c.push(B("CANCEL OVERRIDE hands the hazard back to the console."));
c.push(B("LEAVE IT HOLDING, offered while the guard holds a plan, asks first, then leaves her station-keeping where she is and forgets the rest of that plan: a survey would have to be re-planned and run again from waypoint one, and a Go-To, Return-to-Home or transit commanded again."));
c.push(P("Neither PROCEED nor CONTINUE AT LOW SPEED hands her over: the console keeps watching and reporting and still takes the helm in extremis, and at LOW it keeps deviating where there is water."));
c.push(P("**A launch grant** - the console standing down against the berth she was launched from - is answered by the same buttons: DROP THE GRANT stops her and ends it. A grant that ends leaves her stopped, and the console may not steer for 20 seconds: TAKE THE HELM NOW lets it steer at once, and HOLD THE GRANT keeps it standing down against the berth."));
c.push(NOTE("RELEASE LOW", "A run held at the low speed on your word - CONTINUE AT LOW SPEED, RESUME SURVEY AT LOW SPEED, or a pause resume - stays there until you release it."));
c.push(P("The guard bar carries RELEASE LOW - BACK TO THE PLAN'S SPEED for as long as that holds, on its own as LOW - OPERATOR'S AUTHORITY once the water reads clear. CANCEL OVERRIDE releases it too, and so does any speed selector."));
c.push(P("PROCEED and CONTINUE AT LOW stand for the whole approach to the hazard you assessed. They end in extremis, when a different hazard is ahead (the bar names both), when the guard releases her (the water reads clear at the plan's speed), or when a contact under way closes more than 5 m nearer than the range you assessed. A hazard that stays put is passed, not closed on, so you are not asked again every few meters down the line."));
c.push(H3("11.1.8  A resume that would run into charted water"));
c.push(NOTE("NOT RESUMED AT LOW SPEED", "RESUME SURVEY AT LOW SPEED (and RESUME on a held Go-To, Return-to-Home or transit) hands her the same remainder with your override. The override lets a hazard pass at LOW; it does not make a shoal deep. A remainder that runs INTO charted water at the level now is not resumed."));
c.push(P("Resuming with your override is right for a hold you have judged: a contact you can see is no threat, a buffer a few meters too wide. It is wrong when the remainder itself runs into charted water. So the route she would be handed is walked first, from where she is to the end of the next coverage line."));
c.push(P("If it runs into a keep-out, nothing is commanded. The banner names what, how far it is from her and how far along the way on (she is backed up first), and the water now. She stays station-keeping and the remainder stays held. The banner offers the way on instead:"));
c.push(B("The first later line whose whole run - the line, its turn and the next line - is clear: right-click it and Resume from here (the way in is routed round it). With no such line the banner says so and names none."));
c.push(B("ROUTE ROUND HER NOW, offered when the hold is for charted water."));
c.push(B("Stop and punch the survey again at the water it will be flown in - offered always."));
c.push(P("A held leg is planned again at the water now when you re-command it. A boat already inside a keep-out is not refused for it, since getting her out is the way in's job; but a way on that runs back into one after it is, and so is a way out straight across the keep-out she is beside. It refuses a way on that runs into a keep-out, not one that only passes inside the buffer."));
c.push(P("**A held leg's end is checked again.** RESUME on a held Go-To, Return-to-Home or transit tests its end against the vessels the AIS shows not under way: with one berthed there since, the resume is refused in words and nothing is sent. Command her again."));
c.push(P("**The way back in is laid round them too.** When a held survey or leg resumes - on RESUME SURVEY AT LOW SPEED, on RESUME for a held Go-To, Return-to-Home or transit, or on its own once a contact is clear of the line - the way back in is routed round the vessels not under way as well as the keep-outs. The banner names what it went round, or says they were NOT laid round because the AIS read was too old (6.5.10). A backtrack point in a vessel's clear water is given up, not the resume, and she is named. A waypoint a vessel sits on is struck at the resume and banked for RE-FLY (6.5.9). If your boat is already inside a vessel's clear water when it resumes, the way back in answers her by her hull alone, as the guard does - it is not routed out of her clear water first."));
c.push(H2("11.2  The sequence"));
c.push(P("A mission runs in one order: Arm, Upload, Start, then monitor."));
c.push(H3("11.2.1  Starting a mission"));
c.push(P("To start a mission:"));
c.push(STEPS([
  "Press `Arm` to enable commanding, and confirm the transmitter's autonomy switch is forward.",
  "Press `Upload` to push the plan to the vessel. It first routes the approach and every inter-line transit clear of obstacles. It needs the console armed, no E-STOP, and at least one waypoint.",
  ["While the vessel is under way on a plan, Upload is unavailable: Hold or Stop first."],
  "Read the banner — it says what was routed and what was degraded.",
  "Press `Start` to begin the run. It needs the console armed, a plan uploaded, and no E-STOP.",
  "Confirm the RUN block shows the run progressing and End mode reads what you intended (11.5).",
  "Monitor — waypoint progress, the RUN block, the track, energy, and the water (11.4).",
]));
c.push(P("**Uploading never changes what the vessel is doing.** While she is under way on a plan, Upload is unavailable. While she is station-keeping or paused, the new plan waits for Start and the vessel carries on as it was: held on station, or paused and drifting. Start is live then too: it is what sends her on the waiting plan."));
c.push(P("If the chart model has not loaded, Upload asks before sending the plan unrouted — in the simulator too — and keeps a warning up that the approach and transits were not checked and the clearance guard is not watching the track. A plan goes whole or not at all: if its routed path has more waypoints than the console accepts, Upload is blocked before anything is sent, and the warning gives both numbers."));
c.push(P("Two more buttons appear beside Start when there is something to pick up again:"));
c.push(B("`Continue` — beside Start, only when a survey was broken off by a return home: routes her back to her line 100 m short of where she left it and flies the rest of that survey. After a fuel RTH it waits until she is refueled. See 4.3.3."));
c.push(B("`Re-fly` — beside Continue, only while the plan banks coverage that was struck for a vessel sitting on it: enabled, and flashing, when every struck waypoint tests clear of moored traffic on a fresh AIS read; the press routes her to the struck stretch and flies it. The x drops the record; the selector picks between banked stretches. See 6.5."));
c.push(H2("11.3  Pause, Stop, E-STOP"));
c.push(P("Pause, Stop and E-STOP all stop the vessel; the difference is what each leaves behind. To stop her, choose by what you want next:"));
c.push(B("To take the way off and keep her place in the plan, press `Pause`; `Start` resumes. She drifts while paused - to hold her where she is, use HOLD, which station-keeps (8.3)."));
c.push(B("To end the run, press `Stop`. The plan reverts to its first waypoint; to run it again, Upload and Start."));
c.push(B("To cut the motors from the console, press `E-STOP`. It latches a command-side motor cut and force-disarms: clear it and arm again before you command anything (11.3.4)."));
c.push(B("If the vessel does not take the E-STOP, or the link is lost, take the transmitter."));
c.push(TBL(["Control", "Does", "Recover by"], [
  ["`Pause`", "Takes the way off and keeps the next waypoint active. Nothing holds her on station while paused: she drifts with any current or wind (HOLD station-keeps). A vessel that was station-keeping goes back to it when resumed.", "`Start` resumes; or right-click a survey line → RESUME FROM HERE"],
  ["`Stop`", "Aborts the run and reverts to the first waypoint", "Re-Upload and Start"],
  ["`E-STOP`", "Latches a command-side motor cut and force-disarms", "Clear E-STOP, then re-arm"],
], [1300, 5060, 3000]));
c.push(P("Stop, E-STOP and a disarm each end station-keeping along with the run: nothing the console does afterwards will set the vessel moving again until you command it. Start on a plan that has already run to its end runs it again from its first waypoint. Stop, Pause and E-STOP are taken from any browser tab of this console (15.1)."));
c.push(H3("11.3.1  Pausing and resuming a run"));
c.push(P("Pause is a toggle. To pause a run and resume it:"));
c.push(STEPS([
  "Press `Pause`. She takes the way off and keeps the next waypoint active.",
  "While the run is paused the button reads RESUME and flashes. Press it to resume.",
  "She backs down the line she was running, far enough that the new coverage overlaps the old, and carries on at LOW speed.",
  "Press RELEASE LOW on the guard bar, or change a speed selector, to give her back the plan's speed (11.1.7).",
]));
c.push(P("Nothing holds her on station while she is paused: she drifts with any current or wind. To pick the survey up somewhere else instead, resume from a point you choose (11.3.2)."));
c.push(H3("11.3.2  Resuming from a point on a survey line"));
c.push(P("To pick the survey up from a point you choose:"));
c.push(STEPS([
  "Pause the run. RESUME FROM HERE is offered only while the run is paused - or while the guard holds a survey (below).",
  "Right-click a survey line at the point you want the survey picked up from. The click snaps to the line, and the row names the line and how far along it the point is.",
  "Choose RESUME FROM HERE. The console routes the vessel to that point and runs the line in the direction the plan runs it, then the rest of the plan.",
]));
c.push(P("A line still ahead skips what lay between; a line already flown is run again from that point. The speed is the governor's: the transit to the point at the transit speed, the line at the survey speed, as after Upload and Start - select LOW yourself if you want the survey slow."));
c.push(P("If the console cannot route a way in, or the point is one the keep-out model would hold the vessel off, it refuses before anything is sent and says why. A vessel holding at a Go-To point and then paused is refused too, because a held plan cannot be amended. If the run stopped being paused while it was routing, it sends nothing."));
c.push(P("**While the guard holds a survey** it can hand back - for a contact or a charted feature - the row is live whether or not you pressed Pause. The remainder is re-uploaded from the point you choose, routed there round the keep-outs and the AIS contacts. A point on the near side of a contact the vessel is holding for is refused, saying that the console routes round her itself."));
c.push(H3("11.3.3  Routing round an AIS contact"));
c.push(P("To take her round a contact:"));
c.push(STEPS([
  "Right-click the AIS contact - her hull on the chart.",
  "Choose ROUTE ROUND <name> (her length is in the key).",
]));
c.push(P("On a survey, a Go-To, a Return-to-Home or a transit the guard holds for her, it is the way round now - which is also what the console does by itself as soon as she is on station. On one running or paused, the plan is amended round her from the first point of her line - or of the leg - beyond her ring, the way in routed round the keep-outs and the contacts."));
c.push(P("When it cannot, the row says why (not on a coverage line, held for a charted feature, arm first). The held bar's ROUTE ROUND HER NOW is the same press, and is refused in words while the hold is paused - press PAUSE again first."));
c.push(H3("11.3.4  Releasing an E-STOP"));
c.push(P("**E-STOP from a second tab.** Any browser tab of this console may latch the E-STOP - a Stop, a Pause and an E-STOP are taken from any tab. Its RELEASE is the supervising tab's alone: a release from another tab is refused, the latch stays, and the refusal says so."));
c.push(P("To release the E-STOP:"));
c.push(STEPS([
  "Go to the supervising tab, or press TAKE OVER in the tab you are in first (15.1).",
  "Clear the E-STOP: its button reads CLEAR while it is latched.",
  "Arm again. Nothing moves her until you command her.",
]));
c.push(P("The controls window acts through the chart window, so the two are one tab."));
c.push(H2("11.4  What you should be watching"));
c.push(FIG("survey-on-chart.jpg", "A survey under way: the committed lines in yellow with their turns, the route uploaded to her in green, and the boat on her approach to the first line."));
c.push(B("**The water**, first. Everything below is secondary to that."));
c.push(B("The RUN block's status line and percent — the fastest read on whether the run is progressing."));
c.push(B("Energy, against the distance still to run. The card gives endurance and range for fueled vessels."));
c.push(B("The communications bar. A degrading link is visible before it is lost."));
c.push(B("The Nogo row, if the vessel is transiting into an area the model was not built for — it re-extracts, and says so."));
c.push(B("The guard bar, read with the WPT counter: a HOLD or SLOW it raises names water on the route ahead of her (below)."));
c.push(B("**The AVOIDING badge:** a red badge at the top of the chart whenever the console has her off your track to get past something (11.4.1)."));
c.push(P("**The guard bar and the WPT counter.** On a plan the look-ahead walks the route the vessel is flying from the waypoint she reports steering toward, so a HOLD or SLOW it raises names water on the route ahead of her. A waypoint she has just reached is counted as passed, as the vessel counts it."));
c.push(P("The leg she is on is measured from where the vessel began it - her own position after a Start or a Resume, the waypoint before otherwise. A plan the vessel has just taken is judged along its own route from its first moment, so a Return-to-Home begun while she is still turning is judged by where that route takes her, not by the way her bow points just then."));
c.push(H3("11.4.1  The AVOIDING badge"));
c.push(P("Whenever the console has her off the track you gave her to get past something, a red badge sits at the top of the chart reading `AVOIDING` and naming what she is getting past - `AVOIDING - DEVIATED ROUND A PIER`, `AVOIDING - ROUTED ROUND AIS: WORKBOAT (30 x 8 m)`, `AVOIDING - STEERED CLEAR OF ROCKS`. Once she has been off her track for more than a few seconds the badge also carries how long, as mm:ss."));
c.push(P("The Mission card's Doing row says the same thing in front of whatever she is doing, and HOVER THAT ROW for the sentence saying when the badge comes down. The badge itself takes no mouse, so that it can never swallow a click meant for the chart underneath it."));
c.push(H4("When it goes up and comes down"));
c.push(P("It goes up the moment the vessel ACCEPTS the maneuver, not when the console decides to try one, so a badge means she is really off her line."));
c.push(P("**It comes down when she passes the waypoint the maneuver puts her back on her plan at** - the dog-leg's rejoin, or the point the way round picked the plan up at. That is the same rule on a coverage line and on a Go-To, a Return-to-Home or a transit, so the run back to the line still counts as avoiding. After an IN EXTREMIS escape, which uploads one waypoint and chains nothing, there is no such waypoint: that badge stays up until she is commanded somewhere, which is also what ends the escape itself."));
c.push(P("Commanding her anywhere yourself clears it, because a plan you have just given her has not been deviated from yet. So does resuming a held survey from the bar, resuming from a point you choose on the chart (which replaces everything ahead of her), and Hold, Stop or the E-STOP - after any of those nothing is going to put her back."));
c.push(P("A pause and a resume do NOT clear it: that command only inserts a backtrack waypoint in front of what she had left to fly, so the badge follows the maneuver through it and comes down where it always would. It is shown while she is PAUSED - the plan is intact and she is still off her track. Nothing is shown at all while she is stopped, e-stopped or disarmed, because the badge promises she will be put back and after those nothing is going to do it."));
c.push(P("One bad telemetry frame does not clear it: the badge is worked out afresh from the frame in front of you, so a frame that arrives without the arming word simply says nothing and the next good one shows the maneuver again."));
c.push(H4("In every window"));
c.push(P("**Every window shows it**, not only the tab in charge. The supervising tab publishes the badge on the heartbeat it already sends and the console serves it to every page, so a second chart tab, the controls window and another machine watching the same console all show the same badge, up to one heartbeat (two seconds) behind. The controls window draws it from the once-a-second check it already makes on the console rather than from the chart's own stream, so it can be a second or two further behind again."));
c.push(P("A tab that stops reporting stops publishing it, because the badge promises something is putting her back and the tab running the ladder is the only thing that can - including one that said it was planning a route and then died."));
c.push(P("**Taking supervision over mid-maneuver does not take the badge down.** The console keeps the record - the elapsed time still counting on its own clock - and the tab you have just put in charge adopts it, pick-up and all. So the flag stays up in the window that is now commanding, and comes down when she passes the waypoint the maneuver puts her back on her plan at, exactly as it would have anywhere else."));
c.push(P("Reloading the supervising tab is the same, and so is closing the chart window and opening another one within two minutes; a window you open later than that starts clean. If the badge is up and you cannot see why, the guard bar and the last banners on the alerts card name the hazard and the rung."));
c.push(H2("11.5  End of plan — where the run leaves the vessel"));
c.push(P("The `End of plan` selector, on the Path planning card, decides what happens when a plan finishes:"));
c.push(TBL(["Setting", "At the end of the plan"], [
  ["RTH", "Return to HOME on a routed path and station-keep there — the default"],
  ["Complete", "Stop"],
  ["Loiter", "Station-keep at the last waypoint"],
  ["Repeat", "Loop the route until you Stop"],
], [1400, 7960]));
c.push(P("With RTH selected, THE RETURN ALSO HAPPENS AT THE END OF A GO-TO OR A TRANSIT, not only at the end of a survey. The RUN block's End mode says so for the whole run rather than only once the return begins, so you can confirm before the run ends where the vessel is going to finish."));
c.push(P("**End wait.** The field under End of plan holds her that many minutes - 0 to 240; blank or 0 is none, the default - at the end of a Go-To, a Transit or a passage's arrival before End of plan RTH sends her home. A finished survey or search goes home at once. The wait begins when she first holds there, and the banner, End mode and the Intent card say when she goes home."));
c.push(P("Press RTH to send her sooner; set End of plan to Loiter to keep her there, which ends the wait; any new command ends it too. A reload, another window taking over, the guard's hold and its resume, and being routed back to her hold leave the time she goes as it was. Lowering the minutes brings that time nearer; raising them does not put it off."));
c.push(P("Her fuel within 5% of the tank of her RTH point, where the low-fuel monitor would send her home (4.3.2), ends the wait early. That is a convenience: the monitor itself still sends her home at the RTH point, from the wait as from any hold. With no window supervising her the console stands her down (15.2), and nothing sends her home until you Continue her. A window whose plan saves are refused cannot record the wait, so End of plan RTH sends her home at once and says why."));
c.push(P("**The return starts slow.** It begins from the hold at the plan's end, so she first turns onto the way home at her slow speed, and takes the transit speed once her bow is within 30 degrees of the course she steers (8.1.3)."));
c.push(P("**And at a passage's arrival.** The arrival is the end of the mission, so End of plan RTH sends her home from it, along the passage when home is more than 50 km away. A section's end, a fuel stop and a port the passage was diverted to are not the end of the mission: there she waits for CONTINUE PASSAGE."));
c.push(P("The setting is LIVE from the moment you change it — the end-of-plan return gates on it continuously, so switching to RTH part-way through a run arms a return, and switching away from it disarms one. What waits for the next Upload is the behavior the vessel itself falls back on at its last waypoint with no console attached."));
c.push(NOTE("WHEN IT WILL NOT SAY RTH", "End mode only promises a return the vessel can actually make. With no HOME set, disarmed, E-STOP latched, on a Repeat run that never ends, or after a return that was routed and refused, it reads what the vessel will really do instead. Believe it."));
c.push(H3("11.5.1  A passage home from where she is"));
c.push(P("On diesel hulls, past 50 km from home - with no passage on the plan to go home along and no passage being sailed - RTH is planned as a passage from her position. The chart is read along the way home, the passage is planned coarse and its two ends in detail, and she is sent home a section at a time as an RTH. Until the first section is sent she carries on as she was. She holds at home at the end."));
c.push(P("This applies to your RTH, to End of plan RTH and to the low-fuel RTH. Your RTH and End of plan need 20% of the tank on arrival home. The low-fuel RTH goes if she reaches home at all, and the survey she broke off is kept for CONTINUE after the refuel."));
c.push(P("It is refused, with the reason, when its ends cannot be planned in detail, home is a ROC's, the hull runs on a battery, or the fuel is short."));
c.push(H3("11.5.2  While the way home is planned: withdrawn, or asked again"));
c.push(P("Planning takes minutes, so before the first section is sent the way home is withdrawn, with nothing sent, when:"));
c.push(B("you press STOP, PAUSE, HOLD or E-STOP;"));
c.push(B("a new link comes up, or home moves;"));
c.push(B("the guard commands an escape (whether or not she takes it);"));
c.push(B("this console commands another motion (uploading a new survey counts), or she is commanded elsewhere."));
c.push(P("A hold is waited through, except by End of plan, whose way home is also withdrawn if you switch End of plan away from RTH while it plans. A low-fuel RTH is also withdrawn if you turn the energy override on while it plans."));
c.push(P("**Asked again.** A low-fuel RTH withdrawn because home moved, or by the guard's escape, is asked again, and so is End of plan's way home: neither is your word against going home. The banner says End of plan RTH WAITING, and it is asked again 15 seconds later, for the home she has now."));
c.push(P("What would have withdrawn it while it planned ends it: pressing STOP, PAUSE, HOLD or E-STOP in this window, or another command this console gives (uploading a plan counts), at any time in those 15 seconds; or, if still so when the 15 seconds are up, a PAUSE or STOP from another window, or End of plan switched away from RTH. The banner then says End of plan RTH is not asked again, and why."));
c.push(P("After the guard's escape it is asked again once, and only if the guard has been quiet since; otherwise it ends there, and you command her when it is safe."));
c.push(P("**One way home at a time.** Pressing RTH again, or a low-fuel RTH while yours plans, joins the one being planned and goes with it; if the first is withdrawn for a reason of its own, the second is planned again on its own. While a section is being sent, End of plan and the low-fuel RTH wait and try again 15 seconds later, and your RTH asks you to press it again."));
c.push(P("**The way home before your plan.** The planner takes one plan at a time. When the Passage tab is planning a passage (Plan passage, or a Go-To past 50 km being planned as one), the low-fuel RTH and your RTH withdraw it and the way home is planned as soon as it lets go. The banner says the passage was not planned and which RTH took the planner; the chart tiles it read are kept, so pressing Plan passage again later picks up from there. End of plan's return does not withdraw it: it waits and tries again 15 seconds later. A STOP, home moving or another command while the passage lets go withdraws the RTH, and nothing is sent. If the passage has not let go within a minute, the RTH waits as above, and the passage is still withdrawn when it ends."));
c.push(P("Within 50 km the return is planned in one chart box, and it is kept while it plans the same way (8.4)."));
c.push(H3("11.5.3  Her hold, and which window sends her home"));
c.push(P("After an escape she took she holds where the guard put her, and nothing is sent home from that hold: the next plan you command goes home at its end. Being routed back to the hold an escape left her on does not withdraw an RTH you pressed there."));
c.push(P("When she is set off her hold and the console routes her back to it, that is the same motion carrying on. An End of plan return already sent, refused or waiting at that hold is not sent again when she is back on station. She is routed back even while End of plan plans its way home or waits to ask again, and only by the window that supervises her."));
c.push(P("She is never routed back over a command still on its way to her: the console refuses a re-approach once she is on another run or no longer holding. A new motion first seen at its hold (she arrived before this window saw her under way) arms a new return at its end. An Upload the console takes counts as your command even when the chart cannot show it because she was being routed back as it went out, so a way home being planned or waiting is withdrawn by it."));
c.push(P("**Which window.** End of plan's return is decided in each window as she arrives: a window that is only watching sends nothing, and taking over later does not send her either. If no window was supervising her when she arrived, press RTH. An End wait is the exception: a window that takes over sends her home when the wait ends, and if no window was supervising when she arrived, the wait begins at the take-over."));
c.push(H3("11.5.4  When planning the way home takes too long"));
c.push(P("**The chart read along the way home** is given up if it has not finished 30 minutes after it was asked for, and the refusal says how much was read. End of plan and the low-fuel RTH try again 15 seconds later, and your RTH asks you to press it again. The tiles read are kept, so the next try picks up from there. Plan passage and Read chart give up the same way."));
c.push(P("A single request the console does not answer within 30 seconds, or one that fails on the network or with the console's own error, is asked again: it is not taken as a refusal. A console that has answered nothing it could use for 2 minutes is given up then, not after the 30, and the refusal says what the last request got. Tiles the console could not read are not counted as read."));
c.push(P("Where End of plan or the low-fuel RTH will try again, the banner says RTH WAITING rather than refused; if you switch End of plan away from RTH meanwhile, its return is withdrawn."));
c.push(P("**The rest of the planning** gives up the same way and is tried again the same way: the planning grids if the console has answered none for 2 minutes or they are not all in after 5, the coarse search after 5 minutes, and the detailed plan of either end if its chart has not arrived in 5 minutes or its route search has run past 2. The banner names which did not answer."));
c.push(P("On the Passage tab, a plan whose end was given up stays on the chart marked NOT SAILABLE, with what did not answer: press Plan passage again. If the console is restarted while the chart is being read, the read is asked for again."));
c.push(P("**Sending the first section** has an end too. Once the way home is planned, sending its first section reads the chart round it. That read is the same one behind Go-To, Upload, Transit, Punch Out, Set Home and the guard's own area, and it is given up at 30 minutes, longer for a wide box (90 seconds a chart tile, up to about 2 hours)."));
c.push(P("The console's own error, a network failure or a reply that is not a chart ends that read at once, and the banner names which. STOP, PAUSE, HOLD or E-STOP pressed while it is waited on ends it within a second. End of plan and the low-fuel RTH then say RTH WAITING and try again 15 seconds later."));
c.push(P("Your RTH, a Go-To, a Transit, an Upload and Sail passage then say nothing was sent and to command it again. Punch Out says the lines were not trimmed, and Set Home says the point was not checked. This holds even when the command's points lie in water already read."));
c.push(P("After a time-out the console goes on reading and keeps the tiles it reads, and the banner says so only then. A second Set Home given while the first is still being checked replaces it. The guard keeps the model it has: if the chart round her cannot be read again while she is in the water already read, the NOGO row says so and it is read again every 30 seconds while she has a position fix."));
c.push(P("If the reply to a section's command is lost, End of plan and the low-fuel RTH ask again 15 seconds later; if she took it, nothing more is sent."));
c.push(P("**Nothing else cancels the read.** The console never stops the chart read along the way home itself. The background measure of her distance home by water reads the same chart, but it asks the console only for a way home it can use and cancels nothing, and the console does not let one window's cancel stop a chart read another is waiting on."));
c.push(P("A window left open on an older page can still send a cancel: reload it when the vessel is not under way. If the read is stopped all the same, the banner says so, End of plan and the low-fuel RTH try again 15 seconds later, and your RTH asks you to press it again."));

// 12 --------------------------------------------------------------------------
c.push(H1("12  Remote Operations Centers and a moving HOME"));
c.push(P("`ROC` tracks the place the vessel is operated from, and lets you make it HOME. Two kinds:"));
c.push(B("SHORE — a fixed position. Its ARRIVAL POINT is offset from it by a range and bearing you enter, which is how you put the recovery point at the ramp rather than at the antenna."));
c.push(B("SHIP (mothership) — a position that MOVES. Its offset is normally measured from the ship's own course, so “so many meters astern” stays astern as she turns."));
c.push(H2("12.1  Place, edit, confirm"));
c.push(P("To place a Remote Operations Center:"));
c.push(STEPS([
  "Click `+ Shore` or `+ Ship`.",
  "Click the chart to place it. It is now STAGED: editable, and it CANNOT be HOME.",
  "Set its position and its recovery offset. For a ship, set its heading and speed as well.",
  "Press Confirm. That activates it, and starts a ship steaming.",
  "To make it HOME, pick its HOME radio on the card.",
]));
c.push(P("Selecting Hold reverts it to staged, for editing again."));
c.push(P("**A ship read back from the file comes up held.** A ship that was under way when the ROC list was last saved comes back staged, where the file has her, with her heading and speed still on the card, and the console's window says so. Press Confirm to start her again. A shore ROC, and a ship lying still, come back as they were saved. Nothing steams a ship but the simulator: on a real link, a ship you confirm with no GPS feed still reads as under way, though nothing moves her."));
c.push(P("**HOME from a ROC.** Pick a confirmed ROC's HOME radio on the card to make it HOME: Return-to-Home then goes to its arrival point. No ROC HOME (HOME to her position), under the list, stops using any ROC as HOME. If a ROC was HOME, HOME becomes the boat's PRESENT position, not her launch point, and the note line says so. To put HOME back at the launch point, use SET HOME HERE on the chart menu (8.5)."));
c.push(P("**A ROC's position from GPS.** Instead of typing its position, a ROC can follow a GPS feed: GPS sim attaches a simulated one, and an address typed as host:port with Conn connects to a real NMEA feed over TCP. While a feed is attached the position fields - and a ship's heading and speed - are locked; Detach returns them to manual. A feed is not kept over a restart, so a ship that had one comes back held (12.2)."));
c.push(H2("12.2  Removing one, and what survives a restart"));
c.push(P("To remove a Remote Operations Center:"));
c.push(STEPS([
  "Open the ROC list with `ROC`.",
  "Press `Remove` on the ROC's row. It is deleted immediately: the row goes and the registry is written straight away.",
]));
c.push(P("**The list you see this session is not bounded:** place as many operations centers as the work needs. What is bounded is what COMES BACK. Only the three most recently placed survive a restart, so the card cannot fill up with the leftovers of every session that went before it. If one of them is HOME it is always among the three, so that it is there to make HOME again."));
c.push(P("**HOME itself does not survive a restart.** The ROC that was HOME comes back as a ROC, not as HOME: after a restart HOME is the vessel's first fix until you pick a ROC's HOME radio again (12.1)."));
c.push(P("**Nor does a ship's way.** A ship that was under way comes back held: staged where the list was last saved - not where she had got to when the console stopped - with her heading and speed. Confirm starts her (12.1). The console does not rewrite the file to say so; the file says she is held the next time the list is saved for another reason (a Reset, a Spawn, a vessel switch)."));
c.push(NOTE("IF THE CARD EVER OPENS FULL OF STRANGERS", "It trims itself to the three most recent on the next start — you do not have to delete anything by hand."));
c.push(P("A long list is also slow to edit: every change re-sends and re-draws the whole list, so with a very long one a Remove can take about a second to appear, which looks exactly like a button that does not work."));
c.push(H3("12.2.1  Removing the ROC that is HOME"));
c.push(P("Removing the ROC that is HOME moves HOME to where the vessel is at that moment - not to her first fix, nor to where Set Home last put it. To remove it and choose where HOME goes:"));
c.push(STEPS([
  "To hand HOME to another ROC, confirm that one (12.1) and pick its HOME radio first: the ROC you remove is then no longer HOME.",
  "Press `Remove` on the ROC's row. It is deleted at once, with no question asked.",
  "If it was still HOME, read the note line: “Home was following a ROC that is no longer selected - home is now the present position.”",
  "To put HOME somewhere else, right-click the point on the chart, choose Set Home here, and read the banner (8.5.1).",
]));
c.push(P("Set Home here does not hold while a ROC is HOME: the ROC's arrival point takes HOME back at the next update, though the banner says Home set. Set it after the Remove. No ROC HOME (HOME to her position), and Hold on a ship that is HOME, also move HOME to her present position."));
c.push(H2("12.3  A moving recovery"));
c.push(P("With a ship UNDER WAY selected as HOME, Return-to-Home CHASES it: the console re-aims the vessel at the current arrival point as the ship moves. A moving recovery point is driven DIRECT rather than routed, because a detour computed against a point that has since moved is worse than useless."));
c.push(P("**A ROC that is not moving** - a shore station, or a ship lying still - is returned to like the console's own HOME: on a routed path, held off it where it must be, with the clear water round the hold point and the slow arrival (6.5.11), and the note names it. If a ROC's GPS link is lost, the note says the point is where it WAS, not where it is."));
c.push(P("**A ship that gets under way after you press RTH** is chased from the first frame that reads her moving: the route to where she lay is dropped, the boat drives straight at her, re-aimed as she moves and untested against the chart and the vessels between, and the note says she got under way. Only the ROC the return was planned to is chased, not another selected since; a Stop and a Start of that RTH chase her too."));
c.push(P("**A chase you stop or pause is taken up again by Start.** Press Start (or Continue) on that Return-to-Home and the boat chases her again from where she is now - not to the point she was at when you stopped - and the note says she is being chased again, or that she lies still now and the boat is driven to where she lies. Not if you have made another ROC home meanwhile: re-home to chase that one."));
c.push(NOTE("CHECK THE CLOSING SPEED", "A return only converges if the vessel can actually overhaul the ship. The card computes the closing rate against THIS vessel's top speed and says plainly when the ship is uncatchable. A mothership one vessel overhauls easily is one a slower vessel never reaches."));

// 13 --------------------------------------------------------------------------
c.push(H1("13  Contingencies"));
c.push(H2("13.1  The link drops mid-run"));
c.push(P("When the link drops while she is running:"));
c.push(STEPS([
  "TAKE THE TRANSMITTER.",
  "Keep your eyes on the vessel. The console has disarmed and stopped commanding, and reports the vessel's own failsafe.",
  "When the link returns, decide whether to recover the run: the console will not resume it by itself. To recover it, see 13.1.1.",
]));
c.push(P("The console auto-disarms and stops commanding after roughly three seconds without telemetry. It will not auto-resume when the link returns: recovering the run is your decision, made with eyes on the vessel. The session record captures the dropout."));
c.push(H3("13.1.1  Recovering the run after the link comes back"));
c.push(P("To recover the run after the link drops mid-run and comes back:"));
c.push(STEPS([
  "Check the top bar: the link dot is green, the text beside it ends in `ok`, and the autonomy pill reads SAFE, not FAILSAFE. Until then ARM, UPLOAD, START and every motion are refused with LINK LOST.",
  "Look at the vessel and the water round her. Keep the transmitter until you are ready to hand her back to the console.",
  "Press ARM and confirm (2.2.1).",
  "Press UPLOAD: it routes a new approach from where she is now. Then press START: she runs the plan from its first waypoint.",
  ["To leave out the surveys she has finished, click the first unfinished survey's row in the survey table and press its GO-TO instead: it uploads the plan from that survey on and starts it (9.9.5). Each row reads how many of its lines she has run.", "On a passage, press CONTINUE PASSAGE, beside Start: it takes her back to where she left the passage, and on (8.7.5).", "After a Go-To, Return-to-Home, Transit or Hold, give the command again."],
  "Watch the RUN block until it shows the run under way (4.3.1).",
]));
c.push(H4("What survives a dropout, and why there is no Resume"));
c.push(P("**She is stopped, not paused.** The console records it as a Stop (11.3) and leaves her disarmed, so there is no RESUME, CONTINUE or RESUME FROM HERE to press. START without a new UPLOAD sends her back to the first waypoint of the old route, which was planned from where she was then."));
c.push(P("What is kept: the plan itself, how many of each survey's lines she has finished, and where she left a passage. On a passage the banner says she left it for a Stop, because the console records a dropout as a Stop."));
c.push(H2("13.2  A command is refused"));
c.push(P("When a command is refused:"));
c.push(STEPS([
  "Read the reason: the console names it, and the blocking feature is pulsed on the chart with a cross.",
  "Choose a remedy, in order of preference:",
  ["Re-plan around it.", "Move the target.", "Widen or narrow the buffer deliberately.", "Take manual control."],
]));
c.push(P("Do not repeat the command hoping for a different answer — the model has not changed."));
c.push(H2("13.2.1  Corner slowing has lapsed"));
c.push(P("When you Upload, the console walks the routed plan and works out which corners the hull would round INSIDE the keep-out buffer at the survey speed. It banners how many, and then commands the LOW speed at each of those corners by itself as the vessel reaches them — everything else in the plan runs at the speed you set. That promise is tied to THE EXACT PLAN it measured, by the waypoint numbering the vessel reports."));
c.push(P("Four things change the plan underneath it, and all four end the promise: the clearance guard DEVIATING around a hazard, a resume that backs the survey down the line to overlap what the hold missed, a resume of a remainder the guard had held, and any new Upload. The first three put up CORNER SLOWING HAS LAPSED and name which one it was. Nothing is being slowed for a corner after that — the clearance guard is unchanged and still assessing the track ahead, but the corner speeds are gone."));
c.push(P("What to do when it lapses:"));
c.push(STEPS([
  "Set the survey speed to its slowest whole knot to fly the rest of the plan slowly - the hull's low speed rounded up, which on the DriX and BEN is the speed the corners would have been taken at (the small-class hull's 1.5 kn low becomes 2).",
  "If the run still has a long way to go, have the corners measured again: Hold, Upload the plan again and Start. The console re-measures against the plan the vessel is actually flying.",
]));
c.push(P("The corners can only be MEASURED again by an Upload. The console will not guess which corners of an amended route the old numbers name: a slow command at the wrong waypoint is worse than no slow command at all."));
c.push(P("A command the vessel REFUSED does not end the promise, because a refusal means she is still flying the plan the corners were measured on. A command whose reply was LOST does end it: she may have taken it, and the console cannot say which route she is on."));
c.push(H2("13.3  The plan will not route"));
c.push(P("When the plan will not route, check in turn:"));
c.push(STEPS([
  "Check the Nogo row. If it gives a reason in amber rather than a zone count or `clear — none charted`, there is no model — see 13.4.",
  "Check the buffer. A tight marina may need a smaller one; the vessel's own floor still applies.",
  "Check the vessel. A deep-draft profile refuses water a shallow one crosses.",
  "Check the water level band. A remote reading is not applied, so charted depths are being used raw.",
]));
c.push(H2("13.4  No chart coverage"));
c.push(P("The console says so and routes DIRECT. Every leg is then unverified, and the clearance guard does not assess contacts. The same holds where the chart was read but not whole (6.2.1): press NOGO to read it again. Open water read whole is not this case: the row reads `clear — none charted` and the model is in force. Choose one:"));
c.push(B("Work manually."));
c.push(B("Pre-cache the chart for the area before you go (13.4.1)."));
c.push(B("Accept the risk explicitly and keep the vessel in sight."));
c.push(H3("13.4.1  Caching the chart for the area before a job"));
c.push(P("To make sure the chart for the operating area is loaded and cached before you go, do this while you still have a network:"));
c.push(STEPS([
  "On the Path planning card, open the PASSAGE tab. With no line on it the chart is armed at once and says DRAWING PASSAGE · ESC TO STOP; if it is not, press DRAW.",
  "Click the chart in the middle of the operating area, or at a few points across a large one. The line runs from the boat through your points.",
  "Press READ CHART. The line under it counts the tiles - `reading chart: 3 of 8 tiles` - and a tile not read before takes up to a minute.",
  "Read the banner when it ends. It closes `The tiles are kept: this water is read from them from now on, offline too.` If it says a tile could NOT be read, press READ CHART again.",
  "Press Esc, then CLEAR on the tab to drop the line.",
  "To keep the chart picture as well, in a terminal in the console's folder run `python asv_console.py --fetch-charts \"LAT,LON,RADIUS_KM\"` with the area's center and a radius in km - `\"43.07,-70.71,5\"` for 5 km round New Castle. It ends `done: N fetched, N cached, N failed` and exits; it does not start a console.",
  ["If it stops at `tile cap (6000) reached`, shrink the radius, or narrow `--zooms` (8-16 by default)."],
]));
c.push(H4("What is cached, and how to tell"));
c.push(P("READ CHART keeps the chart's features, which the keep-out model is built from: every quarter-degree chart tile within 5 km of the line. `--fetch-charts` keeps only the chart picture the chart window draws, at zooms 8 to 16 by default; panning and zooming over an area keeps the picture tiles drawn, too. Neither moves the boat, and both work on any hull: only PLAN PASSAGE and SAIL PASSAGE on that tab are for the diesel hulls."));
c.push(P("The cache is the `charts` folder in the console's folder, used by every console run from that folder (`--state-dir` does not move it), and it is not capped. Nothing on screen maps what it holds. To check an area, press READ CHART on the same line again, or run the same `--fetch-charts` again: what is kept answers at once, and the command counts it as cached, with none fetched."));
c.push(P("**Without a network**, an area never read cannot be read: the banner says the chart here could NOT be read, the Nogo row is amber, and nothing is routed there, not even straight, until it is read (6.2.1). Kept tiles are served offline whatever their age."));
c.push(H2("13.5  Energy running low"));
c.push(P("The energy readout bands as it depletes, and fueled vessels report endurance and range. When it runs low:"));
c.push(STEPS([
  "Decide against the distance still to run and the distance HOME — not against the percentage.",
  "Allow for the return: it is a routed transit, and may be considerably longer than the straight-line range shown.",
]));
c.push(H2("13.6  The turn is reported untrackable"));
c.push(P("See 9.5.1. The pattern asks the vessel to reverse where no turn it can fly is clear, so Add to plan is refused. To clear it:"));
c.push(STEPS([
  "Read the note under the button: it lists the remedies that apply there.",
  "Apply one of them:",
  ["Pull the line ends back from what refused the turn.", "Strike off a run.", "For a turn the vessel could not track, slow the TURN speed — the punch reruns by itself.", "For a pattern of teardrop turns, widen the spacing."],
  "After any other change, Punch Out again.",
  "If Punch Out's own clearing stopped before it finished, read why on its row on the Survey card, then press Keep clearing or Clear again, or strike runs by hand.",
]));
c.push(P("Punch Out strikes the blocking runs off by itself, one at a time (9.5.1, CLEARING BLOCKED LINES). Its row on the Survey card says why when it stops before it has finished."));
c.push(H2("13.7  Something on the card looks stale"));
c.push(P("The water level updates on the tide service's own cadence, not instantly — a station change can leave the previous value standing for a few minutes, which is why the reading is banded by distance. Traffic type information also lags, because vessels broadcast their static data on a slow cycle."));
c.push(P("Every environmental reading says how old it is. The water level always shows its age, and past 25 minutes it is no longer applied to charted depths. The wind row shows the age of the oldest buoy report behind it; buoys report about hourly, so an hour is ordinary there. The current is recomputed every minute and shows an age only once it is more than five minutes old, which means the console has stopped refreshing it."));
c.push(P("If a row's tooltip says the last update failed, the console hit an error fetching that reading and carries on: the reading stands, aging, until a new one arrives. When the Current row says the port's model does not cover this position, no current forecast exists for where the vessel is."));
c.push(P("**The current row while NOAA's model server is slow.** The look for a new forecast cycle runs behind the reading: if the server has not answered within 20 seconds the row says the look has not answered and goes on refreshing from the cycle it holds, and the new forecast lands when the look does. A cycle on disk that cannot be read is set aside and fetched again, and the row says so."));
c.push(P("**An amber age on the traffic card** is a vessel under way whose last position report is over a minute old: the feed has not heard her since, and the guard cannot place her (6.5.4). It is not a fault in the console, and on the public feed it is common. A receiver of your own places the vessels in its range (6.5.3)."));
c.push(H3("13.7.1  When the water level is stale"));
c.push(P("When the water level is stale - the WATER LVL row shows an age over 25 minutes and ends `⚠ (datum)` - the level is not added to charted depths. What to do:"));
c.push(STEPS([
  "Hover the WATER LVL row. The tooltip says how old the reading is and, if the console's last update failed, `The last update failed:` and why.",
  "Press ↻ beside `WATER M` under ROUTE RULES on the Path planning card. The console asks the nearest stations again at once; if a fresh reading comes, the row shows its age and `⚠ (datum)` goes.",
  "If it stays stale, open the station's own page with ⏏ Tide on the top bar (15.3), or look at it if it is open, and see whether the station is still reporting.",
  "Decide whether the job can run on chart datum meanwhile: the depths as charted, the conservative way unless the tide is below datum.",
  "If you know the local level and need the correction, or the tide is below datum, set the water level by hand (7.3.1).",
  "When the station's page shows it reporting again, clear your level (7.3.1): while your level is in force the row shows it, not the station's.",
]));
c.push(P("The age is timed from the station's own observation, so a reading goes stale when the station's own newest observation is that old, or when the console's updates fail and it keeps the last reading it had - the tooltip then says the last update failed. With no answer from the tide service at all, the row reads `--!` instead (7.2.2)."));
c.push(H2("13.8  CONSOLE FAULT or TELEMETRY STALE"));
c.push(P("TELEMETRY STALE means no update has reached this page for more than two seconds while the console should be sending them. The chart and every readout are frozen where they were, the link dot is red and the text beside it reads `stale` - and the clearance guard, which runs on every update, is not watching."));
c.push(P("When TELEMETRY STALE is up:"));
c.push(STEPS([
  "If the vessel is under way, TAKE THE TRANSMITTER.",
  "Find out whether the console is still running: the checks are in 13.8.1.",
]));
c.push(P("The banner goes by itself when updates arrive again."));
c.push(P("CONSOLE FAULT means something failed and kept running, and the banner says which:"));
c.push(B("`This page has failed to process N recent telemetry frames` is the page's own handling of each update - where the clearance guard, the speed governor and the end-of-plan chain run - failing, so those protections may not be running."));
c.push(B("`The console's telemetry loop has failed N time(s) since HH:MM:SS` is the console itself hitting an error while it produces updates and carrying on: readings may be wrong."));
c.push(P("When CONSOLE FAULT is up:"));
c.push(STEPS([
  "Read which failure the banner names, and follow 13.8.2.",
  "For the page's failure: reload the page, and take the transmitter if the vessel is under way.",
  "For the console's telemetry loop: the console's own window and the session log have the detail.",
  "If the banner keeps coming back, report it as a defect, with the error it names.",
]));
c.push(P("Either banner goes after two seconds without a failure."));
c.push(H3("13.8.1  TELEMETRY STALE: what to check"));
c.push(P("TELEMETRY STALE is about the console and this page, not the vessel's link. When it is up, check in turn:"));
c.push(STEPS([
  "If the vessel is under way, TAKE THE TRANSMITTER: the clearance guard is not watching while the banner is up.",
  "Look at the console's own window, the one it was started in. If it has closed, or its last lines say it is shutting down or has stopped, the console has stopped: start it again as in 13.9.1.",
  "If that window is still open, reload this page. If the page will not load, the console is not answering: restart it as in 13.9.1.",
  "If the page loads and its readouts move again, this page had stopped, not the console. Keep it from freezing or sleeping (15.2.4, 15.2.5).",
  "If the page loads but its readouts still do not move, the console is running and sending no updates. Restart it when she is not under way (13.9.1), and report it with the time.",
]));
c.push(P("The banner goes up when no update has reached this page for two seconds while the console is connected to a vessel, and the text beside the link dot then ends in `stale`. A lost link to the vessel is different: the console goes on sending updates, the autonomy pill reads FAILSAFE and the text ends in `lost` (13.1). The banner goes by itself on the next update."));
c.push(P("**What the console said is kept** in console.log, in the logs folder (14.3.1), each line with its time: read it when the console's window has closed, or to find what it said before it stopped. A console ended from the Task Manager or by a loss of power can be missing its last second or so, and an error Python itself could not report is not in it."));
c.push(H3("13.8.2  Clearing a CONSOLE FAULT"));
c.push(P("When CONSOLE FAULT is up, read which failure it names, then:"));
c.push(STEPS([
  "If the vessel is under way, take the transmitter: a fault in this page can leave the clearance guard and the speed governor not running.",
  "If it says this page has failed to process recent telemetry frames, reload the page. If the reloaded page reads 👁 VIEW ONLY · TAKE OVER, press it (15.1.1).",
  "If it says the console's telemetry loop has failed, check her position, speed and heading against what you can see: they may be wrong. The console's own window names where it failed, in a line saying the telemetry loop raised and carries on.",
  "Wait: either banner goes by itself after two seconds without a failure.",
  "If it comes back, report it as a defect with the error the banner gives in brackets and the time. The session record has it too (14.1).",
]));
c.push(H3("13.8.3  When the console's PC slept"));
c.push(P("The console runs on a PC, and while that PC sleeps the console does not run at all: no clearance guard, no speed governor, no supervision and no recording. The vessel keeps her own safety systems throughout, and the RC transmitter is master."));
c.push(P("**While she is armed or a run is in progress, the console keeps its PC awake.** It asks Windows to hold off the sleep that comes when nobody is using the PC - its idle timer - and, while a run is in progress, to keep the display on too. It lets go when she is disarmed, and it changes none of the PC's settings. Three things still put the PC to sleep or off, and the console says which of them apply at its start and in the HISTORY list each time she is armed:"));
c.push(B("Closing the lid, where the PC's power settings make the lid sleep it."));
c.push(B("Pressing the power button, where they make the button sleep it or turn it off."));
c.push(B("Windows hibernating the PC at its critical battery level, whatever the console asks: run it on mains power."));
c.push(P("While a run is in progress the chart window in charge also asks the browser to keep the screen on in front of it. The browser lets go while the window is hidden, and the window asks again when it is shown."));
c.push(P("**Started with `--no-keep-awake`**, the console asks for nothing, and the PC may sleep on its idle timer in the middle of a mission: its window says so at the start, and the HISTORY list each time she is armed. On a system other than Windows the console cannot ask, and the PC's own sleep settings apply."));
c.push(P("**Two bars on the ALERTS card stand while she is armed:**"));
c.push(B("A red NOT KEPT AWAKE bar: Windows refused the console's request, or the console's watch of its PC has stopped. The PC may sleep on its idle timer, and with the watch stopped a sleep would not be recorded. Keep the PC in use, or set its sleep to Never, until she is disarmed; then restart the console."));
c.push(B("An amber ON BATTERY bar: the PC is not on mains power, and keep-awake does not stop Windows hibernating it at critical battery. Put it on mains power."));
c.push(P("**At a wake**, the console's window has one line for the sleep - `[host] this PC was asleep 1 min 0 s (14:02:11 to 14:03:11): the console did not run` - and the page one banner: `⚠ THIS PC WAS ASLEEP for 1 min 0 s (14:02:11 to 14:03:11): the console did not run`. While she is armed or a run is in progress the banner goes on to say that no clearance guard or speed governor watched her meanwhile, and to read the chart and the Mission Status card before relying on the console again."));
c.push(P("The banner reads THIS PC WAS PROBABLY ASLEEP where the console could judge the sleep only by the PC's wall clock, which a clock set by hand moves too; and THE CONSOLE STALLED where the PC did not sleep but the console did not run for 30 seconds or more. A page opened from another PC says THE CONSOLE'S PC."));
c.push(P("It takes the place of any banner but an alarm; under an alarm it goes into the HISTORY list instead. TELEMETRY STALE may rise for a moment at the wake and goes by itself. The page's own THE PAGE STOPPED RESPONDING and THIS TAB WAS ASLEEP banners do not stand for the same gap: either may show for a moment, and is then kept in the HISTORY list."));
c.push(P("**A sleep longer than the vessel's supervision limit** - 45 seconds on every vessel supplied (15.2) - usually stands her down at the wake as well, because no browser tab supervised her while the PC slept. The banner then is the stand-down's, and it says why: `⚠⚠ SUPERVISION LOST — this console took the way off at 14:03:12 because this PC was asleep for 1 min 0 s (14:02:11 to 14:03:11) and the console did not run, ...`, or that the console stalled. The console's window says the same in its `[supervisor] ⚠⚠ STOOD HER DOWN` line."));
c.push(P("The session record has every sleep with its times and what she was doing, the PC's power at the start and at each change - onto its battery, back on mains, low, critical, battery saver on or off - and each keep-awake request and refusal, even while the recording is quiet (14). When the PC slept:"));
c.push(STEPS([
  "If she is under way, look at her, and take the transmitter if she needs it.",
  "Read the chart and the Mission Status card: where she is, what she is doing, and whether the run is still the one you expect.",
  "If she was stood down, recover her as in 15.2.1: look at the water, then press Continue.",
  "Before the next run, find out what put the PC to sleep: the lid, the power button, a battery run down, or a sleep someone asked for (16.1).",
]));
c.push(H2("13.9  RESTART CONSOLE or RELOAD PAGE"));
c.push(P("The page is read fresh every time it is loaded, but the console's own program only when the console starts. When the two are different versions - after an update while the console was running - controls on the page can quietly do nothing, so the top bar says which one is behind. Hover the pill for the two versions."));
c.push(P("When the top bar shows RESTART CONSOLE or RELOAD PAGE:"));
c.push(STEPS([
  "Wait until the vessel is not under way.",
  "RESTART CONSOLE means the program on disk has changed since this console started: stop the console and start it again (13.9.1).",
  "RELOAD PAGE means the console was restarted with a different version than this page was loaded from: reload the page (13.9.2).",
]));

c.push(H3("13.9.1  Restarting the console when it says RESTART CONSOLE"));
c.push(P("To restart the console:"));
c.push(STEPS([
  "Wait until the vessel is not under way, and keep the transmitter to hand: while the console is down nothing on shore commands her or watches the water.",
  "In the console's own window, the one it was started in, press Ctrl+C (it says it is shutting down), or close the window.",
  "Start it again the way you started it (3.1). It comes up SAFE: disarmed, with nothing uploaded. The plan itself is kept.",
  "Use the chart and controls windows the console opens as it starts, and close the old ones. If it was started with `--browser none`, reload the old chart window instead.",
  "Check the top bar: the pill is gone. If it reads RELOAD PAGE, reload the page (13.9.2).",
  "To carry on, ARM, UPLOAD and START her again (11.2).",
]));
c.push(H3("13.9.2  Reloading the page when it says RELOAD PAGE"));
c.push(P("To bring the page up to the console's version:"));
c.push(STEPS([
  "Wait until the vessel is not under way.",
  "Reload the chart window with the browser's reload button.",
  "If the reloaded page reads 👁 VIEW ONLY · TAKE OVER, press it (15.1.1).",
  "Check the top bar: the pill is gone.",
]));
c.push(H2("13.10  A button stays gray or a step is refused"));
c.push(P("The four cases below give the reasons the console grays or refuses the step, in the words the screen uses, and what to do about each."));
c.push(H3("13.10.1  Go or Follow is grayed out"));
c.push(P("GO, on the Go-To tab, and FOLLOW, on the Transit tab, stay grayed out until each of these holds. Check them in turn:"));
c.push(STEPS([
  "Give it somewhere to go. GO needs a point: press DRAW and click the chart, or type both its latitude and its longitude in decimal degrees (8.1.2). FOLLOW needs at least one transit point: press DRAW, then click the chart (8.2.1). The hint under each button says what it is waiting for.",
  "Clear any E-STOP. While one is latched the autonomy pill reads E-STOP, the E-STOP button reads CLEAR and ARM is grayed out too: press CLEAR, then arm (11.3.4).",
  "Arm her: press ARM and confirm, and the autonomy pill reads ARMED (2.2.1).",
  ["If ARM is refused with LINK LOST, the vessel's link is down: see 13.1.1."],
  "Take over, if this tab is not in charge. A tab whose top bar reads 👁 VIEW ONLY · TAKE OVER commands nothing, so its GO and FOLLOW stay grayed out: press that pill (15.1.1).",
]));
c.push(P("The chart menu's GO-TO HERE row is grayed until she is armed, clear of E-STOP and this tab is in charge (8.1.1). A GO or FOLLOW that is pressed and then refused says why in the banner: see 13.2."));
c.push(H3("13.10.2  Add to plan is grayed out or refused"));
c.push(P("ADD TO PLAN, on the Survey tab, stays grayed out until a pattern is drawn and nothing in its Punch Out refuses it. If you can't press it, find out why:"));
c.push(STEPS([
  "Check a pattern is drawn: the button is grayed until its first two corners are placed (9.1), or an area is closed on BOUNDED (9.3.1).",
  "Read the amber note under the button, which begins ADD TO PLAN REFUSED, or hover the button: its tip says Refused: and the cause. Then fix that cause:",
  ["Punch Out's runs were thrown away, because the water level, the routing floor, the vessel or her hull file changed under them (the note says which): press PUNCH OUT again (9.5.3).", "Punch Out is still joining the runs, or is checking red hops against Upload's router: wait for it to finish.", "The last Punch Out stopped part-way: press PUNCH OUT again.", "Punch Out left no survey line: apply a fix the note lists (9.5.2).", "A reversal has no flyable turn, or a red hop between runs has no route Upload could fly: apply a fix the note lists, or let the clearing strike the runs for you (9.5.1, 13.6)."],
  "Press ADD TO PLAN once the note has gone. Pressed while Punch Out is rebuilding the runs, it grays until that is done.",
]));
c.push(P("While you edit a committed survey the button reads UPDATE S2, with that survey's number, and the same rules apply, with one more: for a survey that was punched it stays gray until Punch Out has punched the edit, and the note begins UPDATE S2 REFUSED. Press PUNCH OUT; if that punch got no chart, the note says what it found and the ways on (9.9.4). If the drawing on a Plan B card has changed, the card stops being a Plan B and that press adds nothing; a note says so. To plan the deferred lines, press RESET, then PLAN B on their survey's row (9.9.11)."));
c.push(P("On the Search tab, ADD TO PLAN is grayed until the datum is set and the pattern has two points or more. A pattern lying wholly inside the keep-outs is refused when you press it, with nothing to add (10.1)."));
c.push(H3("13.10.3  Plan B found no start"));
c.push(P("When Plan B finds no start, its line on the Survey card begins NO START and says why. Do what that line says:"));
c.push(STEPS([
  "NO START in the next 24 h gives all its lines the water they need: Plan B has set the start that gives the most of them theirs, and Punch Out defers the rest whole. Press ADD TO PLAN, then PLAN B on the new survey's row to plan the rest (9.9.11).",
  "NO START in the next 24 h gives ANY of its lines the water they need: Plan B has set the start with the most water, and Punch Out defers every line, so nothing can be added for them on this water. Press PLAN B on their survey's row again on a later tide.",
  "NO START SEARCHED: its flight is longer than the 24 hours the predictions cover. Type a Duration h in the SURVEY WINDOW and press PUNCH OUT: the lines that fit are kept and the rest deferred whole (9.9.7). Then ADD TO PLAN, and PLAN B on the new survey's row for the rest.",
  "NO START, because the water over the next 24 h could not be read (the reason is in brackets): its lines were punched at the water from her arrival. Type a Start in the SURVEY WINDOW and press PUNCH OUT to try another, or press RESET and try PLAN B again later.",
]));
c.push(P("If the line says the search's water is held to the manual water level, the level typed in Water m, under ROUTE RULES, is lower than the predictions, and the search uses it as Punch Out does. Clear it if it is not the level you mean, then press PLAN B on the survey's row again. If it says chart datum, a point of its lines has no tide station in reach, and the search holds the water to chart datum as Punch Out does."));
c.push(P("If PLAN B loads nothing, its note says why: the survey has no recorded drawing, its deferred lines are not in its drawing as it stands, or there were more of them than its record holds - split that survey to plan them."));
c.push(H3("13.10.4  A survey area or list import is refused"));
c.push(P("When IMPORT cannot use what you picked, nothing changes, and the banner says SURVEY AREA NOT IMPORTED (one file) or SURVEY AREAS NOT IMPORTED (several) and why. Find the reason it gives:"));
c.push(STEPS([
  "Larger than 20 MB, one file or several together: split it, or pick fewer files.",
  "A KMZ: unzip it and import the .kml inside.",
  "Not valid JSON, a CSV header that names no latitude and longitude columns, or a line that is not two numbers in decimal degrees: export the file again as GeoJSON, KML or CSV (9.3.2).",
  "A coordinate system other than longitude and latitude in degrees, or a corner that is not in degrees: export it in WGS 84 (EPSG:4326).",
  "Holds no area: a line that does not close on itself is not an area. Close it, or export the area as a polygon.",
  "An outline that crosses itself, crosses the 180th meridian, encloses nothing, or has fewer than 3 or more than 20,000 corners: redraw it, split it at 180 degrees, or cut its corners down.",
  "With several files picked, one file that cannot be read refuses them all, and the banner names it: pick again without it, or fix it (9.3.4).",
]));
c.push(P("**A file of several areas** is refused only when none of its areas can be used, and the banner then gives the first one's reason. Otherwise the areas that cannot be used are left out of the list, and the banner's NOTE names them and why. Past 200 areas or 150,000 corners the rest are not read, and the NOTE says how many."));
c.push(P("If the banner says THE SURVEY AREA LIST WAS NOT SAVED, the console did not keep the list: it stands on the page only until a reload. Import the file again to keep it."));
c.push(P("IMPORT takes survey areas only: the console has no import of waypoints from a file. Lay them on the chart instead: a transit line (8.2.1), a passage's points, which can also be typed (8.7.1), or waypoints on the Waypoints tab (9.6.1)."));

// 14 --------------------------------------------------------------------------
c.push(H1("14  Session recording and playback"));
c.push(P("Every session is recorded automatically unless you disable it (`--no-log`). The record is one event per line, append-only and written line by line, so a crash or a hard kill still leaves a complete record up to that moment. It works identically in simulation and against a real vessel."));
c.push(P("The record describes the whole mission:"));
c.push(B("**What the session is:** the console's version and its clock zone, the vessel profile and the base in force (again whenever you switch either), the plan on disk when the console started, and the recording this one follows on from."));
c.push(B("Every command and setting the console received, with its outcome, the window that sent it, when it arrived, and who gave it."));
c.push(B("What the vessel was actually given: every plan and route the console handed her, including the ones it built itself - a Return-to-Home, a hold, an escape, a re-approach."));
c.push(B("Each run with a start and an end: how it ended, how long it took, how far she went and the energy she used."));
c.push(B("The vessel's state: a full snapshot on every change and at least every 10 seconds, and each second her position, heading, speed commanded and made good, the set, pitch and roll, and her battery or fuel."));
c.push(B("The environment, whenever a value changes: wind, sea, water level, current and water density, each nearby buoy's own report, and where the stations are."));
c.push(B("Targets: every sensor's contacts round the vessel every 10 seconds - the AIS traffic in the display range (a passage's wider range while a chart window is sailing one) and the ROCs - recorded by the console itself, whether or not a chart window is open."));
c.push(B("What the guard decided against, from the supervising chart window: the keep-out model, the structures read off the chart, the AIS keep-outs it was given and its level, each when it changes."));
c.push(B("Around a safety event - an E-STOP, a failsafe, a stand-down, an avoidance, the guard overridden or re-sizing the clear water round her hold - every update, four a second, from a minute before to half a minute after the last of them (two minutes at most)."));
c.push(B("**The console's PC:** each sleep or stall, from when to when and what she was doing; its power at the start and at each change; and what the console asked Windows to keep awake, and any refusal (13.8.3)."));
c.push(P("**Who gave each order** is recorded with it, and in a few words why: you, or the console itself - its speed governor, the guard, a passage's next section, the return home at the end of a plan or on low fuel, the way round a contact, the upkeep of a hold, the launch grant, a held run handed back, a speed sent again. An order that named no one is recorded as from an unknown source."));
c.push(P("**The comms password and the AIS key are left out of the record.** A ROC's GPS address is not: the console's own snapshots carry it, and so does the command that attached the feed."));
c.push(P("The console's command line is recorded with the value after a password, key or token flag, and a user:password in an address, taken out - but keep credentials off the command line: the console can only take out what it recognizes. Where the console keeps its files is recorded from your home folder, never by your account name."));
c.push(P("**When the simulated vessel sits at home**, idle, for ten minutes, the recording goes quiet: it says so, and writes no state, environment or targets until you plan, save or command a mission. Commands are still recorded while it is quiet."));
c.push(P("**If the recording cannot be written** - the drive full or gone, the folder gone, the computer asleep with the file open on a removable drive - the recording is not over. The console opens the file again by itself: at once, then after 1, 2, 5 and 10 seconds, then every 30 seconds for as long as it takes. Meanwhile it holds everything that happens and writes it when the file is back, each record with the time it was made, so a gap of seconds or minutes loses nothing."));
c.push(P("While it lasts the console says NOT RECORDING in three places: a red pill on the top status bar (hover it for why, since when, and how many records are held and lost), a red bar on the ALERTS card - which the controls window shows too - and one line on the console's own window. When the file is back both come down, and a note says how long the gap was, how many records were written late and how many were lost. A page that was asleep through more than one gap says how many closed and what they lost together."));
c.push(P("**What it holds is bounded:** about 8 MB of records, an hour and a half of a passage. Past that the vessel's track and readings are no longer kept and the pill reads RECORDS LOST; commands, the page's own records and each run's start and end are still held, for 2 MB more, and the bar on the ALERTS card says so - and says it when those have been lost too. So when the pill stays up, find out why rather than wait: is the drive in, and can the logs folder be written? Recording starts again by itself within half a minute of the file being writable, with no restart."));
c.push(P("Keep the console's folder, or the folder given with `--state-dir`, on a fixed drive. A memory card or a USB drive can drop out when the computer sleeps or the card is touched, and that is what a gap usually is."));
c.push(P("**If the session log cannot be opened when the console starts**, it is the same gap: the console starts all the same, says NOT RECORDING YET on its own window and NOT RECORDING on the page, and keeps trying. When the file opens, the recording begins with the start of the session: nothing the console held is left out."));
c.push(P("**If the console is closed while it is not recording**, it tries the file once more. If that fails it says on its own window how many records were never written."));
c.push(P("**When a recording was cut short** - the console stopped hard, the computer's power lost, its drive gone for good - the next start of the console on the same port says so: one line on its own window, and an amber LAST RECORDING CUT SHORT pill on the top status bar, naming the file, the time of its last record and the run that was under way. Click the pill to dismiss it: the browser remembers, for that recording, in every tab. What that console did after its last record is not recorded anywhere."));
c.push(P("Stopping the console with Ctrl+C, or by closing its window, ends the recording properly and raises no such notice: the recording's last record says how the session ended. A console ended from the Task Manager, or by the computer losing power, is cut short. The line on the console's own window is said at each start until a recorded session on that port has ended properly; the pill, once clicked, stays down for that recording. A console started while its logs folder cannot be reached says it when the folder is back."));
c.push(P("A console started with `--no-log` shows a dim REC OFF pill, so an unrecorded session is not taken for a recorded one."));
c.push(H2("14.1  Reviewing a session"));
c.push(FIG("playback.jpg", "The playback page: the session and vessel cards and the event timeline on the left, the recorded track on the chart, the environment strip and the transport controls along the bottom."));
c.push(P("To review a recorded session:"));
c.push(STEPS([
  "Open the playback view from the top bar (▶ Playback).",
  "Pick the recording from the list. Each is named by its time, the vessel, where it ran, SIM or REAL, the console's port and its size.",
  "Play it with the timeline's play, pause, speed control and scrubber. The timeline lists every command and state transition — rejected ones in red.",
  "Read the cards: each reads the record at the cursor. Click a run on the RUNS card to go to its start.",
  "Turn layers on and off with the buttons beside the chart: TGT, KO and ENV.",
  "To show someone a moment, pause there and copy the address: it opens that recording at that second.",
]));
c.push(P("Where a recording ran is the bases its runs started at, in order - not the base the console started at, so a long survey somewhere else is listed under the place it was flown."));
c.push(P("Playback replays it on the same chart: the vessel drives her recorded track among the targets every sensor reported, and the plan and the routes she was given appear when they were. An amended route keeps the waypoints already flown; after a stop none is drawn until a Start flies it again. It is READ-ONLY; nothing in playback can command a vessel."));
c.push(P("The cards read the record at the cursor:"));
c.push(B("SESSION: the vessel and her hull, the base, the mode, the console's version, its clock, and the recording this one continues - the last one this console's port wrote - and whether that one ended cleanly. Its PC row is the console's PC at that moment: held awake or not, on mains or on battery, and how many times it had slept or the console had stalled so far (a dash for a recording made before the console watched its PC)."));
c.push(B("VESSEL and MISSION: what the live cards showed at that moment, with energy by what she burns (fuel or battery), speed commanded against speed made good, pitch and roll, the hold, and the guard's level."));
c.push(B("ENVIRONMENT: wind, sea, set, current, water level, density and each buoy's own report, each with its age at that moment; in the simulator, what actually pushed her - the wind as applied, and the leeway and the stream apart. A rose at the vessel and a strip along the bottom of the chart show the same over time; a reading that stopped (the environment switched off, a current no longer worked out) is a gap in the strip."));
c.push(B("RUNS: every run in the recording - how long, how far, the energy used and how it ended, and how long the guard was OFF, blind or not reported, where that was a second or more. Not reported is time no chart window in charge said what the guard read, or the console itself was not running. Two readings are not faults: blind is how the guard reads while she lies stopped, so a run that ends in a long hold shows it, and a run with no chart window open is all not reported. Click one to go to its start."));
c.push(B("TARGETS: every contact held at that moment, nearest first, with her range and closest approach. On the chart each is drawn as the live chart draws her, with a ten-minute trail. What the chart cannot show at that moment - no traffic record, an avoidance whose contact is not among those held, the AIS model blind or stale - is said under the list."));
c.push(P("The buttons beside the chart turn layers on and off: TGT the targets; KO what the guard saw - its keep-out model's extent, the structures it read off the chart, the AIS keep-outs it used and the contact it was avoiding; and ENV the rose, the stations and the strip."));
c.push(P("**Times are the console's clock and UTC**, labeled - never your own computer's zone. TO SHOW SOMEONE A MOMENT, pause there and copy the address: it opens that recording at that second."));
c.push(P("Use it for post-mission review, for showing a client what was covered, and for working out what actually happened when something surprised you."));
c.push(P("**A gap in the recording** has a row of its own on the timeline, RECORDING GAP, standing where the gap began: how long it lasted, how many records were written late, how many were lost and of which kinds, and why. Where records were lost the row also says from when to when, counted from the start of the gap; the track is drawn straight across that span. The records the console held through it follow that row, each at the time it was made."));
c.push(P("**A passage's progress** has a row every five minutes and at each new section while she sails one: the line its card showed - the section she was on, what was left of the route aboard, and the fuel."));
c.push(P("**A bad minute of load** has a row too - LOAD when the console's own 4 Hz loop ran late or past its one-second clamp, PAGE LOAD when the chart window had a task of over a second - while every other minute of load is recorded with no row."));
c.push(P("**A sleep of the console's PC** has a row of its own too, standing where the sleep began: THE PC WAS ASLEEP - or THE PC WAS PROBABLY ASLEEP, judged by the PC's wall clock, or THE CONSOLE STALLED - with how long, that the console did not run, and whether she was armed and running. A change of the PC's power has a row (ON BATTERY, ON MAINS, BATTERY LOW, BATTERY CRITICAL, BATTERY SAVER ON or OFF, POWER SOURCE UNKNOWN), and so does a keep-awake request Windows refused (KEEP-AWAKE REFUSED). A page stall or a tab asleep that the PC's sleep covers is tagged PC asleep or console stalled: the PC's doing, not the page's."));
c.push(NOTE("WHAT PLAYBACK CANNOT SHOW", "Only what was recorded. What was lost in a gap in the recording is not there: its RECORDING GAP row says how much. A real-vessel session has no wind, sea, density or buoy reports: the console has none on a real link (7.4). The guard's model is recorded only while a chart window supervised, and the charted keep-out zones themselves are not in the record. A recording made by an older console shows less: little on the Session card, nothing in Runs, and AIS only while a page was polling."));
c.push(H2("14.2  What happens to old recordings"));
c.push(P("A recording older than thirty days is COMPRESSED where it lies, and that is the only housekeeping the console does: nothing is ever deleted, and the chart cache is not capped. On this kind of file it is worth about thirty-five times — a folder of old recordings measured at 309.6 MB came to 8.9 MB."));
c.push(P("**It is still the same record.** It keeps its own name and its own date, the playback list shows it at the size of the record, and opening it in playback is exactly as it was. Outside the console any gzip tool opens it — 7-Zip, gzip -d, or Python's gzip module — so a recording you want to read yourself, or send to somebody, stays yours to read and send."));
c.push(NOTE("THE ORIGINAL GOES LAST", "The console writes the compressed copy, reads it back and compares it against the recording byte for byte, and only then removes the original. If any step fails, the recording is left exactly as it was and the console says so. The session being recorded now is never touched. Start the console with --no-log-compress to leave old recordings alone; the low-disk warnings then say that is what it does."));
c.push(H2("14.3  Finding, sending and opening a recording"));
c.push(P("Each recording is one file of plain text, one record a line (.jsonl). The playback page opens only the recordings in the logs folder of the console that serves it."));
c.push(H3("14.3.1  Finding a recording on disk"));
c.push(P("The recordings are kept in the logs folder of the console's state folder. To find one:"));
c.push(STEPS([
  "Look in the console's own window: at start it says “Recording session to” and names the file, with its folder.",
  "Otherwise open the console's own folder, the one holding asv_console.py - or the folder given with `--state-dir`, if it was started with one (3.2) - and in it the logs folder.",
  "Pick the file by its name: asv_ then the date and time the console started, as asv_YYYYMMDD-HHMMSS.jsonl. Each start of the console begins a new one, and the playback list shows the same date and time (14.1).",
  ["A name ending .jsonl.gz is a recording older than thirty days, compressed where it lies (14.2)."],
]));
c.push(P("The folder holds three other kinds of file, and only the asv_ files are recordings:"));
c.push(B("console.log is what the console's own window says, each line with its date and time and the console's port: the lines of each start under a line naming it, kept across starts. Read it when the window has closed, or to find what the console said at a moment. At a start, a console.log over 5 MB becomes console.log.1, replacing the one before."));
c.push(B("ais_service.log is the traffic service's own log: each start, with the reason it was started, then what the service said, each line with its time."));
c.push(B("A gps_sim_ file is a simulated ROC GPS's own log, one for each ROC that has one."));
c.push(NOTE("CONSOLE.LOG NAMES THIS PC'S FOLDERS", "console.log is not a recording and is never shown in playback. It holds the full paths of the console's folders and files, which can name the account the PC is used under. Do not send it with a recording unless you mean to send those too, and read it through first."));
c.push(H3("14.3.2  Sending a recording to someone"));
c.push(P("To send a recording:"));
c.push(STEPS([
  "Find it (14.3.1). The one being written holds the session up to that moment: for the whole session, stop the console first (Ctrl-C in its window), so its last records are written.",
  "Copy the file and keep its name: the playback page lists only files named asv_ … .jsonl, or .jsonl.gz.",
  "To send it smaller, compress it with gzip: the receiver's console opens a .jsonl.gz as it is. A .zip is not read; it has to be unpacked first.",
  "Check what it carries before it goes: her positions, every command and, if a ROC had one, its GPS feed's address. The comms password and the AIS key are left out (chapter 14). Send the asv_ file alone: console.log names this PC's folders (14.3.1).",
  "Send it as any file. To point to a moment, add the playback address of that moment (14.1): it opens there once the file is in the receiver's logs folder.",
]));
c.push(H3("14.3.3  Opening a recording you were sent"));
c.push(P("Playback reads only the console's own logs folder, so a recording is copied there first. To open one:"));
c.push(STEPS([
  "Copy the file, under its own name, into the logs folder of your console's state folder (14.3.1). A .jsonl.gz goes in as it is.",
  "Start your console if it is not running (3.1), and open ▶ Playback from the top bar. If playback is already open, reload it.",
  "Pick the recording from the list by its date and time.",
  "To open a moment you were sent, paste its address into the browser: it reads `/playback?file=` with the file's name, then `&t=` with the second. If your console serves on another port, change the port in the address to yours.",
]));

// 15 --------------------------------------------------------------------------
c.push(H1("15  Working across your screens"));
c.push(P("By default the console opens a CHART window and a CONTROLS window, each a window of its own. Put the chart on one screen and the controls on the other and the chart is left clean. The two stay in step automatically; the chart window remains where you draw."));
c.push(FIG("controls-window.jpg", "The controls window on a second screen: the card buttons, the Path planning card and the alerts strip, with the chart window left free for the chart.", { maxIn: 6.2 }));
c.push(P("In the controls window each panel becomes a draggable, resizable card and the layout is remembered between sessions. A value typed in a field there is committed when you press Enter or leave the field, as on the chart, never part-way through the typing. The chart's own buttons (+, −, BOAT, CHRT, NOGO) stay on the chart window's command bar."));
c.push(P("A tip you are reading holds still: the cards are brought up to date in place, so the control under the pointer is not rebuilt while you read its tip, and a readout whose tip carries a live value changes the words, not the tip. The Path planning card is always there; the first time it appears it may sit under another card - drag it where you want it and it stays there."));
c.push(NOTE("KEEP THE CHART WINDOW ON SCREEN", "The clearance guard, the speed governor and the Return-to-Home the end of a plan chains run in the CHART window. Keep the chart in a window of its own, never a tab behind another: side by side, or one window per screen, is best."));
c.push(P("A browser slows a window it cannot show, and puts a tab behind another to sleep. Covered or minimized, the chart window is slowed; while it is still answering the console, the controls window shows a small amber note in its corner."));
c.push(P("If the chart stops handling the console's telemetry - closed, asleep or stuck - the controls window says so in red across its top: bring the chart window back on screen or open it again. The red clears once a chart is reporting to the console again. To keep Edge from putting the chart to sleep at all, add `localhost` once under Settings > System and performance > Never put these sites to sleep (15.2.5)."));
c.push(H2("15.1  ONE TAB IS IN CHARGE"));
c.push(P("The console's safety ladder runs IN THE PAGE: the clearance guard that slows, deviates or holds the vessel, the speed governor, and the Return-to-Home the end of a plan chains. So a second browser tab is a SECOND set of those, commanding the same boat from its own reading of the world — and a tab the browser has put to sleep is a set that has quietly stopped, with nothing on screen to say so."));
c.push(P("So the console gives supervision to ONE tab: the first to open it, or whichever one takes it. Every other tab shows everything and commands nothing. It says so in the top bar — 👁 VIEW ONLY · TAKE OVER — and each dead control says the same when you hover it. To supervise from that tab instead, take over (15.1.1)."));
c.push(NOTE("STOP, PAUSE AND E-STOP WORK FROM EVERY TAB", "They are never gated on which tab is in charge, in either direction — the page does not withhold them and the console does not refuse them. Anything that reduces risk must work from whatever window you happen to be looking at."));
c.push(P("**The controls window is not a second tab.** It runs none of the checks above, and every button in it is carried out BY a chart window in the same browser — the one in charge — so it never takes supervision itself. If a chart window in another browser, or on another computer, has supervision, your own chart window says VIEW ONLY and the controls window's buttons do nothing until you press TAKE OVER there."));
c.push(P("**A view-only tab is still worth having open.** It draws the same chart, the same clearance ladder and the same cards, so a second screen showing the survey is exactly what it is for. You can also draw and save a PLAN from it; only commanding the boat is reserved."));
c.push(P("**A window that is only out of sight keeps supervising.** Behind another window, minimized, or on a screen you are not looking at, the browser slows the page's clocks but keeps delivering the vessel's telemetry — and the checks run on the telemetry. The console knows the tab is still working because the tab reports as it handles that telemetry."));
c.push(P("The AIS contacts the guard avoids are fetched the same way, so a chart window behind the controls window keeps them current rather than leaving the guard AIS KEEP-OUTS BLIND. The controls window fetches no AIS of its own; its AIS card is the chart window's."));
c.push(P("**If a supervising tab really stops** — put to sleep by the browser, frozen, or crashed — the console says so on its own window after ten seconds and writes it to the session record. Another tab that is itself running steadily takes supervision on its next report. A tab that has only just woken up cannot take it on that first report: it may be about to go back to sleep."));
c.push(P("None of this stops the boat while ANOTHER tab is still reporting: a browser hiccup halting a survey mid-line is its own hazard, and nothing the vessel does depends on the page. When a tab that was put to sleep comes back it tells you how long it was gone, because that is the gap you cannot see afterwards."));
c.push(P("While the supervising tab is planning a route it keeps supervision, and the other tabs' pill reads VIEW ONLY · the other tab is planning."));
c.push(H3("15.1.1  Taking over supervision"));
c.push(P("To supervise from a view-only tab:"));
c.push(STEPS([
  "Click the 👁 VIEW ONLY · TAKE OVER pill on that tab's top bar.",
  "The console hands supervision over at once, and the tab that had it stands down. The vessel is not touched by the handover.",
  "If Add to plan says the Punch Out on the card was thrown away, press Punch Out again.",
]));
c.push(P("Taking over also reads the console's vessel and the plan again, as the other tab left them. If its Min depth moves the depth this tab was routing at (the deeper of Min depth and the hull's own), the clearance guard's chart is rebuilt there straight away. A Punch Out still on the card was cut on the old chart: it is thrown away, and Add to plan says so until you press Punch Out again."));
c.push(H2("15.2  The stand-down: if NO tab is supervising"));
c.push(P("No tab at all is a different thing, and the console answers it."));
c.push(P("It is a real hazard. On an overnight Honolulu Harbor run the browser's renderer was killed by the machine running out of memory an hour and fifty-six minutes in, the tab it reloaded was killed the same way two and a half minutes later, and no page ever took supervision again."));
c.push(P("An armed boat then flew her survey for seven hours and twenty-one minutes with no clearance guard, no speed governor and no AIS answer running anywhere. She covered 8.1 nautical miles of the harbor at just over a knot, and passed repeatedly through water the guard had refused half an hour earlier."));
c.push(P("What the console does with the boat ARMED and RUNNING and no tab reporting at all:"));
c.push(TBL(["After", "What the console does"], [
  ["10 s", "Says the lapse on its own window and writes it to the session record — and says whether another tab is still reporting or none is."],
  ["every 60 s", "Says it AGAIN, with the elapsed time, for as long as it lasts. One line could not tell a browser hiccup from a seven-hour blackout."],
  ["45 s", "PAUSES her. The way comes off, the plan and her place in it are held, and nothing is commanded to move. The chart raises a standing SUPERVISION LOST alert naming the time - and the cause, when it was the console's PC asleep or the console stalled (13.8.3) - and the session record carries `supervisor_stand_down`."],
  ["120 s", "Opens one fresh chart window. Its first reports take over supervision, so the guard runs again with nobody there. One window, not a stream of them."],
], [1100, 8260]));
c.push(H3("15.2.1  Recovering from a stand-down"));
c.push(P("She does not resume by herself, and a page coming back does not resume her either. To recover:"));
c.push(STEPS([
  "Look at the water.",
  "Press Continue. That is the one Start that releases the stand-down.",
]));
c.push(P("A hold is deliberately not offered. Station-keeping means commanding her back onto a point, and with no page there is no certified clear water around it, so a hold would drive her a direct bearing through whatever lies between with no clearance ladder watching. A pause is the only one of the answers that commands less motion rather than different motion. She will drift on the set while she is paused, which is the honest cost of that choice."));
c.push(P("The timer and the action are per vessel — `supervisor_lost_s` and `supervisor_lost_action` in the hull file. Setting the action to `none` gives an alarm only: nothing is stopped."));
c.push(P("On a real vessel link the console can only SAY it: the link refuses a pause, as it refuses every command until the wire protocol is implemented. It then keeps saying it, every sixty seconds, and does not pretend she was stopped."));
c.push(H3("15.2.2  Route planning in the background"));
c.push(P("**The route is planned in the background.** Searching for a Go-To's route over a wide chart takes many seconds. The search runs in a background worker, so the chart, the guard and the controls carry on while it plans, and the banner says what it is doing."));
c.push(NOTE("A STOP WHILE IT PLANS CANCELS THE COMMAND", "If you press STOP, PAUSE, HOLD or E-STOP while a Go-To, RTH, transit, Upload, Continue or Resume from here is still being planned, the command is withdrawn when the planning ends: the banner says so, and nothing is sent. Command it again when you are ready."));
c.push(P("**A tab that is planning a route keeps supervision.** Should the background worker ever be unavailable, the page plans on its own, and a page that is busy planning cannot report in. So the supervising tab tells the console just before such a search, and the console waits for it, for up to a minute, instead of handing supervision to another chart tab and then refusing the command the plan was for."));
c.push(P("While it plans, a view-only tab's pill reads 👁 VIEW ONLY · the other tab is planning, and the console's own window says the tab is planning, not that it stopped. TAKE OVER still moves supervision at once."));
c.push(H3("15.2.3  A second chart tab"));
c.push(NOTE("KEEP ONE CHART TAB OPEN", "When another chart tab is open on the same console, the supervising tab's top bar says so: ⚠ 2 CHART TABS. A second chart tab earns its place on a second screen; otherwise close it. It is the tab that takes supervision if yours stops reporting, and a command from yours is then refused until you press TAKE OVER."));
c.push(H3("15.2.4  If the page freezes"));
c.push(P("**If the page itself freezes** — the window stops redrawing and clicks do nothing for a second or two — the console notices and writes it down: how long it was gone, which mode you were in, which survey corners were placed, and how much was on the chart. A freeze longer than five seconds also says so on screen once it is running again."));
c.push(P("**Nothing is commanded while the page is stopped**, and the vessel keeps its own safety systems throughout. If you see that banner, or the page feels like it hung, say when it happened: the session record has the detail, which a memory of it never did."));
c.push(P("A redraw of the chart means projecting every charted feature in view, which in Portsmouth Harbor is around 5,700 features and 480,000 points. So the charted layer is drawn once and reused until something it depends on actually changes — the view, the chart data, the water level, your depth floor or the vessel — and a drag asks for at most one redraw per screen frame. If you still see a freeze, the recording captures it and it is worth reporting."));
c.push(H3("15.2.5  Keeping Edge from putting the console to sleep"));
c.push(NOTE("KEEP THE CONSOLE OUT OF EDGE'S SLEEPING TABS", "Edge and Chrome put background tabs to sleep to save memory, and a sleeping supervising tab is the case in 15.1: a set of checks that has quietly stopped."));
c.push(P("In Edge:"));
c.push(STEPS([
  "Open Settings > System and performance (edge://settings/system/managePerformance).",
  "Under \"Never put these sites to sleep\", add the address the console's windows are at: `localhost`, as the console opens them. The controls window's red banner names it. If you open a window at another address - `127.0.0.1` typed by hand, or the address given with `--host` (3.2) - add that too: Edge treats each address as a different site.",
]));
c.push(P("Once covers every console window on any port. Edge has no switch for a single tab, and the console cannot set this for you — what it can do is refuse to pretend a sleeping tab was watching."));
c.push(H4("Keeping Chrome from putting the console to sleep"));
c.push(P("Chrome puts background tabs to sleep too, and this manual does not give its setting: nothing in the console names it. The console opens in Edge unless it is started with `--browser chrome` (3.2). To keep the console awake in Chrome:"));
c.push(STEPS([
  "Keep the chart in a window of its own, never a tab behind another, as the console opens it (chapter 15).",
  "Keep the chart window on screen. Covered or minimized, it is slowed, and while it still answers, the controls window shows a small amber note in its corner.",
  "If the controls window says in red THE CHART WINDOW HAS STOPPED ANSWERING, bring the chart window back on screen or open it again, and reload it if the red stays.",
]));
c.push(H2("15.3  The tide and weather windows"));
c.push(P("The TIDE PILL (⏏ Tide, on the top bar) opens the NOAA Tides and Currents page for the water-level station nearest the vessel — the official record, live, alongside the console rather than inside it. The console does not open it at start-up: a browser blocks a window nobody clicked for, so it costs one click, once. If the browser blocks the window anyway, the console says so and gives you the address."));
c.push(P("**You do not choose the station:** it is whichever one the vessel's own GPS position selects. When that changes — a new port, or a long transit into another gauge's range — the SAME tab re-points itself to the new station rather than leaving the old one open beside it. The pill appears once the vessel has a fix, because until it reports a position there is no nearest station, and it hides while the window is open."));
c.push(P("The WEATHER PILL (⏏ Weather) does the same for the weather: the NOAA NDBC page for the buoy nearest the vessel, whose wind and wave observations are what push the simulated vessel off track. Same rules again — the buoy is chosen by the vessel's position, not configured, it costs one click, and the tab follows the boat. On a real link the console reads no weather buoy (7.4), so the Weather pill is not offered."));
c.push(P("The CURRENT PILL opens the page for the water current the console is using. That current is a blend: NOAA's tidal-current PREDICTIONS at the stations near the vessel, and a gridded forecast model (an OFS) away from them."));
c.push(P("The page is whichever source carries more of the reading - the nearest-weighted station's NOAA predictions page, at the depth the console read, or the OFS model's own page - and hovering the pill says which, and its share. Where a PacIOOS model carries it, PacIOOS's own dataset page opens. With no current data at the boat the pill still shows, but GHOSTED: it opens the page of the model the port names, which the console cannot read right now, or nothing when the port names none."));
c.push(P("Closing a tide, weather or current window costs nothing: they are external pages, not part of the console, the depth correction and the forcing they illustrate carry on regardless, and the pill comes back to reopen it. `--no-tide-window` and `--no-weather-window` withdraw the tide and weather pills."));
c.push(NOTE("EACH PAGE SHOWS ONE STATION; THE READING MAY USE THREE", "Each window shows the PRIMARY station, the nearest one actually reporting. The reading behind it may be a blend of up to three, and the page is then one voice of three."));
c.push(P("Both the depth correction and the wind and sea forcing are inverse-distance blends of up to three stations within range, weighted by the SQUARE of distance — so a station four times further away counts a sixteenth as much. Where the primary is close and the others far, the blend is effectively that one station; where they are comparable it is genuinely mixed."));
c.push(P("The console prints the full blend, with each station's share, in its own terminal whenever the station changes, and the chart-source card lists the water contributors in its Correction tooltip, marking a blended reading `idw`."));
c.push(NOTE("THE NEAREST BUOY MAY NOT BE THE ONE YOU EXPECT", "At the Lewes base the nearest weather buoy is LWSD1 at Lewes itself, 3.7 km away, taking 95.5% of the weight — not Brandywine Shoal (BRND1) 22.3 km off, which contributes 2.6%. Check which station the console actually opened before reading a value off a page you chose by name."));
c.push(H3("15.3.1  Resizing and moving the cards"));
c.push(P("Every card on the chart window can be RESIZED by dragging its bottom-right corner, and each remembers the size you gave it. Widen the vessel-status card to read the keep-out breakdown, or pull the traffic table taller when the sea is busy."));
c.push(P("They can also be MOVED, by dragging the header strip along the top of the card — the vessel-status card, the survey settings, the survey-lines table, the AIS traffic table, the chart-source card and the ROC list. Each remembers where you put it, so a layout you arrange once comes back next session. A card's close `×` is not a drag grip: clicking it closes the card rather than starting a move."));
c.push(P("**A card cannot grow past the screen**, in either direction. A card sized by its own contents — the traffic table with a busy sea, or the lines table with a long plan — stops at a height that still fits the display and scrolls inside itself from there, with its header staying put at the top so you always know what you are reading."));
c.push(P("The size you drag is capped the same way. This is a display limit only: the size you asked for is remembered, so the same profile on a larger screen gives you the larger card back."));
c.push(P("**The command bar keeps its place.** A card dragged down onto the command bar at the foot of the chart stops just above it, and the survey-lines table, the AIS traffic table, the chart-source card and the Ask the manuals card end above it however many rows the bar takes on a narrow window. On a short window the NOGO key steps out from under the Path planning card, to its right, and goes back when the card is folded, hidden, moved away or short enough to clear it; a key you have moved yourself stays where you put it. The chart's credit sits beside the bar on two short lines."));
c.push(P("Lists that update on their own — the AIS traffic table above all — are updated IN PLACE rather than redrawn. Scrolling down the list to read a distant contact does not throw you back to the top when the next update lands, and text you are part way through selecting, an MMSI you mean to copy, survives it. Only the values that actually changed are rewritten."));
c.push(P("The VESSEL-STATUS CARD stays on the chart window and is not duplicated into the controls window — one card, one place to look. The top status bar keeps its own quick read of position, speed, heading, energy and time, so the chart window alone tells you everything about the vessel."));
c.push(H3("15.3.2  Moving the cards between the windows"));
c.push(P("If the controls window is closed, everything returns to the chart window at once, and a pill appears to reopen it — the console is never left without its controls. Only CLOSING it does that: a controls window that is covered, minimized or put to sleep by the browser keeps the cards. A controls window opened after the last one closed takes the cards again."));
c.push(P("To move the cards yourself while both windows are open:"));
c.push(STEPS([
  "Click ⇄ Cards here on the chart's top bar, or ⇄ Cards to chart at the top right of the controls window. The cards move to the chart, and the controls window shows only a note and a ⇄ Bring the controls here button.",
  "To send them back, click ⇄ Cards to Controls on the chart's top bar (it reads that while they are on the chart), or ⇄ Bring the controls here in the controls window.",
]));
c.push(P("**If more than one chart window is open** (the console opens new windows each time it starts, and windows left open from before reconnect), the controls window belongs to the SUPERVISING one. The others show VIEW ONLY and keep their own toolbar, and TAKE OVER moves the controls window with you. A second controls window steps aside by itself - it closes, or says ANOTHER CONTROLS WINDOW IS ALREADY OPEN; close it."));
c.push(P("`--single-window` skips the second window entirely."));
c.push(H2("15.4  Asking the manuals"));
c.push(P("**The Ask card** answers a question about the console from these manuals and from nothing else. It is a card of its own in the CONTROLS window."));
c.push(FIG("ask-card.png", "The Ask the manuals card answering a \"How do I\" question with a procedure, quoted word for word from this manual.", { maxIn: 6.0 }));
c.push(P("To ask the manuals a question:"));
c.push(STEPS([
  "Open the card: ASK at the lower left of the controls window opens and closes it, and ASK on the chart's command bar does the same from the chart.",
  "Type the question and press Enter, or ASK. Shift+Enter starts a new line.",
  "Read the sections it quotes, each under its document and heading. OPEN beside one opens that document as a PDF in a new tab.",
  "Where a model is set up, read the summary when it appears - and the sections under it before you act.",
]));
c.push(P("The card answers by QUOTING the sections that match the question best, with the next best folded beneath. Without a model it writes no words of its own: nothing is generated, and nothing comes from anywhere but the four documents in the console's docs folder. Where a MODEL has been set up for the card (below), it can also SUMMARIZE what it found - from those sections and nothing else, and checked against them before you see it."));
c.push(TBL(["The answer says", "What it means"], [
  ["QUOTED", "The best-matching section, word for word, with the next best folded beneath it. Click a folded one to read it."],
  ["PROCEDURE · WORD FOR WORD", "A how-do-I question over a list of steps: the steps are quoted whole, in order, never cut in half."],
  ["NOT IN THE MANUALS", "No section clearly covers the question. The nearest sections are still listed, folded, in case one of them is what you meant; nothing else is offered."],
  ["SUMMARY · CHECKED AGAINST THE MANUALS", "With a model only: a short answer the model wrote from the sections listed under it. Every sentence was found in one of them - its numbers, its names and most of its words - before it was shown. Each [n] is a link to its section."],
], [2600, 6760]));
c.push(NOTE("READ THE SECTION BEFORE YOU ACT ON IT", "The card finds sections by their words, not by their meaning. A question put in words the manuals do not use can miss the section that answers it, or find one that only sounds right. Read the section it quotes, and open the manual with OPEN when the section around it matters. The manual is the authority, not the card."));
c.push(P("**The question box is the card's own.** Nothing typed in it reaches the chart or the console: no key pressed there is a shortcut, and nothing asked is a command. It works the same from a VIEW ONLY tab, and questions are not written to the session record, which records what was commanded."));
c.push(P("The conversation, the last 20 questions, is kept by the browser, so it survives ⇄ Cards to chart and a reload of the page; CLEAR empties it. The card moves with the other cards: ⇄ Cards to chart takes it to the chart window, where it drags and resizes like them, and the conversation comes with it."));
c.push(P("**With a model, the sections come first.** A model is slow on a small PC - a minute or more for an answer - so the card lists the sections it found at once, folded, and says 'The model is writing a summary (N words, S s)' while it works. Its words appear only when it has finished and every sentence has been checked against those sections."));
c.push(P("When a check fails, or the model does not answer, the card QUOTES the sections instead and says why in a line above them, for example 'The model's summary failed a check against the manuals (a number in it is in no excerpt that sentence cites)'. A note under a summary that citations were added by the checks means the model left a sentence without its [n], and the checks found that sentence in the section the [n] now points to."));
c.push(P("The model sees only the sections and your question. A follow-up such as 'and in manual mode?' is first made into a whole question, which the card shows as 'Asked as: ...'. The card's top line names the model, or says 'quoting only' when there is none or it is not answering. Whether there is a model is set on each PC (Technical manual 6.2)."));
c.push(NOTE("A SUMMARY IS STILL A SUMMARY", "The checks prove each sentence is in a section; they cannot prove the sentence answers your question, or that nothing important was left out. Read the sections under it before you act, as you would a quoted answer."));
c.push(P("**If the card says Ask the manuals is not available**, the console could not load docs/ask_manuals.py, and its terminal said why when it started: `Ask the manuals: NOT AVAILABLE - ...`. Everything else in the console works without it."));
c.push(H2("15.5  Asking from a second PC: the helper"));
c.push(P("**The helper** is the same question box on another PC, in a browser window of its own, with a local model beside it to write the summaries (MANUAL_ASSISTANT_PLAN.md section 18). This PC is too small to run a model that is good enough, so a second PC on the same network runs the model (Ollama) and the helper, and reads the manuals from a folder this PC shares, read-only. HELPER_SETUP.txt, in the package tools/make_helper_package.py builds, gives the steps on each PC."));
c.push(P("To ask from the second PC:"));
c.push(STEPS([
  "Open the helper's page in its browser window on that PC.",
  "Press the button at the top for the folder of manuals you want - or ITS MANUALS beside an application under APPLICATIONS.",
  "Ask as on the Ask card (15.4): type the question and press Enter, then read the sections it quotes.",
  "Check the Model line: when the model is not answering, every answer is quoted.",
]));
c.push(TBL(["On the helper's page", "What it is"], [
  ["The buttons at the top", "One for each folder of manuals. Each has its own question box and its own conversation, and the box works as the Ask card does (15.4)."],
  ["Model", "The model that writes the summaries, or that it is not answering - then every answer is quoted."],
  ["APPLICATIONS", "Each application the manuals are for: a green dot when something answers at its address, OPEN to open it in a new tab, ITS MANUALS to switch to its folder. The helper only looks; it sends an application nothing."],
  ["SETTINGS", "The folders, the applications and the model, each with a CHECK button. They can be changed only at the PC the helper runs on."],
], [2600, 6760]));
c.push(P("**The console reads as not answering** unless it is started to be seen from another PC. It listens only on its own PC by default, because anything that reaches it can command the boat. Start it with a read-only port (15.6) and give the helper that address: the helper finds the console there, and nothing on that port can command her."));
c.push(P("**If the manuals' PC is off**, the helper answers from the index it made of them last time, says so above the question box, and looks for the folder again every minute. A rebuilt manual is read again the next time the folder is reached."));
c.push(NOTE("THE SAME RULE AS THE CARD", "A summary is checked against the sections under it, not against what you meant to ask. Read the sections before you act on an answer."));

c.push(H2("15.6  The read-only port and the login"));
c.push(P("The console listens only on its own PC unless you start it otherwise, because anything that reaches it can command the boat. Two start-up options let other PCs in: a READ-ONLY PORT for anyone who should watch, and a LOGIN for anyone who may command."));
c.push(H3("15.6.1  Letting other PCs watch: the read-only port"));
c.push(P("Start the console with `--view` and a port of its own, for example `--view 0.0.0.0:8792`. Any PC that can reach this one then opens `http://<this PC's address>:8792/` and sees the chart, the cards and the boat as the console sees them. A bare port, `--view 8792`, is for this PC alone."));
c.push(P("The page on the read-only port commands nothing. Its command bar is grayed out to the last button, Stop, Pause and E-STOP included, and the top bar reads READ-ONLY PORT where TAKE OVER would be. The console refuses every command sent to that port, whatever sends it, and the page there cannot save a plan, change a setting, read the chart along a route or ask the manuals."));
c.push(P("It asks no password. Anyone who reaches the port sees the boat, the plan and the session records, so open it to a network only where everyone on it may watch. The comms card there shows the link's state but not its host or user name."));
c.push(P("**Only the console's own PC is kept awake** (13.8.3). A PC watching on the read-only port is not: it sleeps on its own settings, and the page there does not hold its screen on. Where the console's own page says this PC, a page opened from another PC says the console's PC."));
c.push(H3("15.6.2  Commanding from another PC: the login"));
c.push(STEPS([
  "On the console's PC, set a password: `python asv_console.py --set-password`. Type it twice; it is not shown, and it needs at least 8 characters.",
  "Start the console with `--host` set to an address other PCs reach, for example `--host 0.0.0.0`. The console then asks for the password on its port, and it does not start that way until a password is set.",
  "On the other PC, open `http://<the console PC's address>:<port>/`. The login page asks for the password, then opens the chart.",
]));
c.push(P("To ask for the password on this PC as well, add `--login`. The console's own address, `127.0.0.1`, asks for none otherwise. A console that is running keeps the password it started with: after `--set-password`, restart it."));
c.push(P("A login lasts while its page is in use. It ends after 12 hours unused, when the console restarts, or when the browser closes (a browser set to reopen its last windows may keep it), and every page open with it then goes back to the login page. To end every login at once, restart the console. After 5 wrong passwords in a row, that PC waits a minute before it may try again, and twice as long after each further 5."));
c.push(NOTE("A STOP NEEDS THE LOGIN TOO", "Without a login, a page cannot send even Stop or E-STOP. The RC transmitter is master, and it stops the boat whatever the console's page can do."));
c.push(NOTE("THE LOGIN IS NOT ENCRYPTION", "The console speaks plain HTTP, so the password and the login cross the network unprotected. The login keeps out whoever comes across the address, not whoever can read the network's traffic: on a network that is not wholly yours, reach the console through a VPN or an encrypted tunnel."));

// 16 --------------------------------------------------------------------------
c.push(H1("16  Checklists and quick reference"));
c.push(H2("16.1  Pre-mission"));
c.push(P("The steps before a mission, in order:"));
c.push(STEPS([
  "Correct vessel profile selected, and it matches the vessel in the water.",
  "Chart cached for the operating area (13.4.1); Nogo row reports a built model, not amber.",
  "Survey confidence checked for the working area — poor classes flagged.",
  "Water level checked on the WATER LVL row (7.2.1); manual override set (7.3.1) if the row ends `⚠ (datum)` and you know the local level, or the tide is below datum.",
  "HOME set at the launch point, or a Remote Operations Center confirmed and selected.",
  "Buffer, arrival and approach radii appropriate for the water.",
  "End of plan set deliberately.",
  "Plan punched out and reviewed — no untrackable turns, coverage where you expect it.",
  "Energy sufficient for the run PLUS the return.",
  "Transmitter operator present, autonomy switch understood.",
  "No NOT RECORDING pill and no REC OFF pill on the top status bar: the session is being recorded (14).",
  "The console's PC on mains power, not its battery: keeping it awake does not stop Windows hibernating it at critical battery (13.8.3).",
  "What the lid and the power button do on the console's PC read and accepted. The console's window says it at the start - `Keep-awake: this PC is held awake while she is armed or a run is in progress`, then what closing the lid and pressing the power button still do - and the HISTORY list says it again each time she is armed. The console changes neither: it is yours to change, in 16.1.2.",
  "The console's window does not say `Keep-awake: OFF`: started with `--no-keep-awake`, it keeps nothing awake (3.2).",
]));
c.push(P("**What keep-awake does not do.** It holds off only the PC's idle timer, the sleep that comes when nobody is using it. Closing the lid, pressing the power button, choosing Sleep from the Start menu and Windows hibernating the PC at critical battery all still stop it, and the console with it, armed or not."));
c.push(H3("16.1.1  Checking once that a sleep of the PC is caught"));
c.push(P("No test can put a PC to sleep, so check it yourself, in the simulator, once on each PC the console runs on and again after its power settings change:"));
c.push(STEPS([
  "Start the console in the simulator without `--no-keep-awake`. Its window says `Keep-awake: this PC is held awake while she is armed or a run is in progress`, and what the lid and the power button still do.",
  "Press ARM. The HISTORY list says what keeping the PC awake cannot stop on this PC.",
  "Upload a short survey and Start it.",
  "Note the time, and put the PC to sleep from the Start menu: Power, then Sleep. Leave it asleep for about a minute, then wake it. A sleep longer than 45 seconds, the vessel's supervision limit (15.2), shows everything below; a sleep of 30 seconds shows all of it but the stand-down.",
  "Within a few seconds, read the console's window: one line `[host] this PC was asleep 1 min 0 s (hh:mm:ss to hh:mm:ss): the console did not run`, with the times of your sleep. After a sleep longer than 45 seconds a `[supervisor] ⚠⚠ STOOD HER DOWN` line usually follows, saying THIS PC WAS ASLEEP for the same time.",
  "Read the page: one banner stands, naming the sleep. If she was stood down it is `⚠⚠ SUPERVISION LOST — this console took the way off at hh:mm:ss because this PC was asleep for ...`; otherwise `⚠ THIS PC WAS ASLEEP for ...`. After a stand-down the HISTORY list holds the wake's own words as well. It may also hold TELEMETRY STALE, THE PAGE STOPPED RESPONDING or THIS TAB WAS ASLEEP from the same moment: none of those stands.",
  "If she was stood down, look at the water and press Continue (15.2.1). Then Stop her, and disarm.",
  "Stop the console with Ctrl-C, and open the session in playback (14.1). At the time you slept the PC there is one THE PC WAS ASLEEP row, its length within a second or so of the time asleep, saying she was armed and running. The Session card's PC row counts 1 sleep or stall after it.",
]));
c.push(P("**The check has failed** if no line or row says the sleep, if two rows say one sleep, or if anything says KEEP-AWAKE REFUSED or NOT KEPT AWAKE: stop there, and report it with the session record. A RECORDING GAP row beside the sleep that lost nothing is not a failure: the drive the session log is on may have refused a write at the wake (14)."));
c.push(P("**To see the request from Windows' side**, run `powercfg /requests` in a command prompt opened as administrator. Armed, the console's Python is listed under SYSTEM, as python.exe or with its version in the name (python3.11.exe); with a run in progress, under DISPLAY as well; disarmed, nowhere."));
c.push(P("**On a laptop**, unplug its charger for ten seconds while she is armed: the amber ON BATTERY bar stands on the ALERTS card and the console's window says the PC is on BATTERY. Plugged back in, the bar goes and the window says it is on mains power again."));
c.push(H3("16.1.2  Changing what the lid and the power button do"));
c.push(P("What the lid and the power button do is a setting of the PC's, not of the console's: the console reads it and says it, and leaves it as you set it. To change it on Windows:"));
c.push(STEPS([
  "Open the Control Panel, then Power Options.",
  "Choose what closing the lid does - or, on a PC with no lid, Choose what the power buttons do.",
  "Set When I close the lid, and When I press the power button, to Do nothing - for On battery and for Plugged in - and save the changes.",
  "Arm again a minute later, or restart the console: the HISTORY list, or the console's window, reads the setting back.",
]));
c.push(P("On a PC with no lid the console may still name the lid: Windows keeps a lid setting whether or not there is a lid, and the console reads what Windows holds. There it can be left as it is. A setting your organization manages may not be yours to change: then keep the lid open, and keep away from the power button, while she is armed."));
c.push(H2("16.2  Running"));
c.push(P("The steps for running a mission, in order:"));
c.push(STEPS([
  "Arm, and confirm the transmitter's autonomy switch is forward.",
  "Upload. Read the banner — it says what was routed and what was degraded.",
  "Start. Confirm the RUN block shows the run progressing and End mode reads what you intended.",
  "Watch the water; scan the card.",
]));
c.push(H2("16.3  After"));
c.push(P("The steps after a mission, in order:"));
c.push(STEPS([
  "Confirm the vessel is where you expect it and station-keeping or stopped.",
  "Disarm.",
  "Review the LINES actuals against plan.",
  "Keep the session record if the job needs evidence of coverage.",
]));
c.push(H2("16.4  Controls at a glance"));
c.push(TBL(["Button", "Does"], [
  ["`+` / `−` / `BOAT`", "Zoom; keep the chart centered on the vessel (on the command bar, left of ARM)"],
  ["Path planning card", "Survey, Search, Transit, Go-To and Waypoints tabs; DRAW arms the chart for the tab, ESC stops; Route rules under every tab (chapter 8)"],
  ["`CHRT` / `NOGO`", "Show or hide chart features, keep-out zones - on the command bar, left of ARM (the survey area's Show is on the Survey tab)"],
  ["`AIS`", "Traffic overlay and table"],
  ["`ROC`", "Operations centers and HOME"],
  ["`LINES`", "Per-line planned versus actual table"],
  ["`SRC`", "Chart source and survey confidence"],
  ["`CLR`", "Clear the displayed track"],
  ["`?`", "The Quick Start on one page (PDF)"],
  ["right-click", "Chart menu at that point — measure, Go-To here, Set Home, Spawn here, copy position (4.1).\n\nWhile the run is paused, RESUME FROM HERE; over an AIS contact, ROUTE ROUND <name> (11.3).\n\nIn the simulator, PLACE A TEST CONTACT HERE and CLEAR TEST CONTACTS (6.5)"],
  ["`Esc`", "Close the chart menu; then the half-drawn measurement; then all measurements; then the ruler; then the Path planning card's drawing"],
], [2100, 7260]));

c.push(H2("16.5  Banners at a glance"));
// ⚠ THE BANNERS BY HOW THEY BEGIN (2026-12-11, the manuals' readability review: "a table of the banners"). The page
// raises some two hundred banners; they fall into the families below by their first words, and each row points at the
// section that says the rest. tests/manual_form.js reads this table against the page: every opening written in a row
// must be one the page can raise, so a banner renamed in the page cannot leave the table describing one that is gone.
c.push(P("Every banner begins with the words that say what kind of news it is. Read the first words, then the rest: the rest says what the console did and why. A banner replaced by another is kept in the HISTORY list (4.4.1)."));
c.push(TBL(["The banner begins", "It means", "What to do", "More"], [
  ["⚠⚠ SUPERVISION LOST, ⚠⚠ IN EXTREMIS, ⚠⚠ IN EXTREMIS and BOXED IN, ⚠⚠ LAUNCH GRANT ENDED, ⚠⚠ DEPARTURE STOPPED",
   "An alarm. No tab is supervising and the console took the way off her - when the console's PC slept or the console stalled, the banner says so; or the guard is taking the helm to get her clear (BOXED IN: no heading gets her clear); or a departure from a berth was stopped, or its grant ended.",
   "Look at the vessel now and be ready to take the transmitter. Stop, Hold or the transmitter overrides the guard's escape; the banner names the button that hands the helm back.",
   "2.1, 11.1.7, 11.4.1, 13.8.3, 15.2"],
  ["⚠ UPLOAD BLOCKED, ⚠ NOT RE-FLOWN, ⚠ LOW FUEL, ⚠ AIS NOT POPULATING, ⚠ PLAN NOT SAVED",
   "A warning - these, and every other banner that begins ⚠. Something was refused, failed or could not be done as asked; the banner says what, and what she is doing instead.",
   "Read it to the end before the next command.",
   "4.4, 13.2"],
  ["⚠ DISK SPACE LOW", "A drive the console writes to has less than 2 GB free. A ⚠ DISK LOW pill stays on the status bar while it lasts.",
   "Free space on that drive: moving old recordings elsewhere is the usual first step.", "4.4.2"],
  ["⚠ NOT RECORDING", "The session log cannot be written: its drive or folder has gone, or the computer slept with the file open. It stands as a red bar on the ALERTS card and a red pill on the status bar while it lasts. The console holds what happens and keeps trying the file.",
   "Check that the drive is in and that the logs folder can be written. Recording starts again by itself.", "14"],
  ["GUARD OFF", "A run is in progress and the clearance guard is not watching her: no keep-out model in force, no position fix, or the guard has not yet looked at her. Shore, depth and other vessels are not being watched. It stands as a red bar on the ALERTS card while it lasts.",
   "Keep the lookout yourself, ready on the transmitter. Put right what it names - with no keep-out model, press NOGO to read the chart again - or stop the run.", "6.5.4, 11.1.7"],
  ["⚠ THIS PC WAS ASLEEP, ⚠ THIS PC WAS PROBABLY ASLEEP, ⚠ THE CONSOLE STALLED",
   "The console's PC slept, or the console did not run, for the time it gives: nothing on the console ran meanwhile - no guard, no governor, no supervision. A page opened from another PC says THE CONSOLE'S PC.",
   "Read the chart and the Mission Status card before relying on the console again. Before the next run, find out what put the PC to sleep.", "13.8.3, 16.1"],
  ["NOT KEPT AWAKE", "She is armed, and Windows refused the console's request to keep its PC awake, or the console's watch of the PC has stopped: the PC may sleep on its idle timer. It stands as a red bar on the ALERTS card while it lasts.",
   "Keep the PC in use, or set its sleep to Never, until she is disarmed; then restart the console.", "13.8.3"],
  ["ON BATTERY", "She is armed, and the console's PC is not on mains power: keeping it awake does not stop Windows hibernating it at critical battery. It stands as an amber bar on the ALERTS card while it lasts.",
   "Put the PC on mains power.", "13.8.3, 16.1"],
  ["✓ DEPARTURE PROVED", "She is clear of the berth she was launched from, and the guard has its full authority back.", "Nothing.", "11.1.7"],
  ["👁 VIEW ONLY", "Another browser tab is supervising this console. This tab draws everything and commands nothing.",
   "Command from the supervising tab, or take over supervision in this one.", "15.1, 15.1.1"],
  ["👁 READ-ONLY PORT", "This page is on the console's read-only port. It shows the boat and commands nothing, not Stop, not E-STOP.",
   "Command from the console's own port, on its PC.", "15.6"],
  ["Go-To refused:, Transit refused:, RTH refused:, Upload refused - NOTHING WAS SENT:, Passage NOT planned:, Passage NOT sailed:, Not added to the plan",
   "The command was not sent. The vessel is still on the plan she had, and the banner says why.",
   "Put right what it names, then send the command again.", "2.4, 13.2, 13.10"],
  ["RTH WAITING:, End of plan RTH WAITING:, RTH withdrawn:, Low-fuel RTH WITHDRAWN",
   "A way home is waiting, or was withdrawn with nothing sent; the banner says why, and whether it is asked again.",
   "Read why. Press RTH to ask for it yourself once the cause has cleared.", "8.4, 11.5.2"],
  ["Routing…, Planning the way home as a PASSAGE…, Setting Home at the chosen point…, Reading the chart…",
   "Work under way. The banner that says how it ended replaces this one.",
   "Wait for that banner: a long route or a passage can take many seconds, and the page and the telemetry keep running meanwhile.",
   "9.5.8, 15.2.2"],
  ["Plan UPLOADED, UPLOADED FROM, Go-To:, Transit:, RTH:",
   "The command reached the vessel. The rest of the banner is the route it planned: its waypoints, the detours, the lanes kept and any margin not kept.",
   "Read the rest of it. Look on the chart at anything it calls PARTIAL, NOT kept or margin not kept before she gets there.",
   "4.4, 6.4.12, 8.1"],
  ["Plan UPLOADED UNROUTED, ⚠ UNROUTED UPLOAD", "The plan went as you drew it, without the routing round obstacles that Upload lays.",
   "Check every leg on the chart yourself.", "11.2.1"],
  ["Keeping right:", "Where the route keeps to the starboard side of a channel, and how many marks it leaves on each hand. PARTIAL: some of the route is not laned.",
   "Look at any mark NOT left on the proper hand before you send her.", "6.4.12"],
  ["channel first:, open water first:, deep water first:",
   "What each route rule did to the route, and what it gained or cost. Margin not kept counts the stretches planned without deep water first's extra water and berth.",
   "Look at each MARGIN NOT KEPT stretch, the orange band on the chart, before you send her.", "6.4.5, 6.4.8, 6.4.9"],
  ["SPEED ZONE", "A speed zone binds her, or lies ahead (SPEED ZONE AHEAD): its rule, and whether her speed is within it or the console is slowing her.",
   "Where the banner says her speed is not capped, check it yourself.", "6.2.2"],
  ["… transit(s) auto-routed around obstacles (amber), … with NO clear detour, … turn(s) are teardrops, … join(s) have no clean turn, … corner(s) will be flown at the LOW speed",
   "Punch Out's report on the transits and turns it laid: detours in amber, blocked legs in red, turns that need a teardrop or a slower corner.",
   "Review the amber detours, and put right whatever is red before Add to plan.", "9.5, 9.5.1"],
  ["Chart-feature planning aid", "Punch Out finished with nothing to flag. The plan is checked against the chart's features only.",
   "Check the survey plan yourself: it remains yours.", "9.5"],
  ["SURVEY RESUMED, SURVEY CONTINUED, STRUCK COVERAGE RE-FLOWN, ROUTED ROUND, WATER CLEAR",
   "How a resume, the way round a contact or coverage struck for a moored vessel turned out.",
   "Watch her rejoin the plan.", "6.5.5, 6.5.9, 11.3"],
  ["PROCEEDING ON THE OPERATOR'S AUTHORITY, CONTINUING AT LOW SPEED ON THE OPERATOR'S AUTHORITY, ⚠ OVERRIDE ENDED, ⚠ OVERRIDE LAPSED",
   "You took responsibility for the hazard ahead: the console does not slow or hold for it, but still watches and still takes the helm in extremis. The override ends at a different hazard, and lapses if the contact closes on her.",
   "Watch her past the hazard. When the override ends or lapses, the console has the throttle again.", "11.1.7"],
  ["PASSAGE UNDER WAY, PASSAGE: section, PASSAGE LEFT, PASSAGE DIVERTED, HOME ALONG THE PASSAGE, RTH AS A PASSAGE HOME",
   "A long passage's progress, section by section, and where it ends.", "Nothing, unless the banner asks you to act.", "8.7, 11.5.1"],
  ["SURVEY AREA IMPORTED, SURVEY AREAS IMPORTED, SURVEY AREA NOT IMPORTED, SURVEY AREAS NOT IMPORTED",
   "What an import took from a file - the areas, their corners and their spacing - or why it took none.",
   "Check the areas on the chart. A refused import says what to put right.", "9.3.2, 9.3.3, 13.10.4"],
  ["TELEMETRY STALE, CONSOLE FAULT", "No telemetry has reached this page for more than two seconds, or something in the console failed and kept running.",
   "Follow 13.8.1 or 13.8.2.", "13.8"],
  ["◈", "The answer to WHAT IS THIS LINE?: the layer the line belongs to, in the same words as the chart.", "Nothing: it asks, it does not command.", "4.5"],
], [2300, 3260, 2900, 900]));

// 17 --------------------------------------------------------------------------
c.push(H1("17  Glossary"));
c.push(TBL(["Term", "Meaning"], [
  ["Approach radius", "How closely the vessel follows a line before turning onto the next leg"],
  ["Arrival radius", "How close to a waypoint counts as having reached it"],
  ["Buffer", "Clearance the vessel keeps off every charted keep-out when routing"],
  ["Crab angle", "Difference between heading and course made good, caused by wind and sea"],
  ["Datum (chart)", "The low-water reference charted depths are measured from"],
  ["Datum (search)", "The position a search pattern is built around"],
  ["End mode", "Where the run in progress will leave the vessel"],
  ["HOME", "The return point. Fixed, or moving if it comes from a ship"],
  ["Keep-out / nogo", "Charted water or feature that commanded motion will not cross"],
  ["Lawnmower / boustrophedon", "Parallel survey lines run alternately in opposite directions"],
  ["Punch Out", "Clipping a survey pattern to chart-clear, in-depth water"],
  ["Station-keep", "Hold position actively against wind and current"],
  ["Teardrop turn", "A looping reversal used where the line spacing is tighter than the vessel's minimum turn radius"],
  ["Zone of confidence", "The charted survey quality under the vessel"],
], [2400, 6960]));

write("asv-simulator-operations-manual.docx", c);
