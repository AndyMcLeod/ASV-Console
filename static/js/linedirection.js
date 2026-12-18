// static/js/linedirection.js - the line direction that gives a bounded survey its shortest total path.
//
// A survey area is covered by parallel lines one spacing apart, and the vessel flies them back and forth. The length of
// line it takes to cover an area is close to the area divided by the spacing whatever the direction of the lines. What
// changes with the direction is everything else: how many lines there are, so how many turns; how many separate
// stretches of water the lines are cut into, so how many hops between them; and how much water is lost at the line
// ends. For an area that is not convex, or one with islands and shoals in it, the difference is several percent of the
// whole path and often more.
//
// WHAT IS KNOWN. Sweeping a region back and forth, one obstacle-free cell at a time, is the boustrophedon cellular
// decomposition of Choset (2000). Huang (2001) showed that the cost that the direction controls is the number of turns,
// that the number of turns is proportional to the width of the region measured across the lines (its "altitude"), and
// that for a convex polygon the least altitude is always found with the lines parallel to one of its edges. No such
// closed form holds for an area that is not convex, has holes, and is cut again by a chart, where the path also depends
// on the order the cells are flown in. Galceran and Carreras (2013) survey the methods; the common practical answer is
// the one taken here, which is to lay the pattern at every candidate direction and measure it.
//
//   H. Choset, "Coverage of Known Spaces: The Boustrophedon Cellular Decomposition," Autonomous Robots 9(3),
//     pp. 247-253, 2000.
//   W. H. Huang, "Optimal Line-sweep-based Decompositions for Coverage Algorithms," Proc. IEEE International
//     Conference on Robotics and Automation (ICRA), vol. 1, pp. 27-32, 2001.
//   E. Galceran and M. Carreras, "A survey on coverage path planning for robotics," Robotics and Autonomous Systems
//     61(12), pp. 1258-1276, 2013.
//
// WHAT THIS MODULE DOES. For each whole degree of line direction it takes the lines the page would draw, cuts them where
// Punch Out would cut them, orders them with the console's own boustrophedon ordering (passage.js regionOrder), and
// adds up the lines, the turns and the hops. It is an ESTIMATE of the punch, made to rank the directions: the chart is
// read from a grid rather than tested exactly, every turn is taken as the first shape the punch tries, and a hop round
// charted water is taken as a half circle round it. Punch Out remains the only maker of the plan.
//
// WHAT IS MINIMIZED. Not the path alone. A direction can be shorter only because it covers less: every run loses half a
// spacing at each end to the turn, and a run under the hull's minimum line is dropped, so a direction that cuts the
// water into many short runs flies less line and leaves more water uncovered. Each direction is therefore charged, on
// top of its path, for the water it leaves out (directionCostM): twice the length of line it would take to cover it.
// Twice, because once is not enough. Charged at exactly its line, a narrow arm of the area dropped whole costs the same
// as the arm covered by long lines and saves their few turns, so the search would drop it. Water left out has to be
// made good on another day, with a transit to it and turns of its own, and that costs more than covering it in passing.
//
// Pure: no DOM and no page state. The page (asv.html, dirShortestAsk) supplies the lines at a direction and the chart's
// grid, and acts on the answer. tests/line_direction.js
import { distTo, azTo } from "./geodesy.js";
import { ringGrid } from "./geometry.js";
import { regionOrder } from "./passage.js";
import { shortenSeg, teardropTurn } from "./core_turns.js";

/** The step between the line directions searched, degrees. The card's Direction field reads whole degrees. */
export const DIRECTION_STEP_DEG = 1;
/**
 * The direction on the card is kept unless another costs less by more than this share. The estimate is not good to a
 * fraction of a percent, and without this two directions of nearly equal cost would hand the pattern back and forth
 * every time a setting moved: the lines at 91 and at 269 degrees are the same lines but two degrees apart.
 */
export const KEEP_WITHIN_SHARE = 0.005;
/** Water a direction leaves uncovered is charged at this many times the line it would take to cover it. */
export const UNCOVERED_LINE_FACTOR = 2;
/** About how many points the water to be covered is sampled at. */
export const COVER_SAMPLE_TARGET = 20000;
/** The most cells in the chart's grid; a larger area is gridded more coarsely. */
export const CHART_GRID_MAX_CELLS = 2.5e6;

