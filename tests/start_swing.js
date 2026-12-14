// tests/start_swing.js - leaving a hold, turn first: she stays at her slow speed until her bow is on her first leg.
//
// THE FAULT (the plan of 2026-12-12, from a review of that day's passage). Holding with her bow about 145 degrees off her
// first leg, the end-of-plan return home was posted, and 13 ms later the transit speed (10 kn): she swung about 145
// degrees in about 6.5 s while going from 0.2 to 9.8 kn, and ran about 8 m to starboard of the first leg's line at
// 8-10 kn before she settled. Outside survey lines nothing tied her speed to her heading at a start (the same fault was
// fixed for survey lines only - lineSwing, 2026-09-25).
//
// THE RULE (static/asv.html startSwingTick, currentActivity's role "swing", roleSpeed("swing")): a motion begun from rest
// is the SWING onto her first leg, flown at the hold's speed (the slowest that makes way against the set), until her bow
// is within 30 degrees of the bow she steers - her line-follower's look-ahead point, crabbed for the set at her speed of
// the moment (guard.js followerAimDeg), against her HEADING - then the run's own speed. Armed only on the index-0 record
// of a NEW motion, from rest, never at an amend; no aim and no release while the route in hand is not the plan aboard;
// released on the angle, a hold, a stop, a new motion (then judged for arming again, on one frame), or by a clock of
// 180 / her turn rate + her steering settle + 5 s, said once and logged. A tab that does not supervise drops its latch
// when the vessel reports a key faster than the slow key.
//
// DRIVEN: the page's own currentActivity, speedRole, roleSpeed, speedGovernor, commandSpeed, indexedRoute, trackLegStart,
// legStartsHere, startSwingTick and its helpers, flashNote and logActivityChange, lifted out of static/asv.html; the
// Mission card's speed row and the Intent card's speed rows lifted as the blocks they are; guard.js's followerAimDeg and
// groundVel, core_geodesy.js's angleDelta and geodesy.js imported, never copied. The frames are fed in onState's order
// (trackLegStart, startSwingTick, then the governor and the activity log), and check 10 holds that order in the page.
//
//   node tests/start_swing.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//   ASV_HTML=<a copy of the page> ASV_JS_DIR=<a copy of static/js> node tests/start_swing.js      # a mutation run
//
// PROVEN BY MUTATION: every check was run against a mutant of the code it guards, on a sidecar copy (ASV_HTML,
// ASV_JS_DIR), never the page in place. The list and the results are in the handoff entry of this change.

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
const JS = process.env.ASV_JS_DIR || path.join(__dirname, "..", "static", "js");
const H = fs.readFileSync(process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html"), "utf8")
  .split("\r\n").join("\n");
const { V } = require(path.join(JS, "state.js"));
const { distTo, llEN, toEN, fromEN } = require(path.join(JS, "geodesy.js"));
const { groundVel, followerAimDeg } = require(path.join(JS, "guard.js"));
const { angleDelta } = require(path.join(JS, "core_geodesy.js"));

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
// A block of the page between two markers of its own text (the start included, the end not).
function between(a, b) {
  const i = H.indexOf(a), j = H.indexOf(b, i + a.length);
  if (i < 0 || j < 0) throw new Error("test setup: block " + JSON.stringify(a.slice(0, 40)) + " not found (moved?)");
  return H.slice(i, j);
}
// The `if(msp){ ... }` block of the Mission card, brace-matched.
function mspBlock() {
  const a = H.indexOf('const msp = $("#mi_speed");');
  if (a < 0) throw new Error("test setup: the Mission card's speed row not found (moved?)");
  let k = H.indexOf("if(msp){", a) + "if(msp)".length, depth = 0;
  const b0 = k;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(a, k + 1);
}

// ---- the page's world ----------------------------------------------------------------------------------------- //
// the latch and the tick's memory (declared here, as every suite that lifts currentActivity must)
var startSwing = null, swingPrev = null;
var mission, runLineIdx = -1, curTurn = -1, turnSeg = [], turnSlowAt = {}, lastRunLine = -1, lineSwing = -1;
var cornerSlow = new Set(), cornerSlowFor = -1, resumeSlow = false, escapeThrottle = false, guardEdgeAt = 0;
var S = {}, clearance = { slowed: false }, asv = null, grant = null, runRoute = null;
var routeCmdsInFlight = 0, legStart = null, lastWpIndex = null;
var sent = [], posts = [], notes = [], actions = [], SUP = true, NOW = 1e12;
let avoiding = null;
const EDGE_REASSESS_MS = 2000;
const supervising = () => SUP;
function cmd(p, body, iss) { sent.push({ path: p, body, iss }); return Promise.resolve({ ok: true, state: {} }); }
function showBanner(m) { notes.push("BANNER " + m); }
function showNote(m) { notes.push(m); }
function recordAction(kind, label, answer) { actions.push({ kind, label, answer }); }
function fetch(p, opts) { posts.push({ path: p, body: JSON.parse(opts.body) }); return Promise.resolve({ ok: true }); }
function fmtDist(m) { return Math.round(m) + " m"; }
const slowLaw = () => null, speedStep = () => 0, leadWant = () => ({ j: -1 }), slowProfile = () => null;
const SPEED_RAMP_KN_S = 1.5, SPEED_CMD_LATENCY_S = 0;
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
  "let zoneHeld = null, zoneRestore = null; const zoneCap = () => null, zoneTrack = () => {}, zoneOnlyGovern = () => null;",
  "const zoneShown = () => null;   // (no zone in this world: tests/harbor_speed.js and tests/speed_zones.js drive them)",
  grab("legStartsHere"), grab("trackLegStart"),
  grab("swingBoundS"), grab("swingDetail"), grab("swingAimDeg"), grab("swingFromRest"), grab("startSwingTick"),
  grab("flashNote"), grab("logHeaders"), "let lastActivity = null;", grab("logActivityChange"),
  "function __setCommanded(v){ commandedSpeed = v; }",
  "function __commanded(){ return commandedSpeed; }",
  "function __want(){ return speedWant; }",
  "function __resetLog(){ lastActivity = null; }",
  // the Mission card's speed row, as the block it is (the card itself is too big to lift whole)
  "function __speedRow(st){ const el = {textContent: '', className: '', title: ''}; const $ = (id) => id === '#mi_speed' ? el : null;"
    + " const speedRowText = (st) => st.speed_key; " + mspBlock() + " return el; }",
  // the Intent card's speed rows, likewise
  "function __intentRows(act, st){ let html = ''; const row = (k, v, c) => '[' + k + '] ' + v + '\\n';"
    + between("const spRole = act.role || speedRole(), lsh = leadShown(), zsh = zoneShown();", "// ---- WHY (captured with the plan) ----")
    + " return html; }",
].join("\n"));

