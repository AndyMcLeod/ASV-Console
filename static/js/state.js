// static/js/state.js — shared mutable state, reachable from every module.
//
// WHY THIS IS AN OBJECT AND NOT A LIST OF `export let`s. An ES module namespace is SEALED:
//
//     import * as S from "./state.js";
//     S.NOGO_BUFFER_M = 5;    // TypeError: Cannot assign to read only property
//
// `export let x` gives importers a LIVE READ-ONLY view - they see writes made inside the
// module, but they cannot make one. Since 68 of this page's 70 shared variables are
// reassigned, not merely mutated, exporting them individually would not survive contact
// with the first `NOGO_BUFFER_M = ...`. A plain exported OBJECT has ordinary writable
// properties, so `V.NOGO_BUFFER_M = 5` works from anywhere and every reader sees it.
//
// THE RULE THAT FALLS OUT, and it is the same one the Python side needs for its
// apply_vessel() block: NEVER destructure this. `const {NOGO_BUFFER_M} = V` copies the
// value at that instant and goes stale on the next vessel switch - silently, and in the
// direction that gives a deeper boat LESS clearance than its own file demands. Always
// reach through the namespace: `V.NOGO_BUFFER_M`.
//
// SCOPE: this is the VESSEL-DERIVED PARAMETER BLOCK only - the values applyVesselToUI()
// rewrites when the operator switches hull, which is exactly the set that goes stale if it
// is ever copied. The page's other shared state (mission, pat, nogo, S, asv, ...) is still
// declared in the page and moves here when the module that owns it is extracted. Growing
// this file for its own sake would just relocate the problem.

