/* ========================================================================
 * ⚠⚠ ASV OWNS THIS FILE NOW (2026-09-21). DO NOT RE-VENDOR IT.
 *
 * Andy, 2026-08-31: "stop updating other projects. We concentrate only on ASV
 * Console moving forward. There may be components of other projects that we
 * pull over." The flow is ONE WAY: asv_core is a place to pull FROM, never a
 * place this repo writes back to. The vendor header below is kept for
 * PROVENANCE -- it records where this body came from -- and its instruction is
 * now wrong for this repo, in the same dangerous way it was already wrong for
 * keepouts.js, routing.js and core_turns.js:
 *
 *   ⚠ RUNNING `python tools/vendor.py` IN THE asv_core REPO WOULD OVERWRITE
 *     THIS FILE. If a `--check` there reports this copy as DRIFTED, that is
 *     correct and expected: it has drifted, on purpose, and here is the whole
 *     of it.
 *
 *       1. `stampSeg` takes a `pad` and CLAMPS instead of dropping, and both
 *          window culls are padded to match (2026-09-21). Grid points span
 *          [x0, x0+(W-1)*cell] while the cull ran to x0+W*cell, so a feature
 *          just outside was culled AND every sample of it rounded to -1, and
 *          one inside the window past the last row's center rounded to H. The
 *          dilation had nothing to grow and the boundary row stayed FREE --
 *          which is the one direction this grid must never be wrong in, because
 *          routing.js relies on it over-approximating and legPath never
 *          re-checks a raster-clear leg. Measured: three commanded legs whose
 *          closest approach was 1.80 m at a 3 m buffer.
 *       2. rasterKeepouts paints an ARMED MARGIN LAYER (`ko.deep`, deep water
 *          first, 2026-10-12) on a grid of its own, clears the cells its
 *          released stretches hold whole, and folds it in - its softened
 *          regions' cells with the river's water at their own buffer
 *          (2026-11-24). asv_core has no such layer. Covered by
 *          tests/deep_first.js.
 *
 * Item 1 is asv_core's own, pulled across at 2a0b53d; item 2 is this repo's
 * alone, and a `vendor.py` run would delete it. The header is what stops such
 * a run from being harmless-looking.
 * ======================================================================== */
/* ========================================================================
 * VENDORED FROM asv_core -- DO NOT EDIT THIS COPY.
 *
 *   source : asv_core_js/raster.js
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
 * stampSeg, dilateGrid and rasterKeepouts. passage.js re-exports them, so
 * asv.html and the two suites that require them are untouched.
 *
 * MEASURED IDENTICAL BEFORE THE MOVE: stampSeg 0 of 60 grids differ,
 * dilateGrid 0 of 40, rasterKeepouts 0 of 3072 cells (948 blocked). The
 * signatures matched on both sides too, so nothing needed adapting.
 *
 * THE REST OF passage.js DID NOT MOVE, AND THE REASON IS ONE PARAMETER.
 * legPath, routeAround, routeAroundSeg, smoothTrack, gateLegClear,
 * pruneStitch, buoyChannelLane, narrowChannelLane, channelLaneRoute,
 * channelSpanKeepouts and channelTurnKeepouts are the same functions as
 * WorldView's except that this console passes a bare ref POINT where it
 * passes a frame. That is a calling convention to settle, not a merge.
 *
 * Edit the core file and re-run the sync. Everything below is verbatim.
 */

/**
 * The routing grid: turning a keep-out model into cells a search can walk.
 *
 * `rasterKeepouts` paints the model into a byte grid, `stampSeg` draws one
 * segment into it, and `dilateGrid` grows the painted cells by the keep-clear
 * buffer. Nothing here knows about latitude, longitude or a frame — the model
 * arrives already in ENU meters and the grid is indexed in cells. That is why
 * these three could be shared when the rest of the routing layer could not.
 *
 * MEASURED IDENTICAL BEFORE THE MOVE, 2026-08-19. The ASV console and WorldView
 * each had all three with the SAME signatures, and run side by side:
 *
 *     stampSeg         0 of 60 grids differ
 *     dilateGrid       0 of 40 grids differ
 *     rasterKeepouts   0 of 3072 cells differ (948 blocked)
 *
 * The bodies here are WorldView's, which are the same code with the reasoning
 * written down.
 *
 * THE REST OF THE ROUTING LAYER IS NOT LIKE THESE, and the difference is one
 * parameter. `legPath`, `routeAround`, `routeAroundSeg`, `smoothTrack`,
 * `gateLegClear`, `pruneStitch`, `buoyChannelLane`, `narrowChannelLane`,
 * `channelLaneRoute`, `channelSpanKeepouts` and `channelTurnKeepouts` are the
 * same functions in both consoles except that ASV takes a bare `ref` point where
 * WorldView takes a `frame`. Settling that is a calling-convention decision, not
 * a merge — see the handoff.
 */

