// tests/berth_way_out.js - a berth's way out keeps the buffer of everything she does not lie inside the buffer of.
//
// A vessel alongside a pier lies inside the keep-clear buffer, and she must still be led out. The search led her out
// by one straight leg, asked no nearer what blocks her than she lies (less a quarter of the buffer), and asked it
// against EVERYTHING, so the blocked water of any feature that touched her own was hers too. In a set the radius fell
// to 0.05 m, and the standoff's re-gate gave every such route up. Measured before this suite was written:
//
//     a berth 1 m off a pier, a row of piles 14 m out, a 19.5 m standoff     shipped 0.71 m off a pile, 3 m buffer set
//     100 made-up berths among piles, finger piers and floats (check 7)      16 routes out in calm water and 44 in a set
//                                                                            inside another feature's buffer
//     30 berths at the docks of a charted harbor (check 8), calm water       1 route 2.80 m off a dock she did not lie at
//
// THE LAW NOW. Along the run out of a blocked start (into a blocked goal) only the FEATURES that block that endpoint
// itself are let off, at the endpoint's own radius. Every other feature keeps the whole buffer. The search asks it of
// the leg to its first cell, the lane gate asks it of every route, and a gate given a floor asks a start inside the
// floor as the floor's own gate does. A berth the search's grid shuts in is led out on a finer one (berthLead), and a
// berth with no way out that keeps the law is REFUSED, with the reason.
//
//   node tests/berth_way_out.js      # exit 0 = pass, 1 = fail   (stdlib Node, about a minute and a half)
//
//   1-1d  the gate's law of a run, one leg: a pile beside the run is listed and mended, one that blocks the berth is
//         let off, out of a start and into a goal; a float (a line) and a dolphin (an area) as a pile; by feature,
//         not by distance
//   2-2d  lessBlockers: the model less what blocks a point - never blocks it, holds everything else, the armed
//         margin layer as `blocked` reads it, and is kept on the model
//   3-3b  armBuffer: the buffer on a copy of the model, kept, and carried by every model a planner derives from it
//   4-4d  the search's own route keeps the gate's law at both ends, on the armed model at a standoff too, and her
//         leg is judged the way she sails it (a one-way lane's flow)
//   5-5k  berthLead and legPath's lead: a bent slip the search's grid cannot see is led out of, and into, at once; a
//         cage with no way is not; water the ladder has searched from is not searched from again; both ends shut in
//         are both led; where a cell was taken for her the lead is tried last of all, on a clock of its own; one
//         exit for each open water; and each searched on from by the quick search before any by the whole ladder
//   6-6c  a caged berth is refused, and the refusal says the buffer is why: a Go-To, a plan's leg, the page's banners
//   7     100 made-up berths: no route breaks the law by plain geometry, and no refused berth had a way
//   8     a charted harbor: no route out of 30 berths at its piers passes inside the buffer of anything else
//
// PROVEN BY MUTATION - the mutants are listed at the foot of this file.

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
const { nogo } = require(JS("state.js"));
const { blocked } = K;
const { gateLegClear } = R;
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8").split("\r\n").join("\n");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok;
  try { ok = !!(typeof cond === "function" ? cond() : cond); }
  catch (e) { ok = false; detail = "THREW: " + e.message; }
  let d = detail;
  if (typeof d === "function") { try { d = d(); } catch (e) { d = "(detail threw: " + e.message + ")"; } }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (d ? "   [" + d + "]" : ""));
  if (!ok) fails++;
}
// (a result worked out once and read by a check and its detail: a throw is kept, and thrown again where it is read,
//  so a check fails by its own name on a tree that lacks what it asks)
const once = (f) => { let got = null; return () => { if (!got) { try { got = { v: f() }; } catch (e) { got = { e }; } } if (got.e) throw got.e; return got.v; }; };

const F = planeFrame({ lat: 43.0722, lon: -70.7110 });
const LL = (e, n) => F.fromEN(e, n);
const EN = (p) => F.toEN(p);
const BUF = 3, STD = 19.5, TOL = 1e-3;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rect = (e0, n0, e1, n1, kind) => { const r = [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }];
                                         return { ring: r, bb: bbOf(r), kind }; };
const pile = (e, n) => ({ e, n, r: 0, kind: "a pile" });
const model = (polys, lines, points) => ({ polys, lines: lines || [], points: points || [], marks: [], sys: [], chans: [] });
// A pier lying east-west, its faces at n = 40 and n = 46, and a berth 1 m off its north face.
const PIER_POLY = rect(-60, 40, 60, 46, "a dock / pier");
const PIER = model([PIER_POLY]);
const withPiles = (...ps) => model([PIER_POLY], [], ps.map(([e, n]) => pile(e, n)));
const BERTH = LL(0, 47), OFF = LL(0, 320);
const back = (r) => r.slice().reverse();
const ask = (...a) => R.gateUnclear(...a).legs, lacks = (...a) => R.gateUnclear(...a).m;
const planned = (ko, f) => {
  const was = { ready: nogo.ready, frame: nogo.frame, ko: nogo.ko, buffer: nogo.buffer };
  Object.assign(nogo, { ready: true, frame: F, ko, buffer: BUF });
  try { return f(); } finally { Object.assign(nogo, was); }
};

// ---- plain geometry: a feature's distance, with none of the model's code ----------------------------------------------
const dSeg = (p, a, b) => {
  const dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / l2)) : 0;
  return Math.hypot(p.e - a.e - t * dx, p.n - a.n - t * dy);
};
const inRing = (p, ring) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.n > p.n) !== (b.n > p.n) && p.e < (b.e - a.e) * (p.n - a.n) / (b.n - a.n) + a.e) c = !c;
  }
  return c;
};
/** The distance from `p` to the feature `f` of a model: an area (`ring`), a line (`pts`) or a point. */
const dFeat = (p, f) => {
  if (f.ring) {
    if (inRing(p, f.ring)) return 0;
    let m = Infinity;
    for (let i = 0; i < f.ring.length; i++) m = Math.min(m, dSeg(p, f.ring[i], f.ring[(i + 1) % f.ring.length]));
    return m;
  }
  if (f.pts) { let m = Infinity; for (let i = 1; i < f.pts.length; i++) m = Math.min(m, dSeg(p, f.pts[i - 1], f.pts[i])); return m; }
  return Math.max(0, Math.hypot(p.e - f.e, p.n - f.n) - (f.r || 0));
};
const featsOf = (ko) => [...ko.polys, ...ko.lines, ...ko.points];
/** The least distance from the polyline `pts` (lat/lon) to any of `feats`, sampled every 0.05 m. */
const offOf = (feats, pts) => {
  const t = pts.map(EN); let m = Infinity;
  for (let i = 1; i < t.length; i++) {
    const a = t[i - 1], b = t[i], n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n) / 0.05));
    for (let k = 0; k <= n; k++) { const q = { e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n }; for (const f of feats) m = Math.min(m, dFeat(q, f)); }
  }
  return m;
};
/**
 * THE LAW, BY PLAIN GEOMETRY: the route `pts` (frame meters) asked at margin `M` against `feats`. null where it
 * passes, else what it breaks. From a blocked end, along the stretch until she is first clear at the buffer, a feature
 * the END lies inside the buffer of is kept off by the end's own clearance less a quarter of the buffer (never under
 * 0.05 m), and every other feature keeps the buffer. From there to where she is first clear at the margin (in a set),
 * every feature keeps the buffer. Between the two ends' stretches every feature keeps the margin.
 */
function lawOf(pts, feats, M, tol = 5e-3) {
  const S = pts[0], G = pts[pts.length - 1];
  const clr = (p) => { let m = Infinity; for (const f of feats) m = Math.min(m, dFeat(p, f)); return m; };
  const endLaw = (E) => { const c = Math.min(BUF, clr(E));
    return { own: new Set(feats.filter((f) => dFeat(E, f) < BUF)), r: Math.max(0.05, c - BUF / 4), inB: c < BUF, inM: clr(E) < M }; };
  const sL = endLaw(S), gL = endLaw(G);
  const samples = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = Math.hypot(b.e - a.e, b.n - a.n), n = Math.max(1, Math.ceil(L / 0.05));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) samples.push({ e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n });
  }
  const c = samples.map(clr), last = samples.length - 1;
  let sb = 0, sm = 0, gb = last, gm = last;
  if (sL.inB) while (sb <= last && c[sb] < BUF) sb++;
  if (sL.inM) { sm = sb; while (sm <= last && c[sm] < M) sm++; }
  if (gL.inB) while (gb >= 0 && c[gb] < BUF) gb--;
  if (gL.inM) { gm = gb; while (gm >= 0 && c[gm] < M) gm--; }
  for (let k = 0; k <= last; k++) {
    const p = samples[k];
    const inSb = k < sb, inGb = k > gb, inSm = k < sm, inGm = k > gm;
    for (const f of feats) {
      const d = dFeat(p, f);
      let need = M, why = "the margin";
      if (inSb || inGb) {
        const own = (inSb && sL.own.has(f)) || (inGb && gL.own.has(f));
        need = own ? Math.min(inSb && sL.own.has(f) ? sL.r : Infinity, inGb && gL.own.has(f) ? gL.r : Infinity) : BUF;
        why = own ? "the end's own clearance" : "the buffer, of a feature that does not block the end";
      } else if (inSm || inGm) { need = BUF; why = "the buffer, inside the margin's water"; }
      if (d < need - tol) return { why, need: +need.toFixed(3), d: +d.toFixed(3), kind: f.kind, at: [+p.e.toFixed(1), +p.n.toFixed(1)] };
    }
  }
  return null;
}
const lawSay = (bad) => (bad ? bad.d + " m off " + bad.kind + " at (" + bad.at + "), wanting " + bad.need + " m: " + bad.why : "keeps the law");
const routeSay = (r) => r.map((p) => { const q = EN(p); return "(" + q.e.toFixed(1) + "," + q.n.toFixed(1) + ")"; }).join(" ");

console.log("A berth's way out keeps the buffer of everything she does not lie inside the buffer of:");

