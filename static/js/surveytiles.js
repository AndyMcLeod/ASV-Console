// static/js/surveytiles.js - A LARGE SURVEY AREA CUT INTO TILES OF ONE TANK EACH, and the sortie an Upload sends.
//
// The operator, 2026-12-21: "Uploads for large surveys are getting blocked because waypoints exceed 20,000. For large
// surveys develop a sub-tiling function that tiles the large survey into n tiles of a size defined by ASV fuel duration
// to include transits to and from home. This should reduce waypoint size to a value that is easily managed. In the path
// planner, allow the tiles to become new bounded areas that may be prioritized and ordered for logistical needs as
// determined by the user."
//
// WHAT A TILE IS. A part of the survey area that she can leave HOME for on a full tank, survey, and come home from with
// the reserve aboard (fuel.js RESERVE, the operator's RTH reserve) and TILING.MARGIN_FRAC of the usable fuel in hand. The
// page makes each tile a row of the Survey tab's area list (asv.html tileAreaAsked): a bounded area of its own, ordered
// and loaded as any listed area is, and added to the plan as a survey that STARTS A NEW SORTIE (sortieSplit below).
//
// HOW THE AREA IS CUT (planTiles). In a frame turned to the survey lines - t along a line, s across them - the area's
// box is cut into ROWS across the lines, each a whole number of line spacings high, so the lines of two rows never
// double at their seam, and a row may be cut into COLUMNS along the lines: a tile is a RECTANGLE in the lines' frame,
// two of its sides along the lines and two square to them (the area's own boundary apart). THE FEWEST TILES THAT ALL FIT are taken:
// every sortie is a day's work and a refueling, so one fewer is worth a line cut in two. Rows alone are tried first,
// and columns are taken only where they give fewer tiles - or where a row of TILING.MIN_LINES lines is still more than
// a tank. A cell of the grid that holds two separate parts of a concave area gives two tiles (cutKeep cuts a ring by a
// straight line into the simple rings each side of it).
//
// TILES THAT EACH FILL A TANK, LARGER NEAR HOME (fillTiles; the operator, 2026-12-25: "make larger tiles near HOME so
// fewer are needed. Try to make the tiles as square as possible and large enough to burn a full available tank prior to
// RTH"). An even grid is sized by its worst tile, the one farthest from HOME, so every nearer tile comes home with fuel
// unspent. The fill cut sizes each band of whole lines by its own distance from HOME - as high as the side of the
// square that fills a tank there - and runs each tile along the band as far as one sortie reaches. It is tried first,
// the even grid is searched for a cut of no more tiles, and of two cuts of as many tiles the squarer is taken.
//
// WHAT A TILE IS CHARGED (tileNeed), in still water, with the vessel's own burn law (fuel.js energyModel):
//   * the way out and the way back at the transit speed: HOME to the tile's nearest corner and its farthest corner to
//     HOME, straight lines. A lawnmower pattern is entered at one side and left at the other, and Inverted lets the
//     operator enter at the near one;
//   * its survey lines at the survey speed: its area, less its holes, over the line spacing;
//   * a turn a line at the turn speed: a half circle of the wider of the line spacing and the turning circle.
// It is an ESTIMATE FOR SIZING: Punch Out makes the plan, and the preflight at Start (preflight.js) walks the plan that
// was made. The margin is for what the estimate leaves out: detours round the chart's keep-outs, the hops Punch Out's
// cuts add, the current.
//
// A TILE ALSO KEEPS UNDER the pattern's line cap (asv.html MAX_SURVEY_LINES) and TILING.WPT_SHARE of the console's route
// limit (asv_console.py ROUTE_MAX_WPTS), its waypoints estimated from the waypoints a line the pattern on the card has.
//
// PURE: rings, a fuel model and speeds in; tiles, figures and words out. No DOM, no fetch, no page state.

import { legEnergy, RESERVE, reserveFracOf, reservePctSay } from "./fuel.js";
import { svOf } from "./surveys.js";

export const TILING = Object.freeze({
  /** The share of the usable fuel (the tank less its reserve) a tile leaves unspent, for what the estimate leaves out. */
  MARGIN_FRAC: 0.10,
  /** The share of the console's route limit a tile's estimated waypoints may reach: the approach, the detours and
   *  Punch Out's cuts take the rest. */
  WPT_SHARE: 0.5,
  /** The most tiles one area is cut into: as many as an area list holds (boundary_file.js AREA_LIST_MAX). An area
   *  far from HOME takes many more sorties than the tanks its lines burn, since every sortie pays the way out and back. */
  MAX_TILES: 200,
  /** The most columns a row is cut into along its lines. */
  MAX_COLS: 12,
  /** The fewest lines a row holds: below it a row is no survey, and the area is out of her range. */
  MIN_LINES: 2,
  /** Waypoints a line, where the page has no pattern to count them from: its two ends and a turn of ten points. */
  WPTS_PER_LINE: 12,
  /** A part of the area smaller than this many line spacings squared holds no line worth a sortie, and is left out. */
  SLIVER_SPACINGS2: 1,
  /** The tiles are sized for another HOME once the way out and back from the HOME of now differs from the one they
   *  were cut for by this share of what one tank gives a sortie (homeMovedShare). */
  HOME_MOVED_FRAC: 0.02,
});

const KN_MS = 0.514444;                    // knots to meters per second (fuel.js FUEL_KN_MS)
const ON_LINE_M = 1e-7;                    // a corner this near a cut is on it (cutKeep)
const fin = (x) => typeof x === "number" && Number.isFinite(x);

// ── geometry, in the lines' frame: {t, s} meters, t along a survey line and s across the lines ──────────────────────

/** A ring's signed area, m² (positive counterclockwise in t, s). */
function signedArea(ring) {
  let a = 0;
  for (let i = 0, n = ring.length; i < n; i++) { const p = ring[i], q = ring[(i + 1) % n]; a += p.t * q.s - q.t * p.s; }
  return a / 2;
}

