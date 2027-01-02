// static/js/passage.js - HOW THE VESSEL GETS THERE: the Rule 9 lane and the keep-out router.
//
// RULE 9 AND THE ROUTER SHARE ONE MODULE ON PURPOSE. They are mutually recursive - the
// router asks for a keep-right lane, and building that lane asks the router for a path
// along it. That is a fact about the problem, not an accident of this code. It is also why
// `gateLegClear` belongs with them despite reading like a clearance test: it calls the
// router. The core keeps them together for the same reason, in ONE routing.js rather than
// WorldView's two files.
//
// WHAT RULE 9 MEANS HERE. In a narrow channel or fairway a power-driven vessel keeps to the
// starboard side of the fairway. The lane is derived GEOMETRICALLY - a quarter-width offset
// from the channel centerline - NOT from buoy color, so it holds in either IALA region and
// where the marks are sparse. `channelSpanKeepouts` then stops a SURVEY line from spanning
// the channel it should be running along.
//
// EVERY ROUTE IS CLEAR OF THE KEEP-OUT MODEL OR IT IS REFUSED. A leg with no clear detour is
// reported as unsafe, never quietly straightened - a route that merely looks plausible on
// the chart is the failure this module exists to prevent.
//
// ── THE ROUTING BODIES MOVED TO asv_core ON 2026-08-20 ────────────────────────────────
//
// Fourteen symbols now come from `./routing.js`. WorldView had every one of them, ported
// FROM this file, and they came back MEASURED: both sides handed THIS console's flat frame
// and the SAME keep-out model object, 0.000e+0 m across the board —
//
//     snapClearLL      0 of 300 (187 moved, 113 refused)
//     routeAround      0 of 6 legs; routeAroundSeg 0 of 6; 9 margin/maxDim overrides
//     legPath          0 of 6, through the whole escalation ladder
//     pruneStitch, smoothTrack                      0 of 3 each
//     buoyChannelLane / narrowChannelLane           0 of 4, flags agreeing
//     gateLegClear     0 of 3, with `abandoned` and `splices` agreeing
//     channelLaneRoute 0 of 4 end to end, `lane` and `partial` agreeing
//     channelSpanKeepouts / channelTurnKeepouts     0 of 2 each
//
// ⚠ AND THOSE ZEROS WERE TRUE BUT LUCKY, WHICH IS THE FINDING. A SHARED NAME IS NOT A
// SHARED QUANTITY: `distTo` is the FLAT model here and VINCENTY in WorldView — a steady
// 0.278 % apart, 4.4 m at 1600 m and 22.5 m at 8100 m, the widest margin the search uses —
// and `azTo` up to 0.120°. The shared bodies call BOTH: `legPath`'s escape ring filters and
// sorts candidates by `distTo`, `pruneStitch` folds a vertex past 150° of `azTo`, and
// `gateLegClear` exempts a block within 2·buf of an endpoint. Measured, that gap changes
// 92 of 20,000 keep/drop decisions, 3.0 % of best-first orderings, 11 of 20,000 fold tests
// and 9 of 20,000 endpoint exemptions. The fixture simply never landed near a threshold.
//
// So THE METRIC TRAVELS WITH THE FRAME. `planeFrame` carries this console's own `distTo`
// and `azTo` beside `toEN`/`fromEN`, the shared bodies call `frame.distTo`, and nothing
// here moves. Whether this router SHOULD keep measuring flat is a separate and open
// question - the flat model is 0.278 % short, and changing it would move real routes.
//
// ⚠ THE LANE PRODUCERS RETURN THEIR FLAGS NOW. `buoyChannelLane` and `narrowChannelLane`
// used to write `sea.laneUsed` / `sea.lanePartial` - a module-level scratch flag set by
// three producers for one consumer to read - where WorldView returns {path, used, partial}.
// The core takes the returned form, and `channelLaneRoute` below MIRRORS it back into
// `sea.*` so anything inspecting that state still sees the truth. The side-channel is gone
// from the producers; the fields are now a report, not a channel.
import { M_PER_DEG_LAT, azTo, distTo, llEN } from "./geodesy.js";
import { V, nogo, sea } from "./state.js";
import { blockedInfo, firstBlockAlong, legClear } from "./chart.js";
// Where a boat is asked to hold, and how much water it has there (the hold DISC).
import { HOLD_RADIUS_MIN_M, holdClearM, holdMarginM, snapCapM, snapClearRadial } from "./hold.js";
// The vessels NOT under way, laid round by a passage as a pier is (passageKo, 2026-10-07).
import { aisMooredKeepouts } from "./ais_keepout.js";
import { OPEN_WATER, openWaterLeg } from "./openwater.js";
import { CHANNEL_FIRST, approachEntry, cfCharted, channelFault, channelFirst, entryHead, inChannelM } from "./channelfirst.js";
import { LOCAL_TRACKS, localTrackPass } from "./localtracks.js";
// AIDS BY ROLE (2026-12-03): the special-purpose marks near her route, named on the Intent card.
import { SPECIAL_NEAR_M, specialNear } from "./aids.js";
// WATCH CIRCLES (2026-12-03): each floating buoy a circle of its charted depth, in a passage's model.
import { circleEnds, circleKo, circlesSaid } from "./watchcircles.js";
import { DEEP_BERTH_M, DEEP_MARGIN_M, FLOW_MIN_LEG_M, FLOW_WITH_DEG, armBuffer, armFlow, bbOf, blocked, clearanceM, deepSplit, flowBlockAlong, flowDirOk } from "./keepouts.js";
import { dSeg, inBB, pinp } from "./core_geometry.js";
// The shared routing layer. `legPath` is used below by planNogoRoute and routePlan; the
// rest pass straight through to this console's importers, which are untouched.
import { LANE_FRAC, SEG_LEN_M, buoyChannelLane, narrowChannelLane, smoothTrack,
         chartedChannelLane, markPassRoute, marksKept, markVerdicts, tallyMarks, chartedRide, chartWrongSaid, handVerdicts,
         gateLegClear, gateUnclear, channelSpanKeepouts, channelTurnKeepouts,
         routeAround, routeAroundSeg, pruneStitch, legPath,
         channelLaneRoute as coreChannelLaneRoute,
         stampSeg, dilateGrid, rasterKeepouts } from "./routing.js";
export { LANE_FRAC, SEG_LEN_M, buoyChannelLane, narrowChannelLane, smoothTrack,
         chartedChannelLane, markPassRoute, marksKept,
         gateLegClear, channelSpanKeepouts, channelTurnKeepouts,
         routeAround, routeAroundSeg, pruneStitch, legPath,
         stampSeg, dilateGrid, rasterKeepouts };

// The whole Rule 9 pipeline: marked lane, unmarked lane, smooth, the gate, the knot prune.
//
// TWO THINGS HAPPEN AT THIS SEAM AND NOTHING ELSE DOES.
//
// 1. `V.CHANNEL_REACH_M` becomes `opts.channelReachM`. Same number, same meaning, and the
//    same rule the core states: it is a MAXIMUM the confined-water search may reach to,
//    never a substitute for the tight default. Wiring it as a replacement once let a hull
//    whose value sat below its own `buf*30` have the search silently narrowed, and
//    stretches flipped between laned and unlaned with the water level.
//
// 2. The returned `lane` / `partial` are mirrored into `sea.laneUsed` / `sea.lanePartial`.
//    Those fields used to be how the producers TALKED to this function; now they are how
//    this function reports, so a readout or a suite that reads them is still right.
// `lane:false` runs the SMOOTH / GATE / PRUNE pipeline without the Rule 9 offset - what a
// survey or search PATTERN's own inter-leg hops want. See the core's own note: those three
// stages have nothing to do with Rule 9 and a pattern needs every one of them, so the lane
// is skipped rather than the call.
export function channelLaneRoute(pathLL, ref, ko, buf, opts){
  const r = coreChannelLaneRoute(pathLL, ref, ko, buf,
                                 {channelReachM: V.CHANNEL_REACH_M != null ? V.CHANNEL_REACH_M : 0,
                                  rockModel: V.REACH_ROCK === 'bottom' ? 'bottom' : 'land',
                                  natural: V.NATURAL_CHANNELS !== false,   // (routing.js buoyedReachLane: A NATURAL CHANNEL)
                                  ...(opts || {})});
  sea.laneUsed = r.lane;
  sea.lanePartial = r.partial;
  return r;
}

// Order the clipped survey segments so the ASV never gets a leg numbered straight
// through a keep-out. Boustrophedon Cellular Decomposition: a keep-out that splits
// a line puts the near/far parts in DIFFERENT coverage cells, so they are never
// numbered back-to-back; each cell is covered as a continuous serpentine (turn
// onto the adjacent line) and left for the next cell by a hop.
//
// THE RULES, AS MEASURED (tests/survey_order.js; the technical manual's 8.3 writes them up):
//   * A run's line index is round((across - the smallest across) / spacing), and
//     "across" is positive to starboard of `legHeading` - toward the pattern's third
//     click, seen from its start corner - so index 0 is the outermost line on the side
//     AWAY from that click. The survey STARTS in the cell holding index 0 (ties: the
//     smallest along-track start), on that run as it was handed in. That is line 1 at
//     the start corner only when the pattern fills toward the click; when it fills
//     away from it, the survey starts on the far side of the box.
//   * The NEXT cell is whichever has a run end nearest the previous exit - greedy, not
//     an optimal tour - and every cell is swept from its lowest index up, each run
//     entered at its end nearer the previous exit.
//   * A line index with no runs at all is skipped, so a struck line does not break a cell.
// `unsafe` lists the exit-to-entry hops `legSafe` refuses, and punchOut does NOT use it:
// its pair loop re-judges every consecutive pair itself and joins it with a generated
// turn, a straight hop, a routed detour or a red flag. (This comment used to say the
// crossings were flagged "rather than auto-routing around"; the pair loop routes them.)
// Returns {ordered:[[entry,exit]..] (traversal-oriented), unsafe:[[a,b]..]}.
export function regionOrder(segs, ref, legHeading, spacing, legSafe){
  if(segs.length <= 1) return {ordered: segs.map(s=>[s[0],s[1]]), unsafe: []};
  const rad = legHeading*Math.PI/180, su = Math.sin(rad), cu = Math.cos(rad);
  const along = p=>{ const q=llEN(p.lat,p.lon,ref); return q.e*su + q.n*cu; };       // along-track
  const cross = p=>{ const q=llEN(p.lat,p.lon,ref); return q.e*cu - q.n*su; };       // across-track
  const items = segs.map(s=>{ const a0=along(s[0]), a1=along(s[1]);
    return {p0:s[0], p1:s[1], amin:Math.min(a0,a1), amax:Math.max(a0,a1),
            cross:(cross(s[0])+cross(s[1]))/2}; });
  const minC = Math.min(...items.map(i=>i.cross)), sp = spacing>0.5 ? spacing : 1;
  items.forEach(i=> i.li = Math.round((i.cross-minC)/sp));   // survey-line index (across-track)
  const byLine = new Map();
  items.forEach(i=>{ if(!byLine.has(i.li)) byLine.set(i.li,[]); byLine.get(i.li).push(i); });
  const lines = [...byLine.keys()].sort((a,b)=>a-b);
  lines.forEach(li=> byLine.get(li).sort((a,b)=>a.amin-b.amin));

  // --- sweep decomposition: cells each hold <=1 interval per line -----------
  const cells = []; let open = [];
  for(const li of lines){
    const ivals = byLine.get(li);
    const cellIvals = open.map(()=>[]);            // ivals overlapping each open cell
    const ivalCells = ivals.map(()=>[]);           // open cells overlapping each ival
    open.forEach((c,ci)=> ivals.forEach((iv,ii)=>{
      if(Math.min(c.front.amax,iv.amax) > Math.max(c.front.amin,iv.amin)){
        cellIvals[ci].push(ii); ivalCells[ii].push(ci); } }));
    const used = new Array(open.length).fill(false), nextOpen = [];
    ivals.forEach((iv,ii)=>{
      const cs = ivalCells[ii];
      if(cs.length===1 && cellIvals[cs[0]].length===1){        // clean continue
        const c = open[cs[0]]; used[cs[0]]=true;
        c.items.push(iv); c.front = {amin:iv.amin, amax:iv.amax}; nextOpen.push(c);
      } else {                                                 // split / merge / new
        cs.forEach(ci=>{ if(!used[ci]){ used[ci]=true; cells.push(open[ci]); } });
        nextOpen.push({items:[iv], front:{amin:iv.amin, amax:iv.amax}});
      }
    });
    open.forEach((c,ci)=>{ if(!used[ci] && cellIvals[ci].length===0) cells.push(c); });
    open = nextOpen;
  }
  open.forEach(c=>cells.push(c));

  // --- sequence cells (greedy nearest), serpentine within, orient + validate -
  const cellList = cells.filter(c=>c.items.length);
  const ordered = [], unsafe = [];
  let exit = null;
  const remaining = cellList.slice();
  while(remaining.length){
    let idx = 0;
    if(exit === null){                             // start: lowest line, then along-track
      let best = Infinity;
      remaining.forEach((c,i)=>{ const k = Math.min(...c.items.map(v=>v.li))*1e6 +
        Math.min(...c.items.map(v=>v.amin)); if(k<best){ best=k; idx=i; } });
    } else {
      let best = Infinity;
      remaining.forEach((c,i)=>{ const d = Math.min(...c.items.map(v=>
        Math.min(distTo(exit,v.p0), distTo(exit,v.p1)))); if(d<best){ best=d; idx=i; } });
    }
    const cell = remaining.splice(idx,1)[0];
    cell.items.forEach(iv=>{                        // items are in ascending line order
      let entry = iv.p0, ex = iv.p1;
      if(exit!==null && distTo(exit,iv.p1) < distTo(exit,iv.p0)){ entry = iv.p1; ex = iv.p0; }
      if(exit!==null && !legSafe(exit, entry)) unsafe.push([exit, entry]);
      ordered.push([entry, ex]); exit = ex;
    });
  }
  return {ordered, unsafe};
}
// How the console read the buoyage on THE ROUTE PASSED IN - `lane` comes off that plan's
// own result, not off a flag describing whichever route was planned most recently.
//
// `how` (2026-10-03) SAYS WHICH KEEP-RIGHT IT WAS, because there are three now and they put
// her in different water: three quarters of the way across a channel the CHART draws; the
// lane off a pair of buoy lines or the banks of a narrow cut; and lateral marks left one by
// one on their proper hand. A plan that carries no `how` reads as it always did.
export function laneHow(how){
  const parts = [];
  // (WHAT PLACED THE CHART'S LANE, 2026-12-04, phase 4 of chart first, buoys by role: a Fairway or a Dredged Area, a
  //  recommended track, a range - `chartedBy`, routing.js channelLaneRoute. A plan that carries none: the charted channel.)
  if(how && how.charted){
    const by = how.chartedBy && how.chartedBy.length ? how.chartedBy : ["channel"];
    if(by.includes("channel")) parts.push("right of center in the charted channel");
    if(by.includes("track")) parts.push("right of the recommended track");
    if(by.includes("range")) parts.push("right of the range line");
    // (the chart's routing measures, 2026-12-04 - his calls: a two-way route and a deep-water route ridden like a
    //  fairway, in the starboard half of one wider than 800 m; a traffic lane on its starboard edge, with its flow)
    if(by.includes("route")) parts.push("right of center in the two-way route");
    if(by.includes("routeWide")) parts.push("in the starboard half of the two-way route");
    if(by.includes("deepwater")) parts.push("right of center in the deep-water route");
    if(by.includes("deepwaterWide")) parts.push("in the starboard half of the deep-water route");
    if(by.includes("tss")) parts.push("on the starboard edge of the traffic lane, with its flow");
  }
  // (the stretch of her route between single marks, where the chart draws no channel: routing.js buoyedReachLane)
  if(how && how.reach) parts.push("right of center in the buoyed channel");
  // (water with no mark and no charted channel that is a channel by its shape - a river, a passage between two banks:
  //  routing.js buoyedReachLane, A NATURAL CHANNEL, 2026-12-02)
  if(how && how.natural) parts.push("right of center in the natural channel");
  // (a local track she takes past a feature no lane can see the shape of: localtracks.js, 2026-12-03)
  if(how && how.tracks && how.tracks.length) parts.push("on the local track past " + how.tracks.join(", "));
  if(!how || how.pairs || how.narrow) parts.push("channel lane, centerline to port");
  const mk = how && how.marks;
  if(mk && mk.kept){
    const n = (k, hand) => k + " mark" + (k === 1 ? "" : "s") + " left to " + hand;
    parts.push([mk.stbd ? n(mk.stbd, "starboard") : "", mk.port ? n(mk.port, "port") : ""].filter(Boolean).join(", "));
  }
  return parts;
}
/** The offshore marks a plan kept her off the dangers of (routing.js offshoreDangerSide, 2026-10-12), and any it did not -
 *  said whether or not a lane was ridden, since an offshore mark is no Rule 9 claim: "" when there were none. */