// ══ 1. THE GATE'S LAW OF A RUN, ONE LEG ═════════════════════════════════════════════════════════════════════════════
// One leg from the berth to open water 200 m west, closing slowly on nothing: it leaves the pier's buffer 80 m along.
// (One leg, because a patch the gate makes into a blocked goal starts at a vertex in blocked water, which it cannot
//  exempt: see the plan's note on the gate's goal side.)
const LONG = [BERTH, LL(-200, 52)];
{
  const BESIDE = withPiles([-30, 49.5]), CLEAR = withPiles([-30, 51.5]), HERS = withPiles([-2, 48.5]);
  const runOff = (ko, r) => offOf(ko.points, r);
  for (const [tag, dir, route] of [["1", "OUT OF A START", LONG], ["1b", "INTO A GOAL", back(LONG)]]) {
    const g = once(() => ({ beside: gateLegClear(route, route, F, BESIDE, BUF), clear: gateLegClear(route, route, F, CLEAR, BUF),
                            hers: gateLegClear(route, route, F, HERS, BUF), floored: gateLegClear(route, route, F, BESIDE, STD, { floor: BUF }) }));
    check(tag + ". " + (tag === "1" ? "⚠ THE GATE LETS OFF ONLY WHAT BLOCKS THE END ITSELF, " : "... AND ") + dir + ": a pile 1.75 m off her run "
          + "along the pier's face, 30 m from the berth, does not block the berth, and the leg past it is LISTED, lacking "
          + "the buffer (was: passed, the pile's water hers because it touched the pier's); the gate splices it once and "
          + "the route it keeps is 3 m or more off the pile. A pile 3.75 m off the run is passed. A pile 2.5 m from "
          + "the berth, which blocks it, is let off: 1.45 m off the run, and the leg is passed as it was",
          () => blocked(EN(BERTH), PIER, BUF) && !blocked(EN(BERTH), model([], [], BESIDE.points), BUF) && blocked(EN(BERTH), model([], [], HERS.points), BUF)
             && same(ask(route, F, BESIDE, BUF), [1]) && lacks(route, F, BESIDE, BUF) === BUF
             && !g().beside.abandoned && g().beside.splices === 1 && g().beside.unclear === 0 && runOff(BESIDE, g().beside.route) >= BUF - TOL
             && same(ask(g().beside.route, F, BESIDE, BUF), [])
             && same(ask(route, F, CLEAR, BUF), []) && g().clear.splices === 0
             && same(ask(route, F, HERS, BUF), []) && g().hers.splices === 0 && runOff(HERS, route) < 1.5
             // (and with the buffer a floor under a standoff, the same leg is listed for the buffer)
             && ask(route, F, BESIDE, STD, { floor: BUF }).includes(1) && lacks(route, F, BESIDE, STD, { floor: BUF }) === BUF,
          () => "the pile beside the run: listed " + JSON.stringify(ask(route, F, BESIDE, BUF)) + " lacking " + lacks(route, F, BESIDE, BUF)
                + ", " + (g().beside.abandoned ? "GIVEN UP after " : "kept after ") + g().beside.splices + ", " + runOff(BESIDE, g().beside.route).toFixed(2)
                + " m off it | 3.75 m off: " + JSON.stringify(ask(route, F, CLEAR, BUF)) + " | the pile that blocks the berth: "
                + JSON.stringify(ask(route, F, HERS, BUF)) + ", " + runOff(HERS, route).toFixed(2) + " m off the run | floored: "
                + JSON.stringify(ask(route, F, BESIDE, STD, { floor: BUF })) + " lacking " + lacks(route, F, BESIDE, STD, { floor: BUF }));
  }
  // a float drawn as a LINE and a dolphin drawn as an AREA, 1.8 m off the run
  const FLOAT = model([PIER_POLY], [{ pts: [{ e: -34, n: 49.6 }, { e: -26, n: 49.6 }], bb: { x0: -34, y0: 49.6, x1: -26, y1: 49.6 }, kind: "a float" }]);
  const DOLPHIN = model([PIER_POLY, rect(-32, 49.6, -28, 52, "a dolphin")]);
  check("1c. ... A FEATURE OF ANY SHAPE: a float drawn as a line and a dolphin drawn as an area, each 1.8 m off the run "
        + "and neither blocking the berth, are listed as the pile is, out and in (was: passed)",
        () => [FLOAT, DOLPHIN].every((ko) => same(ask(LONG, F, ko, BUF), [1]) && same(ask(back(LONG), F, ko, BUF), [1])
                                              && lacks(LONG, F, ko, BUF) === BUF),
        () => "the float " + JSON.stringify(ask(LONG, F, FLOAT, BUF)) + " / " + JSON.stringify(ask(back(LONG), F, FLOAT, BUF))
              + ", the dolphin " + JSON.stringify(ask(LONG, F, DOLPHIN, BUF)) + " / " + JSON.stringify(ask(back(LONG), F, DOLPHIN, BUF)));

  // BY FEATURE: the pier she lies at is let off its whole length; a second pier that meets it is not.
  const ALONG = [BERTH, LL(-50, 47), LL(-50, 120)];
  const FINGER = model([PIER_POLY, rect(-41, 46, -40, 60, "a dock / pier")]);
  check("1d. BY FEATURE, NOT BY DISTANCE: along the face of the pier she lies at, 1 m off it for 50 m, every leg is "
        + "passed - the whole of that pier is let off, its far end too; and a finger pier that meets it 40 m along, "
        + "which does not block the berth, is not: the leg that runs into its buffer is listed",
        () => same(ask(ALONG, F, PIER, BUF), []) && !blocked(EN(BERTH), model([FINGER.polys[1]]), BUF)
           && ask([BERTH, LL(-39, 47)], F, FINGER, BUF).length === 1 && same(ask([BERTH, LL(-36.9, 47)], F, FINGER, BUF), []),
        () => "along the face " + JSON.stringify(ask(ALONG, F, PIER, BUF)) + "; to 1 m off the finger " + JSON.stringify(ask([BERTH, LL(-39, 47)], F, FINGER, BUF))
              + ", to 3.1 m off it " + JSON.stringify(ask([BERTH, LL(-36.9, 47)], F, FINGER, BUF)));
}

// ══ 2. THE MODEL LESS WHAT BLOCKS A POINT (keepouts.js lessBlockers) ══════════════════════════════════════════════════════
{
  const ko = withPiles([1, 48.1], [20, 48.5], [40, 80]);
  const less = once(() => K.lessBlockers(ko, EN(BERTH), BUF));
  // (an area 40 m square, and a point in its middle: 20 m from its nearest edge, far deeper in it than the buffer.
  //  The pier of the property below is 6 m wide, so no point of it is that deep in at a 3 m buffer.)
  const SHOAL = rect(100, 100, 140, 140, "shallow water"), MID = { e: 120, n: 120 };
  const wide = model([PIER_POLY, SHOAL]);
  const deepIn = once(() => K.lessBlockers(wide, MID, BUF));
  check("2. lessBlockers: at a berth 1 m off the pier with a pile 1.5 m from it, the model less what blocks her has no "
        + "pier and not that pile, and holds the two piles that do not block her; it does not block the berth; the model "
        + "itself is not changed; at a point clear of everything it IS the model; and an area she lies INSIDE, 20 m "
        + "from its nearest edge, is let off like one she lies beside",
        () => less().polys.length === 0 && less().points.length === 2 && less().points[0] === ko.points[1] && less().points[1] === ko.points[2]
           && !blocked(EN(BERTH), less(), BUF) && blocked(EN(BERTH), ko, BUF) && ko.polys.length === 1 && ko.points.length === 3
           && K.lessBlockers(ko, { e: 0, n: 200 }, BUF) === ko
           && blocked(MID, wide, BUF) && deepIn().polys.length === 1 && deepIn().polys[0] === PIER_POLY && !blocked(MID, deepIn(), BUF),
        () => "polys " + less().polys.length + ", points " + JSON.stringify(less().points.map((q) => [q.e, q.n])) + ", blocks the berth "
              + blocked(EN(BERTH), less(), BUF) + ", clear water gives the model " + (K.lessBlockers(ko, { e: 0, n: 200 }, BUF) === ko)
              + ", inside the area: " + deepIn().polys.map((q) => q.kind).join(" + ") + " left, blocks her " + blocked(MID, deepIn(), BUF));

  // the property, on made-up harbors: the result never blocks the point, and holds exactly the features that do not
  const prop = once(() => {
  let s = 7;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const bad = [];
  let asked = 0, some = 0;
  for (let w = 0; w < 60; w++) {
    const polys = [PIER_POLY], lines = [], points = [];
    for (let i = 0, n = Math.floor(rnd() * 9); i < n; i++) points.push({ ...pile(-30 + rnd() * 60, 46.4 + rnd() * 20), r: rnd() < 0.3 ? 0.6 : 0 });
    if (rnd() < 0.5) { const x = -20 + rnd() * 40; polys.push(rect(x, 46, x + 1, 50 + rnd() * 12, "a dock / pier")); }
    if (rnd() < 0.5) { const a = -20 + rnd() * 30, n0 = 48 + rnd() * 8; lines.push({ pts: [{ e: a, n: n0 }, { e: a + 12, n: n0 }], bb: { x0: a, y0: n0, x1: a + 12, y1: n0 }, kind: "a float" }); }
    const m = model(polys, lines, points);
    for (let q = 0; q < 12; q++) {
      // (a quarter of the points lie inside the pier, some deeper in it than the buffer)
      const p = { e: -25 + rnd() * 50, n: 41 + rnd() * 19.2 }, buf = rnd() < 0.5 ? BUF : 5;
      const out = K.lessBlockers(m, p, buf);
      asked++;
      const kept = new Set(featsOf(out));
      const wrong = featsOf(m).filter((f) => (dFeat(p, f) < buf - 1e-6 && kept.has(f)) || (dFeat(p, f) >= buf + 1e-6 && !kept.has(f)));
      if (kept.size < featsOf(m).length) some++;
      if (blocked(p, out, buf) || wrong.length) bad.push({ w, p: [+p.e.toFixed(2), +p.n.toFixed(2)], buf, blocks: blocked(p, out, buf), wrong: wrong.map((f) => f.kind) });
    }
  }
  return { asked, some, bad };
  });
  check("2b. ... THE PROPERTY, on 60 made-up harbors of piles (some with a radius), finger piers and floats, 12 points "
        + "each, in the water and inside the pier, at a 3 m or a 5 m buffer: the result never blocks the point, it holds "
        + "every feature the point is clear of, and none the point lies inside the buffer of or inside - by plain "
        + "geometry, feature by feature",
        () => prop().asked === 720 && prop().some > 200 && prop().bad.length === 0,
        () => prop().asked + " asked, " + prop().some + " with something let off, " + prop().bad.length + " wrong"
              + (prop().bad.length ? ": " + JSON.stringify(prop().bad[0]) : ""));

  // the armed margin layer (`ko.deep`): filtered as `blocked` reads it
  const near = rect(-3, 48.5, 3, 52, "margin water"), far = rect(30, 60, 40, 70, "margin water");
  const deepKo = { ...PIER, deep: { polys: [near, far], lines: [], points: [], release: [], soft: [] } };
  const dl = once(() => K.lessBlockers(deepKo, EN(BERTH), BUF));
  // ... read about the berth as `blocked` reads it: nothing of the layer where she lies in a released region, and the
  // river's own water at a softened region's buffer where that is under the one asked
  const about = { pts: [EN(BERTH), EN(BERTH)], r: 10, bb: { x0: 0, y0: 47, x1: 0, y1: 47 } };
  const river = (n0) => ({ ...rect(-3, n0, 3, n0 + 3, "the river's shallow water"), river: true });
  const layer = (polys, more) => ({ polys: [], lines: [], points: [], marks: [], sys: [], chans: [],
                                    deep: { polys, lines: [], points: [], release: [], soft: [], ...(more || {}) } });
  const released = layer([near, far], { release: [about] });
  const r25 = river(49.5), r40 = river(51);
  const soft = layer([near, r25, far], { soft: [{ ...about, at: 1 }] }), softNot = layer([r25, r40, far], { soft: [{ ...about, at: 5 }] });
  const lessOf = (m) => K.lessBlockers(m, EN(BERTH), BUF);
  check("2c. ... AND THE ARMED MARGIN LAYER, as `blocked` reads it about her: a margin area 1.5 m from the berth is dropped "
        + "from the layer and one 30 m off is kept, and the model's own layer is not changed; where she lies in a "
        + "RELEASED region nothing of the layer blocks her, and the model is handed back as it is; where she lies in a "
        + "SOFTENED region that keeps the river's water at 1 m, the river's water 2.5 m off is kept and other margin "
        + "water 1.5 m off is dropped; and a region 'softened' to 5 m softens nothing at a 3 m buffer - the river's water "
        + "2.5 m off is dropped and 4 m off kept. In each the result does not block the berth",
        () => blocked(EN(BERTH), { ...deepKo, polys: [] }, BUF) && dl().deep.polys.length === 1 && dl().deep.polys[0] === far
           && !blocked(EN(BERTH), dl(), BUF) && deepKo.deep.polys.length === 2
           && !blocked(EN(BERTH), released, BUF) && lessOf(released) === released
           && blocked(EN(BERTH), soft, BUF) && same(lessOf(soft).deep.polys.map((q) => q.kind), [r25.kind, far.kind]) && !blocked(EN(BERTH), lessOf(soft), BUF)
           && lessOf(soft).deep.soft === soft.deep.soft
           && blocked(EN(BERTH), softNot, BUF) && lessOf(softNot).deep.polys.length === 2 && lessOf(softNot).deep.polys[0] === r40
           && !blocked(EN(BERTH), lessOf(softNot), BUF),
        () => "the layer's areas " + dl().deep.polys.length + ", blocks the berth " + blocked(EN(BERTH), dl(), BUF) + " | released: "
              + (lessOf(released) === released ? "the model itself" : "A COPY, areas " + lessOf(released).deep.polys.length) + " | softened to 1 m: "
              + JSON.stringify(lessOf(soft).deep.polys.map((q) => q.kind)) + " | 'softened' to 5 m: " + lessOf(softNot).deep.polys.length + " areas");

  check("2d. ... KEPT ON THE MODEL: asked again of the same point and buffer it is the same object; another buffer is "
        + "another answer; a model whose list was added to since is answered afresh; and after LESS_KEPT (" + K.LESS_KEPT
        + ") other points the first is worked out again, equal and not the same",
        () => {
          const m = withPiles([1, 48.1], [20, 48.5]), p = EN(BERTH);
          const a = K.lessBlockers(m, p, BUF);
          if (K.lessBlockers(m, { e: p.e, n: p.n }, BUF) !== a || K.lessBlockers(m, p, 5) === a) return false;
          m.points.push(pile(0.5, 48));                              // (the same list, one pile more: it blocks the berth)
          const b = K.lessBlockers(m, p, BUF);
          if (b === a || b.points.length !== 1 || blocked(p, b, BUF)) return false;
          for (let i = 1; i <= K.LESS_KEPT; i++) K.lessBlockers(m, { e: p.e + i, n: p.n }, BUF);
          const c = K.lessBlockers(m, p, BUF);
          return K.LESS_KEPT === 4 && c !== b && same(c.points, b.points) && c.polys.length === 0;
        });
}

