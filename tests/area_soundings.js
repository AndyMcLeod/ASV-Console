#!/usr/bin/env node
// A WRECK, AN OBSTRUCTION OR A ROCK CHARTED AS AN AREA IS PASSED OVER ON ITS SOUNDING, AS THE POINT IS.
//
//   node tests/area_soundings.js
//
// THE QUESTION THAT FOUND IT (Andy, 2027-01-01): "during path planning if there is a wreck or rock on the path, but it
// is deep enough to not interfere with the ASV, does the ASV still act to avoid running it over?" For a hazard charted
// as a POINT the answer had been no since 2026-09-09: a trusted charted sounding that clears her floor by a meter at
// the live water level takes the point out of the keep-out model (keepouts.js hazPassable). For the same object
// charted as an AREA the answer was yes, always: buildKeepouts kept every hazard area as land and never read its
// sounding. Run on the default hull, a fish haven 400 m square with 19.8 m charted over it turned a 3,000 m leg into
// 3,928 m, 834 m off its edge, and a survey line across it was cut in two. In his own cached charts 72 obstruction
// areas and 11 wreck areas carry a sounding, and 33 and 3 of them clear the default hull's floor by the meter.
// His answer to whether they should be passed: "Pass them over".
//
// WHAT CHANGED. hazPassable takes the three classes of HAZ_SOUNDED_AREA (Wreck_area, Obstruction_area,
// Underwater_Awash_Rock_area) by the test it gives the points. buildKeepouts leaves out an area that passes and counts
// it once in `passed`. deepKeepouts holds as margin water an area passed at her floor whose sounding does not clear
// the deep-water margin too, so deep water first prefers a way round it where there is one. The keep-out layer does
// not draw an area the model leaves out (chartlayers.js drawNogo, on the page and in the chart worker); the chart
// layer still draws it. A hazard charted as a line, and an area that stands at the surface (a platform, an
// aquaculture site, a fishing facility), are kept out whatever their sounding, as before.
//
// THE CHECKS
//   1-1g    the rule, on each of the three classes: the sounding, its trust, the water level, the chart's datum, the
//           operator's Min depth, and the classes it never reaches
//   2-2h    the keep-out model: out of it and counted once, the controls still in it, the toggles, the tide
//   3       a survey line across it is not cut (the page's own clipLine)
//   4-4h    the margin layer: which areas are margin water, its words, its toggles, the tier with no margin
//   5-5d    the planner, run for real: straight over, round the one with no sounding, round margin water where
//           there is deeper water, through it and said where there is none
//   6-6d    the drawing: the keep-out layer agrees with the model case by case, the chart layer draws both, and
//           the page and the chart worker both hand the drawing the test
//
// PROVEN BY MUTATION: 49 seeded faults, one at a time in a sidecar copy of static/ and tests/, each caught by a check
// that names it - 36 in keepouts.js (15 in the rule, 5 in the model, 16 in the margin layer), 4 in chartlayers.js, 5 in
// the chart worker and 4 in the page. With this suite they are caught by tests/layer_worker.js 1 and 4 and
// tests/enc_cache.js 11 and 11b, which hold the drawing from the worker's and the cache's side. The handoff entry for
// this change in HANDOFF_ARCHIVE.md lists each one and the checks it fails. (ASV_APP and ASV_HTML point this suite at
// a sidecar.)

"use strict";

// --- crash guard: a throw outside a check() must still REPORT ------------------------
// check() turns a throw inside its own thunk into a failed check. The setup is not inside
// one - requiring the modules, reading the page, building a world - and a throw there would
// end the process before a FAIL line printed. To anything reading the output, "no FAIL
// lines" and "the process died" are the same, so a seeded fault that crashed this suite
// would be counted as one it missed. It is reported instead, in the usual format.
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
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const JS = (f) => path.join(APP, "static", "js", f);
const { V, nogo, sea } = require(JS("state.js"));
const { planeFrame, llEN } = require(JS("geodesy.js"));
const CH = require(JS("chart.js"));
const K = require(JS("keepouts.js"));
const P = require(JS("passage.js"));
const CL = require(JS("chartlayers.js"));
// ASV_HTML points this at a sidecar copy of the page for a mutation run.
const ASV_HTML = process.env.ASV_HTML || path.join(APP, "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const WORKER = fs.readFileSync(JS("skin_worker.js"), "utf8").split("\r\n").join("\n");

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

// ── THE HULL AND THE WATER ──────────────────────────────────────────────────────────────────────────────────────────
// The default hull's own floor is 3.15 m. The operator's Min depth of 4.0 m is the deeper, so it is the floor in force
// (chart.js nogoDR). Every boundary below is then a number a float holds exactly: a sounding passes from 5.0 m (the
// floor and WRECK_CLEAR_MARGIN_M) and clears the deep-water margin from 7.0 m (DEEP_MARGIN_M more).
V.NOGO_MIN_DEPTH_M = 3.15; V.OPER_MIN_DEPTH_M = 4.0; V.NOGO_BUFFER_M = 5; V.WRECK_RADIUS_M = 10;
V.AIR_DRAFT_M = 2.85; V.OVERHEAD_CLEARANCE_M = 1.0;
sea.waterOffset = 0;
const FLOOR_M = CH.nogoDR().min;
const PASS_M = FLOOR_M + K.WRECK_CLEAR_MARGIN_M;                  // 5.0: the least sounding that passes
const DEEP_M = FLOOR_M + K.DEEP_MARGIN_M + K.WRECK_CLEAR_MARGIN_M;   // 7.0: the least sounding the margin is kept over
const BUFFER_M = 5;
const ENF = { land: true, depth: true, haz: true, area: false, wreck: true, chan: true };
const AREA_CLASSES = ["Wreck_area", "Obstruction_area", "Underwater_Awash_Rock_area"];

// ── A WORLD OF ITS OWN: open water 10 to 20 m deep, laid out in a local plane ──────────────────────────────────────
const GF = planeFrame({ lat: 42.0, lon: -70.0 });
const LLc = (e, n) => { const q = GF.fromEN(e, n); return [q.lon, q.lat]; };
const gll = (e, n) => { const q = GF.fromEN(e, n); return { lat: q.lat, lon: q.lon }; };
const ringLL = (e0, n0, e1, n1) => [LLc(e0, n0), LLc(e1, n0), LLc(e1, n1), LLc(e0, n1), LLc(e0, n0)];
const ringEN = (e0, n0, e1, n1) => [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }];
const hazArea = (cls, box, props, extra) => ({ role: "hazard_area", cls, props: props || {},
  geometry: { type: "Polygon", coordinates: [ringLL(...box)] }, ...(extra || {}) });
