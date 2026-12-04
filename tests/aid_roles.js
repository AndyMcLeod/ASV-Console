// tests/aid_roles.js - AIDS TO NAVIGATION ARE READ BY ROLE (2026-12-03, static/js/aids.js): phase 1 of "chart first,
// buoys by role".
//
// Andy: "A mid-channel marker (also called a safe water or fairway buoy) marks the center of a safe passage with navigable
// water all around it, whereas other buoys mark channel edges, hazards, rules, or tie-up spot. Most of your path planning
// is treating buoys as edge markers and you are mostly correct, but this should be considered." Before this, every aid
// that is not a lateral mark arrived as one role (`hazard_point`) and the channel lanes read every one of them as the
// BANK: a safe-water buoy in the middle of a channel made the banks' lane see a narrow channel beside it. Now each aid is
// tagged by its chart class (aidRole, ko.aids, the keep-out points' `role`); a safe-water mark is never a wall
// (markNotWall) and, where a channel is about it, is kept close to PORT whichever way she runs (routing.js markPassRoute,
// his call: "keep it close to port"); a special-purpose mark near her route is named on the Intent card (specialNear).
//
// Synthetic worlds in a plane about the Piscataqua's latitude; no chart data.
//
//   node tests/aid_roles.js      # exit 0 = pass, 1 = fail   (stdlib Node)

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
const A = require(JS("aids.js"));
const R = require(JS("routing.js"));
const K = require(JS("keepouts.js"));
const G = require(JS("geodesy.js"));
const P = require(JS("passage.js"));
const { bbOf } = require(JS("geometry.js"));
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8").split("\r\n").join("\n");
const SRC = (f) => fs.readFileSync(JS(f), "utf8").split("\r\n").join("\n");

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
const BUF = 3, RED = 1, GREEN = -1;                // CATLAM's hand: starboard-hand marks are red in these waters
const D = R.MARK_PASS_M(BUF, 0);                   // a close pass (10 m at a 3 m buffer)
const rect = (e0, n0, e1, n1) => [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }];
const land = (ring) => ({ ring, bb: bbOf(ring), kind: "land" });
const mark = (e, n, side, num, sys) => ({ e, n, side, num, sys });
const model = (o) => ({ polys: o.polys || [], lines: [], points: o.points || [], marks: o.marks || [],
                        sys: K.markSystems(o.marks || []), chans: o.chans || [], restricted: [], aids: o.aids || [] });
// an aid as buildKeepouts lists it, and the keep-out point it makes
const aid = (e, n, role, extra) => ({ e, n, role, floating: true, cls: "Buoy_Safe_Water_point", ...(extra || {}) });
const pointOf = (a) => ({ e: a.e, n: a.n, r: 0, kind: "a charted hazard", cls: a.cls, role: a.role, floating: a.floating });
// Where a mark lies off a track: + to STARBOARD of her direction of travel, at the nearest point. Written here from the
// cross product, not taken from the module, so the hand is checked against something outside the code.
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
const same = (a, b) => a.length === b.length && a.every((p, i) => Math.abs(p.lat - b[i].lat) < 1e-9 && Math.abs(p.lon - b[i].lon) < 1e-9);

console.log("Aids to navigation read by role:");

