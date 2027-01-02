/* ========================================================================
 * ⚠⚠ ASV OWNS THIS FILE NOW (2026-08-31). DO NOT RE-VENDOR IT.
 *
 * Andy: "stop updating other projects. We concentrate only on ASV Console
 * moving forward. There may be components of other projects that we pull over."
 *
 * So the flow is ONE WAY from here: asv_core is a place to pull FROM, never a
 * place this repo writes back to. The vendor header below is kept for
 * PROVENANCE -- it records where this body came from -- but its instruction is
 * now wrong for this repo, and dangerously so:
 *
 *   ⚠ RUNNING `python tools/vendor.py` IN THE asv_core REPO WOULD OVERWRITE
 *     THIS FILE AND SILENTLY DELETE TWO DELIBERATE CHANGES. If a `--check`
 *     there reports this copy as DRIFTED, that is correct and expected: it has
 *     drifted, on purpose, and here is the whole of it.
 *
 *       1. clearanceM -- the boat's LIVE distance to the keep-out model, which
 *          is the quantity the runtime guard watches. asv_core does not have
 *          it. Covered by tests/clearance_guard.js.
 *       2. hazPassable, and buildKeepouts DROPPING a hazard the chart proves
 *          passable rather than merely zeroing its extent (2026-09-09). The
 *          core still leaves a buffered point behind, which is what split a
 *          survey line beside a rock with 8.8 m of water over it. Covered by
 *          tests/wreck_clearance.js.
 *       3. A FEATURE MAY NAME ITS OWN KIND (2026-09-30): buildKeepouts takes
 *          `f.kind` before nogoKind's role-based one, so the floats skin.js reads
 *          off the depth areas' holes are refused as what they are rather than
 *          as "a dock / pier" NOAA served. Covered by tests/skin_gaps.js.
 *       4. TWO MORE ENFORCEMENT KEYS (2026-09-30): `wreck` drops the charted wrecks
 *          and counts them as `wrecksOff`; `chan` is the survey's channel rules,
 *          read by punchOut. Both default armed. Covered by tests/wreck_clearance.js
 *          and tests/turn_channel.js.
 *       5. A BUOY CORRIDOR YIELDS TO THE CHART (2026-09-30): channelPolys sweeps a
 *          gate's corridor along the channel only until it would touch a charted
 *          dredged area or fairway (`gateSweep`), and a gate whose own line touches
 *          one sweeps nothing. asv_core still sweeps every gate a full gate width
 *          each way. Covered by tests/turn_channel.js.
 *       6. A GATE IS TWO MARKS OF ONE CHANNEL (2026-10-01): pairGates pairs a mark
 *          only with marks of its own channel, by the prefix merge markSystems uses
 *          (now `markRoots`, one rule for both). asv_core pairs the nearest mark of
 *          the other hand whatever channel it marks. Covered by tests/turn_channel.js.
 *       7. A CHARTED CHANNEL SAYS SO, AND SO DOES A BEACON (2026-10-03): channelPolys
 *          marks each fairway and dredged ring `charted`, which the buoy-gate corridors
 *          are not, and buildKeepouts marks a lateral BEACON `fixed`. routing.js rides
 *          the Rule 9 lane across the first by its own polygon, and brings a vessel
 *          close to a buoy she keeps to starboard but never to a beacon. asv_core has
 *          neither flag. Covered by tests/enc_channel.js.
 *       8. THE ASSUMED EXTENT IS 10 m, NOT 50 (2026-10-09, Andy's call, for all four
 *          kinds - rocks, obstructions, wrecks and hulks): DEFAULTS.wreckRadiusM, equal
 *          to state.js's V.WRECK_RADIUS_M. asv_core still assumes 50 m. Covered by
 *          tests/wreck_clearance.js 1b.
 *       9. DEEP WATER FIRST (2026-10-12, Andy's choice): deepKeepouts builds the
 *          MARGIN LAYER - water within 2 m of her floor, a 50 m berth off charted
 *          rocks and shoal soundings - and blocked, clearanceM and blockedInfo
 *          read it where a planner arms it (`ko.deep`), outside its released
 *          stretches (deepReleased). asv_core has neither. Covered by
 *          tests/deep_first.js.
 *      10. A GRID OVER EVERY FEATURE LIST (2026-10-13, Andy: "build the
 *          spatial index for the floor model"): blocked, clearanceM and
 *          blockedInfo read each list through a grid of GRID_CELL_M cells
 *          (nearIn), the same answers from the features that could give
 *          them. asv_core walks every feature. Covered by
 *          tests/keepout_index.js.
 *      11. THE CORPS' RIVER BUOYS ARE NUMBERED (2026-11-23): numberRiverBuoys
 *          gives each unnamed lateral buoy of the river band (enc_river) a
 *          number, a channel and a direction of buoyage (`along`) read off
 *          the river's sailing line, and buildKeepouts keeps those marks out
 *          of `sys` - no pair lane. asv_core has no river band. Covered by
 *          tests/river_marks.js.
 *      12. A MODEL THAT BUILT TO NOTHING CAN SAY SO (2026-12-13): buildKeepouts
 *          returns `classed`, the features it CLASSED as keep-outs under the
 *          enforcement and depth window in force, whatever their geometry
 *          yielded. The page believes an EMPTY model only when that is zero
 *          (asv.html rebuildNogo). asv_core has no such count. Covered by
 *          tests/guard_open_water.js.
 *      13. A SOUNDING PASSES AN AREA AS IT PASSES A POINT (2027-01-01, Andy: "Pass
 *          them over"): hazPassable takes a wreck, an obstruction or a rock
 *          charted as an AREA (HAZ_SOUNDED_AREA) by the points' own test, so
 *          buildKeepouts drops one the chart proves passable and counts it in
 *          `passed`, and deepKeepouts holds as margin water one whose sounding
 *          does not clear the margin too. asv_core keeps every hazard area
 *          whatever its sounding. Covered by tests/area_soundings.js.
 *      14. A CORNER THAT CANNOT BE READ IS NEVER CLEAR WATER (2027-01-01):
 *          buildKeepouts and deepKeepouts read every chart corner through
 *          readableFeatures, and channelPolys, riverSailingLines and
 *          riverChannelRings the features they take. A shape with a corner
 *          that is not two numbers on the Earth is kept from the corners that
 *          read, each gap in a keep-out is covered by a circle on the two
 *          corners beside it, and the model counts what it met (`damaged`).
 *          The page and its chart worker read a chart through the same
 *          function where it arrives, and a feature mended there is known
 *          again here (MENDED). asv_core makes each ring as it comes.
 *          Covered by tests/damaged_shapes.js.
 *
 * The fix is covered by tests/clearance_guard.js, which runs in this repo's own
 * pre-commit hook. If it is ever wanted upstream, carry it there as its own
 * deliberate piece of work -- never by syncing in this direction.
 * ======================================================================== */
/* ========================================================================
 * VENDORED FROM asv_core -- DO NOT EDIT THIS COPY.
 *
 *   source : asv_core_js/keepouts.js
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
 * THIS CONSOLE IS WHERE THE LAYER CAME FROM -- WorldView's file says so in
 * its own header -- and the bodies came back MEASURED, not assumed. ASV's
 * chart.js against WorldView's keepouts.js, both handed this console's flat
 * frame, 2026-08-20:
 *
 *     buildKeepouts    0.000e+0 m over 612 vertices, every bucket count
 *                      identical -- and again with areas enforced, hazards
 *                      off, land off, and a 2.0-6.0 m depth window
 *     blocked          0 of 1200 disagree (805 blocked)
 *     blockedInfo      0 of 1200 -- same kind, same type
 *     legClear         0 of 400 (70 clear, 330 blocked)
 *     firstBlockAlong  0 of 400, worst reported position 0.000e+0 m
 *     markId 0 of 10 names; markSystems, pairGates, systemCenterline,
 *       extendCenterline and channelPolys JSON-identical
 *     depthExcluded 0 of 90; hazExtent 0 of 63
 *
 * ADOPTION HERE IS BY WRAPPER FOR FOUR OF THEM, AND THAT IS A COST, STATED.
 * buildKeepouts, hazExtent, depthExcluded and nogoKind read V.* and sea.* in
 * this console where the core takes options, so chart.js keeps its own
 * signatures and passes the state through at one seam. Everything else --
 * blocked, blockedInfo, legClear, firstBlockAlong, channelPolys, markId,
 * markSystems, systemCenterline, extendCenterline, pairGates and the four
 * constants -- is a plain re-export, because the frame ruling made the
 * signatures identical.
 *
 * ONE ANSWER CHANGED, AND NOTHING CAN REACH IT. nogoKind("chan_mark", false)
 * said "land" here and "a channel buoy" in WorldView. buildKeepouts is the
 * only caller in either repo and it handles marks and CONTINUES before
 * nogoKind is called, so the two always agreed about the model. The core
 * keeps the correct answer; tests/keepouts.py pins the unreachability rather
 * than the strings.
 *
 * ONE FIELD IS NEW ON THE BUOY POINTS. This console pushed channel-buoy
 * keep-outs with no `r` key at all; the core writes `r: 0`. Every reader of
 * that field in this repo -- chart.js twice, the vendored raster once -- goes
 * through `pt.r || 0`, and asv.html only ever reads ko.points.length.
 * Checked, not assumed.
 *
 * NOT ADOPTED, AND STILL BLOCKED ON THE SAME PREREQUISITE: clipLine,
 * featuresBboxRef, punchOut, arcPts, minTurnRadiusM and teardropTurn are
 * inline in asv.html's 4,500-line script block. They cannot be imported,
 * measured or vendored until they come out of it -- and clipLine ALSO
 * differs from WorldView's, so it is a merge as well as an extraction.
 *
 * Edit the core file and re-run the sync. Everything below is verbatim.
 */

/**
 * asv_core · keep-outs — what the chart says, and whether the vessel may be there.
 *
 * The keep-out MODEL and the questions routing asks of it:
 *
 *   `buildKeepouts(frame, feats, opts)`  role-tagged ENC geometry → the model
 *   `blocked(p, ko, buf)`                may the vessel be at this point?
 *   `legClear(a, b, frame, ko, buf)`     may it run this straight leg?
 *   `firstBlockAlong(...)`               and if not, what stops it, and where?
 *
 * plus the CHANNEL structure the COLREGS Rule 9 lane rides — `markId`,
 * `markSystems`, `systemCenterline`, `extendCenterline`, `pairGates`,
 * `channelPolys`.
 *
 * ─ WHY THIS FILE EXISTS ─
 *
 * The ASV console and WorldView had this layer twice. A textual diff said the
 * bodies were all different; run side by side over the same features they are
 * one algorithm with two parameter lists. Measured 2026-08-20 BEFORE the move,
 * ASV's `chart.js` against WorldView's `globe/keepouts.js`, both handed ASV's
 * flat frame:
 *
 *   buildKeepouts   0.000e+0 m over 612 vertices, counts identical in every
 *                   bucket (polys lines points marks sys chans), and again
 *                   with areas enforced, hazards off, land off, and a
 *                   2.0–6.0 m survey depth window
 *   blocked         0 of 1200 disagree (805 blocked)
 *   blockedInfo     0 of 1200 — same kind, same type
 *   legClear        0 of 400 disagree (70 clear, 330 blocked)
 *   firstBlockAlong 0 of 400, worst reported position 0.000e+0 m
 *   markId          0 of 10 names · markSystems, pairGates, systemCenterline,
 *                   extendCenterline, channelPolys — JSON-identical
 *   depthExcluded   0 of 90 · hazExtent 0 of 63
 *
 * ─ THE ONE PLACE THEY DISAGREED, AND IT IS UNREACHABLE ─
 *
 * `nogoKind('chan_mark', false)` answered "land" in ASV and "a channel buoy" in
 * WorldView. Neither console can reach it: `buildKeepouts` handles `chan_mark`
 * and `continue`s BEFORE `nogoKind` is called, and `buildKeepouts` is the only
 * caller in either repo. WorldView's answer is kept because it is the correct
 * one — the buoy points it builds are labeled "a channel buoy" at the push
 * site, so the two agree about the model and only ever disagreed about a
 * question nothing asks. `tests/keepouts.py` pins both halves of that claim.
 *
 * ─ THE FRAME IS PART OF THE MODEL ─
 *
 * Rings, paths and points are projected into a local east/north plane at BUILD
 * time and never re-projected — that is what makes the point tests cheap enough
 * to run thousands of times per line. So pass the SAME frame to `blocked`,
 * `legClear` and `firstBlockAlong` that built the model, or the answers are
 * about somewhere else.
 *
 * A `frame` is duck-typed `{toEN(p) → {e,n}, fromEN(e, n) → {lat,lon}}`, which
 * is deliberately the narrowest thing both consoles can supply. Hand it ASV's
 * FLAT pair and you get ASV's numbers; hand it WorldView's ELLIPSOIDAL pair and
 * you get WorldView's, 1.719 m apart on the same features. That divergence is
 * real and documented, and it is why the core ships both frame constructors:
 * neither console changes behavior on the day it adopts this file.
 *
 * ─ WHAT IS DELIBERATELY NOT HERE ─
 *
 * `keepoutFrame`, `keepoutModel`, `fetchKeepouts` and `importKeepouts` are
 * WorldView's own — they know its `/api/enc` endpoints, and ASV's equivalents
 * are still inline in `asv.html`.
 *
 * `clipLine` looks like it belongs with `legClear` and does NOT. Both consoles
 * have one, and they are not the same function: WorldView interpolates the
 * clipped ends in ENU METERS and converts back through the frame, while ASV
 * interpolates in LAT/LON directly. Under a flat frame those are nearly the
 * same answer and under an ellipsoidal one they are not, so it is a merge to
 * decide rather than a body to move. It stays in WorldView.
 */

// The planar primitives. `./geometry.js` resolves to the core copy in BOTH
// destinations, but by two different routes: WorldView's vendored tree keeps
// the natural name (`core/geometry.js` beside this file), while ASV's flat
// layout renames the core copy to `core_geometry.js` and its own
// `static/js/geometry.js` re-exports all seven from it. `tests/geometry.py`
// asserts that re-export by IDENTITY — `app.dSeg === vendored.dSeg` — so the
// hop this import takes in ASV is exactly the one already under test. A console
// that grew a private `dSeg` back would fail that check, not silently feed a
// different primitive to the model.
import {
  bbOf, inBB, dSeg, pinp, eachRing, eachPath, eachPoint,
} from './geometry.js';
// AIDS BY ROLE (2026-12-03, aids.js): what each buoy and beacon says - a channel's edge, the middle of safe water, a
// danger, a rule, a tie-up spot - and whether it floats.
import { aidRole, markNotWall } from './aids.js';
// WATCH CIRCLES (2026-12-03, watchcircles.js): the charted depth at a floating buoy, which its circle is sized from.
import { chartDepthAt } from './chart_depth.js';
import { WORLD_BANDS, MEAN_LEVEL_ALLOWANCE_M } from './chartsource.js';

export { bbOf, inBB, dSeg, pinp, eachRing, eachPath, eachPoint };

/** Charted point hazards whose EXTENT the chart does not give. */
export const HAZ_UNKNOWN_EXTENT = new Set([
  'Wreck_point', 'Hulk_point', 'Obstruction_point', 'Underwater_Awash_Rock_point',
]);

/**
 * ... and charted points whose extent the chart does not give EITHER, but which stand AT OR ABOVE THE SURFACE, so no
 * sounding ever passes them (2026-10-12): an islet charted as a point (LNDARE - land too small for an area at the
 * cell's scale), an offshore platform, an aquaculture site, a fishing facility (stake, trap, weir). Each takes the
 * assumed extent, like a wreck; none reaches hazPassable's sounding test. They were `extra` until today - nothing.
 */
export const HAZ_SURFACE_SIZED = new Set([
  'Land_Area_point', 'Offshore_Platform_point', 'Marine_Farm_Culture_point', 'Fishing_Facility_point',
]);

/**
 * The wreck, the obstruction and the rock charted as an AREA. The chart draws the extent of each, so none takes the
 * assumed radius, and the sounding charted over one is the least depth over it, as it is over the point. hazPassable
 * judges these three by the test it gives the points, so a fish haven charted with 19.8 m over it is water to a hull
 * whose floor is 3.15 m.
 *
 * The other hazard areas are not here, and a sounding never passes them: an offshore platform, an aquaculture site
 * and a fishing facility stand at the surface (their point forms are HAZ_SURFACE_SIZED). A hazard charted as a LINE
 * is not here either: an obstruction line is a barrier (a boom, a ruined training wall), and it stays a keep-out
 * whatever its sounding.
 */
export const HAZ_SOUNDED_AREA = new Set(['Wreck_area', 'Obstruction_area', 'Underwater_Awash_Rock_area']);

/**
 * What a class IS, where the role's own word would say less (2026-10-12): a refusal names the thing that refused it.
 * Read by buildKeepouts after a feature's own `kind` and before nogoKind's role-based one.
 */
export const CLS_KIND = {
  Land_Area_point: 'a charted islet', Land_Area_line: 'a charted islet',
  Offshore_Platform_point: 'an offshore platform', Offshore_Platform_area: 'an offshore platform',
  Marine_Farm_Culture_point: 'an aquaculture site', Marine_Farm_Culture_area: 'an aquaculture site',
  Marine_Farm_Culture_line: 'an aquaculture site',
  Fishing_Facility_point: 'a fishing facility', Fishing_Facility_area: 'a fishing facility',
  Fishing_Facility_line: 'a fishing facility',
  Oil_Barrier_line: 'an oil boom', Light_Float_point: 'a light float', Dry_Dock_area: 'a dry dock',
};

/**
 * A wreck with a CHARTED depth over it is a known quantity: if the corrected
 * sounding clears the navigability floor by this margin the vessel can pass
 * over it, and the hazard collapses back to a point.
 */
export const WRECK_CLEAR_MARGIN_M = 1.0;

/**
 * Defaults, from the ASV console's vessel fallbacks — and they are the same
 * numbers on both sides, checked rather than assumed: ASV's `V.NOGO_MIN_DEPTH_M`,
 * `V.WRECK_RADIUS_M` and `V.NOGO_BUFFER_M` equal these three exactly.
 */
export const DEFAULTS = {
  minDepthM: 1.0,        // the navigability floor
  bufferM: 3,            // keep-clear margin around every keep-out
  wreckRadiusM: 10,      // assumed extent of a hazard the chart does not size (50 until 2026-10-09: drift 8)
  waterOffsetM: 0,       // live water level above chart datum; see depthExcluded
  airNeedM: 0,           // the clearance she needs overhead: air draft + overhead margin; 0 = no check (overheadBlocks)
};

/**
 * ⚠ A CHART NOT ON THE TIDE'S DATUM IS READ AS CHARTED (2026-11-23, the Corps' river charts - asv_console.py
 * ENC_RIVER). The water level the console adds to a charted depth is a tide station's, measured from the station's
 * datum, and NOAA's charts sound to that datum. The Corps' river cells do not: they chart depths below the river's own
 * low-water reference plane (DSPM VDAT/SDAT 31), which the river stands above nearly always. A station's level added
 * to them is a number from another datum - and on the lower rivers a station within reach (the page applies one up to
 * WATER_REMOTE_KM off) would credit her with water nobody measured there. So a feature of these bands takes no
 * offset, in every test that adds one: the depth window (depthExcluded), a sounding over a hazard (hazPassable), the
 * margin layer (deepKeepouts). As charted is the conservative reading: the river is above its reference plane.
 */
// ANOTHER COUNTRY'S CHART, THE SAME (2026-12-14, chartsource.js): no US tide station's level says anything about its water.
// And a depth of one charted below a level that is not a low water (`mean_level`: a canal's normal level, a closed
// estuary's) has less water over it about half the time: MEAN_LEVEL_ALLOWANCE_M is taken off it before it is judged.
export const AS_CHARTED_BANDS = new Set(['enc_river', ...WORLD_BANDS]);
export function asCharted(f, waterOffset) {
  if (!f || !AS_CHARTED_BANDS.has(f.band)) return waterOffset;
  return f.mean_level ? -MEAN_LEVEL_ALLOWANCE_M : 0;
}

/**
 * Which keep-out classes are armed, and the default state of each.
 *
 * A CHARTED AREA IS ADVISORY BY DEFAULT. The shoreline, the structures, the
 * depth and the point hazards are what actually refuse a route; a dredged or
 * restricted area is a fact about the water, not a wall.
 *
 * Enforcing it by default is wrong in a way that looks like caution and is not.
 * A dredged channel is where the DEEP water is — exactly the water a survey
 * wants — so treating it as a keep-out clips the best coverage away and then
 * refuses every transit through it. Measured at Lewes with `area` wrongly
 * defaulted on: over half the plan clipped, and nine transits unroutable, every
 * one of them reporting "a dredged area".
 *
 * The key is `haz`, which is the spelling `contracts.nogoEnforcement` already
 * carries — ASV's `NOGO_ENF`, promoted verbatim into the schema before this
 * file existed. WorldView spelled it `hazard` and had no caller that passed it.
 *
 * TWO MORE, BOTH ARMED BY DEFAULT, AND BOTH ONLY EVER NARROW (Andy, 2026-09-30: "on
 * the survey settings card add options to disregard shipwreck avoidance and shipping
 * channel avoidance"):
 *   wreck  the charted WRECKS - Wreck_point and Wreck_area - within the classes they
 *          already belong to. Off drops them; on leaves them to `haz` (points) and
 *          `land` (areas), so it can disregard a wreck those would have enforced and
 *          can never enforce one they switched off.
 *   chan   the SURVEY's channel rules (channelSpanKeepouts, channelTurnKeepouts) -
 *          not a class this function builds at all. It rides here because it is a
 *          keep-out the operator arms with the others, and because the punch memo's
 *          key already names this whole object, so a toggle cannot be served a clip
 *          taken under the other setting. Transits keep right in a channel under
 *          Rule 9 whatever it says.
 * `contracts.nogoEnforcement` is vendored from asv_core and still names four; this
 * file is ASV's own (see its header), and nothing here calls that validator.
 */
export const ENFORCE_DEFAULTS = { land: true, depth: true, haz: true, area: false, wreck: true, chan: true };

/**
 * Merge an operator's enforcement toggles over the defaults, REFUSING a key
 * that is not one of the six.
 *
 * A spread would silently drop `{hazard: false}` on the floor and leave the
 * default `haz: true` armed — the caller asks for hazards off and gets them
 * enforced, with nothing anywhere reporting a problem. That is the same
 * silent-success shape as a UTM zone of 99 writing an openable shapefile four
 * million kilometers out, and the answer is the same: refuse rather than guess.
 */
export function enforcement(o) {
  const out = { ...ENFORCE_DEFAULTS };
  for (const k of Object.keys(o || {})) {
    if (!(k in ENFORCE_DEFAULTS)) {
      throw new Error(
        `keepouts: unknown enforcement key "${k}" (expected ${Object.keys(ENFORCE_DEFAULTS).join(', ')})`);
    }
    if (o[k] !== undefined) out[k] = !!o[k];
  }
  return out;
}

// ── Classification ──────────────────────────────────────────────────────────

/**
 * Is this depth area outside the depth window?
 *
 * Classified by the band's DEEPEST value, so a band straddling the minimum
 * (1.8–3.6 m against a 2 m floor) is KEPT — only bands entirely shallower than
 * the minimum are excluded, and genuinely deeper water stops being clipped away.
 * Too-deep applies only when a max is set: a blank max means deep water is fine.
 *
 * Charted depths are to a fixed datum, so the live water level is added to get
 * the depth actually available now. It defaults to 0 — see `waterOffsetM`; a
 * distant tide station's reading is not information about this water, and
 * crediting the vessel with depth nobody measured here is the same failure as
 * trusting a chart symbol without its size.
 */
export function depthExcluded(f, dr, waterOffset = 0) {
  // ⚠⚠ THE SEABED'S OTHER GROUP 1 OBJECTS (2026-10-12). S-57 tiles the seabed with depth areas, land, docks - AND
  // dredged areas and unsurveyed areas, each IN PLACE OF a depth area: where one lies there is no Depth_Area under it.
  // This test read depth areas alone, so both were water of no known depth to it, which it treated as no shallow water
  // at all. Measured with this file on his Portsmouth tiles: every dredged channel shallower than the hull's floor read
  // OPEN WATER - the Back Channel at 1.8 m and Northward Channel at 0.9 m for a DriX drawing 2.25 m; 333 such channels
  // in his cache below that floor - and unsurveyed water open for every hull (11 of 11 at Erie).
  //   A DREDGED AREA is judged as a depth area by its own DRVAL1, the depth it is maintained to (DRVAL2 when given).
  //   AN UNSURVEYED AREA has no depth anybody measured: under every floor, and outside any survey window.
  if (f.role === 'unsurveyed') return true;
  if (f.role !== 'depth_area' && f.role !== 'dredged') return false;
  waterOffset = asCharted(f, waterOffset);       // a river chart's depths take no tide (AS_CHARTED_BANDS)
  const d1 = f.props?.DRVAL1, d2 = f.props?.DRVAL2;
  const deepest = (d2 != null) ? d2 + waterOffset : (d1 != null ? d1 + waterOffset : null);
  const shallowest = (d1 != null) ? d1 + waterOffset : (d2 != null ? d2 + waterOffset : null);
  const tooShallow = (deepest != null && deepest < dr.min);
  const tooDeep = (dr.max > 0 && shallowest != null && shallowest > dr.max);
  return tooShallow || tooDeep;
}

