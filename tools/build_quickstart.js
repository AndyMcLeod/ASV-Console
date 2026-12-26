// Build: ASV Simulator - Quick Start Guide
//
// GENERATED - edit this script and rebuild; never hand-edit the docx.
//   cd tools && npm install && node build_quickstart.js
// Writes ../docs/asv-simulator-quick-start.docx (path is script-relative).
//
// AUDIENCE: someone who has never opened this console and wants a survey running in
// twenty minutes. RUTHLESSLY SHORT BY DESIGN - it is the on-ramp to the operations
// manual, not a summary of it. Every section ends by pointing at the chapter that has
// the depth. Resist adding detail here; add it there.
//
// BRAND-FREE BY RULE - see docx_kit.js.
const { P, H1, H2, B, CODE, TBL, SP, NOTE, FIG, TITLE, write } = require("./docx_kit");

const c = [];

c.push(TITLE("ASV Simulator"));
c.push(P("Quick Start: from nothing to a survey running, in about twenty minutes", { size: 24, color: "2e5f8a" }));
c.push(P("Everything here runs against the simulator, so there is no vessel to damage and nothing to get wet. The console drives a real vessel the same way, so what you learn here carries over directly. Section references point into the Operations Manual, which goes into depth.", { italics: true }));
c.push(SP());

// ------------------------------------------------------------------
c.push(H1("1  Run it"));
c.push(P("It needs only Python 3 and its standard library. There are no packages to install and no build step."));
c.push(CODE([
  "cd <project>",
  "python asv_console.py --sim",
]));
c.push(P("A browser opens on the console, along with a second window for the controls. Drag that one to another screen if you have one, or add `--single-window` to keep everything together."));
c.push(P("The vessel appears on a live nautical chart at its configured operating area, already connected to the simulator. Give it a few seconds. On the first position fix the console fetches the chart for the area and builds its keep-out model."));
c.push(NOTE("WATCH THIS FIRST", "The vessel-status card's Nogo row tells you when the chart is ready. It counts seconds while reading, then reports the zone count (or `clear — none charted` in open water) and this vessel's depth floor. Do not plan until that report is in. (Ops manual 6.2.1)"));

// ------------------------------------------------------------------
c.push(H1("2  Get your bearings"));
c.push(FIG("chart-window.jpg", "The console during a survey, with everything in one window: the top bar, the Survey and Path planning cards on the left, the vessel-status card with the Navigation and Engineering cards beside it and the button column on the right, the Alerts card low in the middle, and the command bar along the bottom. With a second screen, the controls window takes the cards (Ops manual 15)."));
c.push(TBL(["Where", "What it is"], [
  ["Top bar", "Position, range from HOME, the time, and the safety state, which reads SAFE until you arm"],
  ["Right-hand card", "The detailed vessel state, plus a RUN block once anything is planned"],
  ["Navigation card", "Speed and course over the ground, heading, rudder angle, pitch, roll and the set"],
  ["Engineering card", "Fuel or battery, the shaft, and the speeds she is run at"],
  ["Button column, right", "`AIS` traffic, `ROC` and HOME, `CLR` (clears the track), `LINES` (the line table), `SURV` (the Survey card), `TILES` (the tiles of a large area), `SRC` (the chart source card), `NTM` (the Notices to Mariners card), and `NAV` and `ENG` (the Navigation and Engineering cards)"],
  ["Command bar, bottom", "The chart's own controls (`+` / `−`, BOAT, CHRT, NOGO), the four manuals (QUICK, OPS, TECH, DEV) and the commands, Arm to E-STOP"],
  ["Survey card", "What you plan a survey with: its Kind row chooses Bounded, Pattern or Search"],
  ["Path planning card", "The Transit, Passage and Go-To tabs, Route rules, and Waypoints and end of plan"],
  ["`?` bottom-left", "The Quick Start on one page (PDF, in a new tab)"],
], [1800, 7560]));
c.push(P("Zoom with `+` / `−` (on the command bar, left of ARM) and drag to pan. `BOAT` re-centers on the vessel. Turn on `NOGO` to see the keep-out zones the vessel will refuse to cross. While you are learning, that overlay is the single most useful thing on screen. (Ops manual 4)"));

// ------------------------------------------------------------------
c.push(H1("3  Your first command — a Go-To"));
c.push(P("Nothing moves until you arm."));
c.push(B("Press `Arm`. The safety pill changes from SAFE."));
c.push(B("**Right-click** a point on open water a few hundred meters away and choose GO-TO HERE. The chart's right-click menu holds the point commands: Go-To, Set Home, Spawn, and the measuring tool. Until you arm, the Go-To row is grayed and tells you why."));
c.push(B("Read the banner across the chart. It says whether the route went direct or was routed around obstacles, and how many waypoints it used."));
c.push(P("The vessel drives there, around anything charted in the way, and station-keeps on arrival. Then, with End of plan set to RTH (the default, section 5), she comes back home. Set End of plan to Loiter to keep her at the point. Now try clicking a point on the far side of a pier or a shoal. The console will route a way round it, or refuse and pulse the offending feature with a cross. A refusal is a result, not a failure. (Ops manual 8.1, 2.4)"));