// ── 1-3. THE ROLES, FROM THE CHART'S CLASSES ─────────────────────────────────────────────────────────────────────
const feat = (role, cls, e, n, props) => { const q = ll(e, n);
  return { role, cls, props: props || {}, geometry: { type: "Point", coordinates: [q.lon, q.lat] } }; };
{
  const r = (cls, props) => A.aidRole({ cls, props: props || {} });
  const want = [
    ["Buoy_Lateral_point", { CATLAM: 1 }, "lateral", true], ["Beacon_Lateral_point", { CATLAM: 2 }, "lateral", false],
    ["Buoy_Lateral_point", { CATLAM: 3 }, "junction", true], ["Beacon_Lateral_point", { CATLAM: 4 }, "junction", false],
    ["Buoy_Safe_Water_point", {}, "safe-water", true], ["Beacon_Safe_Water_point", {}, "safe-water", false],
    ["Buoy_Isolated_Danger_point", {}, "isolated-danger", true], ["Beacon_Cardinal_point", {}, "cardinal", false],
    ["Buoy_Special_Purpose_General_point", {}, "special", true], ["Beacon_Special_Purpose_General_point", {}, "special", false],
    ["Light_Float_point", {}, "light-float", true],
    ["Mooring_Warping_Facility_point", { CATMOR: 7 }, "mooring", true], ["Mooring_Warping_Facility_point", { CATMOR: "mooring buoy" }, "mooring", true],
  ];
  const got = want.map(([cls, p]) => r(cls, p));
  check("1. EACH AID'S ROLE FROM ITS CHART CLASS: lateral and junction (CATLAM 3/4) marks, safe-water, isolated-danger, "
        + "cardinal, special-purpose, a light float and a mooring buoy (CATMOR 7, or 'buoy' in its words); a buoy floats, a "
        + "beacon does not",
        () => got.every((g, i) => g && g.role === want[i][2] && g.floating === want[i][3]),
        () => got.map((g, i) => want[i][0].replace(/_point$/, "") + "=" + (g ? g.role + (g.floating ? "/floats" : "/fixed") : "null")).join(", "));
  check("2. ... AND NO ROLE FOR WHAT IS NO AID: a mooring dolphin (CATMOR 1), a mooring facility with no CATMOR, a rock, a "
        + "feature with no class; and every role is one of AID_ROLES",
        () => r("Mooring_Warping_Facility_point", { CATMOR: 1 }) === null && r("Mooring_Warping_Facility_point", {}) === null
              && r("Underwater_Awash_Rock_point", {}) === null && A.aidRole({ props: {} }) === null && A.aidRole(null) === null
              && got.every((g) => A.AID_ROLES.includes(g.role)) && A.AID_ROLES.length === 8);
}
{
  const feats = [
    feat("hazard_point", "Buoy_Safe_Water_point", 0, 500, { OBJNAM: "Harbor Entrance Lighted Whistle Buoy PH" }),
    feat("hazard_point", "Buoy_Isolated_Danger_point", 200, 500, {}),
    feat("hazard_point", "Buoy_Special_Purpose_General_point", -200, 500, { OBJNAM: "Cable Area Buoy A" }),
    feat("hazard_point", "Mooring_Warping_Facility_point", 400, 500, { CATMOR: 7 }),
    feat("hazard_point", "Mooring_Warping_Facility_point", -400, 500, { CATMOR: 1 }),
    feat("chan_mark", "Buoy_Lateral_point", 100, 900, { CATLAM: 2, OBJNAM: "Harbor Channel Buoy 2" }),
    feat("chan_mark", "Buoy_Lateral_point", -100, 900, { CATLAM: 3, OBJNAM: "Harbor Junction Buoy HC" }),
  ];
  const ko = K.buildKeepouts(F, feats, {}), off = K.buildKeepouts(F, feats, { enforce: { haz: false } });
  const roles = (list) => list.map((a) => a.role).sort().join(",");
  const sw = ko.aids.find((a) => a.role === "safe-water"), spPt = ko.points.find((p) => p.cls === "Buoy_Special_Purpose_General_point");
  check("3. THE MODEL LISTS THEM (ko.aids): every aid that is no lateral mark, with its role, whether it floats and its name - "
        + "the mooring dolphin not, the lateral marks not (they are ko.marks, a junction mark flagged as before); every "
        + "keep-out point an aid makes carries its role; and with the chart's hazards turned OFF the aids are listed all the "
        + "same (the safe water is not taken away with them)",
        () => roles(ko.aids) === "isolated-danger,mooring,safe-water,special" && sw.floating === true
              && sw.name === "Harbor Entrance Lighted Whistle Buoy PH" && spPt && spPt.role === "special"
              && ko.marks.map((m) => (m.junction ? "junction" : "lateral")).sort().join(",") === "junction,lateral"
              && roles(off.aids) === roles(ko.aids) && !off.points.some((p) => p.role === "safe-water"),
        () => "aids " + roles(ko.aids) + "; hazards off: " + roles(off.aids) + "; marks " + ko.marks.map((m) => (m.junction ? "junction" : "lateral")).join(",")
              + "; points' roles " + ko.points.map((p) => p.role || "-").join(","));
}

