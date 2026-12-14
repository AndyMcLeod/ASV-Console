// static/js/ais_keepout.js - AIS contacts as keep-outs the boat must not enter.
//
// Andy, 2026-09-25:
//
//   "Treat AIS targets with dimensions as NOGO areas. They may be moving so the calculation
//    must update with them. If the AIS target moves through a survey area it will not force a
//    survey pattern reconfiguration. But the ASV will avoid the AIS target and return to the
//    survey line once it is clear with a 100m backup over previously run line. AIS targets
//    without dimensions are to be assumed 20m long and 8m wide."
//
// and, a minute later: "disregard the 20m perimeter buffer" - so THE HULL IS THE KEEP-OUT. The
// only margin around it is the vessel's own keep-clear buffer, applied by `blocked` exactly as
// it is to a pier; nothing here adds a meter to a contact that was not broadcast.
//
// WHAT ONE CONTACT BECOMES. A polygon in the keep-out model's own frame, shaped like the model's
// charted polygons (`{ring, bb, kind}`) so `blocked`, `clearanceM`, `blockedInfo`, `legClear`
// and the guard's projections take it without a special case:
//
//   * the hull box the contact broadcasts (targets.hullBox: A/B/C/D about the GNSS antenna,
//     so a 300 m ship with the bridge aft has its bow where the water is, not 150 m short),
//     or AIS_DEFAULT_LENGTH_M x AIS_DEFAULT_BEAM_M about the antenna where it broadcasts none;
//   * oriented by her heading, else her course over the ground while she is under way; a
//     stationary contact with neither is a disc of the box's half-diagonal, which is every
//     orientation at once;
//   * DEAD-RECKONED from her last report by her own course and speed, so the box moves between
//     polls rather than jumping at each one - capped at AIS_DR_MAX_S, past which a prediction is
//     a guess and the box stays where the last honest one put it;
//   * and, while she is under way, SWEPT: the convex hull of the box now and the box `sweepS`
//     seconds on. That is "the calculation must update with them" made concrete. The guard's
//     look-ahead walks OUR boat forward against a model it takes as fixed; a contact that is
//     itself moving is only in that model where she is NOW, and a boat stopped in her path would
//     read clear right up to the frame her bow arrived. The sweep is the water she will occupy
//     within the same look-ahead, so a crossing contact holds the boat AHEAD of her track and a
//     contact bearing down reads in extremis - and steers the escape out of her way - while
//     there is still water to do it in. It is not a buffer: a stationary contact has none.
//
// ⚠ A CONTACT UNDER WAY IS NOT PART OF THE PLANNER'S MODEL, AND MUST NEVER BE. `nogo.ko` is what
// the punch, the router and the readouts are built from; these polygons are folded into the copy
// the clearance guard acts on, per frame. A ship crossing the survey area reconfigures no pattern -
// the boat avoids her and goes back (static/asv.html, aisReturnTick).
// ⚠⚠ ONE EXCEPTION, AND ONLY FOR A PASSAGE (Andy, 2026-10-07): a vessel NOT under way is as fixed
// as the pier she lies at, and a Go-To, an RTH or a transit leg is laid round her as round the
// pier - aisMooredKeepouts below, folded in by passage.js passageKo, never into `nogo.ko` itself
// and never into a survey pattern's lines. His RTH outbound passed NORD LOGOS, 132 m, stopped at
// the Newington pier, 79 m off her AIS fix at 10 kn, and nothing in the route had known she was there.
// ⚠⚠ AND A SECOND, THE SAME SHAPE, FOR THE PUNCH (Andy, 2026-11-04, the pier convergence): a NEW
// pattern's COVERAGE CLIP goes round the contacts not under way at punch time - aisMooredKeepouts
// again, into punchOut's koClip beside the channel exclusions, still never into `nogo.ko`, the
// turn model or a pattern already punched. The boundary stands exactly where it was: a contact
// UNDER WAY reconfigures no pattern, ever - she is avoided and the line returned to or, since the
// same day, the plan routed round her without stopping (asv.html, aisAroundUnderwayTick).
//
// ⚠ NOTHING HERE COMMANDS ANYTHING, and nothing here is cached: every call builds the polygons
// from the contacts it is handed and the clock it is given, so the answer can never be older
// than the report it came from - the same argument targets.js makes for CPA.

import { hullBox, velocityEN } from "./targets.js";
import { planeFrame } from "./geodesy.js";
import { bbOf } from "./geometry.js";
import { HORIZON_S } from "./guard.js";
import { clearanceM } from "./keepouts.js";
import { coastLc, coastRun, slowLaw, slowRun, SLOW_LAG_RAMP_MS } from "./coast.js";
import { chartDepthAt, featBB, inPolygonLL } from "./chart_depth.js";

/** The hull assumed for a contact that broadcasts no size, meters. Andy's numbers. */
export const AIS_DEFAULT_LENGTH_M = 20;
export const AIS_DEFAULT_BEAM_M = 8;
/**
 * ⚠ THE CLEAR WATER KEPT ROUND A CONTACT, SCALED TO HER SIZE (Andy, 2026-10-17, of his survey past VICTORIA T, a 200 x
 * 32 m cargo ship at anchor: "The avoidance maneuvers are very well handled. However, the ASV should not come so close to
 * the vessel. Perhaps scale closure range to vessel size?" - and, asked, "Half her length"). With the hull alone as the
 * keep-out (his 09-25 rule) a survey line 28.8 m off her side was flown as drawn, and the guard held the boat 30.2 m off
 * her before going round: the buffer and the standoff are the boat's margins, the same 5 m off a 200 m ship as off a
 * pier. So a contact's keep-out is her hull - swept, while she is under way - grown by AIS_MARGIN_FRAC of her length
 * (aisMarginM): 100 m round a 200 m ship, 10 m round a 20 m boat or one that broadcasts no size, so the tight way round
 * a small boat he asked for on 09-28 stays tight. Every user of the polygon takes it as it is: the guard reacts at its
 * edge, a survey line inside it goes round her, a passage is laid outside it, the chart draws it round her hull.
 * ⚠⚠ NOT ROUND A BOAT ALREADY INSIDE IT (`opts.own`, where the guard has her): the guard reads a boat inside a keep-out as in extremis and
 * takes the helm, and a ship that anchors beside her, a moored one by her launch berth, or one passing close while she
 * holds would put her there with nothing new to avoid. Such a contact is her bare (swept) hull, exactly as before this
 * change, and says so; the margin is water not to ENTER, not water to escape from. THE GUARD'S MODEL ONLY: a PASSAGE
 * keeps it whatever her start (aisMooredKeepouts), and the router lays her out of it the short way.
 * ⚠⚠ HER NAVIGATIONAL STATUS REPLACES IT (Andy, 2026-11-01; aisNavRule): moored and still, 20 m round her hull; at
 * anchor, her watch circle plus 10 m. Half her length stands for every other contact not under way.
 */
export const AIS_MARGIN_FRAC = 0.5;
/** The clear water kept round a contact of hull `box`, meters: `frac` (AIS_MARGIN_FRAC) of her length (the assumed one if
 *  none). */
export function aisMarginM(box, frac = AIS_MARGIN_FRAC) {
  return Math.max(0, +(box && box.lengthM) || AIS_DEFAULT_LENGTH_M) * Math.max(0, +frac || 0);
}
/** Dead-reckon a contact from its last position report for at most this long, seconds. */
export const AIS_DR_MAX_S = 60;
/** Below this speed over the ground a contact is stationary: not dead-reckoned, not swept. */
export const AIS_MOVING_KN = 0.5;
// NOT UNDER WAY, THOUGH SHE REPORTS A SPEED (2026-09-28). FRIGGA at New Castle: 0.4 to 0.8 kn, twenty minutes
// between reports, at anchor - and at 0.8 kn she was modeled as under way, dead-reckoned a minute and swept 45 s
// ahead, 43 m of phantom hull pointing up her course that reached the way round her. A transponder under way
// reports every few seconds; one reporting minutes apart at under AIS_MOVING_SURE_KN is a vessel at anchor or
// moored with GPS jitter on her speed, and her navigational status, where she sends one, says so outright.
// ⚠ THE NUMBERS, after the review of 2026-09-28: 180 s sat exactly on Class B's own reporting interval at under
// 2 kn (ITU-R M.1371: every 3 minutes, and a Class B report carries no navigational status), so a slow contact
// genuinely under way flipped to "not under way" between two of her own reports; 400 s is past that interval with
// margin for the console's own polling. And a navigational status counts only while she is doing under
// AIS_NAV_TRUST_KN - "at anchor" left set at 6 kn is the commonest AIS data error there is, and the standard
// itself trusts "at anchor or moored" only while not moving faster than 3 knots.
export const AIS_MOVING_AGE_S = 400;      // a report older than this ...
export const AIS_MOVING_SURE_KN = 2.0;    // ... at under this speed is a vessel not under way
export const AIS_NAV_STOPPED = new Set([1, 5, 6]);   // navigational status: at anchor, moored, aground ...
export const AIS_NAV_TRUST_KN = 3.0;      // ... believed only while she is doing under this
export function aisNavWord(nav) { return nav == 1 ? "at anchor" : nav == 5 ? "moored" : nav == 6 ? "aground" : null; }
/** Contacts farther than this from the boat (now or at the end of their sweep) are not modeled. */
export const AIS_KO_RANGE_M = 3000;
/** A poll older than this is no model at all - the guard says so rather than reading a quiet sea. */
export const AIS_KO_STALE_S = 40;
/**
 * THE GUARD SEES A CONTACT FROM THIS FAR, AND NO FARTHER (Andy, 2026-09-29: "The buffer zone on approach to an AIS
 * target appears to be 150m. confirm distance and modify to 50m.")
 *
 * It was not a setting. The guard looks HORIZON_S (45 s) ahead of the boat, and a contact was a keep-out like a pier,
 * so she was slowed wherever the next 45 s of track reached a hull: 139 m at 6 kn. MEASURED in his 17:23 session: the
 * slow-down for TEST-1 began with the boat 132 m from her reported position, and she then crept at LOW for two and a
 * half minutes before holding 21 m off. A pier needs that horizon. A contact now joins the guard's model only once
 * her keep-out - her hull, swept along her own track while she is under way - is within this of the boat. Charted
 * keep-outs keep the whole horizon, and the escape, the way round, the return and the hold disc still see every
 * contact: this is when the ladder starts answering one, not whether she is known.
 */
