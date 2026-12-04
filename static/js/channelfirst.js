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
import { blocked, clearanceM, legClearEN } from './keepouts.js';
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
export function channelFault(A, B, frame, ko, buf, clr, vA, vAonB) {
  const bad = (x) => !x.proper || x.inside;
  const iM = (vA || []).findIndex((x, i) => bad(x) && vAonB && vAonB[i] && !bad(vAonB[i]));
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
  const dA = dense(tA);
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
  const turn = newLaneTurnAt(tB, tA);
  if (turn) return { why: 'turn', at: { e: turn.e, n: turn.n } };
  return null;
}
/** ... and only WHY: "mark", "berth", "danger", "turn" or null (channelFault's `why`). */
export function channelWorse(A, B, frame, ko, buf, clr, vA, vAonB) {
  const f = channelFault(A, B, frame, ko, buf, clr, vA, vAonB);
  return f ? f.why : null;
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
const cfShipped = (cf, f) => {
  const g = cf && cf.gainM, d = cf && cf.dLenM;
  return (Number.isFinite(g) && g > 0 ? f(g) + ' more of her route in the charted channel beside it' : 'her route brought into the charted channel beside it')
    + (Number.isFinite(d) && Math.abs(d) >= 50 ? ', ' + f(Math.abs(d)) + (d > 0 ? ' longer' : ' shorter') : '');
};
/** The banner's words: nothing unless a stretch was brought into a channel. `fmt` formats meters (the page's fmtDist). */
export function channelNote(cf, fmt) {
  const f = fmt || ((m) => Math.round(m) + ' m'), t = (cf && cf.taken) || [];
  if (!t.length) return '';
  return 'channel first: ' + cfShipped(cf, f);
}
/** The Intent card's lines: what was brought into a channel, and each stretch beside one that was left, and why. */
export function channelWhy(cf, fmt) {
  const f = fmt || ((m) => Math.round(m) + ' m'), t = (cf && cf.taken) || [], r = (cf && cf.refused) || [];
  const out = [];
  if (t.length)
    out.push({ t: 'lane', s: 'channel first: ' + f(t.reduce((s, x) => s + x.m, 0)) + ' of her route ran beside a charted channel, up to '
      + f(Math.max(...t.map((x) => x.offM))) + ' outside it, and was brought into it - ' + cfShipped(cf, f) });
  if (r.length)
    out.push({ t: 'route', s: 'channel first: ' + r.length + ' stretch' + (r.length === 1 ? '' : 'es') + ' beside a charted channel left as routed - '
      + [...new Set(r.map((x) => CF_KEPT[x.why] || x.why))].join('; ') });
  return out;
}
