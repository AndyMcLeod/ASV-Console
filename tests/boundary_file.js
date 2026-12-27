// tests/boundary_file.js - SURVEY AREAS FROM A FILE (static/js/boundary_file.js, and the page's use of it).
//
// Andy, 2026-10-16: "For some surveys the boundary box is critical and should have a draw mode or an input mode for
// pre-drawn surveys. Otherwise, allow the unbounded survey pattern 3 point draw functionality"; asked how a pre-drawn
// boundary should come in, he chose importing a file. 2026-11-27: "The boundary area I attempted to import has 5999
// corners. Can this be accommodated with an update ...?" and "a GEOJSON boundary survey file may come in with multiple
// survey areas. Generate a process to define each independently and sequence them for survey". The Survey tab's
// Bounded mode reads EVERY area out of a GeoJSON, KML or CSV file - one goes on the card, several make a list worked
// through into the plan, an area a survey; what it could not use is said, and a file it cannot read is refused in
// words - never turned into an area somewhere else. Here, over files written in the test:
//   1-1d  GEOJSON: a Polygon's outer ring, longitude first; a FeatureCollection's every area, named, holes kept; a
//         MultiPolygon; a closed LineString as a ring, an open one refused; projected coordinates refused; not JSON refused;
//   2-2c  KML: each Placemark's Polygon - its name, its outer ring, "lon,lat,alt", its holes kept; a namespace prefix; a
//         closed LinearRing / LineString with no Polygon; a KMZ refused with what to do;
//   3-3d  CSV: a header naming lat/lon in either order (and X/Y); none - latitude first, the console's order; a first
//         column past 90 read longitude-first and said; semicolons, tabs, spaces, comments, a byte-order mark; a line
//         that is not two numbers refused with its number;
//   4-4b  THE CORNERS: the closing corner and doubled ones dropped; fewer than 3, more than the cap, or all on one line
//         refused; the area and middle (ringAreaM2, ringMiddle); the kind by name, else by content;
//   6-6b  THE CORNERS ON A STRAIGHT EDGE dropped (within 1 mm), and only those; the cap counts the corners kept;
//   7-7c  A FILE OF MANY AREAS: each named (an id and a name), the unusable said, the list's area and corner budgets;
//   5-5e5 THE PAGE: one area onto the card, a file of none refused, the picker in the window pressed, the wiring, the
//         corners' dots thinned; the areas' ink - a band clipped inside its own ring, a dark casing, the list's own
//         dash (5e-5e3), the playback page's same ink only where the plan was Bounded (5e4), and the areas drawn over
//         the chart and its keep-outs but under the marks, the AIS and the plan (5e5); the band and tint even-odd,
//         as the pattern is clipped (5e6), and the chart's dangers' crosses drawn again over them (5e7);
//   5f-5k THE AREAS FROM A FILE: the list nearest first, Add to plan (the page's own commitPattern) naming, tagging and
//         bringing the next area on with the spacing carried, what is in the plan read from the plan, the card's link,
//         the rows' actions, the list read at startup.
//   9g-9j (2026-12-11, step 6 of the outstanding list) AN AREA'S HOLES KEPT (holePts; one outside its area or crossing
//         itself left out, and said); ITS LINE SPACING from its file's line_half_width_m (the operator's call: the
//         spacing), a bad one said; A CSV AREA THAT COMES BACK further down another area of that name; A GEOJSON NAMING
//         EPSG:4326 WRITTEN LATITUDE FIRST turned where that puts it nearer her, and said.
//   5t, 5e8, 5u THE PAGE'S SIDE OF THEM: an area's holes onto the card with it and its file's spacing laid - or said not
//         laid over a spacing set on the card - a file with none clearing the card's old holes, her position handed to
//         the parser for one file or several (5t); the holes drawn in the area's own path (5e8); a list's rows carrying
//         each area's holes and spacing, a listed area's on the card with it and said, Clear taking them off, and the
//         next area's banner saying its file's spacing (5u).
//   8-8c  MANY FILES AT ONCE (2026-11-29, Andy: "Is it possible to select multiple boundary files simultaneously"):
//         mergeBoundaryFiles - one list in the order of the files' names, each area named, all or nothing on a file it
//         cannot read, the list's budgets for the files together; 5r-5s the page's picker for several (the controls
//         window sending their texts together) and one list of them through the page's own importAreaList, the same
//         files again the same list.
//
// PROVEN BY MUTATION for 8-8c and 5r-5s (sidecar mutants, 2026-11-29, each killed): the files taken in the picker's order -> 8; a lone
// unnamed area not named after its file, or a file of several without its name first -> 8; a bad file skipped instead
// of refusing the pick -> 8b, 5r; the twin names left alike -> 8b; the byte total unchecked -> 8b; the budgets
// per file only -> 8c; the controls window importing instead of sending -> 5r; a size refused only after reading ->
// 5r; several files imported as the first alone -> 5r; the key from the picker's order -> 5s; the chart's relay of
// several, or the input's `multiple`, gone -> 5d. 13 of 13.
// PROVEN BY MUTATION for 5e2-5e5 (sidecar mutants, the review of 2026-11-30, each killed): the band's clip never undone, or clipped
// to a box and not the ring -> 5e2, 5e3; the areas drawn back over the marks and the plan, or under the keep-out
// hatching -> 5e5; playback drawing an area kept on Pattern, reading an old plan's open ring as Bounded, with no tint,
// its band's clip never undone, over the plan's lines, or in a thinner casing than the page's -> 5e4. 10 of 10.
// PROVEN BY MUTATION for 5e6-5e7 (the review of the review, each killed): the card's or playback's clip or tint nonzero -> 5e6;
// the crosses' pass gone from render, or before the areas; drawn with ENC off, on Pattern, hidden, or with no area;
// not culled off the chart; the layer drawing its own inline cross -> 5e7. 12 of 12.
//
// AN AREA'S HOLES, ITS FILE'S SPACING, A CSV NAME THAT COMES BACK, LATITUDE FIRST (9g-9k, 5t, 5u, 5e8; 2026-12-11/12,
// step 6 of the outstanding list) - PROVEN BY MUTATION (mutate_step6.py: a sidecar copy, one change at a time): 29 of
// the parser's 30 mutants killed here - B3, B4, B9, B12, B15, B22, B29 and B30 only once 9g-9k were made to catch them
// (a 201st hole, a hole crossing itself with unequal lobes, a spacing just out of range, a CSV spacing that changes,
// short runs of names that come back, a file that cannot be latitude first, a list's corner budget counting hole
// corners, in one file and over two). The 30th, the spacing column no longer barred from the columns read for names,
// is equivalent: no name or title key is a spacing key. And 17 of the page's 45 killed here - its holes and spacing
// onto the card, the list's rows and its next area's banner, the holes drawn, her position handed over, Clear, Reset
// and an area drawn by hand.
//
//   node tests/boundary_file.js   # exit 0 = pass

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

const path = require("path");
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const B = require(path.join(APP, "static", "js", "boundary_file.js"));

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok;
  try { ok = !!(typeof cond === "function" ? cond() : cond); }
  catch (e) { ok = false; detail = "THREW: " + e.message; }
  if (typeof detail === "function") { try { detail = detail(); } catch (e) { detail = "detail threw: " + e.message; } }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (detail ? "   [" + detail + "]" : ""));
  if (!ok) fails++;
}
console.log("A survey area from a file:");

// a 1 km x 600 m box off New Castle, corners counter-clockwise, longitude first as GeoJSON and KML write them
const SW = [-70.70, 43.06], SE = [-70.6877, 43.06], NE = [-70.6877, 43.0654], NW = [-70.70, 43.0654];
const RING = [SW, SE, NE, NW, SW];
const LL = (c) => ({ lat: c[1], lon: c[0] });
const near = (p, c) => Math.abs(p.lat - c[1]) < 1e-9 && Math.abs(p.lon - c[0]) < 1e-9;
const corners = (r) => r && r.pts && r.pts.length === 4 && near(r.pts[0], SW) && near(r.pts[1], SE) && near(r.pts[2], NE) && near(r.pts[3], NW);
const say = (r) => JSON.stringify(r && (r.error ? { error: r.error } : { n: r.pts.length, kind: r.kind, name: r.name, notes: r.notes, p0: r.pts[0] }));

// ── 1. GeoJSON ───────────────────────────────────────────────────────────────────────────────────────────────────────
const poly = { type: "Polygon", coordinates: [RING] };
const g1 = B.parseBoundaryFile("area.geojson", JSON.stringify(poly));
const hole = [[-70.695, 43.062], [-70.693, 43.062], [-70.693, 43.063], [-70.695, 43.062]];
const fc = { type: "FeatureCollection", features: [
  { type: "Feature", properties: { name: "Block A" }, geometry: { type: "Polygon", coordinates: [RING, hole] } },
  { type: "Feature", properties: { name: "Block B" }, geometry: { type: "Polygon", coordinates: [RING.map((c) => [c[0] + 0.02, c[1]])] } }] };
const g1b = B.parseBoundaryFile("blocks.json", JSON.stringify(fc));
const names = (r) => (r.areas || []).map((a) => a.name).join(" / ");
check("1. GEOJSON: a Polygon's outer ring, longitude first, the closing corner dropped - four corners in order; in a "
      + "FeatureCollection EVERY area, in the file's order, each with its name - the first's hole SAID",
      () => corners(g1) && g1.kind === "GeoJSON" && g1.notes.length === 0 && g1.areas.length === 1 && g1.name === ""
            && corners(g1b) && g1b.name === "Block A" && names(g1b) === "Block A / Block B"
            && Math.abs(g1b.areas[1].pts[0].lon - (SW[0] + 0.02)) < 1e-9 && g1b.areas[0].holes === 1 && g1b.areas[1].holes === 0
            && g1b.notes.some((n) => /1 of the areas have holes \(1 in all\), kept: their lines are cut where they cross them/.test(n))
            && g1b.areas[0].holePts.length === 1 && g1b.areas[1].holePts.length === 0
            && !g1b.notes.some((n) => /were not used|first of/.test(n) && !/holes/.test(n)),
      () => say(g1) + " | " + say(g1b) + " | " + names(g1b));
const g1c = B.parseBoundaryFile("multi.geojson", JSON.stringify({ type: "Feature", properties: { area_id: "GOM-7" }, geometry: { type: "MultiPolygon", coordinates: [[RING], [RING.map((c) => [c[0], c[1] + 0.01])]] } }));
const g1d = B.parseBoundaryFile("ring.geojson", JSON.stringify({ type: "LineString", coordinates: RING }));
const g1e = B.parseBoundaryFile("track.geojson", JSON.stringify({ type: "LineString", coordinates: RING.slice(0, 4) }));
check("1b. a MultiPolygon gives ONE AREA A POLYGON, named by its feature (an area_id here) with its part - 'part 1 of 2', "
      + "'part 2 of 2'; a LineString that closes on itself is an area; one that does not is REFUSED - a line is not an area",
      () => corners(g1c) && names(g1c) === "GOM-7 (part 1 of 2) / GOM-7 (part 2 of 2)" && corners(g1d)
            && /holds no area - 1 line\(s\) that do not close on themselves/.test(g1e.error || ""),
      () => say(g1c) + " | " + names(g1c) + " | " + say(g1d) + " | " + say(g1e));
const proj = B.parseBoundaryFile("utm.geojson", JSON.stringify({ type: "Polygon", coordinates: [[[350000, 4770000], [351000, 4770000], [351000, 4771000], [350000, 4770000]]] }));
const bad = B.parseBoundaryFile("broken.geojson", "{ \"type\": \"Polygon\", ");
check("1c. coordinates that are not degrees (a projected file) are REFUSED, saying to export in WGS 84; a file that is not "
      + "JSON is refused as such",
      () => /not in degrees of latitude and longitude - export it in WGS 84/.test(proj.error || "")
            && /its GeoJSON could not be read: it is not valid JSON/.test(bad.error || ""),
      () => say(proj) + " | " + say(bad));

// ── 2. KML ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const kc = (r) => r.map((c) => c[0] + "," + c[1] + ",0").join(" ");
const KML = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Job 1016</name>
  <Placemark><name>North block</name><Polygon><outerBoundaryIs><LinearRing><coordinates>
    ${kc(RING)}
  </coordinates></LinearRing></outerBoundaryIs><innerBoundaryIs><LinearRing><coordinates>${kc(hole)}</coordinates></LinearRing></innerBoundaryIs></Polygon></Placemark>
  <Placemark><name>South block</name><Polygon><outerBoundaryIs><LinearRing><coordinates>${kc(RING)}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
