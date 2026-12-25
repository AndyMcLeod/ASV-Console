// Copyright © 2026 University of New Hampshire and contributors
// Portions of this file were generated with AI assistance and reviewed, tested and modified by the author.
//
// THE CHART'S BACKGROUND TILES: a tile that has not come is asked for again, and the coarser chart stands in for it.
//
// The chart behind the plan is a mosaic of 256-pixel images the console serves from its cache, or reads from NOAA when
// it has no copy (asv_console.py tile_for_page). NOAA draws each tile when it is asked, and on a slow day a tile takes
// tens of seconds: the console then answers "still being read" and keeps reading behind the answer. Offline, a tile
// that was never cached does not come at all. This module is what the page does about a tile that did not come:
//
//   * it asks again, after the waits in TILE_RETRY_S, for as long as the tile is in the view;
//   * meanwhile it shows the part of a coarser tile that covers the same water, enlarged to fit (a STAND-IN), taken
//     from the nearest zoom level above that has one, up to TILE_STANDIN_UP levels.
//
// A view is therefore filled with the best chart the console has, and sharpens as tiles arrive. The stand-in is asked
// for only once a tile has failed, so a view whose tiles all come costs no extra request.
//
// The arithmetic (which tiles a view shows, which tile stands in for which, where its image is put) is pure and is
// tested without a page (tests/map_tiles.js). makeTileLayer keeps the images; it is handed the element they live in
// and, for a test, its own image maker and timers.

/** The waits, in seconds, before a tile that did not come is asked for again. The first follows the first failure,
 *  and the last is repeated for as long as the tile is in the view. */
export const TILE_RETRY_S = Object.freeze([2, 3, 5, 8, 12, 20, 30, 60]);

/** The most zoom levels above a tile its stand-in is taken from. Four levels is a sixteenth of a coarser tile's width
 *  enlarged sixteen times: blurred, and still the right coast. */
export const TILE_STANDIN_UP = 4;

/** The wait before retry number `n` (0 for the first), in milliseconds. */
export function tileRetryMs(n) {
  const i = Math.max(0, Math.min(TILE_RETRY_S.length - 1, Math.floor(n) || 0));
  return TILE_RETRY_S[i] * 1000;
}

/**
 * The tiles a view shows. `zoom` is the tile zoom, `o` the view's top-left corner in world pixels at that zoom
 * ({x, y}), `w` and `h` its size in pixels and `size` a tile's edge. Each tile is {key, z, x, y, left, top}: `x` is
 * wrapped into the world's width, so a view that spans the date line shows the tiles either side of it, and `left`
 * and `top` are where the tile's corner falls in the view. Rows above and below the world are left out.
 */
export function viewTiles(zoom, o, w, h, size) {
  const n = Math.pow(2, zoom), out = [];
  const x0 = Math.floor(o.x / size), x1 = Math.floor((o.x + w) / size);
  const y0 = Math.floor(o.y / size), y1 = Math.floor((o.y + h) / size);
  for (let tx = x0; tx <= x1; tx++) {
    for (let ty = y0; ty <= y1; ty++) {
      if (ty < 0 || ty >= n) continue;
      const x = ((tx % n) + n) % n;
      out.push({ key: zoom + "/" + x + "/" + ty, z: zoom, x, y: ty, left: tx * size - o.x, top: ty * size - o.y });
    }
  }
  return out;
}

/**
 * The tile `up` zoom levels above tile (z, x, y) that covers it: {z, x, y, k, cx, cy}. `k` is how many of the finer
 * tiles span it each way (2 to the power `up`), and (cx, cy) is which of those k by k places the finer tile takes,
 * counted from its top-left corner. Null where there is no such level (`up` under 1, or above zoom 0).
 */
export function tileAbove(z, x, y, up) {
  if (!(up >= 1) || z - up < 0) return null;
  const k = Math.pow(2, up), px = Math.floor(x / k), py = Math.floor(y / k);
  return { z: z - up, x: px, y: py, k, cx: x - px * k, cy: y - py * k };
}

/**
 * Where a stand-in's image goes so that the part of it covering the finer tile fills that tile's place. `a` is
 * tileAbove's answer, (`left`, `top`) the finer tile's corner in the view and `size` a tile's edge. The image is
 * enlarged `a.k` times and moved up and left by the finer tile's place in it; `clip` is the margin to hide on each
 * side (top, right, bottom, left, as CSS inset() takes them) so that it does not cover the neighboring tiles.
 */
export function standInBox(a, left, top, size) {
  return {
    left: left - a.cx * size, top: top - a.cy * size, size: size * a.k,
    clip: [a.cy * size, (a.k - 1 - a.cx) * size, (a.k - 1 - a.cy) * size, a.cx * size],
  };
}

