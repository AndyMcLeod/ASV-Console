// tests/depth_spacing.js - a survey pattern's DEFAULT line spacing is 3 x the shallowest charted depth in its water
// (2026-11-28).
//
// Andy: "Default line spacing for survey patterns should be 3x shallowest depth in the survey area/boundary box. Then
// the user can modify as necessary." Asked what "shallowest" is, he chose the shallowest SOUNDING or CONTOUR charted
// inside the area, a depth band's lower limit only where there is neither. Charted, at datum; only the water the punch
// keeps (its floor, its Max depth).
//
// DRIVEN: static/js/depthspacing.js directly (pure); the page's own depthSpacingAsk, renderDepthSpacing,
// spacingIsDefault, depthSpacingRing and depthSpacingDR in a world of their own, the console's chart read a stub that
// answers when told to; surveyPattern's fallback; the typed Spacing and Direction handlers as the page has them; and the
// wiring - which events ask - read off the page's text.
//
//   node tests/depth_spacing.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// ASV_HTML and DEPTHSPACING_JS point this at SIDECAR copies for a mutation run - every read of those two files goes
// through them.
//
// PROVEN BY MUTATION (sidecar mutants, 2026-11-28, each killed): a sounding counted by the box alone -> 1 and 6; the floor not held
// -> 2; a contour's crossing not looked for -> 3; bands asked before soundings -> 4; a band's hole not subtracting -> 5;
// the spacing not rounded to 0.1 m -> 7; no seq check (a stale answer applied) -> 13; a newer ask not ending the read
// in flight -> 13; the read waited a flat minute, not the page's wait for its box -> 10; applied though the operator set
// the spacing -> 14; applied over a punch -> 15; the model's features not used where they cover -> 16; the list's seed
// key not kept in step -> 19; surveyPattern deaf to the default -> 12; the typed spacing left the default's -> 20; a
// typed direction taking the default away -> 21; the wiring (22) one line each.
//
// A DEFAULT NEVER ASKS FOR MORE LINES THAN A PATTERN DRAWS, AND THE FILE'S OWN SPACING (22-24; 2026-12-11/12, step 6 of
// the outstanding list) - PROVEN BY MUTATION (mutate_step6.py: a sidecar copy, one change at a time): 14 of the page's
// 15 mutants there killed - the default never raised, a spacing set raised, the depth's default not raised, a raise not
// undone when asked again, or not said, never fitted when asked again, an area's seed or a carried spacing not fitted
// (22), Reset pattern keeping a raise (22, made to catch it), the file's spacing laid as a default, at 90 degrees or
// over a spacing set, a default's read still answering (24's note and log once it lands, made to catch it), and the
// file's spacing not said. The 15th, the step past the first spacing tried made half a meter, is equivalent: the first,
// the width over 600 rounded up to a tenth, always fills, so the step is never taken.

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
const DEPTHSPACING_JS = process.env.DEPTHSPACING_JS || path.join(__dirname, "..", "static", "js", "depthspacing.js");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const DS = require(DEPTHSPACING_JS);
const GD = require("../static/js/geodesy.js");
const GM = require("../static/js/geometry.js");
const KO = require("../static/js/keepouts.js");   // (the chart read's door, asv.html chartFeatures, reads through it)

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
function decl(name) {
  const m = H.match(new RegExp("const " + name + " = [^;]+;"));
  if (!m) throw new Error("test setup: const " + name + " not found");
  return m[0];
}
/** A handler the page assigns inline: `$("#id").onchange = ()=>{ ... };` - its arrow function's text. */
function handler(id) {
  const at = H.indexOf('$("#' + id + '").onchange = ');
  if (at < 0) throw new Error("test setup: the " + id + " handler not found");
  let k = H.indexOf("{", at), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(H.indexOf("()", at), k + 1);
}
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };

console.log("A survey pattern's default line spacing is 3 x the shallowest charted depth in its water:");

// ── the chart, in meters about a point in the Gulf: east, north -> [lon, lat] ───────────────────────────────────────
const O = { lat: 43.0, lon: -69.0 };
const KLON = 111320 * Math.cos(O.lat * Math.PI / 180);
const ll = (e, n) => ({ lat: O.lat + n / 111320, lon: O.lon + e / KLON });
const c = (e, n, z) => { const p = ll(e, n); return z === undefined ? [p.lon, p.lat] : [p.lon, p.lat, z]; };
const ringM = (pts) => pts.map(([e, n]) => ll(e, n));
const sounding = (e, n, z) => ({ role: "sounding", props: {}, geometry: { type: "Point", coordinates: c(e, n, z) } });
const contour = (pts, v) => ({ role: "depth_contour", props: { VALDCO: v }, geometry: { type: "LineString", coordinates: pts.map(([e, n]) => c(e, n)) } });
const band = (rings, d1, d2, role) => ({ role: role || "depth_area", props: { DRVAL1: d1, DRVAL2: d2 },
  geometry: { type: "Polygon", coordinates: rings.map((r) => r.map(([e, n]) => c(e, n))) } });
const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const AREA = ringM([[0, 0], [1000, 0], [1000, 1000], [0, 1000]]);
const DR = { min: 2.25, max: 0 };
const shoal = (f, r, dr) => DS.shoalestCharted(f, r || AREA, dr || DR);

