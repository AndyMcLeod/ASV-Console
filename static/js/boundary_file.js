// static/js/boundary_file.js - SURVEY AREAS FROM A FILE (Andy, 2026-10-16: "For some surveys the boundary box is critical
// and should have a draw mode or an input mode for pre-drawn surveys"; asked how a pre-drawn boundary should come in, he
// chose importing a file. 2026-11-27: "The boundary area I attempted to import has 5999 corners. Can this be accommodated
// with an update or should the imported files have reduced corners?" - an update, then: "also a GEOJSON boundary survey
// file may come in with multiple survey areas. Generate a process to define each independently and sequence them for
// survey").
//
// EVERY AREA in a GeoJSON, KML or CSV file, each as [{lat, lon}] - the ring the Survey tab's Bounded mode fills with
// lines; the page lists them when there is more than one (asv.html, THE AREAS FROM A FILE). Pure (no DOM, no fetch), so
// the page and tests/boundary_file.js run the same code. It never guesses quietly: what it could not use is said in
// `notes` (an area it could not read and why, a hole it could not use, a CSV read longitude-first), and a file with no area it
// can use is refused in words (`error`), never turned into a boundary somewhere else.
//   GeoJSON (.geojson, .json): every Polygon - its outer ring - and every polygon of a MultiPolygon, in a Feature, a
//     FeatureCollection or a GeometryCollection; a closed LineString as a ring. Coordinates are longitude, latitude (the
//     standard's order). Each area is named by its feature - its id and its name, "P01 North Ledge", or the one
//     it has (ID_KEYS, TITLE_KEYS; else the feature's own id) - else "Area <n>", n its feature's place in the file;
//     and a feature of several polygons gives one area each, "(part k of n)".
//   KML (.kml): each Placemark's Polygons (their outerBoundaryIs), or a closed LinearRing / LineString; "lon,lat[,alt]".
//   CSV / text (.csv, .txt): one corner a line. A header names the columns (lat/latitude/y,
//     lon/long/lng/longitude/x); with none, latitude then longitude - the order the console's own fields use - unless
//     the first column passes 90 where the second never does, which can only be longitude first (then said). One area,
//     unless a header column names the area each line is in (an id, a block - CSV_AREA_COLS - or a name, TITLE_KEYS):
//     then each of its values is an area, named by it (said). A value that comes back after another's is another area
//     of that name, numbered (said: 2026-12-11).
// AN AREA'S HOLES (a Polygon's inner rings, a KML Polygon's innerBoundaryIs) are KEPT with it (`holePts`), and the page
// cuts its lines where they cross them (2026-12-11, the operator's call: "Cut lines at holes"); a hole it cannot use - one
// that crosses itself, encloses nothing or lies outside its area - is left out and said. AN AREA'S LINE SPACING, where
// the file gives one (`line_half_width_m`, SPACING_KEYS: a feature's property, a KML Placemark's ExtendedData, a CSV
// column holding one value down the area), is read as the spacing itself (`spacing`, the operator's call) - one that is
// not a number from SPACING_FILE_MIN_M to SPACING_FILE_MAX_M is said and not used.
// A GeoJSON naming EPSG:4326 - whose own axis order is latitude, longitude, though GeoJSON's is longitude, latitude - is
// read whichever way puts its first area nearer her, where the page says where she is (`opts.near`); latitude first is
// said (the review of 2026-11-29, its 36: a file so written landed at 70 S unsaid).
// Names left alike in a list are numbered, "North (2)". An outline that crosses itself, one over the 180th meridian, and
// a GeoJSON that names a coordinate system other than longitude-latitude degrees are refused in their own words.
// A KMZ is a zipped KML: refused, with what to do.
//
// ⚠ THE CORNERS ON A STRAIGHT EDGE GO, AND ONLY THOSE (2026-11-27). An exported area often carries corners part-way
// along a straight edge - a densified line, a raster's run of steps. A corner within STRAIGHT_TOL_M (1 mm) of the edge
// its kept neighbors make is dropped (dropStraight): the edge moves no more than that, either way, and every corner
// dropped is held to that edge, not only to the one before it (at most STRAIGHT_RUN_MAX in a row - a longer run keeps a
// corner ON its edge every so often). Nothing else is simplified: the survey lines run to
// within 5 cm of the area's edge (AREA_EDGE_M), so an outline cut by a coarser simplifier would carry them past the
// boundary wherever it bulged out. The page clips lines to thousands of corners at a redraw's cost (geometry.js
// ringGrid), so an area keeps every corner it needs, up to BOUNDARY_FILE_MAX_PTS.

export const BOUNDARY_FILE_MAX_BYTES = 20 * 1024 * 1024;   // a region's survey areas in one file
export const BOUNDARY_FILE_MAX_PTS = 20000;               // corners in one area, once those on its straight edges are gone
export const AREA_LIST_MAX = 200;                          // areas listed out of one file
export const AREA_LIST_CORNERS_MAX = 150000;               // ... and corners, all its areas together (= asv_console.py
                                                           // AREA_CORNERS_MAX: the console holds a list that size as JSON)
export const AREA_HOLES_MAX = 200;                         // holes kept with one area (= asv_console.py AREA_HOLES_MAX)
export const SPACING_FILE_MIN_M = 0.1;                     // a file's line spacing is taken from this ...
export const SPACING_FILE_MAX_M = 10000;                   // ... to this, in meters
export const AREA_NAME_MAX = 120;                          // = surveys.js SURVEY_NAME_MAX: a listed area names its survey
export const STRAIGHT_TOL_M = 0.001;                       // a corner this close to its neighbors' straight edge goes
export const STRAIGHT_RUN_MAX = 256;                       // corners dropped in a row, at most (bounds the work)
const DUP_DEG = 1e-9;                                      // a corner repeated (the closing one, or doubled) is one corner
// the properties that name an area - its NAME (first found wins) and its ID (first found wins, else the feature's own
// id): an area with both is "<id> <name>" ("P01 North Ledge"), with one, that one (2026-11-27: his target file
// names one area of thirteen, and numbers every one by `target_id`)
const TITLE_KEYS = ["name", "Name", "NAME", "label", "Label", "LABEL", "title", "Title", "TITLE"];
const ID_KEYS = ["area_id", "AREA_ID", "areaId", "target_id", "TARGET_ID", "targetId", "survey_id", "SURVEY_ID", "surveyId",
                 "block_id", "BLOCK_ID", "blockId", "id", "ID", "Id"];
