// tests/watch_circles.js - BUOYS AS BLOBS: WATCH CIRCLES (2026-12-03, static/js/watchcircles.js): phase 2 of "chart
// first, buoys by role".
//
// Andy: "buoys are dynamic in position but within a given watch circle they can be treated as position blobs rather than
// discrete fixed points"; of its size, "Set watch circle to 2x depth" - the diameter ("oops 1. diameter"). A passage is
// planned with each floating buoy a circle of its charted depth (keepouts.js stamps `depthM` as the chart is read), and
// she passes outside it on its proper hand; a beacon stays a point; where a circle would close water she could use, that
// buoy is a point again (the gap a pass needs: twice MARK_PASS_M); a mooring buoy's circle is a moored craft's swing and
// is never given up; where the circles close her whole way the leg is planned as today; and the Intent card says each.
//
// Synthetic worlds in a plane about the Piscataqua's latitude; no chart data.
//
//   node tests/watch_circles.js      # exit 0 = pass, 1 = fail   (stdlib Node)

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
const W = require(JS("watchcircles.js"));
const R = require(JS("routing.js"));
const K = require(JS("keepouts.js"));
const G = require(JS("geodesy.js"));
const P = require(JS("passage.js"));
const { nogo } = require(JS("state.js"));
const { bbOf } = require(JS("geometry.js"));
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8").split("\r\n").join("\n");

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
const f1 = (x) => (x == null ? "n/a" : (+x).toFixed(1));

const F = G.planeFrame({ lat: 43.07, lon: -70.71 });
const ll = (e, n) => F.fromEN(e, n);
const BUF = 3, RED = 1, GREEN = -1;
const D = R.MARK_PASS_M(BUF, 0), GAP = 2 * D;                 // a close pass (10 m at a 3 m buffer), and the gap two need
const rect = (e0, n0, e1, n1) => [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }];
const land = (ring) => ({ ring, bb: bbOf(ring), kind: "land" });
const mark = (e, n, side, num, sys, depthM) => ({ e, n, side, num, sys, ...(depthM != null ? { depthM } : {}) });
const chanPt = (m) => ({ e: m.e, n: m.n, r: 0, kind: "a channel buoy", ...(m.depthM != null && !m.fixed ? { depthM: m.depthM } : {}) });
const model = (o) => ({ polys: o.polys || [], lines: [], points: o.points || [], marks: o.marks || [],
                        sys: K.markSystems(o.marks || []), chans: o.chans || [], restricted: [], aids: o.aids || [] });
// an aid as buildKeepouts lists it, and the keep-out point it makes
const aid = (e, n, role, extra) => ({ e, n, role, floating: true, cls: "Buoy_Safe_Water_point", ...(extra || {}) });
const pointOf = (a) => ({ e: a.e, n: a.n, r: 0, kind: "a charted hazard", cls: a.cls, role: a.role, floating: a.floating,
                          ...(a.depthM != null ? { depthM: a.depthM } : {}) });
// Where a mark lies off a track: + to STARBOARD of her direction of travel, at the nearest point (from the cross product,
// not the module's own).
const offOf = (t, m) => {
  let bd = 1e18, x = 0;
  for (let i = 1; i < t.length; i++) {
    const a = t[i - 1], b = t[i], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy;
    if (!(l2 > 0)) continue;
    const u = Math.max(0, Math.min(1, ((m.e - a.e) * dx + (m.n - a.n) * dy) / l2));
    const d = Math.hypot(m.e - a.e - u * dx, m.n - a.n - u * dy);
    if (d < bd) { bd = d; x = (dx * (m.n - a.n) - dy * (m.e - a.e)) > 0 ? -d : d; }
  }
  return x;
};
const toEN = (route) => route.map((p) => F.toEN(p));
const LL = (pts) => pts.map((p) => ll(p.e, p.n));
const itemAt = (ko, q) => ko.circles.items.find((it) => Math.abs(it.e - q.e) < 1e-6 && Math.abs(it.n - q.n) < 1e-6);

console.log("Watch circles:");

// ── 1-2. THE CIRCLE'S RADIUS, AND THE DEPTH IT IS SIZED FROM ─────────────────────────────────────────────────────
check("1. THE RADIUS IS THE CHARTED DEPTH (his 2x depth is the diameter), capped at WATCH_DEPTH_CAP_M and never below 0; a "
      + "mooring buoy's adds the mooring line and a craft (its swing); no depth, no circle",
      () => W.WATCH_R_PER_DEPTH === 1 && W.watchRadiusM({ depthM: 12 }) === 12 && W.watchRadiusM({ depthM: 500 }) === W.WATCH_DEPTH_CAP_M
            && W.WATCH_DEPTH_CAP_M === 80 && W.watchRadiusM({ depthM: -2 }) === 0 && W.watchRadiusM({}) === null
            && W.MOORING_CRAFT_M === 12 && W.watchRadiusM({ depthM: 5, role: "mooring" }) === 5 + 3 + 12,
      () => [12, 500, -2].map((d) => W.watchRadiusM({ depthM: d })).join(", ") + "; mooring at 5 m " + W.watchRadiusM({ depthM: 5, role: "mooring" }));
{
  const feat = (role, cls, e, n, props) => { const q = ll(e, n);
    return { role, cls, props: props || {}, geometry: { type: "Point", coordinates: [q.lon, q.lat] } }; };
  const area = (e0, n0, e1, n1, props) => ({ role: "depth_area", cls: "Depth_Area", props,
    geometry: { type: "Polygon", coordinates: [rect(e0, n0, e1, n1).concat([{ e: e0, n: n0 }]).map((p) => { const q = ll(p.e, p.n); return [q.lon, q.lat]; })] } });
  const feats = [
    area(-500, -500, 500, 500, { DRVAL1: 9.1, DRVAL2: 18.2 }), area(-500, 500, 500, 1500, { DRVAL1: 5.5 }),
    feat("chan_mark", "Buoy_Lateral_point", 100, 0, { CATLAM: 2, OBJNAM: "Harbor Channel Buoy 2" }),
    feat("chan_mark", "Beacon_Lateral_point", -100, 0, { CATLAM: 1, OBJNAM: "Harbor Channel Daybeacon 1" }),
    feat("hazard_point", "Buoy_Safe_Water_point", 0, 1000, { OBJNAM: "Harbor Entrance Buoy HE" }),
    feat("hazard_point", "Beacon_Safe_Water_point", 50, 1000, {}),
    feat("hazard_point", "Buoy_Isolated_Danger_point", 0, 3000, {}),
  ];
  const ko = K.buildKeepouts(F, feats, {});
  const red = ko.marks.find((m) => !m.fixed), bcn = ko.marks.find((m) => m.fixed);
  const pt = (e, n) => ko.points.find((p) => Math.abs(p.e - e) < 1 && Math.abs(p.n - n) < 1);
  const sw = ko.aids.find((a) => a.role === "safe-water" && a.floating), swb = ko.aids.find((a) => a.role === "safe-water" && !a.floating);
  const iso = ko.aids.find((a) => a.role === "isolated-danger");
  check("2. THE CHART READ STAMPS EACH FLOATING BUOY WITH THE CHARTED DEPTH AT IT - the depth area's DEEPER bound (DRVAL2, "
        + "else DRVAL1) - on the lateral buoy's mark and keep-out point and on a floating aid and its point; a beacon carries "
        + "none, nor does a buoy no depth area covers",
        () => red.depthM === 18.2 && pt(100, 0).depthM === 18.2 && !("depthM" in bcn) && !("depthM" in pt(-100, 0))
              && sw.depthM === 5.5 && pt(0, 1000).depthM === 5.5 && !("depthM" in swb) && !("depthM" in pt(50, 1000))
              && !("depthM" in iso) && !("depthM" in pt(0, 3000)),
        () => "red " + red.depthM + "/" + pt(100, 0).depthM + "; beacon " + bcn.depthM + "; safe-water buoy " + sw.depthM
              + "; its beacon " + swb.depthM + "; uncovered " + iso.depthM);
}