// The four numbers below restate the punch's own joining rule (asv.html punchOut, the pair loop), which decides whether
// two consecutive runs are joined by a generated turn or by a hop. They are restated because the punch holds them as
// literals inside one long function; tests/line_direction.js reads the page's source and fails if they come apart.
/** Two runs are a reversal when their headings are within this many degrees of opposite. */
export const REVERSAL_WITHIN_DEG = 50;
/** A turn may bridge a gap of this many line spacings (the punch's GAP_LINES + 0.6). */
export const TURN_GAP_SPACINGS = 4.6;
/** The slack, meters, the punch adds to that gap. */
export const TURN_GAP_SLACK_M = 3;
/** The half-distance between two run ends, meters, past which no turn is generated (core_turns.js MAX_HALF_M). */
export const TURN_MAX_HALF_M = 60;

const DEG_TO_RAD = Math.PI / 180;
/** A frame that is the plane itself, for asking core_turns.js the length of a turn between two points in meters. */
const PLANE_ITSELF = { toEN: (point) => point, fromEN: (e, n) => ({ e, n }) };

/**
 * An empty grid of the chart over a box of the plane, for the page to burn the chart's keep-outs into.
 *   boxEN  - {e0, n0, e1, n1}, meters in the frame the keep-outs are in
 *   cellM  - the cell asked for; made coarser if the box would take more than CHART_GRID_MAX_CELLS
 * Returns {widthCells, heightCells, originE, originN, cellM, blocked, channelOf}: `blocked` one byte a cell, set where
 * a survey line may not run; `channelOf` one number a cell, 0 where no navigation channel is charted and otherwise the
 * channel's number (stampChannels).
 */
export function chartGrid(boxEN, cellM) {
  const spanE = Math.max(1, boxEN.e1 - boxEN.e0), spanN = Math.max(1, boxEN.n1 - boxEN.n0);
  const cell = Math.max(cellM > 0 ? cellM : 1, Math.sqrt(spanE * spanN / CHART_GRID_MAX_CELLS));
  const widthCells = Math.floor(spanE / cell) + 2, heightCells = Math.floor(spanN / cell) + 2;
  return { widthCells, heightCells, originE: boxEN.e0, originN: boxEN.n0, cellM: cell,
           blocked: new Uint8Array(widthCells * heightCells), channelOf: null };
}

/** The index of the grid cell a point of the plane lies in, or -1 outside the grid. */
function cellIndex(grid, e, n) {
  const column = Math.floor((e - grid.originE) / grid.cellM), row = Math.floor((n - grid.originN) / grid.cellM);
  if (column < 0 || row < 0 || column >= grid.widthCells || row >= grid.heightCells) return -1;
  return row * grid.widthCells + column;
}

/**
 * Number the cells of each charted navigation channel, for the rule that a survey line crossing a channel loses its
 * coverage inside it (routing.js channelSpanKeepouts). `channelRings` are the channels' outlines in the grid's plane,
 * each [{e, n}, ...]. A cell is in a channel when its center is inside the outline, the even-odd rule the punch's own
 * test uses; where two outlines overlap the later one's number stands.
 */
export function stampChannels(grid, channelRings) {
  if (!channelRings || !channelRings.length) { grid.channelOf = null; return grid; }
  const channelOf = new Uint16Array(grid.widthCells * grid.heightCells);
  channelRings.forEach((ring, channelIndex) => {
    for (let row = 0; row < grid.heightCells; row++) {
      // The crossings of this row's center line with the outline's edges, west to east: the cells between the first
      // and second crossing are inside, between the second and third outside, and so on.
      const rowN = grid.originN + (row + 0.5) * grid.cellM, crossingsE = [];
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[j], b = ring[i];
        if ((a.n > rowN) !== (b.n > rowN)) crossingsE.push(a.e + (b.e - a.e) * (rowN - a.n) / (b.n - a.n));
      }
      crossingsE.sort((p, q) => p - q);
      for (let k = 0; k + 1 < crossingsE.length; k += 2) {
        const first = Math.max(0, Math.ceil((crossingsE[k] - grid.originE) / grid.cellM - 0.5));
        const last = Math.min(grid.widthCells - 1, Math.floor((crossingsE[k + 1] - grid.originE) / grid.cellM - 0.5));
        for (let column = first; column <= last; column++) channelOf[row * grid.widthCells + column] = channelIndex + 1;
      }
    }
  });
  grid.channelOf = channelOf;
  return grid;
}