// a CSV's header columns that can name the area a line's corner is in (lower case - a header is read so)
// the property, KML Data or CSV column that gives an area's LINE SPACING in meters (2026-12-11: the operator's area file
// carries `line_half_width_m` on each area, read as the spacing itself - his call)
const SPACING_KEYS = ["line_half_width_m", "LINE_HALF_WIDTH_M"];
const CSV_AREA_COLS = ["area_id", "areaid", "target_id", "targetid", "survey_id", "surveyid", "block_id", "blockid",
                       "polygon_id", "polygonid", "id", "area", "block", "target", "polygon", "feature", "part"];

const M_PER_DEG = 111320;
/** Square meters inside a ring of {lat, lon} (a local flat plane about its middle - survey scale). */
export function ringAreaM2(pts){
  if(!pts || pts.length < 3) return 0;
  const lat0 = pts.reduce((s, p) => s + p.lat, 0) / pts.length, k = Math.cos(lat0 * Math.PI / 180) * M_PER_DEG;
  let a = 0;
  for(let i = 0; i < pts.length; i++){
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += (p.lon * k) * (q.lat * M_PER_DEG) - (q.lon * k) * (p.lat * M_PER_DEG);
  }
  return Math.abs(a) / 2;
}
/** The ring's middle (the mean of its corners) - where the chart is taken to look at it. */
export function ringMiddle(pts){
  return {lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length, lon: pts.reduce((s, p) => s + p.lon, 0) / pts.length};
}

/**
 * The ring without the corners that lie on a straight edge: a corner goes when it, and every corner dropped since the
 * last one kept, is within `tolM` (STRAIGHT_TOL_M) of the SEGMENT from that kept corner to the next corner - so no
 * dropped corner is more than tolM off the edge that replaces it, and a spike (a corner past the segment's end) stays.
 * The walk starts at the corner first in (east, north) order, which no segment between two other corners passes
 * through, and the corners kept keep the file's order. A ring of fewer than 4 corners comes back as it is.
 */
export function dropStraight(pts, tolM){
  const tol = tolM == null ? STRAIGHT_TOL_M : tolM, n = pts ? pts.length : 0;
  if(n < 4 || !(tol > 0)) return (pts || []).map((p) => ({lat: p.lat, lon: p.lon}));
  const mid = ringMiddle(pts), kx = Math.cos(mid.lat * Math.PI / 180) * M_PER_DEG;
  const X = new Float64Array(n), Y = new Float64Array(n);
  for(let i = 0; i < n; i++){ X[i] = (pts[i].lon - mid.lon) * kx; Y[i] = (pts[i].lat - mid.lat) * M_PER_DEG; }
  let s = 0;
  for(let i = 1; i < n; i++) if(X[i] < X[s] || (X[i] === X[s] && Y[i] < Y[s])) s = i;
  const off = (c, a, b) => {
    const dx = X[b] - X[a], dy = Y[b] - Y[a], L2 = dx * dx + dy * dy;
    let t = L2 > 0 ? ((X[c] - X[a]) * dx + (Y[c] - Y[a]) * dy) / L2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(X[c] - X[a] - t * dx, Y[c] - Y[a] - t * dy);
  };
  const keep = [s];
  let a = s, run = [];
  for(let k = 1; k < n; k++){
    const c = (s + k) % n, q = (s + k + 1) % n;
    if(run.length < STRAIGHT_RUN_MAX && off(c, a, q) <= tol && run.every((r) => off(r, a, q) <= tol)) run.push(c);
    else { keep.push(c); a = c; run = []; }
  }
  keep.sort((x, y) => x - y);
  return keep.map((i) => ({lat: pts[i].lat, lon: pts[i].lon}));
}

