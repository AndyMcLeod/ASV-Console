// tests/natural_channel.js - KEEPING RIGHT IN A NATURAL CHANNEL (2026-12-02).
//
// Andy, of a Go-To into Portland Harbor: "Lets remove the specific phrasing of the 'Rule 9 Stay Right' and just try to
// identify channels marked on charts and natural channels wherein the ASV should stay to the right based on its direction
// of travel." And, while it was built: "A river may be treated as a natural channel, but may also have a designated
// charted channel through a portion of it."
//
// Until then a channel was the chart's (a Fairway, a Dredged Area), a buoyed one, or water NARROW_MAX_M (150 m) from
// bank to bank - his 2026-08-31 and 2026-10-03 calls, which this replaces: a river 400 m wide with no mark and no
// charted channel was open water, and she rode wherever the search put her. routing.js buoyedReachLane (A NATURAL
// CHANNEL) now reads water that is a channel BY ITS SHAPE - both banks seen across her track, no wider than
// NATURAL_MAX_WIDTH_M, for NATURAL_RATIO widths or more - and lays her three quarters of the way across it, on her
// starboard hand for the way she is going. It is asked for (`opts.natural`; passage.js's wrapper asks where
// V.NATURAL_CHANNELS is not false - the page's "Natural channels", Route rules), and not asked it is the lane of
// 2026-12-01 exactly. tests/channel_first.js is the other half of that day: a route BESIDE a charted channel.
//
//   1    THE RIVER, BY HER DIRECTION OF TRAVEL: north-bound east of the middle, south-bound west of it, east-bound
//        south, west-bound north - three quarters across, said as `how.natural`;
//   2    ONLY EVER TO STARBOARD: a route already right of that line is left where it is;
//   3    NOT ASKED, THE LANE AS IT WAS: no lane in the river; and A NATURAL CHANNEL COSTS HER NO BUOYED REACH - from
//        300 m inside its end marks the lane is the same to the centimeter, asked or not; AT ITS ENDS she comes to it
//        from the natural channel's line and not from her own route, and the berth of a rock in the natural water just
//        outside it carries on into it (3d);
//   4    HOW WIDE (NATURAL_MAX_WIDTH_M): 300 and 480 m laned, 520 m and wider not - BANK TO BANK, whatever her buffer
//        and her standoff (4b);
//   5    HOW LONG (NATURAL_RATIO widths, NATURAL_MIN_M - of water with BOTH banks seen): 1100 m of a 400 m river is no
//        channel, 1300 m is - against that same width, at a standoff of 14.7 m and of 27.2 m alike (5b); and MEASURED
//        OFF THE CHART near the limit - the same answer 3 m either side of it at eight vessel settings, on three tracks,
//        in three shapes of the same water (5c);
//   6    A GUT stays the narrow lane's (60 m: its quarter width, not three quarters of a river);
//   7    ONE BANK is no channel;
//   8    A CHARTED CHANNEL THROUGH PART OF THE RIVER (his clarification): in it the chart's lane rules - a quarter of
//        ITS width in from its starboard edge - and the river's line either side of it; beside it, outside it, the
//        river's line runs on past it;
//   9    ... AND NEVER IN A CHARTED CHANNEL'S PORT HALF: where the river's line falls there she rides the charted
//        channel's own line; a cut on her port side, or one her line clears, changes nothing; and in charted water
//        she is IN that the chart's lane leaves alone (a basin), this lane says nothing either; "a charted channel
//        through part of it" is said only where her line stood in one (9f, `how.naturalCut`); and a cut's own line is
//        not held back by the berth of the bank beside it (9g);
//   10   A BUOYED CHANNEL ACROSS HER WAY stands it down (the marks say where the channel is), as it always did;
//   11   CORPS RIVER WATER stands it down (the river's own channel is deep water first's); margin water that is no
//        river does not; a local restricted area on her starboard hand is the edge of her water for its whole length
//        (11b); and in the river's own channel the lane is the lane of 2026-12-01, asked or not (11c);
//   12   A ROCK IN A NATURAL CHANNEL IS GIVEN A WIDE BERTH (NATURAL_BERTH_M, deep water first's own): 50 m, from its
//        charted extent; ON THE SIDE HER LINE PASSES IT, not the smaller move - a rock on the line or to starboard of it
//        on her own path's side, one the line already leaves to port left to port where the berth holds BOTH ways (off
//        the rock and off the bank beyond) and on her path's side where it does not, however near her path passes it on
//        its other side; a rock the line clears by the berth moves nothing; she is never brought nearer one than her own
//        route passes it; abeam of the line held on past the river's end too; between her marks the lane's own floor
//        still; where that floor is the greater, that; a point that is no rock (a pile) is the bank, as in any reach;
//        a pass the smoothing cuts into is widened by what it cut of the berth; and the JUDGE asks the berth of the
//        route that ships - a lane that would ship inside it, where the route without the lane is outside it, does not
//        (12m, the narrow-water lane's raw line; 12n, a bend of her own route toward a rock); THE BANK'S BERTH asked of
//        the route that ships too, and answered by degrees (12z, a fixture found by search; 12za, the hold itself);
//        the berth holding both ways over a reach's own samples (12zb); the line not held on past the river's end
//        toward a point of the bank (12zc); a run of marks too short to be a reach (12zd); and a rock at the foot of
//        an ease another rock's pass lengthened, wherever that foot comes (12ze);
//   13   TWO STRETCHES, open water between: each laned, her own route between them;
//   14   ONE STRETCH LEFT OUT (buoyedReachLane `noNatural`): the stretch NEAREST a fault, within NATURAL_FAULT_M of it -
//        the other kept; each fault in turn takes the nearest STILL laid; `dropped` says how many;
//   15   ONE STRETCH AT FAULT COSTS HER NO OTHER (channelLaneRoute): past a breakwater's end, where the lane of both
//        stretches is refused - a new turn; a graze - the lane ships with the far stretch alone; where no stretch
//        stands near the fault, the lane as it was, exactly; her buoyed reach is never lost for it (15d, 15e); and
//        where that reach alone is refused too, nothing more is tried (15f);
//   16   `newLaneTurnAt`: where the new turn is, and newLaneTurn its yes or no;
//   17   THE PLANNER (passage.js): the wrapper asks by V.NATURAL_CHANNELS; a Go-To up the river rides it, at the
//        guard's standoff too (keepStandoff says `natural`); off, the route as the search found it; and where a
//        charted cut runs through part of the river, the cut's line in it and the river's either side; what the
//        standoff's re-gate keeps is said as it was (17e), and a natural lane inside an offshore mark's berth does not
//        ship there (17f);
//   18   ONLY A TRANSIT (his 2026-08-31 call stands: "while running various survey patterns the rule should not be
//        considered"): a plan's approach rides it, the survey line after it does not; and a transit says the charted
//        channel it rode through part of one, at the guard's standoff too (18b);
//   19   THE WORKER (route_job.js) carries the switch;
//   20   THE WORDS: "Keeping right: right of center in the natural channel" - and no operator-facing "Rule 9", in any
//        spelling, in the banner, the page, the playback page, any module or the server (20b: a reader that knows a
//        comment from a string, with planted lines for its own rigor); and nothing left to say of a lane is no banner
//        (20c, 20d);
//   21   THE PAGE: the Route rules row and its two-sentence bubble, the switch, the summary, the Intent card's line,
//        the model's signature and the log's manifest; the LINES table's transit and RTH rows routed again when a
//        route rule changes (21c); V what the card shows from the page's start (21d); the bubbles' numbers the
//        code's own (21e); and the card's own words of a lane, from the page's own function, the banner's (21f);
//   22   AN OFFSHORE MARK ITS WHOLE BERTH in a natural channel (his 2026-10-13 call: "yes, hold offshore marks to the
//        full 30 m berth"), AND A MARK'S LINE HOLDS BEYOND THE MARK, whatever the mark is: a mark whose hand was not
//        read (22c), by her direction of travel (22d), the mark's own place across the water as it typically stands
//        (22e, 22f), not cut off at the next mark (22g), a junction mark the same (22h), a reach her marks make as it
//        was (22i); through the planner (22j-22l); and the judge asks that berth of the route that ships (22m, the
//        second review).
//
// PROVEN BY MUTATION (2026-12-03): 263 single-line mutants of the two features - 124 of routing.js (the natural lane, its length,
// its berth and its judging), 52 of passage.js, 67 of channelfirst.js and 20 of the page - each run against this
// suite and tests/channel_first.js on a sidecar copy of static/, the tree itself only read. 250 fail a check in one
// suite or the other. TEN ARE STATED, NOT CAUGHT: each was run beside a clean tree over the worlds that decide its
// neighbors and over 110 plans up seeded rivers built from chart features, and nowhere did the two part. They are: an
// offshore mark read as a channel buoy, its limit held over one smoothing step, and its limit at the mark only (the
// mark's own line, `capN`, held the berth alone in every world tried - a margin, not the rule); a mark's line held
// for a read mark too; a rock read again keeping its old side; a run of marks too short to be a reach not said
// natural where the lane moved her nowhere else; the judge's berth not asked of the lane's LINE as well as of the
// route, a berth's graze placed at the route's nearest point to the bank, and a rock asked the bank's berth as well
// as its own; and a channel's length with no allowance for the width's step. Three more are meant to change no route,
// only what a plan costs - a bank ray that never skips, one that looks a tenth as far round a sample, a channel's
// length always measured - and change none. CHECKS THAT WERE SURVIVORS FIRST: 9e, 14c, 15e, 15f, 12h and 12l (the
// first run); 12m, 12n and 12z, each found by searching worlds for one where a mutated tree and this one part; and
// 22m - the second review's own world, which decides a mutant that had been written down as undecided until that
// world was run against it. One mutant of the first list was EQUIVALENT and is not counted: the near pass's limit
// abeam of a rock put at the lane's floor, which the window's own cap already holds at or under.
//
//   node tests/natural_channel.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//   NATURAL_FIND=1 node tests/natural_channel.js   # 15's fixtures are knife-edge by nature (a fault is): this prints
//                                                  # what each placement of the breakwater comes to, to find new ones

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
const { V, nogo, sea } = require(JS("state.js"));
const { planeFrame } = require(JS("geodesy.js"));
const { bbOf } = require(JS("geometry.js"));
const { buildKeepouts } = require(JS("chart.js"));
const K = require(JS("keepouts.js"));
const P = require(JS("passage.js"));
const R = require(JS("routing.js"));
const { routeReply, koCount } = require(JS("route_job.js"));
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
const grab = (name) => {
  let st = H.indexOf("function " + name + "(");
  if (st < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  if (H.slice(st - 6, st) === "async ") st -= 6;
  let k = H.indexOf("{", H.indexOf(")", st)), dp = 0;
  for (;;) { const c = H[k]; if (c === "{") dp++; else if (c === "}") { dp--; if (!dp) break; } k++; }
  return H.slice(st, k + 1);
};
const f1 = (x) => (x == null ? "null" : x.toFixed(1));
const near = (x, want, tol = 0.6) => x != null && Math.abs(x - want) <= tol;

// ── THE LANE'S OWN WORLDS: keep-out models laid out in a local plane (routing.js channelLaneRoute, buffer 3 m) ───────────
const F = planeFrame({ lat: 43.07, lon: -70.71 }), ll = (e, n) => F.fromEN(e, n), BUF = 3;
const rect = (e0, n0, e1, n1) => [{ e: e0, n: n0 }, { e: e1, n: n0 }, { e: e1, n: n1 }, { e: e0, n: n1 }];
const land = (ring, kind) => ({ ring, bb: bbOf(ring), kind: kind || "land" });
const chan = (ring, charted) => (charted ? { ring, bb: bbOf(ring), charted: true, src: "fairway" } : { ring, bb: bbOf(ring) });
const mark = (e, n, side, num, sys, fixed) => (fixed ? { e, n, side, num, sys, fixed: true } : { e, n, side, num, sys });
const RED = 1, GREEN = -1;
const model = (o) => ({ polys: o.polys || [], lines: o.lines || [], points: o.points || [], marks: o.marks || [], sys: K.markSystems(o.marks || []),
                        chans: o.chans || [], restricted: o.restricted || [], ...(o.margin ? { margin: o.margin } : {}) });
const lane = (w, base, opts, buf) => { const r = R.channelLaneRoute(base.map((p) => ll(p.e, p.n)), F, w, buf == null ? BUF : buf, opts || {});
  r.track = r.route.map((p) => F.toEN(p)); return r; };
// where a track crosses northing n (its first crossing) as an easting; and easting e as a northing
const eAtN = (t, nq) => { for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i];
  if ((a.n - nq) * (b.n - nq) <= 0 && a.n !== b.n) return a.e + (b.e - a.e) * (nq - a.n) / (b.n - a.n); } return null; };
const nAtE = (t, eq) => { for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i];
  if ((a.e - eq) * (b.e - eq) <= 0 && a.e !== b.e) return a.n + (b.n - a.n) * (eq - a.e) / (b.e - a.e); } return null; };
const es = (r, ns) => ns.map((n) => f1(eAtN(r.track, n))).join(", ");
const all = (r, ns, want, tol) => ns.every((n) => near(eAtN(r.track, n), want, tol));
const howOf = (r) => ["pairs", "charted", "narrow", "reach", "natural", "gaps"].filter((f) => r.how && r.how[f]).join("+") || "-";
const only = (r, f) => howOf(r) === f;
// a river `w` wide up the n axis, from n0 to n1: two banks, each 700 m and more of land
const banks = (w, n0 = -1600, n1 = 4600) => [land(rect(-900, n0, -w / 2, n1)), land(rect(w / 2, n0, 900, n1))];
const UP = (e = -100, n0 = -1500, n1 = 4500) => [{ e, n: n0 }, { e, n: n1 }];
const DN = (e = -100, n0 = -1500, n1 = 4500) => [{ e, n: n1 }, { e, n: n0 }];
const NAT = { natural: true };
const MID = [0, 1000, 2000, 3000];                               // (well inside the river: its ends are eased)
const RIVER = model({ polys: banks(400) });

// ── 1. the river, by her direction of travel ─────────────────────────────────────────────────────────────────────────
{
  const up = lane(RIVER, UP(), NAT), dn = lane(RIVER, DN(0), NAT), dn2 = lane(RIVER, DN(100), NAT);
  const EW = model({ polys: [land(rect(-1600, 200, 4600, 900)), land(rect(-1600, -900, 4600, -200))] });
  const east = lane(EW, [{ e: -1500, n: 100 }, { e: 4500, n: 100 }], NAT), west = lane(EW, [{ e: 4500, n: -100 }, { e: -1500, n: -100 }], NAT);
  const ns = (r) => [0, 1500, 3000].map((q) => f1(nAtE(r.track, q))).join(", ");
  check("1. THE RIVER, BY HER DIRECTION OF TRAVEL: in a river 400 m from bank to bank with no mark and no charted channel she "
        + "rides three quarters of the way across, on her starboard hand - north-bound 95 m east of the middle, south-bound 95 m "
        + "west of it, east-bound south, west-bound north - and it is said as the natural channel's lane, whole",
        () => all(up, MID, 95.5) && all(dn, MID, -95.5) && all(dn2, MID, -95.5)
              && [0, 1500, 3000].every((q) => near(nAtE(east.track, q), -95.5) && near(nAtE(west.track, q), 95.5))
              && [up, dn, dn2, east, west].every((r) => r.lane && !r.partial && only(r, "natural")),
        () => "north " + es(up, MID) + " (" + howOf(up) + "); south " + es(dn, MID) + "; south from the east side " + es(dn2, MID)
              + "; east-bound n " + ns(east) + "; west-bound n " + ns(west));
  const again = lane(RIVER, UP(), NAT);
  check("1b. ... and asked again, the same route to the point (nothing is kept between plans)",
        () => JSON.stringify(again.route) === JSON.stringify(up.route), () => again.route.length + " points");
}

// ── 2. only ever to starboard ────────────────────────────────────────────────────────────────────────────────────────
{
  const a = lane(RIVER, UP(150), NAT), b = lane(RIVER, DN(-100), NAT), c = lane(RIVER, DN(-150), NAT), d = lane(RIVER, UP(97), NAT);
  check("2. ONLY EVER TO STARBOARD: a route already right of the line - north-bound 150 m and 97 m east of the middle, "
        + "south-bound 100 m and 150 m west of it - is left where the search put it, and no lane is claimed",
        () => all(a, MID, 150, 0.05) && all(b, MID, -100, 0.05) && all(c, MID, -150, 0.05) && all(d, MID, 97, 0.05)
              && [a, b, c, d].every((r) => !r.lane && only(r, "-")),
        () => "north at 150: " + es(a, MID) + " (" + howOf(a) + "); at 97: " + es(d, MID) + "; south at -100: " + es(b, MID) + "; at -150: " + es(c, MID));
}

// ── 3. not asked; and a buoyed reach untouched ───────────────────────────────────────────────────────────────────────
{
  const off = lane(RIVER, UP()), off2 = lane(RIVER, UP(), { natural: false }), off3 = lane(RIVER, UP(), { natural: 1 });
  check("3. NOT ASKED, THE LANE AS IT WAS (`opts.natural === true` and nothing else asks): no lane in the river, her route "
        + "where the search put it - the default, `natural: false`, and a truthy value that is not `true`, all the same route",
        () => all(off, MID, -100, 0.05) && !off.lane && only(off, "-")
              && JSON.stringify(off2.route) === JSON.stringify(off.route) && JSON.stringify(off3.route) === JSON.stringify(off.route),
        () => es(off, MID) + " (" + howOf(off) + ")");
  // the buoyed reach of tests/enc_channel.js 69: five marks up a 400 m river
  const MK = [mark(-150, 500, GREEN, 1, "able rock"), mark(190, 1000, RED, 2, "baker light", true), mark(-150, 1500, GREEN, 3, "cast ledge"),
              mark(190, 2000, RED, 4, "dog light", true), mark(-150, 2500, GREEN, 5, "easy shoal")];
  const w = model({ polys: banks(400), marks: MK });
  const plain = lane(w, UP()), nat = lane(w, UP(), NAT), IN = [800, 1000, 1250, 1500, 1750, 2000, 2300], OUT = [-500, 0, 3200, 3600];
  check("3b. A NATURAL CHANNEL COSTS HER NO BUOYED REACH: from 300 m inside its first mark to 200 m inside its last the lane is "
        + "the buoyed reach's, the same to the centimeter asked or not (82.5 m); beyond the marks, where it was her own "
        + "route, the river's own line - and both are said",
        () => IN.every((n) => near(eAtN(plain.track, n), 82.5) && Math.abs(eAtN(nat.track, n) - eAtN(plain.track, n)) < 0.02)
              && all(plain, [-500, 3600], -100, 0.5) && all(nat, OUT, 105.7) && only(plain, "reach") && only(nat, "reach+natural"),
        () => "not asked " + es(plain, IN) + " | " + es(plain, OUT) + " (" + howOf(plain) + "); asked " + es(nat, IN) + " | " + es(nat, OUT) + " (" + howOf(nat) + ")");
  const dPlain = lane(w, DN()), dNat = lane(w, DN(), NAT);
  check("3c. ... and bound down it, already right of every line, the route is the same route asked or not",
        () => JSON.stringify(dNat.route) === JSON.stringify(dPlain.route), () => dNat.route.length + " points; how " + howOf(dNat));
  // THE ENDS OF THE REACH (the review, 2026-12-03). Asked, she comes to the reach from the natural channel's line and not
  // from her own route, so within 300 m of its end marks the lane asked is not the lane not asked. And a rock in the
  // natural water just outside the reach has the natural channel's berth, whose pass carries on into the reach - toward
  // the middle of the marked channel (its marks stand at e -150 and e 190: e 20), not past it.
  const DIFF = (a, b, n0, n1) => { let lo = Infinity, hi = -Infinity;
    for (let n = n0; n <= n1; n += 10) { const d = eAtN(a.track, n) - eAtN(b.track, n); lo = Math.min(lo, d); hi = Math.max(hi, d); } return [lo, hi]; };
  const [lo0, hi0] = DIFF(nat, plain, 500, 2500);
  const rk = { e: 95, n: 350, r: 10, kind: "a charted hazard", cls: "Underwater_Awash_Rock_point" };
  const wr = model({ polys: banks(400), marks: MK, points: [rk] }), rPlain = lane(wr, UP()), rNat = lane(wr, UP(), NAT);
  const offRk = (r) => { let m = Infinity;
    for (let n = 100; n <= 600; n++) { const e = eAtN(r.track, n); if (e != null) m = Math.min(m, Math.hypot(e - rk.e, n - rk.n)); } return m - rk.r; };
  const [loR, hiR] = DIFF(rNat, rPlain, 500, 2500), [loIn, hiIn] = DIFF(rNat, rPlain, 1000, 2300);
  const least = Math.min(...Array.from({ length: 201 }, (_, k) => eAtN(rNat.track, 500 + k * 10)));
  check("3d. ... BUT AT ITS ENDS SHE COMES TO IT FROM THE NATURAL CHANNEL'S LINE: at the reach's first mark the lane asked is "
        + "12 m to starboard of the lane not asked (which comes up from her own route) and nowhere between the marks to "
        + "port of it; and a charted rock on the river's line 150 m short of that mark has the natural channel's berth "
        + "(50 m; not asked it is passed 42 m off), whose pass carries on into the reach - 58 m to port of the lane not "
        + "asked just inside the first mark, never past the middle of the marked channel, and the reach's own lane again "
        + "by its second mark",
        () => near(hi0, 12.5, 1.0) && lo0 > -0.5 && offRk(rNat) >= R.NATURAL_BERTH_M - 0.6 && near(offRk(rPlain), 41.9, 1.0)
              && near(loR, -58.4, 2.0) && least >= 20 && Math.max(Math.abs(loIn), Math.abs(hiIn)) < 0.02 && only(rNat, "reach+natural"),
        () => "no rock: asked less not asked, between the marks " + f1(lo0) + " .. " + f1(hi0) + " m; the rock: asked " + f1(offRk(rNat)) + " m off, not asked "
              + f1(offRk(rPlain)) + " m; asked less not asked " + f1(loR) + " .. " + f1(hiR) + " m, least easting " + f1(least)
              + " (the marked channel's middle 20.0); from the second mark on " + loIn.toFixed(3) + " .. " + hiIn.toFixed(3));
}