/**
 * The water the survey is to cover, as points on a square lattice: inside the area, outside its holes, and clear of the
 * chart's keep-outs. Water inside a navigation channel is counted, so a direction whose lines cross the channel and
 * lose it is charged for it. Returns {pointsEN: Float64Array of e, n pairs, areaM2: the water one point stands for}.
 */
export function coverSamples(areaRingEN, holeRingsEN, grid, targetCount = COVER_SAMPLE_TARGET) {
  let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
  for (const corner of areaRingEN) {
    e0 = Math.min(e0, corner.e); e1 = Math.max(e1, corner.e); n0 = Math.min(n0, corner.n); n1 = Math.max(n1, corner.n);
  }
  const insideArea = ringGrid(areaRingEN), insideHoles = (holeRingsEN || []).map((ring) => ringGrid(ring));
  const stepM = Math.max(0.5, Math.sqrt(Math.max(1, (e1 - e0) * (n1 - n0)) / Math.max(1, targetCount)));
  const points = [];
  for (let e = e0 + stepM / 2; e < e1; e += stepM) {
    for (let n = n0 + stepM / 2; n < n1; n += stepM) {
      const point = { e, n };
      if (!insideArea.inside(point) || insideHoles.some((hole) => hole.inside(point))) continue;
      const cell = grid ? cellIndex(grid, e, n) : -1;
      if (cell >= 0 && grid.blocked[cell]) continue;
      points.push(e, n);
    }
  }
  return { pointsEN: Float64Array.from(points), areaM2: stepM * stepM };
}

/**
 * Cut a direction's lines where Punch Out would cut them against the chart: out of the keep-outs, and out of every
 * navigation channel that one of the lines crosses from side to side.
 *   lines - the lines as the page draws them at this direction, already cut to the area: [[{lat, lon}, {lat, lon}], ...]
 *   frame - the plane the grid is in: {toEN({lat, lon}) -> {e, n}}
 *   grid  - chartGrid's, burned by the page; null for no chart, and then the lines come back as they are
 * Returns the runs, [[{lat, lon}, {lat, lon}], ...], each pointing the way its line was handed in.
 */
export function chartRuns(lines, frame, grid) {
  if (!grid) return lines.map((line) => [line[0], line[1]]);
  const walks = lines.map((line) => {
    const startEN = frame.toEN(line[0]), endEN = frame.toEN(line[1]);
    const lengthM = Math.hypot(endEN.e - startEN.e, endEN.n - startEN.n);
    return { line, startEN, endEN, lengthM, steps: Math.max(1, Math.ceil(lengthM / grid.cellM)) };
  });
  const cellAt = (walk, step) => cellIndex(grid, walk.startEN.e + (walk.endEN.e - walk.startEN.e) * step / walk.steps,
                                           walk.startEN.n + (walk.endEN.n - walk.startEN.n) * step / walk.steps);

  // THE CHANNEL RULE, as channelSpanKeepouts states it. A line SPANS the channels when it runs from outside them, into
  // one, and out again; adjoining channel outlines count as one water, so passing from one into the next is no
  // crossing. Every channel a spanning line touches is closed to the coverage of every line. A survey whose lines stay
  // inside a channel closes nothing: surveying a channel is an ordinary thing to be asked for.
  const closedChannels = new Set();
  if (grid.channelOf) {
    for (const walk of walks) {
      let seenOutside = false, enteredAfterOutside = false, leftAfterInside = false, insideNow = false;
      const touched = new Set();
      for (let step = 0; step <= walk.steps; step++) {
        const cell = cellAt(walk, step), channel = cell >= 0 ? grid.channelOf[cell] : 0;
        if (channel) { if (seenOutside) enteredAfterOutside = true; insideNow = true; touched.add(channel); }
        else { if (insideNow) leftAfterInside = true; seenOutside = true; insideNow = false; }
      }
      if (enteredAfterOutside && leftAfterInside) touched.forEach((channel) => closedChannels.add(channel));
    }
  }

  const runs = [];
  for (const walk of walks) {
    if (walk.lengthM < 1) continue;                       // (clipLine's own floor: a line under a meter makes no run)
    const pointAt = (step) => {
      const share = step / walk.steps;
      return { lat: walk.line[0].lat + (walk.line[1].lat - walk.line[0].lat) * share,
               lon: walk.line[0].lon + (walk.line[1].lon - walk.line[0].lon) * share };
    };
    let runStart = -1;
    for (let step = 0; step <= walk.steps + 1; step++) {
      let clear = false;
      if (step <= walk.steps) {
        const cell = cellAt(walk, step);
        clear = cell < 0 || (!grid.blocked[cell] && !(grid.channelOf && closedChannels.has(grid.channelOf[cell])));
      }
      if (clear) { if (runStart < 0) runStart = step; }
      else if (runStart >= 0) { if (step - 1 > runStart) runs.push([pointAt(runStart), pointAt(step - 1)]); runStart = -1; }
    }
  }
  return runs;
}