// ── 4. A MARK IS NOT A WALL ──────────────────────────────────────────────────────────────────────────────────────
check("4. A MARK IS NOT A WALL: a lateral mark (kind 'a channel buoy') and a safe-water mark are not; an isolated-danger, "
      + "cardinal or special-purpose mark, a rock, and nothing, are",
      () => A.markNotWall({ kind: "a channel buoy" }) && A.markNotWall({ kind: "a charted hazard", role: "safe-water" })
            && !A.markNotWall({ kind: "a charted hazard", role: "isolated-danger" }) && !A.markNotWall({ kind: "a charted hazard", role: "cardinal" })
            && !A.markNotWall({ kind: "a charted hazard", role: "special" }) && !A.markNotWall({ kind: "a charted hazard" })
            && !A.markNotWall(null));

// ── 5-8. A SAFE-WATER MARK IN A BUOYED CHANNEL IS KEPT CLOSE TO PORT ────────────────────────────────────────────
// A channel 600 m wide between two shores, buoyed in gates at 400 and 900 m and again at 2,600 and 3,100 m (numbered up
// the channel), and a safe-water buoy in its middle at 1,750 m. Her path runs up (or down) the middle, over the buoy.
const LATS = [mark(120, 400, RED, 2, "harbor"), mark(-120, 400, GREEN, 1, "harbor"), mark(120, 900, RED, 4, "harbor"),
              mark(-120, 900, GREEN, 3, "harbor"), mark(120, 2600, RED, 6, "harbor"), mark(-120, 2600, GREEN, 5, "harbor"),
              mark(120, 3100, RED, 8, "harbor"), mark(-120, 3100, GREEN, 7, "harbor")];
