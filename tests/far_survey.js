// tests/far_survey.js - the way out to a plan that starts far from her is a passage.
//
// The operator, 2026-12-23: "The limit for transit to a survey area is not making sense. If a survey area is any given
// distance, the goto or transit or passage mode should be selected for the ASV to achieve arrival at the survey area and
// RTH." An Upload whose plan started past the reach of a routed approach (the page's RTH_MAX_M) was refused, while a
// Go-To and a Return-to-Home past the same reach were planned as passages. Now Upload plans a passage to the plan's first
// waypoint and sends nothing, Start sails it, and at its arrival the console uploads the plan and starts it.
//
// DRIVEN: static/js/outbound.js directly; then the page's own uploadTooFar, uploadFarPassage, outboundStaged,
// outboundFigures, uploadByPassage, outboundStart, outboundTick, outboundArrive, sailPassage, sailAtEnd, sailOwnsHold,
// passageTick, startRun and tileRunNow in a world of their own. What the world stands in for is what those functions
// only read or call: her fix and the console's state, the plan, the passage planner (planPassageNow, sailRefusal, the
// section's send), Upload and Start where the function under test calls them, and the page's banner, note and record.
// The console's check of the saved record is asv_console.py's own _check_passage.
//
//   1-1b    which way out: the routed approach, a passage, refused; and a distance nobody measured
//   2-2b    the fuel of the errand: what the passage leaves for the survey once the way home is charged
//   3-3b    the record's states, and the hand-over's step on a frame
//   4       the words, exactly
//   5-5c    the page's choice: its own reach, its own refusal of a passage; and the refusal's words
//   6-6e    Upload: the passage planned to the plan's first waypoint and staged, nothing sent; what stages nothing
//   7-7d    a staged way out voided: the passage replaced, a new motion, another Upload
//   8-8f    Start's question and its send: the passage sailed with the plan behind it; Cancel; a plan that moved
//   9-9d    startRun: a staged way out is what Start sends, before a pause's resume and whatever a caller confirmed;
//           with none it starts as before; the arrival's own Start names itself and releases no stand-down
//   10-10c  sailPassage: the record carries what follows it, the banner says so, and it answers whether it was sent
//   11-11d  the hold at the arrival is the passage's while the hand-over is pending, End of plan's once it is not
//   12-12b  the banner at the arrival
//   13-13e  the hand-over on a frame: sent, left for another motion or a run that ended, given up, never twice at once
//   14-14j  the hand-over itself: Upload from the survey with no question, Start, and what withdraws or fails it
//   15-15b  the Start button's gate, and the Tiles card's reading of a tile whose way out is a passage
//   16-16b  the console takes the record, and refuses one that is not one
//   17      the wiring: the module in the page, Upload's branch in its place
//
//   node tests/far_survey.js      # exit 0 = pass, 1 = fail   (stdlib Node; 16 runs Python)
//
// Upload's own branch - a far plan handed to uploadByPassage, a Continue's part and the arrival's upload not - is driven
// through the page's doUpload in tests/pause_resume.js 1c5-1c9.
//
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
const O = require(path.join(APP, "static", "js", "outbound.js"));
const GEO = require(path.join(APP, "static", "js", "geodesy.js"));
const SVS = require(path.join(APP, "static", "js", "surveys.js"));

let fails = 0, ran = 0;
async function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? await cond() : cond);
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
const num = (re) => { const m = re.exec(H); if (!m) throw new Error("test setup: " + re + " not found in the page"); return m[1]; };
const tick = () => new Promise((r) => setImmediate(r));

// ── the page's own numbers ──────────────────────────────────────────────────────────────────────────────────────────
const NOGO_RADIUS_M = Number(num(/^const NOGO_RADIUS_M = (\d+);/m));
// eslint-disable-next-line no-eval
const REACH = eval(num(/^const RTH_MAX_M = ([^;]*);/m));
const END_M = Number(num(/^const PASSAGE_END_M = ([\d.]+);/m));
const HOLD_NEAR_M = Number(num(/^const PASSAGE_HOLD_NEAR_M = ([\d.]+);/m));

const HERE = { lat: 43.07, lon: -70.71 };
const north = (m) => GEO.fromEN(0, m, HERE);                       // a point m meters north of her
const FAR = north(REACH * 1.2), NEAR = north(REACH * 0.8);
const MODEL = { kind: "fuel", unit: "L", full: 250, floor: 12.5, reserve: 47.5 };

/**
 * A world for the page's functions: every name they read or call, with the functions under test lifted from the page.
 * `real` names the functions that are the page's own where another function under test calls them (the rest answer
 * from `hook`). Read and written from outside through get / set.
 */