/** The length, meters, of the turn the punch tries first between two run ends `lateralM` apart across the lines: a half
 *  circle where half the offset is a radius the hull can hold, else a teardrop at the hull's own radius. */
function reversalLengthM(lateralM, turnRadiusM, lengthsKept) {
  const key = Math.round(lateralM * 20);                      // to 5 cm: the lengths differ by less than that across it
  if (lengthsKept.has(key)) return lengthsKept.get(key);
  const turn = teardropTurn({ e: 0, n: 0 }, { e: lateralM, n: 0 }, 0, 180, PLANE_ITSELF,
                            { minR: turnRadiusM, maxHalfM: Infinity });
  let lengthM = lateralM;                                     // (a shape that declines: the straight join's length)
  if (turn.pts) {
    lengthM = 0;
    let previous = { e: 0, n: 0 };
    for (const point of [...turn.pts, { e: lateralM, n: 0 }]) {
      lengthM += Math.hypot(point.e - previous.e, point.n - previous.n);
      previous = point;
    }
  }
  lengthsKept.set(key, lengthM);
  return lengthM;
}

/** Along the straight join from one run's end to the next run's start: how much of it lies in charted keep-out, meters,
 *  and how much of that is the feature itself once the standoff the grid was burned at is taken off each stretch. */
function chartAcrossJoin(fromEN, toEN, grid, standoffM) {
  const lengthM = Math.hypot(toEN.e - fromEN.e, toEN.n - fromEN.n);
  if (!grid || lengthM < grid.cellM) return { blockedM: 0, featureM: 0 };
  const steps = Math.ceil(lengthM / grid.cellM), stepM = lengthM / steps;
  let blockedM = 0, featureM = 0, stretchM = 0;
  for (let step = 0; step <= steps + 1; step++) {
    const cell = step <= steps ? cellIndex(grid, fromEN.e + (toEN.e - fromEN.e) * step / steps,
                                           fromEN.n + (toEN.n - fromEN.n) * step / steps) : -1;
    if (cell >= 0 && grid.blocked[cell]) stretchM += stepM;
    else if (stretchM > 0) { blockedM += stretchM; featureM += Math.max(0, stretchM - 2 * standoffM); stretchM = 0; }
  }
  return { blockedM, featureM };
}

/**
 * The path Punch Out would make of a direction's runs, estimated: the runs in the order the console flies them, each
 * shortened for its turns, and the turn or hop between each pair.
 *   runs - chartRuns' result
 *   o    - {frame, directionDeg, spacingM, minLineM, turnRadiusM, leadInM, leadOutM, bufferM, standoffM, grid,
 *           turnLengths: a Map kept between calls}
 * Returns {pathM, linesM, joinsM, runCount, turnCount, hopCount, coverRuns}; `coverRuns` are the stretches of line that
 * count as coverage, which leave out the leads.
 */
