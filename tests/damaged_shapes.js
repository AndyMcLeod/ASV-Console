#!/usr/bin/env node
// A CHART CORNER THAT CANNOT BE READ IS NEVER CLEAR WATER.
//
//   node tests/damaged_shapes.js
//
// THE FAULT (suspected in the review of 2026-11-29, shown on 2027-01-01). The keep-out model made each ring from the
// chart's corners as they came. A corner that is not a number makes every comparison with it false, so the two edges at
// that corner answered no test and the crossing count lost them: the MIDDLE of an island 100 m square with one such
// corner read as clear water with 50 m of room, and a leg straight across it was clear. A ring with no corner that
// could be read built nothing and was not missed. A corner written `null` is read by arithmetic as 0, so it became a
// corner at 0, 0: the ring's box ran 5,750 km east and 4,794 km south, and the list's grid ended in "Map maximum size
// exceeded" filing it. The same `null`, anywhere in a chart read, took the page's frame of reference to half her
// latitude (featuresBboxRef). And a geometry that could not be walked at all ended the build with a throw: the page
// called that a chart read that failed, and routed nothing while the tile was kept.
//
// AND ON A LIVE PAGE, 2027-01-01, with the model mended and ONE corner of one land polygon written [null, null]: the
// chart's drawing threw on that corner on every telemetry frame (chartlayers.js featureBox), in the chart worker and
// then on the page, which draws what the worker cannot. The page said CONSOLE FAULT, no frame was processed after it,
// and the console saw no tab supervising her.
//
// WHAT CHANGED. keepouts.js reads every chart corner before anything is built from it (readableFeatures,
// cornerReadable). A shape is kept from the corners that read. Each gap in a keep-out is covered by a keep-out of its
// own kind: the circle with the two corners beside the gap on its edge. A shape too short to keep leaves a dot at each
// corner that reads, and a shape with none is lost. The model counts what it met (`damaged`), and the page says it: on
// the Nogo row, in the model's note, in the session record and, where a keep-out is among them, once on the banner.
// THE DOOR: a chart read is made readable ONCE where it enters the page (chartFeatures, five places) and its chart
// worker, so no reader after that - the drawing, the seabed walk, the depth under a point - meets a corner it cannot
// read. The model is built from that mended list, and knows each mended feature again (MENDED).
//
// THE COVER IS NOT A BOUND, and no check here says it is. One lost corner that was square or blunter lies inside its
// circle. A sharper corner, or several lost in a row on a long thin shape, can reach beyond it, and nothing in a chart
// says how far. That is why the operator is told.
//
// THE CHECKS
//   1-1f    the fault, as it was: the island's middle, every point of it, the shape with nothing left, the geometry
//           that cannot be walked, and the corner written null
//   2       the rule: which corners read
//   3-3k    the mend (readableFeatures): nothing copied for a chart read whole, each damaged ring, line and point,
//           and a list read once read the same again
//   4-4h    the model (buildKeepouts): the cover, its words, what is covered and counted by class and by toggle, and
//           the model from a list already read
//   5-5d    the other builders, called with the chart's features as they came
//   6-6c    the page: the frame's origin, the words, and one banner for each change
//   7-7c    the door: every place that takes a chart reply's features, what comes through it, and what reads it after
//           (the chart worker, run for real on a damaged chart's bytes: tests/layer_worker.js 1b)
//   8-8e    a corner that reads and lies far off; a shape too wide to file; an entry that is no feature; a reply with no
//           list of features; and the cover, drawn (2027-01-02)
//   (the Nogo row, the model's note, and the banner under the real rebuildNogo and refreshNogo - said last by a chart
//    read, and of a model in force alone: tests/nogo_readout.js 40-40e;
//    the session record and its signature: tests/page_model_posts.js 2d; the launch grant: tests/berth_grant.js 4e;
//    the playback page's line: tests/playback_mission.js 4c3)
//
// EVERYTHING ASKED OF THE CODE IS ASKED THROUGH tryIt OR tryVal, so a throw fails the check that wanted the answer,
// by name. On the code as it was, five of the nine ways a corner fails made the old builder throw, and the page had no
// damagedSay to lift: uncaught, either would have ended this suite at its first line with no check named.
//
// PROVEN BY MUTATION (2027-01-01): 146 mutants in a sidecar copy of the tree, one change at a time, with this suite and
// the five it shares checks with proven to pass there before and after. 146 were killed by a named check, and none by
// a crash alone.
//   12 of the rule (cornerReadable), 17 of one shape's read (readShape), 4 of the first corner found;
//   41 of the mend (readableFeatures) and 7 of its memory (MENDED);
//   16 of the model's cover and count (buildKeepouts, keepHurt), 1 of the margin layer, 3 of the other builders;
//   1 of the launch grant (tests/berth_grant.js 4d, 4e);
//   2 of what chart.js hands on, 8 of the door and its five places, 3 of the chart worker (7 here, and
//   tests/layer_worker.js 1b);
//   28 of the page: 9 caught here (6-6c), 12 by tests/nogo_readout.js 40-40e alone, 7 by tests/page_model_posts.js 2d
//   alone; and 3 of the playback page's line (tests/playback_mission.js 4c3).
// (ASV_APP and ASV_HTML point this suite at a sidecar.)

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
const v8 = require("v8");
const util = require("util");
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const JS = (f) => path.join(APP, "static", "js", f);
const { planeFrame } = require(JS("geodesy.js"));
const K = require(JS("keepouts.js"));
const CG = require(JS("core_geometry.js"));
const CL = require(JS("chartlayers.js"));
const SK = require(JS("skin.js"));
const { fmtLL } = require(JS("units.js"));
// ASV_HTML points this at a sidecar copy of the page for a mutation run.
const ASV_HTML = process.env.ASV_HTML || path.join(APP, "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");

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
  if (start < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
const why = (e) => (e && e.message ? e.message : String(e));
/** What `fn` returns - or, where it throws, a stand-in that throws the same words again at whoever uses it. So a
 *  value made outside a check fails the check that reads it, by name, and never ends the suite. */
const tryIt = (fn) => {
  try { return fn(); }
  catch (e) {
    const again = () => { throw new Error("asked for a value whose making threw: " + why(e)); };
    return new Proxy(function () {}, { get: again, apply: again, has: again, ownKeys: again });
  }
};
/** What `fn` returns, or the words of its throw: for a table that shows each of its rows. */
const tryVal = (fn) => { try { return fn(); } catch (e) { return "THREW: " + why(e); } };
const same = (a, b) => util.isDeepStrictEqual(a, b);          // (a NaN equals a NaN here, as the checks need)
const copyOf = (x) => v8.deserialize(v8.serialize(x));        // (a copy that keeps a NaN and an undefined)
const J = (x) => JSON.stringify(x);

// ── A WORLD OF ITS OWN: a local plane, and an island 100 m square with its south-west corner at the origin ─────────
const GF = planeFrame({ lat: 43.07, lon: -70.71 });
const LLc = (e, n) => { const q = GF.fromEN(e, n); return [q.lon, q.lat]; };
const ringLL = (en) => en.map(([e, n]) => LLc(e, n));
const SQUARE = [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]];
const feat = (role, cls, geometry, props) => ({ role, cls, props: props || {}, geometry });
const poly = (ring) => ({ type: "Polygon", coordinates: [ring] });
const land = (ring) => feat("land", "Land_Area", poly(ring));
const lose = (ring, i, bad) => ring.map((c, k) => (k === i ? bad : c));
// the ways a corner fails to be a position
const BAD = {
  "not a number": [NaN, NaN],
  "a latitude that is not a number": [LLc(100, 100)[0], NaN],
  "one number of two": [LLc(100, 100)[0]],
  "null": [null, null],
  "a string": ["-70.7", "43.07"],
  "not a list": 7,
  "nothing": undefined,
  "an infinity": [Infinity, 43.07],
  "off the Earth": [LLc(100, 100)[0], 91],
};
const WAYS = Object.keys(BAD).length;
const OPTS = { minDepthM: 4 };
const model = (feats, opts) => K.buildKeepouts(GF, feats, { ...OPTS, ...(opts || {}) });
const gaps = (ko) => ko.points.filter((p) => p.gap);
const finite = (list) => list.every((p) => Number.isFinite(p.e) && Number.isFinite(p.n));
const counts = (d) => [d.shapes, d.lost, d.corners, d.keepouts];

console.log("A chart corner that cannot be read is never clear water:");

