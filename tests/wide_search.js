// tests/wide_search.js - THE WAY ROUND A HEADLAND IN A WIDE SEA (2026-12-29). The operator: "In the recent console run,
// the ASV went out to a survey but when commanded to RTH it couldn't find a way home even when the home point was moved.
// It seems like it could follow the same path home."
//
// WHAT HAPPENED. She was on a survey line north of a cape, home in the harbor south of it: 23 km in a straight line, 37 km
// by water round the point. The leg search (routing.js legPath) looks for a way round in regions about the two ends' box,
// the widest 8,100 m beyond it, and each search is bounded by a cap on its work (POP_CAP, 900,000 cells taken off its
// queue). The way round the point lay inside the widest region. With a wide sea on her side of the cape the search had
// to look at most of that sea first, the cap ended it, and a search the cap ended answered like one that had shown
// there was no way. The return was refused as "every path crosses water shallower than 3.1 m", with the advice to move
// home; home was moved, and the return was refused again.
//
// THE RULE NOW.
//   - A search the cap ended says so (routeAround's `tell.cut`).
//   - legPath asks its widest region again on a coarser grid where the cap ended the search before it: 1000 cells a
//     side, then 500. On a grid of a quarter of the cells the same cap covers four times the water. What it finds is
//     refined leg by leg against the fine default region, as every wider region's path is.
//   - Only where the cap ended the search. A search that found a path, or ran to its end with none, is not asked again,
//     so a leg found before is found as it was.
//   - A refusal says what the planner knows (passage.js noRouteSay): what the straight line crosses, and that no way
//     round it was found. And the RTH's advice for it starts with a Go-To to a point on the way home.
//
// THE WORLDS: open water 10-30 m deep in a local plane, and land laid in it per check. `headland` is a spit of land
// joined to the shore at its east end, its tip 7 km west of the two ends' box, with a wide sea north of it. The others
// are the same sea closed, a narrower sound, a smaller spit and a small basin. Each check prints how its searches
// ended, so a world that stops behaving as it was built to shows it.
//
// PROVEN BY MUTATION (2026-12-29; each change made in a sidecar copy of static/js and the page, never in the real files,
// and this suite run against the copy with ASV_APP and ASV_HTML). The unchanged copy passes all 12. The code as it was
// before fails all 12: 1 and 2 with no route, 8 with the old refusal, the rest because it has nothing to ask. Each single
// change below is caught by the checks named, none by a crash:
//   routing.js routeAround
//     the cap does not say it ended the search (no `tell.cut = true`)                      1, 1b, 2, 3, 5, 6, 7, 8 FAIL
//     a search that ran to its end says the cap ended it                                   4, 5, 6, 7 FAIL
//   routing.js legPath `region`
//     coarser whenever nothing was found, cut or not (`if (c) break`)                      4, 5 FAIL
//     the flag not cleared before each coarser search                                      1b, 2, 5, 6 FAIL
//     the 2,700 m region asked coarser too (no `m !== WIDEST_M`)                           1b, 2, 3, 5, 6 FAIL
//     a coarser search not told to say how it ended (no `tell` passed)                     6 FAIL
//     COARSER_DIMS [1000]                                                                  6 FAIL
//     COARSER_DIMS [500]                                                                   1b, 2, 5, 6 FAIL
//     COARSER_DIMS [500, 1000]                                                             1b, 2, 5, 6 FAIL
//     WIDEST_M 2700                                                                        1, 1b, 2, 3, 4, 5, 6, 8 FAIL
//     the ladder's `wide` asks routeAround as it did (no `region`)                         1, 1b, 8 FAIL
//     the `regions` search asks routeAround as it did                                      2, 3, 4, 5, 6 FAIL
//   passage.js planNogoRoute
//     the refusal names nothing (noRouteSay(null))                                         9b FAIL
//   The words themselves (noRouteSay's two sentences and its clauses for an end the buffer shut in, the RTH's advice) are
//   held by checks 9 and 10, one exact list each.
//   Two of the changes are seen only in what was searched, on a sea with no way (check 6): a way that the grid 1000 a
//   side cannot find and the one 500 a side can was not made with plain shapes, so the descent to 500 is held by the
//   list of searches made, not by a route.
//
//   node tests/wide_search.js      # exit 0 = pass, 1 = fail   (stdlib Node; about 40 s)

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
const { buildKeepouts } = require(JS("chart.js"));
const K = require(JS("keepouts.js"));
const R = require(JS("routing.js"));
const P = require(JS("passage.js"));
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
// a `function NAME(...) { ... }` of the page, by brace matching
const grab = (name) => {
  const st = H.indexOf("function " + name + "(");
  if (st < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = H.indexOf("{", H.indexOf(")", st)), dp = 0;
  for (;;) { const c = H[k]; if (c === "{") dp++; else if (c === "}") { dp--; if (!dp) break; } k++; }
  return H.slice(st, k + 1);
};

// ── THE WORLDS ───────────────────────────────────────────────────────────────────────────────────────────────────────
const ENF = { land: true, depth: true, haz: true, area: false, wreck: true, chan: true };
const BUFFER_M = 5;
V.NOGO_MIN_DEPTH_M = 3.15; V.OPER_MIN_DEPTH_M = 2; V.NOGO_BUFFER_M = BUFFER_M; V.AIR_DRAFT_M = 2.85; V.OVERHEAD_CLEARANCE_M = 1.0;
const GF = planeFrame({ lat: 44.0, lon: -69.0 });
const LLc = (e, n) => { const q = GF.fromEN(e, n); return [q.lon, q.lat]; };
const gll = (e, n) => { const q = GF.fromEN(e, n); return { lat: q.lat, lon: q.lon }; };
const en = (q) => GF.toEN(q);
const rect = (e0, n0, e1, n1) => [[LLc(e0, n0), LLc(e1, n0), LLc(e1, n1), LLc(e0, n1), LLc(e0, n0)]];
const poly = (role, cls, props, e0, n0, e1, n1) => ({ role, cls, props, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
const SEA = poly("depth_area", "Depth_Area", { DRVAL1: 10, DRVAL2: 30 }, -60000, -60000, 60000, 60000);
const land = (e0, n0, e1, n1) => poly("land", "Land_Area", {}, e0, n0, e1, n1);
const world = (feats) => { const was = sea.waterOffset; sea.waterOffset = 0;
  try { return buildKeepouts(GF, ENF, { min: 3.15, max: 0 }, [SEA, ...feats]); } finally { sea.waterOffset = was; } };

// THE HEADLAND: a spit 1 km thick from 7 km west of the two ends' box to the land east of every region. She is north of
// it in a sea 28 km by 20 km, the goal south of it. The only way is round its west tip, 1,100 m inside the widest region.
const TIP_E = -7000;
const HEADLAND = { ko: world([land(TIP_E, -500, 60000, 500)]), A: gll(12000, 12000), B: gll(0, -6000) };
// A SMALLER SPIT IN A SOUND, land to the north of her too: the widest region's fine search finds the way under the cap.
const SMALL = { ko: world([land(-5000, -300, 60000, 300), land(-60000, 3500, 60000, 60000)]), A: gll(2000, 2000), B: gll(0, -3000) };
// A BASIN closed all round her, 2.6 km a side: every search runs to its end with no way, none near the cap.
const BASIN = { ko: world([land(-1500, -1500, 1500, -1300), land(-1500, 1300, 1500, 1500), land(-1500, -1500, -1300, 1500),
                           land(1300, -1500, 1500, 1500)]), A: gll(0, 0), B: gll(0, -4000) };
// A CLOSED SOUND: the spit across everything, and land 5.5 km north of it. The fine searches are cut off; the widest
// region's grid 1000 a side runs to its end with no way.
const SOUND = { ko: world([land(-60000, -500, 60000, 500), land(-60000, 6000, 60000, 60000)]), A: gll(3000, 3000), B: gll(0, -3000) };
// A CLOSED SEA so wide that the grid 1000 a side is cut off too, and the one 500 a side runs to its end.
const WIDE_SEA = { ko: world([land(-60000, -500, 60000, 500)]), A: gll(26000, 26000), B: gll(0, -2000) };

// what one search of a wider region did, as legPath's `tell.wide` lists it: "8100/1000 found", "2700/2000 cut", ...
const one = (s) => s.m + "/" + s.dim + " " + (s.found ? "found" : s.cut ? "cut" : "none");
const trace = (tell) => (tell.wide || []).map(one).join(", ");
// legPath by its regions alone (no escape ladder, no clock: the same answer on a busy machine), with what it did
const byRegions = (W) => { const tell = {}; const leg = R.legPath(W.A, W.B, GF, W.ko, BUFFER_M, { regions: true, tell }); return { leg, tell }; };
const lengthM = (pts) => { let m = 0; for (let i = 1; i < pts.length; i++) m += GF.distTo(pts[i - 1], pts[i]); return m; };
const everyLegClear = (pts, ko) => pts.every((p, i) => i === 0 || K.legClear(pts[i - 1], p, GF, ko, BUFFER_M));
const westmostE = (pts) => Math.min(...pts.map((p) => en(p).e));
const endsAt = (pts, B) => { const last = pts[pts.length - 1]; return GF.distTo(last, B) < 0.01; };
// a route round the headland: it ends at the goal, every leg is clear at the buffer, and it passes west of the tip
const roundsTheTip = (leg, W) => !!leg && leg.length > 1 && endsAt(leg, W.B) && everyLegClear([W.A, ...leg], W.ko)
                                  && westmostE(leg) < TIP_E - BUFFER_M;
const sayRoute = (leg, W) => (leg ? leg.length + " waypoints, " + Math.round(lengthM([W.A, ...leg])) + " m, westmost "
                                    + Math.round(westmostE(leg)) + " m east (the tip is at " + TIP_E + ")" : "no route");

console.log("The way round a headland in a wide sea - the widest region, coarser where the cap ended its search:");

// ── 1. THE LADDER FINDS THE WAY ROUND ────────────────────────────────────────────────────────────────────────────────
{
  const tell = {};
  // (a budget no machine spends: the check is of the regions, not of the clock)
  const leg = R.legPath(HEADLAND.A, HEADLAND.B, GF, HEADLAND.ko, BUFFER_M, { budgetMs: 600000, tell });
  check("1. A LEG A HEADLAND STANDS ACROSS, A WIDE SEA ON HER SIDE OF IT, IS ROUTED ROUND THE POINT: the way lies inside "
        + "the widest region, and legPath finds it - ending at the goal, every leg clear at the buffer, west of the tip",
        () => roundsTheTip(leg, HEADLAND), () => sayRoute(leg, HEADLAND));
  check("1b. ... by the widest region's grid 1000 a side, asked because the cap ended the search on the one 2000 a side: "
        + "the 2,700 m region is not asked coarser, and no grid after the one that found the way",
        () => trace(tell) === "2700/2000 cut, 8100/2000 cut, 8100/1000 found", () => trace(tell));
}

// ── 2. THE REGIONS SEARCH (the watch circles' model) FINDS IT TOO ────────────────────────────────────────────────────
{
  const { leg, tell } = byRegions(HEADLAND);
  check("2. ... and so does the search by regions alone (legPath `regions`, the watch circles' model), the same way",
        () => roundsTheTip(leg, HEADLAND) && trace(tell) === "2700/2000 cut, 8100/2000 cut, 8100/1000 found",
        () => sayRoute(leg, HEADLAND) + "; " + trace(tell));
}

// ── 3-4. ONLY WHERE THE CAP ENDED THE SEARCH ─────────────────────────────────────────────────────────────────────────
{
  const { leg, tell } = byRegions(SMALL);
  check("3. A SEARCH THAT FOUND ITS WAY IS NOT ASKED AGAIN: a smaller spit, in a sound - the widest region's grid 2000 a "
        + "side finds the way under the cap, and no coarser grid is searched (a leg found before is found as it was)",
        () => !!leg && endsAt(leg, SMALL.B) && everyLegClear([SMALL.A, ...leg], SMALL.ko) && trace(tell) === "2700/2000 cut, 8100/2000 found",
        () => (leg ? leg.length + " waypoints" : "no route") + "; " + trace(tell));
}
{
  const { leg, tell } = byRegions(BASIN);
  check("4. NOR IS ONE THAT RAN TO ITS END WITH NO WAY: a basin closed all round her - both regions' searches end by "
        + "themselves, the leg is refused, and no coarser grid is searched",
        () => leg === null && trace(tell) === "2700/2000 none, 8100/2000 none", () => (leg ? "a route" : "no route") + "; " + trace(tell));
}

// ── 5-6. COARSER WHILE THE CAP ENDS EACH, AND NO FURTHER ─────────────────────────────────────────────────────────────
{
  const { leg, tell } = byRegions(SOUND);
  check("5. THE FIRST GRID THAT RUNS TO ITS END ANSWERS: a closed sound - the cap ends the search 2000 a side, the grid "
        + "1000 a side runs to its end with no way, and the one 500 a side is not searched; the leg is refused",
        () => leg === null && trace(tell) === "2700/2000 cut, 8100/2000 cut, 8100/1000 none", () => (leg ? "a route" : "no route") + "; " + trace(tell));
}
{
  const { leg, tell } = byRegions(WIDE_SEA);
  check("6. ... AND WHERE THE CAP ENDS THAT ONE TOO, THE NEXT IS ASKED: a closed sea 42 km wide - cut off at 2000 a side "
        + "and at 1000, run to its end at 500 with no way; the leg is refused",
        () => leg === null && trace(tell) === "2700/2000 cut, 8100/2000 cut, 8100/1000 cut, 8100/500 none",
        () => (leg ? "a route" : "no route") + "; " + trace(tell));
}

// ── 7. THE SEARCH SAYS FOR ITSELF HOW IT ENDED ───────────────────────────────────────────────────────────────────────
{
  const ask = (W, m, dim) => { const tell = {}; const via = R.routeAround(W.A, W.B, GF, W.ko, BUFFER_M, m, dim, undefined, tell); return { via, tell }; };
  const cutOff = ask(HEADLAND, 8100, 2000), coarser = ask(HEADLAND, 8100, 1000), ranOut = ask(BASIN, 8100, 2000), found = ask(SMALL, 8100, 2000);
  const untold = R.routeAround(HEADLAND.A, HEADLAND.B, GF, HEADLAND.ko, BUFFER_M, 8100, 2000);   // (no `tell`: as every other caller asks)
  check("7. routeAround SAYS WHERE THE CAP ENDED IT (`tell.cut`), AND ONLY THERE: set on the headland's widest search 2000 "
        + "a side, which finds nothing; not on the same region 1000 a side, which finds the way; not on a search that ran to "
        + "its end in the basin; not on one that found its way; and a caller that passes no `tell` is answered as before",
        () => cutOff.via === null && cutOff.tell.cut === true && Array.isArray(coarser.via) && coarser.tell.cut === undefined
              && ranOut.via === null && ranOut.tell.cut === undefined && Array.isArray(found.via) && found.tell.cut === undefined
              && untold === null,
        () => JSON.stringify({ cutOff: [cutOff.via && cutOff.via.length, cutOff.tell], coarser: [coarser.via && coarser.via.length, coarser.tell],
                               ranOut: [ranOut.via && ranOut.via.length, ranOut.tell], found: [found.via && found.via.length, found.tell],
                               untold: untold && untold.length }));
}

// ── 8-9. THE PLANNER: A RETURN ROUND THE HEADLAND, AND A REFUSAL THAT SAYS WHAT IS KNOWN ─────────────────────────────
const onWorld = (ko) => Object.assign(nogo, { ready: true, frame: GF, ko, buffer: BUFFER_M, bbox: null, unread: null, ais: null });
const SWITCHES = { OPEN_WATER: true, CHANNEL_FIRST: true, NATURAL_CHANNELS: true };
const plan = (W) => { const was = { ...V }; Object.assign(V, SWITCHES);
  try { onWorld(W.ko); return P.planNogoRoute(W.A, W.B, { holdR: 20, setMs: 0 }); } finally { Object.assign(V, was); } };
{
  const home = plan(HEADLAND);
  check("8. THE PLANNER AN RTH AND A GO-TO ASK (planNogoRoute) ROUTES HER ROUND THE HEADLAND: a route, not a refusal - "
        + "ending at the goal, every leg clear at the buffer, west of the tip",
        () => !home.error && roundsTheTip(home.route, HEADLAND),
        () => (home.error ? "REFUSED: " + home.error : sayRoute(home.route, HEADLAND)));
}
{
  const WATER = "water shallower than 3.1 m";
  // (what the last search said of its ends, routing.js legPath's `tell.law`: `start` / `goal` - a point was passed over
  //  for that end because the leg to it does not keep the buffer's law; `startTaken` / `goalTaken` - a point was taken)
  const S = { start: true }, G = { goal: true }, B = { start: true, goal: true };
  const LINE = "no clear route to the target — the straight line crosses " + WATER + ", and no way round it was found";
  const NONE = "no clear route to the target — no way there was found";
  const OUT = " lies inside your 3.0 m buffer, and no leg out of that water was found that keeps the buffer";
  const IN = " lies inside your 4.5 m buffer, and no leg in to it was found that keeps the buffer";
  const BOTH = " both lie inside your 3.0 m buffer, and no leg out or in was found that keeps the buffer";
  check("9. A REFUSAL SAYS WHAT THE PLANNER KNOWS (noRouteSay): what the straight line crosses, and that no way round it "
        + "was found - never that every path crosses it; with nothing on the line to name, that no way was found; and, "
        + "where the buffer's law alone shut an end in, that too, after a semicolon: she, the target, or both - never of "
        + "an end a search took a point for. A plan's leg says it of the start and a waypoint, or of two waypoints "
        + "(shutInSay)",
        () => P.noRouteSay(WATER) === LINE && P.noRouteSay(null) === NONE
              && !/every path/.test(P.noRouteSay(WATER) + P.noRouteSay(null))
              && P.noRouteSay(WATER, S, 3) === LINE + "; she" + OUT
              && P.noRouteSay(null, G, 4.5) === NONE + "; the target" + IN
              && P.noRouteSay(WATER, B, 3) === LINE + "; she and the target" + BOTH
              && P.noRouteSay(WATER, { start: true, startTaken: true }, 3) === LINE
              && P.noRouteSay(WATER, { goal: true, goalTaken: true }, 3) === LINE
              && P.noRouteSay(WATER, { start: true, goal: true, goalTaken: true }, 3) === LINE + "; she" + OUT
              && P.noRouteSay(WATER, { start: true, startTaken: true, goal: true }, 4.5) === LINE + "; the target" + IN
              && P.noRouteSay(WATER, {}, 3) === LINE && P.noRouteSay(WATER, null, 3) === LINE
              && P.shutInSay(S, 3) === "she" + OUT && P.shutInSay(null, 3) === "" && P.shutInSay({}, 3) === ""
              && P.shutInSay(S, 3, "the start", "a waypoint") === "the start" + OUT
              && P.shutInSay(G, 4.5, "a waypoint", "a waypoint") === "a waypoint" + IN
              && P.shutInSay(B, 3, "the start", "a waypoint") === "the start and a waypoint" + BOTH
              && P.shutInSay(B, 3, "a waypoint", "a waypoint", "two waypoints") === "two waypoints" + BOTH
              && P.shutInSay(S, 3, "a waypoint", "a waypoint", "two waypoints") === "a waypoint" + OUT,
        () => JSON.stringify([P.noRouteSay(WATER), P.noRouteSay(null), P.noRouteSay(WATER, S, 3), P.noRouteSay(null, G, 4.5),
                              P.noRouteSay(WATER, B, 3), P.shutInSay(B, 3, "the start", "a waypoint")]));
  const shut = plan(BASIN);
  check("9b. ... and the planner's refusal is that sentence, naming what her straight line meets: out of the closed basin, land",
        () => shut.error === P.noRouteSay("land") && shut.reason && shut.reason.mode === "boxed" && shut.reason.info && shut.reason.info.kind === "land",
        () => JSON.stringify({ error: shut.error || null, mode: shut.reason && shut.reason.mode }));
}

// ── 10. THE RTH'S ADVICE ─────────────────────────────────────────────────────────────────────────────────────────────
{
  const LABEL = (H.match(/<label>([^<]*)<\/label><input[^>]*id="sp_buffer"/) || [])[1];
  const RTH = grab("doRTH");
  const NO_WAY = '"Go-To a point on the way home first, or reposition Home to clear water, or relax the nogo (' + LABEL + ' / enforce toggles)."';
  const IN_A_KEEP_OUT = '"Reposition Home to clear water, or relax the nogo (' + LABEL + ' / enforce toggles)."';
  const at = RTH.indexOf('plan.reason.mode==="boxed"'), tip = RTH.indexOf(NO_WAY), other = RTH.indexOf(IN_A_KEEP_OUT);
  check("10. THE RTH'S ADVICE WHERE NO WAY ROUND WAS FOUND (`boxed`) STARTS WITH A GO-TO TO A POINT ON THE WAY HOME, then "
        + "moving home, then the nogo - by the buffer control's own label; a home in a keep-out keeps the advice to move it",
        () => LABEL === "Buffer m" && at > 0 && tip > at && other > tip && tip - at < 120,
        () => JSON.stringify({ label: LABEL, boxedAt: at, tipAfter: tip - at, otherAfter: other - tip }));
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED of " + ran : "\nPASS (" + ran + " checks)");
process.exit(fails ? 1 : 0);