/**
 * Intrinsic radius of a charted POINT hazard, before the buffer is added.
 *
 * Zero for genuinely point-sized objects — piles, buoys, beacons, mooring
 * points. For a wreck, hulk, obstruction or awash rock the chart gives a
 * position and NO extent, so the configured radius is assumed unless the
 * feature carries a charted sounding over it proving there is water above.
 *
 * Absent VALSOU means UNKNOWN, and unknown is the conservative case. Without
 * this every point hazard was buffer-sized, so a charted wreck was modeled as
 * a 3 m dot and a route could thread past it.
 */
export function hazExtent(f, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  if (HAZ_SURFACE_SIZED.has(f.cls)) return o.wreckRadiusM;       // at the surface: sized, never passed (2026-10-12)
  if (!HAZ_UNKNOWN_EXTENT.has(f.cls)) return 0;
  return hazPassable(f, o) ? 0 : o.wreckRadiusM;
}

/**
 * QUASOU values that make a sounding no proof of water (S-57): 3 doubtful, 4 unreliable, 8 value reported (not
 * surveyed), 9 value reported (not confirmed). QUASOU is a LIST ("2,6").
 */
export const QUASOU_UNTRUSTED = new Set([3, 4, 8, 9]);

/**
 * WATLEV values that put the object at or above the surface whatever its sounding says: 1 partly submerged at high
 * water, 2 always dry, 7 floating.
 */
export const WATLEV_SURFACE = new Set([1, 2, 7]);

/**
 * The clearance under a bridge span or an overhead line, meters - the LOWER of VERCLR (a fixed span, a cable) and VERCCL
 * (an opening bridge SHUT: she cannot ask for an opening) where both are charted - or null where neither is.
 */
export function overheadClearance(f) {
  const p = (f && f.props) || {};
  let lo = null;
  for (const k of ['VERCLR', 'VERCCL']) {
    const v = p[k];
    if (v == null || v === '' || typeof v === 'boolean') continue;
    const n = Number(v);
    if (Number.isFinite(n) && (lo === null || n < lo)) lo = n;
  }
  return lo;
}

/**
 * Is this span or line too low for a hull that needs `airNeedM` overhead (air draft + overhead clearance)? A clearance
 * the chart does not give is UNKNOWN, and unknown is the conservative case here as for a wreck: too low. A hull that
 * needs nothing declared (0) is never blocked - the answer before 2026-10-12, kept for a hull nobody has measured.
 */
export function overheadBlocks(f, airNeedM) {
  if (!(airNeedM > 0)) return false;
  // ⚠ A CLEARANCE NOT READ IS NOT A CLEARANCE NOT CHARTED (2026-10-12, his Go-To to Adams Point). A span from a tile an
  // older reader kept carries no clearance because that reader dropped them all; the server marks it `clr_unread`
  // (asv_console.py _clr_unread) and it is not judged - the answer before overhead was judged at all - where calling it
  // unknown made every bridge on the Piscataqua a wall to the DriX while the console sat on the older copy.
  if (f && f.clr_unread) return false;
  const c = overheadClearance(f);
  return c === null || c < airNeedM;
}

/** Does the chart say a sounding over this hazard is not to be trusted, or that the hazard stands at the surface? */
export function soundingUntrusted(props) {
  const p = props || {};
  if (WATLEV_SURFACE.has(Number(p.WATLEV))) return true;
  const q = String(p.QUASOU == null ? '' : p.QUASOU).split(',').map((x) => Number(x.trim())).filter(Number.isFinite);
  return q.some((x) => QUASOU_UNTRUSTED.has(x));
}

/**
 * Does the CHART ITSELF say there is enough water over this hazard for the
 * vessel the model is being built for?
 *
 * ⚠ THIS DECIDES WHETHER THE FEATURE IS A KEEP-OUT AT ALL, NOT HOW BIG IT IS,
 * and that distinction is the whole of the 2026-09-09 fix. Andy, with a survey
 * line cut in two beside a charted rock: *"The avoidance maneuver circled in red
 * for a rock on the chart is unnecessary."* He was right, and the depth logic was
 * not the fault -- this test already fired, and hazExtent already collapsed the
 * assumed 50 m extent to zero. What nothing did was take the feature OUT. So the
 * operator's buffer still made it a 3 m no-go dot; the dot sat 0.2 m off a survey
 * line; clipLine split a 350.4 m line into 334.5 m and an 8.0 m offcut; and the
 * offcut earned its own pair of reversals -- 77 m of track across 16 waypoints to
 * collect 7.8 m of coverage. Measured on his own plan, over a rock carrying
 * VALSOU 8.8 m with a hull drawing 0.12 m.
 *
 * hazExtent's docstring had said the vessel "can pass over it" since the rule was
 * written. It could not. Now it can.
 *
 * ⚠ ONLY THE FOUR CLASSES WHOSE EXTENT THE CHART DOES NOT GIVE. A pile, buoy,
 * beacon or mooring point is an obstruction AT THE SURFACE and no sounding under
 * it makes one passable; none of them is in HAZ_UNKNOWN_EXTENT, so none of them
 * ever reaches the sounding test. The four that do are the ones the chart sizes
 * by assumption, which is exactly the set a charted sounding can settle.
 *
 * ⚠ AND THE SAME THREE OBJECTS CHARTED AS AREAS (HAZ_SOUNDED_AREA): a wreck, an
 * obstruction, a rock. The chart gives the extent of each, so there is no assumed
 * radius to collapse; what the sounding settles is the same question, whether she
 * may be over it. An area that passes here is left out of the model by
 * buildKeepouts, as the point is. No other area and no line reaches the test.
 *
 * ⚠ AND ONLY ON A CHARTED SOUNDING, TIDE-CORRECTED, WITH A MARGIN. Absent
 * VALSOU is UNKNOWN and unknown stays a hazard at the full assumed radius -- the
 * conservative case, unchanged. The water has to beat the floor by
 * WRECK_CLEAR_MARGIN_M, so this is never a decision taken at the water's edge,
 * and the correction is the live level, so a hazard marginal at datum comes back
 * into the model on a falling tide.
 *
 * ⚠ WHAT IS GIVEN UP, STATED. A dropped hazard no longer refuses a leg, no
 * longer appears in blockedInfo, and no longer counts toward clearanceM. It is
 * still DRAWN -- the chart overlay reads the extract, not this model -- so the
 * operator can still see what they are passing over. That is the same split this
 * file already draws for channels: "may the vessel be here" is the keep-out
 * model; "what is charted here" is the chart.
 */
export function hazPassable(f, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  if (!HAZ_UNKNOWN_EXTENT.has(f.cls) && !HAZ_SOUNDED_AREA.has(f.cls)) return false;
  // ⚠ AND ONLY ON A SOUNDING THE CHART STANDS BEHIND (2026-10-12). The quality and water-level attributes were never
  // kept, so a VALSOU the chart itself calls doubtful, unreliable or only reported passed a rock exactly as a surveyed
  // least depth did, and a rock the chart says is always dry needed only a number beside it.
  if (soundingUntrusted(f.props)) return false;
  const vs = f.props?.VALSOU;
  return typeof vs === 'number'
      && (vs + asCharted(f, o.waterOffsetM)) >= o.minDepthM + WRECK_CLEAR_MARGIN_M;
}

// ── Channel structure ───────────────────────────────────────────────────────
// Where the chart says a channel IS. Model construction, not routing — the lane
// that rides it stays in each console.

/**
 * The designator tail of a lateral mark's name.
 *
 * A mark carries its channel identity in OBJNAM ("Erie Harbor Lighted Buoy 11"):
 * the trailing integer is the buoy NUMBER, which by IALA convention increases in
 * the conventional direction of buoyage, and the leading text names the SYSTEM.
 */
export const MARK_TAIL =
  /\s*(lighted\s+)?(bell\s+|gong\s+|whistle\s+|horn\s+)?(junction\s+)?(buoy|light|beacon|daybeacon|daymark)\b.*$/i;

export function markId(props) {
  const nm = (props && props.OBJNAM) || '';
  const m = nm.match(/(\d+)\s*[A-Za-z]?\s*$/);
  return { num: m ? parseInt(m[1], 10) : null, sys: nm.replace(MARK_TAIL, '').trim().toLowerCase() };
}

/**
 * WHICH CHANNEL each mark name belongs to: name -> the root name of its system, by the
 * PREFIX MERGE `markSystems` describes ("erie harbor entrance" into "erie harbor" when
 * one name is a word prefix of the other and their numbers do not collide). An unnamed
 * mark ('') is a group of its own. ONE rule, read by `markSystems` and by `pairGates`,
 * so the lane's systems and the gates cannot come to disagree about what is one channel.
 */
export function markRoots(marks) {
  const by = new Map();
  for (const m of marks || []) {
    const s = m.sys || '';
    if (!by.has(s)) by.set(s, []);
    by.get(s).push(m);
  }
  const names = [...by.keys()].filter((s) => s);
  const root = new Map([['', '']]);
  for (const s of names) {
    let r = s;
    for (const o of names) {
      if (o !== s && o.length < r.length && s.startsWith(`${o} `)) {
        const a = by.get(o).map((x) => x.num).filter((x) => x != null);
        const b = by.get(s).map((x) => x.num).filter((x) => x != null);
        if (!a.some((x) => b.includes(x))) r = o;
      }
    }
    root.set(s, r);
  }
  return root;
}

/**
 * Group marks into channel SYSTEMS, and within each into the two ordered buoy
 * lines (port-hand and starboard-hand, ordered by number = ordered along).
 *
 * Two refinements matter on real ENC data:
 *
 *  • DEDUPE — a buoy is charted twice ("Erie Harbor Buoy 9" AND "Erie Harbor
 *    Lighted Buoy 9") at identical coordinates; without this the line doubles
 *    back on itself.
 *  • PREFIX MERGE — "Erie Harbor Entrance" (buoys 1–5) and "Erie Harbor" (7–14)
 *    are the same channel continuing inland. Merging systems where one name is a
 *    word prefix of the other, and their numbers do not collide, closes the ~2 km
 *    unmarked gap between them. Unrelated systems stay separate, each with its
 *    own numbering restarting at 1.
 */
export function markSystems(marks) {
  const seen = new Set(), uniq = [];
  for (const m of marks || []) {
    const k = `${Math.round(m.e / 3)},${Math.round(m.n / 3)},${m.side}`;
    if (seen.has(k)) continue;
    seen.add(k);
    uniq.push(m);
  }
  const by = new Map();
  for (const m of uniq) {
    const s = m.sys || '';
    if (!by.has(s)) by.set(s, []);
    by.get(s).push(m);
  }
  const names = [...by.keys()].filter((s) => s);
  const merged = new Map();
  const root = markRoots(uniq);
  for (const s of names) {
    const r = root.get(s);
    if (!merged.has(r)) merged.set(r, []);
    merged.get(r).push(...by.get(s));
  }
  const out = [];
  for (const [sys, ms] of merged) {
    const num = (a, b) => a.num - b.num;
    const port = ms.filter((m) => m.side < 0 && m.num != null).sort(num);
    const stbd = ms.filter((m) => m.side > 0 && m.num != null).sort(num);
    if (port.length || stbd.length) out.push({ sys, port, stbd });
  }
  return out;
}

/**
 * The CENTERLINE of one buoy system, ordered along the channel.
 *
 * Pair each port-hand buoy with its nearest starboard-hand buoy, take the
 * midpoint, order by buoy NUMBER. This is the geometric middle of the buoyed
 * fairway, independent of any routed path — and being independent of the path is
 * exactly what made this work where two earlier designs failed on the water.
 *
 * Each point carries `hw`, the channel HALF-WIDTH there, which is what the lane
 * offset is scaled by.
 */
export function systemCenterline(sy) {
  if (!sy || !sy.port || !sy.stbd || !sy.port.length || !sy.stbd.length) return [];
  const mids = [];
  for (const p of sy.port) {
    let best = null, bd = 1e18;
    for (const s of sy.stbd) {
      const d = Math.hypot(s.e - p.e, s.n - p.n);
      if (d < bd) { bd = d; best = s; }
    }
    if (best && bd >= 10 && bd <= 500) {
      mids.push({ e: (p.e + best.e) / 2, n: (p.n + best.n) / 2, hw: bd / 2, num: p.num ?? 0 });
    }
  }
  mids.sort((a, b) => a.num - b.num);
  const out = [];
  for (const q of mids) {
    if (!out.length || Math.hypot(q.e - out[out.length - 1].e, q.n - out[out.length - 1].n) > 10) {
      out.push({ e: q.e, n: q.n, hw: q.hw });
    }
  }
  return out;
}

export const CL_EXTEND_CAP_M = 1200;

/**
 * A CHANNEL DOES NOT END AT ITS LAST BUOY, and neither may the lane.
 *
 * The rule is to hold the lane "until past the extent of the channel as
 * expressed on the chart, or at the final set of buoys that mark that channel".
 * A vessel that drops the lane the instant it passes the last mark cuts back
 * across the fairway at exactly the place converging traffic expects it to hold
 * — the mouth.
 *
 * ASV shipped without this on the reasoning that the centerline "already runs
 * out to the last buoy pair". Measured, it does not: the offset was decaying
 * 50 m INSIDE the buoyage, was 21 of a wanted 25 AT the final pair, and 7 one
 * channel width past it. It took nine days to notice because every suite stayed
 * green — the clause had no implementation to fail.
 *
 * The fix is upstream of the lane rather than inside it: extend the CENTERLINE
 * along its own terminal axis and the existing machinery holds the full offset
 * through the extension without knowing it is there. Straight, because standing
 * on is what a mouth asks for; following a curve out of one invents water.
 *
 * How far — whichever reaches further, capped:
 *   • CHARTED: while still inside a charted channel polygon;
 *   • BUOYED: one full channel width past the final pair.
 * `hw` is HELD at the terminal value, the width the last pair actually
 * measured, not an extrapolation of it.
 */
export function extendCenterline(cl, chans) {
  if (!cl || cl.length < 2) return cl || [];
  const STEP = 10;
  const inChan = (p) => {
    for (const c of chans || []) if (inBB(p, c.bb, 0) && pinp(p, c.ring)) return true;
    return false;
  };
  const reach = (tip, ux, uy, hw) => {
    let charted = 0;
    if (inChan(tip)) {
      for (let d = STEP; d <= CL_EXTEND_CAP_M; d += STEP) {
        if (!inChan({ e: tip.e + ux * d, n: tip.n + uy * d })) break;
        charted = d;
      }
    }
    return Math.min(CL_EXTEND_CAP_M, Math.max(charted, 2 * hw));
  };
  const span = (tip, ux, uy, hw) => {
    const L = reach(tip, ux, uy, hw);
    if (!(L > 1)) return [];
    const N = Math.max(1, Math.ceil(L / 50)), pts = [];
    for (let k = 1; k <= N; k++) {
      pts.push({ e: tip.e + ux * (L * k / N), n: tip.n + uy * (L * k / N), hw });
    }
    return pts;
  };
  const a0 = cl[0], a1 = cl[1], b1 = cl[cl.length - 1], b0 = cl[cl.length - 2];
  let hx = a0.e - a1.e, hy = a0.n - a1.n;
  const hl = Math.hypot(hx, hy) || 1; hx /= hl; hy /= hl;
  let tx = b1.e - b0.e, ty = b1.n - b0.n;
  const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
  // Head points are generated outward, so they reverse into travel order.
  return [...span(a0, hx, hy, a0.hw ?? 0).reverse(), ...cl, ...span(b1, tx, ty, b1.hw ?? 0)];
}

/**
 * Pair lateral marks into channel GATES: each port-hand mark with its nearest
 * starboard-hand mark OF THE SAME CHANNEL across it, giving the gate center, its
 * width and the channel axis through it.
 *
 * ⚠ OF THE SAME CHANNEL (Andy, 2026-10-01: "fix the cross-channel buoy pairing").
 * The nearest mark of the other hand used to be taken whatever channel it marked, and
 * at Portsmouth three of the extract's seven gates paired a Sagamore Creek mark with a
 * Northward Channel one where the two channels meet - corridors bracketing no channel
 * at all, 135 to 377 m across. The channel is the mark's name less its tail (`markId`),
 * grouped by the same prefix merge as the systems (`markRoots`); unnamed marks pair
 * only with each other.
 */
export function pairGates(marks) {
  const root = markRoots(marks);
  const chanOf = (m) => root.get(m.sys || '') ?? '';
  const ports = (marks || []).filter((m) => m.side < 0);
  const stbds = (marks || []).filter((m) => m.side > 0);
  const gates = [];
  for (const p of ports) {
    let best = null, bd = 1e9;
    for (const s of stbds) {
      if (chanOf(s) !== chanOf(p)) continue;
      const d = Math.hypot(s.e - p.e, s.n - p.n);
      if (d >= 15 && d <= 400 && d < bd) { bd = d; best = s; }
    }
    if (best) {
      const C = { e: (p.e + best.e) / 2, n: (p.n + best.n) / 2 };
      const gx = (best.e - p.e) / bd, gy = (best.n - p.n) / bd;
      gates.push({ C, width: bd, axis: [-gy, gx] });
    }
  }
  return gates;
}

/**
 * Charted-channel polygons: the ENC dredged areas and fairways, plus buoy-gate
 * corridors for the water the chart charts no channel in (an inlet mouth, typically).
 *
 * ONE list, shared by the lane's centerline extension, the lane's Rule 9 scope
 * and the survey span and turn rules, so "what counts as a channel" cannot drift
 * between them.
 *
 * ⚠⚠ THE CHART WINS (Andy, 2026-09-30: "fix the buoy corridor so charted channels
 * win"). This comment always said "where no dredged polygon is charted", and the
 * code swept a corridor for EVERY gate anyway. At the Northward Channel
 * (Portsmouth) buoys #3 and #4 stand 244 m apart either side of a charted strip
 * about 20 m wide; their corridor, 244 m across and two gate widths along, held
 * the strip AND its banks. The span rule takes the UNION of these polygons, so a
 * survey line drawn across the charted channel there began and ended inside the
 * corridor and was "contained" - the channel was never cut out of the coverage,
 * with Shipping channels armed. Five of the seven gates in that extract bracket
 * charted water, three of them pairing a Sagamore Creek mark with a Northward
 * Channel one; at Lewes the one gate, the Roosevelt Inlet jetties, does too.
 *
 * So a corridor is swept along its axis only until it would first touch a charted
 * dredged area or fairway (`gateSweep`), and a gate whose own line touches one
 * sweeps nothing: those buoys mark a channel the chart has already drawn. A gate
 * whose corridor would touch no charted channel keeps exactly the corridor it always
 * had. A mouth beyond a charted end keeps its seaward corridor, stopped AT the
 * charted end rather than wrapped round it, which is the overlap that could still
 * hide the channel if the test were only "does the gate line cross it".
 */
export function channelPolys(frame, feats, marks) {
  const chans = [];
  for (const f of feats || []) {
    // A CHARTED CHANNEL IS A CHARTED OBJECT. S-57 names two that are a "narrow
    // channel or fairway" in COLREGS Rule 9's own words: DRGARE (Dredged_Area -
    // depth artificially maintained, so a deep-draft vessel can navigate
    // safely only within it, which is Rule 9(b)'s own test) and FAIRWY
    // (Fairway_area - the designated lane for larger vessels, which is the
    // object the rule is written about). Traffic separation schemes and
    // recommended tracks are deliberately NOT here: those are Rule 10 and good
    // practice respectively, not Rule 9. See ENC_ROLES in asv_console.py.
    if (f.role !== 'dredged' && f.role !== 'fairway') continue;
    // `charted` (2026-10-03) is what tells a channel the CHART draws from a corridor swept
    // between two buoys below. The Rule 9 lane rides the first by its own polygon
    // (`chartedChannelLane`); the second is still only where a rule applies.
    eachRing(readGeometry(f), (rg) => {       // (each corner read first: readableFeatures)
      const ring = rg.map((c) => frame.toEN({ lon: c[0], lat: c[1] }));
      if (ring.length >= 3) chans.push({ ring, bb: bbOf(ring), charted: true, src: f.role });   // src: 'fairway' | 'dredged'
    });
  }
  // Sweep each gate line along the channel axis - one gate width each way, or until it would touch charted water.
  const charted = chans.slice();
  for (const g of pairGates(marks)) {
    const gux = g.axis[1], guy = -g.axis[0];
    const P = { e: g.C.e - gux * g.width / 2, n: g.C.n - guy * g.width / 2 };
    const S = { e: g.C.e + gux * g.width / 2, n: g.C.n + guy * g.width / 2 };
    const [ax, ay] = g.axis, Le = g.width;
    const { fwd, back } = gateSweep(P, gux, guy, ax, ay, g.width, Le, charted);
    if (fwd + back < GATE_SWEEP_MIN_M) continue;   // the gate brackets charted water: no corridor
    const ring = [
      { e: P.e - ax * back, n: P.n - ay * back }, { e: S.e - ax * back, n: S.n - ay * back },
      { e: S.e + ax * fwd, n: S.n + ay * fwd }, { e: P.e + ax * fwd, n: P.n + ay * fwd },
    ];
    chans.push({ ring, bb: bbOf(ring) });
  }
  return chans;
}

/** A corridor shallower than this along its axis, both ways together, is not swept at all. */
export const GATE_SWEEP_MIN_M = 1;

/**
 * How far a gate's corridor may run along its axis, each way, before it would first
 * touch a CHARTED channel ring - capped at `Le`.
 *
 * In the gate's own strip coordinates - u along the gate line from P (0) to S (w),
 * t along the axis from the gate line - a polygon first touches the swept line at
 * the smallest |t| of its boundary inside 0 <= u <= w. That is an endpoint of an
 * edge clipped to the strip, since t is linear along an edge, so the answer is
 * exact and O(edges). Any clipped edge reaching t = 0, or the gate's midpoint lying
 * inside a ring, means the gate line itself touches charted water: { fwd: 0, back: 0 }.
 * Rings whose box misses the full corridor's box are skipped.
 */
export function gateSweep(P, gx, gy, ax, ay, w, Le, rings) {
  let fwd = Le, back = Le;
  const corner = (u, t) => ({ e: P.e + gx * u + ax * t, n: P.n + gy * u + ay * t });
  const box = bbOf([corner(0, -Le), corner(w, -Le), corner(w, Le), corner(0, Le)]);
  const C = corner(w / 2, 0);
  for (const c of rings) {
    const bb = c.bb;
    if (bb.x1 < box.x0 || bb.x0 > box.x1 || bb.y1 < box.y0 || bb.y0 > box.y1) continue;
    if (pinp(C, c.ring)) return { fwd: 0, back: 0 };
    const r = c.ring;
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      const ua = (a.e - P.e) * gx + (a.n - P.n) * gy, ta = (a.e - P.e) * ax + (a.n - P.n) * ay;
      const ub = (b.e - P.e) * gx + (b.n - P.n) * gy, tb = (b.e - P.e) * ax + (b.n - P.n) * ay;
      let s0 = 0, s1 = 1;                            // the part of the edge inside 0 <= u <= w
      const du = ub - ua;
      if (Math.abs(du) < 1e-12) {
        if (ua < 0 || ua > w) continue;
      } else {
        let sA = -ua / du, sB = (w - ua) / du;
        if (sA > sB) { const x = sA; sA = sB; sB = x; }
        if (sA > s0) s0 = sA;
        if (sB < s1) s1 = sB;
        if (s0 > s1) continue;
      }
      const t0 = ta + (tb - ta) * s0, t1 = ta + (tb - ta) * s1;
      if ((t0 <= 0 && t1 >= 0) || (t0 >= 0 && t1 <= 0)) return { fwd: 0, back: 0 };   // reaches the gate line
      if (t0 > 0) fwd = Math.min(fwd, t0, t1);
      else back = Math.min(back, -t0, -t1);
    }
  }
  return { fwd, back };
}

// ── The Corps' river buoys (2026-11-23) ─────────────────────────────────────

