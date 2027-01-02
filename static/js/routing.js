/* ========================================================================
 * ⚠⚠ ASV OWNS THIS FILE NOW (2026-09-04). DO NOT RE-VENDOR IT.
 *
 * Andy, 2026-08-31: "stop updating other projects. We concentrate only on ASV
 * Console moving forward. There may be components of other projects that we
 * pull over." The flow is ONE WAY: asv_core is a place to pull FROM, never a
 * place this repo writes back to. The vendor header below is kept for
 * PROVENANCE -- it records where this body came from -- and its instruction is
 * now wrong for this repo, in the same dangerous way it was already wrong for
 * keepouts.js and core_turns.js:
 *
 *   ⚠ RUNNING `python tools/vendor.py` IN THE asv_core REPO WOULD OVERWRITE
 *     THIS FILE AND SILENTLY DELETE A SAFETY FIX. This copy carries
 *     gateLegClear's ENDPOINT EXEMPTION, narrowed so it waives a block near an
 *     endpoint only when that endpoint is ITSELF inside the buffer -- see the
 *     note on the function. Measured before the change: across 475 Go-To routes
 *     from one spawn at New Castle the obstacle search never shipped a fouling
 *     leg, and ONE shipped route passed 0.47 m from a charted pier with a 3 m
 *     buffer set, because the block happened to fall 5.8 m from a destination
 *     that had 3.45 m of clear water round it.
 *
 * A `--check` over there that reports this file as DRIFTED is CORRECT, and is
 * not something to "fix" by re-vendoring.
 *
 * ⚠ AND SINCE 2026-10-03/04 IT CARRIES LANE STAGES asv_core DOES NOT HAVE:
 *     `chartOwnership` / `chartedChannelLane` / `chartedRide` - the Rule 9 lane
 *       across a CHARTED fairway or dredged area, measured on the chart's own
 *       polygon, run LAST and overriding only the water it rides, and what it
 *       delivered measured on the route that ships;
 *     `markPassRoute` / `marksKept` - lateral marks in water the chart does not
 *       ride, each left on its proper hand, a buoy kept to starboard passed close;
 *   with `buoyChannelLane` returning the stretch it rode (`laned`, `others`; its
 *   capture is as it was), `smoothTrack` and `pruneStitch` taking a `keep` list,
 *   and `channelLaneRoute` returning `how`, `marks` and `keep` beside `lane` and
 *   `partial`. Covered by tests/enc_channel.js and tests/buoy_lane.js.
 * ========================================================================
 *
 * VENDORED FROM asv_core -- DO NOT EDIT THIS COPY.
 *
 *   source : asv_core_js/routing.js
 *   sync   : python tools/vendor.py            (from the asv_core repo)
 *   verify : python tools/vendor.py --check    (fails if this copy drifted)
 *
 * NO ABSOLUTE PATH APPEARS ABOVE, AND THAT IS DELIBERATE. Two of these repos
 * publish scrubbed PUBLIC mirrors, and Transit's exporter ABORTS on anything
 * matching [A-Z]:\Claude -- absolute paths name private sibling projects and
 * point a cloner at a drive they do not have. A header naming a path would be
 * publish-safe only for as long as somebody maintained a substitution rule for
 * it in each exporter separately. Naming the repo instead is safe by
 * construction, in every consumer, including ones that do not exist yet.
 *
 * A copy rather than an import because this repo has to stand on its own: it is
 * a separate repository, and this file is opened by path rather than imported
 * as a package. The old trade was drift -- a vendored file did not follow its
 * source, which is how the estate grew three copies of currents.py. The --check
 * above removes that trade: this copy cannot diverge without failing a suite.
 *
 * THIS CONSUMER, SPECIFICALLY:
 * THIS CONSOLE IS WHERE THE LAYER CAME FROM -- WorldView's router.js says so
 * in its own header -- and the bodies came back MEASURED. passage.js against
 * WorldView's router.js + channel.js, both handed this console's flat frame
 * and the SAME keep-out model object, 2026-08-20: all fourteen shared
 * symbols at 0.000e+0 m. snapClearLL over 300 cases (187 moved, 113
 * refused), routeAround/routeAroundSeg over six legs plus nine margin and
 * maxDim overrides, legPath through its escalation ladder, pruneStitch,
 * smoothTrack, both lane producers, gateLegClear with `abandoned` and
 * `splices` agreeing, channelLaneRoute end to end, and both survey channel
 * rules.
 *
 * ⚠ AND THOSE ZEROS WERE TRUE BUT LUCKY. A SHARED NAME IS NOT A SHARED
 * QUANTITY: `distTo` is the FLAT model here and VINCENTY in WorldView, a
 * steady 0.278 % apart, and `azTo` up to 0.120 deg. The shared bodies call
 * both -- legPath's escape ring filters and sorts by distTo, pruneStitch
 * folds past 150 deg of azTo -- and the gap changes 92 of 20,000 keep/drop
 * calls and 3.0 % of orderings. The fixture never landed near a threshold.
 * So planeFrame now carries this console's OWN distTo and azTo, the shared
 * bodies call frame.distTo, and nothing here moves.
 *
 * WHETHER THIS ROUTER SHOULD KEEP MEASURING FLAT IS A SEPARATE QUESTION AND
 * AN OPEN ONE. The flat model is 0.278 % short of the true distance;
 * adopting Vincenty would move real routes on the water, so it is not a
 * change to make as a side effect of an extraction.
 *
 * THE LANE PRODUCERS RETURN THEIR FLAGS NOW. buoyChannelLane and
 * narrowChannelLane wrote `sea.laneUsed` / `sea.lanePartial` here -- a
 * module-level scratch flag set by three producers and read by one
 * consumer -- where WorldView returns {path, used, partial}. The core takes
 * the returned form; passage.js mirrors it back into `sea.*` at the one
 * seam so nothing that reads that state goes stale.
 *
 * V.CHANNEL_REACH_M IS opts.channelReachM. Same number, same meaning, same
 * is-a-maximum-never-a-substitute rule; passage.js passes it through.
 *
 * NOT ADOPTED: regionOrder, buoyageNote, junctionKnot, pruneJunctionKnots,
 * planNogoRoute and routePlan stay here. The first four exist in WorldView
 * too (in mission.js) but pruneJunctionKnots genuinely DIFFERS -- it takes
 * an injected `clear` predicate there and a keep-out model here -- so the
 * mission layer is a merge to decide, not the next vendoring.
 *
 * Edit the core file and re-run the sync. Everything below is verbatim.
 */

/**
 * asv_core · routing — turning a request for a passage into a lawful waypoint list.
 *
 * `keepouts.js` answers "may the vessel be here". This answers "then how does it
 * get from here to there", and "which side of the channel does it keep to on the
 * way" — the obstacle search and the COLREGS Rule 9 lane, which are mutually
 * recursive and therefore one module:
 *
 *   `routeAround(A, B, frame, ko, buf)`   A* around the keep-outs, rasterized
 *   `routeAroundSeg(...)`                 the same, split so a long leg keeps a fine grid
 *   `legPath(A, B, frame, ko, buf)`       the escalation ladder, or null
 *   `pruneStitch(full, frame, ko, buf)`   drop a vertex whose neighbors connect clear
 *   `channelLaneRoute(path, frame, ko, buf)`  the whole Rule 9 pipeline
 *
 * ─ WHY THIS FILE EXISTS ─
 *
 * Both consoles had this layer. Measured 2026-08-20 BEFORE the move, ASV's
 * `passage.js` against WorldView's `router.js` + `channel.js`, both handed ASV's
 * flat frame and the SAME keep-out model object, every one of the fourteen
 * shared symbols agreed at 0.000e+0 m: snapClearLL over 300 cases (187 moved,
 * 113 refused), routeAround and routeAroundSeg over six legs plus nine
 * margin/maxDim overrides, legPath through its escalation ladder, pruneStitch,
 * smoothTrack, both lane producers, gateLegClear (with `abandoned` and `splices`
 * agreeing), channelLaneRoute end to end, and the two survey channel rules.
 *
 * ─ ⚠ AND THE ZEROS WERE TRUE BUT LUCKY, WHICH IS THE FINDING ─
 *
 * A SHARED NAME IS NOT A SHARED QUANTITY. These bodies call `distTo` and `azTo`,
 * and the two consoles mean different functions by them: ASV's are the FLAT
 * model, WorldView's are Vincenty on the ellipsoid. At Lewes they disagree by a
 * steady 0.278 % — 4.4 m at 1600 m and 22.5 m at 8100 m, the widest margin the
 * search uses — with `azTo` up to 0.120° apart. That is not noise at these
 * thresholds:
 *
 *   `legPath` escape-ring keep/drop      92 of 20,000 decisions differ
 *   `legPath` escape-ring best-first     118 of 4,000 top-six orderings differ
 *   `pruneStitch` 150° fold test         11 of 20,000
 *   `gateLegClear` within-2·buf exemption  9 of 20,000
 *
 * The fixture simply never landed near a threshold. So a core that IMPORTED one
 * of the two would silently move the other console's routing, and no
 * differential built from ordinary legs would report it.
 *
 * THE METRIC THEREFORE TRAVELS WITH THE FRAME, exactly as the plane does. Every
 * call here is `frame.distTo(...)` / `frame.azTo(...)`, and each console supplies
 * its own — which is what let the divergence be seen at all.
 *
 * ✓ AND ANDY THEN RULED "standardize" (2026-08-20). Both `planeFrame` and
 * `tangentFrame` now supply the TRUE pair, `geodesicDistanceM` and
 * `geodesicBearingDeg` — literally the same core functions, not merely close —
 * so a route search asks the same question in both consoles.
 *
 * ⚠ THE FRAME STILL CARRIES IT, AND THAT IS NOT VESTIGIAL. Two values agreeing
 * today is not a reason to hard-wire one of them: carrying the metric is what
 * made the divergence visible, and it is what lets tests/routing.py probe this
 * design with a deliberately absurd metric. A frame claiming every turn is 0°
 * must stop `pruneStitch` folding; if these calls ever became imports again,
 * that check is the only thing in the estate that would notice.
 *
 * ⚠ AND ASV'S PLANE IS STILL FLAT WHILE ITS METRIC IS NOW TRUE — 0.278 % apart,
 * on purpose. A point placed r meters out through `fromEN` measures 0.9972·r by
 * `frame.distTo`. Safe because of WHERE the metric is used here: the escape-ring
 * filter and sort, the 60° fold, the within-2·buf exemption. All three are
 * HEURISTICS — which candidate to prefer, which vertex to drop, which block to
 * excuse. NOT ONE IS A CLEARANCE BOUND: every route is still proved by
 * `legClear`, which works in the plane through `toEN` and never reads the metric.
 *
 * ─ WHAT IS NOT HERE ─
 *
 * `makeRouter`, `surveyChannels`, `laneLeg` and `laneRouter` are WorldView's:
 * they take its `model` object and share one time budget across a mission.
 * `regionOrder`, `junctionKnot`, `pruneJunctionKnots`, `planNogoRoute` and
 * `routePlan` are the MISSION layer, and `pruneJunctionKnots` genuinely differs
 * between the consoles (an injected `clear` predicate against a passed model),
 * so it is a merge to decide rather than a body to move.
 *
 * ─ THE INVARIANT EVERYTHING RESTS ON ─
 *
 * THE RASTER IS CONSERVATIVE: it over-approximates the keep-outs and never
 * under-approximates. That is what makes a raster-clear shortcut genuinely
 * clear, and why the string-pull may trust it instead of re-testing exactly.
 * Break the dilation, drop the polygon edge stamps, or let A* cut a diagonal
 * corner, and the guarantee is gone while every route still looks plausible.
 */

// The planar primitives come from the geometry module and the keep-out behavior
// from the keep-out one, rather than everything through the latter's re-export.
// `./geometry.js` and `./keepouts.js` both resolve to the core copy in either
// destination -- WorldView's vendored `core/` dir keeps the natural names, and
// ASV's flat layout renames them to `core_*` while its own `geometry.js` and
// `chart.js` re-export from those. tests/geometry.py asserts that hop BY IDENTITY.
import { inBB, pinp, segSamplesEN } from './geometry.js';
import {
  blocked, legClear, legClearEN, firstBlockAlong, clearanceM, legCrosses, legCrossesEN, lessBlockers,
  extendCenterline, systemCenterline, channelPolys, deepSoftAt, TRACK_HALF_MAX_M, flowDirOk,
} from './keepouts.js';
import { stampSeg, dilateGrid, rasterKeepouts } from './raster.js';
// A MARK IS NOT A WALL - a lateral mark, and a safe-water mark (2026-12-03, aids.js).
import { markNotWall } from './aids.js';
/** The model's safe-water marks (ko.aids, keepouts.js; 2026-12-03). */
const safeAids = (ko) => ((ko && ko.aids) || []).filter((a) => a.role === 'safe-water');

export { stampSeg, dilateGrid, rasterKeepouts };

/**
 * Sub-leg length for a long transit.
 *
 * The grid spans the whole A–B box at a cell capped by `maxDim`, so past a few
 * kilometers the cell coarsens until it can no longer thread a channel. Split a
 * long leg into fine-grid-sized pieces, route each, and stitch.
 */
export const SEG_LEN_M = 2200;

/** A* heuristic weight: greedier search, near-optimal detour, far fewer nodes. */
const HEURISTIC_WEIGHT = 1.6;

/** Bound on a no-path search, so an unroutable leg fails fast instead of hanging. */
const POP_CAP = 900000;

/** Default grid dimension cap — the cell coarsens only when the region is huge. */
const MAX_DIM = 1400;

/** The margin of the widest region `legPath` searches: meters beyond the box of the leg's two ends. */
const WIDEST_M = 8100;

/**
 * The grids the widest region is asked on again where POP_CAP ended its search (`legPath`'s `region`): cells along
 * the grid's longer side, after the 2000 it is asked on first. Each has a quarter of the cells of the one before,
 * so the same cap covers four times the water. The cap counts every cell taken off the queue, and a cell is taken
 * off once for each shorter way found to it (about twice a cell, measured on a chart), so a grid's size is no
 * promise that its search ends by itself: the one 500 a side, 250,000 cells at most, has not been seen to reach the
 * cap. Nothing coarser is asked: 250 a side found no way for one of the two recorded returns that 500 a side routed.
 */
const COARSER_DIMS = [1000, 500];

// ── Occupancy raster ────────────────────────────────────────────────────────

// ── The search ──────────────────────────────────────────────────────────────

/** The course of each of routeAround's eight moves (its `nb`, in that order), degrees true. */
const NB_BRG = [90, 270, 0, 180, 45, 135, 315, 225];
/**
 * TRAFFIC LANES WITH THE FLOW, ON THE SEARCH'S GRID (keepouts.js armFlow, 2026-12-04): each cell's moves, a bit for each
 * of the eight (NB_BRG's order) - set where a move that way keeps the rule in every flow area the cell is in or within a
 * cell of (rasterKeepouts' own fill and dilation, at no buffer: a cell a lane's edge passes near is held to the lane, so
 * a run of the search's own cells keeps the rule wherever the exact test asks it, legClearEN). Null where `flow` has no
 * area over the grid.
 *   ⚠ EACH AREA FILLED IN ITS OWN WINDOW OF THE GRID (the review, 2026-12-04): its box and FLOW_RASTER_PAD cells about
 * it, on the grid's own cells. Filled over the whole grid - a fill, a dilation and a pass for each group of areas - it
 * cost 25-55 ms a group on every search, 124-661 ms a search on grids 1400-2000 cells a side, wherever the lanes lay.
 */
const FLOW_RASTER_PAD = 3;
export function flowRaster(flow, W, H, x0, y0, cell) {
  if (!flow || !flow.areas || !flow.areas.length) return null;
  let fm = null;
  for (const c of flow.areas) {
    const gx0 = Math.max(0, Math.floor((c.bb.x0 - x0) / cell) - FLOW_RASTER_PAD);
    const gy0 = Math.max(0, Math.floor((c.bb.y0 - y0) / cell) - FLOW_RASTER_PAD);
    const gx1 = Math.min(W - 1, Math.ceil((c.bb.x1 - x0) / cell) + FLOW_RASTER_PAD);
    const gy1 = Math.min(H - 1, Math.ceil((c.bb.y1 - y0) / cell) + FLOW_RASTER_PAD);
    if (!(gx0 <= gx1 && gy0 <= gy1)) continue;
    let m = 0;
    for (let k = 0; k < 8; k++) if (flowDirOk(NB_BRG[k], c)) m |= 1 << k;
    const w = gx1 - gx0 + 1, h = gy1 - gy0 + 1, g = new Uint8Array(w * h);
    rasterKeepouts(g, w, h, x0 + gx0 * cell, y0 + gy0 * cell, cell, { polys: [{ ring: c.ring, bb: c.bb }], lines: [], points: [] }, 0);
    if (!fm) fm = new Uint8Array(W * H).fill(255);
    for (let y = 0; y < h; y++) {
      const r = (gy0 + y) * W + gx0, q = y * w;
      for (let x = 0; x < w; x++) if (g[q + x]) fm[r + x] &= m;
    }
  }
  return fm;
}

/**
 * Route a blocked transit A→B around the keep-outs.
 *
 * @returns {Array|null} intermediate waypoints in lon/lat, EXCLUDING A and B —
 *   the shape `punchOut`'s `routeAround` option wants — or null when no clear
 *   route exists in a bounded region, in which case the transit stays flagged.
 *
 * `tell` (optional): an object the search writes how it ended on. `tell.cut` is set true where POP_CAP ended it
 * with cells still to look at. Such a search has not shown that the region holds no way; it stopped looking, and
 * `legPath` asks its widest region again on a coarser grid. `tell.law` is what the two snaps came to (below):
 * `startTaken` (`goalTaken`) where a cell was taken for the start (the goal), and `start` (`goal`) where none was
 * taken though cells were passed over that the gate's law alone refused.
 *
 * `ko.bufferM` (keepouts.js armBuffer): the operator's keep-clear buffer, armed on the model by a planner. Where
 * `buffer`, this search's margin, is a standoff above it, the leg out of an endpoint inside the standoff keeps the
 * law of a gate given that buffer as its floor (gateLegClear `opts.floor`).
 */
export function routeAround(A, B, frame, ko, buffer, marginOv, maxDimOv, cellDivOv, tell) {
  const ae = frame.toEN(A), be = frame.toEN(B);
  let x0 = Math.min(ae.e, be.e), x1 = Math.max(ae.e, be.e);
  let y0 = Math.min(ae.n, be.n), y1 = Math.max(ae.n, be.n);

  // Region = the A–B box plus a BOUNDED swing margin. It deliberately does not
  // scale with the whole transit length: that made the cell coarsen until it
  // could no longer thread a channel, and long legs got wrongly refused.
  // `marginOv`/`maxDimOv` are `legPath`'s escalation retries asking for a wider
  // window when the default cannot round a large landmass.
  const dist = Math.hypot(be.e - ae.e, be.n - ae.n);
  const margin = marginOv || Math.max(40, buffer * 4, Math.min(dist, 900));
  x0 -= margin; x1 += margin; y0 -= margin; y1 += margin;

  // `cellDivOv` (deep water first's search, passage.js DEEP_CELL_DIV): the cell a smaller share of the buffer than half -
  // at half, an 18 m standoff gridded the 40 m it leaves of a 76 m river channel at 9 m, and where the channel ran
  // diagonal to the grid its free cells did not join (no step cuts a blocked corner, below).
  const maxDim = maxDimOv || MAX_DIM;
  const cell = Math.max(3, buffer / (cellDivOv || 2), (x1 - x0) / maxDim, (y1 - y0) / maxDim);
  const W = Math.floor((x1 - x0) / cell) + 1, H = Math.floor((y1 - y0) / cell) + 1;
  if (W < 2 || H < 2) return null;

  const EX = (gx) => x0 + gx * cell;
  const NY = (gy) => y0 + gy * cell;
  const blk = new Uint8Array(W * H);
  rasterKeepouts(blk, W, H, x0, y0, cell, ko, buffer);
  // (a traffic lane's flow, where a planner armed it: the moves each cell allows - flowRaster)
  const fm = ko.flow ? flowRaster(ko.flow, W, H, x0, y0, cell) : null;

  // Start and goal may themselves sit in the buffer — a vessel alongside a
  // dock, or a line end at marginal charted depth. Snap to the nearest free
  // cell rather than refusing; the route's job is to lead it out.
  // ⚠ AND NOT ACROSS A CHARTED EDGE (the 2026-10-16 review, finding 1). The nearest free cell can lie on the FAR
  // side of the pier she is moored to - a pier drawn as a LINE stamps one cell wide - and the first free cell in
  // row-major order was taken, so the first leg ran straight across the pier. A free cell is taken only when the leg
  // from the endpoint to it crosses no edge (legCrossesEN); the order is as it was, so a snap that never crossed
  // anything is the cell it always was. None within reach, and the endpoint is unroutable at this rung (the ladder
  // goes on; refused at every rung, the leg is refused rather than routed across).
  // ⚠⚠ AND AN ENDPOINT CLEAR AT THE BUFFER IS JOINED TO ITS CELL BY A LEG CLEAR AT THE BUFFER (the review of
  // 2026-11-29, finding 1). The raster over-approximates, so the cell a CLEAR endpoint falls in can be blocked, and the
  // free cell taken in its place lay up to snapR cells off - the leg between them was neither the search's own path nor
  // asked (the string-pull below takes a leg between consecutive points as it was). routeAroundSeg's split points,
  // cleared by snapClearLL, met it whenever their cell was blocked: measured, a survey hop's 38.6 m leg 2.81 m off land
  // at a 10 m buffer, shipped with no gate. Such an endpoint takes only a cell whose leg from it is legClearEN at the
  // buffer; none within reach, and it is unroutable at this rung, as above. An endpoint INSIDE the buffer - a vessel
  // alongside - is led out as before, across no edge (its leg cannot be clear at the buffer: it starts inside it).
  // (Each radius asks only its own ring: a cell inside it was asked at a smaller radius and refused, so the cell taken,
  // first in row-major order of the first radius with one, is the cell the whole square's walk took.)
  // ⚠⚠ AND ONE INSIDE IT NO NEARER WHAT BLOCKS IT THAN IT IS (the adversarial review of that repair, 2026-11-29: F2).
  // Asked only to cross no edge, and the ring walked from its south-west corner, the leg out of an endpoint 1.8 m off
  // the end of a pier drawn as a line ran round the pier's end 0.07 m off it at a 5 m buffer, and a survey hop shipped
  // it with no gate. It now keeps `endClearEN` - the endpoint's clearance less a quarter of the buffer, the radius
  // gateLegClear asks of its run out of a blocked start, but never under END_CLEAR_M - and only one within END_CLEAR_M
  // of what blocks it (touching) is led out across no edge alone, as before; legPath's `ends` asks the leg again at the
  // same radius. (Open, the review's findings 58 and 59: at that floor legClearEN's samples, 0.1 m apart, let a leg by
  // up to 0.05 m nearer; and the gate's own rule has no floor and is asked only at its samples.)
  // (Open too, the check of the review's own prose, 2026-11-30: at a buffer far past the control's 200 m an endpoint is
  //  inside it, led out at END_CLEAR_M, which legClearEN samples 2 m apart along each whole leg to the first free
  //  cell, three cells and more out (the cell is half the buffer) - 79 and 106 million samples for the two legs round
  //  one 40 m square at 1e8 m, where this search took 11.8 s, about tenfold for each tenfold buffer from 1e6 m up. The
  //  page loads a plan's buffer under that cap (min_depth_floor 18i), but a hull file's own planning.nogo_buffer_m,
  //  which the console takes at any size, still floors the buffer above it.)
  // ⚠⚠⚠ AND THE LEG TO THE CELL KEEPS THE GATE'S LAW (2027-01-02, item 54 of the plan of 2027-01-01). The radius above
  // was asked of the whole leg, and it is the radius for the blocked water the endpoint itself lies in. Beyond that
  // water the lane gate asks the margin of the same leg (gateLegClear), so a cell was taken that the gate then
  // refused. The gate spliced the leg, the patch was this search again with the same cell, and at its splice cap the
  // route was given up and shipped as it came. Measured: a berth 2 m off a pier among five piles, in calm water,
  // shipped 2.72 m off a pile with a 3 m buffer.
  // And in a search at a standoff above the buffer the radius falls with the standoff. From a berth 1 m off a pier it
  // is END_CLEAR_M at a 19.5 m standoff, asked all the way to the first cell clear at the standoff. Measured on 3,000
  // made-up berths with one to eight piles near: 369 first legs inside the buffer of a pile, the nearest 0.05 m off
  // it, and 34 more inside the standoff beyond the water she lay in.
  // A cell is taken only where the leg to it also passes the gate's own law at this margin, asked by the gate itself
  // (`lawful`). With no buffer armed under the margin: through the blocked water the endpoint lies in, no nearer
  // what blocks it than it lies, less a quarter of the margin; beyond it, the margin. With one armed (`ko.bufferM`)
  // it is the law of a gate given that buffer as its floor: the buffer's own law of the whole leg, and the margin
  // beyond the water the margin blocks about the endpoint. The radius above is asked first, as it was. It is the
  // cheaper test, and with no floor the law passes no leg it refuses. None within reach, and the endpoint is
  // unroutable at this rung, as above; `tell.law` then says cells were passed over, so a refusal can say why.
  // ⚠ AND ONLY WHAT BLOCKS THE ENDPOINT ITSELF IS LET OFF (gateLegClear's note on its runs): the pier she lies
  // alongside, not a pile down its face. Every other feature keeps the buffer's margin along the whole leg (`lawM`:
  // the armed buffer, else this search's own margin). That half of the law is one leg test on the model less what
  // blocks the endpoint (keepouts.js lessBlockers), so it is asked before the gate: an endpoint shut in by other
  // features passes every cell in reach over, and each costs that one test. (endLegLaw, below, is the law; legPath
  // leads such an endpoint out on a finer grid than this one: berthLead.)
  const snapR = Math.max(6, Math.ceil(90 / cell));
  const lawAt = endLegLaw(frame, ko, buffer);
  const lawOnly = { start: false, goal: false };     // (an end with cells passed over for the law alone)
  // (`toEnd`: the goal's snap - she sails that leg from the cell TO the goal, and a traffic lane's flow is judged that
  //  way: legClearEN(c, goal), the review 2026-12-04)
  const freeNear = (gx, gy, from, toEnd = false) => {
    const held = !blocked(from, ko, buffer);
    const rIn = held ? buffer : endClearEN(from, ko, buffer), touching = !held && blocked(from, ko, rIn);
    const law = held ? null : lawAt(from);
    let passedOver = false;
    for (let r = 0; r <= snapR; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx += (dy === -r || dy === r || dx === r) ? 1 : 2 * r) {
          const x = gx + dx, y = gy + dy;
          if (x < 0 || y < 0 || x >= W || y >= H || blk[y * W + x]) continue;
          const c = { e: EX(x), n: NY(y) };
          if (legCrossesEN(from, c, ko) || !(touching || (toEnd ? legClearEN(c, from, ko, rIn) : legClearEN(from, c, ko, rIn)))) continue;
          // (an endpoint clear at the margin: its leg was asked the margin whole, which is the gate's law of it)
          if (held || law(c, toEnd)) return [x, y];
          passedOver = true;
        }
      }
    }
    if (passedOver) lawOnly[toEnd ? "goal" : "start"] = true;
    return null;
  };
  const s = freeNear(Math.round((ae.e - x0) / cell), Math.round((ae.n - y0) / cell), ae);
  const g = freeNear(Math.round((be.e - x0) / cell), Math.round((be.n - y0) / cell), be, true);
  // (what the two snaps came to, for a caller that asks: legPath gathers it over its searches, for a refusal)
  if (tell) tell.law = { start: !s && lawOnly.start, startTaken: !!s, goal: !g && lawOnly.goal, goalTaken: !!g };
  if (!s || !g) return null;

  const gS = s[1] * W + s[0], gG = g[1] * W + g[0], N = W * H;
  const gc = new Float64Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const hh = (i) => Math.hypot((i % W) - g[0], ((i / W) | 0) - g[1]);

  // TWO PARALLEL ARRAYS, NOT AN ARRAY OF PAIRS. Every comparison reads only
  // the f-value and every swap moves both, so the pop order — ties included —
  // is identical to the pair version; what changes is that a push is two
  // number appends and zero allocations. The old `heap.push([f, i])` made a
  // short-lived object per push, and lazy deletion pushes a duplicate on every
  // g-improvement: an unroutable leg runs to POP_CAP by design (fails fast
  // instead of hanging), which is exactly the worst allocation case, and then
  // the escalation ladder repeats it at two wider margins.
  const heapF = [], heapI = [];
  const hpush = (f, i) => {
    heapF.push(f); heapI.push(i);
    let k = heapF.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heapF[p] <= heapF[k]) break;
      const tf = heapF[p]; heapF[p] = heapF[k]; heapF[k] = tf;
      const ti = heapI[p]; heapI[p] = heapI[k]; heapI[k] = ti;
      k = p;
    }
  };
  const hpop = () => {
    const top = heapI[0];
    const lastF = heapF.pop(), lastI = heapI.pop();
    if (heapF.length) {
      heapF[0] = lastF; heapI[0] = lastI;
      let k = 0; const n = heapF.length;
      for (;;) {
        const l = 2 * k + 1, r = 2 * k + 2;
        let m = k;
        if (l < n && heapF[l] < heapF[m]) m = l;
        if (r < n && heapF[r] < heapF[m]) m = r;
        if (m === k) break;
        const tf = heapF[m]; heapF[m] = heapF[k]; heapF[k] = tf;
        const ti = heapI[m]; heapI[m] = heapI[k]; heapI[k] = ti;
        k = m;
      }
    }
    return top;
  };

  gc[gS] = 0;
  hpush(HEURISTIC_WEIGHT * hh(gS), gS);
  const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
              [1, 1, 1.41421], [1, -1, 1.41421], [-1, 1, 1.41421], [-1, -1, 1.41421]];
  let found = false, pops = 0;
  while (heapF.length) {
    // (the cap: the queue still holds cells, so nothing is known of a way through them - said to a caller that asks)
    if (++pops > POP_CAP) { if (tell) tell.cut = true; break; }
    const cur = hpop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === gG) { found = true; break; }
    const cgx = cur % W, cgy = (cur / W) | 0;
    for (let k = 0; k < 8; k++) {
      const [dx, dy, w] = nb[k];
      const nx = cgx + dx, ny = cgy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      if (blk[ni]) continue;
      // A TRAFFIC LANE WITH ITS FLOW (flowRaster): a move that way must keep the rule in the cell it enters and in the
      // cell it leaves - but the first: her own position may lie in a lane she has to leave (or a split point in one),
      // and the cell she enters next holds her to it.
      if (fm && (!((fm[ni] >> k) & 1) || (cur !== gS && !((fm[cur] >> k) & 1)))) continue;
      // No diagonal CORNER-CUT: squeezing between two blocked cells that touch
      // only at a corner is a path through a gap of zero width.
      //
      // THIS GUARD IS CONSERVATIVE, AND THE SUITE DOES NOT PIN IT — removing it
      // turns no check red, and that was checked rather than assumed. The reason
      // is `rasterKeepouts` always dilating by at least one cell: two blocked
      // cells can then never touch at only a corner, so in practice this only
      // forbids a diagonal that HUGS a wall (one orthogonal neighbor blocked),
      // and the raster's own conservatism already keeps that exactly clear. It
      // stays because it is the standard correctness condition for grid A* and
      // costs nothing; it is not load-bearing here. Do not add a mutation for it
      // expecting red.
      if (dx && dy && (blk[cgy * W + nx] || blk[ny * W + cgx])) continue;
      const cand = gc[cur] + w;
      if (cand < gc[ni]) { gc[ni] = cand; came[ni] = cur; hpush(cand + HEURISTIC_WEIGHT * hh(ni), ni); }
    }
  }
  if (!found) return null;

  const path = [];
  for (let c = gG; c !== -1; c = came[c]) path.push(c);
  path.reverse();

  // Collapse collinear runs, so the O(n²) string-pull below runs over a few
  // dozen TURN points rather than the hundreds a fine grid produces.
  const key = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1], b = path[i], c = path[i + 1];
    const ax = a % W, ay = (a / W) | 0, bx = b % W, by = (b / W) | 0, cx = c % W, cy = (c / W) | 0;
    if ((bx - ax) * (cy - by) !== (by - ay) * (cx - bx)) key.push(b);
  }
  if (path.length > 1) key.push(path[path.length - 1]);
  const pts = [A, ...key.map((c) => frame.fromEN(EX(c % W), NY((c / W) | 0))), B];

  // Line-of-sight against the RASTER, at O(1) per sample. The raster
  // over-approximates the keep-outs, so a raster-clear shortcut is genuinely
  // clear — which is what makes this cheap enough to run on a long transit.
  const rasterClear = (p, q) => {
    const pe = frame.toEN(p), qe = frame.toEN(q);
    const L = Math.hypot(qe.e - pe.e, qe.n - pe.n);
    const n = Math.max(1, Math.ceil(L / cell));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const e = pe.e + (qe.e - pe.e) * t, nn = pe.n + (qe.n - pe.n) * t;
      const gx = Math.round((e - x0) / cell), gy = Math.round((nn - y0) / cell);
      if (gx < 0 || gy < 0 || gx >= W || gy >= H || blk[gy * W + gx]) return false;
    }
    return true;
  };

  // ⚠ A RASTER-CLEAR SHORTCUT IS CONFIRMED EXACTLY BEFORE IT IS TAKEN (the 2026-10-16 review, finding 2). rasterClear
  // samples the shortcut once per cell and rounds each sample to the grid, so with the buffer between one and one and
  // a half cells a shortcut could pass ~0.9 cell from a feature: measured, 2.149 m of a 3 m buffer, and 49 of 353
  // long routes at the DriX's 5 m under it. The raster stays the cheap filter; a shortcut it passes is asked with
  // legClear at the buffer and, refused there, the next shorter is tried. A leg between CONSECUTIVE key points is the
  // search's own path - runs of cells the dilation (Math.ceil of the buffer in cells, raster.js) keeps the buffer off
  // every feature - and is taken as it was.
  const simp = [pts[0]];
  let ci = 0;
  while (ci < pts.length - 1) {
    let nx = ci + 1;
    for (let j = pts.length - 1; j > ci + 1; j--) {
      if (rasterClear(pts[ci], pts[j]) && legClear(pts[ci], pts[j], frame, ko, buffer)) { nx = j; break; }
    }
    simp.push(pts[nx]);
    ci = nx;
  }

  // A route whose first leg is not clear is NOT rejected: the vessel's own
  // position can legitimately sit inside the buffer, and leading it out is
  // exactly the job. The interior legs came from the conservative raster, so
  // they are already clear.
  return simp.slice(1, -1);
}

/** Nudge a point along ±(pe, pn) until it reaches clear water, or give up. */
export function snapClearLL(p, frame, ko, buf, pe, pn) {
  if (!blocked(frame.toEN(p), ko, buf)) return p;
  // (no clear water at a buffer that is not a finite number: at Infinity the step below never advanced, and the loop -
  //  and routeAroundSeg, which asks it - ran for good; the adversarial review of 2026-11-29, F3. ⚠ Nor where the REACH
  //  it derives is not: a finite buffer over about 9e306 m overflows buf * 20 to Infinity, and a snap whose every step
  //  stayed blocked ran on (with no direction: no answer in 8 s); the check of the review's own prose, 2026-11-30. The
  //  point a buffer's length off that it handed back there, longitude 1.2e302, was its first step's, not the overflow's:
  //  a huge buffer under that can still get a point off the globe, a buffer or more out, and the route search at so
  //  large a buffer is slow for a reason of its own (routeAround's note on freeNear) - both open, the planner at a huge
  //  buffer, in the Outcome of docs/review-2026-11-29.md)
  const base = frame.toEN(p), lim = Math.max(150, buf * 20);
  if (!(buf < Infinity && lim < Infinity)) return null;
  for (let d = Math.max(3, buf); d <= lim; d += Math.max(3, buf)) {
    for (const s of [1, -1]) {
      const e = base.e + pe * d * s, n = base.n + pn * d * s;
      if (!blocked({ e, n }, ko, buf)) return frame.fromEN(e, n);
    }
  }
  return null;
}

/**
 * Route a transit, keeping a FINE grid however long it is.
 *
 * `routeAround` grids the whole A–B box at a cell capped by `maxDim`, so past
 * about 4 km the cell coarsens and can no longer thread local features. Split
 * the leg into fine-grid-sized sub-legs, route each, and stitch. The stitched
 * path is clear by construction — each sub-leg's interior is clear to and from
 * its endpoints, and the split points are nudged to clear water first.
 *
 * Falls back to a single `routeAround` whenever a split point cannot be cleared
 * or any sub-leg is unroutable, so it can never do worse than not splitting.
 *
 * `tell`: what the searches made here say of this leg's own two ends is gathered on it (`tell.law`, gatherLaw).
 */
export function routeAroundSeg(A, B, frame, ko, buf, tell) {
  const around = (P0, P1) => {
    const t = tell ? {} : undefined;
    const via = routeAround(P0, P1, frame, ko, buf, undefined, undefined, undefined, t);
    if (t) gatherLaw(tell, t.law, P0 === A, P1 === B);
    return via;
  };
  const ae = frame.toEN(A), be = frame.toEN(B);
  const dist = Math.hypot(be.e - ae.e, be.n - ae.n);
  const margin = Math.max(40, buf * 4, Math.min(dist, 900));
  const cellSingle = Math.max(3, buf / 2, (dist + 2 * margin) / 1400);
  if (cellSingle <= 4.5) return around(A, B);   // already fine enough

  let te = be.e - ae.e, tn = be.n - ae.n;
  const tl = Math.hypot(te, tn) || 1;
  te /= tl; tn /= tl;
  const pe = tn, pn = -te;                       // perpendicular, for the split nudge

  const K = Math.max(2, Math.ceil(dist / SEG_LEN_M));
  const bpts = [A];
  for (let i = 1; i < K; i++) {
    const t = i / K;
    const raw = frame.fromEN(ae.e + (be.e - ae.e) * t, ae.n + (be.n - ae.n) * t);
    const snapped = snapClearLL(raw, frame, ko, buf, pe, pn);
    if (!snapped) return around(A, B);
    bpts.push(snapped);
  }
  bpts.push(B);

  const out = [];
  for (let i = 0; i < bpts.length - 1; i++) {
    const via = around(bpts[i], bpts[i + 1]);
    if (via === null) return around(A, B);
    out.push(...via);
    if (i < bpts.length - 2) out.push(bpts[i + 1]);      // the shared split point
  }
  // The split points leave hairpins where two sub-legs meet; prune them.
  return pruneStitch([A, ...out, B], frame, ko, buf).slice(1, -1);
}

/**
 * WHAT A LEG'S SEARCHES SAID OF ITS OWN TWO ENDS, gathered: one search's `tell.law` (`from`, routeAround's) into the
 * leg's (`into.law`), and only for an end that is the leg's own. A search between two of a leg's split points, or
 * out to an escape point, says nothing of the leg's end at its other end. `start` (`goal`): some search passed
 * cells over for the law alone and took none. `startTaken` (`goalTaken`): some search took a cell for it. A refusal
 * reads the two together (passage.js noRouteSay).
 */
function gatherLaw(into, from, ownStart, ownGoal) {
  if (!into || !from) return;
  const L = into.law = into.law || {};
  if (ownStart) { if (from.start) L.start = true; if (from.startTaken) L.startTaken = true; }
  if (ownGoal) { if (from.goal) L.goal = true; if (from.goalTaken) L.goalTaken = true; }
}

/**
 * Drop any waypoint forming a sharp turn (>60°) whose neighbors connect clear.
 *
 * A stitched or refined path keeps only the turns an obstacle actually forces.
 * This can only ever SHORTEN a path that is already clear by construction —
 * every drop is validated with the exact `legClear`, not the raster.
 *
 * `opts.keep` (2026-10-04): EN points never dropped - the run past a lateral mark. Where two
 * runs met it dropped a pass point, and buoy 4 shipped 5-14 m on her wrong hand.
 */
export function pruneStitch(full, frame, ko, buf, opts = {}) {
  const out = full.slice();
  const keep = opts.keep || [];
  const kept = (p) => {
    if (!keep.length) return false;
    const q = frame.toEN(p);
    return keep.some((k) => Math.hypot(k.e - q.e, k.n - q.n) < 0.75);
  };
  const turnOf = (r, j) => Math.abs(((frame.azTo(r[j], r[j + 1]) - frame.azTo(r[j - 1], r[j]) + 540) % 360) - 180);
  const near = (r, a, b) => { let m = 0; for (let q = Math.max(1, a); q <= Math.min(r.length - 2, b); q++) m = Math.max(m, turnOf(r, q)); return m; };
  const STUB_M = Math.max(20, 5 * buf);
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 1; i < out.length - 1; i++) {
      if (turnOf(out, i) <= 60) continue;
      if (!kept(out[i]) && legClear(out[i - 1], out[i + 1], frame, ko, buf)) {
        out.splice(i, 1);
        changed = true;
        break;
      }
      // ⚠ A STUB BESIDE IT (`opts.stubs`: the Rule 9 lane's routes only - the router's own
      // stitches and a maneuver's lane prune as they always did). Where the sharp vertex cannot
      // go (it is kept, or the corner it would cut is foul) a neighbor a grid cell or two off it
      // (STUB_M) can, if that leg is clear and the sharpest turn there falls. Where the gate
      // rejoined a patch a 3 m stub was left before a 99 degree turn (seeded fuzz, 19.5 m
      // standoff); without it the turn is 48.
      if (!opts.stubs) continue;
      for (const j of [i - 1, i + 1]) {
        if (j < 1 || j > out.length - 2 || kept(out[j]) || frame.distTo(out[j], out[i]) > STUB_M) continue;
        if (!legClear(out[j - 1], out[j + 1], frame, ko, buf)) continue;
        const trial = out.slice(0, j).concat(out.slice(j + 1));
        if (near(trial, j - 2, j + 1) < near(out, j - 2, j + 2)) { out.splice(j, 1); changed = true; break; }
      }
      if (changed) break;
    }
  }
  return out;
}

/**
 * THE LAW OF THE LEG BETWEEN AN ENDPOINT INSIDE THE MARGIN AND A POINT CLEAR OF IT, for a search at `buffer` on `ko`:
 * the lane gate's own, asked by the gate itself (gateLegClear under `opts.ask`), so the search and the gate cannot
 * come to differ. With a buffer armed on the model under `buffer` (`ko.bufferM`, keepouts.js armBuffer) it is the law
 * of a gate given that buffer as its floor. The cheaper half is asked first: every feature the endpoint does not lie
 * inside the buffer's margin of keeps that margin along the whole leg (keepouts.js lessBlockers).
 * @returns a function of the endpoint `from` (frame meters), whose answer is the test of a point `c`: `(c, toEnd)`,
 *   `toEnd` where she sails the leg from `c` to the endpoint (a traffic lane's flow is judged that way).
 */
function endLegLaw(frame, ko, buffer) {
  const lawOpts = Number.isFinite(ko.bufferM) && ko.bufferM < buffer ? { ask: true, floor: ko.bufferM } : { ask: true };
  const lawM = lawOpts.floor != null ? lawOpts.floor : buffer;
  return (from) => {
    const P = frame.fromEN(from.e, from.n);
    // (the endpoint as the gate reads it, there and back through the frame: one kept answer serves both)
    const others = lessBlockers(ko, frame.toEN(P), lawM);
    return (c, toEnd) => {
      if (!(toEnd ? legClearEN(c, from, others, lawM) : legClearEN(from, c, others, lawM))) return false;
      const C = frame.fromEN(c.e, c.n);
      return gateLegClear(toEnd ? [C, P] : [P, C], null, frame, ko, buffer, lawOpts).bad.length === 0;
    };
  };
}

/** berthLead's grid: its cell (a sixth of the margin, never under LEAD_CELL_MIN_M), how far it reaches from the berth,
 *  how far off her first point is looked for, and how many ways out are handed back. */
export const LEAD_CELL_MIN_M = 0.5;
export const leadCellM = (buf) => Math.max(LEAD_CELL_MIN_M, buf / 6);
export const leadReachM = (buf) => Math.min(90, Math.max(30, 15 * buf));
export const leadSeedM = (buf) => Math.min(leadReachM(buf), Math.max(15, 10 * buf));
export const LEAD_EXITS = 3;
/** The clock of a lead tried last of all, where the rungs before it have spent the leg's own (legPath's `led`). */
export const LEAD_LATE_MS = 3000;

/**
 * THE WAY OUT OF A TIGHT BERTH, ON A FINE GRID (2027-01-02, item 54 of the plan of 2027-01-01).
 *
 * The search's grid is no finer than 3 m, and its raster blocks a cell that any keep-out's margin touches. So water
 * narrower than a cell or two is closed to it: the 2.8 m of clear water between a finger pier and the end of a float
 * 8.8 m apart, at a 3 m buffer. Until her leg out of a berth was held to the gate's law the search jumped such water:
 * the snap took a cell beyond it, and the leg to that cell passed the float's end inside the buffer. Held to the law,
 * the snap finds no cell, and a berth with a narrow lawful way out would be refused (measured on 300 made-up berths
 * among piles, finger piers and floats: 5, beside the 17 with no way out at all).
 *
 * So the way out is searched here on a grid of leadCellM about the endpoint `E0`, as far as leadReachM from it:
 *   - a cell is free where its middle is clear at the margin and half a cell's diagonal more, so that a step between
 *     two free cells, side by side or corner to corner, is clear at the margin along its whole length;
 *   - her first point is a free cell, the nearest first and no farther than leadSeedM, whose leg from `E0` keeps the
 *     gate's law (endLegLaw);
 *   - from it the free cells are flooded as far as water clear at TWICE the margin, which is an exit: the search's own
 *     grid holds such water, and goes on from there.
 * Up to LEAD_EXITS exits are handed back, ONE FOR EACH OPEN WATER the grid holds (the cells clear at twice the margin
 * that join each other on it): of each water the exit nearest `toward`, and the nearest of those first. By distance
 * alone every exit handed back could lie in one pool beside the berth with no way on, and the way out through
 * another water was never asked.
 * Each comes with the points that lead to it: her first leg run as far along that way as the law lets it, then each
 * leg as far as it is clear at the margin.
 *
 * `toEnd`: `E0` is where she arrives, and the legs are judged as she sails them, from the exit in.
 * @returns {Array<{pts:Array, open:Object}>|null} `pts` (lat/lon) from her first point out to the exit, `open` the
 *   exit itself; null where no first point keeps the law, or none is joined to such water within reach.
 */
export function berthLead(E0, toward, frame, ko, buf, toEnd = false) {
  const e0 = frame.toEN(E0), tw = frame.toEN(toward);
  if (![e0.e, e0.n, tw.e, tw.n].every(Number.isFinite) || !(buf > 0) || !Number.isFinite(buf)) return null;
  const g = leadCellM(buf), pad = g * Math.SQRT1_2, N = Math.ceil(leadReachM(buf) / g), W = 2 * N + 1;
  const at = (i) => ({ e: e0.e + ((i % W) - N) * g, n: e0.n + (((i / W) | 0) - N) * g });
  const st = new Uint8Array(W * W);                    // 0 not asked, 1 free, 2 not
  const free = (i) => (st[i] || (st[i] = blocked(at(i), ko, buf + pad) ? 2 : 1)) === 1;
  const law = endLegLaw(frame, ko, buf)(e0);
  const from = new Int32Array(W * W).fill(-1), seen = new Uint8Array(W * W), exits = [];
  const flood = (seed) => {
    const q = [seed];
    seen[seed] = 1;
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      if (!blocked(at(i), ko, 2 * buf)) { exits.push(i); continue; }      // (an exit: not flooded past)
      const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy;
          if ((!dx && !dy) || X < 0 || Y < 0 || X >= W || Y >= W) continue;
          const j = Y * W + X;
          if (seen[j] || !free(j)) continue;
          seen[j] = 1;
          from[j] = i;
          q.push(j);
        }
      }
    }
  };
  // (a cell the flood has reached is joined to a first point already, and is not asked the law; once there is an exit
  //  only the cells within a margin more are looked at, for another way out beside it)
  const seedR = Math.ceil(leadSeedM(buf) / g), more = Math.ceil(buf / g);
  let lastR = seedR;
  for (let r = 1; r <= lastR; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx += (dy === -r || dy === r || dx === r) ? 1 : 2 * r) {
        const i = (N + dy) * W + (N + dx);
        if (seen[i] || !free(i) || !law(at(i), toEnd)) continue;
        flood(i);
        if (exits.length) lastR = Math.min(lastR, r + more);
      }
    }
  }
  if (!exits.length) return null;
  const dTo = (i) => { const p = at(i); return Math.hypot(p.e - tw.e, p.n - tw.n); };
  exits.sort((a, b) => dTo(a) - dTo(b) || a - b);
  // (one for each open water: an exit picked marks every cell of its own water, and an exit in marked water is the
  //  same way out, farther from `toward`)
  const wide = new Uint8Array(W * W);                  // 0 not asked, 1 clear at twice the margin, 2 not
  const isWide = (i) => (wide[i] || (wide[i] = blocked(at(i), ko, 2 * buf) ? 2 : 1)) === 1;
  const marked = new Uint8Array(W * W), picked = [];
  for (const x of exits) {
    if (marked[x]) continue;
    picked.push(x);
    if (picked.length >= LEAD_EXITS) break;
    const q = [x];
    marked[x] = 1;
    for (let h = 0; h < q.length; h++) {
      const X0 = q[h] % W, Y0 = (q[h] / W) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const X = X0 + dx, Y = Y0 + dy;
          if ((!dx && !dy) || X < 0 || Y < 0 || X >= W || Y >= W) continue;
          const j = Y * W + X;
          if (marked[j] || !isWide(j)) continue;
          marked[j] = 1;
          q.push(j);
        }
      }
    }
  }
  const clear = (a, b) => (toEnd ? legClearEN(b, a, ko, buf) : legClearEN(a, b, ko, buf));
  return picked.map((x) => {
    const chain = [];
    for (let i = x; i !== -1; i = from[i]) chain.push(at(i));
    chain.reverse();                                   // (from her first point out to the exit)
    const end = chain.length - 1;
    let k = 0;
    for (const f of [1, 0.75, 0.5, 0.25]) {
      const j = Math.round(end * f);
      if (j > 0 && law(chain[j], toEnd)) { k = j; break; }
    }
    const pts = [chain[k]];
    while (k < end) {
      let j = end;
      while (j > k + 1 && !clear(chain[k], chain[j])) j = k + Math.max(1, (j - k) >> 1);
      pts.push(chain[j]);
      k = j;
    }
    return { pts: pts.map((p) => frame.fromEN(p.e, p.n)), open: frame.fromEN(chain[end].e, chain[end].n) };
  });
}

/** How near a keep-out a leg into (or out of) an endpoint inside the margin may come, beyond the blocked water the
 *  endpoint itself lies in: through none of it (see legPath). The least `endClearEN` answers. */
export const END_CLEAR_M = 0.05;

/** The radius a leg into (or out of) an endpoint `p` (frame meters) INSIDE the margin keeps: no nearer what blocks it
 *  than `p` itself is, less a quarter of the buffer - the radius gateLegClear asks of the run out of a blocked start
 *  (its `clearOf`, the largest radius clear round a point, by halving to the buffer, less a quarter of the buffer) -
 *  and never under END_CLEAR_M - the floor the gate's run out of a blocked start keeps too, since 2026-12-11 (its sRun).
 *  ⚠ (the adversarial review of 2026-11-29, F2): at END_CLEAR_M alone the leg out of an endpoint 1.8 m off a pier's end
 *  came round the end 0.07 m off it at a 5 m buffer, and a survey hop shipped it. */
export function endClearEN(p, ko, buf) {
  let lo = 0, hi = buf;
  for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (blocked(p, ko, m)) hi = m; else lo = m; }
  return Math.max(END_CLEAR_M, lo - buf / 4);
}

/** The leg P->Q is clear at `r` but for the blocked water contiguous with P (`pIn`) or with Q (`qIn`): sampled to find
 *  those runs, the rest asked with the exact `legClear`. */
export function clearButEnds(P, Q, frame, ko, r, pIn, qIn) {
  // ⚠ ASKED AT 0.05 m WITH A 2 m STEP, A LINE BETWEEN TWO SAMPLES IS INVISIBLE (the 2026-10-16 review, finding 1): the
  // crossing itself is asked first, geometrically - a leg out of a berth may run through the blocked water the berth
  // lies in, never across the pier that makes it
  if (legCrosses(P, Q, frame, ko)) return false;
  const a = frame.toEN(P), b = frame.toEN(Q), n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n) / 0.25));
  const s = (k) => ({ e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n });
  let lo = 0, hi = n;
  if (pIn) while (lo <= hi && blocked(s(lo), ko, r)) lo++;
  if (qIn) while (hi >= lo && blocked(s(hi), ko, r)) hi--;
  if (lo > hi) return true;
  if (lo === 0 && hi === n) return legClear(P, Q, frame, ko, r);
  const p = s(lo), q = s(hi);
  return legClear(frame.fromEN(p.e, p.n), frame.fromEN(q.e, q.n), frame, ko, r);
}

/**
 * A clear waypoint list from A to B, ENDING AT B — or null.
 *
 * The escalation ladder, in sections with a safe fallback. The fast search
 * region is the A–B box plus at most 900 m, which cannot round a LARGE
 * landmass: the detour leaves that window by kilometers, so a long transit was
 * refused while short ones worked. Two stacked constraints:
 *
 *   1. the swing needs a WIDER region → retry at 2700 m and 8100 m (the grid
 *      coarsens, but the raster over-approximates, so any path found is clear);
 *   2. at that coarse cell a tight basin or marina closes over the start or the
 *      goal and the free-cell snap fails → ESCAPE first, fine-routing to nearby
 *      open water, then escalate from there.
 *
 * Coarse legs are refined against the fine default region and the stitches
 * pruned. The whole thing is bounded by a time budget, because an unroutable
 * leg must cost a moment, not a minute.
 *
 * ⚠ THE WIDEST REGION IS ASKED AGAIN ON A COARSER GRID WHERE THE CAP ENDED ITS SEARCH (`region`, 2026-12-29).
 * A search POP_CAP ends has not shown there is no way: it stopped looking. Over the widest region that is the
 * leg a headland stands across with a wide sea on her side of it. The search looks at most of that sea before it
 * rounds the point, and the cap is under a third of a grid 2000 cells a side. Recorded: a return from a survey north
 * of a cape to a harbor south of it, 23 km in a straight line and 37 km by water. The way round lay inside the
 * widest region, every search of the ladder ended at the cap, and the return was refused, and refused again with
 * home moved. On a grid 1000 a side the same region's search found the way under the cap, in 0.4 s. Coarser only
 * where the cap ended the search before it: a search that found a path, or ran to its end with none, has its
 * answer, so a leg the ladder found before is found as it was.
 *
 * `opts.tell` (optional): an object the ladder writes what its wider regions' searches did on, in order, as
 * `tell.wide`: `{m, dim, cut, found}` for each - the region's margin, the grid's cells a side, whether the cap
 * ended it, whether it found a path.
 *
 * ⚠ AN ENDPOINT INSIDE THE MARGIN IS SNAPPED TO A FREE CELL, AND THE LEG FROM THAT CELL TO
 * IT IS ASKED (`ends`): it may run through no keep-out but the blocked water the endpoint
 * itself lies in (`clearButEnds`, at END_CLEAR_M). The cell nearest a goal 9.8 m off the shore,
 * inside a 19.5 m standoff, lay on the far side of a point of land, and the last 62 m leg ran
 * over 12 m of it - shipped to the vessel as a resume-from-here. Refused here, the search goes
 * on up the ladder; refused at every rung, the leg is unroutable at this margin, and the
 * planners route it at the buffer.
 *
 * ⚠ AND THE LEG OUT OF SUCH AN ENDPOINT KEEPS THE LANE GATE'S LAW (2027-01-02, routeAround's note on its snap), so a
 * route this search returns is one the gate at this margin passes at both its ends. Where the model is armed with
 * the operator's buffer (keepouts.js armBuffer) and `buf` is a standoff above it, the law is that of a gate given the
 * buffer as its floor. On a model that is not armed, a search at a standoff leads her out of a berth inside the buffer
 * by a leg asked no nearer than END_CLEAR_M within the standoff's own water.
 * `opts.tell.law` ({start, startTaken, goal, goalTaken}, gatherLaw): what the searches made here said of A and of B,
 * over every rung. `start` with no `startTaken`: no search took a cell for A, and cells were passed over for the
 * law alone. Read it only of a leg that was not found.
 *
 * ⚠ AND AN END THE GRID SHUTS IN IS LED OUT ON A FINER ONE (`led`, berthLead). Held to the law, the snap finds no cell
 * for a berth whose lawful way out is narrower than the grid can see. Such an end is led to water clear at twice the
 * margin on berthLead's grid, and the search goes on from there by this same ladder. It is tried at once where the
 * first search took no cell for an end inside the margin (no rung after it is finer, and each asks the same of a
 * cell), and last of all for any leg with an end inside the margin that nothing else found. A leg the ladder found
 * before is found as it was. Not under `opts.quick`. A way out found counts as a point taken for that end
 * (`startTaken`, `goalTaken`). The end led is one no search took a cell for, the start before the goal; where a cell
 * was taken for each, the start where it is inside, else the goal. Tried last, it has LEAD_LATE_MS of its own where
 * the rungs before it spent the leg's budget: into a basin with room for the search's cells they spend all of it.
 *   The search from an exit is a whole ladder, so it is not run from water this ladder has searched from already. An
 * exit is passed over where the search's own grid joins it to the berth and some search took a cell for that berth,
 * and where that grid joins it to an exit taken before it. So a leg with no way at all costs about what it did.
 * Measured on a harbor chart, eight refusals out of closed water: 1.0 to 1.4 s before the lead, 4.8 to 5.1 s with
 * every exit searched from, 1.1 to 1.4 s with those passed over.
 *   And each exit is searched on from by the QUICK search (the fine region and one wider, no escape) before any is by
 * the whole ladder. A ladder that finds no way on can spend the leg's whole budget: into a pool with no way on, from
 * open water, it does. The exit after it, into the water that has the way, was then never asked.
 * `opts.tell.lead` ({end, exits, tried, found, quick}): what the lead did, where it ran. Which end it led ("start" or
 * "goal"), how many exits berthLead handed it, how many of them it took to search on from, whether one made the leg,
 * and, where one did, whether the quick search from it made it.
 */
export function legPath(A, B, frame, ko, buf, opts = {}) {
  if (legClear(A, B, frame, ko, buf)) return [{ lon: B.lon, lat: B.lat }];
  const aIn = blocked(frame.toEN(A), ko, buf), bIn = blocked(frame.toEN(B), ko, buf);
  // (each at that endpoint's own `endClearEN`: no nearer what blocks it than the endpoint is, less a quarter of the
  //  buffer - END_CLEAR_M alone let a leg round a pier's end 0.07 m off it, F2 of the review of 2026-11-29)
  const rA = aIn ? endClearEN(frame.toEN(A), ko, buf) : END_CLEAR_M, rB = bIn ? endClearEN(frame.toEN(B), ko, buf) : END_CLEAR_M;
  const ends = (pts) => {
    if (!pts || !pts.length) return null;
    if (aIn && !clearButEnds(A, pts[0], frame, ko, rA, true, false)) return null;
    if (bIn && !clearButEnds(pts.length > 1 ? pts[pts.length - 2] : A, B, frame, ko, rB, false, true)) return null;
    return pts;
  };
  // (every search below is one of these two, so what the snaps say of A and of B is gathered from all of them)
  const told = opts.tell || {};
  const seg = (P0, P1) => {
    const t = {};
    const via = routeAroundSeg(P0, P1, frame, ko, buf, t);
    gatherLaw(told, t.law, P0 === A, P1 === B);
    return via;
  };
  const grid = (P0, P1, m, dim, cellDiv, tell) => {
    const t = tell || {};
    const via = routeAround(P0, P1, frame, ko, buf, m, dim, cellDiv, t);
    gatherLaw(told, t.law, P0 === A, P1 === B);
    return via;
  };

  const via = seg(A, B);
  if (via && via.length) {
    const r = ends([...via.map((p) => ({ lon: p.lon, lat: p.lat })), { lon: B.lon, lat: B.lat }]);
    if (r) return r;
  }

  const budgetMs = opts.budgetMs ?? 9000;
  const deadline = opts.deadline ?? (Date.now() + budgetMs);
  const spent = () => Date.now() > deadline;

  // AN END INSIDE THE MARGIN, LED OUT ON THE FINE GRID (see the note above). The search from the exit is this ladder
  // again, under the same clock; the other end, where it is shut in too, is led by that search in its turn
  // (`leadDepth` bounds it), so both ends are led where both are shut in. Tried once.
  const depth = opts.leadDepth || 0;
  let ledOnce = false;
  const led = () => {
    if (ledOnce || opts.quick || depth >= 2 || !(aIn || bIn)) return null;
    ledOnce = true;
    // (a clock of its own where the ladder has spent the leg's: tried last of all, it is not starved by the rungs
    //  before it. A goal in a basin with room for the search's cells costs those rungs the whole budget.)
    const until = Math.max(deadline, Date.now() + LEAD_LATE_MS);
    const onward = { ...opts, tell: undefined, deadline: until, leadDepth: depth + 1 };
    const law = told.law = told.law || {};
    const ll = (r) => r.slice(1).map((p) => ({ lon: p.lon, lat: p.lat }));
    // (the end led: see the note above)
    const goalShut = bIn && !law.goalTaken;
    const fromA = aIn && (!law.startTaken || !goalShut);
    const ways = fromA ? berthLead(A, B, frame, ko, buf, false) : berthLead(B, A, frame, ko, buf, true);
    const did = told.lead = { end: fromA ? "start" : "goal", exits: ways ? ways.length : 0, tried: 0, found: false };
    if (!ways) return null;
    // (had a search taken a cell for this end, this ladder has searched from the water that cell lies in)
    const searched = !!(fromA ? law.startTaken : law.goalTaken);
    if (fromA) law.startTaken = true; else law.goalTaken = true;
    const joined = (P, Q) => routeAround(P, Q, frame, ko, buf) !== null;
    // (water the search's own grid joins to the berth, or to an exit taken before it: a search from it has been made,
    //  or is about to be)
    const taken = [];
    for (const w of ways) {
      if ((searched && (fromA ? joined(A, w.open) : joined(w.open, B))) || taken.some((T) => joined(T.open, w.open))) continue;
      taken.push(w);
    }
    did.tried = taken.length;
    // (from each by the quick search, then from each by the whole ladder: see the note above)
    for (const quick of [true, false]) {
      for (const w of taken) {
        if (Date.now() > until) return null;
        const o = quick ? { ...onward, quick: true } : onward;
        const rest = fromA ? legPath(w.open, B, frame, ko, buf, o) : legPath(A, w.open, frame, ko, buf, o);
        if (!rest) continue;
        const full = fromA ? [A, ...w.pts, ...rest] : [A, ...rest, ...w.pts.slice(0, -1).reverse(), B];
        const r = ends(ll(pruneStitch(full, frame, ko, buf)));
        if (r) { did.found = true; did.quick = quick; return r; }
      }
    }
    return null;
  };
  // (at once where the first search took no cell for an end inside the margin. That search asks a cell for each end:
  //  routeAroundSeg's pieces own the two between them, and where one fails it searches the whole leg.)
  {
    const law = told.law || {};
    if ((aIn && !law.startTaken) || (bIn && !law.goalTaken)) { const r = led(); if (r) return r; }
  }

  // ONE WIDER REGION: the box of the two ends and `m` meters beyond it, on a grid 2000 cells a side - and the widest
  // (WIDEST_M) again on each coarser grid of COARSER_DIMS while the cap ended the search before it and nothing is
  // found. A search that ran to its end is not asked again: it found a path, or showed its grid holds none.
  const region = (P0, P1, m) => {
    const tell = {};
    const said = (dim, c) => {
      if (opts.tell) (opts.tell.wide = opts.tell.wide || []).push({ m, dim, cut: !!tell.cut, found: !!c });
    };
    let c = grid(P0, P1, m, 2000, undefined, tell);
    said(2000, c);
    if (m !== WIDEST_M) return c;
    for (const dim of COARSER_DIMS) {
      if (!tell.cut) break;                   // (it found a path, or ran to its end with none)
      tell.cut = false;                       // (each search says for itself whether the cap ended it)
      c = grid(P0, P1, m, dim, undefined, tell);
      said(dim, c);
    }
    return c;
  };

  const wide = (P0, P1) => {
    for (const m of [2700, WIDEST_M]) {
      if (spent()) return null;
      const c = region(P0, P1, m);
      if (c) return c;
    }
    return null;
  };

  // Open-water escape candidates, best-first.
  const openRing = (C, toward) => {
    const out = [];
    const dC = frame.distTo(C, toward);
    for (const r of [400, 800, 1600]) {
      for (let a = 0; a < 360; a += 30) {
        const e = frame.toEN(C);
        const p = frame.fromEN(e.e + r * Math.sin(a * Math.PI / 180),
          e.n + r * Math.cos(a * Math.PI / 180));
        if (blocked(frame.toEN(p), ko, buf * 2)) continue;   // want genuinely open water
        if (frame.distTo(p, toward) > dC + r) continue;            // and not away from the goal
        out.push(p);
      }
    }
    return out.sort((p, q) => frame.distTo(p, toward) - frame.distTo(q, toward)).slice(0, 6);
  };

  const compose = (pts) => {
    const fine = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      if (i) fine.push(pts[i]);
      const sub = seg(pts[i], pts[i + 1]);
      if (sub && sub.length) fine.push(...sub);
    }
    fine.push(pts[pts.length - 1]);
    return pruneStitch(fine, frame, ko, buf).slice(1).map((p) => ({ lon: p.lon, lat: p.lat }));
  };

  // `opts.quick` (the marks stage's legs out to a pass point and back): one wider region and
  // no escape. A leg that needs more is not one worth having, and a search bounded by its
  // regions, not by a clock, gives the same answer on a busy machine as on an idle one.
  // `opts.cellDiv` passes routeAround its cell's share of the buffer (deep water first's search).
  if (opts.quick) {
    const q = grid(A, B, 2700, 2000, opts.cellDiv);
    return q ? ends(compose([A, ...q, B])) : null;
  }
  // `opts.regions` (passage.js legCircled, the watch circles' model): BOTH wider regions, and no escape. Where the circles
  // close her way, the escape ladder is what costs (a basin closed by its mooring's swing circle: 6.5 s); a long river leg
  // the circles leave open may need the widest region all the same (his RTH, Adams Point to New Castle: not found in the
  // 2,700 m region, found in the 8,100 m in 0.9 s). Not bounded by the clock: the same answer on a busy machine.
  // (The widest region coarser where the cap ended its search, as in the ladder - `region`: bounded by its grids.)
  if (opts.regions) {
    for (const m of [2700, WIDEST_M]) {
      const q = region(A, B, m);
      const r = q ? ends(compose([A, ...q, B])) : null;
      if (r) return r;
    }
    return led();
  }
  let c = wide(A, B);                                        // (1) wider regions
  if (c) { const r = ends(compose([A, ...c, B])); if (r) return r; }

  // THE RINGS AND THE END-LEGS ARE COMPUTED ONCE. Step (4) used to rebuild
  // openRing(A,B), re-route the same first three A→E legs, and rebuild
  // openRing(B,A) on every outer iteration (it was the inner loop's iterable
  // expression), re-routing the same three F→B legs up to three times each —
  // every one a byte-identical recomputation of what steps (2) and (3) had
  // just done. All of it was charged to the ONE budget the whole mission
  // shares, so tens to hundreds of ms burned on one hard leg came straight
  // out of the ladder time left for every later blocked leg, which then
  // stayed flagged. Same candidates, same order, same deterministic search:
  // the routes are identical; only what is left in the budget changes.
  const ringA = openRing(A, B), ringB = openRing(B, A);
  const startLeg = new Map(), goalLeg = new Map();
  const toE = (E) => {
    if (!startLeg.has(E)) startLeg.set(E, grid(A, E));
    return startLeg.get(E);
  };
  const fromF = (F) => {
    if (!goalLeg.has(F)) goalLeg.set(F, grid(F, B));
    return goalLeg.get(F);
  };

  for (const E of ringA) {                                   // (2) a tight START
    if (spent()) break;
    const e1 = toE(E);
    if (!e1) continue;
    const c2 = wide(E, B);
    if (c2) { const r = ends(compose([A, ...e1, E, ...c2, B])); if (r) return r; }
  }
  for (const F of ringB) {                                   // (3) a tight GOAL
    if (spent()) break;
    const f1 = fromF(F);
    if (!f1) continue;
    const c2 = wide(A, F);
    if (c2) { const r = ends(compose([A, ...c2, F, ...f1, B])); if (r) return r; }
  }
  for (const E of ringA.slice(0, 3)) {                       // (4) both ends tight
    if (spent()) break;
    const e1 = toE(E);
    if (!e1) continue;
    for (const F of ringB.slice(0, 3)) {
      if (spent()) break;
      const f1 = fromF(F);
      if (!f1) continue;
      const c2 = wide(E, F);
      if (c2) { const r = ends(compose([A, ...e1, E, ...c2, F, ...f1, B])); if (r) return r; }
    }
  }
  return led();                                              // (5) an end the grids shut in, on the fine one
}

/** How far off the centerline the lane rides, as a fraction of the half-width. */
export const LANE_FRAC = 0.5;

/**
 * How far OUTSIDE the buoy line a transit may be and still count as using that channel.
 *
 * ⚠ THIS IS A STANDOFF FROM THE BUOYS, NOT A MULTIPLE OF THE CHANNEL. It was
 * `Math.max(hw * 2.5, 60)` — two and a half times the channel's own HALF-width — and that
 * scaling is what Andy reported on 2026-09-01: *"The route taken from home to the first
 * point of the survey pattern is wildly circuitous."*
 *
 * Measured on the Erie plan he was looking at. Home to the first survey line is 681 m and
 * the router returns it as ONE waypoint — the straight run is already clear, there is no
 * obstacle anywhere on it. The buoyed channel there has a 150 m half-width, so the old
 * test captured anything within 375 m of the centerline: 225 m BEYOND the buoys. Sampled
 * along that straight run, only 7 of 21 points were actually inside the channel — it
 * leaves the buoy line about a third of the way along and ends 279 m off the centerline,
 * 129 m outside it — yet 21 of 21 were captured. So a route that had left the channel was
 * treated as a full channel transit and pinned to its starboard edge for the whole leg,
 * arriving 196 m off the direct line and then cutting back across. 681 m of clear water
 * became 20 waypoints and 829 m.
 *
 * The lane itself was never wrong, and that is worth recording because it looked wrong:
 * measured against the centerline's own direction every sample read "port", which is the
 * WRONG SIDE for Rule 9 — but a buoyed centerline runs in the direction of BUOYAGE, and
 * this transit was outbound against it. Measured against the direction of travel, all of
 * it is 75 m to STARBOARD at exactly LANE_FRAC of the half-width. Correct, all along.
 *
 * So the fix is scope, not geometry: keep right while genuinely in the channel, and let
 * the splice hand the rest of the leg back to the routed path — which is what Andy asked
 * for, *"stay right and then aim right at the beginning of the survey."*
 *
 * Scaled off the operator's BUFFER, so it tracks how much room this vessel is being given
 * rather than how wide the water happens to be. A boat running inside this of the buoys
 * is using the channel; one further out than this is in open water alongside it.
 */
export const LANE_CAPTURE_STANDOFF_M = (buf) => Math.max(60, (buf || 0) * 10);

/**
 * How wide the water may be and still be a NARROW CHANNEL for COLREGS Rule 9,
 * in meters, edge to edge.
 *
 * ⚠ THIS IS A POLICY NUMBER AND IT IS SAID OUT LOUD, because COLREGS defines no
 * width. Rule 9 speaks of "a narrow channel or fairway" and Rule 9(b) of a vessel
 * "which can safely navigate only within a narrow channel or fairway" — a test
 * about the OTHER vessel's room to maneuver, not a measurement. So a threshold
 * has to be chosen, and the honest thing is to name it, state the reasoning, and
 * let it be overridden rather than bury it in a comparison.
 *
 * 150 m is chosen so that a large vessel is genuinely constrained: a ship of
 * 30-40 m beam has under four beam-widths of water and no room to maneuver
 * around a small craft. Above it, a bay may be shaped like a channel without
 * being one, and that is exactly the over-application this bound exists to stop —
 * the previous code had NO width test at all and treated any water with edges
 * within max(120, buf*30) on both sides as a channel, which at the shipped buffer
 * is 300 m of open bay.
 *
 * A CHARTED channel (FAIRWY / DRGARE / a buoyed lateral system) is Rule 9 water
 * whatever its width — the chart's declaration outranks this number, and this is
 * only the test for water nothing has charted as a channel.
 */
export const NARROW_MAX_M = 150;


/**
 * The centerline the lane is built on: the buoy-pair midline, extended past
 * both ends to the charted extent of the fairway.
 *
 * Every consumer goes through this, so "where does the channel reach to" cannot
 * mean one thing to the lane builder and another to the unmarked-water rule
 * that skips already-laned stretches.
 */
export const laneCenterline = (sy, ko) => extendCenterline(systemCenterline(sy), ko && ko.chans);

/** Arc-length resample of an EN polyline at `step`, ending on the last point. */
function resampleEN(en, step) {
  const cum = [0];
  for (let i = 1; i < en.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(en[i].e - en[i - 1].e, en[i].n - en[i - 1].n));
  }
  const total = cum[cum.length - 1];
  if (!(total > 0)) return null;
  const atS = (s) => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const a = en[i - 1], b = en[i], seg = (cum[i] - cum[i - 1]) || 1;
    const t = Math.max(0, Math.min(1, (s - cum[i - 1]) / seg));
    return { e: a.e + (b.e - a.e) * t, n: a.n + (b.n - a.n) * t };
  };
  const out = [];
  for (let s = 0; s < total - 1e-6; s += step) out.push(atS(s));
  out.push(en[en.length - 1]);
  return { pts: out, total, at: atS };
}

/**
 * The same, with the samples ANCHORED: the grid starts again at each of `anchors` (stations along `en`, meters), and
 * between two anchors the samples are spaced evenly at the whole number of steps nearest `step`. Returns what
 * resampleEN returns and `st`, each sample's station along `en`.
 *
 * ⚠ WHY (2026-10-10, the reach lane at Fox Point): a grid begun at the path's first point puts every sample of a
 * long route where the route's length BEFORE it says. His westbound Go-To got 10.9 m longer below the Memorial
 * Bridge - another fix's doing - and 15 km on, at Fox Point, every sample of the buoyed reach's lane fell 10.9 m
 * further along: its cap read at the apex of the turn round Eight-Foot Rock Buoy 2 went from 11 m to 24 m, and the
 * lane, eased from there, moved 27 m. Over one 35 m period that lane swung 29 m, and elsewhere on the same route 68 m.
 * Anchored, a sample stands where the path round it says, from the anchor before it on.
 */
function resampleAnchoredEN(en, step, anchors) {
  const base = resampleEN(en, step);
  if (!base) return null;
  const { total, at } = base;
  const marks = [0, ...anchors.filter((s) => s > 0 && s < total).sort((a, b) => a - b), total];
  const st = [];
  for (let k = 1; k < marks.length; k++) {
    const u = marks[k - 1], v = marks[k], n = Math.max(1, Math.round((v - u) / step));
    for (let j = 0; j < n; j++) st.push(u + (v - u) * j / n);
  }
  const pts = st.map(at);
  pts.push(en[en.length - 1]); st.push(total);
  return { pts, total, at, st };
}

// ── The marked lane ─────────────────────────────────────────────────────────

/**
 * Ride the Rule 9 lane along a BUOYED channel, spliced into a routed path.
 *
 * ⚠ ITS CAPTURE IS AS IT ALWAYS WAS (2026-10-04). A first cut stopped it capturing in charted
 * water, so that the chart's lane could have it; where the chart's lane then declined that
 * water (a side channel opening abeam, a basin) nothing laned her at all - outbound at Pearl
 * Harbor she went 54 m to port of the buoy line this lane had held her 91-97 m to starboard of.
 * The chart's lane now runs after it and overrides only the water it rides (`chartOwnership`),
 * which also undoes what this lane makes of a charted channel's buoys (it once replaced 3.5 km
 * of the charted Piscataqua with the buoy centerline, to within 0.05 of the port edge).
 *
 * @returns {{path:Array, used:boolean, partial:boolean, patchy:boolean, laned:?object,
 *            others:Array}} `laned` is the system ridden and the stretch of its centerline
 *   the lane was built on; `others` are the systems that qualified and were NOT ridden;
 *   `patchy` is the part of `partial` that is about this lane's own delivery.
 */
export function buoyChannelLane(pathLL, frame, ko, buf, opts = {}) {
  const nil = { path: pathLL, used: false, partial: false, patchy: false, laned: null, others: [] };
  if (!pathLL || pathLL.length < 2 || !ko || !ko.sys || !ko.sys.length) return nil;
  const en = pathLL.map((p) => frame.toEN(p));

  // INVARIANT 2. Densify the ROUTED path, find the stretch of it that actually
  // runs along a channel, and replace only that stretch.
  const SSTEP = Math.max(15, buf * 4);
  const rs = resampleEN(en, SSTEP);
  if (!rs) return nil;
  const base = rs.pts;
  if (base.length < 3) return nil;

  const proj = (pt, cl) => {
    let bd = 1e18, bu = 0, bh = 0;
    for (let i = 1; i < cl.length; i++) {
      const a = cl[i - 1], b = cl[i], dx = b.e - a.e, dy = b.n - a.n;
      const l2 = dx * dx + dy * dy || 1;
      let t = ((pt.e - a.e) * dx + (pt.n - a.n) * dy) / l2;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(pt.e - (a.e + t * dx), pt.n - (a.n + t * dy));
      if (d < bd) {
        bd = d; bu = (i - 1) + t;
        const ha = a.hw ?? 0, hb = b.hw ?? ha;
        bh = ha + (hb - ha) * t;
      }
    }
    return { d: bd, u: bu, hw: bh };
  };
  const clLen = (cl, u0, u1) => {
    let L = 0;
    const a = Math.min(u0, u1), b = Math.max(u0, u1);
    for (let i = Math.floor(a); i < Math.ceil(b) && i < cl.length - 1; i++) {
      const lo = Math.max(a, i) - i, hi = Math.min(b, i + 1) - i;
      L += Math.hypot(cl[i + 1].e - cl[i].e, cl[i + 1].n - cl[i].n) * (hi - lo);
    }
    return L;
  };

  // Pick the system the ROUTED PATH ACTUALLY RUNS ALONG — the longest stretch
  // of it inside a channel — rather than guessing from a boat-to-target straight
  // line. That is what the splice needs.
  let pick = null;
  const qualified = [];
  for (const sy of ko.sys) {
    const cl = laneCenterline(sy, ko);
    if (cl.length < 2) continue;
    let i0 = -1, i1 = -1;
    for (let i = 0; i < base.length; i++) {
      const q = proj(base[i], cl);
      // A transit running just outside the buoys is still using that channel — but
      // "just outside" is a fixed standoff, NOT a multiple of the channel's own width.
      // See LANE_CAPTURE_STANDOFF_M for the 681 m leg that became 829 m.
      if (q.d <= q.hw + LANE_CAPTURE_STANDOFF_M(buf)) { if (i0 < 0) i0 = i; i1 = i; }
    }
    if (i0 < 0 || i1 <= i0) continue;
    const runM = (i1 - i0) * SSTEP;
    if (runM < Math.max(120, buf * 30)) continue;              // a real stretch, not a brush past
    const qa = proj(base[i0], cl), qb = proj(base[i1], cl);
    if (clLen(cl, qa.u, qb.u) < 0.5 * runM) continue;          // ALONG the channel, not across it
    // ONE SYSTEM IS LANED PER LEG. A transit down two successive buoyed
    // channels rides the second dead on its centerline — the head-on position —
    // and nothing downstream could tell, because the flag only recorded "a lane
    // was ridden". Count what qualified so the caller can say `partial`.
    qualified.push(sy);
    if (!pick || runM > pick.runM) pick = { cl, i0, i1, runM, sy };
  }
  if (!pick) return nil;
  const partialSystems = qualified.length > 1;
  const { cl, i0, i1 } = pick;
  const pa = proj(base[i0], cl), pb = proj(base[i1], cl);

  // INVARIANT 5. A real ENC channel may have 2–3 buoy pairs over kilometers,
  // which leaves ONE interior vertex whose tangent is computed from itself — a
  // zero-length starboard vector, so no offset is applied at all. Measured on
  // the live Erie channel: 7% starboard, mean −0.08·hw.
  const CSTEP = Math.max(15, buf * 5);
  const ptAt = (u) => {
    const i = Math.max(0, Math.min(cl.length - 2, Math.floor(u))), t = u - i;
    const a = cl[i], b = cl[i + 1], ha = a.hw ?? 0, hb = b.hw ?? ha;
    return { e: a.e + (b.e - a.e) * t, n: a.n + (b.n - a.n) * t, hw: ha + (hb - ha) * t };
  };
  const runLen = clLen(cl, pa.u, pb.u);
  const NS = Math.max(2, Math.ceil(runLen / CSTEP));
  const mids = [];
  for (let k = 0; k <= NS; k++) mids.push(ptAt(pa.u + (pb.u - pa.u) * (k / NS)));  // travel order
  if (mids.length < 2) return nil;

  const STANDOFF = Math.max(buf + 2, 6);
  const clearEN = (P, Q) => {
    const L = Math.hypot(Q.e - P.e, Q.n - P.n);
    const n = Math.max(1, Math.ceil(L / Math.max(2, buf / 2)));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      if (blocked({ e: P.e + (Q.e - P.e) * t, n: P.n + (Q.n - P.n) * t }, ko, buf)) return false;
    }
    return true;
  };

  // INVARIANT 4, pass 1 — the largest offset whose POINT is in clear water.
  // On the inbound side of Erie the starboard half is shoal and 22 of 54 lane
  // points genuinely could not take the full quarter-width.
  const SBv = [], want = new Float64Array(mids.length);
  for (let i = 0; i < mids.length; i++) {
    const a = mids[Math.max(0, i - 1)], b = mids[Math.min(mids.length - 1, i + 1)];
    let te = b.e - a.e, tn = b.n - a.n;
    const tl = Math.hypot(te, tn) || 1; te /= tl; tn /= tl;
    SBv.push([tn, -te]);                                    // starboard of travel
    const hw = mids[i].hw ?? 0;
    const at = (o) => ({ e: mids[i].e + tn * o, n: mids[i].n - te * o });
    let off = Math.min(hw * LANE_FRAC, Math.max(0, hw - STANDOFF)), k = 0;
    while (off > 0.5 && blocked(at(off), ko, buf) && k < 12) { off *= 0.7; k++; }
    want[i] = blocked(at(off), ko, buf) ? 0 : off;
  }
  // Pass 2 — SLEW-LIMIT so the lane eases in and out of foul stretches instead
  // of stepping. A step between neighbors laid a rung across a shoal corner;
  // a one-way forward sweep was sticky and collapsed the whole lane downstream
  // of the first tight spot (the inbound lane kept 54 of ~190 points). Both
  // passes only ever REDUCE, so no point is pushed past the clear-water limit.
  const segLen = runLen / Math.max(1, mids.length - 1), gSlew = 0.25 * segLen;
  for (let i = 1; i < mids.length; i++) want[i] = Math.min(want[i], want[i - 1] + gSlew);
  for (let i = mids.length - 2; i >= 0; i--) want[i] = Math.min(want[i], want[i + 1] + gSlew);

  const lane = [];
  for (let i = 0; i < mids.length; i++) {
    const p = { e: mids[i].e + SBv[i][0] * want[i], n: mids[i].n + SBv[i][1] * want[i] };
    lane.push(blocked(p, ko, buf) ? { e: mids[i].e, n: mids[i].n } : p);
  }
  if (!lane.length) return nil;

  // INVARIANT 2, the splice: routed approach + lane + routed departure.
  const post = base.slice(i1 + 1);
  if (!post.length) post.push(en[en.length - 1]);
  const seq = [en[0], ...base.slice(1, i0), ...lane, ...post];

  // INVARIANT 3. Verify every leg. A blocked one is re-routed; if it cannot be,
  // or the lane needs more than a couple of rescues (meaning it does not fit
  // this path), abandon the lane and hand back the routed path untouched.
  let rescues = 0;
  const out = [{ lon: pathLL[0].lon, lat: pathLL[0].lat }];
  for (let i = 0; i < seq.length - 1; i++) {
    const Pp = seq[i], Qp = seq[i + 1], Qll = frame.fromEN(Qp.e, Qp.n);
    if (clearEN(Pp, Qp)) { out.push({ lon: Qll.lon, lat: Qll.lat }); continue; }
    if (++rescues > 3) return nil;
    const sub = legPath(frame.fromEN(Pp.e, Pp.n), Qll, frame, ko, buf);
    if (!(sub && sub.length)) return nil;
    for (const p of sub) out.push({ lon: p.lon, lat: p.lat });
  }
  // A RESCUE IS AN UN-LANED PATCH: legPath's detour is lawful but carries no
  // starboard bias, so a lane that needed rescuing was not delivered end to end.
  //
  // ⚠⚠ AND AN OFFSET OF ZERO IS THE CENTERLINE - THE HEAD-ON POSITION - SO `used` MAY NOT
  // CLAIM A LANE THE GEOMETRY NEVER DELIVERED. `want[i]` reaches 0 two ways: the shrink loop
  // above can exit on `k < 12` with `off` still blocked, and pass 2's slew limit can drag a
  // neighbor down to it. Either way the lane point collapses ONTO the centerline while
  // `used: true` had the page banner "routed to starboard of the channel centerline
  // (Rule 9)" - a claim of keeping right, made about a route sitting exactly where a head-on
  // meeting happens. The two-system guard above counts SYSTEMS; this is the same failure one
  // level down, counted per POINT.
  //
  // STANDOFF / 2 is the "is this a lane at all" floor rather than a bare `> 0`, because the
  // shrink loop can also leave a near-zero survivor - off = 0.519 m when the final `blocked`
  // happens to clear - which is a centerline route by any operational reading.
  const flat = want.reduce((a, w) => a + (w > STANDOFF / 2 ? 0 : 1), 0);
  if (flat === want.length) return nil;    // nothing delivered: hand back the routed path
  const patchy = rescues > 0 || flat > want.length / 4;
  return { path: out, used: true, partial: partialSystems || patchy, patchy,
           laned: { sys: pick.sy, cl, u0: Math.min(pa.u, pb.u), u1: Math.max(pa.u, pb.u) },
           others: qualified.filter((sy) => sy !== pick.sy) };
}

// ── The chart's own channels, and the marks that stand alone ─────────────────
//
// ⚠⚠ THE CHART COMES FIRST, THE BUOYS SECOND (Andy, 2026-10-03, on a Go-To from New Castle
// up the Piscataqua to Adams Point: "the ASV does not run to the right side of the ENC
// marked channel for most of the run. It seems to run to the right of a channel only when
// there are buoy pairs. Any given ASV should recognize a channel from the ENC before
// relying on buoy placement." And of the buoys: "using the red-right-returning paradigm a
// vessel should keep red buoys to the right and green buoys to the left when returning to
// port. Often this means keeping the buoy close to the track rather than at great
// distance ... Often, there are not paired buoys but single buoys of a particular color.").
//
// MEASURED on that route, replayed on his chart: 5.5 km of its 18 km lies in a charted
// fairway (Badgers Island to the Turning Basin). A charted polygon only ever decided
// WHETHER the unmarked lane might fire; the lane's edges came from the banks, both of which
// had to answer within max(120, buf*30) m, and the Piscataqua is wider than that. So no
// lane was built in the charted channel at all, and on its bends the route lay along the
// PORT edge (0.03 to 0.11 of the way across).
//
// HIS THREE CALLS, asked before any of this was written: a channel on the ENC is a charted
// Fairway or Dredged Area and nothing else (not the deep-water band); where none is charted
// the buoys shape the route, singles included; and a buoy kept to starboard is passed at
// 10 m, or twice the buffer where that is more.
//
// ⚠⚠ THE SHAPE OF IT (v3, 2026-10-04), AND WHY. The first cut (v2) made every other stage
// STAND DOWN wherever a point lay inside a charted ring, then laid the chart's lane over
// what was left, pinned to the routed path wherever it declined a sample. Its review found
// that wrong at the root: the chart's lane declines a sample wherever side water opens
// abeam (a side channel, a berth, a basin, a sharp bend), and then NOTHING laned her there -
// Pearl Harbor outbound went 54 m to port of the buoy line the old pipeline held 91-97 m to
// starboard of. So now:
//   1. the pair lane and the unmarked lane run EXACTLY as they did before any of this;
//   2. `chartOwnership` decides which samples the chart's lane RIDES - measured, not
//      point-in-ring - carrying the edges over an opening or a short gap between rings;
//   3. the marks stage keeps the marks of the water the chart does NOT ride (in a wide
//      fairway or a basin it declines, too);
//   4. the chart's lane runs LAST and overrides only the samples it owns, leaving every
//      other vertex of the path where the stages before put it;
//   5. what it delivered is measured on the route that SHIPS (`chartedRide`), and a lane it
//      did not deliver is said (PARTIAL), never claimed.

/** How far a charted channel is marched for, across her track or along it, in meters. */
export const CHART_MARCH_MAX_M = 2000;

/**
 * How far OUTSIDE a charted channel a path may run between two stretches of it and still be
 * following it, in meters.
 *
 * The router takes the inside of a bend. At Boiling Rock the Go-To above ran 13 to 90 m
 * outside the charted fairway for 1.7 km between two stretches inside it, further than the
 * 60 m a path beside a channel is captured at (LANE_CAPTURE_STANDOFF_M), so the lane would
 * have let go of her round the whole bend. A path that leaves a channel and never comes back
 * to it is not bridged: only the water BETWEEN two stretches of the channel is - measured
 * stretches either side, found past a little declined water at the edge she crosses
 * (chartOwnership's bend cut, 2026-10-07: the Newington pier).
 */
export const CHART_BRIDGE_REACH_M = 200;

/**
 * "PROCEEDING ALONG THE COURSE OF" A CHANNEL (Rule 9(a)'s own words): the charted water must
 * run this many times further ALONG her track than it does ACROSS it.
 *
 * A path crossing a fairway is in it too, and so is one cutting a corner of a turning basin
 * on its way somewhere else. Shifting either to the starboard quarter slides it hundreds of
 * meters along the channel. 1.5 is a track within about 34 degrees of the channel's axis.
 */
export const CHART_ALONG_RATIO = 1.5;

/** The steepest a lane may ease across her track: lateral meters per meter along. */
export const LANE_SLEW = 0.35;

/**
 * THE EDGES ARE CARRIED OVER WATER THE MEASUREMENT CANNOT READ, up to this far, in meters.
 *
 * ⚠ THIS IS THE FIX FOR THE BLOCKING FINDING. Measured across her track, a fairway with a side
 * channel, a berth, a turning basin or a sharp bend opening off it reads as kilometers wide,
 * so it fails the "along" test and the first cut let go of her there and eased her back onto
 * the routed path for ~370 m each side: through a synthetic T-junction she ran 630 m west of
 * the centerline, past five berths 2,995 m of 3,000, and outbound at Pearl Harbor she went
 * 54 m to PORT of the buoy line. The channel's two edges either side of an opening are where
 * they were; the lane is carried across it on the edges measured before and after it.
 */
export const CHART_INTERP_M = 600;

/** ... of which this much may lie outside charted water altogether: a gap between two rings
 *  end to end (22 m dropped the first cut's lane for 455 m). */
export const CHART_GAP_M = 200;

/**
 * A SIDE OPENS where it stands further out than that side's median over the window round it
 * by this much (CHART_OPENING_M, or this fraction of the median width where that is more).
 * Such a sample is read as an opening and carried over like one the measurement declined - a
 * dredged berth beside the fairway moved the first cut's lane up to 13 m outside the fairway.
 * The fraction was a quarter at first: a berth 40 m deep off a 200 m channel stood inside it
 * and drew the lane 17 m toward itself. (Read too eagerly, a real widening is only carried as
 * the narrower channel for a while - the carried edge is a bound, never a widening.)
 */
export const CHART_OPENING_M = 30;
export const CHART_OPENING_FRAC = 0.15;
export const CHART_EDGE_WINDOW_M = 600;
/** ... and only the samples of that window running within 10 degrees of its own track are
 * read, each moved by where it stands across that track (see chartOwnership's OPENINGS). */
export const CHART_OPEN_PARALLEL_COS = Math.cos(10 * Math.PI / 180);
/** The search's path is rounded over this much either way before the lane is measured
 * across it (see chartOwnership's `lat`). */
export const CHART_BASE_ROUND_M = 50;
/** The chart's cross-sections are square to her course over this much either way (see
 * chartOwnership's tangents). */
export const CHART_TAN_M = 75;
/** A run's end samples whose cross-section is narrower than this share of the run's median
 *  width are the channel's END, not the channel (see chartOwnership). */
export const CHART_END_SLIVER = 0.5;
/** The cone (chartOwnership) reads a sample's band from the owned neighbors no further off along
 *  her path than this, each neighbor's limits as it measured them across its own track. */
export const CHART_CONE_REACH_M = 600;
/** ... where her path runs straight (within 3 degrees) through the neighbor; and only a neighbor
 *  on the stretch she runs straight along with the sample may take its lane to port of the
 *  middle (see chartOwnership's cone). */
export const CHART_CONE_STRAIGHT_COS = Math.cos(3 * Math.PI / 180);
/** THE CHART'S LANE GIVES WAY TO A BUOY IT WOULD LEAVE ON ITS WRONG HAND (2026-12-04, phase 4 of chart first, buoys by
 *  role): the water within this of the mark, along her path either way, is not the chart's, and the marks stage brings her
 *  past it on its proper hand (meters; my number - room for the marks stage's run past a mark and its joins). */
export const CHART_GIVE_WAY_M = 300;

/** The charted channels of a model: its Fairway and Dredged Area rings, not the buoy-gate corridors - and (2026-12-04,
 *  phase 4 of chart first, buoys by role) the corridors about its recommended tracks and ranges (keepouts.js trackChans):
 *  the chart's lane rides a track as it rides a fairway, right of the line. (`tracks` false: the Fairway and Dredged Area
 *  rings alone.)
 *  ... AND THE LANES OF THE CHART'S ROUTES (2026-12-04, the routing measures - keepouts.js routeAreas, `ko.routes`): a
 *  two-way route and a deep-water route are ridden as a fairway is (his call: "Like a fairway"), and a traffic lane WITH
 *  ITS FLOW on its starboard edge (his call: "Use lanes with the flow") - chartOwnership, WHERE SHE RIDES A ROUTE'S LANE. A one-way lane
 *  is ridden only where she runs with its flow (routeAlong), and one whose direction the chart copy does not carry is
 *  not ridden at all. `routes`: 'all' (the lane), 'twoway' (channel first's: the routes she is brought into -
 *  channelfirst.js cfRings), false (none). A lane that holds a charted channel or a track's corridor is none of them
 *  (keepouts.js ringHolds, `holdsChannel`): the channel governs there. */
export const chartRings = (ko, tracks = true, routes = 'all') => [
  ...((ko && ko.chans) || []).filter((c) => c.charted),
  ...(tracks ? (ko && ko.trackChans) || [] : []),
  ...(routes ? ((ko && ko.routes) || []).filter((c) => !c.unread && !c.holdsChannel && (routes === 'all' || !c.oneWay)) : []),
];
/** The chart's lane's names for the lanes of a route (keepouts.js routeAreas `src`). */
export const ROUTE_SRCS = new Set(['route', 'deepwater', 'tss']);
/** A route this wide across her track or more has no middle to ride three quarters across: she keeps to its starboard
 *  half, no nearer the middle than ROUTE_HALF_IN of its width and no nearer its starboard edge than that (his call,
 *  2026-12-04, "Like a fairway": ridden as a fairway, and in one too wide for a middle - Boston's whale routes - kept to
 *  its starboard half wherever she is in one). Channel first's own MAX_WIDTH_M (meters). */
export const ROUTE_WIDE_M = 800;
/** ... an eighth of the width (my number: 460 m in Boston's 3.7 km whale routes). */
export const ROUTE_HALF_IN = 1 / 8;
/** A traffic lane is ridden on its starboard edge, as a ship keeps to it (his call, "Use lanes with the flow"): this share of its
 *  width in from that edge, the standoff at least (my number: an eighth - 250-350 m in Boston's 2-3 km lanes). */
export const ROUTE_TSS_IN = 1 / 8;
/** Her course runs along a route's lane where it is within this of the line the chart says the lane runs on (ORIENT) - its
 *  reciprocal too in a two-way lane, its flow alone in a one-way one (degrees; my number). */
export const ROUTE_ALONG_DEG = 30;
/** How far a route's lane is marched across her track (meters: Boston's whale routes are 2.6-3.7 km wide, its traffic
 *  lanes 2-3 km), at ROUTE_MARCH_STEP_M and then to the lane's own step. */
export const ROUTE_MARCH_MAX_M = 8000;
export const ROUTE_MARCH_STEP_M = 20;
/** The smaller angle between two bearings, degrees 0-180. */
const bearingGap = (a, b) => { const d = Math.abs((((a - b) % 360) + 540) % 360 - 180); return d; };
/** Whether a course `brg` (degrees true) runs along the route lane `c` (ROUTE_ALONG_DEG): null where the lane carries no
 *  direction (the caller measures it instead). */
export function routeAlong(brg, c) {
  if (c.orient == null) return null;
  const d = bearingGap(brg, c.orient);
  return c.oneWay ? d <= ROUTE_ALONG_DEG : (d <= ROUTE_ALONG_DEG || d >= 180 - ROUTE_ALONG_DEG);
}

/** The unit tangent and its starboard normal at each point of an EN polyline, over `h`
 *  points either way. */
function tangentsEN(samp, h = 1) {
  const SB = [], TAN = [], N = samp.length;
  for (let i = 0; i < N; i++) {
    const a = samp[Math.max(0, i - h)], b = samp[Math.min(N - 1, i + h)];
    let te = b.e - a.e, tn = b.n - a.n;
    const tl = Math.hypot(te, tn) || 1; te /= tl; tn /= tl;
    TAN.push([te, tn]); SB.push([tn, -te]);
  }
  return { SB, TAN };
}

/**
 * Follow the wanted offset `T` no steeper than `g` per sample, eased the same going in as
 * coming out, and ZERO at every pinned sample.
 *
 * ⚠ THE PINS ARE WHY SHE DOES NOT OVERSHOOT A CHANNEL SHE IS LEAVING THROUGH ITS SIDE. Eased
 * freely, a lane 300 m to starboard of a path that turns out of the channel through its port
 * side was still 150 m off the routed path where the channel ended (drawn at the Turning
 * Basin). Where she runs off the END of a channel the pin is put beyond it instead
 * (`chartOwnership`'s ramps), so she holds the lane to the end and eases off in the water
 * past it - not, as the first cut did, 350 m early, left of center, before a 208 m swing. (A
 * lane to PORT of her path is not held past the end: it eases in inside the channel.)
 *
 * `jog` (optional): how far the path itself moves across the SEARCH's path between samples
 * i-1 and i (chartOwnership's `lat`). The shift may change by that much more there, so a lane
 * whose line is straight is not eased in short of it where the path it shifts jogs: where the
 * pair lane hands a straight fairway to the chart after easing back 130 m across it, the slew
 * alone swung the lane 34-75 m about its +50 line. (Made the lane's own across the search's
 * path outright, it also reshaped the lane at a square corner of that path, where "across it"
 * means little: the bay into Roosevelt Inlet.)
 */
export function slewField(T, g, pin, jog) {
  const N = T.length, F = new Float64Array(N), B = new Float64Array(N), E = new Float64Array(N);
  const gi = (i) => g + ((jog && jog[i]) || 0);                    // between i-1 and i
  for (let i = 1; i < N; i++) F[i] = Math.max(F[i - 1] - gi(i), Math.min(F[i - 1] + gi(i), T[i]));
  for (let i = N - 2; i >= 0; i--) B[i] = Math.max(B[i + 1] - gi(i + 1), Math.min(B[i + 1] + gi(i + 1), T[i]));
  const ub = new Float64Array(N).fill(Infinity);
  let d = Infinity;
  for (let i = 0; i < N; i++) { d = pin[i] ? 0 : d + gi(i); ub[i] = d; }
  d = Infinity;
  for (let i = N - 1; i >= 0; i--) { d = pin[i] ? 0 : d + gi(i + 1); ub[i] = Math.min(ub[i], d); }
  for (let i = 0; i < N; i++) E[i] = Math.max(-ub[i], Math.min(ub[i], (F[i] + B[i]) / 2));
  return E;
}

function median(a) {
  if (!a.length) return NaN;
  const s = Float64Array.from(a).sort(), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * WHICH SAMPLES OF A PATH THE CHART'S OWN LANE RIDES, and where on each.
 *
 * The path is resampled every max(25, buf*7) m. A sample is the chart's (`own`) where she is
 * proceeding ALONG a charted channel (CHART_ALONG_RATIO) in a stretch at least
 * max(120, buf*30) m long that is inside it somewhere; a path beside the channel is captured
 * within LANE_CAPTURE_STANDOFF_M, and a bend cut between two stretches of it within
 * CHART_BRIDGE_REACH_M. Its cross-section is the POLYGON's, marched across her track - on
 * the FAIRWAY's rings wherever she is in one, so a dredged berth beside it is not part of
 * it - and the lane is three quarters of the way across, a quarter of the width in from the
 * starboard edge (`T`, meters to starboard of the sample).
 *
 * Over an opening, a sample the measurement declines, or a short gap between rings, the
 * edges either side are CARRIED (CHART_INTERP_M, CHART_GAP_M). The lane is capped so that,
 * eased no steeper than LANE_SLEW, it is inside a narrower stretch ahead or behind by the time
 * she reaches it (the first cut overshot a width step by 16 m, with 70-90 m jumps where a bank
 * stood) - to port of the middle only for a narrowing on the stretch she runs straight along. And
 * where she runs off the END of the channel the samples beyond it carry the lane on (`ramp`)
 * long enough to ease back to the path in the water past it - a lane to starboard of her path
 * only; one to port of it eases in inside the channel (THE ENDS, below).
 *
 * Shared, so the marks stage and the lane agree about which water is the chart's.
 *
 * @returns {?object} {samp, st, N, STEP, SB, TAN, ch, own, ramp, T, en} or null with no
 *   charted channel in reach.
 * `opts.tracks` false: the Fairway and Dredged Area rings alone, not the tracks' corridors (chartRings). `opts.giveWay`:
 *   the marks the chart's lane gives way to (CHART_GIVE_WAY_M).
 */
export function chartOwnership(pathLL, frame, ko, buf, baseLL = null, clr = buf, opts = {}) {
  const rings = chartRings(ko, opts.tracks !== false, opts.routes ?? 'all');
  if (!pathLL || pathLL.length < 2 || !rings.length) return null;
  const en = pathLL.map((p) => frame.toEN(p));
  const STEP = Math.max(25, buf * 7), MS = Math.max(2, buf / 2), STANDOFF = Math.max(buf + 2, 6);
  const rs = resampleEN(en, STEP);
  if (!rs || !(rs.total > 3 * STEP)) return null;
  const samp = rs.pts, N = samp.length;
  if (N < 4) return null;
  // ⚠ WHERE EACH SAMPLE STANDS ACROSS THE SEARCH'S OWN PATH (`baseLL`), meters to starboard.
  // The lane's cone and its slew are its own across THAT path: measured as shifts from a path
  // the pair lane had jogged 130 m across a straight fairway, a straight lane looked steep, and
  // was eased in 20-30 m short of its line where the pairs handed over to the chart.
  //   Measured against that path ROUNDED (CHART_BASE_ROUND_M either way, three passes): at a
  // square corner of it - the bay into Roosevelt Inlet at Lewes - the offset from the bare
  // corner ran 39, 21, 0, 18, 40 m over five samples, and the lane eased to and fro with it.
  const lat = new Float64Array(N);
  const brs = baseLL && baseLL.length >= 2 ? resampleEN(baseLL.map((p) => frame.toEN(p)), 10) : null;
  if (brs && brs.pts.length >= 3) {
    let b = brs.pts;
    const h = Math.max(1, Math.round(CHART_BASE_ROUND_M / 10));
    for (let pass = 0; pass < 3; pass++) {
      b = b.map((p, i) => {
        if (i === 0 || i === b.length - 1) return p;
        let se = 0, sn = 0, c = 0;
        for (let k = Math.max(0, i - h); k <= Math.min(b.length - 1, i + h); k++) { se += b[k].e; sn += b[k].n; c++; }
        return { e: se / c, n: sn / c };
      });
    }
    const bc = cumEN(b);
    for (let i = 0; i < N; i++) lat[i] = projectEN(b, bc, samp[i]).x;
  }
  const st = samp.map((_, i) => (i < N - 1 ? i * STEP : rs.total));
  const fair = rings.filter((c) => c.src === 'fairway');
  const inSet = (p, set) => {
    for (const c of set) if (inBB(p, c.bb, 0) && pinp(p, c.ring)) return true;
    return false;
  };
  const inAny = (p) => inSet(p, rings);
  // THE FAIRWAY BEFORE A DREDGED AREA BESIDE IT: a cross-section begun in a fairway is
  // measured on the fairway's rings alone.
  // ⚠ ... AND EITHER BEFORE A TRACK'S CORRIDOR (keepouts.js trackChans, 2026-12-04): one begun in a Fairway or a Dredged
  // Area is measured on those rings alone, one begun in a corridor on the corridors alone. Measured on all of them, a
  // track 120 m beside a Dredged Area took her lane out of the dredged channel to 190 m (the review of phase 4).
  // ⚠ ... AND ANY OF THEM BEFORE A ROUTE'S LANE (the routing measures, 2026-12-04): a cross-section begun in a Fairway, a
  // Dredged Area or a track's corridor is measured on those, one begun in a route's lane on the routes' lanes alone - a
  // deep-water route about a dredged channel is the channel's water where she is in the channel.
  const real = rings.filter((c) => c.src !== 'track' && c.src !== 'range' && !ROUTE_SRCS.has(c.src));
  const lanes = rings.filter((c) => c.src === 'track' || c.src === 'range');
  const routesS = rings.filter((c) => ROUTE_SRCS.has(c.src));
  const setAt = (p) => (fair.length && inSet(p, fair) ? fair : real.length && inSet(p, real) ? real
    : lanes.length && inSet(p, lanes) ? lanes : routesS.length && inSet(p, routesS) ? routesS : rings);
  // (the route lanes a point stands in)
  const routesAt = (p) => routesS.filter((c) => inBB(p, c.bb, 0) && pinp(p, c.ring));
  // INVARIANT 1, as in the unmarked lane: a mark is not a wall.
  const koWall = {
    polys: ko.polys || [], lines: ko.lines || [],
    points: (ko.points || []).filter((p) => !markNotWall(p)),
  };
  // ACROSS HER COURSE, NOT HER LEG: each cross-section is taken square to the path over
  // CHART_TAN_M either way. Square to a 100 m leg that stepped 120 m across a fairway, the
  // three-quarter point was right across the channel and 150 m up it, and the lane folded back.
  const { SB, TAN } = tangentsEN(samp, Math.max(1, Math.round(CHART_TAN_M / STEP)));
  const at = (i, x) => ({ e: samp[i].e + SB[i][0] * x, n: samp[i].n + SB[i][1] * x });

  // Across her track from sample i. An edge lies between the last step on one side of it and
  // the first on the other, so it is put half a step back (taken at the step that found it,
  // both edges read a step wide and the lane sat 1.5 m to starboard of the three-quarter line).
  const edge = (i, sg, from, S) => {
    if (S === routesS && routesS.length) return routeEdge(i, sg, from, S);
    for (let d = from + MS; d <= from + CHART_MARCH_MAX_M; d += MS) if (!inSet(at(i, sg * d), S)) return d - MS / 2;
    return null;
  };
  // A ROUTE'S LANE IS MARCHED FURTHER, AND COARSE FIRST (2026-12-04): Boston's whale routes are 3.7 km wide and its traffic
  // lanes 3 km, past CHART_MARCH_MAX_M from a sample near one edge - so to ROUTE_MARCH_MAX_M, ROUTE_MARCH_STEP_M at a time,
  // and the last step again at the lane's own (MS): the edge to the half step, as edge's.
  const routeEdge = (i, sg, from, S) => {
    const D = ROUTE_MARCH_STEP_M;
    let d = from;
    while (d + D <= from + ROUTE_MARCH_MAX_M && inSet(at(i, sg * (d + D)), S)) d += D;
    if (d + D > from + ROUTE_MARCH_MAX_M) return null;
    for (let q = d + MS; q < d + D; q += MS) if (!inSet(at(i, sg * q), S)) return q - MS / 2;
    return d + D - MS / 2;
  };
  const chord = (i, reach) => {
    if (inAny(samp[i])) {
      const S = setAt(samp[i]);
      // ⚠ ... AND A DREDGED AREA BESIDE THE FAIRWAY IS STILL NOT THE CHANNEL. A sample in one
      // whose cross-section runs on, in charted water all the way, into a fairway (within
      // CHART_BRIDGE_REACH_M) is measured on the fairway: measured on both, a path that stepped
      // into a dredged patch beside a 200 m fairway took the 400 m of the two together for the
      // channel, and the lane ran down the fairway's middle past it.
      if (S !== fair && fair.length) {
        let best = null;
        for (const sg of [1, -1]) {
          for (let d = MS; d <= CHART_BRIDGE_REACH_M; d += MS) {
            const p = at(i, sg * d);
            if (!inAny(p)) break;
            if (!inSet(p, fair)) continue;
            const end = edge(i, sg, d, fair);
            if (end != null && (!best || d < best.d)) best = { d, sg, end };
            break;
          }
        }
        if (best) {
          const g = best.d - MS / 2;
          return best.sg > 0 ? { xL: g, xR: best.end, inside: true, S: fair } : { xL: -best.end, xR: -g, inside: true, S: fair };
        }
      }
      const r = edge(i, 1, 0, S), l = edge(i, -1, 0, S);
      return r != null && l != null ? { xL: -l, xR: r, inside: true, S } : null;
    }
    // Outside: the nearest charted water across her track, within `reach`, over open water.
    const look = (sg) => {
      let d = MS;
      for (; d <= reach; d += MS) if (inAny(at(i, sg * d))) break;
      if (d > reach) return null;
      for (let w = MS; w < d; w += MS) if (blocked(at(i, sg * w), koWall, buf)) return null;
      const S = setAt(at(i, sg * d)), end = edge(i, sg, d, S);
      return end == null ? null : { g: d - MS / 2, end, S };
    };
    const r = look(1), l = look(-1);
    if (r && (!l || r.g <= l.g)) return { xL: r.g, xR: r.end, inside: false, S: r.S };
    if (l) return { xL: -l.end, xR: -l.g, inside: false, S: l.S };
    return null;
  };
  const AS = Math.max(MS, 10), MIN_RUN = Math.max(120, buf * 30);
  // ... and never less than a real stretch of it (MIN_RUN): a dredged patch 55 x 90 m, 15 m off
  // a fairway, was 1.6 of its width long - "along" - and her path, stepping into it, was laned
  // three quarters across THE PATCH, 216 m to port of the fairway's middle.
  const along = (i, c) => {
    const m = at(i, (c.xL + c.xR) / 2), need = Math.max(CHART_ALONG_RATIO * (c.xR - c.xL), MIN_RUN);
    // A ROUTE'S LANE SAYS WHICH WAY IT RUNS (ORIENT, 2026-12-04): she runs along it where her course is within
    // ROUTE_ALONG_DEG of that line - of its flow alone in a one-way lane, so a lane she would run against is never hers
    // to ride (routeAlong). A lane 3 km wide is 4.5 km "along" by the measure below, past any march; and a lane cut at
    // the cells' seams into pieces 300 m long says nothing by its extent. Where no lane there carries a direction, the
    // extent is measured as a channel's is, coarse.
    if (c.S === routesS) {
      const rs = routesAt(m), brg = (Math.atan2(TAN[i][0], TAN[i][1]) * 180 / Math.PI + 360) % 360;
      const said = rs.map((r) => routeAlong(brg, r)).filter((v) => v != null);
      if (said.length) return said.some((v) => v);
      let ext = 0;
      for (const sg of [1, -1]) {
        for (let d = ROUTE_MARCH_STEP_M; d <= ROUTE_MARCH_MAX_M; d += ROUTE_MARCH_STEP_M) {
          if (!inSet({ e: m.e + TAN[i][0] * sg * d, n: m.n + TAN[i][1] * sg * d }, c.S)) break;
          ext += ROUTE_MARCH_STEP_M;
          if (ext >= need) return true;
        }
      }
      return false;
    }
    let ext = 0;
    for (const sg of [1, -1]) {
      for (let d = AS; d <= CHART_MARCH_MAX_M; d += AS) {
        if (!inSet({ e: m.e + TAN[i][0] * sg * d, n: m.n + TAN[i][1] * sg * d }, c.S)) break;
        ext += AS;
        if (ext >= need) return true;
      }
    }
    return false;
  };

  // 'good': measured; 'in': in charted water and not measured (or an opening); 'out': neither.
  // (`opts.captureM`: CHANNEL FIRST's own reach, channelfirst.js - how far beside a channel her route may run and still be
  //  measured against it. The lane's own capture is what it always was.)
  const CAPTURE = opts.captureM ?? LANE_CAPTURE_STANDOFF_M(buf);
  const ch = new Array(N).fill(null), kind = new Array(N).fill('out');
  for (let i = 1; i < N - 1; i++) {
    const c = chord(i, CAPTURE);
    if (c && along(i, c)) { ch[i] = c; kind[i] = 'good'; }
    else if (inAny(samp[i])) kind[i] = 'in';
  }
  // The bend cut: see CHART_BRIDGE_REACH_M.
  //   ⚠ BOUNDED ACROSS THE EDGE IT CROSSES (2026-10-07). A path leaving a channel at a shallow angle
  // lands a sample or two INSIDE it whose cross-section the measurement declines ('in'), and a cut
  // that began only right after a measured sample was never bridged: his RTH outbound past the
  // Newington pier stepped out over one such sample and the chart's lane let 525 m of it go - out of
  // the channel, past a 132 m ship at the pier (only at a standoff over 21.5 m, his 1.87 kn set's;
  // at 21.4 the same water left the channel cleanly and was bridged). The measured samples that bound
  // a cut may lie past CHART_TAN_M of declined water at either end; that water stays 'in', for the
  // carry below, which reads it between the measured samples once the cut is.
  //   ⚠ AND A BEND CUT IS NOT ASKED THE ALONG TEST. It is the water where her track does NOT run
  // along the channel - that is what cutting a bend is - and the channel measured along her heading
  // runs out across the bend: there the first sample out was declined with the channel 31-259 m to
  // port, 1.5 of its width not reached along her heading. Bounded on both
  // sides by water that IS measured along the channel, a sample needs only a cross-section within
  // CHART_BRIDGE_REACH_M over open water (`chord`).
  const EDGE_IN = Math.max(1, Math.round(CHART_TAN_M / STEP));
  for (let i = 1; i < N - 1; i++) {
    if (kind[i] !== 'out') continue;
    let a = i - 1, nA = 0;
    while (a > 0 && kind[a] === 'in' && nA < EDGE_IN) { a--; nA++; }
    let j = i;
    while (j < N - 1 && kind[j] === 'out') j++;
    let b = j, nB = 0;
    while (b < N - 1 && kind[b] === 'in' && nB < EDGE_IN) { b++; nB++; }
    if (kind[a] === 'good' && b < N - 1 && kind[b] === 'good') {
      const fill = [];
      for (let k = i; k < j; k++) {
        const c = chord(k, CHART_BRIDGE_REACH_M);
        if (!c) break;
        fill.push(c);
      }
      if (fill.length === j - i) for (let k = i; k < j; k++) { ch[k] = fill[k - i]; kind[k] = 'good'; }
    }
    i = j;
  }
  // OPENINGS: a side standing further out than it does along the window round it.
  //   ⚠ Read in sample i's own frame: a neighbor's edges are moved by where IT stands across
  // i's track, and only a neighbor running the same way (CHART_OPEN_PARALLEL_COS) is read at
  // all. Read as bare offsets from each sample, a path that jogs across a straight fairway (a
  // pair lane easing back to the search's path, 130 m) made its straight edges look like an
  // opening, and the stretch was the chart's no longer.
  const W = Math.max(2, Math.round(CHART_EDGE_WINDOW_M / STEP));
  const open = new Uint8Array(N);
  for (let i = 1; i < N - 1; i++) {
    if (kind[i] !== 'good') continue;
    const R = [], L = [], Wd = [];
    for (let j = Math.max(1, i - W); j <= Math.min(N - 2, i + W); j++) {
      if (kind[j] !== 'good' || TAN[j][0] * TAN[i][0] + TAN[j][1] * TAN[i][1] < CHART_OPEN_PARALLEL_COS) continue;
      const dj = (samp[j].e - samp[i].e) * SB[i][0] + (samp[j].n - samp[i].n) * SB[i][1];
      R.push(ch[j].xR + dj); L.push(ch[j].xL + dj); Wd.push(ch[j].xR - ch[j].xL);
    }
    if (R.length < 3) continue;
    const tol = Math.max(CHART_OPENING_M, CHART_OPENING_FRAC * median(Wd));
    if (ch[i].xR > median(R) + tol || ch[i].xL < median(L) - tol) open[i] = 1;
  }
  for (let i = 0; i < N; i++) if (open[i]) kind[i] = 'in';
  // CARRY THE EDGES over every stretch the measurement could not read, between good samples.
  for (let i = 1; i < N - 1; i++) {
    if (kind[i] === 'good') continue;
    let j = i, outM = 0;
    while (j < N - 1 && kind[j] !== 'good') { if (kind[j] === 'out') outM += STEP; j++; }
    const a = i - 1, b = j;
    if (kind[a] === 'good' && b < N - 1 && kind[b] === 'good'
        && (b - a) * STEP <= CHART_INTERP_M && outM <= CHART_GAP_M) {
      for (let k = i; k < j; k++) {
        const t = (k - a) / (b - a);
        let xL = ch[a].xL + (ch[b].xL - ch[a].xL) * t, xR = ch[a].xR + (ch[b].xR - ch[a].xR) * t;
        // ⚠ A CARRIED EDGE IS A BOUND, NOT A REPLACEMENT. Where she is in charted water the
        // polygon's own edge is still measured, and the nearer of the two is the edge: an
        // opening cannot widen the channel, and a channel that really narrows or bends there
        // is not laid over (carried straight through Portsmouth's bridges, the first carry
        // put the quarter-width line over land and the piers for 200 m).
        //   Measured from INSIDE the carried channel: from her sample where it is between the
        // carried edges, else from their middle where that is charted water. (Measured from a
        // sample that stood in other charted water beside it - outbound above Badgers Island -
        // the edge of THAT water clipped the channel's starboard edge to 1 m with its port edge
        // at 44, and the lane's cap carried the inverted chord 400 m either way.)
        const m = xL <= 0 && xR >= 0 ? 0 : (xL + xR) / 2, S = setAt(at(k, m));
        if (kind[k] === 'in' && xR > xL && inSet(at(k, m), S)) {
          const r = edge(k, 1, m, S), l = edge(k, -1, -m, S);
          if (r != null) xR = Math.min(xR, r);
          if (l != null) xL = Math.max(xL, -l);
        }
        // (`inside` is where she IS: a sample read as an opening is 'in' and may stand outside
        // the polygon - beside a fairway, one such sample at a turn had a path that never
        // entered it laned as if it had)
        ch[k] = { xL, xR, inside: inAny(samp[k]), S: ch[a].S, carried: true };
        kind[k] = 'good';
      }
    }
    i = j;
  }

  // ⚠ THE CHART'S LANE GIVES WAY TO A BUOY IT WOULD LEAVE ON ITS WRONG HAND (`opts.giveWay`, 2026-12-04, phase 4 of chart
  // first, buoys by role; his call: a lateral buoy's side is a HARD veto, and where the chart's lane and the buoys
  // disagree she is shifted within the channel to put the buoy on its hand). Within CHART_GIVE_WAY_M along her path of
  // each such mark the water is not the chart's: the marks stage brings her past it on its proper hand there, as it does
  // any mark outside the chart's water (channelLaneRoute). (`gave`: those samples - the chart's channel is still about
  // a mark there, and markPassRoute keeps a safe-water mark there to port as it would beside a lateral mark.)
  const gave = new Uint8Array(N);
  for (const g of opts.giveWay || []) {
    const pr = projectEN(samp, cumEN(samp), g);
    if (pr.beyond || Math.abs(pr.x) > MARK_REACH_M) continue;
    for (let i = 0; i < N; i++) if (Math.abs(st[i] - pr.s) <= CHART_GIVE_WAY_M) { kind[i] = 'out'; gave[i] = 1; }
  }
  // A real stretch, with her actually IN the channel somewhere along it (MIN_RUN, above).
  // WHERE SHE RIDES A ROUTE'S LANE (his calls, 2026-12-04). `rk[i]`: what the lane at sample i rides, where it is a
  // route's - 'tss' (a traffic separation scheme's lane or a recommended traffic lane: on its STARBOARD EDGE, an eighth
  // of its width in from it and never nearer than the standoff - ROUTE_TSS_IN); 'routeWide' / 'deepwaterWide' (a
  // two-way or a deep-water route wider than ROUTE_WIDE_M: anywhere in its STARBOARD HALF, an eighth of its width in
  // from the middle and from the edge - ROUTE_HALF_IN - where she already is if she is in that band, else its nearest
  // edge); 'route' / 'deepwater' (one no wider: three quarters across, as a fairway). A lane in a traffic lane AND a
  // route at once is the traffic lane's: its flow is the stricter. (null: a Fairway's, a Dredged Area's, a track's.)
  const rk = new Array(N).fill(null);
  const routeMode = (k, c) => {
    if (c.S !== routesS) return null;
    let rs = routesAt(at(k, (c.xL + c.xR) / 2));
    if (!rs.length) rs = routesAt(samp[k]);
    if (rs.some((r) => r.src === 'tss')) return 'tss';
    const dw = rs.length > 0 && rs.every((r) => r.src === 'deepwater');
    return (dw ? 'deepwater' : 'route') + (c.xR - c.xL > ROUTE_WIDE_M ? 'Wide' : '');
  };
  const T = new Float64Array(N), own = new Uint8Array(N);
  for (let i = 1; i < N - 1; i++) {
    if (kind[i] !== 'good') continue;
    let j = i, anyIn = false;
    while (j < N - 1 && kind[j] === 'good') { if (ch[j].inside) anyIn = true; j++; }
    if (anyIn && (j - i) * STEP >= MIN_RUN) {
      for (let k = i; k < j; k++) {
        const c = ch[k], w = c.xR - c.xL, mode = routeMode(k, c);
        let x = c.xL + w * (0.5 + LANE_FRAC / 2);
        x = w > 2 * STANDOFF ? Math.max(c.xL + STANDOFF, Math.min(c.xR - STANDOFF, x)) : (c.xL + c.xR) / 2;
        if (mode === 'tss' && w > 2 * STANDOFF) x = Math.max((c.xL + c.xR) / 2, c.xR - Math.max(STANDOFF, w * ROUTE_TSS_IN));
        else if (mode && /Wide$/.test(mode)) {
          const hi = c.xR - Math.max(STANDOFF, w * ROUTE_HALF_IN), lo = Math.min(hi, c.xL + w * (0.5 + ROUTE_HALF_IN));
          x = Math.max(lo, Math.min(hi, 0));
        }
        rk[k] = mode;
        // INVARIANT 4: where the quarter-width point is foul (a pier, a bridge's pier, a shoal),
        // the nearest to it that is clear either way, never to port of the middle of the channel
        // nor nearer its starboard edge than the standoff. Where none is, the sample is still
        // the lane's, and only it is eased toward the path below - pinned, it dragged a stretch
        // of the lane down with it at every pier of Portsmouth's bridges.
        const xs = x;
        const cands = [0];
        for (let f = 0.05; f <= 0.45 + 1e-9; f += 0.05) cands.push(-f, f);
        x = xs;
        // (in a set, one clear of the guard's standoff first - `clr` - and failing that one clear
        // of the buffer, as before: the standoff's re-gate splices what is left)
        found: for (const r of clr > buf ? [clr, buf] : [buf]) {
          for (const df of cands) {
            // (about the route's own line where she rides one - the fraction across that `xs` is - else three quarters,
            //  as it always was)
            const f = (mode ? (xs - c.xL) / w : 0.5 + LANE_FRAC / 2) + df, xc = c.xL + w * f;
            if (f < 0.5 - 1e-9 || (w > 2 * STANDOFF && (xc < c.xL + STANDOFF - 1e-9 || xc > c.xR - STANDOFF + 1e-9))) continue;
            if (!blocked(at(k, df === 0 ? xs : xc), ko, r)) { x = df === 0 ? xs : xc; break found; }
          }
        }
        T[k] = x; own[k] = 1;
      }
    }
    i = j;
  }
  // AN END'S OWN RING is the charted ring her lane stands in at the end of a run (the channel's
  // set where it stands in none). An END is HER LANE leaving it (`endsBy`, below), whatever
  // charted water lies past it: a fairway that ran into a dredged turning basin had no end (the
  // basin is charted), and the lane was eased back inside the fairway's last 250 m.
  //   ⚠ AND HER PATH LEAVING THE RUN'S END WATER TOO - the rings her lane and her path stand in
  // there - before her route ends (`pathLeaves`). Where her route ends in that water she leaves
  // the lane inside it: at Pearl Harbor, her destination 100 m on in the fairway and 190 m across
  // it, her lane already in the next ring of it past a junction, the lane was carried on to that
  // ring's end and hooked back round to her destination - a green light passed on her wrong hand.
  const ringsAt = (p, S) => S.filter((c) => inBB(p, c.bb, 0) && pinp(p, c.ring));
  const endRing = (i) => {
    const S = ch[i].S || rings, here = ringsAt(at(i, T[i]), S);
    return here.length ? here : S;
  };
  const pathLeaves = (i, sg) => {
    const S = ch[i].S || rings, W = [...new Set([...ringsAt(at(i, T[i]), S), ...ringsAt(samp[i], S)])];
    const water = W.length ? W : S;
    for (let k = i + sg; k >= 0 && k < N; k += sg) if (!inSet(samp[k], water)) return true;
    return false;
  };
  // ⚠ A CROSS-SECTION CUT BY THE CHANNEL'S END IS NOT THE CHANNEL. Where her path turns within
  // CHART_TAN_M of an end, the last (or first) sample's cross-section, square to the coming
  // turn, clips the end's corner - a sliver 20-60 m wide of a 200 m fairway. Owned, the cone
  // took it for a narrower stretch ahead and dragged the lane to the port edge over the last
  // 135-250 m. A run's end samples narrower than CHART_END_SLIVER of its median are the end's,
  // where her path goes on out of it.
  //   ⚠ ONLY WHERE THE COMING TURN CUT IT: within CHART_TAN_M of the run's end, and only a
  // cross-section that is NOT thin measured square to the run's own direction there (`across`,
  // from its chord's middle). A channel that really narrows at its end - an entrance channel
  // 150 m wide off a 400 m fairway - is the channel: trimmed as a sliver, it was not laned at
  // all, the end ramp carried the wide part's lane into it past its starboard edge, and she ran
  // its last 500 m on its port side under "right of center in the charted channel".
  const H = Math.ceil(CHART_TAN_M / STEP);
  const across = (q, t) => {
    const c = ch[q], S = c.S || rings, m = at(q, (c.xL + c.xR) / 2), nx = t[1], ny = -t[0];
    const reach = (sg) => {
      for (let d = MS; d <= CHART_MARCH_MAX_M; d += MS) if (!inSet({ e: m.e + nx * sg * d, n: m.n + ny * sg * d }, S)) return d - MS / 2;
      return CHART_MARCH_MAX_M;
    };
    return reach(1) + reach(-1);
  };
  for (let i = 1; i < N - 1; i++) {
    if (!own[i]) continue;
    let j = i;
    while (j < N - 1 && own[j]) j++;
    const med = median(Array.from({ length: j - i }, (_, q) => ch[i + q].xR - ch[i + q].xL));
    const thin = (q) => ch[q].xR - ch[q].xL < CHART_END_SLIVER * med;
    const r0 = Math.min(j - 1, i + H), r1 = Math.max(i, j - 1 - H);         // the run's own direction, each end
    const sliver = (q, r) => thin(q) && across(q, TAN[r]) >= CHART_END_SLIVER * med;
    if (pathLeaves(i, -1)) for (let q = i; q < j && q < i + H && sliver(q, r0); q++) own[q] = 0;
    if (pathLeaves(j - 1, 1)) for (let q = j - 1; q >= i && q > j - 1 - H && own[q] && sliver(q, r1); q--) own[q] = 0;
    i = j;
  }

  // THE CONE: eased no steeper than LANE_SLEW, the lane is brought inside a narrower stretch
  // ahead or behind before she reaches it.
  //   ⚠ IN EACH SAMPLE'S OWN FRAME, ROUND A BEND TOO: a sample's band is the nearest of its own
  // limits (its chord's edges, standoff in, across its own track) and of every SETTLED owned
  // neighbor's within CHART_CONE_REACH_M, each as that neighbor measured it across its own
  // track, eased off at LANE_SLEW a step. Those are the offsets chartedChannelLane eases the
  // lane in (slewField, along her path, whichever way it runs), so the cone reads them as the
  // lane will be built from them.
  //   ⚠ SETTLED: her path runs straight through it (CHART_CONE_STRAIGHT_COS) and its cross-section
  // holds her. Where two charted rings join at a bend, a cross-section square to her TURNING
  // track is cut short by the end of the ring she is leaving (or, in the gap between them, is
  // a corner of it wholly to one side); read as a narrowing, one such sample held the lane at
  // the middle 250 m either side and the blend took the route 23-42 m to PORT of both
  // channels' middles at a 40 degree port bend, under "right of center".
  //   ⚠ THE MIDDLE YIELDS ONLY TO THE STRETCH SHE RUNS STRAIGHT ALONG: a neighbor's limit takes
  // the lane to port of the sample's own chord's middle only where her path runs straight
  // from the sample to it (there her frame IS the plane, and the narrowing is real); any
  // other neighbor's eases it to the middle and no further (INVARIANT 4). Clamped at the
  // middle everywhere, a fairway whose narrow part's starboard edge stepped in past the wide
  // part's middle was eased to that middle and no further, and the lane ran 8-33 m past the
  // narrow part's starboard edge, out of the charted water, for 30-160 m.
  //   Measured across the SEARCH's path (`lat`), a search path that stepped 400 m off a fairway
  // beside its port-hand greens moved the channel's edges in that frame by the size of the step:
  // the band narrowed and held the lane 90 m to port of its chord's middle for 870 m; where it
  // moved faster the band INVERTED, and its middle - tied to no chord - put the lane 114 m
  // outside the channel, and at a 19.5 m standoff 1,048 m off (a 2.4 km Go-To shipped as 10.3
  // km), under "right of center in the charted channel". Projected across a sample's own track,
  // the limits of the stretches either side of a bend stood toward its inside and a winding
  // fairway was laned left of its middle; measured from the chord's middle, a channel whose
  // starboard edge alone stepped in moved its middle with it, and the lane ran past the narrow
  // part's starboard edge. Read from the neighbors running its own way alone (within 3
  // degrees), a narrowing just round a bend was not seen before the bend: the wide part's lane
  // was carried into the narrow part 12-25 m past its starboard edge, out of the charted water,
  // at every bend from 5 to 45 degrees. (A jog of her path across the channel moves the frame
  // the far side's limits are read in, and holds the lane toward the middle for up to
  // CHART_CONE_REACH_M beside it - never to port of it.)
  const g = LANE_SLEW * STEP;
  const offH = new Float64Array(N), offL = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    if (!own[i]) continue;
    const c = ch[i], w = c.xR - c.xL;
    offH[i] = w > 2 * STANDOFF ? c.xR - STANDOFF : (c.xL + c.xR) / 2;
    offL[i] = w > 2 * STANDOFF ? c.xL + STANDOFF : (c.xL + c.xR) / 2;
  }
  const reachSteps = Math.max(1, Math.round(CHART_CONE_REACH_M / STEP));
  const runsWith = (a, b) => TAN[a][0] * TAN[b][0] + TAN[a][1] * TAN[b][1] >= CHART_CONE_STRAIGHT_COS;
  const settled = new Uint8Array(N);
  for (let j = 0; j < N; j++) {
    settled[j] = own[j] && ch[j].xL <= 0 && ch[j].xR >= 0 && runsWith(Math.max(0, j - 1), Math.min(N - 1, j + 1)) ? 1 : 0;
  }
  for (let i = 0; i < N; i++) {
    if (!own[i]) continue;
    let h = offH[i], l = offL[i], hStraight = offH[i];
    for (const sg of [-1, 1]) {
      let straight = true;
      for (let d = 1; d <= reachSteps; d++) {
        const j = i + sg * d;
        if (j < 0 || j >= N) break;
        if (straight && !runsWith(i, j)) straight = false;
        if (!settled[j]) continue;
        h = Math.min(h, offH[j] + g * d);
        l = Math.max(l, offL[j] - g * d);
        if (straight) hStraight = Math.min(hStraight, offH[j] + g * d);
      }
    }
    h = Math.min(Math.max(h, (ch[i].xL + ch[i].xR) / 2), hStraight);   // (INVARIANT 4, but for a straight narrowing)
    if (h >= l) T[i] = Math.min(h, Math.max(l, T[i]));
  }

  // THE ENDS: off the END of a channel she holds the lane to the end and eases off past it.
  // Through its SIDE she eases inside it, as before (the pins in `slewField`).
  const ramp = new Uint8Array(N);
  const K = (x) => Math.ceil(Math.abs(x) / g) + 1;
  // An END is where the channel runs out ahead of her LANE within the water she needs to ease
  // back in anyway (K steps). The first cut looked two steps ahead only: on his Go-To, outbound
  // past Badgers Island, her path ran just outside the fairway's north edge, the chord was lost
  // 60 m short of the end of the lane 143 m to starboard, and the lane was eased back across
  // the channel inside it for 400 m.
  const endsBy = (i, sg) => {
    const p = at(i, T[i]), S = endRing(i);
    for (let d = MS; d <= Math.max(2, K(T[i])) * STEP; d += MS) {
      if (!inSet({ e: p.e + TAN[i][0] * sg * d, n: p.n + TAN[i][1] * sg * d }, S)) return true;
    }
    return false;
  };
  // ⚠ ONLY A LANE TO STARBOARD OF HER PATH IS HELD PAST THE END (2026-10-10). The hold is an offset
  // from her path, and past the end there is no channel to say where in the water that offset puts
  // her. A move to starboard of the search's path is one Rule 9 asks for anywhere; a move to PORT is
  // asked for only inside the channel, to bring her in to its line. Bound up the Piscataqua her path
  // ran 21 m north of the fairway that begins at the Memorial Bridge, the fairway's lane was 49 m to
  // port of it, and that 49 m held six steps back along a path bending south below the bridge put her
  // on the port side of the reach there and through the south half of its opening - the swerve he
  // circled, on most runs of that mission. Not held, the lane eases in to its line inside the
  // channel's first steps, from the starboard side of it.
  for (let i = 1; i < N - 1; i++) {
    if (!own[i]) continue;
    let j = i;
    while (j < N - 1 && own[j]) j++;
    const i0 = i, i1 = j - 1;
    if (i1 + 1 < N - 1 && T[i1] >= 0 && pathLeaves(i1, 1) && endsBy(i1, 1)) {
      for (let k = i1 + 1; k < Math.min(N - 1, i1 + 1 + K(T[i1])); k++) {
        if (own[k] || blocked(at(k, T[i1]), ko, buf)) break;
        T[k] = T[i1]; ramp[k] = 1;
      }
    }
    if (i0 - 1 > 0 && T[i0] >= 0 && pathLeaves(i0, -1) && endsBy(i0, -1)) {
      for (let k = i0 - 1; k > Math.max(0, i0 - 1 - K(T[i0])); k--) {
        if (own[k] || ramp[k] || blocked(at(k, T[i0]), ko, buf)) break;
        T[k] = T[i0]; ramp[k] = 1;
      }
    }
    i = j;
  }
  return { samp, st, N, STEP, SB, TAN, ch, own, gave, ramp, T, lat, en, at, rk, total: rs.total };
}

/**
 * Ride the Rule 9 lane along a CHARTED channel - the samples `chartOwnership` gives the
 * chart - and leave every other vertex of the path exactly where it was.
 *
 * ⚠ IT RUNS LAST OF THE LANES AND OVERRIDES ONLY WHAT IT OWNS. Where the chart rides, its
 * line is the line, whatever the pair lane or the banks made of that water; where it does
 * not, their route and the marks' runs stand as they were laid, vertex for vertex. No
 * sample the chart does not own within a smoothing step of a mark's run is moved
 * (`opts.hold`): the lane easing off past a channel's end must not bend it.
 *
 * ⚠ AND WHERE THE CHART OWNS A RUN'S WATER, THE CHART'S LINE IS THE LINE. A mark judged from a
 * path the chart did not own (250 m outside a fairway, beside its port-hand greens) has its run
 * laid INTO the fairway; held there, the run pinned the lane 20 m inside the fairway's port
 * edge for 1.7 km. The run is what brings her into the channel; the chart says where in it.
 *
 * @returns {{path:Array, used:boolean, own:?object, E:?Float64Array}}
 */
export function chartedChannelLane(pathLL, frame, ko, buf, opts = {}) {
  const nil = { path: pathLL, used: false, own: null, E: null };
  // (the marks stage measured this same path already when it moved nothing: `opts.own`)
  const O = opts.own || chartOwnership(pathLL, frame, ko, buf, opts.base, opts.clr, { giveWay: opts.giveWay });
  if (!O || !O.own.some((v) => v)) return { ...nil, own: O };
  const { samp, N, STEP, TAN, en, st } = O;
  const HOLD = Math.max(45, buf * 13);
  const hold = opts.hold || [];
  const pin = new Uint8Array(N), Tb = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const held = hold.some((q) => Math.hypot(samp[i].e - q.e, samp[i].n - q.n) < HOLD);
    pin[i] = (!(O.own[i] || O.ramp[i]) || (held && !O.own[i])) ? 1 : 0;
  }
  // Blend ONLY across samples that are the lane's (the unmarked lane's rule).
  for (let i = 0; i < N; i++) {
    if (pin[i]) continue;
    let s = 0, c = 0;
    for (let k = -1; k <= 1; k++) {
      const j = i + k;
      if (j >= 0 && j < N && !pin[j]) { s += O.T[j]; c++; }
    }
    Tb[i] = s / c;
  }
  const jog = new Float64Array(N);
  for (let i = 1; i < N; i++) jog[i] = Math.abs(O.lat[i] - O.lat[i - 1]);
  const E = slewField(Tb, LANE_SLEW * STEP, pin, jog);
  const pts = [];
  for (let i = 0; i < N; i++) {
    let d = E[i], p = O.at(i, d), k = 0;
    while (Math.abs(d) > 0.5 && blocked(p, ko, buf) && k < 8) { d *= 0.6; p = O.at(i, d); k++; }
    if (blocked(p, ko, buf)) { E[i] = 0; p = samp[i]; } else E[i] = d;
    pts.push(p);
  }
  if (!E.some((v) => Math.abs(v) > 0.5)) return { ...nil, own: O };
  const out = spliceShifted(en, samp, st, TAN, STEP, E, pts);
  return { path: out.map((p) => frame.fromEN(p.e, p.n)), used: true, own: O, E };
}

/**
 * A lane's shifted samples SPLICED into the path they were measured on, NOT RESAMPLED: the
 * path's own vertices stand outside every stretch the lane moved (`E`, the shift at each
 * sample; `pts`, where that puts it; `st`, each sample's station along `en`).
 */
function spliceShifted(en, samp, st, TAN, STEP, E, pts) {
  const N = samp.length, cum = cumEN(en), out = [];
  const push = (p) => {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p.e - q.e, p.n - q.n) > 0.25) out.push(p);
  };
  let vi = 0;
  for (let i = 0; i < N; i++) {
    if (!(Math.abs(E[i]) > 0.5)) continue;
    let j = i;
    while (j < N && Math.abs(E[j]) > 0.5) j++;
    const p = Math.max(0, i - 1), q = Math.min(N - 1, j);
    while (vi < en.length && cum[vi] < st[p] - 0.01) push(en[vi++]);
    push(samp[p]);
    // A shift toward the inside of a bend bunches the samples and can fold them back on
    // themselves: only a point that still makes way along her track is kept.
    for (let k = i; k < j; k++) {
      const r = out[out.length - 1];
      if ((pts[k].e - r.e) * TAN[k][0] + (pts[k].n - r.n) * TAN[k][1] > 0.2 * STEP) push(pts[k]);
    }
    push(samp[q]);
    while (vi < en.length && cum[vi] <= st[q] + 0.01) vi++;
    i = j;
  }
  while (vi < en.length) push(en[vi++]);
  return out;
}

/**
 * WHAT THE CHART'S LANE DELIVERED, measured on the route that SHIPS: at every sample the
 * chart owns, how far across its cross-section the finished route lies.
 *
 * ⚠ A LANE IS CLAIMED ONLY WHERE IT WAS DELIVERED. The first cut said "right of center in the
 * charted channel", partial false, of a route left of center for 2,995 m of 3,000; the
 * smoothing, the gate and a foul quarter-width point can all take her off the line after the
 * lane put her on it. `shortM` is the owned water she crosses at less than half way.
 *
 * @returns {{ownedM:number, shortM:number, least:number}}
 */
export function chartedRide(routeLL, frame, O) {
  const out = { ownedM: 0, shortM: 0, least: 1 };
  if (!O || !routeLL || routeLL.length < 2) return out;
  const r = routeLL.map((p) => frame.toEN(p));
  for (let i = 0; i < O.N; i++) {
    if (!O.own[i]) continue;
    out.ownedM += O.STEP;
    const s = O.samp[i], t = O.TAN[i], sb = O.SB[i], c = O.ch[i];
    let best = null;
    for (let k = 1; k < r.length; k++) {
      const aP = (r[k - 1].e - s.e) * t[0] + (r[k - 1].n - s.n) * t[1];
      const aQ = (r[k].e - s.e) * t[0] + (r[k].n - s.n) * t[1];
      if ((aP > 0 && aQ > 0) || (aP < 0 && aQ < 0) || aP === aQ) continue;
      const u = aP / (aP - aQ);
      const X = { e: r[k - 1].e + (r[k].e - r[k - 1].e) * u, n: r[k - 1].n + (r[k].n - r[k - 1].n) * u };
      const x = (X.e - s.e) * sb[0] + (X.n - s.n) * sb[1];
      if (x < c.xL - 150 || x > c.xR + 150) continue;
      if (best == null || Math.abs(x - O.T[i]) < Math.abs(best - O.T[i])) best = x;
    }
    const f = best == null ? 0 : (best - c.xL) / ((c.xR - c.xL) || 1);
    out.least = Math.min(out.least, f);
    if (f < 0.45) out.shortM += O.STEP;
  }
  return out;
}

// ── Marks that stand alone ───────────────────────────────────────────────────

/**
 * How far off her track a lateral mark may be and still be one she is passing, in meters.
 *
 * ⚠ A POLICY NUMBER, SAID OUT LOUD. Nothing on the chart says which marks belong to the
 * water a route is using where no channel is charted. On the Piscataqua the marks a vessel
 * keeping right has to honor stood up to 330 m off the route the search found (Little Bay
 * Buoy 4A, on whose WRONG side that route ran), and the nearest mark of another water was
 * over 800 m off. Half a kilometer takes the first and leaves the second; a mark this far
 * off still has to pass every other test below before it moves anything.
 */
export const MARK_REACH_M = 500;

/** How far away the mark numbered next may be and still say whether her channel goes on with her. */
export const MARK_NEIGHBOR_M = 1500;

/**
 * THE MARKS THAT SAY WHICH WAY THE BUOYAGE RUNS are the nearest numbered ones before and after
 * a mark ALONG HER ROUTE, this far either way at most, in meters.
 *
 * ⚠ ALONG THE ROUTE, NOT BY DISTANCE. The first cut read a mark's channel from whatever mark
 * was numbered next within 1.5 km, and Wood Island Lighted Buoy 2's "next" was Jaffrey Point
 * Light 4, another system across the harbor: a Go-To to Little Harbor was taken 391 m off its
 * line to pass the buoy 10 m off, from the wrong side. And a route-wide vote on the numbers
 * gave a lone red buoy a hand from a river crossing the route a kilometer on, whose own marks
 * the stage had rejected. Now only marks she passes, in the order she passes them, whose
 * line to this one runs ALONG her track, speak for it - and singles 2.6 km apart are read
 * (the vote's 2.5 km window never read them).
 */
export const MARK_ROUTE_NEIGHBOR_M = 4000;
/**
 * ... BUT A SINGLE - the only mark of its name - is read from a single of ANOTHER name no further along her route than
 * this, in meters (2026-10-12). Off Cape Ann on his Go-To, Thacher Island Buoy 1 took a direction from Avery Ledge Lighted
 * Buoy 2, 3.2 km back: read as one channel, the green was to be kept to starboard - passed close on its EAST side, toward
 * the island's shoal water it marks - and Oak Rock Buoy 2 beside it, then in "a channel", was left alone and crossed. Andy:
 * "offshore buoys are to be handled differently than channel buoys. They are meant to guide vessels away from danger rather
 * than route them down a constrained path" - singles that far apart are each numbered for their own danger, and are kept
 * off it as offshore marks (OFFSHORE_DANGER_M). A buoyed channel of singles - Hen Island Ledge 1, Eight-Foot Rock 2, Fox
 * Point Rock 3, The Rocks 4 into Little Bay - has its marks a few hundred meters apart and reads as before.
 */
export const MARK_SINGLE_NEIGHBOR_M = 1500;

/** Numbers this close are one channel's count; a bigger step is another's. */
export const MARK_STEP_MAX = 6;

/** She is running ALONG a line when it is within 60 degrees of her track. */
export const MARK_ALONG_COS = 0.5;

/** ... and a neighbor this nearly along it (37 degrees) gives the channel's course past the mark. */
export const MARK_COURSE_COS = 0.8;

/** How far before and after a mark her own heading is read. */
export const MARK_COURSE_LOOK_M = 150;

/** How many legs out to a pass point, or back from it, the whole stage may route (each with
 *  `legPath`'s `quick` search: one wider region, no escape); past it the rest of the marks are
 *  counted where they stand. Counted in WORK, so the same Go-To gives the same route on any
 *  machine: a limit of 4 s of wall-clock time made which marks were placed depend on the
 *  load, and at 4x it left 6 of his Go-To's marks on their wrong hand. (His 29 km Go-To from
 *  offshore to Adams Point routes 20.) */
export const MARK_STAGE_LEGS = 80;

/** ... and how many times each phase of the stage may go round its marks: until a round places
 *  nothing, and no further than this (the legs above are what bound the work). At two, a pass
 *  refused "no join" before the LAST pass was placed was never asked again: a red was left 190 m
 *  on her wrong hand that one more round places (seeded fuzz 1484). */
export const MARK_STAGE_ROUNDS = 8;

/** How much further off a mark than her pass distance clear water is looked for. */
export const MARK_CLEAR_SEARCH_M = 150;

/**
 * A mark left to PORT is given this many calm-water pass distances (and never less than
 * the pass distance in the set she is in), so she is not on the line a vessel coming the
 * other way takes close to the same mark.
 */
export const MARK_PORT_BERTH = 3;

/**
 * How close she passes a buoy she keeps to starboard, in meters.
 *
 * Andy's number: "10m, or 2x buffer". A set widens it to the guard's standoff and a little
 * more, because a leg inside the standoff of the buoy's own keep-out point is one the
 * standoff gate hands back to the router, and the guard would slow for it on the water.
 */
export const MARK_PASS_M = (buf, standoffM) => Math.max(10, 2 * (buf || 0), standoffM > 0 ? standoffM + 2 : 0);

/** No vertex of the run past a mark turns her more than this, in degrees. */
export const MARK_RUN_TURN_DEG = 30;

/**
 * ... and no vertex where her route meets a run turns her more than this.
 *
 * ⚠ THE REVIEW'S SECOND BLOCKING FINDING. Two red buoys 33-128 m apart (4 and 4A) gave runs
 * that met at 70-130 degrees on KEPT vertices; the smoothing could not round them and the
 * knot prune then dropped a pass point, and buoy 4 shipped 5-14 m on her WRONG hand. A mark
 * whose run cannot be joined this gently is not passed close; it is counted where it stands.
 */
export const MARK_JOIN_MAX_DEG = 45;
/** A mark too near her route's own start or end to be moved for is excused the count too where it stands BESIDE that
 *  end: no further along from it than this many times it stands off her route (see markPassRoute's `reach`). */
export const MARK_BESIDE_RATIO = 1.5;
/** A gate partner - the other hand's mark numbered one off, standing across her track - is
 *  read as one within this (pairGates' own widest gate). */
export const MARK_GATE_M = 400;
/** A pass run laid along the channel's course is tried along her own track as well where
 *  the two differ by more than this (see markPassRoute's two ways past a mark). */
export const MARK_TRACK_COS = Math.cos(10 * Math.PI / 180);

// ── OFFSHORE MARKS (2026-10-12) ──────────────────────────────────────────────────────────────
// Andy, on his Go-To past Thacher Island: "Path planning should have run the ASV between these buoys ... and especially
// not over the shallow spot", and then: "offshore buoys are to be handled differently than channel buoys. They are meant
// to guide vessels away from danger rather than route them down a constrained path". Oak Rock Buoy 2 (red) and Thacher
// Island Buoy 1 (green), 335 m apart, each the only mark of its name: the stage could read no direction of buoyage for
// either, left both alone, and her route ran 90 m west of Oak Rock 2 - outside the pair, over 5.4-9.1 m water with Oak
// Rock (1.8 m) 158 m off. An OFFSHORE mark is such a mark: no channel of its own name runs past it to say which way the
// buoyage goes. It is not a lane's edge and she is not brought to it; it stands by a danger, and the danger is what she
// keeps off: the mark is kept BETWEEN her and the charted danger beside it, on whichever hand that puts it. Oak Rock's rock
// lies 59 m west of its buoy, Thacher Island's shoal water 169 m east of its buoy, so a vessel bound south passes between.

/** How far from an offshore mark the danger it marks is looked for, in meters. */
export const OFFSHORE_DANGER_M = 400;
/** Only a danger within this many degrees of her beam at the mark says which side it is on: one dead ahead of the mark,
 *  or astern of it, says nothing (Thacher Island Buoy 1's NEAREST danger lies 12 degrees off dead ahead of a vessel bound
 *  south; the island's water abeam of it is what it marks). */
export const OFFSHORE_BEAM_DEG = 70;
/** ... and the nearer side's danger must stand no further off than this fraction of the farther side's: where dangers lie
 *  about as near on both sides the mark does not say which it marks, and is left alone. */
export const OFFSHORE_SIDE_RATIO = 0.6;

/**
 * Which side of her an offshore mark's danger lies on, as she passes it heading `t` (a unit [e, n]): +1 to starboard,
 * -1 to port, 0 where it does not say. Every keep-out of `ko` but the buoys' own points, within OFFSHORE_DANGER_M of the
 * mark, by its nearest point to the mark (a point hazard less its radius); only those within OFFSHORE_BEAM_DEG of her beam
 * count, and the nearest on each side is compared. Returns {side, stbdM, portM} (Infinity: none that side).
 */
export function offshoreDangerSide(m, t, ko) {
  const sb = [t[1], -t[0]], tanB = Math.tan(OFFSHORE_BEAM_DEG * Math.PI / 180), R = OFFSHORE_DANGER_M;
  let stbdM = Infinity, portM = Infinity;
  const take = (c, d) => {
    if (!(d <= R)) return;
    const ve = c.e - m.e, vn = c.n - m.n, lat = ve * sb[0] + vn * sb[1], alg = ve * t[0] + vn * t[1];
    if (Math.abs(alg) > Math.abs(lat) * tanB) return;                    // ahead of the mark or astern of it
    if (lat > 0) stbdM = Math.min(stbdM, d); else portM = Math.min(portM, d);
  };
  const seg = (a, b) => {
    const dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((m.e - a.e) * dx + (m.n - a.n) * dy) / l2));
    const c = { e: a.e + u * dx, n: a.n + u * dy };
    take(c, Math.hypot(c.e - m.e, c.n - m.n));
  };
  const nearBB = (bb) => !bb || (m.e >= bb.x0 - R && m.e <= bb.x1 + R && m.n >= bb.y0 - R && m.n <= bb.y1 + R);
  // (a vessel's hull - one not under way that a passage is laid round, or a contact's - is no danger a buoy marks)
  const vessel = (q) => q.moored || /^AIS/.test(q.kind || '');
  for (const p of (ko && ko.polys) || []) {
    if (vessel(p) || !nearBB(p.bb)) continue;
    for (let i = 0; i < p.ring.length; i++) seg(p.ring[i], p.ring[(i + 1) % p.ring.length]);
  }
  for (const l of (ko && ko.lines) || []) {
    if (!nearBB(l.bb)) continue;
    for (let i = 1; i < l.pts.length; i++) seg(l.pts[i - 1], l.pts[i]);
  }
  for (const q of (ko && ko.points) || []) {
    if (markNotWall(q) || vessel(q)) continue;                         // the marks themselves are not what they mark
    take(q, Math.max(0, Math.hypot(q.e - m.e, q.n - m.n) - (q.r || 0)));
  }
  const near = Math.min(stbdM, portM), far = Math.max(stbdM, portM);
  const side = near === Infinity || near > OFFSHORE_SIDE_RATIO * far ? 0 : (stbdM < portM ? 1 : -1);
  return { side, stbdM, portM };
}

/**
 * THE RUN PAST A MARK: straight water into it along the channel's course, round on an arc
 * where the channel turns there, and straight water out, its nearest point `off` from the
 * mark on the hand she keeps it (`sg` -1: the mark to starboard of her; +1: to port).
 *
 * ⚠ IT FOLLOWS THE CHANNEL'S TURN, AND NO VERTEX OF IT TURNS MORE THAN MARK_RUN_TURN_DEG.
 * The first cut laid three points in a straight line along the mean of the two courses. At
 * Fox Point Rock the channel turns a hundred degrees, so that line pointed at neither, and
 * what survived was a single point with a right-angle turn ON the buoy; smoothTrack cut it
 * to 6 m off where 30 was asked, and pruneStitch dropped it. A run with no vertex over 30
 * degrees gives neither anything to cut.
 *
 * @returns {{pts:Array, apex:{e:number,n:number}, len:number}}
 */
function runPast(m, uIn, uOut, sg, off, half, seg) {
  const a0 = Math.atan2(uIn[0], uIn[1]), a1 = Math.atan2(uOut[0], uOut[1]);
  const th = ((((a1 - a0) * 180 / Math.PI) + 540) % 360 - 180) * Math.PI / 180;      // her turn there, + to starboard
  const n = Math.max(1, Math.ceil(Math.abs(th) * 180 / Math.PI / MARK_RUN_TURN_DEG));
  const pts = [{ e: 0, n: 0 }], cum = [0];
  for (let j = 0; j <= n; j++) {
    const a = a0 + th * (j / n), L = (j === 0 || j === n) ? half : seg, q = pts[pts.length - 1];
    pts.push({ e: q.e + Math.sin(a) * L, n: q.n + Math.cos(a) * L });
    cum.push(cum[cum.length - 1] + L);
  }
  // Its middle is its nearest point to the mark, and she is heading the mean of the two courses there.
  const len = cum[cum.length - 1];
  let i = 1;
  while (i < cum.length - 1 && cum[i] < len / 2) i++;
  const t = (len / 2 - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
  const mid = { e: pts[i - 1].e + (pts[i].e - pts[i - 1].e) * t, n: pts[i - 1].n + (pts[i].n - pts[i - 1].n) * t };
  const ab = a0 + th / 2;
  const apex = { e: m.e + sg * Math.cos(ab) * off, n: m.n - sg * Math.sin(ab) * off };
  const de = apex.e - mid.e, dn = apex.n - mid.n;
  return { pts: pts.map((p) => ({ e: p.e + de, n: p.n + dn })), apex, len };
}

/** Cumulative length along an EN polyline. */
function cumEN(p) {
  const c = [0];
  for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i].e - p[i - 1].e, p[i].n - p[i - 1].n));
  return c;
}

/**
 * The nearest point of an EN polyline to `q`: its station `s`, the signed offset `x`
 * (positive when q lies to STARBOARD of the polyline's direction), and whether q lies off
 * either end of it.
 */
function projectEN(poly, cum, q) {
  let bd = 1e18, x = 0, s = 0, seg = 1, tt = 0;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1], b = poly[i], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy;
    if (!(l2 > 0)) continue;
    const t0 = ((q.e - a.e) * dx + (q.n - a.n) * dy) / l2, t = Math.max(0, Math.min(1, t0));
    const d = Math.hypot(q.e - a.e - t * dx, q.n - a.n - t * dy);
    if (d < bd) {
      bd = d; seg = i; tt = t0;
      x = dx * (q.n - a.n) - dy * (q.e - a.e) > 0 ? -d : d;
      s = cum[i - 1] + t * Math.sqrt(l2);
    }
  }
  return { x, s, beyond: (seg === 1 && tt < 0) || (seg === poly.length - 1 && tt > 1) };
}

/** One entry per charted lateral mark: a buoy is often charted twice (see markSystems). */
// A mark as a reason names it: its channel's name and number, as the chart has them.
// (a river buoy the model numbered from the sailing line has no charted name or number: it names itself, `label` -
//  keepouts.js numberRiverBuoys)
export const markName = (m) => m.label || ((m.sys || '') + (m.num != null ? ' ' + m.num : '')).trim() || 'another mark';
/** The radius of the WATCH CIRCLE a passage's model drew about the buoy at `m`'s charted position (watchcircles.js
 *  circleKo: `ko.circleR`, keyed as its circleKey keys it - the position's two numbers), or 0: a beacon, a buoy with no
 *  charted depth, one whose circle would close water she could use, and every mark of a model with no circles. */
export const markCircleR = (ko, m) => (ko && ko.circleR && m && ko.circleR.get(m.e + ',' + m.n)) || 0;

function uniqueMarks(marks) {
  const seen = new Set(), out = [];
  for (const m of marks || []) {
    if (!m.side) continue;
    const k = `${Math.round(m.e / 3)},${Math.round(m.n / 3)},${m.side}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(m);
  }
  return out;
}

/**
 * LATERAL MARKS IN WATER THE CHART DOES NOT RIDE, each left on its proper hand: a
 * starboard-hand mark (red, in these waters) to starboard and a port-hand mark to port when
 * she runs with the direction of buoyage, the other way round against it. A BUOY she keeps to
 * starboard is passed close, MARK_PASS_M off it; any other mark is only moved for when the
 * path would leave it on the wrong hand or closer than that.
 *
 * ⚠ THE PATH IS ROUTED BUOY TO BUOY, NOT SHIFTED TOWARD THEM. Each mark gives a short run
 * past its own pass point (`runPast`) along the channel's course there, and the path between
 * is the search's own, so every leg is clear water by the same test as any other route.
 *
 * WHICH MARKS ARE HERS. One within MARK_REACH_M of the path, with open water between, at a
 * station the chart's lane does not ride (`opts.own`, from `chartOwnership`), not one the
 * pair lane rode past, not a junction (CATLAM 3/4: which branch she takes is not known), and
 * whose direction of buoyage the marks along her route agree on (MARK_ROUTE_NEIGHBOR_M): a
 * lone mark, or one with no number, says nothing and is left alone. A mark whose channel goes
 * on without her - the mark numbered next stands off her route and off her heading - is one
 * she is leaving, and its hand is not hers to keep (Piscataqua River Buoy 15 leads north to
 * Dover; a route bound west into Little Bay is not sent up to it).
 *
 * ⚠⚠ ONE MARK AT A TIME, AND ONLY WHERE IT BREAKS NOTHING. Every pass is built and kept only
 * if every mark that was on its proper hand before it still is, every mark passed still is,
 * and no join turns her more than MARK_JOIN_MAX_DEG. The first cut built the close passes
 * first, all together, and never asked: bringing her 10 m off a buoy put a daybeacon between
 * the two on her WRONG hand (Palmer Cove Channel Buoy 3 at Salem the same way). A mark whose
 * pass cannot be had is not dropped from the count: it is counted where it stands.
 *
 * @param {object} [opts]
 * @param {number} [opts.standoffM]  the guard's standoff in this set (see MARK_PASS_M)
 * @param {object} [opts.laned]      the pair lane's own stretch, whose marks are not these
 * @param {object} [opts.own]        `chartOwnership` of this same path
 * @returns {{path:Array, used:boolean, marks:Array, keep:Array, passM:number}} `marks` is every
 *   mark near the path, each with the hand it is kept on or the reason it was left alone
 *   (`skip`); `keep` the vertices of every run laid (for the smoothing and the knot prune).
 */
export function markPassRoute(pathLL, frame, ko, buf, opts = {}) {
  let legs = 0;                                              // (MARK_STAGE_LEGS)
  const nil = { path: pathLL, used: false, marks: [], keep: [], passM: 0 };
  if (!pathLL || pathLL.length < 2 || !ko || !((ko.marks || []).length || safeAids(ko).length)) return nil;
  const en = pathLL.map((p) => frame.toEN(p));
  const STEP = Math.max(25, buf * 7), SMOOTH = Math.max(45, buf * 13), MS = Math.max(2, buf / 2);
  const rs = resampleEN(en, STEP);
  if (!rs || !(rs.total > 3 * STEP)) return nil;
  const samp = rs.pts, N = samp.length, cum = cumEN(samp), total = cum[N - 1];
  if (N < 4) return nil;
  // ONE STATION SCALE: every station here is measured along the samples (the first cut mixed
  // this with the input path's own arc length, 35 m apart over 18 km, and folded its output).
  const atS = (s) => {
    const v = Math.max(0, Math.min(total, s));
    let i = 1;
    while (i < N - 1 && cum[i] < v) i++;
    const a = samp[i - 1], b = samp[i], t = (v - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
    return { e: a.e + (b.e - a.e) * t, n: a.n + (b.n - a.n) * t };
  };
  const unit = (a, b) => {
    const L = Math.hypot(b.e - a.e, b.n - a.n);
    return L > 1e-6 ? [(b.e - a.e) / L, (b.n - a.n) / L] : null;
  };
  const tanAt = (s) => unit(atS(s - STEP), atS(s + STEP)) || [0, 1];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const O = opts.own && opts.own.N === N ? opts.own : null;       // the same path at the same step: the same samples
  const sampAt = (s) => {
    let lo = 0, hi = N - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m; else hi = m; }
    return s - cum[lo] < cum[hi] - s ? lo : hi;
  };
  // (the ramp past a channel's end is water the chart does not own: a buoy 20-50 m beyond
  // the end, on her wrong hand, was left to the lane easing off and shipped 135 m wrong)
  const ownedAt = (s) => !!O && !!O.own[sampAt(s)];
  // (... and water the chart's lane GAVE WAY in, to a mark it would have left on its wrong hand - chartOwnership's
  //  `giveWay`, 2026-12-04: the chart's channel is still about a mark there)
  const gaveAt = (s) => !!O && !!O.gave && !!O.gave[sampAt(s)];
  // (... and a point within TRACK_HALF_MAX_M of a sea chart's recommended track: keepouts.js trackLines)
  const onTrack = (p) => (ko.trackLines || []).some((L) => {
    for (let i = 1; i < L.length; i++) {
      const a = L[i - 1], b = L[i], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / l2));
      if (Math.hypot(p.e - a.e - t * dx, p.n - a.n - t * dy) <= TRACK_HALF_MAX_M) return true;
    }
    return false;
  });
  // Land between her and a mark puts it on other water. Shoals and rocks do not: the mark
  // is there BECAUSE of them, and a route on its wrong hand has them in between.
  const koLand = {
    polys: (ko.polys || []).filter((p) => p.kind === 'land'),
    lines: (ko.lines || []).filter((l) => l.kind === 'the shoreline'), points: [],
  };
  const D = MARK_PASS_M(buf, opts.standoffM), clr = Math.max(buf, opts.standoffM || 0);
  const marks = uniqueMarks(ko.marks);
  const clearEN = (P, Q, margin) => {
    const L = Math.hypot(Q.e - P.e, Q.n - P.n), n = Math.max(1, Math.ceil(L / MS));
    for (let k = 0; k <= n; k++) {
      if (blocked({ e: P.e + (Q.e - P.e) * k / n, n: P.n + (Q.n - P.n) * k / n }, ko, margin)) return false;
    }
    return true;
  };
  const lanedMark = (m) => {
    const L = opts.laned;
    if (!L) return false;
    const mine = [...(L.sys.port || []), ...(L.sys.stbd || [])];
    if (!mine.some((k) => k.side === m.side && Math.hypot(k.e - m.e, k.n - m.n) < 3)) return false;
    let bd = 1e18, bu = 0;
    for (let i = 1; i < L.cl.length; i++) {
      const a = L.cl[i - 1], b = L.cl[i], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((m.e - a.e) * dx + (m.n - a.n) * dy) / l2));
      const d = Math.hypot(m.e - a.e - t * dx, m.n - a.n - t * dy);
      if (d < bd) { bd = d; bu = (i - 1) + t; }
    }
    return bu >= L.u0 - 0.5 && bu <= L.u1 + 0.5;
  };

  // The marks along this path, in the order she passes them.
  const near = [];
  for (const m of marks) {
    const pr = projectEN(samp, cum, m);
    if (pr.beyond || Math.abs(pr.x) > MARK_REACH_M) continue;
    near.push({ m, x: pr.x, s: pr.s });
  }
  if (!near.length && !safeAids(ko).length) return nil;
  near.sort((a, b) => a.s - b.s);
  // The nearest numbered mark of her channel's count behind and ahead of k ALONG HER ROUTE,
  // the line to it along her track (same hand preferred: a gate partner is across).
  //
  // ⚠ A MARK'S OWN NAMED CHANNEL SPEAKS FIRST. Where marks of its own name stand within
  // MARK_NEIGHBOR_M, only they are read - and if none of them lies along her route, that
  // channel CROSSES it, and its marks are not hers (`crosses`). On his chart Pierce Island
  // Buoys 3 and 5 stand nearly abeam of each other across the route up the Piscataqua; read
  // from South Beacon Shoal 11, another count, buoy 5 was "leaving", sent to starboard, and
  // counted wrong. A single with a name of its own (Cod Rock 5, Goat Island Ledge 9) has no
  // such marks and is read from the harbor's numbering as before.
  // ⚠ A GATE PARTNER IS NEITHER THE MARK BEFORE IT NOR THE ONE AFTER, NOR ITS CHANNEL. The
  // other hand's mark numbered one off, within MARK_GATE_M - however her track crosses the line
  // between them. (An oblique crossing of an entrance gate put the partner 33 m along her route,
  // and the entrance red was read as one whose channel she joins beyond it, wrong hand, unsaid;
  // judged then as "across HER track" - within 30 degrees of square to it - a gate crossed 32
  // degrees off square, and the Ala Wai entrance from the southeast at 50, read the same.)
  const gatePartner = (k, q) => q.side !== k.m.side && q.num != null && k.m.num != null
    && Math.abs(q.num - k.m.num) === 1 && Math.hypot(q.e - k.m.e, q.n - k.m.n) <= MARK_GATE_M;
  const kin = (k) => {
    const m = k.m;
    return m.sys ? marks.filter((q) => q !== m && q.sys === m.sys && q.num != null && q.num !== m.num && !gatePartner(k, q)
      && Math.abs(q.num - m.num) <= MARK_STEP_MAX && Math.hypot(q.e - m.e, q.n - m.n) <= MARK_NEIGHBOR_M) : [];
  };
  // ANOTHER NAMED CHANNEL SPEAKS FOR A MARK ONLY WHERE ITS COUNT CONTINUES THAT MARK'S - every
  // one of its numbers on one side of this mark's (or at it). A cove channel numbered again from 1 read
  // a harbor's red 4 as "leaving" from its own red 2, and she was taken across it and it was
  // counted kept; an entrance gate's 1 and 2 still read the channel's 3 to 8 that follow them.
  //   ⚠ AND NUMBERED ON FROM IT: the count's mark nearest this one carries the count's number
  // nearest this one's. At Bellingham the I and J Street Waterway, 1 to 4 from its entrance
  // beside Starr Rock Buoy 4, lay all below 4 and read the red as "leaving" whichever way she
  // went - and she was taken across it both ways, counted kept.
  const sysMarks = new Map();
  for (const q of marks) if (q.sys && q.num != null) { if (!sysMarks.has(q.sys)) sysMarks.set(q.sys, []); sysMarks.get(q.sys).push(q); }
  //   ... and the same the other way: a single of another name speaks for a mark of a COUNT only
  // where the count's mark nearest it carries the count's number facing the single's (a harbor's
  // single red 4 read a cove's entrance red 2 as "leaving", 1 km on, and counted it wrong).
  const facing = (ms, p, num) => {
    const ns = ms.map((x) => x.num), below = ns.every((x) => x <= num), above = ns.every((x) => x >= num);
    if (!below && !above) return false;
    const d = (x) => Math.hypot(x.e - p.e, x.n - p.n);
    return ms.reduce((a, b) => (d(b) < d(a) ? b : a)).num === (below ? Math.max(...ns) : Math.min(...ns));
  };
  //   ⚠ A RIVER BUOY'S NUMBER IS ITS OWN LINE'S AND NO OTHER COUNT'S (review 2026-11-23, item 5): the model numbers each
  // sailing line's buoys from 1 wherever the line or the chart read starts (keepouts.js numberRiverBuoys), so a river
  // buoy speaks only for, and is spoken for only by, the buoys of its own line. Read from a NOAA count 3 5 7 numbered
  // away from the line's end, the river's lone starboard-hand buoy 2 took the count's direction of buoyage - the
  // opposite of the river's - and was passed on its bank side both ways, counted kept.
  const continues = (k, q) => {
    if (q.sys && q.sys === k.m.sys) return true;                         // its own name
    if (q.river || k.m.river) return false;
    const qs = q.sys ? sysMarks.get(q.sys) || [] : [], ks = k.m.sys ? sysMarks.get(k.m.sys) || [] : [];
    if (qs.length >= 2) return facing(qs, k.m, k.m.num);
    if (ks.length >= 2 && q.num != null) return facing(ks, q, q.num);
    return true;                                                         // a single and a single
  };
  // (a river buoy's own sailing line is not the one nearest her at its station: she runs another river there - see the
  // loop below. Every line of the read is asked, numbered buoys or none.)
  const offItsRiver = (k) => {
    const own = k.m.riverLine, all = k.m.riverLines;
    if (!own || !all || all.length < 2) return false;
    const here = atS(k.s), dOf = (L) => Math.abs(projectEN(L.pts, L.cum, here).x), d = dOf(own);
    return all.some((L) => L !== own && inBB(here, L.bb, d) && dOf(L) < d);
  };
  const neighbors = (k) => {
    let behind = null, ahead = null;
    const own = kin(k);
    const pool = own.length ? near.filter((j) => own.includes(j.m))
      : near.filter((j) => !gatePartner(k, j.m) && continues(k, j.m));
    // ⚠ A SINGLE SPEAKS FOR A SINGLE OF ANOTHER NAME ONLY NEARBY (2026-10-12, MARK_SINGLE_NEIGHBOR_M): its own name's marks
    // as far as MARK_ROUTE_NEIGHBOR_M, as before.
    const reachOf = own.length ? MARK_ROUTE_NEIGHBOR_M : MARK_SINGLE_NEIGHBOR_M;
    for (const j of pool) {
      if (j === k || j.m.num == null || j.m.junction) continue;
      const dn = j.m.num - k.m.num, ds = j.s - k.s;
      if (!dn || Math.abs(dn) > MARK_STEP_MAX || Math.abs(ds) < 30 || Math.abs(ds) > reachOf) continue;
      const line = ds > 0 ? unit(k.m, j.m) : unit(j.m, k.m), trk = ds > 0 ? unit(atS(k.s), atS(j.s)) : unit(atS(j.s), atS(k.s));
      if (!line || !trk) continue;
      // along her route in BOTH senses: in the plane, and in her own stations (a pair 34 m
      // apart along her route and 92 m across it stands ACROSS it, however the 34 m of track
      // between them happens to bend - Pierce Island Buoys 5 and 3 passed the plane test alone)
      const a = Math.min(dot(line, trk), Math.abs(ds) / Math.hypot(ds, j.x - k.x));
      if (a < MARK_ALONG_COS) continue;
      const score = (j.m.side === k.m.side ? 0 : 1e6) + Math.abs(ds);
      const rec = { j, a, score, dir: Math.sign(dn * ds) };
      if (ds > 0) { if (!ahead || score < ahead.score) ahead = rec; }
      else if (!behind || score < behind.score) behind = rec;
    }
    return { behind, ahead, crosses: own.length > 0 && !behind && !ahead };
  };
  // The mark numbered next in the direction she runs (her own hand first): does her channel
  // go on with her? And, `back`, the one numbered before it: did her channel come with her,
  // or does she join it below this mark? (Out of Little Bay at Dover Point she joins the
  // Piscataqua's count at 13; Piscataqua River Buoy 15, 470 m up the river beside her, is not
  // hers, and was sent to starboard close by a 480 m detour.)
  const offChannel = (k, dir, back) => {
    const way = back ? -dir : dir;
    // (a mark abeam of it is its gate partner, not the one before or after it: the green
    // across from the first red of a buoyed channel read as "she joins its channel beyond it")
    const abeam = (m) => {
      if (gatePartner(k, m)) return true;
      const pr = projectEN(samp, cum, m);
      return !pr.beyond && Math.abs(pr.x) <= MARK_REACH_M && Math.abs(pr.s - k.s) < 30;
    };
    const cands = marks.filter((m) => m !== k.m && m.num != null && [1, 2].includes((m.num - k.m.num) * way)
      && Math.hypot(m.e - k.m.e, m.n - k.m.n) < MARK_NEIGHBOR_M && !abeam(m));
    const passes = (m) => {
      const pr = projectEN(samp, cum, m);
      return !pr.beyond && Math.abs(pr.x) <= MARK_REACH_M && (back ? pr.s < k.s - 30 : pr.s > k.s + 30);
    };
    // ITS OWN NAME SPEAKS FOR IT WHERE IT HAS ONE (kin of that name about it): only they say
    // where its channel goes, and where none comes next its channel ends there. (The last
    // green of a second buoyed channel was read from the first channel's red 6, 1.2 km back,
    // and left alone as one she was leaving.) Otherwise any mark of the count that she passes
    // on that side of it says her channel is with her there (Goat Island Ledge 9 has Clark
    // Island Light 8 behind it on her route, and was read from a green 7 off it).
    const pool = kin(k).length ? cands.filter((m) => m.sys === k.m.sys) : cands.filter((m) => continues(k, m));
    if (!pool.length || pool.some(passes)) return false;
    let succ = null, best = MARK_NEIGHBOR_M;
    // its own name and hand first, then its own name, then its hand, then any
    for (const [sys, hand] of [[true, true], [true, false], [false, true], [false, false]]) {
      for (const m of pool) {
        if (sys && !(k.m.sys && m.sys === k.m.sys)) continue;
        if (hand && m.side !== k.m.side) continue;
        const d = Math.hypot(m.e - k.m.e, m.n - k.m.n);
        if (d < best) { best = d; succ = m; }
      }
      if (succ) break;
    }
    if (!succ) return false;
    const u = back ? unit(succ, k.m) : unit(k.m, succ);
    return !!u && dot(u, tanAt(back ? k.s - MARK_COURSE_LOOK_M : k.s + MARK_COURSE_LOOK_M)) < MARK_ALONG_COS;
  };

  // A MARK'S DIRECTION OF BUOYAGE FOR THE WAY SHE RUNS, read from the marks about it: {dir, nb}, or why it is not read -
  // `unknown` (no number, or nothing about it says), `river` (a river buoy of a river she is not running), `why`. ONE
  // READING, for the marks this stage governs and for the hand of a mark in the chart's water (`chartHand`, below).
  const readDir = (k) => {
    if (k.m.num == null) return { unknown: true };
    // ⚠ A RIVER BUOY IS READ ONLY WHERE SHE RUNS ITS OWN RIVER (review 2026-11-23, M2b): the sailing line nearest her at
    // the buoy's station is its own. Up a main river past a tributary leaving it 30 degrees off, the tributary's port-hand
    // buoy 300 m up it, between the two rivers and 138 m off her route, took the direction of the tributary's buoys along
    // her course and was kept to port: she was taken 178 m across toward the tributary's mouth to pass it so. Not read,
    // it is a mark of no known direction, as every river buoy was before they were numbered (an offshore mark, below,
    // where the dangers say which it marks).
    if (k.m.river && offItsRiver(k)) return { river: true };
    const nb = neighbors(k);
    if (nb.crosses) return { why: 'its own channel crosses her route' };
    const dirs = [nb.behind, nb.ahead].filter(Boolean).map((r) => r.dir);
    // ⚠ A RIVER BUOY NO NUMBERED MARK NEAR IT SPEAKS FOR IS READ FROM THE SAILING LINE (2026-11-23): the model gave it
    // the direction of buoyage there (`along`, keepouts.js numberRiverBuoys), and her course past it says which way she
    // runs it - where she runs along the river, not across it. The Corps' buoys stand kilometers apart on a long reach:
    // replayed at Pine Bluff, a port-hand buoy 94 m off the sailing line with no buoy within 2 km of it along the river
    // was passed on its wrong hand both ways.
    if (!dirs.length && k.m.along) {
      const c = dot(tanAt(k.s), k.m.along);
      if (Math.abs(c) >= MARK_ALONG_COS) dirs.push(Math.sign(c));
    }
    if (!dirs.length) return { unknown: true };
    if (dirs.length === 2 && dirs[0] !== dirs[1]) return { why: 'the numbers either side of it disagree' };
    return { dir: dirs[0], nb };
  };
  // OPEN WATER BETWEEN HER AND A MARK, to within D of it: land between puts it on other water (koLand, above).
  const openTo = (k) => {
    const here = atS(k.s), L = Math.abs(k.x), ux = (k.m.e - here.e) / (L || 1), uy = (k.m.n - here.n) / (L || 1);
    for (let d = 0; d < L - D; d += MS) if (blocked({ e: here.e + ux * d, n: here.n + uy * d }, koLand, 0)) return false;
    return true;
  };
  const gov = [];
  for (const k of near) {
    // ⚠ A MARK OF THE PAIRS SHE RODE IS THE PAIR LANE'S ONLY WHERE THAT LANE LEFT IT ON ITS
    // PROPER HAND. Up the Piscataqua the pair lane ended between Buoys 12 and 13 and she cut
    // into Little Bay south of 13, a green, 204 m on her starboard hand; it was "ridden as a
    // pair" and nothing said. Such a mark is governed like any other; one the lane did keep
    // is watched (`guard`), so no pass point put in after it moves her across it.
    const laned = lanedMark(k.m);
    const why = (w) => gov.push({ ...k, skip: laned ? 'ridden as a pair' : w });
    if (k.m.junction) { gov.push({ ...k, skip: 'a junction mark: which branch she takes is not known' }); continue; }
    // (a pair's mark in water the chart owns is the chart's, and says so)
    // ⚠ ... AND THE HAND IT IS KEPT ON IS STILL READ (`chartHand`, true to starboard - 2026-12-04, phase 4 of chart first,
    // buoys by role; his call: a lateral buoy's side is a HARD veto). The chart's lane places her there, and channelLaneRoute
    // asks the route that ships which side of the mark she passes (CHART_GIVE_WAY_M). Not read - no direction of buoyage,
    // or a channel she is leaving or joins beyond it - none is asked.
    // (... and only of a mark with open water between her and it: land between puts it on other water, below - read
    //  across an island, its hand was asked of a route the island keeps on the right side of it)
    if (ownedAt(k.s)) {
      const rd = readDir(k);
      const hand = rd.dir && openTo(k) && !(!laned && (offChannel(k, rd.dir, false) || offChannel(k, rd.dir, true)))
        ? { chartHand: k.m.side * rd.dir > 0 } : {};
      gov.push({ ...k, skip: 'in a charted channel (the chart\'s lane governs)', ...hand });
      continue;
    }
    if (!openTo(k)) { why('land between'); continue; }
    // ⚠⚠ A MARK WITH NO DIRECTION OF BUOYAGE MAY BE AN OFFSHORE MARK (2026-10-12; see OFFSHORE_DANGER_M) - decided once
    // every mark has been read, below (`offshoreMarks`): one in a channel whose other marks give its direction is no
    // offshore mark, however it is named or numbered.
    const unknown = () => { if (laned) why('ridden as a pair'); else gov.push({ ...k, skip: 'direction of buoyage not known', undirected: true }); };
    const rd = readDir(k);
    if (rd.unknown) { unknown(); continue; }
    if (rd.river) { gov.push({ ...k, skip: 'a buoy of a river she is not running', undirected: true }); continue; }
    if (rd.why) { why(rd.why); continue; }
    const { dir, nb } = rd;
    // the channel's course past it, as SHE runs it: from the mark behind, to the mark ahead
    const uIn = nb.behind && nb.behind.a >= MARK_COURSE_COS ? unit(nb.behind.j.m, k.m) : tanAt(k.s - MARK_COURSE_LOOK_M);
    const uOut = nb.ahead && nb.ahead.a >= MARK_COURSE_COS ? unit(k.m, nb.ahead.j.m) : tanAt(k.s + MARK_COURSE_LOOK_M);
    const keepStbd = k.m.side * dir > 0, onHand = keepStbd ? k.x > 0 : k.x < 0;
    // ⚠ LEFT ALONE IS NOT LEFT TO BE CROSSED. A mark whose hand is known and that she already
    // has on it is watched (`guard`) though it is not hers to be brought to: no pass point put
    // in for another mark may move her across it, and it has a pass point of its own to be
    // brought in with one that would. Crossing the mouth of Palmer Cove (Salem), the pass at
    // Derby Channel Buoy 4 took her across Palmer Cove Buoy 4, a mark she joins the count of
    // only beyond it, and nothing was said.
    const left = (w) => gov.push({ ...k, dir, uIn, uOut, keepStbd, skip: w, guard: onHand });
    // (a mark the pair lane rides is in HER channel: "it goes on without her" and "she joins it
    // beyond" are not asked of it - asked, and relabeled "ridden as a pair", a red the pair lane
    // left 61 m on its wrong hand was neither governed nor counted)
    if (!laned && offChannel(k, dir, false)) { left('her channel goes on without her here'); continue; }
    if (!laned && offChannel(k, dir, true)) { left('she joins its channel beyond it'); continue; }
    if (laned && onHand) { left('ridden as a pair'); continue; }
    // ⚠ A RIVER BUOY IS NEVER BROUGHT CLOSE (review 2026-11-23, item 6): the Corps sets its buoys OUTSIDE the channel
    // they mark - at Pine Bluff every one of them stands 14 to 56 m outside the 9 ft channel, in the one 0 to 2.74 m
    // depth area the river cells chart outside it - so a close pass (MARK_PASS_M) is a pass in that water: all 20 such
    // passes on four Go-Tos there were, six of them where she had been in the channel. It is kept on its hand and given a
    // berth, as a mark kept to port is (below), on its channel side.
    gov.push({ ...k, dir, uIn, uOut, keepStbd, pull: keepStbd && !k.m.fixed && !k.m.river });
  }
  // ⚠⚠ THE OFFSHORE MARKS (2026-10-12; see OFFSHORE_DANGER_M): a mark whose direction of buoyage could not be read, with
  // NO channel about it along her route - no mark within MARK_NEIGHBOR_M of it whose direction was read, none the pair
  // lane rides, none in a charted channel. It is kept BETWEEN her and the danger it marks, on the hand the chart's
  // dangers either side of it put it (offshoreDangerSide), never brought close (`pull` false: it is no lane's edge) and
  // never a buoyed reach's (buoyedReachLane). Where the dangers do not say which it marks it is left alone, as before.
  // ⚠ IN A CHANNEL IT IS NOT ONE: an unnumbered red buoy in a buoyed reach, read as offshore, was sent round by the bank
  // 100 m off it - 180 m to the far side, its wrong hand for the reach (enc_channel 95, 96b).
  // ⚠ ... BUT A RIVER BUOY NUMBERED BY THE MODEL MAKES NO CHANNEL OF ANOTHER MARK (review 2026-11-23, item 4): the Corps'
  // lights and daybeacons on the bars and revetments ("Hensely Bar Lt. (77.5)") carry no number, and every one of them
  // near four Go-Tos at Pine Bluff, an offshore mark before the river's buoys were numbered, lost its berth to them.
  const channelled = (q) => !q.m.river
    && ((q.dir === 1 || q.dir === -1) || /ridden as a pair|charted channel|its own channel crosses/.test(q.skip || ''));
  for (const k of gov) {
    if (!k.undirected) continue;
    delete k.undirected;
    if (gov.some((q) => q !== k && channelled(q) && Math.abs(q.s - k.s) <= MARK_NEIGHBOR_M)) continue;
    const od = offshoreDangerSide(k.m, tanAt(k.s), ko);
    if (!od.side) continue;
    delete k.skip;
    Object.assign(k, { dir: 0, uIn: tanAt(k.s - MARK_COURSE_LOOK_M), uOut: tanAt(k.s + MARK_COURSE_LOOK_M),
                       keepStbd: od.side > 0, pull: false, offshore: { stbdM: od.stbdM, portM: od.portM } });
  }
  // ⚠ A SAFE-WATER MARK IS THE MIDDLE OF THE PASSAGE, NOT ITS EDGE (2026-12-03, aids.js; Andy: "A mid-channel marker
  // (also called a safe water or fairway buoy) marks the center of a safe passage with navigable water all around it,
  // whereas other buoys mark channel edges, hazards, rules, or tie-up spot"; and, asked which side: keep it close to
  // port, so the two directions pass port to port about it). One within MARK_REACH_M of her route, with open water
  // between, in water the chart does not own (there the chart's lane governs, as it does a lateral mark's), and with a
  // CHANNEL ABOUT IT - a lateral mark along her route whose direction was read, ridden as a pair or in a charted channel,
  // within MARK_NEIGHBOR_M (`channelled`, as for an offshore mark) - is kept to PORT whichever way she runs, and a
  // safe-water BUOY is brought close (`pull`), MARK_PASS_M off it: she rides just right of the middle. In open water
  // with no channel about it either side is good water (open water first trusts the water round it) and it is left
  // alone. A safe-water BEACON stands on a structure: kept to port at a port mark's berth, never brought close.
  // It is counted apart from the lateral marks (`safeWater`, tallyMarks `safe`): it is no channel's edge, and never a
  // buoyed reach's.
  {
    const seen = [];
    for (const a of safeAids(ko)) {
      if (seen.some((q) => Math.hypot(q.e - a.e, q.n - a.n) < 3)) continue;     // (charted twice: one mark)
      seen.push(a);
      const pr = projectEN(samp, cum, a);
      if (pr.beyond || Math.abs(pr.x) > MARK_REACH_M) continue;
      const m = { e: a.e, n: a.n, side: 0, num: null, sys: '', label: a.name || 'a safe-water mark', safeWater: true,
                  ...(a.floating ? {} : { fixed: true }) };
      const k = { m, x: pr.x, s: pr.s, safeWater: true };
      // (... the chart's lane's check asks it kept to port all the same: `chartHand`, as a lateral mark's, above)
      if (ownedAt(k.s)) { gov.push({ ...k, skip: 'in a charted channel (the chart\'s lane governs)', ...(openTo(k) ? { chartHand: false } : {}) }); continue; }
      const here = atS(k.s), L = Math.abs(k.x), ux = (m.e - here.e) / (L || 1), uy = (m.n - here.n) / (L || 1);
      let open = true;
      for (let d = 0; d < L - D && open; d += MS) if (blocked({ e: here.e + ux * d, n: here.n + uy * d }, koLand, 0)) open = false;
      if (!open) { gov.push({ ...k, skip: 'land between' }); continue; }
      // (a mark the chart's lane gave way to stands in the chart's channel: a channel is about it - `gaveAt`. Left alone
      //  as open water, her route as planned passed one 39 m on its starboard hand and the plan said the marks had set her
      //  way past it: the review of phase 4's own suite, 2026-12-04)
      // (... and so does one ON A RECOMMENDED TRACK, within TRACK_HALF_MAX_M of its line - keepouts.js trackLines: one on
      //  or near the line closes the track's corridor about it, and left as open water it was passed 9 m on her starboard
      //  hand under "right of the recommended track" - the review of phase 4)
      if (!gaveAt(k.s) && !onTrack(m) && !gov.some((q) => !q.safeWater && channelled(q) && Math.abs(q.s - k.s) <= MARK_NEIGHBOR_M)) {
        gov.push({ ...k, skip: 'no channel about it: open water, either side' });
        continue;
      }
      gov.push({ ...k, dir: 0, uIn: tanAt(k.s - MARK_COURSE_LOOK_M), uOut: tanAt(k.s + MARK_COURSE_LOOK_M),
                 keepStbd: false, pull: !m.fixed });
    }
  }

  // The run past her is two smoothing steps of straight water each way (see runPast), and
  // there is no shorter one than 1.5: where the water has no room for that she is not
  // brought to the mark. (`k.want`: her pass distance off this mark, below.)
  const place = (k, uIn, uOut) => {
    for (const half of [2 * SMOOTH, 1.5 * SMOOTH]) {
      for (let off = k.want; off <= k.want + MARK_CLEAR_SEARCH_M; off += MS) {
        const r = runPast(k.m, uIn, uOut, k.keepStbd ? -1 : 1, off, half, SMOOTH);
        let ok = r.pts.every((p) => !blocked(p, ko, clr));
        for (let i = 1; ok && i < r.pts.length; i++) ok = clearEN(r.pts[i - 1], r.pts[i], clr);
        if (ok) return { via: r.pts, apex: r.apex, len: r.len, off, rIn: uIn, rOut: uOut,
                         span: Math.max(2 * STEP, Math.abs(projectEN(samp, cum, r.apex).x) / LANE_SLEW) + r.len / 2 };
      }
    }
    return null;
  };
  // Her pass point at each: D off a mark kept to starboard; a wider berth off one kept to
  // port, but never across the pass line of a buoy kept to starboard beside it (a gate).
  const pulls = gov.filter((k) => k.pull && !k.safeWater);           // (a gate's: the lateral buoys kept to starboard)
  for (const k of gov) {
    if (k.skip && !k.guard) continue;
    // (a buoy's WATCH CIRCLE where the passage's model drew one - watchcircles.js, 2026-12-03: she passes outside it, so
    //  each distance below is from the circle's edge, not the charted position - R = 0 for a beacon, a buoy with no
    //  charted depth, and every mark of a maneuver's model)
    const R = markCircleR(ko, k.m);
    let want = D + R;
    // (an offshore mark is given the berth of a mark left to port on either hand: it stands by its danger; and so is a
    // river buoy, which stands outside its channel - item 6 above)
    if ((!k.keepStbd && !(k.safeWater && k.pull)) || k.offshore || k.m.river) {
      want = Math.max(D, MARK_PORT_BERTH * MARK_PASS_M(buf, 0)) + R;
      for (const p of pulls) {
        const gap = Math.hypot(p.m.e - k.m.e, p.m.n - k.m.n), Rp = markCircleR(ko, p.m);
        if (gap < want + D + Rp) want = Math.max(D + R, gap - D - Rp);
      }
    }
    k.want = want;
    // ⚠ TWO WAYS PAST IT: along the channel's course (from the marks either side), and along
    // HER OWN track there. The first is tried first; the second is there for a pass whose run,
    // laid along a course up to 37 degrees off her track, meets her route at more than
    // MARK_JOIN_MAX_DEG - with the DriX's 5 m buffer on his Go-To, Gangway Rocks Lighted Buoy
    // 13 was left on its wrong hand for want of it.
    const tIn = tanAt(k.s - MARK_COURSE_LOOK_M), tOut = tanAt(k.s + MARK_COURSE_LOOK_M);
    k.runs = [place(k, k.uIn, k.uOut)];
    if (dot(k.uIn, tIn) < MARK_TRACK_COS || dot(k.uOut, tOut) < MARK_TRACK_COS) k.runs.push(place(k, tIn, tOut));
    k.runs = k.runs.filter(Boolean);
    // nearer than this is not "kept" - and an OFFSHORE mark is held to its whole berth (Andy, 2026-10-13: "yes, hold
    // offshore marks to the full 30 m berth"): live off Rockport deep water first's route already passed Oak Rock Buoy 2 on
    // its safe side, 15 m off, and at D (10 m at the DriX's 5 m buffer) the stage had nothing to move her for.
    // (and a river buoy to its whole berth too: nearer it is nearer the water outside the channel)
    k.min = (k.offshore || k.m.river) ? k.want : D + R;
    if (!k.runs.length) { k.unplaced = 'no clear water to pass her in'; continue; }
    Object.assign(k, k.runs[0]);
  }
  const live = gov.filter((k) => !k.skip);
  if (!live.length) return { ...nil, marks: gov };
  // ⚠ A ROUTE THAT BEGINS OR ENDS BESIDE A MARK IS NOT PASSING IT. She goes out to a pass
  // point and comes back no steeper than any other lane eases (LANE_SLEW), and where the
  // route has not that much water before the mark and after it, her berth or her
  // destination is what lies inside the line of marks (Andy, 2026-09-01: "stay right and
  // then aim right at the beginning of the survey"). Asked only of a mark she would have to
  // be MOVED for; one already on its proper hand is counted wherever it stands.
  // ⚠ ... BUT AT A WAYPOINT OF A DRAWN TRANSIT, EXCUSED THE MOVE, NEVER THE COUNT. A transit
  // lanes each leg alone, so every waypoint is a route's end; the marks it ships on their wrong
  // hand there went into neither leg's count, and the banner said "2 marks left to starboard,
  // 2 marks left to port" over a red 100 m on her wrong hand. Which end a mark is near is
  // kept (`nearStart`, `nearEnd`), and `routePlan` counts it where that end is a waypoint
  // between two legs (`markVerdicts`' `ends`); at the route's own start or end - her berth,
  // his destination - it is excused as above where it stands BESIDE that end, no further along
  // from it than MARK_BESIDE_RATIO times it stands off her route (`besideStart`, `besideEnd`: counted there, Cod Rock 5,
  // 133 m along and 216 m off the start of his Go-To, was "1 mark NOT left on the proper hand"),
  // and counted where it does not (a red 266 m on her wrong hand, 900 m on from her start, was
  // excused as her berth's).
  const reach = (k) => {
    if (k.s - k.span >= 0 && k.s + k.span <= total) return true;
    k.skip = 'too near the start or the end of the route';
    k.nearStart = k.s - k.span < 0;
    k.nearEnd = k.s + k.span > total;
    k.besideStart = k.nearStart && k.s <= MARK_BESIDE_RATIO * Math.abs(k.x);
    k.besideEnd = k.nearEnd && total - k.s <= MARK_BESIDE_RATIO * Math.abs(k.x);
    return false;
  };
  const turn = (p, q, r) => {
    const a1 = Math.atan2(q.e - p.e, q.n - p.n), a2 = Math.atan2(r.e - q.e, r.n - q.n);
    return Math.abs((((a2 - a1) * 180 / Math.PI + 540) % 360) - 180);
  };

  // The path through a set of pass points: each mark's run in turn, the search's own path
  // between. A leg that is not clear is routed; one that cannot be drops its mark (counted
  // where it stands) and the rest are tried again. `joins` are the out-indices where her
  // route meets a run, or one run the next.
  const build = (set) => {
    let use = set.slice();
    for (let tries = 0; tries <= set.length; tries++) {
      use.sort((a, b) => a.s - b.s);
      const groups = [];
      for (const k of use) {
        const s0 = Math.max(0, k.s - k.span), s1 = Math.min(total, k.s + k.span);
        const g = groups[groups.length - 1];
        if (g && s0 <= g.s1) { g.s1 = Math.max(g.s1, s1); g.ks.push(k); }
        else groups.push({ s0, s1, ks: [k] });
      }
      const out = [], joins = [];
      const push = (p) => {
        const q = out[out.length - 1];
        if (!q || Math.hypot(p.e - q.e, p.n - q.n) > 0.5) out.push(p);
      };
      let cursor = 0, bad = null;
      for (const g of groups) {
        for (let i = 0; i < N && cum[i] < g.s0; i++) if (cum[i] >= cursor) push(samp[i]);
        // WHERE TWO RUNS MEET, AN END GIVES WAY AND THE PASS POINT NEVER DOES: the end of the
        // first run, the start of the second, or both are dropped, whichever keeps the most of
        // the runs with no turn over MARK_RUN_TURN_DEG (and failing that, the gentlest). The
        // runs are judged in the plane, not by their stations on the routed path.
        const runs = g.ks.map((k) => k.via.map((pt, j) => ({ p: pt, k, mid: j > 0 && j < k.via.length - 1 })));
        for (let j = 1; j < runs.length; j++) {
          const A = runs[j - 1], B = runs[j];
          const As = [A], Bs = [B];
          if (A.length > 1 && !A[A.length - 1].mid) As.push(A.slice(0, -1));
          if (B.length > 1 && !B[0].mid) Bs.push(B.slice(1));
          let best = null;
          for (const x of As) {
            for (const y of Bs) {
              const seq = [...x.slice(-2), ...y.slice(0, 2)];
              let m = 0;
              for (let i = 1; i < seq.length - 1; i++) m = Math.max(m, turn(seq[i - 1].p, seq[i].p, seq[i + 1].p));
              const n = x.length + y.length;
              const better = !best || (m <= MARK_RUN_TURN_DEG ? (best.m > MARK_RUN_TURN_DEG || n > best.n) : (best.m > MARK_RUN_TURN_DEG && m < best.m));
              if (better) best = { x, y, m, n };
            }
          }
          runs[j - 1] = best.x;
          runs[j] = best.y;
        }
        const first = runs[0], last = runs[runs.length - 1];
        if (first.length > 1 && !first[0].mid && projectEN(samp, cum, first[0].p).s <= g.s0) first.shift();
        if (last.length > 1 && !last[last.length - 1].mid && projectEN(samp, cum, last[last.length - 1].p).s >= g.s1) last.pop();
        const chain = [{ p: atS(g.s0) }, ...runs.flat(), { p: atS(g.s1) }];
        push(chain[0].p);
        for (let i = 1; i < chain.length; i++) {
          const A = out[out.length - 1], B = chain[i].p;
          if (clearEN(A, B, buf)) { push(B); if (chain[i].k) joins.push(out.length - 1); continue; }
          // (a leg to a pass point that takes more than a moment to route is not one worth having)
          legs++;
          const sub = legPath(frame.fromEN(A.e, A.n), frame.fromEN(B.e, B.n), frame, ko, buf, { quick: true });
          if (!sub) { bad = chain[i].k || chain[i - 1].k || g.ks[0]; break; }
          for (const q of sub) push(frame.toEN(q));
          if (chain[i].k) joins.push(out.length - 1);
        }
        if (bad) break;
        cursor = g.s1;
      }
      if (bad) {
        bad.unplaced = 'no clear way to her pass point';
        use = use.filter((k) => k !== bad);
        continue;
      }
      for (let i = 0; i < N; i++) if (cum[i] > cursor) push(samp[i]);
      out[0] = samp[0];
      out[out.length - 1] = samp[N - 1];
      return { out, use, joins };
    }
    return { out: samp.slice(), use: [], joins: [] };
  };
  // every mark a pass point must not move her across: the governed, and the pairs' (`guard`)
  const watch = live.concat(gov.filter((k) => k.guard));
  const xsOf = (out) => {
    const c = cumEN(out), m = new Map();
    for (const k of watch) m.set(k, projectEN(out, c, k.m).x);
    return m;
  };
  const proper = (k, x) => (k.keepStbd ? x > 0 : x < 0);
  // Asked AT the kept vertices only (every run point is one): a vertex of her own route beside
  // them is the smoothing's to round. (The first cut asked one either side as well, and refused
  // Little Bay Buoy 4A for a 50 degree bend in her route 600 m on, where the run rejoined it.)
  const joinsOK = (t) => {
    for (const j of t.joins) {
      if (j < 1 || j > t.out.length - 2) continue;
      if (turn(t.out[j - 1], t.out[j], t.out[j + 1]) > MARK_JOIN_MAX_DEG) return false;
    }
    return true;
  };
  // What a mark still wants: the buoys she keeps close, brought to their pass distance;
  // everything else, off the wrong hand or out from nearer than it should be.
  const wants = (k, x) => {
    if (k.unplaced || k.skip) return false;
    // (a safe-water buoy is brought close on her PORT hand: its offset is measured to port)
    if (k.pull) { const sx = k.keepStbd ? x : -x; return !(sx >= k.off - 0.5 && sx <= k.off + 5); }
    return !proper(k, x) || (k.keepStbd ? x < k.min - 0.5 : x > -(k.min - 0.5));
  };
  const NO_JOIN = 'no join to her route under ' + MARK_JOIN_MAX_DEG + ' degrees';
  let res = { out: samp.slice(), use: [], joins: [] };
  let xs = xsOf(res.out);
  // ⚠ A MARK ON ITS WRONG HAND IS SEEN TO BEFORE ONE THAT IS ONLY NOT CLOSE: the wrong hand
  // is the breach, the close pass a courtesy. With the set at 1.75 kn Eight-Foot Rock Buoy 2's
  // close pass was placed first, and Fox Point Rock Buoy 3, round the bend 210 m on, could no
  // longer be joined and was left on its wrong hand.
  for (const wrongOnly of [true, false]) for (let round = 0; round < MARK_STAGE_ROUNDS; round++) {
    let grew = false;
    for (const k of live) {
      // (a pass that could not be JOINED is tried again once another has been placed: the marks
      // are taken in the order she passes them, so The Rocks Buoy 4's run was judged while her
      // way on from it was still the search's - a 52 degree turn back toward it - and before
      // Little Bay Buoy 4A, 660 m on, had given it somewhere to go; it was never asked again)
      if (k.clash === NO_JOIN && k.clashN !== res.use.length && legs < MARK_STAGE_LEGS) delete k.clash;
      if (res.use.includes(k) || k.clash || !wants(k, xs.get(k)) || (wrongOnly && proper(k, xs.get(k))) || !reach(k)) continue;
      if (legs >= MARK_STAGE_LEGS) { k.unplaced = 'past the stage\'s limit of routed legs'; continue; }
      // One way past it, tried with everything already placed: the route and where every
      // watched mark then lies, or why not (`clash`); null where her pass point cannot be reached.
      const attempt = () => {
        let t = build(res.use.concat(k));
        if (!t.use.includes(k)) return null;                    // unplaced: counted where it stands (or the next way)
        let nx = xsOf(t.out);
        // ⚠ A PASS POINT THAT WOULD PUT A MARK SHE ALREADY KEEPS ON ITS WRONG HAND BRINGS THAT
        // MARK'S OWN PASS POINT WITH IT, and the two are tried together. Out of Little Bay the run
        // to Fox Point Rock Buoy 3 began before The Rocks Buoy 4 and crossed her to its wrong
        // side; The Rocks 4 had needed no pass point of its own, so the first cut dropped buoy 3.
        // (Asked as a pure test: `reach` marks a mark it fails as skipped, and a mark already
        // kept is counted where it stands.)
        const fits = (q) => q.via && !q.unplaced && (!q.skip || q.guard) && q.s - q.span >= 0 && q.s + q.span <= total;
        for (let more = 0; more < 2; more++) {
          const broken = watch.filter((q) => !t.use.includes(q) && proper(q, xs.get(q)) && !proper(q, nx.get(q)));
          if (!broken.length || !broken.every(fits)) break;
          const t2 = build(t.use.concat(broken));
          if (!t2.use.includes(k)) break;
          t = t2; nx = xsOf(t.out);
        }
        const breaks = watch.find((q) => proper(q, xs.get(q)) && !proper(q, nx.get(q)));
        const clash = breaks ? 'it would put ' + markName(breaks.m) + ' on the wrong hand'
          : !t.use.every((q) => proper(q, nx.get(q))) ? 'its pass point and another\'s cannot both be kept'
          : !joinsOK(t) ? NO_JOIN : null;
        return clash ? { clash } : { t, nx };
      };
      let done = null;
      for (const run of k.runs) {
        Object.assign(k, run); delete k.unplaced; delete k.clash;   // (each way past it judged afresh)
        const a = attempt();
        if (!a) continue;
        if (a.clash) { k.clash = a.clash; continue; }
        done = a; break;
      }
      // ⚠ BUOY TO BUOY (2026-10-05). A run is laid along the channel's course where the marks
      // either side give one, and otherwise along HER OWN track - the search's shortest way,
      // which is what cut inside the mark in the first place. Bound into Little Bay with the
      // DriX's 5 m buffer, the run round Fox Point Rock Buoy 3 ended heading south down that
      // track, across The Rocks; the east side of The Rocks Buoy 4 was then a 51 degree turn
      // from its last vertex, and the red was left on her wrong hand, counted and said. Where a
      // pass cannot be joined, the pass before it (and then the one after) is laid again with
      // the two aimed at each other - the course from the one pass point to the next, which is
      // the channel's - and both are kept only if everything above still holds.
      //   ⚠ FOR THE BREACH, ALONG HER ROUTE, AND AT NOBODY'S EXPENSE. (1) Only for a mark on
      // its WRONG hand: the close pass is a courtesy, and each re-aim rebuilds every placed pass
      // (on a 20 km route with a shoal beside each of 47 marks the courtesy re-aims spent the
      // stage's legs, and a red the committed code had right shipped 95 m on her wrong hand).
      // (2) Only where the line from the one pass point to the other runs ALONG her route
      // (MARK_ALONG_COS of her track from the one mark's station to the other's): two marks
      // abeam of each other across the channel give the gate's own line, and aimed along it she
      // crossed beam-on to the far buoy and ran back - 108 degrees off her route, 400 m longer,
      // every mark "kept". (So a mark on her wrong hand that only such a crossing would put
      // right stays where it is, counted and said, as it did before there was a re-aim.)
      if (!done && k.clash === NO_JOIN && !proper(k, xs.get(k)) && legs < MARK_STAGE_LEGS) {
        const seq = res.use.concat(k).sort((a, b) => a.s - b.s), at = seq.indexOf(k);
        const fields = ['via', 'apex', 'len', 'off', 'span', 'rIn', 'rOut'];
        const snap = (q) => Object.fromEntries(fields.map((f) => [f, q[f]]));
        for (const [p, q] of [[seq[at - 1], k], [k, seq[at + 1]]]) {
          if (done || !p || !q || !p.apex || !q.apex || !p.rIn || !q.rOut) continue;
          const sp = snap(p), sq = snap(q), up = p.unplaced, uq = q.unplaced;
          let ok = true;
          for (let pass = 0; ok && pass < 2; pass++) {              // (the pass points move a little as the runs turn)
            const u0 = unit(p.apex, q.apex), trk = unit(atS(p.s), atS(q.s)) || tanAt((p.s + q.s) / 2);
            const u = u0 && dot(u0, trk) >= MARK_ALONG_COS ? u0 : null;
            const rp = u && place(p, p.rIn, u), rq = u && place(q, u, q.rOut);
            ok = !!(rp && rq);
            if (ok) { Object.assign(p, rp); Object.assign(q, rq); }
          }
          delete k.unplaced;
          const a = ok ? attempt() : null;
          if (a && !a.clash) { done = a; delete k.clash; break; }
          Object.assign(p, sp); Object.assign(q, sq);
          for (const [m, was] of [[p, up], [q, uq]]) { if (was === undefined) delete m.unplaced; else m.unplaced = was; }
        }
        if (!done) { delete k.unplaced; k.clash = NO_JOIN; }
      }
      if (!done) { Object.assign(k, k.runs[0]); if (k.clash === NO_JOIN) k.clashN = res.use.length; continue; }
      delete k.clash;
      res = done.t; xs = done.nx; grew = true;
    }
    if (!grew) break;
  }
  const used = res.use.length > 0;
  for (const k of res.use) k.placed = true;                    // (her run past it is in the path: buoyedReachLane)
  return { path: used ? res.out.map((p) => frame.fromEN(p.e, p.n)) : pathLL, used, marks: gov,
           keep: res.use.flatMap((k) => k.via), pass: res.use.flatMap((k) => (k.via.length > 2 ? k.via.slice(1, -1) : k.via)),
           passM: D };
}

/**
 * Where each mark the route was shaped for ended up against a FINISHED route: `kept` on
 * its proper hand (`stbd` of them to starboard, `port` to port) or `wrong`.
 *
 * Asked of the route that ships, after the smoothing, the gate and the knot prune, because
 * a claim about which side of a buoy she passes is only worth making about the track she
 * will run.
 */
export function marksKept(routeLL, frame, marks) {
  return tallyMarks(markVerdicts(routeLL, frame, marks));
}

/** How far inside an offshore mark's berth a route may pass and still be said to give it its berth, in meters: the
 *  stage lays her pass AT the berth, and the smoothing and the gate after it may shave a little. */
export const MARK_BERTH_SLACK_M = 1;

/** Each counted mark against a route: `{k, x, proper, inside}` (x positive to starboard; `inside`: an offshore mark on
 *  its proper hand passed nearer than its berth, `k.min`, less MARK_BERTH_SLACK_M). `ends`
 *  ({start, end}) says which of the route's ends is a waypoint between two legs of a drawn
 *  transit, where a mark too near it to be moved for is counted all the same (`markCounted`). */
export function markVerdicts(routeLL, frame, marks, ends = null) {
  const live = (marks || []).filter((k) => markCounted(k, ends));
  if (!live.length || !routeLL || routeLL.length < 2) return [];
  const en = routeLL.map((p) => frame.toEN(p)), cum = cumEN(en);
  return live.map((k) => {
    const x = projectEN(en, cum, k.m).x, proper = k.keepStbd ? x > 0 : x < 0;
    return { k, x, proper, inside: !!k.offshore && proper && k.min != null && Math.abs(x) < k.min - MARK_BERTH_SLACK_M };
  });
}

/** THE BUOY'S HAND IN THE CHART'S WATER (2026-12-04, phase 4 of chart first, buoys by role): each mark the marks stage
 *  left to the chart's lane whose hand was read (`chartHand`, markPassRoute) against a route - `{k, x, proper}`, as
 *  markVerdicts - where the route runs past it (not off either end). These are not counted with the marks the stage
 *  governs (the banner's count of marks kept is what it was); one on its wrong hand is - channelLaneRoute gives the
 *  chart's lane way there, and what is still wrong is said (`chartWrongSaid`).
 *  ⚠ A MARK BESIDE HER START OR HER END IS NOT ONE SHE PASSES (the review of phase 4): no further along from that end than
 *  MARK_BESIDE_RATIO times it stands off her route, it is her berth's or her destination's, as markPassRoute's `reach`
 *  excuses a mark the marks stage governs - unless that end is a waypoint between two legs of a transit (`ends`, as
 *  markVerdicts'). A Go-To ending 20 m on past a green in a track's corridor was PARTIAL and laid twice for it. */
export function chartHandVerdicts(routeLL, frame, marks, ends = null) {
  const live = (marks || []).filter((k) => k.chartHand !== undefined && /charted channel/.test(k.skip || ''));
  if (!live.length || !routeLL || routeLL.length < 2) return [];
  const en = routeLL.map((p) => frame.toEN(p)), cum = cumEN(en), total = cum[cum.length - 1], out = [];
  for (const k of live) {
    const pr = projectEN(en, cum, k.m);
    if (pr.beyond) continue;
    const by = MARK_BESIDE_RATIO * Math.abs(pr.x);
    if ((pr.s <= by && !(ends && ends.start)) || (total - pr.s <= by && !(ends && ends.end))) continue;
    out.push({ k, x: pr.x, proper: k.chartHand ? pr.x > 0 : pr.x < 0 });
  }
  return out;
}
/** markVerdicts, and after them a verdict for EVERY mark the chart's lane governs whose hand was read, in the marks'
 *  order - one past either end of the route counted on its proper hand (nothing to say of it there) - so two routes'
 *  lists compare index by index (localtracks.js spliceTrack). */
export function handVerdicts(routeLL, frame, marks, ends = null) {
  const c = new Map(chartHandVerdicts(routeLL, frame, marks, ends).map((v) => [v.k, v]));
  return [...markVerdicts(routeLL, frame, marks, ends),
          ...(marks || []).filter((k) => k.chartHand !== undefined && /charted channel/.test(k.skip || ''))
            .map((k) => c.get(k) || { k, x: 0, proper: true, inside: false })];
}
/** ... and those on their wrong hand, as the plan says them: [{lat, lon, name}] (`name`: markName's). */
export function chartWrongSaid(routeLL, frame, marks, ends = null) {
  return chartHandVerdicts(routeLL, frame, marks, ends).filter((v) => !v.proper)
    .map((v) => ({ ...frame.fromEN(v.k.m.e, v.k.m.n), name: markName(v.k.m) }));
}

/** The count of a set of verdicts: `kept` (`stbd` / `port`), `wrong`, and the buoys kept to
 *  starboard (`buoys`) of which `close` are passed within MARK_PASS_M (+5 m) - the pass
 *  distance the stage asks for (`k.min`), not wherever it found clear water: "passed close"
 *  was said of a buoy there was none to bring her to, shipped 35 m off. */
export function tallyMarks(verdicts) {
  // (an OFFSHORE mark is counted apart, 2026-10-12: kept between her and its danger is no Rule 9 claim, and a route
  // whose only marks are offshore is laned by nothing - `offshore` kept, `offshoreWrong` on the danger's side)
  // (... and `offshoreClose`, 2026-10-13: of the offshore marks kept, those passed inside their berth - the water gave her
  // no more there - which the banner and the Intent card say)
  // (... and a SAFE-WATER mark, 2026-12-03 (aids.js): kept to port, it is no channel's edge - `safe` kept, `safeWrong` not)
  const out = { kept: 0, wrong: 0, stbd: 0, port: 0, buoys: 0, close: 0, offshore: 0, offshoreWrong: 0, offshoreClose: 0,
                safe: 0, safeWrong: 0 };
  for (const { k, x, proper, inside } of verdicts || []) {
    if (k.safeWater) { if (proper) out.safe++; else out.safeWrong++; continue; }
    if (k.offshore) { if (!proper) out.offshoreWrong++; else { out.offshore++; if (inside) out.offshoreClose++; } continue; }
    if (!proper) { out.wrong++; continue; }
    out.kept++;
    if (k.keepStbd) out.stbd++; else out.port++;
    if (k.pull) { out.buoys++; if (k.min != null && x <= k.min + 5) out.close++; }
  }
  return out;
}

/** A mark the count speaks for: one the marks stage governed, or one it would not move her for
 *  because the route begins or ends too near it (`reach`) - excused the move, never the count -
 *  unless it stands beside the route's own start or end (her berth, his destination; `ends`
 *  says which of the route's ends is instead a waypoint between two legs of a drawn transit). */
export function markCounted(k, ends = null) {
  if (!k.skip) return true;
  const start = k.nearStart && ((ends && ends.start) || !k.besideStart);
  const end = k.nearEnd && ((ends && ends.end) || !k.besideEnd);
  return !!(start || end);
}

// ── A buoyed reach ──────────────────────────────────────────────────────────

/**
 * How far either side of her path the edge of a buoyed reach is looked for, in meters.
 *
 * ⚠ A POLICY NUMBER, SAID OUT LOUD. The banks' lane looks max(120, 30 x buffer) m either way
 * and takes water no wider than NARROW_MAX_M, because two banks alone do not make a channel
 * (Andy, 2026-08-31). Here the MARKS have said there is one, and the
 * question is only where its edges are: between Seavey Island and the shoals off Peirce
 * Island the Piscataqua is 350-500 m across, with her path up to 400 m from the far bank.
 */
export const REACH_EDGE_M = 600;

/** ... and water wider than this between its edges is not a narrow channel, whatever marks
 *  stand along it: she is left where the marks' own pass points put her. */
export const REACH_MAX_WIDTH_M = 800;

/** ... and a stretch of cross-sections shorter than this along her route is no channel
 *  either - one rock abeam of her in open water, two buoys of a hand forty meters apart. */
export const REACH_MIN_M = 150;

/** ... and its samples start again at each mark at least this many steps past the mark before it (see
 *  buoyedReachLane's anchors): six steps keeps the even spacing between two anchors within a twelfth of a step. */
export const REACH_ANCHOR_GAP = 6;

/**
 * HOW MANY TIMES A REACH LANE THAT GRAZES A HAZARD IS LAID AGAIN, held off what it grazed, before it is dropped
 * (Andy, 2026-10-08: "the ASV shies away from Pierce and Goat islands and violates the stay-right protocol. ... Can
 * it be adjusted in the basic settings or is there a basic coding issue?" - a coding issue). channelLaneRoute judges
 * the lane on the route that ships, and one graze anywhere used to drop it for the WHOLE route: his RTH of 09:19 lost
 * keep-right past Pierce Island and Henderson Point to a dock at the Memorial Bridge, which the lane passed 24.2 m off
 * where the route without it passed 29.7 m - the floor that morning 33.8 m, his 2.36 kn set's standoff and 7 m. (No
 * setting moved it: a 2.9 m depth floor for his 5.0, or a 7 kn transit, and the lane was still dropped; only with no
 * set at all did it stand.)
 */
export const REACH_HOLD_ROUNDS = 3;

/**
 * ⚠ ONE STRETCH AT FAULT COSTS HER THAT STRETCH ALONE (2026-12-04, phase 3 of "chart first, buoys by role" - Andy's
 * plan of 2026-12-03). The reach lane - a buoyed reach, a river's channel, a natural channel - is judged on the route
 * that ships against the route without it (channelLaneRoute's `judge`), and a fault anywhere on it - a mark left on its
 * wrong hand that the route without the lane has right, a mark the lane carried her across, a turn the lane made that
 * the route without it does not, a hazard still grazed after REACH_HOLD_ROUNDS - cost her the lane for the WHOLE route:
 * replayed, his Go-To of 2026-12-03 down the Piscataqua lost keep-right in every buoyed reach on it for one turn.
 * So where the judge can say WHERE the fault is (`at`), the lane is laid again without the stretch nearest it
 * (buoyedReachLane `noReach`: a run of the lane's cross-sections, within REACH_FAULT_M of the fault) and judged again,
 * REACH_DROP_ROUNDS times - a round that leaves no further stretch out, or lays nothing, is the last. The first laying
 * the judge passes ships, and the stretches left out are named on the Intent card, each with its fault and where it
 * was found (`how.reachCut`), and make the lane PARTIAL. Where none passes, or the fault is nowhere in particular (a
 * lane the gate had to abandon), the lane is not kept, as before; and where the planner re-gates the route at the
 * standoff (passage.js keepStandoff) a mark the re-gate leaves wrong costs the stretch nearest that mark the same way,
 * once.
 *   (A stretch, not the fault's own few hundred meters: the lane's line is eased into and out of every stretch of it
 * as a whole (LANE_SLEW, the cone), and a cut inside one would be a new end to ease - a new place to cut a corner.)
 */
export const REACH_DROP_ROUNDS = 3;
export const REACH_FAULT_M = 1000;

/**
 * A NATURAL CHANNEL (Andy, 2026-12-02: "just try to identify channels marked on charts and natural channels wherein the
 * ASV should stay to the right based on its direction of travel"; and "A river may be treated as a natural channel, but
 * may also have a designated charted channel through a portion of it").
 *
 * Until then a reach was water MARKS had said was a channel, and unmarked water was laned only between banks no more
 * than NARROW_MAX_M apart (his 2026-08-31 call, after a keep-right lane had been laid down open bays: "It applies only
 * within narrow channels"). A natural channel is the reach lane's own cross-section with no mark to say so, and what says so
 * instead is the water's SHAPE, each part of it a policy number said out loud:
 *   - two edges - a bank, a shoal at her floor, a local restricted area - each within REACH_EDGE_M of her, an opening
 *     read across as in any reach, and no more than NATURAL_MAX_WIDTH_M apart as they typically stand over the window
 *     round her - bank to bank, whatever she keeps off them (a bay, a sound, a harbor's outer roads are wider, and
 *     are open water);
 *   - for at least NATURAL_RATIO times its width along her route, and NATURAL_MIN_M (a cove she runs the length of, a
 *     basin, the gap between an islet and the shore are about as wide as they are long, and are no channel) - stretches
 *     NATURAL_JOIN_M apart read as one, and a marked reach it runs straight on from as part of its length;
 *   - and NOTHING ELSE SAYING WHERE THE CHANNEL IS. Not where the chart's lane rides her, nor in a reach her marks
 *     delimit; not where a buoyed channel (`ko.chans`: the gates of two buoy lines) lies anywhere across the water
 *     between her banks, nor in a charted one (a Fairway, a Dredged Area) the chart's lane does not ride her in; and
 *     not in a river the Corps chart (keepouts.js AS_CHARTED_BANDS), which has a navigation channel its whole length,
 *     the water from it to the banks the shallows (A RIVER'S CHANNEL HAS EDGES, in buoyedReachLane).
 *   - A CHARTED CHANNEL THROUGH PART OF IT is the chart's lane's where her path is in or by it, and channel first has
 *     brought her into it where it is on her way (channelfirst.js). Where neither has, she keeps the natural channel's
 *     starboard side on past it - and never a charted channel's PORT half: where the natural line falls there, hers
 *     is three quarters of the way across the charted one (A CHARTED CHANNEL SHE IS NOT IN, in buoyedReachLane).
 * The lane itself is a reach's own: three quarters of the way across, only ever to starboard, the cone at every mark, a
 * rock passed and never an edge, the route that ships judged against the route without the lane - and a natural stretch
 * that fails that costs her no buoyed reach and no other natural stretch: channelLaneRoute lays the lane again without
 * the stretch at fault (the nearest to what the judge found, within NATURAL_FAULT_M; NATURAL_DROP_ROUNDS times), and
 * without any natural one where that does not mend it.
 *   ⚠ BUT NOT ITS MARGINS (the review, 2026-12-03). A reach has its marks to say where the channel is, and the lane's
 * own margins - its standoff inside the bank, its floor off a rock, a channel buoy's pass distance - are margins
 * inside water those marks vouch for. Nothing vouches for a natural channel but the chart. So where the NATURAL lane
 * moves her (buoyedReachLane `natD`) each of them is the wider one:
 *   - NATURAL_BERTH_M off a rock (below), and off everything else on her starboard hand - the bank, and whatever is
 *     the bank to the lane: a pile, a pier, an islet charted as a point, a rock with a buoy beside it (NO NEARER
 *     ANYTHING ON HER STARBOARD HAND THAN THAT CHANNEL'S BERTH);
 *   - an offshore mark's whole berth, as in open water (AN OFFSHORE MARK ITS WHOLE BERTH);
 *   - the line of a mark no reach vouches for - a mark whose hand was not read, or an offshore mark - held for
 *     MARK_NEIGHBOR_M either side of the mark, a mark's berth inside it (A MARK'S LINE HOLDS BEYOND THE MARK);
 *   - and a stretch of her marks' own too short to carry the marks' lane, which the natural lane carries her through
 *     at its own line, is the natural channel's in all of this (A SHORT REACH IN A NATURAL CHANNEL).
 * Between the marks of a reach long enough to be one the lane is the marks' own, as it was before natural channels
 * were read - FROM ABOUT 300 m INSIDE ITS END MARKS (the review, 2026-12-03; tests/natural_channel.js 3b, 3d). At a
 * reach's ends she comes to the marks' lane from the natural channel's line and not from her own route: 12.5 m to
 * starboard of the lane not asked at the first mark of a reach of beacons in a river 400 m wide, and nowhere between
 * the marks to port of it. And the berth of a rock in the natural water just outside a reach carries on into it: one
 * on the river's line 150 m short of the first mark is passed 50.1 m off (41.9 m not asked), and that pass and the
 * ease after it stand 58.4 m to port of the lane not asked just inside the mark - toward the marked channel's middle
 * and never past it - with the reach's own lane again by its second mark. Cut off at the reach's first mark, the pass
 * would take her nearer the rock.
 */
export const NATURAL_MAX_WIDTH_M = 500;
export const NATURAL_RATIO = 3;
/** (⚠ As things stand this floor never binds, and the SHORTEST natural channel is about 600 m. Water under about 150 m
 *  wide is the narrow-water lane's, so NATURAL_RATIO widths is about 460 m or more; and from there to 200 m wide a
 *  channel is read as one from about 600 m of length - 680 m at a 10 m buffer - and not from its three widths, 480 to
 *  600 m: her banks' typical distance is the middle one over a window of CHART_EDGE_WINDOW_M either way, and over a
 *  shorter channel most of that window is the open water past its ends. From about 210 m wide the three widths govern
 *  (within 3 m of them from 230 m: ITS LENGTH IS THE CHART'S TOO). Measured 2026-12-03 between two islands, at buffers
 *  of 3, 5 and 10 m; a shorter one is not laned - her own route, as before natural channels were read.) */
export const NATURAL_MIN_M = 300;
export const NATURAL_JOIN_M = 200;
/** How closely a natural channel's two banks are read where its length is near the limit (meters; buoyedReachLane, ITS
 *  LENGTH IS THE CHART'S TOO): a tolerance on the chart's own outline, with no vessel's buffer or standoff in it - so the
 *  same water is the same channel to every vessel. */
export const NATURAL_END_M = 0.5;
export const NATURAL_FAULT_M = 1000;
export const NATURAL_DROP_ROUNDS = 3;
/**
 * ⚠ A ROCK IN A NATURAL CHANNEL IS GIVEN A WIDE BERTH (2026-12-03). Between her marks the lane passes a ROCK (below: a
 * charted rock, wreck or obstruction, a small shoal patch or islet) at the lane's own floor, its `rockModel`'s: the
 * marks vouch for the water between them. Nothing vouches for a natural channel but the chart's depths, and a charted
 * danger is where those are least to be trusted ("There should be an awareness that although the ENC is an excellent
 * source of data it can be inaccurate in some instances" - Andy, 2026-10-12, of the shallow spot the margin layer
 * exists for). So abeam of a natural channel a rock's floor is this berth, where the lane's own is less: deep water
 * first's berth off the same dangers (keepouts.js DEEP_BERTH_M; the two are asserted equal in
 * tests/natural_channel.js), which the lane pass keeps already wherever that margin is armed - this is the same
 * berth where it is RELEASED, a harbor's end or a stretch with no deeper way.
 *   Replayed off Honolulu before it (21.318 N 157.894 W: the last kilometer of a plan, the margin released at her
 * destination), the natural lane up a trough beside a charted fairway passed two charted obstructions and a wreck
 * 22.0, 27.9 and 22.4 m off, where her own route passed them 85.2, 96.9 and 48.8 m off; and in a river 400 m wide a
 * rock on the three-quarter line was passed 8.7 m off at a 3 m buffer, between the rock and the bank.
 *   ⚠ AND ON THE SIDE HER LINE PASSES IT, NOT WHICHEVER IS THE SMALLER MOVE. Between marks the lane takes the smaller
 * move, at its floor either side; here that put her between a rock on the three-quarter line and the bank, 105 m of
 * water, with 295 m of river on its other side. In a natural channel:
 *   - a rock ON the line (the line no further to starboard of it than the lane's own floor), or to starboard of the
 *     line, is passed on HER OWN PATH'S side - the line comes toward her path, toward the middle of the channel - and
 *     she is never brought nearer it than her own path passes it: a rock her route passes inside the berth is passed
 *     as her route passes it;
 *   - a rock the line already leaves to port, by that floor or more, is left to port: the pass is widened to the berth
 *     on that side - she keeps her side of the channel past a rock in its middle - but only where the berth then holds
 *     BOTH ways, off the rock and off the bank beyond it; where it does not, on her own path's side as above. And this
 *     is asked however near her own path passes the rock on its other side: beyond it she is not on her path's side of
 *     it at all (in a river 300 m wide the narrow-water lane had laid her path 43 m from a rock in its middle, and
 *     the line passed it 47 m off on the other hand unasked);
 *   - a rock the line already clears by the berth, on either side, moves nothing, as ever.
 *   ⚠ AND NOT ONLY A ROCK (the review, 2026-12-03): the bank has this berth too, and all that is the bank to the lane
 * - A NATURAL CHANNEL, above: BUT NOT ITS MARGINS.
 */
export const NATURAL_BERTH_M = 50;
/**
 * How much further off than that berth the natural lane lays its own line, meters (the second review, 2026-12-03).
 * The berth is the ROUTE's, and two things stand between the line and the route that ships. A bank ray reads its edge
 * to half its own step, either way - so half a step comes off as well, where the berth is laid - and the smoothing
 * that follows rounds the foot of an ease a little way back toward what a limit is for, past the flat the limit is
 * held over. Laid at the berth itself, the line rode a river's bank 48.7 m off it in a river 160 m wide, and a pile
 * the line passed 50 m off was passed 46.0 m off by the route - where her route without the lane passes it 55.0.
 * (And the route is asked: channelLaneRoute, ITS BERTH - OF THE ROUTE THAT SHIPS.)
 */
export const NATURAL_BERTH_EASE_M = 3;
/** (how far round a sample of a bank ray the banks' clearance is asked, meters: buoyedReachLane `skipOf` - the further,
 *  the more of an open ray one question clears, and the more of the chart that question reads) */
const RAY_LOOK_M = 150;
/** (how finely the water between her banks is asked for a charted or buoyed channel, meters: half the narrowest
 *  dredged cut on the charts replayed) */
const NATURAL_ACROSS_STEP_M = 10;

/**
 * A ROCK: a keep-out no bigger than this across - a charted rock, wreck or obstruction, a small shoal
 * patch or islet, or a cluster of them - standing at least twice the lane's floor off everything else.
 * It is a shallow point on the sea bottom to be passed, on either side, and not an edge of the
 * channel (Andy, 2026-10-05: "do not use a rock as an assumed buoy for path planning purposes.
 * treat it as land that may be avoided to either side" - "a shallow point to be avoided").
 */
export const ROCK_MAX_M = 150;

/** ... unless a lateral mark stands within this of it: then it is the edge of the channel the mark marks. */
export const ROCK_MARKED_M = 50;

/** The chart classes a rock may be (with a natural kind): a rock awash or under water, a wreck, an obstruction, an
 *  islet and its coastline, a shoal patch. Every other class charted as 'a charted hazard' - a pile, a dolphin, a
 *  bridge pylon, a hulk, a shore construction, a cardinal, isolated-danger, safe-water or special-purpose buoy or
 *  beacon - is built, or marks a danger, and is the bank (review, 2026-10-05: piles and dolphins charted as points
 *  were passed on their shore side, a west cardinal on its east). A keep-out with no class (a synthetic world) is
 *  judged by its kind alone. */
export const ROCK_CLASSES = new Set(['Underwater_Awash_Rock_point', 'Obstruction_point', 'Obstruction_area',
  'Obstruction_line', 'Wreck_point', 'Wreck_area', 'Land_Area', 'Coastline_line', 'Depth_Area',
  // An islet charted as a point or a line (a keep-out since 2026-10-12) is an islet, which this list was always for.
  'Land_Area_point', 'Land_Area_line']);

/** How many times the lane is laid again round its rocks before what is left is the backstop's to judge. (A run of
 *  seven rocks, each near pass laying the line onto the next and the smoothing's widenings on top, took more than 8.) */
export const ROCK_ROUNDS = 12;

/** A turn over MARK_JOIN_MAX_DEG on the route with the reach lane is the LANE'S unless the route without it turns as
 *  sharply (within 5 degrees) within this many meters of it. */
export const NEW_TURN_NEAR_M = 30;

/** Does route B (EN points) turn more than MARK_JOIN_MAX_DEG anywhere route A does not turn as sharply (within 5
 *  degrees) within NEW_TURN_NEAR_M? - the reach lane's own turns, judged where they are (channelLaneRoute's `finish`). */
export function newLaneTurn(A, B) {
  return !!newLaneTurnAt(A, B);
}
/** ... and WHERE: the first such vertex of B, or null (channelLaneRoute: the natural stretch at fault). */
export function newLaneTurnAt(A, B, skip = []) {
  const turnsOf = (t) => {
    const o = [];
    for (let i = 1; i < t.length - 1; i++) {
      const a1 = Math.atan2(t[i].e - t[i - 1].e, t[i].n - t[i - 1].n), a2 = Math.atan2(t[i + 1].e - t[i].e, t[i + 1].n - t[i].n);
      o.push({ p: t[i], d: Math.abs((((a2 - a1) * 180 / Math.PI + 540) % 360) - 180) });
    }
    return o;
  };
  const tA = turnsOf(A);
  const q = turnsOf(B).find((q) => q.d > MARK_JOIN_MAX_DEG + 0.5
    && !tA.some((r) => r.d >= q.d - 5 && Math.hypot(r.p.e - q.p.e, r.p.n - q.p.n) <= NEW_TURN_NEAR_M)
    && !skip.some((s) => Math.hypot(s.e - q.p.e, s.n - q.p.n) <= s.r));
  return q ? q.p : null;
}

/** Two marks of one hand give the channel's edge between them where the water's course from
 *  the one to the other turns no more than this (10 degrees); round a bend the edge is the
 *  bank. (At 20, the 21 degree bend at Henderson Point read as straight on one sampling of
 *  her route and as a bend on the next.) */
export const REACH_STRAIGHT_COS = Math.cos(10 * Math.PI / 180);

/** ... and one mark's own edge runs on along the water's course, as far as the next mark,
 *  while that course turns no more than this (20 degrees). */
export const REACH_RUN_COS = Math.cos(20 * Math.PI / 180);

/**
 * A charted restricted area no bigger than this is LOCAL - a facility's waterfront, a
 * security zone, a barrier - and a lane is not laid into one her routed path stays out of.
 *
 * ⚠ A POLICY NUMBER, SAID OUT LOUD. The same chart layer holds regulations that cover a whole
 * waterway and bar nobody from it: the Piscataqua's no-discharge zone (40 CFR 140) is one
 * polygon of 18 km2 whose edge runs down the middle of the river, and read as a limit it
 * would hold every lane to one half of it. They are told apart by size: the shipyard's restricted area is 0.16 km2,
 * its security barriers 0.04.
 * ⚠ THIS SAID "THE SERVICE PUBLISHES NO ATTRIBUTE THAT TELLS THE TWO APART", AND IT DOES (corrected 2026-10-12): no
 * RESTRN, and CATREA blank on both - but INFORM reads "40 CFR 140" on the no-discharge zone and "33 CFR 334.50" on the
 * shipyard's area. The claim was measured through the server's own filter, which kept neither INFORM nor CATREA until
 * today (asv_console.py ENC_KEEP_PROPS). The size rule stands; INFORM now reaches the page should a rule want it.
 */
export const RESTRICTED_LOCAL_M2 = 1e6;

/**
 * THE SAME RULE WHERE SINGLE MARKS BUOY A CHANNEL THE CHART DOES NOT DRAW (Andy, 2026-10-04,
 * of the Piscataqua between Henderson Point and Badgers Island: "through this section along
 * Seavey Island, the ASV moves to the far side of the channel both outbound and inbound").
 *
 * `markPassRoute` leaves each mark on its proper hand, and that is all it does: a buoy kept
 * to starboard is passed close, but a mark kept to PORT is only given a berth, and a beacon
 * on the starboard hand is never brought close. Where a reach's starboard-hand marks are
 * beacons on the shore - Henderson Point Light 10, Seavey Island Daybeacons 12A and 12B -
 * nothing put her on the starboard side of the water those marks buoy: bound up the river she
 * rounded the green buoys 11 and 13 thirty meters off, on the PORT edge of the channel, and
 * bound down it she cut the inside of the bend at Henderson Point, on her port hand again.
 * No fairway is charted there, no two of its marks pair, and the river is too wide for the
 * banks' lane.
 *
 * A BUOYED REACH is the stretch of her route between two marks no more than MARK_NEIGHBOR_M
 * apart along it, the hand of at least one of them read by `markPassRoute` (the other may be
 * one the chart's lane or the pair lane rides). The marks are what make it a channel; its
 * EDGES, each side of her, are the nearest of
 *   - the BANK: the keep-outs at her margin, STANDOFF in, as far as REACH_EDGE_M - side water
 *     read across, as the chart's lane reads an opening;
 *   - a LOCAL charted restricted area (RESTRICTED_LOCAL_M2), wherever she is outside it:
 *     the Naval Shipyard's along Seavey Island (33 CFR 334.50) lies on the starboard hand of
 *     every vessel bound up the river, and three quarters of the way across the WATER there
 *     is inside it (where she is inside one, she is moved only toward its nearer edge); and
 *   - that hand's MARKS: the line from one to the next where the water runs straight between
 *     them, and in the stretch either side of a mark the line through it along the water's
 *     course (MARK_PASS_M inside a buoy kept to starboard; a beacon's berth inside a beacon).
 * In a reach a Corps river buoy delimits, only the last: the bank is no edge of a river's channel (review 2026-11-23).
 * And where deep water first has armed the river's margin (`ko.deep`: its water outside the channel - keepouts.js
 * riverChannelArea), the CHANNEL'S OWN EDGE as well, either side of her, with or without a buoy's line (2026-11-23).
 * She rides three quarters of the way across (LANE_FRAC), eased no steeper than LANE_SLEW,
 * over a stretch of cross-sections at least REACH_MIN_M long - a channel has length, and an
 * obstruction in water that is no channel is something to stay off, not its edge.
 *
 * ⚠ ONLY EVER TO STARBOARD. Where she already stands to starboard of that line - a buoy
 * passed close, a path the search laid along the starboard bank - she is left there: "as
 * near to the outer limit ... on her starboard side as is safe and practicable" is not a
 * line to be brought BACK to.
 *
 * ⚠ AND NEVER ACROSS A MARK. A sample from which a starboard-hand mark's line lies to PORT,
 * or a port-hand mark to starboard, is on the wrong side of it, which is `markPassRoute`'s to
 * say and not this lane's to mend; the lane is capped at every lateral mark on her starboard
 * hand, its hand read or not (THE CONE, below); and the route that SHIPS is asked what
 * `markPassRoute` asks of every pass - no mark on its wrong hand that the route without this
 * lane has right - and where it fails the lane is not kept (channelLaneRoute's `finish`, and
 * again where the planner re-gates at the standoff, passage.js keepStandoff).
 *
 * Runs AFTER the chart's own lane, on the path that lane left, and in the water it rides
 * moves her no further than that lane's own line (`opts.owns`): the chart still comes first.
 *
 * @param {object} opts
 * @param {Array}  opts.marks       `markPassRoute`'s own list (each mark, its hand or why not)
 * @param {function} [opts.owns]    (EN point) -> in water the chart's lane rides, how far short of
 *                                  its own line that lane left her there (meters); else null
 * @param {number} [opts.standoffM] the guard's standoff in this set
 * @param {boolean} [opts.natural]  true: natural channels are reaches too (A NATURAL CHANNEL, above)
 * @param {Array} [opts.noNatural]  EN points, in turn: the natural stretch nearest each (within NATURAL_FAULT_M,
 *                                  of those still laid) is not laid
 * @param {Array} [opts.noReach]    EN points, in turn: the stretch of the lane - marked or natural - nearest each
 *                                  (within REACH_FAULT_M, of those still laid) is not laid (ONE STRETCH AT FAULT)
 * @returns {{path:Array, used:boolean, natural?:boolean, marked?:boolean, dropped?:number, cut?:number}} `natural`: a
 *   natural channel moved her; `marked`: a reach her marks delimit, or a river's channel, did; `dropped`: the natural
 *   stretches `opts.noNatural` left out; `cut`: the stretches `opts.noReach` left out
 */
export function buoyedReachLane(pathLL, frame, ko, buf, opts = {}) {
  const nil = { path: pathLL, used: false };
  const gov = opts.marks || [];
  // (a river's margin where deep water first armed it - its water outside the channel: A RIVER'S CHANNEL HAS EDGES, below)
  const chanOut = ko && ko.deep ? { polys: (ko.deep.polys || []).filter((q) => q.river), lines: [], points: [] } : null;
  const chanOn = !!chanOut && chanOut.polys.length > 0;
  const natOn = opts.natural === true;                         // (A NATURAL CHANNEL, above)
  if (!pathLL || pathLL.length < 2 || !ko || !(gov.length || chanOn || natOn)) return nil;
  const en = pathLL.map((p) => frame.toEN(p));
  const STEP = Math.max(25, buf * 7), MS = Math.max(2, buf / 2), STANDOFF = Math.max(buf + 2, 6);
  // ⚠ THE SAMPLES ARE ANCHORED AT THE REACH'S OWN MARKS (2026-10-10, resampleAnchoredEN): where each mark stands
  // along her path, the grid starts again, so a sample's place depends on the path from the mark before it and not on
  // how long her route is upstream. A mark anchors only REACH_ANCHOR_GAP steps or more past the mark before it (or her
  // start) and short of her end - so whether one does is decided by the marks' own spacing, never by where her route
  // begins, and the samples between two anchors stay within a twelfth of STEP apart.
  const enCum = cumEN(en), enTotal = enCum[enCum.length - 1];
  const markS = gov.map((k) => projectEN(en, enCum, k.m)).filter((q) => !q.beyond).map((q) => q.s).sort((a, b) => a - b);
  const anchors = markS.filter((s, i) => s - (i ? markS[i - 1] : 0) >= REACH_ANCHOR_GAP * STEP
                                         && enTotal - s >= REACH_ANCHOR_GAP * STEP);
  const rs = resampleAnchoredEN(en, STEP, anchors);
  if (!rs || !(rs.total > 3 * STEP)) return nil;
  const samp = rs.pts, N = samp.length;
  if (N < 4) return nil;
  const cum = cumEN(samp), st = rs.st;
  const { SB, TAN } = tangentsEN(samp, Math.max(1, Math.round(CHART_TAN_M / STEP)));
  const at = (i, x) => ({ e: samp[i].e + SB[i][0] * x, n: samp[i].n + SB[i][1] * x });
  const D = MARK_PASS_M(buf, opts.standoffM), clr = Math.max(buf, opts.standoffM || 0);
  // (a beacon on her starboard hand is given the berth of a mark left to port, as markPassRoute gives it none)
  const BEACON = Math.max(D, MARK_PORT_BERTH * MARK_PASS_M(buf, 0));
  const g = LANE_SLEW * STEP;
  // The water the chart's lane rides, and how far short of its own line that lane left her
  // there (`slack`, meters to starboard; -1 where the water is not the chart's).
  const slack = new Float64Array(N).fill(-1);
  if (opts.owns) for (let i = 0; i < N; i++) { const v = opts.owns(samp[i]); if (v != null) slack[i] = Math.max(0, v); }
  const owned = (i) => slack[i] >= 0;

  // ── WHICH WATER: the marks against THIS path (the passes have moved it since they were read),
  // and the stretches of it between them.
  const notHers = /goes on without her|joins its channel beyond/;
  const ms = gov.map((k) => ({ k, ...projectEN(samp, cum, k.m) })).filter((q) => !q.beyond).sort((a, b) => a.s - b.s);
  // (an OFFSHORE mark makes no reach, 2026-10-12: it guides her off its danger, not down a channel - markPassRoute. Nor
  // does the cone below need to know one: an offshore mark has no channel within MARK_NEIGHBOR_M of it along her route,
  // so it never stands in a reach, which runs between two marks that near.)
  const known = (q) => q.k.keepStbd !== undefined && !q.k.offshore && !q.k.safeWater
    && !(q.k.skip && (notHers.test(q.k.skip) || q.k.skip === 'ridden as a pair'));
  const delim = ms.filter((q) => known(q) || /charted channel|ridden as a pair/.test(q.k.skip || ''));
  const spans = [];
  for (let i = 1; i < delim.length; i++) {
    const a = delim[i - 1], c = delim[i];
    if ((known(a) || known(c)) && c.s - a.s <= MARK_NEIGHBOR_M && c.s - a.s > 1) spans.push([a.s, c.s, !!(a.k.m.river || c.k.m.river)]);
  }
  if (!spans.length && !chanOn && !natOn) return nil;
  const inReach = (i) => spans.some(([a, c]) => cum[i] >= a && cum[i] <= c);
  const riverAt = (i) => spans.some(([a, c, r]) => r && cum[i] >= a && cum[i] <= c);   // (a reach a river buoy delimits)
  const iAt = (s) => { let i = 0; while (i < N - 1 && cum[i + 1] <= s) i++; return i; };

  // ── THE BANKS either side of each sample of a reach the chart's lane does not ride.
  // INVARIANT 1, as in every lane: a mark is not a wall.
  const koAll = {
    polys: ko.polys || [], lines: ko.lines || [],
    points: (ko.points || []).filter((p) => !markNotWall(p)),
  };
  // ⚠ A ROCK IS A SHALLOW POINT ON THE SEA BOTTOM, NOT AN EDGE OF THE CHANNEL (Andy, 2026-10-05: "hold
  // the lane and pass the rock wide. do not use a rock as an assumed buoy for path planning purposes.
  // treat it as land that may be avoided to either side" - "a shallow point to be avoided"). Read as a
  // bank, a charted rock 130 m off her path in a 500 m buoyed river pulled the lane in from 276 m to
  // 112 m, to pass it 18 m off on the side her path had passed it, where holding the lane passes it
  // 146 m off. A ROCK is a keep-out no bigger than ROCK_MAX_M across - a charted rock, wreck or
  // obstruction, a small shoal patch or islet, or a cluster of them - with water all round it: at
  // least twice its floor off everything else - measured from its OUTLINE (a circle round its bounding box
  // read a 100 m shoal with 40 m of water to the bank as the bank) - so she can pass it either side with
  // the floor both ways. A rock off a bank, a ledge of rocks longer than ROCK_MAX_M, and a hazard a lateral mark
  // stands beside (ROCK_MARKED_M: the mark says that is the channel's edge) are the bank. So is anything
  // built, however small - a pier, a float, a bridge support - and any kind of keep-out not named here
  // (`natural`, by kind and by chart class - ROCK_CLASSES: a pile, a dolphin, a pylon is charted as 'a
  // charted hazard' point just as a rock is): the chart serves no floats, so a pier head standing off on
  // its own may be joined to the shore by one that is not drawn, and the water behind it is a marina's (on
  // the Piscataqua, three charted piers 35-45 m across were read as rocks). The banks the lane reads
  // (`koWall`) leave the rocks out; the rocks are avoided once the line is laid.
  //   TWO MODELS, for Andy to try both (opts.rockModel; the page's "Channel rocks"): 'land' (the
  // default) gives a rock the lane's own clearance from a bank, clr + STANDOFF - "land that may be
  // avoided to either side"; 'bottom' gives it the planner's ordinary keep-clear, clr (the buffer, or the
  // guard's standoff in a set) and a march step, MS, as any spot of water shallower than the floor - "sea
  // bottom - a shallow point to be avoided".
  // (the keep-clear and a march step, MS: laid at the buffer itself, the smoothing and the gate
  // made a 31 degree jog of a 3 m step round a rock on the lane's line)
  const FLOOR = opts.rockModel === 'bottom' ? clr + MS : clr + STANDOFF;
  const rocks = [];
  {
    let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
    for (const q of samp) { e0 = Math.min(e0, q.e); e1 = Math.max(e1, q.e); n0 = Math.min(n0, q.n); n1 = Math.max(n1, q.n); }
    const M = REACH_EDGE_M + ROCK_MAX_M;
    const nearRoute = (c) => c.e > e0 - M && c.e < e1 + M && c.n > n0 - M && c.n < n1 + M;
    const items = [], big = { polys: [], lines: [], points: [] };
    const natural = (f) => {
      const k = f.kind || '';
      return (k === 'a charted hazard' || k === 'land' || k === 'the shoreline' || k.startsWith('water shallower than'))
        && (f.cls == null || ROCK_CLASSES.has(f.cls));
    };
    // (each keep-out as its OUTLINE: its vertices, and a point's own extent)
    const vertsOf = (f, kind) => (kind === 'polys' ? f.ring : kind === 'lines' ? f.pts : [{ e: f.e, n: f.n }]);
    const radOf = (f, kind) => (kind === 'points' ? f.r || 0 : 0);
    const bbOfF = (f, kind) => {
      if (kind !== 'points') return f.bb;
      const r = f.r || 0;
      return { x0: f.e - r, x1: f.e + r, y0: f.n - r, y1: f.n + r };
    };
    const oneOf = (f, kind) => ({ polys: kind === 'polys' ? [f] : [], lines: kind === 'lines' ? [f] : [], points: kind === 'points' ? [f] : [] });
    const one = (it) => oneOf(it.f, it.kind);
    const item = (f, kind) => {
      const bb = bbOfF(f, kind), w = bb.x1 - bb.x0, h = bb.y1 - bb.y0;
      return { f, kind, c: { e: (bb.x0 + bb.x1) / 2, n: (bb.y0 + bb.y1) / 2 }, R: Math.hypot(w, h) / 2, V: vertsOf(f, kind), r: radOf(f, kind), bb };
    };
    const sized = (f, kind) => {
      const it = item(f, kind), w = it.bb.x1 - it.bb.x0, h = it.bb.y1 - it.bb.y0;
      if (natural(f) && Math.max(w, h) <= ROCK_MAX_M && nearRoute(it.c)) items.push(it);
      else big[kind].push(f);
    };
    for (const q of koAll.points) {
      if (!nearRoute(q)) continue;
      if (natural(q)) items.push(item(q, 'points'));
      else big.points.push(q);
    }
    for (const P of koAll.polys) sized(P, 'polys');
    for (const L of koAll.lines) sized(L, 'lines');
    // ⚠ HOW FAR APART TWO KEEP-OUTS ARE, MEASURED OUTLINE TO OUTLINE (to `cap`): the nearest two points
    // of two outlines lie at a vertex of one of them. Measured from a circle round each bounding box, a
    // shoal 100 m across with 40 m of water to the bank had none (review, 2026-10-05), and a shoal 15 m
    // wide and 140 m long lying along her course was passed 59 m off as if it were 141 m wide.
    const bbDist = (a, b) => Math.hypot(Math.max(a.x0 - b.x1, b.x0 - a.x1, 0), Math.max(a.y0 - b.y1, b.y0 - a.y1, 0));
    const ptBB = (v, b) => Math.hypot(Math.max(b.x0 - v.e, 0, v.e - b.x1), Math.max(b.y0 - v.n, 0, v.n - b.y1));
    const gapTo = (it, f, kind, cap) => {
      const fb = bbOfF(f, kind);
      if (bbDist(it.bb, fb) >= cap) return cap;
      const fK = oneOf(f, kind), iK = one(it), fr = radOf(f, kind);
      let g = cap;
      for (const v of it.V) { if (ptBB(v, fb) - it.r < g) g = Math.min(g, clearanceM(v, fK, g + it.r) - it.r); }
      for (const v of vertsOf(f, kind)) { if (ptBB(v, it.bb) - fr < g) g = Math.min(g, clearanceM(v, iK, g + fr) - fr); }
      return Math.max(0, g);
    };
    // (a hazard a lateral mark stands beside is the channel's edge that mark marks, not a rock in it)
    const lat = uniqueMarks(ko.marks || []);
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (lat.some((m) => Math.hypot(m.e - it.c.e, m.n - it.c.n) - it.R <= ROCK_MARKED_M
          && clearanceM(m, one(it), ROCK_MARKED_M + 1) <= ROCK_MARKED_M)) { big[it.kind].push(it.f); items.splice(i, 1); }
    }
    // (clusters: items within twice the floor of each other can't be passed between with the floor both ways)
    const par = items.map((_, i) => i);
    const root = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i], c = items[j];
      if (gapTo(a, c.f, c.kind, 2 * FLOOR) < 2 * FLOOR) par[root(i)] = root(j);
    }
    const groups = new Map();
    items.forEach((it, i) => { const r = root(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(it); });
    const clearOfBig = (it) => {
      for (const kind of ['polys', 'lines', 'points']) for (const f of big[kind]) if (gapTo(it, f, kind, 2 * FLOOR) < 2 * FLOOR) return false;
      return true;
    };
    for (const g of groups.values()) {
      const gb = { x0: Math.min(...g.map((it) => it.bb.x0)), x1: Math.max(...g.map((it) => it.bb.x1)),
                   y0: Math.min(...g.map((it) => it.bb.y0)), y1: Math.max(...g.map((it) => it.bb.y1)) };
      const span = Math.max(gb.x1 - gb.x0, gb.y1 - gb.y0);
      const free = span <= ROCK_MAX_M && g.every(clearOfBig);
      if (free) {
        const K1 = { polys: [], lines: [], points: [] };
        for (const it of g) K1[it.kind].push(it.f);
        rocks.push({ members: g, ko: K1, c: { e: g.reduce((s, it) => s + it.c.e, 0) / g.length, n: g.reduce((s, it) => s + it.c.n, 0) / g.length } });
      } else for (const it of g) big[it.kind].push(it.f);
    }
  }
  const isRock = new Set(rocks.flatMap((rk) => rk.members.map((it) => it.f)));
  const koWall = {
    polys: koAll.polys.filter((q) => !isRock.has(q)), lines: koAll.lines.filter((q) => !isRock.has(q)),
    points: koAll.points.filter((q) => !isRock.has(q)),
  };
  // (and the hold past a stretch's end is not stopped by a rock either: the rocks are passed below)
  const koKeep = {
    polys: (ko.polys || []).filter((q) => !isRock.has(q)), lines: (ko.lines || []).filter((q) => !isRock.has(q)),
    points: (ko.points || []).filter((q) => !isRock.has(q)),
  };
  // The restricted areas that bound a lane: the LOCAL ones, from outside.
  //   ⚠ WHERE SHE IS, NOT WHETHER SHE EVER IS. An area her path runs through is no limit to
  // her there - it is advisory, and the route is the search's to make - and it is one wherever
  // she is outside it. Excused whole because ONE 25 m sample of her path stood inside it, an
  // area with a spur reaching 1 m past her path let the lane ride 1,460 m of route through the
  // rest of it, a hundred meters deep.
  const inRing = (p, c) => inBB(p, c.bb, 0) && pinp(p, c.ring);
  const limits = (ko.restricted || []).filter((c) => c.area <= RESTRICTED_LOCAL_M2);
  //   ⚠ AND INSIDE ONE, ONLY TOWARD ITS NEARER EDGE. Where she is in an area her own ray does
  // not meet it - and moving her to starboard takes her out of it where its nearer edge is on
  // that hand (bound down the river past Henderson Point the search clips the shipyard's area
  // with the rest of it to PORT, and the lane takes her clear of it), and further INTO it
  // where its nearer edge is to port: there she is not moved at all (`deeper`).
  const within = limits.map((c) => samp.map((p) => inRing(p, c)));   // [area][sample]: she is in it there
  const deeper = new Uint8Array(N);
  limits.forEach((c, k) => {
    const out = (i, sg) => {                                  // how far along that hand's ray she leaves it
      for (let d = MS; d <= REACH_EDGE_M; d += MS) if (!inRing({ e: samp[i].e + sg * SB[i][0] * d, n: samp[i].n + sg * SB[i][1] * d }, c)) return d;
      return Infinity;
    };
    for (let i = 0; i < N; i++) if (within[k][i] && out(i, 1) > out(i, -1) + MS) deeper[i] = 1;
  });
  // ⚠ A RIVER'S CHANNEL HAS EDGES (2026-11-23, Andy: "make the planner prefer the deep area, but keeping right is still a
  // valid action that should be considered as a priority"). Deep water first keeps her in a river's channel - the Corps
  // chart it only as their deepest depth area, and the water beside it is the margin layer's (keepouts.js
  // riverChannelArea) - but where in it was the search's: at Pine Bluff, armed, up to 7.5 km of a 10 km leg in its port
  // half, the buoys' line no edge of it (they stand 14-56 m outside the channel). From a sample in the channel
  // (`chanIn`, ... AND BOTH EDGES THE CHANNEL'S OWN, below; the RIVER's margin areas are `chanOut` - keepouts.js tags them
  // `river`: a coastal margin patch, a margin rock or sounding is avoided, never an edge), her bank either side is the
  // channel's edge, released or not - so a cross-section is three quarters of the way across the CHANNEL, not the river;
  // where both edges are its own (`chanEdge`) it bounds one with no buoy's line on her starboard hand, and the water is a
  // reach of its own, buoys or none - at Pine Bluff 7.5 km of one 10.2 km leg lay in no buoyed reach (its buoys up to
  // 3.3 km apart); a channel the Corps chart against one bank, deep to it, is a channel too.
  //   ⚠ ONLY FROM INSIDE IT. A sample in the margin water itself - where she starts or ends in it, or deep water first
  // released it - reads no channel edge, as before. Read there, a Go-To from a berth 120 m to starboard of the sailing
  // line, in the 0-2.74 m water, was laned out in it, turned hard into the channel, and the lane, vetoed for that turn
  // (`newLaneTurn`), was dropped for the whole 8 km.
  //   ⚠ AND BOTH EDGES THE CHANNEL'S OWN (the review before the merge, 2026-11-23). Read as the first river margin area
  // a ray meets, an edge was whatever lay beyond the channel: where the water to starboard of it was no margin area of
  // the river's - charted on no depth area, a NOAA band in an overlap square, a 9 ft area charted wider than the buoys -
  // the ray ran on to the bank, three quarters of the way across to it was the lane, and between two starboard-hand buoys
  // 1,520 m apart she was laned 76 m outside their line; with no buoys, out of the channel for 7.7 km. So:
  //   - where the layer holds the channel itself (`sayOnly`, `chanSay`), she is in it only INSIDE it, and leaving it is
  //     an edge: the ray stops where the water ahead is no longer the channel's (the bank across its own water, or a
  //     river margin area, an edge too);
  //   - where it does not (her floor 0.74 m or less, the channel no margin water), an edge is a river margin area only,
  //     never the bank;
  //   - a sample is the channel's cross-section (`chanEdge`) only where BOTH rays stopped at such an edge (`chanSide`);
  //   - and a mark that stands INSIDE the channel within MARK_NEIGHBOR_M of her outranks it: the chart's channel there
  //     is wider than the buoyed one, and the marks' own lines bound her, as before the channel had edges.
  const chanSay = chanOn && ko.margin && ko.margin.sayOnly && ko.margin.sayOnly.length
    ? { polys: ko.margin.sayOnly, lines: [], points: [] } : null;
  const inChan = (p) => (chanSay ? blocked(p, chanSay, 0) : !blocked(p, chanOut, 0));
  const markIn = chanOn ? gov.filter((k) => k.m && Number.isFinite(k.m.e) && k.keepStbd !== undefined && !k.offshore && !k.safeWater && inChan(k.m)).map((k) => k.m) : [];
  const chanIn = chanOn ? samp.map((p) => inChan(p) && !markIn.some((m) => Math.hypot(p.e - m.e, p.n - m.n) <= MARK_NEIGHBOR_M)) : null;
  const chanEdge = new Uint8Array(N), chanSide = [new Uint8Array(N), new Uint8Array(N)];   // [starboard, port]
  // ⚠ A RAY SKIPS THE WATER IT KNOWS IS CLEAR (`skipOf`; the review, 2026-12-03). Marched a step at a time a ray asks
  // `blocked` of every MS of its REACH_EDGE_M - 240 times at a 5 m buffer - and a natural channel asks two rays of
  // every sample with a bank within half a reach's width, whether a lane is laid there or not: 585,151 questions
  // for the 2,964 rays of a 20 nm Go-To into a harbor (169,267 for 798 with natural channels not asked), where
  // 10,777 of `blocked` and 9,615 of the banks' clearance now read the same rays to the same edges.
  //   The banks' clearance at a point (`clearanceM`) is clear water every way from it, so no point nearer than that
  // less `clr` can be blocked, and the samples of the ray that far on are not asked. Every other is asked as it was,
  // in the same order - `blocked` still decides each - so the edge a ray reads is the edge it read.
  //   (Not in a river's channel, `inC`, whose edge is not the banks' alone, nor where a restricted area's limit is
  // asked beside them, `lim`: those rays are marched whole.)
  const clear0 = new Float64Array(N).fill(-1);                 // (the banks' clearance at each sample, asked once)
  const clearAt = (i) => (clear0[i] >= 0 ? clear0[i] : (clear0[i] = clearanceM(samp[i], koWall, REACH_MAX_WIDTH_M / 2 + clr + 1)));
  const skipOf = (c) => (c > clr ? Math.floor((c - clr - 0.05) / MS) : 0);   // (how many samples on are clear for certain)
  const bank = (i, sg) => {
    const P = samp[i], u = [sg * SB[i][0], sg * SB[i][1]], lim = limits.filter((_, k) => !within[k][i]);
    const inC = !!(chanIn && chanIn[i]), side = chanSide[sg > 0 ? 0 : 1];
    const skip = !inC && !lim.length;
    let d = MS;
    if (skip) for (let k = skipOf(clearAt(i)); k > 0; k--) d += MS;
    for (; d <= REACH_EDGE_M; d += MS) {
      const p = { e: P.e + u[0] * d, n: P.n + u[1] * d };
      if (blocked(p, koWall, clr) || lim.some((c) => inRing(p, c))) { if (inC && chanSay) side[i] = 1; return d - MS / 2; }
      if (skip) { for (let k = skipOf(clearanceM(p, koWall, RAY_LOOK_M)); k > 0; k--) d += MS; continue; }
      // (the channel left `clr` ahead of her, and clear of every ring of it by half a meter: where another chart overlaps
      //  the river's, the console serves the river's areas cut to squares - asv_console.py, SQUARES - and a hairline gap
      //  at a cut reads as no edge; a guard, never met on a chart replayed)
      if (inC) {
        const c = edgeClr(p);
        if (blocked(p, chanOut, c) || (chanSay && !blocked({ e: p.e + u[0] * c, n: p.n + u[1] * c }, chanSay, 0.5))) { side[i] = 1; return d - MS / 2; }
      }
    }
    return Infinity;
  };
  //   ⚠ AND IN A SOFTENED REGION AT ITS OWN BUFFER (keepouts.js deepSoftAt, 2026-11-24): there the route was found with the
  // river's shallows at her buffer, not the standoff, and the channel's edges are read at it too. Read at the standoff -
  // the channel left 28.2 m ahead of her - a 2.5 kn set left the lane 3 m of a 76 m channel and she rode its middle,
  // going down the river 3 km of it to port of the line. (Released or not, as before: the release is not read here.)
  function edgeClr(p) {
    const a = ko.deep ? deepSoftAt(p, ko.deep.soft) : null;
    return a != null && a < clr ? a : clr;
  }
  // ⚠ ... AND WHAT STANDS BETWEEN TWO RAYS. A ray is one line every STEP along her route and
  // sees `clr` either side of itself: a pier 8 m wide, a corner of a local restricted area,
  // stands between two of them unseen. What crosses neither ray has every corner of it between
  // them, so each corner of a keep-out of the bank (not a rock: those are passed, below), each
  // charted line vertex and each corner of a local restricted area on her starboard hand is
  // read as well, at the samples either side of it (`obs`: its distance off her path).
  const obs = new Float64Array(N).fill(Infinity);
  {
    const C = REACH_EDGE_M, cell = (e, n) => (Math.floor(e / C) + 32768) * 65536 + Math.floor(n / C) + 32768;
    const cells = new Map();
    for (let i = 0; i < N; i++) { const k = cell(samp[i].e, samp[i].n); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
    let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
    for (const p of samp) { e0 = Math.min(e0, p.e); e1 = Math.max(e1, p.e); n0 = Math.min(n0, p.n); n1 = Math.max(n1, p.n); }
    const nearBB = (bb) => !bb || !(bb.x0 > e1 + C || bb.x1 < e0 - C || bb.y0 > n1 + C || bb.y1 < n0 - C);
    const see = (q, r, mine) => {
      let best = -1, bd = C * C;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const L = cells.get(cell(q.e + a * C, q.n + b * C));
        if (L) for (const i of L) { const d = (samp[i].e - q.e) ** 2 + (samp[i].n - q.n) ** 2; if (d < bd) { bd = d; best = i; } }
      }
      if (best < 0) return;
      let x = Infinity, j = -1;                                 // her nearest leg to it, and how far off
      for (let i = Math.max(1, best - 1); i <= Math.min(N - 1, best + 2); i++) {
        const A = samp[i - 1], B = samp[i], dx = B.e - A.e, dy = B.n - A.n, l2 = dx * dx + dy * dy;
        if (!(l2 > 0)) continue;
        const t0 = ((q.e - A.e) * dx + (q.n - A.n) * dy) / l2;
        if ((i === 1 && t0 < 0) || (i === N - 1 && t0 > 1)) continue;   // (beyond her route's own ends)
        const t = Math.max(0, Math.min(1, t0)), d = Math.hypot(q.e - A.e - t * dx, q.n - A.n - t * dy);
        if (d < Math.abs(x)) { x = dx * (q.n - A.n) - dy * (q.e - A.e) > 0 ? -d : d; j = i; }
      }
      if (j < 0 || !(x > 0) || x > C) return;                   // (to port of her, or out of the lane's reach)
      for (const i of [j - 1, j]) if (!(mine && mine[i])) obs[i] = Math.min(obs[i], Math.max(0, x - r));
    };
    for (const p of koWall.polys) if (nearBB(p.bb)) for (const v of p.ring) see(v, 0, null);
    for (const l of koWall.lines) if (nearBB(l.bb)) for (const v of l.pts) see(v, 0, null);
    for (const p of koWall.points) see(p, p.r || 0, null);
    limits.forEach((c, k) => { if (nearBB(c.bb)) for (const v of c.ring) see(v, 0, within[k]); });
  }
  // (her starboard bank, then: the ray's reading or the nearest thing between the rays - and
  // none at all where the lane would take her further into a restricted area she is in)
  const bankS = (i) => (deeper[i] ? 0 : Math.min(bank(i, 1), Math.max(0, obs[i] - clr)));
  // ── A NATURAL CHANNEL'S SAMPLES (`natAt`, where `opts.natural`): outside every reach, with something of the bank near
  // enough for the water to be one at all - within half REACH_MAX_WIDTH_M, so open water costs one clearance a sample
  // and no ray - and NOTHING ELSE SAYING WHERE THE CHANNEL IS: not a river the Corps chart (`riverSaid`: its margin
  // water and its channel, armed or not - asked of the whole cross-section, since at a floor the channel is no margin
  // water of, only the water beside it says so), no buoyed channel anywhere across the water between her banks, and
  // no charted channel she is IN (`saidAcross`: the chart's lane has ridden that or declined it, and it is not this
  // lane's to say otherwise).
  //   ⚠ A CHARTED CHANNEL SHE IS NOT IN DOES NOT END THE NATURAL ONE (2026-12-02; "A river may be treated as a natural
  // channel, but may also have a designated charted channel through a portion of it", Andy). Where her path is in or
  // by that channel the chart's lane rides it and its samples are never asked here (`owned`); where it is not -
  // channel first off, or refused - this lane stood down wherever charted water lay anywhere across the river, and
  // let her back to her own path for its length: laid on a river 400 m wide with a cut 100 m wide through 1.5 km of
  // it, her path 50 m to port of the cut, she was taken to the river's starboard side, back ACROSS the cut to her
  // path, and across it again beyond. She keeps the river's starboard side on past it - and NEVER A CHARTED CHANNEL'S
  // PORT HALF, where a vessel bound the other way keeps right: where the river's own line falls there, hers is three
  // quarters of the way across the charted one (`cutLine`).
  const natAt = new Uint8Array(N);
  const riverSaid = (() => {
    const L = natOn ? ko.margin || ko.deep : null;
    const polys = L ? [...(L.polys || []).filter((q) => q.river), ...(L.sayOnly || [])] : [];
    return polys.length ? { polys, lines: [], points: [] } : null;
  })();
  const chansSaid = natOn ? (ko.chans || []).filter((c) => !c.charted) : [];
  // (a track's corridor the same, 2026-12-04: the chart's lane - keepouts.js trackChans. NOT a route's lane: a two-way
  //  route 3 km wide about a river's mouth is no cut through it to keep three quarters across - the chart's lane rides
  //  a route where she is in one, by its own rules)
  const chansCut = natOn ? chartRings(ko, true, false) : [];
  const inCut = (q) => { for (const c of chansCut) if (inRing(q, c)) return true; return false; };
  const saidAcross = (i, s, p) => {
    if (chansCut.length && inCut(samp[i])) return true;
    if (!chansSaid.length && !riverSaid) return false;
    for (let x = -Math.min(p, REACH_EDGE_M); x <= Math.min(s, REACH_EDGE_M); x += NATURAL_ACROSS_STEP_M) {
      const q = at(i, x);
      for (const c of chansSaid) if (inRing(q, c)) return true;
      if (riverSaid && blocked(q, riverSaid, 0)) return true;
    }
    return false;
  };
  // (the charted channel's own cross-section about the point `t` of sample i's, walked out 5 m at a time and halved to
  //  under a meter each side: `t` where it is in no charted channel or in one's starboard half, else three quarters
  //  of the way across that one - no further than the water's own starboard edge `xR`, and never to port of `t`)
  const cutLine = (i, t, xR) => {
    if (!inCut(at(i, t))) return t;
    const edge = (sg) => {
      let a = t;
      for (let k = 0; k < 200 && inCut(at(i, a + sg * 5)); k++) a += sg * 5;
      let b = a + sg * 5;
      for (let k = 0; k < 3; k++) { const m = (a + b) / 2; if (inCut(at(i, m))) a = m; else b = m; }
      return a;
    };
    const cL = edge(-1), cR = edge(1);
    return t >= (cL + cR) / 2 ? t : Math.max(t, Math.min(xR, cL + (0.5 + LANE_FRAC / 2) * (cR - cL)));
  };
  const nearBank = (i) => clearAt(i) <= REACH_MAX_WIDTH_M / 2 + clr;
  const isCand = new Uint8Array(N);
  const bS = new Float64Array(N).fill(Infinity), bP = new Float64Array(N).fill(Infinity);
  for (let i = 1; i < N - 1; i++) {
    if (owned(i) || blocked(samp[i], ko, buf)) continue;
    const reachHere = inReach(i), nat = natOn && !reachHere && !(chanIn && chanIn[i]) && nearBank(i);
    if (!(reachHere || chanOn || nat)) continue;
    const s = bankS(i), p = bank(i, -1);
    if (chanIn && chanIn[i] && chanSide[0][i] && chanSide[1][i]) chanEdge[i] = 1;   // (both edges: A RIVER'S CHANNEL HAS EDGES)
    if (!reachHere && !chanEdge[i]) {              // (a river's channel is a reach: A RIVER'S CHANNEL HAS EDGES)
      if (!nat || saidAcross(i, s, p)) continue;
      natAt[i] = 1;                                // (... and so is a natural channel: A NATURAL CHANNEL)
    }
    isCand[i] = 1;
    bS[i] = s; bP[i] = p;
  }
  // ⚠ AN OPENING IS NOT THE CHANNEL'S EDGE, as in the chart's lane: where the WATER is wider
  // than it is along the window round it (CHART_EDGE_WINDOW_M either way) by more than the
  // greater of CHART_OPENING_M and CHART_OPENING_FRAC of that width - a basin, a back channel, the gap between two islands -
  // the excess is side water, and it is taken off the side that stands further off than it
  // does along the window. West of Seavey Island her starboard bank is the Back Channel's far
  // shore, 330 m off, for 150 m of her route: read as the channel's edge it took the lane
  // 200 m toward the shipyard's piers.
  //   ⚠ THE WATER'S WIDTH, NOT EITHER BANK'S DISTANCE. The banks are measured from HER, and
  // she is the search's: crossing a river on the chord of a bend, or swung 130 m round a buoy
  // in mid-water, one bank draws off as the other closes and the water is no wider. Judged a
  // side at a time, that was an "opening" on the outside of every bend she cut.
  const WIN = Math.max(2, Math.round(CHART_EDGE_WINDOW_M / STEP)), FAR = 2 * REACH_EDGE_M;
  const far = (v) => (Number.isFinite(v) ? v : FAR);
  // (A NATURAL CHANNEL COSTS HER NO BUOYED REACH, here too: a marked reach's window reads the reach's own samples and
  // never a natural channel's beside it, so its edges stand where they stood before natural channels were read at
  // all. Read together, the natural samples short of Portland's Diamond Island Pass moved the pass's typical banks
  // 20 m, its lane 14 m - and a lane the judge had refused for its turn shipped, with a 56 degree corner. A natural
  // sample reads them all: the water is the same water.)
  const typical = (f, i) => {
    const a = [], own = !natAt[i];
    for (let j = Math.max(1, i - WIN); j <= Math.min(N - 2, i + WIN); j++) if (isCand[j] && !(own && natAt[j])) a.push(f(j));
    return median(a);
  };
  // (`tS`, `tP`: each bank's own typical distance over the same window - Infinity where that side
  // is open water for most of it. They say whether the water is a channel at all, below.)
  const eS = new Float64Array(N).fill(Infinity), eP = new Float64Array(N).fill(Infinity);
  const tS = new Float64Array(N).fill(Infinity), tP = new Float64Array(N).fill(Infinity);
  for (let i = 1; i < N - 1; i++) {
    if (!isCand[i]) continue;
    let s = far(bS[i]), p = far(bP[i]);
    const mS = typical((j) => far(bS[j]), i), mP = typical((j) => far(bP[j]), i);
    const mW = typical((j) => far(bS[j]) + far(bP[j]), i), over = s + p - mW;
    if (over > Math.max(CHART_OPENING_M, CHART_OPENING_FRAC * mW)) {
      const dS = Math.max(0, s - mS), dP = Math.max(0, p - mP);
      if (dS + dP > 0) { s -= over * dS / (dS + dP); p -= over * dP / (dS + dP); }
    }
    eS[i] = s >= FAR ? Infinity : s; eP[i] = p >= FAR ? Infinity : p;
    tS[i] = mS >= FAR ? Infinity : mS; tP[i] = mP >= FAR ? Infinity : mP;
  }

  // ── THE WATER'S COURSE at each sample: the way the middle of the water between her banks
  // runs, over MARK_COURSE_LOOK_M either way; her own course where she has no two banks (a
  // buoyed channel across open water).
  //   ⚠ NOT HER COURSE WHERE THERE ARE BANKS TO READ. Her course is the search's - the shortest
  // way, which is what this lane is here to mend. Between two buoys on the outside of a bend
  // it is the straight line from the one pass to the other, and by that line "straight" the
  // bend is not there at all.
  //   (Read off a reach's own samples, never a natural channel's: the course is what the marks' lines are run along,
  // and those stand where they stood before natural channels were read - A NATURAL CHANNEL COSTS HER NO BUOYED REACH.)
  const LOOK = MARK_COURSE_LOOK_M, H = Math.max(1, Math.round(LOOK / STEP));
  const mid = samp.map((_, i) => (isCand[i] && !natAt[i] && Number.isFinite(eS[i]) && Number.isFinite(eP[i]) ? at(i, (eS[i] - eP[i]) / 2) : null));
  const W = TAN.map((t, i) => {
    let a = null, c = null;
    for (let j = i; j >= Math.max(0, i - H); j--) if (mid[j]) a = mid[j];
    for (let j = i; j <= Math.min(N - 1, i + H); j++) if (mid[j]) c = mid[j];
    const L = a && c ? Math.hypot(c.e - a.e, c.n - a.n) : 0;
    return L > STEP ? [(c.e - a.e) / L, (c.n - a.n) / L] : t;
  });
  const along = (i, j) => W[i][0] * W[j][0] + W[i][1] * W[j][1];

  // ── A HAND'S LINE OF MARKS at a sample of her route, as an offset from it (+ to starboard):
  // between two of its marks, the line from the one to the other; and in the stretch from one
  // mark of ANY hand to the next, the line through the mark at either end of it, run along
  // the water's course there. `fixed`: the nearer of the two is a beacon, which stands on
  // what it marks.
  //   ⚠ ONLY WHERE THE WATER RUNS STRAIGHT (REACH_STRAIGHT_COS between two marks of a hand,
  // REACH_RUN_COS for the one stretch beside a mark). Round a bend the line between two marks
  // is no edge of the channel: South Beacon Shoal Buoy 11 and Goat Island Ledge Buoy 9 stand
  // on the same side of the Piscataqua either side of Henderson Point, and the line between
  // them passes 40 m off the point, on the far side of the deep water from both. Read as the
  // channel's edge it left her no room to starboard of the search's own path there, bound
  // down the river, and bound up it a channel a hundred meters wide against the point.
  //   ⚠ AND A MARK'S OWN EDGE ONLY AS FAR AS THE NEXT MARK, OF EITHER HAND. Between two marks
  // the channel is the water between THEM: read only beside it, a red buoy in mid-water
  // (Eight-Foot Rock Buoy 2) left the far bank as the channel's edge until 150 m short of it,
  // and she swung 135 m toward that bank and back to pass it. Run on past the next mark, it
  // held her to the line of a buoy she had passed where the channel had turned away from it.
  const SL = ms.filter((q) => known(q) && q.k.keepStbd === true), PL = ms.filter((q) => known(q) && q.k.keepStbd === false);
  for (const q of ms) {
    // How far the water's course INTO each mark runs straight behind it, and OUT of it straight
    // on: read LOOK either side of the mark, not at it (her own run past a mark the channel
    // turns at is an arc, and its heading there is neither).
    const ib = iAt(Math.max(0, q.s - LOOK)), ia = iAt(Math.min(cum[N - 1], q.s + LOOK));
    const reachOf = (cos) => {
      let lo = ib, hi = ia;
      while (lo > 0 && q.s - cum[lo - 1] <= MARK_NEIGHBOR_M && along(lo - 1, ib) >= cos) lo--;
      while (hi < N - 1 && cum[hi + 1] - q.s <= MARK_NEIGHBOR_M && along(hi + 1, ia) >= cos) hi++;
      return [cum[lo], cum[hi]];
    };
    q.ib = ib; q.ia = ia;
    [q.lo, q.hi] = reachOf(REACH_RUN_COS);
    [q.slo, q.shi] = reachOf(REACH_STRAIGHT_COS);
  }
  //   ⚠ MEASURED IN THE PLANE, ACROSS THE SAMPLE'S OWN CROSS-SECTION: where the line from the
  // one mark to the other, or the line through a mark along the water's course, meets it. Read
  // as each mark's offset from her path at the mark's OWN station, a red beacon 120 m off her
  // path 500 m back was "120 m off" a sample her pass round a green buoy had since moved 90 m
  // toward it, and the lane was laid 14 m beyond the line of beacons.
  const meets = (i, A, r) => {                                // sample i's cross-section and the line A + t r
    const sb = SB[i], den = sb[0] * r[1] - sb[1] * r[0];
    if (Math.abs(den) < 1e-9) return null;
    const ax = A.e - samp[i].e, ay = A.n - samp[i].n;
    return { x: (ax * r[1] - ay * r[0]) / den, t: (ax * sb[1] - ay * sb[0]) / den };
  };
  const lineAt = (L, i) => {
    const s = cum[i];
    let a = null, c = null;
    for (const q of L) { if (q.s <= s) a = q; else { c = q; break; } }
    if (a && c && c.s - a.s <= MARK_NEIGHBOR_M && a.shi >= c.s - LOOK && c.slo <= a.s + LOOK) {
      const h = meets(i, a.k.m, [c.k.m.e - a.k.m.e, c.k.m.n - a.k.m.n]);
      if (h && h.t >= -0.1 && h.t <= 1.1) {
        // (`R`: the marks' watch circles where the passage's model drew them, read along the line between them)
        const u = Math.max(0, Math.min(1, h.t)), R = markCircleR(ko, a.k.m) * (1 - u) + markCircleR(ko, c.k.m) * u;
        return { x: h.x, fixed: !!(h.t <= 0.5 ? a : c).k.m.fixed, by: [a, c], R };
      }
    }
    let p = null, n = null;                                   // the stretch she is in: from mark p to mark n
    for (const q of ms) { if (q.s <= s) p = q; else { n = q; break; } }
    const by = (q) => !!q && L.includes(q) && s >= q.lo && s <= q.hi;
    const q = by(p) && by(n) ? (s - p.s <= n.s - s ? p : n) : by(p) ? p : by(n) ? n : null;
    if (!q) return null;
    const h = meets(i, q.k.m, W[s < q.s ? q.ib : q.ia]);       // (the water's course into it, or out of it)
    return h ? { x: h.x, fixed: !!q.k.m.fixed, by: [q], R: markCircleR(ko, q.k.m) } : null;
  };

  // ⚠ NO BANK STANDS BETWEEN HER PATH AND HER LANE: at any sample she is moved no further than
  // the water on her starboard hand there (`room`: the bank as the reach's own samples read
  // it - the ray, or what stands between two rays - STANDOFF in; a rock is not the bank, and
  // is passed either side below). A sample with a
  // cross-section has that in its own starboard edge; the others are the ones the lane is HELD
  // across - past a stretch's end while it eases off, or over a short stretch with no
  // cross-section between two that have one. Asked only whether the lane's POINT was clear,
  // it was laid 135 m to starboard of her path short of Hen Island Ledge Buoy 1 with a charted
  // islet 70 m off that path between the two: bound up the Piscataqua for Little Bay she was
  // taken round the far side of the islet, 27 m off it.
  const roomAt = new Float64Array(N).fill(-1);
  const room = (i) => {
    if (roomAt[i] < 0) roomAt[i] = Math.max(0, (isCand[i] ? bS[i] : bankS(i)) - STANDOFF);
    return roomAt[i];
  };

  // ── EACH SAMPLE'S CROSS-SECTION and the line three quarters of the way across it; `cap`, the
  // furthest to starboard she may stand there, and `capB`, the part of that a bank sets.
  const HOLD = Math.max(45, buf * 13), KH = Math.ceil(HOLD / STEP);
  const T = new Float64Array(N), have = new Uint8Array(N), cap = new Float64Array(N).fill(Infinity);
  const capB = new Float64Array(N).fill(Infinity), wAt = new Float64Array(N);
  // (each cross-section's port edge as it stands abeam of the sample, and its two edges as they TYPICALLY stand there)
  const xLat = new Float64Array(N), tLat = new Float64Array(N), tRat = new Float64Array(N);
  for (let i = 1; i < N - 1; i++) {
    if (!isCand[i]) continue;
    capB[i] = Math.max(0, eS[i] - STANDOFF);
    const S = lineAt(SL, i), Pm = lineAt(PL, i);
    // (a starboard-hand mark's line to PORT of her: she is on its wrong side, and that is not this lane's;
    // and the two lines crossed over are no channel)
    if (S && (S.x <= 0 || (Pm && Pm.x >= S.x))) continue;
    // ⚠ ... NOR IS A PORT-HAND MARK THAT STANDS TO STARBOARD OF HER, by the same rule: she is on
    // its wrong side, and the stretch its line governs is not this lane's to mend. Laned, the
    // channel's port edge was a line on her starboard hand through the mark itself, and she was
    // steered AT it: a green buoy 40 m to starboard of a route that began too near it to be
    // moved for was shipped 5.6 m off, close to starboard, with a turn to starboard round it.
    if (Pm && Pm.by.some((q) => q.x > 0)) continue;
    // ⚠ AND ON A RIVER, NO EDGE BUT HER STARBOARD-HAND BUOYS (review 2026-11-23, item 7). The Corps sets its buoys
    // outside the channel they mark, staggered, and charts the channel itself only as its deepest depth area: where no
    // buoy's line bounds her starboard hand her edge was the far bank, and three quarters of the way across to it is
    // the shallows. Replayed at Pine Bluff, the reach took her 55 to 133 m outside the 9 ft channel there. In a reach
    // a river buoy delimits, a sample with no starboard-hand line is no cross-section.
    // (... unless she is in the river's channel, which bounds it: A RIVER'S CHANNEL HAS EDGES, above)
    if (riverAt(i) && !S && !chanEdge[i]) continue;
    const xR = Math.min(eS[i] - STANDOFF, S ? S.x - (S.fixed ? BEACON : D) - S.R : Infinity);
    // (the port-hand marks' line to STARBOARD of her, the marks themselves to port: she is outside
    // the channel as their line runs on, to port of it)
    const xL = Pm && Pm.x > 0 ? Pm.x : -Math.min(eP[i] - STANDOFF, Pm ? -Pm.x : Infinity);
    if (!Number.isFinite(xR) || !Number.isFinite(xL)) continue;
    const w = xR - xL;
    if (!(w > 0) || w > REACH_MAX_WIDTH_M) continue;
    // ⚠ AND AN OBSTRUCTION IN WATER THAT IS NO CHANNEL IS NOT ONE'S EDGE - the mirror of the
    // opening rule. Whether the water is a channel is asked of its edges as they TYPICALLY
    // stand over the window (`tS`, `tP`), not as they stand abeam of this one sample: a rock
    // 300 m to starboard of her in a river a kilometer wide, an islet off an open shore, is
    // something to stay off (`capB`), and no cross-section of a channel.
    const tR = Math.min(tS[i] - STANDOFF, S ? S.x - (S.fixed ? BEACON : D) - S.R : Infinity);
    const tL = Pm && Pm.x > 0 ? Pm.x : -Math.min(tP[i] - STANDOFF, Pm ? -Pm.x : Infinity);
    // (a natural channel is narrower: no mark has said this water is one - NATURAL_MAX_WIDTH_M, of the typical width,
    //  which does not flicker from one sample to the next as the width abeam of her does)
    //   ⚠ AND A NATURAL CHANNEL'S WIDTH IS ITS BANKS' OWN (`wNat`; the review, 2026-12-03). A reach's width is the water
    // the lane may use: the rays stop `clr` short of each bank, and the lane's standoff comes off that. Asked of a
    // natural channel, that made its limit a number that moved with her: 524 m from bank to bank was a natural
    // channel at a 5 m buffer, 544 m at a standoff of 14.7 m and 560 m at one of 27.2 m. What is a channel is the
    // chart's to say, not her speed's or the set's: bank to bank, whatever she keeps off them. (Its length is asked
    // against the same width: NATURAL_RATIO, below.)
    const wNat = tS[i] + tP[i] + 2 * clr;
    if (!(natAt[i] ? wNat <= NATURAL_MAX_WIDTH_M : tR - tL <= REACH_MAX_WIDTH_M)) continue;
    T[i] = Math.max(0, Math.min(xR, w > 2 * STANDOFF ? xL + (0.5 + LANE_FRAC / 2) * w : (xL + xR) / 2));
    if (natAt[i] && chansCut.length) T[i] = cutLine(i, T[i], xR);   // (A CHARTED CHANNEL SHE IS NOT IN, above)
    cap[i] = Math.max(0, xR); have[i] = 1; wAt[i] = natAt[i] ? wNat : tR - tL; xLat[i] = xL; tLat[i] = tL; tRat[i] = tR;
  }
  // ⚠ AND A NATURAL CHANNEL IS LONG FOR ITS WIDTH (NATURAL_RATIO, NATURAL_MIN_M): with no mark to say the water is a
  // channel, its shape must - a cove 400 m wide she runs 700 m of, a basin, the water between an islet and the shore
  // have two banks and are none. Stretches NATURAL_JOIN_M apart are one (a side channel's mouth, a charted cut across
  // the water), and a marked reach it runs straight on from counts as its length: the same water, a mark further on.
  let dropped = 0;
  if (natOn) {
    const JN = Math.max(1, Math.round(NATURAL_JOIN_M / STEP));
    // ⚠ AND ITS LENGTH IS THE CHART'S TOO (the second review, 2026-12-03). Counted a sample at a time the length was
    // her route's: each sample a whole step - 25 m, or seven buffers - from wherever her route began, a sample up to
    // her clearance PAST the end of a bank still saw that bank (its ray meeting the keep-clear round the corner), and
    // the width it was asked against was read a ray's step at a time. A river 400 m wide and 1,180 m long was a natural
    // channel at a 3 m buffer and at a 27.2 m standoff and none at a 5 m buffer; one 1,150 m long, at a 10 m buffer in
    // a 27.2 m standoff only. So where the count alone does not settle the limit - it can be a step long, and two
    // steps and twice her clearance short, and its width a ray's step out - the stretch is MEASURED: each end the last
    // station of her route with a bank on both hands, the samples between at the stations they stand at (they are a
    // little under a step apart), and its width each sample's own from bank to bank - all off the chart's outline
    // itself (`bankM`: to NATURAL_END_M, no buffer or standoff in it).
    //   (An end where the banks only draw apart, where the stretch runs on into a reach of marks, or that a local
    // restricted area bounds is left as counted - `endOf` null.)
    // (how far the bank stands from P on the hand `sg`; Infinity where none does within the lane's reach)
    const bankM = (P, sb, sg) => {
      for (let d = 0; d <= REACH_EDGE_M;) {
        const c = clearanceM({ e: P.e + sg * sb[0] * d, n: P.n + sg * sb[1] * d }, koWall, RAY_LOOK_M);
        if (c < NATURAL_END_M) return d + c;
        d += c;                                               // (clear water every way for `c`: the ray goes on by it)
      }
      return Infinity;
    };
    const twoBanks = (P, sb) => Number.isFinite(bankM(P, sb, 1)) && Number.isFinite(bankM(P, sb, -1));
    const WN = Math.ceil(clr / STEP) + 1;                    // (how many samples past a bank's end can have seen it)
    // (the station where the two banks end beyond counted sample k, going `sg` along her route)
    const endOf = (k, sg) => {
      let at = k, w = 0;
      while (!twoBanks(samp[at], SB[at])) { at -= sg; if (++w > WN || at < 1 || at > N - 2) return null; }
      const o = at + sg;
      if (o < 0 || o > N - 1 || twoBanks(samp[o], SB[o])) return null;
      let lo = 0, hi = 1;
      for (let it = 0; it < 12 && (hi - lo) * Math.abs(cum[o] - cum[at]) > NATURAL_END_M; it++) {
        const m = (lo + hi) / 2;
        const P = { e: samp[at].e + (samp[o].e - samp[at].e) * m, n: samp[at].n + (samp[o].n - samp[at].n) * m };
        if (twoBanks(P, SB[m < 0.5 ? at : o])) lo = m; else hi = m;
      }
      return cum[at] + sg * ((lo + hi) / 2) * Math.abs(cum[o] - cum[at]);
    };
    for (let i = 0; i < N; i++) {
      if (!(have[i] && natAt[i])) continue;
      let last = i;
      for (let j = i + 1; j < N && j - last <= JN; j++) if (have[j] && natAt[j]) last = j;
      const ws = [];
      for (let k = i; k <= last; k++) if (have[k] && natAt[k]) ws.push(wAt[k]);
      let a = i, b = last;
      while (a > 0 && have[a - 1] && !natAt[a - 1]) a--;
      while (b < N - 1 && have[b + 1] && !natAt[b + 1]) b++;
      // (ITS LENGTH IS THE WATER WITH TWO BANKS SEEN, not the stretch the opening rule carries those banks across: past
      // the ends of a basin 400 m wide and 900 m long both rays find nothing, the typical bank stands in for each, and
      // counted, that open water made the basin long enough to be a channel)
      const counts = (k) => k >= a && k <= b && have[k] && (!natAt[k] || (Number.isFinite(bS[k]) && Number.isFinite(bP[k])));
      let seen = 0, kA = -1, kB = -1;                        // (... and the first and last natural samples counted)
      for (let k = a; k <= b; k++) if (counts(k)) { seen++; if (natAt[k]) { if (kA < 0) kA = k; kB = k; } }
      let need = Math.max(NATURAL_MIN_M, NATURAL_RATIO * median(ws)), len = seen * STEP;
      const slop = NATURAL_RATIO * MS;                       // (what a width read a ray's step at a time can be out by)
      if (kA >= 0 && len + STEP + slop >= need && len - (2 * WN + 1) * STEP - slop < need) {
        const wf = [];
        for (let k = kA; k <= kB; k++) {
          if (!(have[k] && natAt[k])) continue;
          const w = bankM(samp[k], SB[k], 1) + bankM(samp[k], SB[k], -1);
          if (Number.isFinite(w)) wf.push(w);
        }
        if (wf.length) need = Math.max(NATURAL_MIN_M, NATURAL_RATIO * median(wf));
        // (each counted sample's own part of her route: half way to the sample either side of it)
        const from = (k) => (cum[Math.max(0, k - 1)] + cum[k]) / 2, to = (k) => (cum[k] + cum[Math.min(N - 1, k + 1)]) / 2;
        len = 0;
        for (let k = a; k <= b; k++) if (counts(k)) len += to(k) - from(k);
        const xA = counts(kA - 1) ? null : endOf(kA, -1), xB = counts(kB + 1) ? null : endOf(kB, 1);
        if (xA != null) len += from(kA) - xA;
        if (xB != null) len += xB - to(kB);
      }
      if (len < need)
        for (let k = i; k <= last; k++) if (natAt[k]) { natAt[k] = 0; have[k] = 0; T[k] = 0; }
      i = last;
    }
    //   ⚠ AND A STRETCH THE JUDGE FOUND AT FAULT IS LEFT OUT ALONE (`opts.noNatural`: where the route that shipped
    // with the lane was the worse for it - channelLaneRoute). The lane is judged whole, and one stretch at fault used
    // to cost her every natural channel on the route. For each fault in turn, the stretch still laid that stands
    // NEAREST it, within NATURAL_FAULT_M, is not laid (`dropped`: how many were not).
    //   (Nearest, not "the one it is in": the fault is where the smoothing, the gate or a joint with the next reach
    // made it - a 46 degree corner at a bend in a pass between two islands, 480 m on from the natural stretch across
    // the sound that led her into the pass on a different line.)
    const faults = opts.noNatural || [];
    if (faults.length) {
      const groups = [];
      for (let i = 0; i < N; i++) {
        if (!(have[i] && natAt[i])) continue;
        let last = i;
        for (let j = i + 1; j < N && j - last <= JN; j++) if (have[j] && natAt[j]) last = j;
        groups.push([i, last]); i = last;
      }
      const gone = new Set();
      for (const f of faults) {
        let best = -1, bd = NATURAL_FAULT_M;
        groups.forEach(([a, b], g) => {
          if (gone.has(g)) return;
          for (let k = a; k <= b; k++) if (have[k] && natAt[k]) { const d = Math.hypot(samp[k].e - f.e, samp[k].n - f.n); if (d <= bd) { bd = d; best = g; } }
        });
        if (best >= 0) gone.add(best);
      }
      for (const g of gone) { const [a, b] = groups[g]; for (let k = a; k <= b; k++) if (natAt[k]) { natAt[k] = 0; have[k] = 0; T[k] = 0; } }
      dropped = gone.size;
    }
  }
  // ⚠ A CHANNEL HAS LENGTH. Whether there are two edges is asked a sample at a time, and one
  // sample can answer yes where there is no channel: a rock abeam of her in a river a
  // kilometer wide gave ONE sample a cross-section and 575 m of her route was swung 90 m
  // toward the rock; two green buoys 40 m apart moved 2.5 km of it 430 m across a river and
  // back. A stretch of cross-sections (no gap in it over a smoothing step) shorter than
  // REACH_MIN_M is none, and a lane over a longer one stands no further off her path than
  // that stretch is long at LANE_SLEW.
  // (`runM`: the length of the stretch each MARKED cross-section stands in as the marks alone make it - what this rule
  //  read before natural channels were: A SHORT REACH IN A NATURAL CHANNEL, below)
  const runM = new Float64Array(N);
  if (natOn) for (let i = 0; i < N; i++) {
    if (!have[i] || natAt[i]) continue;
    let last = i;
    for (let j = i + 1; j < N && j - last <= KH; j++) if (have[j] && !natAt[j]) last = j;
    for (let k = i; k <= last; k++) if (have[k] && !natAt[k]) runM[k] = (last - i + 1) * STEP;
    i = last;
  }
  for (let i = 0; i < N; i++) {
    if (!have[i]) continue;
    let last = i;
    for (let j = i + 1; j < N && j - last <= KH; j++) if (have[j]) last = j;
    const L = (last - i + 1) * STEP;
    for (let k = i; k <= last; k++) {
      if (!have[k]) continue;
      if (L < REACH_MIN_M) { have[k] = 0; T[k] = 0; } else T[k] = Math.min(T[k], LANE_SLEW * L);
    }
    i = last;
  }
  // ⚠ AND A STRETCH THE JUDGE FOUND AT FAULT IS NOT LAID (`opts.noReach`: ONE STRETCH AT FAULT COSTS HER THAT STRETCH
  // ALONE, REACH_DROP_ROUNDS). A stretch is a run of cross-sections as the rule above reads one - no gap in it over a
  // smoothing step - marked or natural; for each fault in turn, the one still laid that stands NEAREST it, within
  // REACH_FAULT_M, is not (`cut`: how many were not). Nearest and not "the one it is in", as for a natural stretch:
  // the fault is where the smoothing, the gate or a joint with the next stretch made it.
  //   (Nearest the water the stretch MOVES her through: its cross-sections and its ease in and out, as far as its
  // offset eases off at LANE_SLEW. Measured from its cross-sections alone, a turn at a bend 1,160 m past a reach's
  // last buoy - which the reach's 520 m ease out brought her to on another line - was no stretch's, and the turn
  // cost her every reach on the route.)
  let cut = 0;
  const noReach = opts.noReach || [];
  if (noReach.length) {
    const runs = [];
    for (let i = 0; i < N; i++) {
      if (!have[i]) continue;
      let last = i;
      for (let j = i + 1; j < N && j - last <= KH; j++) if (have[j]) last = j;
      runs.push([i, last]); i = last;
    }
    const gone = new Set();
    for (const f of noReach) {
      let best = -1, bd = REACH_FAULT_M;
      runs.forEach(([a, b], g) => {
        if (gone.has(g)) return;
        let off = 0;
        for (let k = a; k <= b; k++) if (have[k]) off = Math.max(off, Math.abs(T[k]));
        const ease = Math.ceil(off / LANE_SLEW / STEP);
        for (let k = Math.max(0, a - ease); k <= Math.min(N - 1, b + ease); k++) {
          const d = Math.hypot(samp[k].e - f.e, samp[k].n - f.n); if (d <= bd) { bd = d; best = g; }
        }
      });
      if (best >= 0) gone.add(best);
    }
    for (const g of gone) { const [a, b] = runs[g]; for (let k = a; k <= b; k++) { have[k] = 0; T[k] = 0; natAt[k] = 0; } }
    cut = gone.size;
  }
  // ⚠ A SHORT REACH IN A NATURAL CHANNEL IS THE NATURAL CHANNEL'S (`natD`: the samples the NATURAL lane moves her at;
  // the review, 2026-12-03). A stretch of the marks' own shorter than REACH_MIN_M is no reach, and a longer one stands no
  // further off her path than it is long at LANE_SLEW - the rule above, which is asked of the natural stretches and the
  // marked ones TOGETHER where they join, so the natural lane runs on through a short reach at its own line and does
  // not dip to the reach's and back. But then it is the natural channel that has her there and not the marks, and what
  // the marks vouch for between them they vouch for at THEIR lane: in a river 400 m wide, an islet on the three-quarter
  // line between two buoys 300 m apart was passed 12.0 m off, between it and the bank - a reach's rock at the lane's
  // floor, the smaller move - where her route without natural channels passed it 71.5 m off. So a marked sample the
  // natural lane carries further than its own stretch would (`runM`: none at all, or less) is a natural channel's: its
  // rocks are that channel's (NATURAL_BERTH_M, and the side her line passes them), and so is its berth off the bank.
  //   (`anyNat`: a natural stretch is laid at all. Every rule of a natural channel's below asks it first, so a lane
  // with none - not asked for, no water of that shape, or every stretch left out for a fault - is the lane of
  // 2026-12-01 to the point.)
  const natD = new Uint8Array(N);
  if (natOn) for (let i = 0; i < N; i++) {
    if (have[i]) natD[i] = natAt[i] || runM[i] < REACH_MIN_M || T[i] > LANE_SLEW * runM[i] + 0.01 ? 1 : 0;
  }
  const anyNat = natD.some((v) => v === 1);
  // ⚠ THE CONE, as in the chart's lane: eased no steeper than LANE_SLEW, she is inside every
  // starboard limit ahead and astern by the time she reaches it - above all a mark she keeps
  // to starboard, measured or not. Without it the easing itself carried the lane across the
  // marks: 100 m to starboard of her path 150 m short of a buoy passed 10 m off is still 47 m
  // to starboard of it at the buoy (Eight-Foot Rock Buoy 2, The Rocks Buoy 4 and Little Bay
  // Buoy 4A, each put on her wrong hand - and the whole lane stood down for it).
  //   ⚠ AND NOT ALONG HER PATH ALONE. Her run round a buoy the channel turns at is an arc with
  // the buoy inside it, and the samples either side of the one abeam of it point their
  // starboard hands AT the buoy: 12 m of shift each, allowed by the cone, cut the corner and
  // left Fox Point Rock Buoy 3 seven meters on her wrong hand, bound out of Little Bay. So
  // (1) the pass points of a run past a mark she keeps to starboard are not moved at all -
  // they are laid where they are for that mark (HOLD round each; the run's two ends give
  // way, as they do everywhere: held too, 200 m of the lane either side of every buoy was
  // spent easing off it, and round Henderson Point the two ways met in mid-channel); and (2)
  // no sample is moved toward a mark on its starboard hand by more than the water between
  // them, less that mark's pass distance.
  //   ⚠ EVERY MARK ON THE CHART, NOT ONLY THE ONES WHOSE HAND WAS READ. A mark with no number
  // in its name, a junction mark, one the stage did not govern has no hand to keep - and is a
  // mark all the same: left out of the cone, an unnumbered red buoy 140 m to starboard of her
  // path in mid-water was shipped 42 m to PORT, with nothing counted and nothing said. A mark
  // that stands to starboard of her path stays there, whatever it is; one she is not keeping
  // close to starboard (no hand read, or a port-hand mark she is on the wrong side of) is
  // given a mark's berth (BEACON), not a pass distance.
  const govOf = new Map(gov.map((k) => [k.m, k]));
  const every = uniqueMarks(ko.marks).map((m) => ({ m, k: govOf.get(m) || null, ...projectEN(samp, cum, m) }))
    .filter((q) => !q.beyond && q.x > 0 && q.x <= REACH_EDGE_M);
  //   ⚠ AND AN OFFSHORE MARK ITS WHOLE BERTH, where a natural channel is laid (`anyNat`; the review, 2026-12-03). An
  // offshore mark stands in no reach of marks, and until the natural lane nothing this lane laid came abeam of one.
  // Read here as a buoy she keeps close to starboard, a lone red buoy 95 m to starboard of her route up a river 400 m
  // wide was passed 8.7 m off - a channel buoy's pass distance, inside the berth the marks stage holds it to ("yes,
  // hold offshore marks to the full 30 m berth", Andy, 2026-10-13) - where her route without the lane passed it 95 m
  // off. It is given a mark's berth (BEACON, which is that berth or more), and over TWO smoothing steps either side
  // (below): the smoothing takes two passes over points a step apart. (What the second step is worth is small - the
  // second review, 2026-12-03, held it over one step in 64 worlds and lost 0.1 to 0.2 m of berth, never a pass inside
  // it - and the mark's own line, `capN` below, kept the berth alone in every world tried: a margin, not the rule.)
  const offshoreQ = (q) => anyNat && !!(q.k && q.k.offshore);
  // (... and outside a buoy's WATCH CIRCLE where the passage's model drew one - the review, 2026-12-03: the cone held her
  //  her pass distance off the charted position, and with the hazards off nothing else held her off the circle)
  const offOf = (q) => (q.k && q.k.keepStbd === true && !q.m.fixed && !offshoreQ(q) ? D : BEACON) + (q.m.fixed ? 0 : markCircleR(ko, q.m));
  for (const q of every) {
    const i = iAt(q.s), lim = Math.max(0, q.x - offOf(q));
    for (const j of [i, i + 1]) if (j >= 0 && j < N) capB[j] = Math.min(capB[j], lim);
  }
  // ⚠ A LIMIT READ AT ONE SAMPLE HOLDS OVER THE SMOOTHING STEP EITHER SIDE OF IT. A pier's head, a
  // rock or a mark abeam of one sample is a notch one sample wide, and the cone closes on it as
  // a V whose point is that sample; the smoothing that follows cuts the point off. The pier of
  // check 72c, which the search cleared by 60 m, shipped 3.5 m off its head (3.0 to 8.0 m as it
  // slid along the bank, the gate splicing six times in eleven) - at the buffer, not at the
  // lane's own limit. So every such limit has a flat bottom the smoothing cannot cut (KH
  // samples either side), and the cone eases down to that.
  {
    const c0 = Float64Array.from(capB);
    for (let i = 0; i < N; i++) {
      if (c0[i] === Infinity) continue;
      for (let j = Math.max(0, i - KH); j <= Math.min(N - 1, i + KH); j++) capB[j] = Math.min(capB[j], c0[i]);
    }
    for (let i = 0; i < N; i++) cap[i] = Math.min(cap[i], capB[i]);
  }
  // (an offshore mark's limit, over two smoothing steps either side: AN OFFSHORE MARK ITS WHOLE BERTH, above)
  for (const q of every) {
    if (!offshoreQ(q)) continue;
    const i = iAt(q.s), lim = Math.max(0, q.x - offOf(q));
    for (let j = Math.max(0, i - 2 * KH); j <= Math.min(N - 1, i + 1 + 2 * KH); j++) cap[j] = Math.min(cap[j], lim);
  }
  for (const q of every) {
    const m = q.m, off = offOf(q);
    for (let i = 0; i < N; i++) {
      const de = m.e - samp[i].e, dn = m.n - samp[i].n;
      if (de * SB[i][0] + dn * SB[i][1] > 0) cap[i] = Math.min(cap[i], Math.max(0, Math.hypot(de, dn) - off));
    }
  }
  // ⚠ AND IN A NATURAL CHANNEL A MARK'S LINE HOLDS BEYOND THE MARK, WHATEVER THE MARK IS (`capN`; the review,
  // 2026-12-03). The cone above keeps every mark on her starboard hand there, abeam of it; and a mark whose hand was
  // READ bounds her cross-section along the water's course as well (`lineAt`). A mark whose hand was not - no number,
  // a junction mark, no direction of buoyage read, a buoy alone - and an offshore mark bound nothing but the water
  // abeam of themselves, and until the natural lane no lane was laid past one that stood in no reach of read marks.
  // Laid up a river 450 m wide with one red buoy 40 m to starboard of her route, the natural lane rode the
  // three-quarter line 65.9 m BEYOND the buoy's line either side of it and swung in to round the buoy on her own
  // route's side, 27.3 m off, where her route without the lane passed it 40 m off on a straight course: the mark
  // counted for nothing either side of itself, and as a hand to keep abeam of itself. So where the natural lane moves
  // her (`natD`), the mark's line is her starboard limit, a mark's berth inside it (BEACON), for MARK_NEIGHBOR_M
  // either way along her route - the reach a read mark's line has.
  //   ⚠ ITS LINE IS THE MARK'S OWN PLACE ACROSS THE WATER, carried from cross-section to cross-section (`f`: the same
  // fraction of the way from the one edge to the other) - not a straight line through it along her course. Her course
  // is the search's, and where the mark stands on it she swerves round the mark: read off that swerve, 150 m either
  // side of a buoy in mid-river, the "line" ran off toward the bank and let her 60 m beyond the buoy's line a
  // kilometer on. And a river bends; the water's own cross-sections bend with it.
  //   ⚠ ACROSS THE WATER AS IT TYPICALLY STANDS (`tL`, `tR`: each edge over the opening rule's window), not as it
  // stands abeam of each sample: a charted rock off the bank is the bank abeam of itself, and carried across that one
  // narrowed cross-section the line of a buoy 30 m short of the rock stepped in at the rock - and took her 56 m to
  // port and back, round a rock her lane already cleared by that channel's berth.
  //   ⚠ BUT THE MARK'S OWN PLACE IS MEASURED FROM THE PORT EDGE AS IT STANDS ABEAM OF THE MARK (`xLat`), her route's
  // own swerve there counted: a buoy ON the mid-river line, her route passing 40 m to port of it, was read 40 m to
  // starboard of the water's typical middle - which is the middle of her route's typical place, not the water's - and
  // she was laid 10 m beyond the buoy's line either side of it, to pass it 14.3 m off.
  //   (A LIMIT ONLY. On which side of such a mark the channel lies is not known, and this does not guess: she passes
  // it on the side her route without the lane does, and stays that side of its line. And it is not cut off at the
  // next mark, as a read mark's edge is: cut there, a second mark just short of the first would let her cross the
  // first's line and swing in to it all the same.)
  const capN = new Float64Array(N).fill(Infinity);
  if (anyNat) for (const q of every) {
    if (q.k && known(q)) continue;                             // (a read mark's line bounds her already: lineAt)
    const near = (j) => j >= 0 && j < N && natD[j] && tRat[j] - tLat[j] > 1 && Math.abs(cum[j] - q.s) <= MARK_NEIGHBOR_M;
    let ref = -1;                                              // (the natural cross-section nearest the mark's own)
    for (let d = 0, i0 = iAt(q.s); d < N && ref < 0; d++) ref = near(i0 + d) ? i0 + d : near(i0 - d) ? i0 - d : -1;
    if (ref < 0) continue;
    const f = (q.x - xLat[ref]) / (tRat[ref] - tLat[ref]);
    // (the berth from the buoy's WATCH CIRCLE where the passage's model drew one - watchcircles.js, 2026-12-03: held
    //  from the charted position, the marks stage brought her out round the circle at the mark and she jogged; an
    //  offshore buoy's berth was inside the circle's, and the judge took the lane down)
    const off = BEACON + markCircleR(ko, q.m);
    for (let j = 0; j < N; j++) if (near(j)) capN[j] = Math.min(capN[j], Math.max(0, tLat[j] + f * (tRat[j] - tLat[j]) - off));
  }
  if (anyNat) for (let j = 0; j < N; j++) if (natD[j]) cap[j] = Math.min(cap[j], capN[j]);
  for (const q of ms) {
    if (q.k.keepStbd !== true) continue;
    const m = q.k.m, off = m.fixed ? BEACON : D + markCircleR(ko, m);
    const via = q.k.placed && q.k.via ? q.k.via : [];
    const run = via.length > 2 ? via.slice(1, -1) : via;
    // (3) ... and a mark she keeps to starboard that has NO run of its own - its pass could not
    // be laid - and stands nearer her path than its pass distance has nothing moved within two
    // smoothing steps of it either side, the straight water a run would have had. A run's pass
    // point is a kept vertex; this has none, and the smoothing rounds the foot of the lane's
    // own ease-in: 25 m short of a red buoy 4.7 m off her path it rounded her 8 m to starboard,
    // across the buoy (seeded fuzz 9107, in a 19.5 m set).
    const bare = !q.k.placed && q.x > 0 && q.x <= off + MS;
    for (let i = 0; i < N; i++) {
      if (run.some((v) => Math.hypot(v.e - samp[i].e, v.n - samp[i].n) < HOLD)) cap[i] = 0;
      if (bare && Math.abs(cum[i] - q.s) <= 2 * HOLD) cap[i] = 0;
    }
  }
  // ... and IN THE CHART'S WATER, NO FURTHER THAN THE CHART'S OWN LINE: where that lane is still
  // easing her onto its line - she came into its channel through the side - this one may hold
  // her as far to starboard as that line and no further (`slack`), and where she is on it,
  // not at all.
  for (let i = 0; i < N; i++) if (owned(i)) cap[i] = Math.min(cap[i], slack[i]);
  // ... AND OFF A HAZARD THE ROUTE THAT SHIPS FOUND IT GRAZING (`opts.hold`: [{f, r}], channelLaneRoute, 2026-10-08),
  // and nowhere else: she is not moved at all at any sample a shift could bring within `r` of it, and the lane eases
  // down to that and back up from it no steeper than LANE_SLEW (`close`). Not measured sample by sample: a graze the
  // smoothing makes is not seen at the samples - the lane 280 m to starboard of her path dipped back inside a bridge
  // support 15 m off it (the support is the bank: `room`), and the smoothing cut the dip's corner to 6.2 m off it with
  // every sample of the dip 9 m or more off.
  //   (A sample with no cross-section of its own, T 0, is held by its neighbors: layLine carries the lane across it at
  // theirs, held or not. Should that bring her inside the floor, the judging sees the graze again and the lane is
  // dropped, as it was.)
  //   ⚠ A NATURAL CHANNEL'S BERTH IS HELD BY DEGREES (`h.berth`; the second review, 2026-12-03). What the route came
  // inside there is a berth of 50 m, not a floor of nine, and the bank it is asked of runs the length of the river:
  // "not moved at all" wherever a shift could bring her within it would take the whole lane off a river under 180 m
  // wide for one corner the smoothing cut. So she is moved no nearer it than `r` - on her STARBOARD hand only (moved
  // to starboard she closes nothing to port of her) - and that is held over two smoothing steps either side, as the
  // berth itself is.
  if (opts.hold) for (const h of opts.hold) {
    const K1 = h.f.ring ? { polys: [h.f], lines: [], points: [] } : h.f.pts ? { polys: [], lines: [h.f], points: [] }
                                                                           : { polys: [], lines: [], points: [h.f] };
    if (h.berth) {
      const c1 = new Float64Array(N).fill(Infinity);
      for (let i = 0; i < N; i++) {
        const shift = Math.min(cap[i], Math.max(0, T[i]));
        if (!(shift > 0)) continue;
        const d = clearanceM(samp[i], K1, h.r + shift + 1);
        if (!(d < h.r + shift)) continue;
        if (!(clearanceM(at(i, Math.min(shift, 5)), K1, h.r + shift + 1) < d)) continue;
        c1[i] = Math.max(0, d - h.r);
      }
      for (let i = 0; i < N; i++) {
        if (c1[i] === Infinity) continue;
        for (let j = Math.max(0, i - 2 * KH); j <= Math.min(N - 1, i + 2 * KH); j++) cap[j] = Math.min(cap[j], c1[i]);
      }
      continue;
    }
    for (let i = 0; i < N; i++) {
      const shift = Math.min(cap[i], Math.max(0, T[i]));
      if (shift > 0 && clearanceM(samp[i], K1, h.r + shift + 1) < h.r + shift) cap[i] = 0;
    }
  }
  // ⚠ AND IN A NATURAL CHANNEL, NO NEARER ANYTHING ON HER STARBOARD HAND THAN THAT CHANNEL'S BERTH (NATURAL_BERTH_M;
  // the review, 2026-12-03). A reach's lane stands STANDOFF inside its bank, and a bank is whatever is no ROCK: the
  // shore, a pier, a pile - and a charted rock with a buoy beside it, one within two lane floors of the shore, an
  // islet charted as a point. Between her marks the marks vouch for that; in a natural channel nothing does, and the
  // lane had inherited it: a charted rock 40 m from a lone buoy was passed 35.0 m off its charted position where the
  // same rock with no buoy was given 59.9 m, and her route without the lane 151.4 m; a rock 24 m off the bank of a river
  // 180 m wide, 28.6 m (43.4 without); an islet charted as a point, in deep water in mid-route, 34.8 m (95.0 without).
  // So where the NATURAL lane moves her (`natD`), her starboard limit is the bank less this berth (`NSO` inside the
  // edge the rays read, which stands `clr` off the bank already), held over two smoothing steps either side as an
  // offshore mark's is - and where her own path is nearer the bank than that, she is not moved at all.
  //   (To starboard only: the lane moves her nowhere else. And the three-quarter line itself is not asked for it -
  // in a channel under some 200 m wide that line is nearer the bank than the berth, and she rides the berth's line.)
  //   ⚠ AND HELD INTO A REACH OF MARKS THAT ADJOINS IT. The hold is there so the smoothing rounds nothing back toward
  // what the limit is for, and the smoothing does not know where the natural channel ends: asked of natural samples
  // only, the hold stopped at a reach's first sample, the reach's own lane came up from there, and a bridge support
  // 10 m to starboard of her route, 87.5 m short of the reach's first mark, was passed 8.6 m off at a 5 m buffer -
  // nearer than her route passes it. Held on into the reach, 9.9 m.
  //   ⚠ BUT A CHARTED CHANNEL'S OWN LINE IS THE CHART'S (`cutRide`): where her line stands in a charted channel - three
  // quarters of the way across one the natural line fell in the port half of, `cutLine` - the chart vouches for that
  // water, as it does wherever the chart's lane rides her, and the bank is the reach's own STANDOFF off.
  //   ⚠ AND THE LINE IS LAID A LITTLE FURTHER OFF THAN THE BERTH (NATURAL_BERTH_EASE_M, and half a ray's step: the
  // second review, 2026-12-03): the berth is the route's, and the route is what the smoothing makes of this line.
  const NSO = Math.max(STANDOFF, NATURAL_BERTH_M - clr) + NATURAL_BERTH_EASE_M + MS / 2, cutRide = new Uint8Array(N);
  if (natOn) {
    const c0 = new Float64Array(N).fill(Infinity);
    for (let i = 0; i < N; i++) {
      if (!natD[i]) continue;
      if (chansCut.length && inCut(at(i, Math.min(T[i], cap[i])))) cutRide[i] = 1;
      else c0[i] = Math.max(0, eS[i] - NSO);
    }
    for (let i = 0; i < N; i++) {
      if (c0[i] === Infinity) continue;
      for (let j = Math.max(0, i - 2 * KH); j <= Math.min(N - 1, i + 2 * KH); j++) if (!cutRide[j]) cap[j] = Math.min(cap[j], c0[i]);
    }
  }
  const close = () => {
    for (let i = 1; i < N; i++) cap[i] = Math.min(cap[i], cap[i - 1] + g);
    for (let i = N - 2; i >= 0; i--) cap[i] = Math.min(cap[i], cap[i + 1] + g);
    for (let i = 0; i < N; i++) T[i] = Math.min(T[i], cap[i]);
  };
  close();
  if (!T.some((v, i) => have[i] && v > 0.5)) return { ...nil, dropped, cut };

  // ── THE LINE: held past each stretch's end while it eases off, eased everywhere no steeper
  // than LANE_SLEW, and spliced into her path.
  //   ⚠ HELD TO THE END OF THE REACH, AND EASED OFF PAST IT in the open water beyond the last
  // mark, as the chart's own lane is at a channel's end; and into the water the chart's lane
  // rides only as far as that lane's own line (`cap`, above). This lane is laid on the path
  // the chart's lane left (channelLaneRoute), so "no shift" there is the chart's line and
  // not the search's. A short stretch with no cross-section between two that have one is
  // held across the same way, from either side.
  //   (`heldN`: the samples held past a stretch the NATURAL lane moves her in - natural water too, for its rocks, and
  // open there to that channel's berth off the bank and not the lane's own: NO NEARER ANYTHING ON HER STARBOARD HAND.)
  const layLine = () => {
  const tgt = Float64Array.from(T), free = Uint8Array.from(have), heldN = new Uint8Array(N);
  for (const sg of [1, -1]) {
    for (let i = sg > 0 ? 1 : N - 2; i > 0 && i < N - 1; i += sg) {
      if (!have[i] || have[i + sg] || free[i + sg]) continue;
      const v = tgt[i], n = Math.ceil(v / g), berth = natD[i] && !cutRide[i] ? NSO - STANDOFF : 0;
      for (let k = 1; k <= n; k++) {
        const j = i + sg * k;
        if (j <= 0 || j >= N - 1 || have[j] || (free[j] && tgt[j] > v)) break;
        // (held past a stretch's end she stands no further off her path than the ease leaves her
        // there, n + 1 - k samples from where it ends; held ACROSS a short gap to another stretch,
        // the whole of it - but every sample of a reach is capped by its own bank already, `capB`)
        const vj = Math.min(v, cap[j]), dj = Math.min(vj, g * (n + 1 - k));
        // (the water is open that far - there, and a smoothing step either side, because the
        // smoothing rounds the foot of an ease toward whatever stands beside it)
        let open = Infinity;
        for (let m = Math.max(1, j - KH); m <= Math.min(N - 2, j + KH); m++) open = Math.min(open, room(m));
        if (open < dj + berth || blocked(at(j, dj), koKeep, buf)) break;
        tgt[j] = Math.max(tgt[j], vj); free[j] = 1;
        if (natD[i]) heldN[j] = 1;
      }
    }
  }
  const pin = new Uint8Array(N), Tb = new Float64Array(N);
  for (let i = 0; i < N; i++) pin[i] = free[i] ? 0 : 1;
  for (let i = 0; i < N; i++) {
    if (pin[i]) continue;
    let s = 0, c = 0;
    for (let k = -1; k <= 1; k++) {
      const j = i + k;
      if (j >= 0 && j < N && !pin[j]) { s += tgt[j]; c++; }
    }
    Tb[i] = s / c;
  }
  const E = slewField(Tb, g, pin, null);
  const pts = [];
  for (let i = 0; i < N; i++) {
    // ⚠ IN A SET HER LANE POINTS ARE LAID CLEAR OF THE GUARD'S STANDOFF (`clr`), as the chart's
    // lane's are and the marks' runs: laid at the buffer, a point 16 m off a buoy of another
    // channel was the standoff re-gate's to splice, and its patch shipped a leg 3 m inside
    // the standoff (claim fuzz 117). Where her own path is inside it, nothing is moved.
    let d = Math.min(E[i], cap[i]), p = at(i, d), k = 0;
    // (a rock is not shrunk away from here - a notch one sample wide - but passed below, either side)
    while (d > 0.5 && blocked(p, koKeep, clr) && k < 8) { d *= 0.6; p = at(i, d); k++; }
    if (blocked(p, koKeep, clr)) { E[i] = 0; p = samp[i]; } else E[i] = d;
    pts.push(p);
  }
  return { E, pts, heldN };
  };
  let { E, pts, heldN } = layLine();
  // ⚠ AND THEN THE ROCKS: each one the lane brings her nearer than its floor (FLOOR, its model's),
  // and nearer than her own path was, is passed on whichever side is the smaller move from the line
  // - the FAR side by moving the lane's own line up past it (inside a reach only, and only within the
  // bank's cap there), the NEAR side by moving it down short of it, as far as her own path - over the
  // rock's length, its floor and two smoothing steps either side, and the line is laid again (ROCK_ROUNDS
  // at most). A rock the line already clears by the floor, on either side, moves nothing: she holds her
  // lane and passes it wide.
  //   ⚠ ASKED OF THE ROUTE AS IT WILL BE SMOOTHED, not only of the line: where the line bends - a bend
  // in the river, the knee where the lane eases in or off - the smoothing rounds it sideways onto a
  // rock the line cleared by its floor (review, 2026-10-05: passed 0.2-3.9 m off, the lane then lost
  // to the backstop or shipped with a 45 degree dart). A pass the smoothing cuts into is widened by
  // what it cut, round after round.
  //   ⚠ AND A SIDE GIVES WAY: each rock's side is chosen once, but a FAR pass another rock's NEAR cap
  // has made impossible (the line capped short of it over its own window) becomes a near pass - two
  // rocks either side of the line 30-240 m apart, one sent each way, locked the first inside its floor
  // and lost the whole lane. Sides only ever change far to near, so the rounds converge.
  //   ⚠ AND IN A NATURAL CHANNEL AT A WIDE BERTH (NATURAL_BERTH_M, above): a rock abeam of water the NATURAL lane moves
  // her in - a natural stretch, a short reach it carries her through (`natD`), and the line held on past one's end or
  // across a gap from one - has that for its floor where the lane's own is less (`fl`), and whatever its floor is
  // passed on the side her line passes it (`nat`: `lineFar`, `natFar`). Where no natural stretch is laid there is no
  // such water, and every rock is passed exactly as it was; and a rock abeam of a reach the marks' own lane carries
  // her through, at that lane's line, is passed as it was too.
  //   ⚠ THAT WATER IS READ FROM THE LINE AS IT IS LAID, EVERY ROUND (`natW`, `markNat`; the review, 2026-12-03): the
  // samples layLine itself held past a natural stretch (`heldN`), and a smoothing step and a sample on past them,
  // where the smoothing rounds the foot of the ease. Read once, from the first line's lengths, a rock abeam of the
  // foot of an ease - or of a hold a far pass had since lengthened - kept the lane's own floor.
  const natW = new Uint8Array(N), natCore = new Uint8Array(N), wide = new Set();
  const markNat = (held) => {
    let grew = false;
    for (let i = 0; i < N; i++) if ((natD[i] || held[i]) && !natCore[i]) { natCore[i] = 1; grew = true; }
    if (!grew) return false;
    for (let i = 0; i < N; i++) {
      if (!natCore[i]) continue;
      natW[i] = 1;
      for (const sg of [1, -1]) for (let k = 1; k <= KH + 1; k++) {
        const j = i + sg * k;
        if (j <= 0 || j >= N - 1 || have[j]) break;
        natW[j] = 1;
      }
    }
    return true;
  };
  if (anyNat) markNat(heldN);
  if (rocks.length) {
    const near = (poly, rk, cap0) => {
      let m = cap0;
      for (let i = 1; i < poly.length; i++) {
        const a = poly[i - 1], c = poly[i], L = Math.hypot(c.e - a.e, c.n - a.n);
        if (Math.min(a.e, c.e) > rk.c.e + cap0 + ROCK_MAX_M || Math.max(a.e, c.e) < rk.c.e - cap0 - ROCK_MAX_M
            || Math.min(a.n, c.n) > rk.c.n + cap0 + ROCK_MAX_M || Math.max(a.n, c.n) < rk.c.n - cap0 - ROCK_MAX_M) continue;
        const n = Math.max(1, Math.ceil(L / 2.5));
        for (let k = 0; k <= n; k++) m = Math.min(m, clearanceM({ e: a.e + (c.e - a.e) * k / n, n: a.n + (c.n - a.n) * k / n }, rk.ko, m));
      }
      return m;
    };
    // the rock's station on her route; the samples ABEAM of it (its length along her route), each reading the
    // rock across its own cross-section - its OUTLINE, each vertex and a point's extent; and the samples its pass
    // spans: its length, its floor and the reach of the smoothing either side (two of its steps), so the smoothing
    // that follows rounds nothing back toward it.
    //   ⚠ A KNOWN LIMIT: ONE STATION (`ic`, the sample of her route nearest the rock - as it has been since the rock
    // pass was written). Where a rock lies nearer ANOTHER leg of the same route than the leg whose lane comes to it -
    // a Go-To round the end of a wall, the rock beside the leg beyond it - the pass is widened at the wrong leg and
    // the rock stays inside its floor on the line. The judge then refuses that lane, or holds it off the rock: she
    // sails the route without the lane there, or her own path round the rock - the lane is what it costs her, and the
    // route that ships is still asked the rock's floor (channelLaneRoute `grazed`). A reach's lane was lost the same
    // way before natural channels were read; a natural channel's 50 m berth makes it likelier than a reach's floor
    // did (the review, 2026-12-03). Not mended here.
    //   ⚠ THE PASS MOVES THE LANE'S OWN LINE, it does not cap the lane at the rock's offset from her path: offsets
    // are measured across the path the lane is laid on, and where that path crosses the river on a diagonal (short
    // of a charted fairway it eases toward the fairway's line) a flat cap from it is a line parallel to the
    // diagonal - it held the lane 61-73 m toward her path for hundreds of meters before the rock (review,
    // 2026-10-05). Now the near side moves the line down by what the rock needs abeam (d), the far side up by it
    // (u), over the window, and the samples abeam are held to the rock's own limit there.
    const geo = new Map();
    const geoOf = (rk) => {
      if (geo.has(rk)) return geo.get(rk);
      let ic = 0, bd = Infinity;
      for (let i = 0; i < N; i++) { const d = Math.hypot(samp[i].e - rk.c.e, samp[i].n - rk.c.n); if (d < bd) { bd = d; ic = i; } }
      let along = 0;
      for (const it of rk.members) for (const v of it.V) {
        along = Math.max(along, Math.abs((v.e - samp[ic].e) * TAN[ic][0] + (v.n - samp[ic].n) * TAN[ic][1]) + it.r);
      }
      // (a natural channel's rock - abeam of water the natural lane moves her in: its floor is that channel's berth
      // where the lane's own is less, and whatever its floor it is passed on the side her line passes it)
      let nat = false;
      if (anyNat) for (let j = 0; j < N && !nat; j++) nat = !!natW[j] && Math.abs(cum[j] - cum[ic]) <= along + STEP / 2;
      const fl = nat ? Math.max(FLOOR, NATURAL_BERTH_M) : FLOOR;
      const win = [], abeam = [], xa = new Map(), xb = new Map();
      for (let j = 0; j < N; j++) {
        const s = Math.abs(cum[j] - cum[ic]);
        if (s > along + fl + 2 * HOLD + STEP) continue;
        win.push(j);
        if (s > along + STEP / 2) continue;
        let a = Infinity, z = -Infinity;
        for (const it of rk.members) for (const v of it.V) {
          const x = (v.e - samp[j].e) * SB[j][0] + (v.n - samp[j].n) * SB[j][1];
          a = Math.min(a, x - it.r); z = Math.max(z, x + it.r);
        }
        abeam.push(j); xa.set(j, a); xb.set(j, z);
      }
      const g = { ic, xa, xb, win, abeam, fl, nat };
      geo.set(rk, g);
      return g;
    };
    const side = new Map(), more = new Map();
    const loAt = (rk, j) => Math.max(0, geoOf(rk).xa.get(j) - geoOf(rk).fl - (more.get(rk) || 0));
    const hiAt = (rk, j) => geoOf(rk).xb.get(j) + geoOf(rk).fl + (more.get(rk) || 0);
    // (how far the line must come down, or go up, abeam of the rock - the most any abeam sample needs. Down is
    // measured to the rock's limit even where that lies past her path: where her own path runs inside the floor the
    // abeam samples sit on it after the first pass, a need clamped at her path is then 0, and the widening never
    // lowered the approach again - it stayed 11 m to starboard 33 m short of the rock and the smoothing cut 6 m from it.)
    const downBy = (rk) => Math.max(0, ...geoOf(rk).abeam.map((j) => E[j] - (geoOf(rk).xa.get(j) - geoOf(rk).fl - (more.get(rk) || 0))));
    const upBy = (rk) => Math.max(0, ...geoOf(rk).abeam.map((j) => hiAt(rk, j) - E[j]));
    const passNear = (rk) => {
      const g = geoOf(rk), d = downBy(rk);
      for (const j of g.win) cap[j] = Math.min(cap[j], Math.max(0, E[j] - d));
      for (const j of g.abeam) cap[j] = Math.min(cap[j], loAt(rk, j));
    };
    const passFar = (rk) => {
      const g = geoOf(rk), u = upBy(rk);
      for (const j of g.win) T[j] = Math.max(T[j], E[j] + u);
      for (const j of g.abeam) T[j] = Math.max(T[j], hiAt(rk, j));
    };
    // A NATURAL CHANNEL'S ROCK (NATURAL_BERTH_M): `lineFar`, the line already leaves it to port by the lane's own floor
    // or more; `natFar`, and widened to its berth there the berth holds off the bank beyond as well - `cap` itself where
    // the natural lane moves her (the bank less that berth: NO NEARER ANYTHING ON HER STARBOARD HAND), and where the
    // marks' own lane does, the bank less the lane's floor, so the berth less that floor inside it - over a reach's own
    // samples only, as any far pass.
    const lineFar = (rk) => geoOf(rk).nat && geoOf(rk).abeam.every((j) => E[j] >= geoOf(rk).xb.get(j) + FLOOR - 0.5);
    const natFar = (rk, u) => {
      const g = geoOf(rk), in0 = g.fl - FLOOR, lim = (j) => cap[j] - (natD[j] ? 0 : in0);
      return lineFar(rk) && g.win.every((j) => have[j] && E[j] + u <= lim(j)) && g.abeam.every((j) => hiAt(rk, j) <= lim(j));
    };
    const smoothed = () => smoothTrack(spliceShifted(en, samp, st, TAN, STEP, E, pts).map((p) => frame.fromEN(p.e, p.n)), frame, ko, buf)
      .map((p) => frame.toEN(p));
    // (a rock passed on the near side that her own path passes inside its floor: the lane comes no nearer her path
    // than her path, and the rounds stop there - but the route without the lane, gated and smoothed, passes it wider,
    // and the backstop dropped the whole lane for it (Shoal in a 12 m set: 11.9 m off to 16.7). Such a rock is passed
    // as her path passes it: the lane rides her path over its whole window, once.)
    const onPath = new Set();
    for (let pass = 0; pass < ROCK_ROUNDS; pass++) {
      const sm = smoothed();
      const bad = [], ride = [];
      for (const rk of rocks) {
        // (every rock's station is read only where a natural stretch is laid: else its floor is the lane's)
        const fl = anyNat ? geoOf(rk).fl : FLOOR;
        const dl = Math.min(near(pts, rk, fl + 1), near(sm, rk, fl + 1));
        // (... and a natural channel's rock the line leaves to port inside its berth, however near her own path
        // passes it on its other side)
        const beyond = anyNat && geoOf(rk).nat && (side.get(rk) === 'far' || (!side.has(rk) && lineFar(rk)));
        if (dl < fl - 0.5 && (beyond || dl < near(samp, rk, fl + 1) - 0.5)) bad.push({ rk, dl });
        else if (dl < fl - 0.5 && side.get(rk) === 'near' && !onPath.has(rk)) ride.push(rk);
      }
      if (!bad.length && !ride.length) break;
      for (const rk of ride) { onPath.add(rk); for (const j of geoOf(rk).win) cap[j] = 0; }
      for (const { rk, dl } of bad) {
        const g = geoOf(rk);
        let s0 = side.get(rk);
        if (!s0) {
          const u = upBy(rk), d = downBy(rk);
          const farOK = g.win.every((j) => have[j] && E[j] + u <= cap[j]) && g.abeam.every((j) => hiAt(rk, j) <= cap[j]);
          // (a natural channel's rock on the side her line passes it, not the smaller move: NATURAL_BERTH_M)
          s0 = (g.nat ? natFar(rk, u) : farOK && u <= d) ? 'far' : 'near';
          side.set(rk, s0);
        } else more.set(rk, (more.get(rk) || 0) + Math.max(0.5, g.fl - dl));   // (passed, and still cut into)
        if (side.get(rk) === 'far') passFar(rk);
        else passNear(rk);
      }
      close();
      // (a far pass another rock's near cap has made impossible gives way, until none does)
      for (let changed = true; changed;) {
        changed = false;
        for (const [rk, s0] of side) {
          if (s0 !== 'far') continue;
          const g = geoOf(rk);
          if (g.abeam.some((j) => T[j] < hiAt(rk, j) - 0.5)) {
            side.set(rk, 'near');
            passNear(rk);
            changed = true;
          }
        }
        if (changed) close();
      }
      ({ E, pts, heldN } = layLine());
      // (a rock the lane's new hold has come abeam of is read again: it may be a natural channel's now - and one that
      //  is has its side chosen again, by that channel's rule. Once each at most: natural water only ever grows.)
      if (anyNat && markNat(heldN)) for (const [rk, g0] of [...geo]) {
        if (g0.nat) continue;
        geo.delete(rk);
        if (geoOf(rk).nat) { side.delete(rk); more.delete(rk); onPath.delete(rk); }
      }
    }
    // (the natural channel's rocks: the judge asks their berth of the route that ships - channelLaneRoute)
    if (anyNat) for (const rk of rocks) if (geoOf(rk).nat) for (const it of rk.members) wide.add(it.f);
  }
  if (!E.some((v) => v > 0.5)) return { ...nil, dropped, cut };
  // (Whether a mark ends on its wrong hand is asked of the route that SHIPS - channelLaneRoute's
  // `finish` - after the smoothing, the gate and the prune have had their say: asked of this
  // line as well, nothing was ever found that the cone had not already kept.)
  const out = spliceShifted(en, samp, st, TAN, STEP, E, pts);
  // (which water moved her: a natural channel, and a reach her marks delimit or a river's channel)
  // (`naturalCut`: and her line there stands in a charted channel she was not in - A CHARTED CHANNEL'S OWN LINE IS
  //  THE CHART'S, `cutRide` - which is all the page may say "a charted channel through part of it" of: said of every
  //  natural channel, it was said of rivers with no charted water in them at all. The second review, 2026-12-03.)
  let natural = false, marked = false, naturalCut = false;
  // (a short reach the natural lane carries her through is the natural channel's; the marks' too where they make a
  //  reach of their own at all - A SHORT REACH IN A NATURAL CHANNEL)
  for (let i = 0; i < N; i++) if (have[i] && E[i] > 0.5) {
    if (natAt[i] || natD[i]) { natural = true; if (cutRide[i]) naturalCut = true; }
    if (!natAt[i] && !(natD[i] && runM[i] < REACH_MIN_M)) marked = true;
  }
  // (the natural channel's water as her line is laid in it, for the judge - its berth is asked of the route that ships:
  //  each sample the natural lane moves her at or holds her past, where it stands, her starboard hand there, whether
  //  the lane moved her there (`moved`) and whether it did within its smoothing's reach of it (`near`: two smoothing
  //  steps either side). Not where her line rides a charted channel - A CHARTED CHANNEL'S OWN LINE IS THE CHART'S.)
  const berth = [];
  if (anyNat) for (let i = 0; i < N; i++) {
    if (!natCore[i] || cutRide[i]) continue;
    let near = false;
    for (let j = Math.max(0, i - 2 * KH); j <= Math.min(N - 1, i + 2 * KH) && !near; j++) near = E[j] > 0.5;
    berth.push({ e: pts[i].e, n: pts[i].n, sb: SB[i], moved: E[i] > 0.5, near });
  }
  return { path: out.map((p) => frame.fromEN(p.e, p.n)), used: true, E, rocks: isRock, rockFloor: FLOOR, wide, natural, marked, dropped, cut,
           naturalCut, berth, berthStep: STEP };
}

// ── The unmarked lane ───────────────────────────────────────────────────────

/**
 * The SAME rule in unmarked water.
 *
 * A channel does not stop being a channel because nobody buoyed it — a basin
 * exit, a canal, a dredged cut between banks all get identical treatment. Here
 * the centerline comes from the WATER ITSELF: march perpendicular to travel to
 * the first obstruction each side, and the local center is `(RC−LC)/2` to
 * starboard with half-width `(RC+LC)/2`.
 *
 * Fires ONLY where BOTH edges answer within `CONFINE` — genuinely channel-like
 * confined water, which is exactly where an edge march is trustworthy. Open
 * water and a single bank are left alone.
 */
export function narrowChannelLane(pathLL, frame, ko, buf, opts = {}) {
  const nil = { path: pathLL, used: false };
  if (!pathLL || pathLL.length < 2 || !ko) return nil;
  const en = pathLL.map((p) => frame.toEN(p));

  // Kept FINER than the emitted waypoint spacing on purpose: this is the
  // resolution the channel is MEASURED at, and a winding cut has short confined
  // stretches a coarse sampling steps straight over. `smoothTrack` thins after.
  const STEP = Math.max(25, buf * 7);
  // A WIDENING KNOB IS A MAXIMUM, NEVER A SUBSTITUTE. `channelReachM` exists to
  // reach FURTHER than the tight default; wiring it as `override ?? buf*30`
  // made it a replacement, and a hull whose value sat below its own `buf*30`
  // had the search silently narrowed — stretches flipped between laned and
  // unlaned with the water level.
  const CONFINE = Math.max(120, buf * 30, opts.channelReachM ?? 0);
  const STANDOFF = Math.max(buf + 2, 6);
  const MS = Math.max(2, buf / 2);

  const rs = resampleEN(en, STEP);
  if (!rs || !(rs.total > 3 * STEP)) return nil;
  const samp = rs.pts;
  const N = samp.length;
  if (N < 4) return nil;

  // Stretches already laned off the buoys are left exactly as they are — the
  // SAME extended centerline, so the stand-on past a mouth is recognized as
  // buoy-laned water and is not re-laned off the banks.
  const cls = (ko.sys || []).map((sy) => laneCenterline(sy, ko)).filter((cl) => cl.length >= 2);
  const inBuoyChannel = (p) => {
    for (const cl of cls) {
      for (let i = 1; i < cl.length; i++) {
        const a = cl[i - 1], b = cl[i], dx = b.e - a.e, dy = b.n - a.n;
        const l2 = dx * dx + dy * dy || 1;
        let t = ((p.e - a.e) * dx + (p.n - a.n) * dy) / l2;
        t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(p.e - (a.e + t * dx), p.n - (a.n + t * dy));
        if (d < Math.max(a.hw || 0, b.hw || 0) * 1.3) return true;
      }
    }
    return false;
  };

  // WHERE THE CHART SAYS A CHANNEL IS. `ko.chans` is built by channelPolys from
  // S-57 FAIRWY and DRGARE plus the buoy gates — the objects COLREGS Rule 9 is
  // actually written about. This is the applicability test for the rule; see the
  // note at its use below for what it replaced and why.
  const chans = ko.chans || [];
  const inChartedChannel = (p) => {
    for (const c of chans) if (inBB(p, c.bb, 0) && pinp(p, c.ring)) return true;
    return false;
  };

  // INVARIANT 1. A lone buoy read as a channel edge shoved the track toward the
  // real wall opposite, then jogged it back as the buoy passed astern — seen
  // live as a loop by the breakwater on an RTH. The full `ko` is still used for
  // every clearance check below, so the lane never plans onto a buoy.
  const koWall = {
    polys: ko.polys || [], lines: ko.lines || [],
    points: (ko.points || []).filter((p) => !markNotWall(p)),
  };
  const march = (s, de, dn) => {
    for (let d = MS; d <= CONFINE; d += MS) {
      if (blocked({ e: s.e + de * d, n: s.n + dn * d }, koWall, buf)) return d;
    }
    return Infinity;
  };

  const SB = [], shift = new Float64Array(N), have = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const a = samp[Math.max(0, i - 1)], b = samp[Math.min(N - 1, i + 1)];
    let te = b.e - a.e, tn = b.n - a.n;
    const tl = Math.hypot(te, tn) || 1; te /= tl; tn /= tl;
    SB.push([tn, -te]);
    if (i === 0 || i === N - 1 || inBuoyChannel(samp[i])) continue;
    // ⚠⚠ RULE 9 APPLIES ONLY WITHIN A NARROW CHANNEL OR FAIRWAY, AND THE CHART
    // SAYS WHERE THOSE ARE. This gate is the whole of Andy's 2026-08-31
    // correction: "Rule 9 is being improperly applied ... It applies only within
    // narrow channels. ... In open bay or open ocean transits and while running
    // various survey patterns the rule should not be considered."
    //
    // What stood here was the ray-march below ON ITS OWN: if anything answered
    // within CONFINE on both sides, this was called a channel. CONFINE is
    // max(120, buf*30) — 150 m at the shipped buffer — so any water with banks
    // 300 m apart got a keep-right lane. That is not a narrow channel, it is most
    // of a bay, and the console was riding a lane down the middle of open water
    // while telling the operator it was complying with a rule of the road.
    //
    // A narrow channel is not a shape you can infer from two distances. It is a
    // CHARTED OBJECT — S-57's FAIRWY and DRGARE, which `channelPolys` collects,
    // plus the buoyed lateral system that `inBuoyChannel` above already handles.
    // So the march no longer decides WHETHER there is a channel; it only measures
    // the edges of one the chart has already declared. Every one of the six lane
    // invariants is untouched: this is SCOPE, not geometry.
    //
    // NO CHARTED CHANNEL, NO LANE — including where the chart simply has none for
    // this area. That is the honest answer rather than the safe-looking one: the
    // console cannot know a channel is there if nothing charts it, and inventing
    // one from two shorelines is precisely the fault being fixed.
    const rc = march(samp[i], tn, -te), lc = march(samp[i], -tn, te);
    if (!(rc < Infinity && lc < Infinity)) continue;   // no measurable edges ⇒ no offset to build
    // THE TEST IS "IS THIS A NARROW CHANNEL", AND IT HAS TWO WAYS TO BE TRUE.
    // Either the CHART says so — FAIRWY / DRGARE / a buoyed lateral system, the
    // objects Rule 9 is written about — or the water is genuinely narrow enough
    // that a large vessel can navigate safely only within it, which is Rule 9(b)'s
    // own words and does not require anything to be charted at all. A 100 m cut
    // between two banks is a narrow channel whether or not an ENC draws a fairway
    // over it; a 300 m bay is not, whatever its shape.
    if (!(inChartedChannel(samp[i]) || rc + lc <= NARROW_MAX_M)) continue;
    const hw = (rc + lc) / 2, ctr = (rc - lc) / 2;
    let d = ctr + LANE_FRAC * hw;
    d = Math.min(d, rc - STANDOFF);
    d = Math.max(d, -(lc - STANDOFF));
    if (Number.isFinite(d)) { shift[i] = d; have[i] = 1; }
  }

  // Blend, but ONLY across samples that actually measured a channel. Averaging
  // in the zeros of non-channel neighbors halved the lane in a short confined
  // stretch — 15/13/20 m of shift washed down to ~10 on the Canal Basin exit.
  const sm = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    if (!have[i]) continue;
    let s = 0, c = 0;
    for (let k = -1; k <= 1; k++) {
      const j = i + k;
      if (j >= 0 && j < N && have[j]) { s += shift[j]; c++; }
    }
    sm[i] = s / c;
  }
  sm[0] = 0; sm[N - 1] = 0;                            // pin the ends

  const out = [];
  for (let i = 0; i < N; i++) {
    let d = sm[i];
    let p = { e: samp[i].e + SB[i][0] * d, n: samp[i].n + SB[i][1] * d };
    let k = 0;
    while (Math.abs(d) > 0.5 && blocked(p, ko, buf) && k < 8) {
      d *= 0.6;
      p = { e: samp[i].e + SB[i][0] * d, n: samp[i].n + SB[i][1] * d };
      k++;
    }
    out.push(blocked(p, ko, buf) ? samp[i] : p);
  }
  const used = out.some((p, i) => Math.abs(sm[i]) > 0.5);
  return { path: out.map((p) => frame.fromEN(p.e, p.n)), used };
}

// ── Finishing ───────────────────────────────────────────────────────────────

/**
 * Resample and gently round a coarse waypoint list into a followable track.
 *
 * A buoy-pair centerline has one point per pair, so a bare path dog-legs at
 * each bend. Two steps: resample by ARC LENGTH onto ~STEP-spaced points that lie
 * exactly on the input polyline (so straight runs stay dead on it), then two
 * light [0.25, 0.5, 0.25] passes — identity on a straight run, so only the bends
 * round, and a point that would smooth into a keep-out is left alone.
 *
 * Resampling per SEGMENT rather than by arc length could only ever ADD points
 * (a sub-STEP segment still emitted one), so STEP was not actually a count dial.
 * It is now: STEP is the single waypoint-density control.
 *
 * `opts.keep` (2026-10-03): EN points that are VERTICES of the path and stay exactly where
 * they are - the run past a lateral mark (`markPassRoute`). The path is resampled between
 * them, so each is still a vertex afterwards, and the rounding leaves them alone. A run is
 * built with nothing sharp enough to need rounding; what it cannot survive is being
 * resampled across, which moved a 40 m step round a mark to 1 m off it on the other hand.
 * With no `keep` this is the function it always was.
 */
export function smoothTrack(pathLL, frame, ko, buf, opts = {}) {
  if (!pathLL || pathLL.length < 2) return pathLL;
  const en = pathLL.map((p) => frame.toEN(p));
  const STEP = Math.max(45, buf * 13);
  const keep = opts.keep || [];
  const kept = (p) => keep.some((q) => Math.hypot(p.e - q.e, p.n - q.n) < 0.75);
  // ⚠ AND NO CHORD ACROSS A CHARTED EDGE (the 2026-10-16 review, finding 1). The resampled points lie on the path; the
  // chords between them do not, and a detour shorter than STEP round a pier drawn as a line was resampled into one
  // chord straight across it - the gate caught it downstream, but the route out of here should not need catching. A
  // piece whose resampled chords cross an edge (legCrossesEN: geometric, so a zero-width line is seen) keeps the
  // search's own vertices instead. A chord that merely comes within the buffer is the gate's to splice, as it always
  // was: asking legClear here moved routes along channel walls the gate had settled.
  const chordOk = (p, q) => !legCrossesEN(p, q, ko);
  const chordsOk = (ps) => ps.every((p, j) => j === 0 || chordOk(ps[j - 1], p));
  // Resampled piece by piece between the kept vertices (one piece, the whole path, with none).
  let pts = [];
  const fixed = [];
  for (let i = 0, from = 0; i < en.length; i++) {
    if (i < en.length - 1 && !(i > from && kept(en[i]))) continue;
    const rs = resampleEN(en.slice(from, i + 1), STEP);
    const piece = rs ? (chordsOk(rs.pts) ? rs.pts : en.slice(from, i + 1)) : [en[i]];
    for (let j = pts.length ? 1 : 0; j < piece.length; j++) { pts.push(piece[j]); fixed.push(false); }
    if (i < en.length - 1) fixed[pts.length - 1] = true;
    from = i;
  }
  if (keep.length && kept(en[0])) fixed[0] = true;
  if (pts.length < 3) return pathLL;
  const hit = (e, n) => blocked({ e, n }, ko, buf);
  // ⚠ AND NO MOVE INTO MARGIN WATER THE PATH KEPT OUT OF (deep water first's armed layer, `ko.deep`; the review of the
  // river's channel first, 2026-11-23, fixed 2026-11-24). Leaving a berth in a river's 0-2.74 m water, deep water first
  // leads her out the short way, straight to the channel, and the lane turns her up it; this rounding moved that turn
  // 19 m upstream, out past the water released about her start, so the leg on from it ran within the buffer of the
  // shallows - and the gate's patch from there dived back to the channel: a 102 degree dog-leg. A move whose leg (from
  // the point placed before it, or on to the next) comes into the layer where the leg the unmoved point makes does not
  // leaves the point where it was. The layer alone is asked - her floor's own keep-outs are the gate's, as before (see
  // chordOk) - and only where a planner armed it.
  //   (A leg whose middle has nothing of the layer within half its length and the buffer - released or softened water
  // counted as layer, so the answer only errs toward asking - is clear of it without sampling it: most legs, and on a
  // coastal chart's thousand soundings the sampling alone made a plan six times slower.)
  const lay = ko.deep ? { polys: [], lines: [], points: [], deep: ko.deep } : null;
  const raw = ko.deep ? { polys: ko.deep.polys || [], lines: ko.deep.lines || [], points: ko.deep.points || [] } : null;
  const layClear = (p, q) => !blocked({ e: (p.e + q.e) / 2, n: (p.n + q.n) / 2 }, raw, buf + Math.hypot(q.e - p.e, q.n - p.n) / 2)
    || legClearEN(p, q, lay, buf);
  const intoMargin = (a, s, c, b) => !!lay
    && ((!layClear(a, s) && layClear(a, c)) || (!layClear(s, b) && layClear(c, b)));
  // ⚠ AND THE LEGS A MOVE MAKES, NOT THE VERTEX ALONE (the 2026-10-16 review, finding 1): a rounded vertex in clear
  // water can still have the leg to it, or from it, cross the pier the detour was going round. Both legs the move
  // makes are asked for a crossing (chordOk): the one from the point already placed before it, and the one to the next
  // point as it stands (asked again if that one moves). A move that crosses leaves the vertex where the search put it.
  for (let pass = 0; pass < 2; pass++) {
    const np = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const s = {
        e: 0.25 * pts[i - 1].e + 0.5 * pts[i].e + 0.25 * pts[i + 1].e,
        n: 0.25 * pts[i - 1].n + 0.5 * pts[i].n + 0.25 * pts[i + 1].n,
      };
      const prev = np[np.length - 1];
      np.push(fixed[i] || hit(s.e, s.n) || !chordOk(prev, s) || !chordOk(s, pts[i + 1]) || intoMargin(prev, s, pts[i], pts[i + 1]) ? pts[i] : s);
    }
    np.push(pts[pts.length - 1]);
    pts = np;
  }
  return pts.map((p) => frame.fromEN(p.e, p.n));
}

/** A gate patch longer than this many times the search's own way between the same two points
 *  (plus GATE_PATCH_SLACK_M) is not taken: that way is spliced instead (see gateLegClear). */
export const GATE_PATCH_RATIO = 2;
export const GATE_PATCH_SLACK_M = 200;

/**
 * THE GATE: no route leaves the lane pipeline without passing the same
 * `legClear` the obstacle search obeyed.
 *
 * Found at Erie: `legPath` routed clear of every keep-out, then the lane
 * replaced that route with geometry which — where the charted channel hugs the
 * waterfront — crossed the seawall's land polygon in three places. Nothing
 * re-checked the substitution, so the banner reported a route that no longer
 * existed. THE LANE IS A PREFERENCE; THE KEEP-OUT MODEL IS LAW.
 *
 * A failing stretch is re-routed and spliced, so the lane survives everywhere it
 * is lawful. If the law cannot patch it, the pre-lane input ships instead (it
 * was router-clear by construction) and `abandoned` tells the caller the Rule 9
 * claim would be a lie.
 *
 * ⚠⚠ THE ENDPOINT EXEMPTION IS ABOUT THE ENDPOINT, NOT ABOUT THE BLOCK, AND IT USED TO
 * BE THE OTHER WAY ROUND. A vessel moored inside the buffer must still be led out, and an
 * arrival can end at a dock — so a block near such an endpoint is tolerated. But the test
 * was only "is the block within 2·buf of an endpoint", which says nothing at all about
 * whether that endpoint is anywhere it should not be.
 *
 * Measured at New Castle across 475 Go-To routes from one spawn: `legPath` never shipped a
 * fouling leg (0 of 475), and ONE shipped route passed 0.47 m FROM A CHARTED PIER WITH A 3 m
 * BUFFER SET. The chain was `narrowChannelLane` moving it 3.45 → 2.63 m, `smoothTrack`
 * taking it to 0.47 m (it tests whether the moved VERTEX is blocked and never the legs to
 * and from it), and then this gate — whose whole job is to catch exactly that — waving it
 * through, because the block sat 5.8 m from the goal against a 6 m radius. NEITHER ENDPOINT
 * WAS IN THE BUFFER: the destination had 3.45 m of clear water round it.
 *
 * So the exemption now requires the endpoint ITSELF to be blocked. The moored-boat and
 * arrive-at-a-dock cases are untouched — those endpoints ARE in the buffer, which is the
 * whole reason they need leading out of — and a tight pass that merely happens to fall near
 * the end of a route is spliced like any other.
 *
 * ⚠⚠ AND IT COVERS THE BLOCKED WATER SHE IS LED OUT OF, NOT THE LEG THAT LEADS HER. The test
 * after that was "the FIRST block along the leg is within 2·buf of the blocked endpoint", and
 * from a berth inside the buffer the first block along any leg out of it is the berth itself,
 * 0 m from the start - so the whole leg was waved through, and whatever it crossed further on
 * was never asked about. Out of a berth up a charted fairway the chart's lane bent the first
 * leg past a pile 1.7 m off with a 3 m buffer, and with the pile a 6 x 6 m dolphin the leg ran
 * THROUGH it, 27.8 m from the start. Now the exempt water is the run of blocked water her
 * route is in, contiguous with the blocked start (or goal) along the route itself (`inLead`,
 * `inTrail`), AND NEVER NEARER WHAT BLOCKS IT THAN THAT ENDPOINT IS (less a quarter of the
 * buffer): she is led out of the water she lies in, not along it closer in. The rest of the
 * leg is asked like any other, and spliced where it fails. (Capped at 2·buf from the endpoint
 * instead, a Go-To starting 11 m off the land inside a 19.5 m standoff - its first leg leaving
 * that land's standoff at 51 m - was spliced into a 110 degree turn 34 m from the start.)
 *
 * A spliced patch IS asked like any other leg (the 2026-10-16 review, finding 2: spliced unasked, the router's own
 * slack shipped 10 of 446 fuzzed routes with a leg under the buffer, worst 2.88 m of 3). A leg of it out of a blocked
 * end is the exemption's, as any other; a patch that would not settle is bounded by the splice cap, and the fallback
 * route ships then, as when no patch is found.
 *
 * ⚠ A FALLBACK THAT SHIPS IS ASKED TOO, AND COUNTED (2027-01-02; the belt left under finding 2 of the review of
 * 2026-11-29). The fallback was handed back as it came: "router-clear by construction". It is not always. The
 * search once returned a leg 10.9 m off a pier inside a 23.1 m standoff, the standoff's re-gate gave its lane up and
 * handed that leg back, and the plan said nothing of it. That cause is mended. So is the next one found: in a set,
 * the search led her out of a berth inside the buffer by a leg asked no nearer than END_CLEAR_M, and the standoff's
 * re-gate gave every such route up. Measured: a first leg 0.71 m off a pile with a 3 m buffer set, through a row of
 * piles the buffer's own route goes round, and nothing said. The search's leg out of such a berth now keeps this
 * gate's law (routeAround's note on its snap), and a gate given a floor asks a start inside the floor as the
 * floor's own gate does (`underFloor`, below).
 *   The belt is here all the same: the legs of a fallback that ships are asked under this gate's law (gateUnclear,
 * below), and `unclear` is how many do not pass. NOTHING IS MENDED BY IT. The planner counts such a leg as one
 * inside the standoff, and the page says so (channelLaneRoute, and passage.js keepStandoff, planNogoRoute, routePlan).
 *
 * `opts.ask` (gateUnclear's, and the search's of the leg to a cell): the legs that do not pass are listed (`bad`),
 * and nothing is spliced.
 *
 * @returns {{route:Array, abandoned:boolean, splices:number, unclear:number, unclearM:?number, bad:number[]}}
 *   `unclear`: the legs of the route handed back that do not pass the gate's law - 0 for a route the gate kept,
 *   counted for a fallback. `unclearM`: the clearance those legs do not keep (gateUnclear's `m`), null with none.
 *   `bad`: under `opts.ask`, the legs listed (leg i runs route[i - 1] -> route[i]); else empty.
 */
export function gateLegClear(route, fallback, frame, ko, buf, opts = {}) {
  if (!route || route.length < 2) return { route, abandoned: false, splices: 0, unclear: 0, unclearM: null, bad: [] };
  const ask = opts.ask === true;
  const start = route[0], goal = route[route.length - 1];
  // Asked ONCE, and they are the whole of the exemption's warrant - see the note above.
  const startIn = blocked(frame.toEN(start), ko, buf);
  const goalIn = blocked(frame.toEN(goal), ko, buf);
  const out = route.slice();
  const STEP = Math.max(0.25, buf / 6);
  const pts = (A, B) => {
    const a = frame.toEN(A), b = frame.toEN(B), n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n) / STEP));
    return Array.from({ length: n + 1 }, (_, k) => ({ e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n }));
  };
  // every point of her route from the start to out[j] (from out[j] to the goal) is blocked
  const allBlocked = (P, Q) => pts(P, Q).every((q) => blocked(q, ko, buf));
  const inLead = (j) => { for (let k = 1; k <= j; k++) if (!allBlocked(out[k - 1], out[k])) return false; return true; };
  const inTrail = (j) => { for (let k = j + 1; k < out.length; k++) if (!allBlocked(out[k - 1], out[k])) return false; return true; };
  // the leg out[i-1] -> out[i] is clear but for the blocked run it begins in at a blocked start, or
  // ends in at a blocked goal, no nearer what blocks it than that endpoint is (`clearOf`: the
  // largest radius clear round a point, to 0.05 m)
  const clearOf = (p) => { let lo = 0, hi = buf; for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (blocked(p, ko, m)) hi = m; else lo = m; } return lo; };
  const S0 = frame.toEN(start), G0 = frame.toEN(goal);
  const sNear = startIn ? clearOf(S0) - buf / 4 : 0, gNear = goalIn ? clearOf(G0) - buf / 4 : 0;
  // ⚠ ... AND NEVER UNDER END_CLEAR_M, ASKED OF THE WHOLE RUN (the review of 2026-11-29, its 59; 2026-12-11). The run was
  // asked at its samples alone, a sixth of the buffer apart, and with no floor - a start nearer than a quarter of the
  // buffer, nothing at all - so a first leg legPath had led out 0.645 m off, which the smoothing then moved, shipped
  // 0.0068 m off the pier (24 of 1,576 Go-To first legs nearer than the rule, the worst 0.8 mm). The run is the leg's
  // stretch from the endpoint to its first sample clear at the buffer, asked as legPath's `ends` ask theirs: clearButEnds
  // at the endpoint's endClearEN, exact to LEG_SLACK_M - the same law, run again on what the smoothing made.
  const sRun = startIn ? Math.max(END_CLEAR_M, sNear) : 0, gRun = goalIn ? Math.max(END_CLEAR_M, gNear) : 0;
  // ⚠⚠ ... AND ONLY WHAT BLOCKS THE ENDPOINT ITSELF IS LET OFF (2027-01-02, item 54 of the plan of 2027-01-01). The run
  // was asked at the endpoint's radius against everything, so the blocked water of any feature that touched her own
  // was hers too. Behind a picket of piles closed to the pier at both ends, a berth 1 m off the pier was led 83 m
  // along the pier's face and out past the end pile, 0.47 m off it with a 3 m buffer, and the gate passed the leg.
  // A run is now asked twice. Against everything, at the endpoint's radius, as it was. And against the model less
  // the features that block the endpoint itself (keepouts.js lessBlockers), at the whole margin: the pier she lies
  // alongside is let off, the pile down its face is not. The launch grant draws the same line for the guard
  // (berth.js grantedFeatures), so the way out the planner lays is one the guard will let her sail.
  // BY FEATURE, NOT BY DISTANCE: the whole of a feature she lies inside the margin of is let off, its far end too.
  // A start 11 m off a long shore inside a 19.5 m standoff leaves that shore's water 51 m along it, and a rule that
  // let off only what lies near her would turn her square out of it (the note on the 2 x buf cap, above).
  let lessS = null, lessG = null;
  const othersS = () => lessS || (lessS = lessBlockers(ko, S0, buf));
  const othersG = () => lessG || (lessG = lessBlockers(ko, G0, buf));
  // ... and in a gate whose margin stands above the law the route has already passed (the
  // standoff's re-gate, `opts.floor` the buffer), the run may come as near as that law: asked
  // there no nearer than the endpoint less a quarter of the standoff, a start 10.8 m off land
  // whose leg came in to 4.9 m was spliced into a 3 m dog-leg and a 101 degree turn.
  const lowFloor = opts.floor != null && opts.floor < buf;
  // ⚠⚠ ... AND THE FLOOR'S OWN GATE ASKS IT (2027-01-02, item 54 of the plan of 2027-01-01). The run was asked to be
  // clear at the floor with nothing let off, so a start INSIDE the floor - a vessel at a berth inside the buffer, in a
  // set - had no leg this gate could pass. It spliced the run, then the patch, until the cap gave the route up, and
  // for every such departure the search's own route shipped. Each leg in a run is now asked as the floor's own gate
  // asks it, of the route as it stands (`underFloor`, asked again after a splice). A start outside the floor is asked
  // what it was: its leg clear at the floor. One inside it is led out as the buffer's gate leads her out: no nearer
  // what blocks her than she lies, less a quarter of the floor, and clear at the floor from where that water ends.
  let under = null;
  const underFloor = (i) => {
    if (!under) under = new Set(gateLegClear(out, null, frame, ko, opts.floor, { ask: true }).bad);
    return under.has(i);
  };
  // the search's own way from (near) A to (near) B, joined to them by clear legs, or null
  const fbEN = (fallback || []).map((p) => frame.toEN(p)), fbCum = fbEN.length > 1 ? cumEN(fbEN) : null;
  const lenLL = (r) => { let L = 0; for (let k = 1; k < r.length; k++) L += frame.distTo(r[k - 1], r[k]); return L; };
  const viaFallback = (A, B) => {
    if (!fbCum) return null;
    const sa = projectEN(fbEN, fbCum, frame.toEN(A)).s, sb = projectEN(fbEN, fbCum, frame.toEN(B)).s;
    if (!(sb > sa)) return null;
    const atS = (s) => {
      let k = 1;
      while (k < fbEN.length - 1 && fbCum[k] < s) k++;
      const a = fbEN[k - 1], b = fbEN[k], L = fbCum[k] - fbCum[k - 1] || 1, t = Math.max(0, Math.min(1, (s - fbCum[k - 1]) / L));
      return frame.fromEN(a.e + (b.e - a.e) * t, a.n + (b.n - a.n) * t);
    };
    const pts = [atS(sa)];
    for (let k = 1; k < fbEN.length - 1; k++) if (fbCum[k] > sa && fbCum[k] < sb) pts.push(fallback[k]);
    pts.push(atS(sb));
    if (frame.distTo(pts[pts.length - 1], B) < 0.5) pts.pop();          // (B is put back by the splice)
    if (pts.length && frame.distTo(A, pts[0]) < 0.5) pts.shift();
    if (!pts.length || !legClear(A, pts[0], frame, ko, buf) || !legClear(pts[pts.length - 1], B, frame, ko, buf)) return null;
    return { pts, len: sb - sa };
  };
  const exempt = (i) => {
    // (and never a leg that CROSSES a charted edge - the 2026-10-16 review, finding 1: the run out of a berth 0.8 m off
    // a pier drawn as a line was exempt across it, its samples 0.5 m apart never nearer the line than the start was)
    if (legCrosses(out[i - 1], out[i], frame, ko)) return false;
    const s = pts(out[i - 1], out[i]), bl = s.map((q) => blocked(q, ko, buf)), last = s.length - 1;
    const fromS = startIn && bl[0] && inLead(i - 1), toG = goalIn && bl[last] && inTrail(i);
    let lo = 0, hi = last;
    if (fromS) while (lo <= hi && bl[lo]) lo++;
    if (toG) while (hi >= lo && bl[hi]) hi--;
    if (lo === 0 && hi === last) return false;                           // in neither run
    const LL = (k) => frame.fromEN(s[k].e, s[k].n);
    // each run asked whole at its endpoint's radius (see sRun): only her own start (goal) may lie within it, where she
    // touches what blocks it (clearButEnds' own run) - and in a gate given a floor, as the floor's own gate asks the leg
    // (and the features that do not block that endpoint keep the margin along its run: othersS, othersG)
    if (lowFloor) { if (underFloor(i)) return false; }
    else {
      const toS = LL(Math.min(lo, last)), fromG = LL(Math.max(hi, 0));
      if (lo > 0 && !(clearButEnds(out[i - 1], toS, frame, ko, sRun, i === 1, false) && legClear(out[i - 1], toS, frame, othersS(), buf))) return false;
      if (hi < last && !(clearButEnds(fromG, out[i], frame, ko, gRun, false, i === out.length - 1) && legClear(fromG, out[i], frame, othersG(), buf))) return false;
    }
    if (lo > hi) return true;                                            // all of it is
    return legClear(LL(lo), LL(hi), frame, ko, buf);
  };
  let splices = 0;
  const bad = [];
  // THE ROUTE IS GIVEN UP: the fallback ships, its legs asked and counted, with nothing mended (gateUnclear).
  const giveUp = () => {
    const u = gateUnclear(fallback, frame, ko, buf, opts);
    return { route: fallback.slice(), abandoned: true, splices, unclear: u.legs.length, unclearM: u.m, bad: [] };
  };
  for (let i = 1; i < out.length;) {
    if (legClear(out[i - 1], out[i], frame, ko, buf)) { i++; continue; }
    if ((startIn || goalIn) && exempt(i)) { i++; continue; }
    if (ask) { bad.push(i); i++; continue; }
    if (++splices > 20) return giveUp();
    let j = i;
    while (j < out.length - 1 && !legClear(out[j], out[j + 1], frame, ko, buf)) j++;
    // ⚠ A PATCH OUT OF HER BLOCKED START (OR INTO HER BLOCKED GOAL) IS ROUTED AT THAT ENDPOINT'S
    // OWN EXEMPT RADIUS (`sNear` / `gNear`, no nearer than `opts.floor`, the buffer), not at the
    // full margin: there legPath snaps the endpoint to a free cell, often behind it, and in a
    // 19.5 m standoff the patch hooked round its start - 157 degrees 14 m out, 172 at a goal. At
    // the buffer the floor is the margin, and nothing changes.
    const floor = Math.min(buf, opts.floor ?? buf);
    const fromStart = startIn && inLead(i - 1), toGoal = goalIn && j === out.length - 1;
    const pr = Math.max(floor, Math.min(buf, fromStart ? sNear : buf, toGoal ? gNear : buf));
    let patch = legPath(out[i - 1], out[j], frame, ko, pr);
    if (!patch) return giveUp();
    // (and knot-pruned at that radius: the router's first point, its start cell's middle, can lie
    // 3 m behind her, a 101 degree turn the prune at the margin cannot cut - from inside the
    // margin no corner is clear at it)
    if (pr < buf) patch = pruneStitch([out[i - 1], ...patch], frame, ko, pr).slice(1);
    // ⚠ A PATCH IS BOUNDED BY THE WAY THE SEARCH ITSELF WENT. Two lane points 89 m apart, a
    // leg between them inside a 19.5 m standoff, and the patch went round the land: 10.6 km,
    // and a 2.4 km Go-To shipped as 12.5 km, 550 m behind its start. Where a patch is longer
    // than GATE_PATCH_RATIO times the search's own way between the same two points (plus
    // GATE_PATCH_SLACK_M), that way is spliced instead, joined to them by clear legs - or,
    // where it cannot be, the lane is given up for the search's route, as when no patch is
    // found at all.
    const fb = viaFallback(out[i - 1], out[j]);
    const plen = lenLL([out[i - 1], ...patch]), ref = fb ? fb.len : frame.distTo(out[i - 1], out[j]);
    if (plen > GATE_PATCH_RATIO * ref + GATE_PATCH_SLACK_M) {
      if (!fb) return giveUp();
      patch = [...fb.pts, out[j]];
    }
    out.splice(i, j - i + 1, ...patch);
    under = null;                                    // (the floor's law is asked of the route as it stands)
    // (the loop goes on from the patch's own first leg - see the note above)
  }
  return { route: out, abandoned: false, splices, unclear: bad.length, unclearM: null, bad };
}

/**
 * THE LEGS OF A ROUTE THAT DO NOT PASS THE GATE'S LAW at `buf`, with nothing mended: leg i runs route[i - 1] ->
 * route[i]. What gateLegClear asks of a fallback it ships, and what a caller that prunes that fallback asks of the
 * route it ships itself (channelLaneRoute, passage.js keepStandoff).
 *
 * It is the gate's own law, leg for leg, with a floor (`opts.floor` under `buf`: the standoff's re-gate, the buffer
 * its floor) or with none: a leg the gate would splice is a leg listed. With a floor, a leg in the run out of a
 * blocked start (into a blocked goal) passes where the floor's own gate passes it and the rest of it is clear at
 * `buf`. Her own berth is not news: a leg that leaves it as the buffer's gate would let it is not listed.
 *
 * @returns {{legs:number[], m:?number}}  `legs`: every leg listed. `m`: THE CLEARANCE THEY DO NOT KEEP - the floor
 *   where one of them does not pass the floor's own law, else `buf`; null where none is listed. It is what the
 *   page tells the operator, so it is said here, where both answers can be asked for, and handed on as it is.
 */
export function gateUnclear(route, frame, ko, buf, opts = {}) {
  if (!route || route.length < 2) return { legs: [], m: null };
  const floored = opts.floor != null && opts.floor < buf;
  const legs = gateLegClear(route, null, frame, ko, buf, floored ? { ask: true, floor: opts.floor } : { ask: true }).bad;
  const under = floored ? gateLegClear(route, null, frame, ko, opts.floor, { ask: true }).bad : [];
  return { legs, m: under.length ? opts.floor : legs.length ? buf : null };
}


/**
 * The whole pipeline: the buoy-pair lane and the unmarked lane as they always were, the
 * marks in water the chart does not ride, the chart's own lane over the water it does, the
 * buoyed reach between single marks where the chart draws none, then smooth, then the gate,
 * then the knot prune - run on the route with the reach lane and, where that lane was used,
 * on the route without it (`finish`).
 *
 * THE CHART COMES FIRST BY GOING LAST (2026-10-04, "any given ASV should recognize a channel
 * from the ENC before relying on buoy placement"). `chartOwnership` decides once which
 * samples the chart's lane rides; the marks stage leaves those marks to it; and
 * `chartedChannelLane` overrides those samples last, whatever the pair lane or the banks
 * made of them, leaving every other vertex - the pair lane's, the banks', the marks' runs -
 * where it was laid. Where the chart's lane declines water (a wide fairway, a basin), the
 * stages before it lane her there as they always did: nothing stands down for it.
 *
 * THE KNOT PRUNE LIVES IN THE PRODUCER. A gate SPLICE SEAM can fold a reversal
 * knot — the patch rejoins the lane a few meters BEHIND where it left, and the
 * shipped route then demands a ~180° turn in less water than any hull can turn
 * in. Flown at Lewes as a full 360° orbit at the mouth of Roosevelt Inlet.
 * Pruning here means every consumer inherits it, the same producer-not-consumers
 * rule as the gate itself. The marks' runs are KEPT through it (`keep`).
 *
 * @returns {{route:Array, lane:boolean, partial:boolean, how:object, marks:Array, keep:Array}}
 *   `partial` = a lane was ridden but NOT over every channel this route ran along, the
 *   chart's lane was not delivered over some of the water it owns, or a mark was left on the
 *   wrong hand. `how` says which: `pairs`, `charted`, `narrow`, `reach`, the count of `marks`
 *   kept and wrong, `chartedShortM` (owned water crossed left of its middle) and `gaps` (the
 *   part of `partial` that is not about a mark). `marks` is `markPassRoute`'s own list, for a
 *   caller that changes the route afterwards and has to count again (`marksKept`); `keep` the
 *   runs' pass points (their ends give way), for the same caller's own knot prune; and
 *   `withoutReach` (where the reach lane was kept) the route without it and its own pass
 *   points, for a caller that re-gates the route to ask again whether the lane is kept there
 *   (passage.js keepStandoff).
 */
export function channelLaneRoute(pathLL, frame, ko, buf, opts = {}) {
  // ⚠ `opts.lane === false` RUNS THE PIPELINE WITHOUT RULE 9, and that is not the
  // same as not calling this function. Andy, 2026-08-31: "while running various
  // survey patterns the rule should not be considered" - but the four stages after
  // the lane are nothing to do with Rule 9 and a pattern needs every one of them:
  // smoothTrack thins the route, gateLegClear RE-CHECKS EVERY LEG against the
  // keep-out model, and pruneStitch removes the reversal knots a gate splice can
  // fold in (the seam that once sent the boat a 176-degree turn in 4.5 m). Skipping
  // the call to avoid the lane would silently drop a safety re-check to buy a legal
  // correction, so the lane is what gets skipped instead.
  const laneWanted = opts.lane !== false;
  // ⚠ `opts.charted === false` and `opts.marks === false`: A MANEUVER IS LANED AS IT ALWAYS
  // WAS. A way round a contact, a way back onto a line and a way back onto station are a few
  // hundred meters of avoidance, not a passage up a channel: neither bulged toward a charted
  // channel's starboard quarter nor sent off to a buoy half a kilometer away. With both off
  // this is the pipeline of 2026-10-02 but for the gate's own law, which no lane owns and every
  // route shares: the water she is led out of (or into) at a blocked endpoint, the patch at its
  // own radius and bounded by the search's way, and no leg into a snapped endpoint through a
  // keep-out (gateLegClear, legPath, 2026-10-04). (passage.js sets them; nothing else does.)
  const chartOn = laneWanted && opts.charted !== false;
  const marksOn = laneWanted && opts.marks !== false;
  const marked = laneWanted ? buoyChannelLane(pathLL, frame, ko, buf)
                            : { path: pathLL, used: false };
  const unmarked = laneWanted ? narrowChannelLane(marked.path, frame, ko, buf, opts)
                              : { path: marked.path, used: false };
  // ⚠ IN A SET THE CHART'S LANE POINTS ARE LAID CLEAR OF THE GUARD'S STANDOFF where the channel
  // has one right of its middle, as the marks' runs are: laid at the buffer, its legs came 16
  // times inside a 19.5 m standoff where the banks' lane's came twice, and every one was the
  // standoff re-gate's to splice (see gateLegClear). Where it has none, at the buffer as before:
  // eased toward the search's path instead, she was taken left of the middle.
  const clr = Math.max(buf, opts.standoffM || 0);
  // (`opts.giveWay`: the marks the chart's lane gives way to - CHART_GIVE_WAY_M, THE BUOY'S HAND IS THE FINAL CHECK, below)
  const own = chartOn ? chartOwnership(unmarked.path, frame, ko, buf, pathLL, clr, { giveWay: opts.giveWay }) : null;
  const passed = marksOn
    ? markPassRoute(unmarked.path, frame, ko, buf, { standoffM: opts.standoffM, laned: marked.laned, own })
    : { path: unmarked.path, used: false, marks: [], keep: [] };
  const keep0 = passed.keep || [];
  const charted = chartOn
    ? chartedChannelLane(passed.path, frame, ko, buf, { hold: keep0, own: passed.used ? null : own, base: pathLL, clr, giveWay: opts.giveWay })
    : { path: passed.path, used: false, own: null };
  // THE BUOYED REACH (2026-10-05): where those marks buoy a channel the chart does not draw, she
  // rides its starboard side between them. Laid LAST, on the path the chart's lane left, and
  // held in the water that lane rides to that lane's own line (`owns`: within a step of a
  // sample it owns, where it put it, how far short of its line it left her) - so the chart's
  // lane is handed exactly the path it always was. (Laid before it, this lane shifted the
  // chart's samples 10 m along her route, and a fairway's end that had been held to and eased
  // off past was eased off 140 m inside.)
  const owns = (() => {
    const O = charted.used ? charted.own : null;
    if (!O) return null;
    const Q = [];
    for (let i = 0; i < O.N; i++) {
      if (!O.own[i]) continue;
      const e = charted.E ? charted.E[i] : 0;
      Q.push({ p: O.at(i, e), slack: Math.max(0, O.T[i] - e) });
    }
    return (p) => {
      let best = null, bd = O.STEP + 1;
      for (const q of Q) { const d = Math.hypot(q.p.e - p.e, q.p.n - p.n); if (d <= bd) { bd = d; best = q; } }
      return best ? best.slack : null;
    };
  })();
  // (laid with `hold`: the hazards the route that ships found an earlier laying grazing - see the judging, below)
  // NATURAL CHANNELS (2026-12-02, buoyedReachLane `natural`) where the caller asks for them (`opts.natural === true`:
  // passage.js's wrapper does, by the operator's Route rules) and on a passage only - a maneuver is laned as it always
  // was. Not asked, every lane here is the lane of 2026-12-01 exactly.
  const naturalOn = marksOn && chartOn && opts.natural === true;
  const layReach = (hold, natural, noNatural, noReach) => (marksOn
    ? buoyedReachLane(charted.path, frame, ko, buf, { marks: passed.marks, owns, standoffM: opts.standoffM, rockModel: opts.rockModel, hold, natural, noNatural, noReach })
    : { path: charted.path, used: false });
  // (a run the reach lane moved is no longer a run: only the vertices still on her path are kept)
  const onPathOf = (rc) => {
    if (!rc.used) return () => true;
    const pe = rc.path.map((p) => frame.toEN(p));
    return (q) => pe.some((p) => Math.hypot(p.e - q.e, p.n - q.n) < 0.3);
  };
  const stubs = marksOn || chartOn;                          // (see pruneStitch: a maneuver prunes as it did)
  // The smoothing, the gate and the knot prune, and the marks counted on what comes out.
  const finish = (path, keepV, passV) => {
    const g = gateLegClear(smoothTrack(path, frame, ko, buf, { keep: keepV }), pathLL, frame, ko, buf);
    const clean = pruneStitch(g.route, frame, ko, buf, { keep: passV, stubs });
    // (a fallback the gate shipped with a leg that does not pass: asked again of what the prune left, which ships -
    //  the prune drops a corner only where the leg across it is clear, so it can take such a leg away and add none)
    const unclear = g.unclear > 0 ? gateUnclear(clean, frame, ko, buf) : { legs: [], m: null };
    return { g, clean, unclear, mk: marksKept(clean, frame, passed.marks) };
  };
  // ⚠ AND THE REACH LANE IS KEPT ONLY WHERE THE ROUTE THAT SHIPS IS NO WORSE FOR IT: no mark on
  // its wrong hand that the route without it has right, no lane the gate had to abandon, no
  // lateral mark of ANY kind between the two routes (a mark with no hand read is counted by
  // nobody, and the lane has carried her across it), and no turn over the marks stage's own
  // limit for a kept vertex that the route without it does not have. The lane's own cone is
  // there to see that none of this happens; the smoothing, the gate and the prune come after
  // it and may round or splice what it laid, so it is asked of the route.
  //   (Mark by mark, not by the count: a lane that put one mark wrong and another right would
  // pass a comparison of counts. And where the lane is kept, the route without it goes back
  // with it (`withoutReach`), for a caller that re-gates the route at the standoff to ask
  // again of the route IT ships - passage.js keepStandoff.)
  //   (... NOR, WHERE A NATURAL CHANNEL MOVED HER (`nat`), AN OFFSHORE MARK INSIDE ITS BERTH that the route without
  // the lane gives its berth: `inside`. The lane's own limit holds that berth - buoyedReachLane, AN OFFSHORE MARK ITS
  // WHOLE BERTH - and this asks it of the route that ships. The review, 2026-12-03.)
  const worseAt = (laned, without, nat) => {                 // (the mark: null where the laned route is no worse)
    const a = markVerdicts(laned, frame, passed.marks), b = markVerdicts(without, frame, passed.marks);
    const v = a.find((v, i) => b[i] && b[i].proper && (!v.proper || (nat && v.inside && !b[i].inside)));
    return v ? v.k.m : null;
  };
  const worseFor = (laned, without) => !!worseAt(laned, without);
  // The route without the reach lane: the same for every laying of it, so finished once and only when asked for.
  let plainFin = null;
  const plainOf = () => (plainFin || (plainFin = finish(charted.path, keep0, passed.pass || keep0)));
  // JUDGED: {ok, other, grazed, fin, keep, pass, plain, at}. `grazed` are the hazards the laid lane passes nearer than
  // its floor by more than the slack; `other`, any of the other reasons it is not kept - those are never answered
  // locally; `at`, where the fault is (EN: the mark left wrong or lain across, the new turn's vertex, the lane's point
  // nearest what it grazes - null where the gate abandoned it, which is nowhere in particular).
  const judge = (rc) => {
    const onPath = onPathOf(rc);
    const keep = keep0.filter(onPath), pass = passed.pass ? passed.pass.filter(onPath) : keep;
    const fin = finish(rc.path, keep, pass);
    if (!rc.used) return { ok: false, other: true, grazed: [], fin, keep, pass, plain: null, at: null };
    const plain = plainOf();
    const A = plain.clean.map((p) => frame.toEN(p)), B = fin.clean.map((p) => frame.toEN(p));
    const between = A.concat(B.slice().reverse());              // (the water the lane moved her across)
    // (a mark NO count speaks for - no number, a junction mark: a counted one is judged mark by mark
    // above, and asked here as well, every lane that put a counted mark RIGHT lay across it and
    // was vetoed: green 15, seed 2194, shipped on her wrong hand for it)
    const counted = new Set(markVerdicts(fin.clean, frame, passed.marks).map((v) => v.k.m));
    const crossedAt = uniqueMarks(ko.marks).find((m) => !counted.has(m) && pinp(m, between)) || null;
    const crossed = !!crossedAt;
    // ⚠ AND NO NEARER A HAZARD THAN ITS OWN FLOOR - BY MORE THAN THE BUFFER OR 3 M - THAN THE ROUTE WITHOUT IT.
    // The lane lays its points at least clr + STANDOFF off what bounds it; the smoothing that follows
    // rounds the V the lane makes round a rock and can cut inside that - a rock 15 m off her path
    // was passed 6.2 m off (the lane's floor 9 m, the route without it 17.5). (By more than the
    // buffer or 3 m, the less: where the search's own route is already inside the floor - near
    // land at a route's end - the two differ by a meter or two for reasons that are not the lane's;
    // over the cached real search paths the most was 2.5 m.)
    const floorM = Math.max(buf, opts.standoffM || 0) + Math.max(buf + 2, 6), slackM = Math.min(buf, 3);
    const dense = (t) => {
      const o = [];
      for (let i = 1; i < t.length; i++) {
        const a = t[i - 1], c = t[i], L = Math.hypot(c.e - a.e, c.n - a.n), n = Math.max(1, Math.ceil(L / 2.5));
        for (let k = 0; k < n; k++) o.push({ e: a.e + (c.e - a.e) * k / n, n: a.n + (c.n - a.n) * k / n });
      }
      if (t.length) o.push(t[t.length - 1]);
      return o;
    };
    const dA = dense(A), dB = dense(B);
    const one = (f) => (f.ring ? { polys: [f], lines: [], points: [] } : f.pts ? { polys: [], lines: [f], points: [] } : { polys: [], lines: [], points: [f] });
    const bbOfF = (f) => f.bb || { x0: f.e - (f.r || 0), x1: f.e + (f.r || 0), y0: f.n - (f.r || 0), y1: f.n + (f.r || 0) };
    const nearest = (pts, f, cap) => {
      const bb = bbOfF(f), K1 = one(f);
      let m = cap;
      for (const q of pts) if (inBB(q, bb, m)) m = Math.min(m, clearanceM(q, K1, m));
      return m;
    };
    const walls = [...(ko.polys || []), ...(ko.lines || []), ...(ko.points || []).filter((q) => !markNotWall(q))];
    // (... and a rock abeam of a natural channel at that channel's berth: buoyedReachLane `wide`, NATURAL_BERTH_M)
    const floorOf = (f) => (rc.rocks && rc.rocks.has(f)
      ? (rc.wide && rc.wide.has(f) ? Math.max(rc.rockFloor, NATURAL_BERTH_M) : rc.rockFloor) : floorM);
    const grazed = [];
    for (const f of walls) {
      // (a rock at its own floor: the lane passes it, either side, at that - `rockModel`)
      const fl = floorOf(f);
      const dl = nearest(dB, f, fl);
      if (!(dl < fl - 0.5)) continue;
      if (dl < nearest(dA, f, fl + slackM + 1) - slackM) grazed.push({ f, r: fl });
    }
    // ⚠ AND IN A NATURAL CHANNEL, ITS BERTH - OF THE ROUTE THAT SHIPS (NATURAL_BERTH_M; the second review, 2026-12-03).
    // The natural lane lays her line that berth off everything that is the bank to it on her starboard hand
    // (buoyedReachLane: AND IN A NATURAL CHANNEL, NO NEARER ANYTHING ON HER STARBOARD HAND), and nothing asked it of the
    // route: the smoothing rounded the foot of an ease back toward a pile the line had been laid 50 m off, and she
    // shipped 46.0 m off it where her route without the lane passes it 55.0 - and a pier her route passes 48.1 m off,
    // 42.7. So it is asked twice, of whatever is the bank to the lane (a rock's berth is its floor's, above: `wide`):
    //   - OF THE LINE, where the natural lane moved her (`rc.berth`, `moved`): no nearer than the berth, measured every
    //     way from her and not across her beam alone, as the lane's rays read it;
    //   - OF THE ROUTE, in the water that lane moved her (within its smoothing's reach of a sample it moved: `near`):
    //     no nearer than the berth - or than her route without the lane passes it THERE, or the line was laid THERE,
    //     where either is less - by more than the slack a floor is asked with.
    // One that is, is a graze like any other: the lane is laid again held further off it (`hold`, by degrees: `berth`),
    // and where that does not answer it the natural stretch is left out (below).
    //   (THE ROUTE AS THIS STAGE FINISHES IT. On a passage, passage.js keepStandoff re-gates it at the standoff
    // afterwards and asks the marks again, not this berth: a limit, written down there and in the README.)
    //   (THERE, not anywhere: a bank is one keep-out the length of the river, and her route without the lane passes it
    // close somewhere - at the berth she left. And the line as well as that route: where the lane did not move her the
    // two routes differ by what the smoothing makes of the same water twice - a pier her own path passes 29 m off was
    // passed 43.6 m off by the one and 38.1 by the other - and that is not the lane's.)
    if (rc.berth && rc.berth.length) {
      const R = NATURAL_BERTH_M, C = Math.max(25, rc.berthStep || 25);
      const cellOf = (e, n) => (Math.floor(e / C) + 32768) * 65536 + Math.floor(n / C) + 32768;
      const cells = new Map();
      for (const b of rc.berth) { if (!b.near) continue; const k = cellOf(b.e, b.n); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(b); }
      // (the route's points in that water, each with her starboard hand there: the nearest such sample's, within a step)
      const natPts = [];
      if (cells.size) for (const q of dB) {
        let best = null, bd = C;
        for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) {
          const L = cells.get(cellOf(q.e + a * C, q.n + c * C));
          if (L) for (const b of L) { const d = Math.hypot(b.e - q.e, b.n - q.n); if (d <= bd) { bd = d; best = b; } }
        }
        if (best) natPts.push({ e: q.e, n: q.n, sb: best.sb });
      }
      const movedAt = rc.berth.filter((b) => b.moved);
      // (a polyline's nearest point to `q`: her route without the lane there, and her line as the lane laid it)
      const laid = rc.path.map((p) => frame.toEN(p));
      const footOf = (poly, q) => {
        let bd = Infinity, at = poly[0];
        for (let i = 1; i < poly.length; i++) {
          const a = poly[i - 1], b = poly[i], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy;
          const t = l2 > 0 ? Math.max(0, Math.min(1, ((q.e - a.e) * dx + (q.n - a.n) * dy) / l2)) : 0;
          const e = a.e + t * dx, n = a.n + t * dy, d = Math.hypot(q.e - e, q.n - n);
          if (d < bd) { bd = d; at = { e, n }; }
        }
        return at;
      };
      const had = new Set(grazed.map((q) => q.f));
      if (natPts.length || movedAt.length) for (const f of walls) {
        if (had.has(f) || (rc.rocks && rc.rocks.has(f))) continue;
        const bb = bbOfF(f), K1 = one(f);
        // (on her starboard hand there: moved to starboard, she closes nothing to port of her)
        const stbd = (q, c) => { const d = Math.min(5, c / 2); return clearanceM({ e: q.e + q.sb[0] * d, n: q.n + q.sb[1] * d }, K1, R + 5) < c; };
        let worst = null;
        for (const q of movedAt) {
          if (!inBB(q, bb, R)) continue;
          const c = clearanceM(q, K1, R);
          if (c < R - 0.5 && stbd(q, c) && (!worst || R - c > worst.short)) worst = { short: R - c, c, q };
        }
        for (const q of natPts) {
          if (!inBB(q, bb, R)) continue;
          const c = clearanceM(q, K1, R);
          if (!(c < R - 0.5) || !stbd(q, c)) continue;
          const short = Math.min(R, clearanceM(footOf(A, q), K1, R + 1), clearanceM(footOf(laid, q), K1, R + 1)) - slackM - c;
          if (short > 0 && (!worst || short > worst.short)) worst = { short, c, q };
        }
        // (held off it by the berth, the line's own ease, and what the route cut this time)
        if (worst) grazed.push({ f, r: R + NATURAL_BERTH_EASE_M + (R - worst.c), berth: true, at: { e: worst.q.e, n: worst.q.n } });
      }
    }
    // (a turn is the lane's where the route without it has none as sharp near it: compared as
    // whole-route maxima, a 57 degree S-turn the lane laid beside Seavey Island shipped because
    // the route without it turned 75 degrees 3.4 km away)
    const wrongAt = worseAt(fin.clean, plain.clean, !!rc.natural), turnAt = newLaneTurnAt(A, B);
    const abandoned = fin.g.abandoned && !plain.g.abandoned;
    const other = !!wrongAt || abandoned || crossed || !!turnAt;
    // (where: a graze's own is the lane's point nearest the hazard)
    const nearOf = (f) => { const K1 = one(f); let m = Infinity, at = null; for (const q of dB) { const d = clearanceM(q, K1, 200); if (d < m) { m = d; at = q; } } return at; };
    const at = abandoned ? null : wrongAt || crossedAt || turnAt || (grazed.length ? grazed[0].at || nearOf(grazed[0].f) : null);
    // (and WHAT it is, in the same order, for the Intent card - ONE STRETCH AT FAULT, REACH_DROP_ROUNDS: the mark's name
    //  where the fault is a mark)
    const why = abandoned ? 'abandoned' : wrongAt ? 'wrong' : crossedAt ? 'crossed' : turnAt ? 'turn' : grazed.length ? 'graze' : null;
    const name = (wrongAt || crossedAt || {}).label || null;
    return { ok: !other && !grazed.length, other, grazed, fin, keep, pass, plain, at: at ? { e: at.e, n: at.n } : null, why, name };
  };
  // ⚠⚠ A GRAZE IS ANSWERED WHERE IT IS (2026-10-08). The lane is laid again HELD OFF what it grazed (buoyedReachLane
  // `hold`) and judged again, up to REACH_HOLD_ROUNDS times; only a lane that still grazes, or fails any other way, is
  // dropped, as before, for the whole route. Dropped whole for one graze, one dock at the Memorial Bridge cost his RTH
  // keep-right past Pierce Island and Henderson Point, 1-2 km on, and in Little Bay, 12 km back up the river.
  //   (... dropped for its STRETCH, since phase 3: below, ONE STRETCH AT FAULT.)
  const layJudged = (natural, noNatural, noReach) => {
    let rc = layReach(null, natural, noNatural, noReach), Jr = judge(rc), hold = [];
    for (let round = 0; round < REACH_HOLD_ROUNDS && rc.used && !Jr.ok && !Jr.other && Jr.grazed.length; round++) {
      // (a round with nothing new to hold would lay the same lane again: the one before it is the last)
      // (... but a natural channel's BERTH grazed again by a keep-out already held for it is new: a bank is one
      //  keep-out the length of the river, and it is held further off by what the route cut this time)
      const fresh = Jr.grazed.filter((q) => !hold.some((h) => h.f === q.f));
      const more = Jr.grazed.filter((q) => q.berth && hold.some((h) => h.f === q.f && h.berth));
      if (!fresh.length && !more.length) break;
      hold = hold.map((h) => { const q = more.find((q) => q.f === h.f); return q ? { ...h, r: h.r + (q.r - NATURAL_BERTH_M - NATURAL_BERTH_EASE_M) + 1 } : h; })
        .concat(fresh);
      const again = layReach(hold, natural, noNatural, noReach);
      if (!again.used) break;
      rc = again; Jr = judge(again);
    }
    return { rc, Jr };
  };
  let { rc: reach, Jr: J } = layJudged(naturalOn);
  // ⚠ A NATURAL CHANNEL COSTS HER NO BUOYED REACH, AND ONE NATURAL STRETCH NO OTHER. The lane is judged whole, and one
  // natural stretch the route that ships is worse for would drop her marked reaches and every other natural channel
  // with it. So it is laid again without the natural ones - the lane of 2026-12-01 exactly - and judged as that; and
  // where THAT is no worse (or lays nothing: the fault is a natural stretch's), again with them less the stretch at
  // fault (buoyedReachLane `noNatural`: the nearest to where the judge found it, `at`), NATURAL_DROP_ROUNDS times - a
  // round that leaves no further stretch out, or none at all in, is the last. The first that is no worse ships.
  //   (Where the lane without them is the worse for a MARKED reach, no natural stretch is tried without: the lane is
  // not kept at all there, as it never was, and every further laying is a second of a plan's time.)
  //   (... and where it is worse for a marked reach, that reach's stretch is left out, below: ONE STRETCH AT FAULT.)
  let cur = { natural: naturalOn };                             // (how the lane in hand was laid)
  if (naturalOn && reach.used && reach.natural && !J.ok) {
    let at = J.at;
    ({ rc: reach, Jr: J } = layJudged(false)); cur = { natural: false };
    if (J.ok || !reach.used) {
      let faults = [], had = 0;
      for (let round = 0; round < NATURAL_DROP_ROUNDS && at; round++) {
        faults = faults.concat([at]);
        const again = layJudged(true, faults);
        if (!((again.rc.dropped || 0) > had) || !again.rc.used || !again.rc.natural) break;
        had = again.rc.dropped;
        if (again.Jr.ok) { reach = again.rc; J = again.Jr; cur = { natural: true, noNatural: faults }; break; }
        at = again.Jr.at;
      }
    }
  }
  // ⚠ ONE STRETCH AT FAULT COSTS HER THAT STRETCH ALONE (REACH_DROP_ROUNDS, 2026-12-04). Where the lane in hand still
  // fails and the judge says where (`at`), it is laid again as it was laid, without the stretch nearest the fault
  // (buoyedReachLane `noReach`), and judged again: the first laying that passes ships, with the stretches left out
  // (`cuts`: where each fault was found, and what it was). None passing, the lane is not kept, as before, and no stretch
  // is said - nothing of the lane ships to have been cut from.
  let cuts = [];
  if (reach.used && !J.ok && J.at) {
    let at = J.at, why = J.why, name = J.name, had = 0, faults = [];
    const tried = [];
    for (let round = 0; round < REACH_DROP_ROUNDS && at; round++) {
      faults = faults.concat([at]);
      const again = layJudged(cur.natural, cur.noNatural, faults);
      if (!((again.rc.cut || 0) > had)) break;                 // (no further stretch near it to leave out)
      had = again.rc.cut; tried.push({ at, why, name });
      if (!again.rc.used) break;                                // (nothing of the lane left)
      if (again.Jr.ok) { reach = again.rc; J = again.Jr; cur = { ...cur, noReach: faults }; cuts = tried; break; }
      at = again.Jr.at; why = again.Jr.why; name = again.Jr.name;
    }
  }
  const out = resultOf(reach, J, cuts);
  // (for a caller that re-gates the route at the standoff and finds a mark wrong there - passage.js keepStandoff: the
  //  lane laid again as it was, without the stretch nearest that mark too, and judged here at the buffer as every laying
  //  is. Null where the lane in hand is not kept, nothing new is left out, nothing is left laid, or the judge does not
  //  pass it.)
  out.relay = (at, why, name) => {
    if (!(reach.used && J.ok) || !at) return null;
    const faults = (cur.noReach || []).concat([{ e: at.e, n: at.n }]);
    const again = layJudged(cur.natural, cur.noNatural, faults);
    if (!((again.rc.cut || 0) > (reach.cut || 0)) || !again.rc.used || !again.Jr.ok) return null;
    return resultOf(again.rc, again.Jr, cuts.concat([{ at: { e: at.e, n: at.n }, why, name: name || null }]));
  };
  return giveWayTo(out);
  // ⚠ THE BUOY'S HAND IS THE FINAL CHECK (2026-12-04, phase 4 of chart first, buoys by role; his calls: a lateral buoy's
  // side is a HARD veto, and where the chart's lane and the buoys disagree she is shifted within the channel to put the
  // buoy on its hand and it is named on the Intent card - else her route as planned ships for that stretch). The marks
  // the chart's lane governs (markPassRoute's `chartHand`) are asked of the route that ships; where one is on its wrong
  // hand the lane is laid again, ONCE, giving way to each (`giveWay`, CHART_GIVE_WAY_M: that water is not the chart's, and
  // there the marks stage brings her past the mark on its proper hand, or her route as planned runs). That laying ships
  // where no mark either route judges is the worse for it - mark by mark, the marks stage's and the chart lane's - and says
  // where the lane gave way (`how.gaveWay`). Else the first ships. Either way a mark still on its wrong hand is said
  // (`how.chartWrong`: PARTIAL, the banner's count of marks not on their proper hand, and the Intent card by name) - never
  // passed unsaid.
  //   ⚠ AND A MARK THE CHART'S LANE GOVERNED IS STILL ASKED ITS HAND ON THE NEW LAYING. Where the marks stage did not take
  // it up there - a safe-water mark with no channel it knows of about it, a mark with land between - the hand the chart's
  // lane read stays on it (`chartHand`), so the route that ships is judged and said by it wherever it ships (keepStandoff,
  // the local tracks, the transit); and `gaveWay` names only a mark the new laying passes on its proper hand. (The first
  // cut named every mark it gave way to: a safe-water buoy left as open water was passed 39 m on its starboard hand, and
  // the card said the marks had set her way past it - the mutants of phase 4's own suite, 2026-12-04.)
  function giveWayTo(first) {
    if (opts.giveWay || !(first.how.chartWrong || []).length) return first;
    const key = (k) => k.m.e + ',' + k.m.n;
    const bad = chartHandVerdicts(first.route, frame, first.marks).filter((v) => !v.proper).map((v) => v.k);
    const again = channelLaneRoute(pathLL, frame, ko, buf, { ...opts, giveWay: bad.map((k) => ({ e: k.m.e, n: k.m.n })) });
    const taken = new Set(again.marks.filter((k) => markCounted(k) || k.chartHand !== undefined).map(key));
    for (const k of first.marks) {
      if (k.chartHand === undefined || !/charted channel/.test(k.skip || '') || taken.has(key(k))) continue;
      const i = again.marks.findIndex((q) => key(q) === key(k));
      const held = { ...(i >= 0 ? again.marks[i] : k), chartHand: k.chartHand, skip: 'in a charted channel (the chart\'s lane gave way to it)' };
      if (i >= 0) again.marks[i] = held; else again.marks.push(held);
    }
    const hands = (r) => {
      const m = new Map();
      for (const v of [...markVerdicts(r.route, frame, r.marks), ...chartHandVerdicts(r.route, frame, r.marks)]) m.set(key(v.k), v.proper);
      return m;
    };
    const b = hands(again);
    for (const [kk, ok] of hands(first)) if (ok && b.get(kk) === false) return first;
    again.how.chartWrong = chartWrongSaid(again.route, frame, again.marks);
    again.partial = again.partial || (again.lane && again.how.chartWrong.length > 0);
    again.how.gaveWay = bad.filter((k) => b.get(key(k)) === true).map((k) => ({ ...frame.fromEN(k.m.e, k.m.n), name: markName(k.m) }));
    return again;
  }
  // What ships, from the lane as it is kept (or not): `reach` and its judgment `J`, and the stretches `cuts` left out.
  function resultOf(reach, J, cuts) {
    let reachUsed = !!reach.used && J.ok, withoutReach = null;
    let fin = J.fin, keep = J.keep, pass = J.pass;
    if (reach.used && !J.ok) {
      fin = J.plain; keep = keep0; pass = passed.pass || keep0;
    } else if (reachUsed && !J.plain.g.abandoned) {
      withoutReach = { route: J.plain.clean, keep: passed.pass || keep0 };
    }
    const { g, clean, mk } = fin;
    const unclear = fin.unclear;                             // (what `finish` asked of a fallback that ships)
    // ⚠ THE KNOT PRUNE KEEPS A RUN'S PASS POINT, NOT ITS ENDS (`pass`) - an end gives way and the
    // pass point never does (markPassRoute). With every vertex kept, a standoff splice that
    // overshot a run's first vertex and turned back onto it shipped a Z: 101 degrees, 12.6 m,
    // 106 degrees; pruned, the marks are counted the same. (The smoothing and the chart's hold
    // keep them all: neither may bend a run.)
    // An abandoned lane ships the pre-lane input, and no claim about it stands (see gateLegClear).
    const ridden = !g.abandoned;
    const ride = ridden && charted.used ? chartedRide(clean, frame, charted.own) : { ownedM: 0, shortM: 0 };
    const short = ride.shortM > Math.max(2 * (charted.own ? charted.own.STEP : 25), 0.05 * ride.ownedM);
    // (and the chart's lane is not CLAIMED where most of the water it owns was crossed short of
    // it: "right of center in the charted channel" over a route that rode 2,225 m of 2,225 m
    // short of it is a claim the operator would have checked - PARTIAL says the rest)
    const used = ridden && (marked.used || charted.used || unmarked.used || reachUsed || mk.kept > 0);
    // A SECOND BUOYED CHANNEL IS NO LONGER RIDDEN DOWN ITS MIDDLE UNSAID: its marks are kept
    // one by one, or the chart's lane rides it. It is still a gap where neither did.
    const sameMark = (a, b) => a.side === b.side && Math.hypot(a.e - b.e, a.n - b.n) < 3;
    const stray = (marked.others || []).filter((sy) => !passed.marks.some((k) => (!k.skip || /charted channel/.test(k.skip))
      && [...(sy.port || []), ...(sy.stbd || [])].some((m) => sameMark(m, k.m))));
    // (and a stretch the reach lane was left out of is a gap: water where she was to keep right and does not - ONE STRETCH
    //  AT FAULT)
    const cutSaid = ridden && reachUsed ? cuts : [];
    const gaps0 = !!marked.patchy || stray.length > 0 || g.splices > 0 || short, gaps = gaps0 || cutSaid.length > 0;
    // ⚠ THE PAIR LANE IS CLAIMED ONLY WHERE IT STANDS. Where every vertex it moved lies in water
    // the chart's lane owns (or eases off past), the line she rides there is the chart's, and
    // "channel lane, centerline to port" was said of buoys 300 m apart round a 200 m fairway
    // whose quarter line she was actually on. AND THE BANKS' LANE THE SAME: a 60 m charted cut
    // between banks 120 m apart was ridden on the chart's quarter line and said as the banks'
    // lane too. (`stands(moved, from)`: some vertex `moved` moved off `from` lies in water the
    // chart does not ride.)
    const stands = (moved, from) => !(charted.used && charted.own && (() => {
      const O = charted.own, base = from.map((p) => frame.toEN(p)), bc = cumEN(base);
      for (const p of moved) {
        const q = frame.toEN(p);
        if (Math.abs(projectEN(base, bc, q).x) < 1) continue;                // not one the lane moved
        let bi = 0, bd = Infinity;
        for (let i = 0; i < O.N; i++) { const d = Math.hypot(O.samp[i].e - q.e, O.samp[i].n - q.n); if (d < bd) { bd = d; bi = i; } }
        if (!(O.own[bi] || O.ramp[bi])) return false;
      }
      return true;
    })());
    const pairsStand = !!marked.used && stands(marked.path, pathLL);
    const narrowStand = !!unmarked.used && stands(unmarked.path, marked.path);
    const reachStand = reachUsed && stands(reach.path, charted.path);
    const reachNat = reachStand && !!reach.natural;             // (a natural channel moved her, and the lane ships)
    const chartedOn = ridden && !!charted.used && ride.shortM <= ride.ownedM / 2;
    // WHAT PLACED THE CHART'S LANE (2026-12-04, phase 4): the rings her owned samples' lane points stand in - a Fairway or a
    // Dredged Area ('channel'), a recommended track's corridor ('track'), a range's ('range'); the banner names each.
    // (... the rings each sample's cross-section was MEASURED on, `ch[i].S` - chartOwnership's setAt: a lane point in a
    //  Fairway beside a track's corridor is the Fairway's, and "right of the recommended track" was said of a lane in the
    //  Fairway with the track 96 m to her starboard - the review of phase 4)
    const chartedBy = (() => {
      if (!chartedOn || !charted.own) return [];
      const O = charted.own, all = chartRings(ko), by = new Set();
      const at = (p, set) => set.filter((c) => inBB(p, c.bb, 0) && pinp(p, c.ring));
      for (let i = 0; i < O.N; i++) {
        if (!O.own[i]) continue;
        const set = (O.ch && O.ch[i] && O.ch[i].S) || all;
        let hit = at(O.at(i, O.T[i]), set);
        if (!hit.length) hit = at(O.samp[i], set);
        // (a route's lane says how she rode it - chartOwnership's `rk`: 'route', 'routeWide', 'deepwater', 'deepwaterWide',
        //  'tss' - 2026-12-04)
        for (const c of hit) by.add(c.src === 'track' || c.src === 'range' ? c.src
          : ROUTE_SRCS.has(c.src) ? (O.rk && O.rk[i]) || c.src : 'channel');
      }
      return ['channel', 'track', 'range', 'route', 'routeWide', 'deepwater', 'deepwaterWide', 'tss'].filter((s) => by.has(s));
    })();
    // (and a mark the chart's lane governs, on its wrong hand on this route: THE BUOY'S HAND IS THE FINAL CHECK, below)
    const chartWrong = chartWrongSaid(clean, frame, passed.marks);
    // ⚠ ... SAID WHETHER OR NOT A LANE MOVED HER (the review of phase 4): beside a track, the chart's lane moving nothing,
    // the marks stage left two greens to the chart's lane and they shipped 31 m on her starboard hand with no lane said
    // and no banner. A mark the chart's lane governs, on its wrong hand, is something to say.
    const said = used || chartWrong.length > 0;
    return {
      route: clean,
      lane: said,
      partial: (gaps || mk.wrong > 0 || chartWrong.length > 0) && said,
      how: { pairs: ridden && pairsStand, charted: chartedOn, chartedBy, chartWrong,
             narrow: ridden && narrowStand, reach: ridden && reachStand && (!reach.natural || !!reach.marked),
             natural: ridden && reachNat, naturalCut: ridden && reachNat && !!reach.naturalCut,
             marks: mk, gaps: gaps && used, chartedShortM: ride.shortM,
             // (each stretch the lane was left out of: where its fault was found, lat/lon, and what it was)
             reachCut: cutSaid.map((c) => ({ ...frame.fromEN(c.at.e, c.at.n), why: c.why, name: c.name })) },
      marks: passed.marks,
      keep: pass,
      stubs,
      chartOwn: ridden && charted.used ? charted.own : null,   // (for a caller that re-gates: chartedRide)
      withoutReach: ridden ? withoutReach : null,              // (... and asks again whether the reach lane is kept)
      reachLaid: !!reach.used,                                 // (the reach lane was laid, kept or not: `how.reach` says if it ships)
      gapsBase: gaps0 && used,                                 // (`how.gaps` but the stretches cut: for keepStandoff, which may not keep it)
      // (the legs of a fallback that ships which the gate's law does not pass, and the clearance they do not keep:
      //  gateUnclear. 0 and null for a route the gate kept)
      unclear: unclear.legs.length, unclearM: unclear.m,
    };
  }
}

// ── The survey's own channel rules ──────────────────────────────────────────

/**
 * SURVEY COVERAGE ONLY: if a survey line SPANS ACROSS a channel, that channel
 * becomes a keep-out so the coverage lines clip out of it.
 *
 * "Spans across" = a line runs OUTSIDE → INSIDE → OUTSIDE again. A survey
 * CONTAINED within the channel excludes nothing — surveying a channel is a
 * normal thing to be asked for. The channel is often FRAGMENTED into adjacent
 * polygons, so a sample counts as inside if it is inside ANY of them; internal
 * poly-to-poly boundaries are not crossings.
 *
 * This augments ONLY the coverage clip, never the transit routing.
 */
export function channelSpanKeepouts(src, frame, feats, marks) {
  const chans = channelPolys(frame, feats, marks);
  if (!chans.length) return [];
  const inChan = (p) => {
    for (const c of chans) if (inBB(p, c.bb, 0) && pinp(p, c.ring)) return true;
    return false;
  };
  // THE ATTRIBUTION IS PER LINE, NOT ONE GLOBAL FLAG. This used to compute a
  // single `spans` boolean over every line and then exclude every channel ANY
  // line so much as entered — so a survey whose lines crossed a narrow entrance
  // channel ALSO lost a turning basin it was only ever surveying along the
  // inside of, with the note misattributing it as spanned. The stated rule is
  // "a channel is excluded only if a line CROSSES it": only the lines that
  // themselves span carry the exclusion, and a channel entered solely by
  // contained lines stays surveyable.
  //
  // The span test stays over the UNION of polygons (adjacent fragments of one
  // channel are not crossings), so a spanning line that merely ENDS inside a
  // second channel still excludes it — erring toward exclusion, which is the
  // visible direction: clipped coverage is a note on the card, a wrongly kept
  // line is a survey lane through traffic.
  const spanning = [];
  for (const l of src) {
    const samples = segSamplesEN(l, frame);
    let seenOut = false, inAfterOut = false, outAfterIn = false, inRun = false;
    for (const p of samples) {
      if (inChan(p)) { if (seenOut) inAfterOut = true; inRun = true; } else {
        if (inRun) outAfterIn = true;
        seenOut = true; inRun = false;
      }
    }
    if (inAfterOut && outAfterIn) spanning.push(samples);
  }
  if (!spanning.length) return [];
  const out = [];
  for (const c of chans) {
    let crossed = false;
    for (const samples of spanning) {
      for (const p of samples) {
        if (inBB(p, c.bb, 0) && pinp(p, c.ring)) { crossed = true; break; }
      }
      if (crossed) break;
    }
    if (crossed) out.push({ ring: c.ring, bb: c.bb, kind: 'a navigation channel' });
  }
  return out;
}

/**
 * TURN WATER: a reversal turn may only use channel water the survey's own
 * coverage lines occupy.
 *
 * Channel polygons containing NO sample of any CLIPPED coverage line become
 * keep-outs for the turns and the serpentine ordering — never for routed
 * region-hop transits, which may lawfully cross a channel under the lane.
 *
 * The grant is PER POLYGON and deliberately strict: a wrongly REFUSED turn is a
 * visible straight-hop flag, while a wrongly GRANTED one is a silent excursion
 * into traffic. The rule exists because generated teardrops arced 34 m into the
 * Lewes channel across a charted pile row — piles are charted as POINTS ~60 m
 * apart, so the arc threaded their keep-out disks perfectly lawfully.
 */
export function channelTurnKeepouts(clipped, frame, feats, marks) {
  const chans = channelPolys(frame, feats, marks);
  if (!chans.length) return [];
  const out = [];
  for (const c of chans) {
    let entered = false;
    for (const l of clipped) {
      for (const p of segSamplesEN(l, frame)) {
        if (inBB(p, c.bb, 0) && pinp(p, c.ring)) { entered = true; break; }
      }
      if (entered) break;
    }
    if (!entered) out.push({ ring: c.ring, bb: c.bb, kind: 'a navigation channel' });
  }
  return out;
}

/** A keep-out view with extra polygons folded in, for the survey rules above. */
export const withChannelKeepouts = (ko, extra) =>
  (extra && extra.length ? { ...ko, polys: [...ko.polys, ...extra] } : ko);