// ── 3-6. THE CIRCLED MODEL AND WHERE A CIRCLE IS A POINT AGAIN ────────────────────────────────────────────────────
{
  const red = mark(120, 900, RED, 4, "harbor", 15), bcn = { ...mark(-120, 900, GREEN, 3, "harbor"), fixed: true };
  const base = model({ marks: [red, bcn], points: [chanPt(red), chanPt(bcn)] });
  const before = JSON.stringify(base.points);
  const c = W.circleKo(base, BUF, 0), c2 = W.circleKo(base, BUF, 0), c3 = W.circleKo(base, BUF, 25);
  const rp = c.points.find((p) => p.e === 120), bp = c.points.find((p) => p.e === -120);
  check("3. THE PASSAGE'S MODEL: a copy in which the buoy's keep-out is its circle (r = 15 m at 15 m of water) and its radius "
        + "is read by its position (markCircleR); the beacon stays a point; the chart's own model - the guard's - is not "
        + "touched; one copy per model and pass distance",
        () => rp.r === 15 && rp.circle === true && bp.r === 0 && R.markCircleR(c, red) === 15 && R.markCircleR(c, bcn) === 0
              && R.markCircleR(base, red) === 0 && JSON.stringify(base.points) === before && c !== base && c2 === c && c3 !== c
              && c.marks === base.marks,
        () => "buoy r " + rp.r + ", beacon r " + bp.r + "; read " + R.markCircleR(c, red) + "; the chart's model untouched "
              + (JSON.stringify(base.points) === before));
}
{
  // (a gate: a green and a red; and two buoys of ONE hand, and two special-purpose buoys - no gate)
  const pair = (gap, depth, sideB = GREEN) => { const a = mark(0, 0, RED, 2, "harbor", depth), b = mark(gap, 0, sideB, sideB === RED ? 4 : 1, "harbor", depth);
    const ko = W.circleKo(model({ marks: [a, b], points: [chanPt(a), chanPt(b)] }), BUF, 0);
    return { ko, a: itemAt(ko, a), b: itemAt(ko, b) }; };
  const near = pair(40, 15), far = pair(80, 15), tight = pair(15, 15), same = pair(40, 15, RED);
  const sp = (e) => aid(e, 0, "special", { cls: "Buoy_Special_Purpose_General_point", depthM: 15 });
  const s1 = sp(0), s2 = sp(40), spec = W.circleKo(model({ points: [pointOf(s1), pointOf(s2)], aids: [s1, s2] }), BUF, 0);
  check("4. A GATE WHOSE CIRCLES CLOSE WATER BETWEEN ITS BUOYS THAT THEIR POINTS LEFT OPEN IS TWO POINTS AGAIN: a red and a "
        + "green 40 m apart in 15 m of water leave 10 m between their circles, under the " + GAP + " m two passes need, where "
        + "the points left 40 - both waived; 80 m apart they leave 50 m and stand; 15 m apart the points left no passage "
        + "either, and the circles stand. TWO BUOYS OF ONE HAND, or two special-purpose buoys, 40 m apart are no gate - the "
        + "water between them is no channel of hers - and stand (the review, 2026-12-03: 279 of a staggered river's 400 "
        + "buoys were waived as pairs at a 14.7 m standoff, and two buoys in open water passed 6 m off)",
        () => near.a.waived === "another buoy" && near.b.waived === "another buoy" && near.ko.circleR.size === 0
              && !far.a.waived && !far.b.waived && far.ko.circleR.size === 2 && !tight.a.waived && !tight.b.waived
              && !same.a.waived && !same.b.waived && same.ko.circleR.size === 2
              && !itemAt(spec, s1).waived && !itemAt(spec, s2).waived && spec.circleR.size === 2,
        () => "gate 40 m: " + [near.a.waived, near.b.waived].join("/") + "; 80 m: " + [far.a.waived, far.b.waived].join("/")
              + "; 15 m: " + [tight.a.waived, tight.b.waived].join("/") + "; one hand 40 m: " + [same.a.waived, same.b.waived].join("/")
              + "; special 40 m: " + [itemAt(spec, s1).waived, itemAt(spec, s2).waived].join("/"));
}
{
  // a channel between two shores, a buoy in it in 20 m of water
  const chan = (half, e) => { const b = mark(e, 0, RED, 2, "harbor", 20);
    const ko = W.circleKo(model({ polys: [land(rect(-3000, -3000, -half, 3000)), land(rect(half, -3000, 3000, 3000))],
                                  marks: [b], points: [chanPt(b)] }), BUF, 0);
    return itemAt(ko, b); };
  const mid = chan(35, 0), bank = chan(35, -25), wide = chan(200, 0), slot = chan(15, 0), creek = chan(20, -15);
  // (a lone shore 30 m west, open water east: a red buoy, and a special-purpose buoy)
  const lone = (b, aids) => itemAt(W.circleKo(model({ polys: [land(rect(-3000, -3000, 0, 3000))], marks: aids ? [] : [b],
                                                       points: [aids ? pointOf(b) : chanPt(b)], aids: aids ? [b] : [] }), BUF, 0), b);
  const coast = lone(mark(30, 0, RED, 2, "harbor", 15));
  const coastSp = lone(aid(30, 0, "special", { cls: "Buoy_Special_Purpose_General_point", depthM: 15 }), true);
  // (a red buoy 35 m from a green BEACON, across a gate - a point the rays may pass between - in open water)
  const gb = (() => { const b = mark(35, 0, RED, 2, "harbor", 20), bc = { ...mark(0, 0, GREEN, 1, "harbor"), fixed: true };
    return itemAt(W.circleKo(model({ marks: [b, bc], points: [chanPt(b), chanPt(bc)] }), BUF, 0), b); })();
  check("5. A LATERAL BUOY WHOSE CIRCLE LEAVES LESS THAN THE GAP IN ANY PASSAGE PAST IT, TO THE SHORE OR A DANGER, WHERE ITS "
        + "POINT LEFT IT, IS A POINT AGAIN: in the middle of a 70 m channel its 20 m circle leaves 15 m each side (35 m before) "
        + "- waived; 10 m off one bank its point had closed that side and its circle leaves 40 m on the far side - stands; in "
        + "the middle of a 400 m channel it stands; in a 30 m slot, where its point left no such gap either, it stands; 5 m off "
        + "one bank of a 40 m creek it leaves 15 m on the far side (35 m before) - waived; 30 m off a lone shore, open water "
        + "beyond, it leaves 15 m to the shore - waived: which side of a lateral mark the channel lies is not the water's to "
        + "say, and the water between it and the shore may be the channel it marks (the review, 2026-12-03: kept, the plan went "
        + "round the outside of six reds); 35 m from a green beacon across a gate, the beacon a point no ray need meet - waived. "
        + "ANY OTHER BUOY 30 m off the lone shore stands: she goes round it",
        () => mid.waived === "the shore or a danger" && !bank.waived && !wide.waived && !slot.waived
              && creek.waived === "the shore or a danger" && coast.waived === "the shore or a danger" && !coastSp.waived
              && gb.waived === "the shore or a danger",
        () => "mid " + mid.waived + "; by the bank " + bank.waived + "; wide " + wide.waived + "; slot " + slot.waived
              + "; creek " + creek.waived + "; lone shore " + coast.waived + " (special " + coastSp.waived + "); beacon gate " + gb.waived);
}
{
  // ANY OTHER BUOY (not lateral): a special-purpose buoy in 20 m of water in a channel between two shores - its WIDEST
  // passage is the one judged, since she goes round it by either side
  const spIn = (half, e) => { const b = aid(e, 0, "special", { cls: "Buoy_Special_Purpose_General_point", depthM: 20 });
    return itemAt(W.circleKo(model({ polys: [land(rect(-3000, -3000, -half, 3000)), land(rect(half, -3000, 3000, 3000))],
                                    points: [pointOf(b)], aids: [b] }), BUF, 0), b); };
  const sMid = spIn(35, 0), sSlot = spIn(15, 0), sOff = spIn(25, -10);
  check("5b. ANY OTHER BUOY IS A POINT AGAIN WHERE ITS CIRCLE CLOSES ITS WIDEST PASSAGE, WHERE ITS POINT LEFT IT: a special-"
        + "purpose buoy in the middle of a 70 m channel leaves 15 m each side (35 m before) - waived; in a 30 m slot its point "
        + "left no such gap either - stands; 15 m off one bank of a 50 m channel its point left 35 m on the far side, its "
        + "circle 15 - waived, on its widest passage, not its nearest",
        () => sMid.waived === "the shore or a danger" && !sSlot.waived && sOff.waived === "the shore or a danger",
        () => "mid " + sMid.waived + "; slot " + sSlot.waived + "; off one bank " + sOff.waived);
}
{
  // a red buoy in open water, 20 m of water, and a green BEACON 35 m from it on a bearing between two of the 16 rays (11.25
  // degrees): no ray meets the beacon, and the gate is still the beacon's
  const b = mark(0, 0, RED, 2, "harbor", 20);
  const th = Math.PI / 16, bc = { ...mark(35 * Math.sin(th), 35 * Math.cos(th), GREEN, 1, "harbor"), fixed: true };
  const it = itemAt(W.circleKo(model({ marks: [b, bc], points: [chanPt(b), chanPt(bc)] }), BUF, 0), b);
  check("5c. A LATERAL BUOY'S PASSAGE TO A POINT IS JUDGED WHERE NO RAY MEETS THE POINT: a red 35 m from a green beacon on a "
        + "bearing between two rays, its circle leaving 15 m of the 35 its point left - waived",
        () => it.waived === "the shore or a danger",
        () => "waived " + it.waived);
}
{
  const m1 = aid(0, 0, "mooring", { cls: "Mooring_Warping_Facility_point", depthM: 5 }), m2 = aid(40, 0, "mooring", { cls: "Mooring_Warping_Facility_point", depthM: 5 });
  const ko = W.circleKo(model({ points: [pointOf(m1), pointOf(m2)], aids: [m1, m2] }), BUF, 0);
  const a = itemAt(ko, m1), b = itemAt(ko, m2);
  // ... and a floating aid with hazards off makes no keep-out: nothing of it is in play
  const iso = aid(500, 0, "isolated-danger", { cls: "Buoy_Isolated_Danger_point", depthM: 10 });
  const off = W.circleKo(model({ aids: [iso] }), BUF, 0);
  check("6. A MOORING'S SWING CIRCLE IS NEVER GIVEN UP: two moorings 40 m apart in 5 m of water, each 20 m about (watch circle, "
        + "line and craft), close the water between them and both stand - a moored craft is there; a floating aid that is "
        + "no keep-out (hazards off) is not in play",
        () => a.R === 20 && b.R === 20 && !a.waived && !b.waived && ko.circleR.size === 2 && off.circles.items.length === 0,
        () => "R " + a.R + "/" + b.R + ", waived " + a.waived + "/" + b.waived + "; hazards off: " + off.circles.items.length + " in play");
}

