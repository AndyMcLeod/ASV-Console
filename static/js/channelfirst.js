/**
 * CHANNEL FIRST (Andy, 2026-12-02). Of a Go-To into Portland Harbor: "the GOTO course coming into Portland Harbor is not
 * traveling the channel as it should. ... Lets remove the specific phrasing of the 'Rule 9 Stay Right' and just try to
 * identify channels marked on charts and natural channels wherein the ASV should stay to the right based on its direction
 * of travel."
 *
 * WHAT WAS WRONG. Every lane in routing.js answers WHERE IN A CHANNEL she rides, and each one starts from the search's own
 * route: the chart's lane rides a sample that lies in a charted channel, or within LANE_CAPTURE_STANDOFF_M (60 m) beside
 * one she is in somewhere. The search knows no channel at all - it takes the shortest clear way - so a route that runs
 * BESIDE a channel stays beside it. Replayed on his chart: from Portland Head the search's route ran 160 to 320 m west of
 * the charted fairway for 1.5 km, outside it on its port side, and cut inside the bend into the Fore River; the pair lane
 * brought her to the starboard side of the buoyed approach (11/12, 13/14) and handed her back to that route, across the
 * fairway's south end and out through its west side; green 17, on the fairway's edge, was passed 204 m on her wrong
 * hand. Nothing was broken in any lane: none of them is asked WHETHER she travels the channel.
 *
 * WHAT THIS DOES. On a passage leg, before the lanes: her route is measured against the charted channels (routing.js
 * chartOwnership, the chart's lane's own cross-sections - a fairway before a dredged area beside it, open water between
 * her and it, the charted water running along her course) out to REACH_M beside her, not the lane's 60 m. A stretch
 * where a channel runs BESIDE her and ALONG her way - she is outside it, the lane does not ride her there, and it holds
 * its distance (PARALLEL) for MIN_BESIDE_M or more - is followed either way for as long as the channel stays beside her
 * (through a junction or an opening the cross-sections cannot read, CARRY_M; not once she is in it, and not where she
 * is leaving it), and that whole stretch is moved into the channel's middle: eased in and out no steeper than one across
 * for SLANT along, every leg of it clear at the clearance the route was found at. The lanes then run on that route as on
 * any other: the chart's lane rides it three quarters of the way across, on her starboard hand for the way she is going.
 *
 * WHEN IT IS TAKEN. A channel is taken where it is on her way. A meter outside charted water is priced OUT_COST times a
 * meter inside it, and the moved stretch - its way in and its way out included - must cost at least GAIN_MIN less than
 * the stretch it replaces, at no more than deep water first's own detour (DETOUR, DETOUR_MIN_M: an absurd detour is
 * refused, not a long one). So a route crossing a channel, one leaving it for a destination off to one side, and one
 * that only brushes past its end are left exactly as they were (his 2026-09-01 call at Erie stands: "stay right and then
 * aim right at the beginning of the survey").
 *
 * JUDGED ON THE ROUTE THAT SHIPS (channelFault, below; passage.js channelFirstPass). What is laid here is a path for the
 * stages after it - deep water first, the lanes, the standoff's re-gate - and what they make of it is what she sails. So
 * a leg with a stretch taken is planned BOTH ways, and the moved one ships only where the route it comes to is IN A
 * CHARTED CHANNEL FOR MORE OF ITS LENGTH than the route her own path comes to (SHIP_GAIN_M, measured on the two routes
 * and never on the path laid here) and is no worse than it:
 *   - A BUOY OUTRANKS IT, as it outranks deep water first and open water first: no mark of its own count on its wrong
 *     hand, or inside its berth, that her own route has right - mark by mark, never by the count. (Its OWN count: a
 *     mark abeam of charted water she is brought into is the chart's - "in a charted channel (the chart's lane
 *     governs)" - as it is for any route in a charted channel: the chart before the buoys.)
 *   - NO DANGER PASSED CLOSER: nothing - buoys aside - nearer than the lanes' own floor that her own route passes
 *     wider THERE (the reach lane's rule for itself, routing.js channelLaneRoute `grazed`, asked of the part of the
 *     danger she is passing and not of the whole of a shoreline both routes pass somewhere);
 *   - NO SHARP TURN OF ITS OWN: no turn over the lanes' limit where her own route has none (routing.js newLaneTurnAt,
 *     the reach lane's rule for itself);
 *   - NO SHALLOWER OUTSIDE THE CHANNEL: no more of it in margin water outside every charted channel than her own
 *     route has, SHALLOW_M aside (deep water first's own measure of the route that ships, passage.js marginRuns);
 *   - AND NOT BEYOND THE WATER THE CHART WAS READ OVER where her own route is within it (passage.js beyondChart: the
 *     whole plan would be refused for it).
 * A leg with more than one stretch taken gives up only the stretch nearest the fault and is planned again without it
 * (RETRIES times at most; then her own route ships).
 * (Asked of the laid path alone, the marks and the dangers were missed: a Go-To at Salem from beside the channel's red
 * side was brought into it across the line of red 20 - counted on its wrong hand on the route that shipped and by no
 * check here - past an awash rock 18 m off that her own route passed 29 m off. The sweep, 2026-12-02. And asked of the
 * laid path alone, WHAT IT GAINED was never asked at all (the review, 2026-12-03). Measured after it over the sweep's 31
 * Go-Tos with a stretch taken, 7 shipped a route no more in a charted channel than her own - 2 of them the same route,
 * 5 with less of it in one - and 8 a turn of 46 to 60 degrees that her own route does not make.)
 *
 * WHAT A CHANNEL IS HERE: the chart's own - a Fairway or a Dredged Area (`ko.chans`, charted), a recommended track's
 * corridor (`ko.trackChans`), a two-way route or a two-way deep-water route (`ko.routes`, keepouts.js routeAreas) - no
 * wider across her track than MAX_WIDTH_M (a harbor's whole charted basin, a safety fairway kilometers wide, a whale
 * route 3 km wide, has no middle to bring her to: in a route that wide she keeps to its starboard half where she is in
 * one, routing.js chartOwnership). THE TRACKS AND THE ROUTES ARE HIS CALLS (2026-12-04, of "In the ENC there is other
 * types of channels that the ASV is not recognizing. Approaches to harbors have Fairways, Recommended Tracks, Navigation
 * Lines, Two-Way Route, etc."): she is brought onto a recommended track, and into a two-way route, as into a fairway -
 * the same reach, the same checks on the route that ships. NOT a traffic lane or any one-way route: it is used with its
 * flow and never against it (keepouts.js routeFlow), and a lane beside her may run the other way (`cfRings`). A
 * buoyed channel the chart draws no polygon for is the pair lane's and the marks stage's, which reach for it themselves
 * (a pair's half-width and 60 m; a single mark 500 m); a natural channel - a river, a passage between two banks - holds her
 * route between its banks already, and the reach lane keeps her right in it (routing.js buoyedReachLane).
 */
import { blocked, clearanceM, flowLegClear, legClearEN } from './keepouts.js';
import { inBB, pinp } from './geometry.js';
import { CHART_OPENING_FRAC, CHART_OPENING_M, chartOwnership, legPath, newLaneTurnAt, slewField } from './routing.js';
import { markNotWall } from './aids.js';

export const CHANNEL_FIRST = {
  REACH_M: 500,          // how far beside her a charted channel may run and still be one she is brought into (a policy
                         // number, said out loud: the marks stage's own reach for a single mark, routing.js MARK_REACH_M)
  MAX_WIDTH_M: 800,      // charted water wider than this across her track is not a channel with a middle to ride (the
                         // reach lane's own limit, routing.js REACH_MAX_WIDTH_M)
  MIN_BESIDE_M: 150,     // a stretch beside it shorter than this is a brush past its end, not a channel on her way -
                         // and one she cannot be brought INTO for this far (her route ends, or it is foul) is left
  JOIN_M: 300,           // two such stretches this near along her route are one
  PARALLEL: 0.2,         // ... and it holds its distance: its middle comes no faster toward her track than this per
                         // meter along it (11 degrees: steeper, and her route is crossing into it already)
  DIVERGE: 0.07,         // ... and draws no faster AWAY from it than this (4 degrees). A channel drawing away from her
                         // is one she is LEAVING, for a destination off to one side - never one to be brought back into
  SLOPE_M: 105,          // (both read over this much of her route either way, where a cross-section was read)
  CARRY_M: 800,          // the stretch is followed across this much of her route with no cross-section read (a junction,
                         // a turning basin: charted water wider than MAX_WIDTH_M), to the channel beside her beyond it
  SLANT: 3,              // she is eased into it, and out, no steeper than one meter across for this many along
  ANCHOR_M: 300,         // ... over at least this much of her route before the stretch and after it
  ROUND_M: 100,          // the channel's middle is rounded over this much either way before she is laid on it
  OUT_COST: 3,           // what a meter outside charted water costs beside a meter inside it
  GAIN_MIN: 0.2,         // the share of the old stretch's cost the new one must take away
  DETOUR: 1.5,           // deep water first's own cap on the length added (passage.js DEEP_DETOUR, DEEP_DETOUR_MIN_M)
  DETOUR_MIN_M: 1000,
  RESCUES: 3,            // legs of a moved stretch the search may be asked to make clear before it is given up
  SHIP_GAIN_M: 50,       // the route that ships must be in a charted channel for this much more than her own route is
                         // (two samples of her route: less is no channel gained, whatever the path laid here promised)
  SHALLOW_M: 50,         // ... and in margin water outside every charted channel for no more than this beyond it
  SHARED_M: 30,          // ... a fault PLACED in the part of that water more than this from her own route (the rest of
                         // it both routes cross: passage.js channelShipFault)
  LOCAL_M: 150,          // "the same danger": the part of it within this of where the moved route passes it (the reach
                         // lane's own limit on what is one rock, routing.js ROCK_MAX_M)
  RETRIES: 2,            // how many times a leg is planned again without the stretch nearest a fault
};

