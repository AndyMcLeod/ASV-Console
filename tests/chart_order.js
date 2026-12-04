// tests/chart_order.js - THE CHART'S LANES FIRST, AND THE BUOY'S HAND THE FINAL CHECK (2026-12-04; phase 4 of "chart
// first, buoys by role", the plan Andy approved on 2026-12-03, and his calls on it: recommended tracks and ranges count
// as the chart's lane, a range line kept to the right of; a lateral buoy's side is a HARD veto; where the chart's lane
// and the buoys disagree she is shifted within the channel to put the buoy on its hand and it is named on the Intent
// card, else her route as planned ships for that stretch; the banner names what placed the lane).
//
// keepouts.js trackChans lays a CORRIDOR about each recommended track of a sea chart - as far either side as the water
// runs, TRACK_HALF_MAX_M at most, the same both sides, stopped inside every lateral and safe-water mark abeam of it (less
// its watch circle) - and routing.js chartRings hands it to the chart's lane, which rides three quarters of the way
// across it: right of the line. A corridor on a range line is the range's. markPassRoute reads the hand of each mark in
// the chart's water (`chartHand`), and channelLaneRoute asks the route that ships which side of it she passes; where one
// is wrong the lane is laid again giving way to it (CHART_GIVE_WAY_M), and what is still wrong is said.
//
// THE WORLD: a channel 500 m wide (walls at e -250 and e +250, n -1000..5000) with a recommended track down its middle
// (e 0, n 0..4000); her route runs up it, or down.
//
//   node tests/chart_order.js      # exit 0 = pass, 1 = fail   (stdlib Node)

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
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const JS = (f) => path.join(APP, "static", "js", f);
const { planeFrame } = require(JS("geodesy.js"));
const { bbOf } = require(JS("geometry.js"));
const K = require(JS("keepouts.js"));
const R = require(JS("routing.js"));
const P = require(JS("passage.js"));
const WC = require(JS("watchcircles.js"));
const CF = require(JS("channelfirst.js"));
const { nogo } = require(JS("state.js"));
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8").split("\r\n").join("\n");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!cond(); } catch (e) { ok = false; note = "threw " + (e && e.message); }
  let d = "";
  try { d = detail ? detail() : ""; } catch (e) { d = "detail threw " + (e && e.message); }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (d || note ? "   [" + [d, note].filter(Boolean).join("; ") + "]" : ""));
  if (!ok) fails++;
}
const grab = (name) => {
  const st = H.indexOf("function " + name + "(");
  if (st < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = H.indexOf("{", H.indexOf(")", st)), dp = 0;
  for (;;) { const c = H[k]; if (c === "{") dp++; else if (c === "}") { dp--; if (!dp) break; } k++; }
  return H.slice(st, k + 1);
};
const f1 = (x) => (x == null ? "null" : x.toFixed(1));
const near = (x, want, tol) => x != null && Math.abs(x - want) <= tol;

const F = planeFrame({ lat: 43.0, lon: -70.6 }), ll = (e, n) => F.fromEN(e, n), BUF = 3;
const rect = (e0, n0, e1, n1) => [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }];
const land = (ring) => ({ ring, bb: bbOf(ring), kind: "land" });
const RED = 1, GREEN = -1;
const mark = (e, n, side, num, sys, extra) => ({ e, n, side, num, sys, ...(extra || {}) });
const line = (cls, pts, band) => ({ cls, role: "extra", band: band || "enc_harbour",
  geometry: { type: "LineString", coordinates: pts.map((p) => { const q = ll(p.e, p.n); return [q.lon, q.lat]; }) } });
const TRACK = [{ e: 0, n: 0 }, { e: 0, n: 4000 }];
const wallsAt = (w, e) => [land(rect(-900, -1000, w, 5000)), land(rect(e, -1000, 900, 5000))];
const W500 = wallsAt(-250, 250);
// the model as buildKeepouts returns it, its corridors laid by trackChans from `feats`
const model = (o) => {
  const m = { polys: o.polys || W500, lines: [], points: o.points || [], marks: o.marks || [], aids: o.aids || [],
              chans: o.chans || [], restricted: [] };
  m.sys = K.markSystems(m.marks);
  m.trackChans = o.noTracks ? [] : K.trackChans(F, o.feats || [line("Recommended_Track_line", TRACK)], m, m.chans);
  m.trackLines = o.noTracks ? [] : K.trackLines(F, o.feats || [line("Recommended_Track_line", TRACK)]);
  return m;
};
// each corridor's half-width at each of its line's samples (the ring is the starboard side forward, then the port side back)
const halfWidths = (c) => c.line.map((p, i) => ({ n: p.n, e: p.e, r: Math.hypot(c.ring[i].e - p.e, c.ring[i].n - p.n),
                                                     l: Math.hypot(c.ring[c.ring.length - 1 - i].e - p.e, c.ring[c.ring.length - 1 - i].n - p.n) }));
const hwAt = (cs, n) => { for (const c of cs) for (const h of halfWidths(c)) if (Math.abs(h.n - n) <= 12.5) return h.r; return 0; };
const lane = (w, base, opts) => { const r = R.channelLaneRoute(base.map((p) => ll(p.e, p.n)), F, w, BUF, opts || {});
  r.track = r.route.map((p) => F.toEN(p)); return r; };
const eAtN = (t, nq) => { for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i];
  if ((a.n - nq) * (b.n - nq) <= 0 && a.n !== b.n) return a.e + (b.e - a.e) * (nq - a.n) / (b.n - a.n); } return null; };
const es = (r, ns) => ns.map((n) => f1(eAtN(r.track, n))).join(", ");
const UP = [{ e: 0, n: -800 }, { e: 0, n: 4800 }], DOWN = UP.slice().reverse();