// ── 7-8. SHE PASSES OUTSIDE THE CIRCLE ON ITS PROPER HAND (markPassRoute) ───────────────────────────────────────────
// A channel 600 m wide between two shores, buoyed in gates at 400 and 900 m and at 2,600 and 3,100 m (numbered up the
// channel), the reds to the east; 15 m of water at every buoy.
const LATS = (depth) => [mark(120, 400, RED, 2, "harbor", depth), mark(-120, 400, GREEN, 1, "harbor", depth),
                         mark(120, 900, RED, 4, "harbor", depth), mark(-120, 900, GREEN, 3, "harbor", depth),
                         mark(120, 2600, RED, 6, "harbor", depth), mark(-120, 2600, GREEN, 5, "harbor", depth),
                         mark(120, 3100, RED, 8, "harbor", depth), mark(-120, 3100, GREEN, 7, "harbor", depth)];
const SHORES = [land(rect(-2000, -1000, -300, 5000)), land(rect(300, -1000, 2000, 5000))];
const world = (depth, more) => { const ms = LATS(depth);
  return model({ polys: SHORES, marks: ms, points: ms.map(chanPt), ...(more || {}) }); };
const UP = [{ e: 0, n: 0 }, { e: 0, n: 3500 }];
// ... and one marked by its reds alone: no pairs to ride, so the marks stage brings her to each
const REDS = (depth) => [400, 900, 1400, 1900, 2400, 2900].map((n, i) => mark(120, n, RED, 2 * i + 2, "harbor", depth));
const redWorld = (depth) => { const ms = REDS(depth); return model({ polys: SHORES, marks: ms, points: ms.map(chanPt) }); };
const R4 = { e: 120, n: 900 }, G3 = { e: -120, n: 900 };
{
  const Wc = W.circleKo(world(15), BUF, 0), Wp = world(15);
  const rc = R.markPassRoute(LL(UP), F, Wc, BUF, {}), rp = R.markPassRoute(LL(UP), F, Wp, BUF, {});
  const kc = rc.marks.find((k) => k.m.e === 120 && k.m.n === 900), kp = rp.marks.find((k) => k.m.e === 120 && k.m.n === 900);
  const xc = offOf(toEN(rc.path), R4), xp = offOf(toEN(rp.path), R4);
  check("7. A BUOY SHE KEEPS CLOSE TO STARBOARD IS PASSED A CLOSE PASS OUTSIDE ITS CIRCLE: red 4 in 15 m of water is wanted, "
        + "and passed, " + (D + 15) + " m off (MARK_PASS_M from the circle's edge), where with no circle it is " + D + " m; "
        + "nearer than that is not close kept (`min`)",
        () => kc && kc.pull && kc.want === D + 15 && kc.min === D + 15 && xc >= D + 15 - 0.5 && xc <= D + 15 + 5
              && kp.want === D && xp >= D - 0.5 && xp <= D + 5,
        () => "circled: want " + (kc && kc.want) + ", min " + (kc && kc.min) + ", passed " + f1(xc) + " m; points: want "
              + (kp && kp.want) + ", passed " + f1(xp) + " m");
  // a channel marked by its greens alone, one 10 m to port of her path: brought out to a port mark's berth from the
  // circle's edge (with the reds there she is brought across to them, and no green's berth is asked)
  const greens = (depth) => { const ms = LATS(depth).filter((m) => m.side === GREEN);
    return model({ polys: SHORES, marks: ms, points: ms.map(chanPt) }); };
  const path = LL([{ e: -110, n: 0 }, { e: -110, n: 3500 }]);
  const gc = R.markPassRoute(path, F, W.circleKo(greens(15), BUF, 0), BUF, {}), gp = R.markPassRoute(path, F, greens(15), BUF, {});
  const berth = Math.max(D, R.MARK_PORT_BERTH * R.MARK_PASS_M(BUF, 0));
  const kg = gc.marks.find((k) => k.m.e === -120 && k.m.n === 900), kgp = gp.marks.find((k) => k.m.e === -120 && k.m.n === 900);
  const yc = offOf(toEN(gc.path), G3), yp = offOf(toEN(gp.path), G3);
  check("8. A MARK KEPT TO PORT IS PASSED OUTSIDE ITS CIRCLE TOO: green 3 in 15 m of water, 10 m to port of her path - inside "
        + "its circle - is put a port mark's berth (" + berth + " m) from the circle's edge; with no circle 10 m is a close "
        + "pass already, and she is left there",
        () => kg && kg.want === berth + 15 && kg.min === D + 15 && yc <= -(berth + 15 - 1) && kgp.want === berth && kgp.min === D
              && Math.abs(yp + 10) < 0.5,
        () => "circled: want " + (kg && kg.want) + ", passed " + f1(yc) + " m; points: want " + (kgp && kgp.want) + ", passed " + f1(yp) + " m");
}
{
  // ⚠ A GATE: a mark kept to port is never given a berth across the pass line of the buoy kept to starboard beside it -
  // her pass line off that buoy is now its circle and a close pass out
  const g = 60, red = mark(g / 2, 900, RED, 4, "harbor", 15), grn = mark(-g / 2, 900, GREEN, 3, "harbor", 15);
  const ms = [mark(g / 2, 400, RED, 2, "harbor", 15), mark(-g / 2, 400, GREEN, 1, "harbor", 15), red, grn,
              mark(g / 2, 1400, RED, 6, "harbor", 15), mark(-g / 2, 1400, GREEN, 5, "harbor", 15)];
  const Wg = W.circleKo(model({ polys: [land(rect(-2000, -1000, -200, 5000)), land(rect(200, -1000, 2000, 5000))], marks: ms, points: ms.map(chanPt) }), BUF, 0);
  const r = R.markPassRoute(LL([{ e: -40, n: 0 }, { e: -40, n: 1800 }]), F, Wg, BUF, {});
  const k = r.marks.find((q) => q.m === grn);
  // (the same gate with no charted depth: the berth, 30 m, fits inside it)
  const ms0 = ms.map((m) => mark(m.e, m.n, m.side, m.num, m.sys)), g0 = ms0.find((m) => m.e === -g / 2 && m.n === 900);
  const r0 = R.markPassRoute(LL([{ e: -40, n: 0 }, { e: -40, n: 1800 }]), F,
    model({ polys: [land(rect(-2000, -1000, -200, 5000)), land(rect(200, -1000, 2000, 5000))], marks: ms0, points: ms0.map(chanPt) }), BUF, {});
  const k0 = r0.marks.find((q) => q.m === g0);
  // (and a red with no charted depth 30 m across from the green - its pass line 10 m out: the green's circle would leave
  //  the gate 15 m, under the gap two passes need, where its point left 30 - the circle is a point again (check 5), and
  //  the green's berth is the gap less the red's pass)
  const ms2 = ms.map((m) => (m.side === RED ? mark(m.e - 15, m.n, m.side, m.num, m.sys) : mark(m.e + 15, m.n, m.side, m.num, m.sys, 15)));
  const g2 = ms2.find((m) => m.side === GREEN && m.n === 900);
  const W2 = W.circleKo(model({ polys: [land(rect(-2000, -1000, -200, 5000)), land(rect(200, -1000, 2000, 5000))], marks: ms2, points: ms2.map(chanPt) }), BUF, 0);
  const r2 = R.markPassRoute(LL([{ e: -10, n: 0 }, { e: -10, n: 1800 }]), F, W2, BUF, {});
  const k2 = r2.marks.find((q) => q.m === g2);
  check("8b. ... AND IN A GATE THE PORT MARK'S BERTH STOPS SHORT OF THE STARBOARD BUOY'S PASS LINE, NOW ITS CIRCLE AND A CLOSE "
        + "PASS OUT: in a gate 60 m wide the green's berth (its circle and " + (R.MARK_PORT_BERTH * D) + " m) would cross it, and is "
        + "the gap less the red's pass (" + D + " m + 15 m); with no circles the berth fits; 30 m from a red with no depth "
        + "the green's circle would close the gate, and it is a point: the gap less the red's pass",
        () => k && Math.abs(k.want - Math.max(D + 15, g - D - 15)) < 1e-9 && k.want < R.MARK_PORT_BERTH * D + 15
              && k0 && k0.want === R.MARK_PORT_BERTH * D && k2 && itemAt(W2, g2).waived === "the shore or a danger" && k2.want === 30 - D,
        () => "want " + (k && k.want) + " (gap " + g + " less " + (D + 15) + "); no circles: " + (k0 && k0.want)
              + "; 30 m from a red with no depth: " + (k2 && k2.want) + " (" + itemAt(W2, g2).waived + ")");
}