/** THE CHANNELS SHE IS BROUGHT INTO, and that she is judged to have gained (WHAT A CHANNEL IS HERE, above): a Fairway's
 *  and a Dredged Area's rings, a recommended track's corridors, a two-way route's lanes - its direction read or not (a
 *  two-way lane has no wrong way) - but not a route's lane that holds a charted channel or a track's corridor (keepouts.js
 *  ringHolds): she is brought into the channel there, as she was before the routing measures. */
export const cfRings = (ko) => [
  ...((ko && ko.chans) || []).filter((c) => c.charted),
  ...((ko && ko.trackChans) || []),
  ...((ko && ko.routes) || []).filter((c) => !c.oneWay && !c.holdsChannel),
];

const lenOf = (p) => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].e - p[i - 1].e, p[i].n - p[i - 1].n); return L; };

/**
 * CHANNEL FIRST on one passage leg (`pathLL`, her position first; `buf` the operator's buffer, `opts.clr` the clearance
 * the leg was found at - the guard's standoff in a set). Null where the model charts no channel or the path is too short
 * to measure; else {path, taken, refused, asked}:
 *   path     the route, each stretch taken moved into its channel (the path handed in where none was);
 *   taken    [{m (meters of her route that ran beside the channel), offM (the furthest it lay outside it), lenOld,
 *            lenNew (the stretch replaced, and what replaced it - its way in and out included), at (LL)}];
 *   refused  [{why, m, at}] - "no gain" (the channel is not on her way), "too long", "blocked" (no clear way in), "no
 *            room" (she cannot be brought into it for MIN_BESIDE_M, or a channel on her other hand has more of her
 *            route beside it): each stretch asked and left as it was (and, added by the planner where the route that
 *            ships is the worse for it or is no more in a channel than her own, "mark", "berth", "danger", "turn",
 *            "shallow", "unread" and "no more": channelFault, passage.js channelFirstPass / channelShipFault);
 *   asked    how many stretches ran beside a channel;
 *   wins     each stretch taken, as `taken` lists them: {f0, f1 (its samples), neu (what replaced it, frame meters)} -
 *            the planner's, to tell which stretch a fault is nearest (never part of a plan).
 * `opts.skip`: [{f0, f1, why}] - stretches (by their samples) to leave as they were, each said refused for `why` (the
 * planner's, laying the leg again without the stretch a fault was found at). `opts.params` overrides CHANNEL_FIRST (the
 * suites); `opts.trace` (an object) is filled with what was measured and laid.
 */
