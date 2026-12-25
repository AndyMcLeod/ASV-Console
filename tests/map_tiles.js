// tests/map_tiles.js - the chart's background tiles: a tile that did not come is asked for again, and the coarser
// chart stands in for it meanwhile.
//
// The operator, 2026-12-24: "On zoom levels 15 and greater ENC tiles are not completely populating the chart view."
// NOAA draws a tile when it is asked, and that day a tile took 8 to 30 s and more. The page asked for each tile once
// and hid one that failed for as long as it stayed in the view, so a chart never seen before came up in pieces and
// stayed that way. The console's half of the fault is tests/tile_route.py.
//
// DRIVEN: static/js/maptiles.js directly, its tile layer with images and timers of this suite's own; then the page's
// own loadTile (the chart-image check's tile read), lifted from asv.html and run against the same stand-ins.
//
//   1       the waits before a tile is asked for again
//   2-2c    the tiles a view shows: which, where, either side of the date line, none beyond the world
//   3-3b    the coarser tile that covers a tile, and where its image goes
//   4-4b    the layer: each tile asked for once and hidden until it loads
//   5-5g    a tile that did not come: its stand-in, the retry and its waits, the stand-in dropped when the tile lands,
//           a stand-in that did not come taken from further up, none above zoom 0
//   6-6d    the view moved: images follow, a tile out of the view is dropped with its retry and its stand-in, a late
//           answer for a dropped tile changes nothing, and a tile back in the view starts afresh
//   7       how the view stands, counted
//   8-8c    the chart-image check's tile read: asked again until its deadline, never past it, once with none
//   9-9b    the wiring: the page and the playback page both draw their tiles through the layer
//
//   node tests/map_tiles.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// ASV_APP points this at a SIDECAR copy of the tree for a mutation run, and ASV_HTML at a sidecar of the page alone.
"use strict";

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 4).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
let __finished = false;
process.on("beforeExit", () => {
  if (__finished) return;
  console.log("  FAIL 0. the suite stopped before finishing - something waited on an answer it was never given");
  console.log("\n1 CHECK(S) FAILED (stopped before finishing)");
  process.exitCode = 1;
});