// ══ 3. THE BUFFER ARMED ON THE MODEL (keepouts.js armBuffer) ══════════════════════════════════════════════════════════════
{
  check("3. armBuffer: the model with `bufferM` set, on a copy - the model itself has none; asked again it is the same "
        + "object, so what is kept on it is found again; armed already at that buffer it is itself; another buffer is "
        + "another model; and once the model holds another list the kept one is not handed back",
        () => {
          const m = withPiles([20, 48.5]);
          const a = K.armBuffer(m, BUF);
          if (a === m || a.bufferM !== BUF || "bufferM" in m || a.polys !== m.polys || a.points !== m.points) return false;
          if (K.armBuffer(m, BUF) !== a || K.armBuffer(a, BUF) !== a) return false;
          const five = K.armBuffer(m, 5);
          if (five === a || five.bufferM !== 5 || a.bufferM !== BUF) return false;
          const again = K.armBuffer(m, BUF);                         // (one buffer at a time is kept: made afresh, and equal)
          m.points = [...m.points, pile(0, 60)];
          const b = K.armBuffer(m, BUF);
          return again.bufferM === BUF && b !== again && b.points === m.points && b.bufferM === BUF && K.armBuffer(null, BUF) === null;
        });

  // every model a planner derives from the armed one carries the buffer: each is made by a spread
  const derived = once(() => {
    const buoy = { e: 30, n: 120, r: 0, kind: "a mooring buoy", buoy: true, depthM: 8 };
    const base = { ...model([PIER_POLY], [], [buoy]), margin: { polys: [], lines: [], points: [] } };
    const a = K.armBuffer(base, BUF);
    const c = WC.circleKo(a, BUF, STD), e = WC.circleEnds(c, [EN(BERTH), { e: 31, n: 121 }]);
    return { a, c, e, d: P.armDeep(a, 10), bare: WC.circleKo(K.armBuffer({ ...PIER, margin: base.margin }, BUF), BUF, STD) };
  });
  check("3b. ... AND EVERY MODEL A PLANNER DERIVES FROM IT CARRIES THE BUFFER, each a copy: the watch circles' model, "
        + "with a buoy circled and with none (watchcircles.js circleKo), the one with the circle about her end made a "
        + "point again (circleEnds), and the margin layer armed on it (passage.js armDeep)",
        () => { const x = derived();
                return x.c !== x.a && x.c.circleR.size === 1 && x.e !== x.c && x.e.circleR.size === 0 && x.d !== x.a && !!x.d.deep
                    && !x.bare.circleR && [x.c, x.e, x.d, x.bare].every((m) => m.bufferM === BUF); },
        () => { const x = derived();
                return "circleKo " + x.c.bufferM + " (" + (x.c.circleR ? x.c.circleR.size : "no") + " circled), circleEnds " + x.e.bufferM
                       + (x.e === x.c ? " (NOT a copy)" : "") + ", armDeep " + (x.d ? x.d.bufferM : "null") + ", no buoy " + x.bare.bufferM; });
}

// ══ 4. THE SEARCH'S OWN ROUTE KEEPS THE GATE'S LAW ═══════════════════════════════════════════════════════════════════════
// The row of tests/gate_endpoint.js 28h: 14 m north of the berth, piles 6 m apart with one gap of 4 m. No way through it
// at a 3 m buffer; the way out is round its end.
const ROW_PILES = [-26, -20, -14, -8, -2, 2, 8, 14, 20, 26].map((e) => [e, 60]);
const ROW = withPiles(...ROW_PILES);
{
  // (the armed model is made when a check first asks for it, so a tree that lacks armBuffer fails by the check's name)
  const armed = once(() => K.armBuffer(ROW, BUF));
  const out = once(() => ({ calm: R.legPath(BERTH, OFF, F, armed(), BUF), set: R.legPath(BERTH, OFF, F, armed(), STD),
                            bare: R.legPath(BERTH, OFF, F, ROW, STD) }));
  const inn = once(() => ({ calm: R.legPath(OFF, BERTH, F, armed(), BUF), set: R.legPath(OFF, BERTH, F, armed(), STD) }));
  const off = (from, lp) => (lp ? offOf(ROW.points, [from, ...lp]) : -1);
  const law = (from, lp, M) => (lp ? lawOf([from, ...lp].map(EN), featsOf(ROW), M) : { d: -1, kind: "NO ROUTE", at: [], need: M, why: "" });
  check("4. ⚠ THE SEARCH'S OWN ROUTE OUT OF A BERTH KEEPS THE GATE'S LAW: behind a row of piles with no gap a 3 m buffer "
        + "passes, the leg search's route is 3 m or more off every pile in calm water AND at a 19.5 m standoff on the "
        + "armed model (was: at the standoff, a first leg through the row 0.71 m off a pile); the gate lists no leg of "
        + "either, with the buffer its floor at the standoff; and by plain geometry each keeps the law",
        () => off(BERTH, out().calm) >= BUF - TOL && off(BERTH, out().set) >= BUF - TOL
           && same(ask([BERTH, ...out().calm], F, ROW, BUF), []) && same(ask([BERTH, ...out().set], F, ROW, STD, { floor: BUF }), [])
           && law(BERTH, out().calm, BUF) === null && law(BERTH, out().set, STD) === null,
        () => "calm " + off(BERTH, out().calm).toFixed(2) + " m off a pile, " + lawSay(law(BERTH, out().calm, BUF)) + " | at the standoff "
              + off(BERTH, out().set).toFixed(2) + " m, " + lawSay(law(BERTH, out().set, STD)));
  check("4b. ... AND INTO IT: the search's route from open water into that berth, calm and at the standoff, the same",
        () => off(OFF, inn().calm) >= BUF - TOL && off(OFF, inn().set) >= BUF - TOL
           && same(ask([OFF, ...inn().calm], F, ROW, BUF), []) && same(ask([OFF, ...inn().set], F, ROW, STD, { floor: BUF }), [])
           && law(OFF, inn().calm, BUF) === null && law(OFF, inn().set, STD) === null,
        () => "calm " + off(OFF, inn().calm).toFixed(2) + " m off a pile, " + lawSay(law(OFF, inn().calm, BUF)) + " | at the standoff "
              + off(OFF, inn().set).toFixed(2) + " m, " + lawSay(law(OFF, inn().set, STD)));
  check("4c. ... THE ARMED BUFFER IS WHAT MAKES IT SO AT A STANDOFF: on the model with no buffer armed, the search at "
        + "19.5 m keeps the law of a gate at 19.5 m with no floor - her leg out may pass a pile inside the 3 m buffer, "
        + "and the gate at the standoff with no floor lists nothing of it, while the buffer's own gate does",
        () => !!out().bare && off(BERTH, out().bare) < BUF - 0.5 && same(ask([BERTH, ...out().bare], F, ROW, STD), [])
           && ask([BERTH, ...out().bare], F, ROW, BUF).length > 0,
        () => "unarmed, at the standoff: " + off(BERTH, out().bare).toFixed(2) + " m off a pile; the gate with no floor lists "
              + JSON.stringify(ask([BERTH, ...out().bare], F, ROW, STD)) + ", the buffer's gate " + JSON.stringify(ask([BERTH, ...out().bare], F, ROW, BUF)));
}
// ... AND THE LEG IS JUDGED THE WAY SHE SAILS IT. A one-way traffic lane's flow is judged of a leg 30 m long or more
// (keepouts.js FLOW_MIN_LEG_M), by its course. A basin 120 m wide, closed at its west end and open to the east, with
// a berth 1 m off the west wall: at a 35 m margin her first point lies 30 m or more east of her, so her leg out runs
// east and her leg in runs west.
{
  const WIDE_BASIN = model([rect(-60, 40, 400, 46, "a dock / pier"), rect(-60, 166, 400, 172, "a dock / pier"), rect(-66, 40, -60, 172, "a dock / pier")]);
  const laned = (orient) => { const ring = [{ e: -60, n: 46 }, { e: 900, n: 46 }, { e: 900, n: 166 }, { e: -60, n: 166 }];
                              const a = { ring, bb: bbOf(ring), orient, zone: false, name: "a lane" };
                              return K.armBuffer({ ...WIDE_BASIN, flow: { areas: [a], bb: a.bb, released: [] } }, BUF); };
  const IN_BASIN = LL(-59, 106), EAST_OFF = LL(700, 106), M = 35;
  const legs = once(() => {
    const go = (ko) => ({ out: R.legPath(IN_BASIN, EAST_OFF, F, ko, M), inn: R.legPath(EAST_OFF, IN_BASIN, F, ko, M) });
    return { none: go(K.armBuffer(WIDE_BASIN, BUF)), east: go(laned(90)), west: go(laned(270)) };
  });
  const firstM = (lp) => F.distTo(IN_BASIN, lp[0]), lastM = (lp) => F.distTo(lp.length > 1 ? lp[lp.length - 2] : EAST_OFF, IN_BASIN);
  const say = (x) => (x.out ? "out " + firstM(x.out).toFixed(0) + " m" : "no way out") + ", " + (x.inn ? "in " + lastM(x.inn).toFixed(0) + " m" : "no way in");
  check("4d. ⚠ ... AND THE LEG IS JUDGED THE WAY SHE SAILS IT: out of a basin under a one-way lane that runs out of it, "
        + "at a 35 m margin, her first leg is 30 m or more long and runs with the lane - she is routed out, and not in "
        + "against it; with the lane running in, she is routed in and not out; and with no lane, both ways",
        () => !!legs().none.out && !!legs().none.inn && firstM(legs().none.out) >= 30 && lastM(legs().none.inn) >= 30
           && !!legs().east.out && legs().east.inn === null && firstM(legs().east.out) >= 30
           && legs().west.out === null && !!legs().west.inn && lastM(legs().west.inn) >= 30,
        () => "no lane: " + say(legs().none) + " | the lane runs out: " + say(legs().east) + " | the lane runs in: " + say(legs().west));
}