/** Is `p` inside `ring` (even-odd)? */
function inside(ring, p) {
  let c = false;
  for (let i = 0, n = ring.length, j = n - 1; i < n; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.s > p.s) !== (b.s > p.s) && p.t < (b.t - a.t) * (p.s - a.s) / (b.s - a.s) + a.t) c = !c;
  }
  return c;
}

/**
 * THE PART OF A SIMPLE RING ON ONE SIDE OF A STRAIGHT CUT, as simple rings: `axis` "t" or "s" is the coordinate the cut
 * holds at `c`, and `greater` keeps the side where it is larger. A concave ring can leave several parts, and each is
 * returned as a ring of its own - never one ring that doubles back along the cut to join them.
 *
 * The ring's boundary on the kept side is a set of CHAINS, each entering at one crossing of the cut and leaving at
 * another. Along the cut the crossings alternate between entering and leaving the ring's inside, so sorted along it
 * they pair off, first with second, third with fourth: each pair is a stretch of the cut inside the ring, and it
 * closes the chain that ends at one of the pair onto the chain that starts at the other.
 */
export function cutKeep(ring, axis, c, greater) {
  const n = ring.length;
  if (n < 3) return [];
  const along = axis === "s" ? "t" : "s", sign = greater ? 1 : -1;
  // A CORNER ON THE CUT IS TAKEN TO THE SIDE NOT KEPT, for both sides: an edge that lies along the cut is then no part
  // of either side's ring, and two parts of the area that only that edge joins come apart. Taken to the kept side, a
  // stub and a prong either end of such an edge came back as ONE ring, joined along the seam by a strip of no width.
  const d = ring.map((p) => { const v = (p[axis] - c) * sign; return Math.abs(v) < ON_LINE_M ? -ON_LINE_M : v; });
  if (d.every((v) => v > 0)) return [ring];
  if (d.every((v) => v < 0)) return [];
  const cross = (i, j) => {
    const f = d[i] / (d[i] - d[j]), p = {};
    p[axis] = c; p[along] = ring[i][along] + (ring[j][along] - ring[i][along]) * f;
    return p;
  };
  const start = d.findIndex((v) => v < 0), chains = [];
  let cur = null;
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n, j = (i + 1) % n;
    if (d[i] < 0 && d[j] > 0) cur = [cross(i, j), ring[j]];                     // the ring comes in over the cut
    else if (d[i] > 0 && d[j] > 0) { if (cur) cur.push(ring[j]); }              // ... runs on inside
    else if (d[i] > 0 && d[j] < 0) { if (cur) { cur.push(cross(i, j)); chains.push(cur); } cur = null; }   // ... and goes out
  }
  // every chain's two ends, sorted along the cut and paired off
  const ends = [];
  chains.forEach((ch, q) => { ends.push({ q, end: 0, v: ch[0][along] }); ends.push({ q, end: 1, v: ch[ch.length - 1][along] }); });
  ends.sort((a, b) => a.v - b.v);
  const next = new Map();                    // a chain -> the chain its end is closed onto
  for (let k = 0; k + 1 < ends.length; k += 2) {
    const a = ends[k], b = ends[k + 1];
    if (a.end === 1) next.set(a.q, b.q); else if (b.end === 1) next.set(b.q, a.q);
  }
  const used = new Set(), out = [];
  for (let q0 = 0; q0 < chains.length; q0++) {
    if (used.has(q0)) continue;
    const part = [];
    for (let q = q0, guard = chains.length + 1; guard-- > 0 && !used.has(q);) {
      used.add(q); part.push(...chains[q]);
      const nx = next.get(q);
      if (nx == null || nx === q0) break;
      q = nx;
    }
    if (part.length >= 3) out.push(part);
  }
  return out;
}

/** Rings cut to the band lo <= axis <= hi. */
function band(rings, axis, lo, hi) {
  return rings.flatMap((r) => cutKeep(r, axis, lo, true)).flatMap((r) => cutKeep(r, axis, hi, false));
}

/** A ring's extent: {t0, t1, s0, s1}. */
function extent(ring) {
  let t0 = Infinity, t1 = -Infinity, s0 = Infinity, s1 = -Infinity;
  for (const p of ring) { t0 = Math.min(t0, p.t); t1 = Math.max(t1, p.t); s0 = Math.min(s0, p.s); s1 = Math.max(s1, p.s); }
  return { t0, t1, s0, s1 };
}

/** The lines' frame for a line bearing (degrees true, 0 north, clockwise): {to({e, n}) -> {t, s}, from({t, s}) -> {e, n}}. */
export function lineFrame(lineBearingDeg) {
  const r = lineBearingDeg * Math.PI / 180, ue = Math.sin(r), un = Math.cos(r), ve = Math.cos(r), vn = -Math.sin(r);
  return {
    to: (p) => ({ t: p.e * ue + p.n * un, s: p.e * ve + p.n * vn }),
    from: (p) => ({ e: p.t * ue + p.s * ve, n: p.t * un + p.s * vn }),
  };
}

/**
 * A LINE'S BEARING IN A PLANE ABOUT ANOTHER LATITUDE. The page's flat planes (geodesy.js planeFrame) scale east by the
 * cosine of their own reference latitude, so one straight line on the chart has a slightly different bearing in a plane
 * about its area's middle than in one about a corner of it: 0.2 degrees at 045 over half a degree of latitude at 42 N,
 * which is 200 m across a 50 km line. The survey lines are laid in a plane about the pattern's start corner (asv.html
 * areaPattern) and the tiles are cut in one about the area's middle, so the bearing is carried from the one to the
 * other with this, and back again when a tile's own lines are laid: the lines and the tiles' edges are then the same
 * straight lines on the chart, not lines a fraction of a degree apart.
 * `bearingDeg` true in the plane about `fromLatDeg`; returns it in the plane about `toLatDeg`, in [0, 360).
 */
export function bearingAtLat(bearingDeg, fromLatDeg, toLatDeg) {
  const r = Math.PI / 180, c0 = Math.cos(fromLatDeg * r), c1 = Math.cos(toLatDeg * r);
  // (no plane about a pole: east has no length there)
  if (!fin(bearingDeg) || !(Math.abs(fromLatDeg) < 89) || !(Math.abs(toLatDeg) < 89)) return bearingDeg;
  return (Math.atan2(Math.sin(bearingDeg * r) * c1 / c0, Math.cos(bearingDeg * r)) / r + 360) % 360;
}

