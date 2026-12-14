// tests/chart_source_card.js - the SRC card lists EVERY chart in view.
//
// WHY THIS EXISTS. The card used to name one cell and count the rest: "US5DE1EF
// +3 in view", with the other names reachable only as a hover tooltip. Andy asked
// for all of them displayed. A survey routinely spans several cells, and the one
// the vessel happens to sit in says nothing about the scale, survey dates or
// currency of the sheets it is about to work over - so the count hid exactly the
// charts the operator needed to look at.
//
// Now: one row per cell, sorted BROAD -> DETAILED by usage band (the cell name's
// 3rd character, S-57 dataset naming) then by name, with the vessel's own cell
// marked and named in words underneath.
//
// TWO CORRECTNESS FIXES CAME WITH IT, and they are the reason this suite exists
// rather than an eyeball:
//   * ONE CELL, SEVERAL POLYGONS. An ENC cell arrives as one Coverage_area feature
//     per polygon, so a folded-by-name list is the only way a cell appears once -
//     and the vessel is "inside" a cell if ANY of its polygons contains the fix.
//   * WHICH CELL IS "MINE". The old code took cells.find(...) - whichever polygon
//     the service happened to return first. Where scales overlap, a navigator is
//     bound to the LARGEST-SCALE chart, so the primary is now the most detailed
//     cell containing the vessel, not the first one seen.
//
//   node tests/chart_source_card.js      # exit 0 = pass, 1 = fail
//
// The card builds an HTML string, so these run the REAL updateChartCard body
// against a stub DOM and assert on what it wrote. PROVEN BY MUTATION (10/10 by mutation):
//     the list renders only the primary (the old "+N in view" shape)   -> 2, 3
//     cells are not folded by name (a 2-polygon cell lists twice)      -> 4
//     inside-ness OVERWRITES per polygon instead of latching           -> 5
//     the primary takes the FIRST containing cell, not the largest     -> 6
//     the sort ignores the usage band and goes alphabetical            -> 7
//     the within-band tie-break is reversed                            -> 7c
//     the per-row usage label is dropped                               -> 7b
//     the bullet legend / not-inside-any sentence is dropped           -> 8, 9
//     rows lose their data-cell key                                    -> 2, 4
// AND 10 more (2026-12-05, the Correction row says what is applied; RUN on scratch copies through ASV_HTML), 10/10:
//     a reading left out read as applied - any, a stale one, a remote one -> 15     a far one read as left out -> 15
//     the reason dropped from the row, or from its tip                 -> 15
//     an override, or a prediction, called "live"                      -> 15b
//     an override's tip naming the stations; its row showing a blend   -> 15b
// AND 3 more (the review of b664da5, RUN the same way), 3/3, each passed by the suite before it - the override fixture
// had one station and no blend was left out:
//     an override's row given the count of the blend it replaced (`&& !wManual` deleted)               -> 15b
//     a blend left out called "the applied offset" in its tip, or described as one station alone       -> 15
//
// THREE OF THOSE CHECKS ONLY BECAME RIGOROUS ON THE SECOND ATTEMPT, and each failure was
// a scenario that could not tell the bug from the fix - the shape the dev guide
// calls out in 6.4. Recorded here because the next person writing a list-rendering
// test will reach for exactly the same three:
//   * ORDER MATTERS IN A FOLD. With the containing polygon listed SECOND, an
//     overwriting fold still ends up true. Only containing-FIRST separates "any
//     polygon counts" from "the last polygon decides" - check 5 runs both orders.
//   * US CELL NAMES CANNOT TEST A BAND SORT. Every US name starts "US", so the
//     usage digit is the 3rd character of an identical prefix and alphabetical
//     order IS band order. A Canadian sheet beside a US one splits them (check 7).
//   * A TIE-BREAK NEEDS A TIE. Three cells one-per-band never exercise the
//     within-band comparator; the four real band-5 Lewes cells do (check 7c).
//
// NOTE: this suite evaluates page code SLOPPY - a direct eval, so the page's function declarations bind into this
// file. The page itself is <script type="module">, which runs STRICT: an assignment to an undeclared name passes
// here and throws in the page. tests/page_strict.js parses the page and its modules as strict modules; that runtime
// difference is not checked anywhere.

// --- crash guard: a throw outside a check() must still REPORT ------------------------
// check() turns a throw inside its own thunk into a failed check. Scenario SETUP is not
// inside one - building a world, eval-ing page code, awaiting a fetch - and a throw there
// would kill the process before a single FAIL line printed. "No FAIL lines" and "the
// process died" are indistinguishable to anything reading stdout, so a mutation that
// crashes this suite would score as SURVIVED. Report it instead, in the normal format.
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

