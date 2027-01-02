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
c.push(P("Operations Manual: planning, commanding and monitoring an autonomous surface vessel", { size: 24, color: "2e5f8a" }));
c.push(P("For the operator at the console. Covers the safety model, the display, chart awareness, every commanded behavior, survey and search planning, mission execution, contingencies, and session review. The console drives a simulated vessel and a real one identically, so everything here applies to both. The differences are called out where they exist.", { italics: true }));
c.push(SP());

c.push(H1("Contents"));
[
  "1  Before you start: scope and limits",
  "2  The safety model",
  "3  Starting the console",
  "4  Reading the display",
  "5  Choosing the vessel",
  "6  Chart awareness and the keep-out model",
  "7  Environment, tide and the water level",
  "8  Direct behaviors: Go-To, Transit, Hold, Return-to-Home, Set Home",
  "9  Planning a survey",
  "10  Search patterns",
  "11  Running a mission",
  "12  Remote Operations Centers and a moving HOME",
  "13  Contingencies: faults and responses",
  "14  Session recording and playback",
  "15  Working across your screens",
  "16  Checklists and quick reference",
  "17  Glossary",
].forEach(t => c.push(B(t)));

// 1 ---------------------------------------------------------------------------
c.push(H1("1  Before you start: scope and limits"));
c.push(P("This is a shore station. It plans work, sends commanded motion to the vessel, and shows you what the vessel reports back. By design it is additive to the vessel's own control chain. It cannot touch the radio-control transmitter's autonomy switch, it cannot override the vessel's own emergency stop, and it never assumes command it has not been explicitly given."));
c.push(P("It also drives a full simulator of the same vessel. The simulated vessel follows waypoints with the same guidance law, drains the same energy model, and is pushed off track by real wind and wave observations. A mission can therefore be rehearsed end to end, on the real chart of the operating area, before the vessel is launched. Everything in this manual works the same way in both modes. Three controls are simulator-only and are marked as such."));
c.push(H2("1.1  What the console does not do"));
c.push(B("It does not decide that a plan is safe. It routes clear of charted features. At Punch Out, when the AIS feed is fresh, it also routes clear of the vessels not under way at that moment, as a best effort. A workboat that moors there five minutes after the punch is not in the plan."));
c.push(B("It does not act on a chart it does not have. With no chart coverage, it reports that and drives direct (see 13.4)."));
c.push(B("It does not recover the vessel if the radio link fails. It stops commanding and shows the vessel's own failsafe. The transmitter is the recovery tool."));
c.push(B("It does not guess. Every refusal names its reason and highlights the offending feature on the chart. Act on that reason and do not work around it."));
c.push(NOTE("CAUTION", "Nothing in this manual replaces a competent operator watching the vessel. Charted data is a planning aid with a known confidence (6.3) and a known age. Keep a visual watch on the water."));

// 2 ---------------------------------------------------------------------------
c.push(H1("2  The safety model"));
c.push(P("Five rules govern everything the console can do. They are not configurable, and no procedure in this manual asks you to work around them."));
c.push(H2("2.1  The transmitter is master"));
c.push(P("The radio-control transmitter holds the autonomy switch and the true emergency stop, and the console is downstream of both. If the transmitter takes manual control, the motion the console commands no longer matters. If the transmitter's emergency stop is used, the vessel stops whatever the screen shows. The console's own E-STOP cuts the motors on the command side. It is not the final safeguard."));
c.push(H2("2.2  The console comes up SAFE"));
c.push(P("When it connects, the console is read-only and disarmed. It shows position, heading, speed, energy and link state, and it will not actuate anything. The autonomy pill reads SAFE."));
c.push(P("Every command that could move the vessel needs you to arm the console first. Before arming takes effect, it asks you to confirm that the transmitter's autonomy switch is forward and that an operator is holding the transmitter."));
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
c.push(P("If telemetry stops arriving for roughly three seconds, the console disarms itself, stops commanding, and reports the vessel's own failsafe behavior: motors to zero and steering straight. It never resumes by itself when the link returns. Whether to recover an autonomous run after a dropout is the operator's decision, made while watching the vessel."));
c.push(P("**While the link is down** the autonomy pill reads FAILSAFE, the link dot is red, and the text beside it ends in `lost`. `Arm`, `Upload`, `Start` and every motion are refused with LINK LOST: no frame from the vessel - nothing is commanded until one is seen. When frames return, the text ends in `ok` and the pill reads SAFE. She stays disarmed, and the run she was on stays stopped. To pick it up again, see 13.1.1."));
c.push(H2("2.4  How to respond to a refusal"));
c.push(P("When a commanded motion cannot be planned clear of the keep-out model, the console refuses it, names the reason, and pulses the offending feature on the chart with a cross. It does not substitute another plan, and it does not fall back to a straight line without reporting it. When you see a refusal, change the plan, deliberately relax a keep-out, or take manual control. Do not retry the same command until it is accepted."));
c.push(TBL(["Safety state", "What it means", "How you leave it"], [
  ["`safe`", "Connected, disarmed. Nothing will actuate.", "Arm"],
  ["`armed`", "Commanding enabled, no run active.", "Command a behavior, or disarm"],
  ["`auto`", "Running an autonomous survey / search / transit.", "Pause, Stop, or let it finish"],
  ["`hold`", "Station-keeping, at a point she has arrived at or in a loiter.", "Command something else"],
  ["`paused`", "Mid-run, holding the next waypoint.", "Start resumes; Stop aborts"],
  ["`paused` STOOD DOWN", "The console paused her itself because no browser tab was supervising an armed, running boat (section 15.2). The plan and her place in it are held, and a standing SUPERVISION LOST alert on the chart says when and why.", "Look at the water, then press Resume, which releases it. Stop aborts and ends the stand-down"],
  ["`e-stop`", "A command-side motor cut is latched and the console is force-disarmed. It latches on the console even when the vessel does not take the command, and the note then says so. A release the vessel does not take leaves it latched.", "Clear E-STOP, then re-arm. If the vessel did not take it, use the transmitter"],
  ["`failsafe`", "Telemetry lost for about 3 s. The console has disarmed itself and shows the vessel's failsafe.", "Take the transmitter"],
], [1500, 5560, 2300]));
c.push(H2("2.5  A run is paused when no browser tab supervises it"));
c.push(P("The clearance guard, the speed governor and the response to AIS traffic all run in the chart window, not in the console process. If that window closes or stops, nothing checks the water ahead."));
c.push(P("If no browser tab reports for forty-five seconds while she is armed and running, the console itself takes the way off her, holds the plan where it is, and shows the reason on the chart. When a window comes back, the console does not resume the run. Check the water, then resume it yourself. Section 15.2 has the detail: how to change the timer or turn it off for a particular hull, and why the console pauses her and does not command her to station-keep."));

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
c.push(P("The console serves its interface on a local web port and opens it for you. By default it opens two windows, a chart window and a controls window, covered in section 15."));
c.push(P("The official NOAA pages for the water-level station and the weather buoy nearest the vessel, and for the water current the console is using, are not opened for you. Each is one click on the ⏏ Tide, ⏏ Weather or ⏏ Current pill on the top bar (section 15.3). `--single-window` keeps the console itself in one window, and `--no-tide-window` and `--no-weather-window` withdraw the tide and weather pills."));
c.push(H3("3.1.1  Starting the console for the first time"));
c.push(STEPS([
  "In the console's folder, run `python asv_console.py --sim` for the simulator, or `python asv_console.py --vcu <host>` for a real vessel. Python 3 and its standard library are all it needs.",
  "The browser opens on the console: a chart window, and a second controls window. Drag the controls window to another screen if you have one (section 15), or start with `--single-window` to keep everything together.",
  "Press the lit `?` button at the lower left for the Quick Start on one page (3.3).",
  "Check the top status bar (4.2): the link dot and text, and the autonomy pill reading SAFE (2.2).",
  "Choose the operating port and the vessel on the top bar if they are not the ones you want (4.2, 5).",
  "Wait for the vessel-status card's Nogo row to report the zone count, or `clear — none charted`, and the depth floor (6.2.1). Do not plan until it has, because until then the chart and its keep-out model are still loading.",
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
  ["`--ais-radius-km <n>`", "Where the AIS card's range opens, in km (default 9.26, which the card shows as 5 nm); change it live on the card. The area the service subscribes to is `--ais-collect-km` (default 150): widen that where receiver coverage is sparse. Open Waters takes at most 100 square degrees from one connection, which at the Gulf of Maine's latitude is a collected width of just under 400 km. Past that it refuses the subscription, and the card says so with both numbers (6.5.2)"],
  ["`--no-ais-service`", "Do not start the traffic provider"],
  ["`--ais <url>`", "Where the console asks for traffic: by default `http://127.0.0.1:8788`, the service it starts for itself. With `--no-ais-service`, give the address of one you run yourself"],
  ["`--ais-source <list>`", "The traffic sources, as a comma list: `auto` (the default), `openwaters`, `digitraffic`, `aisstream`, `aishub`, `nmea`, `opencpn`. Every source named is merged into the one picture (6.5.3). `auto` is Open Waters over the operating area, which needs no key (6.5.2), with aishub added where its user is set up; it never adds a local receiver"],
  ["`--ais-contact <address>`", "Where you can be reached: a web address or an email address. The traffic service sends it to Open Waters with each connection, which that network asks of every client (6.5.2). It is sent nowhere else, and nothing is sent in its place when it is not set. The environment variable `AIS_CONTACT` does the same"],
  ["`--ais-nmea <proto[:host]:port>`", "A local receiver's NMEA feed: `udp:10110` listens on UDP port 10110, `tcp:<host>:<port>` connects to a stream served there. Give it once for each receiver. Naming one adds `nmea` to the sources by itself"],
  ["`--ais-opencpn <[host:]port>`", "Read the traffic OpenCPN relays, from its TCP output at this port (host 127.0.0.1 unless you give one). Naming it adds `opencpn` to the sources by itself; `--ais-source auto,opencpn` without it reads 127.0.0.1:10110"],
  ["`--ais-heartbeat <setting>`", "The heartbeat: busy water the service also subscribes to, so a feed that has stopped can be told from an empty sea (6.5.2). `auto` (the default) takes the major port nearest the operating area, Boston Harbor for the Gulf of Maine. A key takes another one (`python asv_console.py --help` lists them). A `W,S,E,N` box is your own: write it `--ais-heartbeat=-74.2,40.45,-73.85,40.75` when it starts with a minus. `off` takes none. Its vessels are never shown or guarded"],
  ["`--no-log`", "Do not record the session, and do not keep what the console's window says (console.log, 14.3.1)"],
  ["`--no-keep-awake`", "Do not keep this PC awake. Without it, the console asks Windows to hold off the PC's own sleep while she is armed or a run is in progress, and lets go when she is disarmed (13.8.3). With it, the PC may sleep on its idle timer in the middle of a mission: the console says so at the start, and each time she is armed."],
  ["`--state-dir <folder>`", "Keep the plan, settings and session logs in another folder instead of beside the program. The test suites use this so they never touch your own files."],
  ["`--mission <file>`", "Keep the plan in this file instead of mission.json (its backups beside it), and everything else where it would be. It wins over --state-dir for the plan alone, so a second console on a copy of a plan, or a rehearsal on a fixture, never touches yours."],
  ["`--fetch-charts \"LAT,LON,RADIUS_KM\"`", "Download the chart picture (the tiles the chart displays) for a circle of RADIUS_KM kilometers round the point into the chart cache (the charts folder beside the program), then exit. The console itself does not start. It ends by saying how many tiles it fetched, already had and could not fetch, and stops at 6,000 tiles. If it says the cap was reached, shrink the circle.\n\nIt does not fetch the chart features the keep-out model is built from. To cache those for an area, see 13.4.1."],
  ["`--zooms <a-b>`", "The zoom levels `--fetch-charts` downloads (default 8-16)"],
], [2600, 6760]));
c.push(NOTE("BEFORE A JOB", "If the operating area has poor connectivity, cache its chart while you still have a network (13.4.1). `--fetch-charts` caches only the chart's picture, the tiles it displays, not the chart features the keep-out model is built from."));
c.push(H2("3.3  First-run orientation"));
c.push(P("The `?` button in the lower-left corner opens the Quick Start on one page, a PDF in a tab of its own. (QUICK on the command bar opens the full Quick Start.) The button stays lit until you first press it. The console remembers your window layout, card positions and display toggles between sessions."));
c.push(P("**Every help bubble names its section.** Rest the pointer on a control or a readout and a bubble says, in two sentences or so, what it is and the one thing to know about it. Its last line names the section of this manual that says more: a bubble ending More: Operations manual 9.5 Punch Out means section 9.5, Punch Out."));
c.push(P("Saved card positions are always kept on the chart. If you place a card near the edge on a large display and later open the console in a smaller window, it is drawn at the nearest position that keeps it fully visible instead of off the edge where you could not reach it. Your saved position is not overwritten. Widen the window again and the card returns to where you put it. If a card ever appears to be missing, reloading the page brings it back."));
c.push(P("The controls window’s cards behave the same way. A card whose saved position falls outside a smaller window is drawn at the nearest reachable spot, with its grip and resize handle on screen, and its saved position is preserved for the larger display it was set on. Dragging a card re-places it for good."));
c.push(P("**Opening a card never changes what you are drawing.** A card (`LINES`, `TILES`, `AIS`, `SRC`, `NTM`, `NAV`, `ENG`, `ROC`) is something to look at. Opening one leaves the Survey card or the Path planning card drawing whatever it was drawing (chapters 8 and 9), so you can check HOME or a contact mid-layout and carry straight on. Arming a ROC placement with `+ Shore` or `+ Ship` is the exception. The next click on the chart has to mean “put it here”, so it takes over from the tool you were using."));

// 4 ---------------------------------------------------------------------------
c.push(H1("4  Reading the display"));
c.push(FIG("chart-window.jpg", "The chart window during a survey, with the controls window closed so its cards sit on the chart: the top status bar (4.2), the Survey card (chapters 9 and 10) at the left edge with the Path planning card (chapter 8) beside it, the vessel-status card (4.3) with the Navigation and Engineering cards (4.8, 4.9) beside it and the card buttons on the right, the ALERTS card (4.4) low in the middle, the compass rose (4.1), dragged up from its corner into open water, with the wind, the sea, the current and the set under it, and the command bar (4.1) along the bottom. The NOTICES pill at the top stands in for the Notices to Mariners card (4.7), closed here to show the chart. The committed survey lines are yellow; the green line is the route uploaded to her."));
c.push(H2("4.1  The chart"));
c.push(P("A slippy nautical chart centered on the vessel. `+` and `−` zoom, dragging pans, and BOAT re-centers and keeps the vessel centered as it moves. These, with CHRT and NOGO, are on the command bar at the bottom of the chart, left of ARM. They work the chart, so they stay with it."));
c.push(P("**A chart tile that has not come yet.** The chart's image is made of tiles the console keeps, and reads from NOAA when it has no copy. While NOAA is slow, most of all zoomed far in, a tile not yet read is shown as the coarser chart over the same water, enlarged, and it sharpens when the tile arrives. The page asks again by itself, and the console goes on reading behind. Nothing is planned from this image: routes use the chart's features (6.2)."));
c.push(P("**The compass rose.** A compass rose is drawn on the chart itself, with no card behind it. Press inside its ring and drag to put it anywhere on the chart; it stays where you leave it. Its own place is the bottom right corner of the chart, where the Mission Status card lies over it once a run fills that card, so drag it into open water to read it. A red needle shows the wind, its solid half pointing where the wind is going. A blue arrow on the ring shows the forecast current, and a shorter amber arrow from the hub shows the set she reports, each pointing where the water goes. A green arrow with two heads, also on the ring, shows the sea and points where the waves are going."));
c.push(P("Under the rose hang up to four lines: the wind, the sea, the current and the set (7.4.1). Each line is in the color of its arrow: red for the wind, green for the sea, blue for the current and amber for the set. A line with nothing to report is left out and the lines below move up. Under them is a small curve of the tide over the mission. Rest the pointer on the rose or on its lines for where the wind and the sea were read from and how old they are."));
c.push(P("At the bar's left end, four more buttons (QUICK, OPS, TECH and DEV) open this console's four documents, each as a PDF in a new browser tab: the Quick Start, this Operations Manual, the Technical Manual and the Development Guide. They work the same on the console's own machine and on any other. The note at the bottom of the chart says the document opened, and if the browser blocks the new tab, the note gives the address to open instead."));
c.push(FIG("command-bar.png", "The command bar: the four documents, ASK, the chart's own controls (+, −, BOAT, CHRT, NOGO), then the commands from Arm to E-STOP and the simulator's Reset. Arm reads Disarm while armed."));
c.push(H3("4.1.1  The vessel and her track"));
c.push(P("The vessel draws as a filled marker with a heading line. Its track paints behind it and persists across a page refresh within a session. A chart window the browser put to sleep, or one closed and opened again, fills in the stretch it missed from the console's own record of the run. That track is dropped when the simulator is power-cycled, because it belongs to a run that no longer exists."));
c.push(P("After a zoom, the charted features, keep-out zones and shore bands show the previous picture, enlarged or shrunk, for a moment while the new one is drawn. The chart, the readouts and the clearance guard keep running meanwhile."));
c.push(P("The track keeps a point every 2 meters and the last 80 km of them, which is longer than the longest day in this console's own session logs (68 km). It is saved while the boat moves, every few seconds and again whenever the page is reloaded, closed or hidden, so a refresh in the middle of a survey brings the whole track back."));
c.push(H3("4.1.2  The chart menu"));
c.push(P("**Right-click anywhere on the chart** for a menu of the point commands. Its header shows the position you clicked. GO-TO, SPAWN and SET HOME are in this menu and not on the command bar because the menu already has the point. One right-click replaces two steps."));
c.push(FIG("chart-menu.png", "The chart menu, opened by a right-click. Its header is the position clicked; a row that cannot act now is grayed and says why.", { maxIn: 3.2 }));
c.push(TBL(["Row", "Does"], [
  ["Measure distance", "The chart ruler: click, move, click. See 4.6"],
  ["Clear measurements", "Removes every measurement drawn"],
  ["Go-To here", "Drives to the clicked point and station-keeps or, with End of plan RTH (the default), returns home from it (8.1, 11.5). Needs ARMED, no E-STOP"],
  ["Set Home here", "Moves HOME to the clicked point (8.5). Needs a live link. Warns if a return could not hold her at the point (it would hold her off it, or be refused)"],
  ["Spawn here", "Simulator: places the vessel at the clicked point (8.6)"],
  ["Copy position", "Puts the clicked coordinate on the clipboard"],
], [2100, 7260]));
c.push(P("A row that cannot act right now is grayed and says why beside itself: `arm first`, `no link`, `sim only`. The menu is a shortcut past the arming step, never past the arm gate. Its rules are the same ones the safety model applies everywhere else, and they are checked as the menu opens, so a row closes the moment an E-STOP is latched."));
c.push(P("Escape closes the menu, as does clicking elsewhere. A click that closes the menu does nothing else, so you cannot dismiss it and place something by accident."));
c.push(H2("4.2  The top status bar"));
c.push(FIG("top-bar-upper.png", "The top status bar from the left: the port and vessel pickers, the link, the autonomy state, Playback, Controls and the station-window pills."));
c.push(FIG("top-bar-lower.png", "The top status bar from the right: the vessel's live data, from her position to the time. In a window too narrow for one line these readouts are its lower line."));
c.push(P("Always visible, and the fastest read on the vessel. It is one line where the window is wide enough to hold it, and two lines where it is not. One line needs a window about 1,475 px wide on a page just opened, with the Controls pill and the three station-window pills showing, and about 1,530 px with a controls window open and its cards brought to the chart. So a screen 1,536 px wide holds it on one line, which is what a 1,920 px screen set to 125% scaling gives the page. A warning that comes up needs its own width as well. That screen has little to spare, so the readouts usually go down a line while a warning is up."));
c.push(P("From the left is the console: the port and vessel pickers, the link, the autonomy state, Playback, Controls, the station windows, and last any warning that comes and goes. Because warnings come last, one appearing moves nothing already there. Only a warning too long for the room left can add a line, and that moves the readouts down, never sideways. Each picker has a fixed width and shows the start of the name chosen, with an ellipsis where a long name is cut. The list that drops down shows every name whole."));
c.push(P("From the right is the vessel's live data: her position, her bearing and range from HOME, her waypoint, the display units and the time. Each reading has a fixed width, so nothing moves as the numbers change. The position, the units and the time carry no label: each value says what it is, and hovering it names it. In a window too narrow for one line the readouts are the lower line, still packed from the right. A window narrower than about 640 px wraps that line, always at the same place:"));
c.push(TBL(["Field", "Meaning"], [
  ["link dot + text", "Connection mode and health. The dot turns red and the text reads `stale` when no update has arrived for two seconds. See 13.8"],
  ["`RESTART CONSOLE` / `RELOAD PAGE`", "Shown only when this page and the running console are different versions. See 13.9"],
  ["`DISK LOW`", "Shown only while a drive the plan, the session log or the chart cache is written to has less than 2 GB free. Hover it for the whole warning. See 4.4"],
  ["`PLAN NOT SAVED`", "Red, and shown only while this page holds plan edits the console has not taken. Hover it for why and since when. See 9.8"],
  ["`NOT RECORDING`", "Red, and shown only while the session log cannot be written, or records are being lost because the file is held. Hover it for why, since when, and how many records the console is holding and has lost. See 14"],
  ["`REC OFF`", "Dim, and shown when the console was started with `--no-log`: nothing of this session is recorded"],
  ["`LAST RECORDING CUT SHORT`", "Amber, and shown when the recording before this one ended without a close. Hover it for the file and its last record, and click it to dismiss. See 14"],
  ["autonomy pill", "SAFE / ARMED / AUTO / HOLD / E-STOP: the safety state from 2.4"],
  ["the position", "Her latitude, then her longitude. It carries no label"],
  ["`HOME→`", "Bearing and range from HOME to the vessel"],
  ["`WPT`", "Waypoint progress through the uploaded route"],
  ["`⏏ Tide` / `⏏ Weather` / `⏏ Current`", "Open the NOAA page behind the tide correction, the wind and sea, and the current, in one tab each that follows the boat. See 15.3. Tide and Weather show only while there is a page to open; Current always shows, ghosted when there is no current data at the boat. Each hides while its tab is open"],
  ["`METRIC` / `SAE`", "The display units, on a pill with no label. Click to switch between METRIC (every long distance in kilometers, fuel in liters) and SAE (nautical miles and US gallons); persisted. See the note below for what does not follow it."],
  ["the time", "Local time, then UTC marked Z. It carries no label"],
], [1900, 7460]));
c.push(P("Her speed, heading, course, pitch and roll are on the Navigation card (4.8). Her fuel or battery is on the Engineering card (4.9)."));
c.push(P("**What the console's PC says is not on this bar.** While she is armed, a bar on the ALERTS card says when the PC is not being kept awake or is running on its battery: NOT KEPT AWAKE in red, ON BATTERY in amber (13.8.3). The card and everything else it carries are in 11.1.7."));
c.push(NOTE("DISPLAY UNITS", "The units pill (it reads METRIC or SAE) changes the display only. Every stored and transmitted value stays metric, so nothing about the mission, the vessel files or the wire changes with it."));
c.push(P("The units pill applies to long distances (route lengths, distance remaining, HOME range, off-track distance and tide-station distances), in kilometers or nautical miles. It also applies to fuel, in liters or US gallons: the Engineering card's fuel pill and its Fuel and RTH point rows, the low-fuel alerts and a passage's refuel words."));
c.push(P("Some readings do not follow it. Short distances (line spacing, buffers, draft, depths and the LINES table) always read in meters, because 25 m of spacing is an unusable 0.0135 nm. Chart-tile soundings stay in feet, as charted. The AIS card always reads nautical miles, whatever the pill says, and a battery reads volts in both. In the two-window layout the choice applies to both windows at once."));
c.push(NOTE("TIMES OF DAY", "Every time of day on a card, a banner, a tooltip or a selector reads HH:mm:ss, 24-hour, in this computer's time (14:05:09, never 2:05 PM)."));
c.push(P("A coming event, such as a survey's start, a wait, a tide low or the surge peak, also gives its weekday (Fri 14:05:09), and a record gives its date (2026-11-29 14:05:09). A time in UTC is marked Z. That covers the time pill's second clock and a ship's AIS ETA, which AIS broadcasts in UTC (05-15 14:00:00Z). A ship that sends no time of arrival shows the date alone. The Survey window's Start is typed the same way, 24-hour: 2026-11-30 14:05:09. Durations are not times of day and keep their own forms: a span in minutes and hours (7 min, 2 h 15 min, under a minute), and an ETA to the second (3m 05s)."));
c.push(H3("4.2.1  Choosing or adding the operating port"));
c.push(P("**The port picker**, first on the top status bar, chooses the operating port: where the console opens and, in the simulator, where she spawns. The port and the vessel are picked separately. The port is where you are, and the vessel is what you are driving (5)."));
c.push(STEPS([
  "Disarm first: a change of port is refused while she is armed or a run is under way.",
  "Open the port picker, first on the top status bar.",
  "Pick a port from the list. In the simulator a change of port is the same power-cycle as Reset (8.6).",
  "To add a port by name, choose `⊕ Find port by name…` and type the place name. The console puts the port on charted water deep enough for this vessel, or reports that it could not.",
  "To add the place the chart is showing, center the chart on it and choose `+ Save this view as a port…`: the port is saved at the chart's current center.",
]));
c.push(P("A port you add stays in the list from then on."));
c.push(P("**A change of port clears a water level you typed.** Switching, finding or adding a port that moves the base drops the level in the `WATER M` box (7.3.1), and the port-change note says which level was cleared and which now stands. Type it again if it holds at the new port. A change the console refuses, or a pick of the port already in force, clears nothing."));
c.push(H2("4.3  The vessel-status card"));
c.push(P("The detailed read, in one card headed MISSION STATUS. It shows water density, current, water level, surge and the keep-out model state. The wind and the sea are on the chart's compass rose (4.1). It also carries the RUN block, INTENT and HISTORY, and a communications signal bar. Her position and her range from home are on the top status bar (4.2). Speed, heading, course, attitude and the set are on the Navigation card (4.8), and energy is on the Engineering card (4.9). Drag its header to move it, close it with the `×`, and bring it back with the MISSION pill."));
c.push(FIG("vessel-status-card.png", "The vessel-status card (MISSION STATUS) during a survey: the water's rows, the RUN block, then INTENT - WHAT AND WHY.", { maxIn: 6.0 }));
c.push(H3("4.3.1  The RUN block"));
c.push(P("While any run is planned or active, a RUN block appears in the same card. It is one readout that covers every commanded run, whether it is a survey, a search, a Go-To, a transit or a return home:"));
c.push(TBL(["Row", "Reads"], [
  ["Doing", "What she is doing at this moment; only SURVEYING is acquiring coverage"], ["Mode", "The behavior the run is in. It stays the same for the whole run"], ["Speed", "The speed the vessel reports she is running to. See 11.1"],
  ["Waypoint", "Progress along the uploaded route, or the planned count before Upload"],
  ["Length", "Total routed run length, including the approach"],
  ["To end", "Distance and time remaining, from live speed when moving"],
  ["End mode", "Where this run leaves the vessel. See 11.5"],
  ["Run time", "Elapsed, estimated remaining and percent complete, all three for the commanded motion under way. A Go-To, a return home or a transit ordered while the boat is already running starts a new one, and the clock starts with it. A pause and resume do not. Hover the row for the total since the boat last got under way, when that is a different number"],
  ["Survey / Approach", "Estimated coverage time and transit-in time from the last Punch Out"],
  ["status line", "Plain language: running with percent, paused, loading, arrived, drifting, or the end state"],
], [1900, 7460]));
c.push(P("The mission's fuel, the RTH point and the shaft are on the Engineering card (4.9)."));
c.push(P("The INTENT section below the RUN block says what the vessel is doing now, why the route is the way it is (the planner's reasoning, captured when you commanded it), and what comes next. It belongs to the session. When the console restarts, a page that stayed open drops the last session's route and reasoning, and the section reads \"Cleared with the route — the console restarted, so this is a new session\" until you command something new. The HISTORY section below it is not cleared. It holds the last 20 things the console did, each with its time, kept in this browser across a reload and a restart (4.4)."));
c.push(P("**Doing and mode are different rows.** Mode is the behavior the run is in (survey, search, goto, rth or transit), and it stays the same for the whole run. Doing is what she is doing at this moment, and only SURVEYING means she is acquiring coverage, on a coverage line or on a search pattern's legs. The approach from home, the turns between lines, a hop between coverage regions, a Go-To and a Return-to-Home all read TRANSITING, which means under way but not acquiring coverage. The run onto a line and out past its coverage read LEAD-IN and LEAD-OUT. Segment any continuously logged sensor data by the Doing row, not by Mode."));
c.push(P("AVOIDING in front of the Doing row means the console has her off her track to get past something (11.4). "));
c.push(P("The Waypoint row counts from 1, as the INTENT section numbers the waypoints. To end times the rest of the plan at her live speed over ground while she is moving, and at the plan's speed when she is not. The Approach row is a straight line from her to the survey's start, timed at the transit speed: the approach she actually runs is routed clear of the chart's keep-outs at Upload, and can be longer."));
c.push(H3("4.3.2  Fuel, and the RTH point"));
c.push(P("The Engineering card's FUEL row (4.9) projects the rest of the mission leg by leg. Each leg is taken at the speed the plan flies it (survey, turn or transit), with its time over the ground in the set now running and its burn at the speed through the water, by the vessel's own burn law. Station-keeping at the end is not included. It turns amber when she would end the mission below her reserve, and red when she would run out."));
c.push(H4("How the RTH point is measured"));
c.push(P("**The RTH point** is the fuel home from where she is (by water, round the land, at the transit speed) plus the RTH reserve, which is what she arrives home with. The reserve is 20% of the tank until you change it."));
c.push(P("**Setting the RTH reserve.** RTH reserve % is under 3 LIMITS on the Survey card. It is a whole percentage of the tank from 5 to 50. On a battery hull it is a percentage of the pack above its low-voltage alarm. It is saved with the plan, every window uses the same value, and the console keeps it back wherever it counts fuel: at the RTH point, on each fuel leg of a passage, in the size of a tile, and in the preflight at Start."));
c.push(P("A change counts at once, during a run too. The line under the field says where the RTH point is now and what it is made of. If the new reserve would send her home at once, the console asks you first. It also asks where a full tank would no longer get her home with the new reserve, because it would then alert you and not send her home. Lowered or raised, the new point is a new one: if she was sent home at the old point and you commanded her elsewhere, she is sent home again when she comes down to the new one."));
c.push(P("The way home is an estimate. A low reserve leaves little room for a stronger head current or a longer way round than the console measured."));
c.push(P("On a passage with home at one end of it, once home is past the water measured round it, her way home is measured along the passage, as her RTH would sail it, and the row says so. It says STRAIGHT LINE only where nothing better is known."));
c.push(P("Past the water measured round home with no passage to go by, while she is within 50 km of home, the console measures her way home by water on the coarse chart grid instead, and the row says \"by water (coarse grid)\". It reads the chart between home and her in the background, which can take a minute the first time in new water. A way home longer than 60 chart tiles is not measured this way. Her distance home is then the straight line, and the row says so."));
c.push(H4("What the console does at the RTH point"));
c.push(P("When she comes down to it, the console alerts (a banner, the alerts card, the history and the session log) and shifts the mission to RTH, routed home exactly as if you had pressed RTH. The banner that follows begins LOW FUEL. The alert says what she has, what home takes and what that leaves on arrival. When she is at the point, that is the reserve. When she is already below it, that is less, and the alert says it is short of the reserve. If home takes more than she has, the alert says so."));
c.push(P("It does this once each time she crosses the point, and while that RTH is still being routed it sends no second one. If you then command her somewhere else, your command stands, and the RTH POINT row stays red to remind you. If she reaches it while she cannot be sent (disarmed, in E-STOP, or held clear in extremis by the guard), the console says so and sends her home as soon as it can."));
c.push(P("Only the supervising window sends her home, but every window shows the alert. A window that takes over supervision while she is still below the point, and not yet going home, sends her then. After a Spawn here, a change of vessel or port, or a reconnect, the point is watched afresh, as for a new boat."));
c.push(P("While the water distance home is being measured (a few seconds after the chart loads or home moves), the rows say STRAIGHT LINE, which is shorter than the way home wherever land is in the way. They say it too where the boat is outside the water measured round home, or where the chart shows no way home from her at all."));
c.push(H4("Measured and estimated burn"));
c.push(P("The DriX's burn is measured. BEN's and the small-class boat's are estimates until they have been measured, and the tooltip says which. For a battery, empty is the factory low-voltage alarm, not the battery gauge's 0%. On the small-class boat that alarm is 23 V, where her maker says to bring her back to shore."));
c.push(H4("Diesel and battery hulls"));
c.push(P("**On a diesel hull, only while home is in range.** A diesel hull is sent home by the console only when home is in range: within 50 km, or past 50 km where a passage home can be planned, and near enough that a full tank gets her there with the RTH reserve. While a passage is being sailed, working from a visiting harbor with home at the far end, with home on a ROC, or with no home set, the row is labeled LOW FUEL and watches the reserve itself instead: 20% of the tank, unless you have set another."));
c.push(P("When she comes down to it, the console alerts once, so that you can find a port to refuel, and commands nothing. She carries on with what she was doing. If she then comes within range of home while still below its RTH point, the console does not send her home on top of the port you chose. Once she is refueled, the RTH point applies again."));
c.push(P("**A battery-powered hull is not for long-range work.** It keeps the RTH point at any range. With home out of its reach, the console reads LOW FUEL and sends her home, and an RTH past 50 km is refused with SET HOME WHERE SHE IS."));
c.push(H4("Under the energy override"));
c.push(P("**Under the energy override nothing is monitored.** While the BATT or FUEL pill is magenta, the console reports a full tank whatever she has, so there is no level to watch. There is no alert and no automatic RTH at any distance from home, and both rows say so: the RTH POINT row reads NOT MONITORED, and the Fuel row shows what the plan takes but not what is left. A LOW FUEL alert standing on the screen when the override goes on is taken down."));
c.push(P("The moment you turn it off, the monitor takes a first look with her real level. Past the reach of a full pack, a battery hull is at her RTH point at once (the paragraph above), so that click raises the alert and, if she is armed, sends her home. The RTH POINT row's tip says so before you click. With home past the 50 km the console will route a return, the tip also says that the RTH will be refused: Set Home where she is."));
c.push(P("While it is on, a survey broken off for low fuel is not held for the refuel, and Continue passage judges the next leg from a full tank. A low-fuel RTH the console is still routing when you turn the override on is withdrawn, and she carries on as she was. One she has already been given stands until you command something else."));
c.push(H4("Which window answers"));
c.push(P("**Which window answers a low-fuel crossing.** Only the supervising window sends her home; the others say it. A window that takes the post (TAKE OVER, or with no click at all because the supervising one was closed, reloaded or went quiet for 10 seconds) with her still below her RTH point sends her home on its next frame if it never saw her going home, even over a command you gave her after the first RTH. She arrives with the reserve either way. Command her again if you meant otherwise."));
c.push(P("A low-fuel RTH that was refused because she was disarmed or put in E-STOP while it was being routed, or that your own E-STOP press withdrew, is sent the moment she can be sent again. One withdrawn by your Stop, Pause or Hold stands, as any command you give after it does. A window that has only just opened decides nothing until it has her position."));
c.push(H4("Rehearsing the RTH point in the simulator"));
c.push(STEPS([
  "Turn the energy override off if the BATT or FUEL pill is magenta: the row is grayed while it is on, because a level cannot be set under a gauge that reports full.",
  "Right-click the chart and choose SET FUEL TO THE RTH POINT.",
  "If she is under way, answer the question: it asks first because it ends what she is doing, and a no leaves the fuel as it was.",
  "The tank is put just below the point. On the next update the console alerts and, if she is armed and running, sends her home.",
]));
c.push(P("At `Start`, the preflight counts from this projection the sorties the plan needs, and says when the low-fuel return is expected to fire (11.2.2)."));
c.push(H3("4.3.3  Continuing a survey broken off"));
c.push(P("When a return home takes her off a survey under way (the fuel RTH above, or your own RTH), the console records where she broke off: the survey, the line, how far along it and which way she was running it, the rest of the survey she still had to fly, and the fuel aboard."));
c.push(P("If the survey was paused, the point is the one taken when you pressed Pause, not where she has drifted since. The record is kept with the plan, so it survives a page reload and a console restart. Each survey keeps its newest record and the plan keeps three. The return home at the end of the plan records nothing, because nothing was left to fly."));
c.push(P("CONTINUE then appears beside START. It routes her from wherever she is to her line 100 meters back from where she broke off, on the side she came from and never past the start of the line, so the new coverage overlaps the old. She then flies the rest of the survey and End of plan. The point and the rest come from the record, not from the plan, so an edit made to the plan meanwhile does not change what she completes."));
c.push(P("**After a fuel RTH, CONTINUE waits until she is refueled:** the button stays gray, and its tooltip says what she has aboard and what she had when she broke off. Once she has been refueled (2% of the tank above what she had, or full again if she broke off full and has used some since), a REFUELED banner says the survey can be continued and the button flashes. A vessel that reports no fuel or battery level, or the energy override, leaves that judgment to you. The button's tooltip says why, and no REFUELED banner is raised, since nothing was read."));
c.push(H4("Continuing the survey"));
c.push(STEPS([
  "Wait until she is stopped or holding (at home, after the RTH). CONTINUE is not live while she is under way.",
  "After a fuel RTH, refuel her. CONTINUE stays gray until she has been, and then a REFUELED banner says the survey can be continued and the button flashes.",
  "With more than one survey broken off, pick which in the selector beside CONTINUE.",
  "Press CONTINUE, beside START, and confirm.",
  "Read the banner: the console routes the way in round the keep-outs, uploads, and starts a fresh run 100 m back along her line.",
]));
c.push(P("To drop a record instead, select it and press the × beside the selector."));
c.push(P("Continue asks first, routes the way in round the keep-outs, uploads, starts a fresh run, and only then drops the record. If the way in cannot be routed, the point is one the keep-out model would hold her off, the upload or the start does not take, or she was commanded while the way in was being planned, nothing more is sent and the record is kept."));
c.push(P("Continue is live while she is stopped or holding (at home, after the RTH), and not while she is under way. With more than one survey broken off, a selector beside it picks which, and the × beside it drops the selected record. This is not the Continue on a held survey's row in the survey table (9.9), which releases a survey held before it starts."));
c.push(H2("4.4  Banners and the note line"));
c.push(P("A banner across the chart reports what a command did: the route it planned, how many waypoints, whether it rode a channel lane, and any warning attached to it. The note line under the status bar carries the vessel's own last message. Read the banner after every command, because it is where the console tells you it degraded something. Section 16.5 lists the banners by how they begin, with what each means and what to do."));
c.push(H3("4.4.1  The HISTORY list"));
c.push(P("**Nothing it said is lost.** The HISTORY section at the bottom of the vessel-status card lists the last 20 things the console did, newest first, with the time. It lists each command with the vessel's answer or the refusal in words (refusals in red), each note, and each banner (banners in amber), so a banner that another one replaced, or a note that faded after four seconds, can still be read."));
c.push(P("A command sent again straight away counts up on its own line (×5); a banner posted again moves its line to the top and counts up. The list is kept in this browser across a reload. Hover a line for its full text and date."));
c.push(P("**Each mission starts its own history:** when you command a new mission (an Upload, a Go-To, the RTH button, a Transit, Sail passage) and the vessel takes it, the lines from before your press are cleared, and the list opens with the new mission's own planning and command. The finished mission's lines stay until then, so you can still read why it ended."));
c.push(P("A refused command clears nothing. The end-of-plan RTH, the low-fuel RTH, Resume, Continue passage, Upload from here and the Continue past a held survey carry on the mission you are on and keep its history. Nothing is lost: playback shows every line, and marks where each mission began (MISSION NEW)."));
c.push(H3("4.4.2  Disk space low"));
c.push(P("⚠ DISK SPACE LOW means a drive the console writes to (where the plan, the session log or the chart cache is kept) has less than 2 GB free. The banner says how much room is left and on which drive, what writes there, and what the logs and chart folders occupy, with how much of the log is older than 30 days. A ⚠ DISK LOW pill stays on the top status bar for as long as the drive is low, because another banner can take the banner's place within seconds. Hover the pill for the whole warning."));
c.push(P("**The console deletes nothing:** it compresses recordings over thirty days (14.2) and that is all. Free space on that drive yourself before a plan save or the session recording is refused. Moving old recordings somewhere else is the usual first step. The drive is measured every 30 minutes, so the pill can stay up for up to half an hour after you have made room."));
c.push(H3("4.4.3  When the banner says the lane gave way"));
c.push(P("Where a route rides a channel lane, the lane always yields to the nogo model. If the buoyed fairway’s geometry would cross a charted obstruction, such as a seawall the channel hugs or a pier inside the fairway line, the route detours around it and rejoins the lane. Every leg of the shipped plan passes the same clearance test the obstacle search uses. If no lawful lane is possible, the plan falls back to the plain obstacle-clear route, and the banner no longer shows its keep-right note."));
c.push(P("The lane also yields to the transit standoff. That is the clearance guard's margin for the set, or the water she needs to turn away at the transit speed (the hull's turn radius: 20.6 m at 14 kn on the DriX), whichever is larger. In a buoyed channel between two and four standoffs wide (39 to 78 m in a 1.75 kn set), where the lane a quarter of the width in would pass inside that margin from the bank and the centerline keeps it, the transit runs the centerline and the lane note reads PARTIAL."));
c.push(P("In a channel too narrow for the standoff anywhere, the lane stands at the buffer, and the banner says the leg runs inside the transit standoff."));
c.push(P("The banner gives one of two reasons in brackets. \"No route at that clearance\" means the search found a way only at your keep-clear buffer. \"The planner's own route does not keep it\" means a way was found at the standoff, but one or more of its legs come nearer a keep-out than the standoff allows. Where such a leg also comes nearer than your keep-clear buffer, the banner says that it passes inside the buffer, and gives the buffer's size."));
c.push(P("The second reason is rare. It is given where the planner could not mend a leg of its own route. Look at the drawn route before you start her, and expect the guard to slow or hold her there. A Go-To, a Return-to-Home, a drawn transit and an Upload say it on their banners, also where the target is held off. A way back onto a held plan says it in its note."));
c.push(H3("4.4.4  The Working wheel"));
c.push(P("**A wheel turns while the console works.** A small pill with a turning ring comes up under the left end of the top status bar whenever the console is working on something you asked for: a chart read, a route search, Punch Out, an upload, a passage plan, a tile cut, or a command the vessel has not answered yet. Beside the ring it says Working and what the work is, as in Working: reading the chart. From three seconds on it also counts the seconds the work has run."));
c.push(P("**While it turns, the console is busy and has not stopped.** Wait for it before you press the same button again. Work that is over within 0.4 seconds shows nothing, so an ordinary press does not flash it. The browser turns the ring by itself, so it keeps turning during work so heavy that the chart stops moving and a press is not answered at once. During such work the count of seconds can stand still, and it catches up when the work lets go."));
c.push(P("**What it names.** Where several things are in hand at once, the wheel names what you asked for and not each step inside it: an Upload reads uploading the plan throughout its chart reads and route searches. Until the console's work has a name, the wheel carries the name of the button you pressed. Work the console starts by itself on a clock, such as the AIS poll, the tide under the compass rose and the Notices read, does not turn the wheel."));
c.push(P("**A question takes it down.** While a question waits for your answer the console is waiting for you, and the wheel is down. It comes back when you answer and the work goes on."));
c.push(P("**In the controls window** the wheel stands at the top center and shows the chart window's work, because the chart window does the work for both. A press there turns the wheel at once, and it stays up until the chart window has carried the press out. With no chart window open, a press in the controls window shows no wheel."));
c.push(P("**On the playback page** the same wheel stands under the top bar while the list of recordings, or a recording, is read. A long session takes many seconds to read (14)."));
c.push(H2("4.5  Identifying a line on the chart"));
c.push(P("The console draws seven things that look like lines, and only their color tells them apart:"));
c.push(B("The committed survey lines are yellow, and are what the vessel runs. What she has run of them turns magenta (a done line turns magenta whole)."));
c.push(B("The uploaded route is green, and is the only green on the chart."));
c.push(B("The pattern preview is cyan, and is not in the plan until you press ADD TO PLAN. A solid ring marks where the vessel starts it, a dashed ring where she ends it, and an arrowhead on each line points the way it is run."));
c.push(B("The survey-area boundary is its own outline."));
c.push(B("A measurement you drew is magenta too, labeled with its length and bearing."));
c.push(B("The vessel's trail is blue."));
c.push(B("The keep-outs read off the chart are red."));
c.push(P("You do not have to remember that. Right-click a line and choose \"WHAT IS THIS LINE?\", and the console names the layer it belongs to, in the same words, with what to do about it."));
c.push(P("A survey line answers with its number, length and heading. The preview answers that it is not in the plan and that SURV then RESET clears it. A red join in the preview answers which two runs it joins, and whether it is a reversal with no flyable turn (Add to plan is refused until it is fixed, 9.5.1) or a hop that Upload will route again. A measurement answers that it is an annotation and never uploaded. A click that is not near anything reports that and does not name the nearest line on the chart."));
c.push(NOTE("INFORMATION ONLY", "The row is available with no link, disarmed, and in a view-only tab. If you do not recognize a line on your chart, click it first. (This happened at Eastport, with a line running out to the north-west.) The answer goes in the session record with everything else on the banner."));
c.push(H2("4.6  Measuring on the chart"));
c.push(STEPS([
  "Right-click the chart and choose MEASURE DISTANCE.",
  "Click the first point.",
  "Move the pointer. The line follows it, and the reading (distance and true bearing) runs along it, so you read it without taking your eye off the leg you are measuring.",
  "Click the second point. The measurement stays on the chart, and the tool stays armed for the next one. Dragging still pans the chart, so you can measure across water wider than the screen.",
  "To clear, press Escape, or right-click and choose CLEAR MEASUREMENTS.",
]));
c.push(P("The distance follows the units pill on the top status bar, like every other long distance on the console. Switch to SAE and every measurement on the chart converts with it. Anything under a kilometer reads in meters in both modes. The bearing is true, in three digits."));
c.push(P("Escape works through the measurements one layer at a time (first a half-drawn line, then the finished measurements, then the tool itself), so a single press never takes more than you were looking at."));
c.push(NOTE("A MEASUREMENT IS NOT SENT TO THE VESSEL", "The ruler is an annotation and nothing more. It is drawn in magenta, the color a paper chart reserves for the mariner's own markings. Magenta never marks anything ahead of her: the only other magenta on this display is what she has already run of a survey line, a heavy stroke along the yellow line. A measurement can therefore never be confused with something the vessel will drive. Measurements are not uploaded, not saved with the mission, not sent to the vessel, and not written to the session record. They disappear when you reload the page."));
c.push(H2("4.7  Notices to Mariners"));
c.push(P("The NOTICES TO MARINERS card lists the Coast Guard's Local Notice to Mariners that matter to what she is doing: every notice that is within 10 nautical miles of her position, her plan, the route she was sent, a passage, each survey in the plan, or the survey on the card, and that is in force while she is there."));
c.push(P("A notice that starts after she has left that part of the plan, or ends before she reaches it, is not listed. A notice with no dates is always listed. NAVCEN dates a notice by the day, so the list takes its days half a day wider each side, and a notice stays listed until its last day is over wherever it is. The row shows the days as NAVCEN gives them."));
c.push(FIG("notices-card.png", "The NOTICES TO MARINERS card: a NEW notice first, then the nearest."));
c.push(P("**The card is one of the console's cards.** It is in the controls window with the others, and on the chart, at the top, when the chart holds the cards. Drag it by its header and resize it from its corner, and the console remembers where you put it. It comes up once the console has an answer about the notices, and it is not shown while the notices source is off."));
c.push(P("**To close the card**, click the × in its header. A pill reading NOTICES stands in its place, with the number of notices listed and how many of them are NEW, and a click on the pill brings the card back. A closed card stays closed when the page is reloaded. Closing it stops nothing: the console goes on reading the notices and matching them to her plan, and a notice that comes onto the list during a run is still said (4.7.3)."));
c.push(P("**The `NTM` button** beside the chart shows and hides the card as well, so the card can always be found. The button is lit while the card is up, its edge is amber while a listed notice is NEW, and it is dim while there is nothing to show. That is before the console has answered, or with the notices source off, and a press then says which. In the controls window, a press on `NTM` while the card is up but lying under another card brings it to the front (15.3.1)."));
c.push(P("A survey's time is its own window, from its start time if it has one, as Punch Out reads the water. While a run is under way, every window starts now, so nothing she is already in drops off the list."));
c.push(H3("4.7.1  Reading a notice"));
c.push(P("**Each row** says what the notice is, where it lies from the plan (inside a survey, over her route, on it, or how far from it), a short summary, the waterway and the dates. It also carries a link to its source, the district's Local Notice to Mariners on navcen.uscg.gov, opened in a new tab. The summary is the console's own, the first sentence or two of the notice cut at 200 characters, so read the source before you rely on the detail."));
c.push(P("Six rows are shown, NEW ones first and then the nearest, and SHOW ALL lists the rest. The MSI MAP link opens NAVCEN's map of every notice. A link opens from whichever window you click it in."));
c.push(H3("4.7.2  Where the notices come from"));
c.push(P("**Where it comes from.** The console reads the data behind NAVCEN's MSI map, every district's notices: hazards to navigation, safety zones, naval and autonomous-vessel operations, marine construction and events, bridges, aid discrepancies and changes, and the rest. An aid reported back on station is not listed."));
c.push(P("NAVCEN rewrites the data every 15 minutes. While a run is under way the console reads it again when its copy is more than 15 minutes old, and otherwise once an hour. The card asks every 5 minutes, and its last line says how old the read is. READ NOW asks for a read at once."));
c.push(P("A read that fails is tried again after 1, 2 and 4 minutes, then every 8, and the last line says why. Meanwhile the last good read stays on the list, and so do the notices of any one file that could not be read."));
c.push(H3("4.7.3  New notices"));
c.push(P("NEW. A notice NAVCEN created in the last day, or that this console first saw in the last day, is marked NEW. While a run is under way, a notice that comes onto the list (published while she is out, or reached because the plan changed) is said at once: a note beginning NOTICE TO MARINERS, kept in the history and the alerts card's Recent list, and an entry in the session record. Each notice is said once in a session."));
c.push(NOTE("A LIST, NOT A KEEP-OUT", "Nothing on this list changes the keep-out model, the route or the guard. The planner does not avoid a safety zone or a hazard listed here, so read the notice and plan round it yourself. With no Internet connection the list stays as it was last read, and says how old that is."));

c.push(H2("4.8  The Navigation card"));
c.push(P("The NAVIGATION card is how she is moving: her speed and course over the ground, her heading, her rudder angle, her attitude and the set."));
c.push(FIG("navigation-card.png", "The NAVIGATION card.", { maxIn: 2.4 }));
c.push(TBL(["Row", "Reads"], [
  ["`SOG`", "Speed over ground"],
  ["`HDG` / `COG`", "Heading, and course actually made good. They differ by the crab angle when wind or sea sets the vessel off its bow line."],
  ["`RUDDER`", "Rudder angle in whole degrees and the side it is put over to: `12° stbd`, `3° port`, or `0°` amidships. In the simulator it is the share of her turn rate in use, of the rudder limit in the vessel file. Full rudder is her turning as fast as she can, and no shipped file's limit has been measured. It reads `--` for a vessel whose file gives no limit and on a link that reports no angle."],
  ["`PITCH` / `ROLL`", "Attitude, in degrees, bow up and starboard down positive. In the simulator both follow the sea state, so head seas pitch her most and beam seas roll her most."],
  ["`SET / CRAB`", "The total drift acting on her, wind leeway and stream together, with the direction it sets her toward, and her crab angle. See 7.4.1"],
], [1900, 7460]));
c.push(P("**The card is one of the console's cards.** Drag it by its header, and the console remembers where you put it. The × in its header closes it, and the `NAV` button beside the chart shows and hides it. A closed card stays closed when the page is reloaded."));
c.push(P("**Where the card lives.** While the controls window is open the card stays on the chart with the vessel-status card, so the chart window alone says how she is moving. `TO CONTROLS` in its header sends it to the controls window with the other cards, and `ON CHART` there brings it back. The card is in one place at a time, and the choice is kept. With no controls window open it is on the chart whatever was chosen."));
c.push(H2("4.9  The Engineering card"));
c.push(P("The ENGINEERING card is her energy and her propulsion: the fuel or battery she has, the shaft, the fuel the mission takes, and the speeds she is run at."));
c.push(FIG("engineering-card.png", "The ENGINEERING card on a diesel hull: the fuel pill, the shaft, the mission's fuel and the RTH point, then the speeds she is run at.", { maxIn: 2.8 }));
c.push(TBL(["Row", "Reads"], [
  ["`BATT` or `FUEL`", "Energy remaining. Which one appears depends on the vessel. Clicking the pill toggles the energy override, described below."],
  ["Shaft", "On a hull with a shaft only: the RPM ordered and her speed through the water. See 11.1.5"],
  ["Fuel", "PROJECTED FUEL for the rest of the mission, and what she will have left at its end (at home, when the run ends in an RTH), with the percentage of the tank. BATTERY on an electric hull. Hover for how each part was reckoned. See 4.3.2"],
  ["RTH point", "The level at which she must turn for home to arrive with the RTH reserve, and how far above it she is or, when the plan would bring her down to it, how far ahead. Under the energy override it reads NOT MONITORED. See 4.3.2"],
], [1900, 7460]));
c.push(P("**The energy override.** Clicking the pill toggles the energy override: the gauge reports full and, in the simulator, the drain/burn stops. The pill shows magenta while it is on."));
c.push(P("While it is on, the low-fuel monitor is off. No RTH point is watched, and there is no LOW FUEL alert and no automatic RTH (4.3.2). The card's Fuel and RTH point rows say so. It stays on until you click the pill again, through a Reset, a Spawn here, a change of vessel or port and a reconnect (each says it is still on), and the monitor watches again from the moment it goes off."));
c.push(P("The note that follows a click is the console's own answer. In a view-only window the click sends nothing and says why. A testing aid, applied in every mode, running or not, connected or not."));
c.push(P("**Speeds.** Under Speeds are the speeds she is run at. They are set here, and the survey speed can be set on the Survey card as well (9.1)."));
c.push(TBL(["Setting", "Sets"], [
  ["Survey kn", "The speed on a coverage line, in every survey of the plan. The Survey card has a field for the same setting: set either, and both show it"],
  ["Turn kn", "The speed in a turn between lines"],
  ["Transit kn", "The speed on the way out, a hop between regions, a Go-To, a drawn transit and the way home"],
  ["No-wake kn", "The speed for a zone that gives no number (no wake, headway, slow): her fastest whole knot at or under it. 5 kn unless set. See 6.2.2"],
  ["Harbor kn / Harbor m", "A speed near the ports of a passage, and how near. Harbor kn blank is off. See 6.2.2"],
], [1900, 7460]));
c.push(P("The three selectors are whole knots from the hull's own range, and the note under them says whether the knots are ordered over the ground or commanded through the water (11.1.3). A speed you select applies at once, during a run too (11.1.4)."));
c.push(P("**The card is one of the console's cards.** Drag it by its header, and the console remembers where you put it. The × in its header closes it, and the `ENG` button beside the chart shows and hides it. The button's edge says what the pill says while the card is closed: magenta under the energy override, amber when the gauge reads low and red when it reads critical."));
c.push(P("**Where the card lives.** As the Navigation card does (4.8), it stays on the chart with the vessel-status card while the controls window is open, until `TO CONTROLS` in its header sends it to the controls window. `ON CHART` there brings it back."));

// 5 ---------------------------------------------------------------------------
c.push(H1("5  Choosing the vessel"));
c.push(P("The console models a specific vessel, and almost everything downstream depends on which one: speeds, turn rate, how tight a turn a survey can ask for, how much energy is left, how deep the water must be before it is navigable, and how far off charted structures the vessel plans."));
c.push(P("Pick the active profile from the vessel selector in the top bar. The switch is only allowed when disarmed and with no run in progress."));
c.push(P("How fast she gains speed is the vessel's too. Every vessel shipped gains 1.5 kn a second, a figure not yet measured on any of them, and her file says so."));
c.push(NOTE("EFFECT ON THE KEEP-OUT MODEL", "Selecting a vessel changes the keep-out model. The minimum navigable depth is that vessel's own draft plus its under-keel clearance, so a deep-draft vessel is refused water that a shallow-draft vessel can cross. Never plan against one profile and run against another."));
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
c.push(P("**Every chart tab follows the switch**, whichever tab made it. Within a frame the others read the new hull, plan and guard for her, and say so. A Punch Out on their card was cut for the old hull, so it is thrown away, and Add to plan says so until you press Punch Out again."));

// 6 ---------------------------------------------------------------------------
c.push(H1("6  Chart awareness and the keep-out model"));
c.push(H2("6.1  Layers"));
c.push(TBL(["Toggle", "Shows"], [
  ["`CHRT`", "Charted features fetched for the operating area: shoreline, structures, depth areas, hazards and marks"],
  ["`NOGO`", "The keep-out overlay: everything commanded motion will refuse to cross. While it shows, the NOGO KEY names what each of its symbols is (below)"],
  ["`AREA`", "The survey-area boundary polygon"],
  ["`AIS`", "Nearby traffic, with an openable table"],
  ["`SRC`", "The chart's own title block and survey confidence"],
], [1400, 7960]));
c.push(P("**How NOGO is drawn.** The console's two rules are hatched, not washed. A keep-out is red lines leaning right (45 degrees) over a faint red wash. Water where a speed rule holds her slow (a state's shore band or a charted zone, 6.2.2) is amber lines leaning left (135 degrees) over a faint amber wash."));
c.push(P("The two textures can be told apart at a glance and without color, and where both apply you see a cross-hatch. Either one reads over any of the chart's own fills, where a second wash would only muddy the first."));
c.push(P("**The NOGO key** first sits at the bottom left of the chart. Drag it anywhere by its title, resize it by its corner, and fold it with its ▾ button. Its place and size are both kept."));
c.push(H3("6.1.1  Showing and hiding the chart layers"));
c.push(P("Each layer has its own button, and the console remembers them between sessions:"));
c.push(STEPS([
  "For the chart features or the keep-out overlay, press `CHRT` or `NOGO` on the command bar at the bottom of the chart, left of ARM. Press it again to hide the layer.",
  "For traffic or the chart's title block, press `AIS` or `SRC`: each opens its card (6.5, 6.3), and a second press closes it.",
  "For the survey-area boundary, press Show on the Survey tab's AREA row (9.3). While hidden, the boundary still clips the lines.",
  "With NOGO on, read the NOGO KEY to tell its symbols apart.",
]));
c.push(H3("6.1.2  When the chart cannot be read"));
c.push(NOTE("WHEN THE CHART CANNOT BE READ", "Where a chart exists but could not be read, nothing is routed, not even in a straight line. The command is refused with a message saying so, and the chart is read again every 30 seconds while she has a position fix (with no fix, press NOGO to read it now). Command again once the Nogo row no longer says so."));
c.push(P("When a command is refused because the chart could not be read:"));
c.push(STEPS([
  "Read the Nogo row and the chart-source card: they say what could not be read, with NOAA's fault in words.",
  "Wait. While she has a position fix, the console reads the chart again every 30 seconds by itself, and tries each query up to twelve times before it calls a layer failed.",
  ["With no position fix (no link, or a link that reports no position), nothing reads it again by itself. Press NOGO, which reads it at once round the place the failed read was for."],
  "When the Nogo row no longer says the chart could not be read, give the command again.",
]));
c.push(P("NOAA's chart service sometimes fails, whole or in part. Where no chart covers the water at any scale, commands still go direct with a warning. A route through water whose chart could not be read is refused too, apart from the boat's own first 100 m."));
c.push(P("While a read has failed, the earlier read's zones are not drawn or planned round. In their place, the NOGO row says that the chart over the boat could not be read, and it shows zones again once the chart is read. A read that arrives with some layers missing is used, and the earlier read's features are kept for those layers."));
c.push(NOTE("WHEN NOAA'S CHART SERVICE IS FAULTING", "NOAA's chart service sometimes answers a request with its own fault, 'Could not find service', when a service on its server is stopped or restarting. It can answer every other request that way for hours while it republishes its services. You need only wait."));
c.push(P("The console tries each query again, up to twelve times, before it calls a layer failed, so a read takes longer and usually arrives whole. What you may see meanwhile:"));
c.push(B("the Nogo row saying the chart could NOT be read, with NOAA's fault in words, and the read tried again every 30 seconds while she has a position fix;"));
c.push(B("the chart established with COVERAGE NOT READ for one chart band: the water that band would cover is unread (gray, refused by the planners) until the next read;"));
c.push(B("the chart-source card saying the service did not answer, asked again every 30 seconds."));
c.push(P("A Go-To refused for unread water can be commanded again once the row no longer says so."));
c.push(H3("6.1.3  Taking her through a lock"));
c.push(P("A lock's gates are keep-outs, so no route runs through a lock by itself. Each stage of a transit is taken only on your word. To take her through:"));
c.push(STEPS([
  "Command a Go-To to a point beyond the lock. Where a lock lies between the boat and the point, the refusal comes with an offer on the alerts card: TRANSIT THE LOCK.",
  ["It is not offered for a refusal about depth, nor for a way that passes beside the lock.", "NO declines the offer."],
  "Press TRANSIT THE LOCK. She goes to hold 60 m short of the near gate. The way on from beyond the far gate is planned first.",
  "Call the lock yourself.",
  "When the near gate is open, press GATE OPEN - GO IN. She goes in slowly along the chamber's axis and holds in the chamber.",
  ["Only the near gate is taken out of the keep-out model for this; the closed far gate stays a wall."],
  "When the far gate is open, press FAR GATE OPEN - GO ON. She goes out slowly and on to the point.",
  ["The far gate is taken out and the near one put back. Once she is past the far gate, the gates are keep-outs again."],
  "To end the transit at any stage, press CANCEL TRANSIT. If she is on her way at a gate, she is held first.",
]));
c.push(NOTE("LOCKS: WHAT ENDS A TRANSIT", "Any other command (Stop, Pause, Hold, E-STOP, a Go-To, Return-to-Home, an Upload or a passage) ends the transit, and the gates come back unless she is inside the lock. STOP, HOLD and the RC are where they always are."));
c.push(P("The transit's own points are taken exactly or not at all. A hold point that the planner would move is refused, and she is never run to it through a waived gate. The end-of-plan Return-to-Home does not chain from its holds."));
c.push(P("A reload of the page ends a transit. A boat found inside a lock is offered GO ON from where she is (a refused Go-To beyond the gate shows it)."));
c.push(H3("6.1.4  While the link is lost"));
c.push(NOTE("WHILE THE LINK IS LOST, NOTHING IS COMMANDED", "Twelve ticks without a frame from the vessel read as LINK LOST. The run is stopped, she is disarmed, and the failsafe is stated. Until a frame is seen again, ARM, Upload, Start, Go-To, Return-to-Home and Hold are refused with a message saying so. Stop, Pause, disarm and E-STOP are never refused."));
c.push(P("LINK RESTORED says where she stands. Check her, then ARM. Link loss is covered in full in 2.3 and 13.1."));
c.push(H2("6.2  What the keep-out model contains"));
c.push(P("The keep-out model is built automatically on the first position fix, and re-extracted as the vessel moves out of the area it was built for. It contains charted land and shoreline, along with docks, piers and other structures. Charted hazards (wrecks, obstructions and awash rocks) are in it at their real extent and not as single points. So is any water shallower than this vessel's floor, corrected for the live water level."));
c.push(P("Every commanded motion plans clear of it. Go-To and Return-to-Home route around it or refuse an unreachable target, and survey and search legs clip out of it. At Upload, the transit to the survey and every transit between lines are routed clear of it."));
c.push(P("Open water read whole is a model too, with nothing in it to keep out of. Routes are planned inside the water it read, the clearance guard watches the traffic over it (6.5.4), and the chart is read again as she moves, exactly as among keep-outs."));
c.push(P("A read that did not arrive whole is not counted as clear water, even when nothing in it is a keep-out. Such a read has a square that failed, a layer the model uses missing, or a band whose coverage could not be read. Nor is a model that built no keep-out from chart features that should be keep-outs. Either way, there is no model (6.2.1)."));
c.push(H3("6.2.1  Reading the Nogo row"));
c.push(P("The vessel-status card's Nogo row names which situation you are in. The situations are not interchangeable:"));
c.push(TBL(["Reads", "Means"], [
  ["`reading chart… 6 s`", "An extract is in progress. The seconds count up, so you can distinguish a chart service that has stopped answering from a slow one."],
  ["`334 zones · floor 2.9 m`", "Model built. The floor is this vessel's own, its draft plus its under-keel clearance from the vessel file (the DriX H-8: 2.0 + 0.9 m). Hover for a breakdown by kind: structures, shoreline, hazards, shallow water, land and marks."],
  ["`clear — none charted · floor 2.9 m`", "The chart was read whole, and nothing in it is a keep-out at the floor shown: this is open water. It is a model, as a zone count is. Routes are planned inside the water it read, the clearance guard watches the traffic, and the chart is read again as she moves. Hover the row to see how many chart features were read."],
  ["`nothing enforced · floor 2.9 m`, in amber", "Nothing in the model is a keep-out, and you have switched off at least one of Land / shore / docks, Water shallower than floor and Aids & hazards. By your choice, nothing of what is off is kept out of, so this is not open water. Hover the row to see what is off."],
  ["`· NOT re-read`, in amber, after either", "The chart round her could NOT be read again. The model shown is the earlier read's. It is kept while she is in the water it read, and the chart is read again every 30 seconds while she has a position fix. If she leaves that water first, the next read drops it and the row gives the reason."],
  ["`· DAMAGED`, in amber, after either", "A charted shape in this read has a corner that is not a position, or that lies far from the rest of the shape, so it could not be read whole. What could be read of each such shape is kept, and the chart draws it from those corners. Where a shape that keeps her out has a gap, a circle on the two corners beside the gap is kept out of too. The circle is drawn on the NOGO layer with a dashed edge, and the NOGO key names it. A launch grant (11.1.7) never covers such a circle. A shape with no corner that could be read is not in the model. Hover the row: its tip says how many shapes, how many of them are keep-outs, and where the first is. The water by a damaged keep-out is not known to be clear. Check the chart there by eye before she goes near it."],
  ["a reason, in amber", "There is no model. Where no chart covers the water, every route will be direct and unverified, so check the path by eye.\n\nWhere the chart could not be read (the chart service did not answer, or the area is not cached and the console is offline), nothing is routed, not even in a straight line. The console reads the chart again every 30 seconds while she has a position fix (with no fix, press NOGO). Command again once the row clears (13.4).\n\nWhere the chart was read but not whole, or its model is NOT trusted (6.2), every route goes direct and the clearance guard does not assess contacts. Press NOGO to read it again.\n\nHover the row: its tip says which case it is."],
], [2400, 6960]));
c.push(NOTE("CLEAR WATER AND NO CHART ARE DIFFERENT", "“Clear water” and “no chart” both show zero keep-outs, but they are opposite conditions. Only clear water is safe to plan against, and only clear water is a model the guard works over. The row is amber for the other."));
c.push(H4("Checking the model before you plan"));
c.push(P("On the vessel-status card:"));
c.push(STEPS([
  "Read the Nogo row. While it reads `reading chart… N s`, an extract is in progress, so wait. The seconds count up, so you can distinguish a service that has stopped answering from a slow one.",
  "If it shows a reason in amber, there is no model. Hover it. The tip says whether no chart has been read for this water (every route goes direct and unverified), the chart could NOT be read (nothing is routed until it is), or it was read but not whole (every route goes direct and the guard does not assess). Do not plan against it. Command again once the row reads a zone count or `clear — none charted`.",
  "If it reads a zone count, check the floor: this vessel's draft plus her under-keel clearance, or your Min depth where that is deeper. Hover the row to see which, and for a breakdown by kind.",
  "If it reads `clear — none charted`, the chart was read whole and there is nothing to avoid here. If it reads `nothing enforced`, you have switched a class of keep-outs off. Switch it back on before you plan, unless you mean to work without it.",
  "If it shows NOT re-read, the model is the earlier read's, so plan only inside the water it read.",
  "If it shows DAMAGED, a charted shape could not be read whole. Hover the row for where the first is, and check that water on the chart by eye before you plan near it.",
  "If it shows +N SEABED, or says the seabed was NOT checked, check the water round any floats by eye (below).",
]));
c.push(H4("Pontoons and +N SEABED"));
c.push(P("Pontoons, the floats you tie up to off a pier, are docks. NOAA's vector service publishes no layer for them, but its chart cells (the same charts, read whole) carry them, and the console reads its chart from the cells. Each pontoon is kept clear and drawn like a pier, under the same Land / shore / docks toggle."));
c.push(P("+N SEABED, on the row after the zone count, means the console found N floats that the chart carries but the chart data it read leaves out, and has made each one a keep-out. Without that, survey lines and transits would run straight across them. The chart's seabed is cut round every float, so the console finds the floats as holes in the charted seabed and keeps their exact charted shape."));
c.push(P("A pontoon charted as an area fills its own hole in the seabed, so the row is usually absent. Where it does appear, the chart holds something the console still does not, so check that water by eye. Turn on NOGO to see the floats. They are filled like every structure and outlined in orange dashes, so you can tell them from the structures NOAA publishes. They follow the Land / shore / docks toggle, and hovering the row gives their sizes."));
c.push(P("If the row says the seabed was NOT checked, the chart data for this area arrived incomplete. Command the plan again once it has re-fetched, and check the water round any floats by eye until then."));
c.push(P("The chart picture (CHRT) still comes from NOAA's older service and is blank while that service is down. The keep-outs do not depend on it."));
c.push(H4("What the tooltip adds"));
c.push(P("The floor on the row is the one in force: this vessel's own (her draft plus her under-keel clearance) or your Min depth where that is deeper. The tooltip says which."));
c.push(P("A charted wreck, obstruction or awash rock whose charted sounding clears that floor by a margin at the live water level is passed over, whether the chart draws it as a point or as an area. It is left out of the keep-out model, so she goes over it rather than round it, and a survey line across it is not cut. It is still drawn on the chart, and the tooltip counts it: `Passed over: 3 charted hazards`."));
c.push(P("A hazard with no charted sounding is unknown and stays a keep-out: a point keeps its full berth and an area its whole charted extent. A hazard whose sounding the chart calls doubtful stays one too, and so does one the chart says is always dry, shows at high water or floats. A hazard charted as a line stays a keep-out whatever depth is charted over it, and so does the area of an offshore platform, an aquaculture site or a fishing facility."));
c.push(P("The sounding is corrected for the live water level, so a hazard passed over at high water may be a keep-out again as the tide falls. An area passed over keeps its chart symbol and loses its keep-out's red hatching, and gets the hatching back when it is a keep-out again."));
c.push(P("A structure read from the chart image is kept out as a filled shape, so the water between a marina's floats is refused too. CHART IMAGE: NOT COMPARED HERE YET means the chart picture has not been read over this water. It is read over each commanded plan's water just before the route is built, in pieces along the way where one reading cannot hold it all (9.5.4). The Nogo row says how many of the stretches asked for were not read."));
c.push(H3("6.2.2  Speed zones: where the law sets her speed"));
c.push(P("A speed zone is water where a rule limits speed, such as a no-wake zone, a regulated area with a limit or a manatee zone. The console reads them from the chart (a restricted area whose text gives a speed, and the Kittery, Maine regulated area off the Naval Shipyard, 33 CFR 165.101, 5 mph) and from the states that publish them: Florida, North Carolina, Maryland and DC. New Hampshire, Maine and Massachusetts publish none. Their rules are stated as distances and channels, and the console applies all three states' rules (below)."));
c.push(P("**On the chart** each zone that binds her is hatched amber and shows its rule, “5 kn” or “no wake”. The hatching (lines leaning left over a faint wash) is the one symbol for all water where a speed rule holds her slow, the shore bands included. A zone that does not bind this hull is not drawn at all, as with the right whale areas, which bind vessels 65 ft and over. When she is in such a zone, a note says once that it does not bind her and that her speed is unchanged."));
c.push(H4("How she is slowed"));
c.push(P("**Under way** the console holds her to the zone's speed on its own. It slows her before she reaches the zone, far enough ahead that she is at the zone's speed on its edge. It holds that speed until she is clear of the zone by her own length, then gives her commanded speed back."));
c.push(P("A banner says when a zone takes her speed and when it lets go, and the Mission Status card's FOR row names the zone while it holds her. If her route turns away from a zone she was slowing for, the banner says the zone is no longer on her way."));
c.push(P("**Which speed.** A limit in knots takes her fastest speed at or under it, and a no-wake zone that gives its speed (“5 knot no wake”, “No wake - 5 MPH”) is that limit. No wake, headway, idle, slow and “speed restricted” with no number are flown at the NO-WAKE KN set on the Engineering card (4.9; 5 kn unless you set it, and saved with the plan). She runs at her fastest speed at or under it, and under a law's own cap where the law has one (Massachusetts' 6 mph)."));
c.push(P("The banner names the No-wake speed when it is what holds her. If even her slowest speed is over the limit or the No-wake speed, the banner says so. A zone never speeds her up."));
c.push(P("**What comes before a zone.** The guard's slow-down and hold, a drift-in and an escape keep control of the throttle, because avoiding a collision comes before a speed limit."));
c.push(P("If the clearance guard has just moved her when a zone lets go, the banner says she is not back to the plan's speed yet, and why. Raising her within a couple of seconds of a deviation would mean flying a turn that was verified at the slower speed, so the governor holds the raise until the guard has read the water again."));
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
c.push(P("Both states define headway speed as the slowest speed that keeps steerage way. The console flies it at the Engineering card's No-wake kn (5 kn unless set, 4.9), so set No-wake kn to her slowest speed to follow that definition."));
c.push(P("The console measures the distance from the chart's own shore, and takes which state's water she is in from the US Census state boundaries. The two states meet in the middle of the Piscataqua."));
c.push(H4("Massachusetts"));
c.push(P("She is held to headway speed (six miles per hour at most) within 150 ft of a marina, a boat launch or a float, in every channel, and under bridges (323 CMR 2.07(3)). On the chart a marina is a harbor facility or small-craft facility, a launch is a ramp or slipway, and a float is a floating dock. A channel is a fairway or dredged area, except one named as an anchorage."));
c.push(P("The law lets a channel post a higher speed, but the chart cannot say which channels do, so every charted channel holds her to headway, including Boston's main channels and the Cape Cod Canal. Plan transit times with that in mind."));
c.push(P("**Massachusetts defines headway the same way:** the slowest speed that keeps steerage way, six miles per hour at most. The console flies it at the No-wake kn, under that cap, so set No-wake kn to her slowest speed to follow the definition there too."));
c.push(H4("The state rules on the chart, and their limits"));
c.push(P("**On the chart** each state's shore or facility band is hatched amber in its own water (the speed rules' texture: lines leaning left over a faint wash), with a solid amber line at the rule's distance. The exempt channel is left clear. Massachusetts' channels and bridges are drawn as amber dashed areas marked “headway speed”, hatched the same."));
c.push(NOTE("WHAT THE SHORE RULES DO NOT COVER", "The chart does not say where swimmers, rafts, swimming areas, mooring fields, Maine's marinas or approved anchorages are, or where other vessels, bends and blind turns are. You must apply those rules yourself."));
c.push(P("If a state's boundary could not be read, the console applies that state's rules wherever the water could be that state's, so water that could be either of two states gets both states' rules. A chart area read before the console knew ramp and marina categories has none until it is read again, within a week."));
c.push(NOTE("A STATE'S CONDITIONS ARE APPLIED ALL THE TIME", "A zone that applies only during flooding, on weekends, at night or in one season is held at all times, at the strictest of its rules. The console has no data on floods or holidays. The zone's text keeps the condition, so you can read what the law says."));
c.push(P("**A slow state service never holds the chart.** The states' zones are asked for together, and the console waits six seconds at most for them. A tile that has not arrived by then is read behind the chart and served with the next chart read, and the chart answer's source report says it is still being read."));
c.push(H4("The plan's harbor speed"));
c.push(P("**Harbor kn**, on the Engineering card (4.9), holds her to a speed near the ports of a passage while she sails it or its way home. Blank, the default, is off, and a plan saved before it reads as off. **Harbor m** is how near: 1000 m unless you set it. Both are saved with the plan. For Harbor kn, 5 kn is a fair start."));
c.push(P("**Which ports.** A ring of Harbor m is set round the passage's departure (her position when the passage was planned), each fuel stop and its arrival. On a way home along the passage, the rings are round its fuel stops and home, never where it started, which is often open water. The rings stand only while the passage or its way home is being sailed. A Go-To, an RTH or a survey through one is not slowed by it."));
c.push(P("**She is slowed as she is for a zone:** before the ring, held inside it, and given her speed back when she is clear of it by her own length. A ring never speeds her up, and where Harbor kn is under her slowest speed she runs her slowest. The banner and the Mission Status card's FOR row say HARBOR SPEED, not SPEED ZONE. The chart draws each ring as a pale blue dashed circle, not hatched, labeled with its speed (“harbor 5 kn”)."));
c.push(P("**The passage's plan allows for it.** The fuel check charges the miles inside the rings at whichever speed burns more a mile, and the tide each section is planned at allows for the slower minutes inside them."));
c.push(H2("6.3  Survey confidence — the SRC card"));
c.push(P("The SRC card is the chart's answer to a paper chart's title block. It shows which cell you are in, its scale band, the depth datum and the live correction being applied. It also shows what a printed title block cannot give you: the zone of confidence under the vessel right now, with the survey dates behind it, re-evaluated as the vessel moves. Poor confidence classes are flagged amber as you enter them."));
c.push(NOTE("UNITS", "The rendered chart image prints soundings in feet. Everything the console computes, logs and displays (the depth floor, corrected depths and the keep-out model) is in meters. The card states both. This is a property of the chart service, not an error."));
c.push(H3("6.3.1  Checking the chart under the boat"));
c.push(P("Press `SRC` to open the chart-source card, then:"));
c.push(STEPS([
  "Find the cell marked with a bullet and named underneath in words. It is the one the vessel is in, the sheet you are bound to navigate by.",
  "Read the zone of confidence under the vessel and the survey dates behind it. A poor confidence class is flagged amber as you enter it.",
  "Read the rest of the list: every chart in view, with its usage band. The cells your lines will run over may differ from the one you are floating on.",
  "Check the depth datum and the live correction being applied (7.1, 7.2).",
  "If the card says the vessel is inside none of the listed cells, or that NOAA or the Corps did not answer, read 6.3.2 and 6.3.3.",
]));
c.push(P("**Every chart in view is listed**, one per line, broadest scale first, with its usage band spelled out beside it. The cell the vessel is in is marked with a bullet and named underneath in words. A survey routinely spans several cells, and the sheet you are floating on says nothing about the scale, survey dates or currency of the ones your lines are about to run over."));
c.push(P("Where several charts of different scales overlap the same water, the one named as the vessel's is the largest-scale cell covering it, which is the sheet you are bound to navigate by. The card also says how many charts cover the vessel in total. If the vessel is inside none of the listed cells, the card reports that and does not name a neighboring cell."));
c.push(H3("6.3.2  The Corps' river charts"));
c.push(P("On the inland rivers the console also reads the US Army Corps of Engineers' river charts (cells named U37...). The card lists them with the usage River and gives each one's river and reach as its title. Their depths take no water-level correction (7.1)."));
c.push(P("Where a river chart and NOAA's charts cover the same water, NOAA's harbor and berthing charts are used, and the river chart is used ahead of NOAA's approach chart and every coarser one. If the Corps' charts cannot be read, the card says the Corps did not answer, and the water they would chart is left unread: it is never filled in from NOAA's coarser chart."));
c.push(H3("6.3.3  When NOAA does not answer whole"));
c.push(P("**If the card says NOAA did not answer whole**, the chart service failed part of its read for the water you are in: the chart cells or the zones of confidence. The card shows what did arrive and asks again every 30 seconds by itself. You need do nothing."));
c.push(P("A failure answered as no chart at all (the service offline, or not answering) is shown and asked again the same way. It is never kept as 'no ENC coverage here' for as long as the boat stays in that water."));
c.push(H3("6.3.4  Where no NOAA chart covers the water"));
c.push(P("**NOAA's chart always comes first.** Wherever a NOAA ENC covers the water, at any scale, the console uses it. Only where none does, and the water lies in the Netherlands or Germany, does it read that country's own Inland ENC: charts of rivers, canals, estuaries and the tidal waters behind the coast, made for inland vessels and published free by the agency that runs the waterways. Where the water is Norway's, it reads depth data in place of a chart, described at the end of this section. Anywhere else abroad there is no chart, and 13.4 applies."));
c.push(P("NOAA's own list also carries ENCs of some foreign water, made by the US National Geospatial-Intelligence Agency: Haiti, Palau, Micronesia, the Marshall Islands, and parts of Guatemala and the Bahamas. Those are NOAA ENCs like any other, and nothing in this section applies to them."));
c.push(NOTE("NOT A NOAA ENC", "A chart from another country's agency is marked NOT A NOAA ENC, with the country, in the chart's corner, on the NOGO row, on the SRC card and in the banner that says the chart is read. The session record names it too. It is issued and corrected by that agency, on its own terms, and NOAA stands behind none of it."));
c.push(P("What is different on such a chart:"));
c.push(B("**The picture.** NOAA's chart picture is blank there, so the console draws the chart itself from the data it read. Depths are filled from green (dries) through dark to pale blue (deep), land is solid, and soundings are numbers in meters. Water for which the chart gives no depth is gray. It draws only the box it has read, round her and round a route. Past the edge of that box the screen is blank, and that blank is water not yet read, not clear water."));
c.push(B("**The marks.** The buoyage is the other way round from the United States: a channel's port-hand marks are red and its starboard-hand marks green. The console draws them that way and passes each on its proper side."));
c.push(B("**The depths.** No US tide station's level is added, and neither is one you type. Depths charted below a low water are read as charted. Where a depth is charted below a mean level (a canal's normal level, or a closed estuary's), the console takes 0.5 m off it before it judges it. The 0.5 m is an allowance, not a measurement. The SRC card's Datum and Correction rows say which applies."));
c.push(B("**The chart image check** (9.5.4) does not run, because there is no NOAA picture to compare. The NOGO row's tooltip says `not compared`."));
c.push(P("**Water with no depth charted is refused.** Most of the Dutch inland chart gives no depth for its canals and rivers, only their shape. The console shows that water in gray and will not route her through it. The Dutch tidal charts (the Wadden Sea and Zeeland) and the German waterways give depths."));
c.push(P("**The first read takes a while.** The agencies publish their charts in sets, up to 48 MB each, and the console fetches the one it needs the first time she is in its water, then keeps it. While one is still on its way, the console may say that it got no answer to its chart read. Nothing is routed, and it asks again by itself every 30 seconds until the chart is there. It asks once a day whether a newer issue is out. With no answer, it uses the copy kept and says OLD CHART. With no copy, the water is unread and routes through it are refused, as for NOAA's."));
c.push(P("**Norway: depth data, not a chart.** Norway sells its ENCs. Its mapping authority gives away the depth data they are drawn from, for the coast, Jan Mayen and Svalbard, and its coastal agency gives away the marks. Where no NOAA chart covers that water the console reads both and builds its keep-outs from them as it does from a chart. The corner then says NOT A NOAA ENC, Norway, depth data only, and everything above applies, with these differences:"));
c.push(NOTE("NOT FOR NAVIGATION", "The mapping authority does not approve this data for navigation. It holds no bridges, overhead lines, cables, wrecks or channels. The console cannot show one or keep her clear of it, and it judges no air draft there. Check the whole of every route against Norway's own chart before you send her.", "FFF4E5"));
c.push(B("**What it holds:** depth areas and soundings, land, drying ground, rocks and shoals, danger areas, quays and breakwaters, buoys, beacons and lights."));
c.push(B("**Its depths** are below the Norwegian chart datum, about the lowest tide, and are read as given. A shoal or a rock with no depth given is kept clear of whatever she draws."));
c.push(B("**Where the data stops** (at a lake, a river, or another country's water), the water is unsurveyed. It is shown in gray, and she is not sent through it."));
c.push(B("**The first read** of each square of water, a quarter of a degree on a side, fetches up to about 140 MB and can take two minutes. The console keeps the square and asks for it again after a week. With no answer it reads the copy kept and says OLD CHART."));
c.push(P("The Corps' river charts (6.3.2) are a US agency's and are not marked so."));
c.push(H2("6.4  Keeping right in channels"));
c.push(P("Every transit keeps to the starboard side of any channel she runs along, for the way she is going, about a quarter of the channel's width in from its starboard edge. So the middle of the channel always stays to port and opposing traffic passes port to port. A transit here is a Go-To, a Return-to-Home, a drawn transit line, the way out to a survey and the leg into each later one, and every section of a long passage."));
c.push(P("A channel is any water she should keep right in: a channel the chart draws (a fairway or a dredged area), a channel the buoys mark, narrow water between two banks, and a natural channel, meaning a river or a pass with a bank on each hand that nothing marks (6.4.4). A route that runs beside a charted channel is first brought into it (Channel first, 6.4.5)."));
c.push(P("The banner says where a plan kept right, and in what kind of channel (6.4.12). Survey lines, the turns between them and the hops that join them are never offset, because they are survey work, not a transit."));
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
c.push(P("Where the chart draws a fairway or dredged area she is proceeding along, the route rides three quarters of the way across it, whatever the buoys or the banks would make of that water. It holds that line to the channel's end and eases off past it."));
c.push(P("Where her route ends in the channel, she leaves the lane inside it. Where her route comes in outside the channel's starboard edge, she eases in to the line inside the channel. She eases off at the end because a line held past it can be dangerous. One held past the end would take her through the south half of the Memorial Bridge's lift span."));
c.push(P("Where the chart draws no channel, buoy pairs and then narrow unmarked water make the lane."));
c.push(H4("Between single marks"));
c.push(P("Where single marks buoy a channel the chart does not draw, she rides the starboard side of the water between them (three quarters of the way across, between the banks and the lines of marks), so the two directions pass port to port. A buoy kept to starboard is still passed close. Any other mark on her starboard hand (a beacon, an unnumbered buoy) is given a wider berth and never crossed."));
c.push(P("A pier's head or a point of the shore between her route and that lane is passed on the side the shortest route passed it, at the lane's own clearance. A rock or an islet in open water, or two buoys a few tens of meters apart, make no channel, and no lane is laid for them (a buoy among them kept to starboard is still passed close)."));
c.push(P("This lane is not laid into a local charted restricted area (a shipyard's waterfront, a security zone) wherever she is outside it. The chart's own channel and the buoy-pair lane are laid there as usual, and restricted areas are otherwise advisory unless you enforce them."));
c.push(H3("6.4.2  Buoys and marks"));
c.push(P("A mark is passed on its proper hand, at a berth that depends on what it is and what it marks."));
c.push(H4("Single marks: red right returning"));
c.push(P("**Single marks** count too: red right returning. A buoy kept to starboard is passed close (10 m, or twice the buffer, or just outside the guard's standoff in a set). One kept to port is passed at a wider berth, a beacon never close. A mark the route had on its wrong hand is crossed to its proper side."));
c.push(P("A mark that is not hers is left alone, neither passed close nor counted. That means a junction mark, one in a channel crossing her route or one she leaves or joins beyond, one across land, or one with no numbered neighbor of its hand."));
c.push(P("A mark too near the start or end of her route to be moved for is not moved. Where it lies beside her berth or her destination (no further along than 1.5 times its distance off), it is not counted either. One further along is counted, and so is one at a waypoint of a drawn transit, so a transit with a waypoint beside a buoy on its wrong hand says so. A transit up a channel and back counts each mark once each way."));
c.push(H4("Safe-water and special-purpose buoys"));
c.push(P("**Buoys are read for what they mark.** A safe-water buoy (red and white, also called a fairway or mid-channel buoy) marks the middle of a safe passage, with water all round it. The other buoys mark a channel's edge, a danger, a rule or a place to tie up."));
c.push(P("Where a buoyed channel is about a safe-water buoy, the route keeps it close on her port side whichever way she runs, so boats going each way pass port to port. A safe-water beacon, which stands on a structure, is passed at a port buoy's berth. The same holds for one on a recommended track's line."));
c.push(P("In a charted channel, buoyed or not, the chart's lane places her, and the mark is still kept to port (6.4.7). Where that lane already leaves it to port, she passes it where the lane runs and it is not counted. Where the lane would leave it to starboard, the lane gives way and she passes it as in a buoyed channel. In open water or with land between, it is left alone. It is never treated as the edge of a channel."));
c.push(P("The banner and the Intent card say \"1 safe-water mark kept to port\", and say so if one was NOT kept to port. Look at that one on the chart before you send her."));
c.push(P("A special-purpose buoy (yellow) may mark a rule the route does not read, such as a speed limit, a no-entry or swim area, or a cable. The Intent card therefore warns of those within 200 m of the route, naming the nearest five. Check the chart for what each marks."));
c.push(H4("Offshore buoys"));
c.push(P("**Offshore buoys are kept off their dangers, not followed.** A lone buoy marks a danger beside it rather than a channel to run down. Such a buoy, like Oak Rock Buoy 2 and Thacher Island Buoy 1 off Rockport, has no channel about it, and its direction of buoyage cannot be read from a channel's own numbering."));
c.push(P("The route keeps each such buoy between the boat and the charted danger beside it (a rock, a shoal below your depth floor, the shore), on whichever side that puts it. It passes it at least a buoy's berth off (30 m at the DriX's 5 m buffer), even where the route already passes on its safe side, and never lays a lane between two of them. If the water there will not give her that berth, the banner says the mark was passed inside it."));
c.push(P("The banner counts them apart from the channel marks (\"2 offshore marks kept between her and their dangers\") and says so if one could NOT be kept off its danger. Look at that one on the chart before you send her. A buoy among a channel's numbered marks is a channel buoy and is handled as one."));
c.push(H4("Watch circles"));
c.push(P("**Buoys are passed outside their watch circles.** A buoy swings on its chain and can lie anywhere within its watch circle. A Go-To, an RTH or a transit is planned with each buoy as a circle whose radius is the charted depth there, and the route passes outside it. A buoy she keeps close is passed a close pass's distance from the circle's edge."));
c.push(P("A mooring buoy's circle includes the boat that swings on it. Beacons, and buoys where the chart gives no depth, are passed as points."));
c.push(P("The Intent card says how many buoys near the route were passed outside their circles. It warns, by name, of any passed at the usual distance, and why: the circle would have closed water she could use (a narrow gate between a red and a green buoy, or the water between a buoy and the shore), or the buoy lies near her start or her end."));
c.push(P("It warns of any buoy the route passes inside its circle, and of buoys near the route with no charted depth. Where no way outside the circles was found, or the way outside them passed a buoy on its other side, it says the route was planned with every buoy a point: check that route against the chart before you send her."));
c.push(H3("6.4.3  A rock in a buoyed channel"));
c.push(P("**A rock in that channel is passed, not followed.** A rock means any charted rock, wreck or obstruction, shoal patch or small islet no more than 150 m across, with water all round it and no channel mark within 50 m of it. It is not the channel's edge, so she holds her lane past it."));
c.push(P("Where the lane would take her nearer a rock than CHANNEL ROCKS allows, and nearer than her route without the lane passes it, she passes it wide, on whichever side is the smaller move the water allows. Where her route without the lane already passes it closer than that, the lane comes back onto that route past it rather than be given up."));
c.push(P("A pile, a dolphin, a bridge pylon, a hulk, a pier or a float is not a rock but the bank, and so is a buoy or a beacon that is not a channel mark. A channel mark is passed as a mark. The one exception: a fish weir or other structure the chart gives only as an obstruction, with nothing to say what it is, cannot be told from a rock, and is passed as one, on either side."));
c.push(H4("The Channel rocks setting"));
c.push(P("**Channel rocks**, under the Path planning card's ROUTE RULES, says how wide. Land (the default) passes a rock at the lane's own clearance from a bank, which is twice the buffer and two meters, or more (12 m at a 5 m buffer). Shoal takes it as a shallow point of the sea bottom and passes it at the buffer (the guard's standoff in a set) and two meters, or half the buffer where that is more (7.5 m at a 5 m buffer)."));
c.push(P("The setting is there for trying both. It changes no keep-out and re-plans nothing already planned (only the LINES table's transit and RTH rows follow it). The next Go-To, RTH, transit, survey approach or leg into a later survey is planned with it, and a fresh page starts on Land."));
c.push(P("It is the floor of this lane only, between single marks. In a natural channel the berth is 50 m (6.4.4), or this floor where a strong set makes it the greater. In a charted channel, between buoy pairs or in unmarked narrow water, a rock is passed at the ordinary keep-clear, whichever is chosen."));
c.push(H3("6.4.4  Natural channels"));
c.push(P("A river, a gut or a pass between islands is a channel whether or not anything marks it. Where her route runs along water with a bank on each hand, no more than 500 m apart (whatever your buffer, and whatever standoff the set gives her), for at least three times that width and at least 300 m, she rides three quarters of the way across it. A bank is the shore, a pier, or shoal water below your depth floor."));
c.push(P("That is to starboard of the middle for the way she is going, as between single marks. Up a river and back down it she rides opposite sides. With Natural channels Off she keeps right only where the chart draws a channel, buoys mark one, or the water is under about 150 m wide. Up a river 400 m wide she then runs wherever the search draws her, often down its middle or its port side."));
c.push(P("She is only ever moved to starboard. A route already right of that line is left where the search put it. One bank with open water on the other hand is no channel, nor is a gap between two islands she passes straight through, nor wider water. Water under about 150 m wide keeps its narrow-water lane, with Natural channels on or off (that width is measured inside your buffer, so it is a few meters more from bank to bank)."));
c.push(H4("A charted channel through part of a river"));
c.push(P("**A charted channel through part of a river governs there.** Where she is in a charted fairway or dredged area she rides that channel's line, three quarters of the way across it, and the river's line takes over where the charted channel ends."));
c.push(P("Beside a charted channel she is not in, she keeps the river's line, but never in that channel's port half. Where the river's line would fall there, she rides the charted channel's own line instead. Easing onto or off that line, she slants across the water between, so a route that ends on a charted channel's port side comes off the river's line through that half."));
c.push(H4("Buoyed reaches and river charts"));
c.push(P("A buoyed channel keeps its own lane, and a channel of the Corps' river charts is handled by deep water first (6.4.10). A natural channel never costs her a buoyed one. Between the marks, from about 300 m inside the first and the last mark, the lane is unchanged."));
c.push(P("At the two ends of a buoyed reach she comes to the marks' lane from the river's line instead of from her own route, and the berth of a rock just outside the reach carries a little way into it, toward the middle of the marked channel and never past it."));
c.push(H4("Dangers in a natural channel get a wide berth"));
c.push(P("A rock, a wreck or an obstruction in a natural channel is passed, not followed (6.4.3), and it is given a wide berth: 50 m from its charted extent, the berth deep water first keeps off the same dangers. Between marks, the lane passes one at CHANNEL ROCKS' closer limit. Marks indicate that the water between them is navigable. In a natural channel, the chart's depths are the only evidence, and a chart is least reliable near a charted danger."));
c.push(P("She passes it on the side her lane already passes it, not on whichever is the shorter way round. A rock on her lane, or to starboard of it, she leaves to starboard. The lane comes toward her own route for it, toward the middle of the channel, and never takes her nearer the rock than that route would. Where her route already passes inside 50 m, the lane lets her go to it past the rock and brings her back to the right beyond."));
c.push(P("A rock her lane already leaves to port (one in the middle of the channel) she still leaves to port, 50 m off, and so keeps her side. That holds only where there are 50 m to the bank beyond it as well. Where there are not, she passes it on her own route's side. A rock the lane already clears by 50 m, on either side, changes nothing."));
c.push(H4("The bank, structures and buoys"));
c.push(P("**Everything else on her starboard hand has that berth too.** Between marks the lane stands a few meters inside the bank and passes a channel buoy close, because the marks indicate that the water is navigable. In a natural channel nothing does. So where the natural lane moves her, the bank and whatever stands off it (a pier, a pile, a bridge support, a jetty, an islet, a rock with a buoy beside it) is given the same 50 m. That berth is held on into a buoyed reach that adjoins the natural channel."));
c.push(P("The 50 m is asked of the route she will sail and not only of the lane's line. The line is laid a few meters further off. A lane that would still take her more than 3 m inside 50 m of something her route without it passes wider is laid again further off, or left out for that stretch. So a pier head or a pile can be passed as near as 47 m."));
c.push(P("In a natural channel under about 200 m wide she therefore rides nearer the middle than three quarters of the way across. Where her own route is already nearer the bank than 50 m, she is not moved at all. Where she rides a charted channel's own line, the chart marks the water as a channel and the lane's usual standoff applies."));
c.push(P("A lone buoy that marks a danger (offshore buoys, 6.4.2) keeps its whole berth in a natural channel (30 m at a 5 m buffer) and is never passed close as a channel buoy is. A buoy or beacon whose side cannot be read holds her inside its line for 1.5 km either side of it, so she does not ride beyond a buoy and then swing in to round it."));
c.push(H4("Three limits to know"));
c.push(P("**Short channels.** A natural channel under about 200 m wide is read as one only where it runs for about 600 m or more (680 m at a 10 m buffer), whatever three times its width comes to. A shorter one is not laned, and she sails her own route through it."));
c.push(P("**A rock beside another leg.** A rock that lies nearer another leg of the same route than the leg her lane runs on can cost her the lane there, and she sails her own route past it. A Go-To round the end of a breakwater, with a rock beside the leg beyond it, is one case. A buoyed reach has the same limit. The wider berth makes it likelier here."));
c.push(P("**A patch of the planner's own.** The 50 m is the lane's own. Where holding your standoff makes the planner replace a stretch of her route with a patch of its own (the banner then says PARTIAL), she sails the patch there. It can pass a few meters nearer a danger than the route she would sail with Natural channels off, beyond the natural channel as well as in it."));
c.push(P("On real charts in testing, in more than 600 plans, the most it came to was 6 m: a shoal patch passed 35 m off instead of 41, just beyond the water the lane had moved her in."));
c.push(H4("How it is checked, and what the banner says"));
c.push(P("Like every lane, it is judged on the route that will be flown: no buoy left on its wrong hand, no sharp new turn, and nothing passed closer than her own route passes it. Where one stretch of natural channel fails that, the lane is laid again without the stretch nearest the fault (within 1 km of it), keeping the others. Failing that, she keeps right as with Natural channels Off."));
c.push(P("The banner says \"right of center in the natural channel\", and the Intent card \"keeping right in the NATURAL channel - right of center between its banks\", adding \"and right of center in a charted channel through part of it\" where she rode one. To keep right only in charted and buoyed channels and narrow water, set Natural channels to Off under Route rules (the summary then ends \"natural channels off\"). A fresh page starts on Keep right."));
c.push(H3("6.4.5  Channel first"));
c.push(P("The route search on its own takes the shortest clear way and knows no channel, so its route can run beside a charted channel for kilometers and never enter it. One Go-To into Portland Harbor, planned that way, ran outside the charted fairway for 2.1 km, up to 264 m from it, and passed a green buoy on the fairway's edge 204 m on its wrong hand."));
c.push(P("Channel first brings a stretch of her route that runs beside a charted channel and along it into the channel: within 500 m of it, for 150 m or more, the channel no wider than 800 m. The stretch is eased in and out no steeper than one across for three along, and she then keeps right in it as in any charted channel."));
c.push(P("It is asked of a Go-To, an RTH, the way out to a survey and into each later one, every section of a long passage, and a leg of a drawn transit the planner has to bend round something (your own line stands wherever it is clear)."));
c.push(H4("Only where it is on her way"));
c.push(P("The channel is taken only where it is on her way. A meter outside charted water is priced as three inside it, the moved stretch must cost a fifth less than the one it replaces, and it may be no more than half again as long, or 1 km longer. So a route that crosses a channel, one that only passes its end, and one leaving it for a destination off to one side (drawing away from it by 4 degrees or more) are left as they were."));
c.push(P("Where a charted channel runs beside her on each hand, each is taken on its own, and she is never led out of one, across her own track and into the other. Where the two are too near each other to ease her into both, the one with more of her route beside it is taken and the other is left as routed (if the one taken is then itself given up, the other is asked again)."));
c.push(H4("Judged on the route she will sail"));
c.push(P("The leg is planned both ways, with the stretch brought into the channel and as the search found it. The channel is taken only where the route it comes to is in a charted channel for at least 50 m more than her own route would be, and is no worse than it."));
c.push(P("**A buoy outranks it:** it may leave no buoy on its wrong hand, or inside its berth, that her own route keeps. (A buoy beside the charted channel she is brought into is the chart's to answer for, as for any route up that channel: the chart first, then the buoys.) So does a danger: it may pass no rock, wreck or shore closer than the lane's own floor that her own route passes wider there."));
c.push(P("It may make no sharp turn that her own route does not make, take her through no more shallow water outside the channel than her own route does (50 m aside), and not run beyond the water the chart was read over."));
c.push(P("Where two or more stretches of one leg were brought in and one is at fault, only the stretch nearest the fault is given up, and the leg is planned again without it. For shallow water the fault is taken to lie where her own route does not go, so the stretch given up is the one that took her there."));
c.push(H4("What the banner and the Intent card say"));
c.push(P("The banner says what the route gained over the route she would sail with Channel first off (\"channel first: 4.01 km more of her route in the charted channel beside it, 116 m longer\"). The length is given only where it differs by 50 m or more. The Intent card says how far outside the channel she ran, and counts each stretch beside a charted channel that was left as routed, and why:"));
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
c.push(P("**Planning takes longer.** A leg with a stretch beside a charted channel is planned both ways (her own route and the route brought into the channel), so a long Go-To can take about twice as long to plan. One of 20 nm that planned in 12 seconds took 22 on a small laptop. Keeping right in natural channels adds to it where one is found. One plan in testing, 6.4 km through a harbor, took about 80 seconds with both rules on and 21 with both off."));
c.push(P("**Open water first is asked before it.** Where open water takes a long leg wide of a danger near a channel, the channel may no longer be beside her to be taken."));
c.push(P("**A channel with a rock or an islet in its middle** is left whole, as a danger, rather than taken in part. An islet elsewhere in a charted channel does not stop her being brought in where the lane can take her past it outside the clearance every lane keeps from a danger (your buffer or the guard's standoff, and a margin)."));
c.push(P("She then passes it at that clearance, which can be much nearer than the route beside the channel went: 25 m off in one test case, at a 14.7 m standoff, where that route passed 360 m off. The chart's channel is taken as good water. Look at the route before you send it."));
c.push(P("To plan without it, set Channel first to Off under Route rules (the rules' one-line summary then ends \"channel first off\"). A fresh page starts on First."));
c.push(H3("6.4.6  Joining an approach at its seaward end"));
c.push(P("A route that closes on a harbor's charted approach at an angle has no stretch beside it to bring in until it is nearly in. From 7 nm off Portland Head, a route left to the search would meet the deep-water route 2 to 4 nm from the entrance, where that route begins 5.7 nm out."));
c.push(P("So where the charted channels she arrives by lead to her destination, she is taken to the seaward end of that approach, lined up with it 250 m outside it, and up it on her starboard side. Those channels are fairways, dredged areas, recommended tracks, two-way and deep-water routes, joined where they meet or across a junction's precautionary area."));
c.push(P("An end is where the charted water ends. Where the approach goes on as a traffic separation scheme's one-way lanes, or meets its separation zone, there is none. It is joined only where that end lies at least 500 m farther out along the approach than where her own route would take it up."));
c.push(P("It never takes her back out to sea for it (the end is no farther from her destination than she is), never across the approach to reach it, and only within channel first's limit on added length on the way the planner finds to it. It is judged on the route she will sail, as any stretch brought into a channel is (6.4.5)."));
c.push(P("The banner says so (\"channel first: joined the charted approach at its seaward end, 8.55 nm out along it\"), with what the route gained and cost against Channel first Off. The Intent card says when an end was not joined, and why."));
c.push(H4("Where the end lies near the edge of the chart read"));
c.push(P("The console reads the chart round her and her destination. Where the approach's end lies within 3 km of the edge of the read, or past it, the banner says \"reading the chart out to the seaward end of the approach…\" and then \"planning again over the chart read out to the approach's end…\". That Go-To is planned twice, and the second plan is the one sent."));
c.push(P("If that read cannot be had, her route is planned without the end (\"its end lies past the water the chart was read over\")."));
c.push(H4("What it costs"));
c.push(P("It makes a route longer and its planning slower: from 7 nm off Portland, 0.2 to 3.7 nm longer from 100 to 180 degrees, and 8 to 32 s of planning against 4 to 10 s."));
c.push(P("Where the first read reaches only a junction (from 85 to 95 and 190 to 210 degrees), the end past it is not read again. The Go-To plans twice and keeps her own route. If the water out to the end was read already, as the console keeps what earlier commands read, it joins the end too, up to 4.6 nm longer."));
c.push(P("The transit and RTH rows of the line table are planned without that read, so they can show a shorter route than the one the command sails. Setting Channel first to Off turns this off as well."));
c.push(H3("6.4.7  The chart's lanes and routing measures"));
c.push(H4("Recommended tracks and ranges"));
c.push(P("**The chart's lanes first.** On a sea chart a recommended track or a range places the keep-right lane, as a charted Fairway or Dredged Area does. She keeps right of the line, up to 75 m off it where the water is wide, less where it is narrow or a buoy stands near the line. The banner says \"right of the recommended track\" or \"right of the range line\"."));
c.push(P("A lateral buoy's side is still a hard rule, and a safe-water buoy is kept to port (6.4.2). One on a recommended track's line leaves no room for the track's lane there, and she passes it close to port whichever way she runs. Elsewhere in the chart's lanes she passes it where the lane runs, if that leaves it to port: about a quarter of the channel's width off, for a buoy in the middle of a charted channel."));
c.push(P("Where the chart's lane would leave a buoy on its wrong hand, the planner lays the lane again so that she passes that buoy on its proper hand (a safe-water buoy close to port), and the Intent card says \"the chart's lane gave way at\" the buoy."));
c.push(P("If laying it again would leave another mark on its wrong hand, the first lane is flown instead. The banner counts the buoy among the marks NOT left on the proper hand, the plan is PARTIAL, and the Intent card names the buoy. Check that stretch on the chart before you send her."));
c.push(H4("Two-way routes, deep-water routes and traffic lanes"));
c.push(P("**The chart's routing measures.** A harbor approach is charted with more than Fairways, and each of these is read. A two-way route, or a deep-water route used both ways, is ridden like a fairway: right of center for the way she is going, and she is brought into one beside her. In one wider than 800 m she keeps to its starboard half."));
c.push(P("A traffic lane is used only with its flow, on its starboard edge. A passage never runs in a traffic lane against its flow, never along the separation zone between two lanes, and crosses a lane or the zone square to the flow. Heading against a lane's flow, she leaves it square and runs outside it."));
c.push(P("A lane whose direction the chart copy does not carry is kept out of, and the Intent card says so. The console reads that chart again in the background."));
c.push(P("She is also brought onto a recommended track, as onto a Fairway. Where a route is charted around a Fairway, a dredged channel or a recommended track, that water is the channel's. She is brought into it as usual, and the route's lane is not ridden there."));
c.push(P("When a Go-To or a transit leg is refused because of a traffic lane, the banner names it: \"a traffic lane against its flow\", or \"a traffic lane whose direction this chart copy does not carry\". A local track is not taken where it would run in a traffic lane against its flow."));
c.push(P("A precautionary area her route enters is named on the Intent card and the banner, and the route is not changed for it. Navigate with particular caution there. The clearance guard, Punch Out and the way round a contact do not hold her to a lane's flow."));
c.push(P("The banner says \"right of center in the two-way route\", \"in the starboard half of the two-way route\" (the same of a deep-water route) or \"on the starboard edge of the traffic lane, with its flow\"."));
c.push(H3("6.4.8  Open water first"));
c.push(P("A passage leg of 3 km or more is planned over the whole water between her and the point, keeping a berth of up to 1 km off charted dangers (land, rocks, shoal water, wrecks) wherever the water allows, rather than threading islands, ledges and shoals by the shortest way. The chart may be wrong by tens of meters, or miss a rock."));
c.push(P("That applies to a Go-To, an RTH, Continue, the way out to a survey and into each later one, a drawn transit's legs, and every section of a long passage."));
c.push(H4("Buoys and open water"));
c.push(P("**The buoys help.** A buoyed or charted channel, the water round a red or green mark and along the reach between two marks of one channel, and the water round a safe-water buoy count as safer water, so the route takes a marked channel over an unmarked gap. An isolated-danger buoy is kept clear. A buoy itself is passed as the keep-right lane passes it and does not push the route off the channel it marks."));
c.push(P("**A buoy outranks open water.** Where the wider way would leave a buoy on its wrong hand that the close-in way keeps, the console keeps the close-in way past that buoy and the open water either side of it (the banner adds \"the close-in way kept past 1 buoy for its proper hand\"). If that cannot be done cleanly, it plans the close-in way for that leg."));
c.push(H4("When open water is taken, and what it costs"));
c.push(P("Open water is taken only where it cuts the route's time near dangers by 10% or more, at no more than twice the length. Where it was taken the banner says the berth and what it added or saved (\"open water first: a 1.00 km berth off charted dangers where the water allows, 3.70 km shorter than the close-in route\"), and the Intent card says it too, with any long leg that kept the close-in route and why."));
c.push(P("A drawn transit keeps your own line wherever it is clear: only a leg the planner has to bend round something takes the open water round it."));
c.push(P("Before planning a long leg the console reads the chart over the wider water its search looks at (the banner says \"reading the chart over the open water round the way there\"), so a long Go-To can take a little longer to start. The route never runs over water the chart was not read over."));
c.push(P("Plan passage keeps the same berth on the coarse route, and the fuel monitor measures the way home the same way. Maneuvers (the way round a contact, back onto station) are laid without it. To plan the shortest clear way, set Open water to Off under Route rules (the rules' one-line summary then ends \"open water off\"). A fresh page starts on First."));
c.push(H4("From a harbor, ends first"));
c.push(P("On a long leg open water's search works on a coarser grid, and a harbor's docks and banks could fill every cell round her, leaving the search nowhere to start. So a harbor end is planned on a fine grid of its own, and the way out is chosen with the open water beyond it. The banner says how far at each end was planned in detail."));
c.push(H3("6.4.9  Deep water first"));
c.push(P("The chart is an excellent source of data but it can be wrong, so a Go-To, an RTH, a transit and the run to a survey are planned first keeping 2 m of water more than your depth floor and 50 m off charted rocks and shoal soundings."));
c.push(P("A depth band on the chart counts as that shallow only when it is no wider than 10 m. A coastal chart draws one band from the shoreline to the 10-fathom line (0-18.2 m), and that band's shoal soundings and rocks are what is kept off, not the whole band."));
c.push(P("A wreck, an obstruction or a rock charted as an area that she may pass over (6.2.1), with less than those 2 m over her floor charted on it, is water of the same kind. She is planned round the area as the chart draws it, with no berth added, and goes over it only where there is no deeper way."));
c.push(H4("Where the margin is not kept"));
c.push(P("The console uses your floor and buffer alone only where there is no deeper way (none within half again the distance, or 1 km more), or where the deeper way would put a buoy on its wrong side, since a buoy outranks the chart's margin. When it does, the banner says how much and why: \"deep water first: 1.34 km with the margin not kept (1 with no deeper way, 1 for a buoy)\". The Intent card lists each stretch with its position, in amber where it lies between the start and the end."));
c.push(P("On the chart each stretch is a wide orange band over the route (it reads yellow-orange over pale water), labeled MARGIN NOT KEPT with its length and why (\"no deeper way\", \"for a buoy\", \"where she starts\"), drawn until she has passed it."));
c.push(P("The margin not kept is the extra 2 m over the floor and 50 m off rocks and shoal soundings. The floor and the buffer are still kept, and most of the stretch may be well deeper than the floor. Look at those stretches on the chart before you send her, because there the chart's depths are taken at their word."));
c.push(P("A stretch where she starts or ends in shallower water is normal (a harbor, a survey area) and is reported. She leaves such water the short way. The hold point, the clearance guard and the survey's own lines are unchanged."));
c.push(H3("6.4.10  Rivers: the Corps' charts"));
c.push(H4("On a river, the channel first"));
c.push(P("The Corps' river charts draw a river's 9 ft channel only as their deepest depth band, 2.74 m and over, and the water from it to each bank as one band of 0 to 2.74 m. With your depth floor over 0.74 m, both bands are inside deep water first's 2 m margin, so that rule alone finds no deeper way. A Go-To up a river would run wherever the route search drew it, partly in the channel and partly up to 110 m outside it among the buoys."));
c.push(P("So on a river chart the channel is the deep water a river route is planned in, and the shallower band beside it is the water kept out of, except where she starts or ends in it."));
c.push(P("The margin is still not kept in the channel, which at a 2.0 m floor is only 0.74 m deeper. The banner says so, as a stretch of its own: \"deep water first: 9.37 km with the margin not kept (1 in a river's channel)\", and the chart's orange band reads MARGIN NOT KEPT with its length - in a river's channel. The Intent card warns of the stretch in the channel."));
c.push(H4("Keeping right in a river's channel"));
c.push(P("Inside the channel she keeps to its starboard side, three quarters of the way across it, measured from the channel's own edges, not from the river's banks and not from the buoys, which the Corps set outside the channel. That holds whether or not there are buoys, wherever both of its edges are the river's own. Where the chart draws other water beside the channel, or a buoy stands inside it, the buoys bound her."));
c.push(P("Where the chart draws the channel against one bank, she keeps to the starboard side of the water between that bank and the channel's other edge. From a berth outside the channel she goes straight into it, and at the end straight out."));
c.push(H4("In a strong set"));
c.push(P("In a set of about 2 kn or more (a transit standoff of 23 m or more), or in a lighter set where a channel is too narrow for its standoff, the standoff leaves too little of the channel clear of the shallow band beside it."));
c.push(P("There the planner keeps only your buffer off the river's shallow band, not the standoff, for that Go-To. Your depth floor's own hazards, and any other chart's shallow water, are still kept at the standoff, and she keeps to the channel's starboard side as usual. The banner adds \"the river's shallow water held at her buffer, 5 m, not the standoff\" with the distance, and the Intent card warns of it."));
c.push(P("Where the channel leaves room for the standoff, nothing changes. On NOAA's charts deep water first works as in 6.4.9."));
c.push(H4("The Corps' river buoys are kept on their hands"));
c.push(P("The Corps' river charts give each buoy its side and no number. The console reads them against the river's sailing line, which the river charts draw down the channel. On the Arkansas and the White every buoy lies on its own side of it. The buoys along a line tell which way the buoyage runs: upstream."));
c.push(P("Where a tributary's line meets the river's, a buoy near both is read from the one it stands on its own side of. A buoy is kept on its hand only by a route running its own river: up the main river past a tributary, the tributary's buoys are not."));
c.push(P("Going upstream a starboard-hand (red) buoy is left to starboard and a port-hand (green) one to port; going downstream, the other way round. She rides the starboard side of the water between them as in any buoyed channel."));
c.push(H4("Passing river buoys"));
c.push(P("A river buoy is never brought close. The Corps sets its buoys outside the channel they mark, in water shallower than the channel, so each is given a berth on its channel side (30 m at a 5 m buffer) whichever hand she keeps it on."));
c.push(P("Between them she rides no further out than her starboard-hand buoys. Where none bounds her starboard hand she is not moved toward the bank, which on a river is shallow water. The river's channel bounds her there instead."));
c.push(P("The banner and the Intent card count them with the other channel marks. The chart shows a river buoy without a number. The console numbers them for the route, and those are not the Corps' numbers."));
c.push(P("Some river buoys are passed with no direction read for them: one more than 200 m off the sailing line, and the buoys beside a sailing line with fewer than three buoys or whose buoys disagree which side they lie on. A river light or daybeacon, which the Corps names but does not number, is kept off the danger beside it as an offshore mark (6.4.2)."));
c.push(H3("6.4.11  Local tracks"));
c.push(P("Here and there the shape of a channel defeats the general rules. Seaward past Henderson Point on the Piscataqua the bend is so sharp that lanes built from the marks alone run her along the inside of it, almost onto the point's shore."));
c.push(P("A local track is a way past one such feature, drawn by hand in one direction. Where her route runs past it that way, the track replaces that stretch, and the rest of the route is unchanged."));
c.push(P("It is taken only where it is clear of the chart at the clearance her route was planned at, turns her no more than 45 degrees where she joins and leaves it, leaves no mark on its wrong hand that her route kept, nor one the chart's lane passed on its proper hand (nor an offshore mark inside its berth), and lies inside the water the chart was read over. Otherwise she sails the route as planned, and the Intent card says the track was not taken, and why."));
c.push(P("A track taken is named on the Intent card, and the banner adds \"on the local track past Henderson Point, seaward\". One track ships, at Henderson Point going seaward; going upriver the lanes keep her right on the Henderson Point side."));
c.push(P("The chart's recommended track there places the keep-right lane (6.4.7). Planned without the local track, that lane holds her off the point, but nearer it than the track does, so the track stays."));
c.push(H3("6.4.12  Reading the banner"));
c.push(P("The keep-right part of the banner begins \"Keeping right:\" and says each part only where the route that will be flown does it:"));
c.push(B("\"right of center in the charted channel\";"));
c.push(B("\"right of center in the buoyed channel\" (between single marks);"));
c.push(B("\"right of center in the natural channel\" (between two banks);"));
c.push(B("\"channel lane, centerline to port\" (buoy pairs or narrow water);"));
c.push(B("\"N marks left to starboard, M left to port\"."));
c.push(P("\"1 mark NOT left on the proper hand\" means a mark that could not be kept. Look at it on the chart before you send the boat. The Intent card says how many of the buoys kept to starboard are passed close (\"5 of the 6 buoys kept to starboard passed close\"). The rest stand further off where the route could not bring her in."));
c.push(P("PARTIAL means a stretch was handed back to the router, charted water was ridden short, or a stretch of the keep-right lane was left out for a fault (below)."));
c.push(P("Where no kind of lane is left on the route and it is PARTIAL (the charted channel ridden short, say, or a stretch handed back to the router), the banner says so, \"Keeping right: no lane kept — PARTIAL: some of this route is not laned\", and the Intent card with it, \"no lane kept - PARTIAL\"."));
c.push(P("Where the only lane a plan had is not on the route that will be flown, the route is not PARTIAL, no mark is counted, and there is no keep-right banner. The way round a contact, back onto a line and back onto station are laned only between buoy pairs and in narrow water, without the chart's lane, the marks, channel first or natural channels."));
c.push(H4("One stretch at fault costs her that stretch alone"));
c.push(P("The keep-right lane (a buoyed reach, a river's channel, a natural channel) is checked against her route without it before it is flown. A fault is a mark the lane would leave on its wrong hand, a mark it would carry her across, a turn sharper than her route without it makes there, or a hazard passed nearer than its berth."));
c.push(P("Only the stretch of the lane nearest the fault is left out (within 1 km of the water that stretch moves her through), up to three stretches, and she keeps right everywhere else. Where leaving stretches out does not clear the fault, no lane is kept."));
c.push(P("Where a stretch is left out, the banner says PARTIAL and the Intent card warns: \"keep-right lane left out over 1 stretch, her route as planned there - near\" a position, and what the lane would have done there. Look at that stretch on the chart before you send her. She runs it on her route as planned, not right of center."));
c.push(H3("6.4.13  Checking a route before you send her"));
c.push(P("Read the banner and the Intent card, then look on the chart at whatever they flag:"));
c.push(STEPS([
  "Read the banner's \"Keeping right:\" part: it names each kind of lane the route that will be flown keeps (6.4.12).",
  "If it says PARTIAL, find on the Intent card each stretch that is not laned or was left out for a fault, and look at it on the chart. She runs it on her route as planned, not right of center.",
  "Look on the chart at any mark counted as NOT left on the proper hand, any offshore mark NOT kept off its danger, and any safe-water mark NOT kept to port (6.4.2).",
  "Look at each MARGIN NOT KEPT band: there the chart's depths are taken at their word (6.4.9).",
  "On the Intent card, check the buoys: any passed at the usual distance or inside its watch circle, any with no charted depth, and any special-purpose (yellow) buoy within 200 m of the route, for what it marks.",
  "Where Channel first brought her into a channel, look at the route past any islet in it. She passes it at the lane's clearance, which can be much nearer than the route beside the channel went (6.4.5).",
  "Note any precautionary area the Intent card names. The route is not changed for it, so navigate with particular caution there.",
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
c.push(P("`AIS` overlays nearby vessels in their type colors, to scale when the chart can show them. Each is drawn pointing the way her bow does: her true heading; her course over the ground only while she is under way (a stopped ship's course is noise, and the hover tip says so). A ship is drawn as a dashed circle when she is stopped and reports no heading, because she can then lie any way round. An openable table lists them, giving range, bearing, speed, CPA, TCPA and the age of her last position report, in the order the console acquired them (6.5.1)."));
c.push(P("**A ship stopped at a charted berth** with no heading reported is drawn along the berth she lies at, not as a circle. Which end is her bow is not known, and her hover tip says so."));
c.push(NOTE("TWO DRAWINGS OF ONE SHIP", "A contact near your boat is drawn twice, and the two mean different things. The ship in her type color (green for cargo) is the AIS target as she reports herself. The red outline over her is the clearance guard's keep-out."));
c.push(P("The red outline is her clear water: half her length round her hull (100 m round a 200 m ship, 10 m round a 20 m boat; the label says how much). Her hull is filled inside it, and it is dashed ahead where she will be within the look-ahead while she is under way. A survey line inside it goes round her, the guard slows and holds at its edge, and a passage is laid outside it."));
c.push(P("If she anchors or passes so that your boat is already inside it, the guard answers that ship by her hull alone, and does not take the helm to drive you out."));
c.push(P("Both drawings point by the same rule: her true heading, or her course only while she is under way. Neither is used for a ship stopped with no heading, which is drawn as a dashed circle inside a red disc. A moored ship's course is GPS noise, so it never turns her. The red is drawn over the ship, so a moored ship's outline stays visible on her hull. Hover a ship to read which way she is drawn and why."));
c.push(H3("6.5.1  The traffic card: range, order and CPA"));
c.push(P("**Range.** The traffic card has a range control in nautical miles, the same unit the contact list reports each vessel's range in. It opens at 5 nm. Below 10 nm it reads to a tenth of a mile, as the list does, and clearing the box puts it back to 5. The clearance guard's AIS keep-outs are built from the contacts inside this range. The guard needs far less: its look-ahead is 45 s."));
c.push(P("The range is a filter on an area the service has already collected, not a new subscription, so widening it is instant. It will not go beyond what was collected (the control snaps back if you ask for more). The row beside it reads something like “3 of 6 in 81 nm”, so you can tell an empty sea from a view you narrowed yourself."));
c.push(P("**During a passage the card shows at least 15 nm:** offshore, 5 nm can show nothing for hours. The range box keeps your own setting, and the row beside it starts “15 nm on passage”. A wider setting of yours stands. When the passage arrives or you drop it, your setting is back on the next update. The guard's AIS keep-outs use the same contacts, as they would if you had set 15 nm yourself."));
c.push(P("**On a Great Lake the control does not apply:** the area is the whole lake and every contact is shown, and the card says so."));
c.push(NOTE("STARTING UP", "The two command-line flags that set the AIS area are in kilometers and say so in their names: --ais-radius-km sets what the card opens showing, and --ais-collect-km how wide an area the service subscribes to. The card converts for display, so the default --ais-radius-km 9.26 opens the control at 5 nm, and --ais-radius-km 50 would open it at 27 nm."));
c.push(H4("The table's order"));
c.push(P("**The traffic table's order.** The table keeps its own order and does not reshuffle. Contacts stand in the order the console acquired them, whether the card was open or not: a batch first seen together goes nearest first, and a new contact joins at the bottom however near she is."));
c.push(P("To put one where you want her, at the top for instance, drag her row by the grip at its left edge. The rest of the row stays selectable, so an MMSI can still be copied. Clicking a column header sorts the list once by that column, and it then stays in that order."));
c.push(P("A contact beyond the selected range is deleted from the table. She comes back, at the bottom, the next time she reports from inside it. Narrowing the range deletes the contacts it leaves outside. One that sails out of range is deleted as soon as she has crossed, not left on her last report from just inside the line, because the console asks for the contacts the table is holding and reports the ones it still collects beyond the range."));
c.push(P("One that falls silent inside the range is dimmed as not reporting, and keeps her place. You can remove a contact yourself: the x at the end of a row removes her, and she comes back, at the bottom, once she has left the range and come back into it."));
c.push(P("There is no limit on rows. The card scrolls, and the order and your removals are kept across a reload. The headline counts what the table shows: the vessels in range and those not reporting. When there are any, it also counts the vessels the guard is modeling that are under way and not placed (6.5.4)."));
c.push(P("**The age column** is how long ago her last position report was made, counted on between updates. It reads in seconds under a minute (30s) and in whole minutes beyond it (5m). A contact not reporting shows her last report's age. It turns amber when she is under way at 2 knots or more on a report over a minute old, which the guard cannot place (6.5.4). Click its header to sort the list by it once."));
c.push(H4("CPA and TCPA"));
c.push(P("The closest each contact will come, and when, assume the contact holds its present course and speed. Your boat is walked along her planned route whenever she is being steered along one (a running plan, a Go-To, a transit, an RTH). She is taken through every turn, each leg at the speed the plan commands on it and the set along it, and holds at the route's end. The hover tip says “along her route”."));
c.push(P("On a hold, a stop or the RC transmitter she has no route, and her present course and speed stand in. Along a route the CPA is the closest over the whole route, not the first close pass, and a contact the route only opens from shows its range now and no time."));
c.push(H3("6.5.2  When the card is empty, or the feed is faulting"));
c.push(P("Coverage depends on the data source: it is crowd-sourced in places and sparse in some operating areas, and an empty table can mean an empty sea or no receiver nearby. The table says which."));
c.push(P("**An empty card tells you which kind of empty.** If the service is tracking traffic but all of it lies beyond your range, the card reads “none within 5 nm · nearest 44 nm of 94 tracked”. In that case the feed is healthy, and the answer is to widen the range. If it reads “no vessels in 5 nm yet”, nothing is being tracked anywhere in the collected area at all."));
c.push(P("That is not necessarily a fault either. The public AIS feed is assembled from volunteer shore receivers, and some waters have no receiver near them. A measurement at the Lewes base found the feed healthy and tracking 94 vessels, the closest 44 nm away, with nothing in the lower Delaware Bay reported at all. Where local traffic matters, feed the console a receiver of your own (6.5.3), which runs alongside the public feed."));
c.push(P("**The public feed is Open Waters AIS**, a network of volunteer shore receivers and open government feeds. It needs no key, and the console asks it for the operating area and for the heartbeat's water (below). It covers the water one of its receivers hears, and no other water. Water that none of its receivers hears shows no public traffic, and the card says so (the sixth kind, below). Fit a receiver of your own there (6.5.3)."));
c.push(P("**Its credit stands with its traffic.** Open Waters asks that its credit be shown wherever its data is shown. The console writes the credit lines out whole at the foot of the AIS card. It also shows them in the chart's lower right corner, above the chart's own credit, while contacts are on the chart or held for the guard. There each name is a link to its address, and the tip holds each line whole. The playback page shows them under its Targets list. Keep the credit in view in a screenshot or a figure you publish."));
c.push(P("**Tell it who you are.** Open Waters asks every client to name a way to reach the person who runs it, and says it refuses a client that names none from 1 February 2027. Start the console with `--ais-contact` and a web address or an email address (3.2). Its terms allow free use that is not commercial, and say that none of its data is for navigation. Read them at openwaters.io/terms before you depend on the feed."));
c.push(P("**And a third kind**, which is neither: if the feed itself reports a fault, such as a refused subscription or a connection limit, the layer status shows the upstream’s own message (for example “openwaters: bbox not allowed for this key”) instead of “connected”. An error that the upstream reports is never displayed as an area with no traffic. If you see one, the fix is at the feed's settings or account, not the chart. For Open Waters the message also says when the service asks again: after a minute, then after twice the last wait up to 15 minutes, or after the time the network itself names."));
c.push(P("**And a fourth:** connected, but not populating. A feed can stay connected and send nothing. When a minute passes with no vessel report at all, the AIS card reads “connected, not populating”, with how long and how many tries, and the alerts card shows a standing alert, “AIS NOT POPULATING”, naming the feed."));
c.push(P("The console then drops the connection and makes it again until vessels arrive: after a minute, then after twice the last wait each time, up to 15 minutes. The AIS card's note gives the wait in force. When vessels arrive, the alert comes down, a note says “AIS populating again”, and the next silence starts again at a minute. If another message covers the alert, the next try puts it back. The contacts still on the chart are the last ones heard, not current positions."));
c.push(P("**Silence is judged by the feed, not by your range.** It is no vessel report from anywhere the service subscribes to. No contact within your range while reports still arrive is a clear sea: the card reads “connected”, and nothing else is raised."));
c.push(P("**The heartbeat.** The subscription also covers busy water near the operating area: by default the major port nearest it, Boston Harbor for the Gulf of Maine (`--ais-heartbeat`, 3.2). Its reports keep a live feed from reading as silent over an empty operating area, so a silent feed is one that has stopped. Its vessels are not shown, and the guard does not hold them. An empty card says when the feed and its heartbeat were last heard."));
c.push(P("**During a run the guard says it too.** An amber bar, TRAFFIC NOT WATCHED, stands on the alerts card while a run is in progress and the feed is silent or failing. The guard goes on watching the chart and the vessels last heard, and it does nothing different because of the silence. Keep the lookout for other vessels yourself."));
c.push(P("**After 15 minutes of it, a banner says so:** TRAFFIC NOT WATCHED FOR 15 MIN, naming the feed and its heartbeat. It is a notice only: the console sends the boat no command because of it. When vessel reports arrive again, the banner comes down and a note says TRAFFIC WATCHED AGAIN. The 15 minutes are the bar's own: when the bar goes down (the run ends, or the guard has no model), the next bar starts its own 15 minutes."));
c.push(P("A minute is far longer than receivers in busy water are quiet: over New York Harbor and the Gulf of Maine together, three and a half minutes of reports were never more than 2.2 seconds apart. Choose a heartbeat whose water has a receiver (`--ais-heartbeat`, 3.2)."));
c.push(P("**And a fifth, one vessel rather than the feed:** a vessel under way whose position reports come minutes apart. The public feed relays what shore receivers hear, and a vessel beyond their clear range is heard only now and then. Her age cell turns amber past a minute and the guard says it cannot place her (6.5.4). The feed itself is working. A receiver of your own places the vessels in its range (6.5.3)."));
c.push(P("**And a sixth: the feed is live, and your own water may not be heard.** A network of shore receivers hears only where a receiver is. Where none is, the feed is connected, its heartbeat is heard and the card is empty, exactly as over a clear sea. No reading can tell the two apart. So the console reports what can be measured: whether any vessel has reported within 10 nm of the boat in the last 15 minutes, while a feed was hearing for all of that time. When none has, the card's status line ends “none heard within 10 nm in 15 min: a clear sea, or water no receiver hears”. The 10 nm is the console's own radius and not the card's range, so an empty range alone never raises it."));
c.push(P("**During a run the guard says that too.** The amber bar on the alerts card reads TRAFFIC NOT HEARD HERE, and one banner says the same, with how far off the nearest vessel held is. The banner is raised once for as long as your water stays unheard, however many runs you make in it, and the bar stands for each of them. When a vessel reports within 10 nm again, the bar goes and a note says TRAFFIC HEARD HERE AGAIN. It is a notice only: the console sends the boat no command because of it. Keep the lookout for other vessels yourself."));
c.push(P("For the first 15 minutes after the console starts, and after a feed has failed or gone silent, it says nothing either way: no feed has yet been hearing for the whole time. Where your own water reads this way day after day, no public receiver hears it, and a receiver of your own is the cure (6.5.3)."));
c.push(H3("6.5.3  Adding your own AIS receiver"));
c.push(P("**Many feeds, one picture.** The layer can run several sources at once and always shows one merged picture: a vessel reported by two feeds is one triangle, not two. To add a source:"));
c.push(STEPS([
  "Set the source up:",
  ["a local receiver: an RTL-SDR running AIS-catcher or rtl-ais;", "OpenCPN, relaying everything it aggregates: enable an Output network connection (TCP, port 10110) in its Connections options;", "an AISHub member account: set its username (setx AISHUB_USER ...). Membership requires contributing a feed."],
  "Start the console with the source's option (3.2). Naming an endpoint enables its source by itself:",
  ["--ais-nmea udp:10110 for a local receiver, repeatable for several receivers at once;", "--ais-opencpn 10110 for OpenCPN;", "--ais-source auto,aishub for AISHub."],
  "Read the traffic table's status line: each feed keeps its own health there.",
]));
c.push(P("One failed feed beside a live one is shown as a note, not an outage. The layer reports an error only when every feed is failing. A slow feed cannot move a contact back to an older position: a polled report older than the position already shown is discarded, though its vessel name and type still fill in."));
c.push(P("**Which feed's position is shown.** A receiver of your own and an AISHub account rank together, above the public feeds: between those two the fresher position is shown. A public feed's position takes over once the one shown has gone a minute without a report while she is under way, or three minutes while she is stopped. The time is counted from when that report was made, not from when a feed last listed it again."));
c.push(H3("6.5.4  How the clearance guard answers a contact"));
c.push(P("Contacts are also keep-outs the clearance guard acts on. Each is the hull she broadcasts, or an assumed 20 x 8 m, swept ahead while she moves. A contact on the survey line slows, holds or steers the vessel exactly as a pier does."));
c.push(P("The guard watches contacts wherever a keep-out model is in force, open water read clean included (6.2.1). Where there is no model (the Nogo row gives a reason in amber), it does not assess contacts at all. Keep the lookout yourself."));
c.push(P("While a run is in progress with the guard off, the alerts card says GUARD OFF in red, with the reason and what is not being watched: shore, depth and other vessels (11.1.7)."));
c.push(P("The guard answers once she comes within 50 m of the vessel, or further out on a hull that needs the water to shed her speed first. For the DriX that is about 90 m at her real 6.2 kn, 96 m at 7 kn and 131 m at 14 kn, measured from her own logs. She slows to LOW in gear, at idle, and needs about twice the water a coast would. The console's own one-second delay in getting the command to her is included."));
c.push(P("Once the contact has cleared the line, the survey comes back on its own, 100 m back down it."));
c.push(P("**A Go-To, a return-to-home or a transit** held for a contact gets the same answers in its own words (GO-TO HELD and so on). It carries on by itself once the rest of its way reads clear of her, and the console routes round her as soon as she is on station. Either way, the vessel still holds at the leg's end point."));
c.push(H4("Which contacts count, and for how long"));
c.push(P("A vessel with no way on stays in the model for an hour after her last position report, and one under way for ten minutes. Her name and particulars come in messages of their own, and they do not make her position any younger. A contact whose last report is more than about seven minutes old at under 2 knots, or whose status says anchored, moored or aground while she is doing under 3 knots, counts as not under way: her hull stays where she reported it, with no dead reckoning and no sweep ahead of her."));
c.push(P("**A vessel under way on an old fix** is carried at most a minute. Her keep-out stands where her last report puts her, carried 60 seconds along her course and swept ahead from there. Past a minute at 2 knots or more the guard cannot place her, and says so. A note names her once, and again no sooner than ten minutes on. Her keep-out is drawn dotted with the age of her last fix, her ship is dimmed, her age cell turns amber, and the card's headline counts the modeled vessels under way NOT PLACED. If the guard is answering her, the guard bar's reason ends by saying how old her fix is. A note says when she is placed again."));
c.push(P("Keep the lookout on such a vessel yourself. Internet AIS fixes can come minutes apart. A receiver of your own places the vessels in its range (6.5.3)."));
c.push(H4("The way round keeps one ship-length from her center"));
c.push(P("The way round, and the way in to a point chosen beyond her, keep at least her broadcast length (20 m where it is assumed) from her center and at least the guard's standoff plus the buffer from her hull, whichever is further, on the shorter side of her. Only the contact being routed round gets that margin, and the survey is picked up at the first point of the line past it."));
c.push(P("When she is held off the lines (on a turn, or on a transit such as the way out to the first line), the survey is picked up at the first point of the route past her, never at a waypoint short of her (the bar says she was stopped off the coverage lines). The escape keeps a wider berth: her hull grown by her length."));
c.push(H3("6.5.5  Getting past a contact on the survey line"));
c.push(P("When she is held for a contact that stays on the line:"));
c.push(STEPS([
  "Read the guard bar: it says she is held for the contact, and that the console routes round her now.",
  "To leave it to the console, do nothing. As soon as she is on station it routes round the contact itself, as if she were a buoy or a dock, to the first clear point of the line beyond her.",
  "To choose where she picks the line up, right-click the line beyond the contact and choose RESUME FROM HERE before she has stopped. She is routed round the contact to that point and carries on.",
  ["Resuming the same line where she left it is refused: it would meet the contact again."],
  "If the bar says the way round is NOT RUNNING or was REFUSED, read the cause, and press ROUTE ROUND HER NOW to try again at once.",
  "To end the hold instead, press STOP.",
]));
c.push(P("**The console does not wait for your answer:** it routes round her as soon as she is on station. The window for answering yourself is therefore the time she takes to stop, not a count of seconds. The guard bar says the console routes round her now, and carries no count at all."));
c.push(H4("Met under way, she is routed round without stopping"));
c.push(P("A contact met under way is routed round without stopping. The moment the guard first slows the vessel for a contact on her track, twenty to forty-five seconds before she would reach her, the console lays the way round (the route search runs beside the page, never under it). It splices the way round into the running plan, so she turns onto it with way on and the run never leaves 'running'."));
c.push(P("The stop is the fallback. It is taken when no way round is found in time, the route worker is unavailable, the feed is stale, or the guard is already acting. The stop banks the remainder for the way round to resume, and once she is on station, everything in this section applies as written. A charted feature still gets the stop, because a pier cannot move (6.5.8)."));
c.push(H4("Route round her now"));
c.push(P("ROUTE ROUND HER NOW asks for a try this frame and tells you why if that try cannot run. The console's own tries say nothing until the answer changes."));
c.push(P("**If the way round is not running** the console says so, with the cause: the guard itself held or steered her while it was being set up, or the vessel answered Start with its station-keep plan. The survey remainder and the hold for her stay as they were. ROUTE ROUND HER NOW tries again at once, and the console keeps trying itself, with no spacing between tries and no timing of any kind in this maneuver."));
c.push(P("A try that found nothing is asked again as soon as anything that could change the answer has changed: a fresh AIS report, a fresh chart read, a different route, or her own position. Round charted water the AIS clock is not one of those, because a pier does not move. There it waits for the chart, for her own position, or for the traffic to be somewhere else. A report that puts every contact where the last one did changes nothing and earns no second try, so the console does not re-run a doomed search against a pier."));
c.push(P("It is not asked on every frame because a try which gets as far as planning the way in runs a route search on the page's own thread. One of those has been measured at eleven and then nearly eighteen seconds. At four a second, such tries would stall the page and the clearance ladder with it."));
c.push(P("While the way round is being set up the guard stands by below its in-extremis rung, for at most 10 seconds. In extremis it still takes the helm, and the way round then stands aside."));
c.push(H4("Route round a contact from her own menu"));
c.push(P("Right-click the contact herself and the menu offers ROUTE ROUND <name>. While the guard holds the survey for her, it is the way round now. On a survey still running or paused, the plan is amended round her at one ship-length, with no hold."));
c.push(H3("6.5.6  Rehearsing a contact in the simulator"));
c.push(P("In the simulator the chart's right-click menu can place traffic for the guard to meet, so the whole sequence can be rehearsed before it matters:"));
c.push(STEPS([
  "Right-click the chart by a survey line and choose PLACE A TEST CONTACT HERE: a moored 20 x 8 m hull is snapped onto the nearest survey line, lying across it.",
  "Run the survey. The guard treats the test contact as real traffic, so you see it slow, hold and route round her (6.5.4, 6.5.5).",
  "When you are done, right-click the chart and choose CLEAR TEST CONTACTS.",
]));
c.push(H3("6.5.7  Holding station: the hold stands"));
c.push(P("**While she holds, the hold stands:** the guard does not end its own hold because a station-keeping boat reads clear. A hold is flown at the slowest speed that still makes way against the set, never the transit speed."));
c.push(P("**Pause on the guard's hold** stops the prop. If the set then carries her toward the hazard, the guard resumes the hold she was paused on, which takes her back to its own point, and says BACK ON STATION. It does not hold her where she has drifted to. STOP ends the hold."));
c.push(P("**On station the guard judges the drift.** A boat already station-keeping (at a plan's end point, on your Hold, at an escape's point) is being steered back to her point. The guard therefore does not fly her own hunting or arriving speed out 45 s. Instead it asks whether the drift would carry her in."));
c.push(P("In extremis the helm still acts. A drift that reaches a hazard beyond a decision's worth of time reads HOLD on the bar, said once and commanding nothing, because she is already holding. So a boat hunting round her home point does not flash SLOW and \"Clear ahead again\", and a survey that arrives on its end point with a hazard beyond it is not held there: its end-of-plan RTH fires."));
c.push(P("While she holds, the certified clear water round her hold point (the disc she may drive straight back within) is re-measured every 2 s against the chart and the contacts. When a contact moors inside it, she is sent the smaller disc and a note says so. A disc too small for a hold point in the set is flagged once as a CROWDED hold point: move her, or take the transmitter."));
c.push(P("A Route round, or any chart-menu row, that fails with an error says so in a banner, and says whether anything was sent."));
c.push(H3("6.5.8  A hold for charted water"));
c.push(P("**A hold for charted water is routed round the same way.** A pier, a shoal, a wreck or a restricted area that stops the vessel opens the same maneuver a contact's does, on a survey line and on a Go-To, a Return-to-Home or a transit leg alike. The console lays the way past the feature and picks the plan up beyond it as soon as she is on station."));
c.push(P("The margin is the one that plan was laid at, and a leg and a coverage line are not laid at the same one. A Go-To, a Return-to-Home, a drawn transit and an Upload's transit legs keep the turn radius at the transit speed (about 21 m on the DriX at HIGH). The coverage lines keep the guard's own standoff, which in calm water is your keep-clear buffer."));
c.push(P("The way round keeps whichever of those the plan it is picking up was built with, so it can never hand the vessel back onto water that plan refused. The run in to the pick-up is held to the same margin. Judged at the guard's buffer instead, the straight leg from where she was stopped to the pick-up could drive her in 10 m off a pier face on a plan that required 21."));
c.push(P("**That margin is hers alone, though.** Every other charted feature at the pick-up is judged at your keep-clear buffer, not at the plan's margin, because the pick-up is a point on the plan you already approved. Holding a coverage line clipped 6 m off a quay wall to 21 m from that quay would refuse the whole maneuver along the line's length and leave her stopped indefinitely, blaming a dock that was 21 m clear ten meters further on."));
c.push(P("The margin is not a ship-length, which is a contact's rule. A ship swings and may get under way, and she broadcasts a length to measure it from. A pier does neither, and is already its own shape on the chart. The banner gives the distance it kept, in meters."));
c.push(P("**Where there is no way round, she carries on by herself, slowly.** A pier does not clear the line, so the return a contact gets is not offered for one. Where the way round was refused, the console reads the plan it kept from where she lies. Once that has read clear at the slowest speed that makes way for four seconds, she carries on with it at that speed. A survey line is picked up twelve boat lengths back where that way is clear too, and otherwise where she was stopped."));
c.push(P("The guard watches her as on any plan, and gives the plan's speed back once she is twelve boat lengths away and the way reads clear at that speed. The console tries this once from each place. Held there again, she holds for you, and a banner says so. Your next command gives every place its one try again."));
c.push(P("Until the way on reads clear the guard bar says what is in the way: the AIS feed is not answering, at low speed she would come within the buffer, the straight way in is not clear, the plan runs into the chart farther on, or no speed of hers makes way against the set. She does not carry on by herself while the traffic round her cannot be checked, so on a console with no AIS service she always waits for you. She also waits for you while she is paused, and after the console has steered her clear of charted water in extremis, since there the set was carrying her in. Your own ways out are always there: the buttons on the bar, RESUME FROM HERE at a point beyond the feature, or a new command."));
c.push(P("**Stopped inside the keep-clear buffer, the way round is also the way out of it.** The console walks that route before it lets her go. Where it takes her out within 20 s, and no more than a quarter of a meter nearer the feature on the way, she flies it at the slowest speed that makes way, and the guard bar reads SLOW: 'inside the keep-clear buffer, and the route she is on takes her out of it'."));
c.push(P("With her bow still toward the feature there is no such way out yet. She is held and started again, a little farther round each time, until there is one, so you may see several short holds in a row. Only the console's own way round is let go like this: any other order you give her from inside the buffer, a Go-To included, is held as it would be anywhere."));
c.push(P("ROUTE ROUND <name> over a contact is refused while she is held for charted water, because that contact is not what stopped her."));
c.push(NOTE("WHAT A CHARTED HOLD USUALLY MEANS", "The route was already planned to keep the same standoff off that feature which the way round keeps, so a hold for charted water means that the plan no longer agrees with the chart. If a charted hold happens somewhere you did not expect one, look at the chart and the Nogo row before you let the run carry on, and consider Hold, Upload and Start to re-plan against what the console can see now."));
c.push(P("Read this before you rely on the maneuver. The two models differ when the chart was read again and moved, a read was discarded, or she is off her line in a set. The way round puts real distance between her and the feature the guard is measuring, which is why it runs without asking. It does not check the chart a second time."));
c.push(P("**Where it would put her back at the same place it refuses and says so**, naming what the hold is really about. A line already clear of the feature along its whole length gives the walk nothing to find. A way round that moves her nowhere would cancel the guard's own hold, spend the remainder and return her to the track she was stopped on. The sequence would then repeat (hold, 'ROUTED ROUND', hold) with no progress, and the offer on the bar would be lost each time."));
c.push(P("She keeps holding instead, until the way on reads clear from where she lies. The remainder stays banked and the bar stays live. One step along the plan is still somewhere, though: a pick-up a few meters on, clear of the feature at the standoff her plan was laid at, is a real maneuver and is flown."));
c.push(H4("Past the line's end"));
c.push(P("The guard looks ahead along the route, so what it holds her for can lie beyond the end of the line she is on: in the turn, the hop, or the next line. A shoal the falling tide raises into a line's turn is one. A way round that asked only the rest of that line would find nothing to route round, and would be refused for as long as she held there."));
c.push(P("So for a charted feature it walks the route past the line's end and picks the plan up beyond the feature, with the way in routed round it. The rest of the held line is left. The note says how much, and whether the turn, the next line or the line itself ran into it."));
c.push(P("It walks only the survey she is on, never on into another survey's line or into a transit, which is planned at the transit standoff. With nothing on the way to the next line's end, it says what lies further on instead of offering a way round that would move nothing. A contact keeps the walk along the line, since she moves."));
c.push(H4("When the way round is refused"));
c.push(P("The bar says when the way round was REFUSED, with the reason, and when it tries again by itself. For charted water it tries again only when something its answer depends on changes (the chart, the water, the traffic, her position, the plan or the standoff). For a contact it tries at the next AIS poll. Paused, it tries nothing until you resume the hold."));
c.push(P("A try that could not start reads did NOT RUN, and one that failed partway (a command refused or unanswered) reads FAILED, with its cause. Each one goes into the session log."));
c.push(H3("6.5.9  Coverage a moored vessel is sitting on"));
c.push(P("**Coverage a vessel is sitting on is struck.** Where survey lines run in among berths, the plan's own next waypoints can lie under a moored or anchored vessel. The way round strikes that coverage rather than refuse (CANNOT RESUME FROM HERE) and leave her station-keeping until you act. The occupied waypoints come off the front of the way on, and the survey resumes at the first waypoint nobody is on."));
c.push(P("The test is the one a refusal uses, so the waypoints struck are the ones that would have been refused. The banner says how many waypoints and on which lines, and names who is sitting on them."));
c.push(P("The struck stretch is recorded on the plan (it survives a reload and a console restart), and the console watches the water for you over every banked stretch. RE-FLY appears beside Start at the strike. While a berth is occupied, it is disabled and says why."));
c.push(P("When a stretch's waypoints test clear of moored traffic on a fresh AIS read (the same test that struck them), a banner says so once and the button lights and flashes. A berth that re-occupies re-arms its announcement, so the clearing you can act on is never left unsaid."));
c.push(H4("Re-flying struck coverage"));
c.push(P("When the banner says a struck stretch is clear:"));
c.push(STEPS([
  "If more than one stretch is banked, pick the one you want in the selector beside RE-FLY.",
  "Press RE-FLY, lit and flashing beside Start. She is routed from wherever she is to the struck stretch and flies it, with Continue's own questions and protections (4.3.3).",
  "To drop a record you no longer want, press the x beside RE-FLY.",
]));
c.push(P("It is flown only when you press the button, and every failure keeps the record. A torn, stale or unanswered AIS feed reads 'cannot tell', never 'clear', so RE-FLY waits for a real read. While the clearance guard is holding the plan she was flying, RE-FLY stands down rather than spend that held remainder."));
c.push(P("Only a vessel not under way strikes coverage. One under way clears the water herself, and nothing of the plan is given up for her. When every remaining waypoint is under somebody, the console still refuses, in those words: abandoning the whole remainder is your decision."));
c.push(H3("6.5.10  Ships at a berth are routed round"));
c.push(P("**A ship at her berth is routed round.** A Go-To, a Return-to-Home, a drawn Transit and the transit legs of an Upload are planned clear of every vessel the AIS shows not under way (moored, at anchor, or stopped), as clear as of a pier and at the same standoff. The end of a Go-To, a Return-to-Home, a Transit and a passage section is held off her as off a pier (8.1.3)."));
c.push(P("The banner names the ones the route passes near: “clear of NORD LOGOS (132 x 22 m, moored) (AIS)”. The console reads the traffic along the whole route as it plans, not only near the boat, and reads it again before a plan made again after a wider chart read. Each command plans with its own read, which another command planning at the same time does not empty or replace. A vessel under way is not planned round, because she will not be where she was. The clearance guard answers her on the water."));
c.push(P("**A stale read is said.** A read of the traffic more than 40 seconds old (a plan made again whose read got no answer, say) is laid round none of them, as with no read at all. The Go-To's, Return-to-Home's or Transit's banner then says so with the read's age: `NOT laid round the vessels not under way - the AIS read is 52 s old`. The age is judged when the route search was asked for, however long the search then waits."));
c.push(P("Survey lines already committed are never moved for a ship. A new pattern's Punch Out clips its coverage round every vessel the AIS shows not under way at that moment, exactly as it clips round a pier, and the punch summary says how many it clipped round."));
c.push(P("**Four more places are checked against them:** the point an Upload split at a held survey waits at (9.9.6), the end of a held Go-To, Return-to-Home or transit when you resume it, the way back in when a held survey or leg resumes, and a Search pattern. A vessel berthed at that end since refuses the resume, and nothing is sent (11.1.8). The way back in is routed round them (11.1.8), and a Search pattern's legs clip round them as a punch's lines do (10.1). The Passage tab plans a passage's ends on the chart alone, and each section's end is held off them as the section is sent (8.7.4)."));
c.push(P("A vessel that arrives after the punch is answered on the water. Coverage she settles on is struck at the resume (your RESUME as well as the console's own) and offered back by RE-FLY when she sails (6.5.9), and is never flown through without notice. With the AIS service not running, routes are planned from the chart alone."));
c.push(H3("6.5.11  Arriving: she comes in slow"));
c.push(P("**She comes in slow.** At the end of a Go-To, a Return-to-Home or a drawn Transit the hold point may be close in to a dock or a ship, so she does not run onto it at her transit speed."));
c.push(P("On a hull that slows in gear (the DriX), the console slows her where her slow-down must begin, to the speed she holds station at: LOW in calm water, faster only if the set needs it. It then stops the prop and lets her drift the last stretch, so she arrives at about a knot and station-keeping takes over. From 14 knots in slack water she begins slowing about 130 m out and the prop stops about 50 m out."));
c.push(P("If the drift ends short of the hold point, she comes on under power at a walking pace: one knot through the water, or as much more as makes half a knot good against a current on her nose or across her. So in such a current she comes in slowly and crabbed, never stopped short of the point, and the Shaft row shows her speed through the water."));
c.push(P("A strong current on her quarter is different: to stay on her line she is run faster than a walking pace, the current carries her on as well, and she can reach the hold point at two knots over the ground or more."));
c.push(P("The Intent card says how she will arrive (“coming in on the drift - slowed in gear to low first, then the prop stopped ...”), the RUN block says when she is slowing for it (“SLOWING to low ... before the drift-in”), and the mission card says DRIFT while the prop is off and how far she has left to drift."));
c.push(P("Where the drift cannot be flown safely (a keep-out on its track), she is still slowed to that speed, at the hold point itself, and the Intent card says the prop is not stopped. A hull with no measured slow-down arrives without this slow approach."));

// 7 ---------------------------------------------------------------------------
c.push(H1("7  Environment, tide and the water level"));
c.push(H2("7.1  The water level is part of the safety model"));
c.push(P("Charted depths are referenced to a datum, not to the water that is there now. The console fetches the live level from public tide stations and adds it to charted depths before deciding what is too shallow. The correction changes which water the vessel will enter. It is kept current. As the level changes during a run, the keep-out model is rebuilt, so water and charted rocks that a falling tide makes too shallow come back into the model the routes and the clearance guard use."));
c.push(P("**On a river chart no level is added.** The US Army Corps of Engineers' river charts give their depths below the river's own low-water reference plane, not below the tide's datum, and the river stands above that plane nearly all the time. A tide station's level has nothing to do with that plane, so the console reads a river chart's depths, rocks and soundings as charted, whatever the WATER LVL row says."));
c.push(P("Where NOAA's charts cover the water, their depths still take the correction. The chart source card says which applies: on a river chart, Datum reads river low-water reference and Correction reads none."));
c.push(P("**Nor on another country's chart** (6.3.4). Its depths are read as charted, or with 0.5 m taken off where they are charted below a mean level. A level you type is not added either."));
c.push(H2("7.2  How far away is the tide you are using"));
c.push(P("A tide gauge reports the level near its own station. The console interpolates the nearest few and bands the result by distance to the nearest contributing one:"));
c.push(TBL(["Band", "Shown as", "Applied to depths?"], [
  ["local", "Normal", "Yes"],
  ["far", "Ghosted and italic, indicative only", "Yes"],
  ["remote", "Heavily ghosted, in amber, with a statement", "No: routing falls back to chart datum"],
  ["stale (any distance)", "Heavily ghosted, amber, with its age", "No: routing falls back to chart datum"],
], [1400, 4960, 3000]));
c.push(P("The reading also says how old it is: the WATER LVL row reads `+0.19 m · 11 min`, timed from the station's own observation. A live level is normally five to seventeen minutes old. One older than 25 minutes means nothing newer has reached the console, and it is treated like a remote reading: shown, with its age, and not applied."));
c.push(P("**Surge.** The row under WATER LVL is NOAA's surge forecast (STOFS-3D) at the nearest tide station it covers. It shows how far its forecast water runs from the tide prediction over the next 24 hours: the lowest and when, or the highest when it never runs under. It is in the caution color when it runs 0.15 m or more under."));
c.push(P("Hover the Surge row for the station, how far it is from you and how old the forecast is. Where your tide station has no STOFS point of its own, the nearest point within 5 km stands in, and the tooltip names both (at New Castle, Fort Point's for Seavey Island)."));
c.push(P("The surge forecast changes no depth: the water now is still the gauge's. A passage's sections are planned on the lower of the tide prediction and this forecast, and say so when the forecast set it."));
c.push(P("A reading from another stretch of coast is shown for information only. It does not add depth, because that level was not measured here. An operator's manual override is always applied and never ghosted."));
c.push(NOTE("RESIDUAL RISK", "The chart datum is a low-water reference, so when no correction is applied, charted depths are conservative. The exception is a real tide below datum, where they become optimistic. If you are working a big negative tide, set the water level manually."));
c.push(H3("7.2.1  Checking the tide you are using"));
c.push(P("On the vessel-status card:"));
c.push(STEPS([
  "Read the WATER LVL row: the level, and its age timed from the station's own observation (`+0.19 m · 11 min`).",
  "Check the age. A live level is normally five to seventeen minutes old. One older than 25 minutes is shown with its age and not applied.",
  "Check how it is drawn. Normal is local, and ghosted and italic is far: indicative only, but applied. Heavily ghosted and amber is remote or stale, and routing falls back to chart datum.",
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
c.push(P("A far reading, from 25 to 75 km away, is applied. It is ghosted and italic, and indicative only. A predicted level, used when no station near her has an observed one, is applied too, marked `~` in amber. A level you type is always applied, marked `*`."));
c.push(P("**Both rows say whether it is applied.** `⚠ (datum)` on the WATER LVL row says chart datum is in use. The chart-source card's Correction row leads with what is added to the charted depths: `+0.19 m live`, `+0.19 m predicted` or `+0.40 m manual override`. Otherwise it reads `none: +0.19 m NOT applied` in amber, with the reason: the station's distance, or the reading's age."));
c.push(P("Planning ahead uses other water than the live level: Punch Out cuts a survey's lines at the lowest water predicted over its flight (9.5.3), and a passage's sections are planned on the lower of the tide prediction and the surge forecast (7.2)."));
c.push(H2("7.3  When the tide service cannot be reached"));
c.push(P("The console keeps asking the public tide service for the level. When it cannot get one, it falls back to chart datum, which is the conservative direction. The WATER LVL row on the vessel-status card is where you see what is being applied, and the chart-source card states the correction together with the datum it corrects to."));
c.push(P("A failure at the far end therefore costs you the correction, not the run. If you need one while the service is down, enter the water level by hand (7.3.1). A manual override is always applied, so use it for a large negative tide."));
c.push(NOTE("NOT A VESSEL FAULT", "A tide failure is an outage at a public data service, not a problem with the boat. The console keeps running and falls back to chart datum for depth decisions, which is the conservative direction."));
c.push(H3("7.3.1  Entering the water level by hand"));
c.push(P("Under ROUTE RULES on the Path planning card:"));
c.push(STEPS([
  "Type the level, in meters above chart datum, into `WATER M` and press Enter.",
  "Check the WATER LVL row on the vessel-status card: it shows your level marked `*`, with no age, never ghosted, and the note under the box reads `manual override` and the level. A manual override is always applied, and the chart-source card's Correction row reads `manual override` after it.",
  "To go back to the live level from the tide stations, delete the number from the box and press Enter. The row shows the station's level and its age again.",
]));
c.push(P("**Your level stays in force** until you clear it, and while it is in force the row shows it, not the station's. Clear it to see the live level again. The box shows it after a page reload too, and a level typed or cleared in one chart tab reaches every other at once. Restarting the console clears it, and so does a change of port."));
c.push(P("**A change of port clears it.** Switching to another port, finding one or adding one drops your level, and the port-change note, in every open chart tab, says which level was cleared and which now stands. The level is then read from the stations nearest her. With the simulator, that is chart datum until its first reading at the new port. With a real vessel, it is the reading where she is, which a change of port does not move. Type your level again if it holds at the new port. A refused change, or a pick of the port already in force, clears nothing."));
c.push(H2("7.4  Wind and sea"));
c.push(P("Real wind and wave observations from nearby public buoys push the simulated vessel off track. Where no buoy in reach reports them, NOAA's forecast for the hour does (7.4.1). There is no environment card. What the weather is doing to the vessel is reported under the chart's compass rose (4.1): the wind (its speed, its gust and the direction it blows from) and the sea (its height, period and direction). The Navigation card (4.8) gives SET / CRAB, the resulting drift and the angle the vessel is holding into it to stay on the line."));
c.push(NOTE("SIMULATOR ONLY", "Environmental forcing is a property of the simulator. Against a real vessel the console reports no wind, sea or density: the rose's wind line reads `wind sim only`, it has no sea line, and the DENSITY row reads `-- (sim only)` (7.4.1). The WATER LVL and Current rows and the Navigation card's SET / CRAB are still reported, but nothing the console does changes how the vessel behaves. The water does that."));
c.push(P("On a real link the console does not read the buoys or the water's density at all, and the session recording carries no buoy rows. The next simulator link starts both again. A wind or sea you set yourself, and the on/off switch below, are kept across it."));
c.push(P("The forcing can be overridden or switched off, but over the API only. Send `POST /api/env` with any of the wind and sea fields, or `enabled:false` for a deterministic calm run: no wind, no waves and no tidal stream applied to the simulated vessel, while the Current row still shows the forecast. Switched back on (`enabled:true`), it reads the buoys and the water's density at once. No control on screen changes it. This is by design, because the setting is for rehearsal only."));
c.push(H3("7.4.1  Reading the weather rows"));
c.push(P("**The current row is not the set.** Current is a forecast of the stream at her position (a prediction, not a measurement), given as its speed and the direction the water flows toward, in degrees true. SET / CRAB, on the Navigation card, is the total drift acting on her, wind leeway and stream together, with the direction it sets her toward, and her crab angle (her heading minus her course made good)."));
c.push(P("**The set on a vessel that does not report one.** The guard, the planner and the hold margins all size themselves to the set on the telemetry. A vessel link that reports no set of its own is given NOAA's forecast of the tidal stream at the vessel's position instead, and the SET / CRAB row says “stream forecast”."));
c.push(P("That is what the console then works to, and the wind's leeway is not in it. In a strong wind, the total set on the vessel is larger than the row says, and so are the margins she needs."));
c.push(P("**The wind and the sea** are the first two lines under the compass rose. The wind's line reads `wind 8.2 G12.4 kn 270°`: its speed, its gust after the G, and the direction it blows from. The sea's line reads `sea 0.45 m 6.1 s 270°`: the significant wave height, the period, and the direction the waves come from. With no sea reported there is no sea line. On the rose the sea's arrow points the other way from that direction, toward where the waves are going (4.1)."));
c.push(P("Both are blended from the nearest NOAA buoys. Rest the pointer on the rose for its tip, which says where each was read from and gives the age of the oldest report in the blend. A buoy whose last report is over two hours old is left out while a fresher one is in reach."));
c.push(P("**A forecast in place of a buoy.** Where no buoy in reach has reported the wind within two hours, the console takes NOAA's forecast for the hour, and the same for the sea. Near the US coast that is the National Weather Service's forecast, and elsewhere NOAA's global wind and wave models. Its line under the rose then ends `~`, and the rose's tip names whose forecast it is in place of an age. Each line is judged on its own, so a buoy's wind can stand beside a forecast sea. A passage has a forecast of its own, for the hours she will be in each section (8.7.8)."));
c.push(P("A forecast is a model's estimate for a grid square, not a measurement at the vessel. The global models' squares are up to 55 km across and do not represent a harbor's shelter, so no wave forecast is taken where any corner of the square is land. There, and on a lake, the sea is estimated from the wind, and its line ends `~` as a forecast's does. The tip says which it is."));
c.push(P("G on the wind's line is the buoys' own peak gust, blended like the wind. Beside a forecast wind it is the forecast's own gust. The simulator's gusts reach it, up to twice the mean, with their own timing and veer. With no gust reported, they take the simulator's default size."));
c.push(P("**The density row** is the water's density at the surface at the vessel, worked out from the salinity and temperature measured at the nearest stations, or an estimate. A `~` after it means part of it is estimated, and the tooltip says which. The simulated hull's drag and wave drift use it. Between fresh and salt water it changes the wind-driven drift by about 1%, and until the first reading the simulator uses fresh water. Like the wind and the sea it is the simulator's: on a real link it reads `-- (sim only)`."));
c.push(P("**Before the first reading** the Density row says why it has none: `waiting for a GPS fix`, `reading the nearest stations`, `not read yet - the last read failed`, or `environment switched off - not read`."));
c.push(H3("7.4.2  The current the simulator sets her by"));
c.push(P("The Current row is the tidal stream at the vessel's position, built from NOAA's tidal current predictions at the stations round her and, where a model covers the water, that model calibrated to those stations. The simulated vessel is set by the stream at wherever she is, moment by moment, so a run up a river meets the flood or the ebb as it strengthens and slackens along the way."));
c.push(P("Hover the row to see what it was built from: the stations, how far off each is and its share, and the model with its correction, or why no model is in it. Where there is neither a station within 3 km nor model water, the row says so and the simulator applies no stream there."));
c.push(P("If a source cannot be read (a model's server not answering), the row says what failed and when it will be asked again: after a minute, then after 2, 4 and 8 minutes, then every 15 minutes."));
c.push(P("At New Castle the stream is NOAA's predictions for the Piscataqua; at Lewes, the Delaware Bay model with the stations; at Honolulu and Pago Pago, the PacIOOS models."));
c.push(H3("7.4.3  Buoys drift in the simulator"));
c.push(P("A floating buoy lies anywhere within its watch circle (6.4.2), and in the simulator it is not where the chart prints it. The chart page gives the simulator its floating buoys, each with its circle, and each buoy within 2 km of her is laid downstream of its charted position by the stream at the buoy."));
c.push(P("It lies at the edge of its circle in a stream of 1 knot or more, that share of the radius in a weaker one, and at its charted position at slack or in a calm run. It swings round as the stream turns, over a couple of minutes."));
c.push(P("The chart draws each buoy that lies off its charted position as an orange ring, with a dashed line back to where it is charted. A mooring buoy moves within its own circle, with no boat modeled on it; a buoy whose depth the chart does not give stays where it is charted."));
c.push(P("**Her passes by them.** As she passes a buoy the simulator writes down, in the session log, her hull's least clearance from where the buoy really lay and from where it is charted, how far off its charted position it lay, and its circle."));
c.push(P("A pass within a meter of her hull is a strike, and the banner says it: the buoy, how far the stream had laid it from its charted position, and her clearance from that position. No card lists her passes. The planner, the clearance guard and Punch Out still use the charted positions: the drift tests the margins they plan with, and does not steer her."));
c.push(P("Her passes and strikes are counted from where she was last put down. A Reset, a Spawn here, and a change of port or vessel start them over; the session log keeps every pass."));

// 8 ---------------------------------------------------------------------------
c.push(H1("8  Direct behaviors"));
c.push(P("These need no survey plan. All of them require ARM, and all of them route clear of the keep-out model."));
c.push(H4("The Path planning card"));
c.push(P("Everything you draw a path with is on two cards. The Path planning card holds the Transit (8.2), Passage (8.7) and Go-To (8.1) tabs, and the Survey card holds survey planning: its Kind row chooses a Bounded survey, a Pattern (chapter 9) or a Search (10), and WAYPOINTS on its head edits the plan's waypoints (9.6). Both are in the controls window when that window is open, and otherwise on the chart, where ▾ folds a card to its tabs. The Path planning card is always loaded. `SURV` on the button column shows and hides the Survey card, the choice is kept in that browser, and a hidden card stops nothing."));
c.push(P("Each card shows the tab last chosen on it, so the Survey card can stay on its Survey tab while you set a Go-To point on the other. The chart draws for one tab at a time: the one chosen last on either card."));
c.push(NOTE("A TAB ONLY CHOOSES WHAT THE CARD SHOWS", "DRAW, in the card's head, is what makes a click on the chart draw, so a click made to look at the chart never adds a point to a plan. Each card has a DRAW of its own, for the tab that card shows. Pressed while the other card is drawing, it takes the chart for its own tab."));
c.push(H4("Drawing a path on the chart"));
c.push(P("On the Survey card or the Path planning card:"));
c.push(STEPS([
  "Choose the tab for what you are drawing. A tab with nothing drawn yet arms the chart itself when you choose it.",
  "Otherwise press DRAW in that card's head. Waypoints never arms itself, because a click there adds a waypoint. On that tab the button reads EDIT.",
  "Click the chart. While the chart is drawing it says so at its top: DRAWING SURVEY PATTERN · ESC TO STOP.",
  "Press ESC, or Draw again, to put the chart back to panning. Add to plan, Follow, Sail passage and Go do the same.",
]));
c.push(H4("Route rules"));
c.push(P("ROUTE RULES, under every tab of the Path planning card, is what every behavior routes by, a survey and a search included: Min depth, Water, Buffer, Open water, Channel first, Natural channels, Channel rocks and the chart features kept clear of. This is the only place they are set. The command bar has no Buffer or Min depth. The speeds she is run at are on the Engineering card (4.9), and the survey speed is on the Survey card too (9.1)."));
c.push(P("Open water, Channel first, Natural channels and Channel rocks each change how the next route is planned, and re-plan nothing already planned. The exception is the LINES table's transit and RTH rows, which are routed again when any of the four changes."));
c.push(P("Route rules starts folded to one line that names its values (“min 2 m · buffer 5 m · water auto”), so a tab's own controls are not buried under it. Click its heading to open it, and again to fold it. A fold you set is kept in that browser."));
c.push(H4("Waypoints and end of plan, and the rest of the card"));
c.push(P("WAYPOINTS AND END OF PLAN, under Route rules on every tab of that card, holds the arrival radius (Arrival m), the approach radius (Approach m) and the End of plan (11.1, 11.5). It starts folded the same way. The plan as a whole (its waypoints, its length and CLR PLAN) is at the card's foot."));
c.push(P("The card's type is large, and the card is wide enough to keep its rows on one line. The Survey card opens at the chart's left edge, the Path planning card to its right, and the ROC card to the right of both. Each folding section's title (these two and the Survey tab's five) is larger, bold and light blue, over a light blue line, so the sections are easy to tell apart at a glance."));
c.push(P("A gray note under a control appears only when it adds to what the control shows, such as the run a lead adds, an eased turn's spiral, or a speed no selector can show. It does not repeat the control, so with no lead, or with Arc, there is no note."));
c.push(H2("8.1  Go-To"));
c.push(P("Go-To sends the vessel to a point. She drives there, around anything in the way, and station-keeps on arrival, unless End of plan is RTH (the default). Then she is sent home (11.5), after the plan's End wait if one is set. Give it from the chart menu (8.1.1) or from the card's Go-To tab (8.1.2)."));
c.push(FIG("path-planning-goto.png", "The Path planning card on its Go-To tab: click the point or type it, and the tab gives its bearing, range and time before anything moves.", { maxIn: 4.6 }));
c.push(H3("8.1.1  Sending the boat to a point on the chart"));
c.push(P("From the chart menu:"));
c.push(STEPS([
  "ARM the console (2.2) and make sure the transmitter's autonomy switch is forward. The GO-TO HERE row is grayed until the vessel is armed and clear of E-STOP, and says so beside itself.",
  "Right-click the point on the chart and choose GO-TO HERE.",
  "Read the banner: it says whether the route was direct or routed, and how many waypoints it used.",
  ["If no clear route exists, the command is REFUSED and the blocking feature is highlighted (see 13.2). The point stays on the Go-To tab, to correct and send with GO (8.1.2)."],
  "On arrival she station-keeps there, unless End of plan is RTH (11.5). Then she goes home, after the End wait if one is set.",
]));
c.push(P("The menu row is a shortcut to the command and does not bypass the arm gate. Before it commands, GO-TO HERE fills the Go-To tab with its point (latitude, longitude, bearing and range), so a Go-To the console refuses (for example a point well inland, 8.1.3) leaves the point there to correct and send with GO. A point on the shore or a pier, within reach of water she can hold in, is held off, not refused (8.1.3)."));
c.push(H3("8.1.2  Sending the boat to a typed latitude and longitude"));
c.push(P("The card's Go-To tab takes a typed or clicked point, and shows the run before anything moves:"));
c.push(STEPS([
  "Choose the Go-To tab on the Path planning card.",
  "Type the point's latitude and longitude, or click it on the chart. The tab arms itself while it has no point, and Draw moves it. A click only places the point.",
  "Read the bearing, range and time at the transit speed that the tab shows. They are for a straight line. The route Go plans goes round the keep-outs and can be longer.",
  "ARM the vessel. GO is live once she is armed.",
  "Press GO. It sends the same command as the menu's GO-TO HERE (8.1.1).",
]));
c.push(H3("8.1.3  Where she holds at the point"));
c.push(P("**The point you pick is where the vessel will hold**, so it is treated as a hold point, not just a destination. Where the chart was read, a point is refused for where it lies only when there is no water she can hold in within 150 m of it, or within 20 times the buffer if that is more, as with a point well inland or far into a wide shoal. The banner names the distance searched."));
c.push(P("**A point inside a keep-out but within that reach** (on a pier, on the shore or a little inland, on a charted hazard, or in water too shallow for the hull) is not refused. The vessel holds off it, at the nearest clear water in any direction, with the whole circle it is allowed to wander clear of the buffer. The banner and the Intent card say what the point sat in and how far off it the vessel will hold."));
c.push(P("**A vessel moored at the point counts like a pier.** A point inside the clear water kept round a vessel that the AIS shows not under way (moored, at anchor or stopped) is held off her in the same way, and the banner names her (6.5.10). This applies to a Go-To's point, HOME, a Transit's last point and a passage section's end."));
c.push(P("**Where no chart was read.** With no chart coverage at all (13.4), the point is not checked. She drives straight to it and holds there, and the console says she is driving direct, unverified. Where the chart over the point could not be read, or the point lies in a gray UNREAD square, the command is refused and nothing is sent (9.5.6)."));
c.push(P("**The clear water round the hold point.** The vessel is also told how much clear water there is round its hold point. Inside that circle it comes straight back when the tide sets it off station. Set beyond it, it takes the way off and does not drive an unchecked bearing back, and the console plans a routed return through the same planner as everything else. The vessel card says SET OFF STATION while that is happening."));
c.push(P("That circle is measured clear of the AIS contacts the console can see as well as the chart, so a vessel moored near the hold point shrinks it, and the routed return goes round her."));
c.push(P("**The speed on station.** Station-keeping, whether at a Go-To point, at HOME, at the end of a plan or on the guard's hold, is flown at the slowest speed that makes way against the set, not at the speed the vessel arrived at. The speed selectors set the next leg's speed. The one exception is an in-extremis escape's hold, which keeps the escape's speed."));
c.push(P("**Leaving it, she turns first.** A motion begun from a hold, from idle or from a standstill (a Go-To, an RTH, a Transit, a survey's Start, End of plan's return home, or a passage's next section) keeps that slow speed until her bow is within 30 degrees of the course she steers onto her first leg. Then she takes the run's own speed. The course she steers is her line-follower's own: a point a little way along the leg, crabbed into the set. The Intent card says she is turning onto her first leg and at what speed, and the RUN block's Speed row agrees with it."));
c.push(P("A vessel already making way when you give the command is not slowed by this. If her bow has not come round within 180 divided by her turn rate, plus her steering settle, plus 5 seconds (18 s on the DriX, 9.5 s on the small-class boat), the slow start is let go. A note says so (kept in the history), and the run's own speed follows."));
c.push(H3("8.1.4  Finding the Intent card"));
c.push(P("The Intent card is a section of the MISSION STATUS card, not a card of its own. To find it:"));
c.push(STEPS([
  "Look at the MISSION STATUS card on the chart window (4.3). If it is closed, click the MISSION pill where it stood.",
  "Read its section headed INTENT — WHAT AND WHY, below the RUN block and above HISTORY. Scroll the card if it runs long.",
  "Command a Go-To, Transit or RTH, or Upload a plan. The section then says what she is doing, why the route was planned the way it was, and what she intends next. With nothing committed or commanded it reads “No plan committed”.",
]));
c.push(H3("8.1.5  Previewing a route before she moves"));
c.push(P("A Go-To, a Transit or an RTH cannot be previewed, because GO, GO-TO HERE, Follow and RTH each plan the route and send it in the same press. A survey plan and a passage can be seen before she moves. To see one:"));
c.push(STEPS([
  "For a survey or search plan, ARM and press `Upload` (11.2), but not Start. The approach and every transit are routed and drawn, the banner and the Intent card (8.1.4) say how, and the plan waits for Start. Upload never changes what she is doing.",
  "For a passage (diesel hulls), press PLAN PASSAGE but not SAIL PASSAGE. The plan is drawn, and planning it moves nothing (8.7.3).",
  "For a Go-To, read the bearing, range and time on the Go-To tab before GO (8.1.2). They are a straight line, not the route.",
  "For a plan's way out and way home, open `LINES`. Its transit and RTH rows give the routed length and time to line 1 and home from the last line (9.7). Those two routes are not drawn.",
  "Before Start or SAIL PASSAGE, look on the chart at whatever the banner and the Intent card flag (6.4.13).",
]));
c.push(P("For a Go-To, Transit or RTH the nearest thing is the simulator. Send it there and watch it (8.6)."));
c.push(H2("8.2  Transit"));
c.push(P("A transit is a line you draw for the vessel to follow. Use it when you want her to take a specific path instead of the router's."));
c.push(H3("8.2.1  Following a line you draw"));
c.push(P("On the card's Transit tab:"));
c.push(STEPS([
  "Choose the Transit tab. It arms itself while it has no line. Press Draw to add to one.",
  "Click the chart to lay down a single- or multi-segment line.",
  ["`Undo` removes the last point, and `Clear` discards the line."],
  "ARM the vessel and press `Follow`.",
]));
c.push(P("The drawn line is a guide. Each leg is still routed clear of keep-outs, and the vessel keeps right in channels. The last point is where the vessel holds. With End of plan RTH, the default, her return home starts there (11.5). That point is held off a keep-out, or a vessel moored there, exactly as a Go-To point is (8.1.3). The banner that gives the route also says where she will hold and why, and reports a detour as `routed clear of keep-outs`."));
c.push(H2("8.3  Hold"));
c.push(P("Hold makes the vessel station-keep at the present position. It is the immediate answer to “stop where you are but stay under command”."));
c.push(H3("8.3.1  Holding her where she is"));
c.push(STEPS([
  "Make sure the vessel is armed: Hold, like every direct behavior, requires ARM.",
  "Press `Hold` on the command bar. She station-keeps at her present position.",
]));
c.push(P("The vessel is told how much clear water it has where it stopped, so a hold beside a structure re-approaches straight only within that water (8.1.3)."));
c.push(H2("8.4  Return-to-Home"));
c.push(P("Return-to-Home drives to HOME on a routed path and station-keeps there. HOME is set automatically at the first fix, moved by SET HOME HERE on the chart menu (8.5), or taken from a Remote Operations Center (section 12). A ROC under way is a moving home, and the return chases it. One lying still is returned to like any other HOME, and chased once she gets under way (12.3)."));
c.push(P("A HOME set at a berth, on a pier, on the shore, in water too tight to hold in or beside a ship moored there is held off when water she can hold in lies within reach of it (150 m, more on a wide buffer). The return then ends at the nearest clear water to it, and the banner says so (8.1.3). A HOME beyond that reach (well inland, say) is refused, as is one that no clear route reaches. That is why 8.5 asks you to read the banner when you place one."));
c.push(P("A return refused because no way round was found can still have a way home, one that lies beyond the water the console searches (13.2). Send her to a point on the way with a Go-To, then press RTH there."));
c.push(H3("8.4.1  Sending her home"));
c.push(STEPS([
  "Make sure the vessel is armed: RTH, like every direct behavior, requires ARM.",
  "Press `RTH` on the command bar.",
  "Read the banner while the way home is planned, which takes seconds, or a minute when the chart is read wider. If something withdraws the press meanwhile, nothing is sent and the banner says what withdrew it (8.4.2).",
  "She drives to HOME on a routed path and station-keeps there.",
  ["From a hold or a standstill she first turns onto the way home at her slow speed, and takes the transit speed once her bow is on it (8.1.3).",
   "With no position fix she is sent straight home, untested against the chart and the vessels, and the banner says so. Verify the path by eye."],
]));
c.push(H3("8.4.2  While the way home is planned"));
c.push(P("**The press is kept while it is routed.** With HOME within 50 km, the way home is planned in one chart box, in seconds, or in a minute when the chart is read wider. The press stands through that time unless something withdraws it. If something does, nothing is sent, and the banner says what withdrew it."));
c.push(P("**What withdraws it** is what withdraws the way home planned as a passage (11.5): STOP, PAUSE, HOLD or E-STOP, a new link, HOME moved, the guard's escape (whether or not she takes it), another command from this console, or her being commanded elsewhere. A survey she would have broken off is not recorded. A route refused to a HOME that has since moved is withdrawn, not refused. A hold is waited through, except by End of plan."));
c.push(P("**What counts as moved, or as another command.** A HOME taken from a ROC moves with the ship, so only a change to another HOME counts as moved. For your RTH and the low-fuel RTH, another command is one pressed after the RTH. A Go-To pressed first (a lock transit's leg, say) that lands while the RTH is routed is the older word, and the RTH is sent over it."));
c.push(P("The guard's own upkeep of her plan, a passage's next section going out and the passage rejoined by itself at a Go-To's end are the console's own upkeep, not another command, so the RTH is sent over them too. A command from another window is seen only as her behavior changing, and still withdraws it. End of plan's RTH is withdrawn by any command that lands."));
c.push(P("**Asked again.** End of plan's RTH and the low-fuel RTH are asked again after HOME has moved or after the guard's escape, since neither is your word against going home. End of plan's banner then says End of plan RTH WAITING. After a withdrawal by the guard's escape, the low-fuel RTH waits until the guard has commanded no escape for two of its re-solves (about 12 seconds), whatever level it last showed, before it is asked again. A window that does not supervise plans nothing for End of plan."));
c.push(P("While one of the guard's alarms stands (IN EXTREMIS, an escape REFUSED or NOT ACKNOWLEDGED, the HELM warning), the withdrawal is said in a note and the alarm stays up."));
c.push(H2("8.5  Set Home"));
c.push(P("HOME is where Return-to-Home drives to (8.4). It is set automatically at the first fix, and you move it from the chart menu."));
c.push(H3("8.5.1  Setting HOME"));
c.push(P("From the chart menu:"));
c.push(STEPS([
  "Right-click the chart and choose SET HOME HERE. HOME moves to the point you clicked.",
  ["To make the vessel's own position HOME, right-click over the vessel itself. Do that at the launch point, before arming, unless HOME is coming from a Remote Operations Center."],
  "Read the banner. The console tests the point the way a return's hold point is tested: against the chart, the vessels the AIS shows not under way round it, the hold radius and the set. It warns if a Return-to-Home now would not hold her at it, or if no chart was read there to check it against.",
  ["A warning says what the return would do: `would hold her N m off it, at the nearest clear water, if it finds a route to that water`, or `would be REFUSED`. It says why: what the point sits in (a ship moored there, by name) or how little clear water it has.", "Set Home does not look for the route to that water. A basin behind a lock, or a lagoon not joined to hers, has none, and a return there is refused. With survey lines on the plan, open `LINES`. Its RTH row plans the way home from the plan's last waypoint and shows a refusal there (9.7)."],
  "If it warns, set HOME again on water she can sit in. For HOME on a dock, a tender or a ship, place a Remote Operations Center instead (section 12).",
]));
c.push(NOTE("CHECK WHERE YOU PUT IT — RETURN-TO-HOME DRIVES THERE",
  "HOME is a destination, not a label. A HOME on land, inside a charted structure, in water too shallow for this vessel or too tight to hold in, or beside a ship moored there, is held off to the nearest clear water when water she can hold in lies within reach of it (150 m, more on a wide buffer: 8.4). Beyond that reach (well inland, say), a return to it will be REFUSED, and the refusal comes during the mission."));
c.push(P("The warning does not stop you, because the point you picked is the point you asked for. Read that banner. A Remote Operations Center is confirmed before it takes effect, and a ship-borne one lets HOME move."));
c.push(P("The command refuses when no link is up. It also captures the vessel's own reported fix if it is ever called without a point, and refuses that when the link has produced no fix yet, because a HOME taken from stale telemetry is a place the boat is not."));
c.push(H2("8.6  Simulator-only controls"));
c.push(TBL(["Control", "Does"], [
  ["SPAWN HERE (chart menu)", "Right-click a point to place the vessel there: a clean slate where you choose. HOME becomes the spawn point, the chart is read round it at once (the old area's keep-outs are dropped first when the spawn is outside them), and the AIS feed is re-pointed round her when she lands outside the area it covers"],
  ["`Reset`", "Power-cycle the simulator: full energy, back at the operating port's spawn (the vessel's own where no port is chosen), plans cleared, SAFE. The energy override, if it was on, stays on, and the note says so. It asks first even in the simulator, as the questions about something you would lose do (CLR PLAN, deleting or dropping a survey, dropping a passage), and those about a check left out (an Upload without routing). The rest, such as Arm, Start and latching E-STOP, the simulator answers for you"],
  ["energy pill", "Click to report energy as full and stop the drain, for rehearsing a long mission quickly. While it is on, the low-fuel monitor is off. It stays on through Reset, Spawn here and a vessel or port change, until clicked again"],
], [1500, 7860]));

c.push(P("After a Reset the page reloads itself fresh, as if the console had been shut down and restarted, so the track and the plan are gone from the chart."));
c.push(P("**The live readings start over** at a Reset, a Spawn here, and a change of port or vessel. The wind and sea, the water density, the water level with its surge, and the current are read again at once where she is put down, and their timers start from zero."));
c.push(P("What was read in other water is dropped at once, and the row shows no reading, usually for a few seconds, until the new one is in. What was read close by stays up until then, its age beside it."));
c.push(P("A water level you typed is yours, not a reading. A Reset keeps it, and a change of port clears it (7.2)."));
c.push(H3("8.6.1  Putting the boat somewhere else"));
c.push(P("In the simulator, to put the boat where you want her:"));
c.push(STEPS([
  "Right-click the point on the chart and choose Spawn here. On a real link the row is grayed and reads sim only.",
  ["To bring her up at another operating port's spawn instead, disarm and pick the port on the top bar (4.2.1)."],
  "Read the note: “Spawned at” the point, “energy full, SAFE, no plan; home is the spawn point.” She comes up there at once, as from a fresh start, and any run she had is gone. A ROC that was HOME is no longer HOME.",
  "If the banner reads “Reading the chart round the spawn point…”, wait until the Nogo row reports the zone count, or `clear — none charted`, and the depth floor (6.2.1).",
  "ARM her again before you command her (2.2). The committed plan is kept. Upload it again to run it (11.2).",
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
c.push(P("Nothing on screen turns the weather off. Turning it off is a request you send the console, from a PowerShell window on the computer it runs on (7.4). To rehearse with no wind, waves or stream:"));
c.push(STEPS([
  "Start the console in the simulator (3.1). Its port is 8791 unless you started it with `--port`. Put your port in the requests below.",
  "Send the first request below. The reply's environment reads enabled=False, meaning no wind, no waves and no tidal stream are applied to her. The Current row still shows the forecast.",
  "Rehearse. The switch holds through Reset and Spawn here, until you turn it back on or restart the console.",
  "Send the second request to put the wind, the sea and the stream back.",
]));
c.push(CODE([
  "# calm: no wind, no waves, no tidal stream",
  "Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8791/api/env -ContentType application/json -Body '{\"enabled\": false}'",
  "# the weather and the stream again",
  "Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8791/api/env -ContentType application/json -Body '{\"enabled\": true}'",
]));
c.push(P("To set the wind and sea yourself instead, send any of `wind_kn`, `gust_kn`, `wind_from`, `hs_m` (the wave height, meters), `tp_s` (the period, seconds) and `wave_from` the same way, for example `{\"wind_kn\": 15, \"wind_from\": 270}`. The directions are in degrees, and name where the wind or the waves come from. `{\"auto\": true}` puts the buoys' readings back. The session record lists each request as ENV CFG."));
c.push(H2("8.7  Passages"));
c.push(P("**The passage tab.** A long passage has its own tab and its own line, on diesel hulls. Its points are dropped on the chart or typed. The last point is the ARRIVAL, and a point clicked again is a FUEL STOP. READ CHART, PLAN PASSAGE and SAIL PASSAGE are on the tab. A passage is read along its way as a corridor of chart tiles, never as one box, so the box limit does not apply to it."));
c.push(P("**Plan passage plans its two ends first:** the harbor she leaves and the one she makes for are planned in detail as soon as the coarse plan is in, each on a chart read of its own, so a harbor she cannot leave or enter is reported NOT SAILABLE, with the reason, before she sails. The ends are planned on the chart alone, with no AIS read, and the banner says so. A plan may be sailed hours later, and each section's end is held off the vessels not under way in the read taken as it is sent (8.7.4)."));
c.push(P("**A Go-To past 50 km on a diesel hull is planned as a passage:** the Passage tab's line is set to the point, read, planned, both ends planned, and sailed a section at a time. If it is refused at any step, the banner says why and the plan stays on the tab. A battery hull's long Go-To is planned in one chart box of up to 2 degrees on a side."));
c.push(H3("8.7.1  Planning and sailing a passage"));
c.push(P("On the card's Passage tab (diesel hulls):"));
c.push(STEPS([
  "Press Draw and click the chart to drop the passage's points, or type a latitude and longitude and press ADD. Her position is the departure, and the last point is the ARRIVAL.",
  "Click a point again to make it a FUEL STOP, marked with an amber ring and FUEL. Click it again to undo.",
  "Press READ CHART before departure, because a long passage can take several minutes the first time. Move the line clear of any water it draws gray (8.7.2).",
  "Press PLAN PASSAGE. Every fuel leg must arrive with the RTH reserve (4.3.2). Where one does not, put a fuel stop before the point marked red and plan again (8.7.3).",
  "Read what it reports. A harbor she cannot leave or enter is reported NOT SAILABLE, with the reason. The forecast along the passage follows it (8.7.8).",
  "ARM her and press SAIL PASSAGE (8.7.4).",
  "At a fuel stop she holds and waits. Press CONTINUE PASSAGE, beside Start, to send her on.",
]));
c.push(H3("8.7.2  Reading the chart along a passage"));
c.push(P("A chart read round a box stops at 2 degrees on a side, about 120 nautical miles. For a passage, draw it on the card's Passage tab and press READ CHART on it. The console reads every chart tile within 5 km of the boat and the line's points, and shows its progress on the panel."));
c.push(P("It ends with a summary: how many tiles, the most detailed scale that charts each, any water no chart covers near the line (drawn gray), and any tile it could not read (press READ CHART again, and tiles already read answer at once). Everything read is kept, so the passage's chart is on hand before she sails, offline too."));
c.push(P("Reading a long passage for the first time can take several minutes, so do it before departure. While she runs, the console also reads the chart ahead of her by itself, so the clearance guard's own chart reads round her come from tiles already read. Reading the chart moves nothing."));
c.push(P("**Read the chart before you plan.** A route through water no chart covers, or within 100 m of it, is refused, and a passage's route is no exception. READ CHART draws that water gray near the line, so you can move the line clear of it before you press PLAN PASSAGE."));
c.push(H3("8.7.3  Planning a passage and its fuel"));
c.push(P("PLAN PASSAGE plans a long passage and checks its fuel (diesel hulls). Draw the passage on the Passage tab, where her position is the departure and the last point the arrival. Click a point to make it a FUEL STOP, shown as an amber ring and FUEL, and click it again to undo. Press PLAN PASSAGE. The console reads the chart along the line and plans the whole passage in the background. A low-fuel RTH or an RTH you press past 50 km while it plans withdraws it (11.5.2)."));
c.push(P("**The fuel** is checked leg by leg between the fuel stops, at the transit speed. The first leg is checked from what is aboard now, and each leg after a fuel stop from a full tank. Every leg must arrive with the RTH reserve, 20% of the tank unless you have set another on the Survey card (4.3.2). Change the reserve and the passage on the chart is judged again. A leg that does not says how far she gets before she is down to it, marked red on the chart. Put a fuel stop before there and plan again. With a Harbor kn set (6.2.2), the miles inside each port's ring are charged at the harbor speed where it burns more a mile."));
c.push(P("**On the chart** the plan is drawn as a pale dashed line on a dark casing, so it stands out on the pale chart, with a circle round each port and a yellow mark on each narrow stretch. The Passage tab's own violet line, and the passage once sailed, are drawn on the same casing."));
c.push(P("The violet line is the draft, from her position through your points, so once the passage is planned it is no longer drawn, and it does not follow her while she sails. The white line is the passage, and your numbered points stay. Edit a point, or drop the passage, and the violet line comes back."));
c.push(P("**Out of a port the plan leaves by water.** The water round each port and the narrow stretches are planned in detail as she comes to them, by the console's own planner. Inside the 4 km circle round each port, the plan may cross what its 100 m grid calls land (a berth, or a channel too narrow for the grid) only where no water way leads out, and then as little as it can. The fuel monitor's way home is judged the same way, so from beyond an island her distance home is the way round."));
c.push(P("A first plan of a long passage reads every chart tile along it and can take several minutes. Planning it again takes seconds. Changing the line drops the plan. Planning a passage moves nothing."));
c.push(H3("8.7.4  Sailing a passage a section at a time"));
c.push(P("SAIL PASSAGE sails the passage a section at a time (diesel hulls). With a passage planned and every fuel leg arriving with the reserve, ARM her and press SAIL PASSAGE on the Passage tab. The passage is cut into sections of about 20 km, each ending at a port or at clear water she can hold in."));
c.push(P("**Each section goes out ahead of her.** The console plans each section in detail, against its own chart, and sends it a whole section ahead of her, in the window that supervises. The second section goes right after the first, and each later one as she enters the one before, so she always has about an hour of route beyond the section she is on. The chart image over the first section is read when the passage is planned, so SAIL PASSAGE sends at once."));
c.push(NOTE("KEEP THE CHART WINDOW AWAKE", "Keep the browser from putting the chart window to sleep. A window that sleeps longer than the hour of route she has in hand plans nothing, and she holds at the end of what she has."));
c.push(P("**Through a harbor.** A section that leaves or makes a port is planned the way a Go-To is through the harbor, so she leaves and enters a harbor by the console's own way through it (the channel's starboard side, its buoys) rather than along the passage's first rough line. Just outside the harbor she joins the passage line at the bend onto its long straight run (at least 3 km out, in clear water) and follows it from there. The sections out at sea follow that line. With a Harbor kn set, she is held to it within Harbor m of each port she leaves or makes (6.2.2)."));
c.push(P("**Each section is planned at its own water:** the lowest tide predicted along it over the hours she will be in it, from the stations nearest it (not the level at the boat now), and at chart datum where no station is within 75 km. A manual water level can lower it, never raise it. The passage's line and banners say the level each section was planned at. The clearance guard still judges the water she is in at the level she is in."));
c.push(P("**A section's end is held off** a pier, or a ship moored there, as a Transit's last point is (8.1.3), and the banner of the send says so (Sail passage's, the next section's sent ahead of her, Continue passage's and the way home's), with where she holds, how far off and why. An end with no clear water to hold at within reach is refused, and the refusal names its cause: the ship, the land, or too little water."));
c.push(P("**A section inside the transit standoff is said.** Where the water leaves no room for the transit standoff on a leg of a section, the banner of the send says how many legs and why, and to expect the guard to slow or hold her there. The Passage tab's line says it while she sails that section. Plan passage says it of the two ends."));
c.push(P("**Where she holds.** At the end of the last section sent she holds when no console window is open to plan the next section, or when it could not be planned (the banner says why). At a fuel stop she holds and waits for you. CONTINUE PASSAGE, beside Start, sends her on. She leaves this hold as she leaves any other, turning onto her first leg at her slow speed and then taking the transit speed (8.1.3). At a port it waits until the fuel aboard reaches the next port with 20% of the tank, and says how much she needs (under the energy override the leg is judged from a full tank, as at planning)."));
c.push(P("**The recording follows the passage:** every five minutes, and as she enters each section, the window that supervises records where she is on it, with the section, what is left to its end and to the next port, her speed made good and the fuel she will reach that port with (14.1)."));
c.push(P("**At the arrival the mission is over**, and End of plan answers as it does at the end of any plan. With RTH she goes home after the End wait, if one is set (11.5), and goes along the passage when home is more than 50 km away (8.7.7). With Loiter she holds there. The arrival banner says which. A passage sailed for a survey that starts far from her is the one exception: at its arrival the console uploads the survey and starts it (9.5.5). The passage is kept with the plan, so a reload or a restart keeps it. The x beside Continue passage drops the passage but does not stop her."));
c.push(H3("8.7.5  Leaving the passage and coming back to it"));
c.push(P("If you command anything else while she sails (a Go-To, an RTH, Hold, Stop), the console records where she left the passage, and CONTINUE PASSAGE brings her back to that point and on."));
c.push(P("**A Go-To given while she sails ends back on the passage:** at the Go-To's end, End of plan RTH does not send her home. She goes back to where she left the passage and sails on by herself, without asking you. Give a second Go-To before she gets there and she goes back after that one instead. An RTH, Hold or Stop after the Go-To leaves the passage waiting for CONTINUE PASSAGE. If the way back cannot be planned she holds at the Go-To's end, the banner says why, and the console tries again every minute."));
c.push(H3("8.7.6  Diverting a passage to refuel"));
c.push(P("To refuel somewhere the passage did not plan:"));
c.push(STEPS([
  "Right-click the port on the chart and choose DIVERT THE PASSAGE TO HERE. She goes there and waits, and End of plan RTH does not send her home from it.",
  "Press CONTINUE PASSAGE, beside Start, to send her on. At a port it waits until the fuel aboard reaches the next port with the RTH reserve, and says how much she needs.",
]));
c.push(H3("8.7.7  Home along the passage"));
c.push(P("HOME ALONG THE PASSAGE (diesel hulls). On a passage with home at one end of it (where it left from, or where it arrives), RTH with home more than 50 km away takes her home ALONG THE PASSAGE, back the way she came or on to its end. It goes a section at a time, each planned as she comes to it and sent ahead of her as an RTH, exactly as the passage itself is sailed. She holds at the end of the last section sent, and waits at a port for CONTINUE PASSAGE."));
c.push(P("Your RTH does this, and so does End of plan RTH at the passage's arrival, or at the end of a plan you give after it. Anywhere else on the passage (the end of a Go-To from a fuel stop, say), a far End of plan RTH is refused, because she may be in the middle of it. Home along the passage is also refused when home is a ROC's (it moves), when she is far off the passage, and when the fuel aboard does not reach the first port on the way with 20% of the tank."));
c.push(P("**The fuel on a passage.** With home more than 50 km from the plan's end and a passage on the plan, the Fuel row shows what is left at the end of the plan, not the whole way home on one tank. While a passage is being sailed, the low-fuel alert does not send her home. It alerts at the RTH reserve."));
c.push(H3("8.7.8  The forecast along a passage"));
c.push(P("Once a passage is planned, the console reads NOAA's forecast along it: the wind and the sea in each section for the time she is expected there, leaving now. The Passage tab shows one line under the plan and a row for each section, with the time she is there, the wind (where it is from, its speed, and its gust after a g) and the sea (its height and period). A period marked ~ is estimated from the height, and a sea marked est. is estimated from the wind, where no wave forecast covers that water. Hover a row for who issued each figure."));
c.push(P("**The times are still water's.** Each section is timed at the passage's speed from the moment the forecast is read, and no wait at a fuel stop is counted. The forecast is read again when you press SAIL PASSAGE, and every 30 minutes while she sails, from where she is. Of a passage longer than 48 sections, the rest are read as she nears them."));
c.push(P("**Wind limit kn and Sea limit m**, on the Passage tab, are your limits for a passage. Both are blank, which is off, until you set them, and they are kept with the plan. The wind limit is judged against the forecast's sustained wind, from 1 to 100 knots, and the sea limit against its significant wave height, from 0.1 to 15 m. A gust is shown and not judged, and neither is a sea estimated from the wind."));
c.push(P("**Above a limit the console warns and asks. It commands nothing.** The tab's line says how many sections are above your limits, its rows mark the figures that are, and the chart marks each such section with an amber triangle and the figure. When the forecast is read, the console also says which sections are above your limits and between which times: with the plan in its banner while that banner still stands, and in a note otherwise. SAIL PASSAGE and CONTINUE PASSAGE then ask before they send anything, in the simulator too. While she sails, one banner says when a section ahead goes above a limit, and she sails on unless you hold or divert her."));
c.push(P("**The fuel allows for the weather.** Each fuel leg is charged what the forecast's wind and sea cost her: the time a head wind adds, or the extra fuel to hold her speed over the ground. Weather that helps her is not counted on. The plan's line on the tab gives what was allowed for the forecast over all its legs, and the plan's banner gives each leg's charge while it stands. A leg that no longer arrives with the RTH reserve is refused as any such leg is (8.7.3), and the refusal says when the forecast alone is the cause, because it may ease."));
c.push(P("**A forecast that cannot be read stops nothing.** Her fuel is then judged in still water and no limit is checked. The tab's line and a note say so, and the console asks again in five minutes. A forecast read more than 90 minutes ago is no longer charged to her fuel."));
c.push(P("**Where it does not apply.** A way home sailed along a passage (8.7.7) is not read. With the simulator's weather switched off (7.4), the forecast is still shown and none of it is charged. Weather set by hand is what the tab then shows, and its line says so. A Go-To past 50 km and a survey that starts far from her (9.5.5) sail a passage, and get the same look at the forecast before they sail."));
c.push(P("A forecast is a model's estimate for a grid square, not a measurement at the vessel (7.4.1)."));
// 9 ---------------------------------------------------------------------------
c.push(H1("9  Planning a survey"));
c.push(H2("9.1  The three-click pattern"));
c.push(P("**The Kind row.** The row under the Survey card's head chooses what the card plans: BOUNDED, PATTERN or SEARCH. The one the card shows is lit. Bounded and Pattern show the same sections, which this manual calls the Survey tab, and Search shows the search patterns of chapter 10, which it calls the Search tab. WAYPOINTS, on the card's head, shows the plan's waypoints for editing (9.6), which it calls the Waypoints tab, and pressed again goes back to what the card showed before."));
c.push(P("While Search or Waypoints shows, neither Bounded nor Pattern is lit, and the survey's own kind has a dashed outline. Press the outlined one to go back to the survey as it stands. Pressing the other one changes the survey's kind, and where an area is closed that drops a Punch Out (9.8.1)."));
c.push(P("**Pattern or bounded.** Bounded and Pattern differ in how the lines are laid. PATTERN, the default, is the three-click survey below: nothing bounds the lines, and the Area row is hidden. BOUNDED fills a survey area with the lines, an area you draw or import (9.3). An area drawn earlier is kept while you are on Pattern, but it is not shown and not used. The choice between them is saved with the plan, and a survey you bring back with its edit button brings its own choice back with it."));
c.push(FIG("path-planning-survey.png", "The Survey card on its Survey tab with one survey committed (S1) and under way: the steps strip, then the AREA, LINES, LEAD AND TURNS, LIMITS and SURVEY WINDOW sections, then Punch Out, Add to plan and Reset, and the survey table at the foot.", { maxIn: 7.0 }));
c.push(H4("The steps strip"));
c.push(P("At the top of the Survey tab a strip lists the six steps of a survey in the order they are worked: 1 Area, 2 Lines, 3 Limits, 4 Punch Out, 5 Add to plan and 6 Upload. A step that is done carries a tick. The step to take next is lit, and under the steps one sentence says what it is. Where there is something to press, one button under the sentence takes the step."));
c.push(P("The button presses the same control you would press yourself: the card's Draw, Punch Out or Add to plan, or the command bar's Upload or Start. Every check and question of that control still applies. Where the button cannot be pressed, a line under it says why, for example that she is not armed. While you are drawing, the strip says which click it waits for. While she is under way on the survey it counts the lines run, and the sixth step reads Under way."));
c.push(P("The sixth step reads Start once the plan is aboard, and Tile where the area on the card is too large for one tank (9.3.5). For an area already cut into tiles the strip sends you to the Tiles card, which lists the tiles and gives their next step. A step with a warning sign is blocked, and the sentence says by what: a chart that could not be read at Punch Out, or Add to plan refused (9.8)."));
c.push(H4("The Survey tab's sections"));
c.push(P("The Survey tab is laid out in the order a survey is planned, in five sections that have headings and fold like ROUTE RULES. Click a heading to fold or open it. A fold you set is kept in that browser. Under the sections a line numbers the next two steps, 4 Punch Out and 5 Add to plan. Those two buttons, what they report and the Plan B note are outside the sections, so no fold hides what the punch says. The survey table (9.9.3) is at the foot of the tab."));
c.push(P("1 AREA holds, on Bounded, the Area row (9.3), and on Pattern a line on how the pattern is drawn. 2 LINES holds Align, Inverted, Spacing, Direction and what the pattern works out to."));
c.push(P("LEAD AND TURNS holds Lead in/out and Turn shape. You set these for a hull and a sensor and then mostly leave them, so it starts folded to one line naming each: “lead none · arc turns”. An eased turn this hull cannot fly says NOT AVAILABLE on that line."));
c.push(P("3 LIMITS holds Max depth (9.4), RTH reserve %, the fuel she is to come home with (4.3.2), and Survey kn, the speed the lines are run at. Survey kn is the same setting as the Engineering card's (4.9): set it on either card, and both show it. It is one speed for every survey in the plan. A change applies at once, during a run too, and the pattern on the card is worked out again at the new speed (11.1.4). While she is under way on the survey, a note under the field says that a change also reaches the lines she is running."));
c.push(P("The line at the foot of 3 LIMITS gives the Min depth and the Buffer in force. Both are set under Route rules on the Path planning card, with the chart features she keeps out of."));
c.push(P("The SURVEY WINDOW section holds Start, Duration h and the water strip (9.9.7). It starts folded to one line that says what is set."));
c.push(H4("Drawing a survey pattern"));
c.push(P("On the Survey card:"));
c.push(STEPS([
  "Make sure PATTERN is lit on the Survey card's Kind row. With no pattern drawn yet, pressing PATTERN from Search or Waypoints arms the chart, which then says DRAWING SURVEY PATTERN · ESC TO STOP at its top. If it does not say so, press DRAW in the card's head.",
  "Click the start corner of the area, the corner the lines are laid out from. Where the vessel starts the survey is decided at Punch Out (9.9).",
  "Click the opposite (diagonal) corner.",
  "Click a third point. Its distance from the start sets the line spacing, and its bearing sets the line direction.",
  "Check the lines. All three control points stay draggable: drag one to adjust, and the pattern regenerates live.",
  "Press `Punch Out` (9.5), then `Add to plan` (9.8).",
]));
c.push(P("Parallel lines fill the box automatically as a lawnmower route. The line count is derived from the width divided by the spacing, so you never type it."));
c.push(NOTE("LINE COLORS", "A pattern not yet added to the plan, and a search pattern too, is cyan and labeled PREVIEW — not in plan, both before Punch Out and after it. The committed plan's lines are yellow, with their L# labels, and what she has run of them is magenta: each stretch as she runs it, and a done line (the table's ✓) magenta along its whole length. The magenta is this page's record of each line, so it holds through a refresh and a console restart, both of which drop the blue trail. Green is used only for the route uploaded to the vessel."));
c.push(H3("9.1.1  Moving the whole pattern"));
c.push(P("A crosshair grip sits at the center of the pattern, labeled `move`. Use it when the pattern is right but in the wrong place. Redrawing it by hand will not reproduce the same spacing."));
c.push(STEPS([
  "Find the crosshair grip labeled `move` at the center of the pattern. The corner handles win where the two overlap, so reshaping a small pattern stays possible.",
  "Drag the grip. It translates every control point by one delta, so the pattern moves with its shape, spacing and direction preserved exactly.",
]));
c.push(H3("9.1.2  The default spacing"));
c.push(P("Until you set the spacing, it is 3 × the shallowest charted depth in the box (in the area, on Bounded). That depth is the shallowest sounding or depth contour charted inside it, and a depth band's lower limit only where it has neither. It is the depth as charted, at chart datum, with no tide. Water the punch would not keep is not counted: shallower than its floor (the hull's, or the survey's Min depth if that is deeper) or past its Max depth."));
c.push(P("After the first two clicks the lines move to that spacing as soon as the chart answers; an area's lines start at 5 m until then. The note under Spacing says the depth and where it came from. When there is none (nothing charted, a chart read that failed, or water with no chart), the note says so in amber, the spacing is left as it was, and you set it."));
c.push(P("Placing C, dragging it, or typing a Spacing makes the spacing yours, and the default never changes it again. While it is still the default, moving the box or the area, switching Bounded, or typing a Direction reads the water again. A Punch Out made before the chart answers stands, and the note says what the default would have been. The default is a starting point: set the spacing your sensor and the job need."));
c.push(P("**A default never asks for more lines than the pattern draws.** A pattern draws at most 600 lines. Where the default would ask for more (a wide area at a shallow depth's spacing), it is raised to the least tenth of a meter whose lines fill the area or box. It is still the default, and the note under Spacing says so. When the box or the area changes, it starts again from the default. A spacing you set, or one an area's file gives it (9.3.2), is never raised: the pattern then stops short, and the hint under it says THE PATTERN DOES NOT COVER THE AREA YOU DREW."));
c.push(H2("9.2  Adjusting the pattern"));
c.push(TBL(["Control", "Effect"], [
  ["Align (Start / Center / Finish)", "Where the leftover margin across the area goes"],
  ["Spacing m", "Type to force a spacing instead of setting it by the third click. Until you do, it is 3 × the shallowest charted depth in the box or area (9.1.2), and the note under it says where that came from"],
  ["Auto / Manual (beside Spacing)", "Auto is that default, read again whenever the box or area moves. Manual makes the spacing yours. Typing Spacing or placing the third point chooses Manual; pressing Auto goes back to the default"],
  ["Direction°", "Type to rotate the whole pattern to a bearing, keeping spacing and box"],
  ["Shortest / Manual (beside Direction)", "Shortest turns a bounded area's lines to the direction with the shortest total path (9.2.3). Manual leaves the direction yours. Typing Direction or moving the third point chooses Manual for that pattern"],
  ["Lines / Line len / Width", "Derived readouts showing what the current pattern is, in one strip of captions over values under Direction (every tab has one: its readings, not settings)"],
], [2400, 6960]));
c.push(H3("9.2.1  Adding a lead-in and lead-out"));
c.push(P("On the Survey tab:"));
c.push(STEPS([
  "Open LEAD AND TURNS: it starts folded, so click its heading.",
  "Type the Lead in/out figures, and choose meters or seconds with the selector beside them. Seconds are converted at the survey speed, and 0 is none.",
  "Press Punch Out. It applies the leads and checks the extra water is clear, and the note under them gives the run they add to each line.",
]));
c.push(P("Lead in/out makes each line's run longer than its coverage. The lead-in is run on the line before the coverage starts, so her steering and IMU have settled by the first usable ping. The lead-out carries her past the end of the coverage before the turn begins. Each survey keeps its own leads and turn shape."));
c.push(H3("9.2.2  Choosing the turn shape"));
c.push(P("Turn shape, in the same section, chooses the reversal between lines. ARC, the default, steps straight into its curve at the line end, so the hull overshoots and settles onto the next line. A lead-in is there to hide that settling."));
c.push(P("EASED ramps into and out of the curve, so the helm moves at a steady rate and she rolls onto the next line already straight. It costs a little more water past the line ends and about twice the waypoints. Eased needs a vessel that declares a steering settle time, and is offered only where the approach radius allows it (11.1). Where it is not offered, the note under Turn shape says so."));
c.push(H3("9.2.3  The direction with the shortest total path"));
c.push(P("The length of line it takes to cover an area is about the same whatever way the lines run. The rest of the path is not: the number of lines, and so of turns, the hops between stretches of water the chart cuts the lines into, and the water lost at the line ends all change with the direction. In an area with an irregular outline the difference is often several percent of the whole survey."));
c.push(P("Shortest, beside Direction, finds the direction for you. It applies to a Bounded survey, where the area stays put while the lines turn. A three-click box is laid out from its diagonal, so turning its lines changes the water it covers, and the button is not offered for one. Nor is it offered for a tile of a tiled area, whose lines keep the direction its sides were cut at (9.3.5)."));
c.push(STEPS([
  "Draw or import the area (9.3) and let the lines appear.",
  "Set the spacing, or leave it on Auto.",
  "Press Shortest. The note under Direction counts the directions as it searches them, which takes a second or two.",
  "Read the note: the direction found, its path and the share of the area's clear water it covers, and what the direction it replaced came to.",
  "Press Punch Out as usual. If a punch was already on the card, it is punched again for you at the new direction.",
]));
c.push(P("The search measures every whole degree. At each one it lays the lines, cuts them where Punch Out would cut them (the chart at the survey's depth limits and standoff, the area's holes, and a channel the lines cross), orders them as the vessel would fly them, and adds up the lines, the turns and the hops. A bearing and its opposite are the same lines flown from the other side of the area, and both are measured."));
c.push(P("A direction is not allowed to win by covering less. Every run gives up half a spacing at each end to its turn, and a run shorter than the hull's minimum line is dropped, so a direction that cuts the water into many short runs flies less line and leaves more water out. Water left uncovered is therefore counted against a direction at twice the line it would take to cover it."));
c.push(P("The figures in the note are an estimate made to compare directions. Punch Out makes the plan, and its own total is the one to plan with. The punch can come out a few percent shorter than the estimate, because it pulls a line end back where the turn beyond it does not fit, which the estimate does not model."));
c.push(P("Shortest is a choice that stands, as Auto spacing does. While it is lit, the direction is searched again whenever the area is redrawn or moved or the spacing changes, and the next area drawn or loaded from a list is searched too. The direction on the card is kept unless another is shorter by more than half a percent, so the lines do not swing between two directions that are as good as each other. A direction you type, or set by moving the third point, is yours and is left alone, and so is a survey loaded back for editing. If a depth limit, the buffer, a lead or the turn speed changes afterwards, the note says so in amber, and pressing Shortest searches again."));
c.push(H2("9.3  Constraining the area"));
c.push(P("On BOUNDED, the survey's lines fill an area you draw or import, rather than the box of the three clicks. With no area yet, the card's Draw arms the chart to draw the area, and so does pressing BOUNDED when that changes the kind or brings the survey back from Search or Waypoints. Once it is closed, Draw moves A, B and C instead, which then set only where the lines start and their spacing and direction."));
c.push(H3("9.3.1  Drawing a survey area"));
c.push(P("The Survey tab's AREA row draws an arbitrary boundary polygon:"));
c.push(STEPS([
  "Press BOUNDED on the Survey card's Kind row.",
  "With no area yet, pressing BOUNDED arms the chart, which then says DRAWING SURVEY AREA · ESC TO STOP at its top. If it does not say so, press the Area row's Draw or DRAW in the card's head.",
  "Click the chart to drop the area's corners.",
  "Click the first point to close it (Close does the same).",
  "Set the lines with A, B and C. Once the area is closed, the card's Draw moves them, and they set only where the lines start and their spacing and direction.",
]));
c.push(P("While its Draw is on, the corners show as dots, and a dot can be dragged. Out of Draw, the area is its line alone. Survey lines clip to that polygon rather than the rectangle. Show hides or shows it, and it still clips while hidden. Clear deletes it."));
c.push(H4("How the lines fill the boundary"));
c.push(P("**With a boundary closed, the lines fill the boundary.** They are laid across the whole of it at the survey's Direction and Spacing, so turning the lines or changing the spacing keeps the boundary full of lines from edge to edge, and none drop out at its corners. A, B and C still set the direction and spacing, which side the survey starts from, and where the leftover margin goes (Align)."));
c.push(P("Line len, Width and Lines then describe the boundary. Along an edge the lines are not parallel to, the gap between the edge and the nearest line can be up to one line spacing."));
c.push(H3("9.3.2  Importing a survey area from a file"));
c.push(P("IMPORT brings in an area drawn somewhere else:"));
c.push(STEPS([
  "Press BOUNDED on the Survey card's Kind row, so the Area row shows.",
  "Press the Area row's IMPORT and pick a GeoJSON, KML or CSV file of up to 20 MB. Ctrl- or Shift-click to pick several files (9.3.4).",
  "Read the banner: it says what was read. The chart is taken to the area.",
  "A file of one area replaces the area on the card: set up the pattern, Punch Out and Add to plan as usual. A file of several areas becomes a list (9.3.3).",
]));
c.push(H4("What a file may hold"));
c.push(P("**What a file holds.** From GeoJSON and KML each polygon is an area (a line that closes on itself counts). A CSV holds one corner a line, latitude then longitude, or a header that names the columns (lat or latitude, lon or longitude, or Y and X). A header column naming each corner's area (an id, a block, a target, a name) makes one area of each of its values, named by it. An area whose name comes back further down a CSV, after another's, is another area of that name, numbered: North, South, North (2)."));
c.push(P("**What is refused.** An outline that crosses itself, or an area over the 180th meridian, is refused in those words, and names left alike in a list are numbered: North, North (2). A file that cannot be used changes nothing, and the banner says why. A KMZ is a zipped KML: unzip it and import the .kml inside. A file in projected coordinates must be exported in WGS 84 (latitude and longitude)."));
c.push(P("**An area of many corners.** Corners that lie on a straight edge are dropped as the file is read (within 1 mm of the edge), so an exported outline keeps only the corners its shape needs; the banner gives how many the file had. An area may keep up to 20,000 corners."));
c.push(P("**Holes.** An area's holes (a GeoJSON polygon's inner rings, a KML polygon's inner boundaries) come in with it, up to 200. No survey line runs through a hole. Each line is cut at its edges and the pieces either side are kept, and the chart draws the hole open inside the area. A hole that crosses itself, encloses nothing or lies outside its area is left out, and so is each past the 200th. The banner says which."));
c.push(P("**The file's line spacing.** A file may give an area its line spacing as `line_half_width_m`: a GeoJSON property, a KML placemark's extended data, or a CSV column holding one value down the area. The value is taken as the spacing itself, in meters, and set as if you had typed it, so the depth's default never replaces it (9.1.2). The banner and the note under Spacing say where it came from. Where a spacing you set on the card stands, the file's is not laid, and the banner says so and how to use it. A value that is not a number from 0.1 to 10,000 m is said and not used."));
c.push(P("**Latitude first.** GeoJSON gives longitude first. A file that names EPSG:4326 and writes latitude first, as some exports do, is read latitude first where that puts its area nearer her, and the banner says so; one written longitude first, or naming CRS84, is read longitude first."));
c.push(H4("What the banner and the chart show"));
c.push(P("**The banner** says what was read: the corners, the area and where it is from her. It also names anything left out or not used, such as a hole it cannot use or a spacing that is not one, and anything read another way, such as a CSV read longitude first or a GeoJSON read latitude first. In the controls window the file picker opens there, and the area appears on the chart."));
c.push(P("**On the chart** the area is a lilac line on a dark casing, with a lilac band just inside it, so it stands out on any chart and against the pattern it frames. It is drawn under the buoys, beacons and charted dangers, the AIS contacts and the plan, so it never hides them. An area drawn by hand is drawn the same way, and What is this line? (a right-click on the line) names either."));
c.push(H3("9.3.3  Surveying a file of several areas"));
c.push(P("**A file of several areas** becomes a list under the Area row: one survey for each area, in the order to run them. Each row is named from the file (a name, an id, or both). The list starts in the SHORTEST RUN from her: nearest first, with no leg of the run crossing another. The first area comes onto the card, ready. For each area in turn:"));
c.push(STEPS([
  "Set up its pattern on the card.",
  "Press Punch Out.",
  "Press Add to plan. The survey added takes the area's name, and the next area comes onto the card by itself at the same line direction. Its spacing is its file's own where the file gives one (9.3.2), and otherwise the default for its own water: 3 × its shallowest charted depth (9.1.2).",
  "Check the next area's spacing before you punch it. The last survey's spacing stands only until the default lands, or where the chart gives no depth, and every area is different.",
]));
c.push(H4("Working through the list"));
c.push(P("A survey added without a spacing point passes no direction on: the next area gets the default direction, and the banner says so. Importing a list while you are editing a survey, or with a punched pattern on the card, asks before it puts the first area there. The plan runs the surveys in the order you add them."));
c.push(P("On the chart the list's other areas are dashed, in the same lilac on the same dark casing with the band inside, each with its number in the run (✓ once it is in the plan, and dimmed). What is this line? names each by its number and name, and says whether it is in the plan."));
c.push(TBL(["In the list", "What it does"], [
  ["Click a row", "Shows its actions"],
  ["Load", "Puts that area on the card instead, asking first if that would discard an edit, a Punch Out or a pattern you moved (not while Punch all is running)"],
  ["↑ / ↓", "Moves the area earlier or later in the run"],
  ["Remove", "Takes the area out of the list; importing the file again brings it back"],
  ["Shortest run", "Puts the list back in the shortest run from where she is now"],
  ["Clear list", "Asks, then drops the list; the surveys already added stay in the plan. A list that also holds tiles drops them too, and the question says how many"],
], [2400, 6960]));
c.push(SP());
c.push(P("The tiles of a large area are not rows of this list. They are listed on the Tiles card (9.3.5), and the list's header says how many it holds."));
c.push(P("A row reads ✓ and its survey once that area is in the plan. Delete the survey and the row is open again. Importing the same file again brings the same list back in your order, with the tiles its areas were cut into (9.3.5), and a different file replaces it."));
c.push(P("On Pattern, with a corner added to the area by hand, after importing a single area or after Clear, the area on the card is no longer the list's. What you then add is an ordinary survey, and the next area does not come on. The console keeps the list, so it is still there after a reload. RESET clears it with the plan."));
c.push(H3("9.3.4  Importing several files at once"));
c.push(P("In Import's file picker, Ctrl- or Shift-click to pick several files; their areas make one list, just as a file of several areas does. The files are taken in the order of their names, so picking the same files again gives the same list, its order kept. An area keeps its own name. An unnamed area alone in its file is named after the file, and the areas of a file of several carry the file's name first (blocks · Alpha)."));
c.push(P("The limits are for the files together: 200 areas, 150,000 corners and 20 MB. If any file cannot be read, none is imported, so that no area is left out of the list without your knowing. The banner names the file: pick again without it, or fix it. Picking one file works as described above (9.3.2)."));
c.push(H3("9.3.5  Tiling a large area"));
c.push(P("**An area too large for one tank** is cut into tiles with the Area row's TILE. Each tile is an area she can leave HOME for, survey and come home from on one tank or one charge. Its plan is also far smaller than the 20,000 waypoints the console takes in one Upload, which is the limit a large survey otherwise meets."));
c.push(STEPS([
  "Set HOME where she will be launched and refueled (8.5).",
  "Put the area on the card: draw it, import it, or Load it from the list.",
  "Set the pattern's Spacing and Direction. The tiles are cut for the spacing and direction on the card. With Shortest chosen, wait until the note under Direction gives the direction found: Tile is refused while the search runs.",
  "Press Tile. The question says what the area takes as it stands, how many tiles it is cut into, and how much of a sortie each takes.",
  "Press Confirm. The Tiles card opens with every tile listed, and the first tile comes onto the Survey tab's card.",
  "Press Plan all tiles on the Tiles card. Each tile is punched out against the chart and added to the plan, in turn.",
]));
c.push(H4("The Tiles card"));
c.push(P("The Tiles card is where a tiled area is run from. It lists every tile with its number, its share of one tank and where it stands, and above them it gives the one step to take next, in a sentence and a button. The `TILES` button beside the chart shows and hides it."));
c.push(P("**The card opens by itself** when an area is tiled, when a tile is put on the Survey tab's card, and when the area on that card is too large for one sortie as it stands. In the last case its step is Tile the area, which asks as the Area row's Tile does. A card the console opened closes again once there is no tile to list and no area to tile. One you opened or closed with the button stays as you left it until the next of those."));
c.push(TBL(["A tile reads", "It means"], [
  ["to plan", "Its plan is not made yet. Plan all tiles makes it."],
  ["planned", "Its survey is in the plan, and none of it is run."],
  ["aboard", "Its survey was uploaded from this card, and she has not been started."],
  ["under way", "She is surveying it. The row counts its lines as they are run."],
  ["3/8 lines", "She ran part of it and came away."],
  ["✓ surveyed", "Every line of it is run."],
  ["⚠ plan by hand", "Its plan could not be made for you. The row says why."],
]));
c.push(P("**The next tile** is the first one listed that is planned and not yet surveyed. Its row carries a bar at its left edge. Click a row for its actions: Earlier and Later move it in the order the tiles are flown in, Show puts it on the Survey tab's card and takes the chart to it, and Remove takes it out of the list."));
c.push(P("**Plan all tiles** does for each tile what Punch Out and Add to plan do by hand, with the same checks. Stop planning ends it after the tile being punched. A tile whose punch was refused, or did not finish, is not added: press Show on its row, then Punch Out and Add to plan on the Survey tab, where the clearing of blocked lines is at hand (9.5.1)."));
c.push(P("The card sends nothing of its own. Its Upload is Upload from on the tile's survey, and its Start is Start, each with its own checks and its own question (9.9.5, 11.2)."));
c.push(P("**A tile more than 50 km from her** goes out by a passage (9.5.5). Upload tile plans the passage to the tile's first line and the tile reads aboard, Start tile asks and sails it, and the tile reads under way while she sails. At the arrival the console uploads the tile and starts it."));
c.push(H4("How a tile is sized"));
c.push(P("A tile is charged its lines at the Survey speed, a half turn for each line at the Turn speed, and the way out from HOME to its nearest corner and back from its farthest at the Transit speed. That may take no more than what one tank gives a sortie, less 10% left in hand, with the RTH reserve (4.3.2) kept on arrival home. With the reserve at 20%, a tile is therefore sized to bring her home with about 28% of the tank. A tile also holds no more than 600 lines and about half the waypoints one Upload takes, counted with the points of the turn after each line. The fewest tiles that meet all three are made, 200 at most."));
c.push(P("A tile is a rectangle laid to the survey lines: two of its sides run along the lines and two run square to them, except where the area's own boundary is its side. The cuts lie along the lines first, so a tile is a band of whole lines and no line is run twice at a seam. A band is cut across its lines as well where that makes fewer tiles, or where a band of two lines is still too long for one tank. A corner of the area too small to hold a line is left out, and the question says how many and how large."));
c.push(P("**A tile keeps the tiling's direction.** Each tile carries the line direction its sides were cut at. When a tile comes onto the card its lines are laid at that direction, so they run along its sides, whatever direction the survey added before it had. Shortest does not turn a tile's lines: its button cannot be pressed while a tile is on the card, and the note under Direction says the direction is the tiling's. You can still type a Direction or drag the spacing point. The tile's lines then cross its sides, and each is cut where it meets one."));
c.push(P("The figures are an estimate in still water, made before the chart is read. Punch Out makes each tile's plan, and the preflight at Start checks the fuel of the plan she is sent (11.2.2). A tile whose punch comes out longer than the estimate is caught there."));
c.push(H4("Where the tiles go, and their order"));
c.push(P("The tiles are listed on the Tiles card, and only there. An area of a list is replaced by its tiles, in the run order where it stood, and the list's other areas stay under the Area row. Each tile is named after its area with its number (blocks · Alpha tile 3). The tiles are numbered in the order they are listed, so the first row is tile 1, the second tile 2, and so on. The number then stays with the tile wherever you move it. Its row's tip gives its line and its share of a sortie."));
c.push(P("On the chart each tile has its number written in the middle of it, the tile on the card included, with ✓ once its survey is in the plan. In a list that also holds areas that are not tiles, a tile's number reads T1, T2 and so on, and an area's number is its place among the areas, as the list under the Area row numbers it."));
c.push(P("**The run order.** An arrow joins each tile's number to the number of the tile listed next, which is the tile surveyed next. Follow the arrows from the first tile in the list to the last to read the order of the sorties. Move a tile up or down the list and the arrows follow the list, while each tile keeps its own number. An arrow into a tile whose survey is already in the plan is dimmed. A row that is not a tile breaks the chain where it stands in the list, and two tiles too close together on the chart to hold an arrow are not joined until you zoom in."));
c.push(P("The tiles start in the shortest run from HOME. Put them in the order your logistics need with a row's Earlier and Later on the Tiles card, or Remove one you will not survey. At the card's foot, Shortest run puts the tiles in order again from where she is now, and Clear tiles asks, then forgets every tile listed. The surveys already in the plan stay, and so does the area on the Survey tab's card."));
c.push(H4("One sortie at a time"));
c.push(P("A survey added from a tile is marked ⛽ new sortie on its row in the survey table. Upload sends the plan only as far as the survey before the next such mark, and its banner says UPLOADED ONE SORTIE and names the survey that waits. To run the tiles:"));
c.push(STEPS([
  "Arm her. The Tiles card offers Upload tile 1.",
  "Where End of plan is not RTH, the card offers Set End of plan to RTH first, so that she comes home from the end of each tile (11.5).",
  "Press Upload tile 1, then Start tile 1. She surveys the tile and comes home.",
  "Refuel her.",
  "Press Upload on the card for the next tile, then Start. Repeat until the card says every tile is surveyed.",
]));
c.push(P("A step that cannot be taken yet has its button off, with the reason under it. While she is under way the card says which tile she is on and how many of its lines are run. The same can be done from the survey table: click a tile's survey there and press Upload from, then Start (9.9.5)."));
c.push(P("**Upload on the command bar sends the next tile not surveyed.** Where the plan holds tiles and the surveys at its head are surveyed in full, Upload passes them by and starts at the first survey that is not, and a note says how many it passed. A survey that is part surveyed is not passed by. Upload from on a row, and the Tiles card's own Upload, send the survey they name."));
c.push(P("**Which tiles are surveyed is kept on the console**, beside the plan, so the card reads the same after a reload, in another browser and on another computer. The page sends what she has run every 15 seconds while she is on a line and at once when she leaves one. If the console does not answer, a note says so, the record is kept in this browser meanwhile, and it is sent again."));
c.push(P("**Marking a tile by hand.** Click a tile's row on the Tiles card. Mark surveyed records every line of its survey as run, for a tile she ran while no page was open on her. Mark not surveyed forgets what is recorded of it, for a tile you want flown again. Each asks first, and neither can be pressed for the tile under way. In the session record each is a `survey_marked` entry."));
c.push(P("Two tiles small enough for one tank together can go in one sortie: click the second one's row and press Sortie: on, which then reads Sortie: off. The preflight at Start still says when a plan needs more than one tank."));
c.push(P("**Larger near HOME.** A tile near HOME spends little fuel on the way out and back, so it holds more surveying than one far away. The area is cut across the lines into bands of whole lines, each as high as the square tile that fills one tank at that band's distance from HOME. Each band is then cut along the lines into tiles, and each tile runs as far as one sortie reaches. Every tile but the last of its band burns what a sortie may, and the tiles are close to square. A small area near HOME is cut into even tiles of whole lines where that takes no more tiles and leaves them squarer."));
c.push(P("**When HOME moves.** Each tile is sized for the HOME that was set when Tile was pressed, because the way out and back from that HOME is part of what it takes. Set HOME somewhere else afterward, or move her in the simulator, and the tiles no longer fit: from a nearer HOME each is far less than a tank, and from a farther one a tile can be more than a tank. The Tiles card then gives this first, with how far HOME has moved, and offers Tile again. Tile again puts the whole area back on the Survey tab's card and asks as Tile does, and on Confirm the new tiles replace the old ones. The surveys added from the old tiles are then asked about once: on Confirm those never flown are removed from the plan, and on Cancel all stay. A survey flown in whole or in part is always kept, and a note says how many were, since its lines are work done. Delete those from the survey table yourself if you do not want them. Where the list does not hold the whole area, the card says to clear the tiles, put the area on the card again and press Tile. Set HOME before you tile."));
c.push(P("**When the RTH reserve changes.** Each tile is also sized for the reserve that was set when Tile was pressed. Raise the reserve until a tile takes more than she may now spend, and the Tiles card says so first and offers Tile again. Lower it, and the tiles still fit and can be sent as they are. The card then offers Tile again after its other steps, for larger tiles. Set the reserve before you tile."));
c.push(H4("Running all the tiles"));
c.push(P("Run all tiles, on the Tiles card, sends each tile for you. Press it and answer its question, and the button reads Run all tiles: ON. From then on, whenever she lies within 150 m of HOME, armed, at rest, with the fuel the next tile takes and its reserve, the card counts down 60 seconds and then uploads that tile and starts her. Nobody is asked again. At the end of the tile End of plan RTH brings her home, and the next tile follows the same way, until every tile is surveyed."));
c.push(P("**She leaves by herself.** Keep her disarmed while anyone is near her, and arm her only when she may go. The count is there so that an arming at the dock is not an instant departure: disarm her, or press the button again, and she stays."));
c.push(P("While it waits, the card says what it waits for: her return, a refuel with the amount the next tile takes, an arming, End of plan set to RTH, the tiles' plans, or tiles to be cut again after HOME moved. Stop, Pause, Hold and E-STOP turn it off, and so does a tile left part surveyed, since whether to continue it or fly it whole again is your decision. A stop or an E-STOP given from another window, or by the console itself, turns it off too. A send that the console refuses turns it off as well, and the banner says why. The page must stay open, and a page that is reloaded has it off. In the session record each of its uploads and starts is the console's own, with Run all tiles as the reason."));
c.push(P("**It sends nothing over a hold.** While the guard holds her on station, during an escape, under a Hold or at a passage's hold, the card says she is held and waits, at HOME as anywhere else. She is at rest for the next tile only at the end of a way she was sent: home, to a point, along a transit or round a search. It also waits while another command is being sent, and while a plan or a passage that is not the next tile's is staged for Start."));
c.push(P("**A tile more than 50 km from her** is reached by a passage, and Start asks about a passage every time. Run all tiles turns itself off at such a tile and says so. Upload and Start on the card send it, behind that question."));
c.push(H4("When an area is not tiled"));
c.push(B("It fits one sortie as it stands: the banner gives its share of a sortie and its waypoints, and nothing is cut."));
c.push(B("It reaches too far from HOME, so that the way there and back alone takes more than a tile may: set a HOME nearer the area, or survey its far side from another port."));
c.push(B("It takes more than 200 sorties from this HOME: widen the line spacing, set a HOME nearer, or cut the area into parts and tile each. The banner gives the tanks its lines and turns burn, and the share of a tank that the way out and back takes on every sortie. An area far from HOME takes many more sorties than the tanks its lines burn, because every sortie pays that way first."));
c.push(B("HOME is not set, there is no bounded area on the card, or she is running a survey: the banner says which."));
c.push(H2("9.4  Depth limits for coverage"));
c.push(P("`Max depth` on the Survey tab is a coverage limit: do not survey deeper than this. Blank means deep water is fine. `Min depth`, under Route rules, is both the shallow edge of the coverage and the floor every route keeps above. It is never below the hull's own navigability floor, which every behavior always avoids and which you cannot survey your way around."));
c.push(H2("9.5  Punch Out"));
c.push(P("`Punch Out` trims the pattern to water the vessel can work. It fetches the chart for the survey area and clips every line out of land, structures, hazards, water outside your depth limits and the footprint of every vessel the AIS shows not under way, when the feed is fresh (a stale feed clips round nothing, and the summary says so). It reports what it did, including how many vessels it clipped round. Do not rely on a plan until it has been punched out."));
c.push(H4("Punching out a pattern"));
c.push(P("On the Survey tab, with the pattern drawn (9.1) and its depth limits set (9.4):"));
c.push(STEPS([
  "Press `Punch Out`.",
  "Read what it reports: what it clipped and why, how many vessels it clipped round, and the water level it cut at (9.5.3).",
  "Look for red joins on the chart. A reversal with no flyable turn, or a hop no router can route, blocks Add to plan. The console then strikes the blocking runs off for you, one at a time (9.5.1).",
  "When nothing blocks, press `Add to plan` (9.8).",
]));
c.push(H4("Navigation channels"));
c.push(P("Punch Out excludes a navigation channel where a survey spans across one. A coverage line that runs outside, into the channel and out again gets a gap there. A survey contained entirely within a channel is unaffected, and normal transits still cross it."));
c.push(P("**The channel is the one the chart draws.** A charted dredged area or fairway is the channel. A pair of channel buoys stands in for one only where the chart charts none, such as an inlet mouth, and only up to the charted channel's edge. A pair of buoys means two buoys of the same channel. Buoys are paired only within their own channel, by their charted names, so two channels that meet, or two harbors' buoys that stand near each other, make no channel between them."));
c.push(P("**The turns follow a stricter rule:** a reversal turn may only use channel water that the survey lines themselves occupy. If your lines run beside a charted channel, or were clipped out of one, the loops that connect them are not allowed to swing into it, even where the water is deep and the channel is not an enforced keep-out."));
c.push(P("A row of charted pilings will not stop a turn on its own. Piles are charted as individual points tens of meters apart, and a loop can pass lawfully between them, so the channel boundary itself is the line that is held. A survey drawn inside the channel keeps full use of it, and routed transits between separated survey regions may still cross the channel as ordinary navigation."));
c.push(H4("What the route rules enforce"));
c.push(P("Six checkboxes under Route rules, on the Path planning card, say what the keep-out model holds: `Land / shore / docks`, `Water shallower than floor`, `Aids & hazards`, `Dredged / restricted`, `Shipwrecks` and `Shipping channels`. They are shared: every behavior plans against the same model. `Shipwrecks` and `Shipping channels` start checked, and unchecking one disregards a rule:"));
c.push(TBL(["Unchecked", "What the console then does"], [
  ["`Shipwrecks`", "Every charted wreck, point and area alike, leaves the keep-out model for every behavior: survey, Go-To, RTH, search and the clearance guard. It only ever narrows. A wreck that `Aids & hazards` or `Land / shore / docks` has switched off stays off, and a wreck a charted sounding proves passable is counted as passed.\n\nA disregarded wreck keeps its chart symbol and loses its keep-out: a point's dashed red circle, an area's red fill. The no-go row reads `· wrecks off`, and every punch says how many charted wrecks it disregarded. Check the chart and the water before relying on it."],
  ["`Shipping channels`", "The two channel rules above are disregarded: a line keeps its coverage across a channel, and the reversal turns and the line order may use channel water. This is for the survey only: Go-To, RTH and transits still keep right in a channel (6.4). The punch summary says `shipping-channel rules OFF`."],
], [2400, 6960]));
c.push(P("**A pattern moved while Punch Out reads the chart.** The first Punch Out over new water waits for the chart. If a corner is dragged, or a Direction or Spacing changed, while it waits, the punch is made again of the pattern as it lies now, with the chart read for that place. A warning that is not about the pattern, such as PLAN NOT SAVED or an Upload's refusal, stays on the ALERTS card through Reset and Add to plan."));
c.push(H3("9.5.1  What Punch Out tells you about the turns"));
c.push(P("The reversal at the end of each line has to be a turn the vessel can hold at the plan speed. Where the line spacing is wide enough it is a simple half-circle. Where it is tighter than the vessel's own minimum radius, the console builds a teardrop loop instead, which reaches further past the line ends. It reports that excursion, along with the spacing a simple turn would need and the spacing needed at low speed."));
c.push(P("A teardrop can also appear in a widely spaced pattern, at a join where an area's edge or a keep-out left the two line ends closer together across the line than a half-circle needs; the console then says so and does not blame the spacing."));
c.push(H4("Fixing a turn that will not fly"));
c.push(NOTE("NO FLYABLE TURN", "If no turn fits clear of the keep-outs, that pair is drawn red and labeled NO FLYABLE TURN. Add to plan is refused until it is fixed."));
c.push(P("The button grays out, and the note under it names the pairs (right-click a red join to see which runs it joins), what refused each turn, and only the fixes that can work there:"));
c.push(B("draw the box so those lines end short of what refused the turn, or strike off one of the two runs;"));
c.push(B("slow the turn speed where the vessel could not track the loop;"));
c.push(B("widen the spacing where every turn is a teardrop;"));
c.push(B("keep the lines back from a navigation channel."));
c.push(P("It never offers a shorter lead, because the console has already tried the pair with no lead at all."));
c.push(P("When a reversal is refused because its loop would enter a navigation channel, the console says so in those words, the offending channel is outlined on the chart with the blocked spot marked, and the note under Add to plan says how far short of the channel the lines should end. If the channel itself is meant to be covered, the note says to draw the survey into it."));
c.push(H4("Clearing blocked lines"));
c.push(NOTE("CLEARING BLOCKED LINES", "When Punch Out leaves anything that blocks Add to plan or Upload, the console strikes the runs off for you, one at a time, and waits for each re-punch before it judges the next. It never presses Add to plan or Upload. You do."));
c.push(P("When the punch reports a block:"));
c.push(STEPS([
  "Watch the row under the refusal on the Survey card. It shows each step, and each run is flashed magenta on the chart before it goes. Its STOP button stops the clearing.",
  "Wait for the banner that says it is done: \"Cleared: N line(s) struck (X m, Y% of the coverage). Add to plan and Upload are not blocked (Upload's own route of the whole plan, on the chart as read now; Upload reads the chart again before it sends).\"",
  ["If it stopped after 20 strikes or 2% of the coverage, KEEP CLEARING carries on.", "If Upload's route still refuses a leg, the banner says which (below)."],
  "Press Add to plan (or Update, when you are editing a committed survey), then Upload.",
  ["Put them back restores what it struck."],
]));
c.push(P("**Three things block:** a red reversal, a red hop that Upload's own router cannot route either, and a join that a dry run of Upload's route of the whole plan refuses. Each strike is logged. The clearing strikes the run beside the most blocked joins first, then a run at either end of the pattern, then the shortest."));
c.push(P("**When it stops.** It stops when nothing is blocked. It also stops after 20 strikes or 2% of the coverage (KEEP CLEARING carries on), after four strikes in a row that cleared nothing, when you press Stop, or when you strike or restore a run by hand or press Add to plan. A stop for a change names it: the pattern, a chart read, the buffer, the chart image, an enforce box or the depth window. What it struck stays struck either way, and PUT THEM BACK restores it."));
c.push(P("**When it is done**, it routes the whole plan as Upload would and says so in the banner. If Upload's route still refuses a leg, the banner says which: a join striking has not cleared, a leg along one of the survey's own lines, or a leg outside the survey. Once you take over (a strike by hand, Put them back, Add to plan), a finished clearing does not start again at the next tide step."));
c.push(P("**The punch is held** while it runs, so every re-punch cuts the runs the same way. The live standoff moves with the current from second to second, and a punch cut at it could leave a different set of red joins after the same strike. The standoff is held at the highest live value of the last two minutes, rounded up to 0.1 m, and is only ever raised."));
c.push(P("The water level is held at the level when Punch Out was pressed, and the runs are cut again only once it moves 0.1 m or more, or when the update rebuilds the chart model. Both are taken once the chart has been read, so a change during the read is in the cut. A struck run stays struck through a water change."));
c.push(H4("Unblocking a committed survey"));
c.push(P("A committed survey holding a leg between its own lines that Upload refused has an UNBLOCK button on its Surveys row:"));
c.push(STEPS([
  "Press UNBLOCK on the survey's row. It loads the survey (unless it is already on the card) and presses Punch Out.",
  "Let the clearing run. It checks Upload's route even when nothing is red.",
  "When it is done, press UPDATE S#: it replaces the survey.",
  "Upload.",
]));
c.push(P("After the Update the button stays away until Upload refuses again. A leg that only ends in a survey, such as the approach from the boat, gets no button: no strike of its lines changes that water."));
c.push(H4("Staggered reversals"));
c.push(P("**Staggered reversals are flown as reversals.** Two lines that do reverse but whose ends are far apart along the line are what you get when the chart clips two neighboring runs to different extents. The console asks how far apart the two lines are across the track, which is what \"one line spacing apart\" means, and separately whether a generated turn can reach between their ends. When both are true, the pair gets a generated turn."));
c.push(P("The second test prevents a wrong refusal. A pair too far apart for any turn is a hop and is routed as one. Attempting it as a turn would fail, flag it red and refuse the whole pattern."));
c.push(P("**What is still reported.** A staggered pair judged as a hop rather than as a reversal gets no turn between its lines, and the boat is asked to come about at a single point. The punch readout counts these and says how far back along the previous line the next one starts. That distance is what makes one recognizable on the chart, because a pair 82 m apart along track and 10 m across looks like an ordinary neighbor at a glance."));
c.push(NOTE("WHAT TO DO ABOUT A STAGGERED REVERSAL", "Add to plan is not refused. The plan is flyable in the sense that the vessel will attempt it, and on open water she will swing wide at that point. Judge it the way you would judge any turn you can see. If the water beside that join is tight, extend the shorter of the two lines so the ends sit abeam of each other, or strike one of the runs off."));
c.push(P("The console does not widen its own reversal gate to catch these, because doing so would change routes on plans that run correctly as they are."));
c.push(H4("Red hops"));
c.push(P("**A red hop** (two lines that do not reverse, with no detour found between them) is put to Upload's own router as soon as the punch finishes. That router searches further than Punch Out does. If it finds a way round, the hop is redrawn amber and passes. If it cannot, Add to plan is refused for that hop too, because Upload would refuse the plan. While the router is still being asked, the note under Add to plan says it is checking."));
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
c.push(P("A survey is flown over hours, often over a whole tide, so Punch Out cuts the lines at the lowest water predicted along the survey's own lines over its flight, not at the water of the minute you press it. The flight runs from when she reaches the survey, after the plan before it, to when she finishes it at the survey speed."));
c.push(P("The predictions are read 24 hours ahead at most, and the summary says so when that cuts a long flight short. They are read the way a passage's sections are. A point counts at its low only with a tide station near it, else at chart datum, and chart datum when nothing could be read, so a tide predicted below chart datum is not allowed for then. A manual level you type into `Water m` wins when it is lower. It is never cut above the water she is in now."));
c.push(P("The punch summary says the level it cut at and where it came from. The cost is coverage, and it is said: water deep enough only nearer high water is left out of the lines."));
c.push(P("**When the level is read.** The level is read once for each drawing and survey speed and kept ten minutes, so every punch of one clearing is cut at the same level. A read that failed is tried again after a minute, and pressing Punch Out reads it afresh. If you change the drawing or the survey speed while it is being read, the punch is cut at chart datum and says to Punch Out again."));
c.push(P("The flight counts the turns at the turn speed, and the turns the punch lays are far longer than the drawing shows. So once the punch has laid them, the water is read again over the route it made, and the survey is punched again if that is lower. While a clearing holds its level below the prediction, the summary says the cut is at the level the clearing is held at, not the water now."));
c.push(P("**A punch goes stale when the water falls under it.** A tide-station update or a level you type keeps the punch while the water stays above the level it was cut at. It throws the punch away when the water falls 0.1 m under that level, or when the update rebuilds the guard's chart. The preview then goes back to the pattern as drawn, and Add to plan stays refused, saying so, until you Punch Out again. Otherwise, adding at that point would commit the pattern un-punched, with its lines straight through anything in the way and no turns between them."));
c.push(P("A console that has just started has no water level until its first reading from the tide station. The punch is kept while it waits, and the first reading is then measured from the level the punch was last judged at."));
c.push(H3("9.5.4  Reading the chart image"));
c.push(P("**The approach is checked against the same chart reading as the survey.** The console reads structures off the chart image that the published chart data does not carry, such as finger piers and float systems, and draws them in magenta. Water that has not been read appears clear, with no warning, so the reading has to cover every leg she will run."));
c.push(P("Upload reads the chart over the boat and the whole plan before it routes, the way Go-To, Return-to-Home and a drawn Transit do. If the boat is already lying in the surveyed water, this costs nothing. If it is some way off, Upload may take a moment longer while the chart there is read, and any structure found is bannered and drawn in magenta as usual."));
c.push(P("**A dashed line whose dashes each end in a dot is a symbol, not a structure.** The chart draws a cable way that way. The chart reading joins a pier drawn in pieces into one pier, but a chained line at least half of whose pieces end in a dot is left alone: it is not drawn in magenta, it is not a keep-out, and it is not counted on the Nogo row. A pier with a single dot at its head is still a pier."));
c.push(P("**Every chart reading is kept.** Every reading of the chart image in use is kept, and a structure two readings both found counts once. Water already read is not read again. A reading that cannot be made takes nothing away: every stretch of water not read is listed, and the Nogo row counts them until a later reading covers each one."));
c.push(P("**How much one reading covers.** One reading covers at most about a 0.9 km square at full detail, or about 3.5 km at the coarsest detail it accepts. Water too large for one reading is read along the way, in pieces that each fit. Upload reads the whole plan in one box when it can; when it cannot, it reads the transits leg by leg and then each survey's own water. Go-To, Return-to-Home, a drawn Transit and Set Home read their one box when it fits, and otherwise along the straight line to the point you commanded (a Transit, along the legs you drew). The route planned is the router's own, so the banner says \"along the straight line\". The extra readings the planning makes for itself, along a route that ran past the water read and out to an approach's seaward end, are read along those ways too."));
c.push(P("A passage's sections are read along their route the same way. A reading along a way reads only where it can find something. It keeps a structure only when it is attached to charted land, a shoreline or a dock, so open water is not read and raises no warning, while the water near a shore is read. It reads at most 16 stretches, the two ends first (the destination's, then her own) and then inward, so a harbor at either end is read before the open water between. A command reads the chart image for at most 30 seconds after its first stretch, and Stop ends the reading. A section the passage sends ahead while she sails is read to the 16 with no time limit. Once the route is planned, its own stretches that no reading covers are read too, within what is left of the 30 seconds."));
c.push(P("**A reading along a way that leaves stretches unread says so once.** The banner CHART IMAGE COMPARED IN PART says how many of its stretches near charted land or a dock were read, how many were not and why (past the 16, past the 30 seconds, tiles late, too large, another reading in progress), and whether they lie nearest the destination, nearest her, or on both halves of the way. Verify that water visually. A reading refused because the area is too large does not tell you to command it again, because the new reading would be as large."));
c.push(H3("9.5.5  Routes stay inside the chart that was read"));
c.push(P("**A route stays inside the water the chart was read over.** The console reads the chart over a box round the boat and the point you command her to, and has no chart data outside that box. A route that has to go a long way round can reach past the box, into water the console has never read. So a route that comes within 100 m of the edge of the water read is never sent."));
c.push(P("Go-To, Return-to-Home, a drawn Transit, Upload and Resume from here read the chart over that route instead and plan again, and the banner says so while it reads (\"reading the chart along it (1 of 3)\") and while it plans again. A read can take most of a minute when the chart service has to fetch the water, and each plan a few seconds more."));
c.push(P("If the route still runs past after three reads, or the chart cannot be read there, the command is refused and the banner says which. Command a point part of the way first, or, when the chart service did not answer, command it again once it does. A read that fails never takes away the chart already read: the console keeps it, and so does the clearance guard."));
c.push(P("A target further off than the console can read at all (2 degrees on a side) is refused at once. Resume from here reads further the same way. The automatic way round a contact and the vessel's own way back onto station do not: a way that would leave the chart is refused by name, and she stays where she is."));
c.push(P("**A plan far from the vessel goes out by a passage.** Upload routes the approach from the vessel to the plan's first waypoint on one read of the chart, and that read reaches 50 km, the distance past which a Go-To is planned as a passage. A plan that starts further off is never read as one box: from New Castle to Castine that box is most of two degrees, about 20 minutes of reading with the Nogo row saying only \"reading chart\"."));
c.push(P("On a diesel hull, Upload plans a passage to the plan's first waypoint instead (8.7) and sends nothing. The banner gives the passage's length, its sections and its time under way. Where her fuel level is known it also says what she arrives with, what the way home from there takes, and what that leaves for the survey. Start then asks once and sails the passage. When she arrives, the console uploads the plan from where she holds and starts it, and End of plan answers where that plan ends. An Upload from a survey is measured to that survey's own first waypoint, so a tile that lies far from HOME goes out the same way (9.3.5)."));
c.push(P("**On a battery hull the plan is refused**, because a battery hull plans no passage (8.7). The banner says how far the plan is and why no passage is planned: UPLOAD REFUSED, nothing read or sent. The same refusal meets a plan left from another port. Clear that plan, or load the one for where she is."));
c.push(H4("Surveying far from where she is"));
c.push(STEPS([
  "Press Upload, or Upload from on the survey's row, or Upload tile on the Tiles card. The console plans the passage to the survey's start and sends nothing.",
  "Read the banner: the passage's length and time, and the fuel it leaves for the survey. Check the passage drawn on the chart.",
  "Press Start and confirm the question. She sails the passage a section at a time (8.7.4).",
  "At the arrival the console uploads the survey and starts it. She surveys, and End of plan RTH brings her home, along a passage when home is more than 50 km away (8.7.7).",
]));
c.push(P("**The passage waits for Start.** Another Upload replaces it. Planning or editing a passage on the Passage tab drops it, and so does any new motion of hers. If the plan's first waypoint has moved since the passage was planned, Start refuses and says so, and Upload plans the passage again."));
c.push(P("**No question is asked at the arrival.** You may not be at the console when she arrives, so the console's own Upload asks no question there. A survey cut for deeper water than it will be flown in is not sent, and neither is a plan while the chart model is not loaded: the banner says NOT UPLOADED and why. The survey is then not started, End of plan answers at the arrival as it does at any passage's arrival, and Upload and Start send the survey by hand."));
c.push(P("**Your word comes first.** A Stop, a Hold, another command, a disarm or a dropped passage before the arrival's Start withdraws it, and the banner says which. While the passage is sailed its line on the Passage tab names the survey that follows it."));
c.push(H3("9.5.6  The chart in layers, and what it says for each vessel"));
c.push(P("**The chart in layers.** NOAA charts the coast at several scales: harbor, approach, coastal and general, the overview chart beyond them, and the berthing chart where one is published. The console reads the chart in fixed tiles and, square by square, uses the most detailed scale that covers that water, filling the rest from the next coarser one. Along the edge of a detailed chart, in a strip about 200 m wide, both scales' hazards apply. That can add a few keep-outs but never leaves one out."));
c.push(P("**Water no chart covers.** Water that no chart covers at any scale is UNREAD. It is drawn gray with the NOGO zones, the Nogo row says UNREAD, and a route through it, or within 100 m of it, is refused at once with the words THE ROUTE RUNS THROUGH WATER NO CHART COVERS. Reading the chart further cannot help there, so choose a point inside charted water or route round it."));
c.push(P("A gray square with a dashed outline is water whose chart could not be read (NOAA did not answer). Command it again once it can be read. The squares round the boat herself never block a command, so she is never stranded by them. The first reading of a new area takes a while (about a minute for the operating area at Portsmouth) and is kept, so the same water is read instantly afterwards."));
c.push(P("**What the chart says, for each vessel.** The console reads every layer of every chart it fetches, and judges what is charted for the vessel loaded, by her own file:"));
c.push(B("a DREDGED CHANNEL shallower than her depth floor is shallow water to her;"));
c.push(B("UNSURVEYED water is refused to every vessel at any tide;"));
c.push(B("a small ISLET charted as a point is land at any tide;"));
c.push(B("AQUACULTURE sites, OFFSHORE PLATFORMS, FISHING FACILITIES, OIL BOOMS, LIGHT FLOATS, DRY DOCKS and danger BEACONS are keep-outs named for what they are;"));
c.push(B("a rock is passed over on its charted depth only when the chart does not call that depth doubtful or the rock always dry."));
c.push(P("Each is drawn with the NOGO zones and named when it refuses a route."));
c.push(P("**Bridges and overhead lines.** Each vessel has an air draft (the DriX 2.85 m, the C-Worker 1.97 m, the small-class boat 1.1 m) and keeps 1.0 m below a span or a cable. A bridge, or an overhead cable, pipeline or conveyor, charted lower than the two together is a keep-out for her, drawn red, and so is one whose clearance is not charted at all. An opening bridge is judged shut, because the vessel cannot ask for it to be opened."));
c.push(P("At New Castle the 1.8 m bridge refuses every vessel and the 2.4 m bridge the C-Worker and the DriX, while the Sarah Mildred Long Bridge, shut at 4.9 m, passes the DriX. The Nogo row's tooltip says what she needs overhead."));
c.push(NOTE("A ROUTE YOU HAVE RUN BEFORE MAY BE REFUSED", "A route may be refused into water you have taken a small vessel before, such as New Castle's Back Channel at low water. The channel there is kept to 0.9 m, below her floor, and the other way in runs under a fixed bridge span with no charted clearance. Wait for the tide (at +1.0 m the route is planned), or choose another way."));
c.push(P("The refusal names the first thing on the straight line, which is not always the one that closes the last way through."));
c.push(H3("9.5.7  The chart's age, and a chart that did not arrive whole"));
c.push(P("**The chart's age.** NOAA corrects its charts week by week. A chart tile is read again once it is a week old (the copy in hand is used meanwhile), and the Nogo row's tooltip gives the date of the oldest tile in use. A tile of the Corps' river chart is read again once it is a day old, because the Corps reissues its river buoys most days as they are moved. So is a tile of another country's chart (6.3.4), whose agency is asked once a day what it has issued."));
c.push(P("OLD CHART. When the current chart cannot be downloaded and an older copy is used, the Nogo row adds `old chart`, and its tooltip says OLDER CHART IN USE. On an old chart, bridges and overhead lines carry no clearances, so they are not judged against her air draft. Check them by eye before passing under one."));
c.push(P("The older copy is never kept, so the console reads that water again the next time it reads the chart, and the row clears once it has."));
c.push(P("The row also says OLD CHART for two more reasons, and on both the clearances are kept and judged. One is a copy read from NOAA's ENCDirect service, used when NOAA's cells cannot be read. The other is a chart read from the cells while NOAA's list of current cells could not be refreshed. A correction NOAA issued since may be missing from it, and the tooltip gives that list's date."));
c.push(P("INCOMPLETE. When a read arrives without one of the layers the console acts on (its depth areas, say), the row says INCOMPLETE, the banner names what is missing, and that water is treated as unread (drawn gray, dashed) until it is read again. The console does not report the chart established over a chart missing its depths."));
c.push(H3("9.5.8  Reading the chart without stopping the console"));
c.push(P("**The telemetry keeps coming while the chart is read.** The chart is read in a separate process and kept in a form the console reads in small steps, so a chart read, READ CHART along a passage included, delays a frame by a fraction of a second at most. A tile saved in an older form is read again from the chart service the first time it is used. Only when that cannot be done is the saved copy used, offline too, and the Nogo row says OLD CHART."));
c.push(P("**The page stays responsive while it reads the chart.** The read that runs before every Upload, Go-To, Return-to-Home and drawn transit does its work in short steps and gives the page back between them, so the clearance guard keeps watching the vessel throughout. While a page is held the guard judges nothing, and the console says so afterwards as THE PAGE STOPPED RESPONDING. In a browser tab that is not in front, the read can take a few seconds longer."));
c.push(H3("9.5.9  A survey area wider than one chart read"));
c.push(P("**One chart read covers 2.0 degrees on a side at most.** Punch Out reads the chart over the survey area with its turn room and leads. When that area is wider or taller than 2.0 degrees, Punch Out reads the chart over it in boxes of 2.0 degrees or less, one after another, and trims every line against what every box holds. The rules are those of any punch: the same standoff, the same channel exclusions and the same options on the card. A feature that lies across two boxes is counted once."));
c.push(P("**An area far from the water already read.** The keep-out model holds one box of chart, round the vessel or her last plan. A survey area that fits one read by itself can lie too far from that box for the two to be read as one: an area offshore, punched from the dock. Punch Out then reads the chart over the survey area alone, in one box, and trims against it."));
c.push(P("**What you see while it reads.** The banner gives the area's size and the number of boxes: \"Punch Out: the survey area is 2.10° × 1.27°, and one chart read covers 2.0° on a side - reading the chart over it in 2 boxes for this punch alone. The keep-out model is left as it is.\" For an area far from the water already read it gives the area's size and the size the joined read would have been. The line under the card counts the boxes and the seconds (\"box 1 of 2 · reading chart… 37 s\"), then the lines as they are trimmed. The page stays usable throughout, and the clearance guard keeps watching the vessel."));
c.push(P("**The keep-out model is not changed.** The boxes are read for the punch alone. The Nogo row, the NOGO zones drawn on the chart and the clearance guard keep the model they had, so the features the lines were trimmed against are not drawn where the model does not reach. The summary under the card says how the chart was read (\"chart read in 2 boxes for this punch\"), its band, and \"chart image NOT compared\": the chart image is compared over the model only (9.5.4). Upload compares it over each survey's water. A red hop of such a punch is not put to Upload's router at the punch, because that router reads the model: the hop does not block Add to plan, the banner says so, and Upload routes it or refuses the upload (9.5.1)."));
c.push(P("**How long a read takes.** A box the console has read before comes from its own disk in seconds. A box it has never read is fetched from the chart service tile by tile. A box 2.0 degrees on a side is up to 81 tiles, and the page waits up to about two hours for it. Punch Out reads four boxes at most, which is an area up to 4.0 by 4.0 degrees or 8.0 by 2.0 degrees, and up to about eight hours for a first read. Every tile read is kept, so a read that was given up is shorter the next time. Punch a wide area well before the survey."));
c.push(P("**A box that cannot be read.** When the console gives no answer for a box in time, or refuses it, or the chart there could not be read, the punch ends as it does when any chart read fails. No line is trimmed, and the boxes after it are not asked. The banner names the box and the reason. The line under the card then says NOT TRIMMED, with the reason and what to do, for as long as the drawing lies where it was punched. It says the same when the console gives no answer for an area of ordinary size. Punch Out again asks for the chart again."));
c.push(P("**An area of more than four boxes is not read.** The banner and the line under the card say NOT TRIMMED, the area's size, how many boxes it would take, and to split it. Draw the water as two or more areas, each within four boxes, and Punch Out each."));
c.push(P("**Water the boxes could not read.** A box can hold squares no chart covers at any scale, or squares whose chart could not be read. The lines are trimmed everywhere else. The summary counts the lines that run through such squares. The banner TRIMMED IN PART gives the lines, the squares, where they lie to a hundredth of a degree, and which kind they are. Those lines are as drawn there, and Upload refuses a route through unread water (9.5.6). Where the chart could not be read, press Punch Out again once it can: the press asks for the boxes again. Where no chart covers the water, draw the area inside charted water."));
c.push(P("**An older chart.** When a box is answered from an older copy of a chart, the summary says OLDER CHART IN USE and why (9.5.7). The next press of Punch Out asks for the boxes again."));
c.push(P("**A wide survey added without a punch.** Add to plan still commits a pattern that was not punched, as drawn (9.9.1). When the lines of such a survey span more than 2.0 degrees, its row in the survey table says ⚠ not trimmed. Upload refuses any part of the plan that holds it, before anything is read or sent: ⚠ UPLOAD BLOCKED, with the survey's name and size. Press ✎ on its row, Punch Out, then Update. If its area takes more than four boxes, split it."));
c.push(P("**Upload still reads one box.** Trimming a wide area does not make it one upload. Upload reads the keep-out model as one box that holds the vessel and the part of the plan it sends, and refuses when that box would be wider than 2.0 degrees on a side, with the size named (9.5.5). A survey wider than that cannot be sent whole. Draw the water as surveys that each fit one read, and send the plan in parts that each fit one read: a hold before a survey ends the part there (9.9.6)."));
c.push(H2("9.6  Editing the plan before Upload"));
c.push(P("The Survey card's Waypoints tab, opened by WAYPOINTS on the card's head, edits a punched plan directly on the chart. Press EDIT, then:"));
c.push(TBL(["Gesture", "Does"], [
  ["Drag a waypoint", "Moves it; its line endpoint follows. It stays what it was: part of its survey, and a turn point if it was one"],
  ["Click a waypoint", "Deletes it"],
  ["SHIFT-click a survey line", "Deletes that line and its endpoints. The turns either side of it stay (9.9)"],
  ["Click open water", "Adds a waypoint at the end of the plan"],
], [2600, 6760]));
c.push(NOTE("A COMMITTED TURN IS NOT CHECKED AGAIN", "A generated turn is a run of waypoints, and the check that refuses a pattern with an unflyable reversal happens at Add to plan only. Clicking one of a turn's points deletes that point and nothing else: the turn you now have is one the console never checked."));
c.push(P("Deleting all of a turn's points leaves a straight 180° between two line ends, and deleting either line of the pair does not give the turn back. The same goes for a plan saved by an older console, which may carry refused reversals as straight legs. To get a committed survey's turns back, or change them, press ✎ on its row in the survey table, Punch Out, and press Update S# (9.9.4). The punch builds all its turns again and checks each reversal, and Update replaces the survey where it stands in the run."));
c.push(P("The punch starts again from the survey's recorded drawing. A line you deleted here comes back, and so does a run struck off before Add to plan, and a waypoint you dragged goes back where the punch puts it. Strike a line off again before Update (9.9). A survey whose ✎ is grayed recorded no drawing, so only drawing it again rebuilds its turns. Draw it, Punch Out, Add to plan, and delete the old survey with ✕ (9.9.3). If it is the whole plan, press CLR PLAN before you draw instead."));
c.push(H3("9.6.1  Moving, deleting or adding a waypoint"));
c.push(P("On the Survey card:"));
c.push(STEPS([
  "Press WAYPOINTS on the Survey card's head, then EDIT. The tab never arms itself, because a click there adds a waypoint.",
  "Make the change on the chart with the gestures in the table above: drag a waypoint to move it, click one to delete it, SHIFT-click a survey line to delete it, or click open water to add a waypoint at the end of the plan.",
  "Press ESC, or EDIT again, to put the chart back to panning.",
  "Upload the plan (11.2).",
]));
c.push(H2("9.7  The LINES table"));
c.push(P("**A line is the line you drew.** When Punch Out cuts a survey line around a keep-out, the line keeps its one row and its one number. Its length reads as its parts with the gap between them, as in `833 + 1115 (392 m gap)`, and its planned and actual times are the parts' totals. The chart's L# labels (both parts carry the same one), the turn table, the survey card's line count and spacing, and the status line's “line N of M” all count lines the same way."));
c.push(FIG("lines-table.png", "The LINES table during a run: each line's length and planned time, the transit in and the RTH out, and the actual times as she flies them.", { maxIn: 4.2 }));
c.push(P("`LINES` opens a per-line table: length, planned time at the plan speed, and, once she is running, the actual time accrued on each line. Actuals are keyed to the leg the vessel is on, so a transit across or alongside a line does not bank time against it. The table is written into the session record when the run ends."));
c.push(P("**Tight patterns are credited to the right lines.** The console decides which line a leg of the route runs by matching the leg's two ends to a line's within 5 m. Where the lines are 5 m apart or less, two lines can match, and the nearest match wins. That keeps the LINES table, the status line, the slowing of a turn that only fits at the slow speed, and Resume from here on the right line, the right way."));
c.push(P("The table is updated in place while the survey runs. Each telemetry frame rewrites only the figures that changed (a line's clock, the highlight on the line under way, the transit rows), so a tooltip you are reading, a figure you are selecting to copy and the scrolled position all stay put. It is built afresh only when the plan, its leads or its number of turns change."));
c.push(P("**The two transit legs** are in the table too, timed at the transit speed and routed clear of the chart: the way out from the boat to line 1, and the Return-to-Home from the last line. Each shows its actual time once she has flown it, and reads unroutable, with the planner's reason, when no route was found."));
c.push(P("When the plan has a lead-in or lead-out, the table adds a lead m column: the run on each line that is not coverage. The plan column times the whole run, leads included; len m is the coverage inside it."));
c.push(H2("9.8  Committing"));
c.push(P("`Add to plan` commits the lines and waypoints unless the punch holds a reversal with no flyable turn, the water level has moved since Punch Out, or, while you edit a survey that was punched, Punch Out has not punched the edit. In those cases the button is grayed out and the note under it says which (9.5.1, 9.5.3, 9.9.4). The plan persists on the server, so a browser refresh does not lose it, and neither does it lose a pattern you have not added yet (9.8.3). `CLR PLAN` clears it after asking, and the question names how many waypoints and survey lines it will delete."));
c.push(P("**Backups.** Each time the plan's lines, waypoints or survey area change, the previous plan is kept beside it (mission.json.bak1 is the newest, back to mission.json.bak5), so a plan cleared or overwritten by mistake can be put back (9.8.2)."));
c.push(P("**Saving.** The plan carries a revision. If it was changed from another tab or window after this page loaded it, this page's next save is refused and the page stops saving. Reload the page, or press TAKE OVER, to pick up the newer plan before editing again. A save that fails for any other reason, such as a plan file held by another program or a console that does not answer, is sent again every 5 seconds and with your next change."));
c.push(P("**While a save is not kept, the page says PLAN NOT SAVED** in two places that stay until it is put right: a red pill on the top status bar, and a red bar on the ALERTS card, which the controls window shows too. Both give since when and why. Nothing planned on the page reaches the console while they stand, so do not close or reload the page with a fault of the moment standing unless you mean to lose those edits."));
c.push(P("If the page could not load the plan when it opened (the console still starting, say), it says PLAN NOT LOADED, saves nothing until it has loaded it, and tries again every few seconds, so an empty page never overwrites your plan."));
c.push(H3("9.8.1  Committing a pattern to the plan"));
c.push(P("On the Survey tab:"));
c.push(STEPS([
  "Punch Out the pattern (9.5) and read what it reports.",
  "Press `Add to plan`. If it is grayed, the note under it says why. The commonest reasons are a reversal with no flyable turn (9.5.1) and a punch the water level threw away (9.5.3); 13.10.2 lists them all. Fix it, and Punch Out again.",
  "Check the card: its spacing, direction, line length, width and line count now describe the committed plan.",
  "Upload (11.2).",
]));
c.push(P("Committing removes the draggable pattern overlay, but the card keeps describing the plan. Its spacing, direction, line length, across-plan width and line count stay on it through Upload and across a page refresh, so you can check what you are about to run. The figures are read back off the committed lines, so if you edit the plan on the Waypoints tab they describe what the plan is now. They clear when the plan does, with `CLR PLAN`."));
c.push(P("The Survey tab's own `Reset` discards only a pattern you are part-way through drawing. A plan already committed is untouched, and the card goes back to describing it."));
c.push(P("**A press that would discard work on the card asks first, and names what goes.** Reset asks when the pattern has been punched or is an edit of a survey. The Area row's `Clear`, and the import of a single area, ask when the card holds a Punch Out or a survey area that nothing else holds: one drawn by hand or imported alone, since an area of the list stays in the list and a survey's own area stays in the plan. ✎ asks when the survey's own area would replace such an area. `CLR PLAN` names what goes from the Survey card with the plan. Answer No and nothing changes. Punch all and Inverted put the card's area back as it was, including one you are still drawing."));
c.push(P("A change to Spacing, Direction, Align, Max depth or the survey window, a dragged handle, and a change between Pattern and Bounded drop a Punch Out without asking. The pattern and the area stay, and one press of Punch Out makes the punch again."));
c.push(H3("9.8.2  Getting back a plan you cleared"));
c.push(P("A plan cleared with `CLR PLAN`, or by Reset in the simulator, is kept in mission.json.bak1. To put a backup back:"));
c.push(STEPS([
  "Open the console's state folder: the console's own folder, the one holding asv_console.py. If it was started with `--state-dir`, it is that folder, which the console's window named at start (“this console keeps its plan, settings and logs in”). If it was started with `--mission`, the backups are beside that file (3.2).",
  "Choose the backup. mission.json.bak1 is the plan as it was before the last change, mission.json.bak5 the oldest, and each file's date is when its plan was replaced.",
  "Copy mission.json to another name, such as mission-before-restore.json. The backup you put back replaces the plan in the file, and no backup is kept of it.",
  "Copy the backup you chose over mission.json. The console need not be stopped: it reads the file each time a window loads the plan.",
  "Reload every console window, the chart and the controls window: each loads the plan from the file. A window not reloaded refuses to save over it and says PLAN NOT SAVED.",
  "Check the plan on the chart, then Upload it as usual (11.2). Putting the file back does not change a plan already uploaded to her.",
]));
c.push(P("Only a change to the plan's lines, waypoints or survey area takes a backup. A change of settings does not, and nor does an empty plan. Each change that does moves the others down one place, and the plan that was in mission.json.bak5 is then gone."));
c.push(H3("9.8.3  The Survey card after a reload"));
c.push(P("A pattern you have drawn and not yet added to the plan is kept on the console, beside the plan. When you load the page again, or restart the console, the Survey card comes back as you left it: the pattern with its settings (Align, Inverted, Spacing, Direction, Max depth and the survey window), the runs struck off it, and its Punch Out with the turns. A note says so: \"The Survey card is back as it was: the pattern, its settings and its Punch Out.\" Go on from there. Add to plan takes the punch that came back, as it would have before."));
c.push(P("**The Punch Out comes back only if nothing it depends on has changed.** It depends on the vessel and her hull file, Min depth, Buffer m, Approach m, the leads, the turn shape, the survey, turn and transit speeds, and the six checkboxes under Route rules. If one of them has changed, the pattern and its settings come back without the punch, the note names what changed, and Add to plan is refused until you press Punch Out again. The six checkboxes return to their usual settings each time the page loads, so a punch made with one of them changed does not come back. Set the checkbox again, then press Punch Out."));
c.push(P("A Punch Out that was still at work when the page was left does not come back, and nor does one that had stopped part-way. The note says which it was. The water is judged as it is on a page that stays open: if it has moved enough to throw the punch away (9.5.3), the punch goes once the level is read, and Add to plan says so."));
c.push(P("A single corner with no second one, and a search pattern that is not in the plan yet, are not kept."));
c.push(P("**With more than one chart window**, the window in charge keeps the card. A window you open shows the card as the window in charge last left it, and TAKE OVER reads it again (15.1.1). A pattern you drew or punched in your own window is never replaced by the console's copy. It stays, a note says so, and the console keeps yours from then on."));
c.push(P("**If the console cannot keep the card**, a note begins \"The Survey card is not kept on the console\", says why, and says when it is sent again. Until a note says that the card is kept again, what is on it stands on that page alone, so do not reload the page."));

c.push(H2("9.9  The order the vessel runs the plan in"));
c.push(P("The plan runs in the order its waypoints were committed. Nothing re-orders it afterwards, not Upload and not the vessel. That order is decided at Punch Out:"));
c.push(B("**The first line** is the outermost line on the side away from your third click. If the lines fill from the start corner toward the side the third click is on, that is the line through your start corner, run the way it was drawn. If they fill the other way, the survey starts on the far side of the box and works back toward the start corner. After Add to plan, L1 on the chart is the first line the vessel will run."));
c.push(B("**Each line after the first** starts at the end nearer to where the last one finished, so the lines are run alternately in opposite directions and the vessel turns at alternate ends."));
c.push(B("**Where a keep-out splits lines**, the survey is broken into separate regions. Each region is run as its own back-and-forth, always starting from its line nearest the survey's first line. The next region is the one with a line end nearest to where the last one finished, so a region passed over early is picked up at the end, with a transit back to it."));
c.push(B("**Between two lines** the vessel gets a generated turn when the next line is a reversal a few line spacings away (9.5.1), even across a missing line. Anything else (the hop to another region, or two lines at a skew) is a straight leg if that is clear, a detour around the obstacle (amber) if not, and a blocked leg (red) if there is no detour."));
c.push(B("A red hop does not stop Add to plan by itself. It is put to Upload's own router, and only a hop that router cannot route either refuses Add to plan, because Upload would refuse the plan. A red reversal keeps the pattern out of the plan until it is fixed (9.5.1)."));
c.push(NOTE("EDITING DOES NOT RE-ORDER THE PLAN","A waypoint added on the Waypoints tab goes on the end of the plan. Deleting a committed survey line removes its two ends but leaves the turns on either side of it, so the vessel still travels where that line was, from one turn to the other, without it counting as survey."));
c.push(P("To take a line out and have the order, the turns and the transits rebuilt around the gap, strike the run off before Add to plan: click it and press Delete."));
c.push(H3("9.9.1  Without Punch Out, and more than one pattern"));
c.push(P("**Without Punch Out**, `Add to plan` commits the lines as drawn. They start at the start corner and alternate, with no generated turns, no leads and nothing clipped by the chart. It still starts on the first line as drawn, and a drawing whose lines already make one back-and-forth (each line one piece, overlapping the next) is run exactly as drawn. A survey that was punched is never updated as drawn. While you edit one, Update stays gray until Punch Out has punched the edit (9.9.4)."));
c.push(P("A pattern in an AREA (Bounded) is run region by region, as Punch Out runs it, wherever the area's shape cuts its lines into pieces (as in an area of several arms), so the vessel is never sent along a line from one arm to the next over the water outside the area. When the water level has thrown a punch away, Add to plan never commits the unpunched pattern in its place. It refuses until you Punch Out again (9.5.3)."));
c.push(P("**Adding more than one pattern** appends each to the plan, and they run in the order you added them. The leg from one to the next is routed at Upload."));
c.push(H3("9.9.2  Several surveys in one plan"));
c.push(P("**Each pattern you add is a survey.** The plan numbers its surveys S1, S2 and so on as you add them, and a survey's number stays with it. S2 is never given to another survey in that plan, and nothing renumbers them."));
c.push(P("Two things follow. The leg from the last line of one survey to the first line of the next is always a transit, however close the next survey lies: it is flown at the Transit speed and timed in the LINES table's transit rows. And each survey's turns are judged by its own line spacing, so a widely spaced survey added after a tightly spaced one flies its reversals at the Turn speed."));
c.push(P("A plan saved by an older console, before plans recorded their surveys, loads as one survey, S1, and runs exactly as it did, because nothing recorded where one pattern ended. If a plan's surveys cannot be told apart (a file edited by hand, say), the page says PLAN LOADED AS ONE SURVEY, gives the reason, and runs it as one survey."));
c.push(H3("9.9.3  The survey table"));
c.push(P("**The survey table**, at the foot of the Survey tab, lists the plan's surveys in the order they run. Each row has the survey's number, a name you can type (it labels the survey on the chart and in the LINES table), a line in words, and four buttons. Click a row and the card's Spacing, Direction, Line len and Lines describe that survey."));
c.push(P("**The line in words** reads like “⏸ hold · ⚠ water fell · 3/6 run · 2 lines +2 deferred · 668 m”. It begins ⛽ new sortie where the survey starts a new sortie (9.3.5). It shows a hold before the survey, the water fallen since it was punched, how much of it she has run (✓ done when all of it), its lines and those its window deferred, and its coverage. Each part is shown only when it applies. A survey added without a punch whose lines span more than one chart read also shows ⚠ not trimmed, and Upload refuses it until it is punched (9.5.9)."));
c.push(P("**The four buttons.** ▲ and ▼ run the survey one place earlier or later. ✎ loads the survey back onto the card to edit it (9.9.4). ✕ deletes the survey after asking. The other surveys keep their numbers and order, and the plan as it was is kept on the console as mission.json.bak1."));
c.push(P("To change the order of the surveys:"));
c.push(STEPS([
  "Press ▲ or ▼ on the survey's row to move it one place earlier or later in the order. Its lines and waypoints move with it, and a free waypoint between two surveys stays where it is.",
  "Upload: the next Upload sends the new order.",
]));
c.push(H3("9.9.4  Editing a committed survey: changing one already in the plan"));
c.push(P("To change a survey that is already in the plan (its turns, leads, spacing, corners or area) from the survey table:"));
c.push(STEPS([
  "Press ✎ on the survey's row. It loads the survey back onto the card with its drawing and the settings it was punched with: its boundary, Max depth, leads and turn shape.",
  "Change what you need.",
  "Press Punch Out.",
  ["It builds all the survey's turns again for the Turn speed set now. A reversal with no flyable turn grays Update as it grays Add to plan (9.5.1).", "Do not skip it. For a survey that was punched, Update stays gray until Punch Out has punched the edit, and the note under it begins UPDATE S2 REFUSED. A survey added un-punched can still be updated as drawn (9.9.1).", "If Punch Out gets no chart for the edit (no chart there, the chart source not reached, or a read that failed), it punches nothing, Update stays gray, and the note says what the punch found. Punch Out again once the chart can be read there, with the pattern over charted water (smaller, if the read was refused for its size), or press Reset to keep the survey as it was."],
  "Press Update S2 (the name Add to plan takes while you edit, with the survey's own number). The survey is replaced where it stands, keeping its number, name and place in the run.",
  ["Reset cancels the edit instead."],
  "Upload (11.2).",
]));
c.push(P("Each survey keeps its own drawing, boundary, Max depth, leads and turn shape. The buffer, the three speeds, End of plan and Min depth (the routing floor) stay plan-wide. A survey's turns stay as built for the Turn speed at its punch, so a change of Turn kn rebuilds them only when it is punched again (✎, Punch Out and Update, or PUNCH ALL). A survey from a plan that recorded no drawing has its ✎ grayed. Draw it again and delete the old one."));
c.push(P("PUNCH ALL, beside the table's heading, punches every survey with a recorded drawing again against the chart and the water now, and replaces each where it stands. A survey the punch refuses is left exactly as it was and named in the banner with the reason, which for a survey with no chart under it is what the punch found there."));
c.push(H3("9.9.5  Running one survey on its own: Go-To and Upload from"));
c.push(P("A clicked row shows four more buttons: Go-To, Upload from, Invert and Clear. To run one survey of the plan now:"));
c.push(STEPS([
  "ARM her. She must be at rest, holding or paused.",
  "Click the survey's row in the survey table.",
  "Press Go-To. One press uploads the plan from that survey on (the approach routed from the vessel to its first line, then its lines and everything after it) and starts it, as Upload from and Start would.",
  ["With the survey's Hold on, she waits at its start for Continue (9.9.6)."],
]));
c.push(H4("The row's other buttons and marks"));
c.push(P("UPLOAD FROM uploads the plan from that survey on. The surveys before it are left out, and the banner says so. Press Start as usual."));
c.push(P("**The Sortie button** reads Sortie: off until it is pressed. It makes the survey the start of a new sortie, and then reads Sortie: on. Upload sends the plan only as far as the survey before it, and Upload from on its row sends it once she is home and refueled. A survey added from a tile comes with the mark set (9.3.5)."));
c.push(P("INVERT punches the survey again with the whole pattern run in reverse (entered at the far end of its last line, the last line first and each line the other way) and puts it back where it stands. The button then reads Forwards. The card's Inverted box does the same for a pattern you are drawing: a punch on the card is made again when you change it, and a pattern added without a punch is inverted too. Each survey keeps the setting with its others. The preview shows the change at once, before a punch and after one: the start ring and the end ring change places, and every arrowhead turns round. CLEAR forgets the survey's progress. MARK DONE asks, then records every line of the survey as run, for a survey she ran while no page was open on her. It is refused for the survey under way."));
c.push(P("**Progress.** A row reads ✓ when every one of its lines has been run, and n/m while some have. A line counts as run once she has covered 90% of it on the line (its leads left out), as a page saw it. The record is kept on the console beside the plan, so every browser reads the same. While the console does not answer it is kept in this browser and sent again, and a note says so."));
c.push(P("**The water it was punched at.** Each survey also records the water level it was punched at, and where that level came from. The row shows ⚠ once the water has fallen a quarter meter under it, and its tip says what that means: its lines were cut for deeper water than there is now. A rise is not flagged. The lines are cut at the predicted low (9.5.3), so the water stands above it for most of the run by design."));
c.push(H3("9.9.6  Holding her before a survey"));
c.push(P("**A hold before a survey** stops her at its start until you release her:"));
c.push(STEPS([
  "Click the survey's row and press Hold: off, to make it Hold: on. The row and its chart label show ⏸.",
  "Upload. The plan goes only as far as that survey's first waypoint, where the vessel station-keeps (loiters) and waits. The banner says the rest of the plan is not aboard.",
  ["With no start time set, that point is checked against the vessels the AIS shows not under way. If one is lying there, she waits held off her, or the Upload is refused and nothing is sent. The banner says which."],
  "When she is holding there, press Continue on the survey's row. It uploads the plan from that survey on and starts it (Start's own confirmation appears).",
]));
c.push(P("Nothing releases her by itself. Your End of plan setting is unchanged, and the end-of-plan Return-to-Home does not fire at a hold. A later held survey splits the plan again."));
c.push(H3("9.9.7  Setting a survey's start time and duration"));
c.push(P("In the Survey tab's SURVEY WINDOW section, Start sets when the survey is to be flown, in this computer's time, and Duration h how long you mean to give it:"));
c.push(STEPS([
  "Open the SURVEY WINDOW section of the Survey tab (click its heading if it is folded).",
  "Type the Start as year-month-day and a 24-hour time: 2026-11-30 14:05:09. The seconds may be left off (14:05 is 14:05:00), and it is written back in full.",
  ["A Start that does not read as a date and time (a typo, 2:05 PM, February 30) changes nothing. The field goes back to the start that stands, and a note quotes what you typed.", "Clear it for as soon as she gets there."],
  "Type Duration h: how long you mean to give the survey.",
  "Press Punch Out, and read the punch note and the tide strip.",
  "Press Add to plan. When the lines were cut for a start she will wait for, it turns the survey's Hold on and says so (9.9.8).",
]));
c.push(H4("How the window cuts the lines"));
c.push(P("**How the window cuts the lines.** With neither a Start nor a Duration, the lines are cut at the low predicted from when she gets there over the time the lines take (9.5.3). With a Start she can reach in time, the lines are cut at the low predicted over the window from that start to the start plus the longer of the Duration and the time the lines take, with an hour more as a margin. A survey planned at high water for a falling tide is then cut for the water it will be flown in."));
c.push(P("A Start she cannot reach in time, or one already passed, is read from when she gets there instead, and the punch note says so. A Duration with no Start lengthens the window from when she gets there."));
c.push(H4("The tide strip"));
c.push(P("**The tide strip** beside them draws the level predicted over that window: at each 6 minutes, the lowest of the levels along the survey's lines. The low is marked and the level the lines were cut at is dashed across it. ↻ reads it again. A strip read for another drawing, start or speed is drawn faint and says so."));
c.push(P("Its note gives the level at the start and the end, how far it falls, and the low and the high. It also says that the end is the hour's margin past the survey's own time (a 4 h survey from 23:30 reads to 04:30), and lists any points with no tide station near enough to count. Start and Duration are kept with the survey's other settings and come back with ✎. Reset clears them."));
c.push(H3("9.9.8  Waiting for the start"));
c.push(P("**The start is kept by the hold.** The vessel cannot wait partway along a route, so a start is kept only by a hold before the survey (9.9.6). Add to plan turns the survey's Hold on when its lines were cut for a start she will wait for, and says so. Upload then sends her as far as the survey's first waypoint, where she station-keeps, and its row's Continue names the start: Continue S2 ▶ · start 14:30:00."));
c.push(NOTE("NOTHING RELEASES HER AT THE START BY ITSELF", "Press Continue when the time comes (9.9.9)."));
c.push(P("**While a start is still ahead**, the water now does not change the survey. Its lines are not dropped, its own legs are routed at the level it was cut for, and its row is not flagged ⚠. If you Continue before the start, Upload judges the lines again against the water from now and asks if they were cut for deeper water. Upload never sends a plan timed to a start. Its tide check reads the water from when she gets there, and its question names the start a survey was cut for."));
c.push(NOTE("SUPERVISE THE WAIT", "The console pauses a boat no chart window supervises, and a paused boat drifts. Keep a chart window open through a loiter. At home, Stop her and make her fast before you close the window (Continue opens from stopped)."));
c.push(H4("Choosing where she waits"));
c.push(P("**Where she waits.** A held survey whose start is still ahead has a Wait button on its row:"));
c.push(STEPS([
  "Click the held survey's row. Its Wait button reads Wait: loiter, the default, for a wait near the start.",
  "To wait at home instead, press it to read Wait: home. That needs End of plan RTH and a fixed home.",
  "Upload, and read the banner: it says where she waits.",
]));
c.push(P("With the hold off, or no start ahead, the button reads Wait: home (off)."));
c.push(H4("Waiting near the start: Wait: loiter"));
c.push(P("WAIT: LOITER, the default: Upload sends her to a WAIT POINT near the survey's start and she station-keeps there. It is the nearest water within 500 m of the start that holds her at the lowest water predicted from now until a full tide after the start. Deep water comes first where there is room. The point is out of navigation channels (a river's channel too) while Shipping channels is checked, clear of vessels the AIS feed shows there, and only where the chart was read. The chart rings it in amber: S2 waits here."));
c.push(P("If no water there holds her, Upload is refused and nothing is sent. Set Wait to HOME, or Upload nearer the start. If the chart round the start could not be read, or where she waits could not be judged, nothing is sent. Press Upload again. The banner says where she waits, the level it was judged at, what was not checked, and the fuel."));
c.push(P("**The fuel for a wait.** When Upload sends her to wait near a survey's start, its banner weighs the fuel aboard against the wait at the station-keeping burn, the survey's flight and the way home with the RTH reserve. If she is short, it says so and suggests setting the row's Wait to HOME, so that she refuels while she waits. It is only a suggestion. The low-fuel monitor is still what protects her."));
c.push(H4("Waiting at home: Wait: home"));
c.push(P("WAIT: HOME: Upload sends the plan only as far as the end of what comes before the survey, and End of plan RTH takes her home to wait and refuel. It needs End of plan RTH and a fixed home. If she would be home no sooner than she must leave, she waits near the start instead and the banner says why."));
c.push(H3("9.9.9  Releasing her at the start"));
c.push(P("**The release is yours.** Nothing releases her by itself:"));
c.push(STEPS([
  "Watch the survey's row. It counts down to the start, or for a wait at home to the time to leave.",
  "When Continue flashes and the banner says so, press Continue.",
  "Answer its questions. It asks first if the fuel is short for the way out, the survey and the way home, then asks Start's own question.",
  "It uploads the rest, reading the water again, and starts it.",
  ["If her way back onto station replaced the plan Continue staged before it started, nothing is started: press Continue again."],
]));
c.push(P("The time to leave is reckoned at her fastest, with the stream where she is behind her. Behind land or against the stream she arrives later, and with a stronger stream on the way, sooner."));
c.push(H3("9.9.10  The window chooses the lines"));
c.push(P("**The window chooses the lines.** With a Start or a Duration on the card, Punch Out flies only the lines that fit the window, and defers every other line whole. It also reads the highest water predicted over the 24 hours from the window's start and cuts each line at that level as well. That cut is the line's outline, the most of it any water ahead allows."));
c.push(P("A line is flown only if its cut at the window's low covers its outline, to half a meter, and only if it ends within the Duration on the route the punch made, counting its turns and the hops between lines at the turn speed. A deferred line is never cut short and never flown. A line the low cuts no shorter than the high water does (a pier at its end, for example) is flown in part, as any punched line is."));
c.push(P("**On the card and the chart.** A deferred line is drawn dashed lavender at its outline on the card, and faint on the chart after Add to plan. The survey's row counts it, as in 8L(+3), and its tip says why. The punch note gives how many lines are deferred, for the tide and for the duration, and the high they were outlined at."));
c.push(P("If every line is deferred, the punch is refused with its fixes: a start nearer high water, a longer Duration, or clear both to cut every line at the low. If the high water cannot be read, nothing is deferred for the tide, and the note says so. Upload never sends deferred lines. They are kept with the survey for later planning (9.9.11). Striking a line off is a separate act. With neither a Start nor a Duration, Punch Out defers nothing."));
c.push(H3("9.9.11  Flying the deferred lines: Plan B"));
c.push(P("**Plan B flies the deferred lines**, as a new survey on the water they need:"));
c.push(STEPS([
  "Click the row of a survey with deferred lines and press Plan B. It loads just those lines onto the card as a new survey, leaving the first survey as it is.",
  "Read the card's Plan B line. Plan B sets the Start to the earliest time in the next 24 hours when the lowest water over the flight covers every line's need, then punches. What the search found stays on that line until you press Reset.",
  "Press Add to plan. It names the survey Plan B of S3 (with the first survey's name), and its start turns its hold on, as any start does (9.9.8).",
  "If the punch deferred some lines again, press Plan B on the new survey's row to plan those (Plan C).",
]));
c.push(H4("The water each line needs"));
c.push(P("For each line deferred for the tide, Punch Out also works out the water it needs: the lowest level, in 5 cm steps up to its outline's level, at which the line is clear from end to end. It uses the same chart model and the same sample points as the cut itself, so there is no second depth rule. A line deferred for the Duration was clear at the level the punch was cut at, so it needs that at most."));
c.push(P("Its need is found going down from the cut, to chart datum, or to the lowest water of the next 24 hours when the tide goes under chart datum. A line clear all the way down has no need found. The note says it is clear down to that level and never gives that level as a need. The punch note and the survey row's tip say each kind."));
c.push(H4("The start Plan B sets"));
c.push(P("The lines are judged against the outline they were deferred at, with no Duration. The earliest time is when she can be at those lines: after the plan ahead as she flies it (survey lines at the survey speed, not the transit speed), after any survey that has a later start, plus ten minutes for you to Add to plan and Upload."));
c.push(P("If no start gives every line its water, Plan B takes the earliest start that gives the most of them theirs, and the card says how many and the low. The punch defers the rest whole. If no start in the 24 hours gives any line its water, the card says so, the punch defers every line, and nothing can be added on that tide. Press Plan B on the first survey's row again on a later tide."));
c.push(P("When a punch defers every line, there is nothing to add, and the note says what water the lines need instead of sending you to Add to plan."));
c.push(P("If the flight is longer than the 24 hours the predictions are read over, no start is searched and the card says so. A Duration on the card keeps what fits. If the water cannot be read, Plan B sets no start and says so. If a manual water level is set and it is lower than the predictions, the search uses it, as Punch Out does. The punch always judges every line again at its own low, so a line the search got wrong is deferred, never flown short."));
c.push(H4("A Plan B is lines of one drawing"));
c.push(P("Its shipping-channel rule is asked of the whole drawing, so a line that ends in a fairway the drawing's other lines cross stays cut out of that fairway. Its Max depth stays anchored at the water level its first survey was cut at, so the same seabed is too deep for both."));
c.push(P("If you change the drawing on a Plan B's card (Spacing, Direction, Align, a handle, the boundary), the Plan B ends and a note says so. Its line numbers belonged to the drawing as it was, and the card is now an ordinary survey of every line drawn. To plan the deferred lines again, press Reset and then Plan B on their survey's row. Punch all and Invert do not put a discarded Plan B back on the empty card."));
c.push(H3("9.9.12  At Upload, and while she runs"));
c.push(P("**At Upload** the console adds the approach from wherever the vessel is at that moment, keeping to the starboard side of any channel on the way, and routes any leg that would cross a keep-out. The leg into each later survey is routed the same way as the approach. It is a transit, kept to starboard in a channel and at the transit standoff where the water allows. The standoff is the guard's margin for the set or the water she needs to turn away at the transit speed, whichever is larger."));
c.push(P("The survey's own legs are never moved to the side of a channel. If a survey line itself has become blocked since Punch Out (a wider buffer, a lower tide), it gets a detour like any other leg and is not counted as a line while it runs. Punch the pattern again instead."));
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
c.push(P("The Survey card's Search tab, chosen with SEARCH on its Kind row, builds a canned search around a datum you click (the tab arms itself while it has none; Draw moves it). Three patterns, each with its own parameters:"));
c.push(TBL(["Pattern", "Parameters", "Use"], [
  ["Expanding box", "Heading, turn direction, leg step, legs", "Datum known, drift small: work outward from the last known position"],
  ["Sector", "Radius, sectors, rotation", "Datum known, good detection range: repeated passes through the center"],
  ["Parallel", "Heading, lane length, spacing, lanes", "Large area, uncertain datum: systematic coverage"],
], [1700, 3200, 4460]));
c.push(P("Legs clip to the keep-out model exactly as survey lines do. They also clip round every vessel the AIS shows not under way, as a punch's lines are clipped, and the hops between the pieces are routed round her too. The waypoint count says how many it clipped round, or that a stale feed clipped round none. `Add to plan` commits the pattern, and from that point it runs as a plan like any other."));
c.push(H2("10.1  Laying a search pattern"));
c.push(P("On the Survey card:"));
c.push(STEPS([
  "Press SEARCH on the Survey card's Kind row.",
  "Click the chart to set the datum. The tab arms itself while it has none; Draw moves it.",
  "Choose the Pattern (Expanding box, Sector or Parallel) and set its parameters from the table above.",
  "Press `Add to plan`. From that point the pattern runs as a plan like any other: Upload, then Start (11.2).",
]));

// 11 --------------------------------------------------------------------------
c.push(H1("11  Running a mission"));
c.push(H2("11.1  Run parameters"));
c.push(P("On the Path planning card, under WAYPOINTS AND END OF PLAN on every tab:"));
c.push(TBL(["Field", "Sets"], [
  ["`Arrival m`", "Arrival radius uploaded with the route (how close counts as reaching a waypoint). The vessel's own until you type one: 2 m on the small-class boat and BEN, 4 m on the DriX"],
  ["`Approach m`", "Approach radius: how closely the vessel follows the line before turning onto the next leg. The vessel's own until you type one, the same as the arrival radius. Applies live."],
  ["End of plan", "What happens when the plan finishes (see 11.5)"],
  ["End wait", "Minutes End of plan RTH holds her at the end of a Go-To, a Transit or a passage's arrival before it sends her home. Blank or 0 is none, the default (see 11.5)"],
], [1400, 7960]));
c.push(H3("11.1.1  Typed radii and the vessel's own"));
c.push(P("A radius you type stays with the plan whatever the vessel, even if it is the number the field already shows. A 0 is held to the field's minimum, and emptying the field puts the vessel's own back."));
c.push(P("A radius you have not typed follows a vessel switch, and a console restarted with the vessel's file changed. A field you are typing in when a vessel arrives, or a plan loads, is left as you have it until you leave it."));
c.push(P("A plan saved by an older console reads the radii a default wrote (the page's 2 m and 1 m, a vessel's old values, or any vessel's own now) as the vessel's, and any other value as typed."));
c.push(H3("11.1.2  What the approach radius changes"));
c.push(P("A larger approach radius changes leg sooner, so it cuts each corner wider. A station-keeping vessel also drifts that far (never less than 2 m) before she re-approaches. So a hold point the console chooses (the end of a Go-To, a return home or a plan, or a wait point) is chosen with that much more clear water round it, measured from the edge of the circle she holds in."));
c.push(P("In calm water that clear water is 10 m on the DriX and 8 m on the small-class boat and BEN. A wait point is always judged as if in a set of at least 1 m/s: 24 m on the DriX and 22 m on the others. The mission card's hold line names that circle (holds within)."));
c.push(P("The point her way back goes to when she is set off a station is chosen the same way. Where no point near it has that much water, she is brought back to one with the margin measured from the point, and the console says SET OFF STATION IN TIGHT WATER. Take her to open water when you can."));
c.push(P("**Eased turns.** An eased turn is offered only where its settle length is four times the approach radius. So at these defaults the small-class boat and BEN are never offered one, and the DriX only at a turn speed of 8 kn or more."));
c.push(P("Where it is not offered, the Ease note under the turn shape, and the LEAD AND TURNS line while it is folded, say NOT ATTEMPTED: type a smaller approach radius to have it back. Where even the least the field takes (0.5 m) is too wide at that turn speed, the note names the turn speed that would serve, and the folded line says NOT ATTEMPTED (turn speed)."));
c.push(H3("11.1.3  Route rules and speeds"));
c.push(P("The keep-clear Buffer and Min depth are not on the command bar. They are under the Path planning card's ROUTE RULES (chapter 8), under every one of its tabs. The Survey, Turn and Transit speeds are on the Engineering card, under Speeds (4.9), and the Survey speed is on the Survey card as well, under 3 LIMITS (9.1). Speeds are whole knots from the hull's own range, from its low speed rounded up to its high speed rounded down (4-10 kn on the DriX with the EM712 gondola)."));
c.push(P("**Which speed is flown where.** A coverage line is flown at the Survey speed and a turn between lines at the Turn speed. The way out, a hop between regions and the return home are flown at the Transit speed. So is a long straight leg between two lines. Where two neighboring lines end at different extents, the turn between them has a straight between its two arcs, and a drawing added without a punch joins the two ends with one straight leg. A leg of more than 1 km is flown at the Transit speed while she is on it, and the Doing row's detail reads on a long leg between lines. The arcs stay at the Turn speed. A turn that only fitted at the slow radius is flown at the low speed throughout. For every transit at full throttle, set Transit kn to the hull's highest speed."));
c.push(P("The note under them says what the knots are. On the DriX and BEN they are ordered over the ground, and the shaft RPM changes to hold them. On the small-class boat they are commanded through the water, and the current and the wind change her speed over the ground. The note also names any speed a selector cannot show (a plan saved before the knots, or a knot this hull has no step for), and that selector reads blank."));
c.push(P("**Harbor kn and Harbor m**, under them on the Engineering card, hold her to a speed within that distance of each port of a passage while she sails it. Harbor kn blank is off (6.2.2)."));
c.push(NOTE("THE BUFFER HAS A FLOOR", "The vessel's own profile sets a minimum buffer. A plan saved against a smaller vessel cannot give this one less standoff than its profile demands. You can always widen it by hand."));
c.push(H3("11.1.4  Speed applies immediately"));
c.push(NOTE("SPEED APPLIES IMMEDIATELY", "Changing the speed selector commands the vessel there and then, mid-run included. It does not wait for the next Upload."));
c.push(P("On the DriX and BEN every speed you select is a whole knot ordered over the ground, and the shaft RPM changes to hold it (11.1.5). On the small-class boat it is commanded through the water. The current and the wind act on it, so the speed over the ground is the commanded speed plus the set: 4 kn into a 1 kn head current makes good about 3."));
c.push(P("Speed over ground follows within a few seconds, though a cut on a vessel that slows in gear, such as the DriX, takes about fifteen. The RUN block's Speed row shows the speed the vessel itself reports it is running to, so you can confirm that the command was taken. If that row disagrees with the selector, the vessel is running to the speed in the row."));
c.push(P("**One wait: leaving rest.** The Transit speed applies to a Go-To, an RTH, the transit to a survey's start and the way home after it, with two exceptions at the start: a departure from a berth under a launch grant, and the turn onto her first leg from a hold or a standstill, which keeps her slow speed until her bow is within 30 degrees of the course she steers (8.1.3). The speed you select applies from then, and the Speed row's tip says why it waits."));
c.push(P("The console checks this itself. A speed it commanded that the vessel has not taken within about a second is sent again, and after three tries a warning goes up: THE VESSEL IS NOT TAKING THE SPEED COMMAND. A resume that cannot get the low speed does not start, and says so."));
c.push(NOTE("CHANGING SPEED RE-PLANS THE TURNS", "Speed is an input to the plan. The minimum radius the vessel can hold scales with it, and so does the shape of every line-to-line reversal. Change it and the console recalculates the turns, the durations and the per-line times. If the plan is already committed, it cannot rebuild the turn waypoints, so it re-checks each survey against the new speed and tells you when speeding up has put a reversal beyond what the vessel can hold. Slowing down is always safe."));
c.push(P("Each survey records the radius its punch built the turns at, so one punched or updated at the Turn speed set now, or a faster one, is not reported. To rebuild one that is, press ✎ on its row, Punch Out, then Update (9.9.4). A survey with no record (one added un-punched) is judged by its line spacing alone. Dragging or deleting one of its waypoints in WPT mode, or deleting one of its lines, takes its record away, because those turns are no longer the punch's."));
c.push(H3("11.1.5  Speed over the ground, held by the shaft"));
c.push(P("On the DriX with either gondola, and on BEN, the knots you select are the speed she is to make over the ground, and the vessel changes her shaft RPM to hold it, as the DriX's own guidance does in its regulated mode. Against the current the RPM comes up, and with it astern the RPM comes down. Either way her speed over the ground stays where you put it."));
c.push(P("Told 7 kn, the DriX on the EM712 gondola runs about 2,235 rpm in slack water, 2,580 with a knot of current on her nose and 1,850 with it astern. The RUN block's Speed row reads 7 kn over ground, and the Engineering card's SHAFT row shows the RPM ordered and her speed through the water."));
c.push(P("A line takes the same time whichever way she runs it. What the current changes is the fuel, which follows the Shaft row. The FUEL row, the point she must turn for home and the tank's range are all worked from her speed through the water."));
c.push(P("Two things she cannot do, and the Shaft row says each in amber. AT HER TOP: the current on her nose wants more than her top speed, so she makes less than you ordered and is late on that leg. Order a speed she can hold."));
c.push(P("**At her slowest:** with the current astern, the speed you ordered wants less through the water than her low speed (4 kn on the DriX, 2 kn on BEN). She is never run slower than that, which keeps the way she steers by. She is then faster over the ground than the plan's speed, so a turn is wider and a keep-out is nearer in time. Allow for it, or turn the pattern so its slow legs stem the current."));
c.push(P("**At her slowest** she is also never run slower than holds her on her line in a set across her, so in a strong cross-set the slowest she is run can be above her low speed."));
c.push(P("While she is still coming to a speed you have just ordered the row's tip says so, and a slow-down on the DriX shows the shaft at idle until she is down. With no way asked of her (not started, paused or stopped), the row reads idle, and a drift-in is said as one."));
c.push(P("The console's own speeds (the guard's slow-down, an escape, a hold) are through the water on every vessel, and the small-class boat's knots are through the water too. Because she is never run slower than her low speed, the guard's slow-down never speeds her up."));
c.push(H3("11.1.6  A vessel that slows in gear"));
c.push(NOTE("A VESSEL THAT SLOWS IN GEAR IS SLOWED EARLY", "On a survey the console commands a slower turn's speed, or a slowed corner's, where a vessel that slows in gear, such as the DriX, must begin to come down. At seven knots that is about 46 m before it. The RUN block says so: SLOWING to low ... before the leg to waypoint N. This is part of the plan."));
c.push(P("The DriX does not shed speed the moment she is told. Measured from her own logs, she holds her speed for about three seconds and then slows in gear toward her idle speed, so seven knots to four takes about 43 m and fifteen seconds. Punch Out and Upload judge every turn at the speed that lead delivers, and the simulator slows her the same way. A vessel that slows on the engine's ramp (the small-class boat and BEN) is commanded at the turn."));
c.push(NOTE("THE GUARD ALLOWS FOR SLOWING IN GEAR", "When the clearance guard offers to slow the DriX instead of holding her, it asks whether slowing would work the way she really slows: the console's one-second delay, about three seconds before the speed starts to fall, then the slow decay. It does not judge her as if she were at LOW the instant it decided. So close to a hazard the guard holds her a little sooner than an instant slow-down would suggest."));
c.push(P("A boat already told LOW (the console slowing her ahead of a turn) but still well above it is treated as slowing, not as slow. The guard can still choose to slow rather than stop her, and it keeps the throttle low until the water ahead is clear at the speed she would go back to."));
c.push(H3("11.1.7  The alerts card and the guard bar"));
c.push(NOTE("THE ALERTS CARD", "Every message the console puts up, and every button that answers one, is on one card: the guard bar, the standing banner, the flash note, and beneath them the last six banners, notes and refusals with their times."));
c.push(P("**Bars stand on it while there is something to put right:** GUARD OFF (below), TRAFFIC NOT WATCHED or TRAFFIC NOT HEARD HERE (6.5.2), a lock transit's (6.1.3), PLAN NOT SAVED (9.8), NOT KEPT AWAKE and ON BATTERY while she is armed (13.8.3), and NOT RECORDING (14). With none of them up and no banner, it reads Nothing standing."));
c.push(P("The guard bar on it carries the rung, the reason and the buttons that answer it: PROCEED / CONTINUE AT LOW SPEED / RESUME SURVEY AT LOW SPEED / ROUTE ROUND HER NOW / RELEASE LOW / CANCEL OVERRIDE / LEAVE IT HOLDING."));
c.push(P("When the contact the guard is answering is under way on a fix over a minute old, the reason ends “her fix is 5 min old: she may not be where her keep-out stands”, and a flash note names each such vessel once (6.5.4)."));
c.push(NOTE("GUARD OFF", "While a run is in progress and the clearance guard is not watching her, a red GUARD OFF bar stands on the card beside the guard bar. It says that shore, depth and other vessels are not being watched, and why: no keep-out model in force (in the Nogo row's words), no position fix, or the guard has not yet looked at her."));
c.push(P("It stays through a pause, and goes when the run ends or the guard is back. It goes into the HISTORY list once each time it begins. Only the tab in charge shows it. A view-only tab and the read-only port do not. While it stands, keep the lookout yourself, ready on the transmitter, and put right what it names. Where it says there is no keep-out model, press NOGO to read the chart again, unless it says the chart is being read now (6.2.1)."));
c.push(P("The card lives in the controls window. ON CHART on its head moves it to the chart above the command bar, and TO CONTROLS sends it back. It is in one place at a time, and the choice is remembered. With no controls window the chart shows it regardless. Drag it by its head; resize it by its corner (on the chart, up to half the chart wide). Every line in it wraps."));
c.push(P("**The guard bar's answers:**"));
c.push(B("PROCEED says you have assessed the water ahead and take responsibility for it: the console stops slowing and stopping her for that hazard."));
c.push(B("CONTINUE AT LOW SPEED is the same answer at the low speed: she is held at LOW rather than stopped."));
c.push(B("CANCEL OVERRIDE hands the hazard back to the console."));
c.push(B("LEAVE IT HOLDING, offered while the guard holds a plan, asks first, then leaves her station-keeping where she is and forgets the rest of that plan. A survey would then have to be re-planned and run again from waypoint one, and a Go-To, Return-to-Home or transit commanded again."));
c.push(P("Neither PROCEED nor CONTINUE AT LOW SPEED hands her over. The console keeps watching and reporting, still takes the helm in extremis, and at LOW keeps deviating where there is water."));
c.push(P("**A launch grant** (the console standing down against the berth she was launched from) is answered by the same buttons. DROP THE GRANT stops her and ends it. A grant that ends leaves her stopped, and the console may not steer for 20 seconds. TAKE THE HELM NOW lets it steer at once, and HOLD THE GRANT keeps it standing down against the berth."));
c.push(NOTE("RELEASE LOW", "A run held at the low speed on your word (CONTINUE AT LOW SPEED, RESUME SURVEY AT LOW SPEED, or a pause resume) stays there until you release it."));
c.push(P("The guard bar carries RELEASE LOW - BACK TO THE PLAN'S SPEED for as long as that holds, on its own as LOW - OPERATOR'S AUTHORITY once the water reads clear. CANCEL OVERRIDE releases it too, and so does any speed selector."));
c.push(P("PROCEED and CONTINUE AT LOW stand for the whole approach to the hazard you assessed. They end in extremis, when a different hazard is ahead (the bar names both), when the guard releases her (the water reads clear at the plan's speed), or when a contact under way closes more than 5 m nearer than the range you assessed. A hazard that stays put is passed, not closed on, so you are not asked again every few meters down the line."));
c.push(H3("11.1.8  A resume that would run into charted water"));
c.push(NOTE("NOT RESUMED AT LOW SPEED", "RESUME SURVEY AT LOW SPEED (and RESUME on a held Go-To, Return-to-Home or transit) hands her the same remainder with your override. The override lets a hazard pass at LOW, but it does not make a shoal deep. A remainder that runs into charted water at the level now is not resumed."));
c.push(P("Resuming with your override is right for a hold you have judged, such as a contact you can see is no threat or a buffer a few meters too wide. It is wrong when the remainder itself runs into charted water. So the route she would be handed is walked first, from where she is to the end of the next coverage line."));
c.push(P("If it runs into a keep-out, nothing is commanded. The banner names what, how far it is from her and how far along the way on (she is backed up first), and the water now. She stays station-keeping and the remainder stays held. The banner offers the way on instead:"));
c.push(B("The first later line whose whole run (the line, its turn and the next line) is clear: right-click it and Resume from here (the way in is routed round it). With no such line the banner says so and names none."));
c.push(B("ROUTE ROUND HER NOW, offered when the hold is for charted water."));
c.push(B("Stop and punch the survey again at the water it will be flown in (always offered)."));
c.push(P("A held leg is planned again at the water now when you re-command it. A boat already inside a keep-out is not refused for it, since getting her out is the way in's job. A way on that runs back into one after it is refused, and so is a way out straight across the keep-out she is beside. It refuses a way on that runs into a keep-out, not one that only passes inside the buffer."));
c.push(P("**A held leg's end is checked again.** RESUME on a held Go-To, Return-to-Home or transit tests its end against the vessels the AIS shows not under way. If one has berthed there since, the resume is refused in words and nothing is sent. Command her again."));
c.push(P("**The way back in is laid round them too.** When a held survey or leg resumes (on RESUME SURVEY AT LOW SPEED, on RESUME for a held Go-To, Return-to-Home or transit, or on its own once a contact is clear of the line), the way back in is routed round the vessels not under way as well as the keep-outs. The banner names what it went round, or says they were NOT laid round because the AIS read was too old (6.5.10). A backtrack point in a vessel's clear water is given up, not the resume, and she is named. A waypoint a vessel sits on is struck at the resume and banked for RE-FLY (6.5.9). If your boat is already inside a vessel's clear water when it resumes, the way back in answers her by her hull alone, as the guard does, and is not routed out of her clear water first."));
c.push(H2("11.2  The sequence"));
c.push(P("A mission runs in one order: Arm, Upload, Start, then monitor."));
c.push(H3("11.2.1  Starting a mission"));
c.push(P("To start a mission:"));
c.push(STEPS([
  "Press `Arm` to enable commanding, and confirm the transmitter's autonomy switch is forward.",
  "Press `Upload` to push the plan to the vessel. It first routes the approach and every inter-line transit clear of obstacles. It needs the console armed, no E-STOP, and at least one waypoint.",
  ["While the vessel is under way on a plan, Upload is unavailable: Hold or Stop first."],
  "Read the banner. It says what was routed and what was degraded.",
  "Press `Start` to begin the run. It needs the console armed, a plan uploaded, and no E-STOP.",
  "Confirm the RUN block shows the run progressing and End mode reads what you intended (11.5).",
  "Monitor waypoint progress, the RUN block, the track, energy, and the water (11.4).",
]));
c.push(P("**Uploading never changes what the vessel is doing.** While she is under way on a plan, Upload is unavailable. While she is station-keeping or paused, the new plan waits for Start and the vessel carries on as it was: held on station, or paused and drifting. Start is live then too: it is what sends her on the waiting plan."));
c.push(P("If the chart model has not loaded, Upload asks before sending the plan unrouted (in the simulator too) and keeps a warning up that the approach and transits were not checked and the clearance guard is not watching the track. A plan goes whole or not at all. If its routed path has more waypoints than the console accepts, Upload is blocked before anything is sent, and the warning gives both numbers."));
c.push(P("Two more buttons appear beside Start when there is something to pick up again:"));
c.push(B("`Continue` appears beside Start only when a survey was broken off by a return home. It routes her back to her line 100 m short of where she left it and flies the rest of that survey. After a fuel RTH it waits until she is refueled. See 4.3.3."));
c.push(B("`Re-fly` appears beside Continue only while the plan banks coverage that was struck for a vessel sitting on it. It is enabled, and flashes, when every struck waypoint tests clear of moored traffic on a fresh AIS read, and pressing it routes her to the struck stretch and flies it. The x drops the record, and the selector picks between banked stretches. See 6.5."));
c.push(H3("11.2.2  The preflight at Start"));
c.push(P("When you press `Start`, the console checks the run before it sends her. It asks you to confirm when any of these holds:"));
c.push(B("Open water at HOME: no charted shore or dock within 1 km of it, and no port on the list or the berth within 1 km. A HOME inside the chart's land area is asked about too, and so is one off the chart that was read and at no port, as not checked. The low-fuel return and End of plan's RTH both go to HOME."));
c.push(B("A plan that needs more than one tank, or one charge of a battery pack. The console flies the plan as the low-fuel rule does: from her level to the point where the low-fuel return fires, then from a full tank at HOME, out to that point and on, until it fires again. It names the number of sorties."));
c.push(B("A ROC on land. A shore ROC's antenna is on land by design, so its arrival point is read: it must be in the water. A ship ROC and its arrival point must both be in the water. Staged ROCs are read too, since one Confirm makes one HOME. A ROC off the chart that was read is named with its distance from her, as not checked."));
c.push(P("The same question always says when the low-fuel return is expected to fire: the clock time, how long from now, day or night at her expected position then, and that position. Day is the sun above the height it has at sunrise, twilight is down to 6 degrees below the horizon, and night is below that. Where home is out of range at that point, it names the low-fuel alert instead, since no return is sent there."));
c.push(P("`Confirm` starts her, as Start always did. `Cancel` sends nothing. The question takes the place of Start's own question, and it is asked in the simulator too. It commands nothing."));
c.push(P("Only the `Start` button asks it. A survey row's Go-To, `Continue` and `Re-fly` ask their own question before their upload, and the console's own starts (a resume, the guard, a chain) are not held by it. What the preflight found and your answer are kept in the session log."));
c.push(P("The figures are estimates from the fuel card's projection: the vessel file's burn law, the plan's speeds and the set now. The time does not count the plan's waits and holds."));
c.push(H2("11.3  Pause, Stop, E-STOP"));
c.push(P("Pause, Stop and E-STOP all stop the vessel, and they differ in what each leaves behind. To stop her, choose by what you want next:"));
c.push(B("To take the way off and keep her place in the plan, press `Pause`. `Start` resumes. She drifts while paused, so to hold her where she is, use HOLD, which station-keeps (8.3)."));
c.push(B("To end the run, press `Stop`. The plan reverts to its first waypoint. To run it again, Upload and Start."));
c.push(B("To cut the motors from the console, press `E-STOP`. It latches a command-side motor cut and force-disarms. Clear it and arm again before you command anything (11.3.4)."));
c.push(B("If the vessel does not take the E-STOP, or the link is lost, take the transmitter."));
c.push(TBL(["Control", "Does", "Recover by"], [
  ["`Pause`", "Takes the way off and keeps the next waypoint active. Nothing holds her on station while paused: she drifts with any current or wind (HOLD station-keeps). A vessel that was station-keeping goes back to it when resumed.", "`Start` resumes; or right-click a survey line → RESUME FROM HERE"],
  ["`Stop`", "Aborts the run and reverts to the first waypoint", "Re-Upload and Start"],
  ["`E-STOP`", "Latches a command-side motor cut and force-disarms", "Clear E-STOP, then re-arm"],
], [1300, 5060, 3000]));
c.push(P("Stop, E-STOP and a disarm each end station-keeping along with the run. After them, nothing the console does will set the vessel moving again until you command it. Start on a plan that has already run to its end runs it again from its first waypoint. Stop, Pause and E-STOP are taken from any browser tab of this console (15.1)."));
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
  "Pause the run. RESUME FROM HERE is offered only while the run is paused, or while the guard holds a survey (below).",
  "Right-click a survey line at the point you want the survey picked up from. The click snaps to the line, and the row names the line and how far along it the point is.",
  "Choose RESUME FROM HERE. The console routes the vessel to that point and runs the line in the direction the plan runs it, then the rest of the plan.",
]));
c.push(P("A line still ahead skips what lay between, and a line already flown is run again from that point. The speed is the governor's: the transit to the point at the transit speed and the line at the survey speed, as after Upload and Start. Select LOW yourself if you want the survey slow."));
c.push(P("If the console cannot route a way in, or the point is one the keep-out model would hold the vessel off, it refuses before anything is sent and says why. A vessel holding at a Go-To point and then paused is refused too, because a held plan cannot be amended. If the run stopped being paused while it was routing, it sends nothing."));
c.push(P("**While the guard holds a survey** it can hand back (for a contact or a charted feature), the row is live whether or not you pressed Pause. The remainder is re-uploaded from the point you choose, routed there round the keep-outs and the AIS contacts. A point on the near side of a contact the vessel is holding for is refused, saying that the console routes round her itself."));
c.push(H3("11.3.3  Routing round an AIS contact"));
c.push(P("To take her round a contact:"));
c.push(STEPS([
  "Right-click the AIS contact (her hull on the chart).",
  "Choose ROUTE ROUND <name> (her length is in the key).",
]));
c.push(P("On a survey, a Go-To, a Return-to-Home or a transit the guard holds for her, it is the way round now, which the console also does by itself as soon as she is on station. On one running or paused, the plan is amended round her from the first point of her line (or of the leg) beyond her ring, with the way in routed round the keep-outs and the contacts."));
c.push(P("When it cannot, the row says why (not on a coverage line, held for a charted feature, arm first). The held bar's ROUTE ROUND HER NOW is the same press, and is refused in words while the hold is paused. Press PAUSE again first."));
c.push(H3("11.3.4  Releasing an E-STOP"));
c.push(P("**E-STOP from a second tab.** Any browser tab of this console may latch the E-STOP (a Stop, a Pause and an E-STOP are taken from any tab). Its release is the supervising tab's alone. A release from another tab is refused, the latch stays, and the refusal says so."));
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
c.push(B("The RUN block's status line and percent, the fastest read on whether the run is progressing."));
c.push(B("**The line tip:** hold the pointer over the survey line she is running, or over the transit she is on, and a tip beside it gives the time and the distance to its end. A Go-To, a Return-to-Home and a Transit end at the route's last waypoint. In a survey the approach, a hop to the next area and a long leg between two lines end where the next line begins, and the tip names that line. The time is at her speed over the ground. While she is stopped it is at the plan's speed for that leg, and the tip ends `(plan spd)`. A line or a leg still to come shows no tip."));
c.push(B("Energy, against the distance still to run. The card gives endurance and range for fueled vessels."));
c.push(B("The communications bar. A degrading link is visible before it is lost."));
c.push(B("The Nogo row, if the vessel is transiting into an area the model was not built for. It re-extracts, and says so."));
c.push(B("The guard bar, read with the WPT counter: a HOLD or SLOW it raises names water on the route ahead of her (below)."));
c.push(B("**The AVOIDING badge:** a red badge at the top of the chart whenever the console has her off your track to get past something (11.4.1)."));
c.push(P("**The guard bar and the WPT counter.** On a plan the look-ahead walks the route the vessel is flying from the waypoint she reports steering toward, so a HOLD or SLOW it raises names water on the route ahead of her. A waypoint she has just reached is counted as passed, as the vessel counts it."));
c.push(P("The leg she is on is measured from where the vessel began it: her own position after a Start or a Resume, and the waypoint before otherwise. A plan the vessel has just taken is judged along its own route from its first moment, so a Return-to-Home begun while she is still turning is judged by where that route takes her, not by the way her bow points just then."));
c.push(H3("11.4.1  The AVOIDING badge"));
c.push(P("Whenever the console has her off the track you gave her to get past something, a red badge sits at the top of the chart reading `AVOIDING` and naming what she is getting past: `AVOIDING - DEVIATED ROUND A PIER`, `AVOIDING - ROUTED ROUND AIS: WORKBOAT (30 x 8 m)`, `AVOIDING - STEERED CLEAR OF ROCKS`. Once she has been off her track for more than a few seconds the badge also carries how long, as mm:ss."));
c.push(P("The Mission card's Doing row says the same thing in front of whatever she is doing. Hover over that row for the sentence saying when the badge comes down. The badge itself takes no mouse, so a click on it reaches the chart underneath."));
c.push(H4("When it goes up and comes down"));
c.push(P("It goes up the moment the vessel accepts the maneuver, not when the console decides to try one, so a badge means that she is off her line."));
c.push(P("**It comes down when she passes the waypoint the maneuver puts her back on her plan at** (the dog-leg's rejoin, or the point the way round picked the plan up at). That is the same rule on a coverage line and on a Go-To, a Return-to-Home or a transit, so the run back to the line still counts as avoiding. After an IN EXTREMIS escape, which uploads one waypoint and chains nothing, there is no such waypoint. That badge stays up until she is commanded somewhere, which is also what ends the escape itself."));
c.push(P("Commanding her anywhere yourself clears it, because a plan you have just given her has not been deviated from yet. So does resuming a held survey from the bar, resuming from a point you choose on the chart (which replaces everything ahead of her), and Hold, Stop or the E-STOP. After any of those, nothing is going to put her back."));
c.push(P("A pause and a resume do not clear it. That command only inserts a backtrack waypoint in front of what she had left to fly, so the badge follows the maneuver through it and comes down where it always would. It is shown while she is PAUSED, because the plan is intact and she is still off her track. Nothing is shown at all while she is stopped, e-stopped or disarmed, because the badge means she will be returned to her line, and after those commands nothing returns her."));
c.push(P("One bad telemetry frame does not clear it. The badge is worked out afresh from the frame in front of you, so a frame that arrives without the arming word says nothing, and the next good one shows the maneuver again."));
c.push(H4("In every window"));
c.push(P("**Every window shows it**, not only the tab in charge. The supervising tab publishes the badge on the heartbeat it already sends and the console serves it to every page, so a second chart tab, the controls window and another machine watching the same console all show the same badge, up to one heartbeat (two seconds) behind. The controls window draws it from the once-a-second check it already makes on the console rather than from the chart's own stream, so it can be a second or two further behind again."));
c.push(P("A tab that stops reporting stops publishing the badge, because only the tab running the ladder can return her to her line. That includes a tab that reported it was planning a route and then stopped."));
c.push(P("**Taking supervision over mid-maneuver does not take the badge down.** The console keeps the record (the elapsed time still counting on its own clock), and the tab you have just put in charge adopts it, pick-up and all. So the flag stays up in the window that is now commanding, and comes down when she passes the waypoint the maneuver puts her back on her plan at, exactly as it would have anywhere else."));
c.push(P("Reloading the supervising tab is the same, and so is closing the chart window and opening another one within two minutes. A window you open later than that starts clean. If the badge is up and you cannot see why, the guard bar and the last banners on the alerts card name the hazard and the rung."));
c.push(H2("11.5  End of plan — where the run leaves the vessel"));
c.push(P("The `End of plan` selector, on the Path planning card, decides what happens when a plan finishes:"));
c.push(TBL(["Setting", "At the end of the plan"], [
  ["RTH", "Return to HOME on a routed path and station-keep there (the default)"],
  ["Complete", "Stop"],
  ["Loiter", "Station-keep at the last waypoint"],
  ["Repeat", "Loop the route until you Stop"],
], [1400, 7960]));
c.push(P("With RTH selected, the return also happens at the end of a Go-To or a Transit, not only at the end of a survey. The RUN block's End mode says so for the whole run rather than only once the return begins, so you can confirm before the run ends where the vessel is going to finish."));
c.push(P("**End wait.** The field under End of plan holds her that many minutes (0 to 240) at the end of a Go-To, a Transit or a passage's arrival before End of plan RTH sends her home. Blank or 0 is none, the default. A finished survey or search goes home at once. The wait begins when she first holds there, and the banner, End mode and the Intent card say when she goes home."));
c.push(P("Press RTH to send her sooner. Set End of plan to Loiter to keep her there, which ends the wait. Any new command ends it too. A reload, another window taking over, the guard's hold and its resume, and being routed back to her hold leave the time she goes as it was. Lowering the minutes brings that time nearer; raising them does not put it off."));
c.push(P("Her fuel within 5% of the tank of her RTH point, where the low-fuel monitor would send her home (4.3.2), ends the wait early. That is a convenience. The monitor itself still sends her home at the RTH point, from the wait as from any hold. With no window supervising her the console stands her down (15.2), and nothing sends her home until you Continue her. A window whose plan saves are refused cannot record the wait, so End of plan RTH sends her home at once and says why."));
c.push(P("**The return starts slow.** It begins from the hold at the plan's end, so she first turns onto the way home at her slow speed, and takes the transit speed once her bow is within 30 degrees of the course she steers (8.1.3)."));
c.push(P("**And at a passage's arrival.** The arrival is the end of the mission, so End of plan RTH sends her home from it, along the passage when home is more than 50 km away. A section's end, a fuel stop and a port the passage was diverted to are not the end of the mission: there she waits for CONTINUE PASSAGE."));
c.push(P("The setting is live from the moment you change it. The end-of-plan return checks it continuously, so switching to RTH part-way through a run arms a return, and switching away from it disarms one. What waits for the next Upload is the behavior the vessel itself falls back on at its last waypoint with no console attached."));
c.push(NOTE("WHEN IT WILL NOT SAY RTH", "End mode shows a return only when the vessel can make it. With no HOME set, disarmed, E-STOP latched, on a Repeat run that never ends, or after a return that was routed and refused, it shows what the vessel will do instead."));
c.push(H3("11.5.1  A passage home from where she is"));
c.push(P("On diesel hulls past 50 km from home, RTH is planned as a passage from her position when there is no passage on the plan to go home along and no passage being sailed. The chart is read along the way home, the passage is planned coarse and its two ends in detail, and she is sent home a section at a time as an RTH. Until the first section is sent she carries on as she was. She holds at home at the end."));
c.push(P("This applies to your RTH, to End of plan RTH and to the low-fuel RTH. Your RTH and End of plan need the RTH reserve (4.3.2) on arrival home. The low-fuel RTH goes if she reaches home at all, and the survey she broke off is kept for CONTINUE after the refuel."));
c.push(P("It is refused, with the reason, when its ends cannot be planned in detail, home is a ROC's, the hull runs on a battery, or the fuel is short."));
c.push(H3("11.5.2  While the way home is planned: withdrawn, or asked again"));
c.push(P("Planning takes minutes, so before the first section is sent the way home is withdrawn, with nothing sent, when:"));
c.push(B("you press STOP, PAUSE, HOLD or E-STOP;"));
c.push(B("a new link comes up, or home moves;"));
c.push(B("the guard commands an escape (whether or not she takes it);"));
c.push(B("this console commands another motion (uploading a new survey counts), or she is commanded elsewhere."));
c.push(P("A hold is waited through, except by End of plan, whose way home is also withdrawn if you switch End of plan away from RTH while it plans. A low-fuel RTH is also withdrawn if you turn the energy override on while it plans."));
c.push(P("**Asked again.** A low-fuel RTH withdrawn because home moved, or by the guard's escape, is asked again, and so is End of plan's way home, because neither is your word against going home. The banner says End of plan RTH WAITING, and it is asked again 15 seconds later, for the home she has now."));
c.push(P("What would have withdrawn it while it planned ends it. That is pressing STOP, PAUSE, HOLD or E-STOP in this window, or another command this console gives (uploading a plan counts), at any time in those 15 seconds. It is also a PAUSE or STOP from another window, or End of plan switched away from RTH, if still so when the 15 seconds are up. The banner then says End of plan RTH is not asked again, and why."));
c.push(P("After the guard's escape it is asked again once, and only if the guard has been quiet since. Otherwise it ends there, and you command her when it is safe."));
c.push(P("**One way home at a time.** Pressing RTH again, or a low-fuel RTH while yours plans, joins the one being planned and goes with it. If the first is withdrawn for a reason of its own, the second is planned again on its own. While a section is being sent, End of plan and the low-fuel RTH wait and try again 15 seconds later, and your RTH asks you to press it again."));
c.push(P("**The way home before your plan.** The planner takes one plan at a time. When the Passage tab is planning a passage (Plan passage, or a Go-To past 50 km being planned as one), the low-fuel RTH and your RTH withdraw it and the way home is planned as soon as it lets go. The banner says the passage was not planned and which RTH took the planner. The chart tiles it read are kept, so pressing Plan passage again later picks up from there. End of plan's return does not withdraw it. It waits and tries again 15 seconds later. A STOP, home moving or another command while the passage lets go withdraws the RTH, and nothing is sent. If the passage has not let go within a minute, the RTH waits as above, and the passage is still withdrawn when it ends."));
c.push(P("Within 50 km the return is planned in one chart box, and it is kept while it plans the same way (8.4)."));
c.push(H3("11.5.3  Her hold, and which window sends her home"));
c.push(P("After an escape she took she holds where the guard put her, and nothing is sent home from that hold. The next plan you command goes home at its end. Being routed back to the hold an escape left her on does not withdraw an RTH you pressed there."));
c.push(P("When she is set off her hold and the console routes her back to it, that is the same motion carrying on. An End of plan return already sent, refused or waiting at that hold is not sent again when she is back on station. She is routed back even while End of plan plans its way home or waits to ask again, and only by the window that supervises her."));
c.push(P("She is never routed back over a command still on its way to her. The console refuses a re-approach once she is on another run or no longer holding. A new motion first seen at its hold (she arrived before this window saw her under way) arms a new return at its end. An Upload the console takes counts as your command even when the chart cannot show it because she was being routed back as it went out, so a way home being planned or waiting is withdrawn by it."));
c.push(P("**Which window.** End of plan's return is decided in each window as she arrives. A window that is only watching sends nothing, and taking over later does not send her either. If no window was supervising her when she arrived, press RTH. An End wait is the exception: a window that takes over sends her home when the wait ends, and if no window was supervising when she arrived, the wait begins at the take-over."));
c.push(H3("11.5.4  When planning the way home takes too long"));
c.push(P("**The chart read along the way home** is given up if it has not finished 30 minutes after it was asked for, and the refusal says how much was read. End of plan and the low-fuel RTH try again 15 seconds later, and your RTH asks you to press it again. The tiles read are kept, so the next try picks up from there. Plan passage and Read chart give up the same way."));
c.push(P("A single request the console does not answer within 30 seconds, or one that fails on the network or with the console's own error, is asked again rather than taken as a refusal. A console that has answered nothing it could use for 2 minutes is given up then, not after the 30, and the refusal says what the last request got. Tiles the console could not read are not counted as read."));
c.push(P("Where End of plan or the low-fuel RTH will try again, the banner says RTH WAITING rather than refused. If you switch End of plan away from RTH meanwhile, its return is withdrawn."));
c.push(P("**The rest of the planning** gives up the same way and is tried again the same way: the planning grids if the console has answered none for 2 minutes or they are not all in after 5, the coarse search after 5 minutes, and the detailed plan of either end if its chart has not arrived in 5 minutes or its route search has run past 2. The banner names which did not answer."));
c.push(P("On the Passage tab, a plan whose end was given up stays on the chart marked NOT SAILABLE, with what did not answer. Press Plan passage again. If the console is restarted while the chart is being read, the read is asked for again."));
c.push(P("**Sending the first section** has an end too. Once the way home is planned, sending its first section reads the chart round it. That read is the same one behind Go-To, Upload, Transit, Punch Out, Set Home and the guard's own area, and it is given up at 30 minutes, longer for a wide box (90 seconds a chart tile, up to about 2 hours)."));
c.push(P("The console's own error, a network failure or a reply that is not a chart ends that read at once, and the banner names which. STOP, PAUSE, HOLD or E-STOP pressed while it is waited on ends it within a second. End of plan and the low-fuel RTH then say RTH WAITING and try again 15 seconds later."));
c.push(P("Your RTH, a Go-To, a Transit, an Upload and Sail passage then say nothing was sent and to command it again. Punch Out says the lines were not trimmed, and Set Home says the point was not checked. This holds even when the command's points lie in water already read."));
c.push(P("After a time-out the console goes on reading and keeps the tiles it reads, and the banner says so only then. A second Set Home given while the first is still being checked replaces it. The guard keeps the model it has. If the chart round her cannot be read again while she is in the water already read, the NOGO row says so and it is read again every 30 seconds while she has a position fix."));
c.push(P("If the reply to a section's command is lost, End of plan and the low-fuel RTH ask again 15 seconds later. If she took it, nothing more is sent."));
c.push(P("**Nothing else cancels the read.** The console never stops the chart read along the way home itself. The background measure of her distance home by water reads the same chart, but it asks the console only for a way home it can use and cancels nothing, and the console does not let one window's cancel stop a chart read another is waiting on."));
c.push(P("A window left open on an older page can still send a cancel. Reload it when the vessel is not under way. If the read is stopped all the same, the banner says so, End of plan and the low-fuel RTH try again 15 seconds later, and your RTH asks you to press it again."));

// 12 --------------------------------------------------------------------------
c.push(H1("12  Remote Operations Centers and a moving HOME"));
c.push(P("`ROC` tracks the place the vessel is operated from, and lets you make it HOME. There are two kinds:"));
c.push(B("SHORE: a fixed position. Its arrival point is offset from it by a range and bearing you enter, so you can place the recovery point at the ramp when the antenna is elsewhere."));
c.push(B("SHIP (mothership): a position that moves. Its offset is normally measured from the ship's own course, so “so many meters astern” stays astern as she turns."));
c.push(H2("12.1  Place, edit, confirm"));
c.push(P("To place a Remote Operations Center:"));
c.push(STEPS([
  "Click `+ Shore` or `+ Ship`.",
  "Click the chart to place it. It is now STAGED: editable, and it cannot be HOME.",
  "Set its position and its recovery offset. For a ship, set its heading and speed as well.",
  "Press Confirm. That activates it, and starts a ship steaming.",
  "To make it HOME, pick its HOME radio on the card.",
]));
c.push(P("Selecting Hold reverts it to staged, for editing again."));
c.push(P("**A ship read back from the file comes up held.** A ship that was under way when the ROC list was last saved comes back staged, where the file has her, with her heading and speed still on the card, and the console's window says so. Press Confirm to start her again. A shore ROC, and a ship lying still, come back as they were saved. Only the simulator steams a ship. On a real link, a ship you confirm with no GPS feed still reads as under way, though nothing moves her."));
c.push(P("**HOME from a ROC.** Pick a confirmed ROC's HOME radio on the card to make it HOME: Return-to-Home then goes to its arrival point. No ROC HOME (HOME to her position), under the list, stops using any ROC as HOME. If a ROC was HOME, HOME becomes the boat's present position, not her launch point, and the note line says so. To put HOME back at the launch point, use SET HOME HERE on the chart menu (8.5)."));
c.push(P("**A ROC's position from GPS.** Instead of typing its position, a ROC can follow a GPS feed: GPS sim attaches a simulated one, and an address typed as host:port with Conn connects to a real NMEA feed over TCP. While a feed is attached, the position fields (and a ship's heading and speed) are locked. Detach returns them to manual. A feed is not kept over a restart, so a ship that had one comes back held (12.2)."));
c.push(H2("12.2  Removing one, and what survives a restart"));
c.push(P("To remove a Remote Operations Center:"));
c.push(STEPS([
  "Open the ROC list with `ROC`.",
  "Press `Remove` on the ROC's row. It is deleted immediately: the row goes and the registry is written straight away.",
]));
c.push(P("**The list you see this session is not bounded:** place as many operations centers as the work needs. What is bounded is what comes back. Only the three most recently placed survive a restart, so the card cannot fill up with the leftovers of every session that went before it. If one of them is HOME it is always among the three, so that it is there to make HOME again."));
c.push(P("**HOME itself does not survive a restart.** The ROC that was HOME comes back as a ROC, not as HOME: after a restart HOME is the vessel's first fix until you pick a ROC's HOME radio again (12.1)."));
c.push(P("**Nor does a ship's way.** A ship that was under way comes back held. She is staged with her heading and speed where the list was last saved, not where she had got to when the console stopped. Confirm starts her (12.1). The console does not rewrite the file to say so. The file says she is held the next time the list is saved for another reason (a Reset, a Spawn, a vessel switch)."));
c.push(NOTE("IF THE CARD OPENS WITH ROCS YOU DO NOT RECOGNIZE", "It trims itself to the three most recent on the next start, so you do not have to delete anything by hand."));
c.push(P("A long list is also slow to edit. Every change re-sends and re-draws the whole list, so with a very long one a Remove can take about a second to appear, which looks like a button that does not work."));
c.push(H3("12.2.1  Removing the ROC that is HOME"));
c.push(P("Removing the ROC that is HOME moves HOME to where the vessel is at that moment, not to her first fix or to where Set Home last put it. To remove it and choose where HOME goes:"));
c.push(STEPS([
  "To hand HOME to another ROC, confirm that one (12.1) and pick its HOME radio first: the ROC you remove is then no longer HOME.",
  "Press `Remove` on the ROC's row. It is deleted at once, with no question asked.",
  "If it was still HOME, read the note line: “Home was following a ROC that is no longer selected - home is now the present position.”",
  "To put HOME somewhere else, right-click the point on the chart, choose Set Home here, and read the banner (8.5.1).",
]));
c.push(P("Set Home here does not hold while a ROC is HOME. The ROC's arrival point takes HOME back at the next update, though the banner says Home set. Set it after the Remove. No ROC HOME (HOME to her position), and Hold on a ship that is HOME, also move HOME to her present position."));
c.push(H2("12.3  A moving recovery"));
c.push(P("With a ship under way selected as HOME, Return-to-Home chases it. The console re-aims the vessel at the current arrival point as the ship moves. A moving recovery point is driven direct rather than routed, because a detour computed to a point that has since moved is no longer valid."));
c.push(P("**A ROC that is not moving** (a shore station, or a ship lying still) is returned to like the console's own HOME: on a routed path, held off it where it must be, with the clear water round the hold point and the slow arrival (6.5.11). The note names it. If a ROC's GPS link is lost, the note says the point is where it WAS, not where it is."));
c.push(P("**A ship that gets under way after you press RTH** is chased from the first frame that reads her moving. The route to where she lay is dropped, and the boat drives straight at her, re-aimed as she moves and untested against the chart and the vessels between. The note says she got under way. Only the ROC the return was planned to is chased, not another selected since. A Stop and a Start of that RTH chase her too."));
c.push(P("**A chase you stop or pause is taken up again by Start.** Press Start (or Continue) on that Return-to-Home and the boat chases her again from where she is now, not to the point she was at when you stopped. The note says she is being chased again, or that she lies still now and the boat is driven to where she lies. That does not happen if you have made another ROC home meanwhile: re-home to chase that one."));
c.push(NOTE("CHECK THE CLOSING SPEED", "A return converges only if the vessel can overhaul the ship. The card computes the closing rate against this vessel's own top speed and says when the vessel cannot catch the ship. A mothership that one vessel overhauls easily is never reached by a slower one."));

// 13 --------------------------------------------------------------------------
c.push(H1("13  Contingencies"));
c.push(H2("13.1  The link drops mid-run"));
c.push(P("When the link drops while she is running:"));
c.push(STEPS([
  "TAKE THE TRANSMITTER.",
  "Keep your eyes on the vessel. The console has disarmed and stopped commanding, and reports the vessel's own failsafe.",
  "When the link returns, decide whether to recover the run. The console will not resume it by itself. To recover it, see 13.1.1.",
]));
c.push(P("The console disarms itself and stops commanding after roughly three seconds without telemetry. It will not resume by itself when the link returns. Whether to recover the run is your decision, made while watching the vessel. The session record captures the dropout."));
c.push(H3("13.1.1  Recovering the run after the link comes back"));
c.push(P("To recover the run after the link drops mid-run and comes back:"));
c.push(STEPS([
  "Check the top bar: the link dot is green, the text beside it ends in `ok`, and the autonomy pill reads SAFE, not FAILSAFE. Until then ARM, UPLOAD, START and every motion are refused with LINK LOST.",
  "Look at the vessel and the water round her. Keep the transmitter until you are ready to hand her back to the console.",
  "Press ARM and confirm (2.2.1).",
  "Press UPLOAD, which routes a new approach from where she is now. Then press START, and she runs the plan from its first waypoint.",
  ["To leave out the surveys she has finished, click the first unfinished survey's row in the survey table and press its GO-TO instead. It uploads the plan from that survey on and starts it (9.9.5). Each row reads how many of its lines she has run.", "On a passage, press CONTINUE PASSAGE, beside Start. It takes her back to where she left the passage and on along it (8.7.5).", "After a Go-To, Return-to-Home, Transit or Hold, give the command again."],
  "Watch the RUN block until it shows the run under way (4.3.1).",
]));
c.push(H4("What survives a dropout, and why there is no Resume"));
c.push(P("**She is stopped, not paused.** The console records it as a Stop (11.3) and leaves her disarmed, so there is no RESUME, CONTINUE or RESUME FROM HERE to press. START without a new UPLOAD sends her back to the first waypoint of the old route, which was planned from where she was then."));
c.push(P("The console keeps the plan itself, how many of each survey's lines she has finished, and where she left a passage. On a passage the banner says she left it for a Stop, because the console records a dropout as a Stop."));
c.push(H2("13.2  A command is refused"));
c.push(P("When a command is refused:"));
c.push(STEPS([
  "Read the reason. The console names it, and pulses the blocking feature on the chart with a cross.",
  "Choose a remedy, in order of preference:",
  ["Re-plan around it.", "Move the target.", "Widen or narrow the buffer deliberately.", "Take manual control."],
]));
c.push(P("Do not repeat the command hoping for a different answer. The model has not changed."));
c.push(P("**When no way round was found.** A refusal that names what the straight line crosses and says that no way round it was found does not mean that every way is closed. The console searches the water between her and the target and about 8 km beyond it on every side, and the way may lie further out, round a long headland or an island. Send her to a point on the way with GO-TO HERE, then give the command again from there. For a return, the banner offers this first, before moving HOME."));
c.push(P("**When the refusal says she lies inside your buffer.** A refusal may end \"she lies inside your 3.0 m buffer, and no leg out of that water was found that keeps the buffer\". She is nearer a charted feature than your Buffer m. The way out of such water may stay about as near that feature as she already lies. It keeps the whole buffer off everything else: a pile, a float, the next pier. Here no way out was found that does."));
c.push(P("Lower Buffer m under Route rules until a way opens, or move her clear with the radio-control transmitter, then give the command again. Where the refusal says it of the target or of a waypoint, move that point into more open water. A refusal without those words means a first leg was found for her, and the way is closed farther on."));
c.push(H2("13.2.1  Corner slowing has lapsed"));
c.push(P("When you Upload, the console walks the routed plan and works out which corners the hull would round inside the keep-out buffer at the survey speed. It says how many in a banner, then commands the LOW speed at each of those corners by itself as the vessel reaches them. Everything else in the plan runs at the speed you set. The corner slowing applies only to the plan that was measured, identified by the waypoint numbering the vessel reports."));
c.push(P("Four things change the plan, and each one ends the corner slowing: the clearance guard deviating around a hazard, a resume that backs the survey down the line to overlap what the hold missed, a resume of a remainder the guard had held, and any new Upload. The first three put up CORNER SLOWING HAS LAPSED and name which one it was. After that, nothing is slowed for a corner. The clearance guard is unchanged and still assesses the track ahead, but the corner speeds are gone."));
c.push(P("What to do when it lapses:"));
c.push(STEPS([
  "Set the survey speed to its slowest whole knot to fly the rest of the plan slowly. That is the hull's low speed rounded up, which on the DriX and BEN is the speed the corners would have been taken at (the small-class hull's 1.5 kn low becomes 2).",
  "If the run still has a long way to go, have the corners measured again. Hold, Upload the plan again and Start, and the console re-measures against the plan the vessel is flying.",
]));
c.push(P("The corners can only be measured again by an Upload. The console does not guess which corners of an amended route the old numbers name, because a slow command at the wrong waypoint is worse than no slow command at all."));
c.push(P("A command the vessel refused does not end the corner slowing, because a refusal means she is still flying the plan the corners were measured on. A command whose reply was lost does end it, because she may have taken it and the console cannot say which route she is on."));
c.push(H2("13.3  The plan will not route"));
c.push(P("When the plan will not route, check in turn:"));
c.push(STEPS([
  "Check the Nogo row. If it gives a reason in amber rather than a zone count or `clear — none charted`, there is no model (see 13.4).",
  "Check the buffer. A tight marina may need a smaller one, but the vessel's own floor still applies.",
  "Check the vessel. A deep-draft profile refuses water a shallow one crosses.",
  "Check the water level band. A remote reading is not applied, so charted depths are being used raw.",
]));
c.push(H2("13.4  No chart coverage"));
c.push(P("The console says so and routes DIRECT. Every leg is then unverified, and the clearance guard does not assess contacts. The same holds where the chart was read but not whole (6.2.1). Press NOGO to read it again. Open water read whole is a different case: the row reads `clear — none charted` and the model is in force. Choose one:"));
c.push(B("Work manually."));
c.push(B("Pre-cache the chart for the area before you go (13.4.1)."));
c.push(B("Accept the risk explicitly and keep the vessel in sight."));
c.push(H3("13.4.1  Caching the chart for the area before a job"));
c.push(P("To make sure the chart for the operating area is loaded and cached before you go, do this while you still have a network:"));
c.push(STEPS([
  "On the Path planning card, open the PASSAGE tab. With no line on it, the chart is armed at once and says DRAWING PASSAGE · ESC TO STOP. If it is not, press DRAW.",
  "Click the chart in the middle of the operating area, or at a few points across a large one. The line runs from the boat through your points.",
  "Press READ CHART. The line under it counts the tiles (`reading chart: 3 of 8 tiles`), and a tile not read before takes up to a minute.",
  "Read the banner when it ends. It closes `The tiles are kept: this water is read from them from now on, offline too.` If it says a tile could NOT be read, press READ CHART again.",
  "Press Esc, then CLEAR on the tab to drop the line.",
  "To keep the chart picture as well, in a terminal in the console's folder run `python asv_console.py --fetch-charts \"LAT,LON,RADIUS_KM\"` with the area's center and a radius in km (`\"43.07,-70.71,5\"` for 5 km round New Castle). It ends `done: N fetched, N cached, N failed` and exits without starting a console.",
  ["If it stops at `tile cap (6000) reached`, shrink the radius, or narrow `--zooms` (8-16 by default)."],
]));
c.push(H4("What is cached, and how to tell"));
c.push(P("READ CHART keeps the chart's features, which the keep-out model is built from, for every quarter-degree chart tile within 5 km of the line. `--fetch-charts` keeps only the chart picture the chart window draws, at zooms 8 to 16 by default. Panning and zooming over an area also keeps the picture tiles drawn. Neither moves the boat, and both work on any hull. Only PLAN PASSAGE and SAIL PASSAGE on that tab are for the diesel hulls."));
c.push(P("The cache is the `charts` folder in the console's folder, used by every console run from that folder (`--state-dir` does not move it), and it is not capped. Nothing on screen maps what it holds. To check an area, press READ CHART on the same line again, or run the same `--fetch-charts` again. What is kept answers at once, and the command counts it as cached, with none fetched."));
c.push(P("**Without a network**, an area never read cannot be read. The banner says the chart here could NOT be read, the Nogo row is amber, and nothing is routed there, not even straight, until it is read (6.2.1). Kept tiles are served offline whatever their age."));
c.push(H2("13.5  Energy running low"));
c.push(P("The energy readout bands as it depletes, and fueled vessels report endurance and range. When it runs low:"));
c.push(STEPS([
  "Decide against the distance still to run and the distance HOME, not against the percentage.",
  "Allow for the return. It is a routed transit and may be considerably longer than the straight-line range shown.",
]));
c.push(H2("13.6  The turn is reported untrackable"));
c.push(P("See 9.5.1. The pattern asks the vessel to reverse where no turn it can fly is clear, so Add to plan is refused. To clear it:"));
c.push(STEPS([
  "Read the note under the button, which lists the remedies that apply there.",
  "Apply one of them:",
  ["Pull the line ends back from what refused the turn.", "Strike off a run.", "For a turn the vessel could not track, slow the TURN speed. The punch reruns by itself.", "For a pattern of teardrop turns, widen the spacing."],
  "After any other change, Punch Out again.",
  "If Punch Out's own clearing stopped before it finished, read why on its row on the Survey card, then press Keep clearing or Clear again, or strike runs by hand.",
]));
c.push(P("Punch Out strikes the blocking runs off by itself, one at a time (9.5.1, CLEARING BLOCKED LINES). Its row on the Survey card says why when it stops before it has finished."));
c.push(H2("13.7  A reading on the card looks stale"));
c.push(P("The water level updates on the tide service's own cadence, not instantly. A station change can leave the previous value standing for a few minutes, which is why the reading is banded by distance. Traffic type information also lags, because vessels broadcast their static data on a slow cycle."));
c.push(P("Every environmental reading says how old it is. The water level always shows its age, and past 25 minutes it is no longer applied to charted depths. The compass rose's tip gives the age of the oldest buoy report behind the wind and the sea. Buoys report about hourly, so an hour is ordinary there. The current is recomputed every minute and shows an age only once it is more than five minutes old, which means the console has stopped refreshing it."));
c.push(P("If a row's tooltip says the last update failed, the console hit an error fetching that reading and carries on. The reading stands, aging, until a new one arrives. When the Current row says the port's model does not cover this position, no current forecast exists for where the vessel is."));
c.push(P("**The current row while NOAA's model server is slow.** The look for a new forecast cycle runs behind the reading. If the server has not answered within 20 seconds, the row says the look has not answered and goes on refreshing from the cycle it holds. The new forecast lands when the look does. A cycle on disk that cannot be read is set aside and fetched again, and the row says so."));
c.push(P("**An amber age on the traffic card** is a vessel under way whose last position report is over a minute old. The feed has not heard her since, and the guard cannot place her (6.5.4). It is not a fault in the console, and it is common on the public feed. A receiver of your own places the vessels in its range (6.5.3)."));
c.push(H3("13.7.1  When the water level is stale"));
c.push(P("When the water level is stale (the WATER LVL row shows an age over 25 minutes and ends `⚠ (datum)`), the level is not added to charted depths. What to do:"));
c.push(STEPS([
  "Hover the WATER LVL row. The tooltip says how old the reading is and, if the console's last update failed, `The last update failed:` and why.",
  "Press ↻ beside `WATER M` under ROUTE RULES on the Path planning card. The console asks the nearest stations again at once. If a fresh reading comes, the row shows its age and `⚠ (datum)` goes.",
  "If it stays stale, open the station's own page with ⏏ Tide on the top bar (15.3), or look at it if it is open, and see whether the station is still reporting.",
  "Decide whether the job can run on chart datum meanwhile, using the depths as charted. That is the conservative way unless the tide is below datum.",
  "If you know the local level and need the correction, or the tide is below datum, set the water level by hand (7.3.1).",
  "When the station's page shows it reporting again, clear your level (7.3.1). While your level is in force, the row shows it and not the station's.",
]));
c.push(P("The age is timed from the station's own observation, so a reading goes stale when the station's own newest observation is that old, or when the console's updates fail and it keeps the last reading it had. The tooltip then says the last update failed. With no answer from the tide service at all, the row reads `--!` instead (7.2.2)."));
c.push(H2("13.8  CONSOLE FAULT or TELEMETRY STALE"));
c.push(P("TELEMETRY STALE means no update has reached this page for more than two seconds while the console should be sending them. The chart and every readout are frozen where they were, the link dot is red, and the text beside it reads `stale`. The clearance guard, which runs on every update, is not watching."));
c.push(P("When TELEMETRY STALE is up:"));
c.push(STEPS([
  "If the vessel is under way, TAKE THE TRANSMITTER.",
  "Find out whether the console is still running, using the checks in 13.8.1.",
]));
c.push(P("The banner goes by itself when updates arrive again."));
c.push(P("CONSOLE FAULT means something failed and kept running, and the banner says which:"));
c.push(B("`This page has failed to process N recent telemetry frames` means the page's own handling of each update is failing. That is where the clearance guard, the speed governor and the end-of-plan chain run, so those protections may not be running."));
c.push(B("`The console's telemetry loop has failed N time(s) since HH:MM:SS` means the console itself hits an error while it produces updates and carries on. Readings may be wrong."));
c.push(P("When CONSOLE FAULT is up:"));
c.push(STEPS([
  "Read which failure the banner names, and follow 13.8.2.",
  "For the page's failure: reload the page, and take the transmitter if the vessel is under way.",
  "For the console's telemetry loop, the console's own window and the session log have the detail.",
  "If the banner keeps coming back, report it as a defect, with the error it names.",
]));
c.push(P("Either banner goes after two seconds without a failure."));
c.push(H3("13.8.1  TELEMETRY STALE: what to check"));
c.push(P("TELEMETRY STALE is about the console and this page, not the vessel's link. When it is up, check in turn:"));
c.push(STEPS([
  "If the vessel is under way, TAKE THE TRANSMITTER: the clearance guard is not watching while the banner is up.",
  "Look at the console's own window, the one it was started in. If it has closed, or its last lines say it is shutting down or has stopped, the console has stopped. Start it again as in 13.9.1.",
  "If that window is still open, reload this page. If the page will not load, the console is not answering. Restart it as in 13.9.1.",
  "If the page loads and its readouts move again, this page had stopped, not the console. Keep it from freezing or sleeping (15.2.4, 15.2.5).",
  "If the page loads but its readouts still do not move, the console is running and sending no updates. Restart it when she is not under way (13.9.1), and report it with the time.",
]));
c.push(P("The banner goes up when no update has reached this page for two seconds while the console is connected to a vessel, and the text beside the link dot then ends in `stale`. A lost link to the vessel is different: the console goes on sending updates, the autonomy pill reads FAILSAFE and the text ends in `lost` (13.1). The banner goes by itself on the next update."));
c.push(P("**A loop that stood still says where.** If the console's window has a line that begins `[engine] the telemetry loop has stood still for 2.1 s`, one pass of the console's loop had not ended after that long. No update is sent while it lasts, so TELEMETRY STALE stands on the page. The line names the call the console was waiting in. A second line says when the loop runs again and how long that pass took. The recording holds both (`loop_stall`, `loop_stall_end`). Report it with those lines."));
c.push(P("**What the console said is kept** in console.log, in the logs folder (14.3.1), each line with its time. Read it when the console's window has closed, or to find what it said before it stopped. A console ended from the Task Manager or by a loss of power can be missing its last second or so, and an error Python itself could not report is not in it."));
c.push(H3("13.8.2  Clearing a CONSOLE FAULT"));
c.push(P("When CONSOLE FAULT is up, read which failure it names, then:"));
c.push(STEPS([
  "If the vessel is under way, take the transmitter. A fault in this page can leave the clearance guard and the speed governor not running.",
  "If it says this page has failed to process recent telemetry frames, reload the page. If the reloaded page reads 👁 VIEW ONLY · TAKE OVER, press it (15.1.1).",
  "If it says the console's telemetry loop has failed, check her position, speed and heading against what you can see, because they may be wrong. The console's own window names where it failed, in a line saying the telemetry loop raised and carries on.",
  "Wait. Either banner goes by itself after two seconds without a failure.",
  "If it comes back, report it as a defect with the error the banner gives in brackets and the time. The session record has it too (14.1).",
]));
c.push(H3("13.8.3  When the console's PC slept"));
c.push(P("The console runs on a PC, and while that PC sleeps the console does not run at all. There is no clearance guard, no speed governor, no supervision and no recording. The vessel keeps her own safety systems throughout, and the RC transmitter is master."));
c.push(P("**While she is armed or a run is in progress, the console keeps its PC awake.** It asks Windows to hold off the sleep that comes when nobody is using the PC (its idle timer) and, while a run is in progress, to keep the display on too. It lets go when she is disarmed, and it changes none of the PC's settings. Three things still put the PC to sleep or off, and the console says which of them apply at its start and in the HISTORY list each time she is armed:"));
c.push(B("Closing the lid, where the PC's power settings make the lid sleep it."));
c.push(B("Pressing the power button, where they make the button sleep it or turn it off."));
c.push(B("Windows hibernating the PC at its critical battery level, whatever the console asks. Run it on mains power."));
c.push(P("While a run is in progress the chart window in charge also asks the browser to keep the screen on in front of it. The browser lets go while the window is hidden, and the window asks again when it is shown."));
c.push(P("**Started with `--no-keep-awake`**, the console asks for nothing, and the PC may sleep on its idle timer in the middle of a mission. Its window says so at the start, and the HISTORY list says so each time she is armed. On a system other than Windows the console cannot ask, and the PC's own sleep settings apply."));
c.push(P("**Two bars on the ALERTS card stand while she is armed:**"));
c.push(B("A red NOT KEPT AWAKE bar: Windows refused the console's request, or the console's watch of its PC has stopped. The PC may sleep on its idle timer, and with the watch stopped a sleep would not be recorded. Keep the PC in use, or set its sleep to Never, until she is disarmed, then restart the console."));
c.push(B("An amber ON BATTERY bar: the PC is not on mains power, and keep-awake does not stop Windows hibernating it at critical battery. Put it on mains power."));
c.push(P("**At a wake**, the console's window has one line for the sleep (`[host] this PC was asleep 1 min 0 s (14:02:11 to 14:03:11): the console did not run`), and the page has one banner (`⚠ THIS PC WAS ASLEEP for 1 min 0 s (14:02:11 to 14:03:11): the console did not run`). While she is armed or a run is in progress, the banner goes on to say that no clearance guard or speed governor watched her meanwhile, and to read the chart and the Mission Status card before relying on the console again."));
c.push(P("The banner reads THIS PC WAS PROBABLY ASLEEP where the console could judge the sleep only by the PC's wall clock, which also moves when someone sets it by hand. It reads THE CONSOLE STALLED where the PC did not sleep but the console did not run for 30 seconds or more. A page opened from another PC says THE CONSOLE'S PC."));
c.push(P("It takes the place of any banner but an alarm. Under an alarm, it goes into the HISTORY list instead. TELEMETRY STALE may rise for a moment at the wake and goes by itself. The page's own THE PAGE STOPPED RESPONDING and THIS TAB WAS ASLEEP banners do not stand for the same gap. Either may show for a moment and is then kept in the HISTORY list."));
c.push(P("**A sleep longer than the vessel's supervision limit**, 45 seconds on every vessel supplied (15.2), usually stands her down at the wake as well, because no browser tab supervised her while the PC slept. The banner then is the stand-down's, and it says why: `⚠⚠ SUPERVISION LOST — this console took the way off at 14:03:12 because this PC was asleep for 1 min 0 s (14:02:11 to 14:03:11) and the console did not run, ...`, or that the console stalled. The console's window says the same in its `[supervisor] ⚠⚠ STOOD HER DOWN` line."));
c.push(P("The session record has every sleep with its times and what she was doing, the PC's power at the start and at each change (onto its battery, back on mains, low, critical, battery saver on or off), and each keep-awake request and refusal, even while the recording is quiet (14). When the PC slept:"));
c.push(STEPS([
  "If she is under way, look at her, and take the transmitter if she needs it.",
  "Read the chart and the Mission Status card: where she is, what she is doing, and whether the run is still the one you expect.",
  "If she was stood down, recover her as in 15.2.1: look at the water, then press Resume.",
  "Before the next run, find out what put the PC to sleep: the lid, the power button, a battery run down, or a sleep someone asked for (16.1).",
]));
c.push(H2("13.9  RESTART CONSOLE or RELOAD PAGE"));
c.push(P("The page is read fresh every time it is loaded, but the console's own program is read only when the console starts. When the two are different versions, as after an update while the console was running, controls on the page can do nothing without any sign of it. The top bar therefore says which one is behind. Hover the pill for the two versions."));
c.push(P("When the top bar shows RESTART CONSOLE or RELOAD PAGE:"));
c.push(STEPS([
  "Wait until the vessel is not under way.",
  "RESTART CONSOLE means the program on disk has changed since this console started. Stop the console and start it again (13.9.1).",
  "RELOAD PAGE means the console was restarted with a different version than this page was loaded from. Reload the page (13.9.2).",
]));
c.push(P("**While the program's drive cannot be read, the console keeps the last version it read.** If the drive that holds the console's program stops answering or is taken away, the pill does not change, and the console's window says `[build] the console's own program files cannot be read`, with the system's reason. Do not reload the page until the window says they are read again, because the page is read from the same drive."));

c.push(H3("13.9.1  Restarting the console when it says RESTART CONSOLE"));
c.push(P("To restart the console:"));
c.push(STEPS([
  "Wait until the vessel is not under way, and keep the transmitter to hand. While the console is down, nothing on shore commands her or watches the water.",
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
c.push(P("The plan comes back with the page, and so does a pattern on the Survey card that you had not added yet (9.8.3)."));
c.push(H2("13.10  A button stays gray or a step is refused"));
c.push(P("The four cases below give the reasons the console grays or refuses the step, in the words the screen uses, and what to do about each."));
c.push(H3("13.10.1  Go or Follow is grayed out"));
c.push(P("GO, on the Go-To tab, and FOLLOW, on the Transit tab, stay grayed out until each of these holds. Check them in turn:"));
c.push(STEPS([
  "Give it somewhere to go. GO needs a point: press DRAW and click the chart, or type both its latitude and its longitude in decimal degrees (8.1.2). FOLLOW needs at least one transit point: press DRAW, then click the chart (8.2.1). The hint under each button says what it is waiting for.",
  "Clear any E-STOP. While one is latched, the autonomy pill reads E-STOP, the E-STOP button reads CLEAR, and ARM is grayed out too. Press CLEAR, then arm (11.3.4).",
  "Arm her: press ARM and confirm, and the autonomy pill reads ARMED (2.2.1).",
  ["If ARM is refused with LINK LOST, the vessel's link is down: see 13.1.1."],
  "Take over, if this tab is not in charge. A tab whose top bar reads 👁 VIEW ONLY · TAKE OVER commands nothing, so its GO and FOLLOW stay grayed out. Press that pill (15.1.1).",
]));
c.push(P("The chart menu's GO-TO HERE row is grayed until she is armed, clear of E-STOP and this tab is in charge (8.1.1). A GO or FOLLOW that is pressed and then refused says why in the banner (see 13.2)."));
c.push(H3("13.10.2  Add to plan is grayed out or refused"));
c.push(P("ADD TO PLAN, on the Survey tab, stays grayed out until a pattern is drawn and nothing in its Punch Out refuses it. If you can't press it, find out why:"));
c.push(STEPS([
  "Check that a pattern is drawn. The button is grayed until its first two corners are placed (9.1), or an area is closed on BOUNDED (9.3.1).",
  "Read the amber note under the button, which begins ADD TO PLAN REFUSED, or hover the button, whose tip says Refused: and the cause. Then fix that cause:",
  ["Punch Out's runs were thrown away, because the water level, the routing floor, the vessel or her hull file changed under them (the note says which): press PUNCH OUT again (9.5.3).", "The Punch Out did not come back when the page was loaded again (the note says why): press PUNCH OUT again (9.8.3).", "Punch Out is still joining the runs, or is checking red hops against Upload's router: wait for it to finish.", "The last Punch Out stopped part-way: press PUNCH OUT again.", "Punch Out left no survey line: apply a fix the note lists (9.5.2).", "A reversal has no flyable turn, or a red hop between runs has no route Upload could fly: apply a fix the note lists, or let the clearing strike the runs for you (9.5.1, 13.6)."],
  "Press ADD TO PLAN once the note has gone. If you press it while Punch Out is rebuilding the runs, it grays until that is done.",
]));
c.push(P("While you edit a committed survey, the button reads UPDATE S2, with that survey's number, and the same rules apply with one more. For a survey that was punched, it stays gray until Punch Out has punched the edit, and the note begins UPDATE S2 REFUSED. Press PUNCH OUT. If that punch got no chart, the note says what it found and the ways on (9.9.4). If the drawing on a Plan B card has changed, the card stops being a Plan B, that press adds nothing, and a note says so. To plan the deferred lines, press RESET, then PLAN B on their survey's row (9.9.11)."));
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
c.push(P("If PLAN B loads nothing, its note says why: the survey has no recorded drawing, its deferred lines are not in its drawing as it stands, or there were more of them than its record holds (split that survey to plan them)."));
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
c.push(P("If the banner says THE SURVEY AREA LIST WAS NOT SAVED, the console did not keep the list, and it stands on the page only until a reload. Import the file again to keep it."));
c.push(P("IMPORT takes survey areas only. The console has no import of waypoints from a file. Lay them on the chart instead, as a transit line (8.2.1), a passage's points, which can also be typed (8.7.1), or waypoints on the Waypoints tab (9.6.1)."));

// 14 --------------------------------------------------------------------------
c.push(H1("14  Session recording and playback"));
c.push(P("Every session is recorded automatically unless you disable it (`--no-log`). The record is one event per line, append-only and written line by line, so a crash or a hard kill still leaves a complete record up to that moment. It works identically in simulation and against a real vessel."));
c.push(P("The record describes the whole mission:"));
c.push(B("**What the session is:** the console's version and its clock zone, the vessel profile and the base in force (again whenever you switch either), the plan on disk when the console started, and the recording this one follows on from."));
c.push(B("Every command and setting the console received, with its outcome, the window that sent it, when it arrived, and who gave it."));
c.push(B("What the vessel was given: every plan and route the console handed her, including the ones it built itself (a Return-to-Home, a hold, an escape, a re-approach)."));
c.push(B("Each run with a start and an end: how it ended, how long it took, how far she went and the energy she used."));
c.push(B("The vessel's state: a full snapshot on every change and at least every 10 seconds, and each second her position, heading, speed commanded and made good, the set, pitch and roll, and her battery or fuel."));
c.push(B("The environment, whenever a value changes: wind, sea, water level, current and water density, each nearby buoy's own report, and where the stations are."));
c.push(B("Targets: every sensor's contacts round the vessel every 10 seconds, recorded by the console itself whether or not a chart window is open. They are the AIS traffic in the display range (a passage's wider range while a chart window is sailing one) and the ROCs."));
c.push(B("What the guard decided against, from the supervising chart window: the keep-out model, the structures read off the chart, the AIS keep-outs it was given and its level, each when it changes."));
c.push(B("Around a safety event (an E-STOP, a failsafe, a stand-down, an avoidance, the guard overridden or re-sizing the clear water round her hold), every update, four a second, from a minute before to half a minute after the last of them (two minutes at most)."));
c.push(B("**The console's PC:** each sleep or stall, from when to when and what she was doing; its power at the start and at each change; and what the console asked Windows to keep awake, and any refusal (13.8.3)."));
c.push(P("**Who gave each order** is recorded with it, and in a few words why. The order comes from you, or from the console itself: its speed governor, the guard, a passage's next section, the return home at the end of a plan or on low fuel, the way round a contact, the upkeep of a hold, the launch grant, a held run handed back, or a speed sent again. An order that named no one is recorded as from an unknown source."));
c.push(P("**The comms password and the AIS key are left out of the record.** A ROC's GPS address is not left out. The console's own snapshots carry it, and so does the command that attached the feed."));
c.push(P("The console's command line is recorded with the value after a password, key or token flag, and a user:password in an address, taken out. Even so, keep credentials off the command line, because the console can only take out what it recognizes. Where the console keeps its files is recorded from your home folder, never by your account name."));
c.push(P("**When the simulated vessel sits at home**, idle, for ten minutes, the recording goes quiet. It says so, and writes no state, environment or targets until you plan, save or command a mission. Commands are still recorded while it is quiet."));
c.push(P("**The console never waits on its recording.** It hands each record to a writer of its own, which writes it to the file. Another program that copies the file while the console runs (a backup or a sync tool) can hold the file for seconds. The console's loop and the vessel's telemetry go on meanwhile, and the records wait in memory until the file takes them. About 4 MB of records can wait, some twenty-five minutes of a passage. If the file is held longer than that, records are lost: the console says NOT RECORDING while it lasts, and the recording says how many were lost and when (a RECORDING GAP row in playback)."));
c.push(P("**The recording is kept in parts, one for each hour of the session.** The first part is the file named for the session, asv_YYYYMMDD-HHMMSS.jsonl. An hour after the session started the next part begins, asv_YYYYMMDD-HHMMSS.part002.jsonl, then part003 and on. A part that is no longer being written is closed, so it can be copied while the console runs, and copying it does not touch the part being written. Playback lists the session once and plays its parts in order as one recording."));
c.push(P("**If the recording cannot be written** (the drive full or gone, the folder gone, the computer asleep with the file open on a removable drive), the recording is not over. The console opens the file again by itself: at once, then after 1, 2, 5 and 10 seconds, then every 30 seconds for as long as it takes. Meanwhile it holds everything that happens and writes it when the file is back, each record with the time it was made, so a gap of seconds or minutes loses nothing."));
c.push(P("**What the drive did not keep is written again.** The computer reports a record as written before it is on the drive, so a drive that drops out can lose the last records the console gave it, and the first sign of it is the next record being refused. The console therefore keeps the records of the last minutes in memory after it has written them, about 2 MB of them, many minutes of a passage. When the file opens again the console reads its end, finds the last record the file really holds, and writes again every record after it, in the order they were made and ahead of the records it held. A part closed at its hour is read in the same way while the console still has its last records, and what that part lacks is written into the part now open. A record the console no longer has cannot be written again. It is counted as lost, with when it was made, in the recording and in the note that says recording has started again."));
c.push(P("A file whose end cannot be read is not added to. The console stays NOT RECORDING and tries again, as it does for a file that cannot be opened. A recording that ends with no refused write is not read back."));
c.push(P("While it lasts the console says NOT RECORDING in three places: a red pill on the top status bar (hover it for why, since when, and how many records are held and lost), a red bar on the ALERTS card (the controls window shows it too), and one line on the console's own window. When the file is back, both come down, and a note says how long the gap was, how many records were written late, how many were written again because the file had not kept them, and how many were lost. A page that was asleep through more than one gap says how many closed and what they lost together."));
c.push(P("**What it holds is bounded:** about 8 MB of records, an hour and a half of a passage. Past that, the vessel's track and readings are no longer kept and the pill reads RECORDS LOST. Commands, the page's own records and each run's start and end are still held, for 2 MB more, and the bar on the ALERTS card says so. The bar also says when those have been lost. It says as well when records written before the gap are missing from the file and the console no longer has them to write again. If the pill stays up, find the cause. Check that the drive is connected and that the logs folder can be written. Recording starts again by itself within half a minute of the file being writable, with no restart."));
c.push(P("Keep the console's folder, or the folder given with `--state-dir`, on a fixed drive. A memory card or a USB drive can drop out when the computer sleeps or the card is touched, and that is the usual cause of a gap."));
c.push(P("**If the session log cannot be opened when the console starts**, it is the same gap. The console starts all the same, says NOT RECORDING YET on its own window and NOT RECORDING on the page, and keeps trying. When the file opens, the recording begins with the start of the session, and nothing the console held is left out."));
c.push(P("**If the console is closed while it is not recording**, it tries the file once more. If that fails it says on its own window how many records were never written, and how many written before the gap are not in the file either."));
c.push(P("**When a recording was cut short** (the console stopped hard, the computer's power lost, its drive gone for good), the next start of the console on the same port says so. It puts one line on its own window, and an amber LAST RECORDING CUT SHORT pill on the top status bar, naming the file, the time of its last record and the run that was under way. Click the pill to dismiss it. The browser remembers the dismissal for that recording, in every tab. What that console did after its last record is not recorded anywhere."));
c.push(P("Stopping the console with Ctrl+C, or by closing its window, ends the recording properly and raises no such notice. The recording's last record says how the session ended. A console ended from the Task Manager, or by the computer losing power, is cut short. The line on the console's own window appears at each start until a recorded session on that port has ended properly. The pill, once clicked, stays down for that recording. A console started while its logs folder cannot be reached says it when the folder is back."));
c.push(P("A console started with `--no-log` shows a dim REC OFF pill, so an unrecorded session is not taken for a recorded one."));
c.push(H2("14.1  Reviewing a session"));
c.push(FIG("playback.jpg", "The playback page: the session and vessel cards and the event timeline on the left, the recorded track on the chart, the environment strip and the transport controls along the bottom."));
c.push(P("To review a recorded session:"));
c.push(STEPS([
  "Open the playback view from the top bar (▶ Playback).",
  "Pick the recording from the list. Each is named by its time, the vessel, where it ran, SIM or REAL, the console's port and its size.",
  "Play it with the timeline's play, pause, speed control and scrubber. The timeline lists every command and state transition, with rejected ones in red.",
  "Read the cards. Each reads the record at the cursor. Click a run on the RUNS card to go to its start.",
  "Turn layers on and off with the buttons beside the chart: TGT, KO and ENV.",
  "To show someone a moment, pause there and copy the address. It opens that recording at that second.",
]));
c.push(P("Where a recording ran is given as the bases its runs started at, in order, not the base the console started at. A long survey somewhere else is therefore listed under the place it was flown."));
c.push(P("Playback replays it on the same chart. The vessel drives her recorded track among the targets every sensor reported, and the plan and the routes she was given appear when they were. An amended route keeps the waypoints already flown. After a stop, none is drawn until a Start flies it again. Playback is read-only, and nothing in it can command a vessel."));
c.push(P("The cards read the record at the cursor:"));
c.push(B("SESSION: the vessel and her hull, the base, the mode, the console's version, its clock, and the recording this one continues (the last one this console's port wrote) and whether that one ended cleanly. Its PC row is the console's PC at that moment: held awake or not, on mains or on battery, and how many times it had slept or the console had stalled so far (a dash for a recording made before the console watched its PC)."));
c.push(B("VESSEL and MISSION: what the live cards showed at that moment, with energy by what she burns (fuel or battery), speed commanded against speed made good, pitch and roll, the hold, and the guard's level."));
c.push(B("ENVIRONMENT: wind, sea, set, current, water level, density and each buoy's own report, each with its age at that moment. In the simulator it also shows what actually pushed her: the wind as applied, and the leeway and the stream apart. A rose at the vessel and a strip along the bottom of the chart show the same over time. A reading that stopped (the environment switched off, a current no longer worked out) is a gap in the strip."));
c.push(B("RUNS: every run in the recording, with how long, how far, the energy used and how it ended, and how long the guard was OFF, blind or not reported, where that was a second or more. Not reported is time when no chart window in charge said what the guard read, or the console itself was not running. Two readings are not faults: blind is how the guard reads while she lies stopped, so a run that ends in a long hold shows it, and a run with no chart window open is all not reported. Click one to go to its start."));
c.push(B("TARGETS: every contact held at that moment, nearest first, with her range and closest approach. On the chart each is drawn as the live chart draws her, with a ten-minute trail. What the chart cannot show at that moment (no traffic record, an avoidance whose contact is not among those held, the AIS model blind or stale) is said under the list."));
c.push(P("The buttons beside the chart turn layers on and off. TGT shows the targets. KO shows what the guard saw: its keep-out model's extent, the structures it read off the chart, the AIS keep-outs it used and the contact it was avoiding. ENV shows the rose, the stations and the strip. Where the recorded traffic came from a feed that asks for a credit, the credit lines stand under the Targets list."));
c.push(P("**Times are the console's clock and UTC**, labeled, and never your own computer's zone."));
c.push(P("Use it for post-mission review, for showing a client what was covered, and for finding the cause of an unexpected event."));
c.push(P("**A gap in the recording** has a row of its own on the timeline, RECORDING GAP, standing where the gap began. It says how long the gap lasted, how many records were written late, how many were lost and of which kinds, and why. Where records were lost, the row also says from when to when, counted from the start of the gap, and the track is drawn straight across that span. The records the console held through it follow that row, each at the time it was made."));
c.push(P("The row also says how many records were written again because the file had not kept them. Where records written before the gap are missing from the file and could not be written again, the row stands where the first of them was made, and its length is counted from there, because that is where the recording has nothing. **A recording made by an older console** counted no such records and said none were lost. Where playback finds that such a file stops before the last record that console had written, the row stands at the last record the file holds and says how much of the recording is not in the file."));
c.push(P("**A passage's progress** has a row every five minutes and at each new section while she sails one. The row is the line its card showed: the section she was on, what was left of the route aboard, and the fuel."));
c.push(P("**A passage's forecast** has a row each time it is read, PASSAGE WX. The row is the line the Passage tab showed, or what was above your limits when you were asked. Once SAIL PASSAGE has sent her first section, one more row gives the forecast she sailed on."));
c.push(P("**A bad minute of load** has a row too: LOAD when the console's own 4 Hz loop ran late or past its one-second clamp, and PAGE LOAD when the chart window had a task of over a second. Every other minute of load is recorded with no row."));
c.push(P("**A sleep of the console's PC** has a row of its own too, standing where the sleep began. The row reads THE PC WAS ASLEEP (or THE PC WAS PROBABLY ASLEEP, judged by the PC's wall clock, or THE CONSOLE STALLED) and gives how long, that the console did not run, and whether she was armed and running. A change of the PC's power has a row (ON BATTERY, ON MAINS, BATTERY LOW, BATTERY CRITICAL, BATTERY SAVER ON or OFF, POWER SOURCE UNKNOWN), and so does a keep-awake request Windows refused (KEEP-AWAKE REFUSED). A page stall or a tab asleep that the PC's sleep covers is tagged PC asleep or console stalled, because it was the PC's doing and not the page's."));
c.push(NOTE("WHAT PLAYBACK CANNOT SHOW", "Playback shows only what was recorded. What was lost in a gap in the recording is not there, and its RECORDING GAP row says how much. A real-vessel session has no wind, sea, density or buoy reports, because the console has none on a real link (7.4). The guard's model is recorded only while a chart window supervised, and the charted keep-out zones themselves are not in the record. A recording made by an older console shows less: little on the Session card, nothing in Runs, and AIS only while a page was polling."));
c.push(H2("14.2  What happens to old recordings"));
c.push(P("A recording older than thirty days is compressed where it lies, each of its parts by its own age. That is the only housekeeping the console does: nothing is ever deleted, and the chart cache is not capped. Compression shrinks this kind of file about thirty-five times. A folder of old recordings measured at 309.6 MB came to 8.9 MB."));
c.push(P("**It is still the same record.** It keeps its own name and its own date, the playback list shows it at the size of the record, and opening it in playback is exactly as it was. Outside the console, any gzip tool opens it (7-Zip, gzip -d, or Python's gzip module), so a recording you want to read yourself, or send to somebody, stays yours to read and send."));
c.push(NOTE("THE ORIGINAL IS DELETED LAST", "The console writes the compressed copy, reads it back and compares it against the recording byte for byte, and only then removes the original. If any step fails, the recording is left exactly as it was and the console says so. The session being recorded now is never touched. Start the console with --no-log-compress to leave old recordings alone. The low-disk warnings then say that is what it does."));
c.push(H2("14.3  Finding, sending and opening a recording"));
c.push(P("Each recording is one file of plain text, one record a line (.jsonl). The playback page opens only the recordings in the logs folder of the console that serves it."));
c.push(H3("14.3.1  Finding a recording on disk"));
c.push(P("The recordings are kept in the logs folder of the console's state folder. To find one:"));
c.push(STEPS([
  "Look in the console's own window: at start it says “Recording session to” and names the file, with its folder.",
  "Otherwise open the console's own folder, the one holding asv_console.py, and in it the logs folder. If the console was started with `--state-dir` (3.2), look in the folder given with it instead.",
  "Pick the file by its name: asv_ then the date and time the console started, as asv_YYYYMMDD-HHMMSS.jsonl. Each start of the console begins a new one, and the playback list shows the same date and time (14.1).",
  ["A session longer than an hour has its parts beside that file: the same name with .part002, .part003 and on before .jsonl (14). Together they are the one recording, and playback lists it once."],
  ["A name ending .jsonl.gz is a recording older than thirty days, compressed where it lies (14.2)."],
]));
c.push(P("The folder holds three other kinds of file, and only the asv_ files are recordings:"));
c.push(B("console.log is what the console's own window says, each line with its date and time and the console's port. The lines of each start sit under a line naming it, and are kept across starts. Read it when the window has closed, or to find what the console said at a moment. At a start, a console.log over 5 MB becomes console.log.1, replacing the one before."));
c.push(B("ais_service.log is the traffic service's own log: each start, with the reason it was started, then what the service said, each line with its time."));
c.push(B("A gps_sim_ file is a simulated ROC GPS's own log, one for each ROC that has one."));
c.push(NOTE("CONSOLE.LOG NAMES THIS PC'S FOLDERS", "console.log is not a recording and is never shown in playback. It holds the full paths of the console's folders and files, which can name the account the PC is used under. Do not send it with a recording unless you mean to send those too, and read it through first."));
c.push(H3("14.3.2  Sending a recording to someone"));
c.push(P("To send a recording:"));
c.push(STEPS([
  "Find it (14.3.1). The one being written holds the session up to that moment. For the whole session, stop the console first (Ctrl-C in its window) so its last records are written. While the console runs, every part of the session but the newest can be copied as it is.",
  "Copy the file, and every part of the session with it, and keep their names, because the playback page lists only files named asv_ … .jsonl, or .jsonl.gz.",
  "To send it smaller, compress it with gzip. The receiver's console opens a .jsonl.gz as it is, but does not read a .zip, which has to be unpacked first.",
  "Check what it carries before it goes: her positions, every command and, if a ROC had one, its GPS feed's address. The comms password and the AIS key are left out (chapter 14). Send the asv_ file alone, because console.log names this PC's folders (14.3.1).",
  "Send it as any file. To point to a moment, add the playback address of that moment (14.1). It opens there once the file is in the receiver's logs folder.",
]));
c.push(H3("14.3.3  Opening a recording you were sent"));
c.push(P("Playback reads only the console's own logs folder, so a recording is copied there first. To open one:"));
c.push(STEPS([
  "Copy the file and its parts, under their own names, into the logs folder of your console's state folder (14.3.1). A .jsonl.gz goes in as it is.",
  "Start your console if it is not running (3.1), and open ▶ Playback from the top bar. If playback is already open, reload it.",
  "Pick the recording from the list by its date and time.",
  "To open a moment you were sent, paste its address into the browser. It reads `/playback?file=` with the file's name, then `&t=` with the second. If your console serves on another port, change the port in the address to yours.",
]));

// 15 --------------------------------------------------------------------------
c.push(H1("15  Working across your screens"));
c.push(P("By default the console opens a chart window and a controls window, each a window of its own. Put the chart on one screen and the controls on the other, and the chart is left clean. The two stay in step automatically, and you still draw in the chart window."));
c.push(FIG("controls-window.jpg", "The controls window on a second screen: the card buttons, the NOTICES pill beside them and the Survey and Path planning cards, with the chart window left free for the chart. The Alerts card has been sent to the chart here.", { maxIn: 6.2 }));
c.push(P("In the controls window each panel becomes a draggable, resizable card and the layout is remembered between sessions. A value typed in a field there is committed when you press Enter or leave the field, as on the chart, never part-way through the typing. The chart's own buttons (+, −, BOAT, CHRT, NOGO) stay on the chart window's command bar."));
c.push(P("A tip you are reading holds still. The cards are brought up to date in place, so the control under the pointer is not rebuilt while you read its tip, and a readout whose tip carries a live value updates the words in the tip without replacing the tip. The Path planning card is always there, and the Survey card is there until `SURV` hides it. The first time a card appears it may sit under another: drag it where you want it, and it stays there."));
c.push(NOTE("KEEP THE CHART WINDOW ON SCREEN", "The clearance guard, the speed governor and the Return-to-Home chained to the end of a plan run in the chart window. Keep the chart in a window of its own, never in a tab behind another. Side by side, or one window per screen, is best."));
c.push(P("A browser slows a window it cannot show and puts a tab behind another to sleep. When the chart window is covered or minimized it is slowed, and while it is still answering the console, the controls window shows a small amber note in its corner."));
c.push(P("If the chart stops handling the console's telemetry because it is closed, asleep or stuck, the controls window says so in red across its top. Bring the chart window back on screen or open it again. The red clears once a chart is reporting to the console again. To keep Edge from putting the chart to sleep at all, add `localhost` once under Settings > System and performance > Never put these sites to sleep (15.2.5)."));
c.push(H2("15.1  ONE TAB IS IN CHARGE"));
c.push(P("The console's safety ladder runs in the page. It is made up of the clearance guard that slows, deviates or holds the vessel, the speed governor, and the Return-to-Home chained to the end of a plan. A second browser tab is a second set of those, commanding the same boat from its own reading of the world. A tab the browser has put to sleep is a set that has stopped, with nothing on screen to say so."));
c.push(P("So the console gives supervision to one tab: the first to open it, or whichever one takes it. Every other tab shows everything and commands nothing. Its top bar says so with 👁 VIEW ONLY · TAKE OVER, and each dead control says the same when you hover over it. To supervise from that tab instead, take over (15.1.1)."));
c.push(NOTE("STOP, PAUSE AND E-STOP WORK FROM EVERY TAB", "They never depend on which tab is in charge. The page does not withhold them, and the console does not refuse them. Anything that reduces risk must work from whatever window you happen to be looking at."));
c.push(P("**The controls window is not a second tab.** It runs none of the checks above. Every button in it is carried out by a chart window in the same browser (the one in charge), so the controls window never takes supervision itself. If a chart window in another browser, or on another computer, has supervision, your own chart window says VIEW ONLY and the controls window's buttons do nothing until you press TAKE OVER there."));
c.push(P("**Uses for a view-only tab.** It draws the same chart, the same clearance ladder and the same cards, so it suits a second screen showing the survey. You can also draw and save a plan from it. Only commanding the boat is reserved."));
c.push(P("**A window that is only out of sight keeps supervising.** When it is behind another window, minimized, or on a screen you are not looking at, the browser slows the page's clocks but keeps delivering the vessel's telemetry, and the checks run on the telemetry. The console knows the tab is still working because the tab reports as it handles that telemetry."));
c.push(P("The AIS contacts the guard avoids are fetched the same way, so a chart window behind the controls window keeps them current rather than leaving the guard AIS KEEP-OUTS BLIND. The controls window fetches no AIS of its own. Its AIS card is the chart window's."));
c.push(P("**If a supervising tab stops** (put to sleep by the browser, frozen, or crashed), the console says so on its own window after ten seconds and writes it to the session record. Another tab that is itself running steadily takes supervision on its next report. A tab that has only just woken up cannot take it on that first report: it may be about to go back to sleep."));
c.push(P("None of this stops the boat while another tab is still reporting. A browser hiccup that halted a survey mid-line would be a hazard of its own, and nothing the vessel does depends on the page. When a tab that was put to sleep comes back, it tells you how long it was gone, because that is the gap you cannot see afterwards."));
c.push(P("While the supervising tab is planning a route it keeps supervision, and the other tabs' pill reads VIEW ONLY · the other tab is planning."));
c.push(H3("15.1.1  Taking over supervision"));
c.push(P("To supervise from a view-only tab:"));
c.push(STEPS([
  "Click the 👁 VIEW ONLY · TAKE OVER pill on that tab's top bar.",
  "The console hands supervision over at once, and the tab that had it stands down. The vessel is not touched by the handover.",
  "If Add to plan says the Punch Out on the card was thrown away, press Punch Out again.",
]));
c.push(P("Taking over also reads the console's vessel and the plan again, as the other tab left them. If its Min depth moves the depth this tab was routing at (the deeper of Min depth and the hull's own), the clearance guard's chart is rebuilt there straight away. A Punch Out still on the card was cut on the old chart: it is thrown away, and Add to plan says so until you press Punch Out again. The Survey card is read after the plan, with the pattern and the Punch Out the other tab left on it (9.8.3)."));
c.push(H2("15.2  The stand-down: when no tab is supervising"));
c.push(P("No tab at all is a different case, and the console acts on it."));
c.push(P("This has happened. On an overnight Honolulu Harbor run, the machine ran out of memory an hour and fifty-six minutes in, and the browser's renderer stopped. The reloaded tab stopped the same way two and a half minutes later, and no page took supervision again."));
c.push(P("An armed boat then flew her survey for seven hours and twenty-one minutes with no clearance guard, no speed governor and no response to AIS traffic running anywhere. She covered 8.1 nautical miles of the harbor at just over a knot, and passed repeatedly through water the guard had refused half an hour earlier."));
c.push(P("What the console does when the boat is armed and running and no tab is reporting at all:"));
c.push(TBL(["After", "What the console does"], [
  ["10 s", "Says the lapse on its own window, writes it to the session record, and says whether another tab is still reporting or none is."],
  ["every 60 s", "Says it again, with the elapsed time, for as long as it lasts. A single line could not tell a browser hiccup from a seven-hour blackout."],
  ["45 s", "Pauses her. The way comes off, the plan and her place in it are held, and nothing is commanded to move. The chart raises a standing SUPERVISION LOST alert naming the time, and the cause when it was the console's PC asleep or the console stalled (13.8.3). The session record carries `supervisor_stand_down`."],
  ["120 s", "Opens one new chart window only. Its first reports take over supervision, so the guard runs again with no operator present."],
], [1100, 8260]));
c.push(H3("15.2.1  Recovering from a stand-down"));
c.push(P("She does not resume by herself, and a page coming back does not resume her either. To recover:"));
c.push(STEPS([
  "Look at the water.",
  "Press Resume (the Pause button, while she is paused). It releases the stand-down, and she carries on with the run.",
]));
c.push(P("A stand-down holds the run it paused and nothing else. A Stop, an E-STOP, a disarm, a Reset, a lost link or a new order ends that run, and the stand-down ends with it. A new order is a Go-To, an RTH, a Hold or a Transit. The SUPERVISION LOST alert then comes down, and a note says that the stand-down ended with the run it held. A pause pressed after that is an ordinary pause."));
c.push(P("The console takes a new order while she is stood down, and it does not ask who sent it. The low-fuel return (4.3.2) is such an order. A supervising page sends it when her fuel comes down to the RTH point, whether or not she is stood down. The low-fuel banner and the return's own banner then say that she was stood down and when."));
c.push(P("A hold is not offered. Station-keeping means commanding her back onto a point, and with no page there is no certified clear water around it. A hold would drive her along a direct bearing through whatever lies between, with no clearance ladder watching. Of the possible responses, only a pause commands less motion. The others command different motion. She will drift on the set while she is paused, which is the cost of that choice."));
c.push(P("The timer and the action are set per vessel, by `supervisor_lost_s` and `supervisor_lost_action` in the hull file. Setting the action to `none` gives an alarm only, and nothing is stopped."));
c.push(P("On a real vessel link the console can only say so. The link refuses a pause, as it refuses every command until the wire protocol is implemented. The console then repeats the message every sixty seconds and does not report her as stopped."));
c.push(H3("15.2.2  Route planning in the background"));
c.push(P("**The route is planned in the background.** Searching for a Go-To's route over a wide chart takes many seconds. The search runs in a background worker, so the chart, the guard and the controls carry on while it plans, and the banner says what it is doing."));
c.push(NOTE("A STOP WHILE IT PLANS CANCELS THE COMMAND", "If you press STOP, PAUSE, HOLD or E-STOP while a Go-To, RTH, transit, Upload, Continue or Resume from here is still being planned, the command is withdrawn when the planning ends: the banner says so, and nothing is sent. Command it again when you are ready."));
c.push(P("**A tab that is planning a route keeps supervision.** If the background worker is ever unavailable, the page plans on its own, and a page that is busy planning cannot report in. So the supervising tab tells the console just before such a search, and the console waits for it, for up to a minute, instead of handing supervision to another chart tab and then refusing the command the plan was for."));
c.push(P("While it plans, a view-only tab's pill reads 👁 VIEW ONLY · the other tab is planning, and the console's own window says the tab is planning, not that it stopped. TAKE OVER still moves supervision at once."));
c.push(H3("15.2.3  A second chart tab"));
c.push(NOTE("KEEP ONE CHART TAB OPEN", "When another chart tab is open on the same console, the supervising tab's top bar says so: ⚠ 2 CHART TABS. A second chart tab is useful on a second screen. Otherwise close it, because it is the tab that takes supervision if yours stops reporting, and a command from yours is then refused until you press TAKE OVER."));
c.push(H3("15.2.4  If the page freezes"));
c.push(P("**If the page itself freezes**, so that the window stops redrawing and clicks do nothing for a second or two, the console notices and records how long it was gone, which mode you were in, which survey corners were placed, and how much was on the chart. A freeze longer than five seconds is also reported on screen once the page is running again."));
c.push(P("**Nothing is commanded while the page is stopped**, and the vessel keeps its own safety systems throughout. If you see that banner, or the page feels as if it hung, say when it happened. The session record holds the detail, and memory does not."));
c.push(P("A redraw of the chart means projecting every charted feature in view, which in Portsmouth Harbor is around 5,700 features and 480,000 points. So the charted layer is drawn once and reused until something it depends on changes: the view, the chart data, the water level, your depth floor or the vessel. A drag asks for at most one redraw per screen frame. If you still see a freeze, the recording captures it, and it is worth reporting."));
c.push(H3("15.2.5  Keeping Edge from putting the console to sleep"));
c.push(NOTE("KEEP THE CONSOLE OUT OF EDGE'S SLEEPING TABS", "Edge and Chrome put background tabs to sleep to save memory, and a sleeping supervising tab is the case in 15.1: a set of checks that has stopped with nothing on screen to say so."));
c.push(P("In Edge:"));
c.push(STEPS([
  "Open Settings > System and performance (edge://settings/system/managePerformance).",
  "Under \"Never put these sites to sleep\", add the address the console's windows are at. That is `localhost`, as the console opens them, and the controls window's red banner names it. If you open a window at another address, such as `127.0.0.1` typed by hand or the address given with `--host` (3.2), add that too: Edge treats each address as a different site.",
]));
c.push(P("Adding it once covers every console window on any port. Edge has no switch for a single tab, and the console cannot set this for you. It does not count a sleeping tab as supervising."));
c.push(H4("Keeping Chrome from putting the console to sleep"));
c.push(P("Chrome puts background tabs to sleep too. This manual does not give Chrome's setting, because nothing in the console names it. The console opens in Edge unless it is started with `--browser chrome` (3.2). To keep the console awake in Chrome:"));
c.push(STEPS([
  "Keep the chart in a window of its own, never a tab behind another, as the console opens it (chapter 15).",
  "Keep the chart window on screen. Covered or minimized, it is slowed, and while it still answers, the controls window shows a small amber note in its corner.",
  "If the controls window says in red THE CHART WINDOW HAS STOPPED ANSWERING, bring the chart window back on screen or open it again, and reload it if the red stays.",
]));
c.push(H2("15.3  The tide and weather windows"));
c.push(P("The tide pill (⏏ Tide, on the top bar) opens the NOAA Tides and Currents page for the water-level station nearest the vessel. That page is the official record, live, in a window beside the console rather than inside it. The console does not open it at start-up, because a browser blocks a window that was not opened by a click. You click once to open it. If the browser blocks the window anyway, the console says so and gives you the address."));
c.push(P("**You do not choose the station:** it is whichever one the vessel's own GPS position selects. When that changes (a new port, or a long transit into another gauge's range), the same tab re-points itself to the new station rather than leaving the old one open beside it. The pill appears once the vessel has a fix, because until it reports a position there is no nearest station. It hides while the window is open."));
c.push(P("The weather pill (⏏ Weather) does the same for the weather. It opens the NOAA NDBC page for the buoy nearest the vessel, whose wind and wave observations are what push the simulated vessel off track. The same rules apply: the buoy is chosen by the vessel's position, not configured, it costs one click, and the tab follows the boat. On a real link the console reads no weather buoy (7.4), so the Weather pill is not offered. It is not offered either while the wind and the sea are both a forecast, since there is then no buoy to show."));
c.push(P("The current pill opens the page for the water current the console is using. That current is a blend of NOAA's tidal-current predictions at the stations near the vessel and a gridded forecast model (an OFS) away from them."));
c.push(P("The page is whichever source carries more of the reading: the nearest-weighted station's NOAA predictions page, at the depth the console read, or the OFS model's own page. Hovering over the pill says which, and its share. Where a PacIOOS model carries it, PacIOOS's own dataset page opens. With no current data at the boat the pill still shows, but ghosted. It then opens the page of the model the port names, which the console cannot read right now, or nothing when the port names none."));
c.push(P("Closing a tide, weather or current window has no effect on the console, because they are external pages. The depth correction and the forcing continue, and the pill comes back so you can reopen the window. `--no-tide-window` and `--no-weather-window` withdraw the tide and weather pills."));
c.push(NOTE("EACH PAGE SHOWS ONE STATION; THE READING MAY USE THREE", "Each window shows the primary station, the nearest one that is reporting. The reading behind it may be a blend of up to three, and the page then shows only one of the three."));
c.push(P("Both the depth correction and the wind and sea forcing are inverse-distance blends of up to three stations within range, weighted by the square of distance, so a station four times farther away counts a sixteenth as much. Where the primary is close and the others far, the blend is in effect that one station. Where their distances are comparable, it is a true mix."));
c.push(P("The console prints the full blend, with each station's share, in its own terminal whenever the station changes. The chart-source card lists the water contributors in its Correction tooltip and marks a blended reading `idw`."));
c.push(NOTE("THE NEAREST BUOY MAY NOT BE THE ONE YOU EXPECT", "At the Lewes base the nearest weather buoy is LWSD1 at Lewes itself, 3.7 km away, which takes 95.5% of the weight. It is not Brandywine Shoal (BRND1), 22.3 km off, which contributes 2.6%. Check which station the console opened before reading a value off a page you chose by name."));
c.push(H3("15.3.1  Resizing and moving the cards"));
c.push(P("Every card on the chart window can be resized by dragging its bottom-right corner, and each remembers the size you gave it. Widen the vessel-status card to read the keep-out breakdown, or pull the traffic table taller when the sea is busy."));
c.push(P("They can also be moved, by dragging the header strip along the top of the card: the vessel-status card, the survey settings, the survey-lines table, the AIS traffic table, the chart-source card and the ROC list. Each remembers where you put it, so a layout you arrange once comes back next session. A card's close `×` is not a drag grip: clicking it closes the card rather than starting a move."));
c.push(P("**In the controls window the card you last touched is in front.** A card that comes up there, or that you press or drag, is drawn over the others and stays so until you touch another. A button of the column pressed for a card that is up but lying under another brings that card to the front, and a second press closes it. `NTM`, `NAV`, `ENG`, `TILES`, `SRC`, `LINES` and `ROC` all do this."));
c.push(P("**A card cannot grow past the screen**, in either direction. A card sized by its own contents, such as the traffic table with a busy sea or the lines table with a long plan, stops at a height that still fits the display and scrolls inside itself from there. Its header stays at the top, so you always know what you are reading."));
c.push(P("The size you drag is capped the same way. This is a display limit only: the size you asked for is remembered, so the same profile on a larger screen gives you the larger card back."));
c.push(P("**The command bar keeps its place.** A card dragged down onto the command bar at the foot of the chart stops just above it, and the survey-lines table, the AIS traffic table, the chart-source card and the Ask the manuals card end above it however many rows the bar takes on a narrow window. On a short window the NOGO key steps out from under the Path planning card and the Survey card, to the right of whichever lies over it, and goes back when that card is folded, hidden, moved away or short enough to clear it. A key you have moved yourself stays where you put it. The chart's credit sits beside the bar on two short lines."));
c.push(P("Lists that update on their own, the AIS traffic table above all, are updated in place rather than redrawn. If you scroll down the list to read a distant contact, the next update does not throw you back to the top, and text you are part way through selecting, such as an MMSI you mean to copy, survives it. Only the values that changed are rewritten."));
c.push(P("The vessel-status card stays on the chart window and is not duplicated into the controls window, so there is one place to look. The Navigation and Engineering cards stay there with it until you send one to the controls window with `TO CONTROLS` in its header (4.8, 4.9), and the top status bar keeps her position, her range from HOME and the time. So the chart window alone tells you everything about the vessel."));
c.push(H3("15.3.2  Moving the cards between the windows"));
c.push(P("If the controls window is closed, everything returns to the chart window at once, and a pill appears to reopen it, so the console is never left without its controls. Only closing it does that. A controls window that is covered, minimized or put to sleep by the browser keeps the cards. A controls window opened after the last one closed takes the cards again."));
c.push(P("To move the cards yourself while both windows are open:"));
c.push(STEPS([
  "Click ⇄ Cards here on the chart's top bar, or ⇄ Cards to chart at the top right of the controls window. The cards move to the chart, and the controls window shows only a note and a ⇄ Bring the controls here button.",
  "To send them back, click ⇄ Cards to Controls on the chart's top bar (it reads that while they are on the chart), or ⇄ Bring the controls here in the controls window.",
]));
c.push(P("**If more than one chart window is open** (the console opens new windows each time it starts, and windows left open from before reconnect), the controls window belongs to the supervising one. The others show VIEW ONLY and keep their own toolbar, and TAKE OVER moves the controls window with you. A second controls window steps aside by itself. It either closes or says ANOTHER CONTROLS WINDOW IS ALREADY OPEN, and then you close it."));
c.push(P("`--single-window` skips the second window entirely."));
c.push(H2("15.4  Asking the manuals"));
c.push(P("**The Ask card** answers a question about the console from these manuals and from nothing else. It is a card of its own in the controls window."));
c.push(FIG("ask-card.png", "The Ask the manuals card answering a \"How do I\" question with a procedure, quoted word for word from this manual.", { maxIn: 6.0 }));
c.push(P("To ask the manuals a question:"));
c.push(STEPS([
  "Open the card: ASK at the lower left of the controls window opens and closes it, and ASK on the chart's command bar does the same from the chart.",
  "Type the question and press Enter, or ASK. Shift+Enter starts a new line.",
  "Read the sections it quotes, each under its document and heading. OPEN beside one opens that document as a PDF in a new tab.",
  "Where a model is set up, read the summary when it appears, and read the sections under it before you act.",
]));
c.push(P("The card answers by quoting the sections that match the question best, with the next best folded beneath. Without a model it writes no words of its own: nothing is generated, and nothing comes from anywhere but the four documents in the console's docs folder. Where a model has been set up for the card (below), it can also summarize what it found, from those sections and nothing else, and the summary is checked against them before you see it."));
c.push(TBL(["The answer says", "What it means"], [
  ["QUOTED", "The best-matching section, word for word, with the next best folded beneath it. Click a folded one to read it."],
  ["PROCEDURE · WORD FOR WORD", "A how-do-I question over a list of steps: the steps are quoted whole, in order, never cut in half."],
  ["NOT IN THE MANUALS", "No section clearly covers the question. The nearest sections are still listed, folded, in case one of them is what you meant. Nothing else is offered."],
  ["SUMMARY · CHECKED AGAINST THE MANUALS", "With a model only: a short answer the model wrote from the sections listed under it. Before it was shown, every sentence was found in one of them: its numbers, its names and most of its words. Each [n] is a link to its section."],
], [2600, 6760]));
c.push(NOTE("READ THE SECTION BEFORE YOU ACT ON IT", "The card finds sections by their words, not by their meaning. A question put in words the manuals do not use can miss the section that answers it, or find one that only sounds right. Read the section it quotes, and open the manual with OPEN when the section around it matters. The manual is the authority."));
c.push(P("**The question box is the card's own.** Nothing typed in it reaches the chart or the console. No key pressed there is a shortcut, and nothing asked is a command. It works the same from a VIEW ONLY tab, and questions are not written to the session record, which records what was commanded."));
c.push(P("The browser keeps the conversation, the last 20 questions, so it survives ⇄ Cards to chart and a reload of the page. CLEAR empties it. The card moves with the other cards: ⇄ Cards to chart takes it to the chart window, where it drags and resizes like them, and the conversation comes with it."));
c.push(P("**With a model, the sections come first.** A model is slow on a small PC, taking a minute or more for an answer, so the card lists the sections it found at once, folded, and says 'The model is writing a summary (N words, S s)' while it works. Its words appear only when it has finished and every sentence has been checked against those sections."));
c.push(P("When a check fails, or the model does not answer, the card quotes the sections instead and says why in a line above them, for example 'The model's summary failed a check against the manuals (a number in it is in no excerpt that sentence cites)'. If a note under a summary says the checks added citations, the model left a sentence without its [n], and the checks found that sentence in the section the [n] now points to."));
c.push(P("The model sees only the sections and your question. A follow-up such as 'and in manual mode?' is first made into a whole question, which the card shows as 'Asked as: ...'. The card's top line names the model, or says 'quoting only' when there is none or it is not answering. Whether there is a model is set on each PC (Technical manual 6.2)."));
c.push(NOTE("LIMITS OF A SUMMARY", "The checks prove each sentence is in a section. They cannot prove that the sentence answers your question, or that nothing important was left out. Read the sections under it before you act, as you would a quoted answer."));
c.push(P("**If the card says Ask the manuals is not available**, the console could not load docs/ask_manuals.py, and its terminal said why when it started: `Ask the manuals: NOT AVAILABLE - ...`. Everything else in the console works without it."));
c.push(H2("15.5  Asking from a second PC: the helper"));
c.push(P("**The helper** is the same question box on another PC, in a browser window of its own, with a local model beside it to write the summaries. It is for a console whose own PC is too small to run a model that is good enough. The second PC, on the same network, runs the model (Ollama) and the helper, and reads the manuals from a folder the console's PC shares, read-only. HELPER_SETUP.txt, in the package that tools/make_helper_package.py builds, gives the steps on each PC."));
c.push(P("To ask from the second PC:"));
c.push(STEPS([
  "Open the helper's page in its browser window on that PC.",
  "Press the button at the top for the folder of manuals you want, or ITS MANUALS beside an application under APPLICATIONS.",
  "Ask as on the Ask card (15.4): type the question and press Enter, then read the sections it quotes.",
  "Check the Model line: when the model is not answering, every answer is quoted.",
]));
c.push(TBL(["On the helper's page", "What it is"], [
  ["The buttons at the top", "One for each folder of manuals. Each has its own question box and its own conversation, and the box works as the Ask card does (15.4)."],
  ["Model", "The model that writes the summaries, or that it is not answering (every answer is then quoted)."],
  ["APPLICATIONS", "Each application the manuals are for: a green dot when something answers at its address, OPEN to open it in a new tab, ITS MANUALS to switch to its folder. The helper only looks, and sends an application nothing."],
  ["SETTINGS", "The folders, the applications and the model, each with a CHECK button. They can be changed only at the PC the helper runs on."],
], [2600, 6760]));
c.push(P("**The console reads as not answering** unless it is started to be seen from another PC. It listens only on its own PC by default, because anything that reaches it can command the boat. Start it with a read-only port (15.6) and give the helper that address. The helper finds the console there, and nothing on that port can command her."));
c.push(P("**If the manuals' PC is off**, the helper answers from the index it made of them last time, says so above the question box, and looks for the folder again every minute. A rebuilt manual is read again the next time the folder is reached."));
c.push(NOTE("READ THE SECTIONS BEFORE YOU ACT", "A summary is checked against the sections under it, not against what you meant to ask. Read the sections before you act on an answer."));

c.push(H2("15.6  The read-only port and the login"));
c.push(P("The console listens only on its own PC unless you start it otherwise, because anything that reaches it can command the boat. Two start-up options let other PCs in: a read-only port for anyone who should watch, and a login for anyone who may command."));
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
c.push(NOTE("THE LOGIN IS NOT ENCRYPTION", "The console speaks plain HTTP, so the password and the login cross the network unprotected. The login keeps out whoever comes across the address, not whoever can read the network's traffic. On a network that is not wholly yours, reach the console through a VPN or an encrypted tunnel."));

// 16 --------------------------------------------------------------------------
c.push(H1("16  Checklists and quick reference"));
c.push(H2("16.1  Pre-mission"));
c.push(P("The steps before a mission, in order:"));
c.push(STEPS([
  "Correct vessel profile selected, and it matches the vessel in the water.",
  "Chart cached for the operating area (13.4.1); Nogo row reports a built model, not amber.",
  "Survey confidence checked for the working area, with poor classes flagged.",
  "Water level checked on the WATER LVL row (7.2.1); manual override set (7.3.1) if the row ends `⚠ (datum)` and you know the local level, or the tide is below datum.",
  "HOME set at the launch point, or a Remote Operations Center confirmed and selected.",
  "Buffer, arrival and approach radii appropriate for the water.",
  "End of plan set deliberately.",
  "Plan punched out and reviewed: no untrackable turns, and coverage where you expect it.",
  "Energy sufficient for the run plus the return. The preflight at Start names the sorties the plan needs (11.2.2).",
  "Transmitter operator present, autonomy switch understood.",
  "No NOT RECORDING pill and no REC OFF pill on the top status bar: the session is being recorded (14).",
  "The console's PC on mains power, not its battery: keeping it awake does not stop Windows hibernating it at critical battery (13.8.3).",
  "What the lid and the power button do on the console's PC read and accepted. The console's window says it at the start (`Keep-awake: this PC is held awake while she is armed or a run is in progress`, then what closing the lid and pressing the power button still do), and the HISTORY list says it again each time she is armed. The console changes neither. They are yours to change, in 16.1.2.",
  "The console's window does not say `Keep-awake: OFF`. Started with `--no-keep-awake`, it keeps nothing awake (3.2).",
]));
c.push(P("**What keep-awake does not do.** It holds off only the PC's idle timer, the sleep that comes when nobody is using it. Closing the lid, pressing the power button, choosing Sleep from the Start menu and Windows hibernating the PC at critical battery all still stop it, and the console with it, armed or not."));
c.push(H3("16.1.1  Checking once that a sleep of the PC is caught"));
c.push(P("No test can put a PC to sleep, so check it yourself, in the simulator, once on each PC the console runs on and again after its power settings change:"));
c.push(STEPS([
  "Start the console in the simulator without `--no-keep-awake`. Its window says `Keep-awake: this PC is held awake while she is armed or a run is in progress`, and what the lid and the power button still do.",
  "Press ARM. The HISTORY list says what keeping the PC awake cannot stop on this PC.",
  "Upload a short survey and Start it.",
  "Note the time, and put the PC to sleep from the Start menu: Power, then Sleep. Leave it asleep for about a minute, then wake it. A sleep longer than 45 seconds, the vessel's supervision limit (15.2), shows everything below. A sleep of 30 seconds shows all of it but the stand-down.",
  "Within a few seconds, read the console's window: one line `[host] this PC was asleep 1 min 0 s (hh:mm:ss to hh:mm:ss): the console did not run`, with the times of your sleep. After a sleep longer than 45 seconds a `[supervisor] ⚠⚠ STOOD HER DOWN` line usually follows, saying THIS PC WAS ASLEEP for the same time.",
  "Read the page: one banner stands, naming the sleep. If she was stood down it is `⚠⚠ SUPERVISION LOST — this console took the way off at hh:mm:ss because this PC was asleep for ...`; otherwise `⚠ THIS PC WAS ASLEEP for ...`. After a stand-down the HISTORY list holds the wake's own words as well. It may also hold TELEMETRY STALE, THE PAGE STOPPED RESPONDING or THIS TAB WAS ASLEEP from the same moment, but none of those stands.",
  "If she was stood down, look at the water and press Resume (15.2.1). Then Stop her, and disarm.",
  "Stop the console with Ctrl-C, and open the session in playback (14.1). At the time you slept the PC there is one THE PC WAS ASLEEP row, its length within a second or so of the time asleep, saying she was armed and running. The Session card's PC row counts 1 sleep or stall after it.",
]));
c.push(P("**The check has failed** if no line or row says the sleep, if two rows say one sleep, or if anything says KEEP-AWAKE REFUSED or NOT KEPT AWAKE. Stop there, and report it with the session record. A RECORDING GAP row beside the sleep that lost nothing is not a failure. The drive the session log is on may have refused a write at the wake (14)."));
c.push(P("**To see the request from Windows' side**, run `powercfg /requests` in a command prompt opened as administrator. Armed, the console's Python is listed under SYSTEM, as python.exe or with its version in the name (python3.11.exe); with a run in progress, under DISPLAY as well; disarmed, nowhere."));
c.push(P("**On a laptop**, unplug its charger for ten seconds while she is armed. The amber ON BATTERY bar stands on the ALERTS card, and the console's window says the PC is on BATTERY. When you plug it back in, the bar goes and the window says it is on mains power again."));
c.push(H3("16.1.2  Changing what the lid and the power button do"));
c.push(P("What the lid and the power button do is a setting of the PC, not of the console. The console reads it, says it, and leaves it as you set it. To change it on Windows:"));
c.push(STEPS([
  "Open the Control Panel, then Power Options.",
  "Choose what closing the lid does (on a PC with no lid, Choose what the power buttons do).",
  "Set When I close the lid, and When I press the power button, to Do nothing (for On battery and for Plugged in), and save the changes.",
  "Arm again a minute later, or restart the console: the HISTORY list, or the console's window, reads the setting back.",
]));
c.push(P("On a PC with no lid the console may still name the lid, because Windows keeps a lid setting whether or not there is a lid, and the console reads what Windows holds. On such a PC it can be left as it is. A setting your organization manages may not be yours to change. In that case, keep the lid open and keep away from the power button while she is armed."));
c.push(H2("16.2  Running"));
c.push(P("The steps for running a mission, in order:"));
c.push(STEPS([
  "Arm, and confirm the transmitter's autonomy switch is forward.",
  "Upload. Read the banner: it says what was routed and what was degraded.",
  "Start. Confirm the RUN block shows the run progressing and End mode reads what you intended.",
  "Watch the water and scan the card.",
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
  ["Path planning card", "Transit, Passage and Go-To tabs; DRAW arms the chart for the tab, ESC stops; Route rules under every tab (chapter 8)"],
  ["`SURV`", "The Survey card: a Bounded survey, a Pattern or a Search, with a DRAW of its own (chapters 9 and 10)"],
  ["`CHRT` / `NOGO`", "Show or hide chart features, or keep-out zones (on the command bar, left of ARM; the survey area's Show is on the Survey tab)"],
  ["`AIS`", "Traffic overlay and table"],
  ["`ROC`", "Operations centers and HOME"],
  ["`LINES`", "Per-line planned versus actual table"],
  ["`SRC`", "Chart source and survey confidence"],
  ["`TILES`", "The Tiles card: a tiled area's tiles and the step to take next (9.3.5)"],
  ["`NTM`", "The Notices to Mariners card (4.7)"],
  ["`NAV` / `ENG`", "The Navigation and Engineering cards (4.8, 4.9)"],
  ["`CLR`", "Clear the displayed track"],
  ["`?`", "The Quick Start on one page (PDF)"],
  ["right-click", "Chart menu at that point: measure, Go-To here, Set Home, Spawn here, copy position (4.1).\n\nWhile the run is paused, RESUME FROM HERE; over an AIS contact, ROUTE ROUND <name> (11.3).\n\nIn the simulator, PLACE A TEST CONTACT HERE and CLEAR TEST CONTACTS (6.5)"],
  ["`Esc`", "Close the chart menu; then the half-drawn measurement; then all measurements; then the ruler; then the Path planning card's drawing"],
], [2100, 7260]));

c.push(H2("16.5  Banners at a glance"));
// ⚠ THE BANNERS BY HOW THEY BEGIN (2026-12-11, the manuals' readability review: "a table of the banners"). The page
// raises some two hundred banners; they fall into the families below by their first words, and each row points at the
// section that says the rest. tests/manual_form.js reads this table against the page: every opening written in a row
// must be one the page can raise, so a banner renamed in the page cannot leave the table describing one that is gone.
c.push(P("Every banner begins with the words that say what kind of news it is. Read the first words, then the rest, which says what the console did and why. A banner replaced by another is kept in the HISTORY list (4.4.1)."));
c.push(TBL(["The banner begins", "It means", "What to do", "More"], [
  ["⚠⚠ SUPERVISION LOST, ⚠⚠ IN EXTREMIS, ⚠⚠ IN EXTREMIS and BOXED IN, ⚠⚠ LAUNCH GRANT ENDED, ⚠⚠ DEPARTURE STOPPED",
   "An alarm. No tab is supervising and the console took the way off her (when the console's PC slept or the console stalled, the banner says so). Or the guard is taking the helm to get her clear (BOXED IN: no heading gets her clear). Or a departure from a berth was stopped, or its grant ended.",
   "Look at the vessel now and be ready to take the transmitter. Stop, Hold or the transmitter overrides the guard's escape, and the banner names the button that hands the helm back.",
   "2.1, 11.1.7, 11.4.1, 13.8.3, 15.2"],
  ["⚠ UPLOAD BLOCKED, ⚠ NOT RE-FLOWN, ⚠ LOW FUEL, ⚠ AIS NOT POPULATING, ⚠ PLAN NOT SAVED",
   "A warning, as is every other banner that begins ⚠. Something was refused, failed or could not be done as asked. The banner says what, and what she is doing instead.",
   "Read it to the end before the next command.",
   "4.4, 13.2"],
  ["⚠ DISK SPACE LOW", "A drive the console writes to has less than 2 GB free. A ⚠ DISK LOW pill stays on the status bar while it lasts.",
   "Free space on that drive: moving old recordings elsewhere is the usual first step.", "4.4.2"],
  ["⚠ CHART DAMAGED", "A charted shape that keeps her out has a corner that is not a position, or that lies far from the rest of the shape, so it could not be read whole. What could be read of it is kept, and each gap in it is covered by a circle, drawn on the NOGO layer. With Punch Out before it, the shape is in the chart the punch read for itself. The water by it is not known to be clear. The Nogo row reads DAMAGED while it lasts.",
   "Hover the Nogo row for where the first is. Check that water on the chart by eye, and keep her clear of it.", "6.2.1"],
  ["⚠ NOT RECORDING", "The session log cannot be written: its drive or folder has gone, or the computer slept with the file open. Or the file has been held so long, by a program copying it, that records are being lost. It stands as a red bar on the ALERTS card and a red pill on the status bar while it lasts. The console holds what happens and keeps trying the file.",
   "Check that the drive is in and that the logs folder can be written. If its why says the recorder's queue was full, stop the program copying the open file: copy only the parts no longer being written (14). Recording starts again by itself.", "14"],
  ["GUARD OFF", "A run is in progress and the clearance guard is not watching her: no keep-out model in force, no position fix, or the guard has not yet looked at her. Shore, depth and other vessels are not being watched. It stands as a red bar on the ALERTS card while it lasts.",
   "Keep the lookout yourself, ready on the transmitter. Put right what it names (with no keep-out model, press NOGO to read the chart again), or stop the run.", "6.5.4, 11.1.7"],
  ["TRAFFIC NOT WATCHED", "A run is in progress and the AIS feed is connected but sending no vessel reports, or is failing. The guard is watching the chart, and only the vessels last heard. It stands as an amber bar on the ALERTS card while it lasts.",
   "Keep the lookout for other vessels yourself. The console makes a silent connection again after a minute, then at twice the wait, up to 15 minutes. If the feed is failing, read the AIS card for the reason.", "6.5.2"],
  ["⚠ TRAFFIC NOT WATCHED FOR…", "TRAFFIC NOT WATCHED has stood for 15 minutes without a break. The feed has sent no vessel report for that long, from the operating area or its heartbeat, or it has been failing. A notice only: the console commands nothing because of it.",
   "Keep the lookout for other vessels yourself, and read the AIS card for the reason. When reports arrive again, the banner comes down and a note says TRAFFIC WATCHED AGAIN.", "6.5.2"],
  ["TRAFFIC NOT HEARD HERE", "A run is in progress, the AIS feed is live, and no vessel has reported within 10 nm of the boat in the last 15 minutes. That is a clear sea, or water that no receiver hears, and nothing can tell which. It stands as an amber bar on the ALERTS card while it lasts.",
   "Keep the lookout for other vessels yourself. Where your own water reads this way day after day, fit a receiver of your own.", "6.5.2, 6.5.3"],
  ["⚠ TRAFFIC NOT HEARD HERE", "The same, said once on a banner when the bar first goes up, with how far off the nearest vessel held is. It is not raised again while your water stays unheard, however many runs are made. A notice only: the console commands nothing because of it.",
   "Keep the lookout for other vessels yourself. When a vessel reports within 10 nm again, a note says TRAFFIC HEARD HERE AGAIN.", "6.5.2"],
  ["⚠ THIS PC WAS ASLEEP, ⚠ THIS PC WAS PROBABLY ASLEEP, ⚠ THE CONSOLE STALLED",
   "The console's PC slept, or the console did not run, for the time it gives. Nothing on the console ran meanwhile: no guard, no governor, no supervision. A page opened from another PC says THE CONSOLE'S PC.",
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
   "A way home is waiting, or was withdrawn with nothing sent. The banner says why, and whether it is asked again.",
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
  ["Punch Out: the survey area is", "Punch Out is reading the chart over the survey area in boxes, for this punch alone. The area is wider than one chart read, or too far from the water the keep-out model holds to be read with it.",
   "Wait. The line under the card counts the boxes and the seconds. A first read of a wide area can take hours.", "9.5.9"],
  ["Punch Out: the chart could not be read over the survey, Punch Out found no ENC coverage here",
   "The punch trimmed nothing. The chart read gave no answer or failed, the area takes more boxes than Punch Out reads, or no chart covers the water. The lines are as drawn.",
   "Do what the banner names: Punch Out again once the chart can be read, or split the area. Check a pattern yourself before adding it as drawn.", "9.5.9"],
  ["⚠ TRIMMED IN PART", "The chart was read in boxes, and some squares of them were not read: no chart covers them, or their chart could not be read. The lines that run through those squares are not trimmed there.",
   "Punch Out again once the chart can be read there, or draw the area inside charted water.", "9.5.9"],
  ["SURVEY RESUMED, SURVEY CONTINUED, STRUCK COVERAGE RE-FLOWN, ROUTED ROUND, WATER CLEAR",
   "How a resume, the way round a contact or coverage struck for a moored vessel turned out.",
   "Watch her rejoin the plan.", "6.5.5, 6.5.9, 11.3"],
  ["PROCEEDING ON THE OPERATOR'S AUTHORITY, CONTINUING AT LOW SPEED ON THE OPERATOR'S AUTHORITY, ⚠ OVERRIDE ENDED, ⚠ OVERRIDE LAPSED",
   "You took responsibility for the hazard ahead. The console does not slow or hold for it, but still watches and still takes the helm in extremis. The override ends at a different hazard, and lapses if the contact closes on her.",
   "Watch her past the hazard. When the override ends or lapses, the console has the throttle again.", "11.1.7"],
  ["PASSAGE UNDER WAY, PASSAGE: section, PASSAGE LEFT, PASSAGE DIVERTED, HOME ALONG THE PASSAGE, RTH AS A PASSAGE HOME",
   "A long passage's progress, section by section, and where it ends.", "Nothing, unless the banner asks you to act.", "8.7, 11.5.1"],
  ["PASSAGE: THE FORECAST AHEAD IS ABOVE YOUR LIMITS",
   "While she sails a passage, the forecast for a section ahead has gone above your Wind limit or your Sea limit. Nothing is commanded.",
   "Decide whether to hold her, divert her to a port, or sail on.", "8.7.8"],
  ["SURVEY AREA IMPORTED, SURVEY AREAS IMPORTED, SURVEY AREA NOT IMPORTED, SURVEY AREAS NOT IMPORTED",
   "What an import took from a file (the areas, their corners and their spacing), or why it took none.",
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