const hazAreaTwo = (cls, boxA, boxB, props) => ({ role: "hazard_area", cls, props: props || {},
  geometry: { type: "MultiPolygon", coordinates: [[ringLL(...boxA)], [ringLL(...boxB)]] } });
const hazLine = (cls, e0, n0, e1, n1, props) => ({ role: "hazard_line", cls, props: props || {},
  geometry: { type: "LineString", coordinates: [LLc(e0, n0), LLc(e1, n1)] } });
const hazPointTwo = (cls, a, b, props) => ({ role: "hazard_point", cls, props: props || {},
  geometry: { type: "MultiPoint", coordinates: [LLc(...a), LLc(...b)] } });
const depthArea = (d1, d2, box) => ({ role: "depth_area", cls: "Depth_Area", props: { DRVAL1: d1, DRVAL2: d2 },
  geometry: { type: "Polygon", coordinates: [ringLL(...box)] } });
const land = (box) => ({ role: "land", cls: "Land_Area", props: {}, geometry: { type: "Polygon", coordinates: [ringLL(...box)] } });
const sounding = (e, n, d) => ({ role: "sounding", cls: "Sounding_point", props: {}, geometry: { type: "Point", coordinates: [...LLc(e, n), d] } });
const SEA = depthArea(10, 20, [-6000, -6000, 6000, 6000]);
const GBOX = (() => { const a = GF.fromEN(-5500, -5500), b = GF.fromEN(5500, 5500); return { W: a.lon, S: a.lat, E: b.lon, N: b.lat }; })();

// The area every check but a few lays on the leg: 400 m square about the origin. Its real shape is one of his own
// charts' fish havens, with the attributes that chart gives it (a least depth of safe clearance, always under water).
const HAVEN = [-200, -200, 200, 200];
const HAVEN_RING = ringEN(...HAVEN);
const FISH_HAVEN = { VALSOU: 19.8, WATLEV: 3, QUASOU: "7", CATOBS: "fish haven" };
const A = gll(-1500, 0), B = gll(1500, 0);

/** The keep-out model and its margin layer for `feats`, as the page builds them (rebuildNogo): at the floor in force. */
const build = (feats, enf = ENF, waterM) => {
  const dr = CH.nogoDR();
  const ko = CH.buildKeepouts(GF, enf, dr, feats, waterM);
  ko.margin = CH.buildMargin(GF, enf, dr, feats, waterM, ko);
  return ko;
};
const inModel = (ko, cls) => ko.polys.filter((q) => q.cls === cls).length;
const inMargin = (ko, cls) => ko.margin.polys.filter((q) => q.cls === cls).length;

// a route's samples, its length, its meters inside a ring, and how near it comes to a ring from outside
const sampled = (route, step = 2) => { const out = [], en = route.map((q) => GF.toEN(q));
  for (let i = 1; i < en.length; i++) { const a = en[i - 1], b = en[i], n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n) / step));
    for (let k = 0; k <= n; k++) out.push({ e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n }); } return out; };
const lenOf = (route) => { let L = 0; for (let i = 1; i < route.length; i++) { const a = GF.toEN(route[i - 1]), b = GF.toEN(route[i]); L += Math.hypot(b.e - a.e, b.n - a.n); } return L; };
const pip = (p, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
  if ((ring[i].n > p.n) !== (ring[j].n > p.n) && p.e < (ring[j].e - ring[i].e) * (p.n - ring[i].n) / (ring[j].n - ring[i].n) + ring[i].e) c = !c; return c; };
const metersIn = (route, ring) => { let m = 0; const s = sampled(route); for (let i = 1; i < s.length; i++) if (pip(s[i], ring)) m += Math.hypot(s[i].e - s[i - 1].e, s[i].n - s[i - 1].n); return m; };
const segDist = (p, a, b) => { const dx = b.e - a.e, dy = b.n - a.n, L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / L2)) : 0; return Math.hypot(p.e - a.e - t * dx, p.n - a.n - t * dy); };
const offRing = (route, ring) => { let m = Infinity; for (const p of sampled(route)) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) m = Math.min(m, segDist(p, ring[j], ring[i])); return m; };
const f0 = (x) => (x == null ? "null" : String(Math.round(x)));

console.log("A wreck, an obstruction or a rock charted as an AREA, and the sounding charted over it:");
console.log("  (floor " + FLOOR_M + " m: a sounding passes from " + PASS_M + " m, and the deep-water margin is kept over it from " + DEEP_M + " m)");

