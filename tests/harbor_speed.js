// tests/harbor_speed.js - the plan's harbor speed: a ring of Harbor m round each port of the passage she sails, held to Harbor kn.
//
// THE FAULT (the plan of 2026-12-12, from a review of that day's passage). Nothing but the law's zones could lower her speed:
// she left her port from rest at 6 kn in four seconds and held 7 kn down the river, and made the arrival harbor at 9.6-9.9 kn
// for its last 14 minutes, about 4 km, until about 120 m from her hold point. The operator had asked for this kind of control
// before ("Build a bounded area that overrides commanded speed", 2026-10-16).
//
// THE RULE (static/asv.html harborZonesNow, harborCenters, harborPlanned, zoneShown; static/js/speedzones.js harborRings,
// harborKnOf, harborMOf). Two plan settings under Route rules: Harbor kn (blank is OFF, and a plan saved before it reads as
// off) and Harbor m (blank is 1000). While a passage or its way home is being SAILED (running, holding, at a port), a ring of
// Harbor m round each of its ports - the departure (her position when it was planned), each fuel stop and the arrival; on a
// way home its fuel stops and home, never its start - is a speed zone like any other: a CEILING on what the job wants, led
// before, released once she is clear by her length. Its own memo, never in the chart's zonesList; each ring its own zone_id;
// HARBOR SPEED in every word and its own ink on the chart, never a law's SPEED ZONE; the Mission card's speed row agrees with
// a zone that holds her - a law's too - on a tab that supervises and on one that does not. The fuel of a passage charges a
// ringed stretch at the dearer of the two speeds, and the water a section is planned at counts the minutes in its rings.
//
// DRIVEN: the page's own speedGovernor, currentActivity, roleSpeed, the swing's tick, speedZonesNow, zoneCap, zoneTrack,
// zoneOnlyGovern, harborZonesNow, harborCenters, harborPlanned, zoneShown, leadShown, drawSpeedZones and sectionWater, lifted
// out of static/asv.html; the Mission card's speed row and the Intent card's speed rows lifted as the blocks they are;
// speedzones.js, fuel.js, chartlayers.js, guard.js, core_geodesy.js and the vessel files imported, never copied. A real
// asv_console.py is asked for the save's refusals.
//
//   node tests/harbor_speed.js      # exit 0 = pass, 1 = fail   (stdlib Node; spawns python for check 7b)
//   ASV_HTML=<copy> ASV_JS_DIR=<copy of static/js> ASV_CONSOLE=<copy of asv_console.py> ASV_PLAYBACK=<copy> node tests/harbor_speed.js
//
// PROVEN BY MUTATION: every check was run against a mutant of the code it guards, on a sidecar copy, never the files in place.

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
const cp = require("child_process");
const ROOT = path.join(__dirname, "..");
const JS = process.env.ASV_JS_DIR || path.join(ROOT, "static", "js");
const H = fs.readFileSync(process.env.ASV_HTML || path.join(ROOT, "static", "asv.html"), "utf8").split("\r\n").join("\n");
const PY_PATH = process.env.ASV_CONSOLE || path.join(process.env.ASV_APP || ROOT, "asv_console.py");
const PY = fs.readFileSync(PY_PATH, "utf8").split("\r\n").join("\n");
const PB = fs.readFileSync(process.env.ASV_PLAYBACK || path.join(ROOT, "static", "playback.html"), "utf8");
const { V } = require(path.join(JS, "state.js"));
const { distTo, llEN, toEN, fromEN } = require(path.join(JS, "geodesy.js"));
const { groundVel, followerAimDeg } = require(path.join(JS, "guard.js"));
const { angleDelta } = require(path.join(JS, "core_geodesy.js"));
const Z = require(path.join(JS, "speedzones.js"));
const { zoneDecision, zoneLeadM, zoneRuleTxt, zoneId, zoneApplies, noaaZones, lawZones, noWakeKnOf, harborKnOf, harborMOf,
        harborRings, HARBOR_M_DEFAULT, zoneKey } = Z;
const F = require(path.join(JS, "fuel.js"));
const CL = require(path.join(JS, "chartlayers.js"));
const { eachRing } = require(path.join(JS, "core_geometry.js"));

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok = false, note = "";
  try { ok = !!(typeof cond === "function" ? cond() : cond); note = typeof detail === "function" ? detail() : (detail || ""); }
  catch (e) { ok = false; note = "THREW " + (e && e.message ? e.message : e); }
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
function grabDecl(name) {
  for (const kw of ["const ", "let "]) {
    const i = H.indexOf(kw + name + " =");
    if (i >= 0) return H.slice(i, H.indexOf(";", i) + 1);
  }
  throw new Error("test setup: declaration " + name + " not found (renamed?)");
}
function between(a, b) {
  const i = H.indexOf(a), j = H.indexOf(b, i + a.length);
  if (i < 0 || j < 0) throw new Error("test setup: block " + JSON.stringify(a.slice(0, 40)) + " not found (moved?)");
  return H.slice(i, j);
}
function mspBlock() {
  const a = H.indexOf('const msp = $("#mi_speed");');
  if (a < 0) throw new Error("test setup: the Mission card's speed row not found (moved?)");
  let k = H.indexOf("if(msp){", a) + "if(msp)".length, depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(a, k + 1);
}

