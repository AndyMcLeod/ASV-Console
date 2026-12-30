// tests/survey_area.js - a closed boundary stays FULL of survey lines, end to end, at any bearing and spacing.
//
// Andy, 2026-10-11: "The boundary box function constrains line generation within it after initial survey pattern
// generation. When rotating lines by bearing the outer lines disappear. The box should remain full of lines end-to-end
// during any rotation or line spacing change."
//
// THE FAULT: the boundary CLIPPED the A-B box's lines, and that box is the A-B diagonal laid out at the chosen bearing
// and spacing - a new bearing reshapes it (45 degrees off the diagonal it is a thin strip), so turned it no longer
// reached the boundary's corners and every line beyond it was lost. THE FIX (areaPattern in static/asv.html): with a
// closed boundary the lines are laid across the boundary's own extent at the pattern's bearing and spacing, and clipped
// to it as before.
//
// WHAT IS PINNED, each with the page's own functions lifted out (surveyPattern, areaPattern, clipToPoly,
// patSourceLines, planRef, currentPattern) over the real geodesy and geometry modules:
//   1   FULL: at every bearing 0-175 deg in 5 deg steps and four spacings, every point of a 1000 x 600 m boundary is
//       within a spacing of a line and every point a spacing or more inside it within HALF a spacing (worstGap says
//       why those are the two bounds); CONTROL - the old way, the A-B box's lines clipped, leaves points hundreds of
//       meters from any line at 45 deg, so this check can fail;
//   2   END TO END: every line's ends lie on the boundary;
//   3   the pattern is still the pattern: adjacent lines one spacing apart, the bearing reported as typed, legs
//       alternating, the start on A's side and A's end;
//   4   a CONCAVE boundary (an L) is full too, its lines cut in two across the notch;
//   5   a boundary edge parallel to the lines keeps its edge line (not cut to nothing or lost by rounding), and a
//       pointed vertex leaves no sliver;
//   6   no boundary: the A-B box's pattern exactly as before; the cap still applies, and says so;
//   7   the wiring: currentPattern lays the lines across the boundary only while it is closed.
//   10  AN AREA'S HOLES CUT ITS LINES (2026-12-11, step 6 of the outstanding list; the operator's call, "Cut lines at
//       holes"): north-south lines over a 200 m hole in the middle are cut at its south and north edges to the
//       centimeter, the pieces either side kept; a hole 0.5 m short of the area's edge leaves no sliver; every line
//       clear of the holes is the line with no holes, end for end (10); at 30 deg over two holes, every piece lies
//       outside both and the length cut from each line is its run inside them, worked out apart from the page's clip
//       (10b); the clip's `outside` pieces and its inside ones split any segment between them, end to end (10c); the
//       holes' grids are kept while the holes and the reference are the same (10d).
//   11  A CLICK ON THE FIRST CORNER CLOSES THE AREA (2026-12-14, Andy: "When drawing bounded survey areas, the final click
//       on the first point does not close the boundary and generate lines."). The press grabbed the corner to drag it, and
//       its release ended that drag and returned: the closing test below it never ran, and only a click 11 to 12 px off
//       the corner closed. The page's own mousedown, mousemove and mouseup are lifted whole and driven press by press:
//       the click closes it and its lines are laid (11); three corners are enough, a click up to 5 px of travel long
//       closes with the corner where it was placed, and one just outside the grab closes too (11b); a drag moves the
//       corner and closes nothing (11c); no other corner closes it, nor the first of two, nor a closed area again (11d).
//
// PROVEN BY MUTATION - eleven mutations RUN on scratch copies of static/ and tests/; ten caught, and the eleventh taught the code:
//   the boundary clips the A-B box's lines again (the fault)  -> 1, 2, 3, 3b, 4, 4b, 5, 6, 7
//   no inset from the outermost edge                         -> 3b, 5
//   slivers kept                                             -> 5
//   alignment ignored across the boundary                    -> 3b
//   the start on B's side                                    -> 3, 3b, 5
//   each line from the far end                               -> 3
//   no boustrophedon                                         -> 3
//   no cap across the boundary                               -> 6
//   the lines' count off the length, not the width           -> 1, 3b, 4, 6
//   the lines only as long as half the box                   -> 1, 2, 4, 4b, 5
//   the lines padded past the box (the first cut) or not     -> SURVIVED: the box's ends touch the boundary only at its
//                                                               outermost vertices, so the clip makes every end either
//                                                               way - the padding was dead, and it went
//
// AN AREA'S HOLES CUT ITS LINES (10-10d; 2026-12-11, step 6 of the outstanding list) - PROVEN BY MUTATION
// (mutate_step6.py: a sidecar copy, one change at a time): the page's 6 mutants of the clip, each killed - the lines not
// cut at holes, the pieces inside a hole kept, the clip's outside ignored, a hole's box asked wrong, the holes' grids
// never kept, and never filed again.
//
// THE CLOSING CLICK (11-11d; 2026-12-14) - PROVEN BY MUTATION, 13 mutations RUN on a sidecar copy of the page (ASV_HTML),
// 13 caught:
//   a click on the corner ends a drag again (the fault)      -> 11, 11b, 11c, 11d
//   any release on the corner closes, a drag too             -> 11c
//   6 px is a click / 5 px is a drag                         -> 11c / 11b
//   the corner left where the hand moved it                  -> 11b
//   where it stood is not kept at the grab                   -> the close itself throws (0)
//   any corner closes it / a closed area closes again        -> 11d (each)
//   two corners tried as an area / four corners needed       -> 11d / 11b
//   the press left standing after the close                  -> 11
//   the click just outside the grab drops a corner           -> 11b
//   the close lays no lines                                  -> 11

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