// ── 1. THE FAULT, AS IT WAS ─────────────────────────────────────────────────────────────────────────────────────────
{
  const ISLAND = ringLL(SQUARE);
  // the island with its north-east corner lost, in each way a corner can be lost
  const hurt = Object.entries(BAD).map(([how, bad]) => ({ how, ko: tryIt(() => model([land(lose(ISLAND, 2, bad))])) }));
  const mid = (ko) => tryVal(() => [K.blocked({ e: 50, n: 50 }, ko, 0), +K.clearanceM({ e: 50, n: 50 }, ko, 500).toFixed(1)]);
  check("1. THE REPORTED FAULT: an island 100 m square with ONE corner that is not a position. Its middle is not clear "
        + "water, in each of the " + WAYS + " ways a corner fails to be one (before: clear, with 50 m of room)",
        () => hurt.every(({ ko }) => same(mid(ko), [true, 0])),
        () => J(hurt.map(({ how, ko }) => [how, mid(ko)])));
  const inside = [];
  for (let e = 2.5; e < 100; e += 5) for (let n = 2.5; n < 100; n += 5) inside.push({ e, n });
  const clearIn = (ko) => tryVal(() => inside.filter((p) => !K.blocked(p, ko, 0)).length);
  const across = (ko) => tryVal(() => [K.blocked({ e: 100, n: 100 }, ko, 0.01), K.legClearEN({ e: -50, n: 50 }, { e: 150, n: 50 }, ko, 5),
                                       K.legClearEN({ e: -50, n: 80 }, { e: 150, n: 80 }, ko, 5)]);
  check("1b. ... nor is any of it: every point of the island, 5 m apart, is a keep-out, and so is the corner that was "
        + "lost; a leg straight across it is refused",
        () => hurt.every(({ ko }) => clearIn(ko) === 0 && same(across(ko), [true, false, false])),
        () => J(hurt.map(({ how, ko }) => [how, clearIn(ko) + " of " + inside.length + " clear", across(ko)])));
  const sea = (ko) => tryVal(() => [K.blocked({ e: 300, n: 50 }, ko, 5), K.blocked({ e: 50, n: -200 }, ko, 5),
                                    ko.polys.length, ko.lines.length, ko.points.length]);
  check("1c. ... and the mend does not close the sea: water 200 m off the island is clear, and the model holds one ring "
        + "and one cover, no more",
        () => hurt.every(({ ko }) => same(sea(ko), [false, false, 1, 0, 1])),
        () => J(hurt.map(({ how, ko }) => [how, sea(ko)])));
  const none = tryIt(() => model([land(ISLAND.map(() => [NaN, NaN]))]));
  check("1d. A RING WITH NO CORNER THAT READS leaves nothing to keep, and the model SAYS so: one shape, lost, a keep-out, "
        + "and no position to give (before: no ring, no word)",
        () => none.polys.length === 0 && none.points.length === 0 && same(counts(none.damaged), [1, 1, 5, 1])
              && none.classed === 1 && none.damaged.at.length === 1 && none.damaged.at[0].lat === null && none.damaged.at[0].lon === null
              && none.damaged.at[0].role === "land" && none.damaged.at[0].cls === "Land_Area",
        () => J(none.damaged));
  // a geometry the walkers cannot walk, under a type that says Polygon
  const ODD = [["a ring nested a level too deep", [[ISLAND]]], ["a ring nested a level too shallow", ISLAND],
               ["coordinates that are a string", "x"], ["no coordinates at all", null], ["a ring that is a number", [7]]];
  const odd = ODD.map(([name, coordinates]) => [name, tryVal(() => {
    const m = model([feat("land", "Land_Area", { type: "Polygon", coordinates })]);
    return [m.polys.length, m.classed, m.damaged.lost >= 1, m.damaged.keepouts >= 1, m.damaged.lost === m.damaged.shapes];
  })]);
  check("1e. A GEOMETRY THAT CANNOT BE WALKED - a ring nested a level off its type, coordinates that are no list: the "
        + "model is BUILT, the shape is lost, and it is counted a keep-out that is not in the model (before: the build "
        + "threw, or built no ring with no word)",
        () => odd.every(([, got]) => same(got, [0, 1, true, true, true])),
        () => J(odd));
  // twenty whole islands in a row, and one with a corner written null: the list is asked often enough to be filed
  const filing = tryIt(() => {
    const row = [];
    for (let i = 0; i < 20; i++) row.push(land(ringLL(SQUARE.map(([e, n]) => [e + i * 300, n + 1000]))));
    row.push(land(lose(ISLAND, 2, [null, null])));
    const ko = model(row), bb = ko.polys[20] && ko.polys[20].bb;
    const boxOk = !!bb && bb.x0 > -1 && bb.y0 > -1 && bb.x1 < 101 && bb.y1 < 101;
    let hits = -1, filed = false;
    if (boxOk) {                     // (a ring that reaches 0, 0 is not filed here: on the old code that ran out of memory)
      hits = 0;
      for (let i = 0; i < 200; i++) if (K.blocked({ e: 50 + i, n: 50 }, ko, 5)) hits++;
      filed = K.listGridded(ko.polys);
    }
    return { bb, boxOk, hits, filed };
  });
  check("1f. A CORNER WRITTEN null IS NOT A CORNER AT 0, 0: the ring's box is the island's own, and the list is filed in "
        + "its grid and answers (before: a box 5,750 km wide, and the filing ended in 'Map maximum size exceeded')",
        () => filing.boxOk && filing.filed && filing.hits > 50 && filing.hits < 200,
        () => J({ bb: filing.bb, hits: filing.hits, filed: filing.filed }));
}

// ── 2. THE RULE ─────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const yes = [[-70.71, 43.07], [0, 0], [180, 90], [-180, -90], [181.5, 10], [-360, 0], [-70.71, 43.07, 12.5], [-70.71, 43.07, null]];
  const no = [[NaN, 43], [-70, NaN], [null, null], [null, 43], [-70, null], [undefined, 43], [-70], [], ["-70.71", "43.07"],
              [-70.71, "43.07"], [Infinity, 43], [-70, -Infinity], [361, 0], [-360.5, 0], [0, 90.001], [0, -91], [[1, 2], [3, 4]],
              null, undefined, 7, "x", { 0: -70, 1: 43 }, true];
  check("2. WHICH CORNERS READ: a list whose first two entries are numbers on the Earth - a longitude past 180 and a "
        + "third entry are no fault. Not one that is not a number, is missing, is a string, is out of the world, or is no list",
        () => yes.every((c) => K.cornerReadable(c) === true) && no.every((c) => K.cornerReadable(c) === false),
        () => J({ refused: yes.filter((c) => !K.cornerReadable(c)), taken: no.filter((c) => K.cornerReadable(c)).map(String) }));
}