// ---- the frames ------------------------------------------------------------------------------------------------ //
const HOME = { lat: 43.0, lon: -70.0 };
const P = (e, n) => fromEN(e, n, HOME);
const DRIX = { low: 4, survey: 7, high: 10 };
function hull(o) {
  o = Object.assign({ kn: DRIX, rate: 20, settle: 4, look: 20 }, o || {});
  V.SPEED_KN = { ...o.kn }; V.SPEED_STEPS = [];
  V.MAX_TURN_RATE_DEG_S = o.rate; V.STEERING_SETTLE_S = o.settle;
  V.VESSEL = { propulsion: { speeds_kn: { ...o.kn } },
               maneuvering: { lookahead_m: o.look, max_turn_rate_deg_s: o.rate, steering_settle_s: o.settle } };
}
let runSeq = null;
// one state frame, fed as onState feeds it: trackLegStart, the swing's tick, then the governor and the activity log
function frame(f) {
  const at = f.at || [0, 0], pos = P(at[0], at[1]);
  const s = {
    run: f.run || "running", armed: f.armed !== false, estop: !!f.estop, behavior: f.behavior || "goto",
    run_seq: f.seq, wp_index: f.wi || 0, wp_total: f.total,
    status: { lat_deg: pos.lat, lon_deg: pos.lon, heading_deg: f.hdg, cog_deg: f.cog === undefined ? null : f.cog,
              sog_kn: f.sog === undefined ? 0 : f.sog, holding: !!f.holding,
              env_set_deg: f.set ? f.set[0] : null, env_set_kn: f.set ? f.set[1] : 0,
              speed_key: f.key === undefined ? (commandedOrNull() || "low") : f.key },
  };
  if (f.stw !== undefined) s.status.stw_kn = f.stw;
  s.status.speed_target_kn = V.SPEED_KN[s.status.speed_key];
  if (f.t != null) NOW = 1e12 + f.t * 1000;
  const seqMoved = s.run_seq != null && s.run_seq !== runSeq;
  runSeq = s.run_seq;
  S = s;
  trackLegStart(s, seqMoved);
  startSwingTick(s, seqMoved);
  if (!f.noGov) speedGovernor();
  if (!f.noLog) logActivityChange();
  return s;
}
function commandedOrNull() { return __commanded(); }
function world(o) {
  o = o || {};
  hull(o.hull);
  mission = { speed: "survey", speeds: { transit: "high", turn: "low", survey: "survey" }, lines: [], waypoints: [],
              approach_radius_m: 4, ...(o.mission || {}) };
  startSwing = null; swingPrev = null; runSeq = null; legStart = null; lastWpIndex = null; routeCmdsInFlight = 0;
  runLineIdx = -1; curTurn = -1; turnSeg = []; lastRunLine = -1; lineSwing = -1; grant = null;
  resumeSlow = false; escapeThrottle = false; clearance = { slowed: false }; SUP = true;
  runRoute = o.route || null; sent = []; posts = []; notes = []; actions = []; NOW = 1e12;
  __setCommanded(null); __resetLog();
}
const speeds = () => sent.filter((c) => c.path === "/api/cmd/speed").map((c) => c.body.speed);
const acts = () => posts.filter((p) => p.body.kind === "activity").map((p) => p.body.data.activity + ": " + p.body.data.detail);
// a Go-To route: 1 km north, then on north - from her position at the hold point (0, 0)
const NORTH = [P(0, 1000), P(0, 2000)];
// the hold she leaves: a few frames station-keeping at the end of the last motion (run 5), the governor at the hold's speed
function holdThen(o) {
  o = o || {};
  for (let i = 0; i < 3; i++)
    frame({ seq: 5, wi: 1, total: 1, hdg: o.hdg != null ? o.hdg : 180, sog: 0.3, cog: o.cog, set: o.set, holding: true, t: i });
  sent = []; posts = []; notes = []; actions = [];
}

console.log("Leaving a hold, turn first - the swing onto her first leg from rest:");