// ── 1. THE RULE ─────────────────────────────────────────────────────────────────────────────────────────────────────
{
  // what the chart says of the object, and whether she may be over it
  const RULE = [
    ["15 m", { VALSOU: 15 }, true],
    ["the floor and the margin exactly, " + PASS_M + " m", { VALSOU: PASS_M }, true],
    ["a centimeter under them", { VALSOU: PASS_M - 0.01 }, false],
    ["no sounding", {}, false],
    ["a sounding that is text", { VALSOU: "15" }, false],
    ["15 m the chart calls doubtful (QUASOU 3)", { VALSOU: 15, QUASOU: "3" }, false],
    ["15 m the chart calls unreliable (QUASOU 4)", { VALSOU: 15, QUASOU: "4" }, false],
    ["15 m only reported, not surveyed (QUASOU 8)", { VALSOU: 15, QUASOU: "8" }, false],
    ["15 m only reported, not confirmed (QUASOU 9)", { VALSOU: 15, QUASOU: "9" }, false],
    ["15 m, the least depth known (QUASOU 6)", { VALSOU: 15, QUASOU: "6" }, true],
    ["his chart's fish haven: 19.8 m of safe clearance, always under water", FISH_HAVEN, true],
    ["15 m on an object partly out at high water (WATLEV 1)", { VALSOU: 15, WATLEV: 1 }, false],
    ["15 m on an object always dry (WATLEV 2)", { VALSOU: 15, WATLEV: 2 }, false],
    ["15 m on an object that floats (WATLEV 7)", { VALSOU: 15, WATLEV: 7 }, false],
    ["15 m on an object always under water (WATLEV 3)", { VALSOU: 15, WATLEV: 3 }, true],
  ];
  const wrong = [];
  for (const cls of AREA_CLASSES) for (const [say, props, want] of RULE) {
    const got = CH.hazPassable(hazArea(cls, HAVEN, props));
    if (got !== want) wrong.push(cls + ", " + say + ": " + got);
  }
  check("1. THE RULE: a wreck, an obstruction or a rock charted as an area is passed over on the test a point is - a charted "
        + "sounding, a number, that the chart stands behind, over an object it does not put at the surface, clearing her floor "
        + "by " + K.WRECK_CLEAR_MARGIN_M + " m (" + RULE.length + " cases on each of the three classes; before, none passed)",
        () => wrong.length === 0,
        () => (wrong.length ? "WRONG: " + wrong.join("; ") : AREA_CLASSES.length * RULE.length + " cases"));

  check("1b. ... and the three classes are the whole of it (HAZ_SOUNDED_AREA)",
        () => [...K.HAZ_SOUNDED_AREA].sort().join() === AREA_CLASSES.slice().sort().join(),
        () => [...K.HAZ_SOUNDED_AREA].sort().join(", "));

  // the areas that stand at the surface, and every hazard charted as a line: no sounding passes one
  const NEVER = [
    hazArea("Offshore_Platform_area", HAVEN, { VALSOU: 15 }), hazArea("Marine_Farm_Culture_area", HAVEN, { VALSOU: 15 }),
    hazArea("Fishing_Facility_area", HAVEN, { VALSOU: 15 }),
    hazLine("Obstruction_line", 0, -200, 0, 200, { VALSOU: 15 }), hazLine("Marine_Farm_Culture_line", 0, -200, 0, 200, { VALSOU: 15 }),
    hazLine("Fishing_Facility_line", 0, -200, 0, 200, { VALSOU: 15 }), hazLine("Oil_Barrier_line", 0, -200, 0, 200, { VALSOU: 15 }),
  ];
  const passedNever = NEVER.filter((f) => CH.hazPassable(f)).map((f) => f.cls);
  check("1c. NO OTHER AREA AND NO LINE REACHES THE TEST: a platform, an aquaculture site and a fishing facility stand at the "
        + "surface, and a hazard charted as a line is a barrier - 15 m charted on each passes none of them",
        () => passedNever.length === 0,
        () => (passedNever.length ? "PASSED: " + passedNever.join(", ") : NEVER.length + " classes, none passed"));

  // the live water level, through the page's own seam (sea.waterOffset)
  const at = (level, vs, extra) => { sea.waterOffset = level; try { return CH.hazPassable(hazArea("Obstruction_area", HAVEN, { VALSOU: vs }, extra)); } finally { sea.waterOffset = 0; } };
  check("1d. AT THE LIVE WATER LEVEL: 4.6 m charted is not enough at datum and is with half a meter of tide on it; 5.2 m is "
        + "enough at datum and not with the water half a meter under it",
        () => at(0, 4.6) === false && at(0.5, 4.6) === true && at(0, 5.2) === true && at(-0.5, 5.2) === false,
        () => [at(0, 4.6), at(0.5, 4.6), at(0, 5.2), at(-0.5, 5.2)].join(", "));
  check("1e. A CHART THAT IS NOT ON THE TIDE'S DATUM IS READ AS CHARTED: on a river chart the same tide adds nothing to 4.6 m "
        + "and takes nothing from 5.2 m",
        () => at(0.5, 4.6, { band: "enc_river" }) === false && at(-0.5, 5.2, { band: "enc_river" }) === true,
        () => [at(0.5, 4.6, { band: "enc_river" }), at(-0.5, 5.2, { band: "enc_river" })].join(", "));
  check("1f. ... and a depth charted below a mean level has half a meter taken off it first: 5.4 m does not pass, 5.5 m does",
        () => at(0, 5.4, { band: "enc_nl", mean_level: true }) === false && at(0, 5.5, { band: "enc_nl", mean_level: true }) === true,
        () => [at(0, 5.4, { band: "enc_nl", mean_level: true }), at(0, 5.5, { band: "enc_nl", mean_level: true })].join(", "));

  // the floor is the deeper of the hull's and the operator's
  const hullOnly = (() => { V.OPER_MIN_DEPTH_M = 0; try { return CH.hazPassable(hazArea("Wreck_area", HAVEN, { VALSOU: 4.5 })); } finally { V.OPER_MIN_DEPTH_M = 4.0; } })();
  check("1g. HER FLOOR IS THE DEEPER OF THE HULL'S AND THE OPERATOR'S Min depth: 4.5 m over a wreck area passes the hull's own "
        + "3.15 m and not the operator's 4.0 m",
        () => hullOnly === true && CH.hazPassable(hazArea("Wreck_area", HAVEN, { VALSOU: 4.5 })) === false,
        () => "hull's floor alone: " + hullOnly + "; with Min depth 4.0: " + CH.hazPassable(hazArea("Wreck_area", HAVEN, { VALSOU: 4.5 })));
}