const fs = require("fs");
const path = require("path");
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const ASV_HTML = process.env.ASV_HTML || path.join(APP, "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const PBH = fs.readFileSync(path.join(APP, "static", "playback.html"), "utf8").split("\r\n").join("\n");
const M = require(path.join(APP, "static", "js", "maptiles.js"));

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? cond() : cond);
        note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + String(note).slice(0, 900) + "]" : ""));
  if (!ok) fails++;
}
function grab(src, name) {
  const start = src.search(new RegExp("(async )?function " + name + "\\("));
  if (start < 0) throw new Error("function " + name + " not found (renamed?)");
  let k = src.indexOf("{", src.indexOf(")", start)), depth = 0;
  for (;;) { const c = src[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return src.slice(start, k + 1);
}
const J = JSON.stringify;
const same = (a, b) => J(a) === J(b);
const SIZE = 256;

// ── a page of this suite's own: an element that keeps its images in order, images that load or fail when told to,
//    and timers that run when told to ──────────────────────────────────────────────────────────────────────────────
function world() {
  const el = { kids: [],
    appendChild(img) { img.parent = el; el.kids.push(img); },
    insertBefore(img, ref) { img.parent = el; const i = el.kids.indexOf(ref); el.kids.splice(i < 0 ? el.kids.length : i, 0, img); } };
  const made = [], timers = [];
  let now = 0, nextId = 1;
  const makeImage = () => {
    const img = { dataset: {}, style: {}, src: "", onload: null, onerror: null, parent: null,
      remove() { if (img.parent) { const i = img.parent.kids.indexOf(img); if (i >= 0) img.parent.kids.splice(i, 1); img.parent = null; } } };
    made.push(img);
    return img;
  };
  const env = { makeImage,
    setTimeout(f, ms) { const t = { id: nextId++, f, at: now + ms, ms }; timers.push(t); return t.id; },
    clearTimeout(id) { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); } };
  const urlOf = (z, x, y) => "/tiles/" + z + "/" + x + "/" + y + ".png";
  const layer = M.makeTileLayer(el, urlOf, SIZE, env);
  return { el, made, timers, env, layer, urlOf,
    /** Time moved on by `ms`: every timer due is run, in the order it falls due. */
    tick(ms) { now += ms;
      for (;;) { const due = timers.filter((t) => t.at <= now).sort((a, b) => a.at - b.at)[0]; if (!due) break;
                 timers.splice(timers.indexOf(due), 1); due.f(); } },
    /** The image in the element for a tile (`data-k`) or standing in for one (`data-s`), or undefined. */
    tile(key) { return el.kids.find((i) => i.dataset.k === key); },
    standIn(key) { return el.kids.find((i) => i.dataset.s === key); },
    asked(url) { return made.filter((i) => i.src === url).length; } };
}
const T = (key, left, top) => { const [z, x, y] = key.split("/").map(Number); return { key, z, x, y, left, top }; };
const shown = (img) => !!img && img.style.visibility !== "hidden";

(async () => {
  // ── 1. the waits ────────────────────────────────────────────────────────────
  check("1. THE WAITS before a tile is asked for again, in order, the last repeated for as long as it is in the view; "
        + "a count that is no number, or under zero, is the first",
        () => same(M.TILE_RETRY_S, [2, 3, 5, 8, 12, 20, 30, 60])
              && same([0, 1, 2, 3, 4, 5, 6, 7, 8, 40].map(M.tileRetryMs), [2000, 3000, 5000, 8000, 12000, 20000, 30000, 60000, 60000, 60000])
              && M.tileRetryMs(-3) === 2000 && M.tileRetryMs(NaN) === 2000 && M.tileRetryMs(undefined) === 2000 && M.tileRetryMs(2.9) === 5000,
        () => J([0, 1, 2, 3, 4, 5, 6, 7, 8, 40].map(M.tileRetryMs)));

  // ── 2. the tiles a view shows ───────────────────────────────────────────────
  const v = M.viewTiles(15, { x: 9946 * SIZE + 100, y: 12030 * SIZE + 200 }, 600, 400, SIZE);
  check("2. A VIEW'S TILES: every tile the view touches and no other, each with its key and its own zoom, column and row",
        () => same(v.map((t) => t.key).sort(), ["15/9946/12030", "15/9946/12031", "15/9946/12032", "15/9947/12030", "15/9947/12031",
                                                 "15/9947/12032", "15/9948/12030", "15/9948/12031", "15/9948/12032"])
              && v.every((t) => t.key === t.z + "/" + t.x + "/" + t.y && t.z === 15),
        () => J(v.map((t) => t.key)));
  check("2b each tile's corner falls where the view puts it: the first 100 px left and 200 px above the view's corner, "
        + "the next a tile's width on",
        () => { const a = v.find((t) => t.key === "15/9946/12030"), b = v.find((t) => t.key === "15/9947/12031");
                return a.left === -100 && a.top === -200 && b.left === 156 && b.top === 56; },
        () => J(v.slice(0, 4)));
  const dl = M.viewTiles(3, { x: -300, y: -300 }, 700, 700, SIZE);
  check("2c EITHER SIDE OF THE DATE LINE the columns wrap into the world (column -2 is 6, -1 is 7) and keep their place "
        + "in the view; rows above the world's top, and below its bottom, are left out",
        () => same([...new Set(dl.map((t) => t.x))].sort(), [0, 1, 6, 7]) && dl.every((t) => t.y >= 0 && t.y < 8)
              && same(dl.filter((t) => t.x === 6).map((t) => t.left), [-212, -212]) && dl.find((t) => t.x === 7 && t.y === 0).left === 44
              && same([...new Set(dl.map((t) => t.y))].sort(), [0, 1])
              && M.viewTiles(1, { x: 0, y: 400 }, 100, 400, SIZE).every((t) => t.y === 1),
        () => J(dl.map((t) => [t.key, t.left, t.top])));

  // ── 3. the tile above, and where its image goes ─────────────────────────────
  check("3. THE COARSER TILE THAT COVERS A TILE: one level up it is half the column and row, and the tile is one of its "
        + "four quarters; three levels up, one of 64 places; none for no levels, and none above zoom 0",
        () => same(M.tileAbove(15, 9947, 12030, 1), { z: 14, x: 4973, y: 6015, k: 2, cx: 1, cy: 0 })
              && same(M.tileAbove(15, 9947, 12030, 3), { z: 12, x: 1243, y: 1503, k: 8, cx: 3, cy: 6 })
              && same(M.tileAbove(2, 3, 1, 2), { z: 0, x: 0, y: 0, k: 4, cx: 3, cy: 1 })
              && M.tileAbove(15, 1, 1, 0) === null && M.tileAbove(2, 3, 1, 3) === null && M.tileAbove(0, 0, 0, 1) === null,
        () => J([M.tileAbove(15, 9947, 12030, 1), M.tileAbove(15, 9947, 12030, 3), M.tileAbove(2, 3, 1, 2)]));
  check("3b ITS IMAGE IS PUT so that the part over the tile fills the tile's place: enlarged by the tiles it spans, moved "
        + "up and left by the tile's place in it, and hidden everywhere else - what is left showing is the tile's own "
        + "square, for every place in it",
        () => { for (const up of [1, 2, 4]) for (const [x, y] of [[9947, 12030], [8, 8], [5, 3], [1023, 0]]) {
                  const a = M.tileAbove(15, x, y, up), b = M.standInBox(a, 300, 120, SIZE);
                  const [ct, cr, cb, cl] = b.clip;
                  if (b.size !== SIZE * a.k || b.left + cl !== 300 || b.top + ct !== 120) return false;
                  if (b.size - cl - cr !== SIZE || b.size - ct - cb !== SIZE) return false;
                }
                return same(M.standInBox(M.tileAbove(15, 9947, 12030, 1), 300, 120, SIZE), { left: 44, top: 120, size: 512, clip: [0, 0, 256, 256] }); },
        () => J(M.standInBox(M.tileAbove(15, 9947, 12030, 1), 300, 120, SIZE)));

  // ── 4. the layer: tiles asked for ───────────────────────────────────────────
  { const W = world();
    W.layer.show([T("15/10/20", 0, 0), T("15/11/20", 256, 0)]);
    const a = W.tile("15/10/20"), b = W.tile("15/11/20");
    check("4. EACH TILE OF THE VIEW IS ASKED FOR ONCE, at its own address, put at its place, and hidden until it has "
          + "loaded: a tile that fails draws nothing",
          () => W.made.length === 2 && a.src === "/tiles/15/10/20.png" && b.src === "/tiles/15/11/20.png"
                && a.style.left === "0px" && b.style.left === "256px" && b.style.top === "0px" && !shown(a) && !shown(b),
          () => J(W.made.map((i) => [i.src, i.style])));
    a.onload();
    W.layer.show([T("15/10/20", 0, 0), T("15/11/20", 256, 0)]);
    W.layer.show([T("15/10/20", 0, 0), T("15/11/20", 256, 0)]);
    check("4b a tile that loaded is shown, and a redraw of the same view asks for nothing again",
          () => shown(a) && !shown(b) && W.made.length === 2 && W.timers.length === 0,
          () => "images made " + W.made.length + ", timers " + W.timers.length);
  }

  // ── 5. a tile that did not come ─────────────────────────────────────────────
  { const W = world(), K = "15/9947/12030";
    W.layer.show([T(K, 300, 120)]);
    const first = W.tile(K);
    first.onerror();
    const sub = W.standIn(K);
    check("5. A TILE THAT DID NOT COME is taken off the page, the tile one level up is asked for to stand in for it - "
          + "hidden until it loads, enlarged and clipped to the tile's own square - and the tile is to be asked for "
          + "again in 2 s",
          () => !W.tile(K) && sub && sub.src === "/tiles/14/4973/6015.png" && !shown(sub)
                && sub.style.left === "44px" && sub.style.top === "120px" && sub.style.width === "512px" && sub.style.height === "512px"
                && sub.style.clipPath === "inset(0px 0px 256px 256px)" && W.timers.length === 1 && W.timers[0].ms === 2000,
          () => J({ tile: !!W.tile(K), sub: sub && [sub.src, sub.style], timers: W.timers.map((t) => t.ms) }));
    sub.onload();
    W.tick(1999);
    const before = W.asked("/tiles/15/9947/12030.png");
    W.tick(1);
    const second = W.tile(K);
    check("5b THE RETRY: not before its wait is up; then the tile is asked for again at the same address, hidden until "
          + "it loads, with the stand-in still showing in its place",
          () => before === 1 && W.asked("/tiles/15/9947/12030.png") === 2 && second && second !== first && !shown(second)
                && shown(sub) && W.standIn(K) === sub,
          () => J({ before, after: W.asked("/tiles/15/9947/12030.png"), kids: W.el.kids.map((i) => i.dataset) }));
    const waits = [];
    for (let n = 0; n < 9; n++) { W.tile(K).onerror(); waits.push(W.timers[0].ms); W.tick(W.timers[0].ms); }
    check("5c EACH FAILURE WAITS LONGER, by the list, and the last wait is kept for as long as the tile is in the view; "
          + "the stand-in is asked for once and stays",
          () => same(waits, [3000, 5000, 8000, 12000, 20000, 30000, 60000, 60000, 60000]) && W.asked("/tiles/14/4973/6015.png") === 1
                && W.standIn(K) === sub && W.asked("/tiles/15/9947/12030.png") === 11,
          () => J({ waits, standInAsks: W.asked("/tiles/14/4973/6015.png"), tileAsks: W.asked("/tiles/15/9947/12030.png") }));
    const last = W.tile(K);
    last.onload();
    check("5d WHEN THE TILE LANDS it is shown and its stand-in is taken away; nothing more is asked for",
          () => shown(last) && !W.standIn(K) && W.el.kids.length === 1 && W.timers.length === 0,
          () => J({ shown: shown(last), standIn: !!W.standIn(K), kids: W.el.kids.length, timers: W.timers.length }));
  }
  { const W = world(), K = "15/9947/12030";
    W.layer.show([T(K, 0, 0)]);
    W.tile(K).onerror();
    const ups = [];
    for (let n = 0; n < 6; n++) { const s = W.standIn(K); if (!s) break; ups.push(s.src); s.onerror(); }
    check("5e A STAND-IN THAT DID NOT COME is taken from the next level up, four levels at most, and then there is "
          + "none: the place is empty until the tile lands, and the tile is still asked for again",
          () => same(ups, ["/tiles/14/4973/6015.png", "/tiles/13/2486/3007.png", "/tiles/12/1243/1503.png", "/tiles/11/621/751.png"])
                && M.TILE_STANDIN_UP === 4 && !W.standIn(K) && W.timers.length === 1,
          () => J({ ups, timers: W.timers.length }));
    W.tick(2000);
    W.tile(K).onerror();
    check("5f a tile whose stand-ins all failed looks for one again at its next failure, from one level up",
          () => W.standIn(K) && W.standIn(K).src === "/tiles/14/4973/6015.png",
          () => J(W.el.kids.map((i) => [i.dataset, i.src])));
    const Z = world();
    Z.layer.show([T("0/0/0", 0, 0)]);
    Z.tile("0/0/0").onerror();
    check("5g THE WHOLE WORLD'S ONE TILE has nothing above it: no stand-in, and it is asked for again like any other",
          () => Z.made.length === 1 && Z.timers.length === 1 && Z.timers[0].ms === 2000,
          () => J({ made: Z.made.length, timers: Z.timers.map((t) => t.ms) }));
  }

  // ── 6. the view moved ───────────────────────────────────────────────────────
  { const W = world(), A = "15/10/20", B = "15/11/20";
    W.layer.show([T(A, 0, 0), T(B, 256, 0)]);
    W.tile(A).onload();
    W.tile(B).onerror();
    W.standIn(B).onload();
    W.layer.show([T(A, -40, 30), T(B, 216, 30)]);
    check("6. A VIEW DRAGGED: a tile's image and a stand-in both move with it, and nothing is asked for again",
          () => W.tile(A).style.left === "-40px" && W.tile(A).style.top === "30px" && W.standIn(B).style.left === "-40px"
                && W.standIn(B).style.top === "30px" && W.standIn(B).style.clipPath === "inset(0px 0px 256px 256px)" && W.made.length === 3,
          () => J([W.tile(A).style, W.standIn(B).style, W.made.length]));
    const aImg = W.tile(A), bSub = W.standIn(B), n0 = W.made.length;
    W.layer.show([T("15/12/20", 0, 0)]);
    check("6b A TILE NO LONGER IN THE VIEW is dropped: its image, its stand-in and its retry with it",
          () => !W.tile(A) && !W.standIn(B) && W.el.kids.length === 1 && W.timers.length === 0 && W.made.length === n0 + 1,
          () => J({ kids: W.el.kids.map((i) => i.dataset), timers: W.timers.length }));
    aImg.onerror(); bSub.onerror(); bSub.onload();
    W.tick(120000);
    check("6c A LATE ANSWER FOR A DROPPED TILE changes nothing: no stand-in made, no retry set, nothing shown",
          () => W.el.kids.length === 1 && W.timers.length === 0 && W.made.length === n0 + 1,
          () => J({ kids: W.el.kids.length, timers: W.timers.length, made: W.made.length - n0 }));
    W.layer.show([T(A, 0, 0)]);
    check("6d a tile that comes back into the view is asked for afresh, its waits starting over",
          () => { W.tile(A).onerror(); return W.timers.length === 1 && W.timers[0].ms === 2000; },
          () => J(W.timers.map((t) => t.ms)));
  }

  // ── 7. how the view stands ──────────────────────────────────────────────────
  { const W = world(), ks = ["15/8/8", "15/9/8", "15/10/8", "15/11/8"];
    W.layer.show(ks.map((k, i) => T(k, i * 256, 0)));
    W.tile(ks[0]).onload();
    W.tile(ks[1]).onerror(); W.standIn(ks[1]).onload();
    W.tile(ks[2]).onerror();
    check("7. THE VIEW COUNTED: the tiles shown, those a stand-in covers, and those still empty - a stand-in asked for "
          + "and not yet loaded covers nothing",
          () => same(W.layer.counts(), { all: 4, shown: 1, standIn: 1, waiting: 2 }),
          () => J(W.layer.counts()));
  }

  // ── 8. the chart-image check's tile read (the page's own loadTile) ──────────
  { let now = 0, imgs = [], timers = [];
    const Image = function () { imgs.push(this); };
    const setTimeoutF = (f, ms) => { timers.push({ f, at: now + ms, ms }); };
    const DateF = { now: () => now };
    const loadTile = new Function("Image", "setTimeout", "Date", "TILE_URL", "tileRetryMs",
      "\"use strict\";" + grab(H, "loadTile") + "; return loadTile;")(Image, setTimeoutF, DateF, (z, x, y) => "/tiles/" + z + "/" + x + "/" + y + ".png", M.tileRetryMs);
    const fire = () => { const t = timers.shift(); now = t.at; t.f(); };
    const settle = async (p) => { let out = "pending"; p.then((x) => { out = x; }); await null; await null; return out; };

    let p = loadTile(15, 1, 2, 15000);
    const one = imgs[0];
    imgs[0].onerror();                                  // not yet: asked again in 2 s
    const waiting = await settle(p);
    fire();
    imgs[1].onload();
    const got = await settle(p);
    check("8. THE CHART-IMAGE CHECK'S TILE READ asks again for a tile that did not come: still waiting after the first "
          + "failure, asked again 2 s on at the same address, and answered with the image that loads",
          () => waiting === "pending" && imgs.length === 2 && one.src === "/tiles/15/1/2.png" && imgs[1].src === one.src && got === imgs[1] && now === 2000,
          () => J({ waiting, asks: imgs.length, now }));

    now = 0; imgs = []; timers = [];
    p = loadTile(15, 1, 2, 15000);
    const asks = [0];
    for (let n = 0; n < 8 && imgs[n]; n++) { imgs[n].onerror(); if (!timers.length) break; fire(); asks.push(now); }
    const gaveUp = await settle(p);
    check("8b ... UNTIL ITS DEADLINE AND NEVER PAST IT: asked at 0, 2, 5 and 10 s, and given up as no tile when the next "
          + "wait would end after the 15 s it was given - the scan is not held for a tile that is not coming",
          () => same(asks, [0, 2000, 5000, 10000]) && gaveUp === null && timers.length === 0,
          () => J({ asks, gaveUp, timers: timers.length }));

    now = 0; imgs = []; timers = [];
    p = loadTile(15, 1, 2);
    imgs[0].onerror();
    const once = await settle(p);
    const q = loadTile(15, 1, 3, 0); imgs[1].onerror();
    const onceZero = await settle(q);
    check("8c WITH NO DEADLINE it is asked for once, and a failure is no tile at once",
          () => once === null && onceZero === null && imgs.length === 2 && timers.length === 0,
          () => J({ once, onceZero, asks: imgs.length, timers: timers.length }));
  }

  // ── 9. the wiring ───────────────────────────────────────────────────────────
  const render = grab(H, "render");
  check("9. THE CHART draws its tiles through the layer: the page brings the module, makes one layer in its tile "
        + "element at the tile route's address, and every redraw hands it the view's tiles - no image is made, and "
        + "none hidden for failing, in the redraw itself; the chart-image check's read is given its deadline",
        () => /import \{[^}]*\bmakeTileLayer\b[^}]*\} from "\/static\/js\/maptiles\.js";/.test(H)
              && /const TILE_URL = \(z, x, y\) => `\/tiles\/\$\{z\}\/\$\{x\}\/\$\{y\}\.png`;/.test(H)
              && /const tileLayer = makeTileLayer\(tilesEl, TILE_URL, TILE\);/.test(H)
              && /tileLayer\.show\(viewTiles\(zoom, o, w, h, TILE\)\);/.test(render)
              && !/new Image\(|onerror/.test(render)
              && /loadTile\(z, x0\+i, y0\+j, t0 \+ CHART_INK_DEADLINE_MS\)/.test(grab(H, "scanChartInk")),
        () => "render mentions: " + (render.match(/tileLayer\.[a-z]+|new Image|onerror/g) || []).join(", "));
  const pbRender = grab(PBH, "render");
  check("9b THE PLAYBACK PAGE draws its tiles through the same layer once its module has brought it: the layer made "
        + "once, the old loop's images taken away first, every redraw handing it the view's tiles, and a redraw asked "
        + "for when the module lands",
        () => /import \{ makeTileLayer, viewTiles \} from "\/static\/js\/maptiles\.js";/.test(PBH)
              && /window\.PBT = \{ makeTileLayer, viewTiles \};/.test(PBH) && /window\.pbtReady = \(\)=>\{ render\(\); \};/.test(PBH)
              && /if \(typeof window\.pbtReady === "function"\) window\.pbtReady\(\);/.test(PBH)
              && /if\(!pbTileLayer\)\{\s*tilesEl\.querySelectorAll\("img"\)\.forEach\(img=>img\.remove\(\)\);/.test(pbRender)
              && /pbTileLayer = window\.PBT\.makeTileLayer\(tilesEl, \(z,x,y\)=>TILE_URL\(z\)\(x,y\), TILE\);/.test(pbRender)
              && /pbTileLayer\.show\(window\.PBT\.viewTiles\(zoom, o, w, h, TILE\)\);/.test(pbRender),
        () => "playback render mentions: " + (pbRender.match(/pbTileLayer[.a-zA-Z ]*=?|window\.PBT\.[a-zA-Z]+/g) || []).join(", "));

  __finished = true;
  console.log("\n" + (fails ? fails + " CHECK(S) FAILED (" + ran + " ran)" : "all checks passed (" + ran + ")"));
  process.exit(fails ? 1 : 0);
})();