// 1. THE FIRST GOVERNED FRAME of a Go-To begun from a hold, bow 180 off: nothing above the slow key, the role the swing's
{
  world({ route: NORTH });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, cog: 200, t: 4 });
  const sp = speeds();
  check("1. a Go-To begun from a hold with her bow 180 off its leg: on the first governed frame NO speed above the slow key "
        + "is sent and the role is the swing's (before this change that frame sent the transit key, 10 kn, at once)",
        () => speedRole() === "swing" && !sp.some((k) => keyFaster(k, "low")) && !!startSwing,
        () => "role " + speedRole() + ", sent " + JSON.stringify(sp) + ", latch " + JSON.stringify(startSwing && startSwing.key));
  check("1b. the swing is flown at the hold's speed - the slowest that makes way (low in calm water, the survey key in a set "
        + "low cannot stem: printed as the key, never the word low alone)",
        () => {
          const calm = roleSpeed("swing");
          S.status.env_set_deg = 0; S.status.env_set_kn = 3.8;      // low 4 kn cannot make 0.5 kn over a 3.8 kn set
          const strong = roleSpeed("swing");
          S.status.env_set_kn = 0;
          return calm === "low" && strong === "survey" && roleSpeed("hold") === calm;
        }, () => "calm " + roleSpeed("swing"));
}

// 2. THE ANGLE: 150, 90, 45, 31 still slow; 29: one command, the transit key
{
  world({ route: NORTH });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 4 });
  const roles = [];
  for (const [h, t] of [[150, 5], [90, 6], [45, 7], [31, 8]]) { frame({ seq: 6, wi: 0, total: 2, hdg: h, sog: 1.5, cog: h, t }); roles.push(speedRole()); }
  const before = speeds().slice();
  frame({ seq: 6, wi: 0, total: 2, hdg: 29, sog: 2.5, cog: 29, t: 9 });
  const after = speeds();
  check("2. her bow at 150, 90, 45 and 31 degrees off the bow she steers: still the swing, nothing sent; at 29: released, "
        + "and ONE command - the transit key",
        () => roles.every((r) => r === "swing") && before.length === 0
              && after.length === 1 && after[0] === "high" && speedRole() === "transit" && startSwing === null,
        () => "roles " + roles.join(",") + "; sent before " + JSON.stringify(before) + ", after " + JSON.stringify(after));
  frame({ seq: 6, wi: 0, total: 2, hdg: 10, sog: 4, cog: 10, t: 10 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 5, sog: 6, cog: 5, t: 11 });
  check("2b. ... and once released it is not armed again on that motion: one command in all",
        () => speeds().length === 1 && startSwing === null, () => JSON.stringify(speeds()));
}

// 3. THE AIM IS WHAT THE VESSEL STEERS: crabbed for a 2 kn cross set at her speed of the moment; the look-ahead point
{
  world({ route: NORTH });
  holdThen({ set: [90, 2] });
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, cog: 90, set: [90, 2], t: 4 });
  // at 3 kn the crab into a 2 kn set from the west... (set toward 090): asin(1.029 / 1.543) = 41.8 deg - the bow at 318
  frame({ seq: 6, wi: 0, total: 2, hdg: 350, sog: 3, cog: 20, set: [90, 2], t: 5 });
  const at350 = speedRole();
  frame({ seq: 6, wi: 0, total: 2, hdg: 300, sog: 3, cog: 20, set: [90, 2], t: 6 });
  const at300 = speedRole();
  check("3. a 2 kn set across her leg: the bow she steers is crabbed into it (at 3 kn, 318 degrees for a leg running 000) - "
        + "350 is NOT released though it lies 10 degrees off the bare leg, 300 IS though it lies 60 off it",
        () => at350 === "swing" && at300 === "transit",
        () => "at 350: " + at350 + ", at 300: " + at300);
  // the small-class boat's 3 m look-ahead, 4 m off her leg: the point she steers for lies 53 deg off the bare leg
  world({ route: NORTH, hull: { kn: { low: 1.5, survey: 3, high: 6 }, rate: 60, settle: 1.5, look: 3 } });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.2, t: 4 });          // the leg starts here: (0, 0)
  frame({ seq: 6, wi: 0, total: 2, hdg: 20, sog: 0.8, cog: 20, at: [4, 0], t: 5 });
  const at20 = speedRole();
  frame({ seq: 6, wi: 0, total: 2, hdg: 320, sog: 0.8, cog: 320, at: [4, 0], t: 6 });
  const at320 = speedRole();
  check("3b. her line-follower's own target, not the bare leg: 4 m east of a leg running 000 with a 3 m look-ahead she steers "
        + "for 307 degrees - 20 is NOT released (20 off the leg, 73 off what she steers), 320 IS (40 off the leg, 13 off it)",
        () => at20 === "swing" && at320 === "transit", () => "at 20: " + at20 + ", at 320: " + at320);
  check("3c. the aim is guard.js's followerAimDeg, one copy: the look-ahead point crabbed at her speed of the moment, floored at "
        + "0.4 m/s; with no look-ahead the bare leg's course; a leg under a meter, the bearing to the waypoint",
        () => {
          const near = (a, b) => Math.abs(angleDelta(a, b)) < 0.05;
          const o = { e: 0, n: 0 }, wp = { e: 0, n: 1000 };
          const calm = followerAimDeg(o, o, wp, 20, { e: 0, n: 0 }, 1);
          const crab = followerAimDeg(o, o, wp, 20, { e: 0.3, n: 0 }, 0.1);      // floored at 0.4: asin(0.75), 48.6 deg
          const off = followerAimDeg({ e: 4, n: 0 }, o, wp, 3, { e: 0, n: 0 }, 1);
          const bare = followerAimDeg({ e: 4, n: 0 }, o, wp, 0, { e: 0, n: 0 }, 1);
          const tiny = followerAimDeg({ e: 4, n: 0 }, o, { e: 0, n: 0.5 }, 20, { e: 0, n: 0 }, 1);
          return near(calm, 0) && near(crab, 360 - Math.asin(0.75) * 180 / Math.PI) && near(off, 360 - 53.13)
                 && near(bare, 0) && near(tiny, 360 - Math.atan2(4, 0.5) * 180 / Math.PI);
        });
}