export const AIS_LOOKAHEAD_M = 50;
/** The contacts the ladder acts on: those whose keep-out lies within `m` of the boat at `own` (the model's frame). */
export function aisInReach(own, polys, m = AIS_LOOKAHEAD_M) {
  if (!own || !polys || !polys.length) return [];
  return polys.filter(q => clearanceM(own, { polys: [q], lines: [], points: [] }, m + 1) <= m);
}
/**
 * THE REACH A HULL NEEDS (Andy, 2026-09-29, when the stopping margin was raised: "extend for drix if necessary").
 * AIS_LOOKAHEAD_M is where the answer to a contact BEGINS. A hull that sheds way slowly has to be seen earlier by the
 * water it takes her to come down to LOW first, or she arrives at the 50 m still at speed. That water is her own
 * slow-down law plus what the set carries her in those seconds. A hull with no datum, or already at LOW, from 50 m.
 *
 * ⚠ THE GUARD'S SLOW IS FLOWN IN GEAR, AND ON THE DriX THAT IS NOT A COAST (measured from her logs 2026-10-03; Andy:
 * "Build the fix with the 3.3 s lag"). A cut to LOW goes to idle with the clutch in, so she decays toward her
 * idle-in-gear speed after a dead time - 6.2 -> 4.0 kn took 32.5 m and 13.0 s (n=20), where the prop-out coast law
 * this used to apply allowed 15.4 m and 6.1 s. So a vessel that declares `maneuvering.slowdown` is answered with
 * THAT law (coast.js slowRun); one that declares only `maneuvering.coast` keeps the coast law (coastRun); neither, 50 m.
 * The DriX: ~87 m at her real 6.2 kn through the water (100 m in a 1.75 kn set), ~93 m at a literal 7 kn, ~124 m at
 * 14 kn - and that last is an extrapolation, since her logs never show her above ~10.6 kn through the water. The page
 * asks it with the console's command delay too (`latencyS`, below): ~90 / ~96 / ~131 m.
 *
 * @param {object} man     the vessel's `maneuvering` block ({coast, slowdown}); a bare coast block (it has `from_kn`)
 *                         is still taken, as the coast law alone - the form this function took before 2026-10-03
 * @param {number} twMs    her speed through the water, m/s
 * @param {number} lowMs   the speed the guard slows her to (LOW), m/s
 * @param {number} driftMs the set's speed, m/s
 * @param {number} latencyS the console's own delay before her SLOW reaches her (the page passes SPEED_CMD_LATENCY_S):
 *                          she runs on at her speed - and the set with her - for that long first. ⚠ ADDED 2026-10-03
 *                          (Andy: "fix the guard's model of slowing down"): without it, a contact first in reach at
 *                          7 kn read 20.1 s to entry against the 20 s HOLD_S - a tenth of a second of margin - and at
 *                          14 kn the slow-down the guard offered could not be had before the hold fired. 0 = as before.
 */
export function aisReachM(man, twMs, lowMs, driftMs = 0, baseM = AIS_LOOKAHEAD_M, latencyS = 0) {
  const bare = !!(man && man.from_kn != null);
  const law = bare ? null : slowLaw(man && man.slowdown);
  let run = null;
  if (law) run = slowRun(twMs, lowMs, law);
  else {
    const lc = coastLc(bare ? man : (man && man.coast));
    run = lc ? coastRun(twMs, lowMs, lc.lc) : null;
  }
  if (!run) return baseM;
  const d = driftMs > 0 ? driftMs : 0;
  // ⚠ RAMPED IN ACROSS THE HALF KNOT ABOVE THE TARGET, as the dead time is (SLOW_LAG_RAMP_MS): charged in full it made the
  // reach jump 50.0 -> 52.1 m between 4.000 and 4.001 kn - the frame-to-frame flicker at LOW the ramp exists to stop (review)
  const ramp = Math.min(1, Math.max(0, twMs - (run.v1eff != null ? run.v1eff : lowMs)) / SLOW_LAG_RAMP_MS);
  return baseM + run.m + d * run.s + (latencyS > 0 ? (twMs + d) * latencyS * ramp : 0);
}

const D2R = Math.PI / 180;

/**
 * The hull box to model a contact with: what she broadcast, or the assumed hull.
 *
 * `assumed` is true only when NOTHING was broadcast. A partial report (a length with no beam)
 * is sized by hullBox at a plausible ratio and is not "assumed" - a size was reported.
 */
export function aisBox(v) {
  const hb = hullBox(v);
  if (hb) return { ...hb, assumed: false };
  const L = AIS_DEFAULT_LENGTH_M, B = AIS_DEFAULT_BEAM_M;
  return { lengthM: L, beamM: B, toBowM: L / 2, toSternM: L / 2, toPortM: B / 2, toStbdM: B / 2,
           exact: false, assumed: true };
}

/**
 * Which way the hull points: her true heading where she reports one, else her course over the
 * ground while she is under way. A stationary contact's COG is report noise, not a direction.
 */
export function aisHeadingDeg(v, moving) {
  const h = v && v.heading;
  if (h != null && Number.isFinite(+h) && +h >= 0 && +h < 360) return +h;
  const c = v && v.cog;
  if (moving && c != null && Number.isFinite(+c)) return ((+c) % 360 + 360) % 360;
  return null;
}

/**
 * IS SHE UNDER WAY, AND WHICH WAY DOES SHE POINT - ONE RULE, for the keep-out AND the AIS layer (2026-09-30).
 *
 * Andy, 2026-09-30, at the Port of Los Angeles: "The AIS targets at the pier ... show 2 separate states. The red
 * outlines are perfectly alongside their respective pier as expected, while the green targets are rotated." Two
 * drawings of one ship, turned by two different rules: the red outline (the keep-out, aisKeepout below) pointed the
 * hull along her HEADING, and along her course only while she was under way; the AIS layer's hull (the page's
 * drawAIS) pointed it along her COURSE OVER GROUND first. A moored ship's course over the ground is GNSS noise, not a
 * direction. Measured on his own feed round Pier 300: CMA CGM AMAZON moored at 0.0 kn, heading 251 - the berth's axis
 * - and course 327.5, so the layer drew her 76 deg across her berth; 21 of the 45 contacts nearest the pier were drawn
 * more than 10 deg off their own keep-out. Both drawings now ask this, so the two cannot disagree again.
 *
 * `moving` is the keep-out's test, unchanged: making AIS_MOVING_KN with a course, and neither saying she is stopped
 * (moored, at anchor or aground - AIS_NAV_STOPPED - at under AIS_NAV_TRUST_KN) nor reporting like a vessel at anchor
 * (under AIS_MOVING_SURE_KN with a report older than AIS_MOVING_AGE_S). `vel` is her ground velocity then, else null.
 * `hdg` is where the BOW points (aisHeadingDeg): her true heading where she reports one; her course only while she is
 * under way; null when neither - a stopped ship with no heading can lie any way round, and is drawn and kept out as
 * the disc every orientation of her fits in (aisDiscM). `from` says which, in words for the hover tip: "heading",
 * "course" or null.
 *
 * opts: now (ms), polledAt (ms the contacts were fetched) - for the age that decides "reporting like one at anchor".
 *
 * ⚠ AND WHETHER SHE CAN BE PLACED NOW (2026-12-13, the plan of 2026-12-12, step 6) - the same one rule, so the card, the
 * chart, the guard's words and the record cannot disagree about it. `drS`: the seconds her keep-out carries her from her
 * last fix, min(ageS, AIS_DR_MAX_S) while she is under way, else 0. `placed`: false for a vessel under way at
 * AIS_MOVING_SURE_KN or more on a fix over AIS_DR_MAX_S old - her keep-out stands where her last fix carried a minute put
 * it, and she may be anywhere past that. ⚠ NOT UNDER 2 kn: there an old report already means "not under way" (the
 * slowAndOld rule above, past AIS_MOVING_AGE_S), so a 1.5 kn contact read NOT PLACED from 60 s would read placed again at
 * 400 s, as stopped - an older fix earning a better word, and "placed again" said with nothing heard.
 */