{
  // ⚠ A BUOYED REACH BETWEEN SINGLE MARKS (buoyedReachLane): where she is to port of it, the lane lays her three quarters
  // across from the port-hand marks' line to the starboard-hand buoys' line a close pass in - now from their circles'
  // edges, so three quarters of a circle's radius further to port. A river 400 m wide, green buoys 1, 3, 5 (no charted
  // depth) 50 m off its west bank, red buoys 2 and 4 in 15 m of water 50 m off its east bank; her path up e -100. The
  // marks stage brings her to each red, a close pass off - from its circle, 15 m further to port - and between them the
  // lane leaves her there; on her way in to red 2 (n 600) she is still to port of the lane, and it lays her.
  //   (measured: 57.2 with circles, 67.3 with none; with the circle's radius left out of the lane's starboard limit, 68.0)
  const reachOf = (gE, rE, banks, pathE, depth) => {
    const ms = [mark(gE, 500, GREEN, 1, "reach"), mark(rE, 1000, RED, 2, "reach", depth), mark(gE, 1500, GREEN, 3, "reach"),
                mark(rE, 2000, RED, 4, "reach", depth), mark(gE, 2500, GREEN, 5, "reach")];
    const w = model({ polys: banks, marks: ms, points: ms.map(chanPt) }), k = depth != null ? W.circleKo(w, BUF, 0) : w;
    const path = LL([{ e: pathE, n: -1500 }, { e: pathE, n: 4500 }]);
    const passed = R.markPassRoute(path, F, k, BUF, {});
    const rl = R.buoyedReachLane(passed.path, F, k, BUF, { marks: passed.marks });
    const t = toEN(rl.path), eAt = (nq) => { for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i];
      if ((a.n - nq) * (b.n - nq) <= 0 && a.n !== b.n) return a.e + (b.e - a.e) * (nq - a.n) / (b.n - a.n); } return null; };
    return { used: !!rl.used, es: [1250, 1500, 1750].map(eAt), e600: eAt(600), R: depth != null ? R.markCircleR(k, ms[1]) : 0 };
  };
  const RIVER = [land(rect(-900, -1600, -200, 4600)), land(rect(200, -1600, 900, 4600))];
  const plain = reachOf(-150, 150, RIVER, -100, null), circ = reachOf(-150, 150, RIVER, -100, 15);
  const inTo = plain.e600 - circ.e600;
  check("8c. A BUOYED REACH IS LAID FROM THE CIRCLES' EDGES: on her way in to red buoy 2, to port of the lane, she is laid "
        + "three quarters across to the reds' line a close pass in from their circles - some three quarters of the circle's "
        + "radius (15 m) further to port than with no circles; between the reds the lane leaves her where the marks stage "
        + "brought her, a close pass outside each circle (15 m to port of where she rides with none)",
        () => circ.R === 15 && circ.used && plain.used && inTo >= 0.5 * 15 && inTo <= 15
              && circ.es.every((e, i) => e != null && plain.es[i] != null && Math.abs(plain.es[i] - e - 15) < 1.5),
        () => "at n 600: e " + f1(circ.e600) + " with circles, " + f1(plain.e600) + " without (" + f1(inTo) + " m to port); between "
              + "the reds e " + circ.es.map(f1).join(", ") + " with circles, " + plain.es.map(f1).join(", ") + " without (circle " + circ.R + " m)");
}

// ── 9-12. THE PLANNER: A PASSAGE IS PLANNED WITH THE CIRCLES; A MANEUVER, AND THE GUARD, WITHOUT ─────────────────────
const BOX = (() => { const a = ll(-4000, -4000), b = ll(4000, 8000); return { W: a.lon, S: a.lat, E: b.lon, N: b.lat }; })();
const chart = (ko) => Object.assign(nogo, { ready: true, frame: F, ko, buffer: BUF, bbox: BOX, unread: null, ais: null });
const O = { holdR: 20, setMs: 0 };
{
  const ko = redWorld(15);
  chart(ko);
  const before = JSON.stringify(ko.points);
  const A = ll(0, 0), B = ll(0, 3300);
  const plan = P.planNogoRoute(A, B, O);
  // (a maneuver 10 m inside the reds' line: clear of every buoy at the buffer, inside every circle)
  const MA = ll(110, 0), MB = ll(110, 3300), man = P.planNogoRoute(MA, MB, { ...O, maneuver: true });
  const manX = REDS(15).map((m) => offOf(toEN([MA, ...man.route]), m));
  chart(redWorld(null));
  const plain = P.planNogoRoute(A, B, O);
  const reds = REDS(15);
  const xs = (route) => reds.map((m) => offOf(toEN([A, ...route]), m));
  const xc = xs(plan.route), xp = xs(plain.route);
  check("9. A GO-TO IS PLANNED WITH THE CIRCLES: every red she keeps close is passed outside its circle on her starboard hand "
        + "(15 m and a close pass out), where the same plan with no charted depth passes them a close pass off; the plan "
        + "says how many it kept; the chart's own model is not touched",
        () => xc.every((x) => x >= D + 15 - 0.5) && xp.some((x) => x < D + 15 - 5) && plan.circles && plan.circles.kept === 6
              && plan.circles.closed === 0 && plain.circles === null && JSON.stringify(ko.points) === before,
        () => "circled: " + xc.map(f1).join(", ") + "; no depth: " + xp.map(f1).join(", ") + "; said " + JSON.stringify(plan.circles));
  check("10. ... A MANEUVER IS NOT: the way round a contact or back onto station is laned on today's model - 10 m inside the "
        + "reds' line, clear of each at the buffer, she passes them there, inside every circle - and says nothing",
        () => man.circles === null && man.route && manX.every((x) => Math.abs(x - 10) < 0.5),
        () => "maneuver circles " + JSON.stringify(man.circles) + "; " + man.route.length + " point(s), reds " + manX.map(f1).join(", ") + " m off");
}
{
  // ⚠ CLOSED: a basin whose only way out is a 50 m gap, a mooring in the middle of it - its swing circle (20 m at 5 m of
  // water) leaves 5 m each side, no room at the buffer; the leg is planned as today and the plan says so
  const M0 = aid(0, 500, "mooring", { cls: "Mooring_Warping_Facility_point", depthM: 5, name: "Mooring M1" });
  const walls = [land(rect(-3000, 450, -25, 550)), land(rect(25, 450, 3000, 550)),
                 land(rect(-3100, -500, -3000, 550)), land(rect(3000, -500, 3100, 550)), land(rect(-3100, -600, 3100, -500))];
  const ko = model({ polys: walls, points: [pointOf(M0)], aids: [M0] });
  chart(ko);
  const A = ll(0, 0), B = ll(0, 1000);
  const plan = P.planNogoRoute(A, B, O), tp = P.routePlan(A, [B], true, BUF);
  check("11. WHERE THE CIRCLES CLOSE HER WAY THE LEG IS PLANNED AS TODAY, AND SAID: out of a basin through a 50 m gap with a "
        + "mooring in it, the mooring's swing circle closes the gap; the route is laid with every buoy a point (through the "
        + "gap) and the plan says the circles closed her way; a transit's leg the same",
        () => plan.route && !plan.error && plan.circles && plan.circles.closed === 1 && plan.circles.kept === 0
              && tp.unroutable.length === 0 && tp.circles && tp.circles.closed === 1,
        () => (plan.error || "routed, " + plan.route.length + " points") + "; said " + JSON.stringify(plan.circles)
              + "; transit: " + tp.unroutable.length + " unroutable, said " + JSON.stringify(tp.circles));
}
{
  chart(redWorld(15));
  const A = ll(0, 0), wps = [ll(0, 3300)];
  const tp = P.routePlan(A, wps, true, BUF);
  chart(redWorld(null));
  const tp0 = P.routePlan(A, wps, true, BUF);
  const xs = REDS(15).map((m) => offOf(toEN([A, ...tp.route]), m)), x0 = REDS(15).map((m) => offOf(toEN([A, ...tp0.route]), m));
  check("12. A TRANSIT'S LEGS ARE PLANNED WITH THEM TOO (routePlan): its reds passed outside their circles, and the plan says so",
        () => xs.every((x) => x >= D + 15 - 0.5) && x0.some((x) => x < D + 15 - 5) && tp.circles && tp.circles.kept === 6
              && tp.circles.closed === 0 && tp0.circles === null,
        () => xs.map(f1).join(", ") + "; no depth: " + x0.map(f1).join(", ") + "; said " + JSON.stringify(tp.circles));
}