// 4. HEADING, NOT COURSE OVER THE GROUND: the passage's own frame - the drift along the leg, her bow 150 off
{
  world({ route: NORTH });
  holdThen({ hdg: 150, cog: 0, set: [0, 0.7] });
  frame({ seq: 6, wi: 0, total: 2, hdg: 150, sog: 0.34, cog: 0, set: [0, 0.7], t: 4 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 150, sog: 0.34, cog: 0, set: [0, 0.7], t: 5 });
  check("4. her course over the ground along the leg (the drift's) with her bow 150 off it is NOT released: the bow is judged",
        () => speedRole() === "swing" && !speeds().some((k) => keyFaster(k, "low")), () => "role " + speedRole());
  // COG null with SOG 0, after a motion she was running (not a hold): a standing start, judged by her speeds
  world({ route: NORTH });
  frame({ seq: 5, wi: 3, total: 9, hdg: 90, sog: 0, cog: null, t: 0 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0, cog: null, t: 1 });
  check("4b. no course over the ground and no speed over it, after a motion that was not a hold: a standing start - armed",
        () => speedRole() === "swing" && !!startSwing, () => "role " + speedRole());
  // begun from a hold, her speed over the ground not on the frame: from rest by the hold itself
  world({ route: NORTH });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: null, t: 4 });
  const fromHold = !!startSwing;
  world({ route: NORTH });
  frame({ seq: 5, wi: 3, total: 9, hdg: 90, sog: 1, cog: 90, t: 0 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: null, t: 1 });
  const unknown = startSwing === null;
  check("4c. begun from a hold (or from idle) she is from rest whatever the frame says of her speed; after a motion under way "
        + "with her speed over the ground not reported, the frame cannot say she is at rest - not armed",
        () => fromHold && unknown, () => JSON.stringify({ fromHold, unknown }));
  // her heading not reported: nothing to judge - not released, the clock running
  world({ route: NORTH });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 4 });
  frame({ seq: 6, wi: 0, total: 2, hdg: null, sog: 1, cog: 2, t: 5 });
  check("4d. her heading not on the frame: not released (the clock runs) - a bow not reported is not a bow on the leg",
        () => !!startSwing && speedRole() === "swing", () => "role " + speedRole());
}

// 5. WAY ON AT A NEW GO-TO: never armed
{
  world({ route: NORTH });
  frame({ seq: 5, wi: 4, total: 9, hdg: 90, sog: 10, cog: 90, stw: 10, t: 0 });
  __setCommanded("high"); sent = [];
  frame({ seq: 6, wi: 0, total: 2, hdg: 90, sog: 10, cog: 90, stw: 10, key: "high", t: 1 });
  check("5. a new Go-To given while she makes 10 kn, 90 degrees off its leg: never armed - the transit key stands, no slow "
        + "key is sent (a boat already at speed turned by a command is not this rule)",
        () => startSwing === null && speedRole() === "transit" && !speeds().includes("low"),
        () => "latch " + JSON.stringify(startSwing) + ", sent " + JSON.stringify(speeds()));
  // 7 kn over the ground with 3 kn astern - 4 kn through the water, the slow key's own: not from rest
  world({ route: NORTH });
  frame({ seq: 5, wi: 4, total: 9, hdg: 0, sog: 7, cog: 0, stw: 4, set: [0, 3], t: 0 });
  __setCommanded("high"); sent = []; posts = [];
  frame({ seq: 6, wi: 0, total: 2, hdg: 2, sog: 7, cog: 2, stw: 4, set: [0, 3], key: "high", t: 1 });
  const aligned = { latch: startSwing, sent: speeds().slice(), acts: acts().slice() };
  world({ route: NORTH });
  frame({ seq: 5, wi: 4, total: 9, hdg: 90, sog: 7, cog: 90, stw: 4, set: [0, 3], t: 0 });
  __setCommanded("high"); sent = []; posts = [];
  frame({ seq: 6, wi: 0, total: 2, hdg: 90, sog: 7, cog: 60, stw: 4, set: [0, 3], key: "high", t: 1 });
  const across = { latch: startSwing, role: speedRole(), sent: speeds().slice() };
  check("5b. 7 kn over the ground with 3 kn astern (4 through the water - the slow key's own) is NOT from rest: a new motion "
        + "on her leg sends nothing and records no swing; turned 90 degrees off it, still not armed - the transit key stands",
        () => aligned.latch === null && aligned.sent.length === 0 && !aligned.acts.some((a) => /first leg/.test(a))
              && across.latch === null && across.role === "transit" && !across.sent.includes("low"),
        () => JSON.stringify({ aligned, across }));
  // arming and the first judgment are one pass: already within the angle, never armed
  world({ route: NORTH });
  holdThen({ hdg: 10 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 10, sog: 0.3, t: 4 });
  check("5c. begun from a hold with her bow already within 30 degrees of what she steers: never armed - no swing recorded, "
        + "the transit key at once",
        () => startSwing === null && !acts().some((a) => /first leg/.test(a)) && speeds().join() === "high",
        () => JSON.stringify({ sent: speeds(), acts: acts() }));
  // already at her slow key, the log a few tenths over it (4.3 kn; low is 4): from rest by the half-knot margin
  world({ route: NORTH });
  frame({ seq: 5, wi: 3, total: 9, hdg: 90, sog: 4.3, cog: 90, stw: 4.3, key: "low", t: 0 });
  __setCommanded("low"); sent = [];
  frame({ seq: 6, wi: 0, total: 2, hdg: 90, sog: 4.3, cog: 90, stw: 4.3, key: "low", t: 1 });
  check("5d. a new motion given while she runs at her slow key, the log reading a few tenths over it (4.3 kn; low is 4), 90 "
        + "degrees off her leg: armed - within half a knot of the slow key is from rest - and nothing over the slow key sent",
        () => startSwing !== null && speedRole() === "swing" && !speeds().some((k) => keyFaster(k, "low")),
        () => "latch " + JSON.stringify(startSwing) + ", sent " + JSON.stringify(speeds()));
}

