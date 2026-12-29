// tests/passage_wx.js - the forecast along a passage: the wind and sea in each section for the time she is expected
// there, the operator's limits, and what the weather costs her in fuel.
//
// The operator, 2026-12-28: "Start step 2" - the second of the two steps he was offered for the weather: "Put the
// forecast along a passage. Show wind and sea at each section's expected time, warn above limits you set, and allow for
// the wind in the fuel."
//
// DRIVEN: static/js/passagewx.js and static/js/fuel.js passageFuel directly; then the page's own passageWxAsk, planWind,
// passageJudge, passageSummary, passageLine, passageWxPlan, sailWxCheck, sailRefusal, sailPassage, passageWxSailed,
// sailWxFrom, sailWind, sailFuelAt,
// sailFuelShort, continuePassage, passageProgress, passageWxSail, passageWxSay, passageWxFrame, renderPassageWx,
// drawPassageWx and setWxLimits in a world of their own. What the world stands in for is what those functions only read or call: the
// console's answer to /api/wx/along, the clock and its timers, her fix and the console's state, the plan, the section's
// send, and the page's banner, note, question and record. The console's side is tests/wx_along.py.
//
//   1-1c    the module's numbers; a limit as typed, as the plan holds it, and as the console reads it
//   2-2d    a section's line: its stretches, a point along it, the courses asked
//   3-3e    what is asked of the console: one sample a section, timed in still water from the moment asked
//   4-4c    the console's answer is not trusted; the leeway on a course
//   5-5c    what is above the limits, and the worst of a forecast
//   6-6d    the weather's pieces along the sections, laid on a leg
//   7-7i    the fuel: charged where the weather costs it, never credited, clipped to the leg, cut at a harbor ring
//   8-8e    the page asks the console: the query, the answer, a refusal, no answer, sections read late
//   9-9e    a plan's fuel with its forecast; which forecast is charged
//   10-10g  the forecast read once the plan is in, said in the plan's banner or a note, and read again
//   11-11j  Sail passage's look at the weather: read again, the fuel refused, the question, and what ends it
//   12-12d  Sail passage itself: nothing sent before the look, the plan's forecast carried to the passage sailed, and
//           what she sailed on recorded after the command
//   13-13f  under way: where the forecast starts, what is charged to the next port, Continue passage's question, and the
//           progress record
//   14-14i  under way: read again every half hour at the passage's own speed, said once, by the window in charge
//   15-15f  every frame: which read is started, and when
//   16-16e  the Passage tab's forecast, the chart's marks, and the two limit fields
//   17      the words, exactly
//   18      the wiring
//
//   node tests/passage_wx.js      # exit 0 = pass, 1 = fail   (stdlib Node; 1c runs Python)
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
const P = require(path.join(APP, "static", "js", "passagewx.js"));
const F = require(path.join(APP, "static", "js", "fuel.js"));
const GEO = require(path.join(APP, "static", "js", "geodesy.js"));