const fs = require("fs");
const path = require("path");
const APP = path.join(__dirname, "..");
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8");   // a sweep's sidecar, or the page
const GD = require(path.join(APP, "static", "js", "geodesy.js"));
const GM = require(path.join(APP, "static", "js", "geometry.js"));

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
function grab(name) {
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
const decl = (name) => { const m = new RegExp("const " + name + " = [^;]+;").exec(H); if (!m) throw new Error(name + " gone"); return m[0]; };

// The page's pattern code, lifted whole, over the real geodesy and geometry modules (`gm`: another geometry - 9 hands
// one whose ringGrid files nothing, so the clip scans every edge as it did before the grid).
const world = (gm) => new Function("GD", "GM", [
  "const {distTo, azTo, atDA, planeFrame, llEN} = GD, {segInt, pinp, lerpLL, ringGrid} = GM;",
  "let pat = {A: null, B: null, C: null, align: 0}, boundary = [], boundaryHoles = [], boundaryClosed = false, center = {lat: 43, lon: -70.7};",
  // BOUNDED, as every check before the switch (2026-10-16) assumed - 8 drives PATTERN
  "let surveyBounded = true;",
  "let patOnly = null; let patOutlineLowM = null, patOnlySig = null, patPlanBSay = ''; const planBDrawingCheck = () => false;",                         // (a Plan B's lines - the survey window phase 3: none here)
  decl("MAX_SURVEY_LINES"), decl("AREA_EDGE_M"), decl("AREA_SLIVER_M"),
  grab("surveyPattern"), grab("areaPattern"), grab("clipToPoly"), grab("boundaryActive"), grab("currentPattern"),
  grab("planRef"), grab("patSourceLines"), grab("patSourceAll"), grab("patOnlyIdx"),
  "let areaGridMemo = null;", grab("areaRingGrid"), "let areaHoleMemo = null;", grab("areaHoleGrids"),
  "return {surveyPattern, set: (o) => { if (o.pat) pat = o.pat; if (o.boundary) { boundary = o.boundary; boundaryClosed = o.boundary.length >= 3; }",
  "                                   if (o.bounded !== undefined) surveyBounded = o.bounded; if (o.holes) boundaryHoles = o.holes; },",
  "        poke: (i, ll) => { boundary[i] = ll; },",                 // a corner dragged: the page's own in-place edit
  "        memo: () => areaGridMemo, ringGridAt: (ref) => areaRingGrid(ref),",
  "        lines: () => patSourceLines(), sp: () => currentPattern(),",
  "        holeGrids: (ref) => areaHoleGrids(ref), ref: () => planRef(), clip: clipToPoly};",
].join("\n"))(GD, gm || GM);

// a plane about a reference point off Portsmouth, meters east / north
const REF = { lat: 43.06, lon: -70.70 };
const fr = GD.planeFrame(REF);
const LL = (e, n) => fr.fromEN(e, n), EN = (p) => fr.toEN(p);
const RECT = [LL(0, 0), LL(1000, 0), LL(1000, 600), LL(0, 600)];                       // 1000 x 600 m
const ELL = [LL(0, 0), LL(1000, 0), LL(1000, 300), LL(400, 300), LL(400, 600), LL(0, 600)];   // an L, notch NE
// the operator's first pattern: A near the boundary's SW corner, B inside it, lines north-south
const A0 = LL(100, 100), B0 = LL(500, 400);
const patAt = (brg, spacing, align) => ({ A: A0, B: B0, C: GD.atDA(A0, spacing, brg + 90), align: align || 0 });

// distance from an EN point to a segment
const dSeg = (p, a, b) => {
  const dx = b.e - a.e, dy = b.n - a.n, L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p.e - a.e) * dx + (p.n - a.n) * dy) / L2)) : 0;
  return Math.hypot(p.e - a.e - t * dx, p.n - a.n - t * dy);
};
const ringEN = (ring) => ring.map(EN);
const inRing = (p, r) => GM.pinp(p, r);
const toEdge = (p, r) => { let m = Infinity; for (let i = 0, j = r.length - 1; i < r.length; j = i++) m = Math.min(m, dSeg(p, r[j], r[i])); return m; };
// the farthest any point of the area (a 10 m grid), at least `inset` m inside its boundary, is from a line.
// ⚠ "FULL" IS TWO BOUNDS, NOT ONE. Inside, every point is within HALF a spacing of a line. Along an edge the lines are
// not parallel to, they meet it at staggered points, and the strip between the edge and the nearest line still inside
// it is up to a WHOLE spacing wide - true of any set of parallel lines over any such edge, not of this code - so there
// the bound is one spacing. (Near a vertex sharper than a right angle there may be no line at all; those are not
// asserted here.)
function worstGap(lines, ring, inset) {
  const r = ringEN(ring), segs = lines.map((l) => [EN(l[0]), EN(l[1])]);
  let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
  for (const q of r) { e0 = Math.min(e0, q.e); e1 = Math.max(e1, q.e); n0 = Math.min(n0, q.n); n1 = Math.max(n1, q.n); }
  let worst = 0, at = null;
  for (let e = e0 + 1; e < e1; e += 10) for (let n = n0 + 1; n < n1; n += 10) {
    const p = { e, n };
    if (!inRing(p, r) || toEdge(p, r) < (inset || 0)) continue;
    let d = Infinity; for (const s of segs) d = Math.min(d, dSeg(p, s[0], s[1]));
    if (d > worst) { worst = d; at = p; }
  }
  return { worst, at };
}
const endsOnBoundary = (lines, ring) => { const r = ringEN(ring); let worst = 0;
  for (const l of lines) for (const p of l) worst = Math.max(worst, toEdge(EN(p), r)); return worst; };

console.log("A closed boundary stays full of survey lines, end to end, at any bearing and spacing:");

// ── 1-2. FULL, AND END TO END, AT EVERY BEARING AND SPACING ───────────────────────────────────────────────────────
{
  const W = world();
  W.set({ boundary: RECT });
  let worst = { ratio: 0 }, inner = { ratio: 0 }, endWorst = 0, n = 0;
  for (const spacing of [25, 50, 80, 130]) {
    for (let brg = 0; brg < 180; brg += 5) for (const al of [0, 1, 2]) {   // start, center, finish
      W.set({ pat: patAt(brg, spacing, al) });
      const lines = W.lines(), g = worstGap(lines, RECT, 0), gi = worstGap(lines, RECT, spacing);
      const ratio = (g.worst - 0.1) / spacing, ri = (gi.worst - 0.1) / (spacing / 2);
      if (ratio > worst.ratio) worst = { ratio, brg, spacing, gap: g.worst, lines: lines.length };
      if (ri > inner.ratio) inner = { ratio: ri, brg, spacing, gap: gi.worst };
      endWorst = Math.max(endWorst, endsOnBoundary(lines, RECT));
      n++;
    }
  }
  // CONTROL: the old way at 45 degrees - the A-B box's lines, clipped to the boundary
  const old = World0();
  check("1. FULL AT EVERY BEARING AND SPACING: every point of the boundary is within a spacing of a line, and every point "
        + "a spacing or more inside it within HALF a spacing - " + n + " cases, 0-175 deg in 5 deg steps at 25, 50, 80 and "
        + "130 m, each alignment - where the old way (the A-B box's lines clipped to the boundary) left points hundreds of meters from any line",
        () => worst.ratio <= 1 && inner.ratio <= 1 && old.gap > 4 * 25,
        () => "worst anywhere " + (worst.gap != null ? worst.gap.toFixed(2) + " m at " + worst.brg + " deg, " + worst.spacing + " m spacing" : "within")
            + "; worst inside " + (inner.gap != null ? inner.gap.toFixed(2) + " m at " + inner.brg + " deg, " + inner.spacing + " m" : "within")
            + "; the old way at 45 deg, 25 m: " + old.gap.toFixed(0) + " m from the nearest line (" + old.lines + " lines)");
  check("2. END TO END: every line's two ends lie on the boundary",
        () => endWorst < 0.5,
        () => "farthest end from the boundary " + endWorst.toFixed(3) + " m");
}
// the old way, rebuilt from the same page functions: the A-B box's pattern (no area) clipped to the boundary
function World0() {
  const W = world();
  const sp = W.surveyPattern(A0, B0, GD.atDA(A0, 25, 45 + 90), 1);       // no area: the box's lines
  const ref = REF, ring = RECT.map((p) => GD.llEN(p.lat, p.lon, ref));
  const clip = new Function("GD", "GM", "const {llEN} = GD, {segInt, pinp, lerpLL} = GM;\n" + grab("clipToPoly") + "\nreturn clipToPoly;")(GD, GM);
  const lines = []; sp.lines.forEach((l) => clip(l[0], l[1], ring, ref).forEach((s) => lines.push(s)));
  return { gap: worstGap(lines, RECT, 0).worst, lines: lines.length };
}

