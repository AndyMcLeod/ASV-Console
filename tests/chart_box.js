// tests/chart_box.js - A ROUTE RUNS ONLY OVER WATER THE CHART WAS READ OVER.
//
// Found 2026-10-03 on the live check of the ENC-first Rule 9 lane, on a fresh console: a Go-To from New Castle up the
// Piscataqua to a pier at Adams Point. The keep-out model holds the features of ONE box - `nogo.bbox`, the extract's
// own - and outside it the model holds NOTHING, which every clearance test reads as clear water, not as unknown. A
// command reads the chart over a box round the boat and the target, padded 300 m and joined to the operating area
// (ensureNogoCovers), and the router's search reaches 900 m to 8 km past the straight line. The route ran 429 m past
// the box's north edge, and replayed on his full chart 21 of its 402 legs were not clear: 10 over land, 7 over water
// shallower than the floor, 4 through charted hazards. His own console flew the same Go-To clear only because an
// earlier command had widened its box past them.
//
// THE CONTRACT THIS FILE HOLDS:
//   1. beyondChart judges a route against the box: every point at least CHART_EDGE_M inside every edge, or what ran
//      past - the FIRST point that did, the farthest any stood beyond the box, every point of the route;
//   2. planNogoRoute REFUSES such a route (mode "uncharted", no `route` to fly), and routePlan returns it with
//      `uncharted` beside it; a planner given no box judges nothing, and a route inside the box is untouched;
//   3. the page's planInsideChart reads the chart over a refused route and plans again - each round over the water the
//      last route used, the plan's own water read again after it - and refuses IN WORDS when it cannot: a read wider
//      than the server extracts (never asked for), a read that failed, or CHART_WIDEN_ROUNDS reads and still past;
//   4. refreshNogo never asks the server for a box it refuses (that answer threw the model away and the next plan
//      drove straight, unchecked), and the page's limit is the server's;
//   5. every command path plans through it, and refuses an uncharted plan before it draws or posts anything; the
//      passive transit estimate reports one as an estimate, not as "unroutable";
//   6. the planning's own wider reads carry the WAY their chart image is read along - a widening the refused route, an
//      approach its two ways - and the route as finally planned is read too (10p, 2026-12-13). PROVEN BY MUTATION,
//      2026-12-13 - 8 page mutants, all caught by 10p: the widening's path dropped, the bag, no fallback; the
//      approach's path dropped, its leg in, its old route; the final read not called; a Stop during it not asked.
//
//   node tests/chart_box.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// The miniature world in 2-3: a wall of land runs north-south across the leg, an island the small extract holds
// (it reaches into the box) and, north of it, land the small extract does NOT hold (it lies wholly outside). The
// router, shown only the island, goes round its north end - straight through the land it was never shown. The
// answer is round the south end, 2 km off the line, and only a wider read finds it.
//
// PROVEN BY MUTATION, 2026-12-06 (the planner follow-ups; Andy, 2026-12-06: "Fix the planner follow-ups") - 9 mutations
// RUN against this suite, each one change in a scratch clone of the tree with this suite run there as the hook runs it;
// 9 caught here, none by a throw alone:
//   * each plan asked with the slot as it is (the command's own read never put in it) -> 10l
//   * the command's own read left in the slot after its plan is asked (the latest read not put back) -> 10l
//   * a read made again that answered is not taken for the plan made again (only written in the slot) -> 10d, 10e, 10i, 10l
//   * a read made again that answered is not written in the slot (the slot not the latest read) -> 10l
//   * the command's first read is not written in the slot (the slot not the latest read) -> 10l
//   * no withdrawal check after the first vessels read                               -> 10m
//   * no withdrawal check after the stall wait                                       -> 10m
//   * the stall wait's withdrawal check made BEFORE the wait (a Stop during it not seen until after the chart read) -> 10m
//   * the first read's withdrawal check made BEFORE the read (a Stop during it not seen until after the plan) -> 10m

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " + String(e && e.stack || e).split("\n").slice(0, 3).join(" | "));
  console.log("1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

const fs = require("fs");
const path = require("path");
// ASV_HTML points this at a SIDECAR copy for a mutation run - every read of the page goes through it.
const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const SERVER = fs.readFileSync(path.join(__dirname, "..", "asv_console.py"), "utf8");

// THE REAL MODULES.
const { planeFrame, M_PER_DEG_LAT } = require("../static/js/geodesy.js");
const { nogo, sea } = require("../static/js/state.js");   // sea: the water level readPassageAis adds to a charted depth
const P = require("../static/js/passage.js");
const K = require("../static/js/keepouts.js");
const { bbOf, bboxContains } = require("../static/js/geometry.js");
const { boxAround } = require("../static/js/inkreads.js");
const { APPROACH } = require("../static/js/channelfirst.js");   // (READ_PAD_M: the approach's end read round, 4q-4u)
const { fmtDist, fmtMS } = require("../static/js/units.js");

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
const declValue = (name) => +grabDecl(name).replace(/^[^=]*=\s*/, "").replace(/;.*$/, "");
const union = (a, b) => ({ W: Math.min(a.W, b.W), S: Math.min(a.S, b.S), E: Math.max(a.E, b.E), N: Math.max(a.N, b.N) });

// ── 1. beyondChart ───────────────────────────────────────────────────────────────────────────────────────────────
{
  const box = { W: -70.80, S: 43.00, E: -70.60, N: 43.20 };
  const k = (lat) => M_PER_DEG_LAT * Math.cos(lat * Math.PI / 180);
  const inN = (m, lon = -70.70) => ({ lat: box.N - m / M_PER_DEG_LAT, lon });     // m meters inside the north edge
  const mid = { lat: 43.10, lon: -70.70 };
  const deep = [mid, inN(150), { lat: 43.10, lon: box.W + 150 / k(43.10) }];
  check("1. CHART_EDGE_M is 100 m, and a route whose every point stands at least that far inside every edge is not "
        + "judged past the box (nor is one with no box to judge against, or no points)",
        () => P.CHART_EDGE_M === 100 && P.beyondChart(deep, box) === null
              && P.beyondChart(deep, null) === null && P.beyondChart([], box) === null
              && P.beyondChart([inN(100.5)], box) === null,
        "CHART_EDGE_M " + P.CHART_EDGE_M);
  const r = P.beyondChart([mid, inN(60), inN(-200), inN(-50), mid], box);
  check("1b. a point inside the box but within the margin is past it; `at` is where the route LEAVES the box (its first "
        + "point beyond it, not the margin point before it), `outM` the farthest any point stands BEYOND the box itself, "
        + "and every point of the route comes back (copies)",
        () => r && Math.abs(r.at.lat - inN(-200).lat) < 1e-12 && Math.abs(r.outM - 200) < 0.01 && r.edgeM === 100
              && r.pts.length === 5 && r.pts[0] !== mid && r.pts[0].lat === mid.lat,
        () => r ? "at " + r.at.lat.toFixed(6) + ", outM " + r.outM.toFixed(2) + ", " + r.pts.length + " pts" : "null");
  const margin = P.beyondChart([mid, inN(60), inN(30), mid], box);
  check("1c. ... and one only INTO the margin says it never left the box (outM 0), `at` its first point in the margin",
        () => margin && margin.outM === 0 && Math.abs(margin.at.lat - inN(60).lat) < 1e-12,
        () => JSON.stringify(margin && { outM: margin.outM, at: margin.at.lat }));
  // every edge, on its own: a mutation that drops one term of the min is caught here
  const edges = {
    N: inN(-10), S: { lat: box.S + -10 / M_PER_DEG_LAT, lon: -70.70 },
    W: { lat: 43.10, lon: box.W - 10 / k(43.10) }, E: { lat: 43.10, lon: box.E + 10 / k(43.10) },
  };
  const each = Object.entries(edges).map(([e, p]) => [e, P.beyondChart([mid, p], box)]);
  check("1d. every one of the four edges is an edge: 10 m past each is 10 m beyond the box",
        () => each.every(([, x]) => x && Math.abs(x.outM - 10) < 0.01),
        () => each.map(([e, x]) => e + " " + (x ? x.outM.toFixed(2) : "null")).join(", "));
  check("1e. the words: meters beyond the box, or the margin it came within - in the units it is handed",
        () => P.beyondChartSay({ outM: 429.4, edgeM: 100 }) === "the route runs 429 m beyond the water the chart was read over"
              && P.beyondChartSay({ outM: 0, edgeM: 100 }) === "the route runs within 100 m of the edge of the water the chart was read over"
              && P.beyondChartSay({ outM: 1500, edgeM: 100 }, fmtDist) === "the route runs 1.50 km beyond the water the chart was read over",
        P.beyondChartSay({ outM: 1500, edgeM: 100 }, fmtDist));
}

// ── the miniature world ──────────────────────────────────────────────────────────────────────────────────────────
const F = planeFrame({ lat: 43.07, lon: -70.71 });
const at = (e, n) => { const q = F.fromEN(e, n); return { lat: q.lat, lon: q.lon }; };
const rect = (e0, e1, n0, n1) => { const ring = [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }];
  return { ring, bb: bbOf(ring), kind: "land", type: "poly" }; };
const model = (polys) => ({ polys, lines: [], points: [], marks: [], sys: [], chans: [] });
const ISLAND = rect(800, 1200, -2000, 1500);        // reaches into the small box: the small extract holds it
const NORTH = rect(-600, 2600, 1490, 3500);         // wholly outside it: the small extract does not
const FULL = model([ISLAND, NORTH]);
const A = at(0, 0), B = at(2000, 0);
const SMALL = boxAround([A, B], 300);               // what ensureNogoCovers reads for this command
// "THE SERVER": every poly whose extent touches the box asked for (an intersects query), whole
const polyBoxLL = (p) => { const lo = at(Math.min(...p.ring.map((q) => q.e)), Math.min(...p.ring.map((q) => q.n)));
  const hi = at(Math.max(...p.ring.map((q) => q.e)), Math.max(...p.ring.map((q) => q.n)));
  return { W: lo.lon, S: lo.lat, E: hi.lon, N: hi.lat }; };
const touches = (a, b) => !(a.E < b.W || a.W > b.E || a.N < b.S || a.S > b.N);
const extract = (box) => model(FULL.polys.filter((p) => touches(polyBoxLL(p), box)));
const foulLegs = (from, route, ko) => { const pts = [from, ...route]; let n = 0;
  for (let i = 1; i < pts.length; i++) if (!K.legClear(pts[i - 1], pts[i], F, ko, 3)) n++; return n; };
const maxN = (route) => Math.max(...route.map((p) => F.toEN(p).n));
const minN = (route) => Math.min(...route.map((p) => F.toEN(p).n));
const saved = { ready: nogo.ready, frame: nogo.frame, ko: nogo.ko, buffer: nogo.buffer, bbox: nogo.bbox };
const restore = () => Object.assign(nogo, saved);
const world = (box, ko) => { nogo.ready = true; nogo.frame = F; nogo.buffer = 3; nogo.bbox = box; nogo.ko = ko; };

// ── 2. planNogoRoute ─────────────────────────────────────────────────────────────────────────────────────────────
let old = null, refused = null, inside = null, insideNoBox = null;
try {
  world(null, extract(SMALL));
  old = P.planNogoRoute(A, B, {});                   // THE DEFECT: no box to judge against, the small extract's model
  world(SMALL, extract(SMALL));
  refused = P.planNogoRoute(A, B, {});
  const C = at(600, 150);                            // a target the straight line reaches, well inside the box
  inside = P.planNogoRoute(A, C, {});
  world(null, extract(SMALL));
  insideNoBox = P.planNogoRoute(A, C, {});
} finally { restore(); }
check("2. THE DEFECT, as it was: on the small extract alone the router goes round the island's NORTH end, past the "
      + "box, and through land the extract never held",
      () => old && old.route && maxN(old.route) > 1500 && foulLegs(A, old.route, FULL) > 0
            && P.beyondChart([A, ...old.route], SMALL) !== null,
      () => old && old.route ? old.route.length + " pts, north to n=" + maxN(old.route).toFixed(0) + " m, "
                               + foulLegs(A, old.route, FULL) + " leg(s) not clear on the full chart" : JSON.stringify(old));
check("2b. given the box, planNogoRoute REFUSES that route - mode \"uncharted\", the spot it left at, the route it "
      + "would have flown under `uncharted` and NO `route` a caller reading only `error` could fly",
      () => refused && /beyond the water the chart was read over/.test(refused.error)
            && refused.reason && refused.reason.mode === "uncharted" && refused.reason.at
            && refused.route === undefined && refused.uncharted && refused.uncharted.route.length === old.route.length
            && refused.uncharted.pts[0].lat === A.lat && refused.uncharted.outM > 1000,
      () => refused ? refused.error + "; uncharted " + (refused.uncharted ? refused.uncharted.route.length + " pts" : "-") : "?");
check("2c. ... and a route inside the box is not touched: the same route as with no box at all",
      () => inside && !inside.error && insideNoBox && JSON.stringify(inside.route) === JSON.stringify(insideNoBox.route),
      () => inside ? (inside.error || inside.route.length + " pts") : "?");

