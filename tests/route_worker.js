// tests/route_worker.js - THE ROUTE SEARCH OFF THE PAGE'S THREAD (2026-10-12) gives the page's own answer.
//
// Andy: "move the route planner into a worker". A Go-To up the Piscataqua held his supervising page's thread 11 s, then
// 17.8 s: the clearance guard, the readouts and supervision's report all stopped, a second chart tab took the post, and
// the Go-To was refused. The page now hands each command's search to static/js/route_worker.js (route_job.js: passage.js's
// own planNogoRoute / routePlan / holdTarget and passageHoldTarget) through planOffThread, and waits with its
// thread free.
//
// A WORKER THAT PLANS ON A DIFFERENT WORLD FROM THE PAGE'S IS A SECOND PLANNER, and nothing on the chart would show it.
// So this suite drives the PAGE'S OWN planOffThread (lifted from static/asv.html) against the REAL route_worker.js, run in
// a Node worker thread - a separate set of module instances, and the same structured clone a browser's postMessage
// makes - and asserts every answer is the page's own, FIELD FOR FIELD, against the same search run directly on this
// thread: a Go-To up a buoyed river round an island and a shoal, one held off a target on the island, an Upload with a
// later survey's transit, a drawn transit's hold point and route, a hold refused, the way round a contact (its own
// model), the vessels not under way, and a passage section's model at another water. Then that the model goes over
// ONCE; that the page's thread is FREE while the worker searches (and is not on its own thread - the control); every
// way the worker can fail falls back to the page's own search; and a Stop pressed while a plan is searched withdraws it.
// And (9f, 2026-11-15) a search on a WORLD of its own - a passage's end - tells its `here` when it was given up at the
// search's limit, and nothing for a worker gone for good or a search refused: the first is asked again, the others not.
//
//   node tests/route_worker.js      # exit 0 = pass, 1 = fail   (stdlib Node, 18+)
//
// PROVEN BY MUTATION, 2026-12-06 (the planner follow-ups; Andy, 2026-12-06: "Fix the planner follow-ups") - 9 mutations
// RUN against this suite, each one change in a scratch clone of the tree with this suite run there as the hook runs it;
// 9 caught here, none by a throw alone:
//   * planOffThread stamps no askedAt on the read it sends and hands its fallback (judged by the clock where it runs) -> 5b, 5c
//   * passageKo ignores askedAt (judges every read by its own clock)                 -> 5b, 5c
//   * the fallback after a worker that failed plans with the slot and clock as they are then -> 5c
//   * the fallback with no worker at all plans with the slot and clock as they are then -> 5c
//   * the fallback leaves the asked read in the slot (the slot not put back after its search) -> 5c
//   * the worker is sent the slot's read without the time it was asked               -> 5b
//   * holdRoute hands ropts to routePlan raw (the survey's model a reference)        -> 7g
//   * check 5's barge written as before (nav_status / width: a vessel stopped, 40 x 7 m assumed) -> 5, 5b, 5c
//   * passageAisStale judges by the clock where the search runs, not the ask         -> 5b, 5c
//
// AND CHECK 13's STAND-DOWNS, HELD AS A RULE (2026-12-07). 13 read "exactly 8 stand-downs" from 2026-11-16 and failed on
// master from 2026-12-04, when the approach's read brought its reads and its plan their own (15 now, none dropped). 22
// sidecar mutations of the page RUN through ASV_HTML, each one change, this suite and tests/supervisor_page.js run as
// the hook runs them; 18 caught here by 13's own conditions, none by a throw:
//   * no stand-down after the command's own points read again, the open water's read, the first vessels read, the first
//     plan, a widening read that failed, the plan's own water read again after a widening, the vessels read again along
//     the refused route, the plan made again, the read out to the approach's end, the plan's own water read again after
//     it, or the vessels read again out to it (11 mutants)                                   -> 13
//   * no stand-down before the first await                                                   -> 13
//   * the open water's stand-down moved before its read (the count unchanged)               -> 13
//   * a read added with no stand-down after it (the count unchanged)                        -> 13
//   * the first plan unawaited                                                               -> 12, 13 (and 9c there)
//   * the plan made again unawaited; planHere's stamp not made when its search throws       -> 13 (and 9c there)
//   * planHere with no busy report                                                           -> 5c, 9, 9d, 13 (and 9c)
//   Not caught by 13: a busy report put back in planInsideChart (this suite stops at 12, whose world has no
//   supervisorBusy - a throw; 9c there catches it), the approach's plan made again unawaited (9c's alone), and two the
//   rule allows - no stand-down after the approach's plan made again (the one before the return asks next, with a banner
//   taken down and a log line between) and none before the return (every await asks its own). Two controls stay green:
//   a stand-down ADDED after a paint wait - the count went red on that - and a comment naming plan() and await plan().
//
// AND 13's STAND-DOWNS AT THE AWAIT'S OWN LEVEL (2026-12-08). The widening read's stand-down stood in its failure branch
// alone, and 13, reading text, counted it; it now counts a stand-down only at the await's own brace depth or shallower.
// 6 sidecar mutations RUN (ASV_HTML), each one change, this suite and tests/chart_box.js run on each, 6 of 6 caught by 13:
//   * the wide read's stand-down back in its failure branch alone (the page before)       -> 13, and chart_box.js 10o
//   * no stand-down after the wide read at all; or one asked there and not returned        -> 13, and chart_box.js 10o
//   * the open water's stand-down in a branch (if(!rd.late))                               -> 13 alone
//   * the first plan's stand-down in a branch (if(p))                                      -> 13 alone
//   * the first stand-down, before any await, in a branch (if(rd))                         -> 13 alone (askedFirst)
//   The last three passed the rule as it was: the text was there. Two controls stay green - a stand-down ADDED in a
//   branch after the approach's read, its own kept; and the open water's read in a block of its own, its stand-down
//   after the block. (A third, a brace in a string, could not be run: grab, here and in chart_box.js, counts braces raw
//   and ran on past the function's end - both suites stopped at limit.py's 600 s bound.)

// --- crash guard: a throw outside a check() must still REPORT ------------------------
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
const { pathToFileURL } = require("url");
const { Worker: NodeWorker } = require("worker_threads");

const APP = process.env.ASV_APP || path.join(__dirname, "..");
const ASV_HTML = process.env.ASV_HTML || path.join(APP, "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const JS = (f) => path.join(APP, "static", "js", f);
const { V, nogo, sea } = require(JS("state.js"));
const { planeFrame } = require(JS("geodesy.js"));
const { buildKeepouts } = require(JS("chart.js"));
const P = require(JS("passage.js"));
const { koCount, packKo, unpackKo } = require(JS("route_job.js"));
const { bbOf } = require(JS("geometry.js"));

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
function decl(re) {
  const m = H.match(re);
  if (!m) throw new Error("test setup: declaration " + re + " not found (renamed?)");
  return m[0];
}
// The first difference between two answers, by path - or null. Exact: Object.is on every number, so a -0 or a NaN that
// came back different is a difference; a Set and a Map compared by their contents in order.
function diff(a, b, at = "") {
  if (Object.is(a, b)) return null;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return at + ": " + String(a) + " vs " + String(b);
  if (Array.isArray(a) !== Array.isArray(b)) return at + ": array vs not";
  if (a instanceof Set || a instanceof Map) return diff([...a], [...b], at + "<" + a.constructor.name + ">");
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length || ka.some((k) => !Object.prototype.hasOwnProperty.call(b, k)))
    return at + ": keys " + ka.join(",") + " vs " + kb.join(",");
  for (const k of ka) { const d = diff(a[k], b[k], at + "." + k); if (d) return d; }
  return null;
}

// ── THE WORLD: a buoyed river between two banks, an island in it, a point narrowing it, a shoal and two rocks in the
// harbor below, built through the console's own buildKeepouts as a DriX (3.15 m floor, 5 m buffer). ──────────────────
const F = planeFrame({ lat: 43.07, lon: -70.73 });
const LL = (e, n) => { const q = F.fromEN(e, n); return { lat: q.lat, lon: q.lon }; };
const ring = (pts) => pts.map(([e, n]) => { const q = LL(e, n); return [q.lon, q.lat]; });
const poly = (role, cls, pts, props = {}) => ({ role, cls, props, geometry: { type: "Polygon", coordinates: [ring([...pts, pts[0]])] } });
const pt = (role, cls, e, n, props = {}) => { const q = LL(e, n); return { role, cls, props, geometry: { type: "Point", coordinates: [q.lon, q.lat] } }; };
const FEATS = [
  poly("land", "Land_Area", [[-3000, -400], [-150, -400], [-150, 3500], [-3000, 3500]]),
  poly("land", "Land_Area", [[150, -400], [3000, -400], [3000, 3500], [150, 3500]]),
  poly("land", "Land_Area", [[-40, 800], [40, 800], [40, 1100], [-40, 1100]]),                // the island
  poly("land", "Land_Area", [[150, 1800], [-60, 1850], [-60, 1950], [150, 2000]]),            // the point
  poly("depth_area", "Depth_Area", [[-600, -1400], [300, -1400], [300, -1000], [-600, -1000]], { DRVAL1: 1.0, DRVAL2: 2.0 }),
  pt("hazard_point", "Underwater_Awash_Rock_point", 400, -800),
  pt("hazard_point", "Underwater_Awash_Rock_point", -300, -700),
  poly("fairway", "Fairway_area", [[-100, -400], [100, -400], [100, 3400], [-100, 3400]]),
];
{ let num = 1;
  for (const n of [-300, 300, 1500, 2400, 3000]) {
    FEATS.push(pt("chan_mark", "Buoy_Lateral_point", -90, n, { CATLAM: 1, OBJNAM: "Test River Buoy " + (num++) }));
    FEATS.push(pt("chan_mark", "Buoy_Lateral_point", 90, n, { CATLAM: 2, OBJNAM: "Test River Buoy " + (num++) }));
  } }
