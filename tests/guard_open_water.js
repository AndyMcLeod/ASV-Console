// tests/guard_open_water.js - A CHART READ THAT FOUND NOTHING TO KEEP OUT OF IS A MODEL (2026-12-13, the plan of
// 2026-12-12, from a review of that day's passage).
//
// rebuildNogo said `nogo.ready = n>0` from the first commit: "ready" meant "at least one keep-out", so open water read
// clean was the same state as no chart, a read that failed, or nothing read at all. Everything keyed on `ready` went
// with it - the clearance guard returned before it looked at a single AIS vessel, the 3 km re-read as she moves never
// came, every plan went "nogo not loaded" and DIRECT. On the passage the plan was made from, the guard was off for
// 1,602 s of a run at 9.6-9.8 kn, the last six minutes of it over water no read covered.
//
// THE RULE NOW (asv.html rebuildNogo, refreshNogo; keepouts.js buildKeepouts `classed`): a model with keep-outs is in
// force as it always was; an EMPTY model is in force only when
//   * `nogo.read` - its features come from a read that landed WHOLE: no square of it failed (`unread` failed:true), no
//     layer the model acts on missing (`partialNamed`), no band's coverage unknown (`coverageFailed`). Set in ONE place,
//     refreshNogo's success path; cleared at every stand-down (no answer and nothing that will do, no band, a throw,
//     resetForNewArea, chartForSpawn);
//   * and the builder CLASSED nothing as a keep-out under the enforcement and floor in force (`classed`, counted where
//     its rules decide, whatever geometry the features yielded). A model that built to nothing from features that ARE
//     keep-outs - a format the walkers cannot read, say - is not believed, and says so; nor is a builder that gives no
//     count. What cannot be known is not clear water.
//
// AND WHILE SHE RUNS WITH THE GUARD OFF, THE PAGE SAYS SO (G3, 14-14h): a red GUARD OFF bar in the ALERTS card, beside
// the guard's own bar - why, in the Nogo note's words, and that shore, depth and other vessels are not being watched -
// for as long as a run is in progress (running or paused) and the guard's level is 'off' by logGuardLevel's rule, on
// the tab in charge only; into the history once an episode.
//
// DRIVEN, never copied: the page's own refreshNogo, fetchENCBbox, rebuildNogo, nogoReadout, updateNogoUI,
// resetForNewArea, chartForSpawn, applyWaterOffset, maybeLatchBerth, planGoToLeg, ensureNogoCovers, readPlanInk,
// ensureChartInk, logNogoModel and, in a second world, clearanceGuard with the real updateClearance, aisKeepoutsNow,
// holdClearAt, logGuardLevel and logAisModel - brace-matched out of static/asv.html - and onState's own re-read block,
// sliced out of it; and in a third, guardOffSay with the real alertCardTidy. The modules are the real ones (the keep-out builder, the planner, the AIS keep-outs, the guard's
// judgment), loaded from ASV_APP, so a mutation run's sidecar is what is read. Every position is synthetic: a sea 8 km
// on a side round an origin no chart covers.
//
//   node tests/guard_open_water.js      # exit 0 = pass, 1 = fail   (stdlib Node, no server)
// ASV_APP / ASV_HTML point this at a SIDECAR copy for a mutation run.
//
// FAILS ON THE OLD CODE: run against the commit before it (asv.html, keepouts.js, state.js, chart.js as they were), 22
// of the 27 fail; 7a, 7e, 7f, 7g and 9 pass there, because what they hold - no model where none should be, the berth
// latch not spent - was true while an empty model was never a model, and is what the new rule could break. 14-14h
// cannot run there: that page has no guardOffSay, and the suite reports the crash.
//
// PROVEN BY MUTATION - 48 mutations of the page and the builder RUN on sidecar copies (the worktree's files never
// written), all killed, none by a crash alone:
//   the rule back to `n>0` -> 1-6, 6d, 8, 8b, 10, 11, 12b, 12d, 13, 13b (and nogo_readout 36d)
//   `ready` always true -> 6-6c, 7a-7g, 8b, 12, 12c, 12d, 13
//   the marker keyed on `!!nogo.band` or `nogo.features != null` -> 6-6c, 7b-7e, 7g, 8b, 13 (and 7f, on the band)
//   each clear dropped: no answer -> 7e, 8b; no band -> 7b, 7c; a throw -> 7d; resetForNewArea, chartForSpawn -> 7f
//   the marker set before the band test -> 7g     on a read with a failed square -> 6, 7g, 13; a missing acted-on layer
//   -> 6b; a band's coverage unread -> 6c, 13b; every read marked whole -> 6-6c, 7g, 13, 13b
//   onState's re-read gated on a keep-out count -> 4, 8, 8b     logGuardLevel's `live`, updateClearance or clearanceGuard
//   asking for keep-outs -> 2, 3, 6; logAisModel's `live` -> 2, 6     the row's unread chip only over zones -> 6d; its NOT re-read
//   chip only over zones -> 8 (nogo_readout 36d), or dropped -> 8 (36c, 36d); its no-model branch on the old condition
//   -> 6-6c, 7c, 12 (4b); its tip never saying the chart WAS read -> 6, 12 (4b)     maybeLatchBerth without the count
//   -> 9     `stands` asking for keep-outs -> 8 (36d)     'none charted' with a class off, or not amber -> 10, 12b
//   ensureChartInk over no keep-out -> 11     the not-whole note unwritten -> 6-6c     the banner's zones words over an
//   empty model -> 1; the stands banner's -> 8     client:model without `read` and the count -> 13, 13b (page_model_posts
//   2b, 3); the model's signature without them -> 13b
//   DECISION 4: the count ignored -> 12, 12c, 12d; a builder with no count believed -> 12d; the NOT trusted words -> 12,
//   12c, 12d; the main branch counting nothing -> 12, 12c; each of its six terms dropped (land, too shallow, an enforced
//   area, a shoreline, a hazard point, a land point) -> 12c (land 12 too); a low span, a channel buoy not counted -> 12c;
//   every feature counted, or the count not returned -> 1-6, 6d, 7b-7d, 8, 8b, 10-13b
// GUARD OFF (G3) - 28 more mutations of the page, RUN the same way, all killed, none by a crash:
//   the run's test dropped -> 14c, 14d; a pause not a run -> 14b; running not a run -> 14-14c, 14f, 14g
//   'off' not asking for the ladder's frame -> 14g; for a clearance -> 14f, 14g; for a model in force -> 14f
//   a tab not in charge showing it -> 14e     into the history every frame -> 14b, 14c; never -> 14-14c, 14f; as it
//   ends -> 14-14c; as a note -> 14; the episode never remembered -> 14b, 14c     the words: OFF -> 14, 14g; 'no
//   keep-out model' -> 14, 14g; the note left out -> 14, 14g; said twice -> 14g; the read in flight, 'no position fix',
//   'has not assessed her yet' -> 14g; what is not watched -> 14, 14g     shown with display '' -> 14-14c, 14f; written
//   every frame -> 14b, 14d; 'Nothing standing' not asked -> 14; alertCardTidy not counting the bar -> 14 (and
//   lock_transit 7, rec_pill 8b)     onState not asking, or asking only inside the position block; the markup gone;
//   the bar styled shown -> 14h
"use strict";
const fs = require("fs");
const path = require("path");

// crash guard: a death outside a check() is REPORTED, not silent (turn_geometry.js 30)
function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 4).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
// an await that never settles ends node CLEANLY, mid-suite: that is not a pass (nogo_readout.js 0)
let finished = false;
process.on("exit", (code) => {
  if (finished || code !== 0) return;
  console.log("  FAIL 0. the suite EXITED EARLY without reaching its summary - an await that never settled, after "
              + ran + " check(s) ran. Exiting 0 here reads as a pass.");
  process.exitCode = 1;
});

const APP = process.env.ASV_APP || path.join(__dirname, "..");
const JS = (f) => path.join(APP, "static", "js", f);
const ASV_HTML = process.env.ASV_HTML || path.join(APP, "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");

const { V, nogo, sea } = require(JS("state.js"));
const { planeFrame, distTo, worldPx, TILE, M_PER_DEG_LAT } = require(JS("geodesy.js"));
const CH = require(JS("chart.js"));
const { bbOf, bboxContains, bboxAround, ptInGeom } = require(JS("geometry.js"));
const { eachRing, eachPath, eachPoint } = require(JS("core_geometry.js"));
const SK = require(JS("skin.js"));
const IR = require(JS("inkreads.js"));
const P = require(JS("passage.js"));
const K = require(JS("keepouts.js"));
const AK = require(JS("ais_keepout.js"));
const G4 = require(JS("guard.js"));
const BE = require(JS("berth.js"));
const HO = require(JS("hold.js"));
const CO = require(JS("coast.js"));
const TU = require(JS("turns.js"));
const SO = require(JS("sogorder.js"));

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? cond() : cond); note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + (e && e.stack ? e.stack.split("\n").slice(0, 2).join(" | ") : e); }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + note + "]" : ""));
  if (!ok) fails++;
}
function grab(name) {
  let st = H.indexOf("function " + name + "(");
  if (st < 0) throw new Error("test setup: function " + name + " not found in the page (renamed?)");
  if (H.slice(st - 6, st) === "async ") st -= 6;
  let k = H.indexOf("{", H.indexOf(")", st)), dp = 0;
  for (;;) { const c = H[k]; if (c === "{") dp++; else if (c === "}") { dp--; if (!dp) break; } k++; }
  return H.slice(st, k + 1);
}
function decl(re) { const m = H.match(re); if (!m) throw new Error("test setup: declaration " + re + " not found"); return m[0]; }
const num = (re) => { const m = H.match(re); if (!m) throw new Error("test setup: " + re + " not found"); return +m[1]; };
const NL = "\n";
const GUARD_LEVEL_MIN_MS = num(/const GUARD_LEVEL_MIN_MS = (\d+);/);

