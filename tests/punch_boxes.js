// tests/punch_boxes.js - Punch Out over a survey area wider than one chart read: the chart read in boxes for the punch
// alone, the lines trimmed against every box, and lines never trimmed not sent.
//
// Item 2 of the corrective plan of 2026-12-21, priority 1 ("runs that start unsafely or run blind"): "Punch Out for
// areas over 2.0°. Read the chart in tiles of 2.0° or less, or refuse Start until the area is split. Today the refusal
// is only a history note." Where: "`ENC_MAX_SPAN_DEG` and the span check in `asv_console.py`". The finding, from the
// watches of the T01 Wilkinson Basin run of 19-20 Dec: "T01's lines ran untrimmed" - "Punch Out reads at most 2.0°, so
// T01's lines (2.10° × 1.27°) were never trimmed against the chart".
// (The 2.10° × 1.27° was the READ that punch asked for: T01's own lines span 1.29° × 1.21° by the run's session log,
// joined to the model's box round the port the console had started at - 8b's case. `T01` below is a box of the read's
// size, wider than one read by itself: the other case.)
//
// DRIVEN: static/js/punchboxes.js directly; then the page's own punchOut, punchNow, punchChartOwn, ensureNogoArea,
// corridorAsk, encReadMs, updatePatReadout, judgeRedHops, commitPattern, untrimmedSurveys, untrimmedRefusal and
// renderSurveyTable in worlds of their own, with the real keep-out model, clip, seabed walk and turn code under them.
// What a world stands in for is what the punch only reads or writes: the console's /api/enc (a chart given whole, served
// as the console serves a box - every feature that reaches into it, whole), the model's own read (refreshNogo,
// recorded), the banner, the notes, the session log and the clock.
//
//   1-1e    the boxes (punchBoxes): a 2.10° box in two, each the console's limit or less, the seam on a tile line, no tile
//           read for two boxes, the whole box held; the count for other sizes; the cap; the seam left even where a
//           tile line would not fit
//   2-2c    one list of the boxes' features (featureIdentity, mergeBoxFeatures): a feature both boxes hold kept once,
//           a newer update's copy the chart, a cut piece its own, a feature with no object id by its geometry
//   3-3b    the unread squares as one list, the lines that run through one and the box that holds those squares
//           (mergeSquares, linesThrough)
//   4       the words, each exactly
//   5-5e    a 2.10° area punched: two boxes asked, the lines trimmed in both and at the seam, the summary says the boxes,
//           the model, the chart drawn and the model's read untouched, the folds handed the boxes' features
//   6-6d    the same rules as one box: the runs and the joins are the single read's - with the standoff of a set, a
//           fairway the lines span, Max depth, and Shipping channels unchecked
//   7-7d    the seam: a seabed area both boxes hold makes no false float, a float across the seam is found and the
//           lines cut round it
//   8-8d    a normal-size area is read into the model as before; one that only the water already read makes too
//           wide (T01's own case) is read in one box for the punch alone, and its banner says why; the model's own
//           read that did not land is said under the card too
//   9-9e    the cap: nothing asked, NOT trimmed in the banner and on the card while the drawing lies there, Add to
//           plan's row and Upload's refusal
//   10-10j  a box that cannot be read: no answer within the box's own bound, the console's failure, its refusal, a
//           read that failed with no chart - NOT trimmed, nothing cut, the boxes after it not asked; a box no chart
//           covers is a read, and the lines through it are said, with where; a press of Punch Out asks again for
//           squares that failed and for an older chart; no chart in any box is no coverage
//   11-11f  while it reads: the banner, the line under the card box by box, the page's turns, a drawing moved
//           meanwhile; the read kept for the next punch, asked again for other water or another floor, dropped at
//           Reset; a clip cut on the boxes never served to a punch on the model
//   12-12c  the clip handed back between lines; the operator's change stops it, the chart image's runs it again
//   13      the red hops of a punch on a boxes read are not put to Upload's router
//   14-14b  the record
//   15-15b  the outline's model and the chart-image fold take the boxes' features
//   16-16d  the surveys never trimmed and wider than one read, and Upload's refusal of them, before anything is read
//   17-17c  the survey's row
//   18      an area of T01's lines - 344 of them, 15,000 km - in a box wider than one read: two boxes of synthetic
//           features, and its clip's time
//   19-19c  a blocked hop of a punch on a boxes read: its blockers outlined in the boxes' own frame, and its banner's
//           words for the hop
//
//   node tests/punch_boxes.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// ASV_HTML and PUNCHBOXES_JS point this at SIDECAR copies for a mutation run. The sidecar of the module must sit in a
// copy of static/js.
//
// PROVEN BY MUTATION: 130 seeded faults, one at a time in sidecar copies of static/ (never the real files), all
// caught - 31 in static/js/punchboxes.js (M) and 99 in static/asv.html (P, X). Each line: the fault, then the checks
// that failed. X01 is caught by a suite that already pinned punchOut's text.
//   M01  the cap raised to 8 -> 1d, 4, 9, 9b, 9c, 9d, 14, 14b, 16, 16c
//   M02  one box whatever the size -> 1c, 1d, 4, 9, 9b, 9c, 9d, 14b, 16, 16c
//   M03  the seam never on a tile line -> 1b, 1e, 5, 7d, 10, 10b, 10c, 10e, 10f, 10j, 14, 14b
//   M04  the seam on a tile line though a box then does not fit -> 1c, 1e
//   M05  the outer edges rounded to the nearest, not outward -> 1b, 5, 10i, 10j, 11c, 11d, 12c
//   M06  a part of the limit plus a hair let through -> 1c, 1e
//   M07  more boxes than the cap still handed out -> 1d, 9, 9b, 9c, 9d, 14b, 16, 16c
//   M08  the features not made one list (every copy kept) -> 2, 2b, 2c, 7, 7b, 7c, 14, 18
//   M09  a newer update's copy not taken -> 2b
//   M10  an OLDER update's copy taken -> 2b
//   M11  the update part of a cell's id kept in the identity -> 2b
//   M12  the edition dropped from the identity -> 2b
//   M13  the band not in the identity -> 2c
//   M14  the class not in the identity -> 2c
//   M15  a cut piece not told from another piece -> 2c
//   M16  every feature with no id taken for one -> 2c
//   M17  the same unread square kept twice -> 3
//   M18  a square's failed read not kept when its first copy said no chart -> 3
//   M19  a line counted only where an end lies in the square -> 3b, 10g, 10i
//   M20  the failed squares counted as no chart -> 3b, 10g
//   M21  the size rounded to the nearest, not up -> 4
//   M22  the parts to split into always two -> 4
//   M23  a word of the banner while it reads -> 4, 11
//   M24  the way on after a failed square's read -> 4, 10g
//   M25  Upload's refusal: the way on for an area past the cap -> 4, 9d, 16b, 16c
//   M26  a box of exactly the limit taken for wider than one read -> 16, 16b, 16c, 17
//   M27  the place rounded inward -> 4, 10f, 10g, 10i
//   M28  the place's hemispheres swapped -> 4, 10f, 10g, 10i
//   M29  the box of every unread square, not of those a line runs through -> 3b
//   M30  the banner of an area the model's water makes too wide says it is wider than a read -> 4, 8c
//   M31  TRIMMED IN PART does not say where -> 4, 10f, 10g, 10i
//   P01  punchOut never asks for the boxes read -> 5, 5b, 5c, 5d, 5e
//   P02  the boxes read only where the survey's own box is too wide -> 8b, 8c
//   P03  the boxes read though the model holds the survey -> 6, 6a, 6b, 6c, 6d, 7c, 11f
//   P04  the boxes read for every survey -> 6, 6a, 6b, 6c, 6d, 7c, 8, 8c, 8d, 11f, 13
//   P05  the boxes read written into the model's features -> 5d, 5e, 8b, 18
//   P06  the boxes read written into the chart drawn -> 5d, 8b, 18
//   P07  the model's own read asked as well -> 5d, 8b, 9, 10b, 18
//   P08  the boxes asked at no floor -> 5, 11d
//   P09  a box waited for the half minute of a status ask -> 10, 10b, 10c
//   P10  a box that could not be read passed over -> 10b, 10c, 10d, 10e, 14b
//   P11  the console's failure taken for an answer -> 10d, 14b
//   P12  the console's refusal of a box taken for a read -> 10e
//   P13  a read that failed with no chart taken for a sea with no chart -> 10e
//   P14  a box no chart covers taken for one that could not be read -> 10f, 10h
//   P15  a box given up not said as one to ask again -> 10b, 10c, 10d
//   P16  the boxes not asked said as none -> 10d
//   P17  an area past the cap read as far as the cap -> 9, 9b, 9c, 9e, 14b
//   P18  what to do about an area past the cap not said -> 9, 9b
//   P19  the banner's own way on for the cap dropped -> 9
//   P20  the read never kept -> 10i, 10j, 11c, 11d, 12c
//   P21  the read kept for water it does not hold -> 11d
//   P22  the read kept for another floor -> 11d
//   P23  Reset leaves the read -> 11d
//   P24  a read that found no chart kept -> 10h
//   P25  a drawing moved while its chart is read not noticed -> 11e
//   P26  a drawing moved while its chart is read: the punch goes on -> 11e
//   P27  no banner while it reads -> 8c, 11
//   P28  the line under the card not written -> 11
//   P29  the seconds counted from the first box -> 11
//   P30  the seconds never counted on -> 11
//   P31  no turn given to the page between boxes -> 11b
//   P32  the seabed walked box by box -> 7b, 7c, 7d
//   P33  the seabed's gaps not carried as features -> 7b, 7c
//   P34  the seabed walked though a box lacks a seabed layer -> 7d
//   P35  the boxes' features joined end to end, every copy kept -> 7, 7b, 7c, 14, 18
//   P36  the punch cut in the model's frame -> 5, 5c, 5e, 6, 6a, 6b, 6c, 6d, 7c, 12, 12c, 14, 18
//   P37  the coverage model built from the model's features -> 5b, 6, 6a, 6b, 6c, 6d, 7b, 7c, 8b, 10f, 18
//   P38  the turn model built from the model's features -> 6a
//   P39  the channels a line spans read off the model's features -> 6, 6a, 6b, 6c
//   P40  the fold not handed the boxes' features -> 5e
//   P41  the fold lays the tracks from the model's features whatever it is handed -> 15b
//   P42  the outline's model built from the model's features whatever it is handed -> 15
//   P43  the outline's model not handed the punch's chart -> 15
//   P44  a punch on a boxes read stopped at its first pause between joins -> 5, 5c, 5e, 6a, 12, 12c, 18
//   P45  the clip's memo does not name the boxes read -> 11f
//   P46  the clip never handed back -> 12, 12b, 12c
//   P47  a change during the clip's pause not asked about -> 12b, 12c
//   P48  the operator's change during the clip run again -> 12b
//   P49  the chart image's change during the clip not noticed -> 12c
//   P50  a setting changed during the clip not noticed -> 12b
//   P51  the punch does not say it was cut on a boxes read -> 13
//   P52  the red hops of a boxes punch put to Upload's router -> 13
//   P53  the summary says the model's band on a boxes read -> 5c, 8b, 10j
//   P54  the summary does not say the chart image is not compared -> 5c, 10j
//   P55  the lines through unread water not said under the card -> 10f
//   P56  TRIMMED IN PART never raised -> 10f, 10g, 10i
//   P57  the unread squares not counted against the lines -> 10f, 10g, 10i
//   P58  the failed squares left off the unread list -> 10g, 10i
//   P59  the read not recorded -> 7, 7b, 7d, 8c, 14, 18
//   P60  the punch not recorded -> 10f, 10g, 10j, 14, 18
//   P61  a failed box not recorded -> 14b
//   P62  an area past the cap not recorded -> 14b
//   P63  a drawing moved meanwhile not recorded -> 11e
//   P64  the line under the card goes back to Punch Out / Add to plan -> 8d, 9b, 10c, 10e
//   P65  the NOT TRIMMED line not in the warning color -> 9b
//   P66  the NOT TRIMMED line kept for a drawing that moved -> 9e
//   P67  the NOT TRIMMED line kept after the chart was read -> 10c2
//   P68  a punched survey however wide taken for never trimmed -> 16, 16b, 16c, 16d, 17, 17b
//   P69  a plan from before surveys were kept taken for never trimmed -> 16, 16b, 16c, 17
//   P70  a survey one read holds taken for never trimmed -> 16, 16b, 16c, 17
//   P71  a survey past the cap not told from one a punch can read -> 9d, 16, 16c
//   P72  Upload refused for a survey that is not in the part sent -> 16b
//   P73  Upload never refused -> 9d, 16b, 16c, 16d
//   P74  the refusal not noted -> 16b
//   P75  the refusal not recorded -> 16b, 16c
//   P76  the other surveys of the part not named -> 16c
//   P77  doUpload does not ask -> 16d
//   P78  doUpload asks after the plan's distance -> 16d
//   P79  the row does not carry the tag -> 17, 17b
//   P80  the row's tip does not say it -> 17
//   P81  the table not drawn again when only the survey's own box changed -> 17c
//   P82  an area wider than a read by itself said as one the model's water makes too wide -> 11
//   P83  an area the model's water makes too wide not said as that -> 8c
//   P84  the joined box not recorded -> 8c
//   P85  a punch whose read did not land not kept for the card's line -> 8d, 9b, 9e, 10c, 10e
//   P86  the card's line kept for a read in boxes only -> 8d
//   P87  the card's line without the way on for the cap -> 9b
//   P88  the card's line does not say a late read is asked again -> 8d, 10c
//   P89  a press does not ask again -> 10i, 10j
//   P90  a press asks again whatever the read kept holds -> 10i
//   P91  a press does not ask again for squares that failed -> 10i
//   P92  a press does not ask again for an older chart -> 10j
//   P93  a press asks again for water no chart covers -> 10i
//   P94  an older chart in a box not kept on the read -> 10j
//   P95  an older chart not said by the punch -> 10j
//   P96  an older chart not counted in the record -> 10j
//   P97  where the unread water lies not recorded -> 10f
//   X01  the turns' channel water read off the model's features -> tests/turn_channel.js 10, 15
//   X02  the outline's needs rungs not handed the punch's chart -> 15
// AND SEVEN MORE for 19-19c (S), the two faults the check of this change found before it was committed:
//   S01  the hop's blockers handed to setViolations without the punch's frame -> 19
//   S02  violationFromReason reads every shape in the model's frame -> 19b
//   S03  setViolations draws nothing without a model, frame or no frame -> 19b
//   S04  setViolations does not pass its frame on -> 19b
//   S05  the hop sentence always "put to Upload's own router now" -> 19c
//   S06  the hop sentence always "left to Upload" -> 19c, tests/turn_refusal.js 7b
//   S07  a refused turn's blockers handed without the punch's frame -> tests/turn_channel.js 13
//
// NOTE: the page's script is <script type="module">, which runs STRICT; these functions are evaluated strict here.

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 4).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
// ⚠ A HANG MUST REPORT TOO: an await nothing resolves empties the event loop and Node exits 0 in silence.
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
const PUNCHBOXES_JS = process.env.PUNCHBOXES_JS || path.join(__dirname, "..", "static", "js", "punchboxes.js");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const SERVER = fs.readFileSync(path.join(__dirname, "..", "asv_console.py"), "utf8");
const PB = require(PUNCHBOXES_JS);
const G = require("../static/js/geodesy.js");
const U = require("../static/js/units.js");
const S = require("../static/js/state.js");
const T = require("../static/js/turns.js");
const GEOM = require("../static/js/geometry.js");
const GU = require("../static/js/guard.js");
const PS = require("../static/js/passage.js");
const C = require("../static/js/chart.js");
const SV = require("../static/js/surveys.js");
const SK = require("../static/js/skin.js");
const CS = require("../static/js/chartsource.js");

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
const settle = async (n) => { for (let i = 0; i < (n || 50); i++) await new Promise((r) => setImmediate(r)); };
const num = (re, src) => +((src || H).match(re) || [])[1];
const MAX_SPAN = num(/^const ENC_MAX_SPAN_DEG = ([\d.]+);/m), TILE_DEG = num(/^const ENC_READ_TILE_DEG = ([\d.]+);/m);
const SERVER_SPAN = num(/^ENC_MAX_SPAN_DEG = ([\d.]+)/m, SERVER), SERVER_TILE = num(/^ENC_TILE_DEG = ([\d.]+)/m, SERVER);

// ── THE WATER: a box of the read T01's punch asked for, 2.10 x 1.27 degrees ────────────────────────────────────────────────────────────────────────�
const T01 = { W: -70.60, S: 42.00, E: -68.50, N: 43.27 };
const SEAM = -69.5;                                          // the tile line nearest the middle of that box
// ... and a STRIP of it for most checks: the box's width and T01's line spacing, its first fifteen lines. (A punch joins its
// runs with turns and routed hops; what it is asked here is the chart it cuts them against, which fifteen lines ask as
// well as 344. Check 18 punches the whole of an area of T01's lines.)
const STRIP = { W: T01.W, S: T01.S, E: T01.E, N: 42.052 };
const SPACING = 411;                                         // T01's line spacing, m
const lineLat = (k) => STRIP.S + k * SPACING / 111320;       // line k of the strip, from the south
const ll = (lat, lon) => ({ lat, lon });
const rectLL = (W, Sx, E, N) => [[W, Sx], [E, Sx], [E, N], [W, N], [W, Sx]];
const poly = (role, cls, band, oid, ring, props, holes) => ({ role, cls, band, oid, props: props || {},
  geometry: { type: "Polygon", coordinates: [ring].concat(holes || []) } });
const land = (oid, W, Sx, E, N, band) => poly("land", "Land_Area", band || "enc_coastal", oid, rectLL(W, Sx, E, N));
const shoal = (oid, W, Sx, E, N, band) => poly("depth_area", "Depth_Area", band || "enc_coastal", oid, rectLL(W, Sx, E, N), { DRVAL1: 0, DRVAL2: 2 });
const deep = (oid, W, Sx, E, N, band, holes) => poly("depth_area", "Depth_Area", band || "enc_coastal", oid, rectLL(W, Sx, E, N), { DRVAL1: 50, DRVAL2: 200 }, holes);
const fairway = (oid, W, Sx, E, N) => poly("fairway", "Fairway_area", "enc_coastal", oid, rectLL(W, Sx, E, N));
const geomBox = (g) => { let W = 1e9, Sx = 1e9, E = -1e9, N = -1e9;
  const walk = (c) => { if (typeof c[0] === "number") { W = Math.min(W, c[0]); E = Math.max(E, c[0]); Sx = Math.min(Sx, c[1]); N = Math.max(N, c[1]); } else c.forEach(walk); };
  walk(g.coordinates); return { W, S: Sx, E, N }; };