V.NOGO_MIN_DEPTH_M = 3.15; V.NOGO_BUFFER_M = 5; V.OPER_MIN_DEPTH_M = 0;
const ENF = { land: true, depth: true, haz: true, area: false, wreck: true, chan: true };
const build = (tide) => { const was = sea.waterOffset; sea.waterOffset = tide || 0;
  try { return buildKeepouts(F, ENF, { min: 3.15, max: 0 }, FEATS); } finally { sea.waterOffset = was; } };
const KO = build(0);
const SW = LL(-3000, -3000), NE = LL(3000, 3600);
function chart(ko) {
  Object.assign(nogo, { ready: true, frame: F, ko, buffer: 5, bbox: { W: SW.lon, S: SW.lat, E: NE.lon, N: NE.lat }, unread: null, ais: null });
  sea.laneUsed = false; sea.lanePartial = false;
}
chart(KO);

// ── THE PAGE: its own planOffThread and the plumbing beside it, over a Worker that is the REAL route_worker.js in a Node
// worker thread (a `self` for it to answer through). Everything the page passes is copied across exactly as a
// browser's postMessage copies it. ─────────────────────────────────────────────────────────────────────────────────
// (`skewMs`, 5b: the worker's clock that far on from the page's - a search that waited that long in its queue)
const BOOT = (file, skewMs) => `
  const { parentPort } = require("worker_threads");
  globalThis.self = { postMessage: (d) => parentPort.postMessage(d) };
  ${skewMs ? "{ const realNow = Date.now; Date.now = () => realNow() + " + (+skewMs) + "; }" : ""}
  import(${JSON.stringify(pathToFileURL(file).href)}).then(
    () => parentPort.on("message", (d) => self.onmessage({ data: d })),
    (e) => { throw e; });`;
function makeWorkerClass(rec) {
  return class PageWorker {
    constructor(url, opts) {
      rec.made.push({ url, type: opts && opts.type });
      const file = url === "/static/js/route_worker.js" && !rec.broken ? JS("route_worker.js") : path.join(APP, "no-such-worker.js");
      this.w = new NodeWorker(BOOT(file, rec.skewMs), { eval: true });
      this.w.on("message", (d) => this.onmessage && this.onmessage({ data: d }));
      this.w.on("error", (e) => this.onerror && this.onerror({ message: e.message }));
      this.w.unref();
    }
    // (what each model was BEFORE the post - its count, and the very array it went in - since a transferred buffer is
    // emptied by the post: 7c reads that it was)
    postMessage(m, t) {
      rec.posted.push({ ...m, models: (m.models || []).map((x) => ({ id: x.id, packed: !!x.packed, xy: x.packed && x.packed.xy,
        bytes: x.packed ? x.packed.xy.byteLength : 0, n: koCount(x.packed ? unpackKo(x.packed) : x.ko) })),
        transfer: (t || []).length });
      this.w.postMessage(m, t);
    }
    terminate() { rec.terminated++; this.w.terminate(); }
  };
}
function makePage(opt = {}) {
  const rec = { made: [], posted: [], terminated: 0, logs: [], busy: 0, banners: [], broken: !!opt.brokenWorker,
                skewMs: opt.skewMs || 0, onBusy: null };
  const Worker = opt.noWorker ? undefined : makeWorkerClass(rec);
  let timeoutDecl = decl(/^const ROUTE_WORKER_TIMEOUT_MS = [^;]*;/m);
  if (opt.timeoutMs != null) timeoutDecl = "const ROUTE_WORKER_TIMEOUT_MS = " + opt.timeoutMs + ";";
  const body = [
    "\"use strict\";",
    "let supPlanEnd = 0;",
    // (`rec.onBusy`, 5c: what changes between the search asked and the search run here - the clock, the read in the slot)
    "const supervisorBusy = async () => { rec.busy++; if (rec.onBusy) rec.onBusy(); };",
    "const logClient = (kind, data) => rec.logs.push({kind, data});",
    "const showBanner = (m) => rec.banners.push(m);",
    timeoutDecl,
    decl(/^const ROUTE_WORKER_OFF = [^;]*;/m),
    decl(/^const routeLanes = [\s\S]*?;\n/m),
    decl(/^const routeKoIds = [^;]*;/m),
    decl(/^let routeKoSeq = [^;]*;/m),
    decl(/^let routeStopGen = [^;]*;/m),
    ["routeKoId", "routeWorkerOf", "routeWorkerLost", "planHere", "planOffThread", "routeStopPressed"].map(grab).join("\n"),
    "return { planOffThread, routeStopPressed, routeLanes, planEnd: () => supPlanEnd };",
  ].join("\n");
  // eslint-disable-next-line no-new-func
  const page = new Function("V", "nogo", "sea", "routeKoCount", "routePackKo", "Worker", "location", "rec", body)(
    V, nogo, sea, koCount, packKo, Worker, { search: opt.search || "" }, rec);
  page.rec = rec;
  page.close = () => { for (const L of Object.values(page.routeLanes)) if (L.w) { try { L.w.terminate(); } catch (e) {} } };
  return page;
}

// The searches, as the page's callers build them (doGoTo, doUpload, doTransit, resumeFromHere, sailSend).
const O = { holdR: 20, setMs: 0, setDeg: 0 };
const goto = (from, to, o) => ({ op: "nogo", args: { from, to, opts: o } });