export function pathEstimate(runs, o) {
  const spacingM = o.spacingM, frame = o.frame;
  const ordered = regionOrder(runs, frame, o.directionDeg, spacingM, () => true).ordered;
  // Each run gives up a margin at both ends, so the vessel is settled on the line before the coverage starts and has
  // room to turn after it; a run left under a meter, or under the hull's minimum line, is not flown (punchOut).
  const turnMarginM = Math.max(2, spacingM * 0.5), minLineM = o.minLineM > 0 ? o.minLineM : 0;
  const coverRuns = ordered.map((run) => shortenSeg(run[0], run[1], turnMarginM, distTo))
    .filter((run) => { const lengthM = distTo(run[0], run[1]); return lengthM > 1 && lengthM >= minLineM; });

  const leadInM = Math.max(0, o.leadInM || 0), leadOutM = Math.max(0, o.leadOutM || 0);
  const leadSlackM = Math.max(leadInM, leadOutM);
  const turnMaxHalfM = Math.max(TURN_MAX_HALF_M, spacingM * TURN_GAP_SPACINGS / 2 + 2);
  const turnLengths = o.turnLengths || new Map();
  // A run as it is flown: the coverage, with the lead-in before it and the lead-out after it, in the plane.
  const flown = coverRuns.map((run) => {
    const startEN = frame.toEN(run[0]), endEN = frame.toEN(run[1]);
    const lengthM = Math.hypot(endEN.e - startEN.e, endEN.n - startEN.n);
    const alongE = (endEN.e - startEN.e) / lengthM, alongN = (endEN.n - startEN.n) / lengthM;
    return { headingDeg: azTo(run[0], run[1]), alongE, alongN, lengthM: lengthM + leadInM + leadOutM,
             startEN: { e: startEN.e - alongE * leadInM, n: startEN.n - alongN * leadInM },
             endEN: { e: endEN.e + alongE * leadOutM, n: endEN.n + alongN * leadOutM } };
  });

  let linesM = 0, joinsM = 0, turnCount = 0, hopCount = 0;
  for (const run of flown) linesM += run.lengthM;
  for (let k = 0; k + 1 < flown.length; k++) {
    const from = flown[k], to = flown[k + 1];
    const gapE = to.startEN.e - from.endEN.e, gapN = to.startEN.n - from.endEN.n, gapM = Math.hypot(gapE, gapN);
    // The gap split into the part along the line just flown and the part across it. A generated turn runs the first
    // out on the line and crosses the second, which is how core_turns.js builds every reversal.
    const alongM = Math.abs(gapE * from.alongE + gapN * from.alongN);
    const acrossM = Math.abs(gapE * from.alongN - gapN * from.alongE);
    const reversal = Math.abs(((to.headingDeg - from.headingDeg + 360) % 360) - 180) < REVERSAL_WITHIN_DEG;
    const chart = chartAcrossJoin(from.endEN, to.startEN, o.grid, o.standoffM || 0);
    // Two run ends with a charted feature between them are two waters, and the punch routes a hop round the feature
    // instead of generating a turn across it.
    const twoWaters = chart.featureM > Math.max(2 * (o.bufferM || 0), spacingM);
    if (reversal && !twoWaters && acrossM < spacingM * TURN_GAP_SPACINGS + TURN_GAP_SLACK_M + leadSlackM
        && gapM <= 2 * turnMaxHalfM) {
      joinsM += alongM + reversalLengthM(acrossM, o.turnRadiusM || 0, turnLengths);
      turnCount++;
    } else {
      // A hop: straight, and where charted water lies across it, round that water. The way round a stretch of width w
      // is taken as the half circle on it, pi * w / 2, in place of w.
      joinsM += gapM + (Math.PI / 2 - 1) * chart.blockedM;
      hopCount++;
    }
  }
  return { pathM: linesM + joinsM, linesM, joinsM, runCount: flown.length, turnCount, hopCount, coverRuns };
}

/**
 * The share of the water's sample points a direction's coverage runs cover. A point is covered when it lies within half
 * a spacing of a run, measured across the lines, and between that run's two ends measured along them.
 */
export function coveredShare(coverRuns, samples, frame, lineBearingDeg, spacingM) {
  const count = samples.pointsEN.length / 2;
  if (!count) return 1;
  const alongE = Math.sin(lineBearingDeg * DEG_TO_RAD), alongN = Math.cos(lineBearingDeg * DEG_TO_RAD);
  // Each run as its place across the lines and its two ends along them, sorted by the place across.
  const strips = coverRuns.map((run) => {
    const a = frame.toEN(run[0]), b = frame.toEN(run[1]);
    const alongA = a.e * alongE + a.n * alongN, alongB = b.e * alongE + b.n * alongN;
    return { across: ((a.e + b.e) * alongN - (a.n + b.n) * alongE) / 2,
             alongFrom: Math.min(alongA, alongB), alongTo: Math.max(alongA, alongB) };
  }).sort((p, q) => p.across - q.across);
  const halfM = spacingM / 2;
  let covered = 0;
  for (let i = 0; i < count; i++) {
    const e = samples.pointsEN[2 * i], n = samples.pointsEN[2 * i + 1];
    const across = e * alongN - n * alongE, along = e * alongE + n * alongN;
    // the first strip not more than half a spacing short of the point, by bisection; then every strip up to half a
    // spacing past it
    let low = 0, high = strips.length;
    while (low < high) { const middle = (low + high) >> 1; if (strips[middle].across < across - halfM) low = middle + 1; else high = middle; }
    for (let k = low; k < strips.length && strips[k].across <= across + halfM; k++) {
      if (along >= strips[k].alongFrom && along <= strips[k].alongTo) { covered++; break; }
    }
  }
  return covered / count;
}

