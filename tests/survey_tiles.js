// tests/survey_tiles.js - a large survey area cut into tiles of one tank each, listed as bounded areas, and the survey
// made from a tile marked as the start of a new sortie.
//
// The operator, 2026-12-21: "Uploads for large surveys are getting blocked because waypoints exceed 20,000. For large
// surveys develop a sub-tiling function that tiles the large survey into n tiles of a size defined by ASV fuel duration
// to include transits to and from home. This should reduce waypoint size to a value that is easily managed. In the path
// planner, allow the tiles to become new bounded areas that may be prioritized and ordered for logistical needs as
// determined by the user."
//
// DRIVEN: static/js/surveytiles.js directly; then the page's own tileInputs, tileAreaAsked, tilesToList, areaLoad,
// areaAdvance, renderAreaList, commitPattern, currentPattern, surveyPattern, areaPattern and toggleSurveySortie in a
// world of their own, over the real geodesy, area-file reader and survey labels. What the world stands in for is what
// those functions only read or write: the console's state (HOME, the route limit), the fuel model, the speeds, the
// question, the banner, the notes, the session log and the POSTs to /api/areas. Then the console's own checks of a
// plan and of an area list, in Python. Upload's cut at a new sortie is driven through the page's own doUpload in
// tests/pause_resume.js 1s2-1s5.
//
// THE FUEL MODEL OF THE MODULE'S CHECKS burns (kn² / 10) L/h, so a nautical mile costs kn / 10 liters: 1 L at the
// 10 kn transit, 0.5 L at the 5 kn survey speed, 0.2 L at the 2 kn turn speed. The tank is 100 L, the reserve 20, so a
// sortie has 80 L and a tile may take 72 (the 10% in hand).
//
//   1-1d    a ring cut by a straight line (cutKeep): a square, a concave ring in two parts, a corner on the cut
//   2-2b    what one tile takes (tileNeed): lines, line length, turns, the way out and back, the fuel, the waypoints
//   3-3m    the area cut (planTiles): one tile where it fits; rows of whole lines; the fewest rows; the line direction
//           turned; the pattern's line cap; the route limit's share; columns where a row is too long; a row a whole
//           number of lines high and never of one line; out of range; too many tiles; what is not a survey to cut;
//           holes; a concave area; a corner too small for a line
//   4-4b    the sortie an Upload sends (sortieSplit)
//   5-5g    the words, each exactly
//   6-6r    the page: Tile on an area drawn makes a list of its tiles, on a listed area replaces it in the list;
//           the tiles numbered in the order they are listed, each number written on the chart in its tile's middle;
//           canceled, nothing changes; an area that fits is left; what is refused; the spacing asked for, not one
//           raised to fit the line cap; Add to plan marks a tile's survey a new sortie, and no other; the Sortie button
//   7-7c    the wiring: the button, the list's row, the survey's row, Upload's cut and the waypoint refusal's advice
//   8-8b    the console takes the sortie mark and a tile's figures, and refuses what is not one
//   9       every shipped vessel's own fuel law sizes tiles
//   13-13g  the waypoints a line brings with its turn; HOME moved since the tiles were cut; Tile again: the area kept,
//           the tiles of the cut before replaced, and ids no survey in the plan is tagged with
//
//   node tests/survey_tiles.js      # exit 0 = pass, 1 = fail   (stdlib Node; check 8 runs Python)
//
// ASV_APP points this at a SIDECAR copy of the tree (static/, asv_console.py, vessels/) for a mutation run, and
// ASV_HTML at a sidecar of the page alone.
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
const cp = require("child_process");
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const ASV_HTML = process.env.ASV_HTML || path.join(APP, "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const T = require(path.join(APP, "static", "js", "surveytiles.js"));
const F = require(path.join(APP, "static", "js", "fuel.js"));
const G = require(path.join(APP, "static", "js", "geodesy.js"));
const B = require(path.join(APP, "static", "js", "boundary_file.js"));
const SVS = require(path.join(APP, "static", "js", "surveys.js"));
const U = require(path.join(APP, "static", "js", "units.js"));

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? cond() : cond);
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
const near = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 1e-6 : tol);

// ── the module's world ──────────────────────────────────────────────────────────────────────────────────────────────
const NM = 1852;
const KNM = 0.514444 * 3600;               // the meters a knot covers in an hour, as fuel.js counts them (FUEL_KN_MS)
const M = { kind: "fuel", unit: "L", full: 100, floor: 0, reserve: 20, rateAt: (kn) => kn * kn / 10 };
const BASE = { model: M, transitKn: 10, surveyKn: 5, turnKn: 2, turnRadiusM: 30, wptsPerLine: 12, maxWpts: 20000, maxLines: 600 };
const boxEN = (e0, n0, e1, n1) => [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }];
const areaEN = (r) => Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p.e * q.n - q.e * p.n; }, 0) / 2);
const areaTS = (r) => Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p.t * q.s - q.t * p.s; }, 0) / 2);
const ext = (r, k) => [Math.min(...r.map((p) => p[k])), Math.max(...r.map((p) => p[k]))];
const fmtM = { dist: (m) => Math.round(m) + " m" };

// ── 1. cutKeep ──────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const sq = [{ t: 0, s: 0 }, { t: 10, s: 0 }, { t: 10, s: 10 }, { t: 0, s: 10 }];
  const up = T.cutKeep(sq, "s", 4, true), dn = T.cutKeep(sq, "s", 4, false);
  check("1. a square cut across s at 4: the side above is one ring of 60 m², the side below one of 40, and neither holds a "
        + "corner of the other side",
        () => up.length === 1 && dn.length === 1 && near(areaTS(up[0]), 60) && near(areaTS(dn[0]), 40)
              && up[0].every((p) => p.s >= 4 - 1e-9) && dn[0].every((p) => p.s <= 4 + 1e-9),
        () => JSON.stringify({ up: up.map(areaTS), dn: dn.map(areaTS) }));
  // a U open to the top: two prongs above s = 5, the base below
  const u = [{ t: 0, s: 0 }, { t: 30, s: 0 }, { t: 30, s: 30 }, { t: 20, s: 30 }, { t: 20, s: 10 }, { t: 10, s: 10 }, { t: 10, s: 30 }, { t: 0, s: 30 }];
  const prongs = T.cutKeep(u, "s", 20, true), base = T.cutKeep(u, "s", 20, false);
  check("1b. A CONCAVE RING GIVES A RING FOR EACH PART: a U cut across its two prongs leaves two rings of 100 m² above the "
        + "cut, each a prong, never one ring that runs along the cut to join them - and the base below is one ring",
        () => prongs.length === 2 && prongs.every((r) => near(areaTS(r), 100))
              && prongs.every((r) => { const [a, b] = ext(r, "t"); return b - a <= 10 + 1e-9; })
              && base.length === 1 && near(areaTS(base[0]), 500),
        () => JSON.stringify({ prongs: prongs.map((r) => [areaTS(r), ext(r, "t")]), base: base.map(areaTS) }));
  const onCut = T.cutKeep(sq, "t", 10, true), offCut = T.cutKeep(sq, "t", 10, false);
  const tri = [{ t: 0, s: 0 }, { t: 10, s: 5 }, { t: 0, s: 10 }];
  const triA = T.cutKeep(tri, "s", 5, true), triB = T.cutKeep(tri, "s", 5, false);
  check("1c. a corner ON the cut loses nothing: a triangle cut through its own corner is two parts of 25 m² each, and "
        + "a cut along a square's edge keeps the square whole on its side",
        () => triA.length === 1 && triB.length === 1 && near(areaTS(triA[0]), 25, 1e-4) && near(areaTS(triB[0]), 25, 1e-4)
              && offCut.length === 1 && near(areaTS(offCut[0]), 100, 1e-4) && onCut.every((r) => areaTS(r) < 1e-4),
        () => JSON.stringify({ triA: triA.map(areaTS), triB: triB.map(areaTS), on: onCut.map(areaTS), off: offCut.map(areaTS) }));
  check("1d. a ring wholly on the kept side is itself, one wholly on the other side is nothing, and along t as across s",
        () => T.cutKeep(sq, "s", -1, true)[0] === sq && T.cutKeep(sq, "s", -1, false).length === 0
              && T.cutKeep(sq, "t", 11, false)[0] === sq && near(areaTS(T.cutKeep(sq, "t", 3, false)[0]), 30));
}

// ── 2. tileNeed ─────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const ring = [{ t: NM, s: 0 }, { t: 3 * NM, s: 0 }, { t: 3 * NM, s: 1000 }, { t: NM, s: 1000 }];
  const o = { ...BASE, home: { t: 0, s: 0 }, spacingM: 100 };
  const n = T.tileNeed(ring, 2 * NM * 1000, o);
  const lineNm = 2 * NM * 1000 / 100 / KNM, turnNm = 10 * Math.PI / 2 * 100 / KNM, backNm = Math.hypot(3 * NM, 1000) / KNM;
  const outNm = NM / KNM, want = (outNm + backNm) * 1.0 + lineNm * 0.5 + turnNm * 0.2;
  check("2. WHAT A TILE TAKES: 10 lines across 1000 m at 100 m; its area over the spacing of line at the survey speed; a "
        + "half circle of the spacing a line at the turn speed; the way out to its NEAREST corner and back from its "
        + "FARTHEST at the transit speed; 12 waypoints a line - and its share is that fuel over the 80 L a sortie has",
        () => n.lines === 10 && near(n.lineM, 37040) && near(n.turnM, 10 * Math.PI / 2 * 100, 1e-6) && near(n.outM, NM)
              && near(n.backM, Math.hypot(3 * NM, 1000)) && near(n.energy, want, 1e-6) && near(n.transit, outNm + backNm, 1e-6)
              && near(n.share, want / 80, 1e-9) && near(n.transitShare, (outNm + backNm) / 80, 1e-9) && n.wpts === 120,
        () => JSON.stringify(n) + " want " + want);
  const wide = T.tileNeed(ring, 2 * NM * 1000, { ...o, turnRadiusM: 80 });
  check("2b. ... and where her turning circle is wider than the spacing a turn is a half circle of the CIRCLE (160 m across)",
        () => near(wide.turnM, 10 * Math.PI / 2 * 160, 1e-6) && wide.energy > n.energy, () => wide.turnM);
  check("2c. a tile over on fuel, on lines and on waypoints is said to be, in that order; one inside all three is not",
        () => T.tileOver({ share: 0.91, lines: 9999, wpts: 99999 }, BASE) === "fuel"
              && T.tileOver({ share: 0.90, lines: 601, wpts: 99999 }, BASE) === "lines"
              && T.tileOver({ share: 0.90, lines: 600, wpts: 10001 }, BASE) === "waypoints"
              && T.tileOver({ share: 0.90, lines: 600, wpts: 10000 }, BASE) === ""
              && T.tileOver({ share: 0.5, lines: 9999, wpts: 99999 }, { ...BASE, maxLines: 0, maxWpts: 0 }) === ""
              && T.usableEnergy(M) === 80);
}