// ── THE SEA: an origin no chart covers, water 50-200 m deep for 8 km round it ───────────────────────────────────────────
V.NOGO_MIN_DEPTH_M = 2.3; V.OPER_MIN_DEPTH_M = 0; V.NOGO_BUFFER_M = 5; V.AIR_DRAFT_M = 2.85; V.OVERHEAD_CLEARANCE_M = 1.0;
sea.waterOffset = 0;
const F = planeFrame({ lat: 30.0, lon: -60.0 });
const LLc = (e, n) => { const q = F.fromEN(e, n); return [q.lon, q.lat]; };
const at = (e, n) => { const q = F.fromEN(e, n); return { lat: q.lat, lon: q.lon }; };
const enOf = (ll) => F.toEN(ll);
const rect = (e0, n0, e1, n1) => [[LLc(e0, n0), LLc(e1, n0), LLc(e1, n1), LLc(e0, n1), LLc(e0, n0)]];
const sqOf = (e0, n0, e1, n1) => { const a = F.fromEN(e0, n0), b = F.fromEN(e1, n1); return [a.lon, a.lat, b.lon, b.lat]; };
let oid = 100;
const SEA = { role: "depth_area", cls: "Depth_Area", oid: 1, props: { DRVAL1: 50, DRVAL2: 200 },
              geometry: { type: "Polygon", coordinates: rect(-8000, -8000, 8000, 8000) } };
// a pier 3 m east of where she starts: a keep-out wherever structures are enforced
const PIER = { role: "dock", cls: "Shoreline_Construction_area", oid: 2, props: {},
               geometry: { type: "Polygon", coordinates: rect(3, -20, 13, 20) } };
// the server's answer as /api/enc gives it (fetchENCBbox maps it into sea.enc - the page's own mapping, lifted below)
const answer = (o = {}) => Object.assign({ features: [SEA], band: "enc_coastal", bands: ["enc_coastal"], unread: [],
                                           unread_failed: [], partial: [], partial_named: [], coverage_failed: [],
                                           stale: [], layered: false }, o);
const ENF0 = { land: true, depth: true, haz: true, area: false, wreck: true, chan: true };
const NOGO0 = { ready: false, busy: false, frame: null, ko: null, band: null, note: "nogo not loaded", buffer: 5,
                enf: { ...ENF0 }, features: null, bbox: null, center: null, builtOffset: null, builtMin: null, ais: null,
                unread: null, failed: null, read: false };
function resetNogo() { for (const k of Object.keys(nogo)) delete nogo[k];
                       Object.assign(nogo, JSON.parse(JSON.stringify(NOGO0)));
                       sea.enc = { features: [], band: null, minDepth: null }; sea.waterOffset = 0; }

// ── WORLD R: the read, the model, the row, the record ───────────────────────────────────────────────────────────────────
// fetchENCBbox is the page's own; only its transport is stubbed: `fetch` answers the scene's server reply, and
// corridorAsk (the bounded ask) runs it - or, for a scene that wants it, answers nothing with its cause, or throws.
function readWorld() {
  let asv = null, S = { run_seq: 0, status: {} }, center = at(0, 0);
  let chartInk = { key: null, lines: [], areas: [], detached: [], note: null, z: null, ms: 0, busy: false };
  let chartReads = [], chartReadSeq = 0, inkRefused = [], lockWaiver = null, nogoPending = null;
  let encShow = false, nogoShow = true, lastNogoLogged = null, modelLogged = "", inkLogged = "";
  let berthLatchTried = false, routeStopGen = 0, routeStopName = null;
  let patFunnel = null, patClip = null, patDropped = null;
  let REPLY = answer(), scans = 0, scanned = [];
  const banners = [], posts = [], sent = [], notes = [], asked = [];
  const els = {};
  const fakeEl = (id) => ({ id, textContent: "", className: "", title: "", disabled: false, style: {},
                            classList: { toggle() {}, add() {}, remove() {} } });
  const $ = (s) => els[s] || (els[s] = fakeEl(s));
  const setTip = (el, t) => { el.title = t; };
  const nogoKeyShow = () => {}, chartCredit = () => {}, inkNoPicture = () => false, render = () => {}, clearTrack = () => {}, giveUpRoute = () => {};
  const portMoveDone = () => {}, portMoveStage = () => {}, updatePatReadout = () => {}, cutWaits = () => false;
  const showBanner = (t) => { banners.push(t); };
  const logClient = (kind, data) => { posts.push({ kind, data }); };
  const supervising = () => true;
  const fmtDist = (m) => Math.round(m) + " m";
  const flashNote = (m) => { notes.push(m); };
  // (`i`: the source and the reason the post was handed - the request headers the console records; 9b)
  const cmd = (p, b, i) => { sent.push({ p, b, i: i || null }); return Promise.resolve({ ok: true, state: {} }); };
  const berthAt = () => null;                         // no berth latched: the precondition maybeLatchBerth asks first
  const effectiveWaterOffset = (wl) => wl;             // the level the scene says
  const lockFeatureKey = (f) => String(f.oid), waivedGate = () => false;
  const skinWorkerUsable = () => false, skinJobStart = () => null;
  const corridorFailure = (e) => String((e && e.message) || e);
  const corridorAsk = async (ask, note) => {
    if (REPLY && REPLY.__none) { if (note) note.why = REPLY.__none; return null; }
    if (REPLY && REPLY.__throw) throw REPLY.__throw;
    return ask(undefined);
  };
  const fetch = async (url) => { asked.push(url); const r = REPLY; return { status: 200, json: async () => JSON.parse(JSON.stringify(r)) }; };
  // the chart image: asked only through ensureChartInk; counted, and it finds nothing
  const scanChartInk = async (bb) => { scans++; scanned.push(bb); return { z: 19, tiles: 4, got: 4, ms: 1, lines: [], areas: [], detached: [] }; };
  const inkYield = async () => {};
  // the Go-To leg's planner seams: the route worker absent (its fallback runs here), the chart already round the route
  const planOffThread = (job, f) => f();
  const planInsideChart = async (pts, ask, plan) => plan();
  const holdOpts = () => ({ holdR: 20, setMs: 0 }), transitStandoffM = () => nogo.buffer;
  const { buildKeepouts: realBuild, buildMargin, nogoDR, nogoKindCounts, airNeedM, readableFeatures } = CH;
  let buildKeepouts = realBuild;
  const { skinGapFeature, SKIN_KIND, skinOverHarbour } = SK;
  const { coveringRead, mergeReads, INK_READS_MAX } = IR;
  const { planNogoRoute, CHART_EDGE_M } = P;
  const { WRECK_CLEAR_MARGIN_M } = K;
  const { groundVel } = G4, { berthNeedM, isBerth } = BE;
  const NOGO_RETRY_MS = num(/const NOGO_RETRY_MS = (\d+);/), NOGO_QUEUE_MAX_MS = num(/const NOGO_QUEUE_MAX_MS = (\d+);/);
  const NOGO_RADIUS_M = num(/const NOGO_RADIUS_M = (\d+);/), ENC_MAX_SPAN_DEG = num(/const ENC_MAX_SPAN_DEG = ([\d.]+);/);
  const SPAWN_READ_SAME_M = num(/const SPAWN_READ_SAME_M = (\d+);/), TIDE_REBUILD_M = num(/const TIDE_REBUILD_M = ([\d.]+);/);
  const CHART_READ_GONE_MS = num(/const CHART_READ_GONE_MS = (\d+);/);
  // eslint-disable-next-line no-eval
  const W = eval("(function(){" + NL + [
    decl(/^const ENC_READ_TILE_DEG = [^;]*;/m), decl(/^const ENC_READ_MIN_MS = [^;]*;/m),
    decl(/^const CHART_INK_Z = [^;]*;/m), decl(/^const CHART_INK_MIN_Z = [^;]*;/m), decl(/^const CHART_INK_MAX_TILES = [^;]*;/m),
    decl(/^const CHART_INK_KIND = [^;]*;/m), decl(/^const CHART_INK_AREA_KIND = [^;]*;/m),
    // (a command's chart image reads, 2026-12-13: the budget and the water not read - the page's own)
    decl(/^const CHART_INK_BUDGET_MS = [^;]*;/m), decl(/^const CHART_INK_PAD_M = [^;]*;/m),
    ...["inkClock", "inkWait", "inkWhy", "inkUnread", "inkGone", "inkSpent", "inkTimed"].map(grab),
    ...["bandWord", "encSpanRefusal", "keepEarlierClasses", "encReadMs", "commandReads", "chartFeatures", "chartReplyWhy", "fetchENCBbox", "skinOffThread",
        "refoldInk", "inkNote", "inkFoldNow", "inkFoldMoved", "inkTileGrid", "foldChartInk", "modelFeatures",
        "featuresBboxRef", "rebuildNogo", "nogoReadout", "updateNogoUI", "nogoStatus", "refreshNogo", "resetForNewArea",
        "chartForSpawn", "applyWaterOffset", "maybeLatchBerth", "ensureChartInk", "readPlanInk", "ensureNogoCovers",
        "planGoToLeg", "recNum", "nogoInkN", "nogoModelSig", "chartInkSig", "chartInkRecord", "logNogoModel"].map(grab),
    "return { refreshNogo, rebuildNogo, nogoReadout, updateNogoUI, resetForNewArea, chartForSpawn, applyWaterOffset,",
    "         maybeLatchBerth, ensureNogoCovers, planGoToLeg, commandReads, logNogoModel };",
  ].join(NL) + NL + "})()");
  return Object.assign(W, {
    banners, posts, sent, notes, asked, els,
    row: () => ({ text: $("#v_nogo").textContent, cls: $("#v_nogo").className, title: $("#v_nogo").title }),
    reply: (r) => { REPLY = r; },
    her: (ll) => { asv = ll ? { lat: ll.lat, lon: ll.lon } : null; },
    setS: (s) => { S = s; },
    useBuilder: (f) => { buildKeepouts = f || realBuild; },
    scans: () => scans, scanned: () => scanned.slice(),
    ink: () => chartInk,
    latchTried: () => berthLatchTried,
    NOGO_RETRY_MS, NOGO_RADIUS_M, CHART_EDGE_M,
  });
}