/**
 * THE CORPS' RIVER BUOYS, NUMBERED FROM THE SAILING LINE (2026-11-23, "do the river buoy lanes").
 *
 * The Corps' buoy overlay (band enc_river) charts each buoy's hand (CATLAM) and no name, so `markId` gives none of
 * them a number or a channel, and `markPassRoute` read every one as "direction of buoyage not known": no route on a
 * river was asked to keep a buoy on its hand. What the river cells DO chart is the sailing line
 * (Recommended_Track_line, "Primary Sailing Line") down the channel, and measured against it every buoy lies on its
 * own hand's side - port-hand to the left of the way the river's miles increase, starboard-hand to the right: 86 of
 * 86 on the Arkansas in U37AR001, 105 of 105 in U37AR063, 27 of 27 on the White in U37AR001, a median 58 to 72 m off
 * it and nine in ten within 122 m. So the line says what a name would: the ORDER of the buoys along the channel, and,
 * from which side of it each hand lies on, the DIRECTION OF BUOYAGE.
 *
 * For each sailing line (its pieces joined end to end, `riverSailingLines`):
 *   - each unnamed river buoy within RIVER_MARK_LINE_M of it and abeam of it (not off either end) may be placed on it -
 *     its station along it and the side it lies on (one within RIVER_MARK_MIN_OFF_M of a line is on neither). A buoy
 *     abeam of two lines (a confluence) is placed on the nearer one whose vote it agrees with, else on the nearer;
 *   - the buoys VOTE the direction of buoyage: the line's own sense where RIVER_VOTE_AGREE of them (and
 *     RIVER_VOTE_MIN at least) lie on their hand's side for it, the other sense where that many lie on it for that,
 *     and none where they do not agree - nothing on that line is numbered then;
 *   - each buoy on its hand's side is numbered in the direction of buoyage as a chart numbers a channel, port-hand
 *     odd and starboard-hand even, each the next of its parity past the one before; a buoy on the other side is
 *     left unnumbered (the line does not say where its channel is);
 *   - one line's buoys share a channel name (`sys`) no charted name can be, nor begin (markRoots' prefix merge), and
 *     each carries an operator's name (`label`, routing.js markName). `river` marks it numbered here, and `along` is
 *     the direction of buoyage at it (the line's heading there, a unit [e, n]): a buoy with no numbered mark near it
 *     along her route - the next buoy of its hand is a median 850 to 950 m on, and one in ten more than 4 km - takes
 *     the way she runs past it from that (routing.js markPassRoute).
 *
 * ⚠ WHAT THE NUMBERS SAY, AND ALL THEY SAY: `markPassRoute` keeps a numbered buoy on its hand for the way she runs,
 * and that hand leaves it on the far side of her from the sailing line - upstream or down, she passes each one on
 * the sailing line's side. tests/river_marks.js holds it both ways.
 *
 * ⚠ NO PAIR LANE. The river's buoys stand staggered, not in pairs: in U37AR001 16 of 61 port-hand buoys have a
 * starboard-hand buoy within 500 m, and the nearest is a median 864 m off (1513 m in U37AR063), so `systemCenterline`
 * would pair them across the river on the diagonal and overstate the channel's width. Their systems are left out of
 * `ko.sys` (buildKeepouts): the lane between them is `buoyedReachLane`'s, the lane single marks buoy.
 *
 * The sailing line is no Rule 9 object (a recommended track: good practice - see channelPolys), only the frame the
 * buoys are read on. The numbers are this model's own: the chart names no buoy, and the page draws none of them.
 */
export const RIVER_BAND = 'enc_river';
/** Two pieces of a sailing line join where their ends lie this near (meters)... */
export const RIVER_LINE_JOIN_M = 25;
/** ... and the line runs on through the joint, turning no more than 45 degrees there. */
export const RIVER_LINE_JOIN_COS = Math.cos(45 * Math.PI / 180);
/** A buoy further than this from every sailing line is not numbered from one (meters). ⚠ NOT A WIDER NET THAN THE
 *  RIVER'S OWN BUOYS NEED (review 2026-11-23, item 3): at 300 m a harbor's entrance green 250 m off the line was
 *  numbered into the river's count, and a route down the river was taken 200 m across to pass it close. Measured, the
 *  farthest of the 222 buoys within 300 m of a line on the Arkansas and the White is 157 m off it, and the next 532 m. */
export const RIVER_MARK_LINE_M = 200;
/** ... nor one this near it: it lies on neither side (meters). */
export const RIVER_MARK_MIN_OFF_M = 5;
/** The fewest buoys whose sides say a line's direction of buoyage ... */
export const RIVER_VOTE_MIN = 3;
/** ... and the share of them that must agree on it. */
export const RIVER_VOTE_AGREE = 0.9;
/** How many times the buoys are placed again on the lines whose votes they agree with, the lines voting again each time. */
export const RIVER_PLACE_PASSES = 4;

/**
 * The river band's sailing lines in the frame's meters, each a list of {e, n} with its pieces joined: where a piece's
 * end lies within RIVER_LINE_JOIN_M of another's and the line runs on through the joint (RIVER_LINE_JOIN_COS), the
 * nearest and straightest such ends first, each end joined once and never back into its own line. The server cuts a line at every
 * tile's edge and a cell's line stops at the cell's, so one river comes as many pieces, in either sense; a piece
 * served twice is read once.
 *   (`take`, 2026-12-04: which features are the lines - the river band's sailing lines unless it says otherwise. A sea
 * chart's recommended tracks and its range lines are joined the same way: trackChans.)
 */
const isRiverLine = (f) => f.band === RIVER_BAND && f.cls === 'Recommended_Track_line';
// (a sea chart's line of class `cls`: trackChans, trackLines)
const seaLine = (cls) => (f) => f.band !== RIVER_BAND && f.cls === cls;
export function riverSailingLines(frame, feats, take = isRiverLine) {
  const pieces = [], seen = new Set();
  for (const f of feats || []) {
    if (!take(f)) continue;
    eachPath(readGeometry(f), (p) => {        // (each corner read first: readableFeatures - a null is not 0, 0)
      const pts = [];
      for (const c of p || []) {
        if (!Array.isArray(c)) continue;             // (a vertex that is not one: the model is built without it)
        const q = frame.toEN({ lon: c[0], lat: c[1] });
        if (!Number.isFinite(q.e) || !Number.isFinite(q.n)) continue;
        const z = pts[pts.length - 1];
        if (!z || Math.hypot(q.e - z.e, q.n - z.n) > 0.01) pts.push({ e: q.e, n: q.n });
      }
      if (pts.length < 2) return;
      // (by its ends, its middle and its count, whichever way it runs: the two halves of a line round an island share
      // their ends and may share a count)
      const a = pts[0], b = pts[pts.length - 1];
      const m0 = pts[(pts.length - 1) >> 1], m1 = pts[pts.length >> 1];
      const ka = `${Math.round(a.e)},${Math.round(a.n)}`, kb = `${Math.round(b.e)},${Math.round(b.n)}`;
      const key = `${ka < kb ? ka + '|' + kb : kb + '|' + ka}|${pts.length}`
        + `|${Math.round((m0.e + m1.e) / 2)},${Math.round((m0.n + m1.n) / 2)}`;
      if (seen.has(key)) return;
      seen.add(key);
      pieces.push(pts);
    });
  }
  const tip = (P, end) => (end ? P[P.length - 1] : P[0]);
  const away = (P, end) => {                     // the line's heading as it leaves the piece at that end
    const q = end ? P[P.length - 1] : P[0], p = end ? P[P.length - 2] : P[1];
    const L = Math.hypot(q.e - p.e, q.n - p.n) || 1;
    return [(q.e - p.e) / L, (q.n - p.n) / L];
  };
  const joins = [];
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      for (const ei of [0, 1]) {
        for (const ej of [0, 1]) {
          const a = tip(pieces[i], ei), b = tip(pieces[j], ej), d = Math.hypot(a.e - b.e, a.n - b.n);
          if (!(d <= RIVER_LINE_JOIN_M)) continue;
          const ua = away(pieces[i], ei), ub = away(pieces[j], ej), c = -(ua[0] * ub[0] + ua[1] * ub[1]);
          if (c < RIVER_LINE_JOIN_COS) continue;
          // ⚠ NEAREST AND STRAIGHTEST, NOT FIRST (review 2026-11-23, item 2): where three ends meet at one node - the main
          // river's two pieces and a tributary's, all at 0 m - distance alone left the tie to the features' order, and the
          // tributary was joined to the main river below the node and carried on its count. A turn costs up to
          // RIVER_LINE_JOIN_M of distance, all of it at RIVER_LINE_JOIN_COS.
          joins.push({ i, ei, j, ej, d, cost: d + RIVER_LINE_JOIN_M * (1 - c) / (1 - RIVER_LINE_JOIN_COS) });
        }
      }
    }
  }
  joins.sort((x, y) => x.cost - y.cost);
  const link = pieces.map(() => [null, null]), up = pieces.map((_, i) => i);
  const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (const c of joins) {
    if (link[c.i][c.ei] || link[c.j][c.ej] || root(c.i) === root(c.j)) continue;
    up[root(c.i)] = root(c.j);
    link[c.i][c.ei] = { p: c.j, end: c.ej };
    link[c.j][c.ej] = { p: c.i, end: c.ei };
  }
  // Each line walked from a free end (every line has two: a join never closes a ring).
  const used = pieces.map(() => false), lines = [];
  for (let s = 0; s < pieces.length; s++) {
    if (used[s] || (link[s][0] && link[s][1])) continue;
    const line = [];
    let p = s, from = link[s][0] ? 1 : 0;
    while (p != null && !used[p]) {
      used[p] = true;
      const P = from === 0 ? pieces[p] : pieces[p].slice().reverse();
      for (const q of P) {
        const z = line[line.length - 1];
        if (!z || Math.hypot(q.e - z.e, q.n - z.n) > 0.01) line.push(q);
      }
      const nx = link[p][1 - from];
      p = nx ? nx.p : null;
      from = nx ? nx.end : 0;
    }
    if (line.length >= 2) lines.push(line);
  }
  return lines;
}

/** Where `q` lies against the polyline `pts` (cumulative stations `cum`): its distance `d`, station `s`, signed offset
 *  `x` (positive to the RIGHT of the line's sense) and whether it lies off either end (`beyond`). */
function placeOnLine(pts, cum, q) {
  let bd = Infinity, x = 0, s = 0, seg = 1, tt = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy;
    if (!(l2 > 0)) continue;
    const t0 = ((q.e - a.e) * dx + (q.n - a.n) * dy) / l2, t = Math.max(0, Math.min(1, t0));
    const d = Math.hypot(q.e - a.e - t * dx, q.n - a.n - t * dy);
    if (d < bd) {
      bd = d; seg = i; tt = t0;
      x = dx * (q.n - a.n) - dy * (q.e - a.e) > 0 ? -d : d;
      s = cum[i - 1] + t * Math.sqrt(l2);
    }
  }
  const a = pts[seg - 1], b = pts[seg], L = Math.hypot(b.e - a.e, b.n - a.n) || 1;
  return { d: bd, s, x, u: [(b.e - a.e) / L, (b.n - a.n) / L],
           beyond: (seg === 1 && tt < 0) || (seg === pts.length - 1 && tt > 1) };
}

/**
 * Number the unnamed river buoys among `marks` (those `buildKeepouts` flags `riverBuoy`) from the sailing lines of
 * `feats`, IN PLACE - see the section's note above. Returns how many were numbered.
 */
export function numberRiverBuoys(frame, feats, marks) {
  const cands = (marks || []).filter((m) => m.riverBuoy);
  if (!cands.length) return 0;
  const lines = riverSailingLines(frame, feats).map((pts) => {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].e - pts[i - 1].e, pts[i].n - pts[i - 1].n));
    return { pts, cum, bb: bbOf(pts), on: [] };
  });
  // Each buoy's places: every line it stands abeam of within RIVER_MARK_LINE_M, nearest first (none for a buoy ON a line).
  const near = [];
  for (const m of cands) {
    const ps = [];
    let onOne = false;
    for (const L of lines) {
      if (!inBB(m, L.bb, RIVER_MARK_LINE_M)) continue;
      const pr = placeOnLine(L.pts, L.cum, m);
      if (pr.d < RIVER_MARK_MIN_OFF_M) onOne = true;
      else if (pr.d <= RIVER_MARK_LINE_M && !pr.beyond) ps.push({ L, m, s: pr.s, x: pr.x, u: pr.u, d: pr.d });
    }
    if (!onOne && ps.length) near.push(ps.sort((a, b) => a.d - b.d));
  }
  const vote = (on) => {
    if (on.length < RIVER_VOTE_MIN) return 0;
    const agree = on.filter((q) => q.m.side * q.x > 0).length / on.length;
    return agree >= RIVER_VOTE_AGREE ? 1 : agree <= 1 - RIVER_VOTE_AGREE ? -1 : 0;
  };
  const seat = (pick) => {
    for (const L of lines) L.on = [];
    for (const q of pick) q.L.on.push(q);
    for (const L of lines) L.dir = vote(L.on);
  };
  // ⚠ AT A CONFLUENCE, THE LINE IT STANDS ON ITS HAND'S SIDE OF (review 2026-11-23, M2a): a main river's red 70 m off
  // its own line stood 39 m off a tributary's, on that line's wrong side - placed on its nearest line it was left
  // unnumbered, and passed on the bank side. Each buoy takes the nearest of its lines whose vote it agrees with, else its
  // nearest; and as a buoy moves the lines vote again (one on its wrong side had outvoted a tributary's own buoys).
  let pick = near.map((ps) => ps[0]);
  for (let pass = 0; pass < RIVER_PLACE_PASSES; pass++) {
    seat(pick);
    const next = near.map((ps) => ps.find((q) => q.L.dir && q.m.side * q.x * q.L.dir > 0) || ps[0]);
    if (next.every((q, i) => q === pick[i])) break;
    pick = next;
  }
  seat(pick);
  // (each numbered buoy carries its own line, and every line of the read, for routing.js markPassRoute to ask which river
  // she is running at it - not enumerable, so no copy, post or string of the marks carries the lines' points)
  const slim = lines.map((L) => ({ pts: L.pts, cum: L.cum, bb: L.bb }));
  let count = 0;
  lines.forEach((L, k) => {
    const dir = L.dir;
    if (!dir) return;
    const sys = `~river-line-${k + 1}`;
    const own = L.on.filter((q) => q.m.side * q.x * dir > 0).sort((a, b) => dir * (a.s - b.s));
    let last = 0;
    const done = [];
    for (const q of own) {
      // (a buoy served twice - a point on a tile's edge - is one buoy, one number)
      const twin = done.find((t) => t.side === q.m.side && Math.hypot(t.e - q.m.e, t.n - q.m.n) < 3);
      let num = twin ? twin.num : last + 1;
      if (!twin) {
        if ((num % 2 === 0) !== (q.m.side > 0)) num++;
        last = num;
      }
      Object.assign(q.m, { num, sys, river: true, along: [dir * q.u[0], dir * q.u[1]],
                           label: q.m.side > 0 ? 'a starboard-hand river buoy' : 'a port-hand river buoy' });
      Object.defineProperty(q.m, 'riverLine', { value: slim[k], enumerable: false, configurable: true, writable: true });
      Object.defineProperty(q.m, 'riverLines', { value: slim, enumerable: false, configurable: true, writable: true });
      done.push(q.m);
      count++;
    }
  });
  return count;
}

/**
 * A human-readable category, so a refusal can say WHAT blocks it.
 *
 * `chan_mark` is here for completeness and is NOT reachable from
 * `buildKeepouts`, which handles marks and continues before this is called —
 * the buoy points it builds are labeled at the push site. It is the one answer
 * the two consoles gave differently before this file existed (ASV said "land"),
 * and it is why `tests/keepouts.py` pins the unreachability rather than
 * asserting the strings agree.
 */
export function nogoKind(role, depthbad, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  // The two Group 1 objects that stand in for a depth area say what they are (2026-10-12): "water shallower than 3.2 m"
  // over a dredged channel reads like a misdrawn chart, and over unsurveyed water it is not even true.
  if (role === 'unsurveyed') return 'unsurveyed water';
  if (depthbad && role === 'dredged') return `a dredged channel shallower than ${o.minDepthM.toFixed(1)} m`;
  if (depthbad) return `water shallower than ${o.minDepthM.toFixed(1)} m`;
  if (role === 'bridge_span') return 'a bridge too low for her';
  if (role === 'overhead') return 'an overhead line too low for her';
  if (role === 'land_point' || role === 'land_line') return 'a charted islet';
  if (role === 'dock' || role === 'dock_line') return 'a dock / pier';
  if (role === 'bridge') return 'a bridge support';
  if (role === 'hazard_area' || role === 'hazard_point' || role === 'hazard_line')
    return 'a charted hazard';
  if (role === 'chan_mark') return 'a channel buoy';
  if (role === 'dredged') return 'a dredged area';
  if (role === 'restricted') return 'a restricted area';
  if (role === 'shore_line') return 'the shoreline';
  return 'land';
}

// ── THE CHART'S LANE ON A RECOMMENDED TRACK (2026-12-04) ────────────────────────────────────────────────────────────

/**
 * A RECOMMENDED TRACK IS THE CHART'S LANE, AND A RANGE WITH IT (2026-12-04, phase 4 of "chart first, buoys by role" -
 * Andy's plan of 2026-12-03, and his call on it: recommended tracks and ranges count as the chart's lane, and a range
 * line is kept to the right of). Until now only a Fairway and a Dredged Area were (channelPolys): the chart's lane rode
 * three quarters of the way across either, and a track - good practice, not Rule 9 - was read nowhere but on a river, as
 * the frame the Corps' buoys are numbered on (riverSailingLines). A mariner reads the chart's lanes first, and a track is
 * one: the line the chart says to run.
 *
 * WHAT THIS LAYS. For each recommended track of a sea chart (Recommended_Track_line), its pieces joined end to end as a
 * river's sailing line's are, a CORRIDOR about it: at each TRACK_STEP_M of it, as far either side as the water runs square
 * to it (the first wall on the model with no mark in it - a mark is no wall), no further than TRACK_HALF_MAX_M, and the
 * SAME both sides - the nearer - so the line is its middle. The chart's lane rides it as it rides a fairway (routing.js
 * chartOwnership, chartedChannelLane): three quarters of the way across - half the corridor's half-width to starboard of
 * the line for the way she runs, the centerline to port.
 *   ⚠ A RANGE IS LAID BY ITS TRACK. A range line (Navigation_Line) runs on past the water it leads through, out to its
 * lights - over the shoals and the land between them. The water a range leads through is charted as a recommended track
 * ON it: in his Portsmouth chart each of the four tracks lies on a range line, each range running on past its track. So
 * only tracks lay a corridor, and a corridor on a range line (TRACK_ON_RANGE_M) is the range's: `src` 'range', and the
 * banner says "right of the range line".
 *   ⚠ ... EVEN A LEADING LINE (2026-12-04). The chart read keeps a range line's category now (asv_console.py
 * ENC_KEEP_PROPS: CATNAV, Andy's "keep CATNAV"), so a leading line (3) can be told from a clearing line (1) or a transit
 * line (2). It lays no corridor of its own all the same. Built first to lay one where no track lies on it, the review
 * found it laying corridors on a range's run toward its lights, past its track: the chart is read in a box, a range
 * line is cut at cell and tile edges, and a box that holds a range's far piece without the piece its track lies on
 * held a leading line with no track on it (Kaneohe Bay: two corridors, 375 m and 140 m; master none). Read whole, every
 * one of the 67 leading lines in NOAA's cells on disk has a track on it - so a corridor of its own buys nothing on
 * NOAA's charts, and can only be wrong (tests/chart_order.js 7).
 *   ⚠ NO BUOY INSIDE IT (his call: a lateral buoy's side is a HARD veto). Within TRACK_MARK_HOLD_M along the line of a
 * lateral or safe-water mark abeam of it, the corridor reaches no nearer the line than the mark does, less the mark's
 * watch circle (a floating buoy's charted depth, TRACK_MARK_CIRCLE_MAX_M at most - watchcircles.js watchRadiusM's rule),
 * so the corridor stops inside the buoys; a mark ON the line closes it there. Which hand she passes each mark on is
 * still the marks' to say: routing.js channelLaneRoute gives the chart's lane way where it would leave one on its wrong
 * hand (CHART_GIVE_WAY_M).
 *   ⚠ THE LEAST OVER TRACK_EASE_M EITHER SIDE, so a wall or a mark abeam of one step narrows the corridor before it and
 * after it too: the lane is eased to it, not stepped at it. And where the line bends, no wider than the bend's radius,
 * so the corridor's inside edge never folds over itself.
 *   (Where the corridor is narrower than TRACK_MIN_HALF_M either side there is no room to keep right of the line, and
 * none is laid there: the stages after it - the buoyed reach, the natural channel, the marks - lane her as before.)
 *   (Where the line runs in a Fairway or a Dredged Area the polygon is the channel and the line lays nothing there: the
 * polygon's own edges say how wide the channel is, the line does not. And a corridor beside one stops at its edge, as at
 * a wall: a track 120 m beside a Dredged Area, its corridor across the dredged channel, took her lane out of it - the
 * review of phase 4.)
 *   ⚠ THE WALLS ARE READ EVERY TRACK_RAY_M ALONG THE LINE, not only at its samples: a jetty 10 m wide between two
 * samples 25 m apart was inside a corridor 150 m wide, and the lane rode at it (the review of phase 4). Each sample's
 * half-width is the least of its rays.
 *   (Not a river's sailing line: it already says which side of it each of the Corps' buoys stands, and on a river the
 * channel the Corps dredges is the river's deep water - ON A RIVER, THE CHANNEL FIRST. A lane on it is a later call.)
 * Each corridor is a ring of `ko.trackChans` (`charted`, `src` 'track' or 'range', `line`: the line in meters) - beside
 * `ko.chans`, not in it: the survey's span and turn rules, channel first and the deep-water rules read `ko.chans` and
 * stay as they were. Only the lane's chart rings read both (routing.js chartRings).
 */
export const TRACK_STEP_M = 25;
/** The walls either side of the line are read this often along it (meters). */
export const TRACK_RAY_M = 5;
/** The farthest a corridor reaches either side of its line, meters (my number, 2026-12-04: she rides at most half of it,
 *  75 m, to starboard of the line). */
export const TRACK_HALF_MAX_M = 150;
/** A corridor narrower than this either side of its line is no lane (meters). */
export const TRACK_MIN_HALF_M = 15;
/** How far along the line a mark abeam of it bounds the corridor either way (meters). */
export const TRACK_MARK_HOLD_M = 200;
/** The corridor is the least over this either side along the line (meters). */
export const TRACK_EASE_M = 100;
/** A track this near a range line, at the median of its samples, is the range's (meters). */
export const TRACK_ON_RANGE_M = 5;
/** A buoy's watch circle at most, meters - watchcircles.js WATCH_DEPTH_CAP_M, named here because watchcircles.js imports
 *  this module (tests/chart_order.js holds the two equal). */
export const TRACK_MARK_CIRCLE_MAX_M = 80;

export function trackChans(frame, feats, model, chans) {
  const out = [];
  const real = (chans || []).filter((c) => c.charted);
  const inReal = (p) => real.some((c) => inBB(p, c.bb, 0) && pinp(p, c.ring));
  const walls = { polys: model.polys || [], lines: model.lines || [], points: (model.points || []).filter((p) => !markNotWall(p)) };
  const circleR = (q, floats) => (floats && Number.isFinite(q.depthM) ? Math.min(TRACK_MARK_CIRCLE_MAX_M, Math.max(0, q.depthM)) : 0);
  // (the marks a corridor stops inside: every lateral mark, buoy or beacon, and every safe-water aid)
  const holds = [...(model.marks || []).map((m) => ({ e: m.e, n: m.n, R: circleR(m, !m.fixed) })),
                 ...(model.aids || []).filter((a) => a.role === 'safe-water').map((a) => ({ e: a.e, n: a.n, R: circleR(a, !!a.floating) }))];
  const ranges = riverSailingLines(frame, feats, seaLine('Navigation_Line'));
  const onRange = (p) => {
    let d = Infinity;
    for (const L of ranges) for (let i = 1; i < L.length; i++) d = Math.min(d, dSeg(p, L[i - 1], L[i]));
    return d;
  };
  // (the first wall square to the line, marched by the clearance to the walls, TRACK_HALF_MAX_M at most - and the edge
  //  of a Fairway or a Dredged Area, read every TRACK_RAY_M out)
  const firstWall = (o, ux, uy) => {
    let t = 0, w = TRACK_HALF_MAX_M;
    for (let k = 0; k < 400 && t < TRACK_HALF_MAX_M; k++) {
      const c = clearanceM({ e: o.e + ux * t, n: o.n + uy * t }, walls, TRACK_HALF_MAX_M - t + 1);
      if (c < 0.5) { w = t; break; }
      t += c;
    }
    if (real.length) for (let d = TRACK_RAY_M; d < w; d += TRACK_RAY_M) if (inReal({ e: o.e + ux * d, n: o.n + uy * d })) return d - TRACK_RAY_M / 2;
    return w;
  };
  const lay = (line) => {
    // (the line resampled every TRACK_STEP_M)
    const S = [line[0]];
    let carry = 0;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], L = Math.hypot(b.e - a.e, b.n - a.n);
      let d = TRACK_STEP_M - carry;
      for (; d < L; d += TRACK_STEP_M) S.push({ e: a.e + (b.e - a.e) * d / L, n: a.n + (b.n - a.n) * d / L });
      carry = L - (d - TRACK_STEP_M);
    }
    const z = line[line.length - 1], y = S[S.length - 1];
    if (Math.hypot(z.e - y.e, z.n - y.n) > 1) S.push(z);
    const N = S.length;
    if (N < 3) return;
    // (her heading along the line at each sample, over a step either way)
    const U = S.map((_, i) => {
      const a = S[Math.max(0, i - 1)], b = S[Math.min(N - 1, i + 1)], L = Math.hypot(b.e - a.e, b.n - a.n) || 1;
      return [(b.e - a.e) / L, (b.n - a.n) / L];
    });
    const RAYS = Math.floor(TRACK_STEP_M / 2 / TRACK_RAY_M);
    const w0 = S.map((p, i) => {
      if (inReal(p) || clearanceM(p, walls, 1) < 0.5) return 0;
      const [ux, uy] = U[i];
      let w = TRACK_HALF_MAX_M;
      // (each ray square to the line, TRACK_RAY_M apart along it about the sample)
      for (let r = -RAYS; r <= RAYS && w > 0; r++) {
        const o = { e: p.e + ux * r * TRACK_RAY_M, n: p.n + uy * r * TRACK_RAY_M };
        w = Math.min(w, firstWall(o, uy, -ux), firstWall(o, -uy, ux));
      }
      // (where the line bends, no wider than the bend's radius: its inside edge never folds over itself)
      const a = U[Math.max(0, i - 1)], b = U[Math.min(N - 1, i + 1)];
      const th = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1])));
      if (th > 1e-6) w = Math.min(w, 0.9 * (2 * TRACK_STEP_M) / th);
      return w;
    });
    // NO BUOY INSIDE IT: each mark abeam of the line, within TRACK_MARK_HOLD_M along it
    for (const m of holds) {
      let bi = -1, bd = Infinity;
      for (let i = 0; i < N; i++) { const d = Math.hypot(S[i].e - m.e, S[i].n - m.n); if (d < bd) { bd = d; bi = i; } }
      if (bd > TRACK_HALF_MAX_M + m.R) continue;                                   // (far off it)
      const [ux, uy] = U[bi], al = (m.e - S[bi].e) * ux + (m.n - S[bi].n) * uy;
      if ((bi === 0 && al < -TRACK_STEP_M) || (bi === N - 1 && al > TRACK_STEP_M)) continue;   // (off either end)
      const x = Math.abs((m.e - S[bi].e) * uy - (m.n - S[bi].n) * ux), lim = Math.max(0, x - m.R);
      const k = Math.ceil(TRACK_MARK_HOLD_M / TRACK_STEP_M);
      for (let i = Math.max(0, bi - k); i <= Math.min(N - 1, bi + k); i++) w0[i] = Math.min(w0[i], lim);
    }
    const k = Math.max(1, Math.round(TRACK_EASE_M / TRACK_STEP_M));
    const w = w0.map((_, i) => { let v = Infinity; for (let j = Math.max(0, i - k); j <= Math.min(N - 1, i + k); j++) v = Math.min(v, w0[j]); return v; });
    // each run TRACK_MIN_HALF_M or more either side, three samples at least, a corridor of its own
    for (let i = 0; i < N;) {
      if (!(w[i] >= TRACK_MIN_HALF_M)) { i++; continue; }
      let j = i;
      while (j + 1 < N && w[j + 1] >= TRACK_MIN_HALF_M) j++;
      if (j - i >= 2) {
        const L = [], R = [], ds = [];
        for (let q = i; q <= j; q++) {
          const [ux, uy] = U[q];
          L.push({ e: S[q].e - uy * w[q], n: S[q].n + ux * w[q] });
          R.push({ e: S[q].e + uy * w[q], n: S[q].n - ux * w[q] });
          ds.push(onRange(S[q]));
        }
        ds.sort((a, b) => a - b);
        const ring = [...R, ...L.reverse()];
        out.push({ ring, bb: bbOf(ring), charted: true, src: ds[ds.length >> 1] <= TRACK_ON_RANGE_M ? 'range' : 'track',
                   line: S.slice(i, j + 1) });
      }
      i = j + 1;
    }
  };
  for (const line of trackLines(frame, feats)) lay(line);
  return out;
}
/** A sea chart's recommended tracks, each joined end to end (EN polylines) - `ko.trackLines`: routing.js markPassRoute
 *  keeps a safe-water mark within TRACK_HALF_MAX_M of one to port, close, as it does one with a channel about it. */