export function channelFirst(pathLL, frame, ko, buf, opts = {}) {
  const P = { ...CHANNEL_FIRST, ...(opts.params || {}) };
  const rings = cfRings(ko);
  if (!pathLL || pathLL.length < 2 || !rings.length) return null;
  const clr = Math.max(buf, opts.clr || 0);
  // (the rings above: a Fairway and a Dredged Area, a track's corridor, a two-way route's lane - never a one-way lane,
  //  which may run the other way beside her - his calls, 2026-12-04. Until then a track's corridor was the chart's lane to
  //  ride where she ran along it, and not water to bring her into.)
  const O = chartOwnership(pathLL, frame, ko, buf, null, clr, { captureM: P.REACH_M, tracks: true, routes: 'twoway' });
  if (!O) return null;
  // WHAT THE LANE ALREADY RIDES OF THIS ROUTE (its own capture, a track's corridor included): left to it.
  const OL = chartOwnership(pathLL, frame, ko, buf, null, clr);
  const { samp, N, STEP, st, ch, TAN, en } = O;
  const laned = (i) => !!(OL && OL.N === N && OL.own[i]);
  const inAny = (p) => { for (const c of rings) if (inBB(p, c.bb, 0) && pinp(p, c.ring)) return true; return false; };
  // Each sample with a channel's cross-section read: where its middle stands across her track (`mid`, + to starboard)
  // and how far outside it she is (`off`, 0 in it).
  const mid = new Float64Array(N), off = new Float64Array(N), has = new Uint8Array(N);
  for (let i = 1; i < N - 1; i++) {
    const c = ch[i];
    if (!c || !(c.xR > c.xL) || c.xR - c.xL > P.MAX_WIDTH_M) continue;
    has[i] = 1; mid[i] = (c.xL + c.xR) / 2;
    off[i] = c.xL > 0 ? c.xL : c.xR < 0 ? -c.xR : 0;
  }
  // BESIDE HER, ALONG HER WAY: she is outside it, the lane does not ride her here, and it holds its distance.
  //   ⚠ NEVER ONE DRAWING AWAY FROM HER (DIVERGE). A route that leaves a channel for a destination off to one side runs
  // beside it too, a little further off at every step: read as "beside her", the last 280 m of a Go-To out of the Fore
  // River fairway to a berth south of it was swung 150 m back into the fairway and out again (the sweep, 2026-12-02).
  const beside = (i) => has[i] && off[i] > 0 && !laned(i);
  const kS = Math.max(1, Math.round(P.SLOPE_M / STEP));
  const slope = (i) => {                                    // how fast the channel's middle draws away from her track
    let a = i, b = i;
    for (let k = 1; k <= kS && i - k > 0 && has[i - k] && Math.sign(mid[i - k]) === Math.sign(mid[i]); k++) a = i - k;
    for (let k = 1; k <= kS && i + k < N - 1 && has[i + k] && Math.sign(mid[i + k]) === Math.sign(mid[i]); k++) b = i + k;
    return a === b ? null : (Math.abs(mid[b]) - Math.abs(mid[a])) / (st[b] - st[a]);
  };
  const far = new Uint8Array(N);
  for (let i = 1; i < N - 1; i++) {
    if (!beside(i)) continue;
    const g = slope(i);
    if (g != null && g <= P.DIVERGE && g >= -P.PARALLEL) far[i] = 1;
  }
  //   ⚠ AND TWO STRETCHES ARE ONE ONLY ON THE SAME HAND. Joined across hands - a route running between two channels,
  // one to port for 600 m and then one to starboard - the channel's "middle" was carried straight from the one to the
  // other, across her own track: she was led into the first, out through its side, over her own line and into the
  // second (the review, 2026-12-03). Each hand's stretch is its own, here and wherever two are joined below.
  const joinN = Math.max(1, Math.round(P.JOIN_M / STEP));
  const hand = (i) => Math.sign(mid[i]);
  let runs = [];
  for (let i = 1; i < N - 1; i++) {
    if (!far[i]) continue;
    const r = runs[runs.length - 1];
    if (r && i - r.f1 <= joinN && hand(i) === hand(r.f1)) { r.f1 = i; r.n++; } else runs.push({ f0: i, f1: i, n: 1 });
  }
  runs = runs.filter((r) => r.n * STEP >= P.MIN_BESIDE_M);
  const tr = opts.trace || null;                            // (the suites, and a replay)
  if (tr) Object.assign(tr, { O, OL, mid, off, has, far, seeds: runs.map((r) => ({ ...r })), notes: [] });
  if (!runs.length) return { path: pathLL, taken: [], refused: [], asked: 0 };
  // ... FOLLOWED EITHER WAY FOR AS LONG AS THE CHANNEL STAYS BESIDE HER: on over a junction or an opening (no
  // cross-section read, CARRY_M) to the channel beyond it; not once she is in it or the lane has her; and not where it
  // stands further from her than it could by DIVERGE on from the stretch (PARALLEL back from it: she was coming toward
  // it), an opening's own width allowed for.
  const slack = (j) => Math.max(CHART_OPENING_M, CHART_OPENING_FRAC * (ch[j].xR - ch[j].xL));
  const grow = (r, sg) => {
    const ref = sg > 0 ? r.f1 : r.f0, m0 = Math.abs(mid[ref]), side = Math.sign(mid[ref]);
    let end = ref, gap = 0;
    for (let j = ref + sg; j > 0 && j < N - 1; j += sg) {
      if (!has[j]) { gap += STEP; if (gap > P.CARRY_M) break; continue; }
      if (!beside(j) || Math.sign(mid[j]) !== side) break;
      if (Math.abs(mid[j]) > m0 + (sg > 0 ? P.DIVERGE : P.PARALLEL) * Math.abs(st[j] - st[ref]) + slack(j)) break;
      end = j; gap = 0;
    }
    if (sg > 0) r.f1 = end; else r.f0 = end;
  };
  for (const r of runs) { grow(r, -1); grow(r, 1); }
  // (two that met are one)
  const merged = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last && r.f0 <= last.f1 + joinN && hand(r.f0) === hand(last.f1)) { last.f1 = Math.max(last.f1, r.f1); last.n += r.n; }
    else merged.push({ ...r });
  }
  // THE CHANNEL'S MIDDLE over each stretch: read where a cross-section was, carried between, rounded.
  const T = new Float64Array(N);
  const fill = (f0, f1) => {
    let lastI = -1;
    for (let i = f0; i <= f1; i++) {
      if (!has[i]) continue;
      if (lastI >= 0) for (let k = lastI + 1; k < i; k++) T[k] = mid[lastI] + (mid[i] - mid[lastI]) * (k - lastI) / (i - lastI);
      T[i] = mid[i]; lastI = i;
    }
    const h = Math.max(1, Math.round(P.ROUND_M / STEP));
    for (let pass = 0; pass < 2; pass++) {
      const R = T.slice(f0, f1 + 1);
      for (let i = f0; i <= f1; i++) {
        let s = 0, c = 0;
        for (let k = Math.max(f0, i - h); k <= Math.min(f1, i + h); k++) { s += R[k - f0]; c++; }
        T[i] = s / c;
      }
    }
  };
  // Each stretch's window: eased in before it and out after it (SLANT, ANCHOR_M) - and two ON THE SAME HAND whose
  // windows meet are one, the channel's middle carried straight between them. Two on opposite hands whose windows meet
  // cannot both be eased: the one with more of her route beside its channel stands, and the other is left as it was
  // (`crowded`: said "no room").
  //   ⚠ AND A STRETCH LEFT FOR ONE THAT IS THEN ITSELF LEFT IS ASKED AGAIN (the second review, 2026-12-03). Decided a
  // pair at a time and never looked at again, a route up the east side of two fairways - the east one beside her all
  // the way, the west one for 1.5 km in the middle of it - lost the first of the east stretches to the west one, and
  // the west one to the second east stretch: the first stayed "no room" beside a channel on the same hand as the one
  // that stood, with nothing left to crowd it. So each window keeps what it was preferred to (`beat`), and where it is
  // left in its turn those are made again and asked, in her route's order, before the one that took its place (each
  // once: `again` - a stretch left a second time stays left, and is said "no room").
  const ease = (x) => Math.max(1, Math.ceil(Math.max(P.ANCHOR_M, P.SLANT * Math.abs(x)) / STEP));
  const W = [], crowded = [];
  const mk = (r) => {
    fill(r.f0, r.f1);
    return { a: Math.max(0, r.f0 - ease(T[r.f0])), b: Math.min(N - 1, r.f1 + ease(T[r.f1])), f0: r.f0, f1: r.f1, n: r.n, parts: [r], beat: [] };
  };
  const drop = (w, by) => { crowded.push(w); by.beat.push(w); for (let k = w.f0; k <= w.f1; k++) T[k] = 0; };
  const again = new Set();
  const todo = merged.map((r) => ({ f0: r.f0, f1: r.f1, n: r.n }));
  while (todo.length) {
    const q = todo.shift(), nw = q.parts ? q : mk(q);
    for (;;) {
      const last = W[W.length - 1];
      if (!last || nw.a > last.b) { W.push(nw); break; }
      if (Math.sign(T[last.f1]) === Math.sign(T[nw.f0])) {
        for (let k = last.f1 + 1; k < nw.f0; k++) T[k] = T[last.f1] + (T[nw.f0] - T[last.f1]) * (k - last.f1) / (nw.f0 - last.f1);
        last.f1 = nw.f1; last.n += nw.n; last.b = nw.b; last.parts.push(...nw.parts); last.beat.push(...nw.beat);
        break;
      }
      if (nw.n > last.n) {
        drop(W.pop(), nw);
        const back = last.beat.filter((w) => w.parts.every((r) => !again.has(r)));
        if (!back.length) continue;
        for (const w of back) { crowded.splice(crowded.indexOf(w), 1); for (const r of w.parts) again.add(r); }
        last.beat = last.beat.filter((w) => !back.includes(w));
        todo.unshift(...back.flatMap((w) => w.parts).sort((x, y) => x.f0 - y.f0), nw);
        break;
      }
      drop(nw, last);
      break;
    }
  }
  const pin = new Uint8Array(N).fill(1);
  for (const w of W) {
    for (let i = w.a + 1; i < w.b; i++) pin[i] = 0;
    for (let i = w.a + 1; i < w.f0; i++) T[i] = T[w.f0];
    for (let i = w.f1 + 1; i < w.b; i++) T[i] = T[w.f1];
  }
  pin[0] = 1; pin[N - 1] = 1;
  // ⚠ SHE IS NOT EASED OUT OF A CHANNEL SHE IS IN. The way in and the way out are laid over her route either side of
  // the stretch, and where that route is IN a charted channel - the one she is leaving for the stretch's, a fairway she
  // crosses on her way to it - moving her toward the stretch's channel took her out through its side: 105 m out of the
  // Piscataqua's fairway, 300 m short of where her own route left it (the review, 2026-12-03). There she is moved only
  // as far as she is still in charted water all the way across (5 m at a time), and the ease begins from that: no
  // steeper than SLANT either side of it (`lim`, closed as a cone), so the stretch itself gives way where there is no
  // longer room to come in.
  //   (Charted water she is IN, and nothing else. A sample the chart's lane rides BESIDE a channel - within its capture
  // of one she is in somewhere - was held as well, at nothing, in the first cut of this: it is beside the very channel
  // most stretches bring her into, and held there the cone left no room to come in at all. Of the sweep's 31 Go-Tos
  // with a stretch taken it cost five - one of them 1.4 km more of her route in Boston's main channel, 200 m off everything where
  // her own route passes 62 m off. What the ease costs a lane beside it is the ship judge's to ask: "no more".)
  {
    const g = STEP / P.SLANT, lim = new Float64Array(N).fill(Infinity);
    for (const w of W) for (let i = w.a + 1; i < w.b; i++) {
      if (i >= w.f0 && i <= w.f1) continue;
      if (!inAny(samp[i])) continue;
      const sg = Math.sign(T[i]), full = Math.abs(T[i]);
      let d = 0;
      while (d < full && inAny(O.at(i, sg * Math.min(full, d + 5)))) d = Math.min(full, d + 5);
      lim[i] = d;
    }
    for (let i = 1; i < N; i++) lim[i] = Math.min(lim[i], lim[i - 1] + g);
    for (let i = N - 2; i >= 0; i--) lim[i] = Math.min(lim[i], lim[i + 1] + g);
    for (let i = 0; i < N; i++) if (Math.abs(T[i]) > lim[i]) T[i] = Math.sign(T[i]) * lim[i];
  }
  const E = slewField(T, STEP / P.SLANT, pin);
  if (tr) Object.assign(tr, { W: W.map((w) => ({ ...w })), T: T.slice(), E0: E.slice(), E });
  // What a stretch costs: its length, a meter outside charted water OUT_COST times a meter inside it.
  const costOf = (pts) => {
    let c = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], L = Math.hypot(b.e - a.e, b.n - a.n), n = Math.max(1, Math.ceil(L / 10));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        c += (L / n) * (inAny({ e: a.e + (b.e - a.e) * t, n: a.n + (b.n - a.n) * t }) ? 1 : P.OUT_COST);
      }
    }
    return c;
  };
  const taken = [], refused = [], laid = [];
  const llAt = (i) => frame.fromEN(samp[i].e, samp[i].n);
  for (const w of crowded) refused.push({ why: 'no room', m: (w.f1 - w.f0 + 1) * STEP, at: llAt((w.f0 + w.f1) >> 1) });
  for (const w of W) {
    const old = samp.slice(w.a, w.b + 1);
    const m = (w.f1 - w.f0 + 1) * STEP, mAt = llAt((w.f0 + w.f1) >> 1);
    const refuse = (why) => { refused.push({ why, m, at: mAt }); };
    // (a stretch the planner found at fault on the route that shipped, laid again without it: channelFirstPass)
    const sk = (opts.skip || []).find((s) => s.f0 === w.f0 && s.f1 === w.f1);
    if (sk) { refuse(sk.why); continue; }
    // Each sample at its shift - or, where that is foul at the clearance, the nearest to it toward her own route that is
    // not - and only a point that still makes way along her track kept (the inside of a bend bunches them).
    const raw = [samp[w.a]];
    for (let i = w.a + 1; i < w.b; i++) {
      let d = E[i], p = O.at(i, d), k = 0;
      while (Math.abs(d) > 0.5 && blocked(p, ko, clr) && k < 8) { d *= 0.6; p = O.at(i, d); k++; }
      if (blocked(p, ko, clr)) { d = 0; p = { e: samp[i].e, n: samp[i].n }; }
      E[i] = d;
      const q = raw[raw.length - 1];
      if ((p.e - q.e) * TAN[i][0] + (p.n - q.n) * TAN[i][1] > 0.2 * STEP) raw.push(p);
    }
    raw.push(samp[w.b]);
    // EVERY LEG CLEAR at the clearance her route was found at: this is the route the lanes fall back to.
    const neu = [raw[0]];
    let rescues = 0, ok = true;
    for (let k = 1; k < raw.length && ok; k++) {
      const A = neu[neu.length - 1], B = raw[k];
      if (!legClearEN(A, B, ko, clr)) {
        const sub = ++rescues > P.RESCUES ? null : legPath(frame.fromEN(A.e, A.n), frame.fromEN(B.e, B.n), frame, ko, clr, { quick: true });
        if (tr) tr.notes.push({ foul: k, at: frame.fromEN(B.e, B.n), rescued: sub ? sub.length : null });
        if (!sub || !sub.length) { ok = false; break; }
        for (const q of sub.slice(0, -1)) neu.push(frame.toEN(q));
      }
      neu.push(B);
    }
    if (!ok) { refuse('blocked'); continue; }
    // ... AND SHE IS IN THE CHANNEL FOR IT: where her route's end, her start or a danger keeps her from it over the
    // stretch she ran beside it, moving her is a swing toward the channel and back, not a passage through it.
    let inM = 0;
    for (let i = w.f0; i <= w.f1; i++) if (has[i] && E[i] > ch[i].xL && E[i] < ch[i].xR) inM += STEP;
    if (inM < P.MIN_BESIDE_M) { refuse('no room'); continue; }
    const lenOld = lenOf(old), lenNew = lenOf(neu);
    if (lenNew > Math.max(P.DETOUR * lenOld, lenOld + P.DETOUR_MIN_M)) { refuse('too long'); continue; }
    const cOld = costOf(old), cNew = costOf(neu);
    if (tr) tr.notes.push({ window: [w.a, w.b], lenOld, lenNew, cOld, cNew });
    if (!(cNew <= (1 - P.GAIN_MIN) * cOld)) { refuse('no gain'); continue; }
    // (the marks, the dangers, the turns and what it gained are asked of the route that SHIPS: channelFault, below)
    let offM = 0;
    for (let i = w.f0; i <= w.f1; i++) offM = Math.max(offM, off[i]);
    taken.push({ m, offM, lenOld, lenNew, at: mAt });
    laid.push({ a: w.a, b: w.b, f0: w.f0, f1: w.f1, neu });
  }
  const asked = W.length + crowded.length;
  if (!laid.length) return { path: pathLL, taken, refused, asked, wins: [] };
  // The route: her own vertices outside every stretch moved, the stretch as laid inside (it starts and ends on her route).
  const cum = [0];
  for (let i = 1; i < en.length; i++) cum.push(cum[i - 1] + Math.hypot(en[i].e - en[i - 1].e, en[i].n - en[i - 1].n));
  const out = [];
  const push = (p) => { const q = out[out.length - 1]; if (!q || Math.hypot(p.e - q.e, p.n - q.n) > 0.25) out.push(p); };
  let vi = 0;
  for (const w of laid) {
    while (vi < en.length && cum[vi] < st[w.a] - 0.01) push(en[vi++]);
    for (const p of w.neu) push(p);
    while (vi < en.length && cum[vi] <= st[w.b] + 0.01) vi++;
  }
  while (vi < en.length) push(en[vi++]);
  const path = out.map((p) => frame.fromEN(p.e, p.n));
  path[0] = { lat: pathLL[0].lat, lon: pathLL[0].lon };
  path[path.length - 1] = { lat: pathLL[pathLL.length - 1].lat, lon: pathLL[pathLL.length - 1].lon };
  return { path, taken, refused, asked, wins: laid.map((w) => ({ f0: w.f0, f1: w.f1, neu: w.neu })) };
}