/**
 * What a direction is ranked by, meters: its path, plus UNCOVERED_LINE_FACTOR times the length of line it would take
 * to cover the water it leaves uncovered. A meter of line covers one spacing's width of water, so that length is the
 * uncovered water divided by the spacing.
 */
export function directionCostM(pathM, coverShare, waterM2, spacingM) {
  return pathM + UNCOVERED_LINE_FACTOR * Math.max(0, 1 - coverShare) * waterM2 / spacingM;
}

/**
 * Search the line directions for the one of least cost.
 *   o.linesAt(bearingDeg) - the page's pattern at that bearing, cut to the area: {lines, capped} or null for none
 *   o.frame, o.grid, o.samples - the plane, the chart's grid (or null) and coverSamples' points
 *   o.spacingM, o.minLineM, o.turnRadiusM, o.leadInM, o.leadOutM, o.bufferM, o.standoffM - the punch's own figures
 *   o.currentDeg - the direction on the card, measured as it is, so the answer can say what it replaces
 *   o.pause(), o.sliceMs, o.now() - hand the page back after each slice of work; o.stale() - true ends the search
 *   o.progress(done, total)
 * Returns {best, current, searched}, each of best and current {bearingDeg, pathM, coverShare, costM, runCount,
 * turnCount, hopCount, capped} - or null when the search was ended or no direction makes a run. `best` IS `current`,
 * the same object, when the direction on the card is kept.
 *
 * THE LINES AT A BEARING AND AT ITS OPPOSITE ARE THE SAME LINES. What differs is the side of the area the console
 * starts on (regionOrder takes the side from the bearing), and so the order of the cells and the hops between them.
 * Both are measured, on one cut of the lines.
 */
export async function shortestDirection(o) {
  const stepDeg = o.stepDeg || DIRECTION_STEP_DEG;
  const waterM2 = o.samples.pointsEN.length / 2 * o.samples.areaM2;
  const turnLengths = new Map();
  const now = o.now || (() => Date.now()), sliceMs = o.sliceMs || 25;
  const measure = (runs, capped, directionDeg) => {
    const path = pathEstimate(runs, { ...o, directionDeg, turnLengths });
    if (!path.runCount) return null;
    const coverShare = coveredShare(path.coverRuns, o.samples, o.frame, directionDeg, o.spacingM);
    return { bearingDeg: directionDeg, pathM: path.pathM, coverShare, runCount: path.runCount, turnCount: path.turnCount,
             hopCount: path.hopCount, capped: !!capped, costM: directionCostM(path.pathM, coverShare, waterM2, o.spacingM) };
  };
  const cutAt = (bearingDeg) => {
    const pattern = o.linesAt(bearingDeg);
    return pattern && pattern.lines.length ? { runs: chartRuns(pattern.lines, o.frame, o.grid), capped: pattern.capped } : null;
  };

  let current = null;
  if (Number.isFinite(o.currentDeg)) {
    const cut = cutAt(o.currentDeg);
    if (cut) current = measure(cut.runs, cut.capped, ((o.currentDeg % 360) + 360) % 360);
  }
  // The least cost of the directions searched; then the direction on the card stands unless that is less by more than
  // KEEP_WITHIN_SHARE of it.
  let best = null, searched = 0, sliceStarted = now();
  const total = Math.round(180 / stepDeg);
  for (let i = 0; i < total; i++) {
    const bearingDeg = i * stepDeg, cut = cutAt(bearingDeg);
    if (cut) {
      for (const directionDeg of [bearingDeg, bearingDeg + 180]) {
        const found = measure(cut.runs, cut.capped, directionDeg);
        if (found && (!best || found.costM < best.costM - 1e-6)) best = found;
      }
    }
    searched += 2;
    if (o.pause && now() - sliceStarted >= sliceMs) {
      if (o.progress) o.progress(i + 1, total);
      await o.pause();
      if (o.stale && o.stale()) return null;
      sliceStarted = now();
    }
  }
  if (current && (!best || !(best.costM < current.costM * (1 - KEEP_WITHIN_SHARE)))) best = current;
  return best ? { best, current, searched } : null;
}