// ── 13-14. WHAT IS SAID ──────────────────────────────────────────────────────────────────────────────────────────
{
  const near = mark(50, 500, RED, 2, "harbor", 10), far = mark(400, 500, RED, 4, "harbor", 10);
  const w1 = mark(-60, 1000, GREEN, 1, "harbor", 15), w2 = mark(-30, 1000, RED, 8, "harbor", 15);   // a gate 30 m wide: waived
  const nd = mark(-80, 2000, GREEN, 5, "harbor"), ndFar = mark(-600, 2000, GREEN, 7, "harbor");
  const bcn = { ...mark(60, 2500, RED, 6, "harbor"), fixed: true };      // (a beacon: no circle, and no buoy without one)
  const ins = mark(8, 1500, RED, 10, "harbor", 15);                      // (her route passes 8 m off it: inside its circle)
  const ms = [near, far, w1, w2, nd, ndFar, bcn, ins];
  const c = W.circleKo(model({ marks: ms, points: ms.map(chanPt) }), BUF, 0);
  const route = [LL([{ e: 0, n: 0 }, { e: 0, n: 3000 }])];
  const s = W.circlesSaid(route, [], F, c, 0), cl = W.circlesSaid([], route, F, c, 2, 1);
  const none = W.circlesSaid(route, [], F, W.circleKo(model({ marks: [nd], points: [chanPt(nd)] }), BUF, 0), 0);
  check("13. THE PLAN SAYS: the circled buoys within CIRCLE_NEAR_M (" + W.CIRCLE_NEAR_M + " m) of her route that it passes "
        + "OUTSIDE - and those it passes inside, counted apart (MEASURED on the route: the review, 2026-12-03) - the ones "
        + "passed as points there by name, nearest first, and those with no charted depth; the legs planned on today's "
        + "model counted, and how many of them for a buoy's other side; where no buoy has a depth at all (a world with no "
        + "depth areas) nothing",
        () => s.kept === 1 && s.inside === 1 && s.waived.map((q) => q.name).join("|") === "harbor 8|harbor 1" && s.noDepth === 1
              && s.closed === 0 && s.side === 0 && cl.closed === 2 && cl.side === 1 && cl.kept === 0 && cl.inside === 0
              && cl.waived.length === 0 && cl.noDepth === 1 && none === null && s.nearM === 200,
        () => JSON.stringify(s) + "; closed " + JSON.stringify(cl) + "; no depths " + JSON.stringify(none));
}
{
  const grabFn = (name) => { const st = H.indexOf("function " + name + "("); let k = H.indexOf("{", st), dp = 0;
    for (;;) { const c = H[k]; if (c === "{") dp++; else if (c === "}") { dp--; if (!dp) break; } k++; } return H.slice(st, k + 1); };
  // eslint-disable-next-line no-eval
  const offshoreWhy = eval("(" + grabFn("offshoreWhy") + ")");
  const seven = "ABCDEFG".split("").map((c, i) => ({ name: "Buoy " + c, m: i * 10, why: i < 4 ? "the shore or a danger" : "her start or end" }));
  const w = offshoreWhy({ circles: { nearM: 200, kept: 3, inside: 1, waived: [{ name: "Harbor 5", m: 20, why: "another buoy" }], noDepth: 2, closed: 1, side: 0 } });
  const one = offshoreWhy({ circles: { nearM: 200, kept: 1, inside: 0, waived: seven, noDepth: 1, closed: 3, side: 1 } });
  const ends = offshoreWhy({ circles: { nearM: 200, kept: 0, inside: 0, waived: [{ name: "Mooring 1", m: 5, why: "her start or end" }], noDepth: 0, closed: 3, side: 3 } });
  const nil = offshoreWhy({ circles: null });
  check("14. THE INTENT CARD: the circles kept (a lane line); the buoys passed INSIDE their circles; the buoys passed as points "
        + "by name - the nearest five and the rest counted - and why, as the waiver gave it (water a circle would close, her "
        + "route starting or ending among them); the legs planned on today's model, and why (no way outside the circles found, "
        + "or one that passed a buoy on its other side); and the buoys with no charted depth (warnings)",
        () => w.length === 5 && w[0].t === "lane" && /^3 buoys within 200 m of her route passed outside their watch circle - /.test(w[0].s)
              && w[1].t === "warn" && /^1 buoy within 200 m of her route passed INSIDE its watch circle - check/.test(w[1].s)
              && w[2].t === "warn" && /^1 buoy passed at the usual distance from its charted position, not outside its watch circle - Harbor 5 - a circle there would close water she could use; check/.test(w[2].s)
              && w[3].t === "warn" && /^no way outside the watch circles was found: planned with every buoy a point/.test(w[3].s)
              && w[4].t === "warn" && /^2 buoys near her route with no charted depth: passed as points, with no watch circle/.test(w[4].s)
              && one.length === 5 && /^1 buoy within 200 m of her route passed outside its watch circle/.test(one[0].s)
              && /Buoy A, Buoy B, Buoy C, Buoy D, Buoy E and 2 more - a circle there would close water she could use, or her route starts or ends among them; check/.test(one[1].s)
              && /^on 2 legs, no way outside the watch circles was found/.test(one[2].s)
              && /^the way outside the watch circles passed a buoy on its other side: planned with every buoy a point/.test(one[3].s)
              && /^1 buoy near her route with no charted depth: passed as a point/.test(one[4].s)
              && ends.length === 2 && /Mooring 1 - her route starts or ends among them; check/.test(ends[0].s)
              && /^on 3 legs, the way outside the watch circles passed a buoy on its other side/.test(ends[1].s) && nil.length === 0,
        () => JSON.stringify(w.map((x) => x.t + ": " + x.s.slice(0, 80))) + " | " + JSON.stringify(one.map((x) => x.s.slice(0, 60)))
              + " | " + JSON.stringify(ends.map((x) => x.s.slice(0, 70))));
}