// ── 2. THE KEEP-OUT MODEL ───────────────────────────────────────────────────────────────────────────────────────────
{
  const over = build([SEA, hazArea("Obstruction_area", HAVEN, FISH_HAVEN)]);
  const none = build([SEA, hazArea("Obstruction_area", HAVEN, { CATOBS: "fish haven" })]);
  const mid = { e: 0, n: 0 };
  check("2. OUT OF THE MODEL: a fish haven 400 m square with 19.8 m charted over it is no keep-out - not in the model's "
        + "areas, not counted among its keep-outs, a point inside it is water, a leg straight across it is clear, and the "
        + "guard's clearance reads nothing there (was: land, and a 3,000 m leg routed 3,928 m round it)",
        () => inModel(over, "Obstruction_area") === 0 && over.polys.length === 0 && over.classed === 0
              && CH.blocked(mid, over, BUFFER_M) === false && CH.blockedInfo(mid, over, BUFFER_M) == null
              && CH.legClear(A, B, GF, over, BUFFER_M) === true && CH.clearanceM(mid, over, 500) >= 500,
        () => "areas " + over.polys.length + ", classed " + over.classed + ", blocked " + CH.blocked(mid, over, BUFFER_M)
              + ", leg " + (CH.legClear(A, B, GF, over, BUFFER_M) ? "clear" : "REFUSED") + ", clearance " + f0(CH.clearanceM(mid, over, 500)) + " m");
  check("2b. ... AND THE MODEL SAYS SO: it is counted in `passed`, which the Nogo row reads out (\"Passed over: 1 charted "
        + "hazard\"), and a point hazard the chart passes is counted with it",
        () => over.passed === 1
              && build([SEA, hazArea("Wreck_area", HAVEN, { VALSOU: 15 }), hazPointTwo("Underwater_Awash_Rock_point", [600, 0], [700, 0], { VALSOU: 15 })]).passed === 3,
        () => "the haven alone: " + over.passed + "; a wreck area and a rock charted at two points: "
              + build([SEA, hazArea("Wreck_area", HAVEN, { VALSOU: 15 }), hazPointTwo("Underwater_Awash_Rock_point", [600, 0], [700, 0], { VALSOU: 15 })]).passed);
  const two = build([SEA, hazAreaTwo("Obstruction_area", [-200, -200, -50, 200], [50, -200, 200, 200], FISH_HAVEN)]);
  check("2c. ... ONCE, however many pieces the chart draws it in: an obstruction of two rings is one hazard passed over",
        () => two.passed === 1 && two.polys.length === 0,
        () => "passed " + two.passed + ", areas " + two.polys.length);
  check("2d. THE CONTROL: the same area with NO sounding is a keep-out as it always was - in the model as a charted hazard, "
        + "a point inside it refused, the leg across it refused, the guard's clearance 0 inside it",
        () => inModel(none, "Obstruction_area") === 1 && none.passed === 0 && none.classed === 1
              && CH.blocked(mid, none, BUFFER_M) === true && CH.blockedInfo(mid, none, BUFFER_M).kind === "a charted hazard"
              && CH.legClear(A, B, GF, none, BUFFER_M) === false && CH.clearanceM(mid, none, 500) === 0,
        () => "areas " + none.polys.length + ", passed " + none.passed + ", kind " + ((CH.blockedInfo(mid, none, BUFFER_M) || {}).kind)
              + ", clearance " + CH.clearanceM(mid, none, 500));
  // every case of the rule, through the model: in it exactly when the rule does not pass it
  const cases = [{ VALSOU: PASS_M }, { VALSOU: PASS_M - 0.01 }, { VALSOU: 15, QUASOU: "4" }, { VALSOU: 15, WATLEV: 2 }, { VALSOU: "15" }, {}];
  const disagree = [];
  for (const cls of AREA_CLASSES) for (const props of cases) {
    const f = hazArea(cls, HAVEN, props), ko = build([SEA, f]);
    if ((inModel(ko, cls) === 0) !== CH.hazPassable(f) || ko.passed !== (CH.hazPassable(f) ? 1 : 0)) disagree.push(cls + " " + JSON.stringify(props));
  }
  check("2e. THE MODEL FOLLOWS THE RULE, case by case: each of the three classes is out of it exactly when its sounding passes, "
        + "at the boundary, untrusted, at the surface, as text and with none",
        () => disagree.length === 0,
        () => (disagree.length ? "DISAGREE: " + disagree.join("; ") : AREA_CLASSES.length * cases.length + " cases"));
  // the controls that never pass
  const surface = build([SEA, hazArea("Offshore_Platform_area", [-200, -200, -100, 200], { VALSOU: 15 }),
    hazArea("Marine_Farm_Culture_area", [-50, -200, 50, 200], { VALSOU: 15 }), hazArea("Fishing_Facility_area", [100, -200, 200, 200], { VALSOU: 15 }),
    hazLine("Obstruction_line", 400, -200, 400, 200, { VALSOU: 15 })]);
  check("2f. WHAT STANDS AT THE SURFACE, AND A LINE, STAY: a platform, an aquaculture site and a fishing facility charted as "
        + "areas, and an obstruction charted as a line, each with 15 m beside it, are all four in the model and none is passed",
        () => surface.polys.length === 3 && surface.lines.length === 1 && surface.passed === 0
              && surface.polys.map((q) => q.kind).join("|") === "an offshore platform|an aquaculture site|a fishing facility"
              && CH.legClear(A, B, GF, surface, BUFFER_M) === false,
        () => "areas " + surface.polys.map((q) => q.kind).join(", ") + "; lines " + surface.lines.length + "; passed " + surface.passed);
  // the toggles
  const wreckOver = hazArea("Wreck_area", HAVEN, { VALSOU: 15 }), wreckNone = hazArea("Wreck_area", HAVEN, {});
  const landOff = build([SEA, wreckOver], { ...ENF, land: false });
  const wreckOffOver = build([SEA, wreckOver], { ...ENF, wreck: false }), wreckOffNone = build([SEA, wreckNone], { ...ENF, wreck: false });
  const hazOff = build([SEA, wreckOver, hazArea("Obstruction_area", [400, -200, 600, 200], {})], { ...ENF, haz: false });
  check("2g. THE TOGGLES, AND WHAT IS COUNTED: with Land / shore / docks off the model would not hold the area at all, so it "
        + "is not counted as passed; with Shipwrecks off a wreck area the chart passes is counted as passed and one with no "
        + "sounding as disregarded; Aids & hazards does not govern an area",
        () => landOff.passed === 0 && landOff.polys.length === 0
              && wreckOffOver.passed === 1 && wreckOffOver.wrecksOff === 0
              && wreckOffNone.passed === 0 && wreckOffNone.wrecksOff === 1 && wreckOffNone.polys.length === 0
              && hazOff.passed === 1 && inModel(hazOff, "Obstruction_area") === 1 && inModel(hazOff, "Wreck_area") === 0,
        () => "land off: passed " + landOff.passed + "; wrecks off: passed " + wreckOffOver.passed + " / disregarded " + wreckOffOver.wrecksOff
              + " with a sounding, " + wreckOffNone.passed + " / " + wreckOffNone.wrecksOff + " with none; hazards off: passed " + hazOff.passed
              + ", obstruction areas kept " + inModel(hazOff, "Obstruction_area"));
  // a model built at another water level than the live one (a passage's section, a punch at a tide)
  const f52 = hazArea("Obstruction_area", HAVEN, { VALSOU: 5.2 });
  check("2h. A MODEL BUILT FOR ANOTHER WATER LEVEL ASKS AT THAT LEVEL: 5.2 m over the area is passed in a model at datum and "
        + "is a keep-out in one built for water half a meter under it, the live level unchanged",
        () => inModel(build([SEA, f52]), "Obstruction_area") === 0 && inModel(build([SEA, f52], ENF, -0.5), "Obstruction_area") === 1
              && sea.waterOffset === 0,
        () => "at datum " + inModel(build([SEA, f52]), "Obstruction_area") + " area(s), at -0.5 m " + inModel(build([SEA, f52], ENF, -0.5), "Obstruction_area"));
}