export function trackLines(frame, feats) {
  return riverSailingLines(frame, feats, seaLine('Recommended_Track_line'));
}

// ── THE CHART'S ROUTING MEASURES (2026-12-04) ──────────────────────────────────────────────────────────────────────

/**
 * THE CHART'S ROUTING MEASURES, AS FACTS (Andy, 2026-12-04: "In the ENC there is other types of channels that the ASV is
 * not recognizing. Approaches to harbors have Fairways, Recommended Tracks, Navigation Lines, Two-Way Route, etc. Take
 * these ENC components and apply them to the path following routines so the ASV recognizes them."). The console serves
 * them as the roles `route`, `tss_zone` and `precaution` (asv_console.py ENC_ROLES); none of them is a keep-out, and none
 * is in `ko.chans` - the survey's channel rules, the Rule 9 scope and deep water first read that list and stay as they
 * were. Each is a ring of its own list, in the frame's meters, outer rings only (a lane is cut at the cells' seams into
 * pieces that touch, and a march across them reads them as one):
 *   `ko.routes`      [{ring, bb, kind, src, orient, oneWay, unread, name}] - each lane of a route:
 *                    kind 'twoway' (a two-way route part), 'deepwater' (a deep-water route part), 'tss' (a traffic
 *                    separation scheme's lane), 'reclane' (a recommended traffic lane part);
 *                    `orient` the line it runs on, degrees true (ORIENT) - for a one-way lane the direction of its flow -
 *                    or null where the chart copy carries none;
 *                    `oneWay` a scheme's lane and a recommended traffic lane always, a route part whose TRAFIC is 1, 2 or
 *                    3 (inbound, outbound, one-way); `unread` a one-way lane with no direction: it is kept out of, never
 *                    guessed (routeFlow);
 *                    `src` what the chart's lane calls it: 'route', 'deepwater', 'tss' (routing.js chartRings);
 *                    `name` its INFORM or OBJNAM ("Boston Harbor Traffic Lane Outbound"), '' where it has neither;
 *                    `holdsChannel` a lane that holds a charted channel or a track's corridor (ringHolds, below).
 *   `ko.sepZones`    [{ring, bb}] - a scheme's separation zones.
 *   `ko.precautions` [{ring, bb, name}] - precautionary areas, named on the plan (his call: no route change).
 * HIS CALLS on what each is FOR (2026-12-04): a two-way route and a two-way deep-water route are ridden like a fairway
 * (routing.js chartRings, channelfirst.js); a scheme's lanes are used with the flow, on the starboard edge, never against
 * it, the separation zone never run along, a lane crossed square to its flow (routeFlow); a precautionary area is named
 * (passage.js precautionSaid).
 */
export const ROUTE_KIND = {
  Two_Way_Route_Part_area: 'twoway', Deep_Water_Route_Part_area: 'deepwater',
  Traffic_Separation_Scheme_Lane_Part_area: 'tss', Recommended_Traffic_Lane_Part_area: 'reclane',
};
const ROUTE_SRC = { twoway: 'route', deepwater: 'deepwater', tss: 'tss', reclane: 'tss' };
/** The outer rings of a polygon feature, in the frame's meters (3 points or more). */
function outerRings(frame, g) {
  const outers = !g ? [] : g.type === 'Polygon' ? [g.coordinates[0]]
    : g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : [];
  return outers.filter((rg) => rg && rg.length >= 3).map((rg) => rg.map((c) => frame.toEN({ lon: c[0], lat: c[1] })));
}
/** A chart attribute that should be a number, as one - or null (absent is unknown, never 0). */
const numOr = (v) => { const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
                       return Number.isFinite(x) ? x : null; };
export function routeAreas(frame, feats, held = []) {
  const routes = [], sepZones = [], precautions = [];
  for (const f of feats || []) {
    if (!f || !f.geometry) continue;
    const pr = f.props || {};
    const name = String(pr.INFORM || pr.OBJNAM || '').trim();
    if (f.role === 'route') {
      const kind = ROUTE_KIND[f.cls];
      if (!kind) continue;
      const o = numOr(pr.ORIENT), orient = o == null ? null : ((o % 360) + 360) % 360;
      const tr = numOr(pr.TRAFIC);
      const oneWay = kind === 'tss' || kind === 'reclane' || tr === 1 || tr === 2 || tr === 3;
      for (const ring of outerRings(frame, f.geometry))
        routes.push({ ring, bb: bbOf(ring), kind, src: ROUTE_SRC[kind], orient, oneWay, unread: oneWay && orient == null,
                      name });
    } else if (f.role === 'tss_zone') {
      for (const ring of outerRings(frame, f.geometry)) sepZones.push({ ring, bb: bbOf(ring) });
    } else if (f.role === 'precaution') {
      for (const ring of outerRings(frame, f.geometry)) precautions.push({ ring, bb: bbOf(ring), name });
    }
  }
  for (const r of routes) r.holdsChannel = held.some((c) => ringHolds(r, c));
  return { routes, sepZones, precautions };
}

/** A ROUTE'S LANE THAT HOLDS A CHARTED CHANNEL IS THE CHANNEL'S THERE (the review, 2026-12-04). Ridden as a route, a
 *  deep-water route laid about a dredged channel took her out of the channel: in the route already, she was measured in
 *  it and never brought into the channel 150 m beside her - 37 m east of the channel's middle before the routing
 *  measures, 201-250 m east of it in a 1.6 km route. A lane whose ring holds a Fairway's or a Dredged Area's ring or a
 *  track's corridor (`held`: buildKeepouts) - a corner of one inside the other and more than ROUTE_HOLDS_TOL_M from its
 *  edge, or an edge of one across an edge of the other at ROUTE_HOLDS_DEG or more, clear of both ends - is marked
 *  `holdsChannel`, and is no ring of the chart's lane or of channel first (routing.js chartRings, channelfirst.js
 *  cfRings): there the channel governs as it did before. Its flow is still held (armFlow reads ko.routes). Two charted
 *  side by side - one edge shared, cut at one seam - hold neither. */
export const ROUTE_HOLDS_TOL_M = 1;
export const ROUTE_HOLDS_DEG = 5;
const bbMeet = (a, b) => !(a.x0 > b.x1 || b.x0 > a.x1 || a.y0 > b.y1 || b.y0 > a.y1);
const ringEdgeDist = (p, rg) => {
  let d = Infinity;
  for (let i = 0, j = rg.length - 1; i < rg.length; j = i++) d = Math.min(d, dSeg(p, rg[j], rg[i]));
  return d;
};
export function ringHolds(r, c) {
  if (!bbMeet(r.bb, c.bb)) return false;
  const deep = (p, A) => inBB(p, A.bb, 0) && pinp(p, A.ring) && ringEdgeDist(p, A.ring) > ROUTE_HOLDS_TOL_M;
  for (const p of c.ring) if (deep(p, r)) return true;
  for (const p of r.ring) if (deep(p, c)) return true;
  const S = Math.sin(ROUTE_HOLDS_DEG * Math.PI / 180), T = ROUTE_HOLDS_TOL_M;
  const A = r.ring, B = c.ring;
  for (let i = 0, j = A.length - 1; i < A.length; j = i++) {
    const a = A[j], b = A[i], ux = b.e - a.e, uy = b.n - a.n, lu = Math.hypot(ux, uy);
    if (!(lu > 2 * T) || !bbMeet({ x0: Math.min(a.e, b.e), x1: Math.max(a.e, b.e), y0: Math.min(a.n, b.n), y1: Math.max(a.n, b.n) }, c.bb)) continue;
    for (let k = 0, l = B.length - 1; k < B.length; l = k++) {
      const p = B[l], q = B[k], vx = q.e - p.e, vy = q.n - p.n, lv = Math.hypot(vx, vy), den = ux * vy - uy * vx;
      if (!(lv > 2 * T) || Math.abs(den) < S * lu * lv) continue;
      const t = ((p.e - a.e) * vy - (p.n - a.n) * vx) / den, s = ((p.e - a.e) * uy - (p.n - a.n) * ux) / den;
      if (t * lu > T && (1 - t) * lu > T && s * lv > T && (1 - s) * lv > T) return true;
    }
  }
  return false;
}

// ── TRAFFIC LANES WITH THE FLOW (2026-12-04) ──────────────────────────────────────────────────────────────────────────

/**
 * HIS CALL (2026-12-04, "Use lanes with the flow"): in a traffic separation scheme she uses a lane WITH ITS FLOW - as a
 * ship does - never against it; never along the separation zone; and crosses a lane, or the zone, square to the flow.
 * A one-way lane of any routing measure the same (a recommended traffic lane part; a deep-water route part whose TRAFIC
 * says one way).
 *
 * THE RULE, OF A COURSE `brg` AT A POINT (flowDirOk): in a one-way lane, within FLOW_WITH_DEG of its flow, or within
 * FLOW_CROSS_DEG of square to it (either way across); in a separation zone, square to the flow of the lanes beside it
 * only; in a one-way lane whose direction the chart copy does not carry (`unread`, routeAreas), never - it is kept out
 * of, not guessed - unless her route starts or ends in it (armFlow: there it is released, and said).
 *
 * ⚠ AN ARMED LAYER, NOT A KEEP-OUT (`ko.flow`, as `ko.deep` is). A planner that lays a PASSAGE arms it (armFlow:
 * passage.js planNogoRoute and routePlan's transit legs); legClearEN then refuses a leg against it, and the route search
 * moves on the grid only in the directions it allows (routing.js routeAround, flowRaster). The guard, the punch, the
 * readouts and a maneuver never see it: a lane is no wall to a vessel already in it, and the way round a contact is not
 * held to it.
 */
export const FLOW_WITH_DEG = 45;     // with the flow: within this of it (my number; an 8-way grid's own step is 45)
export const FLOW_CROSS_DEG = 25;    // crossing: within this of square to it (my number; an 8-way grid needs 22.5)
export const FLOW_MIN_LEG_M = 30;    // a leg shorter than this is not judged: her own position or a split point joined
                                     // to the search's grid (a cell or less), a smoothing step - the grid's moves are
                                     // held to it cell by cell (routing.js flowRaster). OPEN (the review, 2026-12-04):
                                     // a chain of such legs is judged by none of them; the reach lane's own gate
                                     // refused the one the review built.
const flowGap = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
/** Whether a course `brg` (degrees true) keeps the rule in the flow area `c` (FLOW, above). */
export function flowDirOk(brg, c) {
  if (c.orient == null) return false;
  const d = flowGap(brg, c.orient);
  return Math.abs(90 - d) <= FLOW_CROSS_DEG || (!c.zone && d <= FLOW_WITH_DEG);
}
/** The flow areas of a model (routeAreas): each one-way lane {ring, bb, orient (null: unread), zone: false, name} and
 *  each separation zone {ring, bb, orient: the flow of the nearest one-way lane whose direction is read (a scheme's two
 *  lanes run opposite ways either side of its zone, and square to one is square to the other), zone: true}. Null where
 *  there are none. */
export function flowAreas(ko) {
  const lanes = ((ko && ko.routes) || []).filter((c) => c.oneWay)
    .map((c) => ({ ring: c.ring, bb: c.bb, orient: c.unread ? null : c.orient, zone: false, name: c.name || '' }));
  const told = lanes.filter((c) => c.orient != null);
  // (the nearest lane first by its box: a lane whose box lies further off than the nearest found is not walked - the
  //  review, 2026-12-04: walked whole, 8-16 lanes of 600 points took 1-3 s)
  const bbGap = (a, b) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));
  const zones = ((ko && ko.sepZones) || []).map((z) => {
    let best = null, bd = Infinity;
    const byBox = told.map((c) => [bbGap(z.bb, c.bb), c]).sort((x, y) => x[0] - y[0]);
    for (const [gp, c] of byBox) {
      if (gp > bd) break;
      for (const p of z.ring) {
        for (let i = 0, j = c.ring.length - 1; i < c.ring.length; j = i++) {
          const d = dSeg(p, c.ring[j], c.ring[i]);
          if (d < bd) { bd = d; best = c; }
        }
      }
    }
    return { ring: z.ring, bb: z.bb, orient: best ? best.orient : null, zone: true, name: '' };
  });
  const areas = [...lanes, ...zones];
  return areas.length ? areas : null;
}
// (the areas cached on the CHART's lists - ko.routes, ko.sepZones - not on the model: a passage's model is a new object
//  each time it carries the contacts moored about her (passage.js passageKo), and keyed on it each plan read the areas
//  again - the review, 2026-12-04. The armed model is cached on the model itself: never another's.)
const FLOW_AREAS = new WeakMap(), FLOW_ARMED = new WeakMap();
function flowAreasOf(ko) {
  const r = ko.routes, z = ko.sepZones;
  if (!r) return flowAreas(ko);
  const hit = FLOW_AREAS.get(r);
  if (hit && hit.z === z) return hit.all;
  const all = flowAreas(ko);
  FLOW_AREAS.set(r, { z, all });
  return all;
}
/**
 * THE KEEP-CLEAR BUFFER, ARMED ON THE MODEL A PLANNER LAYS ROUTES ON (2027-01-02): `ko` with `bufferM` set, as a traffic
 * lane's flow is armed on it (armFlow). A planner searches at the guard's standoff first, a margin above the operator's
 * buffer, and several stages search after it, each on this model or on one derived from it. The search reads `bufferM`
 * (routing.js routeAround, its snap): her leg out of a berth inside the buffer, or into one, keeps the buffer's own
 * law however wide the search's margin is. A model derived from this one carries it, because each is made by a
 * spread; one built field by field would drop it, and tests/berth_way_out.js 3b asks each derivation. `ko` itself is
 * not changed, and is handed back where it is armed with that buffer already.
 * THE ARMED MODEL IS KEPT ON THE MODEL IT WAS MADE FROM, one buffer at a time, so a plan asked again is handed the same
 * object and what is kept on that (the watch circles, a lane's flow) is found again. It is handed back only while it
 * still holds every list the model holds now: a model whose list was replaced since is armed afresh.
 */
const BUFFER_ARMED = new WeakMap();
const sameLists = (armed, ko) => {
  let n = 0;
  for (const k of Object.keys(ko)) { if (k === "bufferM") continue; if (armed[k] !== ko[k]) return false; n++; }
  return Object.keys(armed).length === n + 1;
};
export function armBuffer(ko, bufM) {
  if (!ko || ko.bufferM === bufM) return ko;
  const hit = BUFFER_ARMED.get(ko);
  if (hit && hit.bufferM === bufM && sameLists(hit, ko)) return hit;
  const out = { ...ko, bufferM: bufM };
  BUFFER_ARMED.set(ko, out);
  return out;
}
/**
 * `ko` with its flow ARMED for a passage from and to the points `ends` (frame meters): `ko.flow` = {areas, bb, released}
 * - `released` the unread lanes her route starts or ends in, the rule lifted in them (a route out of one has no
 * direction to keep, and kept out of it, she could not leave). `ko` itself where it has no flow area. Cached per model
 * where nothing is released.
 */
export function armFlow(ko, ends = []) {
  if (!ko) return ko;
  const all = flowAreasOf(ko);
  if (!all) return ko;
  const at = (c) => ends.some((p) => p && inBB(p, c.bb, 0) && pinp(p, c.ring));
  const released = all.filter((c) => c.orient == null && at(c));
  const areas = released.length ? all.filter((c) => !released.includes(c)) : all;
  if (!released.length) { const hit = FLOW_ARMED.get(ko); if (hit) return hit; }
  const out = { ...ko, flow: { areas, bb: areas.length ? bbOf(areas.flatMap((c) => [{ e: c.bb.x0, n: c.bb.y0 }, { e: c.bb.x1, n: c.bb.y1 }])) : null,
                               released } };
  if (!released.length) FLOW_ARMED.set(ko, out);
  return out;
}
/** Whether a course `brg` keeps the rule at the point `p` in every flow area of `flow` it lies in. */
export function flowOkAt(p, brg, flow) {
  for (const c of flow.areas) if (inBB(p, c.bb, 0) && pinp(p, c.ring) && !flowDirOk(brg, c)) return false;
  return true;
}
/** Whether the leg ae -> be (frame meters) keeps the rule wherever it is in a flow area - a leg under FLOW_MIN_LEG_M is
 *  not judged. EXACT: a leg whose course an area does not allow is refused if it touches that area at all (an end in it,
 *  or an edge of it crossed). (Asked at samples 10 m apart, a leg south past the corner of a north-bound lane clipped
 *  6 m of it unseen - the suite's first run.) */
export function flowLegClear(ae, be, flow) {
  if (!flow || !flow.bb) return true;
  const de = be.e - ae.e, dn = be.n - ae.n, L = Math.hypot(de, dn);
  if (!(L >= FLOW_MIN_LEG_M)) return true;
  const x0 = Math.min(ae.e, be.e), x1 = Math.max(ae.e, be.e), y0 = Math.min(ae.n, be.n), y1 = Math.max(ae.n, be.n);
  const b = flow.bb;
  if (x1 < b.x0 || x0 > b.x1 || y1 < b.y0 || y0 > b.y1) return true;
  const brg = (Math.atan2(de, dn) * 180 / Math.PI + 360) % 360;
  for (const c of flow.areas) {
    if (x1 < c.bb.x0 || x0 > c.bb.x1 || y1 < c.bb.y0 || y0 > c.bb.y1 || flowDirOk(brg, c)) continue;
    if (pinp(ae, c.ring) || pinp(be, c.ring)) return false;
    const rg = c.ring;
    for (let i = 0, j = rg.length - 1; i < rg.length; j = i++) if (segsCross(ae, be, rg[j], rg[i])) return false;
  }
  return true;
}
/** Whether the segments a-b and c-d meet (touching counts). */
function segsCross(a, b, c, d) {
  const o = (p, q, r) => { const v = (q.e - p.e) * (r.n - p.n) - (q.n - p.n) * (r.e - p.e); return v > 0 ? 1 : v < 0 ? -1 : 0; };
  const on = (p, q, r) => Math.min(p.e, r.e) <= q.e && q.e <= Math.max(p.e, r.e) && Math.min(p.n, r.n) <= q.n && q.n <= Math.max(p.n, r.n);
  const o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  return (o1 === 0 && on(a, c, b)) || (o2 === 0 && on(a, d, b)) || (o3 === 0 && on(c, a, d)) || (o4 === 0 && on(c, b, d));
}
/** WHAT REFUSED A PASSAGE LEG THAT NOTHING ON ITS STRAIGHT LINE BLOCKS: a traffic lane's rule (the review, 2026-12-04).
 *  A Go-To across a strait spanned by a lane whose direction the chart copy does not carry was refused "every path
 *  crosses a nogo zone" - a zone that was not there - and a transit's refused leg was said blocked by one. In
 *  firstBlockAlong's shape - {at (lat/lon), info: {kind, type 'poly', ring}, distance} - the first flow area along a -> b
 *  whose rule its course breaks (`ko`'s own armed flow, else armFlow's for a passage from a to b), or null: a leg under
 *  FLOW_MIN_LEG_M, or none. */
export const FLOW_KIND_AGAINST = 'a traffic lane against its flow';
export const FLOW_KIND_UNREAD = 'a traffic lane whose direction this chart copy does not carry';
export const FLOW_KIND_ZONE = 'a traffic separation zone (crossed only square)';
export function flowBlockAlong(a, b, frame, ko) {
  if (!ko || !frame || !a || !b) return null;
  const ae = frame.toEN(a), be = frame.toEN(b), de = be.e - ae.e, dn = be.n - ae.n, L = Math.hypot(de, dn);
  if (!(L >= FLOW_MIN_LEG_M)) return null;
  const fl = (ko.flow ? ko : armFlow(ko, [ae, be])).flow;
  if (!fl || !fl.areas) return null;
  const brg = (Math.atan2(de, dn) * 180 / Math.PI + 360) % 360;
  let best = null;
  for (const c of fl.areas) {
    if (flowDirOk(brg, c)) continue;
    let t = pinp(ae, c.ring) ? 0 : Infinity;
    const rg = c.ring;
    for (let i = 0, j = rg.length - 1; t > 0 && i < rg.length; j = i++) {
      const p = rg[j], q = rg[i];
      if (!segsCross(ae, be, p, q)) continue;
      const vx = q.e - p.e, vy = q.n - p.n, den = de * vy - dn * vx;
      const u = den ? ((p.e - ae.e) * vy - (p.n - ae.n) * vx) / den : ((p.e - ae.e) * de + (p.n - ae.n) * dn) / (L * L);
      t = Math.min(t, Math.max(0, Math.min(1, u)));
    }
    if (t < Infinity && (!best || t < best.t)) best = { t, c };
  }
  if (!best) return null;
  const c = best.c, p = { e: ae.e + de * best.t, n: ae.n + dn * best.t };
  return { at: frame.fromEN(p.e, p.n), distance: L * best.t,
           info: { kind: c.zone ? FLOW_KIND_ZONE : c.orient == null ? FLOW_KIND_UNREAD : FLOW_KIND_AGAINST, type: 'poly', ring: c.ring } };
}