export const V = {
  // /api/vessel's whole payload - the profile the server derived from vessels/<id>.json
  VESSEL: null,

  // --- physics mirrors the sim uses for routing + turn geometry ---
  SPEED_KN: {low:1.5, survey:3.0, high:6.0},
  // The operator's whole-knot speeds (2026-10-09), sent with the vessel; each is also a key of SPEED_KN ("7" -> 7).
  // Empty until a vessel arrives - the named three above are the console's own speeds and on no selector.
  SPEED_STEPS: [],
  MAX_TURN_RATE_DEG_S: 60,
  // HOW LONG THE STEERING TAKES TO REACH THE COMMANDED RATE, seconds (2026-09-08). The
  // turn rate above says how tightly a hull CAN turn; this says how fast it can get there,
  // and an EASED reversal needs both - the clothoid's spiral length is this time times the
  // speed the turn is flown at, which is what makes the rudder rate through the transition
  // constant and finite instead of a step.
  //
  // ⚠ THE SHIPPED VALUES ARE ESTIMATES AND NO TRIAL HAS BEEN FLOWN. 1.5 s for the 1.3 m
  // differential-thrust boat, 2.5 s for the 4 m example, 4.0 s for the 7.7 m diesel ASV -
  // scaled with hull size and with the turn rates beside them, which are themselves
  // estimates for these hulls. TO REPLACE ONE WITH A REAL NUMBER: in slack water, at the
  // turn speed, command a hard turn out of a steady straight run and read off the recorded
  // track the time from the order to the moment the yaw rate stops rising.
  //
  // 0 (or an absent key) means the eased turn is unavailable for that vessel, which is the
  // honest default for a profile nobody has asked the question of.
  STEERING_SETTLE_S: 0,

  // --- planning limits -------------------------------------------------------------
  // Corrected-depth nogo floor: draft + under-keel clearance, so a deeper-draft vessel
  // avoids more shallow water. Drives the ENC extract AND the keep-out reclassification.
  NOGO_MIN_DEPTH_M: 1.0,
  // Her height above the water (hull.air_draft_m) and the margin she keeps under a bridge or a cable
  // (planning.overhead_clearance_m): a span or line charted lower than the two together is a keep-out (chart.js
  // airNeedM, keepouts.js overheadBlocks). 0 air draft - a hull that declares none - judges nothing overhead.
  AIR_DRAFT_M: 0,
  OVERHEAD_CLEARANCE_M: 1.0,
  // Keep-clear buffer. A FLOOR, not a default: a persisted mission carries whatever buffer
  // it was saved with - often a smaller boat's - and applying that to a bigger vessel would
  // give it less clearance than its own file demands.
  NOGO_BUFFER_M: 3,
  // COLREGS Rule 9 keep-right wall-detection reach (m): a channel engages keep-right only
  // when BOTH walls are within this on each side. null -> the buf*10 tight-marina default.
  CHANNEL_REACH_M: null,
  // HOW A ROCK IN A BUOYED REACH IS PASSED (2026-10-05, Andy: "model either way for testing purposes"):
  // 'land' - either side, at the lane's own clearance from a bank; 'bottom' - either side, at the
  // planner's ordinary keep-clear (and a march step), as a shallow point of the sea bottom. Never as the
  // channel's edge.
  // The page's "Channel rocks" sets it; a fresh page starts on 'land' (routing.js buoyedReachLane, ROCK_MAX_M).
  REACH_ROCK: 'land',
  // OPEN WATER FIRST (2026-10-14, Andy: "For open ocean/or large bay, etc paths consider a more direct and less complex
  // path as a default consideration"; openwater.js): a passage leg of 3 km or more is planned over the whole water between
  // its ends at a berth off charted dangers, not threaded close in. false - the shortest clear way, as before. The page's
  // "Open water" (Route rules) sets it; a fresh page starts on true.
  OPEN_WATER: true,
  // CHANNEL FIRST (2026-12-02, Andy: "the GOTO course coming into Portland Harbor is not traveling the channel as it
  // should"; channelfirst.js): a passage leg that runs beside a charted channel, along it, is brought into the channel,
  // where the lanes keep her right. false - her route as the search found it, laned only where it already runs in a
  // channel. The page's "Channel first" (Route rules) sets it; a fresh page starts on true.
  CHANNEL_FIRST: true,
  // NATURAL CHANNELS (2026-12-02, Andy: "identify channels marked on charts and natural channels wherein the ASV should
  // stay to the right based on its direction of travel"; routing.js buoyedReachLane, A NATURAL CHANNEL): she keeps right
  // in water that is a channel by its shape - a river, a passage between two banks NATURAL_MAX_WIDTH_M apart or less -
  // with no mark and no charted channel to say so. false - kept right only in charted and buoyed channels, and between
  // banks NARROW_MAX_M apart, as before (a gut that narrow is the narrow lane's either way).
  // The page's "Natural channels" (Route rules) sets it; a fresh page starts on true.
  NATURAL_CHANNELS: true,
  // Shortest survey line worth running, in meters, AS RUN (after the turn margin is taken
  // off both ends). A survey line costs two turns whatever its length, so below some
  // length the boat spends more time maneuvering onto the line than surveying it - and
  // that length is a property of the HULL, not of the survey. A 7.7 m DriX at survey
  // speed needs ~20 m of turning radius, so an 80 m line is mostly turn; a 1.3 m
  // small-class boat turns in its own length and short lines are exactly what it is
  // for. 0 = keep every
  // line (the default, so a vessel file that says nothing behaves as it always did).
  // SURVEYS ONLY - transits, search patterns and hand-drawn lines are never filtered.
  MIN_SURVEY_LINE_M: 0,
  // THE HULL'S OWN COLOR on the chart - "the common color of the given ASV" (Andy,
  // 2026-08-28): yellow for the small survey launch, red for the 8 m diesel ASV, a
  // two-tone yellow/black livery for the work-class boat. It identifies the VESSEL, so it
  // belongs to the vessel file and not to the page; null falls back to the chart's own
  // --asv color, so a profile written before this existed is unchanged.
  HULL_COLOR: null,
  HULL_COLOR2: null,       // second livery color, filled across the aft third; null = plain
  // Intrinsic radius for a charted point hazard of UNKNOWN extent - a wreck symbol is a
  // position, not a size, and the casualty under it can be a 100 m ship.
  // ⚠ 10 m SINCE 2026-10-09, FOR ALL FOUR KINDS (Andy: "change nogo status for rocks to 10m radius from 50m
  // radius"; asked whether rocks only, he chose all four - rocks, obstructions, wrecks and hulks). So a casualty
  // bigger than 10 m + the buffer is NOT covered by the default: a vessel that wants more says so in its file,
  // planning.wreck_radius_m. keepouts.js DEFAULTS.wreckRadiusM moves with it (wreck_clearance 1b holds both).
  WRECK_RADIUS_M: 10,
};

// --- the keep-out model ----------------------------------------------------------------
// THE ONE MODEL EVERY BEHAVIOR ROUTES CLEAR OF: shoreline, manmade structures, charted
// hazards, and water shallower than this vessel's own corrected floor.
//
// WHICH CLASSES ARE ENFORCED. A charted AREA is advisory here; the shoreline, structures,
// depth and point hazards are what actually refuse a route. `wreck` and `chan` (2026-09-30)
// are the survey card's two "disregard" options - the charted wrecks, and the survey's own
// channel rules - and both start ARMED: a fresh page avoids them, as it always has.
export const NOGO_ENF = {land:true, depth:true, haz:true, area:false, wreck:true, chan:true};