// ---- the page's world ----------------------------------------------------------------------------------------- //
var startSwing = null, swingPrev = null;
var mission, runLineIdx = -1, curTurn = -1, turnSeg = [], turnSlowAt = {}, lastRunLine = -1, lineSwing = -1;
var cornerSlow = new Set(), cornerSlowFor = -1, resumeSlow = false, escapeThrottle = false, guardEdgeAt = 0;
var S = {}, clearance = { slowed: false }, asv = null, grant = null, runRoute = null, sea = { enc: { features: [] } };
var routeCmdsInFlight = 0, legStart = null, lastWpIndex = null;
var sent = [], posts = [], notes = [], banners = [], logs = [], actions = [], SUP = true, NOW = 1e12, WATER_ASK = null;
let avoiding = null;
const EDGE_REASSESS_MS = 2000;
const supervising = () => SUP;
function cmd(p, body, iss) { sent.push({ path: p, body, iss }); return Promise.resolve({ ok: true, state: {} }); }
function showBanner(m) { banners.push(m); }
function showNote(m) { notes.push(m); }
function recordAction(kind, label) { actions.push({ kind, label }); }
function logClient(kind, data) { logs.push({ kind, data }); }
function fetch(p, opts) { posts.push({ path: p, body: JSON.parse(opts.body) }); return Promise.resolve({ ok: true }); }
function fmtDist(m) { return Math.round(m) + " m"; }
const slowLaw = () => null, slowLeadM = () => 0, speedStep = () => 0, leadWant = () => ({ j: -1 }), slowProfile = () => null;
const SPEED_RAMP_KN_S = 1.5, SPEED_CMD_LATENCY_S = 1;
const water = null, sailLeftM = () => 0, sectionLevel = (r) => r;
async function waterAlongRead(line, t0, t1) { WATER_ASK = { line, t0, t1 }; return { t0, t1 }; }
const realNow = Date.now; Date.now = () => NOW;

eval([
  grabDecl("SPEED_ROLES"), grabDecl("SWING_ALIGN_DEG"), grabDecl("SWING_STAND_KN"),
  grab("alongLineM"), grab("linePhase"), grab("lineSetKey"), grabDecl("LINE_PART_OFFSET_M"), grabDecl("_drawnLines"),
  grab("linePartContinues"), grab("drawnLines"), grab("lineNo"), grab("lineCount"), grab("linePartTxt"),
  grab("govHeldBy"), grab("govRaiseHeld"), grab("currentActivity"), grab("speedRole"), grab("roleSpeed"), grab("roleSpeedMS"),
  grab("isStepKey"), grab("spdTxt"), grabDecl("SPEED_RESEND_MS"), grabDecl("speedWant"),
  grab("slowestMakingWayKey"), grab("setMsNow"), grab("twNowMs"), grab("makesWayKey"), grab("sogHull"), grab("isSogKey"),
  grab("sogLimitsKn"), grab("keyTwKn"), grab("keyTwMaxKn"), grab("keyFaster"), grab("sendSpeed"), grab("commandSpeed"),
  grab("indexedRoute"), grabDecl("commandedSpeed"), grab("speedGovernor"),
  "let govLead = null, viewLead = null;", grab("leadSpeedKey"), grab("leadFor"), grab("leadShown"),
  "let zoneHeld = null, zoneRestore = null, zonesFor = null, zonesList = []; const zoneSaid = new Set();",
  grab("speedZonesNow"), grabDecl("HARBOR_STANDING"), "let harborFor = '', harborList = [];", grab("sailPortName"),
  grab("harborCenters"), grab("harborZonesNow"), grab("harborPlanned"),
  grab("zoneCap"), grab("zoneSpd"), grab("zoneName"), grab("zoneHead"), grab("zoneMark"), grab("zoneTrack"), grab("zoneOnlyGovern"),
  "let viewZone = null;", grab("zoneShown"),
  grab("legStartsHere"), grab("trackLegStart"),
  grab("swingBoundS"), grab("swingDetail"), grab("swingAimDeg"), grab("swingFromRest"), grab("startSwingTick"),
  grab("flashNote"), grab("logHeaders"), "let lastActivity = null;", grab("logActivityChange"),
  grabDecl("WATER_ETA_SLACK"), grabDecl("WATER_WINDOW_PAD_S"), "async " + grab("sectionWater"),
  "function __setCommanded(v){ commandedSpeed = v; }", "function __commanded(){ return commandedSpeed; }",
  "function __resetLog(){ lastActivity = null; }", "function __zoneHeld(){ return zoneHeld; }",
  "function __resetZones(){ zoneHeld = null; zoneRestore = null; zonesFor = null; zonesList = []; zoneSaid.clear(); viewZone = null; govLead = null; viewLead = null; }",
  "function __speedRow(st){ const el = {textContent: '', className: '', title: ''}; const $ = (id) => id === '#mi_speed' ? el : null;"
    + " const speedRowText = (st) => st.speed_key; " + mspBlock() + " return el; }",
  "function __intentRows(act, st){ let html = ''; const row = (k, v, c) => '[' + k + '] ' + v + '\\n';"
    + between("const spRole = act.role || speedRole(), lsh = leadShown(), zsh = zoneShown();", "// ---- WHY (captured with the plan) ----")
    + " return html; }",
].join("\n"));

// the chart's drawing, on a recording canvas, with this world's own zone lists
function drawn() {
  const rec = { strokes: [], fills: [], texts: [] };
  const ctx = { font: "", fillStyle: "", strokeStyle: "", lineWidth: 1, save() {}, restore() {}, beginPath() {}, moveTo() {},
    lineTo() {}, closePath() {}, setLineDash() {}, fill() { rec.fills.push(this.fillStyle); }, stroke() { rec.strokes.push(this.strokeStyle); },
    measureText: (t) => ({ width: t.length * 6 }) };
  const draw = new Function("ctx", "V", "speedZonesNow", "harborZonesNow", "zoneApplies", "zoneId", "zoneHeld", "eachRing", "INK",
    "HATCH", "hatch", "zoneRuleTxt", "fillHaloed", grab("drawSpeedZones") + "\nreturn drawSpeedZones;")(
    ctx, V, speedZonesNow, harborZonesNow, zoneApplies, zoneId, __zoneHeld(), eachRing, CL.INK, CL.HATCH, CL.hatch, zoneRuleTxt,
    (t) => rec.texts.push(t));
  draw((lat, lon) => ({ x: (lon + 70.5) * 20000, y: (43.6 - lat) * 20000 }));
  return rec;
}