// ── 3. THE PATTERN IS STILL THE PATTERN ───────────────────────────────────────────────────────────────────────────
{
  const W = world();
  W.set({ boundary: RECT, pat: patAt(30, 50, 0) });
  const sp = W.sp(), L = sp.lines.map((l) => [EN(l[0]), EN(l[1])]);
  const brg = (a, b) => (Math.atan2(b.e - a.e, b.n - a.n) * 180 / Math.PI + 360) % 360;
  const across = (k) => { const a = L[k][0], b = L[k][1], p = L[k + 1][0], u = { e: (b.e - a.e), n: (b.n - a.n) }, m = Math.hypot(u.e, u.n);
    return Math.abs(((p.e - a.e) * u.n - (p.n - a.n) * u.e) / m); };
  const gaps = L.slice(0, -1).map((_, k) => across(k));
  const legs = L.map((l) => brg(l[0], l[1]));
  // (tolerances for two flat frames - the pattern's at A, this test's at REF - which differ by ~0.1% over a kilometer)
  const alternate = legs.every((b, k) => k === 0 || Math.abs((((b - legs[k - 1]) % 360) + 360) % 360 - 180) < 0.05);
  // the start: A's side (the first line nearer A than the last) and A's end (line 0 runs away from A's end)
  const a = EN(A0), d0 = dSeg(a, L[0][0], L[0][1]) , dN = dSeg(a, L[L.length - 1][0], L[L.length - 1][1]);
  const along0 = (L[0][1].e - L[0][0].e) * Math.sin(30 * Math.PI / 180) + (L[0][1].n - L[0][0].n) * Math.cos(30 * Math.PI / 180);
  check("3. THE PATTERN IS STILL THE PATTERN across the boundary: adjacent lines one spacing apart, the bearing reported as "
        + "typed, the legs alternating (boustrophedon), the first line on A's side and running from A's end",
        () => sp.area === true && gaps.every((g) => Math.abs(g - 50) < 0.1) && Math.abs(sp.direction - 30) < 1e-3 && alternate
              && d0 < dN && along0 > 0 && sp.count === L.length,
        () => "direction " + sp.direction + ", spacings " + [...new Set(gaps.map((g) => g.toFixed(3)))].join("/") + " m, "
            + L.length + " lines, alternating " + alternate + ", first line " + d0.toFixed(0) + " m from A, last " + dN.toFixed(0) + " m");
}

{
  // ALIGNMENT across the boundary: north-south lines at 70 m across a 1000 m width - 15 lines spanning 980 m, 20 m over.
  // Start: the 20 m on the far (east) side; center: 10 m each side; finish: on the near (west) side. (A flush line sits
  // AREA_EDGE_M, 5 cm, inside its edge.)
  const W = world();
  W.set({ boundary: RECT });
  const margins = [0, 1, 2].map((al) => { W.set({ pat: patAt(0, 70, al) });
    const xs = W.lines().map((l) => EN(l[0]).e).sort((a, b) => a - b); return [xs[0], 1000 - xs[xs.length - 1], xs.length]; });
  const near = (a, b) => Math.abs(a - b) < 0.2;
  check("3b. ... and ALIGNMENT puts the leftover where it always did: start - all of it on the far side from A (20 m "
        + "east); center - half each side; finish - all of it on A's side",
        () => margins.every((m) => m[2] === 15) && near(margins[0][0], 0.05) && near(margins[0][1], 20)
              && near(margins[1][0], 10) && near(margins[1][1], 10) && near(margins[2][0], 20) && near(margins[2][1], 0.05),
        () => margins.map((m, i) => ["start", "center", "finish"][i] + " " + m[0].toFixed(2) + " / " + m[1].toFixed(2) + " m (" + m[2] + " lines)").join("; "));
}

// ── 4. A CONCAVE BOUNDARY ─────────────────────────────────────────────────────────────────────────────────────────
{
  const W = world();
  W.set({ boundary: ELL });
  let worst = 0, inner = 0, endWorst = 0;
  for (let brg = 0; brg < 180; brg += 15) {
    W.set({ pat: patAt(brg, 40, 1) });
    const lines = W.lines();
    worst = Math.max(worst, worstGap(lines, ELL, 0).worst);
    inner = Math.max(inner, worstGap(lines, ELL, 40).worst);
    endWorst = Math.max(endWorst, endsOnBoundary(lines, ELL));
  }
  W.set({ pat: patAt(0, 40, 1) });
  const ns = W.lines(), sp0 = W.sp();
  check("4. A CONCAVE BOUNDARY (an L) is full too, at every bearing 0-165 deg, by the same two bounds, and end to end",
        () => worst <= 40 + 0.1 && inner <= 20 + 0.1 && endWorst < 0.5 && ns.length === sp0.count,
        () => "worst anywhere " + worst.toFixed(2) + " m (a spacing is 40), inside " + inner.toFixed(2) + " m (half is 20), farthest end "
            + endWorst.toFixed(3) + " m, " + ns.length + " north-south pieces from " + sp0.count + " lines");
  W.set({ pat: patAt(90, 40, 1) });
  const ew = W.lines(), sp1 = W.sp();
  // the L's north arm (x 0-400, y 300-600) and its east foot (x 0-1000, y 0-300): an east-west line in the foot spans
  // the whole 1000 m, one in the arm stops at x = 400 - each line one piece; a north-south line west of x = 400 runs
  // the full 600 m, east of it 300 m.
  const long = ew.filter((l) => GD.distTo(l[0], l[1]) > 900).length, short = ew.filter((l) => GD.distTo(l[0], l[1]) < 450).length;
  check("4b. ... east-west across the L: the lines in its foot run its whole 1000 m, the lines in its arm stop at its "
        + "inside corner (400 m) - nothing past the notch, nothing short of the wall",
        () => long + short === ew.length && long > 0 && short > 0,
        () => long + " lines across the foot, " + short + " across the arm, of " + ew.length + " (" + sp1.count + " laid)");
}

