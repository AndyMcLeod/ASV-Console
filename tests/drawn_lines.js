// tests/drawn_lines.js - a line is what the operator drew, not what the keep-outs left of it (review #18, 2026-09-15).
//
// Punch Out cuts a pattern line around a keep-out into segments, and each segment became a "line" of its own: an
// 8-line pattern read as 9 lines in the LINES table, with two odd lengths, on the chart's L# labels and in every
// "line N of M" - and the survey card divided the plan's width by one gap too many, understating its spacing. The
// segments are still what the boat runs and the clock times; every number shown to the operator is now the drawn
// line's, and a cut line reads as its parts: "120 + 120 (60 m gap)".
// DRIVEN: the page's own linePartContinues, drawnLines, lineNo, lineCount, linePartTxt, buildLineTable,
// renderLineTable, buildTurnTable, committedPatternInfo and currentActivity, on a three-line boustrophedon whose
// middle line a keep-out cuts in two. And, since 2026-11-29 (check 10), the line tip's own sentence: the page's
// lineEndEta and updateLineTip, on that cut line run on until 1000 m of it are left.
//
//   node tests/drawn_lines.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// NOTE: the page's script is <script type="module">, which runs STRICT; these functions are evaluated with the page's
// own declarations in one strict scope.

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

const fs = require("fs");
const path = require("path");
const G = require("../static/js/geodesy.js");
const { fmtETA } = require("../static/js/units.js");   // the line tip writes its time through it (check 10)