// 1. soundings: the shallowest INSIDE wins; one outside, however shallow, is not the area's
{
  const r = shoal([sounding(300, 400, 55), sounding(500, 500, 41.2), sounding(1200, 500, 12), sounding(500, -20, 8)]);
  check("1. the shallowest SOUNDING inside the area is its depth - a shallower one just outside it (12 m east, 8 m south) "
        + "is not, and where it was found comes back with it",
        () => r && r.depth === 41.2 && r.kind === "sounding" && Math.abs(r.lat - ll(500, 500).lat) < 1e-9,
        () => JSON.stringify(r));
}
// 2. the punch's window: under the floor or past Max depth is water Punch Out removes
{
  const at = shoal([sounding(100, 100, 1.5), sounding(200, 200, 2.25), sounding(300, 300, 30)]);
  const deep = shoal([sounding(100, 100, 25), sounding(200, 200, 30)], AREA, { min: 2, max: 20 });
  const dry = shoal([sounding(100, 100, -0.4), sounding(200, 200, 1.9)]);
  check("2. ONLY THE WATER THE SURVEY KEEPS: a sounding under the punch's floor (1.5 m against 2.25) is not counted, one ON "
        + "it is (2.25); every sounding past the Max depth (25 and 30 against 20) leaves no depth; a drying one never counts",
        () => at && at.depth === 2.25 && deep === null && dry === null,
        () => JSON.stringify({ at, deep, dry }));
}
// 3. contours: a corner inside, or a piece crossing the edge with no corner inside; not one outside, not one under the floor
{
  const inside = shoal([sounding(500, 500, 41.2), contour([[400, 400], [600, 600], [1500, 900]], 20)]);
  const across = shoal([sounding(500, 500, 41.2), contour([[-500, 500], [1500, 500]], 10)]);
  const outside = shoal([sounding(500, 500, 41.2), contour([[-500, -500], [-100, -100]], 5)]);
  const under = shoal([sounding(500, 500, 41.2), contour([[-500, 500], [1500, 500]], 1.8)]);
  check("3. a DEPTH CONTOUR in the area counts as its value - one with a corner inside (20 m) and one that only CROSSES it, "
        + "both ends outside (10 m) - beating a deeper sounding; one wholly outside (5 m) and one under the floor (1.8 m) do not",
        () => inside && inside.depth === 20 && inside.kind === "contour" && across && across.depth === 10 && across.kind === "contour"
              && outside && outside.depth === 41.2 && under && under.depth === 41.2,
        () => JSON.stringify({ inside, across, outside, under }));
}
// 4. a band only where there is no sounding or contour
{
  const big = sq(-5000, -5000, 5000, 5000);
  const only = shoal([band([big], 91.4, 182.8)]);
  const withS = shoal([band([big], 91.4, 182.8), sounding(500, 500, 140)]);
  const withC = shoal([band([big], 91.4, 182.8), contour([[-500, 500], [1500, 500]], 150)]);
  check("4. A BAND'S LOWER LIMIT ONLY WHERE THERE IS NO SOUNDING OR CONTOUR (his choice): an area wholly inside a 91.4-182.8 m "
        + "band reads 91.4 m with nothing else in it - and 140 m with a 140 m sounding in it, 150 m with a contour, the band "
        + "then not counted",
        () => only && only.depth === 91.4 && only.kind === "band" && withS && withS.depth === 140 && withC && withC.depth === 150,
        () => JSON.stringify({ only, withS, withC }));
}
// 5. bands across the floor, under it, a hole round the area, and the shallowest TOUCHING one
{
  const big = sq(-5000, -5000, 5000, 5000);
  const straddle = shoal([band([big], 1.8, 3.6)]);
  const under = shoal([band([big], 0, 1.8), band([sq(-200, -200, 300, 300)], 3.6, 5.4), band([big], 9.1, 18.2)]);
  const hole = shoal([band([big, sq(-2000, -2000, 2000, 2000)], 5, 10), band([sq(-2000, -2000, 2000, 2000)], 20, 30)]);
  const far = shoal([band([sq(3000, 3000, 4000, 4000)], 3.6, 5.4), band([big], 18.2, 36.5)]);
  const dredged = shoal([band([sq(400, -500, 600, 1500)], 7.6, null, "dredged"), band([big], 18.2, 36.5)]);
  check("5. a band reaching across the floor counts AT the floor (1.8-3.6 m, floor 2.25: 2.25); one wholly under it is not "
        + "counted and the next that TOUCHES is (a 3.6 m band with a corner inside); a band whose HOLE holds the area is not "
        + "its water (the hole's own 20 m is); a shallower band off the area is not (18.2); a dredged area crossing it counts (7.6)",
        () => straddle && straddle.depth === 2.25 && under && under.depth === 3.6 && hole && hole.depth === 20
              && far && far.depth === 18.2 && dredged && dredged.depth === 7.6,
        () => JSON.stringify({ straddle, under, hole, far, dredged }));
}
// 6. a concave area: the bay between its arms is not its water
{
  const U = ringM([[0, 0], [1000, 0], [1000, 1000], [700, 1000], [700, 300], [300, 300], [300, 1000], [0, 1000]]);
  const r = DS.shoalestCharted([sounding(500, 800, 6), sounding(150, 800, 33), sounding(850, 150, 27)], U, DR);
  check("6. A CONCAVE AREA (a U): a 6 m sounding in the bay between its arms - inside its box, outside the area - is not "
        + "counted; the 27 m in its foot is",
        () => r && r.depth === 27,
        () => JSON.stringify(r));
}
// 7-9. the spacing, VALSOU, nothing
{
  const sp = [DS.depthSpacingM(41.2), DS.depthSpacingM(9.1), DS.depthSpacingM(0.33), DS.depthSpacingM(0), DS.depthSpacingM(-1), DS.depthSpacingM(NaN)];
  check("7. the spacing is " + DS.SPACING_PER_DEPTH + " x the depth to 0.1 m (41.2 m: 123.6; 9.1 m: 27.3; 0.33 m: 1.0) - and none "
        + "for no depth (0, negative, not a number)",
        () => DS.SPACING_PER_DEPTH === 3 && sp[0] === 123.6 && sp[1] === 27.3 && sp[2] === 1 && sp[3] === null && sp[4] === null && sp[5] === null,
        () => JSON.stringify(sp));
  const v = shoal([{ role: "sounding", props: { VALSOU: 33 }, geometry: { type: "Point", coordinates: c(500, 500) } }]);
  const closed = DS.shoalestCharted([sounding(500, 500, 41.2)], AREA.concat([AREA[0]]), DR);
  check("8. a sounding with no third coordinate reads its VALSOU (33 m); an area given with its closing corner reads the same",
        () => v && v.depth === 33 && closed && closed.depth === 41.2,
        () => JSON.stringify({ v, closed }));
  const none = [shoal([]), shoal([sounding(-50, 500, 10)]), DS.shoalestCharted([sounding(500, 500, 41)], AREA.slice(0, 2), DR),
                shoal([{ role: "unsurveyed", props: {}, geometry: { type: "Polygon", coordinates: [sq(-5000, -5000, 5000, 5000).map(([e, n]) => c(e, n))] } }])];
  check("9. no depth: no features, none inside, an area of two corners, an unsurveyed area over it - all null",
        () => none.every((x) => x === null),
        () => JSON.stringify(none));
}