// ── 3. THE MEND ─────────────────────────────────────────────────────────────────────────────────────────────────────
const A = [1, 1], B = [2, 1], C = [2, 2], D = [1, 2], E = [0.5, 1.5], F = [0.2, 1.2], X = [NaN, NaN], N0 = [null, null];
/** One geometry through the mend: what stands in its place, what was counted for it, and whether it was left alone. */
const mend = (geometry) => tryIt(() => {
  const f = feat("land", "Land_Area", geometry), r = K.readableFeatures([f]);
  const h = r.hurt.get(r.feats[0]) || null;
  return { g: r.feats[0].geometry, h: h && { shapes: h.shapes, lost: h.lost, cover: h.cover }, hurt: h, d: r.damaged, alone: r.feats[0] === f };
});
{
  const whole = [land([A, B, C, D, A]), feat("shore_line", "Coastline_line", { type: "LineString", coordinates: [A, B, C] }),
                 feat("hazard_point", "Wreck_point", { type: "Point", coordinates: A }),
                 feat("sounding", "Sounding_point", { type: "MultiPoint", coordinates: [[1, 1, 4.2], [2, 2, 5.1]] }),
                 feat("land", "Land_Area", { type: "MultiPolygon", coordinates: [[[A, B, C, A]], [[A, C, D, A]]] }),
                 feat("shore_line", "Coastline_line", { type: "MultiLineString", coordinates: [[A, B], [C, D]] })];
  const r = tryIt(() => K.readableFeatures(whole));
  check("3. A CHART READ WHOLE IS HANDED BACK AS IT CAME: the same list, nothing copied, nothing counted",
        () => r.feats === whole && r.hurt.size === 0 && same(r.damaged, { shapes: 0, lost: 0, corners: 0, keepouts: 0, at: [] }),
        () => J(r.damaged));
  const three = [land([A, B, C, D, A]), { ...land([A, B, X, D, A]), band: "enc_harbour", kind: "a float" }, land([A, C, D, A])];
  const before = copyOf(three), q = tryIt(() => K.readableFeatures(three));
  check("3b. ONE DAMAGED FEATURE OF THREE: the list is a copy, the two whole features are the ones handed in, the damaged "
        + "one is a copy that keeps everything but its geometry - and nothing handed in is changed",
        () => q.feats !== three && q.feats.length === 3 && q.feats[0] === three[0] && q.feats[2] === three[2]
              && q.feats[1] !== three[1] && q.feats[1].props === three[1].props && q.feats[1].band === "enc_harbour"
              && q.feats[1].kind === "a float" && q.feats[1].role === "land" && q.feats[1].cls === "Land_Area"
              && q.feats[1].geometry.type === "Polygon" && same(three, before) && q.hurt.size === 1 && q.hurt.has(q.feats[1]),
        () => J(q.feats[1]));
  // each ring: the corners that stand in its place, and the circles that cover what was lost
  const RINGS = [
    ["one corner in the middle",            [A, B, X, D, A],          [A, B, D, A],    [[B, D]],           1],
    ["its closing corner",                  [A, B, C, D, X],          [A, B, C, D],    [[D, A]],           1],
    ["its first corner",                    [X, B, C, D, A],          [B, C, D, A],    [[A, B]],           1],
    ["its first and its closing corner",    [X, B, C, D, X],          [B, C, D],       [[D, B]],           2],
    ["two corners apart",                   [A, X, C, D, N0, F, A],   [A, C, D, F, A], [[A, C], [D, F]],   2],
    ["two corners in a row: ONE gap",       [A, X, N0, D, E, A],      [A, D, E, A],    [[A, D]],           2],
    ["all but two: a circle and two dots",  [A, X, X, X, B],          [],              [[A, B], [A], [B]], 3],
    ["all but one: a dot",                  [X, B, X, X, X],          [],              [[B]],              4],
  ];
  const got = RINGS.map(([, ring]) => mend(poly(ring)));
  const ringOk = ([, , pts, cover, bad], i) => tryVal(() => same(got[i].g, poly(pts)) && same(got[i].h, { shapes: 1, lost: 0, cover })
                                                               && same(counts(got[i].d), [1, 0, bad, 0]) && !got[i].alone
                                                               && got[i].hurt.corners === bad);
  check("3c. A DAMAGED RING: the corners that read, in their order, and a circle on the two corners beside each gap - "
        + "round the ring's end too; too few corners to keep leave a dot at each",
        () => RINGS.every((row, i) => ringOk(row, i) === true),
        () => J(RINGS.map((row, i) => (ringOk(row, i) === true ? null : [row[0], tryVal(() => [got[i].g.coordinates, got[i].h])])).filter(Boolean)));
  const line = (c) => ({ type: "LineString", coordinates: c });
  const LINES = [
    ["a corner in the middle",          [A, X, C],       [A, C],    [[A, C]], 0],
    ["its first corner",                [X, B, C],       [B, C],    [],       0],
    ["its last corner",                 [A, B, N0],      [A, B],    [],       0],
    ["both ends",                       [X, B, C, D, X], [B, C, D], [],       0],
    ["all but one: a dot",              [A, X],          [],        [[A]],    0],
    ["every corner: lost",              [X, N0],         [],        [],       1],
  ];
  const gotL = LINES.map(([, c]) => mend(line(c)));
  const lineOk = ([, , pts, cover, lost], i) => tryVal(() => same(gotL[i].g, line(pts)) && same(gotL[i].h, { shapes: 1, lost, cover }));
  check("3d. A DAMAGED LINE: the corners that read; a circle over a gap in its middle and none at an end, where one "
        + "corner stands beside the gap; one corner left is a dot, none is a line lost",
        () => LINES.every((row, i) => lineOk(row, i) === true),
        () => J(LINES.map((row, i) => (lineOk(row, i) === true ? null : [row[0], tryVal(() => [gotL[i].g.coordinates, gotL[i].h])])).filter(Boolean)));
  const pt = mend({ type: "Point", coordinates: X }), mp = mend({ type: "MultiPoint", coordinates: [A, X, C, N0] });
  check("3e. A POINT that does not read is a set of no points, and lost; of several points the ones that read are kept, "
        + "each of the others counted, and the feature is placed at the first that reads",
        () => same(pt.g, { type: "MultiPoint", coordinates: [] }) && same(pt.h, { shapes: 1, lost: 1, cover: [] })
              && pt.d.at[0].lat === null && pt.d.at[0].lon === null
              && same(mp.g, { type: "MultiPoint", coordinates: [A, C] }) && same(mp.h, { shapes: 2, lost: 2, cover: [] })
              && mp.d.at[0].lat === A[1] && mp.d.at[0].lon === A[0],
        () => J([pt, mp]));
  const wholeRing = [A, B, C, A], wholePoly = [wholeRing], hole = [A, X, C, D, A];
  const multi = mend({ type: "MultiPolygon", coordinates: [wholePoly, [[A, B, X, D, A]], wholePoly] });
  const holed = mend({ type: "Polygon", coordinates: [wholeRing, hole] });
  const lines2 = mend({ type: "MultiLineString", coordinates: [[A, B], [A, X, C], [X, X]] });
  // one ring of several that lost its FIRST corner: a ring's gap runs on round its end, which a line's does not
  const multiEnd = mend({ type: "MultiPolygon", coordinates: [[[X, B, C, D, A]]] });
  check("3f. OF SEVERAL RINGS OR LINES only the damaged one is remade: the whole ones are the arrays handed in; a hole "
        + "is read as a ring is, and so is each ring of several; a line with nothing left stands empty in its place",
        () => multi.g.coordinates.length === 3 && multi.g.coordinates[0] === wholePoly && multi.g.coordinates[2] === wholePoly
              && same(multi.g.coordinates[1], [[A, B, D, A]]) && same(multi.h, { shapes: 1, lost: 0, cover: [[B, D]] })
              && holed.g.coordinates[0] === wholeRing && same(holed.g.coordinates[1], [A, C, D, A]) && same(holed.h.cover, [[A, C]])
              && same(lines2.g.coordinates, [[A, B], [A, C], []]) && same(lines2.h, { shapes: 2, lost: 1, cover: [[A, C]] })
              && same(multiEnd.g.coordinates, [[[B, C, D, A]]]) && same(multiEnd.h, { shapes: 1, lost: 0, cover: [[A, B]] }),
        () => J([multi.g, multi.h, holed.g, holed.h, lines2.g, lines2.h, multiEnd.g, multiEnd.h]));
  const UNWALKABLE = [
    { type: "Polygon", coordinates: "x" }, { type: "Polygon", coordinates: null }, { type: "Polygon", coordinates: [7, "x"] },
    { type: "MultiPolygon", coordinates: 5 }, { type: "MultiPolygon", coordinates: [7] }, { type: "MultiPolygon", coordinates: [[7]] },
    { type: "LineString", coordinates: undefined }, { type: "MultiLineString", coordinates: {} }, { type: "MultiLineString", coordinates: [3] },
    { type: "Point", coordinates: undefined }, { type: "MultiPoint", coordinates: 9 },
    { type: "Polygon", coordinates: [[[A, B, C, A]]] }, { type: "Polygon", coordinates: [A, B, C, A] },
  ];
  const walked = UNWALKABLE.map((g) => tryVal(() => {
    const m = mend(g); let n = 0;
    CG.eachRing(m.g, (r) => { n += r.length; }); CG.eachPath(m.g, (p) => { n += p.length; }); CG.eachPoint(m.g, () => { n++; });
    return [n, m.h.lost >= 1, m.h.lost === m.h.shapes, m.h.cover.length, m.d.corners >= m.h.shapes];
  }));
  check("3g. A GEOMETRY THAT CANNOT BE WALKED - coordinates that are no list, or nested a level off its type - is lost "
        + "and counted, a corner at least for each shape of it; what stands in its place is walked by every reader "
        + "without a throw and yields no corner",
        () => walked.every((w) => same(w, [0, true, true, 0, true])),
        () => J(walked.map((w, i) => [UNWALKABLE[i].type, J(UNWALKABLE[i].coordinates), w])));
  const passed = [feat("land", "Land_Area", undefined), feat("land", "Land_Area", null), { role: "land" },
                  feat("land", "Land_Area", { type: "GeometryCollection", geometries: [{ type: "Point", coordinates: X }] }),
                  feat("land", "Land_Area", "a string")];
  const pr = tryIt(() => K.readableFeatures(passed)), none = tryIt(() => K.readableFeatures(null));
  const undef = tryIt(() => K.readableFeatures(undefined)), fromSet = tryIt(() => K.readableFeatures(new Set([land([A, B, X, D, A])])));
  check("3h. PASSED BY AS BEFORE: a feature with no geometry, and one of a type this model never walked; no list is an "
        + "empty list; a list that is not an array is read as one",
        () => pr.feats === passed && pr.damaged.shapes === 0 && Array.isArray(none.feats) && none.feats.length === 0
              && undef.feats.length === 0 && none.damaged.shapes === 0 && fromSet.feats.length === 1 && fromSet.damaged.shapes === 1
              && same(fromSet.feats[0].geometry.coordinates, [[A, B, D, A]]),
        () => J([pr.damaged, none.feats, fromSet.damaged]));
  const seven = [];
  for (let i = 0; i < 7; i++) seven.push(feat("land", "C" + i, poly([[10 + i, 20 + i], [11 + i, 20 + i], X, [10 + i, 21 + i], [10 + i, 20 + i]])));
  seven.splice(1, 0, land([A, B, C, A]));                                  // a whole one among them: not named
  seven.push(feat("hazard_point", "Wreck_point", { type: "Point", coordinates: N0 }));
  const sv = tryIt(() => K.readableFeatures(seven));
  check("3i. WHERE THEY ARE: the first five damaged features are named, each with its role, its class and a corner of it "
        + "that reads - latitude and longitude, not the chart's order; the rest are counted",
        () => K.DAMAGED_AT_MAX === 5 && sv.damaged.at.length === 5 && sv.damaged.shapes === 8 && sv.damaged.lost === 1
              && sv.damaged.at.every((a, i) => same(a, { role: "land", cls: "C" + i, shapes: 1, lost: 0, lat: 20 + i, lon: 10 + i })),
        () => J(sv.damaged));
  const last = tryIt(() => K.readableFeatures([
    feat("hazard_point", "Wreck_point", { type: "Point", coordinates: N0 }),
    feat("land", "Land_Area", poly([X, B, X, X, X])),
    feat("shore_line", "Coastline_line", { type: "MultiLineString", coordinates: [[X, N0], [[7, 8], [9, 8]]] }),
    feat("land", "Land_Area", { type: "MultiPolygon", coordinates: [[[X, X, X, X]], [[[3, 4], [5, 4], [5, 6], [3, 4]]]] }),
    feat("dock", "Pier_area", { type: "MultiPolygon", coordinates: [[[[11, 21], [12, 21], X, [11, 22], [11, 21]]],
                                                                    [[[31, 41], [32, 41], X, [31, 42], [31, 41]]]] })]));
  check("3j. ... a feature with nothing left has no position to give, and one left as a dot is placed at it; a feature "
        + "whose damaged shape is lost is placed at a corner of another of its shapes, and one with two damaged shapes at "
        + "the FIRST of them; the totals are the sum over every feature",
        () => same(last.damaged.at, [{ role: "hazard_point", cls: "Wreck_point", shapes: 1, lost: 1, lat: null, lon: null },
                                      { role: "land", cls: "Land_Area", shapes: 1, lost: 0, lat: B[1], lon: B[0] },
                                      { role: "shore_line", cls: "Coastline_line", shapes: 1, lost: 1, lat: 8, lon: 7 },
                                      { role: "land", cls: "Land_Area", shapes: 1, lost: 1, lat: 4, lon: 3 },
                                      { role: "dock", cls: "Pier_area", shapes: 2, lost: 0, lat: 21, lon: 11 }])
              && same(counts(last.damaged), [6, 3, 13, 0]),
        () => J(last.damaged));
  // THE SAME LIST AGAIN: the page makes a chart readable where it arrives, and the model is built from that list
  const twice = tryIt(() => {
    const raw = [land([A, B, C, D, A]), land([A, B, X, D, A]), feat("hazard_point", "Wreck_point", { type: "Point", coordinates: N0 }),
                 feat("shore_line", "Coastline_line", { type: "LineString", coordinates: [A, X, C] })];
    const r1 = K.readableFeatures(raw), r2 = K.readableFeatures(r1.feats);
    const part = K.readableFeatures([r1.feats[3], r1.feats[0], r1.feats[1]]);          // some of them, in another order
    const sliced = K.readableFeatures(r1.feats.slice().concat([land([A, C, D, A])]));  // the list sliced and joined, as the page does
    const noted = [{ ...r1.feats[1], note: "a field added" }];                         // a copy that keeps its geometry
    const copy = K.readableFeatures(noted);
    const deep = K.readableFeatures([JSON.parse(JSON.stringify(r1.feats[1]))]);        // a copy of the geometry itself
    return { raw, r1, r2, part, sliced, noted, copy, deep };
  });
  check("3k. A LIST READ ONCE IS READ THE SAME AGAIN: handed the mended list, the same list comes back - nothing copied - "
        + "with every count, every place and every cover of the first time; some of its features, in another order or in a "
        + "list sliced and joined, are each counted as they were; a copy of a mended feature that keeps its geometry is "
        + "known too, and stands as it was handed in; one whose geometry was itself copied is not, and reads as the whole "
        + "shape it now is",
        () => twice.r1.feats !== twice.raw && same(counts(twice.r1.damaged), [3, 1, 3, 0])
              && twice.r2.feats === twice.r1.feats && same(twice.r2.damaged, twice.r1.damaged) && twice.r2.hurt.size === 3
              && [1, 2, 3].every((i) => twice.r2.hurt.get(twice.r1.feats[i]) === twice.r1.hurt.get(twice.r1.feats[i]))
              && same(twice.r2.hurt.get(twice.r1.feats[1]), { shapes: 1, lost: 0, corners: 1, cover: [[B, D]], at: A })
              && same(counts(twice.part.damaged), [2, 0, 2, 0]) && twice.part.hurt.size === 2 && twice.part.feats[0] === twice.r1.feats[3]
              && same(twice.part.damaged.at.map((a) => [a.role, a.lat, a.lon]), [["shore_line", A[1], A[0]], ["land", A[1], A[0]]])
              && same(twice.sliced.damaged, twice.r1.damaged) && twice.sliced.feats.length === 5
              && twice.copy.feats === twice.noted && same(counts(twice.copy.damaged), [1, 0, 1, 0])
              && twice.copy.hurt.get(twice.noted[0]) === twice.r1.hurt.get(twice.r1.feats[1])
              && twice.deep.damaged.shapes === 0 && twice.deep.hurt.size === 0,
        () => J([twice.r1.damaged, twice.r2.damaged, twice.part.damaged, twice.sliced.damaged, twice.copy.damaged, twice.deep.damaged]));
}