// LAYER-0 HELPERS COME FROM THE REAL MODULES, not from asv.html's source text.
// These moved out of the page on 2026-08-09. Requiring them means a renamed or
// deleted export fails HERE, loudly, instead of silently reverting to a stale copy;
// and the checks below exercise the shipped function rather than an eval of its text.
// Top-level so the suite's DIRECT eval() of page functions still resolves them.
const { llEN } = require("../static/js/geodesy.js");
const { eachRing, pinp, ptInGeom, bboxAround } = require("../static/js/geometry.js");
// whose chart it is, where not a NOAA ENC (2026-12-14): the card's words for one are tests/chart_source.js's subject
const { DEPTH_DATA, DEPTH_DATA_SAY, NOT_NOAA, anyMeanLevel, datumSay, isEnc, isWorldBand, worldWho } = require("../static/js/chartsource.js");

// The vessel-derived parameter block moved to static/js/state.js (2026-08-09). The page
// functions eval'd below read V.NOGO_MIN_DEPTH_M / V.WRECK_RADIUS_M / ..., so the suite
// needs the SAME object the page mutates - and gets it, rather than a stub, so a check
// that leans on a vessel default is reading the real one.
const { V } = require("../static/js/state.js");

// THE REAL MODULE, not its source text lifted out of the page. A renamed or
// deleted export now fails HERE, at load, instead of quietly resolving to a stale
// copy - and the checks below exercise the function that actually ships.
const { qualityAt, nogoDR, waterTrust, WATER_STALE_S, WATER_REMOTE_KM } = require("../static/js/chart.js");   // nogoDR: the floor the Soundings row names (14)
// ... and the Correction row asks the real gate whether a reading is applied (15), and says distances as the page does
const { fmtDist } = require("../static/js/units.js");

// ASV_HTML points this at a SIDECAR copy for a mutation run - without it a sweep writes
// its mutants to a file this suite never reads and scores every one as SURVIVED (audited
// 2026-09-21: 21 of the 53 suites reading this page had no override).
const H = fs.readFileSync(process.env.ASV_HTML
                || path.join(__dirname, "..", "static", "asv.html"), "utf8");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try {
    ok = !!(typeof cond === "function" ? cond() : cond);
    note = typeof detail === "function" ? detail() : detail;
  } catch (e) { ok = false; note = "THREW: " + e.message; }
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

// ---- the page's real code, with the smallest stub world that runs it ------ //
// Everything lives INSIDE the eval and a painter closure comes back out: `let`
// declared in an eval is block-scoped to that eval, so state assigned from the
// outside would be a DIFFERENT binding from the one the card reads - the first
// version of this harness painted an empty card and blamed the page for it.
let code = "const M_PER_DEG_LAT = 111320;\n"
  + "let asv = null, water = {}, nogo = {band:null}, chartBusy = false, chartLastHtml = null;\n"
  + "let center = {lat:0, lon:0};\n"
  + "const sea = {chartInfo:null, enc:{features:[]}, waterOffset:0};\n"
  + "let __body = '';\n"
  + "const NOGO_MIN_DEPTH_M = 2.3;\n"
  + "const $ = sel => sel === '#chartPanel' ? {style:{display:'block'}}\n"
  + "                : sel === '#chartBody' ? {set innerHTML(v){ __body = v; }} : null;\n";
for (const d of ["CHART_DISPLAY_UNITS", "CHART_DATA_UNITS", "CATZOC_LBL", "ENC_USAGE_LBL"])
  code += grabDecl(d) + "\n";
// ptInGeom and qualityAt are REQUIRED at the top of this file, so the sandbox is handed
// the real ones through its parameter list rather than a second copy eval'd beside them.
for (const d of ["CHART_RETRY_MS", "CHART_PART_WORDS"]) code += grabDecl(d) + "\n";
for (const f of ["bandWord", "cellName", "fmtEncDate", "chartPartialSay", "fmtAge", "updateChartCard"]) code += grab(f) + "\n";
// (`wat`, checks 13: {water: the water reading the card shows, info: what the answer carries besides - its band, its
//  `river`}; none, the empty reading and the harbor band every other check paints)
code += "(function(cells, quality, at, retrying, wat){\n"
      + "  asv = at; water = (wat && wat.water) || {}; sea.chartInfo = cells === null ? null\n"
      + "        : Object.assign({band:'enc_harbour', cells:cells, quality:quality||[], note:'no ENC coverage here', retrying: retrying},\n"
      + "                        (wat && wat.info) || {});\n"
      + "  chartLastHtml = null; __body = '';\n"     // the card skips an unchanged write
      + "  updateChartCard(); return __body;\n"
      + "})";