// ── 4. how wide ──────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const at = (W) => lane(model({ polys: banks(W) }), UP(), NAT);
  const r300 = at(300), r480 = at(480), r520 = at(520), r600 = at(600), r700 = at(700);
  check("4. HOW WIDE (NATURAL_MAX_WIDTH_M, 500 m): a river 300 m wide is laned 70 m right of its middle and one 480 m wide "
        + "115 m; 520, 600 and 700 m of water between two shores is not a channel, and her route is left alone",
        () => R.NATURAL_MAX_WIDTH_M === 500 && all(r300, MID, 70.5) && all(r480, MID, 115.5) && only(r300, "natural") && only(r480, "natural")
              && [r520, r600, r700].every((r) => all(r, MID, -100, 0.05) && !r.lane),
        () => "300: " + es(r300, MID) + "; 480: " + es(r480, MID) + "; 520: " + es(r520, MID) + " (" + howOf(r520) + "); 700: " + es(r700, MID));
  // BANK TO BANK (the review, 2026-12-03; routing.js `wNat`). A reach's own measure of width is the water its lane may use
  // - less her buffer or her standoff at each bank, and the lane's standoff inside that - and asked of a natural channel
  // it made the limit move with her: the wider her standoff, the wider the water that was a channel.
  const wide = (W, buf, standoffM) => lane(model({ polys: banks(W) }), UP(-W / 4), standoffM ? { natural: true, standoffM } : NAT, buf);
  const HOW = [[3, 0], [5, 0], [8, 0], [5, 14.7], [5, 27.2], [5, 40]];
  const row = (W) => HOW.map(([b, s]) => (wide(W, b, s).how.natural ? "laned" : "-")).join(" ");
  check("4b. ... BANK TO BANK, WHATEVER SHE KEEPS OFF THEM: at a buffer of 3, 5 and 8 m, and at a standoff of 14.7, 27.2 and "
        + "40 m, a river 490 and 495 m wide is laned and one 505, 510 and 560 m wide is not (until the review 510 m was "
        + "laned at every one of them, and 560 m at the two widest standoffs)",
        () => [490, 495].every((W) => HOW.every(([b, s]) => wide(W, b, s).how.natural === true))
              && [505, 510, 560].every((W) => HOW.every(([b, s]) => { const r = wide(W, b, s); return !r.how.natural && !r.lane; })),
        () => "buffer 3, 5, 8; standoff 14.7, 27.2, 40 - " + [490, 495, 505, 510, 560].map((W) => W + ": " + row(W)).join("; "));
}

// ── 5. how long ──────────────────────────────────────────────────────────────────────────────────────────────────────
{
  // (banks from n = 0 to n = L only, open water beyond: two islands with 400 m between them)
  const at = (L) => lane(model({ polys: banks(400, 0, L) }), UP(-100, -1500, L + 1500), NAT);
  const mid = (L) => eAtN(at(L).track, L / 2);
  const got = [600, 900, 1100, 1300, 1500, 2000].map((L) => [L, mid(L)]);
  check("5. HOW LONG (NATURAL_RATIO 3 widths, NATURAL_MIN_M 300 m - of water with BOTH banks seen across her track): 600, "
        + "900 and 1100 m between two islands 400 m apart is a gap she passes through, not a channel; 1300 m and more is laned",
        () => R.NATURAL_RATIO === 3 && R.NATURAL_MIN_M === 300
              && got.every(([L, e]) => (L < 1200 ? near(e, -100, 0.05) : near(e, 95.5))),
        () => got.map(([L, e]) => L + " m: " + f1(e)).join("; "));
  const atS = (L, standoffM) => lane(model({ polys: banks(400, 0, L) }), UP(-100, -1500, L + 1500), { natural: true, standoffM }, 5);
  check("5b. ... AGAINST HER BANKS' OWN WIDTH, NOT THE WATER LEFT INSIDE HER STANDOFF (routing.js `wNat`): 1000 and 1150 m between the two islands is "
        + "no channel and 1200 m is, at a standoff of 14.7 m and of 27.2 m alike (until the review 1150 m was a channel at "
        + "the first and 1000 m at the second: the width its length was asked against was the water left inside her standoff)",
        () => [14.7, 27.2].every((s) => !atS(1000, s).how.natural && !atS(1150, s).how.natural && atS(1200, s).how.natural === true),
        () => [14.7, 27.2].map((s) => "standoff " + s + " m: " + [1000, 1150, 1200].map((L) => L + (atS(L, s).how.natural ? " laned" : " -")).join(", ")).join("; "));
  // ITS LENGTH IS THE CHART'S TOO (the second review, 2026-12-03; routing.js AND ITS LENGTH IS THE CHART'S TOO: `bankM`,
  // `endOf`). Counted a sample at a time the length was her route's - each sample a whole step from wherever her route
  // began, a sample past a bank's end still seeing that bank, the width it was asked against read a ray's step at a
  // time - and the limit moved with her: the same river 1,180 m long was a natural channel at a 3 m buffer and none at
  // a 5 m one. Near the limit the stretch is measured off the chart's own outline. Three shapes of the same water (two
  // islands; an island off a shore that runs on; the mirror of that), eight vessel settings (buffer, standoff) and
  // three tracks (a quarter across, mid-channel, and the first begun 13 m further on):
  const CFG = [[2, 0], [3, 0], [5, 0], [10, 0], [5, 14.7], [5, 27.2], [10, 27.2], [20, 0]];
  const TRK = (W) => [[-W / 4, -1500], [0, -1500], [-W / 4, -1487]];
  const SHAPES = [["two islands", (W, L) => [land(rect(-900, 0, -W / 2, L)), land(rect(W / 2, 0, 900, L))]],
                  ["an island off a shore", (W, L) => [land(rect(-900, -1600, -W / 2, L + 1600)), land(rect(W / 2, 0, 900, L))]],
                  ["a shore and an island off it", (W, L) => [land(rect(-900, 0, -W / 2, L)), land(rect(W / 2, -1600, 900, L + 1600))]]];
  const rowOf = (polys, W, L) => CFG.map(([b, s]) => TRK(W).map(([e, n0]) =>
    (lane(model({ polys }), [{ e, n: n0 }, { e, n: L + 1500 }], { natural: true, ...(s ? { standoffM: s } : {}) }, b).how.natural ? "N" : "-")).join("")).join(" ");
  const NONE = CFG.map(() => "---").join(" "), EVERY = CFG.map(() => "NNN").join(" ");
  const rows = [400, 250].flatMap((W) => SHAPES.flatMap(([nm, mk]) => [-3, 3].map((d) => ({ W, nm, L: 3 * W + d, want: d < 0 ? NONE : EVERY, row: rowOf(mk(W, 3 * W + d), W, 3 * W + d) }))));
  check("5c. ... AND ITS LENGTH IS THE CHART'S, WHATEVER HER BUFFER, HER STANDOFF AND WHERE HER ROUTE BEGINS (the second "
        + "review): water 400 m wide is a natural channel 1,203 m long and none 1,197 m long, and water 250 m wide at 753 m "
        + "and not at 747 m - between two islands, between an island and a shore that runs on, and the mirror of that - at "
        + "every one of eight vessel settings (a buffer of 2 to 20 m; no standoff, 14.7 and 27.2 m) and three tracks",
        () => rows.length === 12 && rows.every((x) => x.row === x.want),
        () => rows.filter((x) => x.row !== x.want).map((x) => x.W + " m wide, " + x.nm + ", " + x.L + " m long: " + x.row).join("; ")
              || "12 rows of 24 lanes, each as it should be");
}

// ── 6. a gut ─────────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const g = (L) => lane(model({ polys: banks(60, 0, L) }), UP(-10, -800, L + 800), NAT), g250 = g(250), g600 = g(600);
  check("6. A GUT STAYS THE NARROW LANE'S: 60 m from bank to bank is a narrow channel as it always was - its own quarter "
        + "width (14 m right of the middle), said as that and not as a natural channel",
        () => near(eAtN(g250.track, 125), 14.0) && near(eAtN(g600.track, 300), 14.0) && only(g250, "narrow") && only(g600, "narrow"),
        () => "250 m long: " + f1(eAtN(g250.track, 125)) + " (" + howOf(g250) + "); 600 m: " + f1(eAtN(g600.track, 300)) + " (" + howOf(g600) + ")");
}

// ── 7. one bank ──────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const s = lane(model({ polys: [land(rect(50, -1600, 900, 4600))] }), UP(), NAT), p = lane(model({ polys: [land(rect(-900, -1600, -200, 4600))] }), UP(), NAT);
  check("7. ONE BANK IS NO CHANNEL: a shore 150 m to starboard with open water to port, or 100 m to port with open water to "
        + "starboard, moves her nowhere",
        () => all(s, MID, -100, 0.05) && all(p, MID, -100, 0.05) && !s.lane && !p.lane,
        () => "shore to starboard: " + es(s, MID) + "; to port: " + es(p, MID));
}

// ── 8. a charted channel through part of the river ───────────────────────────────────────────────────────────────────
const CUT_NS = [0, 500, 1200, 1750, 2300, 3000, 4000];
{
  const w = model({ polys: banks(400), chans: [chan(rect(-50, 1000, 50, 2500), true)] });
  const thru = lane(w, UP(0), NAT), down = lane(w, DN(0), NAT), beside = lane(w, UP(-100), NAT), old = lane(w, UP(0));
  const IN = [1200, 1750, 2300], OUT = [0, 500, 3000, 4000];
  check("8. A CHARTED CHANNEL THROUGH PART OF THE RIVER (Andy, 2026-12-02: \"A river may be treated as a natural channel, "
        + "but may also have a designated charted channel through a portion of it\"): a route up the middle rides the river's "
        + "line to the charted cut, the CUT's own line through it - a quarter of its 100 m in from its starboard edge - and "
        + "the river's line again beyond; bound down, the mirror of it; and both lanes are said",
        () => all(thru, OUT, 95.5) && all(thru, IN, 24.0, 1.0) && all(down, OUT, -95.5) && all(down, IN, -26.0, 1.0)
              && only(thru, "charted+natural") && only(down, "charted+natural"),
        () => "up " + es(thru, CUT_NS) + " (" + howOf(thru) + "); down " + es(down, CUT_NS) + " (" + howOf(down) + ")");
  check("8b. ... a route BESIDE the cut, outside it, keeps the river's line on past it - the cut is not hers, and she is not "
        + "handed back to the search's route for the length of it",
        () => all(beside, [0, 500, 1200, 1750, 2300, 3000], 95.5) && only(beside, "natural"),
        () => es(beside, CUT_NS) + " (" + howOf(beside) + ")");
  check("8c. ... and not asked, the chart's lane alone, as before: her own route to the cut and from it",
        () => all(old, IN, 24.0, 1.0) && all(old, [0, 500, 3000, 4000], 0, 0.6) && only(old, "charted"),
        () => es(old, CUT_NS) + " (" + howOf(old) + ")");
}

// ── 9. never in a charted channel's port half ────────────────────────────────────────────────────────────────────────
{
  const cutAt = (e0, e1, n0 = 1000, n1 = 2500) => model({ polys: banks(400), chans: [chan(rect(e0, n0, e1, n1), true)] });
  const stbd = lane(cutAt(50, 190), UP(-100), NAT), stbdOff = lane(cutAt(50, 190), UP(-100));
  const IN = [1200, 1750, 2300], OUT = [0, 500, 3000];
  check("9. NEVER IN A CHARTED CHANNEL'S PORT HALF: a cut along the starboard bank (50 to 190 m east of the middle) has the "
        + "river's own line, 95 m, in its port half - so through the cut she rides the CUT's line, a quarter of its width in "
        + "from its starboard edge (155 m), and the river's either side of it; not asked, her own route throughout",
        () => all(stbd, OUT, 95.5) && all(stbd, IN, 155.0, 0.8) && only(stbd, "natural") && all(stbdOff, CUT_NS, -100, 0.05),
        () => es(stbd, CUT_NS) + " (" + howOf(stbd) + "); not asked " + es(stbdOff, CUT_NS));
  const clear = lane(cutAt(60, 130), UP(-100), NAT), port = lane(cutAt(-190, -50), UP(50), NAT), patch = lane(cutAt(-50, 50, 1900, 2100), UP(-100), NAT);
  const THRU = [0, 500, 1200, 1750, 2300, 3000];
  check("9b. ... a cut whose STARBOARD half the river's line already runs in (60 to 130 m), a cut on her port side, and a "
        + "200 m charted patch she passes beside change nothing: the river's line throughout",
        () => all(clear, THRU, 95.5) && all(port, THRU, 95.5) && all(patch, THRU, 95.5) && [clear, port, patch].every((r) => only(r, "natural")),
        () => "starboard half: " + es(clear, THRU) + "; port-side cut: " + es(port, THRU) + "; patch: " + es(patch, THRU));
  // (a charted patch too short for the chart's lane to own, her route THROUGH it: the natural lane stands down in it)
  const thruPatch = lane(cutAt(-50, 50, 1900, 2100), UP(0), NAT);
  check("9d. ... AND IN A CHARTED CHANNEL SHE IS IN, THE NATURAL LANE SAYS NOTHING: through a 200 m charted patch in the "
        + "middle of the river the river's line gives way - eased toward the chart's own - and is taken up again beyond it",
        () => near(eAtN(thruPatch.track, 1000), 95.5) && near(eAtN(thruPatch.track, 3000), 95.5) && eAtN(thruPatch.track, 1750) < 60
              && eAtN(thruPatch.track, 2000) < 60 && !!thruPatch.how.natural,
        () => es(thruPatch, [1000, 1500, 1750, 2000, 2300, 3000]) + " (" + howOf(thruPatch) + ")");
  // (charted water she is IN that the chart's lane does not ride: a basin too short for its width to be a channel she
  //  proceeds along - 380 m wide, 500 m long, bank to bank. Her route 50 m east of the middle: the reach lane holds its
  //  line across a gap shorter than its own two eases, so a route far from the line shows nothing of this.)
  const BASIN = cutAt(-190, 190, 1500, 2000), basin = lane(BASIN, UP(50), NAT), noBasin = lane(RIVER, UP(50), NAT), basinOff = lane(BASIN, UP(50));
  check("9e. ... AND IN CHARTED WATER THE CHART'S LANE LEAVES ALONE THIS LANE SAYS NOTHING EITHER: through a charted basin "
        + "380 m wide and 500 m long (no channel she proceeds along: the chart's lane has always left it alone) the river's "
        + "line gives way to her own route, 50 m east of the middle, and is taken up again beyond it; the same river with "
        + "no basin, the river's line throughout",
        () => near(eAtN(basin.track, 1000), 95.5) && near(eAtN(basin.track, 2500), 95.5) && near(eAtN(basin.track, 1750), 50, 1.5)
              && only(basin, "natural") && all(noBasin, [1000, 1500, 1750, 2000, 2500], 95.5) && all(basinOff, [1000, 1750, 2500], 50, 0.05) && only(basinOff, "-"),
        () => "basin " + es(basin, [1000, 1500, 1600, 1750, 1900, 2000, 2500]) + " (" + howOf(basin) + "); no basin " + es(noBasin, [1000, 1750, 2500])
              + "; not asked " + es(basinOff, [1000, 1750, 2500]) + " (" + howOf(basinOff) + ")");
  const inPort = lane(cutAt(-190, -50), UP(-120), NAT), inPortOff = lane(cutAt(-190, -50), UP(-120));
  check("9c. ... and a route IN a cut on the river's port side rides the cut's own line through it (the chart's lane rules "
        + "the water it owns: 84 m west of the middle, as it did), the river's line before it and after",
        () => all(inPort, IN, -84.0, 1.0) && near(eAtN(inPort.track, 0), 95.5) && eAtN(inPort.track, 3000) > 50
              && only(inPort, "charted+natural") && all(inPortOff, IN, -84.0, 1.0) && only(inPortOff, "charted"),
        () => es(inPort, CUT_NS) + " (" + howOf(inPort) + "); not asked " + es(inPortOff, CUT_NS) + " (" + howOf(inPortOff) + ")");
  // WHAT IS SAID OF IT (`how.naturalCut`; the second review, 2026-12-03). The Intent card adds "and right of center in
  // a charted channel through part of it" to the natural channel's line where her line STOOD IN a charted cut - on the
  // cut's own line (9) or in its starboard half already (9b) - and nowhere else: said of every natural channel, it was
  // said of a river with no charted water in it.
  const ride = lane(cutAt(60, 190), UP(-100), NAT);
  const SAID = [stbd, ride, clear], UNSAID = [noBasin, port, patch, thruPatch, basin, inPort];
  check("9f. ... AND SAID ONLY WHERE HER LINE STOOD IN ONE (`how.naturalCut`): through the cut along the starboard bank of 9, "
        + "one 60 to 190 m east of the middle (its own line, 157 m), and 9b's cut whose starboard half her line already "
        + "runs in; not of the bare river, a cut on her port side, a patch she passes beside or goes through, a basin, or a "
        + "cut she is IN (the chart's own lane says that one) - and never where the natural lane was not asked",
        () => SAID.every((r) => r.how.natural === true && r.how.naturalCut === true) && near(eAtN(ride.track, 1750), 157.5, 1.0)
              && UNSAID.every((r) => r.how.natural === true && !r.how.naturalCut) && !stbdOff.how.naturalCut && !inPortOff.how.naturalCut,
        () => "said: " + SAID.map((r) => String(r.how.naturalCut)).join(", ") + " (the 60 to 190 m cut: e " + f1(eAtN(ride.track, 1750)) + "); not said: "
              + UNSAID.map((r) => String(!!r.how.naturalCut)).join(", ") + "; not asked: " + !!stbdOff.how.naturalCut + ", " + !!inPortOff.how.naturalCut);
  // A CHARTED CHANNEL'S OWN LINE IS THE CHART'S (routing.js `cutRide`). The bank's berth is held over two smoothing
  // steps either side of every sample it is asked at - and held over the first and last samples of a cut beside that
  // bank, it kept her off the cut's own line for 200 m at each end of it.
  const cut250 = model({ polys: banks(250), chans: [chan(rect(40, 1000, 116, 2500), true)] });
  const rCut = lane(cut250, UP(-60), NAT), rNoCut = lane(model({ polys: banks(250) }), UP(-60), NAT);
  check("9g. ... AND THE CUT'S OWN LINE IS NOT HELD BACK BY THE BERTH OF THE BANK BESIDE IT: in a river 250 m wide she rides "
        + "59 m right of the middle; a charted cut 40 to 116 m east of it is ridden on its own line, 97 m - 28 m off the "
        + "bank, where the chart vouches for the water - from 100 m inside the cut to 100 m short of its end (held back "
        + "by the bank's berth she was 13 m short of that line there, and 15 m)",
        () => all(rNoCut, [500, 1750, 3000], 59.0) && all(rCut, [0, 500, 3000], 59.0) && all(rCut, [1200, 1750, 2300], 97.0)
              && near(eAtN(rCut.track, 1100), 95.0, 3.0) && near(eAtN(rCut.track, 2400), 92.6, 4.0) && rCut.how.naturalCut === true && only(rCut, "natural"),
        () => es(rCut, [0, 500, 900, 1000, 1100, 1200, 1750, 2300, 2400, 2500, 3000]) + " (" + howOf(rCut) + "); no cut " + es(rNoCut, [500, 1750, 3000]));
}

// ── 10. a buoyed channel across her way ──────────────────────────────────────────────────────────────────────────────
{
  const w = model({ polys: banks(400), chans: [chan(rect(-50, 1000, 50, 2500), false)] });
  const r = lane(w, UP(-100), NAT);
  check("10. A BUOYED CHANNEL ACROSS HER WAY STANDS IT DOWN (a channel the marks define, `ko.chans` not charted): the "
        + "river's line to it and from it, her own route through the water the buoys speak for - as before the charted "
        + "cut's rule, which is the chart's alone",
        () => all(r, [0, 500, 3000], 95.5) && near(eAtN(r.track, 1750), -100, 0.6) && only(r, "natural"),
        () => es(r, CUT_NS) + " (" + howOf(r) + ")");
}

