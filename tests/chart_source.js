// WHOSE CHART IT IS, WHERE IT IS NOT A NOAA ENC (2026-12-14): the page's part.
//
// The console reads another country's chart where no NOAA ENC covers the water (asv_console.py ENC_WORLD; tests/world_cells.py
// is the server's part). Such a chart differs in ways an operator cannot see from its picture - there is no picture - so this
// suite holds what the page does about each of them:
//   1     the words, all of them, in one list (static/js/chartsource.js)
//   2-2d  its DEPTHS take no US tide level; one charted below a mean level has an allowance taken off before it is judged; and
//         none of it is taken for a river's channel, whose rules are the Corps' charts'
//   3-3b  its MARKS are colored as Europe's are: port-hand red, starboard-hand green; NOAA's as they were
//   4-4f  it is DRAWN WHOLE - depths filled, land solid, soundings as numbers thinned to the shoalest - and a NOAA chart is drawn
//         exactly as it was
//   5-5b  the CREDIT in the chart's corner names it, and gives NOAA's back
//   6     a read that failed, or did not arrive whole, names the country and not NOAA
// Beside it: the NOGO row and the chart's banner (nogo_readout.js 37-37b, 38), the SRC card (chart_source_card.js 16-16b), the
// chart image not compared (chart_ink.js 14x-14x2), the session record (page_model_posts.js 2c), playback (playback_mission.js 4c2).
//
// Run:  node tests/chart_source.js
"use strict";
const fs = require("fs");
const path = require("path");

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