export function aisMotion(v, opts = {}) {
  const now = +opts.now || 0;
  const sog = (v && v.sog != null && Number.isFinite(+v.sog) && +v.sog >= 0) ? +v.sog : null;
  const ageS = aisAgeS(v, +opts.polledAt || 0, now);
  const navStopped = !!v && v.nav != null && AIS_NAV_STOPPED.has(+v.nav)
                     && (sog == null || sog < AIS_NAV_TRUST_KN);                          // she says she is stopped, and is not plainly under way
  const slowAndOld = sog != null && sog < AIS_MOVING_SURE_KN && ageS > AIS_MOVING_AGE_S;   // reporting like one
  const vel = (sog != null && sog >= AIS_MOVING_KN && !navStopped && !slowAndOld) ? velocityEN(sog, v.cog) : null;   // null: no course
  const moving = !!vel;
  let hdg = aisHeadingDeg(v, moving);
  const h = v && v.heading;
  let from = hdg == null ? null : (h != null && Number.isFinite(+h) && +h >= 0 && +h < 360) ? "heading" : "course";
  // ⚠ ALONGSIDE, SHE LIES ALONG THE BERTH (Andy, 2026-11-01, of the Honolulu piers: "The vessels at the pier do not have
  // the updated avoidance distance applied"). A stopped vessel that reports no heading was a disc of every orientation -
  // CG ACTIVE, 64 m alongside Sand Island, reached 52 m from her antenna. Where the page found her hull alongside a
  // charted berth (aisWithChart: `berth_m`, and `berth_deg`, the bearing of the berth's face nearest her), she lies
  // parallel to it, so she is drawn and kept out along that bearing. WHICH END IS HER BOW IS NOT KNOWN: the keep-out holds
  // her either way round (aisKeepout: the box of her larger offsets), and the layer draws her centered on her antenna.
  // Not under way, only: a vessel moving has her course.
  if (hdg == null && !moving) {
    const bd = aisBerthDeg(v, sog);
    if (bd != null) { hdg = bd; from = "berth"; }
  }
  const drS = moving ? Math.min(ageS, AIS_DR_MAX_S) : 0;
  const placed = !(moving && sog >= AIS_MOVING_SURE_KN && ageS > AIS_DR_MAX_S);
  return { sog, ageS, navStopped, vel, moving, hdg, from, drS, placed };
}

/** The radius of the disc a contact whose orientation is unknown is kept out as, and drawn as, round her ANTENNA: half
 *  her hull's diagonal - every orientation of her fits in it when the antenna is amidships. ⚠ NOT when it is well
 *  forward or aft: a 300 m ship with her antenna 50 m from the stern can swing her bow 250 m from it, outside a 150 m
 *  disc. Recorded, not changed here (2026-09-30): growing it is a change to the guard's model, not to a drawing. */
export function aisDiscM(box) {
  return Math.hypot(box.lengthM, box.beamM) / 2;
}

/**
 * Seconds since the contact's position report: the service's own `age` at the moment it was
 * polled, plus the time since that poll.
 */
export function aisAgeS(v, polledAtMs, nowMs) {
  const since = polledAtMs > 0 && nowMs > polledAtMs ? (nowMs - polledAtMs) / 1000 : 0;
  return Math.max(0, (+(v && v.age) || 0) + since);
}

/** The four corners of a hull box about its antenna `c` (frame meters), pointing `hdgDeg`. */
export function hullRingEN(c, hdgDeg, box) {
  const a = hdgDeg * D2R;
  const fe = Math.sin(a), fn = Math.cos(a);          // forward
  const re = Math.cos(a), rn = -Math.sin(a);         // to starboard
  const pt = (f, r) => ({ e: c.e + fe * f + re * r, n: c.n + fn * f + rn * r });
  return [pt(box.toBowM, box.toStbdM), pt(box.toBowM, -box.toPortM),
          pt(-box.toSternM, -box.toPortM), pt(-box.toSternM, box.toStbdM)];
}

/** A disc of radius `r` about `c`, as a ring - every orientation of a hull whose heading is unknown. */
export function discRingEN(c, r, n = 12) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI;
    out.push({ e: c.e + r * Math.sin(a), n: c.n + r * Math.cos(a) });
  }
  return out;
}

/** Convex hull of frame points (Andrew's monotone chain), counter-clockwise, no repeat of the first. */
export function convexHull(pts) {
  const P = pts.slice().sort((a, b) => (a.e - b.e) || (a.n - b.n));
  if (P.length < 3) return P;
  const cross = (o, a, b) => (a.e - o.e) * (b.n - o.n) - (a.n - o.n) * (b.e - o.e);
  const lower = [];
  for (const p of P) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop(); upper.pop();
  return lower.concat(upper);
}

// ── THE NAVIGATIONAL STATUS SETS HER CLEAR WATER (Andy, 2026-11-01) ───────────────────────────────────────────────────
// His words: "When a vessel is moored or anchored and it is broadcasting AIS it may have Code 1 (anchored) or Code 5
// (moored) in the message. If so, utilize this to override avoidance distances as follows: Moored and unmoving in a harbor
// or alongside a pier change avoidance distance to 20m, Anchored we must assume a watch circle driven by tide and/or
// current and/or wind. Calculate watch circle and add another 10m to the radius for safety." Then, of the three questions
// left open: "commit rules as you best suggest".
//
// Three rules, and each REPLACES the clear water of AIS_MARGIN_FRAC (half her length) for that contact:
//   * MOORED (status 5), STILL (a reported SOG under AIS_MOORED_STILL_KN) and ALONGSIDE (her hull within AIS_ALONGSIDE_M
//     of a charted berth or shore: `berth_m` on her record, aisWithChart): her hull grown by AIS_MOORED_CLEAR_M, 20 m.
//     (A 20 m boat alongside keeps 20 m now, where half her length was 10.)
//   * MOORED AND STILL, NOT ALONGSIDE (no charted berth or shore within AIS_ALONGSIDE_M, or no chart read there): she may
//     lie to a mooring buoy and swing round it as the tide turns, so 20 m off her hull now is not 20 m off her later. Her
//     SWING CIRCLE, worked as the watch circle is, with the cable a mooring's: AIS_MOORING_LINE_M of mooring line and the
//     riser's horizontal swing, AIS_RISER_PER_DEPTH x the depth - plus AIS_WATCH_SAFETY_M.
//   * AT ANCHOR (status 1, believed under AIS_NAV_TRUST_KN): the WATCH CIRCLE, the water her hull can sweep as tide,
//     current and wind swing her round her anchor, plus AIS_WATCH_SAFETY_M, 10 m. aisWatchCircle has the calculation.
// A status of 5 with no reported speed, or at a speed above AIS_MOORED_STILL_KN, is not proof she is still: the
// half-length rule stands for her. The status is read only where it is already believed (aisMotion's navStopped): "at
// anchor" at 6 kn is a vessel under way, swept up her course, exactly as before. A Class B report carries no status, so
// these rules never reach her. `opts.navRules === false` builds the contact without them (the suites that measure the
// half-length rule alone).
export const AIS_NAV_ANCHORED = 1;
export const AIS_NAV_MOORED = 5;
/**
 * THE STATUSES THAT DECLARE NOTHING ABOUT A BERTH (2026-11-01): none at all (null - every Class B position report, and a
 * Class A heard so far only by her static report), 0 "under way using engine" (the status most often left set alongside),
 * 7 "engaged in fishing", 8 "under way sailing" and 15 "undefined" (the default). A vessel reporting one of these, stopped
 * and alongside a charted berth, is read as moored (aisNavRule). NOT 2 not under command, 3 restricted in her ability to
 * maneuver, 4 constrained by her draft, 6 aground or 14 an active AIS-SART: each declares a condition 20 m does not
 * answer, and she keeps half her length. Not 9-13 (reserved). 1 and 5 have their own rules.
 */
export const AIS_NAV_INFER = new Set([null, 0, 7, 8, 15]);
const AIS_NAV_WORDS = { 0: "under way using engine", 7: "engaged in fishing", 8: "under way sailing", 15: "undefined" };
/** Moored alongside and still: the clear water kept round her hull, meters. His number. */
export const AIS_MOORED_CLEAR_M = 20;
/** ... "unmoving": a reported speed over the ground under this, knots (the keep-out model's own AIS_MOVING_KN). */
export const AIS_MOORED_STILL_KN = AIS_MOVING_KN;
/**
 * ... "alongside a pier": her hull within this of a charted berth or shore, meters - land, the shoreline, a pier, wharf,
 * floating dock or pontoon (as an area or a line), a charted pile or small shoreline construction, a dolphin, bollard,
 * tie-up wall or post (a mooring facility point whose CATMOR is one of those, never 7, a mooring buoy). A ship alongside
 * lies a few meters off the face; the rest is room for her antenna offsets, her GNSS and the chart.
 */