// ── 1. the corridor ─────────────────────────────────────────────────────────────────────────────────────────────────
{
  const wide = model({}).trackChans, cut = model({ polys: wallsAt(-100, 100) }).trackChans;
  const lop = model({ polys: wallsAt(-60, 200) }).trackChans;
  const hw = (cs) => cs.length ? halfWidths(cs[0]) : [];
  check("1. A RECOMMENDED TRACK LAYS A CORRIDOR: one, the track's, the line its middle, as far either side as the water "
        + "runs and no further than TRACK_HALF_MAX_M - 150 m in a channel 500 m wide, the walls' own 100 m in one 200 m wide, "
        + "the NEARER side's both sides where the water is lopsided (60 m to port, 200 m to starboard)",
        () => wide.length === 1 && wide[0].src === "track" && wide[0].charted === true
              && hw(wide).every((h) => near(h.r, 150, 0.5) && near(h.l, 150, 0.5))
              && cut.length === 1 && hw(cut).every((h) => near(h.r, 100, 1) && near(h.l, 100, 1))
              && lop.length === 1 && hw(lop).every((h) => near(h.r, 60, 1) && near(h.l, 60, 1)),
        () => [wide, cut, lop].map((cs) => cs.length + " x " + (cs[0] ? cs[0].src + " " + f1(Math.min(...hw(cs).map((h) => h.r))) + "-" + f1(Math.max(...hw(cs).map((h) => h.l))) : "-")).join(" | "));
  const range = model({ feats: [line("Recommended_Track_line", TRACK), line("Navigation_Line", [{ e: 0, n: -2000 }, { e: 0, n: 6000 }])] }).trackChans;
  const rangeOnly = model({ feats: [line("Navigation_Line", TRACK)] }).trackChans;
  const river = model({ feats: [line("Recommended_Track_line", TRACK, "enc_river")] }).trackChans;
  const fair = { ring: rect(-200, 1500, 200, 2500), bb: bbOf(rect(-200, 1500, 200, 2500)), charted: true, src: "fairway" };
  const inFair = model({ chans: [fair] }).trackChans;
  const beside = model({ feats: [line("Recommended_Track_line", TRACK), line("Navigation_Line", [{ e: 100, n: -2000 }, { e: 100, n: 6000 }])] }).trackChans;
  check("1b. A TRACK ON A RANGE LINE IS THE RANGE'S ('range') - a range line 100 m beside it is not its line ('track'); a "
        + "range line alone lays nothing (7: nor does a leading line); a river's sailing line "
        + "lays nothing; and where the track runs in a Fairway the polygon is the channel - two corridors, one either side "
        + "of it, none in it",
        () => range.length === 1 && range[0].src === "range" && beside.length === 1 && beside[0].src === "track"
              && rangeOnly.length === 0 && river.length === 0
              && inFair.length === 2 && inFair.every((c) => c.line.every((p) => p.n < 1500 || p.n > 2500)),
        () => "range " + range.map((c) => c.src).join() + "; beside " + beside.map((c) => c.src).join() + "; range alone " + rangeOnly.length + "; river " + river.length
              + "; fairway " + inFair.length + " (" + inFair.map((c) => Math.round(c.line[0].n) + "-" + Math.round(c.line[c.line.length - 1].n)).join(", ") + ")");
}

// ── 2. no buoy inside it ────────────────────────────────────────────────────────────────────────────────────────────
{
  // (the beacon charted in 20 m of water: a beacon has no watch circle whatever the depth)
  const bea = model({ marks: [mark(60, 2000, GREEN, 1, "able", { fixed: true, depthM: 20 })] }).trackChans;
  const buoy = model({ marks: [mark(60, 2000, GREEN, 1, "able", { depthM: 20 })] }).trackChans;
  const deep = model({ marks: [mark(-140, 2000, GREEN, 1, "able", { depthM: 200 })] }).trackChans;
  const onLine = model({ marks: [mark(0, 2000, RED, 2, "able")] }).trackChans;
  const safe = model({ aids: [{ e: 30, n: 2000, role: "safe-water", floating: true, depthM: 10 }] }).trackChans;
  check("2. NO BUOY INSIDE IT: within TRACK_MARK_HOLD_M along the line of a lateral mark abeam of it the corridor reaches "
        + "no nearer the line than the mark - a beacon 60 m off, 60 m; a buoy 60 m off in 20 m of water, 40 m (its watch "
        + "circle); a buoy 140 m off in 200 m, 60 m (its circle capped at TRACK_MARK_CIRCLE_MAX_M); a safe-water buoy 30 m "
        + "off in 10 m, 20 m - and eased over TRACK_EASE_M beyond, 150 m far off it",
        () => near(hwAt(bea, 2000), 60, 0.6) && near(hwAt(bea, 2200 + 100), 60, 0.6) && near(hwAt(bea, 2450), 150, 0.6)
              && near(hwAt(bea, 1700), 60, 0.6) && near(hwAt(bea, 1550), 150, 0.6)
              && near(hwAt(buoy, 2000), 40, 0.6) && near(hwAt(deep, 2000), 60, 0.6) && near(hwAt(safe, 2000), 20, 0.6)
              && near(hwAt(buoy, 500), 150, 0.6),
        () => "beacon " + [1550, 1700, 2000, 2300, 2450].map((n) => f1(hwAt(bea, n))).join("/") + "; buoy " + f1(hwAt(buoy, 2000))
              + "; deep " + f1(hwAt(deep, 2000)) + "; safe " + f1(hwAt(safe, 2000)));
  check("2b. ... A MARK ON THE LINE CLOSES IT THERE: two corridors, neither within TRACK_MARK_HOLD_M of it",
        () => onLine.length === 2 && onLine.every((c) => c.line.every((p) => Math.abs(p.n - 2000) > K.TRACK_MARK_HOLD_M)),
        () => onLine.map((c) => Math.round(c.line[0].n) + "-" + Math.round(c.line[c.line.length - 1].n)).join(", "));
  check("2c. THE WATCH CIRCLE IS watchcircles.js's: TRACK_MARK_CIRCLE_MAX_M is its WATCH_DEPTH_CAP_M, a circle's radius its "
        + "depth (WATCH_R_PER_DEPTH 1) - so a corridor never stops nearer a buoy than the passage's own circle",
        () => K.TRACK_MARK_CIRCLE_MAX_M === WC.WATCH_DEPTH_CAP_M && WC.WATCH_R_PER_DEPTH === 1 && WC.watchRadiusM({ depthM: 20 }) === 20,
        () => K.TRACK_MARK_CIRCLE_MAX_M + " / " + WC.WATCH_DEPTH_CAP_M + " / " + WC.WATCH_R_PER_DEPTH);
}