// ── 11. Corps river water ────────────────────────────────────────────────────────────────────────────────────────────
{
  const rv = { ring: rect(-200, -1600, 200, 4600), bb: bbOf(rect(-200, -1600, 200, 4600)), river: true, kind: "margin water" };
  const withMargin = (m) => lane(model({ polys: banks(400), margin: { polys: [], lines: [], points: [], sayOnly: [], ...m } }), UP(), NAT);
  const river = withMargin({ polys: [rv] }), notRiver = withMargin({ polys: [{ ...rv, river: false }] }), said = withMargin({ sayOnly: [{ ...rv, river: undefined, channel: true }] });
  check("11. THE RIVER'S OWN CHANNEL IS DEEP WATER FIRST'S: where the Corps' river water lies across her way (the margin "
        + "layer's river polygons, or its said-only channel) no natural lane is laid; margin water that is no river does "
        + "not stand it down",
        () => all(river, MID, -100, 0.05) && !river.lane && all(said, MID, -100, 0.05) && !said.lane && all(notRiver, MID, 95.5) && only(notRiver, "natural"),
        () => "river water: " + es(river, MID) + "; said-only channel: " + es(said, MID) + "; margin, no river: " + es(notRiver, MID));
  // A LOCAL RESTRICTED AREA ON HER STARBOARD HAND (`ko.restricted`, `lim`: the reach lane's own rule - its limit is the
  // edge of the water she may use, read sample for sample and never skipped as a ray's look-ahead skips open water).
  const RA = (e0, n0, e1, n1) => { const ring = rect(e0, n0, e1, n1); return { ring, bb: bbOf(ring), area: Math.abs((e1 - e0) * (n1 - n0)) }; };
  const beside = (a, opts) => lane(model({ polys: banks(400), restricted: [a] }), UP(), opts);
  const a60 = beside(RA(60, 1000, 160, 2000), NAT), a0 = beside(RA(0, 1000, 190, 2000), NAT), a60off = beside(RA(60, 1000, 160, 2000), {});
  check("11b. A LOCAL RESTRICTED AREA ON HER STARBOARD HAND IS THE EDGE OF HER WATER, FOR ITS WHOLE LENGTH: beside an area 60 "
        + "to 160 m east of the middle she rides three quarters of the way across the water left of it (7 m west of the "
        + "middle) from end to end of it, and the river's line before and after; beside one from mid-river to the bank, "
        + "52 m west; not asked, her own route",
        () => all(a60, [1100, 1300, 1500, 1700, 1900], -6.5, 1.0) && all(a60, [0, 2500, 3000], 95.5) && all(a0, [1100, 1500, 1900], -52.5, 1.6)
              && only(a60, "natural") && only(a0, "natural") && !a60off.lane && all(a60off, [0, 1500, 3000], -100, 0.05),
        () => "60 to 160 m: " + es(a60, [0, 500, 900, 1100, 1300, 1500, 1700, 1900, 2100, 2500, 3000]) + " (" + howOf(a60) + "); mid-river to the bank: "
              + es(a0, [900, 1100, 1500, 1900, 2100]) + "; not asked " + es(a60off, [0, 1500, 3000]));
  // THE RIVER'S OWN CHANNEL, AS IT WAS (deep water first's model, `ko.deep`: margin water the Corps charts either side
  // of a channel 160 m wide, in a river 440 m from bank to bank). The reach lane has always laid her three quarters of
  // the way across such a channel, and the natural lane says nothing there (11).
  const band = (e0, e1) => { const ring = rect(e0, -1600, e1, 4600); return { ring, bb: bbOf(ring), river: true, kind: "water less than 2 m over her floor" }; };
  const riv = (marks) => ({ ...model({ polys: banks(440), marks }), deep: { polys: [band(-220, -80), band(80, 220)], lines: [], points: [], soft: [] } });
  const bar = mark(60, 1500, RED, null, "bar"), BY = [1000, 1400, 1500, 1600, 2000];
  const rvA = lane(riv([]), UP(-40), NAT), rvO = lane(riv([]), UP(-40)), rbA = lane(riv([bar]), UP(-40), NAT), rbO = lane(riv([bar]), UP(-40));
  check("11c. ... AND IN THE RIVER'S OWN CHANNEL THE LANE IS THE LANE OF 2026-12-01, ASKED OR NOT: three quarters of the way "
        + "across 160 m of channel between the Corps' margin water (35 m right of its middle), said as a reach's - the "
        + "same route to the point, asked or not; and with a lone red buoy 20 m inside that channel's starboard edge too, "
        + "which that lane passes 24.5 m off and counts inside its berth, as it did (an offshore mark's whole berth, 22, "
        + "is the natural lane's rule: this change leaves every other lane's route alone)",
        () => JSON.stringify(rvA.route) === JSON.stringify(rvO.route) && all(rvO, MID, 35.5) && only(rvO, "reach") && rvO.lane
              && JSON.stringify(rbA.route) === JSON.stringify(rbO.route) && all(rbO, BY, 35.5) && only(rbO, "reach") && rbO.lane
              && rbO.how.marks.offshore === 1 && rbO.how.marks.offshoreClose === 1,
        () => "no buoy: " + es(rvO, MID) + " (" + howOf(rvO) + "), asked the same route " + (JSON.stringify(rvA.route) === JSON.stringify(rvO.route))
              + "; the buoy: " + es(rbO, BY) + " (" + howOf(rbO) + "; " + JSON.stringify(rbO.how.marks) + "), asked the same route "
              + (JSON.stringify(rbA.route) === JSON.stringify(rbO.route)));
}