export function offshoreNote(how){
  const mk = how && how.marks, kept = (mk && mk.offshore) || 0, wrong = (mk && mk.offshoreWrong) || 0;
  const close = (mk && mk.offshoreClose) || 0;
  // (a SAFE-WATER mark, 2026-12-03, aids.js: the middle of the passage, kept close to port where a channel is about it)
  const safe = (mk && mk.safe) || 0, safeWrong = (mk && mk.safeWrong) || 0;
  const sw = (k) => k + " safe-water mark" + (k === 1 ? "" : "s");
  const n = (k) => k + " offshore mark" + (k === 1 ? "" : "s");
  return [kept ? n(kept) + " kept between her and " + (kept === 1 ? "its danger" : "their dangers") : "",
          close ? (close === kept ? (close === 1 ? "inside its berth" : "all inside their berths")
                                  : close + " of them inside " + (close === 1 ? "its berth" : "their berths")) : "",
          wrong ? n(wrong) + " NOT kept between her and " + (wrong === 1 ? "its danger" : "their dangers") : "",
          safe ? sw(safe) + " kept to port" : "",
          safeWrong ? sw(safeWrong) + " NOT kept to port" : ""].filter(Boolean).join(" - ");
}
export function buoyageNote(lane, partial, how){
  // Go-To / RTH / Transit ride the CHANNEL LANE: offset to starboard of the buoy-pair
  // centerline, so the centerline stays to port and the starboard-hand marks to
  // starboard - either direction of travel.
  //
  // A PARTIAL LANE SAYS SO. The banner is the only thing telling the operator whether
  // the boat is keeping right, and "Keeping right: channel lane" over a route that rides one
  // channel's centerline dead on, or that lost the lane to a spliced detour, is worse
  // than no banner: it is a claim they would otherwise have checked.
  if(!lane) return "";
  // (... a mark the chart's lane governs, left on its wrong hand, counted with them: routing.js THE BUOY'S HAND IS THE FINAL
  //  CHECK, 2026-12-04 - `chartWrong`)
  const wrong = ((how && how.marks && how.marks.wrong) || 0) + ((how && how.chartWrong && how.chartWrong.length) || 0);
  // ⚠ A MARK ON THE WRONG HAND IS SAID AS THAT, not folded into "not laned": it is the one
  // thing here the operator can check against the chart at a glance, and the one a pilot
  // would ask about first.
  // (SAID AS WHAT SHE DOES, 2026-12-02, Andy: "Lets remove the specific phrasing of the 'Rule 9 Stay Right' and just try
  //  to identify channels marked on charts and natural channels wherein the ASV should stay to the right" - the banner
  //  said "Rule 9:" until then.)
  // (NOTHING TO SAY OF A LANE IS NO BANNER - the review, 2026-12-03: "Keeping right: " with nothing after it was what a
  //  lane with no kind left in it and no mark counted came to; keepStandoff no longer claims one. A mark on its wrong
  //  hand is said whatever else is, and so is a route that is PARTIAL with no kind of lane left (`gaps`: the chart's
  //  lane ridden short, a stretch the re-gate spliced, a second channel not kept): "no lane kept", where the words
  //  before the dash used to be missing. A lane that was dropped and left no gap says nothing - the second review,
  //  2026-12-03: this note said every route "not laned where it was to be" is said.)
  const parts = laneHow(how), gaps = partial && (!how || how.gaps);
  if(!parts.length && !wrong && !gaps) return "";
  return "Keeping right: " + (parts.length ? parts.join("; ") : "no lane kept")
       + (wrong ? " — " + wrong + " mark" + (wrong === 1 ? "" : "s") + " NOT left on the proper hand" : "")
       + (gaps ? " — PARTIAL: some of this route is not laned" : "");
}
// One entry point, applied to EVERY mode: lane off the buoys where a channel is marked,
// off the water's own edges where it isn't, then smooth + set the waypoint spacing.
//
// RETURNS {route, lane} - the fact that a lane was ridden comes back WITH the route it
// describes, rather than being left in a module flag for a banner to read later. The flag
// version had two faults, and neither was visible from the routing code:
//   * a REFUSED plan never reached this function, so the flag still held the PREVIOUS
//     plan's answer and any reader would have described the wrong route;
//   * routePlan calls this once PER LEG, and the reset at the top meant only the LAST leg
//     counted - a transit that rode a lane on leg 1 and open water on leg 3 reported none.
// A value returned with its subject cannot drift from it, and cannot be read by an
// operation that did not produce it.
// THE GATE: no route leaves the lane pipeline without passing the SAME legClear the
// obstacle search obeyed. Found at Erie (2026-08-06): legPath routed clear of every
// keep-out, then buoyChannelLane REPLACED that route with the buoy-gate centerline
// (offset to port) and smoothTrack rounded the bends - and where the charted channel
// hugs the waterfront, that lane geometry crossed the seawall's land polygon in three
// places. Nothing re-checked the substitution, so the banner said "routed around
// nogo zone(s)" about a route that no longer existed. The lane is a PREFERENCE; the
// nogo model is LAW. A failing stretch is re-routed by legPath and spliced, so the
// lane survives everywhere it is lawful; if the law cannot patch it, the pre-lane
// input ships instead (it was legPath-clear by construction) and `abandoned` tells
// the caller the Rule 9 banner would be a lie.
//
// Endpoint exemption, same as routeAround's A-rule: a block within 2*buf of the
// route's OWN start or goal is tolerated - a boat moored inside the buffer must
// still be led OUT, and the arrival can end at a dock.
// A spliced patch is legPath's own product and is NOT re-checked: the gate exists
// to catch the lane's inventions, not to out-lawyer the search - and re-checking a
// patch whose stretch-ends sit in-buffer would loop forever.
// THE JUNCTION IS A SEAM pruneStitch CANNOT SEE. A routed inter-line transit meets the
// survey line AT the line's own endpoint, and the line's heading is outside the route -
// so a via whose first point folds back against the line (a reversal knot AT the
// junction) has no interior corner for pruneStitch to drop, at this or any version.
// The survey generator shipped exactly that (session 20260810-131214, mission wpt 551:
// 176° in 4.5 m where a routed transit met a 22 m sliver line end - the boat orbits
// trying to capture it; reproduced at HEAD from the same log, buffer 5 / plan speed
// high). Only the caller that holds BOTH the via and the line endpoints can measure
// the junction; punchOut's transit loop calls these two there.
//
// A KNOT, as the log replay defines it: the course reverses (>KNOT_TURN_DEG of
// deflection) with less water than the hull can turn in (<KNOT_STEP_M on the shorter
// leg). Wider reversals are the documented straight-hop class - flyable as a wide
// swing, reported by the nNoTurn banner - so the thresholds are deliberately the knot
// detector's, NOT pruneStitch's 60°: a lane via lawfully leaves a line end steeply,
// and eating those points would trade Rule 9 discipline for no safety.
export const KNOT_TURN_DEG = 150, KNOT_STEP_M = 12;
export function junctionKnot(a, b, c){           // the b-vertex: arrive a->b, leave b->c
  const t = Math.abs(((azTo(b, c) - azTo(a, b) + 540) % 360) - 180);
  return t > KNOT_TURN_DEG && Math.min(distTo(a, b), distTo(b, c)) < KNOT_STEP_M;
}
// Prune a routed via's JUNCTION knots: while the seam at a line end folds (deflection
// past KNOT_TURN_DEG) within a VIA step shorter than KNOT_STEP_M, and the bridge to
// the next point connects CLEAR, the folding point goes - the same lawful-by-
// construction rule as pruneStitch, applied where it cannot reach. The drop keys on
// the via's OWN step, not junctionKnot's min-of-both-legs: a sliver LINE under
// KNOT_STEP_M would otherwise keep the knot test true whatever is dropped and drain a
// lawful via to nothing. An obstacle-forced fold keeps its points (the bridge
// refuses) and it is the CALLER's job to report it rather than ship it silently.
export function pruneJunctionKnots(lineIn, Ap, via, Bp, lineOut, ref, ko, buf){
  via = via.slice();
  const folds=(a,b,c)=>Math.abs(((azTo(b,c)-azTo(a,b)+540)%360)-180) > KNOT_TURN_DEG;
  while(via.length && folds(lineIn, Ap, via[0]) && distTo(Ap, via[0]) < KNOT_STEP_M &&
        legClear(Ap, via[1] || Bp, ref, ko, buf)) via.shift();
  while(via.length && folds(via[via.length-1], Bp, lineOut) && distTo(via[via.length-1], Bp) < KNOT_STEP_M &&
        legClear(via[via.length-2] || Ap, Bp, ref, ko, buf)) via.pop();
  return via;
}
// ============================================================================
// CHANNEL LANE (ported from the sibling console, 2026-07-31). COLREGS Rule 9 for
// every transit: ride a lane offset to STARBOARD of the channel CENTERLINE, half
// the local half-width out (= a quarter of the full width in from the edge), so the
// centerline stays to PORT. Color is never an input - it falls out, because IALA
// lateral marks sit on fixed sides. Direction of travel picks the side, so inbound
// and outbound ride opposite halves and opposing traffic passes port-to-port.
// Marked channels take the centerline from PAIRED buoy midpoints; unmarked but
// confined water takes it from the water's own edges. This REPLACED an earlier
// color-driven buoy-line rule that rode the wrong side of the buoys on the water
// twice, because it derived its offset from a fragile edge ray-march instead of
// from the centerline. That rule and its color helpers were deleted 2026-08-02.
// ============================================================================
// Smooth + densify a coarse waypoint list into a followable track. The channel
// centerline has only ONE point per buoy pair, so a bare boat->midpoints->target path
// dog-legs at each bend and is too sparse for the follower to track smoothly. Two
// steps: (1) linearly RESAMPLE onto ~STEP-spaced points that lie exactly on the input
// polyline (so straight runs stay dead on the centerline); (2) round the corners with a
// couple of light [0.25,0.5,0.25] smoothing passes - identity on a straight run, so it
// only rounds the bends, and it can only move a point INWARD (never bulging into the
// far bank). Endpoints are fixed; a smoothed point that would land in a keep-out is left
// un-smoothed. Net: many waypoints, on the centerline on the straights, gently rounded
// at the bends.
// THE END OF A COMMANDED ROUTE IS WHERE THE BOAT WILL HOLD, so a target is a HOLD POINT
// and not merely a destination (the command-time half of the Eastport work, 2026-09-03).
//
// A target inside the keep-out model is no longer a refusal. It is moved to the nearest
// clear water in ANY direction (hold.js: radial, with the whole hold DISC clear - the
// operator's buffer plus the hold radius the boat is allowed to wander), and `heldOff`
// says where the operator's point was and what it sits in, so the banner and the Intent
// card can say "holding N m off it". Refusing was the old answer, and it arrived at the
// one moment it was least useful - mid-mission, on the chained Return-to-Home to a HOME
// that had been set at a berth. Only when there is no clear water within the search cap
// does the refusal remain, and then it names the cap.
//
// `holdClear` is the radius of the clear disc around the hold point and travels to the
// vessel as `hold_clear_m`: inside it the boat may re-approach DIRECT (a chord of a clear
// disc is clear), beyond it the boat takes the way off and the console supplies a routed
// re-approach (reapproachIfSetOff in asv.html). `opts.holdR` is the hold radius the disc
// must cover; the page passes the mission's approach radius, floored at the sim's own 2 m.
/** ⚠⚠ NO MODEL BECAUSE THE READ FAILED IS NOT NO CHART (2026-10-18, A3 - Andy, at the Canaveral lock: "goto path planning
 *  is driving over land"). With no model the planners answer `degraded`, a straight line, and the command goes out
 *  "verify the plan manually" - right for a sea no chart covers, wrong for a chart NOAA did not serve: there the water is
 *  charted and the line may cross its land. `nogo.failed` (refreshNogo) is that case; the plan is refused in words and
 *  the page reads the chart again every NOGO_RETRY_MS. null when the model is merely absent for want of a chart. */
export function chartFailedRefusal(){
  if(nogo.ready || !nogo.failed) return null;
  return {error: "the chart here could not be read (" + (nogo.failed.why || "the read failed") + "), so nothing is routed - "
                 + "not even straight; the console is reading it again",
          reason: {mode: "chart_failed"}};
}
export function holdTarget(to, opts){
  if(!nogo.ready) return chartFailedRefusal() || {to:{lat:to.lat,lon:to.lon}, heldOff:null, holdClear:null, degraded:true};
  // `opts.ko` (2026-09-27): a model in place of the charted one - the page routes a way in round the
  // AIS contacts as well, and those live in the guard's model, never in nogo.ko. And a COMMAND's planned hold point
  // is asked in passageKo's (the chart's, and the vessels not under way in the plan's read): planNogoRoute's own, Set
  // Home's, and passageHoldTarget's - a drawn transit's last point and a passage section's end (2026-12-06).
  const ref=nogo.frame, ko=(opts && opts.ko) || nogo.ko, buf=nogo.buffer;
  // A FLY-THROUGH TARGET IS NOT A BERTH (2026-09-27, found on the first rehearsal with a test contact). The way in
  // to a survey's rejoin point ends at a waypoint the boat passes THROUGH at speed - the plan's own next leg
  // carries her on - so it needs the buffer, not a hold's margin and disc. Judged as a berth, the first point of
  // the line beyond a contact's ring (a standoff off it, 3 m) was "too tight to hold in" (the 6 m margin), moved
  // off the line, and the resume refused with "inside a keep-out" - the automatic way round at the minute would
  // have failed the same way. With `opts.flyThrough` the target stands where it is if it is clear at the buffer,
  // and is refused BY NAME if it is not; nothing is relocated. Go-To, RTH and the hold keep the berth test.
  if(opts && opts.flyThrough){
    const en0 = llEN(to.lat,to.lon,ref);
    const bi0 = blockedInfo(en0, ko, buf);
    if(bi0) return {error:"the target sits in "+bi0.kind, reason:{mode:"target", info:bi0, at:to}};
    return {to:{lat:to.lat,lon:to.lon}, heldOff:null, need:null, holdClear: discInChart(holdClearM(en0, ko, buf), to, buf)};
  }
  const holdR = Math.max(HOLD_RADIUS_MIN_M, (opts && opts.holdR) || 0);
  // THE MARGIN IS THE ENVIRONMENT'S. A hold point must hold the boat for as long as the
  // ladder is allowed to take deciding about it, at the set the boat is actually in - so the
  // caller passes the live set and the number falls out of it. No set (or no telemetry yet)
  // still gets the hull-scale floor; it never gets "not blocked" as an answer again.
  const setMs = Math.max(0, (opts && opts.setMs) || 0);
  const setDeg = (opts && opts.setDeg);
  // ⚠ MEASURED FROM THE EDGE OF HER DISC, NOT THE POINT (hold.js holdMarginM `holdR`, the review of 2026-11-30): the
  // guard judges her where she is, and a boat holding in a set sits at her radius - the DriX's 4 m against her 5 m
  // buffer parked her where the drift took the helm, an escape at her HIGH speed from her own hold point.
  // (`opts.marginAtPoint`: the margin from the POINT, as it was before - asked ONLY by the routed way back onto a station
  //  already held, and only once this one has found nothing (reapproachIfSetOff): there a refusal is not a command
  //  declined but a boat left drifting with the way off. The disc is still asked whole - snapClearRadial's buf + holdR.)
  const need = holdMarginM(setMs, opts && opts.marginAtPoint ? {} : {holdR});
  const sr = setDeg == null ? 0 : setDeg * Math.PI / 180;
  const setE = setMs * Math.sin(sr), setN = setMs * Math.cos(sr);
  let heldOff = null;
  const en = llEN(to.lat,to.lon,ref);
  const bi = blockedInfo(en, ko, buf);
  // ⚠⚠ ONE DEFINITION OF "THIS POINT CAN HOLD A BOAT", AND IT IS THE SNAP'S OWN. The gate
  // that stood here asked only for the working MARGIN (`holdClearM(en) < need`), while
  // snapClearRadial's acceptance also asks for the whole hold DISC - `buf + holdR`. Wherever
  // the hold radius exceeds the margin the two part company, and a point with room for the
  // BOAT but none for its WANDER was never offered to the search: the target was accepted
  // where it stood, `heldOff` came back null, and the vessel was handed a `hold_clear_m`
  // describing a disc it does not fit in. Measured 13 m off a pier face with a 20 m approach
  // radius: 8.0 m of clear water - which satisfies the margin - and 13 of the 36 points of
  // the commanded disc blocked.
  //
  // Asking ALWAYS costs one clearance test, and `moved: 0` is the snap's own way of saying
  // "the point as given was fine" - so a berth in open water is still left exactly where the
  // operator put it (tests/hold_point.js 6e and 8 hold that half).
  {
    // (`opts.capM` / `opts.accept`, 2026-11-20: the survey window's wait point is searched further than a hold's own
    //  cap, and only in water the chart was read over - hold.js snapClearRadial. Neither given: as it always was.)
    const cap = opts && Number.isFinite(opts.capM) && opts.capM > 0 ? opts.capM : snapCapM(buf);
    const sn = snapClearRadial(en, ko, buf, holdR, {need, setE, setN, capM: cap,
                               ...(opts && typeof opts.accept === "function" ? {accept: opts.accept} : {})});
    // ⚠ NAME THE CAUSE THE CODE ACTUALLY MEASURED. With the gate gone, a refusal can now
    // arrive at a target whose MARGIN is satisfied and whose hold DISC is not - and telling
    // that operator "under N m of clear water" would be asserting something the number in
    // front of them contradicts.
    if(!sn) return {error:(bi ? "the target sits in "+bi.kind
                            : holdClearM(en, ko, buf) < need
                              ? "the target has under "+need.toFixed(0)+" m of clear water"
                              : "the target has room for the boat but not for the "
                                +holdR.toFixed(0)+" m it may wander while holding")
                          // (a cap that is not a number - a buffer that is not one - is not quoted: "nowhere
                          //  within NaN m" said nothing; the review of 2026-11-29)
                          +(Number.isFinite(cap) ? " and nowhere within "+cap.toFixed(0)+" m of it holds a boat clear" : ""),
                    reason:{mode:"target", info:bi, at:to}};
    if(sn.moved > 0){
      const nt = ref.fromEN(sn.e, sn.n);
      // WHY it moved, in the words the operator needs: "it is IN the pier" and "it is not IN
      // the pier but there is no room to sit there" are different sentences.
      heldOff = {from:{lat:to.lat,lon:to.lon}, m:sn.moved, need,
                 kind: bi ? bi.kind
                     : holdClearM(en, ko, buf) < need ? "water too tight to hold in"
                     : "no room for the hold radius",
                 tight: !bi};
      to = {lat:nt.lat, lon:nt.lon};
    }
  }
  return {to:{lat:to.lat,lon:to.lon}, heldOff, need,
          holdClear: discInChart(holdClearM(llEN(to.lat,to.lon,ref), ko, buf), to, buf)};
}
// ⚠ THE HOLD DISC STAYS INSIDE THE WATER THE CHART WAS READ OVER TOO (2026-10-03, found by the review). `holdClearM`
// measures out to 500 m, and past the box edge the model is empty, so a target 300 m inside the box (ensureNogoCovers'
// pad) with a breakwater 350 m off, outside the extract, shipped a 497 m disc - inside which the vessel drives a
// STRAIGHT chord back - where the true clear water was 347 m. Capped at the point's distance to the box edge, less the
// buffer, so the disc and the boat in it lie wholly in read water. Every disc after this one is capped by it: the
// contacts' (holdClearWithContacts) take the smaller, and the re-certification never grows past the disc the hold began with.
function discInChart(m, ll, buf){
  if(m == null || !nogo.bbox) return m;
  return Math.max(0, Math.min(m, insideBoxM(ll, nogo.bbox) - (buf || 0)));
}
// ⚠⚠ A ROUTE RUNS ONLY OVER WATER THE CHART WAS READ OVER (2026-10-03, found on the live check of the ENC-first
// Rule 9 lane). The keep-out model holds the features of ONE box - `nogo.bbox`, the extract's own - and OUTSIDE it the
// model holds NOTHING, which every test here reads as clear water rather than as unknown. A command reads the chart
// over a box round the boat and the target, padded 300 m and joined to the operating area (ensureNogoCovers); the
// router's search reaches 900 m to 8 km past the straight line between them. So a route could leave the box and be
// certified clear over water nobody read: a fresh console's Go-To from New Castle up the Piscataqua ran 429 m past the
// box's north edge, and replayed on his full chart 21 of its 402 legs were not clear - 10 over land, 7 over water
// shallower than the floor, 4 through charted hazards. His own
// console flew the same Go-To clear only because an earlier command had already widened its box past them.
//
// So the planners REFUSE such a route rather than return it: planNogoRoute as an error, mode "uncharted"; routePlan as
// `uncharted` beside the route, which its two callers (the page's doTransit and doUpload) refuse on. The page then
// reads the chart over the route it was refused and plans again (planInsideChart in asv.html). A planner given no box
// - the suites' own worlds - is not asked: it has nothing to judge the route against.
//
// CHART_EDGE_M IS HOW FAR INSIDE THE BOX EDGE THE ROUTE MUST STAY. The extract holds every feature that reaches into
// the box, so a route point this far inside is judged against everything within this distance of it - well past the
// guard's standoff (19.5 m at 1.75 kn of set) and the leg's own buffer, with room for the boat to be off her track.
// A box is convex, so a route whose every point is inside it has every leg inside it too.
export const CHART_EDGE_M = 100;
/**
 * Where `pts` (a route, its start first) runs past the water the chart was read over: null when every point stands
 * at least `edgeM` inside `box`, else {at, outM, edgeM, pts} - where it LEAVES the box (its first point beyond it), or,
 * when it never does, its first point inside the margin; the farthest any point stands BEYOND the box itself (0 when
 * the route only reaches into the margin); the margin; and every point of the route: the water a wider read must
 * cover. Meters by the same flat degree ensureNogoCovers pads its box with.
 */
/** How far `p` stands inside `box`, in meters to its nearest edge (negative outside). */
export function insideBoxM(p, box){
  const k = M_PER_DEG_LAT * Math.cos(p.lat * Math.PI / 180);
  return Math.min((p.lat - box.S) * M_PER_DEG_LAT, (box.N - p.lat) * M_PER_DEG_LAT,
                  (p.lon - box.W) * k, (box.E - p.lon) * k);
}
// ⚠⚠ AND INSIDE THE BOX, ONLY OVER WATER A CHART COVERS (2026-10-11, the layered chart - asv_console.py
// fetch_enc_layered). The extract now says which squares of its box NO chart covers at any scale, or whose chart could
// not be read (`unread`: [{W, S, E, N, failed}], nogo.unread). The model holds nothing there either, so a route that
// passes through one - or within `edgeM` of one, for the same reason as the box's margin - is refused like a route
// past the box: `where: "unread"`, `failed` when it is a read that failed rather than no chart. Reading the chart
// wider cannot help (the page's planInsideChart refuses at once). Every leg is SAMPLED, at most edgeM / 2 apart: a
// square is not convex to a route the way the box is - unless `opts.points`, which judges the points alone (a
// command's own points, before any route exists: the straight line between them is not the route).
// ⚠⚠ ONLY HER OWN FIRST `edgeM` IS LET BE - NOT THE SQUARE SHE IS IN (Andy, 2026-10-18, A2: "Excuse only her own short
// way out, not the whole unread square"). Until then every square within `edgeM` of the route's first point was let be,
// so as not to strand a boat that had drifted into unread water - and a square is a whole tile of the chart, 25 km a
// side: spawned in the unread tile round the Canaveral lock, the Go-To ran 6.6 km through it, over 856 m of land the
// model never had. Now every square counts, and the route's points within `edgeM` of where she is are not judged: her
// short way out of where she stands. A boat in unread water is refused onward until the chart there is read.
// `opts.all` (2026-11-20, the survey window's wait point) judges EVERY point, the first too: a place to hold her for
// hours is not her way out of anywhere, and a list of ONE point is its own first - excused whole, so a search asking
// point by point was never refused a square (tests/survey_wait.js 5).
export function beyondChart(pts, box, edgeM = CHART_EDGE_M, unread = null, opts = {}){
  if(!box || !pts || !pts.length) return null;
  let near = null, out = null, outM = 0;
  for(const p of pts){
    const inside = insideBoxM(p, box);
    if(!(inside >= edgeM)){
      if(!near) near = {lat: p.lat, lon: p.lon};
      if(!out && inside < 0) out = {lat: p.lat, lon: p.lon};
      if(-inside > outM) outM = -inside;
    }
  }
  if(near) return {at: out || near, outM, edgeM, pts: pts.map(p => ({lat: p.lat, lon: p.lon}))};
  const hit = unreadAlong(pts, unread, edgeM, opts);
  return hit ? {at: hit.at, outM: hit.inM, edgeM, pts: pts.map(p => ({lat: p.lat, lon: p.lon})), where: "unread", failed: hit.failed}
             : null;
}
/** Where `pts` (legs sampled at most edgeM / 2 apart, or the points alone with `opts.points`) stands in, or within
 *  `edgeM` of, an unread square - its points within `edgeM` of its first point aside: {at (its first point INSIDE a
 *  square, else its first within the margin), inM (the farthest any point stands inside one, 0 when it only reaches
 *  the margin), failed} - or null. */