// ── 3. A SURVEY LINE ACROSS IT ──────────────────────────────────────────────────────────────────────────────────────
{
  // the page's own clipLine, which Punch Out trims every line with, over the model Punch Out builds ({min, max: 0})
  const clipLine = new Function("llEN", "blocked", grab("clipLine") + "\nreturn clipLine;")(llEN, CH.blocked);
  const runs = (ko) => clipLine(gll(-500, 0), gll(500, 0), GF, ko, BUFFER_M).map((s) => Math.round(lenOf(s)));
  const whole = runs(build([SEA, hazArea("Obstruction_area", HAVEN, FISH_HAVEN)]));
  const cut = runs(build([SEA, hazArea("Obstruction_area", HAVEN, {})]));
  check("3. A SURVEY LINE ACROSS IT IS NOT CUT: a 1,000 m line over the fish haven is one run its whole length, where the "
        + "same area with no sounding cuts it into a run either side",
        () => whole.length === 1 && whole[0] >= 998 && cut.length === 2 && cut.every((m) => m < 300),
        () => "with 19.8 m over it " + JSON.stringify(whole) + " m; with no sounding " + JSON.stringify(cut) + " m");
}

// ── 4. THE MARGIN LAYER ─────────────────────────────────────────────────────────────────────────────────────────────
{
  const at = (cls, vs, extra) => build([SEA, hazArea(cls, HAVEN, vs == null ? {} : { VALSOU: vs, ...(extra || {}) })]);
  const six = at("Obstruction_area", 6.0);
  const q = six.margin.polys[0] || {};
  check("4. MARGIN WATER: an obstruction area with 6.0 m over it is passed over at her " + FLOOR_M + " m floor and does not "
        + "clear the " + K.DEEP_MARGIN_M + " m deep-water margin, so it is in the margin layer - one area, the chart's own "
        + "extent, with no berth, not the river's, nothing of it in the model itself",
        () => inModel(six, "Obstruction_area") === 0 && six.passed === 1 && six.margin.polys.length === 1
              && q.cls === "Obstruction_area" && q.ring.length === 5 && q.berth == null && q.river == null
              && six.margin.points.length === 0 && six.margin.lines.length === 0 && six.margin.sayOnly.length === 0
              && six.margin.counts.hazAreas === 1 && six.margin.counts.areas === 0,
        () => "margin areas " + six.margin.polys.length + " (" + q.cls + "), counts " + JSON.stringify(six.margin.counts));
  const kinds = AREA_CLASSES.map((cls) => (at(cls, 6.0).margin.polys[0] || {}).kind);
  check("4b. ITS WORDS: what each of the three is called where a plan or a refusal names it",
        () => JSON.stringify(kinds) === JSON.stringify(["a charted wreck with less than 2 m over her floor",
          "a charted obstruction with less than 2 m over her floor", "a charted rock with less than 2 m over her floor"]),
        () => JSON.stringify(kinds));
  const edge = [["a centimeter under the pass, " + (PASS_M - 0.01), PASS_M - 0.01, 1, 0], ["the pass exactly, " + PASS_M, PASS_M, 0, 1],
    ["a centimeter under the margin, " + (DEEP_M - 0.01), DEEP_M - 0.01, 0, 1], ["the margin exactly, " + DEEP_M, DEEP_M, 0, 0],
    ["19.8", 19.8, 0, 0], ["no sounding", null, 1, 0]];
  const wrongEdge = [];
  for (const cls of AREA_CLASSES) for (const [say, vs, model, margin] of edge) {
    const ko = at(cls, vs);
    if (inModel(ko, cls) !== model || inMargin(ko, cls) !== margin) wrongEdge.push(cls + " " + say + ": model " + inModel(ko, cls) + ", margin " + inMargin(ko, cls));
  }
  check("4c. IN ONE PLACE OR NEITHER, NEVER BOTH: an area the model holds is a keep-out already and no margin water; one "
        + "passed over is margin water until its sounding clears the margin too, and from there it is neither",
        () => wrongEdge.length === 0,
        () => (wrongEdge.length ? "WRONG: " + wrongEdge.join("; ") : AREA_CLASSES.length * edge.length + " cases"));
  const untrusted = at("Obstruction_area", 6.0, { QUASOU: "4" });
  const platform = build([SEA, hazArea("Offshore_Platform_area", HAVEN, { VALSOU: 6.0 })]);
  check("4d. ... and a sounding the chart does not stand behind makes none: 6.0 m called unreliable leaves the area a keep-out "
        + "and out of the layer, and a platform charted with 6.0 m is a keep-out and never margin water",
        () => inModel(untrusted, "Obstruction_area") === 1 && untrusted.margin.polys.length === 0
              && inModel(platform, "Offshore_Platform_area") === 1 && platform.margin.polys.length === 0,
        () => "unreliable: model " + inModel(untrusted, "Obstruction_area") + ", margin " + untrusted.margin.polys.length
              + "; platform: model " + inModel(platform, "Offshore_Platform_area") + ", margin " + platform.margin.polys.length);
  const both = [SEA, hazArea("Wreck_area", [-200, -200, -50, 200], { VALSOU: 6.0 }), hazArea("Obstruction_area", [50, -200, 200, 200], { VALSOU: 6.0 })];
  const mLand = build(both, { ...ENF, land: false }), mWreck = build(both, { ...ENF, wreck: false }), mHaz = build(both, { ...ENF, haz: false });
  check("4e. ITS TOGGLES: Land / shore / docks off takes both out of the layer, as it takes them out of the model; Shipwrecks "
        + "off takes the wreck area alone; Aids & hazards does not govern an area",
        () => mLand.margin.polys.length === 0 && inMargin(mWreck, "Wreck_area") === 0 && inMargin(mWreck, "Obstruction_area") === 1
              && mHaz.margin.polys.length === 2,
        () => "land off " + mLand.margin.polys.length + "; wrecks off " + mWreck.margin.polys.map((x) => x.cls).join(", ")
              + "; hazards off " + mHaz.margin.polys.length);
  const tide = (level) => { const ko = build([SEA, hazArea("Obstruction_area", HAVEN, { VALSOU: 6.8 })], ENF, level); return ko.margin.polys.length; };
  check("4f. AT THE WATER THE MODEL IS BUILT FOR: 6.8 m over the area is margin water at datum and is not with 0.3 m of tide "
        + "on it",
        () => tide(0) === 1 && tide(0.3) === 0,
        () => "at datum " + tide(0) + ", at +0.3 m " + tide(0.3));
  // the tier with no margin: the survey window's wait point asks the layer at 0 (chart.js buildMargin's marginM)
  const sixFeats = [SEA, hazArea("Obstruction_area", HAVEN, { VALSOU: 6.0 })];
  const ko0 = CH.buildKeepouts(GF, ENF, CH.nogoDR(), sixFeats);
  const tier0 = CH.buildMargin(GF, ENF, CH.nogoDR(), sixFeats, undefined, ko0, 0, Infinity);
  check("4g. ASKED WITH NO MARGIN (the survey window's wait point), THE LAYER HOLDS NONE OF THEM: what the floor passes, a "
        + "margin of nothing passes too",
        () => tier0.polys.length === 0 && tier0.counts.hazAreas === 0,
        () => "areas " + tier0.polys.length + ", counts " + JSON.stringify(tier0.counts));
  // a shoal sounding inside the area adds nothing once its berth lies wholly within it
  const inside = build([SEA, hazArea("Obstruction_area", HAVEN, { VALSOU: 6.0 }), sounding(0, 0, 5.5), sounding(180, 0, 5.5)]);
  check("4h. A SHOAL SOUNDING WHOSE " + K.DEEP_BERTH_M + " m BERTH LIES WHOLLY INSIDE THE AREA ADDS NOTHING, as inside any "
        + "margin area: of two soundings of 5.5 m, the one at its middle is not kept and the one 20 m inside its edge is",
        () => inside.margin.counts.soundings === 1 && inside.margin.points.length === 1 && Math.abs(GF.toEN(gll(180, 0)).e - inside.margin.points[0].e) < 0.01,
        () => "soundings kept " + inside.margin.counts.soundings + ", at e = " + inside.margin.points.map((p) => f0(p.e)).join(", "));
}