/** How many meters of the route `routeLL` lie inside a charted channel of `ko` (a Fairway or a Dredged Area, a track's
 *  corridor, a two-way route's lane: `cfRings`), sampled every 10 m or less: what channel first is judged to have
 *  GAINED, on the route that ships. (`rings`: other rings to measure - the ship judge's margin water is excused in a
 *  Fairway or a Dredged Area alone, `cfCharted`: a channel is kept to its depth, a route's lane and a track's corridor
 *  promise none - the review, 2026-12-04.) */
export const cfCharted = (ko) => ((ko && ko.chans) || []).filter((c) => c.charted);
export function inChannelM(routeLL, frame, ko, rings = cfRings(ko)) {
  if (!rings.length || !routeLL || routeLL.length < 2) return 0;
  const t = routeLL.map((p) => frame.toEN(p));
  let m = 0;
  for (let i = 1; i < t.length; i++) {
    const a = t[i - 1], b = t[i], L = Math.hypot(b.e - a.e, b.n - a.n), n = Math.max(1, Math.ceil(L / 10));
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5) / n, p = { e: a.e + (b.e - a.e) * s, n: a.n + (b.n - a.n) * s };
      for (const c of rings) if (inBB(p, c.bb, 0) && pinp(p, c.ring)) { m += L / n; break; }
    }
  }
  return m;
}

/**
 * IS THE ROUTE THAT SHIPS WORSE FOR CHANNEL FIRST, AND WHERE? `A` is the route the stages after it made of the path
 * channel first moved, `B` the route they made of her own path (LL points, her position first); `vA` the verdicts of
 * A's own marks on A, and `vAonB` THE SAME MARKS asked of B, in the same order (routing.js markVerdicts(route, frame,
 * A's marks)); `clr` the clearance the leg was found at. Null, or {why, at (frame meters: where, for the planner to
 * tell which stretch is at fault)} - why the moved one is not kept:
 *   "mark"    A leaves on its wrong hand a mark B has right - mark by mark;
 *   "berth"   A passes on its proper hand, and INSIDE ITS BERTH, a mark B has right (an offshore mark: markVerdicts'
 *             `inside`). The same judging, and its own reason: said as "mark", the plan read "it would leave a buoy on
 *             its wrong hand" of a buoy the moved route leaves on its proper hand (the second review, 2026-12-03);
 *             ⚠ ONE LIST, ASKED OF BOTH ROUTES, as the reach lane's own judge asks (routing.js channelLaneRoute
 *             `worseFor`). Each pass reads its own marks, and the two lists differ wherever the routes do: compared as
 *             two sets of faults, a mark one pass never judged read as one it KEPT - on his Portland Go-To, Mill Cove 7,
 *             267 m off the moved route and on the same hand of both, refused the whole stretch, for a route that left
 *             red 6 of the lighthouse channel 22 m on her wrong hand where the moved one has it right;
 *             ⚠ AND THE MOVED ROUTE'S OWN LIST - not her own route's as well, nor "no mark changes sides" (both
 *             weighed in the review, 2026-12-03). A mark her own route counts and keeps can end on the other hand of
 *             the moved route, counted by neither list here: the moved route lists it "in a charted channel (the
 *             chart's lane governs)", as any route up that channel does - the chart before the buoys, and no fault of
 *             this stage. And a mark that stands BETWEEN her own route and the channel beside it changes sides
 *             whenever she is brought in: main approach 17 (green), on the edge of Portland's fairway, which her own
 *             route left 204 m on her wrong hand;
 *   "danger"  A passes a keep-out - buoys aside, which are passed close by design - nearer than the lanes' own floor
 *             (the clearance and the lanes' standoff) and nearer than B passes THAT PART OF IT by more than the buffer
 *             or 3 m, the less: routing.js channelLaneRoute's rule for the reach lane, and its numbers;
 *             ⚠ THAT PART OF IT (LOCAL_M), NOT THE WHOLE FEATURE. A shoreline is one polygon kilometers long, and both
 *             routes pass it somewhere - at her berth, if nowhere else. Compared feature by feature, B's nearest
 *             approach anywhere excused A's anywhere: a ledge of the shore passed 14.9 m off by the moved route and
 *             392 m off by her own shipped, because her own route ended 15.5 m off another arm of the same polygon (the
 *             review, 2026-12-03). B's distance is read where B stands within LOCAL_M (and A's own pass) of the point of the
 *             danger nearest A: for a rock, an islet, a pier - anything under LOCAL_M across - that is the whole of it,
 *             as before, whichever side each passes it;
 *   "turn"    A turns more than the lanes' own limit at a place B does not (routing.js newLaneTurnAt: over
 *             MARK_JOIN_MAX_DEG, B turning as sharply within 5 degrees inside NEW_TURN_NEAR_M excuses it) - the reach
 *             lane's rule for itself. Knots the stages after it leave on the moved path, and corners of a search
 *             asked to make one of its legs clear: at Salem a 22 m sidestep, 55 degrees in and 43 out, where the
 *             planning of her own path ran straight through 15 m away (the review).
 */
export function channelFault(A, B, frame, ko, buf, clr, vA, vAonB, opts) {
  const bad = (x) => !x.proper || x.inside;
  // (`opts.headN`: only A's first headN points are judged - approachEntry's route, from where it runs with her own route
  //  to her destination, is her own route laid again: entryHead)
  const hN = opts && opts.headN > 0 ? Math.min(A.length, opts.headN) : A.length;
  const inHead = (m) => {
    if (hN >= A.length || !m || !Number.isFinite(m.e)) return true;
    let bd = Infinity, bi = 0;
    A.forEach((q, i) => { const p = frame.toEN(q), d = Math.hypot(p.e - m.e, p.n - m.n); if (d < bd) { bd = d; bi = i; } });
    return bi < hN;
  };
  const iM = (vA || []).findIndex((x, i) => bad(x) && vAonB && vAonB[i] && !bad(vAonB[i]) && inHead(x.k && x.k.m));
  if (iM >= 0) {
    const m = vA[iM].k && vA[iM].k.m;
    return { why: vA[iM].proper ? 'berth' : 'mark', at: m && Number.isFinite(m.e) && Number.isFinite(m.n) ? { e: m.e, n: m.n } : null };
  }
  const floorM = Math.max(buf, clr || 0) + Math.max(buf + 2, 6), slackM = Math.min(buf, 3);
  const tA = A.map((p) => frame.toEN(p)), tB = B.map((p) => frame.toEN(p));
  const dense = (t) => {
    const o = [];
    for (let i = 1; i < t.length; i++) {
      const a = t[i - 1], c = t[i], n = Math.max(1, Math.ceil(Math.hypot(c.e - a.e, c.n - a.n) / 2.5));
      for (let k = 0; k < n; k++) o.push({ e: a.e + (c.e - a.e) * k / n, n: a.n + (c.n - a.n) * k / n });
    }
    if (t.length) o.push(t[t.length - 1]);
    return o;
  };
  const dA = dense(tA.slice(0, hN));
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of dA) { x0 = Math.min(x0, p.e); x1 = Math.max(x1, p.e); y0 = Math.min(y0, p.n); y1 = Math.max(y1, p.n); }
  const one = (f) => (f.ring ? { polys: [f], lines: [], points: [] } : f.pts ? { polys: [], lines: [f], points: [] } : { polys: [], lines: [], points: [f] });
  const bbOfF = (f) => f.bb || { x0: f.e - (f.r || 0), x1: f.e + (f.r || 0), y0: f.n - (f.r || 0), y1: f.n + (f.r || 0) };
  // (the point of `f` nearest `p`: on its outline, or on the edge of a point's extent)
  const nearestOn = (f, p) => {
    const R = f.ring || f.pts;
    if (!R) {
      const d = Math.hypot(p.e - f.e, p.n - f.n), r = f.r || 0;
      return r > 0 && d > r ? { e: f.e + (p.e - f.e) * r / d, n: f.n + (p.n - f.n) * r / d } : { e: f.e, n: f.n };
    }
    let bd = Infinity, q = R[0];
    for (let i = f.ring ? 0 : 1; i < R.length; i++) {
      const a = R[i ? i - 1 : R.length - 1], c = R[i], dx = c.e - a.e, dy = c.n - a.n, l2 = dx * dx + dy * dy;
      const s = l2 > 0 ? Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / l2)) : 0;
      const qe = a.e + s * dx, qn = a.n + s * dy, d = (p.e - qe) ** 2 + (p.n - qn) ** 2;
      if (d < bd) { bd = d; q = { e: qe, n: qn }; }
    }
    return q;
  };
  let dB = null;
  for (const f of [...(ko.polys || []), ...(ko.lines || []), ...(ko.points || []).filter((q) => !markNotWall(q))]) {
    const bb = bbOfF(f);
    if (bb.x0 > x1 + floorM || bb.x1 < x0 - floorM || bb.y0 > y1 + floorM || bb.y1 < y0 - floorM) continue;
    const K1 = one(f);
    let seen = null;                                        // (the last point of it A was judged at: one judging a place)
    for (const p of dA) {
      if (!inBB(p, bb, floorM)) continue;
      const a = clearanceM(p, K1, floorM);
      if (!(a < floorM - 0.5)) continue;
      const q = nearestOn(f, p);
      if (seen && Math.hypot(q.e - seen.q.e, q.n - seen.q.n) < 2.5 && a >= seen.a) continue;
      seen = { q, a };
      dB = dB || dense(tB);
      const R = a + slackM + CHANNEL_FIRST.LOCAL_M, cap = a + slackM + 1;
      let b = cap;
      for (const pb of dB) {
        if (Math.abs(pb.e - q.e) > R || Math.abs(pb.n - q.n) > R || Math.hypot(pb.e - q.e, pb.n - q.n) > R) continue;
        if (!inBB(pb, bb, b)) continue;
        b = Math.min(b, clearanceM(pb, K1, b));
        if (!(a < b - slackM)) break;
      }
      if (a < b - slackM) return { why: 'danger', at: { e: p.e, n: p.n } };
    }
  }
  const turn = newLaneTurnAt(tB, tA.slice(0, Math.min(tA.length, hN + 1)), (opts && opts.turnSkip) || []);   // (but the turn onto an approach at its end: approachEntry)
  if (turn) return { why: 'turn', at: { e: turn.e, n: turn.n } };
  return null;
}
/** HOW MUCH OF THE ENTRY'S ROUTE `A` IS ITS OWN (approachEntry; LL, as channelFault takes them): its points up to where it
 *  comes within APPROACH.SHARED_M of her own route `B` and stays so to her destination, and APPROACH.JOIN_M past there -
 *  the rest is her own route laid again, where the lanes, begun from another start, lay it a few meters aside. */