const LAT_PTS = LATS.map((m) => ({ e: m.e, n: m.n, r: 0, kind: "a channel buoy" }));
const SHORES = [land(rect(-2000, -1000, -300, 5000)), land(rect(300, -1000, 2000, 5000))];
const SW = aid(0, 1750, "safe-water", { name: "Mid Channel Buoy MC" });
const world = (aids, more) => model({ polys: SHORES, marks: LATS, points: [...LAT_PTS, ...aids.map(pointOf)], aids, ...(more || {}) });
const UP = [{ e: 0, n: 0 }, { e: 0, n: 3500 }], DOWN = [{ e: 0, n: 3500 }, { e: 0, n: 0 }];
const swOf = (r) => (r.marks || []).filter((k) => k.safeWater);
{
  const W = world([SW]);
  const up = R.markPassRoute(LL(UP), F, W, BUF, {}), down = R.markPassRoute(LL(DOWN), F, W, BUF, {});
  const xu = offOf(toEN(up.path), SW), xd = offOf(toEN(down.path), SW), ku = swOf(up)[0], kd = swOf(down)[0];
  const near = (x) => x <= -(D - 0.5) && x >= -(D + 5);
  check("5. A SAFE-WATER BUOY IN A BUOYED CHANNEL IS KEPT CLOSE TO PORT, BOUND UP THE CHANNEL AND BOUND DOWN IT: the marks "
        + "stage governs it (no hand read from a count: `keepStbd` false, brought close) and her route passes it a close pass "
        + "off (MARK_PASS_M) on her PORT hand both ways - just right of the middle, the two directions port to port",
        () => ku && kd && !ku.skip && !kd.skip && ku.keepStbd === false && kd.keepStbd === false && ku.pull && kd.pull
              && ku.want === D && near(xu) && near(xd),
        () => "the buoy " + f1(xu) + " m off bound up, " + f1(xd) + " m bound down (- = to port; want -" + D + "); governed "
              + JSON.stringify([ku, kd].map((k) => k && { skip: k.skip, keepStbd: k.keepStbd, pull: k.pull, want: k.want })));
  const lu = R.channelLaneRoute(LL(UP), F, W, BUF, {}), ld = R.channelLaneRoute(LL(DOWN), F, W, BUF, {});
  const yu = offOf(toEN(lu.route), SW), yd = offOf(toEN(ld.route), SW);
  check("6. ... AND THE ROUTE THAT SHIPS (the whole lane pipeline) keeps it so: on her port hand within a close pass both ways, "
        + "counted apart from the channel's marks - `safe` 1, `safeWrong` 0 - and no lateral mark counted wrong",
        () => near(yu) && near(yd) && lu.how.marks.safe === 1 && ld.how.marks.safe === 1
              && lu.how.marks.safeWrong === 0 && ld.how.marks.safeWrong === 0 && lu.how.marks.wrong === 0 && ld.how.marks.wrong === 0,
        () => "shipped: " + f1(yu) + " m bound up, " + f1(yd) + " m bound down; " + JSON.stringify(lu.how.marks));
  // a safe-water BEACON stands on a structure: kept to port at a port mark's berth, never brought close
  const BCN = aid(0, 1750, "safe-water", { floating: false, cls: "Beacon_Safe_Water_point" });
  const Wb = world([BCN]), bu = R.markPassRoute(LL(UP), F, Wb, BUF, {}), kb = swOf(bu)[0];
  const berth = R.MARK_PORT_BERTH * R.MARK_PASS_M(BUF, 0), xb = offOf(toEN(bu.path), BCN);
  check("7. A SAFE-WATER BEACON IS KEPT TO PORT AT A PORT MARK'S BERTH, NEVER BROUGHT CLOSE: it stands on a structure",
        () => kb && !kb.skip && kb.keepStbd === false && kb.pull === false && kb.m.fixed === true && kb.want === berth
              && xb <= -(berth - 1),
        () => "the beacon " + f1(xb) + " m off (berth " + berth + "); governed " + JSON.stringify(kb && { pull: kb.pull, want: kb.want, fixed: kb.m.fixed }));
  // a buoy the route already passes on her starboard hand is brought across to port (and its verdict is the hand)
  const STB = aid(40, 1750, "safe-water");
  const Ws = world([STB]), su = R.markPassRoute(LL(UP), F, Ws, BUF, {});
  const xs0 = offOf(toEN(LL(UP)), STB), xs1 = offOf(toEN(su.path), STB);
  const v = R.markVerdicts(LL(UP), F, su.marks), t = R.tallyMarks(v);
  check("8. ONE ON HER WRONG HAND IS SEEN TO: a safe-water buoy 40 m east of the middle, which her path up the middle "
        + "passes on her STARBOARD hand, is put on her port hand; asked of her path as it was, it counts `safeWrong` - not "
        + "a lateral mark's `wrong` - and the banner says so",
        () => xs0 > 0 && near(xs1) && t.safeWrong === 1 && t.safe === 0 && t.wrong === 0
              && /1 safe-water mark NOT kept to port/.test(P.offshoreNote({ marks: t })),
        () => "before " + f1(xs0) + " m, after " + f1(xs1) + " m; tally of the path as it was " + JSON.stringify(t));
  // close is judged on her PORT hand: 12 m to starboard is the wrong hand, 12 m to port is where she wants to be
  const wr = R.markPassRoute(LL([{ e: -12, n: 0 }, { e: -12, n: 3500 }]), F, W, BUF, {});
  const ok = R.markPassRoute(LL([{ e: 12, n: 0 }, { e: 12, n: 3500 }]), F, W, BUF, {});
  const xw = offOf(toEN(wr.path), SW), xo = offOf(toEN(ok.path), SW), ko = swOf(ok)[0];
  check("8b. CLOSE IS ASKED ON HER PORT HAND: a safe-water buoy 12 m to her starboard - near, on the wrong hand - is moved "
        + "to port; one 12 m to port - within a close pass of it - is left where it is",
        () => near(xw) && Math.abs(xo + 12) < 0.5 && ko && !ko.placed,
        () => "12 m to starboard: after " + f1(xw) + " m; 12 m to port: after " + f1(xo) + " m, moved " + !!(ko && ko.placed));
}