export function unreadAlong(pts, unread, edgeM = CHART_EDGE_M, opts = {}){
  if(!unread || !unread.length || !pts || !pts.length) return null;
  let W = Infinity, S = Infinity, E = -Infinity, N = -Infinity;
  for(const p of pts){ W = Math.min(W, p.lon); E = Math.max(E, p.lon); S = Math.min(S, p.lat); N = Math.max(N, p.lat); }
  const padLat = edgeM / M_PER_DEG_LAT, padLon = edgeM / (M_PER_DEG_LAT * Math.cos((S + N) / 2 * Math.PI / 180));
  const near = unread.filter(r => r.W <= E + padLon && r.E >= W - padLon && r.S <= N + padLat && r.N >= S - padLat);
  if(!near.length) return null;
  let first = null, firstIn = null, inM = 0;
  const p0 = pts[0], k0 = M_PER_DEG_LAT * Math.cos(p0.lat * Math.PI / 180);
  const herWayOut = (p) => Math.hypot((p.lat - p0.lat) * M_PER_DEG_LAT, (p.lon - p0.lon) * k0) <= edgeM;
  const judge = (p) => {
    if(!opts.all && herWayOut(p)) return;               // her own first edgeM, wherever she stands (A2)
    for(const r of near){
      const d = insideBoxM(p, r);                       // >0 inside the square, <0 outside: its depth, or distance, in m
      if(!(d > -edgeM)) continue;
      const h = {at: {lat: p.lat, lon: p.lon}, failed: !!r.failed};
      if(!first) first = h;
      if(d > 0){ if(!firstIn) firstIn = h; if(d > inM) inM = d; }
    }
  };
  const step = edgeM / 2;
  for(let i = 0; i < pts.length; i++){
    const a = pts[i];
    judge(a);
    const b = pts[i + 1]; if(!b || opts.points) continue;
    const k = M_PER_DEG_LAT * Math.cos(a.lat * Math.PI / 180);
    const L = Math.hypot((b.lat - a.lat) * M_PER_DEG_LAT, (b.lon - a.lon) * k);
    const n = Math.ceil(L / step);
    for(let j = 1; j < n; j++) judge({lat: a.lat + (b.lat - a.lat) * j / n, lon: a.lon + (b.lon - a.lon) * j / n});
  }
  const h = firstIn || first;
  return h ? {at: h.at, inM, failed: h.failed} : null;
}
/** What `beyondChart` found, in words; `fmt` formats meters (the page passes its own km / NM-aware fmtDist). `u.subject`
 *  names something other than a route ("the target" - a command refused before any route was planned). */
export function beyondChartSay(u, fmt){
  const f = fmt || (m => Math.round(m) + " m");
  if(u.where === "unread"){
    const water = u.failed ? "water whose chart could not be read" : "water no chart covers";
    return u.outM > 0 ? (u.subject ? u.subject + " lies in " : "the route runs through ") + water
                      : (u.subject ? u.subject + " lies " : "the route runs ") + "within " + f(u.edgeM) + " of " + water;
  }
  const said = u.subject ? u.subject + " lies " : "the route runs ";
  return u.outM > 0 ? said + f(u.outM) + " beyond the water the chart was read over"
                    : said + "within " + f(u.edgeM) + " of the edge of the water the chart was read over";
}
/**
 * THE MODEL A PASSAGE IS LAID IN: the chart's, and the vessels NOT under way in the chart box (Andy, 2026-10-07 -
 * ais_keepout.js aisMooredKeepouts). `nogo.ais` is the page's read of the AIS proxy taken for the plan
 * ({vessels, polledAt}); absent, stale, or with no vessel stopped in the box, the chart's own model, the same
 * object - so nothing that plans without a read changes. Folded into a COPY: `nogo.ko` itself stays the chart's,
 * because the punch, the readouts and the guard's own AIS layer are built from it (the guard models every contact
 * itself, moving or not, and would hold her twice). `moored` names what was added.
 * `a` (2026-12-06) is the read to lay round where it is not the plan's own in `nogo.ais`: Set Home's test (asv.html
 * doSetHome) asks the vessels round the chosen point, and neither uses nor disturbs the read a plan is holding. Handed
 * null it is no read at all - the chart's own model - whatever `nogo.ais` holds.
 * A read handed to a route search (asv.html planOffThread, 2026-12-06) carries `askedAt`, when the search was asked, and
 * is judged as of then: not by the clock when the route worker's queue, or the page's own fallback, gets to it.
 */
export function passageKo(base = nogo.ko, now = Date.now(), a = nogo.ais){
  if(!base || !a || !nogo.frame) return base;
  // each with her CLEAR WATER (ais_keepout.js AIS_MARGIN_FRAC, 2026-10-17) - kept even round a plan that starts inside it:
  // the router lays her out of it the short way (measured: from 40 m off a 132 m ship's side, 101 m off within 81 m of
  // track), where waiving it ran her along that side at 36-40 m - the very closeness he asked to end
  const r = aisMooredKeepouts(a.vessels, nogo.frame, {now: a.askedAt || now, polledAt: a.polledAt, bbox: nogo.bbox});
  return r.polys.length ? {...base, polys: (base.polys || []).concat(r.polys), moored: r.polys} : base;
}
/**
 * WHAT passageKo COULD NOT LAY ROUND, SAID (2026-12-06): a read of the vessels past AIS_KO_STALE_S lays round none of
 * them - the chart's model alone, as with no read - and its stale flag went no further, so the plan was said as one in a
 * quiet sea. This is aisMooredKeepouts' own note of it ("the AIS read is 52 s old"), by its own rule, at `now` - the
 * moment passageKo built the plan's model - or null: a read in time, or none at all (no AIS feed, or a read that failed:
 * said as before, nothing). The plan carries it as `aisStale` (planNogoRoute, routePlan) and the page's mooredNote says
 * it; what is planned is not changed. (tests/ais_keepout.js M12, tests/command_result.js 58c)
 * A read sent with a route search is judged as of its `askedAt`, as passageKo judges it: otherwise a search the worker
 * reached late laid the vessels round and said they were not (tests/route_worker.js 5b, 5c).
 */
export function passageAisStale(now = Date.now(), a = nogo.ais){
  if(!a || !nogo.frame) return null;
  const r = aisMooredKeepouts([], nogo.frame, {now: a.askedAt || now, polledAt: a.polledAt});
  return r.stale ? r.note : null;
}
/**
 * WHERE SHE WILL HOLD AT THE END OF A ROUTE, TESTED IN THE MODEL THAT ROUTE IS LAID IN (2026-12-06; Andy: "Yes fix
 * both"): passageKo's - the chart's, and the vessels not under way in the plan's read - as planNogoRoute tests its own.
 * routePlan lays a transit's and a section's legs round those vessels, but their ends - a drawn transit's last point and a
 * passage section's end (route_job.js holdRoute, and the page's own closures in doTransit and sailSend) - were tested in
 * the chart's model alone: a section could
 * end inside the clear water kept round a ship moored at the HOME it returns to, where a boxed return holds her off it.
 * `opts.ko`, where a caller hands a model of its own, is tested as it is; with no read, or none stopped in the box, this is
 * holdTarget's own answer. (tests/ais_keepout.js M11, tests/route_worker.js 3c, tests/measure_tool.js 15b7f)
 */
export function passageHoldTarget(to, opts){
  const ko = (opts && opts.ko) || passageKo(nogo.ko);
  return holdTarget(to, ko === nogo.ko ? opts : {...(opts || {}), ko});
}
/**
 * A HOLD POINT NOTHING TESTED AGAINST THE VESSELS NOT UNDER WAY, ASKED IN A MODEL WITH THEM IN IT (2026-12-06, the
 * hand-over's P7): an Upload split's own end, where she loiters until Continue (asv.html doUpload - `koV` passageKo's,
 * in the Upload's own read), and the end of a held Go-To / RTH / transit as it is resumed (resumeHeldLeg - the guard's
 * live feed laid in as the punch lays it). Only what the VESSELS change is answered: null - the caller goes on as it
 * did - with no chart, no vessel in `koV`, a point the chart itself refuses (the chart's to say, where it always was),
 * or the vessels changing nothing; else holdTarget's answer in `koV` (held off them, or refused), with `vessel` the
 * kind of the one nearest the point. `opts.ko` is not read: `koV` is the model.
 * (tests/ais_keepout.js M13; tests/pause_resume.js 1t8-1t10; tests/ais_avoid.js 23g2)
 */
export function mooredHoldTarget(to, opts, koV){
  if(!nogo.ready || !nogo.ko || !nogo.frame || !to || !koV || koV === nogo.ko || !(koV.moored && koV.moored.length)) return null;
  const o = {...(opts || {})}; delete o.ko;
  const chart = holdTarget(to, o);
  if(!chart || chart.error || chart.degraded) return null;
  const v = holdTarget(to, {...o, ko: koV});
  if(!v || v.degraded || (!v.error && distTo(v.to, chart.to) < 0.5)) return null;
  const en = llEN(to.lat, to.lon, nogo.frame);
  let vessel = null, best = Infinity;
  for(const q of koV.moored){
    const m = clearanceM(en, {polys: [q], lines: [], points: []}, 5000);
    if(m < best){ best = m; vessel = q.kind || null; }
  }
  return {...v, vessel: vessel || "a vessel not under way"};
}
/** The vessels not under way that a route passes within this of, in meters: the ones its banner names (a chart box
 *  can hold dozens at their berths, and naming every one would say nothing about this route). */
export const MOORED_SAY_M = 250;
/** The kinds of the vessels in `moored` that the route `routeLL` passes within MOORED_SAY_M of, sampled every 25 m. */
export function mooredPassed(routeLL, ref, moored){
  if(!moored || !moored.length || !routeLL || routeLL.length < 2) return [];
  const pts = [];
  for(let i = 1; i < routeLL.length; i++){
    const a = ref.toEN(routeLL[i - 1]), b = ref.toEN(routeLL[i]);
    const n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n) / 25));
    for(let k = 0; k <= n; k++) pts.push({e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n});
  }
  return moored.filter((q) => pts.some((p) => clearanceM(p, {polys: [q], lines: [], points: []}, MOORED_SAY_M + 1) <= MOORED_SAY_M))
               .map((q) => q.kind);
}

// ── DEEP WATER FIRST (Andy, 2026-10-12) ──────────────────────────────────────────────────────────────────────────────
// His Go-To past Thacher Island ran over the 5.4-9.1 m patch off Oak Rock, legal at her 4.0 m floor: "good safe practice
// would have put it between the buoys and especially not over the shallow spot. There should be an awareness that
// although the ENC is an excellent source of data it can be inaccurate in some instances." His choice, asked: plan first
// keeping 2 m over the floor and 50 m off charted rocks and shoal soundings (keepouts.js deepKeepouts, the MARGIN LAYER
// the page builds beside the model as `ko.margin`); today's floor and buffer only on stretches where there is no other
// way; and say so on the plan.
//
// HOW, ONE PASSAGE LEG AT A TIME (deepFirst). The floor's search runs first, as it always did - it is what says whether
// she can get there at all, and its refusal stands. Its route is then walked: each stretch of it in margin water
// (DEEP_JOIN_M apart is one stretch) is searched round on the layer, from DEEP_ANCHOR_M before it to DEEP_ANCHOR_M after,
// and a deeper way no longer than DEEP_DETOUR times the way it replaces (or DEEP_DETOUR_MIN_M longer, whichever is more)
// is spliced in. A stretch with none is RELEASED - the layer is lifted within DEEP_RELEASE_M of the route's own stretch -
// and kept at today's floor and buffer. Where she starts or holds in margin water, the water about her out to the
// nearest deeper water is released first, so the route leaves it the short way. What the stages after the search then
// plan on is the model with the layer ARMED and those releases in it: the lane, the marks, the smoothing and the gate
// take her nowhere into margin water the search did not have to. The hold point stays on the floor's model.
// A maneuver (the way round a contact, back onto a line or onto station) is not a passage, and is laid as it always was.
export const DEEP_JOIN_M = 200;
export const DEEP_ANCHOR_M = 300;
export const DEEP_DETOUR = 1.5;
export const DEEP_DETOUR_MIN_M = 1000;
export const DEEP_RELEASE_M = 150;
/** What every deeper way round one leg's stretches may take, in all; a stretch not searched by then is released. */
export const DEEP_BUDGET_MS = 6000;
/** The deeper way's search grids at a cell this share of her clearance (routing.js routeAround, `cellDivOv`), not the
 *  half every other search takes. ⚠ IN A SET THE STANDOFF GROWS, AND A RIVER'S CHANNEL DOES NOT (2026-11-23, Andy: "Do
 *  (a)"): at an 18 m transit standoff (1.5 kn of set) the 76 m channel at Pine Bluff leaves 40 m, a 9 m cell made one to
 *  three free cells of it, and where it ran diagonal to the grid they did not join - no deeper way, every stretch
 *  released, and the legs ran as before the channel was the river's deep water, up to 112 m outside it. At a quarter,
 *  18 and 20 m (1.7 kn) keep her in it; from 23 m (2 kn) no cell tried did. Under about 8 m of clearance (calm water)
 *  the region's own size sets the cell, as before. */
export const DEEP_CELL_DIV = 4;
/** She starts or holds in margin water: the nearest deeper water is looked for this far out. */
export const DEEP_REACH_M = 3000;
/** A mark within this of a stretch holds it to the floor's route where the deeper way left the mark wrong (deepLanePass). */
export const DEEP_MARK_M = 400;
/** ... and the piece of route either side of a stretch the marks stage judges a deeper way near a mark on (deepFirst). */
export const DEEP_MARK_CTX_M = 1500;
/** ⚠ IN A SET, THE RIVER'S SHALLOWS AT THE BUFFER (keepouts.js deepSoftAt; Andy, 2026-11-24: "fix (b) for 2 kn and up"):
 *  a stretch with no deeper way at a standoff over the buffer is searched again with the river's own margin water kept at
 *  her buffer within this of the stretch - the SOFTENED region; where that finds the way, the whole leg is softened for
 *  the stages after the search (deepFirst). Wide enough to hold the channel from a floor route up to 126 m outside it
 *  (Pine Bluff at 2 kn of set). ⚠ AT ANY STANDOFF OVER THE BUFFER, NOT ONLY FROM 2 KN: it is asked only where the stretch
 *  would otherwise be released - run as the floor's route ran it, through the river's 0-2.74 m water - and the guard
 *  holds no keep-out there, so her buffer off that water in the channel is the safer of the two at any set. At Pine
 *  Bluff's 76 m nothing below 2 kn is asked (18 and 20 m find the way); a channel narrower is (tests/deep_first.js 36c). */
export const DEEP_SOFT_M = 250;

/** `ko` with its margin layer ARMED at `margin` - each berth less the margin the plan keeps, so the berth is the
 *  distance kept - outside the regions in `release`, and with the river's own margin water at their buffer in the
 *  regions in `soft` (keepouts.js deepSoftAt), each of which the caller may go on filling. Null when it has no layer. */
export function armDeep(ko, margin, release = [], soft = []){
  const lay = ko && ko.margin;
  if(!lay) return null;
  // (the berths at each margin kept, so keepouts.js files them in its grid once per margin, not once per plan)
  let at = ARMED.get(lay);
  if(!at) ARMED.set(lay, at = new Map());
  let points = at.get(margin);
  if(!points) at.set(margin, points = lay.points.map((q) => q.berth ? {...q, r: Math.max(q.r || 0, q.berth - margin)} : q));
  return {...ko, deep: {polys: lay.polys, lines: lay.lines || [], points, release, soft}};
}
const ARMED = new WeakMap();
/** Samples of the polyline `en` (frame meters) every `step`: {e, n, s (meters along it), seg (the vertex it runs to)}. */
function sampleEN(en, step){
  const S = [];
  let cum = 0;
  for(let i = 1; i < en.length; i++){
    const a = en[i - 1], b = en[i], L = Math.hypot(b.e - a.e, b.n - a.n), n = Math.max(1, Math.ceil(L / step));
    for(let k = i === 1 ? 0 : 1; k <= n; k++) S.push({e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n, s: cum + L * k / n, seg: i});
    cum += L;
  }
  return S;
}
function lenLL(ref, pts){
  let L = 0;
  for(let i = 1; i < pts.length; i++){ const a = ref.toEN(pts[i - 1]), b = ref.toEN(pts[i]); L += Math.hypot(b.e - a.e, b.n - a.n); }
  return L;
}
/** The runs of `routeLL` (her position first) in the margin layer of `ko` - the layer alone, nothing released - at
 *  `margin`, sampled as legClear samples, DEEP_JOIN_M apart one run: [{m (meters in it), at (LL, its middle),
 *  end: 'start' | 'end' | null (from her position, to the end), pts (LL: its own line along the route - where it begins,
 *  her route's vertices within it, where it ends - which the chart draws), v1 (the index in `routeLL` of the vertex its
 *  last sample runs to), channel (true: a river's channel, below)}]. [] where the model has no layer. A river's channel
 *  under the margin (the layer's `sayOnly`, keepouts.js riverChannelArea) is margin water here as any other - deep water
 *  first never takes her out of it, and the plan still says she has less than the margin over her floor in it - but a
 *  run of its own, `channel`, never joined to the margin water beside it: joined, a Go-To from a berth in the river's
 *  0-2.74 m water up 8 km of its channel was one stretch, said "where she starts", as if she left it the short way.
 *  ⚠ BY WHERE SHE IS, AND EACH KIND JOINED ACROSS THE OTHER (the review of the river's channel first): a sample INSIDE
 *  the channel is the channel's, unless a margin item that is not the river's own water (a rock, a shoal sounding, an
 *  area of another chart) is within `margin` of it - judged by clearance alone, the channel's edges at a 19.5 m standoff
 *  left it 37 m of its 76, and a route on its starboard side flickered between the two. And a run of either kind joins
 *  its own kind's samples DEEP_JOIN_M apart across the other's, as deep water first joins its stretches (it does not see
 *  the channel at all): split at each crossing, a route dipping into the band beside the channel every 150 m was 22
 *  stretches, and the dips far from the middle of the one stretch deep water first released lost its reason. Each
 *  sample's meters are counted once, in its own kind; where the layer has no channel this is the single list it was.
 *  ⚠ `soft`: THE LEG'S SOFTENED REGIONS, AS IT WAS PLANNED (deepFirst's `ko.deep.soft`): where the river's shallows kept
 *  her buffer, not the standoff, she is in them only within her buffer of them. Read at the standoff, the lane 7 m off the
 *  0-2.74 m water at a 23 m standoff on a 0.5 m floor was said "with no deeper way" and drawn orange the length of the
 *  river (the review of the river's shallows at the buffer, 2026-11-24). */
export function marginRuns(routeLL, ref, ko, margin, soft = []){
  const k = armDeep(ko, margin, [], soft || []);
  if(!k || !routeLL || routeLL.length < 2) return [];
  const L = k.deep, S = sampleEN(routeLL.map((q) => ref.toEN(q)), Math.max(2, margin / 2));
  const lay = L.soft.length ? {polys: [], lines: [], points: [], deep: L} : L;   // (blocked reads `deep`'s softened regions)
  const say = ko.margin.sayOnly && ko.margin.sayOnly.length ? {polys: ko.margin.sayOnly, lines: [], points: []} : null;
  // (not the river's own water; the list kept with the layer's, so keepouts.js files it in its grid once)
  let op = say ? NOT_RIVER.get(L.polys) : null;
  if(say && !op) NOT_RIVER.set(L.polys, op = L.polys.filter((q) => !q.river));
  const other = say ? {polys: op, lines: L.lines, points: L.points} : null;
  const runs = [], open = {};   // open[kind]: the last run of that kind
  for(let i = 0; i < S.length; i++){
    let ch = false, inL;
    if(say && blocked(S[i], say, 0)){ ch = !blocked(S[i], other, margin); inL = !ch; }   // (`other` is L's: near it is in L)
    else { inL = blocked(S[i], lay, margin); ch = !inL && !!say && blocked(S[i], say, margin); }
    if(!ch && !inL) continue;
    const r = open[ch], ds = i ? S[i].s - S[i - 1].s : 0;
    if(r && S[i].s - S[r.i1].s <= DEEP_JOIN_M){ r.i1 = i; r.m += ds; } else runs.push(open[ch] = {i0: i, i1: i, m: ds, ch});
  }
  return runs.map((r) => {
    const mid = S[(r.i0 + r.i1) >> 1], a = S[r.i0], b = S[r.i1];
    const pts = [ref.fromEN(a.e, a.n)];
    for(let v = a.seg; v < b.seg; v++) pts.push({lat: routeLL[v].lat, lon: routeLL[v].lon});
    pts.push(ref.fromEN(b.e, b.n));
    return {m: r.m, at: ref.fromEN(mid.e, mid.n), end: r.i0 === 0 ? "start" : r.i1 === S.length - 1 ? "end" : null,
            pts, v1: b.seg, ...(r.ch ? {channel: true} : {})};
  });
}
const NOT_RIVER = new WeakMap();
/** How far from `c` (frame meters) the nearest water clear of both `ko` and the margin layer `layer` at `margin` lies,
 *  looked for on rings out to DEEP_REACH_M - every 10 m to 200 m, then 15 % further each ring; null where none is. */
function deeperWithin(c, ko, layer, margin){
  for(let d = 10; d <= DEEP_REACH_M; d = d < 200 ? d + 10 : Math.round(d * 1.15)){
    const n = Math.max(12, Math.ceil(2 * Math.PI * d / 25));
    for(let k = 0; k < n; k++){
      const a = 2 * Math.PI * k / n, q = {e: c.e + d * Math.sin(a), n: c.n + d * Math.cos(a)};
      if(!blocked(q, layer, margin) && !blocked(q, ko, margin)) return d;
    }
  }
  return null;
}
/**
 * DEEP WATER FIRST on one passage leg the floor's search found (`path`, her position first, LL; `margin` the clearance
 * it was found at). Null where the model has no margin layer; else {path, ko, released, repaired, repairedAt, marginM}:
 *   path        the route with a deeper way spliced in round each stretch of margin water that has one;
 *   ko          `ko` with the layer armed and released where no deeper way was taken - what the stages after the
 *               search plan on;
 *   released    each stretch kept at today's floor and buffer, as the floor's route ran it: {m, at, end, why} - `why`
 *               "none" (no deeper way within the cap), "mark" (a mark held it: `opts.hold`), "reach" (she starts or ends
 *               in margin water with no deeper water within DEEP_REACH_M), "time" (DEEP_BUDGET_MS spent before it);
 *   repaired    the stretches a deeper way was found round, and repairedAt each one's floor and deeper way (frame
 *               meters, [{floor, deep, soft}]); marginM: the meters of the floor's route in margin water;
 *   softened    where any stretch's deeper way was found only with the river's shallows at her buffer (DEEP_SOFT_M), the
 *               leg: [{m (the floor's route's length), at (its middle)}] - and `ko` keeps the river's shallows at her
 *               buffer along the whole of it ({all: true}); else [].
 * `opts.hold`: marks (frame points) no deeper way is sought within DEEP_MARK_M of, nor taken within it of, and about which
 * the layer is lifted (deepLanePass). `bore`: frame points where the layer bore on the route - its stretches as the
 * floor ran them, and each deeper way taken.
 */