/**
 * The tile layer in the element `el`. `urlOf(z, x, y)` gives a tile's address and `size` a tile's edge in pixels.
 * `env` is for a test: {makeImage, setTimeout, clearTimeout}; the page's own are used without it.
 *
 * `show(tiles)` is called on every redraw with viewTiles' answer. A tile new to the view is asked for; one already
 * there is moved to its place; one no longer in the view is dropped, its retry with it. `counts()` says how the tiles
 * in the view stand: {all, shown, standIn, waiting}.
 */
export function makeTileLayer(el, urlOf, size, env) {
  const E = env || {};
  const makeImage = E.makeImage || (() => new Image());
  const later = E.setTimeout || ((f, ms) => setTimeout(f, ms));
  const cancel = E.clearTimeout || ((t) => clearTimeout(t));
  const slots = new Map();                 // a tile's key -> its slot

  const live = (s) => slots.get(s.key) === s;
  const put = (img, left, top) => { img.style.left = left + "px"; img.style.top = top + "px"; };

  /** The stand-in's image put where the slot is now. */
  function placeStandIn(s) {
    const b = standInBox(s.sub.a, s.left, s.top, size), st = s.sub.img.style;
    put(s.sub.img, b.left, b.top);
    st.width = st.height = b.size + "px";
    st.clipPath = "inset(" + b.clip.map((v) => v + "px").join(" ") + ")";
  }

  function dropStandIn(s) {
    if (s.sub) { s.sub.img.remove(); s.sub = null; }
  }

  /** A stand-in for the slot from `up` levels above. One that does not come is tried from the next level up. */
  function standIn(s, up) {
    const a = up <= TILE_STANDIN_UP ? tileAbove(s.z, s.x, s.y, up) : null;
    if (!a) return;
    const img = makeImage(), sub = { img, a, up, ok: false };
    img.dataset.s = s.key;                           // a stand-in, for the tile with this key
    img.style.visibility = "hidden";                 // shown once it has loaded
    img.onload = () => { if (live(s) && s.sub === sub) { sub.ok = true; img.style.visibility = ""; } };
    img.onerror = () => {
      if (!live(s) || s.sub !== sub) return;
      dropStandIn(s);
      if (!s.ok) standIn(s, up + 1);
    };
    s.sub = sub;
    placeStandIn(s);
    el.appendChild(img);                             // never beside its tile: a tile that loads takes it away
    img.src = urlOf(a.z, a.x, a.y);
  }

  /** The tile asked for. One that does not come gets a stand-in, and is asked for again after the wait. */
  function ask(s) {
    const img = makeImage();
    img.dataset.k = s.key;
    img.style.visibility = "hidden";                 // a tile that failed draws nothing, not the browser's broken image
    img.onload = () => {
      if (!live(s) || s.img !== img) return;
      s.ok = true; img.style.visibility = "";
      dropStandIn(s);
    };
    img.onerror = () => {
      if (!live(s) || s.img !== img) return;
      img.remove(); s.img = null;
      if (!s.sub) standIn(s, 1);
      s.timer = later(() => { s.timer = null; if (live(s)) ask(s); }, tileRetryMs(s.tries++));
    };
    s.img = img;
    put(img, s.left, s.top);
    el.appendChild(img);
    img.src = urlOf(s.z, s.x, s.y);
  }

  function drop(s) {
    if (s.timer != null) cancel(s.timer);
    if (s.img) s.img.remove();
    dropStandIn(s);
    slots.delete(s.key);
  }

  function show(tiles) {
    const want = new Set();
    for (const t of tiles) {
      want.add(t.key);
      let s = slots.get(t.key);
      if (!s) {
        s = { key: t.key, z: t.z, x: t.x, y: t.y, left: t.left, top: t.top, img: null, ok: false, tries: 0, timer: null, sub: null };
        slots.set(t.key, s);
        ask(s);
      } else if (s.left !== t.left || s.top !== t.top) {
        s.left = t.left; s.top = t.top;
        if (s.img) put(s.img, s.left, s.top);
        if (s.sub) placeStandIn(s);
      }
    }
    for (const s of [...slots.values()]) if (!want.has(s.key)) drop(s);
  }

  function counts() {
    let shown = 0, standing = 0;
    for (const s of slots.values()) { if (s.ok) shown++; else if (s.sub && s.sub.ok) standing++; }
    return { all: slots.size, shown, standIn: standing, waiting: slots.size - shown - standing };
  }

  return { show, counts, slots };
}