// ── 5. AN EDGE PARALLEL TO THE LINES, AND A POINTED VERTEX ────────────────────────────────────────────────────────
{
  const W = world();
  W.set({ boundary: RECT, pat: patAt(0, 50, 0) });              // lines north-south, start flush on the west edge
  const L = W.lines(), first = L[0], firstLen = GD.distTo(first[0], first[1]), firstE = EN(first[0]).e;
  const D = [LL(0, 300), LL(500, 0), LL(1000, 300), LL(500, 600)];   // a diamond: every vertex pointed
  W.set({ boundary: D });
  let shortest = Infinity;
  for (let brg = 0; brg < 180; brg += 15) { W.set({ pat: patAt(brg, 37, 0) }); for (const l of W.lines()) shortest = Math.min(shortest, GD.distTo(l[0], l[1])); }
  check("5. a boundary EDGE PARALLEL to the lines keeps its edge line - full length, a few centimeters inside it, not cut "
        + "to nothing or lost by rounding - and a POINTED vertex leaves no sliver of a line",
        () => Math.abs(firstLen - 600) < 0.5 && firstE > 0 && firstE < 0.2 && shortest >= 1,
        () => "edge line " + firstLen.toFixed(2) + " m long, " + (firstE * 100).toFixed(1) + " cm inside the west edge; shortest piece in the diamond "
            + shortest.toFixed(2) + " m");
}

// ── 6. NO BOUNDARY, AND THE CAP ───────────────────────────────────────────────────────────────────────────────────
{
  const W = world();
  const sp = W.surveyPattern(A0, B0, GD.atDA(A0, 50, 90), 0);   // north-south lines, the box 400 x 300 m
  const W2 = world(); W2.set({ boundary: RECT, pat: patAt(0, 1, 0) });
  const capped = W2.sp();
  check("6. with NO boundary the A-B box's pattern is as it was (8 lines across its 400 m, 300 m each); and across a "
        + "boundary the line cap still applies and says so",
        () => !sp.area && sp.count === 8 && Math.abs(sp.legLength - 300) < 0.5 && Math.abs(sp.width - 400) < 0.5
              && capped.capped && capped.count === +(/const MAX_SURVEY_LINES = (\d+);/.exec(H) || [])[1] && capped.wanted > capped.count,
        () => "box: " + sp.count + " lines, " + sp.legLength.toFixed(1) + " x " + sp.width.toFixed(1) + " m; at 1 m across the boundary "
            + capped.count + " of " + capped.wanted);
}

// ── 7. THE WIRING ─────────────────────────────────────────────────────────────────────────────────────────────────
{
  const W = world();
  W.set({ pat: patAt(45, 50, 1) });
  const open = W.sp();
  W.set({ boundary: RECT });
  const closed = W.sp();
  check("7. currentPattern lays the lines across the boundary only while one is closed (and the boundary, not the box, "
        + "sets the line length and width the card reads)",
        () => !open.area && closed.area === true && /surveyPattern\(pat\.A, pat\.B, pat\.C, pat\.align, boundaryActive\(\) \? boundary : null, pat\.defSp\)/.test(grab("currentPattern"))
              && Math.abs(closed.width - (1000 + 600) * Math.SQRT1_2) < 1 && Math.abs(closed.legLength - (1000 + 600) * Math.SQRT1_2) < 1,
        () => "open: " + open.count + " lines; closed: " + closed.count + " lines, " + closed.legLength.toFixed(0) + " x " + closed.width.toFixed(0) + " m");
}

// ── 8. PATTERN (Andy, 2026-10-16: "Otherwise, allow the unbounded survey pattern 3 point draw functionality") ────────
// The Survey tab's switch: in PATTERN a closed area is kept but not applied - the three clicks' box, unclipped, exactly
// what no area gives - and BOUNDED applies it again.
{
  const W = world(), N = world();
  W.set({ pat: patAt(45, 50, 1), boundary: RECT, bounded: false });
  N.set({ pat: patAt(45, 50, 1) });                          // no area at all
  const kept = W.sp(), none = N.sp(), kl = W.lines(), nl = N.lines();
  W.set({ bounded: true });
  const back = W.sp();
  const sameLines = kl.length === nl.length && kl.every((l, i) => GD.distTo(l[0], nl[i][0]) < 1e-6 && GD.distTo(l[1], nl[i][1]) < 1e-6);
  check("8. PATTERN: with an area closed but the switch on Pattern, the pattern is the three clicks' box - the same lines, "
        + "unclipped, as with no area at all; Bounded lays them across the area again",
        () => !kept.area && kept.count === none.count && sameLines && back.area === true
              && /return surveyBounded && boundaryClosed && boundary\.length >= 3;/.test(grab("boundaryActive")),
        () => "pattern: " + kept.count + " lines (no area: " + none.count + "), same " + sameLines + "; bounded: area " + back.area);
}