/** The line direction a tile's row was cut at - {dir, lat}: the bearing, and the latitude of the plane it is true in -
 *  or null for a row that carries none (a tile listed before the rows carried it, or no tile at all). */
export function tileDirOf(row) {
  const t = row && row.tile;
  return t && fin(t.dir) && fin(t.dir_lat) && Math.abs(t.dir_lat) < 89 ? { dir: t.dir, lat: t.dir_lat } : null;
}

// ── what a tile takes ───────────────────────────────────────────────────────────────────────────────────────────────

/** The fuel she may spend on one sortie from a full tank: the tank less its floor and its reserve, in the model's unit. */
export function usableEnergy(model) { return model ? model.full - model.floor - model.reserve : NaN; }

/**
 * WHAT ONE TILE TAKES. `ring` in the lines' frame, `netM2` its area less its holes, `o`:
 *   {home {t, s}, spacingM, model, transitKn, surveyKn, turnKn, turnRadiusM, wptsPerLine}
 * Returns {lines, lineM, turnM, outM, backM, wpts, energy, transit, share, transitShare}: `share` is the fuel of the
 * whole sortie over the usable fuel, `transitShare` that of the way out and back alone.
 */
export function tileNeed(ring, netM2, o) {
  const x = extent(ring), sp = o.spacingM;
  const lines = Math.max(1, Math.ceil((x.s1 - x.s0) / sp - 1e-3));
  const lineM = Math.max(0, netM2) / sp;
  const turnM = lines * Math.PI / 2 * Math.max(sp, 2 * (o.turnRadiusM > 0 ? o.turnRadiusM : 0));
  let outM = Infinity, backM = 0;
  for (const p of ring) { const dm = Math.hypot(p.t - o.home.t, p.s - o.home.s); outM = Math.min(outM, dm); backM = Math.max(backM, dm); }
  const E = (m, kn) => legEnergy(o.model, m, kn, kn * KN_MS);
  const transit = E(outM + backM, o.transitKn);
  const energy = transit + E(lineM, o.surveyKn) + E(turnM, o.turnKn);
  const usable = usableEnergy(o.model);
  return { lines, lineM, turnM, outM, backM, wpts: Math.ceil(lines * o.wptsPerLine), energy, transit,
           share: energy / usable, transitShare: transit / usable };
}

/**
 * THE WAYPOINTS ONE LINE BRINGS TO A PLAN: its two ends, and the points of the turn that follows it. A turn is drawn
 * as an arc of points `arcStepM` apart (turns.js ARC_STEP_M), thinned so that no two are nearer than the waypoint
 * spacing floor `gapM` (turns.js thinTrack, trackGapM), so its points are that many steps apart. The turn's length is
 * tileNeed's own: a half circle across the spacing, or across twice the turn radius where that is wider.
 */
export function lineWpts(spacingM, turnRadiusM, arcStepM, gapM) {
  const step = arcStepM > 0 ? arcStepM : 3;
  const apart = step * Math.max(1, Math.ceil((gapM > 0 ? gapM : 0) / step - 1e-9));
  const turnM = Math.PI / 2 * Math.max(spacingM > 0 ? spacingM : 0, 2 * (turnRadiusM > 0 ? turnRadiusM : 0));
  return 2 + Math.ceil(turnM / apart);
}

/**
 * HOW FAR THE TILES' SIZING IS OFF SINCE HOME MOVED: the fuel of the way out and back over `movedM`, the distance
 * between the HOME the tiles were cut for and the HOME of now, as a share of what one tank gives a sortie. Every tile's
 * way out and back changes by at most this much. NaN where there is nothing to reckon it from.
 */
export function homeMovedShare(model, transitKn, movedM) {
  const usable = usableEnergy(model);
  if (!(usable > 0) || !(transitKn > 0) || !fin(movedM)) return NaN;
  return legEnergy(model, 2 * Math.max(0, movedM), transitKn, transitKn * KN_MS) / usable;
}

/** Are tiles cut for a HOME `movedM` from the HOME of now sized for another HOME (TILING.HOME_MOVED_FRAC)? */
export function tilesStale(model, transitKn, movedM) {
  return homeMovedShare(model, transitKn, movedM) >= TILING.HOME_MOVED_FRAC;
}

/** The Tiles card's sentence where the tiles are sized for another HOME. `moved`: the distance HOME moved, formatted;
 *  `again`: the area they were cut from is kept, so Tile again can cut it from the HOME of now. */
export function tilesStaleSay(moved, again) {
  return "⚠ HOME has moved " + moved + " since these tiles were cut, and each tile was sized for the way out and back from "
    + "the HOME of then. From this HOME a tile may be far less than a tank, or more than one. "
    + (again ? "Tile again cuts the area afresh from this HOME."
             : "Clear tiles, put the whole area on the Survey tab's card again, and press Tile.");
}

/** What a tile is sized to come home with, percent of the tank: the reserve, and the margin on what is above it. */
export function tileHomePct(model) {
  const r = reserveFracOf(model);
  return 100 * (r + (1 - r) * TILING.MARGIN_FRAC);
}

/** The RTH reserve a tile was sized with, percent: a tile listed before the reserve was the operator's to set carries
 *  none, and was sized with the default. */
export function tileReservePct(tile) {
  const p = tile && tile.reserve_pct;
  return fin(p) && p >= 0 && p < 100 ? p : RESERVE.DEFAULT_PCT;
}

/**
 * A TILE'S SHARE OF ONE SORTIE'S FUEL WITH THE RESERVE OF NOW. `share` was reckoned against what a tank gave a sortie when
 * the tile was cut, and that is the tank less the reserve of then: kept more back, the same tile is a larger part of what
 * is left to spend.
 */
export function tileShareNow(tile, model) {
  const then = 1 - tileReservePct(tile) / 100, now = 1 - reserveFracOf(model);
  return now > 0 ? tile.share * then / now : tile.share;
}