// ── 4. THE MODEL ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const ISLAND = ringLL(SQUARE);
  const ko = tryIt(() => model([land(lose(ISLAND, 2, X))])), g = tryIt(() => gaps(ko)[0] || {});
  const near = (a, b, tol) => Math.abs(a - b) <= (tol || 1e-6);
  check("4. THE COVER: the ring of the corners that read, and ONE keep-out point for the gap - its middle half way "
        + "between the two corners beside the gap, its radius half the way between them, of the gap's own kind, with the "
        + "shape's class",
        () => ko.polys.length === 1 && ko.polys[0].ring.length === 4 && finite(ko.polys[0].ring) && gaps(ko).length === 1
              && near(g.e, 50) && near(g.n, 50) && near(g.r, Math.hypot(100, 100) / 2) && g.kind === K.GAP_KIND
              && g.cls === "Land_Area" && g.gap === true && same(counts(ko.damaged), [1, 0, 1, 1]) && ko.classed === 1
              && near(ko.damaged.at[0].lat, ISLAND[0][1], 1e-12) && near(ko.damaged.at[0].lon, ISLAND[0][0], 1e-12),
        () => J({ ring: ko.polys[0] && ko.polys[0].ring.length, g, damaged: ko.damaged }));
  // (90, 90) lies in the quarter the lost corner held: outside the three corners that read, inside the circle
  const info = tryIt(() => K.blockedInfo({ e: 90, n: 90 }, ko, 5));
  check("4b. REFUSED IN ITS OWN WORDS: water the lost corner held is refused as a gap in a charted shape that could not "
        + "be read whole, and a leg across that corner alone is refused",
        () => !!info && info.kind === K.GAP_KIND && !K.legClearEN({ e: 60, n: 130 }, { e: 130, n: 60 }, ko, 5)
              && K.GAP_KIND === "a gap in a charted shape that could not be read whole",
        () => J(info));
  // a blunt corner: five corners of a hexagon 100 m a side, the lost one at 120 degrees
  const h = 100 * Math.sqrt(3) / 2, HEX = [[0, 0], [100, 0], [150, h], [100, 2 * h], [0, 2 * h], [0, 0]];
  const hex = tryIt(() => model([land(lose(ringLL(HEX), 2, [null, null]))])), hg = tryIt(() => gaps(hex)[0] || {});
  check("4c. A BLUNT CORNER LOST LIES INSIDE ITS COVER: the corner of a hexagon, 50 m from the middle of a circle of "
        + "87 m; and every point of the hexagon is still a keep-out",
        () => near(hg.e, 100) && near(hg.n, h) && near(hg.r, h) && K.blocked({ e: 150, n: h }, hex, 0) && K.blocked({ e: 140, n: h }, hex, 0)
              && K.blocked({ e: 50, n: h }, hex, 0) && !K.blocked({ e: 300, n: h }, hex, 5),
        () => J(hg));
  const two = tryIt(() => model([land([ISLAND[0], X, X, X, ISLAND[1]])])), one = tryIt(() => model([land([X, ISLAND[1], X, X, X])]));
  const dots = (m) => gaps(m).map((p) => [Math.round(p.e), Math.round(p.n), Math.round(p.r)]);
  check("4d. TOO FEW CORNERS TO KEEP: two leave the circle between them and a dot at each, one leaves a dot - no ring, "
        + "and each dot is a keep-out at the buffer",
        () => two.polys.length === 0 && same(dots(two), [[50, 0, 50], [0, 0, 0], [100, 0, 0]]) && same(counts(two.damaged), [1, 0, 3, 1])
              && one.polys.length === 0 && same(dots(one), [[100, 0, 0]]) && same(counts(one.damaged), [1, 0, 4, 1])
              && K.blocked({ e: 103, n: 0 }, one, 5) && !K.blocked({ e: 110, n: 0 }, one, 5) && K.blocked({ e: 50, n: 40 }, two, 0),
        () => J([dots(two), two.damaged, dots(one), one.damaged]));

  // BY CLASS AND BY TOGGLE: a damaged shape is covered and counted a keep-out only where the rules in force keep out of it
  const HOLE = lose(ISLAND, 2, X);                                     // a ring with one gap
  const LINE_MID = [ISLAND[0], X, ISLAND[2]], LINE_END = [X, ISLAND[1], ISLAND[2]];
  const FISH_HAVEN = { VALSOU: 19.8, WATLEV: 3, QUASOU: "7", CATOBS: "fish haven" };
  const CASES = [
    // name, feature, options, gap covers, damaged.keepouts, damaged.lost
    ["land",                                   land(HOLE),                                                      {},                            1, 1, 0],
    ["land, Land switched off",                land(HOLE),                                                      { enforce: { land: false } }, 0, 0, 0],
    ["a dock",                                 feat("dock", "Shoreline_Construction_area", poly(HOLE)),         {},                            1, 1, 0],
    ["water too shallow for her",              feat("depth_area", "Depth_Area", poly(HOLE), { DRVAL1: 0, DRVAL2: 0.5 }), {},                   1, 1, 0],
    ["water too shallow, Depth switched off",  feat("depth_area", "Depth_Area", poly(HOLE), { DRVAL1: 0, DRVAL2: 0.5 }), { enforce: { depth: false } }, 0, 0, 0],
    ["water deep enough",                      feat("depth_area", "Depth_Area", poly(HOLE), { DRVAL1: 10, DRVAL2: 20 }), {},                   0, 0, 0],
    ["a shoreline, a gap in its middle",       feat("shore_line", "Coastline_line", { type: "LineString", coordinates: LINE_MID }), {},        1, 1, 0],
    ["a shoreline, its end lost",              feat("shore_line", "Coastline_line", { type: "LineString", coordinates: LINE_END }), {},        0, 1, 0],
    ["a shoreline, Land switched off",         feat("shore_line", "Coastline_line", { type: "LineString", coordinates: LINE_MID }), { enforce: { land: false } }, 0, 0, 0],
    ["a wreck point",                          feat("hazard_point", "Wreck_point", { type: "Point", coordinates: X }), {},                     0, 1, 1],
    ["a wreck point, Hazards switched off",    feat("hazard_point", "Wreck_point", { type: "Point", coordinates: X }), { enforce: { haz: false } }, 0, 0, 1],
    ["an islet charted as a point",            feat("land_point", "Land_Area_point", { type: "Point", coordinates: X }), {},                   0, 1, 1],
    ["an obstruction area with no sounding",   feat("hazard_area", "Obstruction_area", poly(HOLE)),             {},                            1, 1, 0],
    ["an obstruction area she passes over",    feat("hazard_area", "Obstruction_area", poly(HOLE), FISH_HAVEN), {},                            0, 0, 0],
    ["a bridge with no charted clearance",     feat("bridge_span", "Bridge_area", poly(HOLE)),                  { airNeedM: 3.85 },            1, 1, 0],
    ["a bridge, a hull that declares no air draft", feat("bridge_span", "Bridge_area", poly(HOLE)),             {},                            0, 0, 0],
    ["a cable overhead, a gap in its middle",  feat("overhead", "Cable_Overhead_line", { type: "LineString", coordinates: LINE_MID }), { airNeedM: 3.85 }, 1, 1, 0],
    ["a channel buoy",                         feat("chan_mark", "Buoy_Lateral_point", { type: "Point", coordinates: X }, { CATLAM: 1, OBJNAM: "Test Channel Buoy 2" }), {}, 0, 1, 1],
    ["a channel buoy, Hazards switched off",   feat("chan_mark", "Buoy_Lateral_point", { type: "Point", coordinates: X }, { CATLAM: 1, OBJNAM: "Test Channel Buoy 2" }), { enforce: { haz: false } }, 0, 0, 1],
    ["a dredged area, Areas switched off",     feat("dredged", "Dredged_Area", poly(HOLE), { DRVAL1: 10 }),     {},                            0, 0, 0],
    ["a dredged area, Areas switched on",      feat("dredged", "Dredged_Area", poly(HOLE), { DRVAL1: 10 }),     { enforce: { area: true } },   1, 1, 0],
    ["a sounding",                             feat("sounding", "Sounding_point", { type: "MultiPoint", coordinates: [[null, null, 3.1]] }), {}, 0, 0, 1],
    ["a depth contour",                        feat("contour", "Depth_Contour_line", { type: "LineString", coordinates: LINE_MID }), {},        0, 0, 0],
  ];
  const built = CASES.map(([, f, o]) => tryIt(() => model([f], o)));
  const caseGot = (i) => tryVal(() => [gaps(built[i]).length, built[i].damaged.keepouts, built[i].damaged.lost, built[i].damaged.shapes]);
  check("4e. COVERED AND COUNTED ONLY WHERE IT IS A KEEP-OUT under the rules in force: " + CASES.length + " cases by class and by "
        + "toggle - land, a dock, shoal water, a shoreline, a wreck, an islet, an obstruction, a span, a cable, a buoy, a "
        + "dredged area. Each is counted as damaged either way, and a line's lost end draws no circle",
        () => CASES.every(([, , , cover, keep, lost], i) => same(caseGot(i), [cover, keep, lost, 1])),
        () => J(CASES.map(([name, , , cover, keep, lost], i) => (same(caseGot(i), [cover, keep, lost, 1]) ? null
          : [name, { want: [cover, keep, lost, 1], got: caseGot(i) }])).filter(Boolean)));
  const passedOver = built[CASES.findIndex(([name]) => name === "an obstruction area she passes over")];
  const shortShore = built[CASES.findIndex(([name]) => name === "a shoreline, its end lost")];
  check("4f. ... the area she passes over is still counted as passed, the shoreline short of its end is still a line, "
        + "and every list of every model holds numbers alone",
        () => passedOver.passed === 1 && passedOver.polys.length === 0
              && shortShore.lines.length === 1 && shortShore.lines[0].pts.length === 2
              && built.every((m) => m.polys.every((p) => finite(p.ring)) && m.lines.every((l) => finite(l.pts)) && finite(m.points)
                                    && m.points.every((p) => Number.isFinite(p.r)) && finite(m.marks) && finite(m.aids)),
        () => J([passedOver.passed, shortShore.lines.map((l) => l.pts.length)]));
  const sea = [land(ISLAND), feat("shore_line", "Coastline_line", { type: "LineString", coordinates: [ISLAND[0], ISLAND[1]] }),
               feat("hazard_point", "Wreck_point", { type: "Point", coordinates: LLc(400, 400) })];
  const wholeKo = tryIt(() => model(sea)), again = tryIt(() => model(copyOf(sea)));
  // a fairway and a restricted area in the same read, each with a corner lost: the facts the model carries beside its keep-outs
  const facts = tryIt(() => model([land(ISLAND), feat("fairway", "Fairway_area", poly(lose(ringLL(SQUARE.map(([e, n]) => [e + 500, n])), 2, X))),
                                   feat("restricted", "Restricted_Area", poly(lose(ringLL(SQUARE.map(([e, n]) => [e + 900, n])), 1, N0)))]));
  check("4g. A CHART READ WHOLE BUILDS THE MODEL IT ALWAYS DID: no cover, every count zero, and the same model from a copy "
        + "of the same features; and the facts a model carries beside its keep-outs - a fairway, a restricted area - are "
        + "read from the corners that read too",
        () => gaps(wholeKo).length === 0 && same(wholeKo.damaged, { shapes: 0, lost: 0, corners: 0, keepouts: 0, at: [] })
              && same(wholeKo.polys, again.polys) && same(wholeKo.lines, again.lines) && same(wholeKo.points, again.points)
              && wholeKo.polys[0].ring.length === 5
              && facts.chans.length === 1 && facts.chans[0].ring.length === 4 && finite(facts.chans[0].ring)
              && facts.restricted.length === 1 && facts.restricted[0].ring.length === 4 && finite(facts.restricted[0].ring)
              && Number.isFinite(facts.restricted[0].area) && facts.restricted[0].bb.x0 > 850
              && same(counts(facts.damaged), [2, 0, 2, 0]) && gaps(facts).length === 0,
        () => J({ whole: wholeKo.damaged, chans: facts.chans.map((c) => c.ring.length), restricted: facts.restricted.map((c) => [c.ring.length, c.bb]), damaged: facts.damaged }));
  // THE PAGE'S LIST: made readable where the chart arrived (section 7), and the model built from it
  const RAW4 = [land(lose(ISLAND, 2, N0)),
                feat("dock", "Shoreline_Construction_area", poly(lose(ringLL(SQUARE.map(([e, n]) => [e + 300, n])), 1, X))),
                feat("hazard_point", "Wreck_point", { type: "Point", coordinates: N0 }),
                feat("shore_line", "Coastline_line", { type: "LineString", coordinates: [LLc(0, 300), X, LLc(100, 300)] }),
                land(ringLL(SQUARE.map(([e, n]) => [e, n + 600])))];
  const fromRaw = tryIt(() => model(copyOf(RAW4))), fromRawOff = tryIt(() => model(copyOf(RAW4), { enforce: { land: false } }));
  const doorList = tryIt(() => K.readableFeatures(RAW4).feats);
  const fromDoor = tryIt(() => model(doorList)), fromDoor2 = tryIt(() => model(doorList.slice()));
  const fromDoorOff = tryIt(() => model(doorList, { enforce: { land: false } }));
  const sameModel = (a, b) => same(a.polys, b.polys) && same(a.lines, b.lines) && same(a.points, b.points)
                              && same(a.damaged, b.damaged) && a.classed === b.classed;
  check("4h. THE MODEL BUILT FROM A LIST ALREADY READ - the page's, made readable where the chart arrived - IS THE MODEL "
        + "BUILT FROM THE CHART AS IT CAME: the same rings, lines and covers and the same counts; the same at the next "
        + "build, and from the list sliced; and with a class switched off, as from the chart as it came then",
        () => gaps(fromRaw).length === 3 && same(counts(fromRaw.damaged), [4, 1, 4, 4]) && fromRaw.damaged.at.length === 4
              && sameModel(fromDoor, fromRaw) && sameModel(fromDoor2, fromRaw)
              && gaps(fromRawOff).length < 3 && fromRawOff.damaged.keepouts < 4 && sameModel(fromDoorOff, fromRawOff),
        () => J({ raw: [gaps(fromRaw).length, fromRaw.damaged], door: [gaps(fromDoor).length, fromDoor.damaged],
                  off: [gaps(fromRawOff).length, fromRawOff.damaged, gaps(fromDoorOff).length, fromDoorOff.damaged] }));
}