export function deepFirst(path, ref, ko, margin, opts = {}){
  const release = [], soft = [];
  const koD = armDeep(ko, margin, release, soft);
  if(!koD || !path || path.length < 2) return null;
  // THE LAYER LIFTED WITHIN DEEP_MARK_M OF A HELD MARK (opts.hold, deepLanePass), so the marks stage moves her there as it
  // always did: on the Dog Bar's chart no deeper way was taken at all, and the layer alone kept the stage from bringing her
  // to the green's proper hand, which it does on the floor's model. ⚠ BEFORE ANY RETURN: beside an offshore buoy whose
  // berth lay in a band of margin water her own line never touched, there was no stretch, the return below came first, and
  // the held mark's water was never lifted (2026-10-13).
  for(const m of opts.hold || []) release.push({pts: [m, m], r: DEEP_MARK_M, bb: bbOf([m])});
  const layer = {polys: koD.deep.polys, lines: koD.deep.lines, points: koD.deep.points};
  const step = Math.max(2, margin / 2);
  const S = sampleEN(path.map((q) => ref.toEN(q)), step), N = S.length;
  const F = S.map((p) => blocked(p, layer, margin));
  const runs = [];
  let marginM = 0;
  for(let i = 0; i < N; i++){
    if(!F[i]) continue;
    if(i) marginM += S[i].s - S[i - 1].s;
    const r = runs[runs.length - 1];
    if(r && S[i].s - S[r.i1].s <= DEEP_JOIN_M) r.i1 = i; else runs.push({i0: i, i1: i});
  }
  const heldAt = (opts.hold || []).map((m) => ref.fromEN(m.e, m.n));     // (where the layer was lifted for a mark: deepSaid)
  if(!runs.length) return {path, ko: koD, released: [], repaired: 0, repairedAt: [], marginM: 0, bore: [], heldAt, softened: []};
  // EACH STRETCH ITS OWN WINDOW, DEEP_ANCHOR_M before and after it and never past the middle of the clear water between
  // it and the next - more than DEEP_JOIN_M of it, so an anchor is never in margin water. ⚠ Not one window for stretches
  // whose windows meet: on his 61 km Go-To the stretch at the Oak Rock pair, which has a deeper way, shared one with the
  // 1.3 km south of it, which had none within the cap, and was kept in margin water with it.
  const at = (s) => { let lo = 0, hi = N - 1; while(lo < hi){ const m = (lo + hi) >> 1; if(S[m].s < s) lo = m + 1; else hi = m; } return lo; };
  const wins = runs.map((r, k) => {
    const lo = k ? at((S[runs[k - 1].i1].s + S[r.i0].s) / 2) : 0;
    const hi = k < runs.length - 1 ? at((S[r.i1].s + S[runs[k + 1].i0].s) / 2) : N - 1;
    return {a: Math.max(lo, at(S[r.i0].s - DEEP_ANCHOR_M)), b: Math.min(hi, at(S[r.i1].s + DEEP_ANCHOR_M)), runs: [r]};
  });
  const LL = (i) => i === 0 ? path[0] : i === N - 1 ? path[path.length - 1] : ref.fromEN(S[i].e, S[i].n);
  const ring = (i0, i1) => {
    const pts = [];
    for(let i = i0; i <= i1; i++) if(i === i0 || i === i1 || S[i].s - pts.at(-1).s >= 20) pts.push({e: S[i].e, n: S[i].n, s: S[i].s});
    if(pts.length === 1) pts.push(pts[0]);
    return {pts, r: DEEP_RELEASE_M, bb: bbOf(pts)};
  };
  const disk = (i, r) => ({pts: [S[i], S[i]], r, bb: bbOf([S[i]])});
  const hold = opts.hold || [];
  const held = (pts) => hold.some((m) => pts.some((p) => Math.hypot(p.e - m.e, p.n - m.n) < DEEP_MARK_M));
  // ⚠ THE MARKS STAGE JUDGES A DEEPER WAY NEAR A MARK, ON THE PIECE OF ROUTE ABOUT IT. A deeper way within DEEP_MARK_M
  // of a mark is taken only if the marks stage (markPassRoute), run on it and DEEP_MARK_CTX_M of the route either side,
  // leaves on its wrong hand no mark it keeps on the floor's route there. Found on his Go-To into Gloucester:
  // the deeper way below the Dog Bar pair turned her course at the red's station west, the bar read on her port hand, and
  // the red was passed with the bar between her and it. No reading of the route alone told that case from a good one:
  // the floor's own route passed Oak Rock 2 on its far side too (the marks stage moves it between the pair), and her
  // course turned 86 degrees at the Dog Bar red but 78 at Avery Ledge 2, which the stage kept.
  const marks = (ko.marks || []).filter((m) => Number.isFinite(m.e));
  const near = (pts) => marks.some((m) => pts.some((p) => Math.hypot(p.e - m.e, p.n - m.n) < DEEP_MARK_M));
  const thin = (pts) => pts.filter((p, i) => i === 0 || i === pts.length - 1 || i % Math.max(1, Math.round(10 / step)) === 0);
  const wrongOn = (pts, k) => {
    const piece = thin(pts).map((p) => ref.fromEN(p.e, p.n));
    const r = markPassRoute(piece, ref, k, nogo.buffer, {standoffM: margin > nogo.buffer + 0.05 ? margin : 0});
    return new Set(markVerdicts(r.path, ref, r.marks).filter((v) => !v.proper || v.inside).map((v) => v.k.m));
  };
  // BOTH PIECES ON THE LAYER AS IT STANDS - the floor's way with this stretch released, as it would ship if no deeper way
  // were taken. ⚠ Judged on the floor's own model, the floor's piece had the marks stage move her freely through the
  // next stretch along (not reached yet, so not released) where the deeper piece could not, and on his Go-To the three
  // stretches before the Dog Bar were held for what only the last one did. (Releasing every other stretch about them as
  // well changed no window on his whole route: both pieces meet them alike.)
  const worse = (w, floorEN, deepEN) => {
    if(!near(floorEN) && !near(deepEN)) return false;
    const ia = at(S[w.a].s - DEEP_MARK_CTX_M), ib = at(S[w.b].s + DEEP_MARK_CTX_M);
    const before = S.slice(ia, w.a), after = S.slice(w.b + 1, ib + 1);
    const on = (extra) => ({...koD, deep: {...koD.deep, release: [...release, ...extra]}});
    // ⚠ MARK BY MARK, NOT BY COUNT: refused where it leaves wrong ANY mark the floor's way keeps. Counted, a deeper way out
    // of Eastern Point that kept Eastern Point Ledge 4 (which the floor's way, starting beside it, does not) and passed the
    // Dog Bar red on its bar's side was one wrong for one wrong, and taken - a buoy traded for the chart's margin.
    const deep = wrongOn([...before, ...deepEN, ...after], on([]));
    const floor = wrongOn([...before, ...floorEN, ...after], on(w.runs.map((r) => ring(r.i0, r.i1))));
    return [...deep].some((m) => !floor.has(m));
  };
  const t0 = Date.now(), budget = opts.budgetMs ?? DEEP_BUDGET_MS;
  const released = [], repairedAt = [], softened = [];
  // (the river's shallows at the buffer are asked for only where there is a standoff over it, and a river's water in the
  //  layer - and of a stretch, only where that water lies within a region's reach of it: a window off a harbor's coast on a
  //  chart that holds a river too, asked again to no end, would double its search for nothing. The region holds the water
  //  within DEEP_SOFT_M of a line through points 20 m apart, so 10 m more of any point holds all it can soften.)
  const riverSoft = margin > nogo.buffer + 0.05 && koD.deep.polys.some((q) => q.river);
  const riverOf = riverSoft ? deepSplit(koD.deep).river : null;
  const riverNear = (pts) => pts.some((p) => blocked(p, riverOf, DEEP_SOFT_M + 10));
  let repaired = 0;
  for(const w of wins){
    const startIn = w.a === 0 && F[0], endIn = w.b === N - 1 && F[N - 1];
    const lenOld = S[w.b].s - S[w.a].s;
    const floorEN = S.slice(w.a, w.b + 1);
    let why = held(floorEN) ? "mark" : null;
    // She is in margin water at her start or her end: the water about her out to the nearest deeper water first.
    const disks = [];
    for(const [inIt, i] of [[startIn, 0], [endIn, N - 1]]){
      if(!inIt || why) continue;
      const d = deeperWithin(S[i], ko, layer, margin);
      if(d == null) why = "reach"; else disks.push(disk(i, d + 2 * step));
    }
    if(!why && Date.now() - t0 >= budget) why = "time";
    let sub = null;
    if(!why){
      release.push(...disks);
      const t1 = Date.now(), cap = Math.max(DEEP_DETOUR * lenOld, lenOld + DEEP_DETOUR_MIN_M);
      // (the search's QUICK mode - one wider region, no escape rings: a deeper way that needs the whole ladder is not one
      // worth having, and on the Dog Bar's chart one window spent the whole of DEEP_BUDGET_MS failing to find one)
      const search = () => {
        const leg = legPath(LL(w.a), LL(w.b), ref, koD, margin, {quick: true, cellDiv: DEEP_CELL_DIV});
        const lenNew = leg ? lenLL(ref, [LL(w.a), ...leg]) : null;
        const deepEN = leg ? sampleEN([LL(w.a), ...leg].map((q) => ref.toEN(q)), 10) : null;
        const marked = !!leg && (held(deepEN) || worse(w, floorEN, deepEN));
        return {leg, lenNew, deepEN, marked, ok: !!leg && lenNew <= cap && !marked};
      };
      let got = search(), softHere = false, retried = false;
      // ⚠ IN A SET, THE RIVER'S SHALLOWS AT THE BUFFER (DEEP_SOFT_M): no deeper way at the standoff - none at all, or none
      // within the detour - and it is asked again, in the time left, with the river's own margin water kept at her buffer
      // about the stretch. A deeper way found then keeps that region softened for the stages after the search; none, and
      // the region goes and the stretch is released, as before. (A way a mark refused is not asked again.)
      const pts = !got.ok && !got.marked && riverSoft && Date.now() - t0 < budget ? ring(w.a, w.b).pts : null;
      if(pts && riverNear(pts)){
        soft.push({pts, r: DEEP_SOFT_M, bb: bbOf(pts), at: nogo.buffer});
        // ⚠ AND THE WATER RELEASED ABOUT HER START OR HER END READ AGAIN, SOFTENED: it reaches out to the nearest water
        // clear of the layer, and at the standoff alone, in a channel 40 m wide at 20 m, that lay some 400 m off - inside
        // that disk the river's shallows held nothing, and the softened leg ran 3 m off them 386 m from her start
        // (tests/deep_first.js 36c). Out to the nearest water clear of the layer as softened, as the search now asks it.
        // (No way found, the disks - these as the standoff's - go with the region: the stretch's release below drops as
        //  many as were pushed, `disks.length`, and `sd` is as long.)
        const lS = {polys: [], lines: [], points: [], deep: {...layer, release: [], soft}};
        const sd = disks.map((c) => { const i = c.pts[0] === S[0] ? 0 : N - 1, d = deeperWithin(S[i], ko, lS, margin);
                                      return d == null ? c : disk(i, d + 2 * step); });
        release.splice(release.length - disks.length, disks.length, ...sd);
        got = search(); retried = true;
        if(got.ok) softHere = true;
        else soft.pop();
      }
      if(got.ok){
        sub = got.leg;
        repairedAt.push({floor: floorEN, deep: got.deepEN, ...(softHere ? {soft: true} : {})});
        if(softHere){ const mid = S[(w.a + w.b) >> 1]; softened.push({m: got.lenNew, at: ref.fromEN(mid.e, mid.n)}); }
      }else{
        release.length -= disks.length;
        why = got.marked ? "mark" : "none";
      }
      if(opts.trace) opts.trace.push({s0: S[w.a].s, s1: S[w.b].s, lenOld, lenNew: got.lenNew, ms: Date.now() - t1, ok: !!sub, disks: disks.length, why, soft: softHere, retried});
    }
    w.sub = sub;
    if(sub){ repaired += w.runs.length; continue; }
    for(const r of w.runs){
      release.push(ring(r.i0, r.i1));
      const mid = S[(r.i0 + r.i1) >> 1];
      released.push({m: S[r.i1].s - S[r.i0].s, at: ref.fromEN(mid.e, mid.n), why,
                     end: r.i0 === 0 && F[0] ? "start" : r.i1 === N - 1 && F[N - 1] ? "end" : null});
    }
  }
  // ⚠ AND THEN ALONG THE WHOLE LEG. Where the standoff left a river's channel no deeper way, the river's shallows keep her
  // buffer along the leg, not only about that stretch: the stages after the search keep her right in the channel by its
  // edges (routing.js buoyedReachLane), and read at the standoff, a 28.2 m standoff left the lane 3 m of a 76 m channel -
  // she rode its middle, going down the river 3 km of it to port of the line. The ways the search found at the standoff
  // stand; the leg is said as one stretch softened, its length. (One region everywhere, `all` - keepouts.js deepSoftAt -
  // not a ring along the leg's route, walked at every point test.)
  if(softened.length){
    const mid = S[N >> 1];
    soft.length = 0;
    soft.push({all: true, at: nogo.buffer});
    softened.length = 0;
    softened.push({m: S[N - 1].s, at: ref.fromEN(mid.e, mid.n)});
  }
  // The route: the floor's, with each deeper way spliced in between its window's anchors.
  const out = [path[0]];
  const push = (q) => { const l = out[out.length - 1]; if(Math.abs(l.lat - q.lat) > 1e-10 || Math.abs(l.lon - q.lon) > 1e-10) out.push({lat: q.lat, lon: q.lon}); };
  let v = 1;
  for(const w of wins){
    if(!w.sub) continue;
    while(v < S[w.a].seg) push(path[v++]);
    push(LL(w.a));
    for(const q of w.sub) push(q);
    v = Math.max(v, S[w.b].seg);
  }
  while(v < path.length) push(path[v++]);
  const bore = [...runs.flatMap((r) => S.slice(r.i0, r.i1 + 1).filter((p, k) => k % 4 === 0)), ...repairedAt.flatMap((x) => x.deep)];
  return {path: out, ko: koD, released, repaired, repairedAt, marginM, bore, heldAt, softened};
}
/**
 * ⚠ A MARK OUTRANKS THE MARGIN. The lane pass `lanePass(path, ko)` run on deepFirst's route - and, where it leaves a
 * mark on its wrong hand (or an offshore mark inside its berth) within DEEP_MARK_M of the margin layer, of margin water the
 * floor's route ran in, or of a deeper way taken, run again
 * with those marks held (no deeper way near them, and the layer lifted about them), and that plan shipped where it leaves
 * fewer marks wrong, or as many having put right a mark it held. Found on his 61 km Go-To: the deeper
 * way into Gloucester ran west below the Dog Bar pair and north through the outer harbor, so her course at the red's
 * station turned west, the bar read on her port hand, and the red was passed with the bar between her and it - the
 * chart's margin bought by going round a danger on the side its buoy says not to, where the buoy is what Andy trusts
 * when the chart may be wrong. {kr, df} (df null without a layer: the lane pass on the floor's route, as before).
 */
export function deepLanePass(path0, ref, ko, margin, lanePass){
  const df = deepFirst(path0, ref, ko, margin);
  if(!df) return {kr: lanePass(path0, ko), df: null};
  const kr = lanePass(df.path, df.ko);
  // ⚠ NEAR THE LAYER, NOT ONLY NEAR THE MARGIN WATER HER ROUTE RAN IN (2026-10-13): a band of margin water beside an offshore
  // buoy kept the marks stage from every run out to its berth while her own line, 18 m off it, never touched the band - no
  // stretch, no deeper way, so nothing to be near, and she passed inside the berth with the layer the only cause.
  const L = df.ko.deep, layer = {polys: L.polys, lines: L.lines, points: L.points};
  const near = (m) => df.bore.some((p) => Math.hypot(p.e - m.e, p.n - m.n) < DEEP_MARK_M) || blocked(m, layer, DEEP_MARK_M);
  const hold = handVerdicts(kr.route, ref, kr.marks || []).filter((v) => !v.proper || v.inside).map((v) => v.k.m).filter(near);
  if(!hold.length) return {kr, df};
  const df2 = deepFirst(path0, ref, ko, margin, {hold});
  const kr2 = lanePass(df2.path, df2.ko);
  // (asked again, it ships where it leaves fewer marks wrong - or as many, having put right one of the marks it held: a
  // buoy the deeper way traded for one the floor's own way leaves wrong is a trade made back. Where it puts none of them
  // right, the first stands, deeper water and all.)
  // (an offshore mark passed inside its berth is a mark the margin was bought with, as one on its wrong hand is: 2026-10-13)
  const wrongs = (k) => handVerdicts(k.route, ref, k.marks || []).filter((v) => !v.proper || v.inside).map((v) => v.k.m);
  const w1 = wrongs(kr), w2 = wrongs(kr2);
  return w2.length < w1.length || (w2.length === w1.length && hold.some((m) => !w2.includes(m))) ? {kr: kr2, df: df2} : {kr, df};
}
// Plan an ENC-aware path from -> to ending at `to` - or at the nearest clear water to
// `to` when it sits in a keep-out (see holdTarget). {route} on success, {error} when no
// clear route exists (refuse + warn). Keeps to the starboard side of channels (Rule 9).
// A route that runs past the water the chart was read over is refused too - `uncharted`
// carries it, its route included, for the page to read the chart over and plan again.
// Laid in passageKo's model: the vessels not under way are kept clear as a pier is (2026-10-07), and the
// target is held off one exactly as off a pier; a caller's own `opts.ko` (the way round a contact) stands as it was.
/**
 * A BUOY OUTRANKS OPEN WATER (2026-10-14), as it outranks deep water first's margin. Open water first takes a wider way,
 * and the stages after the search lay the marks on whatever way it is: on his 61 km Go-To from New Castle to Gloucester
 * the wider way came into the outer harbor on a line that left Tenpound Island Ledge 6 on its wrong hand, 335 m off,
 * where the close-in way kept it (tools/open_water_missions.js). So a passage leg taken in open water that leaves a mark
 * wrong (or an offshore mark inside its berth - deep first's own fault, `!proper || inside`) is planned again with the
 * router's own route held within OPEN_WATER.MARK_HOLD_M of each such mark and open water either side of it (`held`);
 * shipped where that leaves none of them wrong and no new one; else the router's own leg ships wherever it keeps any
 * mark the wider way leaves wrong (`why: "a buoy's proper hand"`); else the wider way stands - the close-in way leaves
 * the mark wrong too, and the wider way is the safer of the two by the chart. Nothing is planned twice unless a mark is
 * left wrong. `pass(leg)` runs the stages after the search on a leg ({kr, df}); `verdicts(kr)` the marks' verdicts.
 * Returns {kr, df, leg, held, router}.
 */
export function buoysOutrankOpenWater(from, to, ref, ko, buf, routerLeg, owLeg, P, pass, verdicts, chart){
  const faults = (kr) => new Set(verdicts(kr).filter((v) => !v.proper || v.inside).map((v) => v.k.m));
  const W = faults(P.kr);
  if(!W.size) return {...P, leg: owLeg, held: 0, router: false};
  const rl = [{lat: from.lat, lon: from.lon}, ...routerLeg], en = rl.map((q) => ref.toEN(q));
  const nearW = (p) => [...W].some((m) => Math.hypot(p.e - m.e, p.n - m.n) <= OPEN_WATER.MARK_HOLD_M);
  let iIn = -1, iOut = -1;
  en.forEach((p, i) => { if(nearW(p)){ if(iIn < 0) iIn = i; iOut = i; } });
  if(iIn >= 0){
    const part = (a, b, sub) => { const r = openWaterLeg(a, b, ref, ko, buf, sub, {chart}); return r.used ? r.leg : sub; };
    const head = iIn > 0 ? part(rl[0], rl[iIn], rl.slice(1, iIn + 1)) : [];
    const mid = rl.slice(iIn + 1, iOut + 1);
    const tail = iOut < rl.length - 1 ? part(rl[iOut], rl[rl.length - 1], rl.slice(iOut + 1)) : [];
    const leg = [...head, ...mid, ...tail].map((q) => ({lat: q.lat, lon: q.lon}));
    const S = pass(leg), WS = faults(S.kr);
    if([...W].every((m) => !WS.has(m)) && [...WS].every((m) => W.has(m))) return {...S, leg, held: W.size, router: false};
  }
  const K = pass(routerLeg), WK = faults(K.kr);
  if([...W].some((m) => !WK.has(m))) return {...K, leg: routerLeg, held: 0, router: true};
  return {...P, leg: owLeg, held: 0, router: false};
}