// ══ 5. A BERTH THE SEARCH'S GRID SHUTS IN IS LED OUT ON A FINER ONE ═════════════════════════════════════════════════════════
const lineOf = (e0, n0, e1, n1, kind) => ({ pts: [{ e: e0, n: n0 }, { e: e1, n: n1 }], kind,
                                           bb: { x0: Math.min(e0, e1), y0: Math.min(n0, n1), x1: Math.max(e0, e1), y1: Math.max(n0, n1) } });
// A BENT SLIP. Two finger piers 8.8 m apart, so 2.8 m of water between them is clear at a 3 m buffer; the west one runs
// on to a float across the slip's head, and the way out turns east between that float and the east finger's end, 8.8 m
// again. No straight leg from the berth reaches water clear at the buffer, and the search's grid, 3 m to a cell, has no
// free cell in water 2.8 m wide.
const FINGERS = [rect(-5.4, 46, -4.4, 75.8, "a dock / pier"), rect(4.4, 46, 5.4, 66, "a dock / pier")];
const SLIP = model([PIER_POLY, ...FINGERS], [lineOf(-5.4, 74.8, 40, 74.8, "a float")]);
const EAST = LL(200, 60);
// ... the same slip inside a basin with no way out of it: land all round, 100 m and more off.
const SHUT = [rect(-160, 20, 160, 30, "land"), rect(-160, 190, 160, 200, "land"), rect(-160, 20, -150, 200, "land"), rect(150, 20, 160, 200, "land")];
const SLIP_SHUT = model([...SLIP.polys, ...SHUT], SLIP.lines);
// ... and with a window 4 m wide in the float over the slip: water beyond it is in sight of the berth, and no leg
// through the window keeps the buffer off the float's two ends. The search passes its cells over for the law alone.
const WINDOW_SHUT = model([...SLIP.polys, ...SHUT], [lineOf(-5.4, 74.8, -2, 74.8, "a float"), lineOf(2, 74.8, 40, 74.8, "a float")]);
// A SECOND BENT SLIP 100 m east, opening west, at a pier that runs on: a berth in each.
const TWO_SLIPS = model([PIER_POLY, ...FINGERS, rect(60, 40, 160, 46, "a dock / pier"), rect(104.4, 46, 105.4, 75.8, "a dock / pier"),
                         rect(94.6, 46, 95.6, 66, "a dock / pier")],
                        [lineOf(-5.4, 74.8, 40, 74.8, "a float"), lineOf(60, 74.8, 105.4, 74.8, "a float")]);
const BERTH2 = LL(100, 47), OPEN_BERTH = LL(50, 47);
// A BASIN WITH A NARROW WAY OUT: the east finger and the float, and a wall 40 m west in place of the west finger. The
// basin holds the search's cells and water clear at twice the buffer, and its only way out is the 8.8 m between the
// finger's end and the float. The search takes a cell for her and finds no way; the fine grid finds the gap.
const BASIN_GAP = model([PIER_POLY, FINGERS[1], rect(-41, 46, -40, 75.8, "a dock / pier")], [lineOf(-41, 74.8, 40, 74.8, "a float")]);
// A DEAD-END POOL NEARER HER TARGET THAN THE WAY OUT. A straight slip whose head opens both ways under a float that runs
// on east past the pier's end: west, over the west finger's end, into a pool closed by a wall; east, over the east
// finger's end, into the water between the pier and the float, which is open at its far end. Her target lies west.
const SLIP_PAIR = [rect(-5.4, 46, -4.4, 66, "a dock / pier"), rect(4.4, 46, 5.4, 66, "a dock / pier")];
const WEST_WALL = rect(-41, 46, -40, 75.8, "a dock / pier"), EAST_WALL = rect(40, 46, 41, 75.8, "a dock / pier");
const POOL_FIRST = model([PIER_POLY, ...SLIP_PAIR, WEST_WALL], [lineOf(-41, 74.8, 60, 74.8, "a float")]);
const WEST = LL(-200, 60);
// FIVE WATERS ABOUT ONE SLIP: a pool closed by a wall on each side of it, and over it a window 8.8 m wide in the float,
// with a float running north from 8.2 m beyond the window that parts the water there in two. The fifth is the slip's
// own head under the window, where a few square meters are clear at twice the buffer.
const FOUR = model([PIER_POLY, ...SLIP_PAIR, WEST_WALL, EAST_WALL],
                   [lineOf(-41, 74.8, -4.4, 74.8, "a float"), lineOf(4.4, 74.8, 41, 74.8, "a float"), lineOf(0, 83, 0, 130, "a float")]);