// ── 15-21. THE REVIEW OF 2026-12-03 ─────────────────────────────────────────────────────────────────────────────────
{
  // ⚠ A red channel 80 m off a shore to the west, open water to the east (shoal water no keep-out): the reds in 35 m of
  // water, a Go-To up it at a 25 m standoff. Their circles would leave 45 m to the shore, under the 54 m two passes need
  // there; kept, the plan went round the OUTSIDE of all six reds - each on her wrong hand.
  const reds = [400, 900, 1400, 1900, 2400, 2900].map((n, i) => mark(30, n, RED, 2 * i + 2, "harbor", 35));
  const ko = model({ polys: [land(rect(-3000, -1000, -50, 6000)), land(rect(2000, -1000, 3000, 6000))], marks: reds, points: reds.map(chanPt) });
  chart(ko);
  const A = ll(0, 0), B = ll(0, 3300);
  const plan = P.planNogoRoute(A, B, { ...O, standoffM: 25 });
  const xs = plan.route ? reds.map((m) => offOf(toEN([A, ...plan.route]), m)) : [];
  const tp = P.routePlan(A, [B], true, 25);
  const xt = tp.route ? reds.map((m) => offOf(toEN([A, ...tp.route]), m)) : [];
  const c = W.circleKo(ko, BUF, 25);
  check("15. A RED CHANNEL BESIDE A SHORE, OPEN WATER BEYOND THE REDS: their circles would close the channel at a 25 m standoff, "
        + "and are points again - every red left to starboard by a Go-To and by a transit, none wrong (the review, 2026-12-03: "
        + "with the circles kept, the plan went round the outside of all six, each on her wrong hand)",
        () => xs.length === 6 && xs.every((x) => x > 0) && plan.how && plan.how.marks.wrong === 0
              && xt.length === 6 && xt.every((x) => x > 0) && tp.how && tp.how.marks.wrong === 0
              && c.circles.items.every((it) => it.waived === "the shore or a danger")
              && plan.circles && plan.circles.waived.length === 6,
        () => "Go-To " + xs.map(f1).join(", ") + " (wrong " + (plan.how && plan.how.marks.wrong) + "); transit " + xt.map(f1).join(", ")
              + " (wrong " + (tp.how && tp.how.marks.wrong) + "); waived " + c.circles.items.map((it) => it.waived).join("/"));
  // ⚠ AND WHATEVER THE WAIVER MISSES, NEVER TO A BUOY'S OTHER SIDE (legCircled): the same world, the reds' circles forced
  // on in a hand-made circles' model - the circles' leg goes round the outside of the reds, today's leg up the channel
  const koC = { ...ko, points: ko.points.map((p) => ({ ...p, r: 35, circle: true })),
                circleR: new Map(reds.map((m) => [W.circleKey(m), 35])) };
  const got = P.legCircled(A, B, F, ko, koC, 25);
  const legX = got ? reds.map((m) => offOf(toEN([A, ...got.leg]), m)) : [];
  const round = [A, ll(200, 200), ll(200, 3100), B], up = [A, B];
  check("16. ... AND WHATEVER THE WAIVER MISSES, THE CIRCLES NEVER TAKE HER TO A BUOY'S OTHER SIDE: with the reds' circles "
        + "forced on, the circles' leg round the outside of them is refused for today's, up the channel (`side`); a mark "
        + "between two routes is found, and none between two that pass it on one side",
        () => got && got.ko === ko && got.side === true && legX.every((x) => x > 0)
              && P.sidesSwapped(up, round, F, ko) === true && P.sidesSwapped(up, [A, ll(-20, 1500), B], F, ko) === false,
        () => (got ? "today's " + (got.ko === ko) + ", side " + got.side + ", reds " + legX.map(f1).join(", ") : "no leg")
              + "; round " + P.sidesSwapped(up, round, F, ko) + ", same side " + P.sidesSwapped(up, [A, ll(-20, 1500), B], F, ko));
}
{
  // ... AND THE PLANNERS SAY IT: reds 2 and 4 up a channel in 20 m of water, a special-purpose buoy 45 m west of red 2 in
  // 20 m, a shore 25 m west of that, open water east. As points her way passes between red 2 and the special, 45 m
  // apart; as circles 5 m are left there and 5 m by the shore, and the circles' way is east of red 2 - its other side.
  // Nothing is waived: red 2's rays meet nothing within reach (the special a circle, the shore 70 m off), the special has
  // open water on one side.
  const red = mark(0, 1000, RED, 2, "harbor", 20), red4 = mark(0, 1500, RED, 4, "harbor", 20);
  const sp = aid(-45, 1000, "special", { cls: "Buoy_Special_Purpose_General_point", depthM: 20, name: "Spec S" });
  const ko = model({ polys: [land(rect(-3000, -1000, -70, 3000))], marks: [red, red4], points: [chanPt(red), chanPt(red4), pointOf(sp)], aids: [sp] });
  chart(ko);
  const c = W.circleKo(ko, BUF, 0);
  const A = ll(-20, 0), B = ll(-20, 2000);
  const plan = P.planNogoRoute(A, B, O), tp = P.routePlan(A, [B], true, 0);
  const xs = plan.route ? [red, red4].map((m) => offOf(toEN([A, ...plan.route]), m)) : [];
  const xt = tp.route ? [red, red4].map((m) => offOf(toEN([A, ...tp.route]), m)) : [];
  check("16b. ... AND A GO-TO AND A TRANSIT SAY IT: where the circles' only way is round a red's other side and nothing is "
        + "waived, both planners lay the leg with every buoy a point - both reds to starboard, none wrong - and say it was "
        + "for a buoy's other side (`side`)",
        () => !itemAt(c, red).waived && !itemAt(c, sp).waived && xs.length === 2 && xs.every((x) => x > 0) && plan.how.marks.wrong === 0
              && plan.circles && plan.circles.closed === 1 && plan.circles.side === 1
              && xt.length === 2 && xt.every((x) => x > 0) && tp.how.marks.wrong === 0 && tp.circles && tp.circles.closed === 1
              && tp.circles.side === 1,
        () => "Go-To " + xs.map(f1).join(", ") + " said " + JSON.stringify(plan.circles) + "; transit " + xt.map(f1).join(", ")
              + " said " + JSON.stringify(tp.circles));
}
{
  // two special-purpose buoys 55 m apart in open water, in 20 m of water, a Go-To between them: no gate - each passed
  // outside its circle (as a pair they were points, and she passed one 6 m off)
  const a = aid(0, 1000, "special", { cls: "Buoy_Special_Purpose_General_point", depthM: 20, name: "Spec A" });
  const b = aid(55, 1000, "special", { cls: "Buoy_Special_Purpose_General_point", depthM: 20, name: "Spec B" });
  chart(model({ points: [pointOf(a), pointOf(b)], aids: [a, b] }));
  const A = ll(20, 0), B = ll(20, 2000);
  const plan = P.planNogoRoute(A, B, O);
  const da = plan.route ? Math.abs(offOf(toEN([A, ...plan.route]), a)) : 0, db = plan.route ? Math.abs(offOf(toEN([A, ...plan.route]), b)) : 0;
  check("17. TWO BUOYS IN OPEN WATER ARE NO GATE: special-purpose buoys 55 m apart in 20 m of water, her way between them - "
        + "each passed outside its circle, and the plan says both kept",
        () => da >= 20 - 0.5 && db >= 20 - 0.5 && plan.circles && plan.circles.kept === 2 && plan.circles.waived.length === 0,
        () => "Spec A " + f1(da) + " m, Spec B " + f1(db) + " m; said " + JSON.stringify(plan.circles));
}
{
  // ⚠ HER START AND HER END: a mooring field about her berth - two moorings 30 m apart, 20 m about, her berth between
  // them - and a red on the way there. The moorings are points on this passage; the red's circle stands.
  const m1 = aid(-15, 3000, "mooring", { cls: "Mooring_Warping_Facility_point", depthM: 5, name: "Mooring 1" });
  const m2 = aid(15, 3000, "mooring", { cls: "Mooring_Warping_Facility_point", depthM: 5, name: "Mooring 2" });
  const red = mark(40, 1500, RED, 2, "harbor", 15);
  const ko = model({ marks: [red], points: [chanPt(red), pointOf(m1), pointOf(m2)], aids: [m1, m2] });
  chart(ko);
  const A = ll(0, 0), B = ll(0, 3000);
  const plan = P.planNogoRoute(A, B, O);
  const tp = P.routePlan(A, [B], true, 0);
  const e = W.circleEnds(W.circleKo(ko, BUF, 0), [F.toEN(A), F.toEN(B)]);
  const xr = plan.route ? offOf(toEN([A, ...plan.route]), red) : 0;
  check("18. A CIRCLE ABOUT HER START OR HER END IS A POINT ON THAT PASSAGE (circleEnds): two moorings either side of her berth "
        + "are passed as points, said 'her start or end'; a red on her way stays a circle, passed outside it; the plan is "
        + "not handed to today's model for the moorings (no leg closed); a transit's the same",
        () => itemAt(e, m1).waived === "her start or end" && itemAt(e, m2).waived === "her start or end" && !itemAt(e, red).waived
              && R.markCircleR(e, red) === 15 && R.markCircleR(e, m1) === 0 && plan.route && plan.circles && plan.circles.closed === 0
              && plan.circles.waived.length === 2 && plan.circles.waived.every((q) => q.why === "her start or end")
              && plan.circles.kept === 1 && xr >= D + 15 - 0.5
              && tp.unroutable.length === 0 && tp.circles && tp.circles.closed === 0 && tp.circles.waived.length === 2
              && tp.circles.waived.every((q) => q.why === "her start or end"),
        () => "moorings " + itemAt(e, m1).waived + "/" + itemAt(e, m2).waived + ", red " + itemAt(e, red).waived + " (" + f1(xr)
              + " m); said " + JSON.stringify(plan.circles) + "; transit said " + JSON.stringify(tp.circles));
}
{
  // ⚠ THE ORDER AT A STANDOFF (passage.js planNogoRoute `at`): a basin out through a 100 m gap with a mooring in the middle
  // of it (never waived, 23 m about in 8 m of water). At a 15 m standoff the points leave 50 m each side - room - and the
  // circles 27 m - none; at the buffer the circles leave room. Today's model at the standoff comes BEFORE the circles at
  // the buffer.
  const M0 = aid(0, 500, "mooring", { cls: "Mooring_Warping_Facility_point", depthM: 8, name: "Mooring M1" });
  const walls = [land(rect(-3000, 450, -50, 550)), land(rect(50, 450, 3000, 550)),
                 land(rect(-3100, -500, -3000, 550)), land(rect(3000, -500, 3100, 550)), land(rect(-3100, -600, 3100, -500))];
  chart(model({ polys: walls, points: [pointOf(M0)], aids: [M0] }));
  const A = ll(0, 0), B = ll(0, 1000);
  const plan = P.planNogoRoute(A, B, { ...O, standoffM: 15 });
  const tp = P.routePlan(A, [B], true, 15);
  check("19. AT A STANDOFF, TODAY'S MODEL AT THE STANDOFF COMES BEFORE THE CIRCLES AT THE BUFFER: out through a 100 m gap with "
        + "a mooring in it, at a 15 m standoff - the leg is found at the standoff with the mooring a point (not inside the "
        + "standoff), and said as a leg planned on today's model; a transit's leg the same",
        () => plan.route && !plan.error && plan.insideStandoff === false && plan.circles && plan.circles.closed === 1
              && tp.unroutable.length === 0 && tp.insideStandoff === 0 && tp.circles && tp.circles.closed === 1,
        () => (plan.error || "routed") + ", insideStandoff " + plan.insideStandoff + ", said " + JSON.stringify(plan.circles)
              + "; transit insideStandoff " + tp.insideStandoff + ", said " + JSON.stringify(tp.circles));
}
{
  // ⚠ WHAT A CLOSED LEG COSTS: check 11's basin (a mooring in a 50 m gap closes it) in calm water. The circles' search
  // climbed its whole escape ladder before it failed - 6.5 s where today's found the leg in 30 ms. Searched by its regions
  // alone (legPath `regions`: the fine and the two wider, no escape ladder) it costs a moment.
  const M0 = aid(0, 500, "mooring", { cls: "Mooring_Warping_Facility_point", depthM: 5, name: "Mooring M1" });
  const M00 = aid(0, 500, "mooring", { cls: "Mooring_Warping_Facility_point", name: "Mooring M1" });
  const walls = [land(rect(-3000, 450, -25, 550)), land(rect(25, 450, 3000, 550)),
                 land(rect(-3100, -500, -3000, 550)), land(rect(3000, -500, 3100, 550)), land(rect(-3100, -600, 3100, -500))];
  const A = ll(0, 0), B = ll(0, 1000);
  chart(model({ polys: walls, points: [pointOf(M00)], aids: [M00] }));
  let t0 = Date.now(); P.planNogoRoute(A, B, O); const tP = Date.now() - t0;
  chart(model({ polys: walls, points: [pointOf(M0)], aids: [M0] }));
  t0 = Date.now(); const plan = P.planNogoRoute(A, B, O); const tC = Date.now() - t0;
  check("20. A LEG THE CIRCLES CLOSE COSTS A MOMENT, NOT THE ESCAPE LADDER: the basin closed by its mooring's swing circle is "
        + "planned in no more than three times today's plan and 3 s (6.5 s before; today's 30 ms)",
        () => plan.route && plan.circles && plan.circles.closed === 1 && tC <= 3 * tP + 3000,
        () => "with circles " + tC + " ms, today's " + tP + " ms");
}
{
  // ⚠ AND BOTH WIDER REGIONS (the replay of his RTH, 2026-12-03): searched by the fine region and ONE wider (2,700 m), his
  // RTH's leg on the circles' model was not found - it is, in the 8,100 m region - and the leg was laid on today's model
  // past four buoys inside their circles. Here the mooring's swing closes the basin's mouth and the only other way out is
  // a gap 3.6 km along the wall: outside the 2,700 m region, inside the 8,100 m.
  const M0 = aid(0, 500, "mooring", { cls: "Mooring_Warping_Facility_point", depthM: 5, name: "Mooring M1" });
  const walls = [land(rect(-3900, 450, -25, 550)), land(rect(25, 450, 3400, 550)), land(rect(3800, 450, 3900, 550)),
                 land(rect(-4000, -500, -3900, 550)), land(rect(3900, -500, 4000, 550)), land(rect(-4000, -600, 4000, -500))];
  chart(model({ polys: walls, points: [pointOf(M0)], aids: [M0] }));
  const plan = P.planNogoRoute(ll(0, 0), ll(0, 1000), O);
  const far = plan.route ? Math.max(...toEN(plan.route).map((q) => q.e)) : NaN;
  check("20b. ...AND A LEG FOUND ONLY IN THE WIDEST REGION IS THE CIRCLES' LEG: the basin's mouth closed by its mooring's swing "
        + "circle, she leaves by the gap 3.6 km along the wall (outside the 2,700 m region), not past the mooring on today's model",
        () => plan.route && !(plan.circles && plan.circles.closed) && far > 3400,   // (no circled buoy near the route: said null)
        () => (plan.error || "routed") + ", farthest east " + f1(far) + " m, said " + JSON.stringify(plan.circles));
}