/**
 * ARE THE TILES SIZED FOR ANOTHER RESERVE: {kind, was}, `was` the reserve they were sized with, or null. `kind` is "over" where one of them takes more than a tile may now that more is kept back
 * (she would turn for home before its end), "under" where less is kept back and each leaves more unspent.
 * TILING.HOME_MOVED_FRAC is what the sizing may be off by, as it is for a HOME that has moved.
 */
export function tilesReserve(tiles, model) {
  if (!model || !tiles || !tiles.length) return null;
  const was = tiles.map(tileReservePct), now = 1 - reserveFracOf(model);
  const over = was.filter((p, i) => 1 - p / 100 > now && tileShareNow(tiles[i], model) > 1 - TILING.MARGIN_FRAC + TILING.HOME_MOVED_FRAC);
  if (over.length) return { kind: "over", was: Math.min(...over) };
  const least = Math.min(...was);
  return (1 - least / 100) / now < 1 - TILING.HOME_MOVED_FRAC ? { kind: "under", was: least } : null;
}

/** The Tiles card's sentence where the tiles are sized for another reserve. `kind`: tilesReserve's; `was` and `now` the two
 *  reserves, percent; `again`: as tilesStaleSay's; `tank`: tankWord's. */
export function tilesReserveSay(kind, was, now, again, tank) {
  const how = again ? "Tile again cuts the area afresh with " + now + "% kept."
                    : "Clear tiles, put the whole area on the Survey tab's card again, and press Tile.";
  return kind === "over"
    ? "⚠ The RTH reserve is " + now + "% and these tiles were sized with " + was + "%: a tile may now take more than she has to spend, "
      + "and she would turn for home before its end. " + how
    : "These tiles were sized with " + was + "% kept on arrival home, and the RTH reserve is " + now + "% now: they still fit, with "
      + "more of each " + tank + " left unspent. " + how;
}

/** Why a tile does not fit one sortie - "fuel", "lines" or "waypoints" - or "" when it does. */
export function tileOver(need, o) {
  if (need.share > 1 - TILING.MARGIN_FRAC) return "fuel";
  if (o.maxLines > 0 && need.lines > o.maxLines) return "lines";
  if (o.maxWpts > 0 && need.wpts > o.maxWpts * TILING.WPT_SHARE) return "waypoints";
  return "";
}

/** The area cut into a grid of `rows` across the lines and `cols` along them: the tiles, each with its need, and the
 *  slivers left out. */
function gridTiles(ring, holes, x, rows, cols, o) {
  const sp = o.spacingM, sSpan = x.s1 - x.s0;
  const h = Math.max(TILING.MIN_LINES, Math.ceil(sSpan / rows / sp - 1e-9)) * sp;       // a whole number of lines high
  const tiles = [], sliver = { n: 0, m2: 0 }, minM2 = TILING.SLIVER_SPACINGS2 * sp * sp;
  let rest = [ring], row = 0;
  for (let lo = x.s0; lo < x.s1 - 1e-6 && rest.length; lo += h, row++) {
    const hi = lo + h, last = hi >= x.s1 - 1e-6;
    const inRow = last ? rest : rest.flatMap((r) => cutKeep(r, "s", hi, false));
    rest = last ? [] : rest.flatMap((r) => cutKeep(r, "s", hi, true));
    if (!inRow.length) continue;
    let t0 = Infinity, t1 = -Infinity;
    for (const r of inRow) { const e = extent(r); t0 = Math.min(t0, e.t0); t1 = Math.max(t1, e.t1); }
    for (let c = 0; c < cols; c++) {
      const a = t0 + (t1 - t0) * c / cols, b = c === cols - 1 ? t1 : t0 + (t1 - t0) * (c + 1) / cols;
      const parts = cols === 1 ? inRow : band(inRow, "t", a, b);
      if (!parts.length) continue;
      const got = cellTiles(parts, { t0: a, t1: b, s0: lo, s1: Math.min(hi, x.s1) }, holes, o, row, c);
      tiles.push(...got.tiles); sliver.n += got.sliver.n; sliver.m2 += got.sliver.m2;
    }
  }
  return { tiles, sliver };
}

/** THE TILES OF ONE CELL: `parts` are the area's rings inside the box `cell` {t0, t1, s0, s1}, each a tile with its
 *  need and the holes it holds; a part too small to hold a line is a sliver, counted and left out. */
function cellTiles(parts, cell, holes, o, row, col) {
  const tiles = [], sliver = { n: 0, m2: 0 }, minM2 = TILING.SLIVER_SPACINGS2 * o.spacingM * o.spacingM;
  // the holes' parts in this cell, each taken off the part of the area it lies in
  const holeParts = holes.map((hr, hi2) => ({ hi2, parts: band(band([hr], "s", cell.s0, cell.s1), "t", cell.t0, cell.t1) }))
    .filter((q) => q.parts.length);
  for (const part of parts) {
    const gross = Math.abs(signedArea(part));
    let off = 0;
    const mine = [];
    for (const q of holeParts) for (const hp of q.parts) {
      const mid = hp.reduce((m, p) => ({ t: m.t + p.t / hp.length, s: m.s + p.s / hp.length }), { t: 0, s: 0 });
      if (parts.length === 1 || inside(part, mid) || inside(part, hp[0])) { off += Math.abs(signedArea(hp)); if (!mine.includes(q.hi2)) mine.push(q.hi2); }
    }
    const net = Math.max(0, gross - off);
    if (gross < 1e-3) continue;                 // a cut's own leavings on a seam: no part of the area
    if (net < minM2) { sliver.n++; sliver.m2 += net; continue; }
    const need = tileNeed(part, net, o);
    tiles.push({ ring: part, holes: mine, row, col, areaM2: net, ...need, over: tileOver(need, o) });
  }
  return { tiles, sliver };
}

/**
 * THE SIDE OF THE SQUARE TILE THAT FILLS A TANK at `distM` from HOME, meters: what a sortie may spend, less the way
 * there and back, is all lines and turns. A square of side L holds L / spacing lines of length L and a turn a line, so
 * its fuel is perLine * L * L / spacing + perTurn * L / spacing, solved for L. 0 where the way alone takes the tank.
 */