// ── A CORNER THAT CANNOT BE READ (2027-01-01) ───────────────────────────────────────────────────────────────────────
//
// A chart corner is a longitude and a latitude. The model trusted each one as it came, and a ring with ONE corner that
// is not a number stopped being a keep-out: every comparison with a NaN is false, so the two edges at that corner
// answered no test, the crossing count lost them, and the MIDDLE of a 100 m island read as clear water with 50 m of
// room. A `null` is worse in its own way: arithmetic reads it as 0, so a corner that was never written became a corner
// at 0, 0, the shape a sliver thousands of kilometers long, and the list's grid ran out of memory filing it. Suspected
// in the review of 2026-11-29 and shown on 2027-01-01 (tests/damaged_shapes.js 1-1f).
//
// What is kept of a damaged shape is what the chart still says, and one rule covers what it no longer says:
//   * the corners that read stay, in their order: a ring of three or more is still a ring, a line of two still a line.
//     (Every reader of a ring joins its last corner to its first, so a ring that lost its closing corner is closed;)
//   * A GAP IN A KEEP-OUT IS COVERED by a keep-out of its own kind (GAP_KIND): the circle that has the two corners
//     beside the gap on its edge. ONE lost corner that was square or blunter lies inside that circle (Thales), which is
//     a pier's corner and every bend of a coast.
//     ⚠ IT IS NOT A BOUND. A sharper corner, or several lost in a row on a long thin shape, can reach beyond the
//     circle, and nothing in the chart says how far. So the model also SAYS what it met, and the page tells the
//     operator the water by a damaged keep-out is not known to be clear (asv.html damagedSay);
//   * a shape too short to keep (a ring of fewer than three corners, a line of fewer than two) leaves a dot at each
//     corner that reads, and a shape with none is LOST: the model holds nothing of it and can only say so;
//   * a LINE that lost its end has one corner beside the gap and no circle to draw: it is shorter by what was lost;
//   * THE MODEL SAYS WHAT IT MET: `damaged` counts the shapes, the ones lost, the corners, how many were keep-outs
//     under the rules in force, and where the first few are.
//   * A CORNER FAR FROM BOTH CORNERS BESIDE IT, WHERE THOSE TWO LIE CLOSE TOGETHER, IS NOT READ (STRAY_DEG): the shape
//     runs out to it and straight back, which no coast, pier or depth area does. A corner written 0, 0 is one. Left in,
//     the corner it stood for was lost and nothing covered it.
// Not judged here: any other corner that IS two numbers and is wrong. Nothing in a chart says so.
/** The kind a gap's cover is refused as. */
export const GAP_KIND = 'a gap in a charted shape that could not be read whole';
/** The damaged features a model names, at most: the first it met. */
export const DAMAGED_AT_MAX = 5;

/** Can this chart corner be read: a longitude and a latitude, both NUMBERS, and a place on the Earth? */
export function cornerReadable(c) {
  return Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number'
    && Math.abs(c[0]) <= 360 && Math.abs(c[1]) <= 90;       // (a NaN fails both comparisons, an infinity the first)
}

/** A corner is a stray when it is farther than this from both corners beside it, degrees of latitude (1 is 111 km), and
 *  they are nearer each other than STRAY_RATIO of that. Both, because a chart drawn at the coarsest scale has true edges
 *  hundreds of kilometers long; only a shape that goes out and straight back is refused. asv_console.py has the same two. */
export const STRAY_DEG = 1;
export const STRAY_RATIO = 0.1;
/** How far apart two corners that read are, in degrees of latitude - the short way round the 180th meridian. */
function apartDeg(a, b) {
  const dx = Math.abs(a[0] - b[0]) % 360;
  return Math.hypot((dx > 180 ? 360 - dx : dx) * Math.cos((a[1] + b[1]) / 2 * Math.PI / 180), a[1] - b[1]);
}
/** The stray corners of a ring (`closed`) or a line, as a Set of the corners themselves, or null for none. */
function strays(src, closed) {
  const on = src.filter(cornerReadable);
  if (closed && on.length > 1 && on[0][0] === on[on.length - 1][0] && on[0][1] === on[on.length - 1][1]) on.pop();
  const n = on.length;
  let out = null;
  for (let i = 0; n > 2 && i < n; i++) {
    if (!closed && (i === 0 || i === n - 1)) continue;            // (a line's end has one corner beside it)
    const a = on[(i + n - 1) % n], c = on[i], b = on[(i + 1) % n];
    const near = Math.min(apartDeg(a, c), apartDeg(c, b));
    if (near > STRAY_DEG && apartDeg(a, b) < STRAY_RATIO * near) (out = out || new Set()).add(c);
  }
  // (a ring's last corner repeats its first: one corner, written twice)
  if (out && closed) for (const c of src) if (cornerReadable(c) && c[0] === on[0][0] && c[1] === on[0][1] && out.has(on[0])) out.add(c);
  return out;
}

/** One ring (`closed`) or one line of chart corners as it can be read: null when every corner reads - the shape is
 *  used as it is, and nothing is copied - else {pts, cover, bad}. `pts`: the corners that read, in order, or [] where
 *  too few are left to keep the shape. `cover`: [a, b] for each gap (the two corners beside it) and [a] for each corner
 *  left alone. `bad`: the corners that do not read. */
function readShape(src, closed) {
  if (!Array.isArray(src)) return { pts: [], cover: [], bad: 1 };
  let bad = 0, jump = false, was = null;
  for (const c of src) {
    if (!cornerReadable(c)) { bad++; continue; }
    if (was && (Math.abs(c[1] - was[1]) > STRAY_DEG || Math.abs(c[0] - was[0]) > STRAY_DEG)) jump = true;
    was = c;
  }
  const stray = jump ? strays(src, closed) : null;       // (asked only of a shape with an edge that long)
  const reads = stray ? (c) => cornerReadable(c) && !stray.has(c) : cornerReadable;
  if (stray) bad += src.filter((c) => stray.has(c)).length;
  if (!bad) return null;
  const pts = [], cover = [];
  let last = null, open = false, lead = false;    // the last corner read; corners lost since it; corners lost before any
  for (const c of src) {
    if (!reads(c)) { if (last) open = true; else lead = true; continue; }
    if (open) cover.push([last, c]);
    open = false;
    pts.push(c);
    last = c;
  }
  // (a ring runs on round its end: the corners lost after the last that reads and before the first are ONE gap, between
  //  those two. A ring's last corner repeats its first, so where that one alone is lost the circle lies on a whole
  //  edge: more than is needed, and nothing is guessed. A line's end has one corner beside it and no circle to draw.)
  if (closed && pts.length > 1 && (open || lead)) cover.push([last, pts[0]]);
  if (pts.length >= (closed ? 3 : 2)) return { pts, cover, bad };
  for (const c of pts) cover.push([c]);
  return { pts: [], cover, bad };
}

/** The first corner in a geometry's mended coordinates, or null: every corner left in them reads. */
function firstCorner(x) {
  if (!Array.isArray(x)) return null;
  if (typeof x[0] === 'number') return x;
  for (const y of x) { const c = firstCorner(y); if (c) return c; }
  return null;
}

/** Each geometry readableFeatures mended -> what its feature lost, by the mended geometry object itself (see there). */
const MENDED = new WeakMap();

/**
 * The chart's features as they can be read.
 *
 * @param {Array} feats  features from the chart extract ({role, cls, props, geometry} in lon/lat)
 * @returns {{feats:Array, hurt:Map, damaged:object}}
 *   `feats`    the list handed in where every corner of it reads (nothing is copied); else a copy of the list in
 *              which each damaged feature is a copy with its geometry mended - the corners that read, a ring or a
 *              line too short to keep left empty in its place, a point that does not read left out;
 *   `hurt`     each mended feature -> {shapes, lost, corners, cover, at}: its damaged shapes, the ones nothing is
 *              left of, its corners that do not read, the circles that cover what was lost ([a, b]: on the two
 *              corners beside a gap; [a]: a dot) and a corner of it that reads, or null - all in lon/lat;
 *   `damaged`  {shapes, lost, corners, keepouts, at}: the totals, and the first DAMAGED_AT_MAX features
 *              ({role, cls, shapes, lost, lat, lon} - a corner of the damaged shape that reads, else one of the
 *              feature's other shapes; lat and lon null where nothing of the feature reads). `keepouts` is 0
 *              here: buildKeepouts counts it, where it knows which features its rules keep out of.
 *
 * ⚠ A LIST READ HERE ONCE IS READ THE SAME AGAIN. A chart read is made readable where it enters the page and its
 * chart worker (asv.html chartFeatures, skin_worker.js), so that no reader after that door - the drawing, the depth
 * under a point, the seabed walk - meets a corner it cannot read: the drawing threw on one, on every telemetry frame
 * (seen on a live page, 2027-01-01). The model is built from that mended list, and must still cover and count what
 * was lost. So each geometry mended here is remembered, by the object itself (MENDED): a feature that carries it,
 * handed in again, reads whole, nothing is copied, and `hurt` and `damaged` say what they said the first time.
 * ⚠ A MENDED FEATURE IS KNOWN BY ITS GEOMETRY OBJECT. The page hands its features on as the objects they are - a list
 * sliced, joined or merged keeps them - and a copy of a feature that keeps its geometry (a spread with a field added)
 * is known as well. A feature whose GEOMETRY was copied (through JSON, a structured clone, a worker and back) is not:
 * it reads as the whole shape it now is, and its cover and its count are gone. So the model is built on the side the
 * chart's own list is on; a list that must cross such a copy first carries `hurt` across by hand.
 */
export function readableFeatures(feats) {
  const damaged = { shapes: 0, lost: 0, corners: 0, keepouts: 0, at: [] };
  const hurt = new Map();
  if (!Array.isArray(feats)) feats = Array.from(feats || []);     // (any list: read as one, never passed by)
  let out = feats;
  for (let i = 0; i < feats.length; i++) {
    let f = feats[i];
    // AN ENTRY THAT IS NO FEATURE (a null, a word, a list) is one lost shape: a feature of no role stands in its place,
    // so the list keeps its length and every reader after this is handed a feature. Nothing says what it was, so the
    // model counts it among its keep-outs (`unread`, buildKeepouts).
    if (!f || typeof f !== 'object' || Array.isArray(f)) {
      const geometry = { type: 'MultiPoint', coordinates: [] };
      MENDED.set(geometry, { shapes: 1, lost: 1, corners: 0, cover: [], at: null });
      f = { role: null, cls: null, props: {}, geometry, unread: true };
      if (out === feats) out = feats.slice();
      out[i] = f;
    }
    const g = f.geometry;
    if (!g) continue;
    let h = MENDED.get(g);               // (mended by an earlier read: it reads whole now, and counts as it did then)
    if (!h) {
      h = { shapes: 0, lost: 0, corners: 0, cover: [], at: null };
      const met = (bad, cover, kept) => {
        h.shapes++;
        h.corners += bad;
        if (!kept && !cover.length) h.lost++;
        for (const c of cover) h.cover.push(c);
        if (!h.at) h.at = kept || (cover[0] && cover[0][0]) || null;
      };
      // one ring or line: the array that stands in its place
      const shape = (src, closed) => {
        const r = readShape(src, closed);
        if (!r) return src;
        met(r.bad, r.cover, r.pts[0]);
        return r.pts;
      };
      // a list of rings or of lines: the list itself where every one reads whole
      const shapes = (list, closed) => {
        if (!Array.isArray(list)) { met(1, [], null); return []; }
        let copy = null;
        list.forEach((src, k) => {
          const p = shape(src, closed);
          if (p !== src && !copy) copy = list.slice();
          if (copy) copy[k] = p;
        });
        return copy || list;
      };
      const co = g.coordinates;
      let fresh = co;
      if (g.type === 'Point') {
        if (!cornerReadable(co)) { met(1, [], null); fresh = null; }
      } else if (g.type === 'MultiPoint') {
        if (!Array.isArray(co)) { met(1, [], null); fresh = []; }
        else if (!co.every(cornerReadable)) {
          fresh = co.filter((c) => { if (cornerReadable(c)) return true; met(1, [], null); return false; });
        }
      } else if (g.type === 'LineString') fresh = shape(co, false);
      else if (g.type === 'MultiLineString') fresh = shapes(co, false);
      else if (g.type === 'Polygon') fresh = shapes(co, true);
      else if (g.type === 'MultiPolygon') {
        if (!Array.isArray(co)) { met(1, [], null); fresh = []; }
        else {
          let copy = null;
          co.forEach((poly, k) => {
            const p = shapes(poly, true);
            if (p !== poly && !copy) copy = co.slice();
            if (copy) copy[k] = p;
          });
          fresh = copy || co;
        }
      }
      if (!h.shapes) continue;
      if (!h.at) h.at = firstCorner(fresh);  // (nothing is left of the damaged shape: a corner of the feature's others)
      // (a point that does not read is a set of no points: every walker passes it by)
      const geometry = fresh === null ? { type: 'MultiPoint', coordinates: [] } : { ...g, coordinates: fresh };
      const mended = { ...f, geometry };
      if (out === feats) out = feats.slice();
      out[i] = mended;
      MENDED.set(geometry, h);
    }
    const m = out[i];
    hurt.set(m, h);
    damaged.shapes += h.shapes;
    damaged.lost += h.lost;
    damaged.corners += h.corners;
    if (damaged.at.length < DAMAGED_AT_MAX) {
      damaged.at.push({ role: m.role || null, cls: m.cls || null, shapes: h.shapes, lost: h.lost,
                        lat: h.at ? h.at[1] : null, lon: h.at ? h.at[0] : null });
    }
  }
  return { feats: out, hurt, damaged };
}
/** ONE feature's geometry as it can be read - for a builder that takes a few features of the many and is also called
 *  with the chart's features as they came (channelPolys, riverSailingLines, riverChannelRings). */
const readGeometry = (f) => readableFeatures([f]).feats[0].geometry;

// ── The model ───────────────────────────────────────────────────────────────

/**
 * Build the keep-out model from role-tagged ENC features.
 *
 * @param {object} frame   the ONE frame every later test must use
 * @param {Array}  feats   features from the chart extract
 * @param {object} [opts]
 * @param {{min:number,max:number}} [opts.depthRange]  the survey depth window
 * @param {object} [opts.enforce]  {land, depth, haz, area, wreck, chan} — operator toggles
 * @returns {{polys:Array, lines:Array, points:Array, marks:Array, passed:number,
 *            wrecksOff:number, classed:number, sys:Array, chans:Array}} in the frame's meters. `passed`
 *          counts the charted hazards a charted sounding proved passable, and which are
 *          therefore absent from `points` (a point hazard, each of its points) and from
 *          `polys` (a wreck, an obstruction or a rock charted as an area, once) -- a model
 *          that drops something has to be able to say how much. `wrecksOff` counts, for the same reason, the charted
 *          wrecks the operator's `wreck` toggle dropped that the model would otherwise hold.
 *          `classed` (2026-12-13) counts the features this build CLASSED as keep-outs - past
 *          every gate the enforcement and the depth window in force set, into a branch that
 *          draws one - whatever their geometry then yielded. Counted where the decision is
 *          made, in this one pass, so it cannot drift from the rules: zero means nothing
 *          handed in is a keep-out under them; more than zero beside empty lists means
 *          features that ARE keep-outs built none (a ring of two points, a geometry of the
 *          wrong type). The page believes an empty model only when it is zero (drift 12).
 *          `damaged` (2027-01-01) is what it met that could not be read whole: {shapes, lost,
 *          corners, keepouts, at} - readableFeatures, above. Each such shape is kept from the
 *          corners that read, and each gap in a keep-out is covered by a circle in `points`
 *          (`gap: true`, GAP_KIND). All zeros for a chart read whole.
 */
export function buildKeepouts(frame, feats, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const dr = opts.depthRange || { min: o.minDepthM, max: 0 };
  const enf = enforcement(opts.enforce);

  const polys = [], lines = [], points = [], marks = [], aids = [];
  // EVERY CORNER IS READ BEFORE ANYTHING IS BUILT FROM IT (2027-01-01, readableFeatures): the loops below, and every
  // builder this hands the features to, see only corners that are two numbers on the Earth.
  const rd = readableFeatures(feats);
  feats = rd.feats;
  const damaged = rd.damaged;
  /** A damaged feature this model keeps out of: counted, and the gaps in it covered. Asked where a feature is classed
   *  a keep-out, so a shape the rules in force do not keep out of covers nothing. */
  const keepHurt = (f) => {
    const h = rd.hurt.get(f);
    if (!h) return;
    damaged.keepouts += h.shapes;
    for (const c of h.cover) {
      const a = frame.toEN({ lon: c[0][0], lat: c[0][1] }), b = c[1] ? frame.toEN({ lon: c[1][0], lat: c[1][1] }) : a;
      points.push({ e: (a.e + b.e) / 2, n: (a.n + b.n) / 2, r: Math.hypot(b.e - a.e, b.n - a.n) / 2,
                    kind: GAP_KIND, cls: f.cls, gap: true });
    }
  };
  let passed = 0;              // hazards the chart proves passable, and this drops
  let wrecksOff = 0;           // wrecks the operator disregards, and this drops
  let classed = 0;             // features classed as keep-outs, whatever their geometry yields (drift 12)
  // WATCH CIRCLES (2026-12-03, watchcircles.js): a FLOATING buoy carries the charted depth at its charted position
  // (`depthM`: the deeper bound of the depth area or dredged area it lies in - chart_depth.js), which its watch circle is
  // sized from; only where the chart gives one. A beacon stands still and carries none. Read here because the route
  // worker that plans with the circles holds the model, not the chart's features.
  let depthFeats = null;
  const depthOf = new Map();
  const depthAt = (c) => {
    const k = c[0] + ',' + c[1];
    if (depthOf.has(k)) return depthOf.get(k);
    if (!depthFeats) depthFeats = (feats || []).filter((f) => f && (f.role === 'depth_area' || f.role === 'dredged'));
    const d = depthFeats.length ? chartDepthAt(depthFeats, c[1], c[0]) : null;
    const o = d && Number.isFinite(d.deepM) ? { depthM: d.deepM } : {};
    depthOf.set(k, o);
    return o;
  };
  for (const f of feats || []) {
    const g = f.geometry, r = f.role;
    if (f.unread) { keepHurt(f); continue; }             // (an entry that was no feature: readableFeatures)
    // AIDS BY ROLE (2026-12-03, aids.js aidRole): every aid that is not a lateral mark is listed in `aids` - its role,
    // whether it floats, its name - whatever the hazard toggle says, as the lateral marks are collected (turning hazards
    // off does not take the safe water away); and a keep-out point it makes carries the same role.
    const ar = aidRole(f);
    if (ar && ar.role !== 'lateral' && ar.role !== 'junction' && g) {
      eachPoint(g, (c) => {
        const q = frame.toEN({ lon: c[0], lat: c[1] });
        aids.push({ e: q.e, n: q.n, role: ar.role, floating: ar.floating, cls: f.cls,
                    ...(f.props && f.props.OBJNAM ? { name: f.props.OBJNAM } : {}), ...(ar.floating ? depthAt(c) : {}) });
      });
    }
    // ⚠ `bridge` IS THE SUPPORTS, NOT THE SPAN. A bridge pylon is a pier that happens
    // to hold something up and is enforced exactly like one; the DECK (`bridge_span`)
    // is overhead and is enforced ONLY WHERE IT IS TOO LOW FOR HER (the overhead branch
    // below, 2026-10-12) - enforcing every span would refuse passage under every bridge,
    // which for a hull with a meter of air draft is wrong on all of them.
    // ⚠ EACH ROLE BELONGS TO EXACTLY ONE OF THESE, because the dispatch below is an
    // if/else chain on geometry: `isLand` draws RINGS, `isShore` draws PATHS, `isHaz`
    // draws POINTS, and the first match wins. Putting `bridge` in both isLand and isHaz
    // - which the first cut of this did - means the ring branch always takes it, and a
    // pylon charted as a POINT yields no rings and is silently dropped. The pylon POINT
    // class lives in `hazard_point` instead, where the dispatch is already right.
    const isLand = (r === 'land' || r === 'dock' || r === 'hazard_area' || r === 'bridge');
    const isShore = (r === 'shore_line' || r === 'dock_line' || r === 'hazard_line' || r === 'land_line');
    const depthbad = depthExcluded(f, dr, o.waterOffsetM);
    const isHaz = (r === 'hazard_point');
    const isArea = (r === 'dredged' || r === 'restricted');
    // An islet charted as a POINT is land, under the land toggle, sized by the assumed extent (HAZ_SURFACE_SIZED) and
    // never passed on a sounding - it was `extra` until 2026-10-12, and at +1.5 m of tide its drying flat stopped
    // holding the 1 m hulls off it.
    const isLandPt = (r === 'land_point');

    // ⚠⚠ OVERHEAD: A SPAN OR A LINE IS A KEEP-OUT ONLY WHEN IT IS TOO LOW FOR HER (2026-10-12). Until today a span was
    // never one, which was right for the hull it was written for (a meter of air draft) and wrong for a DriX at 2.85 m
    // under New Castle's 1.8-2.4 m bridges. `airNeedM` is her air draft plus her overhead clearance (the vessel file);
    // 0 means she declared none and nothing overhead is judged - the old answer, for a hull nobody measured. The water
    // under a span she clears stays what it is: this decides the span alone. Its rings or paths by its geometry.
    if (r === 'bridge_span' || r === 'overhead') {
      if (!enf.land || !overheadBlocks(f, o.airNeedM)) continue;
      classed++;
      keepHurt(f);
      const clr = overheadClearance(f);
      const kind = clr == null
        ? (r === 'bridge_span' ? 'a bridge with no charted clearance' : 'an overhead line with no charted clearance')
        : nogoKind(r, false, o);
      eachRing(g, (rg) => {
        const ring = rg.map((c) => frame.toEN({ lon: c[0], lat: c[1] }));
        if (ring.length > 2) polys.push({ ring, bb: bbOf(ring), kind, cls: f.cls, clr });
      });
      eachPath(g, (p) => {
        const pts = p.map((c) => frame.toEN({ lon: c[0], lat: c[1] }));
        if (pts.length > 1) lines.push({ pts, bb: bbOf(pts), kind, cls: f.cls, clr });
      });
      continue;
    }

    // Lateral marks do TWO jobs, and they are not the same job. As keep-outs
    // they are small points — do not hit a buoy. As channel structure they pair
    // into the centerline the Rule 9 lane rides. CATLAM gives the side: 1/3 are
    // port-hand, 2/4 starboard-hand.
    //
    // They are collected as `marks` regardless of the hazard toggle: turning off
    // hazard enforcement says "do not refuse a route for these", not "the
    // channel is not there".
    if (r === 'chan_mark') {
      const cat = f.props?.CATLAM;
      const side = (cat === 2 || cat === 4) ? 1 : (cat === 1 || cat === 3) ? -1 : 0;
      const id = markId(f.props);
      // A BEACON IS FIXED: a light or a daybeacon stands ON the rock or the shore it marks,
      // where a buoy floats at the edge of the water it marks. A vessel is brought close to
      // a buoy she keeps to starboard and never to a beacon (`markPassRoute`).
      const fixed = f.cls === 'Beacon_Lateral_point';
      // A PREFERRED-CHANNEL MARK (CATLAM 3/4) stands where a channel divides: which hand she
      // keeps it on depends on the branch she takes, and nothing here knows that, so the marks
      // stage leaves it alone (2026-10-04: a route taking the side creek was sent round the
      // wrong side of one). It still pairs into a gate as the side it is given.
      const junction = cat === 3 || cat === 4;
      // AN UNNAMED RIVER BUOY of a known hand is numbered from the river's sailing line once every mark is read
      // (numberRiverBuoys, below the loop).
      const riverBuoy = f.band === RIVER_BAND && f.cls === 'Buoy_Lateral_point' && !(f.props && f.props.OBJNAM)
        && side !== 0 && !junction;
      if (enf.haz) { classed++; keepHurt(f); }  // (a keep-out point at each of its points, below)
      eachPoint(g, (c) => {
        const q = frame.toEN({ lon: c[0], lat: c[1] });
        const m = { e: q.e, n: q.n, side, num: id.num, sys: id.sys };
        if (fixed) m.fixed = true;
        if (junction) m.junction = true;
        if (riverBuoy) m.riverBuoy = true;
        const dp = fixed ? {} : depthAt(c);      // (a buoy's charted depth: its watch circle - above)
        Object.assign(m, dp);
        marks.push(m);
        if (enf.haz) points.push({ e: q.e, n: q.n, r: 0, kind: 'a channel buoy', ...dp });
      });
      continue;
    }

    // ⚠ A FAIRWAY IS NOT A KEEP-OUT — IT IS THE OPPOSITE, and it needs no guard
    // here to stay that way. FAIRWY is the water a large vessel is DESIGNATED to
    // use; it is carried so `channelPolys` can say where COLREGS Rule 9 is in
    // force, and for nothing else. It reaches none of the branches below —
    // `isLand`, `isShore`, `isHaz` and `isArea` are all false for it — so it
    // falls out at the bottom with the depth areas and the soundings, which is
    // what the closing comment there already says. An explicit `continue` was
    // written here first and MUTATION PROVED IT DEAD: removing it changed
    // nothing, because the fall-through was already the right answer. The rule
    // lives in one place now, and rule9_scope check 3 asserts the behavior
    // rather than the guard.
    //
    // ⚠ THE REAL RISK IS `isArea`, one line down. Adding 'fairway' to it beside
    // 'dredged' and 'restricted' looks tidy and would make the designated
    // channel a polygon keep-out — refusing every route down the middle of a
    // marked channel. That is the mutation the check is aimed at.
    if ((isLand || isShore || isLandPt) && !enf.land) continue;
    if (depthbad && !enf.depth) continue;
    if (isHaz && !enf.haz) continue;
    // ⚠ PROVEN PASSABLE IS NOT A KEEP-OUT AT ALL -- see hazPassable. Zeroing the
    // extent was never enough: with r = 0 the operator's buffer still leaves a dot,
    // and a dot on a survey line splits that line in two.
    if (isHaz && hazPassable(f, o)) { eachPoint(g, () => passed++); continue; }
    // ⚠ ... AND NEITHER IS AN AREA THE CHART PROVES PASSABLE: a wreck, an obstruction or a rock charted as an area
    // (HAZ_SOUNDED_AREA) whose sounding passes the point's own test. Counted once, however many rings it has. It stands
    // after the land gate, as the point's test stands after the hazard gate, so `passed` counts only what this model
    // would otherwise hold.
    if (r === 'hazard_area' && hazPassable(f, o)) { passed++; continue; }
    // ⚠ A DISREGARDED WRECK, AFTER EVERY GATE THAT WOULD HAVE DROPPED IT ANYWAY (2026-09-30).
    // So the count is of wrecks the toggle ITSELF took out: one a sounding proves passable
    // is counted as passed, one whose own class is switched off is not counted at all, and
    // the toggle can only ever narrow - it cannot arm a wreck `haz` or `land` disarmed.
    if (!enf.wreck && (f.cls === 'Wreck_point' || f.cls === 'Wreck_area')) { wrecksOff++; continue; }
    // ⚠ A DREDGED AREA TOO SHALLOW FOR HER IS ENFORCED BY THE DEPTH TOGGLE, NOT THE AREA ONE (2026-10-12). The `area`
    // toggle - off by default, rightly: a dredged channel is where the deep water is - dropped every dredged area here,
    // the shallow ones with the deep, so a 0.9 m channel was water to a 3.15 m floor however depth was enforced.
    if (isArea && !enf.area && !depthbad) continue;

    // A feature that carries its own kind keeps it: a float read off the seabed's gaps (skin.js) is refused as
    // what it is, not as a dock NOAA served. Then what its class is (CLS_KIND), then what its role is.
    const kind = f.kind || CLS_KIND[f.cls] || nogoKind(r, depthbad, o);
    // A KEEP-OUT BY THE RULES IN FORCE, counted HERE - past every gate above, before its geometry is drawn - so a feature
    // whose geometry draws nothing is still counted, and an empty model can tell "nothing to keep out of" from "keep-outs
    // that built nothing" (drift 12).
    if (isLand || depthbad || isArea || isShore || isHaz || isLandPt) { classed++; keepHurt(f); }
    if (isLand || depthbad || isArea) {
      eachRing(g, (rg) => {
        const ring = rg.map((c) => frame.toEN({ lon: c[0], lat: c[1] }));
        if (ring.length > 2) polys.push({ ring, bb: bbOf(ring), kind, cls: f.cls });
      });
    } else if (isShore) {
      eachPath(g, (p) => {
        const pts = p.map((c) => frame.toEN({ lon: c[0], lat: c[1] }));
        if (pts.length > 1) lines.push({ pts, bb: bbOf(pts), kind, cls: f.cls });
      });
    } else if (isHaz || isLandPt) {
      const radius = hazExtent(f, o);
      eachPoint(g, (c) => {
        const q = frame.toEN({ lon: c[0], lat: c[1] });
        points.push({ e: q.e, n: q.n, r: radius, kind, cls: f.cls, ...(ar ? { role: ar.role, floating: ar.floating } : {}),
                      ...(ar && ar.floating ? depthAt(c) : {}) });
      });
    }
    // Everything else — depth areas inside the window, contours, soundings —
    // is chart context, not an obstacle. Falling through is the answer.
  }
  // `chans` is WHERE THE CHART SAYS A CHANNEL IS, carried alongside the
  // keep-outs but NOT one of them. Two different questions share this model:
  // "may the vessel be here" (polys/lines/points, gated by `enforce`) and "is
  // this water a channel" (marks/sys/chans). The second is chart FACT and must
  // not depend on the first — a dredged area is only a keep-out when the
  // operator enforces it, yet its EXTENT is what tells the lane how far the
  // fairway runs past the last buoy. Built unconditionally for that reason.
  // `restricted` is THE CHART'S RESTRICTED AREAS AS FACTS (2026-10-05), carried the same way and
  // for the same reason: whether one is a keep-out is the operator's `area` toggle, but WHERE it
  // lies is what tells a keep-right lane not to take her into one (routing.js buoyedReachLane -
  // the Naval Shipyard's restricted area along Seavey Island, 33 CFR 334.50, lies on the
  // starboard hand of every vessel bound up the Piscataqua). Outer rings only, with each ring's
  // area: the same layer holds a no-discharge zone covering half the river, which is no limit
  // on where she rides (RESTRICTED_LOCAL_M2).
  const restricted = [];
  for (const f of feats || []) {
    if (f.role !== 'restricted' || !f.geometry) continue;
    const outers = f.geometry.type === 'Polygon' ? [f.geometry.coordinates[0]]
      : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates.map((p) => p[0]) : [];
    for (const rg of outers) {
      if (!rg || rg.length < 3) continue;
      const ring = rg.map((c) => frame.toEN({ lon: c[0], lat: c[1] }));
      let a2 = 0;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a2 += ring[j].e * ring[i].n - ring[i].e * ring[j].n;
      const pr = f.props || {};
      restricted.push({ ring, bb: bbOf(ring), area: Math.abs(a2) / 2, name: pr.OBJNAM || '',
                        key: [pr.OBJNAM || '', pr.CATREA || '', pr.INFORM || ''].join('|') });
    }
  }
  // ⚠ ONE AREA, CUT AT THE CHART'S CELL SEAMS, IS STILL ONE AREA. The service cuts a feature at
  // each cell's edge, and judged a ring at a time, 11 pieces of the Right Whale Critical
  // Habitat (210 km2) passed as "local" (124 m2 to 0.12 km2). Rings of the same named area
  // (OBJNAM, CATREA, INFORM) that touch are one area, and each carries the area of the whole
  // (`area`; its own is `ringArea`). (A hole in a ring is read as part of the area.)
  const parent = restricted.map((_, i) => i);
  const root = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let i = 0; i < restricted.length; i++) {
    for (let j = i + 1; j < restricted.length; j++) {
      const a = restricted[i], c = restricted[j];
      if (a.key !== c.key || a.key === '||') continue;
      if (a.bb.x0 > c.bb.x1 + 1 || c.bb.x0 > a.bb.x1 + 1 || a.bb.y0 > c.bb.y1 + 1 || c.bb.y0 > a.bb.y1 + 1) continue;
      parent[root(i)] = root(j);
    }
  }
  const total = new Map();
  restricted.forEach((c, i) => total.set(root(i), (total.get(root(i)) || 0) + c.area));
  restricted.forEach((c, i) => { c.ringArea = c.area; c.area = total.get(root(i)); delete c.key; });
  // The Corps' river buoys, numbered from the sailing line - and left out of the pair lane's systems: they stand
  // staggered, not in pairs (numberRiverBuoys).
  numberRiverBuoys(frame, feats, marks);
  const chans = channelPolys(frame, feats, marks);
  const tChans = trackChans(frame, feats, { polys, lines, points, marks, aids }, chans);
  return {
    polys, lines, points, marks, aids, passed, wrecksOff, classed, damaged,
    sys: markSystems(marks.filter((m) => !m.river)),
    chans,
    // (the chart's lane on a recommended track or a range, 2026-12-04: trackChans - read by the lane alone)
    trackChans: tChans,
    trackLines: trackLines(frame, feats),
    restricted,
    // (the chart's routing measures, 2026-12-04: routeAreas - facts, not keep-outs; a lane that holds a charted channel
    //  or a track's corridor marked so - ringHolds)
    ...routeAreas(frame, feats, [...chans.filter((c) => c.charted), ...tChans]),
  };
}