// ── 3. the chart's lane rides it ────────────────────────────────────────────────────────────────────────────────────
{
  const w = model({}), none = model({ noTracks: true });
  const up = lane(w, UP), down = lane(w, DOWN), plain = lane(none, UP);
  const ST = [1000, 2000, 3000];
  const rng = lane(model({ feats: [line("Recommended_Track_line", TRACK), line("Navigation_Line", [{ e: 0, n: -2000 }, { e: 0, n: 6000 }])] }), UP);
  check("3. THE CHART'S LANE RIDES THE TRACK, RIGHT OF THE LINE: up the channel three quarters of the way across the "
        + "corridor - 75 m to starboard (east) of the track - and down it 75 m to starboard (west); the lane says it was the "
        + "chart's, placed by the track (`chartedBy`); the same route with no corridor laid is not laned (her path, e 0)",
        () => ST.every((n) => near(eAtN(up.track, n), 75, 1.5) && near(eAtN(down.track, n), -75, 1.5) && near(eAtN(plain.track, n), 0, 1.5))
              && up.how.charted && up.how.chartedBy.join() === "track" && down.how.chartedBy.join() === "track"
              && !plain.how.charted && (plain.how.chartedBy || []).length === 0 && rng.how.chartedBy.join() === "range",
        () => "up " + es(up, ST) + " (" + up.how.chartedBy + ") | down " + es(down, ST) + " | none " + es(plain, ST) + " (charted " + plain.how.charted + ") | range " + rng.how.chartedBy);
  check("3b. THE BANNER NAMES WHAT PLACED IT (laneHow): \"right of the recommended track\", \"right of the range line\", the "
        + "charted channel for a Fairway or a Dredged Area - and for a plan that carries no `chartedBy`, as before",
        () => P.laneHow({ charted: true, chartedBy: ["track"] }).join("; ") === "right of the recommended track"
              && P.laneHow({ charted: true, chartedBy: ["range"] }).join("; ") === "right of the range line"
              && P.laneHow({ charted: true, chartedBy: ["channel", "track"] }).join("; ") === "right of center in the charted channel; right of the recommended track"
              && P.laneHow({ charted: true }).join("; ") === "right of center in the charted channel"
              && P.laneHow({ charted: false, chartedBy: ["track"], reach: true }).join("; ") === "right of center in the buoyed channel",
        () => [["track"], ["range"], ["channel", "track"], undefined].map((b) => P.laneHow({ charted: true, chartedBy: b }).join("; ")).join(" | "));
  const O = R.chartOwnership(UP.map((p) => ll(p.e, p.n)), F, w, BUF), OF = R.chartOwnership(UP.map((p) => ll(p.e, p.n)), F, w, BUF, null, BUF, { tracks: false });
  check("3c. chartOwnership with `tracks` false reads no corridor, and reads it by default (channel first asks it with tracks "
        + "since his call of 2026-12-04, \"Yes, bring her onto them\": 3d, routing_measures.js 8)",
        () => !!O && O.own.some((v) => v) && OF === null,
        () => "default " + (O ? O.own.reduce((s, v) => s + v, 0) + " owned" : "null") + "; tracks false " + (OF ? "measured" : "null"));
  // channelFirst itself: a route 220 m east of the track, in water 600 m wide either side (the corridor 150 m), beside
  // it the whole way - and, the control, the same corridor drawn as a Fairway
  const w6 = model({ polys: wallsAt(-600, 600) }), BES = [{ e: 220, n: -800 }, { e: 220, n: 4800 }].map((p) => ll(p.e, p.n));
  const cfT = CF.channelFirst(BES, F, w6, 5, { clr: 5 });
  const cfC = CF.channelFirst(BES, F, { ...w6, chans: w6.trackChans.map((c) => ({ ...c, src: "fairway" })), trackChans: [] }, 5, { clr: 5 });
  // (REVERSED BY HIS CALL, 2026-12-04 - the routing measures: "Yes, bring her onto them". Until then channel first left a
  //  track's corridor to the lane, and this check said it was not brought into.)
  check("3d. ... AND channelFirst BRINGS HER INTO A TRACK'S CORRIDOR (his call, 2026-12-04): a route beside one the whole way "
        + "is taken, as the same water drawn as a Fairway is (the control)",
        () => !!cfT && cfT.taken.length === 1 && !!cfC && cfC.taken.length === 1,
        () => "track " + (cfT ? "asked " + cfT.asked + " taken " + cfT.taken.length : "null") + "; as a fairway " + (cfC ? "asked " + cfC.asked + " taken " + cfC.taken.length : "null"));
  // (... with a Fairway elsewhere on the chart too: the corridor beside her is still the one asked and taken)
  const farRing = rect(-500, 6000, -400, 7000);
  const cfF = CF.channelFirst(BES, F, { ...w6, chans: [{ ring: farRing, bb: bbOf(farRing), charted: true, src: "fairway" }] }, 5, { clr: 5 });
  check("3e. ... AND WITH A FAIRWAY ELSEWHERE ON THE CHART: the corridor beside her asked and taken, once",
        () => !!cfF && cfF.asked === 1 && cfF.taken.length === 1,
        () => cfF ? "asked " + cfF.asked + " taken " + cfF.taken.length : "null");
}