/** The console's tiles for a box, by its own rule (asv_console.py _enc_tiles). */
const tilesOf = (b) => { const d = SERVER_TILE, out = [];
  const i0 = Math.floor(b.W / d), i1 = Math.floor(b.E / d - 1e-12), j0 = Math.floor(b.S / d), j1 = Math.floor(b.N / d - 1e-12);
  for (let j = j0; j <= Math.max(j0, j1); j++) for (let i = i0; i <= Math.max(i0, i1); i++) out.push(i + "," + j);
  return out; };
const boxOfUrl = (u) => { const v = new URL("http://x" + u).searchParams.get("bbox").split(",").map(Number); return { W: v[0], S: v[1], E: v[2], N: v[3] }; };
/**
 * THE CONSOLE'S ANSWER FOR A BOX, as asv_console.py fetch_enc_layered makes it: every feature that reaches into the box,
 * WHOLE; the squares no chart covers (`o.unread`) and those whose chart could not be read (`o.failed`), each cut to
 * the box; the finest band present, or none.
 */
function answer(chart, b, o) {
  o = o || {};
  const feats = chart.filter((f) => { const g = geomBox(f.geometry); return !(g.W > b.E || g.E < b.W || g.S > b.N || g.N < b.S); });
  const cut = (rs) => (rs || []).map((r) => [Math.max(r[0], b.W), Math.max(r[1], b.S), Math.min(r[2], b.E), Math.min(r[3], b.N)])
    .filter((c) => c[0] < c[2] && c[1] < c[3]);
  const bands = ["enc_harbour", "enc_approach", "enc_coastal", "enc_general"].filter((k) => feats.some((f) => f.band === k));
  const d = { band: bands[0] || null, bands, layered: true, features: feats.map((f) => JSON.parse(JSON.stringify(f))),
              partial: [], unread: cut(o.unread), unread_failed: cut(o.failed), min_depth: 0, tiles: tilesOf(b).length };
  if (!d.band) d.note = "no ENC coverage here";
  return d;
}
const reply = (d, status) => ({ status: status || 200, json: async () => d });
/** A chart service that answers every box from `chart`. */
const serve = (chart, o) => (u) => reply(answer(chart, boxOfUrl(u), o));

// ── THE PAGE'S OWN PUNCH, IN A WORLD ─────────────────────────────────────────────────────────────────────────────�
const PAGE_FUNCS = ["punchOut", "lateKeeps", "currentPattern", "surveyPattern", "patSourceLines", "boundaryActive", "clipLine",
  "patStrikeKey", "strikeKeyChart", "punchSpeedSig", "activeStruck", "keptRuns", "distToRunM", "isStruckRun", "runMid", "extendLead", "runWithLeads", "patCoverSeg", "patCoverMid",
  "patIdentSeg", "trimEnd", "judgeJoin", "patClipBufM", "patClipKey", "bandWord",
  "makesWayKey", "slowestMakingWayKey", "setMsNow", "sogHull", "isSogKey",
  "patLeadTotal", "leadMetres", "leadInM", "leadOutM", "easeLsM", "roleSpeed", "roleSpeedMS", "depthRange",
  "kindsSummary", "emptyPunchRefusal", "isStepKey", "spdTxt", "spdAtTxt", "slowestSelectableKey", "punchRefusal", "patNoChartHere", "patPlaceKey", "punchUnfinishedSay",
  "patternWaypoints", "commitPattern", "areaOnCard", "resetPattern", "updatePatReadout", "flushRepunch", "punchNow",
  "dropStruckFromPunch", "strikeSelectedRun", "scheduleRepunch", "applyWaterOffset",
  "punchCutNow", "notePunchMargin", "punchMarginMax", "holdStepUp", "takePunchHold", "refreshPunchHold",
  "judgeRedHops", "redBlocks", "punchBlockers", "patCoverLenM", "patCoverTotalM", "pickStrike", "uploadDryRun",
  "punchCutStale", "startClearing", "runClearing", "finishClearing", "endClearing", "stopClearingFor", "clearingTick",
  "renderClearRow", "punchOutPressed", "routeKoId",
  "heldCutAfterRead", "releasePunchHold", "strikeKeyChange", "forgetClearingStrikes", "unblockSurvey",
  "surveysUploadBlocked", "noteSurveyUpdated",
  "liveCut", "punchWaterM", "punchLevelSay", "fmtLevel", "refreshPunchLevel", "readPunchLevel", "punchLevelKey",
  "punchFlightM", "flightWindow", "punchPreM", "waterAlongRead", "samplePts", "sectionLevel",
  "punchLevelFor", "settlePunchLevel",
  "turnTimeFactor", "flightOwnM", "punchFlownM", "punchFlightOutgrewRead",
  "uploadTideRisk", "lineOfLeg", "onLineM",
  "koAtLevel", "surveyRouteLevel", "surveyCutM", "surveyLegKos", "atWaterLevel", "planLegReasons", "planLegLevelsSay", "planShutIn",
  "punchStartT", "cutWaits", "punchStartSay", "cardRouteLevel", "commitWaitsForStart", "surveyStartT", "surgeWhen", "clockHMS",
  "renderTideStrip", "tideStripSvg", "tideStripSay",
  "windowSelects", "punchHighNow", "punchDrawnM", "punchOwnM", "horizonHigh", "deferPastDuration", "deferSay",
  "srcLineOf", "deferTimeKey", "deferredRecord", "deferredFit", "deferredCutSay",
  "patSourceAll", "patOnlyIdx", "patSourceIdx",
  // THE CHART IN BOXES (2026-12-21), the model's own read beside it, and an area's lines
  "encBbox", "ensureNogoArea", "encSpanRefusal", "encReadMs", "corridorAsk", "corridorReply", "corridorFailure",
  "punchOwnDrop", "punchOwnNote", "punchNotTrimmed", "punchOwnAskAgain", "punchBoxAsk", "chartFeatures", "chartReplyWhy", "damagedSay", "punchChartOwn",
  "untrimmedSurveys", "untrimmedRefusal",
  "clipToPoly", "planRef", "areaRingGrid", "areaHoleGrids", "deferOutlineKo", "deferHighDR", "patUnpunchedRuns", "areaPattern"];
const PAGE_DECLS = [/^let areaList = null, [^;]*;/m, /^const NO_LEAD = [^;]*;/m, /^const LEAD_GIVE = [^;]*;/m, /^const MAX_SURVEY_LINES = [^;]*;/m,
  /^const DEFER_TIME_MAX = [^;]*;/m, /^const SURVEY_DEFERRED_MAX = [^;]*;/m,
  /^const LEAD_MAX_M = [^;]*;/m, /^const REPUNCH_DELAY_MS = [^;]*;/m, /^const TIDE_REBUILD_M = [^;]*;/m,
  /^const TRIM_MAX_M = [^;]*;/m, /^const JUDGE_RUN_M = [^;]*;/m, /^const SPEED_ROLES = [^;]*;/m,
  /^const _eqLL=[^;]*;/m,
  /^let punchHold = [^;]*;/m, /^const PUNCH_HOLD_STEP_M = [^;]*;/m, /^const PUNCH_HOLD_WINDOW_MS = [^;]*;/m,
  /^let punchMarginSeen = [^;]*;/m, /^const hopVerdicts = [^;]*;/m, /^let clr = [^;]*;/m,
  /^const CLEAR_CAP_STRIKES = [^;]*;/m, /^const CLEAR_CAP_FRAC = [^;]*;/m, /^const CLEAR_STALE_MAX = [^;]*;/m,
  /^const CLEAR_FLASH_MS = [^;]*;/m, /^const clearPause = [^;]*;/m, /^const HOP_ASK_CHUNK = [^;]*;/m,
  /^let runUnsafe = [^;]*;/m, /^let unblockDone = [^;]*;/m, /^const PUNCH_SLICE = [^;]*;/m,
  /^let punchLevel = [^;]*;/m, /^let punchFlown = [^;]*;/m, /^const PUNCH_FLIGHT_SLACK = [^;]*;/m, /^const PUNCH_FLIGHT_REREAD = [^;]*;/m, /^const PUNCH_LEVEL_TTL_MS = [^;]*;/m, /^const PUNCH_LEVEL_SETTLE = [^;]*;/m, /^const PUNCH_LEVEL_RETRY_MS = [^;]*;/m, /^const WATER_WINDOW_MAX_H = [^;]*;/m,
  /^const WATER_SAMPLE_M = [^;]*;/m, /^const WATER_ALONG_MAX_PTS = [^;]*;/m, /^const WATER_ETA_SLACK = [^;]*;/m,
  /^const WATER_WINDOW_PAD_S = [^;]*;/m, /^const WATER_ALONG_TIMEOUT_MS = [^;]*;/m, /^const LINE_MATCH_M = [^;]*;/m,
  /^const KO_LEVEL_KEEP = [^;]*;/m, /^const koLevelKept = [^;]*;/m,
  /^const ENC_MAX_SPAN_DEG = [^;]*;/m, /^const ENC_READ_MIN_MS = [^;]*;/m, /^const ENC_READ_TILE_DEG = [^;]*;/m,
  /^const CORRIDOR_ASK_MS = [^;]*;/m, /^const CHART_READ_GONE_MS = [^;]*;/m, /^const bbUnion = [^;]*;/m,
  /^let punchOwn = [^;]*;/m, /^let punchOwnSeq = [^;]*;/m, /^let punchOwnSaid = [^;]*;/m,
  /^const DAMAGED_BANNER = [^;]*;/m, /^const AREA_SLIVER_M = [^;]*;/m, /^const AREA_EDGE_M = [^;]*;/m, /^let areaHoleMemo = [^;]*;/m, /^let areaGridMemo = [^;]*;/m];

const O = { lat: (T01.S + T01.N) / 2, lon: (T01.W + T01.E) / 2 };
function makeWorld(opts) {
  const o = opts || {};
  const els = {};
  const log = { banners: [], notes: [], saves: 0, violations: [], client: [], actions: [], rows: [], hints: [], enc: [],
                refresh: [], ink: [], folds: [], turns: 0, intervals: [] };
  const fakeEl = (id) => {
    const el = { id, value: "", disabled: false, title: "", style: {}, children: [],
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
      appendChild(c) { this.children.push(c); return c; }, focus() {} };
    let txt = "";
    // (every word written under the card is kept: what the operator read while the chart was read)
    Object.defineProperty(el, "textContent", { get: () => txt, set: (v) => { txt = v; if (id === "#sp_hint") log.hints.push(String(v)); } });
    return el;
  };
  const $ = (s) => els[s] || (els[s] = fakeEl(s));
  const document = { activeElement: null, createElement: (t) => fakeEl(t), createTextNode: (t) => ({ textContent: t }) };
  const HOOK = { planOffThread: null, legPath: null, asked: 0, enc: o.enc || null };
  const SRV = { status: o.status || {} };
  // eslint-disable-next-line no-new-func
  const W = new Function("G", "U", "ST", "S", "T", "PS", "C", "GU", "GEOM", "SV", "SK", "CS", "PB", "$", "document", "log", "HOOK", "CO", "O",
    "\"use strict\";\n"
    + "const {azTo, distTo, atDA, llEN, fromEN, toEN, planeFrame, M_PER_DEG_LAT} = G; const {fmtDist, fmtDur, fmtLL} = U; const {V, nogo, sea} = ST;\n"
    + "const {MAX_HALF_M, SKEW_LIMIT_DEG, minTurnRadiusM, shortenSeg, SPEED_CMD_LATENCY_S, easeOffered} = T;\n"
    + "const {turnWithRetry, joinBreaches} = T; const {acrossTrackM, bboxContains, ringGrid, segInt, pinp, lerpLL} = GEOM; const {slowLaw, slowLeadM} = CO;\n"
    + "const {channelLaneRoute, channelSpanKeepouts, channelTurnKeepouts, junctionKnot, pruneJunctionKnots,"
    + " regionOrder, routeAround, routePlan} = PS;\n"
    + "const {blocked, buildKeepouts, firstBlockAlong, legReason, legReasons, effectiveWaterOffset, nogoDR, readableFeatures} = C;\n"
    + "const {surveyEntries, surveyLabel} = SV; const {skinOverHarbour, skinGapFeature} = SK; const {sourceSay} = CS;\n"
    + "const {PUNCH_MAX_BOXES, punchBoxes, mergeBoxFeatures, mergeSquares, linesThrough, widerThanRead, punchReadingSay,"
    + " punchReadingLine, punchOverSay, punchBoxFailedSay, punchPartLine, punchPartSay, untrimmedSay, untrimmedTip, UNTRIMMED_TAG} = PB;\n"
    // the timers and the clock: Node's, unless a check takes them (the bound of a read, the seconds under the card,
    // the punch's slices)
    + "const setTimeout = (fn, ms) => HOOK.setTimeout ? HOOK.setTimeout(fn, ms) : globalThis.setTimeout(fn, ms);\n"
    + "const clearTimeout = (t) => HOOK.clearTimeout ? HOOK.clearTimeout(t) : globalThis.clearTimeout(t);\n"
    + "const setInterval = (fn, ms) => { log.intervals.push(ms); return HOOK.setInterval ? HOOK.setInterval(fn, ms) : 0; };\n"
    + "const clearInterval = (t) => { if(HOOK.clearInterval) HOOK.clearInterval(t); };\n"
    + "const performance = {now: () => HOOK.now ? HOOK.now() : globalThis.performance.now()};\n"
    // the page's turn (punchYield): counted, and a check puts something to happen DURING it
    + "const punchYield = () => { log.turns++; return HOOK.pause ? HOOK.pause() : Promise.resolve(); };\n"
    + PAGE_DECLS.map(decl).join("\n") + "\n"
    + "let pat = {A:null, B:null, C:null, align:0}, patDrag = null, patMoveLast = null, patClip = null, patLead = [], patTrim = [];\n"
    + "let patUnsafe = [], patRed = [], patJoined = false, patDropped = null, patFunnel = null, patRoutes = [], patTransits = [];\n"
    + "let patNoChart = null, patNoChartKey = null;\n"
    + "let turnSlowAt = {};\n"
    + "let patStruck = [], patStruckKey = null, patSel = null, patClipMemo = null, patRepunchT = null;\n"
    + "let punchInFlight = null, punchBusy = false, encShow = false, boundary = [], boundaryHoles = [], spFit = null, boundaryClosed = false;\n"
    + "let surveyBounded = false, center = O;\n"
    + "let patStartT = null, patDurH = null, tideStrip = null, tideStripBusy = null, tideStripDrawn = null;\n"
    + "let patDefer = null, patDeferTime = null, patDeferMemo = null;\n"
    + "let patOnly = null, patOutlineM = null, patPlanBName = ''; const showPlanBNote = () => {}; let patOutlineLowM = null, patOnlySig = null, patPlanBSay = ''; const planBDrawingCheck = () => false;\n"
    + "let depthSp = null, depthSpSeq = 0; const renderDepthSpacing = () => {}, renderDirMode = () => {};\n"
    + "let planKind = null, asv = null;\n"
    + "const mission = {lines: [], waypoints: [], surveys: [], approach_radius_m: 1, speeds: {}, speed: 'survey'};\n"
    // THE MODEL'S OWN READ, recorded: a check says what it does to the model (refreshNogo is the page's; its work is
    // tests/nogo_readout.js's subject) - and the chart image's, which is tests/chart_ink.js's
    + "const applyNogoControls = () => {};\n"
    + "const refreshNogo = async (ll, bbox, ask) => { log.refresh.push({bbox, ask}); if(HOOK.refresh) await HOOK.refresh(ll, bbox, ask); };\n"
    + "const ensureChartInk = async (b) => { log.ink.push(b); };\n"
    + "const render = () => {};\n"
    // the fold of the chart image's structures: recorded with what it was handed (tests/chart_ink.js folds for real)
    + "const foldChartInk = (...a) => { log.folds.push(a); return 0; };\n"
    + "const chartInk = {key: null, lines: [], areas: [], detached: [], note: null, z: null, ms: 0, busy: false};\n"
    + "const groundVel = GU.groundVel, guardStandoffM = GU.guardStandoffM;\n"
    + "const GUARD_HELM_S = GU.HELM_S;\n"
    + "const showBanner = (t) => log.banners.push(t); const flashNote = (t) => log.notes.push(t);\n"
    + "const setViolations = (r, f) => log.violations.push({r, f}); const clearViolation = () => {};\n"
    + "const saveMission = () => { log.saves++; }; const recalcCommittedForSpeed = () => {};\n"
    + "const committedPatternInfo = () => null; const restoreStruckRuns = () => false;\n"
    + "let editingSv = null, cardSv = null; const renderSurveyTable = () => {}; const cardSurveyId = () => null;\n"
    + "let patReverse = false; const runBackwards = (o) => o.slice().reverse().map(s => [s[1], s[0]]);\n"
    + "const surveySettingsNow = () => null; const replaceSurvey = () => {};\n"
    + "const surveyById = (id) => (mission.surveys || []).find(s => s.id === id) || null;\n"
    + "const editSurvey = async (id) => { editingSv = id; };\n"
    + "const rebuildNogo = () => { nogo.builtOffset = sea.waterOffset; };\n"
    + "function aisMooredClipKeepouts(){ return {polys: [], stale: false, note: null}; }\n"
    + "function aisClipSig(){ return \"\"; }\n"
    + "const logClient = (k, d) => log.client.push({k, d: JSON.parse(JSON.stringify(d))}); const recordAction = (kind, l) => log.actions.push({kind, l});\n"
    + "const routeKoIds = new Map(); let routeKoSeq = 0;\n"
    // the route worker, as route_job.js answers a 'hops' job: recorded, so a check can see it was never asked
    + "const workerHops = (pairs, ko) => pairs.map((p) => { const L = legPath(p[0], p[1], nogo.frame, ko || nogo.ko, nogo.buffer);"
    + " return !L ? false : (PS.beyondChart([p[0], ...L], nogo.bbox, undefined, nogo.unread) ? null : true); });\n"
    + "const planOffThread = (job, here, adopt, L) => { (HOOK.lanes = HOOK.lanes || []).push({op: job.op, L});"
    + " return HOOK.planOffThread ? HOOK.planOffThread(job, here)"
    + " : Promise.resolve(job.op === 'hops' ? workerHops(job.args.pairs, job.ko) : here()); };\n"
    + "const nogoModelAt = (m) => buildKeepouts(nogo.frame, nogo.enf, {min: Math.max(V.NOGO_MIN_DEPTH_M, depthRange().min), max: 0}, nogo.features, m);\n"
    + "const legPath = (...a) => { HOOK.asked++; return HOOK.legPath ? HOOK.legPath(...a) : PS.legPath(...a); };\n"
    + "const transitStandoffM = () => nogo.buffer;\n"
    + "const WATER_REMOTE_KM = 75, water = {};\n"
    // the console: /api/enc as a check's chart service answers it (every ask recorded), /api/water/along a level far
    // over any this suite sets, so every punch here is cut at the water now
    + "const fetch = async (u, opt) => {"
    + " if(/^\\/api\\/enc\\?/.test(u)){ log.enc.push(u); return HOOK.enc(u, opt); }"
    + " return {ok: true, json: async () => ({points: [{low_m: 99, km: 3, kind: 'predicted', name: 'Stn', stations: ['s']}]})}; };\n"
    + PAGE_FUNCS.map(grab).join("\n")
    + "\nfunction model(){ const dr = depthRange();"
    + " return buildKeepouts(nogo.frame, nogo.enf, {min: Math.max(V.NOGO_MIN_DEPTH_M, dr.min), max: 0}, nogo.features); }"
    + "\nreturn { $, log, mission, HOOK, punchOut, punchNow, punchRefusal, commitPattern, updatePatReadout, resetPattern,"
    + " model, judgeRedHops, punchChartOwn, punchOwnNote, untrimmedSurveys, untrimmedRefusal, deferOutlineKo, encBbox, encReadMs,"
    + " patSourceLines, patStrikeKey, punchOutPressed,"
    + " get: () => ({pat, patClip, patRed, patJoined, patDropped, patTransits, patUnsafe, patLead, patFunnel, patNoChart, punchOwn, punchOwnSaid}),"
    + " set editingSv(v){ editingSv = v; }, set asv(v){ asv = v; },"
    + " setPat: (A, B, Cc) => { pat = {A, B, C: Cc, align: 0}; },"
    + " setArea: (ring) => { boundary = ring; boundaryClosed = true; surveyBounded = true; },"
    + " setRed: (r, joined) => { patRed = r; patJoined = joined; }, dropClip: () => { patClip = null; },"
    + " setInk: (k) => { chartInk.key = k; },"
    + " slice: PUNCH_SLICE, get busy(){ return punchBusy; } };")(
    G, U, S, SRV, T, PS, C, GU, GEOM, SV, SK, CS, PB, $, document, log, HOOK, require("../static/js/coast.js"), O);
  W.SRV = SRV;
  S.V.SPEED_KN = { low: 1.5, survey: 3.0, high: 6.0 };
  S.V.MAX_TURN_RATE_DEG_S = 60;
  S.V.MIN_SURVEY_LINE_M = 0;
  S.V.NOGO_MIN_DEPTH_M = 3.15;
  S.sea.waterOffset = 0;
  S.sea.enc = { features: ["the chart drawn"], box: null };
  // THE KEEP-OUT MODEL AS IT STANDS: the 10 km box round her, 21 km off the Outer Cape, with one zone of its own
  const MB = { W: -69.86, S: 41.96, E: -69.74, N: 42.05 };
  Object.assign(S.nogo, { frame: G.planeFrame({ lat: 42.005, lon: -69.80 }), buffer: 5,
                          enf: { land: true, depth: true, haz: true, area: false },
                          features: o.model || [land("M1", -69.81, 42.00, -69.80, 42.01)], band: "enc_coastal", note: "",
                          ready: true, ko: null, builtOffset: 0, bbox: o.noModel ? null : MB, unread: null });
  if (o.noModel) { S.nogo.ready = false; S.nogo.features = null; }
  else S.nogo.ko = W.model();
  return W;
}
/** A pattern of east-west lines over the box `b`, `spacingM` apart: A its south-west corner, B its north-east. */
const linesOver = (w, b, spacingM) => w.setPat(ll(b.S, b.W), ll(b.N, b.E), G.atDA(ll(b.S, b.W), spacingM, 0));
/** The model as it stands, for "untouched": the very objects, and the box. */
const modelNow = () => ({ features: S.nogo.features, frame: S.nogo.frame, ko: S.nogo.ko, bbox: S.nogo.bbox, ready: S.nogo.ready,
                          band: S.nogo.band, enc: S.sea.enc, encFeatures: S.sea.enc.features });