// ── DEEP WATER FIRST: THE MARGIN LAYER (Andy, 2026-10-12) ───────────────────────────────────────────────────────────
// His Go-To past Thacher Island ran over the 5.4-9.1 m patch off Oak Rock, legal water at her 4.0 m floor: "good safe
// practice would have put it between the buoys and especially not over the shallow spot. There should be an awareness
// that although the ENC is an excellent source of data it can be inaccurate in some instances." His choice, asked:
// plan first keeping DEEP_MARGIN_M over the floor and DEEP_BERTH_M off charted rocks and shoal soundings; today's floor
// and buffer only on stretches where there is no other way, and say so on the plan.
//
// THIS LAYER IS THAT MARGIN, AND IT IS NOT A KEEP-OUT. Built beside the model (`ko.margin`) it is inert: blocked,
// clearanceM and the raster read it only where a planner ARMS it as `ko.deep` ({...layer, release}), and a point inside
// one of `release`'s regions is outside it - the stretches with no deeper way (passage.js deepFirst). The guard, the
// punch and the hold point never see it: a margin is a preference of the search, not a wall the boat is held off.
export const DEEP_MARGIN_M = 2;
export const DEEP_BERTH_M = 50;
// ⚠ A COARSE BAND IS NOT MARGIN WATER (Andy, 2026-10-13: "yes, build the 10 m band-width rule"). His Go-To from New
// Castle to Portland went 970 m round open water off Biddeford Pool - up to 837 m off the straight line, just inside
// the detour allowed - because the coastal chart draws ONE band from the shoreline to the 10-fathom line, 0-18.2 m, and
// its 0 is the shore, not the water: the shallowest charted sounding within 300 m of the 3.0 km the straight line ran
// in it was 15.5 m. A band says how deep its water is only when it is narrow. Over his cached charts the bands that
// could be margin water fall in two groups - up to 9.1 m wide (3.6-5.4, 5.4-9.1, 0-9.1 m: the Oak Rock patch is one)
// and from 12.8 m (5.4-18.2, 0-18.2 m) - and a band wider than DEEP_BAND_MAX_M is not margin water itself. Inside one,
// each shoal sounding and every rock still gets its DEEP_BERTH_M, so a charted shallow spot is still kept off.
export const DEEP_BAND_MAX_M = 10;
// ⚠ A RIVER'S CHANNEL IS ITS DEEP WATER (Andy, 2026-11-23: "make the planner prefer the deep area, but keeping right is
// still a valid action that should be considered as a priority"). The Corps' river cells chart the navigation channel
// only as their deepest depth area - DRVAL1 2.74 m (the 9 ft project depth) and no DRVAL2 - and the water from it to the
// banks as one 0-2.74 m band, which her floor's test (depthExcluded, by the band's deepest value) passes. At Pine Bluff the
// channel is one strip 76 m wide about the sailing line, unbroken for the 101.9 km read (32 m at its three narrowest),
// and the Go-To's four replayed legs ran only 4.0-6.4 km of their 9.5-10.4 km in it, the rest up to 112 m outside it,
// among the buoys the Corps sets 14-56 m outside it. At her 2.0 m floor the margin rule made BOTH margin water - the channel is
// 0.74 m over it, the band 0 m - so deep water first found no deeper way anywhere on the river, and the search's route
// stood. A river's channel is therefore never margin water to AVOID: there is no deeper water in the river to take her
// to. It is margin water to SAY (`sayOnly`): she has less than the margin over her floor there, and the plan says so as
// it always did; and the band beside it is margin water as before, which deep water first now finds a deeper way round.
/** Is the depth area `f` a RIVER'S CHANNEL: the Corps' river cells' (RIVER_BAND) with a
 *  shallowest depth and no deepest - the open-ended deepest band, as those cells chart the navigation channel? */
export function riverChannelArea(f) {
  return !!f && f.role === 'depth_area' && f.band === RIVER_BAND
    && f.props?.DRVAL1 != null && f.props?.DRVAL2 == null;
}

/** Each RIVER'S CHANNEL among `feats` (riverChannelArea) as rings in `frame`'s plane, [{ring, bb}] - whatever her floor and
 *  the water, and whatever the Depth toggle: the navigation channel the Corps' cells chart only as their deepest band. For
 *  a survey's wait (asv.html waitRiverChannels), which keeps out of a navigation channel while Shipping channels is
 *  checked: at a 2.0 m floor the channel is the only water in the river the floor tier lets her lie in, and she held there,
 *  the barge lane, said to be "out of navigation channels" (2026-11-23). */
export function riverChannelRings(frame, feats) {
  const out = [];
  for (const f of feats || []) {
    if (!riverChannelArea(f) || !f.geometry) continue;
    eachRing(readGeometry(f), (rg) => {       // (each corner read first: readableFeatures)
      const ring = rg.map((c) => frame.toEN({ lon: c[0], lat: c[1] }));
      if (ring.length > 2) out.push({ ring, bb: bbOf(ring) });
    });
  }
  return out;
}

/**
 * The margin layer for a hull whose floor is `opts.depthRange.min` (else `opts.minDepthM`), at `opts.waterOffsetM`:
 *   polys   each depth or dredged area legal at the floor whose SHALLOWEST depth is under floor + DEEP_MARGIN_M (the
 *           floor's own test, depthExcluded, reads a band by its DEEPEST value: a 5.4-9.1 m band is legal at 4.0) -
 *           and whose band is no wider than DEEP_BAND_MAX_M (a 0-18.2 m coastal band is not; an area with one bound
 *           is judged by it, as before); and each wreck, obstruction or rock charted as an AREA (HAZ_SOUNDED_AREA) that
 *           the floor's model passes over on a sounding which does not clear floor + DEEP_MARGIN_M (hazPassable at
 *           each), over the extent the chart draws, with no berth;
 *   points  each rock, obstruction, wreck and hulk no charted sounding clears floor + DEEP_MARGIN_M over (hazPassable at
 *           that floor), and each SOUNDING shallower than it, at `berth: DEEP_BERTH_M` - the radius is set where the
 *           layer is armed, as the berth less the margin the plan keeps, so the berth is the distance kept whatever the
 *           buffer or standoff. A sounding whose berth lies wholly inside a keep-out or a margin area adds nothing and is
 *           not kept.
 *   sayOnly a RIVER'S CHANNEL that is margin water by the same test (riverChannelArea): never avoided - it is the
 *           deepest water the river has - and said wherever her route runs in it (passage.js marginRuns), as every
 *           area above is.
 * Follows the toggles: depth (the areas and soundings), haz (the rocks and obstructions), wreck (the wrecks, a point
 * or an area), land (the wrecks, obstructions and rocks charted as areas, which it arms in the floor's model too).
 * `opts.floorPolys`: the areas of the model built at the floor (buildKeepouts' polys), which the soundings are read
 * against - built here when not given.
 * {polys, lines: [], points, sayOnly, counts: {areas, rocks, soundings, channel, hazAreas}}.
 */
export function deepKeepouts(frame, feats, opts = {}) {
  // (each corner read first, as buildKeepouts reads them. No cover here: the margin is a preference of the search,
  //  and the floor's model holds the keep-out.)
  feats = readableFeatures(feats).feats;
  const o = { ...DEFAULTS, ...opts };
  const enf = enforcement(opts.enforce);
  const floor = (opts.depthRange && opts.depthRange.min) ?? o.minDepthM;
  const marginM = opts.marginM ?? DEEP_MARGIN_M, berth = opts.berthM ?? DEEP_BERTH_M;
  // (`opts.bandMaxM`, 2026-11-20, the survey window's wait point: a band wider than this is left to its soundings - right
  //  for a route that passes through, and wrong for a place to lie for hours on a falling tide, where a 0-18.2 m band
  //  with no sounding near is water charted from 0 m. Infinity counts every band by its shallowest depth.)
  const bandMax = opts.bandMaxM ?? DEEP_BAND_MAX_M;
  const deepTo = floor + marginM;
  const polys = [], points = [], snd = [], sayOnly = [];
  const counts = { areas: 0, rocks: 0, soundings: 0, channel: 0, hazAreas: 0 };
  for (const f of feats || []) {
    const g = f.geometry, r = f.role;
    if (!g) continue;
    if (r === 'depth_area' || r === 'dredged') {
      if (!enf.depth || depthExcluded(f, { min: floor, max: 0 }, o.waterOffsetM)) continue;   // a keep-out already
      const d1 = f.props?.DRVAL1, d2 = f.props?.DRVAL2, d = d1 ?? d2;
      if (d == null || d + asCharted(f, o.waterOffsetM) >= deepTo) continue;
      if (d1 != null && d2 != null && d2 - d1 > bandMax) continue;   // a coarse band: its soundings say (above)
      const kind = 'water less than ' + marginM + ' m over her floor';
      // (a river's channel: said, never avoided - riverChannelArea, above)
      const chan = riverChannelArea(f), river = f.band === RIVER_BAND;   // (`river`: routing.js buoyedReachLane's edges)
      eachRing(g, (rg) => {
        const ring = rg.map((c) => frame.toEN({ lon: c[0], lat: c[1] }));
        if (ring.length > 2 && chan) { sayOnly.push({ ring, bb: bbOf(ring), kind, cls: f.cls, channel: true }); counts.channel++; }
        else if (ring.length > 2) { polys.push({ ring, bb: bbOf(ring), kind, cls: f.cls, ...(river ? { river } : {}) }); counts.areas++; }
      });
    } else if (r === 'hazard_point' && HAZ_UNKNOWN_EXTENT.has(f.cls)) {
      const wreck = f.cls === 'Wreck_point' || f.cls === 'Hulk_point';
      if (!enf.haz || (wreck && !enf.wreck)) continue;
      if (hazPassable(f, { ...o, minDepthM: deepTo })) continue;
      const what = wreck ? 'a charted wreck' : f.cls === 'Obstruction_point' ? 'a charted obstruction' : 'a charted rock';
      eachPoint(g, (c) => {
        const q = frame.toEN({ lon: c[0], lat: c[1] });
        points.push({ e: q.e, n: q.n, r: 0, berth, kind: berth + ' m off ' + what, cls: f.cls });
        counts.rocks++;
      });
    } else if (r === 'hazard_area' && HAZ_SOUNDED_AREA.has(f.cls)) {
      // A WRECK, AN OBSTRUCTION OR A ROCK CHARTED AS AN AREA, PASSED OVER AT HER FLOOR (hazPassable, as buildKeepouts asks
      // it) ON A SOUNDING THAT DOES NOT CLEAR THE MARGIN TOO: margin water over the area the chart draws, as a depth area
      // under the margin is. It takes no berth: the chart gives its extent, where it gives a point none. One the floor's
      // model holds is a keep-out already, and one the margin is kept over adds nothing.
      if (!enf.land || (f.cls === 'Wreck_area' && !enf.wreck)) continue;
      if (!hazPassable(f, o) || hazPassable(f, { ...o, minDepthM: deepTo })) continue;
      const what = f.cls === 'Wreck_area' ? 'a charted wreck' : f.cls === 'Obstruction_area' ? 'a charted obstruction' : 'a charted rock';
      const kind = what + ' with less than ' + marginM + ' m over her floor';
      eachRing(g, (rg) => {
        const ring = rg.map((c) => frame.toEN({ lon: c[0], lat: c[1] }));
        if (ring.length > 2) { polys.push({ ring, bb: bbOf(ring), kind, cls: f.cls }); counts.hazAreas++; }
      });
    } else if (r === 'sounding') {
      if (!enf.depth) continue;
      eachPoint(g, (c) => {
        const d = c.length > 2 && c[2] != null ? c[2] : (f.props?.VALSOU ?? f.props?.DEPTH);
        if (typeof d !== 'number' || d + asCharted(f, o.waterOffsetM) >= deepTo) return;
        const q = frame.toEN({ lon: c[0], lat: c[1] });
        snd.push({ e: q.e, n: q.n, r: 0, berth, kind: berth + ' m off a sounding of ' + d.toFixed(1) + ' m', cls: f.cls });
      });
    }
  }
  // (a sounding inside a keep-out area or a margin area, its berth's whole radius from that area's edge, adds nothing:
  //  on his Cape Ann tile 349 of 1,424 shoal soundings)
  if (snd.length) {
    const fl = opts.floorPolys || buildKeepouts(frame, feats, { ...opts, depthRange: { min: floor, max: 0 } }).polys;
    const grid = fileList(fl.concat(polys));
    for (const q of snd) {
      let inside = false;
      for (const p of filedAt(grid, gridCell(Math.floor(q.e / GRID_CELL_M), Math.floor(q.n / GRID_CELL_M)))) {
        if (!inBB(q, p.bb, 0) || !ringInside(q, p.ring)) continue;
        if (ringDist(q, p.ring, true, berth) >= berth) { inside = true; break; }
      }
      if (!inside) { points.push(q); counts.soundings++; }
    }
  }
  return { polys, lines: [], points, sayOnly, counts };
}

// ---- A GRID OVER EVERY FEATURE LIST (2026-10-13, Andy: "build the spatial index for the floor model") ----------------
//
// A POINT TEST WALKED EVERY FEATURE OF THE MODEL, and that was most of what a plan cost: on his 61 km Go-To's chart (1,634
// areas, 1,509 lines, 1,510 points) one test cost 43-85 us, nearly all of it bounding boxes nowhere near the point, and
// `blocked` was 70 % of a long plan's CPU (a profile of the lane pass, 2026-10-12). Each feature list now gets a grid:
// GRID_CELL_M cells, a feature filed - in the list's own order - in every cell its box, grown by its own radius and
// GRID_PAD_M, touches. A test within GRID_PAD_M of a point reads that point's cell alone and finds every feature that
// could answer it (a feature with an edge within `buf` of the point has the point inside its own grown box); a wider one
// reads every cell within its reach less the pad, each feature once; one wider than GRID_WIDE_CELLS cells walks the list.
// THE ANSWERS ARE THE WALK'S OWN: the same primitives on a subset holding every feature that could answer, in the same
// order, so blockedInfo names the same feature (it reads a wider set only by walking the list) - tests/keepout_index.js
// holds them side by side against a plain re-walk, on his own charts too.
//   A LIST IS FILED ONCE IT HAS BEEN ASKED GRID_AFTER TIMES, and never if it holds fewer than GRID_MIN features: the
// planner makes short-lived views of the model (the lane stages' walls, a contact's ring folded in, one feature at a time)
// that may be asked a handful of times, and filing one costs more than walking it. Kept in a WeakMap on the list with its
// length - a list that grows is filed afresh - and nothing here writes on a feature.
// (Deep water first's armed margin layer had a grid of its own from 2026-10-12; it reads through this one now.)
export const GRID_CELL_M = 250;
export const GRID_PAD_M = 100;
export const GRID_MIN = 16;
export const GRID_AFTER = 64;
export const GRID_WIDE_CELLS = 64;
// ⚠ A FEATURE WHOSE BOX COVERS MORE THAN GRID_FILE_MAX CELLS IS IN EVERY CELL'S ANSWER, NOT FILED IN EACH (2027-01-02).
// Filing one wide enough ended the build in "Map maximum size exceeded", and with no model nothing is routed. 40,000
// cells is a box 50 km square: the chart is read in tiles of 28 km, and the shapes in them are seldom wider.
export const GRID_FILE_MAX = 40000;
const GRID = new WeakMap();
const NO_FEATURES = [];
const gridCell = (gx, gy) => (gx + 1048576) * 2097152 + (gy + 1048576);
/** `list` filed by cell: `cells`, a Map(cell -> the features whose grown box touches it, in the list's order), and `wide`,
 *  the features too wide to file. Read through filedAt. */
function fileList(list) {
  const g = new Map(), wide = [];
  for (const f of list) {
    const r = (f.r || 0) + GRID_PAD_M;
    const bb = f.bb || { x0: f.e, x1: f.e, y0: f.n, y1: f.n };
    const gx0 = Math.floor((bb.x0 - r) / GRID_CELL_M), gx1 = Math.floor((bb.x1 + r) / GRID_CELL_M);
    const gy0 = Math.floor((bb.y0 - r) / GRID_CELL_M), gy1 = Math.floor((bb.y1 + r) / GRID_CELL_M);
    if ((gx1 - gx0 + 1) * (gy1 - gy0 + 1) > GRID_FILE_MAX) { wide.push(f); continue; }
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gy = gy0; gy <= gy1; gy++) {
        const k = gridCell(gx, gy);
        const c = g.get(k);
        if (c) c.push(f); else g.set(k, [f]);
      }
    }
  }
  return { cells: g, wide, whole: new Map(), order: wide.length ? new Map(list.map((f, i) => [f, i])) : null };
}
/** What `g` (fileList) holds for the cell `k`: the features filed there and the wide ones, in the list's order. A cell's
 *  answer with a wide feature in it is put together once and kept. */
function filedAt(g, k) {
  const c = g.cells.get(k);
  if (!g.wide.length) return c || NO_FEATURES;
  if (!c) return g.wide;
  let w = g.whole.get(k);
  if (!w) g.whole.set(k, w = c.concat(g.wide).sort((a, b) => g.order.get(a) - g.order.get(b)));
  return w;
}
function gridOf(list) {
  let x = GRID.get(list);
  if (!x || x.n !== list.length) { x = { n: list.length, asked: 0, g: null }; GRID.set(list, x); }
  if (!x.g && ++x.asked >= GRID_AFTER) x.g = fileList(list);
  return x.g;
}
/** The features of `list` that can lie within `R` of `p`: its grid's cell, the cells within its reach, or all of it. */
function nearIn(list, p, R) {
  if (!list) return NO_FEATURES;
  if (list.length < GRID_MIN) return list;
  const g = gridOf(list);
  if (!g) return list;
  if (R <= GRID_PAD_M) return filedAt(g, gridCell(Math.floor(p.e / GRID_CELL_M), Math.floor(p.n / GRID_CELL_M)));
  const w = R - GRID_PAD_M;
  if (!Number.isFinite(w) || !Number.isFinite(p.e) || !Number.isFinite(p.n)) return list;
  const gx0 = Math.floor((p.e - w) / GRID_CELL_M), gx1 = Math.floor((p.e + w) / GRID_CELL_M);
  const gy0 = Math.floor((p.n - w) / GRID_CELL_M), gy1 = Math.floor((p.n + w) / GRID_CELL_M);
  if ((gx1 - gx0 + 1) * (gy1 - gy0 + 1) > GRID_WIDE_CELLS) return list;
  const seen = new Set();
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gy = gy0; gy <= gy1; gy++) {
      for (const f of filedAt(g, gridCell(gx, gy))) seen.add(f);
    }
  }
  return [...seen];
}
/** Has `list` been filed in a grid (tests/keepout_index.js)? */
export function listGridded(list) { const x = GRID.get(list); return !!(x && x.g); }