function world(real = {}) {
  const { OUTBOUND, OUTBOUND_MODE, OUTBOUND_STATE, OUTBOUND_TITLE, outboundMode, outboundFuel, outboundPending, outboundStep,
          outboundStagedSay, outboundAskSay, outboundNotStagedSay, outboundRefusedSay, outboundStartRefusedSay,
          outboundUnderWaySay, outboundArrivedSay, outboundStartedSay, outboundFailedSay, outboundLeftSay, outboundLineSay } = O;
  const { distTo } = GEO, { waypointsFrom, surveyLabel } = SVS;
  const RTH_MAX_M = REACH, PASSAGE_END_M = END_M, PASSAGE_HOLD_NEAR_M = HOLD_NEAR_M, PASSAGE_RETRY_MS = 60000, CHART_READ_GONE_MS = 1000;
  const SUP_RELEASE = { supervisor_release: true };
  const banners = [], notes = [], logs = [], cmds = [], calls = [], asks = [];
  let asv = { ...HERE }, S = { armed: true, estop: false, run: "idle", run_seq: 7, status: {}, completion: "rth", mode: "sim" };
  let mission = { waypoints: [{ ...FAR, sv: "S1" }, { ...north(REACH * 1.2 + 500), sv: "S1" }],
                  surveys: [{ id: "S1", no: 1, name: "far box" }], lines: [], passage: null };
  let passage = null, passageWps = [], passageBusy = false, passageGen = 0, passagePreRead = null;
  let nogo = { ready: true }, routeStopGen = 0, routeStopName = null, continueStagedAt = 0, pendingNext = null;
  let sailBusy = false, sailTriedAt = 0, lockTransit = null, planIntent = null, guardActedAt = 0, runRoute = null;
  let pauseMark = null, resumeSlow = false, escapeThrottle = false, commandedSpeed = null, speedWant = null;
  let tileSent = null, runLineIdx = -1, lastRunLine = -1, supervises = true, armedOk = true;
  let answer = true, waits = 0;
  const window = { _wpIndex: 0 }, performance = { now: () => 1000 };
  // what the stand-ins answer, each replaced by a check that wants another answer
  const hook = {
    passageRefusal: () => null, sailRefusal: () => null,
    planPassageNow: async () => { passage = plan(); },
    sailPassage: async () => true, doUpload: async () => true, startRun: async () => true,
    sailSend: async () => ({ route: [{ ...HERE }, { ...FAR }], water: { say: "MLLW +1.0 m", m: 1 }, held: "" }),
    duringAsk: null, onWait: null,
  };
  const plan = (o = {}) => ({ model: MODEL, lengthM: 61000, twKn: 10, level0: 200, sections: [{ from: HERE, to: FAR, via: [], end: "port", port: 1, lengthM: 61000 }],
    points: [{ ...HERE, port: true, t: 0 }, { ...FAR, port: true, t: 1 }], legs: [{}], fuelLegs: [{}],
    fuel: [{ start: 200, used: 30, arrive: 170, ok: true, hours: 3.3 }], ...o });
  const fmtDist = (m) => (m / 1000).toFixed(1) + " km", fmtDur = (s) => Math.round(s / 60) + " min";
  const fuelFmt = (m, x) => x.toFixed(1) + " " + m.unit;
  const showBanner = (t) => banners.push(t), flashNote = (t) => notes.push(t), sayUnlessAlarm = (t) => { banners.push(t); return true; };
  const logClient = (kind, o) => logs.push({ kind, o });
  const applyCmdState = () => {}, render = () => {}, updateTransitPanel = () => {}, saveMission = () => { calls.push("save"); };
  const guiConfirm = async (title, msg, opts) => { asks.push({ title, msg, opts }); if (hook.duringAsk) hook.duringAsk(); await tick(); return answer; };
  const passageRefusal = () => hook.passageRefusal(), sailRefusal = (p) => hook.sailRefusal(p);
  const passageEdited = () => { passageGen++; passage = null; calls.push("edited"); };
  const planPassageNow = async (again) => { calls.push({ plan: again, wps: passageWps.map((p) => ({ ...p })) }); await tick(); await hook.planPassageNow(); };
  const canCommand = () => !!(S.armed && !S.estop) && supervises, supervising = () => supervises;
  const surveyById = (id) => (mission.surveys || []).find((x) => x.id === id) || null;
  const setTimeout = (f) => { waits++; if (hook.onWait) hook.onWait(waits); f(); };   // the model's wait, a second at a time
  const lockEnd = () => {}, newMission = () => { calls.push("newMission"); }, lateKeeps = () => "";
  // (the forecast along a passage, 2026-12-28, is not in this world: Sail passage's look at it goes ahead and none is
  //  carried to the passage sailed - tests/passage_wx.js drives the page's own)
  const sailWxCheck = async () => true, sailWxCarry = () => {}, passageWxSailed = () => {};
  const endWaitShown = () => null, rthPending = () => S.completion === "rth";
  const sailRejoinTick = () => { calls.push("rejoin"); }, sailBreakOff = () => { calls.push("breakoff"); };
  const sailGuardQuiet = () => true, sailAppend = async () => { calls.push("append"); };
  const sailSend = async (...a) => { calls.push({ sailSend: a[1] }); await tick(); return hook.sailSend(...a); };
  const resumeRun = async () => { calls.push("resume"); return true; }, preflightAsk = async () => null;
  const cmd = async (p, b, issuer) => { cmds.push({ p, b, issuer }); await tick(); return { ok: true }; };
  const took = (r) => !!(r && r.ok), notTookSay = () => "";
  /* eslint-disable no-eval */
  const page = (n) => eval("(" + grab(n) + ")");
  let outbound = null, outboundBusy = false;
  const uploadTooFar = page("uploadTooFar"), uploadFarPassage = page("uploadFarPassage"), outboundStaged = page("outboundStaged");
  const outboundDrop = page("outboundDrop"), outboundWhat = page("outboundWhat"), outboundFigures = page("outboundFigures");
  const uploadByPassage = page("uploadByPassage"), outboundThen = page("outboundThen"), outboundEnd = page("outboundEnd");
  const outboundStart = real.outboundStart === false ? async (ob) => { calls.push({ outboundStart: ob }); return "sailed"; } : page("outboundStart");
  const outboundArrive = real.outboundArrive === false ? async (P) => { calls.push({ arrive: P.id }); } : page("outboundArrive");
  const outboundTick = page("outboundTick");
  const sailArrival = page("sailArrival"), sailRejoinHere = page("sailRejoinHere"), sailOwnsHold = page("sailOwnsHold");
  const sailOwns = page("sailOwns"), sailEndKind = page("sailEndKind"), sailPortName = page("sailPortName"), sailAtEnd = page("sailAtEnd");
  const sailRecord = page("sailRecord"), passageTick = page("passageTick"), tileRunNow = page("tileRunNow");
  const sailPassage = real.sailPassage ? page("sailPassage") : async (o) => { calls.push({ sailPassage: o }); await tick(); return hook.sailPassage(o); };
  const doUpload = async (o) => { calls.push({ doUpload: o }); await tick(); return hook.doUpload(o); };
  const startRun = real.startRun ? page("startRun") : async (o) => { calls.push({ startRun: o }); await tick(); return hook.startRun(o); };
  return {
    banners, notes, logs, cmds, calls, asks, hook, plan,
    fn: { uploadTooFar, uploadFarPassage, outboundStaged, outboundDrop, outboundFigures, uploadByPassage, outboundStart, outboundTick,
          outboundArrive, sailOwnsHold, sailAtEnd, sailPassage, passageTick, startRun, tileRunNow, sailRecord },
    get: (k) => eval(k), set: (k, v) => { eval(k + " = v"); },
    reset: () => { banners.length = notes.length = logs.length = cmds.length = calls.length = asks.length = 0; },
  };
  /* eslint-enable no-eval */
}
/** A passage record at its arrival, sailed for S1: its last section sent, she holding at its end. */
function arrived(W, then) {
  const P = W.fn.sailRecord(W.plan());
  P.sent = 0; P.sec = 0; P.state = "done"; P.route = [{ ...HERE }, { ...FAR }]; P.end = { ...FAR };
  if (then !== null) P.then = { fromSv: "S1", what: "S1 far box", state: "wait", tries: 0, seq: null, ...(then || {}) };
  W.set("mission", { ...W.get("mission"), passage: P });
  W.set("asv", { ...FAR }); W.set("runRoute", P.route.slice());
  W.set("S", { ...W.get("S"), run: "running", behavior: "transit", wp_total: 2, status: { holding: true } });
  return P;
}