// ── THE PAGE: depthSpacingAsk and its note, in a world of their own ──────────────────────────────────────────────────
// fetch answers when told to (`w.reply(i, body)` / `w.fail(i, err)`); nogo, the floor, the window, the area and the
// pattern are the world's.
const pageWorld = (o) => {
  const w = Object.assign({ fetches: [], pending: [], logs: [], readouts: 0, renders: 0, floor: 2.0, dr: { min: 0, max: 0 },
                            nogo: { ready: false, features: null, bbox: null }, boundary: [], areaSeed: null }, o || {});
  w.reply = (i, body, status) => w.pending[i].res({ ok: (status || 200) < 400, status: status || 200, json: async () => body });
  w.fail = (i, err) => w.pending[i].rej(err);
  const src = [
    "const {distTo, azTo, atDA} = GD, {bboxContains} = GM, {shoalestCharted, depthSpacingM, SPACING_PER_DEPTH} = DS;",
    "let pat = w.pat, boundary = w.boundary, patClip = w.patClip || null, areaSeed = w.areaSeed;",
    "let depthSp = null, depthSpSeq = 0, depthSpAbort = null, spFit = null;", decl("ENC_MAX_SPAN_DEG"),
    decl("ENC_READ_MIN_MS"), decl("ENC_READ_TILE_DEG"), grab("encReadMs"),
    "const nogo = w.nogo, V = {NOGO_MIN_DEPTH_M: w.floor}, depthRange = () => w.dr;",
    "let surveyBounded = true, boundaryClosed = true; const boundaryActive = () => surveyBounded && boundaryClosed && boundary.length >= 3;",
    "const els = {'#sp_depthsp': {textContent: '', style: {}}, '#sp_spacing': {value: ''}, '#sp_dir': {value: ''}};",
    "const $ = (s) => els[s] || null;",
    "const fetch = (url, opts) => new Promise((res, rej) => { w.fetches.push(url); w.pending.push({res, rej, opts}); });",
    // the read's give-up timer, recorded and never run: a read left unanswered must not hold the suite open 30 min
    "const setTimeout = (fn, ms) => { (w.timers || (w.timers = [])).push(ms); return w.timers.length; }, clearTimeout = () => {};",
    "const logClient = (k, d) => w.logs.push([k, d]);",
    "const updatePatReadout = () => { w.readouts++; renderDepthSpacing(); }, render = () => { w.renders++; };",
    // the search for the shortest direction, asked wherever the default spacing is (tests/line_direction.js): counted here
    "const dirShortestAsk = (why) => { (w.dirAsks || (w.dirAsks = [])).push(why); };",
    "const areaPatKey = () => JSON.stringify([pat.A, pat.B, pat.C, pat.align | 0]);",
    "const areaPattern = () => null;", decl("MAX_SURVEY_LINES"), grab("surveyPattern"),
    "const currentPattern = () => surveyPattern(pat.A, pat.B, pat.C, pat.align, null, pat.defSp);",
    grab("encSpanRefusal"), grab("spacingIsDefault"), grab("spacingNowM"), grab("fitDefaultSpacing"), grab("fileSpacingApply"), grab("depthSpacingRing"), grab("depthSpacingDR"),
    "const {readableFeatures} = KO;", grab("chartFeatures"), grab("chartReplyWhy"),
    grab("depthSpacingAsk"), grab("renderDepthSpacing"),
    "const typedSpacing = " + handler("sp_spacing") + ";",
    "const typedDir = " + handler("sp_dir") + ";",
    "return {ask: depthSpacingAsk, isDef: spacingIsDefault, ring: depthSpacingRing, surveyPattern, typedSpacing, typedDir, els,",
    "        note: () => els['#sp_depthsp'].textContent, color: () => els['#sp_depthsp'].style.color,",
    "        shown: () => els['#sp_depthsp'].style.display !== 'none' && !!els['#sp_depthsp'].textContent,",
    "        st: () => ({pat, depthSp, areaSeed, patClip, spFit}), fit: (laid) => fitDefaultSpacing(laid),",
    "        fileSp: (sp) => fileSpacingApply(sp), draw: () => renderDepthSpacing(),",
    "        set: (o) => { if ('pat' in o) pat = o.pat; if ('patClip' in o) patClip = o.patClip; if ('boundary' in o) boundary = o.boundary;",
    "                      if ('bounded' in o) surveyBounded = o.bounded; if ('areaSeed' in o) areaSeed = o.areaSeed; }};",
  ].join("\n");
  w.api = new Function("w", "GD", "GM", "DS", "KO", src)(w, GD, GM, DS, KO);
  return w;
};
const A0 = ll(0, 0), B0 = ll(1000, 1000);
const areaPat = (sp, ang) => ({ A: A0, B: B0, C: GD.atDA(A0, sp, ang), align: 0, spAuto: true });
const spOf = (p) => GD.distTo(p.A, p.C), angOf = (p) => GD.azTo(p.A, p.C);
const FEATS = [sounding(300, 400, 55), sounding(500, 500, 41.2), sounding(1200, 500, 12)];
const qs = (u) => Object.fromEntries(new URL("http://x" + u).searchParams);