// ── 21-24. THE SIMULATOR'S BUOYS (2026-12-04, his pick "Buoys drift in the sim"; sim_buoys.py, tests/sim_buoys.py) ───
// The chart page sends the simulator its model's floating buoys (simBuoyList), draws where the stream has laid them and
// says a strike on the banner (the page's simBuoysTick / simBuoyStrikeSay / drawSimBuoys, lifted from asv.html and run
// here). Her passes had a Buoys row on the Mission Status card; it was taken off at the operator's word ("Remove buoys
// from mission status"), and 23b holds that it stays off.
{
  const ko = model({
    marks: [mark(0, 0, RED, 4, "R", 12), mark(50, 0, GREEN, 3, "G", 200), { ...mark(100, 0, RED, 6, "R", 9), fixed: true },
            mark(150, 0, RED, null, "", null)],
    aids: [aid(0, 0, "special", { name: "SPOT", depthM: 12 }), aid(200, 0, "mooring", { name: "MOOR", depthM: 10 }),
           aid(250, 0, "safe-water", { name: "PI", depthM: 30 }), aid(300, 0, "isolated", { floating: false, name: "ROCK" })],
  });
  const L = W.simBuoyList(ko, F);
  const by = (nm) => L.find((q) => q.name === nm);
  const ll0 = F.fromEN(0, 0);
  check("21. THE SIMULATOR'S BUOYS: every floating buoy once - a lateral buoy and a floating aid at the same place are one "
        + "(its mark's name), no beacon, no aid that does not float; each at its charted position",
        () => L.length === 5 && by("R 4") && !by("SPOT") && !by("R 6") && !by("ROCK")
              && Math.abs(by("R 4").lat - ll0.lat) < 1e-6 && Math.abs(by("R 4").lon - ll0.lon) < 1e-6,
        () => JSON.stringify(L.map((q) => [q.name, q.r])));
  check("21b. ... each with its OWN watch circle: its charted depth, 80 m at most; a mooring buoy's without the line and the "
        + "craft; no depth, no circle (0); no name, null",
        () => by("R 4").r === 12 && by("G 3").r === 80 && by("MOOR").r === 10 && by("PI").r === 30
              && L.some((q) => q.name === null && q.r === 0),
        () => JSON.stringify(L.map((q) => [q.name, q.r])));
}
// (the page's own functions, lifted with their declarations into a world with a fetch, a chart and a top bar of stubs)
function fnText(name) {
  const i = H.indexOf("\nfunction " + name + "(");
  if (i < 0) throw new Error("no function " + name + " in the page");
  let j = H.indexOf("{", i), d = 0;
  for (let k = j; k < H.length; k++) { if (H[k] === "{") d++; else if (H[k] === "}" && --d === 0) return H.slice(i + 1, k + 1); }
  throw new Error("unbalanced " + name);
}
const declOf = (re) => { const m = H.match(re); if (!m) throw new Error("no declaration " + re); return m[0]; };
function pageWorld(env) {
  const decls = [declOf(/const SIM_BUOYS_RETRY_MS = [^;]+;/), declOf(/let simBuoysSent = [^;]+;/), declOf(/let simBuoyStrikesSeen = [^;]+;/)];
  const names = ["simBuoysTick", "simBuoyTrue", "simBuoyStrikeSay", "drawSimBuoys"];
  const keys = Object.keys(env);
  const body = decls.join("\n") + "\n" + names.map(fnText).join("\n") + "\nreturn {" + names.join(", ")
             + ", get S(){ return S; }, set S(v){ S = v; } };";
  return new Function(...keys, "let S = null;\n" + body)(...keys.map((k) => env[k]));
}
(async () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const posts = [];
  let answer = 200;
  const ko1 = model({ marks: [mark(0, 0, RED, 4, "R", 12)] }), ko2 = model({ marks: [mark(0, 0, RED, 4, "R", 12)] });
  const ko3 = model({ marks: [mark(0, 0, RED, 4, "R", 12), mark(60, 0, GREEN, 5, "G", 8)] });
  const nogoW = { ready: true, ko: ko1, frame: F };
  const env = (role) => ({ UIROLE: role, nogo: nogoW, simBuoyList: W.simBuoyList, logHeaders: () => ({}), M_PER_DEG_LAT: 111320,
    fetch: (url, o) => { posts.push({ url, body: JSON.parse(o.body) }); return Promise.resolve({ ok: answer === 200, status: answer }); },
    console: { warn() {}, error() {} }, Date, $: () => null, showBanner() {}, ctx: null });
  const P1 = pageWorld(env("main")), PC = pageWorld(env("controls"));
  PC.simBuoysTick({ mode: "sim", boot_id: "b1" }); await tick();
  P1.simBuoysTick({ mode: "tcp", boot_id: "b1" }); await tick();
  check("22. SENT FROM A CHART PAGE IN THE SIMULATOR ONLY: the controls window and a real link send nothing",
        () => posts.length === 0, () => posts.length + " sent");
  P1.simBuoysTick({ mode: "sim", boot_id: "b1" }); await tick();
  const sent1 = posts.length;
  P1.simBuoysTick({ mode: "sim", boot_id: "b1" }); await tick();
  nogoW.ko = ko2; P1.simBuoysTick({ mode: "sim", boot_id: "b1" }); await tick();
  check("22b. ... once a model is built: to /api/sim/buoys, its list; the same model, or a model built again with the same "
        + "buoys, sends nothing more",
        () => sent1 === 1 && posts[0].url === "/api/sim/buoys" && posts[0].body.buoys.length === 1
              && posts[0].body.buoys[0].name === "R 4" && posts.length === 1,
        () => posts.length + " sent: " + JSON.stringify(posts.map((p) => p.body.buoys.length)));
  P1.simBuoysTick({ mode: "sim", boot_id: "b2" }); await tick();
  nogoW.ko = ko3; P1.simBuoysTick({ mode: "sim", boot_id: "b2" }); await tick();
  check("22c. ... the console restarted (a new boot id): sent again; a model with another buoy: sent again",
        () => posts.length === 3 && posts[2].body.buoys.length === 2, () => posts.length + " sent");
  answer = 500;
  nogoW.ko = model({ marks: [mark(0, 0, RED, 4, "R", 13)] });
  P1.simBuoysTick({ mode: "sim", boot_id: "b2" }); await tick();
  answer = 200;
  P1.simBuoysTick({ mode: "sim", boot_id: "b2" }); await tick();
  check("22d. ... a send that fails is not tried again before SIM_BUOYS_RETRY_MS (15 s)",
        () => posts.length === 4, () => posts.length + " sent");
  // a strike, on the banner
  const banners = [], asked = [];
  const PS = pageWorld({ ...env("main"), $: (q) => { asked.push(q); return null; }, showBanner: (t) => banners.push(t) });
  const pass = (n, hull, strike) => ({ name: "R 8", hull_m: hull, chart_hull_m: 14, off_m: 9.5, r_m: 12, strike, n });
  const fr = (sb, mode) => ({ mode: mode || "sim", status: { sim_buoys: sb } });
  PS.simBuoyStrikeSay(fr({ held: 3, passes: 1, strikes: 1, last: [pass(1, 0.4, true)] }));
  const opened = banners.length;
  PS.simBuoyStrikeSay(fr({ held: 3, passes: 2, strikes: 1, last: [pass(1, 0.4, true), pass(2, 8.2, false)] }));
  const passed = banners.length;
  PS.simBuoyStrikeSay(fr({ held: 3, passes: 3, strikes: 2, last: [pass(2, 8.2, false), pass(3, 0.2, true)] }));
  const struck = banners.slice();
  // the simulator put down again counts from nothing: said of no strike that was, and of the next one that is
  PS.simBuoyStrikeSay(fr({ held: 3, passes: 0, strikes: 0, last: [] }));
  const again = banners.length;
  PS.simBuoyStrikeSay(fr({ held: 3, passes: 1, strikes: 1, last: [pass(1, 0.3, true)] }));
  const afterReset = banners.length;
  PS.simBuoyStrikeSay(fr({ held: 3, passes: 2, strikes: 2, last: [pass(2, 0.1, true)] }, "tcp"));
  PS.simBuoyStrikeSay(fr({ held: 0, passes: 2, strikes: 2, last: [pass(2, 0.1, true)] }));
  check("23. A STRIKE IS SAID ON THE BANNER: a page opened after a strike says nothing of it, a pass that is no strike says "
        + "nothing, a strike after says it once, with the buoy and how far the stream had laid it; a count that falls starts "
        + "over; a real link, and a simulator holding no buoys, say nothing",
        () => opened === 0 && passed === 0 && struck.length === 1
              && /SHE STRUCK R 8 where the stream had laid it, 9\.5 m off its charted position/.test(struck[0])
              && again === 1 && afterReset === 2 && banners.length === 2,
        () => JSON.stringify({ opened, passed, again, afterReset, banners }));
  const card = H.slice(H.indexOf('<div class="vcard" id="vcard">'), H.indexOf('id="v_nogo"'));
  check("23b. ... and the Mission Status card has no Buoys row: none in its markup, none written by the page, and no pill "
        + "on the top bar (whose rows stay steady)",
        () => card.length > 500 && !/Buoys|r_buoys|v_buoys/.test(card) && !/[#"]r_buoys|[#"]v_buoys/.test(H) && asked.length === 0
              && !/buoyPill/.test(H.slice(H.indexOf('<div class="topbar">'), H.indexOf('<div class="controls">'))),
        () => JSON.stringify({ card: card.length, asked, named: (H.match(/[#"][rv]_buoys/g) || []).length }));
  // the drawing
  const arcs = [];
  const ctx = { save() {}, restore() {}, setLineDash() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
                arc: (x, y) => arcs.push([x, y]) };
  const PD = pageWorld({ ...env("main"), ctx });
  const toScreen = (lat, lon) => ({ x: lon * 1e5, y: -lat * 1e5 });
  PD.S = fr({ held: 1, off: [[43.07, -70.71, 20, 0], [43.07, -70.71, NaN, 0]] }, "tcp");
  PD.drawSimBuoys(toScreen);
  const realArcs = arcs.length;
  PD.S = fr({ held: 1, off: [[43.07, -70.71, 20, 0], [43.07, -70.71, NaN, 0]] });
  PD.drawSimBuoys(toScreen);
  const want = toScreen(43.07, -70.71 + 20 / (111320 * Math.cos(43.07 * Math.PI / 180)));
  check("24. DRAWN WHERE IT LIES: a ring 20 m east of the charted position, in the simulator only; a buoy that is not "
        + "numbers is not drawn",
        () => realArcs === 0 && arcs.length === 1 && Math.abs(arcs[0][0] - want.x) < 1e-6 && Math.abs(arcs[0][1] - want.y) < 1e-6,
        () => JSON.stringify({ realArcs, arcs, want }));
  check("24b. ... and the page calls them: the post and the strike's word on each frame, the drawing over the chart's marks",
        () => /try\{ simBuoysTick\(s\); simBuoyStrikeSay\(s\); \}catch/.test(H) && /drawMarks\(toScreen\);\n\s*drawSimBuoys\(toScreen\);/.test(H)
              && /import \{ simBuoyList \} from "\/static\/js\/watchcircles\.js";/.test(H));
})().then(() => {
  console.log(fails ? "\n" + fails + " CHECK(S) FAILED of " + ran : "\nall " + ran + " checks passed");
  process.exit(fails ? 1 : 0);
});