/** Is `p` inside one of a margin layer's released regions (passage.js deepFirst): {pts, r, bb}, the water within `r`
 *  of the polyline `pts` (a point, as [c, c])? */
export function deepReleased(p, release) {
  if (!release) return false;
  for (const c of release) {
    if (!inBB(p, c.bb, c.r)) continue;
    if (ringDist(p, c.pts, false, c.r) < c.r) return true;
  }
  return false;
}

// ⚠ IN A SET, THE RIVER'S SHALLOWS AT THE BUFFER, NOT THE STANDOFF (Andy, 2026-11-24: "fix (b) for 2 kn and up"). From a
// 23 m standoff (2 kn of set) the Corps' 76 m channel at Pine Bluff left too little water clear of the 0-2.74 m water beside
// it for deep water first's search to find, and every stretch was released: the legs ran as they did before the channel
// was the river's deep water, up to 112 m outside it. Where a stretch has no deeper way at the standoff, deep water first
// asks again with the river's own margin water (`river`, deepKeepouts) kept at the operator's buffer inside a SOFTENED
// region about it (`soft`: {pts, r, bb, at} - the water within `r` of the polyline `pts`, at `at` meters), and the stages
// after it plan on the same - and once one is found, the whole leg ({all: true, at}: everywhere the layer is read, its
// river's water at `at`; deepFirst AND THEN ALONG THE WHOLE LEG). Everything else of the layer - a rock's or a shoal sounding's berth, another chart's margin
// water - is kept at the clearance asked, inside a softened region or not; and her floor's own hazards are not the
// layer's at all, so the standoff is kept off them. `blocked` and `blockedInfo` read the softened regions; `clearanceM`
// does not (it reports the distance to the river's water itself, nearer than `blocked` refuses - no planner asks it of
// an armed layer).
/** The buffer the river's margin water is kept at about `p` (frame meters): the least `at` of the softened regions it lies
 *  in, or null where it lies in none. (A region with no finite `at` softens nothing - softUnder.) */
export function deepSoftAt(p, soft) {
  if (!soft || !soft.length) return null;
  let at = null;
  for (const c of soft) {
    if (!Number.isFinite(c.at)) continue;
    if (c.all) { if (at == null || c.at < at) at = c.at; continue; }
    if (!inBB(p, c.bb, c.r)) continue;
    if (ringDist(p, c.pts, false, c.r) < c.r && (at == null || c.at < at)) at = c.at;
  }
  return at;
}
/** Does the softened region `c` soften anything read at `buf` - a finite `at` under it? ONE TEST FOR EVERY READER
 *  (blocked, legClear, the raster): a NaN `at` was no region to one reader and a softer one to another, and the raster
 *  left cells free that `blocked` refused (the review of the softened regions, 2026-11-24). */
export function softUnder(c, buf) { return Number.isFinite(c.at) && c.at < buf; }
/** The margin layer `L` split into its river's own water and the rest, each a model of its own ({polys, lines, points}).
 *  The two lists of areas are kept with the layer's own, so each is filed in its grid once, not once per point. */
export function deepSplit(L) {
  let s = SPLIT.get(L.polys);
  if (!s || s.n !== L.polys.length) SPLIT.set(L.polys, s = { n: L.polys.length, river: L.polys.filter((q) => q.river), other: L.polys.filter((q) => !q.river) });
  return { river: { polys: s.river, lines: NO_FEATURES, points: NO_FEATURES },
           other: { polys: s.other, lines: L.lines || NO_FEATURES, points: L.points || NO_FEATURES } };
}
const SPLIT = new WeakMap();
/** Is `p` in the armed margin layer `L` at `buf` - outside its released regions, and with its river's water kept at a
 *  softened region's own buffer where that is less?
 *  ⚠ NOT MONOTONE IN `buf` FOR THE RIVER'S WATER IN A SOFTENED REGION: it is read at min(buf, at) whatever radius is
 *  asked, so `blocked(p, ko, R)` at an inflated R is no screen there for what `blocked` refuses at a smaller one. A
 *  sampled test that detects at an inflated radius and refines at the buffer (legClear) misses the river's water between
 *  its samples - legClearEN's river pass is built for that; turns.js cornerBreaches, which screens so, never sees an
 *  armed layer (the review of the softened regions, 2026-11-24). */
function deepBlocked(p, L, buf) {
  if (!blocked(p, L, buf) || deepReleased(p, L.release)) return false;
  const at = deepSoftAt(p, L.soft);
  if (at == null || !(at < buf)) return true;
  const s = deepSplit(L);
  return blocked(p, s.other, buf) || blocked(p, s.river, at);
}

// ---- A ROW-BAND INDEX FOR BIG RINGS (2026-09-26) ----------------------------------------------
//
// Andy: "The current instance of ASV Console has frozen. This has happened the last few times."
// MEASURED on his New Castle chart at the boat's recorded position: the land and shallow-water
// rings there run to 5,000-9,000 vertices each, their bounding boxes cover the whole harbor, and
// every point test below walked every edge of every one of them. One point test cost ~0.3 ms;
// the guard's deviation search samples ~5,000 points a frame and cost 4.6 s; the page ran it on
// every frame and froze for 123 s.
//
// A ring (or polyline) of RING_INDEX_MIN_VERTS or more vertices gets, on first use, an index of
// its edges by horizontal BAND of northing. Point-in-polygon needs only the edges that straddle
// the point's northing - all of them live in the point's own band, whatever its height. (The
// nearest-edge search walked bands outward from the point; since 2026-11-24 it reads the grid of
// edges below, and a band is at most RING_BAND_MAX_M tall: 128 bands of a river area 53 km from
// north to south were 417 m each, up to 2,423 edges in one.) Smaller features walk their edges exactly as before, so nothing changes for a
// pier, a wreck or a test fixture; for the big rings the answers are IDENTICAL (the same crossing
// test on the same edges, the same dSeg on every edge that could be within the cap) and
// tests/keepout_index.js holds the two side by side over thousands of points. The index lives in
// a WeakMap keyed by the ring array, so a model rebuilt with new arrays indexes itself afresh and
// nothing here writes on a feature object.
export const RING_INDEX_MIN_VERTS = 256;
export const RING_INDEX_BANDS = 128;
export const RING_BAND_MAX_M = 32;
// (and tall enough that its edges cross no more than RING_BAND_ROWS_PER_EDGE bands each on the mean, so the bands and
//  what is filed in them are bounded by the ring's edges, as its grid is - its cell no smaller than its mean edge. A
//  ring's edges rise at least its span, so there are no more than RING_BAND_ROWS_PER_EDGE bands an edge, and one more:
//  one vertex 1e8 m off was 3.1 million bands of 32 m, and a run of vertices 1e7 m off, each edge of them filed in
//  thousands, was 281 MB - the reviews of 2026-11-24)
export const RING_BAND_ROWS_PER_EDGE = 8;
const RING_INDEX = new WeakMap();
/** Can a ring be indexed - are all its vertices numbers, and the length of its edges, added up, one too? A ring with a
 *  vertex that is not (Infinity, NaN: a corrupt read), or with edges too long to add up (two vertices 1.8e308 m apart),
 *  gets no index and no grid and walks its edges as a small ring does, so neither can be built wrong over it (the
 *  reviews of 2026-11-24: a vertex at Infinity hung the grid's filing and made the bands' count infinite; two at
 *  +-9e307 made the cell infinite, and a search through it found nothing - blocked false beside the ring, failing
 *  open). A ring's spans are no longer than its edges, so they are numbers too. No test answers on an edge to a vertex
 *  that is not a number: dSeg is NaN on it and segX null. */