// 6. RELEASED BY A HOLD, A STOP, A NEW MOTION AND THE CLOCK - the clock's said once and logged
{
  world({ route: NORTH });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 4 });
  const armed = !!startSwing;
  frame({ seq: 6, wi: 2, total: 2, hdg: 170, sog: 0.2, holding: true, t: 5 });
  const byHold = startSwing === null && speedRole() === "hold";
  world({ route: NORTH });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 4 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 170, sog: 0.3, run: "stopped", t: 5 });
  const byStop = startSwing === null;
  check("6. released when she holds, and when she stops", () => armed && byHold && byStop,
        () => "armed " + armed + ", by a hold " + byHold + ", by a stop " + byStop);
  // the clock: 180 / 20 + 4 + 5 = 18 s on this hull
  world({ route: NORTH });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 4 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 120, sog: 1, cog: 120, t: 21.9 });
  const at179 = startSwing !== null;
  frame({ seq: 6, wi: 0, total: 2, hdg: 110, sog: 1, cog: 110, t: 22.1 });
  const said = actions.filter((a) => a.kind === "note" && /let go by its clock/.test(a.label));
  frame({ seq: 6, wi: 0, total: 2, hdg: 100, sog: 2, cog: 100, t: 23 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 90, sog: 3, cog: 90, t: 24 });
  check("6b. the CLOCK: 180 / her turn rate + her steering settle + 5 s = 18 s on a 20 deg/s hull with a 4 s settle - still "
        + "armed at 17.9 s, let go at 18.1 with her bow 110 off, and that said ONCE, in the history (which the log records), "
        + "and the transit key sent once",
        () => at179 && startSwing === null && said.length === 1 && speeds().join() === "high"
              && actions.filter((a) => /let go by its clock/.test(a.label)).length === 1,
        () => "armed at 17.9 " + at179 + ", said " + said.length + ", sent " + JSON.stringify(speeds()));
  // a second hull: 60 deg/s and 1.5 s - 9.5 s
  world({ route: NORTH, hull: { kn: { low: 1.5, survey: 3, high: 6 }, rate: 60, settle: 1.5, look: 3 } });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.2, t: 4 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 150, sog: 0.5, cog: 150, t: 13.4 });
  const at94 = startSwing !== null;
  frame({ seq: 6, wi: 0, total: 2, hdg: 140, sog: 0.5, cog: 140, t: 13.6 });
  check("6c. the clock is the hull's own: 60 deg/s and a 1.5 s settle give 9.5 s - armed at 9.4, let go at 9.6",
        () => at94 && startSwing === null && swingBoundS() === 9.5, () => "armed at 9.4 " + at94 + ", bound " + swingBoundS());
  // a NEW MOTION inside the swing: released, then armed again for it, on one frame
  world({ route: NORTH });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 4 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 150, sog: 2, cog: 150, t: 8 });
  const first = startSwing;
  runRoute = [P(0, 900), P(0, 1900), P(0, 2900)];
  frame({ seq: 7, wi: 0, total: 3, hdg: 140, sog: 2.5, cog: 140, t: 9 });
  const second = startSwing;
  frame({ seq: 7, wi: 0, total: 3, hdg: 130, sog: 2.5, cog: 130, t: 24 });   // 15 s into the new swing: still armed
  check("6d. a second route landing inside the swing (a section handover): released and armed again for the new motion on "
        + "the same frame - its own clock, from that frame - so she is still held slow",
        () => !!first && !!second && second !== first && second.at === 1e12 + 9000 && startSwing === second
              && speedRole() === "swing" && !speeds().some((k) => keyFaster(k, "low")),
        () => JSON.stringify({ first: first && first.at, second: second && second.at, role: speedRole(), sent: speeds() }));
}

