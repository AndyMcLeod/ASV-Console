// tests/tank_groups.js - a survey that needs many tanks, split into tank-sized groups, nearest HOME first.
//
// Item 10 of the corrective plan of 2026-12-21, priority 2: "When the lines far exceed one tank, sub-tile the survey into
// tank-sized groups, nearest HOME first (decision 4)." The operator's decision 4: "#4. If the sum total lines in a given
// survey far exceed fuel capabilities, then sub-tile the survey in groups proximal to the home." The plan's table of
// actions for the next run: "Size each area to one tank" - "One tank to the RTH point is about 190 L, about 355 NM at 7 kn.
// T01 is about 23 sorties as one plan." Two recommendations the operator accepted ("yes, continue with the unfinished
// items"): each group is its own row and ends with a return to HOME, the next started after a refuel; and a dialog offers
// the split, with the group count, whenever the punched plan needs more than one tank.
//
// DRIVEN: static/js/tankgroups.js directly, on the real fuel.js and preflight.js and the drix08_em712 vessel file; then
// the page's own functions, lifted - the Add to plan button's handler, commitPattern, tankSplitOffer and its helpers,
// the real guiConfirm on a stand-in dialog, renderSurveyTable, the row's edit, Punch all and Invert (repunchSurvey),
// the card's settings, the wait at home (waitHomeSplit and its words), Continue's fuel question, the fuel card's walk
// (fuelProjection) and the governor's leg table (routeSpeedKeys) - with the punch a stand-in that cuts the drawing's
// lines the card asks for. The console's check of the new field is tests/mission_store.py 16m2-16m3.
//
// WHAT IS PINNED:
//   1     where a survey may be cut (tankBlocks): never through a line of the drawing, whatever order the punch ran it in;
//   2     a part fits (tankPart) when the preflight's own walk finds one sortie AND she has the way home and the reserve
//         at its end; 2b the whole survey as one plan is counted as the preflight counts it; 2c the walk decides, not
//         the end alone;
//   3     the groups: every line once, adjacent lines together, each group one tank, none that would take the next line
//         too; 3b nearest HOME first, filled from the end of the pattern nearer HOME; 3c the preflight's own walk, asked
//         by this suite, agrees with each group; 3d a line too long or too far is a group all the same, marked;
//         3e the speeds and the set are the plan's; 3f the page is handed back, and a plan changed meanwhile ends it;
//         3g a group sized by its end is confirmed by the walk, a line given back where the walk fails;
//   4     the groups made surveys of a plan (tankApply): ids, numbers, names, order, holds, lines of the drawing, the
//         turn between two groups dropped; 4b a partition that is not one changes nothing; 4c the names;
//   5     the words, exactly; 5b the record;
//   6     the page: a survey inside one tank asks nothing; 6b with no HOME or no energy model nothing is asked;
//   7     more than one tank: the dialog, in the simulator too, in tankSay's words with the page's own figures; Cancel
//         leaves the plan exactly as it was added; the record; 7b only the Add to plan press offers it;
//   8     Confirm: the rows, in run order, each its own survey; the record and the note;
//   9     what stands in the way is said and nothing is split: End of plan, a ROC's HOME, a window, one line that
//         cannot be cut, lines not matched to their drawing; 9b a plan changed while the question stood, or while the
//         groups were sized, is left alone;
//   10    the row: which part of which survey, the wait at home in effect with no start time, the Wait button kept;
//   11    the wait at home (waitHomeSplit) for a group with no start; what it needs is still asked; an ordinary survey
//         with no start is told what it always was; 11b the words; 11c home's water is not read for it;
//   12    Continue's fuel question counts what is sent, and asks nothing of a group on a full tank at HOME;
//   13    the preflight at Start counts ONE sortie for the part it starts, by its own functions on the fuel card's walk;
//   14    the row's edit and Update, Punch all and Invert put a group's own lines back, and no other group's; a group
//         is punched as an ordinary survey (no window); a Plan B still selects;
//   15    a drawing changed under a group's edit ends the edit; the row is as it was;
//   16    a group punched again says whether it still fits one tank, and its own Update is not offered a split;
//   17    the speeds are read through the governor's table: a faster transit moves the groups;
//   18    a T01-sized plan: the groups, the time, and the page handed back.
//
//   node tests/tank_groups.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// PROVEN BY MUTATION, each on a sidecar copy of the tree - static/, vessels/, tests/, data/ and the console's Python files,
// never the real files - one change at a time.
// 60 mutants, 60 caught: 22 in static/js/tankgroups.js (M), 35 in static/asv.html (P) and 3 in asv_console.py (C, caught by
// tests/mission_store.py: ms:16m3 is its check). Four survived the first run - the reserve left out of the end check, the
// whole survey counted with a group's stride, a plan changed while the question stood, and a group's own Update offered a
// split - and checks 2, 2b, 9b and 16 were written for them. The words an operator reads are held by the exact list of
// check 5, one mutant for all of them (M26). Each line: the fault, then the checks that fail (0: the suite stopped at a
// throw in its own setup, which it reports as a failed check).
//   M01  a survey cut between any two committed lines (tankBlocks)  -> 1
//   M02  a part fits by the walk alone: the end is not asked (tankPart)  -> 2
//   M03  a part fits by its end alone: the walk is not asked (tankPart)  -> 2c, 3g
//   M04  the reserve left out of the end check (tankPart)  -> 2
//   M05  the way out from HOME not flown (tankPart)  -> 2, 2b, 2c, 3d, 3g
//   M07  the whole survey counted with a group's stride, not the preflight's (tankOnePlan)  -> 2b
//   M08  the tanks of one plan counted over the whole tank, reserve included (tankOnePlan)  -> 2b, 7, 18
//   M09  a group stops a line short of what fits (tankGroups)  -> 3a, 3d, 3g, 16, 18
//   M10  the guess not confirmed by the walk: no line given back (tankGroups)  -> 3g
//   M11  always filled from the start of the pattern (tankGroups)  -> 3b
//   M12  run in the order filled, not nearest HOME first (tankGroups)  -> 3b2
//   M13  the page never handed back (tankGroups)  -> 3f, 9b, 18
//   M15  a plan changed while it was handed back still sized (tankGroups)  -> 3f
//   M16  a group's lines of the drawing not its own (only: the block's first line)  -> 3, 3g, 7a, 8, 14, 14a, 14b, 16, 18
//   M17  the turn between two groups kept in the first (tankApply)  -> 4, 4a
//   M18  the groups after the first not held (tankApply)  -> 4a, 8a, 10, 10a, 11, 11a, 0
//   M19  the groups after the first not set to wait at HOME (tankApply)  -> 4a, 8a, 10, 10a, 11, 11a, 11b, 12, 14, 14b
//   M21  the rows in the pattern's order, not the run order (tankApply)  -> 4, 4a, 8, 8a
//   M22  a group not marked over one tank (tankApply)  -> 4a
//   M23  the last line of a group still names a slow turn out of it (tankApply)  -> 4a
//   M24  groups that are not the survey's lines once each are applied (tankApply)  -> 4b
//   M26  the words: one changed (the exact list)  -> 5
//   P01  the offer not asked in the simulator (no always)  -> 7, 7a, 7b, 9, 9b, 15, 18
//   P02  a survey inside one tank offered the split  -> 6
//   P03  Cancel splits all the same  -> 7a, 7b, 15
//   P04  End of plan not asked before a split  -> 9
//   P05  a ROC's HOME not asked before a split  -> 9
//   P06  a survey with a window split  -> 9
//   P07  what stands in the way said, and split all the same on Confirm  -> 9
//   P08  a plan changed while the question stood is split  -> 9b
//   P09  a survey not punched offered the split  -> 6b
//   P10  Punch all and Invert offer the split too (repunchSurvey)  -> 7b
//   P11  nothing recorded of the offer  -> 7, 7a, 7b, 8, 8a, 9, 9b, 16, 17, 0
//   P12  the way out keyed as the first line is, not as a transit (tankPlanNow)  -> 17
//   P13  the way home not asked: free (tankPlanNow)  -> 9, 12, 13, 17
//   P14  the legs not keyed by the governor's table: every leg at the survey speed (tankPlanNow)  -> 17
//   P15  a group punched again never says it is over one tank (tankFitRefresh)  -> 16
//   P16  the punch's runs not kept at Add to plan (commitPattern)  -> 7, 7a, 8, 8a, 9, 9b, 0
//   P17  a group's lines select for a window, as a Plan B's do (windowSelects)  -> 14, 14a
//   P18  the mark not put on the card with the lines (applySurveySettings)  -> 14, 14a, 14b, 14d, 15, 0
//   P19  the mark not recorded with the lines (surveySettingsNow)  -> 14, 14a, 14b, 14d, 0
//   P20  a drawing changed under a group's edit does not end the edit (planBDrawingCheck)  -> 15
//   P21  a group with no start asked for one before it waits at home (waitHomeSplit)  -> 11, 11a, 11b
//   P22  any survey with no start waits at home (waitHomeSplit)  -> 11a
//   P23  End of plan RTH not asked of a group's wait at home (waitHomeSplit)  -> 11a
//   P24  a fixed home not asked of a group's wait at home (waitHomeSplit)  -> 11a
//   P25  a return in range not asked of a group's wait at home (waitHomeSplit)  -> 11a
//   P26  home's water read over a wait with no end (waitHomeWater)  -> 11c
//   P27  Continue's fuel question counts the hop on to the next group (continueSendEnergy)  -> 12
//   P28  the row shows a group's wait at home as off (renderSurveyTable)  -> 10, 10a
//   P29  the Wait button gone from a group taken off HOME (renderSurveyTable)  -> 10a
//   P30  the row does not say which part it is (renderSurveyTable)  -> 10, 16
//   P31  the groups past a routed return not counted (tankSplitOffer)  -> 18
//   P32  one group that cannot be cut offered as a split (tankSplitOffer)  -> 9
//   P33  lines not matched to the drawing split all the same (tankSplitOffer)  -> 9
//   P34  the grouping in one piece: the page not handed back (tankSplitOffer)  -> 9b, 18
//   P35  a group's own Update offered a split again (tankSplitOffer)  -> 16
//   C01  a tank mark of any shape saved (asv_console.py)  -> mi:16m3
//   C02  a part past its parts saved  -> mi:16m3
//   C03  a part that is a bool or a fraction saved (_is_count)  -> mi:16m3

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
  console.log("  FAIL 0. the suite stopped before finishing");
  console.log("\n1 CHECK(S) FAILED (stopped before finishing)");
  process.exitCode = 1;
});

const fs = require("fs");
const path = require("path");
const APP = path.join(__dirname, "..");
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8").split("\r\n").join("\n");   // a sweep's sidecar, or the page
const TG = require(path.join(APP, "static", "js", "tankgroups.js"));
const PF = require(path.join(APP, "static", "js", "preflight.js"));
const F = require(path.join(APP, "static", "js", "fuel.js"));
const G = require(path.join(APP, "static", "js", "geodesy.js"));
const SV = require(path.join(APP, "static", "js", "surveys.js"));
const GUARD = require(path.join(APP, "static", "js", "guard.js"));
const V8 = JSON.parse(fs.readFileSync(path.join(APP, "vessels", "drix08_em712.json"), "utf8"));
const VB = JSON.parse(fs.readFileSync(path.join(APP, "vessels", "zboat_1800hs.json"), "utf8"));