/**
 * CHANNEL FIRST ON ONE PASSAGE LEG, JUDGED ON THE ROUTE THAT SHIPS (2026-12-02, channelfirst.js). `p0` is the leg, her
 * position first; `run(path)` the stages after the search on a path ({kr, df}: deep water first, the lanes, the
 * standoff's re-gate); `verdicts(route, marks)` a marks list's verdicts on a route. Where channel first moves a stretch
 * the leg is planned BOTH ways, and the moved one ships only where the route it comes to is in a charted channel for
 * more of its length than her own and no worse than it (channelShipFault) - else her own ships, each stretch taken said
 * as refused, and why. A leg with no stretch taken is planned once, as it always was. Returns {kr, df, cf}: `cf`
 * channelFirst's own answer for the path that ships - with `gainM` and `dLenM` where a stretch stands: how much more of
 * the route that ships is in a charted channel than the route her own path came to, and how much longer it is (what the
 * page says of it, unless the planner measures them again: channelGainShipped) - or null where the model charts no
 * channel. And `own`, where the moved route ships: what the same stages made of her own path on this leg ({kr, df}).
 *   ⚠ ONE STRETCH AT FAULT COSTS THAT STRETCH (the review, 2026-12-03). All or nothing, a leg past two channels lost
 * the first - 2 km of fairway on her way - to an islet in the second, 4 km on, and both were said refused for the
 * islet. With more than one stretch taken the leg is laid again without the stretch NEAREST the fault (channelFirst's
 * `wins`, `opts.skip`) and judged again, CHANNEL_FIRST.RETRIES times at most; a fault with no place of its own ("no
 * more") or one stretch alone is the whole leg's.
 */
export function channelFirstPass(p0, ref, ko, buf, found, run, verdicts, entry){
  const own = channelFirstLeg(p0, ref, ko, buf, found, run, verdicts);
  if(!entry) return own;
  // JOINED AT ITS SEAWARD END (his call, 2026-12-04 - channelfirst.js approachEntry): the leg laid again from the end of
  // the approach she arrives by, channel first asked of it as of any leg, and judged against her own route as a moved
  // stretch is (channelShipFault) - but for the turn onto the approach outside its end. Taken, it is said as a stretch
  // taken (`entry: true`); not, as one refused, and why. An end past the water read that would be joined is handed to
  // the plan (`entry.read`): the page reads the chart out to it and plans again (asv.html planInsideChart).
  const ae = approachEntry(p0, ref, ko, buf, {clr: found, search: entry.search, chart: entry.chart});
  if(ae && ae.read && entry.read) for(const q of ae.read) entry.read.push(q);
  const refuse = (why, at, m) => ({...own, cf: {...(own.cf || {path: p0, taken: [], asked: 0}),
                                              refused: [...((own.cf && own.cf.refused) || []), {why, m: m || 0, at, entry: true}]}});
  if(!ae) return own;
  if(!ae.path) return refuse(ae.why, ae.at, ae.m);
  const E = channelFirstLeg(ae.path, ref, ko, buf, found, run, verdicts);
  const f = channelShipFault(E, own, ref, ko, buf, found, verdicts,                          // (against what ships without it)
                             {turnSkip: ae.skip, headN: entryHead(E.kr.route, own.kr.route, ref)});
  if(f.why) return refuse(f.why, f.at ? ref.fromEN(f.at.e, f.at.n) : ae.at, ae.m);
  const cf = E.cf || {path: ae.path, taken: [], refused: [], asked: 0};
  // (what it gained and cost is said against her route with channel first OFF - her own path's, `own.own` where channel
  //  first moved a stretch of it - not against the route it was judged on, which holds that stretch: the review)
  const base = own.own || own;
  return {...E, own: base,
          cf: {...cf, taken: [{entry: true, m: ae.m, outM: ae.outM, offM: 0, at: ae.at}, ...cf.taken],
               gainM: inChannelM(E.kr.route, ref, ko) - inChannelM(base.kr.route, ref, ko), dLenM: lenLL(ref, E.kr.route) - lenLL(ref, base.kr.route)}};
}
function channelFirstLeg(p0, ref, ko, buf, found, run, verdicts){
  const said = (c, more) => (c ? {path: c.path, taken: c.taken, refused: c.refused, asked: c.asked, ...(more || {})} : c);
  const skip = [];
  let B = null;
  for(let round = 0; ; round++){
    const cf = channelFirst(p0, ref, ko, buf, {clr: found, skip});
    if(!cf || !cf.taken.length) return {...(B || run(p0)), cf: said(cf)};
    const A = run(cf.path);
    B = B || run(p0);
    const f = channelShipFault(A, B, ref, ko, buf, found, verdicts);
    if(!f.why) return {...A, cf: said(cf, {gainM: f.gainM, dLenM: f.dLenM}), own: B};
    // (the stretch nearest the fault: by the line it was laid on)
    let k = -1;
    if(cf.taken.length > 1 && f.at && round < CHANNEL_FIRST.RETRIES){
      let bd = Infinity;
      cf.wins.forEach((w, j) => {
        for(let i = 1; i < w.neu.length; i++){
          const a = w.neu[i - 1], c = w.neu[i], dx = c.e - a.e, dy = c.n - a.n, l2 = dx * dx + dy * dy;
          const s = l2 > 0 ? Math.max(0, Math.min(1, ((f.at.e - a.e) * dx + (f.at.n - a.n) * dy) / l2)) : 0;
          const d = Math.hypot(f.at.e - a.e - s * dx, f.at.n - a.n - s * dy);
          if(d < bd){ bd = d; k = j; }
        }
      });
    }
    if(k < 0) return {...B, cf: {path: p0, taken: [], asked: cf.asked,
                                 refused: [...cf.refused, ...cf.taken.map((x) => ({why: f.why, m: x.m, at: x.at}))]}};
    skip.push({f0: cf.wins[k].f0, f1: cf.wins[k].f1, why: f.why});
  }
}
/**
 * WHAT THE ROUTE THAT SHIPS IS JUDGED ON (channelFirstPass): `A` and `B` are what the stages after the search made of
 * the moved path and of her own ({kr, df}). {why: null, gainM, dLenM} where the moved route stands, else {why, at (frame
 * meters, or null)} - in this order:
 *   "unread"   A runs beyond the water the chart was read over, or within its edge, and B does not (beyondChart: the
 *              whole plan is refused for that, and a channel REACH_M beside her can lie past the edge of the water her
 *              own route was read with - a Go-To her own route planned was refused "uncharted", whole; the review);
 *   "mark", "berth", "danger", "turn"   channelfirst.js channelFault;
 *   "shallow"  A has more than SHALLOW_M more of its length in margin water OUTSIDE every charted channel than B has
 *              (marginRuns, as the plan says it: a river's own channel is not margin water here, and neither is a
 *              charted channel's - that is the channel she is brought into). ⚠ DEEP WATER FIRST'S MEASURE, ASKED OF
 *              THIS STAGE TOO: the danger rule reads the hard keep-outs under the lanes' floor and nothing else, and at
 *              Salem a moved route shipped with 391 m more margin water outside any charted channel than her own, 49 m
 *              from water under her floor that her own route stood 100 m off (the review, 2026-12-03). ⚠ PLACED IN
 *              THE WATER HER OWN ROUTE DOES NOT CROSS: `at` picks the stretch given up for the fault
 *              (channelFirstPass), and put at the moved route's LARGEST run it could lie in water BOTH routes cross.
 *              Past two fairways, with a band of margin water on her way into the first and a bar of it across the
 *              whole water beyond the second, the fault was put at the bar: the second stretch was given up for it,
 *              the first alone was shallow still, and both were refused, each said "shallow" - where the leg laid
 *              without the first ships the second. So each run counts by the part of it more than SHARED_M from her
 *              own route, and the fault is the middle of that part of the run with most of it (the largest run still,
 *              where her own route crosses every one - the second review, 2026-12-03);
 *   "no more"  A is not in a charted channel for SHIP_GAIN_M more than B is (channelfirst.js inChannelM). ⚠ ASKED OF
 *              THE TWO ROUTES. The stretch as laid is in the channel by construction; what ships is what deep water
 *              first and the lanes made of it - and where a charted channel is margin water with deeper water beside
 *              it, deep water first takes her back out of it: the banner said "4.03 km of her route brought into the
 *              charted channel" of a route with 0 m in one (the review).
 */
export function channelShipFault(A, B, ref, ko, buf, found, verdicts, opts){
  const rA = A.kr.route, rB = B.kr.route;
  const oA = beyondChart(rA, nogo.bbox, undefined, nogo.unread);
  if(oA && !beyondChart(rB, nogo.bbox, undefined, nogo.unread)) return {why: "unread", at: ref.toEN(oA.at)};
  const f = channelFault(rA, rB, ref, ko, buf, found, verdicts(rA, A.kr.marks), verdicts(rB, A.kr.marks), opts);
  if(f) return f;
  const tB = rB.map((q) => ref.toEN(q));
  const offB = (p) => {                                       // (how far `p` is from her own route)
    let bd = Infinity;
    for(let i = 1; i < tB.length; i++){
      const a = tB[i - 1], c = tB[i], dx = c.e - a.e, dy = c.n - a.n, l2 = dx * dx + dy * dy;
      const s = l2 > 0 ? Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / l2)) : 0;
      bd = Math.min(bd, Math.hypot(p.e - a.e - s * dx, p.n - a.n - s * dy));
    }
    return bd;
  };
  // {m: meters of X's route in margin water outside every charted channel - a Fairway, a Dredged Area: not a route's
  //  lane or a track's corridor, which promise no depth (cfCharted, the review 2026-12-04); at: where a fault for it is
  //  placed}
  const charted = cfCharted(ko);
  const shoal = (X, moved) => {
    let m = 0, most = 0, at = null, mostOwn = 0, atOwn = null;
    for(const r of marginRuns(X.kr.route, ref, ko, found, X.df ? X.df.ko.deep.soft : [])){
      if(r.channel) continue;
      const o = lenLL(ref, r.pts) - inChannelM(r.pts, ref, ko, charted);
      m += o;
      if(o > most){ most = o; at = ref.toEN(r.at); }
      if(!moved) continue;
      const S = sampleEN(r.pts.map((q) => ref.toEN(q)), 10), far = S.filter((p) => offB(p) > CHANNEL_FIRST.SHARED_M);
      const own = o * far.length / S.length;                  // (the part of it that is the moved route's alone)
      if(own > mostOwn){ mostOwn = own; const q = far[far.length >> 1]; atOwn = {e: q.e, n: q.n}; }
    }
    return {m, at: atOwn || at};
  };
  const sA = shoal(A, true), sB = shoal(B, false);
  if(sA.m > sB.m + CHANNEL_FIRST.SHALLOW_M) return {why: "shallow", at: sA.at};
  const gain = inChannelM(rA, ref, ko) - inChannelM(rB, ref, ko);
  if(!(gain >= CHANNEL_FIRST.SHIP_GAIN_M)) return {why: "no more", at: null};
  return {why: null, gainM: gain, dLenM: lenLL(ref, rA) - lenLL(ref, rB)};
}

/**
 * WHAT CHANNEL FIRST GAINED, AGAINST THE ROUTE THAT SHIPS WITHOUT IT (the second review, 2026-12-03). channelFirstPass
 * measures the moved route against her own route ON THE SAME LEG: what it is judged on. But where open water first's
 * leg was used the buoys judge what ships (buoysOutrankOpenWater), and they can leave a different leg standing with
 * channel first than without it: brought into the channel, her route passes on its proper hand a buoy that open water's
 * own route leaves wrong - so with channel first the wider way stands, and with it off the close-in way ships. Said
 * against her own route on the leg, a Go-To at Boston read "2.23 km more of her route in the charted channel beside it,
 * 76 m longer" on a plan 1.63 km more in one, and 1.80 km longer, than the plan with channel first off. So where a
 * stretch stands on an open-water plan the two numbers are measured again, against the route that ships with channel
 * first OFF: her own route on open water's leg, judged by the buoys exactly as the plan is (`own`: what the stages
 * after the search made of that leg without channel first - {kr, df}; `plain(leg)`: the same of another leg;
 * `outrank(P, pass)`: buoysOutrankOpenWater on P with those stages). Nothing is planned again unless that route leaves
 * a mark wrong. `S` is the plan as it ships ({kr, df, cf}); returns its `cf`, with the numbers as they are said.
 */
export function channelGainShipped(S, own, plain, outrank, ref, ko){
  const cf = S.cf;
  if(!cf || !cf.taken.length) return cf;
  const O = outrank({kr: own.kr, df: own.df, cf: null}, plain);
  return {...cf, gainM: inChannelM(S.kr.route, ref, ko) - inChannelM(O.kr.route, ref, ko),
          dLenM: lenLL(ref, S.kr.route) - lenLL(ref, O.kr.route)};
}

// ⚠ A LEG WITH THE WATCH CIRCLES: TODAY'S MODEL SEARCHED FIRST (2026-12-03). The circles' model `koC` holds every keep-out
// of `ko` and the circles besides, so a leg the search cannot find on `ko` it cannot find on `koC` either - and a search
// that finds nothing is the dearest thing a plan asks: on his RTH (Adams Point to New Castle) the leg at the guard's
// standoff is found on neither, and searched on the circles' model and then on today's it cost 21.8 s where today's alone
// cost 10.3 s. So `ko` is searched first, and `koC` only where it found a leg; what is preferred is as it was - the
// circles' leg, else today's ({leg, ko}: the model it was found on; null where neither has one; `side`: today's, for the
// reason below).
//   (AND NOT SEARCHED AGAIN WHERE TODAY'S LEG IS CLEAR OF THE CIRCLES: it is the circles' leg. AND SEARCHED ONLY BY
// REGIONS (legPath `regions`: the fine region and the two wider, no escape) - the review, 2026-12-03: where swing circles
// closed a basin the circles' search climbed its whole escape ladder before it failed, 6.5 s where today's found its
// leg in 30 ms, 10.6 s at a standoff - every Go-To, RTH and transit leg into a mooring field. Bounded by regions, not by
// a clock, it gives the same answer on a busy machine as on an idle one; a leg the regions do not find is planned on
// today's model, and said. (Both wider regions, not one: searched in the 2,700 m region alone, his RTH from Adams Point
// found no way outside the circles and was planned on today's model past four buoys 10 m off in 18 m circles; the
// 8,100 m region finds it in 0.9 s.)
//   ⚠ AND NEVER TO A BUOY'S OTHER SIDE (the review, 2026-12-03). A circle is a wider berth on the side she passes a
// buoy, never a reason to pass it on the other: where a circle closed the channel between a red buoy and the bank, the
// circles' leg went round the outside of six reds, each on her wrong hand, and the stages after it laid the lane on that
// leg. So where any lateral or safe-water mark lies between the circles' leg and today's - one passes it on one hand
// and the other on the other - today's leg is planned (`side`), whichever hand is the proper one: today's is what the
// stages after it were built to bring to the proper hand.
//   (`tell`: legPath's `opts.tell`, of today's search - what a refusal reads.)
export function legCircled(A, B, ref, ko, koC, r, tell){
  const g0 = legPath(A, B, ref, ko, r, {tell});
  if(!g0) return null;
  const P0 = [A, ...g0];
  if(P0.every((p, i) => i === 0 || legClear(P0[i - 1], p, ref, koC, r))) return {leg: g0, ko: koC};
  const g1 = legPath(A, B, ref, koC, r, {regions: true});
  if(!g1) return {leg: g0, ko};
  return sidesSwapped(P0, [A, ...g1], ref, koC) ? {leg: g0, ko, side: true} : {leg: g1, ko: koC};
}
/** Does a lateral or safe-water mark of `ko` lie between the polylines `P` and `Q` (lat/lon, the same start and end) - so
 *  that the one passes it on one hand and the other on the other? (legCircled) */
export function sidesSwapped(P, Q, ref, ko){
  const ring = [...P.map((p) => ref.toEN(p)), ...Q.slice().reverse().map((p) => ref.toEN(p))];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of ring){ x0 = Math.min(x0, q.e); x1 = Math.max(x1, q.e); y0 = Math.min(y0, q.n); y1 = Math.max(y1, q.n); }
  const marks = [...(ko.marks || []), ...(ko.aids || []).filter((a) => a.role === "safe-water")];
  return marks.some((m) => m.e >= x0 && m.e <= x1 && m.n >= y0 && m.n <= y1 && pinp(m, ring));
}

/** NO ROUTE WAS FOUND, IN WORDS (planNogoRoute's refusal; `kind`: what the straight line there crosses first, or nothing).
 *  It says what the planner knows and no more. The search looks for a way round within its regions (routing.js legPath),
 *  and finding none there does not show that every way is closed: the way may lie beyond them. This said "every path
 *  crosses" what the straight line meets, and the banner advised moving home; an operator who did was refused again,
 *  with a clear way home round a headland (2026-12-29).
 *  `law` (legPath's `tell.law`, of the last clearance searched at: the buffer) and `bufM`: where no search took a
 *  first point for the start, or a last one for the target, and each passed points over because the leg to them
 *  does not keep the buffer's law, that is said too (2027-01-02). It is why a berth whose only ways out run inside
 *  the buffer of something else is refused, and lowering the buffer or moving her by hand is the operator's to do. */
export function noRouteSay(kind, law, bufM){
  const shut = shutInSay(law, bufM);
  return "no clear route to the target — " + (kind ? "the straight line crosses " + kind + ", and no way round it was found"
                                                    : "no way there was found")
       + (shut ? "; " + shut : "");
}
/** THE BUFFER'S LAW ALONE SHUT AN END OF A LEG IN, in words, or "" (`law`: legPath's `tell.law`, of the search at the
 *  buffer; `bufM`: the buffer). No search took a first point for the leg's start, or a last one for its end, and each
 *  passed points over because the leg to them does not keep the buffer's law (routing.js routeAround's note on its
 *  snap). `from`, `to`: what lies at the leg's start and at its end, as the refusal calls them; `both`: the two
 *  together, where the one and the other would read as the same thing twice (two waypoints). */
export function shutInSay(law, bufM, from = "she", to = "the target", both = from + " and " + to){
  const s = !!(law && law.start && !law.startTaken), g = !!(law && law.goal && !law.goalTaken), m = (+bufM).toFixed(1);
  return s && g ? both + " both lie inside your " + m + " m buffer, and no leg out or in was found that keeps the buffer"
       : s ? from + " lies inside your " + m + " m buffer, and no leg out of that water was found that keeps the buffer"
       : g ? to + " lies inside your " + m + " m buffer, and no leg in to it was found that keeps the buffer" : "";
}