// ---- the frames ------------------------------------------------------------------------------------------------ //
const HOME = { lat: 43.0, lon: -70.0 };
const P = (e, n) => fromEN(e, n, HOME);
const DRIX = { low: 4, survey: 7, high: 10, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9, "10": 10 };
function hull() {
  V.SPEED_KN = { ...DRIX }; V.SPEED_STEPS = [4, 5, 6, 7, 8, 9, 10];
  V.MAX_TURN_RATE_DEG_S = 20; V.STEERING_SETTLE_S = 4;
  V.VESSEL = { hull: { loa_m: 7.71 }, propulsion: { speeds_kn: { low: 4, survey: 7, high: 10 } },
               maneuvering: { lookahead_m: 20, max_turn_rate_deg_s: 20, steering_settle_s: 4 } };
}
// a passage being sailed: the departure at (0, 0), a fuel stop 20 km north, the arrival 40 km north
const DEP = P(0, 0), FUEL = P(0, 20000), ARR = P(0, 40000);
function passage(o) {
  return Object.assign({ id: "Ptest", t: 1, kn: 10, state: "running", sent: 0, sec: 0,
    points: [{ lat: DEP.lat, lon: DEP.lon, port: true, t: 0 }, { lat: P(0, 10000).lat, lon: P(0, 10000).lon, port: false, t: 1 },
             { lat: FUEL.lat, lon: FUEL.lon, port: true, t: 2 }, { lat: ARR.lat, lon: ARR.lon, port: true, t: 3 }],
    sections: [{ from: DEP, to: FUEL, via: [P(0, 10000)], end: "port", port: 2, lengthM: 20000 },
               { from: FUEL, to: ARR, via: [], end: "port", port: 3, lengthM: 20000 }] }, o || {});
}
// a way home along it, from 1 km short of the fuel stop going south: its fuel stop and home are ringed, its start is not
function wayHome() {
  const here = P(0, 19000);
  return { id: "Htest", t: 2, kind: "rth", kn: 10, state: "running", sent: 0, sec: 0, home: DEP,
    points: passage().points,
    sections: [{ from: here, to: P(0, 10000), via: [], end: "hold", port: null, lengthM: 9000 },
               { from: P(0, 10000), to: DEP, via: [], end: "home", port: null, lengthM: 10000 }] };
}
let runSeq = null;
function frame(f) {
  const at = f.at || [0, 0], pos = P(at[0], at[1]);
  const s = {
    run: f.run || "running", armed: f.armed !== false, estop: false, behavior: f.behavior || "transit",
    run_seq: f.seq, wp_index: f.wi || 0, wp_total: f.total,
    status: { lat_deg: pos.lat, lon_deg: pos.lon, heading_deg: f.hdg, cog_deg: f.cog === undefined ? f.hdg : f.cog,
              sog_kn: f.sog === undefined ? 0 : f.sog, holding: !!f.holding, env_set_deg: null, env_set_kn: 0,
              speed_key: f.key === undefined ? (__commanded() || "10") : f.key },
  };
  if (f.stw !== undefined) s.status.stw_kn = f.stw;
  s.status.speed_target_kn = V.SPEED_KN[s.status.speed_key];
  if (f.t != null) NOW = 1e12 + f.t * 1000;
  asv = { lat: pos.lat, lon: pos.lon };
  const seqMoved = s.run_seq != null && s.run_seq !== runSeq;
  runSeq = s.run_seq;
  S = s;
  trackLegStart(s, seqMoved);
  startSwingTick(s, seqMoved);
  speedGovernor();
  logActivityChange();
  return s;
}
function world(o) {
  o = o || {};
  hull();
  mission = { speed: "survey", speeds: { transit: o.transit || "10", turn: "4", survey: "7" }, lines: [], waypoints: [],
              approach_radius_m: 4, no_wake_kn: 5, harbor_kn: o.kn === undefined ? 5 : o.kn, harbor_m: o.m === undefined ? 1000 : o.m,
              passage: o.passage === undefined ? passage() : o.passage };
  sea = { enc: { features: o.features || [] } };
  startSwing = null; swingPrev = null; runSeq = null; legStart = null; lastWpIndex = null; routeCmdsInFlight = 0;
  runLineIdx = -1; curTurn = -1; turnSeg = []; lastRunLine = -1; lineSwing = -1; grant = null;
  resumeSlow = false; escapeThrottle = false; clearance = { slowed: false }; SUP = true;
  runRoute = o.route || [P(0, 1500), FUEL]; sent = []; posts = []; notes = []; banners = []; logs = []; actions = []; NOW = 1e12;
  // the governor has already commanded the job's speed before the frames of a check begin (a first frame sends nothing new)
  __setCommanded(o.cmd === undefined ? mission.speeds.transit : o.cmd); __resetLog(); __resetZones();
}
const speeds = () => sent.filter((c) => c.path === "/api/cmd/speed").map((c) => c.body.speed);
// under way north at 10 kn on the first section's leg, at `n` meters from the departure
const north = (n, t, o) => frame(Object.assign({ seq: 6, wi: 0, total: 2, hdg: 0, sog: 10, stw: 10, at: [0, n], t }, o || {}));
const zlogs = () => logs.filter((l) => l.kind === "speed_zone").map((l) => l.data);