// ── 5. THE OTHER BUILDERS, CALLED WITH THE FEATURES AS THEY CAME ────────────────────────────────────────────────────
{
  const within = (list, x0, y0, x1, y1) => list.every((p) => p.e > x0 && p.e < x1 && p.n > y0 && p.n < y1);
  const FAIRWAY = ringLL(SQUARE);
  const chans = tryIt(() => K.channelPolys(GF, [feat("fairway", "Fairway_area", poly(lose(FAIRWAY, 2, N0))),
                                                feat("dredged", "Dredged_Area", poly(lose(FAIRWAY, 3, X)), { DRVAL1: 9 }),
                                                feat("fairway", "Fairway_area", { type: "Polygon", coordinates: "x" })], []));
  check("5. channelPolys, as the lane and the line-direction estimate call it: a charted channel's ring is its corners "
        + "that read - none at 0, 0, none that is not a number - and a geometry that cannot be walked is passed by",
        () => chans.length === 2 && chans.every((c) => c.ring.length === 4 && within(c.ring, -1, -1, 101, 101) && c.charted === true)
              && within([{ e: chans[0].bb.x0, n: chans[0].bb.y0 }, { e: chans[0].bb.x1, n: chans[0].bb.y1 }], -1, -1, 101, 101),
        () => J(chans.map((c) => [c.ring.length, c.bb])));
  const track = feat("track", "Recommended_Track_line", { type: "LineString", coordinates: [LLc(0, 0), LLc(500, 0), N0, LLc(1500, 0), LLc(2000, 0)] });
  const lines = tryIt(() => K.riverSailingLines(GF, [track, feat("track", "Recommended_Track_line", { type: "MultiLineString", coordinates: 4 })], () => true));
  check("5b. riverSailingLines, which the chart's tracks, ranges and sailing lines are read through: a corner written "
        + "null is left out - the line does not run to 0, 0 and back (5,750 km each way)",
        () => lines.length === 1 && lines[0].length === 4 && within(lines[0], -1, -1, 2001, 1),
        () => J(lines));
  const RIVER_BAND = (() => { const m = fs.readFileSync(JS("keepouts.js"), "utf8").match(/export const RIVER_BAND = '([^']+)'/); return m && m[1]; })();
  const river = { ...feat("depth_area", "Depth_Area", poly(lose(FAIRWAY, 2, X)), { DRVAL1: 2.74 }), band: RIVER_BAND };
  const rings = tryIt(() => K.riverChannelRings(GF, [river, { ...river, geometry: { type: "Polygon", coordinates: null } }]));
  check("5c. riverChannelRings, which a survey's wait keeps out of: a river channel's ring is its corners that read",
        () => !!RIVER_BAND && K.riverChannelArea(river) && rings.length === 1 && rings[0].ring.length === 4 && within(rings[0].ring, -1, -1, 101, 101)
              && Number.isFinite(rings[0].bb.x1) && rings[0].bb.x1 < 101,
        () => J([RIVER_BAND, rings]));
  // margin water: a 4.5-5.5 m band at a 4.0 m floor, with a corner lost; a shoal sounding that does not read; an area
  // whose geometry cannot be walked
  const margin = tryIt(() => K.deepKeepouts(GF, [feat("depth_area", "Depth_Area", poly(lose(FAIRWAY, 2, N0)), { DRVAL1: 4.5, DRVAL2: 5.5 }),
                                                 feat("sounding", "Sounding_point", { type: "MultiPoint", coordinates: [[null, null, 4.2], [...LLc(700, 700), 4.2]] }),
                                                 feat("depth_area", "Depth_Area", { type: "MultiPolygon", coordinates: 3 }, { DRVAL1: 4.5, DRVAL2: 5.5 })],
                                          { ...OPTS, depthRange: { min: 4, max: 0 } }));
  check("5d. deepKeepouts, the margin layer: margin water with a corner lost is the ring of its corners that read, a "
        + "sounding that does not read is not a sounding at 0, 0, and a geometry that cannot be walked is passed by",
        () => margin.polys.length === 1 && margin.polys[0].ring.length === 4 && within(margin.polys[0].ring, -1, -1, 101, 101)
              && margin.points.length === 1 && within(margin.points, 699, 699, 701, 701) && margin.counts.soundings === 1,
        () => J({ polys: margin.polys.map((p) => [p.ring.length, p.bb]), points: margin.points, counts: margin.counts }));
}

// ── 6. THE PAGE ─────────────────────────────────────────────────────────────────────────────────────────────────────
{
  // eslint-disable-next-line no-new-func
  const bboxRef = tryIt(() => new Function("eachRing", "eachPath", "eachPoint", "cornerReadable", grab("featuresBboxRef") + "\nreturn featuresBboxRef;")(
    CG.eachRing, CG.eachPath, CG.eachPoint, K.cornerReadable));
  const HARBOR = [[-70.72, 43.06], [-70.70, 43.06], [-70.70, 43.08], [-70.72, 43.08], [-70.72, 43.06]];
  const want = { lat: 43.07, lon: -70.71 };
  const at = (feats) => tryVal(() => bboxRef(feats));
  const close = (p) => !!p && Math.abs(p.lat - want.lat) < 1e-9 && Math.abs(p.lon - want.lon) < 1e-9;
  const refs = Object.entries(BAD).map(([how, bad]) => [how, at([land(HARBOR), land(lose(HARBOR, 2, bad)),
    feat("shore_line", "Coastline_line", { type: "LineString", coordinates: [HARBOR[0], bad, HARBOR[2]] }),
    feat("hazard_point", "Wreck_point", { type: "MultiPoint", coordinates: [bad, HARBOR[1]] })])]);
  check("6. THE FRAME'S ORIGIN IS THE MIDDLE OF THE CORNERS THAT READ: a corner that is not a position, in a ring, a line "
        + "or a point, moves it nowhere (before: one corner written null took it to half her latitude, 21.5 N and 35 W); a "
        + "read with no corner that reads has no origin",
        () => close(at([land(HARBOR)])) && refs.every(([, p]) => close(p)) && at([land(HARBOR.map(() => [null, null]))]) === null
              && at([]) === null
              // ... by the model's own rule: the page imports it from chart.js, which hands on keepouts.js's
              && /import \{[^}]*\bcornerReadable\b[^}]*\} from "\/static\/js\/chart\.js";/.test(H)
              && require(JS("chart.js")).cornerReadable === K.cornerReadable,
        () => J(refs.filter(([, p]) => !close(p))));

  const banners = [], down = [];
  // eslint-disable-next-line no-new-func
  const P = tryIt(() => new Function("fmtLL", "showBanner", "takeDownBanner",
    grab("damagedSay") + "\n" + H.match(/^const DAMAGED_BANNER = [^;\n]*;/m)[0] + "\n" + H.match(/^let damagedSaid = [^;\n]*;/m)[0]
    + "\n" + grab("damagedNotice") + "\nreturn { damagedSay, damagedNotice, DAMAGED_BANNER };")(
    fmtLL, (t) => banners.push(t), (re) => down.push(String(re))));
  const HERE = { role: "land", cls: "Land_Area", shapes: 1, lost: 0, lat: 43.07, lon: -70.71 };
  const GONE = { role: "hazard_point", cls: "Wreck_point", shapes: 1, lost: 1, lat: null, lon: null };
  const oneKeep = tryIt(() => P.damagedSay({ shapes: 1, lost: 0, corners: 1, keepouts: 1, at: [HERE] }));
  const noKeep = tryIt(() => P.damagedSay({ shapes: 3, lost: 1, corners: 4, keepouts: 0, at: [GONE] }));
  const mixed = tryIt(() => P.damagedSay({ shapes: 2, lost: 1, corners: 6, keepouts: 2, at: [GONE, HERE] }));
  // THE ONE LIST OF ITS SENTENCES: what the operator reads of a damaged chart
  check("6b. THE WORDS, every one: nothing for a chart read whole; how many shapes, how many of them keep-outs, what is "
        + "kept and covered, what is lost, where the first that can be placed is, and that the water by a damaged keep-out "
        + "is not known to be clear",
        () => P.damagedSay(undefined) === null && P.damagedSay(null) === null
              && P.damagedSay({ shapes: 0, lost: 0, corners: 0, keepouts: 0, at: [] }) === null
              && same(oneKeep, { k: 1, lost: 0, note: "CHART DAMAGED: 1 shape(s) not read whole, 1 of them keep-out(s)",
                   text: "1 charted shape(s) could not be read whole: a corner of each is not a position, or lies far from the rest of it. 1 of them keep-out(s). "
                       + "What could be read of each is kept, and each gap in a keep-out is covered by a circle on the two corners "
                       + "beside it, drawn on the NOGO layer. The first is near 43.07000° N  70.71000° W. The water by a damaged keep-out is not known to be "
                       + "clear: check the chart by eye before she goes near it." })
              && same(noKeep, { k: 0, lost: 1, note: "CHART DAMAGED: 3 shape(s) not read whole, 0 of them keep-out(s)",
                   text: "3 charted shape(s) could not be read whole: a corner of each is not a position, or lies far from the rest of it. None of them is a keep-out "
                       + "under the rules in force. What could be read of each is kept. 1 had no corner that could be read, and nothing "
                       + "of them is in this model. The keep-outs are as the chart gives them." })
              && same(mixed, { k: 2, lost: 1, note: "CHART DAMAGED: 2 shape(s) not read whole, 2 of them keep-out(s)",
                   text: "2 charted shape(s) could not be read whole: a corner of each is not a position, or lies far from the rest of it. 2 of them keep-out(s). "
                       + "What could be read of each is kept, and each gap in a keep-out is covered by a circle on the two corners "
                       + "beside it, drawn on the NOGO layer. 1 had no corner that could be read, and nothing of them is in this model. The first is near "
                       + "43.07000° N  70.71000° W. The water by a damaged keep-out is not known to be clear: check the chart by eye "
                       + "before she goes near it." })
              && P.DAMAGED_BANNER === "⚠ CHART DAMAGED",
        () => J([oneKeep, noKeep, mixed]));
  const told = tryIt(() => {
    P.damagedNotice(null);                            // a chart read whole, on a page that has said nothing: no word
    const quiet = banners.length + down.length;
    P.damagedNotice(noKeep);                          // damage, none of it a keep-out: the row says it, the banner does not
    const still = banners.length + down.length;
    P.damagedNotice(oneKeep); P.damagedNotice(oneKeep); P.damagedNotice(P.damagedSay({ shapes: 1, lost: 0, corners: 1, keepouts: 1, at: [HERE] }));
    const once = banners.slice();
    P.damagedNotice(mixed);                           // what is damaged has changed: said again
    const twice = banners.slice();
    P.damagedNotice(null); P.damagedNotice(null);     // the next read is whole: the banner is taken down, once
    const after = [banners.length, down.slice()];
    P.damagedNotice(oneKeep);                         // ... and damaged again is said again
    return { quiet, still, once, twice, after, all: banners.slice() };
  });
  const downRe = () => new RegExp(told.after[1][0].slice(1, told.after[1][0].lastIndexOf("/")));
  check("6c. ONE BANNER for a damaged keep-out at each change of what is damaged, not at each build: none for a whole "
        + "chart, none for damage that is no keep-out, one however often the same model is built, another when it changes; "
        + "taken down by its own words when a read lands whole, and raised again if the damage comes back",
        () => told.quiet === 0 && told.still === 0 && same(told.once, ["⚠ CHART DAMAGED — " + oneKeep.text])
              && same(told.twice, ["⚠ CHART DAMAGED — " + oneKeep.text, "⚠ CHART DAMAGED — " + mixed.text])
              && told.after[0] === 2 && told.after[1].length === 1 && downRe().test("⚠ CHART DAMAGED — x")
              && !downRe().test("⚠ CHART IMAGE NOT COMPARED — x") && !downRe().test("Nogo established (⚠ CHART DAMAGED — x)")
              && told.all.length === 3 && told.all[2] === "⚠ CHART DAMAGED — " + oneKeep.text,
        () => J({ quiet: told.quiet, still: told.still, once: told.once.length, twice: told.twice.length, after: told.after, banners: told.all.length }));
}