// (which of the five an exit lies in)
const waterOf = (w) => { const q = EN(w.open); return q.n < 74.8 && Math.abs(q.e) < 4.4 ? "head" : (q.n > 74.8 ? "north-" : "") + (q.e < 0 ? "west" : "east"); };
// A LONG STRAIGHT SLIP 6.5 m wide: its fingers are 3.25 m off the berth, so they do not block it, and no water in the
// slip is clear at the buffer and the fine grid's pad. Her first point on that grid lies beyond its mouth, 20 m off.
const LONG_SLIP = model([PIER_POLY, rect(-4.25, 46, -3.25, 66, "a dock / pier"), rect(3.25, 46, 4.25, 66, "a dock / pier")]);
// A CAGE: a picket of piles 5 m apart, 6.5 m off the pier's face, closed to the pier at both ends. No gap a 3 m buffer passes.
const CAGE_PILES = [[-10, 52.5], [-5, 52.5], [0, 52.5], [5, 52.5], [10, 52.5], [-10, 47.5], [10, 47.5]];
const CAGE = withPiles(...CAGE_PILES);
// A BASIN OF PILES with room inside: the same picket 14 m off the pier and 50 m wide. Water clear at twice the buffer
// lies inside it, and no way out. (Closed to the pier, as the cage is, by a pile 1.5 m off its face at each side: the
// pier she lies at is let off its whole length, so water along its face past the last pile would be a way out.)
const POND_PILES = [];
for (let e = -25; e <= 25; e += 5) POND_PILES.push([e, 60]);
for (const n of [55, 50, 47.5]) { POND_PILES.push([-25, n]); POND_PILES.push([25, n]); }
const POND = withPiles(...POND_PILES);
{
  const arm = (ko) => K.armBuffer(ko, BUF);
  const ways = once(() => R.berthLead(BERTH, EAST, F, arm(SLIP), BUF, false));
  const waysIn = once(() => R.berthLead(BERTH, EAST, F, arm(SLIP), BUF, true));
  const chainLaw = (w, toEnd) => { const pts = toEnd ? [w.open, ...back(w.pts.slice(0, -1)), BERTH] : [BERTH, ...w.pts];
                                   return lawOf(pts.map(EN), featsOf(SLIP), BUF); };
  const far = once(() => R.berthLead(BERTH, OFF, F, arm(LONG_SLIP), BUF, false));
  const nearestFirst = (ws, to) => ws.every((w, i) => i === 0 || F.distTo(ws[i - 1].open, to) <= F.distTo(w.open, to) + TOL);
  check("5. berthLead: out of a bent slip 2.8 m wide at the buffer, ways are found on the fine grid - each one's last point "
        + "in water clear at TWICE the buffer, east of the slip, and the berth, its points and that exit keep the law by "
        + "plain geometry; one for each open water within reach, the nearest her target first - two here, the water "
        + "between the pier and the float, and the water north of the float round its end; into the berth (`toEnd`) "
        + "the same ways; out of a long straight slip her first point is found 20 m off, beyond its mouth; and out of a "
        + "cage of piles with no gap there is none (null)",
        () => Array.isArray(ways()) && same(ways().map(waterOf), ["east", "north-east"]) && nearestFirst(ways(), EAST)
           && ways().every((w) => !blocked(EN(w.open), SLIP, 2 * BUF - TOL) && EN(w.open).e > 5.4 && F.distTo(w.pts[w.pts.length - 1], w.open) < 1e-6
                                  && chainLaw(w, false) === null)
           && Array.isArray(waysIn()) && waysIn().length === ways().length && waysIn().every((w) => chainLaw(w, true) === null)
           && waysIn().every((w, i) => F.distTo(w.open, ways()[i].open) < 1e-6)
           && !blocked(EN(BERTH), model(LONG_SLIP.polys.slice(1)), BUF) && Array.isArray(far()) && far().length >= 1
           && F.distTo(BERTH, far()[0].pts[0]) >= 19.5 && lawOf([BERTH, ...far()[0].pts].map(EN), featsOf(LONG_SLIP), BUF) === null
           && R.berthLead(BERTH, OFF, F, arm(CAGE), BUF, false) === null && R.berthLead(BERTH, OFF, F, arm(CAGE), BUF, true) === null,
        () => (ways() ? ways().length + " way(s) out: " + ways().map((w) => routeSay(w.pts) + " - " + lawSay(chainLaw(w, false))).join(" || ") : "NONE")
              + " | in: " + (waysIn() ? waysIn().map((w) => lawSay(chainLaw(w, true))).join(", ") : "NONE")
              + " | the long slip: " + (far() ? routeSay(far()[0].pts) : "NONE")
              + " | the cage: " + JSON.stringify(R.berthLead(BERTH, OFF, F, arm(CAGE), BUF, false)));

  check("5b. ... ITS GRID: a sixth of the buffer to a cell and never under half a meter; it reaches 15 buffers from the "
        + "berth, 30 m at least and 90 m at most; her first point is looked for within 10 buffers, 15 m at least; 3 ways "
        + "out at most are handed back; and a lead tried last has 3 s of its own",
        () => R.LEAD_CELL_MIN_M === 0.5 && R.leadCellM(3) === 0.5 && R.leadCellM(1) === 0.5 && Math.abs(R.leadCellM(8) - 8 / 6) < 1e-12
           && R.leadReachM(1) === 30 && R.leadReachM(3) === 45 && R.leadReachM(8) === 90 && R.leadSeedM(1) === 15 && R.leadSeedM(3) === 30
           && R.leadSeedM(8) === 80 && R.leadSeedM(20) === 90 && R.LEAD_EXITS === 3 && R.LEAD_LATE_MS === 3000,
        () => [R.LEAD_CELL_MIN_M, R.leadCellM(3), R.leadCellM(8), R.leadReachM(1), R.leadReachM(3), R.leadReachM(8), R.leadSeedM(1), R.leadSeedM(3),
               R.leadSeedM(8), R.leadSeedM(20), R.LEAD_EXITS, R.LEAD_LATE_MS].join(", "));

  // (a leg search on the armed model, and what it said: {lp, t})
  const leg = (ko, A, B, opts) => once(() => { const t = {}; return { lp: R.legPath(A, B, F, arm(ko), BUF, { tell: t, ...(opts || {}) }), t }; });
  // ONE WHOSE BUDGET IS SPENT BEFORE IT STARTS IS ASKED WITH THE CLOCK STANDING STILL: the lead then has the window it is given
  // (LEAD_LATE_MS) however busy this PC is. Two suites beside this one used the window up, and a way that is there was not found.
  const legSpent = (ko, A, B) => once(() => { const real = Date.now, t0 = real(); Date.now = () => t0;
    try { return leg(ko, A, B, { budgetMs: -1 })(); } finally { Date.now = real; } });
  const lawOn = (ko, A, x) => (x.lp ? lawOf([A, ...x.lp].map(EN), featsOf(ko), BUF) : { d: -1, kind: "NO ROUTE", at: [], need: BUF, why: "" });
  const legSay = (ko, A, x) => (x.lp ? x.lp.length + " points, " + lawSay(lawOn(ko, A, x)) : "NO ROUTE") + ", lead " + JSON.stringify(x.t.lead)
                               + ", wider searches " + (x.t.wide ? x.t.wide.length : 0);
  const slipOut = leg(SLIP, BERTH, EAST), slipIn = leg(SLIP, EAST, BERTH);
  check("5c. ⚠ THE LEG SEARCH LEADS HER OUT OF THE SLIP, AND INTO IT, AT ONCE: no cell was taken for her, so the lead is "
        + "tried before any wider region is searched (`tell.wide` has none). It finds the route, says the lead made it "
        + "(`tell.lead`: the start led, one exit of the two searched on from, found by the quick search from it; into the "
        + "berth, the goal), and the route keeps "
        + "the law by plain geometry: 3 m or more off both fingers and the float (was: no route either way - the "
        + "search's grid has no cell in water 2.8 m wide)",
        () => !!slipOut().lp && lawOn(SLIP, BERTH, slipOut()) === null && same(ask([BERTH, ...slipOut().lp], F, SLIP, BUF), [])
           && same(slipOut().t.lead, { end: "start", exits: 2, tried: 1, found: true, quick: true }) && slipOut().t.wide === undefined
           && !!slipIn().lp && lawOn(SLIP, EAST, slipIn()) === null && same(ask([EAST, ...slipIn().lp], F, SLIP, BUF), [])
           && same(slipIn().t.lead, { end: "goal", exits: 2, tried: 1, found: true, quick: true }) && slipIn().t.wide === undefined,
        () => "out: " + legSay(SLIP, BERTH, slipOut()) + " | in: " + legSay(SLIP, EAST, slipIn()));

  // water the ladder has searched from is not searched from again
  const pond = leg(POND, BERTH, OFF), shut = leg(SLIP_SHUT, BERTH, EAST), cage = leg(CAGE, BERTH, OFF), win = leg(WINDOW_SHUT, BERTH, EAST);
  check("5d. ⚠ THE LEAD DOES NOT SEARCH AGAIN FROM WATER THE LADDER HAS SEARCHED FROM: in a basin of piles with room "
        + "inside and no way out, the search took a cell for her, so the exit the fine grid finds inside the basin is "
        + "passed over - none searched on from; out of the bent slip into a basin of land with no way out, no cell was "
        + "taken for her, ONE exit is searched on from, and the other, which the search's own grid joins to it round the "
        + "float's end, is passed over; and out of the cage there is no exit at all. Each leg is refused. A WAY OUT OF HER OWN WATER FOUND COUNTS AS A POINT "
        + "TAKEN FOR HER: behind the float with a window, where the search passed its cells over for the law alone, the "
        + "lead finds her exits, and the leg's report says a point was taken (the buffer is not why it is refused)",
        () => pond().lp === null && same(pond().t.lead, { end: "start", exits: 1, tried: 0, found: false }) && pond().t.law.startTaken === true
           && shut().lp === null && same(shut().t.lead, { end: "start", exits: 2, tried: 1, found: false })
           && cage().lp === null && same(cage().t.lead, { end: "start", exits: 0, tried: 0, found: false })
           && cage().t.law.start === true && !cage().t.law.startTaken
           && win().lp === null && win().t.lead.exits === 2 && win().t.lead.tried === 1 && win().t.law.start === true && win().t.law.startTaken === true,
        () => "the basin of piles: " + (pond().lp ? "A ROUTE" : "refused") + ", lead " + JSON.stringify(pond().t.lead) + ", law " + JSON.stringify(pond().t.law)
              + " | the slip, shut in: " + (shut().lp ? "A ROUTE" : "refused") + ", lead " + JSON.stringify(shut().t.lead)
              + " | the cage: " + (cage().lp ? "A ROUTE" : "refused") + ", lead " + JSON.stringify(cage().t.lead) + ", law " + JSON.stringify(cage().t.law)
              + " | behind the window: " + (win().lp ? "A ROUTE" : "refused") + ", lead " + JSON.stringify(win().t.lead) + ", law " + JSON.stringify(win().t.law));

  check("5e. ... AND NOT WHERE IT IS NOT ASKED FOR: a leg between two points clear at the buffer says nothing of a lead; "
        + "`opts.quick` (the marks' legs) never leads - out of the slip, and out of the basin with a narrow way out, it "
        + "finds nothing and says no lead was tried",
        () => { const a = leg(ROW, LL(-100, 100), LL(100, 100))(), q = leg(SLIP, BERTH, EAST, { quick: true })(), b = leg(BASIN_GAP, BERTH, EAST, { quick: true })();
                return !!a.lp && a.t.lead === undefined && q.lp === null && q.t.lead === undefined && b.lp === null && b.t.lead === undefined; });

  // both ends shut in, and the end that is led
  const across = leg(TWO_SLIPS, BERTH, BERTH2), acrossBack = leg(TWO_SLIPS, BERTH2, BERTH), intoSlip = leg(TWO_SLIPS, OPEN_BERTH, BERTH);
  check("5f. ⚠ BOTH ENDS SHUT IN ARE BOTH LED, AND THE END LED IS THE ONE THAT IS SHUT IN: from a berth in one bent slip to "
        + "a berth in another 100 m along the pier, and back, the route is found and keeps the law at both ends (the "
        + "start is led, and the search from its exit leads the goal: the whole ladder's search, for the quick search "
        + "leads nothing). From a berth at the open face of the pier, which the search takes a cell for, into the slip, "
        + "the GOAL is led, by the quick search",
        () => !!across().lp && lawOn(TWO_SLIPS, BERTH, across()) === null && same(across().t.lead, { end: "start", exits: 2, tried: 1, found: true, quick: false })
           && !!acrossBack().lp && lawOn(TWO_SLIPS, BERTH2, acrossBack()) === null
           && same(acrossBack().t.lead, { end: "start", exits: 2, tried: 1, found: true, quick: false })
           && blocked(EN(OPEN_BERTH), TWO_SLIPS, BUF) && !!intoSlip().lp && lawOn(TWO_SLIPS, OPEN_BERTH, intoSlip()) === null
           && same(intoSlip().t.lead, { end: "goal", exits: 2, tried: 1, found: true, quick: true }),
        () => "slip to slip: " + legSay(TWO_SLIPS, BERTH, across()) + " | back: " + legSay(TWO_SLIPS, BERTH2, acrossBack())
              + " | from the open face into the slip: " + legSay(TWO_SLIPS, OPEN_BERTH, intoSlip()));

  // the lead tried last of all, and its own clock
  const gapOut = leg(BASIN_GAP, BERTH, EAST), gapRegions = leg(BASIN_GAP, BERTH, EAST, { regions: true });
  const gapInSpent = legSpent(BASIN_GAP, EAST, BERTH), gapOutSpent = legSpent(BASIN_GAP, BERTH, EAST);
  check("5g. ⚠ WHERE A CELL WAS TAKEN FOR HER, THE LEAD IS TRIED LAST OF ALL, ON A CLOCK OF ITS OWN: out of a basin that "
        + "holds the search's cells, whose only way out is 8.8 m wide, the wider regions are searched first (`tell.wide`) "
        + "and find nothing, and the lead then finds the way through the gap - of its three waters the basin's own "
        + "passed over, and one beyond it searched on from. Under `opts.regions` (the watch circles' search) the same. And with the leg's "
        + "own budget spent before the lead is reached, out of the basin and into it, the lead still finds the way",
        () => [[gapOut(), BERTH, "start"], [gapRegions(), BERTH, "start"], [gapOutSpent(), BERTH, "start"], [gapInSpent(), EAST, "goal"]]
                .every(([x, A, end]) => !!x.lp && lawOn(BASIN_GAP, A, x) === null && same(x.t.lead, { end, exits: 3, tried: 1, found: true, quick: true }))
           && gapOut().t.wide.length >= 2 && gapOut().t.wide.every((w) => !w.found) && gapOut().t.law.startTaken === true
           && gapRegions().t.wide.length === 2,
        () => "out: " + legSay(BASIN_GAP, BERTH, gapOut()) + " | regions: " + legSay(BASIN_GAP, BERTH, gapRegions())
              + " | out, the budget spent: " + legSay(BASIN_GAP, BERTH, gapOutSpent()) + " | in, the budget spent: " + legSay(BASIN_GAP, EAST, gapInSpent()));

  // one exit for each open water, and no more of them than LEAD_EXITS
  const lead = (ko, to) => once(() => R.berthLead(BERTH, to, F, arm(ko), BUF, false));
  const poolW = lead(POOL_FIRST, WEST), poolE = lead(POOL_FIRST, EAST), fourE = lead(FOUR, EAST), fourW = lead(FOUR, WEST);
  const lawful = (ko, ws) => ws.every((w) => lawOf([BERTH, ...w.pts].map(EN), featsOf(ko), BUF) === null);
  check("5h. ⚠ ONE EXIT FOR EACH OPEN WATER, NOT THE NEAREST EXITS: where the slip's head opens west into a pool with no "
        + "way on and east into the water that has one, a way into each is handed back, the pool's first for a target "
        + "to the west and the other first for one to the east (by distance alone, the three nearest a target to the "
        + "west all lie in the pool). AND NO MORE THAN LEAD_EXITS: with five waters about the slip three are handed "
        + "back, the three nearest her target. Every way keeps the law by plain geometry",
        () => Array.isArray(poolW()) && same(poolW().map(waterOf), ["west", "east"]) && same(poolE().map(waterOf), ["east", "west"])
           && lawful(POOL_FIRST, poolW()) && lawful(POOL_FIRST, poolE())
           && R.LEAD_EXITS === 3 && same(fourE().map(waterOf), ["north-east", "east", "head"])
           && same(fourW().map(waterOf), ["north-west", "west", "head"]) && lawful(FOUR, fourE()) && lawful(FOUR, fourW()),
        () => "the pool, a target west: " + JSON.stringify(poolW() && poolW().map(waterOf)) + ", east: " + JSON.stringify(poolE() && poolE().map(waterOf))
              + " | five waters, a target east: " + JSON.stringify(fourE() && fourE().map(waterOf)) + ", west: " + JSON.stringify(fourW() && fourW().map(waterOf))
              + " (exits at " + (fourE() ? fourE().map((w) => routeSay([w.open])).join(" ") : "-") + ")");

  const poolOut = leg(POOL_FIRST, BERTH, WEST), poolIn = leg(POOL_FIRST, WEST, BERTH), poolInSpent = legSpent(POOL_FIRST, WEST, BERTH);
  check("5i. ⚠ AND EACH EXIT IS SEARCHED ON FROM BY THE QUICK SEARCH BEFORE ANY BY THE WHOLE LADDER: out of that slip to a "
        + "target west, and in from it, the pool's exit is asked first and has no way on, and the route is found "
        + "through the other water by the quick search from its exit - both exits taken, the law kept. A whole "
        + "ladder into the pool from open water spends the leg's budget, and the other exit was never asked. With the "
        + "leg's budget spent before the lead is reached, the same",
        () => [[poolOut(), BERTH, "start"], [poolIn(), WEST, "goal"], [poolInSpent(), WEST, "goal"]]
                .every(([x, A, end]) => !!x.lp && lawOn(POOL_FIRST, A, x) === null && same(x.t.lead, { end, exits: 2, tried: 2, found: true, quick: true })),
        () => "out: " + legSay(POOL_FIRST, BERTH, poolOut()) + " | in: " + legSay(POOL_FIRST, WEST, poolIn())
              + " | in, the budget spent: " + legSay(POOL_FIRST, WEST, poolInSpent()));

  // A slip between two finger piers 8.7 m apart, with three piles about it. The first search passes every cell near her
  // over for the law and takes none; a search from her berth to either of the lead's exits, on a grid of its own, takes
  // one and joins the two. (Found by trying made-up slips: the numbers are as they were found.)
  const NARROW = model([PIER_POLY, rect(-7.7, 46, -6.7, 70.29, "a dock / pier"), rect(1, 46, 2, 79.31, "a dock / pier")], [],
                       [[17.61, 77.64], [-3.85, 88.58], [-11.29, 63.6]].map(([e, n]) => pile(e, n)));
  const IN_NARROW = LL(-4.33, 48.63), NW_OFF = LL(-90.6, 320);
  const narrow = leg(NARROW, IN_NARROW, NW_OFF);
  const narrowJoined = once(() => R.berthLead(IN_NARROW, NW_OFF, F, arm(NARROW), BUF, false)
                                   .map((w) => R.routeAround(IN_NARROW, w.open, F, arm(NARROW), BUF) !== null));
  check("5j. ⚠ AN EXIT IS PASSED OVER FOR HER OWN WATER ONLY WHERE A SEARCH WAS MADE FROM THAT WATER: in a slip where the "
        + "first search took no first point for her, the lead is tried at once and its exit is searched on from, though "
        + "a search from her berth to that exit, on a grid of its own, joins the two. No search had been made from that "
        + "water. One exit is taken, the quick search finds the way from it, and the law is kept",
        () => same(narrowJoined(), [true, true]) && !!narrow().lp && lawOn(NARROW, IN_NARROW, narrow()) === null
           && same(narrow().t.lead, { end: "start", exits: 2, tried: 1, found: true, quick: true }),
        () => legSay(NARROW, IN_NARROW, narrow()) + " | her berth joined to each exit by a search of its own: " + JSON.stringify(narrowJoined()));

  // The lead's clock, read off a clock of the suite's own that runs 20 s at every reading: it is past the lead's time
  // by the first look the lead takes at it, whatever was read before.
  const clocked = once(() => {
    const real = Date.now;
    let fake = real();
    Date.now = () => (fake += 20000);
    try { const t = {}; return { lp: R.legPath(BERTH, EAST, F, arm(SLIP), BUF, { tell: t }), t }; }
    finally { Date.now = real; }
  });
  check("5k. ... AND THE LEAD KEEPS TO ITS CLOCK: with a clock that runs 20 s at every reading, out of the bent slip the "
        + "lead is reached and says its exit, no exit is searched on from, and the leg is refused - where with the real "
        + "clock the same leg is routed by the lead (5c)",
        () => clocked().lp === null && !!clocked().t.lead && clocked().t.lead.end === "start" && clocked().t.lead.tried >= 1
           && clocked().t.lead.found === false && !!slipOut().lp && slipOut().t.lead.found === true,
        () => (clocked().lp ? "ROUTED, " + clocked().lp.length + " points" : "refused") + ", lead " + JSON.stringify(clocked().t.lead)
              + " | the real clock: " + legSay(SLIP, BERTH, slipOut()));
}