// ── WORLD G: the clearance guard, over the SAME shared model the read built ──────────────────────────────────────────────
// The ladder's world as tests/clearance_guard.js holds it (that suite and tests/ais_avoid.js are where its rungs are
// driven), with the measurement, the AIS keep-outs and the two records REAL: updateClearance, aisKeepoutsNow,
// aisNearestPoly, holdClearAt, logGuardLevel, logAisModel. The bar is a spy: what it was asked to show.
function guardWorld() {
  const V = { SPEED_KN: { low: 1.5, survey: 6.0, high: 12.0 }, MAX_TURN_RATE_DEG_S: 60 };
  let clearance = { m: null, kind: null, slowed: false, prev: null, info: null };
  let guardLevel = "clear", clearAlarmAt = 0, guardActedAt = 0, guardEscapeAt = 0;
  let guardEdgeAt = 0, edgeSpentM = 0, edgeCount = 0, guardOverride = null, guardHeld = null;
  let edgeSearchAt = 0;
  let clearHoldAt = 0, commandedSpeed = null, resumeSlow = false, slowLieu = null;
  let helmHoldAt = 0, holdWant = null, escapeThrottle = false, planGen = 0;
  let planIntent = { why: [] }, sent = [], notes = [], bars = [], banners = [];
  const posts = [];
  const setPlanIntent = (k, p, r) => {
    planGen++;
    planIntent = { kind: k, why: [], route: (r || []).length };
    guardOverride = null; edgeSpentM = 0; edgeCount = 0; guardActedAt = 0; holdWant = null;
    return planIntent;
  };
  let grant = null, grantMemo = null, grantEndSay = null;
  let grantStop = null, grantLast = null, grantTrueAt = 0, grantTrueLevel = null;
  const logGrantEvent = () => {};
  const { berthClearM, berthNeedM, grantFilter, grantProved, grantedFeatures, inCorridor, recessionGiveM } = BE;
  const GRANT_STANDDOWN_MS = 20000, OVERRIDE_GIVE_M = 5, GUARD_HELM_S = G4.HELM_S;
  let grantProofAt = 0, grantStallAt = 0;
  const RELEASE_HOLD_MS = num(/RELEASE_HOLD_MS = (\d+)/), SLOW_ANSWER_MS = num(/const SLOW_ANSWER_MS = (\d+)/);
  const HELM_DWELL_MS = num(/const HELM_DWELL_MS = (\d+)/);
  const guardAssess = G4.assess, groundVel = G4.groundVel, restoreVel = G4.restoreVel;
  const edgeCapM = G4.edgeCapM, edgeText = G4.edgeText, GUARD_HORIZON_S = G4.HORIZON_S, GUARD_HOLD_S = G4.HOLD_S;
  const { aisKeepouts, aisAvoidKeepouts, aisRoundKeepout, convexHull, AIS_KO_STALE_S, AIS_LOOKAHEAD_M, aisInReach,
          aisReachM, aisMotion } = AK;
  const { slowLaw, slowProfile, speedStep } = CO, { SPEED_CMD_LATENCY_S, SPEED_RAMP_KN_S } = TU;
  const { sogHoldKn } = SO, { holdClearM } = HO;
  const { clearanceM, blockedInfo, blocked } = K;
  let aisVessels = [], aisPolledAt = 0, aisShow = false, aisAvoid = null;
  let aisKoDrawn = [], aisKoNote = null, aisKoStale = false, aisKoBlind = false, aisKoBlindSaid = false, aisKoWantedAt = 0;
  let aisKoUnplaced = []; const aisKoUnplacedSaid = new Map();   // NOT PLACED (2026-12-13): the page's own two
  let aisTorn = false;
  const trafficSilent = () => null;                     // the AIS feed is heard here: its silence is tests/ais_stall.js
  const AIS_RETURN_BACK_M = 100, AIS_RETURN_DWELL_MS = 4000, AIS_AROUND_STEP_M = 5;
  const logClient = (kind, data) => { posts.push({ kind, data }); };
  let escCourse = null;
  const escapeCourse = () => escCourse;
  const cmd = (p2, b2) => { sent.push(p2 + (b2 && b2.speed ? ":" + b2.speed : "")); return Promise.resolve({ ok: true, state: {} }); };
  const flashNote = (m) => notes.push(m);
  const showBanner = (m) => banners.push(m), setViolations = () => {};
  const renderGuardBar = (a) => { bars.push(a); };
  const updateMissionCard = () => {}, render = () => {};
  const markGuardHeld = () => { guardHeld = { spy: true }; };
  const guardHeldOffer = () => null, guardOverrideOk = () => false;
  const guardHazardKey = () => null, lowLatched = () => false;
  let roleKey = "survey", speedWant = null;
  const roleSpeed = () => roleKey, speedRole = () => "survey";
  let asv = null, S = null, runRoute = null, runUnsafe = [];
  const mission = { approach_radius_m: 2 };
  const EDGE_REASSESS_MS = 2000, GUARD_REASSESS_MS = 6000;
  const supervising = () => true;
  let avoiding = null;
  const avoidingRaise = (why, kind, rejoin) => { avoiding = { why, kind, rejoin }; }, avoidingNow = () => avoiding;
  // eslint-disable-next-line no-eval
  const W = eval("(function(){" + NL + [
    decl(/^const CLEAR_CAP_M = [^;]*;/m), decl(/^const CLEAR_CLOSING_MS = [^;]*;/m),
    decl(/^let aisHeadLogged = [^\n]*;/m), decl(/^let guardLevelLogged = [^\n]*;/m),
    decl(/^const GUARD_LEVEL_MIN_MS = [^;]*;/m), decl(/^const AIS_MODEL_MOVE_MS = [^;]*;/m),
    grab("took"), grab("notTookSay"),
    "let routeCmdsInFlight = 0, legStart = null, lastWpIndex = null;", grab("spliceAt"), "function legStartsHere(){}",
    "let routeCmdSent = null, leaving = null;", grab("routeAboard"), grab("leavingBuffer"),
    grab("guardTrack"), grab("releaseSettled"), grab("chartedHerPoly"),
    "let _koLessKey = null, _koLess = null;", grab("koWithoutFeature"), grab("herOnlyModel"), grab("aroundOthers"),
    grab("guardOnStation"), grab("onStationWhy"), grab("helmSettled"), grab("sendSpeed"), grab("commandSpeed"),
    grab("slowestMakingWayKey"), grab("slowKeyFor"),
    decl(/const IN_CUT_MS = [^;]*;/), grab("cutAge"), grab("cutUnderWay"), grab("slowingOpts"), grab("twNowMs"),
    grab("setMsNow"), grab("makesWayKey"), grab("sogHull"), grab("isSogKey"), grab("sogLimitsKn"), grab("keyTwKn"),
    grab("keyTwMaxKn"), grab("keyFaster"), grab("restoreSpeed"),
    grab("berthAt"), grab("grantMembers"), grab("grantNow"), grab("grantTick"), grab("stopAtBerth"),
    grab("standDownEnd"), grab("helmStoodDown"), grab("endGrant"),
    grab("aisGuardWanted"), grab("aisKeepoutsNow"), grab("aisNearestKind"), grab("aisNearestPoly"), grab("aisAvoidOpen"),
    grab("aisReturnTick"), grab("koWithAis"), grab("aisAroundPlan"), grab("aisAroundTick"),
    grab("sameContact"), grab("aisHerPoly"), grab("koRoundHer"), grab("tautRoundHer"),
    decl(/const HELD_RESUME_OWNS_MS = [^;]*;/) + " let heldResumingAt = 0, guardMoved = 0, guardMovedHow = null, holdBackAt = 0;",
    grab("heldResumeOwns"), grab("guardMove"),
    "let heldResuming = false; const patClipBufM = () => nogo.buffer || 0; async function resumeHeldSurvey(){}",
    "const LINE_MATCH_M = 5; const onLineM = () => false; const legOfLine = () => null;",
    "function aisAroundUnderwayTick(){}",
    grab("updateClearance"), grab("holdClearAt"), grab("recNum"), grab("logGuardLevel"), grab("logAisModel"),
    grab("clearanceGuard"),
    "return { clearanceGuard, holdClearAt, logGuardLevel, logAisModel };",
  ].join(NL) + NL + "})()");
  // one telemetry frame: she at `ll`, under way north at `sog` kn on a survey line north, `vessels` on the feed
  const frame = (ll, sog, vessels) => {
    const NM = M_PER_DEG_LAT;
    asv = { lat: ll.lat, lon: ll.lon };
    runRoute = [{ lat: ll.lat + 200 / NM, lon: ll.lon }, { lat: ll.lat + 400 / NM, lon: ll.lon }];
    S = { armed: true, estop: false, run: "running", behavior: "survey", run_seq: 1, wp_total: runRoute.length,
          status: { cog_deg: 0, sog_kn: sog, heading_deg: 0, env_set_deg: 0, env_set_kn: 0, holding: false, drifting: false } };
    globalThis.window = globalThis; window._wpIndex = 0;
    aisVessels = vessels || []; aisPolledAt = Date.now();
    sent = []; notes = []; bars = []; planIntent = { why: [] };
    W.clearanceGuard();
    return { level: clearance.level, m: clearance.m, inReach: (clearance.aisInReach || []).length,
             reach: clearance.aisReach, sent: sent.slice(), bars: bars.slice(), why: clearance.why };
  };
  return Object.assign(W, { frame, posts, her: (ll) => { asv = ll; } });
}