// ── 7. THE DOOR ─────────────────────────────────────────────────────────────────────────────────────────────────────
{
  // every place that takes `features` off a chart reply: on the page, and in its chart worker
  const reads = [...H.matchAll(/\bd\.features\b/g)].map((m) => H.slice(Math.max(0, m.index - 24), m.index + 26));
  const viaDoor = reads.filter((s) => /chartFeatures\((d && )?d\.features\)/.test(s));
  const counted = reads.filter((s) => /\(d\.features \|\| \[\]\)\.length/.test(s));
  const asked = reads.filter((s) => /!Array\.isArray\(d\.features\)/.test(s));
  const asks = (H.match(/\/api\/enc\?bbox=/g) || []).length;
  const WK = fs.readFileSync(JS("skin_worker.js"), "utf8").split("\r\n").join("\n");
  const wkReads = (WK.match(/\bd\.features\b/g) || []).length;
  check("7. EVERY PLACE THAT TAKES THE FEATURES OFF A CHART REPLY TAKES THEM THROUGH THE DOOR: the page's five chart reads "
        + "(the chart read, the line spacing's, the line direction's, a passage's far end, a punch's own boxes) and the "
        + "chart worker's parse; the two other uses of a reply's features on the page are a count, and the question whether it is a "
        + "list (8d)",
        () => asks === 5 && reads.length === 7 && viaDoor.length === 5 && counted.length === 1 && asked.length === 1
              && /\n    const feats = readableFeatures\(Array\.isArray\(d && d\.features\) \? d\.features : \[\]\)\.feats;\n/.test(WK) && wkReads === 2
              && /import \{[^}]*\breadableFeatures\b[^}]*\} from "\.\/chart\.js";/.test(WK)
              && /import \{[^}]*\breadableFeatures\b[^}]*\} from "\/static\/js\/chart\.js";/.test(H)
              && require(JS("chart.js")).readableFeatures === K.readableFeatures,
        () => J({ asks, reads: reads.length, viaDoor: viaDoor.length, counted: counted.length, wkReads }));

  // eslint-disable-next-line no-new-func
  const door = tryIt(() => new Function("readableFeatures", grab("chartFeatures") + "\nreturn chartFeatures;")(K.readableFeatures));
  const HARBOR = [[-70.72, 43.06], [-70.70, 43.06], [-70.70, 43.08], [-70.72, 43.08], [-70.72, 43.06]];
  const PIER = [[-70.712, 43.066], [-70.711, 43.066], [-70.711, 43.067], [-70.712, 43.067], [-70.712, 43.066]];
  const rawList = [land(HARBOR), land(lose(PIER, 2, [null, null])),
                   feat("depth_area", "Depth_Area", poly(lose(HARBOR, 1, [NaN, NaN])), { DRVAL1: 1, DRVAL2: 3 }),
                   feat("hazard_point", "Wreck_point", { type: "Point", coordinates: [null, null] }),
                   feat("shore_line", "Coastline_line", { type: "LineString", coordinates: [HARBOR[0], null, HARBOR[2]] }),
                   feat("sounding", "Sounding_point", { type: "MultiPoint", coordinates: [[-70.71, 43.07, 4.2], "x"] })];
  const keep = copyOf(rawList), whole = [land(HARBOR), land(PIER)];
  const through = tryIt(() => door(rawList));
  const corners = (feats) => tryVal(() => {
    let ok = true, n = 0;
    const see = (c) => { n++; if (!K.cornerReadable(c)) ok = false; };
    for (const f of feats) { const g = f.geometry; CG.eachRing(g, (r) => r.forEach(see)); CG.eachPath(g, (p) => p.forEach(see)); CG.eachPoint(g, see); }
    return [ok, n];
  });
  check("7b. THE DOOR (the page's chartFeatures): a list with damaged features comes out the same length, in the same "
        + "order, every corner of it two numbers on the Earth, its whole features the objects handed in, and nothing "
        + "handed in changed; a list read whole is the list itself; what is no list is an empty one",
        () => through.length === rawList.length && same(corners(through), [true, 16]) && same(corners(rawList), [false, 21])
              && through[0] === rawList[0] && through.slice(1).every((f, i) => f !== rawList[i + 1]) && same(rawList, keep)
              && through.every((f, i) => f.role === rawList[i].role && f.cls === rawList[i].cls && f.props === rawList[i].props)
              && door(whole) === whole && same(door(null), []) && same(door(undefined), []) && same(door("abc"), [])
              && same(door({ length: 2, 0: land(HARBOR) }), []),
        () => J({ n: tryVal(() => through.length), corners: corners(through), raw: corners(rawList) }));
  const BOX = { W: -70.73, S: 43.05, E: -70.69, N: 43.09 };
  const boxes = tryVal(() => through.map((f) => { const b = CL.featureBox(f); return b.W <= b.E ? [b.W, b.S, b.E, b.N].every(Number.isFinite) : "empty"; }));
  const walked = tryVal(() => Array.isArray(SK.skinOverHarbour(through, BOX, { layered: false, partial: [] }).gaps));
  const modelOf = tryIt(() => K.buildKeepouts(planeFrame({ lat: 43.07, lon: -70.71 }), through, OPTS));
  check("7c. WHAT READS THE LIST AFTER THE DOOR DOES NOT THROW ON IT: the drawing's box of every feature is four numbers, or "
        + "empty for the point with nothing left (before: it threw on the corner written [null, null], on every telemetry "
        + "frame); the seabed walk runs; and the model built from it still covers and counts what was lost",
        () => same(boxes, [true, true, true, "empty", true, true]) && walked === true
              && same(counts(modelOf.damaged), [5, 2, 5, 4]) && gaps(modelOf).length === 3,
        () => J({ boxes, walked, damaged: tryVal(() => modelOf.damaged), gaps: tryVal(() => gaps(modelOf).length) }));
}