console.log("The plan's harbor speed - a ring round each port of the passage she sails:");

// 1. 200 m FROM THE DEPARTURE PORT, under way on her first leg: the governor commands the harbor speed (today: the transit's)
{
  world();
  north(150, 0); north(200, 1);
  check("1. 200 m from the departure port on a passage's first leg, under way at 10 kn: the governor commands 5 kn, the plan's "
        + "harbor speed (before this change, 10 - the transit key - for there was no such zone)",
        () => speeds().join() === "5" && __zoneHeld() && __zoneHeld().capping,
        () => "sent " + JSON.stringify(speeds()));
  const b = banners.join(" | "), lg = zlogs()[0] || {}, intent = __intentRows(currentActivity(), S.status), ink = drawn();
  check("1b. ... and every surface says it is the PLAN's, never a law's: the banner HARBOR SPEED, the Intent row HARBOR SPEED, "
        + "the record marked harbor under the ring's own name, and the chart's ring in the harbor ink, an edge alone, labeled "
        + "'harbor 5 kn'",
        () => /^HARBOR SPEED - within 1000 m of the departure \(this plan's Harbor kn\): 5 kn\. Held at 5 kn/.test(banners[0] || "")
              && !/SPEED ZONE/.test(b) && /\[for\] HARBOR SPEED: within 1000 m of the departure/.test(intent)
              && lg.harbor === true && lg.zone === "within 1000 m of the departure (this plan's Harbor kn)"
              && ink.strokes.length === 3 && ink.strokes.every((s) => s === CL.INK.harborEdge) && ink.fills.length === 0
              && ink.texts.length === 3 && ink.texts.every((t) => t === "harbor 5 kn"),
        () => JSON.stringify({ banner: banners[0], intent: intent.split("\n").find((l) => /^\[for\]/.test(l)), lg, ink }));
}

// 2. OUT OF THE RING BY HER LENGTH: the transit speed back, said once, logged under the ring's own name
{
  world();
  north(150, 0); north(500, 1); north(1003, 2);
  const leaving = speeds().slice();
  north(1009, 3);
  const still = speeds().slice();
  north(1011, 4); north(1100, 5); north(1300, 6);
  const clear = zlogs().filter((d) => d.state === "clear");
  check("2. out of the ring, NOT yet clear by her length (7.7 m; the release is 10 m at least): still 5; 11 m out: 10 kn "
        + "comes back - said ONCE, 'CLEAR OF HARBOR SPEED', and logged clear, marked harbor, under the ring's name",
        () => leaving.join() === "5" && still.join() === "5" && speeds().join() === "5,10"
              && banners.filter((x) => /^CLEAR OF HARBOR SPEED within 1000 m of the departure/.test(x)).length === 1
              && clear.length === 1 && clear[0].harbor === true && /^within 1000 m of the departure/.test(clear[0].zone),
        () => JSON.stringify({ leaving, still, sent: speeds(), banners, clear }));
}

// 3. THE ARRIVAL: the harbor speed from the lead before the ring, then the hold speed - the slower each time; never a raise
{
  world({ route: [P(0, 39990), ARR], passage: passage({ sec: 1, sent: 1 }) });
  frame({ seq: 6, wi: 0, total: 2, hdg: 0, sog: 10, stw: 10, at: [0, 38900], t: 0 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 0, sog: 10, stw: 10, at: [0, 38950], t: 1 });
  const far = speeds().slice();
  frame({ seq: 6, wi: 0, total: 2, hdg: 0, sog: 10, stw: 10, at: [0, 38982], t: 2 });
  const ahead = { sent: speeds().slice(), where: (__zoneHeld() || {}).where };
  frame({ seq: 6, wi: 1, total: 2, hdg: 0, sog: 5, stw: 5, at: [0, 39900], key: "5", t: 3 });
  frame({ seq: 6, wi: 1, total: 2, hdg: 0, sog: 0.4, stw: 0.4, at: [0, 40000], key: "5", holding: true, t: 4 });
  check("3. making the arrival at 10 kn: nothing at 50 m short of the ring; 18 m short (inside the lead) 5 kn, the ring AHEAD; "
        + "and holding at the arrival, the hold's speed (low, 4 kn), slower than the ring's - the slower each time",
        () => far.length === 0 && ahead.sent.join() === "5" && ahead.where === "ahead" && speeds().join() === "5,low",
        () => JSON.stringify({ far, ahead, sent: speeds() }));
  world({ transit: "4" });
  north(150, 0, { sog: 4, stw: 4, key: "4" }); north(200, 1, { sog: 4, stw: 4, key: "4" });
  const four = speeds().slice();
  world({ kn: 3 });
  north(150, 0); north(200, 1);
  check("3b. a ring NEVER RAISES her: a job at 4 kn inside a 5 kn ring stays at 4 (nothing sent); and a Harbor kn under her "
        + "slowest (3) runs her slowest, 4 kn, and the banner says the Harbor kn is under it",
        () => four.length === 0 && speeds().join() === "4"
              && /the Harbor kn is under her slowest speed that steers, so she runs at 4 kn/.test(banners.join(" ")),
        () => JSON.stringify({ four, sent: speeds(), banners }));
}

// 4. HARBOR KN BLANK: no ring at all - today's commands, exactly
{
  const runs = {};
  for (const kn of [null, "", 0, "x"]) {
    world({ kn });
    north(150, 0); north(200, 1);
    runs[JSON.stringify(kn)] = { sent: speeds().slice(), rings: harborZonesNow().length };
  }
  check("4. Harbor kn blank (none, an empty field, 0, not a number): no ring - 200 m from the port she keeps 10 kn, nothing "
        + "sent, nothing drawn",
        () => Object.values(runs).every((r) => r.sent.length === 0 && r.rings === 0), () => JSON.stringify(runs));
}

// 5. WHICH PORTS: the fuel stop is ringed; a way home rings its fuel stops and home, never its start; no passage, no ring
{
  world({ route: [FUEL, ARR] });
  north(19700, 0); north(19800, 1);
  const fuel = speeds().slice();
  const centers = harborCenters(passage()).map((c) => c.where);
  world({ passage: wayHome(), route: [P(0, 10000), DEP] });
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 10, stw: 10, at: [0, 18950], t: 0 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 10, stw: 10, at: [0, 18900], t: 1 });
  const homeStart = speeds().slice();
  const homeCenters = harborCenters(wayHome()).map((c) => c.where);
  world({ passage: wayHome(), route: [P(0, 10000), DEP] });
  frame({ seq: 6, wi: 1, total: 2, hdg: 180, sog: 10, stw: 10, at: [0, 300], t: 0 });
  frame({ seq: 6, wi: 1, total: 2, hdg: 180, sog: 10, stw: 10, at: [0, 250], t: 1 });
  const nearHome = speeds().slice();
  const plain = {};
  for (const [name, p] of [["no passage", null], ["left for a Go-To", passage({ state: "stopped" })],
                           ["arrived", passage({ state: "done" })], ["diverting", passage({ state: "diverting" })]]) {
    world({ passage: p, route: [P(0, 1500), FUEL] });
    frame({ seq: 6, wi: 0, total: 2, behavior: "goto", hdg: 0, sog: 10, stw: 10, at: [0, 150], t: 0 });
    frame({ seq: 6, wi: 0, total: 2, behavior: "goto", hdg: 0, sog: 10, stw: 10, at: [0, 200], t: 1 });
    plain[name] = speeds().slice();
  }
  check("5. the ports: a passage rings its departure, its fuel stop and its arrival (200 m from the fuel stop: 5 kn); a way "
        + "home rings its fuel stops and home - 250 m from home 5 kn - and NOT where it started (1 km from the old fuel stop "
        + "she keeps 10); a Go-To with no passage sailed - none, one left for a Go-To, one arrived, one diverting - is never held",
        () => fuel.join() === "5" && centers.join() === "the departure,fuel stop P2,the arrival P3"
              && homeStart.length === 0 && homeCenters.join() === "home" && nearHome.join() === "5"
              && Object.values(plain).every((s) => s.length === 0),
        () => JSON.stringify({ fuel, centers, homeStart, homeCenters, nearHome, plain }));
}