/** The file's kind, by its name, else by what it starts with. */
function kindOf(name, text){
  const ext = (String(name || "").toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";
  if(ext === "kmz") return "kmz";
  if(ext === "geojson" || ext === "json") return "geojson";
  if(ext === "kml") return "kml";
  if(ext === "csv" || ext === "txt") return "csv";
  const t = String(text || "").replace(/^﻿/, "").trimStart();
  if(t.startsWith("{")) return "geojson";
  if(/<kml[\s>]|<coordinates[\s>]/i.test(t.slice(0, 4096))) return "kml";
  return "csv";
}

/** A candidate ring: its corners, its name, how many holes it had and their corners (`hr`), the feature (1, 2 ... in the
 *  file) it is part of, and the line spacing its file gives it (`sp`: what was there, read by spacingSaid). */
const ring = (pts, name, holes, feat, hr, sp) => ({pts, name: name || "", holes: holes || 0, feat: feat || 1, hr: hr || [],
                                                  sp: sp == null ? null : sp});

/** NAMES LEFT ALIKE ARE TOLD APART (the review of 2026-11-29): the second "North" of a list is "North (2)", the third
 *  "North (3)", in the list's order - two areas of one name made two surveys of one name, and the list's rows could not
 *  be told apart. A name made so is never one the list already holds. In place; an empty name is left as it is. */
function numberTwins(areas){
  const seen = new Map(), used = new Set(areas.map((a) => a.name));
  for(const a of areas){
    const k = (seen.get(a.name) || 0) + 1;
    seen.set(a.name, k);
    if(k < 2 || !a.name) continue;
    let i = k, nm;
    do { const tail = " (" + i + ")"; nm = a.name.slice(0, AREA_NAME_MAX - tail.length) + tail; i++; } while(used.has(nm));
    used.add(nm);
    a.name = nm;
  }
}

/** WHERE A RING'S OUTLINE CROSSES ITSELF, if it does - {lat, lon} of a crossing - else null (the review of 2026-11-29: a
 *  bow-tie was refused as "its corners lie on one line", or taken with the DIFFERENCE of its two lobes as its area).
 *  Two edges that are not neighbors cross when each one's ends lie either side of the other, by more than a millimeter:
 *  corners that only touch an edge are not taken for a crossing. Each edge is binned into the cells of a grid over the
 *  ring's own extent that it PASSES THROUGH (not its bounding box: a star's 19 000 spikes overlap box on box), so a ring
 *  of BOUNDARY_FILE_MAX_PTS corners is read in a fraction of a second, not by every pair. */
export function ringCrossing(pts){
  const n = pts ? pts.length : 0;
  if(n < 4) return null;
  const lat0 = pts.reduce((s, p) => s + p.lat, 0) / n, kx = Math.cos(lat0 * Math.PI / 180);
  const X = new Float64Array(n), Y = new Float64Array(n), L = new Float64Array(n);
  for(let i = 0; i < n; i++){ X[i] = pts[i].lon * kx; Y[i] = pts[i].lat; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for(let i = 0; i < n; i++){
    x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); y0 = Math.min(y0, Y[i]); y1 = Math.max(y1, Y[i]);
    const j = (i + 1) % n;
    L[i] = Math.hypot(X[j] - X[i], Y[j] - Y[i]) || 1;        // edge i's length: a side is judged by distance off it
  }
  const G = Math.max(1, Math.ceil(3 * Math.sqrt(n))), cw = (x1 - x0) / G || 1, ch = (y1 - y0) / G || 1;
  const bx = (x) => Math.min(G - 1, Math.max(0, Math.floor((x - x0) / cw)));
  const by = (y) => Math.min(G - 1, Math.max(0, Math.floor((y - y0) / ch)));
  const padX = cw * 1e-6, padY = ch * 1e-6;                  // a crossing on a cell's border is in the cells either side
  const TOL = 1e-8;                                          // degrees off a line (about a millimeter): on it, not across
  const side = (a, b, c) => {                                // which side of edge a (a to b) corner c lies: -1, 0 or 1
    const d = ((X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a])) / L[a];
    return d > TOL ? 1 : d < -TOL ? -1 : 0;
  };
  const cell = new Map();
  let hit = null;
  const meet = (i, i2, key) => {                             // edge i against the edges already in a cell, then into it
    let list = cell.get(key);
    if(!list) cell.set(key, (list = []));
    const ix0 = Math.min(X[i], X[i2]), ix1 = Math.max(X[i], X[i2]), iy0 = Math.min(Y[i], Y[i2]), iy1 = Math.max(Y[i], Y[i2]);
    for(let k = 0; k < list.length; k++){
      const e = list[k], e2 = (e + 1) % n;
      if(e === i2 || e2 === i) continue;                     // neighbors share a corner
      if(ix1 < Math.min(X[e], X[e2]) || Math.max(X[e], X[e2]) < ix0 || iy1 < Math.min(Y[e], Y[e2]) || Math.max(Y[e], Y[e2]) < iy0) continue;
      const s1 = side(i, i2, e), s2 = side(i, i2, e2);
      if(!s1 || !s2 || s1 === s2) continue;
      const s3 = side(e, e2, i), s4 = side(e, e2, i2);
      if(s3 && s4 && s3 !== s4){
        const ca = Math.abs((X[e2] - X[e]) * (Y[i] - Y[e]) - (Y[e2] - Y[e]) * (X[i] - X[e]));
        const cb = Math.abs((X[e2] - X[e]) * (Y[i2] - Y[e]) - (Y[e2] - Y[e]) * (X[i2] - X[e]));
        const t = ca / (ca + cb) || 0;
        hit = {lat: Y[i] + t * (Y[i2] - Y[i]), lon: (X[i] + t * (X[i2] - X[i])) / kx};
        return;
      }
    }
    list.push(i);
  };
  for(let i = 0; i < n && !hit; i++){
    const i2 = (i + 1) % n, ax = X[i], ay = Y[i], ex = X[i2] - ax, ey = Y[i2] - ay;
    const lo = Math.min(ax, X[i2]), hi = Math.max(ax, X[i2]);
    // each column the edge spans, and the rows its y covers within that column
    for(let gx = bx(lo - padX), gx1 = bx(hi + padX); gx <= gx1 && !hit; gx++){
      let ya = ay, yb = Y[i2];
      if(ex !== 0){
        const xa = Math.max(lo, x0 + gx * cw - padX), xb = Math.min(hi, x0 + (gx + 1) * cw + padX);
        ya = ay + (xa - ax) / ex * ey; yb = ay + (xb - ax) / ex * ey;
      }
      for(let gy = by(Math.min(ya, yb) - padY), gy1 = by(Math.max(ya, yb) + padY); gy <= gy1 && !hit; gy++) meet(i, i2, gx * G + gy);
    }
  }
  return hit;
}
const crossSay = (x) => "its outline crosses itself (near " + x.lat.toFixed(5) + ", " + x.lon.toFixed(5) + ") - an area's "
  + "edges must not cross: redraw it, or make it two areas that do not";

/** A feature's name: its id and its name - the first of ID_KEYS (else its own id) and of TITLE_KEYS its properties hold,
 *  text or a number - "<id> <name>", or the one it has, else "". A name that already holds its id is not given it twice. */
function nameOf(o){
  const p = o && o.properties;
  const ok = (v) => (typeof v === "string" && v.trim() !== "") || (typeof v === "number" && Number.isFinite(v));
  const first = (keys) => { if(p && typeof p === "object") for(const k of keys) if(ok(p[k])) return String(p[k]).trim(); return ""; };
  const title = first(TITLE_KEYS), id = first(ID_KEYS) || (o && ok(o.id) ? String(o.id).trim() : "");
  return title && id && !title.includes(id) ? id + " " + title : title || id;
}