// ── 8. A CORNER FAR OFF, A SHAPE TOO WIDE TO FILE, AND WHAT IS NO FEATURE (2027-01-02) ──────────────────────────────
//
// THE FAULT: a corner that IS two numbers and lies hundreds of kilometers off left the shape a needle, the corner it
// stood for lost and nothing said; and the shape's box, filed in every 250 m cell it covers, ended the build in "Map
// maximum size exceeded" once the list had been asked 64 times - no model, and nothing routed.
{
  const ISLAND = ringLL(SQUARE), C = ISLAND[2];
  const cov = Math.cos(43.07 * Math.PI / 180);
  const grid5 = (fn) => { for (let e = 5; e <= 95; e += 10) for (let n = 5; n <= 95; n += 10) if (!fn({ e, n })) return false; return true; };
  const FAR = { "0, 0": [0, 0], "2.8 degrees north": [C[0], C[1] + 2.8], "300 km east": [C[0] + 300 / 111.32 / cov, C[1]], "the far side of the Earth": [C[0] + 180, -C[1]] };
  const hurt = Object.entries(FAR).map(([how, bad]) => ({ how, ko: tryIt(() => model([land(lose(ISLAND, 2, bad))])) }));
  check("8. A CORNER THAT READS AND LIES FAR FROM BOTH CORNERS BESIDE IT IS NOT A CORNER OF THE SHAPE: the island with one "
        + "corner written 0, 0, or hundreds of kilometers off, is the island's own size, every point of it a keep-out, its "
        + "lost corner covered, the sea 200 m off it clear, and one damaged keep-out counted",
        () => hurt.every(({ ko }) => ko.polys.length === 1 && ko.polys[0].bb.x1 - ko.polys[0].bb.x0 < 101 && grid5((p) => K.blocked(p, ko, 0))
                                     && K.blocked({ e: 99, n: 99 }, ko, 0) && !K.blocked({ e: 300, n: 300 }, ko, 50) && !K.blocked({ e: 20000, n: 21000 }, ko, 50)
                                     && same(counts(ko.damaged), [1, 0, 1, 1]) && gaps(ko).length === 1),
        () => J(hurt.map(({ how, ko }) => [how, tryVal(() => [ko.polys[0].bb.x1, counts(ko.damaged)])])));

  // degrees off a small shape's own place, along a meridian and a parallel
  const A0 = [-70.7, 43], ring = (...cs) => [...cs, cs[0]];
  const at = (e, n) => [A0[0] + e / Math.cos(43 * Math.PI / 180), A0[1] + n];
  const read = (r, line) => tryVal(() => { const f = line ? feat("shore_line", "Coastline_line", { type: "LineString", coordinates: r }) : land(r);
    const o = K.readableFeatures([f]); return o.feats[0] === f ? "whole" : [o.damaged.corners, (line ? o.feats[0].geometry.coordinates : o.feats[0].geometry.coordinates[0]).length]; });
  const rows = {
    "a corner 1.05 degrees off": [read(ring(at(0, 0), at(0.02, 0), at(0.02, 1.05), at(0, 0.02))), [1, 4]],
    "one 0.95 degrees off": [read(ring(at(0, 0), at(0.02, 0), at(0.02, 0.95), at(0, 0.02))), "whole"],
    "one 0.97 degrees from the corner before it, 1.03 from the one after": [read(ring(at(0, 0), at(0, 0.97), at(0, -0.06))), "whole"],
    "one 1.2 degrees of longitude off, 98 km at 43 N": [read(ring(at(0, 0), [A0[0] + 1.2, 43.01], at(0, 0.02), at(-0.02, 0.01))), "whole"],
    "an island with one corner across the 180th meridian": [read(ring([179.99, 52], [179.995, 52.01], [-179.99, 52.005])), "whole"],
    "a chart 2 by 20 degrees, its edges true": [read(ring([-80, 20], [-60, 20], [-60, 22], [-80, 22])), "whole"],
    "a wedge 1.5 degrees long, 0.2 wide": [read(ring(at(-0.1, 0), at(0.1, 0), at(0, 1.5))), "whole"],
    "a needle 1.5 degrees long, 0.1 wide": [read(ring(at(-0.05, 0), at(0.05, 0), at(0, 1.5))), [1, 3]],
    "an island across the 180th meridian": [read(ring([179.99, 52], [-179.99, 52], [-179.98, 52.01], [179.98, 52.01])), "whole"],
    "the first corner far off, and so its copy that closes the ring": [read([at(0, 3), at(0.02, 0), at(0.02, 0.02), at(0, 0.02), at(0, 3)]), [2, 3]],
    "a line, one corner inside it far off": [read([at(0, 0), at(0, 3), at(0.02, 0), at(0.04, 0)], true), [1, 3]],
    "a line, its end far off: one corner beside it, not judged": [read([at(0, 0), at(0.02, 0), at(0.02, 3)], true), "whole"],
    "a line whose ends meet, its first corner far off": [read([at(0, 3), at(0, 0), at(0.02, 0), at(0, 3)], true), "whole"],
    "two in a row far off: not judged": [read(ring(at(0, 0), at(0.02, 0), at(0.02, 3), at(0, 3.02))), "whole"],
  };
  check("8b. WHAT FAR OFF MEANS: over 111 km from both corners beside it, those two nearer each other than a tenth of that. A "
        + "true edge hundreds of kilometers long, a wedge, and an island across the 180th meridian are read whole",
        () => Object.values(rows).every(([got, want]) => same(got, want)) && K.STRAY_DEG === 1 && K.STRAY_RATIO === 0.1,
        () => J(Object.entries(rows).filter(([, [got, want]]) => !same(got, want))));

  // a shape 300 km on a side (two corners far off: not judged, 8b), among twenty others: asked more than GRID_AFTER times
  const spots = []; for (let k = 0; k < 20; k++) spots.push([k * 400, k < 10 ? (k % 4) * 300 : k * 400]);   // (the last ten inside the wide one)
  const isle = ([e, n]) => land(ringLL(SQUARE.map(([x, y]) => [x + e, y + n])));
  const WIDE = land(ringLL([[-500, -500], [-400, -500], [300000, 299000], [299000, 300000], [-500, -500]]));
  const all = [...spots.slice(0, 10).map(isle), WIDE, ...spots.slice(10).map(isle)];
  const wide = tryIt(() => {
    const ko = model(all), alone = all.map((f) => model([f]));
    const pts = []; for (let k = 0; k < 400; k++) pts.push({ e: (k * 37) % 8000 - 200, n: (k * 53) % 1500 - 200 });
    pts.push({ e: 150000, n: 150000 }, { e: 200000, n: 90000 }, ...spots.map(([e, n]) => ({ e: e + 50, n: n + 50 })));
    let wrong = 0, hits = 0, names = 0, writes = 0;
    const set = Map.prototype.set;                       // (what the filing writes: a cell is an entry of a Map)
    Map.prototype.set = function (k, v) { writes++; return set.call(this, k, v); };
    try { for (let i = 0; i < 80; i++) K.blocked(pts[i], ko, 0); } finally { Map.prototype.set = set; }
    for (let round = 0; round < 2; round++) for (const p of pts) for (const r of [0, 60, 300]) {
      const want = alone.some((m) => K.blocked(p, m, r)), got = K.blocked(p, ko, r);
      if (got !== want) wrong++;
      if (got) hits++;
      // the feature a refusal names is the first of the list, as a walk of it names
      const a = K.blockedInfo(p, ko, r), b = K.blockedInfo(p, { ...ko, polys: ko.polys.slice() }, r);
      if ((a && a.ring) !== (b && b.ring)) names++;
    }
    return { wrong, hits, names, writes, filed: K.listGridded(ko.polys), n: ko.polys.length };
  });
  check("8c. A SHAPE TOO WIDE TO FILE is in every cell's answer, and the list is filed in under 2,000 cells: 422 points at three clearances, asked "
        + "twice, answer as each shape asked alone does, and a refusal names the shape a walk of the list names (before: "
        + "\"Map maximum size exceeded\", and no model)",
        () => wide.wrong === 0 && wide.names === 0 && wide.hits > 100 && wide.filed === true && wide.n === 21 && wide.writes > 20 && wide.writes < 2000 && K.GRID_FILE_MAX === 40000,
        () => J({ wrong: wide.wrong, names: wide.names, hits: wide.hits, writes: wide.writes, filed: wide.filed, n: wide.n }));
  const shoal = tryIt(() => K.deepKeepouts(GF, [feat("depth_area", "Depth_Area", poly(ringLL([[-30000, -30000], [30000, -30000], [30000, 30000], [-30000, 30000], [-30000, -30000]])), { DRVAL1: 4.5, DRVAL2: 5.5 }),
                                               feat("sounding", "Sounding_point", { type: "MultiPoint", coordinates: [[...LLc(700, 700), 4.2], [...LLc(40000, 700), 4.2]] })],
                                         { ...OPTS, depthRange: { min: 4, max: 0 } }));
  check("8c2. ... and a shoal sounding inside margin water 60 km on a side is that water's, not a sounding of its own; one "
        + "10 km outside it is",
        () => shoal.polys.length === 1 && shoal.points.length === 1 && Math.abs(shoal.points[0].e - 40000) < 200,
        () => J({ polys: shoal.polys.length, points: shoal.points.map((p) => Math.round(p.e)) }));

  const odd = [null, land(ISLAND), "x", [1, 2], 7];
  const r1 = tryIt(() => K.readableFeatures(odd)), r2 = tryIt(() => K.readableFeatures(r1.feats));
  const oddKo = tryIt(() => model(r1.feats)), rawKo = tryIt(() => model(odd));
  check("8d. AN ENTRY OF THE LIST THAT IS NO FEATURE is one lost shape, and counted a keep-out, for nothing says what it was: a "
        + "feature with no role and no place stands where it was, the list as long as it came and read the same again; the "
        + "island beside it is kept (before: the build threw on a null, and with it went the chart)",
        () => r1.feats.length === 5 && r1.feats[1] === odd[1] && [0, 2, 3, 4].every((i) => same(r1.feats[i], { role: null, cls: null, props: {}, geometry: { type: "MultiPoint", coordinates: [] }, unread: true }))
              && odd[0] === null && same(counts(r1.damaged), [4, 4, 0, 0]) && r2.feats === r1.feats && same(counts(r2.damaged), [4, 4, 0, 0])
              && [oddKo, rawKo].every((ko) => ko.polys.length === 1 && same(counts(ko.damaged), [4, 4, 0, 4]))
              && r1.feats.every((f) => { const b = CL.featureBox(f); return b && typeof b.W === "number"; }),
        () => J({ n: tryVal(() => r1.feats.length), counts: tryVal(() => counts(oddKo.damaged)), raw: tryVal(() => counts(rawKo.damaged)) }));

  // eslint-disable-next-line no-new-func
  const whyNot = tryIt(() => new Function(grab("chartReplyWhy") + "\nreturn chartReplyWhy;")());
  const NOT = "a reply that was not a chart";
  const replies = [[{ band: "harbour", features: [] }, null], [{ band: "harbour" }, NOT], [{ band: "harbour", features: null }, NOT],
                   [{ band: "harbour", features: { length: 0 } }, NOT], [{ band: null, note: "no chart here" }, null],
                   [{ error: "ENC offline" }, null], [null, NOT], [[], NOT], ["x", NOT], [undefined, NOT]];
  // the five reads: each asks it before the features are taken
  const five = { fetchENCBbox: /if\(chartReplyWhy\(d\)\)\{ note\.why = chartReplyWhy\(d\); return null; \}[\s\S]*chartFeatures\(d\.features\)/,
                 passageEndWorld: /if\(chartReplyWhy\(d\)\) return \{error: [^\n]*\n\s*const feats = chartFeatures\(d\.features\)/,
                 punchChartOwn: /: chartReplyWhy\(d\);[\s\S]*chartFeatures\(d\.features\)/ };
  const inPage = [/bad = chartReplyWhy\(d\);\s*if\(bad\) fail = "the chart read failed \(" \+ bad \+ "\)"; else feats = chartFeatures\(d\.features\);/,
                  /chartWhy = chartReplyWhy\(d\); if\(!chartWhy\) features = chartFeatures\(d\.features\);/];
  check("8e. A REPLY THAT NAMES ITS CHART AND HAS NO LIST OF FEATURES is not a chart with nothing in it: each of the page's "
        + "five chart reads takes it as a read that failed; an empty list, a refusal in words and no chart there are not it",
        () => replies.every(([d, want]) => whyNot(d) === want) && Object.entries(five).every(([fn, re]) => re.test(grab(fn)))
              && inPage.every((re) => re.test(H)),
        () => J({ wrong: tryVal(() => replies.filter(([d, want]) => whyNot(d) !== want)), reads: Object.entries(five).filter(([fn, re]) => !re.test(grab(fn))).map(([fn]) => fn),
                  inPage: inPage.map((re) => re.test(H)) }));

  // THE COVER, DRAWN: the real drawNogo on a context that records, at 1,000 px a degree of latitude
  const PX = 100000, toScreen = (lat, lon) => ({ x: (lon + 70.71) * PX * cov, y: (43.07 - lat) * PX });
  const draw = (list) => { const rec = []; let now = null;
    const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : k === "canvas" ? { width: 800, height: 800 } : k === "createPattern" ? undefined : (...a) => {
        if (k === "beginPath") now = null; else if (k === "arc") now = a; else if (k === "fill" && now) rec.push(["fill", ...now.slice(0, 3), t.fillStyle]);
        else if (k === "stroke" && now) rec.push(["stroke", ...now.slice(0, 3), t.strokeStyle, t.lineWidth, t.dash]); else if (k === "setLineDash") t.dash = J(a[0]); },
      set: (t, k, v) => { t[k] = v; return true; } });
    CL.drawNogo(toScreen, ctx, { show: true, ready: true, features: [], enf: { land: true }, floorDr: {}, surveyDr: {}, unreadAll: [], ...(list ? { gaps: list } : {}) });
    return rec; };
  const two = tryVal(() => draw([{ lat: 43.07, lon: -70.71, r: 111.32 }, { lat: 43.08, lon: -70.71, r: 1 }]));
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  const ok = (r, y, px) => r[0][0] === "fill" && r[1][0] === "fill" && r[2][0] === "stroke" && r.every((q) => near(q[1], 0) && near(q[2], y) && near(q[3], px))
                           && r[0][4] === CL.INK.keepFill && r[1][4] === CL.INK.keepHatch && same(r[2].slice(4), [CL.INK.gapEdge, 2, "[5,3]"]);
  // eslint-disable-next-line no-new-func
  const key = tryIt(() => new Function("nogo", `const nogoDR = () => ({min: 1, max: 0}), depthRange = nogoDR, zoom = 14, currentPattern = () => null, sea = {}, airNeedM = () => 4;
    ${grab("nogoLayerKeyNow")}\nreturn nogoLayerKeyNow();`));
  const G0 = { lat: 43.07, lon: -70.71, r: 20 };
  check("8f. THE COVER IS DRAWN where it is: a circle of its own radius about its middle, filled as a keep-out is and outlined as "
        + "a gap in the seabed is, 5 px at least; nothing where there is none; and the cached layer is drawn again when a "
        + "cover comes, moves, or changes size",
        () => two.length === 6 && ok(two.slice(0, 3), 0, 100) && ok(two.slice(3), -1000, 5) && same(draw([]), []) && same(draw(null), [])
              && new Set([key({}), key({ gaps: [G0] }), key({ gaps: [{ ...G0, lat: 43.08 }] }), key({ gaps: [{ ...G0, lon: -70.7 }] }), key({ gaps: [{ ...G0, r: 30 }] })]).size === 5
              && key({}) === key({ gaps: [] }) && /gaps: nogo\.gaps \|\| \[\]\}/.test(grab("nogoDrawData")),
        () => J(two));
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