// ── 9-11. WHERE IT IS NOT GOVERNED ─────────────────────────────────────────────────────────────────────────────
{
  const Wo = model({ points: [pointOf(SW)], aids: [SW] });
  const r = R.markPassRoute(LL(UP), F, Wo, BUF, {}), k = swOf(r)[0];
  check("9. IN OPEN WATER WITH NO CHANNEL ABOUT IT IT IS LEFT ALONE: either side of it is good water - no move, no count",
        () => k && /no channel about it/.test(k.skip) && r.used === false && same(r.path, LL(UP)),
        () => "skip: " + (k && k.skip) + "; stage used " + r.used);
  // the channel's marks 1.6 km and more along her route from it: no channel about it there
  const FAR = aid(0, 2600, "safe-water");
  const near4 = LATS.filter((m) => m.n <= 900);
  const Wf = model({ polys: SHORES, marks: near4, points: [...near4.map((m) => ({ e: m.e, n: m.n, r: 0, kind: "a channel buoy" })), pointOf(FAR)], aids: [FAR] });
  const rf = R.markPassRoute(LL([{ e: 0, n: 0 }, { e: 0, n: 3500 }]), F, Wf, BUF, {}), kf = swOf(rf)[0];
  check("10. ... AND WHERE THE CHANNEL'S MARKS ARE MORE THAN MARK_NEIGHBOR_M ALONG HER ROUTE FROM IT",
        () => kf && /no channel about it/.test(kf.skip) && Math.abs(offOf(toEN(rf.path), FAR)) < 1,
        () => "skip: " + (kf && kf.skip) + "; passed " + f1(offOf(toEN(rf.path), FAR)) + " m off");
  // behind a spit of land: on other water
  const BEHIND = aid(80, 1750, "safe-water"), SPIT = land(rect(25, 1600, 45, 1900));
  const Wl = model({ polys: [...SHORES, SPIT], marks: LATS, points: [...LAT_PTS, pointOf(BEHIND)], aids: [BEHIND] });
  const rl = R.markPassRoute(LL(UP), F, Wl, BUF, {}), kl = swOf(rl)[0];
  check("10b. ... NOR ONE WITH LAND BETWEEN HER AND IT: it marks other water",
        () => kl && kl.skip === "land between",
        () => "skip: " + (kl && kl.skip));
  // in water the chart owns, the chart's lane governs it, as it does a lateral mark
  const CH = rect(-150, 1300, 150, 2200);
  const Wc = world([SW], { chans: [{ ring: CH, bb: bbOf(CH), charted: true }] });
  const lc = R.channelLaneRoute(LL(UP), F, Wc, BUF, {}), kc = swOf(lc)[0];
  check("11. IN A CHARTED CHANNEL THE CHART'S LANE GOVERNS: the mark is not moved for, nor counted - as a lateral mark there",
        () => kc && /charted channel/.test(kc.skip) && lc.how.marks.safe === 0 && lc.how.marks.safeWrong === 0 && lc.how.charted === true,
        () => "skip: " + (kc && kc.skip) + "; how.charted " + lc.how.charted + "; " + JSON.stringify(lc.how.marks)
              + "; passed " + f1(offOf(toEN(lc.route), SW)) + " m off");
}

// ── 12-13. NOT A BANK ───────────────────────────────────────────────────────────────────────────────────────────
// Two shores 200 m apart with no marks, and a buoy 20 m east of her path in the middle of it. Read as a bank (an
// isolated-danger buoy stands by a danger, and is one), it makes the banks' lane see a narrow channel between it and the
// shore; a safe-water buoy there is water, and the route is the one laid with no buoy there at all.
{
  const NARROW = [land(rect(-2000, -1000, -100, 5000)), land(rect(100, -1000, 2000, 5000))];
  const at = (role, cls) => { const a = aid(20, 1500, role, { cls }); return model({ polys: NARROW, points: [pointOf(a)], aids: [a] }); };
  const base = LL([{ e: 0, n: 0 }, { e: 0, n: 3000 }]);
  const none = R.channelLaneRoute(base, F, model({ polys: NARROW }), BUF, {});
  const sw = R.channelLaneRoute(base, F, at("safe-water", "Buoy_Safe_Water_point"), BUF, {});
  const iso = R.channelLaneRoute(base, F, at("isolated-danger", "Buoy_Isolated_Danger_point"), BUF, {});
  check("12. A SAFE-WATER BUOY IS NO BANK: in the middle of a reach between two shores it makes no narrow channel - the "
        + "route is the one laid with no buoy there - where an isolated-danger buoy in the same place does (the control: it "
        + "stands by a danger, and stays a bank)",
        () => same(sw.route, none.route) && sw.how.narrow === none.how.narrow && iso.how.narrow === true && none.how.narrow === false,
        () => "narrow: none " + none.how.narrow + ", safe-water " + sw.how.narrow + ", isolated-danger " + iso.how.narrow
              + "; safe-water route the same as none " + same(sw.route, none.route));
  // an offshore mark's danger: the safe-water mark is not one
  const m = { e: 0, n: 0 }, t = [0, 1];
  const od = (role) => R.offshoreDangerSide(m, t, { polys: [], lines: [], points: [{ e: 80, n: 0, r: 0, kind: "a charted hazard", role }] });
  check("13. NOR THE DANGER AN OFFSHORE MARK STANDS BY: a safe-water buoy 80 m abeam of an unnumbered mark says nothing of "
        + "which side its danger lies; an isolated-danger buoy there does (the control)",
        () => od("safe-water").side === 0 && od("isolated-danger").side === 1,
        () => "safe-water: side " + od("safe-water").side + "; isolated-danger: side " + od("isolated-danger").side);
}