const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? cond() : cond);
        note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + note + "]" : ""));
  if (!ok) fails++;
}
function grab(name) {
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function decl(re) {
  const m = H.match(re);
  if (!m) throw new Error("test setup: declaration " + re + " not found (renamed?)");
  return m[0];
}

console.log("A line is what the operator drew, not what the keep-outs left of it:");

// ── the plan: three 300 m east-west lines 20 m apart, end for end; a keep-out cuts the middle one ─────────────────
const REF = { lat: 44.9, lon: -66.98 };
const P = (e, n) => G.fromEN(e, n, REF);
const LINES = [
  { a: P(0, 0), b: P(300, 0) },                        // line 1, west to east
  { a: P(300, 20), b: P(180, 20) },                    // line 2 part 1, east to west ...
  { a: P(120, 20), b: P(0, 20) },                      // ... part 2, after a 60 m gap
  { a: P(0, 40), b: P(300, 40) },                      // line 3
];

// The table's body is built once and then PATCHED by id (review #20): a body whose innerHTML setter registers every
// id'd cell it is given, so the checks read what was written into them.
function bodyStub() {
  let html = "";
  const nodes = {};
  return {
    nodes, writes: 0,
    get innerHTML() { return html; },
    set innerHTML(v) {
      html = v; this.writes++;
      for (const k of Object.keys(nodes)) delete nodes[k];
      for (const m of v.matchAll(/id="([^"]+)"/g)) nodes[m[1]] = { id: m[1], textContent: "", innerHTML: "", style: {}, firstChild: null };
    },
    querySelector(sel) { return nodes[sel.replace(/^#/, "")] || null; },
    querySelectorAll() { return Object.values(nodes); },
  };
}
const els = { "#lineTablePanel": { style: { display: "block" } }, "#lineTableBody": bodyStub(),
              "#lineTip": { style: {}, textContent: "" } };
const world = {
  $: (s) => els[s], llEN: G.llEN, distTo: G.distTo, toEN: G.toEN, azTo: G.azTo, alignDeg: G.alignDeg,
  fmtDist: (m) => Math.round(m) + " m", fmtMS: (s) => s + "s", roleSpeed: () => "Survey",
  // 2 m/s on every role, as checks 3-4 read it - until a check says what each role's speed is (planMs: check 10)
  planMs: null, roleSpeedMS: (role) => (world.planMs ? world.planMs(role) : 2),
  scheduleTransitEst: () => {}, transitRowHtml: (label) => "<row>" + label + "</row>",
  // the line tip (check 10): the real fmtETA; the pointer is over the segment `hover` names (-1: over none), which is
  // the one stub - surveyLineAtPx is a hit test in chart pixels; and the chart starts at the window's corner
  fmtETA, hover: -1, surveyLineAtPx: () => world.hover, mapEl: { getBoundingClientRect: () => ({ left: 0, top: 0 }) },
};
// eslint-disable-next-line no-eval
const page = eval("(function(){ \"use strict\";\n"
  + "const $ = world.$, llEN = world.llEN, distTo = world.distTo, toEN = world.toEN, azTo = world.azTo, alignDeg = world.alignDeg,"
  + " fmtDist = world.fmtDist, fmtMS = world.fmtMS, roleSpeed = world.roleSpeed, roleSpeedMS = world.roleSpeedMS,"
  + " scheduleTransitEst = world.scheduleTransitEst, transitRowHtml = world.transitRowHtml;\n"
  // the line tip (check 10) reads these: nothing on the chart is being dragged
  + "const fmtETA = world.fmtETA, surveyLineAtPx = world.surveyLineAtPx, mapEl = world.mapEl,"
  + " dragging = false, patDrag = null, boundDrag = null, searchDrag = false, roseDrag = false;\n"
  + "let mission = { lines: [], waypoints: [] }, S = {}, asv = null, runLineIdx = -1, curTurn = -1, turnSeg = [],"
  // the TRANSITS (2026-09-25): renderLineTable builds their table from buildHopTable
  + " hopSeg = [], curHop = -1, approachSec = 0, rthSec = 0,"
  + " lineActual = [], transitEst = { transit: null, rth: null };\n"
  + "const linePhase = () => ({ phase: 'coverage' });\n"
  // the table heads its speeds through these (2026-10-09, whole knots); this world's roleSpeed answers a name
  + grab("isStepKey") + "\n" + grab("spdTxt") + "\n"
  // R8: currentActivity() returns role "depart" while a launch grant stands, so the symbol
  // must exist in this world too. Null here - no berth is latched - so the classifier answers
  // exactly as it always did, which is what makes these checks evidence that the OPEN regime
  // is unchanged (DEPARTURE_PARADIGM.md R8; tests/berth_grant.js is where a grant stands).
  + "let grant = null;\n"
  + "let startSwing = null;\n"   // the swing onto her first leg from rest (2026-12-13): currentActivity reads its latch - none in this world
  + decl(/^const LINE_PART_OFFSET_M = [^;]*;/m) + "\n" + decl(/^let _drawnLines = [^;]*;/m) + "\n"
  + decl(/^let _lineTableShape = [^;]*;/m) + "\n"
  + ["lineSetKey", "linePartContinues", "drawnLines", "lineNo", "lineCount", "linePartTxt", "setCellText", "setHtmlIfChanged", "setStyleIfChanged",
     "lineTableSkeleton", "buildLineTable", "buildTurnTable", "reversalScaleM", "isReversalGap", "routeLenM", "hopVia", "buildHopTable",
     "renderLineTable", "committedPatternInfo", "currentActivity", "lineEndEta", "updateLineTip"].map(grab).join("\n")
  + "\nreturn { drawnLines, lineNo, lineCount, linePartTxt, linePartContinues, buildLineTable, renderLineTable,"
  + " committedPatternInfo, currentActivity, lineEndEta, updateLineTip,"
  + " set: (o) => { if ('lines' in o) mission.lines = o.lines; if ('run' in o) runLineIdx = o.run;"
  + "   if ('actual' in o) lineActual = o.actual; if ('turns' in o) turnSeg = o.turns; if ('S' in o) S = o.S; if ('asv' in o) asv = o.asv; } }; })()");

// 1. the grouping
page.set({ lines: LINES, actual: [100, 60, 55, 140] });
const d = page.drawnLines();
check("1. a line the keep-outs cut into two parts is ONE line: four segments are three lines, numbered by the line",
      () => JSON.stringify(d.lines) === "[[0],[1,2],[3]]" && page.lineCount() === 3
            && [0, 1, 2, 3].map(page.lineNo).join(",") === "1,2,2,3"
            && page.linePartTxt(1) === " (part 1 of 2)" && page.linePartTxt(2) === " (part 2 of 2)" && page.linePartTxt(0) === "",
      () => JSON.stringify(d.lines) + "; lineNo " + [0, 1, 2, 3].map(page.lineNo).join(","));

// 1b. the numbering follows the plan
page.set({ lines: [LINES[0], LINES[3]] });
const edited = page.lineCount();
page.set({ lines: LINES });
check("1b. the numbering follows the plan: take the cut line out and there are two lines; put it back and there are three",
      () => edited === 2 && page.lineCount() === 3, () => "without it " + edited + ", with it " + page.lineCount());

// 2. what is not a part
const not = (b) => { page.set({ lines: [LINES[1], b] }); return page.linePartContinues(0); };
const beside = not({ a: P(120, 25), b: P(0, 25) });          // 5 m off the line: the next pass, not a part
const back = not({ a: P(0, 20), b: P(120, 20) });            // the same line, run the other way
const behind = not({ a: P(200, 20), b: P(80, 20) });         // starts back inside the first part
const onward = not({ a: P(120, 20.4), b: P(0, 20.4) });      // 0.4 m off - still the same line
check("2. a part must lie on the SAME straight line, further along it, in the same direction: the next pass beside it, "
      + "the same line run back, and a segment that starts inside the last one are not parts - a few decimeters off is",
      () => !beside && !back && !behind && onward,
      () => "beside " + beside + ", back " + back + ", behind " + behind + ", 0.4 m off " + onward);

// 2b. TWO SURVEYS' LINES ARE NEVER ONE DRAWN LINE (sequenced surveys, phase 1, 2026-10-02). Survey S2 drawn as the
// continuation of S1's last line - the same straight line, further along, the same way - is a second survey's first
// line, and counting the two as one would number every later line wrong. Untagged, the same pair IS one line: the
// control, and the rule the cut-line count above depends on.
const s2cont = { a: P(-60, 20), b: P(-180, 20) };            // on line 2's straight line, 60 m on, run the same way
page.set({ lines: [{ ...LINES[2], sv: "S1" }, { ...s2cont, sv: "S2" }] });
const across = page.linePartContinues(0), acrossCount = page.lineCount();
page.set({ lines: [{ ...LINES[2], sv: "S1" }, { ...s2cont, sv: "S1" }] });
const within = page.linePartContinues(0), withinCount = page.lineCount();
page.set({ lines: [LINES[2], s2cont] });
const plain = page.linePartContinues(0);
check("2b. the first line of a second survey drawn ON the last line of the first is a line of its own - two surveys' lines "
      + "are never parts of one drawn line - while the same pair inside one survey, or untagged, is one line as before",
      () => !across && acrossCount === 2 && within && withinCount === 1 && plain,
      () => "S1|S2: continues=" + across + " (" + acrossCount + " lines); S1|S1: " + within + " (" + withinCount
            + "); untagged: " + plain);

// 3-4. the table
page.set({ lines: LINES, actual: [100, 60, 55, 140], run: 2, S: { run: "running", behavior: "survey" }, turns: [] });
page.renderLineTable();
const html = els["#lineTableBody"].innerHTML, cellOf = (id) => els["#lineTableBody"].nodes[id] || {};
const rows = html.split("<tr").slice(2, -1);                  // past the header row, before the sum row
check("3. the LINES table has ONE row per drawn line, and the cut line reads as its parts with the gap between them",
      () => rows.length === 3 && /120 \+ 120 <span[^>]*>\(60 m gap\)<\/span>/.test(rows[1])
            && /title="Line 2 is cut by a keep-out into 2 parts: 120 m \+ 120 m, with 60 m between them\.\nMore: Operations manual 9\.7 The LINES table"/.test(rows[1]),
      () => rows.length + " rows; row 2: " + (rows[1] || "").replace(/style="[^"]*"/g, "").slice(0, 160));
check("4. ... its plan and actual are its parts' sums, it is under way while either part is, and the totals do not "
      + "move - the RTH row leaves from line 3, the last drawn line",
      () => cellOf("lt_r1_plan").textContent === "120s" && cellOf("lt_r1_act").textContent === "115s"
            && cellOf("lt_r1_mark").textContent === "▸" && cellOf("lt_r0_mark").textContent === ""
            && /<row>RTH L3 → home:<\/row>/.test(cellOf("lt_rth").innerHTML) && /Σ<\/td><td[^>]*>840<\/td>/.test(html),
      () => "row 2: plan " + cellOf("lt_r1_plan").textContent + ", actual " + cellOf("lt_r1_act").textContent
            + ", mark '" + cellOf("lt_r1_mark").textContent + "'; RTH " + cellOf("lt_rth").innerHTML
            + "; sum: " + (html.match(/Σ<\/td><td[^>]*>(\d+)/) || [])[1]);

// 5. the log keeps both
const t = page.buildLineTable();
check("5. the session log's rows keep the segment as `line` - what it has always counted - and add the drawn line",
      () => t.map((r) => r.line + ":" + r.drawn).join(",") === "1:1,2:2,3:2,4:3", () => t.map((r) => r.line + ":" + r.drawn).join(","));

// 6. the survey card
page.set({ lines: LINES });
const info = page.committedPatternInfo();
check("6. the survey card counts three lines and a spacing of 20 m - not four lines and 13.3 m",
      () => info && info.count === 3 && Math.abs(info.spacing - 20) < 0.01 && Math.abs(info.width - 40) < 0.01,
      () => info && ("count " + info.count + ", spacing " + info.spacing.toFixed(2) + " m, width " + info.width.toFixed(1) + " m"));

// 7. the activity
page.set({ lines: LINES, run: 2, S: { run: "running", behavior: "survey", status: {} }, asv: P(60, 20), turns: [] });
const act = page.currentActivity();
check("7. on the second part of the cut line the activity says line 2 of 3, part 2 of 2",
      () => /on coverage line 2 of 3 \(part 2 of 2\)/.test(act.detail), () => act.detail);

// 8. wiring the grab cannot reach
// (render()'s committed-lines block itself - the last lines.forEach before the survey labels: it was the 3000 characters
//  before drawBoundary, which moved under the marks and the plan on 2026-11-30)
const LBEND = H.indexOf("drawSurveyLabels(toScreen);");
const draw = H.slice(H.lastIndexOf("mission.lines.forEach((L,i)=>{", LBEND), LBEND);
// (the line tip's sentence is `text` since the tip also speaks on a transit, and that sentence names the line the
//  transit leads to the same way)
check("8. the chart's labels, the turn table, the line tip and the transit's, the held-survey bar and the resume notes all "
      + "speak drawn lines, and nothing in the page shadows lineNo",
      () => /ctx\.fillText\("L"\+lineNo\(i\)/.test(draw) && /const no=n=>n>=1\?lineNo\(n-1\):n;/.test(H)
            && /text="line "\+lineNo\(runLineIdx\)\+linePartTxt\(runLineIdx\)/.test(H)
            && /"transit to line " \+ lineNo\(t\.line\) \+ linePartTxt\(t\.line\)/.test(H)
            && /", on line " \+ lineNo\(g\.mark\.line\)/.test(H) && /down line " \+ lineNo\(pauseMark\.line\)/.test(H)
            && !/\b(const|let|var)\s+(lineNo|lineCount|drawnLines)\b/.test(H),
      () => "shadowing declarations: " + ((H.match(/\b(const|let|var)\s+(lineNo|lineCount|drawnLines)\b/g) || []).join(", ") || "none"));

// 9. THE KEY IS KEPT WHILE THE LINES ARE THE SAME (2026-11-28, "It seems locked up and is not answering commands"):
// lineNo is asked once for every line a render labels and every row of the LINES table, and with the key rebuilt on
// every ask his largest area's 359 lines cost 109 ms a render. Counted by the key's own work - toFixed, four a line -
// so asking again builds nothing; and a line changed IN PLACE (an end dragged, a survey reassigned) is seen on the
// very next ask: a stale key would number lines the operator no longer has. PROVEN BY MUTATION (sidecar mutants, each killed): the
// key always rebuilt; the compare blind to the survey, to b.lon, to a.lat; the key kept by the count alone.
{
  const lines = LINES.map(l => ({ a: { ...l.a }, b: { ...l.b } }));
  page.set({ lines: [LINES[0]] }); page.lineNo(0);                 // another set first, so the next ask must build
  page.set({ lines });
  const tf = Number.prototype.toFixed; let n = 0;
  Number.prototype.toFixed = function (...a) { n++; return tf.apply(this, a); };
  const ask = () => [0, 1, 2, 3].map(page.lineNo).join(",");
  let first, firstN, againN, moved, movedN, movedAgainN, back, sv, svN; const one = [];
  try {
    n = 0; first = ask(); firstN = n;                              // built once, for all four asks
    n = 0; ask(); againN = n;                                      // the same lines: built no more
    lines[2].a.lat += 0.0001; lines[2].b.lat += 0.0001;            // the cut line's second part dragged 11 m north
    n = 0; moved = ask(); movedN = n;                              // seen at once: it is a line of its own
    n = 0; ask(); movedAgainN = n;
    lines[2].a.lat -= 0.0001; lines[2].b.lat -= 0.0001; back = ask();
    for (const [end, c] of [["a", "lat"], ["a", "lon"], ["b", "lat"], ["b", "lon"]]) {   // each number alone, in place
      lines[2][end][c] += 0.00001; n = 0; ask(); const built = n; n = 0; ask(); one.push(end + "." + c + " " + built + "/" + n);
    }
    lines[2].sv = "S2"; n = 0; sv = ask(); svN = n;                // reassigned to another survey, in place
  } finally { Number.prototype.toFixed = tf; }
  check("9. the line-set key is built once for every ask of the same lines, and a line changed in place - an end "
        + "dragged off the line, any one of its four numbers moved, a part reassigned to another survey - is seen on "
        + "the very next ask",
        () => first === "1,2,2,3" && firstN === 16 && againN === 0 && moved === "1,2,3,4" && movedN === 16
              && movedAgainN === 0 && back === "1,2,2,3" && one.every(s => / 16\/0$/.test(s)) && one.length === 4
              && sv === "1,2,3,4" && svN === 16,
        () => "toFixed calls: first " + firstN + ", again " + againN + ", after the drag " + movedN + " then " + movedAgainN
              + ", one number moved (built/again) " + one.join(", ") + ", after the reassign " + svN
              + "; numbers " + [first, moved, back, sv].join(" / "));
}

// 10. THE LINE TIP'S TIME IS IN SECONDS (2026-11-29). Hovering the line being run shows the time to its end. The
// distance is METERS and the vessel's frame carries her speed over the ground in KNOTS, and the tip divided the one by
// the other: under way it read 1000 m at 7.0 kn as 2m 23s - meters per knot, about half - where she needs 4m 38s
// (278 s). Stopped, on the plan's survey speed in m/s, it was right, which is how it stood so long. DRIVEN: the page's
// own lineEndEta, and its own updateLineTip over the cut line's second part with 1000 m of it left to run, so the whole
// sentence is read - the drawn line's number and its part with the time. The plan here is 4 kn on a coverage line and a
// speed no boat makes on every other role, so WHICH role's speed the tip asks for is read too; and under way at exactly
// the plan's speed the tip must read the time it reads stopped, whatever the units are called.
// PROVEN BY MUTATION (sidecar mutants, each killed by this check): the knots not converted - in lineEndEta, and with the old
// arithmetic written back into the tip beside it; the plan's m/s converted a second time; the two speeds swapped; the
// plan asked of the transit role; the tip's words going by a test of their own; the 0.3 kn floor gone; a speed of
// nothing divided by; the tip shown on a line she is not running.
{
  const KN = 0.514444, tip = els["#lineTip"];
  const LONG = [LINES[0], LINES[1], { a: P(120, 20), b: P(-1200, 20) }];    // line 2's second part, run on west
  const boat = { ...P(-200, 20), hdg: 270 };                                 // 1000 m short of its west end
  const say = (sogKn, hover) => {
    world.hover = hover; tip.textContent = ""; tip.style = {};
    page.set({ lines: LONG, run: 2, asv: boat, S: { run: "running", behavior: "survey", status: { sog_kn: sogKn } } });
    page.updateLineTip({ clientX: 50, clientY: 60 });
    return tip.style.display === "block" ? tip.textContent : "(hidden)";
  };
  let moving, atPlan, stopped, creeping, other, eta7, eta0, none, err = null;
  world.planMs = (role) => (role === "survey" ? 4 * KN : 99);
  try {
    moving = say(7.0, 2); atPlan = say(4.0, 2); stopped = say(0, 2); creeping = say(0.2, 2);
    other = say(7.0, 0);                                                     // the pointer on line 1, she on line 2
    eta7 = page.lineEndEta(1000, 7, 4 * KN); eta0 = page.lineEndEta(1000, 0, 2);
    none = [page.lineEndEta(1000, 0, 0), page.lineEndEta(1000, 0, NaN)];     // no plan speed either: 0 s, not a division
  } catch (e) { err = e; }                                                   // reported by the check, not the crash guard
  finally { world.planMs = null; world.hover = -1; page.set({ lines: LINES, run: -1, asv: null, S: {} }); }
  check("10. the line tip's time to the end of the line is in SECONDS: 1000 m at 7.0 kn over the ground reads 4m 38s "
        + "(278 s), not the 2m 23s of meters divided by knots; under way at the plan's own speed it reads the time it "
        + "reads stopped; stopped, or not making way, it is the plan's SURVEY speed's time and says so; no speed at "
        + "all is 0 s, never a division; the sentence names the drawn line and its part; and it shows on the line "
        + "being run alone",
        () => { if (err) throw err;
                return moving === "line 2 (part 2 of 2) end · ~4m 38s · 1000 m @ 7.0 kn"
                    && atPlan === "line 2 (part 2 of 2) end · ~8m 06s · 1000 m @ 4.0 kn"
                    && stopped === "line 2 (part 2 of 2) end · ~8m 06s · 1000 m (plan spd)" && creeping === stopped
                    && other === "(hidden)"
                    && eta7.live === true && Math.abs(eta7.sec - 1000 / (7 * KN)) < 1e-9 && Math.round(eta7.sec) === 278
                    && eta0.live === false && eta0.sec === 500
                    && none.every(x => x.live === false && x.sec === 0); },
        () => "7.0 kn: '" + moving + "'; 4.0 kn, the plan's: '" + atPlan + "'; stopped: '" + stopped + "'; 0.2 kn: '"
              + creeping + "'; pointer on line 1: " + other + "; lineEndEta 1000 m at 7 kn " + eta7.sec.toFixed(1)
              + " s, stopped at 2 m/s " + eta0.sec + " s, no speed " + none.map(x => x.sec).join(" / ") + " s");
}

// -- EVERY "line N" GOES THROUGH lineNo() ------------------------------------------------
// ⚠⚠ THE FIXTURE ABOVE IS WHY THIS MATTERS: four segments map to lineNo 1,2,2,3, because
// the keep-outs cut the second drawn line in two. A raw `k + 1` calls those last two segments
// 3 and 4 - numbers that are on no chart the operator is looking at. On a plan with no clipped
// line the two agree exactly, which is why it went unnoticed for so long.
{
  const H = require("fs").readFileSync(
    process.env.ASV_HTML || require("path").join(__dirname, "..", "static", "asv.html"), "utf8");
  const code = H.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
  // ⚠⚠ NO LOOKAHEAD, AND THE COUNT IS EXACT. The first cut of this carried a `(?! *:)`
  // that excluded the TERNARY form - which is precisely the SESSION LOG site
  // (`g.mark ? g.mark.line + 1 : null`), the one an episode is reconstructed from. And it
  // asked for `>= 3` against FOUR real sites, so reverting one still satisfied it. The
  // mutation that put the log back SURVIVED both. A threshold below the true count cannot
  // see a single regression.
  const raw = (code.match(/g\.mark\.line \+ 1/g) || []);
  const viaHelper = (code.match(/lineNo\(g\.mark\.line\)/g) || []).length;
  // the held bar (1727) plus resumeHeldSurvey's note, banner and session log - and, since 2026-09-25,
  // the AIS return's own record (aisReturnTick)
  const logSite = /line: g\.mark \? lineNo\(g\.mark\.line\) : null/.test(code);
  check("every 'line N' the HELD resume states goes through lineNo(), like the pause resume "
        + "beside it",
        // 5, then 8 (2026-09-27): the way round's three refusals in aisAroundPlan name the line the same way;
        // then 10 (2026-11-07): the charted walk past the line's end refuses twice more - beyond the survey's last
        // line, and nothing clear on the rest of the line, the turn and the next line; then 12 (2026-12-16): the charted
        // hold's own way on names the line it picks up on, in its note and in its record
        () => raw.length === 0 && viaHelper === 12 && logSite,
        () => raw.length
                ? raw.length + " raw segment-index conversion(s) left: " + raw.join(", ")
                  + " - the note, the banner and the session log each name a line the chart "
                  + "does not have"
                : viaHelper + " site(s) through lineNo (the held bar, the note, "
                  + "banner and session log of the held resume, the AIS return's record, the way round's five refusals, and the charted hold's own way on, twice); the log names the drawn "
                  + "line: " + logSite);
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