// ── 12. a rock in a natural channel: the berth ──────────────────────────────────────────────────────────────────────
// (A ROCK is the reach lane's own - routing.js ROCK_MAX_M: a charted hazard with water all round it, passed and never an
//  edge. Until 2026-12-03 this check's "rock" was a point of no charted kind, which the lane reads as built and so as the
//  bank: the pass was never asked of a rock at all, and a real one on the line was passed 8.7 m off, between it and the
//  bank. That point is 12j's now.)
{
  const HZ = (e, n, r) => ({ e, n, r: r || 0, kind: "a charted hazard" });
  // (how near a track comes to a hazard's charted extent, asked every meter of it)
  const leastTo = (t, q) => { let m = Infinity;
    for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i], n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n)));
      for (let k = 0; k <= n; k++) m = Math.min(m, Math.hypot(a.e + (b.e - a.e) * k / n - q.e, a.n + (b.n - a.n) * k / n - q.n)); }
    return m - (q.r || 0); };
  const B = R.NATURAL_BERTH_M, AT = [1000, 1400, 1500, 1600, 2000];
  const past = (rock, base, opts, W, buf) => lane(model({ polys: banks(W || 400), points: [rock] }), base || UP(), opts || NAT, buf);
  const said = (r, rock) => es(r, AT) + ", least " + f1(leastTo(r.track, rock)) + " m (" + howOf(r) + ")";
  const on = HZ(95, 1500), rOn = past(on), rOnOff = past(on, UP(), {});
  check("12. A ROCK IN A NATURAL CHANNEL IS GIVEN A WIDE BERTH (NATURAL_BERTH_M: 50 m, deep water first's own DEEP_BERTH_M): a "
        + "charted rock ON the river's three-quarter line is passed 50 m off, not at the lane's own floor (9 m here), on her own "
        + "path's side - toward the middle, not between it and the bank, 105 m of water, which was the smaller move by a meter; the "
        + "line comes down over the rock's window and is taken up again beyond; not asked, her route as it was",
        () => B === 50 && B === K.DEEP_BERTH_M && near(eAtN(rOn.track, 1500), 45.0) && all(rOn, [1400, 1600], 46.25, 0.6) && all(rOn, [1000, 2000], 95.5)
              && near(leastTo(rOn.track, on), B, 0.3) && only(rOn, "natural") && all(rOnOff, AT, -100, 0.05) && !rOnOff.lane,
        () => "berth " + B + " (deep water first's " + K.DEEP_BERTH_M + "); asked " + said(rOn, on) + "; not asked " + es(rOnOff, AT));
  const big = HZ(95, 1500, 10), rBig = past(big), right = HZ(130, 1500), rRight = past(right);
  check("12b. ... measured from its charted EXTENT (an obstruction of 10 m radius: 60 m from its position), and kept off a rock "
        + "to STARBOARD of the line as well (34.5 m from it: the line comes 15 m toward the middle)",
        () => near(leastTo(rBig.track, big), B, 0.3) && near(eAtN(rBig.track, 1500), 35.0) && near(leastTo(rRight.track, right), B, 0.3)
              && near(eAtN(rRight.track, 1500), 80.0) && all(rRight, [1000, 2000], 95.5),
        () => "10 m radius: " + said(rBig, big) + " | to starboard: " + said(rRight, right));
  const left = HZ(65, 1500), rLeft = past(left);
  check("12c. ON THE SIDE HER LINE PASSES IT: a rock the line already leaves 30 m to PORT is left to port - the line goes 20 m "
        + "further to starboard for the berth, 85 m off the bank beyond, and she keeps her side of the river - where coming "
        + "toward her route would have been 80 m the other way",
        () => near(eAtN(rLeft.track, 1500), 115.0) && all(rLeft, [1400, 1600], 112.5) && near(leastTo(rLeft.track, left), B, 0.3) && all(rLeft, [1000, 2000], 95.5),
        () => said(rLeft, left));
  // a river 300 m wide, her route 60 m left of its middle: the line 70.5 m right of it, the bank 79.5 m beyond the line
  const tight = HZ(55, 1500), roomy = HZ(40, 1500), rTight = past(tight, UP(-60), NAT, 300), rRoomy = past(roomy, UP(-60), NAT, 300);
  check("12d. ... BUT ONLY WHERE THE BERTH HOLDS BOTH WAYS: in a river 300 m wide a rock 15 m to port of the line has 95 m to "
        + "the bank beyond it - no 50 m off each - and is passed on her own path's side (the line comes 65 m toward her route); one "
        + "30 m to port of the line has 110 m, and is left to port, 50 m off it and 60 m off the bank",
        () => near(eAtN(rTight.track, 1500), 5.0) && near(leastTo(rTight.track, tight), B, 0.3) && near(eAtN(rRoomy.track, 1500), 90.0)
              && near(leastTo(rRoomy.track, roomy), B, 0.3) && all(rTight, [1000, 2000], 70.5) && all(rRoomy, [1000, 2000], 70.5),
        () => "95 m to the bank: " + said(rTight, tight) + " | 110 m: " + said(rRoomy, roomy));
  // the same river at a 5 m buffer, a rock of 10 m radius just right of its middle: the water between it and the port bank is
  // narrow water, and the NARROW lane - which knows no rock - lays her path toward it there, 43 m off, before this lane is asked
  const mid = HZ(13, 1500, 10), rMid = past(mid, UP(-60), NAT, 300, 5), rMidOff = past(mid, UP(-60), {}, 300, 5);
  check("12e. ... HOWEVER NEAR HER OWN PATH PASSES IT ON ITS OTHER SIDE: a rock in mid-river that the line leaves 47 m to port - "
        + "her path, as the narrow-water lane left it, nearer still on the rock's other side - is given the berth where the line "
        + "passes it: she holds her side of the river (70 m right of the middle either side of it), 50 m off the rock",
        () => eAtN(rMid.track, 1500) > 70 && eAtN(rMid.track, 1500) < 76 && all(rMid, [1000, 2000], 70.2) && near(leastTo(rMid.track, mid), B, 0.7)
              && only(rMid, "narrow+natural") && only(rMidOff, "narrow") && eAtN(rMidOff.track, 1500) < -50,
        () => "asked " + said(rMid, mid) + "; not asked " + said(rMidOff, mid));
  const farL = HZ(35, 1500), farR = HZ(150, 1500), rFarL = past(farL), rFarR = past(farR), bare = lane(RIVER, UP(), NAT);
  check("12f. A ROCK THE LINE CLEARS BY THE BERTH MOVES NOTHING, on either side: one 60 m to port of the line and one 55 m to "
        + "starboard of it - the route is the bare river's, point for point",
        () => JSON.stringify(rFarL.route) === JSON.stringify(bare.route) && JSON.stringify(rFarR.route) === JSON.stringify(bare.route)
              && near(leastTo(rFarL.track, farL), 60.5) && near(leastTo(rFarR.track, farR), 54.5),
        () => "to port: " + said(rFarL, farL) + " | to starboard: " + said(rFarR, farR));
  const rOwn = past(on, UP(60)), rOwnOff = past(on, UP(60), {});
  check("12g. ... AND SHE IS NEVER BROUGHT NEARER ONE THAN HER OWN ROUTE PASSES IT: her route 35 m from the rock on the line, "
        + "inside the berth - the lane lets her go to her own path past it (35.0 m off, as not asked) and takes her up to the line "
        + "either side",
        () => near(eAtN(rOwn.track, 1500), 60.0) && near(leastTo(rOwn.track, on), 35.0, 0.3) && near(leastTo(rOwnOff.track, on), 35.0, 0.3)
              && all(rOwn, [1000, 2000], 95.5) && only(rOwn, "natural"),
        () => "asked " + said(rOwn, on) + "; not asked, least " + f1(leastTo(rOwnOff.track, on)) + " m");
  const ENDS = [land(rect(-900, -1600, -200, 2000)), land(rect(200, -1600, 900, 2000))];           // (the river ends at n 2000)
  const tailRock = HZ(50, 2400), endsBare = lane(model({ polys: ENDS }), UP(), NAT), rTail = lane(model({ polys: ENDS, points: [tailRock] }), UP(), NAT);
  check("12h. ... ABEAM OF THE LINE HELD ON PAST THE RIVER'S END TOO: 400 m beyond the last of the banks, in open water, where "
        + "the lane is easing her back to her route, a rock the bare lane passes 1 m off is given the berth",
        () => leastTo(endsBare.track, tailRock) < 3 && near(eAtN(endsBare.track, 2400), 48.7, 1.0) && near(leastTo(rTail.track, tailRock), B, 0.6),
        () => "bare " + es(endsBare, [2200, 2300, 2400, 2500]) + ", least " + f1(leastTo(endsBare.track, tailRock)) + "; with the rock "
              + es(rTail, [2200, 2300, 2400, 2500]) + ", least " + f1(leastTo(rTail.track, tailRock)));
  // the buoyed reach of 3b: five marks up the river, the natural channel beyond the last of them (n 2500)
  const MK = [mark(-150, 500, GREEN, 1, "able rock"), mark(190, 1000, RED, 2, "baker light", true), mark(-150, 1500, GREEN, 3, "cast ledge"),
              mark(190, 2000, RED, 4, "dog light", true), mark(-150, 2500, GREEN, 5, "easy shoal")];
  const marked = (rock, opts) => lane(model({ polys: banks(400), marks: MK, points: [rock] }), UP(), opts);
  const inReach = HZ(82, 1250), beyond = HZ(82, 2700);
  const mNat = marked(inReach, NAT), mOff = marked(inReach), bNat = marked(beyond, NAT), bOff = marked(beyond);
  check("12i. BETWEEN HER MARKS, THE LANE'S OWN FLOOR STILL (a natural channel costs her no buoyed reach, nor the way she "
        + "passes a rock in one): a rock on the buoyed reach's line is passed 9 m off, asked or not; the same rock beyond the "
        + "last mark, in the river's natural water, 50 m off - where the buoyed reach's tail, not asked, passes it at 31 m",
        () => near(leastTo(mNat.track, inReach), 8.75) && near(leastTo(mOff.track, inReach), 8.75) && only(mNat, "reach+natural") && only(mOff, "reach")
              && near(leastTo(bNat.track, beyond), B, 0.3) && near(leastTo(bOff.track, beyond), 31.4, 1.0),
        () => "between the marks: asked " + f1(leastTo(mNat.track, inReach)) + " m, not asked " + f1(leastTo(mOff.track, inReach))
              + " m; beyond them: asked " + f1(leastTo(bNat.track, beyond)) + " m, not asked " + f1(leastTo(bOff.track, beyond)) + " m");
  const sRock = HZ(60, 1500), rSet = past(sRock, UP(), { natural: true, standoffM: 48 });
  check("12j. WHERE THE LANE'S OWN FLOOR IS THE GREATER, THAT - AND BY THE SAME RULE OF SIDES: in a 48 m set (the floor 54 m, the "
        + "line 74 m right of the middle) a rock 14 m to port of the line is ON it - no nearer than the lane's floor - and is passed "
        + "54 m off on her own path's side, not between it and the bank, which was the smaller move",
        () => near(leastTo(rSet.track, sRock), 54.0, 0.3) && near(eAtN(rSet.track, 1500), 6.0) && all(rSet, [1000, 2000], 74.0) && only(rSet, "natural"),
        () => said(rSet, sRock));
  // THE BANK'S BERTH (the review, 2026-12-03; routing.js NO NEARER ANYTHING ON HER STARBOARD HAND). Whatever is no ROCK is
  // the bank - a pile, a pier, an islet charted as a point, a rock with a buoy beside it or within two lane floors of
  // the shore - and a reach's lane stands its own standoff inside the bank, which her marks vouch for. Nothing vouches
  // for a natural channel's, and until the review the natural lane had inherited the standoff: 12k asserted it ("21 m
  // off it here - and has no berth").
  const pile = { e: 95, n: 1500, r: 0, kind: "a charted hazard", cls: "Pile_point" }, rPile = past(pile), rPileOff = past(pile, UP(), {});
  check("12k. A POINT THAT IS NO ROCK IS THE BANK (a pile: anything built, or of no rock's chart class - ROCK_CLASSES) - AND "
        + "IN A NATURAL CHANNEL THE BANK HAS THE BERTH TOO: a pile ON the river's three-quarter line is passed 50 m off or "
        + "more, on her own path's side (21 m off until the review, the reach lane's own standoff), and the line is taken "
        + "up again beyond; not asked, her route as it was",
        () => !R.ROCK_CLASSES.has(pile.cls) && near(eAtN(rPile.track, 1500), 32.8, 1.0) && all(rPile, [1000, 2000], 95.5)
              && leastTo(rPile.track, pile) >= B && leastTo(rPile.track, pile) < B + 14 && only(rPile, "natural")
              && all(rPileOff, AT, -100, 0.05) && !rPileOff.lane,
        () => said(rPile, pile));
  const pileP = { ...pile, e: 40 }, rPileP = past(pileP);
  const islet = { e: 95, n: 1500, r: 10, kind: "a charted islet", cls: "Land_Area_point" }, rIslet = past(islet);
  check("12o. ... WHATEVER IT IS, AND WHICHEVER SIDE OF THE LINE IT STANDS: a pile 55 m to PORT of the line, between her route "
        + "and it, is passed on her own route's side 50 m off or more (19 m until the review, the line beyond it); and an "
        + "islet charted as a POINT - the bank to the lane, its kind none of a rock's - 50 m from its extent or more (20 m)",
        () => leastTo(rPileP.track, pileP) >= B && eAtN(rPileP.track, 1500) < pileP.e - B + 0.5 && all(rPileP, [900, 2100], 95.5, 1.0)
              && leastTo(rIslet.track, islet) >= B && leastTo(rIslet.track, islet) < B + 12
              && all(rIslet, [1000, 2000], 95.5) && only(rPileP, "natural") && only(rIslet, "natural"),
        () => "a pile to port of the line: " + said(rPileP, pileP) + " (at n 900 and 2100: " + es(rPileP, [900, 2100]) + ") | an islet point: " + said(rIslet, islet));
  // (a hazard a lateral mark stands by is no rock of the lane's: the mark is how she passes it, in a reach of marks)
  const rkM = HZ(100, 1500), byM = mark(95, 1500, RED, 2, "oak rock");
  const rMk = lane(model({ polys: banks(400), points: [rkM], marks: [byM] }), UP(), NAT), rNoMk = past(rkM);
  check("12p. A ROCK WITH ITS OWN BUOY IS THE BANK TOO, AND HAS THE BERTH: a charted rock with a red buoy 5 m short of it is "
        + "passed 50 m off or more (26.8 m until the review, and the buoy 21.8), as the same rock with no buoy is",
        () => leastTo(rMk.track, rkM) >= B && leastTo(rMk.track, rkM) < B + 14 && leastTo(rMk.track, byM) >= B
              && near(leastTo(rNoMk.track, rkM), B, 0.3) && only(rMk, "natural"),
        () => "with its buoy: " + said(rMk, rkM) + ", the buoy " + f1(leastTo(rMk.track, byM)) + " m | no buoy: " + said(rNoMk, rkM));
  // (a rock within two lane floors of the bank has no water to be passed either side in: the bank, abeam of itself)
  const nb = HZ(83, 1500), rNb = past(nb, UP(-50), NAT, 200), rNbOff = past(nb, UP(-50), {}, 200);
  check("12q. ... AND A ROCK OFF THE BANK: 17 m off the starboard bank of a river 200 m wide it is given the berth (42 m off "
        + "until the review), the line coming in some 17 m for it",
        () => leastTo(rNb.track, nb) >= B && leastTo(rNb.track, nb) < B + 6.5 && near(eAtN(rNb.track, 1500), 28.0, 1.0) && all(rNb, [1000, 2000], 45.5)
              && only(rNb, "natural") && !rNbOff.lane,
        () => said(rNb, nb));
  const nar = (W, opts) => lane(model({ polys: banks(W) }), UP(-40), opts);
  const r160 = nar(160, NAT), r180 = nar(180, NAT), r200 = nar(200, NAT), r151 = nar(151, NAT), r151off = nar(151, {});
  // (how far the route stands from her starboard bank, at its nearest over the middle of the river: every width the
  //  berth's line governs, from four places across it - the second review's C4: at 160 m the line stood 48.7 m off)
  const NARROW_W = [155, 160, 165, 170, 180, 190, 200], TRACKS = [-40, -20, 0, 10];
  const offBank = (W, e) => { const r = lane(model({ polys: banks(W) }), UP(e), NAT); return only(r, "natural") ? W / 2 - Math.max(...MID.map((n) => eAtN(r.track, n))) : NaN; };
  const offs = NARROW_W.map((W) => TRACKS.map((e) => offBank(W, e)));
  check("12r. ... SO A NARROW NATURAL CHANNEL RIDES THE BERTH'S LINE, not three quarters of the way across: 160 m from bank "
        + "to bank she stands 54 m off her starboard bank - 26 m right of the middle, where three quarters across is 35.5; "
        + "at 200 m the two lines meet (45.5 m); and 151 m and under is the narrow lane's water, asked or not. ⚠ THE "
        + "BERTH IS HELD BY THE LINE AS LAID, WHEREVER HER OWN ROUTE RUNS: at every width from 155 to 200 m, from four "
        + "places across the river, her route is 50 m off the bank or more and no more than 56 (the line is laid "
        + "NATURAL_BERTH_EASE_M and half a ray's step further off than the berth: laid at the berth it stood 48.7 m off "
        + "the bank of a river 160 m wide - the second review)",
        () => all(r160, MID, 26.0) && all(r180, MID, 36.0) && all(r200, MID, 45.5) && only(r160, "natural") && only(r180, "natural") && only(r200, "natural")
              && only(r151, "narrow") && JSON.stringify(r151.route) === JSON.stringify(r151off.route)
              && offs.every((row) => row.every((d) => d >= B && d <= B + 6)),
        () => "160: " + es(r160, MID) + " (" + howOf(r160) + "); 180: " + es(r180, MID) + "; 200: " + es(r200, MID) + "; 151: " + es(r151, MID) + " (" + howOf(r151) + ")"
              + "; off the bank " + NARROW_W.map((W, k) => W + ": " + offs[k].map(f1).join("/")).join(", "));
  // a pier: a spur of the starboard bank 90 m out into the river, 20 m wide - its head 15 m beyond the river's line
  const pier = land(rect(110, 1490, 200, 1510), "a pier"), rPier = lane(model({ polys: [...banks(400), pier] }), UP(), NAT);
  const head = (() => { let m = Infinity;
    for (let n = 1200; n <= 1800; n++) { const e = eAtN(rPier.track, n); if (e != null) m = Math.min(m, Math.hypot(Math.max(0, 110 - e), Math.max(0, Math.abs(n - 1500) - 10))); }
    return m; })();
  check("12s. ... AND A PIER'S HEAD: a pier 90 m out from her starboard bank, its head 15 m beyond the river's line, is passed "
        + "50 m off or more (35 m until the review) - she comes in 53 m for it and takes the line up again beyond",
        () => head >= B && head < B + 20 && near(eAtN(rPier.track, 1500), 42.4, 1.5) && all(rPier, [1000, 2000], 95.5) && only(rPier, "natural"),
        () => es(rPier, AT) + ", least " + f1(head) + " m off the pier's head");
  // A SHORT REACH IN A NATURAL CHANNEL (the review, 2026-12-03; routing.js `natD`). The natural lane runs on through a
  // stretch of the marks' own that is too short to be a reach - or carries her through one further than its length
  // lets the marks' lane - at its own line. Then that water is the natural channel's, and so is a rock in it: read as
  // the reach's, it was passed at the lane's floor on the smaller move's side, between it and the bank.
  const SH = [mark(190, 1350, RED, 2, "baker light", true), mark(190, 1650, RED, 4, "dog light", true)], isl = HZ(95, 1500, 10);
  const sh = (pts, opts) => lane(model({ polys: banks(400), marks: SH, points: pts }), UP(), opts);
  const shBare = sh([], NAT), shNat = sh([isl], NAT), shOff = sh([isl], {});
  check("12t. A SHORT REACH IN A NATURAL CHANNEL IS THE NATURAL CHANNEL'S: between two beacons 300 m apart the natural lane "
        + "carries her on at its own line (72 m right of the middle, where the marks' own lane stands 14 m), so a rock on "
        + "that line between them has the natural channel's berth, 50 m, on her own path's side - 12.8 m off until the "
        + "review, between it and the bank, where her route without natural channels passes it 71 m off",
        () => all(shBare, AT, 72.3) && only(shBare, "reach+natural") && near(leastTo(shNat.track, isl), B, 0.3) && near(eAtN(shNat.track, 1500), 35.0)
              && all(shNat, [1000, 2000], 72.3) && only(shNat, "reach+natural") && near(leastTo(shOff.track, isl), 71.3, 1.0) && only(shOff, "reach"),
        () => "no rock: " + es(shBare, AT) + " (" + howOf(shBare) + "); the rock, asked: " + said(shNat, isl) + "; not asked: " + said(shOff, isl));
  const SH3 = [mark(-150, 1400, GREEN, 1, "able rock"), mark(190, 1500, RED, 2, "baker light", true), mark(-150, 1600, GREEN, 3, "cast ledge")];
  const sh3 = (pts, opts) => lane(model({ polys: banks(400), marks: SH3, points: pts }), UP(), opts);
  const s3Bare = sh3([], NAT), s3Nat = sh3([isl], NAT), s3Off = sh3([isl], {});
  check("12u. ... and of three marks 100 m apart - a reach of the marks' own, 200 m long, that the natural lane carries her "
        + "through 200 m to starboard of her route: the same rock is given the berth (8.9 m off until the review), where her "
        + "route without natural channels passes it 106 m off",
        () => all(s3Bare, AT, 105.7) && only(s3Bare, "reach+natural") && near(leastTo(s3Nat.track, isl), B, 0.3) && only(s3Nat, "reach+natural")
              && near(leastTo(s3Off.track, isl), 106.3, 1.0) && only(s3Off, "reach"),
        () => "no rock: " + es(s3Bare, AT) + " (" + howOf(s3Bare) + "); the rock, asked: " + said(s3Nat, isl) + "; not asked: " + said(s3Off, isl));
  // THE FOOT OF THE EASE (the review, 2026-12-03; routing.js THAT WATER IS READ FROM THE LINE AS IT IS LAID, EVERY ROUND).
  // 12h asks the berth abeam of the line held on past the river's end at the middle of its ease. The foot of the ease -
  // the last samples, which the smoothing rounds - and the head of the ease in were read from the first line's lengths
  // a sample or two short, and a rock there kept the lane's own floor. (A charted rock as the page builds one: 10 m of
  // extent and its chart class.)
  const PG = (e, n) => ({ e, n, r: 10, kind: "a charted hazard", cls: "Underwater_Awash_Rock_point" });
  const STARTS = banks(400, 0, 6000);                          // (the river begins at n 0; ENDS, above, ends at n 2000)
  const foot = (polys, base, pts, buf, opts) => lane(model({ polys, points: pts }), base, opts || NAT, buf);
  const fE = PG(-40, 2825), fS = PG(-40, -825), f5 = PG(-40, 2775), f8 = PG(-40, 2812), fN = PG(-70, 2825);
  const rFE = foot(ENDS, UP(), [fE]), rFS = foot(STARTS, UP(-100, -2500, 5000), [fS]), rF5 = foot(ENDS, UP(), [f5], 5), rF8 = foot(ENDS, UP(), [f8], 8);
  const rFN = foot(ENDS, UP(), [fN]), rFNoff = foot(ENDS, UP(), [fN], 3, {});
  check("12v. ... AND ABEAM OF THE FOOT OF THE EASE, at either end of a natural stretch: a charted rock 60 m to starboard of her "
        + "route where the line is all but back on it, 825 m past the river's end - and 825 m short of its start - has the berth "
        + "(42 m until the review; 38 m at a 5 m buffer, 34 m at 8 m); and one her own route passes inside the berth is passed "
        + "as her route passes it (20 m; 12.5 m until the review)",
        () => [[rFE, fE], [rFS, fS], [rF5, f5], [rF8, f8]].every(([r, q]) => leastTo(r.track, q) >= B - 0.6 && only(r, "natural"))
              && Math.abs(leastTo(rFN.track, fN) - leastTo(rFNoff.track, fN)) < 0.3 && near(leastTo(rFNoff.track, fN), 20.0, 0.1),
        () => "the end " + f1(leastTo(rFE.track, fE)) + " m, the start " + f1(leastTo(rFS.track, fS)) + " m; buffer 5: " + f1(leastTo(rF5.track, f5))
              + " m, 8: " + f1(leastTo(rF8.track, f8)) + " m; inside the berth: " + f1(leastTo(rFN.track, fN)) + " m (not asked " + f1(leastTo(rFNoff.track, fN)) + ")");
  const far1 = PG(70, 2050), rLen = foot(ENDS, UP(), [far1, fE]);
  check("12w. ... AND OF AN EASE ANOTHER ROCK'S PASS HAS LENGTHENED: a rock in the river near its end, left to port by the "
        + "berth, raises the line there and so lengthens its ease past the river's end - the rock abeam of the new foot has "
        + "the berth all the same (13.6 m until the review: that water was read once, before the rocks were passed)",
        () => leastTo(rLen.track, fE) >= B - 0.6 && leastTo(rLen.track, far1) >= B - 0.6 && only(rLen, "natural"),
        () => "the rock in the river " + f1(leastTo(rLen.track, far1)) + " m, the rock at the foot " + f1(leastTo(rLen.track, fE)) + " m");
  // A BRIDGE SUPPORT SHORT OF A REACH'S FIRST MARK (the review, 2026-12-03; routing.js AND HELD INTO A REACH OF MARKS THAT
  // ADJOINS IT). A support is the bank to the lane, and 10 m to starboard of her route there is no room for the berth:
  // the lane is held to her own path past it. The hold was asked of the natural channel's samples only, so it stopped
  // at the reach's first, and the reach's lane came up from there.
  const sup = { e: -90, n: 412.5, r: 0, kind: "a bridge support" };
  const sMk = (opts) => lane(model({ polys: banks(400), marks: MK, points: [sup] }), UP(), opts, 5);
  const sA = sMk(NAT), sP = sMk({}), sA0 = lane(model({ polys: banks(400), points: [sup] }), UP(), NAT, 5);
  check("12x. ... AND HELD INTO A REACH OF MARKS THAT ADJOINS IT: a bridge support 10 m to starboard of her route, 87.5 m "
        + "short of a reach's first mark, is passed no nearer than her route passes it (7.5 m off until the review, in the "
        + "river with the marks and in the river without them) - and the lanes are kept, the reach's and the natural "
        + "channel's",
        () => leastTo(sA.track, sup) >= 10 - 0.3 && leastTo(sA0.track, sup) >= 10 - 0.3 && only(sA, "reach+natural") && only(sA0, "natural")
              && all(sA, [1500, 2000], 82.5) && all(sA0, [1500, 2000], 95.2, 1.0),
        () => "with the marks: asked " + f1(leastTo(sA.track, sup)) + " m (" + howOf(sA) + "), not asked " + f1(leastTo(sP.track, sup)) + " m; without them: asked "
              + f1(leastTo(sA0.track, sup)) + " m (" + howOf(sA0) + "); her route passes it 10.0 m off");
  // A JETTY CHARTED AS A LINE (a keep-out LINE is the bank to the lane, as land is): out from her starboard bank to 15 m
  // beyond the river's line.
  const jPts = [{ e: 200, n: 1500 }, { e: 110, n: 1500 }], jetty = { pts: jPts, bb: bbOf(jPts), kind: "a jetty" };
  const rJet = lane(model({ polys: banks(400), lines: [jetty] }), UP(), NAT);
  const jHead = (() => { let m = Infinity;
    for (let n = 1200; n <= 1800; n++) { const e = eAtN(rJet.track, n); if (e != null) m = Math.min(m, Math.hypot(Math.max(0, 110 - e), n - 1500)); }
    return m; })();
  check("12y. ... AND A CHARTED LINE IS THE BANK TOO: a jetty charted as a line, out from her starboard bank to 15 m beyond "
        + "the river's line, has the berth off its head (29 m until the review), and the line is taken up again beyond it",
        () => jHead >= B && jHead < B + 20 && all(rJet, [1000, 2000], 95.5) && only(rJet, "natural"),
        () => es(rJet, AT) + ", least " + f1(jHead) + " m off the jetty's head");
  // two rocks 178 m apart along her route: the first to starboard of the line, whose pass brings the line down onto the
  // second, in mid-river - and the smoothing cuts into each pass as the other is laid
  const rkA = HZ(125, 793, 10), rkB = HZ(24, 615), rTwo = lane(model({ polys: banks(400), points: [rkA, rkB] }), UP(-120), NAT);
  check("12l. A PASS THE SMOOTHING CUTS INTO IS WIDENED BY WHAT IT CUT - of the BERTH, not of the lane's floor: two rocks 178 m "
        + "apart, one's pass laying the line onto the other - each is given the berth and the lane is kept past them (she rides "
        + "some 90 m right of her own route there), where widened half a meter a round the rounds ran out and the judge took the "
        + "lane off both",
        () => near(leastTo(rTwo.track, rkB), B, 0.7) && leastTo(rTwo.track, rkA) > B && leastTo(rTwo.track, rkA) < 160
              && eAtN(rTwo.track, 615) > -40 && eAtN(rTwo.track, 615) < -10 && all(rTwo, [-500, 2000], 95.5) && only(rTwo, "natural"),
        () => "least " + f1(leastTo(rTwo.track, rkA)) + " and " + f1(leastTo(rTwo.track, rkB)) + " m; e at n 300, 615, 793, 1000: "
              + es(rTwo, [300, 615, 793, 1000]) + " (" + howOf(rTwo) + ")");
  // THE JUDGE'S OWN ASKING (channelLaneRoute `floorOf`; buoyedReachLane says which rocks, `wide`). The rock pass asks the
  // berth of its own line, smoothed - and never brings her nearer a rock than the path it is laid on. What ships is
  // that line FINISHED with the rest of the route, and the path it is laid on is the stage before's RAW line, which the
  // finishing moves as well. Here the two part company. A river 280 m wide, an obstruction of 15 m radius 13 m east of
  // its middle, her own route up the west side bending 25 m toward it: the narrow-water lane, which knows no rock,
  // reads 138 m of water between the west bank and the obstruction and lays its raw line 38.9 m off it; finished, that
  // route passes 51.0 m off - outside the berth. Asked, the river's line lies beyond the obstruction and cannot be
  // widened to the berth there with the berth off the east bank as well (by a meter), so it comes down to her path
  // past it - the raw line - and the rock pass has nothing more to ask: she is on her own path. Finished, that lane
  // passes 47.1 m off: inside the berth where the route without it is outside it. Only the judge sees the route that
  // ships; with its berth taken away (the lane's own floor asked, 12 m) that lane shipped.
  //   (A fixture found by search, 2026-12-03 - 15 of 5,670 such worlds parted a tree without the judge's berth from
  //   this one. Should a later change move it off the edge, a mutation run says so and a new one is found the same way.)
  const bent = [{ e: -80, n: -1500 }, { e: -55, n: 1450 }, { e: -80, n: 4500 }], jMid = HZ(13, 1500, 15);
  const jBare = lane(model({ polys: banks(280) }), bent, NAT, 5), jOff = past(jMid, bent, {}, 280, 5), jAsk = past(jMid, bent, NAT, 280, 5);
  check("12m. THE JUDGE ASKS THE BERTH OF THE ROUTE THAT SHIPS: a lane that, finished, would pass a natural channel's rock "
        + "inside the berth where the route without it passes outside it does not ship - a river 280 m wide with an obstruction "
        + "in mid-river (the bare river is laned, on its line): without natural channels she passes it 51 m off, and asked "
        + "she is no nearer than the berth",
        () => only(jBare, "natural") && all(jBare, [0, 1500, 3000], 64.0, 1.0) && only(jOff, "narrow") && leastTo(jOff.track, jMid) > B
              && leastTo(jAsk.track, jMid) >= B - 0.5,
        () => "bare river " + es(jBare, [0, 1500, 3000]) + " (" + howOf(jBare) + "); not asked, least " + f1(leastTo(jOff.track, jMid)) + " m ("
              + howOf(jOff) + "); asked, least " + f1(leastTo(jAsk.track, jMid)) + " m (" + howOf(jAsk) + ")");
  // ... and the same of a BEND IN HER OWN ROUTE, no other lane in it: a river 400 m wide, her route 20 m right of its
  // middle bending 90 m to starboard and back over 400 m, a rock 35 m beyond the bend's point. The finishing rounds
  // the bend, and the route that ships without a lane passes the rock 60 m off. The river's line (94 m right of the
  // middle) clears the rock by the berth and moves nothing for it - but the bend's point lies BEYOND the line, where
  // the lane leaves her on her own path: the lane is the line with the point of her bend standing out of it toward
  // the rock, 35 m off it, and the finishing rounds less of so short a point - 45 m off. The rock pass asks nothing
  // (she is on her own path, and no nearer the rock than it); the judge refuses the lane. Twenty of this family's
  // 2,304 worlds parted the two trees, by up to 15 m.
  const bend = [{ e: 20, n: -1500 }, { e: 20, n: 1300 }, { e: 110, n: 1500 }, { e: 20, n: 1700 }, { e: 20, n: 4500 }], tip = HZ(145, 1500);
  const bBare = lane(model({ polys: banks(400) }), bend, NAT, 5), bOff2 = past(tip, bend, {}, 400, 5), bAsk = past(tip, bend, NAT, 400, 5);
  check("12n. ... AND OF A BEND IN HER OWN ROUTE: a rock 35 m beyond the point of a bend the finishing rounds - without a "
        + "lane she passes it 60 m off; the river's line clears it by the berth, but the point of her bend stands out of the "
        + "line toward it and is rounded less. That lane does not ship: asked, she is no nearer the rock than the berth",
        () => only(bBare, "natural") && all(bBare, [0, 3000], 94.0, 2.0) && !bOff2.lane && near(leastTo(bOff2.track, tip), 60.4, 1.0)
              && leastTo(bAsk.track, tip) >= B - 0.5,
        () => "bare river " + es(bBare, [0, 1400, 1500, 1600, 3000]) + " (" + howOf(bBare) + "); not asked, least " + f1(leastTo(bOff2.track, tip))
              + " m (" + howOf(bOff2) + "); asked, least " + f1(leastTo(bAsk.track, tip)) + " m (" + howOf(bAsk) + ")");
  // THE BERTH OF THE ROUTE THAT SHIPS, ANSWERED BY DEGREES (the second review, 2026-12-03; channelLaneRoute's judge AND
  // IN A NATURAL CHANNEL, ITS BERTH - OF THE ROUTE THAT SHIPS; buoyedReachLane A NATURAL CHANNEL'S BERTH IS HELD BY
  // DEGREES; layJudged `more`). With the line laid NATURAL_BERTH_EASE_M further off than the berth (12r) the judge has
  // next to nothing left to find: of 4,050 worlds built by hand for it, none; of 1,650 seeded ones, one in which her own
  // route is a legal one - this, set down as it was found. A river 175 m wide, a pier 91 m out from her starboard bank
  // (85 m of water between its head and the far bank: the narrow-water lane's, which lays her line there before this
  // lane is asked), two piles and an islet charted as a point. North of the pier the natural lane takes her up again,
  // and the smoothing rounds the foot of that ease back toward the pier: the route that ships stood nearer its north
  // face than her route without the lane, and than the line as laid, by more than the slack. The judge says so; the
  // line is laid again held off the pier by what the route cut - by degrees, and not "not moved at all", which here
  // costs her the whole natural lane - is found short once more, held further, and the third laying ships.
  //   (The pier's head itself she passes 39 m off, asked, and 43 m not asked: that pass is the narrow-water lane's line
  //   as the smoothing leaves it, which this lane does not own - README, the known limits.)
  const W7 = 175, pier7 = land(rect(-2.5, 2878.2, 88.5, 2896.6));
  const P7 = [{ e: -22.3, n: 1215.3, r: 1, kind: "a charted hazard", cls: "Pile_point" }, { e: 34.9, n: 2149.7, r: 1, kind: "a charted hazard", cls: "Pile_point" },
              { e: 2.8, n: 503.7, r: 10, kind: "a charted hazard", cls: "Land_Area_point" }];
  const w7 = model({ polys: [land(rect(-900, -1600, -W7 / 2, 5600)), land(rect(W7 / 2, -1600, 900, 5600)), pier7], points: P7 });
  const go7 = (e0, opts) => lane(w7, [{ e: e0, n: -1500 }, { e: e0, n: 5500 }], opts, 5);
  const a7 = go7(-51.4, { natural: true, standoffM: 14.7 }), o7 = go7(-51.4, { standoffM: 14.7 }), c7 = go7(-51.4, NAT), w7b = go7(-55, { natural: true, standoffM: 14.7 });
  const N7 = [2400, 2600, 2750, 2897, 3000, 3100, 3300, 4000];
  check("12z. THE BERTH IS ASKED OF THE ROUTE THAT SHIPS, AND ANSWERED BY DEGREES (the second review; a fixture found by "
        + "search): past a pier 91 m out from the starboard bank of a river 175 m wide the natural lane is KEPT - laid "
        + "again held off the pier by what the finished route cut, and again by more - and north of the pier she takes "
        + "the river's line up the more slowly for it (200 m on, 38 m left of the middle, where unjudged she was 20 m "
        + "left of it); in calm water and from a track 4 m further west, kept the same way. Held as a floor is - not "
        + "moved at all - the natural lane was lost whole there",
        () => only(a7, "narrow+natural") && only(c7, "narrow+natural") && only(w7b, "narrow+natural") && only(o7, "narrow")
              && near(eAtN(a7.track, 2400), 7.6, 3.0) && near(eAtN(a7.track, 3100), -38.1, 6.0)
              && near(eAtN(c7.track, 2600), -10.5, 4.0) && near(eAtN(c7.track, 3100), -33.3, 6.0)
              && all(a7, [3600, 4000, 5000], 32.6, 1.0),
        () => "in a 14.7 m standoff " + es(a7, N7) + " (" + howOf(a7) + "); not asked " + es(o7, N7) + " (" + howOf(o7) + "); no standoff " + es(c7, N7)
              + " (" + howOf(c7) + "); from 4 m further west " + es(w7b, N7) + " (" + howOf(w7b) + ")");
  // (... and the hold itself, asked of the lane directly as the judge hands it on: `opts.hold`, [{f, r, berth}])
  const baseH = UP().map((p) => ll(p.e, p.n)), [portBank, stbdBank] = RIVER.polys;
  const held = (hold) => { const x = R.buoyedReachLane(baseH, F, RIVER, BUF, { marks: [], natural: true, hold }); x.track = x.path.map((p) => F.toEN(p)); return x; };
  const ghost = { e: 150, n: 1500, r: 0, kind: "a charted hazard", cls: "Pile_point" };          // (in no model: only the hold knows it)
  const hNone = held([]), hS = held([{ f: stbdBank, r: 120, berth: true }]), hP = held([{ f: portBank, r: 120, berth: true }]);
  const hFloor = held([{ f: stbdBank, r: 120 }]), hG = held([{ f: ghost, r: 80, berth: true }]);
  check("12za. ... THE HOLD ITSELF (buoyedReachLane `opts.hold`): held 120 m off her starboard bank she rides 120 m off it "
        + "(80 m right of the middle, where the river's line is 95.5) - moved less, and not \"not moved at all\", which is "
        + "what the same hold does as a floor's (no `berth`: her own route, no lane); the same hold on her PORT bank moves "
        + "nothing (moved to starboard she closes nothing to port of her); and held 80 m off a point 150 m right of the "
        + "middle she is 70 m right of it abeam of the point and for two smoothing steps either side, easing back to "
        + "the line beyond",
        () => all(hNone, MID, 95.5) && all(hS, MID, 80.0) && hS.used === true && JSON.stringify(hP.path) === JSON.stringify(hNone.path)
              && all(hFloor, MID, -100, 0.05) && hFloor.used === false
              && all(hG, [1400, 1450, 1500, 1550, 1600], 70.0) && near(eAtN(hG.track, 1350), 75.0, 1.0) && near(eAtN(hG.track, 1650), 75.0, 1.0)
              && all(hG, [1000, 2000], 95.5),
        () => "her starboard bank: " + es(hS, MID) + "; her port bank: " + es(hP, MID) + "; as a floor: " + es(hFloor, MID) + " (used " + hFloor.used
              + "); a point: " + es(hG, [1000, 1300, 1350, 1400, 1450, 1500, 1550, 1600, 1650, 1700, 2000]));
  // A ROCK BY THE JUNCTION WITH A REACH OF MARKS (routing.js `natFar`: "over a reach's own samples only"). 12i's five
  // marks, and a rock in the river's natural water 100 m beyond the last of them, which the line there (105.7 m) leaves
  // 31 m to port. Passed to port, the widened line's window reaches back between the marks - where what bounds the
  // lane stands the lane's FLOOR off, not the berth: the berth must hold off that too, less the floor it has already.
  const jRock = HZ(75, 2600), rJn = marked(jRock, NAT), JN = [2000, 2300, 2450, 2500, 2600, 2700, 3000];
  check("12zb. ... AND THE BERTH HOLDS BOTH WAYS OVER A REACH'S OWN SAMPLES TOO: a rock 100 m beyond the last mark of a "
        + "reach, 31 m to port of the river's line there - left to port, the pass would run back between her marks with "
        + "only the reach's room on its far side, so it is passed on her own path's side, 50 m off, and the river's line "
        + "taken up beyond (counted with the reach's room she went between it and the bank, 49.6 m off the rock)",
        () => eAtN(rJn.track, 2600) < jRock.e - B + 1 && leastTo(rJn.track, jRock) >= B - 0.3 && near(eAtN(rJn.track, 2000), 82.5)
              && eAtN(rJn.track, 3000) > 95 && only(rJn, "reach+natural"),
        () => es(rJn, JN) + ", least " + f1(leastTo(rJn.track, jRock)) + " m (" + howOf(rJn) + ")");
  // NOT HELD ON TOWARD A POINT OF THE BANK (routing.js layLine: "the water is open that far" - and, past a natural
  // stretch, by that channel's berth as well). The river's west bank ends at n 2000 and the east bank runs on; 100 m
  // past the end a point of the east bank stands out to 100 m right of the middle.
  const ONE = [land(rect(-900, -1600, -200, 2000)), land(rect(200, -1600, 900, 6000))], point = land(rect(100, 2100, 200, 2200));
  const rPt = lane(model({ polys: [...ONE, point] }), UP(-100, -1500, 5000), NAT), rNoPt = lane(model({ polys: ONE }), UP(-100, -1500, 5000), NAT);
  const offPt = (() => { let m = Infinity;
    for (let n = 1800; n <= 2500; n += 5) { const e = eAtN(rPt.track, n); if (e != null) m = Math.min(m, Math.hypot(Math.max(0, 100 - e), Math.max(0, 2100 - n, n - 2200))); }
    return m; })();
  check("12zc. ... AND SHE IS NOT HELD ON PAST THE RIVER'S END TOWARD A POINT OF THE BANK: with open water beyond it the line "
        + "is held to the last of the two banks and eased off past them; with a point of her starboard bank standing out "
        + "100 m past the end, the line is eased off WITHIN the river and she is on her own route abeam of the point, 200 m "
        + "off it (held on with a reach's room, 75 m)",
        () => eAtN(rNoPt.track, 2000) > 90 && eAtN(rNoPt.track, 2200) > 30 && all(rPt, [0, 1000], 95.5) && eAtN(rPt.track, 2000) < -80
              && near(eAtN(rPt.track, 2100), -99.6, 1.0) && offPt > 190 && only(rPt, "natural"),
        () => "no point: " + es(rNoPt, [1000, 1900, 2000, 2100, 2200, 2400]) + "; the point: " + es(rPt, [1000, 1500, 1800, 2000, 2100, 2200]) + ", least "
              + f1(offPt) + " m off it (" + howOf(rPt) + ")");
  // A RUN OF MARKS TOO SHORT TO BE A REACH (routing.js `natD`: `runM < REACH_MIN_M`; 12t's two beacons 300 m apart are a
  // reach the natural lane carries her through - these two buoys 100 m apart are none).
  const G2 = [mark(-50, 1500, GREEN, 1, "able rock"), mark(-50, 1600, GREEN, 3, "cast ledge")], gRock = HZ(131, 1550);
  const g2 = (pts, opts) => lane(model({ polys: banks(400), marks: G2, points: pts }), UP(100), opts);
  const gBare = g2([], NAT), gNat = g2([gRock], NAT), gOff = g2([gRock], {});
  check("12zd. A RUN OF MARKS TOO SHORT TO BE A REACH IS THE NATURAL CHANNEL'S, AND SAID AS ONE: two green buoys 100 m apart, "
        + "her route 100 m right of the middle - she rides three quarters of the way from the greens' line to the bank "
        + "(131 m), said as the natural channel's lane and no reach of marks; and a rock on that line between the two "
        + "buoys, which her own route passes 31 m off, is passed as her route passes it - not 9 m off, at the floor of a "
        + "reach the water is not",
        () => all(gBare, [1000, 1500, 1550, 1600, 2000], 130.8) && only(gBare, "natural") && only(gNat, "natural")
              && near(leastTo(gNat.track, gRock), 31.0, 0.5) && near(leastTo(gOff.track, gRock), 31.0, 0.1) && near(eAtN(gNat.track, 1550), 100.0, 0.5)
              && all(gNat, [1000, 2000], 130.8),
        () => "no rock: " + es(gBare, [0, 1000, 1500, 1550, 1600, 2000, 3000]) + " (" + howOf(gBare) + "); the rock, asked: " + said(gNat, gRock)
              + "; not asked, least " + f1(leastTo(gOff.track, gRock)) + " m");
  // (12w's two rocks, the second 100 m further on: abeam of a foot only the FIRST rock's pass made)
  const fE2 = PG(-40, 2925), rLen2 = foot(ENDS, UP(), [far1, fE2]);
  check("12ze. ... WHEREVER ANOTHER ROCK'S PASS PUTS THE FOOT OF THE EASE (12w, the rock at the foot 100 m further on): it "
        + "is read again once the first rock's pass has lengthened the ease to it, and has the berth (42.7 m, read once)",
        () => leastTo(rLen2.track, fE2) >= B - 0.6 && leastTo(rLen2.track, far1) >= B - 0.6 && only(rLen2, "natural"),
        () => "the rock in the river " + f1(leastTo(rLen2.track, far1)) + " m, the rock at the foot " + f1(leastTo(rLen2.track, fE2)) + " m");
}