// ── 3. routePlan ─────────────────────────────────────────────────────────────────────────────────────────────────
let rpPast = null, rpIn = null, rpWide = null;
try {
  world(SMALL, extract(SMALL));
  rpPast = P.routePlan(A, [B], true, 3);
  rpIn = P.routePlan(A, [at(600, 150)], true, 3);
  const WIDE = union(SMALL, boxAround([at(-800, -3000), at(2800, 3700)], 300));
  world(WIDE, FULL);
  rpWide = P.routePlan(A, [B], true, 3);
} finally { restore(); }
check("3. routePlan returns a route past the box WITH `uncharted` beside it (its callers refuse on it), and none on a "
      + "route inside - nor on the true route once the chart is read over all of it",
      () => rpPast && rpPast.uncharted && rpPast.uncharted.outM > 1000 && rpPast.route.length > 1
            && rpIn && rpIn.uncharted === null
            && rpWide && rpWide.uncharted === null && minN(rpWide.route) < -2000 && foulLegs(A, rpWide.route, FULL) === 0,
      () => "past: " + (rpPast && rpPast.uncharted ? rpPast.uncharted.outM.toFixed(0) + " m beyond" : "none")
            + "; inside: " + (rpIn ? String(rpIn.uncharted) : "?")
            + "; read wide: " + (rpWide ? (rpWide.uncharted ? "past" : "south to n=" + minN(rpWide.route).toFixed(0)) : "?"));

// ── 4. planInsideChart, the page's own ───────────────────────────────────────────────────────────────────────────
// Its world: the REAL planners above, the real boxAround / beyondChartSay / fmtDist, the page's own encSpanRefusal;
// a stand-in for ensureNogoCovers that does what the page's does to the model - unions the asked box (padded) into
// nogo.bbox and "extracts" every poly touching it - and records every call.
const CHART_WIDEN_ROUNDS = declValue("CHART_WIDEN_ROUNDS"), CHART_WIDEN_PAD_M = declValue("CHART_WIDEN_PAD_M");
const ENC_MAX_SPAN_DEG = declValue("ENC_MAX_SPAN_DEG");
// the stall watchdog's tick, which planInsideChart waits out before each read (its own banner must not be covered)
const STALL_TICK_MS = +(H.match(/const STALL_TICK_MS = (\d+)/) || [])[1];
const beyondChartSay = P.beyondChartSay, beyondChart = P.beyondChart;
let banners = [], downs = [], covers = [], aisTaken = 0, coverAnswer = null;
let onCover = null;                                 // (what happens while a read is waited on - the clock moved on: 10d-10k)
function showBanner(t) { banners.push(t); }
function takeDownBanner(re) { downs.push(re); }
function aisKeepoutsNow() { aisTaken++; return []; }
let logs = [];                                      // (the page's log lines: the approach read's, 4q)
function logClient(kind, data) { logs.push({ kind, data }); }
// ⚠ A READ THAT FAILS FAILS THE WAY THE REAL ONE DOES (found by the review: this stand-in used to answer false and
// leave the model up - a state the real refreshNogo never leaves - so 4e and 4j certified a refusal the page did not
// give). Without `keep` the real refreshNogo drops the model (nogo.ready = false); with it the model stands and
// `failed` says why (tests/nogo_readout.js 27-27b drive the real one).
const FAIL_WHY = "ENC offline (no cache for this area)";
async function ensureNogoCovers(pts, padM, opts) {
  covers.push({ pts: pts.map((p) => ({ lat: p.lat, lon: p.lon })), padM, opts: opts && { ...opts } });
  if (onCover) onCover(pts, padM, opts);
  await Promise.resolve();
  if (coverAnswer) {
    const ok = coverAnswer();
    if (!ok) { if (opts && opts.keep) opts.failed = FAIL_WHY; else nogo.ready = false; }
    return ok;
  }
  const b = boxAround(pts, padM || 300);
  nogo.bbox = nogo.bbox ? union(nogo.bbox, b) : b;
  nogo.ko = extract(nogo.bbox);
  return true;
}
// eslint-disable-next-line no-eval
const encSpanRefusal = eval("(" + grab("encSpanRefusal") + ")");
// eslint-disable-next-line no-eval
const sizeWhy = eval("(" + grab("sizeWhy") + ")");
// eslint-disable-next-line no-eval
const lateKeeps = eval("(" + grab("lateKeeps") + ")");   // (unchartedTip's late words, 2026-11-16)
// eslint-disable-next-line no-eval
const unchartedTip = eval("(" + grab("unchartedTip") + ")");
// eslint-disable-next-line no-eval
const planWhy = eval("(" + grab("planWhy") + ")");
// eslint-disable-next-line no-eval
const bbUnion = eval("(" + grabDecl("bbUnion").replace(/^const\s+bbUnion\s*=\s*/, "").replace(/;\s*$/, "") + ")");
// THE VESSELS ALONG A PASSAGE (2026-10-07): the page's own read, run in this world - where no AIS proxy answers (a
// relative URL fetches nothing in node) - so it leaves nogo.ais null and every plan here is laid in the chart's model.
const PASSAGE_AIS_MAX_READS = declValue("PASSAGE_AIS_MAX_READS"), PASSAGE_AIS_TIMEOUT_MS = declValue("PASSAGE_AIS_TIMEOUT_MS");
const { distTo } = require("../static/js/geodesy.js");
// eslint-disable-next-line no-eval
const passageReadCenters = eval("(" + grab("passageReadCenters") + ")");
// eslint-disable-next-line no-eval
// ... which writes the charted depth under each vessel at anchor on her record (2026-11-01: her watch circle's cable); no
// features in this world, so every record is returned as it came
const { aisWithChart } = require("../static/js/ais_keepout.js");
// eslint-disable-next-line no-eval
const readPassageAis = eval("(" + grab("readPassageAis") + ")");
// THE ROUTE WORKER (2026-10-12) is not here: each search runs on this thread as it always did (tests/route_worker.js); and no Stop
// is pressed while one is searched (planInsideChart's withdrawal: tests/route_worker.js 12)
const planOffThread = async (job, here) => here();
let routeStopGen = 0, routeStopName = null;
// OPEN WATER FIRST's read of the water it searches (2026-10-14) is tests/open_water.js's: none here
const openWaterRead = async () => null;
// THE ROUTE AS FINALLY PLANNED, its chart image (readFinalInk, 2026-12-13): tests/ink_reads.js 20 drives the page's own;
// here it is not there (planInsideChart asks `typeof`) but in 10p, which hands in a stand-in to hold the call's wiring
let readFinalInk;
// a command's chart reads as one (2026-11-16, the read's bound: tests/unread_water.js 3c drives it)
// eslint-disable-next-line no-eval
const commandReads = eval("(" + grab("commandReads") + ")");
// eslint-disable-next-line no-eval
const planInsideChart = eval("(" + grab("planInsideChart") + ")");
const fresh = () => { banners = []; downs = []; covers = []; aisTaken = 0; coverAnswer = null; logs = []; onCover = null; };

