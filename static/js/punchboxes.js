// static/js/punchboxes.js - PUNCH OUT'S CHART, READ IN BOXES: a survey area wider than one chart read.
//
// Item 2 of the corrective plan of 2026-12-21, priority 1 ("runs that start unsafely or run blind"): "Punch Out for
// areas over 2.0°. Read the chart in tiles of 2.0° or less, or refuse Start until the area is split. Today the refusal
// is only a history note." Where: "`ENC_MAX_SPAN_DEG` and the span check in `asv_console.py`". The finding, from the
// watches of the T01 Wilkinson Basin run of 19-20 Dec: "T01's lines ran untrimmed" - "Punch Out reads at most 2.0°, so
// T01's lines (2.10° × 1.27°) were never trimmed against the chart".
// (The 2.10° × 1.27° was the READ that punch asked for. T01's own lines span 1.29° × 1.21° by the run's session log, and
// would have fitted one read: their box was joined to the model's, still the 10 km box round the port the console had
// started at, 129 km from the area's middle. She had been moved into the area 11 s before, and the model round her new
// place had not landed. The plan gave the read's size as the lines'.)
//
// WHAT WAS WRONG. Punch Out read the chart into the keep-out model (asv.html ensureNogoArea, refreshNogo), one box of
// ENC_MAX_SPAN_DEG at most. A wider box was never asked for: the banner said the lines were NOT trimmed, the next
// banner replaced it, the card went back to "Punch Out / Add to plan", and the pattern could be added as drawn.
//
// WHAT THIS MODULE DOES, for the page's punchChartOwn:
//   * cuts the survey's box into boxes of the console's limit or less on a side (punchBoxes), PUNCH_MAX_BOXES at most,
//     their seams on the console's own tile lines where every box still fits, so no tile is read for two boxes;
//   * makes the boxes' features ONE list (mergeBoxFeatures). The console answers each box with every feature that
//     reaches into it, whole, so a coastline or a shoal across a seam comes with both boxes. It is kept once, by the
//     console's own rule for the tiles of one read (asv_console.py _enc_identity): band, class and object id, an
//     update of a cell's record replacing an older one. A doubled seabed area would leave its edges uncanceled in the
//     seabed walk (skin.js) and make gaps of them;
//   * makes the boxes' unread squares one list (mergeSquares), counts the lines that run through one and says where
//     those squares lie (linesThrough, boxWhere);
//   * says it in words (the *Say functions), held exactly by tests/punch_boxes.js.
//
// PURE: boxes, features and lines in; boxes, features, counts and words out. No DOM, no fetch, no page state.

/** The most boxes one Punch Out reads the chart in. A box of the console's limit is up to 81 of its tiles, and a tile
 *  never read before takes about 15 s from NOAA, 90 s at the page's own allowance (asv.html ENC_READ_TILE_MS). */
export const PUNCH_MAX_BOXES = 4;

const fin = (x) => typeof x === "number" && Number.isFinite(x);
/** A degree to the five decimals a chart read is asked in (asv.html: /api/enc?bbox=). */
const r5 = (v) => Math.round(v * 1e5) / 1e5;
/** ... and taken OUTWARD to them, never inward by a rounding: the boxes must hold the very box asked for. */
const down5 = (v) => { const x = Math.floor(v * 1e5) / 1e5; return x > v ? r5(x - 1e-5) : x; };
const up5 = (v) => { const x = Math.ceil(v * 1e5) / 1e5; return x < v ? r5(x + 1e-5) : x; };

/** A box's sides in degrees: {w, h}. */
export function boxSpan(b) { return { w: Math.abs(b.E - b.W), h: Math.abs(b.N - b.S) }; }
/** Is the box wider than one chart read (`maxSpanDeg` on a side)? The console's own test of a box. */
export function widerThanRead(b, maxSpanDeg) { const s = boxSpan(b); return s.w > maxSpanDeg || s.h > maxSpanDeg; }

/** A span rounded UP to two decimals, as the page's own refusal writes one: an area just past the limit never reads
 *  as the limit. */
const up2 = (v) => (Math.ceil(v * 100 - 1e-9) / 100).toFixed(2);
/** A box's size in words: "2.10° × 1.27°". */
export function spanSay(b) { const s = boxSpan(b); return up2(s.w) + "° × " + up2(s.h) + "°"; }