// ── 9. THE GRID OF THE AREA'S EDGES (2026-11-27, Andy's 5999-corner area) ─────────────────────────────────────────
// patSourceAll clips every line to the area on every redraw; geometry.js ringGrid files the edges so a line asks only
// those near it. It must be the FULL SCAN'S ANSWER EXACTLY - so it is asked where a grid is likeliest to drop an edge:
// rings on a lattice (corners sharing northings and eastings, runs of straight edges), lines laid ALONG their edges and
// THROUGH their corners, points ON their corners' northings; then the page's own clip, grid against no grid, bit for bit.
{
  let seed = 20261127;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const ri = (k) => Math.floor(rnd() * k);
  // a raster outline on a 10 m lattice: a stepped floor and a stepped roof, k columns wide
  const stairs = (k) => {
    const lo = [], hi = [];
    for (let i = 0; i <= k; i++) { lo.push(ri(5) * 10); hi.push(200 + ri(5) * 10); }
    const r = [];
    for (let i = 0; i < k; i++) { r.push({ e: i * 10, n: lo[i] }); r.push({ e: (i + 1) * 10, n: lo[i] }); }
    for (let i = k - 1; i >= 0; i--) { r.push({ e: (i + 1) * 10, n: hi[i] }); r.push({ e: i * 10, n: hi[i] }); }
    return r.filter((p, i) => i === 0 || p.e !== r[i - 1].e || p.n !== r[i - 1].n);
  };
  const star = (N) => Array.from({ length: N }, (_, i) => { const a = 2 * Math.PI * i / N, rr = 200 + 800 * rnd();
    return { e: 1000 + rr * Math.cos(a), n: 1000 + rr * Math.sin(a) }; });
  const fullTs = (a, b, r) => { const ts = []; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const t = GM.segInt(a, b, r[j], r[i]); if (t != null) ts.push(t); } return ts.sort((x, y) => x - y); };
  const gridTs = (a, b, r, g) => { const ts = []; g.edgesNear(a, b, (i, j) => { const t = GM.segInt(a, b, r[j], r[i]); if (t != null) ts.push(t); }); return ts.sort((x, y) => x - y); };
  let segs = 0, segBad = 0, pts = 0, ptBad = 0, firstBad = "";
  const rings = [];
  for (let k = 0; k < 40; k++) rings.push(stairs(2 + ri(60)));
  for (let k = 0; k < 20; k++) rings.push(star(3 + ri(400)));
  for (const r of rings) {
    const g = GM.ringGrid(r);
    const xs = r.map((p) => p.e), ys = r.map((p) => p.n);
    const lines = [];
    for (let q = 0; q < 60; q++) {
      const a = r[ri(r.length)], b = r[ri(r.length)];
      lines.push([a, b]);                                                                   // corner to corner
      const y = ys[ri(ys.length)], x = xs[ri(xs.length)];
      lines.push([{ e: Math.min(...xs) - 5, n: y }, { e: Math.max(...xs) + 5, n: y }]);    // along a corner's northing
      lines.push([{ e: x, n: Math.min(...ys) - 5 }, { e: x, n: Math.max(...ys) + 5 }]);    // along a corner's easting
      lines.push([{ e: -100 + 1400 * rnd(), n: -100 + 1400 * rnd() }, { e: -100 + 1400 * rnd(), n: -100 + 1400 * rnd() }]);
    }
    for (const [a, b] of lines) {
      segs++;
      const f = JSON.stringify(fullTs(a, b, r)), gg = JSON.stringify(gridTs(a, b, r, g));
      if (f !== gg) { segBad++; if (!firstBad) firstBad = "segment " + JSON.stringify([a, b]) + ": full " + f + ", grid " + gg; }
    }
    const probes = [];
    for (const p of r) { probes.push(p, { e: p.e + 3, n: p.n }, { e: p.e - 3, n: p.n }); }
    for (let q = 0; q < 200; q++) probes.push({ e: -100 + 1400 * rnd(), n: -100 + 1400 * rnd() });
    for (const p of probes) {
      pts++;
      if (GM.pinp(p, r) !== g.inside(p)) { ptBad++; if (!firstBad) firstBad = "point " + JSON.stringify(p) + ": pinp " + GM.pinp(p, r); }
    }
  }
  check("9. THE GRID OF THE AREA'S EDGES gives the full scan's answer exactly: the same crossings for every segment (corner "
        + "to corner, along a corner's northing and easting, at random) and the same inside for every point (on and beside "
        + "the corners, at random), over 40 lattice rings and 20 stars",
        () => segs > 10000 && pts > 10000 && segBad === 0 && ptBad === 0,
        () => segs + " segments (" + segBad + " differ), " + pts + " points (" + ptBad + " differ)" + (firstBad ? "; first: " + firstBad : ""));

  // the page's clip itself: patSourceLines with the grid against the same functions with no grid (the full scan)
  const NOGRID = Object.assign({}, GM, { ringGrid: () => null });
  const winding = (N) => Array.from({ length: N }, (_, i) => { const a = 2 * Math.PI * i / N, w = 1 + 0.05 * Math.sin(37 * a) + 0.03 * Math.sin(131 * a);
    return LL(1500 + 1500 * w * Math.cos(a), 1000 + 1000 * w * Math.sin(a)); });
  const BIG = winding(6000);
  let cases = 0, diff = 0, pieces = 0, at = "";
  for (const area of [RECT, ELL, BIG]) {
    const Wg = world(), Wf = world(NOGRID);
    Wg.set({ boundary: area }); Wf.set({ boundary: area });
    for (let brg = 0; brg < 180; brg += 20) for (const spc of [9, 40]) {
      const p = { A: LL(100, 100), B: LL(900, 500), C: GD.atDA(LL(100, 100), spc, brg + 90), align: 1 };
      Wg.set({ pat: p }); Wf.set({ pat: p });
      const a = JSON.stringify(Wg.lines()), b = JSON.stringify(Wf.lines());
      cases++; pieces += JSON.parse(a).length;
      if (a !== b) { diff++; if (!at) at = area.length + " corners at " + brg + " deg, " + spc + " m"; }
    }
  }
  check("9b. ... and the page's clip (patSourceLines) is the same with the grid as without it, bit for bit - a rectangle, "
        + "the L and a winding 6000-corner area, 0-160 deg at 9 and 40 m",
        () => cases === 54 && diff === 0 && pieces > 1000,
        () => cases + " drawings, " + pieces + " pieces, " + diff + " differ" + (at ? " (first: " + at + ")" : ""));

  // ... and it asks only the edges near a line: on the 6000-corner area, the edges handed over a line are a few percent
  const ringBig = BIG.map((p) => GD.llEN(p.lat, p.lon, REF)), gBig = GM.ringGrid(ringBig);
  const Wl = world(); Wl.set({ boundary: BIG, pat: { A: LL(100, 100), B: LL(900, 500), C: GD.atDA(LL(100, 100), 9, 120), align: 1 } });
  const laid = Wl.sp().lines.map((l) => [GD.llEN(l[0].lat, l[0].lon, REF), GD.llEN(l[1].lat, l[1].lon, REF)]);
  let asked = 0;
  for (const [a, b] of laid) gBig.edgesNear(a, b, () => { asked++; });
  const t0 = process.hrtime.bigint(); Wl.lines(); const msGrid = Number(process.hrtime.bigint() - t0) / 1e6;
  const Wn = world(NOGRID); Wn.set({ boundary: BIG, pat: { A: LL(100, 100), B: LL(900, 500), C: GD.atDA(LL(100, 100), 9, 120), align: 1 } });
  const t1 = process.hrtime.bigint(); Wn.lines(); const msFull = Number(process.hrtime.bigint() - t1) / 1e6;
  // ... and the grid KEPT between redraws (areaRingGrid) is handed back only for the same area: a corner moved IN PLACE
  // (the page's drag is `boundary[i] = ll`) files it again, so the lines are a fresh drawing's of the moved area
  {
    const Wm = world(), pat9 = { A: LL(100, 100), B: LL(900, 500), C: GD.atDA(LL(100, 100), 40, 90), align: 1 };
    const area = RECT.slice();
    Wm.set({ boundary: area, pat: pat9 });
    Wm.lines(); const m1 = Wm.memo(); Wm.lines(); const kept = Wm.memo() === m1;
    Wm.poke(2, LL(1000, 420));                                     // the NE corner pulled 180 m south, in place
    const moved = JSON.stringify(Wm.lines()), rebuilt = Wm.memo() !== m1;
    const Wfresh = world(); Wfresh.set({ boundary: [RECT[0], RECT[1], LL(1000, 420), RECT[3]], pat: pat9 });
    const fresh = JSON.stringify(Wfresh.lines());
    check("9c. ... the grid kept between redraws is handed back for the same area only: a corner moved in place files it "
          + "again, and the lines are a fresh drawing's of the moved area",
          () => kept && rebuilt && moved === fresh,
          () => "kept for the same area " + kept + "; filed again after the move " + rebuilt + "; lines as a fresh drawing's " + (moved === fresh));
    // ... the memo asked directly (the review of 2026-11-27: a memo keyed on latitude alone, or on the reference's
    // latitude alone, passed 9c): a corner moved DUE EAST, and the reference moved due east alone, each file it again -
    // its plane ring the one a fresh read of that area about that reference gives
    const Wk = world(); Wk.set({ boundary: RECT.slice(), pat: pat9 });
    const r0 = { lat: 43.06, lon: -70.70 }, k0 = Wk.ringGridAt(r0), kSame = Wk.ringGridAt({ lat: r0.lat, lon: r0.lon }) === k0;
    const east = LL(1300, 600); Wk.poke(2, { lat: RECT[2].lat, lon: east.lon });            // the NE corner, east only
    const k1 = Wk.ringGridAt(r0), kEast = k1 !== k0 && k1.ring[2].e > k0.ring[2].e + 299;
    const r1 = { lat: r0.lat, lon: r0.lon + 0.01 }, k2 = Wk.ringGridAt(r1);
    const kRef = k2 !== k1 && Math.abs(k2.ring[0].e - GD.llEN(RECT[0].lat, RECT[0].lon, r1).e) < 1e-9
                 && Math.abs(k2.ring[0].e - k1.ring[0].e) > 700;
    check("9c-b. ... and asked directly: the same area about the same reference is handed back; a corner moved DUE EAST "
          + "(its latitude unchanged) files it again, and so does the reference moved due east alone - each ring the "
          + "area's about that reference",
          () => kSame && kEast && kRef,
          () => "same " + kSame + "; corner east " + kEast + " (" + (k1.ring[2].e - k0.ring[2].e).toFixed(1) + " m); reference east "
              + kRef + " (" + (k2.ring[0].e - k1.ring[0].e).toFixed(1) + " m)");
  }
  check("9d. ... asking only the edges near each line: on the 6000-corner area a line is handed under 5% of its edges",
        () => laid.length > 100 && asked / laid.length < 0.05 * ringBig.length,
        () => laid.length + " lines, " + (asked / laid.length).toFixed(0) + " edges a line of " + ringBig.length
            + "; the clip " + msGrid.toFixed(1) + " ms with the grid, " + msFull.toFixed(1) + " ms scanning every edge (not asserted)");
}

