// Build: ASV Simulator - the Quick Start on one page
//
// GENERATED - edit this script and rebuild; never hand-edit the docx.
//   cd tools && npm install && node build_quickstart_page.js
// Writes ../docs/asv-simulator-quick-start-one-page.docx (path is script-relative); tools/build_pdfs.py makes its PDF.
//
// THE ? BUTTON'S DOCUMENT (Andy, 2026-12-04: "generate a one page version of the quick start. attach it to the question
// mark chip instead of the longer version."). The chart's ? button, lower left, opens its PDF in a tab of its own
// (/docs/onepage); it opened a long in-page Quick Start card before. QUICK on the command bar still opens the full Quick
// Start (build_quickstart.js), which this is cut from.
//
// ONE PAGE IS THE POINT: tests/doc_buttons.js 7 fails a PDF of more than one. What does not fit belongs in the full
// Quick Start or the Operations Manual, which this points at by section ("Ops 9.5" is its section 9.5).
//
// BRAND-FREE BY RULE - see docx_kit.js.
const { Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType } = require("docx");
const { runs, NOTE, write, ACCENT } = require("./docx_kit");

const MARGIN = 720;                        // half an inch all round (the manuals have an inch)
const WIDTH = 12240 - 2 * MARGIN;          // the usable width of a Letter page, in twips
const SIZE = 19;                           // 9.5 pt (the manuals' body is 10.5)

const p = (text, o = {}) => new Paragraph({ children: runs(text, { size: SIZE, ...o }), spacing: { after: o.after ?? 50 } });
const h = (text) => new Paragraph({ children: [new TextRun({ text, bold: true, size: 23, color: ACCENT })],
                                    spacing: { before: 120, after: 40 }, keepNext: true });
const b = (text) => new Paragraph({ children: runs(text, { size: SIZE }), numbering: { reference: "bullets", level: 0 },
                                    spacing: { after: 40 } });
// two columns, the first shaded and bold: what it is, and what to know
function grid(rows, first) {
  const w = [first, WIDTH - first];
  return new Table({
    width: { size: WIDTH, type: WidthType.DXA }, columnWidths: w,
    rows: rows.map(r => new TableRow({ children: r.map((s, i) => new TableCell({
      width: { size: w[i], type: WidthType.DXA },
      shading: i === 0 ? { type: ShadingType.CLEAR, fill: "EEF2F7" } : undefined,
      margins: { top: 20, bottom: 20, left: 70, right: 70 },
      children: [new Paragraph({ children: runs(s, { size: 18, bold: i === 0 }), spacing: { after: 0 } })],
    })) })),
  });
}

const c = [];
c.push(new Paragraph({ children: [new TextRun({ text: "ASV Simulator — Quick Start on one page", bold: true, size: 34, color: ACCENT })],
                       spacing: { after: 40 } }));
c.push(p("Everything here runs against the simulator, and the console drives a real vessel the same way. QUICK on the command bar opens the full Quick Start, and OPS opens the Operations Manual, which goes into depth (Ops 9.5 is its section 9.5).", { italics: true, after: 60 }));

c.push(h("Run it"));
c.push(p("From the project folder: `python asv_console.py --sim`. A browser opens on the console, connected to the simulator, with a second window for the controls (`--single-window` keeps them together). Before you plan, wait for the vessel card's Nogo row to report its zone count (or `clear — none charted`) and depth floor: the chart has been read and the keep-out model built. (Ops 3, 6.2.1)"));