(async () => {
  console.log("The route search in a worker gives the page's own answer:");
  const page = makePage();
  // (a search the worker could not answer would be answered by `here` - the very search compared against - so each is
  // asked with a fallback that SAYS it ran, and a check passes only on the worker's own answer: `fb` false)
  const ask = async (job, here, adopt) => {
    const before = { lu: sea.laneUsed, lp: sea.lanePartial };
    let fb = false;
    const w = await page.planOffThread(job, () => { fb = true; return here(); }, adopt);
    const flags = { laneUsed: sea.laneUsed, lanePartial: sea.lanePartial };
    sea.laneUsed = before.lu; sea.lanePartial = before.lp;
    const d = here();                                  // the same search, here, directly
    return { w, d, fb, flags, dflags: { laneUsed: sea.laneUsed, lanePartial: sea.lanePartial } };
  };

  // 1. A Go-To up the river: round the shoal, through the channel, past the island and the point.
  const from = LL(0, -2200), up = LL(0, 3200), o1 = { ...O, standoffM: 12 };
  const g = await ask(goto(from, up, o1), () => P.planNogoRoute(from, up, o1));
  const fellBack1 = page.rec.logs.filter((l) => l.kind === "route_worker" && !l.data.ok).length;
  check("1. A GO-TO UP THE RIVER: the worker's answer is the page's own, field for field - the route, the lane, the marks, "
        + "the standoff, the hold disc - and so are the lane flags it leaves (sea.laneUsed / lanePartial); and it is a real "
        + "search (routed, laned, dozens of points), answered by the worker and not by the fallback",
        () => !g.fb && !diff(g.w, g.d) && !diff(g.flags, g.dflags) && g.d.routed && g.d.lane && g.d.route.length > 20
              && fellBack1 === 0 && page.rec.busy === 0 && page.rec.made.length === 1,
        () => (diff(g.w, g.d) || "identical") + "; flags " + JSON.stringify(g.flags) + " vs " + JSON.stringify(g.dflags)
              + "; " + g.d.route.length + " points, lane " + g.d.lane + "; fell back " + fellBack1 + ", busy " + page.rec.busy);

  // 1b. Held off a target on the island.
  const isle = LL(0, 950);
  const h = await ask(goto(from, isle, o1), () => P.planNogoRoute(from, isle, o1));
  check("1b. ... and a Go-To to a point ON THE ISLAND is held off it in the worker exactly as here: the same hold point, "
        + "the same `heldOff` (how far, and why), the same route to it",
        () => !h.fb && !diff(h.w, h.d) && h.d.heldOff && h.d.heldOff.m > 0 && h.d.route.length > 5,
        () => (diff(h.w, h.d) || "identical") + "; held off " + (h.d.heldOff && h.d.heldOff.m) + " m (" + (h.d.heldOff && h.d.heldOff.kind) + ")");

  // 2. An Upload: survey lines across the harbor, then a later survey up the river - its leg in a transit (transitAt).
  const wps = [LL(-1200, -2300), LL(1200, -2300), LL(1200, -1800), LL(-1200, -1800), LL(0, 500), LL(0, 700)];
  const start = LL(0, -2600), at = new Set([4]);
  const u = await ask({ op: "route", args: { start, wps, keepRightAll: false, standoffM: 12, transitAt: at } },
                      () => P.routePlan(start, wps, false, 12, at));
  check("2. AN UPLOAD (doUpload's routePlan, a later survey's leg in a transit by `transitAt` - a Set, copied as one): the "
        + "worker's plan is the page's own, and every leg was routed (the leg into the river round the shoal)",
        () => !u.fb && !diff(u.w, u.d) && !diff(u.flags, u.dflags) && u.d.unroutable.length === 0 && u.d.route.length > wps.length + 5,
        () => (diff(u.w, u.d) || "identical") + "; " + u.d.route.length + " points for " + wps.length + " waypoints");

  // 3. A drawn transit: its last point on the island, held off, and routed to (doTransit's closure, as one search).
  let htW = null;
  const via = [LL(0, -500)], o3 = { ...O };
  // (the page's closure, as it reads since 2026-12-06: passageHoldTarget - with no read of the vessels, holdTarget's own)
  const hereT = () => { const ht = P.passageHoldTarget(isle, o3); if (ht.error) return { ht, plan: null };
                        return { ht, plan: P.routePlan(from, [...via, ht.to], true, 12) }; };
  const tW = await page.planOffThread({ op: "holdRoute", args: { target: isle, holdOpts: o3, start: from, via, keepRightAll: true, standoffM: 12 } },
                                      () => { throw new Error("the fallback ran"); }, (r) => { htW = r.ht; return r.plan; });
  const tD = hereT();
  check("3. A DRAWN TRANSIT ending on the island (holdRoute): the hold point comes back BESIDE the plan, and both are the "
        + "page's own - held off as here, routed as here",
        () => !diff(htW, tD.ht) && !diff(tW, tD.plan) && tD.ht.heldOff && tW.route.length > 5,
        () => (diff(htW, tD.ht) || diff(tW, tD.plan) || "identical") + "; held off " + (tD.ht.heldOff && tD.ht.heldOff.m) + " m");
  // 3b. ... and a hold point that cannot be found is the same refusal, with no plan.
  let htR = null;
  const inland = LL(-2000, 1500);
  const tR = await page.planOffThread({ op: "holdRoute", args: { target: inland, holdOpts: o3, start: from, via, keepRightAll: true, standoffM: 12 } },
                                      () => { throw new Error("the fallback ran"); }, (r) => { htR = r.ht; return r.plan; });
  const dR = P.passageHoldTarget(inland, o3);
  check("3b. ... and a hold point in the land with no clear water near it is REFUSED in the worker as here: the same error, "
        + "and no plan",
        () => tR === null && htR && htR.error && htR.error === dR.error && !diff(htR, dR),
        () => "worker: " + (htR && htR.error) + "; here: " + dR.error);
  // PROVEN BY MUTATION, 2026-12-06 - 2 mutants, each ONE change on a scratch clone of the tree with this suite run
  // there (its check 13 fails at base, and is not counted), 2 of 2 caught:
  //   passageHoldTarget lays no vessels (the chart's model alone)   -> 3c
  //   the worker's holdRoute asks holdTarget in the chart's model   -> 3c
  // 3c. ... AND ONE ENDING BESIDE A VESSEL NOT UNDER WAY (2026-12-06; Andy: "Yes fix both"). Its route was laid round her
  // (passageKo - check 5), but its end was tested in the chart's model alone: a passage section's end, or a drawn
  // transit's, set at a moored barge's bow (20 m from her center along her heading) was where she was sent, inside the
  // clear water the route kept round her. The end
  // is now asked in the model its route is laid in (passage.js passageHoldTarget): held off her in the worker as here, as
  // a Go-To to the same point is, and routed to where she will hold.
  const onR = g.d.route.map((q) => F.toEN(q)).reduce((b, q) => Math.abs(q.n - 2420) < Math.abs(b.n - 2420) ? q : b);
  const bargeC = LL(onR.e, 2420), endC = LL(onR.e, 2440);
  const chartC = P.holdTarget(endC, o3);
  nogo.ais = { polledAt: Date.now(), vessels: [{ mmsi: 367000002, name: "TEST BARGE", lat: bargeC.lat, lon: bargeC.lon,
                                                 sog: 0, cog: 0, heading: 0, nav: 5, length: 40, beam: 12 }] };
  let htC = null;
  const tC = await page.planOffThread({ op: "holdRoute", args: { target: endC, holdOpts: o3, start: from, via, keepRightAll: true, standoffM: 12 } },
                                      () => { throw new Error("the fallback ran"); }, (r) => { htC = r.ht; return r.plan; });
  const hC = P.passageHoldTarget(endC, o3), pC = hC.error ? null : P.routePlan(from, [...via, hC.to], true, 12);
  const gC = P.planNogoRoute(from, endC, { ...o3, standoffM: 12 });
  nogo.ais = null;
  const endOf = (r) => r && r.route && r.route.length ? F.toEN(r.route[r.route.length - 1]) : null;
  const gapC = (p, q) => p && q ? Math.hypot(p.e - q.e, p.n - q.n) : Infinity;
  check("3c. ... AND ONE ENDING BESIDE A VESSEL NOT UNDER WAY (a moored barge, the end 20 m off her center): its end is "
        + "tested in the model its route is laid in - held off her clear water in the worker as here, as a Go-To to the same "
        + "point holds her off (the same distance, named for her), and routed to where she will hold; the chart's model "
        + "alone leaves the point where it is",
        () => !!htC && !diff(htC, hC) && !diff(tC, pC) && !!htC.heldOff && /^AIS: TEST BARGE/.test(htC.heldOff.kind)
              && !!gC.heldOff && htC.heldOff.m === gC.heldOff.m && chartC.heldOff === null && !chartC.error
              && gapC(endOf(tC), F.toEN(htC.to)) < 0.5 && gapC(endOf(gC), F.toEN(htC.to)) < 0.5,
        () => (htC ? (diff(htC, hC) || diff(tC, pC) || "identical") + "; held off "
                     + (htC.heldOff ? htC.heldOff.m + " m (" + htC.heldOff.kind + ")" : "nowhere") : "no answer")
              + "; a Go-To: " + (gC.heldOff ? gC.heldOff.m + " m" : "not held off") + "; the chart alone: "
              + (chartC.heldOff ? chartC.heldOff.m + " m" : chartC.error || "not held off"));

  // 4. The way round a contact: a model of its own (koRoundHer), sent BESIDE the chart's - her hull ON the way in the
  // chart's model alone gives (a fly-through, as resumeFromHere's is), so a worker that planned without it would not match.
  const o4plain = { ...O, standoffM: 12, flyThrough: true };
  const plain = P.planNogoRoute(from, up, o4plain);
  const at4 = plain.route.map((q) => F.toEN(q)).reduce((b, q) => Math.abs(q.n - 2400) < Math.abs(b.n - 2400) ? q : b);
  const hull = [[-6, -30], [6, -30], [6, 30], [-6, 30]].map(([e, n]) => ({ e: at4.e + e, n: 2400 + n }));
  const koIn = { ...KO, polys: [...KO.polys, { ring: hull, bb: bbOf(hull), kind: "AIS: TEST SHIP (60 m)" }] };
  const o4 = { ...O, standoffM: 12, ko: koIn, flyThrough: true };
  const n0 = page.rec.posted.length;
  const c4 = await ask(goto(from, up, o4), () => P.planNogoRoute(from, up, o4));
  const sent4 = page.rec.posted[n0].models.map((m) => m.n);
  const n1 = page.rec.posted.length;
  await page.planOffThread(goto(from, up, o1), () => P.planNogoRoute(from, up, o1));
  const sent4b = page.rec.posted[n1].models.length;
  check("4. THE WAY ROUND A CONTACT (resumeFromHere's `opts.ko`, the contacts' model): sent beside the chart's - that model "
        + "alone, the chart's already being held - and the worker's way round is the page's own, and not the way it takes "
        + "with no contact there; the search after it sends nothing (the contacts' model was dropped, the chart's kept)",
        () => !c4.fb && !diff(c4.w, c4.d) && sent4.length === 1 && sent4[0] === koCount(koIn) && !!diff(c4.d.route, plain.route)
              && sent4b === 0,
        () => (diff(c4.w, c4.d) || "identical") + "; sent " + JSON.stringify(sent4) + " (the chart's " + koCount(KO) + ")"
              + "; then " + sent4b + " sent");
  // 4b. ... and a contacts' model that IS the chart's (no contacts) is the chart's: nothing sent, the same identity there.
  const o4b = { ...O, standoffM: 12, ko: KO, flyThrough: true };
  const n2 = page.rec.posted.length;
  const c4b = await ask(goto(from, isle, o4b), () => P.planNogoRoute(from, isle, o4b));
  check("4b. ... with no contacts the way in's model IS the chart's (koRoundHer returns nogo.ko): nothing sent, and the "
        + "worker takes the same branch the page does (the chart's model, not passageKo's copy)",
        () => !c4b.fb && !diff(c4b.w, c4b.d) && page.rec.posted[n2].models.length === 0
              && page.rec.posted[n2].args.opts.ko.id === page.rec.posted[n2].ko.id,
        () => (diff(c4b.w, c4b.d) || "identical") + "; sent " + page.rec.posted[n2].models.length);

  // 5. The vessels not under way (passageKo): the page's read of the AIS proxy goes with the search.
  // (moored ON the route the Go-To took without her: where it crosses n = 2420, on its keep-right side of the river)
  const onRoute = g.d.route.map((q) => F.toEN(q)).reduce((b, q) => Math.abs(q.n - 2420) < Math.abs(b.n - 2420) ? q : b);
  const bargeAt = LL(onRoute.e, 2420);
  nogo.ais = { polledAt: Date.now(), vessels: [{ mmsi: 367000001, name: "TEST BARGE", lat: bargeAt.lat, lon: bargeAt.lon,
                                                 sog: 0, cog: 0, heading: 0, nav: 5, length: 40, beam: 12 }] };
  const m5 = await ask(goto(from, up, o1), () => P.planNogoRoute(from, up, o1));
  nogo.ais = null;
  // (her record in the fields the console's AIS records carry, 2026-12-06 - `nav` and `beam`: written `nav_status` and
  // `width`, she was read as a vessel stopped with no status, 40 x 7 m assumed, not a 40 x 12 m barge moored)
  check("5. THE VESSELS NOT UNDER WAY (nogo.ais, passageKo): a moored barge in the river is laid round in the worker as "
        + "here, and named the same (`moored`) - as MOORED, at her own 40 x 12 m",
        () => !m5.fb && !diff(m5.w, m5.d) && m5.d.moored.length === 1 && !!diff(m5.d.route, g.d.route)
              && /moored/.test(m5.d.moored[0]) && !/stopped/.test(m5.d.moored[0]) && /40 x 12 m/.test(m5.d.moored[0]),
        () => (diff(m5.w, m5.d) || "identical") + "; moored " + JSON.stringify(m5.d.moored));
  // 5b-5c. ... JUDGED AS OF THE MOMENT THE SEARCH WAS ASKED (2026-12-06). passageKo counts no vessel from a read more
  // than AIS_KO_STALE_S (40 s) old, and it was asked by the clock where the search RAN: a search that waited in the
  // worker's queue behind another's, or one the page ran itself after the worker failed (one stopped at
  // ROUTE_WORKER_TIMEOUT_MS runs here two minutes on), judged a read fresh at the ask as stale - and the fallback planned
  // with whatever read the slot held by then (another command's, or none). The read now goes with the time it was asked
  // (`askedAt`), in the worker and to the fallback alike, and the slot is put back after the fallback's search.
  const barge5 = () => ({ polledAt: Date.now(), vessels: [{ mmsi: 367000001, name: "TEST BARGE", lat: bargeAt.lat, lon: bargeAt.lon,
                                                              sog: 0, cog: 0, heading: 0, nav: 5, length: 40, beam: 12 }] });
  // 5b. the worker's clock a minute on from the page's: a search that waited a minute in its queue
  const pQ = makePage({ skewMs: 60000 });
  nogo.ais = barge5();
  let fbQ = false;
  const wQ = await pQ.planOffThread(goto(from, up, o1), () => { fbQ = true; return P.planNogoRoute(from, up, o1); });
  nogo.ais = null;
  pQ.close();
  check("5b. ... AND JUDGED AS OF THE MOMENT THE SEARCH WAS ASKED: a search the worker reaches a minute later (its clock "
        + "60 s on - past AIS_KO_STALE_S - as for one that waited behind another's) lays the barge round as the page did "
        + "when it asked: the page's own answer, field for field, answered by the worker",
        () => !fbQ && !!wQ && !diff(wQ, m5.d) && wQ.moored.length === 1,
        () => (wQ ? (diff(wQ, m5.d) || "identical").slice(0, 120) + "; moored " + JSON.stringify(wQ.moored) : "no answer") + (fbQ ? "; FELL BACK" : ""));
  // 5c. the worker FAILS and the page plans here: the clock moved a minute on, another command's read (no vessel in it)
  // landed in the slot, or both, by the time the fallback runs (after the busy report - supervisorBusy)
  const realNow5 = Date.now;
  let skew5 = 0;
  const f5 = [];
  Date.now = () => realNow5() + skew5;
  try {
    for (const [name, opt, onBusy] of [
      ["a worker that will not load, the clock a minute on", { brokenWorker: true }, () => { skew5 += 60000; }],
      ["a worker that will not load, another command's read in the slot", { brokenWorker: true }, (o) => { nogo.ais = o; }],
      ["no Worker, both", { noWorker: true }, (o) => { skew5 += 60000; nogo.ais = o; }]]) {
      skew5 = 0;
      const pg = makePage(opt), asked = barge5(), other = { polledAt: Date.now(), vessels: [] };
      nogo.ais = asked;
      pg.rec.onBusy = () => onBusy(other);
      const r = await pg.planOffThread(goto(from, up, o1), () => P.planNogoRoute(from, up, o1));
      f5.push({ name, r, slot: nogo.ais === asked ? "the asked read" : nogo.ais === other ? "the other read" : JSON.stringify(nogo.ais),
                want: name.indexOf("another") >= 0 || name.indexOf("both") >= 0 ? "the other read" : "the asked read", busy: pg.rec.busy });
      pg.close();
    }
  } finally { Date.now = realNow5; nogo.ais = null; }
  check("5c. ... and when the worker FAILS, the search run here is judged by the read and the clock it was ASKED with - "
        + "not the clock a minute on, not another command's read that landed in the slot meanwhile, not both - the page's "
        + "own answer at the ask, the barge laid round; and the slot holds what it held before that search, after it",
        () => f5.length === 3 && f5.every((x) => x.r && !diff(x.r, m5.d) && x.r.moored.length === 1 && x.slot === x.want && x.busy === 1),
        () => f5.map((x) => x.name + ": " + (x.r ? (diff(x.r, m5.d) || "the page's own at the ask").slice(0, 120) + ", moored "
              + JSON.stringify(x.r.moored) : "no answer") + ", slot after " + x.slot + ", busy " + x.busy).join(" | "));

  // 6. A passage section at its own water (sailSend: koAtLevel), the model handed in place of the chart's.
  const KO2 = build(2.5);                                  // +2.5 m: the 1.0 m shoal is 3.5 m of water, over her 3.15 m floor
  const hereL = () => { const keep = nogo.ko; nogo.ko = KO2; try { return P.routePlan(from, [LL(0, -500)], true, 12); } finally { nogo.ko = keep; } };
  const n3 = page.rec.posted.length;
  const lW = await page.planOffThread({ op: "route", ko: KO2, args: { start: from, wps: [LL(0, -500)], keepRightAll: true, standoffM: 12 } },
                                      () => { throw new Error("the fallback ran"); });
  const lD = hereL(), lDatum = P.routePlan(from, [LL(0, -500)], true, 12);
  const sent6 = page.rec.posted[n3].models.length, held6 = [...page.routeLanes.cmd.held];
  check("6. A PASSAGE SECTION AT ITS OWN WATER (job.ko - atWaterLevel's model at +2.5 m, the shoal open): the worker plans "
        + "on THAT model and its route is the page's own at that water - straight over the shoal, where at datum it goes "
        + "round - and the model is sent for the one search and not kept",
        () => !diff(lW, lD) && !!diff(lD.route, lDatum.route) && lD.route.length < lDatum.route.length
              && sent6 === 1 && held6.length === 1 && held6[0] === page.rec.posted[n3].keep[0],
        () => (diff(lW, lD) || "identical") + "; " + lD.route.length + " points at +2.5 m, " + lDatum.route.length + " at datum; sent "
              + sent6 + ", held after " + JSON.stringify(held6));

  // 7. THE MODEL GOES ONCE: the chart's on the first search, nothing after; a rebuilt chart, once again.
  const counts = page.rec.posted.map((m) => m.models.length);
  const KO3 = build(0);                                    // the same chart rebuilt: a new object, so a new model
  chart(KO3);
  const n4 = page.rec.posted.length;
  const r7 = await page.planOffThread(goto(from, up, o1), () => P.planNogoRoute(from, up, o1));
  const sent7 = page.rec.posted[n4].models.length, d7 = P.planNogoRoute(from, up, o1);
  chart(KO);
  check("7. THE MODEL GOES OVER ONCE: the chart's model on the first search and on none after it (only a search's own "
        + "model rides with it); a REBUILT chart - a new object - is sent once more, and planned on",
        () => counts[0] === 1 && counts.slice(1).filter((n, i) => n > 0).length === 2 && sent7 === 1 && !diff(r7, d7),
        () => "models sent per search: " + JSON.stringify(counts) + " (4: the contacts', 6: the water's); rebuilt: " + sent7);

  // 7b. ... and the VESSEL'S OWN BLOCK (V) goes with every search: her channel reach, how far the confined-water search
  // looks for a channel's walls (routing.js CONFINE: at least 120 m and the buffer x 30). A plain river - its two banks
  // 300 m apart and its charted fairway, no island, no buoys - at a 3 m buffer: its walls are out of the default's reach
  // and in a 400 m one's (the narrow lane: `how.narrow`), so the worker's answer at 400 m is the page's own at 400 m only
  // if her reach went with the search.
  const KOW = buildKeepouts(F, ENF, { min: 3.15, max: 0 }, [FEATS[0], FEATS[1], FEATS.find((f) => f.role === "fairway")]);
  chart(KOW); nogo.buffer = 3;
  const reachWas = V.CHANNEL_REACH_M;
  const atDefault = P.planNogoRoute(from, up, o1);
  V.CHANNEL_REACH_M = 400;
  const r7b = await ask(goto(from, up, o1), () => P.planNogoRoute(from, up, o1));
  V.CHANNEL_REACH_M = reachWas;
  chart(KO);
  check("7b. ... and the VESSEL'S OWN BLOCK (V) goes with every search: at her channel reach of 400 m - a plain river's "
        + "banks found, where the default reach does not find them - the worker's answer is the page's own at that reach, "
        + "and not the route the default reach gives",
        () => !r7b.fb && !diff(r7b.w, r7b.d) && r7b.d.how.narrow === true && atDefault.how.narrow === false
              && !!diff(r7b.d.route, atDefault.route),
        () => (diff(r7b.w, r7b.d) || "identical") + "; the narrow lane at 400 m " + r7b.d.how.narrow + ", at the default "
              + atDefault.how.narrow + "; routes " + (diff(r7b.d.route, atDefault.route) ? "differ" : "THE SAME"));

  // 7c. THE MODEL GOES PACKED AND TRANSFERRED (2026-10-12, Andy: "go ahead with the transfer change"). Cloned as objects
  // the Piscataqua chart's model cost the page 227-684 ms a time; its points now go as one Float64Array whose buffer is
  // handed over. Every model posted went that way - packed, its buffer in the transfer list and EMPTIED on the page by the
  // post (a copy would leave it whole) - and a model packed and unpacked is the model, field for field: the chart's own
  // (marks, buoy systems, charted channels, rocks), at another water, with a contact's hull, with a fold's own fields on a
  // ring (the chart image's), and an empty one; and packing leaves the page's model as it was.
  const posts = page.rec.posted.filter((m) => m.models.length);
  const allPacked = posts.every((m) => m.models.every((x) => x.packed && x.bytes > 0 && x.xy.byteLength === 0) && m.transfer === m.models.length);
  const folded = { ...KO, polys: [...KO.polys, { ring: hull, bb: bbOf(hull), kind: "a structure read off the chart", fromChart: true }],
                   lines: [...KO.lines, { pts: [{ e: 1, n: 2 }, { e: -0, n: 3.5 }], bb: bbOf([{ e: 1, n: 2 }, { e: 0, n: 3.5 }]), kind: "a line read off the chart", fromChart: true }] };
  const empty = { polys: [], lines: [], points: [] };
  const before7c = JSON.stringify(KO);
  const rt = [["the chart's", KO], ["at +2.5 m", KO2], ["with a contact", koIn], ["with the chart image's", folded], ["empty", empty]]
    .map(([name, k]) => ({ name, d: diff(unpackKo(packKo(k)), k) }));
  check("7c. THE MODEL GOES PACKED AND TRANSFERRED: every model posted went as one Float64Array of its points, in the "
        + "transfer list and EMPTIED on the page by the post (handed over, not copied); and packed and unpacked a model is the "
        + "model, field for field - the chart's own, one at another water, one with a contact's hull, one with the chart "
        + "image's structures (a -0 among them), an empty one - with the page's own left as it was",
        () => posts.length >= 4 && allPacked && rt.every((x) => !x.d) && JSON.stringify(KO) === before7c,
        () => posts.length + " posts carried a model, " + (allPacked ? "every one packed and transferred" : "NOT all transferred: "
              + JSON.stringify(posts.map((m) => m.models.map((x) => [x.packed, x.bytes, x.xy && x.xy.byteLength]))))
              + "; round trips: " + rt.map((x) => x.name + " " + (x.d || "same")).join(", "));

  // 7d. AN UPLOAD WITH ITS SURVEYS AT THEIR OWN WATER (2026-11-08: doUpload's `ropts.svKo` - surveyLegKos - a survey's own
  // legs on the chart at the level it was cut for). The water now is +2.5 m (the 1.0 m shoal open, KO2); both surveys were
  // cut at datum (KO, the shoal shut). The approach and the leg into S2 cross the shoal and are transits: on the chart now,
  // as they were (and not as at datum, where they go wide of it). S1's own hop crosses it too, and goes ROUND, on S1's
  // chart. And the worker's plan is the page's own.
  chart(KO2);
  const s7 = [LL(-200, -1600), LL(-500, -1600), LL(-500, -800), LL(-300, -1600), LL(-300, -1900)]
    .map((q, i) => ({ ...q, sv: i < 3 ? "S1" : "S2" }));
  const start7 = LL(-200, -800), at7 = new Set([3]), ro7 = { svKo: { S1: KO, S2: KO } };
  const n7 = page.rec.posted.length;
  const sv7 = await ask({ op: "route", args: { start: start7, wps: s7, keepRightAll: false, standoffM: 12, transitAt: at7, ropts: ro7 } },
                        () => P.routePlan(start7, s7, false, 12, at7, ro7));
  const sent7d = page.rec.posted[n7].models.map((m) => m.n), held7d = [...page.routeLanes.cmd.held];
  const flat7 = P.routePlan(start7, s7, false, 12, at7);           // every leg on the chart now (as before 2026-11-08)
  const allLow7 = (() => { const keep = nogo.ko; nogo.ko = KO; try { return P.routePlan(start7, s7, false, 12, at7); } finally { nogo.ko = keep; } })();
  chart(KO);
  // the route's points between two waypoints (routePlan ends each leg on its waypoint)
  const legOf = (r, i) => { const ix = (w) => r.route.findIndex((q) => q.lat === w.lat && q.lon === w.lon);
                            return r.route.slice(i ? ix(s7[i - 1]) + 1 : 0, ix(s7[i]) + 1); };
  const lens = (r) => s7.map((_, i) => legOf(r, i).length);
  check("7d. AN UPLOAD WITH ITS SURVEYS AT THEIR OWN WATER (`ropts.svKo`, each survey's chart at its cut): S1's hop over the "
        + "shoal goes ROUND it on S1's chart at datum, where on the chart now (+2.5 m) it went straight; the approach and the "
        + "leg into S2 - transits - stay on the chart now, as they were; the worker's plan is the page's own, the survey's model "
        + "sent for the search and not kept; and a plan routed without `svKo` is as it was (no `unroutableSv`)",
        () => !sv7.fb && !diff(sv7.w, sv7.d) && Array.isArray(sv7.d.unroutableSv) && sv7.d.unroutableSv.length === 0
              && sv7.d.unroutable.length === 0 && !("unroutableSv" in flat7)
              && lens(flat7)[2] === 1 && lens(sv7.d)[2] > 1 && !diff(legOf(sv7.d, 2), legOf(allLow7, 2))
              && !diff(legOf(sv7.d, 0), legOf(flat7, 0)) && !diff(legOf(sv7.d, 3), legOf(flat7, 3))
              && !!diff(legOf(sv7.d, 0), legOf(allLow7, 0)) && !!diff(legOf(sv7.d, 3), legOf(allLow7, 3))
              && sent7d.includes(koCount(KO)) && held7d.length === 1 && held7d[0] === page.rec.posted[n7].keep[0]
              && page.rec.posted[n7].keep[0] === page.rec.posted[n7].ko.id,
        () => (diff(sv7.w, sv7.d) || "identical") + "; points a leg - with svKo " + JSON.stringify(lens(sv7.d)) + ", all now "
              + JSON.stringify(lens(flat7)) + ", all at datum " + JSON.stringify(lens(allLow7)) + "; sent " + JSON.stringify(sent7d)
              + ", held after " + JSON.stringify(held7d));

  // 7e. ... AND WHAT IT REFUSES IT SAYS WHOSE CHART REFUSED IT (`unroutableSv`, beside `unroutable`, in its order): S1's
  // hop into the shoal's middle - open at +2.5 m, shut at S1's datum - refused on S1's chart; the leg into S2, a
  // transit, to a point in the land - refused on the chart now (null, not S2). The page finds each reason on that chart
  // (planLegReasons), so a transit put down to the survey would be looked for on the wrong one.
  chart(KO2);
  const s7e = [{ ...LL(-500, -1600), sv: "S1" }, { ...LL(-150, -1200), sv: "S1" }, { ...LL(-2000, 1500), sv: "S2" }];
  const at7e = new Set([2]), ro7e = { svKo: { S1: KO, S2: KO } }, start7e = LL(-200, -1800);
  const e7 = await ask({ op: "route", args: { start: start7e, wps: s7e, keepRightAll: false, standoffM: 12, transitAt: at7e, ropts: ro7e } },
                       () => P.routePlan(start7e, s7e, false, 12, at7e, ro7e));
  const flat7e = P.routePlan(start7e, s7e, false, 12, at7e);
  chart(KO);
  const ends7e = (r) => r.unroutable.map(([a, b]) => s7e.findIndex((w) => w.lat === b.lat && w.lon === b.lon));
  check("7e. ... and what it REFUSES it says whose chart refused it (`unroutableSv`, in `unroutable`'s order): S1's hop into "
        + "the shoal, open now and shut at S1's datum, on S1's chart; the leg into S2 - a transit - into the land, on the "
        + "chart now (null); the worker's answer the page's own; on the chart now alone only the leg into the land is refused",
        () => !e7.fb && !diff(e7.w, e7.d) && JSON.stringify(ends7e(e7.d)) === "[1,2]"
              && JSON.stringify(e7.d.unroutableSv) === '["S1",null]' && JSON.stringify(ends7e(flat7e)) === "[2]",
        () => (diff(e7.w, e7.d) || "identical") + "; refused legs into " + JSON.stringify(ends7e(e7.d)) + " by "
              + JSON.stringify(e7.d.unroutableSv) + "; on the chart now alone " + JSON.stringify(ends7e(flat7e)));

  // 7g. ... AND A HOLD-AND-ROUTE SEARCH RESOLVES THEM TOO (2026-12-06). The worker's holdRoute handed `ropts` to routePlan
  // raw, so a survey's model went in as the reference the page sends ({id, n}) - latent, as no caller sends `svKo` with
  // a holdRoute today, and the search would fall back to this thread or plan the survey's legs on no chart at all. S1's
  // three points, then a transit's end beyond them, at +2.5 m with S1 cut at datum: S1's hop goes ROUND the shoal.
  chart(KO2);
  const via7g = s7.slice(0, 3), end7g = LL(-200, -1200), ro7g = { svKo: { S1: KO } }, o7g = { ...O };
  const here7g = () => { const ht = P.passageHoldTarget(end7g, o7g); if (ht.error) return { ht, plan: null };
                         return { ht, plan: P.routePlan(start7, [...via7g, ht.to], false, 12, undefined, ro7g) }; };
  const g7 = await ask({ op: "holdRoute", args: { target: end7g, holdOpts: o7g, start: start7, via: via7g, keepRightAll: false,
                                                  standoffM: 12, ropts: ro7g } }, here7g);
  const flat7g = (() => { const ht = P.passageHoldTarget(end7g, o7g); return P.routePlan(start7, [...via7g, ht.to], false, 12); })();
  chart(KO);
  const hop7g = (r) => { const ix = (w) => r.route.findIndex((q) => q.lat === w.lat && q.lon === w.lon);
                         return r && r.route ? ix(via7g[2]) - ix(via7g[1]) : -1; };
  check("7g. ... AND A HOLD-AND-ROUTE SEARCH (`holdRoute`) RESOLVES EACH SURVEY'S OWN MODEL as the route search does: "
        + "answered by the worker, the page's own - S1's hop round the shoal on S1's chart at datum, where on the chart now "
        + "it goes straight",
        () => !g7.fb && !!g7.w && !!g7.d.plan && !diff(g7.w, g7.d) && hop7g(g7.d.plan) > 1 && hop7g(flat7g) === 1,
        () => (g7.fb ? "FELL BACK; " : "") + (diff(g7.w, g7.d) || "identical").slice(0, 160) + "; S1's hop "
              + hop7g(g7.d.plan || {}) + " point(s) with svKo, " + hop7g(flat7g) + " on the chart now");

  // 7f. A SEARCH ON A MODEL OF ITS OWN LEAVES THE CHART UNSENT, AND NOT COUNTED AS HELD (the review, 2026-11-08). The
  // punch's red hops go on the chart at the survey's level (`job.ko`), and every punch rebuilds the chart first: the lane
  // used to set `held` to `keep` - the chart - after such a search, though the worker had never been sent it, and the next
  // search on the chart sent nothing, was refused, and ran here (the dry run, the ETA rows) or not at all (the automatic
  // way round a contact). Now: the rebuilt chart, a search on another model, then one on the chart - answered there.
  const KO4 = build(0), KOL = build(2.5);                  // the chart rebuilt, and a level's model built from it
  chart(KO4);
  const n7f = page.rec.posted.length;
  await page.planOffThread({ op: "route", ko: KOL, args: { start: from, wps: [LL(0, -500)], keepRightAll: true, standoffM: 12 } },
                           () => { throw new Error("the fallback ran"); });
  const f7 = await ask(goto(from, up, o1), () => P.planNogoRoute(from, up, o1));
  const sent7f = page.rec.posted.slice(n7f).map((m) => m.models.map((x) => x.n));
  const fell7f = page.rec.logs.filter((l) => l.kind === "route_worker" && !l.data.ok).length;
  chart(KO);
  check("7f. a search on a model of its OWN (a level's, a section's) does not leave the chart counted as held: the next "
        + "search on the chart sends it, and the worker - not the page - answers",
        () => !f7.fb && !diff(f7.w, f7.d) && sent7f.length === 2 && sent7f[0].length === 1 && sent7f[0][0] === koCount(KOL)
              && sent7f[1].length === 1 && sent7f[1][0] === koCount(KO4),
        () => "sent per search " + JSON.stringify(sent7f) + "; fell back " + f7.fb + " (" + fell7f + " worker refusals logged)");

  // 8. THE PAGE'S THREAD IS FREE while the worker searches - and is not while it searches here (the control).
  const ticks = async (run) => { let n = 0; const iv = setInterval(() => n++, 5); const t0 = Date.now();
    await run(); const ms = Date.now() - t0; clearInterval(iv); return { n, ms }; };
  // (four searches each way, so the time measured is well past the timer's own resolution)
  const free = await ticks(async () => { for (let k = 0; k < 4; k++) await page.planOffThread(goto(from, up, o1), () => P.planNogoRoute(from, up, o1)); });
  const held = await ticks(async () => { await new Promise((r) => setTimeout(r, 0)); for (let k = 0; k < 4; k++) P.planNogoRoute(from, up, o1); });
  check("8. THE PAGE'S THREAD IS FREE while the worker searches: its timers run all through the search - and on the page's "
        + "own thread (the control: the search as it ran before) they do not run at all",
        // (Windows wakes a timer every ~15.6 ms whatever it asked for, and later on a loaded machine: since the grid over every
        // feature list (2026-10-13) the four searches take ~250 ms, and run beside five other suites they once stretched to
        // 787 ms with the page's timer woken every 33 ms. A tick every 40 ms is the floor asked of it; the control reads 0.)
        () => free.n >= Math.max(5, free.ms / 40) && held.n <= 1 && held.ms > 50,
        () => "in the worker " + free.n + " ticks in " + free.ms + " ms; here " + held.n + " in " + held.ms + " ms");

  // 9. EVERY WAY THE WORKER CAN FAIL FALLS BACK TO THE PAGE'S OWN SEARCH.
  // 9a. a search the worker refuses (here: one it does not know) - answered here, said in the session record
  const bad = await page.planOffThread({ op: "bogus", args: {} }, () => "the page's own");
  const log9 = page.rec.logs.find((l) => l.kind === "route_worker" && !l.data.ok);
  // 9b. no Worker at all
  const p9b = makePage({ noWorker: true });
  const r9b = await p9b.planOffThread(goto(from, up, o1), () => "the page's own");
  // 9c. ?route_worker=off
  const p9c = makePage({ search: "?route_worker=off" });
  const r9c = await p9c.planOffThread(goto(from, up, o1), () => "the page's own");
  check("9. A SEARCH THE WORKER CANNOT ANSWER is answered HERE, as it always was - with the console told this tab is busy "
        + "first (supervisorBusy) and the end stamped (supPlanEnd) - and recorded (route_worker, ok false); so is every "
        + "search with no Worker, and with ?route_worker=off (no worker even made)",
        () => bad === "the page's own" && log9 && /no such search/.test(log9.data.error) && page.rec.busy === 1
              && r9b === "the page's own" && p9b.rec.busy === 1 && p9b.planEnd() > 0
              && r9c === "the page's own" && p9c.rec.busy === 1 && p9c.rec.made.length === 0,
        () => "refused: " + bad + " (" + (log9 && log9.data.error.split("\n")[0]) + "); no Worker: " + r9b + "; off: " + r9c
              + " (" + p9c.rec.made.length + " made)");
  // 9d. a worker that will not load (its file is not there): gone for this page - the search it was given and every one
  // after it answered here, with no second worker made
  const pBroken = makePage({ brokenWorker: true });
  const r9d = await pBroken.planOffThread(goto(from, up, o1), () => "the page's own");
  const r9d2 = await pBroken.planOffThread(goto(from, up, o1), () => "the page's own, again");
  check("9d. A WORKER THAT WILL NOT LOAD is gone for this page: the search it was given is answered here, and so is the "
        + "next - with no second worker made",
        () => r9d === "the page's own" && r9d2 === "the page's own, again" && pBroken.rec.made.length === 1
              && !!pBroken.routeLanes.cmd.dead && pBroken.rec.busy === 2,
        () => r9d + " / " + r9d2 + "; made " + pBroken.rec.made.length + "; dead: " + pBroken.routeLanes.cmd.dead);
  pBroken.close();
  // 9e. a search past the timeout: the worker is ended, the search answered here, and the next one gets a NEW worker
  const p9t = makePage({ timeoutMs: 1 });
  const r9t = await p9t.planOffThread(goto(from, up, o1), () => "the page's own");
  const madeT = p9t.rec.made.length, termT = p9t.rec.terminated, deadT = p9t.routeLanes.cmd.dead;
  const r9t2 = await p9t.planOffThread(goto(from, up, o1), () => "the page's own, again");
  check("9e. A SEARCH PAST ROUTE_WORKER_TIMEOUT_MS: the worker is ended and the search answered here; the worker is NOT "
        + "given up on - the next search makes a new one (which, at 1 ms, times out too)",
        () => r9t === "the page's own" && termT === 1 && !deadT && r9t2 === "the page's own, again" && p9t.rec.made.length === 2
              && madeT === 1,
        () => r9t + "; terminated " + termT + ", dead " + deadT + "; made " + p9t.rec.made.length);
  p9t.close(); p9b.close(); p9c.close();
  // 9f. A WORLD'S `here` IS TOLD WHEN THE SEARCH WAS GIVEN UP AT ITS LIMIT (2026-11-15): a passage's end is planned on a
  // chart read of its own (`job.world`), and with no worker's answer its `here` answers - which could not tell a search
  // stopped at ROUTE_WORKER_TIMEOUT_MS (a give-up: the worker is made again, the plan asked for again - planPassageEnd)
  // from a worker gone for good or a search the worker refused (asking again cannot help). Told the reason for the first,
  // nothing for the others; and never through planHere - the page's thread holds the page's chart, not the world's
  const WORLD = { ko: KO, frame: F, bbox: { W: SW.lon, S: SW.lat, E: NE.lon, N: NE.lat }, unread: null, buffer: 5 };
  const told = async (pg, job) => { let got = "NOT ASKED"; const r = await pg.planOffThread({ ...job, world: WORLD }, (why) => { got = why; return "here"; }); return { r, got }; };
  const p9f = makePage({ timeoutMs: 1 });
  const t9f = await told(p9f, goto(from, up, o1));
  const p9g = makePage({ brokenWorker: true });
  const t9g = await told(p9g, goto(from, up, o1)), t9g2 = await told(p9g, goto(from, up, o1));
  const p9h = makePage();
  const t9h = await told(p9h, { op: "bogus", args: {} });
  const p9i = makePage({ noWorker: true });
  const t9i = await told(p9i, goto(from, up, o1));
  check("9f. A WORLD'S `here` IS TOLD WHEN ITS SEARCH WAS GIVEN UP AT ITS LIMIT - the reason, in words - and told nothing for a "
        + "worker that will not load (that search, and the next), a search the worker refuses, or no Worker at all; none of "
        + "them through planHere",
        () => t9f.r === "here" && t9f.got === "the route search ran past 0.001 s" && p9f.rec.terminated === 1
              && t9g.r === "here" && t9g.got == null && t9g2.r === "here" && t9g2.got == null && !!p9g.routeLanes.cmd.dead
              && t9h.r === "here" && t9h.got == null && t9i.r === "here" && t9i.got == null
              && [p9f, p9g, p9h, p9i].every((pg) => pg.rec.busy === 0),
        () => JSON.stringify({ past: t9f, broken: [t9g, t9g2], refused: t9h, none: t9i, busy: [p9f, p9g, p9h, p9i].map((pg) => pg.rec.busy) }));
  p9f.close(); p9g.close(); p9h.close(); p9i.close();

  // 10. no chart: the planner answers at once, degraded - here, with no busy report and no worker
  const p10 = makePage();
  nogo.ready = false;
  const r10 = await p10.planOffThread(goto(from, up, o1), () => P.planNogoRoute(from, up, o1));
  nogo.ready = true;
  check("10. NO CHART (nogo not ready): the planner answers at once - degraded, straight to the target - here, with no "
        + "busy report to the console and no worker made",
        () => r10.degraded && p10.rec.busy === 0 && p10.rec.made.length === 0,
        () => JSON.stringify(r10).slice(0, 80) + "; busy " + p10.rec.busy + ", made " + p10.rec.made.length);
  p10.close();

  // 11. the ETA rows have their own worker
  const p11 = makePage();
  await p11.planOffThread(goto(from, up, o1), () => null);
  await p11.planOffThread(goto(from, up, o1), () => null, undefined, "est");
  const estLog = p11.rec.logs.filter((l) => l.kind === "route_worker");
  check("11. THE ETA ROWS' SEARCHES HAVE A WORKER OF THEIR OWN, so an estimate never stands in front of a command's (two "
        + "made, one each); and theirs are not written to the session record (one every 50 m of her motion)",
        () => p11.rec.made.length === 2 && p11.routeLanes.cmd.w && p11.routeLanes.est.w && p11.routeLanes.cmd.w !== p11.routeLanes.est.w
              && estLog.length === 1 && estLog[0].data.lane === "cmd",
        () => "made " + p11.rec.made.length + "; recorded " + JSON.stringify(estLog.map((l) => l.data.lane)));
  p11.close();

  // ── 12. A STOP WITHDRAWS A PLAN STILL BEING SEARCHED (planInsideChart) ────────────────────────────────────────────
  const pic = (stopDuring) => {
    const rec = { banners: [], logs: [] };
    const body = [
      "\"use strict\";",
      decl(/^let routeStopGen = [^;]*;/m),
      grab("routeStopPressed"),
      "const showBanner = (m) => rec.banners.push(m), takeDownBanner = () => {};",
      "const logClient = (kind, data) => rec.logs.push({kind, data});",
      "const readPassageAis = async () => {}, aisKeepoutsNow = () => [], openWaterRead = async () => null;",
      grab("commandReads"), grab("planInsideChart"),   // (a command's reads as one, 2026-11-16)
      "return { planInsideChart, routeStopPressed };"].join("\n");
    // eslint-disable-next-line no-new-func
    const w = new Function("nogo", "beyondChart", "beyondChartSay", "fmtDist", "rec", body)(
      { ready: true, bbox: null }, P.beyondChart, P.beyondChartSay, (m) => m + " m", rec);
    const plan = () => new Promise((res) => setTimeout(() => { if (stopDuring) w.routeStopPressed(stopDuring); res({ route: [up] }); }, 5));
    return { w, rec, run: () => w.planInsideChart([from, up], undefined, plan, "Go-To") };
  };
  const s12 = pic("STOP"), r12 = await s12.run();
  const n12 = pic(null), q12 = await n12.run();
  check("12. A STOP PRESSED WHILE THE ROUTE IS SEARCHED WITHDRAWS THE PLAN: planInsideChart answers `withdrawn` with an "
        + "error saying which was pressed, says it on the banner (nothing was sent) and records it (plan_withdrawn) - and "
        + "with no press the plan comes back as planned",
        () => r12.withdrawn === true && /^Go-To withdrawn: STOP was pressed/.test(r12.error) && !r12.route
              && s12.rec.banners.some((b) => /Nothing was sent/.test(b)) && s12.rec.logs.some((l) => l.kind === "plan_withdrawn" && l.data.by === "STOP")
              && !q12.withdrawn && q12.route && q12.route.length === 1,
        () => JSON.stringify(r12) + "; unpressed: " + JSON.stringify(q12).slice(0, 60));

  // ── 13. THE WIRING ───────────────────────────────────────────────────────────────────────────────────────────────
  const CALLERS = { doGoTo: "Go-To", doRTH: "RTH", sailSend: "section", doTransit: "Transit", doUpload: "Upload",
                    continueSurvey: "Continue", resumeFromHere: "Resume from here",
                    reflyStrike: "Re-fly" };   // the struck coverage offered back (2026-11-05)
  // (the caller's closure: from its `await planInsideChart(` to the `withdrawn` it checks straight after)
  // (a caller that searches through planGoToLeg - the Go-To since 2026-10-18, its lock transit's legs beside it - is held
  // to that function's own search through planOffThread, and to its own `withdrawn` straight after the call)
  const legSrc = grab("planGoToLeg"), legThrough = /return planInsideChart\([\s\S]*planOffThread\(/.test(legSrc);
  const wiring = Object.keys(CALLERS).map((fn) => {
    const src = grab(fn);
    let i = src.indexOf("await planInsideChart("), viaLeg = false;
    if (i < 0) { i = src.indexOf("await planGoToLeg("); viaLeg = i >= 0; }
    const j = i < 0 ? -1 : src.indexOf(".withdrawn", i);
    return { fn, through: i >= 0 && j > i && (viaLeg ? legThrough : /planOffThread\(/.test(src.slice(i, j))), checks: i >= 0 && j > i };
  });
  const tec = grab("transitEstCompute");
  const handler = (id) => { const i = H.indexOf('$("#' + id + '").onclick'); return H.slice(i, H.indexOf("\n$(", i + 10)); };
  const stopH = handler("b_stop"), pauseH = handler("b_pause"), holdH = handler("b_hold"), estopH = handler("b_estop");
  const PIC = grab("planInsideChart"), PH = grab("planHere");
  // A STOP ASKED FIRST, AND AFTER EACH READ AND EACH PLAN (2026-11-16), through `off()`, which also hands back the
  // caller's own withdrawal (commandReads, tests/nogo_readout.js 35f). HELD AS A RULE, NOT A COUNT (2026-12-07): this was
  // "exactly 8 stand-downs", and the approach's read (2026-12-04) and the vessels read again (2026-12-06) each brought
  // their reads and plans their own, 15 in all - a count goes red for a stand-down added, and stays green for one moved
  // off a read. Now: planInsideChart asks once before it awaits anything (a Stop pressed during the caller's own read),
  // and everything it awaits but a timer wait - its points read again, the open water's, the vessels', each widening,
  // the approach's end, each plan - is followed by the stand-down before its next await or its return. An async
  // function written inside it (readAgain) is asked where it is called. (A timer wait's own stand-down is driven, not
  // held here: the stall wait's in tests/chart_box.js 10m, each paint wait's in 10n.)
  // AT THE AWAIT'S OWN LEVEL (2026-12-08): a stand-down counts where every path from the await reaches it - at the
  // await's own brace depth or shallower, never inside a branch opened after it. The widening read's stood in its
  // failure branch alone until 2026-12-08, and the text alone counted it: a read that answered went on to read the
  // plan's own water again before the Stop was asked (tests/chart_box.js 10o drives that). The first stand-down counts
  // at the body's own level only.
  const STAND = "gone = off(); if(gone) return gone;";
  const picOwn = (() => {   // its body, the comments out, and each async function written inside it emptied
    let s = PIC.slice(PIC.indexOf("{") + 1, PIC.lastIndexOf("}")).replace(/\/\/[^\n]*/g, "");
    const inner = /async\s+function\b[^(]*\([^)]*\)\s*\{|async\s*(?:\([^)]*\)|\w+)\s*=>\s*\{/;
    for (let m; (m = inner.exec(s)); ) {
      let k = m.index + m[0].length - 1, depth = 0;
      for (;;) { const c = s[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
      s = s.slice(0, m.index) + "(an async function)" + s.slice(k + 1);
    }
    return s;
  })();
  // each position's brace depth in it (0: the body's own statements), its braces counted raw, as grab counts them (a
  // brace in a string there would already have run grab on past the function's end)
  const depth = []; let level = 0;
  for (let k = 0; k < picOwn.length; k++) { depth.push(level); if (picOwn[k] === "{") level++; else if (picOwn[k] === "}") level--; }
  const standsIn = (from, to, atMost) => {         // a stand-down in [from, to) at depth atMost or shallower
    for (let k = picOwn.indexOf(STAND, from); k >= 0 && k < to; k = picOwn.indexOf(STAND, k + 1)) if (depth[k] <= atMost) return true;
    return false;
  };
  const awaits = [...picOwn.matchAll(/\bawait\s+(new Promise|[\w.]+)/g)];
  const asked = awaits.filter((m) => m[1] !== "new Promise");
  const unasked = asked.filter((m) => { const n = awaits.indexOf(m);
    return !standsIn(m.index, n + 1 < awaits.length ? awaits[n + 1].index : picOwn.length, depth[m.index]); });
  const wire13 = {
    estimate: /planOffThread\(\{op: "nogo"[^\n]*"est"\)/.test(tec) && !/= planNogoRoute\(/.test(tec),
    // (the Stop carries who gave it since 2026-12-13 - tests/command_source.js 10 - so the post is matched to its comma)
    stop: /routeStopPressed\("STOP"\);[^\n]*\n\s*const r = await cmd\("\/api\/cmd\/stop"[,)]/.test(stopH),
    pause: pauseH.indexOf("resumeRun()") < pauseH.indexOf('routeStopPressed("PAUSE")'),
    hold: /routeStopPressed\("HOLD"\);[^\n]*\n\s*const r = await cmd\("\/api\/cmd\/hold"/.test(holdH),
    estop: estopH.indexOf("guiConfirm") < estopH.indexOf('if(on) routeStopPressed("E-STOP")'),
    callersSearch: /let p = await plan\(\)/.test(PIC) && /p = await plan\(\);/.test(PIC) && !/supervisorBusy/.test(PIC),
    off: /const off = \(\) => routeStopGen !== stopWas \? withdrawn\(\)/.test(PIC),
    askedFirst: awaits.length > 0 && standsIn(0, awaits[0].index, 0),
    askedAfterEach: asked.length > 0 && !unasked.length,
    planHere: /await supervisorBusy\(\);\s*\n\s*try\{ return here\(\); \}\s*\n\s*finally\{ supPlanEnd = Date\.now\(\); \}/.test(PH),
  };
  check("13. THE WIRING: every command's search goes through planOffThread and every caller stands down on `withdrawn`; "
        + "the ETA rows use their own worker; Stop, Pause (pausing, not resuming), Hold and E-STOP (latching, once "
        + "confirmed) each withdraw a plan in flight; planInsideChart asks whether one was pressed before it awaits "
        + "anything and after each read and plan it awaits, awaits the caller's search and no longer holds the thread "
        + "itself, and planHere tells the console before it does",
        () => wiring.every((w) => w.through && w.checks) && Object.values(wire13).every(Boolean),
        () => [...wiring.filter((w) => !(w.through && w.checks)).map((w) => w.fn + (w.through ? "" : " not through planOffThread")
                 + (w.checks ? "" : " not checking withdrawn")),
               ...Object.entries(wire13).filter(([, v]) => !v).map(([k]) => k
                 + (k === "askedAfterEach" && unasked.length ? " (no stand-down at its own level after: " + unasked.map((m) => m[1]).join(", ") + ")" : ""))]
              .join("; ") || "all eight callers wired; a Stop asked first and after each of planInsideChart's "
              + asked.length + " reads and plans");
  // 13b (2026-11-08). Each survey's own legs at the water it was cut for: Upload asks for them INSIDE its planning (a
  // wider read is a new chart, and they are built again from it), hands them to the worker AND to the search here, and
  // finds a refused leg's reason on the chart that refused it; the clearing's dry run routes as Upload does, with the card's
  // survey at its punch's cut; the red hops are put to the worker on the chart at that cut; and planOffThread sends each.
  // (the review, 2026-11-08: the search HERE asks for them again - `legsAt()` - since it runs later, on the chart as it is
  // then; and a survey's chart is the guard's only where that was built at or below its level - koAtLevel's `atMost`)
  const upS = grab("doUpload"), dryS = grab("uploadDryRun"), jrS = grab("judgeRedHops"), potS = grab("planOffThread");
  const upPlan = upS.slice(upS.indexOf("await planInsideChart("), upS.indexOf('}, "Upload");'));
  const wire13b = {
    // (2026-11-20, the survey window phase 4: a survey released from FAR is routed at its cut, which the read over its
    //  own window held - uploadTideRisk's `far`; every other survey as before: tests/survey_wait.js 16)
    uploadInside: /const legsAt = \(\) => \{ lk = surveyLegKos\(wps, farCard\); return lk \? \{svKo: lk\.svKo\} : undefined; \};/.test(upS)
                  && /const farCard = farSv \? \{sv: farSv, m: surveyCutM\(surveyById\(farSv\)\), waits: true\} : undefined;/.test(upS)
                  && /const ropts = legsAt\(\);/.test(upPlan),
    uploadBoth: /planOffThread\(\{op: "route", args: \{[^}]*transitAt: at, ropts\}\}/.test(upPlan) && /\(\) => routePlan\(start, wps, false, std, at, legsAt\(\)\)\)/.test(upPlan),
    uploadReasons: /const reasons=planLegReasons\(plan, lk\);/.test(upS) && /\+ planLegLevelsSay\(plan, lk\) \+ planShutIn\(plan\)\);/.test(upS) && !/legReasons\(plan\.unroutable\)/.test(upS),
    // (2026-11-19: and whether its cut waits for a start - cardRouteLevel's rule, tests/survey_window.js 5)
    dryCard: /const legsAt = \(\) => \{ const lk = surveyLegKos\(wps, \{sv, m: patFunnel && patFunnel\.cut \? patFunnel\.cut\.waterM : null,\s*waits: cutWaits\(patFunnel && patFunnel\.cut\)\}\);/.test(dryS)
             && /const ropts = legsAt\(\);/.test(dryS),
    dryBoth: /transitAt: at, ropts\}\}/.test(dryS) && /\(\) => routePlan\(start, wps, false, std, at, legsAt\(\)\)/.test(dryS),
    hopsAtCut: /const lv = cardRouteLevel\(\), buf/.test(jrS)
               && /return cutWaits\(c\) && Number\.isFinite\(\+c\.waterM\) \? \+c\.waterM : surveyRouteLevel\(c\.waterM\);/.test(grab("cardRouteLevel"))
               && /koAtLevel\(lv, true\)/.test(jrS) && /planOffThread\(\{op: "hops", ko: onKo, args: \{pairs\}\}/.test(jrS)
               && /koAtLevel\(m, true\)/.test(grab("surveyLegKos")),
    // (the re-review, 2026-11-08: each message asks on the chart as it is when it goes - the frame goes as it is then)
    hopsEachMessage: /if\(nogo\.ko !== base\)\{[\s\S]{0,200}?onChart\(\);\s*\}\s*const onBase = base, onKo = ko, onMid = mid;/.test(jrS),
    // the lane counts as held only what the worker held already or was sent (7f)
    heldTrue: /lane\.held = new Set\(keep\.filter\(\(k\) => lane\.held\.has\(k\) \|\| models\.some\(\(x\) => x\.id === k\)\)\);/.test(potS),
    sent: /for\(const \[sv, k\] of Object\.entries\(args\.ropts\.svKo\)\) svKo\[sv\] = ref\(k\);/.test(potS),
  };
  check("13b. THE WIRING OF EACH SURVEY'S OWN WATER: Upload builds its surveys' charts inside its planning and hands them to "
        + "the worker and to the search here alike, and finds a refused leg's reason on the chart that refused it, its banner "
        + "naming the level; the clearing's dry run routes as Upload does, the card's survey at its punch's cut; the red hops "
        + "go to the worker on the chart at that cut; planOffThread sends each survey's model by reference",
        () => Object.values(wire13b).every(Boolean),
        () => Object.entries(wire13b).filter(([, v]) => !v).map(([k]) => k).join(", ") || "all wired");

  page.close();
  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