</Document></kml>`;
const k2 = B.parseBoundaryFile("job.kml", KML);
check("2. KML: each Placemark's Polygon - its name, its outer ring read 'lon,lat,alt' with the closing corner dropped - "
      + "both Placemarks listed in order, and the hole SAID",
      () => corners(k2) && k2.kind === "KML" && k2.name === "North block" && names(k2) === "North block / South block"
            && k2.notes.some((n) => /1 of the areas have holes/.test(n)),
      () => say(k2) + " | " + names(k2));
const k2b = B.parseBoundaryFile("ns.kml", `<kml:kml xmlns:kml="http://www.opengis.net/kml/2.2"><kml:Placemark><kml:Polygon><kml:outerBoundaryIs><kml:LinearRing><kml:coordinates>${kc(RING)}</kml:coordinates></kml:LinearRing></kml:outerBoundaryIs></kml:Polygon></kml:Placemark></kml:kml>`);
const k2c = B.parseBoundaryFile("ring.kml", `<kml><Placemark><LineString><coordinates>${kc(RING)}</coordinates></LineString></Placemark></kml>`);
const k2d = B.parseBoundaryFile("open.kml", `<kml><Placemark><LineString><coordinates>${kc(RING.slice(0, 3))}</coordinates></LineString></Placemark></kml>`);
const kmz = B.parseBoundaryFile("job.kmz", "PK\u0003\u0004...");
check("2b. a namespace prefix (kml:Polygon) reads the same; a LineString that closes on itself is an area, one that does "
      + "not is refused; a KMZ is refused with what to do",
      () => corners(k2b) && corners(k2c) && /holds no area - 1 line/.test(k2d.error || "")
            && /a KMZ is a zipped KML - unzip it .* and import the \.kml inside/.test(kmz.error || ""),
      () => say(k2b) + " | " + say(k2c) + " | " + say(k2d) + " | " + say(kmz));

// ── 3. CSV ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const rows = (fmt) => RING.slice(0, 4).map(fmt).join("\n");
const c3 = {
  latLon: B.parseBoundaryFile("a.csv", "lat,lon\n" + rows((c) => c[1] + "," + c[0])),
  lonLat: B.parseBoundaryFile("a.csv", "Longitude,Latitude\n" + rows((c) => c[0] + "," + c[1])),
  xy: B.parseBoundaryFile("a.csv", "name;X;Y\n" + rows((c, i) => "c" + i + ";" + c[0] + ";" + c[1])),
  bare: B.parseBoundaryFile("a.txt", rows((c) => c[1] + "\t" + c[0])),
  spaces: B.parseBoundaryFile("a.txt", "# corners of the block\n\n" + rows((c) => c[1] + "   " + c[0])),
  bom: B.parseBoundaryFile("a.csv", "﻿lat,lon\r\n" + RING.slice(0, 4).map((c) => c[1] + "," + c[0]).join("\r\n")),
};
check("3. CSV: a header names the columns in either order (lat/lon, Longitude/Latitude, X/Y with a name column); with "
      + "none, latitude then longitude - tabs or spaces, comments and blank lines skipped, a byte-order mark and CRLF read",
      () => Object.values(c3).every(corners) && Object.values(c3).every((r) => r.kind === "CSV" && r.notes.length === 0),
      () => Object.entries(c3).map(([k, r]) => k + ": " + say(r)).join(" | "));
// a longitude-first file west of 90 W: its first column passes 90, so it can only be longitude
const WEST = [[-122.4, 37.8], [-122.38, 37.8], [-122.38, 37.81], [-122.4, 37.81]];
const c3b = B.parseBoundaryFile("sf.csv", WEST.map((c) => c[0] + "," + c[1]).join("\n"));
const c3c = B.parseBoundaryFile("sf.csv", WEST.map((c) => c[1] + "," + c[0]).join("\n"));
check("3b. no header, a first column past 90 (longitude first, west of 90 W): read longitude-first and SAID; the same "
      + "corners latitude-first are read as they are, nothing said",
      () => c3b.pts && Math.abs(c3b.pts[0].lat - 37.8) < 1e-9 && Math.abs(c3b.pts[0].lon + 122.4) < 1e-9
            && c3b.notes.some((n) => /read as longitude, latitude/.test(n))
            && c3c.pts && Math.abs(c3c.pts[0].lat - 37.8) < 1e-9 && c3c.notes.length === 0,
      () => say(c3b) + " | " + say(c3c));
const c3d = B.parseBoundaryFile("a.csv", "lat,lon\n43.06,-70.70\n43.06,-70.6877\n43 03.9N,-70 41.3W\n43.0654,-70.70");
const c3e = B.parseBoundaryFile("a.csv", "depth,heading\n4,90\n5,180\n6,270");
check("3c. a line that is not two numbers in decimal degrees is REFUSED with its line number; a header naming no latitude "
      + "and longitude is refused",
      () => /line 4 \("43 03\.9N,-70 41\.3W"\) is not two numbers in decimal degrees/.test(c3d.error || "")
            && /names no latitude and longitude columns/.test(c3e.error || ""),
      () => say(c3d) + " | " + say(c3e));

// ── 4. the corners ───────────────────────────────────────────────────────────────────────────────────────────────────
const dup = B.parseBoundaryFile("d.csv", "lat,lon\n43.06,-70.70\n43.06,-70.70\n43.06,-70.6877\n43.0654,-70.6877\n43.0654,-70.70\n43.06,-70.70");
const two = B.parseBoundaryFile("t.csv", "lat,lon\n43.06,-70.70\n43.06,-70.6877\n43.06,-70.70");
const line = B.parseBoundaryFile("l.csv", "lat,lon\n43.06,-70.70\n43.06,-70.69\n43.06,-70.68");
// a saw-toothed ring - every corner ~100 m off its neighbors' edge, so none of them goes as straight
const many = B.parseBoundaryFile("m.csv", "lat,lon\n" + Array.from({ length: B.BOUNDARY_FILE_MAX_PTS + 1 },
  (_, i) => { const a = 2 * Math.PI * i / (B.BOUNDARY_FILE_MAX_PTS + 1), r = i % 2 ? 0.009 : 0.01; return (43.06 + r * Math.sin(a)) + "," + (-70.7 + r * Math.cos(a)); }).join("\n"));
const empty = B.parseBoundaryFile("e.csv", "");
check("4. THE CORNERS: a doubled corner and the closing one dropped (four left); two corners, three on one line, more "
      + "than the cap (" + B.BOUNDARY_FILE_MAX_PTS + "), or an empty file - each REFUSED in words",
      () => corners(dup) && /has 2 corner\(s\) - an area needs at least 3/.test(two.error || "")
            && /encloses nothing - its corners lie on one line/.test(line.error || "")
            && new RegExp("has " + (B.BOUNDARY_FILE_MAX_PTS + 1) + " corners, more than " + B.BOUNDARY_FILE_MAX_PTS).test(many.error || "")
            && /the file is empty/.test(empty.error || ""),
      () => [dup, two, line, many, empty].map(say).join(" | "));
const area = B.ringAreaM2(g1.pts), mid = B.ringMiddle(g1.pts);
const byContent = [B.parseBoundaryFile("export", JSON.stringify(poly)), B.parseBoundaryFile("export", KML), B.parseBoundaryFile("export", "lat,lon\n" + rows((c) => c[1] + "," + c[0]))];
check("4b. the area of the 1 km x 600 m box within 1% (ringAreaM2) and its middle (ringMiddle); a file with no telling "
      + "extension read by what it holds - GeoJSON, KML, CSV",
      () => Math.abs(area - 1000 * 600) / 600000 < 0.01 && Math.abs(mid.lat - 43.0627) < 1e-4 && Math.abs(mid.lon + 70.69385) < 1e-4
            && byContent.map((r) => r.kind).join(",") === "GeoJSON,KML,CSV" && byContent.every(corners),
      () => "area " + Math.round(area) + " m2 (want ~600000), middle " + JSON.stringify(mid) + ", kinds " + byContent.map((r) => r.kind || r.error).join(","));

// ── 6. THE CORNERS ON A STRAIGHT EDGE (2026-11-27, Andy's 5999-corner area) ────────────────────────────────────────────
// A corner within STRAIGHT_TOL_M (1 mm) of the edge its kept neighbors make goes - and only such a corner: every one
// dropped is held to the edge that replaces it, so the outline moves no more than that, either way.
{
  const MPD = 111320, lat0 = 43.06, kx = Math.cos(lat0 * Math.PI / 180) * MPD;
  const at = (e, n) => ({ lat: lat0 + n / MPD, lon: -70.70 + e / kx });           // meters east / north of SW
  const XY = (p) => ({ x: (p.lon + 70.70) * kx, y: (p.lat - lat0) * MPD });
  const dseg = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0; return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy); };
  // the farthest any corner of `from` lies from the ring `to`'s edges, in millimeters
  const worstMm = (from, to) => { const T = to.map(XY); let w = 0;
    for (const p of from) { const q = XY(p); let d = Infinity; for (let i = 0, j = T.length - 1; i < T.length; j = i++) d = Math.min(d, dseg(q, T[j], T[i])); w = Math.max(w, d); }
    return w * 1000; };
  // a 1000 x 600 m box with a corner every meter along every edge (3200), as a GIS densifies one
  const box = [];
  for (let e = 0; e < 1000; e++) box.push(at(e, 0));
  for (let n = 0; n < 600; n++) box.push(at(1000, n));
  for (let e = 1000; e > 0; e--) box.push(at(e, 600));
  for (let n = 600; n > 0; n--) box.push(at(0, n));
  const kept = B.dropStraight(box);
  const off = (mm) => { const r = [at(0, 0), at(500, mm / 1000), at(1000, 0), at(1000, 600), at(0, 600)]; return B.dropStraight(r).length; };
  // a quarter of a 1 km circle, a corner every 0.3 m: a curve, not a straight edge - corners go only while they stay within 1 mm
  const arc = [at(0, 0)];
  for (let i = 0; i <= 5236; i++) { const a = (Math.PI / 2) * i / 5236; arc.push(at(1000 * Math.cos(a), 1000 * Math.sin(a))); }
  const arcKept = B.dropStraight(arc);
  // a spike: along the south edge to 600 m, back to 400 m (collinear, but it doubles back), then on to the east corner
  const spike = [at(0, 0), at(600, 0), at(400, 0.0001), at(1000, 0), at(1000, 600), at(0, 600)];
  // a raster's outline: 10 m steps, 50 m flat runs with a corner every meter along each
  const steps = [];
  for (let s = 0; s < 6; s++) { for (let m = 0; m < 50; m++) steps.push(at(s * 50 + m, s * 10)); steps.push(at(s * 50 + 50, s * 10)); }
  steps.push(at(300, 200), at(0, 200));
  const stepKept = B.dropStraight(steps), stepCorners = 2 * 6 + 2;
  // (a run of more than STRAIGHT_RUN_MAX keeps a corner ON its edge every so often: the box's 1000 m edges keep a few)
  const runCap = Math.ceil(box.length / (B.STRAIGHT_RUN_MAX + 1)) + 4;
  const corner4 = [at(0, 0), at(1000, 0), at(1000, 600), at(0, 600)].every((c) => kept.some((p) => Math.abs(p.lat - c.lat) < 1e-12 && Math.abs(p.lon - c.lon) < 1e-12));
  check("6. THE CORNERS ON A STRAIGHT EDGE GO: a box with a corner every meter (3200) keeps its 4 corners, in the file's "
        + "order, and only a few more - each ON its edge (at most " + B.STRAIGHT_RUN_MAX + " go in a row); a corner 0.5 mm "
        + "off an edge goes and one 2 mm off stays; a curve keeps every corner its outline needs - each one dropped within "
        + "1 mm of the edge that replaces it; a corner that doubles back along its edge stays; a raster outline keeps every step",
        () => corner4 && kept.length <= runCap && near(kept[0], [-70.70, lat0]) && worstMm(box, kept) < 1e-6
              && off(0.5) === 4 && off(2) === 5
              && arcKept.length < arc.length / 4 && arcKept.length > 50 && worstMm(arc, arcKept) <= 1.0005
              && B.dropStraight(spike).length === 6 && stepKept.length === stepCorners,
        () => "box " + box.length + " -> " + kept.length + "; 0.5 mm off -> " + off(0.5) + " corners, 2 mm -> " + off(2)
            + "; arc " + arc.length + " -> " + arcKept.length + ", worst " + worstMm(arc, arcKept).toFixed(4) + " mm; spike "
            + B.dropStraight(spike).length + " of 6; steps " + steps.length + " -> " + stepKept.length + " (want " + stepCorners + ")");
  // the cap counts the corners an area KEEPS: 30 000 in the file on four straight edges is a 4-corner area; a saw-tooth
  // past the cap with straight-edge corners added is refused, saying both counts
  const dense = [];
  for (let i = 0; i < 7500; i++) dense.push(at(1000 * i / 7500, 0));
  for (let i = 0; i < 7500; i++) dense.push(at(1000, 600 * i / 7500));
  for (let i = 0; i < 7500; i++) dense.push(at(1000 - 1000 * i / 7500, 600));
  for (let i = 0; i < 7500; i++) dense.push(at(0, 600 - 600 * i / 7500));
  const gDense = B.parseBoundaryFile("dense.geojson", JSON.stringify({ type: "Polygon", coordinates: [dense.map((p) => [p.lon, p.lat])] }));
  const saw = Array.from({ length: B.BOUNDARY_FILE_MAX_PTS + 1 }, (_, i) => { const a = 2 * Math.PI * i / (B.BOUNDARY_FILE_MAX_PTS + 1), r = i % 2 ? 900 : 1000;
    return at(1000 + r * Math.cos(a), 1000 + r * Math.sin(a)); });
  const sawPlus = [];
  saw.forEach((p, i) => { sawPlus.push(p); if (i < 10) { const q = saw[i + 1]; sawPlus.push({ lat: (p.lat + q.lat) / 2, lon: (p.lon + q.lon) / 2 }); } });
  const gSaw = B.parseBoundaryFile("saw.geojson", JSON.stringify({ type: "Polygon", coordinates: [sawPlus.map((p) => [p.lon, p.lat])] }));
  check("6b. THE CAP (" + B.BOUNDARY_FILE_MAX_PTS + ") COUNTS THE CORNERS KEPT: 30 000 corners on a box's four edges is "
        + "an area of a hundred or so, its counts kept (inFile, dropped); an area still past the cap is REFUSED, saying both counts",
        () => gDense.areas && gDense.pts.length <= Math.ceil(30000 / (B.STRAIGHT_RUN_MAX + 1)) + 4 && gDense.inFile === 30000
              && gDense.dropped === 30000 - gDense.pts.length && worstMm(dense, gDense.pts) < 1e-6
              && new RegExp("has " + sawPlus.length + " corners \\(" + saw.length + " once those on its straight edges go\\), more than "
                            + B.BOUNDARY_FILE_MAX_PTS).test(gSaw.error || ""),
        () => say(gDense) + " in " + gDense.inFile + " dropped " + gDense.dropped + " | " + (gSaw.error || say(gSaw)));
}

// ── 7. A FILE OF MANY AREAS (2026-11-27: "a GEOJSON boundary survey file may come in with multiple survey areas") ────
{
  const sq = (de, dn) => [[SW[0] + de, SW[1] + dn], [SE[0] + de, SE[1] + dn], [NE[0] + de, NE[1] + dn], [NW[0] + de, NW[1] + dn], [SW[0] + de, SW[1] + dn]];
  const F = (props, geometry, extra) => Object.assign({ type: "Feature", properties: props, geometry }, extra || {});
  const fc7 = { type: "FeatureCollection", features: [
    F({ name: "Alpha" }, { type: "Polygon", coordinates: [sq(0, 0)] }),
    F({ area_id: "AREA-US-002", jurisdiction: "US" }, { type: "Polygon", coordinates: [sq(0.02, 0)] }),
    F({ depth_m: 40 }, { type: "Polygon", coordinates: [sq(0.04, 0)] }),
    F({}, { type: "MultiPolygon", coordinates: [[sq(0, 0.02)], [sq(0.02, 0.02)]] }),
    F({ name: "Projected" }, { type: "Polygon", coordinates: [[[350000, 4770000], [351000, 4770000], [351000, 4771000], [350000, 4770000]]] }),
    F({}, { type: "Polygon", coordinates: [sq(0.04, 0.02)] }, { id: "blk-9" }),
    F({ name: "x".repeat(300) }, { type: "Polygon", coordinates: [sq(0.06, 0)] }),
    // an id AND a name (his target file: `target_id` on every area, a name on one); an id with an empty name; a name
    // that holds its id already
    F({ target_id: "P01", name: "North Ledge", area_km2: 12.5 }, { type: "Polygon", coordinates: [sq(0.08, 0)] }),
    F({ target_id: "P02", name: "" }, { type: "Polygon", coordinates: [sq(0.10, 0)] }),
    F({ area_id: "B7", name: "B7 north" }, { type: "Polygon", coordinates: [sq(0.12, 0)] }),
  ] };
  const r7 = B.parseBoundaryFile("areas.geojson", JSON.stringify(fc7));
  check("7. A FILE OF MANY AREAS: every area listed in the file's order, each named by its feature - a name, an area_id, "
        + "the feature's own id; an id AND a name 'P01 North Ledge', never the id twice - else 'Area <n>' by its place in the file, a MultiPolygon's polygons each an area of their "
        + "own ('part k of n'), a name cut to " + B.AREA_NAME_MAX + "; an area it cannot use is LEFT OUT and SAID, the rest "
        + "listed",
        () => r7.areas && names(r7) === ["Alpha", "AREA-US-002", "Area 3", "Area 4 (part 1 of 2)", "Area 4 (part 2 of 2)", "blk-9", "x".repeat(B.AREA_NAME_MAX),
                                            "P01 North Ledge", "P02", "B7 north"].join(" / ")
              && r7.areas.every((a) => a.pts.length === 4) && r7.name === "Alpha"
              && r7.notes.some((n) => /^1 area\(s\) in the file could not be used and are not listed: "Projected" \(a corner .* is not in degrees/.test(n)),
        () => names(r7).slice(0, 200) + " | notes " + JSON.stringify(r7.notes));
  const lots = { type: "FeatureCollection", features: Array.from({ length: B.AREA_LIST_MAX + 5 }, (_, i) =>
    F({ name: "B" + (i + 1) }, { type: "Polygon", coordinates: [sq(0.02 * (i % 20), 0.02 * Math.floor(i / 20))] })) };
  const rl = B.parseBoundaryFile("lots.geojson", JSON.stringify(lots));
  const none = B.parseBoundaryFile("none.geojson", JSON.stringify({ type: "FeatureCollection", features: [
    F({}, { type: "Polygon", coordinates: [[[350000, 4770000], [351000, 4770000], [351000, 4771000], [350000, 4770000]]] }),
    F({}, { type: "Polygon", coordinates: [[SW, SE, SW]] })] }));
  check("7b. past " + B.AREA_LIST_MAX + " areas the first " + B.AREA_LIST_MAX + " are listed and the rest SAID; a file whose "
        + "areas are ALL unusable is refused, naming the first and why",
        () => rl.areas && rl.areas.length === B.AREA_LIST_MAX && rl.areas[B.AREA_LIST_MAX - 1].name === "B" + B.AREA_LIST_MAX
              && rl.notes.some((n) => new RegExp("more areas than the " + B.AREA_LIST_MAX + " listed - the 5 after them were not read").test(n))
              && /^none of its 2 areas could be used - the first, "Area 1": a corner .* is not in degrees/.test(none.error || ""),
        () => (rl.areas ? rl.areas.length : rl.error) + " listed; " + JSON.stringify(rl.notes) + " | " + none.error);
  // 7c. THE LIST'S CORNER BUDGET: eight saw-tooth areas of 19 000 corners (none on a straight edge) and a small one after
  // them - seven fit; the eighth would pass the budget, so it and the small one after it are left out and SAID (a list
  // never skips one area to take a smaller one after it)
  const sawRing = (k, n) => Array.from({ length: n + 1 }, (_, j) => { const i = j % n, a = 2 * Math.PI * i / n, r = i % 2 ? 0.9 : 1;
    return [-70.7 + 0.07 * k + 0.0123 * r * Math.sin(a), 43.1 + 0.009 * r * Math.cos(a)]; });
  const big = { type: "FeatureCollection", features: Array.from({ length: 8 }, (_, k) => F({ name: "S" + (k + 1) }, { type: "Polygon", coordinates: [sawRing(k, 19000)] }))
    .concat([F({ name: "small" }, { type: "Polygon", coordinates: [sq(0, 0.1)] })]) };
  const rc = B.parseBoundaryFile("big.geojson", JSON.stringify(big));
  check("7c. past " + B.AREA_LIST_CORNERS_MAX + " corners in all the list STOPS: the area that would pass it and every one "
        + "after it are left out and SAID - seven of 19 000 corners listed, the eighth and the small one after it not",
        () => rc.areas && rc.areas.length === 7 && rc.areas.every((a) => a.pts.length === 19000) && rc.areas[6].name === "S7"
              && rc.notes.some((n) => n === "the file holds more corners than the " + B.AREA_LIST_CORNERS_MAX + " one list keeps - its last 2 area(s) were not read"),
        () => (rc.areas ? rc.areas.map((a) => a.name + ":" + a.pts.length).join(" ") : rc.error) + " | " + JSON.stringify(rc.notes));
}

// ── 8. MANY FILES AT ONCE (2026-11-29, Andy: "GEOJSON file selection in survey-Boundaries allows only a single file
// select at a time. Is it possible to select multiple boundary files simultaneously") ───────────────────────────────────
// mergeBoundaryFiles: the files' areas made ONE list, as a file of several is - in the order of the files' NAMES (the same
// files picked again are the same rows and key), each area named, ALL OR NOTHING on a file it cannot read, the list's
// budgets for the files together.
{
  const sq = (de, dn) => [[SW[0] + de, SW[1] + dn], [SE[0] + de, SE[1] + dn], [NE[0] + de, NE[1] + dn], [NW[0] + de, NW[1] + dn], [SW[0] + de, SW[1] + dn]];
  const F = (props, geometry) => ({ type: "Feature", properties: props, geometry });
  const KMLS = '<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>Pier field</name>'
    + "<Polygon><outerBoundaryIs><LinearRing><coordinates>" + kc(sq(0, -0.02)) + "</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>";
  const FA = { name: "north_block.geojson", text: JSON.stringify(poly) }, FB = { name: "blocks.json", text: JSON.stringify(fc) };
  const FK = { name: "south.kml", text: KMLS };
  const m1 = B.mergeBoundaryFiles([FK, FA, FB]), m2 = B.mergeBoundaryFiles([FA, FB, FK]);
  const nm = (m) => (m.areas || []).map((a) => a.name).join(" / ");
  check("8. MANY FILES AT ONCE make ONE list, in the order of the files' NAMES whatever order they were picked in - the same "
        + "rows, label and key either way; an area keeps its name, a file's lone unnamed area takes the file's name, a file "
        + "of several puts its name first; the kinds joined; each file's notes said under its name",
        () => nm(m1) === "blocks · Block A / blocks · Block B / north_block / Pier field" && nm(m2) === nm(m1)
              && m1.label === "3 files: blocks.json, north_block.geojson, south.kml" && m2.label === m1.label
              && m1.keyText === m2.keyText && m1.kind === "GeoJSON + KML" && m1.files === 3
              && corners(m1.areas[2]) && m1.areas[0].holes === 1 && m1.areas[3].pts.length === 4
              && m1.notes.length === 1 && /^blocks\.json: 1 of the areas have holes \(1 in all\), kept/.test(m1.notes[0]),
        () => nm(m1) + " | " + m1.label + " | " + m1.kind + " | " + JSON.stringify(m1.notes));
  const twin = (n) => ({ name: n + ".geojson", text: JSON.stringify(F({ name: "Block X" }, { type: "Polygon", coordinates: [sq(0, 0)] })) });
  const mt = B.mergeBoundaryFiles([twin("b"), twin("a")]);
  const changed = B.mergeBoundaryFiles([FA, FB, { name: FK.name, text: FK.text.replace("Pier field", "Pier yard") }]);
  const TRACK = { name: "track.geojson", text: JSON.stringify({ type: "LineString", coordinates: RING.slice(0, 4) }) };
  const bad = B.mergeBoundaryFiles([FA, TRACK, FB]), one = B.mergeBoundaryFiles([FA]), zero = B.mergeBoundaryFiles([]);
  const half = B.BOUNDARY_FILE_MAX_BYTES / 2;
  const huge = B.mergeBoundaryFiles([{ name: "h1.geojson", text: "x".repeat(half + 1) }, { name: "h2.geojson", text: "x".repeat(half) }]);
  check("8b. two files' lone areas of ONE name each take their file's name first; a file changed is another list (its "
        + "key); a file that cannot be read REFUSES THE WHOLE PICK, naming it - never a list short of an area; one file or "
        + "none is no list; the files together past " + (B.BOUNDARY_FILE_MAX_BYTES >> 20) + " MB refused",
        () => nm(mt) === "a · Block X / b · Block X" && changed.keyText !== m1.keyText && changed.label === m1.label
              && /^track\.geojson: the GeoJSON holds no area - 1 line\(s\) that do not close on themselves/.test(bad.error || "")
              && bad.file === "track.geojson" && !bad.areas
              && /^two or more files make one list/.test(one.error || "") && /^two or more files make one list/.test(zero.error || "")
              && huge.error === "the 2 files together are larger than " + (B.BOUNDARY_FILE_MAX_BYTES >> 20) + " MB",
        () => nm(mt) + " | " + bad.error + " | " + one.error + " | " + huge.error);
  // the list's budgets for the files together - areas: 150 + 60 + 1, the first 200 kept; corners: eight saw-tooth areas of
  // 19 000 in two files, seven fit, the eighth and the small file after it not (a list never skips one area to take a
  // smaller one after it); and a label of thirty long names cut, the rest counted
  const lotsOf = (n, tag) => JSON.stringify({ type: "FeatureCollection", features: Array.from({ length: n }, (_, i) =>
    F({ name: tag + (i + 1) }, { type: "Polygon", coordinates: [sq(0.02 * (i % 20), 0.02 * Math.floor(i / 20))] })) });
  const ma = B.mergeBoundaryFiles([{ name: "a.geojson", text: lotsOf(150, "A") }, { name: "b.geojson", text: lotsOf(60, "B") },
                                   { name: "c.geojson", text: lotsOf(1, "C") }]);
  const sawRing = (k, n) => Array.from({ length: n + 1 }, (_, j) => { const i = j % n, a = 2 * Math.PI * i / n, r = i % 2 ? 0.9 : 1;
    return [-70.7 + 0.07 * k + 0.0123 * r * Math.sin(a), 43.1 + 0.009 * r * Math.cos(a)]; });
  const saws = (k0, tag) => JSON.stringify({ type: "FeatureCollection", features: Array.from({ length: 4 }, (_, k) =>
    F({ name: tag + (k0 + k + 1) }, { type: "Polygon", coordinates: [sawRing(k0 + k, 19000)] })) });
  const mc = B.mergeBoundaryFiles([{ name: "s1.geojson", text: saws(0, "S") }, { name: "s2.geojson", text: saws(4, "S") },
                                   { name: "s3.geojson", text: JSON.stringify(poly) }]);
  const many = Array.from({ length: 30 }, (_, i) => ({ name: "survey_area_boundary_file_number_" + String(i + 1).padStart(2, "0") + ".geojson",
                                                        text: JSON.stringify(F({}, { type: "Polygon", coordinates: [sq(0.02 * (i % 20), 0.02 * Math.floor(i / 20))] })) }));
  const ml = B.mergeBoundaryFiles(many);
  check("8c. THE LIST'S BUDGETS HOLD FOR THE FILES TOGETHER: past " + B.AREA_LIST_MAX + " areas the rest are left out and "
        + "SAID; past " + B.AREA_LIST_CORNERS_MAX + " corners the list STOPS at the area that would pass it, it and every "
        + "one after left out and said; thirty files' label names what fits and counts the rest",
        () => ma.areas && ma.areas.length === B.AREA_LIST_MAX && ma.areas[199].name === "b · B50"
              && ma.notes.some((n) => n === "the files hold more areas than the " + B.AREA_LIST_MAX + " listed - the 11 after them were not read")
              && mc.areas && mc.areas.length === 7 && mc.areas[6].name === "s2 · S7"
              && mc.notes.some((n) => n === "the files hold more corners than the " + B.AREA_LIST_CORNERS_MAX + " one list keeps - their last 2 area(s) were not read")
              && ml.areas.length === 30 && ml.areas[29].name === "survey_area_boundary_file_number_30"
              && /^30 files: survey_area_boundary_file_number_01\.geojson, survey_area_boundary_file_number_02\.geojson and 28 more$/.test(ml.label),
        () => (ma.areas ? ma.areas.length : ma.error) + " | " + JSON.stringify(ma.notes) + " | "
              + (mc.areas ? mc.areas.map((a) => a.name + ":" + a.pts.length).join(" ") : mc.error) + " | " + JSON.stringify(mc.notes) + " | " + ml.label);
}

// ── 9. THE REVIEW OF 2026-11-29: a CSV of several areas, a trailing separator, an outline that crosses itself, the 180th
// meridian, a named coordinate system, names left alike ─────────────────────────────────────────────────────────────
{
  const sq = (de, dn) => [[SW[0] + de, SW[1] + dn], [SE[0] + de, SE[1] + dn], [NE[0] + de, NE[1] + dn], [NW[0] + de, NW[1] + dn]];
  const F = (props, coords) => ({ type: "Feature", properties: props, geometry: { type: "Polygon", coordinates: [coords.concat([coords[0]])] } });
  const FC = (...f) => JSON.stringify({ type: "FeatureCollection", features: f });
  const at = (de, dn) => [SW[0] + de, SW[1] + dn];
  const csvOf = (head, groups) => head + "\n" + groups.map(([lead, cs]) => cs.map((c) => (lead ? lead + "," : "") + c[1] + "," + c[0]).join("\n")).join("\n");
  // two boxes 0.11 degrees apart, an area column (was: ONE 8-corner ring between them, no note)
  const two = B.parseBoundaryFile("two.csv", csvOf("area_id,lat,lon", [["A", sq(0, 0)], ["B", sq(0.11, 0)]]));
  const named = B.parseBoundaryFile("named.csv", csvOf("block,name,lat,lon", [["B1,North", sq(0, 0)], ["B2,South", sq(0, -0.02)]]));
  // a column of corner numbers, and one that closes on its first corner's number: one area, as before
  const num = B.parseBoundaryFile("n.csv", "id,lat,lon\n" + sq(0, 0).map((c, i) => (i + 1) + "," + c[1] + "," + c[0]).join("\n"));
  const shut = B.parseBoundaryFile("s.csv", "id,lat,lon\n" + sq(0, 0).concat([sq(0, 0)[0]]).map((c, i) => ((i % 4) + 1) + "," + c[1] + "," + c[0]).join("\n"));
  check("9. A CSV OF SEVERAL AREAS: a header column naming the area (an id, a block - with a name column, \"<id> <name>\") "
        + "makes each of its values an area, said; a column of corner numbers, or one closing on its first corner's number, "
        + "is one area as before",
        () => two.areas && two.areas.length === 2 && two.areas[0].name === "A" && two.areas[1].name === "B"
              && two.areas.every((a) => a.pts.length === 4) && near(two.areas[1].pts[0], at(0.11, 0))
              && two.notes.includes("read as 2 areas, one for each value of its \"area_id\" column")
              && named.areas && named.areas.map((a) => a.name).join("/") === "B1 North/B2 South"
              && num.areas && num.areas.length === 1 && corners(num) && num.notes.length === 0
              && shut.areas && shut.areas.length === 1 && corners(shut),
        () => [two, named, num, shut].map((r) => r.error || r.areas.map((a) => a.name + ":" + a.pts.length).join(" ") + " " + JSON.stringify(r.notes)).join(" | "));
  // a column of corner numbers BESIDE the name column that splits the file (the review of 2026-11-29, its second round:
  // was "1 North", "1 South" - each area named after its first corner's number)
  const cn = B.parseBoundaryFile("cn.csv", "id,name,lat,lon\n" + [["North", sq(0, 0)], ["South", sq(0, -0.02)]]
    .map(([n, cs]) => cs.map((c, i) => (i + 1) + "," + n + "," + c[1] + "," + c[0]).join("\n")).join("\n"));
  check("9f. an id column of corner numbers beside a name column names nothing: the areas are \"North\" and \"South\"",
        () => cn.areas && cn.areas.map((a) => a.name).join("/") === "North/South",
        () => cn.error || cn.areas.map((a) => a.name + ":" + a.pts.length).join(" ") + " " + JSON.stringify(cn.notes));
  // a headerless file whose lines end in their separator (was: its first line taken for a header naming no columns)
  const trail = B.parseBoundaryFile("t.csv", sq(0, 0).map((c) => c[1] + "," + c[0] + ",").join("\n"));
  check("9b. a CSV with no header whose lines end in a comma is read, latitude first - an empty field is not a header's word",
        () => corners(trail) && trail.notes.length === 0, () => say(trail));
  // a bow-tie of equal lobes (its signed area nothing: was "its corners lie on one line") and of unequal ones (was
  // taken, with the DIFFERENCE of its lobes for its area); an L, concave, taken; corners on one line still said so
  const bowEq = B.parseBoundaryFile("bt.geojson", FC(F({}, [at(0, 0), at(0.01, 0.01), at(0.01, 0), at(0, 0.01)])));
  const bowUn = B.parseBoundaryFile("bu.geojson", FC(F({}, [at(0, 0), at(0.02, 0.02), at(0.02, 0), at(0, 0.005)])));
  const ell = B.parseBoundaryFile("l.geojson", FC(F({}, [at(0, 0), at(0.02, 0), at(0.02, 0.01), at(0.01, 0.01), at(0.01, 0.02), at(0, 0.02)])));
  const line = B.parseBoundaryFile("ln.geojson", FC(F({}, [at(0, 0), at(0.01, 0), at(0.02, 0)])));
  const xAt = typeof B.ringCrossing === "function" ? B.ringCrossing([at(0, 0), at(0.01, 0.01), at(0.01, 0), at(0, 0.01)].map(LL)) : null;
  // a 19 000-corner star that does not cross itself, read in time (the crossing test is binned, not every pair)
  const star = Array.from({ length: 19000 }, (_, i) => { const a = 2 * Math.PI * i / 19000, r = i % 2 ? 0.9 : 1;
    return [-70.7 + 0.0123 * r * Math.sin(a), 43.1 + 0.009 * r * Math.cos(a)]; });
  const t0 = Date.now(), big = B.parseBoundaryFile("star.geojson", FC(F({}, star))), ms = Date.now() - t0;
  const cross = /^its outline crosses itself \(near 43\.06\d+, -70\.69\d+\) - an area's edges must not cross: redraw it, or make it two areas that do not$/;
  check("9c. AN OUTLINE THAT CROSSES ITSELF is refused in those words, where it crosses - lobes equal or not; a concave "
        + "outline is taken, corners on one line said so, and a 19 000-corner outline read in under 3 s",
        () => cross.test(bowEq.error || "") && cross.test(bowUn.error || "")
              && xAt && Math.abs(xAt.lat - (SW[1] + 0.005)) < 1e-7 && Math.abs(xAt.lon - (SW[0] + 0.005)) < 1e-7
              && ell.pts && ell.pts.length === 6 && /its corners lie on one line/.test(line.error || "")
              && big.pts && big.pts.length === 19000 && ms < 3000,
        () => bowEq.error + " | " + bowUn.error + " | " + JSON.stringify(xAt) + " | " + say(ell) + " | " + line.error + " | "
              + (big.error || big.pts.length) + " in " + ms + " ms");
  // over the 180th meridian (was: a 1.6 km² area read as 28 000 km², its middle at longitude 0); beside it, taken
  const anti = B.parseBoundaryFile("am.geojson", FC(F({}, [[179.995, 52], [-179.995, 52], [-179.995, 52.01], [179.995, 52.01]])));
  const beside = B.parseBoundaryFile("bs.geojson", FC(F({}, [[179.98, 52], [179.995, 52], [179.995, 52.01], [179.98, 52.01]])));
  // a named coordinate system: a projected one refused by its name (was: read as degrees); the degree ones taken
  const crsOf = (name) => B.parseBoundaryFile("c.geojson", JSON.stringify({ type: "FeatureCollection", crs: { type: "name", properties: { name } },
    features: [F({}, name.includes("32619") ? [[0.35, 4.77], [0.36, 4.77], [0.36, 4.78], [0.35, 4.78]] : sq(0, 0))] }));
  const utm = crsOf("urn:ogc:def:crs:EPSG::32619");
  const okCrs = ["urn:ogc:def:crs:OGC:1.3:CRS84", "urn:ogc:def:crs:EPSG::4326", "EPSG:4326", "urn:ogc:def:crs:EPSG:6.6:4269"].map(crsOf);
  check("9d. AN AREA OVER THE 180TH MERIDIAN is refused, saying split it there (one beside it taken); a GeoJSON naming a "
        + "projected coordinate system is refused by that name, one naming longitude-latitude degrees taken",
        () => /^its area spans 360 degrees of longitude - it crosses the 180th meridian, which an area here cannot: split it at 180 degrees$/.test(anti.error || "")
              && beside.pts && beside.pts.length === 4
              && /^its GeoJSON could not be read: it names its coordinate system as "urn:ogc:def:crs:EPSG::32619" - an area must be in degrees of longitude and latitude: export it in WGS 84 \(EPSG:4326\)$/.test(utm.error || "")
              && okCrs.every((r) => corners(r)),
        () => anti.error + " | " + say(beside) + " | " + utm.error + " | " + okCrs.map(say).join(" ; "));
  // names left alike: numbered in the list's order, never onto a name the list holds; two files of one stem (x.geojson,
  // x.kml) whose lone areas are named after it
  const tw = B.parseBoundaryFile("tw.geojson", FC(F({ name: "North" }, sq(0, 0)), F({ name: "North (2)" }, sq(0.02, 0)),
                                                  F({ name: "North" }, sq(0.04, 0)), F({ name: "North" }, sq(0.06, 0)), F({ name: "South" }, sq(0.08, 0))));
  const kml = '<?xml version="1.0"?><kml><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>'
    + sq(0, -0.02).concat([sq(0, -0.02)[0]]).map((c) => c[0] + "," + c[1]).join(" ") + "</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>";
  const xx = B.mergeBoundaryFiles([{ name: "x.geojson", text: FC(F({}, sq(0, 0))) }, { name: "x.kml", text: kml }]);
  const long = B.parseBoundaryFile("lg.geojson", FC(F({ name: "y".repeat(200) }, sq(0, 0)), F({ name: "y".repeat(200) }, sq(0.02, 0))));
  check("9e. NAMES LEFT ALIKE ARE NUMBERED - \"North\", \"North (2)\" ... in the list's order, never onto a name already "
        + "there, within the name's length; two files of one stem make \"x\" and \"x (2)\"",
        () => tw.areas.map((a) => a.name).join("/") === "North/North (2)/North (3)/North (4)/South"
              && xx.areas && xx.areas.map((a) => a.name).join("/") === "x/x (2)"
              && long.areas[1].name.length === B.AREA_NAME_MAX && long.areas[1].name.endsWith(" (2)") && long.areas[0].name !== long.areas[1].name,
        () => tw.areas.map((a) => a.name).join("/") + " | " + (xx.error || xx.areas.map((a) => a.name).join("/")) + " | " + long.areas[1].name.slice(-8));

  // ── 9g-9j (2026-12-11, step 6 of the outstanding list: the survey import's gaps) ──────────────────────────────────
  // 9g. AN AREA'S HOLES ARE KEPT (the operator's call, "Cut lines at holes"): were counted and said "not used"
  const box = (de, dn, w, h) => [[SW[0] + de, SW[1] + dn], [SW[0] + de + w, SW[1] + dn], [SW[0] + de + w, SW[1] + dn + h], [SW[0] + de, SW[1] + dn + h]];
  const PG = (rings, props) => ({ type: "Feature", properties: props || {}, geometry: { type: "Polygon", coordinates: rings.map((r) => r.concat([r[0]])) } });
  const outer = box(0, 0, 0.02, 0.02), hole1 = box(0.005, 0.005, 0.004, 0.004), hole2 = box(0.012, 0.012, 0.003, 0.003);
  const hOut = box(0.05, 0.05, 0.003, 0.003), hBow = [[SW[0] + 0.002, SW[1] + 0.002], [SW[0] + 0.004, SW[1] + 0.004], [SW[0] + 0.004, SW[1] + 0.002], [SW[0] + 0.002, SW[1] + 0.004]];
  const gh = B.parseBoundaryFile("h.geojson", FC(PG([outer, hole1, hole2], { name: "Holed" })));
  // (a bow-tie whose lobes are UNEQUAL: its area is not nothing, so it is the crossing check that refuses it, not the
  // area check, as for hBow)
  const hBow2 = [[SW[0] + 0.002, SW[1] + 0.012], [SW[0] + 0.008, SW[1] + 0.015], [SW[0] + 0.008, SW[1] + 0.012], [SW[0] + 0.002, SW[1] + 0.013]];
  const gx = B.parseBoundaryFile("hx.geojson", FC(PG([outer, hole1, hOut, hBow, hBow2], { name: "Odd holes" })));
  // (201 holes in one area: the 201st is left out and said - AREA_HOLES_MAX, the console's limit too)
  const many = [box(0, 0, 0.02, 0.02)];
  for (let k = 0; k < 201; k++) many.push(box(0.0015 + (k % 15) * 0.0012, 0.0015 + Math.floor(k / 15) * 0.0012, 0.0004, 0.0004));
  const gm = B.parseBoundaryFile("hm.geojson", FC(PG(many, { name: "Many" })));
  const kh = B.parseBoundaryFile("h.kml", '<kml><Placemark><name>K</name><Polygon><outerBoundaryIs><LinearRing><coordinates>'
    + outer.concat([outer[0]]).map((c) => c[0] + "," + c[1]).join(" ") + '</coordinates></LinearRing></outerBoundaryIs><innerBoundaryIs><LinearRing><coordinates>'
    + hole1.concat([hole1[0]]).map((c) => c[0] + "," + c[1]).join(" ") + "</coordinates></LinearRing></innerBoundaryIs></Polygon></Placemark></kml>");
  const sameRing = (got, want) => got && got.length === want.length && want.every((c, i) => near(got[i], c));
  check("9g. AN AREA'S HOLES ARE KEPT WITH IT (holePts) - a GeoJSON Polygon's inner rings and a KML Polygon's "
        + "innerBoundaryIs, corner for corner - and said so; a hole outside its area or crossing itself (its lobes equal or not) "
        + "is left out and said, and so is a 201st (AREA_HOLES_MAX) (was: counted, \"not used\", the lines run through them)",
        () => gh.areas && gh.holes === 2 && gh.holePts.length === 2 && sameRing(gh.holePts[0], hole1) && sameRing(gh.holePts[1], hole2)
              && gh.notes.includes("its 2 hole(s) are kept: the lines are cut where they cross them")
              && kh.holePts && kh.holePts.length === 1 && sameRing(kh.holePts[0], hole1)
              && gx.holes === 4 && gx.holePts.length === 1 && sameRing(gx.holePts[0], hole1)
              && gx.notes.some((n) => /^3 hole\(s\) could not be used and are not kept - the lines run through them: "Odd holes" hole 2 \(it is not inside its area\); "Odd holes" hole 3 \(its outline crosses itself\); "Odd holes" hole 4 \(its outline crosses itself\)$/.test(n))
              && B.AREA_HOLES_MAX === 200 && gm.holes === 201 && gm.holePts && gm.holePts.length === 200
              && gm.notes.some((n) => /^1 hole\(s\) could not be used and are not kept - the lines run through them: "Many" hole 201 \(more than 200 holes\)$/.test(n)),
        () => [gh, kh, gx, gm].map((r) => r.error || (r.holes + "/" + (r.holePts || []).length + " " + JSON.stringify(r.notes))).join(" | "));

  // 9h. THE FILE'S LINE SPACING (line_half_width_m, read as the spacing itself - the operator's call)
  const sg = B.parseBoundaryFile("sp.geojson", FC(PG([box(0, 0, 0.01, 0.01)], { name: "A", line_half_width_m: 12.5 }),
                                                 PG([box(0.02, 0, 0.01, 0.01)], { name: "B", line_half_width_m: "8" }),
                                                 PG([box(0.04, 0, 0.01, 0.01)], { name: "C", line_half_width_m: "wide" }),
                                                 PG([box(0.06, 0, 0.01, 0.01)], { name: "D" }),
                                                 PG([box(0.08, 0, 0.01, 0.01)], { name: "E", line_half_width_m: 0.05 }),
                                                 PG([box(0.10, 0, 0.01, 0.01)], { name: "F", line_half_width_m: 20000 }),
                                                 PG([box(0.12, 0, 0.01, 0.01)], { name: "G", line_half_width_m: 0.1 }),
                                                 PG([box(0.14, 0, 0.01, 0.01)], { name: "H", line_half_width_m: "10000" })));
  const sk = B.parseBoundaryFile("sp.kml", '<kml><Placemark><name>K</name><ExtendedData><Data name="line_half_width_m"><value>6.5</value></Data></ExtendedData>'
    + '<Polygon><outerBoundaryIs><LinearRing><coordinates>' + outer.concat([outer[0]]).map((c) => c[0] + "," + c[1]).join(" ")
    + "</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>");
  const sc = B.parseBoundaryFile("sp.csv", "area,lat,lon,line_half_width_m\n" + [["N", sq(0, 0), 4], ["S", sq(0, -0.02), 9]]
    .map(([n, cs, w]) => cs.map((c) => n + "," + c[1] + "," + c[0] + "," + w).join("\n")).join("\n"));
  // (a CSV spacing column whose value changes down an area gives that area none: one value down the area, or nothing)
  const sc2 = B.parseBoundaryFile("sp2.csv", "area,lat,lon,line_half_width_m\n" + [["N", sq(0, 0), [4, 4, 5, 4]], ["S", sq(0, -0.02), [9, 9, 9, 9]]]
    .map(([n, cs, ws]) => cs.map((c, i) => n + "," + c[1] + "," + c[0] + "," + ws[i]).join("\n")).join("\n"));
  check("9h. AN AREA'S LINE SPACING FROM ITS FILE: line_half_width_m - a GeoJSON property (a number or its text), a KML "
        + "Placemark's ExtendedData, a CSV column holding one value down the area - is the area's `spacing` in meters, said; "
        + "one that is not a number from 0.1 to 10 000 m is said and not used (the two ends taken), a CSV column that changes "
        + "down an area gives it none, and an area without it has none (was: never read)",
        () => sg.areas && sg.areas.map((a) => a.spacing === undefined ? "-" : a.spacing).join("/") === "12.5/8/-/-/-/-/0.1/10000"
              && sg.notes.includes("4 of the areas take their line spacing from the file's line_half_width_m")
              && sg.notes.some((n) => /^line_half_width_m is not a spacing from 0\.1 to 10000 m, and was not used, for "C" \("wide"\), "E" \("0\.05"\), "F" \("20000"\)$/.test(n))
              && sc2.areas && sc2.areas.map((a) => a.spacing === undefined ? "-" : a.spacing).join("/") === "-/9"
              && sk.spacing === 6.5 && sk.notes.includes("its line spacing is the file's line_half_width_m, 6.5 m")
              && sc.areas && sc.areas.map((a) => a.spacing).join("/") === "4/9" && sc.areas.map((a) => a.name).join("/") === "N/S",
        () => [sg, sk, sc].map((r) => r.error || r.areas.map((a) => a.name + ":" + a.spacing).join(" ") + " " + JSON.stringify(r.notes)).join(" | "));

  // 9i. A CSV AREA NAME THAT COMES BACK (the review's 33, its "left": read as one ring and refused as crossing itself)
  const cb = B.parseBoundaryFile("cb.csv", csvOf("area,lat,lon", [["North", sq(0, 0)], ["South", sq(0, -0.02)], ["North", sq(0, -0.04)]]));
  // (a column whose values come back in a run shorter than three - a side, a leg - is no column of areas: one area of
  // eight corners, as without it)
  const oct = Array.from({ length: 8 }, (_, i) => at(0.01 * Math.cos(Math.PI * i / 4), 0.007 * Math.sin(Math.PI * i / 4)));
  const shortRuns = B.parseBoundaryFile("sr.csv", "block,lat,lon\n" + oct.map((c, i) => "AAABBAAA"[i] + "," + c[1] + "," + c[0]).join("\n"));
  check("9i. A CSV AREA THAT COMES BACK FURTHER DOWN is another area of that name, numbered - \"North\", \"South\", "
        + "\"North (2)\" - and said; a column closing on its first corner's number is still one area (9), and so is one whose "
        + "values come back in a run shorter than three",
        () => cb.areas && cb.areas.map((a) => a.name).join("/") === "North/South/North (2)" && cb.areas.every((a) => a.pts.length === 4)
              && near(cb.areas[2].pts[0], at(0, -0.04))
              && cb.notes.includes("read as 3 areas, one for each run of its \"area\" column's values - \"North\" comes back further down, made another area of that name")
              && shut.areas && shut.areas.length === 1
              && shortRuns.areas && shortRuns.areas.length === 1 && shortRuns.pts.length === 8 && !shortRuns.notes.some((n) => /^read as /.test(n)),
        () => cb.error || cb.areas.map((a) => a.name + ":" + a.pts.length).join(" ") + " " + JSON.stringify(cb.notes));

  // 9j. A GEOJSON NAMING EPSG:4326 WRITTEN LATITUDE FIRST (the review's 36, its "left": landed at 70 S unsaid)
  const HER = { lat: 43.07, lon: -70.71 };
  const crsFile = (name, rings) => JSON.stringify({ type: "FeatureCollection", crs: { type: "name", properties: { name } },
    features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: rings.map((r) => r.concat([r[0]])) } }] });
  const swapC = (r) => r.map((c) => [c[1], c[0]]);
  const latF = B.parseBoundaryFile("lf.geojson", crsFile("urn:ogc:def:crs:EPSG::4326", [swapC(outer), swapC(hole1)]), { near: HER });
  const lonF = B.parseBoundaryFile("lo.geojson", crsFile("urn:ogc:def:crs:EPSG::4326", [outer]), { near: HER });
  const noHer = B.parseBoundaryFile("nh.geojson", crsFile("EPSG:4326", [swapC(outer)]));
  const crs84 = B.parseBoundaryFile("c84.geojson", crsFile("urn:ogc:def:crs:OGC:1.3:CRS84", [swapC(outer)]), { near: HER });
  const merged = B.mergeBoundaryFiles([{ name: "a.geojson", text: crsFile("EPSG:4326", [swapC(outer)]) }, { name: "b.geojson", text: FC(F({}, sq(0, 0))) }], { near: HER });
  // (a file whose first coordinate passes 90 cannot be latitude first, wherever she is: read as GeoJSON orders it, though
  // read the other way - a latitude past 90 - its middle would work out nearer her)
  const pac = B.parseBoundaryFile("pac.geojson", crsFile("EPSG:4326", [[[-122.4, 37.8], [-122.39, 37.8], [-122.39, 37.81], [-122.4, 37.81]]]),
                                  { near: { lat: -50, lon: -142.2 } });
  check("9j. A GEOJSON NAMING EPSG:4326 WRITTEN LATITUDE FIRST is read latitude first where that puts it nearer her - its "
        + "holes with it - and said; one written longitude first, one with her position unknown, and one naming CRS84 are "
        + "read longitude first, as the standard says, and so is one whose first coordinate passes 90; several files pass her "
        + "position on (was: landed at 70 S, unsaid)",
        () => latF.pts && near(latF.pts[0], outer[0]) && sameRing(latF.holePts[0], hole1)
              && latF.notes.some((n) => /^read latitude first: it names EPSG:4326, whose order is latitude, longitude, and so its first area lies 1\.\d km from her - read longitude first it lay \d+ km away$/.test(n))
              && lonF.pts && near(lonF.pts[0], outer[0]) && !lonF.notes.some((n) => /latitude first/.test(n))
              && noHer.pts && Math.abs(noHer.pts[0].lat - outer[0][0]) < 1e-9 && !noHer.notes.length
              && crs84.pts && Math.abs(crs84.pts[0].lat - outer[0][0]) < 1e-9
              && merged.areas && near(merged.areas[0].pts[0], outer[0]) && merged.notes.some((n) => /^a\.geojson: read latitude first/.test(n))
              && pac.pts && Math.abs(pac.pts[0].lat - 37.8) < 1e-9 && Math.abs(pac.pts[0].lon + 122.4) < 1e-9 && !pac.notes.some((n) => /latitude first/.test(n)),
        () => [latF, lonF, noHer, crs84, pac].map((r) => r.error || JSON.stringify(r.pts[0]) + " " + JSON.stringify(r.notes)).join(" | ")
              + " | " + (merged.error || JSON.stringify(merged.areas[0].pts[0]) + JSON.stringify(merged.notes)));

  // 9k. A LIST'S CORNER BUDGET COUNTS ITS HOLES' CORNERS (AREA_LIST_CORNERS_MAX, as the console counts them): a square
  // holed by a saw-tooth ring of 17 000 corners, then seven saw-tooth areas of 19 000 (none on a straight edge, as 7c's)
  // - 133 004 corners outside the holes, 150 004 with them - so the last area is left out and said; and over two files
  const saw = (k, n) => Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n, r = i % 2 ? 0.9 : 1;
    return [-70.7 + 0.07 * k + 0.0123 * r * Math.sin(a), 43.1 + 0.009 * r * Math.cos(a)]; });
  const sqAround = [[-70.72, 43.085], [-70.68, 43.085], [-70.68, 43.115], [-70.72, 43.115]];
  const sawAreas = (k0, n) => Array.from({ length: n }, (_, k) => PG([saw(k0 + k, 19000)], { name: "S" + (k0 + k + 1) }));
  const hb = B.parseBoundaryFile("hb.geojson", FC(PG([sqAround, saw(0, 17000)], { name: "Holed" }), ...sawAreas(1, 7)));
  const hbm = B.mergeBoundaryFiles([{ name: "h1.geojson", text: FC(PG([sqAround, saw(0, 17000)], { name: "Holed" }), ...sawAreas(1, 3)) },
                                    { name: "h2.geojson", text: FC(...sawAreas(4, 4)) }]);
  check("9k. A LIST'S CORNER BUDGET COUNTS ITS HOLES' CORNERS: an area holed by 17 000 corners and seven of 19 000 - "
        + "133 004 corners outside the holes, 150 004 with them - list the first seven and leave the last out, said; the "
        + "same over two files",
        () => hb.areas && hb.areas.length === 7 && hb.areas[0].holePts.length === 1 && hb.areas[0].holePts[0].length === 17000
              && hb.notes.some((n) => n === "the file holds more corners than the " + B.AREA_LIST_CORNERS_MAX + " one list keeps - its last 1 area(s) were not read")
              && hbm.areas && hbm.areas.length === 7
              && hbm.notes.some((n) => n === "the files hold more corners than the " + B.AREA_LIST_CORNERS_MAX + " one list keeps - their last 1 area(s) were not read"),
        () => [hb, hbm].map((r) => r.error || r.areas.length + " " + JSON.stringify(r.notes)).join(" | "));
}

// ── 5. THE PAGE: the area read onto the card, and the controls window's way to it ──────────────────────────────────────
// The page's own importBoundaryText / boundaryFilePicked / openBoundaryFile lifted out, over the real parser, with the
// card's state and its effects recorded.
const fs = require("fs");
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8");
function grab(name) {
  const start = H.search(new RegExp("(async )?function " + name + "\\("));
  if (start < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = H.indexOf("{", H.indexOf(")", start)), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
// ONE area - a file of several is a list (5f on)
const KML1 = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Job 1016</name>
  <Placemark><name>North block</name><Polygon><outerBoundaryIs><LinearRing><coordinates>
    ${kc(RING)}
  </coordinates></LinearRing></outerBoundaryIs><innerBoundaryIs><LinearRing><coordinates>${kc(hole)}</coordinates></LinearRing></innerBoundaryIs></Polygon></Placemark>
</Document></kml>`;
const pageWorld = (o) => {
  const w = Object.assign({ boundary: [], closed: false, bounded: false, patClip: ["a punch"], mode: "pan", asv: { lat: 43.07, lon: -70.71 },
    role: "chart", banners: [], logs: [], saves: 0, seeds: 0, views: 0, posted: [], picks: 0, hint: "", cardEnds: 0, lists: [] }, o || {});
  const src = [
    "let boundary = w.boundary, boundaryHoles = w.holes || [], boundaryClosed = w.closed, surveyBounded = w.bounded, boundDrag = null, patClip = w.patClip, mode = w.mode;",
    // the file's own spacing (2026-12-11): recorded - tests/depth_spacing.js drives the page's own
    "const fileSpacingApply = (sp) => { (w.fileSp || (w.fileSp = [])).push(sp); return w.fileSpOk !== false; };", grab("holesOf"),
    "const asv = w.asv, UIROLE = w.role, uiBus = {postMessage: (m) => w.posted.push(m)};",
    "const parseBoundaryFile = B.parseBoundaryFile, ringAreaM2 = B.ringAreaM2, ringMiddle = B.ringMiddle, BOUNDARY_FILE_MAX_BYTES = B.BOUNDARY_FILE_MAX_BYTES;",
    "const mergeBoundaryFiles = B.mergeBoundaryFiles;",
    "const hintEl = {textContent: ''}, fileEl = {value: 'old', click: () => { w.picks++; }};",
    "const $ = (s) => (s === '#bnd_hint' ? hintEl : s === '#bndFile' ? fileEl : null);",
    "const setMode = (m) => { mode = (mode === m) ? 'pan' : m; };",
    "const seedPatternFromBoundary = () => { w.seeds++; }, updatePatReadout = () => {}, saveMission = () => { w.saves++; };",
    "const viewBoundary = () => { w.views++; }, pathRender = () => {}, render = () => {};",
    // the default spacing's read of the area's water (tests/depth_spacing.js drives it): asked, recorded
    "const depthSpacingAsk = (why) => { (w.depthAsks || (w.depthAsks = [])).push(why); };",
    "const dirShortestAsk = () => {};",   // the search for the shortest direction: tests/line_direction.js
    "const tileDirOf = () => null, bearingAtLat = (b) => b;",   // a tile's own line direction: tests/survey_tiles.js
    "const showBanner = (t) => w.banners.push(t), logClient = (k, d) => w.logs.push([k, d]);",
    "const fmtBrgRange = () => '045° · 2.00 km';",
    "const cardLoses = () => '';",   // nothing on these cards to lose: the question is 10-10d's
    "const areaCardEnd = () => { w.cardEnds++; }, importAreaList = (n, t, r) => { w.lists.push(r.areas.length); (w.listArgs || (w.listArgs = [])).push([n, t, r]); return true; };",
    grab("openBoundaryFile"), grab("boundaryFilePicked"), grab("importBoundaryText"), grab("boundaryFilesPicked"), grab("importBoundaryFiles"),
    "return {openBoundaryFile, boundaryFilePicked, importBoundaryText, boundaryFilesPicked, importBoundaryFiles, st:() => ({boundary, boundaryHoles, boundaryClosed, surveyBounded, patClip, mode, hint: hintEl.textContent, file: fileEl.value})};",
  ].join("\n");
  w.api = new Function("w", "B", src)(w, B);
  return w;
};
{
  const OLD = [{ lat: 43.1, lon: -70.6 }, { lat: 43.1, lon: -70.59 }, { lat: 43.105, lon: -70.59 }];
  const P5 = pageWorld({ boundary: OLD.slice(), closed: true, bounded: false, mode: "bound" });
  const ok = P5.api.importBoundaryText("job.kml", KML1), s5 = P5.api.st(), b5 = P5.banners[0] || "";
  // a densified box: its straight edges' corners dropped, and the banner says how many the file had
  const dense = [];
  for (let i = 0; i < 40; i++) dense.push([SW[0] + (SE[0] - SW[0]) * i / 40, SW[1]]);
  dense.push(SE, NE, NW, SW);
  const P5x = pageWorld();
  P5x.api.importBoundaryText("dense.geojson", JSON.stringify({ type: "Polygon", coordinates: [dense] }));
  const P5m = pageWorld({ boundary: OLD.slice(), closed: true });
  const many = P5m.api.importBoundaryText("job2.kml", KML);
  check("5. IMPORTED: a file of ONE area replaces the card's - closed, BOUNDED, the punch cut to the old one thrown away, an "
        + "area being drawn by hand stopped, a listed area's link to the card ended, the pattern seeded (if none is drawn), "
        + "saved, the chart taken to it - and the banner says the file, its kind and name, the corners (and how many the "
        + "file had, its straight edges' dropped), the area, where it is from her, what it replaced and what was not used; "
        + "a file of SEVERAL is made a list instead (importAreaList), the card untouched here",
        () => ok === true && s5.boundary.length === 4 && near(s5.boundary[0], SW) && s5.boundaryClosed && s5.surveyBounded
              && s5.patClip === null && s5.mode === "pan" && P5.seeds === 1 && P5.saves === 1 && P5.views === 1 && P5.cardEnds === 1
              && /^SURVEY AREA IMPORTED from job\.kml \(KML, "North block"\): 4 corners, 0\.60 km², its middle 045° · 2\.00 km from her; it replaced the area that was here\. NOTE: its 1 hole\(s\) are kept: the lines are cut where they cross them/.test(b5)
              && /Punch Out, then Add to plan\.$/.test(b5)
              && /^SURVEY AREA IMPORTED from dense\.geojson \(GeoJSON\): 4 corners \(43 in the file: the 39 on its straight edges dropped\), 0\.60 km²/.test(P5x.banners[0] || "")
              && P5.logs.some((l) => l[0] === "boundary_import" && l[1].ok && l[1].corners === 4)
              && many === true && P5m.lists.join() === "2" && P5m.api.st().boundary.length === 3 && P5m.saves === 0,
        () => JSON.stringify({ ok, n: s5.boundary.length, s5: [s5.boundaryClosed, s5.surveyBounded, s5.patClip, s5.mode], seeds: P5.seeds, ends: P5.cardEnds, banner: b5, dense: P5x.banners[0], lists: P5m.lists }));
  // 5t. AN AREA'S HOLES AND ITS FILE'S SPACING ONTO THE CARD (2026-12-11, step 6 of the outstanding list)
  const GJH = JSON.stringify({ type: "Feature", properties: { name: "Holed", line_half_width_m: 7.5 }, geometry: { type: "Polygon", coordinates: [RING, hole] } });
  const OLDH = [[{ lat: 43.1, lon: -70.6 }, { lat: 43.1, lon: -70.599 }, { lat: 43.101, lon: -70.599 }]];
  const T1 = pageWorld({ holes: OLDH }), T2 = pageWorld({ fileSpOk: false }), T3 = pageWorld({ holes: OLDH });
  const t1 = T1.api.importBoundaryText("holed.geojson", GJH), t1s = T1.api.st(), t1b = T1.banners[0] || "";
  T2.api.importBoundaryText("holed.geojson", GJH);
  const t2b = T2.banners[0] || "";
  T3.api.importBoundaryText("plain.geojson", JSON.stringify({ type: "Polygon", coordinates: [RING] }));
  const t3s = T3.api.st();
  const holeIs = (h) => h.length === 3 && h.every((q, i) => near(q, hole[i]));
  // her position handed to the parser: a GeoJSON naming EPSG:4326 written latitude first is read turned beside her - with
  // no position to go by, as written - and two files' list too
  const LATF = JSON.stringify({ type: "FeatureCollection", crs: { type: "name", properties: { name: "EPSG:4326" } },
    features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [RING.map((c) => [c[1], c[0]])] } }] });
  const T4 = pageWorld(), T5 = pageWorld({ asv: null }), T6 = pageWorld();
  T4.api.importBoundaryText("latfirst.geojson", LATF);
  T5.api.importBoundaryText("latfirst.geojson", LATF);
  T6.api.importBoundaryFiles([{ name: "a.geojson", text: LATF },
                              { name: "b.geojson", text: JSON.stringify({ type: "Polygon", coordinates: [RING.map((c) => [c[0] + 0.02, c[1]])] }) }]);
  const t6r = ((T6.listArgs || [])[0] || [])[2];
  check("5t. AN AREA'S HOLES AND ITS FILE'S SPACING ONTO THE CARD: its hole put there with it, corner for corner, the card's "
        + "old holes gone - and none from a file with none; its file's line_half_width_m (7.5 m) laid, the banner saying "
        + "both - or, where a spacing set on the card stands, saying it was NOT laid and how to use it; HER POSITION HANDED "
        + "TO THE PARSER - a file naming EPSG:4326 written latitude first read turned beside her, as written with no "
        + "position, and so in a list of two files",
        () => t1 === true && t1s.boundaryHoles.length === 1 && holeIs(t1s.boundaryHoles[0]) && (T1.fileSp || []).join() === "7.5"
              && /NOTE: [^]*its 1 hole\(s\) are kept: the lines are cut where they cross them/.test(t1b)
              && /its line spacing is the file's line_half_width_m, 7\.5 m/.test(t1b) && !/NOT applied/.test(t1b)
              && /\. The file's spacing is NOT applied: the spacing set on the card stands - type 7\.5 in Spacing to use it\. The lines fill it/.test(t2b)
              && t3s.boundaryHoles.length === 0 && !T3.fileSp
              && near(T4.api.st().boundary[0], SW) && /read latitude first/.test(T4.banners[0] || "")
              && Math.abs(T5.api.st().boundary[0].lat - SW[0]) < 1e-9 && !/read latitude first/.test(T5.banners[0] || "")
              && !!t6r && near(t6r.areas[0].pts[0], SW),
        () => JSON.stringify({ t1, holes: t1s.boundaryHoles, fileSp: T1.fileSp, t1b: t1b.slice(0, 400), t2b: t2b.slice(-220), t3: t3s.boundaryHoles,
                               t4: T4.api.st().boundary[0], t5: T5.api.st().boundary[0], t6: t6r && t6r.areas[0].pts[0] }));
  const P5b = pageWorld({ boundary: OLD.slice(), closed: true, bounded: false });
  const no = P5b.api.importBoundaryText("track.geojson", JSON.stringify({ type: "LineString", coordinates: RING.slice(0, 4) }));
  const s5b = P5b.api.st();
  check("5b. NOT IMPORTED: a file that holds no area changes nothing - the card's area, the switch, the punch, a listed "
        + "area's link; nothing saved - and the banner says why, and that the area is as it was",
        () => no === false && s5b.boundary === P5b.boundary && s5b.boundary.length === 3 && s5b.surveyBounded === false
              && s5b.patClip && s5b.patClip[0] === "a punch" && P5b.saves === 0 && P5b.views === 0 && P5b.cardEnds === 0
              && /^SURVEY AREA NOT IMPORTED from track\.geojson: the GeoJSON holds no area - 1 line\(s\).*\. The survey area is as it was\.$/.test(P5b.banners[0] || ""),
        () => JSON.stringify({ no, banner: P5b.banners[0] }));
}
// A CANVAS THAT KEEPS WHAT A REAL ONE KEEPS, for 5e-5e4 (the review of 2026-11-30): the path traced since beginPath, the
// clip (the path it was set to) and the save/restore stack that undoes it. The stateless one before recorded `clip` as a
// name only, so a band whose clip was never undone - the casing and the line then clipped inside the ring, and on a list
// every later area clipped away - and a band clipped to a box rather than its ring both passed 47 of 47. Each stroke is
// [color, width, dash, alpha, clip, path]: `clip` the path the drawing is clipped to (null: none), `path` the one
// stroked, both "x,y x,y ... Z"; `fills` each fill's color; `state` the canvas, so a check can see what was left set.
function canvasRec(ops) {
  const KEEP = ["strokeStyle", "lineWidth", "__dash", "globalAlpha", "fillStyle", "lineJoin", "__clip"];
  const t = { __pts: [], __clip: null, __stack: [] };
  // (each its own list: `ops.at || []` is Array.prototype.at, a function, on an array)
  for (const k of ["at", "strokes", "texts", "fills", "rules"]) if (!Array.isArray(ops[k])) ops[k] = [];
  ops.state = t;
  return new Proxy(t, { get: (t, k) => (k in t ? t[k] : (...a) => { ops.push(k);
      if (k === "beginPath") t.__pts = [];
      else if (k === "moveTo" || k === "lineTo") t.__pts.push(a[0] + "," + a[1]);
      else if (k === "closePath") t.__pts.push("Z");
      else if (k === "clip") { t.__clip = t.__pts.join(" "); ops.rules.push("clip:" + (a[0] || "nonzero")); }   // (5e6: the rule)
      else if (k === "save") t.__stack.push(KEEP.map((p) => t[p]));
      else if (k === "restore") { const s = t.__stack.pop(); if (s) KEEP.forEach((p, i) => { t[p] = s[i]; }); }
      else if (k === "arc") ops.at.push(a[0] + "," + a[1]);
      else if (k === "setLineDash") t.__dash = a[0].join(",");
      else if (k === "fill") { ops.fills.push(t.fillStyle); ops.rules.push("fill:" + (a[0] || "nonzero")); }
      else if (k === "stroke") ops.strokes.push([t.strokeStyle, t.lineWidth, t.__dash || "", t.globalAlpha ?? 1, t.__clip, t.__pts.join(" ")]);
      else if (k === "fillText") ops.texts.push([a[0], t.fillStyle, t.globalAlpha ?? 1]); }),
    set: (t, k, v) => { t[k] = v; return true; } });
}
// banded: clipped to exactly the ring its line is drawn along; the casing and the line after it clipped to nothing
const clippedTo = (band, line) => !!band && !!line && !!band[4] && band[4] === line[5];
const unclipped = (s) => !!s && s[4] === null;
const allUndone = (ops) => ops.state.__stack.length === 0 && ops.state.__clip === null;
{
  // 5e. ON PATTERN THE KEPT AREA IS NOT DRAWN (it is not applied - a purple ring there would claim it is); on Bounded it
  // is. ... AND ITS CORNERS' DOTS ARE THINNED (2026-11-27): one at least BOUND_DOT_GAP_PX from the last drawn, on the
  // chart only - always the first and the one being dragged - while the ring itself keeps every corner.
  const GAP = +(H.match(/const BOUND_DOT_GAP_PX = (\d+);/) || [])[1];
  // the page's own declarations of the area's ink (2026-11-30) and the casing it shares with the passage
  const decl = (name) => { const m = H.match(new RegExp("const " + name + " = [^;]*;"));
    if (!m) throw new Error("const " + name + " not found in the page (renamed?)"); return m[0] + "\n"; };
  const AREA_DECLS = decl("PASSAGE_CASING") + decl("AREA_INK");
  const INK = new Function(AREA_DECLS + "return {PASSAGE_CASING, AREA_INK, AREA_BAND, AREA_W, AREA_BAND_PX};")();
  // holes: the area's holes (2026-12-11), drawn in the area's own path - 9k
  const draw = (bounded, ring, drag, proj, closed = true, md = "bound", holes = []) => {        // md: the chart's mode (Draw = "bound")
    const ops = [];                                                                    // .at: where each dot was drawn; .strokes: each stroke's ink
    const ctx = canvasRec(ops);
    new Function("ctx", "boundary", "surveyBounded", "toScreen", "boundDrag", "BOUND_DOT_GAP_PX", "boundaryClosed", "md", "HOLES",
      "let boundaryShow = true, mode = md, boundaryHoles = HOLES; const viewSize = () => ({w: 1000, h: 800});" + AREA_DECLS
      + grab("boundaryActive") + grab("strokeCased") + grab("areaBand") + grab("drawBoundary") + "drawBoundary(toScreen);")(ctx, ring, bounded, proj, drag, GAP, closed, md, holes);
    return ops;
  };
  const px = (lat, lon) => ({ x: (lon + 70.71) * 1e4, y: (43.07 - lat) * 1e4 });    // SW at (100, 100), SE at (223, 100)
  const onPattern = draw(false, [LL(SW), LL(SE), LL(NE)], null, px), onBounded = draw(true, [LL(SW), LL(SE), LL(NE)], null, px);
  // a 600 x 400 px box with a corner every pixel (2000), from (100, 100); then the same box half off the chart's right side
  const sqPx = (x0) => { const r = [], P = (x, y) => r.push({ x, y });
    for (let x = 0; x < 600; x++) P(x0 + x, 100); for (let y = 0; y < 400; y++) P(x0 + 600, 100 + y);
    for (let x = 600; x > 0; x--) P(x0 + x, 500); for (let y = 400; y > 0; y--) P(x0, 100 + y); return r; };
  const asLL = (r) => r.map((p) => ({ lat: p.y, lon: p.x })), ident = (lat, lon) => ({ x: lon, y: lat });
  const dots = (ops) => ops.filter((k) => k === "arc").length, lines = (ops) => ops.filter((k) => k === "lineTo").length;
  const traces = (ops) => ops.filter((k) => k === "moveTo").length;                 // the ring is traced once per pass: fill, clip, band, line
  const full = draw(true, asLL(sqPx(100)), null, ident), half = draw(true, asLL(sqPx(700)), null, ident);
  const dragged = draw(true, asLL(sqPx(100)), 3, ident);
  // ... THE DOTS ONLY WHILE THE AREA IS EDITED (2026-11-30): out of the Area row's Draw the ring is drawn, its dots not
  const offEdit = draw(true, [LL(SW), LL(SE), LL(NE)], null, px, true, "pan"), offEditBig = draw(true, asLL(sqPx(100)), null, ident, true, "survey");
  // 5e8. AN AREA'S HOLES DRAWN WITH IT (2026-12-11): in the area's own path, after its ring, each closed - every pass
  const HR = hole.slice(0, 3).map(LL), ringH = [LL(SW), LL(SE), LL(NE), LL(NW)];
  const ps = (q) => { const t = px(q.lat, q.lon); return t.x + "," + t.y; };
  const ringTrace = ringH.map(ps).join(" ") + " Z", holeTrace = HR.map(ps).join(" ") + " Z";
  const withH = draw(true, ringH, null, px, true, "pan", [HR]), noH = draw(true, ringH, null, px, true, "pan");
  const openH = draw(true, ringH, null, px, false, "pan", [HR]);
  const ringed = withH.strokes.filter((st) => (st[5] || "").includes(ringTrace));
  const holeCount = (ops) => ops.strokes.filter((st) => (st[5] || "").includes(holeTrace)).length;
  check("5e8. AN AREA'S HOLES ARE DRAWN WITH IT: each traced in the area's own path right after its ring, closed, in every "
        + "pass - so the even-odd tint and band leave it open and the casing outlines it; with no holes the area is drawn "
        + "as before, and an area being drawn by hand (not yet closed) traces none",
        () => traces(noH) >= 1 && traces(withH) === 2 * traces(noH) && ringed.length >= 2
              && ringed.every((st) => st[5].includes(ringTrace + " " + holeTrace)) && holeCount(noH) === 0 && holeCount(openH) === 0
              && withH.rules.includes("fill:evenodd") && withH.strokes.length === noH.strokes.length,
        () => JSON.stringify({ traces: [traces(withH), traces(noH)], ringed: ringed.length, holeStrokes: [holeCount(withH), holeCount(noH), holeCount(openH)],
                               strokes: [withH.strokes.length, noH.strokes.length], rules: withH.rules }));
  check("5e. on PATTERN the kept area is not drawn at all; on BOUNDED it is (its ring, filled, its corners while it is edited - "
        + "none out of its Draw); an area of 2000 corners a pixel apart draws its ring through EVERY corner each time it traces "
        + "it and a dot only every " + GAP + " px - fewer still half off the chart, and the corner being dragged always",
        () => GAP > 0 && onPattern.length === 0 && onBounded.includes("stroke") && onBounded.includes("fill") && dots(onBounded) === 3
              && offEdit.includes("stroke") && offEdit.includes("fill") && dots(offEdit) === 0
              && dots(offEditBig) === 0 && lines(offEditBig) === traces(offEditBig) * 1999 && traces(offEditBig) >= 1
              && traces(full) >= 1 && lines(full) === traces(full) * 1999 && dots(full) >= 2000 / GAP - 4 && dots(full) <= 2000 / GAP + 4
              && traces(half) >= 1 && lines(half) === traces(half) * 1999 && dots(half) < dots(full) * 0.75 && dots(half) > dots(full) * 0.3
              && !full.at.includes("103,100") && dragged.at.includes("103,100"),
        () => "pattern: " + onPattern.length + " ops; bounded: " + dots(onBounded) + " dots (out of its Draw: " + dots(offEdit) + ", and "
            + dots(offEditBig) + " on 2000 corners, " + lines(offEditBig) + " lines in " + traces(offEditBig) + " traces); 2000 corners: " + lines(full) + " lines in "
            + traces(full) + " traces, " + dots(full) + " dots; half off: " + dots(half) + "; dragging corner 3 (103,100): drawn "
            + dragged.at.includes("103,100") + ", without the drag " + full.at.includes("103,100") + " (gap " + GAP + ")");
  // 5e2. THE AREA ON THE CARD READS AS AN AREA (2026-11-30, Andy: "Imported boundary lines need to be more distinct in the
  // display"): closed, its tint, then a band of its ink inside its edge (clipped to it), then the line on a dark casing -
  // the passage's casing, wider than the line - in the area's ink; being drawn, no tint and no band, the line dashed on
  // the same casing. The dots after.
  const sq = [LL(SW), LL(SE), LL(NE)], open = draw(true, sq, null, px, false);
  const S = onBounded.strokes, O = open.strokes, at = (ops, k) => ops.indexOf(k);
  const is = (s, color, w, dash) => !!s && s[0] === color && s[1] === w && s[2] === dash;
  check("5e2. the card's area is BANDED and CASED: closed, its tint, a band of its ink " + INK.AREA_BAND_PX + " px wide clipped "
        + "inside its edge - to the ring itself, and undone before its line is drawn on the passage's dark casing; being "
        + "drawn, the dashed line on that casing, no band",
        () => is(S[0], INK.AREA_BAND, 2 * INK.AREA_BAND_PX, "") && at(onBounded, "fill") < at(onBounded, "clip")
              && at(onBounded, "clip") < at(onBounded, "stroke")
              && clippedTo(S[0], S[2]) && unclipped(S[1]) && unclipped(S[2]) && S.slice(3).every(unclipped) && allUndone(onBounded)
              && is(S[1], INK.PASSAGE_CASING, INK.AREA_W + 3, "") && is(S[2], INK.AREA_INK, INK.AREA_W, "")
              && S.slice(3).every((s) => s[0] === "#160d02") && S.length === 3 + dots(onBounded)
              && !open.includes("clip") && !open.slice(0, at(open, "stroke")).includes("fill")         // (the dots fill, after)
              && is(O[0], INK.PASSAGE_CASING, INK.AREA_W + 3, "")
              && O[1] && O[1][1] === INK.AREA_W && O[1][2] === "6,4" && /200,120,220/.test(O[1][0]),
        () => JSON.stringify({ closed: S.slice(0, 3).map((s) => s.slice(0, 5)), ring: S[2] && S[2][5], open: O.slice(0, 2).map((s) => s.slice(0, 5)),
                               ops: onBounded.slice(0, 12), left: { stack: onBounded.state.__stack.length, clip: onBounded.state.__clip } }));
}
{
  // 5e3. THE LIST'S OTHER AREAS READ AS AREAS TOO (2026-11-30): each dashed on the casing, banded inside its edge - not an
  // area too small on the chart to hold the band - its number haloed; one already in the plan DIMMED (as it was faint),
  // the one on the card left to drawBoundary, one off the chart not drawn.
  const decl = (name) => H.match(new RegExp("const " + name + " = [^;]*;"))[0] + "\n";
  const DECLS = decl("PASSAGE_CASING") + decl("AREA_INK");
  const INK = new Function(DECLS + "return {PASSAGE_CASING, AREA_INK, AREA_BAND, AREA_W, AREA_BAND_PX};")();
  const box = (x, y, w, h) => [{ lat: y, lon: x }, { lat: y, lon: x + w }, { lat: y + h, lon: x + w }, { lat: y + h, lon: x }];
  const rows = [{ id: "A1", pts: box(100, 100, 200, 100) }, { id: "A2", pts: box(400, 100, 200, 100) },
                { id: "A3", pts: box(100, 300, 200, 100) }, { id: "A4", pts: box(400, 300, 10, 10) }, { id: "A5", pts: box(5000, 100, 50, 50) }];
  const ops = [];
  const ctx = canvasRec(ops);
  new Function("ctx", "rows",
    "let surveyBounded = true, boundaryShow = true, mode = 'pan';" + DECLS
    + "const areaList = {order: rows.map((r) => r.id), rows}, toScreen = (lat, lon) => ({x: lon, y: lat});"
    + "const areaOnCard = () => rows[0], areaInPlan = () => new Map([['A3', {id: 's1'}]]), viewSize = () => ({w: 1000, h: 800});"
    + "const areaFacts = (r) => { const ys = r.pts.map((p) => p.lat), xs = r.pts.map((p) => p.lon);"
    + "  return {N: Math.min(...ys), S: Math.max(...ys), W: Math.min(...xs), E: Math.max(...xs),"
    + "          mid: {lat: (Math.min(...ys) + Math.max(...ys)) / 2, lon: (Math.min(...xs) + Math.max(...xs)) / 2}}; };"
    + grab("strokeCased") + grab("fillHaloed") + grab("areaBand") + grab("drawAreaList") + "drawAreaList(toScreen);")(ctx, rows);
  const S = ops.strokes, is = (s, color, w, dash, a) => !!s && s[0] === color && s[1] === w && s[2] === dash && s[3] === a;
  const band = (a) => [INK.AREA_BAND, 2 * INK.AREA_BAND_PX, "", a], casing = (a) => [INK.PASSAGE_CASING, 5, "", a], ink = (a) => [INK.AREA_INK, 2, "10,4", a];
  // its dash is its own: no other line the page or its modules draw is dashed 10, 4 (the deferred runs are 8, 5)
  const JSDIR = path.join(APP, "static", "js");
  const JS = fs.readdirSync(JSDIR).filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(path.join(JSDIR, f), "utf8")).join("\n");
  const dash10 = ((H + "\n" + JS).match(/\[\s*10\s*,\s*4\s*\]/g) || []).length;
  check("5e3. the list's other areas: each dashed in the area's ink on the passage's casing - a dash written nowhere else in "
        + "the page or its modules - banded inside its edge, clipped to its own ring and undone before its line (not one too "
        + "small on the chart for the band), numbered on a halo; one in the plan dimmed; the card's and one off the chart not drawn",
        () => dash10 === 1 && S.length === 3 + 3 + 2
              && is(S[0], ...band(1)) && is(S[1], ...casing(1)) && is(S[2], ...ink(1))                     // A2: not in the plan
              && is(S[3], ...band(0.5)) && is(S[4], ...casing(0.5)) && is(S[5], ...ink(0.5))               // A3: in the plan, dimmed
              && is(S[6], ...casing(1)) && is(S[7], ...ink(1))                                             // A4: 10 px, no band
              && clippedTo(S[0], S[2]) && clippedTo(S[3], S[5]) && S[0][4] !== S[3][4]                    // each to its own ring
              && [1, 2, 4, 5, 6, 7].every((i) => unclipped(S[i])) && allUndone(ops)
              && ops.filter((k) => k === "clip").length === 2 && ops.filter((k) => k === "strokeText").length === 3
              && ops.texts.map((t) => t[0]).join("|") === "2|3 ✓|4" && ops.texts.every((t) => t[1] === INK.AREA_INK),
        () => JSON.stringify({ dash10, strokes: S.map((s) => s.slice(0, 5)), texts: ops.texts,
                               left: { stack: ops.state.__stack.length, clip: ops.state.__clip } }));
}
{
  // 5e4. PLAYBACK DRAWS A RECORDED AREA IN THE CHART'S INK, AND ONLY WHERE ITS PLAN APPLIED IT (the review of 2026-11-30:
  // it drew every kept area whatever the Survey tab said - on PATTERN a lilac area the pattern's lines ran through and
  // past - and the README and the technical manual cited 5e2 for a parity no test read). static/playback.html's own
  // drawPlanArea, over the canvas above: survey_bounded read as the page's loadMission reads it (a recorded true or
  // false wins; none - a plan from before the switch - is Bounded exactly when the ring is closed with 3 or more
  // corners); the tint, the band, the casing and the line in the PAGE's own ink; and drawn before the plan's lines.
  const PB = fs.readFileSync(process.env.ASV_PLAYBACK || path.join(APP, "static", "playback.html"), "utf8");
  const grabPB = (name) => { const start = PB.indexOf("function " + name + "(");
    if (start < 0) throw new Error("function " + name + " not found in playback.html (renamed?)");
    let k = PB.indexOf("{", PB.indexOf(")", start)), depth = 0;
    for (;;) { const c = PB[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
    return PB.slice(start, k + 1); };
  const decl = (name) => H.match(new RegExp("const " + name + " = [^;]*;"))[0] + "\n";
  const INK = new Function(decl("PASSAGE_CASING") + decl("AREA_INK") + "return {PASSAGE_CASING, AREA_INK, AREA_BAND, AREA_W, AREA_BAND_PX};")();
  const DB = grab("drawBoundary");                                   // the page's tint, and its line while being drawn
  const TINT = (DB.match(/ctx\.fillStyle = "([^"]+)"; ctx\.fill\((?:"evenodd")?\)/) || [])[1], OPEN = (DB.match(/closed \? AREA_INK : "([^"]+)"/) || [])[1];
  const px = (lat, lon) => ({ x: (lon + 70.71) * 1e4, y: (43.07 - lat) * 1e4 });
  const draw = (m) => { const ops = []; const ctx = canvasRec(ops);
    new Function("ctx", "m", "toScreen", grabPB("drawPlanArea") + "drawPlanArea(m, toScreen);")(ctx, m, px); return ops; };
  const ring = [LL(SW), LL(SE), LL(NE)];
  const kept = draw({ boundary: ring, boundary_closed: true, survey_bounded: false });     // PATTERN: kept, not applied
  const on = draw({ boundary: ring, boundary_closed: true, survey_bounded: true });
  const old = draw({ boundary: ring, boundary_closed: true });                            // before the switch, closed
  const oldOpen = draw({ boundary: ring, boundary_closed: false });                       // ... and open
  const open = draw({ boundary: ring, boundary_closed: false, survey_bounded: true });    // still being drawn
  const S = on.strokes, O = open.strokes;
  const is = (s, color, w, dash) => !!s && s[0] === color && s[1] === w && s[2] === dash;
  const body = PB.slice(PB.indexOf("if(showPlan){"), PB.indexOf("if(route && route.length){", PB.indexOf("if(showPlan){")));
  const under = body.indexOf("drawPlanArea(mission, toScreen);"), lines = body.indexOf("mission.lines.forEach(");
  check("5e4. PLAYBACK draws a recorded area in the chart's own ink and only where its plan applied it: nothing for an area "
        + "kept on PATTERN (or, from before the switch, an open ring); Bounded, the tint, the band clipped to the ring and "
        + "undone, the line on the casing - the page's colors and widths; being drawn, the dashed line alone; under the plan's lines",
        () => kept.length === 0 && oldOpen.length === 0 && !!TINT && !!OPEN
              && JSON.stringify(old.strokes) === JSON.stringify(S) && S.length === 3
              && on.fills.length === 1 && on.fills[0] === TINT
              && is(S[0], INK.AREA_BAND, 2 * INK.AREA_BAND_PX, "") && is(S[1], INK.PASSAGE_CASING, INK.AREA_W + 3, "")
              && is(S[2], INK.AREA_INK, INK.AREA_W, "") && clippedTo(S[0], S[2]) && unclipped(S[1]) && unclipped(S[2]) && allUndone(on)
              && !open.includes("clip") && !open.includes("fill") && O.length === 2
              && is(O[0], INK.PASSAGE_CASING, INK.AREA_W + 3, "") && is(O[1], OPEN, INK.AREA_W, "6,4")
              && under > 0 && lines > under,
        () => JSON.stringify({ kept: kept.length, oldOpen: oldOpen.length, tint: [TINT, on.fills], on: S.map((s) => s.slice(0, 5)),
                               open: O.map((s) => s.slice(0, 5)), order: [under, lines] }));
}
{
  // 5e5. THE AREAS UNDER WHAT THE BOAT AND THE PLAN DRAW (the review of 2026-11-30): the heavier ink, drawn where the thin
  // line was - after the marks, the contacts, the trail and the plan's lines and labels - covered three-quarters of a
  // channel mark on an area's edge and striped an AIS contact. In render(): over the chart and its keep-out hatching,
  // under every one of those, and still under the pattern preview.
  const R = grab("render"), pos = (s) => R.indexOf(s);
  const area = pos("drawAreaList(toScreen);"), card = pos("drawBoundary(toScreen);");
  const over = ["drawNogoCached(toScreen", "drawLawBandsCached(toScreen"];
  const under = ["drawMarks(toScreen);", "drawAIS(toScreen);", "drawAisKeepouts(toScreen);", "trailScreenPath(track",
                 "mission.lines.forEach((L,i)=>{", "drawSurveyLabels(toScreen);", "drawDeferredSurveys(toScreen);",
                 "drawSpeedZones(toScreen);", "drawPattern(toScreen);", "drawMissionWaypoints(toScreen"];
  const missing = over.concat(under).filter((s) => pos(s) < 0);
  check("5e5. the survey areas are drawn OVER the chart and its keep-out hatching and UNDER the marks, the AIS contacts and "
        + "their keep-outs, the trail, the plan's lines, labels and waypoints, the speed zones and the pattern preview",
        () => !missing.length && area > 0 && card > area && R.split("drawBoundary(toScreen);").length === 2
              && over.every((s) => pos(s) < area) && under.every((s) => pos(s) > card),
        () => missing.length ? "not found in render(): " + missing.join(", ")
            : "areas at " + area + "/" + card + "; drawn before them: " + over.map((s) => s.split("(")[0] + " " + pos(s)).join(", ")
              + "; of the layers meant over them, drawn before them: "
              + (under.filter((s) => pos(s) < card).map((s) => s.split("(")[0]).join(", ") || "none"));
}

{
  // 5e6 (the review of the review, 2026-11-30): EVEN-ODD, as the pattern is clipped (core_geometry pinp). A ring drawn
  // by hand is not checked for crossing itself, and where it winds its middle twice the canvas's default nonzero rule
  // tinted and banded that middle as inside - a band on both sides of its inner edges - where no line runs. The card's
  // band and tint, and playback's, even-odd.
  // 5e7: THE CHART'S DANGERS OVER THE AREAS' INK. The chart layer carries every charted aid and danger but the lateral
  // marks - isolated-danger, cardinal, safe-water and special-purpose buoys and beacons, piles, wrecks, obstructions,
  // rocks: each a red cross - and the areas are drawn over it, their casing and band over most of a cross on an edge.
  // While an area is drawn every cross on the chart is drawn again over its ink: the page's own drawENCCrossesOverAreas
  // over chartlayers.js's own symbol (the layer draws its crosses with the same encCrossPath), one path, the chart's
  // crosses only - in render() after the areas and before the marks; none with ENC off, on Pattern, or no area drawn.
  const decl = (name) => { const m = H.match(new RegExp("(?:const|let) " + name + " = [^;]*;"));
    if (!m) throw new Error(name + " not found in the page (renamed?)"); return m[0] + "\n"; };
  const DECLS = decl("PASSAGE_CASING") + decl("AREA_INK");
  const px = (lat, lon) => ({ x: (lon + 70.71) * 1e4, y: (43.07 - lat) * 1e4 });
  const ring = [LL(SW), LL(SE), LL(NE)];
  const card = (() => { const ops = []; const ctx = canvasRec(ops);
    new Function("ctx", "boundary", "surveyBounded", "toScreen", "boundDrag", "BOUND_DOT_GAP_PX", "boundaryClosed", "md", "HOLES",
      "let boundaryShow = true, mode = md, boundaryHoles = HOLES; const viewSize = () => ({w: 1000, h: 800});" + DECLS
      + grab("boundaryActive") + grab("strokeCased") + grab("areaBand") + grab("drawBoundary") + "drawBoundary(toScreen);")(ctx, ring, true, px, null, 8, true, "pan", []);
    return ops; })();
  const PB = fs.readFileSync(process.env.ASV_PLAYBACK || path.join(APP, "static", "playback.html"), "utf8");
  const grabPB = (name) => { const start = PB.indexOf("function " + name + "(");
    if (start < 0) throw new Error("function " + name + " not found in playback.html (renamed?)");
    let k = PB.indexOf("{", PB.indexOf(")", start)), depth = 0;
    for (;;) { const c = PB[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
    return PB.slice(start, k + 1); };
  const pb = (() => { const ops = []; const ctx = canvasRec(ops);
    new Function("ctx", "m", "toScreen", grabPB("drawPlanArea") + "drawPlanArea(m, toScreen);")(ctx, { boundary: ring, boundary_closed: true, survey_bounded: true }, px);
    return ops; })();
  const EO = '["fill:evenodd","clip:evenodd"]';
  check("5e6. the card's band and tint, and playback's, are EVEN-ODD - as the pattern is clipped: a ring drawn by hand that "
        + "crosses itself is not tinted or banded inside where it winds twice and no line runs",
        () => JSON.stringify(card.rules) === EO && JSON.stringify(pb.rules) === EO,
        () => JSON.stringify({ card: card.rules, playback: pb.rules }));

  const CL = require(path.join(APP, "static", "js", "chartlayers.js"));
  const FEATS = [{ role: "hazard_point", geometry: { type: "Point", coordinates: [-70.70, 43.06] } },           // the area's SW corner, (100, 100)
                 { role: "land_point", geometry: { type: "MultiPoint", coordinates: [[-70.69, 43.05], [-70.90, 43.0]] } },  // (200, 200), and far off the chart
                 { role: "land", geometry: { type: "Polygon", coordinates: [[[-70.7, 43.0], [-70.6, 43.0], [-70.6, 43.1], [-70.7, 43.0]]] } },
                 { role: "sounding", geometry: { type: "Point", coordinates: [-70.695, 43.055] } }];
  const crosses = (o) => { const ops = []; const ctx = canvasRec(ops);
    new Function("ctx", "env", "toScreen", "ENC_CROSS_INK", "ENC_CROSS_W", "encCrossPath", "encPointCoords",
      "let encShow = env.enc, surveyBounded = env.bounded, boundaryShow = env.show, mode = env.mode, boundary = env.boundary, areaList = env.list;"
      + "const sea = {enc: {features: env.feats}}; const viewSize = () => ({w: 1000, h: 800});"
      + decl("encCrossMemo") + grab("drawENCCrossesOverAreas") + "drawENCCrossesOverAreas(toScreen);")(
        ctx, { enc: true, bounded: true, show: true, mode: "pan", boundary: ring, list: null, feats: FEATS, ...(o || {}) },
        px, CL.ENC_CROSS_INK, CL.ENC_CROSS_W, CL.encCrossPath, CL.encPointCoords);
    return ops; };
  const shown = crosses(), listOnly = crosses({ boundary: [], list: { rows: [{ id: 1 }] } }), none = crosses({ boundary: [], list: null });
  const encOff = crosses({ enc: false }), pattern = crosses({ bounded: false }), hidden = crosses({ show: false });
  const editing = crosses({ show: false, mode: "bound" });
  const at = (ops) => ((ops.strokes[0] || [])[5] || "").split(" ").filter(Boolean)
    .map((q) => q.split(",").map((v) => Math.round(+v)).join(","));
  const one = (ops) => ops.strokes.length === 1 && ops.strokes[0][0] === CL.ENC_CROSS_INK && ops.strokes[0][1] === CL.ENC_CROSS_W
                      && ops.strokes[0][2] === "" && ops.strokes[0][3] === 1 && ops.strokes[0][4] === null;
  const R = grab("render"), pos = (q) => R.indexOf(q);
  const CLS = fs.readFileSync(path.join(APP, "static", "js", "chartlayers.js"), "utf8");
  const dENC = CLS.slice(CLS.indexOf("export function drawENC("), CLS.indexOf("\n}", CLS.indexOf("export function drawENC(")));
  check("5e7. THE CHART'S DANGERS OVER THE AREAS' INK: while an area is drawn (the card's, a list's, or one being edited), "
        + "every charted hazard and land point's cross on the chart is drawn again over it - the layer's own symbol, one "
        + "path, none off the chart, no other feature - after the areas and before the marks in render(); none with ENC off, "
        + "on Pattern, with the areas hidden or none drawn; and the layer draws its crosses with the same encCrossPath",
        () => one(shown) && JSON.stringify(at(shown)) === JSON.stringify(["96,96", "104,104", "104,96", "96,104", "196,196", "204,204", "204,196", "196,204"])
              && one(listOnly) && one(editing)
              && none.strokes.length === 0 && encOff.strokes.length === 0 && pattern.strokes.length === 0 && hidden.strokes.length === 0
              && pos("drawENCCrossesOverAreas(toScreen);") > pos("drawBoundary(toScreen);") && pos("drawBoundary(toScreen);") > 0
              && pos("drawENCCrossesOverAreas(toScreen);") < pos("drawMarks(toScreen);")
              && /encCrossPath\(ctx, s\)/.test(dENC) && !/moveTo\(s\.x-4/.test(dENC),
        () => JSON.stringify({ shown: [shown.strokes.length, at(shown)], list: listOnly.strokes.length, editing: editing.strokes.length,
                               none: none.strokes.length, encOff: encOff.strokes.length, pattern: pattern.strokes.length, hidden: hidden.strokes.length,
                               order: [pos("drawBoundary(toScreen);"), pos("drawENCCrossesOverAreas(toScreen);"), pos("drawMarks(toScreen);")] }));
}

// ── 5f-5k. THE AREAS FROM A FILE (2026-11-27, Andy: "a GEOJSON boundary survey file may come in with multiple survey
// areas. Generate a process to define each independently and sequence them for survey") ─────────────────────────────
// The page's own list functions - and its own commitPattern - lifted out over the real parser, geodesy and survey
// labels; what they post to the console recorded.
const G = require(path.join(APP, "static", "js", "geodesy.js"));
const SVS = require(path.join(APP, "static", "js", "surveys.js"));
const LIST_FNS = ["boundaryActive", "seedPatternFromBoundary", "clearBoundary", "importBoundaryText", "importBoundaryFiles", "importAreaList", "areaFileHash",
  "areaCarryOf", "areaFacts", "areaRunOrder", "areaInPlan", "areaOnCard", "areaCardEnd", "areaPatKey", "areaLoadLoses",
  "areaLoadAsked", "areaLoad", "areaAdvance", "areaNo", "areaAct", "cardAreaKept", "cardLoses", "clearBoundaryAsked", "resetAsked",
  "areaReorderShortest", "areaListClear", "loadAreaList", "areaListOk", "saveAreaList", "saveAreaState", "postAreas",
  "renderAreaList", "commitPattern",
  // an area's holes and its file's spacing (2026-12-11): the page's own
  "holesOf", "spacingIsDefault", "spacingNowM", "fitDefaultSpacing", "fileSpacingApply"];
const listWorld = (o) => {
  const w = Object.assign({ asv: { lat: 43.0627, lon: -70.80 }, role: "main", banners: [], notes: [], logs: [], saves: 0, views: 0,
    resets: 0, posts: [], confirm: true, asks: 0, busy: false, hold: false, held: [], postFail: null,
    get: { status: 200, body: { areas: null } } }, o || {});
  const src = [
    "let boundary = [], boundaryHoles = [], spFit = null, boundaryClosed = false, surveyBounded = false, boundDrag = null, patClip = null, mode = 'pan', boundaryShow = true;",
    "let pat = {A: null, B: null, C: null, align: 0}, editingSv = null, punchAllBusy = w.busy, cardSv = null, planKind = '';",
    "let patRepunchT = null, punchInFlight = null, patOnly = null, patPlanBName = '', patFunnel = null, patDefer = null;",
    "const sea = {waterOffset: 0}, mission = {lines: [], waypoints: [], surveys: []};",
    "let areaList = null, areaPick = null, areaListGen = 0, areaLinkHold = 0, _areaListKey = null, areaCardRing = null, areaSeed = null;",
    "let depthSp = null, depthSpSeq = 0, depthSpAbort = null; const MAX_SURVEY_LINES = 600;",
    "const areaFactsMemo = new WeakMap(); let areaPostChain = Promise.resolve(), areaListUnsaved = null;",
    "const asv = w.asv, UIROLE = w.role;",
    "const {distTo, azTo, atDA} = G, {surveyLabel} = SVS;",
    "const parseBoundaryFile = B.parseBoundaryFile, ringAreaM2 = B.ringAreaM2, ringMiddle = B.ringMiddle, mergeBoundaryFiles = B.mergeBoundaryFiles;",
    "const els = {'#bnd_hint': {textContent: ''}, '#bnd_list': {innerHTML: '', style: {display: 'none'}}, '#sp_align': {value: '0'}, '#sp_add': {disabled: false}};",
    "const $ = (s) => els[s] || null;",
    "const setMode = (m) => { mode = (mode === m) ? 'pan' : m; };",
    "const resetPattern = () => { w.resets++; pat = {A: null, B: null, C: null, align: pat.align}; editingSv = null; patClip = null; };",
    // (the page's updatePatReadout redraws the survey table, which redraws the list - renderSurveyTable)
    "const updatePatReadout = () => renderAreaList(), saveMission = () => { w.saves++; }, viewBoundary = () => { w.views++; }, pathRender = () => {}, render = () => {};",
    "const showBanner = (t) => w.banners.push(t), flashNote = (t) => w.notes.push(t), logClient = (k, d) => w.logs.push([k, d]);",
    "const fmtBrgRange = () => '045° · 2.00 km';",
    // the default spacing's read of an area's water (tests/depth_spacing.js drives it): asked, recorded - never landing here
    "const depthSpacingAsk = (why) => { (w.depthAsks || (w.depthAsks = [])).push(why); };",
    "const dirShortestAsk = () => {};",   // the search for the shortest direction: tests/line_direction.js
    "const tileDirOf = () => null, bearingAtLat = (b) => b;",   // a tile's own line direction: tests/survey_tiles.js
    "const rocEsc = (s) => String(s == null ? '' : s).replace(/[&<>\"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;'}[c]));",
    "const surveyById = (id) => mission.surveys.find((s) => s.id === id) || null;",
    "const guiConfirm = async () => { w.asks++; return w.confirm; };",
    // a POST is recorded as it is SENT; `hold` keeps its answer back until released (w.held), `postFail` refuses it
    "const fetch = async (u, opt) => { if(opt && opt.method === 'POST'){ const b = JSON.parse(opt.body); w.posts.push(b);",
    "    if(w.hold) await new Promise((res) => w.held.push(res));",
    "    if(w.postFail && w.postFail(b)) return {ok: false, status: 503, json: async () => ({error: 'the disk is full'})};",
    "    return {ok: true, status: 200, json: async () => ({ok: true})}; }",
    "  return {ok: w.get.status === 200, status: w.get.status, json: async () => w.get.body}; };",
    // commitPattern's world: a pattern drawn and punched, refused by nothing; its lines and waypoints one each
    "const planBDrawingCheck = () => false, stopClearingFor = () => {}, flushRepunch = async () => {}, punchRefusal = () => null;",
    "const currentPattern = () => (pat.A && pat.B ? {anchors: {A: pat.A, B: pat.B, C: pat.C, align: pat.align}} : null);",
    "const patternWaypoints = () => ({lines: [{a: 1}], wps: [{lat: pat.A.lat, lon: pat.A.lon}]});",
    "const commitWaitsForStart = () => false, surveySettingsNow = () => ({}), deferredRecord = () => null, patSourceIdx = () => [];",
    "const replaceSurvey = (m, id, nl, nw) => {}, noteSurveyUpdated = () => {}, recalcCommittedForSpeed = () => {};",
    "const surgeWhen = () => '', surveyStartT = () => null;",
    ...LIST_FNS.map(grab),
    "return {" + LIST_FNS.join(", ") + ", flush: () => areaPostChain,",
    "  st: () => ({boundary, boundaryHoles, boundaryClosed, surveyBounded, pat, depthSp, areaList, areaPick, editingSv, mission, html: els['#bnd_list'].innerHTML, hint: els['#bnd_hint'].textContent}),",
    "  set: (k, v) => { if(k === 'pat') pat = v; else if(k === 'editingSv') editingSv = v; else if(k === 'surveyBounded') surveyBounded = v;",
    "                   else if(k === 'boundary') boundary = v; else if(k === 'hold') areaLinkHold = v;",
    "                   else if(k === 'closed') boundaryClosed = v; else if(k === 'patClip') patClip = v; else if(k === 'pick') areaPick = v; }};",
  ].join("\n");
  w.api = new Function("w", "B", "G", "SVS", src)(w, B, G, SVS);
  return w;
};
// four areas west to east - in the file's order Alpha (farthest east), Bravo, Charlie, Delta; she is west of them all
const sqR = (de) => RING.map((c) => [c[0] + de, c[1]]);
const FILE4 = JSON.stringify({ type: "FeatureCollection", features: [["Alpha", 0.06], ["Bravo", 0], ["Charlie", 0.02], ["Delta", 0.04]]
  .map(([n, de]) => ({ type: "Feature", properties: { name: n }, geometry: { type: "Polygon", coordinates: [sqR(de)] } })) });
const rowNames = (html) => [...html.matchAll(/class="alname">([^<]*)</g)].map((m) => m[1]);
const rowSt = (html) => [...html.matchAll(/class="alst[^"]*">([^<]*)</g)].map((m) => m[1]);
const sameRing = (a, b) => a.length === b.length && a.every((p, i) => p.lat === b[i].lat && p.lon === b[i].lon);
const commitAll = async (W, n) => { for (let i = 0; i < n; i++) { await W.api.commitPattern(); await W.api.flush(); } };
(async () => {
  // ── 5f. the import ─────
  const W = listWorld();
  const ok = W.api.importBoundaryText("blocks.geojson", FILE4);
  await W.api.flush();
  const s = W.api.st(), L = s.areaList || {}, b = W.banners[0] || "";
  check("5f. A FILE OF SEVERAL AREAS IS A LIST: every area listed in the SHORTEST RUN from her (Bravo, Charlie, Delta, Alpha - not "
        + "the file's order), the first put on the card - closed, BOUNDED, its pattern laid across it - the list sent to the "
        + "console WHOLE before the state that names its card; the banner says how many, where, and what to do",
        () => ok === true && L.order.join() === "A2,A3,A4,A1" && L.card === "A2" && /^blocks\.geojson#[0-9a-f]{8}\.\d+$/.test(L.key)
              && sameRing(s.boundary, L.rows[1].pts) && s.boundaryClosed && s.surveyBounded && s.pat.A && s.pat.B && s.pat.C
              && W.posts.length === 2 && W.posts[0].areas && W.posts[0].areas.rows.length === 4 && W.posts[0].areas.card === null
              && W.posts[1].state && W.posts[1].state.card === "A2" && W.posts[1].state.key === L.key
              && /^SURVEY AREAS IMPORTED from blocks\.geojson \(GeoJSON\): 4 areas, 16 corners, listed under the Area row in the SHORTEST RUN from her\. AREA 1, "Bravo" \(0\.60 km², 045° · 2\.00 km from her\), IS ON THE CARD: /.test(b)
              && rowNames(s.html).join() === "Bravo,Charlie,Delta,Alpha" && /class="alrow card on" id="bnd_lr0" data-area="A2"/.test(s.html)
              && rowSt(s.html).join() === "card,,,",
        () => JSON.stringify({ ok, order: L.order, card: L.card, key: L.key, posts: W.posts.map((p) => Object.keys(p)[0]), banner: b.slice(0, 260), rows: rowNames(s.html), st: rowSt(s.html) }));

  // ── 5g. Add to plan, through the page's own commitPattern ─────
  W.api.set("pat", Object.assign({}, s.pat, { C: G.atDA(s.pat.A, 25, 120) }));      // the operator sets 25 m lines at 030
  await commitAll(W, 1);
  const g1 = W.api.st(), sv1 = g1.mission.surveys[0] || {}, lastPost = W.posts[W.posts.length - 1] || {};
  const asks1 = (W.depthAsks || []).slice();
  check("5g. ADD TO PLAN (the page's own commitPattern) adds the area as a survey NAMED after it and TAGGED '<key>/A2'; the "
        + "NEXT area (Charlie) comes onto the card by itself at the SAME line direction (120°), the carried spacing (25 m) "
        + "standing only until its OWN water's default lands (2026-11-28: spAuto, and depthSpacingAsk asked) - kept for "
        + "the one after (carry) - and the banner says what was added and what is next; its row reads ✓ S1",
        () => sv1.name === "Bravo" && sv1.area === L.key + "/A2" && g1.areaList.card === "A3" && sameRing(g1.boundary, L.rows[2].pts)
              && Math.abs(G.distTo(g1.pat.A, g1.pat.C) - 25) < 0.01 && Math.abs(G.azTo(g1.pat.A, g1.pat.C) - 120) < 0.01
              && g1.pat.spAuto === true && asks1[asks1.length - 1] === "area"
              && g1.areaList.carry && g1.areaList.carry.sp === 25 && Math.abs(g1.areaList.carry.ang - 120) < 1e-3
              && lastPost.state && lastPost.state.card === "A3" && lastPost.state.carry.sp === 25
              && /^S1 Bravo ADDED TO THE PLAN\. NEXT AREA ON THE CARD: 2 of 4, "Charlie", at the same line direction and its line spacing 3 × its own shallowest charted depth \(the note under Spacing says what it came to\) - check its pattern, Punch Out, then Add to plan\. 2 more after it to add\.$/.test(W.banners[W.banners.length - 1])
              && rowSt(g1.html).join() === "✓ S1,card,,",
        () => JSON.stringify({ sv1, card: g1.areaList.card, sp: G.distTo(g1.pat.A, g1.pat.C), az: G.azTo(g1.pat.A, g1.pat.C), spAuto: g1.pat.spAuto, asks: asks1, banner: W.banners[W.banners.length - 1], st: rowSt(g1.html) }));
  await commitAll(W, 3);
  const g4 = W.api.st(), svs = g4.mission.surveys;
  check("5g-b. ... and on through the list: the plan's surveys are the areas IN THE LIST'S ORDER, each named and tagged; "
        + "after the last, nothing of the list is on the card and the banner and the row say every area is in the plan",
        () => svs.map((x) => x.name).join() === "Bravo,Charlie,Delta,Alpha" && svs.map((x) => x.area.split("/")[1]).join() === "A2,A3,A4,A1"
              && g4.areaList.card === null && /EVERY AREA IN THE LIST \(4\) is in the plan/.test(W.banners[W.banners.length - 1])
              && g4.hint === "Every area in the list is in the plan." && rowSt(g4.html).join() === "✓ S1,✓ S2,✓ S3,✓ S4"
              && / · 4 in the plan</.test(g4.html),
        () => JSON.stringify({ names: svs.map((x) => x.name), card: g4.areaList.card, banner: W.banners[W.banners.length - 1], st: rowSt(g4.html) }));

  // ── 5h. what is in the plan is read from the plan; the same file again is the same list ─────
  g4.mission.surveys = g4.mission.surveys.filter((x) => x.name !== "Charlie");
  W.api.renderAreaList();
  const h1 = W.api.st().html;
  W.banners.length = 0;
  W.api.importBoundaryText("blocks.geojson", FILE4);
  await W.api.flush();
  const h2 = W.api.st(), key2 = h2.areaList.key, card2 = h2.areaList.card, order2 = h2.areaList.order.join(), ring2 = sameRing(h2.boundary, L.rows[2].pts);
  const W5 = JSON.parse(FILE4); W5.features.push({ type: "Feature", properties: { name: "Echo" }, geometry: { type: "Polygon", coordinates: [sqR(0.08)] } });
  W.api.importBoundaryText("blocks.geojson", JSON.stringify(W5));
  await W.api.flush();
  const h3 = W.api.st();
  check("5h. WHAT IS IN THE PLAN IS READ FROM THE PLAN: a survey deleted puts its area back in the list's work (its row no "
        + "longer ✓); the SAME file imported again is the same list - its order kept, its areas in the plan known, the first "
        + "NOT in it (Charlie) put on the card, the banner says so; a CHANGED file is another list, the surveys from the "
        + "old one left in the plan",
        () => rowSt(h1).join() === "✓ S1,,✓ S3,✓ S4" && key2 === L.key && card2 === "A3" && order2 === "A2,A3,A4,A1" && ring2
              && /: the list that was here, read again - its order kept; 3 of them are in the plan already\. AREA 2, "Charlie"/.test(W.banners[0] || "")
              && h3.areaList.key !== L.key && h3.areaList.card === "A2" && h3.mission.surveys.length === 3
              && rowSt(h3.html).join() === "card,,,,"
              && /the list that was here \(blocks\.geojson\) is replaced - its surveys stay in the plan/.test(W.banners[1] || ""),
        () => JSON.stringify({ h1: rowSt(h1), card2: h2.areaList.card, b0: (W.banners[0] || "").slice(0, 200), key3: h3.areaList.key !== L.key, st3: rowSt(h3.html) }));

  // ── 5i. the card's link: ended by every other writer of the card's area, held through Punch all ─────
  const I = listWorld();
  I.api.importBoundaryText("blocks.geojson", FILE4); await I.api.flush();
  const iKey = I.api.st().areaList.key;
  // (each step's figures taken as it happens: the list is one object, changed by every step after)
  const snap = () => { const t = I.api.st(); return { card: t.areaList ? t.areaList.card : undefined, key: t.areaList && t.areaList.key,
    corners: t.boundary.length, post: I.posts[I.posts.length - 1] }; };
  I.api.importBoundaryText("job.kml", KML1); await I.api.flush();
  const i1 = snap();
  I.api.areaLoad("A3"); I.api.clearBoundary(); await I.api.flush();
  const i2 = snap();
  I.api.areaLoad("A4"); I.api.set("hold", 1); I.api.clearBoundary(); const i3 = snap(); I.api.set("hold", 0);
  // committed on PATTERN: not the list's area, not tagged, nothing advances
  I.api.areaLoad("A1"); I.api.set("surveyBounded", false); const nSv = I.api.st().mission.surveys.length;
  await I.api.commitPattern(); await I.api.flush();
  const i4 = snap(), i4sv = I.api.st().mission.surveys[nSv] || {};
  // a corner added by hand: no longer the list's area
  I.api.areaLoad("A1"); I.api.st().boundary.push({ lat: 43.0655, lon: -70.6299 });
  await I.api.commitPattern(); await I.api.flush();
  const i5 = snap(), i5sv = I.api.st().mission.surveys[nSv + 1] || {};
  // AN EDIT keeps the tag it had and advances nothing
  I.api.areaLoad("A2"); await I.api.commitPattern(); await I.api.flush();
  const tagged = Object.assign({}, I.api.st().mission.surveys.find((x) => x.area) || {}), cardBefore = snap().card;
  I.api.set("editingSv", tagged.id); I.api.set("pat", { A: { lat: 43.061, lon: -70.69 }, B: { lat: 43.065, lon: -70.688 }, C: null, align: 0 });
  await I.api.commitPattern(); await I.api.flush();
  const i6 = snap(), edited = I.api.st().mission.surveys.find((x) => x.id === tagged.id) || {};
  check("5i. THE CARD'S LINK is only an area this page put there: a one-area Import and Clear END it (the state says so); "
        + "it is HELD through Punch all; an area added on PATTERN or with a corner added by hand is not the list's - not "
        + "named or tagged, nothing advances; an EDIT keeps the tag it had and advances nothing",
        () => i1.card === null && i1.key === iKey && i1.corners === 4 && i1.post.state && i1.post.state.card === null
              && i2.card === null && i2.corners === 0 && i2.post.state && i2.post.state.card === null && i3.card === "A4"
              && i4sv.id && !("area" in i4sv) && i4sv.name === "" && i4.card === "A1"
              && i5sv.id && !("area" in i5sv) && i5sv.name === "" && i5.card === "A1"
              && tagged.area === iKey + "/A2" && cardBefore === "A3"
              && edited.area === iKey + "/A2" && edited.name === "Bravo" && i6.card === "A3",
        () => JSON.stringify({ c1: i1.card, c2: i2.card, c3: i3.card, c4: i4.card, c5: i5.card, i4sv: i4sv.name + "/" + i4sv.area,
                               i5sv: i5sv.name + "/" + i5sv.area, tagged: tagged.area, edited: edited.name + "/" + edited.area, card6: i6.card }));

  // ── 5j. the rows' actions ─────
  const J = listWorld();
  J.api.importBoundaryText("blocks.geojson", FILE4); await J.api.flush();
  const jL = () => J.api.st().areaList;
  J.api.areaAct("dn", "A2"); const o1 = jL().order.join();
  J.api.areaAct("up", "A3"); const o2 = jL().order.join();                                    // the top: nothing
  J.api.areaReorderShortest(); const o3 = jL().order.join();
  J.api.areaAct("x", "A2"); await J.api.flush(); const o4 = jL().order.join(), c4 = jL().card, p4 = J.posts[J.posts.length - 1];
  J.api.areaAct("load", "A4"); const c5 = jL().card;
  J.w = J; J.confirm = false; await J.api.areaListClear(); const kept = !!jL();
  J.confirm = true; await J.api.areaListClear(); await J.api.flush();
  const gone = J.api.st().areaList, pGone = J.posts[J.posts.length - 1];
  check("5j. THE ROWS: ↓ moves an area down the run order, ↑ at the top does nothing, Shortest run puts it back; Remove takes "
        + "an area out (the one on the card: its area stays there, no longer the list's) and the state says so; Load puts "
        + "any area on the card; Clear list ASKS - declined, nothing changes; accepted, the list is gone (posted as none)",
        () => o1 === "A3,A2,A4,A1" && o2 === o1 && o3 === "A2,A3,A4,A1" && o4 === "A3,A4,A1" && c4 === null
              && p4.state && p4.state.order.join() === "A3,A4,A1" && p4.state.card === null
              && c5 === "A4" && kept === true && gone === null && pGone.areas === null && J.api.st().html === "",
        () => JSON.stringify({ o1, o2, o3, o4, c4, c5, kept, gone: gone === null, pGone }));

  // ── 5l. the run's order: nearest first, then every crossing undone ─────
  // six areas (centers km east, km north of her) laid so nearest first CROSSES its own run: A3 A6 A1 A5 A2, then a long
  // leg back past them to A4; the shortest run takes A4 on the way out instead
  const KM = [[6, 2], [2.5, 3], [2.5, -1], [6.5, -0.5], [4.5, 4], [4.5, 0.5]], her = { lat: 43.0627, lon: -70.80 };
  const sqAt = ([e, n]) => { const c = G.atDA(G.atDA(her, e * 1000, 90), n * 1000, 0);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) => { const p = G.atDA(G.atDA(c, x * 150, 90), y * 150, 0); return [p.lon, p.lat]; }); };
  const FILE6 = JSON.stringify({ type: "FeatureCollection", features: KM.map((k, i) => ({ type: "Feature", properties: { name: "P" + i },
    geometry: { type: "Polygon", coordinates: [sqAt(k)] } })) });
  const R = listWorld(); R.api.importBoundaryText("six.geojson", FILE6); await R.api.flush();
  const rL = R.api.st().areaList, mid = (id) => B.ringMiddle(rL.rows.find((r) => r.id === id).pts);
  const runLen = (ids) => ids.reduce((t, id, i) => t + G.distTo(i ? mid(ids[i - 1]) : her, mid(id)), 0);
  const nearestFirst = ["A3", "A6", "A1", "A5", "A2", "A4"], run = rL.order, rb = R.banners[0] || "";
  check("5l. THE SHORTEST RUN: where nearest first crosses its own run (six areas: A3 A6 A1 A5 A2, then a long leg back to "
        + "A4) the list's order undoes the crossing - A4 taken on the way out (A3 A6 A4 A1 A5 A2), the run between them "
        + "15% shorter - from the same first area, every area once; the banner names the order",
        () => run.join() === "A3,A6,A4,A1,A5,A2" && runLen(run) < runLen(nearestFirst) * 0.86 && new Set(run).size === 6
              && /listed under the Area row in the SHORTEST RUN from her\. AREA 1, "P2"/.test(rb),
        () => JSON.stringify({ run, km: (runLen(run) / 1000).toFixed(2), nearestKm: (runLen(nearestFirst) / 1000).toFixed(2), banner: rb.slice(0, 160) }));

  // ══ THE REVIEW OF 2026-11-27 (an adversarial review before the merge: five findings, four surviving mutants) ══
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const LIST4 = W.posts[0].areas, ringOf = (id) => LIST4.rows.find((r) => r.id === id).pts.map((p) => ({ lat: p.lat, lon: p.lon }));
  // ── 5m. finding 1: the card's area is the list's only if it IS that area ─────
  const planWith = async (card, ringId) => {
    const M = listWorld({ get: { status: 200, body: { areas: Object.assign({}, LIST4, { order: ["A2", "A3", "A4", "A1"], card, carry: null }) } } });
    M.api.set("boundary", ringOf(ringId)); M.api.set("closed", true); M.api.set("surveyBounded", true); M.api.seedPatternFromBoundary();
    await M.api.loadAreaList(); return M; };
  const Mw = await planWith("A3", "A2");                // the state names Charlie; the plan's card holds Bravo - four corners each
  const mwHtml = Mw.api.st().html; await Mw.api.commitPattern(); await Mw.api.flush();
  const mw = Mw.api.st(), mwSv = mw.mission.surveys[0] || {};
  const Mr = await planWith("A3", "A3");                // ... holds Charlie, read back from the plan (a new array)
  await Mr.api.commitPattern(); await Mr.api.flush();
  const mr = Mr.api.st(), mrSv = mr.mission.surveys[0] || {};
  const Md = listWorld(); Md.api.importBoundaryText("blocks.geojson", FILE4); await Md.api.flush();
  const bd = Md.api.st().boundary; bd[1] = { lat: bd[1].lat + 0.0002, lon: bd[1].lon };   // a corner DRAGGED, in place
  await Md.api.commitPattern(); await Md.api.flush();
  const mdSv = Md.api.st().mission.surveys[0] || {};
  check("5m. THE CARD'S AREA IS THE LIST'S ONLY IF IT IS THAT AREA (the review's finding 1): a state naming Charlie over a "
        + "plan whose card holds Bravo - four corners each - is not taken: no row reads 'card', the survey added is neither "
        + "named nor tagged and nothing advances; the plan's card holding Charlie corner for corner is (named, tagged, the "
        + "next on); a corner dragged in place is still the area",
        () => rowSt(mwHtml).join() === ",,," && mwSv.id && !("area" in mwSv) && mwSv.name === "" && sameRing(mw.boundary, ringOf("A2"))
              && rowSt(mw.html).join() === ",,,"
              && mrSv.name === "Charlie" && mrSv.area === LIST4.key + "/A3" && mr.areaList.card === "A4"
              && mdSv.area === LIST4.key + "/A2" && mdSv.name === "Bravo",
        () => JSON.stringify({ wrongRows: rowSt(mwHtml), wrong: mwSv.name + "/" + mwSv.area, right: mrSv.name + "/" + mrSv.area,
                               next: mr.areaList.card, dragged: mdSv.name + "/" + mdSv.area }));

  // ── 5n. finding 2 and the chain: a state waits for its list's answer, and follows no list the console refused ─────
  const N1 = listWorld({ hold: true });
  N1.api.importBoundaryText("blocks.geojson", FILE4); await tick(); await tick();
  const n1a = N1.posts.map((p) => Object.keys(p)[0]).join();           // the list sent; its state waits for its answer
  N1.held.shift()(); await tick(); await tick();
  const n1b = N1.posts.map((p) => Object.keys(p)[0]).join();
  N1.hold = false; while (N1.held.length) N1.held.shift()(); await N1.api.flush();
  const N2 = listWorld({ postFail: (b) => "areas" in b });
  N2.api.importBoundaryText("blocks.geojson", FILE4); await N2.api.flush();
  N2.api.areaAct("dn", "A2"); await N2.api.flush();
  const n2said = N2.banners.find((b) => /^⚠ THE SURVEY AREA LIST WAS NOT SAVED/.test(b)) || "";
  check("5n. ONE POST AT A TIME: the state waits for its list's answer (held: the list alone is sent until it answers); and "
        + "a list the console REFUSED is followed by none of its states (the review's finding 2) - the banner says the list "
        + "was not saved and to import the file again",
        () => n1a === "areas" && n1b === "areas,state" && N2.posts.length === 1 && "areas" in N2.posts[0]
              && /^⚠ THE SURVEY AREA LIST WAS NOT SAVED: the disk is full\. It stands on this page until it is reloaded - import the file again to keep it; the plan is saved as ever\.$/.test(n2said),
        () => JSON.stringify({ held: n1a, released: n1b, refused: N2.posts.map((p) => Object.keys(p)[0]), said: n2said.slice(0, 160) }));

  // ── 5o. finding 4: what the next area is given is what the banner says ─────
  const O = listWorld(); O.api.importBoundaryText("blocks.geojson", FILE4); await O.api.flush();
  const ow0 = O.api.st(); O.api.set("pat", Object.assign({}, ow0.pat, { C: G.atDA(ow0.pat.A, 25, 120) }));
  await commitAll(O, 1);                                               // Bravo at 25 m, 120: Charlie carries it
  const ow1 = O.api.st(), owCarry = Object.assign({}, ow1.areaList.carry); O.api.set("pat", { A: ow1.pat.A, B: ow1.pat.B, C: null, align: 0 });
  await commitAll(O, 1);                                               // Charlie with NO spacing point: Delta gets the default
  const ow2 = O.api.st(), owb = O.banners[O.banners.length - 1];
  const asks2 = (O.depthAsks || []).slice();
  check("5o. A SURVEY ADDED WITH NO SPACING POINT CARRIES NONE (the review's finding 4): the next area is laid at the DEFAULT "
        + "(5 m, 090) - not the spacing carried before it (25 m) - its own water's default asked (2026-11-28), and its banner "
        + "says the direction is the default, never 'the same'",
        () => owCarry.sp === 25 && ow2.areaList.card === "A4" && ow2.areaList.carry === null
              && Math.abs(G.distTo(ow2.pat.A, ow2.pat.C) - 5) < 0.01 && Math.abs(G.azTo(ow2.pat.A, ow2.pat.C) - 90) < 0.01
              && ow2.pat.spAuto === true && asks2[asks2.length - 1] === "area"
              && /NEXT AREA ON THE CARD: 3 of 4, "Delta", at the DEFAULT line direction \(the survey added had no spacing point\) and its line spacing 3 × its own shallowest charted depth \(the note under Spacing says what it came to\) - check its pattern, Punch Out, then Add to plan\./.test(owb)
              && !/the same line/.test(owb),
        () => JSON.stringify({ carry: ow2.areaList.carry, sp: G.distTo(ow2.pat.A, ow2.pat.C), az: G.azTo(ow2.pat.A, ow2.pat.C), spAuto: ow2.pat.spAuto, asks: asks2, banner: owb.slice(0, 260) }));

  // ── 5p. finding 5: a load that would throw work away asks first ─────
  const Pq = listWorld(); Pq.api.importBoundaryText("blocks.geojson", FILE4); await Pq.api.flush();
  const a0 = Pq.asks, l0 = await Pq.api.areaLoadAsked("A3"), a0b = Pq.asks;          // nothing worked on the card: no question
  Pq.api.set("patClip", [[{ lat: 43.06, lon: -70.69 }, { lat: 43.061, lon: -70.69 }]]); Pq.confirm = false;
  const l1 = await Pq.api.areaLoadAsked("A4"), p1 = { card: Pq.api.st().areaList.card }, a1 = Pq.asks;         // a PUNCH: asked, declined
  Pq.confirm = true; const l2 = await Pq.api.areaLoadAsked("A4"), p2 = { card: Pq.api.st().areaList.card };    // ... accepted
  Pq.api.set("editingSv", "S9"); Pq.confirm = false;
  const l3 = await Pq.api.areaLoadAsked("A1"), p3 = { card: Pq.api.st().areaList.card, editingSv: Pq.api.st().editingSv }, a3 = Pq.asks;         // an EDIT: asked, declined
  Pq.api.set("editingSv", null); const ps = Pq.api.st().pat;
  Pq.api.set("pat", Object.assign({}, ps, { C: G.atDA(ps.A, 30, 45) }));
  const l4 = await Pq.api.areaLoadAsked("A1"), a4 = Pq.asks;                           // a pattern MOVED since it was laid
  const Q = listWorld(); Q.api.importBoundaryText("job.kml", KML1); await Q.api.flush();
  const qRing = Q.api.st().boundary; Q.api.set("editingSv", "S9"); Q.confirm = false;
  Q.api.importBoundaryText("blocks.geojson", FILE4); await Q.api.flush(); await tick();
  const q1 = Q.api.st(), qb = Q.banners[Q.banners.length - 1] || "";
  check("5p. A LOAD THAT WOULD THROW WORK AWAY ASKS FIRST (the review's finding 5), as ✎ and Plan B do: nothing worked on the "
        + "card - no question; a Punch Out, an edit, a pattern moved since it was laid - asked, and declined nothing changes; "
        + "an IMPORT of a list over an edit asks too - declined, the list is made and the card is left as it was, the banner "
        + "says so",
        () => l0 === true && a0b === a0 && l1 === false && a1 === a0 + 1 && p1.card === "A3" && l2 === true && p2.card === "A4"
              && l3 === false && a3 === a1 + 2 && p3.editingSv === "S9" && p3.card === "A4" && l4 === false && a4 === a3 + 1
              && Q.asks === 1 && q1.areaList && q1.areaList.rows.length === 4 && q1.areaList.card === null && q1.boundary === qRing
              && q1.editingSv === "S9"
              && /\. Nothing from it is on the card - the edit of S9 stays there, as asked: Load an area when ready\.$/.test(qb),
        () => JSON.stringify({ loads: [l0, l1, l2, l3, l4], asks: [a0, a0b, a1, a3, a4], cards: [p1.card, p2.card, p3.card],
                               importAsks: Q.asks, importCard: q1.areaList && q1.areaList.card, kept: q1.boundary === qRing, banner: qb.slice(-120) }));

  // ── 5q. the next area after the last in the order: from the top ─────
  const R2 = listWorld(); R2.api.importBoundaryText("blocks.geojson", FILE4); await R2.api.flush();   // A2 A3 A4 A1; A2 on
  await R2.api.areaLoadAsked("A4"); await commitAll(R2, 1);                     // the third added first: next after it, A1
  const q1c = R2.api.st().areaList.card;
  await commitAll(R2, 1);                                                       // A1, the last in the order: next from the TOP
  const q2c = R2.api.st().areaList.card, q2b = R2.banners[R2.banners.length - 1] || "";
  check("5q. AFTER THE LAST IN THE ORDER the next area is the first not yet in the plan FROM THE TOP (Bravo) - not 'every "
        + "area is in the plan' while two are not",
        () => q1c === "A1" && q2c === "A2" && /NEXT AREA ON THE CARD: 1 of 4, "Bravo"/.test(q2b) && !/EVERY AREA/.test(q2b),
        () => JSON.stringify({ afterThird: q1c, afterLast: q2c, banner: q2b.slice(0, 120) }));

  // ── 5u. A LISTED AREA'S HOLES AND ITS FILE'S SPACING (2026-12-11) ─────
  const FILEH = JSON.stringify({ type: "FeatureCollection", features: [
    { type: "Feature", properties: { name: "Bravo", line_half_width_m: 9 }, geometry: { type: "Polygon", coordinates: [sqR(0), hole] } },
    { type: "Feature", properties: { name: "Charlie" }, geometry: { type: "Polygon", coordinates: [sqR(0.02)] } },
    { type: "Feature", properties: { name: "Delta", line_half_width_m: "11" }, geometry: { type: "Polygon", coordinates: [sqR(0.04)] } }] });
  const U = listWorld(); U.api.importBoundaryText("holes.geojson", FILEH); await U.api.flush();
  const u0 = U.api.st(), urows = ((U.posts[0] || {}).areas || {}).rows || [];
  const uSp = G.distTo(u0.pat.A, u0.pat.C), uAuto = u0.pat.spAuto, uHint = u0.hint, uHoles = u0.boundaryHoles.slice();
  const uState = u0.depthSp && u0.depthSp.state;
  U.api.clearBoundary();
  const uCleared = U.api.st().boundaryHoles.length;
  const Vw = listWorld(); Vw.api.importBoundaryText("holes.geojson", FILEH); await Vw.api.flush();
  await commitAll(Vw, 1);                                              // Bravo added: Charlie, no holes and no spacing of its own
  const v1 = Vw.api.st(), v1b = Vw.banners[Vw.banners.length - 1] || "";
  const v1h = v1.boundaryHoles.length, v1Sp = G.distTo(v1.pat.A, v1.pat.C), v1Auto = v1.pat.spAuto, v1card = v1.areaList.card;
  await commitAll(Vw, 1);                                              // Charlie added: Delta, its file's 11 m
  const v2 = Vw.api.st(), v2b = Vw.banners[Vw.banners.length - 1] || "";
  const holeOk = (h) => Array.isArray(h) && h.length === 1 && h[0].length === 3 && h[0].every((q, i) => near(q, hole[i]));
  check("5u. A LISTED AREA'S HOLES AND ITS FILE'S SPACING: the list's rows carry each area's holes kept (holes_pts) and its "
        + "line spacing (spacing) where its file gives them; the area put on the card brings its hole and its 9 m - laid "
        + "as a spacing set, the note's 'file' - and the Area row says both; Clear takes the holes off; the next area, "
        + "with none of its own, has no holes and the spacing carried as the default, its banner saying its own depth's; "
        + "the one after it its file's 11 m, its banner saying so",
        () => urows.length === 3 && holeOk(urows[0].holes_pts) && urows[0].spacing === 9 && !("holes_pts" in urows[1]) && !("spacing" in urows[1])
              && urows[2].spacing === 11 && !("holes_pts" in urows[2])
              && holeOk(uHoles) && Math.abs(uSp - 9) < 0.01 && uAuto === false && uState === "file"
              && /; its line spacing 9 m, from the file; its 1 hole\(s\) cut its lines\. Set up its pattern/.test(uHint) && uCleared === 0
              && v1card === "A2" && v1h === 0 && Math.abs(v1Sp - 9) < 0.01 && v1Auto === true
              && /"Charlie", at the same line direction and its line spacing 3 × its own shallowest charted depth/.test(v1b)
              && v2.areaList.card === "A3" && v2.boundaryHoles.length === 0 && Math.abs(G.distTo(v2.pat.A, v2.pat.C) - 11) < 0.01 && v2.pat.spAuto === false
              && /"Delta", at the same line direction and its line spacing 11 m, its file's line_half_width_m - check its pattern, Punch Out, then Add to plan\. It is the last of the list to add\.$/.test(v2b),
        () => JSON.stringify({ rows: urows.map((r) => [r.name, (r.holes_pts || []).length, r.spacing]), uSp, uAuto, uState, uHint, uCleared,
                               v1: [v1card, v1h, v1Sp, v1Auto], v1b: v1b.slice(0, 260), v2: [v2.areaList.card, v2.boundaryHoles.length], v2b: v2b.slice(0, 300) }));

  // ── 5k. the list read at startup ─────
  const K = listWorld({ get: { status: 200, body: { areas: Object.assign({}, W.posts[0].areas, { order: ["A4", "A1"], card: null, carry: null }) } } });
  await K.api.loadAreaList();
  const k1 = K.api.st();
  const K2 = listWorld({ get: { status: 503, body: { error: "the area list (mission.json.areas.json) could not be read: disk" } } });
  await K2.api.loadAreaList();
  const K3 = listWorld({ get: { status: 200, body: { areas: { key: "x", rows: "no", order: [] } } } });
  await K3.api.loadAreaList();
  const K4 = listWorld({ get: { status: 200, body: { areas: Object.assign({}, W.posts[0].areas, { key: "old#1" }) } } });
  const pend = K4.api.loadAreaList();
  K4.api.importBoundaryText("blocks.geojson", FILE4);
  await pend; await K4.api.flush();
  const KC = listWorld({ role: "controls" });
  KC.api.importBoundaryText("blocks.geojson", FILE4); await KC.api.flush();
  check("5k. AT STARTUP the console's list is read and shown (its order); one that cannot be read, or is not a list, is SAID "
        + "and taken for none, nothing written over it; an import made before the read answered is the list, not the read; "
        + "the controls window sends nothing and draws no list of its own (the chart's is mirrored)",
        () => k1.areaList && k1.areaList.order.join() === "A4,A1" && rowNames(k1.html).join() === "Delta,Alpha" && K.posts.length === 0
              && K2.api.st().areaList === null && /^THE SURVEY AREA LIST could not be read: the area list \(mission\.json\.areas\.json\) could not be read: disk\./.test(K2.banners[0] || "")
              && K2.posts.length === 0
              && K3.api.st().areaList === null && /not an area list/.test(K3.banners[0] || "")
              && K4.api.st().areaList.key !== "old#1" && K4.api.st().areaList.card === "A2"
              && KC.posts.length === 0 && KC.api.st().html === "",
        () => JSON.stringify({ k1: k1.areaList && k1.areaList.order, k2: K2.banners[0], k3: K3.banners[0], k4: K4.api.st().areaList.key, kc: KC.posts.length }));
  // ── 5k-b. read again (Take over reads it after the plan, as startup does): the row picked stays on the same list only
  const KP = listWorld({ get: { status: 200, body: { areas: Object.assign({}, W.posts[0].areas) } } });
  await KP.api.loadAreaList(); KP.api.set("pick", "A2");
  await KP.api.loadAreaList();
  const kpSame = KP.api.st().areaPick;
  KP.get = { status: 200, body: { areas: Object.assign({}, W.posts[0].areas, { key: "other#9" }) } };
  await KP.api.loadAreaList();
  const kpOther = KP.api.st().areaPick, kpKey = KP.api.st().areaList.key;
  KP.api.set("pick", "A1"); KP.get = { status: 200, body: { areas: null } };
  await KP.api.loadAreaList();
  const kpNone = KP.api.st().areaPick, kpList = KP.api.st().areaList;
  check("5k-b. THE LIST READ AGAIN (Take over reads it after the plan, as startup does) keeps the row picked when it is the "
        + "same list, and drops it for a different list or none - row ids are A1.. in every list",
        () => kpSame === "A2" && kpKey === "other#9" && kpOther === null && kpList === null && kpNone === null && KP.posts.length === 0,
        () => JSON.stringify({ same: kpSame, other: kpOther, key: kpKey, none: kpNone, posts: KP.posts.length }));

  // the picker: opened afresh (a file picked twice still fires change); in the CONTROLS window the file is read THERE and
  // its text sent to the chart - nothing imported in that window; in the chart window it is imported; too big - refused
  const file = (name, text, size) => ({ name, size: size == null ? text.length : size, text: async () => text });
  const C = pageWorld({ role: "controls" }), M = pageWorld(), Big = pageWorld();
  C.api.openBoundaryFile();
  await C.api.boundaryFilePicked(file("job.kml", KML1));
  await M.api.boundaryFilePicked(file("job.kml", KML1));
  await Big.api.boundaryFilePicked(file("huge.kml", "x", B.BOUNDARY_FILE_MAX_BYTES + 1));
  const sent = C.posted[0] || {};
  check("5c. THE FILE PICKER OPENS IN THE WINDOW PRESSED: opened afresh; in the controls window the file is read there and "
        + "its TEXT sent to the chart (kind 'file', bnd_import) - nothing imported in that window; in the chart window it is "
        + "imported; a file past the size limit (" + (B.BOUNDARY_FILE_MAX_BYTES >> 20) + " MB) is refused unread",
        () => C.picks === 1 && C.api.st().file === "" && sent.t === "ev" && sent.kind === "file" && sent.id === "bnd_import"
              && sent.name === "job.kml" && sent.text === KML1 && C.api.st().boundary.length === 0 && C.saves === 0
              && M.api.st().boundary.length === 4 && M.posted.length === 0
              && new RegExp("NOT IMPORTED from huge\\.kml: the file is larger than " + (B.BOUNDARY_FILE_MAX_BYTES >> 20) + " MB").test(Big.banners[0] || "")
              && Big.api.st().boundary.length === 0,
        () => JSON.stringify({ picks: C.picks, sent: { t: sent.t, kind: sent.kind, id: sent.id, name: sent.name, len: (sent.text || "").length },
                               chart: M.api.st().boundary.length, big: Big.banners[0] }));
  // 5r. MANY FILES PICKED (2026-11-29, Andy: "Is it possible to select multiple boundary files simultaneously"), through
  // the page's own boundaryFilesPicked / importBoundaryFiles: in the controls window every file is read there and their
  // texts sent at once; in the chart they are made ONE list (importAreaList, recorded here; the real one: 5s); one file
  // goes the way it always did; a file too big - or all of them together - is refused UNREAD, and one that cannot be read
  // or used refuses the whole pick, named, nothing imported.
  const fA = file("north_block.geojson", JSON.stringify(poly)), fB = file("blocks.json", JSON.stringify(fc));
  let reads = 0;
  const counted = (name, text, size) => ({ name, size: size == null ? text.length : size, text: async () => { reads++; return text; } });
  const MC = pageWorld({ role: "controls" }), MM = pageWorld(), M1 = pageWorld(), MB = pageWorld(), MT = pageWorld(), MR = pageWorld(), MX = pageWorld();
  await MC.api.boundaryFilesPicked([fA, fB]);
  await MM.api.boundaryFilesPicked([fA, fB]);
  await M1.api.boundaryFilesPicked([file("job.kml", KML1)]);
  await MB.api.boundaryFilesPicked([counted("a.geojson", "x"), counted("huge.kml", "x", B.BOUNDARY_FILE_MAX_BYTES + 1)]);
  await MT.api.boundaryFilesPicked([counted("a.geojson", "x", B.BOUNDARY_FILE_MAX_BYTES / 2 + 1), counted("b.geojson", "x", B.BOUNDARY_FILE_MAX_BYTES / 2)]);
  await MR.api.boundaryFilesPicked([fA, { name: "locked.kml", size: 10, text: async () => { throw new Error("locked"); } }]);
  const mxOk = MX.api.importBoundaryFiles([{ name: "north_block.geojson", text: JSON.stringify(poly) },
                                           { name: "track.geojson", text: JSON.stringify({ type: "LineString", coordinates: RING.slice(0, 4) }) }]);
  const sentM = MC.posted[0] || {}, argM = (MM.listArgs || [])[0] || [];
  const NOT = (n) => "^SURVEY AREAS NOT IMPORTED from " + n + " files: ";
  const MAXMB = B.BOUNDARY_FILE_MAX_BYTES >> 20;
  check("5r. MANY FILES PICKED AT ONCE: in the controls window all are read there and their TEXTS sent together (files) - "
        + "nothing imported in that window; in the chart they are made ONE list, named for them; one file goes the way it "
        + "always did; a file past " + MAXMB + " MB, or the files together, refused UNREAD; a file that cannot be read or "
        + "used refuses the WHOLE pick, named - nothing imported, the area as it was",
        () => sentM.t === "ev" && sentM.kind === "file" && sentM.id === "bnd_import" && Array.isArray(sentM.files) && sentM.files.length === 2
              && sentM.files[0].name === "north_block.geojson" && sentM.files[1].text === JSON.stringify(fc)
              && MC.lists.length === 0 && MC.api.st().boundary.length === 0
              && MM.lists.join() === "3" && argM[0] === "2 files: blocks.json, north_block.geojson" && MM.posted.length === 0 && MM.banners.length === 0
              && M1.api.st().boundary.length === 4 && M1.lists.length === 0
              && reads === 0 && new RegExp(NOT(2) + "huge\\.kml is larger than " + MAXMB + " MB\\. Nothing from them was imported; the survey area is as it was\\.$").test(MB.banners[0] || "")
              && new RegExp(NOT(2) + "together they are larger than " + MAXMB + " MB\\.").test(MT.banners[0] || "")
              && new RegExp(NOT(2) + "locked\\.kml could not be read\\.").test(MR.banners[0] || "") && MR.lists.length === 0
              && mxOk === false && new RegExp(NOT(2) + "track\\.geojson: the GeoJSON holds no area").test(MX.banners[0] || "")
              && MX.lists.length === 0 && MX.api.st().boundary.length === 0
              && MX.logs.some(([k, d]) => k === "boundary_import" && d.ok === false && d.files === 2),
        () => JSON.stringify({ sent: { kind: sentM.kind, files: (sentM.files || []).map((f) => f.name) }, lists: MM.lists, label: argM[0], one: M1.api.st().boundary.length,
                               reads, big: MB.banners[0], together: MT.banners[0], locked: MR.banners[0], bad: MX.banners[0] }));
  // 5s. ... and through the page's own importAreaList: one list of both files' areas, in the shortest run from her, its key
  // named for the files; the same files picked again in the other order are the SAME list, its order kept
  const LM = listWorld();
  const EAST = JSON.stringify({ type: "Polygon", coordinates: [sqR(0.10)] });
  const okM = LM.api.importBoundaryFiles([{ name: "east.geojson", text: EAST }, { name: "blocks.geojson", text: FILE4 }]);
  await LM.api.flush();
  const lm1 = LM.api.st(), LL1 = lm1.areaList || {}, bm1 = LM.banners[0] || "";
  LM.banners.length = 0;
  LM.api.importBoundaryFiles([{ name: "blocks.geojson", text: FILE4 }, { name: "east.geojson", text: EAST }]);
  await LM.api.flush();
  const lm2 = LM.api.st(), bm2 = LM.banners[0] || "";
  check("5s. MANY FILES, ONE LIST through the page's own importAreaList: both files' areas listed in the SHORTEST RUN from "
        + "her, the first on the card, the list sent WHOLE, its key and file named for the files; the same files picked "
        + "again, in the other order, are the SAME list - read again, its order kept",
        () => okM === true && rowNames(lm1.html).join() === "blocks · Bravo,blocks · Charlie,blocks · Delta,blocks · Alpha,east"
              && LL1.order.join() === "A2,A3,A4,A1,A5" && LL1.card === "A2" && LL1.file === "2 files: blocks.geojson, east.geojson"
              && /^2 files: blocks\.geojson, east\.geojson#[0-9a-f]{8}\.\d+$/.test(LL1.key)
              && LM.posts[0].areas && LM.posts[0].areas.rows.length === 5
              && /^SURVEY AREAS IMPORTED from 2 files: blocks\.geojson, east\.geojson \(GeoJSON\): 5 areas, 20 corners, listed under the Area row in the SHORTEST RUN from her\. AREA 1, "blocks · Bravo"/.test(bm1)
              && lm2.areaList.key === LL1.key && lm2.areaList.order.join() === "A2,A3,A4,A1,A5"
              && /: the list that was here, read again - its order kept/.test(bm2),
        () => JSON.stringify({ ok: okM, rows: rowNames(lm1.html), order: LL1.order, card: LL1.card, key: LL1.key, file: LL1.file, banner: bm1.slice(0, 220), again: bm2.slice(0, 160) }));
  // the wiring: the controls window opens the picker itself and relays nothing; the chart imports what it is sent; the
  // input lives outside every bridged card (the sync never replaces it); the buttons are bound; and the list's own
  const split = grab("setupUISplit"), commit = grab("commitPattern"), kept2 = grab("withCardKept"), applyS = grab("applySurveySettings");
  const inputAt = H.indexOf('id="bndFile"'), panelAt = H.indexOf('id="pathPanel"'), panelEnd = H.indexOf('id="vcard"');
  const listAt = H.indexOf('<div id="bnd_list"'), bpAt = H.indexOf('id="boundPanel"'), mmAt = H.indexOf('id="sp_maxdepth"');
  const wiring = {
    controls: /if\(el\.id === "bnd_import"\)\{ openBoundaryFile\(\); e\.stopImmediatePropagation\(\); return; \}/.test(split),
    chart: /else if\(m\.kind==="file" && m\.id==="bnd_import"\)\{ importBoundaryText\(String\(m\.name \|\| "a file"\), String\(m\.text \|\| ""\)\); \}/.test(split)
           // (several files - 2026-11-29: their texts sent together, made one list)
           && /else if\(m\.kind==="file" && m\.id==="bnd_import" && Array\.isArray\(m\.files\)\)\{\s+importBoundaryFiles\(m\.files\.map\(/.test(split),
    outside: inputAt > 0 && !(inputAt > panelAt && inputAt < panelEnd) && /<input type="file" id="bndFile" accept="\.geojson,\.json,\.kml,\.kmz,\.csv,\.txt" multiple /.test(H),
    bound: /\$\("#bnd_import"\)\.onclick = openBoundaryFile;/.test(H) && /\$\("#bndFile"\)\.onchange = \(e\) => boundaryFilesPicked\(e\.target\.files\);/.test(H)
           && /\$\("#sv_mode_pattern"\)\.onclick = \(\) => surveyKind\("pattern"\);/.test(H) && /\$\("#sv_mode_bounded"\)\.onclick = \(\) => surveyKind\("bounded"\);/.test(H)
           && /^function surveyKind\(kind\)\{[\s\S]*?\n  surveySetBounded\(kind === "bounded"\);\r?\n/m.test(H),   // (the page has CRLF line ends in a checkout on Windows)
    imported: /import \{ parseBoundaryFile, mergeBoundaryFiles, ringAreaM2, ringMiddle, BOUNDARY_FILE_MAX_BYTES \} from "\/static\/js\/boundary_file\.js";/.test(H),
    // the list: in the Area row's panel (a bridged card: mirrored, its clicks relayed by id), its clicks delegated
    listIn: listAt > bpAt && bpAt > 0 && listAt < mmAt,
    listClicks: /\$\("#bnd_list"\)\.addEventListener\("click", /.test(H) && /if\(t\.closest\("#bnd_lorder"\)\)\{ areaReorderShortest\("area"\); return; \}/.test(H)
                && /if\(act === "load"\)\{ areaLoadAsked\(id\); return; \}/.test(grab("areaAct")),
    startup: /loadPorts\(\)\.then\(loadVessel\)\.then\(loadMission\)\.then\(loadAreaList\)[.;]/.test(H),   // (a step after the list may follow: the Survey card's)
    takeOver: /if\(j && j\.you\)\{ await loadVessel\(\); await loadMission\(\); await loadAreaList\(\); \}/.test(H),
    redraw: /function renderSurveyTable\(\)\{\s+renderAreaList\(\);/.test(H) && /drawAreaList\(toScreen\);\s+drawBoundary\(toScreen\);/.test(H),
    // the commit names, tags and advances; the link ends where a survey's own area goes on the card, held through Punch all
    commit: /const fromArea = editing \|\| patOnly \? null : areaOnCard\(\);/.test(commit) && /if\(fromArea\)\{ areaList\.carry = carry; areaAdvance\(rec, fromArea\); \}/.test(commit),
    edits: /areaCardEnd\(\);/.test(applyS) && /areaLinkHold\+\+;/.test(kept2) && /applySurveySettings\(\{\.\.\.keep, only: null, outline_m: null, outline_low_m: null\}\);\s+\(\{boundary, boundaryClosed, boundaryHoles, surveyBounded\} = area0\);\s+areaLinkHold--;/.test(kept2),
    reset: /areaList = null; areaPick = null; saveAreaList\(\);\s+try\{ await areaPostChain; \}catch\(e\)\{\}/.test(grab("resetMission")),
    // an area's holes (2026-12-11): an area drawn by hand has none; Reset and Clear take them off with the area
    handDrawn: /if\(!boundary\.length\) boundaryHoles = \[\];[^\n]*\n\s*boundary\.push\(\{lat:ll\.lat, lon:ll\.lon\}\);/.test(H),
    holesGo: /boundary = \[\]; boundaryClosed = false; boundaryHoles = \[\];/.test(grab("resetMission"))
             && /boundary = \[\]; boundaryClosed = false; boundDrag = null; patClip = null; boundaryHoles = \[\];/.test(grab("clearBoundary")),
  };
  check("5d. THE WIRING: the controls window opens the picker itself and relays nothing; the chart imports the text it is "
        + "sent; the file input sits outside every bridged card; Import, the input and the Kind row's Bounded and Pattern are bound; "
        + "the area list sits in the Area row's card, its clicks delegated, read after the plan at startup and at Take over, redrawn with the "
        + "survey table and drawn on the chart under the card's area; Add to plan names, tags and advances; a survey's own "
        + "area put on the card ends the link, held through Punch all; Reset clears the list before the reload; an area "
        + "drawn by hand starts with no holes, and Reset and Clear take them off with the area",
        () => Object.values(wiring).every(Boolean),
        () => Object.entries(wiring).filter(([, v]) => !v).map(([k]) => k).join(", ") || "all wired");

  // ── 10-10d. A PRESS THAT DISCARDS ASKS FIRST, AND NAMES WHAT GOES (the review of 2026-12-25, S8) ──────────────────
  {
    const ring = () => [[43.06, -70.70], [43.06, -70.69], [43.07, -70.69], [43.07, -70.70]].map(([lat, lon]) => ({ lat, lon }));
    const drawn = (o) => { const W = listWorld(o); W.api.set("boundary", ring()); W.api.set("closed", true); W.api.set("surveyBounded", true); return W; };
    const asked = [];
    const spy = (W) => { W.msgs = []; return W; };
    // 10. Clear over an area nothing else holds
    const C1 = drawn({ confirm: false }); const c1 = await C1.api.clearBoundaryAsked();
    const C2 = drawn(); const c2 = await C2.api.clearBoundaryAsked();
    const C3 = drawn(); C3.api.set("closed", false); const lose3 = C3.api.cardLoses({ punch: true, area: true });
    const C4 = drawn(); C4.api.set("patClip", [[1]]); const lose4 = C4.api.cardLoses({ punch: true, area: true });
    check("10. CLEAR ASKS BEFORE IT DELETES AN AREA NOTHING ELSE HOLDS: a no leaves the area on the card, a yes clears it; "
          + "the question names the area and its corners - one still being drawn as that - and a punch with it",
          () => c1 === false && C1.asks === 1 && C1.api.st().boundary.length === 4 && c2 === true && C2.asks === 1 && C2.api.st().boundary.length === 0
                && C2.api.cardLoses({ punch: true, area: true }) === ""
                && lose3 === "the survey area being drawn (4 corners so far)"
                && lose4 === "the pattern's Punch Out and the survey area on the card (4 corners)",
          () => JSON.stringify([c1, C1.asks, c2, C2.asks, lose3, lose4]));
    // 10b. ... and not over one the list or a survey of the plan still holds
    const L = listWorld({ confirm: false }); L.api.importBoundaryText("blocks.geojson", FILE4); await L.api.flush();
    const onCard = L.api.st().boundary.length, loseL = L.api.cardLoses({ punch: true, area: true });
    const l1 = await L.api.clearBoundaryAsked(), asksL = L.asks;
    const L2 = listWorld({ confirm: false }); L2.api.importBoundaryText("blocks.geojson", FILE4); await L2.api.flush();
    L2.api.set("patClip", [[1]]); const l2 = await L2.api.clearBoundaryAsked();
    const Sv = drawn({ confirm: false }); Sv.api.st().mission.surveys.push({ id: "S1", no: 1, settings: { boundary: ring() } });
    const sv = await Sv.api.clearBoundaryAsked();
    // (... a survey's area of as many corners that is another area holds nothing of this one)
    const Sw = drawn({ confirm: false }); Sw.api.st().mission.surveys.push({ id: "S1", no: 1, settings: { boundary: ring().map((q) => ({ lat: q.lat + 0.5, lon: q.lon })) } });
    const sw = await Sw.api.clearBoundaryAsked();
    check("10b. ... and an area the list still holds, or one a survey of the plan was drawn in, is cleared unasked - it is "
          + "not lost; with a punch on the card the question is asked for the punch",
          () => onCard >= 3 && loseL === "" && l1 === true && asksL === 0 && L.api.st().boundary.length === 0
                && l2 === false && L2.asks === 1 && L2.api.st().boundary.length >= 3
                && sv === true && Sv.asks === 0 && Sv.api.st().boundary.length === 0
                && sw === false && Sw.asks === 1 && Sw.api.st().boundary.length === 4,
          () => JSON.stringify([onCard, loseL, l1, asksL, l2, L2.asks, sv, Sv.asks]));
    // 10c. a one-area import over an area nothing else holds
    const I1 = drawn({ confirm: false }); const i1 = I1.api.importBoundaryText("job.kml", KML1); await tick(); await tick();
    const i1s = I1.api.st().boundary.length;
    const I2 = drawn(); const i2 = I2.api.importBoundaryText("job.kml", KML1); const i2mid = I2.api.st().boundary.length; await tick(); await tick();
    const i2s = I2.api.st(), i2b = I2.banners.join(" ");
    const I3 = listWorld({ confirm: false }); const i3 = I3.api.importBoundaryText("job.kml", KML1);
    const I4 = drawn(); I4.api.importBoundaryText("blocks.geojson", FILE4);       // (a list asks its own question: 5f on)
    check("10c. A ONE-AREA IMPORT ASKS BEFORE IT REPLACES AN AREA NOTHING ELSE HOLDS: nothing is imported until the answer "
          + "(null); a no leaves the card as it was, a yes puts the file's area there; over an empty card it is imported "
          + "at once, unasked",
          () => i1 === null && I1.asks === 1 && i1s === 4 && !/IMPORTED/.test(I1.banners.join(" "))
                && i2 === null && i2mid === 4 && I2.asks === 1 && /SURVEY AREA IMPORTED from job\.kml/.test(i2b) && i2s.boundaryClosed
                && !sameRing(i2s.boundary, ring()) && i3 === true && I3.asks === 0,
          () => JSON.stringify([i1, I1.asks, i1s, i2, i2mid, I2.asks, i2b.slice(0, 60), i3, I3.asks]));
    // 10d. Reset
    const R1 = drawn({ confirm: false }); R1.api.set("pat", { A: { lat: 1, lon: 1 }, B: { lat: 2, lon: 2 }, C: null, align: 0 }); R1.api.set("patClip", [[1]]);
    const r1 = await R1.api.resetAsked(), r1n = R1.resets; R1.confirm = true; const r1y = await R1.api.resetAsked();
    const R2 = drawn({ confirm: false }); R2.api.set("pat", { A: { lat: 1, lon: 1 }, B: { lat: 2, lon: 2 }, C: null, align: 0 });
    const r2 = await R2.api.resetAsked();
    const R3 = drawn({ confirm: false }); R3.api.st().mission.surveys.push({ id: "S1", no: 1, name: "Pier" }); R3.api.set("editingSv", "S1");
    const lose5 = R3.api.cardLoses({ pattern: true, carried: true }); const r3 = await R3.api.resetAsked();
    check("10d. RESET ASKS BEFORE IT DROPS A PUNCH OR AN EDIT, and resets on a yes; a pattern only drawn is what Reset is "
          + "for, and goes unasked; the area is not named, for Reset leaves it",
          () => r1 === false && r1n === 0 && r1y === true && R1.resets === 1 && R1.asks === 2
                && r2 === true && R2.asks === 0 && R2.resets === 1
                && /^the edit of /.test(lose5) && !/area/.test(lose5) && r3 === false && R3.asks === 1 && R3.resets === 0,
          () => JSON.stringify([r1, r1n, r1y, R1.resets, R1.asks, r2, R2.asks, lose5, r3]));
  }

  console.log("\n" + (fails ? fails + " CHECK(S) FAILED" : "all checks passed") + " (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
