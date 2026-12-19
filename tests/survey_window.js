// tests/survey_window.js - A SURVEY'S START TIME AND DURATION (2026-11-19, the survey window, phase 1).
//
// Andy: "During survey planning, institute a start time and duration functionality. Using this feature, examine tide
// level at start and total change through the duration of the survey." His calls that day: conservative, whole
// lines, and the proposed defaults - the high water the highest predicted in the horizon, the duration the survey
// time only, the release a manual Continue.
//
// THE SAFETY SHAPE THIS SUITE HOLDS: the boat has no mid-route wait, so a start time is kept ONLY by the hold before
// the survey (3b) - Add to plan turns it on - and Upload never judges a survey from its start time (what it sends is
// flown at once). Punch Out cuts at the lowest water over the start's window, and the water NOW is nothing to that cut
// while the start is ahead: not to the cut level (punchWaterM), not to the punch's survival (applyWaterOffset), not to
// the hops between its lines (cardRouteLevel), not to its row's tide flag (surveyTideMoved). Upload asks of a survey
// sent before its start (uploadTideRisk's `early`), and refuses a hold whose point the falling tide leaves too tight
// while she waits (phase 1: holdWaitRisk, a refusal; since phase 4 waitPlan, which finds her a wait point).
//
//   1   flightWindow: no start, no duration - the window as before, to the second; a start she waits for begins it,
//       for the longer of the flight and the duration; late and passed read from her arrival; capped at 24 h
//   2   punchWaterM: a start's read is the cut, above the water now; no read keeps the water now under it
//   3   punchLevelKey: the start and the duration in it; with neither, the key as before
//   4   applyWaterOffset: a cut for a start still ahead is not dropped by a fall in the water now; past it, it is
//   5   cardRouteLevel / surveyLegKos: the card's legs at its cut while it waits; Upload's (no card) at the lower
//   6   commitWaitsForStart: the hold goes on only for a start she will wait for
//   7   surveyTideMoved: no flag before its start; after it, as before
//   8   the start and duration fields: the Start typed 24-hour <-> epoch, a half-typed time is no start; settings round
//       trip; 8c the page's own surveyWindowChanged - a Start that does not read changes nothing, the field put back;
//       8d the Duration written back as what stands (the review of 2026-11-29). PROVEN BY MUTATION: on 1f63658 8d fails - 72
//       taken as 24 h with the field still 72, and 0 or -1 as no duration, nothing said
//   9   waitPlan (phase 4, in place of holdWaitRisk's refusal): the wait point searched at the lower of the water
//       now and the lowest predicted at the start from her arrival to one tide past it, the chart read over the
//       reach first; no point a refusal; an unread level the deep tier only; none without a start, a wait or a
//       chart; an error judged as no wait, logged (the search itself: tests/survey_wait.js)
//   9b  the wait's vessels read is the Upload's own (2026-12-07): the shared slot is not emptied while it runs, the
//       search is handed the Upload's read, and the slot takes it only once it answers (tests/survey_wait.js 27b).
//       PROVEN BY MUTATION, 5/5 caught: the read into the shared slot again -> 9, 9b; the slot emptied as the read
//       begins -> 9b; the slot never given the read -> 9b; the slot given a read that got no answer -> 9b; the wait
//       searched with the slot, not the Upload's read -> 9b
//   10  uploadTideRisk: a survey sent well before its start is `early`; Upload's question says so
//   11  the tide strip: its words, its curve, stale when the card moved, and a refresh asked twice reads twice, never
//       three times - on the promise, no timer
//   12  the wiring: the fields' handlers, Punch Out and ✎ read the strip, reset clears it, Add to plan's hold, Upload
//       asks the wait after the chart read and before anything is routed, and passes flightWindow no start
//   13  the mission's tide under the chart's rose (2026-12-15, the strip's read and look): when a mission begins and ends
//       (13), a reload (13b), its two times planned, under way, flown and repeating (13c), the curve and its dots (13d),
//       (with no mission the tide round now, no dots of a mission's),
//       the read - a day at a time, not again while it covers, a failed one leaving the curve (13e), what is drawn (13f),
//       and the boat's own dot (2026-12-16): now kept on the curve (13g), and drawn as the chart's icon is colored (13h)
//
//   node tests/survey_window.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// NOTE: each world is a strict Function, as the page is a module.
//
// AN AREA'S HOLES RIDE THE SURVEY'S SETTINGS (8e; 2026-12-11, step 6 of the outstanding list) - PROVEN BY MUTATION
// (mutate_step6.py: a sidecar copy, one change at a time): the page's 4 mutants there, each killed - the settings
// without the holes, holding the card's own, the holes not put back, and the holes kept that are not copies.

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
// ⚠ A PROMISE THAT NEVER SETTLES IS NOT A PASS: node exits 0 with nothing left to run, before the summary line - so a
// world whose read is never answered (a refresh that read three times for three asks, its third never released)
// passed in silence. Reported here, and the exit is a failure.
let finished = false;
process.on("beforeExit", () => {
  if (finished) return;
  console.log("  FAIL 0. the suite never finished - a promise it awaited never settled");
  console.log("\n1 CHECK(S) FAILED (never finished)");
  process.exit(1);
});

const fs = require("fs");
const path = require("path");
const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const { distTo } = require("../static/js/geodesy.js");
const REMOTE_KM = fs.readFileSync(path.join(__dirname, "..", "static", "js", "chart.js"), "utf8")
  .match(/^export const WATER_REMOTE_KM = (\d+(?:\.\d+)?);/m)[1];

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
  let start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  if (H.slice(start - 6, start) === "async ") start -= 6;
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function grabDecl(name) {
  const m = H.match(new RegExp("^(?:const|let|var)\\s+" + name + "\\s*=[^;]*;", "m"));
  if (!m) throw new Error("test setup: declaration " + name + " not found (renamed?)");
  return m[0];
}
const decls = (...n) => n.map(grabDecl).join("\n") + "\n";
const fns = (...n) => n.map(grab).join("\n") + "\n";
const SPEEDS = "const roleSpeedMS = (r) => r === 'transit' ? 3.0 : r === 'turn' ? 1.0 : 1.5;\n";
const WHEN = fns("surgeWhen", "clockHMS");

console.log("A survey's start time and duration:");