const painter = eval(code.replace("(function(cells, quality, at, retrying, wat){", "const paintCard = (function(cells, quality, at, retrying, wat){")
  + ";\npaintCard.mean = (feats) => { nogo.features = feats; };   // the model's features, which say a mean level (16b)\npaintCard;");

// A square polygon (GeoJSON lon/lat rings) around a center, `d` degrees a side.
const sq = (lat, lon, d) => ({ type: "Polygon", coordinates: [[
  [lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d], [lon - d, lat - d]]] });
const cell = (dsnm, lat, lon, d, extra) =>
  ({ props: Object.assign({ DSNM: dsnm + ".000", CATCOV: "coverage available" }, extra || {}),
     geometry: sq(lat, lon, d) });

// The vessel sits at the DriX base off Lewes.
const AT = { lat: 38.78965, lon: -75.16094 };
const paint = (cells, quality, at, retrying, wat) => painter(cells, quality, at || { lat: AT.lat, lon: AT.lon }, retrying, wat);
// Rows are read by their data-cell key, NOT by scanning for cell names: the name
// also appears in each row's tooltip and in the legend sentence, so a bare name
// scan counts one row three times (it did, and reported a fold bug that wasn't).
const rowsOf = html => [...html.matchAll(/data-cell="([^"]+)"/g)].map(m => m[1]);
const markedOf = html => [...html.matchAll(/data-cell="([^"]+)" data-here="1"/g)].map(m => m[1]);
const uniq = a => [...new Set(a)];

console.log("Chart source card — every chart in view gets a row:");

// The four adjacent harbor cells the real Lewes extract returns, plus a coastal
// and an approach sheet overlapping the same water (broader scales).
const LEWES = [
  cell("US5DE1EF", 38.79, -75.16, 0.02),         // contains the vessel
  cell("US5DE1DF", 38.79, -75.20, 0.02),
  cell("US5DE1DG", 38.83, -75.20, 0.02),
  cell("US5DE1EG", 38.83, -75.16, 0.02),
];

// 1. the reported shape is gone
const one = paint(LEWES);
check("1. THE REPORTED SHAPE IS GONE: no '+N in view' count anywhere",
      () => !/\+\d+\s*in view/.test(one),
      () => (one.match(/\+\d+ in view/) || ["none"])[0]);

// 2/3. every cell is listed, once each
check("2. all four cells are listed, not just the vessel's",
      () => uniq(rowsOf(one)).length === 4,
      () => uniq(rowsOf(one)).join(","));
check("3. ... including the three the vessel is NOT in",
      () => ["US5DE1DF", "US5DE1DG", "US5DE1EG"].every(n => one.includes(n)));

// 4. THE FOLD: one cell delivered as several Coverage_area polygons is ONE row
const split = paint([
  cell("US5DE1EF", 38.79, -75.16, 0.02),
  cell("US5DE1EF", 38.70, -75.30, 0.01),         // same cell, a second polygon
  cell("US5DE1DF", 38.79, -75.20, 0.02),
]);
check("4. a cell arriving as SEVERAL polygons is folded to ONE row",
      () => rowsOf(split).filter(n => n === "US5DE1EF").length === 1,
      () => "rows: " + rowsOf(split).join(","));

// 5. ... and the vessel counts as inside it if ANY polygon contains the fix.
// BOTH ORDERS ARE NEEDED, and finding that out cost a surviving mutation: with the
// containing polygon listed SECOND, a fold that OVERWRITES the flag (e.here = ...)
// still lands on true and looks correct. Only the containing-FIRST case separates
// "any polygon counts" from "the last polygon decides".
const holds = (...cells) => markedOf(paint(cells)).join(",");
check("5. inside-ness survives the fold, in EITHER polygon order (any polygon counts, "
      + "not the last one seen)",
      () => holds(cell("US5DE1EF", 38.70, -75.30, 0.01),      // outside, listed first
                  cell("US5DE1EF", 38.79, -75.16, 0.02)) === "US5DE1EF"
         && holds(cell("US5DE1EF", 38.79, -75.16, 0.02),      // inside, listed first
                  cell("US5DE1EF", 38.70, -75.30, 0.01)) === "US5DE1EF",
      () => "second-holds: [" + holds(cell("US5DE1EF", 38.70, -75.30, 0.01),
                                      cell("US5DE1EF", 38.79, -75.16, 0.02))
          + "]  first-holds: [" + holds(cell("US5DE1EF", 38.79, -75.16, 0.02),
                                        cell("US5DE1EF", 38.70, -75.30, 0.01)) + "]");