export const AIS_ALONGSIDE_M = 30;
/** At anchor, or on a swinging mooring: added to the circle's radius, meters. His number. */
export const AIS_WATCH_SAFETY_M = 10;
/**
 * THE CABLE SHE IS ASSUMED TO HAVE OUT AT ANCHOR: AIS_RODE_PER_DEPTH x the depth + AIS_RODE_FIXED_M, meters - the
 * (3D + 90) m rule, the empirical rule widely used among merchant seafarers for the cable veered on anchoring (TransNav,
 * "On the Development of an Anchor Watch Supporting System for Small Merchant Ships"). AIS carries no cable length, so
 * this is an estimate. ⚠ KEPT AS IT IS, AND WHY (settled 2026-11-01): the same paper's table at 15 m of depth gives 5
 * shackles (137.5 m) in winds up to 15 m/s, and the rule gives 135 m there; ships veer more only above that (6 shackles at
 * 15-17 m/s, up to 8 at 20-22 m/s). The boat is not surveying in winds above 15 m/s (about 29 kn), so the conditions she
 * meets a ship at anchor in are the ones the rule was made for. For a small vessel the rule gives more cable than she is
 * likely to carry, which errs wide.
 */
export const AIS_RODE_PER_DEPTH = 3;
export const AIS_RODE_FIXED_M = 90;
/**
 * THE CABLE OF A SWINGING MOORING (settled 2026-11-01), from a mooring-field plan's own figures (Lušić, TransNav, "Mooring
 * Area and Mooring Buoys Plan"): her swing radius is her length, the mooring line from her bow to the buoy (3 m - about a
 * small craft's 2.5 m of freeboard, rounded up) and the riser's horizontal swing round its sinker, with the bottom chain
 * about 1.5 x the depth at high water: laid taut, sqrt(1.5^2 - 1) = 1.118 x the depth across. (The paper's own table: 11 m
 * of riser swing at 10 m of depth.) ⚠ A SMALL CRAFT'S MOORING: a ship on a terminal buoy rides to a longer hawser and
 * swings wider than this.
 */
export const AIS_MOORING_LINE_M = 3;
export const AIS_RISER_PER_DEPTH = Math.sqrt(1.5 * 1.5 - 1);
/** The depth used where the chart gives none at her position (no ENC read there), meters - said as "assumed". */
export const AIS_WATCH_DEPTH_ASSUMED_M = 30;
/** The deepest depth the rules are asked at, meters: a chart band with no useful deep bound does not make a 1 km circle. */
export const AIS_WATCH_DEPTH_CAP_M = 80;
/**
 * THE CABLE'S LEAD OFF HER BOW, degrees either side of her heading. The anchor (or the mooring) is estimated AHEAD of her
 * bow along her heading - she lies head to her cable - but a ship yaws at anchor and her cable does not lead dead ahead at
 * every report. The circle is drawn to hold every anchor position within this of her heading: centered cable x cos(lead)
 * ahead of her bow, its radius grown by cable x sin(lead) (the circle on the chord of that arc holds the arc; every watch
 * circle on it is then inside). 0 = the anchor dead ahead, the textbook circle. ⚠ KEPT AT 20 (settled 2026-11-01): no
 * source gives a figure; 20 deg costs a 200 m ship in 12 m of water 43 m of radius, and her heading is re-read at every
 * report, so the circle follows her as she yaws.
 */
export const AIS_ANCHOR_LEAD_DEG = 20;

/** The navigational status as a number, or null. */
function navOf(v) {
  const n = v && v.nav != null && v.nav !== "" ? +v.nav : NaN;
  return Number.isFinite(n) ? n : null;
}
/** The circle rules: her hull sweeps a circle round her anchor or her mooring. */
export function aisCircleRule(rule) { return rule === "anchored" || rule === "swinging"; }

/**
 * WHICH RULE SETS HER CLEAR WATER: "moored" (alongside), "swinging" (moored, not alongside), "anchored", or null (the
 * half-length rule). `m` is aisMotion's answer for her. Only a status already believed counts (m.navStopped), and never
 * while she is modeled as under way.
 */
export function aisNavRule(v, m) {
  if (!m || m.moving) return null;
  const nav = navOf(v);
  const still = m.sog != null && m.sog < AIS_MOORED_STILL_KN;
  const b = v && v.berth_m != null ? +v.berth_m : NaN;
  const alongside = Number.isFinite(b) && b <= AIS_ALONGSIDE_M;
  if (m.navStopped && nav === AIS_NAV_MOORED) return still ? (alongside ? "moored" : "swinging") : null;
  if (m.navStopped && nav === AIS_NAV_ANCHORED) return "anchored";
  // STOPPED ALONGSIDE, WHATEVER SHE BROADCASTS (Andy, 2026-11-01: "in claude code make these changes as recommended").
  // His rule is "moored and unmoving in a harbor or alongside a pier", and the chart and her speed can say that where her
  // status does not. Measured on his live feed in Honolulu Harbor: of 46 contacts, 17 broadcast 5 and all 17 had the 20 m;
  // 15 were Class B, whose position report carries NO status (the Pier 38 fleet, 146-410 m from the boat, 10 m each), and
  // 6 were Class A alongside at 0 kn broadcasting 0, "under way using engine" - MAUNAWILI, 217 m, kept 109 m off her
  // hull across his survey lines. So a vessel whose status declares nothing (AIS_NAV_INFER), reporting under
  // AIS_MOORED_STILL_KN, with her hull within AIS_ALONGSIDE_M of a charted berth, is moored: the 20 m. Not alongside, she
  // keeps half her length - a stopped vessel with no status is no evidence of an anchor or a mooring.
  if (AIS_NAV_INFER.has(nav) && still && alongside) return "moored";
  return null;
}

/** Is the moored rule INFERRED for her (aisNavRule "moored" with a status other than 5)? Said on the label and the tip. */
export function aisRuleInferred(v, rule) {
  return rule === "moored" && navOf(v) !== AIS_NAV_MOORED;
}

/**
 * The bearing of the charted berth she lies along (0-180 deg), where the page found one (aisWithChart `berth_deg`) within
 * AIS_ALONGSIDE_M of her hull, she reports under AIS_MOORED_STILL_KN, and her status is moored or declares nothing - else
 * null. Never at anchor: a ship at anchor swings, whatever lies near her.
 */
export function aisBerthDeg(v, sog) {
  if (!v || !(sog != null && sog < AIS_MOORED_STILL_KN)) return null;
  const nav = navOf(v);
  if (nav !== AIS_NAV_MOORED && !AIS_NAV_INFER.has(nav)) return null;
  const b = v.berth_m != null ? +v.berth_m : NaN, d = v.berth_deg != null ? +v.berth_deg : NaN;
  return Number.isFinite(b) && b <= AIS_ALONGSIDE_M && Number.isFinite(d) ? ((d % 180) + 180) % 180 : null;
}

/** The cable assumed out at anchor in `depthM` of water, meters (AIS_RODE_PER_DEPTH x depth + AIS_RODE_FIXED_M). */
export function aisRodeM(depthM) {
  return AIS_RODE_PER_DEPTH * Math.max(0, +depthM || 0) + AIS_RODE_FIXED_M;
}
/** The reach of a swinging mooring in `depthM` of water, meters (AIS_MOORING_LINE_M + AIS_RISER_PER_DEPTH x depth). */
export function aisMooringM(depthM) {
  return AIS_MOORING_LINE_M + AIS_RISER_PER_DEPTH * Math.max(0, +depthM || 0);
}

/**
 * THE WATCH CIRCLE of a contact at anchor (aisNavRule "anchored"), or the SWING CIRCLE of one on a swinging mooring
 * ("swinging": `opts.rule`).
 *
 *   depth  her `chart_depth_m` - the chart's deeper bound at her position plus any rise of the water above datum, which
 *          the page writes on the record (aisWithChart) - else AIS_WATCH_DEPTH_ASSUMED_M; capped at AIS_WATCH_DEPTH_CAP_M.
 *   cable  at anchor aisRodeM(depth), on a mooring aisMooringM(depth). Taken as its full length laid out flat: the
 *          horizontal reach of a real cable is less (it hangs from her hawse to the seabed), so the circle errs wide.
 *   watch  the radius her hull sweeps round her anchor: from the anchor along the cable to her bow, then her length to
 *          her stern, half her beam across it - hypot(cable + length, beam / 2). Tide, current and wind decide where on
 *          that circle she lies at any time, and a turn of the tide or a shift of the wind takes her round it, so the
 *          whole circle is the water she may be in.
 *   anchor ahead of her bow (her hull box's bow on its centerline, about her antenna) by the cable, along her heading.
 *          Within AIS_ANCHOR_LEAD_DEG of it: the circle kept out is centered cable x cos(lead) ahead of her bow and grown
 *          by cable x sin(lead).
 *   no heading (a stopped ship that reports none): the anchor may be anywhere within the cable of her bow, and her bow
 *          anywhere about her antenna - the circle is centered on her antenna and reaches her bow's distance from it,
 *          the cable, and the watch radius.
 *   ko     the radius kept out: that circle plus AIS_WATCH_SAFETY_M.
 *
 * `c0` is her antenna in the frame, `hdgDeg` her heading or null, `box` her hull (aisBox). Returns
 * {kind ("anchored" | "swinging"), center, anchor, koM, watchM, rodeM, depthM, depthFrom ("chart" | "assumed"), leadDeg,
 *  fromHeading}.
 */