// ── 14. EVERY WALL IS ONE RULE ──────────────────────────────────────────────────────────────────────────────────
{
  const rt = SRC("routing.js"), cf = SRC("channelfirst.js");
  const old = (s) => (s.match(/\.filter\(\((p|q)\) => \1\.kind !== 'a channel buoy'\)/g) || []).length;
  const uses = (s) => (s.match(/markNotWall\((p|q)\)/g) || []).length;
  check("14. EVERY LANE'S WALLS ARE THE ONE RULE (markNotWall): the charted lane's, the buoyed reach's, the banks' lane's, "
        + "the reach judge's, the offshore danger's and channel first's - none filters the marks on their kind alone",
        () => old(rt) === 0 && old(cf) === 0 && uses(rt) === 5 && uses(cf) === 1
              && /if \(markNotWall\(q\) \|\| vessel\(q\)\) continue;/.test(rt),
        () => "routing.js: " + uses(rt) + " uses, " + old(rt) + " old filters; channelfirst.js: " + uses(cf) + " use, " + old(cf) + " old");
  check("15. A SAFE-WATER MARK IS NO CHANNEL'S EDGE: never a gate's close buoy (`pulls`), never a buoyed reach's edge "
        + "(`known`, the reach's marks)",
        () => /const pulls = gov\.filter\(\(k\) => k\.pull && !k\.safeWater\)/.test(rt)
              && /const known = \(q\) => q\.k\.keepStbd !== undefined && !q\.k\.offshore && !q\.k\.safeWater/.test(rt)
              && /k\.keepStbd !== undefined && !k\.offshore && !k\.safeWater && inChan\(k\.m\)/.test(rt));
}

// ── 16. THE CONTROL: A WORLD WITHOUT ONE NEAR HER IS THE WORLD IT WAS ────────────────────────────────────────────
{
  // the shores 800 m off, and the mark 600 m off her path in open water: beyond MARK_REACH_M, nothing between
  const WIDE = [land(rect(-2000, -1000, -800, 5000)), land(rect(800, -1000, 2000, 5000))];
  const FAROFF = aid(600, 1750, "safe-water");
  const wide = (aids) => model({ polys: WIDE, marks: LATS, points: [...LAT_PTS, ...aids.map(pointOf)], aids });
  const a = R.channelLaneRoute(LL(UP), F, wide([]), BUF, {}), b = R.channelLaneRoute(LL(UP), F, wide([FAROFF]), BUF, {});
  const c = R.channelLaneRoute(LL(DOWN), F, wide([]), BUF, {}), d = R.channelLaneRoute(LL(DOWN), F, wide([FAROFF]), BUF, {});
  check("16. THE CONTROL: with a safe-water mark in open water beyond MARK_REACH_M of her path the buoyed channel is laned "
        + "exactly as with none - the lateral marks' handling is untouched",
        () => same(a.route, b.route) && same(c.route, d.route) && JSON.stringify(a.how.marks) === JSON.stringify(b.how.marks),
        () => "up " + same(a.route, b.route) + ", down " + same(c.route, d.route) + "; " + JSON.stringify(b.how.marks));
}