// ── helpers ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const zonesOf = (ko) => (ko ? (ko.polys || []).length + (ko.lines || []).length + (ko.points || []).length : -1);
const lastOf = (posts, kind) => { const p = posts.filter((x) => x.kind === kind); return p.length ? p[p.length - 1].data : null; };
const said = (R) => R.banners.filter((t) => !/^Extracting ENC/.test(t));
const HER0 = at(0, 0);
// a whole read of open water round her start: the model in force, empty
async function clearRead(R, o) {
  resetNogo(); R.her(HER0); R.reply(answer(o || {})); R.banners.length = 0; R.posts.length = 0;
  await R.refreshNogo({ lat: HER0.lat, lon: HER0.lon });
}
// a vessel stopped `n` m north of `ll`, beam on to her: 40 m long, 10 m in the beam
const contactAhead = (ll, n) => { const q = F.fromEN(enOf(ll).e, enOf(ll).n + n);
  return { mmsi: 366000123, name: "SYNTHETIC ONE", lat: q.lat, lon: q.lon, sog: 0, cog: 90, heading: 90, age: 2,
           length: 40, beam: 10 }; };

console.log("A chart read that found nothing to keep out of is a model - and nothing else is:");

(async () => {
  const R = readWorld();

  // ── 1. THE READ ─────────────────────────────────────────────────────────────────────────────────────────────────────
  await clearRead(R);
  const r1 = R.row(), b1 = said(R);
  check("1. a WHOLE read with a band and one depth area deeper than the floor: the model is IN FORCE (ready) with zero "
        + "keep-outs - the read marked whole, the builder classing nothing - and the note, the row and the banner say how "
        + "many chart features were read, that none is a keep-out at the floor in force, and that the guard watches the traffic",
        nogo.ready === true && nogo.read === true && zonesOf(nogo.ko) === 0 && nogo.ko.classed === 0 && nogo.band === "enc_coastal"
        && nogo.failed === null && nogo.note === "no keep-out: 1 chart feature(s) read, none a keep-out at the 2.3 m floor · band coastal"
        && r1.text === "clear — none charted · floor 2.3 m" && r1.cls === "vv "
        && /^Chart read \(ENC band coastal\): 1 chart feature\(s\), none of them a keep-out at the 2\.3 m floor: open water, which is NOT the same as having no chart data\./.test(r1.title)
        && b1.length === 1 && b1[0] === "Nogo established (no keep-out: 1 chart feature(s) read, none a keep-out at the 2.3 m floor · band coastal). "
                                     + "Go-To / RTH / search / survey are planned inside the water it read, and the guard watches the AIS traffic over it.",
        () => JSON.stringify({ ready: nogo.ready, read: nogo.read, n: zonesOf(nogo.ko), classed: nogo.ko && nogo.ko.classed,
                               note: nogo.note, row: r1.text, cls: r1.cls, banner: b1 }));

  // ── 2-3. THE GUARD OVER IT ──────────────────────────────────────────────────────────────────────────────────────────
  {
    const G = guardWorld();
    const f2 = G.frame(HER0, 6.0, [contactAhead(HER0, 60)]);
    G.logGuardLevel(); G.logAisModel();
    const gl = lastOf(G.posts, "guard_level"), am = lastOf(G.posts, "ais_model");
    check("2. ONE AIS CONTACT AHEAD, inside the ladder's reach, over the empty model: the ladder SLOWS or HOLDS for her "
          + "(commanding it), she is the one contact in reach, the bar is up - and client:guard_level is not 'off' and says "
          + "she was in reach, client:ais_model holds her (no 'holds no contacts')",
          ["slow", "hold"].includes(f2.level) && f2.inReach === 1 && f2.m != null && f2.m < 100
          && f2.sent.some((s) => s === "/api/cmd/speed:low" || s === "/api/cmd/hold") && f2.bars.length && f2.bars[f2.bars.length - 1] !== null
          && gl && gl.level === f2.level && gl.level !== "off" && gl.ais_in_reach === 1 && gl.ais_caused === true
          && am && !/holds no contacts/.test(String(am.note)) && am.reach_m != null && am.ids.length === 1
          && am.contacts.length === 1 && am.contacts[0].in_reach === true,
          () => JSON.stringify({ level: f2.level, inReach: f2.inReach, m: f2.m && +f2.m.toFixed(1), reach: f2.reach && +f2.reach.toFixed(1),
                                 sent: f2.sent, bar: f2.bars.length ? !!f2.bars[f2.bars.length - 1] : "none",
                                 guard_level: gl && [gl.level, gl.ais_in_reach, gl.ais_caused], ais_note: am && am.note }));
    const G3 = guardWorld();
    const f3 = G3.frame(HER0, 6.0, []);
    G3.logGuardLevel();
    const gl3 = lastOf(G3.posts, "guard_level");
    check("3. ... the CONTROL, no contact: the guard assesses and reads clear - the clearance at its 400 m cap, no bar, "
          + "nothing commanded, and client:guard_level 'clear', not 'off'",
          f3.level === "clear" && f3.m === 400 && f3.inReach === 0 && f3.sent.length === 0
          && f3.bars.length >= 1 && f3.bars.every((b) => b === null) && gl3 && gl3.level === "clear" && gl3.clear_m === 400,
          () => JSON.stringify({ level: f3.level, m: f3.m, sent: f3.sent, bars: f3.bars, guard_level: gl3 && [gl3.level, gl3.clear_m] }));
  }

  // ── 4. THE RE-READ AS SHE MOVES: onState's own block, the page's refreshNogo behind it ──────────────────────────────
  const onS = grab("onState");
  const nb = onS.slice(onS.indexOf("if(!nogoInit)"), onS.indexOf("if(supervising())"));
  const frames = (ll, n, refresh) => {
    // eslint-disable-next-line no-new-func
    const f = new Function("nogo", "asv", "distTo", "NOGO_RADIUS_M", "NOGO_RETRY_MS", "refreshNogo", "let nogoInit = true;\n" + nb);
    for (let i = 0; i < n; i++) f(nogo, { lat: ll.lat, lon: ll.lon }, distTo, R.NOGO_RADIUS_M, R.NOGO_RETRY_MS, refresh);
  };
  {
    await clearRead(R);
    let asks = 0, pend = [];
    const counted = (ll) => { asks++; R.her(ll); const p = R.refreshNogo(ll); pend.push(p); return p; };
    const near = at(0, 2900), far = at(0, 3100);
    frames(near, 3, counted);
    const asksNear = asks;
    frames(far, 2, counted);                      // the first asks; the read is in flight (busy) on the second
    await Promise.all(pend);
    frames(far, 3, counted);                      // the read landed round her: nothing more to ask
    const c4 = nogo.center;
    check("4. she moves 3.1 km from the read's center over the EMPTY model: onState asks refreshNogo ONCE - none at 2.9 km, "
          + "none while the read is in flight, none once it has landed round her - and the new read is centered on her",
          nb.length > 0 && nb.length < 2500 && asksNear === 0 && asks === 1 && nogo.ready === true && !!c4
          && Math.abs(c4.lat - far.lat) < 1e-9 && Math.abs(c4.lon - far.lon) < 1e-9,
          () => JSON.stringify({ cut: nb.length, asksNear, asks, ready: nogo.ready, center: c4 && enOf(c4) }));
  }

  // ── 5. THE PLANNER AND THE HOLD OVER IT ─────────────────────────────────────────────────────────────────────────────
  {
    await clearRead(R);
    const to = at(0, 1500);
    const p5 = await R.planGoToLeg(HER0, to, "the Go-To");
    const G = guardWorld();
    const hc = G.holdClearAt(at(0, 500));
    const pts = p5 && p5.route ? p5.route.map(enOf) : [];
    const end = pts[pts.length - 1];
    const r5 = R.row();
    check("5. the Go-To leg over the empty model is PLANNED, not driven direct: planNogoRoute answers a straight route to "
          + "the target that is not `degraded`; holdClearAt gives a number; nothing says 'nogo not loaded'",
          p5 && !p5.error && !p5.degraded && pts.length >= 1 && pts.every((q) => Math.abs(q.e) < 1)
          && end && Math.abs(end.n - 1500) < 1 && typeof hc === "number" && Number.isFinite(hc)
          && !/nogo not loaded/.test(nogo.note) && !/nogo not loaded/.test(r5.text + r5.title),
          () => JSON.stringify({ degraded: p5 && p5.degraded, error: p5 && p5.error, n: pts.length,
                                 off: pts.length ? Math.max(...pts.map((q) => Math.abs(q.e))).toFixed(2) : null,
                                 end: end && [Math.round(end.e), Math.round(end.n)], holdClear: hc }));
  }

  // ── 6. A READ NOT WHOLE IS NOT A MODEL ──────────────────────────────────────────────────────────────────────────────
  const READ_NOT = /\n\nThe chart WAS read and its model holds no keep-out, but that is not taken as clear water \(above\), so there is NO keep-out model in force: the guard does not assess and every route goes DIRECT - verify the path by eye before committing to it\./;
  const notWhole = async (o, label) => {
    await clearRead(R, o);
    const r = R.row(), b = said(R);
    nogo.ready = nogo.ready;                       // (as it stands)
    const before = { ready: nogo.ready, read: nogo.read, n: zonesOf(nogo.ko), note: nogo.note, row: r.text, cls: r.cls,
                     tipNot: READ_NOT.test(r.title), banner: b[0] || "" };
    R.rebuildNogo();
    return Object.assign(before, { label, afterRebuild: nogo.ready });
  };
  {
    const FAILED_SQ = [sqOf(-1000, -1000, 1000, 1000)];      // the square she is in
    // she was in water read clean, the guard watching her contact; the read that comes back has a square that failed
    // - hers. ONE guard world across the two, as the page has one: the AIS record says the change (a fresh page with no
    // model posts no AIS record at all - nothing is not news, page_model_posts.js 3).
    const G = guardWorld();
    await clearRead(R);
    const fLive = G.frame(HER0, 6.0, [contactAhead(HER0, 60)]);
    G.logGuardLevel(); G.logAisModel();
    const live = { level: fLive.level, ais: (lastOf(G.posts, "ais_model") || {}).note };
    const s6 = await notWhole({ unread_failed: FAILED_SQ }, "failed square");
    await new Promise((r) => setTimeout(r, GUARD_LEVEL_MIN_MS + 50));   // (the rung is posted at most twice a second)
    const f6 = G.frame(HER0, 6.0, [contactAhead(HER0, 60)]);
    G.logGuardLevel(); G.logAisModel();
    const gl = lastOf(G.posts, "guard_level"), am = lastOf(G.posts, "ais_model");
    check("6. a read with a FAILED square (she inside it) and no keep-outs is NOT a model: not ready, not read, still not "
          + "after a rebuild; the row says why in amber with the tip that the chart WAS read but is not taken as clear water; "
          + "the banner says NOT established; and the guard is OFF while she is inside the failed square - "
          + "client:guard_level 'off', client:ais_model holding no contacts",
          s6.ready === false && s6.read === false && s6.afterRebuild === false && s6.n === 0
          && s6.note === "read NOT whole - no model: 1 square(s) whose chart could not be read"
          && !/clear/.test(s6.row) && s6.cls === "vv warn" && s6.tipNot
          && /^Nogo NOT established \(read NOT whole - no model: 1 square\(s\) whose chart could not be read\): with no model in force every route goes DIRECT and the guard does not assess - verify the path by eye\./.test(s6.banner)
          && ["slow", "hold"].includes(live.level) && /AIS contact/.test(String(live.ais))
          && f6.m == null && f6.sent.length === 0 && gl && gl.level === "off" && gl.prev === live.level && gl.ais_in_reach === 0
          && /no keep-out model/.test(gl.why) && am && /^no keep-out model, so the guard holds no contacts/.test(am.note),
          () => JSON.stringify({ live, s6, guard: [f6.level, f6.m, f6.sent], guard_level: gl && [gl.level, gl.prev, gl.why], ais: am && am.note }));
    const s6b = await notWhole({ partial: ["Depth_Area"], partial_named: ["Depth_Area"] }, "partialNamed");
    const s6c = await notWhole({ coverage_failed: ["enc_approach"] }, "coverageFailed");
    // (the server names a band's unknown coverage with its squares unread_failed where that band might reach (asv_console.py
    //  _enc_tile); given ALONE here, so the third condition is held by itself)
    check("6b. ... nor a read whose layer the model acts on did not ARRIVE (partialNamed): not ready, not after a rebuild, "
          + "the row and banner saying which layer",
          s6b.ready === false && s6b.read === false && s6b.afterRebuild === false
          && s6b.note === "read NOT whole - no model: Depth_Area did not arrive" && !/clear/.test(s6b.row) && s6b.cls === "vv warn"
          && /CHART INCOMPLETE: Depth_Area did not arrive/.test(s6b.banner),
          () => JSON.stringify(s6b));
    check("6c. ... nor a read with a band whose COVERAGE could not be read (coverageFailed): not ready, not after a rebuild",
          s6c.ready === false && s6c.read === false && s6c.afterRebuild === false
          && s6c.note === "read NOT whole - no model: the approach chart's coverage could not be read" && !/clear/.test(s6c.row)
          && /COVERAGE NOT READ/.test(s6c.banner),
          () => JSON.stringify(s6c));
    // ... while a read whose unread squares are only water NO chart covers (failed: false) is whole: the model is in force,
    // and the row carries the unread chip beside "clear", amber
    await clearRead(R, { unread: [sqOf(4000, 4000, 4500, 4500)] });
    const r6d = R.row();
    check("6d. ... while a WHOLE read whose unread squares are only water no chart covers is a model in force, the row "
          + "carrying ' · unread' beside clear, in amber",
          nogo.ready === true && nogo.read === true && r6d.text === "clear — none charted · floor 2.3 m · unread" && r6d.cls === "vv warn"
          && /Unread water: 1 area\(s\) of this box no chart at any scale covers/.test(r6d.title),
          () => JSON.stringify({ ready: nogo.ready, read: nogo.read, row: r6d.text, cls: r6d.cls }));
  }

  // ── 7a-7g. EVERY STAND-DOWN STAYS ONE: no model, and still none after a rebuild ────────────────────────────────────
  {
    // 7a. no answer, no earlier model
    resetNogo(); R.her(HER0); R.reply({ __none: "unanswered in 30 min" });
    sea.enc = { features: [SEA], band: "enc_coastal", minDepth: 2.3, unread: [], partialNamed: [], coverageFailed: [] };
    await R.refreshNogo({ lat: HER0.lat, lon: HER0.lon });
    const a7 = { ready: nogo.ready, read: nogo.read, failed: !!nogo.failed };
    R.rebuildNogo(); a7.after = nogo.ready; a7.row = R.row().text;
    check("7a. a read with NO ANSWER and no earlier model: no model, not read, the read marked failed - and a rebuild over "
          + "the features still in hand leaves it so",
          a7.ready === false && a7.read === false && a7.failed && a7.after === false && !/clear/.test(a7.row),
          () => JSON.stringify(a7));
    // 7b. the chart service's own failure: band null, unread_failed - after a clear read
    await clearRead(R);
    R.reply({ band: null, features: [], note: "ENC enc_coastal: Could not find service", unread_failed: [sqOf(-500, -500, 500, 500)] });
    await R.refreshNogo({ lat: HER0.lat, lon: HER0.lon });
    const b7 = { ready: nogo.ready, read: nogo.read, failed: !!nogo.failed, row: R.row().text };
    nogo.features = [SEA]; R.rebuildNogo(); b7.after = nogo.ready; b7.rowAfter = R.row(); b7.noteAfter = nogo.note;
    check("7b. after a clear read, the chart service's own failure (band null, a square unread_failed): no model, not read, "
          + "failed - and a rebuild over the earlier read's features leaves it so, its note saying there is no whole read "
          + "and why the chart could not be read",
          b7.ready === false && b7.read === false && b7.failed && b7.after === false
          && b7.row === "ENC enc_coastal: Could not find …" && b7.rowAfter.cls === "vv warn" && !/clear/.test(b7.rowAfter.text)
          && /The chart here could NOT be read/.test(b7.rowAfter.title)
          && b7.noteAfter === "no keep-out model: no whole read of this water · the chart over her could NOT be read (ENC enc_coastal: "
                              + "Could not find service); reading it again every 30 s while she has a position fix",
          () => JSON.stringify(b7));
    // 7c. no chart at all here (band null, nothing failed) - after a clear read
    await clearRead(R);
    R.reply({ band: null, features: [] });
    await R.refreshNogo({ lat: HER0.lat, lon: HER0.lon });
    const c7 = { ready: nogo.ready, read: nogo.read, failed: nogo.failed, row: R.row().text };
    nogo.features = [SEA]; R.rebuildNogo(); c7.after = nogo.ready; c7.rowAfter = R.row(); c7.noteAfter = nogo.note;
    check("7c. after a clear read, NO CHART here (band null): no model, not read, the row saying 'no ENC coverage' - and a "
          + "rebuild over the earlier read's features leaves it so: no whole read, routes DIRECT",
          c7.ready === false && c7.read === false && c7.failed === null && c7.after === false
          && c7.row === "no ENC coverage / offline" && c7.noteAfter === "no keep-out model: no whole read of this water"
          && c7.rowAfter.cls === "vv warn" && /no chart has been read for this water - so every route goes DIRECT/.test(c7.rowAfter.title),
          () => JSON.stringify(c7));
    // 7d. a read that THREW after a clear read, its features kept - and the tide moves 0.1 m: applyWaterOffset rebuilds
    await clearRead(R);
    const built = nogo.builtOffset;
    R.reply({ __throw: new Error("connection reset") });
    await R.refreshNogo({ lat: HER0.lat, lon: HER0.lon });
    const d7 = { ready: nogo.ready, read: nogo.read, failed: !!nogo.failed, kept: Array.isArray(nogo.features) && nogo.features.length };
    const bo = nogo.builtOffset;
    R.applyWaterOffset(built + 0.1);
    d7.rebuilt = nogo.builtOffset !== bo; d7.after = nogo.ready; d7.row = R.row(); d7.note = nogo.note;
    check("7d. after a clear read, a read that THREW: no model, not read, failed, its features kept - and the tide moving "
          + "0.1 m from the level it was built at (applyWaterOffset's rebuild) leaves it so, the failed read said",
          d7.ready === false && d7.read === false && d7.failed && d7.kept === 1 && d7.rebuilt === true && d7.after === false
          && d7.row.cls === "vv warn" && /The chart here could NOT be read/.test(d7.row.title)
          && /^no keep-out model: no whole read of this water · the chart over her could NOT be read \(chart read failed: Error: connection reset\)/.test(d7.note),
          () => JSON.stringify(d7));
    // 7e. no answer after a clear read, she OUTSIDE its box
    await clearRead(R);
    const out = at(0, 6000);
    R.her(out); R.reply({ __none: "the console could not be reached" });
    await R.refreshNogo({ lat: out.lat, lon: out.lon });
    const e7 = { ready: nogo.ready, read: nogo.read, failed: !!nogo.failed, row: R.row().text };
    R.rebuildNogo(); e7.after = nogo.ready;
    check("7e. after a clear read, a read with NO ANSWER while she is OUTSIDE its box: stood down - no model, not read, "
          + "failed - and a rebuild over the earlier read's features leaves it so",
          e7.ready === false && e7.read === false && e7.failed && e7.after === false && /^chart read failed/.test(e7.row),
          () => JSON.stringify(e7));
    // 7f. resetForNewArea and chartForSpawn: the model dropped; a rebuild in the window before the new read lands, over
    //     the old read's features still in sea.enc, does not put it back
    // each clears, then reads the new water; the rebuild is asked while that read is in flight - a tide tick or a toggle
    // meanwhile - over the old features still in sea.enc (modelFeatures falls back to them while nogo.features is null)
    await clearRead(R);
    let midR = null;
    R.reply({ __none: "unanswered in 30 min" });
    const resetP = R.resetForNewArea(at(0, 50000), "a new area");
    R.rebuildNogo(); midR = { ready: nogo.ready, read: nogo.read, feats: (sea.enc.features || []).length };
    await resetP;
    await clearRead(R);
    let midS = null;
    R.reply({ __none: "unanswered in 30 min" });
    const spawnP = R.chartForSpawn(at(0, 50000));
    R.rebuildNogo(); midS = { ready: nogo.ready, read: nogo.read, feats: (sea.enc.features || []).length };
    await spawnP;
    check("7f. resetForNewArea and chartForSpawn drop the model and its read: a rebuild before the new read lands - over "
          + "the earlier read's features, still in sea.enc - finds no model in force",
          midR.ready === false && midR.read === false && midR.feats === 1 && midS.ready === false && midS.read === false && midS.feats === 1,
          () => JSON.stringify({ midR, midS }));
    // 7g. a KEEP read (an Upload's plan read again) that finds no chart over an earlier read that was NOT whole: kept as it
    //     was - and it was no model, so it stays none after a rebuild
    await clearRead(R, { unread_failed: [sqOf(-1000, -1000, 1000, 1000)] });
    const g0 = { ready: nogo.ready, read: nogo.read };
    R.reply({ band: null, features: [] });
    const askK = { keep: true };
    await R.refreshNogo({ lat: HER0.lat, lon: HER0.lon }, nogo.bbox, askK);
    R.rebuildNogo();
    const g7 = { before: g0, ready: nogo.ready, read: nogo.read, failed: askK.failed };
    check("7g. a KEEP read that finds no chart, over an earlier read that was NOT whole: the earlier read kept as it was - "
          + "no model - and still none after a rebuild",
          g0.ready === false && g0.read === false && g7.ready === false && g7.read === false && /no ENC coverage/.test(String(g7.failed)),
          () => JSON.stringify(g7));
  }

  // ── 8. A RE-READ GIVEN UP INSIDE THE BOX KEEPS THE EMPTY MODEL; OUTSIDE IT, THE NEXT RETRY STANDS IT DOWN ─────────
  {
    await clearRead(R);
    let asks = 0, pend = [];
    const counted = (ll) => { asks++; R.her(ll); const p = R.refreshNogo(ll); pend.push(p); return p; };
    const inside = at(0, 3100);
    R.reply({ __none: "unanswered in 30 min" }); R.banners.length = 0;
    frames(inside, 1, counted); await Promise.all(pend); pend = [];
    const r8 = R.row(), b8 = said(R);
    const s8 = { asks, ready: nogo.ready, read: nogo.read, failed: nogo.failed && nogo.failed.why, row: r8.text, cls: r8.cls };
    frames(inside, 3, counted); await Promise.all(pend); pend = [];
    const waiting = asks;
    if (nogo.failed) nogo.failed.at -= R.NOGO_RETRY_MS + 1000;   // NOGO_RETRY_MS later (none set: 8 fails, it does not crash)
    frames(inside, 1, counted); await Promise.all(pend); pend = [];
    const retried = asks - waiting, stillIn = { ready: nogo.ready, failed: !!nogo.failed, row: R.row().text };
    check("8. a re-read with NO ANSWER while she is INSIDE the clear read's box keeps the empty model: in force, failed set, "
          + "the row amber with 'NOT re-read' and its sentence, the banner saying the earlier read's model is kept - and it is "
          + "asked again once NOGO_RETRY_MS has passed, not before",
          s8.asks === 1 && s8.ready === true && s8.read === true && /unanswered in 30 min/.test(s8.failed || "")
          && s8.row === "clear — none charted · floor 2.3 m · NOT re-read" && s8.cls === "vv warn"
          && /\n\nNOT re-read: the chart round her could NOT be read again \(the console gave no answer it could use to the chart read \(unanswered in 30 min\)\)\. This is the earlier read's model, kept while she is in the water it read/.test(r8.title)
          && !READ_NOT.test(r8.title)
          && b8.length === 1 && /The earlier read's model - it found nothing to keep out of - is kept \(she is in the water it read\), and it is read again every 30 s while she has a position fix\.$/.test(b8[0])
          && /: this is the earlier read's model, which found nothing to keep out of; reading it again every 30 s/.test(nogo.note)
          && waiting === 1 && retried === 1 && stillIn.ready === true && stillIn.failed,
          () => JSON.stringify({ s8, waiting, retried, stillIn, banner: b8, note: nogo.note }));
    // 8b. she leaves the box: the next retry stands it down
    const gone = at(0, 6000);
    if (nogo.failed) nogo.failed.at -= R.NOGO_RETRY_MS + 1000;
    frames(gone, 1, counted); await Promise.all(pend); pend = [];
    const r8b = R.row();
    const s8b = { asks: asks - waiting - retried, ready: nogo.ready, read: nogo.read, failed: !!nogo.failed, row: r8b.text, cls: r8b.cls };
    R.rebuildNogo(); s8b.after = nogo.ready;
    check("8b. ... she LEAVES the box: the next retry stands the empty model down - no model, not read, failed, the row on the "
          + "failed read in amber - and a rebuild leaves it so",
          s8b.asks === 1 && s8b.ready === false && s8b.read === false && s8b.failed && /^chart read failed/.test(s8b.row)
          && s8b.cls === "vv warn" && /The chart here could NOT be read, so NOTHING is routed/.test(r8b.title) && s8b.after === false,
          () => JSON.stringify(s8b));
  }

  // ── 9. THE LAUNCH LATCH ─────────────────────────────────────────────────────────────────────────────────────────────
  {
    await clearRead(R);
    R.setS({ run_seq: 0, status: { env_set_deg: 0, env_set_kn: 0 } }); R.her(HER0); R.sent.length = 0;
    R.maybeLatchBerth();
    const empty = { tried: R.latchTried(), sent: R.sent.length };
    await clearRead(R, { features: [SEA, PIER] });
    R.setS({ run_seq: 0, status: { env_set_deg: 0, env_set_kn: 0 } }); R.her(HER0);
    const zones9 = zonesOf(nogo.ko);
    R.maybeLatchBerth();
    check("9. maybeLatchBerth spends NO attempt on the empty model (nothing to stand down against) - and a later model with "
          + "a pier beside her still latches the berth",
          empty.tried === false && empty.sent === 0 && zones9 > 0 && R.latchTried() === true
          && R.sent.length === 1 && R.sent[0].p === "/api/cmd/berth",
          () => JSON.stringify({ empty, zones9, tried: R.latchTried(), sent: R.sent.map((s) => s.p) }));
    // 9b. WHO GAVE IT (2026-12-13, the plan of 2026-12-12): the latch is the launch grant's own order, sent by the console
    // on a state frame - "grant", and why: where she is, never the pier's name
    const i9 = R.sent.length === 1 ? R.sent[0].i : null;
    check("9b. ... and the latch says the launch grant gave it - she is alongside, at rest, at the start of the session",
          !!i9 && i9.src === "grant" && i9.why === "launch point: she is alongside, at rest, at the start of the session",
          () => JSON.stringify(i9));
  }

  // ── 10. EVERY ENFORCEMENT OFF ───────────────────────────────────────────────────────────────────────────────────────
  {
    await clearRead(R, { features: [SEA, PIER] });
    const zonesOn = zonesOf(nogo.ko);
    nogo.enf = { land: false, depth: false, haz: false, area: false, wreck: false, chan: false };
    R.rebuildNogo();
    const r10 = R.row();
    check("10. every enforcement switched OFF over a charted pier: still a model (the operator's choice, said), the row "
          + "'nothing enforced' in amber - never 'none charted' - its tip naming what is off",
          zonesOn > 0 && nogo.ready === true && zonesOf(nogo.ko) === 0 && /^nothing enforced · floor 2\.3 m/.test(r10.text)
          && !/none charted/.test(r10.text) && r10.cls === "vv warn"
          && /2 chart feature\(s\), none of them a keep-out at the 2\.3 m floor with Land \/ shore \/ docks, Water shallower than floor, Aids & hazards switched OFF: NOTHING of those classes is kept out of, by the operator's choice - which is NOT open water\./.test(r10.title)
          && / with Land \/ shore \/ docks, Water shallower than floor, Aids & hazards switched OFF · band coastal$/.test(nogo.note),
          () => JSON.stringify({ zonesOn, ready: nogo.ready, row: r10.text, cls: r10.cls, note: nogo.note }));
  }

  // ── 11. NO CHART IMAGE OVER AN EMPTY MODEL ──────────────────────────────────────────────────────────────────────────
  {
    await clearRead(R);
    R.banners.length = 0;
    const s0 = R.scans();
    const ok11 = await R.ensureNogoCovers([HER0, at(0, 1500)], null, { read: R.commandReads() });
    const empty = { scans: R.scans() - s0, banners: R.banners.filter((t) => /CHART IMAGE/.test(t)), note: R.ink().note, ok: ok11 };
    await clearRead(R, { features: [SEA, PIER] });
    const s1 = R.scans();
    await R.ensureNogoCovers([HER0, at(0, 1500)], null, { read: R.commandReads() });
    const pier = { scans: R.scans() - s1 };
    const goToCall = /await ensureNogoCovers\(\[from, target\], null, \{read: rd\}\);/.test(grab("planGoToLeg"));
    check("11. a Go-To over the empty model (its own ensureNogoCovers call) asks for NO chart-image tile, raises no "
          + "chart-image banner and writes nothing beside the row - while over a model with a pier the same call reads it",
          goToCall && empty.ok === true && empty.scans === 0 && empty.banners.length === 0 && empty.note === null && pier.scans === 1,
          () => JSON.stringify({ goToCall, empty, pier }));
  }

  // ── 12. DECISION 4: A MODEL THAT BUILT TO NOTHING FROM KEEP-OUTS IS NOT BELIEVED ────────────────────────────────────
  {
    // a land area the walkers cannot read: Esri JSON, rings with no GeoJSON `type` - classed a keep-out, building nothing
    const ESRI_LAND = { role: "land", cls: "Land_Area", oid: 3, props: {}, geometry: { rings: rect(-300, 200, 300, 600)[0] && [rect(-300, 200, 300, 600)[0]] } };
    await clearRead(R, { features: [SEA, ESRI_LAND] });
    const r12 = R.row(), b12 = said(R);
    const s12 = { ready: nogo.ready, read: nogo.read, n: zonesOf(nogo.ko), classed: nogo.ko.classed, note: nogo.note,
                  row: r12.text, cls: r12.cls, tipNot: READ_NOT.test(r12.title), banner: b12[0] || "" };
    check("12. a WHOLE read whose land area the model BUILT TO NOTHING (a format its walkers cannot read) is NOT believed: "
          + "not ready though the read was whole, the note and the row saying so in plain words, amber, the banner NOT established",
          s12.read === true && s12.n === 0 && s12.classed === 1 && s12.ready === false
          && s12.note === "NOT trusted: the model built no keep-out from 1 chart feature(s) that should be one"
          && s12.row === "NOT trusted: the model built no …" && s12.cls === "vv warn" && s12.tipNot
          && /^Nogo NOT established \(NOT trusted: the model built no keep-out from 1 chart feature\(s\) that should be one\)/.test(s12.banner),
          () => JSON.stringify(s12));
    nogo.enf = { ...ENF0, land: false };
    R.rebuildNogo();
    const r12b = R.row();
    check("12b. ... and the SAME extract with Land / shore / docks switched off IS a model: in force, the row 'nothing "
          + "enforced' in amber, the tip naming the class switched off",
          nogo.ready === true && nogo.ko.classed === 0 && r12b.text === "nothing enforced · floor 2.3 m" && r12b.cls === "vv warn"
          && /none of them a keep-out at the 2\.3 m floor with Land \/ shore \/ docks switched OFF: NOTHING of that class is kept out of/.test(r12b.title),
          () => JSON.stringify({ ready: nogo.ready, classed: nogo.ko.classed, row: r12b.text, cls: r12b.cls }));
    // 12c. EVERY class the builder makes a keep-out is COUNTED when it builds nothing - one feature at a time, each in a
    //      form the walkers cannot read - and the model over it is not believed; the deep water beside each is counted as nothing
    const esriRing = { rings: [rect(-300, 200, 300, 600)[0]] }, esriPath = { paths: [[LLc(-300, 300), LLc(300, 300)]] };
    const esriPt = { x: LLc(0, 400)[0], y: LLc(0, 400)[1] };
    const CLASSES = [
      ["land", { role: "land", cls: "Land_Area", geometry: esriRing }],
      ["dock", { role: "dock", cls: "Shoreline_Construction_area", geometry: esriRing }],
      ["hazard area", { role: "hazard_area", cls: "Obstruction_area", geometry: esriRing }],
      ["bridge", { role: "bridge", cls: "Bridge_area", geometry: esriRing }],
      ["shallow depth area", { role: "depth_area", cls: "Depth_Area", props: { DRVAL1: 0, DRVAL2: 1 }, geometry: esriRing }],
      ["unsurveyed area", { role: "unsurveyed", cls: "Unsurveyed_Area", geometry: esriRing }],
      ["restricted area (areas on)", { role: "restricted", cls: "Restricted_Area", geometry: esriRing }, { area: true }],
      ["shoreline", { role: "shore_line", cls: "Coastline", geometry: esriPath }],
      ["hazard point", { role: "hazard_point", cls: "Obstruction_point", geometry: esriPt }],
      ["land point", { role: "land_point", cls: "Land_Region_point", geometry: esriPt }],
      ["low bridge span", { role: "bridge_span", cls: "Bridge_line", props: { VERCLR: 1.0 }, geometry: esriPath }],
      ["channel buoy", { role: "chan_mark", cls: "Buoy_Lateral_point", props: { CATLAM: 1, OBJNAM: "1" }, geometry: esriPt }],
    ];
    const rows = [];
    for (const [label, f, enf] of CLASSES) {
      await clearRead(R, { features: [SEA, { oid: ++oid, props: {}, ...f }] });
      if (enf) { nogo.enf = { ...ENF0, ...enf }; R.rebuildNogo(); }
      rows.push({ label, classed: nogo.ko.classed, n: zonesOf(nogo.ko), ready: nogo.ready, read: nogo.read,
                  said: /^NOT trusted: the model built no keep-out from 1 chart feature/.test(nogo.note) });
    }
    check("12c. EVERY class the builder makes a keep-out - land, dock, hazard area, bridge, shallow depth, unsurveyed, a "
          + "restricted area with areas on, shoreline, hazard point, land point, a low bridge span, a channel buoy - is "
          + "COUNTED when it builds nothing, and the model over it is not believed",
          rows.length === 12 && rows.every((r) => r.classed === 1 && r.n === 0 && r.read === true && r.ready === false && r.said),
          () => rows.filter((r) => !(r.classed === 1 && r.n === 0 && r.ready === false && r.said))
                    .map((r) => r.label + ": classed " + r.classed + ", n " + r.n + ", ready " + r.ready).join("; ") || "all 12 counted");
    // 12d. a builder that gives NO count is not believed either: what cannot be known is not clear
    await clearRead(R);
    R.useBuilder((...a) => { const ko = CH.buildKeepouts(...a); delete ko.classed; return ko; });
    R.rebuildNogo();
    const s12d = { ready: nogo.ready, read: nogo.read, note: nogo.note };
    R.useBuilder(null);
    R.rebuildNogo();
    s12d.restored = nogo.ready;
    check("12d. a builder that gives NO count is not believed: over the same whole read of open water the model is not in "
          + "force, its note saying it could not say how many features should be one - and the real builder's count puts it back",
          s12d.read === true && s12d.ready === false
          && s12d.note === "NOT trusted: the model built no keep-out from the chart, and could not say how many features should be one"
          && s12d.restored === true,
          () => JSON.stringify(s12d));
  }

  // ── 13. THE RECORD: client:model carries the read and the features it was built from ────────────────────────────────
  {
    await clearRead(R);
    const m1 = lastOf(R.posts, "model");
    await clearRead(R, { unread_failed: [sqOf(-1000, -1000, 1000, 1000)] });
    const m2 = lastOf(R.posts, "model");
    check("13. client:model says what a replay must know of an empty model: in force and read whole, built from 1 chart "
          + "feature, zero keep-outs - and a read not whole posts not ready, not read",
          m1 && m1.ready === true && m1.read === true && m1.n_features === 1 && m1.n_polys === 0 && m1.n_lines === 0 && m1.n_points === 0
          && m2 && m2.ready === false && m2.read === false && m2.n_features === 1,
          () => JSON.stringify({ m1: m1 && [m1.ready, m1.read, m1.n_features, m1.n_polys], m2: m2 && [m2.ready, m2.read, m2.n_features] }));
    // 13b-13c. ... and the record is POSTED when only those change: a re-read landing over the model (no stand-down
    // between) that differs in nothing else the record keys on - the same pier, a band's coverage now unknown, so in
    // force by its zone and not read whole; then open water read with one more deep area beside the first
    await clearRead(R, { features: [SEA, PIER] });
    const n0 = R.posts.filter((p) => p.kind === "model").length;
    R.reply(answer({ features: [SEA, PIER], coverage_failed: ["enc_approach"] }));
    await R.refreshNogo({ lat: HER0.lat, lon: HER0.lon });
    const m3 = lastOf(R.posts, "model"), n1 = R.posts.filter((p) => p.kind === "model").length;
    const SEA2 = { ...SEA, oid: 9, props: { DRVAL1: 30, DRVAL2: 50 }, geometry: { type: "Polygon", coordinates: rect(-100, -100, 100, 100) } };
    await clearRead(R);
    R.reply(answer({ features: [SEA, SEA2] }));
    await R.refreshNogo({ lat: HER0.lat, lon: HER0.lon });
    const m4 = lastOf(R.posts, "model");
    check("13b. ... and it is POSTED when only the read changes (the same pier, a band's coverage now unknown: in force by "
          + "its zone, not read whole) and when only the feature count does (open water read with one more deep area)",
          n1 === n0 + 1 && m3 && m3.ready === true && m3.read === false && m3.n_polys === 1
          && m4 && m4.ready === true && m4.read === true && m4.n_features === 2 && m4.n_polys === 0,
          () => JSON.stringify({ posted: n1 - n0, m3: m3 && [m3.ready, m3.read, m3.n_polys], m4: m4 && [m4.ready, m4.read, m4.n_features] }));
  }

  // ── 14. GUARD OFF, SAID WHILE SHE RUNS (G3) ─────────────────────────────────────────────────────────────────────────
  // The page's own guardOffSay and alertCardTidy over the ALERTS card's six surfaces and its "Nothing standing" line;
  // supervising(), the run, the clearance and the fix are the world's, the history a spy. The no-model words are the
  // REAL note: the read with a failed square, read by the page's own refreshNogo above.
  {
    const offWorld = (ng) => {
      const els = {}, writes = { text: 0 }, hist = [], errs = [], env = { sup: true };
      const fakeEl = (id) => { let t = ""; return { id, style: {}, get textContent() { return t; },
                                                     set textContent(v) { writes.text++; t = String(v); } }; };
      const $ = (s) => els[s] || (els[s] = fakeEl(s));
      ["#guardBar", "#guardOffBar", "#lockBar", "#recBar", "#encbanner", "#note"].forEach((s) => { $(s).style.display = "none"; });
      $("#alertNone").style.display = "";
      // eslint-disable-next-line no-new-func
      const W = new Function("$", "nogo", "env", "hist", "console", `"use strict";
        const supervising = () => env.sup;
        const recordAction = (kind, label) => { hist.push([kind, label]); };
        let S = { run: "idle" }, clearance = { m: null }, asv = null;
        ${decl(/^const GUARD_OFF_PREFIX = [^\n]*;/m)}
        ${decl(/^let guardOffSaid = [^\n]*;/m)}
        ${grab("alertCardTidy")}
        ${grab("guardOffSay")}
        return { guardOffSay, set: { S: (v) => { S = v; }, clearance: (v) => { clearance = v; }, asv: (v) => { asv = v; } } };`)(
        $, ng, env, hist, { error: (...a) => { errs.push(a.map(String).join(" ")); } });
      const frame = (run, c, her) => { W.set.S({ run }); W.set.clearance(c); W.set.asv(her === undefined ? HER0 : her); W.guardOffSay(); };
      const bar = () => ({ text: els["#guardOffBar"].textContent, shown: els["#guardOffBar"].style.display,
                           none: els["#alertNone"].style.display });
      return { frame, bar, hist, errs, env, writes };
    };
    const OFF_C = { m: null, koFrame: F, level: "clear" };          // the clearance once the model has gone: no measure
    const LIVE_C = { m: 400, koFrame: F, level: "clear" };          // the ladder's frame over a model in force
    const TAIL = " · shore, depth and other vessels are NOT being watched on this run: keep the lookout yourself";

    await clearRead(R, { unread_failed: [sqOf(-1000, -1000, 1000, 1000)] });   // her square failed: no model (6)
    const O = offWorld(nogo);
    O.frame("running", OFF_C);
    const b14 = O.bar(), h14 = O.hist.slice(), w14 = O.writes.text;
    check("14. a RUN in progress with the guard OFF (the read with a failed square: no model in force): the ALERTS card "
          + "says GUARD OFF, standing - why, in the Nogo note's own words, and that shore, depth and other vessels are not "
          + "being watched - 'Nothing standing' goes, and it goes into the history ONCE, as a banner, in the same words",
          nogo.ready === false && b14.shown === "block" && b14.none === "none"
          && b14.text === "GUARD OFF — no keep-out model (read NOT whole - no model: 1 square(s) whose chart could not be read)" + TAIL
          && h14.length === 1 && h14[0][0] === "banner" && h14[0][1] === b14.text && w14 === 1 && O.errs.length === 0,
          () => JSON.stringify({ ready: nogo.ready, bar: b14, hist: h14, writes: w14, errs: O.errs }));
    O.frame("running", OFF_C); O.frame("running", OFF_C); O.frame("paused", OFF_C);
    const b14b = O.bar();
    check("14b. ... on the frames after it - and with the run PAUSED, which is still the run (the console counts guard_s "
          + "through a pause) - it stands, its words NOT written again and nothing more in the history: the card is "
          + "mirrored to the controls window whenever it changes",
          b14b.shown === "block" && b14b.text === b14.text && O.writes.text === 1 && O.hist.length === 1,
          () => JSON.stringify({ bar: b14b, writes: O.writes.text, hist: O.hist.length }));
    O.frame("idle", OFF_C);
    const b14c = O.bar(), hEnd = O.hist.length;
    O.frame("running", OFF_C);
    const b14c2 = O.bar(), hAgain = O.hist.slice(hEnd);
    check("14c. the run ENDS: the bar goes and 'Nothing standing' is back - nothing in the history for it; the next run "
          + "with the guard still off is a NEW episode: up again, into the history again, once",
          b14c.shown === "none" && b14c.text === "" && b14c.none === "" && hEnd === 1
          && b14c2.shown === "block" && hAgain.length === 1 && hAgain[0][1] === b14.text,
          () => JSON.stringify({ ended: b14c, history: hEnd, again: b14c2.shown, newEntries: hAgain }));
    const Oi = offWorld(nogo);
    Oi.frame("idle", OFF_C); Oi.frame("idle", OFF_C, null);
    const b14d = Oi.bar();
    check("14d. the guard off with NO run (idle - she is at rest, commanded nowhere): nothing - no bar, no history, the "
          + "words never written",
          b14d.shown === "none" && b14d.text === "" && b14d.none === "" && Oi.hist.length === 0 && Oi.writes.text === 0,
          () => JSON.stringify({ bar: b14d, hist: Oi.hist, writes: Oi.writes.text }));
    const Ov = offWorld(nogo);
    Ov.env.sup = false;
    Ov.frame("running", OFF_C); Ov.frame("paused", OFF_C);
    const b14e = Ov.bar();
    check("14e. a tab NOT in charge (view-only - the read-only port's page never supervises): nothing, though she runs "
          + "with the guard off - its ladder acts on nothing",
          b14e.shown === "none" && b14e.text === "" && Ov.hist.length === 0,
          () => JSON.stringify({ bar: b14e, hist: Ov.hist }));

    // over a model in force (the open water read whole): the ladder's frame is live, and the guard is ON
    await clearRead(R);
    const Ol = offWorld(nogo);
    Ol.frame("running", LIVE_C);
    const b14f = Ol.bar();
    const Ow = offWorld({ ready: false, busy: false, note: "no keep-out model: no whole read of this water" });
    Ow.frame("running", OFF_C);
    const wentUp = Ow.bar().shown;
    Ow.frame("running", LIVE_C);    // (the stub's `ready` is false: the rule reads it, so the next frame stays OFF ...)
    const staleLive = Ow.bar().shown;
    const Ox = offWorld({ ready: true, busy: false, note: "no keep-out: 1 chart feature(s) read" });
    Ox.frame("running", OFF_C, null); Ox.frame("running", LIVE_C);
    const b14f2 = Ox.bar();
    check("14f. the guard ON over a model in force - clear, running - shows nothing; and the level LEAVING 'off' takes "
          + "the bar down on that frame; a frame whose clearance still reads a measure from before the model went is "
          + "OFF (logGuardLevel's rule asks the model too)",
          nogo.ready === true && b14f.shown === "none" && Ol.hist.length === 0
          && wentUp === "block" && staleLive === "block" && b14f2.shown === "none" && b14f2.none === "" && Ox.hist.length === 1,
          () => JSON.stringify({ ready: nogo.ready, live: b14f, wentUp, staleLive, left: b14f2, hist: Ox.hist.length }));

    // the reason, each in its words
    const reason = (ng, c, her) => { const o = offWorld(ng); o.frame("running", c, her); return o.bar().text; };
    const r1 = reason({ ready: false, busy: false, note: "no keep-out model: no whole read of this water" }, OFF_C);
    const r2 = reason({ ready: false, busy: true, note: "nogo not loaded" }, OFF_C);
    const r3 = reason({ ready: true, busy: false, note: "x" }, OFF_C, null);
    const r4 = reason({ ready: true, busy: false, note: "x" }, { m: 120, koFrame: null, level: "clear" });
    check("14g. the REASON, in plain words: the Nogo note without saying 'no keep-out model' twice; 'the chart is being "
          + "read now' while it is; 'no position fix'; and 'the guard has not assessed her yet' before the ladder's first "
          + "frame - each with what is not being watched",
          r1 === "GUARD OFF — no keep-out model (no whole read of this water)" + TAIL
          && r2 === "GUARD OFF — no keep-out model (nogo not loaded; the chart is being read now)" + TAIL
          && r3 === "GUARD OFF — no position fix" + TAIL
          && r4 === "GUARD OFF — the guard has not assessed her yet" + TAIL,
          () => JSON.stringify([r1, r2, r3, r4]));

    // the wiring: onState asks it on every frame, OUTSIDE the position block (a frame with no fix still ends a run); the
    // bar is in the ALERTS card beside the guard's own, hidden until shown
    const onS = grab("onState");
    const posAt = onS.indexOf("if(st.lat_deg!=null && st.lon_deg!=null){\n    asv = ");
    let posEnd = -1;
    if (posAt >= 0) { let k = onS.indexOf("{", posAt), dp = 0;
      for (; k < onS.length; k++) { const ch = onS[k]; if (ch === "{") dp++; else if (ch === "}") { dp--; if (!dp) break; } } posEnd = k; }
    const callAt = onS.indexOf('if(typeof guardOffSay === "function") guardOffSay();');
    const card = H.slice(H.indexOf('<div class="vbody" id="alertBody">'), H.indexOf('<div class="alertnone" id="alertNone">'));
    check("14h. WIRED: onState asks guardOffSay behind a typeof guard on every frame, after the position block (a frame "
          + "with no fix still ends a run); the bar sits in the ALERTS card right after the guard's own, styled hidden "
          + "until shown, and once in the page",
          posAt > 0 && posEnd > posAt && callAt > posEnd && (onS.match(/guardOffSay\(\)/g) || []).length === 1
          && /<\/div>\s*<\/div>\s*<!--[^]*?-->\s*<div class="guardoff" id="guardOffBar"><\/div>\s*<!-- THE LOCK TRANSIT/.test(card)
          && card.indexOf('id="guardBar"') >= 0 && card.indexOf('id="guardBar"') < card.indexOf('id="guardOffBar"')
          && (H.match(/id="guardOffBar"/g) || []).length === 1 && /\.guardoff\{[^}]*display:none;\}/.test(H),
          () => JSON.stringify({ posAt, posEnd, callAt, inCard: card.indexOf('id="guardOffBar"') }));
  }

  finished = true;
  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