// ── 5. THE PLANNER, RUN FOR REAL ────────────────────────────────────────────────────────────────────────────────────
{
  const planOver = (feats, from = A, to = B) => {
    const ko = build(feats);
    Object.assign(nogo, { ready: true, frame: GF, ko, buffer: BUFFER_M, bbox: GBOX, unread: null, ais: null });
    const r = P.planNogoRoute(from, to, {});
    return { ko, r, route: r.error ? null : [from, ...r.route] };
  };
  const say = (x) => (x.r.error ? "REFUSED: " + x.r.error
    : "route " + f0(lenOf(x.route)) + " m, " + f0(metersIn(x.route, HAVEN_RING)) + " m of it inside the area, "
      + (metersIn(x.route, HAVEN_RING) > 0 ? "" : f0(offRing(x.route, HAVEN_RING)) + " m off its edge, ")
      + "deep water first: " + (P.deepNote(x.r.deep) || "the margin kept the whole way"));

  const over = planOver([SEA, hazArea("Obstruction_area", HAVEN, FISH_HAVEN)]);
  check("5. STRAIGHT OVER IT: a Go-To whose line crosses the fish haven is planned along the line, 400 m of it inside the "
        + "area, and the plan says the margin is kept the whole way (was: 3,928 m, 834 m off the area's edge)",
        () => !over.r.error && lenOf(over.route) <= 3001 && metersIn(over.route, HAVEN_RING) >= 396
              && over.r.deep && over.r.deep.runs.length === 0 && P.deepNote(over.r.deep) === "",
        () => say(over));

  const round = planOver([SEA, hazArea("Obstruction_area", HAVEN, {})]);
  check("5b. THE CONTROL: the same area with no sounding is routed round, her buffer or more off its edge",
        () => !round.r.error && metersIn(round.route, HAVEN_RING) === 0 && offRing(round.route, HAVEN_RING) >= BUFFER_M - 0.5
              && lenOf(round.route) > 3050,
        () => say(round));

  const marginal = planOver([SEA, hazArea("Obstruction_area", HAVEN, { VALSOU: 6.0 })]);
  check("5c. DEEP WATER FIRST: with 6.0 m over it - passed over at her floor, under the margin - and deeper water all round, "
        + "she is taken round the area, clear of it by her buffer, and the plan says the margin is kept the whole way; "
        + "the model itself still holds nothing there",
        () => !marginal.r.error && metersIn(marginal.route, HAVEN_RING) === 0 && offRing(marginal.route, HAVEN_RING) >= BUFFER_M - 0.5
              && lenOf(marginal.route) > 3001 && marginal.r.deep && marginal.r.deep.runs.length === 0
              && marginal.ko.polys.length === 0 && CH.legClear(A, B, GF, marginal.ko, BUFFER_M) === true,
        () => say(marginal));

  // a channel 300 m wide between two shores, and the same margin water from shore to shore across it: no deeper way
  const SHORES = [land([-2500, 150, 2500, 2500]), land([-2500, -2500, 2500, -150])];
  const BAR = [-100, -400, 100, 400], BAR_RING = ringEN(...BAR);
  const through = planOver([SEA, ...SHORES, hazArea("Obstruction_area", BAR, { VALSOU: 6.0 })]);
  const runs = (through.r.deep && through.r.deep.runs) || [];
  check("5d. A PREFERENCE, NOT A WALL: across a channel the same margin water fills from shore to shore there is no deeper "
        + "way, so she is planned through it - and the plan says so: one stretch with the margin not kept, about the area's "
        + "200 m, with no deeper way",
        () => !through.r.error && metersIn(through.route, BAR_RING) >= 190 && runs.length === 1 && runs[0].why === "none"
              && runs[0].m >= 190 && runs[0].m <= 260
              && /^deep water first: .* with the margin not kept \(1 with no deeper way\)$/.test(P.deepNote(through.r.deep)),
        () => (through.r.error ? "REFUSED: " + through.r.error
          : "route " + f0(lenOf(through.route)) + " m, " + f0(metersIn(through.route, BAR_RING)) + " m inside the area; " + P.deepNote(through.r.deep)
            + "; runs " + JSON.stringify(runs.map((r) => ({ m: Math.round(r.m), why: r.why })))));
}