// ══ 6. A BERTH WITH NO WAY OUT THAT KEEPS THE LAW IS REFUSED, AND THE REFUSAL SAYS WHY ══════════════════════════════════════
{
  const SHE = "she lies inside your 3.0 m buffer, and no leg out of that water was found that keeps the buffer";
  const go = once(() => ({ calm: planned(CAGE, () => P.planNogoRoute(BERTH, OFF, { ko: CAGE })),
                           set: planned(CAGE, () => P.planNogoRoute(BERTH, OFF, { ko: CAGE, standoffM: STD })),
                           pond: planned(POND, () => P.planNogoRoute(BERTH, OFF, { ko: POND })),
                           win: planned(WINDOW_SHUT, () => P.planNogoRoute(BERTH, EAST, { ko: WINDOW_SHUT })),
                           slip: planned(SLIP, () => P.planNogoRoute(BERTH, EAST, { ko: SLIP })),
                           slipSet: planned(SLIP, () => P.planNogoRoute(BERTH, EAST, { ko: SLIP, standoffM: STD })) }));
  const slipLaw = (r) => lawOf([BERTH, ...r.route].map(EN), featsOf(SLIP), BUF);
  check("6. ⚠ A GO-TO OUT OF A CAGE OF PILES IS REFUSED, in calm water and in a set (was: a route between two piles 5 m "
        + "apart, 2.5 m off each with a 3 m buffer set), and the refusal says the buffer is why: '...; " + SHE + "'. Out "
        + "of the basin of piles with room inside, and from behind the float with a window, it is refused with no such "
        + "clause (a first point was found for her); and out of the bent slip she is routed, 3 m or more off everything "
        + "but the pier she lies at - nothing said in calm water, and in a set found at the buffer, inside the standoff, "
        + "with no leg unclear",
        () => !!go().calm.error && go().calm.error.endsWith("; " + SHE) && /^no clear route to the target — /.test(go().calm.error)
           && !go().calm.route && go().calm.reason && go().calm.reason.mode === "boxed"
           && !!go().set.error && go().set.error.endsWith("; " + SHE)
           && !!go().pond.error && !/inside your/.test(go().pond.error) && /no way round it was found$/.test(go().pond.error)
           && !!go().win.error && !/inside your/.test(go().win.error)
           && !go().slip.error && slipLaw(go().slip) === null && go().slip.insideStandoff === false && go().slip.unclear === 0
           && !go().slipSet.error && slipLaw(go().slipSet) === null && go().slipSet.insideStandoff === true && go().slipSet.unclear === 0,
        () => "the cage, calm: " + (go().calm.error || "ROUTED " + offOf(CAGE.points, [BERTH, ...go().calm.route]).toFixed(2) + " m off a pile")
              + " | in a set: " + (go().set.error || "ROUTED " + offOf(CAGE.points, [BERTH, ...go().set.route]).toFixed(2) + " m off a pile")
              + " | the basin: " + (go().pond.error || "ROUTED") + " | behind the window: " + (go().win.error || "ROUTED") + " | the slip: "
              + (go().slip.error || lawSay(slipLaw(go().slip))) + " | the slip, in a set: "
              + (go().slipSet.error || lawSay(slipLaw(go().slipSet)) + ", inside " + go().slipSet.insideStandoff + ", unclear " + go().slipSet.unclear));

  // a plan's legs: the start, and a waypoint
  const CAGE2_PILES = CAGE_PILES.map(([e, n]) => [e + 40, n]);
  const TWO = withPiles(...CAGE_PILES, ...CAGE2_PILES);
  const plan = once(() => ({ out: planned(CAGE, () => P.routePlan(BERTH, [OFF], true, BUF)),
                             inn: planned(CAGE, () => P.routePlan(OFF, [BERTH], true, BUF)),
                             both: planned(TWO, () => P.routePlan(BERTH, [LL(40, 47)], true, BUF)),
                             later: planned(CAGE, () => P.routePlan(LL(100, 320), [OFF, BERTH], true, STD)),
                             first: planned(TWO, () => P.routePlan(BERTH, [OFF, LL(40, 47)], true, BUF)),
                             // (a later leg with both its ends shut in, the leg before it found: a search of the
                             //  suite's own stands in, which finds the first leg and says that of the second)
                             pair: planned(ROW, () => P.routePlan(LL(100, 320), [OFF, LL(0, 200)], true, BUF, null, { search: (a, b, ref, ko, m, o) => {
                               if (b.lat === OFF.lat && b.lon === OFF.lon) return [{ lat: b.lat, lon: b.lon }];
                               o.tell.law = { start: true, goal: true };
                               return null; } })),
                             // (in a set, out of the basin of piles with room inside: the search at the standoff
                             //  finds no first point for her, and the search at the buffer does, and no way on)
                             pondSet: planned(POND, () => P.routePlan(BERTH, [OFF], true, STD)),
                             open: planned(ROW, () => P.routePlan(BERTH, [OFF], true, STD)) }));
  const IN = "a waypoint lies inside your 3.0 m buffer, and no leg in to it was found that keeps the buffer";
  check("6b. ... AND A PLAN SAYS IT OF THE FIRST LEG IT COULD NOT ROUTE (routePlan's `shutIn`): a transit out of the cage is "
        + "not routable, and says 'the start lies inside your 3.0 m buffer, ...'; into it, '" + IN + "'; from it to a "
        + "berth in a second cage, 'the start and a waypoint both lie inside ...'; a later leg into it says the waypoint, "
        + "in a set too; a plan with two such legs says it of the first; a later leg whose two ends are both shut in says "
        + "'two waypoints both lie inside ...'; a plan in a set reads the search at the BUFFER, the last one made (out of "
        + "the basin of piles with room inside it says nothing, though the search at the standoff found her no first "
        + "point); and a plan with every leg routed says nothing (null)",
        () => plan().out.unroutable.length === 1 && plan().out.shutIn === "the start" + SHE.slice(3)
           && plan().inn.unroutable.length === 1 && plan().inn.shutIn === IN
           && plan().both.unroutable.length === 1
           && plan().both.shutIn === "the start and a waypoint both lie inside your 3.0 m buffer, and no leg out or in was found that keeps the buffer"
           && plan().later.unroutable.length === 1 && plan().later.shutIn === IN
           && plan().first.unroutable.length === 2 && plan().first.shutIn === "the start" + SHE.slice(3)
           && plan().pair.unroutable.length === 1
           && plan().pair.shutIn === "two waypoints both lie inside your 3.0 m buffer, and no leg out or in was found that keeps the buffer"
           && plan().pondSet.unroutable.length === 1 && plan().pondSet.shutIn === null
           && plan().open.unroutable.length === 0 && plan().open.shutIn === null,
        () => "out: " + JSON.stringify(plan().out.shutIn) + " | in: " + JSON.stringify(plan().inn.shutIn) + " | both: " + JSON.stringify(plan().both.shutIn)
              + " | a later leg: " + JSON.stringify(plan().later.shutIn) + " | two legs: " + JSON.stringify(plan().first.shutIn)
              + " | both ends of a later leg: " + JSON.stringify(plan().pair.shutIn)
              + " | the basin, in a set: " + JSON.stringify(plan().pondSet.shutIn)
              + " | routed: " + JSON.stringify(plan().open.shutIn));

  // the page: the two banners, and the two refusals of a passage's section
  const fnSrc = (name) => { const i = H.indexOf("function " + name + "("); if (i < 0) throw new Error("the page has no " + name);
    let d = 0, j = H.indexOf("{", i); for (let k = j; k < H.length; k++) { if (H[k] === "{") d++; else if (H[k] === "}") { d--; if (!d) return H.slice(i, k + 1); } } throw new Error(name + " has no end"); };
  check("6c. ... AND THE PAGE SAYS IT: planShutIn makes it a sentence after the banner's own ('' where the plan has "
        + "none); a Transit not started and an Upload blocked for a leg with no route both end with it, and a passage "
        + "section refused for such a leg carries it after a semicolon, in both places one is planned",
        () => { const planShutIn = new Function(fnSrc("planShutIn") + "; return planShutIn;")();
                return planShutIn({ shutIn: "the start" + SHE.slice(3) }) === " The start" + SHE.slice(3) + "."
                    && planShutIn({ shutIn: null }) === "" && planShutIn(null) === "" && planShutIn({}) === ""
                    && /NOT started\. Edit the line\."\s*\+ planShutIn\(plan\)\);/.test(H)
                    && /\+ planLegLevelsSay\(plan, lk\) \+ planShutIn\(plan\)\);/.test(H)
                    && (H.match(/"no route clear of the chart's keep-outs on " \+ pl(an)?\.unroutable\.length \+ " leg\(s\)"\s*\+ \(pl(an)?\.shutIn \? "; " \+ pl(an)?\.shutIn : ""\)/g) || []).length === 2; });
}