function indexable(pts, closed) {
  for (const q of pts) if (!Number.isFinite(q.e) || !Number.isFinite(q.n)) return false;
  const n = pts.length, m = closed ? n : n - 1;
  let len = 0;
  for (let k = 0; k < m; k++) {
    const a = closed ? pts[(k + n - 1) % n] : pts[k], b = closed ? pts[k] : pts[k + 1];
    len += Math.hypot(b.e - a.e, b.n - a.n);
  }
  return Number.isFinite(len);
}
function bandIndex(pts, closed) {
  const n = pts.length;
  let y0 = Infinity, y1 = -Infinity;
  for (const q of pts) { if (q.n < y0) y0 = q.n; if (q.n > y1) y1 = q.n; }
  const span = y1 - y0;
  // edge k is (pts[k-1], pts[k]) around a closed ring - the same k pinp's `j = i++` walk visits -
  // and (pts[k], pts[k+1]) along an open line
  const m = closed ? n : n - 1;
  let rise = 0;
  for (let k = 0; k < m; k++) rise += Math.abs((closed ? pts[k] : pts[k + 1]).n - (closed ? pts[(k + n - 1) % n] : pts[k]).n);
  const h = Math.max(1, Math.min(span / RING_INDEX_BANDS, RING_BAND_MAX_M), rise / (RING_BAND_ROWS_PER_EDGE * Math.max(1, m)));
  const R = Math.max(1, Math.floor(span / h) + 1);
  const rows = [];
  for (let r = 0; r < R; r++) rows.push([]);
  for (let k = 0; k < m; k++) {
    const a = closed ? pts[(k + n - 1) % n] : pts[k], bq = closed ? pts[k] : pts[k + 1];
    let r0 = Math.floor((Math.min(a.n, bq.n) - y0) / h), r1 = Math.floor((Math.max(a.n, bq.n) - y0) / h);
    if (r0 < 0) r0 = 0;
    if (r1 > R - 1) r1 = R - 1;
    for (let r = r0; r <= r1; r++) rows[r].push(k);
  }
  return { y0, h, rows };
}
function indexFor(pts, closed) {
  if (!pts || pts.length < RING_INDEX_MIN_VERTS) return null;
  let idx = RING_INDEX.get(pts);
  if (idx === undefined) { idx = indexable(pts, closed) ? bandIndex(pts, closed) : null; RING_INDEX.set(pts, idx); }
  return idx;
}
/** Has this ring / polyline been indexed? (tests: the big ones are, the small ones never are) */
export function ringIndexed(pts) { return !!RING_INDEX.get(pts); }
/** pinp, through the index where there is one: the crossing test over the edges in the point's band. */
function ringInside(p, ring) {
  const idx = indexFor(ring, true);
  if (!idx) return pinp(p, ring);
  const r = Math.floor((p.n - idx.y0) / idx.h);
  if (r < 0 || r >= idx.rows.length) return false;     // no edge straddles a northing outside the ring's span
  const n = ring.length;
  let inside = false;
  for (const k of idx.rows[r]) {
    const xi = ring[k].e, yi = ring[k].n, j = (k + n - 1) % n, xj = ring[j].e, yj = ring[j].n;
    if (((yi > p.n) !== (yj > p.n)) && (p.e < (xj - xi) * (p.n - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
// A GRID OF A BIG RING'S EDGES IN BOTH AXES (2026-11-24, Andy: "continue through the night using your best
// recommendations" - the river Go-To's planning time). The band index above serves the crossing test, but the
// nearest-edge search walked every edge in the bands about the point, and a band ran the ring's whole width: a Corps
// river area is ONE feature, up to 25,240 vertices and 131 km round, so a band held kilometers of bank. Profiled on a
// Pine Bluff leg (12.8 m standoff, 123 s out and back): ringDist 56% of it, and legCrossesEN's walk of every edge of
// every ring its box touched 17%. A ring's cells are square, the mean length of its edges and no smaller than
// RING_CELL_M, so an edge crosses few of them (a 600 km coast in 940 m edges was 93 MB in 32 m cells: the review of
// 2026-11-24). Each edge is filed in every cell it can reach - the cells of its bounding box, or, for a longer one, the
// cells about points along it no more than a cell apart - so the cell of any point ON the edge holds it; an edge across
// more than RING_LONG_CELLS cells is on the grid's long list instead, read by every search. The nearest-edge search
// walks square rings of cells outward from the point's and stops as the band walk did (a ring d cells out holds no
// point nearer than d - 1 cells, less a hair for rounding: RING_TIE); one reaching further than RING_GRID_REACH_CELLS
// walks the bands as before (a clearance capped at 500 m read hundreds of empty cells). A leg's crossings are counted
// over the edges in the cells about points along it. The same dSeg and the same crossing test on every edge that could
// answer, each edge once: the same answers (tests/keepout_index.js 15-22, against the plain walk).
export const RING_CELL_M = 32;
export const RING_LONG_CELLS = 64;
export const RING_GRID_REACH_CELLS = 4;
// (the crossing test reads the grid where the cells along a leg cost less than the ring's edges walked: measured on
// rings of 300 to 24,000 vertices and legs of 50 m to 15 km, a point along the leg cost what about RING_LEG_COST edges
// walked did, and a search four points more)
export const RING_LEG_COST = 175;
const RING_FAR_CELLS = 1e6;   // (a point further off than this, in cells, walks the edges: ringDist)
const RING_TIE = 1e-6;        // (in cells: the stop rules' margin over rounding in a cell's or a band's index)
const RING_GRID = new WeakMap();
/** The keys of the cells about points along a->b no more than a cell apart (each point's cell and the eight round it),
 *  into `out` (a Set): every point of the segment is within half a cell of one of the points, so in its cell or the
 *  next. */
function cellsAlong(G, a, b, out) {
  const g = G.g, L = Math.hypot(b.e - a.e, b.n - a.n), N = Math.max(1, Math.ceil(L / g));
  for (let s = 0; s <= N; s++) {
    const t = s / N, ci = Math.floor((a.e + (b.e - a.e) * t - G.x0) / g), cj = Math.floor((a.n + (b.n - a.n) * t - G.y0) / g);
    for (let i = ci - 1; i <= ci + 1; i++) {
      if (i < 0 || i >= G.W) continue;
      for (let j = cj - 1; j <= cj + 1; j++) if (j >= 0 && j < G.H) out.add(i * G.H + j);
    }
  }
}
function cellGrid(pts, closed) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of pts) { if (q.e < x0) x0 = q.e; if (q.e > x1) x1 = q.e; if (q.n < y0) y0 = q.n; if (q.n > y1) y1 = q.n; }
  const n = pts.length, m = closed ? n : n - 1;
  // edge k: (pts[k-1], pts[k]) round a closed ring, (pts[k], pts[k+1]) along a line - as the band index files it
  const A = (k) => (closed ? pts[(k + n - 1) % n] : pts[k]), B = (k) => (closed ? pts[k] : pts[k + 1]);
  let len = 0;
  for (let k = 0; k < m; k++) len += Math.hypot(B(k).e - A(k).e, B(k).n - A(k).n);
  const g = Math.max(RING_CELL_M, m > 0 ? len / m : 0);
  const G = { x0, y0, g, W: Math.floor((x1 - x0) / g) + 1, H: Math.floor((y1 - y0) / g) + 1, cells: new Map(), long: [],
              seen: new Uint32Array(Math.max(1, m)), tick: 0 };
  const file = (key, k) => { let c = G.cells.get(key); if (!c) G.cells.set(key, c = []); c.push(k); };
  for (let k = 0; k < m; k++) {
    const a = A(k), b = B(k);
    const i0 = Math.floor((Math.min(a.e, b.e) - x0) / g), i1 = Math.floor((Math.max(a.e, b.e) - x0) / g);
    const j0 = Math.floor((Math.min(a.n, b.n) - y0) / g), j1 = Math.floor((Math.max(a.n, b.n) - y0) / g);
    if (i1 - i0 > RING_LONG_CELLS || j1 - j0 > RING_LONG_CELLS) { G.long.push(k); continue; }
    if ((i1 - i0 + 1) * (j1 - j0 + 1) <= 16) { for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) file(i * G.H + j, k); }
    else { const ks = new Set(); cellsAlong(G, a, b, ks); for (const key of ks) file(key, k); }   // (a longer diagonal edge)
  }
  return G;
}
function gridFor(pts, closed) {
  if (!pts || pts.length < RING_INDEX_MIN_VERTS) return null;
  let G = RING_GRID.get(pts);
  if (G === undefined) { G = indexable(pts, closed) ? cellGrid(pts, closed) : null; RING_GRID.set(pts, G); }
  return G;
}
/** Has this ring / polyline a grid of its edges? (tests: the big ones do, once asked; the small ones never) */
export function ringGridded(pts) { return !!RING_GRID.get(pts); }
/** How big is a ring's grid - its cell, its cells, the edges filed in them, its long list? (tests: bounded by its edges) */
export function ringGridSize(pts) {
  const G = RING_GRID.get(pts);
  if (!G) return null;
  let filed = 0;
  for (const c of G.cells.values()) filed += c.length;
  return { g: G.g, cells: G.cells.size, filed, long: G.long.length };
}
/** A fresh mark for "this edge already seen" in one search (a Uint32Array stamp; it wraps after four billion). */
function nextTick(G) { G.tick = (G.tick + 1) >>> 0; if (G.tick === 0) { G.seen.fill(0); G.tick = 1; } return G.tick; }
/** The nearest-edge search through the bands (the index's own, before the grid): bands outward from the point's, each
 *  edge first rejected by its own bounding box, stopping when the next band's nearest possible edge is no nearer than
 *  the best so far (less RING_TIE of a band for rounding). */
function bandDist(p, pts, closed, idx, cap) {
  let best = cap;
  const n = pts.length, R = idx.rows.length, rc = Math.floor((p.n - idx.y0) / idx.h);
  for (let d = 0; ; d++) {
    const lo = rc - d, hi = rc + d;
    if (lo < 0 && hi >= R) break;
    // a band d away cannot hold an edge nearer than (d - 1) band heights
    if (d > 0 && (d - 1) * idx.h >= best + RING_TIE * idx.h) break;
    for (let s = 0; s < (d === 0 ? 1 : 2); s++) {
      const r = s === 0 ? lo : hi;
      if (r < 0 || r >= R) continue;
      for (const k of idx.rows[r]) {
        const a = closed ? pts[(k + n - 1) % n] : pts[k], bq = closed ? pts[k] : pts[k + 1];
        if (a.e > p.e + best && bq.e > p.e + best) continue;
        if (a.e < p.e - best && bq.e < p.e - best) continue;
        if (a.n > p.n + best && bq.n > p.n + best) continue;
        if (a.n < p.n - best && bq.n < p.n - best) continue;
        const dd = dSeg(p, a, bq);
        if (dd < best) best = dd;
      }
    }
  }
  return best;
}
/**
 * The distance from `p` to the nearest edge of a ring (closed) or polyline (open), or `cap` when
 * no edge is nearer. Through the grid where there is one and the reach is a few cells: the long
 * list, then square rings of cells outward from the point's, each edge once and first rejected by
 * its own bounding box, stopping when the next ring's nearest possible point is no nearer than the
 * best so far; through the bands for a longer reach.
 */
function ringDist(p, pts, closed, cap) {
  let best = cap;
  const n = pts.length;
  const G = gridFor(pts, closed);
  const ci = G ? Math.floor((p.e - G.x0) / G.g) : NaN, cj = G ? Math.floor((p.n - G.y0) / G.g) : NaN;
  // (a point that is not a number walks the edges as a small ring does - `blocked` refuses one before it gets here - and
  //  so does one past a million cells, a corrupt position: there a ring of cells more is lost in the rounding)
  if (!G || !Number.isFinite(ci) || !Number.isFinite(cj) || Math.abs(ci) > RING_FAR_CELLS || Math.abs(cj) > RING_FAR_CELLS) {
    if (closed) { for (let i = 0, j = n - 1; i < n; j = i++) { const d = dSeg(p, pts[j], pts[i]); if (d < best) best = d; } }
    else { for (let i = 1; i < n; i++) { const d = dSeg(p, pts[i - 1], pts[i]); if (d < best) best = d; } }
    return best;
  }
  // (a reach of more than a few cells - a clearance capped at 500 m, an uncapped one - through the bands, as before)
  if (!(cap <= RING_GRID_REACH_CELLS * G.g)) return bandDist(p, pts, closed, indexFor(pts, closed), cap);
  const tick = nextTick(G), seen = G.seen, H = G.H, W = G.W;
  const look = (k) => {
    if (seen[k] === tick) return;
    seen[k] = tick;
    const a = closed ? pts[(k + n - 1) % n] : pts[k], bq = closed ? pts[k] : pts[k + 1];
    if (a.e > p.e + best && bq.e > p.e + best) return;
    if (a.e < p.e - best && bq.e < p.e - best) return;
    if (a.n > p.n + best && bq.n > p.n + best) return;
    if (a.n < p.n - best && bq.n < p.n - best) return;
    const dd = dSeg(p, a, bq);
    if (dd < best) best = dd;
  };
  const cell = (i, j) => { const c = G.cells.get(i * H + j); if (c) for (const k of c) look(k); };
  for (const k of G.long) look(k);
  for (let d = 0; ; d++) {
    if (d > 0) {
      // every cell already walked: the window d - 1 cells out covered the grid
      if (ci - d + 1 <= 0 && cj - d + 1 <= 0 && ci + d - 1 >= W - 1 && cj + d - 1 >= H - 1) break;
      // a ring d cells out holds no point nearer than d - 1 cells (less a hair: the point's cell and an edge's are
      // rounded apart, and an edge two cells off was 32 m less 3e-13 away)
      if ((d - 1) * G.g >= best + RING_TIE * G.g) break;
    }
    if (d === 0) { if (ci >= 0 && ci < W && cj >= 0 && cj < H) cell(ci, cj); continue; }
    const i0 = Math.max(0, ci - d), i1 = Math.min(W - 1, ci + d);
    if (cj + d < H && cj + d >= 0) for (let i = i0; i <= i1; i++) cell(i, cj + d);         // the top row
    if (cj - d >= 0 && cj - d < H) for (let i = i0; i <= i1; i++) cell(i, cj - d);         // the bottom row
    const j0 = Math.max(0, cj - d + 1), j1 = Math.min(H - 1, cj + d - 1);
    if (ci - d >= 0 && ci - d < W) for (let j = j0; j <= j1; j++) cell(ci - d, j);         // the left column
    if (ci + d < W && ci + d >= 0) for (let j = j0; j <= j1; j++) cell(ci + d, j);         // the right column
  }
  return best;
}

/** A position or a buffer that is not a number: unknown, and unknown reads as BLOCKED (the 2026-10-16 review,
 *  finding 7 - NaN read as clear water: `blocked` false, `clearanceM` its cap, a leg with an undefined buffer clear
 *  through land). The wire refuses non-finite numbers, so this is the backstop, and it fails the safe way. */
const unknownAt = (p, buf) => !p || !Number.isFinite(p.e) || !Number.isFinite(p.n) || !Number.isFinite(buf);
export const UNKNOWN_KIND = 'a position or buffer that is not a number';
/** Is this point (frame meters) inside a keep-out, or within `buf` of one? */
export function blocked(p, ko, buf) {
  if (unknownAt(p, buf)) return true;
  // (each list through its grid: only the features that could be within `buf` of `p`, in their own order)
  for (const poly of nearIn(ko.polys, p, buf)) {
    if (!inBB(p, poly.bb, buf)) continue;
    if (ringInside(p, poly.ring)) return true;
    // The EDGE test is not redundant with the inside test: it is what gives a
    // shoreline its keep-clear margin from the water side.
    if (ringDist(p, poly.ring, true, buf) < buf) return true;
  }
  for (const ln of nearIn(ko.lines, p, buf)) {
    if (!inBB(p, ln.bb, buf)) continue;
    if (ringDist(p, ln.pts, false, buf) < buf) return true;
  }
  // R is the hazard's OWN extent plus the buffer as the clearance margin.
  for (const pt of nearIn(ko.points, p, buf)) {
    const R = buf + (pt.r || 0);
    if (Math.abs(p.e - pt.e) > R || Math.abs(p.n - pt.n) > R) continue;
    if (Math.hypot(p.e - pt.e, p.n - pt.n) < R) return true;
  }
  // THE MARGIN LAYER, WHERE A PLANNER ARMED IT (deepKeepouts, passage.js deepFirst), outside its released stretches - and
  // its river's water at a softened region's own buffer (deepSoftAt, above).
  if (ko.deep && deepBlocked(p, ko.deep, buf)) return true;
  return false;
}

/**
 * How far this point (frame meters) is from the NEAREST keep-out, capped at `cap`.
 *
 * `blocked` answers yes/no at ONE buffer, which is all a PLANNER needs: a leg is either
 * clear or it is not. A RUNNING BOAT needs the number. Andy, 2026-08-31, after a DriX
 * passed a wharf at 0.6 m with a 5 m buffer set: the buffer was honored by the planner
 * (the commanded path cleared the pier by 14.3 m) and then enforced on nothing, because
 * every keep-out test in this console is a plan-time test. There was no quantity to watch.
 *
 * Zero means inside a keep-out. Built from the same three primitives as `blocked`, in the
 * same order, so the two can never disagree about what a keep-out IS - and capped, so a
 * boat in open water costs one bounding-box test per feature and nothing more.
 */
export function clearanceM(p, ko, cap = 500) {
  if (!p || !Number.isFinite(p.e) || !Number.isFinite(p.n) || Number.isNaN(cap)) return 0;   // an infinite cap is no cap
  let best = cap;
  for (const poly of nearIn(ko.polys, p, cap)) {
    if (!inBB(p, poly.bb, best)) continue;
    if (ringInside(p, poly.ring)) return 0;
    best = ringDist(p, poly.ring, true, best);
  }
  for (const ln of nearIn(ko.lines, p, cap)) {
    if (!inBB(p, ln.bb, best)) continue;
    best = ringDist(p, ln.pts, false, best);
  }
  // Measured from the hazard's OWN EDGE, matching `blocked`'s `buf + pt.r` test: a wreck
  // with a 20 m extent, 21 m away, is 1 m clear and not 21. Clamped at 0 rather than
  // going negative, so "inside" reads the same whichever of the three kinds it is.
  for (const pt of nearIn(ko.points, p, cap)) {
    const r = pt.r || 0;
    if (Math.abs(p.e - pt.e) > best + r || Math.abs(p.n - pt.n) > best + r) continue;
    const d = Math.max(0, Math.hypot(p.e - pt.e, p.n - pt.n) - r);
    if (d < best) best = d;
  }
  // (the margin layer where a planner armed it, as `blocked` reads it - but for a softened region, which is not read here:
  // the distance is to the river's water itself, nearer than `blocked` refuses there - deepSoftAt)
  if (ko.deep && best > 0 && !deepReleased(p, ko.deep.release)) best = clearanceM(p, ko.deep, best);
  return best;
}

/**
 * The clearance from ONE feature, in the same terms `clearanceM` measures all of them.
 *
 * ⚠ IT DELEGATES RATHER THAN RE-IMPLEMENTS, AND THAT IS THE WHOLE POINT. The launch grant
 * decides membership by asking "is THIS feature one of the ones that makes the berth
 * uncertifiable?" - a per-feature question `clearanceM` cannot answer because it returns the
 * minimum over the whole model. Writing the three loops again here would be a second copy of
 * the rule that a wreck is measured from its own EDGE and a polygon from its ring, and the
 * two copies would answer differently the first time either moved. So it builds a model of
 * one feature and asks the real function.
 *
 * The allocation is deliberate and it is not on a hot path: the grant memoizes membership on
 * the keep-out model's own identity, so this runs once per `rebuildNogo`, not once per frame.
 */
export function featureClearanceM(p, f, cap = 500) {
  if (!p || !f) return cap;
  const one = { polys: [], lines: [], points: [], marks: [] };
  if (f.ring) one.polys.push(f);
  else if (f.pts) one.lines.push(f);
  else one.points.push(f);
  return clearanceM(p, one, cap);
}

// ---- A MODEL LESS WHAT BLOCKS A POINT (2027-01-02, item 54 of the plan of 2027-01-01) ----------------------------------
/** How many points a model keeps its answers for (lessBlockers): a search asks the same two endpoints of every cell. */
export const LESS_KEPT = 4;
const LESS = new WeakMap();
/** The lists a kept answer was made from, and their lengths: a model that holds others now is answered afresh. */
function lessStamp(ko) {
  const D = ko.deep || null, n = (l) => (l ? l.length : -1);
  return [ko.polys, n(ko.polys), ko.lines, n(ko.lines), ko.points, n(ko.points), D,
          D && D.polys, D ? n(D.polys) : -1, D && D.lines, D ? n(D.lines) : -1, D && D.points, D ? n(D.points) : -1,
          D && D.release, D ? n(D.release) : -1, D && D.soft, D ? n(D.soft) : -1];
}
/** The features of `m` ({polys, lines, points}) that block `p` at `buf`, each by `blocked`'s own test of it, into `own`. */
function blockersInto(own, p, m, buf) {
  for (const poly of nearIn(m.polys, p, buf)) {
    if (!inBB(p, poly.bb, buf)) continue;
    if (ringInside(p, poly.ring) || ringDist(p, poly.ring, true, buf) < buf) own.add(poly);
  }
  for (const ln of nearIn(m.lines, p, buf)) {
    if (!inBB(p, ln.bb, buf)) continue;
    if (ringDist(p, ln.pts, false, buf) < buf) own.add(ln);
  }
  for (const pt of nearIn(m.points, p, buf)) {
    const R = buf + (pt.r || 0);
    if (Math.abs(p.e - pt.e) > R || Math.abs(p.n - pt.n) > R) continue;
    if (Math.hypot(p.e - pt.e, p.n - pt.n) < R) own.add(pt);
  }
}
/**
 * `ko` WITHOUT THE FEATURES THAT BLOCK `p` (frame meters) AT `buf`: {polys, lines, points, deep}, each list less the
 * features that answer for `blocked(p, ko, buf)` on their own. `ko` itself where none does, or where `p` or `buf` is
 * not a number (unknown is blocked, and nothing is let off for it).
 *
 * IT IS WHAT A LEG OUT OF A BERTH IS ASKED THE WHOLE MARGIN OF (routing.js gateLegClear). A vessel that lies inside
 * the margin is let off the features she lies inside the margin of, and no other: the pier she is alongside, not the
 * pile ten meters down its face. The launch grant draws the same line for the guard (berth.js grantedFeatures).
 *
 * A FILTER, as berth.js grantFilter is. What reads the result is what reads any model (`blocked`, `legClear`), so
 * there is no second copy of what a keep-out is. The three tests above are `blocked`'s own, feature by feature, and
 * tests/berth_way_out.js 2b holds the two together: the result never blocks `p`, and it holds every feature that does
 * not. The armed margin layer (`ko.deep`) is filtered as `blocked` reads it about `p`: nothing of it where `p` lies
 * in a released region, and its river's water at a softened region's own buffer. A traffic lane's flow is not
 * carried: it is no feature, and the leg's own test asks it.
 *
 * KEPT ON THE MODEL for the last LESS_KEPT points asked, each with the lists it was made from (lessStamp).
 */
export function lessBlockers(ko, p, buf) {
  if (!ko || unknownAt(p, buf)) return ko;
  const stamp = lessStamp(ko);
  let kept = LESS.get(ko);
  if (kept) {
    for (const k of kept) {
      if (k.e === p.e && k.n === p.n && k.buf === buf && k.stamp.every((v, i) => v === stamp[i])) return k.out;
    }
  }
  const own = new Set(), dOwn = new Set();
  blockersInto(own, p, ko, buf);
  const D = ko.deep;
  if (D && !deepReleased(p, D.release)) {
    const at = deepSoftAt(p, D.soft);
    if (at == null || !(at < buf)) blockersInto(dOwn, p, D, buf);
    else { const s = deepSplit(D); blockersInto(dOwn, p, s.other, buf); blockersInto(dOwn, p, s.river, at); }
  }
  let out = ko;
  if (own.size || dOwn.size) {
    const less = (list, drop) => (drop.size ? (list || NO_FEATURES).filter((f) => !drop.has(f)) : list || NO_FEATURES);
    out = { polys: less(ko.polys, own), lines: less(ko.lines, own), points: less(ko.points, own),
            deep: dOwn.size ? { ...D, polys: less(D.polys, dOwn), lines: less(D.lines, dOwn), points: less(D.points, dOwn) } : D };
  }
  if (!kept) LESS.set(ko, kept = []);
  kept.unshift({ e: p.e, n: p.n, buf, stamp, out });
  if (kept.length > LESS_KEPT) kept.length = LESS_KEPT;
  return out;
}

/** Like `blocked`, but returns the offending keep-out so a refusal can name it. */
export function blockedInfo(p, ko, buf) {
  if (unknownAt(p, buf)) return { kind: UNKNOWN_KIND, type: 'unknown' };
  const near = (list) => (buf <= GRID_PAD_M ? nearIn(list, p, buf) : list || NO_FEATURES);
  for (const poly of near(ko.polys)) {
    if (!inBB(p, poly.bb, buf)) continue;
    if (ringInside(p, poly.ring)) return { kind: poly.kind, type: 'poly', ring: poly.ring };
    if (ringDist(p, poly.ring, true, buf) < buf) return { kind: poly.kind, type: 'poly', ring: poly.ring };
  }
  for (const ln of near(ko.lines)) {
    if (!inBB(p, ln.bb, buf)) continue;
    if (ringDist(p, ln.pts, false, buf) < buf) return { kind: ln.kind, type: 'line', pts: ln.pts };
  }
  for (const pt of near(ko.points)) {
    const R = buf + (pt.r || 0);
    if (Math.abs(p.e - pt.e) > R || Math.abs(p.n - pt.n) > R) continue;
    if (Math.hypot(p.e - pt.e, p.n - pt.n) < R) {
      return { kind: pt.kind, type: 'point', pt: { e: pt.e, n: pt.n }, r: pt.r || 0 };
    }
  }
  if (ko.deep && !deepReleased(p, ko.deep.release)) {
    // (a softened region's river water at its own buffer, as `blocked` reads it)
    const at = deepSoftAt(p, ko.deep.soft), s = at != null && at < buf ? deepSplit(ko.deep) : null;
    const d = s ? blockedInfo(p, s.other, buf) || blockedInfo(p, s.river, at) : blockedInfo(p, ko.deep, buf);
    if (d) return { ...d, margin: true };
  }
  return null;
}

/**
 * Straight-leg clearance, sampled.
 *
 * THE KEEP-OUT TESTS ARE POINT TESTS, so a leg is only as well tested as it is
 * densely sampled. Half the buffer is the step, which guarantees no keep-out
 * wide enough to matter can sit between two samples.
 *
 * ⚠ AND THE CLEARANCE READ BETWEEN TWO SAMPLES (the 2026-10-16 review, finding 3). A step of h means a point of the
 * leg lies up to h/2 from the nearest sample, so a keep-out `d` off the leg reads as sqrt(d^2 + h^2/4) off that sample:
 * asked at the buffer, the leg passed 4.845 m of a 5 m buffer and 9.685 m of 10 m (2.84 m of 3 m with the 2 m floor).
 * The closest point of the leg to a keep-out is either perpendicular to the leg - the nearest sample within h/2 along
 * it - or one of the leg's ends, which are sampled exactly; so a keep-out within `buf` of the leg is within
 * hypot(buf, h/2) of a sample - and that radius is what DETECTS one. A sample that answers blocked at it but not at
 * the buffer has a keep-out in the slack: the leg's nearest point to it lies within h of that sample, and that stretch
 * is asked again at the buffer itself (stretchClear). So the answer is the buffer's, to LEG_SLACK_M, in both
 * directions: a leg 2.9 m off is refused, one 3.1 m off is clear - the refinement only runs where something is near, so
 * a leg in open water costs what it always did.
 * ⚠ AT ANY RADIUS (the review of 2026-11-29, its 58; 2026-12-11). That stretch was asked at points LEG_FINE_M (0.1 m)
 * apart, which leaves r - sqrt(r^2 - 0.05^2): 0.4 mm at a 3 m buffer, but at END_CLEAR_M's 0.05 m the whole radius - a
 * leg out of a berth 0.2 m off a pier's end, asked to keep 0.05 m, passed it 0.019 m off between two points (20 of
 * 3,680 such end legs). The stretch is BISECTED now, each half asked at its middle at hypot(r, half its length), to a
 * length that leaves LEG_SLACK_M at that radius.
 */
export const LEG_FINE_M = 0.1;
/** The most a leg legClear passes may come nearer what blocks it than the radius asked, at any radius (stretchClear). */
export const LEG_SLACK_M = 1e-4;
export function legClear(a, b, frame, ko, buf) {
  return legClearEN(frame.toEN(a), frame.toEN(b), ko, buf);
}
/** legClear of the leg ae -> be in frame meters. */
export function legClearEN(ae, be, ko, buf) {
  const L = Math.hypot(be.e - ae.e, be.n - ae.n);
  if (!Number.isFinite(L) || !Number.isFinite(buf)) return false;   // unknown is not clear (finding 7): the loop below never ran on NaN
  // (a softened region at or over `buf` changes nothing `blocked` answers at `buf` - but left in, the pass below would
  //  read the river's water at its `at` where it detects at hypot(buf, step / 2), and a leg 4.9 m off it passed a 5 m
  //  buffer: the review of the softened regions, F1)
  const k = softView(ko, buf);
  if (!sampledClear(ae, be, L, buf, (p, r) => blocked(p, k, r))) return false;
  // ⚠ AND THE RIVER'S WATER NEAR A SOFTENED REGION ASKED AGAIN ON ITS OWN (deepSoftAt, 2026-11-24). The pass above is
  // exact for everything but the river's water there: in a softened region `blocked` reads it at the region's smaller
  // `at` whatever the radius asked (deepBlocked), so at a 23 m standoff, samples 11.5 m apart, a leg could come within
  // it between two of them unseen - and at a region's EDGE a sample inside it reads it at `at` while the leg's points
  // just outside are held to `buf` (the review, F2: a leg 14.3 m off it outside the region, at 23 m, passed). So where
  // the leg comes near a softened region the river's water is asked again at the least `at`'s step, each sample against
  // the most any point of the leg within half a step of it is held to (softPass) - and only there.
  const sp = softPass(ae, be, k, buf);
  if (sp && !softClear(ae, be, L, sp)) return false;
  // (and, where a planner armed it, a traffic lane's flow: flowLegClear - TRAFFIC LANES WITH THE FLOW, 2026-12-04)
  return !(ko && ko.flow) || flowLegClear(ae, be, ko.flow);
}
/** `ko` with only the softened regions of its armed layer that soften anything at `buf` (softUnder) - `ko` itself where
 *  that is all of them. */
function softView(ko, buf) {
  const L = ko && ko.deep, soft = L && L.soft;
  if (!soft || !soft.length || soft.every((c) => softUnder(c, buf))) return ko;
  return { ...ko, deep: { ...L, soft: soft.filter((c) => softUnder(c, buf)) } };
}
/** The sampled test of the leg ae -> be (frame meters, `L` long) at `buf`, `hit(p, r)` the point test at a radius (see
 *  legClear's note). */
function sampledClear(ae, be, L, buf, hit) {
  const n = Math.max(1, Math.ceil(L / Math.max(2, buf / 2)));
  const h = L / n, r = Math.hypot(buf, h / 2);
  const at = (t) => ({ e: ae.e + (be.e - ae.e) * t, n: ae.n + (be.n - ae.n) * t });
  for (let i = 0; i <= n; i++) {
    const p = at(i / n);
    if (!hit(p, r)) continue;                         // nothing could lie within the buffer of the leg near this sample
    if (hit(p, buf)) return false;                    // within the buffer of the sample itself
    // the stretch within h either side, at the buffer - to LEG_SLACK_M
    if (!stretchClear(at, Math.max(0, (i - 1) / n), Math.min(1, (i + 1) / n), L, buf, hit)) return false;
  }
  return true;
}
/** Is no point of the leg's stretch t0..t1 (`at(t)`, the leg `L` long) within `r` of what blocks it - to LEG_SLACK_M?
 *  Its ends are asked at r; then each piece at its middle: blocked at r, it is not; clear at hypot(r, half its length),
 *  it is - the point of the piece nearest what blocks it is one of its ends, asked, or perpendicular to the leg, and so
 *  within half its length of the middle along it; else it is halved. A piece whose ends and middle are clear at r and
 *  no longer than `lMin` comes no nearer than sqrt(r^2 - lMin^2/16), which is r less LEG_SLACK_M (a piece of 12.6 mm at
 *  0.05 m, 98 mm at 3 m). Bisected only where something is near. */
function stretchClear(at, t0, t1, L, r, hit) {
  if (hit(at(t0), r) || hit(at(t1), r)) return false;
  const lMin = Math.max(1e-3, 4 * Math.sqrt(Math.max(0, 2 * r * LEG_SLACK_M - LEG_SLACK_M * LEG_SLACK_M)));
  const stack = [[t0, t1]];
  while (stack.length) {
    const [a, b] = stack.pop(), m = (a + b) / 2, w = (b - a) * L / 2, pm = at(m);
    if (hit(pm, r)) return false;
    if (!hit(pm, Math.hypot(r, w)) || 2 * w <= lMin) continue;
    stack.push([a, m], [m, b]);
  }
  return true;
}
/** For legClear: where the leg ae -> be comes near a softened region of `ko`'s armed layer (softView's: each `at` under
 *  `buf`), its river's water as a test of its own - {at (the least such `at`, which sets the step), hit(p, d)}: is the
 *  river's water within e + d of `p`, where e is the buffer it is kept at about `p` (the least `at` of the regions `p`
 *  lies in, else `buf`) - and for d > 0, `buf` where a ring region's edge lies within d of `p`, the most a point of the
 *  leg within d of it may be held to; and a released region's water clear, for d > 0 only where `p` is d inside it -
 *  else null. */
function softPass(ae, be, ko, buf) {
  const L = ko.deep, soft = L && L.soft;
  if (!soft || !soft.length) return null;
  const bb = { x0: Math.min(ae.e, be.e), x1: Math.max(ae.e, be.e), y0: Math.min(ae.n, be.n), y1: Math.max(ae.n, be.n) };
  const near = soft.filter((c) => c.all || !(c.bb.x0 - c.r > bb.x1 || c.bb.x1 + c.r < bb.x0 || c.bb.y0 - c.r > bb.y1 || c.bb.y1 + c.r < bb.y0));
  if (!near.length) return null;
  const at = Math.min(...near.map((c) => c.at)), rings = near.filter((c) => !c.all), rel = L.release || [];
  const river = deepSplit(L).river;
  const edge = (p, d) => rings.some((c) => inBB(p, c.bb, c.r + d) && Math.abs(ringDist(p, c.pts, false, c.r + d + 1) - c.r) <= d);
  const freed = (p, d) => rel.some((c) => inBB(p, c.bb, c.r) && ringDist(p, c.pts, false, c.r) < c.r - d);
  return { at, hit: (p, d) => {
    if (freed(p, d)) return false;
    const a = deepSoftAt(p, near);
    return blocked(p, river, (d > 0 && edge(p, d) ? buf : a != null && a < buf ? a : buf) + d);
  } };
}
/** The river pass of legClear (softPass's `sp`): a point q of the leg whose river's water lies within its own buffer e(q)
 *  lies within h/2 of a sample, so that water lies within e(q) + h/2 of the sample - and e(q) is the sample's own unless
 *  a ring region's edge lies within h/2 of it, where it is at most `buf` (and q is released only where the sample is h/2
 *  inside a released region): the sample's test at d = h/2 sees it, and the stretch within h either side is asked point
 *  by point, LEG_FINE_M apart. */
function softClear(ae, be, L, sp) {
  const n = Math.max(1, Math.ceil(L / Math.max(2, sp.at / 2)));
  const h = L / n;
  const pt = (t) => ({ e: ae.e + (be.e - ae.e) * t, n: ae.n + (be.n - ae.n) * t });
  for (let i = 0; i <= n; i++) {
    const p = pt(i / n);
    if (!sp.hit(p, h / 2)) continue;                  // no point of the leg near this sample has the water within its buffer
    if (sp.hit(p, 0)) return false;
    const m = Math.max(1, Math.ceil(2 * h / LEG_FINE_M));
    for (let j = 0; j <= m; j++) {
      const t = (i - 1 + 2 * j / m) / n;
      if (t > 0 && t < 1 && sp.hit(pt(t), 0)) return false;
    }
  }
  return true;
}

/**
 * Walk the direct line and return the first blocked spot, and what blocks it.
 *
 * This is what lets a refusal say "a dock / pier, 340 m along" instead of
 * "unroutable" — and a keep-out the operator is staring at can be open-looking
 * water, so naming it is not a nicety.
 */
export function firstBlockAlong(a, b, frame, ko, buf) {
  const ae = frame.toEN(a), be = frame.toEN(b);
  const L = Math.hypot(be.e - ae.e, be.n - ae.n);
  if (!Number.isFinite(L) || !Number.isFinite(buf)) return { at: a, info: { kind: UNKNOWN_KIND, type: 'unknown' }, distance: 0 };
  const n = Math.max(2, Math.ceil(L / Math.max(2, buf / 2)));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = { e: ae.e + (be.e - ae.e) * t, n: ae.n + (be.n - ae.n) * t };
    const info = blockedInfo(p, ko, buf);
    if (info) return { at: frame.fromEN(p.e, p.n), info, distance: L * t };
  }
  return null;
}

/**
 * DOES THE LEG a->b CROSS A CHARTED EDGE (the 2026-10-16 review, finding 1): a keep-out LINE (the coastline, a dock
 * line, an islet's or a hazard's line), a polygon's RING (into or out of land, a dock, a hazard area), or a point
 * hazard's own extent? GEOMETRIC, NOT SAMPLED. `legClear` tests points along the leg, and at a radius under half its
 * step - the ends' END_CLEAR_M of 0.05 m against its 2 m step - a zero-width line between two samples is never seen:
 * that is how a start 0.8 m off a pier drawn as a line was routed straight across the pier, three geometries in four.
 * An endpoint already inside a polygon (or a point hazard's extent) is led OUT of it: its one exit is not a crossing.
 * An intersection at the leg's own ends (an endpoint on the edge) is none, and a run exactly along an edge (collinear)
 * is none - `blocked` holds the leg off it at the buffer. The margin layer (ko.deep) is a band, not an edge: not asked.
 */
export function legCrosses(a, b, frame, ko) {
  return legCrossesEN(frame.toEN(a), frame.toEN(b), ko);
}
const EDGE_T_EPS = 1e-6;
/** The leg's parameter t where A->B meets the edge P->Q, strictly inside the leg and on the edge (the edge's far end
 *  counted by the next edge), or null - a parallel edge included. */
function segX(A, B, P, Q) {
  const d1x = B.e - A.e, d1y = B.n - A.n, d2x = Q.e - P.e, d2y = Q.n - P.n, den = d1x * d2y - d1y * d2x;
  // (parallel, or so near it that `den` is rounding: relative to the products it is made of - an edge on the leg's own
  //  line 209 m past its end was counted a crossing by the absolute test alone, the review of 2026-11-24)
  if (Math.abs(den) < 1e-12 || Math.abs(den) <= 1e-12 * (Math.abs(d1x * d2y) + Math.abs(d1y * d2x))) return null;
  const t = ((P.e - A.e) * d2y - (P.n - A.n) * d2x) / den, u = ((P.e - A.e) * d1y - (P.n - A.n) * d1x) / den;
  return (t > EDGE_T_EPS && t < 1 - EDGE_T_EPS && u >= 0 && u < 1) ? t : null;
}
const bbTouch = (a, b) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;
export function legCrossesEN(A, B, ko) {
  if (!ko) return false;
  const L = Math.hypot(B.e - A.e, B.n - A.n);
  if (!(L > 0)) return false;
  const mid = { e: (A.e + B.e) / 2, n: (A.n + B.n) / 2 }, half = L / 2 + 1;
  const box = { x0: Math.min(A.e, B.e), x1: Math.max(A.e, B.e), y0: Math.min(A.n, B.n), y1: Math.max(A.n, B.n) };
  for (const poly of nearIn(ko.polys, mid, half)) {
    if (!bbTouch(box, poly.bb)) continue;
    const ring = poly.ring, n = ring.length, G = gridFor(ring, true);
    let cuts = 0;
    // (through the grid only where the cells along the leg cost less than the ring's edges walked: a long leg past a
    //  ring of a few hundred vertices walks the edges, as it always did - RING_LEG_COST, above)
    if (G && (Math.ceil(L / G.g) + 5) * RING_LEG_COST < n) {
      // (a big ring through its grid: its long list, and the edges in the cells about points along the leg - the cell
      //  of any point where the leg meets an edge is among them - each edge once, the same test: RING_CELL_M, above)
      const tick = nextTick(G), seen = G.seen;
      const cut = (k) => { if (seen[k] !== tick) { seen[k] = tick; if (segX(A, B, ring[(k + n - 1) % n], ring[k]) != null) cuts++; } };
      for (const k of G.long) cut(k);
      const keys = new Set();
      cellsAlong(G, A, B, keys);
      for (const key of keys) { const c = G.cells.get(key); if (c) for (const k of c) cut(k); }
    } else for (let i = 0, j = n - 1; i < n; j = i++) if (segX(A, B, ring[j], ring[i]) != null) cuts++;
    if (!cuts) continue;
    const allowed = (ringInside(A, ring) ? 1 : 0) + (ringInside(B, ring) ? 1 : 0);   // the way out of the water it lies in
    if (cuts > allowed) return true;
  }
  for (const ln of nearIn(ko.lines, mid, half)) {
    if (!bbTouch(box, ln.bb)) continue;
    const pts = ln.pts;
    for (let i = 1; i < pts.length; i++) if (segX(A, B, pts[i - 1], pts[i]) != null) return true;
  }
  for (const pt of nearIn(ko.points, mid, half)) {
    const r = Math.max(pt.r || 0, 0.05);
    if (!bbTouch(box, { x0: pt.e - r, x1: pt.e + r, y0: pt.n - r, y1: pt.n + r })) continue;
    const aIn = Math.hypot(A.e - pt.e, A.n - pt.n) < r, bIn = Math.hypot(B.e - pt.e, B.n - pt.n) < r;
    if (!aIn && !bIn && dSeg({ e: pt.e, n: pt.n }, A, B) < r) return true;
  }
  return false;
}