(async () => {
  // ── 1. which way out ────────────────────────────────────────────────────────────────────────────────────────────
  await check("1. WHICH WAY OUT (outboundMode): within the reach of a routed approach, and at it, the routed approach; past it a "
        + "PASSAGE on a hull that can plan one, and refused on one that cannot",
        () => O.outboundMode(49999, 50000, null) === "approach" && O.outboundMode(50000, 50000, null) === "approach"
              && O.outboundMode(50001, 50000, null) === "passage" && O.outboundMode(190000, 50000, null) === "passage"
              && O.outboundMode(50001, 50000, "this one runs on a battery") === "refused"
              && O.outboundMode(100, 50000, "this one runs on a battery") === "approach");
  await check("1b. ... and a distance nobody measured is the routed approach: nothing is refused, or sailed, on it",
        () => O.outboundMode(NaN, 50000, null) === "approach" && O.outboundMode(undefined, 50000, "x") === "approach");

  // ── 2. the fuel of the errand ───────────────────────────────────────────────────────────────────────────────────
  await check("2. THE FUEL OF THE ERRAND (outboundFuel): the way home charged as the way out was, and home with the reserve - "
        + "arriving with 170 of a 250 tank after burning 30, with a floor of 12.5 and a reserve of 47.5, leaves 80 for the survey",
        () => { const f = O.outboundFuel(MODEL, { used: 30, arrive: 170 });
                return f && f.arrive === 170 && f.home === 30 && f.left === 80 && f.short === false; });
  await check("2b. ... nothing left is SHORT - at exactly none too - and a passage whose fuel is not known says nothing",
        () => O.outboundFuel(MODEL, { used: 55, arrive: 115 }).short === true && O.outboundFuel(MODEL, { used: 55, arrive: 115 }).left === 0
              && O.outboundFuel(MODEL, { used: 90, arrive: 100 }).short === true && O.outboundFuel(MODEL, { used: 90, arrive: 100 }).left === -50
              && O.outboundFuel(MODEL, { used: 54.9, arrive: 115.1 }).short === false
              && O.outboundFuel(null, { used: 1, arrive: 2 }) === null && O.outboundFuel(MODEL, null) === null
              && O.outboundFuel(MODEL, { used: NaN, arrive: 2 }) === null && O.outboundFuel({ floor: 1 }, { used: 1, arrive: 2 }) === null);

  // ── 3. the record's states, and the step on a frame ─────────────────────────────────────────────────────────────
  await check("3. THE RECORD WAITS while it is to be sent or is being sent; started, not started and given up it waits no more",
        () => O.outboundPending({ state: "wait" }) && O.outboundPending({ state: "sending" }) && !O.outboundPending({ state: "done" })
              && !O.outboundPending({ state: "failed" }) && !O.outboundPending({ state: "left" }) && !O.outboundPending(null)
              && !O.outboundPending({}));
  {
    const st = (o) => O.outboundStep({ then: { state: "wait", tries: 0, seq: null }, busy: false, run: "running", holding: true, seq: 7, tries: 2, ...o });
    await check("3b. THE STEP ON A FRAME (outboundStep): holding at the arrival it is SENT; in hand, or not waiting, nothing; her "
          + "run ended, or another motion commanded since it was first tried, it is LEFT; under way on the same motion (routed "
          + "back onto station) nothing; tried as often as it is tried, FAILED",
          () => st({}) === "send" && st({ busy: true }) === null && st({ then: { state: "done" } }) === null
                && st({ then: { state: "failed" } }) === null && st({ then: null }) === null
                && st({ run: "stopped" }) === "left" && st({ run: "idle" }) === "left" && st({ run: "paused" }) === "left"
                && st({ then: { state: "sending", tries: 1, seq: 7 }, seq: 8 }) === "left"
                && st({ then: { state: "sending", tries: 1, seq: 7 }, seq: 7 }) === "send"
                && st({ holding: false }) === null
                && st({ then: { state: "sending", tries: 2, seq: 7 } }) === "failed"
                && st({ then: { state: "wait", tries: 1, seq: null } }) === "send");
  }

  // ── 4. the words ────────────────────────────────────────────────────────────────────────────────────────────────
  {
    const fig = { what: "S1 far box", dist: "61.0 km", reach: "50.0 km", length: "63.2 km", n: 3, dur: "3 h 25 min",
                  fuel: { arrive: "170.0 L", home: "30.0 L", left: "80.0 L", short: false } };
    const short = { ...fig, n: 1, fuel: { arrive: "100.0 L", home: "90.0 L", left: "0.0 L", short: true } };
    const got = [
      O.OUTBOUND_TITLE, O.outboundStagedSay(fig), O.outboundStagedSay({ ...fig, fuel: null }), O.outboundStagedSay(short),
      O.outboundAskSay(fig), O.outboundNotStagedSay("S1 far box", "its ends could not be planned in detail"),
      O.outboundRefusedSay("long passages are for the diesel hulls - this one runs on a battery"),
      O.outboundStartRefusedSay("the plan", "arm her first"), O.outboundUnderWaySay("S1 far box"),
      O.outboundArrivedSay("S1 far box", 3), O.outboundArrivedSay("the plan", 1), O.outboundStartedSay("the plan"),
      O.outboundFailedSay("S1 far box", "its Upload was not taken (the banner says why)", true),
      O.outboundFailedSay("the plan", "its Start was not taken (the banner says why)", false),
      O.outboundLeftSay("the plan", "Stop was pressed"),
      O.outboundLineSay({ what: "S1", state: "wait" }), O.outboundLineSay({ what: "S1", state: "sending" }),
      O.outboundLineSay({ what: "S1", state: "done" }), O.outboundLineSay({ what: "S1", state: "failed" }),
      O.outboundLineSay({ what: "S1", state: "left" }), O.outboundLineSay(null), O.outboundLineSay({ state: "wait" }),
    ];
    const want = [
      "Start: sail to the survey as a passage",
      "UPLOAD: S1 far box starts 61.0 km from her, past the 50.0 km an Upload routes its approach over, so the way there is planned as a PASSAGE: 63.2 km in 3 sections, about 3 h 25 min under way. She arrives with 170.0 L; the way home from there takes about 30.0 L, which leaves about 80.0 L for the survey. NOTHING IS SENT YET. Start sails the passage, and the console uploads S1 far box and starts it when she arrives.",
      "UPLOAD: S1 far box starts 61.0 km from her, past the 50.0 km an Upload routes its approach over, so the way there is planned as a PASSAGE: 63.2 km in 3 sections, about 3 h 25 min under way. NOTHING IS SENT YET. Start sails the passage, and the console uploads S1 far box and starts it when she arrives.",
      "UPLOAD: S1 far box starts 61.0 km from her, past the 50.0 km an Upload routes its approach over, so the way there is planned as a PASSAGE: 63.2 km in 1 section, about 3 h 25 min under way. ⚠ She arrives with 100.0 L and the way home from there takes about 90.0 L: NOTHING is left for the survey, and the low-fuel monitor would turn her home on arrival. Refuel her, or set HOME nearer the survey. NOTHING IS SENT YET. Start sails the passage, and the console uploads S1 far box and starts it when she arrives.",
      "Sail 63.2 km to the start of S1 far box as a passage, in 3 sections, about 3 h 25 min under way? She arrives with 170.0 L; the way home from there takes about 30.0 L, which leaves about 80.0 L for the survey. When she arrives the console uploads S1 far box and starts it with no further question, and End of plan answers where that plan ends. Check the passage drawn on the chart. Stop, Pause and Hold work throughout.",
      "⚠ UPLOAD NOT STAGED: the passage to the start of S1 far box cannot be sailed: its ends could not be planned in detail. Nothing was sent. The passage planned for it is on the Passage tab.",
      " The way there cannot be planned as a passage: long passages are for the diesel hulls - this one runs on a battery.",
      "⚠ START REFUSED: the passage to the start of the plan cannot be sailed now: arm her first. Nothing was sent. Upload again to plan it from where she is.",
      " When she arrives, the console uploads S1 far box and starts it.",
      "PASSAGE ARRIVED at the start of S1 far box: all 3 sections sailed. The console uploads S1 far box and starts it now.",
      "PASSAGE ARRIVED at the start of the plan: all 1 section sailed. The console uploads the plan and starts it now.",
      "The plan was uploaded and started at the passage's arrival.",
      "⚠ S1 FAR BOX WAS NOT STARTED at the passage's arrival: its Upload was not taken (the banner says why). End of plan RTH sends her home from here. Upload and Start send it by hand.",
      "⚠ THE PLAN WAS NOT STARTED at the passage's arrival: its Start was not taken (the banner says why). She holds here. Upload and Start send it by hand.",
      "The plan is no longer uploaded and started at the passage's arrival: Stop was pressed. Upload and Start send it by hand.",
      " · then S1, uploaded and started at the arrival", " · then S1, uploaded and started at the arrival",
      " · S1 started at the arrival", " · S1 NOT started at the arrival", " · S1 no longer sent at the arrival", "", "",
    ];
    const bad = got.findIndex((g, i) => g !== want[i]);
    await check("4. THE WORDS, exactly: the staged plan with and without a fuel figure and with nothing left for the survey, Start's "
          + "question, each refusal, the passage under way, the arrival, started, not started, given up, and the passage's line",
          () => got.length === want.length && bad < 0, () => bad < 0 ? "" : "word " + bad + ": " + JSON.stringify(got[bad]));
  }

  // ── 5. the page's choice ────────────────────────────────────────────────────────────────────────────────────────
  {
    const W = world();
    const just = (k) => [{ ...north(REACH * k) }];
    await check("5. THE PAGE'S CHOICE (uploadFarPassage) at the page's own reach, RTH_MAX_M = 10 x NOGO_RADIUS_M: a plan that starts 2% "
          + "past it is a passage and carries its distance; 2% inside it is not",
          () => { const f = W.fn.uploadFarPassage(just(1.02)), n = W.fn.uploadFarPassage(just(0.98));
                  return REACH === 10 * NOGO_RADIUS_M && f && Math.abs(f.m - REACH * 1.02) < 5 && n === null; },
          () => "reach " + REACH);
    await check("5b. ... not on a hull that cannot plan a passage (passageRefusal says why), not with no fix, and not for no plan",
          () => { W.hook.passageRefusal = () => "this one runs on a battery"; const b = W.fn.uploadFarPassage(just(1.5));
                  W.hook.passageRefusal = () => null; W.set("asv", null); const nf = W.fn.uploadFarPassage(just(1.5));
                  W.set("asv", { ...HERE }); return b === null && nf === null && W.fn.uploadFarPassage([]) === null; });
    W.reset(); W.hook.passageRefusal = () => "long passages are for the diesel hulls - this one runs on a battery";
    const r1 = W.fn.uploadTooFar(just(1.5)), b1 = W.banners[0] || "";
    W.reset(); W.hook.passageRefusal = () => null;
    const r2 = W.fn.uploadTooFar(just(1.5)), b2 = W.banners[0] || "", r3 = W.fn.uploadTooFar(just(0.9));
    await check("5c. THE REFUSAL THAT IS LEFT (uploadTooFar): on a hull that cannot plan a passage it says why none is planned; "
          + "the words before it stand, and a near plan is not refused",
          () => r1 === true && r2 === true && r3 === false && /^⚠ UPLOAD REFUSED — the plan starts /.test(b1)
                && b1.endsWith("sail it first. The way there cannot be planned as a passage: long passages are for the diesel hulls - this one runs on a battery.")
                && b2.endsWith("plan a passage to its start on the Passage tab and sail it first.") && b1.startsWith(b2),
          () => b1.slice(-120));
  }

  // ── 6. Upload stages the passage ────────────────────────────────────────────────────────────────────────────────
  {
    const W = world();
    const wps = W.get("mission").waypoints, far = { m: GEO.distTo(HERE, FAR) };
    W.set("passageWps", [{ lat: 1, lon: 2 }]);
    const ok = await W.fn.uploadByPassage(wps, far, "S1");
    const planCall = W.calls.find((c) => c && c.plan), ob = W.fn.outboundStaged(), log = W.logs.find((l) => l.kind === "upload_passage");
    await check("6. UPLOAD, THE PLAN STARTING FAR FROM HER (uploadByPassage): the Passage tab's line is set to the plan's first "
          + "waypoint and marked edited BEFORE the passage is planned, in Upload's own words for asking again; it is STAGED - "
          + "the plan it holds, the survey, its label, where it goes, her motion - answers true, and NOTHING is posted",
          () => ok === true && planCall && planCall.plan === "press Upload again" && planCall.wps.length === 1
                && planCall.wps[0].lat === FAR.lat && planCall.wps[0].lon === FAR.lon
                && W.calls.indexOf("edited") >= 0 && W.calls.indexOf("edited") < W.calls.indexOf(planCall)
                && ob && ob.plan === W.get("passage") && ob.fromSv === "S1" && ob.what === "S1 far box" && ob.to.lat === FAR.lat
                && ob.m === far.m && ob.seq === 7 && W.cmds.length === 0 && !W.calls.some((c) => c && (c.doUpload || c.sailPassage)),
          () => JSON.stringify(W.calls).slice(0, 300));
    await check("6b. ... its banner is the staged plan's, from the passage's own figures - its length, its sections, its time under "
          + "way, and what it leaves for the survey - and the record says so",
          () => { const b = W.banners[W.banners.length - 1];
                  return b === O.outboundStagedSay({ what: "S1 far box", dist: (far.m / 1000).toFixed(1) + " km", reach: (REACH / 1000).toFixed(1) + " km",
                                                     length: "61.0 km", n: 1, dur: "198 min",
                                                     fuel: { arrive: "170.0 L", home: "30.0 L", left: "80.0 L", short: false } })
                         && log && log.o.ok === true && log.o.sv === "S1" && log.o.sections === 1 && log.o.passage_km === 61 && log.o.fuel_short === false
                         && /Start sails it/.test(W.notes.join(" ")); },
          () => W.banners[W.banners.length - 1]);
    await check("6c. ... the fuel is said only from her level now (a passage planned from a full tank for want of one says none), "
          + "what is left is never said below zero, and a passage through a fuel stop says none",
          () => { const f = (o) => W.fn.outboundFigures({ plan: W.plan(o), what: "x", m: 1 }).fuel;
                  const sh = f({ fuel: [{ used: 90, arrive: 100, hours: 1 }] });
                  return f({ level0: null }) === null && sh.short === true && sh.left === "0.0 L"
                         && f({ fuel: [{ used: 1, arrive: 2, hours: 1 }, { used: 1, arrive: 2, hours: 1 }] }) === null; });
    const W2 = world();
    W2.hook.planPassageNow = async () => {};                       // not planned: planPassageNow said why
    const no1 = await W2.fn.uploadByPassage(wps, far, "S1"), st1 = W2.fn.outboundStaged();
    W2.reset(); W2.hook.planPassageNow = async () => { W2.set("passage", W2.plan()); };
    W2.hook.sailRefusal = () => "P0 to P1 does not arrive with 20% of the tank - make a point before it a fuel stop";
    const no2 = await W2.fn.uploadByPassage(wps, far, null), st2 = W2.fn.outboundStaged(), lg2 = W2.logs.find((l) => l.kind === "upload_passage");
    await check("6d. NOTHING IS STAGED where the passage could not be planned, or cannot be sailed - its own reason said (here its "
          + "fuel), the plan left on the Passage tab - and Upload answers false",
          () => no1 === false && st1 === null && no2 === false && st2 === null && W2.get("passage") !== null
                && W2.banners[W2.banners.length - 1] === O.outboundNotStagedSay("the plan", "P0 to P1 does not arrive with 20% of the tank - make a point before it a fuel stop")
                && lg2 && lg2.o.ok === false && /20% of the tank/.test(lg2.o.why),
          () => W2.banners[W2.banners.length - 1]);
    const W3 = world();
    W3.set("passageBusy", true); W3.set("passageWps", [{ lat: 1, lon: 2 }]);
    const no3 = await W3.fn.uploadByPassage(wps, far, "S1");
    await check("6e. ... and while a passage is being planned already nothing is asked: a note, the Passage tab's line as it was",
          () => no3 === false && W3.calls.length === 0 && W3.get("passageWps")[0].lat === 1 && /being planned already/.test(W3.notes.join(" ")));
  }

  // ── 7. a staged way out voided ──────────────────────────────────────────────────────────────────────────────────
  {
    const W = world(), wps = W.get("mission").waypoints, far = { m: GEO.distTo(HERE, FAR) };
    const stage = async () => { W.set("passage", null); W.set("S", { ...W.get("S"), run_seq: 7 }); await W.fn.uploadByPassage(wps, far, "S1"); return W.fn.outboundStaged(); };
    const a = await stage(); W.set("passage", W.plan());
    await check("7. A STAGED WAY OUT IS VOIDED once the Passage tab's plan is another (planned again, edited)",
          () => !!a && W.fn.outboundStaged() === null && W.get("outbound") === null);
    const b = await stage(); W.set("passage", null);
    await check("7b. ... or none (sailed, or its line edited)", () => !!b && W.fn.outboundStaged() === null);
    const c = await stage(); W.set("S", { ...W.get("S"), run_seq: 8 });
    await check("7c. ... or she was commanded another motion since (run_seq)", () => !!c && W.fn.outboundStaged() === null);
    const d = await stage(); const still = W.fn.outboundStaged() === d && W.fn.outboundStaged() === d; W.fn.outboundDrop();
    await check("7d. ... or another Upload was pressed (outboundDrop); left alone it stands",
          () => !!d && still && W.fn.outboundStaged() === null);
  }

  // ── 8. Start's question and its send ────────────────────────────────────────────────────────────────────────────
  {
    const mk = async () => { const W = world(); await W.fn.uploadByPassage(W.get("mission").waypoints, { m: GEO.distTo(HERE, FAR) }, "S1");
                             const ob = W.fn.outboundStaged(); W.reset(); return { W, ob }; };
    let { W, ob } = await mk();
    const sent = await W.fn.outboundStart(ob), sp = W.calls.find((c) => c && c.sailPassage);
    await check("8. START, A WAY OUT STAGED (outboundStart): ASKED in the simulator too, in the question's own words and title; "
          + "Confirm sails the passage with the plan behind it (`then`: the survey and its label), answers true and the "
          + "staging is spent",
          () => sent === true && W.asks.length === 1 && W.asks[0].title === O.OUTBOUND_TITLE && W.asks[0].opts && W.asks[0].opts.always === true
                && W.asks[0].msg === O.outboundAskSay({ what: "S1 far box", length: "61.0 km", n: 1, dur: "198 min",
                                                        fuel: { arrive: "170.0 L", home: "30.0 L", left: "80.0 L", short: false } })
                && sp && sp.sailPassage.then.fromSv === "S1" && sp.sailPassage.then.what === "S1 far box" && sp.sailPassage.why === "Start: the passage to the start of a plan past the reach of a routed approach"
                && W.get("outbound") === null && W.logs.some((l) => l.kind === "outbound_start" && l.o.ok === true),
          () => JSON.stringify(W.asks).slice(0, 200));
    ({ W, ob } = await mk()); W.set("answer", false);
    const no = await W.fn.outboundStart(ob);
    await check("8b. CANCEL sends nothing: no passage sailed, the staging kept for another Start, false answered",
          () => no === false && !W.calls.some((c) => c && c.sailPassage) && W.fn.outboundStaged() === ob && /canceled/.test(W.notes.join(" ")));
    ({ W, ob } = await mk());
    W.set("mission", { ...W.get("mission"), waypoints: [{ ...north(REACH * 1.2 + 40), sv: "S1" }] });
    const mv = await W.fn.outboundStart(ob);
    await check("8c. THE PLAN'S START MOVED since the passage to it was planned (40 m here): refused in words before any question, "
          + "the staging dropped - Upload plans it again",
          () => mv === false && W.asks.length === 0 && !W.calls.some((c) => c && c.sailPassage) && W.get("outbound") === null
                && W.banners[0] === O.outboundStartRefusedSay("S1 far box", "the plan changed since the passage was planned (its first waypoint moved)"),
          () => W.banners[0]);
    ({ W, ob } = await mk());
    W.set("mission", { ...W.get("mission"), waypoints: [] });
    const gone = await W.fn.outboundStart(ob);
    ({ W, ob } = await mk()); W.hook.sailRefusal = () => "arm her first";
    const ref = await W.fn.outboundStart(ob);
    await check("8d. ... a survey with no waypoints now is refused the same way; and a passage that cannot be sailed NOW (disarmed) "
          + "is refused with its reason, no question asked, the staging kept",
          () => gone === false && ref === false && W.asks.length === 0 && W.fn.outboundStaged() === ob
                && W.banners[0] === O.outboundStartRefusedSay("S1 far box", "arm her first"));
    ({ W, ob } = await mk()); W.hook.duringAsk = () => W.set("passage", W.plan());
    const rep = await W.fn.outboundStart(ob);
    await check("8e. VOIDED WHILE THE QUESTION STOOD (the passage planned again meanwhile): Confirm sails nothing",
          () => rep === false && W.asks.length === 1 && !W.calls.some((c) => c && c.sailPassage)
                && W.banners[0] === O.outboundStartRefusedSay("S1 far box", "it was replaced while Start was asked"));
    ({ W, ob } = await mk()); W.hook.sailPassage = async () => undefined;
    const ns = await W.fn.outboundStart(ob), again = W.fn.outboundStart(ob);
    W.set("outboundBusy", true); const busy = await W.fn.outboundStart(ob); W.set("outboundBusy", false); await again;
    await check("8f. A PASSAGE NOT SAILED (its first section could not be sent) answers false and keeps the staging; and a second "
          + "Start while one is in hand does nothing",
          () => ns === false && busy === false && W.fn.outboundStaged() === ob
                && W.logs.some((l) => l.kind === "outbound_start" && l.o.ok === false && /not sailed/.test(l.o.why)));
  }

  // ── 9. startRun ─────────────────────────────────────────────────────────────────────────────────────────────────
  {
    const mk = async (stage) => { const W = world({ startRun: true, outboundStart: false });
      if (stage) await W.fn.uploadByPassage(W.get("mission").waypoints, { m: GEO.distTo(HERE, FAR) }, "S1");
      W.reset(); return W; };
    let W = await mk(true);
    const r = await W.fn.startRun();
    await check("9. A STAGED WAY OUT IS WHAT START SENDS (startRun): handed to outboundStart with the staging, its answer Start's, "
          + "and no /api/cmd/start posted",
          () => r === "sailed" && W.calls.some((c) => c && c.outboundStart && c.outboundStart.fromSv === "S1") && W.cmds.length === 0);
    W = await mk(true); W.set("S", { ...W.get("S"), run: "paused" });
    const rp = await W.fn.startRun(), rc = await W.fn.startRun({ confirmed: true, fresh: true });
    await check("9b. ... before a pause's resume (the Upload that staged it is the newer word), and whatever its caller confirmed (a "
          + "survey row's Go-To asked another question)",
          () => rp === "sailed" && rc === "sailed" && W.calls.filter((c) => c && c.outboundStart).length === 2
                && !W.calls.includes("resume") && W.cmds.length === 0);
    W = await mk(false);
    const plain = await W.fn.startRun({ confirmed: true });
    await check("9c. WITH NONE STAGED Start starts as before: the operator's, releasing a stand-down",
          () => plain === true && W.cmds.length === 1 && W.cmds[0].p === "/api/cmd/start" && W.cmds[0].b && W.cmds[0].b.supervisor_release === true
                && W.cmds[0].issuer.src === "operator" && W.cmds[0].issuer.why === "Start" && !W.calls.some((c) => c && c.outboundStart));
    W = await mk(false);
    const auto = await W.fn.startRun({ confirmed: true, fresh: true, auto: true, issuer: { src: "passage", why: "the passage's arrival: S1 started" } });
    await check("9d. THE ARRIVAL'S OWN START (`auto`) names the passage as its source and releases NO stand-down: no window in "
          + "charge is overridden by a start nobody pressed",
          () => auto === true && W.cmds.length === 1 && W.cmds[0].p === "/api/cmd/start" && W.cmds[0].b === undefined
                && W.cmds[0].issuer.src === "passage" && /arrival/.test(W.cmds[0].issuer.why));
  }

  // ── 10. sailPassage carries what follows ────────────────────────────────────────────────────────────────────────
  {
    let W = world({ sailPassage: true }); W.set("passage", W.plan());
    const r = await W.fn.sailPassage({ why: "Start: the way out", then: { fromSv: "S1", what: "S1 far box" } });
    const P = W.get("mission").passage, b = W.banners[W.banners.length - 1] || "";
    await check("10. THE PASSAGE RECORD CARRIES WHAT FOLLOWS IT (sailPassage's `then`): the survey, its label, waiting, not tried - "
          + "saved with the plan; the banner says the plan is uploaded and started at the arrival; and it answers true",
          () => r === true && P && P.state === "running" && P.then && P.then.fromSv === "S1" && P.then.what === "S1 far box"
                && P.then.state === "wait" && P.then.tries === 0 && P.then.seq === null && W.calls.includes("save")
                && /^PASSAGE UNDER WAY: section 1 of 1 sent/.test(b) && b.endsWith(O.outboundUnderWaySay("S1 far box"))
                && W.logs.some((l) => l.kind === "passage_sail" && l.o.ok === true && l.o.then === "S1"),
          () => b.slice(-160));
    W = world({ sailPassage: true }); W.set("passage", W.plan());
    const r0 = await W.fn.sailPassage(), P0 = W.get("mission").passage, b0 = W.banners[W.banners.length - 1] || "";
    await check("10b. A PASSAGE SAILED FOR ITSELF carries none, and its banner ends as it did",
          () => r0 === true && P0 && !("then" in P0) && b0.endsWith("she HOLDS and waits for Continue passage.")
                && W.logs.some((l) => l.kind === "passage_sail" && l.o.ok === true && !("then" in l.o)));
    W = world({ sailPassage: true }); W.set("passage", W.plan()); W.hook.sailSend = async () => ({ error: "no way out of the harbor" });
    const rf = await W.fn.sailPassage({ then: { fromSv: "S1", what: "S1" } });
    await check("10c. ... and a passage whose first section could not be sent answers nothing true: no record on the plan",
          () => !rf && W.get("mission").passage === null && /^Passage NOT sailed/.test(W.banners[W.banners.length - 1] || ""));
  }

  // ── 11. whose hold the arrival is ───────────────────────────────────────────────────────────────────────────────
  {
    const W = world();
    arrived(W);
    await check("11. THE HOLD AT THE ARRIVAL OF A PASSAGE SAILED FOR A PLAN IS THE PASSAGE'S while the hand-over waits (sailOwnsHold): "
          + "End of plan RTH does not send her home from the start of the survey she was sent to",
          () => W.fn.sailOwnsHold() === true);
    W.get("mission").passage.then.state = "sending"; W.set("S", { ...W.get("S"), wp_total: 37 }); W.set("runRoute", null);
    await check("11b. ... through the upload too, which makes the route aboard another's (its waypoint count is not the passage's)",
          () => W.fn.sailOwnsHold() === true);
    const after = ["done", "failed", "left"].map((st) => { W.get("mission").passage.then.state = st; return W.fn.sailOwnsHold(); });
    await check("11c. ONCE IT IS NOT PENDING - started, not started, given up - the arrival is the end of the mission again: End of "
          + "plan answers there",
          () => after.every((x) => x === false), () => JSON.stringify(after));
    const W2 = world(); arrived(W2, null);
    await check("11d. ... as it does at the arrival of a passage sailed for itself (no `then`), as before",
          () => W2.fn.sailOwnsHold() === false);
  }

  // ── 12. the banner at the arrival ───────────────────────────────────────────────────────────────────────────────
  {
    const W = world(), P = arrived(W); P.state = "running";
    W.fn.sailAtEnd(P);
    await check("12. AT THE ARRIVAL (sailAtEnd) of a passage sailed for a plan the banner says the plan is uploaded and started now - "
          + "not that End of plan sends her home - and the passage is done",
          () => P.state === "done" && W.banners[0] === O.outboundArrivedSay("S1 far box", 1), () => W.banners[0]);
    const W2 = world(), P2 = arrived(W2, null); P2.state = "running";
    W2.fn.sailAtEnd(P2);
    await check("12b. ... and of a passage sailed for itself, as before: End of plan RTH sends her home from here",
          () => P2.state === "done" && /^PASSAGE ARRIVED at P1: all 1 sections sailed\. End of plan RTH sends her home from here\.$/.test(W2.banners[0]),
          () => W2.banners[0]);
  }

  // ── 13. the hand-over on a frame ────────────────────────────────────────────────────────────────────────────────
  {
    let W = world({ outboundArrive: false }), P = arrived(W);
    W.fn.passageTick(W.get("S"));
    await check("13. ON THE FRAME AFTER THE ARRIVAL (passageTick, the passage done, she holding there) the hand-over is SENT",
          () => W.calls.filter((c) => c && c.arrive === P.id).length === 1);
    W.reset(); W.set("supervises", false); W.fn.passageTick(W.get("S"));
    const notSup = W.calls.length; W.set("supervises", true);
    W.reset(); W.set("outboundBusy", true); W.fn.passageTick(W.get("S")); const busy = W.calls.length; W.set("outboundBusy", false);
    await check("13b. ... by the supervising window alone, and never a second time while one is in hand",
          () => notSup === 0 && busy === 0);
    W = world({ outboundArrive: false }); P = arrived(W);
    W.fn.passageTick({ ...W.get("S"), run: "stopped", status: {} });
    await check("13c. HER RUN ENDED before it was sent (a Stop at the arrival): the plan is no longer sent, said and recorded, and the "
          + "record saved as given up",
          () => P.then.state === "left" && !W.calls.some((c) => c && c.arrive) && W.calls.includes("save")
                && W.banners[0] === O.outboundLeftSay("S1 far box", "her run ended (stopped)")
                && W.logs.some((l) => l.kind === "outbound_arrive" && l.o.ok === false && l.o.state === "left"),
          () => W.banners[0]);
    W = world({ outboundArrive: false }); P = arrived(W, { state: "sending", tries: 1, seq: 7 });
    W.fn.passageTick({ ...W.get("S"), run_seq: 9 });
    await check("13d. ANOTHER MOTION COMMANDED since it was first tried (run_seq): given up the same way",
          () => P.then.state === "left" && !W.calls.some((c) => c && c.arrive)
                && W.banners[0] === O.outboundLeftSay("S1 far box", "she was commanded another motion"));
    W = world({ outboundArrive: false }); P = arrived(W, { state: "sending", tries: O.OUTBOUND.TRIES, seq: 7 });
    W.fn.passageTick(W.get("S"));
    const W2 = world({ outboundArrive: false }), P2 = arrived(W2, { state: "sending", tries: O.OUTBOUND.TRIES - 1, seq: 7 });
    W2.fn.passageTick(W2.get("S"));
    await check("13e. A PAGE RELOADED PART WAY THROUGH tries once more, and no more than OUTBOUND.TRIES (2) in all: then it is NOT "
          + "STARTED, said with what End of plan does from there",
          () => O.OUTBOUND.TRIES === 2 && P.then.state === "failed" && !W.calls.some((c) => c && c.arrive)
                && W.banners[0] === O.outboundFailedSay("S1 far box", "it was tried 2 times", true)
                && W2.calls.some((c) => c && c.arrive) && P2.then.state === "sending",
          () => W.banners[0]);
  }

  // ── 14. the hand-over itself ────────────────────────────────────────────────────────────────────────────────────
  {
    let W = world(), P = arrived(W);
    await W.fn.outboundArrive(P);
    const up = W.calls.find((c) => c && c.doUpload), go = W.calls.find((c) => c && c.startRun);
    await check("14. THE HAND-OVER (outboundArrive): Upload FROM THE SURVEY the passage was sailed for, with no question to ask "
          + "(`auto`), named as the passage's; then Start - confirmed, fresh, the passage's own - and the record is DONE, tried "
          + "once, her motion recorded",
          () => up && up.doUpload.fromSv === "S1" && up.doUpload.auto === true && up.doUpload.issuer.src === "passage"
                && go && go.startRun.confirmed === true && go.startRun.fresh === true && go.startRun.auto === true
                && go.startRun.issuer.src === "passage" && W.calls.indexOf(up) < W.calls.indexOf(go)
                && P.then.state === "done" && P.then.tries === 1 && P.then.seq === 7 && W.get("outboundBusy") === false
                && W.notes.includes(O.outboundStartedSay("S1 far box"))
                && W.logs.some((l) => l.kind === "outbound_arrive" && l.o.ok === true && l.o.sv === "S1"),
          () => JSON.stringify(W.calls).slice(0, 300));
    await check("14b. ... and from the upload's reply to the Start's the guard's re-approach stood down (continueStagedAt), and is "
          + "let go after",
          async () => { const W1 = world(), P1 = arrived(W1); let during = null;
                        W1.hook.startRun = async () => { during = W1.get("continueStagedAt"); return true; };
                        await W1.fn.outboundArrive(P1); return during > 0 && W1.get("continueStagedAt") === 0; });
    W = world(); P = arrived(W, { fromSv: null, what: "the plan" });
    await W.fn.outboundArrive(P);
    await check("14c. THE WHOLE PLAN (no survey named) is uploaded as the Upload button uploads it: no `fromSv` handed in",
          () => { const u = W.calls.find((c) => c && c.doUpload); return u && !("fromSv" in u.doUpload) && u.doUpload.auto === true && P.then.state === "done"; });
    W = world(); P = arrived(W); W.hook.doUpload = async () => undefined;
    await W.fn.outboundArrive(P);
    await check("14d. THE UPLOAD NOT TAKEN: nothing is started, the record is NOT STARTED, and it is said in a NOTE - the banner, "
          + "which says why the Upload was refused, stays up",
          () => !W.calls.some((c) => c && c.startRun) && P.then.state === "failed" && W.banners.length === 0
                && W.notes.includes(O.outboundFailedSay("S1 far box", "its Upload was not taken (the banner says why)", true))
                && W.logs.some((l) => l.kind === "outbound_arrive" && l.o.ok === false && l.o.state === "failed"),
          () => JSON.stringify(W.notes));
    W = world(); P = arrived(W); W.hook.startRun = async () => false; W.set("S", { ...W.get("S"), completion: "loiter" });
    await W.fn.outboundArrive(P);
    await check("14e. THE START NOT TAKEN: NOT STARTED the same way, and under End of plan Loiter the words say she holds",
          () => P.then.state === "failed" && W.notes.includes(O.outboundFailedSay("S1 far box", "its Start was not taken (the banner says why)", false)));
    W = world(); P = arrived(W);
    W.hook.doUpload = async () => { W.set("routeStopGen", 1); W.set("routeStopName", "Stop"); return true; };
    await W.fn.outboundArrive(P);
    await check("14f. A STOP PRESSED WHILE IT UPLOADED: nothing is started over it - given up, and said",
          () => !W.calls.some((c) => c && c.startRun) && P.then.state === "left"
                && W.banners[0] === O.outboundLeftSay("S1 far box", "Stop was pressed"), () => W.banners[0]);
    const leftBy = async (mut) => { const X = world(), Q = arrived(X); X.hook.doUpload = async () => { mut(X); return true; };
                                    await X.fn.outboundArrive(Q); return { st: Q.then.state, started: X.calls.some((c) => c && c.startRun), b: X.banners[0] }; };
    const dropped = await leftBy((X) => X.set("mission", { ...X.get("mission"), passage: null }));
    const moved = await leftBy((X) => X.set("S", { ...X.get("S"), run_seq: 8 }));
    const disarmed = await leftBy((X) => X.set("S", { ...X.get("S"), armed: false }));
    const estop = await leftBy((X) => X.set("S", { ...X.get("S"), estop: true }));
    const notSup = await leftBy((X) => X.set("supervises", false));
    await check("14g. ... and so is a passage dropped meanwhile, another motion commanded, her disarmed, E-STOP, and a window that no "
          + "longer supervises: each given up with its reason, nothing started",
          () => [dropped, moved, disarmed, estop, notSup].every((x) => x.st === "left" && !x.started)
                && dropped.b === O.outboundLeftSay("S1 far box", "the passage was dropped")
                && moved.b === O.outboundLeftSay("S1 far box", "she was commanded another motion")
                && disarmed.b === O.outboundLeftSay("S1 far box", "she is disarmed")
                && estop.b === O.outboundLeftSay("S1 far box", "E-STOP is set")
                && notSup.b === O.outboundLeftSay("S1 far box", "this window is not supervising"),
          () => JSON.stringify([dropped, moved, disarmed, estop, notSup].map((x) => x.st + "/" + x.started)));
    W = world(); P = arrived(W); let said = null;
    W.set("pendingNext", { n: 1 });
    W.hook.startRun = async (o) => { const a = o.stillStaged(); W.set("pendingNext", { n: 2 }); const b = o.stillStaged();
                                     W.set("pendingNext", null); W.set("routeStopGen", 1); W.set("routeStopName", "Pause"); said = [a, b, o.stillStaged()]; return false; };
    await W.fn.outboundArrive(P);
    await check("14h. START'S LAST WORD BEFORE ITS POST (stillStaged): nothing to say while the plan it staged is aboard; replaced, or "
          + "a stop pressed since, it says so and nothing is started",
          () => said && said[0] === null && said[1] === "the plan staged for it was replaced" && said[2] === "Pause was pressed",
          () => JSON.stringify(said));
    W = world(); P = arrived(W); W.set("nogo", { ready: false });
    W.hook.onWait = (n) => { if (n === 3) W.set("nogo", { ready: true }); };
    await W.fn.outboundArrive(P);
    const waited = W.get("waits");
    const W2 = world(), P2 = arrived(W2); W2.set("nogo", { ready: false });
    await W2.fn.outboundArrive(P2);
    await check("14i. THE CHART MODEL IS WAITED FOR, a second at a time - here it lands on the third - and no longer than "
          + "OUTBOUND.MODEL_WAIT_S (120): then the Upload is asked anyway, and refuses for itself",
          () => waited === 3 && P.then.state === "done" && O.OUTBOUND.MODEL_WAIT_S === 120 && W2.get("waits") === 120
                && W2.calls.some((c) => c && c.doUpload), () => "waited " + waited + ", " + W2.get("waits"));
    W = world(); P = arrived(W); W.hook.doUpload = async () => { throw new Error("the planner is gone"); };
    await W.fn.outboundArrive(P);
    const Wb = world(), Pb = arrived(Wb); Wb.set("outboundBusy", true); await Wb.fn.outboundArrive(Pb);
    await check("14j. A THROW is NOT STARTED with its own words, never a hand-over left in hand for good; and one in hand is not begun again",
          () => P.then.state === "failed" && W.get("outboundBusy") === false && /the planner is gone/.test(W.banners.join(" "))
                && Pb.then.state === "wait" && Pb.then.tries === 0 && Wb.calls.length === 0);
  }

  // ── 15. the Start button, and the Tiles card ────────────────────────────────────────────────────────────────────
  {
    const src = grab("applyCmdState");
    const a = src.indexOf("const wayOut ="), b = src.indexOf("\n", src.indexOf('$("#b_start").disabled', a));
    if (a < 0 || b < 0) throw new Error("test setup: the Start button's gate was not found in applyCmdState (changed?)");
    // eslint-disable-next-line no-new-func
    const gate = new Function("s", "armed", "estop", "run", "underWay", "outboundStaged",
      "const btn = {}; const $ = () => btn;\n" + src.slice(a, b) + "\nreturn btn.disabled;");
    const g = (o) => gate(o.s || {}, o.armed !== false, !!o.estop, o.run || "idle", !!o.underWay, () => o.staged ? {} : null);
    await check("15. THE START BUTTON (applyCmdState): with a way out staged it is live with nothing uploaded - armed, no E-STOP, "
          + "she not under way; with none staged it is gated as before, on a plan uploaded and, while she runs, staged",
          () => g({ staged: true }) === false && g({ staged: true, armed: false }) === true && g({ staged: true, estop: true }) === true
                && g({ staged: true, underWay: true, run: "running" }) === true && g({ staged: true, run: "running" }) === false
                && g({}) === true && g({ s: { plan_uploaded: true } }) === false
                && g({ s: { plan_uploaded: true }, run: "running" }) === true
                && g({ s: { plan_uploaded: true, plan_staged: true }, run: "running" }) === false);
    const W = world();
    await W.fn.uploadByPassage(W.get("mission").waypoints, { m: GEO.distTo(HERE, FAR) }, "S1");
    W.set("tileSent", { sv: "S1", intent: null, started: false, wayOut: true });
    const staged = W.fn.tileRunNow();
    W.set("passage", null);                                         // sailed: the staging is spent
    const P = W.fn.sailRecord(W.plan()); P.state = "running"; P.sent = 0; P.then = { fromSv: "S1", what: "S1 far box", state: "wait", tries: 0, seq: null };
    W.set("mission", { ...W.get("mission"), passage: P });
    W.set("S", { ...W.get("S"), run: "running", status: {} });
    const sailing = W.fn.tileRunNow(), kept = W.get("tileSent") !== null;
    P.then.state = "done";
    const after = W.fn.tileRunNow();
    await check("15b. THE TILES CARD (tileRunNow), a tile whose way out is a passage: ABOARD while the passage is staged for Start "
          + "(its step is Start tile N), the tile UNDER WAY while she sails to it, and from the hand-over the tile whose line "
          + "she is on, as after a reload",
          () => staged.run === "idle" && staged.aboard === "S1" && sailing.run === "running" && sailing.aboard === "S1" && kept
                && W.get("tileSent") === null && after.aboard === null,
          () => JSON.stringify([staged, sailing, after]));
  }

  // ── 16. the console takes the record ────────────────────────────────────────────────────────────────────────────
  {
    const W = world(), P = W.fn.sailRecord(W.plan());
    P.state = "running"; P.sent = 0;
    // (one Python for all of them: the console's module takes seconds to load)
    const good = { fromSv: "S1", what: "S1 far box", state: "wait", tries: 0, seq: null };
    const cases = {
      good, plan: { ...good, fromSv: null, what: "the plan" }, none: undefined,
      ...Object.fromEntries(Object.values(O.OUTBOUND_STATE).map((st) => ["state_" + st, { ...good, state: st, seq: 7, tries: 1 }])),
      notRecord: "S1", badState: { ...good, state: "going" }, badSv: { ...good, fromSv: 3 }, noWhat: { ...good, what: "" },
      longWhat: { ...good, what: "x".repeat(401) }, badTries: { ...good, tries: "2" }, badSeq: { ...good, seq: true },
    };
    const recs = Object.fromEntries(Object.entries(cases).map(([k, then]) => [k, then === undefined ? P : { ...P, then }]));
    const py = ["import importlib.util as u, json, sys", "app = sys.argv[1]; sys.path.insert(0, app)",
      "spec = u.spec_from_file_location('asv_console_under_test', app + '/asv_console.py'); C = u.module_from_spec(spec); spec.loader.exec_module(C)",
      "out = {}", "for k, rec in json.loads(sys.stdin.read()).items():",
      "    try:", "        C._check_passage({'passage': rec}); out[k] = 'ok'",
      "    except Exception as e:", "        out[k] = 'REFUSED: ' + str(e)",
      "print('ANSWERS ' + json.dumps(out))"].join("\n");
    const r = require("child_process").spawnSync(process.env.PYTHON || "python", ["-c", py, APP.replace(/\\/g, "/")],
                                                 { encoding: "utf8", input: JSON.stringify(recs) });
    const line = (r.stdout || "").split("\n").find((l) => l.startsWith("ANSWERS "));
    if (!line) throw new Error("test setup: the console's check gave no answer: " + (r.stderr || r.error || "").toString().slice(-300));
    const A = JSON.parse(line.slice(8));
    const states = Object.values(O.OUTBOUND_STATE).map((st) => A["state_" + st]);
    await check("16. THE CONSOLE TAKES THE RECORD (asv_console.py's own _check_passage, which every save of the plan runs): a passage "
          + "with what follows it, in each state the page knows, with a survey named and with none; and one with none at all",
          () => A.good === "ok" && A.plan === "ok" && A.none === "ok" && states.length === 5 && states.every((x) => x === "ok"),
          () => JSON.stringify([A.good, A.plan, A.none, states]));
    await check("16b. ... and REFUSES one that is not one: not a record, a state it does not know, a survey that is no id, no label, "
          + "a label past 400 characters, and a count that is not a number",
          () => /^REFUSED: .*its then is not a record/.test(A.notRecord)
                && /^REFUSED: .*its then's state must be one of wait, sending, done, failed, left/.test(A.badState)
                && /^REFUSED: .*its then's survey is not a survey id/.test(A.badSv)
                && /^REFUSED: .*its then's what must be text/.test(A.noWhat)
                && /^REFUSED: .*its then's what must be text/.test(A.longWhat)
                && /^REFUSED: .*its then's tries must be a finite number/.test(A.badTries)
                && /^REFUSED: .*its then's seq must be a finite number/.test(A.badSeq),
          () => JSON.stringify(A).slice(0, 600));
  }

  // ── 17. the wiring ──────────────────────────────────────────────────────────────────────────────────────────────
  {
    const up = grab("doUpload"), at = (t) => up.indexOf(t);
    const names = Object.keys(O).filter((k) => k !== "default");
    const imp = /import \{([^}]*)\} from "\/static\/js\/outbound\.js";/.exec(H);
    const imported = imp ? imp[1].split(",").map((x) => x.trim()).filter(Boolean) : [];
    const unused = names.filter((n) => !imported.includes(n));
    await check("17. THE WIRING: the page imports every name static/js/outbound.js exports but the fuel sentence, which only that "
          + "module's own words use, and no name it does not export; in doUpload the far "
          + "plan is handed to the passage AFTER the checks that read nothing (the fix, the waypoint limit, lines never trimmed) "
          + "and BEFORE the refusal, the tide read and the chart read; and passageTick asks the hand-over of a passage that is done",
          () => imported.every((n) => names.includes(n)) && unused.length === 1 && unused[0] === "outboundFuelSay"
                && at("uploadFarPassage(wps)") > at("untrimmedRefusal(wps)") && at("uploadFarPassage(wps)") > at("routeTooLong(wps.length)")
                && at("uploadFarPassage(wps)") < at("uploadTooFar(wps)") && at("uploadTooFar(wps)") < at("uploadTideRisk(")
                && at("uploadTideRisk(") < at("ensureNogoCovers(")
                && /if\(P\.state === "done"\)\{ if\(typeof outboundTick === "function"\) outboundTick\(P, s\); return; \}/.test(grab("passageTick")),
          () => "imported " + imported.length + " of " + names.length);
  }

  __finished = true;
  console.log("\n" + (fails ? fails + " CHECK(S) FAILED" : "all " + ran + " checks passed"));
  process.exit(fails ? 1 : 0);
})();
