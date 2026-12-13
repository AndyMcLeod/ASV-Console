// tests/ink_reads.js - every chart read of the extract, KEPT and MERGED, and a plan too big for one read read in
// pieces (2026-10-02, sequenced surveys phase 1).
//
// The page read the chart image over each command's water and kept only the LAST read: a new one replaced it and a
// refused one emptied it. An Upload reads ONE box over the boat and every waypoint, and past the 256-tile budget
// (about 3.5 km across at 43 N) that box is refused - so a plan spread over a harbor read nothing, and dropped the
// piers each survey's punch had read. static/js/inkreads.js keeps every read (coveringRead, mergeReads) and cuts a plan
// too big for one box into boxes that are not (pathBoxes); the page's readPlanInk reads an Upload's plan through them.
// What ensureChartInk does with a read - kept, merged, a refusal adding nothing and taking nothing - is
// tests/chart_ink.js 14-14f.
//
// DRIVEN: static/js/inkreads.js directly (pure), and the page's own readPlanInk over the page's real inkTileGrid (the
// budget), with ensureChartInk stubbed to record what was asked for.
//
// 16-21 (2026-12-13, the plan of 2026-12-12): a command's chart image read ALONG its way and not skipped - the planning's
// widening and approach reads through the page's own ensureNogoCovers (16, 16b: the ENC read as ever, the image along
// the way at the command's own ink pad), what a read along a way got and did not (17), the 30 s budget on a clock this
// suite hands in (18), a Stop between boxes (19), the route as finally planned (20, readFinalInk), and every word the
// operator reads of it against a fixed list (21 - playback's line too, from ASV_PLAYBACK). 5, 7, 8 and 13 hold the
// one-box rule's end (a box too large read along the straight line) and the ENDS-FIRST order.
// PROVEN BY MUTATION, 2026-12-13 - 61 mutants of the step, each one change on a sidecar copy (asv.html, inkreads.js,
// playback.html), every one killed by a named check, none by a crash; 31 here: the path handed on, its pad, the path
// ignored, the ink pad's value, a path not taken as a route (16, 16b); a box too large asked whole, one that fits split,
// the line unmarked (5); the first 16 from her end, endsFirst reversed, the cap off by one, a box past it unlisted (7,
// 8, 13); no budget, another budget, no exemption, its time not counted, a wait of the whole budget, budget before cap
// (18); no Stop asked, a Stop never seen, a banner after a Stop (19); got counting the asked or not the covered (17); a
// loud ask (10); an Upload unsaid (8); the record's count (8, 17-19); the final read's filter, union, detail and open
// water (20); and one word changed (21).
//
//   node tests/ink_reads.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// ASV_HTML, INKREADS_JS and ASV_PLAYBACK point this at SIDECAR copies for a mutation run - every read of those three
// files goes through them.

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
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
const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const INKREADS_JS = process.env.INKREADS_JS || path.join(__dirname, "..", "static", "js", "inkreads.js");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const IR = require(INKREADS_JS);
const G = require("../static/js/geodesy.js");
const SV = require("../static/js/surveys.js");
const { bboxContains } = require("../static/js/geometry.js");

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

// A world in meters east/north of a point at 43 N.
const O = { lat: 43.07, lon: -70.71 };
const at = (e, n) => G.fromEN(e, n, O);
const inBox = (p, b) => p.lat >= b.S && p.lat <= b.N && p.lon >= b.W && p.lon <= b.E;
const spanM = (b) => Math.max(G.distTo({ lat: b.S, lon: b.W }, { lat: b.N, lon: b.W }),
                              G.distTo({ lat: b.S, lon: b.W }, { lat: b.S, lon: b.E }));

console.log("Every chart read kept and merged, and a plan too big for one read read in pieces:");

// ── 1. the box ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const pts = [at(0, 0), at(800, 300), at(250, 900)];
  const b = IR.boxAround(pts, 300);
  // Measured with the console's own distTo, not by restating the formula: from the northernmost point to the box's
  // north edge, and from the easternmost to its east edge, is the pad.
  const north = G.distTo(pts[2], { lat: b.N, lon: pts[2].lon }), east = G.distTo(pts[1], { lat: pts[1].lat, lon: b.E });
  check("1. boxAround holds every point with the pad to spare on each side - 300 m north and east, measured",
        () => pts.every((p) => inBox(p, b)) && Math.abs(north - 300) < 1 && Math.abs(east - 300) < 1.5,
        () => "north " + north.toFixed(2) + " m, east " + east.toFixed(2) + " m");
}

// ── 2. is this water already read? ───────────────────────────────────────────────────────────────────────────────
{
  const big = IR.boxAround([at(0, 0), at(2000, 2000)], 0), small = IR.boxAround([at(900, 900), at(1000, 1000)], 0);
  const half = IR.boxAround([at(1900, 1900), at(2100, 2100)], 0);
  const r = (z, bb) => ({ z, bb: bb || big });
  check("2. a read COVERS a box it holds whole when it was read at least as finely - or at z18, detail enough for "
        + "anything finer; never a box it holds only in part, and never at z17 for water that would be read at z19",
        () => IR.readCovers(r(19), small, 19) && IR.readCovers(r(18), small, 19) && !IR.readCovers(r(17), small, 19)
              && IR.readCovers(r(17), small, 17) && !IR.readCovers(r(19), half, 19)
              && IR.coveringRead([r(17), r(18, small)], small, 19) !== null
              && IR.coveringRead([r(17)], small, 19) === null && IR.coveringRead([], small, 19) === null,
        "z19 / z18 / z17 against a z19 request, a box half outside, and the list form");
}

// ── 3. merging ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const pier = (e, n, m, de) => ({ a: at(e + (de || 0), n), b: at(e + (de || 0), n + m), lengthM: m });
  const p19 = pier(100, 100, 40), p17 = pier(100, 100, 44, 3);      // one pier, read twice, 3 m apart
  const pLaterSameZ = pier(100, 100, 41, 1);
  const other = pier(400, 100, 30);
  const ring = (e, n, w) => [at(e, n), at(e + w, n), at(e + w, n + w), at(e, n + w)];
  const f19 = { ring: ring(600, 600, 60), lengthM: 60, widthM: 60 }, f17 = { ring: ring(605, 598, 66), lengthM: 66, widthM: 66 };
  const f2 = { ring: ring(900, 900, 40), lengthM: 40, widthM: 40 };
  const d19 = pier(1200, 100, 20), d17 = pier(1200, 100, 22, 2);
  const m = IR.mergeReads([
    { z: 17, seq: 1, lines: [p17, other], areas: [f17, f2], detached: [d17] },
    { z: 19, seq: 2, lines: [p19], areas: [f19], detached: [d19] }]);
  check("3. one pier read by a z19 and a z17 read is ONE line - the z19 read's - and a pier only the coarse read found is "
        + "kept; a footprint read twice is one footprint (the finer read's), another kept; detached marks merge alike",
        () => m.lines.length === 2 && m.lines.includes(p19) && m.lines.includes(other) && !m.lines.includes(p17)
              && m.areas.length === 2 && m.areas.includes(f19) && m.areas.includes(f2)
              && m.detached.length === 1 && m.detached[0] === d19,
        () => m.lines.length + " lines, " + m.areas.length + " areas, " + m.detached.length + " detached");
  const same = IR.mergeReads([{ z: 18, seq: 3, lines: [p19] }, { z: 18, seq: 5, lines: [pLaterSameZ] }]);
  const own = IR.mergeReads([{ z: 19, seq: 1, lines: [p19, pLaterSameZ] }]);
  check("3b. at ONE zoom the LATER read's version stands; and within one read nothing is merged - a read's own "
        + "structures are distinct by construction",
        () => same.lines.length === 1 && same.lines[0] === pLaterSameZ && own.lines.length === 2,
        () => "same zoom: " + same.lines.length + " (the later: " + (same.lines[0] === pLaterSameZ) + "); one read: "
              + own.lines.length);
  const longer = pier(100, 100, 120);                                // the pier chained with a reach beyond it
  const kept = IR.mergeReads([{ z: 17, seq: 1, lines: [longer] }, { z: 19, seq: 2, lines: [p19] }]);
  check("3c. a coarse structure that runs well PAST the fine read's is not merged into it - both stand, and the model "
        + "errs toward the keep-out",
        () => kept.lines.length === 2,
        () => kept.lines.length + " lines");
}