// ── 17-19. WHAT IS SAID ─────────────────────────────────────────────────────────────────────────────────────────
{
  const tally = R.tallyMarks([{ k: { safeWater: true, keepStbd: false }, x: -10, proper: true, inside: false },
                              { k: { safeWater: true, keepStbd: false }, x: 12, proper: false, inside: false },
                              { k: { keepStbd: true, pull: true, min: 10 }, x: 10, proper: true, inside: false }]);
  const say1 = P.offshoreNote({ marks: { safe: 1 } }), say2 = P.offshoreNote({ marks: { safe: 2, safeWrong: 1 } });
  check("17. THE COUNT AND THE BANNER: a safe-water mark is counted apart (`safe`, `safeWrong`), never as a lateral mark kept "
        + "or wrong; the banner says each",
        () => tally.safe === 1 && tally.safeWrong === 1 && tally.kept === 1 && tally.wrong === 0 && tally.stbd === 1
              && say1 === "1 safe-water mark kept to port"
              && say2 === "2 safe-water marks kept to port - 1 safe-water mark NOT kept to port"
              && P.offshoreNote({ marks: { kept: 3 } }) === "",
        () => JSON.stringify(tally) + "; " + JSON.stringify([say1, say2]));
  const grabFn = (name) => { const st = H.indexOf("function " + name + "("); let k = H.indexOf("{", st), dp = 0;
    for (;;) { const c = H[k]; if (c === "{") dp++; else if (c === "}") { dp--; if (!dp) break; } k++; } return H.slice(st, k + 1); };
  // eslint-disable-next-line no-eval
  const offshoreWhy = eval("(" + grabFn("offshoreWhy") + ")");
  const w = offshoreWhy({ how: { marks: { safe: 1, safeWrong: 2 } },
                          special: { nearM: 200, marks: [{ name: "Cable Area Buoy A", m: 40 }, { name: "Speed Limit Buoy", m: 150 }] } });
  const w0 = offshoreWhy({ how: { marks: { kept: 2 } }, special: null });
  const seven = offshoreWhy({ special: { nearM: 200, marks: "ABCDEFG".split("").map((c, i) => ({ name: "Buoy " + c, m: i * 10 })) } });
  check("18. THE INTENT CARD: the safe-water marks kept to port (a lane line) and those NOT (a warning), and the "
        + "special-purpose marks near her route by name, nearest first, with the distance asked - their rule not read; the "
        + "nearest five by name and the rest counted",
        () => w.length === 3 && w[0].t === "lane" && /^1 safe-water mark kept to port - it marks the middle of the passage/.test(w[0].s)
              && w[1].t === "warn" && /^2 safe-water marks NOT kept to port/.test(w[1].s)
              && w[2].t === "warn" && /^2 special-purpose marks within 200 m of her route - Cable Area Buoy A, Speed Limit Buoy - a rule may apply/.test(w[2].s)
              && /check the chart/.test(w[2].s) && w0.length === 0
              && seven.length === 1 && /^7 special-purpose marks within 200 m of her route - Buoy A, Buoy B, Buoy C, Buoy D, Buoy E and 2 more - /.test(seven[0].s),
        () => JSON.stringify(w.map((x) => x.t + ": " + x.s.slice(0, 70))) + "; seven: " + (seven[0] && seven[0].s.slice(0, 110)));
  const sp = [aid(0, 500, "special", { name: "Swim Area Buoy" }), aid(150, 1500, "special", { name: "Cable Area Buoy A" }),
              aid(-260, 2000, "special", { name: "Far Buoy" }), aid(0, 2500, "special"), aid(30, 1000, "safe-water", { name: "Not Special" })];
  const route = LL([{ e: 0, n: 0 }, { e: 0, n: 3000 }]);
  const got = A.specialNear(route, F, sp), said = P.specialSaid(route, F, { aids: sp }), none = P.specialSaid(route, F, { aids: [sp[2]] });
  check("19. THE SPECIAL-PURPOSE MARKS NEAR HER ROUTE: those within SPECIAL_NEAR_M of it, nearest first (one unnamed named for "
        + "what it is), none further off and no other role; the plan carries them with the distance asked, or nothing",
        () => A.SPECIAL_NEAR_M === 200 && got.map((q) => q.name).join("|") === "Swim Area Buoy|a special-purpose mark|Cable Area Buoy A"
              && Math.abs(got[2].m - 150) < 0.5 && said && said.nearM === 200 && said.marks.length === 3 && none === null
              && A.specialNear(route, F, []).length === 0,
        () => JSON.stringify(got.map((q) => q.name + " " + f1(q.m))) + "; said " + JSON.stringify(said && said.nearM));
}
{
  const ps = SRC("passage.js");
  check("20. EVERY PLAN CARRIES THEM: a Go-To's and an RTH's (planNogoRoute) and a transit's (routePlan) - `special`",
        () => (ps.match(/special: specialSaid\(\[\{lat: (from|start)\.lat, lon: (from|start)\.lon\}, \.\.\.(route|out)\], ref, ko\),/g) || []).length === 2);
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED of " + ran : "\nall " + ran + " checks passed");
process.exit(fails ? 1 : 0);