export function squareSideM(o, distM) {
  const E = (m, kn) => legEnergy(o.model, m, kn, kn * KN_MS), sp = o.spacingM;
  const budget = usableEnergy(o.model) * (1 - TILING.MARGIN_FRAC) - E(2 * distM, o.transitKn);
  if (!(budget > 0)) return 0;
  const perLine = E(1000, o.surveyKn) / 1000 / sp;
  const perTurn = E(1000, o.turnKn) / 1000 * Math.PI / 2 * Math.max(sp, 2 * (o.turnRadiusM > 0 ? o.turnRadiusM : 0)) / sp;
  return (-perTurn + Math.sqrt(perTurn * perTurn + 4 * perLine * budget)) / (2 * perLine);
}

/** HOW FAR FROM SQUARE A CUT'S TILES ARE: the mean, over the tiles, of the longer side of a tile's box in the lines'
 *  frame over the shorter. 1 is all squares. */
function squareness(tiles) {
  let sum = 0;
  for (const t of tiles) { const e = extent(t.ring), w = e.t1 - e.t0, h = e.s1 - e.s0; sum += Math.max(w, h) / Math.max(1e-9, Math.min(w, h)); }
  return tiles.length ? sum / tiles.length : Infinity;
}

/**
 * THE AREA CUT INTO TILES THAT EACH FILL A TANK, LARGER NEAR HOME. The area is cut across the lines into BANDS of whole
 * lines, and each band along the lines into tiles:
 *   * a band is as many lines high as the side of the square tile that fills a tank at the band's own distance from
 *     HOME (squareSideM, measured to the middle of the band), so a band near HOME is high and one far away is low;
 *   * along the band, each tile is run out from the last one's edge as far as one sortie reaches - the farthest cut at
 *     which every part of the area inside it still fits (tileOver), found by halving - so every tile but a band's last
 *     burns what a sortie may, and a tile near HOME, with a short way out and back, is longer than one far away.
 * The last band takes what is left where that is within a quarter of its height, and the last two share what is left
 * evenly where one alone would be a strip. Returns {tiles, sliver, rows, cols} - `rows` the bands, `cols` the most
 * tiles in one - or null where some tile cannot be made to fit, or the tiles pass `maxTiles`.
 */
function fillTiles(ring, holes, x, o, maxTiles) {
  const sp = o.spacingM, tMid = (x.t0 + x.t1) / 2;
  const capLines = Math.max(TILING.MIN_LINES, Math.min(o.maxLines > 0 ? o.maxLines : Infinity,
    o.maxWpts > 0 ? Math.floor(o.maxWpts * TILING.WPT_SHARE / o.wptsPerLine) : Infinity));
  const sideAt = (s) => squareSideM(o, Math.hypot(tMid - o.home.t, s - o.home.s));
  const tiles = [], sliver = { n: 0, m2: 0 };
  let rest = [ring], row = 0, cols = 0;
  for (let lo = x.s0; lo < x.s1 - 1e-6 && rest.length; row++) {
    const left = x.s1 - lo;
    // the band's height: the square's side at the band's own middle, found in two steps since the middle follows the height
    const side = sideAt(lo + sideAt(lo + sp) / 2);
    let h = Math.min(capLines, Math.max(TILING.MIN_LINES, Math.round(side / sp))) * sp;
    if (left <= h * 1.25 && left <= capLines * sp + 1e-6) h = left;                        // the last band takes the rest
    else if (left < 2 * h) h = Math.max(TILING.MIN_LINES, Math.ceil(left / 2 / sp - 1e-9)) * sp;   // ... or the last two share it
    const hi = lo + h, last = hi >= x.s1 - 1e-6;
    const inRow = last ? rest : rest.flatMap((r) => cutKeep(r, "s", hi, false));
    rest = last ? [] : rest.flatMap((r) => cutKeep(r, "s", hi, true));
    const s1 = Math.min(hi, x.s1);
    lo = hi;
    if (!inRow.length) continue;
    let t1 = -Infinity, a = Infinity;
    for (const r of inRow) { const e = extent(r); a = Math.min(a, e.t0); t1 = Math.max(t1, e.t1); }
    let todo = inRow, col = 0;
    const take = (got) => { tiles.push(...got.tiles); sliver.n += got.sliver.n; sliver.m2 += got.sliver.m2; return tiles.length <= maxTiles; };
    const fits = (got) => !got.tiles.some((t) => t.over);
    while (todo.length) {
      const all = cellTiles(todo, { t0: a, t1, s0: s1 - h, s1 }, holes, o, row, col);
      if (fits(all)) { if (!take(all)) return null; col++; break; }
      // THE FARTHEST CUT THAT FITS, by halving: `near` always fits (or is the tile's own start), `far` never does
      let near = a, far = t1, best = null;
      for (let k = 0; k < 18 && far - near > sp / 4; k++) {
        const m = (near + far) / 2;
        const got = cellTiles(todo.flatMap((r) => cutKeep(r, "t", m, false)), { t0: a, t1: m, s0: s1 - h, s1 }, holes, o, row, col);
        if (fits(got)) { near = m; best = got; } else far = m;
      }
      if (!best || near - a < sp / 4) return null;        // no tile of this band fits from here: the area is out of range
      if (!take(best)) return null;                       // more tiles than an area is cut into
      col++;
      todo = todo.flatMap((r) => cutKeep(r, "t", near, true));
      a = near;
    }
    cols = Math.max(cols, col);
  }
  return tiles.length ? { tiles, sliver, rows: row, cols } : null;
}

/**
 * The area as it stands, read from planTiles' input `o` and put in the lines' frame: {error, code: "input"} where `o`
 * is not a survey to cut, else {fr, ring, holes, q, x, whole, usable, model}. `q` is what tileNeed and tileOver are
 * handed for any part of the area, and `whole` is the need of the area uncut, with `areaM2` and `over`.
 */
