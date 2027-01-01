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
c.push(P("Quick Start: from first launch to a running survey in about twenty minutes", { size: 24, color: "2e5f8a" }));
c.push(P("These steps run against the simulator, so no vessel is at risk. The console drives a real vessel the same way, and the same steps apply. Section references point to the Operations Manual, which has the detail.", { italics: true }));
c.push(SP());

// ------------------------------------------------------------------
c.push(H1("1  Run it"));
c.push(P("The console needs only Python 3 and its standard library. There are no packages to install and no build step."));
c.push(CODE([
  "cd <project>",
  "python asv_console.py --sim",
]));
c.push(P("A browser opens on the console, and a second window opens for the controls. Move the second window to another screen if you have one. Add `--single-window` to keep everything in one window."));
c.push(P("The vessel appears on a live nautical chart at its configured operating area, already connected to the simulator. Allow a few seconds. On the first position fix, the console fetches the chart for the area and builds its keep-out model."));
c.push(NOTE("WAIT FOR THE CHART", "The Nogo row on the vessel-status card shows when the chart is ready. It counts seconds while the chart is read. It then reports the zone count (or `clear — none charted` in open water) and this vessel's depth floor. Do not plan until that report appears. (Ops manual 6.2.1)"));

// ------------------------------------------------------------------
c.push(H1("2  Screen layout"));
c.push(FIG("chart-window.jpg", "The console during a survey, in a single window. The top bar runs across the top. The Survey and Path planning cards are on the left. The vessel-status card is on the right, with the Navigation and Engineering cards beside it and the button column. The Alerts card is low in the middle, and the command bar runs along the bottom. With a second screen, the controls window takes the cards (Ops manual 15)."));
c.push(TBL(["Where", "What it is"], [
  ["Top bar", "Position, range from HOME, the time, and the safety state (SAFE until you arm)"],
  ["Right-hand card", "The detailed vessel state, and a RUN block once anything is planned"],
  ["Navigation card", "Speed and course over the ground, heading, rudder angle, pitch, roll, and the set"],
  ["Engineering card", "Fuel or battery, the shaft, and the speeds she is run at"],
  ["Button column, right", "`AIS` traffic, `ROC` and HOME, `CLR` (clears the track), `LINES` (the line table), `SURV` (the Survey card), `TILES` (the tiles of a large area), `SRC` (the chart source card), `NTM` (the Notices to Mariners card), and `NAV` and `ENG` (the Navigation and Engineering cards)"],
  ["Command bar, bottom", "The chart controls (`+` / `−`, BOAT, CHRT, NOGO), the four manuals (QUICK, OPS, TECH, DEV), and the commands from Arm to E-STOP"],
  ["Survey card", "Survey planning: its Kind row chooses Bounded, Pattern or Search, and Waypoints on its head edits the plan"],
  ["Path planning card", "The Transit, Passage and Go-To tabs, Route rules, and Waypoints and end of plan"],
  ["`?` bottom-left", "The Quick Start on one page (PDF, in a new tab)"],
], [1800, 7560]));
c.push(P("Zoom with `+` / `−` (on the command bar, left of ARM) and drag to pan. `BOAT` re-centers the chart on the vessel. `NOGO` shows the keep-out zones the vessel will not cross. It is the most useful overlay while you are learning. (Ops manual 4)"));

// ------------------------------------------------------------------
c.push(H1("3  First command: a Go-To"));
c.push(P("The vessel does not move until you arm."));
c.push(B("Press `Arm`. The safety pill changes from SAFE."));
c.push(B("**Right-click** a point on open water a few hundred meters away and choose GO-TO HERE. The right-click menu holds the point commands: Go-To, Set Home, Spawn, and the measuring tool. Until you arm, the Go-To row is grayed out and shows the reason."));
c.push(B("Read the banner across the chart. It reports whether the route is direct or goes around obstacles, and how many waypoints it uses."));
c.push(P("The vessel drives to the point, around any charted obstacle, and station-keeps on arrival. With End of plan set to RTH (the default, section 5), she then returns home. Set End of plan to Loiter to keep her at the point. Next, click a point on the far side of a pier or a shoal. The console either routes around it, or refuses and pulses the feature in the way with a cross. A refusal is a normal response and does not indicate a software fault. (Ops manual 8.1, 2.4)"));