// 7. ESCAPE, THE OPERATOR'S LOW, THE GUARD'S SLOW-DOWN AND A LAUNCH GRANT: exactly as before
{
  world({ route: NORTH });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, behavior: "escape", t: 4 });
  const esc = startSwing === null;
  world({ route: NORTH });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, behavior: "hold", t: 4 });
  const hold = startSwing === null && speedRole() === "hold";
  world({ route: NORTH });
  holdThen();
  resumeSlow = true;
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 4 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 5, sog: 1, cog: 5, t: 5 });
  const low = speeds().length === 0;
  resumeSlow = false;
  world({ route: NORTH });
  holdThen();
  clearance = { slowed: true };
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 4 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 5, sog: 1, cog: 5, t: 5 });
  const guard = speeds().length === 0;
  world({ route: NORTH });
  holdThen();
  grant = { byClock: false };
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 4 });
  const dep = speedRole() === "depart" && roleSpeed(speedRole()) === "low";
  check("7. never armed for an escape or a hold; the operator's held low and the guard's slow-down still own the throttle "
        + "(nothing sent at the release); a launch grant is still the departure, asked first",
        () => esc && hold && low && guard && dep, () => JSON.stringify({ esc, hold, low, guard, dep }));
}

// 8. A HOLDING FRAME IS THE HOLD ROLE
{
  world({ route: NORTH });
  holdThen();
  const held = speedRole();
  startSwing = { at: NOW, boundS: 18, key: "low", detail: "x" };
  S = { run: "running", armed: true, behavior: "goto", status: { holding: true } };
  const asked = speedRole();
  check("8. a holding frame is the hold role - and the hold outranks the swing in the classifier itself",
        () => held === "hold" && asked === "hold", () => held + " / " + asked);
  startSwing = null;
}

// 9. THE READOUTS: the Mission card's speed row, the Intent card's rows, the activity record posted once
{
  world({ route: NORTH });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, key: "low", t: 4 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 140, sog: 1, cog: 140, key: "low", t: 5 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 100, sog: 1.5, cog: 100, key: "low", t: 6 });
  const row = __speedRow(S.status);
  const intent = __intentRows(currentActivity(), S.status);
  const swings = acts().filter((a) => /first leg/.test(a));
  check("9. while she swings the Mission card's speed row AGREES (no DISAGREEMENT) and says why; the Intent card names the "
        + "swing and the key; the activity change is posted ONCE",
        () => !/warn/.test(row.className) && !/DISAGREEMENT/.test(row.title) && /first leg/.test(row.title)
              && /\[for\] SWING — turning onto her first leg — held at low \(4\.0 kn\)/.test(intent) && swings.length === 1,
        () => JSON.stringify({ cls: row.className, title: row.title.slice(0, 90), intent: intent.split("\n")[1], swings }));
  // a tab that does not supervise drops its latch when the vessel reports a key faster than the slow key
  world({ route: NORTH });
  SUP = false;
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, key: "low", noGov: true, t: 4 });
  const keptAtLow = !!startSwing;
  frame({ seq: 6, wi: 0, total: 2, hdg: 170, sog: 0.5, cog: 170, key: "high", noGov: true, t: 5 });
  const dropped = startSwing === null;
  const vrow = __speedRow(S.status);
  world({ route: NORTH });
  SUP = false;
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, key: "low", noGov: true, t: 4 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 150, sog: 0.5, cog: 150, key: "low", noGov: true, t: 22.1 });
  const quiet = startSwing === null && !actions.some((a) => /clock/.test(a.label));
  check("9b. a tab that does not supervise keeps its latch while the vessel reports the slow key and DROPS it when she reports "
        + "a faster one - so its Mission card agrees with the supervising tab's release; its own clock lets go without a word "
        + "(the supervising tab says it, once)",
        () => keptAtLow && dropped && !/DISAGREEMENT/.test(vrow.title) && quiet,
        () => JSON.stringify({ keptAtLow, dropped, quiet, title: vrow.title.slice(0, 80) }));
  SUP = true;
  // the set rises mid-swing past what her low can stem: the key she is held at, and its words, follow
  world({ route: NORTH });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, key: "low", t: 4 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 160, sog: 0.5, cog: 160, set: [0, 3.8], key: "low", t: 5 });
  check("9c. the set rises past what her low can stem mid-swing: the governor holds her at the next key up, and the words say "
        + "that key - not the one she was armed at",
        () => speeds().join() === "survey" && /held at survey \(7\.0 kn\)/.test(currentActivity().detail),
        () => JSON.stringify({ sent: speeds(), detail: currentActivity().detail }));
}

// 10. STATIC: where the tick is asked
{
  const on = grab("onState");
  const i = on.indexOf("trackLegStart(s, seqMoved);"), j = on.indexOf("startSwingTick(s, seqMoved)"), g = on.indexOf("speedGovernor();");
  check("10. onState asks the swing's tick on the line straight after trackLegStart (never between it and the index line "
        + "before it), caught whole, and before the governor",
        () => /window\._wpIndex = s\.wp_index \|\| 0;\s*\n\s*trackLegStart\(s, seqMoved\);[^\n]*\n\s*try\{ startSwingTick\(s, seqMoved\); \}catch\(e\)\{ startSwing = null;/.test(on)
              && i > 0 && j > i && g > j,
        () => "trackLegStart at " + i + ", the tick at " + j + ", the governor at " + g);
}

// 11. NO AIM, NO RELEASE, WHILE THE ROUTE IN HAND IS NOT THE PLAN ABOARD
{
  // the old section's route still in hand (its first waypoint dead ahead of her bow), the new plan's count on the frame
  const OLD = [P(0, -50), P(0, -400), P(0, -800)];          // her bow is 180: the old first waypoint is dead ahead
  world({ route: OLD });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 4 });
  const byCount = { latch: !!startSwing, sent: speeds().slice() };
  world({ route: [P(0, -50), P(0, -400)] });                  // ... the same count: the command still in flight
  holdThen();
  routeCmdsInFlight = 1;
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 4 });
  const inFlight = { latch: !!startSwing, sent: speeds().slice() };
  routeCmdsInFlight = 0;
  runRoute = NORTH;                                          // the reply in: the new route, her bow 180 off it
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 5 });
  const after = { latch: !!startSwing, role: speedRole() };
  world({ route: null });
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 4 });
  const noRoute = !!startSwing;
  check("11. the arming frame with the OLD route in hand and its first waypoint dead ahead of her bow sends nothing and lets "
        + "nothing go - by the count, and with a route command in flight at the same count; no route at all is no aim "
        + "either; the reply in, the new leg is judged (her bow 180 off it: still the swing)",
        () => byCount.latch && byCount.sent.length === 0 && inFlight.latch && inFlight.sent.length === 0
              && after.latch && after.role === "swing" && noRoute,
        () => JSON.stringify({ byCount, inFlight, after, noRoute }));
}