export function planNogoRoute(from, to, opts){
  if(!nogo.ready) return chartFailedRefusal() || {route:[{lat:to.lat,lon:to.lon}], direct:true, degraded:true};
  const ref=nogo.frame, buf=nogo.buffer;
  const tKo = Date.now();                           // (the read's age judged once: what is laid round, and `aisStale` below)
  let ko=(opts && opts.ko) || passageKo(nogo.ko, tKo);   // opts.ko: see holdTarget (2026-09-27); the circles' once the leg is found
  const ht = holdTarget(to, ko === nogo.ko ? opts : {...(opts || {}), ko});
  if(ht.error) return ht;
  to = ht.to;
  const heldOff = ht.heldOff, holdClear = ht.holdClear;
  // THE GUARD'S STANDOFF FIRST (2026-09-26), the buffer only where the water will not allow
  // it - and then SAID (`insideStandoff`). A transit legal at the bare buffer in a set is the
  // helm rung waiting: his 09:38 approach, and the live check's escape 9.9 m off Fort Point
  // on a detour routed at 3 m in a 1.75 kn set. `standoffM` is the planner/guard seam's own
  // number (patClipBufM in the page); calm water leaves it equal to the buffer.
  const want = (opts && opts.standoffM > buf + 0.05) ? opts.standoffM : buf;
  // (a passage or a maneuver - below, where it is said)
  const passage = !(opts && (opts.flyThrough || opts.maneuver));
  // WATCH CIRCLES (2026-12-03, watchcircles.js): a passage is planned with each floating buoy a circle of its charted
  // depth, passed outside it - at the standoff first, as always; where the circles close her way at the standoff and the
  // points do not, today's model at the standoff (the guard holds her at it, and sees no circle); then the circles at
  // the buffer; then today's at the buffer. Laid on today's model, every stage below is, and the plan says so
  // (`circles.closed`). A maneuver is planned on today's model. (legCircled: today's model is searched first.)
  // (... and a circle about her start or her end is a point: she leaves and comes to her berth's buoys as today -
  //  watchcircles.js circleEnds)
  // TRAFFIC LANES WITH THE FLOW (2026-12-04, his call "Use lanes with the flow" - keepouts.js armFlow): a passage is laid
  // with a traffic lane's flow ARMED, and every stage below plans on it; a maneuver is not held to it (the way round a
  // contact, the way back onto a line or onto station - a few hundred meters of avoidance).
  if(passage) ko = armFlow(ko, [ref.toEN(from), ref.toEN(to)]);
  // ⚠ THE BUFFER IS ARMED ON THE MODEL (2027-01-02, item 54; keepouts.js armBuffer, routing.js routeAround's note on
  // its snap), so every search below - this planner's, and each stage's after it - leads her out of a berth inside
  // the buffer by the buffer's own law, at the standoff too. The search's route is the lane gate's fallback, and a
  // fallback that ships is then one the gate passes at its ends.
  ko = armBuffer(ko, buf);
  const koC = passage ? circleEnds(circleKo(ko, buf, want), [ref.toEN(from), ref.toEN(to)]) : ko;
  const hasC = koC !== ko && !!koC.circleR && koC.circleR.size > 0;
  // (`tell`: what the last search said, for a refusal. `opts.search`: the suite's, in place of the search, so that a
  //  route no gate can mend is made to ship.)
  const search = (opts && opts.search) || legPath;
  let tell = {};
  const at = (r) => { tell = {};
                      if(hasC) return legCircled(from, to, ref, ko, koC, r, tell);
                      const g = search(from, to, ref, koC, r, {tell}); return g ? {leg: g, ko: koC} : null; };
  let got = at(want), insideStandoff = false;
  if(!got && want > buf){ got = at(buf); insideStandoff = !!got; }
  let leg = got ? got.leg : null;
  const kP = got ? got.ko : koC;
  // (nothing on her straight line, in a passage: the traffic lane whose rule it breaks - keepouts.js flowBlockAlong)
  if(!leg){ const fb=firstBlockAlong(from, to, ref, ko, buf) || (passage ? flowBlockAlong(from, to, ref, ko) : null);
    return {error:noRouteSay(fb ? fb.info.kind : null, tell.law, buf),
            reason:{mode:"boxed", info:fb?fb.info:null, at:fb?fb.at:null, target:to}}; }
  const circlesClosed = kP !== koC, circlesSide = !!(got && got.side);   // (... and why: legCircled `side`)
  ko = kP;
  // A MANEUVER IS LANED AS IT ALWAYS WAS. The way round a contact and the way back onto a line
  // (`flyThrough`) and the way back onto station (`maneuver`) are a few hundred meters of avoidance,
  // not a passage up a channel: neither is brought to a charted channel's starboard quarter nor sent
  // off to a buoy half a kilometer away. Go-To, RTH, a transit and the ETA rows are passages. (`passage`: above)
  // OPEN WATER FIRST (2026-10-14, openwater.js): a passage leg through a bay or open water takes the way that keeps off
  // the chart's hazards - and through the water its buoys vouch for - where that cuts the route's exposure enough for
  // the distance it costs; otherwise the search's own route stands. At the clearance the leg was found at. Everything
  // below runs on whichever it is. `V.OPEN_WATER === false` turns it off (the operator's Route rules).
  // (The way back onto a survey - `flyThrough`: Continue, Resume from here - may be kilometers: it is laned as a maneuver,
  // but it takes open water like a passage. MIN_LEG_M keeps the short ones as they were. The way back onto station
  // - `maneuver` - never.)
  let openWater = null;
  const routerLeg = leg, owChart = {box: nogo.bbox, unread: nogo.unread, edgeM: CHART_EDGE_M};
  if(!(opts && opts.maneuver) && V.OPEN_WATER !== false){
    openWater = openWaterLeg(from, to, ref, ko, insideStandoff || !(want > buf + 0.05) ? buf : want, leg, {chart: owChart});
    if(openWater.used) leg = openWater.leg;
  }
  // The lane's centerline is EXTENDED to the charted end of the fairway before the lane
  // is built on it (extendCenterline), so the stand-on past a mouth needs no separate
  // pass here. This comment used to claim the same thing about the UNextended centerline
  // - "it already runs out to the last buoy pair, so the fairway projects past the mouth"
  // - which was false: it ran out AT the last pair and the offset was decaying before it.
  // DEEP WATER FIRST (2026-10-12, deepFirst / deepLanePass above): a passage's route kept out of margin water wherever it
  // has a deeper way that leaves no mark wrong, at the clearance the leg was found at, and every stage below planning on
  // the layer as deepFirst left it.
  const found = insideStandoff || !(want > buf + 0.05) ? buf : want;
  // ⚠ AND THE STANDOFF SURVIVES THE LANE PASS (2026-09-28). The lane, the smoothing, the gate and the knot prune
  // all run at the operator's BUFFER, so every shortcut they take is clear of the buffer and nothing more - and a
  // route the search built at the standoff came out of them with its corners cut back to 3 m. Found on the tighter
  // way round a contact, replayed on Andy's 19:25 geometry: routed at 19.5 m round KLEOS's ring, the route that
  // came out passed 7.9 m off her hull - inside the guard's standoff, where the helm rung takes the boat. The
  // result is re-gated at the margin the leg was FOUND at: the lane stands wherever it is clear of that, the
  // search's own route is spliced back where it is not. (routePlan has the same pass; see CLAUDE.md.)
  // ⚠ AND A BUOY SHE KEEPS CLOSE IS PASSED OUTSIDE THAT STANDOFF (2026-10-03). The gate below has no
  // notion of a side: measured on a mark with a bank 30 m beyond it, a leg passing it 10 m off on the
  // proper hand came back from the re-gate 29 m off on the OTHER. So the lane is told the margin it will
  // be re-gated at and stands her off the mark by that and a little more (MARK_PASS_M), and the marks are
  // counted again on the route that ships.
  const laneOpts = {standoffM: insideStandoff ? 0 : want, marks: passage, charted: passage};
  const lanePass = (pth, kP) => insideStandoff || !(want > buf + 0.05) ? channelLaneRoute(pth, ref, kP, buf, laneOpts)
                                                                     : keepStandoff(channelLaneRoute(pth, ref, kP, buf, laneOpts), pth, ref, kP, want);
  // CHANNEL FIRST (2026-12-02, channelfirst.js): a passage leg that runs BESIDE a charted channel, along it, is brought
  // into the channel before anything below - and the lanes then keep her right in it, as in any channel her route is
  // in. At the clearance the leg was found at; `V.CHANNEL_FIRST === false` turns it off (the operator's Route rules).
  const run = (p) => (passage ? deepLanePass(p, ref, ko, found, lanePass) : {kr: lanePass(p, ko), df: null});
  const plainLeg = (lg) => ({...run([{lat:from.lat,lon:from.lon}, ...lg]), cf: null});
  const entry = {search: (a, b) => legPath(a, b, ref, ko, found), chart: owChart, read: []};   // (the seaward end: approachEntry)
  const passLeg = (lg) => (passage && V.CHANNEL_FIRST !== false
    ? channelFirstPass([{lat:from.lat,lon:from.lon}, ...lg], ref, ko, buf, found, run, (route, marks) => handVerdicts(route, ref, marks || []), entry)
    : plainLeg(lg));
  const first = passLeg(leg);
  let {kr, df, cf} = first, owHeld = 0;
  // A BUOY OUTRANKS OPEN WATER (buoysOutrankOpenWater, above): the wider way judged by the marks it leaves wrong
  if(openWater && openWater.used){
    const owLeg = leg;
    const outrank = (P, pass) => buoysOutrankOpenWater(from, to, ref, ko, found, routerLeg, owLeg, P, pass,
                                                       (k) => handVerdicts(k.route, ref, k.marks || []), owChart);
    const B = outrank({kr, df, cf}, passLeg);
    ({kr, df, cf} = B); leg = B.leg; owHeld = B.held;
    if(B.router) openWater = {...openWater, used: false, why: "a buoy's proper hand"};
    cf = channelGainShipped({kr, df, cf}, first.own || first, plainLeg, outrank, ref, ko);   // (said against what ships without it)
  }
  // LOCAL TRACKS (2026-12-03, localtracks.js): past a feature whose shape no lane can see - Henderson Point, seaward -
  // the stretch of the finished route that runs past it in the track's direction is replaced by the track, where the
  // track is clear at the clearance the leg was found at, turns her no more than its limit at the joins, leaves no mark
  // wrong that the route kept and lies in the water the chart was read over; else the route stands and the plan says
  // why. Last of the stages, so nothing after it moves the track. A passage only (a maneuver is laned as it always was);
  // `opts.localTracks` false turns it off, an array is the tracks asked instead of LOCAL_TRACKS (the suite's).
  let tracks = null;
  if(passage && !(opts && opts.localTracks === false)){
    const lt = localTrackPass(kr.route, ref, ko, found, (opts && Array.isArray(opts.localTracks)) ? opts.localTracks : LOCAL_TRACKS,
                             // (and the marks the chart's lane governs: a track may not take her to one's wrong hand either -
                             //  routing.js handVerdicts, 2026-12-04)
                             (r) => handVerdicts(r, ref, kr.marks || []), (r) => !!beyondChart(r, nogo.bbox, undefined, nogo.unread));
    if(lt.taken.length || lt.refused.length) tracks = {taken: lt.taken, refused: lt.refused};
    if(lt.taken.length){
      const cw = chartWrongSaid(lt.route, ref, kr.marks || []);
      kr = {...kr, route: lt.route, partial: kr.partial || (kr.lane && cw.length > 0),
            how: {...(kr.how || {}), marks: marksKept(lt.route, ref, kr.marks || []), chartWrong: cw, tracks: lt.taken.map((t) => t.name)}};
      // ⚠ AND THE ROUTE WITH THE TRACK IN IT IS ASKED AGAIN (2027-01-02): what ships is what is asked. A leg the track
      // replaced was still counted, and the plan said she was inside the standoff on a stretch she no longer sails.
      // Asked on the model the track was judged on, at the clearance the leg was found at - whether or not the route
      // before the track had a leg listed. (A track that is taken adds none: localtracks.js asks each of its legs.)
      const u = gateUnclear(lt.route, ref, ko, found, {floor: buf});
      kr = {...kr, unclear: u.legs.length, unclearM: u.m};
    }
  }
  const routed = (df ? df.path : [{lat:from.lat,lon:from.lon}, ...leg]).length > 2;
  // (the knot prune that used to run here moved INTO channelLaneRoute — the producer —
  // after the Upload path, which never pruned, shipped a splice-seam knot to the boat)
  // `lane` travels WITH the plan. A refusal above returns before this point and so carries
  // no lane at all, which is the honest answer: there is no route to describe.
  const route = kr.route.slice(1);
  // THE ROUTE AS FLOWN, judged against the box the chart was read over (beyondChart, above) - after the lane pass,
  // because that is the route the boat is sent. Refused with no `route`, so a caller that reads only `error` cannot fly it.
  const out = beyondChart([{lat: from.lat, lon: from.lon}, ...route], nogo.bbox, undefined, nogo.unread);
  if(out) return {error: beyondChartSay(out), uncharted: {...out, route},
                  reason: {mode: "uncharted", info: {kind: "water the chart was not read over"}, at: out.at, near: !(out.outM > 0)}};
  // ⚠ AND A ROUTE THE GATE GAVE UP ON IS COUNTED (2027-01-02; routing.js gateLegClear, A FALLBACK THAT SHIPS IS ASKED
  // TOO). `insideStandoff` said only that the search found no way at the standoff. Where the gate gave the lane's
  // route up and the search's own shipped with a leg that does not pass the gate's law, she is inside the standoff
  // as surely, and it was false. `unclear` is how many such legs ship and `unclearM` the clearance they do not keep
  // (the buffer, or the standoff), as the lane pass said them of the route it shipped, on the model it planned on.
  // `bufferM` is the keep-clear buffer the plan was laid at, so the page can tell which of the two it is - also where
  // the standoff is no more than the buffer, and the gate that gave the route up was the buffer's own.
  // (A local track laid after the lane pass: the route with the track in it is asked again, above.)
  const unclear = kr.unclear || 0;
  return {route, direct: !routed, routed, lane: kr.lane, partial: kr.partial,
          how: kr.how, marks: kr.marks,
          heldOff, holdClear, insideStandoff: insideStandoff || unclear > 0,
          unclear, unclearM: kr.unclearM ?? null, standoffM: want, bufferM: buf,
          openWater: openWater && {used: openWater.used, why: openWater.why, held: owHeld, lenM: openWater.lenM ?? null,
                                   lenRouterM: openWater.lenRouterM ?? null, clearM: openWater.clearM ?? null, exposure: openWater.exposure ?? null,
                                   exposureRouter: openWater.exposureRouter ?? null, ends: openWater.ends ?? null},
          moored: mooredPassed([{lat: from.lat, lon: from.lon}, ...route], ref, ko.moored),
          // (a read of the vessels too old to lay round, said - never a quiet sea; none for a model the caller handed in)
          aisStale: opts && opts.ko ? null : passageAisStale(tKo),
          channel: cf ? {taken: cf.taken, refused: cf.refused, ...(cf.taken.length ? {gainM: cf.gainM, dLenM: cf.dLenM} : {})} : null,
          approachRead: entry.read.length ? entry.read : null,   // (an approach's end past the water read: asv.html planInsideChart)
          tracks,
          special: specialSaid([{lat: from.lat, lon: from.lon}, ...route], ref, ko),
          precaution: precautionSaid([{lat: from.lat, lon: from.lon}, ...route], ref, ko),
          flow: flowSaid([{lat: from.lat, lon: from.lon}, ...route], ref, ko),
          circles: passage ? circlesSaid(circlesClosed ? [] : [[{lat: from.lat, lon: from.lon}, ...route]],
                                         circlesClosed ? [[{lat: from.lat, lon: from.lon}, ...route]] : [], ref, koC, circlesClosed ? 1 : 0,
                                         circlesSide ? 1 : 0) : null,
          deep: df ? deepSaid([df], marginRuns([{lat: from.lat, lon: from.lon}, ...route], ref, ko, found, df.ko.deep.soft)
                                     .map((r) => ({...r, w1: r.v1 - 1}))) : null};   // (w1: the stretch's end in plan.route)
}
/** The special-purpose marks a plan's route passes near (aids.js specialNear): {nearM, marks: [{name, m}]}, nearest
 *  first, or null. A special mark carries a rule - a speed limit, a no-entry or swim area, a cable - the planner does
 *  not read; the Intent card names them so the operator looks (2026-12-03, phase 1 of "chart first, buoys by role").
 */
export function specialSaid(routeLL, ref, ko){
  const marks = specialNear(routeLL, ref, ko && ko.aids);
  return marks.length ? {nearM: SPECIAL_NEAR_M, marks} : null;
}
/** THE PRECAUTIONARY AREAS a plan's route enters (keepouts.js routeAreas, `ko.precautions`): {n, names (each area's own
 *  name, in the order she enters them; "" for one the chart names not)}, or null. His call (2026-12-04, "Name it, no
 *  route change"): an area where the chart asks a vessel to navigate with particular caution - a harbor's entrance, where
 *  a scheme's lanes meet - is NAMED on the Intent card and the plan's note, and the route is not changed for it. Read
 *  along the route as it ships, every PRECAUTION_STEP_M or less: a route that only starts or ends in one enters it too.
 */
export const PRECAUTION_STEP_M = 20;
export function precautionSaid(routeLL, ref, ko){
  const areas = (ko && ko.precautions) || [];
  if(!areas.length || !routeLL || routeLL.length < 1 || !ref) return null;
  const E = routeLL.map((p) => ref.toEN(p)), hit = new Set();
  const look = (p) => { for(let a = 0; a < areas.length; a++) if(!hit.has(a) && inBB(p, areas[a].bb, 0) && pinp(p, areas[a].ring)) hit.add(a); };
  look(E[0]);
  for(let i = 1; i < E.length; i++){
    const a = E[i - 1], b = E[i], n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n) / PRECAUTION_STEP_M));
    for(let k = 1; k <= n; k++) look({e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n});
  }
  if(!hit.size) return null;
  return {n: hit.size, names: [...hit].map((a) => areas[a].name || "")};
}
/** WHAT A PLAN SAYS OF THE TRAFFIC LANES (keepouts.js armFlow, 2026-12-04): {with, across, against (her route's runs
 *  through one-way lanes, each judged by its LEGS against the lane's flow there: `against` a run with FLOW_MIN_LEG_M or
 *  more of it on courses the lane's rule refuses (flowDirOk) - however short each leg, so a chain of legs each too short
 *  for the planner to judge is said - `with` a run whose legs run within FLOW_WITH_DEG of the flow for most of its
 *  length, else `across`), released (the unread lanes her plan starts or ends in, the rule lifted there), unread (the unread LANES -
 *  not zones - she was kept out of within FLOW_NEAR_M of her route, measured to the lane itself)}, or null where `ko`
 *  carries no armed flow or none of it touches her route. Read every FLOW_SAY_STEP_M along the route as it ships.
 *    ⚠ BY ITS LEGS, NOT ITS CHORD (the review, 2026-12-04). Judged by its course from where it entered to where it left,
 *  a south-bound route that stepped into a north-bound lane square to the flow and out again square - every leg
 *  lawful - was said to have run AGAINST the flow: its entry and exit points lay south of each other. */
export const FLOW_SAY_STEP_M = 20;
export const FLOW_NEAR_M = 1000;
export function flowSaid(routeLL, ref, ko){
  const fl = ko && ko.flow;
  if(!fl || !routeLL || routeLL.length < 2 || !ref) return null;
  const lanes = fl.areas.filter((c) => !c.zone && c.orient != null);
  const E = routeLL.map((p) => ref.toEN(p)), S = [];
  for(let i = 1; i < E.length; i++){
    const a = E[i - 1], b = E[i], n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n) / FLOW_SAY_STEP_M));
    for(let k = i === 1 ? 0 : 1; k <= n; k++) S.push({e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n});
  }
  const laneAt = (p) => lanes.find((c) => inBB(p, c.bb, 0) && pinp(p, c.ring)) || null;
  const gap = (x, y) => Math.abs((((x - y) % 360) + 540) % 360 - 180);
  let w = 0, x = 0, ag = 0;
  for(let i = 0; i < S.length; i++){
    if(!laneAt(S[i])) continue;
    let j = i;
    while(j + 1 < S.length && laneAt(S[j + 1])) j++;
    // (each step of the run, in the lane its middle stands in: FLOW_MIN_LEG_M of steps the lane's rule refuses make the
    //  run AGAINST)
    let mBad = 0, mW = 0, mAll = 0;
    for(let k = i; k < j; k++){
      const a = S[k], b = S[k + 1], L = Math.hypot(b.e - a.e, b.n - a.n);
      const c = L > 0 ? laneAt({e: (a.e + b.e) / 2, n: (a.n + b.n) / 2}) : null;
      if(!c) continue;
      const brg = (Math.atan2(b.e - a.e, b.n - a.n) * 180 / Math.PI + 360) % 360;
      if(!flowDirOk(brg, c)) mBad += L;
      if(gap(brg, c.orient) <= FLOW_WITH_DEG) mW += L;
      mAll += L;
    }
    if(mAll > 0){ if(mBad >= FLOW_MIN_LEG_M) ag++; else if(mW > mAll / 2) w++; else x++; }
    i = j;
  }
  const ringM = (p, c) => { let d = Infinity; const rg = c.ring;
    for(let a = 0, b = rg.length - 1; a < rg.length; b = a++) d = Math.min(d, dSeg(p, rg[b], rg[a]));
    return d; };
  const near = (c) => S.some((p) => inBB(p, c.bb, FLOW_NEAR_M) && (pinp(p, c.ring) || ringM(p, c) <= FLOW_NEAR_M));
  const unread = fl.areas.filter((c) => !c.zone && c.orient == null && near(c)).length;
  const released = (fl.released || []).length;
  return w || x || ag || unread || released ? {with: w, across: x, against: ag, released, unread} : null;
}
/** What a plan says of deep water first: {marginM, berthM (the layer's), repaired, released (each stretch kept at the
 *  floor, as deepFirst found it), runs (marginRuns: the margin water the route that SHIPS is in - what is said - each
 *  with `why`: "channel" in a river's channel, the deepest water its chart draws (marginRuns), else "start" / "end" /
 *  "waypoint" where she starts, ends or turns in it, else the released stretch's own reason nearest it - "none", "mark",
 *  "time" - or "none"), softened (each stretch whose deeper way kept only her buffer, `bufferM`, off the river's shallows:
 *  deepFirst)}. */
export function deepSaid(dfs, runs){
  const released = dfs.flatMap((d) => d.released), heldAt = dfs.flatMap((d) => d.heldAt || []);
  const llM = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos(a.lat * Math.PI / 180));
  for(const r of runs){
    if(r.channel){ r.why = "channel"; continue; }
    if(r.end){ r.why = r.end; continue; }
    // the reason of the stretch kept at her floor that lies on it, first; then margin water the layer was lifted from for
    // a mark (its berth, or its proper hand) - a held mark within DEEP_MARK_M of the stretch's own line. (⚠ Asked the other
    // way round and of the stretch's middle, the 1.3 km west of Thacher Island, with no deeper way, was said "for a buoy"
    // because Oak Rock Buoy 2, held 400 m north of where it began, lay within half its length of its middle.)
    let best = null, bd = Infinity;
    for(const x of released){ const d = llM(r.at, x.at); if(d < bd){ bd = d; best = x; } }
    if(best && bd <= DEEP_RELEASE_M + r.m){ r.why = best.why; continue; }
    r.why = heldAt.some((m) => (r.pts || [r.at]).some((q) => llM(q, m) <= DEEP_MARK_M)) ? "mark" : "none";
  }
  return {marginM: DEEP_MARGIN_M, berthM: DEEP_BERTH_M,
          repaired: dfs.reduce((n, d) => n + d.repaired, 0), released, runs,
          softened: dfs.flatMap((d) => d.softened || []), bufferM: nogo.buffer};
}
/** A passage's section sent after what she has left of the one before (asv.html sailSend): the margin water stretches of
 *  the route she is sent - those of the route before (`was`, indexed in it) still ahead of waypoint `cut`, re-indexed from
 *  it, then this section's (`runs`, indexed in its own route) after the `prefixLen` waypoints she had left. */
export function marginRunsAfter(was, cut, runs, prefixLen){
  return [...(was || []).filter((r) => r.w1 >= cut).map((r) => ({...r, w1: r.w1 - cut})),
          ...(runs || []).map((r) => ({...r, w1: r.w1 + prefixLen}))];
}
const DEEP_WHY = {start: "where she starts", end: "where she ends", waypoint: "at a waypoint",
                  none: "no deeper way within the detour allowed", mark: "a buoy's proper hand or its berth",
                  time: "not searched in the time allowed", reach: "no deeper water near her",
                  channel: "in a river's channel, the deepest water its chart draws"};