// 6. THE RINGS FOLLOW THE PLAN on the next frame: the passage dropped, the speed changed, the radius changed
{
  world();
  north(150, 0); north(200, 1);
  mission.passage = null;
  north(210, 2);
  const dropped = speeds().slice();
  world();
  north(150, 0); north(200, 1);
  mission.harbor_kn = 6;
  north(210, 2);
  const six = speeds().slice();
  world();
  north(150, 0); north(200, 1);
  mission.harbor_m = 150;
  north(210, 2);
  const small = speeds().slice();
  world();
  north(150, 0); north(200, 1);
  // (as many sections as the first, so only its id tells the memo it is another plan)
  mission.passage = passage({ id: "Pother", sections: [{ from: P(0, 30000), to: P(0, 35000), via: [], end: "port", port: 2, lengthM: 5000 },
                                                       { from: P(0, 35000), to: P(0, 38000), via: [], end: "port", port: 3, lengthM: 3000 }] });
  north(210, 2);
  const other = speeds().slice();
  check("6. the rings follow the plan ON THE NEXT FRAME: the passage dropped - 10 kn back; Harbor kn 5 -> 6 - 6 kn; Harbor m "
        + "1000 -> 150 at 210 m out - 10 kn back; another passage whose ports are elsewhere - 10 kn back",
        () => dropped.join() === "5,10" && six.join() === "5,6" && small.join() === "5,10" && other.join() === "5,10",
        () => JSON.stringify({ dropped, six, small, other }));
  world();
  const a = harborZonesNow(), b = harborZonesNow();
  const ids = a.map(zoneId);
  check("6b. one memo, asked on every call and the same list while nothing changed; each ring its OWN zone_id; never in the "
        + "chart's zonesList (the law layer's cache key)",
        () => a === b && new Set(ids).size === 3 && ids.every((i) => /^harbor\|Ptest\|\d$/.test(i)) && speedZonesNow().length === 0
              && !/harbor/i.test(grab("speedZonesNow")),
        () => JSON.stringify(ids));
}