// ── 6. THE DRAWING ──────────────────────────────────────────────────────────────────────────────────────────────────
{
  // a context that records every filled path with the color it was filled in; 10 m to the pixel, the origin at its middle
  const KX = 111320 * Math.cos(42.0 * Math.PI / 180);
  const toScreen = (lat, lon) => ({ x: 400 + (lon + 70.0) * KX / 10, y: 300 - (lat - 42.0) * 111320 / 10 });
  const recorder = () => {
    const fills = []; let pts = [];
    const none = () => {};
    const ctx = { canvas: { width: 800, height: 600 }, fillStyle: "", strokeStyle: "", lineWidth: 0, font: "", textAlign: "", textBaseline: "",
      save: none, restore: none, clip: none, rect: none, setLineDash: none, fillRect: none, strokeRect: none, fillText: none, arc: none,
      stroke: none, closePath: none, beginPath: () => { pts = []; },
      moveTo: (x, y) => { pts.push([x, y]); }, lineTo: (x, y) => { pts.push([x, y]); },
      fill: () => { fills.push({ style: ctx.fillStyle, pts: pts.slice() }); } };
    return { ctx, fills };
  };
  // is the feature's own ring among the paths filled in `style`?
  const filled = (fills, f, style) => {
    const want = f.geometry.coordinates[0].map((c) => toScreen(c[1], c[0]));
    return fills.some((p) => p.style === style && want.every((w) => p.pts.some((v) => Math.abs(v[0] - w.x) < 1e-6 && Math.abs(v[1] - w.y) < 1e-6)));
  };
  const keepOutDrawn = (f, enf) => {
    const { ctx, fills } = recorder();
    CL.drawNogo(toScreen, ctx, { show: true, ready: true, features: [SEA, f], enf: { ...enf }, floorDr: CH.nogoDR(), surveyDr: { min: 0, max: 0 },
      hasPat: false, airNeed: 0, depthExcluded: CH.depthExcluded, hazPassable: CH.hazPassable, unreadAll: [], chartInk: { lines: [], areas: [] } });
    return filled(fills, f, CL.INK.keepFill);
  };
  const chartDrawn = (f) => {
    const { ctx, fills } = recorder();
    CL.drawENC(toScreen, ctx, { features: [SEA, f], wreckOff: false, box: null, hazExtent: CH.hazExtent });
    return filled(fills, f, "rgba(200,120,40,0.30)");
  };
  const over = hazArea("Obstruction_area", HAVEN, FISH_HAVEN), none = hazArea("Obstruction_area", HAVEN, {});
  check("6. THE KEEP-OUT LAYER DOES NOT DRAW WHAT THE MODEL LEAVES OUT: the fish haven with 19.8 m over it is not hatched as a "
        + "keep-out, and the same area with no sounding is (a drawing left as it was would hatch an area her route runs straight over)",
        () => keepOutDrawn(over, ENF) === false && keepOutDrawn(none, ENF) === true,
        () => "with a sounding: " + (keepOutDrawn(over, ENF) ? "HATCHED" : "not drawn") + "; with none: " + (keepOutDrawn(none, ENF) ? "hatched" : "NOT DRAWN"));
  check("6b. ... AND THE CHART LAYER STILL DRAWS BOTH: what she passes over stays on the chart for the operator to see",
        () => chartDrawn(over) === true && chartDrawn(none) === true,
        () => "with a sounding: " + chartDrawn(over) + "; with none: " + chartDrawn(none));
  // the drawing and the model, case by case: every class, sounding, toggle and water level
  const SHAPES = [["Wreck_area", { VALSOU: 15 }], ["Wreck_area", {}], ["Obstruction_area", { VALSOU: 5.2 }], ["Obstruction_area", { VALSOU: 15, QUASOU: "4" }],
    ["Underwater_Awash_Rock_area", { VALSOU: PASS_M }], ["Underwater_Awash_Rock_area", { VALSOU: 15, WATLEV: 2 }],
    ["Offshore_Platform_area", { VALSOU: 15 }], ["Marine_Farm_Culture_area", { VALSOU: 15 }], ["Fishing_Facility_area", {}]];
  const TOGGLES = [ENF, { ...ENF, land: false }, { ...ENF, wreck: false }, { ...ENF, haz: false }];
  const apart = []; let n = 0, hatched = 0;
  for (const level of [0, -0.5, 0.5]) for (const enf of TOGGLES) for (const [cls, props] of SHAPES) {
    sea.waterOffset = level;
    try {
      const f = hazArea(cls, HAVEN, props);
      const model = CH.buildKeepouts(GF, enf, CH.nogoDR(), [SEA, f]).polys.length > 0, drawn = keepOutDrawn(f, enf);
      n++; if (drawn) hatched++;
      if (model !== drawn) apart.push(cls + " " + JSON.stringify(props) + " at " + level + " m, " + JSON.stringify(enf) + ": model " + model + ", drawn " + drawn);
    } finally { sea.waterOffset = 0; }
  }
  check("6c. THE DRAWING CANNOT DISAGREE WITH THE MODEL: over nine areas - each class with and without a sounding that passes, "
        + "and the three that stand at the surface - with each toggle off in turn and at three water levels, an area is "
        + "hatched exactly when the model holds it",
        () => apart.length === 0 && hatched > 20 && hatched < n - 20,
        () => (apart.length ? "APART: " + apart.slice(0, 4).join("; ") : n + " cases, " + hatched + " hatched"));
  // the two places the layer is drawn from hand it the test
  const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
  check("6d. THE PAGE AND THE CHART WORKER BOTH HAND THE DRAWING THE TEST: chart.js's hazPassable, each side's own, beside "
        + "depthExcluded - and the layer's key names the floor and the tide that test reads",
        () => /clDrawNogo\(toScreen, ctx, \{\.\.\.nogoDrawData\(\), features: nogo\.features, depthExcluded, hazPassable\}\)/.test(grab("drawNogo"))
              && /import \{[^}]*\bhazPassable\b[^}]*\} from "\/static\/js\/chart\.js";/.test(H)
              && /import \{[^}]*\bhazPassable\b[^}]*\} from "\.\/chart\.js";/.test(WORKER)
              && /drawNogo\(toScreen, ctx, \{ \.\.\.D, features: nogoFeatures\(ex\), depthExcluded, hazPassable \}\)/.test(code(WORKER))
              && /dr\.min/.test(code(grab("nogoLayerKeyNow"))) && /sea\.waterOffset/.test(code(grab("nogoLayerKeyNow"))),
        "drawNogo and nogoLayerKeyNow in static/asv.html; draw in static/js/skin_worker.js");
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