const latLonSay = (q) => Math.abs(q.lat).toFixed(4) + (q.lat < 0 ? " S " : " N ") + Math.abs(q.lon).toFixed(4) + (q.lon < 0 ? " W" : " E");
/** The Intent card's line for the stretches the keep-right lane was left out of (routing.js REACH_DROP_ROUNDS, ONE STRETCH
 *  AT FAULT, 2026-12-04): each stretch's fault - what the lane would have done there that the route without it does
 *  not - and where it was found. A warning: water where she was to keep right and does not. [] where none was. */
export function reachCutWhy(how){
  const cuts = (how && how.reachCut) || [];
  if(!cuts.length) return [];
  const mark = (c, what) => (c.name ? c.name : what);
  const say = (c) => {
    switch(c.why){
      case "wrong": return "it would have left " + mark(c, "a lateral mark") + " on its wrong hand";
      case "crossed": return "it would have taken her to the other side of " + mark(c, "a mark");
      case "turn": return "it would have turned her more sharply than her route without it";
      case "graze": return "it would have passed a hazard nearer than its berth";
      case "standoff": return "re-gated at the standoff, it left " + mark(c, "a lateral mark") + " on its wrong hand";
      default: return "the route with it was the worse";
    }
  };
  // (stretches said alike - the same place to the card's four decimals, the same fault - are said once, with their count:
  //  a transit's legs may each leave out the stretch at one mark)
  const said = [];
  for(const c of cuts){
    const s = "near " + latLonSay(c), w = say(c), q = said.find((x) => x.s === s && x.w === w);
    if(q) q.n++; else said.push({s, w, n: 1});
  }
  return [{t: "warn", s: "keep-right lane left out over " + cuts.length + " stretch" + (cuts.length === 1 ? "" : "es")
           + ", her route as planned there - "
           + said.map((x) => x.s + (x.n > 1 ? " (" + x.n + " stretches)" : "") + ": " + x.w).join("; ")}];
}
/** The Intent card's lines for THE BUOY'S HAND IN THE CHART'S WATER (routing.js channelLaneRoute, CHART_GIVE_WAY_M,
 *  2026-12-04): where the chart's lane gave way to a mark it would have left on its wrong hand, and any mark the chart's
 *  lane governs that is still on its wrong hand - a warning, by name. [] where neither. */
export function chartHandWhy(how){
  const name = (c) => c.name || "a mark near " + latLonSay(c);
  const list = (cs) => { const ns = [...new Set(cs.map(name))]; return ns.join(", "); };
  const out = [];
  const gave = (how && how.gaveWay) || [], wrong = (how && how.chartWrong) || [];
  if(gave.length) out.push({t: "lane", s: "the chart's lane gave way at " + list(gave) + " - it would have left "
                                          + (gave.length === 1 ? "it" : "them") + " on the wrong hand, and the marks set her way past there"});
  if(wrong.length) out.push({t: "warn", s: wrong.length + " mark" + (wrong.length === 1 ? "" : "s") + " in the chart's lane NOT left on the proper hand ("
                                           + list(wrong) + ") - check the route against the chart"});
  return out;
}
/** The banner's words for deep water first (deepSaid): nothing where the route keeps the margin the whole way, else the
 *  margin water it is in at her floor, and why. `fmt` formats meters (the page's fmtDist). */
export function deepNote(deep, fmt){
  const f = fmt || ((m) => Math.round(m) + " m");
  // (and where the set's standoff left no deeper way, the river's shallows kept at her buffer: deepFirst `softened`)
  const soft = deep && deep.softened && deep.softened.length ? deep.softened : null;
  const softSay = soft ? "the river's shallow water held at her buffer, " + f(deep.bufferM) + ", not the standoff, over "
                         + f(soft.reduce((s, r) => s + r.m, 0)) : "";
  if(!deep || !deep.runs || !deep.runs.length) return soft ? "deep water first: " + softSay : "";
  const total = deep.runs.reduce((s, r) => s + r.m, 0);
  const n = (w) => deep.runs.filter((r) => r.why === w).length;
  const parts = [];
  if(n("start")) parts.push("where she starts");
  if(n("end")) parts.push("where she ends");
  if(n("waypoint")) parts.push(n("waypoint") + " at a waypoint");
  if(n("channel")) parts.push(n("channel") + " in a river's channel");
  if(n("none")) parts.push(n("none") + " with no deeper way");
  if(n("mark")) parts.push(n("mark") + " for a buoy");
  if(n("time")) parts.push(n("time") + " not searched in time");
  // (said "at her floor" until 2026-10-14 - read as water at her floor's depth; Andy chose "the margin not kept")
  return "deep water first: " + f(total) + " with the margin not kept (" + parts.join(", ") + ")" + (soft ? "; " + softSay : "");
}
/** The Intent card's lines for deep water first: what was kept, and each stretch at her floor - where and why. A warning
 *  where one lies between her start and her end (margin water she has no need to start or end in). */
export function deepWhy(deep, fmt){
  const f = fmt || ((m) => Math.round(m) + " m");
  if(!deep) return [];
  const kept = "deep water first: kept " + deep.marginM + " m over her floor and " + deep.berthM
             + " m off charted rocks and shoal soundings";
  // (where the set's standoff left no deeper way by a river: deepFirst `softened`, one a leg, said wherever it is - the
  //  water held at the buffer, not a claim of where she ran: the review, 2026-11-24)
  const nS = deep.softened ? deep.softened.length : 0;
  const soft = nS ? [{t: "warn", s: "deep water first: in the set, the river's shallow water held at her buffer, " + f(deep.bufferM)
    + ", not the standoff, over " + nS + " leg" + (nS === 1 ? "" : "s") + ", " + f(deep.softened.reduce((s, r) => s + r.m, 0))
    + " in all - at the standoff no deeper way was found there; her floor's own hazards kept at the standoff, as before"}] : [];
  if(!deep.runs || !deep.runs.length) return [{t: "lane", s: kept + " the whole way"}, ...soft];
  const list = deep.runs.map((r) => f(r.m) + " " + (r.end ? DEEP_WHY[r.why] : "near " + latLonSay(r.at) + " - " + (DEEP_WHY[r.why] || r.why)));
  // (a stretch in a river's channel warns wherever it lies: margin water she has no deeper way out of, the length of
  //  the river - judged by where it ends, the same 9 km up the channel warned from a harbor berth and not from one in
  //  the river: the review of the river's channel first, 2026-11-23)
  const inside = deep.runs.some((r) => !r.end || r.channel || r.why === "channel");
  return [{t: inside ? "warn" : "lane", s: kept + " except " + deep.runs.length + " stretch" + (deep.runs.length === 1 ? "" : "es")
           + " with the margin not kept (her floor and buffer only), marked in orange on the chart: " + list.join("; ")}, ...soft];
}
/** The lane pass's result re-gated at `want` (every leg clear of the standoff, spliced with the standoff's own
 *  route where it is not) and re-pruned at it. The lane is kept wherever the gate did not have to abandon it.
 *  `unclear` (2027-01-02): where the gate gave the route up, the legs of what ships here that do not pass its law
 *  (routing.js gateUnclear: at `want`, and as the buffer's own gate asks the whole of it), and `unclearM`, the
 *  clearance they do not keep: the buffer, or `want`. 0 and null otherwise. The planners count such a route as
 *  one inside the standoff. */
export function keepStandoff(kr, fallback, ref, ko, want){
  const gate = (r) => {
    const g = gateLegClear(r.route, fallback, ref, ko, want, {floor: nogo.buffer});   // (a patch out of her start, at its own radius)
    const route = pruneStitch(g.route, ref, ko, want, {keep: r.keep, stubs: kr.stubs});   // (the marks' runs: see channelLaneRoute)
    // (a fallback the gate shipped with a leg that does not pass: asked again of what the prune left - channelLaneRoute's)
    const u = g.unclear > 0 ? gateUnclear(route, ref, ko, want, {floor: nogo.buffer}) : null;
    return {g, route, unclear: u ? u.legs.length : 0, unclearM: u ? u.m : null, keep: r.keep,
            v: markVerdicts(route, ref, kr.marks)};
  };
  let shipped = gate(kr), reach = !!(kr.how && (kr.how.reach || kr.how.natural));   // (a natural channel's lane is the reach lane's)
  const gave = (kr.how && kr.how.gaveWay) || [];    // (where the chart's lane gave way to a mark: kept through a relay, below)
  // ⚠ THE BUOYED REACH IS ASKED AGAIN OF THE ROUTE THAT SHIPS HERE. channelLaneRoute kept it only
  // where its route at the BUFFER was no worse for it - and the splices made here, at the
  // standoff, have no notion of a side: a green buoy that both the lane's route and the route
  // without it had on its proper hand at the buffer came back from this re-gate 15.5 m on her
  // WRONG hand with the lane, and on its proper hand without it (a 0.9 kn set at the DriX's
  // 5 m buffer). So the route without it is re-gated too, and ships where the laned one has a
  // mark wrong that it has right, or was abandoned where it was not.
  //   (... or, where a natural channel moved her, an OFFSHORE mark inside its berth that the route without the lane
  // gives its berth - as channelLaneRoute's own judge asks of the route at the buffer: the review, 2026-12-03.)
  //   (NOT ASKED AGAIN HERE, AND WRITTEN DOWN - README, the keep-right section's item 6: a natural channel's berth of
  // a DANGER. channelLaneRoute's judge asks it of the route as the lane stage finishes it; where this re-gate replaces
  // a leg of that route with a patch of the search's own (gateLegClear: pruned, not smoothed, from wherever the lane
  // left her) she is not on the route that ships without the lane - past the lane's own water as well as in it. In
  // the real-chart sweep of 2026-12-03, 643 routed plans, the most it came to was 6 m: a shoal patch off Honolulu
  // 35 m off, 41 m with Natural channels off, at a splice 190 m beyond the last sample the lane moved - both routes
  // stood over 50 m from it as the lane stage left them, and each was spliced once.
  // Shipping `plain` where the re-gated lane is the nearer would cost her the lane wherever it fired - an open call.)
  //   (Nor the judge's turn test, which was never asked here of a reach's lane: the same sweep ships 56 degrees at a
  // splice 11 m out of her start, and 48 and 49 degrees in a buoyed reach, on routes the judge had passed.)
  //   ⚠ AND A MARK IT LEAVES WRONG COSTS THE STRETCH NEAREST IT, NOT THE LANE (routing.js REACH_DROP_ROUNDS, ONE STRETCH
  // AT FAULT, 2026-12-04): the lane is laid again without the stretch nearest that mark (`kr.relay`, judged at the
  // buffer as every laying is) and re-gated here, and ships where the route without the lane is no worse than it - once:
  // a second mark wrong, or the gate abandoning it, and the route without the lane ships, as before. (A lane this
  // re-gate abandons is abandoned nowhere in particular, and is not kept, as before.)
  if(reach && kr.withoutReach){
    const plain = gate(kr.withoutReach);
    const worseOf = (s, k) => { const nat = !!(k.how && k.how.natural);
      return s.v.find((x, i) => plain.v[i] && plain.v[i].proper && (!x.proper || (nat && x.inside && !plain.v[i].inside))) || null; };
    const bad = worseOf(shipped, kr);
    if(bad || (shipped.g.abandoned && !plain.g.abandoned)){
      const k2 = bad && !shipped.g.abandoned && kr.relay ? kr.relay(bad.k.m, "standoff", bad.k.m.label || null) : null;
      const s2 = k2 && k2.withoutReach && k2.how && (k2.how.reach || k2.how.natural) ? gate(k2) : null;
      if(s2 && !s2.g.abandoned && !worseOf(s2, k2)){ shipped = s2; kr = k2; }
      else { shipped = plain; reach = false; }
    }
  }
  const {g, route} = shipped;
  // The marks are counted on THIS route: a splice has no notion of a side (see planNogoRoute).
  const mk = tallyMarks(shipped.v);
  // ⚠ A LANE THE GATE ABANDONED SHIPS THE SEARCH'S OWN ROUTE, and nothing the lane claimed is true of it.
  const lane = !!kr.lane && !g.abandoned;
  const h = kr.how || {};
  // ... and the chart's lane is measured on THIS route too (chartedRide), and not claimed where most of the water it
  // owns was crossed short of it: carried over from the buffer's route, "right of center in the charted channel" was
  // said of a re-gated route that crossed 225 of 350 m short of it, outside its port edge.
  const ride = lane && kr.chartOwn ? chartedRide(route, ref, kr.chartOwn) : null;
  const short = !!ride && ride.shortM > Math.max(2 * kr.chartOwn.STEP, 0.05 * ride.ownedM);
  const how = {pairs: lane && !!h.pairs, charted: lane && !!h.charted && (!ride || ride.shortM <= ride.ownedM / 2),
               narrow: lane && !!h.narrow, reach: lane && reach && !!h.reach, natural: lane && reach && !!h.natural,
               naturalCut: lane && reach && !!h.natural && !!h.naturalCut,   // (the natural lane rode a charted channel's line)
               // (the stretches the reach lane was left out of, where it ships - and they are a gap: ONE STRETCH AT FAULT.
               //  `kr.gapsBase`: its gaps but those, so a lane not kept here is not PARTIAL for stretches cut from it)
               reachCut: lane && reach ? (h.reachCut || []) : [],
               marks: mk, gaps: lane && ((kr.gapsBase != null ? kr.gapsBase : !!h.gaps) || g.splices > 0 || short
                                         || (reach && !!(h.reachCut && h.reachCut.length))),
               chartedShortM: ride ? ride.shortM : (h.chartedShortM || 0)};
  // (THE BUOY'S HAND IN THE CHART'S WATER, 2026-12-04 - routing.js channelLaneRoute: what placed the chart's lane, where
  //  it gave way to a mark, and each mark it governs judged again on THIS route, as the marks are above)
  how.chartedBy = how.charted ? (h.chartedBy || []) : [];
  how.chartWrong = lane ? chartWrongSaid(route, ref, kr.marks) : [];
  //  (a mark the lane gave way to that this re-gate leaves on its wrong hand is said wrong, not said given way to - wrong
  //  in the chart's lane, or wrong as the marks stage counts it: the review of phase 4, green 1 re-gated 0.5 m onto her
  //  starboard hand and still named given way to)
  const wrongHere = shipped.v.filter((v) => !v.proper).map((v) => ref.fromEN(v.k.m.e, v.k.m.n));
  const same = (a, b) => Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lon - b.lon) < 1e-7;
  how.gaveWay = lane ? gave.filter((g) => !how.chartWrong.some((c) => same(c, g)) && !wrongHere.some((c) => same(c, g))) : [];
  // ⚠ AND A LANE WITH NOTHING LEFT TO SAY OF IT IS NOT CLAIMED (the review, 2026-12-03). Where the reach's lane - or a
  // natural channel's - was all the lane a plan had, and the route without it is what ships (above), `lane` stood true
  // over a `how` with no kind of lane in it and no mark counted, and the banner worded that as "Keeping right: " and
  // stopped. That is no lane, and no banner. A mark counted on the route that ships - kept, or on its wrong hand - is
  // still something to say, and is said; and so is a lane some of whose route is NOT laned (`gaps`: the chart's lane
  // with its claim gone at this re-gate is PARTIAL, as it always was - the operator is told she is not keeping right
  // in water where she was to).
  const said = lane && (how.pairs || how.charted || how.narrow || how.reach || how.natural || how.gaps || mk.kept > 0 || mk.wrong > 0
                        || how.chartWrong.length > 0);
  return {route, lane: said, partial: said && (how.gaps || mk.wrong > 0 || how.chartWrong.length > 0), how, marks: kr.marks, keep: shipped.keep,
          unclear: shipped.unclear, unclearM: shipped.unclearM};
}
/** The model a plan's leg INTO `wp` is routed on when it is a survey's own leg (routePlan's `ropts.svKo`, keyed by the
 *  survey's id on the waypoint), or null - the chart's own. routePlan records it beside each leg it refuses
 *  (`unroutableSv`), so the page finds the reason on the model that refused it (asv.html planLegReasons). */
export function surveyLegKo(ropts, wp){
  const m = ropts && ropts.svKo;
  return m && wp && wp.sv != null && Object.prototype.hasOwnProperty.call(m, wp.sv) ? (m[wp.sv] || null) : null;
}
// Route an ENTIRE run plan clear of nogo: the approach from `start` (present
// position) to wp0, plus every inter-waypoint transit. Detour waypoints are
// inserted where a leg would cross land / a nogo zone. The APPROACH (a transit)
// keeps to the starboard side of any channel (Rule 9); survey-line legs are left
// on their planned track. `keepRightAll` (pure-transit routes) keeps every leg
// starboard. Returns the full routed list + any legs that couldn't be routed.
/**
 * `standoffM` (2026-09-26): the TRANSIT legs - every leg on a pure transit (keepRightAll), the
 * approach to the first waypoint otherwise - are routed at the guard's standoff first and at
 * the buffer only where the water will not allow it, counted in `insideStandoff` so the page
 * can say so. The legs BETWEEN a plan's waypoints keep the buffer: they are the punch's own
 * geometry, already built at the standoff where it matters (lines, leads, turns, and the hops
 * the same way as here), and re-routing a turn arc at the standoff it was built to would
 * mangle it.
 *
 * `transitAt` (2026-10-02, sequenced surveys phase 2): a Set of waypoint indexes whose INCOMING leg is a transit too -
 * the leg into each later survey (surveys.js surveyEntries). Routed exactly as the approach is: at the standoff where
 * the water allows, keeping right in a buoyed channel (Rule 9, Andy's call). Absent, nothing changes.
 *
 * `ropts.svKo` (2026-11-08): {surveyId: model} - A SURVEY'S OWN LEGS ON THE CHART AT THE WATER IT WAS CUT FOR. A survey
 * is punched at the lowest water predicted over its flight (asv.html readPunchLevel), and its lines and turns are cut
 * clear at that level; the hops between them were still routed here on the chart at the water NOW, so a hop routed near
 * high water ran over water that is shoal by the time she flies it. Each leg inside a survey - not the approach, not
 * the leg into a later survey: those are transits, routed on the chart at the water now - is routed on that survey's
 * model (the page's koAtLevel), at the buffer as before. A survey with no entry, a leg into a waypoint with no survey:
 * the chart's own. ⚠ NOT YET: a transit is flown when she gets there - the leg into a later survey after the surveys
 * before it, perhaps hours on - and is not judged at the water she will be in then.
 */