// 7. THE TWO SETTINGS GO THROUGH EVERY WHITELIST, page and server, and a bad one is refused by the save
{
  const load = grab("loadMission");
  const sites = {
    pageLoad: /harbor_kn:harborKnOf\(m\.harbor_kn\), harbor_m:harborMOf\(m\.harbor_m\),/.test(load),
    pageFill: /\$\("#sp_harbor_kn"\)\.value = harborKnOf\(mission\.harbor_kn\) \?\? "";/.test(H)
              && /\$\("#sp_harbor_m"\)\.value = harborMOf\(mission\.harbor_m\) \?\? "";/.test(H),
    pageWrite: /mission\.harbor_kn = harborKnOf\(\$\("#sp_harbor_kn"\)\.value\);\s*mission\.harbor_m = harborMOf\(\$\("#sp_harbor_m"\)\.value\);[\s\S]{0,160}saveMission\(\);/.test(grab("setHarbor"))
               && /\$\("#sp_harbor_kn"\)\.onchange = setHarbor;/.test(H) && /\$\("#sp_harbor_m"\)\.onchange = setHarbor;/.test(H),
    pageInit: (H.match(/no_wake_kn: NO_WAKE_DEFAULT_KN, harbor_kn: null, harbor_m: null,/g) || []).length === 2,
    gov: /const zs = \[\.\.\.speedZonesNow\(\), \.\.\.harborZonesNow\(\)\];/.test(grab("zoneCap")),
    pyRead: (PY.match(/"harbor_kn": _harbor_kn\(m\.get\("harbor_kn"\)\), "harbor_m": _harbor_m\(m\.get\("harbor_m"\)\),/g) || []).length === 2,
    pyEmpty: /"harbor_kn": None, "harbor_m": None,/.test(PY),
    pyBounds: /^HARBOR_KN_MAX = 30\.0$/m.test(PY) && /^HARBOR_M_MIN = 50$/m.test(PY) && /^HARBOR_M_MAX = 20000$/m.test(PY)
              && Z.HARBOR_KN_MAX === 30 && Z.HARBOR_M_MIN === 50 && Z.HARBOR_M_MAX === 20000 && HARBOR_M_DEFAULT === 1000,
  };
  check("7. THE PLAN CARRIES BOTH: the page's mission load, the card's fill, its one writer (saved, on both fields), both new-plan "
        + "defaults (off) and the governor's ask; the server's read and save whitelists and its new plan - and the server's "
        + "bounds are the page's",
        () => Object.values(sites).every(Boolean), () => JSON.stringify(sites));
  const code = [
    "import json, sys", "sys.path.insert(0, sys.argv[1])", "import asv_console as a", "out = {}",
    "for k, v in [('harbor_kn', 0), ('harbor_kn', 31), ('harbor_kn', '5'), ('harbor_kn', True), ('harbor_m', 49),",
    "             ('harbor_m', 20001), ('harbor_m', 'x'), ('harbor_kn', 5), ('harbor_kn', 30), ('harbor_m', 50), ('harbor_m', 20000),",
    "             ('harbor_kn', None), ('harbor_m', None)]:",
    "    try:", "        a.check_plan_body({'waypoints': [], k: v}); out['%s=%r' % (k, v)] = 'ok'",
    "    except a.PlanRefused:", "        out['%s=%r' % (k, v)] = 'refused'",
    "print(json.dumps({'body': out, 'kn': [a._harbor_kn(x) for x in (None, 5, 5.04, 0, 31, True, float('nan'))],",
    "                  'm': [a._harbor_m(x) for x in (None, 1000, 1000.4, 49, 20001, True)]}))",
  ].join("\n");
  const r = cp.spawnSync("python", ["-c", code, path.dirname(PY_PATH)], { encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf-8" } });
  let got = null;
  try { got = JSON.parse((r.stdout || "").trim().split("\n").pop()); } catch (e) { got = { error: (r.stderr || "").slice(-400) }; }
  const want = { "harbor_kn=0": "refused", "harbor_kn=31": "refused", "harbor_kn='5'": "refused", "harbor_kn=True": "refused",
                 "harbor_m=49": "refused", "harbor_m=20001": "refused", "harbor_m='x'": "refused", "harbor_kn=5": "ok",
                 "harbor_kn=30": "ok", "harbor_m=50": "ok", "harbor_m=20000": "ok", "harbor_kn=None": "ok", "harbor_m=None": "ok" };
  check("7b. the server's save REFUSES a bad Harbor kn or Harbor m (0, over 30, text, true; under 50 m, over 20 km) and takes a "
        + "good one or none; its readers make a bad one off (the speed) or the default (the radius), as the page's do",
        () => got && got.body && Object.keys(want).every((k) => got.body[k] === want[k])
              && JSON.stringify(got.kn) === JSON.stringify([null, 5, 5, null, null, null, null])
              && JSON.stringify(got.m) === JSON.stringify([null, 1000, 1000, null, null, null])
              && JSON.stringify([null, 5, 5, null, null, null, null].map((_, i) => harborKnOf([null, 5, 5.04, 0, 31, true, NaN][i])))
                 === JSON.stringify(got.kn)
              && JSON.stringify([null, 1000, 1000.4, 49, 20001, true].map(harborMOf)) === JSON.stringify(got.m),
        () => JSON.stringify(got));
}

// 8. WITH THE SWING (leaving rest, turn first): at its release inside a ring, ONE command - to the harbor speed
{
  world({ route: [P(0, 1500), FUEL] });
  for (let i = 0; i < 3; i++) frame({ seq: 5, wi: 1, total: 1, hdg: 180, sog: 0.3, stw: 0.3, holding: true, key: "low", t: i });
  sent = [];
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, stw: 0.3, key: "low", t: 4 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 90, sog: 1, stw: 1, key: "low", at: [0, 2], t: 6 });
  const swinging = { role: speedRole(), sent: speeds().slice() };
  frame({ seq: 6, wi: 0, total: 2, hdg: 10, sog: 2, stw: 2, key: "low", at: [0, 5], t: 8 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 2, sog: 4, stw: 4, key: "5", at: [0, 12], t: 9 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 0, sog: 5, stw: 5, key: "5", at: [0, 20], t: 10 });
  check("8. leaving a hold at the departure port, inside its ring: the swing holds her at low (nothing sent); at its release "
        + "ONE command, to 5 kn - the ring's, never the transit's 10 first",
        () => swinging.role === "swing" && swinging.sent.length === 0 && speeds().join() === "5",
        () => JSON.stringify({ swinging, sent: speeds() }));
}