// A CONST OBJECT, MUTATED IN PLACE AND NEVER REASSIGNED - which is why the page's 200-odd
// references needed no change when it moved here. Assign to its FIELDS. Reassigning `nogo`
// itself is impossible through an import, and that is the point: every holder stays in step.
//
// THE INITIALIZER IS COPIED VERBATIM AND EVERY FIELD IS LOAD-BEARING. An earlier attempt
// retyped it and got two wrong - `enf:null` for `{...NOGO_ENF}`, and a hardcoded buffer for
// the vessel's. The console came up over Lewes reporting "clear - none charted": 360
// keep-out zones had silently become ZERO, which is the failure that lets a route cross
// land. `features:null` (not `[]`) is the not-yet-loaded signal the readout tells apart
// from a genuinely empty result.
// `frame` (was `ref`, renamed 2026-08-20 at Andy's "use frame"): the tangent plane the
// whole keep-out layer is computed in, as `{lat, lon, ref, toEN, fromEN}`. It is still a
// valid ref -- it carries lat/lon -- which is what let the interface move to WorldView's
// convention ahead of the bodies. See geodesy.planeFrame.
// `builtOffset`: the water level (m above chart datum) the model in `ko` was built at, or null
// before the first build. The page's applyWaterOffset rebuilds the model once the live level
// has moved TIDE_REBUILD_M away from it, because buildKeepouts reads the level only at build.
// `builtMin` (2026-11-09): the depth floor (nogoDR().min) the same model was built at, or null before the first build -
// the page's floorFollows rebuilds once a writer of either floor (the hull's, the operator's Min depth) moves it.
// `ais` (2026-10-07): the page's read of the AIS proxy along a passage, taken as the passage is
// planned - {vessels, polledAt} - from which passage.js passageKo lays the route round the
// vessels NOT under way. null: no read, and a passage is laid in the chart's model alone.
// (2026-12-06) It is the LATEST such read: each command plans with its own (asv.html planInsideChart), which is in
// this slot only while that command's plan is asked, so a command planning beside it cannot empty or replace it.
// `unread` (2026-10-11, the layered chart): the squares inside `bbox` that no chart covers, or whose chart could not be
// read - [{W, S, E, N, failed}] - set with `bbox` from the same extract. The model holds nothing there, which reads as
// clear water, so passage.js beyondChart refuses a route through them as it refuses one past the box.
// `read` (2026-12-13, the plan of 2026-12-12): the model's features are from a read that landed WHOLE for what the model
// acts on - no square whose chart could not be read, no acted-on layer missing, every band's coverage read. Set in ONE
// place, refreshNogo's success path, and cleared at every stand-down. It is what lets a read that found NOTHING to keep
// out of count as a model: `ready` was "at least one keep-out", so open water read clean stood the guard down and every
// plan went "nogo not loaded". An empty model is in force only with it, and only when the builder classed nothing as a
// keep-out (asv.html rebuildNogo, keepouts.js `classed`) - a model that built to nothing still fails loudly.
export const nogo = {ready:false, busy:false, frame:null, ko:null, band:null, note:"nogo not loaded",
            buffer:V.NOGO_BUFFER_M, enf:{...NOGO_ENF}, features:null, bbox:null, center:null,
            builtOffset:null, builtMin:null, ais:null, unread:null,
            // a read that FAILED (2026-10-18): {at, why}, or null - the planners refuse rather than route direct
            // (passage.js chartFailedRefusal); a sea no chart covers is `ready` false with this null, routed direct
            failed:null,
            read:false};
// (What a model met that it could not read whole is the model's own, `nogo.ko.damaged` - keepouts.js readableFeatures,
//  2027-01-01 - and is read there, never kept beside it: a second copy would outlive the model it was counted for.)

// --- live chart state ------------------------------------------------------------------
// These three ARE reassigned, so they are fields on an object rather than exported bindings
// (a module namespace is sealed - see the note at the top of this file).
export const sea = {
  enc: {features:[], band:null, minDepth:null},   // the fetched ENC feature set
  waterOffset: 0,   // live water level above chart datum (m), ADDED to charted soundings
  chartInfo: null,  // the ENC title block: cells, zone of confidence, survey dates
  // Did the LAST route actually engage the Rule 9 keep-right lane? Read by the
  // readouts so the operator can tell a lane-following leg from a direct one.
  laneUsed: false,
  // ... and did it engage over ALL of it? Set where a lane was ridden but a stretch of
  // the route was not: a second buoy system left un-laned (only one is laned per leg),
  // or a stretch handed back to the router. Both are SCRATCH - channelLaneRoute clears
  // them on entry and consumes them on the same tick, returning the answer WITH the
  // route it describes. Nothing outside channelLaneRoute may read them; the moment a
  // banner does, it is a remembered flag again, able to outlive the plan that set it.
  lanePartial: false,
};
