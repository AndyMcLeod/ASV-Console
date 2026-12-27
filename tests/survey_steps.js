// tests/survey_steps.js - the Survey card's steps strip: where a survey stands in its six steps, and the one step to
// take next.
//
// The operator, 2026-12-25: "Sequence of user selection is unclear and spread across too many cards and browsers."
// Step 4 of the review of bounded survey planning: a strip at the top of the Survey tab, worked out from how things
// stand as the Tiles card's is - Area, Lines, Limits, Punch Out, Add to plan, then Upload and Start or Tile - with the
// next step in a sentence and one button.
//
// DRIVEN: static/js/surveysteps.js directly; then the page's own surveyStepsNow, renderSurveySteps and surveyStepAct in
// a world of their own. What the world stands in for is what those functions only read or call: the pattern, the
// punch, the plan's surveys and their progress, the console's state, the command bar's Upload and Start, and the
// page's Draw, Punch Out, Add to plan, Upload and Start themselves.
//
//   1-1f    the step to take now, through a survey from an empty card to her under way
//   2-2d    a punch at work, a chart that was not read, Add to plan refused, an edit, an area too large for one tank
//   3-3e    the six steps' states and labels, and the note on the survey speed while she is under way (3e)
//   4-4f    the page: how she stands for the strip (surveyStepsNow)
//   5-5e    the page: the strip written, what its button presses, and the note under Survey kn (5e)
//   6       the words, one exact list
// ASV_APP points this at a SIDECAR copy of the tree for a mutation run, and ASV_HTML at a sidecar of the page alone.
//
// NOTE: the page's script is <script type="module">, which runs STRICT; the page functions are evaluated strict here.
"use strict";

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 4).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
let __finished = false;
process.on("beforeExit", () => {
  if (__finished) return;
  console.log("  FAIL 0. the suite stopped before finishing - something waited on an answer it was never given");
  console.log("\n1 CHECK(S) FAILED (stopped before finishing)");
  process.exitCode = 1;
});