// ── 10. AN AREA'S HOLES CUT ITS LINES (2026-12-11) ───────────────────────────────────────────────────────────────────
{
  const HOLE = [LL(400, 200), LL(600, 200), LL(600, 400), LL(400, 400)];          // 200 x 200 m, in the middle
  const NEAR = [LL(700, 100), LL(900, 100), LL(900, 599.5), LL(700, 599.5)];      // its north edge 0.5 m short of the area's
  const Wn = world(), Wh = world();
  Wn.set({ boundary: RECT }); Wh.set({ boundary: RECT, holes: [HOLE, NEAR] });
  const p0 = patAt(0, 20);
  Wn.set({ pat: p0 }); Wh.set({ pat: p0 });
  const plain = Wn.lines(), cut = Wh.lines();
  // each line by its east (to the centimeter): its pieces' extents north, and the pieces themselves
  const byE = (ls) => { const m = new Map();
    for (const l of ls) { const a = EN(l[0]), b = EN(l[1]), k = Math.round((a.e + b.e) / 2 * 100);
      if (!m.has(k)) m.set(k, []); m.get(k).push({ s: Math.min(a.n, b.n), n: Math.max(a.n, b.n), l }); }
    for (const v of m.values()) v.sort((x, y) => x.s - y.s);
    return m; };
  const P = byE(plain), C = byE(cut);
  let crossH = 0, crossN = 0, clear = 0, clearSame = 0;
  const bad = [];
  for (const [k, segs] of P) {
    const e = k / 100, got = C.get(k) || [], n0 = segs[0].s, n1 = segs[segs.length - 1].n;
    let want;
    if (e > 400 && e < 600) { crossH++; want = [[n0, 200], [400, n1]]; }
    else if (e > 700 && e < 900) { crossN++; want = [[n0, 100]]; }            // the 0.5 m north of it: a sliver, dropped
    else { clear++; want = segs.map((x) => [x.s, x.n]); }
    const ok = got.length === want.length && got.every((g, i) => Math.abs(g.s - want[i][0]) < 0.01 && Math.abs(g.n - want[i][1]) < 0.01);
    if (!ok && bad.length < 3) bad.push(e.toFixed(1) + " m east: " + JSON.stringify(got.map((g) => [+g.s.toFixed(2), +g.n.toFixed(2)])));
    if (ok && !(e > 400 && e < 600) && !(e > 700 && e < 900) && JSON.stringify(got.map((g) => g.l)) === JSON.stringify(segs.map((x) => x.l))) clearSame++;
  }
  const short = cut.filter((l) => GD.distTo(l[0], l[1]) < 1).length;
  check("10. AN AREA'S HOLES CUT ITS LINES: north-south lines over a 200 m hole are cut at its south and north edges to the "
        + "centimeter, both pieces kept; a hole 0.5 m short of the area's edge leaves no sliver north of it; every line clear "
        + "of the holes is the line with no holes, end for end",
        () => crossH === 10 && crossN === 10 && clear > 20 && clearSame === clear && bad.length === 0 && short === 0
              && C.size === P.size,
        () => crossH + " lines over the hole, " + crossN + " over the one by the edge, " + clear + " clear (" + clearSame
              + " the same, end for end); pieces under 1 m: " + short + (bad.length ? "; wrong: " + bad.join(" | ") : ""));

  // 10b. at 30 degrees over two holes: every piece outside both, and the length cut from each line its run inside them -
  // worked out here by clipping each plain line to each hole's square directly (Liang-Barsky), apart from the page's clip
  const H2 = [LL(150, 350), LL(300, 350), LL(300, 500), LL(150, 500)];
  const Wb = world(), Wq = world();
  Wb.set({ boundary: RECT }); Wq.set({ boundary: RECT, holes: [HOLE, H2] });
  const p30 = patAt(30, 15);
  Wb.set({ pat: p30 }); Wq.set({ pat: p30 });
  const box = (r) => { const q = ringEN(r); return { e0: Math.min(...q.map((x) => x.e)), e1: Math.max(...q.map((x) => x.e)),
                                                      n0: Math.min(...q.map((x) => x.n)), n1: Math.max(...q.map((x) => x.n)) }; };
  const boxes = [box(HOLE), box(H2)];
  const runIn = (a, b, bx) => {            // the length of a->b (EN) inside an axis-aligned box
    let t0 = 0, t1 = 1; const dx = b.e - a.e, dy = b.n - a.n;
    for (const [pp, qq] of [[-dx, a.e - bx.e0], [dx, bx.e1 - a.e], [-dy, a.n - bx.n0], [dy, bx.n1 - a.n]]) {
      if (pp === 0) { if (qq < 0) return 0; continue; }
      const r = qq / pp; if (pp < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r);
    }
    return t1 > t0 ? (t1 - t0) * Math.hypot(dx, dy) : 0; };
  const lenOf = (ls) => ls.reduce((t, l) => t + GD.distTo(l[0], l[1]), 0);
  const plainB = Wb.lines(), cutB = Wq.lines();
  let inHole = 0;
  for (const l of cutB) { const a = EN(l[0]), b = EN(l[1]), m = { e: (a.e + b.e) / 2, n: (a.n + b.n) / 2 };
    if (boxes.some((bx) => m.e > bx.e0 && m.e < bx.e1 && m.n > bx.n0 && m.n < bx.n1)) inHole++; }
  const want = lenOf(plainB) - plainB.reduce((t, l) => t + boxes.reduce((u, bx) => u + runIn(EN(l[0]), EN(l[1]), bx), 0), 0);
  const got = lenOf(cutB);
  check("10b. ... at 30 degrees over two holes: no piece lies in either, and the length the holes cut from the lines is "
        + "their run inside them, worked out apart from the page's clip (to a meter in " + Math.round(want) + ")",
        () => inHole === 0 && Math.abs(got - want) < 1 && cutB.length > plainB.length,
        () => inHole + " pieces in a hole; length " + got.toFixed(2) + " m, wanted " + want.toFixed(2) + " m; " + plainB.length
              + " lines, " + cutB.length + " pieces");

  // 10c. the clip's two halves: for segments at random over the hole and the L, the pieces outside and inside lie end to end
  const ref = Wh.ref(), rnd = ((x) => () => (x = (x * 16807) % 2147483647) / 2147483647)(7);
  let segs = 0, split = 0, worst = 0;
  for (const ring of [HOLE, ELL]) {
    const rEN = ringEN(ring);
    for (let i = 0; i < 100; i++) {
      const a = LL(-100 + 1200 * rnd(), -100 + 800 * rnd()), b = LL(-100 + 1200 * rnd(), -100 + 800 * rnd());
      const pcs = Wh.clip(a, b, rEN, ref, null).map((q) => [q, 1]).concat(Wh.clip(a, b, rEN, ref, null, true).map((q) => [q, 0]));
      const along = (p) => { const u = EN(a), v = EN(b), q = EN(p); return ((q.e - u.e) * (v.e - u.e) + (q.n - u.n) * (v.n - u.n)) / ((v.e - u.e) ** 2 + (v.n - u.n) ** 2); };
      pcs.sort((x, y) => along(x[0][0]) - along(y[0][0]));
      let t = 0, ok = pcs.length > 0;
      for (const [q] of pcs) { worst = Math.max(worst, Math.abs(along(q[0]) - t)); t = along(q[1]); }
      worst = Math.max(worst, Math.abs(t - 1));
      segs++; if (ok && pcs.some((x) => x[1]) && pcs.some((x) => !x[1])) split++;
    }
  }
  check("10c. ... the clip's pieces OUTSIDE a ring and its pieces inside lie end to end along any segment, from its start "
        + "to its end - 200 at random over the hole and the L",
        () => segs === 200 && split > 50 && worst < 1e-9,
        () => segs + " segments, " + split + " cut both ways; worst gap or overlap " + worst.toExponential(2) + " of a segment");

  // 10d. the holes' grids, kept while the holes and the reference are the same
  const g1 = Wh.holeGrids(ref), g2 = Wh.holeGrids(ref);
  Wh.set({ holes: [HOLE] });
  const g3 = Wh.holeGrids(ref), g4 = Wh.holeGrids({ lat: ref.lat + 0.001, lon: ref.lon });
  check("10d. ... the holes' grids are kept while the holes and the reference are the same, and filed again for other holes "
        + "or another reference",
        () => g1 === g2 && g1.length === 2 && g3 !== g1 && g3.length === 1 && g4 !== g3,
        () => "same " + (g1 === g2) + "; new holes " + (g3 !== g1) + " (" + g3.length + "); new reference " + (g4 !== g3));
}