// ── 13, 14. two stretches; one left out ──────────────────────────────────────────────────────────────────────────────
// two rivers in line (n -100..2000 and 3500..5600), wide water between them (banks 800 m apart)
const TWO = [land(rect(-900, -100, -200, 2000)), land(rect(200, -100, 900, 2000)), land(rect(-900, 3500, -200, 5600)), land(rect(200, 3500, 900, 5600)),
             land(rect(-900, 2000, -400, 3500)), land(rect(400, 2000, 900, 3500))];
const TWO_BASE = [{ e: -100, n: -1500 }, { e: -100, n: 7000 }];
{
  const r = lane(model({ polys: TWO }), TWO_BASE, NAT);
  check("13. TWO STRETCHES, WIDE WATER BETWEEN: each river is laned, and between them - banks 800 m apart, no channel - she "
        + "is on her own route",
        () => all(r, [300, 1000, 1700], 95.5) && near(eAtN(r.track, 2750), -100, 0.6) && all(r, [3800, 4500, 5200], 95.5) && only(r, "natural"),
        () => es(r, [300, 1000, 1700, 2750, 3800, 4500, 5200]) + " (" + howOf(r) + ")");

  const w = model({ polys: TWO }), base = TWO_BASE.map((p) => ll(p.e, p.n));
  const reach = (opts) => { const x = R.buoyedReachLane(base, F, w, BUF, opts); x.track = x.path.map((p) => F.toEN(p)); return x; };
  const st = (x) => (near(eAtN(x.track, 1000), 95.5) ? "1" : "-") + (near(eAtN(x.track, 4500), 95.5) ? "2" : "-");
  const both = reach({ marks: [], natural: true });
  const in2 = reach({ marks: [], natural: true, noNatural: [{ e: 95, n: 4500 }] }), in1 = reach({ marks: [], natural: true, noNatural: [{ e: 95, n: 1000 }] });
  const nearer1 = reach({ marks: [], natural: true, noNatural: [{ e: -100, n: 2600 }] }), nearer2 = reach({ marks: [], natural: true, noNatural: [{ e: -100, n: 2900 }] });
  check("14. ONE STRETCH LEFT OUT (buoyedReachLane `noNatural`): a fault in the second river leaves the first laned and the "
        + "second her own route, a fault in the first the reverse; a fault in the water between them takes the NEARER; and "
        + "`dropped` counts one each time, none with no fault",
        () => st(both) === "12" && both.dropped === 0 && both.natural === true
              && st(in2) === "1-" && in2.dropped === 1 && st(in1) === "-2" && in1.dropped === 1
              && st(nearer1) === "-2" && nearer1.dropped === 1 && st(nearer2) === "1-" && nearer2.dropped === 1
              && near(eAtN(in2.track, 4500), -100, 0.05) && near(eAtN(in1.track, 1000), -100, 0.05),
        () => "none " + st(both) + "/" + both.dropped + "; in the second " + st(in2) + "/" + in2.dropped + "; in the first " + st(in1) + "/" + in1.dropped
              + "; between, nearer the first " + st(nearer1) + "/" + nearer1.dropped + "; nearer the second " + st(nearer2) + "/" + nearer2.dropped);
  // (her path is at e -100: a point 990 m abeam of it at n 1000 is within NATURAL_FAULT_M of the first river, 1010 m is not)
  const at990 = reach({ marks: [], natural: true, noNatural: [{ e: -1090, n: 1000 }] }), at1010 = reach({ marks: [], natural: true, noNatural: [{ e: -1110, n: 1000 }] });
  check("14b. ... WITHIN NATURAL_FAULT_M (1000 m) of the fault and no further: a fault 990 m from the nearest stretch leaves "
        + "it out, one 1010 m from it leaves every stretch laid (it is no natural stretch's)",
        () => R.NATURAL_FAULT_M === 1000 && st(at990) === "-2" && at990.dropped === 1 && st(at1010) === "12" && at1010.dropped === 0,
        () => "990 m: " + st(at990) + "/" + at990.dropped + "; 1010 m: " + st(at1010) + "/" + at1010.dropped);
  const twice = reach({ marks: [], natural: true, noNatural: [{ e: 95, n: 4500 }, { e: 95, n: 4500 }] });
  // (a fault in the water between them, 600 m from the first river and 900 m from the second - both within reach of it)
  const between1 = reach({ marks: [], natural: true, noNatural: [{ e: -100, n: 2600 }] });
  const between2 = reach({ marks: [], natural: true, noNatural: [{ e: -100, n: 2600 }, { e: -100, n: 2600 }] });
  const each = reach({ marks: [], natural: true, noNatural: [{ e: 95, n: 4500 }, { e: 95, n: 1000 }] });
  const notAsked = reach({ marks: [], noNatural: [{ e: 95, n: 4500 }] });
  check("14c. ... EACH FAULT IN TURN TAKES THE NEAREST STILL LAID: the same fault twice takes the second river and then "
        + "nothing (the first is 2 km from it) - and a fault between them, within reach of both, takes the nearer and, "
        + "said again, THE OTHER (not the one already gone); a fault in each takes both, and no lane is left; and with no "
        + "natural lane asked for, a fault is nothing",
        () => st(twice) === "1-" && twice.dropped === 1 && each.dropped === 2 && each.used === false && st(each) === "--"
              && st(between1) === "-2" && between1.dropped === 1 && st(between2) === "--" && between2.dropped === 2 && between2.used === false
              && notAsked.used === false && st(notAsked) === "--",
        () => "twice " + st(twice) + "/" + twice.dropped + "; between, once " + st(between1) + "/" + between1.dropped + ", twice " + st(between2) + "/" + between2.dropped
              + " used " + between2.used + "; one in each " + st(each) + "/" + each.dropped + " used " + each.used + "; not asked: used " + notAsked.used);
}

// ── 15. one stretch at fault costs her no other (channelLaneRoute) ───────────────────────────────────────────────────
// Two rivers in line again (A: n -3600..-1500, B: n -100..2000), and past B's end a breakwater out from the east, its end
// `off` m from her route, which bends `deg` to starboard round it. B's line eases back to her route as it reaches the
// breakwater, so she comes to the bend on a different line - and what the smoothing and the gate make of that is, in a
// few placements, a route the judge refuses: a turn that is the lane's own, or a graze of the breakwater.
const WALL_RIVERS = [land(rect(-900, -3600, -200, -1500)), land(rect(200, -3600, 900, -1500)), land(rect(-900, -1500, -400, -100)), land(rect(400, -1500, 900, -100)),
                     land(rect(-900, -100, -200, 2000)), land(rect(200, -100, 900, 2000))];
const wallCase = (off, deg, n0, marks) => {
  const th = deg * Math.PI / 180, L = 3000, nb = n0 + 12 + off;
  const base = [{ e: -100, n: -5000 }, { e: -100, n: nb }, { e: -100 + L * Math.sin(th), n: nb + L * Math.cos(th) }];
  const w = model({ polys: WALL_RIVERS.concat([land(rect(-100 + off, n0, 900, n0 + 12), "a breakwater")]), marks: marks || [] });
  const asked = lane(w, base, NAT), old = lane(w, base);
  const a = near(eAtN(asked.track, -2500), 95.5), b = near(eAtN(asked.track, 1000), 95.5);
  return { asked, old, kind: a && b ? "both" : a ? "A alone" : b ? "B alone" : JSON.stringify(asked.route) === JSON.stringify(old.route) ? "as it was" : "other" };
};
const WALL_MK = [mark(-150, -3050, GREEN, 1, "able rock"), mark(190, -2550, RED, 2, "baker light", true), mark(-150, -2050, GREEN, 3, "cast ledge")];
if (process.env.NATURAL_FIND) {
  for (const off of [6, 10]) for (const deg of [32, 38, 43]) for (const n0 of [2250, 2350, 2450, 2550, 2650]) {
    const c = wallCase(off, deg, n0);
    console.log("  find: breakwater " + off + " m off, bend " + deg + ", at n " + n0 + " -> " + c.kind + " (" + howOf(c.asked) + ")");
  }
  // (with the marks down river A: 15d's "A's reach and line, B her own route" reads "other" here, 15e's and 15f's "as it was")
  for (const off of [6, 8, 10, 12]) for (const deg of [35, 38, 41, 43, 46]) for (const n0 of [2250, 2300, 2400, 2500]) {
    const c = wallCase(off, deg, n0, WALL_MK);
    console.log("  find, marked: breakwater " + off + " m off, bend " + deg + ", at n " + n0 + " -> " + c.kind + " (" + howOf(c.asked) + " | not asked " + howOf(c.old) + ")");
  }
}
{
  const turn = wallCase(10, 43, 2450), graze = wallCase(10, 38, 2550), far = wallCase(6, 43, 2450), fine = wallCase(10, 32, 2550);
  check("15. ONE STRETCH AT FAULT COSTS HER NO OTHER (channelLaneRoute; NATURAL_DROP_ROUNDS): where the lane of both rivers "
        + "is refused for what river B's line makes of the bend past the breakwater - a turn that is the lane's own in one "
        + "placement, a graze of the breakwater in another - the lane ships with river A alone: A laned, B her own route. "
        + "(Before, one stretch at fault cost her every natural channel on the route.)",
        () => turn.kind === "A alone" && graze.kind === "A alone" && turn.asked.lane && graze.asked.lane
              && near(eAtN(turn.asked.track, 1000), -100, 0.6) && near(eAtN(graze.asked.track, 1000), -100, 0.6)
              && !!turn.asked.how.natural && !!graze.asked.how.natural,
        () => "the turn: " + turn.kind + " (" + howOf(turn.asked) + ", e " + es(turn.asked, [-2500, -800, 1000]) + "); the graze: " + graze.kind
              + " (" + howOf(graze.asked) + ", e " + es(graze.asked, [-2500, -800, 1000]) + ")");
  check("15b. ... WHERE NO STRETCH STANDS NEAR THE FAULT, THE LANE AS IT WAS: in a third placement the bend is refused "
        + "with B left out too (what is left of the lane is 4 km from it) - and she gets the route she had before any of "
        + "this, point for point, with no lane claimed",
        () => far.kind === "as it was" && !far.asked.lane && only(far.asked, "-"),
        () => far.kind + " (" + howOf(far.asked) + ", " + far.asked.route.length + " points; not asked " + far.old.route.length + ")");
  check("15c. ... and a placement the judge has no quarrel with ships both rivers (the control: the fixtures above fail for "
        + "what they are, not for the breakwater being there)",
        () => fine.kind === "both" && only(fine.asked, "natural"), () => fine.kind + " (" + howOf(fine.asked) + ")");
  // ... with three marks down river A (a buoyed reach between them, the river's own line either side of it)
  const MK = WALL_MK;
  const mk = wallCase(10, 32, 2300, MK), ST = [-3400, -2800, -2500, -1700, -800, 1000];
  check("15d. ... AND HER BUOYED REACH IS NEVER LOST FOR IT: with marks down river A the lane of everything is refused for "
        + "river B's line at the bend, the lane WITHOUT natural stretches (the buoyed reach alone) is no worse - and what "
        + "ships is that reach, river A's own line either side of it, and B her own route; not asked, the reach alone",
        () => all(mk.asked, [-2800, -2500], 82.5) && near(eAtN(mk.asked.track, 1000), -100, 0.6) && eAtN(mk.asked.track, -1700) > 60
              && !!mk.asked.how.reach && !!mk.asked.how.natural && mk.asked.lane
              && all(mk.old, [-2800, -2500], 82.5) && !!mk.old.how.reach && !mk.old.how.natural && eAtN(mk.old.track, -1700) < 0,
        () => "asked " + es(mk.asked, ST) + " (" + howOf(mk.asked) + "); not asked " + es(mk.old, ST) + " (" + howOf(mk.old) + ")");
  // (two more placements with the marks. In the first the lane less river B is refused as well, and no stretch stands
  //  within reach of what the judge found then: the lane WITHOUT natural stretches, judged no worse, is what ships.)
  const less = wallCase(8, 41, 2250, MK);
  check("15e. ... NOR WHERE THE LANE LESS THE STRETCH AT FAULT IS REFUSED TOO: a lane the judge refused never ships for "
        + "having had a stretch left out - what ships is her buoyed reach as it was before natural channels, the route "
        + "not asked, point for point, and no natural channel claimed",
        () => less.kind === "as it was" && less.asked.lane && only(less.asked, "reach") && all(less.asked, [-2800, -2500], 82.5)
              && near(eAtN(less.asked.track, 1000), -100, 0.6),
        () => less.kind + ": " + es(less.asked, ST) + " (" + howOf(less.asked) + "); not asked (" + howOf(less.old) + ")");
  // (... and in the second the lane without natural stretches - her buoyed reach alone - is refused too. Nothing more is
  //  laid: the lane is not kept at all there, as it was not before natural channels, and every further laying is a
  //  second of a plan's time. Without that rule this placement ships river A's reach and line, judged no worse - what
  //  is refused here is refused for what the smoothing makes of the bend 4 km on, not for anything in river A.)
  const none = wallCase(6, 43, 2500, MK);
  check("15f. ... AND WHERE HER BUOYED REACH ALONE IS REFUSED TOO, NOTHING MORE IS TRIED: no reach and no natural channel "
        + "is laid or claimed, as before natural channels - the route not asked, point for point (her own, which leaves "
        + "the three marks on their hands as it is)",
        () => none.kind === "as it was" && only(none.asked, "-") && only(none.old, "-") && all(none.asked, [-2800, -2500, 1000], -100, 0.6)
              && none.asked.how.marks.kept === 3 && none.asked.how.marks.wrong === 0,
        () => none.kind + ": " + es(none.asked, ST) + " (" + howOf(none.asked) + ", marks kept " + none.asked.how.marks.kept + "); not asked (" + howOf(none.old) + ")");
}