function wholeOf(o) {
  const model = o && o.model, usable = usableEnergy(model);
  if (!model || !(usable > 0)) return { error: "the vessel's file gives no fuel or battery to size a tile from", code: "input" };
  if (!Array.isArray(o.ring) || o.ring.length < 3 || !o.ring.every((p) => p && fin(p.e) && fin(p.n)))
    return { error: "there is no closed survey area to cut", code: "input" };
  if (!(o.spacingM > 0) || !fin(o.lineBearingDeg)) return { error: "the pattern gives no line spacing and direction", code: "input" };
  if (!o.home || !fin(o.home.e) || !fin(o.home.n)) return { error: "there is no HOME to size the transits from", code: "input" };
  if (![o.transitKn, o.surveyKn, o.turnKn].every((v) => v > 0)) return { error: "the transit, survey and turn speeds are not all set", code: "input" };
  const fr = lineFrame(o.lineBearingDeg);
  const ring = o.ring.map(fr.to), holes = (o.holes || []).filter((h) => Array.isArray(h) && h.length >= 3).map((h) => h.map(fr.to));
  const q = { home: fr.to(o.home), spacingM: o.spacingM, model, transitKn: o.transitKn, surveyKn: o.surveyKn, turnKn: o.turnKn,
              turnRadiusM: o.turnRadiusM, wptsPerLine: o.wptsPerLine > 0 ? o.wptsPerLine : TILING.WPTS_PER_LINE,
              maxWpts: o.maxWpts, maxLines: o.maxLines };
  const x = extent(ring), gross = Math.abs(signedArea(ring));
  const net = Math.max(0, gross - holes.reduce((a, h) => a + Math.abs(signedArea(h)), 0));
  if (!(net > 0)) return { error: "the survey area encloses no water", code: "input" };
  const need = tileNeed(ring, net, q);
  return { fr, ring, holes, q, x, usable, model, whole: { ...need, areaM2: net, over: tileOver(need, q) } };
}

/**
 * WHAT THE AREA TAKES AS IT STANDS, uncut: planTiles' own first reckoning, without the cut. `o` is planTiles' input.
 * Returns the area's need with `over` - "fuel", "lines" or "waypoints" where it is more than one sortie, "" where it
 * fits one - or null where `o` is not a survey to reckon. It is a single pass over the area's corners, so the page asks
 * it whenever the area on the card changes, to say that the area needs tiling before Tile is pressed.
 */
export function wholeNeed(o) {
  const w = wholeOf(o);
  return w.error ? null : w.whole;
}

/**
 * THE AREA CUT INTO TILES OF ONE SORTIE EACH. `o`:
 *   {ring [{e, n}], holes [[{e, n}]], home {e, n}, lineBearingDeg, spacingM, model (fuel.js energyModel),
 *    transitKn, surveyKn, turnKn, turnRadiusM, wptsPerLine, maxWpts, maxLines}
 * all in one flat frame of meters. Returns
 *   {tiles: [{ring [{e, n}], holes [indices into o.holes], row, col, areaM2, lines, lineM, turnM, outM, backM, wpts,
 *             energy, share, transitShare}], rows, cols, whole (the area's need uncut, with `over`), usable, sliver {n, m2}}
 * - one tile, the area itself, where it fits a sortie as it is - or {error, code}: "input" (what was handed in is not a
 * survey to cut), "range" (its far side is past what a tank reaches and returns from), "tiles" (no grid of
 * TILING.MAX_TILES or fewer fits; it carries `workShare`, the lines' and turns' fuel in sorties' worth, and `nearShare`
 * and `farShare`, the way out and back to the area's nearest and farthest corner as a share of one sortie's fuel).
 */
export function planTiles(o) {
  const w = wholeOf(o);
  if (w.error) return w;
  const { fr, ring, holes, q, x, whole, usable, model } = w;
  const back = (t) => ({ ...t, ring: t.ring.map(fr.from) });
  if (!whole.over)
    return { tiles: [back({ ring, holes: holes.map((_, i) => i), row: 0, col: 0, ...whole })], rows: 1, cols: 1, whole, usable,
             sliver: { n: 0, m2: 0 } };
  // OUT OF RANGE: the smallest tile at the area's far corner still pays the way there and back
  const far = ring.reduce((m, p) => Math.max(m, Math.hypot(p.t - q.home.t, p.s - q.home.s)), 0);
  const farShare = legEnergy(model, 2 * far, q.transitKn, q.transitKn * KN_MS) / usable;
  if (farShare > 1 - TILING.MARGIN_FRAC) return { error: "its far side is out of range", code: "range", farM: far, farShare, whole, usable };
  const rowsMax = Math.max(1, Math.floor((x.s1 - x.s0) / (TILING.MIN_LINES * q.spacingM)));
  // no fewer tiles than the lines' and turns' own fuel fills, the transits apart
  const work = (whole.energy - whole.transit) / (usable * (1 - TILING.MARGIN_FRAC));
  const least = Math.max(2, Math.ceil(work - 1e-9), q.maxLines > 0 ? Math.ceil(whole.lines / q.maxLines) : 1);
  // TILES THAT EACH FILL A TANK FIRST (fillTiles): larger near HOME, so fewer than any even grid where the way out and
  // back differs much across the area. The even grid is then searched only for a cut of no more tiles than that, and
  // of two cuts of as many tiles the SQUARER is taken (squareness): on a small area near HOME that is two or three even
  // tiles of whole lines, not a full one and a strip of its leavings.
  const fill = fillTiles(ring, holes, x, q, TILING.MAX_TILES);
  const cap = fill ? fill.tiles.length : TILING.MAX_TILES;
  let best = null;
  for (let cols = 1; cols <= TILING.MAX_COLS && least <= cap; cols++) {
    if (best && cols >= best.tiles.length) break;
    const top = Math.min(rowsMax, Math.floor(cap / cols));
    for (let rows = Math.min(top, Math.max(1, Math.ceil(least / cols))); rows <= top; rows += Math.max(1, rows >> 3)) {
      if (best && rows * cols >= 2 * best.tiles.length) break;
      const g = gridTiles(ring, holes, x, rows, cols, q);
      if (!g.tiles.length || g.tiles.length > cap || g.tiles.some((t) => t.over)) continue;
      if (!best || g.tiles.length < best.tiles.length) best = { tiles: g.tiles, rows, cols, sliver: g.sliver, cut: "grid" };
      break;
    }
  }
  if (fill && (!best || fill.tiles.length < best.tiles.length || squareness(fill.tiles) < squareness(best.tiles) - 1e-9)) best = { ...fill, cut: "fill" };
  if (!best) {
    // WHY SO MANY: the surveying itself, and what every sortie spends before its first line and after its last
    const near = ring.reduce((m, p) => Math.min(m, Math.hypot(p.t - q.home.t, p.s - q.home.s)), Infinity);
    const nearShare = legEnergy(model, 2 * near, q.transitKn, q.transitKn * KN_MS) / usable;
    return { error: "no cut of " + TILING.MAX_TILES + " tiles or fewer fits a sortie", code: "tiles", whole, usable,
             workShare: (whole.energy - whole.transit) / usable, nearShare, farShare };
  }
  return { tiles: best.tiles.map(back), rows: best.rows, cols: best.cols, cut: best.cut, whole, usable, sliver: best.sliver };
}