// ── 11. A CLICK ON THE FIRST CORNER CLOSES THE AREA (2026-12-14) ─────────────────────────────────────
// The page's own mousedown, mousemove and mouseup, lifted whole and driven press by press over the real projection and
// the page's own closeBoundary and seed. What is stubbed is what a click on open chart never reaches.
const listener = (target, type) => {
  const start = H.indexOf(target + '.addEventListener("' + type + '"');
  if (start < 0) throw new Error("no " + target + " " + type + " listener (renamed?)");
  const open = H.indexOf("{", H.indexOf("=>", start));
  let k = open, depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return "function(e)" + H.slice(open, k + 1);
};
const chart = () => {
  const st = /let boundaryClosed = false, boundDrag = null[^;]*;/.exec(H);
  if (!st) throw new Error("the area's state declaration is gone (renamed?)");
  const W = new Function("GD", "GM", [
    "const {distTo, azTo, atDA, planeFrame, llEN, worldPx, worldToLatLon} = GD, {segInt, pinp, lerpLL, ringGrid} = GM;",
    "let pat = {A: null, B: null, C: null, align: 0}, boundary = [], boundaryHoles = [], center = {lat: 43.06, lon: -70.7}, zoom = 15;",
    st[0], "let surveyBounded = true, patClip = null, mode = 'bound', asks = [], hint = {textContent: ''};",
    "let patOnly = null, patOutlineLowM = null, patOnlySig = null, patPlanBSay = ''; const planBDrawingCheck = () => false;",
    "let dragging = false, last = null, downAt = null, wpDrag = null, patDrag = null, patMoveLast = null, searchDrag = false,",
    "    roseDrag = null, rosePos = null, measPend = null, slew = null, follow = false;",
    "const mission = {lines: [], waypoints: []}, nop = () => {}, mapEl = {clientWidth: 1200, clientHeight: 800, style: {},",
    "  classList: {add: nop, remove: nop}, getBoundingClientRect: () => ({left: 40, top: 30})};",
    "const $ = (id) => id === '#bnd_hint' ? hint : {textContent: '', style: {}};",
    "const roseAt = () => false, updateLineTip = nop, updateAisTip = nop, updateRoseTip = nop, fmtLL = () => '', setFollow = nop, renderSoon = nop,",
    "      render = nop, pathRender = nop, updatePatReadout = nop, saveMission = nop, depthSpacingAsk = (w) => { asks.push(w); };",
    decl("MAX_SURVEY_LINES"), decl("AREA_EDGE_M"), decl("AREA_SLIVER_M"),
    ["viewSize", "originPx", "surveyPattern", "areaPattern", "clipToPoly", "boundaryActive", "currentPattern", "planRef",
     "patSourceLines", "patSourceAll", "patOnlyIdx", "boundHandleAt", "closeBoundary", "seedPatternFromBoundary",
     "spacingNowM", "spacingIsDefault", "fitDefaultSpacing"].map(grab).join("\n"),
    "let spFit = null, areaGridMemo = null, areaHoleMemo = null;", grab("areaRingGrid"), grab("areaHoleGrids"),
    "const down = " + listener("mapEl", "mousedown") + ", move = " + listener("window", "mousemove") + ", up = " + listener("window", "mouseup") + ";",
    "const ev = (x, y) => ({clientX: x, clientY: y, button: 0, shiftKey: false});",
    "return {ring: () => boundary.map(p => ({lat: p.lat, lon: p.lon})), closed: () => boundaryClosed, idle: () => boundDrag === null && downAt === null,",
    "        active: () => boundaryActive(), lines: () => patSourceLines(), hint: () => hint.textContent, asks: () => asks.slice(),",
    "        at: (i) => { const s = worldPx(boundary[i].lat, boundary[i].lon, zoom), o = originPx(); return [s.x - o.x + 40, s.y - o.y + 30]; },",
    // a press, the pointer through each point in turn, and the release at the last of them
    "        go: (...pts) => { down(ev(...pts[0])); pts.slice(1).forEach(p => move(ev(...p))); up(ev(...pts[pts.length - 1])); }};",
  ].join("\n"))(GD, GM);
  W.corners = (...pts) => { pts.forEach((p) => W.go(p)); return W; };
  return W;
};
const SQ = [[300, 250], [600, 250], [600, 450], [300, 450]];            // a 300 x 200 px area on the chart
const pxOff = (W, i, p) => { const q = W.at(i); return Math.hypot(q[0] - p[0], q[1] - p[1]); };
{
  const W = chart().corners(...SQ);
  const open = W.closed(), n0 = W.ring().length, was = JSON.stringify(W.ring());
  W.go(SQ[0]);
  const L = W.lines(), r = ringEN(W.ring()), out = L.filter((l) => l.some((p) => !GM.pinp(EN(p), r) && toEdge(EN(p), r) > 0.5)).length;
  check("11. A CLICK ON THE FIRST CORNER CLOSES THE AREA: four corners clicked, then the first again - the area is closed on "
        + "those four corners, the card says so, and its lines are laid, every one inside it",
        () => !open && n0 === 4 && W.closed() && W.active() && JSON.stringify(W.ring()) === was && L.length > 10 && out === 0
              && /^Area set\./.test(W.hint()) && W.asks().includes("area") && W.idle(),
        () => "closed " + W.closed() + ", " + W.ring().length + " corners (" + n0 + " before), " + L.length + " lines, " + out + " outside; \""
              + W.hint() + "\"");
}
{
  // a hand is not still: pressed 8 px off the corner, 5 px of travel before the release - the click of every other mode
  const W = chart().corners(...SQ.slice(0, 3)), was = JSON.stringify(W.ring());
  W.go([308, 250], [306, 248], [305, 246]);
  const tri = W.closed() && JSON.stringify(W.ring()) === was;
  // just past the corner's grab (11 px) and inside the closing reach (12 px)
  const E = chart().corners(...SQ), wasE = JSON.stringify(E.ring());
  E.go([288.5, 250]);
  check("11b. ... three corners are enough, and the click need not be exact: pressed 8 px off the corner and released 5 px on, "
        + "or pressed 11.5 px off it, it closes with every corner where it was placed",
        () => tri && E.closed() && JSON.stringify(E.ring()) === wasE,
        () => "8 px off, 5 px of travel: closed " + W.closed() + ", corners kept " + (JSON.stringify(W.ring()) === was)
              + "; 11.5 px off: closed " + E.closed() + ", " + E.ring().length + " corners");
}
{
  const W = chart().corners(...SQ), others = JSON.stringify(W.ring().slice(1));
  W.go([300, 250], [280, 230], [240, 200]);                                // the first corner dragged off
  const moved = !W.closed() && pxOff(W, 0, [240, 200]) < 0.01 && JSON.stringify(W.ring().slice(1)) === others && W.ring().length === 4
                && W.asks().join() === "moved";                            // ... and its water is read again
  W.go([240, 200], [244, 204], [246, 200]);                                // 6 px: a drag, as everywhere on this chart
  const six = !W.closed() && pxOff(W, 0, [246, 200]) < 0.01;
  W.go([246, 200]);                                                        // and a click where it stands now
  const then = W.closed() && pxOff(W, 0, [246, 200]) < 0.01;
  W.go([246, 200], [300, 260]);                                            // closed, it is still a corner to drag
  check("11c. ... a DRAG of the first corner still moves it and closes nothing - 6 px is a drag - and a click on it where it "
        + "stands now closes; closed, it is dragged as before",
        () => moved && six && then && W.closed() && pxOff(W, 0, [300, 260]) < 0.01,
        () => "dragged " + moved + ", 6 px " + six + ", then closed " + then + ", dragged closed " + (pxOff(W, 0, [300, 260]) < 0.01));
}
{
  const W = chart().corners(...SQ), was = JSON.stringify(W.ring());
  W.go(SQ[2]);                                                             // a click on another corner
  const other = !W.closed() && JSON.stringify(W.ring()) === was;
  const T = chart().corners(...SQ.slice(0, 2)), wasT = JSON.stringify(T.ring());
  T.go(SQ[0]);                                                             // two corners are no area
  const two = !T.closed() && JSON.stringify(T.ring()) === wasT && T.idle();
  W.go(SQ[0]);
  const asked = W.asks().filter((a) => a === "area").length;
  W.go(SQ[0]);                                                             // a double click: the second is on a closed area
  check("11d. ... only the FIRST corner closes it, and only an area of three or more: a click on another corner, or on the "
        + "first of two, leaves it open with its corners as they were; a second click on a closed area closes nothing again",
        () => other && two && W.closed() && JSON.stringify(W.ring()) === was && W.asks().filter((a) => a === "area").length === asked,
        () => "another corner: open " + other + "; two corners: open " + two + "; closed twice over: " + (W.asks().filter((a) => a === "area").length !== asked));
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