/**
 * Stamp a segment into the grid, one cell per step, with no gaps.
 *
 * `pad` is a margin IN CELLS. A sample landing inside it is CLAMPED to the edge
 * rather than dropped, which is what keeps the boundary rows honest: the grid's
 * own points span [x0, x0+(W-1)*cell], so a hazard just outside that — or inside
 * the window but past the last row's center — rounded to gx/gy = -1 or W/H and
 * was thrown away, leaving the boundary row FREE with the dilation then having
 * nothing to grow. Measured on a 100x100 grid at 3 m: a quay 1.8 m below the
 * first row left 100 cells the exact `blocked()` test refuses, and `legPath`
 * shipped three commanded legs whose closest approach was 1.80 m at a 3 m buffer.
 *
 * ⚠ THE TEST IS PER SAMPLE, NOT PER FEATURE, and that is what stops the clamp
 * dragging distant geometry onto the edge: a landmass 5 km outside still paints
 * exactly what it painted before. Clamping over-approximates by up to `pad` cells
 * on the outermost rows, which is the direction routing.js already relies on —
 * "over-approximates the keep-outs, so a raster-clear shortcut is genuinely
 * clear". Under-approximating is the one thing this grid must never do.
 */
export function stampSeg(blk, W, H, x0, y0, cell, a, b, pad = 0) {
  const ax = (a.e - x0) / cell, ay = (a.n - y0) / cell;
  const bx = (b.e - x0) / cell, by = (b.n - y0) / cell;
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const gx = Math.round(ax + (bx - ax) * t);
    const gy = Math.round(ay + (by - ay) * t);
    if (gx < -pad || gy < -pad || gx >= W + pad || gy >= H + pad) continue;
    const cx = gx < 0 ? 0 : (gx >= W ? W - 1 : gx);
    const cy = gy < 0 ? 0 : (gy >= H ? H - 1 : gy);
    blk[cy * W + cx] = 1;
  }
}

/**
 * Separable box dilation by `rad` cells, in place.
 *
 * This is what turns the keep-out stamps into keep-out-plus-clearance, so the
 * search never has to test the buffer itself. Two 1-D passes rather than one
 * 2-D pass: same result, O(rad) instead of O(rad²) per cell.
 *
 * ⚠ BY THE NEAREST FILLED CELL, NOT A SCAN OF THE WINDOW (2026-10-17, Andy: "implement 4 and 5" of the performance
 * review). A cell is set when a filled cell lies within `rad` of it along the pass - which is the window's own test,
 * answered from the nearest filled cell before and after it (two sweeps), so each pass is O(W·H) whatever the buffer.
 * The window scan was 793 ms of a 5.3 s route search on the real chart (profiled). BIT FOR BIT THE SAME GRID:
 * tests/raster_exact.js holds the window scan as its reference and compares them over random and edge-case grids.
 */
export function dilateGrid(blk, W, H, rad) {
  if (rad < 1) return;
  const tmp = new Uint8Array(W * H);
  const FAR = 0x3fffffff;
  for (let y = 0; y < H; y++) {
    const row = y * W;
    let last = -FAR;                                   // the nearest filled cell at or before x
    for (let x = 0; x < W; x++) {
      if (blk[row + x]) last = x;
      if (x - last <= rad) tmp[row + x] = 1;
    }
    let next = FAR;                                    // ... and at or after it
    for (let x = W - 1; x >= 0; x--) {
      if (blk[row + x]) next = x;
      if (next - x <= rad) tmp[row + x] = 1;
    }
  }
  // the columns' pass walked ROW BY ROW, a nearest-filled row kept for every column: the same test, in memory order
  const last = new Int32Array(W).fill(-FAR), next = new Int32Array(W).fill(FAR);
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      if (tmp[row + x]) last[x] = y;
      blk[row + x] = (y - last[x] <= rad) ? 1 : 0;
    }
  }
  for (let y = H - 1; y >= 0; y--) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      if (tmp[row + x]) next[x] = y;
      if (next[x] - y <= rad) blk[row + x] = 1;
    }
  }
}

/**
 * Burn the keep-out model into an occupancy grid.
 *
 * Scanline-fill the polygons, stamp the lines and the hazard discs, then dilate
 * by the buffer. Build cost is about O(edges + filled cells) rather than the
 * O(cells × polygons) of testing every cell against every polygon — which is
 * what used to force a cell so coarse it could not thread a channel.
 */