(async () => {
  // 10. an area: read, applied to C at C's own direction; the note says where it came from; the log says it
  {
    const W = pageWorld({ pat: areaPat(25, 120), boundary: AREA });
    W.api.ask("area");
    const reading = W.api.note();
    await settle();
    const q = W.fetches[0] ? qs(W.fetches[0]) : {};
    W.reply(0, { features: FEATS, unread: [] });
    await settle();
    const s = W.api.st(), lg = W.logs.find((l) => l[0] === "depth_spacing");
    check("10. AN AREA'S DEFAULT: its water read once (its own box, at the punch's floor, waited as the page waits any read "
          + "of that box - 30 min for one tile), and C moved to 3 x the shallowest "
          + "sounding (41.2 m: 123.6 m) at C's OWN direction (120°, a carried one) - still the default; while it read the "
          + "note said so; then it says the spacing, the depth, which kind and where; logged",
          () => W.fetches.length === 1 && (W.timers || []).join() === "1800000" && q.min_depth === "2" && Math.abs(+q.bbox.split(",")[0] - O.lon) < 1e-4
                && /^Default spacing: reading the chart for the shallowest depth in the area… the spacing is 25\.0 m until it lands\.$/.test(reading)
                && Math.abs(spOf(s.pat) - 123.6) < 0.01 && Math.abs(angOf(s.pat) - 120) < 0.01 && s.pat.spAuto === true
                && W.api.note() === "Default spacing 123.6 m = 3 × 41.2 m, the shallowest charted sounding in the area (at chart datum; "
                                    + "water under the 2.0 m floor not counted). Type Spacing or place C to change it."
                && W.api.shown() && W.api.color() === "" && W.readouts >= 1 && W.renders >= 1
                && lg && lg[1].applied === true && lg[1].depth === 41.2 && lg[1].kind === "sounding" && lg[1].sp === 123.6,
          () => JSON.stringify({ fetches: W.fetches, reading, sp: spOf(s.pat), ang: angOf(s.pat), note: W.api.note(), log: lg && lg[1] }));
  }
  // 11. the operator's spacing is never asked about
  {
    const W = pageWorld({ pat: Object.assign(areaPat(40, 90), { spAuto: false }), boundary: AREA });
    W.api.ask("moved"); await settle();
    check("11. THE OPERATOR'S SPACING IS HIS: a C he placed (no spAuto) is never read for - nothing fetched, C as it was, no note",
          () => W.fetches.length === 0 && Math.abs(spOf(W.api.st().pat) - 40) < 1e-6 && W.api.st().depthSp === null && !W.api.shown(),
          () => JSON.stringify({ fetches: W.fetches.length, note: W.api.note() }));
  }
  // 12. a box of two clicks: the default is defSp, which surveyPattern takes in place of a tenth of the diagonal
  {
    const W = pageWorld({ pat: { A: A0, B: B0, C: null, align: 0 }, boundary: [] });
    W.api.set({ bounded: false });
    const ring = W.api.ring();
    W.api.ask("box"); await settle();
    W.reply(0, { features: [sounding(500, 500, 18), sounding(-300, 500, 4)], unread: [] }); await settle();
    const s = W.api.st(), withDef = W.api.surveyPattern(A0, B0, null, 0, null, s.pat.defSp), without = W.api.surveyPattern(A0, B0, null, 0, null);
    const diag = GD.distTo(A0, B0);
    check("12. A BOX OF TWO CLICKS: read over the box itself (A, along, B, across - its 4 corners), the default kept as defSp "
          + "(3 x 18 m = 54 m; the 4 m sounding west of the box not counted), C left for his third click - and surveyPattern "
          + "lays its lines at it, a tenth of the diagonal only with none",
          () => ring.length === 4 && ring[0] === A0 && ring[2] === B0 && Math.abs(GD.distTo(ring[1], ll(0, 1000))) < 1
                && s.pat.C === null && s.pat.defSp === 54 && withDef.spacing === 54 && Math.abs(without.spacing - diag / 10) < 1e-9
                && /^Default spacing 54\.0 m = 3 × 18\.0 m, the shallowest charted sounding in the box/.test(W.api.note()),
          () => JSON.stringify({ ring: ring.map((p) => [p.lat.toFixed(5), p.lon.toFixed(5)]), defSp: s.pat.defSp, withDef: withDef.spacing, note: W.api.note() }));
  }
  // 13. a stale answer: the water moved on while it read
  {
    const W = pageWorld({ pat: areaPat(5, 90), boundary: AREA });
    W.api.ask("area"); await settle();
    const AREA2 = ringM([[2000, 0], [3000, 0], [3000, 1000], [2000, 1000]]);
    W.api.set({ boundary: AREA2 }); W.api.ask("moved"); await settle();
    W.reply(1, { features: [sounding(2500, 500, 30)], unread: [] }); await settle();
    const after2 = spOf(W.api.st().pat);
    W.reply(0, { features: FEATS, unread: [] }); await settle();
    const ended = W.pending.map((p) => !!(p.opts && p.opts.signal && p.opts.signal.aborted));
    check("13. AN ANSWER FOR WATER THE PATTERN HAS LEFT IS NOT APPLIED: the area moved while its first read was out; the second "
          + "ask ENDED the first read (drags do not stack reads up) and not its own; the second read's 30 m gives 90 m, and "
          + "the first's 41.2 m, landing after, changes nothing",
          () => W.fetches.length === 2 && ended.join() === "true,false" && Math.abs(after2 - 90) < 0.01
                && Math.abs(spOf(W.api.st().pat) - 90) < 0.01 && /= 3 × 30\.0 m/.test(W.api.note()),
          () => JSON.stringify({ ended, after2, now: spOf(W.api.st().pat), note: W.api.note() }));
  }
  // 14. the operator sets the spacing while it reads
  {
    const W = pageWorld({ pat: areaPat(5, 90), boundary: AREA });
    W.api.ask("area"); await settle();
    W.api.els["#sp_spacing"].value = "60"; W.api.typedSpacing();
    W.reply(0, { features: FEATS, unread: [] }); await settle();
    check("14. HE TYPED A SPACING WHILE IT READ: his 60 m stands - the 123.6 m answer is not applied, and no note",
          () => Math.abs(spOf(W.api.st().pat) - 60) < 0.01 && W.api.st().pat.spAuto === false && !W.api.shown()
                && W.logs.some((l) => l[0] === "depth_spacing" && l[1].applied === false),
          () => JSON.stringify({ sp: spOf(W.api.st().pat), note: W.api.note() }));
  }
  // 15. a punch got there first
  {
    const W = pageWorld({ pat: areaPat(5, 90), boundary: AREA });
    W.api.ask("area"); await settle();
    W.api.set({ patClip: [["a run"]] });
    W.reply(0, { features: FEATS, unread: [] }); await settle();
    check("15. A PUNCH GOT THERE FIRST: the punch stands at its 5 m - not applied - and the note says what the default would be, amber",
          () => Math.abs(spOf(W.api.st().pat) - 5) < 0.01 && W.api.st().patClip
                && W.api.note() === "Default spacing would be 123.6 m (3 × 41.2 m, the shallowest charted sounding) - not applied: "
                                    + "the pattern was punched at 5.0 m first." && W.api.color() === "var(--warn)",
          () => JSON.stringify({ sp: spOf(W.api.st().pat), note: W.api.note() }));
  }
  // 16. the model's features where they cover the water
  {
    const W = pageWorld({ pat: areaPat(5, 90), boundary: AREA,
                          nogo: { ready: true, features: FEATS, bbox: { W: O.lon - 0.1, S: O.lat - 0.1, E: O.lon + 0.1, N: O.lat + 0.1 } } });
    W.api.ask("area"); await settle();
    const part = pageWorld({ pat: areaPat(5, 90), boundary: AREA,
                             nogo: { ready: true, features: FEATS, bbox: { W: O.lon - 0.1, S: O.lat - 0.1, E: O.lon + 0.005, N: O.lat + 0.1 } } });
    part.api.ask("area"); await settle();
    check("16. THE KEEP-OUT MODEL'S FEATURES WHERE THEY COVER THE WATER: nothing fetched, applied at once; a model that covers "
          + "only part of it is not used - the water is read",
          () => W.fetches.length === 0 && Math.abs(spOf(W.api.st().pat) - 123.6) < 0.01 && part.fetches.length === 1,
          () => JSON.stringify({ fetched: W.fetches.length, sp: spOf(W.api.st().pat), partFetched: part.fetches.length }));
  }
  // 17. a read that fails, one given up, one too big to ask for
  {
    const W = pageWorld({ pat: areaPat(5, 90), boundary: AREA });
    W.api.ask("area"); await settle(); W.reply(0, { error: "x" }, 500); await settle();
    const n500 = W.api.note(), sp500 = spOf(W.api.st().pat);
    const T = pageWorld({ pat: areaPat(5, 90), boundary: AREA });
    T.api.ask("area"); await settle(); const e = new Error("aborted"); e.name = "AbortError"; T.fail(0, e); await settle();
    const BIG = ringM([[0, 0], [300000, 0], [300000, 300000], [0, 300000]]);
    const G = pageWorld({ pat: areaPat(5, 90), boundary: BIG });
    G.api.ask("area"); await settle();
    check("17. NO READ, NO CHANGE, AND SAID: the console answering 500, a read given up after 30 min, an area wider than the "
          + "console extracts (never asked) - the spacing left at 5 m and the note says why, amber",
          () => sp500 === sp500 && Math.abs(sp500 - 5) < 0.01
                && n500 === "Default spacing not read - the chart read failed (the console answered 500): the spacing is left at 5.0 m - set it."
                && /^Default spacing not read - the chart read failed \(no answer in 30 min\): the spacing is left at 5\.0 m - set it\.$/.test(T.api.note())
                && G.fetches.length === 0 && /^Default spacing not read - the chart is not read there: it would take an extract of 3\.\d\d° × 2\.\d\d°, and the console reads at most 2\.0° on a side: the spacing is left at 5\.0 m - set it\.$/.test(G.api.note())
                && W.api.color() === "var(--warn)" && Math.abs(spOf(G.api.st().pat) - 5) < 0.01,
          () => JSON.stringify({ n500, timeout: T.api.note(), big: G.api.note() }));
  }
  // 18. nothing charted; part unread
  {
    const W = pageWorld({ pat: areaPat(5, 90), boundary: AREA });
    W.api.ask("area"); await settle(); W.reply(0, { features: [sounding(-300, 500, 9)], unread: [[0, 0, 1, 1]] }); await settle();
    const P = pageWorld({ pat: areaPat(5, 90), boundary: AREA });
    P.api.ask("area"); await settle(); P.reply(0, { features: FEATS, unread: [], unread_failed: [[0, 0, 1, 1]] }); await settle();
    const Bd = pageWorld({ pat: areaPat(5, 90), boundary: AREA });
    Bd.api.ask("area"); await settle(); Bd.reply(0, { features: [band([sq(-5000, -5000, 5000, 5000)], 91.4, 182.8)], unread: [] }); await settle();
    check("18. NOTHING CHARTED IN IT: the spacing left as it was and the note says so, amber; a read with squares of the area "
          + "no chart covers says a shallower depth there is not counted; and a BAND'S default says it is one, and why",
          () => Bd.api.note() === "Default spacing 274.2 m = 3 × 91.4 m, the lower limit of the shallowest depth band in the area - "
                                  + "it has no charted sounding or contour (at chart datum; water under the 2.0 m floor not counted). "
                                  + "Type Spacing or place C to change it."
                && W.api.note() === "No charted sounding, contour or depth band in the area (at chart datum; water under the 2.0 m floor "
                                 + "not counted): the spacing is left at 5.0 m - set it. Part of the area has no chart read: a "
                                 + "shallower depth there is not counted." && W.api.color() === "var(--warn)"
                && /= 3 × 41\.2 m.* Part of the area has no chart read: a shallower depth there is not counted\.$/.test(P.api.note()),
          () => JSON.stringify({ none: W.api.note(), part: P.api.note(), band: Bd.api.note() }));
  }
  // 19. a list's area as laid stays "as laid"; the window is the punch's
  {
    const key = (p) => JSON.stringify([p.A, p.B, p.C, p.align | 0]);
    const p0 = areaPat(5, 90), W = pageWorld({ pat: p0, boundary: AREA, areaSeed: key(p0) });
    W.api.ask("area"); await settle(); W.reply(0, { features: FEATS, unread: [] }); await settle();
    const p1 = areaPat(5, 90), M = pageWorld({ pat: Object.assign(p1, { align: 1 }), boundary: AREA, areaSeed: key(areaPat(5, 90)) });
    M.api.ask("area"); await settle(); M.reply(0, { features: FEATS, unread: [] }); await settle();
    const D = pageWorld({ pat: areaPat(5, 90), boundary: AREA, dr: { min: 5, max: 50 } });
    D.api.ask("area"); await settle();
    const qd = qs(D.fetches[0] || "?");
    D.reply(0, { features: [sounding(100, 100, 3), sounding(200, 200, 8), sounding(300, 300, 60)], unread: [] }); await settle();
    check("19. a LIST'S AREA AS LAID stays as laid once its default lands (areaSeed kept in step, so the next Load does not ask "
          + "to discard it) - not one he had worked; and the window is the punch's own: its Min depth (5 m) over the hull's "
          + "floor, its Max (50): a 3 m and a 60 m sounding not counted, the 8 m is",
          () => W.api.st().areaSeed === key(W.api.st().pat) && M.api.st().areaSeed !== key(M.api.st().pat)
                && qd.min_depth === "5" && /= 3 × 8\.0 m, .* \(at chart datum; water under the 5\.0 m floor or past the 50\.0 m Max depth not counted\)/.test(D.api.note()),
          () => JSON.stringify({ seeded: W.api.st().areaSeed === key(W.api.st().pat), worked: M.api.st().areaSeed === key(M.api.st().pat), q: qd, note: D.api.note() }));
  }
  // 20-21. the typed handlers, as the page has them
  {
    const W = pageWorld({ pat: areaPat(5, 90), boundary: AREA });
    W.api.els["#sp_spacing"].value = "33"; W.api.typedSpacing();
    W.api.ask("moved"); await settle();
    check("20. TYPED SPACING IS HIS: the page's own handler sets C at 33 m and takes the default away - a later move reads nothing",
          () => Math.abs(spOf(W.api.st().pat) - 33) < 0.01 && W.api.st().pat.spAuto === false && W.fetches.length === 0 && !W.api.isDef(),
          () => JSON.stringify({ sp: spOf(W.api.st().pat), spAuto: W.api.st().pat.spAuto, fetches: W.fetches.length }));
    const B = pageWorld({ pat: { A: A0, B: B0, C: null, align: 0, defSp: 54 }, boundary: [] });
    B.api.set({ bounded: false });
    B.api.els["#sp_dir"].value = "45"; B.api.typedDir(); await settle();
    const s = B.api.st().pat;
    const O2 = pageWorld({ pat: Object.assign(areaPat(40, 90), { spAuto: false }), boundary: AREA });
    O2.api.els["#sp_dir"].value = "30"; O2.api.typedDir(); await settle();
    check("21. A TYPED DIRECTION IS NOT A TYPED SPACING: on a box at its 54 m default with no C, the page's handler places C at "
          + "54 m and 045° and it stays the default - and the box turned is read again; on his own 40 m nothing is read",
          () => Math.abs(GD.distTo(s.A, s.C) - 54) < 0.01 && Math.abs(GD.azTo(s.A, s.C) - 135) < 0.01 && s.spAuto === true
                && B.fetches.length === 1 && O2.fetches.length === 0 && O2.api.st().pat.spAuto === false,
          () => JSON.stringify({ sp: GD.distTo(s.A, s.C), az: GD.azTo(s.A, s.C), spAuto: s.spAuto, fetched: B.fetches.length, his: O2.fetches.length }));
  }
  // 22. the wiring: what asks, and what makes the spacing his - one line each, as the page has it
  {
    const seed = grab("seedPatternFromBoundary"), load = grab("areaLoad"), reset = grab("resetPattern"), upd = grab("updatePatReadout");
    const up = H.slice(H.indexOf('window.addEventListener("mouseup"'));
    const surveyClick = up.slice(up.indexOf('mode === "survey"'), up.indexOf('mode === "bound"'));
    const upDrag = up.slice(up.indexOf("if(patDrag){"), up.indexOf("if(searchDrag)"));
    const wires = {
      seed: /pat\.spAuto = true; fitDefaultSpacing\(true\); depthSpacingAsk\("area"\);/.test(seed),
      carry: /pat\.C = atDA\(pat\.A, carried \? c\.sp : [^\n]*c\.ang\);[\s\S]*?pat\.spAuto = true; fitDefaultSpacing\(true\); depthSpacingAsk\("area"\);[\s\S]*?\} else seedPatternFromBoundary\(\);/.test(load),
      boxClick: /const placedB = !!pat\.A && !pat\.B;/.test(surveyClick) && /if\(placedB\) depthSpacingAsk\("box"\);/.test(surveyClick),
      dragC: /if\(h === "C" && moved\) pat\.spAuto = false;/.test(upDrag),
      dragAB: /if\(h !== "C" && moved\) depthSpacingAsk\("moved"\);/.test(upDrag),
      corner: /\n\s*boundDrag=null;[^}]*\n\s*depthSpacingAsk\("moved"\); return; \}/.test(upDrag.slice(upDrag.indexOf("if(boundDrag!=null){"))),
      bounded: /if\(boundaryActive\(\) !== was\) depthSpacingAsk\("bounded"\);/.test(grab("surveySetBounded")),
      close: /depthSpacingAsk\("area"\);/.test(grab("closeBoundary")),
      clear: /depthSpacingAsk\("bounded"\);/.test(grab("clearBoundary")),
      imported: /depthSpacingAsk\("area"\);/.test(grab("importBoundaryText")),
      reset: /spFit = null;/.test(reset) && /depthSp = null; depthSpSeq\+\+;/.test(reset),
      readout: /renderDepthSpacing\(\);/.test(upd),
      current: /surveyPattern\(pat\.A, pat\.B, pat\.C, pat\.align, boundaryActive\(\) \? boundary : null, pat\.defSp\)/.test(grab("currentPattern")),
      imports: /import \{ shoalestCharted, depthSpacingM, SPACING_PER_DEPTH \} from "\/static\/js\/depthspacing\.js";/.test(H),
      declared: /let pat = \{A:null, B:null, C:null, align:0\};[^\n]*\n(\/\/[^\n]*\n)*let depthSp = null, depthSpSeq = 0, depthSpAbort = null;\n/.test(H),
    };
    check("22. THE WIRING: an area seeded and a list's next area (its direction carried) ask; the box's B click asks; C dragged "
          + "is his, A/B/the grip or an area corner dragged asks; Bounded switched, an area closed, cleared or imported asks; a "
          + "new pattern forgets the read and the raise; the readout draws the note; surveyPattern gets the default; the module imported; "
          + "the state declared with `pat` (read before this block runs)",
          () => Object.values(wires).every(Boolean),
          () => Object.entries(wires).filter(([, v]) => !v).map(([k]) => k).join(", ") || "all " + Object.keys(wires).length + " in place");
  }

  // 23. A DEFAULT NEVER ASKS FOR MORE LINES THAN A PATTERN DRAWS (2026-12-11, step 6 of the outstanding list): a 4 km box
  // at the 5 m default wants 800 lines of the 600 a pattern draws
  const BIG = ll(4000, 1000), WIDE = ll(8000, 1000), NARROW = ll(1000, 1000);
  const boxAt = (B, sp, auto) => ({ A: A0, B, C: GD.atDA(A0, sp, 90), align: 0, spAuto: auto });
  const capOf = (W) => { const q = W.api.st().pat; return W.api.surveyPattern(q.A, q.B, q.C, 0, null); };
  const near = (a, b) => Math.abs(a - b) < 1e-6, fitIs = (f, from, to) => !!f && near(f.from, from) && f.to === to;
  {
    const W = pageWorld({ pat: boxAt(BIG, 5, true), boundary: [] });
    W.api.set({ bounded: false });
    const was = capOf(W), fit = W.api.fit(true), now = capOf(W);
    const tenthLess = W.api.surveyPattern(A0, BIG, GD.atDA(A0, 6.6, 90), 0, null);
    W.api.draw();
    const H2 = pageWorld({ pat: boxAt(BIG, 5, false), boundary: [] });
    H2.api.set({ bounded: false });
    const his = H2.api.fit(true), hisNow = capOf(H2);
    check("23. A DEFAULT NEVER ASKS FOR MORE LINES THAN A PATTERN DRAWS: a 4 km box at the 5 m default (800 lines wanted, "
          + "600 drawn) is raised to the least tenth of a meter that fills it - 6.7 m, 597 lines (6.6 m wants 607) - along "
          + "C's own direction, still the default, and the note under Spacing says so; the operator's own 5 m is not raised",
          () => was.capped && was.wanted === 800 && fitIs(fit, 5, 6.7) && !now.capped && now.count === 597
                && tenthLess.capped && Math.abs(GD.azTo(A0, W.api.st().pat.C) - 90) < 1e-6 && W.api.st().pat.spAuto === true
                && W.api.note() === "Raised from 5.0 m to 6.7 m so the lines fill the box - a pattern draws 600 lines at most."
                && W.api.shown() && his === null && hisNow.capped && Math.abs(spOf(H2.api.st().pat) - 5) < 1e-9,
          () => JSON.stringify({ was: was.wanted, fit, now: now.count, tenthLess: tenthLess.wanted, note: W.api.note(), his, hisCapped: hisNow.capped }));
  }
  // 23b. the depth's default raised too, where it asks for more
  {
    const W = pageWorld({ pat: boxAt(WIDE, 5, true), boundary: [] });
    W.api.set({ bounded: false });
    W.api.ask("box");
    const reading = { sp: spOf(W.api.st().pat), note: W.api.note() };
    await settle();
    W.reply(0, { features: [sounding(4000, 500, 4)], unread: [] }); await settle();
    const s = W.api.st();
    check("23b. ... THE DEPTH'S DEFAULT TOO: an 8 km box is raised from 5 m to 13.4 m as it is asked, before its read lands; "
          + "the 4 m sounding's 12 m (667 lines) lands and is raised again, to 13.4 m - the note says the depth's default and "
          + "the raise",
          () => Math.abs(reading.sp - 13.4) < 1e-6 && /the spacing is 13\.4 m until it lands\. Raised from 5\.0 m to 13\.4 m/.test(reading.note)
                && s.depthSp.applied && s.depthSp.sp === 12 && fitIs(s.depthSp.fit, 12, 13.4)
                && Math.abs(spOf(s.pat) - 13.4) < 1e-6 && !capOf(W).capped
                && /^Default spacing 12\.0 m = 3 × 4\.0 m, the shallowest charted sounding in the box[^]* Raised from 12\.0 m to 13\.4 m so the lines fill the box - a pattern draws 600 lines at most\.$/.test(W.api.note()),
          () => JSON.stringify({ reading, fit: s.depthSp.fit, sp: spOf(s.pat), note: W.api.note() }));
  }
  // 23c. asked again over a default it raised: from the default it raised - narrower water, wider water - and a default
  // just LAID is fitted as it is, whatever the last raise
  {
    const W = pageWorld({ pat: boxAt(BIG, 5, true), boundary: [] });
    W.api.set({ bounded: false });
    W.api.fit(true);
    const rd = W.readouts;
    W.api.set({ pat: Object.assign(W.api.st().pat, { B: NARROW }) });
    W.api.ask("moved");
    const narrow = { sp: spOf(W.api.st().pat), fit: W.api.st().spFit, note: W.api.note(), readouts: W.readouts - rd };
    W.api.set({ pat: Object.assign(W.api.st().pat, { B: BIG }) }); W.api.ask("moved");
    W.api.set({ pat: Object.assign(W.api.st().pat, { B: WIDE }) }); W.api.ask("moved");
    const wide = { sp: spOf(W.api.st().pat), fit: W.api.st().spFit };
    // the next area's carried spacing, 13.4 m exactly - the last raise's - laid on a narrow box: kept, not taken back to 5 m
    const L = pageWorld({ pat: boxAt(WIDE, 5, true), boundary: [] });
    L.api.set({ bounded: false });
    L.api.fit(true);
    L.api.set({ pat: boxAt(NARROW, 13.4, true) });
    const laid = L.api.fit(true), laidSp = spOf(L.api.st().pat);
    L.api.set({ pat: boxAt(WIDE, 5, true) }); L.api.fit(true);
    L.api.set({ pat: boxAt(NARROW, 13.4, true) });
    const asked = L.api.fit(), askedSp = spOf(L.api.st().pat);
    // a typed direction over a raised default: the page's handler turns it, and its ask fits it to the water across
    const T = pageWorld({ pat: boxAt(BIG, 5, true), boundary: [] });
    T.api.set({ bounded: false });
    T.api.fit(true);
    T.api.els["#sp_dir"].value = "90"; T.api.typedDir();
    const turned = { sp: spOf(T.api.st().pat), az: GD.azTo(A0, T.api.st().pat.C), fit: T.api.st().spFit };
    check("23c. ... ASKED AGAIN, FROM THE DEFAULT IT RAISED: the 4 km box's 6.7 m, its box narrowed to 1 km, goes back to 5 m "
          + "as it is asked (the note's raise gone, the readout redrawn); widened to 8 km, raised from 5 m to 13.4 m; a "
          + "default just LAID (a carried 13.4 m on a 1 km box) is kept as laid, where an ask would take it back to 5 m; "
          + "a typed direction (lines east-west, 1 km across) takes the 6.7 m back to 5 m",
          () => Math.abs(narrow.sp - 5) < 1e-6 && narrow.fit === null && !/Raised/.test(narrow.note) && narrow.readouts >= 1
                && Math.abs(wide.sp - 13.4) < 1e-6 && fitIs(wide.fit, 5, 13.4)
                && laid === null && Math.abs(laidSp - 13.4) < 1e-6 && asked === null && Math.abs(askedSp - 5) < 1e-6
                && Math.abs(turned.sp - 5) < 1e-6 && Math.abs(turned.az - 180) < 1e-6 && turned.fit === null,
          () => JSON.stringify({ narrow, wide, laid, laidSp, asked, askedSp, turned }));
  }
  // 24. THE FILE'S OWN SPACING (2026-12-11; the operator's call: an area file's line_half_width_m is the spacing)
  {
    const W = pageWorld({ pat: areaPat(25, 120), boundary: AREA });
    W.api.ask("area"); await settle();
    const ok = W.api.fileSp(12.5), s = W.api.st(), laid = { sp: spOf(s.pat), ang: angOf(s.pat), auto: s.pat.spAuto, state: s.depthSp && s.depthSp.state };
    const ended = !!(W.pending[0] && W.pending[0].opts && W.pending[0].opts.signal && W.pending[0].opts.signal.aborted);
    W.api.draw();
    const note = W.api.note(), shown = W.api.shown();
    W.reply(0, { features: FEATS, unread: [] }); await settle();
    const afterLand = spOf(W.api.st().pat);
    W.api.draw();
    const landed = { note: W.api.note(), state: W.api.st().depthSp && W.api.st().depthSp.state,
                     logged: W.logs.filter((l) => l[0] === "depth_spacing").length };
    W.api.ask("moved"); await settle();
    const fetched = W.fetches.length;
    W.api.set({ pat: Object.assign({}, W.api.st().pat, { C: GD.atDA(A0, 20, 120) }) }); W.api.draw();
    const dragged = W.api.note();
    const H2 = pageWorld({ pat: Object.assign(areaPat(40, 90), { spAuto: false }), boundary: AREA });
    const his = H2.api.fileSp(12.5);
    check("24. THE FILE'S OWN SPACING: laid over the default at 12.5 m along C's own direction (120°) as a spacing set - not "
          + "the default, so the depth's never moves it: the read under way ENDED and its answer, landing, changes nothing - "
          + "not the spacing, not the note, nothing logged - "
          + "and a later move reads nothing; the note says where it came from, until C is moved off it; over the operator's "
          + "own 40 m it is not laid",
          () => ok === true && Math.abs(laid.sp - 12.5) < 0.001 && Math.abs(laid.ang - 120) < 0.001 && laid.auto === false
                && laid.state === "file" && ended && Math.abs(afterLand - laid.sp) < 1e-9 && fetched === 1
                && landed.note === note && landed.state === "file" && landed.logged === 0
                && note === "Spacing 12.5 m: the area file's line_half_width_m for this area. Type Spacing or place C to change it."
                && shown && dragged === "" && his === false && Math.abs(spOf(H2.api.st().pat) - 40) < 1e-6,
          () => JSON.stringify({ ok, laid, ended, afterLand, landed, fetched, note, dragged, his }));
  }

  // 25. THE SEARCH FOR THE SHORTEST DIRECTION IS ASKED FROM HERE (2026-12-18, tests/line_direction.js): this is where the
  // pattern's water is laid or moved. The world counts the asks (`dirAsks`); what the search does is that suite's.
  {
    const his = pageWorld({ pat: Object.assign(areaPat(25, 120), { spAuto: false }), boundary: AREA });
    his.api.ask("moved"); await settle();
    const hisAsks = (his.dirAsks || []).join(), hisFetches = his.fetches.length;
    const dflt = pageWorld({ pat: areaPat(25, 120), boundary: AREA });
    dflt.api.ask("area"); await settle();
    const before = (dflt.dirAsks || []).join();
    dflt.reply(0, { features: FEATS, unread: [] }); await settle();
    const after = (dflt.dirAsks || []).join(), spWhenAsked = spOf(dflt.api.st().pat);
    const none = pageWorld({ pat: areaPat(25, 120), boundary: AREA });
    none.api.ask("area"); await settle(); none.reply(0, { features: [], unread: [] }); await settle();
    const failed = pageWorld({ pat: areaPat(25, 120), boundary: AREA });
    failed.api.ask("area"); await settle(); failed.fail(0, new Error("down")); await settle();
    const file = pageWorld({ pat: areaPat(25, 120), boundary: AREA });
    file.api.fileSp(12.5);
    const typed = pageWorld({ pat: areaPat(25, 120), boundary: AREA });
    typed.api.els["#sp_spacing"].value = "60"; typed.api.typedSpacing();
    const turned = pageWorld({ pat: areaPat(25, 120), boundary: AREA });
    turned.api.els["#sp_dir"].value = "45"; turned.api.typedDir();
    check("25. THE SEARCH FOR THE SHORTEST DIRECTION IS ASKED WHERE THE WATER IS LAID OR MOVED: at once, and with no read, "
          + "when the spacing is the operator's; when it is the default, not until the default's read has ended - with "
          + "the spacing it found already on the pattern (123.6 m), or with none found, or with the read failed; from a "
          + "file's own spacing; and from a typed Spacing. A typed Direction marks the pattern as the operator's",
          () => hisAsks === "moved" && hisFetches === 0 && before === "" && after === "area" && Math.abs(spWhenAsked - 123.6) < 0.01
                && (none.dirAsks || []).join() === "area" && (failed.dirAsks || []).join() === "area"
                && (file.dirAsks || []).join() === "file" && (typed.dirAsks || []).join() === "spacing"
                && turned.api.st().pat.dirManual === true && typed.api.st().pat.dirManual === undefined,
          () => JSON.stringify({ hisAsks, hisFetches, before, after, none: none.dirAsks, failed: failed.dirAsks, file: file.dirAsks,
                                 typed: typed.dirAsks, turned: turned.api.st().pat.dirManual }));
  }

  __finished = true;
  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exitCode = fails ? 1 : 0;
})();