// ── 3. planTiles ────────────────────────────────────────────────────────────────────────────────────────────────────
const SQ4 = boxEN(0, 0, 4 * NM, 4 * NM), SP = 0.1 * NM;
const P0 = { ...BASE, ring: SQ4, holes: [], home: { e: 0, n: 0 }, lineBearingDeg: 0, spacingM: SP };
{
  const small = T.planTiles({ ...P0, ring: boxEN(0, 0, 2 * NM, 2 * NM) });
  check("3. AN AREA THAT FITS ONE SORTIE IS ONE TILE, the area itself: 2 nm square at 0.1 nm is 40 nm of line, 20 L, and "
        + "nothing is cut",
        () => !small.error && small.tiles.length === 1 && small.rows === 1 && small.cols === 1 && small.whole.over === ""
              && small.tiles[0].ring.length === 4 && near(areaEN(small.tiles[0].ring), 4 * NM * NM, 1) && small.usable === 80,
        () => JSON.stringify({ n: small.tiles && small.tiles.length, share: small.whole && small.whole.share, err: small.error }));

  const r = T.planTiles(P0);
  const sumA = r.tiles.reduce((a, t) => a + t.areaM2, 0);
  check("3b. AN AREA OVER ONE TANK IS CUT IN ROWS OF WHOLE LINES: 4 nm square is 160 nm of line, 80 L, and with its turns "
        + "and the way home 109% of a sortie - cut into 2 tiles across the lines, each the area's whole length along them, "
        + "each a whole number of line spacings wide, every one inside 90%, and together the whole area",
        () => !r.error && r.whole.over === "fuel" && r.whole.share > 1 && r.tiles.length === 2 && r.rows === 2 && r.cols === 1
              && r.tiles.every((t) => t.share <= 0.9 && near(ext(t.ring, "n")[1] - ext(t.ring, "n")[0], 4 * NM, 1e-3))
              && r.tiles.every((t) => near((ext(t.ring, "e")[1] - ext(t.ring, "e")[0]) / SP, 20, 1e-6))
              && near(sumA, 16 * NM * NM, 1) && r.tiles.every((t) => t.lines === 20),
        () => JSON.stringify({ err: r.error, over: r.whole && r.whole.over, whole: r.whole && r.whole.share, rows: r.rows, cols: r.cols,
                               shares: (r.tiles || []).map((t) => +t.share.toFixed(3)), sumA }));

  const wSmall = T.wholeNeed({ ...P0, ring: boxEN(0, 0, 2 * NM, 2 * NM) }), wBig = T.wholeNeed(P0);
  const wLines = T.wholeNeed({ ...P0, model: { ...M, full: 1e6, reserve: 2e5 }, ring: boxEN(0, 0, 1500, 100), spacingM: 1 });
  check("3b2. WHAT AN AREA TAKES AS IT STANDS, WITHOUT THE CUT (wholeNeed): the very figures planTiles starts from - "
        + "nothing over for the 2 nm square, fuel for the 4 nm one, lines for 1500 of them - and nothing at all for what "
        + "is not a survey to reckon",
        () => wSmall.over === "" && JSON.stringify(wSmall) === JSON.stringify(small.whole) && wBig.over === "fuel"
              && JSON.stringify(wBig) === JSON.stringify(r.whole) && wLines.over === "lines" && wLines.lines === 1500
              && T.wholeNeed({ ...P0, model: null }) === null && T.wholeNeed({ ...P0, ring: SQ4.slice(0, 2) }) === null
              && T.wholeNeed({ ...P0, home: null }) === null,
        () => JSON.stringify({ wSmall, wBig, wLines }));

  // 12 nm across the lines: more rows, and one row fewer would not do
  const wideA = T.planTiles({ ...P0, ring: boxEN(0, 0, 12 * NM, 4 * NM) });
  const fr = T.lineFrame(0), fewer = wideA.rows - 1, hFew = Math.ceil(12 * NM / fewer / SP - 1e-9) * SP;
  const lastLo = Math.floor((12 * NM - 1e-6) / hFew) * hFew;
  const farBand = boxEN(lastLo, 0, 12 * NM, 4 * NM).map(fr.to), firstBand = boxEN(0, 0, hFew, 4 * NM).map(fr.to);
  const o3 = { ...BASE, home: fr.to({ e: 0, n: 0 }), spacingM: SP };
  const worstFew = Math.max(T.tileNeed(farBand, areaTS(farBand), o3).share, T.tileNeed(firstBand, areaTS(firstBand), o3).share);
  check("3c. THE FEWEST ROWS THAT ALL FIT: every tile of a 12 nm by 4 nm area is inside 90% of a sortie, the tiles are "
        + "the whole area - and one row fewer would put a tile over it",
        () => !wideA.error && wideA.cols === 1 && wideA.tiles.length === wideA.rows && wideA.tiles.every((t) => t.share <= 0.9)
              && near(wideA.tiles.reduce((a, t) => a + t.areaM2, 0), 48 * NM * NM, 1) && worstFew > 0.9,
        () => JSON.stringify({ rows: wideA.rows, shares: (wideA.tiles || []).map((t) => +t.share.toFixed(3)), worstFew }));

  const east = T.planTiles({ ...P0, lineBearingDeg: 90 });
  check("3d. THE ROWS FOLLOW THE LINES: with the lines run east-west the same square is cut into 2 tiles the other way, "
        + "each the area's whole width along the lines",
        () => !east.error && east.tiles.length === 2
              && east.tiles.every((t) => near(ext(t.ring, "e")[1] - ext(t.ring, "e")[0], 4 * NM, 1e-3)
                                         && near(ext(t.ring, "n")[1] - ext(t.ring, "n")[0], 2 * NM, 1e-3)),
        () => JSON.stringify((east.tiles || []).map((t) => [ext(t.ring, "e"), ext(t.ring, "n")])));

  const big = { ...M, full: 1e6, reserve: 2e5 };
  const lines = T.planTiles({ ...P0, model: big, ring: boxEN(0, 0, 1500, 100), spacingM: 1 });
  check("3e. THE PATTERN'S LINE CAP: 1500 lines at 1 m, on a tank that is no limit, is cut into 3 tiles of 500 lines - a "
        + "pattern draws 600 at most",
        () => !lines.error && lines.whole.over === "lines" && lines.whole.lines === 1500 && lines.tiles.length === 3
              && lines.tiles.every((t) => t.lines === 500),
        () => JSON.stringify({ over: lines.whole && lines.whole.over, lines: (lines.tiles || []).map((t) => t.lines), err: lines.error }));
  const wp = T.planTiles({ ...P0, model: big, ring: boxEN(0, 0, 1500, 100), spacingM: 1, maxLines: 0, wptsPerLine: 100 });
  check("3f. THE ROUTE LIMIT'S SHARE: at 100 waypoints a line a tile holds at most 100 lines - half the console's 20,000 "
        + "waypoints - so 1500 lines are 15 tiles",
        () => !wp.error && wp.whole.over === "waypoints" && wp.whole.wpts === 150000 && wp.tiles.length === 15
              && wp.tiles.every((t) => t.lines === 100 && t.wpts === 10000),
        () => JSON.stringify({ over: wp.whole && wp.whole.over, n: (wp.tiles || []).length, lines: (wp.tiles || []).map((t) => t.lines).slice(0, 3) }));

  // 4 lines, each 60 nm long: a row of 2 lines is 120 nm of line, more than a tank, so the rows are cut along the lines
  const slow = { ...BASE, transitKn: 2, surveyKn: 10 };
  const strip = T.planTiles({ ...P0, ...slow, ring: boxEN(0, 0, 400, 60 * NM), spacingM: 100 });
  check("3g. COLUMNS ONLY WHERE A ROW IS TOO LONG: 4 lines of 60 nm cannot be cut into rows that fit (a row holds 2 lines "
        + "at least), so they are cut along the lines - 5 tiles, each all 4 lines over a fifth of their length, every one "
        + "inside 90%",
        () => !strip.error && strip.cols === 5 && strip.rows === 1 && strip.tiles.length === 5 && strip.tiles.every((t) => t.share <= 0.9 && t.lines === 4)
              && strip.tiles.every((t) => near(ext(t.ring, "n")[1] - ext(t.ring, "n")[0], 12 * NM, 1e-3))
              && near(strip.tiles.reduce((a, t) => a + t.areaM2, 0), 400 * 60 * NM, 1),
        () => JSON.stringify({ err: strip.error, rows: strip.rows, cols: strip.cols, shares: (strip.tiles || []).map((t) => +t.share.toFixed(3)) }));

  // 4.05 nm across the lines is 40.5 spacings: two rows of 20.25 would double a line at the seam
  const odd = T.planTiles({ ...P0, ring: boxEN(0, 0, 4.05 * NM, 4 * NM) });
  const widths = (odd.tiles || []).map((t) => (ext(t.ring, "e")[1] - ext(t.ring, "e")[0]) / SP).sort((p, q) => q - p);
  check("3g2. A ROW IS A WHOLE NUMBER OF LINES HIGH: 40.5 spacings across are cut into a row of 21 and the 19.5 left, "
        + "never two of 20.25 - the seam lies on a line of the pattern",
        () => !odd.error && odd.tiles.length === 2 && near(widths[0], 21, 1e-6) && near(widths[1], 19.5, 1e-6),
        () => JSON.stringify({ err: odd.error, widths }));
  // 2 lines of 58 nm: a row of ONE line would fit a tank, and is no survey
  const two = T.planTiles({ ...P0, ...slow, ring: boxEN(0, 0, 200, 58 * NM), spacingM: 100 });
  check("3g3. NO ROW OF ONE LINE: 2 lines of 58 nm are cut along their length into 2 tiles of both lines, the first "
        + "filling a tank - never into 2 rows of a line each, though each would fit a tank",
        () => !two.error && two.rows === 1 && two.tiles.length === 2 && two.cut === "fill" && two.tiles.every((t) => t.lines === 2 && t.share <= 0.9 + 1e-9)
              && two.tiles[0].share > 0.89
              && T.TILING.MIN_LINES === 2,
        () => JSON.stringify({ err: two.error, rows: two.rows, cols: two.cols, lines: (two.tiles || []).map((t) => t.lines) }));

  const far = T.planTiles({ ...P0, ring: boxEN(40 * NM, 0, 44 * NM, 4 * NM) });
  check("3h. OUT OF RANGE IS SAID, NOT TILED: an area whose far corner is 44.2 nm from HOME takes 88 L there and back, "
        + "more than a tile may - the refusal carries the distance and the share",
        () => far.error && far.code === "range" && near(far.farM, Math.hypot(44, 4) * NM, 1e-3)
              && near(far.farShare, 2 * Math.hypot(44, 4) * NM / KNM / 80, 1e-9) && !far.tiles,
        () => JSON.stringify(far).slice(0, 300));
  const many = T.planTiles({ ...P0, ring: boxEN(0, 0, 6 * NM, 6 * NM), spacingM: 0.001 * NM });
  check("3i. ... and an area no cut of 200 tiles holds is refused as such, with what it takes as it stands: its lines' "
        + "and turns' fuel in sorties' worth, and the way out and back to its nearest and its farthest corner",
        () => many.error && many.code === "tiles" && many.whole.share > 200 && !many.tiles && T.TILING.MAX_TILES === 200
              && near(many.workShare, (many.whole.energy - many.whole.transit) / 80, 1e-9)
              && near(many.nearShare, 0, 1e-9) && near(many.farShare, 2 * Math.hypot(6, 6) * NM / KNM / 80, 1e-9),
        () => JSON.stringify({ code: many.code, share: many.whole && many.whole.share, work: many.workShare, near: many.nearShare, far: many.farShare }));
  const manyFar = T.planTiles({ ...P0, ring: boxEN(30 * NM, 0, 34 * NM, 4 * NM), spacingM: 0.001 * NM });
  check("3i1. ... and for an area that starts 30 nm out, the nearest corner's share is the way there AND back",
        () => manyFar.code === "tiles" && near(manyFar.nearShare, 2 * 30 * NM / KNM / 80, 1e-9)
              && near(manyFar.farShare, 2 * Math.hypot(34, 4) * NM / KNM / 80, 1e-9) && manyFar.nearShare > 0.5,
        () => JSON.stringify({ code: manyFar.code, near: manyFar.nearShare, far: manyFar.farShare }));
  // AN AREA FAR FROM HOME: 30 to 34 nm out, where the way out and back is three quarters of a sortie's fuel and a tile
  // holds little surveying. It takes more tiles than 100 and fewer than 200, and is tiled.
  const farMany = T.planTiles({ ...P0, ring: boxEN(30 * NM, 0, 34 * NM, 4 * NM), spacingM: 0.011 * NM });
  check("3i2. AN AREA THAT TAKES MORE THAN 100 TILES IS TILED, up to the 200 an area list holds: far from HOME every "
        + "sortie pays the way out and back, so the tiles are many more than the tanks its lines burn",
        () => !farMany.error && farMany.tiles.length > 100 && farMany.tiles.length <= 200 && farMany.tiles.every((t) => !t.over)
              && farMany.tiles.length > 1.5 * (farMany.whole.energy - farMany.whole.transit) / 80,
        () => JSON.stringify({ err: farMany.error, n: (farMany.tiles || []).length, share: farMany.whole && farMany.whole.share }));
  // ── THE FILL CUT: tiles that each fill a tank, larger near HOME ────────────────────────────────────────────────
  // A tank of 100 L, 80 of it a sortie's, burned at 0.5 L a mile at 10 kn. The area lies 10 to 50 nm east of HOME and
  // 12 nm north to south, its lines run north at 0.05 nm: 9,600 nm of line, 60 tanks of surveying. No even grid of
  // 200 tiles holds it, since a grid is sized by its far side, where the way out and back is 50 of a sortie's 72 L.
  {
    const FM = { kind: "fuel", unit: "L", full: 100, floor: 0, reserve: 20, rateAt: (kn) => kn / 2 };
    const FP = { ring: boxEN(10 * NM, 0, 50 * NM, 12 * NM), holes: [], home: { e: 0, n: 0 }, lineBearingDeg: 0, spacingM: 0.05 * NM, model: FM,
                 transitKn: 10, surveyKn: 10, turnKn: 10, turnRadiusM: 0, wptsPerLine: 12, maxWpts: 0, maxLines: 0 };
    const f = T.planTiles(FP), ft = f.tiles || [];
    const bands = [];
    for (const t of ft) (bands[t.row] = bands[t.row] || []).push(t);
    const wOf = (t) => (ext(t.ring, "e")[1] - ext(t.ring, "e")[0]) / NM, hOf = (t) => (ext(t.ring, "n")[1] - ext(t.ring, "n")[0]) / NM;
    const work = (f.whole.energy - f.whole.transit) / 72;
    check("3r. AN AREA FAR FROM HOME IS CUT INTO TILES THAT EACH FILL A TANK: where no even grid of 200 tiles fits, the "
          + "fill cut makes fewer than 200 - every tile inside a sortie, together the whole area, and no more than a "
          + "quarter over the tiles the surveying and each tile's own way would fill",
          () => !f.error && f.cut === "fill" && ft.length < 200 && ft.length >= Math.ceil(work) && ft.every((t) => !t.over && t.share <= 0.9 + 1e-9)
                && near(ft.reduce((a, t) => a + t.areaM2, 0), 40 * NM * 12 * NM, 1) && f.rows === bands.length
                && f.cols === Math.max(...bands.map((b) => b.length))
                && ft.length <= 1.25 * ft.reduce((a, t) => a + t.share, 0) / 0.9,
          () => JSON.stringify({ err: f.error, cut: f.cut, n: ft.length, rows: f.rows, cols: f.cols, work }));
    check("3r2. EVERY TILE BUT A BAND'S LAST BURNS WHAT A SORTIE MAY: 89% to 90% of it, the way out and back included",
          () => bands.length > 10 && bands.every((b) => b.slice(0, -1).every((t) => t.share > 0.89 && t.share <= 0.9 + 1e-9))
                && bands.filter((b) => b.length > 2).length === bands.length,
          () => JSON.stringify(bands.map((b) => b.map((t) => +t.share.toFixed(3))).slice(0, 3)));
    const wide = bands.map((b) => wOf(b[0]));
    check("3r3. LARGER NEAR HOME: a band is a whole number of lines across, the band nearest HOME is the widest, and "
          + "each one on is no wider, to the last two, which share what is left; along a band the tile nearest HOME is "
          + "the longest of the full ones",
          () => wide.every((w) => near(w / 0.05, Math.round(w / 0.05), 1e-6)) && wide[0] > 1.4 * wide[wide.length - 3]
                && wide.slice(0, -2).every((w, i) => i === 0 || w <= wide[i - 1] + 1e-9)
                && bands.every((b) => b.slice(0, -1).every((t, i) => i === 0 || hOf(t) <= hOf(b[i - 1]) + 0.02)),
          () => JSON.stringify(wide.map((w) => +w.toFixed(2))));
    const full = bands.slice(0, -2).flatMap((b) => b.slice(0, -1));
    check("3r4. AS SQUARE AS THE TANK ALLOWS: every full tile, the last two bands apart, is within 12% of square",
          () => full.length > 80 && full.every((t) => Math.abs(hOf(t) / wOf(t) - 1) < 0.12),
          () => JSON.stringify(full.map((t) => +(hOf(t) / wOf(t)).toFixed(2)).sort().filter((v, i, a) => i === 0 || i === a.length - 1)));
    // the square's side at 20 nm: 72 L less 20 L of way leaves 52 L for L * L / 0.05 nm of line and L / 0.05 turns
    const L = T.squareSideM({ ...FP, home: { t: 0, s: 0 } }, 20 * NM) / NM;
    check("3r5. THE SQUARE THAT FILLS A TANK: at 20 nm from HOME its lines and turns burn exactly what the way there and "
          + "back leaves of a sortie's fuel; at 80 nm, where the way alone takes it, there is none; nearer HOME it is larger",
          () => near(L * L / 0.05 * 0.5 + L / 0.05 * Math.PI / 2 * 0.05 * 0.5, 52, 1e-3)
                && T.squareSideM({ ...FP, home: { t: 0, s: 0 } }, 80 * NM) === 0
                && T.squareSideM({ ...FP, home: { t: 0, s: 0 } }, 5 * NM) > L * NM,
          () => L);
    // HOME in the middle of the area's south side: the bands are sized at each one's own distance still
    const near0 = T.planTiles({ ...FP, ring: boxEN(0, 0, 12 * NM, 12 * NM), spacingM: 0.1 * NM });
    const even = T.planTiles({ ...P0 });
    check("3r6. OF TWO CUTS OF AS MANY TILES THE SQUARER IS TAKEN: the 4 nm square near HOME is still two even tiles of "
          + "whole lines (a full one and a strip of its leavings would be no fewer), and a larger area near HOME is filled",
          () => even.cut === "grid" && even.tiles.length === 2 && near0.cut === "fill" && near0.tiles.every((t) => !t.over),
          () => JSON.stringify({ even: even.cut, near0: near0.cut, n: (near0.tiles || []).length }));
    // a concave area: an L, whose band past the corner holds two parts, each a tile of its own that fits
    const ell = [{ e: 10 * NM, n: 0 }, { e: 30 * NM, n: 0 }, { e: 30 * NM, n: 3 * NM }, { e: 14 * NM, n: 3 * NM }, { e: 14 * NM, n: 9 * NM },
                 { e: 30 * NM, n: 9 * NM }, { e: 30 * NM, n: 12 * NM }, { e: 10 * NM, n: 12 * NM }];
    const el = T.planTiles({ ...FP, ring: ell });
    const say = T.tilePlanSay(f, FM, { what: "The survey area", spacingM: 92.6, into: "make a list of their own", lose: "", maxLines: 0, maxWpts: 0 },
                              { dist: (m) => Math.round(m) + " m" });
    check("3r8. THE QUESTION SAYS HOW THE FILL CUT LIES: bands of whole lines, larger near HOME, cut into tiles that fill a tank",
          () => say.indexOf("Cut into " + ft.length + " tiles (" + f.rows + " bands of whole lines, larger near HOME, each band cut along the lines "
                            + "into tiles that fill a tank), each takes ") > 0
                && T.tilePlanSay(T.planTiles({ ...P0 }), M, { what: "x", spacingM: SP, into: "y", lose: "" }, { dist: (m) => Math.round(m) + " m" })
                     .indexOf("Cut into 2 tiles (2 rows of whole lines), each takes ") > 0,
          () => say.slice(0, 400));
    const n2 = wide.length;
    check("3r9. THE LAST TWO BANDS SHARE WHAT IS LEFT: neither is a strip - they are within a line of each other",
          () => Math.abs(wide[n2 - 1] - wide[n2 - 2]) <= 0.05 + 1e-6 && wide[n2 - 1] > 0.5 * wide[n2 - 3],
          () => JSON.stringify(wide.slice(-3)));
    const capped = T.planTiles({ ...FP, maxLines: 20 });
    check("3r10. A BAND KEEPS UNDER THE PATTERN'S LINE CAP: with 20 lines a pattern, no band is more than 20 lines across "
          + "though a tank would fill 48, and the area is filled still",
          () => !capped.error && capped.cut === "fill" && capped.tiles.every((x) => x.lines <= 20 && !x.over)
                && capped.tiles.some((x) => x.lines === 20),
          () => JSON.stringify({ err: capped.error, cut: capped.cut, lines: (capped.tiles || []).map((x) => x.lines).slice(0, 6) }));
    const tooMany = T.planTiles({ ...FP, spacingM: 0.02 * NM });
    check("3r11. THE FILL CUT KEEPS TO 200 TILES TOO: at 0.02 nm the same area is 150 tanks of surveying, and is refused",
          () => tooMany.error && tooMany.code === "tiles" && !tooMany.tiles && tooMany.workShare > 150,
          () => JSON.stringify({ err: tooMany.error, n: (tooMany.tiles || []).length, work: tooMany.workShare }));
    check("3r7. A CONCAVE AREA IS FILLED TOO: a C whose arms a band crosses apart gives a tile for each arm, every one "
          + "inside a sortie, and together the whole area",
          () => !el.error && el.cut === "fill" && el.tiles.every((t) => !t.over)
                && near(el.tiles.reduce((a, t) => a + t.areaM2, 0), (20 * 12 - 16 * 6) * NM * NM, 1),
          () => JSON.stringify({ err: el.error, cut: el.cut, n: (el.tiles || []).length }));
  }

  const bad = [
    T.planTiles({ ...P0, model: null }), T.planTiles({ ...P0, model: { ...M, reserve: 100 } }),
    T.planTiles({ ...P0, ring: SQ4.slice(0, 2) }), T.planTiles({ ...P0, ring: [{ e: 0, n: 0 }, { e: NaN, n: 1 }, { e: 1, n: 1 }] }),
    T.planTiles({ ...P0, spacingM: 0 }), T.planTiles({ ...P0, lineBearingDeg: NaN }), T.planTiles({ ...P0, home: null }),
    T.planTiles({ ...P0, surveyKn: 0 }), T.planTiles({ ...P0, ring: [{ e: 0, n: 0 }, { e: 1, n: 1 }, { e: 2, n: 2 }] }),
  ];
  check("3j. WHAT IS NOT A SURVEY TO CUT is refused in words and never cut: no fuel model or no usable fuel, no closed "
        + "area, a corner that is not a number, no spacing, no direction, no HOME, a speed not set, an area of no water",
        () => bad.every((b) => b.code === "input" && typeof b.error === "string" && b.error.length > 10 && !b.tiles),
        () => JSON.stringify(bad.map((b) => b.error)));

  // a hole of 1 nm square in the far row, and one across the seam
  const hole = boxEN(2.5 * NM, 1 * NM, 3.5 * NM, 2 * NM), seam = boxEN(1.5 * NM, 1 * NM, 2.5 * NM, 2 * NM);
  const h1 = T.planTiles({ ...P0, holes: [hole] }), h2 = T.planTiles({ ...P0, holes: [seam] });
  const byE = (r) => (r.tiles || []).slice().sort((a, b) => ext(a.ring, "e")[0] - ext(b.ring, "e")[0]);
  check("3k. A HOLE IS NO WATER TO SURVEY: its area is taken off the tile it lies in (7 nm² of the far tile's 8, 70 nm of "
        + "line) and the tile names it; a hole across the seam is taken off both tiles, half each, and both name it",
        () => near(h1.whole.areaM2, 15 * NM * NM, 1) && byE(h1).length === 2
              && near(byE(h1)[0].areaM2, 8 * NM * NM, 1) && near(byE(h1)[1].areaM2, 7 * NM * NM, 1) && near(byE(h1)[1].lineM, 70 * NM, 1e-3)
              && JSON.stringify(byE(h1).map((t) => t.holes)) === "[[],[0]]"
              && near(byE(h2)[0].areaM2, 7.5 * NM * NM, 1) && near(byE(h2)[1].areaM2, 7.5 * NM * NM, 1)
              && JSON.stringify(byE(h2).map((t) => t.holes)) === "[[0],[0]]",
        () => JSON.stringify({ h1: byE(h1).map((t) => [t.areaM2 / NM / NM, t.holes]), h2: byE(h2).map((t) => [t.areaM2 / NM / NM, t.holes]) }));

  // a U, lines east-west, where a pattern draws 20 lines at most: two rows, and the row across its two prongs is two tiles
  const U6 = [{ e: 0, n: 0 }, { e: 6 * NM, n: 0 }, { e: 6 * NM, n: 4 * NM }, { e: 4 * NM, n: 4 * NM }, { e: 4 * NM, n: NM },
              { e: 2 * NM, n: NM }, { e: 2 * NM, n: 4 * NM }, { e: 0, n: 4 * NM }];
  const u = T.planTiles({ ...P0, ring: U6, lineBearingDeg: 90, maxLines: 20 });
  const prongs = (u.tiles || []).filter((t) => ext(t.ring, "n")[0] >= 2 * NM - 1);
  check("3l. A CONCAVE AREA: a U cut in 2 rows is 3 tiles - the row across its two prongs is a tile a prong, each 4 nm² and "
        + "2 nm wide, never one tile spanning the gap between them - and the tiles are the whole 18 nm²",
        () => !u.error && u.rows === 2 && u.tiles.length === 3 && prongs.length === 2
              && prongs.every((t) => near(t.areaM2, 4 * NM * NM, 1) && near(ext(t.ring, "e")[1] - ext(t.ring, "e")[0], 2 * NM, 1e-3))
              && near(u.tiles.reduce((a, t) => a + t.areaM2, 0), 18 * NM * NM, 1) && u.tiles.every((t) => t.share <= 0.9),
        () => JSON.stringify({ err: u.error, rows: u.rows, n: (u.tiles || []).length, a: (u.tiles || []).map((t) => +(t.areaM2 / NM / NM).toFixed(3)) }));

  // the same with its right prong a stub of 20 m by 100 m: no line fits it
  const E = 4 * NM, hh = 2 * NM;
  const stub = [{ e: 0, n: 0 }, { e: E, n: 0 }, { e: E, n: hh + 100 }, { e: E - 20, n: hh + 100 }, { e: E - 20, n: hh },
                { e: 3 * NM, n: hh }, { e: 3 * NM, n: 2 * hh }, { e: 0, n: 2 * hh }];
  const s = T.planTiles({ ...P0, ring: stub, lineBearingDeg: 90, maxLines: 20 });
  check("3m. A CORNER TOO SMALL FOR A LINE IS LEFT OUT AND COUNTED: a stub of 2,000 m², under one line spacing squared, is "
        + "no tile - the plan says one was left out and how much water it was",
        () => !s.error && s.tiles.length === 2 && s.sliver.n === 1 && near(s.sliver.m2, 2000, 1)
              && near(s.tiles.reduce((a, t) => a + t.areaM2, 0), 14 * NM * NM, 1),
        () => JSON.stringify({ err: s.error, n: (s.tiles || []).length, sliver: s.sliver }));
}