// ══ 7. MADE-UP BERTHS: NO ROUTE BREAKS THE LAW, AND NO REFUSED BERTH HAD A WAY ══════════════════════════════════════════════
{
  let s = 1;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const BIG = [{ e: -80, n: 40 }, { e: 80, n: 40 }, { e: 80, n: 46 }, { e: -80, n: 46 }];
  const world = () => {
    const berth = { e: -40 + rnd() * 80, n: 46.3 + rnd() * 2.4 };
    const polys = [{ ring: BIG, bb: bbOf(BIG), kind: "a dock / pier" }], lines = [], points = [];
    for (let k = 0, np = Math.floor(rnd() * 9); k < np; k++) {
      const q = pile(berth.e - 30 + rnd() * 60, 46.4 + rnd() * rnd() * 40);
      if (Math.hypot(q.e - berth.e, q.n - berth.n) >= 0.5) points.push(q);
    }
    if (rnd() < 0.4) {                                   // a finger pier, a feature of its own
      const side = rnd() < 0.5 ? -1 : 1, off = 1.5 + rnd() * 8, len = 6 + rnd() * 14, x0 = side > 0 ? berth.e + off : berth.e - off - 1;
      polys.push(rect(x0, 46, x0 + 1, 46 + len, "a dock / pier"));
    }
    if (rnd() < 0.3) {                                   // a float drawn as a line
      const n0 = 49 + rnd() * 8, a = berth.e - 20 + rnd() * 30, len = 5 + rnd() * 20;
      const f = { pts: [{ e: a, n: n0 }, { e: a + len, n: n0 }], bb: { x0: a, y0: n0, x1: a + len, y1: n0 }, kind: "a float" };
      if (dFeat(berth, f) >= 0.5) lines.push(f);
    }
    if (rnd() < 0.12) {                                  // a picket round the berth, closed to the pier or nearly
      const gap = 4 + rnd() * 4, out = 50 + rnd() * 10, half = 8 + rnd() * 18;
      for (let e = berth.e - half; e <= berth.e + half + 1e-9; e += gap) points.push(pile(e, out));
      for (let y = out - gap; y > 46.5; y -= gap) { points.push(pile(berth.e - half, y)); points.push(pile(berth.e + half, y)); }
    }
    return { berth, ko: model(polys, lines, points), goal: { e: -150 + rnd() * 300, n: 320 } };
  };
  // is there a way out at all? A grid of 0.5 m and plain geometry: a cell is open where it is clear at the buffer and
  // 0.36 m more and joined to open water; the berth has a way where the straight leg to an open cell keeps the law.
  const segX = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q.e - p.e) * (r.n - p.n) - (q.n - p.n) * (r.e - p.e));
                                 return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
  const wayExists = (W) => {
    const feats = featsOf(W.ko), edges = [];
    for (const f of feats) { if (f.ring) for (let i = 0; i < f.ring.length; i++) edges.push([f.ring[i], f.ring[(i + 1) % f.ring.length]]);
                             else if (f.pts) for (let i = 1; i < f.pts.length; i++) edges.push([f.pts[i - 1], f.pts[i]]); }
    const G = 0.5, x0 = W.berth.e - 75, y0 = 46, NX = 300, NY = 150, PAD = BUF + 0.36;
    const free = new Uint8Array(NX * NY), open = new Uint8Array(NX * NY), q = [];
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
      const p = { e: x0 + x * G, n: y0 + y * G }; let m = Infinity;
      for (const f of feats) { m = Math.min(m, dFeat(p, f)); if (m < PAD) break; }
      if (m >= PAD) free[y * NX + x] = 1;
    }
    for (let x = 0; x < NX; x++) if (free[(NY - 1) * NX + x]) { open[(NY - 1) * NX + x] = 1; q.push((NY - 1) * NX + x); }
    while (q.length) { const i = q.pop(), x = i % NX, y = (i / NX) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= NX || Y >= NY) continue; const j = Y * NX + X;
        if (free[j] && !open[j]) { open[j] = 1; q.push(j); } } }
    const E = W.berth; let cE = Infinity; for (const f of feats) cE = Math.min(cE, dFeat(E, f));
    const r = Math.max(0.05, Math.min(BUF, cE) - BUF / 4), own = feats.map((f) => dFeat(E, f) < BUF);
    const lawful = (c) => {
      for (const [a, b] of edges) if (segX(E, c, a, b)) return false;
      const n = Math.max(1, Math.ceil(Math.hypot(c.e - E.e, c.n - E.n) / 0.1));
      let out = false;
      for (let k = 0; k <= n; k++) {
        const p = { e: E.e + (c.e - E.e) * k / n, n: E.n + (c.n - E.n) * k / n }; let m = Infinity;
        for (let i = 0; i < feats.length; i++) { const d = dFeat(p, feats[i]); m = Math.min(m, d); if (d < (own[i] && !out ? r : BUF) - 1e-9) return false; }
        if (m >= BUF) out = true;
      }
      return true;
    };
    const cand = [];
    for (let i = 0; i < NX * NY; i++) if (open[i]) { const e = x0 + (i % NX) * G, n = y0 + ((i / NX) | 0) * G, d = Math.hypot(e - E.e, n - E.n); if (d <= 60) cand.push([d, e, n]); }
    cand.sort((a, b) => a[0] - b[0]);
    return cand.some(([, e, n]) => lawful({ e, n }));
  };
  const N = 100, tally = { routed: 0, said: 0, refused: 0, named: 0, searched: 0 }, broke = [], hadWay = [];
  const kinds = { calm: 0, set: 0, into: 0, counted: 0, quiet: 0 };
  for (let w = 0; w < N; w++) {
    const W = world(), A = LL(W.berth.e, W.berth.n), B = LL(W.goal.e, W.goal.n), feats = featsOf(W.ko);
    let way;
    const exists = () => (way === undefined ? (way = wayExists(W)) : way);
    for (const std of [0, STD]) {
      const r = planned(W.ko, () => P.planNogoRoute(A, B, std ? { ko: W.ko, standoffM: std } : { ko: W.ko }));
      if (r.error) {
        tally.refused++;
        if (/inside your/.test(r.error)) tally.named++;
        if (!std && exists()) hadWay.push({ w, berth: [+W.berth.e.toFixed(1), +W.berth.n.toFixed(1)] });
      } else {
        tally.routed++;
        if (r.insideStandoff || r.unclear > 0) tally.said++;
        const bad = lawOf([A, ...r.route].map(EN), feats, std && !r.insideStandoff ? std : BUF);
        if (bad) { broke.push({ w, std, ...bad }); kinds[std ? "set" : "calm"]++; if (!(r.unclear > 0)) kinds.quiet++; }
        if (!std && r.unclear > 0) { broke.push({ w, std, why: "the plan counts a leg the gate does not pass", d: r.unclear }); kinds.counted++; }
      }
    }
    // the search itself, into the berth, on the armed model
    for (const M of [BUF, STD]) {
      const lp = R.legPath(B, A, F, K.armBuffer(W.ko, BUF), M);
      if (!lp) continue;
      tally.searched++;
      const bad = lawOf([B, ...lp].map(EN), feats, M);
      if (bad) { broke.push({ w, std: M, into: true, ...bad }); kinds.into++; }
    }
  }
  check("7. ⚠ " + N + " MADE-UP BERTHS 0.3 to 2.7 m off a pier, among piles, finger piers, floats and now and then a picket: "
        + "a Go-To out of each in calm water and in a 19.5 m standoff, and the search into each - NO ROUTE BREAKS THE "
        + "LAW, by plain geometry (was: 16 of the Go-Tos in calm water and 44 of those in a set, 14 of the 60 with "
        + "nothing said, and 63 of the searches in; and none refused); in calm water no plan counts a leg the gate does "
        + "not pass; and NO BERTH REFUSED IN CALM WATER HAD A WAY on a grid of half a meter",
        () => broke.length === 0 && hadWay.length === 0 && tally.routed > 160 && tally.refused >= 4 && tally.named >= 2 && tally.searched > 160,
        () => tally.routed + " Go-Tos routed (" + tally.said + " said inside the standoff), " + tally.refused + " refused (" + tally.named
              + " naming the buffer), " + tally.searched + " searches in | " + broke.length + " break the law (calm " + kinds.calm + ", in a set " + kinds.set + ", "
              + kinds.quiet + " of those with nothing said; the search in " + kinds.into + "; counted in calm water " + kinds.counted + ")"
              + (broke.length ? ": " + JSON.stringify(broke[0]) : "")
              + " | " + hadWay.length + " refused with a way" + (hadWay.length ? ": " + JSON.stringify(hadWay[0]) : ""));
}