// ── GeoJSON ──────────────────────────────────────────────────────────────────────────────────────────────────────────
function geojsonRings(text){
  let g;
  try{ g = JSON.parse(String(text).replace(/^﻿/, "")); }
  catch(e){ return {error: "it is not valid JSON (" + String(e.message || e).slice(0, 80) + ")"}; }
  // ⚠ A FILE THAT NAMES ITS COORDINATE SYSTEM (the old GeoJSON's `crs` member; the review of 2026-11-29): one naming a
  // projected system was read as degrees. Only longitude-latitude degrees are taken (CRS84, EPSG 4326 / 4269 / 4258 /
  // 4979); any other is refused by its name.
  const crs = g && typeof g === "object" ? g.crs : null;
  let latFirst = false;
  if(crs && typeof crs === "object"){
    const cn = crs.properties && typeof crs.properties.name === "string" ? crs.properties.name : "";
    latFirst = /EPSG:(?:[\d.]*:)?4326$/i.test(cn.trim());    // its own order latitude first (parseBoundaryFile decides)
    if(!/CRS:?84\b|EPSG:(?:[\d.]*:)?(4326|4269|4258|4979)$/i.test(cn.trim()))
      return {error: "it names its coordinate system as \"" + String(cn || crs.type || "?").slice(0, 60) + "\" - an area must be "
                   + "in degrees of longitude and latitude: export it in WGS 84 (EPSG:4326)"};
  }
  const out = [], open = [];
  const pos = (c) => Array.isArray(c) && c.length >= 2 ? {lat: +c[1], lon: +c[0]} : {lat: NaN, lon: NaN};
  // a LINE is an area only when it closes on itself; an open one is said, not joined up
  const lineRing = (pts, nm, f, sp) => { if(pts.length >= 4 && same(pts[0], pts[pts.length - 1])) out.push(ring(pts, nm, 0, f, [], sp)); else open.push(pts); };
  // a polygon's outer ring, and its inner rings - its holes - kept with it
  const polyRing = (pc, nm, f, sp) => out.push(ring((pc[0] || []).map(pos), nm, pc.length - 1, f,
                                                    pc.slice(1).map((h) => (Array.isArray(h) ? h : []).map(pos)), sp));
  let feats = 0;
  const walk = (o, name, f, sp) => {
    if(!o || typeof o !== "object") return;
    switch(o.type){
      case "FeatureCollection": (o.features || []).forEach((x) => walk(x, null, null, null)); break;
      case "Feature": { const p = o.properties; walk(o.geometry, nameOf(o) || name, f || ++feats, spacingIn(p, (k) => p[k])); break; }
      case "GeometryCollection": { const ff = f || ++feats; (o.geometries || []).forEach((x) => walk(x, name, ff, sp)); break; }
      case "Polygon": if(Array.isArray(o.coordinates) && o.coordinates.length) polyRing(o.coordinates, name, f || ++feats, sp); break;
      case "MultiPolygon": { const ff = f || ++feats;
        (o.coordinates || []).forEach((pc) => { if(Array.isArray(pc) && pc.length) polyRing(pc, name, ff, sp); }); break; }
      case "LineString": lineRing((o.coordinates || []).map(pos), name, f || ++feats, sp); break;
      case "MultiLineString": { const ff = f || ++feats; (o.coordinates || []).forEach((lc) => lineRing((lc || []).map(pos), name, ff, sp)); break; }
      default: break;
    }
  };
  walk(g, null, null, null);
  return {rings: out, open: open.length, latFirst};
}

// ── KML ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Read with patterns, not a DOM parser (tests run in Node): the elements it needs are few and flat. A namespace prefix
// (<kml:Polygon>) is allowed on every one.
const tag = (n) => "(?:[A-Za-z0-9_]+:)?" + n;
function kmlCoords(s){
  return String(s).trim().split(/\s+/).filter(Boolean).map((t) => { const c = t.split(","); return {lat: +c[1], lon: +c[0]}; });
}
function kmlRings(text){
  const t = String(text).replace(/^﻿/, "").replace(/<!--[\s\S]*?-->/g, "");
  const out = [];
  let open = 0;
  const reBlock = (n) => new RegExp("<" + tag(n) + "\\b[^>]*>([\\s\\S]*?)</" + tag(n) + "\\s*>", "gi");
  const nameIn = (s) => { const m = new RegExp("<" + tag("name") + "\\b[^>]*>([\\s\\S]*?)</" + tag("name") + "\\s*>", "i").exec(s);
    return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim() : ""; };
  const coordsIn = (s) => { const m = new RegExp("<" + tag("coordinates") + "\\b[^>]*>([\\s\\S]*?)</" + tag("coordinates") + "\\s*>", "i").exec(s);
    return m ? kmlCoords(m[1]) : null; };
  // a Placemark's ExtendedData: <Data name="k"><value>v</value></Data> or <SimpleData name="k">v</SimpleData>
  const dataIn = (s, k) => {
    const q = k.replace(/[^A-Za-z0-9_]/g, "");
    const m = new RegExp("<" + tag("Data") + "\\b[^>]*name=[\"']" + q + "[\"'][^>]*>[\\s\\S]*?<" + tag("value") + "\\b[^>]*>([\\s\\S]*?)</"
                         + tag("value") + "\\s*>", "i").exec(s)
           || new RegExp("<" + tag("SimpleData") + "\\b[^>]*name=[\"']" + q + "[\"'][^>]*>([\\s\\S]*?)</" + tag("SimpleData") + "\\s*>", "i").exec(s);
    return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim() : undefined;
  };
  const fromPart = (s, nm, f) => {
    let found = false;
    const sp = spacingIn(s, (k) => dataIn(s, k));
    for(const m of s.matchAll(reBlock("Polygon"))){
      found = true;
      const outer = new RegExp("<" + tag("outerBoundaryIs") + "\\b[^>]*>([\\s\\S]*?)</" + tag("outerBoundaryIs") + "\\s*>", "i").exec(m[1]);
      const pts = coordsIn(outer ? outer[1] : m[1]);
      const inner = [...m[1].matchAll(reBlock("innerBoundaryIs"))].map((x) => coordsIn(x[1]) || []);
      if(pts) out.push(ring(pts, nm, inner.length, f, inner, sp));
    }
    if(found) return;
    const rest = s;
    for(const m of rest.matchAll(reBlock("LinearRing"))){ const pts = coordsIn(m[1]); if(pts){ out.push(ring(pts, nm, 0, f, [], sp)); found = true; } }
    if(found) return;
    for(const m of rest.matchAll(reBlock("LineString"))){
      const pts = coordsIn(m[1]);
      if(pts && pts.length >= 4 && same(pts[0], pts[pts.length - 1])) out.push(ring(pts, nm, 0, f, [], sp)); else if(pts) open++;
    }
  };
  const marks = [...t.matchAll(reBlock("Placemark"))];
  if(marks.length) marks.forEach((m, i) => fromPart(m[1], nameIn(m[1]), i + 1));
  else fromPart(t, "", 1);
  return {rings: out, open};
}