// ── 1c. the chart read lays it ──────────────────────────────────────────────────────────────────────────────────────
{
  const chart = require(JS("chart.js"));
  const q = (e, n) => { const p = ll(e, n); return [p.lon, p.lat]; };
  const SEA = { role: "depth_area", cls: "Depth_Area", band: "enc_harbour", props: { DRVAL1: 10, DRVAL2: 30 },
                geometry: { type: "Polygon", coordinates: [[q(-3000, -3000), q(3000, -3000), q(3000, 7000), q(-3000, 7000), q(-3000, -3000)]] } };
  const enf = { land: true, depth: true, haz: true, area: false, wreck: true, chan: true };
  const ko = chart.buildKeepouts(F, enf, chart.nogoDR(), [SEA, line("Recommended_Track_line", TRACK)]);
  check("1c. THE CHART READ LAYS IT: buildKeepouts lists the track's corridor (ko.trackChans) and its line (ko.trackLines) "
        + "beside ko.chans, not in it",
        () => (ko.trackChans || []).length === 1 && ko.trackChans[0].src === "track" && (ko.trackLines || []).length === 1
              && !(ko.chans || []).some((c) => c.src === "track" || c.src === "range"),
        () => "trackChans " + (ko.trackChans || []).length + ", trackLines " + (ko.trackLines || []).length + ", chans " + (ko.chans || []).length);
}

// ── 4. the buoy's hand is the final check ───────────────────────────────────────────────────────────────────────────
// Two greens 40 m EAST of the track (a channel the buoys put east of the line): kept to port up the channel, so she
// passes east of them - and the corridor stops inside them (40 m), so the chart's lane, 20 m east of the line, leaves
// them to starboard.
{
  const VETO = [mark(40, 1500, GREEN, 1, "veto"), mark(40, 2100, GREEN, 3, "veto")];
  const w = model({ marks: VETO });
  const first = lane(w, UP, { giveWay: [] }), gave = lane(w, UP);
  const side = (r) => VETO.map((m) => { const e = eAtN(r.track, m.n); return e == null ? null : m.e - e; });   // (+: the mark east of her = to starboard)
  check("4. WHERE THE CHART'S LANE WOULD LEAVE A BUOY ON ITS WRONG HAND, IT GIVES WAY: laid alone (`giveWay` []), the lane "
        + "rides 20 m east of the track with both greens to starboard - said, not passed: `chartWrong` names them and the "
        + "plan is PARTIAL; laid again giving way to them, she passes each to port, the marks stage's own, and the lane "
        + "says where it gave way (`gaveWay`) and that nothing is left wrong",
        () => side(first).every((x) => x > 0) && first.how.chartWrong.map((c) => c.name).join() === "veto 1,veto 3" && first.partial
              && side(gave).every((x) => x < 0) && gave.how.chartWrong.length === 0
              && gave.how.gaveWay.map((c) => c.name).join() === "veto 1,veto 3" && gave.how.marks.wrong === 0 && gave.how.marks.port === 2,
        () => "first " + side(first).map(f1).join(", ") + " wrong [" + first.how.chartWrong.map((c) => c.name) + "] partial " + first.partial
              + " | gave " + side(gave).map(f1).join(", ") + " gaveWay [" + (gave.how.gaveWay || []).map((c) => c.name) + "] wrong [" + gave.how.chartWrong.map((c) => c.name)
              + "] marks " + JSON.stringify(gave.how.marks));
  // the same greens WEST of the track: kept to port, on their proper hand already - nothing to give way to
  const OK = [mark(-40, 1500, GREEN, 1, "veto"), mark(-40, 2100, GREEN, 3, "veto")];
  const fine = lane(model({ marks: OK }), UP);
  check("4b. ... AND ONLY THERE: the same greens west of the track are on her port hand in the chart's lane - no mark "
        + "wrong, no way given, the chart's lane as laid",
        () => fine.how.charted && fine.how.chartWrong.length === 0 && !fine.how.gaveWay
              && OK.every((m) => m.e - eAtN(fine.track, m.n) < 0) && near(eAtN(fine.track, 1800), 20, 1.5),
        () => es(fine, [1500, 1800, 2100]) + " wrong " + fine.how.chartWrong.length + " gaveWay " + JSON.stringify(fine.how.gaveWay || null));
  const marks = gave.marks;
  const hv = R.handVerdicts(first.route, F, first.marks), hv2 = R.handVerdicts(gave.route, F, first.marks);
  check("4c. handVerdicts lists every mark the chart's lane governs after the marks' own, in their order, whatever the route "
        + "(localtracks.js compares two routes' lists index by index) - each on the hand that route passes it",
        () => hv.length === hv2.length && hv.length >= 2 && hv.slice(-2).every((v) => !v.proper) && hv2.slice(-2).every((v) => v.proper),
        () => hv.length + " / " + hv2.length + ": " + hv.slice(-2).map((v) => v.proper).join() + " | " + hv2.slice(-2).map((v) => v.proper).join()
              + " (governed on the re-laid route: " + marks.filter((k) => !k.skip).length + ")");
  // how far it gives way: CHART_GIVE_WAY_M (300 m) along her path either side of each mark is the marks stage's
  check("4d. ... OVER CHART_GIVE_WAY_M EITHER SIDE OF EACH: 300 m before green 1 and 300 m past green 3 she is already east "
        + "of the greens' line, off the chart's lane, and back on it (75 m east of the track) beyond",
        () => R.CHART_GIVE_WAY_M === 300 && eAtN(gave.track, 1200) > 40 && eAtN(gave.track, 2400) > 40
              && near(eAtN(gave.track, 800), 75, 1.5) && near(eAtN(gave.track, 3000), 75, 1.5),
        () => es(gave, [800, 1200, 2400, 3000]) + " (first " + es(first, [800, 1200, 2400, 3000]) + ")");
  // the standoff's re-gate (passage.js keepStandoff), at her buffer: what each laying says carried through it
  const stand = (kr) => { const was = { ...nogo }; Object.assign(nogo, { ready: true, frame: F, ko: w, buffer: BUF, bbox: null, unread: null, ais: null });
    try { return P.keepStandoff(kr, UP.map((p) => ll(p.e, p.n)), F, w, BUF); } finally { Object.assign(nogo, was); } };
  const sF = stand(first), sG = stand(gave);
  check("4e. THE STANDOFF'S RE-GATE SAYS IT TOO (passage.js keepStandoff): the first laying's two greens still wrong and "
        + "PARTIAL; the laying that gave way to them, where it gave way and nothing wrong",
        () => sF.lane && sF.partial && sF.how.chartWrong.map((c) => c.name).join() === "veto 1,veto 3" && sF.how.gaveWay.length === 0
              && sG.lane && !sG.partial && sG.how.chartWrong.length === 0 && sG.how.gaveWay.map((c) => c.name).join() === "veto 1,veto 3"
              && sG.how.chartedBy.join() === "track",
        () => "first: partial " + sF.partial + " wrong [" + sF.how.chartWrong.map((c) => c.name) + "] gave [" + sF.how.gaveWay.map((c) => c.name)
              + "] | gave: partial " + sG.partial + " wrong [" + sG.how.chartWrong.map((c) => c.name) + "] gave [" + sG.how.gaveWay.map((c) => c.name) + "]");
}