// ── 3n-3p. rectangles, and a bearing carried between two planes ─────────────────────────────────────────────────────
{
  // EVERY TILE IS A RECTANGLE IN THE LINES' FRAME: an edge of a tile is a piece of the area's own boundary, or it runs
  // along the lines, or square to them. The operator, 2026-12-23: "The previous design was correct in how it generated
  // tiles as rectangular bounded areas (barring the edge along the curved boundary)."
  const onRing = (ring, p) => ring.some((a, i) => {
    const b = ring[(i + 1) % ring.length], de = b.e - a.e, dn = b.n - a.n, L2 = de * de + dn * dn;
    const f = Math.max(0, Math.min(1, ((p.e - a.e) * de + (p.n - a.n) * dn) / L2));
    return Math.hypot(p.e - a.e - f * de, p.n - a.n - f * dn) < 0.01;
  });
  const slow = { ...BASE, transitKn: 2, surveyKn: 10 };
  const cases = [];
  for (const [ring, more] of [[SQ4, {}], [boxEN(0, 0, 12 * NM, 4 * NM), {}], [boxEN(0, 0, 3 * NM, 60 * NM), { ...slow, spacingM: 1000 }]])
    for (const brg of [0, 30, 75, 120]) {
      const p = T.planTiles({ ...P0, ...more, ring, lineBearingDeg: brg }), rad = brg * Math.PI / 180;
      let along = 0, square = 0, skew = 0;
      for (const t of p.tiles || []) t.ring.forEach((a, i) => {
        const b = t.ring[(i + 1) % t.ring.length], de = b.e - a.e, dn = b.n - a.n;
        if (Math.hypot(de, dn) < 0.01 || onRing(ring, { e: (a.e + b.e) / 2, n: (a.n + b.n) / 2 })) return;
        const acrossM = Math.abs(de * Math.cos(rad) - dn * Math.sin(rad)), alongM = Math.abs(de * Math.sin(rad) + dn * Math.cos(rad));
        if (acrossM < 0.01) along++; else if (alongM < 0.01) square++; else skew++;
      });
      cases.push({ brg, n: (p.tiles || []).length, cols: p.cols, along, square, skew, err: p.error || "",
                   a: (p.tiles || []).reduce((s, t) => s + t.areaM2, 0) / areaEN(ring) });
    }
  check("3n. EVERY TILE IS A RECTANGLE IN THE LINES' FRAME: a square, a 12 nm by 4 nm box and a 3 nm by 60 nm strip, their "
        + "lines at 000, 030, 075 and 120, are each cut into tiles that are together the whole area, and every edge of a "
        + "tile that is not the area's own boundary runs along the lines or square to them - never askew - and a cut "
        + "into columns has edges square to the lines",
        () => cases.length === 12 && cases.every((q) => !q.err && q.n >= 2 && q.skew === 0 && q.along + q.square >= 2 * (q.n - 1) / 2 && near(q.a, 1, 1e-6))
              && cases.some((q) => q.cols > 1 && q.square > 0),
        () => JSON.stringify(cases));

  const r = Math.PI / 180, want45 = Math.atan2(Math.sin(45 * r) * Math.cos(42.5 * r) / Math.cos(42 * r), Math.cos(45 * r)) / r;
  const b45 = T.bearingAtLat(45, 42, 42.5);
  // the same line both ways: a step of one unit along the bearing in the plane about 42, read in the plane about 42.5
  const dLon = Math.sin(45 * r) / Math.cos(42 * r), dLat = Math.cos(45 * r);
  const inOther = Math.atan2(dLon * Math.cos(42.5 * r), dLat) / r;
  check("3o. A LINE'S BEARING IN A PLANE ABOUT ANOTHER LATITUDE: 045 in the plane about 42 N is the same line on the chart "
        + "as 044.77 in the plane about 42.5 N; north-south and east-west lines read the same in both; the same latitude "
        + "changes nothing; there and back is where it began; and what is not a bearing or a latitude is handed back",
        () => near(b45, want45, 1e-12) && near(b45, inOther, 1e-12) && b45 < 44.8 && b45 > 44.7
              && near(T.bearingAtLat(0, 42, 44), 0, 1e-12) && near(T.bearingAtLat(90, 42, 44), 90, 1e-12)
              && near(T.bearingAtLat(180, 42, 44), 180, 1e-9) && near(T.bearingAtLat(270, 42, 44), 270, 1e-9)
              && near(T.bearingAtLat(123.4, 42, 42), 123.4, 1e-9) && near(T.bearingAtLat(T.bearingAtLat(200, 10, 60), 60, 10), 200, 1e-9)
              && T.bearingAtLat(300, 42, 42.5) > 300 && Number.isNaN(T.bearingAtLat(NaN, 1, 2)) && T.bearingAtLat(45, 90, 42) === 45,
        () => JSON.stringify({ b45, want45, inOther, b300: T.bearingAtLat(300, 42, 42.5) }));
  check("3p. THE DIRECTION A TILE'S ROW CARRIES: its bearing and the latitude it is true at - nothing for a row with no "
        + "tile, a tile with no direction, one that is not a number, or a latitude at a pole",
        () => JSON.stringify(T.tileDirOf({ tile: { dir: 95, dir_lat: 42.5 } })) === '{"dir":95,"lat":42.5}'
              && JSON.stringify(T.tileDirOf({ tile: { dir: 0, dir_lat: 0 } })) === '{"dir":0,"lat":0}'
              && T.tileDirOf({ tile: { dir: 95 } }) === null && T.tileDirOf({ tile: { dir: "95", dir_lat: 42 } }) === null
              && T.tileDirOf({ tile: { dir: 95, dir_lat: 90 } }) === null && T.tileDirOf({}) === null && T.tileDirOf(null) === null);
}

// ── 4. sortieSplit ──────────────────────────────────────────────────────────────────────────────────────────────────
{
  const w = [{ lat: 1, sv: "S1" }, { lat: 2, sv: "S1" }, { lat: 3 }, { lat: 4, sv: "S2" }, { lat: 5, sv: "S2" }, { lat: 6, sv: "S3" }];
  const sv = (marks) => ["S1", "S2", "S3"].map((id) => ({ id, ...(marks.includes(id) ? { sortie: true } : {}) }));
  const a = T.sortieSplit(w, sv(["S2", "S3"])), b = T.sortieSplit(w.slice(3), sv(["S2", "S3"])), c = T.sortieSplit(w, sv(["S1", "S3"]));
  check("4. AN UPLOAD ENDS BEFORE A NEW SORTIE: the waypoints are cut before the first waypoint of the first marked "
        + "survey they enter - the free waypoint before it goes with what is sent; a part that STARTS with a marked "
        + "survey flies it, and is cut at the next; the survey that waits is named",
        () => a.cut === 3 && a.next === "S2" && a.part.length === 3 && a.part[2].lat === 3
              && b.cut === 2 && b.next === "S3" && b.part.map((p) => p.lat).join() === "4,5"
              && c.cut === 5 && c.next === "S3",
        () => JSON.stringify({ a, b, c }));
  check("4b. ... and nothing is cut where no survey is marked, where only the first is, for a mark that is not `true`, "
        + "or for no waypoints",
        () => T.sortieSplit(w, sv([])) === null && T.sortieSplit(w, sv(["S1"])) === null
              && T.sortieSplit(w, [{ id: "S2", sortie: "yes" }, { id: "S3", sortie: 1 }]) === null
              && T.sortieSplit([], sv(["S2"])) === null && T.sortieSplit(null, null) === null);
}

// ── 5. the words ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const plan = { tiles: [{ share: 0.604 }, { share: 0.874 }], rows: 2, cols: 1, sliver: { n: 0, m2: 0 },
                 whole: { over: "fuel", share: 1.086, lineM: 296320, outM: 0, wpts: 480, lines: 40 } };
  const say = T.tilePlanSay(plan, M, { what: "\"T01\"", spacingM: 185.2, maxLines: 600, maxWpts: 20000,
                                       into: "replace it in the area list, where it stood", lose: "" }, fmtM);
  check("5. the question, word for word: what the area takes as it stands, the cut, what each tile takes, the reserve "
        + "and the margin, that it is an estimate, where the tiles go and what they become",
        () => say === "\"T01\" as it stands takes about 1.1 tanks: 296320 m of line at 185 m spacing, HOME 0 m away at its nearest. "
              + "Cut into 2 tiles (2 rows of whole lines), each takes 60% to 87% of what one tank gives a sortie, the way out from HOME "
              + "and back included: the 20% reserve is kept on arrival and 10% more is left in hand. An estimate in still water: "
              + "Punch Out makes each plan, and the preflight at Start checks it. The tiles replace it in the area list, where it stood, "
              + "in the shortest run from HOME, and the Tiles card opens: it makes each tile's plan and sends them one at a time, each a "
              + "sortie of its own.",
        () => say);
  const plan2 = { tiles: [{ share: 0.5 }, { share: 0.5 }], rows: 1, cols: 3, sliver: { n: 1, m2: 2000.4 },
                  whole: { over: "lines", share: 0.2, lineM: 1000, outM: 250, wpts: 99, lines: 1500 } };
  const say2 = T.tilePlanSay(plan2, { kind: "battery", full: 29, floor: 21, reserve: 2.4 }, { what: "The survey area", spacingM: 1, maxLines: 600, maxWpts: 20000,
                                                           into: "make a list of their own", lose: "the pattern's Punch Out" }, fmtM);
  check("5b. ... for an area over the line cap, on a battery hull, cut along the lines too, with a corner left out and a "
        + "punch that the first tile discards - and the reserve is the one the hull's model carries, 30% here",
        () => say2 === "The survey area as it stands takes 1500 lines, more than the 600 a pattern draws: 1000 m of line at 1 m spacing, "
              + "HOME 250 m away at its nearest. Cut into 2 tiles (1 row of whole lines, each in up to 3 along the lines), each takes "
              + "50% of what one charge gives a sortie, the way out from HOME and back included: the 30% reserve is kept on arrival and "
              + "10% more is left in hand. 1 corner of the area too small to hold a line (2,000 m² together) is left out. An estimate "
              + "in still water: Punch Out makes each plan, and the preflight at Start checks it. The tiles make a list of their "
              + "own, in the shortest run from HOME, and the Tiles card opens: it makes each tile's plan and sends them one at "
              + "a time, each a sortie of its own. On the card, the pattern's Punch Out is DISCARDED for the first tile.",
        () => say2);
  const say3 = T.tilePlanSay({ ...plan2, sliver: { n: 2, m2: 10 }, whole: { ...plan2.whole, over: "waypoints", wpts: 30000 } }, M,
                             { what: "It", spacingM: 1, maxLines: 600, maxWpts: 20000, into: "go", lose: "" }, fmtM);
  check("5c. ... and over the route limit's share, with two corners left out",
        () => say3.startsWith("It as it stands takes about 30,000 waypoints, more than a tile's share of the 20,000 the console takes: ")
              && say3.includes(" 2 corners of the area too small to hold a line (10 m² together) are left out. "),
        () => say3);
  // what a tile is sized to come home with, and the sentences where the reserve has changed since the cut (2026-12-28)
  const rs = [T.tilesReserveSay("over", 20, 35, true, "tank"), T.tilesReserveSay("under", 35, 20, false, "charge")];
  const kept = (r) => ({ ...M, reserve: r }), tl = (share, pct) => ({ share, ...(pct == null ? {} : { reserve_pct: pct }) });
  check("5e2. THE RTH RESERVE: a tile is sized to come home with the reserve and the margin (28% at 20%, 41.5% at 35%), its share is "
        + "restated for the reserve of now, and the tiles are sized for another one where a tile takes more than may be spent, "
        + "or all of them less than they could; no model, no tiles, a model with no span and tiles cut with the reserve of now say nothing",
        () => Math.abs(T.tileHomePct(kept(20)) - 28) < 1e-9 && Math.abs(T.tileHomePct(kept(35)) - 41.5) < 1e-9
              && Math.abs(T.tileShareNow(tl(0.65, 20), kept(35)) - 0.8) < 1e-9 && Math.abs(T.tileShareNow(tl(0.65), kept(20)) - 0.65) < 1e-9
              && T.tileReservePct(tl(1, 0)) === 0 && T.tileReservePct(tl(1, 100)) === 20 && T.tileReservePct(tl(1, "35")) === 20 && T.tileReservePct(null) === 20
              && JSON.stringify([T.tilesReserve([tl(0.8), tl(0.2, 25)], kept(35)), T.tilesReserve([tl(0.8, 35), tl(0.7, 30)], kept(20)), T.tilesReserve([tl(0.3)], kept(35)),
                                 T.tilesReserve([tl(0.8)], kept(20)), T.tilesReserve([], kept(35)), T.tilesReserve([tl(0.8)], null), T.tilesReserve([tl(0.8)], { kind: "fuel" }), T.tilesReserve([tl(0.95)], kept(20))])
                 === JSON.stringify([{ kind: "over", was: 20 }, { kind: "under", was: 30 }, null, null, null, null, null, null])
              && T.tileShareNow(tl(0.8), { kind: "fuel" }) === 0.8,
        () => JSON.stringify([T.tileHomePct(kept(35)), T.tilesReserve([tl(0.8), tl(0.2, 25)], kept(35)), T.tilesReserve([tl(0.8, 35), tl(0.7, 30)], kept(20))]));
  check("5e3. ... in words",
        () => rs[0] === "⚠ The RTH reserve is 35% and these tiles were sized with 20%: a tile may now take more than she has to spend, and she would "
                        + "turn for home before its end. Tile again cuts the area afresh with 35% kept."
              && rs[1] === "These tiles were sized with 35% kept on arrival home, and the RTH reserve is 20% now: they still fit, with more of each "
                           + "charge left unspent. Clear tiles, put the whole area on the Survey tab's card again, and press Tile.",
        () => rs.join(" | "));
  const none = T.tileNoneSay({ whole: { lineM: 74080, share: 0.31, wpts: 480 } }, M, "\"T02\"", fmtM);
  check("5d. an area that fits is said to, and that it was not tiled",
        () => none === "\"T02\" fits one sortie as it stands: 74080 m of line and the way out from HOME and back take 31% of what one "
              + "tank gives a sortie, about 480 waypoints. It was not tiled.", () => none);
  const rr = T.tileRefusedSay({ code: "range", farM: 81858, farShare: 1.105 }, M, "\"T01\"", fmtM);
  const rt = T.tileRefusedSay({ code: "tiles", whole: { share: 312.4 }, workShare: 22.7, nearShare: 0.314, farShare: 0.538 },
                              { kind: "battery" }, "The survey area", fmtM);
  const ri = T.tileRefusedSay({ code: "input", error: "there is no HOME to size the transits from" }, M, "x", fmtM);
  check("5e. the refusals, word for word: out of range, too many tiles, nothing to size from",
        () => rr === "NOT TILED: \"T01\" reaches 81858 m from HOME, and the way there and back alone takes 111% of what one tank gives a "
              + "sortie, more than the 90% a tile may take. Set a HOME nearer the area, or survey its far side from another port."
              && rt === "NOT TILED: The survey area takes more than 200 sorties from this HOME. Its lines and turns burn about 23 charges, "
              + "and on every sortie the way out and back takes 31% to 54% of what one charge gives. Widen the line spacing, set a HOME "
              + "nearer the area, or cut the area into parts and tile each."
              && ri === "NOT TILED: there is no HOME to size the transits from.",
        () => [rr, rt, ri].join(" | "));
  const nd = { share: 2.31, lines: 1500, wpts: 30000 };
  check("5e2. the Tiles card's sentence for an area that needs tiling, word for word: over a tank, over a charge, over "
        + "the line cap and over the route limit's share",
        () => T.tileNeededSay({ ...nd, over: "fuel" }, M, { maxLines: 600, maxWpts: 20000 })
                === "The survey area on the Survey tab's card is too large for one sortie: as it stands it takes about 2.3 tanks. "
                  + "Tile cuts it into tiles of one tank each, and they are listed here."
              && T.tileNeededSay({ ...nd, over: "fuel" }, { kind: "battery" }, { maxLines: 600, maxWpts: 20000 })
                === "The survey area on the Survey tab's card is too large for one sortie: as it stands it takes about 2.3 charges. "
                  + "Tile cuts it into tiles of one charge each, and they are listed here."
              && T.tileNeededSay({ ...nd, over: "lines" }, M, { maxLines: 600, maxWpts: 20000 })
                === "The survey area on the Survey tab's card is too large for one sortie: as it stands it takes 1500 lines, more than the "
                  + "600 a pattern draws. Tile cuts it into tiles of one tank each, and they are listed here."
              && T.tileNeededSay({ ...nd, over: "waypoints" }, M, { maxLines: 600, maxWpts: 20000 })
                === "The survey area on the Survey tab's card is too large for one sortie: as it stands it takes about 30,000 waypoints, "
                  + "more than a tile's share of the 20,000 the console takes. Tile cuts it into tiles of one tank each, and they are listed here.",
        () => T.tileNeededSay({ ...nd, over: "fuel" }, M, { maxLines: 600, maxWpts: 20000 }));
  const row = T.tileRowSay({ k: 3, of: 8, line_m: 91234, share: 0.714, kind: "fuel" }, null, fmtM);
  const done = T.tiledSay("\"T01\"", 8, "T01 tile 3"), done0 = T.tiledSay("The survey area", 2, "");
  check("5f. a tile's row, the banner once tiled, and a tile's name: its area's and its own number",
        () => row === "tile 3 of 8: about 91234 m of line, 71% of what one tank gives a sortie with its way out and back"
              && done === "\"T01\" TILED: 8 tiles, numbered in the shortest run from HOME. THE TILES CARD lists them and gives the next step: "
              + "Plan all tiles makes each one's plan, then Upload and Start send them one at a time, with her home to refuel between. "
              + "\"T01 tile 3\" is on the Survey tab's card, at the same line spacing and direction."
              && done0.endsWith(" Nothing is on the Survey tab's card yet.")
              && T.tileName("Wilkinson Basin", 4) === "Wilkinson Basin tile 4" && T.tileName("", 4) === "tile 4"
              && T.tileName("x".repeat(200), 12).length === 120 && T.tileName("x".repeat(200), 12).endsWith("x tile 12"),
        () => [row, done, T.tileName("x".repeat(200), 12).length].join(" | "));
  const u1 = T.sortieUploadedSay("S1 T01 tile 1", "S2 T01 tile 2", 1840, "rth"), u2 = T.sortieUploadedSay("", "S2", 3, null);
  check("5g. Upload's banner at a new sortie, with End of plan RTH and without; and the Sortie button's two notes",
        () => u1 === "UPLOADED ONE SORTIE (1840 waypoints), as far as the end of S1 T01 tile 1: S2 T01 tile 2 starts a NEW SORTIE and is "
              + "NOT aboard. End of plan RTH brings her home from the end of this one. Once she is home and refueled, press Upload from "
              + "on S2 T01 tile 2's row."
              && u2 === "UPLOADED ONE SORTIE (3 waypoints): S2 starts a NEW SORTIE and is NOT aboard. ⚠ End of plan is NONE: nothing "
              + "brings her home from the end of this one - set End of plan to RTH before Start, or press RTH then. Once she is home and "
              + "refueled, press Upload from on S2's row."
              && T.sortieToggleSay("S2", true) === "S2 starts a NEW SORTIE: Upload sends the plan only as far as the survey before it, and "
              + "its row's Upload from sends it once she is home and refueled."
              && T.sortieToggleSay("S2", false) === "S2 no longer starts a new sortie: Upload sends it with what comes before it.",
        () => [u1, u2].join(" | "));
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// ── 4c-4e. the next survey not surveyed, and the words for a cut before ──────────────────────────────
{
  const sv = (marks) => ["S1", "S2", "S3", "S4"].map((id) => ({ id, ...(marks.includes(id) ? { sortie: true } : {}) }));
  const done = (...ids) => (id) => ids.includes(id);
  const all = ["S1", "S2", "S3", "S4"];
  check("4c. THE COMMAND BAR'S UPLOAD STARTS AT THE FIRST SURVEY NOT SURVEYED, in a plan flown one sortie at a time: "
        + "the surveyed ones before it are counted, and one surveyed after it does not move it",
        () => same(T.sortieNext(sv(all), done("S1")), { from: "S2", skipped: 1 })
              && same(T.sortieNext(sv(all), done("S1", "S2", "S3")), { from: "S4", skipped: 3 })
              && same(T.sortieNext(sv(all), done("S1", "S3")), { from: "S2", skipped: 1 })
              && same(T.sortieNext(sv(["S3"]), done("S1", "S2")), { from: "S3", skipped: 2 }),
        () => JSON.stringify([T.sortieNext(sv(all), done("S1")), T.sortieNext(sv(all), done("S1", "S3"))]));
  check("4d. ... and it starts at the plan's start, as it always did, where the first is not surveyed, where every one "
        + "is, where no survey is marked a sortie (a mark that is not `true` is none), and for no surveys",
        () => T.sortieNext(sv(all), done()) === null && T.sortieNext(sv(all), done("S2", "S3")) === null
              && T.sortieNext(sv(all), done(...all)) === null && T.sortieNext(sv([]), done("S1")) === null
              && T.sortieNext([{ id: "S1" }, { id: "S2", sortie: 1 }], done("S1")) === null
              && T.sortieNext([], done()) === null && T.sortieNext(null, done()) === null);
  check("4e. THE WORDS, each exactly: the note as Upload starts past surveyed surveys, and the question about the "
        + "surveys of a cut before",
        () => T.sortieSkippedSay("S2 Ledge", 1) === "Upload starts at S2 Ledge: the survey before it is surveyed already. Upload from, on a survey's row, sends any other."
              && T.sortieSkippedSay("S4", 3) === "Upload starts at S4: the 3 surveys before it are surveyed already. Upload from, on a survey's row, sends any other."
              && T.oldCutAsk([], []) === ""
              && T.oldCutAsk(["S1"], []) === "The cut before left 1 survey in the plan, over the same water as the new tiles. "
                 + "1 was never flown (S1): REMOVE it from the plan? Left in, that water is planned twice. "
              && T.oldCutAsk(["S1", "S2"], ["S3"]) === "The cut before left 3 surveys in the plan, over the same water as the new tiles. "
                 + "2 were never flown (S1, S2): REMOVE them from the plan? Left in, that water is planned twice. "
                 + "1 was flown in whole or in part (S3) and stays: delete it on the survey table if the new tiles are to cover that water again."
              && T.oldCutAsk([], ["S3", "S4"]) === "The cut before left 2 surveys in the plan, over the same water as the new tiles. "
                 + "2 were flown in whole or in part (S3, S4) and stay: delete them on the survey table if the new tiles are to cover that water again."
              && T.oldCutAsk(Array.from({ length: 10 }, (_, i) => "S" + (i + 1)), []).includes("(S1, S2, S3, S4, S5, S6, S7, S8 and 2 more)"),
        () => T.oldCutAsk(["S1", "S2"], ["S3"]));
}