// ── CSV / text ───────────────────────────────────────────────────────────────────────────────────────────────────────
function csvRings(text){
  const lines = String(text).replace(/^﻿/, "").split(/\r\n|\n|\r/);
  const rows = [];
  lines.forEach((ln, i) => { const s = ln.trim(); if(s && !s.startsWith("#")) rows.push({n: i + 1, s}); });
  if(!rows.length) return {error: "it holds no lines to read"};
  const sep = (s) => s.includes("\t") ? "\t" : s.includes(";") ? ";" : s.includes(",") ? "," : null;
  const split = (s) => { const d = sep(s); return (d ? s.split(d) : s.split(/\s+/)).map((x) => x.trim().replace(/^"(.*)"$/, "$1")); };
  const num = (x) => x !== "" && Number.isFinite(+x);
  let latCol = 0, lonCol = 1, header = false, notes = [], nm = [];
  const first = split(rows[0].s);
  // an EMPTY field is not a word: a line ending in its separator ("43.1,-70.2,") is not a header (the review of 2026-11-29)
  if(first.some((x) => x !== "" && !num(x))){
    header = true;
    nm = first.map((x) => x.toLowerCase());
    const la = nm.findIndex((x) => /^(lat|latitude|y)\b|lat/.test(x) && !/lon|lng/.test(x));
    const lo = nm.findIndex((x) => /^(lon|long|lng|longitude|x)\b|lon|lng/.test(x));
    if(la < 0 || lo < 0) return {error: "its header (\"" + rows[0].s.slice(0, 60) + "\") names no latitude and longitude columns"};
    latCol = la; lonCol = lo;
  }
  const body = header ? rows.slice(1) : rows, pts = [], recs = [];
  for(const r of body){
    const f = split(r.s);
    const a = f[latCol], b = f[lonCol];
    if(!num(a) || !num(b)) return {error: "line " + r.n + " (\"" + r.s.slice(0, 40) + "\") is not two numbers in decimal degrees"};
    pts.push({lat: +a, lon: +b});
    recs.push(f);
  }
  // ⚠ A CSV OF SEVERAL AREAS (the review of 2026-11-29): its corners were joined into ONE ring - two squares 9 km apart
  // made one area between them. A header column that names an area (CSV_AREA_COLS - an id, an area, a block, a target, a
  // polygon - or a name, label or title, TITLE_KEYS) whose value
  // changes down the file, one run of a value's lines at least 3 long, makes each run its own area, named by its value.
  // A column of corner numbers (every line its own value) or a ring closed on its first corner's number (one line coming
  // back) is not such a column, and the file is one area, as before.
  // ⚠ A VALUE THAT COMES BACK (2026-12-11; the review of 2026-11-29, its 33's "left"): two "North" areas apart in the
  // file were read as ONE ring through the area between them, and refused as crossing itself. Each run is its own area
  // now - the second "North (2)", numbered as names left alike are - and said.
  const spCol = header ? nm.findIndex((x) => SPACING_KEYS.some((k) => k.toLowerCase() === x)) : -1;
  // the spacing a run of lines gives its area: its column's ONE value down those lines, else nothing
  const spOf = (rowsOf) => {
    if(spCol < 0) return null;
    const v = String(recs[rowsOf[0]][spCol] == null ? "" : recs[rowsOf[0]][spCol]).trim();
    return v !== "" && rowsOf.every((j) => String(recs[j][spCol] == null ? "" : recs[j][spCol]).trim() === v) ? v : null;
  };
  if(header && body.length){
    const cols = (keys) => keys.map((k) => nm.indexOf(k)).filter((i, j, a) => i >= 0 && i !== latCol && i !== lonCol && i !== spCol && a.indexOf(i) === j);
    const runsOf = (c) => {
      const runs = [];
      for(let j = 0; j < recs.length; j++){
        const v = String(recs[j][c] == null ? "" : recs[j][c]).trim(), last = runs[runs.length - 1];
        if(last && last.v === v){ last.rows.push(j); continue; }
        runs.push({v, rows: [j]});
      }
      // as before where no value comes back (one run at least 3 lines); where one does, EVERY run must be an area's
      // lines (3 at least) - a corner number, or a ring's closing line, is a run of one, and such a column splits nothing
      const back = runs.some((g, k) => runs.findIndex((x) => x.v === g.v) < k);
      return runs.length >= 2 && (back ? runs.every((g) => g.rows.length >= 3) : runs.some((g) => g.rows.length >= 3)) ? runs : null;
    };
    const idc = cols(CSV_AREA_COLS), tic = cols(TITLE_KEYS.map((k) => k.toLowerCase()));
    for(const c of idc.concat(tic)){
      const runs = runsOf(c);
      if(!runs) continue;
      // an id or a name beside the column that splits the file names the area only where it holds ONE value down that
      // area's lines (the review of 2026-11-29, its second round): a column of corner numbers beside a name column named
      // the areas after their first corner, "1 North", "1 South"
      const val = (j, x) => String(recs[j][x] == null ? "" : recs[j][x]).trim();
      const cell = (g, cs) => { for(const x of cs){ const v = val(g.rows[0], x); if(v && g.rows.every((j) => val(j, x) === v)) return v; } return ""; };
      const rings = runs.map((g, k) => {
        const id = idc.includes(c) ? g.v : cell(g, idc), title = tic.includes(c) ? g.v : cell(g, tic);
        return ring(g.rows.map((j) => pts[j]), title && id && !title.includes(id) ? id + " " + title : title || id, 0, k + 1, [], spOf(g.rows));
      });
      const back = runs.filter((g, k) => runs.findIndex((x) => x.v === g.v) < k).map((g) => g.v);
      notes.push(back.length
        ? "read as " + runs.length + " areas, one for each run of its \"" + first[c] + "\" column's values - "
          + [...new Set(back)].slice(0, 3).map((v) => "\"" + v + "\"").join(", ") + (new Set(back).size > 3 ? " and more" : "")
          + " come" + (new Set(back).size === 1 ? "s" : "") + " back further down, made another area of that name"
        : "read as " + runs.length + " areas, one for each value of its \"" + first[c] + "\" column");
      return {rings, open: 0, notes};
    }
  }
  // no header: latitude first, as the console's own fields - unless the FIRST column passes 90 where the second never
  // does, which only longitude can (in US waters both are inside 90, so this cannot rescue a longitude-first file there;
  // the banner says where the area landed, so a misread is seen)
  if(!header && pts.some((p) => Math.abs(p.lat) > 90) && pts.every((p) => Math.abs(p.lon) <= 90)){
    pts.forEach((p) => { const x = p.lat; p.lat = p.lon; p.lon = x; });
    notes.push("read as longitude, latitude - its first column passes 90 degrees");
  }
  return {rings: [ring(pts, "", 0, 1, [], spOf(pts.map((_, j) => j)))], open: 0, notes};
}