const fs = require("fs");
const path = require("path");
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const ASV_HTML = process.env.ASV_HTML || path.join(APP, "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const M = require(path.join(APP, "static", "js", "surveysteps.js"));

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? cond() : cond);
        note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + String(note).slice(0, 900) + "]" : ""));
  if (!ok) fails++;
}
function grab(name) {
  const start = H.search(new RegExp("(async )?function " + name + "\\("));
  if (start < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = H.indexOf("{", H.indexOf(")", start)), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
const J = JSON.stringify;

// ── the module ────────────────────────────────────────────────────────────────────────────────────────────────────
// A card as it stands with nothing on it; each case changes what it is about.
const base = (o) => Object.assign({ kind: "pattern", area: { closed: false }, pat: { a: false, b: false }, drawing: "",
  lines: null, punchBusy: false, punched: false, runs: 0, note: "", refused: "", editing: "", need: "", surveys: 0,
  left: 0, done: 0, of: 0, tiles: 0, run: "idle", aboard: false, inCharge: true, uploadOff: "", startOff: "" }, o || {});
const now = (o) => M.surveyStepNow(base(o));
const brief = (n) => [n.step, n.state, n.act || "", n.button || "", n.off || ""].join("|");
const drawn = (o) => Object.assign({ pat: { a: true, b: true }, lines: 22 }, o || {});
const inPlan = (o) => Object.assign({ surveys: 1, left: 1, done: 0, of: 22 }, o || {});

console.log("\nThe step to take now, through a survey:");
check("1. AN EMPTY CARD ON PATTERN offers Draw the lines; ON BOUNDED with no area, Draw the area; with the area closed "
      + "and no lines on it, Lay the lines",
      () => brief(now()) === "lines|now|draw|Draw the lines|"
         && brief(now({ kind: "bounded" })) === "area|now|draw|Draw the area|"
         && brief(now({ kind: "bounded", area: { closed: true } })) === "lines|now|seed|Lay the lines|",
      () => [brief(now()), brief(now({ kind: "bounded" })), brief(now({ kind: "bounded", area: { closed: true } }))].join("  "));
check("1b. A DRAWING IN PROGRESS says the click it waits for and offers nothing to press: the area's corners, the "
      + "lines' start corner, then the opposite corner - and this with surveys already in the plan, since the "
      + "operator is making another",
      () => brief(now({ kind: "bounded", drawing: "bound" })) === "area|busy|||"
         && brief(now({ drawing: "survey" })) === "lines|busy|||" && /\(A\)/.test(now({ drawing: "survey" }).say)
         && brief(now({ drawing: "survey", pat: { a: true, b: false } })) === "lines|busy|||"
         && /\(B\)/.test(now({ pat: { a: true, b: false } }).say)
         && brief(now(inPlan({ drawing: "survey" }))) === "lines|busy|||"
         && brief(now(inPlan({ pat: { a: true, b: false } }))) === "lines|busy|||",
      () => [now({ kind: "bounded", drawing: "bound" }).say, now({ drawing: "survey" }).say, now({ pat: { a: true } }).say].join(" / "));
check("1c. LINES ON THE CARD AND NO PUNCH: Punch Out is the step, and the sentence counts the lines (one line, many, "
      + "or none counted)",
      () => brief(now(drawn())) === "punch|now|punch|Punch Out|" && /^22 lines are drawn\. /.test(now(drawn()).say)
         && /^1 line is drawn\. /.test(now(drawn({ lines: 1 })).say) && /^The lines are drawn\. /.test(now(drawn({ lines: null })).say),
      () => now(drawn()).say);
check("1d. PUNCHED: Add to plan is the step, and the sentence counts the runs; with surveys in the plan already the "
      + "card's pattern still comes first",
      () => brief(now(drawn({ punched: true, runs: 24 }))) === "add|now|add|Add to plan|"
         && /^Punch Out is done: 24 runs\. /.test(now(drawn({ punched: true, runs: 24 })).say)
         && /^Punch Out is done: 1 run\. /.test(now(drawn({ punched: true, runs: 1 })).say)
         && /^Punch Out is done\. /.test(now(drawn({ punched: true })).say)
         && brief(now(inPlan(drawn({ punched: true, runs: 3 })))) === "add|now|add|Add to plan|",
      () => now(drawn({ punched: true, runs: 24 })).say);
check("1e. IN THE PLAN, NOTHING ON THE CARD: Upload, with why it cannot be pressed where it cannot; ABOARD: Start, "
      + "the same; the sentence counts the surveys and those still to run",
      () => brief(now(inPlan())) === "send|now|upload|Upload|"
         && brief(now(inPlan({ uploadOff: "ARM before uploading a plan" }))) === "send|now|upload|Upload|ARM before uploading a plan"
         && brief(now(inPlan({ aboard: true }))) === "send|now|start|Start|"
         && brief(now(inPlan({ aboard: true, startOff: "ARM before starting her" }))) === "send|now|start|Start|ARM before starting her"
         && /^1 survey is in the plan\. Upload /.test(now(inPlan()).say)
         && /^3 surveys are in the plan, 2 still to run\. Upload /.test(now(inPlan({ surveys: 3, left: 2 })).say)
         && /^3 surveys are in the plan\. Upload /.test(now(inPlan({ surveys: 3, left: 3 })).say),
      () => now(inPlan({ surveys: 3, left: 2 })).say);
check("1f. UNDER WAY ON THE SURVEY says so with the lines run and offers nothing; PAUSED offers Resume; under way on "
      + "SOMETHING ELSE says the plan waits; EVERY SURVEY RUN says so and offers nothing, aboard or not",
      () => brief(now(inPlan({ run: "running", done: 4 }))) === "send|busy|||"
         && now(inPlan({ run: "running", done: 4 })).say === "She is under way on the survey, 4 of 22 lines run."
         && now(inPlan({ run: "running", of: 0 })).say === "She is under way on the survey."
         && brief(now(inPlan({ run: "paused", done: 4, startOff: "x" }))) === "send|now|start|Resume|x"
         && brief(now(inPlan({ run: "busy" }))) === "send|blocked|||"
         && brief(now(inPlan({ left: 0, done: 22 }))) === "send|done|||"
         && brief(now(inPlan({ left: 0, done: 22, aboard: true }))) === "send|done|||"
         // (under way comes before "every survey run": on her last line the count may already read whole)
         && brief(now(inPlan({ left: 0, run: "running" }))) === "send|busy|||",
      () => [now(inPlan({ run: "paused", done: 4 })).say, now(inPlan({ run: "busy" })).say, now(inPlan({ left: 0 })).say].join(" / "));

console.log("\nWhat stands in the way:");
check("2. PUNCH OUT AT WORK comes before everything: nothing to press, whatever else stands",
      () => brief(now(drawn({ punchBusy: true }))) === "punch|busy|||"
         && brief(now(drawn({ punchBusy: true, punched: true, need: "too large", refused: "x" }))) === "punch|busy|||"
         && brief(now(inPlan({ punchBusy: true }))) === "punch|busy|||");
check("2b. A PUNCH WHOSE CHART WAS NOT READ is said in its own words, blocked, with Punch Out again; a punch THROWN "
      + "AWAY (refused with none standing) says Punch Out again too",
      () => brief(now(drawn({ note: "Punch Out: the chart could not be read over the survey" }))) === "punch|blocked|punch|Punch Out again|"
         && now(drawn({ note: "Punch Out: the chart could not be read over the survey.  " })).say === "Punch Out: the chart could not be read over the survey."
         && brief(now(drawn({ refused: "the punch was thrown away" }))) === "punch|blocked|punch|Punch Out|"
         && now(drawn({ refused: "the punch was thrown away" })).say === "Add to plan is refused: the punch was thrown away. Punch Out again.",
      () => now(drawn({ refused: "the punch was thrown away" })).say);
check("2c. ADD TO PLAN REFUSED OVER A STANDING PUNCH is blocked with NO button - the note under Add to plan has the "
      + "ways on - and names why",
      () => brief(now(drawn({ punched: true, runs: 9, refused: "a turn she cannot fly." }))) === "add|blocked|||"
         && now(drawn({ punched: true, refused: "a turn she cannot fly." })).say
            === "Add to plan is refused: a turn she cannot fly. The note under the button says what fixes it.");
check("2d. THE EDIT OF A SURVEY: the button and the sentence name it (Update S2), not Add to plan",
      () => brief(now(drawn({ punched: true, runs: 2, editing: "S2" }))) === "add|now|add|Update S2|"
         && / Update S2 replaces that survey with this pattern\.$/.test(now(drawn({ punched: true, runs: 2, editing: "S2" })).say));
check("2e. AN AREA TOO LARGE FOR ONE TANK comes before Punch Out and before Add to plan: Tile the area, in the "
      + "sentence the page reckoned; and AN AREA CUT INTO TILES sends the operator to the Tiles card, before Upload",
      () => brief(now(drawn({ need: "It takes about 3 tanks." }))) === "send|now|tile|Tile the area|"
         && now(drawn({ need: "It takes about 3 tanks." })).say === "It takes about 3 tanks."
         && brief(now(drawn({ need: "n", punched: true, runs: 4 }))) === "send|now|tile|Tile the area|"
         && brief(now(inPlan({ tiles: 9 }))) === "send|now|tiles|Open the Tiles card|"
         && /^The area is cut into 9 tiles\. /.test(now(inPlan({ tiles: 9 })).say)
         && /^The area is cut into 1 tile\. /.test(now(inPlan({ tiles: 1 })).say)
         && brief(now(inPlan({ tiles: 9, run: "running" }))) === "send|now|tiles|Open the Tiles card|"
         // (tiles listed with nothing in the plan yet: the card's own first step, not the Tiles card)
         && brief(now({ tiles: 9 })) === "lines|now|draw|Draw the lines|");

console.log("\nThe six steps:");
const states = (o) => M.surveySteps(base(o)).steps.map((s) => s.state).join(",");
const labels = (o) => M.surveySteps(base(o)).steps.map((s) => s.n + " " + s.label).join(",");
check("3. SIX STEPS IN THE ORDER WORKED, numbered 1 to 6: Area, Lines, Limits, Punch Out, Add to plan, Upload",
      () => J(M.SURVEY_STEPS) === J(["area", "lines", "limits", "punch", "add", "send"])
         && labels() === "1 Area,2 Lines,3 Limits,4 Punch Out,5 Add to plan,6 Upload"
         && J(M.surveySteps(base()).now) === J(now()),
      () => labels());
check("3b. THE STATES THROUGH A SURVEY: one step at most is the step to take, those behind it done, those ahead todo",
      () => states() === "done,now,todo,todo,todo,todo"
         && states({ kind: "bounded" }) === "now,todo,todo,todo,todo,todo"
         && states({ kind: "bounded", area: { closed: true } }) === "done,now,todo,todo,todo,todo"
         && states({ drawing: "survey" }) === "done,busy,todo,todo,todo,todo"
         && states(drawn()) === "done,done,done,now,todo,todo"
         && states(drawn({ punchBusy: true })) === "done,done,done,busy,todo,todo"
         && states(drawn({ punched: true })) === "done,done,done,done,now,todo"
         && states(drawn({ punched: true, refused: "x" })) === "done,done,done,done,blocked,todo"
         && states(inPlan()) === "done,done,done,done,done,now"
         && states(inPlan({ run: "running" })) === "done,done,done,done,done,busy"
         && states(inPlan({ left: 0 })) === "done,done,done,done,done,done",
      () => [states(), states(drawn()), states(drawn({ punched: true })), states(inPlan())].join("  "));
check("3c. A STEP BEHIND THE ONE TO TAKE IS DONE ONLY WHERE ITS OWN WORK STANDS: an area too large sends the operator "
      + "to Tile with Punch Out and Add to plan still todo; a bounded card with lines counts its area done; a new "
      + "drawing over a plan starts the steps again; and the last step is named for what sends the survey",
      () => states(drawn({ need: "n" })) === "done,done,done,todo,todo,now"
         && states(drawn({ need: "n", punched: true })) === "done,done,done,done,todo,now"
         && states(drawn({ kind: "bounded" })) === "done,done,done,now,todo,todo"
         && states(inPlan({ drawing: "survey" })) === "done,busy,todo,todo,todo,todo"
         && states(inPlan({ kind: "bounded", drawing: "bound" })) === "busy,todo,todo,todo,todo,todo"
         // (Bounded with no area and the lines' drawing armed: the area is not done because another step is the one to take)
         && states({ kind: "bounded", drawing: "survey" }) === "todo,busy,todo,todo,todo,todo"
         && /,6 Tile$/.test(labels(drawn({ need: "n" }))) && /,6 Tile$/.test(labels(inPlan({ tiles: 2 })))
         && /,6 Start$/.test(labels(inPlan({ aboard: true }))) && /,6 Start$/.test(labels(inPlan({ run: "paused" })))
         && /,6 Under way$/.test(labels(inPlan({ run: "running" }))) && /,6 Upload$/.test(labels(inPlan({ run: "busy" })))
         && /,6 Upload$/.test(labels(drawn({ punchBusy: true })))
         && /,5 Update S2,/.test(labels(drawn({ editing: "S2" }))) && /,5 Add to plan,/.test(labels(inPlan({ editing: "S2" }))),
      () => [states(drawn({ need: "n" })), labels(drawn({ need: "n" }))].join("  "));
check("3d. cardHolds: lines on the card (both corners) are a pattern; one corner down, or a drawing armed, is an empty "
      + "card whatever the plan holds; otherwise the plan where it has a survey",
      () => J([{ pat: { a: 1, b: 1 }, surveys: 2 }, { pat: { a: 1 }, surveys: 2 }, { drawing: "survey", surveys: 2 }, { surveys: 2 },
               { surveys: 0 }, null].map(M.cardHolds)) === J(["pattern", "empty", "empty", "plan", "empty", "empty"]));

// SURVEY KN ON THE CARD IS LIVE (2026-12-27): it is the plan's one survey speed, so a speed chosen for the survey being
// planned is ordered on the lines she is running too. The card says so exactly while that is true.
const noteFor = (o) => M.surveySteps(base(o)).speedNote;
check("3e. THE NOTE ON THE SURVEY SPEED: said while she is under way on the survey, whatever the card holds - a new "
      + "pattern being planned most of all - and in the tab in charge only; nothing at rest, paused, aboard and not "
      + "started, or under way on something else",
      () => [inPlan({ run: "running" }), drawn({ run: "running" }), drawn({ run: "running", punched: true }), { run: "running", drawing: "survey" }]
              .every((o) => /^She is under way: /.test(noteFor(o)) && noteFor(Object.assign({}, o, { inCharge: false })) === "")
         && ["idle", "paused", "busy", undefined].every((run) => noteFor(inPlan({ run })) === "" && noteFor(drawn({ run })) === "")
         && noteFor(inPlan({ aboard: true })) === "" && M.surveySpeedSay(null) === "" && M.surveySpeedSay({ run: "running" }) === "",
      () => noteFor(drawn({ run: "running" })));

// ── the page ──────────────────────────────────────────────────────────────────────────────────────────────────────
console.log("\nThe page: how she stands for the strip:");
/** A world for the page's own functions: what they read is `w`, changed between calls; what they call is recorded. */
function world(over) {
  const w = Object.assign({
    S: { status: {}, run: "idle", plan_uploaded: false, behavior: "", armed: true, estop: false },
    planIntent: null, mission: { surveys: [] }, pat: { A: null, B: null }, patClip: null, punchBusy: false,
    surveyBounded: false, mode: "pan", editingSv: null, tileNeeded: null, tiles: 0, closed: false, note: null,
    refusal: null, progress: {}, upDisabled: false, upTitle: "", goDisabled: false, count: 22, areaLines: 7,
    UIROLE: "main", missionLoaded: true, inCharge: true, calls: [],
  }, over || {});
  const els = {};
  const el = (sel) => els[sel] || (els[sel] = { style: { display: "" }, dataset: {}, className: "", textContent: "", disabled: false,
    click() { w.calls.push("click " + sel); } });
  const $ = (sel) => {
    if (sel === "#b_upload") return { disabled: w.upDisabled, title: w.upTitle };
    if (sel === "#b_start") return { disabled: w.goDisabled, title: "" };
    return el(sel);
  };
  const names = ["S", "planIntent", "mission", "pat", "patClip", "punchBusy", "surveyBounded", "mode", "editingSv", "tileNeeded",
                 "UIROLE", "missionLoaded"];
  const src = names.map((n) => "let " + n + " = w." + n + ";").join("\n") + "\nlet _svStepsKey = null;\n"
    + grab("surveyStepsNow") + "\n" + grab("renderSurveySteps") + "\n" + grab("surveyStepAct") + "\n" + grab("tipBody")
    + "\nreturn { now: () => { " + names.map((n) => n + " = w." + n + ";").join(" ") + " return surveyStepsNow(); },"
    + " render: () => { " + names.map((n) => n + " = w." + n + ";").join(" ") + " return renderSurveySteps(); },"
    + " act: surveyStepAct, forget: () => { _svStepsKey = null; } };";
  const api = new Function("w", "$", "surveySteps", "surveyProgress", "surveyById", "currentPattern", "punchRefusal",
    "boundaryActive", "patSourceLines", "punchOwnNote", "tileListRows", "pathDraw", "seedPatternFromBoundary",
    "updatePatReadout", "render", "tileAreaAsked", "setTilesCard", "doUpload", "startRun", "punchNow", "commitPattern", "supervising", src)(
    w, $, M.surveySteps,
    (id) => w.progress[id] || { done: 0, of: 0, any: false },
    (id) => w.mission.surveys.find((s) => s.id === id) || null,
    () => ({ count: w.count }), () => w.refusal, () => w.closed, () => new Array(w.areaLines).fill(0), () => w.note,
    () => new Array(w.tiles).fill(0),
    (c) => w.calls.push("pathDraw " + c), () => w.calls.push("seed"), () => w.calls.push("readout"), () => w.calls.push("render"),
    () => w.calls.push("tile"), (on) => w.calls.push("tilesCard " + on),
    (o) => w.calls.push("upload " + J(o)), (o) => w.calls.push("start " + J(o === undefined ? null : o)),
    // (the card's own buttons are pressed, never these: a step taken past its button skips that button's checks)
    () => w.calls.push("punchNow"), () => w.calls.push("commitPattern"), () => w.inCharge);
  return { w, api, el };
}
const surveyPlan = { surveys: [{ id: "a", no: 1 }, { id: "b", no: 2 }] };
const prog = { a: { done: 5, of: 5, any: true }, b: { done: 2, of: 6, any: true } };

check("4. THE CARD AS IT STANDS: Pattern or Bounded, the area closed, the corners down, what the chart draws for the "
      + "card, the lines counted (a bounded area's own lines, else the pattern's), the punch and its runs",
      () => {
        const A = world().api.now();
        const B = world({ pat: { A: {}, B: {} }, mode: "survey" }).api.now();
        const C = world({ surveyBounded: true, closed: true, pat: { A: {}, B: {} }, mode: "bound", patClip: [1, 2, 3] }).api.now();
        const D = world({ pat: { A: {}, B: null }, punchBusy: true }).api.now();
        return J([A.kind, A.area, A.pat, A.drawing, A.lines, A.punched, A.runs, A.punchBusy]) === J(["pattern", { closed: false }, { a: false, b: false }, "", null, false, 0, false])
          && J([B.pat, B.drawing, B.lines]) === J([{ a: true, b: true }, "survey", 22])
          && J([C.kind, C.area, C.drawing, C.lines, C.punched, C.runs]) === J(["bounded", { closed: true }, "bound", 7, true, 3])
          && J([D.pat, D.lines, D.punchBusy]) === J([{ a: true, b: false }, null, true]);
      });
check("4b. THE PLAN: its surveys, those not wholly run, and the lines run of the lines there are; a survey with no "
      + "lines counts as still to run; the tiles listed",
      () => {
        const A = world({ mission: surveyPlan, progress: prog, tiles: 4 }).api.now();
        const B = world({ mission: { surveys: [{ id: "z", no: 1 }] } }).api.now();
        return J([A.surveys, A.left, A.done, A.of, A.tiles]) === J([2, 1, 7, 11, 4]) && J([B.surveys, B.left, B.of]) === J([1, 1, 0]);
      });
const runOf = (S, intent) => { const n = world({ S: Object.assign({ status: {}, run: "idle", plan_uploaded: true, behavior: "", armed: true }, S),
  planIntent: intent === undefined ? { kind: "survey" } : intent }).api.now(); return n.run + (n.aboard ? "+aboard" : ""); };
check("4c. HOW SHE STANDS: the survey plan aboard and she at rest is ABOARD; moving on it, or held on it (the guard's "
      + "hold, an End wait), is running; paused on it is paused; moving on anything else is busy; station-keeping at "
      + "the end of another way with the survey plan staged is at rest and aboard",
      () => runOf({}) === "idle+aboard"
         && runOf({ run: "running", behavior: "survey" }) === "running"
         && runOf({ run: "running", behavior: "survey", status: { holding: true } }) === "running"
         && runOf({ run: "paused", behavior: "survey" }) === "paused"
         && runOf({ run: "running", behavior: "rth", status: { holding: true } }) === "idle+aboard",
      () => [runOf({}), runOf({ run: "running", behavior: "survey" }), runOf({ run: "running", behavior: "rth", status: { holding: true } })].join(" "));
check("4d. ... AND THE SURVEY PLAN IS ABOARD ONLY WHERE THIS PAGE'S LAST ROUTE COMMAND WAS AN UPLOAD AND THE CONSOLE "
      + "HOLDS A PLAN: after a Go-To or an RTH, or with nothing uploaded, she is not aboard, moving she is busy, and "
      + "paused on that other plan she is at rest",
      () => runOf({}, { kind: "goto" }) === "idle" && runOf({}, null) === "idle" && runOf({ plan_uploaded: false }) === "idle"
         && runOf({ run: "running", behavior: "goto" }, { kind: "goto" }) === "busy"
         && runOf({ run: "running", behavior: "rth" }, { kind: "rth" }) === "busy"
         && runOf({ run: "running", behavior: "survey", plan_uploaded: false }) === "busy"
         && runOf({ run: "paused" }, { kind: "goto" }) === "idle",
      () => [runOf({}, { kind: "goto" }), runOf({ run: "running", behavior: "goto" }, { kind: "goto" }), runOf({ run: "paused" }, { kind: "goto" })].join(" "));
check("4e. WHY A BUTTON IS OFF, AND THE REST: Upload's own title without its manual pointer (or a plain line where it "
      + "has none); Start's reason - disarmed, E-STOP, or not ready; the refusal's short words; the chart-not-read "
      + "note only with no punch standing; the survey being edited by its number; the area too large in its sentence",
      () => {
        const A = world({ upDisabled: true, upTitle: "ARM before uploading a plan.\nMore: Operations manual 11.2 The sequence", goDisabled: true,
                          S: { status: {}, run: "idle", armed: false } }).api.now();
        const B = world({ upDisabled: true, goDisabled: true, S: { status: {}, run: "idle", armed: true, estop: true } }).api.now();
        const C = world({ goDisabled: true }).api.now();
        const D = world({ refusal: { short: "a turn she cannot fly", text: "long" }, note: "not read", editingSv: "b", mission: surveyPlan,
                          tileNeeded: { say: "It takes 3 tanks." } }).api.now();
        const E = world({ note: "not read", patClip: [1] }).api.now();
        const F = world({ editingSv: "gone", mission: surveyPlan }).api.now();
        return J([A.uploadOff, A.startOff]) === J(["ARM before uploading a plan", "ARM before starting her"])
          && J([B.uploadOff, B.startOff]) === J(["Upload is not available", "E-STOP is set: clear it first"])
          && J([C.uploadOff, C.startOff]) === J(["", "Start is not available yet"])
          && J([D.refused, D.note, D.editing, D.need]) === J(["a turn she cannot fly", "not read", "S2", "It takes 3 tanks."])
          && E.note === "" && F.editing === "" && world().api.now().startOff === "";
      });

check("4f. WHETHER THIS TAB COMMANDS HER is the page's own answer (supervising), asked each time",
      () => { const W = world(); const a = W.api.now().inCharge; W.w.inCharge = false; return a === true && W.api.now().inCharge === false; });

console.log("\nThe page: the strip, and what its button presses:");
check("5. THE STRIP IS WRITTEN from what the module says: each step's chip with its number, its label and its state "
      + "(a tick on a step done, a warning sign on one blocked), the sentence, the button with its act, and why it is "
      + "off - shown only where there is one",
      () => {
        const W = world({ mission: surveyPlan, progress: prog, upDisabled: true, upTitle: "ARM before uploading a plan" });
        W.api.render();
        const chips = M.SURVEY_STEPS.map((k) => W.el("#sv_chip_" + k)).map((e) => e.className + ":" + e.textContent).join(",");
        const go = W.el("#sv_step_go"), off = W.el("#sv_step_off");
        const one = chips === "svstep done:✓ 1 Area,svstep done:✓ 2 Lines,svstep done:✓ 3 Limits,svstep done:✓ 4 Punch Out,svstep done:✓ 5 Add to plan,svstep now:6 Upload"
          && /^2 surveys are in the plan, 1 still to run\./.test(W.el("#sv_step_say").textContent)
          && go.textContent === "Upload" && go.dataset.act === "upload" && go.disabled === true && go.style.display === ""
          && off.style.display === "" && off.textContent === "Not now: ARM before uploading a plan.";
        W.w.upDisabled = false; W.api.render();
        const two = go.disabled === false && off.style.display === "none" && off.textContent === "";
        W.w.pat = { A: {}, B: {} }; W.w.patClip = [1]; W.w.refusal = { short: "a turn she cannot fly" }; W.api.render();
        const three = W.el("#sv_chip_add").textContent === "⚠ 5 Add to plan" && W.el("#sv_chip_add").className === "svstep blocked"
          && go.style.display === "none" && go.dataset.act === "";
        return one && two && three;
      });
check("5b. WRITTEN ONLY WHEN WHAT IT SAYS CHANGES (the card is mirrored on every change), never by the controls "
      + "window, and not before the plan is loaded",
      () => {
        const W = world({ mission: surveyPlan });
        W.api.render();
        const say = W.el("#sv_step_say"); say.textContent = "left alone";
        W.api.render();
        const kept = say.textContent === "left alone";
        W.w.S = Object.assign({}, W.w.S, { armed: false }); W.w.goDisabled = true; W.api.render();          // (Start is not the step: nothing it says changed)
        const still = say.textContent === "left alone";
        W.w.punchBusy = true; W.api.render();
        const changed = /^Punch Out is trimming/.test(say.textContent);
        const Cw = world({ UIROLE: "controls" }); Cw.api.render();
        const Nw = world({ missionLoaded: false }); Nw.api.render();
        return kept && still && changed && Cw.el("#sv_step_say").textContent === "" && Nw.el("#sv_step_say").textContent === "";
      });
check("5e. THE NOTE UNDER SURVEY KN IS WRITTEN WITH THE STRIP AND FOLLOWS HER: with a pattern on the card it appears as "
      + "she gets under way on the survey, though not a word of the strip changes, and goes when she is at rest again",
      () => {
        const W = world({ mission: surveyPlan, pat: { A: {}, B: {} }, planIntent: { kind: "survey" },
                          S: { status: {}, run: "idle", plan_uploaded: true, behavior: "survey", armed: true } });
        const note = () => W.el("#sv_spd_note").textContent, say = () => W.el("#sv_step_say").textContent;
        const go = (run) => { W.w.S = Object.assign({}, W.w.S, { run }); W.api.render(); return [note(), say()]; };
        W.api.render();
        const rest = [note(), say()], way = go("running"), back = go("idle");
        return rest[0] === "" && /^She is under way: /.test(way[0]) && back[0] === "" && rest[1].length > 20 && rest[1] === way[1] && way[1] === back[1];
      },
      () => "the strip says the same throughout");
(async () => {
  // (the presses are awaited, so this check is made here)
  {
    const W = world();
    for (const a of ["draw", "seed", "punch", "add", "tile", "tiles", "upload", "start", "nothing"]) await W.api.act(a);
    const got = W.w.calls.join(" ; ");
    const want = 'pathDraw survey ; seed ; readout ; render ; click #sp_punch ; click #sp_add ; tile ; tilesCard true ; '
      + 'upload {"issuer":{"src":"operator","why":"Upload, from the Survey card\'s steps"}} ; start null';
    check("5c. THE BUTTON PRESSES THE PAGE'S OWN CONTROL FOR ITS STEP: the Survey card's Draw, the area's lines laid and "
      + "shown, Punch Out's and Add to plan's own buttons (so their checks and questions stand), Tile's question, "
      + "the Tiles card opened, Upload as the operator's with where it was pressed, and Start; an act it does not "
      + "know does nothing",
          () => got === want, () => got);
  }
  check("5d. THE STRIP IS ON THE CARD AND KEPT CURRENT: at the top of the Survey tab above section 1, a chip for each "
        + "step, the sentence, the button and its reason, each with an id (the controls window relays clicks by id); "
        + "the button's press goes to surveyStepAct with its act and writes the strip again; and the strip is asked "
        + "again when the card's readout changes, when the console's command state does, when the chart's mode does, "
        + "and each second",
        () => {
          const LP = H.slice(H.indexOf('<div class="ppbody" id="linePanel"'), H.indexOf('<div class="ppbody" id="searchPanel"'));
          const at = (s) => LP.indexOf(s);
          const chips = M.SURVEY_STEPS.every((k, i, a) => at('id="sv_chip_' + k + '"') > 0 && (!i || at('id="sv_chip_' + k + '"') > at('id="sv_chip_' + a[i - 1] + '"')));
          return at('<div id="sv_steps"') > 0 && at('<div id="sv_steps"') < at('id="sv_sec_area"') && chips
            && at('id="sv_step_say"') > at('id="sv_chip_send"') && at('id="sv_step_go"') > at('id="sv_step_say"') && at('id="sv_step_off"') > at('id="sv_step_go"')
            && /\$\("#sv_step_go"\)\.onclick = \(e\) => \{ const b = e\.currentTarget; if\(b\.disabled\) return;\n  Promise\.resolve\(surveyStepAct\(b\.dataset\.act \|\| ""\)\)/.test(H)
            && /\.finally\(\(\) => \{ _svStepsKey = null; renderSurveySteps\(\); \}\); \};/.test(H)
            && /\n  if\(typeof renderSurveySteps === "function"\) renderSurveySteps\(\);/.test(grab("updatePatReadout"))
            && /\n  if\(typeof renderSurveySteps === "function"\) renderSurveySteps\(\);/.test(grab("applyCmdState"))
            && /if\(typeof renderSurveySteps === "function"\) setTimeout\(renderSurveySteps, 0\);/.test(grab("pathRender"))
            && /\n  setInterval\(renderSurveySteps, 1000\);/.test(H)
            && /import \{ surveySteps \} from "\/static\/js\/surveysteps\.js";/.test(H);
        });

  // ── the words ───────────────────────────────────────────────────────────────────────────────────────────────────
  // ONE EXACT LIST of what the operator reads on the strip. A change of wording is a change here, on purpose.
  const WORDS = [
    now().say, now({ kind: "bounded" }).say, now({ kind: "bounded", area: { closed: true } }).say,
    now({ kind: "bounded", drawing: "bound" }).say, now({ drawing: "survey" }).say, now({ pat: { a: true } }).say,
    now(drawn()).say, now(drawn({ punchBusy: true })).say, now(drawn({ punched: true, runs: 24 })).say,
    now(inPlan()).say, now(inPlan({ aboard: true })).say, now(inPlan({ run: "paused", done: 4 })).say,
    now(inPlan({ run: "busy" })).say, now(inPlan({ left: 0 })).say, now(inPlan({ tiles: 9 })).say,
    noteFor(inPlan({ run: "running" })),
  ];
  const WANT = [
    "Click the start corner on the chart, the opposite corner, then a third point: its distance sets the line spacing and its bearing the direction.",
    "Draw the survey area on the chart, or Import one from a file on the Area row.",
    "The area is closed and has no lines on it. Lay the lines fills it at the spacing and direction set.",
    "Drawing the area: click each corner on the chart, and the first corner again to close it. Esc stops.",
    "Click the start corner of the lines (A). Esc stops.",
    "Click the opposite corner of the lines (B).",
    "22 lines are drawn. Punch Out trims them out of land, structures and water outside the depth limits, and builds the turns.",
    "Punch Out is trimming the lines against the chart and building the turns.",
    "Punch Out is done: 24 runs. Add to plan puts the survey in the plan.",
    "1 survey is in the plan. Upload sends the plan to her and routes her from where she lies to its first line.",
    "The plan is aboard. Check the green path on the chart, then start her.",
    "The survey is paused, 4 of 22 lines run. Resume carries on with it.",
    "She is under way. The plan can be uploaded when she is at rest.",
    "Every survey in the plan is run. Draw a new pattern to add another.",
    "The area is cut into 9 tiles. The Tiles card lists them and gives the next step.",
    "She is under way: a change here also changes her speed on the lines she is running.",
  ];
  check("6. THE WORDS, one exact list: every sentence the strip can say for a plain case, and the note under Survey kn",
        () => J(WORDS) === J(WANT), () => WORDS.filter((x, i) => x !== WANT[i]).join(" | ") || "as listed");

  console.log(fails ? "\n" + fails + " CHECK(S) FAILED of " + ran : "\nall " + ran + " checks passed");
  __finished = true;
  process.exit(fails ? 1 : 0);
})();