// ── 4f. a safe-water buoy in the chart's water; a mark across land ──────────────────────────────────────────────────
{
  // A safe-water buoy 40 m east of the track, in 10 m of water: the corridor stops inside its circle, so the chart's
  // lane passes it on its starboard hand. Given way to, no lateral mark about it, it is still in the chart's channel:
  // kept close to port.
  const SWA = { e: 40, n: 2000, role: "safe-water", floating: true, depthM: 10, name: "fairway buoy A" };
  const w = model({ aids: [SWA] });
  const first = lane(w, UP, { giveWay: [] }), gave = lane(w, UP);
  const at = (r) => SWA.e - eAtN(r.track, SWA.n);                 // (+: the buoy east of her = to starboard)
  check("4f. A SAFE-WATER BUOY IN THE CHART'S WATER IS KEPT TO PORT, AND GIVEN WAY TO: the chart's lane leaves it to "
        + "starboard - said wrong, PARTIAL; given way to (`gaveAt` - the chart's channel is still about it, no lateral mark "
        + "need be) she passes it close to port, counted with the safe-water marks, and the lane says where it gave way",
        () => at(first) > 0 && first.how.chartWrong.map((c) => c.name).join() === "fairway buoy A" && first.partial
              && at(gave) < 0 && at(gave) > -(R.MARK_PASS_M(BUF, 0) + 10 + 5) && gave.how.marks.safe === 1
              && gave.how.chartWrong.length === 0 && (gave.how.gaveWay || []).map((c) => c.name).join() === "fairway buoy A",
        () => "first " + f1(at(first)) + " wrong [" + first.how.chartWrong.map((c) => c.name) + "] | gave " + f1(at(gave))
              + " safe " + gave.how.marks.safe + " wrong [" + gave.how.chartWrong.map((c) => c.name) + "] gaveWay [" + (gave.how.gaveWay || []).map((c) => c.name) + "]");
  // The two greens east of the track (4), green 1 behind an islet 20-30 m east of the track: land between her and it
  // puts it on other water, and its hand is not asked (markPassRoute openTo); green 3's is.
  const VETO = [mark(40, 1500, GREEN, 1, "veto"), mark(40, 2100, GREEN, 3, "veto")];
  const isle = model({ marks: VETO, polys: [...W500, land(rect(20, 1460, 30, 1540))] });
  const iF = lane(isle, UP, { giveWay: [] });
  check("4g. A MARK ACROSS LAND IS NOT ASKED ITS HAND: with an islet between the track and green 1, the chart's lane is "
        + "said wrong of green 3 alone",
        () => iF.how.chartWrong.map((c) => c.name).join() === "veto 3" && iF.how.charted,
        () => "wrong [" + iF.how.chartWrong.map((c) => c.name) + "] charted " + iF.how.charted + " " + es(iF, [1300, 1500, 2100]));
  // ... and a safe-water buoy behind the islet the same
  const iS = lane(model({ aids: [{ e: 40, n: 1500, role: "safe-water", floating: true, depthM: 10, name: "fairway buoy B" }],
                          polys: [...W500, land(rect(20, 1460, 30, 1540))] }), UP, { giveWay: [] });
  check("4h. ... A SAFE-WATER BUOY ACROSS LAND THE SAME: not said wrong",
        () => iS.how.chartWrong.length === 0,
        () => "wrong [" + iS.how.chartWrong.map((c) => c.name) + "]");
}