function same(a, b){ return Math.abs(a.lat - b.lat) < DUP_DEG && Math.abs(a.lon - b.lon) < DUP_DEG; }

/** The line spacing a feature gives: the first of SPACING_KEYS it holds (`get(k)`), as it is - read by spacingSaid. */
function spacingIn(o, get){
  if(o == null || typeof o !== "object" && typeof o !== "string") return null;
  for(const k of SPACING_KEYS){ const v = get(k); if(v !== undefined && v !== null && String(v).trim() !== "") return v; }
  return null;
}
/** A spacing as the file gave it made meters: {sp} from SPACING_FILE_MIN_M to SPACING_FILE_MAX_M, or {bad: what it was}. */
function spacingSaid(v){
  if(v == null) return {};
  const n = typeof v === "number" ? v : typeof v === "string" && /^\s*[+]?(\d+\.?\d*|\.\d+)\s*$/.test(v) ? +v : NaN;
  return Number.isFinite(n) && n >= SPACING_FILE_MIN_M && n <= SPACING_FILE_MAX_M ? {sp: n} : {bad: String(v).slice(0, 24)};
}

/** Is p inside the ring (even-odd, in degrees: survey scale)? */
function inRing(p, pts){
  let inside = false;
  for(let i = 0, j = pts.length - 1; i < pts.length; j = i++){
    const a = pts[i], b = pts[j];
    if((a.lat > p.lat) !== (b.lat > p.lat) && p.lon < (b.lon - a.lon) * (p.lat - a.lat) / (b.lat - a.lat) + a.lon) inside = !inside;
  }
  return inside;
}
/** One of an area's holes made usable: {pts} - its corners real positions, none repeated, its straight edges' corners
 *  gone, every one inside its area (`outer`, the area's kept corners) - or {error} in words. */
function cleanHole(raw, outer){
  const pts = [];
  for(const p of raw){
    if(!Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180)
      return {error: "a corner is not a position"};
    if(!pts.length || !same(pts[pts.length - 1], p)) pts.push({lat: p.lat, lon: p.lon});
  }
  if(pts.length > 1 && same(pts[0], pts[pts.length - 1])) pts.pop();
  if(pts.length < 3) return {error: "it encloses nothing"};
  if(ringAreaM2(pts) < 1) return {error: ringCrossing(pts) ? "its outline crosses itself" : "it encloses nothing"};   // (a bow-tie's lobes cancel)
  const kept = dropStraight(pts);
  if(kept.length > BOUNDARY_FILE_MAX_PTS) return {error: "it has more than " + BOUNDARY_FILE_MAX_PTS + " corners"};
  if(kept.length < 3 || ringAreaM2(kept) < 1) return {error: "it encloses nothing"};
  if(ringCrossing(kept)) return {error: "its outline crosses itself"};
  if(!kept.every((p) => inRing(p, outer))) return {error: "it is not inside its area"};
  return {pts: kept};
}

/** One candidate ring made an area: {pts, inFile, dropped} - the corners real positions in degrees, none repeated, its
 *  straight edges' corners gone - or {error} in words. */
function cleanRing(raw){
  const pts = [];
  for(const p of raw){
    if(!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return {error: "a corner of its area is not a position"};
    if(Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180)
      return {error: "a corner (" + p.lat + ", " + p.lon + ") is not in degrees of latitude and longitude - export it in WGS 84 (EPSG:4326)"};
    if(!pts.length || !same(pts[pts.length - 1], p)) pts.push({lat: p.lat, lon: p.lon});
  }
  if(pts.length > 1 && same(pts[0], pts[pts.length - 1])) pts.pop();
  if(pts.length < 3) return {error: "its area has " + pts.length + " corner(s) - an area needs at least 3"};
  // ⚠ AN AREA OVER THE 180TH MERIDIAN (the review of 2026-11-29): its longitudes were taken at face value, so a 1.6 km²
  // area at 180 degrees read as 28 000 km² spanning the world, its middle at longitude 0
  let lo = Infinity, hi = -Infinity;
  for(const p of pts){ if(p.lon < lo) lo = p.lon; if(p.lon > hi) hi = p.lon; }
  if(hi - lo > 180)
    return {error: "its area spans " + Math.round(hi - lo) + " degrees of longitude - it crosses the 180th meridian, which "
                 + "an area here cannot: split it at 180 degrees"};
  if(ringAreaM2(pts) < 1){
    const x = ringCrossing(pts);
    return {error: x ? crossSay(x) : "its area encloses nothing - its corners lie on one line"};
  }
  const kept = dropStraight(pts);
  if(kept.length > BOUNDARY_FILE_MAX_PTS)
    return {error: "its area has " + pts.length + " corners" + (kept.length < pts.length ? " (" + kept.length + " once those on its straight edges go)" : "")
                 + ", more than " + BOUNDARY_FILE_MAX_PTS};
  const cross = ringCrossing(kept);
  if(cross) return {error: crossSay(cross)};
  if(kept.length < 3 || ringAreaM2(kept) < 1) return {error: "its area encloses nothing - its corners lie on one line"};
  return {pts: kept, inFile: pts.length, dropped: pts.length - kept.length};
}

/** A GEOJSON NAMING EPSG:4326 READ LATITUDE FIRST WHERE THAT PUTS IT NEARER HER (2026-12-11; the review of 2026-11-29,
 *  its 36's "left": such a file written latitude first landed at 70 S, unsaid). EPSG:4326's own axis order is latitude,
 *  longitude, though GeoJSON's is longitude, latitude, and files are written both ways under that name. Where every
 *  coordinate reads either way and `near` (her position) is given, the rings - and their holes - are turned to latitude
 *  first in place when that puts the first ring's middle nearer her; the note saying so, else "". */
function latFirstRead(rings, near){
  if(!near || !Number.isFinite(near.lat) || !Number.isFinite(near.lon)) return "";
  const all = (f) => rings.every((g) => g.pts.every(f) && g.hr.every((h) => h.every(f)));
  if(!all((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lon) <= 90 && Math.abs(p.lat) <= 180)) return "";
  const km = (p) => {
    const r = Math.PI / 180, a = Math.sin((p.lat - near.lat) * r / 2) ** 2
      + Math.cos(p.lat * r) * Math.cos(near.lat * r) * Math.sin((p.lon - near.lon) * r / 2) ** 2;
    return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(a)));
  };
  const m = ringMiddle(rings[0].pts), asRead = km(m), turned = km({lat: m.lon, lon: m.lat});
  if(!(turned < asRead)) return "";
  const flip = (p) => { const x = p.lat; p.lat = p.lon; p.lon = x; };
  rings.forEach((g) => { g.pts.forEach(flip); g.hr.forEach((h) => h.forEach(flip)); });
  const say = (d) => d < 10 ? d.toFixed(1) : String(Math.round(d));
  return "read latitude first: it names EPSG:4326, whose order is latitude, longitude, and so its first area lies "
    + say(turned) + " km from her - read longitude first it lay " + say(asRead) + " km away";
}