export function routePlan(start, wps, keepRightAll, standoffM, transitAt, ropts){
  const failedRead = chartFailedRefusal();             // a FAILED read routes nothing, not even straight (A3)
  if(failedRead) return {route: [], unroutable: [], ...failedRead};
  if(!nogo.ready || !start) return {route: wps.map(p=>({lat:p.lat,lon:p.lon})), unroutable:[], degraded:true};
  const ref=nogo.frame, ko=nogo.ko, buf=nogo.buffer;
  // THE TRANSIT LEGS ARE LAID ROUND THE VESSELS NOT UNDER WAY (passageKo, 2026-10-07); a pattern's own legs - its
  // coverage lines and the hops between them - are not: a moored ship reconfigures no survey (Andy, 2026-09-25).
  // (... and a traffic lane's flow ARMED on them - TRAFFIC LANES WITH THE FLOW, 2026-12-04, as planNogoRoute's - released
  //  only in an unread lane the plan starts in or has a waypoint in: keepouts.js armFlow)
  const tKo = Date.now();                              // (the read's age judged once, as planNogoRoute's: `aisStale` below)
  // (... and the buffer ARMED on it, as planNogoRoute's: keepouts.js armBuffer)
  const koT = armBuffer(armFlow(passageKo(ko, tKo), [ref.toEN(start), ...wps.map((p) => ref.toEN(p))]), buf);
  // (`ropts.search`: the suite's, in place of the search, as planNogoRoute's `opts.search`)
  const search = (ropts && ropts.search) || legPath;
  const out=[]; const unroutable=[], unroutableSv=[]; let prev={lat:start.lat, lon:start.lon};
  // (where the buffer's law alone shut an end of a leg in, the clause that says so, of the first such leg: shutInSay)
  let shutIn = null;
  // ANY leg riding a lane makes it true for the plan. Accumulated here rather than read
  // back afterwards: this runs channelLaneRoute once per leg, so a per-call flag would
  // report only whichever leg happened to be last.
  let lane = false, partial = false, insideStandoff = 0;
  // (legs of the routes that ship which the gate's law does not pass, the plan legs they lie on, and the least
  //  clearance one of them does not keep: planNogoRoute's `unclear` and `unclearM`, and routing.js gateLegClear)
  let unclear = 0, unclearLegs = 0, unclearM = null;
  const how = {pairs: false, charted: false, narrow: false, reach: false, natural: false, gaps: false,
               marks: {kept: 0, wrong: 0, stbd: 0, port: 0}};
  const dfs = [], runs = [];                                     // deep water first, each transit leg's (deepFirst)
  const cfs = {taken: [], refused: [], gainM: 0, dLenM: 0};       // channel first, each transit leg's (channelfirst.js)
  const aeRead = [];                                               // (... and the approaches' ends past the water read)
  const want = (standoffM > buf + 0.05) ? standoffM : buf;
  // WATCH CIRCLES on each transit leg (2026-12-03, watchcircles.js), in planNogoRoute's order: the circles at the standoff,
  // today's model at the standoff, the circles at the buffer, today's at the buffer - and the leg's stages on the model
  // it was laid on. A survey's own legs are not (a pattern's lines are the survey's).
  // (... a circle about her start or the plan's last waypoint a point, as planNogoRoute's: circleEnds)
  const koTC = circleEnds(circleKo(koT, buf, want), [ref.toEN(start), wps.length ? ref.toEN(wps[wps.length - 1]) : null]);
  const circledT = koTC !== koT && !!koTC.circleR && koTC.circleR.size > 0;
  const cRoutes = [], cPlain = [];
  let cClosed = 0, cSide = 0;
  // ⚠ EACH LEG'S MARKS ARE JUDGED ON THAT LEG'S OWN PART OF THE ROUTE THAT SHIPS, and every pass
  // counts - but ONE pass, of a mark beside the waypoint two legs share, is counted once (both
  // legs excused it there: `nearEnd`), and wrong if either leg's part leaves it wrong. Summed
  // as each leg said, a mark beside a waypoint, excused by both legs, was counted by neither (a
  // red 100 m on her wrong hand under "2 marks left to starboard, 2 marks left to port"); judged
  // instead by its first leg's hand against the nearest point of the WHOLE plan, an out-and-back
  // transit up a channel of singles - every mark on its proper hand both ways - read "6 marks
  // NOT left on the proper hand", and an approach whose survey lines ran back down the channel
  // the same (`legVerdicts`).
  const legVerdicts = [];
  // OPEN WATER FIRST on each transit leg (2026-10-14, openwater.js), as planNogoRoute does - `ropts.openWater`: "all" (the
  // approach and the leg into each later survey, a passage's sections) or "detours" (a DRAWN transit: the operator's own
  // line stands wherever it is clear; only a leg the router has to take round something takes the open water round it).
  // Default: "detours" for a pure transit (keepRightAll), "all" for a plan's transit legs. V.OPEN_WATER === false: off.
  const owMode = V.OPEN_WATER === false ? false : ((ropts && ropts.openWater) || (keepRightAll ? "detours" : "all"));
  // CHANNEL FIRST on each transit leg (2026-12-02, channelfirst.js), as planNogoRoute does - and on the same legs as open
  // water first, for its reason: a DRAWN transit's own line stands wherever it is clear, and only a leg the router has to
  // take round something is brought into a charted channel beside it. V.CHANNEL_FIRST === false: off.
  const cfMode = V.CHANNEL_FIRST === false ? false : ((ropts && ropts.openWater) || (keepRightAll ? "detours" : "all"));
  const owLegs = [];
  wps.forEach((wp, i)=>{
    const insideWas = insideStandoff;                            // (a leg is inside the standoff once, whatever put it there)
    const transit = keepRightAll || i===0 || !!(transitAt && transitAt.has(i));   // the legs the page routes itself
    // (a transit's model holds the vessels not under way; a survey's own leg is on its survey's water - `svKo`)
    const kSv = transit ? null : surveyLegKo(ropts, wp);
    let kL = transit ? koTC : (kSv || ko);
    let atStandoff = transit && want > buf + 0.05;               // ... and whether the leg was FOUND there
    // (with the watch circles drawn: today's model searched first, the circles' where it found a leg - legCircled)
    const viaC = transit && circledT;
    // (`told`: what the leg's last search said of its two ends, for a refusal - legPath's `opts.tell`)
    let told = {};
    let leg = viaC ? null : search(prev, wp, ref, kL, transit ? want : buf, {tell: told});  // the standoff first (2026-09-26)
    if(viaC){
      let f = legCircled(prev, wp, ref, koT, koTC, want, told);
      if(!f && want > buf){ told = {}; f = legCircled(prev, wp, ref, koT, koTC, buf, told); if(f){ insideStandoff++; atStandoff = false; } }
      if(f){ leg = f.leg; kL = f.ko; if(f.side) cSide++; }
    }
    else if(!leg && transit && want > buf){ told = {}; leg = search(prev, wp, ref, kL, buf, {tell: told}); if(leg){ insideStandoff++; atStandoff = false; } }
    if(!leg){
      // (the plan's own start is where it starts from: the vessel for an Upload or a Transit, a section's start for a passage)
      if(!shutIn) shutIn = shutInSay(told.law, buf, i === 0 ? "the start" : "a waypoint", "a waypoint", i === 0 ? undefined : "two waypoints") || null;
      unroutable.push([prev, {lat:wp.lat,lon:wp.lon}]); unroutableSv.push(kSv ? wp.sv : null);
      out.push({lat:wp.lat,lon:wp.lon}); prev=wp; return;
    }
    const routerLeg = leg, owChart = {box: nogo.bbox, unread: nogo.unread, edgeM: CHART_EDGE_M};
    let owEntry = null;
    if(transit && owMode && (owMode === "all" || leg.length > 1)){
      const ow = openWaterLeg(prev, wp, ref, kL, atStandoff ? want : buf, leg, {chart: owChart});
      owEntry = {leg: i, used: ow.used, why: ow.why, held: 0, lenM: ow.lenM ?? null, lenRouterM: ow.lenRouterM ?? null, clearM: ow.clearM ?? null,
                 ends: ow.ends ?? null};
      owLegs.push(owEntry);
      if(ow.used) leg = ow.leg;
    }
    let seg = [prev, ...leg];                       // prev … wp
    // Rule 9 keep-right applies to a TRANSIT: the approach out (leg 0), and every
    // leg of a pure-transit route (keepRightAll - Go-To, RTH, a drawn transit).
    //
    // ⚠ ROUTED DETOURS INSIDE A PLAN NO LONGER GET IT, and dropping that clause is
    // half of Andy's 2026-08-31 correction: "while running various survey patterns
    // the rule should not be considered." `leg.length>1` meant only "routeAround
    // inserted a detour here", which is as true between two coverage lines as
    // anywhere else - so a survey pattern's own inter-line hops were being laned.
    // The comment that stood here admitted the ambiguity it could not resolve ("at
    // Upload we can't tell a survey coverage line from a plain hop") and then
    // resolved it in the direction of APPLYING a rule of the road.
    //
    // It is resolved the other way now, and needs no new information: a plan that
    // is not a pure transit is a PATTERN, and the only leg of a pattern that is a
    // transit in Rule 9's sense is the approach to it. Coverage lines and the hops
    // between them stay on their planned track. (2026-10-02: a plan of several
    // surveys is several patterns, and the leg INTO each later one is that
    // pattern's approach - `transitAt`.)
    if(transit){                                    // the approach, a pure transit, and the leg into a later survey
      // ⚠ AND THE STANDOFF SURVIVES THE LANE PASS HERE TOO (2026-09-28), for planNogoRoute's reason: the lane, the
      // smoothing, the gate and the knot prune run at the BUFFER, and a transit leg found at the 19.5 m standoff came
      // out of them 6.3-14.1 m off a hull-sized block across it (tests/planner_guard_seam.js 7g). A leg found only at
      // the buffer - counted in insideStandoff - keeps the buffer's pass.
      // DEEP WATER FIRST on each transit leg, as planNogoRoute does (deepFirst): at the clearance the leg was found at.
      const found = atStandoff ? want : buf;
      const cfOn = cfMode && (cfMode === "all" || routerLeg.length > 1);
      const legEnds = {start: i > 0, end: i < wps.length - 1};
      const run = (p) => deepLanePass(p, ref, kL, found, (pth, kD) => {
        const kr0 = channelLaneRoute(pth, ref, kD, buf, {standoffM: atStandoff ? want : 0});   // see planNogoRoute
        return atStandoff ? keepStandoff(kr0, pth, ref, kD, want) : kr0;
      });
      const plainLeg = (lg) => ({...run([prev, ...lg]), cf: null});
      const entry = {search: (a, b) => legPath(a, b, ref, kL, found), chart: owChart, read: aeRead};   // (the seaward end: approachEntry)
      const passLeg = (lg) => (cfOn ? channelFirstPass([prev, ...lg], ref, kL, buf, found, run, (route, marks) => handVerdicts(route, ref, marks || [], legEnds), entry)
                                    : plainLeg(lg));
      const first = passLeg(leg);
      let {kr, df, cf} = first;
      // A BUOY OUTRANKS OPEN WATER (buoysOutrankOpenWater), as in planNogoRoute
      if(owEntry && owEntry.used){
        const owLeg = leg;
        const outrank = (P, pass) => buoysOutrankOpenWater(prev, wp, ref, kL, found, routerLeg, owLeg, P, pass,
                                                           (k) => handVerdicts(k.route, ref, k.marks || [], {start: i > 0, end: i < wps.length - 1}), owChart);
        const B = outrank({kr, df, cf}, passLeg);
        ({kr, df, cf} = B); leg = B.leg; owEntry.held = B.held;
        if(B.router){ owEntry.used = false; owEntry.why = "a buoy's proper hand"; }
        cf = channelGainShipped({kr, df, cf}, first.own || first, plainLeg, outrank, ref, kL);   // (as planNogoRoute)
      }
      if(df) dfs.push(df);
      if(cf){
        for(const t of cf.taken) cfs.taken.push({...t, leg: i});
        for(const r of cf.refused) cfs.refused.push({...r, leg: i});
        if(cf.taken.length){ cfs.gainM += cf.gainM || 0; cfs.dLenM += cf.dLenM || 0; }   // (what shipped: channelFirstPass)
      }
      seg = kr.route; if(kr.lane) lane = true; if(kr.partial) partial = true;
      // ⚠ A LEG WHOSE ROUTE THE GATE GAVE UP ON IS COUNTED, as planNogoRoute's: inside the standoff - once, where the
      // search found it only at the buffer too - and said with the least clearance such a leg does not keep.
      if((kr.unclear || 0) > 0){
        unclear += kr.unclear; unclearLegs++;
        unclearM = unclearM == null ? kr.unclearM : Math.min(unclearM, kr.unclearM);
        insideStandoff = insideWas + 1;
      }
      // (its margin water as it ships: from her position on the first leg, at its end on the last - else at a waypoint)
      if(df) for(const r of marginRuns(seg, ref, kL, found, df.ko.deep.soft))   // (as the leg was planned: softened)
        runs.push({...r, w1: out.length + r.v1 - 1,             // (the stretch's end in the plan's route: seg[k] is out[out.length + k - 1])
                   end: (r.end === "start" && i === 0) || (r.end === "end" && i === wps.length - 1) ? r.end : r.end ? "waypoint" : null});
      if(kr.how){
        for(const f of ["pairs", "charted", "narrow", "reach", "natural", "gaps"]) if(kr.how[f]) how[f] = true;
        if(kr.how.naturalCut) how.naturalCut = true;   // (said by the Intent card with `natural`: asv.html setPlanIntent)
        // (the stretches each leg's reach lane was left out of: routing.js ONE STRETCH AT FAULT - reachCutWhy says them)
        if(kr.how.reachCut && kr.how.reachCut.length) how.reachCut = (how.reachCut || []).concat(kr.how.reachCut);
        // (what placed each leg's chart lane, where it gave way to a mark, and a mark it governs left wrong: routing.js
        //  channelLaneRoute, THE BUOY'S HAND IS THE FINAL CHECK, 2026-12-04 - laneHow and chartHandWhy say them)
        if(kr.how.chartedBy && kr.how.chartedBy.length) how.chartedBy = [...new Set([...(how.chartedBy || []), ...kr.how.chartedBy])];
        if(kr.how.gaveWay && kr.how.gaveWay.length) how.gaveWay = (how.gaveWay || []).concat(kr.how.gaveWay);
        // (each leg's marks in the chart's lane judged with its waypoints as the marks stage's are - a mark beside a
        //  waypoint between two legs counted, not excused - and a mark two legs both judge said once: the review of phase 4)
        const cw = kr.lane ? chartWrongSaid(seg, ref, kr.marks || [], {start: i > 0, end: i < wps.length - 1}) : [];
        for(const c of cw) if(!(how.chartWrong || []).some((q) => Math.abs(q.lat - c.lat) < 1e-7 && Math.abs(q.lon - c.lon) < 1e-7))
          how.chartWrong = [...(how.chartWrong || []), c];
        if(cw.length) partial = true;
      }
      // (a mark too near this leg's start or end is counted where that end is a waypoint between two of its legs - not
      // at the transit's own start, the vessel's position, nor at its last waypoint: see markPassRoute's `reach`)
      legVerdicts.push({leg: i, v: markVerdicts(seg, ref, kr.marks || [], {start: i > 0, end: i < wps.length - 1})});
      if(kL === koTC) cRoutes.push(seg); else { cPlain.push(seg); cClosed++; }   // (the circles: what the plan says)
    }
    for(let k=1;k<seg.length;k++) out.push({lat:seg[k].lat, lon:seg[k].lon});
    prev = wp;
  });
  const passes = [];
  legVerdicts.forEach((L, a) => {
    const before = legVerdicts[a - 1], seam = before && before.leg === L.leg - 1;
    for(const e of L.v){
      const twin = seam && e.k.nearStart ? before.v.find((f) => f.k.m === e.k.m && f.k.nearEnd) : null;
      if(!twin){ passes.push(e); continue; }
      if((!e.proper && twin.proper) || (e.proper === twin.proper && Math.abs(e.x) < Math.abs(twin.x))) Object.assign(twin, e);
    }
  });
  if(legVerdicts.length){
    how.marks = tallyMarks(passes);
    if(how.marks.kept) lane = true;
    if(lane && how.marks.wrong) partial = true;
  }
  // A plan is only fully laned if EVERY laned leg was: one partial leg makes the plan
  // partial, the same way one laned leg makes it laned.
  // ⚠ AND THE WHOLE ROUTE IS JUDGED AGAINST THE BOX THE CHART WAS READ OVER (beyondChart): every leg, the survey's own
  // included, since a survey line over water nobody read is no more checked than a transit over it. `uncharted` is null
  // or what beyondChart found; the route is still returned, and the page refuses it (doTransit, doUpload).
  const uncharted = beyondChart([{lat: start.lat, lon: start.lon}, ...out], nogo.bbox, undefined, nogo.unread);
  return {route: out, unroutable, lane, partial, how, insideStandoff, unclear, unclearLegs, unclearM, standoffM: want, bufferM: buf,
          shutIn,                                            // (null, or why the first leg with no route has none: shutInSay)
          uncharted, openWater: owLegs,
          moored: mooredPassed([{lat: start.lat, lon: start.lon}, ...out], ref, koT.moored),
          aisStale: passageAisStale(tKo),                   // (a read of the vessels too old to lay round, said: planNogoRoute's)
          special: specialSaid([{lat: start.lat, lon: start.lon}, ...out], ref, ko),
          precaution: precautionSaid([{lat: start.lat, lon: start.lon}, ...out], ref, ko),
          flow: flowSaid([{lat: start.lat, lon: start.lon}, ...out], ref, koT),
          circles: circlesSaid(cRoutes, cPlain, ref, koTC, cClosed, cSide),
          deep: dfs.length ? deepSaid(dfs, runs) : null,
          // (channel first: every transit leg's together - what it gained and cost only where a stretch stands)
          channel: cfs.taken.length ? cfs : cfs.refused.length ? {taken: [], refused: cfs.refused} : null,
          approachRead: aeRead.length ? aeRead : null,   // (an approach's end past the water read: asv.html planInsideChart)
          // (beside `unroutable`, in its order: the survey whose own chart refused each leg, or null - the chart's own.
          //  Only with survey charts handed in, so a plan routed without them answers exactly as it always did.)
          ...(ropts && ropts.svKo ? {unroutableSv} : {})};
}

// ── A PORT'S SECTION JOINS THE PASSAGE LINE JUST OUTSIDE THE HARBOR (Andy, 2026-10-15) ─────────────────────────────────
// "The passage planning works pretty well, but it's a bit messy. The GOTO should not need to parallel the passage line for
// such a great distance. Generally speaking the goto should meld into the passage path just outside the harbor marker buoy
// 2KR and meld into the passage line at the near bend to the long straight passage northeast. Again, generalize this for
// future reference in other harbors." A section that leaves or makes a port was planned as one Go-To to its end (8df6ab6:
// the coarse route's harbor points made her weave), and its open-water search kept up to 1.4 km off the passage line the
// whole way: replayed on his New Castle -> Portland section 1, 15.2 km of 22 more than 300 m off it.
//   NOW the harbor alone is the Go-To's: she joins the passage line at its JOIN POINT - walking the line out from the
// port, the first of its points that is
//   * outside the harbor: at least JOIN_HARBOR_M from the port (the port's circle is the coarse search's guess, and
//     Portland's line has a blocked stretch 3.6 km out);
//   * in clear water: at least JOIN_CLEAR_M from every danger, its buoys aside (open water's own rule: a buoy is passed
//     close by design, openwater.js);
//   * the start of the long run: no turn of JOIN_TURN_DEG or more for JOIN_RUN_M (or the rest of the line) - "the near
//     bend to the long straight passage";
//   * with the stretch beyond it clear at the transit standoff;
// and from there she follows the line as drawn, turning only where it turns. The line is first SIMPLIFIED: the coarse
// route steps cell to cell, and a staircase of 130 m steps is not a turn (JOIN_SIMPLIFY_M; every point kept is one of
// its own). Picked by his words, not a buoy: 2KR's line passes 760 m north of it, and the buoy nearest the line past it is
// West Sister Buoy 2, a ledge mark beyond the bend. Measured (scratchpad harbor/join_rule.cjs) on six port sections of his
// three passages: New Castle's bend picked (3.5 km out), the line followed (at most 425 m of each more than 300 m off it),
// within 250 m of a danger about the same or less at four of them, more at New Castle's two exits, where the line runs
// nearer the ledges than the Go-To did.
export const JOIN_SIMPLIFY_M = 150;
export const JOIN_HARBOR_M = 3000;
export const JOIN_CLEAR_M = 200;
export const JOIN_RUN_M = 3000;
export const JOIN_TURN_DEG = 20;

/** A polyline simplified (Douglas-Peucker in a local plane): every point kept is one of `pts`, no dropped point
 *  farther than `tolM` from the line kept, its two ends always kept. */
export function simplifyLine(pts, tolM){
  if(!pts || pts.length < 3) return (pts || []).slice();
  const o = pts[0], kx = M_PER_DEG_LAT * Math.cos(o.lat * Math.PI / 180);
  const P = pts.map((p) => ({x: (p.lon - o.lon) * kx, y: (p.lat - o.lat) * M_PER_DEG_LAT}));
  const keep = new Array(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack = [[0, pts.length - 1]];
  while(stack.length){
    const [i, j] = stack.pop();
    const ax = P[i].x, ay = P[i].y, dx = P[j].x - ax, dy = P[j].y - ay, L2 = dx * dx + dy * dy;
    let best = -1, bi = -1;
    for(let m = i + 1; m < j; m++){
      const t = L2 ? Math.max(0, Math.min(1, ((P[m].x - ax) * dx + (P[m].y - ay) * dy) / L2)) : 0;
      const d = Math.hypot(P[m].x - ax - dx * t, P[m].y - ay - dy * t);
      if(d > best){ best = d; bi = m; }
    }
    if(best > tolM){ keep[bi] = true; stack.push([i, bi], [bi, j]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** The index in `line` (sailed OUT from `port`, line[0] its port end) of its join point, or -1: see above. */
export function joinIndex(line, port, frame, ko, standoffM){
  const isBuoy = (q) => q.kind === "a channel buoy" || /^Buoy_/.test(q.cls || "");
  const dangers = {...ko, points: (ko.points || []).filter((q) => !isBuoy(q))};
  const turn = (i) => Math.abs(((azTo(line[i], line[i + 1]) - azTo(line[i - 1], line[i]) + 540) % 360) - 180);
  const total = [0];
  for(let i = 1; i < line.length; i++) total.push(total[i - 1] + distTo(line[i - 1], line[i]));
  for(let i = 1; i < line.length - 1; i++){
    if(distTo(port, line[i]) < JOIN_HARBOR_M) continue;
    if(clearanceM(frame.toEN(line[i]), dangers, JOIN_CLEAR_M + 1) < JOIN_CLEAR_M) continue;
    let run = 0;
    for(let j = i + 1; j < line.length; j++){
      run += total[j] - total[j - 1];
      if(j < line.length - 1 && turn(j) >= JOIN_TURN_DEG) break;
    }
    if(run < Math.min(JOIN_RUN_M, total[line.length - 1] - total[i])) continue;
    if(!legClear(line[i], line[i + 1], frame, ko, standoffM)) continue;
    return i;
  }
  return -1;
}

/**
 * A PORT'S SECTION'S POINTS: `line` is the section as the coarse plan drew it ([from, ...via, to]), `ends` {from, to} the
 * port at each end (or null). The simplified line between the join points - from the start's port's join (or its start)
 * to the end's port's join (or its end) - its own two ends left out: the turning points the section is planned through,
 * in the order she sails them. null when an end at a port has no join point, or the two joins cross: the section is
 * then planned as ONE Go-To to its end.
 */
export function passageJoinVia(line, ends, frame, ko, standoffM){
  const simp = simplifyLine(line, JOIN_SIMPLIFY_M);
  let a = 0, b = simp.length - 1;
  if(ends && ends.from){ a = joinIndex(simp, ends.from, frame, ko, standoffM); if(a < 0) return null; }
  if(ends && ends.to){
    const j = joinIndex(simp.slice().reverse(), ends.to, frame, ko, standoffM);
    if(j < 0) return null;
    b = simp.length - 1 - j;
  }
  if(a > b) return null;
  return simp.slice(Math.max(a, 1), Math.min(b, simp.length - 2) + 1).map((p) => ({lat: p.lat, lon: p.lon}));
}