export function aisWatchCircle(v, c0, hdgDeg, box, opts = {}) {
  const kind = opts.rule === "swinging" ? "swinging" : "anchored";
  const raw = v && v.chart_depth_m != null ? +v.chart_depth_m : NaN;
  const charted = Number.isFinite(raw) && raw > 0;
  const depthM = Math.min(AIS_WATCH_DEPTH_CAP_M, charted ? raw : AIS_WATCH_DEPTH_ASSUMED_M);
  const rodeM = kind === "swinging" ? aisMooringM(depthM) : aisRodeM(depthM);
  const watchM = Math.hypot(rodeM + box.lengthM, box.beamM / 2);
  const lead = Math.max(0, Math.min(89, opts.leadDeg == null ? AIS_ANCHOR_LEAD_DEG : +opts.leadDeg || 0));
  const safety = opts.safetyM == null ? AIS_WATCH_SAFETY_M : Math.max(0, +opts.safetyM || 0);
  const lat = (box.toStbdM - box.toPortM) / 2;                          // the bow's centerline, to starboard of the antenna
  const depthFrom = charted ? "chart" : "assumed";
  if (hdgDeg != null) {
    const a = hdgDeg * D2R, fe = Math.sin(a), fn = Math.cos(a), re = Math.cos(a), rn = -Math.sin(a);
    const bow = { e: c0.e + fe * box.toBowM + re * lat, n: c0.n + fn * box.toBowM + rn * lat };
    const anchor = { e: bow.e + fe * rodeM, n: bow.n + fn * rodeM };
    const ahead = rodeM * Math.cos(lead * D2R);
    const center = { e: bow.e + fe * ahead, n: bow.n + fn * ahead };
    const koM = watchM + rodeM * Math.sin(lead * D2R) + safety;
    return { kind, center, anchor, koM, watchM, rodeM, depthM, depthFrom, leadDeg: lead, fromHeading: true };
  }
  const bowM = Math.hypot(Math.max(box.toBowM, box.toSternM), Math.max(box.toPortM, box.toStbdM));
  return { kind, center: { e: c0.e, n: c0.n }, anchor: null, koM: bowM + rodeM + watchM + safety, watchM, rodeM, depthM,
           depthFrom, leadDeg: lead, fromHeading: false };
}

/** The rule in words, for the chart's label and the hover tip: null where the half-length rule sets her clear water. */
export function aisNavRuleText(q) {
  if (!q || !q.rule) return null;
  const m = (x) => Math.round(x) + " m";
  if (q.rule === "moored") {
    if (!q.ruleInferred) return "moored alongside and still: kept " + m(AIS_MOORED_CLEAR_M) + " off her hull";
    const st = q.nav == null ? "no navigational status" : "status " + q.nav + (AIS_NAV_WORDS[q.nav] ? ", " + AIS_NAV_WORDS[q.nav] : "");
    return "stopped alongside a charted berth, broadcasting " + st + ": read as moored - kept " + m(AIS_MOORED_CLEAR_M)
         + " off her hull";
  }
  const w = q.watch;
  if (!w) return null;
  const d = w.depthM.toFixed(1) + " m " + (w.depthFrom === "chart" ? "charted" : "assumed");
  const where = w.fromHeading ? " (" + (w.kind === "swinging" ? "mooring" : "anchor") + " ahead of her bow, cable within "
                                + w.leadDeg + "° of her heading)"
                              : " round her antenna (no heading: she may lie any way)";
  if (w.kind === "swinging") {
    return "moored and still, not alongside a charted berth: she may swing round a mooring - swing circle " + m(w.watchM)
         + ", kept to " + m(w.koM) + where + "; mooring line " + AIS_MOORING_LINE_M + " m + riser "
         + (w.rodeM - AIS_MOORING_LINE_M).toFixed(1) + " m (" + AIS_RISER_PER_DEPTH.toFixed(3) + " x " + d + ")";
  }
  return "at anchor: watch circle " + m(w.watchM) + " round her anchor, kept to " + m(w.koM) + where
       + "; cable " + m(w.rodeM) + " (" + AIS_RODE_PER_DEPTH + " x " + d + " + " + AIS_RODE_FIXED_M + ")";
}

// ── WHAT THE CHART SAYS ABOUT A VESSEL NOT UNDER WAY (for aisNavRule and aisWatchCircle) ─────────────────────────────
// The page's ENC features (`nogo.features`: GeoJSON geometry in lon/lat, role-tagged) are read for two things, and both
// are written on the vessel's record by the page (aisWithChart) when the contacts are polled and when a passage's read is
// taken, so the guard's model and a passage laid in the route worker - which is not sent the features - read the same:
//   * THE DEPTH UNDER HER: the depth area or dredged area her position lies in, its DEEPER bound (DRVAL2, else DRVAL1) -
//     more water means more cable and a wider circle, so the deeper bound errs wide;
//   * HOW FAR HER HULL LIES FROM A CHARTED BERTH OR SHORE (moored only): whether she is alongside.
// (chartDepthAt, featBB and inPolygonLL live in chart_depth.js now, 2026-12-03; chartDepthAt is exported from here as before)
export { chartDepthAt };

/** The roles a vessel lies alongside: land, the shoreline, and the structures charted as areas or lines. */
const BERTH_ROLES = new Set(["land", "shore_line", "dock", "dock_line"]);
/** Charted POINTS a vessel can lie alongside or make fast to. */
const BERTH_POINT_CLS = new Set(["Pile_point", "Shoreline_Construction_point"]);
/** A mooring facility point is a berth for these CATMOR values: dolphin, deviation dolphin, bollard, tie-up wall, post or
 *  pile. Not 6 (chain, wire or cable) and never 7, a mooring buoy - which she would swing round, not lie alongside.
 *  ⚠ AS A CODE OR AS TEXT (2026-11-01): ENCDirect publishes some enumerated attributes as their codes (CATLAM) and some as
 *  their words (CATSLC "pier"), and CATMOR was not kept at all until today (asv_console.py ENC_KEEP_PROPS) - so every
 *  dolphin read as no berth. Both forms are read; a tile read before carries none until it is read again. */
const MORFAC_FIXED = new Set([1, 2, 3, 4, 5]);
const MORFAC_FIXED_TEXT = /dolphin|bollard|tie-up wall|post|pile/i;
const MORFAC_FLOAT_TEXT = /buoy|chain|wire|cable/i;
function isBerth(f) {
  if (!f || !f.geometry) return false;
  if (BERTH_ROLES.has(f.role)) return true;
  if (f.role !== "hazard_point") return false;
  if (BERTH_POINT_CLS.has(f.cls)) return true;
  if (f.cls === "Mooring_Warping_Facility_point") {
    const c = f.props && f.props.CATMOR;
    if (c == null) return false;
    return String(c).split(/[,;]+/).some((x) => {
      const t = x.trim();
      if (/^\d+$/.test(t)) return MORFAC_FIXED.has(+t);
      return MORFAC_FIXED_TEXT.test(t) && !MORFAC_FLOAT_TEXT.test(t);
    });
  }
  return false;
}
function segPtM(p, a, b) {
  const dx = b.e - a.e, dy = b.n - a.n, L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / L2)) : 0;
  return Math.hypot(p.e - (a.e + dx * t), p.n - (a.n + dy * t));
}
function segsCross(a, b, c, d) {
  const o = (p, q, r) => (q.e - p.e) * (r.n - p.n) - (q.n - p.n) * (r.e - p.e);
  const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}
function segSegM(a, b, c, d) {
  if (segsCross(a, b, c, d)) return 0;
  return Math.min(segPtM(a, c, d), segPtM(b, c, d), segPtM(c, a, b), segPtM(d, a, b));
}
/** The bearing of segment a-b, degrees 0-180 (a line has no direction). */
function segDeg(a, b) {
  const d = Math.atan2(b.e - a.e, b.n - a.n) / D2R;
  return ((d % 180) + 180) % 180;
}
/**
 * HOW FAR HER HULL LIES FROM A CHARTED BERTH OR SHORE: {m, deg} - meters (0 where they touch or overlap) and the bearing
 * (0-180 deg) of the berth's edge nearest her, null for a charted point (a dolphin or a pile has no face) - or null where
 * nothing charted lies within `capM` (default AIS_ALONGSIDE_M) of her. Her hull is the box she broadcasts (aisBox) along
 * her heading about her antenna. ⚠ WITH NO HEADING (2026-11-01), the disc of her larger SIDE offset (max(C, D)) about her
 * antenna, not the disc of every orientation (aisDiscM): a vessel alongside lies parallel to the face, so her antenna is
 * within her side offset of it - and the disc of every orientation read a 217 m ship stopped 120 m off a pier as
 * alongside.
 */