const sameModel = (a, b) => Object.keys(a).every((k) => a[k] === b[k]);
/** Does any run of `clip` cross the box `b` (degrees)? Sampled every 200 m. */
const runsInside = (clip, b) => (clip || []).some((s) => { const n = Math.max(2, Math.ceil(G.distTo(s[0], s[1]) / 200));
  for (let i = 0; i <= n; i++) { const lat = s[0].lat + (s[1].lat - s[0].lat) * i / n, lon = s[0].lon + (s[1].lon - s[0].lon) * i / n;
    if (lon > b.W && lon < b.E && lat > b.S && lat < b.N) return true; } return false; });
const runsKey = (clip) => JSON.stringify((clip || []).map((s) => s.map((p) => [+p.lat.toFixed(9), +p.lon.toFixed(9)])));
/** The joins between the runs - each turn's or detour's own points - as one text. */
const joinsKey = (g) => JSON.stringify((g.patTransits || []).map((t) => (t || []).map((p) => [+p.lat.toFixed(9), +p.lon.toFixed(9)])))
  + "|" + JSON.stringify((g.patRed || []).map((r) => [r.run, !!r.turn]));
const last = (a) => a[a.length - 1];

(async () => {
  console.log("Punch Out over a survey area wider than one chart read:");

  // ══ 1. THE BOXES ════════════════════════════════════════════════════════════════════════════════════
  {
    const pad = { W: T01.W - 0.0015, S: T01.S - 0.0011, E: T01.E + 0.0015, N: T01.N + 0.0011 };   // the punch's 120 m round it
    const p = PB.punchBoxes(pad, MAX_SPAN, TILE_DEG);
    const spans = p.boxes.map((b) => [b.E - b.W, b.N - b.S]);
    check("1. A box of the read T01's punch asked for (2.10° × 1.27°) is cut into TWO boxes, each the console's limit or less on a side (judged as the "
          + "console judges one: asv_console.py's ENC_MAX_SPAN_DEG, which the page's equals), side by side",
          () => MAX_SPAN === SERVER_SPAN && TILE_DEG === SERVER_TILE && p.need === 2 && p.nx === 2 && p.ny === 1 && !p.over
                && p.boxes.length === 2 && spans.every(([w, h]) => w > 0 && h > 0 && !(w > SERVER_SPAN) && !(h > SERVER_SPAN)),
          () => JSON.stringify(p.boxes) + " spans " + JSON.stringify(spans));
    const t0 = tilesOf(p.boxes[0]), t1 = tilesOf(p.boxes[1]);
    check("1b. ... their seam on the console's own tile line nearest the middle (" + SEAM + "), so no tile is read for two "
          + "boxes; the two hold the whole of the box asked, edge to edge, with no gap between them",
          () => p.boxes[0].E === SEAM && p.boxes[1].W === SEAM && !t0.some((t) => t1.includes(t))
                && p.boxes[0].W <= pad.W && p.boxes[1].E >= pad.E && p.boxes.every((b) => b.S <= pad.S && b.N >= pad.N)
                && p.boxes[0].W >= pad.W - 2e-5 && p.boxes[1].E <= pad.E + 2e-5 && p.boxes[0].S === p.boxes[1].S && p.boxes[0].N === p.boxes[1].N,
          () => "tiles " + t0.length + " + " + t1.length + ", shared " + t0.filter((t) => t1.includes(t)).length);
    const n = (w, h) => { const q = PB.punchBoxes({ W: -70, S: 40, E: -70 + w, N: 40 + h }, MAX_SPAN, TILE_DEG); return q.over ? "over:" + q.need : q.boxes.length; };
    check("1c. the count is the fewest that fit: one box up to the limit, two past it, 2 × 2 for an area past it both ways, "
          + "four in a row for 8.0° - and each box of every one of them is one the console would read",
          () => n(2.0, 1) === 1 && n(2.0001, 1) === 2 && n(4.0, 2.0) === 2 && n(2.1, 2.1) === 4 && n(8.0, 2.0) === 4
                && n(1, 3.9) === 2 && n(6.0, 1) === 3
                && [[2.0001, 1], [4.0, 2.0], [2.1, 2.1], [8.0, 2.0], [5.9, 1.3], [3.3333, 1.7777]].every(([w, h]) =>
                     PB.punchBoxes({ W: -70.123456, S: 40.654321, E: -70.123456 + w, N: 40.654321 + h }, MAX_SPAN, TILE_DEG)
                       .boxes.every((b) => !(b.E - b.W > SERVER_SPAN) && !(b.N - b.S > SERVER_SPAN) && b.E > b.W && b.N > b.S)),
          () => [n(2.0, 1), n(2.0001, 1), n(4.0, 2.0), n(2.1, 2.1), n(8.0, 2.0), n(1, 3.9), n(6.0, 1)].join(","));
    const over = PB.punchBoxes({ W: -70.6, S: 42, E: -61.1, N: 43.27 }, MAX_SPAN, TILE_DEG);
    check("1d. THE CAP: PUNCH_MAX_BOXES is 4; an area of more boxes is `over`, with the count it takes and NO box to read "
          + "(9.5° × 1.27° takes 5; 4.1° × 2.1° takes 6)",
          () => PB.PUNCH_MAX_BOXES === 4 && over.over && over.need === 5 && over.boxes.length === 0
                && n(4.1, 2.1) === "over:6" && n(8.1, 1) === "over:5" && n(2.1, 4.1) === "over:6",
          () => JSON.stringify({ need: over.need, boxes: over.boxes.length }) + " " + n(4.1, 2.1));
    const even = PB.punchBoxes({ W: 0, S: 0, E: 3.98, N: 1 }, MAX_SPAN, TILE_DEG);
    const noTiles = PB.punchBoxes(pad, MAX_SPAN, 0);
    check("1e. the seam is left in the middle where the tile line nearest it would make a box too wide (3.98°: the middle "
          + "is 1.99, the tile line 2.0 - a box of 2.0 and one of 1.98 both fit, so it IS taken; 3.9°: 1.95 to 2.0 fits "
          + "too) - and with no tile size given the cut is the even one",
          () => even.boxes.length === 2 && even.boxes[0].E === 2 && Math.abs(noTiles.boxes[0].E - (pad.W + pad.E) / 2) < 1e-4
                && PB.punchBoxes({ W: 0.2, S: 0, E: 4.18, N: 1 }, MAX_SPAN, TILE_DEG).boxes[0].E === 2.19,
          () => JSON.stringify([even.boxes[0].E, noTiles.boxes[0].E, PB.punchBoxes({ W: 0.2, S: 0, E: 4.18, N: 1 }, MAX_SPAN, TILE_DEG).boxes[0].E]));
  }

  // ══ 2. ONE LIST OF THE BOXES' FEATURES ═════════════════════════════════════════════════════════════════
  {
    const isle = land("US4MA1_ED12_UP3:77", -69.52, 42.90, -69.48, 42.95), west = land("W1", -70.5, 42.3, -70.4, 42.4);
    const east = shoal("E1", -68.9, 42.7, -68.8, 42.8);
    const m = PB.mergeBoxFeatures([[west, isle], [JSON.parse(JSON.stringify(isle)), east]]);
    check("2. a feature BOTH boxes hold - whole in each, as the console answers a box - is kept ONCE, where it was first "
          + "met; the others in box order",
          () => m.features.length === 3 && m.doubled === 1 && m.newer === 0 && m.features[0] === west && m.features[1] === isle
                && m.features[2] === east,
          () => m.features.map((f) => f.oid).join(",") + " doubled " + m.doubled);
    const newer = land("US4MA1_ED12_UP5:77", -69.53, 42.90, -69.48, 42.95), ed13 = land("US4MA1_ED13_UP0:77", -69.52, 42.90, -69.48, 42.95);
    const m2 = PB.mergeBoxFeatures([[west, isle], [newer, ed13]]);
    check("2b. THE CONSOLE'S OWN RULE FOR ONE FEATURE IN TWO TILES (asv_console.py _enc_identity): a cell's record read "
          + "from a NEWER update replaces the older copy in its place - an older one does not - and another EDITION's "
          + "record is another feature",
          () => m2.features.length === 3 && m2.features[1] === newer && m2.newer === 1 && m2.features[2] === ed13
                && PB.mergeBoxFeatures([[newer], [isle]]).features[0] === newer
                && PB.featureIdentity(isle).key === PB.featureIdentity(newer).key && PB.featureIdentity(isle).upd === 3
                && PB.featureIdentity(ed13).key !== PB.featureIdentity(isle).key
                && /_enc_identity/.test(SERVER) && /\^\(\\w\+\?_ED\\d\+\)_UP\(\\d\+\):\(\.\+\)\$/.test(SERVER),
          () => m2.features.map((f) => f.oid).join(",") + " newer " + m2.newer);
    const piece = (clip) => ({ ...deep("G9", -70, 42, -69, 43, "enc_general"), clip });
    const noId = (W) => ({ role: "speed_zone", cls: "State_Zone", props: {}, geometry: { type: "Polygon", coordinates: [rectLL(W, 42, W + 0.1, 42.1)] } });
    const m3 = PB.mergeBoxFeatures([[piece([-70, 42, -69.75, 42.25]), piece([-69.75, 42, -69.5, 42.25]), noId(-70), noId(-69)],
                                    [piece([-69.75, 42, -69.5, 42.25]), noId(-69), { ...isle, band: "enc_harbour" }, { ...isle, cls: "Depth_Area" }, isle]]);
    check("2c. a piece the console cut to a square is ITS piece of the feature - the same piece twice is one, two pieces "
          + "of one feature are two; a feature with no object id is known by its class and geometry; the same id in "
          + "another band or class is another feature",
          () => m3.features.length === 7 && m3.doubled === 2,
          () => m3.features.length + " kept, " + m3.doubled + " doubled");
  }

  // ══ 3. THE UNREAD SQUARES, AND THE LINES THROUGH THEM ══════════════════════════════════════════════════════════
  {
    const a = { W: -69.75, S: 42.5, E: -69.5, N: 42.75, failed: false }, b = { W: -69.5, S: 42.5, E: -69.25, N: 42.75, failed: true };
    const sq = PB.mergeSquares([[a, b], [{ ...a, failed: true }, { W: 1, S: 2, E: NaN, N: 3 }], null]);
    check("3. the boxes' unread squares are one list, the same square once - and `failed` if either box says its chart "
          + "could not be read; a square that is no square is left out",
          () => sq.length === 2 && sq[0].failed === true && sq[1].failed === true && sq[0].W === a.W,
          () => JSON.stringify(sq));
    const lines = [[ll(42.6, -70), ll(42.6, -69.6)], [ll(42.4, -70), ll(42.4, -69)], [ll(42.7, -69.4), ll(42.7, -69.3)],
                   [ll(42.49, -69.76), ll(42.76, -69.24)], [ll(42.5, -70), ll(42.5, -69.9)]];
    const t = PB.linesThrough(lines, [a, b]), none = PB.linesThrough(lines, []);
    const one = PB.linesThrough([lines[0]], [a, b, { W: -60, S: 10, E: -59, N: 11, failed: false }]);
    check("3b. linesThrough counts the lines that run through a square - one that ends inside, one wholly inside, one "
          + "across both on the diagonal; not one beside them - and of the squares touched, how many failed and how many "
          + "no chart covers, and the box that holds THOSE squares (not a square no line runs through; none with no "
          + "square touched)",
          () => t.lines === 3 && t.squares === 2 && t.failed === 1 && t.none === 1 && none.lines === 0 && none.squares === 0
                && JSON.stringify(t.box) === JSON.stringify({ W: -69.75, S: 42.5, E: -69.25, N: 42.75 }) && none.box === null
                && JSON.stringify(one.box) === JSON.stringify({ W: a.W, S: a.S, E: a.E, N: a.N }),
          () => JSON.stringify(t) + " " + JSON.stringify(one.box));
  }

  // ══ 4. THE WORDS ══════════════════════════════════════════════════════════════════════════════════
  {
    const b = { W: T01.W, S: T01.S, E: T01.E, N: T01.N }, plan = PB.punchBoxes(b, MAX_SPAN, TILE_DEG);
    const wide = { W: -70.6, S: 42, E: -61.1, N: 43.27 }, over = PB.punchBoxes(wide, MAX_SPAN, TILE_DEG);
    const got = [
      PB.spanSay(b), PB.spanSay({ W: 0, S: 0, E: 2.0004, N: 0.2 }),
      PB.punchReadingSay(b, plan, MAX_SPAN),
      PB.punchReadingSay({ W: -69.5, S: 42, E: -68.97, N: 43.27 }, { need: 1 }, MAX_SPAN, { W: -70.6, S: 42, E: -68.97, N: 43.27 }),
      PB.boxWhere({ W: -70.2501, S: -0.123, E: 0.5, N: 42.25 }),
      PB.punchReadingLine(1, 2, 37),
      PB.punchOverSay(wide, over, MAX_SPAN).failed, PB.punchOverSay(wide, over, MAX_SPAN).todo,
      PB.punchOverSay(wide, { need: 9 }, MAX_SPAN).todo,
      PB.punchBoxFailedSay(1, 3, "the console gave no answer it could use to the chart read (unanswered in 54 min)", 2),
      PB.punchBoxFailedSay(2, 2, "HTTP 502", 0),
      PB.punchPartLine({ lines: 17 }, 343),
      PB.punchPartSay({ lines: 17, squares: 3, failed: 1, none: 2, box: { W: -69.75, S: 42.25, E: -69.25, N: 42.75 } }, 343, 2),
      PB.punchPartSay({ lines: 4, squares: 1, failed: 0, none: 1, box: { W: -69.0, S: 42.5, E: -68.75, N: 42.75 } }, 40, 1),
      PB.untrimmedSay("S1 T01", 1, b, MAX_SPAN, false).say, PB.untrimmedSay("S1 T01", 1, b, MAX_SPAN, false).note,
      PB.untrimmedSay("S2", 2, wide, MAX_SPAN, true).say,
      PB.UNTRIMMED_TAG, PB.untrimmedTip(b, MAX_SPAN)];
    const want = [
      "2.10° × 1.27°", "2.01° × 0.20°",
      "Punch Out: the survey area is 2.10° × 1.27°, and one chart read covers 2.0° on a side - reading the chart over it in 2 boxes for this punch alone. The keep-out model is left as it is.",
      "Punch Out: the survey area is 0.53° × 1.27°, and read together with the water the keep-out model holds it would take one chart read of 1.63° × 1.27°; a read covers 2.0° on a side - reading the chart over the survey area alone, in 1 box, for this punch. The keep-out model is left as it is.",
      "0.13°S to 42.25°N, 70.26°W to 0.50°E",
      "Extracting ENC / nogo for the survey area… box 1 of 2 · reading chart… 37 s",
      "its area is 9.50° × 1.27°, which takes 5 boxes of 2.0° or less, and Punch Out reads 4 at most",
      "Split the area into 2 or more parts and Punch Out each. A part of 4.0° × 4.0° or 8.0° × 2.0° is 4 boxes.",
      "Split the area into 3 or more parts and Punch Out each. A part of 4.0° × 4.0° or 8.0° × 2.0° is 4 boxes.",
      "box 1 of 3: the console gave no answer it could use to the chart read (unanswered in 54 min); 2 boxes after it not asked",
      "box 2 of 2: HTTP 502",
      "⚠ 17 of 343 line(s) run through water the chart was not read over: NOT trimmed there",
      "⚠ TRIMMED IN PART — the chart was read over the survey area in 2 boxes; 17 of 343 line(s) run through 3 square(s) it was not read over, within 42.25°N to 42.75°N, 69.75°W to 69.25°W (2 that no chart covers at any scale, 1 whose chart could not be read). Those lines are NOT trimmed there, and Upload refuses a route through that water. Punch Out again once the chart can be read there.",
      "⚠ TRIMMED IN PART — the chart was read over the survey area in 1 box; 4 of 40 line(s) run through 1 square(s) it was not read over, within 42.50°N to 42.75°N, 69.00°W to 68.75°W (1 that no chart covers at any scale). Those lines are NOT trimmed there, and Upload refuses a route through that water. Draw the area inside charted water.",
      "⚠ UPLOAD BLOCKED — S1 T01 was added without a punch, so its lines were never trimmed against the chart, and they span 2.10° × 1.27°: wider than the 2.0° one chart read covers. Nothing was read or sent. ✎ on its row, Punch Out, then Update S1.",
      "Upload blocked: S1 T01 is not trimmed against the chart.",
      "⚠ UPLOAD BLOCKED — S2 was added without a punch, so its lines were never trimmed against the chart, and they span 9.50° × 1.27°: wider than the 2.0° one chart read covers. Nothing was read or sent. Its area takes more than the 4 boxes a punch reads: split the area, Punch Out each part and add them in its place.",
      "⚠ not trimmed",
      " ⚠ NOT TRIMMED against the chart: it was added without a punch and its lines span 2.10° × 1.27°, wider than the 2.0° one chart read covers. Upload refuses it until it is punched."];
    const bad = got.map((g, i) => g === want[i] ? null : i + ": " + g).filter(Boolean);
    check("4. THE WORDS, each exactly: the area's size (rounded up, as the page's own refusal writes one), the banner while "
          + "it reads - and the one for an area only the model's water makes too wide - a place to the hundredth of a "
          + "degree taken outward, the line under the card in the card's and the Nogo row's own words, the cap, a box "
          + "not read, the lines through unread water and where, Upload's refusal and the row's tag and tip",
          () => got.length === want.length && bad.length === 0, () => bad.join(" || ") || got.length + " strings");
  }

  // ══ 5. A 2.10° AREA, PUNCHED ══════════════════════════════════════════════════════════════════════════════
  // The chart: land at the west end and a shoal in the east (one in each box), an islet ACROSS the seam, and deep
  // water elsewhere. Fifteen lines the width of that box.
  const CAPE = land("L-west", -70.61, 42.010, -70.45, 42.030), BANK = shoal("D-east", -68.95, 42.020, -68.80, 42.040);
  const ISLE = land("L-seam", -69.52, 42.030, -69.48, 42.035);
  const CHART = [CAPE, BANK, ISLE, deep("D-sea", -70.7, 41.9, -68.4, 43.4, "enc_general")];
  const BOX = (f) => geomBox(f.geometry);
  {
    const w = makeWorld({ enc: serve(CHART) });
    linesOver(w, STRIP, SPACING);
    const before = modelNow();
    const res = await w.punchNow();
    const g = w.get(), asked = w.log.enc.map(boxOfUrl), need = w.encBbox(120);   // the survey's box, 120 m round its lines
    check("5. A SURVEY 2.10° WIDE IS PUNCHED: the chart is asked for in two boxes, each the console's limit or less, side by side "
          + "at the tile line, at her own floor - and the punch finishes with its runs joined",
          () => asked.length === 2 && asked.every((b) => !(b.E - b.W > SERVER_SPAN) && !(b.N - b.S > SERVER_SPAN))
                && asked[0].E === SEAM && asked[1].W === SEAM && asked[0].W <= need.W && asked[1].E >= need.E
                && asked.every((b) => b.S <= need.S && b.N >= need.N) && need.E - need.W > SERVER_SPAN
                && w.log.enc.every((u) => /&min_depth=3\.15$/.test(u)) && g.patClip && g.patClip.length >= 15 && g.patJoined === true,
          () => w.log.enc.join(" | ") + " -> " + (g.patClip ? g.patClip.length + " runs" : "no punch") + ", joined " + g.patJoined);
    check("5b. THE LINES ARE TRIMMED AGAINST EVERY BOX: no run enters the land in the west box, the shoal in the east "
          + "box, or the islet the seam runs through - and the lines are still there beside each",
          () => !runsInside(g.patClip, BOX(CAPE)) && !runsInside(g.patClip, BOX(BANK)) && !runsInside(g.patClip, BOX(ISLE))
                && runsInside(g.patClip, { W: -70.40, S: 42.010, E: -70.0, N: 42.030 })
                && runsInside(g.patClip, { W: -68.75, S: 42.020, E: -68.6, N: 42.040 }),
          () => "in land " + runsInside(g.patClip, BOX(CAPE)) + ", in shoal " + runsInside(g.patClip, BOX(BANK))
                + ", in islet " + runsInside(g.patClip, BOX(ISLE)));
    const hint = last(w.log.hints.filter((h) => /^Punched:/.test(h)));
    check("5c. the summary under the card says the chart it was cut against - read in 2 boxes for this punch, its band, and "
          + "that the chart image is not compared on such a read - where a punch on the model says the model's band",
          () => /^Punched: 15 lines → \d+ segments \(≥ 3\.15 m, 5 m buffer, −20[56] m turn margin, chart read in 2 boxes for this punch, band coastal, chart image NOT compared\)/.test(hint),
          () => String(hint).slice(0, 170));
    check("5d. ⚠ THE KEEP-OUT MODEL IS NOT TOUCHED: its features, frame, zones, box and band are the very ones it had, the "
          + "chart drawn (sea.enc) is not written, and the model's own read (refreshNogo) and its chart-image read were "
          + "never asked",
          () => sameModel(before, modelNow()) && w.log.refresh.length === 0 && w.log.ink.length === 0 && S.nogo.ready === true,
          () => "refreshNogo asked " + w.log.refresh.length + ", model the same " + sameModel(before, modelNow()));
    check("5e. ... and the chart image's structures are folded into the punch's two models with the BOXES' features, in the "
          + "boxes' own frame (foldChartInk lays the recommended tracks again from the features it is handed)",
          () => w.log.folds.length === 2 && w.log.folds.every((a) => a[2] === g.punchOwn.features && a[1] === g.punchOwn.frame)
                && g.punchOwn.features !== S.nogo.features && g.punchOwn.frame !== S.nogo.frame
                && Math.abs(g.punchOwn.frame.lat - (need.S + need.N) / 2) < 1e-4 && Math.abs(g.punchOwn.frame.lon - (need.W + need.E) / 2) < 1e-4,
          () => w.log.folds.length + " folds; the frame at " + g.punchOwn.frame.lat.toFixed(3) + ", " + g.punchOwn.frame.lon.toFixed(3));
    void res;
  }
  // 5f. A BOX WHOSE CHART COULD NOT BE READ WHOLE (2027-01-02): the cape with its south-east corner lost, the sea's own ring
  // whole; then the sea alone damaged, which is no keep-out; then a reply that names its chart and has no list
  {
    const lose = (f) => ({ ...f, geometry: { ...f.geometry, coordinates: f.geometry.coordinates.map((r) => r.map((c, i) => (i === 1 ? [null, null] : c))) } });
    const said = async (oid) => { const w = makeWorld({ enc: (u) => { const d = answer(CHART, boxOfUrl(u));
        d.features = d.features.map((f) => (f.oid === oid ? lose(f) : f)); return reply(d); } }); linesOver(w, STRIP, SPACING); await w.punchNow();
      const rec = w.log.client.filter((x) => x.k === "punch_chart" && x.d.state === "punched").pop();
      return { hint: last(w.log.hints.filter((h) => /^Punched:/.test(h))) || "", banner: last(w.log.banners) || "", banners: w.log.banners.filter((b) => /CHART DAMAGED/.test(b)),
               d: rec && rec.d, clip: w.get().patClip }; };
    const hurt = await said("L-west"), sea = await said("D-sea"), whole = await said(null);
    check("5f. WHAT THE BOXES' CHART COULD NOT GIVE WHOLE IS SAID OF THE PUNCH: counted under the card, and a keep-out among it on "
          + "the banner left standing, with what it means; in the record; damage that is no keep-out is counted and raises no "
          + "banner; a chart read whole says nothing of it",
          () => / · ⚠ CHART DAMAGED: 1 shape\(s\) not read whole, 1 of them keep-out\(s\)/.test(hurt.hint)
                && /^Punch Out: ⚠ CHART DAMAGED — 1 charted shape\(s\) could not be read whole: .*check the chart by eye before she goes near it\.$/.test(hurt.banner)
                && hurt.banners.length === 1 && hurt.d.damaged === 1 && hurt.d.damaged_keepouts === 1 && hurt.clip.length >= 15
                && / · ⚠ CHART DAMAGED: 1 shape\(s\) not read whole, 0 of them/.test(sea.hint) && sea.banners.length === 0 && sea.d.damaged_keepouts === 0
                && !/DAMAGED/.test(whole.hint) && whole.banners.length === 0 && !("damaged" in whole.d),
          () => JSON.stringify([hurt.hint.slice(-160), hurt.banner.slice(0, 120), hurt.d && hurt.d.damaged, sea.hint.slice(-120), sea.banners.length, whole.banners.length]));
    const w = makeWorld({ enc: (u) => { const d = answer(CHART, boxOfUrl(u)); if (boxOfUrl(u).W === SEAM) delete d.features; return reply(d); } });
    linesOver(w, STRIP, SPACING); await w.punchNow();
    check("5g. A BOX ANSWERED WITH NO LIST OF FEATURES ends the punch, not trimmed, in words - it is not a box of open water",
          () => w.get().patClip === null && /box 2 of 2: .*a reply that was not a chart/.test(w.get().patNoChart || ""),
          () => String(w.get().patNoChart).slice(0, 200));
  }

  // ══ 6. THE SAME RULES AS ONE BOX ═════════════════════════════════════════════════════════════════════════
  // The reference is the page's own punch on the MODEL, holding every feature in one read over the same water, in the
  // same frame: what a console that could read that box in one read would cut. The boxes read must cut the same runs.
  const CHAN = fairway("F-seam", -69.60, 42.012, -69.40, 42.016);          // a fairway line 4 spans, across the seam
  const TRENCH = { W: -69.2, S: 42.040, E: -69.0, N: 42.050 };             // 300 m of water under lines 11 to 13
  const RULES = [CAPE, BANK, ISLE, CHAN, deep("D-sea", -70.7, 41.9, -68.4, 43.4, "enc_general"),
                 poly("depth_area", "Depth_Area", "enc_coastal", "D-trench", rectLL(TRENCH.W, TRENCH.S, TRENCH.E, TRENCH.N), { DRVAL1: 300, DRVAL2: 400 })];
  const inBoxes = async (chart, setup) => {
    const w = makeWorld({ enc: serve(chart) }); linesOver(w, STRIP, SPACING); if (setup) setup(w);
    await w.punchNow(); return w; };
  const inOne = async (chart, setup, frame) => {
    const w = makeWorld({ enc: () => { throw new Error("the model path asked the boxes' chart"); } });
    linesOver(w, STRIP, SPACING); if (setup) setup(w);
    const b = w.encBbox(120);
    Object.assign(S.nogo, { features: chart, frame, bbox: { W: b.W - 1, S: b.S - 1, E: b.E + 1, N: b.N + 1 }, ready: true });
    await w.punchNow(); return w; };
  {
    const a = await inBoxes(RULES), frame = a.get().punchOwn.frame;
    const b = await inOne(RULES, null, frame);
    check("6. THE SAME RUNS AS ONE READ: the strip punched in two boxes gives run for run, to the last digit, what the page's own "
          + "punch gives on a model holding the whole chart in one read - cut out of the land, the shoal, the islet on "
          + "the seam and the fairway the lines span (" + ((a.get().patClip || []).length) + " runs)",
          () => a.get().patClip.length > 15 && runsKey(a.get().patClip) === runsKey(b.get().patClip)
                && lineLat(4) > BOX(CHAN).S && lineLat(4) < BOX(CHAN).N       // (line 4 lies along the fairway: it would be in it)
                && !runsInside(a.get().patClip, BOX(CHAN)) && b.log.enc.length === 0 && a.log.enc.length === 2,
          () => a.get().patClip.length + " runs in boxes, " + b.get().patClip.length + " in one read; in the fairway "
                + runsInside(a.get().patClip, BOX(CHAN)));
    const routed = a.get().patTransits.filter((t) => t && t.length).length;
    check("6a. ... AND THE SAME JOINS: every turn and every routed hop between the runs, point for point - they are built "
          + "on the punch's other model (no Max depth), which is the boxes' features too - with hops routed round what "
          + "lies between the runs",
          () => joinsKey(a.get()) === joinsKey(b.get()) && routed >= 14 && a.get().patTransits.length === a.get().patClip.length - 1
                && a.get().patTransits.some((t) => t.some((p) => p.lon > BOX(ISLE).W - 0.01 && p.lon < BOX(ISLE).E + 0.01)),
          () => routed + " of " + a.get().patTransits.length + " joins carry points; red " + a.get().patRed.length);
    // the standoff of a set: the guard's own, wider than the buffer
    const set = (w) => { w.SRV.status = { env_set_deg: 90, env_set_kn: 1.5 }; };
    const a2 = await inBoxes(RULES, set), b2 = await inOne(RULES, set, frame);
    const hint2 = last(a2.log.hints.filter((h) => /^Punched:/.test(h)));
    check("6b. ... at the STANDOFF of a 1.5 kn set too: the same runs as one read, clipped wider than at slack water, and "
          + "the summary says the standoff",
          () => runsKey(a2.get().patClip) === runsKey(b2.get().patClip) && runsKey(a2.get().patClip) !== runsKey(a.get().patClip)
                && /clipped at \d+\.\d m not 5 m: a 1\.50 kn set/.test(hint2),
          () => (/clipped at [^:]*/.exec(hint2) || ["no standoff said"])[0]);
    // the options on the card: Max depth, and Shipping channels unchecked
    const maxDepth = (w) => { w.$("#sp_maxdepth").value = "250"; };
    const a3 = await inBoxes(RULES, maxDepth), b3 = await inOne(RULES, maxDepth, frame);
    check("6c. ... with the card's MAX DEPTH: the lines are cut out of the 300 m trench in boxes as in one read, where "
          + "without it they run through it",
          () => runsKey(a3.get().patClip) === runsKey(b3.get().patClip) && !runsInside(a3.get().patClip, TRENCH)
                && runsInside(a.get().patClip, TRENCH),
          () => "in the trench with Max depth " + runsInside(a3.get().patClip, TRENCH) + ", without " + runsInside(a.get().patClip, TRENCH));
    const chanOff = () => { S.nogo.enf = { ...S.nogo.enf, chan: false }; };
    const a4 = await inBoxes(RULES, chanOff), b4 = await inOne(RULES, chanOff, frame);
    check("6d. ... and with SHIPPING CHANNELS unchecked: the lines keep their coverage across the fairway, in boxes as in "
          + "one read, and the summary says the rule is off",
          () => runsKey(a4.get().patClip) === runsKey(b4.get().patClip) && runsInside(a4.get().patClip, BOX(CHAN))
                && /shipping-channel rules OFF/.test(last(a4.log.hints.filter((h) => /^Punched:/.test(h)))),
          () => "in the fairway " + runsInside(a4.get().patClip, BOX(CHAN)));
  }

  // ══ 7. THE SEAM ═════════════════════════════════════════════════════════════════════════════════
  // The harbor chart's seabed, which the seabed walk (skin.js) reads edge by edge: a depth area ACROSS the seam, so both
  // boxes hold it, with two holes in it - one filled by another depth area in the west box alone, and one filled by
  // nothing: a float, which the console holds no feature for, lying across the seam itself.
  const hole = (W, Sx, E, N) => rectLL(W, Sx, E, N).slice().reverse();
  const POOL = { W: -69.70, S: 42.015, E: -69.65, N: 42.025 }, FLOAT = { W: SEAM - 0.004, S: 42.0305, E: SEAM + 0.004, N: 42.0335 };
  const HARBOR = [deep("H-big", -69.9, 42.005, -69.1, 42.045, "enc_harbour", [hole(POOL.W, POOL.S, POOL.E, POOL.N), hole(FLOAT.W, FLOAT.S, FLOAT.E, FLOAT.N)]),
                  deep("H-pool", POOL.W, POOL.S, POOL.E, POOL.N, "enc_harbour")];
  // (no coarser chart's seabed under it: a hole in the harbor chart that a coarser one fills is where the harbor
  //  chart ends, not a float - skin.js skinOverHarbour)
  {
    const w = makeWorld({ enc: serve(HARBOR) });
    linesOver(w, STRIP, SPACING);                             // line 9 crosses the float, lines 5 and 6 the pool
    await w.punchNow();
    const g = w.get(), rec = w.log.client.find((x) => x.k === "punch_chart" && x.d.state === "read");
    const gaps = g.punchOwn.features.filter((f) => f.cls === SK.SKIN_GAP_CLASS);
    check("7. A SEABED AREA BOTH BOXES HOLD IS ONE AREA: kept once, so the walk of the seabed's edges cancels them as it "
          + "does in one read and makes NO float of the water inside it (held twice, the pool in its west hole reads as a "
          + "gap in the seabed 4 km across, and every line through it is cut)",
          () => rec && rec.d.doubled === 1 && g.punchOwn.features.filter((f) => f.oid === "H-big").length === 1
                && !gaps.some((f) => { const b = BOX(f); return b.E - b.W > 0.02; }) && runsInside(g.patClip, POOL),
          () => "doubled " + (rec && rec.d.doubled) + ", gaps " + gaps.map((f) => { const b = BOX(f); return (b.E - b.W).toFixed(3) + "°"; }).join(",")
                + ", lines through the pool " + runsInside(g.patClip, POOL));
    check("7b. A FLOAT ACROSS THE SEAM IS FOUND: the seabed is walked over the one list and the whole area, so the gap is "
          + "wholly inside the water walked (box by box it reaches outside each box, and a hole that does is not judged) "
          + "- one gap, its outline the float's, and no line runs through it",
          () => gaps.length === 1 && Math.abs(BOX(gaps[0]).W - FLOAT.W) < 1e-6 && Math.abs(BOX(gaps[0]).E - FLOAT.E) < 1e-6
                && BOX(gaps[0]).W < SEAM && BOX(gaps[0]).E > SEAM && rec.d.gaps === 1 && !runsInside(g.patClip, FLOAT),
          () => gaps.length + " gap(s)" + (gaps[0] ? " from " + BOX(gaps[0]).W.toFixed(4) + " to " + BOX(gaps[0]).E.toFixed(4) : "")
                + ", a line through the float " + runsInside(g.patClip, FLOAT));
    // ... and it is the single read's answer: the model, holding the same chart with its own seabed walk's gaps
    const one = SK.skinOverHarbour(HARBOR, { W: T01.W - 0.01, S: T01.S - 0.01, E: T01.E + 0.01, N: T01.N + 0.01 }, { layered: true, partial: [] });
    const ref = await (async () => { const v = makeWorld({ enc: () => { throw new Error("asked"); } }); linesOver(v, STRIP, SPACING);
      Object.assign(S.nogo, { features: HARBOR.concat(one.gaps.map(SK.skinGapFeature)), frame: g.punchOwn.frame,
                              bbox: { W: T01.W - 1, S: T01.S - 1, E: T01.E + 1, N: T01.N + 1 }, ready: true });
      await v.punchNow(); return v; })();
    check("7c. ... the same runs, to the last digit, as the page's punch on a model that read the harbor in one box (its "
          + "own seabed walk finding the one float)",
          () => one.gaps.length === 1 && runsKey(g.patClip) === runsKey(ref.get().patClip) && g.patClip.length === 16,
          () => g.patClip.length + " runs in boxes, " + ref.get().patClip.length + " in one read");
    // a layer of the seabed that did not arrive in one box: the walk is refused for the whole, as for one read
    const part = makeWorld({ enc: (u) => { const d = answer(HARBOR, boxOfUrl(u)); if (boxOfUrl(u).W === SEAM) d.partial = ["Depth_Area"]; return reply(d); } });
    linesOver(part, STRIP, SPACING);
    await part.punchNow();
    const pr = part.log.client.find((x) => x.k === "punch_chart" && x.d.state === "read");
    check("7d. a box that arrived without a seabed layer refuses the seabed walk for the whole area (a missing depth layer "
          + "would read as one gap over it), as one read does - no gap is made, and the record says so",
          () => pr && pr.d.gaps === 0 && pr.d.skin_refused === true && part.get().patClip && part.get().patClip.length >= 15,
          () => JSON.stringify(pr && { gaps: pr.d.gaps, refused: pr.d.skin_refused }));
  }

  // ══ 8. A NORMAL-SIZE AREA, AND ONE THE WATER ALREADY READ MAKES TOO WIDE ═════════════════════════════════════════
  {
    const NEAR = { W: -69.84, S: 41.97, E: -69.76, N: 42.04 };             // inside the model's own box
    const w = makeWorld({ enc: () => { throw new Error("a normal-size area asked the boxes' chart"); } });
    linesOver(w, NEAR, 500);
    const before = modelNow();
    await w.punchNow();
    const nearSame = sameModel(before, modelNow());
    const far = makeWorld({ enc: () => { throw new Error("asked"); } });
    const SMALL = { W: -69.60, S: 42.20, E: -69.50, N: 42.26 };            // outside the model's box, 0.4° with it
    linesOver(far, SMALL, 500);
    far.HOOK.refresh = async (pt, bbox) => { Object.assign(S.nogo, { bbox, features: [land("M2", -69.56, 42.22, -69.55, 42.23)], ready: true }); };
    await far.punchNow();
    check("8. A NORMAL-SIZE AREA IS PUNCHED AS BEFORE: on the model where the model holds it, and where it does not the "
          + "model itself is read over the survey's box joined to the water it holds (ensureNogoArea, refreshNogo) - no box "
          + "is asked for the punch alone, and nothing is kept",
          () => w.log.enc.length === 0 && w.log.refresh.length === 0 && w.get().patClip && w.get().patClip.length > 5
                && nearSame
                && far.log.enc.length === 0 && far.log.refresh.length === 1 && far.log.refresh[0].bbox.W <= -69.86
                && far.log.refresh[0].bbox.E >= -69.5 && far.get().patClip && far.get().punchOwn === null
                && w.get().punchOwn === null && /nogo band coastal/.test(last(far.log.hints.filter((h) => /^Punched:/.test(h)))),
          () => "boxes asked " + w.log.enc.length + " / " + far.log.enc.length + ", the model read " + w.log.refresh.length + " / " + far.log.refresh.length);
    // ── the review of 2026-12-25 (G1): the drawing moved while the model read its chart ──────────────────────────
    {
      const g = makeWorld({ enc: () => { throw new Error("asked"); } });
      const MOVED = { W: -69.60, S: 42.30, E: -69.50, N: 42.36 };          // 0.1° north of SMALL: not in SMALL's read
      linesOver(g, SMALL, 500);
      g.HOOK.refresh = async (pt, bbox) => {
        if (g.log.refresh.length === 1) linesOver(g, MOVED, 500);          // dragged while the first read was out
        Object.assign(S.nogo, { bbox, features: [land("M3", -69.56, 42.32, -69.55, 42.33)], ready: true }); };
      await g.punchNow();
      const r = g.log.refresh, clip = g.get().patClip || [];
      const lats = clip.flatMap((sg) => sg.map((q) => q.lat));
      // ... and one that stays where it lay is punched on its one read, as ever
      const still = makeWorld({ enc: () => { throw new Error("asked"); } });
      linesOver(still, SMALL, 500);
      still.HOOK.refresh = async (pt, bbox) => { Object.assign(S.nogo, { bbox, features: [land("M2", -69.56, 42.22, -69.55, 42.23)], ready: true }); };
      await still.punchNow();
      check("8a2. A DRAWING MOVED WHILE THE MODEL READ ITS CHART IS NOT CUT AGAINST THAT READ: the punch is made again of "
            + "the drawing as it lies now - the chart read a second time, over the new place - and its runs are the new "
            + "drawing's, cut round the land read there; it had cut the new lines against the old place's read, clear "
            + "where nothing was read. A drawing that did not move is punched on its one read",
            () => r.length === 2 && r[1].bbox.N > r[0].bbox.N + 0.05 && r[0].bbox.N < MOVED.S && clip.length > 5
                  && Math.min(...lats) >= MOVED.S - 0.01 && Math.max(...lats) <= MOVED.N + 0.01
                  && still.log.refresh.length === 1 && (still.get().patClip || []).length > 5,
            () => "reads " + r.length + " (" + r.map((x) => x.bbox.S.toFixed(2) + ".." + x.bbox.N.toFixed(2)).join(", ") + "), runs " + clip.length
                  + ", lat " + (lats.length ? Math.min(...lats).toFixed(3) + ".." + Math.max(...lats).toFixed(3) : "none") + "; still: " + still.log.refresh.length);
      // ── S2: Reset, Add to plan and the rest take down the pattern's own banner and no other warning ──
      const b = g.$("#encbanner");
      const after = (text) => { b.textContent = text; b.style.display = "block"; g.resetPattern(); return b.style.display; };
      const kept = ["⚠ PLAN NOT SAVED — x", "⚠ UPLOAD REFUSED — the plan starts 60 km from her", "⚠ AVOIDING a vessel"].map(after);
      const gone = ["Punched: 12 runs", "3 join(s) have no clean turn", "⚠ TRIMMED IN PART: 2 lines run through water not read", ""].map(after);
      check("8a3. A RESET OF THE PATTERN TAKES DOWN THE PATTERN'S OWN BANNER AND NO OTHER WARNING: PLAN NOT SAVED, an "
            + "Upload's refusal and the guard's alarm stand through it; a punch's summary, its turn notice and TRIMMED IN "
            + "PART go with the drawing they were about",
            () => kept.every((d) => d === "block") && gone.every((d) => d === "none"),
            () => JSON.stringify([kept, gone]));
    }
    // 2.05 degrees east of the model's box: the survey alone is 0.1 degree, joined to the water read it is 2.3
    const EAST = { W: -67.60, S: 42.20, E: -67.50, N: 42.26 };
    const v = makeWorld({ enc: serve([land("L-e", -67.56, 42.22, -67.54, 42.24), deep("D-sea", -68, 42, -67, 43, "enc_general")]) });
    linesOver(v, EAST, 500);
    const was = modelNow();
    await v.punchNow();
    const vb = v.encBbox(120), vj = { W: Math.min(vb.W, -69.86), S: Math.min(vb.S, 41.96), E: Math.max(vb.E, -69.74), N: Math.max(vb.N, 42.05) };
    const vrec = v.log.client.find((x) => x.k === "punch_chart" && x.d.state === "read");
    check("8b. AN AREA ONLY THE WATER ALREADY READ MAKES TOO WIDE (0.10° itself, 2.36° joined to the model's box - the "
          + "read the model would be asked, refused for its size: T01's own case, the area off shore and the model round "
          + "the dock) is read in ONE box for the punch alone and TRIMMED; it was NOT trimmed. The model is left as it is",
          () => v.log.enc.length === 1 && v.log.refresh.length === 0 && sameModel(was, modelNow()) && v.get().patClip
                && !runsInside(v.get().patClip, { W: -67.56, S: 42.22, E: -67.54, N: 42.24 }) && v.get().patClip.length > 12
                && /chart read in 1 box for this punch/.test(last(v.log.hints.filter((h) => /^Punched:/.test(h))))
                && boxOfUrl(v.log.enc[0]).E - boxOfUrl(v.log.enc[0]).W < 0.11,
          () => v.log.enc.join(" | ") + " -> " + (v.get().patClip ? v.get().patClip.length + " runs" : "NOT trimmed"));
    check("8c. ... AND THE BANNER SAYS WHY, not that a 0.11° area is wider than a read: the area's own size, the size of the "
          + "read joined to the water the model holds, and that the chart is read over the area alone - and the record "
          + "holds the joined box",
          () => /^0\.1\d° × 0\.0\d°$/.test(PB.spanSay(vb)) && /^2\.3\d° × 0\.3\d°$/.test(PB.spanSay(vj))
                && v.log.banners.includes("Punch Out: the survey area is " + PB.spanSay(vb) + ", and read together with the water the "
                     + "keep-out model holds it would take one chart read of " + PB.spanSay(vj) + "; a read covers 2.0° on a side - reading the "
                     + "chart over the survey area alone, in 1 box, for this punch. The keep-out model is left as it is.")
                && vrec && JSON.stringify(vrec.d.joined) === JSON.stringify([vj.W, vj.S, vj.E, vj.N].map((x) => +x.toFixed(5)))
                // (an area wider than a read by itself is said as that, and its record holds no joined box - check 11, 14)
                && !("joined" in (w.log.client.find((x) => x.k === "punch_chart") || { d: {} }).d),
          () => v.log.banners.find((b) => /^Punch Out: the survey area/.test(b)) + " || " + JSON.stringify(vrec && vrec.d.joined));

    // THE MODEL'S OWN READ THAT DID NOT LAND (a normal-size area: the console gave no answer) - the same rule, said in the
    // same place: the banner as before, and now the line under the card too
    const late = makeWorld({ enc: () => { throw new Error("asked"); } });
    linesOver(late, SMALL, 500);
    late.HOOK.refresh = async (pt, bbox, ask) => { ask.failed = "the console gave no answer it could use to the chart read (unanswered in 1800 s)"; ask.late = true; };
    await late.punchNow();
    const lateHint = "NOT TRIMMED - the chart could not be read over the survey (the console gave no answer it could use to the "
      + "chart read (unanswered in 1800 s)). Punch Out again to ask for it again - the console goes on reading it meanwhile, "
      + "and keeps what it reads.";
    late.updatePatReadout();
    const lateSaid = late.$("#sp_hint").textContent;
    late.HOOK.refresh = async (pt, bbox) => { Object.assign(S.nogo, { bbox, features: [land("M2", -69.56, 42.22, -69.55, 42.23)], ready: true }); };
    await late.punchNow();
    late.dropClip(); late.updatePatReadout();
    check("8d. A NORMAL-SIZE AREA WHOSE OWN READ DID NOT LAND IS SAID WHERE IT STAYS TOO: Punch Out's banner as before, and "
          + "the line under the card NOT TRIMMED with the way on, through a redraw of the card - until a punch of it lands "
          + "(the model's own read and a read in boxes: one rule, said in one place)",
          () => late.log.enc.length === 0 && late.log.refresh.length === 2
                && late.log.banners.includes("Punch Out: the chart could not be read over the survey (the console gave no answer it "
                     + "could use to the chart read (unanswered in 1800 s)) — survey lines were NOT trimmed. Punch Out again to ask "
                     + "for it again - the console goes on reading it meanwhile, and keeps what it reads.")
                && lateSaid === lateHint && late.punchOwnNote() === null
                && /^Drag A \/ B \/ C to adjust/.test(late.$("#sp_hint").textContent),
          () => lateSaid + " || " + late.$("#sp_hint").textContent);
  }

  // ══ 9. THE CAP ═════════════════════════════════════════════════════════════════════════════════
  {
    const WIDE = { W: -70.60, S: 42.00, E: -61.10, N: 43.27 };             // 9.5 degrees: five boxes
    const w = makeWorld({ enc: () => { throw new Error("an area past the cap was read"); } });
    linesOver(w, WIDE, 20000);
    const before = modelNow();
    await w.punchNow();
    const g = w.get(), size = PB.spanSay(w.encBbox(120));         // "9.41° × 1.26°": the pattern is laid out in meters from A
    const WANT = "Punch Out: the chart could not be read over the survey (its area is " + size + ", which takes 5 boxes of "
               + "2.0° or less, and Punch Out reads 4 at most) — survey lines were NOT trimmed. Split the area into 2 or more "
               + "parts and Punch Out each. A part of 4.0° × 4.0° or 8.0° × 2.0° is 4 boxes.";
    check("9. AN AREA OF MORE BOXES THAN A PUNCH READS IS NOT READ AT ALL: no box asked, the model not asked or touched, "
          + "no line cut - and the banner says NOT trimmed, why, and to split the area, word for word",
          () => w.log.enc.length === 0 && w.log.refresh.length === 0 && sameModel(before, modelNow()) && g.patClip === null
                && w.log.banners.includes(WANT) && !w.log.banners.some((b) => /reading the chart over it in/.test(b)),
          () => last(w.log.banners));
    const hint = w.$("#sp_hint").textContent;
    check("9b. ⚠ AND IT IS SAID WHERE IT STAYS - \"Today the refusal is only a history note\": the line under the card says "
          + "NOT TRIMMED, why and what to do, in the warning color, while the drawing lies where it was punched - it had "
          + "gone back to \"Punch Out / Add to plan\"",
          () => /^9\.\d\d° × 1\.2\d°$/.test(size)
                && hint === "NOT TRIMMED - the chart could not be read over the survey (its area is " + size + ", which takes 5 "
                         + "boxes of 2.0° or less, and Punch Out reads 4 at most). Split the area into 2 or more parts and Punch "
                         + "Out each. A part of 4.0° × 4.0° or 8.0° × 2.0° is 4 boxes."
                && w.$("#sp_hint").style.color === "var(--warn)" && w.punchOwnNote() === hint,
          () => hint + " [" + w.$("#sp_hint").style.color + "]");
    w.updatePatReadout();
    const stays = w.$("#sp_hint").textContent === hint;
    w.editingSv = "S7"; w.mission.surveys.push({ id: "S7", no: 7, punched: true });
    const edit = w.punchRefusal();
    w.editingSv = null; w.mission.surveys.length = 0;
    check("9c. ... it stands through every redraw of the card; and the edit of a survey that WAS punched is refused with "
          + "that punch's own finding, as after any punch that had no chart",
          () => stays && edit && /UPDATE S7 REFUSED/.test(edit.text) && edit.text.includes("its area is " + size + ", which takes 5 boxes"),
          () => (edit && edit.text.slice(0, 160)) || "not refused");
    // Add to plan, as drawn: the survey is in the plan NOT punched, and its row and Upload say so
    await w.commitPattern();
    const sv = w.mission.surveys[0], unt = w.untrimmedSurveys();
    const refused = w.untrimmedRefusal(w.mission.waypoints);
    check("9d. ADDED AS DRAWN, the survey is in the plan NOT punched - and it is one of the surveys never trimmed and wider "
          + "than one read (`over`: its area takes more boxes than a punch reads), which UPLOAD REFUSES: \"refuse Start "
          + "until the area is split\", in the banner's own words",
          () => sv && sv.punched === false && unt.size === 1 && unt.get(sv.id).over === true && refused === true
                && /^9\.\d\d° × 1\.\d\d°$/.test(PB.spanSay(unt.get(sv.id).box))
                && last(w.log.banners) === "⚠ UPLOAD BLOCKED — S1 was added without a punch, so its lines were never trimmed "
                     + "against the chart, and they span " + PB.spanSay(unt.get(sv.id).box) + ": wider than the 2.0° one chart read covers. Nothing was "
                     + "read or sent. Its area takes more than the 4 boxes a punch reads: split the area, Punch Out each part "
                     + "and add them in its place.",
          () => last(w.log.banners));
    // the drawing moved: the note was about other water
    const u = makeWorld({ enc: () => { throw new Error("asked"); } });
    linesOver(u, WIDE, 20000);
    await u.punchNow();
    const said = !!u.punchOwnNote();
    linesOver(u, { W: -70.60, S: 42.00, E: -61.20, N: 43.27 }, 20000);
    u.updatePatReadout();
    check("9e. the line is about the drawing it was punched for: moved, the card offers Punch Out again, in its usual words",
          () => said && u.punchOwnNote() === null && /^Drag A \/ B \/ C to adjust/.test(u.$("#sp_hint").textContent)
                && u.$("#sp_hint").style.color === "",
          () => u.$("#sp_hint").textContent);
  }

  // ══ 10. A BOX THAT CANNOT BE READ ═══════════════════════════════════════════════════════════════════════
  {
    // (a) no answer: the wait is the box's own bound, and at its end the read is given up
    const w = makeWorld();
    const timers = [];
    w.HOOK.setTimeout = (fn, ms) => { const t = { fn, ms, off: false }; timers.push(t); if (ms < 60000) globalThis.setTimeout(() => { if (!t.off) fn(); }, 0); return t; };
    w.HOOK.clearTimeout = (t) => { if (t && typeof t === "object") t.off = true; else globalThis.clearTimeout(t); };
    w.HOOK.enc = (u) => boxOfUrl(u).W === SEAM ? new Promise(() => {}) : reply(answer(CHART, boxOfUrl(u)));
    linesOver(w, STRIP, SPACING);
    const before = modelNow();
    const done = w.punchNow();
    await settle(200);
    const asked = w.log.enc.map(boxOfUrl), bound = timers.filter((t) => t.ms >= 60000 && !t.off);
    const waitWas = w.busy;
    const want2 = w.encReadMs(asked[1] || T01);
    bound.forEach((t) => t.fn());                              // the bound of the read in flight runs out
    await done;
    const g = w.get(), min = Math.round(want2 / 60000);
    check("10. A BOX THE CONSOLE DOES NOT ANSWER is waited for as long as the model's own read of that box would be "
          + "(encReadMs of the BOX: " + min + " min, not the half minute of a status ask) and then given up",
          () => asked.length === 2 && waitWas === true && bound.length === 1 && bound[0].ms === want2 && want2 >= 30 * 60000
                && want2 === Math.max(30 * 60000, tilesOf(asked[1]).length * 90000),
          () => "bound " + (bound[0] && bound[0].ms / 60000) + " min for " + tilesOf(asked[1] || T01).length + " tiles; " + bound.length + " timer(s)");
    const WANT = "Punch Out: the chart could not be read over the survey (box 2 of 2: the console gave no answer it could use "
               + "to the chart read (unanswered in " + min + " min)) — survey lines were NOT trimmed. Punch Out again to ask "
               + "for it again - the console goes on reading it meanwhile, and keeps what it reads.";
    check("10b. ... AND THE PUNCH ENDS AS IT DOES FOR ONE BOX THAT COULD NOT BE READ: the lines NOT trimmed, in Punch Out's "
          + "own banner with the box named - nothing cut from the box that did answer - and the way on is to Punch Out "
          + "again; the model untouched",
          () => g.patClip === null && w.log.banners.includes(WANT) && sameModel(before, modelNow()) && w.log.refresh.length === 0
                && g.punchOwn === null && /^the chart could not be read over it \(box 2 of 2: /.test(g.patNoChart),
          () => last(w.log.banners));
    check("10c. ... and the line under the card keeps saying it, with the way on",
          () => w.$("#sp_hint").textContent === "NOT TRIMMED - the chart could not be read over the survey (box 2 of 2: the "
                + "console gave no answer it could use to the chart read (unanswered in " + min + " min)). Punch Out again to "
                + "ask for it again - the console goes on reading it meanwhile, and keeps what it reads.",
          () => w.$("#sp_hint").textContent);

    // ... and it goes when the chart is read: Punch Out again, with the console answering
    w.HOOK.setTimeout = null; w.HOOK.clearTimeout = null;
    w.HOOK.enc = serve(CHART);
    await w.punchNow();
    const good = !!w.get().patClip;
    w.dropClip(); w.updatePatReadout();                        // an edit drops the punch: the card's usual words, not that note
    check("10c2. PUNCH OUT AGAIN, WITH THE CONSOLE ANSWERING, TRIMS IT - and the note is gone for good: an edit after it "
          + "brings back the card's usual words, not NOT TRIMMED",
          () => good && w.punchOwnNote() === null && /^Drag A \/ B \/ C to adjust/.test(w.$("#sp_hint").textContent)
                && w.$("#sp_hint").style.color === "",
          () => w.$("#sp_hint").textContent);

    // (b) the console's own failure, in the FIRST box: the second is not asked
    const f = makeWorld({ enc: () => reply({ error: "cell read failed" }, 502) });
    linesOver(f, STRIP, SPACING);
    await f.punchNow();
    check("10d. THE CONSOLE'S OWN FAILURE (HTTP 502) on the first box ends the read there: NOT trimmed, the box and the "
          + "failure named, the box after it NOT ASKED and said so",
          () => f.log.enc.length === 1 && f.get().patClip === null
                && f.log.banners.includes("Punch Out: the chart could not be read over the survey (box 1 of 2: the console gave "
                     + "no answer it could use to the chart read (HTTP 502 - cell read failed); 1 box after it not asked) — "
                     + "survey lines were NOT trimmed. Punch Out again to ask for it again."),
          () => f.log.enc.length + " asked; " + last(f.log.banners));

    // (c) the console's refusal, and (d) a read that failed with no chart: neither is a sea with no chart
    const r = makeWorld({ enc: (u) => boxOfUrl(u).W === SEAM ? reply({ error: "the chart source is not set up" }, 400) : reply(answer(CHART, boxOfUrl(u))) });
    linesOver(r, STRIP, SPACING);
    await r.punchNow();
    const d = makeWorld({ enc: (u) => { const b = boxOfUrl(u); return reply(b.W === SEAM ? { band: null, features: [], unread: [],
      unread_failed: [[b.W, b.S, b.E, b.N]], note: "NOAA did not answer" } : answer(CHART, b)); } });
    linesOver(d, STRIP, SPACING);
    await d.punchNow();
    check("10e. the console's REFUSAL of a box, and a box read that FAILED with no chart (its squares failed: NOAA did not "
          + "answer), are each a box that could not be read - NOT trimmed, in its words - never a sea with no chart, and "
          + "never a punch against the half that arrived",
          () => r.get().patClip === null && d.get().patClip === null
                && r.log.banners.includes("Punch Out: the chart could not be read over the survey (box 2 of 2: the chart source "
                     + "is not set up) — survey lines were NOT trimmed.")
                && d.log.banners.includes("Punch Out: the chart could not be read over the survey (box 2 of 2: NOAA did not "
                     + "answer) — survey lines were NOT trimmed.")
                && /Punch Out again\.$/.test(d.$("#sp_hint").textContent),
          () => last(r.log.banners) + " || " + last(d.log.banners));

    // (e) a box no chart covers IS a read: the other box trims, and the lines through the unread water are said
    const NONE = [SEAM, T01.S - 0.5, T01.E + 0.5, T01.N + 0.5];                 // no chart at any scale east of the seam
    const e = makeWorld({ enc: (u) => { const b = boxOfUrl(u); return reply(b.W === SEAM ? answer([], b, { unread: [NONE] }) : answer(CHART, b)); } });
    linesOver(e, STRIP, SPACING);
    await e.punchNow();
    const eg = e.get(), eh = last(e.log.hints.filter((h) => /^Punched:/.test(h)));
    const eastBox = boxOfUrl(e.log.enc[1]), eWhere = PB.boxWhere(eastBox);   // the square is the whole of the east box
    const erec = e.log.client.find((x) => x.k === "punch_chart" && x.d.state === "punched");
    check("10f. A BOX NO CHART COVERS IS A READ, as one box partly uncharted is: the lines are trimmed against the box "
          + "that has a chart, and the lines that run through the unread water are COUNTED and said - under the card, and "
          + "in the one banner left standing: TRIMMED IN PART, with WHERE that water lies (the east box, to the hundredth "
          + "of a degree) - which the record holds too",
          () => eg.patClip && !runsInside(eg.patClip, BOX(CAPE)) && /· ⚠ 15 of 15 line\(s\) run through water the chart was not read over: NOT trimmed there/.test(eh)
                && /^41\.99°N to 42\.06°N, 69\.50°W to 68\.4\d°W$/.test(eWhere)
                && last(e.log.banners) === "⚠ TRIMMED IN PART — the chart was read over the survey area in 2 boxes; 15 of 15 line(s) "
                     + "run through 1 square(s) it was not read over, within " + eWhere + " (1 that no chart covers at any scale). "
                     + "Those lines are NOT trimmed there, and Upload refuses a route through that water. Draw the area inside "
                     + "charted water."
                && erec && JSON.stringify(erec.d.where) === JSON.stringify([eastBox.W, eastBox.S, eastBox.E, eastBox.N]),
          () => last(e.log.banners) + " || " + JSON.stringify(erec && erec.d.where));
    // ... and squares whose chart could not be read, inside a box that has a chart
    const FAILSQ = [-70.25, 42.0, -70.0, 42.02], NOSQ = [-69.0, 42.03, -68.75, 42.06];
    const through = (q) => [...Array(15).keys()].filter((k) => lineLat(k) >= q[1] && lineLat(k) <= q[3]).length;
    const p = makeWorld({ enc: serve(CHART, { failed: [FAILSQ], unread: [NOSQ] }) });
    linesOver(p, STRIP, SPACING);
    await p.punchNow();
    const prec = p.log.client.find((x) => x.k === "punch_chart" && x.d.state === "punched");
    check("10g. ... squares of a box whose chart could not be read, and squares no chart covers, are counted by the lines "
          + "that run through them (6 of the 15 through the one, 6 through the other), each named for what it is, and the "
          + "way on is to Punch Out again once the chart can be read",
          () => through(FAILSQ) === 6 && through(NOSQ) === 6
                && last(p.log.banners) === "⚠ TRIMMED IN PART — the chart was read over the survey area in 2 boxes; 12 of 15 line(s) "
                     + "run through 2 square(s) it was not read over, within 42.00°N to 42.06°N, 70.25°W to 68.75°W (1 that no "
                     + "chart covers at any scale, 1 whose chart could not be read). Those lines are NOT trimmed there, and "
                     + "Upload refuses a route through that water. Punch Out again once the chart can be read there."
                && prec && prec.d.lines_unread === 12 && prec.d.squares_unread === 2 && prec.d.squares_failed === 1,
          () => last(p.log.banners));
    // ... AND "Punch Out again" ASKS AGAIN: a press, for a kept read that left squares whose chart could not be read.
    // A punch that is not a press - a strike's re-punch, a punch run again after a pause - keeps the read it has.
    const askedP = p.log.enc.length, idP = p.get().punchOwn.id;
    await p.punchNow();                                        // not a press: the read is kept
    const keptP = p.log.enc.length === askedP && p.get().punchOwn.id === idP;
    p.HOOK.enc = serve(CHART, { unread: [NOSQ] });             // the chart can be read there now
    await p.punchOutPressed();                                 // the press: asked again
    const pressedP = p.log.enc.length, bannerP = last(p.log.banners.filter((b) => /TRIMMED IN PART/.test(b)));
    await p.punchOutPressed();                                 // nothing failed in the read kept now: not asked again
    check("10i. \"Punch Out again once the chart can be read there\" IS TRUE: a PRESS of Punch Out asks the boxes again when the "
          + "read kept left squares whose chart could not be read - and the lines are trimmed there then - while a punch "
          + "that is not a press keeps the read, and so does a press once nothing in it failed (water no chart covers is "
          + "not asked for again: reading it again cannot chart it)",
          () => askedP === 2 && keptP && pressedP === 4 && p.log.enc.length === 4 && p.get().punchOwn.id !== idP
                && /6 of 15 line\(s\) run through 1 square\(s\) it was not read over, within 42\.03°N to 42\.06°N, 69\.00°W to 68\.75°W \(1 that no chart covers at any scale\)\. .* Draw the area inside charted water\.$/.test(bannerP),
          () => "asks " + askedP + " -> " + (keptP ? "kept" : "ASKED") + " -> " + pressedP + " -> " + p.log.enc.length + " || " + bannerP);
    // an OLDER COPY of a chart in a box: said by the punch, in the words the model's own read says it in, and asked again
    // at a press (the console never keeps the older copy: the next read asks NOAA again)
    const OLD = "the current edition or update of US4MA1AB could not be downloaded: US4MA1AB read from an older copy - a correction issued since is not in it";
    const st = makeWorld({ enc: (u) => { const b = boxOfUrl(u), d = answer(CHART, b); if (b.W === SEAM) d.stale = [OLD]; return reply(d); } });
    linesOver(st, STRIP, SPACING);
    await st.punchNow();
    const stHint = last(st.log.hints.filter((h) => /^Punched:/.test(h))), stRec = st.log.client.find((x) => x.k === "punch_chart" && x.d.state === "punched");
    const stAsked = st.log.enc.length;
    await st.punchNow();
    const stKept = st.log.enc.length;
    st.HOOK.enc = serve(CHART);
    await st.punchOutPressed();
    const stHint2 = last(st.log.hints.filter((h) => /^Punched:/.test(h)));
    check("10j. A BOX ANSWERED FROM AN OLDER COPY OF ITS CHART IS SAID by the punch - OLDER CHART IN USE and the console's "
          + "own sentence, under the card, and counted in the record - and a press of Punch Out asks the boxes again, "
          + "after which it is not said",
          () => stHint.includes("chart read in 2 boxes for this punch, band coastal, chart image NOT compared - ⚠ OLDER CHART IN USE: " + OLD + ")")
                && stRec && stRec.d.stale === 1 && stAsked === 2 && stKept === 2 && st.log.enc.length === 4
                && !/OLDER CHART/.test(stHint2) && /chart read in 2 boxes for this punch/.test(stHint2),
          () => stHint.slice(0, 330) + " || asks " + stAsked + " -> " + stKept + " -> " + st.log.enc.length);
    // (f) no chart in ANY box: no coverage, as for one box
    const n = makeWorld({ enc: (u) => reply(answer([], boxOfUrl(u))) });
    linesOver(n, STRIP, SPACING);
    await n.punchNow();
    const askedOnce = n.log.enc.length;
    await n.punchNow();                                        // ... and it is not kept: the next punch asks again
    check("10h. NO CHART IN ANY BOX is Punch Out's own \"found no ENC coverage here\", as for one box: lines unchanged, to "
          + "verify by hand - a read that found no chart is not kept (the next punch asks again, as the model's read is "
          + "while there is no model) - and a punch with nothing unread under its lines raises no TRIMMED IN PART",
          () => n.get().patClip === null && askedOnce === 2 && n.log.enc.length === 4 && n.get().punchOwn === null
                && n.log.banners.includes("Punch Out found no ENC coverage here (no ENC coverage here) — survey lines were NOT trimmed. Verify the plan manually.")
                && !n.log.banners.some((b) => /TRIMMED IN PART/.test(b)),
          () => last(n.log.banners));
  }

  // ══ 11. WHILE IT READS ═══════════════════════════════════════════════════════════════════════════════
  {
    const w = makeWorld();
    const gate = [], ticks = [];
    w.HOOK.enc = (u) => new Promise((res) => gate.push(() => res(reply(answer(CHART, boxOfUrl(u))))));
    w.HOOK.setInterval = (fn) => { ticks.push(fn); return fn; };
    let clock = 1000000;
    const realNow = Date.now; Date.now = () => clock;
    linesOver(w, STRIP, SPACING);
    let pn;
    try {
      pn = w.punchNow();
      await settle(200);
      const banner = last(w.log.banners), first = last(w.log.hints);
      clock += 37000; if (ticks[0]) ticks[0]();               // (the card's one-second timer, should the page have set one)
      const later = last(w.log.hints);
      const turnsWere = w.log.turns;
      gate[0]();
      await settle(200);
      const second = last(w.log.hints), turnsNow = w.log.turns;
      check("11. WHILE IT READS the page says so: one banner - the area's size, the boxes, for this punch alone, the model left "
            + "as it is - and the line under the card names the box in the card's own words for a chart read, with the "
            + "Nogo row's count of the seconds, which goes on counting",
            () => /^2\.\d\d° × 0\.0\d°$/.test(PB.spanSay(w.encBbox(120)))
                  && banner === "Punch Out: the survey area is " + PB.spanSay(w.encBbox(120)) + ", and one chart read covers 2.0° on a side - reading the "
                             + "chart over it in 2 boxes for this punch alone. The keep-out model is left as it is."
                  && first === "Extracting ENC / nogo for the survey area… box 1 of 2 · reading chart… 0 s"
                  && later === "Extracting ENC / nogo for the survey area… box 1 of 2 · reading chart… 37 s"
                  && second === "Extracting ENC / nogo for the survey area… box 2 of 2 · reading chart… 0 s"
                  && w.log.intervals.every((ms) => ms === 1000) && w.log.banners.filter((b) => /reading the chart over it in/.test(b)).length === 1,
            () => banner + " || " + first + " || " + later + " || " + second);
      check("11b. ... AND THE PAGE STAYS USABLE: the read is awaited, never held - the punch is in flight with its first box "
            + "unanswered and this check running - and the page is given its turn between the boxes (each answer is parsed "
            + "on its thread)",
            () => w.busy === true && gate.length === 2 && turnsNow > turnsWere,
            () => "turns given: " + turnsWere + " -> " + turnsNow);
      gate[1]();
      await pn;
    } finally { Date.now = realNow; }
    const g = w.get();
    // the read is kept for the drawing
    const askedWas = w.log.enc.length, idWas = g.punchOwn.id, bannersWere = w.log.banners.filter((b) => /reading the chart over it in/.test(b)).length;
    w.HOOK.enc = serve(CHART);
    await w.punchNow();
    const again = w.log.enc.length;
    linesOver(w, { W: STRIP.W + 0.02, S: STRIP.S + 0.004, E: STRIP.E - 0.05, N: STRIP.N - 0.004 }, SPACING);   // drawn smaller, inside the water read
    await w.punchNow();
    const inside = w.log.enc.length, sameId = w.get().punchOwn.id === idWas;
    check("11c. THE READ IS KEPT while the drawing stays in the water it was read over: punched again, and drawn again "
          + "inside it, no box is asked and no reading banner raised - a clearing punches once a strike",
          () => askedWas === 2 && again === 2 && inside === 2 && sameId && g.patClip
                && w.log.banners.filter((b) => /reading the chart over it in/.test(b)).length === bannersWere,
          () => "asks " + askedWas + " -> " + again + " -> " + inside);
    linesOver(w, { W: STRIP.W - 0.3, S: STRIP.S, E: STRIP.E - 0.3, N: STRIP.N }, SPACING);         // moved west, past the water read
    await w.punchNow();
    const moved = w.log.enc.length;
    S.V.NOGO_MIN_DEPTH_M = 4.0;
    await w.punchNow();
    const floor = w.log.enc.length, floorUrl = last(w.log.enc);
    S.V.NOGO_MIN_DEPTH_M = 3.15;
    w.resetPattern();
    check("11d. ... and asked again for water it does not hold (the drawing moved past it), and for another floor (another "
          + "hull: the console tags the shallow water by the floor asked); Reset drops it with the drawing",
          () => moved === 4 && floor === 6 && /&min_depth=4$/.test(floorUrl) && w.get().punchOwn === null,
          () => "asks " + inside + " -> " + moved + " -> " + floor + "; " + floorUrl);

    // THE CLIP KEPT FOR A STRIKE'S RE-PUNCH IS THE CHART'S OWN: the model comes to hold the same drawing, with another
    // chart of the same band and feature count (what the clip's key names of a chart) - its punch is cut afresh
    {
      const k = await inBoxes(CHART);
      const onBoxes = runsKey(k.get().patClip);
      const OTHER = land("M-other", -69.30, 42.010, -69.20, 42.030);
      Object.assign(S.nogo, { features: [OTHER], bbox: { W: STRIP.W - 1, S: STRIP.S - 1, E: STRIP.E + 1, N: STRIP.N + 1 }, ready: true });
      await k.punchNow();
      check("11f. A CLIP CUT ON THE BOXES READ IS NEVER SERVED TO A PUNCH ON THE MODEL (the clip kept for a strike's "
            + "re-punch names the boxes read it was cut against): the model's punch is cut out of the model's land, and "
            + "runs where the boxes' land was",
            () => k.log.enc.length === 2 && k.get().patFunnel.boxes === undefined && runsKey(k.get().patClip) !== onBoxes
                  && !runsInside(k.get().patClip, BOX(OTHER)) && runsInside(k.get().patClip, BOX(CAPE)),
            () => "through the model's land " + runsInside(k.get().patClip, BOX(OTHER)) + ", through the boxes' " + runsInside(k.get().patClip, BOX(CAPE)));
    }

    // the drawing moved WHILE its chart was read
    const m = makeWorld();
    const hold = [];
    // (box 1 is held; a second box, should it be asked, is answered at once: a punch that went on ends, and fails this
    //  check - it does not wait out the box's bound)
    m.HOOK.enc = (u) => hold.length ? reply(answer(CHART, boxOfUrl(u)))
                                    : new Promise((res) => hold.push(() => res(reply(answer(CHART, boxOfUrl(u))))));
    linesOver(m, STRIP, SPACING);
    const before = modelNow();
    const out = m.punchOut(null, m.slice);
    await settle(200);
    linesOver(m, { W: STRIP.W, S: STRIP.S, E: STRIP.E, N: STRIP.N - 0.02 }, SPACING);              // dragged while box 1 is read
    hold[0]();
    const res = await out;
    check("11e. A DRAWING MOVED WHILE ITS CHART IS READ ENDS THE PUNCH: \"stopped\", nothing cut, nothing kept, the second "
          + "box not asked, no word of a failure - and the record says it moved",
          () => res === "stopped" && m.get().patClip === null && m.get().punchOwn === null && m.log.enc.length === 1
                && !m.log.banners.some((b) => /NOT trimmed|could not be read/.test(b)) && m.punchOwnNote() === null
                && m.log.client.some((x) => x.k === "punch_chart" && x.d.state === "moved") && sameModel(before, modelNow())
                && m.busy === false,
          () => String(res) + ", asked " + m.log.enc.length + ", banners " + m.log.banners.length);
  }

  // ══ 12. THE CLIP, HANDED BACK BETWEEN LINES ══════════════════════════════════════════════════════════════
  {
    // a clock that runs 60 ms a look: the 100 ms slice is up at every second line
    const slow = (w) => { let t = 0; w.HOOK.now = () => (t += 60); };
    const w = makeWorld({ enc: serve(CHART) });
    linesOver(w, STRIP, SPACING); slow(w);
    let pauses = 0, during = [];
    w.HOOK.pause = async () => { pauses++; during.push(w.$("#sp_hint").textContent); };
    const res = await w.punchOut(null, w.slice);
    const ref12 = await inBoxes(CHART);                        // the same punch with Node's own clock: no slice is spent
    const clipPauses = during.filter((h) => /^Punch Out: trimming the lines against the chart - \d+ of 15 lines done…$/.test(h)).length;
    check("12. ON A BOXES READ THE CLIP HANDS THE PAGE BACK BETWEEN LINES once its slice is spent (the guard runs on this "
          + "thread), saying how far it is - and the punch it makes is the punch made in one go",
          () => res === undefined && clipPauses >= 5 && w.get().patClip && w.get().patJoined === true
                && runsKey(w.get().patClip) === runsKey(ref12.get().patClip),
          () => clipPauses + " pause(s) in the clip; " + during.find((h) => /trimming/.test(h)));
    // the operator changes a setting during a pause: the punch stops before another line is cut
    const s = makeWorld({ enc: serve(CHART) });
    linesOver(s, STRIP, SPACING); slow(s);
    // (at the first pause of the CLIP: the read's own turns come before it)
    const inClip = (v) => /^Punch Out: trimming the lines/.test(v.$("#sp_hint").textContent);
    let n = 0;
    s.HOOK.pause = async () => { if (inClip(s) && ++n === 1) s.$("#sp_mindepth").value = "9"; };
    const stopped = await s.punchOut(null, s.slice);
    check("12b. THE OPERATOR'S CHANGE DURING A PAUSE STOPS IT (a depth typed, here) before it cuts another line: "
          + "\"stopped\", no punch written - the lines are not cut at one setting and joined at another",
          () => n >= 1 && stopped === "stopped" && s.get().patClip === null && s.busy === false,
          () => String(stopped) + ", punch " + (s.get().patClip ? "written" : "none"));
    // the chart image changes during a pause: it is run again
    const c = makeWorld({ enc: serve(CHART) });
    linesOver(c, STRIP, SPACING); slow(c);
    let k = 0;
    c.HOOK.pause = async () => { if (inClip(c) && ++k === 1) c.setInk("a new read of the chart image"); };
    const againRes = await c.punchOut(null, c.slice);
    c.HOOK.pause = null;
    await c.punchNow();
    check("12c. A CHART IMAGE READ THAT LANDS DURING A PAUSE RUNS IT AGAIN (\"again\": punchNow punches once more, from the "
          + "boxes read it kept - no box asked twice), and that punch finishes",
          () => k >= 1 && againRes === "again" && c.get().patClip && c.get().patJoined === true && c.log.enc.length === 2,
          () => String(againRes) + ", boxes asked " + c.log.enc.length);
  }

  // ══ 13. THE RED HOPS OF A PUNCH ON A BOXES READ ══════════════════════════════════════════════════════════
  {
    const hop = () => [{ run: 1, turn: false, why: "nogo", by: "land", a: ll(42.01, -69.9), b: ll(42.02, -69.9) }];
    const w = await inBoxes(CHART);
    w.setRed(hop(), true);
    await w.judgeRedHops();
    const red = w.get().patRed[0];
    // the control: a punch on the model asks Upload's router, as it has since 2026-11-06
    const NEAR = { W: -69.84, S: 41.97, E: -69.76, N: 42.04 };
    const m = makeWorld({ enc: () => { throw new Error("asked"); } });
    linesOver(m, NEAR, 500);
    await m.punchNow();
    m.setRed([{ run: 1, turn: false, why: "nogo", by: "land", a: ll(41.99, -69.83), b: ll(42.0, -69.83) }], true);
    await m.judgeRedHops();
    check("13. THE RED HOPS OF A PUNCH CUT ON A BOXES READ ARE NOT PUT TO UPLOAD'S ROUTER: it reads the model, which does not "
          + "hold that water - where it holds nothing every hop would read \"Upload routes it\". They are left to Upload "
          + "(no verdict), and Add to plan is not refused for them; a punch on the model is asked as before",
          () => w.get().patFunnel.boxes === 2 && !(w.HOOK.lanes || []).some((x) => x.op === "hops") && red.upload === null
                && w.punchRefusal() === null
                && m.get().patFunnel.boxes === undefined && (m.HOOK.lanes || []).filter((x) => x.op === "hops").length === 1
                && typeof m.get().patRed[0].upload === "boolean",
          () => "boxes punch asked " + (w.HOOK.lanes || []).length + " (verdict " + red.upload + "); model punch asked "
                + (m.HOOK.lanes || []).length + " (verdict " + m.get().patRed[0].upload + ")");
  }

  // ══ 14. THE RECORD ════════════════════════════════════════════════════════════════════════════════
  {
    const w = await inBoxes(CHART);
    const recs = w.log.client.filter((x) => x.k === "punch_chart").map((x) => x.d);
    const read = recs.find((r) => r.state === "read"), cut = recs.find((r) => r.state === "punched");
    const need = w.encBbox(120);
    const f = makeWorld({ enc: (u) => boxOfUrl(u).W === SEAM ? reply({ error: "boom" }, 502) : reply(answer(CHART, boxOfUrl(u))) });
    linesOver(f, STRIP, SPACING);
    await f.punchNow();
    const failed = f.log.client.filter((x) => x.k === "punch_chart").map((x) => x.d);
    const o = makeWorld({ enc: () => { throw new Error("asked"); } });
    linesOver(o, { W: -70.60, S: 42.00, E: -61.10, N: 42.052 }, SPACING);
    await o.punchNow();
    const over = o.log.client.filter((x) => x.k === "punch_chart").map((x) => x.d);
    check("14. THE SESSION LOG RECORDS WHAT WAS READ (client:punch_chart): the area and how many boxes it takes of how many "
          + "a punch reads, her floor, each box with its tiles, features, unread squares and time, the features kept and "
          + "the copies left out, the seabed's gaps - and then the punch itself: its lines, runs and the clip's time",
          () => recs.length === 2 && read && cut && read.need === 2 && read.most === 4 && read.min_depth === 3.15
                && read.area.length === 4 && Math.abs(read.area[0] - need.W) < 1e-4 && read.boxes.length === 2
                && read.boxes.every((b) => b.ok === true && b.box.length === 4 && b.band === "enc_coastal" && b.tiles > 0 && b.n > 0
                                           && typeof b.ms === "number" && b.unread === 0 && b.unread_failed === 0)
                && read.boxes[0].box[2] === SEAM && read.features === 4 && read.doubled === 2 && read.gaps === 0
                && read.unread === 0 && read.unread_failed === 0 && typeof read.ms === "number"
                && cut.boxes === 2 && cut.lines === 15 && cut.runs === w.get().patClip.length && cut.features === 4
                && typeof cut.clip_ms === "number" && cut.lines_unread === 0 && cut.id === w.get().punchOwn.id,
          () => JSON.stringify(read).slice(0, 330) + " || " + JSON.stringify(cut));
    check("14b. ... AND WHAT WAS NOT: a box that could not be read is recorded with the box, why, and the boxes read before "
          + "it (`failed`, `at`); an area past the cap with the boxes it takes (`over`); none of them a punch",
          () => failed.length === 1 && failed[0].state === "failed" && failed[0].at === 2 && failed[0].boxes.length === 2
                && failed[0].boxes[0].ok === true && failed[0].boxes[1].ok === false
                && /^the console gave no answer it could use to the chart read \(HTTP 502 - boom\)$/.test(failed[0].boxes[1].why)
                && over.length === 1 && over[0].state === "over" && over[0].need === 5 && over[0].most === 4,
          () => JSON.stringify(failed).slice(0, 260) + " || " + JSON.stringify(over));
  }

  // ══ 15. THE OUTLINE'S MODEL, AND THE FOLD ═══════════════════════════════════════════════════════════════
  {
    const w = makeWorld({ enc: serve(CHART) });
    const fr = G.planeFrame({ lat: 42.02, lon: -69.5 }), enf = { land: true, depth: true, haz: true, area: false };
    const own = [land("OWN", -69.52, 42.01, -69.48, 42.03)];
    const n0 = w.log.folds.length;
    const withOwn = w.deferOutlineKo(fr, enf, { min: 3.15, max: 0 }, 0, 1, [], own);
    const withModel = w.deferOutlineKo(fr, enf, { min: 3.15, max: 0 }, 0, 1, []);
    const at = fr.toEN({ lat: 42.02, lon: -69.5 });
    const po = grab("punchOut");
    check("15. A SURVEY WINDOW'S OUTLINE MODEL IS BUILT FROM THE FEATURES IT IS HANDED - the boxes', on a boxes read - and "
          + "folded with them; handed none it is the model's, as before. punchOut hands it the punch's chart at both of "
          + "its calls",
          () => C.blocked(at, withOwn, 5) === true && C.blocked(at, withModel, 5) === false
                && w.log.folds[n0][2] === own && w.log.folds[n0 + 1][2] === undefined
                && (po.match(/deferOutlineKo\(ref, enf, dr, anchorM, (?:highM|L), \[\.\.\.chanExcl, \.\.\.aisExcl\], chart\.features\)/g) || []).length === 2
                && (po.match(/deferOutlineKo\(/g) || []).length === 2,
          () => "over the boxes' land: " + C.blocked(at, withOwn, 5) + ", on the model's features: " + C.blocked(at, withModel, 5));
    // the page's own fold, with the chart image holding one line: the recommended tracks are laid again from the
    // features handed
    const seen = [];
    // eslint-disable-next-line no-new-func
    const fold = new Function("nogo", "chartInk", "trackChans", "bbOf", "CHART_INK_KIND", "CHART_INK_AREA_KIND",
      "\"use strict\";\n" + grab("foldChartInk") + "\nreturn foldChartInk;")(
      { enf: { land: true }, features: ["the model's"] }, { lines: [{ a: ll(42.01, -69.5), b: ll(42.011, -69.5) }], areas: [] },
      (frm, feats) => { seen.push(feats); return "laid"; }, GEOM.bbOf, "a structure", "a footprint");
    const k1 = { lines: [], polys: [], trackChans: "was", chans: [] }, k2 = { lines: [], polys: [], trackChans: "was", chans: [] };
    fold(k1, fr, own); fold(k2, fr);
    check("15b. foldChartInk lays the recommended tracks again from the features it is HANDED (the boxes'), and from the "
          + "model's when it is handed none - a punch on a boxes read would otherwise carry the model's tracks, of other "
          + "water, in its own frame",
          () => seen.length === 2 && seen[0] === own && seen[1][0] === "the model's" && k1.trackChans === "laid" && k1.lines.length === 1,
          () => JSON.stringify(seen.map((x) => (x[0] && x[0].oid) || x[0])));
  }

  // ══ 16. THE SURVEYS NEVER TRIMMED AND WIDER THAN ONE READ, AND UPLOAD ═══════════════════════════════════════════
  const PLAN = () => {
    const wp = (sv, lat, lon) => ({ lat, lon, sv });
    return { surveys: [{ id: "S1", no: 1, name: "T01", punched: false }, { id: "S2", no: 2, name: "", punched: true },
                       { id: "S3", no: 3, name: "", punched: false }, { id: "S4", no: 4, name: "old", punched: null },
                       { id: "S5", no: 5, name: "", punched: false }],
             waypoints: [wp("S1", 42.0, -70.6), wp("S1", 42.0, -68.5), wp("S1", 43.27, -68.5), wp("S1", 43.27, -70.6),
                         wp("S2", 42.0, -70.6), wp("S2", 42.1, -68.5),                    // punched: 2.1 degrees wide
                         wp("S3", 42.0, -70.6), wp("S3", 42.1, -68.6),                    // not punched: 2.0 degrees, one read
                         wp("S4", 42.0, -70.6), wp("S4", 42.1, -68.5),                    // from before surveys were kept
                         wp("S5", 42.0, -70.6), wp("S5", 42.1, -61.1),                    // not punched: 9.5 degrees
                         { lat: 42.0, lon: -60.0 }] };                                    // a free waypoint, far off
  };
  {
    const w = makeWorld({ enc: () => { throw new Error("asked"); } });
    Object.assign(w.mission, PLAN());
    const unt = w.untrimmedSurveys();
    check("16. THE SURVEYS NEVER TRIMMED AND WIDER THAN ONE READ, read off the plan as it stands: added without a punch "
          + "(`punched` false) and its own waypoints span more than the console's limit on a side - S1 (2.10° × 1.27°) and "
          + "S5 (9.5°, `over`: more boxes than a punch reads). Not a punched one however wide, not one a single read "
          + "holds (2.0°), not a plan from before surveys were kept (`punched` unknown), and a free waypoint counts for none",
          () => [...unt.keys()].join(",") === "S1,S5" && unt.get("S1").over === false && unt.get("S5").over === true
                && Math.abs(unt.get("S1").box.W + 70.6) < 1e-9 && Math.abs(unt.get("S1").box.N - 43.27) < 1e-9
                && PB.spanSay(unt.get("S1").box) === "2.10° × 1.27°",
          () => JSON.stringify([...unt.entries()].map(([k, v]) => [k, v.over, PB.spanSay(v.box)])));
    const wps = w.mission.waypoints;
    const okPart = w.untrimmedRefusal(wps.filter((p) => p.sv === "S2" || p.sv === "S3" || p.sv === "S4" || !p.sv));
    const quiet = w.log.banners.length === 0 && w.log.notes.length === 0 && w.log.client.length === 0;
    const refused = w.untrimmedRefusal(wps.filter((p) => p.sv === "S1" || p.sv === "S2"));
    const b1 = last(w.log.banners), n1 = last(w.log.notes), rec = last(w.log.client);
    const both = w.untrimmedRefusal(wps);
    check("16b. UPLOAD'S REFUSAL: a part of the plan that holds none of them is not refused and nothing is said; one that "
          + "holds S1 is - the banner word for word (never trimmed, its span, nothing read or sent, and the way on: ✎, "
          + "Punch Out, Update), a note, and the record (client:upload_untrimmed, the survey and its box)",
          () => okPart === false && quiet && refused === true
                && b1 === "⚠ UPLOAD BLOCKED — S1 T01 was added without a punch, so its lines were never trimmed against the chart, "
                        + "and they span 2.10° × 1.27°: wider than the 2.0° one chart read covers. Nothing was read or sent. ✎ on its "
                        + "row, Punch Out, then Update S1."
                && n1 === "Upload blocked: S1 T01 is not trimmed against the chart."
                && rec.k === "upload_untrimmed" && rec.d.surveys.length === 1 && rec.d.surveys[0].sv === "S1"
                && rec.d.surveys[0].over === false && rec.d.surveys[0].box.join(",") === "-70.6,42,-68.5,43.27" && rec.d.wps === 6,
          () => b1 + " || " + JSON.stringify(rec));
    check("16c. ... and with more than one in the part sent, the first is said in full and the rest named",
          () => both === true && / Update S1\. The same holds for S5\.$/.test(last(w.log.banners))
                && last(w.log.client).d.surveys.map((x) => x.sv).join(",") === "S1,S5" && last(w.log.client).d.surveys[1].over === true,
          () => last(w.log.banners).slice(-80));
    // doUpload itself, to the point where it would read the plan's first waypoint: the refusal comes first
    const run = async (plan) => {
      const said = { reached: [], posts: [], busy: [] };
      // eslint-disable-next-line no-new-func
      const doUpload = new Function("W", "said", "plan",
        "\"use strict\";\nlet uploadBusy = false, lockTransit = null, planGen = 0, runRoute = null, S = {}, asv = {lat: 42.0, lon: -70.0};\n"
        + "const mission = plan, performance = {now: () => 0};\n"
        + "const applyCmdState = () => { said.busy.push(uploadBusy); }, lockEnd = () => {}, flashNote = () => {}, render = () => {};\n"
        + "const waypointsFrom = (m, id) => m.waypoints.slice(m.waypoints.findIndex(p => p.sv === id));\n"
        + "const splitAtHold = () => null, waitHomeSplit = () => null, routeTooLong = () => false;\n"
        + "const cmd = async (...a) => { said.posts.push(a); return {ok: true}; };\n"
        + "const untrimmedRefusal = (wps) => { said.reached.push('untrimmed:' + wps.length); return W.untrimmedRefusal(wps); };\n"
        // the next step of an Upload: reached only when the refusal let it through, and ended there
        + "const uploadTooFar = (wps) => { said.reached.push('far:' + wps.length); return true; };\n"
        + grab("doUpload") + "\nreturn doUpload;")(w, said, plan);
      const res = await doUpload({ issuer: { src: "operator", why: "Upload" } });
      return { res, ...said };
    };
    const blocked = await run(PLAN());
    // the control: the same plan with every survey punched goes on to the next step
    const fine = PLAN(); fine.surveys.forEach((x) => { x.punched = true; });
    Object.assign(w.mission, fine);
    const passed = await run(fine);
    const du = grab("doUpload"), gt = grab("goToSurvey");
    const at = (t) => du.indexOf(t);
    check("16d. doUpload ASKS IT BEFORE ANYTHING IS READ OR SENT: with a survey never trimmed in the plan the Upload ends "
          + "there - nothing posted, the next step never reached, the button put back - and it comes before the plan's "
          + "distance, the tide's read, the question asked with no model (which would send the lines as they are) and the "
          + "model's read. A survey row's Go-To starts only what its upload took",
          () => blocked.res === undefined && blocked.reached.join(",") === "untrimmed:13" && blocked.posts.length === 0
                && blocked.busy.join(",") === "true,false" && passed.reached.join(",") === "untrimmed:13,far:13"
                && at("untrimmedRefusal(wps)") > at("routeTooLong(wps.length)") && at("untrimmedRefusal(wps)") < at("uploadTooFar(wps)")
                && at("uploadTooFar(wps)") < at("uploadTideRisk(") && at("uploadTideRisk(") < at("if(!nogo.ready){")
                && at("if(!nogo.ready){") < at("ensureNogoCovers(") && at("untrimmedRefusal(wps)") > 0
                && /if\(!await doUpload\(\{fromSv: id, issuer: [^)]*\}\)\) return;[\s\S]*await startRun\(/.test(gt),
          () => JSON.stringify(blocked) + " || every survey punched: " + passed.reached.join(","));
  }

  // ══ 17. THE SURVEY'S ROW ═══════════════════════════════════════════════════════════════════════════
  {
    const tb = { style: {}, innerHTML: "", contains: () => false };
    const els = { "#sv_table": tb, "#sv_head": { style: {} }, "#sv_note": { style: {}, textContent: "" }, "#sv_punchall": { title: "" } };
    const plan = PLAN();
    // eslint-disable-next-line no-new-func
    const T = new Function("PB", "SV", "plan", "els", "untrimmedOf",
      "\"use strict\";\nconst {untrimmedTip, UNTRIMMED_TAG} = PB; const {surveyLabel} = SV;\n" + decl(/^const ENC_MAX_SPAN_DEG = [^;]*;/m)
      + "\nconst WATER_WINDOW_MAX_H = 24; let _svTableKey = null, editingSv = null, punchAllBusy = false, pendingHold = null, S = {};\n"
      + "const mission = plan, $ = (q) => els[q], document = {activeElement: null};\n"
      + "const renderAreaList = () => {}, surveyById = (id) => mission.surveys.find(s => s.id === id) || null, cardSurveyId = () => null;\n"
      + "const surveysUploadBlocked = () => new Set(), surveyFigures = () => ({lines: 344, m: 15000000}), surveyProgress = () => ({done: 0, of: 0, any: false});\n"
      + "const surveyTideMoved = () => null, surveyStartT = () => null, surveyDeferredN = () => 0, holdWaiting = () => false, distUnit = () => 'km';\n"
      + "const waitCountdownWrite = () => {}, rocEsc = (t) => String(t), fmtDist = (m) => (m / 1000).toFixed(0) + ' km', surveyDurH = () => null;\n"
      + "const planBLines = () => [], untrimmedSurveys = () => untrimmedOf();\n"
      + grab("renderSurveyTable") + "\nreturn renderSurveyTable;")(PB, SV, plan, els, () => {
        const w = makeWorld({ enc: () => { throw new Error("asked"); } }); Object.assign(w.mission, plan); return w.untrimmedSurveys(); });
    T();
    const rows = tb.innerHTML.split('<div class="svrow').slice(1);
    const tag = "⚠\u00a0not\u00a0trimmed";
    const tipOf = (r) => (/ title="([^"]*)"/.exec(r) || [])[1] || "";
    check("17. THE SURVEY'S ROW SAYS IT: a survey never trimmed and wider than one read carries ⚠ not trimmed among its "
          + "figures, and its tip says why and that Upload refuses it until it is punched - before the manual's reference, "
          + "which stays the tip's last line. No other row carries either",
          () => rows.length === 5 && rows[0].includes(tag) && rows[4].includes(tag) && [1, 2, 3].every((i) => !rows[i].includes(tag))
                && tipOf(rows[0]).includes("; run 1 of 5. ⚠ NOT TRIMMED against the chart: it was added without a punch and its lines span "
                     + "2.10° × 1.27°, wider than the 2.0° one chart read covers. Upload refuses it until it is punched.\n"
                     + "More: Operations manual 9.9 The order the vessel runs the plan in")
                && /, NOT punched; /.test(tipOf(rows[0])) && !/NOT TRIMMED/.test(tipOf(rows[1])) && !/NOT TRIMMED/.test(tipOf(rows[2])),
          () => (rows[0] || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) + " || " + tipOf(rows[0]).slice(-190).replace(/\n/g, " / "));
    plan.surveys[0].punched = true;                                // ✎, Punch Out, Update S1: it is punched now
    T();
    const rows2 = tb.innerHTML.split('<div class="svrow').slice(1);
    check("17b. ... and it goes when the survey is punched: the table is drawn again (its key holds the tag), and S1's row "
          + "and tip no longer say it",
          () => rows2.length === 5 && !rows2[0].includes(tag) && !/NOT TRIMMED/.test(tipOf(rows2[0])) && rows2[4].includes(tag),
          () => (rows2[0] || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120));
    // S5's east end dragged in to 2.0 degrees, and nothing else of its row moved (its lines and length are this world's
    // constants, and it is still not punched): the tag is read off the waypoints, so the table's key must hold their box
    plan.waypoints.find((p) => p.sv === "S5" && p.lon === -61.1).lon = -68.6;
    T();
    const rows3 = tb.innerHTML.split('<div class="svrow').slice(1);
    plan.waypoints.find((p) => p.sv === "S5" && p.lon === -68.6).lon = -68.5;
    T();
    const rows4 = tb.innerHTML.split('<div class="svrow').slice(1);
    check("17c. ... and when its own waypoints come inside one read, or go past it again, with nothing else of the row "
          + "changed: the table is drawn again for the box alone (the tag is read off the waypoints, so the table's key "
          + "holds their box), and the tip gives the new size",
          () => rows3.length === 5 && !rows3[4].includes(tag) && !/NOT TRIMMED/.test(tipOf(rows3[4]))
                && rows4[4].includes(tag) && tipOf(rows4[4]).includes("its lines span 2.10° × 0.10°"),
          () => (rows3[4] || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 100) + " || " + tipOf(rows4[4]).slice(-200, -70));
  }

  // ══ 18. AN AREA OF T01'S LINES ═══════════════════════════════════════════════════════════════════════════
  // T01 was one survey of 6,151 km2 at 411 m line spacing, about 343 lines; its own box was 1.29 x 1.21 degrees, and the
  // read its punch asked for 2.10 x 1.27. Here: T01's lines in a box of that read's size, wider than one read - a band 0.53
  // degrees wide across that box (6,151 km2), 344 lines, 14,900 km of them, and two boxes of synthetic features: 120
  // islets and shoals about a kilometer across along the band, an islet on the seam, 400 more off the band.
  {
    const BASE = 0.53;
    const AREA = [ll(T01.S, T01.W), ll(T01.S, T01.W + BASE), ll(T01.N, T01.E), ll(T01.N, T01.E - BASE)];
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const feats = [deep("D-sea", -70.7, 41.9, -68.4, 43.4, "enc_general")], onBand = [];
    const west = (lat) => T01.W + (lat - T01.S) / (T01.N - T01.S) * (T01.E - BASE - T01.W);
    for (let i = 0; i < 120; i++) {
      const lat = T01.S + 0.02 + (T01.N - T01.S - 0.04) * rnd(), lon = west(lat) + BASE * rnd();
      const f = (i % 2 ? land : shoal)("B" + i, lon, lat, lon + 0.012, lat + 0.008); feats.push(f); onBand.push(f);
    }
    for (let i = 0; i < 400; i++) {
      const lat = T01.S + (T01.N - T01.S) * rnd(), lon = T01.W + (T01.E - T01.W) * rnd();
      feats.push((i % 2 ? land : shoal)("X" + i, lon, lat, lon + 0.01, lat + 0.006));
    }
    const ISLE18 = land("L-seam", SEAM - 0.006, 42.62, SEAM + 0.006, 42.628); feats.push(ISLE18);
    const w = makeWorld({ enc: serve(feats) });
    w.setArea(AREA);
    linesOver(w, T01, SPACING);
    const src = w.patSourceLines(); let km = 0; for (const l of src) km += G.distTo(l[0], l[1]) / 1000;
    const before = modelNow(), t0 = Date.now(), turns0 = w.log.turns;
    await w.punchNow();
    const ms = Date.now() - t0, g = w.get();
    const read = w.log.client.find((x) => x.k === "punch_chart" && x.d.state === "read");
    const cut = w.log.client.find((x) => x.k === "punch_chart" && x.d.state === "punched");
    const inAny = onBand.concat([ISLE18]).filter((f) => runsInside(g.patClip, BOX(f))).length;
    const need = w.encBbox(120);
    check("18. AN AREA OF T01'S LINES COMES OUT TRIMMED: 344 lines 411 m apart, some 15,000 km of them, in a box wider than one "
          + "chart read - the chart read in two boxes, the punch finished and joined, no run through any of the 120 islets "
          + "and shoals along the band or the islet on the seam, the page given its turns, the model untouched (the clip's "
          + "time is this check's note)",
          () => src.length >= 340 && src.length <= 346 && km > 14000 && km < 16000 && need.E - need.W > SERVER_SPAN
                && w.log.enc.length === 2 && g.patClip && g.patClip.length > src.length && g.patJoined === true && inAny === 0
                && read.d.boxes.length === 2 && read.d.features === feats.length && read.d.doubled >= 2
                && cut.d.lines === src.length && cut.d.clip_ms < 60000 && w.log.turns > turns0 && sameModel(before, modelNow())
                && w.log.refresh.length === 0,
          () => "THE CLIP TOOK " + cut.d.clip_ms + " ms of " + ms + " ms for the whole punch: " + src.length + " lines, "
                + Math.round(km) + " km, a " + PB.spanSay(need) + " box, " + read.d.features + " features ("
                + JSON.stringify(read.d.boxes.map((b) => b.n)) + " a box, " + read.d.doubled + " held by both), "
                + g.patClip.length + " runs, " + (w.log.turns - turns0) + " turns given to the page");
  }

  // ══ 19. A BLOCKED HOP OF A PUNCH ON A BOXES READ ═══════════════════════════════════════════════════════════
  // Found by the check of this change before it was committed (2026-12-21). A wall of land across every line, too long
  // for the punch's own search to round: each line is two runs, and the hop between the two cells is red. The punch
  // outlines what blocks it (setViolations) and its banner says what happens to the hop. Two faults: the outlines were
  // placed in the MODEL's frame - the punch built them in the boxes' own (5e) - so the chart drew them about the model's
  // origin, in other water; and the banner said each hop "is put to Upload's own router now", which judgeRedHops does
  // not do for a boxes read (13).
  {
    const WALL = land("L-wall", -69.95, 41.80, -69.90, 42.25);
    const WALLED = [WALL, deep("D-sea", -70.7, 41.9, -68.4, 43.4, "enc_general")];
    const w = await inBoxes(WALLED);
    const g = w.get(), hops = (g.patRed || []).filter((r) => !r.turn), v = last(w.log.violations) || {};
    // the control: the same water punched on the model, in the model's own frame
    const mFrame = G.planeFrame({ lat: 42.3, lon: -69.2 });
    const m = await inOne(WALLED, null, mFrame);
    const mv = last(m.log.violations) || {}, mHops = (m.get().patRed || []).filter((r) => !r.turn);
    check("19. THE BLOCKERS OF A BOXES PUNCH ARE OUTLINED IN THE FRAME THEY WERE BUILT IN: the punch hands setViolations "
          + "its own frame - the boxes', not the model's - with the hop's blocker; a punch on the model hands the "
          + "model's, as its outlines always were",
          () => hops.length >= 1 && g.patFunnel.boxes === 2 && (v.r || []).length >= 1 && v.f === g.punchOwn.frame
                && v.f !== S.nogo.frame && mHops.length >= 1 && m.get().patFunnel.boxes === undefined && mv.f === mFrame,
          () => hops.length + " red hop(s) in boxes, " + (v.r || []).length + " blocker(s), frame the boxes' "
                + (v.f === g.punchOwn.frame) + "; on the model " + mHops.length + " hop(s), frame the model's " + (mv.f === mFrame));
    // THE PAGE'S OWN setViolations AND violationFromReason, lifted: a shape built in one frame, the model in another
    const F_MODEL = G.planeFrame({ lat: 42.005, lon: -69.80 }), F_BOXES = G.planeFrame({ lat: 42.63, lon: -69.55 });
    const corners = [ll(42.60, -69.60), ll(42.60, -69.50), ll(42.66, -69.50), ll(42.66, -69.60)];
    const reason = { mode: "leg", info: { type: "poly", kind: "land", ring: corners.map((c) => F_BOXES.toEN(c)) }, at: ll(42.61, -69.55) };
    const NG = { frame: F_MODEL, ready: true };
    // eslint-disable-next-line no-new-func
    const V19 = new Function("nogo", "fromEN", "render",
      "\"use strict\";\nconst setTimeout = () => 0, clearTimeout = () => {};\n" + decl(/^let nogoViolations=\[\], violationTimer=null;/m) + "\n"
      + grab("violationFromReason") + "\n" + grab("setViolations") + "\nreturn {setViolations, get: () => nogoViolations};")(NG, G.fromEN, () => {});
    const off = (poly) => Math.max(...poly.map((p, i) => G.distTo(p, corners[i])));
    V19.setViolations([reason], F_BOXES);
    const inBoxesFrame = V19.get().map((x) => off(x.poly));
    V19.setViolations([reason]);
    const inModelFrame = V19.get().map((x) => off(x.poly));
    NG.ready = false;
    V19.setViolations([reason], F_BOXES);
    const noModelFramed = V19.get().length;
    V19.setViolations([reason]);
    const noModelBare = V19.get().length;
    check("19b. ... AND THE PAGE DRAWS THEM THERE (setViolations, violationFromReason): a blocker's outline handed with the "
          + "frame it was built in lies where the feature is, to the meter; handed with none it is read in the model's "
          + "frame, as every other caller's is - here 70 km off; with no model in force an outline handed with its frame "
          + "is still drawn, and one handed with none is not, as before",
          () => inBoxesFrame.length === 1 && inBoxesFrame[0] < 1 && inModelFrame.length === 1 && inModelFrame[0] > 50000
                && noModelFramed === 1 && noModelBare === 0,
          () => "with its frame " + (inBoxesFrame[0] || 0).toFixed(2) + " m off; in the model's " + Math.round((inModelFrame[0] || 0) / 1000)
                + " km off; no model: framed " + noModelFramed + ", bare " + noModelBare);
    const said = (x) => x.log.banners.filter((b) => /hop\(s\) between runs are blocked by/.test(b));
    const LEFT = "They do not keep the pattern out of the plan: the keep-out model does not hold this water, so Upload's own "
               + "router is asked when the plan is uploaded, and refuses the upload if it finds no way round one.";
    const NOW = "Each is put to Upload's own router now: a hop it routes turns amber and does not block; one it cannot route "
              + "either keeps the pattern out of the plan, as it would block Upload - Clear blocked lines strikes the runs "
              + "beside it one at a time.";
    check("19c. THE BANNER OF A BOXES PUNCH SAYS WHAT HAPPENS TO ITS RED HOPS: left to Upload, which is asked when the plan "
          + "is uploaded (13) - not \"put to Upload's own router now\"; a punch on the model says that, as before",
          () => said(w).length >= 1 && said(w).every((b) => b.endsWith("with no detour found here (dashed red). " + LEFT) && !b.includes("router now"))
                && said(m).length >= 1 && said(m).every((b) => b.endsWith("with no detour found here (dashed red). " + NOW)),
          () => "boxes: " + String(last(said(w)) || "no banner").slice(-150) + " || model: " + String(last(said(m)) || "no banner").slice(-60));
  }

  __finished = true;
  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall " + ran + " checks passed");
  process.exit(fails ? 1 : 0);
})();