export function entryHead(A, B, frame, P = APPROACH) {
  const tA = A.map((p) => frame.toEN(p)), tB = B.map((p) => frame.toEN(p));
  const offB = (p) => {
    let bd = Infinity;
    for (let i = 1; i < tB.length; i++) bd = Math.min(bd, dSegEN(p, tB[i - 1], tB[i]));
    return tB.length === 1 ? Math.hypot(p.e - tB[0].e, p.n - tB[0].n) : bd;
  };
  let far = -1;
  for (let i = tA.length - 1; i >= 0 && far < 0; i--) {
    if (offB(tA[i]) > P.SHARED_M) { far = i; break; }
    if (i > 0) {
      const a = tA[i - 1], b = tA[i], n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n) / 10));
      for (let k = n - 1; k > 0; k--) if (offB({ e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n }) > P.SHARED_M) { far = i - 1; break; }
    }
  }
  if (far < 0) return 0;
  let s = 0, j = far;
  while (j + 1 < tA.length && s < P.JOIN_M) { s += Math.hypot(tA[j + 1].e - tA[j].e, tA[j + 1].n - tA[j].n); j++; }
  return j + 1;
}
const dSegEN = (p, a, b) => {
  const dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy, s = l2 > 0 ? Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / l2)) : 0;
  return Math.hypot(p.e - a.e - s * dx, p.n - a.n - s * dy);
};
/** ... and only WHY: "mark", "berth", "danger", "turn" or null (channelFault's `why`). */
export function channelWorse(A, B, frame, ko, buf, clr, vA, vAonB) {
  const f = channelFault(A, B, frame, ko, buf, clr, vA, vAonB);
  return f ? f.why : null;
}

// ── THE SEAWARD END (Andy, 2026-12-04) ─────────────────────────────────────────────────────────────────────────────
/**
 * JOINED AT ITS SEAWARD END. His report, a Go-To into Portland from offshore: "The ASV did not seek out a fairway/channel
 * ENC feature until close into shore, then it followed as expected" - and his call: "yes, join at the seaward end". Channel
 * first brings her into a channel that runs BESIDE her and ALONG her way; a route that closes an approach at an angle has
 * no such stretch until it is nearly in. Replayed from 7 nm off Portland Head, on bearings 120 to 180 degrees, her route
 * first entered Portland's deep-water route 1.8 to 3.9 nm from the entrance, where the route's seaward end lies 5.7 nm out.
 * With this, all five join it at that end, and ride it on its starboard side to the entrance.
 *
 * THE APPROACH SHE ARRIVES BY is the chart's channels as channel first reads them (cfRings: a Fairway, a Dredged Area, a
 * track's corridor, a two-way route's lane - never a one-way lane), joined where they meet (GAP_M) or where the straight way
 * from one to the next lies in a precautionary area (BRIDGE_M: a junction's circle), that her destination lies in or within
 * CHANNEL_FIRST.REACH_M of. Each point of it is measured ALONG it to her destination (approachField). Its ENDS are where
 * that distance peaks - nothing of the approach within TIP_M is farther along - with nothing on past them: of the
 * approach, or of a one-way lane or a scheme's separation zone (BEYOND_M). A scheme's one-way lanes are never part of
 * the approach, so where it goes on as them, the piece there would end in the chart's water: east of Portland a two-way
 * piece's end at a scheme's lanes was joined, 6.6 to 8.0 km longer, and she turned back down it (the review).
 *   ⚠ AN END PAST THE WATER READ IS READ FIRST. The page reads the chart round her start and her destination, and beside
 * them as far as open water first looks (openWaterBox: 5.6 km for a 16 km Go-To) - and from due south of Portland Head
 * the deep-water route's seaward end lay 845 m past that. A channel reaching into the water read comes in whole, so its
 * end is drawn; the water round it is not - nor what joins it past the read: where the read cuts the approach at a
 * junction, the piece left ends there, and what joins it on can lie BRIDGE_M past that piece (east of Portland an end
 * in the middle of the route, 2.2 km inside the water read, was joined so; the piece past the junction lay 100 m past
 * the read - the review). So an end within READ_EDGE_M (BRIDGE_M + END_M) of the edge of the water read, or past
 * it, is never joined: where it is on her way and would be joined (all of the below but the leg to it, which runs over
 * water not read), the end itself is handed back (`read`), and the page reads the chart READ_PAD_M round it and plans
 * again, once (asv.html planInsideChart). Read, it is an end like any other; where the read cannot be had, her route is
 * planned without it.
 *
 * WHEN IT IS JOINED AT AN END. Not where she starts in the approach; and an end is taken only where it
 *   - lies MIN_GAIN_M or more farther out along the approach than where her own route takes it up - runs within SPLICE_M
 *     of its line, along it (her destination, where her own route never does),
 *   - is no farther from her destination than her start is (she is never sent back out to sea for it), and nearer her
 *     start than her destination is (never past it),
 *   - is reached without crossing the approach: her straight way to the point outside it runs no more than ACROSS_M
 *     inside it (an end on its far side is one she would cross it for, and turn back from),
 *   - costs no more than channel first's own cap on the length added (DETOUR, DETOUR_MIN_M: an absurd detour is refused,
 *     not a long one) - asked of the straight way to it, and again of the way the search finds;
 * of those, the one that costs least, a meter outside the approach OUT_COST times a meter in it.
 *
 * HOW. Her way to a point LEAD_M outside the end, lined up with the channel (the planner's own search, `opts.search`); in
 * to the channel's middle IN_M from the end; up the approach along its measured line, string-pulled inside it, to where her
 * own route takes it up (from SPLICE_BACK_M short of there), and her own route from there - or to her destination. Every leg of it clear at the clearance the leg was found at, and with
 * a traffic lane's flow (flowLegClear, a leg of any length). The planner then judges it on the route that ships exactly as
 * it judges a stretch channel first moved (passage.js channelFirstPass / channelShipFault) - but for the turn she makes
 * onto the approach outside its end (`skip`), in water the search found clear: the turn a ship makes onto the range.
 *
 * Returns null where there is no approach, she starts in it, or her own route already joins it at an end; else
 * {path (LL, her start first), at (LL, where she enters), m (meters farther out along the approach than where her own
 * route takes it up), outM (the approach's length from there to her destination), skip: [{e, n, r}]} - or {why, at, m} where an end
 * was found and not taken ("too long", "blocked"; "end unread" where an end past the water read would be joined and none
 * in it was). Either carries `read` (LL points: the ends) where an end past the water read would be joined: the chart to
 * read before planning again.
 */
export const APPROACH = {
  CELL_M: 25,            // the approach's raster: cells this size, coarser where MAX_DIM needs
  MAX_DIM: 1200,
  PAD_M: 15000,          // its channels read this far round her start and her destination
  GAP_M: 40,             // two charted channels this near are one way
  BRIDGE_M: 2000,        // ... and two this near where the straight way between them lies in a precautionary area
  TIP_M: 200,            // an end: no water of the approach within this is farther along it -
  END_M: 1000,           // ... nor within this (where two ways round a loop of channels meet, or a junction's corner, is
                         // a peak of a few hundred meters, and the approach goes on beside it)
  BEYOND_M: 300,         // ... and none of it, nor a one-way lane or a separation zone, this far on past it
  EDGE_M: 500,           // an end this near the edge of the channels asked of (PAD_M) is not one
  READ_EDGE_M: 3000,     // an end this near the edge of the water read, or past it, is read before it is joined: where the
                         // read cuts the approach, what joins the piece left on lies up to BRIDGE_M past the piece, whose
                         // end can lie inside it by up to END_M (east of Portland, 2.2 km from the edge: the review)
  READ_PAD_M: 3500,      // ... read this far round it (asv.html planInsideChart): read, it lies more than READ_EDGE_M in
  ACROSS_M: 150,         // an end her straight way to it runs more than this inside the approach for is on its far side
  GROUP_M: 400,          // two ends this near are one
  IN_M: 150,             // she is brought to the channel's middle this far in from its end
  LEAD_M: 250,           // ... lined up with it for this much outside it
  MIN_GAIN_M: 500,       // an end is joined only this much farther out along the approach than her own route joins it
  ACROSS_MAX_M: 1500,    // (how far across the channel its middle is looked for)
  SPLICE_M: 100,         // her own route is taken up again where it runs within this of the approach's line, along it
  SPLICE_DEG: 30,        // ... (along it: within this of its direction)
  SPLICE_BACK_M: 300,    // ... left from this far back along the line, so the join is no sharp jog
  SHARED_M: 60,          // from where the two routes stay this near to her destination, it is her own route, laid again:
  JOIN_M: 300,           // ... the entry is judged up to there and this far past it (passage.js channelFirstPass)
};