/**
 * THE SURVEY AREAS IN A FILE: {kind: "GeoJSON"|"KML"|"CSV", areas: [{pts: [{lat, lon}], name, holes, holePts, inFile,
 * dropped, spacing?}], notes: [...]} - or {error}. Every area the file holds, in its order, up to AREA_LIST_MAX of them and
 * AREA_LIST_CORNERS_MAX corners in all (its holes' corners counted); one it cannot use is left
 * out and said in `notes`, and only a file with NO area it can use is refused. `holes` is how many the file gives it,
 * `holePts` those it can use (AREA_HOLES_MAX at most), `spacing` the line spacing its file gives it, in meters. `pts`,
 * `name`, `holes`, `holePts`, `inFile`, `dropped` and `spacing` are also the FIRST area's - what a one-area import puts on
 * the card. `opts.near` ({lat, lon}, her position): see latitude first, in the header.
 */
export function parseBoundaryFile(name, text, opts){
  const kind = kindOf(name, text);
  if(kind === "kmz") return {error: "a KMZ is a zipped KML - unzip it (rename it .zip and open it) and import the .kml inside"};
  if(text == null || String(text).length === 0) return {error: "the file is empty"};
  if(String(text).length > BOUNDARY_FILE_MAX_BYTES) return {error: "the file is larger than " + (BOUNDARY_FILE_MAX_BYTES >> 20) + " MB"};
  const label = kind === "geojson" ? "GeoJSON" : kind === "kml" ? "KML" : "CSV";
  const r = kind === "geojson" ? geojsonRings(text) : kind === "kml" ? kmlRings(text) : csvRings(text);
  if(r.error) return {error: "its " + label + " could not be read: " + r.error};
  if(!r.rings.length)
    return {error: "the " + label + " holds no area" + (r.open ? " - " + r.open + " line(s) that do not close on themselves, which are not an area" : "")};
  const flipNote = r.latFirst ? latFirstRead(r.rings, opts && opts.near) : "";
  const parts = new Map();
  r.rings.forEach((g) => parts.set(g.feat, (parts.get(g.feat) || 0) + 1));
  const many = r.rings.length > 1, k = new Map(), areas = [], skipped = [], holesOff = [], spBad = [];
  // THE LIST STOPS AT ITS FIRST AREA PAST EITHER BUDGET - AREA_LIST_MAX areas, AREA_LIST_CORNERS_MAX corners - and
  // every area from there on is left out, said in `notes`: a list never skips one area to take a smaller one after it.
  let over = 0, stop = "", total = 0;
  for(const g of r.rings){
    const of = parts.get(g.feat), i = (k.get(g.feat) || 0) + 1;
    k.set(g.feat, i);
    const nm = ((g.name || (many ? "Area " + g.feat : "")) + (of > 1 ? " (part " + i + " of " + of + ")" : "")).slice(0, AREA_NAME_MAX);
    if(!stop && areas.length >= AREA_LIST_MAX) stop = "areas";
    if(stop){ over++; continue; }
    const c = cleanRing(g.pts);
    if(c.error){ skipped.push({name: nm, why: c.error}); continue; }
    // its holes: each it can use kept (AREA_HOLES_MAX at most), each it cannot said
    const holePts = [];
    g.hr.forEach((h, j) => {
      const why = holePts.length >= AREA_HOLES_MAX ? "more than " + AREA_HOLES_MAX + " holes" : null, hc = why ? {error: why} : cleanHole(h, c.pts);
      if(hc.error) holesOff.push({name: nm, k: j + 1, why: hc.error}); else holePts.push(hc.pts);
    });
    const n = c.pts.length + holePts.reduce((s, h) => s + h.length, 0);
    if(total + n > AREA_LIST_CORNERS_MAX){ stop = "corners"; over++; continue; }
    total += n;
    const sp = spacingSaid(g.sp);
    if(sp.bad != null) spBad.push({name: nm, v: sp.bad});
    areas.push(Object.assign({pts: c.pts, name: nm, holes: g.holes, holePts, inFile: c.inFile, dropped: c.dropped},
                             sp.sp ? {spacing: sp.sp} : {}));
  }
  numberTwins(areas);
  if(!areas.length){
    const w = skipped[0];
    return {error: many ? "none of its " + r.rings.length + " areas could be used - the first, \"" + w.name + "\": " + w.why : w.why};
  }
  const notes = (r.notes || []).slice();
  if(flipNote) notes.push(flipNote);
  if(skipped.length)
    notes.push(skipped.length + " area(s) in the file could not be used and are not listed: "
      + skipped.slice(0, 3).map((x) => "\"" + x.name + "\" (" + x.why + ")").join("; ") + (skipped.length > 3 ? "; and " + (skipped.length - 3) + " more" : ""));
  if(over) notes.push(stop === "corners"
    ? "the file holds more corners than the " + AREA_LIST_CORNERS_MAX + " one list keeps - its last " + over + " area(s) were not read"
    : "the file holds more areas than the " + AREA_LIST_MAX + " listed - the " + over + " after them were not read");
  if(r.open) notes.push(r.open + " line(s) in the file do not close on themselves - they are not areas");
  // ⚠ AN AREA'S HOLES ARE KEPT, AND ITS LINES CUT AT THEM (2026-12-11, the operator's call): they were counted and said
  // "not used", and the lines ran straight through them
  const holed = areas.filter((a) => a.holePts.length), nh = holed.reduce((s, a) => s + a.holePts.length, 0);
  if(areas.length === 1 && holed.length)
    notes.push("its " + nh + " hole(s) are kept: the lines are cut where they cross them");
  else if(holed.length)
    notes.push(holed.length + " of the areas have holes (" + nh + " in all), kept: their lines are cut where they cross them");
  if(holesOff.length)
    notes.push(holesOff.length + " hole(s) could not be used and are not kept - the lines run through them: "
      + holesOff.slice(0, 3).map((x) => "\"" + x.name + "\" hole " + x.k + " (" + x.why + ")").join("; ")
      + (holesOff.length > 3 ? "; and " + (holesOff.length - 3) + " more" : ""));
  const spaced = areas.filter((a) => a.spacing);
  if(spaced.length)
    notes.push(areas.length === 1 ? "its line spacing is the file's line_half_width_m, " + spaced[0].spacing + " m"
                                  : spaced.length + " of the areas take their line spacing from the file's line_half_width_m");
  if(spBad.length)
    notes.push("line_half_width_m is not a spacing from " + SPACING_FILE_MIN_M + " to " + SPACING_FILE_MAX_M + " m, and was not used, for "
      + spBad.slice(0, 3).map((x) => "\"" + x.name + "\" (\"" + x.v + "\")").join(", ") + (spBad.length > 3 ? " and " + (spBad.length - 3) + " more" : ""));
  const a0 = areas[0];
  return Object.assign({kind: label, areas, notes, pts: a0.pts, name: a0.name, holes: a0.holes, holePts: a0.holePts, inFile: a0.inFile,
                        dropped: a0.dropped}, a0.spacing ? {spacing: a0.spacing} : {});
}