// ── 4. a plan too big for one read ───────────────────────────────────────────────────────────────────────────────
{
  const fits = (b) => spanM(b) <= 1500;                             // a stand-in budget, in meters
  const short = IR.pathBoxes([at(0, 0), at(300, 200)], 100, fits);
  const zig = [];
  for (let k = 0; k < 20; k++) zig.push(at(k % 2 ? 400 : 0, k * 15), at(k % 2 ? 0 : 400, k * 15));
  const dense = IR.pathBoxes(zig, 100, fits);
  check("4. a short path is ONE box, and so is a survey's dense zig-zag - a box grows point by point while it still fits",
        () => short.boxes.length === 1 && short.dropped === 0 && dense.boxes.length === 1
              && zig.every((p) => inBox(p, dense.boxes[0])),
        () => "short " + short.boxes.length + ", dense " + dense.boxes.length);
  const A = at(0, 0), B = at(14000, 9000);
  const long = IR.pathBoxes([A, B], 100, fits, Infinity);           // uncapped: 4c caps it
  const along = Array.from({ length: 401 }, (_, i) => ({ lat: A.lat + (B.lat - A.lat) * i / 400,
                                                        lon: A.lon + (B.lon - A.lon) * i / 400 }));
  const overlap = long.boxes.every((b, i) => i === 0 || !(b.W > long.boxes[i - 1].E || b.E < long.boxes[i - 1].W
                                                         || b.S > long.boxes[i - 1].N || b.N < long.boxes[i - 1].S));
  check("4b. a leg too long for any box is HALVED until every piece fits - and the pieces cover every point of the leg, "
        + "each overlapping the one before",
        // 16 = the halving's pieces and NOTHING MORE: the leg's end, already in its last piece, gets no box of its own
        () => long.boxes.length === 16 && long.dropped === 0 && long.boxes.every(fits)
              && along.every((p) => long.boxes.some((b) => inBox(p, b))) && overlap,
        () => long.boxes.length + " boxes, the widest " + Math.max(...long.boxes.map(spanM)).toFixed(0) + " m");
  const capped = IR.pathBoxes([A, B], 100, fits, 3);
  check("4c. past the most boxes it will read, the rest is NOT read and the count of what was dropped comes back - so "
        + "the page can say so rather than claim the water was read",
        () => capped.boxes.length === 3 && capped.dropped === long.boxes.length - 3,
        () => capped.boxes.length + " read, " + capped.dropped + " dropped of " + long.boxes.length);
  const none = IR.pathBoxes([], 100, fits), one = IR.pathBoxes([A], 100, fits);
  check("4d. no path, no box; one point, one box round it",
        () => none.boxes.length === 0 && one.boxes.length === 1 && inBox(A, one.boxes[0]),
        () => none.boxes.length + " / " + one.boxes.length);
  // Three points 1 km apart in a row: the first box holds two, and the next must START at the last point of the one
  // before, or the kilometer between them is in no box at all.
  const row = [at(0, 0), at(1000, 0), at(2000, 0), at(3000, 0)];
  const rb = IR.pathBoxes(row, 100, fits);
  const rowAlong = [];
  for (let i = 1; i < row.length; i++)
    for (let t = 0; t <= 20; t++) rowAlong.push({ lat: row[i - 1].lat + (row[i].lat - row[i - 1].lat) * t / 20,
                                                  lon: row[i - 1].lon + (row[i].lon - row[i - 1].lon) * t / 20 });
  check("4e. when a box closes, the next OPENS at its last point - every meter of the path between is in a box",
        () => rb.boxes.length >= 2 && rb.boxes.every(fits) && rowAlong.every((p) => rb.boxes.some((b) => inBox(p, b))),
        () => rb.boxes.length + " boxes; uncovered " + rowAlong.filter((p) => !rb.boxes.some((b) => inBox(p, b))).length);
}