const AE_FIELD = new WeakMap();                     // ko.chans -> {key, f}: one plan asks it again and again
/** The approach's raster about `Z` (frame meters) - every charted channel within PAD_M of `box` - and each cell's
 *  distance along it to Z (`D`, Infinity where it does not reach Z), with the next cell toward Z (`par`). */
export function approachField(ko, Z, box, P = APPROACH) {
  const rings = cfRings(ko);
  if (!rings.length) return null;
  const key = [Z.e, Z.n, box.x0, box.y0, box.x1, box.y1, ko.routes ? ko.routes.length : 0, P.CELL_M, P.PAD_M].map((v) => Math.round(v)).join(',');
  const was = ko.chans && AE_FIELD.get(ko.chans);
  if (was && was.key === key && was.routes === ko.routes && was.tracks === ko.trackChans) return was.f;
  const X0 = box.x0 - P.PAD_M, X1 = box.x1 + P.PAD_M, Y0 = box.y0 - P.PAD_M, Y1 = box.y1 + P.PAD_M;
  const net = rings.filter((c) => !(c.bb.x0 > X1 || c.bb.x1 < X0 || c.bb.y0 > Y1 || c.bb.y1 < Y0));
  if (!net.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of net) { x0 = Math.min(x0, c.bb.x0); y0 = Math.min(y0, c.bb.y0); x1 = Math.max(x1, c.bb.x1); y1 = Math.max(y1, c.bb.y1); }
  x0 = Math.min(x0, Z.e) - 100; y0 = Math.min(y0, Z.n) - 100; x1 = Math.max(x1, Z.e) + 100; y1 = Math.max(y1, Z.n) + 100;
  const c = Math.max(P.CELL_M, (x1 - x0) / P.MAX_DIM, (y1 - y0) / P.MAX_DIM);
  const W = Math.ceil((x1 - x0) / c) + 1, H = Math.ceil((y1 - y0) / c) + 1;
  const g = new Uint8Array(W * H);
  const cellOf = (p) => { const i = Math.floor((p.e - x0) / c), j = Math.floor((p.n - y0) / c); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  const mark = (a, b) => {                          // (a line: every cell it passes through)
    const n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n) / (c / 2)));
    for (let k = 0; k <= n; k++) { const q = cellOf({ e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n }); if (q >= 0) g[q] = 1; }
  };
  for (const r of net) {
    const R = r.ring;
    const j0 = Math.max(0, Math.floor((r.bb.y0 - y0) / c)), j1 = Math.min(H - 1, Math.floor((r.bb.y1 - y0) / c));
    for (let j = j0; j <= j1; j++) {
      const y = y0 + (j + 0.5) * c, xs = [];
      for (let i = 0, k = R.length - 1; i < R.length; k = i++) {
        const a = R[k], b = R[i];
        if ((a.n > y) !== (b.n > y)) xs.push(a.e + (y - a.n) * (b.e - a.e) / (b.n - a.n));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k] - x0) / c - 0.5)), i1 = Math.min(W - 1, Math.floor((xs[k + 1] - x0) / c - 0.5));
        for (let i = i0; i <= i1; i++) g[j * W + i] = 1;
      }
    }
    for (let i = 0, k = R.length - 1; i < R.length; k = i++) mark(R[k], R[i]);   // (a channel narrower than a cell stays joined)
  }
  // JOINED WHERE THEY MEET: near enough, or across a precautionary area
  const prec = ko.precautions || [];
  const inPrec = (p) => prec.some((a) => inBB(p, a.bb, 0) && pinp(p, a.ring));
  const nearest = (A, B) => {                       // (the nearest points of two rings: a vertex of one to an edge of the other)
    let bd = Infinity, pa = null, pb = null;
    const one = (U, V, swap) => {
      for (const p of U) for (let i = 0, k = V.length - 1; i < V.length; k = i++) {
        const a = V[k], b = V[i], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy;
        const s = l2 > 0 ? Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / l2)) : 0;
        const q = { e: a.e + s * dx, n: a.n + s * dy }, d = Math.hypot(p.e - q.e, p.n - q.n);
        if (d < bd) { bd = d; pa = swap ? q : p; pb = swap ? p : q; }
      }
    };
    one(A.ring, B.ring, false); one(B.ring, A.ring, true);
    return { d: bd, pa, pb };
  };
  for (let i = 0; i < net.length; i++) for (let j = i + 1; j < net.length; j++) {
    const A = net[i], B = net[j];
    if (A.bb.x0 > B.bb.x1 + P.BRIDGE_M || B.bb.x0 > A.bb.x1 + P.BRIDGE_M || A.bb.y0 > B.bb.y1 + P.BRIDGE_M || B.bb.y0 > A.bb.y1 + P.BRIDGE_M) continue;
    const m = nearest(A, B);
    if (!(m.d > 0) || m.d > P.BRIDGE_M) continue;
    const lim = Math.min(P.BRIDGE_M, m.d + 300);
    const ok = (a, b) => {
      const L = Math.hypot(b.e - a.e, b.n - a.n);
      if (L <= P.GAP_M) return true;
      if (L > lim) return false;
      const n = Math.max(2, Math.ceil(L / c));
      for (let k = 1; k < n; k++) if (!inPrec({ e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n })) return false;
      return true;
    };
    if (!ok(m.pa, m.pb)) continue;
    mark(m.pa, m.pb);
    if (m.d <= P.GAP_M) continue;
    // (across a junction's area the way is as wide as the channels' facing ends: each point of one's edge to the other)
    const onRing = (V, p) => { let bd = Infinity, q = null;
      for (let i = 0, k = V.length - 1; i < V.length; k = i++) {
        const a = V[k], b = V[i], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy;
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / l2)) : 0;
        const x = { e: a.e + t * dx, n: a.n + t * dy }, d = Math.hypot(p.e - x.e, p.n - x.n);
        if (d < bd) { bd = d; q = x; }
      }
      return q; };
    const fan = (U, V) => {
      for (let i = 0, k = U.length - 1; i < U.length; k = i++) {
        const a = U[k], b = U[i], n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n) / c));
        for (let t = 0; t < n; t++) { const p = { e: a.e + (b.e - a.e) * t / n, n: a.n + (b.n - a.n) * t / n }, q = onRing(V, p); if (ok(p, q)) mark(p, q); }
      }
    };
    fan(A.ring, B.ring); fan(B.ring, A.ring);
  }
  // ALONG IT TO HER DESTINATION: from every cell of it within REACH_M of Z
  const D = new Float64Array(W * H).fill(Infinity), par = new Int32Array(W * H).fill(-1);
  const hp = [], hd = [];                           // (a binary heap of cells, by D)
  const push = (q, d) => { hp.push(q); hd.push(d); let k = hp.length - 1;
    while (k > 0) { const u = (k - 1) >> 1; if (hd[u] <= hd[k]) break; [hp[u], hp[k]] = [hp[k], hp[u]]; [hd[u], hd[k]] = [hd[k], hd[u]]; k = u; } };
  const pop = () => { const q = hp[0], d = hd[0], lq = hp.pop(), ld = hd.pop();
    if (hp.length) { hp[0] = lq; hd[0] = ld; let k = 0;
      for (;;) { const l = 2 * k + 1, r = l + 1; let m = k;
        if (l < hp.length && hd[l] < hd[m]) m = l; if (r < hp.length && hd[r] < hd[m]) m = r;
        if (m === k) break; [hp[m], hp[k]] = [hp[k], hp[m]]; [hd[m], hd[k]] = [hd[k], hd[m]]; k = m; } }
    return [q, d]; };
  const reach = CHANNEL_FIRST.REACH_M, rc = Math.ceil(reach / c), zi = Math.floor((Z.e - x0) / c), zj = Math.floor((Z.n - y0) / c);
  for (let j = Math.max(0, zj - rc); j <= Math.min(H - 1, zj + rc); j++) for (let i = Math.max(0, zi - rc); i <= Math.min(W - 1, zi + rc); i++) {
    const q = j * W + i;
    if (!g[q]) continue;
    const d = Math.hypot(x0 + (i + 0.5) * c - Z.e, y0 + (j + 0.5) * c - Z.n);
    if (d <= reach && d < D[q]) { D[q] = d; push(q, d); }
  }
  if (!hp.length) { const f = { none: true }; if (ko.chans) AE_FIELD.set(ko.chans, { key, routes: ko.routes, tracks: ko.trackChans, f }); return f; }
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  while (hp.length) {
    const [q, d] = pop();
    if (d > D[q]) continue;
    const i = q % W, j = (q - i) / W;
    for (const [di, dj, w] of NB) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
      const u = jj * W + ii;
      if (!g[u]) continue;
      const nd = d + w * c;
      if (nd < D[u]) { D[u] = nd; par[u] = q; push(u, nd); }
    }
  }
  const f = { x0, y0, c, W, H, g, D, par, cellOf, at: (q) => ({ e: x0 + (q % W + 0.5) * c, n: y0 + (Math.floor(q / W) + 0.5) * c }) };
  if (ko.chans) AE_FIELD.set(ko.chans, { key, routes: ko.routes, tracks: ko.trackChans, f });
  return f;
}