/**
 * SEVERAL FILES PICKED AT ONCE (2026-11-29, Andy: "GEOJSON file selection in survey-Boundaries allows only a single file
 * select at a time. Is it possible to select multiple boundary files simultaneously"): their areas made ONE list, as a
 * file of several areas is - {kind, areas, notes, label, keyText, files} for the page's importAreaList, or {error}.
 *   - The files are taken IN THE ORDER OF THEIR NAMES, whatever order the picker gave them, so the same files picked
 *     again give the same rows (A1..) and the same key (the page's: the label and a hash of keyText, which holds every
 *     name and text) - the list's order, set for them, is kept, and the areas already in the plan are known.
 *   - An area keeps its own name; one a file holds alone with none is named after its file ("north_block" from
 *     north_block.geojson); the areas of a file of several carry its name first ("blocks · Alpha"), so two files' "Area 1"
 *     are told apart; and one file's lone area named as another's is given its file's name first too. Names still alike
 *     after that - a lone area named after its file, as x.geojson's and x.kml's both are - are numbered by numberTwins,
 *     "x", "x (2)", as one file's two "North" areas are.
 *   - ALL OR NOTHING: a file it cannot read refuses the whole pick, named - a list quietly short of an area would leave
 *     that area unsurveyed with nothing on the card to say so. Pick again without it, or fix it.
 *   - The list's budgets hold for the files together, as for one file (AREA_LIST_MAX areas, AREA_LIST_CORNERS_MAX
 *     corners): the list stops at its first area past either, said in `notes`. BOUNDARY_FILE_MAX_BYTES is what one pick
 *     reads, its files together.
 */
export function mergeBoundaryFiles(files, opts){
  const fs = (Array.isArray(files) ? files : [])
    .map((f) => ({name: String(f && f.name != null ? f.name : "a file"), text: f && f.text != null ? String(f.text) : ""}))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.text < b.text ? -1 : a.text > b.text ? 1 : 0));
  if(fs.length < 2) return {error: "two or more files make one list - a single file is imported on its own"};
  if(fs.reduce((s, f) => s + f.text.length, 0) > BOUNDARY_FILE_MAX_BYTES)
    return {error: "the " + fs.length + " files together are larger than " + (BOUNDARY_FILE_MAX_BYTES >> 20) + " MB"};
  const areas = [], notes = [], kinds = [];
  let over = 0, stop = "", total = 0;
  for(const f of fs){
    const r = parseBoundaryFile(f.name, f.text, opts);
    if(r.error) return {error: f.name + ": " + r.error, file: f.name};
    if(!kinds.includes(r.kind)) kinds.push(r.kind);
    const stem = f.name.replace(/\.[^.]*$/, "") || f.name, alone = r.areas.length === 1;
    for(const n of r.notes) notes.push(f.name + ": " + n);
    for(const a of r.areas){
      if(!stop && areas.length >= AREA_LIST_MAX) stop = "areas";
      const n = a.pts.length + (a.holePts || []).reduce((s, h) => s + h.length, 0);
      if(!stop && total + n > AREA_LIST_CORNERS_MAX) stop = "corners";
      if(stop){ over++; continue; }
      total += n;
      areas.push(Object.assign({}, a, {name: alone ? (a.name || stem) : stem + " · " + a.name, stem, alone}));
    }
  }
  const seen = new Map();
  areas.forEach((a) => seen.set(a.name, (seen.get(a.name) || 0) + 1));
  for(const a of areas){
    if(a.alone && seen.get(a.name) > 1 && a.name !== a.stem) a.name = a.stem + " · " + a.name;
    a.name = a.name.slice(0, AREA_NAME_MAX);
    delete a.stem; delete a.alone;
  }
  numberTwins(areas);
  if(over) notes.push(stop === "corners"
    ? "the files hold more corners than the " + AREA_LIST_CORNERS_MAX + " one list keeps - their last " + over + " area(s) were not read"
    : "the files hold more areas than the " + AREA_LIST_MAX + " listed - the " + over + " after them were not read");
  let label = fs.length + " files: ", shown = 0;
  for(const f of fs){
    const add = (shown ? ", " : "") + f.name;
    if(shown && label.length + add.length > 140) break;
    label += add; shown++;
  }
  if(shown < fs.length) label += " and " + (fs.length - shown) + " more";
  return {kind: kinds.join(" + "), areas, notes, label, keyText: fs.map((f) => f.name + "\u0000" + f.text).join("\u0000\u0000"),
          files: fs.length};
}