export function rasterKeepouts(blk, W, H, x0, y0, cell, ko, buffer) {
  const X1 = x0 + W * cell, Y1 = y0 + H * cell;
  const gxOf = (e) => (e - x0) / cell;
  const gyOf = (n) => (n - y0) / cell;
  // THE DILATION RADIUS, HOISTED — the pad has to be at least it, or a feature
  // clamped onto the boundary row would still not reach the water the buffer
  // covers. Both window culls below widen by the same margin in world units:
  // culling a feature that the clamp would have painted is the same hole one
  // gate up, and it was the half that made case (a) invisible.
  // ⚠ CEIL, NOT ROUND (the 2026-10-16 review, finding 2): a buffer of 1.22 cells rounded to ONE cell of dilation, and the
  // raster then kept 4.1 m off a feature the operator had asked 5 m from - the "conservative raster" the string-pull
  // trusts was not. A whole cell more than the buffer, always.
  const rad = Math.max(1, Math.ceil(buffer / cell - 1e-9));
  const pad = rad + 1, PM = pad * cell;

  for (const poly of ko.polys) {
    const bb = poly.bb;
    if (bb.x1 < x0 - PM || bb.x0 > X1 + PM
        || bb.y1 < y0 - PM || bb.y0 > Y1 + PM) continue;   // window cull
    const rg = poly.ring;
    const gy0 = Math.max(0, Math.floor(gyOf(bb.y0)));
    const gy1 = Math.min(H - 1, Math.ceil(gyOf(bb.y1)));
    // ⚠ EACH EDGE TO THE ROWS IT CROSSES, NOT EVERY EDGE TO EVERY ROW (2026-10-17, the performance review: the fill tested
    // every edge of a ring against every row of its box - a coastline of thousands of vertices over a thousand rows - and
    // was the larger half of the 1.95 s the grids took in a 5.3 s route search on the real chart, profiled). An edge crosses the row
    // at height yc exactly when (yi > yc) !== (yj > yc); that test, the row's own yc and the crossing's own arithmetic are
    // the fill's as they were, asked of the rows the edge spans (and one beyond each end, for the rounding), so the
    // crossings - sorted, paired, filled - are the same numbers and the grid the same, bit for bit (tests/raster_exact.js).
    if (gy0 <= gy1) {
      const rows = new Array(gy1 - gy0 + 1);
      for (let i = 0, j = rg.length - 1; i < rg.length; j = i++) {
        const yi = rg[i].n, yj = rg[j].n;
        if (yi === yj) continue;                       // a level edge crosses no row (the test is false for it)
        const lo = yi < yj ? yi : yj, hi = yi < yj ? yj : yi;
        const ga = Math.max(gy0, Math.floor((lo - y0) / cell - 0.5) - 1);
        const gb = Math.min(gy1, Math.ceil((hi - y0) / cell - 0.5) + 1);
        for (let gy = ga; gy <= gb; gy++) {
          const yc = y0 + (gy + 0.5) * cell;
          if ((yi > yc) !== (yj > yc)) {
            const k = gy - gy0;
            (rows[k] || (rows[k] = [])).push(rg[j].e + (rg[i].e - rg[j].e) * (yc - yj) / (yi - yj));
          }
        }
      }
      for (let k = 0; k < rows.length; k++) {
        const xs = rows[k];
        if (!xs) continue;
        const gy = gy0 + k;
        xs.sort((p, q) => p - q);
        for (let m = 0; m + 1 < xs.length; m += 2) {
          const gxa = Math.max(0, Math.floor(gxOf(xs[m])));
          const gxb = Math.min(W - 1, Math.ceil(gxOf(xs[m + 1])));
          for (let gx = gxa; gx <= gxb; gx++) blk[gy * W + gx] = 1;
        }
      }
    }
    // The EDGES as well as the fill: a sliver narrower than a cell has no
    // scanline crossing pair to fill, so without this it is simply not there.
    for (let i = 0, j = rg.length - 1; i < rg.length; j = i++) {
      stampSeg(blk, W, H, x0, y0, cell, rg[j], rg[i], pad);
    }
  }

  for (const ln of ko.lines) {
    const bb = ln.bb;
    if (bb.x1 < x0 - PM || bb.x0 > X1 + PM
        || bb.y1 < y0 - PM || bb.y0 > Y1 + PM) continue;
    for (let i = 1; i < ln.pts.length; i++) {
      stampSeg(blk, W, H, x0, y0, cell, ln.pts[i - 1], ln.pts[i], pad);
    }
  }

  // Each point hazard as a DISC of its OWN extent; the dilation below then adds
  // the margin. A single-cell stamp would let the search plan straight through
  // a 50 m wreck that `legClear` then rejects — and the leg would just fail,
  // with the router insisting there was a way through.
  // ⚠ EVERY GRID POINT WITHIN THE EXTENT AND HALF A CELL'S DIAGONAL OF THE TRUE CENTER, CLAMPED AS AN EDGE IS (the
  // adversarial review of 2026-11-29, F1). The disc was drawn round the ROUNDED center at a ROUNDED radius, and only
  // over the grid: its edge could lie 1.7 cells past what was stamped, beyond the one cell of slack the dilation keeps
  // (a whole cell more than the buffer), so 380 of 400 rocks of 10 m at a 3 m buffer left a free cell center inside the
  // buffer - and one whose center lay just off the grid was not clamped onto it. A row of rocks 4.5 m apart, under the
  // two buffers a way between them needs at 3 m, read open: a Go-To, a drawn transit and a survey hop went between two
  // of them 0.58 m off one. Now every point of the disc lies within half a cell of a stamped grid point (a polygon
  // edge's within one: stampSeg), and a stamp within `pad` outside the grid lands on its edge, as an edge's does.
  for (const pt of ko.points) {
    const r = pt.r || 0;
    if (!(r > 0)) {
      // through the padded stamp, or a zero-radius hazard just off the grid
      // drops the same way a polygon edge used to
      stampSeg(blk, W, H, x0, y0, cell, pt, pt, pad);
      continue;
    }
    const cx = gxOf(pt.e), cy = gyOf(pt.n), R = r / cell + Math.SQRT1_2 + 1e-9;
    const ya = Math.max(-pad, Math.ceil(cy - R)), yb = Math.min(H - 1 + pad, Math.floor(cy + R));
    for (let gyy = ya; gyy <= yb; gyy++) {
      const dy = gyy - cy, half = Math.sqrt(Math.max(0, R * R - dy * dy));
      const xa = Math.max(-pad, Math.ceil(cx - half)), xb = Math.min(W - 1 + pad, Math.floor(cx + half));
      if (xa > xb) continue;
      const row = (gyy < 0 ? 0 : (gyy >= H ? H - 1 : gyy)) * W;
      const ca = xa < 0 ? 0 : (xa >= W ? W - 1 : xa), cb = xb < 0 ? 0 : (xb >= W ? W - 1 : xb);
      for (let gxx = ca; gxx <= cb; gxx++) blk[row + gxx] = 1;
    }
  }

  dilateGrid(blk, W, H, rad);

  // THE MARGIN LAYER, WHERE A PLANNER ARMED IT (keepouts.js deepKeepouts, passage.js deepFirst): painted on a grid of its
  // own and dilated alike, its released stretches cleared - only a cell the release holds WHOLE, a cell and a half inside
  // its edge, so this grid still never under-approximates what `blocked` refuses - and folded in.
  if (ko.deep) {
    const d = new Uint8Array(W * H);
    // (a region softened everywhere - deepFirst's whole leg, {all: true} - the layer painted so: its river's own areas at
    // the least such `at`, on a grid of their own, and the rest at the buffer)
    // (a region softens only with a finite `at` under the buffer: keepouts.js softUnder, the one test every reader makes -
    //  written out here, as this file imports nothing)
    const under = (c) => Number.isFinite(c.at) && c.at < buffer;
    const allAt = Math.min(...(ko.deep.soft || []).filter((c) => c.all && under(c)).map((c) => c.at));
    if (Number.isFinite(allAt)) {
      const polys = ko.deep.polys || [], d3 = new Uint8Array(W * H);
      rasterKeepouts(d, W, H, x0, y0, cell, { polys: polys.filter((q) => !q.river), lines: ko.deep.lines || [], points: ko.deep.points || [] }, buffer);
      rasterKeepouts(d3, W, H, x0, y0, cell, { polys: polys.filter((q) => q.river), lines: [], points: [] }, allAt);
      for (let i = 0; i < W * H; i++) if (d3[i]) d[i] = 1;
    } else rasterKeepouts(d, W, H, x0, y0, cell, ko.deep, buffer);
    // ⚠ SEGMENT BY SEGMENT, EACH TO THE CELLS WITHIN `r` OF IT (2026-11-23, the river's channel first): asked cell by cell
    // of every segment, a released stretch kilometers long - deep first's floor piece along a river, a point every 20 m -
    // tested every margin cell in its whole box against every one of its hundreds of segments, in every grid the marks
    // stage's searches built, and was 112 s of a 353 s plan of one Pine Bluff leg (profiled). A cell is cleared where ANY
    // segment of a release lies within `r` of it, whichever asks first, so the cells cleared are the same, bit for bit
    // (tests/raster_exact.js holds the cell-by-cell walk as its reference).
    // ⚠ A SOFTENED REGION'S RIVER WATER AT ITS OWN BUFFER (keepouts.js deepSoftAt, 2026-11-24): a cell the region holds
    // WHOLE, a cell and a half inside its edge as a release's, takes the layer painted with the river's own areas at the
    // region's `at` and the rest at the buffer - fewer cells, never fewer than `blocked` refuses there; every other cell
    // keeps the layer at the buffer, more than `blocked` refuses at a region's edge, never less. (Cleared before the
    // releases, which clear what they hold either way.)
    for (const at of [...new Set((ko.deep.soft || []).filter(under).map((c) => c.at))]) {
      const near = (ko.deep.soft || []).filter((c) => !c.all && c.at === at && !(c.at >= allAt) && c.r - 1.5 * cell > 0
        && c.bb.x1 + c.r >= x0 && c.bb.x0 - c.r <= x0 + (W - 1) * cell && c.bb.y1 + c.r >= y0 && c.bb.y0 - c.r <= y0 + (H - 1) * cell);
      if (!near.length) continue;
      // (each painted on a grid of its own: a grid painted twice is dilated twice)
      const polys = ko.deep.polys || [], d2 = new Uint8Array(W * H), d3 = new Uint8Array(W * H);
      rasterKeepouts(d2, W, H, x0, y0, cell, { polys: polys.filter((q) => !q.river), lines: ko.deep.lines || [], points: ko.deep.points || [] }, buffer);
      rasterKeepouts(d3, W, H, x0, y0, cell, { polys: polys.filter((q) => q.river), lines: [], points: [] }, at);
      for (let i = 0; i < W * H; i++) if (d3[i]) d2[i] = 1;
      for (const c of near) {
        const r = c.r - 1.5 * cell;
        for (let k = 1; k < c.pts.length; k++) {
          const a = c.pts[k - 1], b = c.pts[k], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy || 1;
          const gx0 = Math.max(0, Math.floor((Math.min(a.e, b.e) - r - x0) / cell)), gx1 = Math.min(W - 1, Math.ceil((Math.max(a.e, b.e) + r - x0) / cell));
          const gy0 = Math.max(0, Math.floor((Math.min(a.n, b.n) - r - y0) / cell)), gy1 = Math.min(H - 1, Math.ceil((Math.max(a.n, b.n) + r - y0) / cell));
          for (let gy = gy0; gy <= gy1; gy++) {
            for (let gx = gx0; gx <= gx1; gx++) {
              const i = gy * W + gx;
              if (!d[i] || d2[i]) continue;
              const e = x0 + gx * cell, n = y0 + gy * cell;
              let t = ((e - a.e) * dx + (n - a.n) * dy) / l2;
              t = t < 0 ? 0 : t > 1 ? 1 : t;
              if (Math.hypot(e - (a.e + t * dx), n - (a.n + t * dy)) < r) d[i] = 0;
            }
          }
        }
      }
    }
    for (const c of ko.deep.release || []) {
      const r = c.r - 1.5 * cell;
      if (!(r > 0)) continue;
      for (let k = 1; k < c.pts.length; k++) {
        const a = c.pts[k - 1], b = c.pts[k], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy || 1;
        const gx0 = Math.max(0, Math.floor((Math.min(a.e, b.e) - r - x0) / cell)), gx1 = Math.min(W - 1, Math.ceil((Math.max(a.e, b.e) + r - x0) / cell));
        const gy0 = Math.max(0, Math.floor((Math.min(a.n, b.n) - r - y0) / cell)), gy1 = Math.min(H - 1, Math.ceil((Math.max(a.n, b.n) + r - y0) / cell));
        for (let gy = gy0; gy <= gy1; gy++) {
          for (let gx = gx0; gx <= gx1; gx++) {
            const i = gy * W + gx;
            if (!d[i]) continue;
            const e = x0 + gx * cell, n = y0 + gy * cell;
            let t = ((e - a.e) * dx + (n - a.n) * dy) / l2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            if (Math.hypot(e - (a.e + t * dx), n - (a.n + t * dy)) < r) d[i] = 0;
          }
        }
      }
    }
    for (let i = 0; i < W * H; i++) if (d[i]) blk[i] = 1;
  }
}