export function approachEntry(pathLL, frame, ko, buf, opts = {}) {
  const P = { ...APPROACH, ...(opts.params || {}) }, CF = { ...CHANNEL_FIRST, ...(opts.cfParams || {}) };
  if (!pathLL || pathLL.length < 2 || !cfRings(ko).length) return null;
  const clr = Math.max(buf, opts.clr || 0);
  const path = pathLL.map((q) => frame.toEN(q)), A = path[0], Z = path[path.length - 1];
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const p of path) { bx0 = Math.min(bx0, p.e); by0 = Math.min(by0, p.n); bx1 = Math.max(bx1, p.e); by1 = Math.max(by1, p.n); }
  const F = approachField(ko, Z, { x0: bx0, y0: by0, x1: bx1, y1: by1 }, P);
  if (!F || F.none) return null;
  const { c, W, H, g, D, par, cellOf, at } = F;
  const Dat = (p) => { const q = cellOf(p); return q >= 0 && g[q] ? D[q] : Infinity; };
  if (Number.isFinite(Dat(A))) return null;                     // (she starts in the approach)
  // HER OWN ROUTE, sampled: each sample's distance along it and its direction
  const cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i].e - path[i - 1].e, path[i].n - path[i - 1].n));
  const Lown = cum[cum.length - 1], smp = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], L = Math.hypot(b.e - a.e, b.n - a.n);
    if (!(L > 0)) continue;
    const u = { e: (b.e - a.e) / L, n: (b.n - a.n) / L }, n = Math.max(1, Math.ceil(L / (c / 2)));
    for (let k = 1; k <= n; k++) smp.push({ p: { e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n }, s: cum[i - 1] + L * k / n, u, i });
  }
  // ITS ENDS: where its distance along it peaks, clear of the edge of the water read
  const box = opts.chart && opts.chart.box ? (() => { const a = frame.toEN({ lat: opts.chart.box.S, lon: opts.chart.box.W }),
    b = frame.toEN({ lat: opts.chart.box.N, lon: opts.chart.box.E }); return { x0: a.e, y0: a.n, x1: b.e, y1: b.n }; })() : null;
  const rT = Math.max(1, Math.ceil(P.TIP_M / c)), tips = [];
  for (let q = 0; q < W * H; q++) {
    const d = D[q];
    if (!Number.isFinite(d) || d < P.MIN_GAIN_M) continue;
    const i = q % W, j = (q - i) / W;
    let peak = true;
    for (let jj = Math.max(0, j - rT); jj <= Math.min(H - 1, j + rT) && peak; jj++)
      for (let ii = Math.max(0, i - rT); ii <= Math.min(W - 1, i + rT); ii++) if (D[jj * W + ii] > d && Number.isFinite(D[jj * W + ii])) { peak = false; break; }
    if (!peak) continue;
    const p = at(q);
    // (the edge of the channels this asked of: one beyond PAD_M of her way was not read into it)
    if (p.e - (bx0 - P.PAD_M) < P.EDGE_M || bx1 + P.PAD_M - p.e < P.EDGE_M || p.n - (by0 - P.PAD_M) < P.EDGE_M || by1 + P.PAD_M - p.n < P.EDGE_M) continue;
    const edge = !!box && (p.e - box.x0 < P.READ_EDGE_M || box.x1 - p.e < P.READ_EDGE_M || p.n - box.y0 < P.READ_EDGE_M || box.y1 - p.n < P.READ_EDGE_M);
    tips.push({ q, d, p, edge });
  }
  // (an end is the farthest of the approach for END_M round it, with open water past it)
  const rE = Math.ceil(P.END_M / c), rE2 = (P.END_M / c) ** 2;
  for (let k = tips.length - 1; k >= 0; k--) {
    const t = tips[k], i = t.q % W, j = (t.q - i) / W;
    let top = true;
    for (let jj = Math.max(0, j - rE); jj <= Math.min(H - 1, j + rE) && top; jj++)
      for (let ii = Math.max(0, i - rE); ii <= Math.min(W - 1, i + rE); ii++)
        if ((ii - i) ** 2 + (jj - j) ** 2 <= rE2 && D[jj * W + ii] > t.d && Number.isFinite(D[jj * W + ii])) { top = false; break; }
    if (!top) tips.splice(k, 1);
  }
  const back = (q, m) => { let d0 = D[q], u = q; while (par[u] >= 0 && d0 - D[par[u]] < m) u = par[u]; return u; };
  const inNet = (p) => { const q = cellOf(p); return q >= 0 && g[q] === 1; };
  for (let k = tips.length - 1; k >= 0; k--) {
    const t = tips[k], u = at(back(t.q, 100)), L = Math.hypot(t.p.e - u.e, t.p.n - u.n);
    if (!(L > 0)) { tips.splice(k, 1); continue; }
    const o = { e: (t.p.e - u.e) / L, n: (t.p.n - u.n) / L };
    for (let d = 2 * c; d <= P.BEYOND_M; d += c / 2) if (Number.isFinite(Dat({ e: t.p.e + o.e * d, n: t.p.n + o.n * d }))) { tips.splice(k, 1); break; }
  }
  // (a one-way lane - never part of the approach - or a scheme's separation zone: where the approach goes on as a
  //  scheme's lanes, its piece there is no end. A two-way route left out of the approach - one holding a charted
  //  channel, whose channel is in it - is not asked: the channel's end in it stands.)
  const lanes = [...((ko && ko.routes) || []).filter((r) => r.oneWay), ...((ko && ko.sepZones) || [])];
  const inLane = (p) => lanes.some((r) => inBB(p, r.bb, 0) && pinp(p, r.ring));
  tips.sort((a, b) => b.d - a.d);
  const ends = [];
  for (const t of tips) if (!ends.some((u) => Math.hypot(u.p.e - t.p.e, u.p.n - t.p.n) < P.GROUP_M)) ends.push(t);
  if (!ends.length) return null;
  // EACH END: the channel's middle IN_M in from it, the way in along it, a point LEAD_M outside it, the approach's line
  // from there to her destination, and where her own route runs along that line (its splice)
  const dAZ = Math.hypot(A.e - Z.e, A.n - Z.n), cap = Math.max(CF.DETOUR * Lown, Lown + CF.DETOUR_MIN_M);
  const cosS = Math.cos(P.SPLICE_DEG * Math.PI / 180), kAhead = Math.max(1, Math.round(100 / c));
  let best = null, refused = null;
  const read = [];                                              // (ends past the water read that would be joined)
  for (const t of ends) {
    const m0 = back(t.q, P.IN_M), m1 = back(m0, 100);
    if (m1 === m0) continue;
    const a0 = at(m0), a1 = at(m1), L = Math.hypot(a1.e - a0.e, a1.n - a0.n) || 1, v = { e: (a1.e - a0.e) / L, n: (a1.n - a0.n) / L };
    const w = { e: v.n, n: -v.e };
    const across = (s) => { let d = 0; while (d < P.ACROSS_MAX_M && inNet({ e: a0.e + w.e * s * (d + c / 2), n: a0.n + w.n * s * (d + c / 2) })) d += c / 2; return d; };
    const dp = across(1), dm = across(-1);
    let Q = { e: a0.e + w.e * (dp - dm) / 2, n: a0.n + w.n * (dp - dm) / 2 };
    if (!Number.isFinite(Dat(Q))) Q = a0;
    // NOTHING PAST IT BUT WATER: no one-way lane or separation zone across the end's whole width within BEYOND_M on (the
    // end's peak can be a corner, and a line on from it miss a lane square across the end)
    let goesOn = false;
    for (let d = c / 2; d <= P.BEYOND_M && !goesOn && lanes.length; d += c / 2)
      for (let s = -dm; s <= dp && !goesOn; s += c / 2) goesOn = inLane({ e: a0.e - v.e * (P.IN_M + d) + w.e * s, n: a0.n - v.n * (P.IN_M + d) + w.n * s });
    if (goesOn) continue;
    const DQ = Dat(Q);
    if (!(DQ >= P.MIN_GAIN_M)) continue;
    // ON HER WAY: no farther from her destination than her start is (never back out to sea for it), and nearer her start
    // than her destination is (never past it, up a river beyond her berth)
    if (Math.hypot(Q.e - Z.e, Q.n - Z.n) > dAZ || !(Math.hypot(Q.e - A.e, Q.n - A.n) < dAZ)) continue;
    // NOT ACROSS IT: her straight way to the point outside the end runs no more than ACROSS_M inside the approach (an end
    // on its far side is one she would cross it for, and turn back down it from)
    const o0 = { e: Q.e - v.e * (P.IN_M + P.LEAD_M), n: Q.n - v.n * (P.IN_M + P.LEAD_M) }, L0 = Math.hypot(o0.e - A.e, o0.n - A.n);
    let acrossM = 0;
    for (let k = 1, n0 = Math.max(1, Math.ceil(L0 / (c / 2))); k < n0; k++)
      if (Number.isFinite(Dat({ e: A.e + (o0.e - A.e) * k / n0, n: A.n + (o0.n - A.n) * k / n0 }))) acrossM += L0 / n0;
    if (acrossM > P.ACROSS_M) continue;
    const line = [{ e: Q.e, n: Q.n, d: DQ }];
    for (let u = cellOf(Q); u >= 0; u = par[u]) line.push({ ...at(u), d: D[u] });
    let sp = null;
    for (const x of smp) {
      if (!Number.isFinite(Dat(x.p))) continue;
      let bk = -1, bd = P.SPLICE_M;
      for (let k = 0; k < line.length; k++) { const d = Math.hypot(line[k].e - x.p.e, line[k].n - x.p.n); if (d <= bd) { bd = d; bk = k; } }
      if (bk < 0) continue;
      const k2 = Math.min(line.length - 1, bk + kAhead), lx = line[k2].e - line[bk].e, ly = line[k2].n - line[bk].n, ll = Math.hypot(lx, ly);
      if (ll > 0 && (lx * x.u.e + ly * x.u.n) / ll < cosS) continue;
      sp = { x, d: line[bk].d };
      break;
    }
    const DS = sp ? sp.d : 0, gain = DQ - DS;
    if (!(gain >= P.MIN_GAIN_M)) continue;                     // (her own route joins it near enough the end already)
    if (t.edge) {                                               // (past the water read: read it first, if it is not too far -
      // the END handed back, which the edge was asked of: read round it, it is READ_EDGE_M inside the water read)
      if (Math.hypot(Q.e - A.e, Q.n - A.n) + gain + (sp ? Lown - sp.x.s : 0) <= cap) read.push(frame.fromEN(t.p.e, t.p.n));
      continue;
    }
    let Qo = null;
    for (const lead of [P.LEAD_M, P.LEAD_M / 2, 0]) {
      const o = { e: Q.e - v.e * (P.IN_M + lead), n: Q.n - v.n * (P.IN_M + lead) };
      if (clearanceM(o, ko, clr + 1) >= clr && legClearEN(o, Q, ko, clr)) { Qo = o; break; }
    }
    if (!Qo) continue;
    const out = Math.hypot(Qo.e - A.e, Qo.n - A.n), len = out + Math.hypot(Q.e - Qo.e, Q.n - Qo.n) + gain + (sp ? Lown - sp.x.s : 0);
    if (len > cap) { if (!refused) refused = { why: 'too long', at: frame.fromEN(Q.e, Q.n), m: gain }; continue; }
    const cost = CF.OUT_COST * out + gain;
    if (!best || cost < best.cost) best = { cost, Q, Qo, DQ, gain, line, sp };
  }
  // (an end past the water read that would be joined is the one said where none in it was: it is the farther out)
  const said = (r) => (!read.length ? r : r && r.path ? { ...r, read } : { why: 'end unread', at: read[0], m: 0, read });
  if (!best) return said(refused);
  // THE WAY UP IT, string-pulled inside it, every leg clear and with any lane's flow, to her own route where it runs along
  // it (from SPLICE_BACK_M short of there) - or to her destination
  const legOk = (a, b) => legClearEN(a, b, ko, clr) && !(ko.flow && !flowLegClear(a, b, ko.flow));
  const inside = (a, b) => { const n = Math.max(1, Math.ceil(Math.hypot(b.e - a.e, b.n - a.n) / (c / 2)));
    for (let k = 1; k < n; k++) if (!inNet({ e: a.e + (b.e - a.e) * k / n, n: a.n + (b.n - a.n) * k / n })) return false; return true; };
  const { line, sp } = best;
  let kEnd = line.length - 1;
  if (sp) { kEnd = 0; for (let k = 0; k < line.length; k++) if (line[k].d >= sp.d + P.SPLICE_BACK_M) kEnd = k; }
  const pts = [...line.slice(0, kEnd + 1), sp ? sp.x.p : Z];
  const up = [pts[0]];
  for (let i = 0; i < pts.length - 1;) {
    let j = i + 1;
    while (j + 1 < pts.length && (j + 1 === pts.length - 1 || inside(pts[i], pts[j + 1])) && legOk(pts[i], pts[j + 1])) j++;
    if (!legOk(pts[i], pts[j])) return said({ why: 'blocked', at: frame.fromEN(pts[i].e, pts[i].n), m: best.gain });
    up.push(pts[j]); i = j;
  }
  const g1 = opts.search ? opts.search(frame.fromEN(A.e, A.n), frame.fromEN(best.Qo.e, best.Qo.n)) : null;
  if (!g1 || !g1.length) return said({ why: 'blocked', at: frame.fromEN(best.Qo.e, best.Qo.n), m: best.gain });
  const ll = (p) => frame.fromEN(p.e, p.n);
  const rest = sp ? path.slice(sp.x.i).map(ll) : [];
  const way = [pathLL[0], ...g1, ...up.map(ll), ...rest];
  // (the cap asked again of the way the search found: the straight line to the end was the least that way could be)
  let wayM = 0;
  for (let i = 1; i < way.length; i++) { const a = frame.toEN(way[i - 1]), b = frame.toEN(way[i]); wayM += Math.hypot(b.e - a.e, b.n - a.n); }
  if (wayM > cap) return said({ why: 'too long', at: ll(best.Q), m: best.gain });
  return said({ path: way, at: ll(best.Q), m: best.gain, outM: best.DQ,
                skip: [{ e: best.Qo.e, n: best.Qo.n, r: P.LEAD_M + P.IN_M + 50 }] });
}