/** One side from `lo` to `hi` cut into the fewest parts of `maxSpan` or less: the cut positions, both ends included.
 *  Judged as the console judges a box (a part of more than `maxSpan` is refused), on the five decimals asked. The
 *  cuts between parts go on the console's tile lines (`tileDeg`) where every part still fits. */
function cutSide(lo, hi, maxSpan, tileDeg) {
  const fits = (xs) => xs.every((v, i) => i === 0 || (v - xs[i - 1] > 0 && v - xs[i - 1] <= maxSpan));
  const n0 = Math.max(1, Math.ceil((hi - lo) / maxSpan));
  // (one part more where a part of exactly the limit comes out a hair over it in floating point: never more than that)
  for (let n = n0; n <= n0 + 1; n++) {
    const even = [];
    for (let i = 0; i <= n; i++) even.push(i === 0 ? lo : i === n ? hi : r5(lo + (hi - lo) * i / n));
    if (!fits(even) && n === n0) continue;
    if (n === 1 || !(tileDeg > 0)) return even;
    const onTiles = even.map((v, i) => (i === 0 || i === n) ? v : r5(Math.round(v / tileDeg) * tileDeg));
    return fits(onTiles) ? onTiles : even;
  }
  return [lo, hi];
}

/**
 * The survey's box `b` ({W, S, E, N}) as boxes the console reads: each `maxSpanDeg` or less on a side, row by row from
 * the south-west. {boxes, nx, ny, need, over}: `need` the boxes it takes, `over` when that is more than `maxBoxes` -
 * and then `boxes` is empty, because nothing is read. The outer edges are taken outward to the five decimals a read is
 * asked in, so the boxes hold the whole of `b`.
 */
export function punchBoxes(b, maxSpanDeg, tileDeg, maxBoxes = PUNCH_MAX_BOXES) {
  if (!b || ![b.W, b.S, b.E, b.N].every(fin) || !(b.E > b.W) || !(b.N > b.S) || !(maxSpanDeg > 0))
    return { boxes: [], nx: 0, ny: 0, need: 0, over: false };
  const xs = cutSide(down5(b.W), up5(b.E), maxSpanDeg, tileDeg), ys = cutSide(down5(b.S), up5(b.N), maxSpanDeg, tileDeg);
  const nx = xs.length - 1, ny = ys.length - 1, need = nx * ny;
  if (need > maxBoxes) return { boxes: [], nx, ny, need, over: true };
  const boxes = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) boxes.push({ W: xs[i], S: ys[j], E: xs[i + 1], N: ys[j + 1] });
  return { boxes, nx, ny, need, over: false };
}

/** A cell's object id, "<CELL>_ED<n>_UP<n>:<record>" (enc_cells): the cell and edition, the update, the record. */
const CELL_OID = /^(\w+?_ED\d+)_UP(\d+):(.+)$/;
/**
 * One feature's identity across the boxes that hold it, and the update it was read from: {key, upd}. The console's own
 * rule for the tiles of one read (asv_console.py _enc_identity): band, class and object id; a cell's id keys on the
 * cell, edition and record, and a newer update's copy is the chart. A piece the console cut to a square (`clip`) is
 * that piece of the feature. A feature with no object id is known by its class and its geometry.
 */
export function featureIdentity(f) {
  const head = ((f && f.band) || "") + "|" + ((f && f.cls) || (f && f.role) || "") + "|";
  const cut = f && f.clip ? "|clip:" + JSON.stringify(f.clip) : "";
  if (!f || f.oid == null) return { key: head + "?" + JSON.stringify((f && f.geometry) || null) + cut, upd: 0 };
  const m = typeof f.oid === "string" ? CELL_OID.exec(f.oid) : null;
  return m ? { key: head + m[1] + ":" + m[3] + cut, upd: +m[2] } : { key: head + String(f.oid) + cut, upd: 0 };
}

/**
 * The boxes' features as ONE list, each feature once: `lists` in box order, a feature kept where it was first met and
 * replaced there by a newer update's copy. {features, doubled, newer}: `doubled` the copies left out, `newer` those
 * that replaced an older update's.
 */