c.push(h("The screen"));
c.push(grid([
  ["Top bar", "Position, the vessel picker, and the safety state, SAFE until you arm"],
  ["Right-hand cards", "The vessel's state and a RUN block; `NAV`: speed and heading; `ENG`: fuel and the speeds she is run at"],
  ["Button column, right", "`AIS` traffic, `ROC` and HOME, `CLR` (clears the track), `LINES` (the line table), `SURV`, `TILES`, `SRC` (the chart source)"],
  ["Command bar, bottom", "The chart's `+` / `−`, BOAT, CHRT and NOGO; the manuals QUICK, OPS, TECH and DEV; the commands, Arm to E-STOP"],
  ["Survey card", "The Survey, Search and Waypoints tabs"],
  ["Path planning card", "The Transit, Passage and Go-To tabs, Route rules, and Waypoints and end of plan"],
  ["Right-click the chart", "The point commands: Go-To here, Set Home, Spawn and the measuring tool"],
], 2000));
c.push(p("Drag to pan. BOAT re-centers on her, and NOGO shows the keep-out zones she will refuse to cross. (Ops 4)", { after: 0 }));

c.push(h("Nothing moves until you arm"));
c.push(p("Press `Arm`, and the safety pill changes from SAFE. The RC transmitter is master: its Sw A and the RC E-STOP are the true failsafe. The console's E-STOP is a command-side motor cut and force-disarm. (Ops 2)"));

c.push(h("A first Go-To"));
c.push(p("Once armed, right-click open water a few hundred meters away and choose GO-TO HERE. The banner says whether the route went direct or round obstacles, or that it was refused, with the feature in the way pulsed. A refusal is a result, not a failure. She station-keeps on arrival and then, with End of plan RTH (the default), comes home. (Ops 8.1)"));

c.push(h("A first survey"));
c.push(b("DRAW. Choose the Survey card's Survey tab (with no pattern yet it arms the chart; otherwise press Draw, and Esc stops). Click the start corner, the opposite corner, then a third point. Its distance from the start sets the line spacing, and its bearing the line direction. Drag any point to adjust. To keep inside a set area, choose Bounded and draw the area or Import it. (Ops 9.1, 9.3)"));
c.push(b("PUNCH OUT. It trims every line out of land, structures, hazards and water outside your depth limits, so read what it reports. UNTRACKABLE means the spacing is tighter than she can turn at the plan speed: widen it or slow down. Whatever blocks Add to plan, it clears for you a line at a time. (Ops 9.5)"));
c.push(b("COMMIT AND RUN. Press `Add to plan`, then, armed, `Upload` (it routes the approach clear of obstacles) and `Start`. The RUN block shows the progress, and `LINES` each line's planned and actual time. (Ops 9.8, 11.2)"));

c.push(h("Other ways to plan: the two cards' other tabs"));
c.push(grid([
  ["Search", "An expanding box, sector or parallel search round a datum you click: Add to plan, then Upload and Start (Ops 10)"],
  ["Transit", "Draw a line of one leg or more and Follow it, clear of charted obstacles (Ops 8.2)"],
  ["Go-To", "Click or type a point: its bearing, range and time show before Go moves anything (Ops 8.1)"],
  ["Passage", "A long passage on a diesel hull: drop its points, Plan passage, Sail passage (Ops 8.7)"],
  ["Waypoints", "Edit, to move, remove or add the plan's waypoints (Ops 9.6)"],
], 2000));

c.push(h("Where the run ends"));
c.push(p("End of plan, under Waypoints and end of plan on every tab, is RTH (home, then station-keep; the default), Complete (stop), Loiter (hold at the last waypoint) or Repeat (loop until you stop it). The RUN block's End mode row says where this run will leave her. (Ops 11.5)"));

c.push(h("Stopping"));
c.push(grid([
  ["`Pause`", "Takes the way off and keeps her place (`Start` resumes). Nothing holds her: she drifts with any current or wind"],
  ["`Hold`", "Station-keeps where she is, against current and wind"],
  ["`Stop`", "Aborts the run"],
  ["`E-STOP`", "Command-side motor cut and force-disarm. It is not the true failsafe, which is the transmitter"],
  ["`Reset`", "Simulator only: power-cycle back to a clean slate"],
], 2000));

c.push(NOTE("BEFORE A REAL VESSEL", "Read the Operations Manual's safety model (section 2) and its checklists (section 16) in full. The simulator forgives everything; the water forgives nothing."));

write("asv-simulator-quick-start-one-page.docx", c, { margin: MARGIN });