const H = fs.readFileSync(process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html"), "utf8").split("\r\n").join("\n");
const CS = require("../static/js/chartsource.js");
const KO = require("../static/js/keepouts.js");
const CL = require("../static/js/chartlayers.js");
const { planeFrame } = require("../static/js/geodesy.js");
const { eachPoint } = require("../static/js/core_geometry.js");
const { markId } = require("../static/js/keepouts.js");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!cond(); } catch (e) { ok = false; note = "THREW: " + e.message; }
  if (note === undefined) { try { note = detail ? detail() : ""; } catch (e) { note = "(detail threw: " + e.message + ")"; } }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + String(note).slice(0, 900) + "]" : ""));
  if (!ok) fails++;
}
function grab(name) {
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const NL = { band: "enc_nl", country: "Netherlands", publisher: "Agency N", license: "L-N", issued: ["2026-07-30", "2026-06-03", "2026-07-01"] };
const DE = { band: "enc_de", country: "Germany", publisher: "Agency G", license: "L-G", issued: ["2026-09-10"] };
const NO = { band: "enc_no", country: "Norway", publisher: "Agency K", license: "L-K", enc: false, issued: ["2026-12-14"] };      // not an ENC: the data of one

console.log("Whose chart it is, where it is not a NOAA ENC:");

// ---- 1. THE WORDS ------------------------------------------------------------------------------------------------- //
{
  const low = CS.datumSay(false), mean = CS.datumSay(true);
  const WORDS = [
    [CS.NOT_NOAA, "NOT A NOAA ENC"],
    [CS.worldCountries([NL]), "Netherlands"],
    [CS.worldCountries([NL, DE]), "Netherlands and Germany"],
    [CS.worldCountries([NL, DE, { country: "Third" }]), "Netherlands, Germany and Third"],
    [CS.worldIssued(NL), "2026-06-03 to 2026-07-30"],
    [CS.worldIssued(DE), "2026-09-10"],
    [CS.worldIssued({ issued: [] }), ""],
    [CS.worldWho(DE), "Germany: Agency G, license L-G, issued 2026-09-10"],
    [CS.worldWho({ ...DE, issued: [] }), "Germany: Agency G, license L-G"],
    [CS.sourceSay([]), ""],
    [CS.sourceSay(undefined), ""],
    [CS.sourceSay([NL, DE]), "NOT A NOAA ENC: no NOAA chart covers this water. The chart in use is an Inland ENC - Netherlands: Agency N, license "
      + "L-N, issued 2026-06-03 to 2026-07-30; Germany: Agency G, license L-G, issued 2026-09-10. It is drawn from its own data, "
      + "its soundings in meters; no US tide level is added to its depths."],
    [CS.creditLines([NL, DE, NL]).join("|"), "NOT A|NOAA ENC|Netherlands|Germany"],
    [CS.worldWho(NO), "Norway: Agency K, license L-K, as of 2026-12-14"],
    [CS.DEPTH_DATA, "depth data, not a chart"],
    [CS.DEPTH_DATA_SAY, "Its publisher does not approve it for navigation. It holds no bridges, overhead lines, cables, wrecks or channels: "
      + "none of them is kept clear of here"],
    [CS.sourceSay([NO]), "NOT A NOAA ENC: no NOAA chart covers this water. What is in use is depth data, not a chart - Norway: Agency K, "
      + "license L-K, as of 2026-12-14. Its publisher does not approve it for navigation. It holds no bridges, overhead lines, cables, "
      + "wrecks or channels: none of them is kept clear of here. It is drawn from its own data, its soundings in meters; no US tide "
      + "level is added to its depths."],
    [CS.sourceSay([DE, NO]), "NOT A NOAA ENC: no NOAA chart covers this water. The chart in use is an Inland ENC - Germany: Agency G, license "
      + "L-G, issued 2026-09-10. What is in use is depth data, not a chart - Norway: Agency K, license L-K, as of 2026-12-14. Its "
      + "publisher does not approve it for navigation. It holds no bridges, overhead lines, cables, wrecks or channels: none of them is "
      + "kept clear of here. It is drawn from its own data, its soundings in meters; no US tide level is added to its depths."],
    [CS.creditLines([NO]).join("|"), "NOT A|NOAA ENC|Norway|depth data|only"],
    [CS.noPictureSay([NL]), "not compared - NOAA's chart picture does not show the water of the Netherlands chart"],
    [low.datum, "low water"],
    [low.datumTip, "These depths are charted below a low water - the lowest tide, or a river's low-water reference. The console reads "
      + "them as charted."],
    [low.corr, "none: depths as charted"],
    [low.corrTip, "No US tide station's level is added to these depths, whatever station is near: it is not measured from the same datum."],
    [mean.datum, "low water, and mean level in part"],
    [mean.datumTip, "Part of this water is charted below a level the water stands about - a canal's normal level, a closed estuary's, the "
      + "land's datum - and not below a low water."],
    [mean.corr, "-0.5 m where mean level, else none"],
    [mean.corrTip, "No US tide station's level is added to these depths. 0.5 m is taken off each depth charted below a mean level before "
      + "it is judged: an allowance, not a measurement."],
  ];
  const off = WORDS.filter(([got, want]) => got !== want);
  check("1. the words an operator reads of another country's chart, each exactly (" + WORDS.length + ")",
        () => off.length === 0, () => off.map(([g, w]) => JSON.stringify(g) + " wanted " + JSON.stringify(w)).join(" || "));
}

// ---- 2. THE DEPTHS ------------------------------------------------------------------------------------------------ //
const FR = planeFrame({ lat: 53.2, lon: 5.4 });
const at = (e, n) => { const g = FR.fromEN ? FR.fromEN(e, n) : null; return g ? [g.lon, g.lat] : [5.4 + e / 66684, 53.2 + n / 111320]; };
const box = (e, n, w, h) => ({ type: "Polygon", coordinates: [[at(e, n), at(e + w, n), at(e + w, n + h), at(e, n + h), at(e, n)]] });
const area = (band, d1, d2, extra) => ({ cls: "Depth_Area", role: "depth_area", band, props: { DRVAL1: d1, DRVAL2: d2 }, geometry: box(0, 0, 400, 400), ...(extra || {}) });
const rock = (band, vs, extra) => ({ cls: "Underwater_Awash_Rock_point", role: "hazard_point", band, props: { VALSOU: vs }, geometry: { type: "Point", coordinates: at(50, 50) }, ...(extra || {}) });
const MEAN = { mean_level: true };
{
  const dr = { min: 2.0, max: 0 };
  const shut = (f, level) => KO.depthExcluded(f, dr, level);
  // a station reading 3 m up: added to NOAA's depths, to nobody else's
  const A = { us: shut(area("enc_harbour", 0, 1.0), 3), nl: shut(area("enc_nl", 0, 1.0), 3), de: shut(area("enc_de", 0, 1.0), 3),
              low: shut(area("enc_nl", 0, 1.0), -3), usDown: shut(area("enc_harbour", 2.5, 2.5), -3), nlDown: shut(area("enc_nl", 2.5, 2.5), -3) };
  check("2. a US tide station's level is added to NOAA's depths and to no other country's, up or down",
        () => same(A, { us: false, nl: true, de: true, low: true, usDown: true, nlDown: false }), () => JSON.stringify(A));
  // the floor 2.0 m: 2.0 charted is enough below a low water; below a mean level 2.5 is, and 2.49 is not
  const M = { low: shut(area("enc_nl", 2.0, 2.0), 0), mean20: shut(area("enc_nl", 2.0, 2.0, MEAN), 0), mean249: shut(area("enc_nl", 2.49, 2.49, MEAN), 0),
              mean25: shut(area("enc_nl", 2.5, 2.5, MEAN), 0), usMean: shut(area("enc_harbour", 2.0, 2.0, MEAN), 0),
              tide: shut(area("enc_nl", 2.0, 2.0, MEAN), 3) };
  check("2b. a depth charted below a MEAN LEVEL is judged 0.5 m less than charted - a 2.0 m floor wants 2.5 m of it - and one below a low "
        + "water as charted; the mark means nothing on a NOAA feature",
        () => same(M, { low: false, mean20: true, mean249: true, mean25: false, usMean: false, tide: true }), () => JSON.stringify(M));
  // a rock's least depth, and the deep-water margin, through the same allowance
  const clear = KO.WRECK_CLEAR_MARGIN_M;
  const R = [rock("enc_nl", 2.0 + clear), rock("enc_nl", 2.0 + clear, MEAN), rock("enc_nl", 2.51 + clear, MEAN), rock("enc_nl", clear, {}), rock("enc_harbour", clear)]
    .map((f) => KO.hazPassable(f, { minDepthM: 2.0, waterOffsetM: f === undefined ? 0 : 0 }));
  const Rt = [rock("enc_nl", clear), rock("enc_harbour", clear)].map((f) => KO.hazPassable(f, { minDepthM: 2.0, waterOffsetM: 2.1 }));
  check("2c. ... and so is a charted rock's least depth: passable at the floor and its margin, 0.5 m more where the level is a mean one, "
        + "with no tide of NOAA's added",
        () => same(R, [true, false, true, false, false]) && same(Rt, [false, true]), () => JSON.stringify([R, Rt]));
  const deep = (f, off) => { const d = KO.deepKeepouts(FR, [f], { depthRange: { min: 2.0, max: 0 }, marginM: 1.0, waterOffsetM: off || 0 });
    return [d.counts.areas, d.counts.channel, d.polys.length ? !!d.polys[0].river : null]; };
  // 3.2 m charted, floor 2.0 and margin 1.0: deep enough below a low water, margin water below a mean level. A DRVAL1-only area of
  // the Corps' band is a river's channel (said, not avoided); of another country's it is an ordinary area
  const ch = (band) => area(band, 2.74, undefined);
  const D = { low: deep(area("enc_nl", 3.2, 3.4)), mean: deep(area("enc_nl", 3.2, 3.4, MEAN)), tide: deep(area("enc_nl", 2.2, 2.4), 3),
              river: deep(ch(KO.RIVER_BAND)), nl: deep(ch("enc_nl")), is: [KO.riverChannelArea(ch(KO.RIVER_BAND)), KO.riverChannelArea(ch("enc_nl")), KO.riverChannelArea(ch("enc_de"))] };
  check("2d. deep water first judges it the same way, and takes none of it for a RIVER'S CHANNEL - a depth area with no deepest value is "
        + "that in the Corps' cells alone, never elsewhere said and not avoided",
        () => same(D, { low: [0, 0, null], mean: [1, 0, false], tide: [1, 0, false], river: [0, 1, null], nl: [1, 0, false], is: [true, false, false] }),
        () => JSON.stringify(D));
}

// ---- 3. THE MARKS ------------------------------------------------------------------------------------------------- //
const RED = "#e0483f", GREEN = "#3fbf6b", AMBER = "#e8c14a";
const HUE = ["COLOUR"][0];                    // the chart's own name for a mark's charted color
{
  const ink = (band, props) => CS.markInk({ band, props });
  const T = [["enc_harbour", { CATLAM: 1 }, GREEN], ["enc_harbour", { CATLAM: "2" }, RED], ["enc_harbour", { CATLAM: 3 }, GREEN], ["enc_harbour", { CATLAM: 4 }, RED],
             ["enc_river", { CATLAM: 1 }, GREEN], ["enc_nl", { CATLAM: 1 }, RED], ["enc_nl", { CATLAM: "2" }, GREEN], ["enc_de", { CATLAM: 3 }, RED],
             ["enc_de", { CATLAM: 4 }, GREEN], ["enc_nl", { [HUE]: "3,1" }, RED], ["enc_nl", { [HUE]: "4" }, GREEN], ["enc_nl", { [HUE]: "6" }, null],
             ["enc_nl", { CATLAM: 1, [HUE]: "4" }, RED], ["enc_harbour", { [HUE]: "3" }, null], ["enc_nl", {}, null]];
  const off = T.filter(([b, p, w]) => ink(b, p) !== w);
  check("3. a channel mark is colored by its HAND in its region: port-hand green and starboard-hand red on a US chart, the other way round on "
        + "a European one; with no hand given, a European one by the color it is charted in, a US one as before",
        () => off.length === 0, () => off.map(([b, p, w]) => b + JSON.stringify(p) + " " + ink(b, p) + " wanted " + w).join(" | "));

  // the page's own drawMarks: the two buoy lines and the marks
  const draw = (world, band) => {
    const out = { lines: [], marks: [] }; let path = 0;
    const ctx = { save() {}, restore() {}, setLineDash() {}, beginPath() { path = 0; }, moveTo() { path++; }, lineTo() { path++; }, arc() { path = -1; },
                  stroke() { if (path > 1) out.lines.push(this.strokeStyle); }, fill() { if (path === -1) out.marks.push(this.fillStyle); }, strokeText() {}, fillText() {} };
    const feats = [1, 2].map((c, i) => ({ role: "chan_mark", band, props: { CATLAM: c }, geometry: { type: "Point", coordinates: [5.4 + i / 100, 53.2] } }));
    const nogo = { ready: true, frame: FR, ko: { sys: [{ port: [{ e: 0, n: 0 }, { e: 9, n: 9 }], stbd: [{ e: 5, n: 0 }, { e: 9, n: 2 }] }] } };
    // eslint-disable-next-line no-new-func
    new Function("ctx", "sea", "nogo", "fromEN", "eachPoint", "markId", "markInk", "PORT_HAND", "STBD_HAND",
                 "let encShow = true, nogoShow = true;\n" + grab("drawMarks") + "\ndrawMarks((la, lo) => ({ x: lo * 100, y: la * 100 }));")(
      ctx, { enc: { features: feats, world } }, nogo, () => ({ lat: 53.2, lon: 5.4 }), eachPoint, markId, CS.markInk, CS.PORT_HAND, CS.STBD_HAND);
    return [out.lines.join(), out.marks.join()];
  };
  const us = draw([], "enc_harbour"), eu = draw([NL], "enc_nl");
  check("3b. ... and so are the buoy lines and the marks the chart draws: green then red here, red then green there",
        () => same(us, [GREEN + "," + RED, GREEN + "," + RED]) && same(eu, [RED + "," + GREEN, RED + "," + GREEN]), () => JSON.stringify({ us, eu, AMBER }));
}

// ---- 4. THE DRAWING ------------------------------------------------------------------------------------------------ //
{
  const I = (d1, d2) => CS.depthInk({ DRVAL1: d1, DRVAL2: d2 }), T = CS.DEPTH_INK.map((k) => k.fill);
  const got = [I(-1, 0.5), I(0, 2), I(1.9, 5), I(2, 5), I(5, 10), I(10, 20), I(40, 60), I(0, undefined), I(undefined, undefined), I(undefined, 3), I(2.74, undefined)];
  const want = [T[0], T[1], T[1], T[2], T[3], T[4], T[4], CS.DEPTH_UNKNOWN_INK, CS.DEPTH_UNKNOWN_INK, T[2], T[2]];
  check("4. a depth area is filled by its SHALLOWEST depth, five steps from what dries to deep water - and one that gives no depth, a "
        + "shallowest of 0 with no deepest, in a gray of its own: not the color of shoal water, nor of deep",
        () => same(got, want) && !T.includes(CS.DEPTH_UNKNOWN_INK) && new Set(T).size === 5, () => JSON.stringify(got));

  const [bw, bh] = CS.SOUNDING_BOX_PX;
  const pts = [{ x: 10, y: 5, d: 4 }, { x: 20, y: 8, d: 1.5 }, { x: 30, y: 6, d: 3 }, { x: bw + 5, y: 5, d: 9 }];
  const t0 = CS.thinSoundings(pts, 0, 0).map((p) => p.d).sort();
  const pan = CS.thinSoundings(pts.map((p) => ({ ...p, x: p.x + 17, y: p.y + 11 })), 17, 11).map((p) => p.d).sort();
  check("4b. the soundings are thinned to one a box, the SHOALEST of it; and the boxes are laid from the world's own corner, so a pan draws "
        + "the same ones",
        () => same(t0, [1.5, 9]) && same(pan, t0) && bw > 20 && bh > 10, () => JSON.stringify([t0, pan]));

  const draw = (band) => {
    const ops = []; let pathN = 0;
    const ctx = { canvas: { width: 1200, height: 1200 }, save() {}, restore() {}, setLineDash() {}, beginPath() { pathN = 0; }, moveTo() { pathN++; }, lineTo() { pathN++; },
                  closePath() {}, arc() { pathN = -1; }, rect() {}, stroke() {}, getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; },
                  fill() { ops.push((pathN === -1 ? "dot " : "fill ") + this.fillStyle); }, fillRect() { ops.push("rect " + this.fillStyle); }, fillText(t) { ops.push("text " + t); } };
    const feats = [
      { role: "depth_area", cls: "Depth_Area", band, props: { DRVAL1: 5, DRVAL2: 8 }, geometry: box(0, 0, 300, 300) },
      { role: "dredged", cls: "Dredged_Area", band, props: { DRVAL1: 1 }, geometry: box(300, 0, 300, 300) },
      { role: "unsurveyed", cls: "Unsurveyed_Area", band, props: {}, geometry: box(600, 0, 300, 300) },
      { role: "land", cls: "Land_Area", band, props: {}, geometry: box(0, 300, 300, 100) },
      { role: "dock", cls: "Pontoon_area", band, props: {}, geometry: box(300, 300, 100, 100) },
      { role: "bridge_span", cls: "Bridge_area", band, props: {}, geometry: box(400, 300, 100, 100) },
      { role: "sounding", cls: "Sounding_point", band, props: {}, geometry: { type: "MultiPoint", coordinates: [[...at(100, 100), 6.25], [...at(101, 100), 5.5], [...at(200, 200), -0.4]] } }];
    const px = (lat, lon) => { const q = FR.toEN({ lat, lon }); return { x: 100 + q.e, y: 900 - q.n }; };
    CL.drawENC(px, ctx, { features: feats, haz: 10, viewSize: { w: 1200, h: 1200 }, view: { w: 1200, h: 1200 } });
    return ops;
  };
  const nl = draw("enc_nl"), us = draw("enc_harbour");
  const iD = nl.indexOf("fill " + CS.DEPTH_INK[3].fill), iL = nl.indexOf("fill " + CS.LAND_INK), iK = nl.indexOf("fill " + CS.DOCK_INK);
  check("4c. another country's chart is DRAWN WHOLE: its depth and dredged areas filled, its unsurveyed water in the gray of a depth not given, its land solid over them, its docks and bridges "
        + "solid over that, its soundings as numbers to a tenth of a meter - one a box, the shoalest - and no dots",
        () => iD >= 0 && nl.includes("fill " + CS.DEPTH_INK[1].fill) && nl.includes("fill " + CS.DEPTH_UNKNOWN_INK) && iL > iD && iK > iL && nl.filter((o) => o === "fill " + CS.DOCK_INK).length === 2
              && same(nl.filter((o) => /^text/.test(o)).sort(), ["text -0.4", "text 5.5"]) && !nl.some((o) => /^dot/.test(o)),
        () => JSON.stringify(nl));
  check("4d. ... and a NOAA chart is drawn as it was, over NOAA's own picture: none of those fills, its soundings dots and no numbers",
        () => !us.some((o) => /^text/.test(o)) && us.filter((o) => /^dot/.test(o)).length === 3 && ![...CS.DEPTH_INK.map((k) => k.fill), CS.LAND_INK, CS.DOCK_INK, CS.DEPTH_UNKNOWN_INK].some((c) => us.includes("fill " + c)) && us.length > 0,
        () => JSON.stringify(us));

  // what is drawn, each with the box it was clipped to when it was: a NOAA rock and a Dutch one, depths and a sounding beside
  const drawIn = (readBox) => {
    const ops = []; let rect = null, clips = [null];
    const now = () => clips[clips.length - 1];
    const ctx = { canvas: { width: 1200, height: 1200 }, save() { clips.push(now()); }, restore() { clips.pop(); }, setLineDash() {}, beginPath() { rect = null; },
                  moveTo() {}, lineTo() {}, closePath() {}, arc() {}, rect(x, y, w, h) { rect = [x, y, w, h].map(Math.round); }, clip() { clips[clips.length - 1] = rect; },
                  stroke() { ops.push(["stroke " + this.strokeStyle, now()]); }, fill() { ops.push(["fill " + this.fillStyle, now()]); }, fillText(t) { ops.push(["text " + t, now()]); },
                  getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; } };
    const rock = (band, e) => ({ role: "hazard_point", cls: "Underwater_Awash_Rock_point", band, props: {}, geometry: { type: "Point", coordinates: at(e, 100) } });
    const feats = [rock("enc_approach", 50), { role: "depth_area", cls: "Depth_Area", band: "enc_nl", props: { DRVAL1: 5, DRVAL2: 8 }, geometry: box(0, 0, 900, 300) }, rock("enc_nl", 60),
                   { role: "sounding", cls: "Sounding_point", band: "enc_nl", props: {}, geometry: { type: "MultiPoint", coordinates: [[...at(100, 100), 6.25]] } }];
    const px = (lat, lon) => { const q = FR.toEN({ lat, lon }); return { x: 100 + q.e, y: 900 - q.n }; };
    CL.drawENC(px, ctx, { features: feats, box: readBox, hazExtent: () => 0 });
    return { ops, left: clips.length };
  };
  const sw = at(0, 0), ne = at(300, 300), whole = drawIn(null), cut = drawIn({ W: sw[0], S: sw[1], E: ne[0], N: ne[1] });
  const CUT = [100, 600, 300, 300], clipOf = (d, re) => d.ops.filter((o) => re.test(o[0])).map((o) => o[1]);
  check("4e. ... AND ONLY OVER THE BOX IT WAS READ FOR: past its edge the areas that reach into it would draw as clear water, its rocks never "
        + "asked for. Its fills, rocks and soundings are cut to the box; NOAA's rock is not; and with no box known nothing is",
        () => same(clipOf(cut, /^stroke #d9534f/), [null, CUT]) && same(clipOf(cut, /^text/), [CUT]) && clipOf(cut, /^fill/).length > 0
              && clipOf(cut, /^fill/).every((c) => same(c, CUT)) && cut.left === 1
              && same(whole.ops.map((o) => o[0]), cut.ops.map((o) => o[0])) && whole.ops.every((o) => o[1] === null) && whole.left === 1,
        () => JSON.stringify({ cut, whole }));
  const drawData = new Function("nogo", "sea", grab("encDrawData") + "; return encDrawData();");
  check("4f. ... the box the page read that extract for, handed to whichever thread draws it",
        () => same(drawData({ enf: {} }, { enc: { box: { W: 1, S: 2, E: 3, N: 4 } } }).box, { W: 1, S: 2, E: 3, N: 4 }) && drawData({ enf: {} }, { enc: {} }).box === null
              && /box: \{W: b\.W, S: b\.S, E: b\.E, N: b\.N\}/.test(grab("fetchENCBbox")), () => "");
}

// ---- 5. THE CREDIT -------------------------------------------------------------------------------------------------- //
{
  const HOME = 'Chart:<br><a href="https://www.charts.noaa.gov/">NOAA ENC</a>';
  const el = { innerHTML: HOME, dataset: {}, title: "", writes: 0 };
  const box5 = new Proxy(el, { set(o, k, v) { if (k === "innerHTML") o.writes++; o[k] = v; return true; } });
  const sea = { enc: { world: [] } };
  // eslint-disable-next-line no-new-func
  const credit = new Function("$", "sea", "sourceSay", "creditLines", "let creditHome = null;\n" + grab("chartCredit") + "\nreturn chartCredit;")(
    (s) => s === "#chartCredit" ? box5 : null, sea, CS.sourceSay, CS.creditLines);
  credit(); const first = [el.innerHTML, el.writes];
  sea.enc = { world: [NL] }; credit(); credit(); const there = [el.innerHTML, el.title, el.writes];
  sea.enc = null; credit(); const back = [el.innerHTML, el.title];
  check("5. the corner's credit is NOAA's until a chart of another country's is in use, then NOT A NOAA ENC and the country, in bold, with the "
        + "whole sentence in its tip; NOAA's again when that chart is gone; written only on a change",
        () => same(first, [HOME, 0]) && there[0] === "Chart:<br><b>NOT A</b><br><b>NOAA ENC</b><br>Netherlands" && there[1].startsWith(CS.sourceSay([NL]))
              && there[2] === 1 && same(back, [HOME, ""]),
        () => JSON.stringify({ first, there, back }));
  check("5b. ... and it is asked on every change of the model's state: updateNogoUI calls it, and the page has the element",
        () => /\bchartCredit\(\);/.test(grab("updateNogoUI")) && /<div class="attrib" id="chartCredit">/.test(H));
}

// ---- 6. A READ THAT FAILED ------------------------------------------------------------------------------------------ //
{
  // eslint-disable-next-line no-new-func
  const say = new Function("isWorldBand", "\"use strict\";\n" + [...H.matchAll(/^const (?:CHART_PART_WORDS|CHART_RETRY_MS) = [\s\S]*?;$/gm)].map((m) => m[0]).join("\n") + "\n"
    + grab("bandWord") + "\n" + grab("chartPartialSay") + "\nreturn chartPartialSay;")(CS.isWorldBand);
  const fail = say(["!timed out"], { band: null, world_band: "enc_de" }), part = say(["M_COVR"], { band: "enc_nl" }), us = say(["!timed out"], { band: null });
  check("6. a read of another country's chart that failed, or did not arrive whole, names the country - the failure's `world_band`, else the "
        + "answer's own band - and one of NOAA's still names NOAA",
        () => /^the Germany chart could not be had \(timed out/.test(fail) && /^the Netherlands chart did not read whole for /.test(part) && /^NOAA's chart service did not answer/.test(us),
        () => [fail, part, us].join(" | "));
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