// ══ 8. A CHARTED HARBOR ═══════════════════════════════════════════════════════════════════════════════════════════════════
// The fixture of tests/enc_awareness.js: the Piscataqua at the Memorial Bridge, as its chart was read. A berth is a point
// 0.2, 0.4 or 0.7 of the buffer off a charted dock, in water. Each route is sampled every 0.25 m and asked, feature by
// feature (keepouts.js featureClearanceM): is it inside the buffer of anything that blocks neither the berth nor the target?
{
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "memorial_bridge.json"), "utf8"));
  const box = fx.bbox, FLOOR = 1.02;
  const HF = planeFrame({ lat: (box.S + box.N) / 2, lon: (box.W + box.E) / 2 });
  const ko = K.buildKeepouts(HF, fx.features.slice(), { minDepthM: FLOOR, wreckRadiusM: K.DEFAULTS.wreckRadiusM, bufferM: BUF, waterOffsetM: 0,
    depthRange: { min: FLOOR, max: 0 }, enforce: { land: true, depth: true, haz: true, area: false, wreck: true } });
  const all = featsOf(ko);
  let s = 1;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const cands = [];
  for (const l of ko.lines.filter((x) => /dock|pier|shoreline construction/i.test(x.kind || ""))) {
    for (let i = 1; i < l.pts.length; i++) {
      const a = l.pts[i - 1], b = l.pts[i], L = Math.hypot(b.e - a.e, b.n - a.n);
      if (!(L > 4)) continue;
      const ux = (b.e - a.e) / L, uy = (b.n - a.n) / L;
      for (let d = 2; d < L - 2; d += 8) for (const side of [-1, 1]) for (const f of [0.2, 0.4, 0.7]) {
        const p = { e: a.e + ux * d - uy * side * f * BUF, n: a.n + uy * d + ux * side * f * BUF };
        if (K.blocked(p, ko, 0.05) || !K.blocked(p, ko, BUF)) continue;
        const ll = HF.fromEN(p.e, p.n);
        if (ll.lon > box.W && ll.lon < box.E && ll.lat > box.S && ll.lat < box.N) cands.push(p);
      }
    }
  }
  const target = fx.leg[Math.floor(fx.leg.length / 2)];
  const picked = [];
  for (let k = 0; k < 30 && cands.length; k++) picked.push(cands.splice(Math.floor(rnd() * cands.length), 1)[0]);
  const own = (p) => new Set(all.filter((f) => K.featureClearanceM(p, f, 4 * BUF) < BUF));
  const theirs = own(HF.toEN(target));
  let routed = 0, refused = 0, said = 0;
  const broke = [];
  for (const berth of picked) {
    const was = { ready: nogo.ready, frame: nogo.frame, ko: nogo.ko, buffer: nogo.buffer };
    Object.assign(nogo, { ready: true, frame: HF, ko, buffer: BUF });
    let r;
    try { r = P.planNogoRoute(HF.fromEN(berth.e, berth.n), target, { ko }); } finally { Object.assign(nogo, was); }
    if (r.error) { refused++; continue; }
    routed++;
    if (r.insideStandoff || r.unclear > 0) said++;
    const mine = own(berth), goal = r.heldOff ? own(HF.toEN(r.route[r.route.length - 1])) : theirs;
    const pts = [berth, ...r.route.map((q) => HF.toEN(q))];
    let worst = Infinity, what = null;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n) / 0.25));
      for (let k = 0; k <= n; k++) {
        const q = { e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n };
        for (const f of all) { if (mine.has(f) || goal.has(f)) continue; const d = K.featureClearanceM(q, f, 4 * BUF); if (d < worst) { worst = d; what = f.kind; } }
      }
    }
    if (worst < BUF - 5e-3) broke.push({ berth: [+berth.e.toFixed(1), +berth.n.toFixed(1)], off: +worst.toFixed(2), of: what });
  }
  check("8. ⚠ ON A CHARTED HARBOR (the Piscataqua at the Memorial Bridge, " + ko.lines.length + " charted lines, " + ko.polys.length
        + " areas): a Go-To out of 30 berths alongside its docks, a 3 m buffer, calm water - no route passes inside the "
        + "buffer of a feature that blocks neither her berth nor her target (was: one, 2.80 m off a dock she did not lie "
        + "at, and nothing said), none says it is inside the standoff, and 20 or more are routed",
        () => picked.length === 30 && broke.length === 0 && routed >= 20 && routed + refused === 30 && said === 0,
        () => picked.length + " berths: " + routed + " routed, " + refused + " refused, " + said + " said; " + broke.length + " break the law"
              + (broke.length ? ": " + JSON.stringify(broke) : ""));
}

console.log("");
console.log(fails ? (fails + " CHECK(S) FAILED of " + ran) : ("all " + ran + " checks pass"));
process.exit(fails ? 1 : 0);

// PROVEN BY MUTATION. 90 mutants, one change each, run against sidecar copies of routing.js, passage.js, keepouts.js,
// localtracks.js and the page, never the real files. 89 are caught by a check that fails by its own name: the check
// after each arrow below. One changes no result, and is named last.
//
//   THE GATE'S RUN (routing.js gateLegClear)
//   the run out of a blocked start lets every feature off, or is asked the model less what blocks the GOAL      -> 1
//   the run into a blocked goal lets every feature off, or is asked the model less what blocks the START        -> 1b
//   only what lies within half the buffer of the start is let off (of the goal)                                  -> 1 (1b)
//   a gate given a floor does not ask the floor's law of a run                                                   -> 1
//   the floor's law is asked at the margin, not the floor                                                        -> 4
//   the floor's list of legs is kept after a splice                                                -> tests/gate_endpoint.js 25e
//
//   THE SEARCH'S LEG TO ITS FIRST CELL (routing.js endLegLaw, routeAround's snap)
//   the search does not read the buffer armed on the model                                                       -> 4
//   the other features are kept off by the search's margin, not the armed buffer                                 -> 4
//   the snap takes a cell whatever the law says                                                                  -> 4
//   the search asks only the cheaper half of the law, never the gate                                             -> 5
//   the cheaper half lets nothing off                                                                            -> 1
//   the law is asked of the leg sailed the other way                                                             -> 4d
//   cells passed over for the law are not said, or not noted                                                     -> 5d
//   the two ends' reports are swapped                                                                            -> 5c
//
//   THE FINE GRID (routing.js berthLead)
//   a fine cell is free at the margin alone, with no pad; every free cell is an exit                             -> 5
//   her first point is not asked the law; her first leg is run along the way without the law                     -> 5
//   the way's legs are not asked the margin, or are joined without a test                                        -> 5
//   the farthest exit first; her first point looked for within 5 m only                                          -> 5
//   the grid reaches 12 m only; its cell is the whole buffer                                                     -> 5
//   every exit is a water of its own; an exit marks every cell as its water; two waters joined by narrow water
//   are one                                                                                                      -> 5
//   every open water is handed back, however many                                                                -> 5h
//
//   LEGPATH'S LEAD (routing.js legPath `led`)
//   never tried at once, or only where cells were passed over for the law                                        -> 5c
//   no exit is passed over; an exit joined to one already tried is searched from again                           -> 5c
//   the lead's own points are left out of the route, out of a berth or into it                                   -> 5c
//   each exit is searched on from by the whole ladder only, or by the ladder before the quick search             -> 5c
//   every exit handed back is said to be taken                                                                   -> 5c
//   not tried last of all; a way out found does not count as a point taken                                       -> 5d
//   no exit is passed over for the berth's own water                                                             -> 5d
//   `opts.quick` leads too                                                                                       -> 5e
//   the search from an exit never leads the other end; the start is led wherever it is inside the margin         -> 5f
//   both passes are the whole ladder; the lead always says the quick search made the leg                         -> 5f
//   not tried after the regions of `opts.regions`; the lead tried last has no clock of its own                   -> 5g
//   an exit joined to the berth is passed over though no search took a cell for her (made two ways)              -> 5j
//   the lead's loop does not look at its clock                                                                   -> 5k
//
//   THE MODEL LESS WHAT BLOCKS A POINT, AND THE ARMED BUFFER (keepouts.js lessBlockers, armBuffer)
//   an area she lies inside, deeper than the buffer, is not let off                                              -> 2
//   a line is never let off; a point's own radius is not counted                                                 -> 2b
//   the margin layer is not filtered, or is filtered in a released region too                                    -> 2c
//   a softened region softens nothing for the filter, or softens when softened to more than the buffer           -> 2c
//   the river's water is filtered at the buffer in a softened region                                             -> 2c
//   a kept answer is handed back for another buffer, or for a model that holds other features now                -> 2d
//   every point asked is kept                                                                                    -> 2d
//   the armed model is handed back for another buffer, or though the model holds another list now                -> 3
//   a model armed already is armed again; the armed model is not kept                                            -> 3
//
//   THE PLANNERS (passage.js planNogoRoute, routePlan)
//   a Go-To's model is not armed with the buffer; its refusal does not say the buffer shut her in                -> 6
//   an end a point was taken for is still said to be shut in                                                     -> 6
//   a plan's model is not armed; a plan names the wrong end, or says it of the last leg with no route            -> 6b
//   a later leg with both ends shut in says "a waypoint and a waypoint"; the first leg says "two waypoints"      -> 6b
//   a plan's refusal reads the standoff's search, not the buffer's                                               -> 6b
//   the route with a local track in it is not asked again, or at the buffer, or with no floor      -> tests/gate_endpoint.js 28p
//
//   THE PAGE (asv.html)
//   planShutIn says nothing, or without its capital                                                              -> 6c
//   a Transit not started, or an Upload blocked, does not say it                                                 -> 6c
//   a passage section refused does not carry it, in either place one is planned                                  -> 6c
//
//   LOCAL TRACKS (localtracks.js spliceTrack)
//   a track's legs are not asked whole; a leg inside the clearance is refused for the lane         -> tests/local_tracks.js 4b
//
//   CHANGES NO RESULT. The search's cheaper test, asked before the gate is: every feature the endpoint is clear of
//   keeps the margin along the whole leg. The gate asks the same test of the same leg first, so the cheaper one saves
//   only the gate's work. 1,000 legs out of and into made-up berths, at the buffer and at a standoff, were routed
//   with it and without it, and every route was the same.
//
// Six of the 89 survived the checks as first written, and each got a check: the area she lies inside (2), the leg
// judged the way she sails it (4d), the exit passed over with no search made (5j, two mutants), the lead's clock (5k),
// and the plan in a set (6b). One mutant first only crashed the suite, which is no catch. It was replaced by the two
// of the fine grid's reach and cell.