// ── 5-8. the page reads an Upload's plan through them ───────────────────────────────────────────────────────────
(async () => {
  const asked = [], banners = [], logs = [];
  let mission = { surveys: [] };
  const CG = require("../static/js/core_geometry.js");
  const CI = require("../static/js/chartink.js");
  // the model the Upload's reads are judged against (inkCanFind, 2026-11-14): set per ask
  const pNogo = { features: [] };
  // (2026-12-13) A command's reads along a way, as the page holds them: the list of water not read, its words, the
  // budget on a clock this suite hands in, a Stop - the page's own inkAlong / inkTimed / inkUnread / inkPartSay / inkRec,
  // lifted as they stand. ensureChartInk is still the stand-in: what it answers is up to each world.
  const KIT = [/^const CHART_INK_BUDGET_MS = [^;]*;/m, /^const CHART_INK_PAD_M = [^;]*;/m, /^let chartReads = [^;]*;/m]
    .map(decl).join("\n") + "\n"
    + ["inkWhy", "inkUnread", "inkGone", "inkSpent", "inkTimed", "inkAlong", "inkPartSay", "inkRec"].map(grab).join("\n") + "\n";
  const KIT_ARGS = ["endsFirst", "readsCover", "INK_READS_MAX", "refoldInk", "updateNogoUI", "inkClock"];
  const pClock = { t: 0 };
  // eslint-disable-next-line no-new-func
  const page = new Function("worldPx", "TILE", "pathBoxes", "boxAround", "pathThroughSurveys", "surveyPoints",
    "ensureChartInk", "showBanner", "getMission", "INK_PATH_MAX_BOXES", "INK_ATTACH_M", "M_PER_DEG_LAT", "nogo",
    "eachPath", "eachRing", "eachPoint", "logClient", ...KIT_ARGS,
    "\"use strict\";\n"
    + decl(/^const CHART_INK_Z = [^;]*;/m) + "\n" + decl(/^const CHART_INK_MIN_Z = [^;]*;/m) + "\n"
    + decl(/^const CHART_INK_MAX_TILES = [^;]*;/m) + "\n" + decl(/^const INK_SURVEY_PAD_M = [^;]*;/m) + "\n"
    + decl(/^const INK_STRUCT_ROLES = [^;]*;/m) + "\n" + decl(/^const featLLBoxes = [^;]*;/m) + "\n" + KIT
    + ["inkTileGrid", "uncutRuns", "featureLLBox", "segMeetsBox", "inkCanFind", "readRouteInk"].map(grab).join("\n") + "\n"
    + grab("readPlanInk").replace(/\bmission\.surveys\b/g, "getMission().surveys")
    + "\nreturn { readPlanInk, inkTileGrid, inkCanFind, INK_SURVEY_PAD_M, unread: () => inkRefused };")(
    G.worldPx, G.TILE, IR.pathBoxes, IR.boxAround, SV.pathThroughSurveys, SV.surveyPoints,
    async (bb) => { asked.push(bb); return { did: "read" }; }, (t) => banners.push(t), () => mission, IR.INK_PATH_MAX_BOXES, CI.ATTACH_M,
    G.M_PER_DEG_LAT, pNogo, CG.eachPath, CG.eachRing, CG.eachPoint, (k, d) => logs.push([k, d]),
    IR.endsFirst, IR.readsCover, IR.INK_READS_MAX, () => {}, () => {}, () => pClock.t);
  const LLp = (p) => [p.lon, p.lat];
  // a shoreline drawn through every point of the plan: every box an Upload could read is near it (5-8 are the reads'
  // shapes, as they were before the read asked whether it could find anything)
  const alongAll = (pts) => [{ role: "shore_line", geometry: { type: "LineString", coordinates: pts.map(LLp) } }];
  const ask = async (pts, opts, m, feats) => {
    asked.length = 0; banners.length = 0; logs.length = 0; mission = m || { surveys: [] };
    pNogo.features = feats || alongAll(pts);
    const b = IR.boxAround(pts, 300);
    await page.readPlanInk(b, 300, pts, opts);
    return { b, asked: asked.slice(), banners: banners.slice(), log: (logs.find((l) => l[0] === "plan_ink") || [])[1],
             rlog: (logs.find((l) => l[0] === "route_ink") || [])[1] };
  };
  const sameBoxes = (xs, ys) => xs.length === ys.length
    && xs.every((x, i) => ["W", "S", "E", "N"].every((k) => Math.abs(x[k] - ys[i][k]) < 1e-12));
  // A 300 x 150 m survey's waypoints, tagged: FOUR lines, so it ends back on its start side - its first and last
  // waypoints do not span it, and a path that kept its inside would read a different box (check 7).
  const survey = (id, e0, n0) => {
    const out = [];
    for (let k = 0; k < 4; k++) out.push({ ...at(e0 + (k % 2 ? 300 : 0), n0 + k * 50), sv: id },
                                         { ...at(e0 + (k % 2 ? 0 : 300), n0 + k * 50), sv: id });
    return out;
  };
  const boat = at(-200, -200);

  // 5. A commanded motion (no plan): a box that fits is read whole, as it always was; one too big is no longer refused
  //    whole (the rule of 2026-10-02, reversed 2026-12-13 - inkCanFind came after it, so open water costs nothing): it is
  //    read ALONG THE COMMAND'S STRAIGHT LINE, in boxes that each fit, ends first, and logged as a line.
  const near5 = await ask([boat, at(1500, 900)], undefined);
  const far = await ask([boat, at(9000, 7000)], undefined);
  const fits5 = (bb) => !page.inkTileGrid(bb).refused;
  const line5 = IR.endsFirst(IR.pathBoxes([boat, at(9000, 7000)], 300, fits5, Infinity).boxes);
  check("5. a Go-To, an RTH or a transit (no plan) reads the ONE box it always did when that box fits; one TOO BIG to "
        + "read is read ALONG ITS STRAIGHT LINE - boxes that each fit, the ends first - not asked whole and refused",
        () => fits5(near5.b) && near5.asked.length === 1 && near5.asked[0] === near5.b && !near5.rlog && !near5.banners.length
              && !fits5(far.b) && !far.asked.includes(far.b) && far.asked.length >= 2 && sameBoxes(far.asked, line5)
              && far.asked.every(fits5) && !far.banners.length
              && far.rlog && far.rlog.line === true && far.rlog.got === far.asked.length && far.rlog.unread === 0,
        () => near5.asked.length + " request(s) for the near one; " + far.asked.length + " along the far one's line (of "
              + line5.length + "); " + JSON.stringify(far.rlog));

  // 6. An Upload whose box can be read: the box, then each survey's own water.
  const s1 = survey("S1", 0, 0), s2 = survey("S2", 700, 400);
  const plan6 = { surveys: [{ id: "S1", no: 1 }, { id: "S2", no: 2 }] };
  const up6 = await ask([boat, ...s1, ...s2, at(1200, 900)], { plan: true }, plan6);
  const box6 = (pts) => IR.boxAround(pts, page.INK_SURVEY_PAD_M);
  const sameBox = (x, y) => ["W", "S", "E", "N"].every((k) => Math.abs(x[k] - y[k]) < 1e-12);
  check("6. an Upload whose box CAN be read reads it, then EACH SURVEY'S OWN WATER - its own waypoints, padded - and "
        + "nothing for the free waypoint, which the box already holds",
        () => !page.inkTileGrid(up6.b).refused && up6.asked.length === 3 && up6.asked[0] === up6.b
              && sameBox(up6.asked[1], box6(s1)) && sameBox(up6.asked[2], box6(s2)) && !up6.banners.length,
        () => up6.asked.length + " request(s)");

  // 7. An Upload too big for one box: the transits leg by leg, then each survey.
  const s3 = survey("S3", 6000, 4000);
  const plan7 = { surveys: [{ id: "S1", no: 1 }, { id: "S3", no: 3 }] };
  const pts7 = [boat, ...s1, ...s3];
  const up7 = await ask(pts7, { plan: true }, plan7);
  const legs = up7.asked.slice(0, up7.asked.length - 2);
  const path = SV.pathThroughSurveys(boat, pts7.slice(1));
  const along = [];
  for (let i = 1; i < path.length; i++)
    for (let t = 0; t <= 20; t++) along.push({ lat: path[i - 1].lat + (path[i].lat - path[i - 1].lat) * t / 20,
                                               lon: path[i - 1].lon + (path[i].lon - path[i - 1].lon) * t / 20 });
  // ... and EXACTLY the boxes of that cut path: a survey's inside is its own read, never a transit's.
  // (2026-12-13: and in the order they are read - the ends first, endsFirst; 8 and 13 hold that order past the cap)
  const want7 = IR.endsFirst(IR.pathBoxes(path, 300, (b) => !page.inkTileGrid(b).refused).boxes);
  check("7. an Upload TOO BIG for one box never asks for it: it reads the transits leg by leg - boat, each survey's first "
        + "and last waypoint - in boxes that can each be read and between them hold the whole path, then each survey",
        () => page.inkTileGrid(up7.b).refused && !up7.asked.includes(up7.b) && legs.length >= 2
              && legs.length === want7.length && legs.every((b, i) => sameBox(b, want7[i]))
              && legs.every((b) => !page.inkTileGrid(b).refused) && along.every((p) => legs.some((b) => inBox(p, b)))
              && sameBox(up7.asked[up7.asked.length - 2], box6(s1)) && sameBox(up7.asked[up7.asked.length - 1], box6(s3))
              && !up7.banners.length,
        () => up7.asked.length + " request(s): " + legs.length + " along the transits, then 2 surveys");

  // 8. ... and a path that runs past the most it will read says so.
  const pts8 = [boat, ...s1];
  for (let k = 1; k <= 40; k++) pts8.push(at(k * 9000 * (k % 2 ? 1 : -1) / 2, k * 4000));   // a long, wandering path
  const up8 = await ask(pts8, { plan: true }, { surveys: [{ id: "S1", no: 1 }] });
  // THE UPLOAD'S TWIN OF 13 (2026-12-13): under the cap the ENDS first - the plan's last stretch, its first, then inward -
  // where it read the first 16 from the boat and dropped the far end's harbor. Every stretch here lies along the
  // shoreline drawn through the plan, so every one can find something.
  const all8 = IR.pathBoxes(SV.pathThroughSurveys(boat, pts8.slice(1)), 300, (b) => !page.inkTileGrid(b).refused, Infinity).boxes;
  const ends8 = IR.endsFirst(all8.filter(page.inkCanFind)).slice(0, IR.INK_PATH_MAX_BOXES);
  check("8. a plan whose transits run past the most an Upload reads reads THE ENDS FIRST - the last stretch, the first, "
        + "then inward - and SAYS SO once: how many stretches were read, how many not and why; logged (plan_ink) with what "
        + "was asked, what was got and what was not",
        () => up8.banners.length === 1 && /^⚠ CHART IMAGE COMPARED IN PART — 17 of \d+ stretches/.test(up8.banners[0])
              && up8.asked.length === IR.INK_PATH_MAX_BOXES + 1 && sameBoxes(up8.asked.slice(0, IR.INK_PATH_MAX_BOXES), ends8)
              && sameBox(up8.asked[0], all8[all8.length - 1]) && sameBox(up8.asked[1], all8[0])
              && up8.log && up8.log.left === all8.length - IR.INK_PATH_MAX_BOXES && up8.log.read === up8.asked.length
              && up8.log.got === up8.asked.length && up8.log.unread === up8.log.left,
        () => (up8.banners[0] || "no banner").slice(0, 140) + "; " + JSON.stringify(up8.log));

  // ── 9-13. a ROUTE's chart image - a passage's section - read where the read can find something (2026-10-12) ─────
  // Andy: "fix the chart image warning on long sections". A section's one box is past the budget, so every section
  // said CHART IMAGE NOT COMPARED and read nothing. The page's own inkCanFind / readRouteInk / readPlanInk over its real
  // inkTileGrid and featureLLBox, ensureChartInk stubbed to record what was asked for and how. (CG, CI: required above)
  const rAsked = [], rBanners = [], rLogs = [], rRefresh = [];
  // (2026-12-13) the model is READY over a box (ensureNogoCovers asks whether it holds the water; refreshNogo, the
  // stand-in, widens it to the box it was asked for and records that box), the stand-in ensureChartInk answers as
  // `rAct` says (a read, by default) and may move the clock (`rClock`: the budget's), and `rd` is up to each ask
  const rNogo = { features: [], ready: true, bbox: { W: -180, S: -80, E: 180, N: 80 } };
  const rClock = { t: 0 };
  let rAct = () => ({ did: "read" });
  // eslint-disable-next-line no-new-func
  const rp = new Function("worldPx", "TILE", "pathBoxes", "boxAround", "INK_PATH_MAX_BOXES", "INK_ATTACH_M", "M_PER_DEG_LAT",
    "nogo", "eachPath", "eachRing", "eachPoint", "ensureChartInk", "showBanner", "logClient", ...KIT_ARGS,
    "refreshNogo", "asv", "bboxContains",
    "\"use strict\";\n"
    + decl(/^const CHART_INK_Z = [^;]*;/m) + "\n" + decl(/^const CHART_INK_MIN_Z = [^;]*;/m) + "\n"
    + decl(/^const CHART_INK_MAX_TILES = [^;]*;/m) + "\n" + decl(/^const INK_STRUCT_ROLES = [^;]*;/m) + "\n"
    + decl(/^const featLLBoxes = [^;]*;/m) + "\n" + KIT
    + ["inkTileGrid", "uncutRuns", "featureLLBox", "segMeetsBox", "inkCanFind", "readRouteInk", "readPlanInk",
       "ensureNogoCovers", "readFinalInk"].map(grab).join("\n")
    + "\nreturn { inkCanFind, readRouteInk, readPlanInk, inkTileGrid, ensureNogoCovers, readFinalInk, inkPartSay, inkWhy,"
    + " CHART_INK_PAD_M, CHART_INK_BUDGET_MS, unread: () => inkRefused, setReads: (x) => { chartReads = x; },"
    + " clearUnread: () => { inkRefused = []; } };")(
    G.worldPx, G.TILE, IR.pathBoxes, IR.boxAround, IR.INK_PATH_MAX_BOXES, CI.ATTACH_M, G.M_PER_DEG_LAT, rNogo,
    CG.eachPath, CG.eachRing, CG.eachPoint, async (bb, opts) => { rAsked.push({ bb, opts }); return rAct(bb, opts); },
    (t) => rBanners.push(t), (k, d) => rLogs.push([k, d]),
    IR.endsFirst, IR.readsCover, IR.INK_READS_MAX, () => {}, () => {}, () => rClock.t,
    async (c, fb, opts) => { rRefresh.push({ fb, opts }); rNogo.bbox = fb; }, null, bboxContains);
  const LL = (p) => [p.lon, p.lat];
  const shore = (a, b) => ({ role: "shore_line", geometry: { type: "LineString", coordinates: [LL(a), LL(b)] } });
  const ringOf = (role, e0, n0, e1, n1, extra) => ({ role, ...(extra || {}), geometry: { type: "Polygon", coordinates:
    [[LL(at(e0, n0)), LL(at(e1, n0)), LL(at(e1, n1)), LL(at(e0, n1)), LL(at(e0, n0))]] } });
  const routeRead = async (pts, feats, opts) => {
    rAsked.length = 0; rBanners.length = 0; rLogs.length = 0; rNogo.features = feats; rp.clearUnread();
    const b = IR.boxAround(pts, 300);
    const r = await rp.readRouteInk(b, 300, pts, opts);
    return { b, r, asked: rAsked.slice(), banners: rBanners.slice(), log: (rLogs[0] || [])[1], unread: rp.unread().slice() };
  };
  // A 20 km section east-southeast, as a passage cuts them: its one box is past the budget at every useful zoom.
  const sect = [at(0, 0), at(10000, -1500), at(20000, -3000)];
  const sea9 = await routeRead(sect, [ringOf("depth_area", -2000, -5000, 22000, 2000)]);
  const fitsR = (bb) => !rp.inkTileGrid(bb).refused;
  const cut9 = IR.pathBoxes(sect, 300, fitsR, Infinity).boxes;
  check("9. A SECTION IN OPEN WATER - its one box past the budget, no charted land, shoreline or dock near it - reads "
        + "NOTHING and says nothing: the read can only keep a mark attached to a charted structure (a depth area is not "
        + "one); logged, every stretch counted open",
        () => rp.inkTileGrid(sea9.b).refused && sea9.asked.length === 0 && sea9.banners.length === 0
              && sea9.log && sea9.log.boxes === cut9.length && cut9.length >= 2 && sea9.log.open === cut9.length && sea9.log.read === 0,
        () => JSON.stringify(sea9.log) + "; " + sea9.banners.length + " banner(s)");
  // the same section leaving a harbor: a shoreline 400 m west of its start, running north-south
  const coast = shore(at(-400, -1500), at(-400, 1500));
  const near10 = await routeRead(sect, [coast]);
  // its stretches, and how far each is from that shoreline (meters, in the world's plane) against the box's diagonal
  const toEN = (p) => G.toEN(p, O);
  const boxGapM = (bb) => {                // the shoreline x = -400 m, n -1500..1500, to the box's nearest point
    const sw = toEN({ lat: bb.S, lon: bb.W }), ne = toEN({ lat: bb.N, lon: bb.E });
    const dx = Math.max(sw.e - (-400), 0, -400 - ne.e), dy = Math.max(sw.n - 1500, 0, -1500 - ne.n);
    return { gap: Math.hypot(dx, dy), diag: Math.hypot(ne.e - sw.e, ne.n - sw.n) };
  };
  const g10 = cut9.map(boxGapM);
  const readIdx = cut9.map((bb) => near10.asked.some((a) => a.bb.W === bb.W && a.bb.S === bb.S && a.bb.E === bb.E && a.bb.N === bb.N));
  check("10. LEAVING A HARBOR, only the stretches the shoreline is within reach of are read - each a box that fits the "
        + "budget, asked for WITHOUT 'command it again' (nothing commanded it) - and every stretch farther than its own "
        + "diagonal (+ATTACH_M) from it is not; the read ones are exactly the cut's own boxes",
        () => near10.asked.length >= 1 && near10.asked.length < cut9.length
              && near10.asked.every((a) => fitsR(a.bb) && a.opts && a.opts.again === false && a.opts.quiet === true)
              && g10.every((g, i) => g.gap <= g.diag + CI.ATTACH_M ? readIdx[i] : true)
              && g10.every((g, i) => g.gap > (g.diag + CI.ATTACH_M) * Math.SQRT2 + 1 ? !readIdx[i] : true)
              && near10.banners.length === 0 && near10.log.read === near10.asked.length,
        () => g10.map((g, i) => (readIdx[i] ? "READ " : "open ") + Math.round(g.gap) + "/" + Math.round(g.diag)).join(", "));
  // 11. the test itself, on one box: what counts as a structure within reach, and what does not
  const bb11 = IR.boxAround([at(0, 0), at(600, 600)], 0);
  const d11 = boxGapM(bb11).diag, R11 = d11 + CI.ATTACH_M;
  const eastLine = (gap) => shore(at(600 + gap, -500), at(600 + gap, 1100));
  const can = (feats) => { rNogo.features = feats; return rp.inkCanFind(bb11); };
  const cutOnly = ringOf("land", 600 + R11 - 20, -3000, 600 + R11 + 3000, 3000,
                         { clip: [at(600 + R11 - 20, 0).lon, at(0, -3000).lat, at(600 + R11 + 3000, 0).lon, at(0, 3000).lat] });
  const notCut = { ...cutOnly, clip: undefined };
  const ell = { role: "shore_line", geometry: { type: "LineString", coordinates:
    [LL(at(-6000, 6000)), LL(at(6000, 6000)), LL(at(6000, -6000))] } };     // its box holds bb11; its segments 5 km off
  const c11 = { inside: can([eastLine(R11 - 5)]), beyond: can([eastLine(R11 + 60)]), cut: can([cutOnly]), uncut: can([notCut]),
                depth: can([ringOf("depth_area", 600 + R11 - 20, -500, 600 + R11 + 200, 1100)]), ell: can([ell]),
                dock: can([{ role: "dock_line", geometry: { type: "LineString", coordinates: [LL(at(100, 100)), LL(at(300, 100))] } }]),
                none: can([]) };
  check("11. WITHIN REACH, exactly: a shoreline 5 m inside the box's diagonal + ATTACH_M (" + R11.toFixed(0) + " m) counts, "
        + "60 m beyond it does not; a coarser chart's CUT is not a structure (the scan leaves it out too) but the same edge "
        + "uncut is; a depth area is not one; a coastline whose box covers the water but whose lines are 5 km off does not "
        + "count; a dock line in the box does",
        () => c11.inside && !c11.beyond && !c11.cut && c11.uncut && !c11.depth && !c11.ell && c11.dock && !c11.none,
        () => JSON.stringify(c11));
  // 12. a route that fits one box: that box, when the read can find something there
  const short = [at(0, 0), at(800, 300)];
  const s12a = await routeRead(short, [coast]), s12b = await routeRead(short, []);
  check("12. A SHORT ROUTE, one box: read whole near a shoreline (without 'command it again'), not at all in open water",
        () => !rp.inkTileGrid(s12a.b).refused && s12a.asked.length === 1 && s12a.asked[0].bb === s12a.b
              && s12a.asked[0].opts.again === false && s12b.asked.length === 0,
        () => s12a.asked.length + " / " + s12b.asked.length);
  // 13. a route along a coast past the most a route reads, and readPlanInk's route branch
  const longCoast = [at(0, 0), at(400000, 0)];         // 32 stretches of ~12.5 km, a shoreline 300 m off all of them
  const s13 = await routeRead(longCoast, [shore(at(-1000, 300), at(401000, 300))]);
  const all13 = IR.pathBoxes(longCoast, 300, fitsR, Infinity).boxes;
  rAsked.length = 0; rLogs.length = 0; rNogo.features = [coast];
  await rp.readPlanInk(IR.boxAround(sect, 300), 300, sect, { route: true });
  const viaPlan = rAsked.length;
  // (2026-12-13) THE ENDS FIRST: the destination's stretch, her own, then inward - it read the first 16 from her end and
  // the destination's harbor was the water left to the ENC. What is not read is LISTED (inkRefused) and said once, with
  // the half of the way it lies on.
  check("13. A ROUTE ALONG A COAST past the " + IR.INK_PATH_MAX_BOXES + " stretches a route reads: THE ENDS FIRST - the "
        + "destination's stretch, then hers, then inward - and the rest LISTED as not read and SAID once; readPlanInk sends "
        + "a route (opts.route) here and nowhere else",
        () => s13.asked.length === IR.INK_PATH_MAX_BOXES && s13.r.left === all13.length - IR.INK_PATH_MAX_BOXES && s13.r.left > 0
              && sameBoxes(s13.asked.map((a) => a.bb), IR.endsFirst(all13).slice(0, IR.INK_PATH_MAX_BOXES))
              && sameBox(s13.asked[0].bb, all13[all13.length - 1]) && sameBox(s13.asked[1].bb, all13[0])
              && s13.banners.length === 1 && /^⚠ CHART IMAGE COMPARED IN PART — 16 of 32 stretches/.test(s13.banners[0])
              && /on both halves of the way/.test(s13.banners[0])
              && s13.unread.length === s13.r.left && s13.unread.every((u) => u.why === rp.inkWhy("cap"))
              && viaPlan === near10.asked.length && rLogs.length === 1 && rLogs[0][0] === "route_ink",
        () => s13.asked.length + " read, " + s13.r.left + " left; via readPlanInk " + viaPlan + "; " + (s13.banners[0] || "no banner"));

  // ── 14-15. AN UPLOAD'S CHART IMAGE, ONLY WHERE THE READ CAN FIND SOMETHING (2026-11-14) ──────────────────────────
  // Andy's Castine survey lay 45 km offshore. Its Upload read the 16 stretches an Upload reads - nearly all of them open
  // water, nearly all refused while their tiles arrived (240 s in the lab replay) - and read them all again once the
  // wider extract had drawn the tiles in. A box with no charted structure within its own diagonal (+ATTACH_M) can keep
  // nothing (9-11), so an Upload asks inkCanFind too: its whole box, each stretch of its transits, each survey's water.
  const sOff = survey("SO", 0, 45000), home14 = at(0, 300);
  const pts14 = [boat, ...sOff, home14];
  const plan14 = { surveys: [{ id: "SO", no: 1 }] };
  const up14 = await ask(pts14, { plan: true }, plan14, [coast]);
  const path14 = SV.pathThroughSurveys(boat, pts14.slice(1));
  const all14 = IR.pathBoxes(path14, 300, (bb) => !page.inkTileGrid(bb).refused, Infinity).boxes;
  const g14 = all14.map(boxGapM);
  const read14 = all14.map((bb) => up14.asked.some((a) => a.W === bb.W && a.S === bb.S && a.E === bb.E && a.N === bb.N));
  const sv14 = IR.boxAround(sOff, page.INK_SURVEY_PAD_M);
  const svNear = await ask(pts14, { plan: true }, plan14, [coast, { role: "dock_line", geometry: { type: "LineString",
    coordinates: [LL(at(100, 45050)), LL(at(250, 45050))] } }]);
  check("14. AN UPLOAD LEAVING A HARBOR FOR A SURVEY 45 km OUT reads only the stretches of its transits the harbor's "
        + "shoreline is within reach of - out and back - and not the open water between, nor the survey's own water; "
        + "no warning; logged (plan_ink); with a dock beside the survey, its water - and the stretches the dock is within "
        + "reach of - are read",
        () => all14.length >= 6 && up14.asked.length >= 2 && up14.asked.length < 8
              && up14.asked.every((a) => !page.inkTileGrid(a).refused && all14.some((bb) => bb.W === a.W && bb.S === a.S && bb.E === a.E && bb.N === a.N))
              && g14.every((g, i) => g.gap <= g.diag + CI.ATTACH_M ? read14[i] : true)
              && g14.every((g, i) => g.gap > (g.diag + CI.ATTACH_M) * Math.SQRT2 + 1 ? !read14[i] : true)
              && !up14.banners.length
              && up14.log && up14.log.read === up14.asked.length && up14.log.open === all14.length - up14.asked.length + 1 && up14.log.left === 0
              && svNear.asked.length > up14.asked.length + 1 && sameBox(svNear.asked[svNear.asked.length - 1], sv14)
              && !up14.asked.some((a) => sameBox(a, sv14)),
        () => JSON.stringify({ all: all14.length, asked: up14.asked.length, log: up14.log, banners: up14.banners.length, svNear: svNear.asked.length }));

  // 15. ... and a plan that fits one box: read whole near a dock, not at all in open water
  const pts15 = [boat, ...s1];
  const plan15 = { surveys: [{ id: "S1", no: 1 }] };
  const open15 = await ask(pts15, { plan: true }, plan15, []);
  const dock15 = await ask(pts15, { plan: true }, plan15, [{ role: "dock_line", geometry: { type: "LineString",
    coordinates: [LL(at(50, 20)), LL(at(200, 20))] } }]);
  check("15. AN UPLOAD IN ONE BOX: in open water nothing is read (the box and the survey both counted open), beside a dock "
        + "the box and the survey's own water are read, as before",
        () => !page.inkTileGrid(open15.b).refused && open15.asked.length === 0 && open15.log && open15.log.open === 2
              && open15.log.read === 0 && !open15.banners.length
              && dock15.asked.length === 2 && dock15.asked[0] === dock15.b && sameBox(dock15.asked[1], box6(s1)) && dock15.log.read === 2,
        () => JSON.stringify({ open: [open15.asked.length, open15.log], dock: [dock15.asked.length, dock15.log] }));

  // ── 16-21. A COMMAND'S CHART IMAGE READS, SPLIT ALONG ITS WAY AND NOT SKIPPED (2026-12-13, the plan of 2026-12-12) ──
  // A section's widening was asked as ONE box over the command's points and the refused route, padded 1000 m - 992 tiles
  // on the passage the plan was made from, refused for its size - and the strip it added on the harbor side was checked
  // against the ENC alone. The asks carry the WAY to read along now (chart_box.js 10p holds that they do); here, the
  // page's own ensureNogoCovers takes it, at the command's own 300 m ink pad, while the ENC is read as ever.
  const O2 = { lat: 43.6, lon: -70.2 }, at2 = (e, n) => G.fromEN(e, n, O2);
  const A16 = at2(0, 0), B16 = at2(4000, 3000);
  const refused16 = [A16, at2(500, 2500), at2(3000, 4500), B16];   // the refused route, her end first
  const want16 = [A16, B16, ...refused16];                         // the bag: the command's points and the route's
  const cover = async (pts, padM, opts, feats) => {
    rAsked.length = 0; rBanners.length = 0; rLogs.length = 0; rRefresh.length = 0; rp.clearUnread();
    rNogo.features = feats; rNogo.bbox = IR.boxAround([A16], 500);
    const ok = await rp.ensureNogoCovers(pts, padM, opts);
    return { ok, asked: rAsked.slice(), banners: rBanners.slice(), logs: rLogs.slice(), refresh: rRefresh.slice() };
  };
  const along16 = [{ role: "shore_line", geometry: { type: "LineString", coordinates: refused16.map(LL) } }];
  const rd16 = { gone: () => false };
  const w16 = await cover(want16, 1000, { say: "x", keep: true, read: rd16, path: refused16 }, along16);
  const enc16 = IR.boxAround(want16, 1000), old16 = IR.boxAround([A16], 500);
  const fb16 = { W: Math.min(enc16.W, old16.W), S: Math.min(enc16.S, old16.S), E: Math.max(enc16.E, old16.E), N: Math.max(enc16.N, old16.N) };
  const ink16 = IR.endsFirst(IR.pathBoxes(refused16, rp.CHART_INK_PAD_M, fitsR, Infinity).boxes);
  check("16. A WIDENING READS ITS CHART IMAGE ALONG THE REFUSED ROUTE: the ENC is still read over the bag padded 1000 m "
        + "(the one box the image was asked as - past the tile budget here, at 43.6 N), and the image is asked along the "
        + "route at the command's own " + rp.CHART_INK_PAD_M + " m ink pad, in boxes that each fit, the ends first, with "
        + "the command's reads; one route_ink, no banner",
        () => rp.CHART_INK_PAD_M === 300 && !fitsR(enc16) && w16.ok === true && w16.refresh.length === 1
              && sameBoxes([w16.refresh[0].fb], [fb16]) && w16.asked.length >= 2
              && sameBoxes(w16.asked.map((a) => a.bb), ink16) && w16.asked.every((a) => fitsR(a.bb) && a.opts.read === rd16)
              && !w16.banners.length && w16.logs.length === 1 && w16.logs[0][0] === "route_ink"
              && w16.logs[0][1].got === ink16.length && w16.logs[0][1].unread === 0 && !w16.logs[0][1].line,
        () => w16.asked.length + " box(es) asked of " + ink16.length + " along the route; the bag " + (fitsR(enc16) ? "fits" : "is past the budget")
              + "; " + JSON.stringify(w16.logs));
  // ... and an approach's TWO ways - her, the approach's end, the destination; and the old route - each cut on its own,
  // while the ENC is read over the approach's end padded as it always was (here 3500 m)
  const end16 = at2(6000, -2000);
  const way1 = [A16, end16, B16], way2 = [A16, at2(2000, 500), B16];
  const along16b = [{ role: "shore_line", geometry: { type: "LineString", coordinates: [...way1, ...way2].map(LL) } }];
  const w16b = await cover([end16], 3500, { keep: true, read: rd16, path: [way1, way2] }, along16b);
  const ink16b = IR.endsFirst([...IR.pathBoxes(way1, 300, fitsR, Infinity).boxes, ...IR.pathBoxes(way2, 300, fitsR, Infinity).boxes]);
  const enc16b = IR.boxAround([end16], 3500);
  check("16b. AN APPROACH reads its chart image along its two ways - her through the approach's end to the destination, "
        + "and the old route - each cut on its own (no box over the join between them), while the ENC is read over the "
        + "approach's end padded as ever",
        () => w16b.refresh.length === 1 && bboxContains(w16b.refresh[0].fb, enc16b)
              && sameBoxes(w16b.asked.map((a) => a.bb), ink16b) && !w16b.banners.length,
        () => w16b.asked.length + " box(es) of " + ink16b.length);

  // 17. what a read along a way GOT and what it did NOT, apart (route_ink's `read` was, and is, the boxes ASKED)
  const coast17 = [at(0, 0), at(60000, 0)], shore17 = [shore(at(-1000, 300), at(61000, 300))];
  let k17 = 0;
  rAct = () => [{ did: "read" }, { did: "covered" }, { did: "refused", why: "only 3 of 48 chart tiles arrived", tag: "late" }][k17++ % 3];
  const s17 = await routeRead(coast17, shore17);
  rAct = () => ({ did: "read" });
  const n17 = s17.asked.length;
  check("17. A READ ALONG A WAY COUNTS WHAT IT GOT AND WHAT IT DID NOT: `read` the boxes asked, `got` those read or read "
        + "already, `unread` those refused - and says the refused ones once, with their reason",
        () => n17 >= 3 && n17 <= IR.INK_PATH_MAX_BOXES && s17.log && s17.log.read === n17
              && s17.log.got === n17 - Math.floor(n17 / 3) && s17.log.unread === Math.floor(n17 / 3)
              && s17.banners.length === 1 && s17.banners[0].indexOf(" — " + s17.log.got + " of " + n17 + " stretches") > 0
              && s17.banners[0].indexOf("(" + rp.inkWhy("late", true) + ")") > 0,
        () => JSON.stringify(s17.log) + "; " + (s17.banners[0] || "no banner"));

  // 18. THE BUDGET: 30 s of a command's chart image reads, on the suite's own clock, asked BETWEEN boxes. Each box here
  //     takes 15 s and is refused (its tiles late): two are asked, then the rest are listed as past the budget - and
  //     past the cap; a section the passage sends ahead (inkNoBudget) has no budget, only the cap.
  rAct = () => { rClock.t += 15000; return { did: "refused", why: "only 3 of 48 chart tiles arrived", tag: "late" }; };
  const rd18 = { gone: () => false };
  const s18 = await routeRead(longCoast, [shore(at(-1000, 300), at(401000, 300))], { read: rd18 });
  const rd18b = { gone: () => false, inkNoBudget: true };
  const s18b = await routeRead(longCoast, [shore(at(-1000, 300), at(401000, 300))], { read: rd18b });
  rAct = () => ({ did: "read" });
  check("18. A COMMAND'S BUDGET: " + rp.CHART_INK_BUDGET_MS / 1000 + " s of chart image reads, measured round each box "
        + "and asked between them - two 15 s boxes asked (each told how long it may wait: what is left), the rest LISTED "
        + "as past the budget or the cap and said; a section sent ahead (no budget) asks to the cap",
        () => rp.CHART_INK_BUDGET_MS === 30000 && s18.asked.length === 2 && rd18.inkMs === 30000
              && s18.asked[0].opts.waitMs === 30000 && s18.asked[1].opts.waitMs === 15000
              && s18.log.budget === IR.INK_PATH_MAX_BOXES - 2 && s18.log.left === all13.length - IR.INK_PATH_MAX_BOXES
              && s18.log.got === 0 && s18.log.unread === all13.length
              && s18.unread.filter((u) => u.why === rp.inkWhy("budget")).length === IR.INK_PATH_MAX_BOXES - 2
              && s18.banners.length === 1 && s18.banners[0].indexOf(rp.inkWhy("budget", true)) > 0
              && s18b.asked.length === IR.INK_PATH_MAX_BOXES && s18b.log.budget === 0 && s18b.asked.every((a) => a.opts.waitMs === 0),
        () => JSON.stringify({ asked: s18.asked.length, waits: s18.asked.map((a) => a.opts.waitMs), log: s18.log,
                               noBudget: [s18b.asked.length, s18b.log] }));

  // 19. A STOP ends the reading between boxes: nothing more asked, nothing more listed, nothing said
  let stopped19 = false;
  rAct = () => { stopped19 = true; return { did: "refused", why: "only 3 of 48 chart tiles arrived", tag: "late" }; };
  const s19 = await routeRead(longCoast, [shore(at(-1000, 300), at(401000, 300))], { read: { gone: () => stopped19 } });
  rAct = () => ({ did: "read" });
  check("19. A STOP AFTER THE FIRST BOX ends the reading: nothing more asked, nothing listed as unread, no banner - not "
        + "even for that box, refused - and the record says it was stopped",
        () => s19.asked.length === 1 && s19.unread.length === 0 && !s19.banners.length && s19.log && s19.log.stopped === true
              && s19.log.unread === 1,
        () => s19.asked.length + " asked; " + JSON.stringify(s19.log));

  // 20. THE ROUTE AS FINALLY PLANNED: its stretches that no read covers - one read whole, or several TOGETHER - are read
  //     now, within what is left of the budget; past it, listed and said "along the route planned"
  const route20 = [at(0, 0), at(40000, 0)];
  const box20 = IR.pathBoxes(route20, 300, fitsR, Infinity).boxes;
  const grow = (b, m) => IR.boxAround([{ lat: b.S, lon: b.W }, { lat: b.N, lon: b.E }], m);
  const b1 = box20[1], mid1 = (b1.W + b1.E) / 2;
  const reads20 = [{ bb: grow(box20[0], 10), z: 19 },                                  // one read holds box 0
                   { bb: { ...grow(b1, 10), E: mid1 + 1e-4 }, z: 19 },                 // two halves hold box 1 together
                   { bb: { ...grow(b1, 10), W: mid1 - 1e-4 }, z: 19 },
                   { bb: grow(box20[2], 10), z: 16 }];                                 // box 2: held, but too coarse
  const fin = async (rd, feats) => {
    rAsked.length = 0; rBanners.length = 0; rLogs.length = 0; rp.clearUnread(); rNogo.features = feats; rp.setReads(reads20);
    const t = await rp.readFinalInk(route20, rd);
    return { t, asked: rAsked.slice(), banners: rBanners.slice(), log: (rLogs[0] || [])[1], unread: rp.unread().slice() };
  };
  const coast20 = [shore(at(-1000, 300), at(41000, 300))];
  const f20 = await fin({ gone: () => false }, coast20);
  const f20b = await fin({ gone: () => false, inkMs: 30000 }, coast20);
  const f20c = await fin({ gone: () => false }, []);
  rp.setReads([]);
  check("20. THE ROUTE AS FINALLY PLANNED: the stretches no read covers - not one read whole, not several together, not a "
        + "read too coarse - are read, ends first; past the budget they are LISTED and said 'along the route planned'; in "
        + "open water nothing is asked or said",
        () => box20.length >= 4 && sameBoxes(f20.asked.map((a) => a.bb), IR.endsFirst(box20.slice(2)))
              && f20.log && f20.log.final === true && !f20.banners.length
              && f20b.asked.length === 0 && f20b.unread.length === box20.length - 2 && f20b.log.budget === box20.length - 2
              && f20b.banners.length === 1 && f20b.banners[0].indexOf("COMPARED IN PART along the route planned — ") > 0
              && f20c.asked.length === 0 && !f20c.banners.length && !f20c.log,
        () => JSON.stringify({ boxes: box20.length, asked: f20.asked.length, log: f20.log, pastBudget: f20b.log, open: f20c.log || null }));

  // 21. THE WORDS, held exactly (2026-12-13): every variant of the one banner a read along a way raises, the reasons it
  //     gives, the readout's clauses for water not read and playback's line for the record - against a fixed list. A
  //     word changed fails it; the mutants are spent on what the code DOES (the operator's ruling of 2026-12-13).
  {
    const KIT_NOTE = new Function("INK_READS_MAX", "INK_PATH_MAX_BOXES", "\"use strict\";\n"
      + KIT + "let chartInk = {};\n" + grab("inkNote")
      + "\nreturn { inkNote, inkUnread, setReads: (x) => { chartReads = x; } };")(IR.INK_READS_MAX, IR.INK_PATH_MAX_BOXES);
    const PB_HTML = fs.readFileSync(process.env.ASV_PLAYBACK || require("path").join(__dirname, "..", "static", "playback.html"), "utf8")
      .split("\r\n").join("\n");
    const pbStart = PB_HTML.indexOf("function fmtChartInk(");
    if (pbStart < 0) throw new Error("test setup: fmtChartInk not found in playback.html (renamed?)");
    let pk = PB_HTML.indexOf("{", pbStart), pd = 0;
    for (;;) { const c = PB_HTML[pk]; if (c === "{") pd++; else if (c === "}") { pd--; if (!pd) break; } pk++; }
    const fmtChartInk = new Function("\"use strict\";\n" + PB_HTML.slice(pbStart, pk + 1) + "\nreturn fmtChartInk;")();
    const rows = [];
    const T = (unread, got, want) => ({ got, want, unread });
    rows.push(rp.inkPartSay(T([{ at: 0.9, tag: "cap" }, { at: 1, tag: "cap" }], 16, 18), ""));
    rows.push(rp.inkPartSay(T([{ at: 0, tag: "budget" }], 1, 2), " along the straight line"));
    rows.push(rp.inkPartSay(T([{ at: 0.1, tag: "budget" }, { at: 0.9, tag: "late" }, { at: 0.95, tag: "late" }], 3, 6), " along the route planned"));
    rows.push(rp.inkPartSay(T([{ at: 0.5, tag: "size" }, { at: 0.6, tag: "busy" }, { at: 0.7, tag: "stale" },
                               { at: 0.8, tag: "failed" }, { at: 0.9, tag: "nochart" }], 0, 5), ""));
    for (const tag of ["cap", "budget", "busy", "stale"]) rows.push(tag + ": " + rp.inkWhy(tag));
    for (const tag of ["cap", "budget", "busy", "stale", "size", "late", "failed", "nochart"]) rows.push(tag + " (short): " + rp.inkWhy(tag, true));
    const m0 = { lines: [], areas: [], detached: [] }, last = { z: 18, got: 4, tiles: 4, ms: 10 };
    KIT_NOTE.setReads([last]);
    rows.push("note, none: " + KIT_NOTE.inkNote(m0, null));
    KIT_NOTE.inkUnread({ W: 0, S: 0, E: 1, N: 1 }, "why A");
    rows.push("note, one: " + KIT_NOTE.inkNote(m0, null));
    rows.push("readout, one: " + KIT_NOTE.inkNote(m0, last));
    KIT_NOTE.inkUnread({ W: 2, S: 0, E: 3, N: 1 }, "why B");
    rows.push("note, two: " + KIT_NOTE.inkNote(m0, null));
    rows.push("readout, two: " + KIT_NOTE.inkNote(m0, last));
    rows.push("playback, legacy refusal: " + fmtChartInk({ refused: "why A", lines: [], areas: [] }));
    rows.push("playback, unread only: " + fmtChartInk({ unread: [{ why: "why A" }], lines: [], areas: [], reads: [] }));
    rows.push("playback, read and unread: " + fmtChartInk({ z: 18, reads: [{}], lines: [[0, 0, 0, 0]], areas: [],
                                                           unread: [{ why: "why A" }, { why: "why B", n: 2 }] }));
    rows.push("playback, read only: " + fmtChartInk({ z: 18, reads: [{}], lines: [], areas: [], unread: [] }));
    const WORDS = [
      "⚠ CHART IMAGE COMPARED IN PART — 16 of 18 stretches near charted land or a dock read; 2 not (past the 16 a read takes), nearest the destination: verify that water visually.",
      "⚠ CHART IMAGE COMPARED IN PART along the straight line — 1 of 2 stretches near charted land or a dock read; 1 not (past the 30 s a command reads for), nearest her: verify that water visually.",
      "⚠ CHART IMAGE COMPARED IN PART along the route planned — 3 of 6 stretches near charted land or a dock read; 3 not (1 past the 30 s a command reads for, 2 tiles late), on both halves of the way: verify that water visually.",
      "⚠ CHART IMAGE COMPARED IN PART — 0 of 5 stretches near charted land or a dock read; 5 not (1 too large to read, 1 another read in flight, 1 the chart read again meanwhile, 1 the read failed, 1 no chart to read), nearest the destination: verify that water visually.",
      "cap: past the 16 stretches one read along a way takes - not asked",
      "budget: past the 30 s a command reads the chart image for - not asked",
      "busy: asked while another chart read was in flight",
      "stale: the chart was read again while this read was in flight",
      "cap (short): past the 16 a read takes",
      "budget (short): past the 30 s a command reads for",
      "busy (short): another read in flight",
      "stale (short): the chart read again meanwhile",
      "size (short): too large to read",
      "late (short): tiles late",
      "failed (short): the read failed",
      "nochart (short): no chart to read",
      "note, none: null",
      "note, one: why A",
      "readout, one: chart read at z18 - nothing the ENC does not already carry (4/4 tiles, 10 ms); ⚠ 1 stretch asked for was NOT read (why A) - its water may be checked against the ENC only",
      "note, two: 2 stretches asked for were NOT read (the latest: why B)",
      "readout, two: chart read at z18 - nothing the ENC does not already carry (4/4 tiles, 10 ms); ⚠ 2 stretches asked for were NOT read (the latest: why B) - their water may be checked against the ENC only",
      "playback, legacy refusal: not compared — why A",
      "playback, unread only: not compared — why A",
      "playback, read and unread: 1 line(s), 0 area(s) read off the chart at z18 · 3 stretches not compared — the latest: why B",
      "playback, read only: 0 line(s), 0 area(s) read off the chart at z18",
    ];
    const missing = WORDS.filter((w) => !rows.includes(w)), extra = rows.filter((r) => !WORDS.includes(r));
    check("21. THE WORDS, EXACTLY: every variant of the one banner a read along a way raises, its reasons long and short, "
          + "the readout's clauses for water not read and playback's line - " + WORDS.length + " rows against a fixed list",
          () => rows.length === WORDS.length && !missing.length && !extra.length,
          () => !missing.length && !extra.length ? "all " + rows.length
                : "NOW: " + JSON.stringify(extra) + " / WANTED: " + JSON.stringify(missing));
  }

  __finished = true;
  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