export function mergeBoxFeatures(lists) {
  const features = [], at = new Map();
  let doubled = 0, newer = 0;
  for (const list of lists || []) for (const f of list || []) {
    if (!f) continue;
    const id = featureIdentity(f), had = at.get(id.key);
    if (had === undefined) { at.set(id.key, { i: features.length, upd: id.upd }); features.push(f); continue; }
    doubled++;
    if (id.upd > had.upd) { features[had.i] = f; had.upd = id.upd; newer++; }
  }
  return { features, doubled, newer };
}

/** The boxes' unread squares ({W, S, E, N, failed}) as one list, the same square once - and `failed` if either says
 *  so: a square whose chart could not be read is not one no chart covers. */
export function mergeSquares(lists) {
  const out = [], at = new Map();
  for (const list of lists || []) for (const q of list || []) {
    if (!q || ![q.W, q.S, q.E, q.N].every(fin)) continue;
    const k = [q.W, q.S, q.E, q.N].map(r5).join(","), had = at.get(k);
    if (had === undefined) { at.set(k, out.length); out.push({ W: q.W, S: q.S, E: q.E, N: q.N, failed: !!q.failed }); }
    else if (q.failed) out[had].failed = true;
  }
  return out;
}

/** Does the line a-b ({lat, lon} each) meet the square `q`? (Liang-Barsky) */
function lineMeets(a, b, q) {
  let t0 = 0, t1 = 1;
  const dx = b.lon - a.lon, dy = b.lat - a.lat;
  for (const [p, d] of [[-dx, a.lon - q.W], [dx, q.E - a.lon], [-dy, a.lat - q.S], [dy, q.N - a.lat]]) {
    if (p === 0) { if (d < 0) return false; continue; }
    const t = d / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}
/**
 * The lines ([[a, b], ...], {lat, lon} ends) that run through an unread square: {lines, squares, failed, none, box} -
 * how many lines, how many of the squares a line runs through, of those how many are squares whose chart could not be
 * read (`failed`) and how many no chart covers (`none`), and the box that holds those squares (null with none): where
 * the lines are not trimmed.
 */
export function linesThrough(lines, squares) {
  const hit = new Set();
  let n = 0;
  for (const l of lines || []) {
    let any = false;
    (squares || []).forEach((q, i) => { if (lineMeets(l[0], l[1], q)) { any = true; hit.add(i); } });
    if (any) n++;
  }
  const failed = [...hit].filter((i) => squares[i].failed).length;
  let box = null;
  for (const i of hit) {
    const q = squares[i];
    box = box ? { W: Math.min(box.W, q.W), S: Math.min(box.S, q.S), E: Math.max(box.E, q.E), N: Math.max(box.N, q.N) }
              : { W: q.W, S: q.S, E: q.E, N: q.N };
  }
  return { lines: n, squares: hit.size, failed, none: hit.size - failed, box };
}

// --- the words -----------------------------------------------------------------------------------------------------
const boxes = (n) => n + (n === 1 ? " box" : " boxes");
const lim = (maxSpanDeg) => (+maxSpanDeg).toFixed(1) + "°";

/** A box's place in words, to the hundredth of a degree and taken outward: "42.00°N to 42.25°N, 70.25°W to 70.00°W". */
export function boxWhere(b) {
  const lo = (v) => Math.floor(v * 100 + 1e-9) / 100, hi = (v) => Math.ceil(v * 100 - 1e-9) / 100;
  const deg = (v, pos, neg) => Math.abs(v).toFixed(2) + "°" + (v < 0 ? neg : pos);
  return deg(lo(b.S), "N", "S") + " to " + deg(hi(b.N), "N", "S") + ", " + deg(lo(b.W), "E", "W") + " to " + deg(hi(b.E), "E", "W");
}

/** The banner while the chart is read in boxes. `joined`: the box the model's own read would have been asked - the
 *  area joined to the water the model holds - where the area alone fits one read and it is that water that makes the
 *  read too wide (T01's own case: the area off shore, the model round the dock). */
export function punchReadingSay(b, plan, maxSpanDeg, joined) {
  if (joined)
    return "Punch Out: the survey area is " + spanSay(b) + ", and read together with the water the keep-out model holds "
      + "it would take one chart read of " + spanSay(joined) + "; a read covers " + lim(maxSpanDeg) + " on a side - reading "
      + "the chart over the survey area alone, in " + boxes(plan.need) + ", for this punch. The keep-out model is left as "
      + "it is.";
  return "Punch Out: the survey area is " + spanSay(b) + ", and one chart read covers " + lim(maxSpanDeg)
    + " on a side - reading the chart over it in " + boxes(plan.need) + " for this punch alone. The keep-out model is "
    + "left as it is.";
}
/** The line under the card while box `i` (from 1) of `n` is read, `s` seconds in - the card's own words for a chart
 *  read, and the Nogo row's count. */
export function punchReadingLine(i, n, s) {
  return "Extracting ENC / nogo for the survey area… box " + i + " of " + n + " · reading chart… " + s + " s";
}
/** An area that takes more boxes than a punch reads: {failed, todo} - why the chart was not read, and what to do. */
export function punchOverSay(b, plan, maxSpanDeg, maxBoxes = PUNCH_MAX_BOXES) {
  const parts = Math.max(2, Math.ceil(plan.need / maxBoxes));
  // the two shapes a part of `maxBoxes` boxes can have: the squarest, and one row of them
  const side = Math.max(1, Math.floor(Math.sqrt(maxBoxes))), deg = (k) => (k * maxSpanDeg).toFixed(1) + "°";
  const shapes = [deg(side) + " × " + deg(Math.floor(maxBoxes / side)), deg(maxBoxes) + " × " + deg(1)];
  return { failed: "its area is " + spanSay(b) + ", which takes " + boxes(plan.need) + " of " + lim(maxSpanDeg)
                   + " or less, and Punch Out reads " + maxBoxes + " at most",
           todo: "Split the area into " + parts + " or more parts and Punch Out each. A part of "
                 + (shapes[0] === shapes[1] ? shapes[0] : shapes.join(" or ")) + " is " + boxes(maxBoxes) + "." };
}
/** A box that could not be read: why, for the punch's own banner. `left`: the boxes after it, not asked. */
export function punchBoxFailedSay(i, n, why, left) {
  return "box " + i + " of " + n + ": " + why + (left > 0 ? "; " + boxes(left) + " after it not asked" : "");
}
/** What a boxes read left unread under the lines, for the line under the card (`t`: linesThrough's, `of` the lines). */
export function punchPartLine(t, of) {
  return "⚠ " + t.lines + " of " + of + " line(s) run through water the chart was not read over: NOT trimmed there";
}
/** ... and the ONE banner that says it. */
export function punchPartSay(t, of, n) {
  const why = [t.none ? t.none + " that no chart covers at any scale" : "", t.failed ? t.failed + " whose chart could not be read" : ""]
    .filter(Boolean).join(", ");
  return "⚠ TRIMMED IN PART — the chart was read over the survey area in " + boxes(n) + "; " + t.lines + " of " + of
    + " line(s) run through " + t.squares + " square(s) it was not read over, within " + boxWhere(t.box) + " (" + why
    + "). Those lines are NOT trimmed there, and Upload refuses a route through that water. "
    + (t.failed ? "Punch Out again once the chart can be read there." : "Draw the area inside charted water.");
}
/** Why Upload refuses a survey that was added without a punch and is wider than one chart read: {say, note}. `label` the
 *  survey's ("S1 T01"), `no` its number, `over` when its area takes more boxes than a punch reads. */
export function untrimmedSay(label, no, b, maxSpanDeg, over, maxBoxes = PUNCH_MAX_BOXES) {
  return { say: "⚠ UPLOAD BLOCKED — " + label + " was added without a punch, so its lines were never trimmed against the "
                + "chart, and they span " + spanSay(b) + ": wider than the " + lim(maxSpanDeg) + " one chart read covers. "
                + "Nothing was read or sent. "
                + (over ? "Its area takes more than the " + boxes(maxBoxes) + " a punch reads: split the area, Punch Out "
                          + "each part and add them in its place."
                        : "✎ on its row, Punch Out, then Update S" + no + "."),
           note: "Upload blocked: " + label + " is not trimmed against the chart." };
}
/** The survey row's words for the same: its tag, and the sentence its tip carries. */
export const UNTRIMMED_TAG = "⚠ not trimmed";
export function untrimmedTip(b, maxSpanDeg) {
  return " ⚠ NOT TRIMMED against the chart: it was added without a punch and its lines span " + spanSay(b)
    + ", wider than the " + lim(maxSpanDeg) + " one chart read covers. Upload refuses it until it is punched.";
}