// ------------------------------------------------------------------
c.push(H1("4  First survey"));
c.push(H2("4.1  Draw the pattern"));
c.push(P("On the Survey card, leave the Kind row on PATTERN (the default) and press Draw (Esc stops). Then click three times:"));
c.push(B("The start corner of the survey area."));
c.push(B("The opposite (diagonal) corner."));
c.push(B("A third point. Its distance from the start sets the line spacing, and its bearing sets the line direction."));
c.push(P("Parallel lines fill the box immediately. Drag any of the three points to adjust the pattern. Drag the crosshair grip at the center to move the whole pattern without changing its shape. (Ops manual 9.1)"));
c.push(P("The default spacing is 3 × the shallowest charted depth in the box (or the area). It applies until you place the third point or type a Spacing. The note under Spacing shows where that depth came from. Use the default as a starting point, then set the spacing the job needs. (Ops manual 9.1)"));
c.push(P("If the survey must stay inside a set area, choose BOUNDED on the Kind row. Draw the area on the chart, or press Import and select a GeoJSON, KML or CSV file. The lines fill the area. If the file has several areas, they are listed under the Area row in the order that gives the shortest run from the vessel. Press Punch Out and Add to plan for each area in turn. The next area then loads onto the card automatically. (Ops manual 9.3)"));
c.push(H2("4.2  Punch out the lines"));
c.push(P("Press `Punch Out`. The console fetches the chart for the survey area. It trims every line out of land, structures, hazards and water outside your depth limits. Read the report before you continue, because the plan depends on this step."));
c.push(NOTE("IF IT REPORTS \"UNTRACKABLE\"", "The line spacing is tighter than the vessel can turn at the plan speed. Widen the spacing or reduce the speed, then punch out again. (Ops manual 9.5.1)"));
c.push(NOTE("IF A LINE BLOCKS ADD TO PLAN", "Punch Out removes the blocking lines one at a time and punches out again after each. Each step shows under the refusal on the Survey card, with a Stop button. When the banner says Add to plan and Upload are not blocked, press Add to plan (or Update), then Upload. Put them back restores the removed lines. (Ops manual 9.5.1)"));
c.push(H2("4.3  Commit and run"));
c.push(B("`Add to plan` commits the lines and waypoints."));
c.push(B("`Upload` sends the plan to the vessel and routes the approach clear of obstacles."));
c.push(B("`Start` begins the run."));
c.push(P("The RUN block shows the run type, waypoint progress, distance and time to the end, and percent complete. `LINES` opens a table of planned and actual time for each line, updated during the run."));

// ------------------------------------------------------------------
c.push(H1("5  Where the run ends"));
c.push(P("The `End of plan` selector sets what happens when the plan finishes. It is on the Path planning card, under Waypoints and end of plan, on every tab. The choices are RTH (return home and station-keep), Complete (stop), Loiter (hold at the last waypoint), and Repeat (loop until you stop it)."));
c.push(P("The RUN block's `End mode` row shows where the run will leave the vessel, from the moment the run starts. With RTH selected, the row shows RTH throughout the run, but only when the return can be carried out. (Ops manual 11.5)"));

// ------------------------------------------------------------------
c.push(H1("6  Stopping"));
c.push(TBL(["Control", "Effect"], [
  ["`Pause`", "Takes the way off and keeps her place in the plan. `Start` resumes. She does not hold station while paused and drifts with any current or wind"],
  ["`Hold`", "Station-keeps where she is, against current and wind"],
  ["`Stop`", "Aborts the run"],
  ["`E-STOP`", "Command-side motor cut and force-disarm. The vessel's true failsafe is the transmitter."],
  ["`Reset`", "Simulator only: power-cycles to a clean state"],
], [1300, 8060]));

// ------------------------------------------------------------------
c.push(H1("7  Next things to try"));
c.push(TBL(["Try", "Why"], [
  ["`SRC`", "Shows the chart's title block and the survey confidence under the vessel. Charting quality varies from one area to another."],
  ["Wind and sea under the compass rose", "Real wind and sea push the simulated vessel off track. SET / CRAB on the Navigation card changes as she steers to correct for the drift."],
  ["Switch vessel", "Use the picker in the top bar. A different hull changes the speeds, turn radius and depth floor, and the keep-out model changes with them."],
  ["Passage tab", "On the Path planning card, for a long passage (diesel hulls). Drop its points and press Plan passage (its two ends are planned in detail first), then Sail passage. A Go-To past 50 km on a diesel hull is planned as a passage."],
  ["Transit tab", "On the Path planning card. Draw a multi-segment transit and Follow it when you want a specific path instead of the router's."],
  ["Go-To tab", "Click or type a point on the Path planning card. Its bearing, range and time show before you press Go."],
  ["`ROC`", "Place a mothership, set it steaming and make it HOME. Return-to-Home then follows a moving recovery point."],
  ["Playback", "Every session is recorded. Replay it on the same chart, with a timeline of every command."],
], [1700, 7660]));

// ------------------------------------------------------------------
c.push(H1("8  Other documents"));
c.push(TBL(["Document", "For"], [
  ["Operations Manual", "The safety model, every control, detailed planning, contingencies and checklists"],
  ["Technical Manual", "Architecture, subsystems, HTTP API, data formats, extension recipes"],
  ["Development Guide", "How the project is built and verified, and the practices that maintainers follow"],
  ["`README.md`", "A tour of each feature and the reason for it"],
], [2400, 6960]));
c.push(NOTE("BEFORE A REAL VESSEL", "Read the Operations Manual's safety model (section 2) and its checklists (section 16) in full. Mistakes that do no harm in the simulator can have consequences on the water."));

write("asv-simulator-quick-start.docx", c);