// ── 6. the page ─────────────────────────────────────────────────────────────────────────────────────────────────────
const LIST_FNS = ["boundaryActive", "seedPatternFromBoundary", "importBoundaryText", "importAreaList", "areaFileHash",
  "areaCarryOf", "areaFacts", "areaRunOrder", "areaInPlan", "areaOnCard", "areaCardEnd", "areaPatKey", "areaLoadLoses",
  "areaLoad", "areaAdvance", "areaNo", "areaAct", "areaReorderShortest", "areaListClear", "loadAreaList", "areaListOk", "tileListHasTiles",
  "saveAreaList", "saveAreaState", "postAreas", "renderAreaList", "commitPattern",
  "holesOf", "spacingIsDefault", "spacingNowM", "fitDefaultSpacing", "fileSpacingApply",
  "surveyPattern", "areaPattern", "currentPattern", "tileOk", "tileInputs", "tileAreaAsked", "tilesToList", "toggleSurveySortie",
  "tileDirOnCard", "dirShortestRefusal", "oldCutSurveysAsked"];
const HOME = { lat: 43.0, lon: -70.5 };
const world = (o) => {
  const w = Object.assign({ asv: { lat: 43.0, lon: -70.52 }, home: HOME, model: M, kn: { transit: 10, survey: 5, turn: 2 }, maxWpts: 20000,
    banners: [], notes: [], shown: [], logs: [], asked: [], posts: [], wanted: [], confirm: true, busy: false, saves: 0, tableDraws: 0 }, o || {});
  const src = [
    "'use strict';",
    "let boundary = [], boundaryHoles = [], spFit = null, boundaryClosed = false, surveyBounded = false, boundDrag = null, patClip = null, mode = 'pan', boundaryShow = true;",
    "let pat = {A: null, B: null, C: null, align: 0}, editingSv = null, punchAllBusy = w.busy, cardSv = null, planKind = '';",
    "let patRepunchT = null, punchInFlight = null, patOnly = null, patPlanBName = '', patFunnel = null, patDefer = null;",
    "const sea = {waterOffset: 0}, mission = {lines: [], waypoints: [], surveys: []};",
    "let areaList = null, areaPick = null, areaListGen = 0, areaLinkHold = 0, _areaListKey = null, areaCardRing = null, areaSeed = null;",
    "let depthSp = null, depthSpSeq = 0, depthSpAbort = null, tileBusy = false; const MAX_SURVEY_LINES = 600, AREA_EDGE_M = 0.05, KN_TO_MS = 0.514444;",
    "const areaFactsMemo = new WeakMap(); let areaPostChain = Promise.resolve(), areaListUnsaved = null;",
    "const asv = w.asv, UIROLE = 'main', S = {home: w.home, route_max_wpts: w.maxWpts};",
    "const {distTo, azTo, atDA, planeFrame} = G, {surveyLabel} = SVS;",
    "const parseBoundaryFile = B.parseBoundaryFile, ringAreaM2 = B.ringAreaM2, ringMiddle = B.ringMiddle, mergeBoundaryFiles = B.mergeBoundaryFiles;",
    "const {AREA_LIST_MAX, AREA_LIST_CORNERS_MAX, BOUNDARY_FILE_MAX_PTS} = B;",
    "const {TILING, planTiles, tileName, tilePlanSay, tileNoneSay, tileRefusedSay, tileRowSay, tiledSay, sortieToggleSay, bearingAtLat, tileDirOf, oldCutAsk, tileHomePct} = T, {reserveFracOf, reservePctOf} = F;",
    // the surveys a cut before left in the plan (oldCutSurveysAsked): which were flown is the world's to say
    "const surveyProgress = (id) => (w.progress && w.progress[id]) || {done: 0, of: 1, any: false}, surveyUnderWay = (id) => w.underWay === id;",
    "const {removeSurvey} = SVS; let pendingHold = null, pendingNext = null;",
    "const setPendingHold = (v) => { pendingHold = v; }, setPendingNext = (v) => { pendingNext = v; }, surveysChanged = () => { w.changed = (w.changed || 0) + 1; };",
    // the waypoints a line with its turn: the module's own where a world asks for it (`turnWpts`), else none, so that
    // the worlds sized before it was counted keep the 12 a line their pattern has
    "const TILE_WHOLE_ID = 'whole', ARC_STEP_M = 3, trackGapM = (o) => (o && o.approachM) || 0;",
    "const lineWpts = (...a) => (w.turnWpts ? T.lineWpts(...a) : 0);",
    "let dirFind = null;",
    "const els = {'#bnd_hint': {textContent: ''}, '#bnd_list': {innerHTML: '', style: {display: 'none'}}, '#sp_align': {value: '0'}, '#sp_add': {disabled: false}};",
    "const $ = (s) => els[s] || null;",
    "const setMode = (m) => { mode = (mode === m) ? 'pan' : m; };",
    "const resetPattern = () => { pat = {A: null, B: null, C: null, align: pat.align}; editingSv = null; patClip = null; spFit = null; };",
    "const updatePatReadout = () => renderAreaList(), saveMission = () => { w.saves++; }, viewBoundary = () => {}, pathRender = () => {}, render = () => {};",
    "const renderSurveyTable = () => { w.tableDraws++; };",
    "const showBanner = (t) => w.banners.push(t), flashNote = (t) => w.notes.push(t), showNote = (t) => w.shown.push(t), logClient = (k, d) => w.logs.push([k, d]);",
    "const fmtBrgRange = () => '045° · 2.00 km', fmtDist = (m) => Math.round(m) + ' m';",
    "const depthSpacingAsk = () => {}, dirShortestAsk = () => {}, inkYield = async () => {};",
    // the Tiles card asked for by the page itself: each call noted with how many banners had been shown by then
    "const tilesCardWanted = () => { w.wanted.push(w.banners.length); };",
    "const rocEsc = (s) => String(s == null ? '' : s).replace(/[&<>\"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;'}[c]));",
    "const surveyById = (id) => mission.surveys.find((s) => s.id === id) || null;",
    "const guiConfirm = async (title, text, opts) => { w.asked.push({title, text, opts}); return typeof w.confirm === 'function' ? w.confirm(title) : w.confirm; };",
    // a POST is recorded; a GET of the list answers with what the console is made to hold (`w.served`)
    "const fetch = async (u, opt) => { if(opt && opt.method === 'POST'){ w.posts.push(JSON.parse(opt.body)); return {ok: true, status: 200, json: async () => ({ok: true})}; }",
    "  return {ok: true, status: 200, json: async () => ({areas: w.served || null})}; };",
    "const fuelModel = () => w.model, roleSpeed = (r) => r, roleSpeedMS = (r) => w.kn[r] * KN_TO_MS, minTurnRadiusM = () => 30;",
    "const planBDrawingCheck = () => false, stopClearingFor = () => {}, flushRepunch = async () => {}, punchRefusal = () => null;",
    // the lines and waypoints Add to plan would build: 12 waypoints a line of the pattern as it is drawn
    "const patternWaypoints = () => { const sp = currentPattern(); const n = sp ? sp.lines.length : 0;",
    "  return {lines: Array.from({length: n}, () => ({a: 1})), wps: Array.from({length: n * 12}, () => ({lat: pat.A.lat, lon: pat.A.lon}))}; };",
    "const commitWaitsForStart = () => false, surveySettingsNow = () => ({}), deferredRecord = () => null, patSourceIdx = () => [];",
    "const replaceSurvey = (m, id, nl, nw) => { m.lines.push(...nl); m.waypoints.push(...nw); }, noteSurveyUpdated = () => {}, recalcCommittedForSpeed = () => {};",
    "const surgeWhen = () => '', surveyStartT = () => null;",
    ...LIST_FNS.map(grab),
    "return {" + LIST_FNS.join(", ") + ", flush: () => areaPostChain,",
    "  st: () => ({boundary, boundaryHoles, boundaryClosed, surveyBounded, pat, spFit, areaList, areaPick, editingSv, mission, html: els['#bnd_list'].innerHTML, hint: els['#bnd_hint'].textContent,",
    "              listShown: els['#bnd_list'].style.display !== 'none'}),",
    "  set: (k, v) => { if(k === 'pat') pat = v; else if(k === 'editingSv') editingSv = v; else if(k === 'spFit') spFit = v; else if(k === 'boundary') boundary = v;",
    "                   else if(k === 'closed') boundaryClosed = v; else if(k === 'bounded') surveyBounded = v; else if(k === 'patClip') patClip = v;",
    "                   else if(k === 'holes') boundaryHoles = v; else if(k === 'busy') punchAllBusy = v;",
    "                   else if(k === 'searching') dirFind = v ? {state: 'searching', of: pat} : null; }};",
  ].join("\n");
  w.api = new Function("w", "B", "G", "SVS", "T", "F", src)(w, B, G, SVS, T, require("../static/js/fuel.js"));
  return w;
};
// a square of `nm` nautical miles a side, its south-west corner `eastNm` east of HOME, as [lon, lat] corners
const sqLL = (nm, eastNm) => {
  const sw = G.atDA(HOME, (eastNm || 0) * NM, 90), se = G.atDA(sw, nm * NM, 90), nw = G.atDA(sw, nm * NM, 0), ne = G.atDA(se, nm * NM, 0);
  return [sw, se, ne, nw];
};
// the area drawn on the card, its lines north-south at 0.1 nm: the spacing set by the operator
const drawn = (w, ring) => {
  w.api.set("boundary", ring.map((p) => ({ lat: p.lat, lon: p.lon }))); w.api.set("closed", true); w.api.set("bounded", true);
  const A = ring[0], Bc = ring[2];
  w.api.set("pat", { A: { lat: A.lat, lon: A.lon }, B: { lat: Bc.lat, lon: Bc.lon }, C: G.atDA(A, SP, 90), align: 0, spAuto: false });
};
const listFile = (areas) => JSON.stringify({ type: "FeatureCollection", features: areas.map(([name, ring]) => ({ type: "Feature",
  properties: { name }, geometry: { type: "Polygon", coordinates: [ring.concat([ring[0]]).map((p) => [p.lon, p.lat])] } })) });