let fails = 0, ran = 0;
async function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? await cond() : cond);
        note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e); }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + String(note).slice(0, 900) + "]" : ""));
  if (!ok) fails++;
}
function grab(name) {
  let start = H.indexOf("function " + name + "(");
  if (start >= 6 && H.slice(start - 6, start) === "async ") start -= 6;      // an async function keeps its keyword
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
const decl = (re) => { const m = H.match(re); if (!m) throw new Error("test setup: " + re + " not found"); return m[0]; };
const KN = 0.514444;
const M8 = F.energyModel(V8, V8.propulsion.speeds_kn.high);                  // 250 L, 20% reserve: 200 L usable
const USABLE = M8.full - M8.floor - M8.reserve;

// ── A PLAN IN A PLANE, as the page hands one in: lines running east-west `sp` apart, flown as a serpentine, two turn
//    points between each pair, HOME at {e, n}. `kn`: the speeds each kind of leg is flown at. `order`: the lines in the
//    order they are flown (default 0, 1, 2 ...). ──────────────────────────────────────────────────────────────────────
function planeOf(o) {
  const kn = { survey: 7, turn: 7, transit: 7, ...(o.kn || {}) }, home = o.home, model = o.model || M8;
  const order = o.order || Array.from({ length: o.lines }, (_, k) => k), lenOf = o.lenOf || (() => o.lineM);
  const pts = [], run = [null], ends = [];
  order.forEach((row, k) => {
    const y = row * o.sp, L = lenOf(row), a = k % 2 === 0 ? 0 : L, b = L - a, w0 = pts.length;
    pts.push({ e: a, n: y }); if (w0 > 0) run.push({ twKn: kn.turn, sog: null });
    pts.push({ e: b, n: y }); run.push({ twKn: kn.survey, sog: null });
    ends.push({ w0, w1: w0 + 1 });
    if (k + 1 < order.length) {
      const dir = b > a ? 1 : -1, y2 = order[k + 1] * o.sp;
      pts.push({ e: b + dir * 150, n: y + (y2 - y) * 0.25 }); run.push({ twKn: kn.turn, sog: null });
      pts.push({ e: b + dir * 150, n: y + (y2 - y) * 0.75 }); run.push({ twKn: kn.turn, sog: null });
    }
  });
  const asks = { n: 0 };
  const needAt = o.needAt || ((p) => { asks.n++; return F.homeEnergy(model, Math.hypot(p.e - home.e, p.n - home.n), kn.transit, o.drift || { e: 0, n: 0 },
                                                                     { e: 0, n: 0 }, null); });
  return { plan: { model, drift: o.drift || { e: 0, n: 0 }, home, pts, run, out: { twKn: kn.transit, sog: null }, ends, needAt }, asks };
}
// the legs of waypoints w0..w1 flown from HOME, built by this suite (not by the module), for the preflight's own walk
function legsOf(plan, w0, w1) {
  const legs = [{ a: plan.home, b: plan.pts[w0], twKn: plan.out.twKn, sog: null }];
  for (let i = w0 + 1; i <= w1; i++) legs.push({ a: plan.pts[i - 1], b: plan.pts[i], twKn: plan.run[i].twKn, sog: null });
  return legs;
}
const usedOf = (plan, legs) => legs.reduce((s, g) => { const L = Math.hypot(g.b.e - g.a.e, g.b.n - g.a.n);
  return s + (L > 0 ? F.legEnergy(plan.model, L, g.twKn, g.twKn * KN) : 0); }, 0);

(async () => {
// ══ PART A: THE MODULE ═══════════════════════════════════════════════════════════════════════════════════════════════
{
  const b = (src) => TG.tankBlocks(src).map((x) => x.l0 + "-" + x.l1).join(" ");
  await check("1. WHERE A SURVEY MAY BE CUT (tankBlocks): between any two lines of a plain serpentine; never between two parts of "
              + "one line of the drawing; and where the punch ran two cells that share lines (0 1 2, then 0 1 2 again), nowhere",
    () => b([0, 1, 2, 3]) === "0-0 1-1 2-2 3-3" && b([0, 0, 1, 2]) === "0-1 2-2 3-3" && b([0, 1, 2, 0, 1, 2]) === "0-5"
          && b([3, 4, 3, 5, 6, 6]) === "0-2 3-3 4-5" && b([]) === "" && b([7]) === "0-0",
    () => [b([0, 1, 2, 3]), b([0, 0, 1, 2]), b([0, 1, 2, 0, 1, 2]), b([3, 4, 3, 5, 6, 6])].join(" | "));
}
{
  // 2. one line 100 km long, 20 km from HOME: inside one tank. The same with the way home asked only at its very end made
  //    dear: the walk asks every stride, and a plan of 200 m out and 240 m of line is asked once, 200 m in - its end is not.
  const P = planeOf({ lines: 1, lineM: 100000, sp: 400, home: { e: 0, n: -20000 } }).plan;
  const pre = TG.tankPrep(P), p = TG.tankPart(pre, 0, 1, 0);
  const legs = legsOf(P, 0, 1), w = PF.sortieWalk(M8, legs, { e: 0, n: 0 }, null, P.needAt, 0), used = usedOf(P, legs);
  const endP = { e: 240, n: 0 };
  const T = planeOf({ lines: 1, lineM: 240, sp: 400, home: { e: 0, n: -200 }, needAt: (q) => (q.e === endP.e && q.n === endP.n ? 500 : 0) }).plan;
  const tw = PF.sortieWalk(M8, legsOf(T, 0, 1), { e: 0, n: 0 }, null, T.needAt, 0), tp = TG.tankPart(TG.tankPrep(T), 0, 1, 0);
  // ... and the same with the way home from its end 220 L: a full tank of 250 L has it, but not with the 50 L reserve
  const TR = planeOf({ lines: 1, lineM: 240, sp: 400, home: { e: 0, n: -200 }, needAt: (q) => (q.e === endP.e && q.n === endP.n ? 220 : 0) }).plan;
  const tr = TG.tankPart(TG.tankPrep(TR), 0, 1, 0);
  await check("2. A PART FITS when the preflight's own walk finds ONE sortie from a full tank and, at its end, she still has "
              + "the way home and the reserve: a line of 100 km, 20 km out, fits, with what it uses and what it needs to the "
              + "tenth of a liter; a plan whose end alone is out of reach - which the walk, asking every stride, does not ask - "
              + "does not, and neither does one whose end she reaches with less than the 20% reserve",
    () => w.sorties === 1 && p.fits === true && p.sorties === 1 && Math.abs(p.used - used) < 0.1
          && Math.abs(p.need - (used + P.needAt(P.pts[1]))) < 0.1 && Math.abs(p.level - (M8.full - used)) < 0.1
          && Math.abs(p.outM - 20000) < 1 && Math.abs(p.flownM - 100000) < 1
          && tw.sorties === 1 && tp.fits === false && tp.sorties === 2 && tr.fits === false && tr.level > 220 && tr.level < 270,
    () => JSON.stringify({ walk: w.sorties, part: [p.fits, p.sorties, +p.used.toFixed(1), +p.need.toFixed(1)], used: +used.toFixed(1),
                           end: [tw.sorties, tp.fits, tp.sorties], reserve: [tr.fits, +tr.level.toFixed(1)] }));
  // 2b. the whole survey as one plan: the preflight's own count (sortiesOf's stride, a full tank)
  const QQ = planeOf({ lines: 40, lineM: 40000, sp: 1000, home: { e: 20000, n: -8000 } }), Q = QQ.plan, preQ = TG.tankPrep(Q);
  const one = TG.tankOnePlan(preQ), asksOne = QQ.asks.n;
  const qLegs = legsOf(Q, 0, Q.pts.length - 1), total = qLegs.reduce((s, g) => s + Math.hypot(g.b.e - g.a.e, g.b.n - g.a.n), 0);
  const qw = PF.sortieWalk(M8, qLegs, { e: 0, n: 0 }, null, Q.needAt, total / PF.SORTIE_ASKS), asksWalk = QQ.asks.n - asksOne;
  const qNeed = usedOf(Q, qLegs) + Q.needAt(Q.pts[Q.pts.length - 1]);
  await check("2b. THE WHOLE SURVEY AS ONE PLAN is counted as the preflight at Start counts it from a full tank at HOME: the same "
              + "sorties, the way home asked as often as the preflight asks it (every 1/2000 of the plan) and once more at its "
              + "end, its need the flight and the way home from its end, its tanks that over one tank above the reserve - and "
              + "a survey inside one tank is not offered a split",
    () => one.sorties === qw.sorties && qw.sorties > 1 && one.fits === false && Math.abs(one.need - qNeed) < 0.1
          && asksOne === asksWalk + 1 && asksWalk > 1000 && asksWalk <= PF.SORTIE_ASKS + 1
          && Math.abs(one.tanks - qNeed / USABLE) < 0.001 && one.usable === USABLE && TG.tankOnePlan(pre).fits === true,
    () => JSON.stringify({ one, walk: qw.sorties, need: +qNeed.toFixed(1), asks: [asksOne, asksWalk] }));
  // 2c. the walk decides, not the end alone: one line of 111 km running straight toward a HOME 313 km from its far end,
  //     the way out and home flown at 10 kn (dearer a mile than the line at 7). At the line's far end she is under her RTH
  //     point; at its near end, 202 km from HOME, she is above it.
  const W = planeOf({ lines: 1, lineM: 111000, sp: 400, home: { e: 313000, n: 0 }, kn: { transit: 10 } }).plan;
  const wLegs = legsOf(W, 0, 1), ww = PF.sortieWalk(M8, wLegs, { e: 0, n: 0 }, null, W.needAt, 0);
  const endLeft = M8.full - usedOf(W, wLegs) - W.needAt(W.pts[1]) - M8.reserve, wp = TG.tankPart(TG.tankPrep(W), 0, 1, 0);
  await check("2c. ... AND THE WALK DECIDES, NOT THE END ALONE: a line that begins past her reach and ends inside it - at its end "
              + "she has the way home and the reserve, at its start she does not - is more than one sortie by the preflight's "
              + "walk, and does not fit",
    () => ww.sorties !== 1 && endLeft > 0 && wp.fits === false && wp.sorties === ww.sorties,
    () => JSON.stringify({ walk: String(ww.sorties), endLeft: +endLeft.toFixed(1), part: [wp.fits, String(wp.sorties)] }));
}

// ── 3. THE GROUPS ────────────────────────────────────────────────────────────────────────────────────────────────────
// 60 lines of 40 km, 1 km apart (2,400 km of line, about 4 tanks); HOME 8 km north of the LAST line, abeam its middle.
const BIG = { lines: 60, lineM: 40000, sp: 1000, home: { e: 20000, n: 67000 } };
{
  const { plan: P } = planeOf(BIG), pre = TG.tankPrep(P), src = P.ends.map((_, k) => k);
  const R = await TG.tankGroups(pre, src, null), g = R.groups;
  const byLine = g.slice().sort((a, b) => a.l0 - b.l0);
  const partition = byLine.every((x, i) => x.l0 === (i ? byLine[i - 1].l1 + 1 : 0)) && byLine[byLine.length - 1].l1 === 59
                 && g.every((x) => x.w0 === P.ends[x.l0].w0 && x.w1 === P.ends[x.l1].w1 && x.lines === x.l1 - x.l0 + 1
                                   && x.only.join() === Array.from({ length: x.lines }, (_, k) => x.l0 + k).join());
  await check("3. THE GROUPS (tankGroups), 60 lines of 40 km a kilometer apart: every line is in one group and one only, each "
              + "group is adjacent lines of the pattern from its first line's start to its last line's end, and each fits one tank",
    () => g.length >= 4 && g.length <= 6 && partition && g.every((x) => x.fits && x.sorties === 1 && x.need <= USABLE + 1e-6),
    () => JSON.stringify(g.map((x) => [x.l0, x.l1, x.lines, +x.need.toFixed(1), x.fits])));
  // as many as fit: the group with the next line of the pattern in its fill direction does not fit one tank
  const grown = byLine.map((x, i) => {
    if (R.fromEnd ? i === 0 : i === byLine.length - 1) return null;         // the last one filled holds what was left
    const l0 = R.fromEnd ? x.l0 - 1 : x.l0, l1 = R.fromEnd ? x.l1 : x.l1 + 1;
    return TG.tankPart(pre, P.ends[l0].w0, P.ends[l1].w1, 0).fits;
  });
  await check("3a. ... AS MANY IN A GROUP AS FIT: no group but the last one filled would still fit one tank with the next line "
              + "of the pattern added to it",
    () => grown.filter((x) => x === false).length === byLine.length - 1 && grown.filter((x) => x === null).length === 1,
    () => JSON.stringify(grown));
  // nearest HOME first, and filled from the near end: HOME is past the last line, so the fullest group is the last lines
  const near = g.map((x) => x.nearM), rest = byLine[0];
  await check("3b. ... NEAREST HOME FIRST: the groups are run in the order of their distance from HOME; HOME lies past the last "
              + "line of the pattern, so they are filled from that end - the first run holds the last lines, the group left "
              + "over is the first lines, the farthest, and it is the smallest",
    () => R.fromEnd === true && near.every((m, i) => i === 0 || m >= near[i - 1]) && g[0].l1 === 59 && g[g.length - 1].l0 === 0
          && g[g.length - 1] === g.find((x) => x.l0 === rest.l0) && rest.lines <= Math.min(...g.map((x) => x.lines))
          && Math.abs(g[0].nearM - 8000) < 1,
    () => JSON.stringify({ fromEnd: R.fromEnd, order: g.map((x) => x.l0 + "-" + x.l1), near: near.map((m) => Math.round(m / 100) / 10) }));
  // the same plan, HOME past the FIRST line: filled from the start, the first lines first
  const { plan: P2 } = planeOf({ ...BIG, home: { e: 20000, n: -8000 } }), R2 = await TG.tankGroups(TG.tankPrep(P2), src, null);
  // ... and HOME abeam the middle of the pattern, off its west side: the middle groups are run first
  const { plan: P3 } = planeOf({ ...BIG, home: { e: -9000, n: 29500 } }), R3 = await TG.tankGroups(TG.tankPrep(P3), src, null);
  const mid = R3.groups[0];
  await check("3b2. ... with HOME past the first line they are filled from the start and run in the pattern's order; with HOME "
              + "abeam the middle of the pattern the group nearest it - a middle one - is run first, and the ends last",
    () => R2.fromEnd === false && R2.groups.every((x, i) => x.l0 === (i ? R2.groups[i - 1].l1 + 1 : 0)) && R2.groups[0].l0 === 0
          && mid.l0 <= 29 && mid.l1 >= 29 && R3.groups.every((x, i) => i === 0 || x.nearM >= R3.groups[i - 1].nearM)
          && [0, 59].every((l) => R3.groups.slice(-2).some((x) => x.l0 <= l && x.l1 >= l)),
    () => JSON.stringify({ start: R2.groups.map((x) => x.l0 + "-" + x.l1), mid: R3.groups.map((x) => x.l0 + "-" + x.l1) }));
  // 3c. the preflight's own walk, asked by this suite of each group's own legs
  const walks = g.map((x) => { const legs = legsOf(P, x.w0, x.w1), w = PF.sortieWalk(M8, legs, { e: 0, n: 0 }, null, P.needAt, 0);
    return { s: w.sorties, left: M8.full - usedOf(P, legs) - P.needAt(P.pts[x.w1]) - M8.reserve }; });
  await check("3c. ... THE PREFLIGHT'S OWN WALK AGREES: flown by itself from HOME - the way out, its lines and turns - each group "
              + "is ONE sortie by sortieWalk, and at its end she has the way home and more than the 20% reserve; what the "
              + "group says it needs is that flight and that way home",
    () => walks.every((w, i) => w.s === 1 && w.left > 0 && Math.abs((USABLE - g[i].need) - w.left) < 0.1),
    () => JSON.stringify(walks.map((w) => [w.s, +w.left.toFixed(1)])));
}
{
  // 3d. a line too long for one tank, and lines too far from HOME
  // (HOME abeam the middle of the long line: every part of it is in reach of a tank, but not the whole of it in one)
  const long = planeOf({ lines: 5, lineM: 40000, sp: 1000, home: { e: 225000, n: -5000 }, lenOf: (row) => (row === 2 ? 450000 : 40000) });
  const RL = await TG.tankGroups(TG.tankPrep(long.plan), [0, 1, 2, 3, 4], null), over = RL.groups.filter((x) => !x.fits);
  const far = planeOf({ lines: 4, lineM: 20000, sp: 1000, home: { e: 0, n: -400000 } });
  const RF = await TG.tankGroups(TG.tankPrep(far.plan), [0, 1, 2, 3], null);
  await check("3d. A GROUP THAT CANNOT FIT ONE TANK EVEN ALONE IS KEPT AND MARKED: a line of 450 km among lines of 40 km is a "
              + "group of its own that does not fit (two sorties), its neighbors grouped as they fit; lines 400 km "
              + "from HOME are each a group that a full tank does not reach and return from (no count of sorties)",
    () => over.length === 1 && over[0].l0 === 2 && over[0].l1 === 2 && over[0].sorties === 2
          && RL.groups.length === 3 && RL.groups.filter((x) => x.fits).length === 2
          && RF.groups.length === 4 && RF.groups.every((x) => !x.fits && x.sorties === Infinity && x.lines === 1),
    () => JSON.stringify({ long: RL.groups.map((x) => [x.l0, x.l1, x.fits, x.sorties]), far: RF.groups.map((x) => [x.l0, x.fits, String(x.sorties)]) }));
}
{
  // 3e. the speeds and the set are the plan's
  const src = Array.from({ length: 60 }, (_, k) => k);
  const at = async (o) => { const pre = TG.tankPrep(planeOf({ ...BIG, home: { e: 20000, n: 99000 }, ...o }).plan);
    return { cuts: (await TG.tankGroups(pre, src, null)).groups.map((x) => x.l0 + "-" + x.l1).join(" "), need: TG.tankOnePlan(pre).need }; };
  const base = await at({}), fast = await at({ kn: { transit: 10 } }), fastTurn = await at({ kn: { turn: 10 } }), fastLine = await at({ kn: { survey: 10 } });
  const foul = await at({ drift: { e: 0.5, n: 0 } });           // a 1 kn set to the east, along the lines
  await check("3e. THE SPEEDS AND THE SET ARE THE PLAN'S: with the way out and home flown at 10 kn instead of 7 the survey takes "
              + "more fuel as one plan and the groups are cut elsewhere; so with the turns at 10 kn, and with the lines; a 1 kn "
              + "set along the lines changes what it takes again",
    () => fast.need > base.need + 1 && fast.cuts !== base.cuts && fastTurn.need > base.need + 1 && fastLine.need > fast.need + 50
          && fastLine.cuts !== base.cuts && Math.abs(foul.need - base.need) > 5,
    () => JSON.stringify({ base, fast, fastTurn: +fastTurn.need.toFixed(1), fastLine: +fastLine.need.toFixed(0), foul: +foul.need.toFixed(0) }));
}
{
  // 3f. the page handed back
  const { plan: P } = planeOf(BIG), src = P.ends.map((_, k) => k);
  const plain = await TG.tankGroups(TG.tankPrep(P), src, null);
  let clock = 0, paused = 0;
  const sliced = await TG.tankGroups(TG.tankPrep(P), src, { pause: async () => { paused++; }, sliceMs: 100, now: () => (clock += 60) });
  let stale = 0;
  const ended = await TG.tankGroups(TG.tankPrep(P), src, { pause: async () => {}, sliceMs: 0, now: () => 0, stale: () => ++stale >= 2 });
  const never = await TG.tankGroups(TG.tankPrep(P), src, { pause: async () => { paused += 1000; }, sliceMs: 100, now: () => 0 });
  await check("3f. THE PAGE IS HANDED BACK after each slice of work and not before it, with the same groups as the work done in "
              + "one piece; a plan that changed while it was handed back ends the work with no groups",
    () => paused >= 1 && paused < 1000 && sliced.pauses === paused && never.pauses === 0
          && JSON.stringify(sliced.groups) === JSON.stringify(plain.groups) && ended === null && stale === 2
          && plain.walks <= 2 * plain.groups.length,
    () => JSON.stringify({ paused, never: never.pauses, walks: plain.walks, groups: plain.groups.length, ended, stale }));
  // 3g. the guess is confirmed by the walk: HOME east of the lines, on their axis, the way out and home at 10 kn - a
  //     line run toward HOME ends nearer it than it began, so a group can pass at its end and fail at that line's start
  let given = null, tried = 0;
  for (let he = 60000; he <= 200000 && !given; he += 2000) {
    const pl = planeOf({ ...BIG, home: { e: he, n: 30000 }, kn: { transit: 10 } }).plan, R = await TG.tankGroups(TG.tankPrep(pl), src, null);
    tried++;
    if (R.walks > R.groups.length) given = { R, pl, he };
  }
  const gg = given ? given.R.groups : [];
  const maximal = given ? gg.slice().sort((a, b) => a.l0 - b.l0).map((x, i, all) => {
    if (given.R.fromEnd ? i === 0 : i === all.length - 1) return null;
    const l0 = given.R.fromEnd ? x.l0 - 1 : x.l0, l1 = given.R.fromEnd ? x.l1 : x.l1 + 1;
    return TG.tankPart(TG.tankPrep(given.pl), given.pl.ends[l0].w0, given.pl.ends[l1].w1, 0).fits; }) : [];
  await check("3g. ... A GROUP IS CONFIRMED BY THE WALK ITSELF: where a group sized by its end alone would pass and the walk finds "
              + "a second sortie inside it, a line is given back - every group returned is one sortie, and none would still fit "
              + "with the next line",
    () => !!given && gg.every((x) => x.fits && x.sorties === 1) && maximal.every((x) => x === false || x === null)
          && gg.reduce((n, x) => n + x.lines, 0) === 60,
    () => JSON.stringify({ found: given && given.he, tried, walks: given && given.R.walks, groups: gg.length, maximal }));
}

// ── 4. THE GROUPS MADE SURVEYS OF A PLAN ─────────────────────────────────────────────────────────────────────────────
const ll = (e, n) => ({ lat: 43 + n / 111320, lon: -70 + e / 81000 });
function smallPlan() {
  // S1 "Bay" (2 lines), then S2 "T01" (6 lines, a turn point between each pair, line 3 marked slow), a free waypoint, S3
  const lines = [], wps = [];
  const add = (sv, k, y, turn) => {
    const a = ll(k % 2 ? 1000 : 0, y), b = ll(k % 2 ? 0 : 1000, y);
    lines.push({ a, b, lead_in_m: 0, lead_out_m: 0, slow_turn_out: sv === "S2" && k === 3, sv });
    wps.push({ ...a, sv }, { ...b, sv });
    if (turn) wps.push({ ...ll(k % 2 ? -50 : 1050, y + 50), turn: true, sv });
  };
  add("S1", 0, 0, true); add("S1", 1, 100, false);
  for (let k = 0; k < 6; k++) add("S2", k, 1000 + 100 * k, k < 5);
  wps.push(ll(5000, 5000));
  add("S4", 0, 9000, false);
  const st = { boundary: [], max_depth_m: null, lead_mode: "m", lead_in: 0, lead_out: 0, turn_ease: "arc", reverse: false, start_t: null,
               duration_h: null, only: null, outline_m: null, outline_low_m: null };
  const rec = (id, no, name) => ({ id, no, name, punched: true, hold: false, pattern: { A: ll(0, 0), B: ll(1000, 500), C: null, align: 0 },
                                   settings: { ...st }, water_m: 0.2, turn_r_m: 30 });
  return { lines, waypoints: wps, surveys: [rec("S1", 1, "Bay"), rec("S2", 2, "T01"), rec("S4", 4, "")] };
}
// S2's six lines and their 17 waypoints (2 a line, a turn point after each but the last): group B is lines 4-5, A is 0-3
const GA = { l0: 0, l1: 3, w0: 0, w1: 10, only: [0, 1, 2, 3], fits: true }, GB = { l0: 4, l1: 5, w0: 12, w1: 16, only: [4, 5], fits: false };
{
  const m = smallPlan(), was = JSON.parse(JSON.stringify(m)), s2w = was.waypoints.filter((p) => p.sv === "S2");
  const r = TG.tankApply(m, "S2", [GB, GA], { kind: "fuel", label: "S2 T01" });      // run order: B (nearest), then A
  const ids = m.surveys.map((s) => s.id + ":" + s.no), g1 = m.surveys[1], g2 = m.surveys[2];
  const linesOf = (id) => m.lines.filter((l) => l.sv === id), wpsOf = (id) => m.waypoints.filter((p) => p.sv === id);
  const norm = SV.normalizeSurveys(JSON.parse(JSON.stringify(m)));
  await check("4. THE GROUPS MADE SURVEYS OF THE PLAN (tankApply), in run order: the first keeps the survey's id and number, each "
              + "other gets the next number the plan has not used; they stand where the survey stood, the surveys either side "
              + "and a free waypoint untouched; each holds its own lines and waypoints together, and the plan's grouping holds",
    () => r && r.ids.join() === "S2,S5" && ids.join() === "S1:1,S2:2,S5:5,S4:4"
          && linesOf("S2").length === 2 && linesOf("S5").length === 4 && wpsOf("S2").length === 5 && wpsOf("S5").length === 11
          && JSON.stringify(wpsOf("S2").map((p) => [p.lat, p.lon])) === JSON.stringify(s2w.slice(12, 17).map((p) => [p.lat, p.lon]))
          && JSON.stringify(wpsOf("S5").map((p) => [p.lat, p.lon])) === JSON.stringify(s2w.slice(0, 11).map((p) => [p.lat, p.lon]))
          && m.lines.map((l) => l.sv).join() === "S1,S1,S2,S2,S5,S5,S5,S5,S4"
          && m.waypoints.map((p) => p.sv || "-").join("") === "S1S1S1S1S1" + "S2".repeat(5) + "S5".repeat(11) + "-S4S4"
          && JSON.stringify(m.surveys[0]) === JSON.stringify(was.surveys[0]) && JSON.stringify(m.surveys[3]) === JSON.stringify(was.surveys[2])
          && norm.folded === false && norm.note === null,
    () => JSON.stringify({ r: r && r.ids, ids, lines: m.lines.map((l) => l.sv).join(), wps: m.waypoints.map((p) => p.sv || "-").join(""), norm }));
  await check("4a. ... THE TURN BETWEEN TWO GROUPS IS DROPPED (she goes home there): the waypoint that joined line 3 to line 4 "
              + "is in no group and no longer in the plan, and line 3 no longer names a slow turn out of it; every group "
              + "after the first is HELD and waits at HOME, the first keeps the survey's own hold; each record names its "
              + "lines of the drawing and which part of which survey it is, a group that does not fit marked over",
    () => m.waypoints.length === was.waypoints.length - 1 && !m.waypoints.some((p) => p.lat === s2w[11].lat && p.lon === s2w[11].lon)
          && linesOf("S5")[3].slow_turn_out === false && was.lines[5].slow_turn_out === true
          && g1.hold === false && !("wait" in g1) && g2.hold === true && g2.wait === "home"
          && g1.name === "T01 tank 1 of 2" && g2.name === "T01 tank 2 of 2"
          && JSON.stringify(g1.settings.only) === "[4,5]" && JSON.stringify(g2.settings.only) === "[0,1,2,3]"
          && JSON.stringify(g1.settings.tank) === JSON.stringify({ of: "S2 T01", part: 1, parts: 2, over: true })
          && JSON.stringify(g2.settings.tank) === JSON.stringify({ of: "S2 T01", part: 2, parts: 2 })
          && g1.settings.lead_mode === "m" && g2.pattern.B.lat === was.surveys[1].pattern.B.lat && g2.water_m === 0.2 && g2.turn_r_m === 30
          && g2.punched === true,
    () => JSON.stringify({ n: [m.waypoints.length, was.waypoints.length], g1: [g1.hold, g1.wait, g1.name, g1.settings.tank, g1.settings.only],
                           g2: [g2.hold, g2.wait, g2.name, g2.settings.tank, g2.settings.only], slow: linesOf("S5")[3].slow_turn_out }));
  const bad = [[GA], [GA, GA], [{ ...GA, l1: 2 }, GB], [GA, { ...GB, w1: 99 }], [{ ...GA, w0: 13 }, GB]].map((gs) => {
    const x = smallPlan(), before = JSON.stringify(x); return TG.tankApply(x, "S2", gs, { kind: "fuel", label: "S2" }) === null && JSON.stringify(x) === before; });
  const gone = smallPlan();
  await check("4b. ... AND NOTHING IS CHANGED for one group, for groups that are not the survey's lines taken once each, or for a "
              + "survey that is not in the plan",
    () => bad.every(Boolean) && TG.tankApply(gone, "S9", [GB, GA], {}) === null && JSON.stringify(gone) === JSON.stringify(smallPlan()),
    () => JSON.stringify(bad));
  const long = "N".repeat(120), nm = TG.tankName(long, 12, 23, "fuel", 1);
  await check("4c. THE NAMES say which survey and which part: \"T01 tank 2 of 23\"; a survey with no name, \"tank 2 of 23 of "
              + "S1\"; a battery hull's are charges; a long name is cut so the part still fits the 120 characters a name holds",
    () => TG.tankName("T01", 2, 23, "fuel", 1) === "T01 tank 2 of 23" && TG.tankName("", 2, 23, "fuel", 1) === "tank 2 of 23 of S1"
          && TG.tankName("  ", 1, 3, null, 7) === "tank 1 of 3 of S7" && TG.tankName("Flats", 3, 5, "battery", 2) === "Flats charge 3 of 5"
          && nm.length === 120 && nm.endsWith(" tank 12 of 23") && nm.startsWith("NNN"),
    () => JSON.stringify([TG.tankName("T01", 2, 23, "fuel", 1), TG.tankName("", 2, 23, "fuel", 1), nm.length]));
}

// ── 5. THE WORDS, EXACTLY ────────────────────────────────────────────────────────────────────────────────────────────
const fmt = { dist: (m) => (m / 1000).toFixed(1) + " km", vol: (x) => Math.round(x) + " L" };
{
  const one = { need: 4283.4, usable: 200, tanks: 21.417, sorties: 23 };
  const o = { label: "S1 T01", kind: "fuel", one, lines: 343, lineM: 14931000, groups: 23, over: 0, far: 0, rthMaxM: 50000, blocked: [] };
  const WORDS = [
    ["the offer", TG.tankSay(o, fmt),
     "S1 T01 needs more than one tank: about 4283 L, 21.4 tanks above the 20% reserve, about 23 sorties as one plan (343 lines, 14931.0 km).\n"
     + "Split it into 23 tank-sized groups, nearest HOME first? Each group is its own row, sized to fly from HOME and back on one tank with the reserve.\n"
     + "Each row after the first is held and waits at HOME: she flies a group, End of plan RTH takes her home, you refuel her and press Continue on the next row.\n"
     + "\nConfirm splits it. Cancel keeps it one survey, and the preflight at Start asks."],
    ["the offer, groups over one tank and past a routed return", TG.tankSay({ ...o, groups: 4, over: 1, far: 2, lines: 1 }, fmt).split("\n").slice(3).join("\n"),
     "⚠ 1 of the groups does not fit one tank even alone: a line too long, or too far from HOME. Its row says so, and the preflight at Start asks.\n"
     + "⚠ 2 of the groups start or end more than 50.0 km from HOME. Upload refuses a group that starts that far from her, and a wait at home after one that ends that far: they need a nearer HOME.\n"
     + "\nConfirm splits it. Cancel keeps it one survey, and the preflight at Start asks."],
    ["... in the plural and the singular", TG.tankSay({ ...o, over: 3, far: 1 }, fmt).split("\n").slice(3, 5).join("\n"),
     "⚠ 3 of the groups do not fit one tank even alone: a line too long, or too far from HOME. Their rows say so, and the preflight at Start asks.\n"
     + "⚠ 1 of the groups starts or ends more than 50.0 km from HOME. Upload refuses a group that starts that far from her, and a wait at home after one that ends that far: it needs a nearer HOME."],
    ["one line, and no count of sorties", TG.tankSay({ ...o, lines: 1, one: { ...one, sorties: Infinity } }, fmt).split("\n")[0],
     "S1 T01 needs more than one tank: about 4283 L, 21.4 tanks above the 20% reserve, and a full tank does not reach its far lines and come back with the reserve (1 line, 14931.0 km)."],
    ["what stands in the way", TG.tankSay({ ...o, blocked: ["window", "completion", "roc", "lines", "one"], completion: "loiter" }, fmt),
     "S1 T01 needs more than one tank: about 4283 L, 21.4 tanks above the 20% reserve, about 23 sorties as one plan (343 lines, 14931.0 km).\n"
     + "It is NOT split into tank-sized groups:\n"
     + "- It has a start time, a duration or a Plan B's lines. A survey with a window is not split.\n"
     + "- End of plan is LOITER. A group ends with End of plan RTH taking her home: set End of plan to RTH.\n"
     + "- HOME is a ROC's, which moves. A group waits at a fixed home: choose a fixed home.\n"
     + "- Its lines could not be matched to the lines of its drawing, so a group's row could not be punched again by itself.\n"
     + "- Its lines make one group, which cannot be cut smaller between two lines.\n"
     + "\nNothing was changed: it is one survey, and the preflight at Start asks. To be asked again: ✎ on its row, Punch Out, then Update it. Confirm or Cancel closes this."],
    ["a battery hull", TG.tankSay({ ...o, kind: "battery", groups: 3, one: { need: 12.3, usable: 4, tanks: 3.08, sorties: 4 } }, { ...fmt, vol: (x) => x.toFixed(2) + " V" }).split("\n").slice(0, 2).join("\n"),
     "S1 T01 needs more than one charge: about 12.30 V, 3.1 charges above the 20% reserve, about 4 sorties as one plan (343 lines, 14931.0 km).\n"
     + "Split it into 3 charge-sized groups, nearest HOME first? Each group is its own row, sized to fly from HOME and back on one charge with the reserve."],
    ["the titles", TG.tankTitle("fuel") + " | " + TG.tankTitle("battery") + " | " + TG.tankTitle(null), "Split into tank-sized groups | Split into charge-sized groups | Split into tank-sized groups"],
    ["split", TG.tankDoneSay({ ...o, first: "S1", last: "S23" }, "split"),
     "S1 T01 is split into 23 tank-sized groups, S1 to S23, nearest HOME first. Upload sends the first; after each return, refuel her and press Continue on the next row."],
    ["declined", TG.tankDoneSay({ ...o, sorties: 23 }, "one"), "S1 T01 stays one survey: about 23 sorties. The preflight at Start asks."],
    ["declined, no count", TG.tankDoneSay({ ...o, sorties: Infinity }, "one"), "S1 T01 stays one survey. The preflight at Start asks."],
    ["the plan changed", TG.tankDoneSay(o, "stale"), "S1 T01 was NOT split: the plan changed while the question was up. It is as it stands now."],
    ["the row", JSON.stringify(TG.tankRowSay({ of: "S1 T01", part: 2, parts: 23 }, "fuel")),
     JSON.stringify({ tag: "tank 2 of 23", tip: " It is tank 2 of 23 of S1 T01, sized to fly from HOME and back on one tank with the reserve." })],
    ["the row, over one tank", JSON.stringify(TG.tankRowSay({ of: "S1 T01", part: 5, parts: 23, over: true }, "fuel")),
     JSON.stringify({ tag: "tank 5 of 23 ⚠ over one tank", tip: " It is tank 5 of 23 of S1 T01, sized to fly from HOME and back on one tank with the reserve."
       + " ⚠ By the fuel walk at its last punch it does NOT fit one tank by itself: a line too long, or too far from HOME." })],
    ["the row, a battery hull", TG.tankRowSay({ of: "S1", part: 1, parts: 2, over: true }, "battery").tag, "charge 1 of 2 ⚠ over one charge"],
    ["the card", TG.tankCardSay({ of: "S1 T01", part: 2, parts: 23 }, [15, 16, 17, 20], "fuel"),
     "TANK GROUP: lines 16 to 18, 21 of this drawing only - tank 2 of 23 of S1 T01. Reset to draw anew."],
    ["the card, one line", TG.tankCardSay({ of: "S1", part: 1, parts: 2 }, [4], "battery"), "CHARGE GROUP: line 5 of this drawing only - charge 1 of 2 of S1. Reset to draw anew."],
    ["the drawing changed", TG.tankChangedSay({ of: "S1 T01", part: 2, parts: 23 }, "S7 T01 tank 2 of 23", "fuel"),
     "The drawing changed, so the card is no longer tank 2 of 23 of S1 T01: its line numbers were of the drawing as it was. The edit has ended and "
     + "S7 T01 tank 2 of 23 is as it was. The card is a new survey of every line drawn: Add to plan adds it beside the tank groups."],
    ["line numbers", [TG.tankLinesSay([0]), TG.tankLinesSay([2, 0, 1]), TG.tankLinesSay([5, 9, 6, 11, 12, 12]), TG.tankLinesSay([])].join(" | "), "1 | 1 to 3 | 6 to 7, 10, 12 to 13 | "],
  ];
  const wrong = WORDS.filter(([, got, want]) => got !== want);
  await check("5. THE WORDS, EXACTLY (" + WORDS.length + " texts): the question with the group count, the lines and the tanks the "
              + "survey needs as one plan, the groups over one tank and past a routed return, what stands in the way, a battery "
              + "hull's charges, the titles, the notes after the answer, the row, the card and the drawing changed",
    () => wrong.length === 0, () => wrong.map(([n, got, want]) => n + ": GOT " + JSON.stringify(got) + " WANT " + JSON.stringify(want)).join(" || ").slice(0, 880));
  const g = { lines: 15, segs: 16, lineM: 652400, outM: 25000, flownM: 668000, need: 196.26, level: 60.2, endNeed: 6.46, fits: true, sorties: 1, nearM: 25000, sv: "S1" };
  const rec = TG.tankRecord({ sv: "S1", kind: "fuel", one, lines: 343, lineM: 14931000, home: { lat: 42.051234567, lon: -70.187654321 }, blocked: [],
                              far: 2, ms: 187.6, msParts: [101.2, 9.6, 30.1, 46.7], walks: 24, list: [g, { ...g, sv: null, fits: false, sorties: Infinity, lines: 1 }] }, "split");
  await check("5b. THE RECORD (client:tank_split): the survey, the answer, HOME, the survey as one plan - its lines, length, need, "
              + "tanks and sorties - and for each group in run order its survey, lines, length, what it needs and leaves, and "
              + "whether it fits; a notice records what stood in the way and no groups",
    () => JSON.stringify(rec) === JSON.stringify({ sv: "S1", asked: true, answer: "split", unit: "L", home: { lat: 42.05123, lon: -70.18765 },
            one: { lines: 343, km: 14931, need: 4283.4, usable: 200, tanks: 21.42, sorties: 23 }, blocked: null, count: 2, far: 2, ms: 188, ms_parts: [101, 10, 30, 47], walks: 24,
            groups: [{ part: 1, sv: "S1", lines: 15, segs: 16, km: 652.4, flown_km: 693, need: 196.26, left: 53.74, fits: true, sorties: 1, near_km: 25 },
                     { part: 2, sv: null, lines: 1, segs: 16, km: 652.4, flown_km: 693, need: 196.26, left: 53.74, fits: false, sorties: "none", near_km: 25 }] })
          && JSON.stringify(TG.tankRecord({ sv: "S1", kind: "battery", one, lines: 3, lineM: 900, blocked: ["roc"], list: [] }, "blocked").blocked) === "[\"roc\"]"
          && TG.tankRecord({ sv: "S1", kind: "battery", one, lines: 3, lineM: 900, blocked: ["roc"], list: [] }, "blocked").unit === "V",
    () => JSON.stringify(rec).slice(0, 700));
}

// ══ PART B: THE PAGE, LIFTED ═════════════════════════════════════════════════════════════════════════════════════════
// HOME at Provincetown (the operator's decision 2). A drawing of `n` lines running east-west, `lineM` long and `sp`
// apart, its south-west corner `e0` east and `n0` north of HOME; the punch flies the lines the card asks for as a
// serpentine, two turn points beyond each line's end.
const HOME = { lat: 42.05, lon: -70.18 };
const at = (e, n) => { const p = G.fromEN(e, n, HOME); return { lat: p.lat, lon: p.lon }; };
function drawingOf(o) {
  const out = [];
  for (let k = 0; k < o.n; k++) out.push([at(o.e0, o.n0 + k * o.sp), at(o.e0 + o.lineM, o.n0 + k * o.sp)]);
  return out;
}
function punchOf(drawn, only, reverse) {
  const idx = only || drawn.map((_, k) => k);
  let runs = idx.map((i, k) => (k % 2 === 0 ? [drawn[i][0], drawn[i][1]] : [drawn[i][1], drawn[i][0]]));
  if (reverse) runs = runs.slice().reverse().map((r) => [r[1], r[0]]);
  const transits = runs.slice(1).map((nx, k) => {
    const a = G.toEN(runs[k][0], HOME), b = G.toEN(runs[k][1], HOME), c = G.toEN(nx[0], HOME), L = Math.hypot(b.e - a.e, b.n - a.n) || 1;
    const ue = (b.e - a.e) / L * 150, un = (b.n - a.n) / L * 150;
    return [at(b.e + ue + (c.e - b.e) * 0.25, b.n + un + (c.n - b.n) * 0.25), at(b.e + ue + (c.e - b.e) * 0.75, b.n + un + (c.n - b.n) * 0.75)];
  });
  return { clip: runs, transits };
}
function el(id) {
  return { id, style: { display: "" }, textContent: "", innerHTML: "", value: "", disabled: false, checked: false, title: "", onclick: null,
           classList: { toggle() {}, contains: () => false }, contains: () => false, addEventListener() {} };
}
const ADD_PRESS = decl(/\$\("#sp_add"\)\.onclick = async \(\)=>\{[\s\S]*?tankSplitOffer\(done\); \};/);
function world(o) {
  o = o || {};
  const els = {};
  const env = { els, G, SVM: SV, F, TG, groundVel: GUARD.groundVel, V: { SPEED_KN: { ...V8.propulsion.speeds_kn }, VESSEL: o.vessel === undefined ? V8 : o.vessel, SPEED_STEPS: [] },
                S: { mode: o.mode || "sim", run: "idle", status: { fuel_l: 250 }, home: o.home === undefined ? { ...HOME } : o.home,
                     home_source: null, completion: "rth", boot_id: 1 },
                log: { notes: [], shown: [], banners: [], client: [], saves: 0, yields: 0, punches: [], asked: [] },
                answers: [], sliceMs: 100, punch: null, passageRefusal: null, sea: { waterOffset: 0 }, route: null, onAsk: null,
                document: { activeElement: null } };
  env.$ = (s) => els[s] || (els[s] = el(s.slice(1)));
  // eslint-disable-next-line no-new-func
  const f = new Function("env", "\"use strict\";\n"
    + "const $ = env.$, document = env.document, window = {_wpIndex: 0};\n"
    + "const {replaceSurvey, moveSurvey, removeSurvey, surveyLabel, normalizeSurveys, runBackwards, surveyStartIdx, waypointsFrom,"
    + " addCoverage, coveredM, splitAtHold, svOf} = env.SVM;\n"
    + "const {energyModel, energyLevel, homeEnergy, pathEnergy, rthLevel, fuelWatch, projectMission} = env.F;\n"
    + "const {tankTitle, tankPrep, tankPart, tankOnePlan, tankGroups, tankApply, tankSay, tankDoneSay, tankRowSay, tankCardSay,"
    + " tankChangedSay, tankRecord} = env.TG;\n"
    + "const {llEN, distTo, toEN, fromEN, planeFrame} = env.G; const sea = env.sea, V = env.V, groundVel = env.groundVel;\n"
    + "let S = env.S, asv = null, runLineIdx = -1, missionLoaded = true;\n"
    + "let mission = {lines: [], waypoints: [], surveys: [], lead_mode: 'm', lead_in: 0, lead_out: 0, turn_ease: 'arc',"
    + " speeds: {transit: 'survey', turn: 'survey', survey: 'survey'}, speed: 'survey', arrival_radius_m: 2};\n"
    + "let planKind = null; const NO_LEAD = {in: 0, out: 0};\n"
    + "let patClip = null, patTransits = [], patLead = [], patRepunchT = null, punchInFlight = null, drawn = [];\n"
    + "let patRed = [], patJoined = true, patDropped = null, patFunnel = null, turnSlowAt = {}, ANCHORS = null;\n"
    + "let pat = {A: null, B: null, C: null, align: 0}, mode = 'survey', boundary = [], boundaryHoles = [], spFit = null, boundaryClosed = false, boundDrag = null;\n"
    + "let surveyBounded = false, patNoChart = null, patDefer = null, patStartT = null, patDurH = null, punchLevel = null;\n"
    + decl(/^let editingSv = [^;]*;/m) + "\n" + decl(/^let cardSv = [^;]*;/m) + "\n"
    + decl(/^const LEAD_MAX_M = [^;]*;/m) + "\n" + decl(/^const LINE_PART_OFFSET_M = [^;]*;/m) + "\n" + decl(/^const LINE_MATCH_M = [^;]*;/m) + "\n"
    + decl(/^let _drawnLines = [^;]*;/m) + "\n" + decl(/^let _svTableKey = [^;]*;/m) + "\n" + decl(/^let patReverse = [^;]*;/m) + "\n"
    + decl(/^const WATER_WINDOW_MAX_H = [^;]*;/m) + "\n" + decl(/^const SURVEY_DEFERRED_MAX = [^;]*;/m) + "\n"
    + decl(/^let patOnly = [^;]*;/m) + "\n" + decl(/^let patOutlineLowM = [^;]*;/m) + "\n" + decl(/^let patPlanBSay = [^;]*;/m) + "\n"
    + decl(/^let punchAllBusy = [^;]*;/m) + "\n" + decl(/^let continueHoldBusy = [^;]*;/m) + "\n" + decl(/^const CHAINABLE_BEHAVIORS = [^;]*;/m) + "\n"
    + decl(/^const _eqLL=[^;]*;/m) + "\n" + decl(/^let unblockDone = [^;]*;/m) + "\n" + decl(/^const WAIT_SET_FLOOR_MS = [^;]*;/m) + "\n"
    + decl(/^const WAIT_AT_M = [^;]*;/m) + "\n" + decl(/^const NOGO_RADIUS_M = [^;]*;/m) + "\n" + decl(/^const RTH_MAX_M = [^;]*;/m) + "\n"
    + decl(/^const FUEL_PROJECT_MS = [^;]*;/m) + "\n" + decl(/^const FUEL_PROJECT_JUMP = [^;]*;/m) + "\n" + decl(/^let fuelProj = [^;]*;/m) + "\n"
    + decl(/^let fuelModelMemo = [^;]*;/m) + "\n" + decl(/^let cornerSlow = [^;]*;/m) + "\n" + decl(/^let cornerSlowFor = [^;]*;/m) + "\n"
    + decl(/^const WAIT_WATCHED_HOME = [\s\S]*?;\n/m) + decl(/^let tankOfferBusy = [^;]*;/m) + "\n"
    + "let runUnsafe = [], lineCov = {}, pendingHold = null, pendingNext = null, areaList = null, areaLinkHold = 0;\n"
    + "let coarseHome = {key: null, hf: null, at: 0, tried: null, note: null, busy: false}; const coarseHomeKey = () => 'k';\n"
    + "const fineHomeDist = () => ({why: 'the water distance home is not measured here'}), passageHome = () => null;\n"
    + "const passageHomeRefusal = () => env.passageRefusal; const nogo = {ready: false};\n"
    + "const setPendingHold = (v) => { pendingHold = v; }, setPendingNext = (v) => { pendingNext = v; };\n"
    + "const canCommand = () => true, setMsNow = () => 0, slowestMakingWayKey = () => 'low', speedRole = () => 'transit';\n"
    + "const sogLimitsKn = () => ({floorKn: V.SPEED_KN.low, topKn: V.SPEED_KN.high});\n"
    + "const indexedRoute = () => env.route, endAction = () => 'rth', rthPending = () => false;\n"
    + "const PUNCH_SLICE = {get sliceMs(){ return env.sliceMs; }}; const punchYield = () => { env.log.yields++; return env.onYield ? env.onYield() : Promise.resolve(); };\n"
    + "const performance = env.clock || globalThis.performance;\n"
    + "const lsGet = (k, d) => d, lsSet = () => {};\n"
    + "const distUnit = () => 'km'; const fmtDist = (m) => (m / 1000).toFixed(1) + ' km'; const fuelFmt = (m, x) => Math.round(x) + ' L';\n"
    + "const flushRepunch = async () => {}; const updatePatReadout = () => {}; const stopClearingFor = () => {}; const punchRefusal = () => null;\n"
    + "const punchUnfinishedSay = () => 'the punch did not finish'; const noteSurveyUpdated = () => {}; const areaOnCard = () => null;\n"
    + "const areaCardEnd = () => {}, renderAreaList = () => {}, tideStripRefresh = () => Promise.resolve(), showSurveyWindow = () => {};\n"
    + "const updateLeadNote = () => {}, updateEaseNote = () => {}, pathStopDrawing = () => {}; const punchLevelFor = () => null;\n"
    + "const depthRange = () => ({min: 0, max: 0}), boundaryActive = () => false; const patUnpunchedRuns = () => drawn;\n"
    + "const currentPattern = () => (pat.A ? {anchors: ANCHORS} : null); const patSourceAll = () => drawn;\n"
    + "const surveyProgress = () => ({done: 0, of: 0, any: false}), surveyTideMoved = () => null;\n"
    + "const recalcCommittedForSpeed = () => {}; const saveMission = () => { env.log.saves++; };\n"
    + "const render = () => {}; const renderLineTable = () => {}; const showBanner = (t) => env.log.banners.push(t);\n"
    + "const flashNote = (t) => env.log.notes.push(t); const showNote = (t) => env.log.shown.push(t);\n"
    + "const logClient = (k, d) => env.log.client.push({k, d: JSON.parse(JSON.stringify(d))}); const setMode = (m) => { mode = m; };\n"
    // the card's reset, as the page's own leaves the card (its Plan B and tank state included)
    + "const resetPattern = () => { editingSv = null; pat = {A: null, B: null, C: null, align: pat.align}; patClip = null; patRed = [];"
    + " patReverse = false; patNoChart = null; patStartT = null; patDurH = null; patDefer = null; patOnly = null; patOutlineM = null;"
    + " patPlanBName = ''; patOutlineLowM = null; patOnlySig = null; patPlanBSay = ''; showPlanBNote(); };\n"
    // the punch, a stand-in: the lines of the drawing the card asks for (patSourceLines), as the suite cuts them
    + "const punchNow = async () => { const r = env.punch ? env.punch({only: patOnly ? patOnly.slice() : null, reverse: patReverse, select: windowSelects()}) : null;"
    + "  env.log.punches.push({only: patOnly ? patOnly.slice() : null, tank: !!(patOnly && patOnly.tank), reverse: patReverse, select: windowSelects(), sv: editingSv});"
    + "  if(!r){ patClip = null; return; }"
    + "  patClip = r.clip; patTransits = r.transits || r.clip.slice(1).map(() => []); patLead = r.clip.map(() => ({in: 0, out: 0})); patJoined = true;"
    + "  ANCHORS = {A: pat.A, B: pat.B, C: pat.C, align: pat.align}; };\n"
    + ["clockHMS", "dateHMS", "surgeWhen", "fmtLevel", "rocEsc", "guiConfirm", "roleSpeed", "roleSpeedMS", "sogHull", "isSogKey",
       "legIsLine", "reversalScaleM", "isReversalGap", "onLineM", "lineOfLeg", "routeSpeedKeys", "memoLegKeys", "runLegKeys",
       "fuelModel", "homeDistFrom", "fuelHomeNeed", "rthTooFar", "fuelWatchAt", "fuelProjection",
       "lineSetKey", "linePartContinues", "drawnLines", "holesOf", "surveySettingsNow", "applySurveySettings", "surveyById", "surveyStartT",
       "surveyDurH", "surveyFigures", "surveyDeferredN", "planBLines", "cardSurveyId", "surveysUploadBlocked", "surveysChanged",
       "renderSurveyTable", "editSurvey", "repunchSurvey", "withCardKept", "punchAll", "reverseSurvey", "holdWaiting", "toggleSurveyHold",
       "toggleSurveyWait", "chainableRun", "heldSplitRun", "onSplitRun", "waitState", "waitLeaveT", "waitDur", "waitCountdownSay",
       "waitCountdownWrite", "waitContFace", "waitFastMS", "commitWaitsForStart", "deferredRecord", "deferredFit",
       "showPlanBNote", "planBSig", "planBDrawingCheck", "patOnlyIdx", "patSourceIdx", "patSourceLines", "windowSelects", "dirShortestRefusal",
       "patternWaypoints", "commitPattern", "distToRunM", "srcLineOf",
       "tankKind", "tankOf", "tankCapture", "tankSrc", "tankPlanNow", "tankFitRefresh", "tankSplitOffer",
       "waitHomeSplit", "waitHomeNothing", "holdUploadedSay", "waitHomeWater", "holdRec", "continueSendEnergy", "waitFuelShort"].map(grab).join("\n")
    + "\n" + ADD_PRESS + "\n"
    + "return { get mission(){ return mission; }, set mission(v){ mission = v; }, get editingSv(){ return editingSv; }, get cardSv(){ return cardSv; },"
    + " get patOnly(){ return patOnly; }, get pat(){ return pat; }, get pendingHold(){ return pendingHold; }, set asv(v){ asv = v; },"
    + " set cardSv(v){ cardSv = v; }, set surveyBounded(v){ surveyBounded = v; },"
    + " set patStartT(v){ patStartT = v; }, setDrawn: (d) => { drawn = d; },"
    + " card: (o) => { pat = {A: o.A, B: o.B, C: null, align: 0}; ANCHORS = {A: o.A, B: o.B, C: null, align: 0}; drawn = o.drawn; patClip = o.clip;"
    + "   patTransits = o.transits || o.clip.slice(1).map(() => []); patLead = o.clip.map(() => ({in: 0, out: 0})); },"
    + " planB: (only) => { patOnly = only; }, resetPattern,"
    + " commitPattern, tankSplitOffer, tankPlanNow, tankFitRefresh, tankOf, tankKind, renderSurveyTable, editSurvey, repunchSurvey, punchAll,"
    + " reverseSurvey, toggleSurveyHold, toggleSurveyWait, surveySettingsNow, applySurveySettings, windowSelects, showPlanBNote,"
    + " planBDrawingCheck, dirShortestRefusal, waitHomeSplit, waitHomeNothing, holdUploadedSay, waitHomeWater, holdRec, continueSendEnergy,"
    + " waitFuelShort, fuelModel, fuelProjection, fuelWatchAt, surveyFigures, surveyById, routeSpeedKeys, surgeWhen, RTH_MAX_M, WAIT_WATCHED_HOME };");
  const w = f(env);
  // press Add to plan (or Update), answering each dialog the page shows from env.answers (true = Confirm)
  const answering = async (work) => {
    let done = false, out;
    work().then((v) => { done = true; out = v; });
    for (let i = 0; i < 4000 && !done; i++) {
      await new Promise((r) => setImmediate(r));
      if (env.$("#confirm").style.display === "flex") {
        const q = { title: env.$("#confirmTtl").textContent, msg: env.$("#confirmMsg").textContent };
        env.log.asked.push(q);
        if (env.onAsk) env.onAsk(q, w);
        (env.answers.shift() ? env.$("#confirmYes") : env.$("#confirmNo")).onclick();
      }
    }
    if (!done) throw new Error("test setup: the press never finished");
    return out;
  };
  const add = (drawn, only, reverse) => {
    const p = punchOf(drawn, only, reverse);
    w.card({ A: drawn[0][0], B: drawn[drawn.length - 1][1], drawn, clip: p.clip, transits: p.transits });
    return answering(() => env.$("#sp_add").onclick());
  };
  env.punch = (c) => punchOf(env.drawing, c.only, c.reverse);
  return { w, env, add, answering };
}
const rowOf = (env, id) => { const h = env.$("#sv_table").innerHTML, a = h.indexOf("data-act=\"pick\" data-sv=\"" + id + "\"");
  const s = h.lastIndexOf("<div class=\"svrow", a), e = h.indexOf("<div class=\"svrow", a); return a < 0 ? "" : h.slice(s, e < 0 ? h.length : e); };
const splits = (env) => env.log.client.filter((x) => x.k === "tank_split").map((x) => x.d);

// A survey inside one tank: 8 lines of 40 km a kilometer apart, HOME 8 km north of its last line.
const SMALL = drawingOf({ n: 8, lineM: 40000, sp: 1000, e0: -20000, n0: -15000 });
// More than one tank, every line within the 50 km a return is routed over: 36 lines of 40 km, HOME 8 km north of the
// last, abeam their middle (the corners 47.4 km off).
const SURV = drawingOf({ n: 36, lineM: 40000, sp: 1000, e0: -20000, n0: -43000 });
{
  const a = world(); a.env.drawing = SMALL; await a.add(SMALL);
  await check("6. A SURVEY INSIDE ONE TANK ASKS NOTHING: added to the plan as one survey, no dialog and no record",
    () => a.env.log.asked.length === 0 && a.w.mission.surveys.length === 1 && splits(a.env).length === 0 && a.w.mission.lines.length === 8,
    () => JSON.stringify({ asked: a.env.log.asked.length, rec: splits(a.env) }));
  const noHome = world({ home: null }); await noHome.add(SURV);
  const noModel = world({ vessel: { ...V8, power: null } }); await noModel.add(SURV);
  // (a drawing added with no punch: the card holds no punch, and the record says NOT punched)
  const up = world(); up.w.card({ A: SURV[0][0], B: SURV[35][1], drawn: SURV, clip: punchOf(SURV).clip });
  const done = await up.w.commitPattern(); up.w.mission.surveys[0].punched = false;
  const upOut = await up.answering(() => up.w.tankSplitOffer(done));
  await check("6b. WITH NO HOME, OR NO ENERGY MODEL, THERE IS NOTHING TO SIZE A GROUP BY: nothing is asked and the survey is one "
              + "survey; a survey that was not punched is not offered a split either",
    () => noHome.env.log.asked.length === 0 && noHome.w.mission.surveys.length === 1 && noModel.env.log.asked.length === 0
          && noModel.w.mission.surveys.length === 1 && upOut === null && up.env.log.asked.length === 0 && splits(up.env).length === 0,
    () => JSON.stringify({ noHome: noHome.env.log.asked.length, noModel: noModel.env.log.asked.length, upOut }));
}
let SPLIT = null;        // the world after Confirm, for the checks that follow
{
  // 7. the dialog, and Cancel
  const sim = world({ mode: "sim" }); sim.env.drawing = SURV; sim.env.answers = [false];
  let atAsk = null;
  sim.env.onAsk = (q, w) => { atAsk = JSON.stringify(w.mission); };
  const savesBefore = () => sim.env.log.saves;
  await sim.add(SURV);
  const real = world({ mode: "real" }); real.env.answers = [false]; await real.add(SURV);
  const q = sim.env.log.asked[0] || {}, r = splits(sim.env)[0] || {};
  const again = r.one ? TG.tankSay({ label: "S1", kind: "fuel", one: { need: r.one.need, tanks: r.one.tanks, sorties: r.one.sorties }, lines: 36,
                                     lineM: r.one.km * 1000, groups: r.count, over: 0, far: 0, rthMaxM: 50000, blocked: [] }, fmt) : "";
  await check("7. MORE THAN ONE TANK: Add to plan asks - in the simulator too, where a question is otherwise answered for the "
              + "operator - under the title \"Split into tank-sized groups\", in tankSay's words with the page's own figures: "
              + "the number of groups, the survey's 36 lines and its length, and the tanks and sorties it needs as one plan",
    () => sim.env.log.asked.length === 1 && real.env.log.asked.length === 1 && q.title === "Split into tank-sized groups"
          && q.msg === again && /^S1 needs more than one tank: about \d+ L, \d\.\d tanks above the 20% reserve, about \d sorties as one plan \(36 lines, 144\d\.\d km\)\.\nSplit it into \d tank-sized groups, nearest HOME first\?/.test(q.msg)
          && r.count >= 3 && r.count <= 5 && r.one.sorties >= r.count - 1 && r.one.tanks > 2,
    () => JSON.stringify({ asked: [sim.env.log.asked.length, real.env.log.asked.length], title: q.title, msg: (q.msg || "").slice(0, 200), again: again.slice(0, 120) }));
  const m = sim.w.mission;
  await check("7a. CANCEL LEAVES THE PLAN EXACTLY AS IT WAS ADDED: one survey, every line and waypoint as it stood when the "
              + "question came up, nothing saved again; the note says it stays one survey and that the preflight at Start "
              + "asks; the record has the offer, the answer and each group's lines, length and fuel need",
    () => JSON.stringify(m) === atAsk && m.surveys.length === 1 && m.lines.length === 36 && m.surveys[0].hold === false
          && !("tank" in m.surveys[0].settings) && m.surveys[0].settings.only === null && savesBefore() === 1
          && sim.env.log.notes.slice(-1)[0] === "S1 stays one survey: about " + r.one.sorties + " sorties. The preflight at Start asks."
          && splits(sim.env).length === 1 && r.asked === true && r.answer === "one" && r.sv === "S1" && r.groups.length === r.count
          && r.groups.every((g) => g.sv === null && g.lines >= 1 && g.km > 0 && g.need > 0 && g.need <= 200 && g.fits === true)
          && r.groups.reduce((s, g) => s + g.lines, 0) === 36 && r.one.lines === 36 && Math.abs(r.one.km - 1443) < 4
          && Math.abs(r.home.lat - HOME.lat) < 1e-5 && typeof r.ms === "number",
    () => JSON.stringify({ same: JSON.stringify(m) === atAsk, saves: savesBefore(), note: sim.env.log.notes.slice(-1), rec: r }).slice(0, 800));
  // 7b. only the press of Add to plan offers it
  const pa = world(); pa.env.drawing = SURV; pa.env.answers = [false]; await pa.add(SURV);
  const askedAfterAdd = pa.env.log.asked.length;
  pa.env.answers = [true, true, true]; await pa.answering(() => pa.w.punchAll());
  const uses = H.match(/tankSplitOffer\(/g) || [];
  await check("7b. ONLY THE ADD TO PLAN BUTTON'S PRESS OFFERS IT: Punch all punches the declined survey again and puts it back "
              + "with no question of this kind; tankSplitOffer is called once in the page, by that button, after commitPattern",
    () => askedAfterAdd === 1 && pa.env.log.punches.length === 1 && pa.w.mission.surveys.length === 1
          && pa.env.log.asked.every((x, i) => i === 0 || x.title !== "Split into tank-sized groups") && splits(pa.env).length === 1
          && uses.length === 2 && /const done = await commitPattern\(\);[\s\S]*if\(done\) await tankSplitOffer\(done\); \};/.test(ADD_PRESS)
          && !/tankSplitOffer\(/.test(grab("repunchSurvey") + grab("commitPattern") + grab("withCardKept")),
    () => JSON.stringify({ askedAfterAdd, titles: pa.env.log.asked.map((x) => x.title), uses: uses.length }));
}
{
  // 8. Confirm
  const v = world(); v.env.drawing = SURV; v.env.answers = [true];
  await v.add(SURV);
  SPLIT = v;
  const m = v.w.mission, r = splits(v.env)[0], n = m.surveys.length;
  const firstLineOf = (s) => SURV.findIndex((d) => m.lines.find((l) => l.sv === s.id && ((l.a.lat === d[0].lat && l.a.lon === d[0].lon) || (l.b.lat === d[0].lat && l.b.lon === d[0].lon))));
  const nearOf = (s) => Math.min(...m.waypoints.filter((p) => p.sv === s.id).map((p) => G.distTo(HOME, p)));
  const onlyAll = m.surveys.flatMap((s) => s.settings.only).sort((a, b) => a - b);
  await check("8. CONFIRM MAKES THE GROUPS, EACH ITS OWN ROW IN RUN ORDER, NEAREST HOME FIRST: the plan holds that many surveys, "
              + "the first with the survey's own number; HOME lies past the last line, so the first row holds the last lines "
              + "of the drawing; every line of the drawing is in one row and one only; the plan's grouping holds",
    () => n === r.count && n >= 3 && m.surveys[0].id === "S1" && m.surveys.map((s) => s.no).join() === Array.from({ length: n }, (_, k) => k + 1).join()
          && m.surveys[0].settings.only.includes(35) && m.surveys[n - 1].settings.only.includes(0)
          && m.surveys.every((s, i) => i === 0 || nearOf(s) >= nearOf(m.surveys[i - 1]))
          && onlyAll.join() === Array.from({ length: 36 }, (_, k) => k).join()
          && m.surveys.every((s) => m.lines.filter((l) => l.sv === s.id).length === s.settings.only.length && firstLineOf(s) >= 0)
          && SV.normalizeSurveys(JSON.parse(JSON.stringify(m))).folded === false && m.lines.length === 36,
    () => JSON.stringify(m.surveys.map((s) => [s.id, s.no, s.name, s.settings.only.join(), Math.round(nearOf(s))])).slice(0, 700));
  await check("8a. ... each row after the first is HELD and waits at HOME, the first is not; each is named for the survey and its "
              + "part; the plan is saved; the note and the record say it, the record with each group's survey",
    () => m.surveys.every((s, i) => s.hold === (i > 0) && (i > 0 ? s.wait === "home" : !("wait" in s))
                                    && s.name === "tank " + (i + 1) + " of " + n + " of S1" && s.settings.tank.part === i + 1
                                    && s.settings.tank.parts === n && s.settings.tank.of === "S1" && !s.settings.tank.over && s.punched === true)
          && v.env.log.saves === 2 && v.w.cardSv === "S1"
          && v.env.log.notes.slice(-1)[0] === "S1 is split into " + n + " tank-sized groups, S1 to S" + n + ", nearest HOME first. Upload sends the first; after each return, refuel her and press Continue on the next row."
          && r.answer === "split" && r.groups.map((g) => g.sv).join() === m.surveys.map((s) => s.id).join()
          && r.groups.every((g, i) => g.lines === m.surveys[i].settings.only.length && g.fits) && v.env.log.shown.some((t) => /^Sizing S1 into groups of one tank from HOME…$/.test(t)),
    () => JSON.stringify({ rows: m.surveys.map((s) => [s.hold, s.wait, s.name]), saves: v.env.log.saves, note: v.env.log.notes.slice(-1), rec: r.groups.map((g) => g.sv) }).slice(0, 700));
}
{
  // 9. what stands in the way
  const run = async (prep, answer) => { const v = world(); v.env.drawing = SURV; v.env.answers = [answer]; prep(v); await v.add(SURV); return v; };
  const loiter = await run((v) => { v.env.S.completion = "loiter"; }, true);
  const roc = await run((v) => { v.env.S.home_source = "M3"; }, true);
  const win = await run((v) => { v.w.patStartT = Math.floor(Date.now() / 1000) + 7200; }, true);
  const both = await run((v) => { v.env.S.completion = "complete"; v.env.S.home_source = "M3"; }, false);
  // one line of 450 km, HOME 5 km off its middle: every part of it in reach, the whole of it more than one tank
  const ONE = drawingOf({ n: 1, lineM: 450000, sp: 1000, e0: -225000, n0: 5000 });
  const single = world(); single.env.drawing = ONE; single.env.answers = [true]; await single.add(ONE);
  // the punch's runs cannot be matched to a drawing (none is kept): a group's row could not be punched again by itself
  const lost = world(); lost.env.drawing = SURV; lost.env.answers = [true];
  { const p0 = punchOf(SURV); lost.w.card({ A: SURV[0][0], B: SURV[35][1], drawn: [], clip: p0.clip, transits: p0.transits });
    await lost.answering(() => lost.env.$("#sp_add").onclick()); }
  const said = (v) => (v.env.log.asked.find((x) => x.title === "Split into tank-sized groups") || {}).msg || "";
  await check("9. WHAT STANDS IN THE WAY IS SAID IN THE DIALOG AND NOTHING IS SPLIT, whichever button is pressed: End of plan not "
              + "RTH (what to set), HOME a ROC's (choose a fixed home), a survey with a start time, one line that cannot be cut, "
              + "lines that cannot be matched to their drawing; the plan is one survey, with no hold put on it, and the record "
              + "says what stood in the way and holds no groups",
    () => [loiter, roc, win, both].every((v) => v.w.mission.surveys.length === 1 && !v.w.mission.surveys[0].settings.tank
                                               && /\nIt is NOT split into tank-sized groups:\n- /.test(said(v)) && /Nothing was changed: it is one survey/.test(said(v))
                                               && splits(v.env).length === 1 && splits(v.env)[0].answer === "blocked" && splits(v.env)[0].count === 0
                                               && splits(v.env)[0].groups.length === 0)
          && /- End of plan is LOITER\. A group ends with End of plan RTH taking her home: set End of plan to RTH\.\n\n/.test(said(loiter))
          && loiter.w.mission.surveys[0].hold === false && JSON.stringify(splits(loiter.env)[0].blocked) === "[\"completion\"]"
          && /- HOME is a ROC's, which moves\. A group waits at a fixed home: choose a fixed home\.\n\n/.test(said(roc)) && JSON.stringify(splits(roc.env)[0].blocked) === "[\"roc\"]"
          && /- It has a start time, a duration or a Plan B's lines\./.test(said(win)) && JSON.stringify(splits(win.env)[0].blocked) === "[\"window\"]"
          && /- End of plan is COMPLETE\.[^\n]*\n- HOME is a ROC's/.test(said(both)) && JSON.stringify(splits(both.env)[0].blocked) === "[\"completion\",\"roc\"]"
          && single.w.mission.surveys.length === 1 && /\(1 line, 4[45]\d\.\d km\)\.\nIt is NOT split into tank-sized groups:\n- Its lines make one group, which cannot be cut smaller between two lines\.\n\n/.test(said(single))
          && JSON.stringify(splits(single.env)[0].blocked) === "[\"one\"]"
          && lost.w.mission.surveys.length === 1 && /- Its lines could not be matched to the lines of its drawing/.test(said(lost))
          && JSON.stringify(splits(lost.env)[0].blocked) === "[\"lines\"]",
    () => JSON.stringify([single, lost, loiter, roc, win, both].map((v) => [v.w.mission.surveys.length, said(v).split("\n").slice(0, 4), splits(v.env).map((x) => [x.answer, x.blocked, x.error])])).slice(0, 880));
  // 9b. the plan changed while the question stood
  const ch = world(); ch.env.drawing = SURV; ch.env.answers = [true];
  // (another window's save came back while the question stood: the same plan read anew, its survey renamed)
  ch.env.onAsk = (q, w) => { w.mission.surveys = w.mission.surveys.map((x) => ({ ...x, name: "renamed" })); };
  await ch.add(SURV);
  const ch2 = world(); ch2.env.drawing = SURV; ch2.env.answers = [true];
  let yields = 0;
  // (the page is handed back three times before the groups are sized; the fourth is the grouping's own first slice)
  ch2.env.onYield = async () => { if (++yields === 4) ch2.w.mission.surveys = ch2.w.mission.surveys.map((s) => ({ ...s })); };
  ch2.env.sliceMs = 0;
  await ch2.add(SURV);
  await check("9b. A PLAN CHANGED WHILE THE QUESTION STOOD, OR WHILE THE GROUPS WERE SIZED, IS LEFT AS IT IS: Confirm splits "
              + "nothing, the note says the plan changed, and the record says so; changed while it was sized, nothing is asked",
    () => ch.w.mission.surveys.length === 1 && ch.env.log.asked.length === 1 && splits(ch.env)[0].answer === "stale"
          && ch.env.log.notes.slice(-1)[0] === "S1 was NOT split: the plan changed while the question was up. It is as it stands now."
          && ch.w.mission.surveys[0].name === "renamed" && ch.w.mission.lines.every((l) => l.sv === "S1")
          && ch2.w.mission.surveys.length === 1 && ch2.env.log.asked.length === 0 && splits(ch2.env)[0].answer === "stale" && yields >= 4,
    () => JSON.stringify({ ch: [ch.w.mission.surveys.length, ch.env.log.asked.length, splits(ch.env).map((x) => x.answer)],
                           ch2: [ch2.w.mission.surveys.length, ch2.env.log.asked.length, splits(ch2.env).map((x) => x.answer), yields] }));
}
{
  // 10. the row
  const { w, env } = SPLIT, m = w.mission, n = m.surveys.length, g2 = m.surveys[1];
  w.cardSv = "S1"; w.renderSurveyTable();
  const r1 = rowOf(env, "S1");
  w.cardSv = g2.id; w.renderSurveyTable();                 // the picked row shows its Hold and Wait buttons
  const r2 = rowOf(env, g2.id);
  await check("10. THE ROW says which part of which survey it is, among its figures and in its bubble; a group after the first "
              + "shows its hold, and its Wait at HOME is IN EFFECT with no start time (\"Wait: home\", not \"(off)\"); the "
              + "Hold button says she waits where its Wait says",
    () => new RegExp("<span class=\"svinfo\">tank\u00a01\u00a0of\u00a0" + n + " · \\d+\u00a0lines · ").test(r1)
          && new RegExp("<span class=\"svinfo\">⏸\u00a0hold · tank\u00a02\u00a0of\u00a0" + n + " · ").test(r2)
          && new RegExp("run 2 of " + n + "\\. It is tank 2 of " + n + " of S1, sized to fly from HOME and back on one tank with the reserve\\.\nMore: ").test(r2)
          && />Wait: home</.test(r2) && /title="WAIT AT HOME is ON: once what comes before this survey is flown, she goes home to refuel and wait for Continue here\./.test(r2)
          && /she waits for Continue on this row at its start or where its Wait says\.\nMore: /.test(r2)
          && />Hold: off</.test(r1) && !/>Wait: /.test(r1) && !/over one tank/.test(r1 + r2),
    () => JSON.stringify({ r1: r1.slice(r1.indexOf("svinfo"), r1.indexOf("svinfo") + 60), r2: r2.slice(r2.indexOf("svinfo"), r2.indexOf("svinfo") + 70),
                           wait: (r2.match(/>Wait: [^<]*</) || [])[0] }));
  // Wait to loiter and back; Hold off
  w.toggleSurveyWait(g2.id); const nLoiter = env.log.notes.slice(-1)[0], rL = rowOf(env, g2.id);
  w.toggleSurveyWait(g2.id); const nHome = env.log.notes.slice(-1)[0];
  w.toggleSurveyHold(g2.id); const nOff = env.log.notes.slice(-1)[0], rOff = rowOf(env, g2.id);
  w.toggleSurveyHold(g2.id); const nOn = env.log.notes.slice(-1)[0], rOn = rowOf(env, g2.id);
  const L = "S2 tank 2 of " + n + " of S1";
  await check("10a. ... ITS WAIT BUTTON STAYS, so a group taken off HOME can be put back: set to loiter it says she holds at its "
              + "start on the fuel she has left, the note warns of it, and the button is still there; back to HOME the note "
              + "says she waits for a refuel and Continue; with its Hold off the row says the wait is not in effect, and "
              + "needs the Hold alone",
    () => nLoiter === "⚠ " + L + " waits AT ITS START (loiter): Upload sends her there on the fuel she has left, with no return home to refuel. Its Wait button puts it back to HOME."
          && />Wait: loiter</.test(rL) && /title="LOITER: she holds at its start until Continue, on the fuel she has left and with no return home to refuel\. Click for HOME\./.test(rL)
          && nHome === L + " waits AT HOME for a refuel and Continue: Upload sends the plan as far as the end of what comes before it, and End of plan RTH takes her home."
          && nOff === "Hold before " + L + " is off - so it does not wait at home either: she flies it as she gets there."
          && />Wait: home \(off\)</.test(rOff) && /title="WAIT AT HOME is set but NOT IN EFFECT: it needs Hold on, and Hold is off - she flies it as she gets there\. Click for LOITER\./.test(rOff)
          && nOn === "Hold before " + L + " is ON: Upload sends the plan as far as the end of what comes before it, and she waits at home (its Wait button) until you press Continue."
          && />Wait: home</.test(rOn) && g2.hold === true && g2.wait === "home",
    () => JSON.stringify({ nLoiter, nHome, nOff, nOn, rL: (rL.match(/>Wait: [^<]*</) || [])[0], rOff: (rOff.match(/>Wait: [^<]*</) || [])[0] }).slice(0, 800));
  // an ordinary survey with Wait home and no start, beside them: as it always read
  const o = world(); o.env.drawing = SMALL; await o.add(SMALL);
  o.w.mission.surveys[0].hold = true; o.w.mission.surveys[0].wait = "home"; o.w.cardSv = "S1"; o.w.renderSurveyTable();
  const ro = rowOf(o.env, "S1");
  await check("10b. ... AND AN ORDINARY SURVEY IS AS IT WAS: with Wait home, its Hold on and no start time, its wait is NOT in "
              + "effect and its row says it needs Hold on and a start ahead; it carries no part and no tank",
    () => />Wait: home \(off\)</.test(ro) && /WAIT AT HOME is set but NOT IN EFFECT: it needs Hold on and a start ahead, and it has no start time - she holds at its start until Continue\./.test(ro)
          && !/tank/.test(ro) && !/ or where its Wait says/.test(ro),
    () => (ro.match(/title="WAIT AT HOME[^"]*"/) || [ro.slice(0, 200)])[0]);
}
{
  // 11. the wait at home
  const { w, env } = SPLIT, m = w.mission, g1 = m.surveys[0], g2 = m.surveys[1], g3 = m.surveys[2];
  w.asv = { ...HOME };
  const hold = SV.splitAtHold(m.waypoints, m.surveys, null), home = w.waitHomeSplit(hold);
  const g1w = m.waypoints.filter((p) => p.sv === g1.id);
  const rec = w.holdRec(hold, home, null, g1w);
  // Continue for group 2: the plan from it on, releasing its hold, splits at group 3
  const hold2 = SV.splitAtHold(SV.waypointsFrom(m, g2.id), m.surveys, g2.id), home2 = w.waitHomeSplit(hold2);
  await check("11. THE WAIT AT HOME FOR A GROUP WITH NO START TIME (waitHomeSplit): an Upload of the plan is split at the second "
              + "group, and what is sent is the first group whole and nothing of the second - no loiter at its start; the "
              + "record says she waits at home; Continue for the second sends the second and stops before the third",
    () => hold.held === g2.id && home && home.tank === true && home.start === null && home.leave === null && home.s === g2
          && home.part.length === g1w.length && home.part.every((p, i) => p === g1w[i])
          && rec.mode === "home" && rec.sv === g2.id && rec.ahead === false
          && hold2.held === g3.id && home2.tank === true && home2.part.every((p) => p.sv === g2.id)
          && home2.part.length === m.waypoints.filter((p) => p.sv === g2.id).length,
    () => JSON.stringify({ held: hold.held, home: home && [home.tank, home.start, home.part.length, g1w.length], rec, h2: hold2.held }));
  const refused = (prep) => { const S = env.S, was = { ...S }; prep(S); const r = w.waitHomeSplit(hold); Object.assign(S, was); if (!("home" in was)) delete S.home; return r; };
  const noRth = refused((S) => { S.completion = "loiter"; }), aRoc = refused((S) => { S.home_source = "M3"; });
  const noHome = refused((S) => { S.home = null; }), far = refused((S) => { S.home = at(0, 60000); });
  // an ordinary survey with no start, Wait home: told what it always was, and loiters
  const plain = JSON.parse(JSON.stringify(m)); plain.surveys.forEach((s) => { delete s.settings.tank; });
  const keep = w.mission; w.mission = plain;
  const ord = w.waitHomeSplit(SV.splitAtHold(plain.waypoints, plain.surveys, null));
  w.mission = keep;
  await check("11a. ... WHAT A WAIT AT HOME NEEDS IS STILL ASKED OF A GROUP, and refused in words with nothing sent: End of plan "
              + "not RTH, a ROC's home, no home, a home past the 50 km a return is routed over; and an ordinary survey with Wait "
              + "home and no start time is told, as it always was, that there is nothing to wait for",
    () => /^Upload refused - NOTHING WAS SENT: S2 tank 2 of \d of S1 is to wait AT HOME for a refuel and Continue, and End of plan is LOITER - it is End of plan RTH that takes her home from the end of what is sent\. Set End of plan to RTH, or set its row's Wait to LOITER\.$/.test(noRth.refuse)
          && /is to wait AT HOME for a refuel and Continue, and home is a ROC's, which moves\. Choose a fixed home, or/.test(aRoc.refuse)
          && /and no home is set\. Set Home, or/.test(noHome.refuse) && /and home is \d+\.\d km away - past the 50\.0 km a return is routed over\. Move home nearer, or/.test(far.refuse)
          && [noRth, aRoc, noHome, far].every((r) => !r.part && /cannot wait at home/.test(r.short))
          && ord && !ord.part && !ord.refuse && /'s Wait is HOME, but it has no start time - there is nothing to wait for: she holds at its start until you press Continue\.$/.test(ord.said),
    () => JSON.stringify({ noRth: noRth.refuse, aRoc: (aRoc.refuse || "").slice(60, 160), far: (far.refuse || "").slice(90, 190), ord }).slice(0, 800));
  // 11b. the words
  const L = "S2 tank 2 of " + m.surveys.length + " of S1";
  const up = w.holdUploadedSay(hold, { ...home, homeSay: "", fuelSay: " Refuel her at home." }, null, 77, null, null);
  const st = Math.floor(Date.now() / 1000) + 7200, timed = w.holdUploadedSay(hold, { s: g2, start: st, leave: st - 600 }, null, 77, null, null);
  env.log.banners.length = 0; w.waitHomeNothing({ s: g2, tank: true, start: null, leave: null });
  const nothing = env.log.banners.slice(-1)[0], recN = w.pendingHold;
  w.waitHomeNothing({ s: g2, start: st, leave: st - 600 });
  const nothingT = env.log.banners.slice(-1)[0];
  await check("11b. ... THE WORDS after an Upload: she waits at HOME for a refuel and Continue, End of plan RTH takes her home, and "
              + "there is no start and no time to leave in them; with nothing before the group to send, nothing is sent and the "
              + "banner says to refuel and press Continue; a survey that waits for its start reads as it did",
    () => up === "UPLOADED UP TO THE END OF WHAT COMES BEFORE " + L + " (77 waypoints): " + L + " WAITS AT HOME for a refuel and Continue - End of plan RTH takes her home from there. "
                 + "Refuel her, then press Continue on its row. The rest of the plan is NOT aboard yet. Refuel her at home." + w.WAIT_WATCHED_HOME
          && nothing === L + " WAITS AT HOME for a refuel and Continue - there is nothing before it to send, so NOTHING WAS SENT. Press RTH to take her home if she is not there. "
                 + "Refuel her, then press Continue on its row." + w.WAIT_WATCHED_HOME
          && recN && recN.sv === g2.id && recN.mode === "home"
          && timed === "UPLOADED UP TO THE END OF WHAT COMES BEFORE " + L + " (77 waypoints): " + L + " WAITS AT HOME for its start " + w.surgeWhen(st)
                 + " - End of plan RTH takes her home from there. Press Continue on its row when it is time to leave, about " + w.surgeWhen(st - 600)
                 + ". The rest of the plan is NOT aboard yet." + w.WAIT_WATCHED_HOME
          && nothingT === L + " WAITS AT HOME for its start " + w.surgeWhen(st) + " - there is nothing before it to send, so NOTHING WAS SENT. Press RTH to take her home if she is not there. "
                 + "Press Continue on its row when it is time to leave, about " + w.surgeWhen(st - 600) + "." + w.WAIT_WATCHED_HOME,
    () => JSON.stringify({ up, nothing, timed: timed.slice(0, 200), nothingT: (nothingT || "").slice(0, 200) }).slice(0, 880));
  const water = await w.waitHomeWater({ tank: true, homeAt: 1, leave: null }), waterT = await w.waitHomeWater({ homeAt: 1, leave: 2 });
  await check("11c. ... AND HOME'S WATER OVER THE WAIT IS NOT READ FOR A GROUP (its wait ends at a refuel, not at a time): nothing "
              + "is said of it, where a wait for a start time says what was not judged",
    () => water === "" && waterT === " Home's water over the wait was NOT judged: the chart model is not loaded.", () => JSON.stringify([water, waterT]));
}
{
  // 12. Continue's fuel question
  const { w, env } = SPLIT, m = w.mission, model = w.fuelModel(), n = m.surveys.length;
  w.asv = { ...HOME }; env.S.status = { fuel_l: model.full };
  const last = (id) => { const ws = m.waypoints.filter((p) => p.sv === id); return ws[ws.length - 1]; };
  const sends = m.surveys.map((s) => w.continueSendEnergy(model, s.id));
  const short = m.surveys.map((s) => w.waitFuelShort(s.id));
  // the next survey an ORDINARY held one: what is sent runs on to its start, as it always did
  const g3 = m.surveys[2], tk = g3.settings.tank; delete g3.settings.tank;
  const toOrd = w.continueSendEnergy(model, m.surveys[1].id);
  g3.settings.tank = tk;
  const first3 = m.waypoints.find((p) => p.sv === g3.id);
  env.S.status = { fuel_l: 120 };
  const low = w.waitFuelShort(m.surveys[1].id);
  env.S.status = { fuel_l: model.full };
  await check("12. CONTINUE'S FUEL QUESTION COUNTS WHAT IS SENT: with the next group waiting at HOME the flight ends at this "
              + "group's own last waypoint - no hop on to the next group's start - and names no next survey; on a full tank at "
              + "HOME it asks nothing of any group; on 120 L it asks; before an ordinary held survey it runs on to that "
              + "survey's start, as it always did",
    () => sends.every((x, i) => x.last === last(m.surveys[i].id) && x.held === null && x.e > 0) && short.every((x) => x === null)
          && low && low.level === 120 && low.want > 120 && low.held === null
          && toOrd.last === first3 && toOrd.held === g3.id && toOrd.e > sends[1].e,
    () => JSON.stringify({ e: sends.map((x) => +x.e.toFixed(1)), held: sends.map((x) => x.held), short: short.map((x) => x && +x.want.toFixed(1)), low: low && +low.want.toFixed(1),
                           toOrd: [toOrd.held, +toOrd.e.toFixed(1)], n }));
  // 13. the preflight at Start, by its own functions on the fuel card's walk
  const P = (ids) => { env.route = m.waypoints.filter((p) => ids.includes(p.sv)); return w.fuelProjection(); };
  const each = m.surveys.map((s) => { const p = P([s.id]); return PF.sortiesOf(model, p, model.full); });
  const pf1 = PF.preflightFind({ now: Date.now(), here: HOME, home: HOME, chart: { features: [], box: null, unread: [] }, places: [{ name: "Provincetown", ...HOME }],
                                 rocs: [], homeId: null, model, P: P([m.surveys[0].id]), level: model.full, override: false, turnMode: null, turnLL: null });
  const whole = PF.sortiesOf(model, P(m.surveys.map((s) => s.id)), model.full);
  const pfAll = PF.preflightFind({ now: Date.now(), here: HOME, home: HOME, chart: { features: [], box: null, unread: [] }, places: [{ name: "Provincetown", ...HOME }],
                                   rocs: [], homeId: null, model, P: P(m.surveys.map((s) => s.id)), level: model.full, override: false, turnMode: null, turnLL: null });
  env.route = null;
  await check("13. AFTER AN ACCEPTED SPLIT THE PREFLIGHT AT START COUNTS ONE SORTIE FOR THE PART IT STARTS: the fuel card's own "
              + "walk (fuelProjection) of the first group from HOME on a full tank, counted by sortiesOf, is one sortie, and "
              + "preflightFind asks nothing about fuel; so is every other group's, started by its Continue; the same lines as "
              + "one plan are more than one, and asked",
    () => each.every((x) => x.sorties === 1 && x.exact === true && x.need <= x.usable + 1e-6) && pf1.fuelAsk === false && pf1.ask === false
          && pf1.low.state === "none" && whole.sorties > 1 && pfAll.fuelAsk === true,
    () => JSON.stringify({ each: each.map((x) => [x.sorties, +x.need.toFixed(1)]), ask: [pf1.fuelAsk, pf1.ask, pf1.low.state], whole: whole.sorties, all: pfAll.fuelAsk }));
}
{
  // 14. the row's edit and Update, Punch all, Invert
  const v = world(); v.env.drawing = SURV; v.env.answers = [true]; await v.add(SURV);
  const { w, env } = v, m0 = JSON.parse(JSON.stringify(w.mission)), n = m0.surveys.length, id2 = m0.surveys[1].id;
  const linesOf = (id) => w.mission.lines.filter((l) => l.sv === id);
  const rowsOf = (id) => [...new Set(linesOf(id).map((l) => SURV.findIndex((d) => Math.abs(d[0].lat - l.a.lat) < 1e-9)))].sort((a, b) => a - b).join();
  await w.editSurvey(id2);
  w.surveyBounded = true;
  const card = { only: w.patOnly && w.patOnly.slice(), tank: w.patOnly && w.patOnly.tank, select: w.windowSelects(), note: env.$("#sp_planb_note").textContent,
                 dir: w.dirShortestRefusal(), editing: w.editingSv };
  env.punch = (c) => punchOf(SURV, c.only, c.reverse);
  // Punch Out (the stand-in cuts the lines the card asks for), then Update
  const p = punchOf(SURV, w.patOnly.slice(), false);
  w.card({ A: w.pat.A, B: w.pat.B, drawn: SURV, clip: p.clip, transits: p.transits });
  env.log.asked.length = 0;
  await v.answering(() => env.$("#sp_add").onclick());
  const after = w.mission.surveys[1];
  await check("14. THE ROW'S EDIT LOADS THE GROUP'S OWN LINES OF THE DRAWING, AND UPDATE PUTS THEM BACK IN ITS ROW: the card holds "
              + "its line numbers, marked as that part of that survey, and says so in its own words - not a Plan B's; it is "
              + "punched as an ordinary survey (no window, so no line is deferred whole); Update replaces the group where it "
              + "stands with those lines and no other group's, its hold, its wait and its part kept, and asks nothing",
    () => card.only.join() === m0.surveys[1].settings.only.join() && card.tank && card.tank.part === 2 && card.tank.parts === n && card.select === false
          && card.note === "TANK GROUP: lines " + TG.tankLinesSay(card.only) + " of this drawing only - tank 2 of " + n + " of S1. Reset to draw anew."
          && card.dir === "A group of a split survey flies that survey's lines: their direction is not searched." && card.editing === id2
          && env.log.asked.length === 0 && w.mission.surveys.length === n && after.id === id2 && after.hold === true && after.wait === "home"
          && JSON.stringify(after.settings.tank) === JSON.stringify(m0.surveys[1].settings.tank) && after.settings.only.join() === card.only.join()
          && rowsOf(id2) === card.only.join() && linesOf(id2).length === card.only.length
          && m0.surveys.every((s) => s.id === id2 || JSON.stringify(linesOf(s.id)) === JSON.stringify(m0.lines.filter((l) => l.sv === s.id)))
          && w.mission.lines.length === 36 && w.patOnly === null,
    () => JSON.stringify({ card: { ...card, note: card.note.slice(0, 90) }, asked: env.log.asked.length, after: [after.id, after.hold, after.wait, after.settings.tank],
                           rows: rowsOf(id2) }).slice(0, 800));
  // Punch all
  env.log.punches.length = 0; env.answers = [true];
  await v.answering(() => w.punchAll());
  await check("14a. PUNCH ALL PUNCHES EVERY GROUP AGAIN, EACH WITH ITS OWN LINES, IN ITS PLACE: one punch a row, each of that "
              + "row's line numbers and as an ordinary survey; after it every row holds the same lines of the drawing as "
              + "before, in the same run order, held and waiting as before - the whole survey is in no one row",
    () => env.log.punches.length === n && env.log.punches.every((x, i) => x.sv === m0.surveys[i].id && x.tank === true && x.select === false
                                                                    && x.only.join() === m0.surveys[i].settings.only.join())
          && w.mission.surveys.map((s) => s.id).join() === m0.surveys.map((s) => s.id).join()
          && w.mission.surveys.every((s, i) => rowsOf(s.id) === m0.surveys[i].settings.only.join() && s.hold === m0.surveys[i].hold
                                              && s.wait === m0.surveys[i].wait && JSON.stringify(s.settings.tank) === JSON.stringify(m0.surveys[i].settings.tank))
          && w.mission.lines.length === 36 && Math.max(...w.mission.surveys.map((s) => linesOf(s.id).length)) < 36,
    () => JSON.stringify({ punches: env.log.punches.map((x) => [x.sv, x.tank, x.select, x.only.length]), rows: w.mission.surveys.map((s) => rowsOf(s.id)) }).slice(0, 700));
  // Invert the third group
  const id3 = m0.surveys[2].id, was3 = linesOf(id3).map((l) => [l.a.lat, l.a.lon, l.b.lat, l.b.lon]);
  env.answers = [true];
  await v.answering(() => w.reverseSurvey(id3));
  const now3 = linesOf(id3).map((l) => [l.a.lat, l.a.lon, l.b.lat, l.b.lon]), s3 = w.surveyById(id3);
  await check("14b. INVERT ON A GROUP RUNS THAT GROUP'S OWN LINES IN REVERSE - its last line first, each the other way - and "
              + "leaves the other groups as they were; it stays that part of the survey, held and waiting at HOME",
    () => JSON.stringify(now3) === JSON.stringify(was3.slice().reverse().map((x) => [x[2], x[3], x[0], x[1]])) && s3.settings.reverse === true
          && rowsOf(id3) === m0.surveys[2].settings.only.join() && s3.hold === true && s3.wait === "home" && s3.settings.tank.part === 3
          && m0.surveys.every((s) => s.id === id3 || rowsOf(s.id) === s.settings.only.join()) && w.mission.lines.length === 36,
    () => JSON.stringify({ n: [now3.length, was3.length], rev: s3.settings.reverse, rows: rowsOf(id3) }));
  // a Plan B still selects, in its own words
  w.resetPattern(); w.planB([2, 3]);
  w.card({ A: SURV[0][0], B: SURV[35][1], drawn: SURV, clip: punchOf(SURV, [2, 3]).clip });
  w.showPlanBNote(); w.surveyBounded = true;
  await check("14c. A PLAN B IS STILL A PLAN B: lines of a drawing with no tank mark select for their window as before, and the "
              + "card says PLAN B",
    () => w.windowSelects() === true && /^PLAN B: lines 3, 4 of this drawing only - the ones its first plan deferred/.test(env.$("#sp_planb_note").textContent)
          && w.dirShortestRefusal() === "A Plan B flies its first plan's lines: their direction is not searched.",
    () => JSON.stringify([w.windowSelects(), env.$("#sp_planb_note").textContent.slice(0, 80)]));
  // the settings: on and off the card
  w.resetPattern();
  const st = { ...m0.surveys[1].settings, tank: { of: "S1", part: 2, parts: n, over: true } };
  w.applySurveySettings(st);
  const back = w.surveySettingsNow();
  w.applySurveySettings({ ...st, only: null });
  const none = w.surveySettingsNow();
  w.applySurveySettings({ ...st, tank: { of: "S1", part: 0, parts: n } });
  const badMark = w.surveySettingsNow();
  w.resetPattern();
  await check("14d. THE MARK RIDES THE SURVEY'S SETTINGS WITH ITS LINES: put on the card and read back, a group's settings "
              + "carry its line numbers and its part, over one tank included; with no lines there is no mark; a part that is "
              + "no part is not taken; and a survey that is no group has no such key at all",
    () => JSON.stringify(back.tank) === JSON.stringify({ of: "S1", part: 2, parts: n, over: true }) && back.only.join() === st.only.join()
          && !("tank" in none) && none.only === null && !("tank" in badMark) && !("tank" in w.surveySettingsNow()),
    () => JSON.stringify({ back: back.tank, none: "tank" in none, bad: "tank" in badMark }));
}
{
  // 15. the drawing changed under a group's edit
  const v = world(); v.env.drawing = SURV; v.env.answers = [true]; await v.add(SURV);
  const { w, env } = v, m0 = JSON.parse(JSON.stringify(w.mission)), n = m0.surveys.length, id2 = m0.surveys[1].id;
  await w.editSurvey(id2);
  w.planBDrawingCheck();                                    // the card's first refresh pins the drawing
  const OTHER = drawingOf({ n: 30, lineM: 40000, sp: 1200, e0: -20000, n0: -43000 });     // the operator changes the spacing
  const p = punchOf(OTHER);
  w.card({ A: w.pat.A, B: w.pat.B, drawn: OTHER, clip: p.clip, transits: p.transits });
  env.log.asked.length = 0; env.answers = [false];
  const saves = env.log.saves;
  await v.answering(() => env.$("#sp_add").onclick());
  const mid = JSON.stringify(w.mission), note = env.log.notes.slice(-1)[0], edit1 = w.editingSv, only1 = w.patOnly;
  // the second press adds what is on the card - as a NEW survey, never into the group's row
  const p2 = punchOf(OTHER); w.card({ A: w.pat.A, B: w.pat.B, drawn: OTHER, clip: p2.clip, transits: p2.transits });
  env.drawing = OTHER; env.answers = [false];
  await v.answering(() => env.$("#sp_add").onclick());
  const m = w.mission, added = m.surveys[m.surveys.length - 1];
  await check("15. A DRAWING CHANGED UNDER A GROUP'S EDIT ENDS THE EDIT: the press adds nothing and saves nothing, the edit is "
              + "over, the card holds every line drawn, and the note says the group is as it was and that the card is a new "
              + "survey; pressed again, the card is ADDED as a new survey beside the groups - the group's row still holds its "
              + "own lines, and no row holds the changed drawing in a group's place",
    () => mid === JSON.stringify(m0) && env.log.saves >= saves && edit1 === null && only1 === null
          && note === "The drawing changed, so the card is no longer tank 2 of " + n + " of S1: its line numbers were of the drawing as it was. The edit has ended and S2 tank 2 of "
                      + n + " of S1 is as it was. The card is a new survey of every line drawn: Add to plan adds it beside the tank groups."
          && m.surveys.length === n + 1 && added.id === "S" + (n + 1) && !added.settings.tank && added.settings.only === null
          && m.lines.filter((l) => l.sv === added.id).length === 30
          && m0.surveys.every((s) => JSON.stringify(m.lines.filter((l) => l.sv === s.id)) === JSON.stringify(m0.lines.filter((l) => l.sv === s.id)))
          && JSON.stringify(m.surveys.slice(0, n)) === JSON.stringify(m0.surveys),
    () => JSON.stringify({ same: mid === JSON.stringify(m0), edit1, note: (note || "").slice(0, 120), n: [m.surveys.length, n + 1], added: [added.id, !!added.settings.tank] }));
}
{
  // 16. a group punched again says whether it still fits one tank
  const v = world(); v.env.drawing = SURV; v.env.answers = [true]; await v.add(SURV);
  const { w, env } = v, id2 = w.mission.surveys[1].id;
  env.S.home = at(0, 40000);                                 // HOME moved 32 km further off
  // the row's edit, Punch Out, Update: the Add to plan button's own press, which offers a split to any other survey
  await w.editSurvey(id2);
  { const p = punchOf(SURV, w.patOnly.slice(), false); w.card({ A: w.pat.A, B: w.pat.B, drawn: SURV, clip: p.clip, transits: p.transits }); }
  env.log.asked.length = 0; env.answers = [true];
  await v.answering(() => env.$("#sp_add").onclick());
  const askedAtUpdate = env.log.asked.length, recsAtUpdate = splits(env).length;
  const over = w.surveyById(id2).settings.tank.over, others = w.mission.surveys.filter((s) => s.id !== id2).every((s) => !s.settings.tank.over);
  w.renderSurveyTable(); const row = rowOf(env, id2);
  env.S.home = { ...HOME };
  env.answers = [true]; await v.answering(() => w.reverseSurvey(id2));
  const back = w.surveyById(id2).settings.tank.over;
  w.renderSurveyTable(); const row2 = rowOf(env, id2);
  await check("16. A GROUP PUNCHED AGAIN SAYS WHETHER IT STILL FITS ONE TANK FROM HOME: with HOME moved 32 km further off, a group "
              + "punched again by its row's edit and Update no longer fits, and its row says \"over one tank\" and why - it is "
              + "not offered a split of its own; the groups not punched again say what they said; punched again with HOME "
              + "back, the mark is gone",
    () => over === true && others && askedAtUpdate === 0 && recsAtUpdate === 1 && w.mission.surveys.length === 3
          && /tank\u00a02\u00a0of\u00a0\d\u00a0⚠\u00a0over\u00a0one\u00a0tank · /.test(row)
          && /⚠ By the fuel walk at its last punch it does NOT fit one tank by itself: a line too long, or too far from HOME\.\nMore: /.test(row)
          && back === undefined && !/over one tank/.test(row2) && /tank\u00a02\u00a0of\u00a0\d · /.test(row2),
    () => JSON.stringify({ over, others, back, row: row.slice(row.indexOf("svinfo"), row.indexOf("svinfo") + 90) }));
}
{
  // 17. the speeds are read through the governor's table
  const base = world(); base.env.drawing = SURV; base.env.answers = [false]; await base.add(SURV);
  const fast = world(); fast.env.drawing = SURV; fast.env.answers = [false]; fast.w.mission.speeds.transit = "high"; await fast.add(SURV);
  const slow = world(); slow.env.drawing = SURV; slow.env.answers = [false]; slow.w.mission.speeds.turn = "low"; await slow.add(SURV);
  const pb = base.w.tankPlanNow("S1").plan, pf = fast.w.tankPlanNow("S1").plan, ps = slow.w.tankPlanNow("S1").plan;
  const rb = splits(base.env)[0], rf = splits(fast.env)[0];
  const kinds = (p) => [...new Set(p.run.slice(1).map((x) => x.twKn))].sort().join();
  // a point 10 km from HOME: the way home asked at the transit speed set
  const needB = pb.needAt({ e: 10000, n: 0 }), needF = pf.needAt({ e: 10000, n: 0 });
  await check("17. THE SPEEDS ARE READ THROUGH THE GOVERNOR'S OWN TABLE (routeSpeedKeys) AND THE LOW-FUEL RULE'S OWN ASK: with the "
              + "transit speed set to HIGH the way out and the way home are flown at 10 kn, the lines still at 7, the survey "
              + "needs more as one plan, and each group's need moves with it; with the turn speed set to LOW the turns are "
              + "flown at 4 kn",
    () => pb.out.twKn === 7 && pf.out.twKn === 10 && kinds(pb) === "7" && kinds(pf) === "7" && kinds(ps) === "4,7" && ps.out.twKn === 7
          && needF > needB * 1.05 && Math.abs(needB - F.homeEnergy(M8, 10000, 7, { e: 0, n: 0 }, { e: 1, n: 0 }, null)) < 0.01
          && rf.one.need > rb.one.need + 1 && JSON.stringify(rf.groups.map((g) => g.need)) !== JSON.stringify(rb.groups.map((g) => g.need)),
    () => JSON.stringify({ out: [pb.out.twKn, pf.out.twKn], kinds: [kinds(pb), kinds(pf), kinds(ps)], need: [+needB.toFixed(2), +needF.toFixed(2)],
                           one: [rb.one.need, rf.one.need] }));
}
{
  // 18. a T01-sized plan: 343 lines of 43.6 km, 411 m apart (14,955 km of line); HOME 25 km south of the first line's
  //     west end, and again 60 km off. The page's own functions, the way home asked by fuelWatchAt.
  const T01 = (n0) => drawingOf({ n: 343, lineM: 43600, sp: 411, e0: 0, n0 });
  const runAt = async (n0, sliceMs) => {
    const v = world(); v.env.answers = [false];
    if (sliceMs != null) v.env.sliceMs = sliceMs;
    const d = T01(n0); v.env.drawing = d;
    const t0 = process.hrtime.bigint();
    await v.add(d);
    return { v, ms: Number(process.hrtime.bigint() - t0) / 1e6, r: splits(v.env)[0] };
  };
  const near = await runAt(25000), far = await runAt(60000), fine = await runAt(25000, 2);
  const say = (x) => x.r.count + " groups, lines " + x.r.groups.map((g) => g.lines).join(",") + "; first group " + x.r.groups[0].km + " km of line, "
    + x.r.groups[0].flown_km + " km flown, " + x.r.groups[0].need + " L; as one plan " + x.r.one.sorties + " sorties, " + x.r.one.tanks + " tanks; sized in "
    + x.r.ms + " ms (" + x.r.walks + " walks; the plan and its leg table, the count as one plan, the lines of the drawing, the groups: "
    + x.r.ms_parts.join(", ") + " ms), the press " + Math.round(x.ms) + " ms; " + x.r.far + " group(s) past 50 km; page handed back " + x.v.env.log.yields + " times";
  console.log("  note 18. T01-SIZED, HOME 25 km off: " + say(near));
  console.log("  note 18. T01-SIZED, HOME 60 km off: " + say(far));
  await check("18. A T01-SIZED PLAN (343 lines, about 14,800 km of line, the drix08_em712 file at 7 kn): from a HOME 25 km off it is about "
              + "22 tanks as one plan and is cut into groups of one tank each, every line in one group, the nearest first, each "
              + "group walked about once; from 60 km off the groups are smaller and all of them start or end past the 50 km a "
              + "return is routed over, which the dialog counts; the page is handed back before and after the plan is read, and, with a "
              + "slice of 2 ms, again and again while the groups are sized, to the same groups",
    () => near.r.one.lines === 343 && near.r.one.km > 14700 && near.r.one.km < 15000 && near.r.one.tanks > 20 && near.r.one.tanks < 25
          && near.r.count >= 24 && near.r.count <= 40 && near.r.groups.reduce((s, g) => s + g.lines, 0) === 343
          && near.r.groups.every((g, i) => g.fits && g.need <= 200 && (i === 0 || g.near_km >= near.r.groups[i - 1].near_km))
          && near.r.walks <= 2 * near.r.count && near.v.env.log.yields >= 3
          && fine.v.env.log.yields > 3 + 2 && JSON.stringify(fine.r.groups) === JSON.stringify(near.r.groups)
          && far.r.count > near.r.count && far.r.far === far.r.count && near.r.far > 0 && near.r.far < near.r.count
          && new RegExp("⚠ " + far.r.count + " of the groups start or end more than 50\\.0 km from HOME\\. Upload refuses a group that starts that far from her").test(far.v.env.log.asked[0].msg)
          && near.r.ms < 20000 && near.r.ms_parts.length === 4 && near.r.ms_parts.reduce((a, b) => a + b, 0) <= near.r.ms + 4,
    () => JSON.stringify({ near: [near.r.count, near.r.one, near.r.walks, near.r.far, near.r.ms], far: [far.r.count, far.r.far, far.r.ms] }));
}

__finished = true;
console.log(fails ? "\n" + fails + " CHECK(S) FAILED of " + ran : "\nall " + ran + " checks passed");
process.exit(fails ? 1 : 0);
})();