// 12. THE INDEX MOVES ON: re-aimed at the leg it names, under the same clock - never released by it
{
  // the first waypoint 3 m from her (inside the 4 m approach radius); the second leg runs 150 degrees off her bow
  const R = [P(0, 3), P(500 * Math.sin(330 * Math.PI / 180), 3 + 500 * Math.cos(330 * Math.PI / 180))];
  world({ route: R });
  holdThen({ hdg: 120 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 120, sog: 0.3, t: 4 });
  frame({ seq: 6, wi: 1, total: 2, hdg: 120, sog: 0.3, t: 4.25 });
  const moved = { latch: !!startSwing, role: speedRole(), sent: speeds().slice(), at: startSwing && startSwing.at };
  frame({ seq: 6, wi: 1, total: 2, hdg: 5, sog: 1, cog: 5, at: [0, 0.5], t: 6 });
  const still = !!startSwing;
  frame({ seq: 6, wi: 1, total: 2, hdg: 345, sog: 1.5, cog: 345, at: [-0.3, 1], t: 7 });
  check("12. a first waypoint inside the approach radius moves the index on the next frame with her bow 150 off the second "
        + "leg: NOT released, the same clock; re-aimed at the leg the index now names - 35 off it still the swing, 15 off "
        + "it released",
        () => moved.latch && moved.role === "swing" && moved.sent.length === 0 && moved.at === 1e12 + 4000
              && still && startSwing === null && speeds().join() === "high",
        () => JSON.stringify({ moved, still, sent: speeds() }));
}

// 13. THE WRAP: the signed difference, across north
{
  const R = [P(1000 * Math.sin(350 * Math.PI / 180), 1000 * Math.cos(350 * Math.PI / 180)),
             P(2000 * Math.sin(350 * Math.PI / 180), 2000 * Math.cos(350 * Math.PI / 180))];
  const res = {};
  for (const h of [21, 19, 319, 321]) {
    world({ route: R });
    holdThen();
    frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, t: 4 });
    frame({ seq: 6, wi: 0, total: 2, hdg: h, sog: 1, cog: h, t: 5 });
    res[h] = speedRole();
  }
  check("13. the angle is the signed difference, absolute, across north: a leg she steers at 350 - 21 is 31 off (the swing), "
        + "19 is 29 off (released); 319 is 31 off, 321 is 29 off",
        () => res[21] === "swing" && res[19] === "transit" && res[319] === "swing" && res[321] === "transit",
        () => JSON.stringify(res));
}

// 14. A HULL WITH NO SPEED THROUGH THE WATER ON ITS FRAME (no shaft): her ground velocity less the set
{
  world({ route: NORTH, hull: { kn: { low: 1.5, survey: 3, high: 6 }, rate: 60, settle: 1.5, look: 3 } });
  frame({ seq: 5, wi: 3, total: 9, hdg: 90, sog: 1.2, cog: 90, t: 0 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 90, sog: 1.2, cog: 90, t: 1 });
  const slow = !!startSwing;
  world({ route: NORTH, hull: { kn: { low: 1.5, survey: 3, high: 6 }, rate: 60, settle: 1.5, look: 3 } });
  frame({ seq: 5, wi: 3, total: 9, hdg: 90, sog: 2.5, cog: 90, t: 0 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 90, sog: 2.5, cog: 90, t: 1 });
  const fast = startSwing === null;
  // 2.5 kn over the ground, 1.5 kn of it the set astern: 1 kn through the water by twNowMs - and over 2 kn over the ground
  world({ route: NORTH, hull: { kn: { low: 1.5, survey: 3, high: 6 }, rate: 60, settle: 1.5, look: 3 } });
  frame({ seq: 5, wi: 3, total: 9, hdg: 90, sog: 1.9, cog: 90, set: [90, 1.2], t: 0 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 90, sog: 1.9, cog: 90, set: [90, 1.2], t: 1 });
  const tw = !!startSwing;
  check("14. the small-class boat publishes no speed through the water: from rest is judged on her ground velocity less the "
        + "set (twNowMs) and on her speed over the ground - 1.2 kn on a 1.5 kn low is armed, 2.5 kn is not, 1.9 kn over the "
        + "ground with 1.2 of set astern (0.7 through the water) is armed",
        () => slow && fast && tw, () => JSON.stringify({ slow, fast, tw }));
}