// ------------------------------------------------------------------
c.push(H1("4  Your first survey"));
c.push(H2("4.1  Draw the pattern"));
c.push(P("On the Survey card, choose the Survey tab. With no pattern yet, that arms the chart; otherwise press Draw (Esc stops). Then click three times:"));
c.push(B("The start corner of the area you want covered."));
c.push(B("The opposite (diagonal) corner."));
c.push(B("A third point. Its distance from the start sets the line spacing, and its bearing sets the line direction."));
c.push(P("Parallel lines fill the box at once. Drag any of the three points to adjust it, or drag the crosshair grip at the center to move the whole pattern without changing its shape. (Ops manual 9.1)"));
c.push(P("Until you place the third point or type a Spacing, the spacing is 3 × the shallowest charted depth in the box (or the area), and the note under Spacing says where that depth came from. Treat it as a starting point and set the spacing the job needs. (Ops manual 9.1)"));
c.push(P("All of that is with the Survey card's Kind row on PATTERN, the default. When the survey has to stay inside a set area, choose BOUNDED instead: draw the area on the chart, or press Import and pick a GeoJSON, KML or CSV file of it. The lines fill the area. A file of several areas is listed under the Area row in the shortest run from her. Punch Out and Add to plan each in turn, and the next comes onto the card by itself. (Ops manual 9.3)"));
c.push(H2("4.2  Punch it out"));
c.push(P("Press `Punch Out`. The console fetches the chart for the survey area and trims every line out of land, structures, hazards and water outside your depth limits. This is the step that makes the plan trustworthy, so read what it reports."));
c.push(NOTE("IF IT SAYS “UNTRACKABLE”", "Your line spacing is tighter than the vessel can turn in at the plan speed. Widen the spacing or drop the speed and punch out again. (Ops manual 9.5.1)"));
c.push(NOTE("IF SOMETHING BLOCKS ADD TO PLAN", "Punch Out clears it for you. It strikes the blocking lines off one at a time, punching again after each, and shows each step under the refusal on the Survey card with a Stop button. When the banner says Add to plan and Upload are not blocked, press Add to plan (or Update), then Upload. Put them back restores what it struck. (Ops manual 9.5.1)"));
c.push(H2("4.3  Commit and run"));
c.push(B("`Add to plan` commits the lines and waypoints."));
c.push(B("`Upload` pushes the plan to the vessel, routing the approach clear of obstacles."));
c.push(B("`Start` begins the run."));
c.push(P("Watch the RUN block. It shows the type, waypoint progress, distance and time to the end, and percent complete. `LINES` opens a per-line table showing planned against actual time as the run proceeds."));

// ------------------------------------------------------------------
c.push(H1("5  Know where it will end up"));
c.push(P("The `End of plan` selector on the Path planning card (under Waypoints and end of plan, on every tab) decides what happens when the plan finishes: RTH (return home and station-keep), Complete (stop), Loiter (hold at the last waypoint), or Repeat (loop until you stop it)."));
c.push(P("From the moment the run starts, the RUN block's `End mode` row tells you where this run will leave the vessel. With RTH selected it says so throughout, and it says RTH only when the return can actually happen. (Ops manual 11.5)"));

// ------------------------------------------------------------------
c.push(H1("6  Stopping"));
c.push(TBL(["Control", "Effect"], [
  ["`Pause`", "Takes the way off and keeps her place in the plan. `Start` resumes. Nothing holds her on station while paused: she drifts with any current or wind"],
  ["`Hold`", "Station-keeps where she is, against current and wind"],
  ["`Stop`", "Aborts the run"],
  ["`E-STOP`", "Command-side motor cut and force-disarm. It is not the vessel's true failsafe, which is the transmitter."],
  ["`Reset`", "Simulator only: power-cycle back to a clean slate"],
], [1300, 8060]));

// ------------------------------------------------------------------
c.push(H1("7  Worth trying next"));
c.push(TBL(["Try", "Why"], [
  ["`SRC`", "The chart's own title block and the survey confidence under the vessel. Some water is charted far better than other water."],
  ["Wind / Sea / Set on the vessel card", "Real wind and sea push the simulated vessel off track. Watch SET and the crab angle change as it steers out of the drift."],
  ["Switch vessel", "The picker in the top bar. A different hull changes speeds, turn radius and the depth floor. Watch the keep-out model change with it."],
  ["Passage tab", "On the Path planning card, a long passage (diesel hulls). Drop its points, press Plan passage (its two ends are planned in detail first), then Sail passage. A Go-To past 50 km on a diesel hull is planned as one."],
  ["Transit tab", "On the Path planning card: draw a multi-segment transit and Follow it, when you want a specific path rather than the router's."],
  ["Go-To tab", "Click or type a point on the Path planning card: its bearing, range and time show before Go moves anything."],
  ["`ROC`", "Place a mothership, set it steaming and make it HOME. Return-to-Home then chases a moving recovery point."],
  ["Playback", "Every session is recorded. Replay it on the same chart with a timeline of every command."],
], [1700, 7660]));

// ------------------------------------------------------------------
c.push(H1("8  Where to go from here"));
c.push(TBL(["Document", "For"], [
  ["Operations Manual", "The full operational picture: the safety model, every control, planning in depth, contingencies and checklists"],
  ["Technical Manual", "Architecture, subsystems, HTTP API, data formats, extension recipes"],
  ["Development Guide", "How the project is built and verified, and the practices that keep it honest"],
  ["`README.md`", "Feature-by-feature tour with the reasoning behind each one"],
], [2400, 6960]));
c.push(NOTE("BEFORE A REAL VESSEL", "Read the Operations Manual's safety model (section 2) and its checklists (section 16) in full. The simulator forgives everything; the water forgives nothing."));

write("asv-simulator-quick-start.docx", c);