const BERTH_CACHE = new WeakMap();   // feats -> Map(key -> answer): the berth is asked at every poll, of every contact
export function chartBerth(feats, v, capM = AIS_ALONGSIDE_M) {
  if (!feats || !feats.length || !v || v.lat == null || v.lon == null) return null;
  const lat0 = +v.lat, lon0 = +v.lon;
  if (!Number.isFinite(lat0) || !Number.isFinite(lon0)) return null;
  const box = aisBox(v), c = { e: 0, n: 0 };
  const h = v.heading, hdg = (h != null && Number.isFinite(+h) && +h >= 0 && +h < 360) ? +h : null;
  const key = [lat0.toFixed(6), lon0.toFixed(6), hdg, box.toBowM, box.toSternM, box.toPortM, box.toStbdM, capM].join("|");
  let memo = BERTH_CACHE.get(feats);
  if (!memo) { memo = new Map(); BERTH_CACHE.set(feats, memo); }
  if (memo.has(key)) return memo.get(key);
  if (memo.size > 5000) memo.clear();
  const fr = planeFrame({ lat: lat0, lon: lon0 });
  const hull = hdg == null ? discRingEN(c, Math.max(box.toPortM, box.toStbdM), 16) : hullRingEN(c, hdg, box);
  const reach = Math.max(...hull.map((p) => Math.hypot(p.e, p.n))) + capM + 1;
  const dLat = reach / 111320, dLon = reach / (111320 * Math.max(0.05, Math.cos(lat0 * D2R)));
  const W = lon0 - dLon, E = lon0 + dLon, S = lat0 - dLat, N = lat0 + dLat;
  const hb = bbOf(hull);
  const nearHull = (p) => !(p.e < hb.x0 - capM || p.e > hb.x1 + capM || p.n < hb.y0 - capM || p.n > hb.y1 + capM);
  const toEN = (q) => fr.toEN({ lon: q[0], lat: q[1] });
  let best = Infinity, deg = null;
  const take = (m, d) => { if (m < best) { best = m; deg = d; } };
  const path = (pts, closed) => {
    for (let i = 1; i < pts.length + (closed ? 1 : 0); i++) {
      const q0 = pts[i - 1], q1 = pts[i % pts.length];
      if ((q0[0] < W && q1[0] < W) || (q0[0] > E && q1[0] > E) || (q0[1] < S && q1[1] < S) || (q0[1] > N && q1[1] > N)) continue;
      const a = toEN(q0), b = toEN(q1);
      if (Math.hypot(b.e - a.e, b.n - a.n) < 0.5) continue;           // a sliver edge has no face to lie along
      for (let k = 0; k < hull.length; k++) take(segSegM(a, b, hull[k], hull[(k + 1) % hull.length]), segDeg(a, b));
    }
  };
  // a polygon her antenna stands in: 0, and the bearing of its edge nearest her antenna
  const inside = (poly) => {
    let m = Infinity, d = null;
    for (const ring of poly) for (let i = 1; i <= ring.length; i++) {
      const a = toEN(ring[i - 1]), b = toEN(ring[i % ring.length]);
      if (Math.hypot(b.e - a.e, b.n - a.n) < 0.5) continue;
      const x = segPtM(c, a, b);
      if (x < m) { m = x; d = segDeg(a, b); }
    }
    best = 0; deg = d;
  };
  for (const f of feats) {
    if (!isBerth(f)) continue;
    const bb = featBB(f);
    if (!bb || bb.E < W || bb.W > E || bb.N < S || bb.S > N) continue;
    const g = f.geometry, t = g.type, cs = g.coordinates;
    if (t === "Point" || t === "MultiPoint") {
      for (const q of (t === "Point" ? [cs] : cs)) {
        const p = toEN(q);
        if (!nearHull(p)) continue;
        if (inRingEN(p, hull)) { take(0, null); continue; }
        for (let k = 0; k < hull.length; k++) take(segPtM(p, hull[k], hull[(k + 1) % hull.length]), null);
      }
    } else if (t === "LineString" || t === "MultiLineString") {
      for (const line of (t === "LineString" ? [cs] : cs)) path(line, false);
    } else if (t === "Polygon" || t === "MultiPolygon") {
      for (const poly of (t === "Polygon" ? [cs] : cs)) {
        if (inPolygonLL(poly, lon0, lat0)) { inside(poly); break; }   // her antenna on charted land or a pier: alongside
        for (const ring of poly) path(ring, true);
      }
    }
    if (best === 0 && deg != null) break;
  }
  const out = best <= capM ? { m: Math.round(best * 10) / 10, deg: deg == null ? null : Math.round(deg * 10) / 10 } : null;
  memo.set(key, out);
  return out;
}
/** chartBerth's meters alone, or null. */
export function chartBerthM(feats, v, capM = AIS_ALONGSIDE_M) {
  const r = chartBerth(feats, v, capM);
  return r ? r.m : null;
}

/**
 * The contacts with what the chart says written on each one not under way - a new array; the records are copied, not
 * changed:
 *   `chart_depth_m` on each at anchor (1) or moored (5): the charted deeper bound at her position plus the water's rise
 *       above chart datum (`waterOffsetM`, counted only when positive - a falling tide does not shorten the cable she put
 *       out); left off where the chart does not cover her (aisWatchCircle then assumes AIS_WATCH_DEPTH_ASSUMED_M);
 *   `berth_m` and `berth_deg` (chartBerth) on each moored (5), and since 2026-11-01 on each whose status declares nothing
 *       (AIS_NAV_INFER) reporting under AIS_MOORED_STILL_KN - left off where no charted berth or shore lies within
 *       AIS_ALONGSIDE_M of her hull, or no chart is read there (aisNavRule then reads a 5 as "swinging", and anyone else
 *       as not alongside).
 * A stale value the chart no longer gives is dropped. Every other contact is returned as it was.
 */
export function aisWithChart(vessels, feats, waterOffsetM = 0) {
  if (!Array.isArray(vessels)) return vessels;
  const rise = Math.max(0, +waterOffsetM || 0);
  return vessels.map((v) => {
    if (!v || v.lat == null || v.lon == null) return v;
    const nav = navOf(v);
    const sog = v.sog != null && Number.isFinite(+v.sog) ? +v.sog : null;
    const berthAsked = nav === AIS_NAV_MOORED || (AIS_NAV_INFER.has(nav) && sog != null && sog < AIS_MOORED_STILL_KN);
    const depthAsked = nav === AIS_NAV_ANCHORED || nav === AIS_NAV_MOORED;
    if (!berthAsked && !depthAsked) return v;
    const { chart_depth_m, berth_m, berth_deg, ...rest } = v;
    const out = { ...rest };
    if (depthAsked) {
      const d = chartDepthAt(feats, +v.lat, +v.lon);
      if (d) out.chart_depth_m = Math.round((d.deepM + rise) * 10) / 10;
    }
    if (berthAsked) {
      const b = chartBerth(feats, v);
      if (b) { out.berth_m = b.m; if (b.deg != null) out.berth_deg = b.deg; }
    }
    return out;
  });
}

/**
 * ONE contact as a keep-out polygon in `frame`, or null when she is not modeled (no position,
 * or beyond `rangeM` of `own` both now and at the end of her sweep).
 *
 * opts: now (ms), polledAt (ms the contacts were fetched), own ({e,n} the boat), rangeM,
 *       sweepS (default: the guard's HORIZON_S; 0 disables the sweep).
 *
 * Returns {ring, bb, kind, mmsi, name, moving, sweepS, at, hull, box}: `ring`/`bb`/`kind` are
 * what the keep-out model reads; `hull` is the un-swept box and `at` the dead-reckoned
 * antenna, for the chart.
 */