// ── 16. where the new turn is ────────────────────────────────────────────────────────────────────────────────────────
{
  // (the corners of tests/enc_channel.js 88b: a straight route, and lanes with a 57 degree S-turn, the route's own corner,
  //  and a turn under the limit)
  const A = [{ e: 0, n: 0 }, { e: 0, n: 1000 }, { e: 0, n: 2000 }];
  const dog = (deg) => { const t = Math.tan(deg * Math.PI / 180); return [{ e: 0, n: 0 }, { e: 0, n: 900 }, { e: 100 * t, n: 1000 }, { e: 100 * t, n: 2000 }]; };
  const S = dog(57), B2 = dog(40), at = R.newLaneTurnAt(A, S);
  const C = [{ e: 0, n: 0 }, { e: 0, n: 900 }, { e: 154, n: 1000 }], atC = R.newLaneTurnAt(C, C);
  check("16. WHERE THE NEW TURN IS (`newLaneTurnAt`): the vertex of the laned route that turns more than MARK_JOIN_MAX_DEG "
        + "with no turn as sharp near it on the route without the lane - the judge's `at`, which says which stretch is at "
        + "fault; null for a turn under the limit and for a corner the route had already; and `newLaneTurn` is its yes or no",
        () => !!at && near(at.e, 0, 0.01) && near(at.n, 900, 0.01) && R.newLaneTurn(A, S) === true
              && R.newLaneTurnAt(A, B2) === null && R.newLaneTurn(A, B2) === false && atC === null && R.newLaneTurn(C, C) === false,
        () => "the S-turn at " + JSON.stringify(at) + "; under the limit " + JSON.stringify(R.newLaneTurnAt(A, B2)) + "; the route's own corner " + JSON.stringify(atC));
}

// ── THE PLANNER'S WORLD: a chart of its own, the DriX with the EM712 gondola ─────────────────────────────────────────
const ENF = { land: true, depth: true, haz: true, area: false, wreck: true, chan: true };
V.NOGO_MIN_DEPTH_M = 3.15; V.OPER_MIN_DEPTH_M = 4.0; V.NOGO_BUFFER_M = 5; V.AIR_DRAFT_M = 2.85; V.OVERHEAD_CLEARANCE_M = 1.0;
const GF = planeFrame({ lat: 44.0, lon: -69.0 });
const LLc = (e, n) => { const q = GF.fromEN(e, n); return [q.lon, q.lat]; };
const gll = (e, n) => { const q = GF.fromEN(e, n); return { lat: q.lat, lon: q.lon }; };
const gen = (q) => GF.toEN(q);
const grect = (e0, n0, e1, n1) => [[LLc(e0, n0), LLc(e1, n0), LLc(e1, n1), LLc(e0, n1), LLc(e0, n0)]];
const area = (d1, d2, e0, n0, e1, n1) => ({ role: "depth_area", cls: "Depth_Area", props: { DRVAL1: d1, DRVAL2: d2 }, geometry: { type: "Polygon", coordinates: grect(e0, n0, e1, n1) } });
const gland = (e0, n0, e1, n1) => ({ role: "land", cls: "Land_Area", props: {}, geometry: { type: "Polygon", coordinates: grect(e0, n0, e1, n1) } });
const fairway = (e0, n0, e1, n1) => ({ role: "fairway", cls: "Fairway", props: {}, geometry: { type: "Polygon", coordinates: grect(e0, n0, e1, n1) } });
const SEA = area(10, 30, -20000, -20000, 20000, 20000);
const world = (feats) => { const was = sea.waterOffset; sea.waterOffset = 0;
  try { return buildKeepouts(GF, ENF, { min: 4.0, max: 0 }, [SEA, ...feats]); } finally { sea.waterOffset = was; } };
const onWorld = (ko) => Object.assign(nogo, { ready: true, frame: GF, ko, buffer: 5, bbox: null, unread: null, ais: null });
const SW = { OPEN_WATER: true, CHANNEL_FIRST: true, NATURAL_CHANNELS: true };
const withV = (sw, fn) => { const was = { ...V }; Object.assign(V, SW, sw); try { return fn(); } finally { Object.assign(V, was); } };
const plan = (ko, A, B, sw = {}, o = {}) => withV(sw, () => { onWorld(ko); const r = P.planNogoRoute(A, B, { holdR: 20, setMs: 0, ...o });
  if (!r.error) r.track = [A, ...r.route].map(gen); return r; });
const RIVER_FEATS = [gland(-900, -3000, -200, 7000), gland(200, -3000, 900, 7000)];
const GRIVER = world(RIVER_FEATS), GCUT = world([...RIVER_FEATS, fairway(-50, 1000, 50, 2500)]);
const PA = gll(-100, -1500), PB = gll(-100, 4500), PMID = [0, 1000, 2000, 3000];

// ── 17. the planner ──────────────────────────────────────────────────────────────────────────────────────────────────
{
  const base = [gll(0, -1500), gll(0, 4500)];
  const wrap = (sw) => withV(sw, () => { onWorld(GRIVER); const r = P.channelLaneRoute(base, GF, GRIVER, 5, {}); r.track = r.route.map(gen); return r; });
  const on = wrap({}), off = wrap({ NATURAL_CHANNELS: false }), unset = wrap({ NATURAL_CHANNELS: undefined });
  check("17. THE PLANNER'S OWN CALL (passage.js channelLaneRoute) asks for the natural lane wherever V.NATURAL_CHANNELS is "
        + "not false - the default, and a page that never set it - and with it false lays the lane as it was",
        () => V.NATURAL_CHANNELS === true && all(on, PMID, 95.2, 1.0) && only(on, "natural") && all(unset, PMID, 95.2, 1.0)
              && all(off, PMID, 0, 0.05) && !off.lane,
        () => "on " + es(on, PMID) + " (" + howOf(on) + "); unset " + es(unset, PMID) + "; off " + es(off, PMID) + " (" + howOf(off) + ")");
  const go = plan(GRIVER, PA, PB), goOff = plan(GRIVER, PA, PB, { NATURAL_CHANNELS: false }), back = plan(GRIVER, PB, PA);
  check("17b. A GO-TO UP THE RIVER rides it - three quarters across, the banner's lane - and back down it the other side; "
        + "with Natural channels off, her route as the search found it and no lane said",
        () => !go.error && all(go, PMID, 94.6, 1.2) && !!go.how.natural && go.lane && !back.error && all(back, PMID, -94.6, 1.2) && !!back.how.natural
              && !goOff.error && PMID.every((n) => Math.abs(eAtN(goOff.track, n)) < 60) && !(goOff.how && goOff.how.natural) && !goOff.lane,
        () => "up " + es(go, PMID) + " (" + howOf(go) + "); down " + es(back, PMID) + "; off " + es(goOff, PMID) + " (" + howOf(goOff) + ")");
  // at the guard's standoff (10 kn: 14.7 m): the lane is re-gated there, and what ships still says natural
  const st = plan(GRIVER, PA, PB, {}, { standoffM: 14.74 });
  const least = Math.min(...PMID.map((n) => 200 - Math.abs(eAtN(st.track, n))));
  check("17c. ... AT THE GUARD'S STANDOFF TOO (keepStandoff): planned at 14.7 m the route still rides the river's line, no "
        + "nearer the bank than the standoff, and what ships still says the natural channel's lane",
        () => !st.error && all(st, PMID, 89.6, 6) && !!st.how.natural && st.lane && least > 14.74,
        () => es(st, PMID) + " (" + howOf(st) + "); least water to the bank " + f1(least) + " m");
  const cut = plan(GCUT, PA, PB), cutOff = plan(GCUT, PA, PB, { NATURAL_CHANNELS: false });
  check("17d. ... AND A CHARTED CUT THROUGH PART OF THE RIVER (17's river with a 100 m Fairway through 1.5 km of it): the "
        + "river's line to the cut, the cut's own line through it, the river's line beyond - both said; with Natural "
        + "channels off, the chart's lane in the cut alone",
        () => !cut.error && all(cut, [0, 500, 3000, 4000], 94.6, 1.2) && all(cut, [1200, 1750, 2300], 25.6, 1.2) && !!cut.how.natural && !!cut.how.charted
              && !cutOff.error && all(cutOff, [1200, 1750, 2300], 25.6, 1.2) && !cutOff.how.natural && !!cutOff.how.charted
              && [0, 4000].every((n) => Math.abs(eAtN(cutOff.track, n)) < 60),
        () => "on " + es(cut, CUT_NS) + " (" + howOf(cut) + "); off " + es(cutOff, CUT_NS) + " (" + howOf(cutOff) + ")");
  // WHAT THE STANDOFF'S RE-GATE SAYS OF WHAT IT KEEPS, AND WHAT IT REFUSES (keepStandoff, asked directly: a lane handed
  // to it as the planner hands one, on an empty chart, its fallback the same straight route).
  const hw = (o) => ({ pairs: false, charted: false, narrow: false, reach: false, natural: false, gaps: false, chartedShortM: 0,
                       marks: { kept: 0, wrong: 0, stbd: 0, port: 0 }, ...o });
  const E0 = model({}), SA = { e: -60, n: 0 }, SB = { e: -60, n: 3000 }, LLs = (t) => t.map((q) => ll(q.e, q.n));
  const stand = (kr, want) => { const was = { ...nogo }; Object.assign(nogo, { ready: true, frame: F, ko: E0, buffer: 5, bbox: null, unread: null, ais: null });
    try { return P.keepStandoff(kr, LLs([SA, SB]), F, E0, want); } finally { Object.assign(nogo, was); } };
  const krOf = (h, route, marks, extra) => ({ route: LLs(route || [SA, SB]), lane: true, partial: !!h.gaps, marks: marks || [], keep: [], stubs: true, chartOwn: null,
                                              how: hw(h), ...extra });
  const sayS = (o) => o.lane + "/" + o.partial + "/" + P.buoyageNote(o.lane, o.partial, o.how);
  const sGaps = stand(krOf({ gaps: true }), 20), sBoth = stand(krOf({ pairs: true, gaps: true }), 20), sPairs = stand(krOf({ pairs: true }), 20), sNone = stand(krOf({}), 20);
  check("17e. ... AND WHAT IT KEEPS IS SAID AS IT WAS (keepStandoff): a route with gaps and no lane kept is still said - "
        + "\"no lane kept\", PARTIAL - and a lane with gaps is PARTIAL as well; a whole lane is not, and nothing to say "
        + "is no lane",
        () => sayS(sGaps) === "true/true/Keeping right: no lane kept \u2014 PARTIAL: some of this route is not laned"
              && sayS(sBoth) === "true/true/Keeping right: channel lane, centerline to port \u2014 PARTIAL: some of this route is not laned"
              && sayS(sPairs) === "true/false/Keeping right: channel lane, centerline to port" && sayS(sNone) === "false/false/",
        () => "gaps only: " + sayS(sGaps) + " | a lane with gaps: " + sayS(sBoth) + " | a lane: " + sayS(sPairs) + " | nothing: " + sayS(sNone));
  // ... and an offshore mark (22): a mark 60 m to starboard of her route, the lane handed in passing it 15 m off
  const M0 = { e: 0, n: 1500 }, mk0 = () => [{ m: M0, keepStbd: true, offshore: { stbdM: 100, portM: Infinity }, min: 30, pull: false }];
  const lanedIn = [SA, { e: -15, n: 1300 }, { e: -15, n: 1700 }, SB], lanedOut = [SA, { e: -35, n: 1300 }, { e: -35, n: 1700 }, SB];
  const kr1 = (h, route) => krOf(h, route, mk0(), { withoutReach: { route: LLs([SA, SB]), keep: [] } });
  const sIn = stand(kr1({ natural: true }, lanedIn), 5), sInReach = stand(kr1({ reach: true }, lanedIn), 5), sOut = stand(kr1({ natural: true }, lanedOut), 5);
  const eM = (o) => eAtN(o.route.map((q) => F.toEN(q)), 1500);
  check("17f. ... AND A NATURAL LANE INSIDE AN OFFSHORE MARK'S BERTH DOES NOT SHIP AT THE STANDOFF: one that passes such a "
        + "mark 15 m off, where her route without it passes 60 m off, is refused for that route - no lane, the mark not "
        + "counted inside its berth; one that passes it 35 m off ships; and a reach's lane is judged as it always was "
        + "(kept, and the mark counted inside its berth)",
        () => near(eM(sIn), -60, 0.05) && !sIn.lane && !sIn.how.natural && sIn.how.marks.offshore === 1 && sIn.how.marks.offshoreClose === 0
              && near(eM(sOut), -35, 0.05) && sOut.lane && !!sOut.how.natural && sOut.how.marks.offshoreClose === 0
              && near(eM(sInReach), -15, 0.05) && sInReach.lane && !!sInReach.how.reach && sInReach.how.marks.offshoreClose === 1,
        () => "15 m off: e " + f1(eM(sIn)) + " lane " + sIn.lane + " " + JSON.stringify(sIn.how.marks) + "; 35 m off: e " + f1(eM(sOut)) + " lane " + sOut.lane
              + "; a reach's, 15 m off: e " + f1(eM(sInReach)) + " lane " + sInReach.lane + " inside " + sInReach.how.marks.offshoreClose);
}

// ── 18. only a transit ───────────────────────────────────────────────────────────────────────────────────────────────
{
  const start = gll(-100, -2500), wps = [gll(-100, 500), gll(-100, 3500)];
  const rp = (keepRightAll, sw = {}) => withV(sw, () => { onWorld(GRIVER); const r = P.routePlan(start, wps, keepRightAll, 0);
    r.track = [start, ...r.route].map(gen); return r; });
  const pl = rp(false), tr = rp(true), trOff = rp(true, { NATURAL_CHANNELS: false });
  check("18. ONLY A TRANSIT (Andy, 2026-08-31, which stands: \"while running various survey patterns the rule should not be "
        + "considered\"): a plan's approach up the river rides its line; the survey line after it is flown as drawn, on her "
        + "own line; the same two legs as a drawn transit ride it both; and with Natural channels off neither does",
        () => near(eAtN(pl.track, -1000), 94.6, 1.5) && all(pl, [1500, 2000, 2500], -100, 0.05) && !!pl.how.natural
              && near(eAtN(tr.track, -1000), 94.6, 1.5) && all(tr, [1500, 2000, 2500], 94.6, 1.5) && !!tr.how.natural
              && all(trOff, [-1000, 2000], -100, 0.05) && !trOff.how.natural,
        () => "a plan: " + es(pl, [-1000, 1500, 2000, 2500]) + " (" + howOf(pl) + "); a transit: " + es(tr, [-1000, 1500, 2000, 2500]) + " (" + howOf(tr)
              + "); off: " + es(trOff, [-1000, 2000]) + " (" + howOf(trOff) + ")");
  // WHAT A TRANSIT SAYS OF A CHARTED CUT IT RODE (`how.naturalCut` handed on by routePlan, and by keepStandoff where the
  // lane is re-gated at the guard's standoff): 17's river with a Fairway along its starboard side, 60 to 190 m east of
  // the middle, through 1.5 km of it.
  const GSTB = world([...RIVER_FEATS, fairway(60, 1000, 190, 2500)]);
  const tr2 = (ko, so) => withV({}, () => { onWorld(ko); const r = P.routePlan(start, [gll(-100, 3500)], true, so); r.track = [start, ...r.route].map(gen); return r; });
  const tc0 = tr2(GSTB, 0), tc1 = tr2(GSTB, 14.74), tn0 = tr2(GRIVER, 0), tn1 = tr2(GRIVER, 14.74);
  check("18b. ... AND A TRANSIT SAYS THE CHARTED CHANNEL IT RODE THROUGH PART OF ONE (`how.naturalCut`): up 17's river with a "
        + "Fairway along its starboard side she rides the river's line to the cut, the cut's own line through it (157 m) "
        + "and says both - in calm water and at the guard's standoff; in the river with no cut, the natural channel "
        + "alone, at both",
        () => [tc0, tc1].every((r) => !r.error && !!r.how.natural && r.how.naturalCut === true && all(r, [1200, 1750, 2300], 156.5, 1.5))
              && near(eAtN(tc0.track, 0), 94.6, 1.5) && [tn0, tn1].every((r) => !r.error && !!r.how.natural && !r.how.naturalCut),
        () => "the cut: " + es(tc0, [0, 1200, 1750, 2300]) + " cut " + tc0.how.naturalCut + "; at the standoff " + es(tc1, [0, 1200, 1750, 2300]) + " cut "
              + tc1.how.naturalCut + "; no cut: " + !!tn0.how.naturalCut + ", " + !!tn1.how.naturalCut);
}

// ── 19. the worker ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const job = (Vx) => routeReply({ id: 1, op: "route", args: { start: gll(-100, -2500), wps: [gll(-100, 3500)], keepRightAll: true, standoffM: 0 },
    ko: { id: "river", n: koCount(GRIVER) }, models: [{ id: "river", ko: GRIVER }], keep: [],
    state: { V: { ...V, ...SW, ...Vx }, nogo: { ready: true, buffer: 5, bbox: null, unread: null, ais: null }, frameRef: GF.ref } });
  const w1 = job({}), w2 = job({ NATURAL_CHANNELS: false });
  Object.assign(V, SW);                                            // (routeReply writes the shared V: put the defaults back)
  const eOf = (w) => (w.ok ? f1(eAtN([gll(-100, -2500), ...w.out.route].map(gen), 1000)) : w.error);
  check("19. THE WORKER (route_job.js) plans with the page's switch: a transit job with the V block as the page holds it "
        + "rides the river's line and says so; with NATURAL_CHANNELS false in the block, neither",
        () => w1.ok && !!w1.out.how.natural && near(+eOf(w1), 94.6, 1.5) && w2.ok && !w2.out.how.natural && near(+eOf(w2), -100, 0.05),
        () => "on: e " + eOf(w1) + " natural " + (w1.ok && !!w1.out.how.natural) + "; off: e " + eOf(w2) + " natural " + (w2.ok && !!w2.out.how.natural));
}