// ── 6. the review of phase 4 (2026-12-04): each finding, as it was found ────────────────────────────────────────────
{
  const sideOf = (t, m) => { let bd = Infinity, sg = 0;
    for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((m.e - a.e) * dx + (m.n - a.n) * dy) / l2)), d = Math.hypot(m.e - a.e - u * dx, m.n - a.n - u * dy);
      if (d < bd) { bd = d; sg = dx * (m.n - a.n) - dy * (m.e - a.e) > 0 ? -1 : 1; } }
    return bd * sg; };                                            // (+: to starboard)
  // 1: a safe-water buoy on or near the line closes the corridor about it - kept close to port all the same (trackLines)
  const sw = [6, -6, 20].flatMap((e) => [UP, DOWN].map((base) => {
    const A = { e, n: 2000, role: "safe-water", floating: true, depthM: 10, name: "SW " + e };
    const r = lane(model({ aids: [A] }), base);
    return { e, up: base === UP, x: sideOf(r.track, A), safe: r.how.marks.safe, wrong: r.how.chartWrong.length + r.how.marks.safeWrong };
  }));
  check("6a. A SAFE-WATER BUOY ON THE TRACK (6 m either side of its line, 20 m east), the corridor closed about it: passed "
        + "close to PORT both ways, counted, nothing wrong",
        () => sw.every((s) => s.x < 0 && s.x > -(R.MARK_PASS_M(BUF, 0) + 10 + 5) && s.safe === 1 && s.wrong === 0),
        () => sw.map((s) => s.e + (s.up ? " up " : " down ") + f1(s.x)).join(", "));
  // 2: beside the track, the chart's lane moving nothing - two green beacons at e 62, her route up e 30
  const G = [mark(62, 1700, GREEN, 1, "veto", { fixed: true }), mark(62, 2300, GREEN, 3, "veto", { fixed: true })];
  const BESIDE = [{ e: 30, n: 1400 }, { e: 30, n: 2600 }];
  const g2 = lane(model({ marks: G }), BESIDE), g2f = lane(model({ marks: G }), BESIDE, { giveWay: [] });
  check("6b. WITH NO LANE MOVING HER, A MARK THE CHART'S LANE GOVERNS IS STILL ASKED: laid alone, both greens on her "
        + "starboard hand are said (a lane, PARTIAL); given way to, she passes both to port",
        () => g2f.lane && g2f.partial && g2f.how.chartWrong.map((c) => c.name).join() === "veto 1,veto 3"
              && G.every((m) => sideOf(g2.track, m) < 0) && g2.how.chartWrong.length === 0 && g2.how.marks.port === 2,
        () => "alone: lane " + g2f.lane + " partial " + g2f.partial + " wrong [" + g2f.how.chartWrong.map((c) => c.name) + "] | given way: "
              + G.map((m) => f1(sideOf(g2.track, m))).join(", ") + " port " + g2.how.marks.port);
  // 3, 4: a Dredged Area, and a Fairway, with a track beside it
  const fr = (src) => { const ring = rect(src === "dredged" ? -50 : -100, 1000, src === "dredged" ? 50 : 100, 4000); return { ring, bb: bbOf(ring), charted: true, src }; };
  const beside = (src, base) => lane(model({ feats: [line("Recommended_Track_line", [{ e: 120, n: 0 }, { e: 120, n: 5000 }])], polys: wallsAt(-600, 600),
                                             chans: [fr(src)] }), base);
  // (the Fairway's route within its ends: beyond them she is in the track's corridor, and "right of the recommended
  //  track" is true there)
  const dr = beside("dredged", UP), fw = beside("fairway", [{ e: 0, n: 1200 }, { e: 0, n: 3800 }]);
  check("6c. A TRACK BESIDE A DREDGED AREA LEAVES HER IN IT: her lane three quarters across the dredged channel (e 25), not "
        + "across the two together",
        () => [1500, 2500, 3500].every((n) => near(eAtN(dr.track, n), 25, 1.5)),
        () => es(dr, [1500, 2500, 3500]));
  check("6d. ... AND THE BANNER NAMES WHAT PLACED HER: in a Fairway with the track beside it, the charted channel only",
        () => fw.how.chartedBy.join() === "channel" && [1500, 2500, 3500].every((n) => near(eAtN(fw.track, n), 50, 1.5)),
        () => fw.how.chartedBy.join() + " at " + es(fw, [1500, 2500, 3500]));
  // 5: a jetty 10 m wide between two of the corridor's samples
  const jet = rect(30, 2005, 260, 2015), wj = model({ polys: [...W500, land(jet)] });
  const inRing = (p) => wj.trackChans.some((c) => { let ins = false; const r = c.ring;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i].n > p.n) !== (r[j].n > p.n) && p.e < (r[j].e - r[i].e) * (p.n - r[i].n) / (r[j].n - r[i].n) + r[i].e) ins = !ins;
    return ins; });
  check("6e. A JETTY BETWEEN TWO SAMPLES STOPS THE CORRIDOR: no point of it inside the corridor (the walls read every "
        + "TRACK_RAY_M)",
        () => K.TRACK_RAY_M === 5 && [40, 75, 120].every((e) => !inRing({ e, n: 2010 })),
        () => [40, 75, 120].map((e) => e + ":" + inRing({ e, n: 2010 })).join(" ") + "; corridor at it " + f1(hwAt(wj.trackChans, 2010)));
  // 6: the standoff's re-gate leaves green 1 on its wrong hand - land east of it
  const VETO = [mark(40, 1500, GREEN, 1, "veto"), mark(40, 2100, GREEN, 3, "veto")];
  const w = model({ marks: VETO }), gave = lane(w, UP);
  const w2 = { ...w, polys: [...w.polys, land(rect(48, 1440, 260, 1560))] };
  const was = { ...nogo };
  Object.assign(nogo, { ready: true, frame: F, ko: w2, buffer: BUF, bbox: null, unread: null, ais: null });
  let sg; try { sg = P.keepStandoff(gave, UP.map((p) => ll(p.e, p.n)), F, w2, BUF); } finally { Object.assign(nogo, was); }
  check("6f. A MARK THE STANDOFF'S RE-GATE LEAVES WRONG IS NOT SAID GIVEN WAY TO: green 1, re-gated onto her starboard hand, "
        + "counted wrong; the lane said to give way at green 3 alone",
        () => sg.how.marks.wrong === 1 && sg.how.gaveWay.map((c) => c.name).join() === "veto 3" && sg.partial,
        () => "wrong " + sg.how.marks.wrong + " gaveWay [" + sg.how.gaveWay.map((c) => c.name) + "] partial " + sg.partial);
  // 8: her destination 20 m on past green 3, which the chart's lane leaves to starboard
  const end = lane(model({ marks: VETO }), [{ e: 0, n: -800 }, { e: 0, n: 2120 }], { giveWay: [] });
  check("6g. A MARK BESIDE HER DESTINATION IS HER DESTINATION'S, NOT ONE SHE PASSES (MARK_BESIDE_RATIO, as the marks stage "
        + "excuses it): green 3 not said wrong; green 1, which she passes, is",
        () => end.how.chartWrong.map((c) => c.name).join() === "veto 1",
        () => "wrong [" + end.how.chartWrong.map((c) => c.name) + "]");
  // 7: the judges that choose between two routes see the chart's marks (handVerdicts), the counts the marks stage's alone
  const PSRC = fs.readFileSync(JS("passage.js"), "utf8");
  const mv = PSRC.split("\n").filter((L) => /markVerdicts\(/.test(L) && !/^\s*(\/\/|\*)/.test(L)).map((L) => L.trim());
  const hv = PSRC.split("\n").filter((L) => /handVerdicts\(/.test(L) && !/^\s*(\/\/|\*)/.test(L));
  check("6h. THE JUDGES BETWEEN TWO ROUTES ASK handVerdicts - deep water first's (2), channel first's (2), the buoys over "
        + "open water (2), the local tracks (1); markVerdicts is left to the marks stage's own count (3)",
        () => hv.length === 7 && mv.length === 3 && mv.some((L) => L.includes("r.path, ref, r.marks"))
              && mv.some((L) => L.includes("v: markVerdicts(route, ref, kr.marks)")) && mv.some((L) => L.includes("legVerdicts.push")),
        () => "handVerdicts " + hv.length + ", markVerdicts " + mv.length + ": " + mv.map((L) => L.slice(0, 50)).join(" | "));
  // A safe-water buoy in a FAIRWAY, no track on the chart: only `gaveAt` says the chart's channel is still about it where
  // the lane gave way (4f's is on a track, which `onTrack` says as well - the phase's mutants: dropping gaveAt survived 4f)
  {
    const SWF = { e: 75, n: 2500, role: "safe-water", floating: true, depthM: 10, name: "fairway buoy F" };
    const FR = rect(-100, 1000, 100, 4000), base = [{ e: 0, n: 1200 }, { e: 0, n: 3800 }];
    const wf = model({ polys: wallsAt(-600, 600), chans: [{ ring: FR, bb: bbOf(FR), charted: true, src: "fairway" }], aids: [SWF],
                       noTracks: true });
    const f0 = lane(wf, base, { giveWay: [] }), f1g = lane(wf, base);
    const atF = (r) => SWF.e - eAtN(r.track, SWF.n);
    check("6i. ... AND IN A FAIRWAY WITH NO TRACK (`gaveAt` alone): the chart's lane leaves it to starboard, said wrong; given "
          + "way to, she passes it close to port, nothing wrong, and the lane says where it gave way",
          () => atF(f0) > 0 && f0.how.chartWrong.map((c) => c.name).join() === "fairway buoy F"
                && atF(f1g) < 0 && atF(f1g) > -(R.MARK_PASS_M(BUF, 0) + 10 + 5) && f1g.how.chartWrong.length === 0
                && (f1g.how.gaveWay || []).map((c) => c.name).join() === "fairway buoy F",
          () => "first " + f1(atF(f0)) + " wrong [" + f0.how.chartWrong.map((c) => c.name) + "] | gave " + f1(atF(f1g))
                + " safe " + f1g.how.marks.safe + " wrong [" + f1g.how.chartWrong.map((c) => c.name) + "] gaveWay ["
                + (f1g.how.gaveWay || []).map((c) => c.name) + "]");
  }
}

// ── 7. a leading line (2026-12-04, Andy: "keep CATNAV") ─────────────────────────────────────────────────────────────
{
  // a range line, its category (CATNAV) as the chart read serves it: absent where it was not read
  const nav = (pts, CATNAV) => ({ ...line("Navigation_Line", pts), props: CATNAV === undefined ? {} : { CATNAV } });
  // ... and the review's case: the far piece of a range read in a box, its track on the piece the box does not hold
  const FAR = [{ e: 0, n: 0 }, { e: 0, n: 4000 }], NEAR = [{ e: 0, n: 4000 }, { e: 0, n: 9000 }];
  const ws = { "code '3'": model({ feats: [nav(TRACK, "3")] }), "number 3": model({ feats: [nav(TRACK, 3)] }),
               "in words": model({ feats: [nav(TRACK, "leading line bearing a recommended track")] }),
               "far piece, box cut short of its track": model({ feats: [nav(FAR, "3")] }),
               "whole, track on its near piece": model({ feats: [nav(FAR, "3"), nav(NEAR, "3"), line("Recommended_Track_line", NEAR)] }) };
  check("7. A LEADING LINE LAYS NO CORRIDOR OF ITS OWN (the review of CATNAV): CATNAV 3 - its code as text or as a number, or "
        + "its words - lays nothing, nor is it one of ko.trackLines; the far piece of a range whose track lies on a piece the "
        + "read does not hold lays nothing (the corridors laid toward Kaneohe Bay's range lights); read whole, its track's "
        + "corridor alone",
        () => Object.entries(ws).every(([k, w]) => (k.startsWith("whole")
              ? w.trackChans.length === 1 && w.trackChans[0].line.every((q) => q.n >= 4000 - 1) && w.trackLines.length === 1
              : w.trackChans.length === 0 && w.trackLines.length === 0)),
        () => Object.entries(ws).map(([k, w]) => k + " " + w.trackChans.length + "/" + w.trackLines.length).join(", "));
  const PY = fs.readFileSync(path.join(__dirname, "..", "asv_console.py"), "utf8");
  const keep = (PY.match(/ENC_KEEP_PROPS = \(([^)]*)\)/) || [])[1] || "", num = (PY.match(/ENC_NUMERIC_PROPS = frozenset\(\(([^)]*)\)\)/) || [])[1] || "";
  check("7b. THE CHART READ KEEPS IT: CATNAV is one of asv_console.py's ENC_KEEP_PROPS, as ENCDirect or the cell gives it "
        + "(not one of ENC_NUMERIC_PROPS: its words are kept as words)",
        () => /"CATNAV"/.test(keep) && !/"CATNAV"/.test(num) && num.length > 0,
        () => "kept: " + /"CATNAV"/.test(keep) + ", numeric: " + /"CATNAV"/.test(num));
}