check("5b. ... and the marked cell is the one the legend names",
      () => /● the vessel is on <b[^>]*>US5DE1EF<\/b>/.test(
              paint([cell("US5DE1EF", 38.79, -75.16, 0.02), cell("US5DE1DF", 38.79, -75.20, 0.02)])));

// 6. THE PRIMARY. Three overlapping scales all contain the vessel; the largest
// scale (highest usage digit) is the one a navigator is bound to. The coastal
// sheet is listed FIRST in the payload, which is what the old cells.find() took.
const OVERLAP = [
  cell("US3DE1AA", 38.79, -75.16, 0.5),          // coastal  (3) - first in the array
  cell("US5DE1EF", 38.79, -75.16, 0.02),         // harbor  (5)
  cell("US4DE1BB", 38.79, -75.16, 0.2),          // approach (4)
];
const ov = paint(OVERLAP);
check("6. the primary is the LARGEST-SCALE cell containing the vessel, not the first returned",
      () => /● the vessel is on <b[^>]*>US5DE1EF<\/b>/.test(ov),
      () => (ov.match(/the vessel is on [^(]*/) || ["?"])[0]);
check("6b. ... and it says how many cells cover the vessel when several do",
      () => ov.includes("largest scale of 3 covering it"));

// 7. sorted BROAD -> DETAILED by usage band, then by name.
// MIXED PRODUCER CODES ON PURPOSE. Every US cell name starts "US", so the usage
// digit is the 3rd character of an otherwise identical prefix - which makes a
// plain alphabetical sort produce the SAME order as a band sort, and a check built
// on US names alone cannot tell the two apart (it didn't: the alphabetical
// mutation survived it). A Canadian harbor sheet beside a US coastal one splits
// them: by band CA5 comes last, alphabetically it comes first. This is a real
// case, not a contrivance - CA and US cells overlap all over the Great Lakes.
const MIXED = [
  cell("CA5ON1AA", 38.79, -75.16, 0.02),         // harbor (5) - alphabetically FIRST
  cell("US3DE1ZZ", 38.79, -75.16, 0.5),          // coastal (3) - alphabetically LAST
];
check("7. cells sort by usage BAND (broad first), not alphabetically",
      () => rowsOf(paint(MIXED)).join(",") === "US3DE1ZZ,CA5ON1AA",
      () => rowsOf(paint(MIXED)).join(","));
// The tie-break needs cells in the SAME band or it never runs - `ov`'s three sheets
// are one per band, so reversing the tie-break survived it. The four real Lewes
// cells are all band 5, and they arrive from the service in a different order.
check("7c. ... and within one band they sort by name (the four band-5 Lewes cells)",
      () => rowsOf(one).join(",") === "US5DE1DF,US5DE1DG,US5DE1EF,US5DE1EG",
      () => rowsOf(one).join(","));
check("7b. the usage band is spelled out per row, not left as a digit",
      () => ov.includes("Coastal") && ov.includes("Approach") && ov.includes("Harbor"));

// 8/9. the marker is explained, and the vessel-outside case says so plainly
check("8. the bullet is explained in words (a bare green dot is a guess)",
      () => /● the vessel is on/.test(one));
const away = paint(LEWES, [], { lat: 10.0, lon: 10.0 });
check("9. a vessel inside NONE of the listed cells is told so, not given a false primary",
      () => away.includes("not inside any of these cells") && !/● the vessel is on/.test(away),
      () => (away.match(/the vessel is [^<]*/) || ["?"])[0]);
check("9b. ... and the cells are still all listed in that case, none of them marked",
      () => uniq(rowsOf(away)).length === 4 && markedOf(away).length === 0);

// 10. the rest of the title block still renders (this card is not just a list)
check("10. the title block survives: usage, units, datum and the ZOC section",
      () => one.includes("Usage") && one.includes("Soundings") && one.includes("Datum")
         && one.includes("At the vessel") && one.includes("Not for navigation"));
check("11. no ENC coverage still reads as a note, not an empty list",
      () => { const empty = paint([]);
              return empty.includes("no ENC coverage here") && !/charts? in view/i.test(empty); });

// ── 12-12d. AN ANSWER NOAA DID NOT GIVE WHOLE IS SHOWN, NOT KEPT (Andy, 2026-10-17: "The SRC chip is not updating. Chart
//    source card is not getting data") ──────────────────────────────────────────────────────────────────────────────
// The console serves an answer with a failed query once and never keeps it ("not read whole (Coverage_area)"); the page
// adopted its box, and a box that covers the vessel is never asked again - so one NOAA failure (measured, for the water he
// was surveying: the cell query failed, then answered whole) left the card with no chart for as long as she stayed there.
// ensureChartInfo driven here against a console that answers as the test says, on a clock the test moves.
(async () => {
  let code2 = "const M_PER_DEG_LAT = 111320;\n"
    + grabDecl("CHART_RETRY_MS") + "\n" + grabDecl("CHART_PART_WORDS") + "\n" + grabDecl("chartInfoBox") + "\n"
    + "let asv = {lat: 43.038327, lon: -70.640525}, center = {lat: 0, lon: 0}, nogo = {bbox: null};\n"
    + "const sea = {chartInfo: null}; let __paints = 0; function updateChartCard(){ __paints++; }\n"
    + grab("chartPartial") + "\n" + grab("bboxCovers") + "\nasync " + grab("ensureChartInfo") + "\n"
    + "({ ensure: ensureChartInfo, st: () => ({ info: sea.chartInfo, box: chartInfoBox, retryAt: chartRetryAt, busy: chartBusy }) })";
  const realFetch = globalThis.fetch, realNow = Date.now;
  let clock = 1.79e12, asked = [], answers = [];
  globalThis.fetch = (url) => { asked.push(url); const a = answers.shift();
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(a || { error: "no answer queued" }) }); };
  Date.now = () => clock;
  try {
    const W = eval(code2);
    const QZ = [{ props: { CATZOC: "2" }, geometry: sq(43.038, -70.64, 0.05) }];
    const CELLS = [cell("US5PSMCD", 43.038, -70.64, 0.05)];
    answers.push({ band: "enc_harbour", cells: [], quality: QZ, note: "not read whole (Coverage_area)", partial: ["Coverage_area"] });
    await W.ensure();
    const p1 = W.st();
    clock += 10000; await W.ensure(); const at10 = asked.length;
    clock += 21000; answers.push({ band: "enc_harbour", cells: CELLS, quality: QZ, note: "" }); await W.ensure();
    const p2 = W.st(), at31 = asked.length;
    clock += 60000; await W.ensure(); const later = asked.length;
    check("12. A PARTIAL ANSWER IS SHOWN, NOT KEPT: NOAA's cell query failed - the answer is shown with what came, names "
          + "what did not, and its box is NOT adopted; nothing is asked 10 s on, it is asked again past CHART_RETRY_MS (30 s), "
          + "and the whole answer that comes then IS kept - nothing asked a minute later",
          () => p1.info && JSON.stringify(p1.info.retrying) === '["Coverage_area"]' && p1.info.quality.length === 1
                && p1.box === null && p1.retryAt === 1.79e12 + 30000 && !p1.busy && at10 === 1 && at31 === 2
                && p2.box && !p2.info.retrying && p2.info.cells.length === 1 && p2.retryAt === 0 && later === 2,
          () => JSON.stringify({ retrying: p1.info && p1.info.retrying, box1: p1.box, at10, at31, kept: !!p2.box, later }));
    // 12b. a console from before `partial`: its note says it, read the same way - both classes
    const W2 = eval(code2);
    answers.push({ band: "enc_harbour", cells: [], quality: [], note: "not read whole (Coverage_area, Quality_of_Data_area)" });
    await W2.ensure();
    const q2 = W2.st();
    check("12b. ... and from a console before `partial` the note is read the same way: both classes named, the box not kept",
          () => q2.info && JSON.stringify(q2.info.retrying) === '["Coverage_area","Quality_of_Data_area"]' && q2.box === null,
          () => JSON.stringify({ retrying: q2.info && q2.info.retrying, box: q2.box }));
    // 12d. an honest empty answer is kept, as before
    const W3 = eval(code2);
    answers.push({ band: null, cells: [], quality: [], note: "no ENC coverage here" });
    await W3.ensure(); const n3 = asked.length; clock += 60000; await W3.ensure();
    check("12d. an answer that is WHOLE and empty (no ENC coverage here) is kept as before - not asked again while she stays in it",
          () => W3.st().box && !W3.st().info.retrying && asked.length === n3,
          () => JSON.stringify({ box: !!W3.st().box, asked: asked.length - n3 }));
    // 12e. a band-null answer that came from a FAILURE (`failed`: the breaker's "ENC offline", or a band pick whose every query
    //      raised) is shown and asked again - never kept as "no chart here" for as long as she stays in the box (2026-10-18 review)
    const W4 = eval(code2);
    answers.push({ band: null, cells: [], quality: [], note: "ENC offline", failed: true });
    const t4 = clock; await W4.ensure(); const q4 = W4.st(), n4 = asked.length;
    clock += 10000; await W4.ensure(); const at10e = asked.length;
    clock += 21000; answers.push({ band: "enc_harbour", cells: CELLS, quality: QZ, note: "" }); await W4.ensure();
    const q4b = W4.st();
    check("12e. a FAILURE answered as band null (ENC offline; the service not answering) is shown, NOT kept: its box not adopted, "
          + "its words carried as a retry, asked again past CHART_RETRY_MS - and the whole answer that comes then is kept",
          () => q4.box === null && q4.info.retrying && /^!ENC offline/.test(q4.info.retrying[0]) && q4.retryAt === t4 + 30000
                && at10e === n4 && q4b.box && !q4b.info.retrying && asked.length === n4 + 1,
          () => JSON.stringify({ box: q4.box, retrying: q4.info && q4.info.retrying, retryAt: q4.retryAt - t4, asked: [n4, at10e, asked.length], kept: !!q4b.box }));
  } finally {
    globalThis.fetch = realFetch; Date.now = realNow;
  }
  // 12c. the card says it
  const noCells = paint([], [], null, ["Coverage_area"]);
  const noZoc = paint(LEWES, [], null, ["Quality_of_Data_area"]);
  check("12c. THE CARD SAYS IT: with the cells missing it names them and that they are asked again every 30 s - not the "
        + "console's bare note, not 'no ENC coverage here'; with the zones of confidence missing, the vessel's own section "
        + "says so - not 'no quality polygon at this position'",
        () => /NOAA did not answer whole for the chart cells - asked again every 30 s/.test(noCells) && !/no ENC coverage here/.test(noCells)
              && /NOAA did not answer whole for the zones of confidence/.test(noZoc) && !/no quality polygon at this position/.test(noZoc)
              && rowsOf(noZoc).length > 0,
        () => JSON.stringify({ noCells: noCells.replace(/<[^>]+>/g, "").slice(0, 120), zoc: /zones of confidence/.test(noZoc) }));

  // 13. A RIVER CELL'S DATUM (2026-11-23, the Corps' river charts): its depths are below the river's own low-water
  //     reference plane and the console adds no station's level to them (keepouts.js asCharted) - so the card must not
  //     say the station's datum and its live correction for it. The same reading beside NOAA's cell says both.
  const WAT = { water: { ok: true, datum: "MLLW", offset_m: 0.42, name: "Test Station", station: "8760000" } };
  const plain = h => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const riv = plain(paint([cell("U37TSTAA", AT.lat, AT.lon, 0.02)], [], null, undefined, Object.assign({ info: { band: "enc_river" } }, WAT)));
  const sea13 = plain(paint(LEWES, [], null, undefined, WAT));
  check("13. A RIVER CELL'S DEPTHS ARE AS CHARTED, AND THE CARD SAYS SO: the vessel in one of the Corps' river cells "
        + "(U37..., usage 7) reads its usage River, its datum the river low-water reference and its correction none - "
        + "not the station's MLLW and +0.42 m live, which no river depth takes; in NOAA's cell, the same reading's "
        + "datum and live correction as before",
        () => /Usage River/.test(riv) && /Datum river low-water reference/.test(riv)
              && /Correction none: river depths as charted/.test(riv) && !/MLLW/.test(riv) && !/\+0\.42 m live/.test(riv)
              && /Datum MLLW/.test(sea13) && /Correction \+0\.42 m live/.test(sea13) && !/river low-water/.test(sea13),
        () => JSON.stringify({ river: (riv.match(/Usage.{0,40}|Datum.{0,40}|Correction.{0,40}/g) || []),
                               noaa: (sea13.match(/Datum.{0,30}|Correction.{0,30}/g) || []) }));
  // 13b. ... and a river chart that did not answer, or answered in part, is said as the Corps' (asv_console.py's
  //      `river` on a failure, the band on a partial answer) - not as NOAA's service, which was never asked
  const rivDown = plain(paint([], [], null, ["!the Corps' river chart cells could not be read (timed out)"],
                              { info: { band: null, river: true, failed: true } }));
  const rivPart = plain(paint([], [], null, ["Coverage_area"], { info: { band: "enc_river" } }));
  const noaaDown = plain(paint([], [], null, ["!timed out"], { info: { band: null, failed: true } }));
  check("13b. A RIVER CHART THAT DID NOT ANSWER, OR ANSWERED IN PART, IS SAID AS THE CORPS': \"the Corps' river chart did "
        + "not answer (...)\" and \"the Corps did not answer whole for the chart cells\" - never \"NOAA's chart "
        + "service\", which was not asked; NOAA's failure still NOAA's",
        () => /the Corps' river chart did not answer \(the Corps' river chart cells could not be read/.test(rivDown)
              && !/NOAA/.test(rivDown) && /the Corps did not answer whole for the chart cells/.test(rivPart)
              && !/NOAA/.test(rivPart) && /NOAA's chart service did not answer \(timed out\)/.test(noaaDown),
        () => JSON.stringify({ down: rivDown.trim().slice(0, 110), part: rivPart.trim().slice(0, 80),
                               noaa: noaaDown.trim().slice(0, 60) }));

  // 14 (the review of 2026-11-29): the Soundings row named the hull's own floor (V.NOGO_MIN_DEPTH_M) as "the nogo floor
  // for this vessel"; the chart is built at nogoDR() - the operator's Min depth where that is deeper.
  {
    const keep = [V.NOGO_MIN_DEPTH_M, V.OPER_MIN_DEPTH_M];
    V.NOGO_MIN_DEPTH_M = 1.2; V.OPER_MIN_DEPTH_M = 3.5;
    const deep = paint(LEWES, []);
    V.OPER_MIN_DEPTH_M = 0;
    const own = paint(LEWES, []);
    V.NOGO_MIN_DEPTH_M = keep[0]; V.OPER_MIN_DEPTH_M = keep[1];
    const said = (h) => (h.match(/The ENC data, the [^"<]{0,48}/) || [""])[0];
    check("14. the Soundings row names the floor IN FORCE - the operator's Min depth where it is deeper than the hull's",
          () => /the 3\.5 m nogo floor in force/.test(deep) && /the 1\.2 m nogo floor in force/.test(own),
          () => JSON.stringify([said(deep), said(own)]));
  }

  // 15-15b (2026-12-05). THE CORRECTION ROW SAYS WHAT IS APPLIED. It read "+1.16 m live" for a station 800 km away and
  // for a reading 42 minutes old - neither is added to a charted depth (chart.js effectiveWaterOffset) - and "live" for
  // the operator's own override and for a tide prediction. The real gate (waterTrust) decides, as it does for the model.
  {
    // (the row is read through `plain`, whose \s folds an age's no-break space into a plain one)
    const st = (km) => [{ id: "8760000", name: "Test Station", dist_km: km, offset_m: 0.42 }];
    const rd = (extra) => ({ water: Object.assign({ ok: true, datum: "MLLW", offset_m: 0.42, name: "Test Station", station: "8760000",
      source: "station", data_kind: "observed", dist_km: 1.2, age_s: 11 * 60, stations: st(1.2) }, extra) });
    const corr = (w) => { const h = paint(LEWES, [], null, undefined, w);
      const m = h.match(/<span style="min-width:84px;[^>]*>Correction<\/span><span style="flex:1;" title="([^"]*)">([\s\S]*?)<\/span><\/div>/);
      return m ? { tip: m[1], html: m[2], row: plain(m[2]).trim() } : { tip: "", html: "", row: "(no Correction row)" }; };
    // (two stations: a blend. An override keeps the stations of the console's last read - asv_console.py WaterLevel.snapshot
    //  builds it over that reading - so an override over a blend is the ordinary shape on a coast: the review of b664da5)
    const two = (km) => st(km).concat([{ id: "8760001", name: "Other", dist_km: 9, offset_m: 0.5 }]);
    const live = corr(rd({})), remote = corr(rd({ dist_km: 800, stations: st(800) }));
    const stale = corr(rd({ age_s: 42 * 60 })), both = corr(rd({ age_s: 42 * 60, dist_km: 800, stations: st(800) }));
    const staleBlend = corr(rd({ age_s: 42 * 60, stations: two(1.2) }));
    const manual = corr(rd({ source: "manual", offset_m: 1.2, age_s: null, stations: two(800), dist_km: 800 }));
    const pred = corr(rd({ data_kind: "predicted" })), none = corr({ water: { ok: false, datum: "MLLW" } });
    const blend = corr(rd({ stations: two(1.2) }));
    const atLimit = corr(rd({ age_s: WATER_STALE_S, dist_km: WATER_REMOTE_KM, stations: st(WATER_REMOTE_KM) }));
    const MORE = /\nMore: Operations manual 7\.2 How far away is the tide you are using$/;
    check("15. the Correction row says what is ADDED to charted depths: a station's reading that is not applied - remote, "
          + "stale, or both, one station or a blend - reads \"none: +0.42 m NOT applied\" with the reason, never \"live\", "
          + "and a blend left out is named the reading, not the applied offset; one that is applied reads live, at the "
          + "gate's own limits too",
          () => live.row === "+0.42 m live" && atLimit.row === "+0.42 m live"
                && remote.row === "none: +0.42 m NOT applied (station 800 km away)"
                && stale.row === "none: +0.42 m NOT applied (42 min old)"
                && both.row === "none: +0.42 m NOT applied (station 800 km away, 42 min old)"
                && staleBlend.row === stale.row
                && /the reading is an inverse-distance blend of 2 stations/.test(staleBlend.tip) && !/applied offset/.test(staleBlend.tip)
                && [remote, stale, both, staleBlend].every((r) => !/live/.test(r.row) && /color:var\(--warn\)/.test(r.html)
                     && /\n\nNOT APPLIED to charted depths \(.*\): every depth is read at chart datum\./.test(r.tip) && MORE.test(r.tip))
                && !/NOT APPLIED/.test(live.tip) && MORE.test(live.tip) && none.row === "none (uncorrected)",
          () => JSON.stringify([live.row, atLimit.row, remote.row, stale.row, both.row, staleBlend.row, none.row,
                                (staleBlend.tip.match(/the [a-z ]+ is an inverse-distance blend of \d+ stations/) || [""])[0]]));
    check("15b. ... and an applied number is named for what it is: the operator's own reads \"manual override\" - never "
          + "live, never left out for a far station, never given the count of the station blend it replaced, its tip "
          + "the Water m box and not a station - a tide prediction reads \"predicted\", and a blend keeps its count",
          () => manual.row === "+1.20 m manual override" && /^Manual override: the number typed in the Water m box/.test(manual.tip)
                && !/CO-OPS|blend|NOT APPLIED/.test(manual.tip) && MORE.test(manual.tip)
                && pred.row === "+0.42 m predicted" && /A tide PREDICTION, not a measurement/.test(pred.tip)
                && blend.row === "+0.42 m live idw 2" && /the applied offset is an inverse-distance blend of 2 stations/.test(blend.tip),
          () => JSON.stringify([manual.row, pred.row, blend.row, manual.tip.slice(0, 60)]));
  }

  // 16-16b (2026-12-14). ANOTHER COUNTRY'S CHART, where no NOAA ENC covers the water (tests/chart_source.js holds the words)
  {
    const NL = { band: "enc_nl", country: "Netherlands", publisher: "Agency N", license: "L-N", issued: ["2026-12-08"] };
    const ask = (feats, cells) => { painter.mean(feats);
      const h = paint(cells || [cell("1R7TST01", AT.lat, AT.lon, 0.02)], [], null, undefined, Object.assign({ info: { band: "enc_nl", world: [NL] } }, WAT));
      painter.mean(undefined); return h; };
    const low = plain(ask([{ role: "depth_area", band: "enc_nl" }])), mean = plain(ask([{ role: "depth_area", band: "enc_nl", mean_level: true }]));
    const none = plain(ask([], [])), us = plain(paint(LEWES, [], null, undefined, WAT));
    const NO = { band: "enc_no", country: "Norway", publisher: "Agency K", license: "L-K", enc: false, issued: ["2026-12-14"] };
    const no = plain(paint([cell("NOD2954", AT.lat, AT.lon, 0.02)], [], null, undefined, Object.assign({ info: { band: "enc_no", world: [NO] } }, WAT)));
    check("16. ANOTHER COUNTRY'S CHART: the card opens with NOT A NOAA ENC and whose chart it is - with no cell in view too - and NOAA's card "
          + "says neither",
          () => [low, mean, none].every((t) => t.trim().startsWith("NOT A NOAA ENC " + worldWho(NL))) && !/NOT A NOAA/.test(us),
          () => low.slice(0, 120) + " | " + none.slice(0, 160));
    check("16a. ... and where it is no ENC but the DATA one is drawn from, that is said with its name, and what it does not hold",
          () => no.trim().startsWith("NOT A NOAA ENC " + worldWho(NO) + " \u2014 " + DEPTH_DATA + ". " + DEPTH_DATA_SAY + ".")
                && ![low, mean, none, us].some((t) => t.includes(DEPTH_DATA)), () => no.slice(0, 260));
    check("16b. ... its soundings are in METERS, its datum a low water and its correction none - 0.5 m off where part of it is charted below a "
          + "mean level - never the near US station's datum or reading, nor a river's, whatever its usage reads",
          () => /Soundings chart and data in meters/.test(low) && low.includes("Datum " + datumSay(false).datum + " Correction " + datumSay(false).corr)
                && mean.includes("Datum " + datumSay(true).datum + " Correction " + datumSay(true).corr)
                && ![low, mean].some((t) => /MLLW|0\.42|river low-water|feet/.test(t)) && /MLLW/.test(us),
          () => JSON.stringify([low, mean].map((t) => (t.match(/Soundings.{0,40}|Datum.{0,100}/g) || []))));
  }

  console.log(ran + " checks, " + fails + " failed");
  process.exit(fails ? 1 : 0);
})();