export function aisKeepout(v, frame, opts = {}) {
  if (!v || !frame || v.lat == null || v.lon == null) return null;
  const lat = +v.lat, lon = +v.lon;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  // THE ONE RULE (aisMotion, 2026-09-30): whether she is under way, and which way her bow points. The AIS layer draws
  // her hull by the same answer, so the outline here and the ship drawn inside it always point the same way.
  const mo = aisMotion(v, opts);
  const { sog, ageS, navStopped, vel, moving } = mo;
  // along a berth (aisMotion "berth": no heading reported, stopped alongside) she may lie either way round - the box of
  // her larger offsets holds her both ways; `navRules: false` is the model before 2026-11-01, which had no berth
  const byBerth = mo.from === "berth" && opts.navRules !== false;
  const hdg = (mo.from === "berth" && !byBerth) ? null : mo.hdg;
  const c = frame.toEN({ lat, lon });
  // Dead reckoning, capped: past AIS_DR_MAX_S the box stays where the last honest position put it (aisMotion's drS).
  const dr = mo.drS;
  const c0 = { e: c.e + (moving ? vel.e * dr : 0), n: c.n + (moving ? vel.n * dr : 0) };
  const sweepS = moving ? Math.max(0, opts.sweepS == null ? HORIZON_S : +opts.sweepS) : 0;
  const c1 = sweepS > 0 ? { e: c0.e + vel.e * sweepS, n: c0.n + vel.n * sweepS } : null;
  if (opts.own) {
    const range = opts.rangeM == null ? AIS_KO_RANGE_M : +opts.rangeM;
    const d0 = Math.hypot(c0.e - opts.own.e, c0.n - opts.own.n);
    const d1 = c1 ? Math.hypot(c1.e - opts.own.e, c1.n - opts.own.n) : d0;
    if (Math.min(d0, d1) > range) return null;
  }
  const box = aisBox(v);
  const fore = Math.max(box.toBowM, box.toSternM), side = Math.max(box.toPortM, box.toStbdM);
  const shapeBox = byBerth ? { ...box, toBowM: fore, toSternM: fore, toPortM: side, toStbdM: side } : box;
  const shape = (at) => hdg == null
    ? discRingEN(at, aisDiscM(box))
    : hullRingEN(at, hdg, shapeBox);
  const hull = shape(c0);
  const bare = c1 ? convexHull(hull.concat(shape(c1))) : hull;
  // HER CLEAR WATER: set by her navigational status where it says moored and still, or at anchor (aisNavRule, Andy
  // 2026-11-01), else half her length (AIS_MARGIN_FRAC) - and in every case waived for a boat already in it
  const rule = opts.navRules === false ? null : aisNavRule(v, { sog, navStopped, moving });
  let margin = 0, grown = bare, watch = null;
  if (rule === "moored") {
    margin = AIS_MOORED_CLEAR_M;
    grown = growRingEN(bare, margin);
  } else if (aisCircleRule(rule)) {
    watch = aisWatchCircle(v, c0, hdg, box, { ...opts, rule });
    grown = convexHull(discOutEN(watch.center, watch.koM, 64).concat(bare));
  } else {
    margin = aisMarginM(box, opts.marginFrac == null ? AIS_MARGIN_FRAC : opts.marginFrac);   // the page never sets it
    grown = margin > 0 ? growRingEN(bare, margin) : bare;
  }
  // THE BOAT ALREADY IN IT (the guard's model only, AIS_MARGIN_FRAC): her bare hull. ⚠ WITH A STATUS RULE, ONE STEP AT A
  // TIME: a boat inside a ship's watch circle - surveying an anchorage, or a ship anchoring near her - is kept to the
  // half-length clear water while she is outside THAT (ruleWaived), so the circle's waiver never brings her closer than
  // the 2026-10-17 rule did; her bare hull only when she is inside both.
  let ring = grown, waived = false, ruleWaived = false;
  if (opts.own && grown !== bare && inRingEN(opts.own, grown)) {
    ring = bare; waived = true;
    if (rule) {
      ruleWaived = true;
      const half = aisMarginM(box, opts.marginFrac == null ? AIS_MARGIN_FRAC : opts.marginFrac);
      const halfRing = half > 0 ? growRingEN(bare, half) : bare;
      if (halfRing !== bare && !inRingEN(opts.own, halfRing)) { ring = halfRing; margin = half; waived = false; }
    }
  }
  const size = Math.round(box.lengthM) + " x " + Math.round(box.beamM) + " m" + (box.assumed ? " assumed" : "");
  const name = (v.name != null && String(v.name).trim()) ? String(v.name).trim() : null;
  const ruleInferred = aisRuleInferred(v, rule);
  const kind = "AIS: " + (name || ("MMSI " + v.mmsi)) + " (" + size
    + (moving ? ", " + sog.toFixed(1) + " kn" : navStopped ? ", " + aisNavWord(+v.nav) : ruleInferred ? ", alongside" : "") + ")";
  // `ruleRing`: her keep-out under her status, never waived (aisAvoidKeepout); `ruleWaived`: the boat is inside it, and
  // `ring` is the half-length clear water or her bare hull instead; `marginM`: the margin round her hull in `ring` (0
  // for the watch circle, which is not a margin round her hull, and for her bare hull)
  // `ageS` / `placed`: her fix's age and whether she can be placed now (aisMotion) - read by the guard bar, the chart and
  // the record from the keep-out the guard holds, so none of them asks again
  return { ring, bb: bbOf(ring), kind, mmsi: v.mmsi, name, moving, sweepS: c1 ? sweepS : 0,
           at: c0, end: c1, hull, bare, box, hdg, marginM: waived ? 0 : margin, marginWaived: waived,
           rule, watch, ruleRing: rule ? grown : null, ruleWaived, ruleInferred, nav: navOf(v), byBerth,
           ageS, placed: mo.placed };
}
/** A convex ring grown by `m` on every side (it CONTAINS every point within m of the ring): discs about its vertices. */
export function growRingEN(ring, m) {
  const pts = [];
  for (const v of ring) for (const p of discOutEN(v, m, 32)) pts.push(p);   // 32 sides: at most 0.5% outside the circle
  return convexHull(pts);
}
/** Is `p` inside the ring (even-odd)? */
export function inRingEN(p, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.n > p.n) !== (b.n > p.n) && p.e < (b.e - a.e) * (p.n - a.n) / (b.n - a.n) + a.e) c = !c;
  }
  return c;
}

/**
 * THE ESCAPE'S KEEP-OUT for a contact (Andy, 2026-09-27: "an avoidance maneuver of a radius equal to the
 * length or the estimated length of the vessel"): her keep-out grown by her own length on every side - the
 * ring the ESCAPE from her keeps outside of, because an escape is the one maneuver whose whole job is to get
 * well clear. The guard's own model (aisKeepout) stays the bare hull, so the ladder still measures to her
 * side. `q.box.lengthM` is the length she broadcasts, or the assumed 20 m.
 * ⚠ THE WAY ROUND HAS ITS OWN, TIGHTER RING since 2026-09-28 (aisRoundKeepout, below): with this one plus the
 * router's standoff outside it, the way round KLEOS passed 48-63 m off a 20 m vessel.
 */
export function aisAvoidKeepout(q) {
  if (!q || !q.ring || !q.box) return q;
  // MOORED AND STILL (aisNavRule, Andy 2026-11-01: "change avoidance distance to 20m"): the escape keeps her 20 m too -
  // her hull grown by AIS_MOORED_CLEAR_M, the guard's own ring, whether or not the boat is already in it
  if (q.rule === "moored" && q.ruleRing) {
    return { ...q, ring: q.ruleRing, bb: bbOf(q.ruleRing), avoidM: AIS_MOORED_CLEAR_M,
             kind: q.kind + ", " + AIS_MOORED_CLEAR_M + " m round her" };
  }
  const L = Math.max(0, +q.box.lengthM || AIS_DEFAULT_LENGTH_M);
  const pts = [];
  // from her (swept) hull, as his rule says: a ship-length contains her clear water (AIS_MARGIN_FRAC < 1)
  for (const v of (q.bare || q.ring)) for (const p of discRingEN(v, L, 16)) pts.push(p);
  // AT ANCHOR, WITH THE BOAT OUTSIDE HER WATCH CIRCLE: the escape's ring must hold the guard's, or an escape could be
  // steered into the circle it is escaping. With the boat INSIDE it (ruleWaived: the guard's ring is the half-length one
  // or her hull), the escape's job is her hull, as before: a 400 m circle cannot be left within the escape's horizon from
  // beside her.
  const withWatch = aisCircleRule(q.rule) && q.ruleRing && !q.ruleWaived;
  if (withWatch) for (const p of q.ruleRing) pts.push(p);
  const ring = convexHull(pts);
  return { ...q, ring, bb: bbOf(ring), avoidM: L,
           kind: q.kind + ", " + Math.round(L) + " m round her"
                 + (withWatch ? " and her " + (q.rule === "swinging" ? "swing" : "watch") + " circle" : "") };
}
export function aisAvoidKeepouts(polys) { return (polys || []).map(aisAvoidKeepout); }

/** A disc as a polygon that CONTAINS the circle: vertices on radius r / cos(pi/n), so no edge cuts inside r. */
function discOutEN(c, r, n) { return discRingEN(c, r / Math.cos(Math.PI / n), n); }
function centroidEN(ring) {
  let e = 0, n = 0;
  for (const p of ring) { e += p.e; n += p.n; }
  return { e: e / ring.length, n: n / ring.length };
}

/**
 * THE WAY ROUND'S KEEP-OUT for the contact the survey is routed round (Andy, 2026-09-28: "Too much distance
 * from the AIS target and a long failure to regain the survey line. Make the avoidance maneuver tighter and
 * recover the survey line sooner."). His 09-27 rule is kept and read as he said it - "an avoidance maneuver of
 * a RADIUS equal to the length" - a radius ABOUT HER. The first reading grew her hull by her length on every
 * side and the router then kept its standoff outside THAT, so the two margins were SUMMED: at New Castle, in a
 * 1.75 kn set (standoff 19.5 m), the way round passed KLEOS, 20 m long, 48-63 m off her center.
 *
 * The ring returned is what the ROUTER keeps `stdM` (its standoff) outside of, so it is built to put the route
 * where the larger of the two rules puts it, and no wider:
 *   * ONE SHIP-LENGTH FROM HER CENTER - a disc of radius L - stdM about her hull's center (and about where that
 *     center will be at the end of her sweep, if she is under way), which the router's standoff tops up to L;
 *   * THE STANDOFF PLUS THE BUFFER FROM HER HULL - her (swept) hull grown by the operator's buffer: the guard's
 *     own ladder measures to her hull, a way round that passes inside its standoff is a way round the guard
 *     stops, and the buffer is the margin for the boat's own cross-track error on the way past.
 * The union's convex hull. In calm water (standoff = the buffer) the disc dominates and the route passes one
 * ship-length from her center; in a set the standoff outgrows her length and the hull dominates.
 * Returned with `roundM` (her length) and `stdM`, and her kind naming the ring.
 */