// 9. THE FUEL: a ringed stretch at the dearer of the two burns - computed per diesel file
{
  const files = ["drix08_em712", "drix08", "ben_cworker4"];
  const per = {};
  for (const f of files) {
    const v = JSON.parse(fs.readFileSync(path.join(ROOT, "vessels", f + ".json"), "utf8"));
    const hi = v.propulsion.speeds_kn.high, m = F.energyModel(v, hi);
    const perNm = (kn) => F.legEnergy(m, 1852, kn, kn * 0.514444);
    const a = F.passageFuel(m, [{ lengthM: 20000 }], hi, null), b = F.passageFuel(m, [{ lengthM: 20000 }], hi, null, { kn: 5, m: 1000 });
    per[f] = { hi, at5: +perNm(5).toFixed(3), atHi: +perNm(hi).toFixed(3), same: Math.abs(a[0].used - b[0].used) < 1e-9,
               slower: b[0].hours > a[0].hours };
  }
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, "vessels", "drix08_em712.json"), "utf8")), m = F.energyModel(v, 10);
  const one = F.passageFuel(m, [{ lengthM: 20000 }], 5, null), dear = F.passageFuel(m, [{ lengthM: 20000 }], 5, null, { kn: 4, m: 1000 });
  const extra = 2000 * (F.legEnergy(m, 1, 4, 4 * 0.514444) - F.legEnergy(m, 1, 5, 5 * 0.514444));
  check("9. per vessel file, at its own passage speed: 5 kn burns LESS a mile (no ring costs more fuel, only time) - and where "
        + "the passage itself is flown at 5 kn with a harbor speed of 4, the two rings' 2 km are charged at 4 kn's dearer burn",
        () => files.every((f) => per[f].at5 < per[f].atHi && per[f].same && per[f].slower)
              && extra > 0 && Math.abs((dear[0].used - one[0].used) - extra) < 1e-9 && dear[0].reachM < one[0].reachM,
        () => JSON.stringify({ per, extra: +extra.toFixed(4), delta: +(dear[0].used - one[0].used).toFixed(4) }));
  world();
  const hp = harborPlanned();
  world({ kn: 3 });
  const below = harborPlanned();
  world({ kn: null });
  const off = harborPlanned();
  check("9b. the page hands passageFuel the knots she RUNS in a ring (her fastest at or under it, her slowest where it is under "
        + "that) and the radius - at the plan's fuel and at Continue's - and nothing when Harbor kn is off",
        () => hp && hp.kn === 5 && hp.m === 1000 && below && below.kn === 4 && off === null
              // (the weather's pieces and the order over the ground follow the harbor speed, since 2026-12-28: tests/passage_wx.js)
              && /passageFuel\(model, plan\.fuelLegs, plan\.twKn, plan\.level0, harborPlanned\(\), planWind\(plan\), passageSog\(\)\)/.test(H)
              && /passageFuel\(model, \[\{lengthM: L\}\], P\.kn \|\| V\.SPEED_KN\[roleSpeed\("transit"\)\], lv, harborPlanned\(\),\s+wind \? \[wind\] : null, passageSog\(\)\)/.test(grab("sailFuelAt"))
              && /sailFuelAt\(P, w\.L, k, w\.j, /.test(grab("sailFuelShort")),       // Continue's refusal and the progress record share it
        () => JSON.stringify({ hp, below, off }));
}