// ── the sortie an Upload sends ──────────────────────────────────────────────────────────────────────────────────────

/**
 * WHERE AN UPLOAD ENDS FOR A NEW SORTIE: the plan's waypoints are cut BEFORE the first waypoint of the first survey
 * marked `sortie` that the list enters after its own start. A tile's survey is sized to start from a full tank at
 * HOME, so what comes before it is flown, End of plan takes her home, and the survey is sent by its row's Upload from
 * once she is refueled. A marked survey the list STARTS with is flown: it is the sortie being sent.
 * Returns {part, next, cut} - the waypoints sent, the id of the survey that waits, the index it was cut at - or null
 * when nothing in the list starts a new sortie.
 */
export function sortieSplit(wps, surveys) {
  const marked = new Set((surveys || []).filter((s) => s && s.sortie === true).map((s) => s.id));
  if (!marked.size) return null;
  const w = wps || [];
  for (let i = 1; i < w.length; i++) {
    const sv = svOf(w[i]);
    if (sv && marked.has(sv) && svOf(w[i - 1]) !== sv) return { part: w.slice(0, i), next: sv, cut: i };
  }
  return null;
}

/**
 * WHERE THE COMMAND BAR'S UPLOAD STARTS IN A PLAN FLOWN ONE SORTIE AT A TIME: the first survey in run order that is
 * not surveyed yet. `isDone(id)` says whether every line of a survey has been run. Returns {from, skipped} - the id of
 * that survey and how many surveyed ones come before it - or null where the Upload starts at the plan's start as it
 * always did: no survey is marked `sortie`, the first is not surveyed, or all of them are.
 */
export function sortieNext(surveys, isDone) {
  const list = (surveys || []).filter((s) => s && typeof s.id === "string");
  if (!list.some((s) => s.sortie === true)) return null;
  const i = list.findIndex((s) => !isDone(s.id));
  return i > 0 ? { from: list[i].id, skipped: i } : null;
}

// ── words (held exactly by tests/survey_tiles.js) ───────────────────────────────────────────────────────────────────

const pct = (f) => Math.round(f * 100) + "%";
/** A tank or a charge: what one sortie is counted in. */
export function tankWord(model) { return model && model.kind === "battery" ? "charge" : "tank"; }
/** How many tanks a need is, in words: "5.2 tanks". */
function tanksSay(share, model) {
  const v = share < 10 ? share.toFixed(1) : String(Math.round(share)), w = tankWord(model);
  return v + " " + w + (v === "1.0" ? "" : "s");
}

/** A tile's name: its area's, and its number. The number stays with the tile whatever order the list is put in. */
export function tileName(base, k, max = 120) {
  const tail = "tile " + k, b = String(base || "").trim();
  return b ? b.slice(0, Math.max(0, max - tail.length - 1)).trim() + " " + tail : tail;
}

/** What an area that is more than one sortie takes as it stands, in words. `whole` is its need with `over`; `o` gives
 *  the limits the words name, {maxLines, maxWpts}. */
function overSay(whole, model, o) {
  return whole.over === "fuel" ? "about " + tanksSay(whole.share, model)
    : whole.over === "lines" ? whole.lines + " lines, more than the " + o.maxLines + " a pattern draws"
    : "about " + whole.wpts.toLocaleString("en-US") + " waypoints, more than a tile's share of the " + Number(o.maxWpts).toLocaleString("en-US") + " the console takes";
}

/** The Tiles card's sentence for an area on the Survey tab's card that is more than one sortie as it stands, before
 *  it is tiled. `whole` is wholeNeed's answer; `o` is {maxLines, maxWpts}. */
export function tileNeededSay(whole, model, o) {
  return "The survey area on the Survey tab's card is too large for one sortie: as it stands it takes " + overSay(whole, model, o)
    + ". Tile cuts it into tiles of one " + tankWord(model) + " each, and they are listed here.";
}

/** The question before an area is tiled. `fmt.dist(m)` writes a distance; `what` names the area; `into` says where the
 *  tiles go ("replace it in the area list" or "make a list of their own"); `lose` what loading the first discards, or "". */