(async () => {
  // 4. THE LOOP, END TO END, on the miniature world
  fresh();
  let got = null, calls = 0;
  try {
    world(SMALL, extract(SMALL));
    got = await planInsideChart([A, B], undefined, () => { calls++; return P.planNogoRoute(A, B, {}); }, "Go-To");
  } finally { restore(); }
  check("4. planInsideChart reads the chart over the refused route and plans again until the route stays inside: on "
        + "the miniature world, round the SOUTH end - clear of the land the first route crossed, inside the box it read",
        () => got && got.route && !got.error && minN(got.route) < -2000 && foulLegs(A, got.route, FULL) === 0
              && calls >= 2 && calls <= CHART_WIDEN_ROUNDS + 1,
        () => got ? (got.error || got.route.length + " pts, south to n=" + minN(got.route).toFixed(0) + " m, "
                                 + foulLegs(A, got.route, FULL) + " foul on the full chart") + "; " + calls + " plans, "
                    + covers.length + " cover calls" : "?");
  const wides = covers.filter((c) => c.padM === CHART_WIDEN_PAD_M);
  check("4b. ... each read is over the command's own points AND every point of the route it was refused, at the pad "
        + "ensureNogoCovers uses; after each, the command's own water again with ITS options; and EVERY read is a "
        + "`keep` read - one that fails leaves the model she is running on",
        () => wides.length === calls - 1 && wides.every((c) => c.pts.length > 2 && c.pts[0].lat === A.lat && c.pts[1].lat === B.lat)
              && covers.length === 2 * wides.length
              && covers.every((c, i) => i % 2 === 0 || (c.padM === null && c.pts.length === 2))
              && covers.every((c) => c.opts && c.opts.keep === true),
        () => covers.map((c) => c.pts.length + "pt/" + c.padM).join(", "));
  const says = wides.map((c) => c.opts && c.opts.say);
  check("4c. each read SAYS what it is - the banner refreshNogo raises while it fetches (53 s on the live check) - and "
        + "the planning after it says so too; the contacts are taken again in the frame before EVERY plan (a new "
        + "extract moves it); and the last banner is taken down once the route is inside",
        () => aisTaken === calls && banners.length === calls - 1 && says.length === calls - 1
              && says.every((t, i) => t === "Go-To: the route ran past the water the chart was read over - reading the chart along it ("
                                            + (i + 1) + " of " + CHART_WIDEN_ROUNDS + ")…")
              && banners.every((t, i) => t === "Go-To: planning again over the chart read along the route ("
                                               + (i + 1) + " of " + CHART_WIDEN_ROUNDS + ")…")
              && downs.length === 1 && downs[0].test(banners[banners.length - 1]),
        () => aisTaken + " takes, " + calls + " plans; reads say " + JSON.stringify(says) + "; banners " + JSON.stringify(banners));

  // 4d. too wide to read: never asked for
  fresh();
  let wide = null;
  try {
    world(SMALL, extract(SMALL));
    const far = { route: [at(0, 250000)], uncharted: P.beyondChart([A, at(0, 250000)], SMALL), error: "x", reason: { mode: "uncharted" } };
    wide = await planInsideChart([A, B], undefined, () => far, "Go-To");
  } finally { restore(); }
  check("4d. a route whose read would be wider than the server extracts is refused WITHOUT asking (the model in hand "
        + "is kept): the reason names the extract it would take and the limit, and replaces the planner's error",
        () => wide && covers.length === 0 && wide.uncharted.say && wide.error === wide.uncharted.say
              && /^the route runs 249\.\d\d km beyond the water the chart was read over - reading the chart over it would take an extract of 0\.\d\d° × 2\.2\d°, and the console reads at most 2\.0° on a side$/.test(wide.uncharted.say)
              && wide.uncharted.rounds === 0,
        () => wide ? wide.uncharted.say : "?");

  // 4e. the read fails
  fresh();
  let failed = null, upAfter = null;
  try {
    world(SMALL, extract(SMALL));
    coverAnswer = () => false;
    failed = await planInsideChart([A, B], undefined, () => P.planNogoRoute(A, B, {}), "RTH");
    upAfter = nogo.ready;
  } finally { restore(); }
  check("4e. a read that FAILS ends it - one read, no second plan - the reason says how (the read's own `failed`), "
        + "and the model she is running on is still up",
        () => failed && failed.error && /beyond the water the chart was read over - the chart could not be read over it \(ENC offline \(no cache for this area\)\)$/.test(failed.error)
              && covers.length === 1 && covers[0].opts.keep === true && failed.uncharted.rounds === 1 && upAfter === true,
        () => failed ? failed.error + "; model up after: " + upAfter : "?");

  // 4f. it never settles: exactly CHART_WIDEN_ROUNDS reads
  fresh();
  let restless = null, plans = 0;
  try {
    world(SMALL, extract(SMALL));
    restless = await planInsideChart([A, B], { plan: true }, () => { plans++;
      const r = [at(0, 0), at(0, (plans + 1) * 5000)];      // always further: past whatever was read
      return { route: r, unroutable: [], uncharted: P.beyondChart([A, ...r], nogo.bbox) }; }, "Upload");
  } finally { restore(); }
  check("4f. a route still past after CHART_WIDEN_ROUNDS (" + CHART_WIDEN_ROUNDS + ") reads is refused, saying so - "
        + "and a routePlan-shaped plan gets the words but no `error` (its callers refuse on `uncharted`); the "
        + "command's own options ride every re-read",
        () => restless && restless.uncharted && plans === CHART_WIDEN_ROUNDS + 1 && restless.uncharted.rounds === CHART_WIDEN_ROUNDS
              && /still did after the chart was read over the route 3 times - plan it in shorter legs$/.test(restless.uncharted.say)
              && restless.error === undefined
              && covers.filter((c) => c.padM === null).every((c) => c.opts && c.opts.plan === true),
        () => restless ? plans + " plans, " + restless.uncharted.say : "?");

  // 4g. a plan that is already inside, or none at all
  fresh();
  const ok = { route: [B], unroutable: [], uncharted: null };
  const same = await planInsideChart([A, B], undefined, () => ok, "Transit");
  const none = await planInsideChart([A, B], undefined, () => null, "Transit");
  check("4g. a plan inside the chart comes straight back - no read, no banner, nothing taken down - and so does a "
        + "plan that ended before routing (doTransit's refused hold point: null)",
        () => same === ok && none === null && covers.length === 0 && banners.length === 0 && downs.length === 0 && aisTaken === 2,
        () => covers.length + " reads, " + banners.length + " banners");

  // 4h-4j. THE COMMAND'S OWN POINTS FIRST: a target the chart could not be read over is refused before anything is
  // planned - planning one was measured at 15-31 s of the page's only thread for a Go-To 1.5-2 degrees off.
  fresh();
  let tooFar = null, planned = 0;
  const FAR = at(0, 250000);                                         // 2.25 degrees north: past the server's limit
  try {
    world(SMALL, extract(SMALL));
    tooFar = await planInsideChart([A, FAR], undefined, () => { planned++; return P.planNogoRoute(A, FAR, {}); }, "Go-To");
  } finally { restore(); }
  check("4h. a command whose OWN point lies past the chart, and past what the server will extract, is refused without "
        + "planning anything or asking for anything - in words, in both shapes its callers read (error, uncharted)",
        () => tooFar && planned === 0 && covers.length === 0 && aisTaken === 0
              && tooFar.error === tooFar.uncharted.say && tooFar.reason.mode === "uncharted"
              && Math.abs(tooFar.reason.at.lat - FAR.lat) < 1e-12 && tooFar.uncharted.rounds === 0
              && /^the target lies 249\.\d\d km beyond the water the chart was read over - reading the chart over it would take an extract of 0\.\d\d° × 2\.2\d°, and the console reads at most 2\.0° on a side$/.test(tooFar.error)
              && tooFar.uncharted.cause === "size" && tooFar.reason.near === false,
        () => tooFar ? planned + " plans, " + covers.length + " reads: " + tooFar.error : "?");
  fresh();
  let reread = null, planned2 = 0;
  try {
    world(SMALL, extract(SMALL));
    const C = at(-1500, 2500);                                       // past the box, but readable (west of the north land)
    reread = await planInsideChart([A, C], { plan: true }, () => { planned2++; return P.planNogoRoute(A, C, {}); }, "Upload");
  } finally { restore(); }
  check("4i. ... and one whose point CAN be read is read first (the command's own read may have been queued out), "
        + "with the command's options and `keep`, and then planned as usual",
        () => reread && !reread.error && planned2 >= 1 && covers.length >= 1 && covers[0].padM === null
              && covers[0].opts && covers[0].opts.plan === true && covers[0].opts.keep === true && covers[0].pts.length === 2,
        () => reread ? (reread.error || reread.route.length + " pts") + "; " + planned2 + " plans; reads "
                       + covers.map((c) => c.pts.length + "pt/" + c.padM).join(", ") : "?");
  fresh();
  let unread = null, planned3 = 0, upAfter3 = null;
  try {
    world(SMALL, extract(SMALL));
    coverAnswer = () => false;
    const C = at(-1500, 2500);
    unread = await planInsideChart([A, C], undefined, () => { planned3++; return P.planNogoRoute(A, C, {}); }, "Go-To");
    upAfter3 = nogo.ready;
  } finally { restore(); }
  check("4j. ... and when that read fails it is REFUSED unplanned, saying how the read failed - not planned degraded "
        + "and straight on a model the failed read took away (the review's finding: it used to be)",
        () => unread && planned3 === 0 && covers.length === 1 && upAfter3 === true && !unread.degraded
              && /beyond the water the chart was read over - the chart could not be read over it \(ENC offline \(no cache for this area\)\)$/.test(unread.error),
        () => unread ? planned3 + " plans, model up after: " + upAfter3 + ": " + (unread.error || JSON.stringify(unread)) : "?");
  fresh();
  let degraded = null, planned4 = 0;
  try {
    world(SMALL, extract(SMALL)); nogo.ready = false;
    degraded = await planInsideChart([A, FAR], undefined, () => { planned4++; return { route: [FAR], direct: true, degraded: true }; }, "Go-To");
  } finally { restore(); }
  check("4k. with NO model at all nothing is asked: the planner's own degraded answer stands, as it always has",
        () => degraded && degraded.degraded && planned4 === 1 && covers.length === 0,
        () => JSON.stringify(degraded));

  // 4l. TOO WIDE ONLY WITH THE WATER ALREADY READ (the review): every read is joined to the box already read, so a
  // nearby point can need an extract past the limit because of what an earlier command read - and the words say so.
  fresh();
  let joined = null, planned5 = 0;
  try {
    world(SMALL, extract(SMALL));
    nogo.bbox = union(SMALL, { W: SMALL.W, S: SMALL.S, E: SMALL.W + 1.99, N: SMALL.N });   // an earlier read, 1.99 deg wide
    const C = at(-1500, 2500);
    joined = await planInsideChart([A, C], undefined, () => { planned5++; return P.planNogoRoute(A, C, {}); }, "Go-To");
  } finally { restore(); }
  check("4l. a point that alone would read fine, refused because the water ALREADY read makes the extract too wide, "
        + "says so - the span already read, then the extract it would take",
        () => joined && planned5 === 0 && covers.length === 0
              && /^the target lies 2\.\d\d km beyond the water the chart was read over - reading the chart over it as well as the water already read \(1\.99° × 0\.0\d°\) would take an extract of 2\.0[1-9]° × 0\.0\d°, and the console reads at most 2\.0° on a side$/.test(joined.error),
        () => joined ? planned5 + " plans: " + joined.error : "?");

  // 4o. THE WIDENING PAD (the review's fuzz on his chart): with 300 m, a re-plan that drifted only a few hundred meters
  // further out than the route it was refused came back inside the 100 m margin, and was read again - every one of the
  // four such runs it saw. A stand-in planner that drifts 500 m further out after its read: one read at 1 km.
  fresh();
  let drift = null, dPlans = 0;
  try {
    world(SMALL, extract(SMALL));
    const north = (m) => ({ lat: SMALL.N + m / M_PER_DEG_LAT, lon: A.lon });
    drift = await planInsideChart([A, B], undefined, () => {
      const r = [north(dPlans++ === 0 ? 50 : 550)];
      return { route: r, unroutable: [], uncharted: P.beyondChart([A, ...r], nogo.bbox) }; }, "Go-To");
  } finally { restore(); }
  check("4o. a re-plan that drifts 500 m further out than the route it was refused needs no SECOND read: the widening "
        + "read is padded past it (CHART_WIDEN_PAD_M " + CHART_WIDEN_PAD_M + " m)",
        () => drift && !drift.uncharted && dPlans === 2 && covers.filter((c) => c.padM === CHART_WIDEN_PAD_M).length === 1,
        () => dPlans + " plans, " + covers.filter((c) => c.padM === CHART_WIDEN_PAD_M).length + " widening read(s)"
              + (drift && drift.uncharted ? "; still past: " + drift.uncharted.say : ""));

  // 4p. ... and the LOOP asks the joined box too, not only the pre-check (4l): the command's own points are inside, its
  // route runs a little past the box, and only the water already read makes the read too wide.
  fresh();
  let joinedLoop = null, jPlans = 0;
  try {
    world(SMALL, extract(SMALL));
    nogo.bbox = union(SMALL, { W: SMALL.W, S: SMALL.S, E: SMALL.W + 1.99, N: SMALL.N });
    joinedLoop = await planInsideChart([A, B], undefined, () => { jPlans++;
      const r = [{ lat: A.lat, lon: SMALL.W - 200 / (M_PER_DEG_LAT * Math.cos(A.lat * Math.PI / 180)) }];
      return { route: r, unroutable: [], uncharted: P.beyondChart([A, ...r], nogo.bbox) }; }, "Transit");
  } finally { restore(); }
  check("4p. a route whose read would be too wide only because of the water ALREADY read is refused WITHOUT asking - "
        + "the loop joins the box already read too - and says so",
        () => joinedLoop && joinedLoop.uncharted && jPlans === 1 && covers.length === 0 && joinedLoop.uncharted.cause === "size"
              && /reading the chart over it as well as the water already read \(1\.99° × 0\.0\d°\) would take an extract of 2\.0[1-9]° × 0\.0\d°/.test(joinedLoop.uncharted.say),
        () => joinedLoop && joinedLoop.uncharted ? jPlans + " plan(s), " + covers.length + " read(s): " + joinedLoop.uncharted.say : "?");

  // 4q-4u. THE APPROACH'S SEAWARD END, READ (2026-12-04, channelfirst.js approachEntry): a plan that hands back an end
  // past the water read (`approachRead`) has the chart read READ_PAD_M round it and is made again - once; where the read
  // cannot be had the plan already made stands, and where it was read the plan made again ships, refused or not (the
  // caller's state is that run's: the review). (From due south of Portland Head the deep-water route's seaward end lay
  // 845 m past the water the page reads for a Go-To from 7 nm off.)
  const SEA_END = (k) => at(0, 3000 * k);
  const aPlan = (n, o = {}) => ({ route: [B], unroutable: [], uncharted: null, approachRead: [SEA_END(n)], n, ...o });
  fresh();
  let ar = null, arPlans = 0, arCovers = [], arBanners = [], arDowns = [], arBox = null;
  try {
    world(SMALL, extract(SMALL));
    ar = await planInsideChart([A, B], undefined, () => aPlan(++arPlans), "Go-To");
    arCovers = covers.slice(); arBanners = banners.slice(); arDowns = downs.slice(); arBox = nogo.bbox;
  } finally { restore(); }
  check("4q. AN APPROACH'S SEAWARD END PAST THE WATER READ (`approachRead`): the chart is read READ_PAD_M (3.5 km) round "
        + "it - a `keep` read that says what it is - then the plan's own water again, and the plan is made again over "
        + "it, and that plan ships; ONCE - a plan made again that hands back another end is not read for",
        () => ar && ar.n === 2 && arPlans === 2 && arCovers.length === 2 && APPROACH.READ_PAD_M === 3500
              && arCovers[0].padM === APPROACH.READ_PAD_M && arCovers[0].pts.length === 1 && arCovers[0].pts[0].lat === SEA_END(1).lat
              && arCovers[0].opts.keep === true && arCovers[0].opts.say === "Go-To: reading the chart out to the seaward end of the approach…"
              && arCovers[1].padM === null && arCovers[1].pts.length === 2 && arCovers[1].opts.keep === true
              && arBanners.length === 1 && arBanners[0] === "Go-To: planning again over the chart read out to the approach's end…"
              && arDowns.length === 1 && arDowns[0].test(arBanners[0]) && aisTaken === 2
              && arBox && arBox.N >= SEA_END(1).lat + 0.99 * APPROACH.READ_PAD_M / M_PER_DEG_LAT,
        () => arPlans + " plans, shipped plan " + (ar && ar.n) + "; reads " + arCovers.map((c) => c.pts.length + "pt/" + c.padM).join(", ")
              + "; banners " + JSON.stringify(arBanners));
  fresh();
  let arF = null, arFPlans = 0, arFUp = null, arFLogs = [];
  try {
    world(SMALL, extract(SMALL));
    coverAnswer = () => false;
    arF = await planInsideChart([A, B], undefined, () => aPlan(++arFPlans), "RTH");
    arFUp = nogo.ready; arFLogs = logs.slice();
  } finally { restore(); }
  check("4r. ... a read of it that FAILS leaves the plan already made - one read, no second plan, no error, the model she is "
        + "running on still up - and the log says so",
        () => arF && arF.n === 1 && !arF.error && arFPlans === 1 && covers.length === 1 && covers[0].opts.keep === true && arFUp === true
              && banners.length === 0 && arFLogs.some((l) => l.kind === "approach_read" && l.data.read === false && l.data.failed === FAIL_WHY),
        () => arFPlans + " plan(s), " + covers.length + " read(s), shipped plan " + (arF && arF.n) + "; logs " + JSON.stringify(arFLogs));
  fresh();
  let arR = null, arRPlans = 0, arRLogs = [];
  try {
    world(SMALL, extract(SMALL));
    arR = await planInsideChart([A, B], undefined, () => (++arRPlans === 1 ? aPlan(1) : { error: "no clear route to the target" }), "Go-To");
    arRLogs = logs.slice();
  } finally { restore(); }
  check("4s. ... and a plan made again that is REFUSED is the plan that ships - the caller's state (its hold point) is that "
        + "run's, and the model the one read - said in the log",
        () => arR && arR.error === "no clear route to the target" && arRPlans === 2
              && arRLogs.some((l) => l.kind === "approach_read" && l.data.again === "refused" && l.data.why === "no clear route to the target"),
        () => arRPlans + " plans, shipped " + (arR && (arR.error || "plan " + arR.n)) + "; logs " + JSON.stringify(arRLogs));
  fresh();
  let arIn = null, arInPlans = 0, arBig = null, arBigPlans = 0, arBigLogs = [], arErr = null, arErrPlans = 0, reads = [];
  try {
    world(SMALL, extract(SMALL));
    nogo.bbox = union(SMALL, boxAround([SEA_END(1)], APPROACH.READ_PAD_M + 100));
    arIn = await planInsideChart([A, B], undefined, () => aPlan(++arInPlans), "Go-To");
    reads.push(covers.length);
    world(SMALL, extract(SMALL));
    arBig = await planInsideChart([A, B], undefined, () => aPlan(++arBigPlans, { approachRead: [at(0, 300000)] }), "Go-To");
    reads.push(covers.length); arBigLogs = logs.slice();
    world(SMALL, extract(SMALL));
    arErr = await planInsideChart([A, B], undefined, () => aPlan(++arErrPlans, { error: "no clear route to the target" }), "Go-To");
    reads.push(covers.length);
  } finally { restore(); }
  check("4t. ... NOT READ where it is already read, where the read would be wider than the server extracts (logged, the "
        + "plan made stands), or where the plan was refused",
        () => arIn && arIn.n === 1 && arInPlans === 1 && arBig && arBig.n === 1 && arBigPlans === 1 && arErr && arErr.error && arErrPlans === 1
              && reads.join() === "0,0,0" && banners.length === 0
              && arBigLogs.some((l) => l.kind === "approach_read" && l.data.read === false && /^an extract of /.test(l.data.why)),
        () => "plans " + [arInPlans, arBigPlans, arErrPlans].join("/") + ", reads " + reads.join("/") + "; logs " + JSON.stringify(arBigLogs));
  fresh();
  let arPart = null, arPartPlans = 0, arPartCovers = [];
  try {
    world(SMALL, extract(SMALL));
    nogo.bbox = union(SMALL, boxAround([SEA_END(1)], 2000));
    arPart = await planInsideChart([A, B], undefined, () => aPlan(++arPartPlans), "Go-To");
    arPartCovers = covers.slice();
  } finally { restore(); }
  check("4u. ... and READ where the water round the end is read less than READ_PAD_M (2 km): read, it is read round it, "
        + "so that the plan made again finds it more than READ_EDGE_M inside the water read",
        () => arPart && arPart.n === 2 && arPartPlans === 2 && arPartCovers.length === 2 && arPartCovers[0].padM === APPROACH.READ_PAD_M,
        () => arPartPlans + " plans, reads " + arPartCovers.map((c) => c.pts.length + "pt/" + c.padM).join(", "));

  // 4m-4n. WHAT TO DO ABOUT IT, by cause; and the planner's own words in the operator's units.
  check("4m. the advice names what can help: a read that FAILED is 'command it again once the chart can be read', "
        + "a size or a route still past after the reads is the command's own advice",
        () => unchartedTip({ cause: "failed" }, "X") === "Command it again once the chart can be read there."
              && unchartedTip({ cause: "size" }, "X") === "X" && unchartedTip({ cause: "rounds" }, "X") === "X"
              && unchartedTip(null, "X") === "X"
              && failed && failed.uncharted.cause === "failed" && restless && restless.uncharted.cause === "rounds"
              && wide && wide.uncharted.cause === "size",
        () => "causes: " + [failed, restless, wide].map((x) => x && x.uncharted && x.uncharted.cause).join(", "));
  check("4n. a refusal the planner made on its own (the resume, way-round and re-approach paths) is said in the "
        + "operator's units, and any other refusal as the planner said it",
        () => planWhy({ error: "the route runs 1207 m beyond the water the chart was read over",
                        uncharted: { outM: 1207, edgeM: 100 } }) === "the route runs 1.21 km beyond the water the chart was read over"
              && planWhy({ error: "no clear route to the target" }) === "no clear route to the target",
        () => planWhy({ uncharted: { outM: 1207, edgeM: 100 } }));

  // ── 5. the server's limit ──────────────────────────────────────────────────────────────────────────────────────
  const srv = SERVER.match(/^ENC_MAX_SPAN_DEG = ([\d.]+)/m);
  check("5. the page's ENC_MAX_SPAN_DEG is the server's (asv_console.py), and encSpanRefusal refuses past it on "
        + "either side and not at it",
        () => srv && +srv[1] === ENC_MAX_SPAN_DEG
              && encSpanRefusal({ W: 0, S: 0, E: 2.0, N: 2.0 }) === null
              && /^an extract of 2\.01° × 0\.20°, and the console reads at most 2\.0° on a side$/.test(encSpanRefusal({ W: 0, S: 0, E: 2.0004, N: 0.2 }))   // just past: rounded UP
              && /^an extract of 2\.10° × 0\.20°/.test(encSpanRefusal({ W: 0, S: 0, E: 2.1, N: 0.2 }))
              && /^an extract of 0\.20° × 2\.10°/.test(encSpanRefusal({ W: 0, S: 0, E: 0.2, N: 2.1 }))
              && ENC_MAX_SPAN_DEG === 2.0,
        "server " + (srv && srv[1]) + ", page " + ENC_MAX_SPAN_DEG);
  const rn = grab("refreshNogo");
  check("5b. refreshNogo asks it of a box it is HANDED before it waits, claims or fetches anything - and returns",
        () => /const tooBig = bbox \? encSpanRefusal\(bbox\) : null;\s*if\(tooBig\)\{[^}]*return; \}/.test(rn)
              && rn.indexOf("encSpanRefusal(bbox)") < rn.indexOf("while(nogo.busy")
              && rn.indexOf("encSpanRefusal(bbox)") < rn.indexOf("fetchENCBbox("),
        "refreshNogo in static/asv.html");

  // ── 6. the wiring ──────────────────────────────────────────────────────────────────────────────────────────────
  const body = (name) => grab(name);
  const go = body("doGoTo"), rth = body("doRTH"), tr = body("doTransit"), up = body("doUpload");
  check("6. Go-To and RTH plan through planInsideChart, each over its own boat-and-target points",
        // (the search from her to the target in the route worker since 2026-10-12, and here beside it: tests/route_worker.js)
        // (since 2026-10-18 the Go-To plans through planGoToLeg, from her unless a lock transit's leg names its own start)
        () => /const plan = await planGoToLeg\(how\.from \|\| \{lat:asv\.lat,lon:asv\.lon\}, target, "Go-To"\);/.test(go)
              // (and each command's reads as one record since 2026-11-16: commandReads, `read: rd` - tests/nogo_readout.js 35e)
              && /return planInsideChart\(\[from, target\], \{read: rd\}, \(\) => \{\s*\n\s*const o = /.test(grab("planGoToLeg"))
              && /planOffThread\(\{op: "nogo", args: \{from, to: target, opts: o\}\}, \(\) => planNogoRoute\(from, target, o\)\)/.test(grab("planGoToLeg"))
              // (the boxed return's fence asked before the search, 2026-11-16: command_result 54h - and after doRTH's own
              // read, before planInsideChart reads any more: an RTH withdrawn there is planned not at all)
              && /const plan = g0 \? \{fenced: g0\} : await planInsideChart\(\[\{lat:asv\.lat,lon:asv\.lon\}, \{lat:S\.home\.lat,lon:S\.home\.lon\}\], \{read: rd\}, async \(\) => \{[^\n]*\n\s*let g = fenced\(\); if\(g\) return \{fenced: g\};\s*\n\s*const from = \{lat:asv\.lat,lon:asv\.lon\}, to = \{lat:S\.home\.lat,lon:S\.home\.lon\}, o = /.test(rth)
              && /planOffThread\(\{op: "nogo", args: \{from, to, opts: o\}\}, \(\) => planNogoRoute\(from, to, o\)\)/.test(rth),
        "doGoTo / doRTH");
  check("6b. ... and say what to do about it: the uncharted refusal gets its own advice, not 'nearer open water'",
        () => /mode==="uncharted" \? unchartedTip\(plan\.uncharted, "Go-To a point part of the way there first\."\)/.test(go)
              && /plan\.reason\.mode==="uncharted" \? unchartedTip\(plan\.uncharted, "Go-To a point on the way home first, or set Home nearer\."\)/.test(rth),
        "doGoTo / doRTH");
  const iTrPlan = tr.indexOf("await planInsideChart("), iTrHt = tr.indexOf("ht = passageHoldTarget("),
        iTrUn = tr.indexOf("if(plan.uncharted){"), iTrPost = tr.indexOf('routeCmd("/api/cmd/transit"'), iTrDraw = tr.indexOf("runRoute = plan.route");
  check("6c. the Transit works out its hold point INSIDE the plan (on the model the route is judged by), and refuses "
        + "an uncharted plan before it draws or posts anything",
        () => iTrPlan > 0 && iTrHt > iTrPlan && iTrUn > iTrPlan && iTrUn < iTrPost && iTrUn < iTrDraw
              && /const from = \{lat:asv\.lat,lon:asv\.lon\}, tgt = transit\[transit\.length-1\], o = holdOpts\(\), via = transit\.slice\(0,-1\),\s*\n\s*std = transitStandoffM\(\);/.test(tr)
              && /return routePlan\(from, line, true, std\);/.test(tr)
              && /if\(ht !== null && ht\.error\)\{/.test(tr),                   // null when refused before any planning (4h)
        "planInsideChart " + iTrPlan + ", passageHoldTarget " + iTrHt + ", uncharted refusal " + iTrUn + ", post " + iTrPost + ", draw " + iTrDraw);
  const iUpPlan = up.indexOf("await planInsideChart("), iUpUn = up.indexOf("if(plan.uncharted){"),
        iUpPost = up.indexOf('cmd("/api/cmd/upload", {route: plan.route'), iUpDraw = up.indexOf("runRoute = plan.route");
  check("6d. the Upload plans through it with its own {plan: true} (each survey's water read again), and refuses an "
        + "uncharted plan before it draws or posts anything",
        // (with the press's reads as one record since 2026-11-16: commandReads, `read: rd`)
        () => /await planInsideChart\(\[\{lat:asv\.lat, lon:asv\.lon\}, \.\.\.wps\], \{plan: true, read: rd\},/.test(up)
              && iUpUn > iUpPlan && iUpUn < iUpPost && iUpUn < iUpDraw,
        "planInsideChart " + iUpPlan + ", uncharted refusal " + iUpUn + ", post " + iUpPost + ", draw " + iUpDraw);
  const rpCalls = (H.match(/routePlan\(/g) || []).length - (H.match(/function routePlan\(/g) || []).length;
  // ... AND THE CLEARING'S DRY RUN OF UPLOAD (2026-11-06, uploadDryRun): a JUDGMENT, not a plan - it asks routePlan
  // whether Upload would refuse a leg and draws, posts and flies nothing, so it needs no chart widening (an uncharted
  // answer is reported as "not checked here; Upload checks it again"). Pinned to that function and to doing nothing else.
  const dry = grab("uploadDryRun");
  check("6e. no other routePlan caller on the page: five calls - the Transit's, the Upload's, the Upload's degraded one "
        + "with no model (which routePlan answers before it judges anything), a passage's section's (6c2), and the "
        + "blocker clearing's dry run of Upload, which posts, draws and flies nothing",
        () => rpCalls === 5 && /const raw = routePlan\(\{lat:asv\.lat, lon:asv\.lon\}, wps, false, transitStandoffM\(\)\);/.test(up)
              && (dry.match(/routePlan\(/g) || []).length === 1
              && !/cmd\(|runRoute\s*=|setPlanIntent|mission\.(lines|waypoints)\s*=|saveMission/.test(dry)
              && /if\(plan\.uncharted\) return none\(/.test(dry),
        rpCalls + " routePlan( calls, " + (dry.match(/routePlan\(/g) || []).length + " in uploadDryRun");
  // 6c2. A PASSAGE'S SECTION (2026-10-12, step 5): planned as the Transit is - through planInsideChart, its hold point worked
  // out inside the plan, an uncharted plan refused before anything is posted or drawn. (Posted as a Transit, or as an
  // RTH on the way home along a passage - step 6.)
  const ss = grab("sailSend");
  const iSsPlan = ss.indexOf("await planInsideChart("), iSsHt = ss.indexOf("ht = passageHoldTarget("),
        iSsUn = ss.indexOf("if(plan.uncharted)"), iSsPost = ss.indexOf('const r = await routeCmd(home ? "/api/cmd/rth" : "/api/cmd/transit"'),
        iSsDraw = ss.indexOf("runRoute = route");
  check("6c2. a passage's section plans as the Transit does: inside planInsideChart, its hold point inside the plan, an "
        + "uncharted plan refused before it posts or draws anything",
        () => iSsPlan > 0 && iSsHt > iSsPlan && iSsUn > iSsPlan && iSsUn < iSsPost && iSsUn < iSsDraw
              && /const o = holdOpts\(\), via = line\.slice\(0, -1\), std = transitStandoffM\(\), koLv = koAtLevel\(lv\.m\);/.test(ss)
              // (a port's section planned as a Go-To is: `line` drops the coarse points there, 2026-10-14 - tests/passage_sail.js 8c)
              // (open water first on every leg of a section, 2026-10-14 - tests/open_water.js)
              && /return routePlan\(from, \[\.\.\.via, ht\.to\], true, std, undefined, \{openWater: ow\}\);/.test(ss),
        "planInsideChart " + iSsPlan + ", passageHoldTarget " + iSsHt + ", uncharted refusal " + iSsUn + ", post " + iSsPost + ", draw " + iSsDraw);
  const pv = fs.readFileSync(path.join(__dirname, "..", "static", "js", "passage.js"), "utf8").split("\r\n").join("\n");
  // (with the water no chart covers, nogo.unread, since 2026-10-11 - the layered chart; tests/unread_water.js)
  check("6f. planNogoRoute judges the route AS FLOWN - after the lane pass, from the start - and routePlan the whole "
        + "route, every leg",
        () => /const route = kr\.route\.slice\(1\);\s*[\s\S]{0,300}const out = beyondChart\(\[\{lat: from\.lat, lon: from\.lon\}, \.\.\.route\], nogo\.bbox, undefined, nogo\.unread\);/.test(pv)
              && /const uncharted = beyondChart\(\[\{lat: start\.lat, lon: start\.lon\}, \.\.\.out\], nogo\.bbox, undefined, nogo\.unread\);/.test(pv),
        "static/js/passage.js");

  // ── 7. the passive estimate and the chart's mark ───────────────────────────────────────────────────────────────
  const distTo = F.distTo;
  // eslint-disable-next-line no-eval
  const routeLenM = eval("(" + grab("routeLenM") + ")");
  let planNogoRoute = null;
  // eslint-disable-next-line no-eval
  const transitEstCompute = eval("(" + grab("transitEstCompute") + ")");
  // eslint-disable-next-line no-eval
  // the row names its speed through spdTxt (2026-10-09, whole knots): "@ 7 kn", or a named key as itself
  // eslint-disable-next-line no-eval
  const isStepKey = eval("(" + grab("isStepKey") + ")");
  // eslint-disable-next-line no-eval
  const spdTxt = eval("(" + grab("spdTxt") + ")");
  // eslint-disable-next-line no-eval
  const transitRowHtml = eval("(" + grab("transitRowHtml") + ")");
  let outM = 429;
  planNogoRoute = (from, to) => ({ error: "the route runs 429 m beyond the water the chart was read over",
                                   uncharted: { route: [at(0, 1000), { lat: to.lat, lon: to.lon }], outM } });
  const est = await transitEstCompute(A, [at(1000, 1000)], null);
  const row = transitRowHtml("Transit", est.transit, 2, "high", 0);
  check("7. the passive transit estimate reports a route past the chart as an ESTIMATE over water not yet read - its "
        + "length, and a note that the command reads it first - never as 'unroutable'",
        () => est.transit && est.transit.uncharted === true && Math.abs(est.transit.m - (1000 + 1000)) < 1
              && !est.transit.err && /part of it over water the chart is not yet read over - the command reads it first/.test(row)
              && !/unroutable/.test(row),
        () => JSON.stringify(est.transit) + " -> " + row.replace(/<[^>]*>/g, ""));
  outM = 0;
  const rowEdge = transitRowHtml("Transit", (await transitEstCompute(A, [at(1000, 1000)], null)).transit, 2, "high", 0);
  check("7c. ... and one that only comes within the margin of the edge - never past it - says THAT, not 'not yet read'",
        () => /it runs near the edge of the water the chart was read over - the command reads it first/.test(rowEdge)
              && !/not yet read/.test(rowEdge),
        () => rowEdge.replace(/<[^>]*>/g, ""));
  const estH = await transitEstCompute(A, [at(1000, 1000)], at(0, 0));
  const rowH = transitRowHtml("RTH", estH.rth, 2, "high", 0);
  check("7e. ... and so does the RTH row (the plan's last waypoint home), not 'unroutable'",
        () => estH.rth && estH.rth.uncharted === true && Math.abs(estH.rth.m - 2000) < 1 && !estH.rth.err
              && /near the edge of the water the chart was read over - the command reads it first/.test(rowH) && !/unroutable/.test(rowH),
        () => JSON.stringify(estH.rth) + " -> " + rowH.replace(/<[^>]*>/g, ""));
  // 7f (the review of the review, 2026-11-30): THE RTH ROW JUDGES HER HOLD AT HOME WITH HER RADIUS, as the RTH she would
  // be sent does - with none the planner took the 2 m floor, 8 m of margin where the DriX's RTH asks 10, and the row
  // showed a way home the command refused; the transit leg, which ends at a waypoint she runs on from, with none; the
  // row's key carries it (RUN from the page's source), and the scheduler hands the same radius to both.
  const asked = [];
  planNogoRoute = (from, to, o) => { asked.push(o); return { route: [from, to], holdClear: 9 }; };
  await transitEstCompute(A, [at(1000, 1000)], at(0, 0), 4);
  const withR = asked.splice(0);
  await transitEstCompute(A, [at(1000, 1000)], at(0, 0));
  const without = asked.splice(0);
  // eslint-disable-next-line no-new-func
  const keyOf = (r) => new Function("nogo", "M_PER_DEG_LAT", "TRANSIT_REKEY_M", "V", grab("transitEstKey") + "\nreturn transitEstKey;")(
    { bbox: null, ready: true, band: "enc_harbour", buffer: 5 }, 111320, 50, { REACH_ROCK: "land" })(A, [at(1000, 1000)], at(0, 0), r);
  const sched = grab("scheduleTransitEst");
  check("7f. the RTH row judges her hold at HOME with her radius, as the RTH does (the review of the review: with none "
        + "it took the 2 m floor and showed a way home the DriX's RTH refused); the transit leg asks none; the row's key "
        + "carries the radius, and the scheduler hands the same one to both",
        () => withR.length === 2 && withR[0] === undefined && !!withR[1] && withR[1].holdR === 4
              && without.length === 2 && without[1] === undefined && keyOf(2) !== keyOf(4)
              && /const holdR = holdRadiusM\(\), key = transitEstKey\(boat, wps, home, holdR\);/.test(sched)
              && /transitEstCompute\(transitEstBoat\(\), mission\.waypoints\|\|\[\], S&&S\.home, holdR\)/.test(sched),
        () => JSON.stringify({ withR, without, keys: [keyOf(2) === keyOf(4) ? "SAME" : "differ"] }));
  const keySrc = grab("transitEstKey");
  check("7d. the estimate is computed again once the chart is read further: its cache key carries the box",
        () => /const bb = nogo\.bbox \? \[nogo\.bbox\.W, nogo\.bbox\.S, nogo\.bbox\.E, nogo\.bbox\.N\]/.test(keySrc)
              && /nogo\.ready, nogo\.band, nogo\.buffer, wps\.length, bb\]\.join\("\|"\)/.test(keySrc),
        "transitEstKey");
  check("7b. the chart marks the spot in words of its own, not 'blocked by' - past the water read, or near its edge "
        + "when the route only came into the margin - and the refusals hand it which",
        () => /V\.mode==="uncharted" \? \(V\.near \? "near the edge of the chart read" : "past the water the chart was read over"\)/.test(grab("drawViolation"))
              && /near:!!reason\.near/.test(grab("violationFromReason"))
              && /near: !\(out\.outM > 0\)\}/.test(pv)
              && (grab("doTransit").match(/near:!\(plan\.uncharted\.outM > 0\)/g) || []).length === 1
              && (grab("doUpload").match(/near:!\(plan\.uncharted\.outM > 0\)/g) || []).length === 1,
        "drawViolation / violationFromReason / planNogoRoute / doTransit / doUpload");

  // ── 8. THE HOLD DISC STAYS INSIDE THE READ WATER (found by the review) ────────────────────────────────────────────
  // holdClearM measures out to 500 m and past the box edge the model is empty, so a target 300 m inside the box with
  // land 350 m off, outside the extract, shipped a 497 m disc: the vessel drives a STRAIGHT chord back inside it.
  let capped = null, uncapped = null, insideT = null;
  try {
    const T = at(300, 0);                                            // open water 300 m inside the box, 500 m from the island
    world(SMALL, extract(SMALL));
    capped = P.planNogoRoute(A, T, {});
    insideT = P.insideBoxM(T, SMALL);
    world(null, extract(SMALL));
    uncapped = P.planNogoRoute(A, T, {});
  } finally { restore(); }
  check("8. the hold disc a plan ships is capped at the hold point's distance to the box edge, less the buffer - and "
        + "a planner given no box measures it as before",
        () => capped && !capped.error && uncapped && !uncapped.error
              && Math.abs(capped.holdClear - (insideT - 3)) < 0.01 && uncapped.holdClear > capped.holdClear + 50,
        () => (capped && capped.holdClear != null ? "capped " + capped.holdClear.toFixed(1) : "?") + " m (the point "
              + (insideT != null ? insideT.toFixed(1) : "?") + " m inside); with no box "
              + (uncapped && uncapped.holdClear != null ? uncapped.holdClear.toFixed(1) : "?") + " m");

  // ── 9. THE REVIEW'S WIRING ─────────────────────────────────────────────────────────────────────────────────────
  const taut = grab("tautRoundHer"), rfh = grab("resumeFromHere"), upl = grab("doUpload");
  check("9. a taut way round her that runs past the read water is not taken: tautRoundHer judges every route it "
        + "returns, and hands one past the box to the router, which refuses it by name",
        () => /if\(beyondChart\(\[\{lat: fromLL\.lat, lon: fromLL\.lon\}, \.\.\.route\], nogo\.bbox, undefined, nogo\.unread\)\) return null;/.test(taut)
              && (taut.match(/return \{route/g) || []).length === 1,
        "tautRoundHer");
  // (its read and its plan's, one record since 2026-11-16: commandReads, `read: rd`)
  const iCov = rfh.indexOf("await ensureNogoCovers([from, target], null, {read: rd});"), iPic = rfh.indexOf("await planInsideChart([from, target], {read: rd}");
  const closure = iPic > 0 ? rfh.slice(iPic, rfh.indexOf('}, "Resume from here");', iPic)) : "";
  check("9b. Resume from here plans its way in through planInsideChart, AFTER its read, with her and the contacts' "
        + "model taken again INSIDE the plan - not the ones taken before a read that may have replaced the model",
        () => iCov > 0 && iPic > iCov
              && /const ais = aisKoDrawn \|\| \[\];/.test(closure) && /const koIn = koRoundHer\(ais, her, std\);/.test(closure)
              && /const o = \{\.\.\.holdOpts\(\), standoffM: patClipBufM\(\), ko: koIn, flyThrough: true\};/.test(closure)
              && /planOffThread\(\{op: "nogo", args: \{from, to: target, opts: o\}\}, \(\) => planNogoRoute\(from, target, o\)\)/.test(closure),
        "resumeFromHere");
  const iConfirm = upl.indexOf('"Upload WITHOUT routing"'), iRaw = upl.indexOf("const raw = routePlan(");
  const between = iConfirm > 0 && iRaw > iConfirm ? upl.slice(iConfirm, iRaw) : "";
  check("9c. an Upload confirmed WITHOUT a model asks again whether the model landed during the confirm, and sends "
        + "nothing unrouted if it did",
        () => /if\(nogo\.ready\)\{\s*showBanner\("The chart model finished loading while Upload was waiting - NOTHING WAS UPLOADED/.test(between)
              && /render\(\); return;/.test(between),
        "doUpload");

  // ── 10. THE VESSELS ALONG A PASSAGE, READ AS IT IS PLANNED (2026-10-07) ───────────────────────────────────────────
  // The page's own readPassageAis against a stand-in proxy: it answers the vessels within `show_km` of each center it
  // is asked, as the real one does at sea (or the whole lake). Along an 18 km passage the plan is read from centers 1.5
  // radii apart - every point of it within a radius of one - the answers merged by MMSI; at most PASSAGE_AIS_MAX_READS
  // reads; one read on a lake; and nothing at all, nogo.ais null, when the proxy does not answer.
  {
    const realFetch = globalThis.fetch, asked = [];
    const vessels = [0, 4000, 9000, 13500, 18000].map((n, i) => { const p = F.fromEN(0, n); return { mmsi: 100 + i, lat: p.lat, lon: p.lon, sog: 0 }; });
    let mode = "sea", up = true, bad = false;
    globalThis.fetch = async (url) => {
      const [lat, lon] = url.split("center=")[1].split(",").map(Number);
      asked.push({ lat, lon });
      if (!up) return { json: async () => ({ ok: false, vessels: [] }) };
      if (bad) return { json: async () => ({ ok: true, vessels: [null], area: { mode: "sea", show_km: 9.26 } }) };   // (10b: it throws)
      const within = mode === "lake" ? vessels : vessels.filter((v) => distTo({ lat, lon }, v) <= 9260);
      // (the real proxy sends no radius with a lake; this one does, so it is the lake rule that holds it to one read)
      return { json: async () => ({ ok: true, vessels: within, area: mode === "lake" ? { mode: "lake", name: "Lake Test", show_km: 9.26 }
                                                                                       : { mode: "sea", show_km: 9.26 } }) };
    };
    const A10 = F.fromEN(0, 0), B10 = F.fromEN(0, 18000);
    try {
      await readPassageAis([A10, B10]);
      const sea = { reads: asked.length, ids: (nogo.ais && nogo.ais.vessels.map((v) => v.mmsi).sort().join(",")) || "",
                    fresh: !!(nogo.ais && Date.now() - nogo.ais.polledAt < 5000),
                    covered: [0, 3000, 6000, 9000, 12000, 15000, 18000].every((n) => asked.some((c) => distTo(c, F.fromEN(0, n)) <= 9260)) };
      asked.length = 0;
      const many = []; for (let k = 0; k <= 20; k++) many.push(F.fromEN(k % 2 ? 2000 : 0, k * 9000));   // a 180 km plan
      await readPassageAis(many);
      const capped = asked.length;
      asked.length = 0; mode = "lake";
      await readPassageAis([A10, B10]);
      const lake = asked.length;
      asked.length = 0; mode = "sea"; up = false;
      await readPassageAis([A10, B10]);
      const down = { reads: asked.length, ais: nogo.ais };
      check("10. AN 18 km PASSAGE IS READ ALONG ITS LENGTH: centers 1.5 radii apart cover every point of it, the answers "
            + "merged by MMSI (all five vessels, each once); a 180 km plan is held to PASSAGE_AIS_MAX_READS reads; a lake is "
            + "one read; and a proxy that does not answer leaves nogo.ais null (the chart's model alone, as before)",
            sea.reads === 3 && sea.covered && sea.ids === "100,101,102,103,104" && sea.fresh
              && capped === PASSAGE_AIS_MAX_READS && lake === 1 && down.reads === 1 && down.ais === null,
            "sea: " + sea.reads + " reads, vessels " + sea.ids + ", covered " + sea.covered + "; 180 km: " + capped
              + " reads; lake: " + lake + "; down: " + down.reads + " read, nogo.ais " + JSON.stringify(down.ais));
      // 10b. A READ ASKED INTO A HOLDER OF ITS OWN (2026-12-06: Set Home's test asks the vessels round the chosen point -
      // asv.html doSetHome, tests/measure_tool.js 15b7) is written THERE and nowhere else: the read a plan is holding in
      // nogo.ais is neither emptied nor replaced under it. One point is one read; no answer is null, in the holder.
      // An answer the read cannot take (it throws inside) is null in the holder too, the plan's read untouched.
      // PROVEN BY MUTATION, 2026-12-06 - 8 mutants of the page's readPassageAis, each on a scratch clone of the tree with
      // this suite run there, 8 of 8 caught. By 10b: the read written on the plan's whatever holder it is handed; the
      // plan's read emptied whatever holder it is handed; the holder's last read left standing when nothing answers;
      // a read that throws empties the plan's read. By 10c: no bound on a read (the abort never armed); the abort not
      // handed to the request; the bound raised past the 4 s the README states; the bound multiplied where it is used.
      const PLANS = { vessels: [], polledAt: 1 };                  // the read a plan being laid is holding
      nogo.ais = PLANS; asked.length = 0; mode = "sea"; up = true;
      const own = {};
      await readPassageAis([A10], own);
      const mine = { reads: asked.length, at: asked.length === 1 && distTo(asked[0], A10) < 2,
                     ids: (own.ais && own.ais.vessels.map((v) => v.mmsi).sort().join(",")) || "",
                     fresh: !!(own.ais && Date.now() - own.ais.polledAt < 5000), plans: nogo.ais === PLANS };
      up = false;
      await readPassageAis([A10], own);
      const mineDown = { ais: own.ais, plans: nogo.ais === PLANS };
      up = true; bad = true; own.ais = "untouched";
      await readPassageAis([A10], own);
      const mineBad = { ais: own.ais, plans: nogo.ais === PLANS };
      bad = false;
      check("10b. ... and a read asked INTO A HOLDER OF ITS OWN (Set Home's test of the chosen point) is written there and "
            + "nowhere else: one read at the one point, the vessels round it; no answer, or an answer it cannot take, "
            + "null in the holder - and the read a plan is holding in nogo.ais is neither emptied nor replaced",
            mine.reads === 1 && mine.at && mine.ids === "100,101,102" && mine.fresh && mine.plans
              && mineDown.ais === null && mineDown.plans && mineBad.ais === null && mineBad.plans,
            "holder: " + mine.reads + " read" + (mine.at ? " at the point" : " NOT at the point") + ", vessels " + mine.ids
              + ", the plan's read " + (mine.plans ? "untouched" : "CHANGED") + "; down: holder " + JSON.stringify(mineDown.ais)
              + ", the plan's read " + (mineDown.plans ? "untouched" : "CHANGED") + "; a bad answer: holder "
              + JSON.stringify(mineBad.ais) + ", the plan's read " + (mineBad.plans ? "untouched" : "CHANGED"));
      // 10c. THE READ IS BOUNDED (2026-12-06, the review of Set Home's test). Set Home's point is now sent only after this
      // read, so its bound - PASSAGE_AIS_TIMEOUT_MS, the "4 s at most" the README states - is all that stands between a
      // proxy that takes the request and never answers and a Home never sent. The page's own function once more, built
      // with a 60 ms bound in place of the 4 s, against a proxy that settles only when its request is aborted.
      // (`armed`: the delay the abort's timer is handed, taken where the function asks for it - the bound ITSELF, where
      //  "given up inside 3 s" would pass a bound multiplied at its use. The skeptic's note on this check, 2026-12-06.)
      const armed = [];
      const readShort = (() => {
        const PASSAGE_AIS_TIMEOUT_MS = 60;
        // eslint-disable-next-line no-shadow
        const setTimeout = (fn, ms) => { armed.push(ms); return globalThis.setTimeout(fn, ms); };
        // eslint-disable-next-line no-eval
        return eval("(" + grab("readPassageAis") + ")");
      })();
      let handed = null;
      globalThis.fetch = (url, o) => new Promise((res, rej) => {
        handed = o && o.signal ? o.signal : null;
        if (handed) handed.addEventListener("abort", () => rej(new Error("aborted")));
      });
      nogo.ais = PLANS;
      const slow = { ais: "untouched" }, t10c = Date.now();
      const settled = await Promise.race([readShort([A10], slow).then(() => true), new Promise((r) => setTimeout(() => r(false), 3000))]);
      const took10c = Date.now() - t10c;
      check("10c. ... and the read is BOUNDED: a proxy that takes the request and never answers is given up at the bound "
            + "(PASSAGE_AIS_TIMEOUT_MS: 4 s on the page, 60 ms here - the abort armed with the bound itself, once) with "
            + "nothing read - so the Home that waits on it is sent",
            settled === true && slow.ais === null && nogo.ais === PLANS && !!handed && handed.aborted === true
              && armed.length === 1 && armed[0] === 60 && PASSAGE_AIS_TIMEOUT_MS === 4000,
            (settled ? "given up after " + took10c + " ms" : "NOT given up in 3 s") + ", holder " + JSON.stringify(slow.ais)
              + ", the request " + (handed ? (handed.aborted ? "aborted" : "NOT aborted") : "given no abort signal")
              + ", the abort armed with " + JSON.stringify(armed) + " ms, the page's bound " + PASSAGE_AIS_TIMEOUT_MS + " ms");
    } finally { globalThis.fetch = realFetch; nogo.ais = null; }
  }

  // ── 10d-10k. A PLAN MADE AGAIN READS THE VESSELS AGAIN (2026-12-06; Andy: "Yes fix both") ───────────────────────────
  // planInsideChart reads the vessels along the command before its first plan. A plan it makes again follows a wider
  // chart read - 53 to 65 s on the live checks - and passageKo counts no vessel from a read over AIS_KO_STALE_S (40 s)
  // old: the plan made again was laid as if none lay moored. Run here on the miniature world with the page's own
  // readPassageAis against a stand-in proxy (one vessel stopped, near A), the clock moved on by the wide read, and the
  // real passageKo asked, as each plan is made, what it would lay round.
  // PROVEN BY MUTATION, 2026-12-06 - 15 mutants of planInsideChart's read made again, each ONE change on a scratch
  // clone of the tree with this suite run there, 15 of 15 caught:
  //   no read made again after a wide chart read                    -> 10d, 10f, 10g, 10h, 10i, 10j
  //   no read made again after an approach's read                   -> 10e, 10g, 10h, 10i, 10k
  //   the read made again written straight into nogo.ais            -> 10f
  //   the read made again taken but never adopted                   -> 10d, 10e, 10i
  //   the read made again BEFORE the wide chart read                -> 10d, 10i, 10j
  //   no withdrawal check after it (the wide read's)                -> 10g
  //   one that got no answer adopted (the plan's read emptied)      -> 10f
  //   no withdrawal check after it (the approach's)                 -> 10g
  //   after a wide read, along the command's own line only          -> 10h, 10j
  //   after an approach's read, along the command's own line only   -> 10h, 10k
  //   before the paint wait (the wide read's)                       -> 10i
  //   before the paint wait (the approach's)                        -> 10i
  //   after a wide read, the line, a jump back, then the route      -> 10j
  //   after an approach's, the line and its end (detour dropped)    -> 10k
  //   after an approach's, along its end alone                      -> 10h, 10k
  // (and a transit's closure asking the chart's model alone, in place of passageHoldTarget -> 6c)
  {
    const realFetch = globalThis.fetch, realNow = Date.now, AIS_KO_STALE_S = require("../static/js/ais_keepout.js").AIS_KO_STALE_S;
    const SHIP = { mmsi: 990000003, name: "TEST MOORED", lat: at(-200, 200).lat, lon: at(-200, 200).lon, sog: 0, cog: null,
                   heading: 90, length: 60, age: 0 };
    // (on a lake one read is the whole lake; at sea - 10h - each answers within show_km, cut to 1 km here so that where it
    //  reads shows: every center asked is kept, with how many plans had been made when it was asked)
    // (10l: `answer` may say "none" - an answer with no vessel in it - and `hold` keep a read waiting until it is let go)
    let clock = realNow(), reads = 0, answer = () => true, seen = [], atSea = false, asked = [], reachKm = () => 1.0, hold = () => null;
    globalThis.fetch = async (url) => {
      reads++;
      const [lat, lon] = String(url).split("center=")[1].split(",").map(Number);
      asked.push({ lat, lon, plans: seen.length });
      const ok = answer(reads), held = hold(reads);
      if (held) await held;
      return { json: async () => (!ok ? { ok: false, vessels: [] }
        : { ok: true, vessels: ok === "none" ? [] : [SHIP], area: atSea ? { mode: "sea", show_km: reachKm(seen.length) } : { mode: "lake", name: "Lake Test", show_km: 9.26 } }) };
    };
    // what each plan would lay round, asked as it is made: the read it has, how old, and the vessels passageKo counts
    const look = () => { const a = nogo.ais, k = P.passageKo(nogo.ko);
                         seen.push({ read: a, age: a ? clock - a.polledAt : null, moored: (k && k.moored || []).length }); };
    // one command, end to end: `hook` is what happens while a chart read is waited on (here: the clock moves on)
    const runWith = async (hook, plan, what) => {
      fresh(); seen = []; reads = 0; nogo.ais = null;
      try { world(SMALL, extract(SMALL)); onCover = hook;
            return await planInsideChart([A, B], undefined, () => { look(); return plan(); }, what); }
      finally { restore(); nogo.ais = null; onCover = null; }
    };
    const said = () => JSON.stringify(seen.map((s) => ({ age: s.age, moored: s.moored }))) + ", " + reads + " read(s)";
    Date.now = () => clock;
    try {
      // 10d. the wide read takes 60 s
      const got = await runWith((pts, padM) => { if (padM === CHART_WIDEN_PAD_M) clock += 60000; }, () => P.planNogoRoute(A, B, {}), "Go-To");
      const s10d = said(), seen10d = seen.slice(), reads10d = reads;
      check("10d. A PLAN MADE AGAIN AFTER A WIDE CHART READ (60 s, past AIS_KO_STALE_S) READS THE VESSELS AGAIN: each plan "
            + "has a read of its own, taken after the chart read before it - none older than the plan - and the plan made "
            + "again counts the stopped vessel as the first did",
            () => !!got && !got.error && !!got.route && seen10d.length >= 2 && reads10d === seen10d.length
                  && seen10d.every((s) => s.read && s.age === 0 && s.moored === 1) && seen10d[1].read !== seen10d[0].read
                  && AIS_KO_STALE_S * 1000 < 60000,
            () => (got ? got.error || "planned" : "no answer") + "; per plan: " + s10d);
      // 10e. ... and the plan made again over an approach's seaward end
      let n10e = 0;
      const got10e = await runWith((pts, padM) => { if (padM === APPROACH.READ_PAD_M) clock += 60000; }, () => aPlan(++n10e), "Go-To");
      const s10e = said(), seen10e = seen.slice(), reads10e = reads;
      check("10e. ... and so does the plan made again over the chart read out to an approach's seaward end (60 s): its "
            + "own read, the vessel counted",
            () => !!got10e && got10e.n === 2 && seen10e.length === 2 && reads10e === 2
                  && seen10e.every((s) => s.read && s.age === 0 && s.moored === 1),
            () => (got10e ? "plan " + got10e.n + " shipped" : "no answer") + "; per plan: " + s10e);
      // 10f. a read made again that gets NO answer leaves the first (10 s old here) - whose age passageKo still judges
      answer = (k) => k === 1;
      const got10f = await runWith((pts, padM) => { if (padM === CHART_WIDEN_PAD_M) clock += 10000; }, () => P.planNogoRoute(A, B, {}), "Go-To");
      const s10f = said(), seen10f = seen.slice(), reads10f = reads;
      answer = () => true;
      check("10f. ... a read made again that gets NO ANSWER leaves the first one standing, not emptied - here 10 s old, and "
            + "its vessel still counted (passageKo judges its age, as ever)",
            () => !!got10f && !got10f.error && seen10f.length >= 2 && reads10f === seen10f.length
                  && seen10f[1].read === seen10f[0].read && seen10f[1].age === 10000 && seen10f[1].moored === 1,
            () => (got10f ? got10f.error || "planned" : "no answer") + "; per plan: " + s10f);
      // 10g. a Stop pressed while the vessels are read again - after the wide read, and after the approach's
      answer = (k) => { if (k === 2) { routeStopGen++; routeStopName = "STOP"; } return true; };
      const got10g = await runWith((pts, padM) => { if (padM === CHART_WIDEN_PAD_M) clock += 60000; }, () => P.planNogoRoute(A, B, {}), "Go-To");
      const s10g = said(), seen10g = seen.slice(), reads10g = reads;
      let n10g = 0;
      const got10gA = await runWith((pts, padM) => { if (padM === APPROACH.READ_PAD_M) clock += 60000; }, () => aPlan(++n10g), "Go-To");
      const s10gA = said(), seen10gA = seen.slice(), reads10gA = reads;
      answer = () => true; routeStopName = null;
      check("10g. ... and a STOP pressed while the vessels are read again withdraws the plan there: no plan made again - "
            + "after a wide chart read, and after the read out to an approach's end",
            () => !!got10g && got10g.withdrawn === true && seen10g.length === 1 && reads10g === 2
                  && !!got10gA && got10gA.withdrawn === true && seen10gA.length === 1 && reads10gA === 2,
            () => "the wide read: " + JSON.stringify(got10g && { withdrawn: got10g.withdrawn, error: got10g.error }) + "; per plan: " + s10g
                  + " | the approach: " + JSON.stringify(got10gA && { withdrawn: got10gA.withdrawn, error: got10gA.error }) + "; per plan: " + s10gA);
      // 10h. ... READ ALONG THE WATER THE PLAN MADE AGAIN IS LAID IN (the review, 2026-12-06): a route widened past the
      // chart can run farther from the command's own line than a read reaches. At sea, each answering within 1 km: after
      // the wide read, the vessels are read along the route the chart was read along (the first plan's, refused - it ran
      // round the island, into water the extract did not hold); after the approach's read, out to the approach's end.
      atSea = true; asked = [];
      let first10h = null;
      const got10h = await runWith((pts, padM) => { if (padM === CHART_WIDEN_PAD_M) clock += 60000; },
                                   () => { const r = P.planNogoRoute(A, B, {}); if (!first10h) first10h = r; return r; }, "Go-To");
      const asked10h = asked.slice();
      let n10h = 0; asked = [];
      const got10hA = await runWith((pts, padM) => { if (padM === APPROACH.READ_PAD_M) clock += 60000; }, () => aPlan(++n10h), "Go-To");
      const asked10hA = asked.slice();
      atSea = false; asked = [];
      const REACH = 1000, reached = (cs, q) => cs.some((c) => distTo(c, q) <= REACH + 1);
      const at10 = (cs, k) => cs.filter((c) => c.plans === k);
      const refused = first10h && first10h.uncharted && first10h.uncharted.pts ? first10h.uncharted.pts : [];
      const beyond = refused.filter((q) => !reached(at10(asked10h, 0), q));   // the refused route's water the first read missed
      const en = (q) => { const p = F.toEN(q); return Math.round(p.e) + "," + Math.round(p.n); };
      check("10h. ... and READ ALONG THE WATER THE PLAN MADE AGAIN IS LAID IN, not the command's own line alone: at sea, each "
            + "read answering within 1 km - after a wide chart read, every point of the route the chart was read along "
            + "(the first plan's, refused) is within a read made again, those the first read missed included; after an "
            + "approach's read, the approach's end is, and so is the plan's own water (it REPLACES the first read)",
            () => !!got10h && !got10h.error && refused.length > 0 && beyond.length > 0
                  && refused.every((q) => reached(at10(asked10h, 1), q))
                  && !!got10hA && got10hA.n === 2 && !reached(at10(asked10hA, 0), SEA_END(1)) && reached(at10(asked10hA, 1), SEA_END(1))
                  && reached(at10(asked10hA, 1), A) && reached(at10(asked10hA, 1), B),
            () => (got10h ? got10h.error || "planned" : "no answer") + "; the refused route " + refused.length + " point(s), "
                  + beyond.length + " past the first read (e.g. " + (beyond[0] ? en(beyond[0]) : "-") + " m), "
                  + refused.filter((q) => !reached(at10(asked10h, 1), q)).length + " past the read made again; centers: first "
                  + at10(asked10h, 0).map(en).join(" ") + " | again " + at10(asked10h, 1).map(en).join(" ")
                  + " || the approach: " + (got10hA ? "plan " + got10hA.n : "no answer") + ", its end "
                  + (reached(at10(asked10hA, 1), SEA_END(1)) ? "read again" : "NOT read again") + "; centers again "
                  + at10(asked10hA, 1).map(en).join(" "));
      // 10i. ... and AFTER THE LAST WAIT BEFORE THE PLAN (the review, 2026-12-06): the 50 ms wait for the banner's paint
      // lasts a second in a hidden tab, and a minute once it has been hidden five. Here each such wait lasts a minute
      // (the chart reads none): read before it, the vessels would be a minute old when the plan is made.
      // (each such wait is counted: a page whose paint wait is no longer 50 ms fails this check, rather than passing it
      //  with no wait moved - the review, 2026-12-06)
      const realSetTimeout = globalThis.setTimeout;
      let waits = 0;
      globalThis.setTimeout = (fn, ms, ...rest) => { if (ms === 50) { clock += 60000; waits++; } return realSetTimeout(fn, ms, ...rest); };
      let got10i = null, got10iA = null, seen10i = [], seen10iA = [], s10i = "", s10iA = "", n10i = 0, w10i = 0, w10iA = 0;
      try {
        got10i = await runWith(null, () => P.planNogoRoute(A, B, {}), "Go-To");
        seen10i = seen.slice(); s10i = said(); w10i = waits; waits = 0;
        got10iA = await runWith(null, () => aPlan(++n10i), "Go-To");
        seen10iA = seen.slice(); s10iA = said(); w10iA = waits;
      } finally { globalThis.setTimeout = realSetTimeout; }
      check("10i. ... and the vessels are read again AFTER the last wait before the plan made again (a hidden tab's paint "
            + "wait, a minute here - one before each plan made again): each plan's read is its own and none is older "
            + "than the plan - after a wide chart read, and after an approach's",
            () => !!got10i && !got10i.error && seen10i.length >= 2 && seen10i.every((s) => s.read && s.age === 0 && s.moored === 1)
                  && w10i === seen10i.length - 1
                  && !!got10iA && got10iA.n === 2 && seen10iA.length === 2 && seen10iA.every((s) => s.read && s.age === 0 && s.moored === 1)
                  && w10iA === 1,
            () => "the wide read: per plan " + s10i + ", " + w10i + " paint wait(s) | the approach: per plan " + s10iA + ", "
                  + w10iA + " paint wait(s)");
      // 10j. ... SPENT ON THE ROUTE (the review, 2026-12-06). A read is PASSAGE_AIS_MAX_READS centers at most, spread evenly
      // where its line is longer than they reach; read along the command's own line and a jump back to her start before
      // the refused route, they are spent off it - on a long command, spread past covering it. Here each read made again
      // answers within just what eight centers need to cover the refused route alone (its length / 14, plus 5 %):
      // every point of it is within one.
      atSea = true; asked = [];
      let first10j = null, len10j = 0;
      reachKm = (k) => (k >= 1 && len10j > 0 ? len10j / 14 * 1.05 / 1000 : 1.0);
      const got10j = await runWith((pts, padM) => { if (padM === CHART_WIDEN_PAD_M) clock += 60000; },
        () => { const r = P.planNogoRoute(A, B, {});
                if (!first10j) { first10j = r; const q = (r && r.uncharted && r.uncharted.pts) || [];
                                 for (let i = 1; i < q.length; i++) len10j += distTo(q[i - 1], q[i]); }
                return r; }, "Go-To");
      const asked10j = asked.slice();
      atSea = false; asked = []; reachKm = () => 1.0;
      const R10j = len10j / 14 * 1.05, again10j = at10(asked10j, 1);
      const refused10j = (first10j && first10j.uncharted && first10j.uncharted.pts) || [];
      const missed10j = refused10j.filter((q) => !again10j.some((c) => distTo(c, q) <= R10j + 1));
      check("10j. ... and the read made again after a wide chart read is SPENT ON THE REFUSED ROUTE, from her: with each read "
            + "answering within just what " + PASSAGE_AIS_MAX_READS + " need to cover that route alone, every point of it "
            + "is within one",
            () => !!got10j && !got10j.error && refused10j.length > 1 && len10j > 0 && again10j.length > 0
                  && again10j.length <= PASSAGE_AIS_MAX_READS && missed10j.length === 0,
            () => (got10j ? got10j.error || "planned" : "no answer") + "; the refused route " + Math.round(len10j) + " m, "
                  + refused10j.length + " point(s), each read reaching " + Math.round(R10j) + " m; " + again10j.length
                  + " read(s) made again, " + missed10j.length + " point(s) past them (e.g. "
                  + (missed10j[0] ? en(missed10j[0]) : "-") + "); centers " + again10j.map(en).join(" "));
      // 10k. ... AND AFTER A WIDER READ AND THEN AN APPROACH'S (the review, 2026-12-06): the plan that ships is the one made
      // again over the approach's end, laid with the last read made - which REPLACES the one along the detour. So it is
      // read along that plan's own route (round the island, where the widening sent it) out to the approach's end, each
      // read reaching just what eight need to cover that line: every point of it is within one.
      atSea = true; asked = [];
      const plans10k = []; let approached = -1, len10k = 0;
      reachKm = (k) => (approached >= 0 && k > approached && len10k > 0 ? len10k / 14 * 1.05 / 1000 : 1.0);
      const got10k = await runWith((pts, padM) => { if (padM === CHART_WIDEN_PAD_M || padM === APPROACH.READ_PAD_M) clock += 60000; },
        () => { let r = P.planNogoRoute(A, B, {});
                if (approached < 0 && plans10k.length > 0 && r && !r.error && !r.uncharted && r.route && r.route.length) {
                  approached = plans10k.length; r = { ...r, approachRead: [SEA_END(1)] };
                  const q = [A, ...r.route, SEA_END(1)];
                  for (let i = 1; i < q.length; i++) len10k += distTo(q[i - 1], q[i]);
                }
                plans10k.push(r); return r; }, "Go-To");
      const asked10k = asked.slice();
      atSea = false; asked = []; reachKm = () => 1.0;
      const R10k = len10k / 14 * 1.05, p10k = approached >= 0 ? plans10k[approached] : null;
      const last10k = at10(asked10k, plans10k.length - 1), first10k = at10(asked10k, 0);
      const own10k = p10k ? [A, ...p10k.route, SEA_END(1)] : [];
      const missed10k = own10k.filter((q) => !last10k.some((c) => distTo(c, q) <= R10k + 1));
      const off10k = own10k.filter((q) => !first10k.some((c) => distTo(c, q) <= 1001));
      check("10k. ... and after a WIDER chart read AND THEN an approach's, the read the shipped plan is laid with runs along "
            + "the plan's own route - the detour the widening made - out to the approach's end: every point of it within "
            + "a read, those the command's own line does not reach included",
            () => approached >= 1 && plans10k.length === approached + 2 && !!got10k && !got10k.error
                  && off10k.length > 0 && missed10k.length === 0 && last10k.length <= PASSAGE_AIS_MAX_READS,
            () => (got10k ? got10k.error || "planned" : "no answer") + "; " + plans10k.length + " plan(s), the approach's at "
                  + approached + "; its line " + Math.round(len10k) + " m, " + own10k.length + " point(s), " + off10k.length
                  + " past the first read; each read reaching " + Math.round(R10k) + " m, " + missed10k.length
                  + " point(s) past the last read (e.g. " + (missed10k[0] ? en(missed10k[0]) : "-") + "); centers "
                  + last10k.map(en).join(" "));
      // 10l. EACH COMMAND PLANS WITH ITS OWN READ (2026-12-06). `nogo.ais` was one slot for every command: a command
      // planning beside another emptied it as its own read began and replaced it as that read landed, so a plan made
      // again after a read made again that got no answer took what the slot held then. Here a Go-To's route runs past the
      // chart; while the chart is read along it (10 s), a second command starts and reads the vessels; the Go-To's read
      // made again gets no answer. That second read LANDS first, finding no vessel there - or is STILL WAITED ON (the slot
      // emptied) - when the Go-To plans again: each plan the Go-To makes is laid with its OWN read, the stopped vessel
      // counted; the second command plans with its own; and the slot holds the latest read that landed - the Go-To's
      // read made again, where that one answers.
      const twoAtOnce = async (secondAnswer, secondHeld, againAnswer) => {
        fresh(); seen = []; reads = 0; nogo.ais = null;
        let second = null, secondRead = "never planned", release = null;
        answer = (k) => (k === 1 ? true : k === 2 ? secondAnswer : !!againAnswer);
        hold = (k) => (k === 2 && secondHeld ? new Promise((r) => { release = r; }) : null);
        try {
          world(SMALL, extract(SMALL));
          onCover = (pts, padM) => {
            if (padM !== CHART_WIDEN_PAD_M || second) return;
            clock += 10000;
            second = planInsideChart([A, B], undefined, () => { secondRead = nogo.ais; return { route: [A, B] }; }, "RTH");
          };
          const got = await planInsideChart([A, B], undefined, () => { look(); return P.planNogoRoute(A, B, {}); }, "Go-To");
          const slot = nogo.ais, plans = seen.slice();
          if (release) release();
          const got2 = second ? await second : null;
          return { got, got2, plans, slot, secondRead, slotAfter: nogo.ais };
        } finally { restore(); nogo.ais = null; onCover = null; answer = () => true; hold = () => null; }
      };
      const l1 = await twoAtOnce("none", false), l2 = await twoAtOnce(true, true), l3 = await twoAtOnce("none", false, true);
      const own = (x) => x.plans.length >= 2 && !!x.plans[0].read && x.plans.every((s) => s.read === x.plans[0].read && s.moored === 1)
                         && x.plans.slice(1).every((s) => s.age === 10000);
      const say10l = (x) => (x.got ? x.got.error || "planned" : "no answer") + "; per plan: "
        + JSON.stringify(x.plans.map((s, i) => ({ first: i === 0 || s.read === x.plans[0].read, age: s.age, moored: s.moored })))
        + "; the second command " + (x.got2 ? (x.got2.error || "planned") : "never ran") + " with "
        + (x.secondRead && x.secondRead.vessels ? x.secondRead.vessels.length + " vessel(s) in its read" : JSON.stringify(x.secondRead))
        + "; the slot after " + (x.slot === x.secondRead ? "the second's read" : x.plans[0] && x.slot === x.plans[0].read ? "the Go-To's read"
           : x.plans.length && !!x.slot && x.slot === x.plans[x.plans.length - 1].read ? "the Go-To's read made again" : JSON.stringify(x.slot));
      check("10l. EACH COMMAND PLANS WITH ITS OWN READ: a second command's read that lands while a Go-To is planning (no "
            + "vessel in it), or is still waited on (the slot emptied), neither empties nor replaces the Go-To's - each plan it "
            + "makes, after a read made again that got no answer, is laid with its own first read, the stopped vessel counted; "
            + "the second plans with its own; and the slot holds the latest read that landed (the Go-To's read made again, "
            + "where that one answers)",
            () => !!l1.got && !l1.got.error && own(l1) && !!l1.got2 && !l1.got2.error && !!l1.secondRead && l1.secondRead.vessels
                  && l1.secondRead.vessels.length === 0 && l1.slot === l1.secondRead
                  && !!l2.got && !l2.got.error && own(l2) && l2.slot === l2.plans[0].read && !!l2.got2 && !l2.got2.error
                  && !!l2.secondRead && l2.secondRead !== l2.plans[0].read && l2.secondRead.vessels && l2.secondRead.vessels.length === 1
                  && l2.slotAfter === l2.secondRead
                  && !!l3.got && !l3.got.error && l3.plans.length >= 2 && l3.plans[0].moored === 1
                  && l3.plans.slice(1).every((s) => !!s.read && s.read !== l3.plans[0].read && s.read !== l3.secondRead && s.age === 0 && s.moored === 1)
                  && l3.slot === l3.plans[l3.plans.length - 1].read,
            () => "lands first: " + say10l(l1) + " | still waited on: " + say10l(l2) + " | its own read made again answers: " + say10l(l3));
      // 10m. A STOP PRESSED WHILE THE FIRST READ OF THE VESSELS IS WAITED ON, OR DURING THE STALL WAIT, WITHDRAWS THE PLAN
      // THERE (2026-12-06): no route searched after the first, no chart read after the second - as after every other wait
      // in planInsideChart. (Before, the plan was searched, or the chart read along it, and withdrawn only after that.)
      answer = (k) => { if (k === 1) { routeStopGen++; routeStopName = "STOP"; } return true; };
      const got10m = await runWith(null, () => P.planNogoRoute(A, B, {}), "Go-To");
      const seen10m = seen.slice(), reads10m = reads;
      answer = () => true; routeStopName = null;
      const realSetTimeout10m = globalThis.setTimeout;
      globalThis.setTimeout = (fn, ms, ...rest) => { if (ms === STALL_TICK_MS + 100) { routeStopGen++; routeStopName = "STOP"; }
                                                      return realSetTimeout10m(fn, ms, ...rest); };
      let got10mS = null, seen10mS = [], wide10mS = -1;
      try {
        got10mS = await runWith(null, () => P.planNogoRoute(A, B, {}), "Go-To");
        seen10mS = seen.slice(); wide10mS = covers.filter((c) => c.padM === CHART_WIDEN_PAD_M).length;
      } finally { globalThis.setTimeout = realSetTimeout10m; routeStopName = null; }
      const w10m = (g) => !!g && g.withdrawn === true && /^Go-To withdrawn: STOP was pressed/.test(g.error || "");
      check("10m. ... and a STOP pressed while the FIRST read of the vessels is waited on withdraws the plan before any route "
            + "is searched; one pressed during the STALL WAIT before a wider chart read withdraws it before that read",
            () => w10m(got10m) && seen10m.length === 0 && reads10m === 1
                  && w10m(got10mS) && seen10mS.length === 1 && wide10mS === 0,
            () => "the first read: " + JSON.stringify(got10m && { withdrawn: got10m.withdrawn, error: got10m.error }) + ", "
                  + seen10m.length + " plan(s) searched | the stall wait: "
                  + JSON.stringify(got10mS && { withdrawn: got10mS.withdrawn, error: got10mS.error }) + ", " + seen10mS.length
                  + " plan(s), " + wide10mS + " wider chart read(s)");
      // 10n. ... AND ONE PRESSED DURING THE PAINT WAIT BEFORE A PLAN MADE AGAIN (2026-12-08). That 50 ms wait lasts a
      // second in a hidden tab and a minute once it has been hidden five (10i), and a Stop pressed during it was asked
      // only after the vessels were read again - a read spent on a plan already withdrawn. Asked as the wait ends now,
      // after a wide chart read and after the read out to an approach's end: no vessels read again, no plan made again.
      // PROVEN BY MUTATION, 2026-12-08 - 6 sidecar mutants of the page (ASV_HTML), each one change, 6 of 6 caught by 10n
      // alone, each on the half it touches (its detail line then reads 2 reads of the vessels there): either stand-down
      // dropped, moved before its paint wait, or asked and not returned. The page before this change fails both halves.
      const realSetTimeout10n = globalThis.setTimeout;
      globalThis.setTimeout = (fn, ms, ...rest) => { if (ms === 50) { routeStopGen++; routeStopName = "STOP"; }
                                                      return realSetTimeout10n(fn, ms, ...rest); };
      let got10n = null, seen10n = [], reads10n = -1, got10nA = null, seen10nA = [], reads10nA = -1, n10n = 0;
      try {
        got10n = await runWith(null, () => P.planNogoRoute(A, B, {}), "Go-To");
        seen10n = seen.slice(); reads10n = reads;
        got10nA = await runWith(null, () => aPlan(++n10n), "Go-To");
        seen10nA = seen.slice(); reads10nA = reads;
      } finally { globalThis.setTimeout = realSetTimeout10n; routeStopName = null; }
      check("10n. ... and a STOP pressed during the PAINT WAIT before a plan made again withdraws the plan there, before "
            + "the vessels are read again - after a wide chart read, and after the read out to an approach's end",
            () => w10m(got10n) && seen10n.length === 1 && reads10n === 1
                  && w10m(got10nA) && seen10nA.length === 1 && reads10nA === 1,
            () => "the wide read: " + JSON.stringify(got10n && { withdrawn: got10n.withdrawn, error: got10n.error }) + ", "
                  + seen10n.length + " plan(s), " + reads10n + " read(s) of the vessels | the approach's: "
                  + JSON.stringify(got10nA && { withdrawn: got10nA.withdrawn, error: got10nA.error }) + ", "
                  + seen10nA.length + " plan(s), " + reads10nA + " read(s) of the vessels");
      // 10o. ... AND ONE PRESSED DURING A WIDE CHART READ THAT STILL ANSWERS (2026-12-08). The stand-down after that read
      // stood in its failure branch alone, so a read that answered went on to read the plan's own water again - a second
      // chart read, for a plan already withdrawn - and the Stop was asked only after it. (A Stop aborts a read it finds
      // waited on - commandReads; this is the read that answers all the same.) Asked as the wide read ends now, answered
      // or not: the last chart read is the wide one.
      // PROVEN BY MUTATION, 2026-12-08 - sidecar mutants of the page (ASV_HTML), each one change: the wide read's
      // stand-down back in its failure branch alone (the page before), dropped, or asked and not returned - 10o catches
      // all three, and no other check here does. (A stand-down moved into a branch after another read or plan, or before
      // any await, is route_worker.js 13's: 3 more mutants, caught there.)
      let got10o = null, seen10o = [], reads10o = -1, pads10o = [];
      try {
        got10o = await runWith((pts, padM) => { if (padM === CHART_WIDEN_PAD_M) { routeStopGen++; routeStopName = "STOP"; } },
                               () => P.planNogoRoute(A, B, {}), "Go-To");
        seen10o = seen.slice(); reads10o = reads; pads10o = covers.map((c) => c.padM);
      } finally { routeStopName = null; }
      check("10o. ... and a STOP pressed during a WIDE CHART READ that still answers withdraws the plan as that read ends - "
            + "the plan's own water not read again, no vessels read again, no plan made again",
            () => w10m(got10o) && seen10o.length === 1 && reads10o === 1
                  && pads10o.filter((m) => m === CHART_WIDEN_PAD_M).length === 1 && pads10o[pads10o.length - 1] === CHART_WIDEN_PAD_M,
            () => JSON.stringify(got10o && { withdrawn: got10o.withdrawn, error: got10o.error }) + ", " + seen10o.length
                  + " plan(s), " + reads10o + " read(s) of the vessels; the chart reads' pads, in order: " + JSON.stringify(pads10o));
    } finally { Date.now = realNow; globalThis.fetch = realFetch; nogo.ais = null; onCover = null; routeStopName = null; }
  }

  // 10p (2026-12-13, the plan of 2026-12-12). THE PLANNING'S OWN WIDER READS CARRY THE WAY THEIR CHART IMAGE IS READ
  // ALONG. The widening's image was asked as ONE box over the command's points and the refused route, padded 1000 m -
  // 992 tiles on the passage the plan was made from, refused for its size - and the approach's as a 7 km square, refused
  // every time. Each ask carries `path` now (what ensureNogoCovers does with it: tests/ink_reads.js 16, 16b): the widening
  // the refused route, her end first, or with no refused route the bag (as the vessels' read falls back); the approach
  // her, its end, the destination - the leg in from seaward the old route does not hold - and the old route. And the
  // route as finally planned has its chart image read (readFinalInk) - a Stop while it reads withdraws the plan.
  {
    const ll = (xs) => JSON.stringify((xs || []).map((p) => [p.lat, p.lon]));
    const wideOk = wides.length >= 1 && wides.every((c) => c.opts.path && c.opts.path.length && ll(c.opts.path) === ll(c.pts.slice(2)));
    // the refused route EMPTY: the bag
    let n0 = 0, empty = null, emptyCovers = [];
    fresh();
    try {
      world(SMALL, extract(SMALL));
      empty = await planInsideChart([A, B], undefined, () => (++n0 === 1
        ? { route: [], unroutable: [], uncharted: { pts: [], where: "past", at: B, outM: 50 } }
        : { route: [B], unroutable: [], uncharted: null }), "Go-To");
      emptyCovers = covers.slice();
    } finally { restore(); }
    const ap = arCovers[0] && arCovers[0].opts.path;
    // the final route's read: asked once a plan ships, with the command's reads; not for a plan refused; a Stop during it
    const finals = [];
    let fin = null, finRefused = null, finStop = null;
    fresh();
    try {
      world(SMALL, extract(SMALL));
      readFinalInk = async (route, rd) => { finals.push({ route, rd }); };
      fin = await planInsideChart([A, B], undefined, () => ({ route: [B], unroutable: [], uncharted: null }), "Go-To");
      finRefused = await planInsideChart([A, B], undefined, () => ({ route: [B], unroutable: [], uncharted: null, error: "refused" }), "Go-To");
      readFinalInk = async () => { routeStopGen++; routeStopName = "STOP"; };
      finStop = await planInsideChart([A, B], undefined, () => ({ route: [B], unroutable: [], uncharted: null }), "Go-To");
    } finally { restore(); readFinalInk = undefined; routeStopName = null; }
    check("10p. THE PLANNING'S OWN WIDER READS CARRY THE WAY THEIR CHART IMAGE IS READ ALONG: each widening the refused "
          + "route, her end first (with none, the bag); the approach's two ways - her, its end, the destination; and the old "
          + "route; and the route as finally planned is read (readFinalInk), with the command's reads - not for a plan "
          + "refused - and a Stop while it reads withdraws the plan",
          () => wideOk && emptyCovers.length >= 1 && emptyCovers[0].padM === CHART_WIDEN_PAD_M && ll(emptyCovers[0].opts.path) === ll([A, B])
                && empty && !empty.error
                && ap && ap.length === 2 && ll(ap[0]) === ll([A, SEA_END(1), B]) && ll(ap[1]) === ll([A, B])
                && finals.length === 1 && ll(finals[0].route) === ll([A, B]) && finals[0].rd && typeof finals[0].rd.gone === "function"
                && fin && !fin.error && fin.route && finRefused && finRefused.error === "refused"
                && finStop && finStop.withdrawn === true,
          () => JSON.stringify({ wides: wides.map((c) => [c.pts.length, (c.opts.path || []).length]), empty: emptyCovers.map((c) => [c.padM, ll(c.opts && c.opts.path)]),
                                 approach: ap ? ap.map(ll) : null, finals: finals.length, stop: finStop && { withdrawn: finStop.withdrawn, error: finStop.error } }));
  }

  console.log(fails ? fails + " CHECK(S) FAILED of " + ran : "all checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})().catch(__crash);