// ── 20. the words ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const how = (o) => ({ pairs: false, charted: false, narrow: false, reach: false, natural: false, gaps: false, marks: { kept: 0, wrong: 0, stbd: 0, port: 0 }, ...o });
  const nat = P.buoyageNote(true, false, how({ natural: true })), both = P.buoyageNote(true, false, how({ charted: true, natural: true }));
  const part = P.buoyageNote(true, true, how({ natural: true, gaps: true }));
  check("20. THE BANNER SAYS WHAT SHE DOES AND WHERE (passage.js buoyageNote, laneHow): \"Keeping right: right of center in "
        + "the natural channel\" - beside the charted channel's words where both were ridden, and PARTIAL where some of the "
        + "route is not laned; nothing for no lane",
        () => nat === "Keeping right: right of center in the natural channel" && /^Keeping right: /.test(both) && /charted channel/i.test(both)
              && /right of center in the natural channel/.test(both) && /PARTIAL: some of this route is not laned$/.test(part)
              && P.laneHow(how({ natural: true })).join("|") === "right of center in the natural channel" && !P.buoyageNote(false, false, how({})),
        () => nat + " || " + both + " || " + part);
  // No operator-facing "Rule 9" (his 2026-12-02 call): in the page, the playback page, every module and the server the
  // words survive only in comments - the record of what was decided, and when - never where she or the operator is
  // shown them. (The manuals' dated notes are not read here: they are that record.)
  //   THE READER KNOWS A COMMENT FROM A STRING (the review, 2026-12-03: it took a `//` anywhere before the words for a
  // comment, so a URL in a string hid what followed it; it read the one spelling "Rule 9"; and it read neither the
  // playback page nor the server). Each character of a line is a comment's, a string's or neither - code, or a page's
  // own text - and a mention anywhere but in a comment is SHOWN:
  //   js:   // to the line's end (not `://`, a URL's), /* */ over lines, '..' and ".." on a line, `..` over lines;
  //   html: the same - its scripts and its styles - and <!-- --> over lines;
  //   py:   # to the line's end, '..' and ".." on a line, a triple quote that OPENS A STATEMENT (a docstring: nothing
  //         before it on its line, and no bracket open) a comment over lines, any other triple quote a string.
  // (A quote left open at a line's end was an apostrophe in a page's own words, and nothing of it carries over. What
  //  the reader gets wrong it gets wrong toward SHOWN.)
  const RULE9 = /rule[\s_-]*(?:9|nine)\b/ig, isRule9 = (s) => /rule[\s_-]*(?:9|nine)\b/i.test(s);
  const shownIn = (text, kind) => {
    const hits = [], lines = text.split("\n");
    let block = null, depth = 0;
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li], cls = new Array(line.length).fill(" ");
      let i = 0, q = null;
      while (i < line.length) {
        if (block) {
          if (block.end === "`") {                                  // (a template literal: an escaped backtick is not its end)
            let j = i; while (j < line.length && !(line[j] === "`" && line[j - 1] !== "\\")) j++;
            cls.fill("s", i, Math.min(j + 1, line.length)); i = j + 1; if (j < line.length) block = null;
          } else {
            const e = line.indexOf(block.end, i), stop = e < 0 ? line.length : e + block.end.length;
            cls.fill(block.cls, i, stop); i = stop; if (e >= 0) block = null;
          }
          continue;
        }
        const ch = line[i];
        if (q) { cls[i] = "s"; if (ch === "\\") { if (i + 1 < line.length) cls[i + 1] = "s"; i += 2; continue; } if (ch === q) q = null; i++; continue; }
        if (kind === "py") {
          if (ch === "#") { cls.fill("c", i); break; }
          const three = line.substr(i, 3);
          if (three === '"""' || three === "'''") {
            const doc = !line.slice(0, i).trim() && depth === 0;
            cls.fill(doc ? "c" : "s", i, i + 3); i += 3; block = { end: three, cls: doc ? "c" : "s" }; continue;
          }
          if ("([{".includes(ch)) depth++; else if (")]}".includes(ch)) depth = Math.max(0, depth - 1);
        } else {
          if (line.startsWith("//", i) && line[i - 1] !== ":") { cls.fill("c", i); break; }
          if (line.startsWith("/*", i)) { block = { end: "*/", cls: "c" }; continue; }
          if (kind === "html" && line.startsWith("<!--", i)) { block = { end: "-->", cls: "c" }; continue; }
          if (ch === "`") { cls[i] = "s"; i++; block = { end: "`", cls: "s" }; continue; }
        }
        if (ch === '"' || ch === "'") { q = ch; cls[i] = "s"; i++; continue; }
        i++;
      }
      RULE9.lastIndex = 0;
      for (let m; (m = RULE9.exec(line));) if (cls[m.index] !== "c") hits.push(li + 1);
    }
    return { hits, open: block ? block.end : null };
  };
  // ITS OWN RIGOR: planted lines, each with how many mentions it must find shown
  const PLANT = [
    ["js", 'const s = "Rule 9: keep right";', 1], ["js", 'const u = "http://x/y", t = "rule nine";', 1],
    ["js", "const t = 'x'; // Rule 9 was said here", 0], ["js", "/* Rule 9 */ const a = 1;", 0], ["js", "/* one\n Rule 9\n*/ const a = 1;", 0],
    ["js", 'const k = "RULE_9";', 1], ["js", 'const c = "a // b Rule 9";', 1], ["js", "const h = `\n  // Rule 9 in a page's text\n`;", 1],
    ["js", "x = 1; // see https://x/y: Rule 9", 0], ["js", 'const w = "rule 90"; const v = "ruler 9";', 0],
    ["js", 'const e = "it\\"s"; // Rule 9', 0], ["js", 'const e = "it\\"s Rule 9";', 1], ["js", "label = rule9 + 1;", 1],
    ["html", '<div title="Rule 9: stay right">', 1], ["html", "<!-- Rule 9 -->", 0], ["html", "<!--\n Rule 9\n--> <b>ok</b>", 0],
    ["html", "<td>Rule 9 lane</td>", 1], ["html", "<style>/* Rule 9 */</style>", 0], ["html", "<script>const a = 1; // Rule 9\n</script>", 0],
    ["html", "<p>rule-9 and Rule Nine</p>", 2],
    ["py", 's = "Rule 9"  # said', 1], ["py", "# Rule 9", 0], ["py", 'def f():\n    """Rule 9 was the name."""\n    return 1', 0],
    ["py", 'def f():\n    """One.\n\n    Rule 9 was the name.\n    """\n    return 1', 0], ["py", 'msg = """Rule 9 text"""', 1],
    ["py", 'p.add_argument("--x", help=(\n    """Rule 9 text"""))', 1], ["py", 'x = {"a": 1}  # Rule 9', 0], ["py", "s = 'a # b Rule 9'", 1],
    ["py", 'msg = """one\nRule 9 two\n"""', 1],
  ];
  const plantBad = PLANT.filter(([kind, text, want]) => { const r = shownIn(text, kind); return r.hits.length !== want || r.open; });
  const readLF = (f) => fs.readFileSync(f, "utf8").split("\r\n").join("\n");
  const PY = fs.existsSync(path.join(APP, "asv_console.py")) ? APP : path.join(__dirname, "..");   // (the server: beside static/)
  const FILES = [["asv.html", "html", H], ["playback.html", "html", readLF(path.join(APP, "static", "playback.html"))],
    ...fs.readdirSync(path.join(APP, "static", "js")).filter((f) => f.endsWith(".js")).map((f) => [f, "js", readLF(JS(f))]),
    ...fs.readdirSync(PY).filter((f) => f.endsWith(".py")).map((f) => [f, "py", readLF(path.join(PY, f))])];
  const shown = [], open = []; let mentions = 0;
  for (const [name, kind, text] of FILES) {
    const r = shownIn(text, kind); mentions += (text.match(RULE9) || []).length;
    r.hits.forEach((h) => shown.push(name + ":" + h)); if (r.open) open.push(name + " (" + r.open + ")");
  }
  const every = [true, false].flatMap((partial) => [{ natural: true }, { charted: true }, { reach: true }, { pairs: true }, { narrow: true },
    { marks: { kept: 2, wrong: 1, stbd: 1, port: 1 } }, { marks: { kept: 0, wrong: 1, stbd: 0, port: 0 } }]
    .map((o) => P.buoyageNote(true, partial, how({ gaps: partial, ...o }))));
  check("20b. NO \"Rule 9\" IS SHOWN (Andy, 2026-12-02: \"Lets remove the specific phrasing of the 'Rule 9 Stay Right'\"): no "
        + "banner the planner words carries it, in any spelling; and in the page, the playback page, every module under "
        + "static/js and the server it stands only in comments - the record of what was decided - never in a string, in "
        + "code or in a page's own text. The reader that says so knows a comment from a string: every planted line is "
        + "read as it should be, no file ends inside a comment or a string, and the comments it passed over are there",
        () => plantBad.length === 0 && shown.length === 0 && open.length === 0 && mentions > 0
              && FILES.some(([f]) => f === "routing.js") && FILES.some(([f]) => f === "asv_console.py")
              && every.every((s) => !isRule9(s)) && every.every((s) => /^Keeping right: \S/.test(s)),
        () => (plantBad.length ? "PLANTED LINES READ WRONG: " + plantBad.map((x) => JSON.stringify(x[1])).slice(0, 3).join(", ") + "; " : PLANT.length + " planted lines read right; ")
              + (shown.length ? "SHOWN at " + shown.slice(0, 6).join(", ") : "none shown") + " in " + FILES.length + " files (" + mentions
              + " mentions, all in comments)" + (open.length ? "; ENDS INSIDE ONE: " + open.join(", ") : "") + "; " + every.length + " banners worded");
  // NOTHING LEFT TO SAY OF A LANE IS NO BANNER (the review, 2026-12-03; passage.js buoyageNote, and keepStandoff `said`).
  const none = P.buoyageNote(true, false, how({})), noneP = P.buoyageNote(true, true, how({})), gapsOnly = P.buoyageNote(true, true, how({ gaps: true }));
  const wrongOnly = P.buoyageNote(true, true, how({ marks: { kept: 0, wrong: 1, stbd: 0, port: 0 } }));
  check("20c. NOTHING LEFT TO SAY OF A LANE IS NO BANNER: a lane with no kind of lane in it, no mark counted and none of its "
        + "route left unlaned words nothing (\"Keeping right: \" and a stop until the review). A mark on its wrong hand is "
        + "said whatever else is, and so is a route not laned where it was to be - \"no lane kept\", where the words "
        + "before the dash were missing",
        () => none === "" && noneP === "" && gapsOnly === "Keeping right: no lane kept — PARTIAL: some of this route is not laned"
              && wrongOnly === "Keeping right: no lane kept — 1 mark NOT left on the proper hand",
        () => JSON.stringify([none, noneP, gapsOnly, wrongOnly]));
  // ... and keepStandoff does not claim one. A natural channel's lane that the standoff's re-gate must abandon - 23
  // islets 300 m apart up the line, each passed 6 m off by a lane that clears the 5 m buffer and not a 20 m standoff:
  // more legs to splice than the gate will - while the route without the lane is clear of them all: the route without
  // it ships, and what was said of it was a lane, natural, whole.
  const isl = []; for (let k = 1; k <= 23; k++) isl.push(land(rect(-2, k * 300 - 2, 2, k * 300 + 2)));
  const koI = model({ polys: isl }), A0 = { e: -60, n: 0 }, B0 = { e: -60, n: 7200 }, laned = [A0];
  for (let k = 1; k <= 23; k++) laned.push({ e: 8, n: k * 300 - 100 }, { e: 8, n: k * 300 + 100 });
  laned.push(B0);
  const LLs = (r) => r.map((q) => ll(q.e, q.n));
  const kr = { route: LLs(laned), lane: true, partial: false, marks: [], keep: [], stubs: true, chartOwn: null, reachLaid: true,
               how: how({ natural: true, chartedShortM: 0 }), withoutReach: { route: LLs([A0, B0]), keep: [] } };
  const was = { ...nogo }; Object.assign(nogo, { ready: true, frame: F, ko: koI, buffer: 5, bbox: null, unread: null, ais: null });
  let out; try { out = P.keepStandoff(kr, LLs([A0, B0]), F, koI, 20); } finally { Object.assign(nogo, was); }
  const outE = Math.max(...out.route.map((q) => F.toEN(q).e));
  check("20d. ... AND keepStandoff CLAIMS NONE: where a natural channel's lane was all the lane a plan had and the standoff's "
        + "re-gate ships the route without it, no lane is claimed - not partial either - and the banner words nothing "
        + "(until the review: a lane, natural no longer, and \"Keeping right: \")",
        () => outE < -59 && out.lane === false && out.partial === false && !out.how.natural && !out.how.gaps
              && P.buoyageNote(out.lane, out.partial, out.how) === "" && P.laneHow(out.how).length === 0,
        () => "the route that ships: greatest easting " + f1(outE) + " (the route without the lane: -60.0); lane " + out.lane + ", partial " + out.partial
              + ", banner " + JSON.stringify(P.buoyageNote(out.lane, out.partial, out.how)));
}

// ── 21. the page ─────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const row = (H.match(/<div class="prow" title="([^"]*)"><label>Natural channels<\/label><select id="enf_natural">(.*?)<\/select><\/div>/) || []);
  const tip = (row[1] || "").split("&#10;"), sentences = (tip[0] || "").split(/(?<=[.;]) (?=[A-Z])/).length;
  check("21. THE PAGE'S SWITCH (Route rules, \"Natural channels\"): Keep right, selected, and Off; its bubble two sentences "
        + "and where the manual has more; changing it sets V.NATURAL_CHANNELS and re-words the Route rules summary",
        () => /<option value="right" selected>Keep right<\/option><option value="off">Off<\/option>/.test(row[2] || "")
              && tip.length === 2 && sentences === 2 && tip[1] === "More: Operations manual 6.4 Keeping right in channels"
              && /\$\("#enf_natural"\)\.onchange = \(\)=>\{ V\.NATURAL_CHANNELS = \$\("#enf_natural"\)\.value !== "off"; pathReadings\(\); \};/.test(H)
              && /v\("#enf_natural"\) === "off" \? " · natural channels off" : ""/.test(grab("pathReadings")),
        () => "bubble: " + tip.join(" | ") + " (" + sentences + " sentences)");
  const intent = grab("setPlanIntent");
  check("21b. THE INTENT CARD names it (setPlanIntent, on `how.natural`: \"keeping right in the NATURAL channel - right of "
        + "center between its banks\" - and \", and right of center in a charted channel through part of it\" only where "
        + "her line rode one, `how.naturalCut`: it said \"where no chart or buoy marks one\" until the review, of a stretch "
        + "whose lane may ride a charted cut's own line (9), and then the charted channel of every natural one, a river "
        + "with no charted water in it among them - the second review); the model's signature, which the log's record of "
        + "a changed model is keyed by, and the log's manifest carry the switch",
        () => /if\(how && how\.natural\)\s*\n(?:\s*\/\/[^\n]*\n)*\s*w\.push\(\{t:"lane", s:"keeping right in the NATURAL channel - right of center between its banks" \+ \(how\.naturalCut \? ", and right of center in a charted channel through part of it" : ""\)\}\);/.test(intent)
              && !/s:"[^"]*where no chart or buoy marks one/.test(intent)
              && /V\.NATURAL_CHANNELS !== false, nogo\.builtOffset/.test(grab("nogoModelSig"))
              && /natural_channels: V\.NATURAL_CHANNELS !== false/.test(H),
        () => "intent " + /how\.natural/.test(intent) + ", signature " + /NATURAL_CHANNELS/.test(grab("nogoModelSig")));
  // THE LINES TABLE'S ROWS (the review, 2026-12-03). The model's signature keys no plan: the transit and RTH rows are
  // routed again only when transitEstKey changes, and its key carried "Channel rocks" and none of the other route rules.
  // eslint-disable-next-line no-new-func
  const keyOf = (v) => new Function("nogo", "M_PER_DEG_LAT", "TRANSIT_REKEY_M", "V", grab("transitEstKey") + "\nreturn transitEstKey;")(
    { bbox: null, ready: true, band: "harbor", buffer: 5 }, 111320, 50, { REACH_ROCK: "land", OPEN_WATER: true, CHANNEL_FIRST: true, NATURAL_CHANNELS: true, ...v })(
    { lat: 43.07, lon: -70.71 }, [{ lat: 43.08, lon: -70.70 }, { lat: 43.09, lon: -70.69 }], { lat: 43.07, lon: -70.71 }, 10);
  const k0 = keyOf({}), RULES = ["OPEN_WATER", "CHANNEL_FIRST", "NATURAL_CHANNELS"];
  const keys = [k0, ...RULES.map((f) => keyOf({ [f]: false })), keyOf({ OPEN_WATER: false, CHANNEL_FIRST: false, NATURAL_CHANNELS: false }), keyOf({ REACH_ROCK: "bottom" })];
  check("21c. THE LINES TABLE'S TRANSIT AND RTH ROWS ARE ROUTED AGAIN WHEN A ROUTE RULE CHANGES (transitEstKey): Open water, "
        + "Channel first and Natural channels each make another key, as Channel rocks does - six settings, six keys - and "
        + "a rule the page has not set reads as First (until the review none of the three was in the key, and the rows "
        + "kept the other setting's distance and time)",
        () => new Set(keys).size === keys.length && RULES.every((f) => keyOf({ [f]: undefined }) === k0),
        () => new Set(keys).size + " keys of " + keys.length + " settings; unset = First: " + RULES.map((f) => keyOf({ [f]: undefined }) === k0).join(", "));
  // V IS WHAT THE CARD SHOWS FROM THE PAGE'S START (the review, 2026-12-03): each rule was written to V only when its
  // select changed.
  const sync = grab("syncRouteRules");
  // eslint-disable-next-line no-new-func
  const synced = (vals) => { const Vx = {}; new Function("V", "$", sync + "\nsyncRouteRules();")(Vx, (id) => ({ value: vals[id] })); return JSON.stringify(Vx); };
  const CARD = { "#enf_rock": "land", "#enf_openwater": "first", "#enf_channel": "first", "#enf_natural": "right" };
  const want = (o) => JSON.stringify({ REACH_ROCK: "land", OPEN_WATER: true, CHANNEL_FIRST: true, NATURAL_CHANNELS: true, ...o });
  check("21d. V IS WHAT THE CARD SHOWS FROM THE PAGE'S START (syncRouteRules): the four route rules - Channel rocks, Open "
        + "water, Channel first, Natural channels - are read from their selects once as the page starts and again whenever "
        + "it is shown, each select to its own field (until the review each was written only when its select changed)",
        () => synced(CARD) === want({}) && synced({ ...CARD, "#enf_rock": "bottom" }) === want({ REACH_ROCK: "bottom" })
              && synced({ ...CARD, "#enf_openwater": "off" }) === want({ OPEN_WATER: false })
              && synced({ ...CARD, "#enf_channel": "off" }) === want({ CHANNEL_FIRST: false })
              && synced({ ...CARD, "#enf_natural": "off" }) === want({ NATURAL_CHANNELS: false })
              && /\n\}\nsyncRouteRules\(\);\nwindow\.addEventListener\("pageshow", \(\)=>\{ syncRouteRules\(\); pathReadings\(\); \}\);\n/.test(H)
              && H.indexOf("function syncRouteRules(") > H.indexOf('$("#enf_natural").onchange'),
        () => "as shipped " + synced(CARD) + "; all four changed " + synced({ "#enf_rock": "bottom", "#enf_openwater": "off", "#enf_channel": "off", "#enf_natural": "off" }));
  // THE BUBBLES' NUMBERS ARE THE CODE'S (the review, 2026-12-03: "a gut", which is the narrow lane's either way; Off said
  // to keep right "only in charted and buoyed channels"; and Channel rocks said to choose a natural channel's pass).
  const rocks = ((H.match(/<div class="prow" title="([^"]*)"><label>Channel rocks<\/label>/) || [])[1] || "").split("&#10;");
  check("21e. THE BUBBLES SAY THE CODE'S OWN NUMBERS: Natural channels - banks up to NATURAL_MAX_WIDTH_M (500 m) apart, and "
        + "Off still keeps right in water under NARROW_MAX_M (150 m) wide; Channel rocks - the choice is the lane's "
        + "between single marks, and a natural channel gives a rock NATURAL_BERTH_M (50 m) or more; each two sentences "
        + "and where the manual has more",
        () => tip[0].includes("up to " + R.NATURAL_MAX_WIDTH_M + " m apart") && tip[0].includes("water under " + R.NARROW_MAX_M + " m wide")
              && !/\bgut\b/.test(tip[0]) && rocks.length === 2 && rocks[0].split(/(?<=[.;]) (?=[A-Z])/).length === 2
              && rocks[0].includes("between single channel marks passes a lone charted rock") && !/or in a natural channel/.test(rocks[0])
              && rocks[0].includes("A natural channel gives one " + R.NATURAL_BERTH_M + " m or more")
              && rocks[1] === "More: Operations manual 6.4 Keeping right in channels",
        () => "Natural channels: " + tip[0] + " || Channel rocks: " + rocks[0]);
  // THE CARD'S OWN WORDS, FROM THE PAGE'S OWN FUNCTION (setPlanIntent, run with the page's other names stubbed). What
  // it says of a lane is what the banner says of it (the second review, 2026-12-03: a route with gaps and no lane kept
  // was "keeping right, but PARTIAL" on the card and "no lane kept - PARTIAL" in the banner).
  const cardOf = (plan) => {
    const real = { fmtDist: (m) => Math.round(m) + " m", arrivalSay: () => null, channelWhy: () => [], trackWhy: () => [], offshoreWhy: () => [], openWaterWhy: () => [], deepWhy: () => [], reachCutWhy: () => [], chartHandWhy: () => [] };
    const sb = new Proxy(real, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : k in globalThis ? globalThis[k] : 0),
                                 set: (t, k, v) => { t[k] = v; return true; } });
    // eslint-disable-next-line no-new-func
    const f = new Function("sb", "with (sb) { " + intent + "\nreturn setPlanIntent; }")(sb);
    return f("goto", { routed: true, ...plan }, [{ lat: 0, lon: 0 }], "unsent").why.filter((x) => x.t === "lane" || x.t === "warn").map((x) => x.t + ": " + x.s).join(" | ");
  };
  const hw = (o) => ({ pairs: false, charted: false, narrow: false, reach: false, natural: false, gaps: false, marks: { kept: 0, wrong: 0, stbd: 0, port: 0 }, ...o });
  const NATL = "lane: keeping right in the NATURAL channel - right of center between its banks";
  const PART = "PARTIAL - some of this route is not laned (a second channel, a stretch handed back to the router, or a stretch the keep-right lane was left out of)";
  const cards = { natural: cardOf({ lane: true, partial: false, how: hw({ natural: true }) }),
                  cut: cardOf({ lane: true, partial: false, how: hw({ natural: true, naturalCut: true }) }),
                  natGaps: cardOf({ lane: true, partial: true, how: hw({ natural: true, gaps: true }) }),
                  gaps: cardOf({ lane: true, partial: true, how: hw({ gaps: true }) }),
                  markGaps: cardOf({ lane: true, partial: true, how: hw({ gaps: true, marks: { kept: 1, wrong: 0, stbd: 1, port: 0 } }) }),
                  bare: cardOf({ lane: true, partial: true }), none: cardOf({ lane: false, partial: false, how: hw({}) }) };
  check("21f. THE CARD SAYS OF A LANE WHAT THE BANNER SAYS (setPlanIntent itself, run): the natural channel's line, with the "
        + "charted channel only where her line stood in one; \"keeping right, but PARTIAL\" where a lane is kept and some "
        + "of the route is not laned - a natural lane, or a mark kept on its hand; \"no lane kept - PARTIAL\" where none "
        + "is; and nothing where there is nothing to say",
        () => cards.natural === NATL && cards.cut === NATL + ", and right of center in a charted channel through part of it"
              && cards.natGaps === NATL + " | warn: keeping right, but " + PART && cards.gaps === "warn: no lane kept - " + PART
              && /^lane: keeping the lateral marks on their proper hand - 1 left to starboard[^|]* \| warn: keeping right, but PARTIAL - /.test(cards.markGaps)
              && cards.bare === "warn: keeping right, but " + PART && cards.none === "",
        () => Object.entries(cards).map(([k, v]) => k + ": " + (v || "(nothing)")).join(" || "));
}