(async () => {
// ── 1. flightWindow ─────────────────────────────────────────────────────────────────────────────────────────────
{
  const w = new Function("\"use strict\";\n" + SPEEDS + WHEN
    + decls("WATER_ETA_SLACK", "WATER_WINDOW_PAD_S", "WATER_WINDOW_MAX_H") + fns("flightWindow")
    + "return { flightWindow, WATER_ETA_SLACK, WATER_WINDOW_PAD_S };")();
  const now = Date.now() / 1000, vs = 1.5, vf = 3.0, pre = 9000, own = 5400;      // 50 min there, an hour's flight
  const old = (p, o) => ({ t0: now + p / vf, t1: now + (p + o) / vs * 1.5 + 3600 });
  const a = w.flightWindow(pre, own), b = w.flightWindow(pre, own, null, null), o = old(pre, own);
  const st = now + 3 * 3600;
  const s = w.flightWindow(pre, own, st, null), sd = w.flightWindow(pre, own, st, 4);
  const late = w.flightWindow(pre, own, now + 600, null), gone = w.flightWindow(pre, own, now - 600, null);
  const dLong = w.flightWindow(pre, own, null, 6), dShort = w.flightWindow(pre, own, null, 0.1);
  const cap = w.flightWindow(pre, own, st, 30);
  check("1. flightWindow: no start or duration - the window as before (to the second); a start she waits for begins "
        + "it there, for the longer of her flight and the duration, said by its time; a start she cannot reach is "
        + "late and one gone is passed, both read from her arrival; a duration longer than the flight stretches a "
        + "window with no start; one shorter never shortens it; 24 h at most",
        () => Math.abs(a.t0 - o.t0) < 1 && Math.abs(a.t1 - o.t1) < 1 && Math.abs(b.t1 - o.t1) < 1 && !a.start && !a.late
              && s.start && Math.abs(s.t0 - st) < 1e-6 && Math.abs(s.t1 - (st + own / vs * 1.5 + 3600)) < 1
              && /from its start/.test(s.when)
              && Math.abs(sd.t1 - (st + 4 * 3600 + 3600)) < 1
              && late.late && !late.start && Math.abs(late.t0 - o.t0) < 1 && gone.passed && !gone.start
              && Math.abs(gone.t0 - o.t0) < 1
              && Math.abs(dLong.t1 - (now + pre / vs * 1.5 + 6 * 3600 + 3600)) < 1 && Math.abs(dShort.t1 - o.t1) < 1
              && cap.hours === 24 && /first 24 h/.test(cap.when),
        () => JSON.stringify({ s: s.when, late: late.late, gone: gone.passed, cap: cap.hours }));
}

// ── 2. punchWaterM ──────────────────────────────────────────────────────────────────────────────────────────────
{
  const w = new Function("\"use strict\";\n"
    + "let punchLevel = null, lvNow = null; const sea = {waterOffset: 0.2};\n"
    + "const punchLevelFor = () => lvNow;\n" + fns("punchWaterM", "punchStartT", "cutWaits")
    + "return { set lv(v){ punchLevel = v; lvNow = v; }, sea, punchWaterM, punchStartT, cutWaits };")();
  w.lv = { m: 1.4, read: true, start: true, startT: Date.now() / 1000 + 7200 };
  const startRead = w.punchWaterM(), startT = w.punchStartT();
  w.lv = { m: 1.4, read: true, start: false };
  const noStart = w.punchWaterM();
  // (the water now UNDER chart datum: a start with no read must still take it - chart datum alone would be higher)
  w.lv = { m: 0, read: false, start: true, startT: Date.now() / 1000 + 7200 };
  w.sea.waterOffset = -0.3;
  const startUnread = w.punchWaterM(), unreadT = w.punchStartT();
  w.sea.waterOffset = 0.2;
  w.lv = { m: -0.1, read: true, start: true, startT: 5 };
  const below = w.punchWaterM();
  check("2. punchWaterM: a read for a start she waits for IS the cut - +1.40 m over +0.20 m now; without the start the "
        + "water now stays under it; a start with no read keeps the water now under chart datum; the start is stamped "
        + "only on a read; cutWaits only while it is ahead",
        () => startRead === 1.4 && Math.abs(startT - (Date.now() / 1000 + 7200)) < 5 && noStart === 0.2
              && startUnread === -0.3 && unreadT === null && below === -0.1
              && w.cutWaits({ startT: Date.now() / 1000 + 60 }) && !w.cutWaits({ startT: Date.now() / 1000 - 60 })
              && !w.cutWaits({ startT: null }) && !w.cutWaits(null),
        () => [startRead, noStart, startUnread, below].join(", "));
}

// ── 3. punchLevelKey ────────────────────────────────────────────────────────────────────────────────────────────
{
  const w = new Function("\"use strict\";\n" + SPEEDS + "let patStartT = null, patDurH = null;\n" + fns("punchLevelKey")
    + "return { set st(v){ patStartT = v; }, set dur(v){ patDurH = v; }, punchLevelKey };")();
  const L = [[{ lat: 43, lon: -70.7 }, { lat: 43.001, lon: -70.7 }]];
  const plain = w.punchLevelKey(L);
  w.st = 1795000000; const withStart = w.punchLevelKey(L);
  w.dur = 3; const withBoth = w.punchLevelKey(L);
  w.st = null; const durOnly = w.punchLevelKey(L);
  check("3. punchLevelKey: with no start or duration the key as before (its lines and the survey speed); a start, a "
        + "duration, or both each give another key - a read over another window is no read for this one",
        () => plain === "43.0000,-70.7000,43.0010,-70.7000|1.50" && new Set([plain, withStart, withBoth, durOnly]).size === 4,
        () => [plain, withStart, withBoth, durOnly].join(" / "));
}

// ── 4. applyWaterOffset ─────────────────────────────────────────────────────────────────────────────────────────
{
  const w = new Function("\"use strict\";\n" + decls("TIDE_REBUILD_M")
    + "const sea = {waterOffset: 1.5}; const nogo = {features: [], builtOffset: null};\n"
    + "let patClip = null, patFunnel = null, patDropped = null; const effectiveWaterOffset = (wl) => wl.offset_m;\n"
    + "const updatePatReadout = () => {}; const rebuildNogo = () => {};\n" + fns("cutWaits", "applyWaterOffset")
    + "return { sea, set clip(v){ patClip = v; }, get clip(){ return patClip; }, set funnel(v){ patFunnel = v; },"
    + "  get dropped(){ return patDropped; }, applyWaterOffset };")();
  const run = (startT) => {
    w.sea.waterOffset = 1.5; w.clip = [[1, 2]]; w.funnel = { cut: { waterM: 1.45, startT } };
    w.applyWaterOffset({ offset_m: 0.2 });
    return w.clip !== null;
  };
  const ahead = run(Date.now() / 1000 + 3600), past = run(Date.now() / 1000 - 60), none = run(null);
  check("4. applyWaterOffset: a punch cut at +1.45 m for a start still ahead survives the water now falling to +0.20 m "
        + "(she is not flown in it); once its start is past - or with no start - the fall drops it, as before",
        () => ahead && !past && !none && /under the \+1\.45 m/.test(w.dropped),
        () => "ahead kept " + ahead + ", past kept " + past + ", none kept " + none);
}

// ── 5. cardRouteLevel / surveyLegKos ────────────────────────────────────────────────────────────────────────────
{
  const w = new Function("\"use strict\";\n"
    + "const sea = {waterOffset: 0.2}; let patFunnel = null; const nogo = {ko: {id: 'chart'}};\n"
    + "const koAtLevel = (m) => ({id: 'at ' + m}); const surveyById = (id) => ({id, water_m: 1.3});\n"
    + fns("cutWaits", "surveyRouteLevel", "cardRouteLevel", "surveyCutM", "surveyLegKos")
    + "return { set funnel(v){ patFunnel = v; }, cardRouteLevel, surveyLegKos };")();
  const fut = Date.now() / 1000 + 3600;
  w.funnel = { cut: { waterM: 1.4, startT: fut } };
  const waits = w.cardRouteLevel();
  w.funnel = { cut: { waterM: 1.4, startT: null } };
  const now = w.cardRouteLevel();
  w.funnel = { cut: { waterM: 1.4, startT: Date.now() / 1000 - 5 } };
  const past = w.cardRouteLevel();
  const wps = [{ sv: "S1" }, { sv: "S2" }];
  const card = w.surveyLegKos(wps, { sv: "S2", m: 1.4, waits: true });
  const cardNo = w.surveyLegKos(wps, { sv: "S2", m: 1.4, waits: false });
  const up = w.surveyLegKos(wps);
  check("5. the card's own legs: judged at its +1.40 m cut while it waits for its start, at the +0.20 m water now "
        + "without a start or once it is past; surveyLegKos the same for the card's survey that waits - and Upload's "
        + "(no card), and every other survey, at the lower, as before",
        () => waits === 1.4 && now === 0.2 && past === 0.2 && card.levels.S2 === 1.4 && card.levels.S1 === 0.2
              && cardNo.levels.S2 === 0.2 && up.levels.S1 === 0.2 && up.levels.S2 === 0.2,
        () => JSON.stringify({ waits, now, past, card: card.levels, cardNo: cardNo.levels, up: up.levels }));
}

// ── 6. commitWaitsForStart ──────────────────────────────────────────────────────────────────────────────────────
{
  const w = new Function("\"use strict\";\n" + "let patStartT = null, punchLevel = null, lvNow = null;\n"
    + "const punchLevelFor = () => lvNow;\n" + fns("commitWaitsForStart")
    + "return { set st(v){ patStartT = v; }, set lv(v){ punchLevel = v; lvNow = v; }, commitWaitsForStart };")();
  const fut = Date.now() / 1000 + 7200, out = {};
  w.st = null; out.none = w.commitWaitsForStart();
  w.st = Date.now() / 1000 - 60; out.passed = w.commitWaitsForStart();
  w.st = fut; w.lv = null; out.noRead = w.commitWaitsForStart();
  w.lv = { start: true }; out.waits = w.commitWaitsForStart();
  w.lv = { start: false, late: true }; out.late = w.commitWaitsForStart();
  check("6. Add to plan turns the HOLD on for a start she will wait for (the card's read says so), and with no read of "
        + "its own for any start still ahead; not for a start she cannot reach (read from her arrival, flown as she "
        + "gets there), one gone, or none",
        () => !out.none && !out.passed && out.noRead && out.waits && !out.late, () => JSON.stringify(out));
}

// ── 7. surveyTideMoved ──────────────────────────────────────────────────────────────────────────────────────────
{
  const w = new Function("\"use strict\";\n" + "const sea = {waterOffset: 0.2};\n" + decls("SURVEY_TIDE_FLAG_M")
    + fns("surveyStartT", "surveyTideMoved") + "return { surveyTideMoved };")();
  const ahead = w.surveyTideMoved({ water_m: 1.4, settings: { start_t: Date.now() / 1000 + 3600 } });
  const past = w.surveyTideMoved({ water_m: 1.4, settings: { start_t: Date.now() / 1000 - 3600 } });
  const none = w.surveyTideMoved({ water_m: 1.4 });
  check("7. a survey's row is not flagged for the water now under its cut while its start is ahead (it is cut for the "
        + "water from then); after its start, and with none, the fall is flagged as before",
        () => ahead === null && Math.abs(past + 1.2) < 1e-9 && Math.abs(none + 1.2) < 1e-9, () => [ahead, past, none].join(", "));
}

// ── 8. the fields, and the settings round trip ──────────────────────────────────────────────────────────────────
{
  const els = {};
  const $ = (q) => els[q] || (els[q] = { value: "", checked: false });
  const w = new Function("$", "\"use strict\";\n"
    + "let patStartT = null, patDurH = null, patReverse = false, boundary = [], boundaryHoles = [], boundaryClosed = false, boundDrag = null,"
    + " surveyBounded = false; const mission = {}; const LEAD_MAX_M = 2000;\n" + decls("WATER_WINDOW_MAX_H")
    // (a Plan B's lines and outline ride the settings too - the survey window phase 3: tests/survey_select.js)
    + "let patOnly = null, patOutlineM = null; const showPlanBNote = () => {}; let patOutlineLowM = null, patOnlySig = null, patPlanBSay = ''; const planBDrawingCheck = () => false;\n"
    + "const depthRange = () => ({max: 0}); let areaOn = false; const boundaryActive = () => areaOn;\n"   // (an area on the card: 8e)
    + "const updateLeadNote = () => {}; const updateEaseNote = () => {};\n"
    // (no area list here - THE AREAS FROM A FILE, 2026-11-27: tests/boundary_file.js 5f-5k)
    + "let areaList = null, areaLinkHold = 0; const saveAreaState = () => {}, renderAreaList = () => {};\n"
    + fns("localInputOf", "epochOfLocalInput", "clockHMS", "dateHMS", "showSurveyWindow", "surveySettingsNow", "areaCardEnd", "applySurveySettings", "holesOf")
    + "return { get st(){ return patStartT; }, set st(v){ patStartT = v; }, get dur(){ return patDurH; }, set dur(v){ patDurH = v; },"
    // (a Plan B's own: its lines, its outline, the level its Max depth is anchored at - 8b)
    + "  get pb(){ return {only: patOnly, outline: patOutlineM, low: patOutlineLowM, sig: patOnlySig, say: patPlanBSay}; },"
    + "  setPb: (o) => { patOnly = o.only; patOutlineM = o.outline; patOutlineLowM = o.low; patOnlySig = o.sig ?? null; patPlanBSay = o.say || ''; },"
    + "  area: (pts, holes) => { boundary = pts; boundaryHoles = holes; boundaryClosed = pts.length >= 3; areaOn = boundaryClosed; },"
    + "  get card(){ return {boundary, holes: boundaryHoles, closed: boundaryClosed, bounded: surveyBounded}; },"
    + "  localInputOf, epochOfLocalInput, surveySettingsNow, applySurveySettings };")($);
  // (2026-11-29, HH:mm:ss in every card, and the Start a 24-hour text field: a start keeps its seconds; one typed with
  // none reads at :00; the forms it reads and refuses: tests/clock_hms.js 4)
  const t = Math.round(new Date(2026, 10, 20, 14, 30, 5).getTime() / 1000);
  const shown = w.localInputOf(t), back = w.epochOfLocalInput(shown), noSec = w.epochOfLocalInput("2026-11-20 14:30");
  const half = [w.epochOfLocalInput(""), w.epochOfLocalInput("2026-11-20 "), w.epochOfLocalInput("2026-11-20 14:"),
                w.epochOfLocalInput(undefined)];
  w.st = t; w.dur = 2.5;
  const rec = w.surveySettingsNow();
  w.st = null; w.dur = null;
  w.applySurveySettings(rec);
  const restored = [w.st, w.dur, $("#sp_start").value, $("#sp_dur").value];
  w.applySurveySettings({ lead_mode: "m" });
  const old = [w.st, w.dur, $("#sp_start").value, $("#sp_dur").value];
  w.applySurveySettings({ duration_h: 40 });
  check("8. the Start field holds this computer's time WITH ITS SECONDS and reads back to the same second (one with none "
        + "reads at :00); blank or half typed is no "
        + "start; the survey's settings carry start_t and duration_h, ✎ puts both back on the card and in its fields, "
        + "a survey from before comes back with none, and a duration is at most 24 h",
        () => shown === "2026-11-20 14:30:05" && back === t && noSec === t - 5 && half.every((v) => v === null)
              && rec.start_t === t && rec.duration_h === 2.5
              && restored[0] === t && restored[1] === 2.5 && restored[2] === "2026-11-20 14:30:05" && restored[3] === "2.5"
              && old[0] === null && old[1] === null && old[2] === "" && old[3] === "" && w.dur === 24,
        () => JSON.stringify({ shown, back: back - t, noSec: noSec - t, rec: [rec.start_t, rec.duration_h], restored, old, cap: w.dur }));
  // 8e. AN AREA'S HOLES RIDE THE SURVEY'S SETTINGS (2026-12-11, step 6 of the outstanding list; the operator's call, "Cut
  // lines at holes"): recorded with its area, and ✎ puts them back with it
  const RING8 = [{ lat: 43, lon: -70.7 }, { lat: 43, lon: -70.69 }, { lat: 43.005, lon: -70.69 }, { lat: 43.005, lon: -70.7 }];
  const H8 = [[{ lat: 43.002, lon: -70.698 }, { lat: 43.002, lon: -70.696 }, { lat: 43.003, lon: -70.696 }]];
  const copy = (o) => JSON.parse(JSON.stringify(o));
  w.area(RING8, H8);
  const recH = w.surveySettingsNow();
  w.area(RING8, []);
  const recNone = w.surveySettingsNow();
  w.area([], []);
  w.applySurveySettings(recH);
  const backH = copy(w.card);
  w.applySurveySettings(recNone);
  const backNone = copy(w.card);
  w.area(RING8, H8);
  w.applySurveySettings({ boundary: [], holes: H8 });
  const backOpen = copy(w.card);
  w.area([], []);
  check("8e. AN AREA'S HOLES RIDE THE SURVEY'S SETTINGS: recorded with its area - a copy, not the card's own - and none "
        + "recorded where it has none; ✎ puts them back with the area, a survey recorded without them clears the card's, "
        + "and one with no area has none",
        () => JSON.stringify(recH.holes) === JSON.stringify(H8) && recH.holes !== H8 && recH.holes[0] !== H8[0] && !("holes" in recNone)
              && JSON.stringify(backH.holes) === JSON.stringify(H8) && backH.closed && backH.bounded
              && backNone.holes.length === 0 && backNone.closed && backOpen.holes.length === 0 && !backOpen.closed,
        () => JSON.stringify({ recH: recH.holes, recNone: "holes" in recNone, backH: backH.holes, backNone: backNone.holes, backOpen: backOpen.holes }));
  // 8b. A PLAN B'S SETTINGS THROUGH THE REAL PAIR (the phase 3 review, 2026-11-20: the round trip was pinned by source
  // text only, and breaking the outline's restore passed every suite). Its lines come back sorted, once each, never
  // negative; its outline and the level its Max depth is anchored at come back as they were; the drawing they are of
  // is to be pinned afresh (the card may hold another), and the search's word does not ride a record.
  w.setPb({ only: [3, 1], outline: 1.37, low: -0.2, sig: 12345, say: "Start Fri 07:16" });
  const recB = w.surveySettingsNow();
  w.setPb({ only: [9], outline: 0, low: 0, sig: 777, say: "another Plan B's word" });   // another Plan B on the card, pinned
  w.applySurveySettings({ ...recB, only: [3, 1, 1, -2, 2.5, "4"] });
  const backB = w.pb;
  w.applySurveySettings({ lead_mode: "m" });                 // a survey that is no Plan B: none of the three
  const noneB = w.pb;
  w.setPb({ only: null, outline: null, low: 0.4 });          // (an anchor with no Plan B is not recorded)
  const lone = w.surveySettingsNow();
  check("8b. a Plan B's lines, its outline and the level its Max depth is anchored at ride the survey's settings and "
        + "come back through the page's own pair - the lines sorted, once each, whole numbers from 0 - with the drawing "
        + "to be pinned again and no search word; a survey that is no Plan B has none of them, saved or put back",
        () => JSON.stringify(recB.only) === "[3,1]" && recB.outline_m === 1.37 && recB.outline_low_m === -0.2
              && JSON.stringify(backB.only) === "[1,3]" && backB.outline === 1.37 && backB.low === -0.2
              && backB.sig === null && backB.say === ""
              && noneB.only === null && noneB.outline === null && noneB.low === null
              && lone.only === null && lone.outline_low_m === null,
        () => JSON.stringify({ recB: [recB.only, recB.outline_m, recB.outline_low_m], backB, noneB, lone: [lone.only, lone.outline_low_m] }));
}
// 8c. THE START FIELD TYPED (2026-11-29, Andy: "Make the Start field a 24h text field"), through the page's own handler. A
// typed field can hold a typo a date-time field never could: one that does not read must not silently become "on arrival"
// (a start EARLIER than meant, the punch cut for the water from now) - it changes nothing, the field goes back to the
// window's start, and the note says what was not read and what stands. A start that reads is written as the card writes it.
// PROVEN BY MUTATION (sidecar mutants, 2026-11-29, 7 of 7 killed here): an unread start made no start; the field not put back; the
// folded line not read again; a start that reads not written back; no note; a note without the start that stands; an
// unread start swallowing the duration typed beside it.
{
  const els = {}, notes = [], calls = { read: 0, strip: 0 };
  const $ = (q) => els[q] || (els[q] = { value: "" });
  const w = new Function("$", "flashNote", "calls", "\"use strict\";\n"
    + "let patStartT = null, patDurH = null, patClip = 'cut';\n" + decls("WATER_WINDOW_MAX_H")
    + "const updatePatReadout = () => {}, render = () => {}, tideStripRefresh = () => { calls.strip++; },"
    + " pathReadings = () => { calls.read++; };\n"
    + fns("localInputOf", "epochOfLocalInput", "clockHMS", "dateHMS", "surveyWindowChanged")
    + "return { get st(){ return patStartT; }, get dur(){ return patDurH; }, get clip(){ return patClip; },"
    + "  set clip(v){ patClip = v; }, surveyWindowChanged };")($, (m) => notes.push(m), calls);
  const S = $("#sp_start"), D = $("#sp_dur");
  const t = Math.round(new Date(2026, 10, 20, 14, 30, 5).getTime() / 1000);
  const t905 = Math.round(new Date(2026, 10, 20, 9, 5, 0).getTime() / 1000);
  S.value = "2026-11-20 14:30:05"; w.surveyWindowChanged();
  const a = { st: w.st === t, clip: w.clip, field: S.value, strip: calls.strip, notes: notes.length };
  w.clip = "cut2"; const read0 = calls.read;
  S.value = "2026-11-20 14:3O"; w.surveyWindowChanged();                 // a letter O for a zero
  const b = { st: w.st === t, clip: w.clip, field: S.value, strip: calls.strip, note: notes[notes.length - 1] || "",
              reread: calls.read > read0 };
  S.value = "2026-11-20 9:05"; w.surveyWindowChanged();
  const c = { st: w.st === t905, field: S.value, strip: calls.strip };
  S.value = "  "; w.surveyWindowChanged();
  const d = { st: w.st, field: S.value };
  S.value = "tomorrow 9"; D.value = "2"; w.surveyWindowChanged();         // a duration typed beside it still counts
  const e = { st: w.st, dur: w.dur, field: S.value, note: notes[notes.length - 1] || "", notes: notes.length };
  check("8c. THE START, TYPED 24-HOUR, through the page's own surveyWindowChanged: a start that reads sets the window "
        + "and drops the punch; one that does NOT read changes nothing - the start, the punch and the strip stay, the "
        + "field goes back to it and the folded line is read again, and the note quotes it and says the start that "
        + "stands (or on arrival); 9:05 is written back 09:05:00; blank is on arrival; a duration typed beside an "
        + "unread start still counts",
        () => a.st && a.clip === null && a.field === "2026-11-20 14:30:05" && a.strip === 1 && a.notes === 0
              && b.st && b.clip === "cut2" && b.field === "2026-11-20 14:30:05" && b.strip === 1 && b.reread
              && b.note.includes("\"2026-11-20 14:3O\"") && b.note.includes("HH:mm:ss, 24-hour")
              && b.note.includes("The start is still 2026-11-20 14:30:05.")
              && c.st && c.field === "2026-11-20 09:05:00" && c.strip === 2
              && d.st === null && d.field === ""
              && e.st === null && e.dur === 2 && e.field === "" && e.notes === 2
              && e.note.includes("\"tomorrow 9\"") && e.note.includes("The survey still starts on arrival."),
        () => JSON.stringify({ a, b, c, d, e }));
}
// 8d. ... AND THE DURATION (the review of 2026-11-29): 72 was taken as 24 h, and 0 or -1 as none, the field (and its
// folded line) still saying what was typed, nothing said.
{
  const els = {}, notes = [], calls = { read: 0, strip: 0 };
  const $ = (q) => els[q] || (els[q] = { value: "" });
  const w = new Function("$", "flashNote", "calls", "\"use strict\";\n"
    + "let patStartT = null, patDurH = null, patClip = 'cut';\n" + decls("WATER_WINDOW_MAX_H")
    + "const updatePatReadout = () => {}, render = () => {}, tideStripRefresh = () => { calls.strip++; },"
    + " pathReadings = () => { calls.read++; };\n"
    + fns("localInputOf", "epochOfLocalInput", "clockHMS", "dateHMS", "surveyWindowChanged")
    + "return { get dur(){ return patDurH; }, surveyWindowChanged };")($, (m) => notes.push(m), calls);
  const D = $("#sp_dur"), seen = {};
  for (const typed of ["72", "0", "-1", "", "2.5", "abc"]) {
    D.value = typed; notes.length = 0; w.surveyWindowChanged();
    seen[typed] = { dur: w.dur, field: D.value, note: notes[0] || "" };
  }
  check("8d. THE DURATION is written back as what stands: 72 is 24 h, the field 24 and said at most 24 h; 0, -1 or no "
        + "number changes nothing (the 24 h stands), the field put back and the note quoting it; blank is its own flight; "
        + "2.5 stands as typed, nothing said",
        () => seen["72"].dur === 24 && seen["72"].field === "24" && seen["72"].note.includes("at most 24 h")
              && ["0", "-1"].every((k) => seen[k].dur === 24 && seen[k].field === "24"
                                         && seen[k].note.includes("\"" + k + "\"") && seen[k].note.includes("The duration is still 24 h."))
              && seen[""].dur === null && seen[""].field === "" && seen[""].note === ""
              && seen["2.5"].dur === 2.5 && seen["2.5"].field === "2.5" && seen["2.5"].note === ""
              && seen["abc"].dur === 2.5 && seen["abc"].field === "2.5" && seen["abc"].note.includes("The duration is still 2.5 h."),
        () => JSON.stringify(seen));
}

// ── 9. waitPlan (the survey window phase 4: where she waits, in place of holdWaitRisk's refusal) ────────────────
{
  const reads = [], logs = [], order = [];
  const env = { readLow: 0.2, throwIn: false, cover: true, point: null, noRead: false, ais: true };
  const W = new Function("distTo", "reads", "logs", "order", "env", "\"use strict\";\n" + SPEEDS + WHEN
    + decls("WAIT_NOW_S", "WATER_WINDOW_MAX_H", "WAIT_REACH_M", "WAIT_TIDE_S")
    + "const WATER_REMOTE_KM = " + REMOTE_KM + "; let water = null; const sea = {waterOffset: 1.0};\n"
    + "let asv = {lat: 43.0, lon: -70.70}; const nogo = {ready: true, ko: {}, frame: {}, buffer: 3};\n"
    + "let surveys = []; const surveyById = (id) => surveys.find((s) => s.id === id) || null;\n"
    + "const surveyLabel = (s) => 'S' + s.no; const fmtDist = (m) => Math.round(m) + ' m';\n"
    + "const logClient = (k, o) => logs.push([k, o]);\n"
    + "const ensureNogoCovers = async (pts, pad, o) => { order.push(['cover', pad, o && o.keep, o && o.read]); return env.cover; };\n"
    // (the ships' read: counted with how many water reads came BEFORE it, and answered or not as the world says. Into the
    //  holder it is handed, emptied first, as the page's own (readPassageAis); and what the SHARED slot holds while it runs,
    //  as anything reading it beside the Upload would find it, is kept: 9b)
    + "const readPassageAis = async (pts, to = nogo) => { order.push(['ais', pts.length, reads.length]); to.ais = null;"
    + " await null; env.slotMid = nogo.ais; to.ais = env.ais ? {vessels: [], tag: 'upload'} : null;"
    + " if(env.goneIn) nogo.ready = false; };\n"   // (the model rebuilt while NOAA and the ships were read)
    + "const waterAlongRead = async (line, t0, t1) => { reads.push({n: line.length, t0, t1});"
    + "  return env.noRead ? {points: []} : {points: [{low_m: env.lows && env.lows.length ? env.lows.shift() : env.readLow, km: 4, kind: 'predicted', name: 'Stn'}]}; };\n"
    + "const waitPointAt = (c, level, o) => { if(env.throwIn) throw new Error('boom'); order.push(['point', level, !!(o && o.deepOnly)]);"
    + "  env.pointAis = o && 'ais' in o ? o.ais : 'none';"
    + "  return env.point || {error: 'the target has under 20 m of clear water and nowhere within 500 m of it holds a boat clear', need: 20, chans: 2, level}; };\n"
    + fns("surveyStartT", "sectionLevel", "fmtLevel", "waitLevelRead", "waitPlan")
    + "return { set surveys(v){ surveys = v; }, set asv(v){ asv = v; }, set water(v){ water = v; }, sea, nogo, waitPlan };");
  const w = W(distTo, reads, logs, order, env);
  const P = { lat: 43.01, lon: -70.70, sv: "S2" };            // ~1.1 km off: arrival a few minutes out
  const hold = { part: [{ lat: 43.005, lon: -70.70 }, P], held: "S2", cut: 1 };
  const start = Date.now() / 1000 + 4 * 3600, TIDE = 44700, RD = { tag: "rd" };
  const sv = (st) => [{ id: "S2", no: 2, water_m: 1.4, settings: st === undefined ? {} : { start_t: st } }];
  const PT = { to: { lat: 43.0102, lon: -70.7003 }, movedM: 31, kind: "water too tight to hold in", tier: "floor", holdClear: 28, need: 20 };
  w.surveys = sv(start);
  env.point = PT; reads.length = 0; order.length = 0;
  const t0Call = Date.now() / 1000;
  const found = await w.waitPlan(hold, RD);
  const rd0 = reads[0] || {}, ord = order.map((o) => o[0]).join(","), cov = order[0] || [], aisAt = (order.find((o) => o[0] === "ais") || [])[2];
  env.ais = false; const noAis = await w.waitPlan(hold, RD); env.ais = true;
  env.point = null;
  const none = await w.waitPlan(hold, RD);
  // (a refusal a river's channel decided carries its flag to the banner, which then drops the advice to wait less)
  env.point = { error: "the only water within 500 m of it that would hold her is a river's navigation channel", need: 20, chans: 1, level: 0.2, riverOnly: true };
  const riv = await w.waitPlan(hold, RD);
  env.point = null;
  // the water now under the predicted low: the level is the water now, said so
  env.point = PT; env.readLow = 0.5; w.sea.waterOffset = 0.1; order.length = 0;
  const lowNow = await w.waitPlan(hold, RD), lvNow = (order.find((o) => o[0] === "point") || [])[1];
  // a level that could not be read: the lower of chart datum and the water now, the DEEP tier only
  env.noRead = true; w.sea.waterOffset = 1.0; order.length = 0;
  const unread = await w.waitPlan(hold, RD), pu = order.find((o) => o[0] === "point") || [];
  // ... and a MANUAL water level under chart datum is the water NOW, not a read of the wait: still the deep tier only
  w.water = { source: "manual", offset_m: -0.4 }; w.sea.waterOffset = -0.4; order.length = 0;
  const manual = await w.waitPlan(hold, RD), pm = order.find((o) => o[0] === "point") || [];
  w.water = null; w.sea.waterOffset = 1.0;
  env.noRead = false; env.readLow = 0.2;
  // a wait longer than one read reaches: read in pieces, each 24 h at most, to one tide past the start
  w.surveys = sv(Date.now() / 1000 + 30 * 3600); reads.length = 0; order.length = 0;
  env.lows = [0.1, 0.4];                                       // the FIRST piece holds the low: the lowest of them is the level
  await w.waitPlan(hold, RD);
  env.lows = null;
  const lvPieces = (order.find((o) => o[0] === "point") || [])[1];
  const pieces = reads.map((r) => (r.t1 - r.t0) / 3600), span = reads.length ? (reads[reads.length - 1].t1 - reads[0].t0) / 3600 : 0;
  w.surveys = sv(start);
  // the chart round the start not read: refused before any search
  env.cover = false; order.length = 0;
  const uncovered = await w.waitPlan(hold, RD), searched = order.some((o) => o[0] === "point");
  env.cover = true;
  w.surveys = sv(undefined); const noStart = await w.waitPlan(hold, RD);
  w.surveys = sv(Date.now() / 1000 + 60); const noWait = await w.waitPlan(hold, RD);
  w.surveys = sv(start); w.nogo.ready = false; const noChart = await w.waitPlan(hold, RD); w.nogo.ready = true;
  env.throwIn = true; logs.length = 0; const threw = await w.waitPlan(hold, RD); env.throwIn = false;
  env.goneIn = true; const gone = await w.waitPlan(hold, RD); env.goneIn = false; w.nogo.ready = true;
  // (and with no wait, none of them is asked: a start passed, or one she reaches as it comes, with no chart model)
  w.surveys = sv(Date.now() / 1000 + 60); w.nogo.ready = false; const noWaitNoChart = await w.waitPlan(hold, RD); w.nogo.ready = true;
  w.surveys = sv(start);
  check("9. waitPlan: the wait point the search answers, found at the LOWER of the water now and the lowest predicted "
        + "at the survey's start from her arrival to one tide past it (read at that point alone, in pieces of 24 h at "
        + "most) - the chart covered over the whole reach first, kept, as one of the Upload's reads, and the moored "
        + "ships read, before it is searched; no point in reach is a refusal with the level and what the search found; "
        + "a level that could not be read searches the deep tier only, at chart datum or the water now; a chart that "
        + "cannot be read over the reach is refused unsearched; nothing without a start or a wait; and ONCE SHE HAS A "
        + "WAIT (the second review) a wait that could not be judged is REFUSED, never sent as it stands: no chart model, "
        + "the model gone while the water was read (both as a chart refusal), and an error (logged)",
        () => found && found.to === PT.to && found.movedM === 31 && found.tier === "floor" && found.holdClear === 28
              && found.level === 0.2 && found.read === true && /^\+0\.20 m, the lowest predicted along it while she waits, /.test(found.say)
              && found.start === start && !found.refuse
              // (read from NOW - not her reckoned arrival: with the stream behind her she is there sooner - and BEFORE the
              //  ships, whose read is good for 40 s: the review)
              && rd0.n === 1 && Math.abs(rd0.t0 - t0Call) < 5 && Math.abs(rd0.t1 - (start + TIDE)) < 1e-6 && aisAt === 1
              && found.ais === true && found.chanKept === true && found.depthJudged === true && noAis && noAis.ais === false
              && manual && manual.read === false && pm[1] === -0.4 && pm[2] === true
              && ord === "cover,ais,point" && cov[1] === 650 && cov[2] === true && cov[3] === RD
              && none && /nowhere within 500 m/.test(none.refuse) && none.level === 0.2 && none.chans === 2 && !none.to
              && none.riverOnly === undefined && riv && riv.riverOnly === true && !riv.to && /river's navigation channel/.test(riv.refuse)
              && lowNow && lvNow === 0.1 && /^\+0\.10 m, the water now$/.test(lowNow.say)
              && unread && pu[1] === 0 && pu[2] === true && unread.read === false
              && pieces.length === 2 && pieces[0] === 24 && pieces[1] > 0 && Math.abs(span - (30 + TIDE / 3600)) < 0.2
              && lvPieces === 0.1
              && uncovered && /could not be read out to the 500 m/.test(uncovered.refuse) && !searched
              // (marked a CHART refusal - Upload says it as an unread chart, press again, never as no room - and the
              //  no-room refusal is not: the review)
              && uncovered.chart === true && !none.chart
              && noStart === null && noWait === null && noWaitNoChart === null
              && noChart && noChart.chart === true && noChart.refuse === "the chart model is not loaded" && !noChart.to && noChart.start === start
              && gone && gone.chart === true && gone.refuse === "the chart model went while the water was read" && !gone.to
              && threw && threw.failed === true && threw.refuse === "boom" && !threw.to && !threw.chart && threw.start === start
              && logs.some((l) => l[0] === "upload_wait" && /boom/.test(l[1].error)),
        () => JSON.stringify({ found: found && [found.level, found.tier, found.say.slice(0, 40)], read: [rd0.n, ((rd0.t1 - start) / 3600).toFixed(2)],
                               ord, cov: cov.slice(1, 3), none: none && none.refuse.slice(0, 40), lvNow, unread: pu.slice(1),
                               pieces: pieces.map((x) => +x.toFixed(1)), uncovered: uncovered && !searched, logs: logs.map((l) => l[1].error).slice(0, 2) }));

  // ── 9b. THE WAIT'S VESSELS READ IS THE UPLOAD'S OWN (2026-12-07): read into the shared slot, it emptied `nogo.ais` for as
  //    long as it ran, and whatever read the slot meanwhile counted no vessel at all ──
  const SLOT = { vessels: [{ mmsi: 9 }], polledAt: 1 };
  w.nogo.ais = SLOT; env.point = PT; env.ais = true;
  const own = await w.waitPlan(hold, RD), midOwn = env.slotMid, handedOwn = env.pointAis, afterOwn = w.nogo.ais;
  w.nogo.ais = SLOT; env.ais = false;
  const dead = await w.waitPlan(hold, RD), midDead = env.slotMid, handedDead = env.pointAis, afterDead = w.nogo.ais;
  env.ais = true; w.nogo.ais = null;
  check("9b. THE WAIT'S VESSELS READ IS THE UPLOAD'S OWN (was: read into the shared slot, emptying it while it ran): the "
        + "slot holds the latest read all the while; the wait point is searched with the Upload's read, and the slot "
        + "takes it once it answers; a read that gets no answer is searched as none and leaves the slot's read standing",
        () => midOwn === SLOT && own && own.ais === true && handedOwn && handedOwn.tag === "upload" && afterOwn === handedOwn
              && midDead === SLOT && dead && dead.ais === false && handedDead === null && afterDead === SLOT,
        () => JSON.stringify({ midOwn: midOwn === SLOT ? "slot" : midOwn, handedOwn, afterOwn: afterOwn === SLOT ? "slot" : afterOwn,
                               midDead: midDead === SLOT ? "slot" : midDead, handedDead, afterDead: afterDead === SLOT ? "slot" : afterDead }));
}

// ── 10. uploadTideRisk's `early` ────────────────────────────────────────────────────────────────────────────────
{
  const W = new Function("distTo", "\"use strict\";\n"
    + "let mission = {surveys: []}, asv = {lat: 43.07, lon: -70.71}; const sea = {waterOffset: 1.0}; let water = null;\n"
    + SPEEDS + WHEN + "const fmtDist = (m) => Math.round(m) + ' m';\n"
    + decls("WATER_ETA_SLACK", "WATER_WINDOW_PAD_S", "WATER_WINDOW_MAX_H", "TIDE_REBUILD_M", "UPLOAD_EARLY_S")
    + "const WATER_REMOTE_KM = " + REMOTE_KM + ";\n"
    + "const waterAlongRead = async () => ({points: [{low_m: 0.1, km: 3, kind: 'predicted', name: 'Stn'}]});\n"
    + "const lineOfLeg = () => null;\n"
    + fns("sectionLevel", "fmtLevel", "flightWindow", "surveyStartT", "turnTimeFactor", "flightOwnM", "uploadTideRisk")
    + "return { set mission(v){ mission = v; }, uploadTideRisk };");
  const w = W(distTo);
  const wps = [{ lat: 43.08, lon: -70.71, sv: "S1" }, { lat: 43.081, lon: -70.71, sv: "S1" },
               { lat: 43.09, lon: -70.70, sv: "S2" }, { lat: 43.091, lon: -70.70, sv: "S2" }];
  const fut = Date.now() / 1000 + 3 * 3600;
  w.mission = { surveys: [{ id: "S1", no: 1, water_m: 1.4, settings: { start_t: fut } },
                          { id: "S2", no: 2, water_m: 1.4, settings: { start_t: Date.now() / 1000 + 60 } }] };
  const r = await w.uploadTideRisk(wps);
  const o1 = r && r.over.find((o) => o.s.id === "S1"), o2 = r && r.over.find((o) => o.s.id === "S2");
  const up = grab("doUpload");
  check("10. Upload asks of a survey cut for a later start and sent before it - its start said (`early`), the low "
        + "the one she flies it in NOW, never the start's - and not of one reached within UPLOAD_EARLY_S of its start; "
        + "the question names the start, and the log carries it",
        () => o1 && o1.early === fut && o1.low === 0.1 && o2 && o2.early === null
              && /o\.early \? " for its start, " \+ surgeWhen\(o\.early\) \+ " - sent now, she flies it before then"/.test(up)
              && /\.\.\.\(o\.early \? \{start_t: o\.early\} : \{\}\)/.test(up),
        () => JSON.stringify(r && r.over.map((o) => [o.s.id, o.early, o.low])));
}

// ── 11. the tide strip ──────────────────────────────────────────────────────────────────────────────────────────
{
  const els = {};
  const $ = (q) => els[q] || (els[q] = { innerHTML: "", textContent: "", style: {}, value: "" });
  const reads = [];
  let release = [];
  const W = new Function("$", "reads", "release", "distTo", "\"use strict\";\n" + SPEEDS + WHEN
    + "const WATER_REMOTE_KM = " + REMOTE_KM + "; const fmtDist = (m) => Math.round(m / 1000) + ' km';\n"
    + decls("WATER_ETA_SLACK", "WATER_WINDOW_PAD_S", "WATER_WINDOW_MAX_H", "WATER_SAMPLE_M", "WATER_ALONG_MAX_PTS")
    + "let patStartT = null, patDurH = null, patClip = null, patFunnel = null, lines = [];\n"
    + "const patSourceLines = () => lines; const punchPreM = () => 0; const punchFlightM = () => 3600;\n"
    // (the strip's window is the punch's own: punchOwnM, the drawing up to its duration - phase 2, 2026-11-19)
    + "let punchFlown = null; const punchDrawnM = () => 3600;\n"
    + "const waterSeriesRead = (line, t0, t1) => new Promise((res) => { reads.push({t0, t1}); release.push(res); });\n"
    + fns("fmtLevel", "flightWindow", "punchLevelKey", "punchOwnM", "tideStripReadOnce", "tideStripRefresh", "tideStripSvg",
          "tideStripSay", "renderTideStrip")
    + decls("WATER_SERIES_TIMEOUT_MS")
    + "let tideStrip = null; let tideStripBusy = null, tideStripAgain = false, tideStripDrawn = null;\n"
    + "return { set lines(v){ lines = v; }, set st(v){ patStartT = v; }, get strip(){ return tideStrip; },"
    + "  get busy(){ return tideStripBusy; }, tideStripRefresh, tideStripSay, tideStripSvg, renderTideStrip };");
  const w = W($, reads, release, distTo);
  const L = [[{ lat: 43, lon: -70.7 }, { lat: 43.01, lon: -70.7 }]];
  w.lines = L;
  const t0 = Date.now() / 1000 + 3 * 3600;
  w.st = t0;
  const p1 = w.tideStripRefresh(), p2 = w.tideStripRefresh(), p3 = w.tideStripRefresh();
  const busyNote = $("#sp_tide_note").textContent;
  const ser = [];
  for (let e = t0 - 360; e <= t0 + 3 * 3600 + 360; e += 360) ser.push([e, +(1.2 - 0.0001 * (e - t0)).toFixed(3)]);
  const R = { ok: true, series: ser, start: { t: t0, m: 1.2 }, end: { t: t0 + 3 * 3600, m: 0.12 },
              low: { t: ser[ser.length - 1][0], m: ser[ser.length - 1][1] }, high: { t: ser[0][0], m: ser[0][1] },
              kind: "predicted", points: 4, counted: 3, far: 1, unread: 0 };
  release[0](R);
  await new Promise((r) => setImmediate(r));
  const readsAfterFirst = reads.length;
  release[1] && release[1](R);
  await p1; await p2; await p3;
  const note = $("#sp_tide_note").textContent, svg = $("#sp_tide").innerHTML;
  w.lines = [[{ lat: 43.1, lon: -70.7 }, { lat: 43.11, lon: -70.7 }]];
  w.renderTideStrip();
  const stale = $("#sp_tide_note").textContent, faint = $("#sp_tide").style.opacity;
  const src = grab("tideStripRefresh") + grab("renderTideStrip") + grab("tideStripReadOnce");
  check("11. THE TIDE STRIP: three refreshes asked while one is out read TWICE - the one out, then the card as it "
        + "stands - never three times, and every caller's promise settles; its words say the start, the end, the "
        + "change, the low and the high, and the points it could not draw; the curve is an inline SVG polyline over "
        + "every slot with its low marked; a strip read for another drawing says so and is drawn faint; no timer "
        + "anywhere in it",
        () => reads.length === 2 && readsAfterFirst === 2 && /reading/.test(busyNote) && reads[0].t0 === t0
              && /^Start .* \+1\.20 m → end .* \+0\.12 m \(falls 1\.08 m\); low \+0\.0\d m .*, high \+1\.2\d m/.test(note)
              && /1 of its 4 points have no station within/.test(note)
              && /; its end is 1 h past the survey's own time, a margin;/.test(note)
              && /<svg [^>]*>/.test(svg) && (svg.match(/<polyline points="([^"]+)"/) || [, ""])[1].split(" ").length === ser.length
              && /<circle /.test(svg) && /Read for another drawing/.test(stale) && faint === "0.45"
              && !/setTimeout|setInterval/.test(src),
        () => JSON.stringify({ reads: reads.length, note: note.slice(0, 160), stale: stale.slice(-60), faint }));
  const late = w.tideStripSay(R, { late: true, startT: t0, arrive: t0 + 1800 });
  const gone = w.tideStripSay(R, { passed: true, startT: t0 - 7200 });
  const lake = w.tideStripSay({ ...R, kind: "observed", far: 0 }, null);
  // (a window the 24 h cap cut short has no margin left in it to say; nor has the observed level's flat line)
  const capped = w.tideStripSay(R, { start: true, t0, t1: t0 + 30 * 3600, hours: 24 });
  const lakeWin = w.tideStripSay({ ...R, kind: "observed", far: 0 }, { start: true, t0, t1: t0 + 4 * 3600, hours: 4 });
  check("11b. the strip's note says a start she cannot keep (read from her arrival), one passed, and the Great Lakes' "
        + "observed level standing for the window; a window the 24 h cap cut, or the observed level, claims no margin",
        () => /no sooner than .* after its start .*: read from her arrival/.test(late) && /has passed: read from her arrival/.test(gone)
              && /^Observed \+1\.20 m \(no tide is predicted here/.test(lake)
              && !/a margin/.test(capped) && !/a margin/.test(lakeWin),
        () => [late.slice(-80), gone.slice(-50), lake.slice(0, 50)].join(" | "));
}

// ── 12. the wiring ──────────────────────────────────────────────────────────────────────────────────────────────
{
  const up = grab("doUpload"), cm = grab("commitPattern"), ed = grab("editSurvey"), rs = grab("resetPattern");
  const swc = grab("surveyWindowChanged"), utr = grab("uploadTideRisk"), rph = grab("judgeRedHops"), urp = grab("updatePatReadout");
  const iInk = up.indexOf("await inkYield();"), iWait = up.indexOf("wait = await waitPlan(hold, rd);"), iPlan = up.indexOf("planInsideChart(");
  check("12. THE WIRING: Start and Duration call surveyWindowChanged, which drops the punch and reads the strip; "
        + "↻, Punch Out and ✎ read it; Reset clears the start, the duration and the strip; the readout redraws it; "
        + "Add to plan turns the hold on for a start she waits for; Upload asks where she waits (waitPlan, phase 4) "
        + "after the chart read and before it routes, as one of its reads, a refusal returning before anything is "
        + "sent and a wait point moving the part's end; Upload's tide check passes flightWindow NO "
        + "start; the punch's hops are judged at cardRouteLevel; the server's series is read with trust_km",
        () => /\$\("#sp_start"\)\.onchange = surveyWindowChanged;/.test(H) && /\$\("#sp_dur"\)\.onchange = surveyWindowChanged;/.test(H)
              && /\$\("#sp_tide_ref"\)\.onclick = \(\) => \{ tideStripRefresh\(\); \};/.test(H)
              && /patClip = null; updatePatReadout\(\); render\(\);\s*\n\s*tideStripRefresh\(\);/.test(swc)
              && /\$\("#sp_punch"\)\.onclick = \(\) => \{ punchOutPressed\(\); tideStripRefresh\(\); \};/.test(H)
              && /saveMission\(\); updatePatReadout\(\); render\(\);\s*\n\s*tideStripRefresh\(\);/.test(ed)
              && /patStartT = null; patDurH = null; tideStrip = null;/.test(rs) && /renderTideStrip\(\);/.test(urp)
              && /hold: !!\(editing && editing\.hold\) \|\| startsLater,/.test(cm) && /const startsLater = commitWaitsForStart\(\);/.test(cm)
              && iInk > 0 && iWait > iInk && iPlan > iWait
              && /if\(wait && wait\.refuse\)\{ waitRefused\(wait\); render\(\); return; \}/.test(up.slice(iWait, iPlan))
              && /if\(wait && wait\.to\)\{ wps = waitPart\(hold, wait\);/.test(up.slice(iWait, iPlan))
              && /if\(loiter && surveyStartT\(surveyById\(hold\.held\)\) != null\)\{/.test(up.slice(iInk, iWait))
              && /flightWindow\(cum\[i0 \+ 1\], flightOwnM\(wps\.slice\(i0, i1 \+ 1\), \(a, b\) => !!lineOfLeg\(a, b\)\)\);/.test(utr)
              && /const lv = cardRouteLevel\(\), buf/.test(rph)
              && /"&trust_km=" \+ WATER_REMOTE_KM/.test(grab("waterSeriesRead")),
        () => "ink " + iInk + ", wait " + iWait + ", plan " + iPlan);
}

// ── 13. THE MISSION'S TIDE UNDER THE ROSE (2026-12-15; Andy: "add to compass rose graphic a tide curve - very simple
// with dot at mission start and dot at mission end similar to path planning graphic") ──────────────────────────────
{
  const A = { lat: 43.0, lon: -70.6 }, B = { lat: 43.02, lon: -70.6 }, C = { lat: 43.02, lon: -70.58 };
  const world = (store) => new Function("store", "distTo", "\"use strict\";\n"
    + "let mission = {waypoints: [], surveys: []}, asv = null, S = null, lockTransit = null, UIROLE = 'main';\n"
    + "const V = {HULL_COLOR: null}, getCSS = () => '#ff9d2e';\n"
    + "let split = false, sailHold = false, pending = false, completion = 'loiter', proj = null, route = null, home = null, renders = 0;\n"
    + "const fuelProj = {at: 0}, reads = []; let answer = null;\n"
    + "const lsGet = (k, d) => k in store ? JSON.parse(store[k]) : d, lsSet = (k, v) => { store[k] = JSON.stringify(v); };\n"
    + "const heldSplitRun = () => split, sailOwnsHold = () => sailHold, rthPending = () => pending, runCompletion = () => completion;\n"
    + "const fuelProjection = () => proj, indexedRoute = () => route, homeDistFrom = () => home, render = () => { renders++; };\n"
    + "const committedRoleLengths = () => null, waterSeriesRead = async (line, t0, t1) => { reads.push([t0, t1]); return answer(t0, t1); };\n"
    + SPEEDS + decls("ROSE_TIDE", "ROSE_TIDE_INK", "ROSE_TIDE_MIN_M", "ROSE_TIDE_SPAN_S", "ROSE_TIDE_LEAD_S", "ROSE_TIDE_LEAD", "ROSE_TIDE_DAY_S", "ROSE_TIDE_DAYS",
                     "ROSE_TIDE_EVERY_S", "ROSE_TIDE_TTL_S", "ROSE_RUN_KEY", "WATER_SAMPLE_M", "WATER_ALONG_MAX_PTS",
                     "tideRun", "tideBoot", "tideEnd", "roseTide")
    + fns("surveyById", "surveyStartT", "samplePts", "rosePlanKey", "roseTideMark", "rosePlanTimes", "roseRunEnd",
          "roseTideWindow", "roseTideTick", "roseTideRead", "roseTideShape", "drawRoseTide", "hullColor", "glyphOutline")
    + "return { reads, mark: (s, t) => { S = s; roseTideMark(s, t); return tideRun && {...tideRun}; }, roseTideShape, drawRoseTide,\n"
    + "  win: (s, t) => { S = s; return roseTideWindow(t); }, tick: s => { S = s; roseTideTick(s); }, read: (w, t) => roseTideRead(w, t),\n"
    + "  tide: () => roseTide, view: v => { if(v !== undefined) roseTideView = v; return roseTideView; }, put: t => { roseTide = t; }, set: o => {\n"
    + "    if('wps' in o) mission.waypoints = o.wps; if('surveys' in o) mission.surveys = o.surveys; if('asv' in o) asv = o.asv;\n"
    + "    if('split' in o) split = o.split; if('sailHold' in o) sailHold = o.sailHold; if('pending' in o) pending = o.pending;\n"
    + "    if('lock' in o) lockTransit = o.lock; if('completion' in o) completion = o.completion; if('proj' in o) proj = o.proj;\n"
    + "    if('at' in o) fuelProj.at = o.at; if('route' in o) route = o.route; if('home' in o) home = o.home; if('answer' in o) answer = o.answer;\n"
    + "    if('role' in o) UIROLE = o.role; if('hull' in o) V.HULL_COLOR = o.hull; } };")(store, distTo);
  const fr = (run, seq, behavior, holding, o) => ({ boot_id: "b", run, run_seq: seq, behavior, status: { holding: !!holding }, ...o });

  // a survey, a pause, the guard's hold and her own way on; the RTH at its end; then a second survey from home, where the
  // console still reads "running" (she station-keeps): the run clock's job never stops there, a mission does
  const w = world({});
  w.set({ wps: [A, B, C] });
  const idle = w.mark(fr("idle", 0, "survey"), 1000);
  const go = w.mark(fr("running", 1, "survey"), 2000), paused = w.mark(fr("paused", 1, "survey"), 2500);
  w.mark(fr("running", 2, "hold"), 3000); w.mark(fr("running", 2, "hold", true), 3100);
  const on = w.mark(fr("running", 3, "survey"), 3200);
  w.set({ pending: true });
  const atEnd = w.mark(fr("running", 3, "survey", true), 5000);
  w.set({ pending: false });
  w.mark(fr("running", 4, "rth"), 5001);
  const homeward = w.mark(fr("running", 4, "rth"), 5100), docked = w.mark(fr("running", 4, "rth", true), 7000);
  const still = w.mark(fr("running", 4, "rth", true), 7500), held = w.mark(fr("running", 5, "hold"), 7600);
  const next = w.mark(fr("running", 6, "goto"), 9000);
  const stop = w.mark(fr("stopped", 6, "goto"), 9500), reset = w.mark({ ...fr("idle", 0, "survey"), boot_id: "c" }, 9600);
  check("13. A MISSION begins at the motion given from rest, and keeps its start through a pause, the guard's hold and "
        + "the RTH at its end; it ends where she arrives and holds (home, when End of plan is RTH), or at a Stop, and a "
        + "Hold there does not open it again; the next motion given there begins another; a new boat has none",
        () => idle === null && go.t0 === 2000 && go.t1 === null && go.plan && paused.t1 === null && on.t0 === 2000 && on.t1 === null
              && atEnd.t1 === null && homeward.t0 === 2000 && homeward.t1 === null && docked.t1 === 7000 && still.t1 === 7000
              && held.t0 === 2000 && held.t1 === 7000 && next.t0 === 9000 && next.t1 === null && next.plan === null
              && stop.t1 === 9500 && reset === null,
        () => JSON.stringify({ go, on, homeward, docked, held, next, stop, reset }));
  const inner = ["split", "sailHold", "lock"].map((k) => {
    const v = world({}); v.mark(fr("idle", 0, "survey"), 0); v.mark(fr("running", 1, "survey"), 10);
    v.set({ [k]: true }); v.mark(fr("running", 1, "survey", true), 20); v.set({ [k]: null });
    return v.mark(fr("running", 2, "survey"), 30).t0; });

  const store = {}, r1 = world(store);
  r1.mark(fr("idle", 0, "survey"), 1000); r1.mark(fr("running", 1, "goto"), 2000);
  const back = world(store).mark(fr("running", 1, "goto"), 4000);
  const missed = world(store).mark(fr("running", 2, "goto"), 4000), other = world({}).mark(fr("running", 1, "goto"), 4000);
  check("13b. a hold INSIDE a plan - before a survey, a passage's, a lock's - ends nothing; a reload keeps the start; a "
        + "page that missed the start (another browser, or motions while it was shut) claims none",
        () => inner.every((t) => t === 10) && back.t0 === 2000 && missed.t0 === null && missed.t1 === null && other.t0 === null,
        () => JSON.stringify({ inner, back, missed, other }));

  const p = world({}), idleS = fr("idle", 0, "survey", false, { completion: "rth", home: A }), len = distTo(A, B) + distTo(B, C);
  p.mark(idleS, 1000);
  const noFix = p.win(idleS, 1000);
  p.set({ asv: { lat: 42.99, lon: -70.6 } });
  const none = p.win(idleS, 1000);
  p.set({ wps: [A, B, C], asv: { lat: 42.99, lon: -70.6 }, home: { m: 6000 } });
  const app = distTo({ lat: 42.99, lon: -70.6 }, A) / 3.0, plan = p.win(idleS, 1000);
  const stay = p.win({ ...idleS, completion: "loiter" }, 1000);
  p.set({ wps: [{ ...A, sv: "s1" }, B, C], surveys: [{ id: "s1", settings: { start_t: 20000 } }] });
  const later = p.win(idleS, 1000);
  const run = fr("running", 1, "survey", false, { completion: "rth", home: A });
  p.mark(run, 2000);
  p.set({ route: [A, B], proj: { legs: 2, seconds: 3600, home: { m: 5144.44, twKn: 10 } }, at: 2100 * 1000 });
  const live = p.win(run, 2105);
  p.set({ completion: "repeat" }); const lap = p.win(run, 2105); p.set({ completion: "loiter" });
  p.mark(fr("stopped", 1, "survey"), 6000);
  const flown = p.win(fr("stopped", 1, "survey"), 8000);
  p.set({ wps: [A, C] });
  const fresh = p.win(fr("stopped", 1, "survey"), 8000);
  p.set({ proj: { legs: 2, seconds: 100000, home: null }, at: 8000 * 1000 });
  p.mark(fr("running", 2, "goto"), 8000);
  const long = p.win(fr("running", 2, "goto"), 8001);
  const near = (a, b) => Math.abs(a - b) < 1;
  check("13c. ITS TWO TIMES: with no mission neither, and the tide round now where she lies; a plan not flown, from now - or its first survey's start - over its "
        + "approach, its length and, with End of plan RTH, home; under way, the fuel row's own walk and way home; none "
        + "at the end of a repeating run; once flown, as it was flown, until another plan is drawn. The curve spans one tide "
        + "at least with the mission in its middle, and 1.5 h or 0.15 of it either side of a longer one",
        () => noFix === null && none.none && none.t0 === null && none.t1 === null && near(1000 - none.a, 22356) && near(none.b - 1000, 22356)
              && none.key === "42.99,-70.60;42.99,-70.60" && !plan.none && !live.none && !flown.none && plan.t0 === 1000 && near(plan.t1, 1000 + app + len / 1.5 + 2000) && near(stay.t1, plan.t1 - 2000)
              && later.t0 === 20000 && near(later.t1, 20000 + len / 1.5 + 2000) && live.t0 === 2000 && near(live.t1, 2100 + 3600 + 1000)
              && lap.t0 === 2000 && lap.t1 === null && lap.b > 2105 && flown.t0 === 2000 && flown.t1 === 6000 && fresh.t0 === 8000
              && near(plan.b - plan.a, 44712) && near(plan.t0 - plan.a, plan.b - plan.t1)
              && near(long.t1, 108000) && near(long.t0 - long.a, 15000) && near(long.b - long.t1, 15000),
        () => JSON.stringify({ plan: [plan.t0, plan.t1 | 0], live: [live.t0, live.t1 | 0], lap: lap.t1, flown: [flown.t0, flown.t1] }));

  // THE BOAT'S DOT (Andy, 2026-12-16: "Add a dot with the same color as the ASV icon to show where the vehicle is on the tide
  // cycle"): it stands at now, so now has to be on the curve - hours after a mission, and days into a long one
  const H = 3600, D3 = 3 * 86400, side = (v, now) => now - v.a >= 5400 - 1 && v.b - now >= 5400 - 1 && v.now === now;
  const stopped = fr("stopped", 1, "survey"), f = world({});
  f.set({ asv: A, wps: [A, B, C], home: null });
  f.mark(fr("idle", 0, "survey"), 1000); f.mark(fr("running", 1, "survey"), 2000); f.mark(stopped, 6000);
  const soon = f.win(stopped, 6000 + 60), nextDay = f.win(stopped, 6000 + 20 * H), week = f.win(stopped, 6000 + 168 * H);
  const g = world({}); g.set({ asv: A, wps: [{ ...A, sv: "s1" }, B, C], home: null }); g.mark(idleS, 1000);
  const ahead = (h) => { g.set({ surveys: [{ id: "s1", settings: { start_t: 1000 + h * H } }] }); return g.win({ ...idleS, completion: "loiter" }, 1000); };
  const tomorrow = ahead(20), farOff = ahead(240);
  g.set({ proj: { legs: 2, seconds: 10 * 24 * H, home: null }, at: 1000 * 1000, route: [A, B] }); g.mark(fr("running", 1, "survey"), 1000);
  const days = [0, 1, 2, 3, 5, 9].map((n) => [g.win(fr("running", 1, "survey"), 1000 + n * 24 * H), 1000 + n * 24 * H]);
  check("13g. NOW IS ON THE CURVE, 1.5 h of water either side of it: with no mission, planned from now, under way and just flown, the "
        + "curve as it was; a day after a mission, reaching on to now with the mission still on it; a survey to start "
        + "tomorrow, reaching back; past three days the oldest water goes, not now; only a start days off keeps its own water",
        () => side(none, 1000) && side(plan, 1000) && side(live, 2105) && side(soon, 6060) && near(soon.b - soon.a, 44712)
              && side(nextDay, 6000 + 20 * H) && nextDay.a === soon.a && nextDay.t0 === 2000 && nextDay.t1 === 6000
              && side(week, 6000 + 168 * H) && near(week.b - week.a, D3) && week.a > 6000
              && side(tomorrow, 1000) && tomorrow.t1 < tomorrow.b && tomorrow.b - tomorrow.a < D3
              && farOff.a > 1000 && near(farOff.t0 - farOff.a, farOff.b - farOff.t1)
              && days.every(([v, t]) => side(v, t) && near(v.b - v.a, D3)) && days[0][0].t0 > days[0][0].a && days[5][0].t0 < days[5][0].a,
        () => JSON.stringify({ soon: (soon.b - soon.a) / H, nextDay: (nextDay.b - nextDay.a) / H, week: (week.b - week.a) / H,
                               tomorrow: (tomorrow.b - tomorrow.a) / H, days: days.map(([v, t]) => +((t - v.a) / H).toFixed(1)) }));

  // A MISSION OF WEEKS (Andy, 2026-12-19, an 828 h survey two minutes old: "The tide curve in the compass rose display is
  // not placing the start point at the proper place, or it has become inverted"). Its 0.15 either side was more than the
  // curve's three days, so the three days drawn were the ones BEFORE the start and the start dot stood at the right end.
  const weeks = (hours, begun) => {
    const v = world({}); v.set({ asv: A, wps: [A, B, C], home: null, route: [A, B] }); v.mark(fr("idle", 0, "survey"), 1000);
    if (!begun){ v.set({ wps: [A, { lat: A.lat + hours * H * 1.5 / 111320, lon: A.lon }] }); return v.win(fr("idle", 0, "survey"), 1000); }
    v.set({ proj: { legs: 2, seconds: hours * H, home: null }, at: 1000 * 1000 }); v.mark(fr("running", 1, "survey"), 1000);
    return v.win(fr("running", 1, "survey"), 1000 + 120);
  };
  const lefts = [[828, true], [200, true], [72, true], [60, true], [828, false]].map(([h, begun]) => {
    const v = weeks(h, begun); return { h, lead: v.t0 - v.a, span: v.b - v.a, ahead: v.b - v.now, long: v.t1 - v.t0 }; });
  check("13g2. A MISSION LONGER THAN THE CURVE MAY BE starts 1.5 h in from its left, under way or planned from now, and the "
        + "curve runs on three days from there; one that just fits keeps what room there is either side, never more",
        () => lefts.filter((z) => z.h >= 72).every((z) => near(z.lead, 5400) && near(z.span, D3) && z.ahead > D3 - 3 * H)
              && near(lefts[3].lead, (D3 - lefts[3].long) / 2) && near(lefts[3].span, D3) && lefts[3].lead > 5400,
        () => JSON.stringify(lefts.map((z) => ({ h: z.h, leadH: +(z.lead / H).toFixed(2), spanH: +(z.span / H).toFixed(1) }))));

  const tide = (a, b, amp) => { const o = []; for (let e = a; e <= b; e += 360) o.push([e, amp * Math.sin(e / 44712 * 2 * Math.PI)]); return o; };
  const W = { t0: 10000, t1: 24000, a: 4600, b: 29400 };
  const big = w.roseTideShape(tide(4000, 33000, 1.5), W), flat = w.roseTideShape(tide(4000, 33000, 0.05), W);
  const short = w.roseTideShape(tide(4000, 20000, 1.5), W), noStart = w.roseTideShape(tide(4000, 33000, 1.5), { ...W, t0: null });
  const ys = (q) => q.pts.map((z) => z.y), span = (q) => Math.max(...ys(q)) - Math.min(...ys(q));
  const crest = (q) => q.pts.reduce((m, z) => z.y < m.y ? z : m);
  const yOf = (q, d) => { const i = q.pts.findIndex((z) => z.x >= d.x); return Math.min(Math.abs(q.pts[i].y - d.y), Math.abs(q.pts[i - 1].y - d.y)); };
  check("13d. THE CURVE: its dots are on it at the two times, the mission's part runs from one to the other, high water is "
        + "at the top, and it fills its height only for a meter of water or more - 10 cm of tide looks flat; a time past "
        + "the water read, or not known, has no dot; no water, no curve",
        () => near(big.start.x * 24800, 5400) && near(big.end.x * 24800, 19400) && yOf(big, big.start) < 0.05 && yOf(big, big.end) < 0.05
              && big.run[0].x === big.start.x && big.run[big.run.length - 1].x === big.end.x && Math.abs(span(big) - 1) < 1e-9
              && Math.abs(crest(big).x * 24800 + 4600 - 11178) <= 180          // (a quarter of 44712 s; a slot is 360 s)
              && span(flat) < 0.11 && ys(flat).every((y) => y > 0.4 && y < 0.6)
              && short.start && short.end === null && noStart.start === null && noStart.end
              && w.roseTideShape([], W) === null && w.roseTideShape(tide(90000, 95000, 1), W) === null,
        () => JSON.stringify({ start: big.start, end: big.end, span: span(big), flat: span(flat) }));

  const d = world({}), ok = (t0, t1) => ({ ok: true, series: tide(Math.floor(t0 / 360) * 360 - 360, t1 + 360, 1) });
  d.set({ answer: ok });
  const day2 = { key: "k", a: 0, b: 30 * 3600, route: [A] };
  await d.read(day2, 100);
  const n1 = d.reads.length, ser = d.tide().series;
  await d.read(day2, 200); await d.read({ ...day2, b: day2.b + 1800 }, 300);
  const n2 = d.reads.length;
  await d.read({ ...day2, b: day2.b + 7200 }, 400);
  const n3 = d.reads.length;
  d.set({ answer: () => ({ ok: false, note: "offline" }) });
  await d.read(day2, 400 + 3601);
  const keptTide = d.tide(), n4 = d.reads.length;
  await d.read(day2, 400 + 3700);
  const n5 = d.reads.length;
  await d.read({ ...day2, key: "other" }, 5000);
  check("13e. THE READ: a day at a time, joined in order with no slot twice; not again while it covers the mission, and "
        + "again when it does not or in an hour; one that fails leaves the curve held for the same water, and is not "
        + "asked again at once; for other water it says it was not read",
        () => n1 === 2 && d.reads[0][1] === 86400 && d.reads[1][1] === day2.b + 3600 && ser.every((x, i) => !i || x[0] > ser[i - 1][0])
              && n2 === n1 && n3 === n1 + 2 && n4 === n3 + 1 && keptTide.series.length > 300 && !keptTide.note && n5 === n4
              && d.tide().note === "offline" && d.tide().key === "other",
        () => JSON.stringify({ n1, n2, n3, n4, n5, kept: keptTide.series.length, note: d.tide().note }));

  const pen = () => { const log = []; return { log, beginPath() { this.p = 0; }, moveTo() { this.p++; }, lineTo() { this.p++; },
    stroke() { log.push(["line", this.p, this.strokeStyle, this.lineWidth]); }, arc(x, y, r) { log.push(["dot", x, y, r]); },
    fill() { log[log.length - 1].push(this.fillStyle); }, strokeText() {}, fillText(t) { log.push(["text", t, this.fillStyle]); } }; };
  const draw = (view, t) => { d.view(view); d.put(t); const c = pen(); d.drawRoseTide(c, 100, 250); return c.log; };
  const good = draw({ ...W, key: "k" }, { key: "k", series: tide(4000, 33000, 1.5), note: null });
  const dots = good.filter((x) => x[0] === "dot"), away = draw({ ...W, key: "k" }, { key: "z", series: tide(4000, 33000, 1.5), note: null });
  // WITH NO MISSION: the curve alone. And a line that reads on white water, where its halo is nothing: the first one was 2 px
  // at half strength, and read as a depth contour on his chart (2026-12-15).
  const bare = draw({ ...W, t0: null, t1: null, none: true, key: "k" }, { key: "k", series: tide(4000, 33000, 1.5), note: null });
  const ink = (x) => { const c = x[2].match(/[\d.]+/g).map(Number), v = c.slice(0, 3).map((u) => (u * c[3] + 255 * (1 - c[3])) / 255)
    .map((u) => u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4)); return 1.05 / (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] + 0.05); };
  const thin = bare[1], heavy = good[2];
  // ... in ONE color, its dots' and its words' too, and no reading's: that far from each in red, green and blue together
  const rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number), inks = new Function(decls("ROSE_WIND", "ROSE_TIDE_INK")
    + "return {tide: ROSE_TIDE_INK, others: [ROSE_WIND, ROSE_CURRENT, ROSE_SET]};")();
  const apart = inks.others.map((o) => Math.hypot(...rgb(o).map((v, i) => v - rgb(inks.tide)[i])));
  const unread = draw({ ...W, key: "k" }, { key: "k", series: [], note: "offline" }), noView = draw(null, { key: "k", series: [], note: null });
  const rose = grab("drawWindRose"), q = new Function("\"use strict\";\n" + decls("ROSE_TIDE") + "return ROSE_TIDE;")();
  const quiet = world({}); quiet.set({ role: "controls", wps: [A, B], asv: A, answer: ok });
  quiet.tick(fr("idle", 0, "survey", false, { server_t: 1000 }));
  check("13f. WHAT IS DRAWN: the curve alone with no mission; with one, its part heavier and two dots, left to right, inside its own box; never a curve read for other "
        + "water; 'tide not read' where the read failed; nothing before her first fix; its line 3 px at least, dark on white water, in one color that is no reading's. Under the rose's last reading, on every "
        + "frame and after the clearance guard, and in the window with the chart alone",
        () => dots.length === 2 && dots[0][1] < dots[1][1] && dots.every((x) => Math.abs(x[1]) <= 100 * q.w && x[2] >= 250 && x[2] <= 250 + 100 * q.h)
              && good.filter((x) => x[0] === "line").length === 5 && !away.length && !noView.length
              && bare.length === 2 && bare.every((x) => x[0] === "line" && x[1] > 50) && thin[3] >= 100 * 3 / 92 && ink(thin) >= 5
              && heavy[3] >= 1.5 * thin[3] && thin[2] === inks.tide && heavy[2] === inks.tide && unread[0][2] === inks.tide
              && apart.every((v) => v > 100)
              && unread.length === 1 && unread[0][1] === "tide not read"
              && /drawRoseTide\(ctx, R, R\*\(ROSE_READ\[rows - 1\] \+ 0\.20 \+ ROSE_TIDE\.gap\)\);\s*ctx\.restore\(\);\s*\}$/.test(rose)
              && /\n    clearanceGuard\(\);[\s\S]*\n  try\{ roseTideTick\(s\); \}catch\(e\)\{ console\.error\(e\); \}[^\n]*\n\}$/.test(grab("onState"))
              && quiet.view() === null,
        () => JSON.stringify({ dots, unread, bare: bare.length, thin: [thin[3], +ink(thin).toFixed(1)], heavy: heavy[3], apart: apart.map(Math.round) }));
  // the boat's dot: one more, on top, at now, in the icon's own color and edge for every hull; over the mission's start - a
  // plan from now - that dot is wider than hers, so both show; off the water read, none
  const sea = { key: "k", series: tide(4000, 33000, 1.5), note: null }, only = (l) => l.filter((x) => x[0] === "dot");
  const boatAt = (now, hull, o) => { d.set({ hull }); return draw({ ...W, key: "k", now, ...o }, sea); };
  const glyph = new Function(grab("glyphOutline") + "\nreturn glyphOutline;")();
  const hulls = ["#d0342c", "#4aa3df", "#ffd400", "#101820", null].map((h) => [h || "#ff9d2e", boatAt(17000, h)]);
  const atStart = only(boatAt(10000, "#d0342c")), atEnd2 = only(boatAt(24000, "#d0342c")), gone = only(boatAt(99000, "#d0342c"));
  const alone = only(boatAt(17000, "#d0342c", { t0: null, t1: null, none: true })), hers = only(hulls[0][1])[2];
  const onCurve = w.roseTideShape(sea.series, { ...W, now: 17000 });
  check("13h. THE BOAT'S DOT: on the curve at now, in the chart icon's color and edge whatever the hull, drawn last and on top, "
        + "between the mission's two, which stay violet; with no mission, the only one; on the mission's start or end, a "
        + "violet ring round hers; past the water read, none",
        () => near(onCurve.boat.x * 24800, 12400) && yOf(onCurve, onCurve.boat) < 0.05
              && hulls.every(([c, l]) => { const o = only(l), e = l[l.length - 1]; return o.length === 3 && o[2][4] === c && l[l.length - 2] === o[2]
                   && e[0] === "line" && e[2] === glyph(c) && o[0][4] === inks.tide && o[1][4] === inks.tide && o[0][1] < o[2][1] && o[2][1] < o[1][1]; })
              && near(hers[1], (onCurve.boat.x * 2 - 1) * 100 * q.w) && near(hers[2], 250 + onCurve.boat.y * 100 * q.h)
              && alone.length === 1 && alone[0][4] === "#d0342c" && gone.length === 2 && gone.every((x) => x[4] === inks.tide)
              && atStart.length === 3 && atStart[0][1] === atStart[2][1] && atStart[0][3] >= atStart[2][3] + 4 && atStart[1][3] < atStart[2][3]
              && atEnd2[1][3] >= atEnd2[2][3] + 4 && atEnd2[0][3] < atEnd2[2][3],
        () => JSON.stringify({ hers, alone, atStart, gone: gone.length }));
}

finished = true;
console.log("\n" + (fails ? fails + " CHECK(S) FAILED (" + ran + " ran)" : "all checks passed (" + ran + ")"));
process.exit(fails ? 1 : 0);
})();