let fails = 0, ran = 0;
async function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? await cond() : cond);
        note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + String(note).slice(0, 1400) + "]" : ""));
  if (!ok) fails++;
}
/** One reading of the page for each name: a world is built some sixty times, and the page is 3 MB. */
const once = (read) => { const kept = new Map(); return (name) => { if (!kept.has(name)) kept.set(name, read(name)); return kept.get(name); }; };
const grab = once(function grab(name) {
  const start = H.search(new RegExp("^(async )?function " + name + "\\(", "m"));
  if (start < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = H.indexOf("{", H.indexOf(")", start)), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
});
const decl = once((name) => { const m = new RegExp("^const " + name + " = [^;]*;", "m").exec(H); if (!m) throw new Error("test setup: const " + name + " not found in the page"); return m[0]; });
const letOf = once((name) => { const m = new RegExp("^let " + name + " = [^;]*;", "m").exec(H); if (!m) throw new Error("test setup: let " + name + " not found in the page"); return m[0]; });
const settle = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
const near = (a, b, eps) => Math.abs(a - b) <= (eps == null ? 1e-9 : eps);
/** A promise's value, or "STILL WAITING" where it has not come once everything in hand has run. */
const soon = (p) => Promise.race([p, settle(40).then(() => "STILL WAITING")]);

// ── the passage of these checks ──────────────────────────────────────────────────────────────────────────────────
// Three sections of straight stretches whose lengths and courses are exact in the module's own flat frame: 20 km
// north; 10 km east then 10 km north, to a fuel stop; 30 km east, to the arrival. At 10 kn (5.14444 m/s) the first two
// take 3,887.69 s each and the third 5,831.54 s.
const D2R = Math.PI / 180, M_DEG = 111320, KN = 0.514444, MS10 = 10 * KN;
const north = (p, m) => ({ lat: p.lat + m / M_DEG, lon: p.lon });
const east = (p, m) => ({ lat: p.lat, lon: p.lon + m / (M_DEG * Math.cos(p.lat * D2R)) });
const A = { lat: 43.0, lon: -70.5 }, B = north(A, 20000), C = east(B, 10000), DP = north(C, 10000), E = east(DP, 30000);
const SECS = [
  { from: A, to: B, via: [], end: "hold", port: null, lengthM: 20000 },
  { from: B, to: DP, via: [C], end: "port", port: 1, lengthM: 20000 },
  { from: DP, to: E, via: [], end: "port", port: 2, lengthM: 30000 },
];
const T0 = 1800000000000, T0S = T0 / 1000;           // the clock of these checks, in ms and in seconds
const MIN = 60000;
const VESSEL = JSON.parse(fs.readFileSync(path.join(APP, "vessels", "drix08_em712.json"), "utf8"));
const MODEL = F.energyModel(VESSEL, VESSEL.propulsion.speeds_kn.high);
const RATE10 = MODEL.rateAt(10) / 3600, RATE5 = MODEL.rateAt(5) / 3600;            // energy a second, at 10 and at 5 kn
const PER_M = RATE10 / MS10, RESERVE_LEVEL = MODEL.floor + MODEL.reserve;
/** A leeway of `d` m/s on her nose, whatever her course: [east, north]. */
const head = (d) => (c) => [-d * Math.sin(c * D2R), -d * Math.cos(c * D2R)];
/** ... and one from astern. */
const astern = (d) => (c) => [d * Math.sin(c * D2R), d * Math.cos(c * D2R)];
const when = (t) => "@" + (t - T0S);                 // a time as seconds from the clock of these checks

/** A console's row for a sample that asked `courses`, from a short description. */
function rowOf(spec, courses) {
  const s = spec || {};
  return {
    wind: s.wind ? { kn: s.wind[0], from: s.wind[1], gust_kn: s.wind[2] == null ? null : s.wind[2], by: s.windBy || "the National Weather Service's forecast" } : null,
    sea: s.sea ? { hs_m: s.sea[0], tp_s: s.sea[1], tp_est: false, from: s.sea[2], est: !!s.est, by: s.est ? "estimated from the wind" : "NOAA's global wave forecast" } : null,
    lee: s.lee === null ? null : courses.map((c) => (s.lee ? s.lee(c) : [0, 0])),
    why: s.why || "", late: !!s.late,
  };
}
/** The samples a query asked for: [{lat, lon, t, courses}]. */
function asked(url) {
  const q = new URL("http://x" + url).searchParams;
  return { kn: +q.get("kn"), pts: q.get("pts").split(";").map((p) => { const a = p.split(",");
    return { lat: +a[0], lon: +a[1], t: +a[2], courses: a[3] ? a[3].split(":").map(Number) : [] }; }) };
}
const ok = (json) => ({ ok: true, status: 200, json: async () => json });
const refused = (status, json) => ({ ok: false, status, json: async () => { if (json === undefined) throw new Error("not JSON"); return json; } });

// The forecast most checks read: a quiet first section, a second ABOVE both limits (20 kn, 1.5 m) with 0.6 m/s on her
// nose, and a third with a sea only estimated from the wind and 0.3 m/s on her nose.
const SPEC = [
  { wind: [12, 200, 15], sea: [0.8, 6, 210] },
  { wind: [25, 310, 33], sea: [2.2, 9, 300], lee: head(0.6) },
  { wind: [18, 320, null], sea: [1.1, 5, 320], est: true, lee: head(0.3) },
];
const QUIET = [{ wind: [8, 90, 9], sea: [0.4, 5, 90] }, { wind: [9, 90, 10], sea: [0.5, 5, 90] }, { wind: [7, 90, null], sea: [0.3, 4, 90] }];

/** A plan as Plan passage keeps it: her position to P1 (a fuel stop) to P2 (the arrival). */
function plan(o) {
  const pts = [{ ...A, port: true, t: 0 }, { ...DP, port: true, t: 1 }, { ...E, port: true, t: 2 }];
  return Object.assign({
    points: pts, lengthM: 70000, twKn: 10, floorM: 3, level0: null, fuel: null, ends: null, model: MODEL,
    legs: [{ i: 0, lengthM: 40000, narrow: [], pts: [A, B, C, DP] }, { i: 1, lengthM: 30000, narrow: [], pts: [DP, E] }],
    fuelLegs: [{ from: pts[0], to: pts[1], lengthM: 40000, legs: [0], whole: true },
               { from: pts[1], to: pts[2], lengthM: 30000, legs: [1], whole: true }],
    sections: SECS.map((c) => ({ ...c })),
  }, o || {});
}
/** A passage being sailed, from that plan. */
function sailed(o) {
  return Object.assign({ id: "Ptest", t: T0, kn: 10, floor_m: 3, points: plan().points, sections: SECS.map((c) => ({ ...c })),
                         state: "running", sent: 1, sec: 0, base: 0, end: null, route: null, breakoff: null, note: "" }, o || {});
}

/** A world for the page's functions (the header says what it stands in for). */
function world(o) {
  const w = Object.assign({
    banners: [], notes: [], logs: [], asks: [], fetches: [], sent: [], ops: [], timers: [], sailBtn: [],
    saves: 0, renders: 0, panels: 0, clock: T0, answer: true, sup: true, refuse: null, canCommand: true, hidden: false,
    kn: 10, sog: false, harbor: null, model: MODEL, dom: {}, spec: SPEC, calm: false, hand: [],
    S: { armed: true, estop: false, run: "idle", mode: "sim", status: { fuel_l: MODEL.full } },
    asv: { ...A }, mission: { wind_limit_kn: null, sea_limit_m: null, passage: null },
  }, o || {});
  w.el = () => { const e = { style: {}, value: "", textContent: "", dataset: {}, writes: 0, _html: "", cls: {},
                             get innerHTML() { return this._html; }, set innerHTML(v) { this._html = v; this.writes++; } };
                 e.classList = { toggle(name, on) { e.cls[name] = !!on; } };
                 return e; };
  // the console: every sample answered from the world's `spec`, by the section it was asked for (the order asked)
  w.answerFor = (url) => { const q = asked(url); const k0 = w.k0 || 0;
    return { ok: true, at: w.clock / 1000, kn: q.kn, calm: w.calm, hand: w.hand, rho: 1025,
             rows: q.pts.map((p, i) => rowOf(w.spec[i + k0], p.courses)) }; };
  if (!w.fetch) w.fetch = async (url) => { w.fetches.push(url); return ok(w.answerFor(url)); };
  w.fire = (ms) => { for (const t of w.timers.filter((x) => x.on && x.ms === ms)) { t.on = false; t.fn(); } };
  const FNS = ["sayUnlessAlarm", "rocEsc", "recNum", "fuelPct", "sailSegM", "sectionRest", "sailRestM", "sailPortName", "sailPortWalk",
    "sailPortSay", "sailRecord", "wxLimits", "passageSog", "passageWxAsk", "planWind", "passageWxRecord", "passageWxPlan",
    "passageWxSayPlan", "sailWxCheck", "sailWxCarry", "sailWxFrom", "sailWind", "sailWxAhead", "passageWxSay", "passageWxSail",
    "passageWxFrame", "passageWxNow", "renderPassageWx", "drawPassageWx", "setWxLimits", "passageJudge", "passageSummary",
    "sailRefusal", "sailFuelAt", "sailFuelShort", "continuePassage", "sailPassage", "passageProgress", "passageLine", "passageWxSailed"];
  const src = [
    "const {WX, windLimitOf, seaLimitOf, wxSamples, wxQuery, wxRows, wxOver, wxOverKeys, wxWorst, wxPieces, wxLay, wxWindSay, wxSeaSay, wxOverSay, wxLine, wxBanner} = w.P;",
    "const {passageFuel, reservePctSay, energyLevel} = w.F;",
    "let S = w.S, asv = w.asv, mission = w.mission, passage = w.passage || null;",
    "let passageBusy = false, sailBusy = false, sailTriedAt = 0, sailSaid = null, routeStopGen = 0, routeStopName = null, lockTransit = null, passagePreRead = null;",
    "const Date = class extends globalThis.Date { static now(){ return w.clock; } };",
    "const setTimeout = (fn, ms) => { const t = {fn, ms, on: true}; w.timers.push(t); return t; }, clearTimeout = (t) => { if (t) t.on = false; };",
    "const document = {get visibilityState(){ return w.hidden ? 'hidden' : 'visible'; }};",
    "const performance = {now: () => 1000}, window = {_wpIndex: 0};",
    "const fetch = (url, opts) => w.fetch(url, opts);",
    "const $ = (id) => w.dom[id] || (w.dom[id] = w.el());",
    "const fuelModel = () => w.model, V = {SPEED_KN: {transit: w.kn}}, roleSpeed = () => 'transit';",
    "const isSogKey = () => !!w.sog, sogLimitsKn = () => ({floorKn: 1, topKn: 10, lookaheadM: 0, slow: false});",
    "const harborPlanned = () => w.harbor, distTo = w.G.distTo, M_PER_DEG_LAT = 111320;",
    "const fuelFmt = (m, x) => x.toFixed(1) + ' L', fmtDist = (m) => (m / 1000).toFixed(1) + ' km', fmtDur = (s) => Math.round(s / 60) + ' min';",
    "const passageName = (p) => p && p.t ? 'P' + p.t : 'her position', passageRefusal = () => w.refuse, passageEndsSay = () => '';",
    "const passageAlong = (plan, fl, m) => ({at: Math.round(m)});",
    "const PASSAGE_LEG_WHY = {}, PASSAGE_PORT_R_M = 2000;",
    "const canCommand = () => w.canCommand, supervising = () => w.sup;",
    "const showBanner = (t) => { w.banners.push(t); const b = $('#encbanner'); b.textContent = t; b.style.display = 'block'; }, flashNote = (t) => w.notes.push(t);",
    "const logClient = (k, d) => w.logs.push([k, d]), saveMission = () => { w.saves++; }, render = () => { w.renders++; };",
    "const updateTransitPanel = () => { w.panels++; }, applyCmdState = () => {}, updateSailButton = () => { w.sailBtn.push(sailWxBusy); };",
    "const guiConfirm = async (title, msg, opts) => { w.asks.push({title, msg, opts}); if (w.duringAsk) w.duringAsk(w, api); return w.answer; };",
    "const surgeWhen = (t) => '@' + (t - " + T0S + ");",
    "const ctx = new Proxy({}, {get: (t, k) => (k in t ? t[k] : (...a) => { w.ops.push([k, ...a]); }), set: (t, k, v) => { t[k] = v; return true; }});",
    "const fillHaloed = (t, x, y) => { w.ops.push(['text', t, Math.round(x), Math.round(y)]); };",
    "const lockEnd = () => {}, newMission = () => {}, lateKeeps = () => '', outboundUnderWaySay = () => '', OUTBOUND_STATE = {WAIT: 'wait'}, CHART_READ_GONE_MS = 1000;",
    // (a section's send: what was sent, and whether Sail passage's look at the weather was still standing then)
    "const sailSend = async (P, k) => { w.sent.push(['section', k, sailWxBusy]); w.logsAtSend = w.logs.length; return w.sendAnswer || {route: [{}, {}], water: {say: 'MLLW +1.0 m'}, held: ''}; };",
    "const continueRefusal = () => w.contRefuse || null, continueSend = async (P, auto) => { w.sent.push(['continue', auto]); };",
    // (the progress record's own readings: the route aboard, and the card's memo and line, which are not the forecast's)
    "const sailOwns = () => true, sailLeftM = () => w.leftM, sailLine = () => 'the card line', fuelProj = null, indexedRoute = () => null, FUEL_PROJECT_MS = 10000;",
    decl("PASSAGE_LOG_MS"), letOf("passageLogged"),
    decl("PASSAGE_ONGOING"), decl("WX_ASK_MS"), decl("WX_SAIL_WAIT_MS"), decl("WX_SAIL_FRESH_MS"), decl("WX_RETRY_MS"),
    letOf("passageWx"), letOf("passageWxRun"), letOf("passageWxTried"), letOf("passageWxOk"), letOf("passageWxShown"), letOf("sailWxBusy"),
    FNS.map(grab).join("\n"),
    "const api = {" + FNS.join(", ") + ",",
    "  ASK: WX_ASK_MS, SAIL_WAIT: WX_SAIL_WAIT_MS, SAIL_FRESH: WX_SAIL_FRESH_MS, RETRY: WX_RETRY_MS,",
    "  stop: (name) => { routeStopGen++; routeStopName = name; },",
    "  st: () => ({mission, passage, passageWx, passageWxRun, passageWxTried, passageWxOk, sailWxBusy, sailBusy, passageBusy, S, asv}),",
    "  set: (k, v) => { eval(k + ' = v'); }};",
    "return api;",
  ].join("\n");
  w.P = P; w.F = F; w.G = GEO;
  w.api = new Function("w", src)(w);
  return w;
}
/** A forecast as the page holds it, for a plan read at the world's clock: the module's own rows of the world's answer. */
function held(w, sections, k0, firstM, extra) {
  const q = P.wxSamples(sections, k0 || 0, firstM == null ? null : firstM, w.clock / 1000, 10);
  w.k0 = k0 || 0;
  const rows = P.wxRows(q.samples, w.answerFor("/api/wx/along?" + P.wxQuery(q.samples, 10)));
  w.k0 = 0;
  return Object.assign({ at: w.clock, t0: w.clock, k0: k0 || 0, rows, more: q.more, calm: false, hand: [] }, extra || {});
}
const SAID = {};                                     // the words gathered for check 17

(async () => {
  // ── 1. the module's numbers, and a limit ─────────────────────────────────────────────────────────────────────
  await check("1. THE MODULE'S NUMBERS: 48 sections in one ask, courses to 5 degrees and 12 a section, read again every 30 min, "
        + "charged no longer than 90 min; a wind limit of 1 to 100 kn and a sea limit of 0.1 to 15 m",
        () => JSON.stringify(P.WX) === JSON.stringify({ MAX_SECTIONS: 48, COURSE_STEP_DEG: 5, MAX_COURSES: 12, REREAD_MS: 1800000,
                                                         STALE_MS: 5400000, WIND_MIN_KN: 1, WIND_MAX_KN: 100, SEA_MIN_M: 0.1, SEA_MAX_M: 15 })
              && Object.isFrozen(P.WX),
        () => JSON.stringify(P.WX));
  const LIMITS = [20, "20", 20.4, 20.5, 1, 100, 0.99, 100.01, 0, -5, "", "  ", null, undefined, "abc", NaN, Infinity, true, [20]];
  const SEAS = [1.5, "1.5", 1.25, 1.24, 0.14, 0.1, 15, 0.09, 15.01, 0, "", null, "x", NaN];
  await check("1b. A LIMIT AS TYPED: a number in range rounded halves up - the wind to a knot, the sea to a tenth of a meter; a "
        + "blank is OFF (null); anything else - out of range, not a number, not a value at all - is REFUSED (undefined)",
        () => JSON.stringify(LIMITS.map((v) => { const x = P.windLimitOf(v); return x === undefined ? "refused" : x; }))
                === JSON.stringify([20, 20, 20, 21, 1, 100, "refused", "refused", "refused", "refused", null, null, null, null,
                                    "refused", "refused", "refused", "refused", "refused"])
              && JSON.stringify(SEAS.map((v) => { const x = P.seaLimitOf(v); return x === undefined ? "refused" : x; }))
                === JSON.stringify([1.5, 1.5, 1.3, 1.2, 0.1, 0.1, 15, "refused", "refused", "refused", null, null, "refused", "refused"]),
        () => JSON.stringify([LIMITS.map((v) => P.windLimitOf(v)), SEAS.map((v) => P.seaLimitOf(v))]));
  {
    const nums = [20, 20.4, 20.5, 1, 100, 0.99, 100.01, 0, 1.5, 1.25, 1.24, 0.14, 0.1, 15, 0.09, 15.01, 7.05, 7.049];
    const py = ["import importlib.util as u, json, sys", "app = sys.argv[1]; sys.path.insert(0, app)",
      "spec = u.spec_from_file_location('asv_console_under_test', app + '/asv_console.py'); C = u.module_from_spec(spec); spec.loader.exec_module(C)",
      "print('ANSWERS ' + json.dumps([[C._wind_limit_kn(v), C._sea_limit_m(v)] for v in json.loads(sys.stdin.read())]))"].join("\n");
    const r = require("child_process").spawnSync(process.env.PYTHON || "python", ["-c", py, APP.replace(/\\/g, "/")],
                                                 { encoding: "utf8", input: JSON.stringify(nums) });
    const line = (r.stdout || "").split("\n").find((l) => l.startsWith("ANSWERS "));
    if (!line) throw new Error("test setup: the console's limits gave no answer: " + (r.stderr || r.error || "").toString().slice(-300));
    const con = JSON.parse(line.slice(8)), page = nums.map((v) => [P.windLimitOf(v) ?? null, P.seaLimitOf(v) ?? null]);
    await check("1c. THE CONSOLE READS A LIMIT AS THE PAGE DOES (asv_console.py _wind_limit_kn, _sea_limit_m): the same number for "
          + "each of 18 values, a half rounded up by both, and none where the page refuses",
          () => JSON.stringify(con) === JSON.stringify(page) && con[2][0] === 21 && con[9][1] === 1.3 && con[16][1] === 7.1,
          () => JSON.stringify({ con, page }));
  }

  // ── 2. a section's line ──────────────────────────────────────────────────────────────────────────────────────
  const st1 = P.sectionStretches(SECS[1]);
  await check("2. A SECTION'S STRETCHES share its own length out as they lie, each with its unit vector and course: 10 km due east "
        + "then 10 km due north; a section measured 5% longer than its line has each stretch 5% longer",
        () => st1.length === 2 && near(st1[0].m, 10000, 1e-6) && near(st1[1].m, 10000, 1e-6)
              && near(st1[0].u.e, 1, 1e-9) && near(st1[0].u.n, 0, 1e-9) && near(st1[0].course, 90, 1e-6)
              && near(st1[1].u.e, 0, 1e-9) && near(st1[1].u.n, 1, 1e-9) && near(st1[1].course, 0, 1e-6)
              && P.sectionStretches({ ...SECS[1], lengthM: 21000 }).every((x) => near(x.m, 10500, 1e-6)),
        () => JSON.stringify(st1));
  await check("2b. ... a section with no line of its own is one stretch nothing is asked of (no course), and one with no length none",
        () => JSON.stringify(P.sectionStretches({ from: A, to: A, via: [], lengthM: 500 })) === JSON.stringify([{ m: 500, u: { e: 0, n: 1 }, course: null }])
              && P.sectionStretches({ from: A, to: A, via: [], lengthM: 0 }).length === 0 && P.sectionStretches(null).length === 0
              && JSON.stringify(P.sectionCourses({ from: A, to: A, via: [], lengthM: 500 })) === "[]");
  const pt = (f) => P.sectionPoint(SECS[1], f);
  await check("2c. A POINT ALONG IT: a quarter of the way is 5 km east of its start, three quarters 5 km north of its corner; a "
        + "fraction outside 0 to 1 is an end of it",
        () => near(pt(0.25).lat, B.lat, 1e-9) && near(pt(0.25).lon, east(B, 5000).lon, 1e-9)
              && near(pt(0.75).lat, north(C, 5000).lat, 1e-9) && near(pt(0.75).lon, C.lon, 1e-9)
              && near(pt(-1).lat, B.lat, 1e-12) && near(pt(-1).lon, B.lon, 1e-12) && near(pt(7).lat, DP.lat, 1e-12) && near(pt(7).lon, DP.lon, 1e-12)
              && P.sectionPoint(null, 0.5) === null,
        () => JSON.stringify([pt(0.25), pt(0.75)]));
  {
    // thirteen stretches, each on a course of its own, the k-th k km long: the twelve longest are asked, in rising order
    const pts = [A];
    for (let k = 1; k <= 13; k++) { const c = (k * 25) * D2R, last = pts[pts.length - 1];
      pts.push(east(north(last, 1000 * k * Math.cos(c)), 1000 * k * Math.sin(c))); }
    const zig = { from: pts[0], to: pts[13], via: pts.slice(1, 13), lengthM: 91000 };
    const cs = P.sectionCourses(zig);
    // ... twelve courses of 3 km each, and a thirteenth, due north, on two stretches of 2 km: 4 km of the section, the most
    const pts2 = [A, north(A, 2000)];
    for (let k = 1; k <= 12; k++) { const c = (k * 25) * D2R, last = pts2[pts2.length - 1];
      pts2.push(east(north(last, 3000 * Math.cos(c)), 3000 * Math.sin(c))); }
    pts2.push(north(pts2[pts2.length - 1], 2000));
    const cs2 = P.sectionCourses({ from: pts2[0], to: pts2[pts2.length - 1], via: pts2.slice(1, -1), lengthM: 40000 });
    await check("2d. THE COURSES ASKED: each stretch's to the nearest 5 degrees (357.6 is 0, 2.4 is 0, 2.6 is 5), the 12 that carry "
          + "the most of the section's length, in rising order - of thirteen, the shortest stretch's is left out; and a course "
          + "sailed on two stretches counts both of them",
          () => P.courseStep(357.6) === 0 && P.courseStep(2.4) === 0 && P.courseStep(2.6) === 5 && P.courseStep(-3) === 355 && P.courseStep(92.5) === 95
                && JSON.stringify(P.sectionCourses(SECS[1])) === "[0,90]" && JSON.stringify(P.sectionCourses(SECS[0])) === "[0]"
                && cs.length === 12 && !cs.includes(25) && cs.includes(50) && cs.includes(325)
                && cs.every((c, i) => i === 0 || c > cs[i - 1])
                && cs2.length === 12 && cs2.includes(0),
          () => JSON.stringify([cs, cs2]));
  }

  // ── 3. what is asked ─────────────────────────────────────────────────────────────────────────────────────────
  const Q = P.wxSamples(SECS, 0, null, T0S, 10);
  const mid0 = north(A, 10000), mid2 = east(DP, 15000);
  await check("3. ONE SAMPLE A SECTION, timed in still water from the moment asked: at 10 kn she is in the first 20 km for 3,888 s "
        + "(its middle at 1,944 s), in the second from 3,888 to 7,775 s, in the 30 km third to 13,607 s - and each is asked "
        + "at the middle of its section, with its courses",
        () => Q.samples.length === 3 && Q.more === 0
              && JSON.stringify(Q.samples.map((s) => [s.sec, s.tIn - T0S, s.t - T0S, s.tOut - T0S, s.courses]))
                 === JSON.stringify([[0, 0, 1944, 3888, [0]], [1, 3888, 5832, 7775, [0, 90]], [2, 7775, 10691, 13607, [90]]])
              && near(Q.samples[0].lat, mid0.lat, 1e-9) && near(Q.samples[0].lon, mid0.lon, 1e-9)
              && near(Q.samples[1].lat, C.lat, 1e-9) && near(Q.samples[1].lon, C.lon, 1e-9)
              && near(Q.samples[2].lat, mid2.lat, 1e-9) && near(Q.samples[2].lon, mid2.lon, 1e-9),
        () => JSON.stringify(Q.samples.map((s) => [s.sec, s.tIn - T0S, s.t - T0S, s.tOut - T0S, s.courses])));
  const Q5 = P.wxSamples(SECS, 0, 5000, T0S, 10), Q26 = P.wxSamples(SECS, 0, 26000, T0S, 10);
  await check("3b. UNDER WAY the first section is what she has LEFT of it: with 5 km to its end she is in it 972 s, it is asked "
        + "17.5 km along (the middle of what is left), and the next starts then; with 26 km to go - 6 km back to it and all "
        + "20 km of it - it is asked 7 km along, the middle of her way",
        () => JSON.stringify([Q5.samples[0].tIn - T0S, Q5.samples[0].t - T0S, Q5.samples[0].tOut - T0S, Q5.samples[1].tIn - T0S, Q5.samples[1].t - T0S])
                 === JSON.stringify([0, 486, 972, 972, 2916])
              && near(Q5.samples[0].lat, north(A, 17500).lat, 1e-9)
              && near(Q26.samples[0].lat, north(A, 7000).lat, 1e-9) && Q26.samples[0].tOut - T0S === 5054,
        () => JSON.stringify([Q5.samples.map((s) => [s.tIn - T0S, s.t - T0S, s.tOut - T0S]), Q26.samples[0]]));
  const Q1 = P.wxSamples(SECS, 1, null, T0S, 10), Q2 = P.wxSamples(SECS, 0, null, T0S, 10, 2);
  await check("3c. FROM A LATER SECTION the clock starts there; and past the most asked in one go, the rest are counted (`more`), "
        + "to be read as she nears them",
        () => JSON.stringify(Q1.samples.map((s) => [s.sec, s.tIn - T0S])) === JSON.stringify([[1, 0], [2, 3888]]) && Q1.more === 0
              && Q2.samples.length === 2 && Q2.more === 1 && P.wxSamples(SECS, 2, null, T0S, 10, 2).more === 0);
  await check("3d. NOTHING IS ASKED with no speed, no clock or no sections; a section index that is not one starts at the first",
        () => P.wxSamples(SECS, 0, null, T0S, 0).samples.length === 0 && P.wxSamples(SECS, 0, null, NaN, 10).samples.length === 0
              && P.wxSamples(null, 0, null, T0S, 10).samples.length === 0 && P.wxSamples(SECS, -2, null, T0S, 10).samples[0].sec === 0
              && P.wxSamples(SECS, 1.5, null, T0S, 10).samples[0].sec === 0);
  const QUERY = "kn=10.00&pts=" + [[mid0, 1944, "0"], [C, 5832, "0:90"], [mid2, 10691, "90"]]
    .map(([p, dt, c]) => [p.lat.toFixed(4), p.lon.toFixed(4), T0S + dt, c].join(",")).join(";");
  await check("3e. THE QUERY: her speed to two places, then each sample LAT,LON,EPOCH,COURSE:COURSE - four places of a degree, the "
        + "time in whole seconds - joined by semicolons",
        () => P.wxQuery(Q.samples, 10) === QUERY && /^kn=10\.00&pts=43\.0898,-70\.5000,1800001944,0;/.test(QUERY),
        () => P.wxQuery(Q.samples, 10));

  // ── 4. the console's answer ──────────────────────────────────────────────────────────────────────────────────
  const R = P.wxRows(Q.samples, { rows: [
    { wind: { kn: 22, from: 360, gust_kn: 30, by: "A".repeat(100) }, sea: { hs_m: 2.1, tp_s: 8, tp_est: false, from: 310, est: false, by: "B" },
      lee: [[0.1, -0.2]], why: "w".repeat(400), late: false },
    { wind: { kn: "22", from: 300 }, sea: { hs_m: 1, tp_s: null, tp_est: 1, from: 720, est: 1, by: 7 }, lee: [[0.1, -0.2]], why: 5, late: false },
  ] });
  await check("4. THE ANSWER LAID ON WHAT WAS ASKED, row by row, in the page's own names: the wind and its gust, the sea, the "
        + "leeway on each course asked, why, and whether it was late - a direction of 360 is 0, and words are cut to length",
        () => R.length === 3 && R[0].sec === 0 && R[0].t === Q.samples[0].t && R[0].tIn === Q.samples[0].tIn
              && JSON.stringify(R[0].wind) === JSON.stringify({ kn: 22, from: 0, gustKn: 30, by: "A".repeat(80) })
              && JSON.stringify(R[0].sea) === JSON.stringify({ hs: 2.1, tp: 8, tpEst: false, from: 310, est: false, by: "B" })
              && JSON.stringify(R[0].lee) === JSON.stringify([{ e: 0.1, n: -0.2 }]) && R[0].why.length === 300 && R[0].late === false,
        () => JSON.stringify(R[0]).slice(0, 400));
  const odd = (r) => P.wxRows(Q.samples, { rows: [r] })[0];
  const ODD = {
    seas: [{ hs_m: "2" }, { hs_m: Infinity }, { hs_m: 41 }, { hs_m: -1 }].map((q) => odd({ sea: q }).sea),
    winds: [{ kn: 22 }, { kn: 22, from: "north" }, { kn: 22, from: 361 }].map((q) => odd({ wind: q }).wind),
    gusts: ["30", 500, 30].map((g) => odd({ wind: { kn: 22, from: 10, gust_kn: g } }).wind.gustKn),
  };
  await check("4b. NOTHING IN IT IS TRUSTED TO BE A NUMBER: a wind whose speed is a string is no wind, nor is one with no "
        + "direction or one past 360; a sea whose height is a string, is not finite, is over 40 m or under 0 is no sea; a "
        + "sea's period or direction that is not one is none, the sea kept, and so is a gust; a leeway that does not match "
        + "the courses asked is none; a row the console did not send is LATE, with no wind, no sea and no leeway",
        () => R[1].wind === null && JSON.stringify(R[1].sea) === JSON.stringify({ hs: 1, tp: null, tpEst: true, from: null, est: true, by: "" })
              && R[1].lee === null && R[1].why === "" && R[1].late === false
              && R[2].wind === null && R[2].sea === null && R[2].lee === null && R[2].late === true
              && P.wxRows(Q.samples, null).every((r) => r.late && !r.wind && !r.sea)
              && P.wxRows(Q.samples, { rows: [{ wind: { kn: NaN, from: 10 }, sea: { hs_m: Infinity }, lee: [[0.1, "x"]] }] })[0].wind === null
              && P.wxRows(Q.samples, { rows: [{ wind: { kn: 300, from: 10 }, sea: { hs_m: 41 }, lee: [[0.1, 25]] }] })[0].lee === null
              && JSON.stringify(ODD) === JSON.stringify({ seas: [null, null, null, null], winds: [null, null, null], gusts: [null, null, 30] }),
        () => JSON.stringify([R[1], R[2], ODD]));
  const LR = { courses: [0, 90], lee: [{ e: 1, n: 0 }, { e: 0, n: 1 }] };
  await check("4c. THE LEEWAY ON A COURSE is the one asked nearest to it, round the compass (350 is nearest 0), the first asked "
        + "where two are as near; none where the row has none, or the stretch has no course",
        () => P.leeFor(LR, 10) === LR.lee[0] && P.leeFor(LR, 80) === LR.lee[1] && P.leeFor(LR, 350) === LR.lee[0] && P.leeFor(LR, 46) === LR.lee[1]
              && P.leeFor(LR, 45) === LR.lee[0]
              && P.leeFor(LR, 200) === LR.lee[1] && P.leeFor(LR, null) === null && P.leeFor({ courses: [0], lee: null }, 0) === null
              && P.leeFor(null, 0) === null && P.leeFor({ courses: [], lee: [] }, 0) === null);

  // ── 5. above the limits ──────────────────────────────────────────────────────────────────────────────────────
  const row = (sec, kn, hs, est) => ({ sec, lat: 0, lon: 0, t: T0S + 1000 * sec + 500, tIn: T0S + 1000 * sec, tOut: T0S + 1000 * sec + 1000, courses: [],
    wind: kn == null ? null : { kn, from: 300, gustKn: null, by: "" }, sea: hs == null ? null : { hs, tp: 7, tpEst: false, from: 300, est: !!est, by: "" },
    lee: null, why: "", late: false });
  const RW = [row(0, 20, 1.5), row(1, 20.1, 1.5), row(2, 12, 1.6, true), row(3, 12, 1.6), row(4, null, null), row(5, 40, 3)];
  const over = P.wxOver(RW, 20, 1.5);
  await check("5. ABOVE A LIMIT is strictly above it - a wind AT the limit is not - the sustained wind against the wind limit and "
        + "the wave height against the sea limit; a row with nothing read is above nothing",
        () => JSON.stringify(over.map((o) => [o.row.sec, o.wind, o.sea])) === JSON.stringify([[1, true, false], [3, false, true], [5, true, true]])
              && JSON.stringify(P.wxOverKeys(over)) === JSON.stringify(["1|wind", "3|sea", "5|wind", "5|sea"]),
        () => JSON.stringify(over.map((o) => [o.row.sec, o.wind, o.sea])));
  await check("5b. A SEA ESTIMATED FROM THE WIND IS NOT JUDGED: 1.6 m of it against a 1.5 m limit is not above it, where 1.6 m "
        + "forecast is; a gust is not judged either",
        () => !over.some((o) => o.row.sec === 2) && over.some((o) => o.row.sec === 3 && o.sea)
              && P.wxOver([{ ...row(0, 15, 1), wind: { kn: 15, from: 0, gustKn: 45, by: "" } }], 20, 1.5).length === 0);
  await check("5c. A LIMIT THAT IS OFF judges nothing: with neither set nothing is above them, with the wind's alone only the wind is",
        () => P.wxOver(RW, null, null).length === 0 && P.wxOver(RW, undefined, undefined).length === 0
              && JSON.stringify(P.wxOverKeys(P.wxOver(RW, 20, null))) === JSON.stringify(["1|wind", "5|wind"])
              && JSON.stringify(P.wxOverKeys(P.wxOver(RW, null, 1.5))) === JSON.stringify(["3|sea", "5|sea"])
              && P.wxOver(null, 20, 1.5).length === 0 && P.wxOverKeys(null).length === 0);
  const worst = P.wxWorst(RW), worstEst = P.wxWorst([row(0, 10, 0.9, true), row(1, 14, null)]);
  await check("5d. THE WORST OF A FORECAST: its strongest wind and its highest FORECAST sea - an estimated sea is never the "
        + "highest, and where every sea is an estimate there is none, said so",
        () => worst.wind.sec === 5 && worst.sea.sec === 5 && worst.est === false
              && P.wxWorst(RW.slice(0, 4)).wind.sec === 1 && P.wxWorst(RW.slice(0, 4)).sea.sec === 3
              && worstEst.wind.sec === 1 && worstEst.sea === null && worstEst.est === true
              && P.wxWorst([]).wind === null && P.wxWorst(null).sea === null && P.wxWorst([]).est === false);

  // ── 6. the pieces ────────────────────────────────────────────────────────────────────────────────────────────
  const WH = world();
  const FC = held(WH, SECS, 0, null);                // the forecast of SPEC, as the page holds it
  const pc = P.wxPieces(SECS, FC.rows, 0, 2);
  await check("6. THE WEATHER'S PIECES in the order sailed: every stretch of every section with the leeway its row gives on that "
        + "stretch's course - none in the quiet first section, 0.6 m/s on her nose on each stretch of the second (from the "
        + "east going east, from the north going north), 0.3 in the third",
        () => JSON.stringify(pc.map((p) => [p.sec, Math.round(p.m)])) === JSON.stringify([[0, 20000], [1, 10000], [1, 10000], [2, 30000]])
              && near(pc[0].drift.e, 0, 1e-9) && near(pc[0].drift.n, 0, 1e-9)
              && near(pc[1].drift.e, -0.6, 1e-9) && near(pc[1].drift.n, 0, 1e-9) && near(pc[1].u.e, 1, 1e-9)
              && near(pc[2].drift.e, 0, 1e-9) && near(pc[2].drift.n, -0.6, 1e-9) && near(pc[2].u.n, 1, 1e-9)
              && near(pc[3].drift.e, -0.3, 1e-9),
        () => JSON.stringify(pc.map((p) => [p.sec, Math.round(p.m), p.drift])));
  const pcLast = P.wxPieces(SECS, FC.rows, 1, 2, 4000), pcNoRow = P.wxPieces(SECS, FC.rows.slice(0, 1), 0, 1);
  await check("6b. ... of the first section only what is still to sail, when told: its last 4 km are the last 4 km of its second "
        + "stretch; and a section with no row has its stretches with no leeway (still water)",
        () => JSON.stringify(pcLast.map((p) => [p.sec, Math.round(p.m)])) === JSON.stringify([[1, 4000], [2, 30000]]) && near(pcLast[0].u.n, 1, 1e-9)
              && JSON.stringify(P.wxPieces(SECS, FC.rows, 1, 1, 14000).map((p) => Math.round(p.m))) === "[4000,10000]"
              && pcNoRow.length === 3 && pcNoRow[1].drift === null && pcNoRow[2].drift === null
              && P.wxPieces(SECS, FC.rows, 2, 9).length === 1 && P.wxPieces(null, FC.rows, 0, 2).length === 0,
        () => JSON.stringify(pcLast.map((p) => [p.sec, Math.round(p.m)])));
  const lay = P.wxLay(P.wxPieces(SECS, FC.rows, 0, 1), 41000, "scale"), unit = { e: 0, n: 1 };
  await check("6c. LAID ON A PLAN'S FUEL LEG the pieces share its length out: 40 km of sections on a leg the planner measured at "
        + "41 km start at 0, 20.5 and 30.75 km - and only the pieces that carry a leeway are kept",
        () => JSON.stringify(P.wxLay([{ m: 20000, u: unit, drift: unit }, { m: 10000, u: unit, drift: unit }, { m: 10000, u: unit, drift: unit }], 41000, "scale")
                .map((p) => [Math.round(p.at), Math.round(p.m)])) === JSON.stringify([[0, 20500], [20500, 10250], [30750, 10250]])
              && P.wxLay([{ m: 5, u: unit, drift: null }, { m: 5, u: unit, drift: unit }], 10, "scale").length === 1
              && lay.length === 3 && near(lay[0].at, 0, 1e-6) && near(lay[1].at, 20500, 1e-6) && near(lay[2].at + lay[2].m, 41000, 1e-6),
        () => JSON.stringify(lay.map((p) => [Math.round(p.at), Math.round(p.m)])));
  const endLay = (L) => P.wxLay([{ m: 4000, u: unit, drift: unit }, { m: 30000, u: unit, drift: unit }], L, "end").map((p) => [Math.round(p.at), Math.round(p.m)]);
  await check("6d. LAID AGAINST A LEG'S END, as under way: the pieces end where the leg ends - a way back to the passage, ahead of "
        + "them, is still water (36 km: 2 km of it), and what lies behind her falls off the start (30 km: the first piece is "
        + "gone; 32 km: half of it); nothing on a leg with no length or with no pieces",
        () => JSON.stringify(endLay(36000)) === JSON.stringify([[2000, 4000], [6000, 30000]])
              && JSON.stringify(endLay(30000)) === JSON.stringify([[0, 30000]])
              && JSON.stringify(endLay(32000)) === JSON.stringify([[0, 2000], [2000, 30000]])
              && endLay(0).length === 0 && P.wxLay([], 100, "end").length === 0 && P.wxLay(null, 100, "scale").length === 0);

  // ── 7. the fuel ──────────────────────────────────────────────────────────────────────────────────────────────
  const U_N = { e: 0, n: 1 }, HEAD = { e: 0, n: -0.6 }, FOLLOW = { e: 0, n: 0.6 }, BEAM = { e: 0.6, n: 0 };
  const L1 = 30000, leg = [{ lengthM: L1 }];
  const still = F.passageFuel(MODEL, leg, 10, null)[0];
  const whole = (drift) => [[{ at: 0, m: L1, u: U_N, drift }]];
  await check("7. WITH NO WEATHER HANDED IN the passage's fuel is exactly as it was - the same figures with the two new arguments "
        + "left out, null, or holding no pieces for the leg - and the leg says nothing of a wind",
        () => JSON.stringify(F.passageFuel(MODEL, leg, 10, null, null, null, null)) === JSON.stringify([still])
              && JSON.stringify(F.passageFuel(MODEL, leg, 10, null, null, [null], { floorKn: 1, topKn: 14 })) === JSON.stringify([still])
              && JSON.stringify(F.passageFuel(MODEL, leg, 10, 200, { kn: 5, m: 1000 }, undefined)) === JSON.stringify(F.passageFuel(MODEL, leg, 10, 200, { kn: 5, m: 1000 }))
              && !("wind" in still) && !("windS" in still) && near(still.used, PER_M * L1, 1e-9));
  // 0.6 m/s on her nose: 10 kn through the water makes 5.14444 - 0.6 = 4.54444 m/s good, so each meter takes
  // 1/4.54444 - 1/5.14444 s longer, at 10 kn's burn
  const SLOWER = 1 / (MS10 - 0.6) - 1 / MS10;
  const hd = F.passageFuel(MODEL, leg, 10, null, null, whole(HEAD))[0];
  await check("7b. A LEEWAY ON HER NOSE IS CHARGED: 0.6 m/s against 10 kn through the water costs each meter 1/4.544 - 1/5.144 s "
        + "more at 10 kn's burn - the leg's fuel, its hours and what she arrives with carry it, and the leg says what it was",
        () => near(hd.windS, L1 * SLOWER, 1e-6) && near(hd.wind, L1 * SLOWER * RATE10, 1e-9) && hd.windM === L1 && hd.wind > 0
              && near(hd.used, still.used + hd.wind, 1e-9) && near(hd.arrive, still.arrive - hd.wind, 1e-9)
              && near(hd.hours, still.hours + hd.windS / 3600, 1e-12) && near(hd.arriveFrac, (hd.arrive - MODEL.floor) / (MODEL.full - MODEL.floor), 1e-12),
        () => JSON.stringify({ wind: hd.wind, windS: hd.windS, want: [L1 * SLOWER * RATE10, L1 * SLOWER], still: still.used, used: hd.used }));
  const fl = F.passageFuel(MODEL, leg, 10, null, null, whole(FOLLOW))[0];
  await check("7c. ... AND ONE THAT HELPS HER IS NEVER CREDITED: 0.6 m/s from astern adds nothing and takes nothing off - the "
        + "fuel, the hours and the arrival are still water's, and the leg says it was charged nothing",
        () => fl.wind === 0 && fl.windS === 0 && fl.windM === 0 && fl.used === still.used && fl.hours === still.hours && fl.arrive === still.arrive
              && fl.reachM === still.reachM);
  const bm = F.passageFuel(MODEL, leg, 10, null, null, whole(BEAM))[0], runB = F.legRun(10, BEAM, U_N, null);
  await check("7d. ... one on her beam costs what crabbing into it costs: less than on her nose, more than nothing, by the same "
        + "run the low-fuel return is reckoned with (legRun)",
        () => bm.wind > 0 && bm.wind < hd.wind && runB.groundMs < MS10
              && near(bm.wind, L1 * (F.legEnergy(MODEL, 1, runB.twKn, runB.groundMs) - PER_M), 1e-9),
        () => JSON.stringify({ beam: bm.wind, head: hd.wind, ground: runB.groundMs }));
  // (her burn is the file's law up to her top speed, 10 kn: at 7 kn there is room above her, at 10 kn none)
  const SOG = { floorKn: 1, topKn: 10 }, runS = F.legRun(7, HEAD, U_N, SOG), MS7 = 7 * KN, PER_M7 = MODEL.rateAt(7) / 3600 / MS7;
  const still7 = F.passageFuel(MODEL, leg, 7, null)[0], water7 = F.passageFuel(MODEL, leg, 7, null, null, whole(HEAD))[0];
  const sg = F.passageFuel(MODEL, leg, 7, null, null, whole(HEAD), SOG)[0], top = F.passageFuel(MODEL, leg, 10, null, null, whole(HEAD), SOG)[0];
  await check("7e. WHERE HER SPEED IS ORDERED OVER THE GROUND the same leeway costs fuel and no time: at 7 kn she holds 7 kn over "
        + "the ground by running 8.2 kn through the water, and is charged that burn - where through the water it costs her "
        + "time as well; and at her top speed, where the order cannot be held, it costs what it does through the water",
        () => sg.windS === 0 && sg.wind > 0 && near(sg.hours, still7.hours, 1e-12) && near(runS.twKn, 7 + 0.6 / KN, 1e-6) && near(runS.groundMs, MS7, 1e-9)
              && near(sg.wind, L1 * (F.legEnergy(MODEL, 1, runS.twKn, runS.groundMs) - PER_M7), 1e-9)
              && water7.windS > 0 && water7.hours > still7.hours
              && near(top.wind, hd.wind, 1e-9) && near(top.windS, hd.windS, 1e-6),
        () => JSON.stringify({ wind: sg.wind, windS: sg.windS, tw: runS.twKn, water: [water7.wind, water7.windS], top: [top.wind, top.windS] }));
  const clip = F.passageFuel(MODEL, leg, 10, null, null, [[{ at: -1000, m: 4000, u: U_N, drift: HEAD }, { at: 28000, m: 5000, u: U_N, drift: HEAD },
                                                              { at: 10000, m: 0, u: U_N, drift: HEAD }, { at: 12000, m: 500, u: U_N, drift: null }, null]])[0];
  // (a piece with no leeway is still water, whatever her order: 10 kn ordered over the ground on a hull that tops out at
  //  8 is still water's 10 kn in the plan, and the piece adds no time to it)
  const noLee = F.passageFuel(MODEL, leg, 10, null, null, [[{ at: 0, m: L1, u: U_N, drift: null }]], { floorKn: 1, topKn: 8 })[0];
  await check("7f. A PIECE IS CLIPPED TO THE LEG: one that starts 1 km before it is charged for its 3 km on it, one that runs 3 km "
        + "past its end for its 2 km on it; a piece with no length, no leeway or no value at all is passed over - one with "
        + "no leeway costs no fuel and no time, even at a speed ordered above what she can hold",
        () => clip.windM === 5000 && near(clip.wind, 5000 * SLOWER * RATE10, 1e-9) && near(clip.windS, 5000 * SLOWER, 1e-6)
              && noLee.wind === 0 && noLee.windS === 0 && noLee.windM === 0 && noLee.hours === still.hours,
        () => JSON.stringify({ windM: clip.windM, wind: clip.wind, want: 5000 * SLOWER * RATE10, noLee: [noLee.wind, noLee.windS, noLee.hours, still.hours] }));
  // a harbor speed of 5 kn within 1 km of each port: the first and the last kilometer are sailed at 5 kn (2.57222 m/s),
  // where the same 0.6 m/s costs 1/1.97222 - 1/2.57222 s a meter at 5 kn's burn
  const SLOWER5 = 1 / (5 * KN - 0.6) - 1 / (5 * KN), HARBOR = { kn: 5, m: 1000 };
  const ringStill = F.passageFuel(MODEL, leg, 10, null, HARBOR)[0], ring = F.passageFuel(MODEL, leg, 10, null, HARBOR, whole(HEAD))[0];
  await check("7g. ... AND CUT WHERE A HARBOR RING ENDS: within the ring she sails at the harbor speed, so the leeway is charged "
        + "there at 5 kn's run and burn - 2 km of it - and at 10 kn's over the 28 km between",
        () => near(ring.windS, 2000 * SLOWER5 + 28000 * SLOWER, 1e-6) && near(ring.wind, 2000 * SLOWER5 * RATE5 + 28000 * SLOWER * RATE10, 1e-9)
              && near(ring.used, ringStill.used + ring.wind, 1e-9) && ring.windM === L1
              && near(F.passageFuel(MODEL, leg, 10, null, { kn: 12, m: 1000 }, whole(HEAD))[0].wind, hd.wind, 1e-9),   // a harbor speed above hers: her own
        () => JSON.stringify({ wind: ring.wind, want: 2000 * SLOWER5 * RATE5 + 28000 * SLOWER * RATE10, windS: ring.windS }));
  // a level that arrives with 2% of the leg's burn in hand in still water
  const LEVEL = RESERVE_LEVEL + PER_M * L1 * 1.02, budget = LEVEL - RESERVE_LEVEL, EXTRA = SLOWER * RATE10;
  const okStill = F.passageFuel(MODEL, leg, 10, LEVEL)[0], short = F.passageFuel(MODEL, leg, 10, LEVEL, null, whole(HEAD))[0];
  const half = F.passageFuel(MODEL, leg, 10, LEVEL, null, [[{ at: 15000, m: 15000, u: U_N, drift: HEAD }]])[0];
  const early = F.passageFuel(MODEL, leg, 10, RESERVE_LEVEL + PER_M * 10000, null, [[{ at: 15000, m: 15000, u: U_N, drift: HEAD }]])[0];
  // 20 km of still water's fuel in hand: a piece from 5 to 10 km is crossed whole; and with a second from 15 km she is down to it there
  const LV20 = RESERVE_LEVEL + PER_M * 20000, P5 = { at: 5000, m: 5000, u: U_N, drift: HEAD };
  const past = F.passageFuel(MODEL, leg, 10, LV20, null, [[P5]])[0];
  const twice = F.passageFuel(MODEL, leg, 10, LV20, null, [[P5, { at: 15000, m: 10000, u: U_N, drift: HEAD }]])[0];
  await check("7h. A LEG THAT ARRIVES WITH THE RESERVE IN STILL WATER CAN FALL SHORT IN THE FORECAST, and where she is down to the "
        + "reserve is walked through the pieces: with the leeway all along it, at her fuel over the dearer burn; with it on "
        + "the second half only, at still water's burn to the half and the dearer one after; before a piece she never "
        + "reaches, where still water puts it; and past a piece she crosses whole, what that piece cost her is gone from "
        + "what she has left - on in still water, or into the next piece",
        () => okStill.ok === true && short.ok === false && short.arrive < RESERVE_LEVEL
              && near(short.reachM, budget / (PER_M + EXTRA), 1e-6) && short.reachM < L1
              && half.ok === false && near(half.reachM, 15000 + (budget - PER_M * 15000) / (PER_M + EXTRA), 1e-6)
              && near(early.reachM, 10000, 1e-6) && near(okStill.reachM, budget / PER_M, 1e-6)
              && near(past.reachM, 20000 - 5000 * EXTRA / PER_M, 1e-6) && past.reachM < 20000 - 1
              && near(twice.reachM, 15000 + 5000 * (PER_M - EXTRA) / (PER_M + EXTRA), 1e-6),
        () => JSON.stringify({ short: short.reachM, want: budget / (PER_M + EXTRA), half: half.reachM, early: early.reachM,
                               past: past.reachM, wantPast: 20000 - 5000 * EXTRA / PER_M, twice: twice.reachM }));
  const two = F.passageFuel(MODEL, [{ lengthM: 20000 }, { lengthM: L1 }], 10, 150, null, [null, whole(HEAD)[0]]);
  await check("7i. EACH LEG HAS ITS OWN PIECES: with the second leg's alone the first is still water's from the level aboard and "
        + "says nothing of a wind, and the second is charged from a full tank",
        () => !("wind" in two[0]) && two[0].start === 150 && near(two[0].used, PER_M * 20000, 1e-9)
              && two[1].start === MODEL.full && near(two[1].wind, hd.wind, 1e-9) && near(two[1].used, PER_M * L1 + hd.wind, 1e-9));

  // ── 8. the page asks the console ─────────────────────────────────────────────────────────────────────────────
  const W8 = world();
  const a8 = await W8.api.passageWxAsk(SECS, 0, null, 10);
  await check("8. THE PAGE ASKS /api/wx/along ONCE with the samples of the sections at her speed, and keeps the answer as the "
        + "module's rows with when it was asked, when it came, which section it starts at, how many sections it left out, "
        + "and whether the simulator's weather is off or set by hand",
        () => W8.fetches.length === 1 && W8.fetches[0] === "/api/wx/along?" + QUERY
              && a8.t0 === T0 && a8.at === T0 && a8.k0 === 0 && a8.more === 0 && a8.calm === false && JSON.stringify(a8.hand) === "[]"
              && a8.rows.length === 3 && a8.rows[1].wind.kn === 25 && a8.rows[1].sea.hs === 2.2 && a8.rows[2].sea.est === true
              && near(a8.rows[1].lee[1].e, -0.6, 1e-9)
              && W8.timers.length === 1 && W8.timers[0].ms === 40000 && W8.timers[0].on === false,     // (given 40 s, and its timer cleared)
        () => JSON.stringify({ url: W8.fetches, rows: a8.rows && a8.rows.map((r) => [r.sec, r.wind && r.wind.kn, r.sea && r.sea.hs]) }));
  const W8b = world({ calm: true, hand: ["wind_kn", 7, "hs_m"] });
  const a8b = await W8b.api.passageWxAsk(SECS, 1, 5000, 10);
  await check("8b. ... from a later section with what is left of it, and the console's word that its weather is off or set by "
        + "hand kept (a name in that list that is not one is dropped)",
        () => a8b.k0 === 1 && a8b.rows.length === 2 && a8b.rows[0].sec === 1 && a8b.calm === true && JSON.stringify(a8b.hand) === JSON.stringify(["wind_kn", "hs_m"])
              && asked(W8b.fetches[0]).pts[0].t === T0S + 486,
        () => JSON.stringify([a8b.k0, a8b.calm, a8b.hand, W8b.fetches]));
  {
    // fifty sections of a kilometer each: 48 are asked for, and the two left out are counted
    const fifty = Array.from({ length: 50 }, (_, i) => ({ from: north(A, 1000 * i), to: north(A, 1000 * (i + 1)), via: [], end: "hold", port: null, lengthM: 1000 }));
    const w = world();
    const a = await w.api.passageWxAsk(fifty, 0, null, 10);
    await check("8b2. ... and of a passage longer than one ask holds, the sections LEFT OUT are counted in what is kept: of fifty, "
          + "48 are asked for and 2 are to be read as she nears them",
          () => asked(w.fetches[0]).pts.length === 48 && a.rows.length === 48 && a.more === 2,
          () => JSON.stringify({ asked: asked(w.fetches[0]).pts.length, rows: a.rows && a.rows.length, more: a.more }));
  }
  const W8c = world({ fetch: async (url) => { W8c.fetches.push(url); return refused(400, { error: "1 to 48 points" }); } });
  const W8d = world({ fetch: async (url) => { W8d.fetches.push(url); return refused(502, undefined); } });
  const W8e = world({ fetch: async () => { throw new Error("Failed to fetch"); } });
  const W8f = world({ fetch: async (url) => { W8f.fetches.push(url); return ok({ rows: "none" }); } });
  const e8 = [await W8c.api.passageWxAsk(SECS, 0, null, 10), await W8d.api.passageWxAsk(SECS, 0, null, 10),
              await W8e.api.passageWxAsk(SECS, 0, null, 10), await W8f.api.passageWxAsk(SECS, 0, null, 10),
              await world().api.passageWxAsk(SECS, 3, null, 10)];
  SAID.askErrors = e8.map((x) => x.error);
  // (an answer that is not a 200 is a refusal whatever it holds: rows in it are not a forecast)
  const W8g = world({ fetch: async (url) => refused(503, Object.assign(W8g.answerFor(url), { error: "starting up" })) });
  const W8h = world({ fetch: async (url) => refused(500, W8h.answerFor(url)) });
  const e8g = [await W8g.api.passageWxAsk(SECS, 0, null, 10), await W8h.api.passageWxAsk(SECS, 0, null, 10)];
  await check("8c. A READ THAT FAILS IS AN ERROR IN WORDS, NEVER A THROW AND NEVER AN EMPTY FORECAST: the console's refusal in its "
        + "own words, an answer that is not JSON by its status, a request that could not be made, an answer with no rows - "
        + "each asked once; with no section left nothing is asked at all; and a refusal is one whatever it holds - rows in "
        + "an answer that is not a 200 are no forecast",
        () => e8.every((x) => typeof x.error === "string" && x.error && !x.rows) && W8c.fetches.length === 1 && W8d.fetches.length === 1
              && W8f.fetches.length === 1
              && e8g[0].error === "starting up" && !e8g[0].rows && e8g[1].error === "the console answered 500" && !e8g[1].rows,
        () => JSON.stringify([SAID.askErrors, e8g]));
  {
    const w = world();
    w.fetch = (url, opts) => { w.fetches.push(url); return new Promise((res, rej) => { opts.signal.addEventListener("abort", () => rej(new Error("aborted"))); }); };
    const p = w.api.passageWxAsk(SECS, 0, null, 10);
    await settle();
    const waiting = w.timers.filter((t) => t.on).map((t) => t.ms);
    w.fire(w.api.ASK);
    const got = await soon(p);                             // (never ended, it is STILL WAITING: said by name below)
    SAID.askTimeout = got.error;
    await check("8d. A CONSOLE THAT DOES NOT ANSWER IS GIVEN UP: the ask is ended at WX_ASK_MS (40 s) and the read is an error "
          + "that says so, its timer cleared",
          () => JSON.stringify(waiting) === "[40000]" && w.api.ASK === 40000 && /did not answer in 40 s/.test(got.error) && !w.timers.some((t) => t.on),
          () => JSON.stringify({ waiting, got }));
  }
  {
    // the console's first answer has not read the third section yet; asked again, it has
    const w = world();
    let n = 0;
    w.fetch = async (url) => { w.fetches.push(url); n++; w.clock += 20000;
      const a = w.answerFor(url); if (n === 1) a.rows[2] = { wind: null, sea: null, lee: null, why: "not read within 25 s: it is asked again", late: true };
      return ok(a); };
    const got = await w.api.passageWxAsk(SECS, 0, null, 10);
    const w2 = world();
    w2.fetch = async (url) => { w2.fetches.push(url); w2.clock += 25000; const a = w2.answerFor(url); a.rows[2].late = true; return ok(a); };
    const got2 = await w2.api.passageWxAsk(SECS, 0, null, 10);
    // ... and a first answer that took 41 s leaves no time for a second
    const w3 = world();
    w3.fetch = async (url) => { w3.fetches.push(url); w3.clock += 41000; const a = w3.answerFor(url); a.rows[2].late = true; return ok(a); };
    const got3 = await w3.api.passageWxAsk(SECS, 0, null, 10);
    await check("8e. SECTIONS THE CONSOLE HAD NOT READ ARE ASKED FOR ONCE MORE, with the same query - it keeps what it read, so the "
          + "second ask waits only for the rest, and is given what is left of the first's 40 s (20 s after an answer that took "
          + "20) - and never a third time, nor at all once WX_ASK_MS has gone: what is still late then is kept as late",
          () => w.fetches.length === 2 && w.fetches[0] === w.fetches[1] && got.rows.every((r) => !r.late) && got.rows[2].wind.kn === 18
                && got.t0 === T0 && got.at === T0 + 40000 && JSON.stringify(w.timers.map((t) => t.ms)) === "[40000,20000]"
                && w2.fetches.length === 2 && got2.rows[2].late === true
                && w3.fetches.length === 1 && got3.rows[2].late === true && got3.rows[0].wind.kn === 12,
          () => JSON.stringify({ n: w.fetches.length, late: got.rows.map((r) => r.late), n2: w2.fetches.length, n3: w3.fetches.length,
                                 timers: w.timers.map((t) => t.ms) }));
  }

  // ── 9. a plan's fuel with its forecast ───────────────────────────────────────────────────────────────────────
  const W9 = world(), p9 = plan();
  W9.api.passageJudge(p9, MODEL);
  const still9 = p9.fuel.map((x) => ({ ...x }));
  p9.wx = held(W9, SECS, 0, null);
  W9.api.passageJudge(p9, MODEL);
  const want9 = F.passageFuel(MODEL, p9.fuelLegs, 10, null, null,
    [P.wxLay(P.wxPieces(SECS, p9.wx.rows, 0, 1), 40000, "scale"), P.wxLay(P.wxPieces(SECS, p9.wx.rows, 2, 2), 30000, "scale")]);
  await check("9. A PLAN'S FUEL IS JUDGED WITH ITS FORECAST: each fuel leg is the sections up to the next port, and is charged the "
        + "leeway of its own sections - the first leg the 20 km of 0.6 m/s on her nose in section 2, the second the 30 km of "
        + "0.3 m/s in section 3; without a forecast it says nothing of a wind",
        () => !("wind" in still9[0]) && near(p9.fuel[0].wind, 20000 * SLOWER * RATE10, 1e-6)
              && near(p9.fuel[1].wind, 30000 * (1 / (MS10 - 0.3) - 1 / MS10) * RATE10, 1e-6)
              && JSON.stringify(p9.fuel) === JSON.stringify(want9) && p9.fuel[0].arrive < still9[0].arrive,
        () => JSON.stringify({ wind: p9.fuel.map((x) => x.wind), want: [20000 * SLOWER * RATE10, 30000 * (1 / (MS10 - 0.3) - 1 / MS10) * RATE10] }));
  const judge = (wx, o, mut) => { const w = world(o), p = plan(); if (mut) mut(p); p.wx = wx; w.api.passageJudge(p, MODEL); return p.fuel; };
  const stale = { ...p9.wx, at: T0 - P.WX.STALE_MS - 1 }, fresh = { ...p9.wx, at: T0 - P.WX.STALE_MS };
  await check("9b. WHICH FORECAST IS CHARGED: one read up to 90 minutes ago, and none read longer ago than that; none while the "
        + "simulator's weather is switched off; none where the plan's sections do not make its fuel legs; and none for a "
        + "fuel leg part of which could not be planned (not checked, as before)",
        () => judge(fresh)[0].wind > 0 && !("wind" in judge(stale)[0]) && !("wind" in judge({ ...p9.wx, calm: true })[0])
              && !("wind" in judge(p9.wx, null, (p) => { p.sections[1].end = "hold"; })[0])
              && !("wind" in judge(p9.wx, null, (p) => { p.sections = null; })[0])
              && judge(p9.wx, null, (p) => { p.fuelLegs[0].whole = false; })[0] === null);
  await check("9c. ... at a speed ordered over the ground the plan's charge is fuel and no time, and with a harbor speed set the "
        + "rings are charged at it - the page hands the fuel both",
        () => { const at7 = (p) => { p.twKn = 7; };
                const s = judge(p9.wx, { sog: true, kn: 7 }, at7), t = judge(p9.wx, { kn: 7 }, at7), h = judge(p9.wx, { harbor: HARBOR });
                return s[0].wind > 0 && s[0].windS === 0 && t[0].windS > 0 && s[0].hours < t[0].hours
                       && h[1].wind > p9.fuel[1].wind && h[1].windS > p9.fuel[1].windS; });
  // the first leg from a level that arrives with 2% of the leg's burn in hand: short once the forecast is charged
  const LEVEL40 = RESERVE_LEVEL + PER_M * 40000 * 1.02;
  const W9d = world(), p9d = plan({ level0: LEVEL40 });
  W9d.api.passageJudge(p9d, MODEL);
  const sum0 = W9d.api.passageSummary(p9d), ref0 = W9d.api.sailRefusal(p9d);
  p9d.wx = held(W9d, SECS, 0, null);
  W9d.api.passageJudge(p9d, MODEL);
  const sum1 = W9d.api.passageSummary(p9d), ref1 = W9d.api.sailRefusal(p9d);
  SAID.summaryLeg = sum1.slice(sum1.indexOf("Her position to P1:"), sum1.indexOf("P1 to P2:"));
  SAID.refusal = ref1;
  await check("9d. THE PLAN SAYS WHAT THE WEATHER COST: each leg's sentence names the fuel charged for the forecast, where any "
        + "was, and reads exactly as before where none was; a leg short BY THE WEATHER ALONE - it would arrive in still "
        + "water - is refused in those words, and may be sailed when it eases",
        () => ref0 === null && !/forecast/.test(sum0) && /after [\d.]+ L for the forecast's wind and sea/.test(sum1)
              && p9d.fuel[0].ok === false && /in the forecast's wind and sea, which cost her [\d.]+ L - make a point before it a fuel stop, or sail when it eases$/.test(ref1)
              && sum1.includes(p9d.fuel[0].wind.toFixed(1) + " L for the forecast's wind and sea"),
        () => JSON.stringify({ ref0, ref1, leg: SAID.summaryLeg }));
  {
    // a quiet forecast charges nothing, and the plan's sentence is still water's, word for word
    const w = world({ spec: QUIET }), p = plan({ level0: LEVEL40 });
    w.api.passageJudge(p, MODEL);
    const stillSum = w.api.passageSummary(p);
    p.wx = held(w, SECS, 0, null); w.api.passageJudge(p, MODEL);
    const quietSum = w.api.passageSummary(p);
    await check("9d2. ... AND A FORECAST THAT COSTS HER NOTHING IS NOT SAID TO HAVE COST ANYTHING: charged 0, each leg's sentence "
          + "reads as it does in still water",
          () => p.fuel[0].wind === 0 && p.fuel[1].wind === 0 && quietSum === stillSum && !/forecast/.test(quietSum),
          () => JSON.stringify({ wind: p.fuel.map((x) => x.wind), same: quietSum === stillSum }));
    // the Passage tab's own line for the plan, which stands when the banner has gone
    const stillLine = (() => { const q = plan({ level0: LEVEL40 }); w.api.passageJudge(q, MODEL); return w.api.passageLine(q); })();
    const quietLine = w.api.passageLine(p);
    const line1 = W9d.api.passageLine(p9d), cost = p9d.fuel[0].wind + p9d.fuel[1].wind;
    SAID.planLine = line1;
    await check("9d3. THE PLAN'S LINE ON THE PASSAGE TAB SAYS WHAT THE FORECAST COSTS HER, over every fuel leg together - the line "
          + "stands when the banner has gone; a forecast that costs nothing adds no word to it, and neither does none",
          () => p9d.fuel[0].wind > 0 && p9d.fuel[1].wind > 0 && line1.endsWith(" · " + cost.toFixed(1) + " L allowed for the forecast's wind and sea")
                && stillLine === "passage: 70.0 km · 2 fuel leg(s) · all arrive above 20%" && quietLine === stillLine,
          () => JSON.stringify({ line1, stillLine, quietLine, wind: p9d.fuel.map((x) => x.wind) }));
  }
  {
    // short in still water too: the weather is not what stops her, and the refusal is the one it always was
    const w = world(), p = plan({ level0: RESERVE_LEVEL + PER_M * 40000 * 0.9 });
    p.wx = held(w, SECS, 0, null); w.api.passageJudge(p, MODEL);
    const ref = w.api.sailRefusal(p);
    await check("9e. ... and a leg short in still water as well is refused as it always was: the forecast is not the reason",
          () => ref === "her position to P1 does not arrive with 20% of the tank - make a point before it a fuel stop",
          () => ref);
  }

  {
    const f41 = judge(p9.wx, null, (p) => { p.fuelLegs[0].lengthM = 41000; });
    await check("9f. A FUEL LEG THE PLANNER MEASURED A LITTLE LONGER THAN ITS SECTIONS has their weather shared out along all of "
          + "it: on a 41 km leg of 40 km of sections, the second section's 20 km of leeway is charged over 20.5 km",
          () => near(f41[0].wind, 20500 * SLOWER * RATE10, 1e-6) && near(f41[0].windM, 20500, 1e-6),
          () => JSON.stringify({ wind: f41[0].wind, want: 20500 * SLOWER * RATE10, windM: f41[0].windM }));
  }

  // ── 10. read once the plan is in ─────────────────────────────────────────────────────────────────────────────
  const planned = (o, po) => { const w = world(o), p = plan(po); w.api.passageJudge(p, MODEL); p.tail = " Both ends planned in detail.";
    p.said = w.api.passageSummary(p) + p.tail; w.api.set("passage", p); w.dom["#encbanner"] = w.el(); w.dom["#encbanner"].textContent = p.said;
    w.dom["#encbanner"].style.display = "block"; w.mission.wind_limit_kn = 20; w.mission.sea_limit_m = 1.5; return { w, p }; };
  {
    const { w, p } = planned();
    const got = await w.api.passageWxPlan(p, "first");
    const b = w.banners[w.banners.length - 1] || "", sum = w.api.passageSummary(p);
    SAID.planBanner = b.slice((sum + p.tail).length);
    const rec = w.logs.filter((l) => l[0] === "passage_wx").map((l) => l[1]);
    await check("10. THE FORECAST IS READ FOR THE PLAN DRAWN, for a start now, and the plan judged by it: kept with the plan, her "
          + "fuel charged, and SAID IN THE PLAN'S OWN BANNER while that still stands - the plan again, with its forecast and "
          + "what is above the limits after it",
          () => got === p.wx && p.wx.rows.length === 3 && p.fuel[0].wind > 0 && w.fetches.length === 1 && w.banners.length === 1
                && b.startsWith(sum + p.tail + " FORECAST along it, leaving now: ") && p.said === b && w.notes.length === 0
                && /ABOVE YOUR LIMITS/.test(b) && w.panels > 0 && w.renders > 0,
          () => SAID.planBanner);
    SAID.recKeys = Object.keys(rec[0] || {});
    SAID.recText = rec[0] && rec[0].text;
    await check("10b. ... and it is in the record: one client:passage_wx with how many sections were read, the strongest wind and "
          + "highest sea and where, the limits, what is above them, and what each leg was charged",
          () => rec.length === 1 && rec[0].when === "plan" && rec[0].ok === true && rec[0].sections === 3 && rec[0].read === 3 && rec[0].late === 0
                && rec[0].wind_kn === 25 && rec[0].wind_sec === 1 && rec[0].sea_m === 2.2 && rec[0].sea_sec === 1
                && rec[0].wind_limit_kn === 20 && rec[0].sea_limit_m === 1.5 && JSON.stringify(rec[0].over) === JSON.stringify(["1|wind", "1|sea"])
                && rec[0].fuel_wind.length === 2 && rec[0].fuel_wind[0] > 0 && JSON.stringify(rec[0].fuel_ok) === "[true,true]",
          () => JSON.stringify(rec[0]));
  }
  {
    const { w, p } = planned();
    w.dom["#encbanner"].textContent = "⚠ another banner, raised since";
    await w.api.passageWxPlan(p, "first");
    SAID.planNote = w.notes[w.notes.length - 1];
    const { w: w2, p: p2 } = planned();
    w2.dom["#encbanner"].style.display = "none";
    await w2.api.passageWxPlan(p2, "first");
    await check("10c. ... BUT NEVER OVER ANOTHER BANNER: with anything else standing, or the plan's own taken down, the forecast is "
          + "a note and the banner is left as it is",
          () => w.banners.length === 0 && w.notes.length === 1 && w.notes[0].startsWith("Passage planned. FORECAST along it, leaving now: ")
                && w.dom["#encbanner"].textContent === "⚠ another banner, raised since" && p.wx && p.fuel[0].wind > 0
                && w2.banners.length === 0 && w2.notes.length === 1,
          () => JSON.stringify({ banners: w.banners.length, note: (w.notes[0] || "").slice(0, 80) }));
  }
  {
    const { w, p } = planned();
    const a = w.api.passageWxPlan(p, "first"), b = w.api.passageWxPlan(p, "first");
    const running = w.api.st().passageWxRun;
    await a;
    await check("10d. ONE READ AT A TIME for a plan: asked twice, the console is asked once and both askers have the same answer; "
          + "and the read in flight is the one the tab shows as reading",
          () => a === b && w.fetches.length === 1 && running && running.of === p && w.api.st().passageWxRun === null && w.banners.length === 1);
  }
  {
    const { w, p } = planned({ fetch: async () => refused(503, { error: "the forecast service did not answer" }) });
    const got = await w.api.passageWxPlan(p, "first");
    SAID.planFailNote = w.notes[0];
    const tried = w.api.st().passageWxTried, rec = w.logs.filter((l) => l[0] === "passage_wx").map((l) => l[1]);
    // a forecast held from before: kept while it may still be charged, let go once it is too old
    const { w: wk, p: pk } = planned({ fetch: async () => refused(503, { error: "down" }) });
    pk.wx = held(wk, SECS, 0, null, { at: T0 - 60 * MIN }); wk.api.passageJudge(pk, MODEL);
    await wk.api.passageWxPlan(pk, "again");
    const kept = !!pk.wx && pk.fuel[0].wind > 0;
    pk.wx.at = T0 - 91 * MIN;
    await wk.api.passageWxPlan(pk, "again");
    await check("10e. A READ THAT FAILS BLOCKS NOTHING AND IS SAID: the plan stands, its fuel judged in still water, one note with "
          + "why and when it is asked again, and the failure recorded; a forecast read before is kept while it is under 90 "
          + "minutes old and LET GO once it is not - her fuel is still water's again",
          () => got === null && !p.wx && !("wind" in p.fuel[0]) && w.banners.length === 0 && w.notes.length === 1
                && tried.of === p && tried.at === T0 && tried.why === "the forecast service did not answer"
                && rec.length === 1 && rec[0].ok === false && rec[0].why === "the forecast service did not answer"
                && kept && pk.wx === null && !("wind" in pk.fuel[0]) && wk.notes.length === 0,
          () => JSON.stringify({ note: SAID.planFailNote, tried: { ...tried, of: !!tried.of }, kept, after: pk.wx }));
  }
  {
    const { w, p } = planned();
    const other = plan();
    w.fetch = async (url) => { w.fetches.push(url); w.api.set("passage", other); return ok(w.answerFor(url)); };
    const got = await w.api.passageWxPlan(p, "first");
    await check("10f. A PLAN REPLACED WHILE ITS FORECAST WAS READ is not written to and nothing is said of it: the forecast was "
          + "another plan's",
          () => got === null && !p.wx && !other.wx && w.banners.length === 0 && w.notes.length === 0 && w.logs.length === 0);
  }
  {
    // read again half an hour later: the same forecast says nothing; a section newly above a limit, or a leg newly short, does
    const { w, p } = planned();
    await w.api.passageWxPlan(p, "first");
    const b0 = w.banners.length, n0 = w.notes.length;
    w.clock += 31 * MIN;
    await w.api.passageWxPlan(p, "again");
    const same = w.banners.length === b0 && w.notes.length === n0;
    w.spec = [SPEC[0], SPEC[1], { wind: [30, 320, null], sea: [1.1, 5, 320], est: true, lee: head(0.3) }];
    w.clock += 31 * MIN;
    await w.api.passageWxPlan(p, "again");
    const newOver = w.banners.length + w.notes.length - b0 - n0;
    // ... and a leg newly short of the reserve, with nothing new above a limit
    const { w: ws, p: ps } = planned({ spec: QUIET }, { level0: LEVEL40 });
    await ws.api.passageWxPlan(ps, "first");
    const s0 = ws.banners.length + ws.notes.length;
    ws.spec = [QUIET[0], { ...QUIET[1], lee: head(0.6) }, QUIET[2]];
    ws.clock += 31 * MIN;
    await ws.api.passageWxPlan(ps, "again");
    SAID.planShort = (ws.banners[ws.banners.length - 1] || "").split(" FORECAST along it")[1] || "";
    await check("10g. READ AGAIN LATER, it is said only where something changed: the same forecast says nothing; a section newly "
          + "above a limit is said; and so is a leg that no longer arrives with the reserve - NOT SAILABLE in this forecast",
          () => same && newOver === 1 && w.fetches.length === 3
                && ps.fuel[0].ok === false && ws.banners.length + ws.notes.length === s0 + 1 && / ⚠ NOT SAILABLE in this forecast: /.test(SAID.planShort),
          () => JSON.stringify({ same, newOver, short: SAID.planShort }));
  }

  {
    const { w, p } = planned(null, { level0: RESERVE_LEVEL + PER_M * 40000 * 0.9 });       // short in still water already
    await w.api.passageWxPlan(p, "first");
    const b = w.banners[w.banners.length - 1] || "";
    await check("10h. ... and a leg that was short BEFORE the forecast is not said to be short by it: the plan's own sentence "
          + "says it is below the reserve, and the forecast's adds no NOT SAILABLE of its own",
          () => p.fuel[0].ok === false && /BELOW THE 20% RESERVE/.test(b) && / FORECAST along it, leaving now: /.test(b)
                && !/NOT SAILABLE in this forecast/.test(b),
          () => b.slice(-260));
  }

  // ── 11. Sail passage's look at the weather ───────────────────────────────────────────────────────────────────
  {
    const { w, p } = planned({ spec: QUIET });
    p.wx = held(w, SECS, 0, null); w.api.passageJudge(p, MODEL);
    w.clock += 4 * MIN;
    const yes = await w.api.sailWxCheck(p);
    w.clock += 2 * MIN;                                  // six minutes old now: read again
    const yes2 = await w.api.sailWxCheck(p);
    await check("11. A FORECAST READ WITHIN FIVE MINUTES IS NOT READ AGAIN at Sail passage, and one older is; within the limits "
          + "nothing is asked and the Sail goes on, and the button is written busy for as long as the look stands",
          () => yes === true && yes2 === true && w.fetches.length === 1 && w.asks.length === 0 && p.wx.at === T0 + 6 * MIN
                && JSON.stringify(w.sailBtn) === JSON.stringify([true, false, true, false]) && w.api.st().sailWxBusy === false
                && w.api.SAIL_FRESH === 5 * MIN && !w.timers.some((t) => t.on),                  // (and no wait left standing)
          () => JSON.stringify({ yes, yes2, fetches: w.fetches.length, btn: w.sailBtn }));
  }
  {
    const { w, p } = planned();
    w.answer = false;
    const no = await w.api.sailWxCheck(p);
    SAID.sailAsk = w.asks[0] && w.asks[0].msg; SAID.sailNoNote = w.notes[w.notes.length - 1];
    const recNo = w.logs.filter((l) => l[0] === "passage_wx" && l[1].when === "sail").map((l) => l[1]);
    w.answer = true;
    const yes = await w.api.sailWxCheck(p);
    const okd = w.api.st().passageWxOk;
    await check("11b. ABOVE A LIMIT THE OPERATOR IS ASKED, IN THE SIMULATOR TOO (the question is `always`), with what is above "
          + "them, and the forecast is said nowhere else: on No nothing goes on and a note says so; on Yes the Sail goes "
          + "on, and what he went ahead over is kept. Each answer is in the record",
          () => no === false && w.asks.length === 2 && w.asks[0].title === "Sail the passage" && w.asks[0].opts && w.asks[0].opts.always === true
                && /^The forecast along it is above your limits: .* Sail it anyway\?$/.test(SAID.sailAsk)
                && recNo.length === 1 && recNo[0].asked === true && recNo[0].sailed === false && w.banners.length === 0
                && yes === true && okd.plan === p && JSON.stringify(okd.keys) === JSON.stringify(["1|wind", "1|sea"])
                && w.logs.filter((l) => l[0] === "passage_wx" && l[1].when === "sail" && l[1].sailed === true).length === 1,
          () => JSON.stringify({ no, yes, ask: SAID.sailAsk, okd: okd && okd.keys }));
  }
  {
    const { w, p } = planned(null, { level0: LEVEL40 });
    const got = await w.api.sailWxCheck(p);
    SAID.sailRefused = w.banners[w.banners.length - 1];
    await check("11c. THE READ JUDGES HER FUEL AGAIN, AND A LEG NOW SHORT IS REFUSED before any question: the Sail ends there with "
          + "the refusal, in the weather's words",
          () => got === false && w.asks.length === 0 && p.fuel[0].ok === false
                && /^Passage NOT sailed: her position to P1 does not arrive with 20% of the tank in the forecast's wind and sea, which cost her /.test(SAID.sailRefused),
          () => SAID.sailRefused);
  }
  {
    const { w, p } = planned({ fetch: async () => refused(503, { error: "down" }) });
    const got = await w.api.sailWxCheck(p);
    SAID.sailUnreadNotes = w.notes.slice();
    await check("11d. A FORECAST THAT CANNOT BE READ STOPS NO SAIL: said in a note with why - her fuel is judged in still water and "
          + "no limit is checked - and the Sail goes on, asking nothing",
          () => got === true && w.asks.length === 0 && !p.wx && w.notes.length === 2 && /could not be read \(down\)/.test(w.notes[1])
                && JSON.stringify(w.api.st().passageWxOk.keys) === "[]",
          () => JSON.stringify(SAID.sailUnreadNotes));
  }
  {
    // a console that takes longer than the Sail will wait
    const { w, p } = planned();
    let answer = null;
    w.fetch = (url) => { w.fetches.push(url); return new Promise((res) => { answer = () => res(ok(w.answerFor(url))); }); };
    const run = w.api.sailWxCheck(p);
    await settle();
    const waiting = w.timers.filter((t) => t.on && t.ms === w.api.SAIL_WAIT).length;
    w.fire(w.api.SAIL_WAIT);
    const got = await soon(run);
    SAID.sailSlowNote = w.notes[w.notes.length - 1];
    answer(); await settle();
    await check("11e. THE SAIL WAITS 15 s FOR THE FORECAST AND NO LONGER: past that it goes on without one, said in a note - and "
          + "the answer, when it comes, is kept with the plan for the tab and the passage",
          () => waiting === 1 && w.api.SAIL_WAIT === 15000 && got === true && /could not be read in 15 s/.test(SAID.sailSlowNote) && w.asks.length === 0
                && !!p.wx && p.wx.rows.length === 3,
          () => JSON.stringify({ waiting, got, note: SAID.sailSlowNote, late: !!p.wx }));
  }
  {
    // ... and one read before, too old for Sail's five minutes but not for the fuel, is what it goes on with
    const { w, p } = planned();
    p.wx = held(w, SECS, 0, null, { at: T0 - 20 * MIN }); w.api.passageJudge(p, MODEL);
    w.fetch = () => new Promise(() => {});
    const run = w.api.sailWxCheck(p);
    await settle(); w.fire(w.api.SAIL_WAIT);
    const got = await soon(run);
    // ... and one over 90 minutes old is let go: still water, said
    const { w: wo, p: po } = planned();
    po.wx = held(wo, SECS, 0, null, { at: T0 - 91 * MIN }); wo.api.passageJudge(po, MODEL);
    wo.fetch = () => new Promise(() => {});
    const runO = wo.api.sailWxCheck(po);
    await settle(); wo.fire(wo.api.SAIL_WAIT);
    const gotO = await soon(runO);
    await check("11f. ... a forecast read 20 minutes ago is what the Sail goes by when the new read does not come - its question "
          + "asked from it - and one over 90 minutes old is let go: her fuel in still water, no limit checked, said",
          () => got === true && w.asks.length === 1 && p.wx.at === T0 - 20 * MIN && p.fuel[0].wind > 0
                && gotO === true && wo.asks.length === 0 && po.wx === null && !("wind" in po.fuel[0]) && /could not be read/.test(wo.notes[wo.notes.length - 1]),
          () => JSON.stringify({ got, asks: w.asks.length, gotO, old: po.wx }));
  }
  {
    const { w, p } = planned();
    w.fetch = async (url) => { w.fetches.push(url); w.api.stop("Stop"); return ok(w.answerFor(url)); };
    const got = await w.api.sailWxCheck(p);
    SAID.sailStopped = w.banners[w.banners.length - 1];
    const { w: w2, p: p2 } = planned();
    w2.fetch = async (url) => { w2.fetches.push(url); w2.api.set("passage", null); return ok(w2.answerFor(url)); };
    const got2 = await w2.api.sailWxCheck(p2);
    SAID.sailEdited = w2.banners[w2.banners.length - 1];
    await check("11g. A STOP PRESSED WHILE THE FORECAST IS READ ENDS THE SAIL, said and recorded as withdrawn; so does the plan "
          + "planned again or its line edited meanwhile - nothing is asked and nothing goes on",
          () => got === false && w.asks.length === 0 && /Stop was pressed while the forecast along it was read/.test(SAID.sailStopped)
                && w.logs.some((l) => l[0] === "plan_withdrawn" && l[1].what === "Sail passage" && l[1].by === "Stop")
                && got2 === false && w2.asks.length === 0 && /planned again, or its line edited, while the forecast along it was read/.test(SAID.sailEdited),
          () => JSON.stringify([SAID.sailStopped, SAID.sailEdited]));
  }
  {
    const { w, p } = planned();
    w.duringAsk = (ww, api) => { api.stop("E-STOP"); };
    const got = await w.api.sailWxCheck(p);
    SAID.sailStoppedAsk = w.banners[w.banners.length - 1];
    const { w: w2, p: p2 } = planned();
    w2.duringAsk = (ww) => { ww.canCommand = false; ww.S.armed = false; };
    const got2 = await w2.api.sailWxCheck(p2);
    SAID.sailDisarmed = w2.banners[w2.banners.length - 1];
    await check("11h. ... AND WHILE THE QUESTION STANDS: a stop pressed before Yes ends the Sail, and she is asked the plan's own "
          + "refusal again after it - disarmed meanwhile, she is not sailed",
          () => got === false && /E-STOP was pressed while the question stood/.test(SAID.sailStoppedAsk)
                && got2 === false && SAID.sailDisarmed === "Passage NOT sailed: arm her first.",
          () => JSON.stringify([SAID.sailStoppedAsk, SAID.sailDisarmed]));
  }
  {
    const { w, p } = planned();
    let answer = null;
    w.fetch = (url) => { w.fetches.push(url); return new Promise((res) => { answer = () => res(ok(w.answerFor(url))); }); };
    const first = w.api.sailWxCheck(p);
    await settle();
    const second = await soon(w.api.sailWxCheck(p));      // (a second look that waited is STILL WAITING: said by name)
    answer(); const got = await first;
    await check("11i. ONE LOOK AT A TIME: Sail passage pressed again while the first look stands answers no at once, asks the "
          + "console nothing more, and the first goes on to its question",
          () => second === false && w.fetches.length === 1 && got === true && w.asks.length === 1);
  }
  {
    // no limit set: above nothing, so nothing is asked whatever the forecast
    const { w, p } = planned();
    w.mission.wind_limit_kn = null; w.mission.sea_limit_m = null;
    const got = await w.api.sailWxCheck(p);
    const { w: w2, p: p2 } = planned();
    w2.mission.sea_limit_m = null; w2.mission.wind_limit_kn = 25;      // the wind AT the limit, the sea's off
    const got2 = await w2.api.sailWxCheck(p2);
    await check("11j. WITH NO LIMIT SET NOTHING IS ASKED, whatever the forecast - both are off until set - and a wind AT the limit "
          + "is not above it",
          () => got === true && w.asks.length === 0 && got2 === true && w2.asks.length === 0 && p.fuel[0].wind > 0);
  }

  // ── 12. Sail passage itself ──────────────────────────────────────────────────────────────────────────────────
  {
    const { w, p } = planned();
    w.answer = false;
    const no = await w.api.sailPassage();
    const sentNo = w.sent.length, stillPlan = w.api.st().passage === p && !w.api.st().mission.passage;
    w.answer = true;
    const yes = await w.api.sailPassage();
    const st = w.api.st();
    await check("12. NOTHING IS SENT BEFORE THE LOOK AT THE WEATHER: answered No, no section is sent, the plan stays the plan and "
          + "no passage is begun; answered Yes, section 1 is sent once the look is over, and the passage is under way",
          () => no === undefined && sentNo === 0 && stillPlan && yes === true
                && JSON.stringify(w.sent) === JSON.stringify([["section", 0, false]]) && st.mission.passage && st.mission.passage.state === "running"
                && st.passage === null,
          () => JSON.stringify({ no, sentNo, yes, sent: w.sent }));
    w.api.set("passageWxOk", { plan: plan(), keys: ["9|wind"] });      // (another plan's Sail went ahead over section 10's wind)
    w.api.sailWxCarry({ id: "Pdirect" }, p);
    const direct = w.api.st().passageWx;
    w.api.set("passageWx", null);
    w.api.sailWxCarry({ id: "Pnone" }, plan());                         // (a plan with no forecast carries none)
    await check("12b. THE PLAN'S FORECAST GOES WITH THE PASSAGE SAILED: held under the passage's id with the plan's rows, and what "
          + "the operator went ahead over marked as said, so it is not said again under way - what ANOTHER plan's Sail went "
          + "ahead over is not this passage's, and a plan with no forecast carries none",
          () => st.passageWx && st.passageWx.id === st.mission.passage.id && st.passageWx.rows === p.wx.rows && st.passageWx.at === p.wx.at
                && JSON.stringify(st.passageWx.said) === JSON.stringify(["1|wind", "1|sea"])
                && direct.id === "Pdirect" && direct.rows === p.wx.rows && JSON.stringify(direct.said) === "[]"
                && w.api.st().passageWx === null,
          () => JSON.stringify(st.passageWx && { id: st.passageWx.id, said: st.passageWx.said, direct: direct.said }));
  }
  {
    // the order of the two questions, on a real link (where the under-way question is asked too), and a refusal first
    const { w, p } = planned();
    w.S.mode = "real"; w.S.run = "running";
    await w.api.sailPassage();
    const { w: w2 } = planned();
    w2.refuse = "this hull runs on a battery";
    await w2.api.sailPassage();
    await check("12c. THE WEATHER IS ASKED AFTER THE PLAN'S OWN REFUSAL AND BEFORE ANYTHING ELSE: a plan that cannot be sailed is "
          + "refused with no forecast read and no question; and under way on another plan the forecast's question comes "
          + "first, then the one about replacing her plan",
          () => w.asks.length === 2 && /^The forecast along it is above your limits/.test(w.asks[0].msg) && /^She is under way on another plan/.test(w.asks[1].msg)
                && w2.fetches.length === 0 && w2.asks.length === 0 && w2.sent.length === 0 && /^Passage NOT sailed: this hull runs on a battery\.$/.test(w2.banners[0])
                && !!p.wx,
          () => JSON.stringify({ asks: w.asks.map((a) => a.msg.slice(0, 40)), b2: w2.banners }));
  }

  {
    // what she sailed on, in the record once her first section is sent
    const sailedRecs = (w) => w.logs.map((l, i) => ({ i, kind: l[0], d: l[1] })).filter((x) => x.kind === "passage_wx" && x.d.when === "sailed");
    const { w, p } = planned();
    w.answer = false; await w.api.sailPassage();                          // answered No: no Sail, and no record of one
    const onNo = sailedRecs(w).length;
    w.answer = true; await w.api.sailPassage();
    const P1 = w.api.st().mission.passage, r1 = sailedRecs(w);
    const { w: wq } = planned({ spec: QUIET });                           // within the limits: nothing was asked
    await wq.api.sailPassage();
    const rq = sailedRecs(wq);
    // no forecast could be read, while the page still holds another passage's
    const { w: wn } = planned({ fetch: async () => refused(503, { error: "down" }) });
    wn.api.set("passageWx", { id: "Pother", ...p.wx, said: ["0|wind"] });
    await wn.api.sailPassage();
    const rn = sailedRecs(wn), Pn = wn.api.st().mission.passage;
    // the Sail's wait ran out with the read still in hand, and the reason held is another plan's
    const { w: wt } = planned();
    wt.fetch = (url) => { wt.fetches.push(url); return new Promise(() => {}); };
    wt.api.set("passageWxTried", { of: plan(), at: T0, why: "another plan's reason" });
    const runT = wt.api.sailPassage();
    await settle(); wt.fire(wt.api.SAIL_WAIT);
    await soon(runT);
    const rt = sailedRecs(wt);
    const { w: wf } = planned();                                          // her first section could not be sent
    wf.sendAnswer = { error: "the console refused it" };
    await wf.api.sailPassage();
    SAID.sailedKeys = r1[0] && Object.keys(r1[0].d); SAID.sailedUnread = rt[0] && rt[0].d;
    await check("12d. WHAT SHE SAILED ON IS IN THE RECORD, AFTER THE COMMAND (the recorder keeps nothing the page says while a "
          + "simulator's boat lies idle at home): once her first section is sent, one client:passage_wx `sailed` under the "
          + "passage's id with the forecast's line, the limits, what is above them and that the operator was asked; a Sail "
          + "within the limits says nothing was asked; one with no forecast says so with why - the read's own reason, or "
          + "that the wait ran out - and never by another passage's forecast; a Sail answered No, or not sent, leaves none",
          () => onNo === 0 && r1.length === 1 && r1[0].i >= w.logsAtSend && r1[0].d.id === P1.id && r1[0].d.ok === true && r1[0].d.asked === true
                && JSON.stringify(r1[0].d.over) === JSON.stringify(["1|wind", "1|sea"]) && r1[0].d.wind_limit_kn === 20 && r1[0].d.sea_limit_m === 1.5
                && r1[0].d.sections === 3 && r1[0].d.read === 3 && / · ABOVE YOUR LIMITS in 1 of 3 sections$/.test(r1[0].d.text)
                && rq.length === 1 && rq[0].d.ok === true && rq[0].d.asked === false && rq[0].d.over.length === 0
                && rn.length === 1 && rn[0].i >= wn.logsAtSend && rn[0].d.ok === false && rn[0].d.why === "down" && rn[0].d.id === Pn.id
                && !("asked" in rn[0].d) && !("text" in rn[0].d)
                && rt.length === 1 && rt[0].d.ok === false && rt[0].d.why === "not read in 15 s"
                && sailedRecs(wf).length === 0 && wf.sent.length === 1,
          () => JSON.stringify({ onNo, r1: r1.map((x) => [x.i, w.logsAtSend, x.d]), rq: rq.map((x) => x.d.asked), rn: rn.map((x) => x.d),
                                 rt: rt.map((x) => x.d), wf: sailedRecs(wf).length }));
  }

  // ── 13. under way: where it starts, the fuel to the next port, Continue ──────────────────────────────────────
  {
    const w = world();
    const at = (Pp, asv) => { w.api.set("asv", asv); return w.api.sailWxFrom(Pp); };
    const run = at(sailed({ sec: 0 }), north(A, 5000));
    const port = at(sailed({ state: "at_port", sent: 1, sec: 1 }), { ...DP });
    const bo = at(sailed({ state: "stopped", sent: 1, sec: 1, breakoff: { sec: 1, at: east(B, 4000) } }), north(east(B, 4000), 1000));
    const done = at(sailed({ state: "holding", sent: 2, sec: 2 }), { ...E });
    const off = at(sailed({ state: "at_port", sent: 1, sec: 1 }), north(DP, 500));
    await check("13. WHERE A SAILED PASSAGE'S FORECAST STARTS: under way, the section she is in and what is left of it (15 km of "
          + "the first, 5 km along); waiting at a fuel stop, the next section and all of it, with her way to its start where "
          + "she lies off it (500 m); left part way along, that section with her way back to where she left it (1 km) and the "
          + "rest of it (16 km); none once nothing is left, or with no fix",
          () => run.k === 0 && near(run.m, 15000, 25) && port.k === 2 && near(port.m, 30000, 25) && off.k === 2 && near(off.m, 30500, 25)
                && bo.k === 1 && near(bo.m, 17000, 40) && done === null && at(sailed(), null) === null,
          () => JSON.stringify({ run, port, off, bo, done }));
  }
  // she waits at the fuel stop P1 with a level that reaches the arrival, 30 km on, with 2% of that burn in hand
  const LEVEL30 = RESERVE_LEVEL + PER_M * 30000 * 1.02;
  const atPort = (o) => { const w = world(Object.assign({ asv: { ...DP } }, o || {})); w.S.status.fuel_l = LEVEL30;
    const Pp = sailed({ state: "at_port", sent: 1, sec: 1 }); w.mission.passage = Pp; w.mission.wind_limit_kn = 20; w.mission.sea_limit_m = 1.5;
    return { w, Pp }; };
  {
    const { w, Pp } = atPort({ spec: [null, null, { wind: [18, 270, null], sea: [1.0, 6, 270], lee: head(0.6) }] });
    const none = w.api.sailFuelShort(Pp, 2, null);
    const wx = held(w, SECS, 2, 30000); wx.id = Pp.id; wx.said = [];
    w.api.set("passageWx", wx);
    const short = w.api.sailFuelShort(Pp, 2, null), fu = w.api.sailFuelAt(Pp, 30000, 2, 2, null);
    SAID.contShort = short;
    const windOf = (o) => { w.api.set("passageWx", { ...wx, ...o }); const f = w.api.sailFuelAt(Pp, 30000, 2, 2, null); w.api.set("passageWx", wx); return f.x[0].wind; };
    await check("13b. THE FUEL TO THE NEXT PORT IS CHARGED THE FORECAST HELD FOR THE PASSAGE: a level that reaches it with the "
          + "reserve in still water does not in 0.6 m/s on her nose, and Continue passage is refused with what the weather "
          + "costs; with no forecast held nothing changes",
          () => none === null && typeof short === "string" && /\([\d.]+ L of it for the forecast's wind and sea\) to arrive with 20% of the tank$/.test(short)
                && near(fu.x[0].wind, 30000 * SLOWER * RATE10, 1e-6) && fu.ok === false,
          () => JSON.stringify({ none, short }));
    await check("13c. ... which forecast: the one held for THIS passage, read within 90 minutes, with the simulator's weather on - "
          + "none for another passage's, a stale one, the weather off, or a way home sailed along a passage (never charged)",
          () => windOf({}) > 0 && windOf({ id: "Pother" }) === undefined && windOf({ at: T0 - P.WX.STALE_MS - 1 }) === undefined
                && windOf({ calm: true }) === undefined && windOf({ at: T0 - P.WX.STALE_MS }) > 0
                && (() => { const f = w.api.sailFuelAt({ ...Pp, kind: "rth" }, 30000, 2, 2, null); return !("wind" in f.x[0]); })()
                && !("wind" in w.api.sailFuelAt(Pp, 30000).x[0]));
    const P7 = { ...Pp, kn: 7 };
    w.sog = true;
    const f7 = w.api.sailFuelAt(P7, 30000, 2, 2, null).x[0];
    w.sog = false;
    const f7w = w.api.sailFuelAt(P7, 30000, 2, 2, null).x[0];
    await check("13c2. ... and at the passage's own speed, by how it is ordered: 7 kn over the ground is charged fuel and no time, "
          + "7 kn through the water both",
          () => f7.wind > 0 && f7.windS === 0 && f7w.wind > 0 && f7w.windS > 0 && near(f7w.windS, 30000 * (1 / (7 * KN - 0.6) - 1 / (7 * KN)), 1e-6),
          () => JSON.stringify({ sog: [f7.wind, f7.windS], water: [f7w.wind, f7w.windS] }));
  }
  {
    // short in still water, under a forecast that costs her nothing: the refusal names no forecast
    const { w, Pp } = atPort({ spec: QUIET });
    const wx = held(w, SECS, 2, 30000); wx.id = Pp.id; wx.said = [];
    w.api.set("passageWx", wx);
    w.S.status.fuel_l = RESERVE_LEVEL + PER_M * 30000 * 0.9;
    const short = w.api.sailFuelShort(Pp, 2, null), fu = w.api.sailFuelAt(Pp, 30000, 2, 2, null);
    await check("13c3. ... and a forecast that costs her nothing is not named in a refusal: short in still water under a quiet "
          + "forecast, Continue passage is refused as it always was",
          () => fu.x[0].wind === 0 && typeof short === "string" && !/forecast/.test(short) && / to arrive with 20% of the tank$/.test(short),
          () => JSON.stringify({ wind: fu.x[0].wind, short }));
  }
  {
    // under way 5 km into section 1, sections 1 and 2 aboard: 35 km to the fuel stop - 15 km of section 1 in 0.3 m/s on her
    // nose and all 20 km of section 2 in 0.6
    const w = world({ asv: north(A, 5000), leftM: 35000, spec: [{ wind: [15, 0, null], sea: [1, 6, 0], lee: head(0.3) }, SPEC[1], SPEC[2]] });
    const Pp = sailed({ sec: 0, sent: 1 });
    w.mission.passage = Pp; w.S.run = "running";
    const wx = held(w, SECS, 0, 15000); wx.id = Pp.id; wx.said = [];
    w.api.set("passageWx", wx);
    const rec = w.api.passageProgress(Pp, T0);
    const cost = 15000 * (1 / (MS10 - 0.3) - 1 / MS10) * RATE10 + 20000 * SLOWER * RATE10;
    w.api.set("passageWx", null); w.api.set("passageLogged", null);
    const none = w.api.passageProgress(Pp, T0);
    await check("13f. THE PASSAGE'S PROGRESS RECORD CARRIES WHAT THE FORECAST COSTS HER TO THE NEXT PORT, from the section she is "
          + "in: 15 km left of the first in 0.3 m/s on her nose and the 20 km of the second in 0.6 - `fuel_wind`, and what "
          + "she reaches the port with is less by it; with no forecast held it is null and the fuel is still water's",
          () => rec && rec.port_m === 35000 && near(rec.fuel_wind, cost, 0.06) && rec.fuel_wind > 0
                && near(rec.fuel_port, MODEL.full - PER_M * 35000 - cost, 0.06)
                && none && none.fuel_wind === null && near(none.fuel_port, MODEL.full - PER_M * 35000, 0.06),
          () => JSON.stringify({ wind: rec && rec.fuel_wind, want: cost, port: rec && rec.fuel_port, none: none && [none.fuel_wind, none.fuel_port] }));
  }
  {
    // left part way along section 2, 4 km east of its start, and now 1 km north of there: 1 km back, then 6 + 10 km
    const w = world({ asv: north(east(B, 4000), 1000), spec: [null, { wind: [18, 0, null], sea: [1, 6, 0], lee: head(0.6) }, null] });
    const Pp = sailed({ state: "stopped", sent: 1, sec: 1, breakoff: { sec: 1, at: east(B, 4000) } });
    const wx = held(w, SECS, 1, 17000); wx.id = Pp.id; wx.said = [];
    w.api.set("passageWx", wx);
    const rest = w.api.sailRestM(Pp.sections[1], Pp.breakoff.at);
    const pieces = w.api.sailWind(Pp, 1, 1, 1000 + rest, rest);
    await check("13d. HER WAY BACK TO WHERE SHE LEFT THE PASSAGE IS STILL WATER, and the rest of the section is charged: of 17 km "
          + "to the fuel stop the first kilometer carries no piece, and the pieces are the 6 km east and the 10 km north still "
          + "to sail",
          () => pieces.length === 2 && near(pieces[0].at, 1000, 30) && near(pieces[0].m, 6000, 30) && near(pieces[0].u.e, 1, 1e-6)
                && near(pieces[1].m, 10000, 30) && near(pieces[1].u.n, 1, 1e-6) && near(pieces[1].at + pieces[1].m, 1000 + rest, 1e-6),
          () => JSON.stringify(pieces.map((p) => [Math.round(p.at), Math.round(p.m)])));
    // Continue's fuel rule charges the same 16 km: the fuel for her way and 16.5 km of the leeway reaches the stop, and
    // for 15.5 km of it does not
    w.S.status.fuel_l = RESERVE_LEVEL + PER_M * (1000 + rest) + 16500 * SLOWER * RATE10;
    const fits = w.api.sailFuelShort(Pp, 1, Pp.breakoff);
    w.S.status.fuel_l = RESERVE_LEVEL + PER_M * (1000 + rest) + 15500 * SLOWER * RATE10;
    const lacks = w.api.sailFuelShort(Pp, 1, Pp.breakoff);
    await check("13d2. ... and Continue passage's fuel rule charges just that: what is left of the section, 16 km of it, and not "
          + "the kilometer back to it",
          () => fits === null && typeof lacks === "string" && /of it for the forecast's wind and sea\) to arrive with 20% of the tank$/.test(lacks),
          () => JSON.stringify({ fits, lacks }));
  }
  {
    const { w, Pp } = atPort({ spec: [null, null, { wind: [28, 270, 35], sea: [2.6, 8, 270] }] });
    await w.api.continuePassage();
    const plain = w.asks[0];
    const wx = held(w, SECS, 2, 30000); wx.id = Pp.id; wx.said = [];
    w.api.set("passageWx", wx);
    w.answer = false;
    await w.api.continuePassage();
    const sentNo = w.sent.length;
    SAID.contAsk = w.asks[1] && w.asks[1].msg;
    w.answer = true;
    await w.api.continuePassage();
    w.api.set("passageWx", { ...wx, at: T0 - P.WX.STALE_MS - 1 });
    await w.api.continuePassage();
    const sent4 = w.sent.length;
    w.api.set("passageWx", { ...wx, id: "Pother" });
    await w.api.continuePassage();
    const recs = w.logs.filter((l) => l[0] === "passage_wx" && l[1].when === "continue").map((l) => l[1].sailed);
    await check("13e. CONTINUE PASSAGE ASKS WHEN THE FORECAST AHEAD IS ABOVE A LIMIT, in the simulator too, with what is above it: "
          + "No sends nothing, Yes sends the section, each recorded; with none held, one over 90 minutes old, or one held for "
          + "another passage, the question is the one it always was",
          () => plain.msg === "Plan section 3 of 3 from where she is, and sail it?" && plain.opts === undefined
                && /^Plan section 3 of 3 from where she is, and sail it\? The forecast ahead is above your limits: .*\. Continue anyway\?$/.test(SAID.contAsk)
                && w.asks[1].opts.always === true && sentNo === 1 && sent4 === 3 && JSON.stringify(recs) === "[false,true]"
                && w.asks[3].msg === plain.msg && w.asks[3].opts === undefined && w.asks[4].msg === plain.msg && w.asks[4].opts === undefined,
          () => JSON.stringify({ plain: plain.msg, ask: SAID.contAsk, sent: w.sent.length, recs }));
  }

  // ── 14. under way: read again, said once ─────────────────────────────────────────────────────────────────────
  const under = (o) => { const w = world(Object.assign({ asv: north(A, 5000) }, o || {})); const Pp = sailed({ sec: 0 });
    w.mission.passage = Pp; w.mission.wind_limit_kn = 20; w.mission.sea_limit_m = 1.5; return { w, Pp }; };
  {
    const { w, Pp } = under();
    w.api.passageWxSail(Pp);
    w.api.passageWxSail(Pp);                               // in flight: nothing more is asked
    await settle();
    const st = w.api.st(), q = asked(w.fetches[0]);
    SAID.aheadBanner = w.banners[0];
    const rec = w.logs.filter((l) => l[0] === "passage_wx").map((l) => l[1]);
    await check("14. UNDER WAY THE FORECAST IS READ FROM WHERE SHE IS: the section she is in, timed for what is left of it, and "
          + "the sections after - kept for the passage, recorded, and what is above a limit ahead said in ONE banner that says "
          + "nothing is commanded",
          () => w.fetches.length === 1 && q.pts.length === 3 && near(q.pts[0].t, T0S + 15000 / MS10 / 2, 3)
                && st.passageWx.id === Pp.id && st.passageWx.k0 === 0 && st.passageWx.rows.length === 3 && st.passageWxRun === null
                && w.banners.length === 1 && /^PASSAGE: THE FORECAST AHEAD IS ABOVE YOUR LIMITS - .*Nothing is commanded/.test(SAID.aheadBanner)
                && JSON.stringify(st.passageWx.said) === JSON.stringify(["1|wind", "1|sea"])
                && rec.length === 2 && rec[0].when === "under way" && rec[0].id === Pp.id && rec[1].when === "ahead"
                && JSON.stringify(rec[1].fresh) === JSON.stringify(["1|wind", "1|sea"]) && w.sent.length === 0,
          () => JSON.stringify({ n: w.fetches.length, banners: w.banners, recs: rec.map((r) => r.when) }));
    // read again: not before half an hour; then the same forecast says nothing more, and a new section above a limit does
    w.clock += 29 * MIN; w.api.passageWxSail(Pp); await settle();
    const early = w.fetches.length;
    w.clock += 2 * MIN; w.api.passageWxSail(Pp); await settle();
    const again = w.fetches.length, quiet = w.banners.length;
    w.spec = [SPEC[0], SPEC[1], { wind: [26, 320, null], sea: [1.1, 5, 320], est: true }];
    w.clock += 31 * MIN; w.api.passageWxSail(Pp); await settle();
    const fresh = w.logs.filter((l) => l[0] === "passage_wx" && l[1].when === "ahead").map((l) => l[1].fresh);
    await check("14b. ... READ AGAIN EVERY HALF HOUR, not sooner; a forecast that is above the same limits in the same sections is "
          + "NOT said again, and a section newly above one is - that section alone named as new",
          () => early === 1 && again === 2 && quiet === 1 && w.fetches.length === 3 && w.banners.length === 2
                && JSON.stringify(fresh) === JSON.stringify([["1|wind", "1|sea"], ["2|wind"]]),
          () => JSON.stringify({ early, again, quiet, banners: w.banners.length, fresh }));
  }
  {
    // what Sail passage went ahead over is not said again at the first read under way
    const { w, Pp } = under();
    const wx = held(w, SECS, 0, null); wx.id = Pp.id; wx.said = ["1|wind", "1|sea"]; wx.at = T0 - 31 * MIN;
    w.api.set("passageWx", wx);
    w.api.passageWxSail(Pp); await settle();
    await check("14c. WHAT THE OPERATOR WENT AHEAD OVER AT SAIL PASSAGE IS NOT SAID AGAIN: the first read under way finds the same "
          + "sections above the same limits and raises no banner",
          () => w.fetches.length === 1 && w.banners.length === 0 && w.api.st().passageWx.at === T0);
  }
  {
    const { w, Pp } = under({ fetch: async () => refused(503, { error: "down" }) });
    w.api.passageWxSail(Pp); await settle();
    const tried = { ...w.api.st().passageWxTried };
    let n = 0; w.fetch = async (url) => { n++; return ok(w.answerFor(url)); };
    w.clock += 4 * MIN; w.api.passageWxSail(Pp); await settle();
    const early = n;
    w.clock += 2 * MIN; w.api.passageWxSail(Pp); await settle();
    await check("14d. A READ THAT FAILS UNDER WAY is recorded and tried again after five minutes, not before; nothing is said and "
          + "nothing held is lost",
          () => tried.of === Pp.id && tried.why === "down" && early === 0 && n === 1 && w.api.st().passageWx.id === Pp.id
                && w.logs.some((l) => l[0] === "passage_wx" && l[1].ok === false && l[1].when === "under way") && w.api.RETRY === 5 * MIN,
          () => JSON.stringify({ tried, early, n }));
  }
  {
    const { w, Pp } = under();
    w.fetch = async (url) => { const a = w.answerFor(url); a.rows[2] = { wind: null, sea: null, lee: null, why: "late", late: true }; w.fetches.push(url); return ok(a); };
    w.api.passageWxSail(Pp); await settle();
    const first = w.fetches.length;                        // (asked twice: the late section once more)
    w.clock += 4 * MIN; w.api.passageWxSail(Pp); await settle();
    const early = w.fetches.length;
    w.clock += 2 * MIN; w.api.passageWxSail(Pp); await settle();
    await check("14e. A FORECAST WITH SECTIONS STILL NOT READ is asked for again after five minutes, not thirty",
          () => first === 2 && early === 2 && w.fetches.length === 4);
  }
  {
    const { w, Pp } = under();
    w.fetch = async (url) => { w.fetches.push(url); w.mission.passage = null; return ok(w.answerFor(url)); };
    w.api.passageWxSail(Pp); await settle();
    await check("14f. A PASSAGE DROPPED WHILE ITS FORECAST WAS READ keeps none and says nothing",
          () => w.api.st().passageWx === null && w.banners.length === 0 && w.logs.length === 0);
  }
  {
    // a limit lowered under way: what the forecast held now puts above it is said at once
    const { w, Pp } = under({ spec: QUIET });
    w.api.passageWxSail(Pp); await settle();
    const before = w.banners.length;
    w.dom["#ps_wind_lim"] = w.el(); w.dom["#ps_sea_lim"] = w.el();
    w.dom["#ps_wind_lim"].value = "8"; w.dom["#ps_sea_lim"].value = "";
    w.api.setWxLimits();
    await check("14g. A LIMIT LOWERED WHILE SHE SAILS is judged at once against the forecast held: the sections now above it are "
          + "said in the banner, with no new read",
          () => before === 0 && w.banners.length === 1 && /wind 9 kn from 090° against your 8 kn in section 2/.test(w.banners[0]) && w.fetches.length === 1,
          () => JSON.stringify(w.banners));
  }

  {
    // the passage is timed at ITS speed: 7 kn where the transit speed is now 10, and the transit speed where it has none
    const { w, Pp } = under();
    Pp.kn = 7;
    w.api.passageWxSail(Pp); await settle();
    const { w: w0, Pp: P0 } = under();
    P0.kn = 0;
    w0.api.passageWxSail(P0); await settle();
    const q7 = asked(w.fetches[0]), q0 = asked(w0.fetches[0]);
    await check("14h. UNDER WAY THE FORECAST IS TIMED AT THE PASSAGE'S OWN SPEED, the one it was sailed at, whatever the Transit "
          + "speed is set to since: at 7 kn the 15 km left of her section take 4,165 s, and it is asked for the middle of "
          + "them; a passage that holds no speed is timed at the Transit speed",
          () => q7.kn === 7 && near(q7.pts[0].t, T0S + 15000 / (7 * KN) / 2, 3) && q0.kn === 10 && near(q0.pts[0].t, T0S + 15000 / MS10 / 2, 3),
          () => JSON.stringify({ kn7: q7.kn, t7: q7.pts[0].t - T0S, kn0: q0.kn, t0: q0.pts[0].t - T0S }));
  }
  {
    // a forecast held for ANOTHER passage, above the limits: nothing is said of it for this one, and it is left as it is
    const { w, Pp } = under();
    const wx = held(w, SECS, 0, null); wx.id = "Pother"; wx.said = [];
    w.api.set("passageWx", wx);
    w.api.passageWxSay(Pp);
    w.dom["#ps_wind_lim"] = w.el(); w.dom["#ps_sea_lim"] = w.el();
    w.dom["#ps_wind_lim"].value = "8"; w.dom["#ps_sea_lim"].value = "";
    w.api.setWxLimits();
    await check("14i. A FORECAST HELD FOR ANOTHER PASSAGE SAYS NOTHING OF THIS ONE: above the limits as it is, no banner is raised "
          + "for the passage sailed - at a read's end or at a change of the limits - and what it has said is left alone",
          () => w.banners.length === 0 && JSON.stringify(w.api.st().passageWx.said) === "[]"
                && !w.logs.some((l) => l[0] === "passage_wx"),
          () => JSON.stringify({ banners: w.banners, said: w.api.st().passageWx.said }));
  }

  // ── 15. every frame ──────────────────────────────────────────────────────────────────────────────────────────
  {
    const { w, p } = planned({ spec: QUIET });
    w.api.passageWxFrame(); w.api.passageWxFrame();
    await settle();
    const first = w.fetches.length;
    w.clock += 29 * MIN; w.api.passageWxFrame(); await settle();
    const early = w.fetches.length;
    w.clock += 2 * MIN; w.hidden = true; w.api.passageWxFrame(); await settle();
    const hidden = w.fetches.length;
    w.hidden = false; w.api.passageWxFrame(); await settle();
    await check("15. A PLAN DRAWN IS READ ONCE BY THE FRAMES - not once a frame - and again half an hour on, while the page is on "
          + "screen: not sooner, and not while it is hidden",
          () => first === 1 && !!p.wx && early === 1 && hidden === 1 && w.fetches.length === 2
                && w.banners.length === 1,                             // (said with the plan once; the same forecast read again says nothing)
          () => JSON.stringify({ first, early, hidden, n: w.fetches.length, banners: w.banners.length }));
  }
  {
    const busy = async (k) => { const { w } = planned({ spec: QUIET }); w.api.set(k, true); w.api.passageWxFrame(); await settle(); return w.fetches.length; };
    const none = world(); none.api.passageWxFrame(); await settle();
    await check("15b. ... NOT WHILE THE PASSAGE IS BEING PLANNED OR SAILED, nor while Sail passage looks at the weather itself; and "
          + "with no plan drawn nothing is asked",
          async () => (await busy("passageBusy")) === 0 && (await busy("sailBusy")) === 0 && (await busy("sailWxBusy")) === 0 && none.fetches.length === 0);
  }
  {
    const { w, p } = planned({ fetch: async () => refused(503, { error: "down" }) });
    let n = 0; const fail = w.fetch; w.fetch = async (u) => { n++; return fail(u); };
    w.api.passageWxFrame(); await settle();
    w.clock += 4 * MIN; w.api.passageWxFrame(); await settle();
    const early = n;
    w.clock += 2 * MIN; w.api.passageWxFrame(); await settle();
    await check("15c. A PLAN'S READ THAT FAILED is tried again after five minutes, not on the next frame",
          () => early === 1 && n === 2 && !p.wx);
  }
  {
    const frame = async (o, Pp) => { const w = world(Object.assign({ asv: north(A, 5000) }, o || {})); w.mission.passage = Pp; w.api.passageWxFrame(); await settle(); return w.fetches.length; };
    await check("15d. A PASSAGE BEING SAILED IS READ BY THE WINDOW IN CHARGE ALONE - under way, holding, at a fuel stop, stopped - "
          + "and a way home sailed along a passage, or one that has arrived, is not read",
          async () => (await frame(null, sailed())) === 1 && (await frame({ sup: false }, sailed())) === 0
                && (await frame(null, sailed({ state: "at_port", sent: 0, sec: 0 }))) === 1 && (await frame(null, sailed({ state: "holding", sent: 0 }))) === 1
                && (await frame(null, sailed({ kind: "rth" }))) === 0 && (await frame(null, sailed({ state: "done", sent: 2 }))) === 0);
  }
  {
    // the passage sailed comes before a plan drawn: with both, the frames read for the passage
    const { w } = planned({ spec: QUIET, asv: north(A, 5000) });
    w.mission.passage = sailed({ sec: 0 });
    w.api.passageWxFrame(); await settle();
    // ... and for nothing else: the same frames a minute on, with her forecast just read, ask nothing for the plan drawn;
    // nor does a window that is not in charge
    w.clock += MIN; w.api.passageWxFrame(); await settle();
    const after = w.fetches.length;
    const { w: wn, p: pn } = planned({ spec: QUIET, asv: north(A, 5000), sup: false });
    wn.mission.passage = sailed({ sec: 0 });
    wn.api.passageWxFrame(); await settle();
    await check("15e. WITH A PASSAGE SAILED AND ANOTHER PLAN DRAWN, the frames read for the passage she is sailing - and never "
          + "for the plan drawn beside it: not once her forecast is in hand, and not in a window that is not in charge",
          () => w.fetches.length === 1 && w.api.st().passageWx && w.api.st().passageWx.id === "Ptest" && near(asked(w.fetches[0]).pts[0].t, T0S + 15000 / MS10 / 2, 3)
                && after === 1 && !w.api.st().passage.wx && wn.fetches.length === 0 && !pn.wx,
          () => JSON.stringify({ n: w.fetches.length, after, other: wn.fetches.length }));
  }

  {
    const { w } = planned({ spec: QUIET });
    w.fetch = async (url) => { w.fetches.push(url); const a = w.answerFor(url); a.rows[2] = { wind: null, sea: null, lee: null, why: "late", late: true }; return ok(a); };
    w.api.passageWxFrame(); await settle();
    const first = w.fetches.length;                        // (asked twice: the late section once more)
    w.clock += 4 * MIN; w.api.passageWxFrame(); await settle();
    const early = w.fetches.length;
    w.clock += 2 * MIN; w.api.passageWxFrame(); await settle();
    await check("15f. A PLAN'S FORECAST WITH SECTIONS STILL NOT READ is asked for again after five minutes, not thirty",
          () => first === 2 && early === 2 && w.fetches.length === 4,
          () => JSON.stringify({ first, early, n: w.fetches.length }));
  }

  // ── 16. the tab, the chart, the fields ───────────────────────────────────────────────────────────────────────
  {
    const { w, p } = planned();
    const line = (w.dom["#ps_wx_st"] = w.el()), box = (w.dom["#ps_wx"] = w.el());
    w.api.renderPassageWx();
    const empty = [line.textContent, box.innerHTML, box.style.display];
    p.wx = held(w, SECS, 0, null);
    p.wx.rows[1].wind.by = 'a "quoted" <b>source</b> & more';
    w.api.renderPassageWx(); w.api.renderPassageWx();
    SAID.tabLine = line.textContent;
    const html = box.innerHTML, trs = html.split("<tr").slice(2);
    SAID.tabRows = trs.map((t) => t.slice(t.indexOf(">") + 1).replace(/<[^>]+>/g, "|").replace(/\|+/g, "|"));
    await check("16. THE PASSAGE TAB'S FORECAST: nothing with none held; then one line, and a row a section - its number, when "
          + "she is there, the wind, the sea - the section above a limit marked and the figures above it marked in it; a "
          + "word from the console is escaped, never markup; the line is in the warning color; and it is WRITTEN ONLY WHEN IT "
          + "CHANGES",
          () => JSON.stringify(empty) === JSON.stringify(["", "", "none"]) && box.style.display === "" && box.writes === 2 && trs.length === 3
                && /^ class="over"/.test(trs[1]) && !/class="over"/.test(trs[0]) && !/class="over"/.test(trs[2])
                && (trs[1].match(/class="hi"/g) || []).length === 2 && !/class="hi"/.test(trs[0] + trs[2])
                && html.includes("a &quot;quoted&quot; &lt;b&gt;source&lt;/b&gt; &amp; more") && !html.includes("<b>source")
                && line.cls.warn === true,
          () => JSON.stringify({ empty, writes: box.writes, line: SAID.tabLine, rows: SAID.tabRows }));
    w.mission.wind_limit_kn = 30; w.mission.sea_limit_m = 3;
    w.api.renderPassageWx();
    const within = [line.textContent, line.cls.warn, /class="over"/.test(box.innerHTML), box.writes];
    SAID.tabWithin = line.textContent;
    await check("16b. ... it follows the limits: raised above the forecast, no section is marked and the line says within your "
          + "limits, no longer in the warning color",
          () => /within your limits$/.test(within[0]) && within[1] === false && within[2] === false && within[3] === 3,
          () => JSON.stringify(within));
    // the figure marked is the one above its limit: the sea alone, then the wind alone
    const cells = () => box.innerHTML.split("<tr").slice(2)[1].split("<td").slice(1).map((c) => (/^ class="hi"/.test(c) ? "HI " : "") + c.replace(/^[^>]*>/, "").replace(/<.*$/, ""));
    w.mission.wind_limit_kn = 30; w.mission.sea_limit_m = 1.5;
    w.api.renderPassageWx();
    const seaOnly = cells();
    w.mission.wind_limit_kn = 20; w.mission.sea_limit_m = 3;
    w.api.renderPassageWx();
    const windOnly = cells();
    await check("16b2. ... and IN A SECTION ABOVE ONE LIMIT ONLY THAT FIGURE IS MARKED: the sea's where the sea alone is above "
          + "its limit, the wind's where the wind alone is",
          () => JSON.stringify(seaOnly) === JSON.stringify(["2", "@5832", "310° 25 kn g33", "HI 2.2 m 9 s"])
                && JSON.stringify(windOnly) === JSON.stringify(["2", "@5832", "HI 310° 25 kn g33", "2.2 m 9 s"]),
          () => JSON.stringify({ seaOnly, windOnly }));
  }
  {
    const { w, p } = planned();
    const line = (w.dom["#ps_wx_st"] = w.el()); w.dom["#ps_wx"] = w.el();
    let answer = null;
    w.fetch = (url) => new Promise((res) => { answer = () => res(refused(503, { error: "down" })); });
    const run = w.api.passageWxPlan(p, "first");
    const reading = line.textContent;
    answer(); await run;
    w.api.renderPassageWx();
    SAID.tabReading = reading; SAID.tabFailed = line.textContent;
    // the passage sailed shows its own, and a plan drawn beside it does not show through
    const { w: w2 } = under();
    const line2 = (w2.dom["#ps_wx_st"] = w2.el()); w2.dom["#ps_wx"] = w2.el();
    const other = plan(); other.wx = held(w2, SECS, 0, null); w2.api.set("passage", other);
    w2.api.renderPassageWx();
    const noneYet = line2.textContent;
    w2.api.passageWxSail(w2.mission.passage); await settle();
    w2.api.renderPassageWx();
    const own = line2.textContent;
    w2.api.set("passageWx", { ...w2.api.st().passageWx, id: "Pother" });
    w2.api.renderPassageWx();
    await check("16c. ... it says a read in flight (reading…) and one that failed (NOT read, and why); and while a passage is "
          + "sailed it shows THAT passage's forecast - nothing until it is read, never a plan drawn beside it, never one "
          + "held for another passage",
          () => reading === "forecast: reading…" && SAID.tabFailed === "forecast: NOT read - down" && noneYet === "" && /^forecast read @0: /.test(own)
                && line2.textContent === "",
          () => JSON.stringify([reading, SAID.tabFailed, noneYet, own, line2.textContent]));
    // ... a read in flight, or one that failed, for ANOTHER plan is not this one's: the plan drawn after it says nothing
    const next = plan();
    w.api.set("passage", next);
    w.api.renderPassageWx();
    const othersFailure = line.textContent;
    w.api.set("passageWxRun", { of: p, done: null });
    w.api.renderPassageWx();
    const othersRead = line.textContent;
    // ... and a plan's read still in flight when its passage is sailed is not the passage's
    const { w: w3 } = under();
    const line3 = (w3.dom["#ps_wx_st"] = w3.el()); w3.dom["#ps_wx"] = w3.el();
    w3.api.set("passageWxRun", { of: plan(), done: null });
    w3.api.renderPassageWx();
    await check("16c2. ... A READ IN FLIGHT, OR ONE THAT FAILED, IS SAID ONLY OF WHAT IT WAS FOR: a plan drawn after another's "
          + "failed read says nothing of it, nor of another's read in flight; and a passage sailed says nothing of a plan's "
          + "read still in flight",
          () => othersFailure === "" && othersRead === "" && line3.textContent === "",
          () => JSON.stringify([othersFailure, othersRead, line3.textContent]));
  }
  {
    const { w, p } = planned();
    const toScreen = (lat, lon) => ({ x: lon * 1000, y: -lat * 1000 });
    w.api.drawPassageWx(toScreen);
    const none = w.ops.length;
    p.wx = held(w, SECS, 0, null);
    w.api.drawPassageWx(toScreen);
    const texts = w.ops.filter((x) => x[0] === "text");
    w.ops.length = 0; w.mission.wind_limit_kn = 30;
    w.api.drawPassageWx(toScreen);
    const seaOnly = w.ops.filter((x) => x[0] === "text").map((x) => x[1]);
    w.ops.length = 0; w.mission.sea_limit_m = 3;
    w.api.drawPassageWx(toScreen);
    // ... every one of them: with the wind limit at 15 kn the third section's 18 kn is above it too
    w.ops.length = 0; w.mission.wind_limit_kn = 15; w.mission.sea_limit_m = 1.5;
    w.api.drawPassageWx(toScreen);
    const both = w.ops.filter((x) => x[0] === "text").map((x) => x[1]);
    w.ops.length = 0; w.mission.wind_limit_kn = 30; w.mission.sea_limit_m = 3;
    w.api.drawPassageWx(toScreen);
    await check("16d. ON THE CHART each section above a limit is marked at the place it was read for, with what is above it there "
          + "- the wind, the sea, or both - every such section, and nothing is drawn with no forecast or with none above a "
          + "limit",
          () => none === 0 && texts.length === 1 && texts[0][1] === "25 kn · 2.2 m" && texts[0][2] === Math.round(C.lon * 1000 + 10) && texts[0][3] === Math.round(-C.lat * 1000 + 4)
                && JSON.stringify(seaOnly) === JSON.stringify(["2.2 m"]) && JSON.stringify(both) === JSON.stringify(["25 kn · 2.2 m", "18 kn"])
                && w.ops.length === 0,
          () => JSON.stringify({ none, texts, seaOnly, both }));
    // ... and while a passage is sailed the marks are its forecast's, with no plan drawn at all
    const { w: ws, Pp } = under();
    const wxs = held(ws, SECS, 0, null); wxs.id = Pp.id; wxs.said = [];
    ws.api.set("passageWx", wxs);
    ws.api.drawPassageWx(toScreen);
    const sailedMarks = ws.ops.filter((x) => x[0] === "text").map((x) => x[1]);
    ws.ops.length = 0; ws.api.set("passageWx", { ...wxs, id: "Pother" });
    ws.api.drawPassageWx(toScreen);
    await check("16d2. ... WHILE A PASSAGE IS SAILED THE MARKS ARE ITS OWN FORECAST'S: drawn with no plan on the chart, and not "
          + "from a forecast held for another passage",
          () => JSON.stringify(sailedMarks) === JSON.stringify(["25 kn · 2.2 m"]) && ws.ops.length === 0,
          () => JSON.stringify({ sailedMarks, other: ws.ops.length }));
  }
  {
    const w = world();
    const wf = (w.dom["#ps_wind_lim"] = w.el()), sf = (w.dom["#ps_sea_lim"] = w.el());
    w.dom["#ps_wx_st"] = w.el(); w.dom["#ps_wx"] = w.el();
    wf.value = "20.5"; sf.value = "1.25";
    w.api.setWxLimits();
    const set = [w.mission.wind_limit_kn, w.mission.sea_limit_m, wf.value, sf.value, w.saves];
    wf.value = "0.5"; sf.value = "2";
    w.api.setWxLimits();
    const bad = [w.mission.wind_limit_kn, w.mission.sea_limit_m, wf.value, sf.value, w.saves];
    SAID.limitRefused = [w.notes[w.notes.length - 1]];
    wf.value = "25"; sf.value = "40";
    w.api.setWxLimits();
    const bad2 = [w.mission.wind_limit_kn, w.mission.sea_limit_m, wf.value, sf.value, w.saves];
    SAID.limitRefused.push(w.notes[w.notes.length - 1]);
    wf.value = ""; sf.value = " ";
    w.api.setWxLimits();
    const off = [w.mission.wind_limit_kn, w.mission.sea_limit_m, wf.value, sf.value, w.saves];
    await check("16e. THE TWO LIMIT FIELDS, one writer: a value is rounded as the plan holds it, shown so, and saved with the plan; "
          + "one the plan cannot hold is REFUSED - neither limit changes, both fields are put back, nothing is saved and a "
          + "note gives the range; a blank turns a limit off",
          () => JSON.stringify(set) === JSON.stringify([21, 1.3, 21, 1.3, 1]) && JSON.stringify(bad) === JSON.stringify([21, 1.3, 21, 1.3, 1])
                && JSON.stringify(bad2) === JSON.stringify([21, 1.3, 21, 1.3, 1]) && JSON.stringify(off) === JSON.stringify([null, null, "", "", 2]),
          () => JSON.stringify({ set, bad, bad2, off }));
  }

  // ── 17. the words ────────────────────────────────────────────────────────────────────────────────────────────
  {
    const wx = FC, quiet = held(world({ spec: QUIET }), SECS, 0, null), estOnly = { ...FC, rows: [FC.rows[2]] };
    const unread = { ...FC, rows: FC.rows.map((r) => ({ ...r, wind: null, sea: null, why: "no forecast covers this place" })) };
    const part = { ...FC, rows: [FC.rows[0], { ...FC.rows[1], wind: null, sea: null }, FC.rows[2]], more: 2, hand: ["wind_kn"], calm: true };
    const two = P.wxOver([row(3, 22, 1), row(4, 31, 2.6), row(5, 24, 1), row(8, 12, 1.9)], 20, 1.5);
    const said = {
      wind: [P.wxWindSay(null), P.wxWindSay({ kn: 17.6, from: 40, gustKn: 25 }), P.wxWindSay({ kn: 18, from: 359.6, gustKn: 18.4 }), P.wxWindSay({ kn: 9, from: 5, gustKn: null })],
      sea: [P.wxSeaSay(null), P.wxSeaSay({ hs: 1.24, tp: 6.4, tpEst: false }), P.wxSeaSay({ hs: 2, tp: 9, tpEst: true }), P.wxSeaSay({ hs: 0.72, tp: 4, est: true }), P.wxSeaSay({ hs: 1, tp: null })],
      sections: [P.wxSections([4, 5, 6, 9]), P.wxSections([2]), P.wxSections([7, 3, 3, 4]), P.wxSections([])],
      over: [P.wxOverSay(P.wxOver(wx.rows, 20, 1.5), 20, 1.5, when), P.wxOverSay(two, 20, 1.5, when), P.wxOverSay([], 20, 1.5, when)],
      line: [P.wxLine(wx, 20, 1.5, when), P.wxLine(quiet, 20, 1.5, when), P.wxLine(quiet, null, null, when), P.wxLine(quiet, null, null),
             P.wxLine(estOnly, 20, 1.5, when), P.wxLine(unread, 20, 1.5, when), P.wxLine(part, 20, 1.5, when)],
      banner: [P.wxBanner(wx, 20, 1.5, when, "leaving now"), P.wxBanner(quiet, 20, 1.5, when, "leaving now"), P.wxBanner(unread, 20, 1.5, when, "leaving now"),
               P.wxBanner(part, 20, 1.5, when, "leaving now"), P.wxBanner(null, 20, 1.5, when, "leaving now"), P.wxBanner({ rows: [] }, 20, 1.5, when, "x")],
      page: SAID,
    };
    const charged = (20000 * SLOWER * RATE10).toFixed(1), charged30 = (30000 * SLOWER * RATE10).toFixed(1);
    const need30 = (PER_M * 30000 + 30000 * SLOWER * RATE10 + RESERVE_LEVEL).toFixed(1);
    const OVER = "wind 25 kn from 310° against your 20 kn in section 2; sea 2.2 m against your 1.5 m in section 2, between @3888 and @7775";
    const FCAST = " FORECAST along it, leaving now: wind to 25 kn from 310° (section 2, @5832), sea to 2.2 m (section 2, @5832). ⚠ ABOVE YOUR LIMITS: " + OVER + ".";
    const WORDS = {
      wind: ["--", "040° 18 kn g25", "000° 18 kn", "005° 9 kn"],
      sea: ["--", "1.2 m 6 s", "2.0 m ~9 s", "0.7 m est.", "1.0 m"],
      sections: ["5-7, 10", "3", "4-5, 8", ""],
      over: [OVER,
             "wind 31 kn from 300° against your 20 kn in sections 4-6; sea 2.6 m against your 1.5 m in sections 5, 9, between @3000 and @9000", ""],
      line: ["forecast read @0: wind to 25 kn, sea to 2.2 m · ABOVE YOUR LIMITS in 1 of 3 sections",
             "forecast read @0: wind to 9 kn, sea to 0.5 m · within your limits",
             "forecast read @0: wind to 9 kn, sea to 0.5 m",
             "forecast: wind to 9 kn, sea to 0.5 m",
             "forecast read @0: wind to 18 kn, sea estimated from the wind · within your limits",
             "forecast read @0: NOT read for any section - no forecast covers this place",
             "forecast read @0: wind to 18 kn, sea to 0.8 m · within your limits · 1 not read · 2 further sections are read as she nears them"
               + " · the weather is set by hand · the simulator's weather is off: none of it is charged"],
      banner: [FCAST,
               " FORECAST along it, leaving now: wind to 9 kn from 090° (section 2, @5832), sea to 0.5 m (section 2, @5832).",
               " THE FORECAST along it could NOT be read (no forecast covers this place): her fuel is judged in still water.",
               " FORECAST along it, leaving now: wind to 18 kn from 320° (section 3, @10691), sea to 0.8 m (section 1, @1944)."
                 + " 1 of its 3 sections could not be read. Sections 4 on are read as she nears them."
                 + " The simulator's weather is set by hand, and this is what it is set to."
                 + " The simulator's weather is switched off, so none of this is charged to her fuel.",
               "", ""],
      page: {
        askErrors: ["1 to 48 points", "the console answered 502", "Failed to fetch", "the console answered 200", "there is no section to read it for"],
        askTimeout: "the console did not answer in 40 s",
        summaryLeg: "Her position to P1: 40.0 km, " + Math.round((40000 / MS10 + 20000 * SLOWER) / 60) + " min, from " + LEVEL40.toFixed(1)
          + " L aboard now, arrives with " + (LEVEL40 - PER_M * 40000 - 20000 * SLOWER * RATE10).toFixed(1) + " L ("
          + Math.round(100 * (LEVEL40 - PER_M * 40000 - 20000 * SLOWER * RATE10 - MODEL.floor) / (MODEL.full - MODEL.floor)) + "%) after " + charged
          + " L for the forecast's wind and sea - BELOW THE 20% RESERVE: she is down to it "
          + ((20000 + (LEVEL40 - RESERVE_LEVEL - PER_M * 20000) / (PER_M + SLOWER * RATE10)) / 1000).toFixed(1)
          + " km along (marked red); make a point before there a fuel stop. ",
        refusal: "her position to P1 does not arrive with 20% of the tank in the forecast's wind and sea, which cost her " + charged
          + " L - make a point before it a fuel stop, or sail when it eases",
        planLine: "passage: 70.0 km · 2 fuel leg(s) · 1 short of the 20% reserve · "
          + (20000 * SLOWER * RATE10 + 30000 * (1 / (MS10 - 0.3) - 1 / MS10) * RATE10).toFixed(1) + " L allowed for the forecast's wind and sea",
        planBanner: FCAST,
        recKeys: ["when", "id", "ok", "k0", "sections", "more", "read", "late", "wind_kn", "wind_sec", "sea_m", "sea_sec", "wind_limit_kn",
                  "sea_limit_m", "over", "calm", "hand", "ms", "fuel_wind", "fuel_ok", "text"],
        recText: "forecast read @0: wind to 25 kn, sea to 2.2 m · ABOVE YOUR LIMITS in 1 of 3 sections",
        planNote: "Passage planned." + FCAST,
        planFailNote: "Passage: the forecast along it could not be read (the forecast service did not answer) - her fuel is judged in still water."
          + " It is asked again in 5 min, and at Sail passage.",
        planShort: ", leaving now: wind to 9 kn from 090° (section 2, @" + (5832 + 31 * 60) + "), sea to 0.5 m (section 2, @" + (5832 + 31 * 60) + ")."
          + " ⚠ NOT SAILABLE in this forecast: a leg no longer arrives with the 20% reserve.",
        sailedKeys: ["when", "id", "ok", "k0", "sections", "more", "read", "late", "wind_kn", "wind_sec", "sea_m", "sea_sec", "wind_limit_kn",
                     "sea_limit_m", "over", "calm", "hand", "ms", "asked", "text"],
        sailedUnread: { when: "sailed", id: "P" + T0.toString(36), ok: false, why: "not read in 15 s" },
        sailAsk: "The forecast along it is above your limits: " + OVER + ". Sail it anyway?",
        sailNoNote: "Passage not sailed: the forecast along it is above your limits. Nothing was sent.",
        sailRefused: "Passage NOT sailed: her position to P1 does not arrive with 20% of the tank in the forecast's wind and sea, which cost her "
          + charged + " L - make a point before it a fuel stop, or sail when it eases.",
        sailUnreadNotes: ["Passage: reading the forecast along it for a start now…",
          "Passage: the forecast along it could not be read (down) - her fuel is judged in still water, and no limit is checked. It is read again as she sails."],
        sailSlowNote: "Passage: the forecast along it could not be read in 15 s - her fuel is judged in still water, and no limit is checked."
          + " It is read again as she sails.",
        sailStopped: "Passage NOT sailed: Stop was pressed while the forecast along it was read. Nothing was sent.",
        sailEdited: "Passage NOT sailed: it was planned again, or its line edited, while the forecast along it was read. Nothing was sent.",
        sailStoppedAsk: "Passage NOT sailed: E-STOP was pressed while the question stood. Nothing was sent.",
        sailDisarmed: "Passage NOT sailed: arm her first.",
        contShort: "refuel first: " + LEVEL30.toFixed(1) + " L aboard, and P2 is 30.0 km on - she needs " + need30 + " L (" + charged30
          + " L of it for the forecast's wind and sea) to arrive with 20% of the tank",
        contAsk: "Plan section 3 of 3 from where she is, and sail it? The forecast ahead is above your limits: wind 28 kn from 270° against your 20 kn"
          + " in section 3; sea 2.6 m against your 1.5 m in section 3, between @0 and @5832. Continue anyway?",
        aheadBanner: "PASSAGE: THE FORECAST AHEAD IS ABOVE YOUR LIMITS - wind 25 kn from 310° against your 20 kn in section 2; sea 2.2 m against your"
          + " 1.5 m in section 2, between @2916 and @6803. Nothing is commanded: she sails on unless you hold or divert her.",
        tabLine: "forecast read @0: wind to 25 kn, sea to 2.2 m · ABOVE YOUR LIMITS in 1 of 3 sections",
        tabRows: ["|1|@1944|200° 12 kn g15|0.8 m 6 s|", "|2|@5832|310° 25 kn g33|2.2 m 9 s|", "|3|@10691|320° 18 kn|1.1 m est.|"],
        tabWithin: "forecast read @0: wind to 25 kn, sea to 2.2 m · within your limits",
        tabReading: "forecast: reading…",
        tabFailed: "forecast: NOT read - down",
        limitRefused: ["Wind limit refused: it is knots from 1 to 100 (blank is off) - nothing was changed.",
                       "Sea limit refused: it is meters from 0.1 to 15 (blank is off) - nothing was changed."],
      },
    };
    const diff = [];
    const walk = (a, b, at) => {
      if (a && b && typeof a === "object" && typeof b === "object") {
        for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], at + "." + k);
      } else if (a !== b) diff.push(at + ": said " + JSON.stringify(a) + " want " + JSON.stringify(b));
    };
    walk(said, WORDS, "");
    await check("17. THE WORDS, EXACTLY, one fixed list: a wind and a sea in a row; section numbers; what is above the limits; the "
          + "tab's line and the plan's banner in each case; and every sentence the page says of the forecast - its notes, its "
          + "questions, its refusals, its banners, its record's keys and the tab's rows",
          () => diff.length === 0, () => diff.slice(0, 6).join("  ||  "));
  }

  // ── 18. the wiring ───────────────────────────────────────────────────────────────────────────────────────────
  {
    const names = Object.keys(P).filter((k) => k !== "default");
    const imp = /import \{([^}]*)\} from "\/static\/js\/passagewx\.js";/.exec(H);
    const imported = imp ? imp[1].split(",").map((x) => x.trim()).filter(Boolean) : [];
    const unused = names.filter((n) => !imported.includes(n)).sort();
    const tab = (/<div class="ppbody" id="passagePanel"[\s\S]*?\n    <\/div>\n/.exec(H) || [""])[0];
    const at = (t) => tab.indexOf(t);
    const frame = H.indexOf("try{ passageWxFrame(); }catch(e){ console.error(e); }"), tick = H.indexOf("try{ passageTick(s); }catch(e){ console.error(e); }");
    await check("18. THE WIRING: the page imports only names static/js/passagewx.js exports, and all of them but the six the module "
          + "uses itself; the tab holds the two limit fields before Plan passage and the forecast's line and rows after its "
          + "status line; the fields are bound to their one writer; the plan carries both limits in its two blank plans, its "
          + "loader and its field restore; the frames ask after the passage's own tick; the tab's writer writes the forecast "
          + "and the chart draws its marks after the passage's layers; Sail passage is held, and says Sailing, while its look at "
          + "the weather stands; and each class the tab writes has its style rule",
          () => imported.length > 0 && imported.every((n) => names.includes(n))
                && JSON.stringify(unused) === JSON.stringify(["courseStep", "leeFor", "sectionCourses", "sectionPoint", "sectionStretches", "wxSections"])
                && at('id="ps_wind_lim"') > 0 && at('id="ps_sea_lim"') > at('id="ps_wind_lim"') && at('id="tr_plan"') > at('id="ps_sea_lim"')
                && at('id="ps_wx_st"') > at('id="tr_plan_st"') && at('id="ps_wx"') > at('id="ps_wx_st"') && at('id="tr_sail"') > at('id="ps_wx"')
                && /\$\("#ps_wind_lim"\)\.onchange = setWxLimits;/.test(H) && /\$\("#ps_sea_lim"\)\.onchange = setWxLimits;/.test(H)
                && (H.match(/wind_limit_kn: null, sea_limit_m: null,/g) || []).length === 2
                && /wind_limit_kn:windLimitOf\(m\.wind_limit_kn\) \?\? null, sea_limit_m:seaLimitOf\(m\.sea_limit_m\) \?\? null,/.test(grab("loadMission"))
                && /\$\("#ps_wind_lim"\)\.value = mission\.wind_limit_kn \?\? "";/.test(grab("loadMission"))
                && /\$\("#ps_sea_lim"\)\.value = mission\.sea_limit_m \?\? "";/.test(grab("loadMission"))
                && frame > tick && tick > 0 && frame - tick < 200
                && /\n  renderPassageWx\(\);[^\n]*\n  pathReadings\(\);\n\}$/.test(grab("updateTransitPanel"))
                && /drawSail\(toScreen\);\s*\n\s*drawGotoTarget\(toScreen\);\s*\n\s*drawWaitPoint\(toScreen\);\s*\n\s*drawPassageWx\(toScreen\);/.test(H)
                && /sb\.disabled = !passage \|\| !!swhy \|\| sailBusy \|\| sailWxBusy \|\| passageBusy;/.test(grab("updateSailButton"))
                && /sb\.textContent = sailBusy \|\| sailWxBusy \? "Sailing…" : "Sail passage";/.test(grab("updateSailButton"))
                && ["#ps_wx_st.warn{color:var(--warn);}", ".wxrows td.hi{color:var(--warn);font-weight:700;}",
                    ".wxrows tr.over td:first-child{color:var(--warn);font-weight:700;}"].every((rule) => H.includes("\n  " + rule + "\n")),
          () => JSON.stringify({ imported: imported.length, unused, tab: tab.length }));
  }

  __finished = true;
  console.log("\n" + (fails ? fails + " CHECK(S) FAILED" : "all " + ran + " checks passed"));
  process.exit(fails ? 1 : 0);
})();