// ── 22. a mark in a natural channel that no reach vouches for (the review, 2026-12-03) ───────────────────────────────
// A reach is made by marks whose hands were READ, two of them within MARK_NEIGHBOR_M. An OFFSHORE mark (a lone buoy
// nearer one bank: it guards that bank) and a mark whose hand was NOT read (a lone buoy near mid-river, an unnumbered
// or a junction mark) make none - and until the natural lane, no lane was laid past one. routing.js buoyedReachLane:
// AN OFFSHORE MARK ITS WHOLE BERTH; A MARK'S LINE HOLDS BEYOND THE MARK, WHATEVER THE MARK IS (`capN`).
{
  const leastTo = (t, q) => { let m = Infinity;
    for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i], n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n)));
      for (let k = 0; k <= n; k++) m = Math.min(m, Math.hypot(a.e + (b.e - a.e) * k / n - q.e, a.n + (b.n - a.n) * k / n - q.n)); }
    return m; };
  const HZ = (e, n, r) => ({ e, n, r: r || 0, kind: "a charted hazard" });
  const lone = (marks, base, opts, buf) => lane(model({ polys: banks(400), marks }), base || UP(), opts || NAT, buf);
  const bare = lane(RIVER, UP(), NAT), skipOf = (r) => (r.marks || []).map((k) => k.skip || (k.offshore ? "offshore" : "read")).join("; ");
  const AT = [1000, 1400, 1500, 1600, 2000];
  const off95 = mark(95, 1500, RED, 2, "oak rock"), bcn = mark(95, 1500, RED, 2, "oak rock", true);
  const rOff = lone([off95]), rOffNot = lone([off95], UP(), {}), rBcn = lone([bcn]), rSet = lone([off95], UP(), { natural: true, standoffM: 14.7 }, 5);
  check("22. AN OFFSHORE MARK ITS WHOLE BERTH (Andy, 2026-10-13: \"yes, hold offshore marks to the full 30 m berth\"): a lone "
        + "red buoy 95 m right of the middle of the river - on its three-quarter line - is passed 30 m off, not at a channel "
        + "buoy's pass distance (8.8 m until the review, and counted inside its berth); a beacon the same; and at a 5 m "
        + "buffer in a 14.7 m standoff. Not asked, her route as it was, 195 m off it",
        () => [rOff, rBcn, rSet].every((r) => leastTo(r.track, off95) >= 29.5 && leastTo(r.track, off95) < 31 && only(r, "natural")
                 && r.how.marks.offshore === 1 && r.how.marks.offshoreClose === 0)
              && !rOffNot.lane && near(leastTo(rOffNot.track, off95), 195.0),
        () => "a buoy " + f1(leastTo(rOff.track, off95)) + " m (" + skipOf(rOff) + "; " + JSON.stringify(rOff.how.marks) + "); a beacon "
              + f1(leastTo(rBcn.track, off95)) + " m; in a set " + f1(leastTo(rSet.track, off95)) + " m; not asked " + f1(leastTo(rOffNot.track, off95)) + " m");
  check("22b. ... AND ITS LINE HOLDS BEYOND IT: she rides 30 m inside the buoy's line (65 m right of the middle) for a "
        + "kilometer and more either side of it, and does not ride the river's own line (95.5) up to the buoy and swing in to "
        + "round it",
        () => all(rOff, [500, 1000, 1400, 1500, 1600, 2000, 2500], 65.0) && all(rBcn, AT, 65.0) && all(rSet, AT, 65.0),
        () => es(rOff, [0, 500, 1000, 1400, 1500, 1600, 2000, 2500, 3000]));
  // a river 8 km long, one red buoy 20 m right of its middle: near enough mid-river that neither bank is the one it guards
  const B6 = banks(400, -1600, 6600), L6 = (e) => UP(e, -1500, 6500), un = mark(20, 2500, RED, 2, "oak rock");
  const w6 = model({ polys: B6, marks: [un] }), rUn = lane(w6, L6(-100), NAT), rUnOff = lane(w6, L6(-100), {});
  const NS6 = [0, 500, 1100, 1500, 2500, 3500, 3900, 5000, 5500];
  check("22c. A MARK WHOSE HAND WAS NOT READ IS A MARK ALL THE SAME, AND SO IS ITS LINE (a lone buoy near mid-river: \"direction "
        + "of buoyage not known\"): she is held 30 m inside the line of a red buoy 20 m right of the middle for MARK_NEIGHBOR_M "
        + "(1500 m) either side of it, passes it 30 m off on a straight course, and takes up the river's line beyond - where "
        + "until the review she rode the river's line 75 m BEYOND the buoy's and swung in to round it 29 m off",
        () => R.MARK_NEIGHBOR_M === 1500 && /not known/.test(skipOf(rUn)) && all(rUn, [1100, 1500, 2500, 3500, 3900], -10.0)
              && all(rUn, [0, 500, 5000, 5500], 95.5) && near(leastTo(rUn.track, un), 30.0, 0.3) && only(rUn, "natural")
              && rUn.how.marks.offshore === 0 && !rUnOff.lane && all(rUnOff, NS6, -100, 0.05),
        () => es(rUn, NS6) + ", least " + f1(leastTo(rUn.track, un)) + " m (" + skipOf(rUn) + ")");
  const unS = mark(-20, 2500, RED, 2, "oak rock"), rDn = lane(model({ polys: B6, marks: [unS] }), DN(100, -1500, 6500), NAT);
  const portM = mark(-150, 1500, RED, 2, "oak rock"), farM = mark(150, 1500, RED, 2, "oak rock"), rPort = lone([portM]), rFar = lone([farM]);
  check("22d. BY HER DIRECTION OF TRAVEL, AND ONLY A MARK BETWEEN HER AND THE LINE: bound down the river, the mirror image; "
        + "and a mark on her PORT hand, or one the river's line already leaves a mark's berth to starboard (55 m beyond it), "
        + "moves nothing - the bare river's route, point for point",
        () => all(rDn, [1500, 2500, 3500], 10.0) && all(rDn, [0, 500, 5000, 5500], -95.5) && near(leastTo(rDn.track, unS), 30.0, 0.3)
              && JSON.stringify(rPort.route) === JSON.stringify(bare.route) && JSON.stringify(rFar.route) === JSON.stringify(bare.route),
        () => "down: " + es(rDn, NS6) + "; a mark to port: " + es(rPort, AT) + "; one 55 m beyond the line: " + es(rFar, AT)
              + ", " + f1(leastTo(rFar.track, farM)) + " m off");
  // THE MARK ON HER OWN ROUTE'S LINE: her route (the search's) swerves 25 m round a buoy in mid-river
  const swv = [{ e: 0, n: -1500 }, { e: 0, n: 1300 }, { e: -25, n: 1500 }, { e: 0, n: 1700 }, { e: 0, n: 6500 }], onL = mark(0, 1500, RED, 2, "oak rock");
  const wSw = model({ polys: B6, marks: [onL] }), rSw = lane(wSw, swv, NAT), rSwOff = lane(wSw, swv, {});
  const beyond = (r, e0, n0, n1) => { let m = -Infinity; for (let n = n0; n <= n1; n += 25) { const e = eAtN(r.track, n); if (e != null) m = Math.max(m, e - e0); } return m; };
  check("22e. ITS LINE IS THE MARK'S OWN PLACE ACROSS THE WATER, NOT A LINE ALONG HER COURSE: a buoy ON her route's line, her "
        + "route swerving round it - she is moved nowhere for 1300 m either side of it, is never to starboard of the buoy's "
        + "line there, and passes it as her route without the lane does (until the review she rode the river's line, 95 m "
        + "beyond the buoy's, and swung in to pass it 18 m off)",
        () => beyond(rSw, 0, 200, 2800) < 0.3 && [500, 1000, 2000, 2500].every((n) => Math.abs(eAtN(rSw.track, n)) < 0.3)
              && Math.abs(leastTo(rSw.track, onL) - leastTo(rSwOff.track, onL)) < 0.5 && all(rSw, [-1000, 3500, 5000], 95.5) && only(rSw, "natural"),
        () => es(rSw, [-1000, 0, 500, 1000, 1400, 1500, 1600, 2000, 2500, 3000, 3500]) + ", least " + f1(leastTo(rSw.track, onL))
              + " m (not asked " + f1(leastTo(rSwOff.track, onL)) + "); furthest beyond its line within 1300 m " + f1(beyond(rSw, 0, 200, 2800)) + " m");
  // a buoy 30 m short of a charted rock that stands 20 m beyond it: the rock is the bank, abeam of itself
  const rk2 = HZ(110, 1500), by2 = mark(90, 1470, RED, 2, "oak rock"), rRk = lane(model({ polys: banks(400), points: [rk2], marks: [by2] }), UP(), NAT);
  check("22f. ... ACROSS THE WATER AS IT TYPICALLY STANDS, not as one cross-section has it: a buoy 30 m short of a charted "
        + "rock - she rides 30 m inside the buoy's line either side of them and comes in 14 m more for the rock's berth, no "
        + "further (until the review: the river's line either side of them, the rock 40 m off and the buoy 18)",
        () => all(rRk, [1000, 2000], 60.0) && near(eAtN(rRk.track, 1500), 46.2, 1.5) && leastTo(rRk.track, rk2) >= R.NATURAL_BERTH_M
              && leastTo(rRk.track, by2) >= 29.5 && only(rRk, "natural"),
        () => es(rRk, [1000, 1300, 1400, 1500, 1600, 1700, 2000]) + "; the rock " + f1(leastTo(rRk.track, rk2)) + " m, the buoy " + f1(leastTo(rRk.track, by2)) + " m");
  // two marks, neither read: an unnumbered red 20 m right of the middle and, 600 m on, one 60 m right of it
  const mA = mark(20, 1200, RED, null, "oak rock"), mB = mark(60, 1800, RED, null, "pine rock"), rTwo = lone([mA, mB]);
  check("22g. ... AND NOT CUT OFF AT THE NEXT MARK: past the second of two marks she is still inside the FIRST's line - 30 m "
        + "inside it from the one's reach to the other's - and beyond the first's reach, inside the second's (until the "
        + "review the second, an offshore mark, was passed 9 m off)",
        () => all(rTwo, [0, 1000, 1200, 1500, 1800, 2000], -10.0) && all(rTwo, [3000, 3200], 30.0) && near(leastTo(rTwo.track, mA), 30.0, 0.3)
              && leastTo(rTwo.track, mB) >= 29.5 && only(rTwo, "natural"),
        () => es(rTwo, [0, 1000, 1200, 1500, 1800, 2000, 2600, 3000, 3200]) + "; " + f1(leastTo(rTwo.track, mA)) + " and " + f1(leastTo(rTwo.track, mB)) + " m (" + skipOf(rTwo) + ")");
  // a junction mark: lateral, and no hand to read
  const jn = { e: 20, n: 1500, side: RED, num: null, sys: "oak rock", junction: true }, rJn = lone([jn]);
  check("22h. A JUNCTION MARK THE SAME (which branch she takes is not known): held 30 m inside its line, passed 30 m off",
        () => /junction/.test(skipOf(rJn)) && all(rJn, AT, -10.0) && near(leastTo(rJn.track, jn), 30.0, 0.3) && only(rJn, "natural"),
        () => es(rJn, AT) + ", least " + f1(leastTo(rJn.track, jn)) + " m (" + skipOf(rJn) + ")");
  // BETWEEN HER MARKS, AS IT WAS: 3b's buoyed reach with an unnumbered red buoy in it, 70 m inside the beacons' line
  const MK = [mark(-150, 500, GREEN, 1, "able rock"), mark(190, 1000, RED, 2, "baker light", true), mark(-150, 1500, GREEN, 3, "cast ledge"),
              mark(190, 2000, RED, 4, "dog light", true), mark(-150, 2500, GREEN, 5, "easy shoal")], stray = mark(120, 1250, RED, null, "stray");
  const wS = model({ polys: banks(400), marks: [...MK, stray] }), sNat = lane(wS, UP(), NAT), sOff = lane(wS, UP(), {}), IN = [800, 1000, 1250, 1500, 1750, 2000, 2300];
  check("22i. A REACH HER MARKS MAKE IS AS IT WAS, such a mark in it or not: between the marks the lane is the buoyed reach's "
        + "asked or not (the mark's cone, as ever); beyond them, in the river's natural water, she is held 30 m inside the "
        + "stray mark's line while it reaches, and takes the river's line beyond",
        () => IN.every((n) => Math.abs(eAtN(sNat.track, n) - eAtN(sOff.track, n)) < 0.7) && all(sNat, [1000, 1250, 1500, 2000], 82.5)
              && all(sNat, [0, 2600], 90.0) && all(sNat, [3000, 3500], 105.7) && only(sNat, "reach+natural") && only(sOff, "reach"),
        () => "asked " + es(sNat, [0, ...IN, 2600, 3000, 3500]) + " (" + howOf(sNat) + "); not asked " + es(sOff, IN) + " (" + howOf(sOff) + ")");
  // THE PLANNER: a Go-To up 17's river, 8 km of it, past one charted red buoy
  const gbuoy = (e, n, name) => ({ role: "chan_mark", cls: "Buoy_Lateral_point", props: { CATLAM: 2, OBJNAM: name }, geometry: { type: "Point", coordinates: LLc(e, n) } });
  // (each a POINT: its charted depth taken off - in SEA's 30 m a passage's model draws a buoy as a watch circle 30 m about,
  //  and these ask of the lane and a mark's point; the circle's own check is 22lb - watch_circles.js, 2026-12-03)
  const pointBuoys = (ko) => { for (const q of [...ko.marks, ...ko.points, ...(ko.aids || [])]) delete q.depthM; return ko; };
  const PB6 = gll(-100, 6500), G40 = pointBuoys(world([...RIVER_FEATS, gbuoy(40, 1000, "Long Reach Buoy 2")])), G0 = pointBuoys(world([...RIVER_FEATS, gbuoy(0, 1000, "Long Reach Buoy 2")]));
  const b40 = { e: 40, n: 1000 }, b0 = { e: 0, n: 1000 };
  const p40 = plan(G40, PA, PB6), p40s = plan(G40, PA, PB6, {}, { standoffM: 14.74 }), p40off = plan(G40, PA, PB6, { NATURAL_CHANNELS: false });
  const p0 = plan(G0, PA, PB6), p0s = plan(G0, PA, PB6, {}, { standoffM: 14.74 }), p0off = plan(G0, PA, PB6, { NATURAL_CHANNELS: false });
  const turnMax = (t) => { let m = 0; for (let i = 1; i < t.length - 1; i++) { const a = Math.atan2(t[i].e - t[i - 1].e, t[i].n - t[i - 1].n), b = Math.atan2(t[i + 1].e - t[i].e, t[i + 1].n - t[i].n);
    m = Math.max(m, Math.abs(((b - a) * 180 / Math.PI + 540) % 360 - 180)); } return m; };
  const PN = [0, 500, 1000, 1500, 2000];
  check("22j. THE PLANNER (planNogoRoute): a Go-To up the river past one red buoy 40 m right of its middle rides 30 m inside "
        + "the buoy's line for 1500 m either side of it and the river's line beyond - at the guard's standoff too - where "
        + "until the review she rode the river's line and swung in to pass the buoy 28 m off; with Natural channels off, her "
        + "route as the search found it",
        () => [p40, p40s].every((r) => !r.error && all(r, PN, 10.0) && near(leastTo(r.track, b40), 30.0, 0.5) && !!r.how.natural && r.lane && !r.partial)
              && all(p40, [-1000, 3500, 5000], 94.6, 1.2) && all(p40s, [-1000, 3500, 5000], 89.6, 6)
              && P.buoyageNote(p40.lane, p40.partial, p40.how) === "Keeping right: right of center in the natural channel"
              && !p40off.error && !p40off.lane && near(leastTo(p40off.track, b40), 40.0, 0.5),
        () => "on " + es(p40, [-1000, ...PN, 3500, 5000]) + ", " + f1(leastTo(p40.track, b40)) + " m; at the standoff " + es(p40s, [-1000, ...PN, 3500])
              + ", " + f1(leastTo(p40s.track, b40)) + " m; off " + f1(leastTo(p40off.track, b40)) + " m");
  check("22k. ... AND A BUOY ON THE MID-RIVER LINE ITSELF, which her route swerves round: laned, she passes it no nearer than "
        + "her route without natural channels does, turns no harder for it, is never beyond its line within 1300 m of it, "
        + "and the lane is whole (until the review: 12 m off it in calm water where her own route gave it 25 m, and at the "
        + "standoff a PARTIAL lane, 21 m off it)",
        () => [p0, p0s].every((r) => !r.error && !!r.how.natural && r.lane && !r.partial && leastTo(r.track, b0) >= leastTo(p0off.track, b0) - 0.5
                 && beyond(r, 0, -300, 2300) < 0.5 && turnMax(r.track) <= turnMax(p0off.track) + 1)
              && !p0off.error && !p0off.lane,
        () => "on " + es(p0, [-1000, ...PN, 3500]) + ", " + f1(leastTo(p0.track, b0)) + " m, turn " + f1(turnMax(p0.track)) + "; at the standoff "
              + f1(leastTo(p0s.track, b0)) + " m, turn " + f1(turnMax(p0s.track)) + (p0s.partial ? " PARTIAL" : "") + "; off " + f1(leastTo(p0off.track, b0))
              + " m, turn " + f1(turnMax(p0off.track)));
  // an offshore mark through the planner: the banner counts it, and no longer inside its berth
  const G95 = pointBuoys(world([...RIVER_FEATS, gbuoy(95, 1000, "Long Reach Buoy 2")])), b95 = { e: 95, n: 1000 }, p95 = plan(G95, PA, PB6), p95s = plan(G95, PA, PB6, {}, { standoffM: 14.74 });
  check("22l. ... AND AN OFFSHORE MARK: a buoy on the river's three-quarter line is passed 30 m off by the route that ships, in "
        + "calm water and at the standoff (9 m and 16 m until the review), and what is said of it is that it was kept between "
        + "her and its danger - not that she is inside its berth",
        () => [p95, p95s].every((r) => !r.error && near(leastTo(r.track, b95), 30.0, 0.7) && all(r, PN, 65.0, 1.0) && !!r.how.natural && !r.partial
                 && !(r.how.marks.offshoreClose > 0) && P.offshoreNote(r.how) === "1 offshore mark kept between her and its danger"),
        () => es(p95, PN) + ", " + f1(leastTo(p95.track, b95)) + " m; at the standoff " + f1(leastTo(p95s.track, b95)) + " m; \"" + P.offshoreNote(p95.how) + "\"");
  // ... and the same buoy in SEA's 30 m of water: a passage's model draws it as its watch circle, 30 m about
  const G95c = world([...RIVER_FEATS, gbuoy(95, 1000, "Long Reach Buoy 2")]), p95c = plan(G95c, PA, PB6), p95cs = plan(G95c, PA, PB6, {}, { standoffM: 14.74 });
  const R95 = G95c.marks[0].depthM;
  check("22lb. ... AND OUTSIDE ITS WATCH CIRCLE (watch_circles.js, 2026-12-03): the same buoy in " + R95 + " m of water is passed its "
        + "30 m berth from the circle's edge - the natural channel's line held that far inside it, in calm water and at the "
        + "standoff, the lane kept and what is said of it the same (with the line held from the buoy's charted position, "
        + "the circle's berth was inside the lane, and the lane was taken down: her route as the search found it, 95 m off)",
        () => R95 === 30 && [p95c, p95cs].every((r) => !r.error && near(leastTo(r.track, b95), 30.0 + R95, 0.7) && all(r, PN, 65.0 - R95, 1.0)
                 && !!r.how.natural && !r.partial && !(r.how.marks.offshoreClose > 0) && P.offshoreNote(r.how) === "1 offshore mark kept between her and its danger"),
        () => es(p95c, PN) + ", " + f1(leastTo(p95c.track, b95)) + " m; at the standoff " + es(p95cs, PN) + ", " + f1(leastTo(p95cs.track, b95))
              + " m; natural " + !!p95c.how.natural + "; \"" + P.offshoreNote(p95c.how) + "\"");
  // THE JUDGE'S OWN ASKING (the second review, 2026-12-03). Her route jogs toward the buoy past a charted rock, and the
  // marks stage takes her round the buoy on its far side, 30 m off - asked or not, and on the lane of 2026-12-01. A
  // natural lane laid to that route passes the buoy 27 to 29 m off: the tree with the judge's clause removed
  // (channelLaneRoute: "inside an offshore mark's berth where her own route is not") ships it, counted inside the berth.
  const jog = (d) => [{ e: -100, n: -1500 }, { e: -100, n: 1300 }, { e: -100 + d, n: 1500 }, { e: -100, n: 1700 }, { e: -100, n: 4500 }];
  const JOG = model({ polys: banks(400), points: [HZ(70, 1450)], marks: [off95] });
  const jg = [[30, 3], [60, 3], [60, 5]].map(([d, b]) => ({ d, b, on: lane(JOG, jog(d), NAT, b), off: lane(JOG, jog(d), {}, b) }));
  const jOk = lane(JOG, jog(30), NAT, 5);
  check("22m. ... AND THE JUDGE ASKS THAT BERTH OF THE ROUTE THAT SHIPS (the second review): where her own route jogs toward "
        + "the buoy past a charted rock and rounds the buoy on its far side, 30 m off, a natural lane laid to that route "
        + "would pass 2 to 3 m inside the buoy's berth - so it does not ship, and she passes the buoy no nearer than her "
        + "route without the lane does; where the lane keeps the berth (a 30 m jog at a 5 m buffer) it ships",
        () => jg.every((x) => leastTo(x.on.track, off95) >= 29.5 && !(x.on.how.marks.offshoreClose > 0)
                 && leastTo(x.on.track, off95) >= leastTo(x.off.track, off95) - 0.3 && !(x.off.how.marks.offshoreClose > 0))
              && only(jOk, "natural") && leastTo(jOk.track, off95) >= 29.5 && !(jOk.how.marks.offshoreClose > 0),
        () => jg.map((x) => "jog " + x.d + " m, buffer " + x.b + ": " + f1(leastTo(x.on.track, off95)) + " m (" + howOf(x.on) + "; not asked "
                 + f1(leastTo(x.off.track, off95)) + " m)").join("; ") + "; kept: " + f1(leastTo(jOk.track, off95)) + " m (" + howOf(jOk) + ")");
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