// 10. THE WATER A SECTION IS PLANNED AT counts the minutes in its rings
(async () => {
  world();
  const Pr = passage();
  await sectionWater(Pr, DEP, [P(0, 10000), FUEL], false);
  const withRings = WATER_ASK.t1 - WATER_ASK.t0;
  mission.harbor_kn = null;
  await sectionWater(Pr, DEP, [P(0, 10000), FUEL], false);
  const without = WATER_ASK.t1 - WATER_ASK.t0;
  const ms = 10 * 1852 / 3600, hms = 5 * 1852 / 3600, want = 2000 * (1 / hms - 1 / ms) * 1.5;
  check("10. the section's water window counts the minutes in its two rings: 1000 m at 5 kn in place of 10 at each end is "
        + (want / 1.5 / 60).toFixed(1) + " minutes more, stretched as the rest is",
        () => Math.abs((withRings - without) - want) < 0.01, () => JSON.stringify({ withRings, without, want }));

  // 11. THE MISSION CARD'S SPEED ROW agrees with a zone that holds her - the plan's ring and a law's - supervising or not
  const LAW = { role: "speed_zone", geometry: { type: "Polygon", coordinates: [[[P(-500, 4000).lon, P(-500, 4000).lat],
    [P(500, 4000).lon, P(500, 4000).lat], [P(500, 6000).lon, P(500, 6000).lat], [P(-500, 6000).lon, P(-500, 6000).lat],
    [P(-500, 4000).lon, P(-500, 4000).lat]]] }, props: { rule: "limit", limit_kn: 6, name: "a test zone", source: "a state", zone_id: "law1" } };
  const rows = {};
  for (const [name, sup, at, feats] of [["ring, supervising", true, 200, []], ["ring, view-only", false, 200, []],
                                        ["law, supervising", true, 5000, [LAW]], ["law, view-only", false, 5000, [LAW]]]) {
    world({ features: feats, route: [P(0, 1500), FUEL] });
    SUP = sup;
    const key = at === 200 ? "5" : "6";
    north(at - 50, 0, { key }); north(at, 1, { key });
    const r = __speedRow(S.status), it = __intentRows(currentActivity(), S.status);
    rows[name] = { warn: /warn/.test(r.className), title: r.title, intent: it.split("\n").find((l) => /^\[for\]/.test(l)) || "" };
  }
  check("11. the Mission card's speed row inside a zone that holds her reads NO DISAGREEMENT - inside the plan's ring and inside a "
        + "law's zone, on a tab that supervises and on one that does not (which governs nothing and works the answer out "
        + "read-only) - and the Intent row says which zone, on both",
        () => Object.values(rows).every((r) => !r.warn && !/DISAGREEMENT/.test(r.title))
              && /^\[for\] HARBOR SPEED: /.test(rows["ring, view-only"].intent) && /^\[for\] SPEED ZONE: a test zone/.test(rows["law, view-only"].intent),
        () => JSON.stringify(rows));

  // 12. EVERY WORD THE OPERATOR READS of the harbor speed, exactly
  world();
  north(150, 0, { key: "10" }); north(200, 1, { key: "5" });
  const entering = banners[0];
  const agree = __speedRow(S.status).title, dis = __speedRow(Object.assign({}, S.status, { speed_key: "10" })).title;
  const intentRow = __intentRows(currentActivity(), S.status).split("\n").find((l) => /^\[for\]/.test(l));
  north(1100, 2, { key: "5" });
  const clearB = banners[banners.length - 1];
  world({ route: [P(0, 39990), ARR], passage: passage({ sec: 1, sent: 1 }) });
  frame({ seq: 6, wi: 0, total: 2, hdg: 0, sog: 10, stw: 10, at: [0, 38900], t: 0 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 0, sog: 10, stw: 10, at: [0, 38982], t: 1 });
  const aheadB = banners[0];
  world({ transit: "4" });
  north(150, 0, { sog: 4, stw: 4, key: "4" }); north(200, 1, { sog: 4, stw: 4, key: "4" }); north(1100, 2, { sog: 4, stw: 4, key: "4" });
  const within = banners[0], clearNote = (actions.find((a) => /Clear of the harbor speed/.test(a.label)) || {}).label;
  world({ kn: 3 });
  north(150, 0); north(200, 1);
  const belowB = banners[0];
  const tipKn = (H.match(/id="sp_harbor_kn"[^>]*title="([^"]*)"/) || [])[1], tipM = (H.match(/id="sp_harbor_m"[^>]*title="([^"]*)"/) || [])[1];
  const keyRow = (CL.NOGO_KEY.find((k) => k.stroke === CL.INK.harborEdge) || {}).label;
  const WANT = {
    entering: "HARBOR SPEED - within 1000 m of the departure (this plan's Harbor kn): 5 kn. Held at 5 kn; 10 kn comes back when she is clear of it.",
    ahead: "HARBOR SPEED AHEAD - within 1000 m of the arrival P3 (this plan's Harbor kn): 5 kn. Slowing to 5 kn now, 20 m before it, so she is at it on its edge; 10 kn comes back when she is clear of it.",
    clear: "CLEAR OF HARBOR SPEED within 1000 m of the departure (this plan's Harbor kn): back to 10 kn, her commanded speed.",
    within: "HARBOR SPEED - within 1000 m of the departure (this plan's Harbor kn): 5 kn. Her 4 kn is within it.",
    clearNote: "Clear of the harbor speed within 1000 m of the departure (this plan's Harbor kn).",
    below: "HARBOR SPEED - within 1000 m of the departure (this plan's Harbor kn): 3 kn. Held at 4 kn - the Harbor kn is under her slowest speed that steers, so she runs at 4 kn; 10 kn comes back when she is clear of it.",
    agree: "The vessel is running to 5 (5.0 kn), which is this plan's harbor speed within 1000 m of the departure, held until she is clear of it; 10 kn comes back then.\nMore: Operations manual 6.2.2 Speed zones: where the law sets her speed",
    dis: "DISAGREEMENT: the vessel is running to 10 kn but this console commands 5 kn (this plan's harbor speed). The vessel's value is the one moving it.\nMore: Operations manual 11.1 Run parameters",
    intentRow: "[for] HARBOR SPEED: within 1000 m of the departure (this plan's Harbor kn): 5 kn · held at 5 kn until she is clear of it · then 10 kn",
    tipKn: "Speed she is held to near a port while she sails a passage or its way home - blank is off. A ceiling that never raises her; 5 kn is a fair start.&#10;More: Operations manual 6.2.2 Speed zones: where the law sets her speed",
    tipM: "How near a port Harbor kn holds her, in meters - blank is 1000. Each port of the passage gets its ring: departure, fuel stops, arrival; on a way home its fuel stops and home.&#10;More: Operations manual 6.2.2 Speed zones: where the law sets her speed",
    keyRow: "Harbor speed: this plan's own ring round a port of the passage she sails - she is held to its speed inside",
  };
  const GOT = { entering, ahead: aheadB, clear: clearB, within, clearNote, below: belowB, agree, dis, intentRow, tipKn, tipM, keyRow };
  const bad = Object.keys(WANT).filter((k) => GOT[k] !== WANT[k]);
  const pb = PB.includes('lab: ck === "speed_zone" && e.harbor === true ? "HARBOR SPEED" : ck.toUpperCase().replace(/_/g," ")');
  check("12. every word the operator reads of the harbor speed, EXACTLY: the banners (in it, ahead, clear, within, under her "
        + "slowest), the clear note, the Mission card's sentence and its DISAGREEMENT, the Intent row, both fields' tips, the "
        + "NOGO key's row - and playback's HARBOR SPEED label for a record marked harbor",
        () => bad.length === 0 && pb,
        () => (bad.length ? bad.map((k) => k + ": " + JSON.stringify(GOT[k])).join(" | ") : "all as listed") + "; playback " + pb);

  Date.now = realNow;
  console.log("\n" + (fails ? fails + " CHECK(S) FAILED (" + ran + " ran)" : "all checks passed (" + ran + ")"));
  process.exit(fails ? 1 : 0);
})();