// 15. A SURVEY START FROM REST SWINGS ONTO ITS APPROACH; AN AMEND ON A COVERAGE LINE NEVER ARMS
{
  world({ route: NORTH, mission: { lines: [] } });
  frame({ seq: 5, wi: 0, total: 2, hdg: 180, sog: 0, run: "idle", behavior: "survey", t: 0 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0, behavior: "survey", t: 1 });
  const surveyStart = { role: speedRole(), sent: speeds().slice() };
  check("15. a survey's Start from idle with her bow 180 off the approach: the swing, not the approach's transit - nothing "
        + "above the slow key",
        () => surveyStart.role === "swing" && !surveyStart.sent.some((k) => keyFaster(k, "low")),
        () => JSON.stringify(surveyStart));
  // on coverage line 1 (the plan's first leg) at her slow speed, an amend spliced at index 0
  const L = { a: P(0, -100), b: P(0, 1000) };
  world({ route: [P(0, 1000), P(0, 2000)], mission: { lines: [L] } });
  frame({ seq: 6, wi: 0, total: 2, hdg: 0, sog: 4, cog: 0, stw: 4, behavior: "survey", t: 0 });
  frame({ seq: 6, wi: 0, total: 2, hdg: 0, sog: 4, cog: 0, stw: 4, behavior: "survey", t: 1 });
  runLineIdx = 0;
  const before = currentActivity().activity;
  legStartsHere(0, { state: { status: { lat_deg: P(0, 5).lat, lon_deg: P(0, 5).lon } } });   // the amend's reply
  // the deviation turns her 45 degrees off the line (a via 300 m to port): were it armed, her bow would not release it
  runRoute = [P(-300, 305), P(0, 1000), P(0, 2000)];
  frame({ seq: 6, wi: 0, total: 3, hdg: 0, sog: 3.5, cog: 0, stw: 3.5, behavior: "survey", at: [0, 5], t: 2 });
  frame({ seq: 6, wi: 0, total: 3, hdg: 355, sog: 3.5, cog: 0, stw: 3.5, behavior: "survey", at: [0, 8], t: 3 });
  check("15b. an amend at her slow speed on a coverage line - spliced at index 0, the guard's deviation 45 degrees to port - "
        + "never arms: the activity stays 'surveying'",
        () => before === "surveying" && startSwing === null && currentActivity().activity === "surveying",
        () => before + " -> " + currentActivity().activity + ", latch " + JSON.stringify(startSwing));
}

// 16. EVERY WORD THE OPERATOR READS of this rule, exactly - the activity's detail, the clock's note, the card's sentences,
// the guard's release note. A word changed fails here: what an operator reads is a decision, not a drift.
{
  world({ route: NORTH });
  const det = { low: swingDetail("low"), survey: swingDetail("survey"), step: (V.SPEED_KN["7"] = 7, V.SPEED_STEPS = [7], swingDetail("7")) };
  delete V.SPEED_KN["7"]; V.SPEED_STEPS = [];
  holdThen();
  frame({ seq: 6, wi: 0, total: 2, hdg: 180, sog: 0.3, key: "low", t: 4 });
  const agree = __speedRow(S.status).title;
  const dis = __speedRow(Object.assign({}, S.status, { speed_key: "high" })).title;
  frame({ seq: 6, wi: 0, total: 2, hdg: 120, sog: 1, cog: 120, key: "low", t: 22.1 });
  const clockNote = (actions.find((a) => /clock/.test(a.label)) || {}).label;
  const rel = /"speed back to " \+ spdTxt\(roleSpeed\(speedRole\(\)\)\) \+ " \("\s*\n\s*\+ \(speedRole\(\) === "swing" \? "turning onto her first leg" : speedRole\(\)\) \+ "\)\."/.test(grab("clearanceGuard"));
  const WANT = {
    low: "turning onto her first leg — held at low (4.0 kn) until her bow is within 30° of the course she steers",
    survey: "turning onto her first leg — held at survey (7.0 kn) until her bow is within 30° of the course she steers",
    step: "turning onto her first leg — held at 7 kn until her bow is within 30° of the course she steers",
    agree: "The vessel is running to low (4.0 kn), which is the slowest speed that makes way, held while she turns onto her "
      + "first leg from rest; the run's own speed follows once her bow is within 30° of the course she steers.\nMore: "
      + "Operations manual 11.1 Run parameters",
    dis: "DISAGREEMENT: the vessel is running to high but this console commands low while she turns onto her first leg "
      + "from rest. The vessel's value is the one moving it.\nMore: Operations manual 11.1 Run parameters",
    clock: "Turning onto her first leg: her bow did not come within 30° of the course she steers in 18 s, so the slow start "
      + "is let go by its clock and the run's own speed follows.",
  };
  const GOT = { low: det.low, survey: det.survey, step: det.step, agree, dis, clock: clockNote };
  const bad = Object.keys(WANT).filter((k) => GOT[k] !== WANT[k]);
  check("16. every word the operator reads of the swing, EXACTLY: the activity's detail (three keys), the Mission card's "
        + "sentence and its DISAGREEMENT, the clock's note, and the guard's release note naming the swing in words",
        () => bad.length === 0 && rel,
        () => (bad.length ? bad.map((k) => k + ": " + JSON.stringify(GOT[k])).join(" | ") : "all as listed") + "; release note " + rel);
}

Date.now = realNow;
console.log("\n" + (fails ? fails + " CHECK(S) FAILED (" + ran + " ran)" : "all checks passed (" + ran + ")"));
process.exit(fails ? 1 : 0);