export function tilePlanSay(plan, model, o, fmt) {
  const n = plan.tiles.length, w = tankWord(model), sh = plan.tiles.map((t) => t.share);
  const lo = Math.min(...sh), hi = Math.max(...sh);
  return o.what + " as it stands takes " + overSay(plan.whole, model, o) + ": " + fmt.dist(plan.whole.lineM) + " of line at " + fmt.dist(o.spacingM)
    + " spacing, HOME " + fmt.dist(plan.whole.outM) + " away at its nearest. Cut into " + n + " tiles ("
    + (plan.cut === "fill"
        ? plan.rows + (plan.rows === 1 ? " band" : " bands") + " of whole lines, larger near HOME, each band cut along the lines into tiles that fill a " + w
        : plan.rows + (plan.rows === 1 ? " row" : " rows") + " of whole lines" + (plan.cols > 1 ? ", each in up to " + plan.cols + " along the lines" : ""))
    + "), each takes " + (pct(lo) === pct(hi) ? pct(lo) : pct(lo) + " to " + pct(hi)) + " of what one " + w
    + " gives a sortie, the way out from HOME and back included: the " + reservePctSay(model) + " reserve is kept on arrival and "
    + pct(TILING.MARGIN_FRAC) + " more is left in hand."
    + (plan.sliver.n ? " " + plan.sliver.n + (plan.sliver.n === 1 ? " corner" : " corners") + " of the area too small to hold a line ("
        + Math.round(plan.sliver.m2).toLocaleString("en-US") + " m² together) " + (plan.sliver.n === 1 ? "is" : "are") + " left out." : "")
    + " An estimate in still water: Punch Out makes each plan, and the preflight at Start checks it. The tiles " + o.into
    + ", in the shortest run from HOME, and the Tiles card opens: it makes each tile's plan and sends them one at a time, each a "
    + "sortie of its own." + (o.lose ? " On the card, " + o.lose + " is DISCARDED for the first tile." : "");
}

/** The area fits one sortie as it is: nothing is cut. */
export function tileNoneSay(plan, model, what, fmt) {
  return what + " fits one sortie as it stands: " + fmt.dist(plan.whole.lineM) + " of line and the way out from HOME and back take "
    + pct(plan.whole.share) + " of what one " + tankWord(model) + " gives a sortie, about " + plan.whole.wpts.toLocaleString("en-US")
    + " waypoints. It was not tiled.";
}

/** The area could not be tiled, and why. */
export function tileRefusedSay(r, model, what, fmt) {
  const w = tankWord(model);
  if (r.code === "range") return "NOT TILED: " + what + " reaches " + fmt.dist(r.farM) + " from HOME, and the way there and back alone takes "
    + pct(r.farShare) + " of what one " + w + " gives a sortie, more than the " + pct(1 - TILING.MARGIN_FRAC)
    + " a tile may take. Set a HOME nearer the area, or survey its far side from another port.";
  // (the tanks alone read as if that many tiles would do: the way out and back, paid on every sortie, is why they do not)
  if (r.code === "tiles") return "NOT TILED: " + what + " takes more than " + TILING.MAX_TILES + " sorties from this HOME. Its lines and turns burn about "
    + tanksSay(r.workShare, model) + ", and on every sortie the way out and back takes " + pct(r.nearShare) + " to " + pct(r.farShare)
    + " of what one " + w + " gives. Widen the line spacing, set a HOME nearer the area, or cut the area into parts and tile each.";
  return "NOT TILED: " + r.error + ".";
}

/** A tile's figures, for its row's tip on the Tiles card. */
export function tileRowSay(tile, model, fmt) {
  return "tile " + tile.k + " of " + tile.of + ": about " + fmt.dist(tile.line_m) + " of line, " + pct(tile.share) + " of what one "
    + tankWord(model || { kind: tile.kind }) + " gives a sortie with its way out and back";
}

/** Upload's banner where it ended for a new sortie. `sentTo` is the label of the last survey sent ("" for none),
 *  `next` that of the survey that waits, `n` the waypoints sent, `completion` the console's End of plan. */
export function sortieUploadedSay(sentTo, next, n, completion) {
  const rth = completion === "rth";
  return "UPLOADED ONE SORTIE (" + n + " waypoints)" + (sentTo ? ", as far as the end of " + sentTo : "") + ": " + next
    + " starts a NEW SORTIE and is NOT aboard. "
    + (rth ? "End of plan RTH brings her home from the end of this one."
           : "⚠ End of plan is " + String(completion || "none").toUpperCase() + ": nothing brings her home from the end of this one - set End of plan to RTH before Start, or press RTH then.")
    + " Once she is home and refueled, press Upload from on " + next + "'s row.";
}

/** The note as the command bar's Upload starts past the surveys already surveyed. */
export function sortieSkippedSay(label, n) {
  return "Upload starts at " + label + ": the " + (n === 1 ? "survey" : n + " surveys") + " before it "
    + (n === 1 ? "is" : "are") + " surveyed already. Upload from, on a survey's row, sends any other.";
}

/** The question once an area is tiled again: the surveys the cut before left in the plan. `fresh` are the labels of
 *  those with no line run, `flown` of those run in whole or in part. "" where it left none. */
export function oldCutAsk(fresh, flown) {
  const n = fresh.length + flown.length;
  if (!n) return "";
  const list = (a) => a.slice(0, 8).join(", ") + (a.length > 8 ? " and " + (a.length - 8) + " more" : "");
  return "The cut before left " + (n === 1 ? "1 survey" : n + " surveys") + " in the plan, over the same water as the new tiles. "
    + (fresh.length ? (fresh.length === 1 ? "1 was" : fresh.length + " were") + " never flown (" + list(fresh) + "): REMOVE "
        + (fresh.length === 1 ? "it" : "them") + " from the plan? Left in, that water is planned twice. " : "")
    + (flown.length ? (flown.length === 1 ? "1 was" : flown.length + " were") + " flown in whole or in part (" + list(flown)
        + ") and " + (flown.length === 1 ? "stays" : "stay") + ": delete " + (flown.length === 1 ? "it" : "them")
        + " on the survey table if the new tiles are to cover that water again." : "");
}

/** The banner once an area is tiled: `n` tiles listed, `first` the name of the one put on the card ("" where none was). */
export function tiledSay(what, n, first) {
  return what + " TILED: " + n + " tiles, numbered in the shortest run from HOME. THE TILES CARD lists them and gives the next step: "
    + "Plan all tiles makes each one's plan, then Upload and Start send them one at a time, with her home to refuel between. "
    + (first ? "\"" + first + "\" is on the Survey tab's card, at the same line spacing and direction."
             : "Nothing is on the Survey tab's card yet.");
}

/** The note a row's Sortie button leaves. */
export function sortieToggleSay(label, on) {
  return on ? label + " starts a NEW SORTIE: Upload sends the plan only as far as the survey before it, and its row's Upload from sends it once she is home and refueled."
            : label + " no longer starts a new sortie: Upload sends it with what comes before it.";
}