// ── THE WORDS (the Go-To, RTH and transit banners; the Intent card) ─────────────────────────────────────────────────
// `cf` is a plan's `channel`: {taken, refused, gainM, dLenM}, every passage leg's together - `gainM` how much more of
// the route that ships lies in a charted channel than the route that ships with channel first OFF, `dLenM` how much
// longer it is (both measured on routes that were planned: passage.js channelFirstPass, against her own route on the
// same leg - what a stretch is JUDGED on - and, where open water first's leg was used and the buoys could leave another
// leg standing without it, measured again by channelGainShipped against the plan as it ships with channel first off).
//   ⚠ WHAT IS SAID IS WHAT SHIPPED. The banner used to give the stretch as it was LAID - how much of her route ran
// beside the channel, and the laid stretch's own length against the stretch it replaced - and the stages after it had
// their say on both: a Go-To at Boston said "360 m shorter" of a route 1.7 km longer than her own, one at Salem "170 m
// longer" of a route 147 m shorter, and one "1.02 km brought into the channel" of a route that was her own to the
// meter (the review, 2026-12-03).
const CF_KEPT = {
  'no gain': 'not on her way',
  'no more': 'the route it came to is no more in the charted channel than her own',
  'too long': 'too long a way round',
  blocked: 'no clear way into it',
  'no room': 'no room to bring her into it',
  mark: 'it would leave a buoy on its wrong hand that her own route keeps',
  berth: 'it would pass an offshore buoy inside its berth, which her own route does not',
  danger: 'it would pass a danger closer than her own route does',
  turn: 'it would turn her sharply where her own route does not',
  shallow: 'it would take her through more shallow water outside the channel than her own route',
  unread: 'it would take her beyond the water the chart was read over',
};
// (an approach's seaward end not joined: approachEntry's own causes; the rest are channelShipFault's, as above - its
//  "unread" too, the route the entry came to running past the water read)
const CF_ENTRY_KEPT = { ...CF_KEPT, 'end unread': 'its end lies past the water the chart was read over' };
const cfShipped = (cf, f) => {
  const g = cf && cf.gainM, d = cf && cf.dLenM;
  const where = ((cf && cf.taken) || []).some((x) => x.entry) ? 'charted channels' : 'the charted channel beside it';
  return (Number.isFinite(g) && g > 0 ? f(g) + ' more of her route in ' + where : 'her route brought into ' + where)
    + (Number.isFinite(d) && Math.abs(d) >= 50 ? ', ' + f(Math.abs(d)) + (d > 0 ? ' longer' : ' shorter') : '');
};
// (the approaches joined at their seaward ends: how far out along each she joined it - `outM`, measured along it)
const cfJoined = (e, f) => (e.length === 1 ? 'joined the charted approach at its seaward end, ' + f(e[0].outM) + ' out along it'
                                            : 'joined ' + e.length + ' charted approaches at their seaward ends');
/** The banner's words: nothing unless a stretch was brought into a channel. `fmt` formats meters (the page's fmtDist). */
export function channelNote(cf, fmt) {
  const f = fmt || ((m) => Math.round(m) + ' m'), t = (cf && cf.taken) || [], e = t.filter((x) => x.entry);
  if (!t.length) return '';
  return 'channel first: ' + (e.length ? cfJoined(e, f) + ' - ' : '') + cfShipped(cf, f);
}
/** The Intent card's lines: what was brought into a channel, and each stretch beside one that was left, and why - and
 *  the approach joined at its seaward end, or not and why (`entry`: approachEntry, passage.js channelFirstPass). */
export function channelWhy(cf, fmt) {
  const f = fmt || ((m) => Math.round(m) + ' m'), all = (cf && cf.taken) || [], rAll = (cf && cf.refused) || [];
  const e = all.filter((x) => x.entry), t = all.filter((x) => !x.entry), re = rAll.filter((x) => x.entry), r = rAll.filter((x) => !x.entry);
  const out = [];
  if (e.length) out.push({ t: 'lane', s: 'channel first: ' + cfJoined(e, f) + (t.length ? '' : ' - ' + cfShipped(cf, f)) });
  if (t.length)
    out.push({ t: 'lane', s: 'channel first: ' + f(t.reduce((s, x) => s + x.m, 0)) + ' of her route ran beside a charted channel, up to '
      + f(Math.max(...t.map((x) => x.offM))) + ' outside it, and was brought into it - ' + cfShipped(cf, f) });
  if (re.length)
    out.push({ t: 'route', s: 'channel first: ' + (re.length === 1 ? "the charted approach's seaward end" : re.length + " charted approaches' seaward ends")
      + ' not joined - ' + [...new Set(re.map((x) => CF_ENTRY_KEPT[x.why] || x.why))].join('; ') });
  if (r.length)
    out.push({ t: 'route', s: 'channel first: ' + r.length + ' stretch' + (r.length === 1 ? '' : 'es') + ' beside a charted channel left as routed - '
      + [...new Set(r.map((x) => CF_KEPT[x.why] || x.why))].join('; ') });
  return out;
}