export function aisRoundKeepout(q, stdM, bufM) {
  if (!q || !q.ring || !q.hull || !q.box) return q;
  const L = Math.max(0, +q.box.lengthM || AIS_DEFAULT_LENGTH_M);
  const std = Math.max(0, +stdM || 0), buf = Math.max(0, +bufM || 0);
  const pts = [];
  for (const v of q.ring) {
    if (buf > 0) for (const p of discOutEN(v, buf, 16)) pts.push(p);
    else pts.push(v);
  }
  // HER STATUS SETS THE DISTANCE (aisNavRule, Andy 2026-11-01): moored and still, her 20 m; at anchor, her watch circle -
  // the ring itself, with the buffer and the router's standoff outside it as round a pier, and no ship-length disc. At
  // anchor with the boat already inside her circle (ruleWaived: the ring is the half-length one or her hull), the
  // ship-length disc stands, as before. Moored, never: his 20 m is the distance, in a harbor most of all.
  const byStatus = q.rule === "moored" || (aisCircleRule(q.rule) && !q.ruleWaived);
  if (byStatus) {
    const ring = convexHull(pts);
    const roundM = q.rule === "moored" ? AIS_MOORED_CLEAR_M : (q.watch ? q.watch.koM : L);
    return { ...q, ring, bb: bbOf(ring), roundM, stdM: std,
             kind: q.kind + (q.rule === "moored" ? ", " + AIS_MOORED_CLEAR_M + " m round her"
                             : ", round her " + (q.rule === "swinging" ? "swing" : "watch") + " circle") };
  }
  const r = L - std;
  if (r > 0) {
    const hc = centroidEN(q.hull);
    for (const p of discOutEN(hc, r, 32)) pts.push(p);
    if (q.end && q.at) {
      const he = { e: hc.e + (q.end.e - q.at.e), n: hc.n + (q.end.n - q.at.n) };
      for (const p of discOutEN(he, r, 32)) pts.push(p);
    }
  }
  const ring = convexHull(pts);
  return { ...q, ring, bb: bbOf(ring), roundM: L, stdM: std,
           kind: q.kind + ", " + Math.round(L) + " m round her" };
}

/**
 * THE AIS KEEP-OUT MODEL for one frame: the contacts near the boat as polygons, or none with a
 * reason. `stale` is the answer the guard must not mistake for "no contacts": a poll older than
 * AIS_KO_STALE_S (or no poll yet) is a feed that has stopped answering, and the caller says so.
 *
 * opts as for aisKeepout, plus staleS (default AIS_KO_STALE_S).
 *
 * `unplaced` (2026-12-13, the plan of 2026-12-12, step 6): the MODELED contacts under way that cannot be placed now
 * (aisMotion's `placed`) - [{mmsi, name, ageS, sog}] - and the note says how many after its count. Their keep-outs are
 * unchanged (her last fix carried a minute, swept on): this says it, it does not move the box. Only the contacts the
 * model holds are counted - one whose last fix carried a minute lies beyond AIS_KO_RANGE_M is in no model to count.
 */
export function aisKeepouts(vessels, frame, opts = {}) {
  const now = +opts.now || 0;
  if (!frame) return { polys: [], stale: false, note: "no chart frame", unplaced: [] };
  const polledAt = +opts.polledAt || 0;
  if (!(polledAt > 0)) return { polys: [], stale: true, note: "no AIS poll has answered yet", unplaced: [] };
  const ageS = Math.max(0, (now - polledAt) / 1000);
  const staleS = opts.staleS == null ? AIS_KO_STALE_S : +opts.staleS;
  if (ageS > staleS) {
    return { polys: [], stale: true, unplaced: [],
             note: "the last AIS poll that answered is " + Math.round(ageS) + " s old" };
  }
  const polys = [], unplaced = [];
  for (const v of (vessels || [])) {
    const q = aisKeepout(v, frame, opts);
    if (!q) continue;
    polys.push(q);
    if (q.placed === false) unplaced.push({ mmsi: q.mmsi, name: q.name, ageS: q.ageS, sog: +v.sog });
  }
  return { polys, stale: false, unplaced,
           note: polys.length + " AIS contact" + (polys.length === 1 ? "" : "s") + " modeled"
                 + (unplaced.length ? ", " + unplaced.length + " under way not placed (fix over " + AIS_DR_MAX_S + " s old)" : "") };
}

/**
 * THE VESSELS NOT UNDER WAY, FOR A PASSAGE (Andy, 2026-10-07: "build ... Solution 2" - stopped or moored AIS contacts
 * as fixed obstacles in the route planner, re-read at every plan). His RTH outbound past the Newington pier passed
 * NORD LOGOS, 132 m and stopped alongside, 79 m off her AIS fix at 10.3 kn - roughly 20-30 m off her stern if the fix
 * is amidships - and neither the route nor the guard said a word: the route did not know she was there, and the guard
 * answers only a projected ENTRY into her hull.
 *
 * Each contact aisMotion (the one rule) calls not under way, as the guard models her (aisKeepout, unswept: her hull
 * along her heading, or the disc of every orientation where she reports none) - wherever she lies in `bbox`, not only
 * within AIS_KO_RANGE_M of the boat, because a passage reaches the whole chart it was read over. The router keeps its
 * standoff outside her as outside a pier; nothing is added here. A contact UNDER WAY is not in it, ever: she will not
 * be where the plan saw her, and the guard answers her on the water.
 *
 * Returns {polys, stale, note}: `stale` as aisKeepouts says it - an empty model with its reason, never a quiet sea.
 * opts: now (ms), polledAt (ms the contacts were read), staleS (default AIS_KO_STALE_S), bbox ({W,S,E,N} degrees),
 * own ({e, n} in `frame`: the boat, for a model of the water she is in now - see below).
 */
// A SHIP JUST OUTSIDE THE CHART BOX REACHES INTO IT (the 2026-10-18 review): her hull and her clear water run her length and a
// half from her antenna (233 m for a 200 m ship), so a filter on the antenna alone laid a passage through a ship anchored 40 m
// past the box's edge, bow in. Contacts are taken within this pad of the box, then kept by their keep-out's own reach into it.
// ⚠ WIDER SINCE THE WATCH CIRCLE (2026-11-01): a ship at anchor keeps out her cable, her length and the circle round them -
// 0.005 deg (about 400-550 m) is less than that for a 200 m ship in 30 m of water (about 800 m from her antenna). 0.015 deg
// is about 1.1-1.7 km at these latitudes; `reachesBox` still keeps only the keep-outs that reach the box.
const AIS_BOX_PAD_DEG = 0.015;
function reachesBox(q, b, frame) {
  if (!q || !q.bb) return true;
  const sw = frame.toEN({ lat: b.S, lon: b.W }), ne = frame.toEN({ lat: b.N, lon: b.E });
  return !(q.bb.x1 < sw.e || q.bb.x0 > ne.e || q.bb.y1 < sw.n || q.bb.y0 > ne.n);
}
export function aisMooredKeepouts(vessels, frame, opts = {}) {
  const now = +opts.now || 0;
  if (!frame) return { polys: [], stale: false, note: "no chart frame" };
  const polledAt = +opts.polledAt || 0;
  if (!(polledAt > 0)) return { polys: [], stale: true, note: "no AIS read for this plan" };
  const ageS = Math.max(0, (now - polledAt) / 1000);
  const staleS = opts.staleS == null ? AIS_KO_STALE_S : +opts.staleS;
  if (ageS > staleS) return { polys: [], stale: true, note: "the AIS read is " + Math.round(ageS) + " s old" };
  const b = opts.bbox;
  const polys = [];
  for (const v of (vessels || [])) {
    if (!v || v.lat == null || v.lon == null) continue;
    if (b && !(+v.lat >= b.S - AIS_BOX_PAD_DEG && +v.lat <= b.N + AIS_BOX_PAD_DEG
               && +v.lon >= b.W - AIS_BOX_PAD_DEG && +v.lon <= b.E + AIS_BOX_PAD_DEG)) continue;
    const m = aisMotion(v, { now, polledAt });
    if (m.moving) continue;
    // with her clear water (AIS_MARGIN_FRAC): a plan that starts inside it is laid out of it the short way - unless
    // `own` is handed, the boat's position for a way in that starts where she IS (the page's wayInKo): a vessel whose
    // clear water she is already inside is then kept to what the guard keeps her to (aisKeepout's waiver), not routed
    // out of first. A passage or a punch, planned from elsewhere, hands none. (2026-12-11, tests/ais_keepout.js M15)
    const q = aisKeepout(v, frame, { now, polledAt, sweepS: 0, own: opts.own || null });
    if (!q) continue;
    if (b && !reachesBox(q, b, frame)) continue;           // her antenna beside the box, her keep-out not in it: not the model's
    // aisKeepout names moored / at anchor / aground where she says so; a stopped ship that says nothing is "stopped"
    polys.push({ ...q, moored: true, kind: m.navStopped ? q.kind : q.kind.replace(/\)$/, ", stopped)") });
  }
  return { polys, stale: false, note: polys.length + " vessel" + (polys.length === 1 ? "" : "s") + " not under way" };
}