// ── 5. what the plan says ───────────────────────────────────────────────────────────────────────────────────────────
{
  const at = ll(40, 1500), L = (q) => Math.abs(q.lat).toFixed(4) + " N " + Math.abs(q.lon).toFixed(4) + " W";
  const gave = P.chartHandWhy({ gaveWay: [{ ...at, name: "veto 1" }, { ...at, name: "veto 3" }] });
  const wrong = P.chartHandWhy({ chartWrong: [{ ...at, name: "veto 1" }] });
  const unnamed = P.chartHandWhy({ chartWrong: [{ ...at, name: null }, { ...at, name: "veto 3" }] });
  check("5. chartHandWhy SAYS WHERE THE CHART'S LANE GAVE WAY, and warns of each mark it governs left on its wrong hand, by "
        + "name (a mark with none by where it is); nothing where neither",
        () => gave.length === 1 && gave[0].t === "lane"
              && gave[0].s === "the chart's lane gave way at veto 1, veto 3 - it would have left them on the wrong hand, and the marks set her way past there"
              && wrong.length === 1 && wrong[0].t === "warn" && wrong[0].s === "1 mark in the chart's lane NOT left on the proper hand (veto 1) - check the route against the chart"
              && unnamed[0].s === "2 marks in the chart's lane NOT left on the proper hand (a mark near " + L(at) + ", veto 3) - check the route against the chart"
              && P.chartHandWhy({}).length === 0 && P.chartHandWhy(null).length === 0,
        () => [gave, wrong, unnamed].map((x) => x.map((y) => y.s).join(" / ")).join(" || "));
  const note = P.buoyageNote(true, true, { charted: true, chartedBy: ["track"], marks: { kept: 1, wrong: 1, stbd: 1, port: 0 },
                                           chartWrong: [{ ...at, name: "veto 1" }], gaps: false });
  check("5b. THE BANNER COUNTS A MARK THE CHART'S LANE LEFT WRONG WITH THE REST (buoyageNote)",
        () => note === "Keeping right: right of the recommended track; 1 mark left to starboard — 2 marks NOT left on the proper hand",
        () => note);
  // the card itself (setPlanIntent, run with the page's other names stubbed)
  const intent = grab("setPlanIntent");
  const cardOf = (plan) => {
    const real = { fmtDist: (m) => Math.round(m) + " m", arrivalSay: () => null, channelWhy: () => [], trackWhy: () => [], offshoreWhy: () => [],
                   openWaterWhy: () => [], deepWhy: () => [], reachCutWhy: () => [], chartHandWhy: P.chartHandWhy };
    const sb = new Proxy(real, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : k in globalThis ? globalThis[k] : 0),
                                 set: (t, k, v) => { t[k] = v; return true; } });
    // eslint-disable-next-line no-new-func
    const fn = new Function("sb", "with (sb) { " + intent + "; return setPlanIntent; }")(sb);
    real.planIntent = null;
    const out = fn("goto", plan, [ll(0, 0), ll(0, 100)]);
    return ((out && out.why) || real.planIntent && real.planIntent.why || []).map((x) => x.s);
  };
  const card = cardOf({ lane: true, partial: true, how: { charted: true, chartedBy: ["range"], marks: { kept: 0, wrong: 0 },
                                                          gaveWay: [{ ...at, name: "veto 1" }], chartWrong: [{ ...at, name: "veto 3" }], gaps: false } });
  check("5c. THE INTENT CARD (setPlanIntent itself, run): \"keeping right of the chart's RANGE LINE\", where the chart's lane "
        + "gave way, and the mark it left wrong",
        () => card.some((s) => s.startsWith("keeping right of the chart's RANGE LINE"))
              && card.some((s) => s.startsWith("the chart's lane gave way at veto 1"))
              && card.some((s) => s.startsWith("1 mark in the chart's lane NOT left on the proper hand (veto 3)"))
              && !card.some((s) => s.startsWith("keeping right in the CHARTED channel")),
        () => card.join(" | "));
}

console.log(fails ? `\n${fails} CHECK(S) FAILED of ${ran}` : `\nall ${ran} checks passed`);
process.exit(fails ? 1 : 0);