(async () => {
  // ── 6p-6r. a tile's number on the chart, in the middle of the tile ─────
  {
    // the page's own drawAreaList over a canvas that records what is written: screen x is the longitude, y the latitude
    const box = (x, y, s) => [{ lat: y, lon: x }, { lat: y, lon: x + s }, { lat: y + s, lon: x + s }, { lat: y + s, lon: x }];
    const tileRow = (k, x) => ({ id: "T" + k, name: "tile " + k, pts: box(x, 100, 100), tile: { k, of: 3, line_m: 1000, share: 0.5, kind: "fuel" } });
    const draw = (rows, order, cardId, planIds) => {
      const texts = [], state = { font: "", textAlign: "start", textBaseline: "alphabetic", globalAlpha: 1, fillStyle: "", strokeStyle: "", lineWidth: 1 }, stack = [];
      let path = [], dash = [];
      texts.strokes = []; texts.fills = [];                 // every path stroked or filled, with the ink it was drawn in
      const ctx = new Proxy(state, { get: (t, k) => k in t ? t[k]
        : k === "save" ? () => stack.push({ ...t }) : k === "restore" ? () => Object.assign(t, stack.pop())
        : k === "beginPath" ? () => { path = []; } : k === "moveTo" || k === "lineTo" ? (x, y) => path.push([x, y])
        : k === "setLineDash" ? (d) => { dash = d.slice(); }
        : k === "stroke" ? () => texts.strokes.push({ pts: path.slice(), ink: t.strokeStyle, w: t.lineWidth, dash: dash.slice(), alpha: t.globalAlpha })
        : k === "fill" ? () => texts.fills.push({ pts: path.slice(), ink: t.fillStyle, alpha: t.globalAlpha })
        : k === "fillText" ? (s, x, y) => texts.push({ s, x, y, font: t.font, align: t.textAlign, base: t.textBaseline, alpha: t.globalAlpha, ink: t.fillStyle })
        : () => {} });
      const ink = (H.match(/^const AREA_INK = [^\n]+$/m) || [""])[0], px = (H.match(/^const TILE_LABEL_PX = \d+;/m) || [""])[0]
        + (H.match(/^const TILE_RUN_GAP_PX = \d+;/m) || [""])[0] + (H.match(/^const TILE_RUN_HEAD_PX = \d+;/m) || [""])[0];
      new Function("ctx", "rows", "order", "cardId", "planIds",
        "let surveyBounded = true, boundaryShow = true, mode = 'pan';" + ink + px + "const PASSAGE_CASING = '#000';"
        + "const areaList = {order, rows}, toScreen = (lat, lon) => ({x: lon, y: lat}), viewSize = () => ({w: 2000, h: 800});"
        + "const areaOnCard = () => rows.find((r) => r.id === cardId) || null, areaInPlan = () => new Map(planIds.map((id) => [id, {}]));"
        + "const areaFacts = (r) => { const ys = r.pts.map((p) => p.lat), xs = r.pts.map((p) => p.lon);"
        + "  return {N: Math.min(...ys), S: Math.max(...ys), W: Math.min(...xs), E: Math.max(...xs),"
        + "          mid: {lat: (Math.min(...ys) + Math.max(...ys)) / 2, lon: (Math.min(...xs) + Math.max(...xs)) / 2}}; };"
        + grab("tileOk") + grab("strokeCased") + grab("fillHaloed") + grab("areaBand") + grab("tileRunLeg") + grab("drawAreaList") + "drawAreaList(toScreen);")(ctx, rows, order, cardId, planIds);
      return texts;
    };
    const t3 = [tileRow(1, 100), tileRow(2, 300), tileRow(3, 500)];
    const a = draw(t3, ["T1", "T2", "T3"], "T1", ["T3"]);
    const at = (t, x) => t.x === x && t.y === 150 && t.align === "center" && t.base === "middle" && /^bold 16px /.test(t.font) && t.ink === "#c878dc";
    check("6p. A TILE'S NUMBER IS WRITTEN IN THE MIDDLE OF ITS TILE: each tile's own number, 16 px in the area's ink, centered "
          + "on the tile's middle - the tile on the card too - and one in the plan reads 3 ✓, dimmed",
          () => a.length === 3 && a.map((t) => t.s).join("|") === "1|2|3 ✓" && at(a[0], 150) && at(a[1], 350) && at(a[2], 550)
                && a[0].alpha === 1 && a[1].alpha === 1 && a[2].alpha === 0.5,
          () => JSON.stringify(a));
    const b = draw(t3, ["T3", "T1", "T2"], "T1", ["T3"]);
    check("6q. ... and it is the tile's OWN number wherever the row is moved: with tile 3 moved first, the three still read "
          + "3, 1 and 2 at their own middles, and the card's tile is written at full strength after a dimmed one",
          () => b.map((t) => t.s + "@" + t.x + "@" + t.alpha).join("|") === "3 ✓@550@0.5|1@150@1|2@350@1" && b.every((t) => at(t, t.x)),
          () => JSON.stringify(b));
    const area = { id: "A1", name: "Alpha", pts: box(700, 100, 100) };
    const c = draw([area, ...t3], ["A1", "T1", "T2", "T3"], "T2", []);
    check("6r. IN A LIST THAT ALSO HOLDS AREAS, a tile reads T1, T2, T3, and an area keeps its place in the run (1) where it "
          + "always was written, in the 12 px it always had; an area on the card is still not written",
          () => c.map((t) => t.s).join("|") === "1|T1|T2|T3" && c[0].x === 750 - 7 && c[0].y === 150 + 4 && c[0].align === "start"
                && !/16px/.test(c[0].font) && c.slice(1).every((t) => at(t, t.x))
                && draw([area, ...t3], ["A1", "T1", "T2", "T3"], "A1", []).map((t) => t.s).join("|") === "T1|T2|T3",
          () => JSON.stringify(c));
    const area2 = { id: "A2", name: "Bravo", pts: box(900, 100, 100) };
    const c2 = draw([area, area2, ...t3], ["T1", "A1", "T2", "T3", "A2"], "", []);
    check("6r2. AN AREA'S NUMBER IS ITS PLACE AMONG THE AREAS, as the list under the Area row numbers it: with tiles "
          + "listed before and between them, the two areas still read 1 and 2",
          () => c2.map((t) => t.s).join("|") === "T1|1|T2|T3|2", () => JSON.stringify(c2.map((t) => t.s)));
    // ── 6w-6z. the tiles' run order on the chart ─────
    // a leg is a solid 1.5 px line in the area's ink (an outline is dashed, 2 px), its head a filled triangle
    const legs = (d) => d.strokes.filter((s) => s.ink === "#c878dc" && s.w === 1.5 && !s.dash.length)
      .map((s) => s.pts.map((p) => p.map((v) => Math.round(v * 100) / 100).join(",")).join(">") + "@" + s.alpha);
    const heads = (d) => d.fills.filter((f) => f.ink === "#c878dc" && f.pts.length === 3)
      .map((f) => f.pts.map((p) => p.map((v) => Math.round(v * 100) / 100).join(",")).join(">") + "@" + f.alpha);
    check("6w. THE TILES' RUN ORDER IS DRAWN: an arrow from each tile's number to the next listed tile's, stopping 16 px short "
          + "of each number, its head pointing at the next tile - the one into a tile already in the plan dimmed",
          () => legs(a).join("|") === "166,150>325,150@1|366,150>525,150@0.5"
                && heads(a).join("|") === "334,150>325,154.05>325,145.95@1|534,150>525,154.05>525,145.95@0.5",
          () => JSON.stringify([legs(a), heads(a)]));
    check("6x. ... and it follows the LIST, not the tiles' numbers: with tile 3 moved first the arrows run 3 to 1 (westward, at "
          + "full strength) and 1 to 2",
          () => legs(b).join("|") === "534,150>175,150@1|166,150>325,150@1"
                && heads(b).join("|") === "166,150>175,145.95>175,154.05@1|334,150>325,154.05>325,145.95@1",
          () => JSON.stringify([legs(b), heads(b)]));
    const split = draw([area, ...t3], ["T1", "A1", "T2", "T3"], "T2", []);
    const near2 = draw([tileRow(1, 100), { ...tileRow(2, 100), pts: box(140, 100, 100) }], ["T1", "T2"], "", []);
    const far2 = draw([tileRow(1, 100), { ...tileRow(2, 100), pts: box(142, 100, 100) }], ["T1", "T2"], "", []);
    check("6y. ONLY TWO TILES THAT FOLLOW ONE ANOTHER ARE JOINED: an area listed between two tiles breaks the chain there, and "
          + "one listed before them joins nothing to itself",
          () => legs(split).join("|") === "366,150>525,150@1" && heads(split).length === 1
                && legs(c).join("|") === "166,150>325,150@1|366,150>525,150@1" && heads(c).length === 2,
          () => JSON.stringify([legs(split), legs(c)]));
    check("6z. NO ARROW WHERE THERE IS NO ROOM FOR ONE: two tiles whose numbers are 41 px apart or less on the chart are not "
          + "joined (the gaps and the head would meet), and at 42 px they are",
          () => legs(near2).length === 0 && heads(near2).length === 0 && legs(far2).join("|") === "166,150>167,150@1" && heads(far2).length === 1,
          () => JSON.stringify([legs(near2), legs(far2), heads(far2)]));
  }
  // ── 6o. the tiles are numbered in the order they are listed ─────
  {
    // the area lies WEST of HOME, HOME at its south-east corner: the cut's first band is the far one
    const w = world(); drawn(w, sqLL(4, -4));
    await w.api.tileAreaAsked(); await w.api.flush();
    const L = w.api.st().areaList || {}, rows = (L.rows || []).filter((r) => r.tile), byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    const mid = (r) => r.pts.reduce((a, p) => a + p.lon, 0) / r.pts.length;
    const listed = (L.order || []).map((id) => byId[id]).filter(Boolean);
    check("6o. A TILE'S NUMBER IS ITS PLACE IN THE LIST: with HOME east of the area the nearer, eastern tile is first in the "
          + "list, and it is T1, 'tile 1', tile 1 of 2 - the far one T2 - so row 1 is tile 1 and row 2 tile 2; the first is "
          + "on the card",
          () => listed.length === 2 && listed.map((r) => r.id).join() === "T1,T2" && listed.map((r) => r.name).join() === "tile 1,tile 2"
                && listed.map((r) => r.tile.k).join() === "1,2" && mid(listed[0]) > mid(listed[1]) && L.card === "T1"
                && (w.posts[0].areas.rows || []).filter((r) => r.tile).map((r) => r.id + ":" + r.tile.k).join() === "T1:1,T2:2",
          () => JSON.stringify({ order: L.order, rows: rows.map((r) => [r.id, r.name, r.tile.k, +mid(r).toFixed(4)]), card: L.card }));
  }
  // ── 6. an area drawn, tiled: a list of its own ─────
  {
    const w = world(); drawn(w, sqLL(4));
    const ring0 = w.api.st().boundary;
    await w.api.tileAreaAsked(); await w.api.flush();
    const s = w.api.st(), L = s.areaList || {}, rows = (L.rows || []).filter((r) => r.tile), q = w.asked[0] || {};
    const kept = (L.rows || []).filter((r) => !r.tile);
    const log = (w.logs.find((l) => l[0] === "area_tiles" && l[1].answer === "tile") || [])[1] || {};
    check("6. TILE ON AN AREA DRAWN: asked once, with what the area takes and what each tile takes; confirmed, its 2 tiles "
          + "are a LIST of their own - rows T1 and T2 named 'tile 1' and 'tile 2', each a closed ring, carrying the spacing "
          + "they were sized at and their figures - sent to the console whole before the state that names its card; the "
          + "first is on the card, bounded, and the banner says so",
          () => w.asked.length === 1 && q.title === "Tile the survey area" && q.opts && q.opts.always === true
                && /^The survey area as it stands takes about 1\.1 tanks: \d+ m of line at 185 m spacing, HOME \d+ m away at its nearest\. Cut into 2 tiles \(2 rows of whole lines\), each takes \d+% to \d+% of what one tank gives a sortie/.test(q.text)
                && /The tiles make a list of their own, in the shortest run from HOME/.test(q.text)
                && rows.length === 2 && rows.map((r) => r.id).join() === "T1,T2" && rows.map((r) => r.name).join() === "tile 1,tile 2"
                && rows.every((r) => r.pts.length === 4 && near(r.spacing, 185.2) && r.tile.of === 2 && r.tile.share > 0.3 && r.tile.share <= 0.9 && r.tile.kind === "fuel")
                && rows.map((r) => r.tile.k).join() === "1,2" && /^tiles#[0-9a-f]{8}\.\d+$/.test(L.key)
                && w.posts.length === 2 && w.posts[0].areas && w.posts[0].areas.rows.length === 3 && w.posts[0].areas.card === null
                && w.posts[1].state && w.posts[1].state.card === L.card && L.card === L.order[0]
                && s.boundary !== ring0 && s.boundary.length === 4 && s.boundaryClosed && s.surveyBounded
                && w.banners[w.banners.length - 1] === T.tiledSay("The survey area", 2, rows.find((r) => r.id === L.card).name)
                && log.n === 2 && log.rows === 2 && log.cols === 1 && near(log.spacing_m, 185.2) && log.shares.length === 2,
          () => JSON.stringify({ asked: w.asked.length, text: (q.text || "").slice(0, 200), rows: rows.map((r) => [r.id, r.name, r.spacing, r.tile]),
                                 posts: w.posts.map((p) => Object.keys(p)[0]), card: L.card, order: L.order, banner: (w.banners.slice(-1)[0] || "").slice(0, 80), log }));
    check("6a0. EACH TILE CARRIES THE HOME IT WAS SIZED FOR AND THE ROW IT WAS CUT FROM, and THE AREA ITSELF IS KEPT in the "
          + "list's rows, out of the run order, corner for corner, at the spacing the tiles were sized at: Tile again cuts "
          + "it afresh once HOME has moved",
          () => rows.every((r) => near(r.tile.home_lat, HOME.lat, 1e-7) && near(r.tile.home_lon, HOME.lon, 1e-7) && r.tile.from === "whole")
                && kept.length === 1 && kept[0].id === "whole" && kept[0].name === "the whole area" && !L.order.includes("whole")
                && kept[0].pts.length === ring0.length && kept[0].pts.every((p, i) => p.lat === ring0[i].lat && p.lon === ring0[i].lon)
                && near(kept[0].spacing, 185.2) && w.posts[0].areas.rows.some((r) => r.id === "whole"),
          () => JSON.stringify({ tiles: rows.map((r) => r.tile), kept: kept.map((r) => [r.id, r.name, r.pts.length, r.spacing]), order: L.order }));
    const a1 = rows.reduce((a, r) => a + B.ringAreaM2(r.pts), 0), a0 = B.ringAreaM2(ring0);
    // what the module makes of the same area, sized from HOME at the three speeds, the lines north-south
    const frP = G.planeFrame(B.ringMiddle(ring0));
    const own = T.planTiles({ ...BASE, ring: ring0.map((p) => frP.toEN(p)), holes: [], home: frP.toEN(HOME), lineBearingDeg: 0, spacingM: SP });
    check("6a. WHAT THE PAGE SIZES FROM: the area as it stands and each tile take what the module makes of the same "
          + "area from HOME (not from where she lies), at the transit, survey and turn speeds, with the lines' own "
          + "direction and 12 waypoints a line counted off the pattern",
          () => near(log.whole.share, +own.whole.share.toFixed(3), 1e-9) && log.whole.over === "fuel" && log.whole.wpts === own.whole.wpts
                && JSON.stringify(log.shares) === JSON.stringify(own.tiles.map((t) => +t.share.toFixed(3)))
                && near(log.dir_deg, 0) && near(log.wpts_per_line, 12, 0.01),
          () => JSON.stringify({ log, own: [own.whole.share, own.tiles.map((t) => t.share)] }));
    const near1 = rows.find((r) => r.id === L.order[0]), far1 = rows.find((r) => r.id === L.order[1]);
    check("6b. THE TILES ARE THE AREA, AND THE NEAREST HOME IS FIRST: together they cover the area drawn to a part in a "
          + "thousand, the run order starts at the tile nearest HOME, the tile on the card is laid at the tiling's spacing "
          + "and the area's line direction, and the Area row says which tile it is",
          () => Math.abs(a1 - a0) / a0 < 1e-3
                && G.distTo(HOME, B.ringMiddle(near1.pts)) < G.distTo(HOME, B.ringMiddle(far1.pts))
                && near(G.distTo(s.pat.A, s.pat.C), 185.2, 0.01) && near(G.azTo(s.pat.A, s.pat.C), 90, 0.05) && s.pat.spAuto === false
                && /its line spacing 185\.2 m, the tiling's/.test(s.hint)
                && s.hint.startsWith("Tile " + near1.tile.k + " of 2 on the card: \"" + near1.name + "\""),
          () => JSON.stringify({ a1, a0, order: L.order, sp: G.distTo(s.pat.A, s.pat.C), az: G.azTo(s.pat.A, s.pat.C), hint: s.hint.slice(0, 160) }));
    check("6b2. THE TILES ARE NOT LISTED UNDER THE AREA ROW (the operator, 2026-12-24: 'Remove the tile list feature from the "
          + "Area section of the path planning card'): a list of tiles alone shows nothing there - and the Tiles card is "
          + "asked for, when the first tile goes onto the Survey tab's card and again once the banner has said it is tiled",
          () => s.html === "" && s.listShown === false && JSON.stringify(w.wanted) === "[0,1]",
          () => JSON.stringify({ html: s.html.slice(0, 120), listShown: s.listShown, wanted: w.wanted }));

    // ── 6g. Add to plan: the tile's survey starts a new sortie, and the next tile comes on ─────
    await w.api.commitPattern(); await w.api.flush();
    const g = w.api.st(), sv1 = g.mission.surveys[0] || {}, cardAfter1 = g.areaList.card;
    await w.api.commitPattern(); await w.api.flush();
    const g2 = w.api.st(), sv2 = g2.mission.surveys[1] || {}, wantedAfterAdds = w.wanted.length;
    check("6g. ADD TO PLAN MARKS A TILE'S SURVEY A NEW SORTIE: the survey takes the tile's name and its tag, carries "
          + "sortie: true, and the next tile comes onto the card - and so the second; the plan's waypoints of the two are "
          + "tagged apart, which is where Upload ends the first sortie",
          () => wantedAfterAdds === 2          // (the card was asked for at the tiling, and not again by the tile that came on next)
                && sv1.sortie === true && sv1.name === near1.name && sv1.area === L.key + "/" + near1.id
                && cardAfter1 === far1.id && sv2.sortie === true && sv2.name === far1.name
                && T.sortieSplit(g2.mission.waypoints, g2.mission.surveys).next === sv2.id
                && T.sortieSplit(g2.mission.waypoints, g2.mission.surveys).part.every((p) => p.sv === sv1.id),
          () => JSON.stringify({ sv1: [sv1.name, sv1.sortie, sv1.area], card: cardAfter1, sv2: [sv2.name, sv2.sortie] }));

    // ── 6k. the Sortie button ─────
    w.notes.length = 0;
    w.api.toggleSurveySortie(sv2.id);
    const off = Object.assign({}, w.api.st().mission.surveys[1]), n1 = w.notes.slice();
    w.api.toggleSurveySortie(sv2.id);
    const on = w.api.st().mission.surveys[1];
    check("6k. THE SORTIE BUTTON turns the mark off and on, saved with the plan, the table redrawn, and says what Upload "
          + "then does; off, the key is gone from the record, not left false",
          () => !("sortie" in off) && on.sortie === true && n1[0] === T.sortieToggleSay(SVS.surveyLabel(off), false)
                && w.notes[1] === T.sortieToggleSay(SVS.surveyLabel(on), true) && w.tableDraws >= 2 && w.saves >= 4,
          () => JSON.stringify({ off, n1, notes: w.notes, draws: w.tableDraws, saves: w.saves }));
  }

  // ── 6l-6n. the lines' own direction, a HOME on the other side, an edit ─────
  {
    const w = world(); drawn(w, sqLL(4));
    const p = w.api.st().pat;
    w.api.set("pat", Object.assign({}, p, { C: G.atDA(p.A, SP, 0) }));          // the spacing stepped north: lines east-west
    await w.api.tileAreaAsked(); await w.api.flush();
    const rows = ((w.api.st().areaList || {}).rows || []).filter((r) => r.tile);
    const span = (r, k) => Math.max(...r.pts.map((q) => q[k])) - Math.min(...r.pts.map((q) => q[k]));
    check("6l. THE TILES FOLLOW THE PATTERN'S LINES: with the lines east-west the two tiles lie one north of the other, "
          + "each the area's whole width",
          () => rows.length === 2 && rows.every((r) => span(r, "lon") > 1.9 * span(r, "lat"))
                && Math.abs(B.ringMiddle(rows[0].pts).lon - B.ringMiddle(rows[1].pts).lon) < 1e-4,
          () => JSON.stringify(rows.map((r) => [span(r, "lon"), span(r, "lat")])));

    const east = G.atDA(HOME, 4.5 * NM, 90);                                       // HOME just east of the area
    const e = world({ home: east }); drawn(e, sqLL(4));
    await e.api.tileAreaAsked(); await e.api.flush();
    const Le = e.api.st().areaList || { order: [], rows: [] };
    const mid = (id) => B.ringMiddle(Le.rows.find((r) => r.id === id).pts);
    check("6m. THE RUN ORDER IS FROM HOME: with HOME east of the area the eastern tile is first in the run and on the "
          + "card, though she lies west of it",
          () => Le.order.length === 2 && mid(Le.order[0]).lon > mid(Le.order[1]).lon && Le.card === Le.order[0]
                && G.distTo(e.asv, mid(Le.order[0])) > G.distTo(e.asv, mid(Le.order[1])),
          () => JSON.stringify({ order: Le.order, card: Le.card }));

    // a tile's survey edited keeps its mark; another survey edited with a tile on the card does not gain one
    const x = world(); drawn(x, sqLL(4));
    await x.api.tileAreaAsked(); await x.api.flush();
    await x.api.commitPattern(); await x.api.flush();
    x.api.st().mission.surveys.push({ id: "S9", no: 9, name: "plain" });
    x.api.set("editingSv", "S1"); await x.api.commitPattern(); await x.api.flush();
    const kept = Object.assign({}, x.api.st().mission.surveys.find((s) => s.id === "S1"));
    drawn(x, sqLL(1)); x.api.set("editingSv", "S9"); await x.api.commitPattern(); await x.api.flush();
    const plain = Object.assign({}, x.api.st().mission.surveys.find((s) => s.id === "S9"));
    check("6n. AN EDIT KEEPS THE MARK THE SURVEY HAD: a tile's survey updated still starts a new sortie, and a survey "
          + "that had no mark gains none by being updated",
          () => kept.sortie === true && kept.no === 1 && !("sortie" in plain) && plain.no === 9,
          () => JSON.stringify({ kept: [kept.no, kept.sortie], plain: [plain.no, plain.sortie] }));
  }

  // ── 6c. a listed area, tiled: replaced in the list where it stood ─────
  {
    const w = world();
    // Big is nearest her; Small and Tiny lie east of it
    w.api.importBoundaryText("blocks.geojson", listFile([["Tiny", sqLL(0.5, 9)], ["Big", sqLL(4, 0)], ["Small", sqLL(1, 6)]]));
    await w.api.flush();
    const s0 = w.api.st(), L0 = s0.areaList, card0 = L0.card, order0 = L0.order.join();
    w.api.set("pat", Object.assign({}, s0.pat, { C: G.atDA(s0.pat.A, SP, 90), spAuto: false })); w.api.set("spFit", null);
    w.posts.length = 0; w.banners.length = 0;
    await w.api.tileAreaAsked(); await w.api.flush();
    const s = w.api.st(), L = s.areaList, q = w.asked[w.asked.length - 1] || {};
    check("6c. TILE ON A LISTED AREA REPLACES IT IN THE LIST, WHERE IT STOOD: 'Big', first in the run, becomes 'Big tile 1' "
          + "and 'Big tile 2' (A2.T1, A2.T2) at the head of the run order; the other areas keep their places after them; "
          + "Big itself is out of the order and still in the list's rows; the list keeps its key, and is sent whole",
          () => card0 === "A2" && order0 === "A2,A3,A1" && L === L0 && L.key === L0.key
                && L.order.slice(0, 2).slice().sort().join() === "A2.T1,A2.T2" && L.order.slice(2).join() === "A3,A1"
                && L.rows.length === 5 && L.rows.some((r) => r.id === "A2")
                && L.rows.filter((r) => r.tile).map((r) => r.name).join() === "Big tile 1,Big tile 2"
                && /^"Big" as it stands takes about 1\.1 tanks/.test(q.text) && /The tiles replace it in the area list, where it stood, /.test(q.text)
                && w.posts[0].areas && w.posts[0].areas.rows.length === 5 && w.posts[0].areas.order.length === 4
                && L.card === L.order[0] && /^"Big" TILED: 2 tiles, numbered in the shortest run from HOME\. THE TILES CARD lists them/.test(w.banners[w.banners.length - 1]),
          () => JSON.stringify({ card0, order0, order: L.order, rows: L.rows.map((r) => r.id), text: (q.text || "").slice(0, 120),
                                 posts: w.posts.map((p) => Object.keys(p)[0]), banner: (w.banners.slice(-1)[0] || "").slice(0, 60) }));
    const names = (h) => [...h.matchAll(/<span class="alno">(\d+)<\/span><span class="alname">([^<]*)<\/span>/g)].map((m) => m[1] + " " + m[2]);
    check("6c2. IN A LIST THAT HOLDS BOTH, THE AREA ROW LISTS THE AREAS AND NOT THE TILES: 'Small' and 'Tiny', numbered 1 "
          + "and 2 among themselves, the head saying how many areas there are and that 2 tiles are on the Tiles card; no "
          + "row is a tile's, and the Area row says the tile on the card is a tile",
          () => s.listShown && names(s.html).join("|") === "1 Small|2 Tiny" && !/Big tile/.test(s.html)
                && />2 areas from blocks\.geojson · 0 in the plan · 2 tiles on the Tiles card</.test(s.html)
                && /; area 2 of 2 - click to show its actions\./.test(s.html)
                && /^Tile 1 of 2 on the card: "Big tile 1"/.test(s.hint),
          () => JSON.stringify({ rows: names(s.html), head: (s.html.match(/<span class="alsay"[^>]*>([^<]*)</) || [])[1], hint: s.hint.slice(0, 60) }));
    // the tiles added, then a listed area that is no tile
    await w.api.commitPattern(); await w.api.flush();
    await w.api.commitPattern(); await w.api.flush();
    await w.api.commitPattern(); await w.api.flush();
    const svs = w.api.st().mission.surveys;
    check("6h. ... AND NO OTHER SURVEY IS MARKED: the two tiles' surveys start new sorties, and the survey made from "
          + "'Small', an area of the file, does not",
          () => svs.length === 3 && svs[0].sortie === true && svs[1].sortie === true && svs[2].name === "Small" && !("sortie" in svs[2]),
          () => JSON.stringify(svs.map((x) => [x.name, x.sortie])));
  }
  // ── 6c3-6c9. a row moves among its own kind, and an area's number is its place among the areas ─────
  {
    const w = world();
    w.api.importBoundaryText("blocks.geojson", listFile([["Tiny", sqLL(0.5, 9)], ["Big", sqLL(4, 0)], ["Small", sqLL(1, 6)]]));
    await w.api.flush();
    const s0 = w.api.st();
    w.api.set("pat", Object.assign({}, s0.pat, { C: G.atDA(s0.pat.A, SP, 90), spAuto: false })); w.api.set("spFit", null);
    await w.api.tileAreaAsked(); await w.api.flush();
    const L = w.api.st().areaList, ord = () => L.order.join();
    const o0 = ord();                                              // A2.T1, A2.T2, A3 (Small), A1 (Tiny)
    w.api.areaAct("up", "A3"); const o1 = ord();                   // the first of the areas: nowhere to go, tiles before it or not
    w.api.areaAct("up", "A1"); const o2 = ord();                   // past Small
    w.api.areaAct("dn", "A2.T1"); const o3 = ord();                // past the other tile
    L.order = ["A2.T2", "A1", "A2.T1", "A3"];                      // the two kinds interleaved
    w.api.areaAct("dn", "A1"); const o4 = ord();                   // an area goes past the tile between it and the next area
    w.api.areaAct("up", "A2.T1"); const o5 = ord();                // ... and a tile past the area between it and the tile before
    w.api.areaAct("dn", "A1"); const o6 = ord();                   // the last of its kind: nowhere to go
    check("6c3. A ROW MOVES AMONG ITS OWN KIND: the areas are listed under the Area row and the tiles on the Tiles card, so "
          + "↑ and ↓ take a row past the next row its own list shows - an area past the tiles between it and the next area, "
          + "a tile past the areas - and the first and last of a kind stay where they are",
          () => o0 === "A2.T1,A2.T2,A3,A1" && o1 === o0 && o2 === "A2.T1,A2.T2,A1,A3" && o3 === "A2.T2,A2.T1,A1,A3"
                && o4 === "A2.T2,A2.T1,A3,A1" && o5 === "A2.T1,A2.T2,A3,A1" && o6 === o5,
          () => JSON.stringify([o0, o1, o2, o3, o4, o5, o6]));
    L.order = ["A2.T1", "A3", "A2.T2", "A1"];
    w.api.areaLoad("A1", "picked"); await w.api.flush();
    const hintA = w.api.st().hint, wanted0 = w.wanted.length;
    w.api.areaLoad("A2.T2", "picked"); await w.api.flush();
    check("6c4. AN AREA'S NUMBER IS ITS PLACE AMONG THE AREAS, and a tile's is its own: 'Tiny', fourth in the list and the "
          + "second of its two areas, is Area 2 of 2 on the card, and tile 2 is Tile 2 of 2",
          () => /^Area 2 of 2 on the card: "Tiny"/.test(hintA) && /^Tile 2 of 2 on the card: "Big tile 2"/.test(w.api.st().hint),
          () => JSON.stringify([hintA.slice(0, 40), w.api.st().hint.slice(0, 40)]));
    check("6c5. A TILE PUT ON THE SURVEY TAB'S CARD ASKS FOR THE TILES CARD; an area that is no tile does not",
          () => wanted0 === 2 && w.wanted.length === 3, () => JSON.stringify(w.wanted));
    // the next tile coming on BY ITSELF after Add to plan: a card the operator closed stays closed
    L.order = ["A2.T1", "A2.T2", "A3", "A1"];
    w.api.areaLoad("A2.T1", "picked"); await w.api.flush();
    const n0 = w.wanted.length;
    await w.api.commitPattern(); await w.api.flush();
    check("6c6. ... NOR DOES THE NEXT TILE COMING ON BY ITSELF AFTER ADD TO PLAN: tile 1 added, tile 2 is on the card, and "
          + "the card was not asked for again",
          () => w.api.st().areaList.card === "A2.T2" && /^Tile 2 of 2 on the card/.test(w.api.st().hint) && w.wanted.length === n0,
          () => JSON.stringify([w.api.st().areaList.card, w.wanted.length - n0]));
    // the two areas removed: the list holds tiles alone, and the rows it showed under the Area row are put away
    const shown0 = w.api.st().listShown && /<span class="alname">Small<\/span>/.test(w.api.st().html);
    w.api.areaAct("x", "A3"); w.api.areaAct("x", "A1"); await w.api.flush();
    const left = w.api.st();
    check("6c6b. A LIST LEFT WITH TILES ALONE IS PUT AWAY: the areas it showed under the Area row removed one by one, "
          + "nothing is listed there and the list itself is hidden - the tiles are still in the run order",
          () => shown0 && left.html === "" && left.listShown === false
                && left.areaList.order.every((id) => /^A2\.T\d$/.test(id)) && left.areaList.order.length >= 1,
          () => JSON.stringify({ shown0, html: left.html.slice(0, 80), listShown: left.listShown, order: left.areaList.order }));
  }
  {
    // Shortest run, for the areas alone and for the tiles alone, each in the places its own kind holds
    const mk = () => { const x = world();
      x.api.importBoundaryText("blocks.geojson", listFile([["Near", sqLL(0.5, 1)], ["Mid", sqLL(0.5, 3)], ["Far", sqLL(0.5, 5)]]));
      const L = x.api.st().areaList, tl = (k, east) => ({ id: "T" + k, name: "tile " + k, pts: sqLL(0.5, east), tile: { k, of: 2, line_m: 1000, share: 0.5, kind: "fuel" } });
      L.rows.push(tl(1, 2), tl(2, 4));                             // tile 1 lies nearer her than tile 2
      L.order = ["A3", "T2", "A2", "T1", "A1"];                    // both kinds listed farthest first
      x.notes.length = 0; return x; };
    const a = mk(); a.api.areaReorderShortest("area");
    const t = mk(); t.api.areaReorderShortest("tile");
    const all = mk(); all.api.areaReorderShortest();
    check("6c7. SHORTEST RUN ORDERS ONE KIND, IN THE PLACES THAT KIND HOLDS: the Area row's button puts the three areas "
          + "nearest first and leaves the two tiles where they stood; the Tiles card's does the tiles and leaves the areas; "
          + "each says which it put in order",
          () => a.api.st().areaList.order.join() === "A1,T2,A2,T1,A3" && t.api.st().areaList.order.join() === "A3,T1,A2,T2,A1"
                && all.api.st().areaList.order.join() === "A1,T1,A2,T2,A3"
                && a.notes[0] === "The area list is in order again: the shortest run from her."
                && t.notes[0] === "The tiles are in order again: the shortest run from her."
                && all.notes[0] === "The area list is in order again: the shortest run from her.",
          () => JSON.stringify([a.api.st().areaList.order, t.api.st().areaList.order, all.api.st().areaList.order, a.notes, t.notes]));
    const c = mk(); c.confirm = false; await c.api.areaListClear();
    const p = world(); p.api.importBoundaryText("blocks.geojson", listFile([["Near", sqLL(0.5, 1)], ["Mid", sqLL(0.5, 3)]])); p.confirm = false;
    await p.api.areaListClear();
    check("6c8. CLEAR LIST, UNDER THE AREA ROW, FORGETS THE TILES WITH THE AREAS AND ITS QUESTION SAYS SO: 3 areas, and the "
          + "2 tiles on the Tiles card with them; a list with no tiles is asked about as it always was",
          () => /^Forget the 3 area\(s\) listed from blocks\.geojson, and the 2 tile\(s\) on the Tiles card with them\? The surveys already added/.test(c.asked[0].text)
                && /^Forget the 2 area\(s\) listed from blocks\.geojson\? The surveys already added/.test(p.asked[0].text),
          () => JSON.stringify([c.asked[0].text.slice(0, 110), p.asked[0].text.slice(0, 70)]));
    // a list read from the console at startup
    const tileRows = [1, 2].map((k) => ({ id: "T" + k, name: "tile " + k, pts: sqLL(0.5, k), tile: { k, of: 2, line_m: 1000, share: 0.5, kind: "fuel" } }));
    const served = (rows, order) => ({ v: 1, key: "k#1", file: "f", rows, order, card: null, carry: null });
    const withTiles = world({ served: served(tileRows, ["T1", "T2"]) }); await withTiles.api.loadAreaList();
    const plain = world({ served: served([{ id: "A1", name: "Near", pts: sqLL(0.5, 1) }], ["A1"]) }); await plain.api.loadAreaList();
    const unlisted = world({ served: served([{ id: "A1", name: "Near", pts: sqLL(0.5, 1) }].concat(tileRows), ["A1"]) }); await unlisted.api.loadAreaList();
    const empty = world({ served: null }); await empty.api.loadAreaList();
    check("6c9. A LIST READ FROM THE CONSOLE AT STARTUP THAT HOLDS TILES ASKS FOR THE TILES CARD - one of areas alone does "
          + "not, nor one whose tiles are out of its run order, nor no list",
          () => withTiles.api.st().areaList.order.length === 2 && withTiles.wanted.length === 1 && plain.api.st().areaList.order.length === 1
                && plain.wanted.length === 0 && unlisted.wanted.length === 0 && empty.wanted.length === 0 && empty.api.st().areaList === null,
          () => JSON.stringify([withTiles.wanted, plain.wanted, unlisted.wanted, empty.wanted]));
  }

  // ── 6d. canceled; fits; refused ─────
  {
    const w = world({ confirm: false }); drawn(w, sqLL(4));
    const before = w.api.st().boundary;
    await w.api.tileAreaAsked(); await w.api.flush();
    const s = w.api.st();
    check("6d. CANCELED, NOTHING CHANGES: the question is asked, and with Cancel no list is made, nothing is sent to the "
          + "console, the area on the card is the area drawn - and the record says it was asked and canceled",
          () => w.asked.length === 1 && s.areaList === null && w.posts.length === 0 && s.boundary === before
                && w.logs.some((l) => l[0] === "area_tiles" && l[1].answer === "cancel" && l[1].n === 2),
          () => JSON.stringify({ asked: w.asked.length, list: !!s.areaList, posts: w.posts.length, logs: w.logs }));

    const f = world(); drawn(f, sqLL(2));
    await f.api.tileAreaAsked(); await f.api.flush();
    check("6e. AN AREA THAT FITS ONE SORTIE IS LEFT AS IT IS: nothing is asked, no list is made, and the banner says it "
          + "fits and was not tiled",
          () => f.asked.length === 0 && f.api.st().areaList === null && f.posts.length === 0
                && /^The survey area fits one sortie as it stands: \d+ m of line and the way out from HOME and back take \d+% of what one tank gives a sortie, about \d+ waypoints\. It was not tiled\.$/.test(f.banners[0]),
          () => JSON.stringify(f.banners));

    const refusals = [];
    for (const [name, make, re, opts] of [
      ["no area", (x) => {}, /^NOT TILED: there is no closed survey area on the card/],
      ["no HOME", (x) => drawn(x, sqLL(4)), /^NOT TILED: no HOME is set: Set Home where she will refuel/, { home: null }],
      ["no fuel model", (x) => drawn(x, sqLL(4)), /^NOT TILED: the vessel's file gives no fuel or battery to size a tile from\.$/, { model: null }],
      ["no pattern", (x) => { drawn(x, sqLL(4)); x.api.set("pat", { A: null, B: null, C: null, align: 0 }); }, /^NOT TILED: the area has no pattern/],
      ["an edit", (x) => { drawn(x, sqLL(4)); x.api.set("editingSv", "S1"); }, /^NOT TILED: a survey is being edited on the card/],
      ["out of range", (x) => drawn(x, sqLL(4, 40)), /^NOT TILED: The survey area reaches \d+ m from HOME, and the way there and back alone takes \d+% of what one tank gives a sortie/],
    ]) {
      const z = world(opts || {});
      make(z); await z.api.tileAreaAsked(); await z.api.flush();
      refusals.push([name, z.asked.length === 0 && z.api.st().areaList === null && z.posts.length === 0 && re.test(z.banners[0] || ""), z.banners[0]]);
    }
    const busy = world({ busy: true }); drawn(busy, sqLL(4)); await busy.api.tileAreaAsked();
    check("6f. WHAT IS REFUSED, in words, with nothing asked and nothing made: no closed area, no HOME, no fuel model, no "
          + "pattern, a survey being edited, an area out of range - and while Punch all runs it waits",
          () => refusals.every((r) => r[1]) && busy.asked.length === 0 && /Punch all is running/.test(busy.notes[0] || ""),
          () => JSON.stringify(refusals.filter((r) => !r[1])) + " | " + JSON.stringify(busy.notes));
  }

  // ── 6s-6v. a tile's lines run along its edges ─────
  {
    // 30 nm square, half a degree of latitude, its lines at 030 and a nautical mile apart, on a tank of 400 L
    const big = { ...M, full: 400, reserve: 80 };
    const tiled = async (o) => {
      const w = world({ model: big, ...(o || {}) }); drawn(w, sqLL(30));
      const p = w.api.st().pat;
      w.api.set("pat", Object.assign({}, p, { C: G.atDA(p.A, NM, 120) }));
      w.dir0 = w.api.currentPattern().direction;       // 030 as the page reads it back off A and C
      await w.api.tileAreaAsked(); await w.api.flush();
      return w;
    };
    const w = await tiled();
    const L = w.api.st().areaList || {}, rows = (L.rows || []).filter((r) => r.tile), rad = Math.PI / 180;
    const area0 = sqLL(30), midLat = B.ringMiddle(area0).lat, A0 = area0[0];
    const wantDir = T.bearingAtLat(w.dir0, A0.lat, midLat);
    // a direction on the chart, as a unit step in degrees of longitude and latitude
    const stepOf = (dirDeg, latDeg) => { const x = Math.sin(dirDeg * rad) / Math.cos(latDeg * rad), y = Math.cos(dirDeg * rad), h = Math.hypot(x, y); return [x / h, y / h]; };
    const cross = (u, v) => Math.abs(u[0] * v[1] - u[1] * v[0]);
    const stepLL = (a, b) => { const x = b.lon - a.lon, y = b.lat - a.lat, h = Math.hypot(x, y); return [x / h, y / h]; };
    check("6s. A TILE'S ROW CARRIES THE DIRECTION ITS EDGES WERE CUT AT: the lines' 030, read in the plane about the area's "
          + "middle where the tiles are cut (a little off 030: the lines are laid in a plane about the pattern's start "
          + "corner), and that middle's latitude - the same on every tile, and sent to the console with the list",
          () => rows.length >= 2 && rows.every((r) => near(r.tile.dir, wantDir, 1e-4) && near(r.tile.dir_lat, midLat, 1e-6))
                && near(w.dir0, 30, 0.01) && Math.abs(wantDir - 30) > 0.05 && Math.abs(wantDir - 30) < 0.5
                && (w.posts[0].areas.rows || []).filter((r) => r.tile).every((r) => near(r.tile.dir, wantDir, 1e-4) && near(r.tile.dir_lat, midLat, 1e-6)),
          () => JSON.stringify({ n: rows.length, wantDir, midLat, tiles: rows.map((r) => [r.tile.dir, r.tile.dir_lat]) }));

    // each tile on the card in turn, the list's carry turned to 077 meanwhile as a survey added at another direction would
    const cut = stepOf(wantDir, midLat), res = [];
    for (const id of L.order || []) {
      w.api.st().areaList.carry = { sp: 2 * NM, ang: 77 + 90, align: 0 };
      w.api.areaLoad(id, "picked");
      const s = w.api.st(), row = rows.find((r) => r.id === id), sp = w.api.currentPattern();
      const lineSkew = Math.max(...sp.lines.map((l) => cross(stepLL(l[0], l[1]), cut)));
      // the tile's own ring has an edge along the cut, and the pattern's lines lie along that edge
      const edges = row.pts.map((p, i) => [p, row.pts[(i + 1) % row.pts.length]]).filter(([a, b]) => G.distTo(a, b) > 100);
      const edgeSkew = Math.min(...edges.map(([a, b]) => cross(stepLL(a, b), cut)));
      const toEdge = Math.min(...edges.map(([a, b]) => cross(stepLL(a, b), stepLL(sp.lines[0][0], sp.lines[0][1]))));
      res.push({ id, lineSkew, edgeSkew, toEdge, dir: sp.direction, sp: sp.spacing, refusal: w.api.dirShortestRefusal(), hint: s.hint, n: sp.lines.length });
    }
    check("6t. A TILE'S LINES RUN ALONG ITS EDGES: each tile put on the card has its lines laid at the direction its row "
          + "carries, not at the one the list carries by then (077 here): on the chart every line is the same straight "
          + "direction as the cut and as an edge of the tile's own ring, to 15 m in 50 km (the plane's own change with "
          + "latitude, left in, is 90 m) - at the tiling's spacing",
          () => res.length >= 2 && res.every((q) => q.lineSkew < 3e-4 && q.edgeSkew < 1e-5 && q.toEdge < 3e-4 && near(q.sp, NM, 1)
                                                   && Math.abs(q.dir - 30) < 0.5 && q.n >= 2),
          () => JSON.stringify(res.map((q) => [q.id, q.lineSkew, q.edgeSkew, q.toEdge, +q.dir.toFixed(4), q.n, q.sp])));
    // with nothing carried (a list no survey was yet added from, its carry lost): the tile's own direction still
    w.api.st().areaList.carry = null;
    w.api.areaLoad(L.order[0], "picked");
    const bare = w.api.currentPattern(), bareSkew = Math.max(...bare.lines.map((l) => cross(stepLL(l[0], l[1]), cut)));
    check("6t2. ... and with NOTHING carried by the list a tile is still laid at its own direction and the tiling's "
          + "spacing, not seeded north-south at 5 m as an area with nothing carried is",
          () => bareSkew < 3e-4 && Math.abs(bare.direction - 30) < 0.5 && near(bare.spacing, NM, 1),
          () => JSON.stringify({ bareSkew, dir: bare.direction, sp: bare.spacing }));
    check("6u. ... AND THE SEARCH FOR THE SHORTEST DIRECTION LEAVES THEM: with a tile on the card it is refused, in words, "
          + "and the hint says whose direction the lines have; an area that is no tile, and a tile listed before the rows "
          + "carried a direction, are searched as they always were",
          () => {
            const plain = world(); drawn(plain, sqLL(4));
            const old = rows.map((r) => Object.assign({}, r, { tile: { k: r.tile.k, of: r.tile.of, line_m: 1, share: 0.5 } }));
            w.api.st().areaList.rows.splice(0, rows.length, ...old);
            w.api.st().areaList.carry = { sp: 2 * NM, ang: 77 + 90, align: 0 };
            w.api.areaLoad(L.order[0], "picked");
            const oldRefusal = w.api.dirShortestRefusal(), oldHint = w.api.st().hint, oldDir = w.api.currentPattern().direction;
            return res.every((q) => q.refusal === "A tile's lines keep the direction its edges were cut at: Shortest does not turn them."
                                    && /; its lines run along its edges, at the tiling's direction\. Set up its pattern/.test(q.hint))
                   && plain.api.dirShortestRefusal() === null && oldRefusal === null && !/along its edges/.test(oldHint) && near(oldDir, 77, 0.01);
          },
          () => JSON.stringify(res.map((q) => [q.refusal, q.hint])).slice(0, 600));

    const busy = world({ model: big }); drawn(busy, sqLL(30)); busy.api.set("searching", true);
    await busy.api.tileAreaAsked(); await busy.api.flush();
    const other = world({ model: big }); drawn(other, sqLL(30)); other.api.set("searching", true);
    other.api.set("pat", Object.assign({}, other.api.st().pat));          // ... a search for a pattern since discarded
    await other.api.tileAreaAsked(); await other.api.flush();
    check("6v. NOT TILED WHILE THE DIRECTION IS BEING SEARCHED: the tiles would be cut along lines the search is about to "
          + "turn - refused in words, nothing asked and nothing made; a search for a pattern no longer on the card does "
          + "not hold it",
          () => busy.asked.length === 0 && busy.api.st().areaList === null && busy.posts.length === 0
                && busy.banners[0] === "NOT TILED: the shortest line direction is still being searched - tile the area when the note under Direction gives it."
                && other.asked.length === 1 && (other.api.st().areaList || {}).rows.length >= 2,
          () => JSON.stringify({ banners: busy.banners, asked: [busy.asked.length, other.asked.length] }));
  }

  // ── 6i. the spacing asked for, not the one raised to fit the line cap ─────
  {
    const w = world({ confirm: false }); drawn(w, sqLL(4));
    // the default 5 m, raised to 12.4 m only so that 600 lines fill the 7.4 km (fitDefaultSpacing)
    const p = w.api.st().pat;
    w.api.set("pat", Object.assign({}, p, { C: G.atDA(p.A, 12.4, 90), spAuto: true })); w.api.set("spFit", { from: 5, to: 12.4 });
    await w.api.tileAreaAsked(); await w.api.flush();
    const log = (w.logs.find((l) => l[0] === "area_tiles") || [])[1] || {}, text = (w.asked[0] || {}).text || "";
    const w2 = world({ confirm: false }); drawn(w2, sqLL(4));
    w2.api.set("pat", Object.assign({}, w2.api.st().pat, { C: G.atDA(p.A, 12.4, 90), spAuto: false })); w2.api.set("spFit", null);
    await w2.api.tileAreaAsked(); await w2.api.flush();
    const log2 = (w2.logs.find((l) => l[0] === "area_tiles") || [])[1] || {};
    check("6i. THE SPACING ASKED FOR SIZES THE TILES: where the default spacing stands raised only so that the pattern's 600 "
          + "lines fill the whole area (5 m raised to 12.4 m), the tiles are sized at the 5 m - a tile is the area made "
          + "small enough for it; a spacing of 12.4 m the operator set is 12.4 m",
          () => log.spacing_m === 5 && / of line at 5 m spacing/.test(text) && log.n > log2.n && log2.spacing_m === 12.4
                && near(log.wpts_per_line, 12, 0.01),
          () => JSON.stringify({ log, log2, text: text.slice(0, 160) }));
  }

  // ── 6j. the list's budget ─────
  {
    const w = world();
    const many = Array.from({ length: 199 }, (_, i) => ["a" + i, sqLL(0.05, 6 + i * 0.1)]);
    w.api.importBoundaryText("many.geojson", listFile([["Big", sqLL(4, 0)]].concat(many)));
    await w.api.flush();
    const s0 = w.api.st(), cardJ = s0.areaList.card;
    w.api.set("pat", Object.assign({}, s0.pat, { C: G.atDA(s0.pat.A, SP, 90), spAuto: false })); w.api.set("spFit", null);
    w.posts.length = 0; w.banners.length = 0;
    await w.api.tileAreaAsked(); await w.api.flush();
    check("6j. A LIST THAT COULD NOT HOLD THE TILES IS NOT MADE: 200 areas listed and 2 tiles more is past the 200 a list "
          + "takes - refused in words before the question, the list as it was",
          () => cardJ === "A1" && w.asked.length === 0 && w.posts.length === 0 && w.api.st().areaList.rows.length === 200
                && w.banners[0] === "NOT TILED: the area list would hold 202 areas, more than the 200 it takes.",
          () => JSON.stringify({ card: cardJ, banners: w.banners, asked: w.asked.length }));
  }

  // ── 7. the wiring ───────────────────────────────────────────────────────────────────────────────────────────────
  {
    const up = grab("doUpload"), table = grab("renderSurveyTable"), commit = grab("commitPattern"), tooLong = grab("routeTooLong");
    check("7. THE TILE BUTTON sits in the Area row, bound to tileAreaAsked, its bubble two sentences and the manual's "
          + "section; the page takes the module's names",
          () => /<button class="ctl small" id="bnd_tile" title="TILE: cuts a survey area too large for one tank into tiles she can leave HOME for, survey and return from, and lists them on the Tiles card\. Asked first\.&#10;More: Operations manual 9\.3\.5 Tiling a large area">Tile<\/button>/.test(H)
                && H.indexOf('id="bnd_tile"') > H.indexOf('id="bnd_import"') && H.indexOf('id="bnd_tile"') < H.indexOf('id="bnd_hint"')
                && /\$\("#bnd_tile"\)\.onclick = \(\) => tileAreaAsked\(\);/.test(H)
                && /import \{ TILING, planTiles, sortieSplit, sortieNext, sortieSkippedSay, oldCutAsk, tileName, tilePlanSay, tileNoneSay, tileRefusedSay, tileRowSay, tiledSay,\s*\n\s*sortieUploadedSay, sortieToggleSay, bearingAtLat, tileDirOf, wholeNeed, tileNeededSay, lineWpts, tilesStale,\s*\n\s*tilesStaleSay, usableEnergy, tankWord, tileHomePct, tileShareNow, tilesReserve, tilesReserveSay \} from "\/static\/js\/surveytiles\.js";/.test(H));
    check("7b. UPLOAD ENDS AT A NEW SORTIE before anything is read, routed or counted: the cut is made on the plan's "
          + "waypoints (or on those from a survey) ahead of the hold's split and the waypoint limit, what is sent is a "
          + "part of the plan, and a commit marks a tile's survey - an edit keeping the mark it had",
          () => /const sortie = typeof sortieSplit === "function" \? sortieSplit\(wpsPlan, mission\.surveys\) : null;\s*\n\s*const wpsAll = sortie \? sortie\.part : wpsPlan;/.test(up)
                && up.indexOf("const wpsAll = sortie") < up.indexOf("const hold = splitAtHold(wpsAll") && up.indexOf("const hold = splitAtHold(wpsAll") > 0
                && up.indexOf("const wpsAll = sortie") < up.indexOf("if(routeTooLong(wps.length)) return;")
                && /const partial = !!\(fromSv \|\| hold \|\| sortie\);/.test(up)
                && /\.\.\.\(\(editing \? editing\.sortie === true : !!\(fromArea && fromArea\.tile\)\) \? \{sortie: true\} : \{\}\),/.test(commit)
                && /A large survey area is split by the Survey tab's TILE, on the Area row/.test(tooLong));
    check("7c. THE SURVEY'S ROW says a new sortie in its line of words and offers the Sortie button with an id of its own, "
          + "its click handed to toggleSurveySortie, and the row is redrawn when the mark changes",
          () => /\$\{\[s\.sortie === true \? "⛽ new sortie" : "", s\.hold \? "⏸ hold" : ""/.test(table)
                && /id="svr\$\{i\}_sortie" data-act="sortie" data-sv="\$\{rocEsc\(s\.id\)\}"/.test(table)
                && /\$\{s\.sortie === true \? "Sortie: on" : "Sortie: off"\}<\/button>/.test(table)
                && /\(st => st != null && st > nowK\)\(surveyStartT\(r\.s\)\), r\.s\.sortie === true\]\)/.test(table)
                && /else if\(act === "sortie"\) toggleSurveySortie\(id\);/.test(H));
  }

  // ── 8. the console ──────────────────────────────────────────────────────────────────────────────────────────────
  {
    const code = [
      "import sys, json",
      "sys.path.insert(0, sys.argv[1])",
      "import asv_console as c",
      "out = {}",
      "def plan(sortie):",
      "    return {'waypoints': [], 'lines': [], 'surveys': [{'id': 'S1', 'no': 1, 'name': 'x', 'sortie': sortie}]}",
      "def tries(f, *a):",
      "    try:",
      "        f(*a); return 'ok'",
      "    except Exception as e:",
      "        return type(e).__name__ + ': ' + str(e)",
      "out['plan_true'] = tries(c.check_plan_body, plan(True))",
      "out['plan_false'] = tries(c.check_plan_body, plan(False))",
      "out['plan_text'] = tries(c.check_plan_body, plan('yes'))",
      "out['plan_one'] = tries(c.check_plan_body, plan(1))",
      "pts = [{'lat': 43.0, 'lon': -70.0}, {'lat': 43.1, 'lon': -70.0}, {'lat': 43.1, 'lon': -70.1}]",
      "def lst(tile):",
      "    return {'v': 1, 'key': 'tiles#1', 'file': 'f', 'rows': [{'id': 'T1', 'name': 'tile 1', 'pts': pts, 'tile': tile}]}",
      "good = {'k': 1, 'of': 2, 'line_m': 91234, 'wpts': 480, 'share': 0.71, 'kind': 'fuel'}",
      "out['tile_good'] = tries(c.check_area_list, lst(good))",
      "out['tile_none'] = tries(c.check_area_list, lst(None))",
      "out['tile_bare'] = tries(c.check_area_list, lst({'k': 1, 'of': 1, 'line_m': 0, 'share': 0}))",
      "out['tile_dir'] = tries(c.check_area_list, lst(dict(good, dir=95.25, dir_lat=-42.5)))",
      "out['tile_dir0'] = tries(c.check_area_list, lst(dict(good, dir=0, dir_lat=0)))",
      "out['tile_home'] = tries(c.check_area_list, lst(dict(good, home_lat=43.07, home_lon=-70.71, reserve_pct=35, **{'from': 'whole'})))",
      "for name, bad in [('text', 'tile 1'), ('k0', dict(good, k=0)), ('k_over', dict(good, k=3)), ('of_over', dict(good, k=1, of=201)),",
      "                  ('share', dict(good, share='most')), ('nan', dict(good, line_m=float('nan'))), ('neg', dict(good, line_m=-1)),",
      "                  ('kind', dict(good, kind='coal')), ('extra', dict(good, note='x')), ('bool', dict(good, k=True)),",
      "                  ('dir360', dict(good, dir=360)), ('dir_neg', dict(good, dir=-1)), ('dir_text', dict(good, dir='095')),",
      "                  ('lat_over', dict(good, dir=95, dir_lat=91)), ('lat_nan', dict(good, dir=95, dir_lat=float('nan'))),",
      "                  ('home_lat', dict(good, home_lat=91, home_lon=0)), ('home_lon', dict(good, home_lat=0, home_lon=181)),",
      "                  ('home_text', dict(good, home_lat='43', home_lon=0)), ('from_num', dict(good, **{'from': 7})),",
      "                  ('from_long', dict(good, **{'from': 'x' * 33})), ('res_text', dict(good, reserve_pct='20')),",
      "                  ('res_neg', dict(good, reserve_pct=-1)), ('res_100', dict(good, reserve_pct=100))]:",
      "    out['tile_' + name] = tries(c.check_area_list, lst(bad))",
      "print(json.dumps(out))",
    ].join("\n");
    const r = cp.spawnSync("python", ["-c", code, APP], { encoding: "utf8", timeout: 120000 });
    let out = {};
    try { out = JSON.parse((r.stdout || "").trim().split("\n").pop()); } catch (e) { out = { crash: (r.stderr || r.stdout || String(e)).slice(-400) }; }
    check("8. THE CONSOLE TAKES THE SORTIE MARK, true or false, with a plan, and refuses one that is neither - in words",
          () => out.plan_true === "ok" && out.plan_false === "ok"
                && out.plan_text === "PlanRefused: survey S1's sortie flag must be true or false - nothing was saved"
                && /^PlanRefused: survey S1's sortie flag/.test(out.plan_one),
          () => JSON.stringify(out).slice(0, 500));
    const badKeys = ["text", "k0", "k_over", "of_over", "share", "nan", "neg", "kind", "extra", "bool",
                     "dir360", "dir_neg", "dir_text", "lat_over", "lat_nan", "home_lat", "home_lon", "home_text", "from_num", "from_long",
                     "res_text", "res_neg", "res_100"];
    check("8b. ... AND A TILE'S FIGURES WITH AN AREA LIST: its number, how many, its line, its share, its waypoints and "
          + "the kind of hull, and the line direction it was cut at with the latitude that is true at, the HOME and the RTH reserve it was sized for and the row it was cut from - a row with none is "
          + "a row; figures that are not those are refused, nothing saved",
          () => out.tile_good === "ok" && out.tile_none === "ok" && out.tile_bare === "ok" && out.tile_dir === "ok" && out.tile_dir0 === "ok" && out.tile_home === "ok"
                && badKeys.every((k) => /^AreasRefused: area T1's tile must be \{k, of, line_m, share, wpts\?, kind\?, dir\?, dir_lat\?, home_lat\?, home_lon\?, reserve_pct\?, from\?\} with k of at most 200 - nothing was saved$/.test(out["tile_" + k])),
          () => JSON.stringify(badKeys.map((k) => [k, out["tile_" + k]]).filter((x) => !/^AreasRefused/.test(x[1] || ""))) + " " + JSON.stringify([out.tile_good, out.tile_none, out.tile_bare, out.tile_dir, out.tile_dir0, out.crash]));
  }

  // ── 13. the waypoints a line, HOME moved since the tiles were cut, and Tile again ────────────────────────────────
  {
    check("13. THE WAYPOINTS A LINE BRINGS: its two ends and its turn's points - a half circle across the spacing, or "
          + "across twice the turn radius where that is wider, in arc steps, every second one where the waypoint spacing "
          + "floor is wider than a step (a plan of 18 lines at 548 m held 2,458 waypoints: 137 a line)",
          () => T.lineWpts(548.4, 14.4, 3, 4) === 146 && T.lineWpts(548.4, 14.4, 3, 0) === 290 && T.lineWpts(10, 30, 3, 0) === 34
                && T.lineWpts(90, 14.4, 3, 3) === 50 && T.lineWpts(90, 14.4, 3, 7) === 18 && T.lineWpts(0, 0, 3, 0) === 2,
          () => JSON.stringify([T.lineWpts(548.4, 14.4, 3, 4), T.lineWpts(548.4, 14.4, 3, 0), T.lineWpts(10, 30, 3, 0), T.lineWpts(90, 14.4, 3, 3),
                                T.lineWpts(90, 14.4, 3, 7), T.lineWpts(0, 0, 3, 0)]));
    const w = world({ turnWpts: true }); drawn(w, sqLL(4));
    await w.api.tileAreaAsked(); await w.api.flush();
    const log = (w.logs.find((l) => l[0] === "area_tiles") || [])[1] || {};
    check("13b THE PAGE SIZES A TILE FROM THEM: the pattern on the card has no turns until it is punched out, so the count "
          + "off it is taken only where it is the larger - 99 a line here, at 185 m between lines, where the pattern gave 12",
          () => near(log.wpts_per_line, T.lineWpts(SP, 30, 3, 1), 0.01) && near(log.wpts_per_line, 99, 0.01),
          () => JSON.stringify(log));
    const usable = T.usableEnergy(M), share = (m) => F.legEnergy(M, 2 * m, 10, 10 * 0.514444) / usable;
    let lo = 0, hi = 1e6;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (share(mid) < T.TILING.HOME_MOVED_FRAC) lo = mid; else hi = mid; }
    check("13c HOME MOVED: the fuel of the way out and back over the distance it moved, at the transit speed, as a share "
          + "of what one tank gives a sortie; the tiles are sized for another HOME from 2% on, and never on a distance, a "
          + "speed or a tank that is not known",
          () => near(T.homeMovedShare(M, 10, 5000), share(5000), 1e-12) && T.homeMovedShare(M, 10, 0) === 0 && T.TILING.HOME_MOVED_FRAC === 0.02
                && T.tilesStale(M, 10, hi + 1) === true && T.tilesStale(M, 10, lo - 1) === false && T.tilesStale(M, 10, 0) === false
                && Number.isNaN(T.homeMovedShare(null, 10, 5000)) && Number.isNaN(T.homeMovedShare(M, 0, 5000)) && Number.isNaN(T.homeMovedShare(M, 10, NaN))
                && T.tilesStale(null, 10, 1e9) === false && T.tilesStale(M, 10, NaN) === false,
          () => JSON.stringify([T.homeMovedShare(M, 10, 5000), share(5000), lo, hi]));
    check("13d ... SAID ON THE TILES CARD, with what to press - or, where the area they were cut from is not kept, what to do",
          () => T.tilesStaleSay("183 km", true) === "⚠ HOME has moved 183 km since these tiles were cut, and each tile was sized for the way out and back from "
                + "the HOME of then. From this HOME a tile may be far less than a tank, or more than one. Tile again cuts the area afresh from this HOME."
                && T.tilesStaleSay("7 km", false) === "⚠ HOME has moved 7 km since these tiles were cut, and each tile was sized for the way out and back from "
                + "the HOME of then. From this HOME a tile may be far less than a tank, or more than one. Clear tiles, put the whole area on the Survey tab's card again, and press Tile.",
          () => T.tilesStaleSay("183 km", true));
  }
  {
    // an area drawn 4 NM square: 2 tiles from a HOME at its corner. HOME is then moved far west, and the area cut again
    const home = { lat: HOME.lat, lon: HOME.lon }, w = world({ home }); drawn(w, sqLL(4));
    await w.api.tileAreaAsked(); await w.api.flush();
    const L = w.api.st().areaList, tilesNow = () => L.rows.filter((r) => r.tile), n0 = tilesNow().length, key0 = L.key;
    const far = G.atDA(HOME, 15 * NM, 270); home.lat = far.lat; home.lon = far.lon;
    w.api.areaLoad("whole", "tiles-again");
    const onCard = w.api.areaOnCard(), hint1 = w.api.st().hint;
    await w.api.tileAreaAsked(); await w.api.flush();
    const t1 = tilesNow(), order1 = L.order.slice(), q1 = (w.asked[1] || {}).text || "";
    check("13e TILE AGAIN, from a HOME 15 NM off: the area kept is put on the card and cut afresh - more tiles than from the "
          + "HOME at its corner, each sized for the new HOME and cut from the same row; the tiles of the cut before are "
          + "gone from the list and from its run order, which holds the new ones alone, and the area is still kept; the Area row "
          + "says what is on the card and what Tile does with it",
          () => n0 === 2 && onCard && onCard.id === "whole" && w.api.st().areaList === L && L.key === key0 && t1.length > 2
                && t1.every((r) => near(r.tile.home_lon, far.lon, 1e-6) && r.tile.from === "whole" && r.tile.of === t1.length)
                && order1.length === t1.length && order1.every((id) => t1.some((r) => r.id === id)) && !order1.includes("whole")
                && L.rows.filter((r) => !r.tile).map((r) => r.id).join() === "whole" && /replace it in the area list, where it stood/.test(q1)
                && hint1.startsWith("The area the tiles were cut from is on the card: \"the whole area\"") && hint1.endsWith(". Tile cuts it into tiles again, from the HOME of now."),
          () => JSON.stringify({ n0, n1: t1.length, order1, rows: L.rows.map((r) => r.id), q1: q1.slice(-200) }));
    // home again, and cut a third time: fewer tiles than the cut before, none of which may stay listed
    home.lat = HOME.lat; home.lon = HOME.lon;
    w.api.areaLoad("whole", "tiles-again");
    await w.api.tileAreaAsked(); await w.api.flush();
    const t2 = tilesNow();
    check("13f ... and a cut of FEWER tiles leaves none of the cut before listed: 2 tiles again, and the run order is those two",
          () => t2.length === 2 && L.order.length === 2 && L.order.every((id) => t2.some((r) => r.id === id)) && L.rows.length === 3,
          () => JSON.stringify({ order: L.order, rows: L.rows.map((r) => r.id) }));
    // a survey made from a tile is tagged with the tile's id: a new cut takes ids no survey in the plan is tagged with
    const ids2 = t2.map((r) => r.id);
    w.api.st().mission.surveys.push({ id: "S1", no: 1, name: "", area: L.key + "/" + ids2[0] });
    w.api.areaLoad("whole", "tiles-again");
    await w.api.tileAreaAsked(); await w.api.flush();
    const ids3 = tilesNow().map((r) => r.id);
    check("13g A NEW CUT'S TILES TAKE IDS NO SURVEY IN THE PLAN IS TAGGED WITH: the survey made from a tile of the cut "
          + "before is not taken for the survey of a tile of this one",
          () => ids2.join() === "whole.T1,whole.T2" && ids3.join() === "whole.T2-1,whole.T2-2" && !ids3.some((id) => w.api.areaInPlan().has(id)),
          () => JSON.stringify({ ids2, ids3 }));
  }

  // ── 14. tiles that keep their record (the review of 2026-12-25: D5, D6, D7) ─────
  {
    // an area drawn 4 NM square, 2 tiles; its tiles' surveys in the plan, one of them flown
    const mk = async (o) => { const w = world(Object.assign({ home: { lat: HOME.lat, lon: HOME.lon } }, o || {})); drawn(w, sqLL(4));
                              await w.api.tileAreaAsked(); await w.api.flush(); return w; };
    const again = async (w) => { w.api.areaLoad("whole", "tiles-again"); await w.api.tileAreaAsked(); await w.api.flush(); };
    const planOf = (w, ids) => { const m = w.api.st().mission, L = w.api.st().areaList;
      ids.forEach((rid, i) => { const id = "S" + (i + 1);
        m.surveys.push({ id, no: i + 1, name: "", area: L.key + "/" + rid, sortie: true });
        m.lines.push({ a: { lat: 1, lon: i }, b: { lat: 2, lon: i }, sv: id }); m.waypoints.push({ lat: 1, lon: i, sv: id }, { lat: 2, lon: i, sv: id }); }); };
    const tiles = (w) => w.api.st().areaList.rows.filter((r) => r.tile).map((r) => r.id);

    const w = await mk(); planOf(w, tiles(w)); w.progress = { S2: { done: 1, of: 1, any: true } };
    const n0 = w.asked.length;
    await again(w);
    const q = w.asked.slice(n0), m = w.api.st().mission;
    check("14. TILE AGAIN OFFERS TO REMOVE THE SURVEYS THE CUT BEFORE LEFT: after the tiling, one more question, asked in "
          + "the simulator too, naming the one never flown and the one flown; a Yes removes the first with its lines and "
          + "waypoints and keeps the second; the plan is saved once and the record written",
          () => q.length === 2 && q[0].title === "Tile the survey area" && q[1].title === "The surveys of the cut before"
                && q[1].opts && q[1].opts.always === true && q[1].text === T.oldCutAsk(["S1"], ["S2"])
                && same(m.surveys.map((s) => s.id), ["S2"]) && m.lines.every((l) => l.sv === "S2") && m.waypoints.every((p) => p.sv === "S2")
                && m.lines.length === 1 && w.changed === 1
                && same(w.logs.filter((l) => l[0] === "old_cut_removed"), [["old_cut_removed", { n: 1, kept: 1 }]])
                && w.notes.includes("1 survey(s) of the cut before removed from the plan; 1 flown stay."),
          () => JSON.stringify({ q: q.map((x) => x.title), sv: m.surveys.map((s) => s.id), changed: w.changed, notes: w.notes.slice(-2) }));

    const no = await mk(); planOf(no, tiles(no));
    no.confirm = (title) => title !== "The surveys of the cut before";
    await again(no);
    const flown = await mk(); planOf(flown, tiles(flown)); flown.progress = { S1: { any: true }, S2: { any: true } };
    const nf = flown.asked.length;
    await again(flown);
    const none = await mk(); const nn = none.asked.length; await again(none);
    check("14b. A NO LEAVES EVERY SURVEY IN THE PLAN; where each was flown nothing is asked and a note says they stay; "
          + "and where the cut before left none, nothing is asked or said",
          () => same(no.api.st().mission.surveys.map((s) => s.id), ["S1", "S2"]) && !no.changed
                && flown.asked.length === nf + 1 && same(flown.api.st().mission.surveys.map((s) => s.id), ["S1", "S2"]) && !flown.changed
                && flown.notes.includes(T.oldCutAsk([], ["S1", "S2"]))
                && none.asked.length === nn + 1 && !none.notes.some((t) => /cut before/.test(t)),
          () => JSON.stringify({ no: no.api.st().mission.surveys.map((s) => s.id), flown: flown.notes.slice(-1), none: none.asked.length - nn }));

    // a survey flown, begun, or deleted and made again while the question was up is not removed
    const race = await mk(); planOf(race, tiles(race));
    race.confirm = (title) => { if (title === "The surveys of the cut before") { race.progress = { S1: { any: true } };
        const ms = race.api.st().mission; ms.surveys[1] = Object.assign({}, ms.surveys[1]); } return true; };
    await again(race);
    const under = await mk(); planOf(under, tiles(under)); under.underWay = "S1";
    await again(under);
    check("14c. ... and a survey that was begun, or replaced, while the question was up stays, as does the one she is "
          + "under way on",
          () => same(race.api.st().mission.surveys.map((s) => s.id), ["S1", "S2"]) && !race.changed
                && same(under.api.st().mission.surveys.map((s) => s.id), ["S1"]) && under.changed === 1,
          () => JSON.stringify([race.api.st().mission.surveys.map((s) => s.id), under.api.st().mission.surveys.map((s) => s.id)]));

    // D7: a list that is full of the cut being replaced
    const full = await mk();
    const Lf = full.api.st().areaList, t0 = Lf.rows.find((r) => r.tile);
    for (let i = 0; i < 197; i++) { const id = "old" + i; Lf.rows.push(Object.assign({}, t0, { id, name: id })); Lf.order.push(id); }
    const far = G.atDA(HOME, 15 * NM, 270); full.home.lat = far.lat; full.home.lon = far.lon;
    const bf = full.banners.length;
    await again(full);
    const tf = Lf.rows.filter((r) => r.tile);
    const other = await mk(); const Lo = other.api.st().areaList, to = Lo.rows.find((r) => r.tile);
    for (let i = 0; i < 197; i++) { const id = "old" + i; Lo.rows.push(Object.assign({}, to, { id, name: id, tile: Object.assign({}, to.tile, { from: "elsewhere" }) })); Lo.order.push(id); }
    other.home.lat = far.lat; other.home.lon = far.lon;
    await again(other);
    check("14d. TILE AGAIN COUNTS ONLY WHAT IT KEEPS: a list of 200 rows, 199 of them tiles of the cut being replaced, is "
          + "cut again - the new tiles and the area, and none of the old; where those rows are another area's tiles they "
          + "are kept, counted, and the cut is refused in words",
          () => tf.length > 2 && tf.length < 199 && Lf.rows.length === tf.length + 1
                && tf.every((r) => r.tile.of === tf.length) && !full.banners.slice(bf).some((b) => /^NOT TILED/.test(b))
                && Lo.rows.length === 200 && other.banners.some((b) => /^NOT TILED: the area list would hold \d+ areas, more than the 200 it takes\.$/.test(b)),
          () => JSON.stringify({ rows: Lf.rows.length, tiles: tf.length, banners: full.banners.slice(bf).map((b) => b.slice(0, 60)), other: other.banners.slice(-1) }));
  }
  {
    // D5: a file of two areas, the first tiled; the file imported again
    const file = listFile([["Big", sqLL(4, 0)], ["Small", sqLL(0.3, 8)]]);
    const w = world();
    w.api.importBoundaryText("two.geojson", file); await w.api.flush();
    const s0 = w.api.st();
    w.api.set("pat", Object.assign({}, s0.pat, { C: G.atDA(s0.pat.A, SP, 90), spAuto: false })); w.api.set("spFit", null);
    await w.api.tileAreaAsked(); await w.api.flush();
    const L1 = w.api.st().areaList, tiles1 = L1.rows.filter((r) => r.tile).map((r) => r.id), order1 = L1.order.slice(), key1 = L1.key;
    w.api.st().mission.surveys.push({ id: "S1", no: 1, name: "", area: key1 + "/" + tiles1[0] });
    w.api.areaAct("dn", order1[0]);                          // the order he set: the first tile moved one place later
    const order2 = w.api.st().areaList.order.slice();
    w.banners.length = 0; w.posts.length = 0;
    w.api.importBoundaryText("two.geojson", file); await w.api.flush();
    const L2 = w.api.st().areaList, posted = w.posts.find((b) => b.areas) || {};
    check("14e. THE SAME FILE IMPORTED AGAIN KEEPS ITS TILES: the tiles cut from one of its areas are listed still, in "
          + "the order set, with the tile's survey still found in the plan; the area they were cut from stays out of the "
          + "run order; the banner says so, and the console is sent the list with them",
          () => tiles1.length >= 2 && L2 !== L1 && L2.key === key1
                && same(L2.rows.filter((r) => r.tile).map((r) => r.id).sort(), tiles1.slice().sort())
                && same(L2.order, order2) && !L2.order.includes("A1") && L2.order.includes("A2") && L2.rows.some((r) => r.id === "A1")
                && w.api.areaInPlan().has(tiles1[0])
                && /: the list that was here, read again - its order kept, and its \d+ tile\(s\)/.test(w.banners.join(" | "))
                && posted.areas && posted.areas.rows.length === L2.rows.length,
          () => JSON.stringify({ tiles1, order2, order: L2.order, rows: L2.rows.map((r) => r.id), banner: w.banners.join(" | ").slice(0, 200) }));
    // another file is another list: its tiles are not carried to it
    w.api.importBoundaryText("other.geojson", listFile([["Big", sqLL(4, 0)], ["Else", sqLL(0.3, 9)]])); await w.api.flush();
    const L3 = w.api.st().areaList;
    check("14f. ... and another file is another list: no tile is carried to it, and its areas are listed in its own run",
          () => L3.key !== key1 && !L3.rows.some((r) => r.tile) && same(L3.order.slice().sort(), ["A1", "A2"]),
          () => JSON.stringify({ rows: L3.rows.map((r) => r.id), order: L3.order }));
  }

  // ── 9. the shipped vessels ──────────────────────────────────────────────────────────────────────────────────────
  {
    const dir = path.join(APP, "vessels"), res = [];
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
      const v = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), sp = (v.propulsion || {}).speeds_kn || {};
      const model = F.energyModel(v, sp.high);
      if (!model) { res.push([f, "no model", false]); continue; }
      // an area a tenth of her full-speed range on a side, its near corner a fiftieth of it from HOME
      const hours = (model.full - model.floor - model.reserve) / model.rateAt(sp.high), range = hours * sp.high * NM;
      const side = range / 10, off = range / 50, sv = sp.survey || sp.mid || sp.high / 2;
      const r = T.planTiles({ ring: boxEN(off, 0, off + side, side), holes: [], home: { e: 0, n: 0 }, lineBearingDeg: 0, spacingM: side / 200,
                              model, transitKn: sp.high, surveyKn: sv, turnKn: sp.low || sv, turnRadiusM: 5, wptsPerLine: 12, maxWpts: 20000, maxLines: 600 });
      res.push([f, r.error || (r.tiles.length + " tiles, " + r.tiles.map((t) => t.share.toFixed(2)).slice(0, 3).join(" ")),
                !r.error && r.tiles.length >= 2 && r.tiles.every((t) => t.share <= 0.9 && t.lines <= 600)
                && Math.abs(r.tiles.reduce((a, t) => a + t.areaM2, 0) - side * side) < 1]);
    }
    check("9. EVERY SHIPPED VESSEL'S OWN FUEL LAW SIZES TILES: an area of 200 lines a tenth of her range on a side is cut "
          + "into tiles that each fit a sortie and together are the area - diesel and battery hulls alike",
          () => res.length >= 3 && res.every((x) => x[2]), () => JSON.stringify(res.map((x) => [x[0], x[1]])));
  }

  console.log(fails ? "\n" + fails + " CHECK(S) FAILED of " + ran : "\nall " + ran + " checks passed");
  __finished = true;
  process.exit(fails ? 1 : 0);
})();
