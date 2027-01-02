// tests/local_tracks.js - LOCAL TRACKS (2026-12-03).
//
// Andy, after his RTH down the Piscataqua from Adams Point to New Castle: "on the RTH GOTO the ASV cleaved VERY close to
// Henderson Point on the left side of the channel ALMOST to the shoreline. It should have arced through the turn on the
// right side as it does throughout the rest of the mission. There is some issue with this particular geometry." And: "It
// may be that every harbor/channel/river/etc will require a specific non-standard awareness of a particular feature so
// that the general behavior we seek is followed."
//
// WHAT WAS WRONG: the bend at Henderson Point is so sharp that the line from green 11 to green 9 runs along the point's
// shore and red 10 stands on the point, so every lane built from the marks rode the inside of the bend (the marks' pass
// took her search's route from 34 m off the shore to 9 m). static/js/localtracks.js: a table of tracks, each drawn by hand
// in one direction past one feature; passage.js planNogoRoute, last of its stages on a passage, replaces the stretch of the
// finished route that runs past the feature in the track's direction with the track - where the track is clear at the
// clearance the leg was found at, turns her no more than MAX_TURN_DEG at the joins, leaves no mark wrong (nor an offshore
// mark inside its berth) that the route kept, and lies in the water the chart was read over. Otherwise the route stands
// and the plan says why (plan.tracks; trackWhy on the Intent card).
//
// HIS WATERS: the replay of his RTH over his chart (the Henderson Point track taken: 180 m off the point's land where the
// route had passed 8 m off, the rest of the route the same to the vertex, his outbound Go-To unchanged) is kept beside the
// work, not here - charts are not ours to commit. Here: a world of its own, and a test track bulging 200 m east of a
// north-bound route.
//
//   1    SPLICED: a passage north past the track takes it - the route before and after it as it was, the plan says so
//        (plan.tracks, how.tracks, laneHow's words);
//   2    NOT HER WAY: the same water south-bound is left exactly as planned, and nothing said;
//   3    ANOTHER WAY BETWEEN: a route that passes both ends of the track but goes another way between (beyond CORRIDOR_M)
//        is left; one that keeps within the corridor is spliced, its vertices outside the stretch kept;
//   4    BLOCKED: a track through land is refused "blocked" and the route stands; a track 15 m off land is taken at a
//        5 m clearance and refused at 20 m (planNogoRoute asks it at the clearance THE LEG WAS FOUND AT: 6c);
//   4b   ... EACH LEG ASKED WHOLE: a pile that stands between two of the points asked, inside the clearance of the
//        leg, is refused "blocked" too;
//   5    TURN: a track whose join turns her more than MAX_TURN_DEG is refused "turn";
//   6    MARK / BERTH: a lateral mark the route kept on its proper hand and the track leaves wrong is refused "mark"; a
//        mark the route left wrong that the track keeps is no refusal; an offshore mark the track passes inside its
//        berth is refused "berth" (and taken where the berth holds);
//   7    UNREAD: a track within CHART_EDGE_M of the edge of the water the chart was read over is refused "unread", and
//        taken where the read reaches past it;
//   8    SHE STARTS OR ENDS ON IT: nothing to join from - left;
//   9    WHO ASKS: a passage; not a maneuver; `opts.localTracks === false` is the route with no track; the table's own
//        tracks (LOCAL_TRACKS) leave a route far from them as it was;
//   10   THE WORDS: trackWhy's lines (taken, refused - each reason worded), and the page's Intent card asking it;
//   11   THE TABLE: each track two points or more, ids unique, its own turns within MAX_TURN_DEG, and the Henderson Point
//        track where it was drawn - in the Piscataqua, seaward (west to east).
//
//   node tests/local_tracks.js      # exit 0 = pass, 1 = fail   (stdlib Node)

// --- crash guard: a throw outside a check() must still REPORT ------------------------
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
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const JS = (f) => path.join(APP, "static", "js", f);
const { V, nogo, sea } = require(JS("state.js"));
const { planeFrame } = require(JS("geodesy.js"));
const { buildKeepouts } = require(JS("chart.js"));
const K = require(JS("keepouts.js"));
const P = require(JS("passage.js"));
const R = require(JS("routing.js"));
const LT = require(JS("localtracks.js"));
const ASV_HTML = process.env.ASV_HTML || path.join(APP, "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const PSRC = fs.readFileSync(JS("passage.js"), "utf8").split("\r\n").join("\n");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? cond() : cond);
        note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + note + "]" : ""));
  if (!ok) fails++;
}
const f1 = (x) => (x == null ? "null" : x.toFixed(1));

// ── A WORLD OF ITS OWN: water 10-30 m deep, laid out in a local plane ────────────────────────────────────────────────
const ENF = { land: true, depth: true, haz: true, area: false, wreck: true, chan: true };
V.NOGO_MIN_DEPTH_M = 3.15; V.OPER_MIN_DEPTH_M = 4.0; V.NOGO_BUFFER_M = 5; V.AIR_DRAFT_M = 2.85; V.OVERHEAD_CLEARANCE_M = 1.0;
const GF = planeFrame({ lat: 44.0, lon: -69.0 });
const LLc = (e, n) => { const q = GF.fromEN(e, n); return [q.lon, q.lat]; };
const gll = (e, n) => { const q = GF.fromEN(e, n); return { lat: q.lat, lon: q.lon }; };
const en = (q) => GF.toEN(q);
const rect = (e0, n0, e1, n1) => [[LLc(e0, n0), LLc(e1, n0), LLc(e1, n1), LLc(e0, n1), LLc(e0, n0)]];
const area = (d1, d2, e0, n0, e1, n1) => ({ role: "depth_area", cls: "Depth_Area", props: { DRVAL1: d1, DRVAL2: d2 }, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
const land = (e0, n0, e1, n1) => ({ role: "land", cls: "Land_Area", props: {}, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
const SEA = area(10, 30, -20000, -20000, 20000, 20000);
const world = (feats) => { const was = sea.waterOffset; sea.waterOffset = 0;
  try { return buildKeepouts(GF, ENF, { min: 4.0, max: 0 }, [SEA, ...feats]); } finally { sea.waterOffset = was; } };
const onWorld = (ko, bbox = null) => Object.assign(nogo, { ready: true, frame: GF, ko, buffer: 5, bbox, unread: null, ais: null });
const SW = { OPEN_WATER: true, CHANNEL_FIRST: true, NATURAL_CHANNELS: true };
const withV = (fn) => { const was = { ...V }; Object.assign(V, SW); try { return fn(); } finally { Object.assign(V, was); } };
const plan = (ko, A, B, o = {}, bbox = null) => withV(() => { onWorld(ko, bbox); const r = P.planNogoRoute(A, B, { holdR: 20, setMs: 0, ...o });
  onWorld(ko); return r; });
// a track (frame meters) as the table holds one
const track = (id, pts) => ({ id, name: "test " + id, said: "the test way past " + id, pts: pts.map(([e, n]) => gll(e, n)) });
const TK = track("east bulge", [[0, -400], [150, -200], [200, 0], [150, 200], [0, 400]]);
const ENs = (route) => route.map(en);
const sameLL = (a, b) => a.length === b.length && a.every((p, i) => Math.abs(p.lat - b[i].lat) < 1e-9 && Math.abs(p.lon - b[i].lon) < 1e-9);
const sameEN = (pts, want, tol = 0.05) => pts.length === want.length && pts.every((p, i) => Math.hypot(p.e - want[i][0], p.n - want[i][1]) <= tol);
// (the planner lays a vertex every 65 m or so: said are their count and those off the line e = 0, where the track is)
const said = (r) => (r.error ? "ERROR " + r.error : "route " + r.route.length + " pts, off e = 0: "
  + (ENs(r.route).filter((p) => Math.abs(p.e) > 0.05).map((p) => "(" + f1(p.e) + "," + f1(p.n) + ")").join(" ") || "none")
  + " | tracks " + JSON.stringify(r.tracks ? { taken: r.tracks.taken.map((t) => t.id), refused: r.tracks.refused.map((t) => t.id + ":" + t.why) } : null));
const ltSaid = (lt) => "taken " + JSON.stringify(lt.taken.map((t) => t.id)) + ", refused " + JSON.stringify(lt.refused.map((t) => t.why))
  + ", route " + lt.route.map(en).map((p) => "(" + f1(p.e) + "," + f1(p.n) + ")").join(" ");
const refusedFor = (r, why) => !r.error && r.tracks && !r.tracks.taken.length && r.tracks.refused.length === 1 && r.tracks.refused[0].why === why;

const W = world([]);
const A = gll(0, -2000), B = gll(0, 2000);
const TK_EN = [[0, -400], [150, -200], [200, 0], [150, 200], [0, 400]];

// ── 1. SPLICED ───────────────────────────────────────────────────────────────────────────────────────────────────────
const off = plan(W, A, B, { localTracks: false }), up = plan(W, A, B, { localTracks: [TK] });
// what the splice should be: her own vertices short of the track's first point and past its last (each JOIN_M clear of
// the track's end), the track between
const J = LT.LOCAL_TRACK.JOIN_M;
const spliceOf = (route) => { const E = ENs(route);
  return [...E.filter((p) => p.n < -400 && p.n < -400 - J).map((p) => [p.e, p.n]), ...TK_EN, ...E.filter((p) => p.n > 400 + J).map((p) => [p.e, p.n])]; };
check("1. SPLICED: a passage north whose route runs past a track's first point and then its last takes the track between "
      + "- her route as planned there replaced by it, the route before and after it the same to the vertex - and the plan "
      + "says so: plan.tracks, how.tracks, and laneHow 'on the local track past <name>'",
      () => !off.error && ENs(off.route).every((p) => Math.abs(p.e) < 0.05) && !up.error && sameEN(ENs(up.route), spliceOf(off.route))
            && up.tracks && up.tracks.taken.length === 1 && up.tracks.taken[0].id === TK.id && up.tracks.taken[0].said === TK.said
            && !up.tracks.refused.length && JSON.stringify(up.how.tracks) === JSON.stringify([TK.name])
            && P.laneHow(up.how).includes("on the local track past " + TK.name) && off.tracks === null,
      () => "without: " + said(off) + " || with: " + said(up));

// ── 2. NOT HER WAY ───────────────────────────────────────────────────────────────────────────────────────────────────
const downOff = plan(W, B, A, { localTracks: false }), down = plan(W, B, A, { localTracks: [TK] });
check("2. NOT HER WAY: the same water south-bound - the track's last point first - is left exactly as planned, and the "
      + "plan says nothing of the track",
      () => !down.error && !downOff.error && sameLL(down.route, downOff.route) && down.tracks === null && !(down.how && down.how.tracks),
      () => said(down));

// ── 3. ANOTHER WAY BETWEEN ───────────────────────────────────────────────────────────────────────────────────────────
{
  const route = (pts) => pts.map(([e, n]) => gll(e, n));
  const wide = route([[0, -2000], [0, -450], [-450, -300], [-450, 300], [0, 450], [0, 2000]]);
  const near = route([[0, -2000], [0, -450], [-100, -300], [-100, 300], [0, 450], [0, 2000]]);
  const a = LT.localTrackPass(wide, GF, W, 5, [TK]), b = LT.localTrackPass(near, GF, W, 5, [TK]);
  check("3. ANOTHER WAY BETWEEN: a route that passes both ends of the track but goes 450 m west of it between (beyond "
        + "CORRIDOR_M, " + LT.LOCAL_TRACK.CORRIDOR_M + " m) is other water - left as it was; one that keeps 100 m west of it is "
        + "the same stretch - spliced, its vertices before and after the stretch kept",
        () => a.route === wide && !a.taken.length && !a.refused.length
              && b.taken.length === 1 && sameEN(b.route.map(en), [[0, -2000], [0, -450], ...TK_EN, [0, 450], [0, 2000]]),
        () => "wide: " + ltSaid(a) + " || near: " + ltSaid(b));
}

// ── 4. BLOCKED ───────────────────────────────────────────────────────────────────────────────────────────────────────
{
  // (asked of the splice alone on her straight route: the search keeps well off land - an island 170 m east of her
  //  route took her search's route 680 m west of it, past neither end of the track)
  const straight = [A, B];
  const W4 = world([land(170, -40, 260, 40)]);
  const r = LT.localTrackPass(straight, GF, W4, 5, [TK]);
  const W4b = world([land(215, -40, 300, 40)]);
  const at5 = LT.localTrackPass(straight, GF, W4b, 5, [TK]), at20 = LT.localTrackPass(straight, GF, W4b, 20, [TK]);
  check("4. BLOCKED: a track through land is refused 'blocked' - and her route stands, the same route; a track 15 m off "
        + "charted land is taken at a 5 m clearance and refused at 20 m",
        () => r.route === straight && !r.taken.length && r.refused.length === 1 && r.refused[0].why === "blocked"
              && at5.taken.length === 1 && at20.route === straight && at20.refused.length === 1 && at20.refused[0].why === "blocked",
        () => "clearance at the track's east point " + f1(K.clearanceM({ e: 200, n: 0 }, W4b, 100)) + " m | " + ltSaid(r) + " || 5 m: " + ltSaid(at5) + " || 20 m: " + ltSaid(at20));
  // (planNogoRoute asks it at the clearance the leg was FOUND at, `found` - the standoff, where her route was found at
  //  it - which 6c pins: a plan cannot show it here, the search keeping farther off land than the corridor allows a
  //  track to bulge - two islands mirrored 215 m either side of her route took her round the outside of both)

  // ⚠ EACH LEG OF THE NEW STRETCH IS ASKED WHOLE (2027-01-02, item 54 of the plan of 2027-01-01). The stretch was asked
  // at points STEP_M apart, and a keep-out no wider than a pile can stand between two of them: 4.95 m off the leg, it
  // is more than 5 m from the point asked either side of it. The pile is put at 11 places along 2 m of the track's
  // second leg, so that the check does not depend on where the points fall.
  const U = { e: 50 / Math.hypot(50, 200), n: 200 / Math.hypot(50, 200) };          // (along the leg (150,-200) -> (200,0))
  const pileAt = (s, d) => ({ e: 150 + U.e * s + U.n * d, n: -200 + U.n * s - U.e * d, r: 0, kind: "a pile" });
  const withPile = (q) => ({ ...W, points: [...W.points, q] });
  const scan = (d) => Array.from({ length: 11 }, (_, k) => LT.localTrackPass(straight, GF, withPile(pileAt(100 + 0.2 * k, d)), 5, [TK]));
  const near = scan(4.95), clear = scan(5.1);
  check("4b. ⚠ EACH LEG OF THE TRACK IS ASKED WHOLE, not only at points " + LT.LOCAL_TRACK.STEP_M + " m apart: a pile 4.95 m "
        + "off the track's second leg, at a 5 m clearance, is refused 'blocked' at each of 11 places along 2 m of the leg "
        + "(was: taken where the pile stood between two of the points asked); and a pile 5.1 m off it is taken at each",
        () => near.every((r) => r.route === straight && !r.taken.length && r.refused.length === 1 && r.refused[0].why === "blocked")
              && clear.every((r) => r.taken.length === 1 && !r.refused.length),
        () => "4.95 m off: " + near.map((r) => (r.taken.length ? "TAKEN" : r.refused[0].why)).join(" ") + " | 5.1 m off: "
              + clear.map((r) => (r.taken.length ? "taken" : "REFUSED " + r.refused[0].why)).join(" "));
}

// ── 5. TURN ──────────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const sharp = track("sharp", [[0, -400], [200, -380], [200, 380], [0, 400]]);
  const r = plan(W, A, B, { localTracks: [sharp] });
  check("5. TURN: a track whose join turns her 84 degrees (over MAX_TURN_DEG, " + LT.LOCAL_TRACK.MAX_TURN_DEG + ") is "
        + "refused 'turn', and her route as planned ships",
        () => refusedFor(r, "turn") && sameLL(r.route, off.route), () => said(r));
}

// ── 6. MARK / BERTH ──────────────────────────────────────────────────────────────────────────────────────────────────
{
  const straight = [A, B];
  const lt = (marks) => LT.localTrackPass(straight, GF, W, 5, [TK], (r) => R.markVerdicts(r, GF, marks));
  const vs = (marks, r) => R.markVerdicts(r, GF, marks).map((v) => (v.proper ? "proper" : "WRONG") + (v.inside ? " inside" : "") + " x " + f1(v.x)).join(", ");
  const stbd = [{ m: { e: 100, n: 0 }, keepStbd: true }], port = [{ m: { e: 100, n: 0 }, keepStbd: false }];
  const a = lt(stbd), b = lt(port);
  check("6a. MARK: a lateral mark 100 m east of her north-bound route, kept to starboard, which the track (200 m east) "
        + "would leave to port, is refused 'mark'; the same mark to be kept to PORT - wrong on her route, proper on the "
        + "track - is no refusal: taken",
        () => a.route === straight && !a.taken.length && a.refused.length === 1 && a.refused[0].why === "mark"
              && b.taken.length === 1 && !b.refused.length,
        () => "route " + vs(stbd, straight) + " / track " + vs(stbd, a.refused.length ? [A, ...TK.pts, B] : a.route) + " | " + ltSaid(a) + " || " + ltSaid(b));
  const berth = (min) => [{ m: { e: 260, n: 0 }, keepStbd: true, offshore: true, min }];
  const c = lt(berth(100)), d = lt(berth(50));
  check("6b. BERTH: an offshore mark 260 m east of her route with a 100 m berth, which the track passes 60 m off, is "
        + "refused 'berth'; with a 50 m berth, taken",
        () => c.route === straight && c.refused.length === 1 && c.refused[0].why === "berth" && d.taken.length === 1,
        () => "100 m: " + vs(berth(100), [A, ...TK.pts, B]) + " - " + ltSaid(c) + " || 50 m: " + ltSaid(d));
}
check("6c. ... AND passage.js ASKS IT OF THE ROUTE THAT SHIPS (kr.route), at the clearance the leg was FOUND at (`found`: "
      + "the guard's standoff where her route was found at it, not the bare buffer), the marks by the lanes' own (kr.marks) "
      + "and the read box of the chart (beyondChart on nogo.bbox, nogo.unread) - the marks' hands by handVerdicts, so a mark "
      + "the chart's lane governs counts too (phase 4 of chart first, buoys by role, 2026-12-04)",
      () => /localTrackPass\(kr\.route, ref, ko, found,[^;]*\(r\) => handVerdicts\(r, ref, kr\.marks \|\| \[\]\), \(r\) => !!beyondChart\(r, nogo\.bbox, undefined, nogo\.unread\)\)/.test(PSRC));

// ── 7. UNREAD ────────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const box = (eE) => { const sw = GF.fromEN(-3000, -4000), ne = GF.fromEN(eE, 4000); return { W: sw.lon, S: sw.lat, E: ne.lon, N: ne.lat }; };
  const short = plan(W, A, B, { localTracks: [TK] }, box(250)), shortOff = plan(W, A, B, { localTracks: false }, box(250));
  const wide = plan(W, A, B, { localTracks: [TK] }, box(310));
  check("7. UNREAD: with the chart read to 250 m east of her route, the track (200 m east) runs within CHART_EDGE_M ("
        + P.CHART_EDGE_M + " m) of the edge - refused 'unread', and her route ships (not refused whole as uncharted); read "
        + "to 310 m east, taken",
        () => refusedFor(short, "unread") && sameLL(short.route, shortOff.route) && !wide.error && wide.tracks && wide.tracks.taken.length === 1,
        () => "250: " + said(short) + " || 310: " + said(wide));
}

// ── 8. SHE STARTS OR ENDS ON IT ──────────────────────────────────────────────────────────────────────────────────────
{
  const fromOn = plan(W, gll(0, -400), B, { localTracks: [TK] }), toOn = plan(W, A, gll(0, 400), { localTracks: [TK] });
  const fromOff = plan(W, gll(0, -400), B, { localTracks: false }), toOff = plan(W, A, gll(0, 400), { localTracks: false });
  check("8. SHE STARTS OR ENDS ON IT: a route that begins at the track's first point, or ends at its last, has nothing to "
        + "join from or to - left as planned, nothing said",
        () => !fromOn.error && fromOn.tracks === null && sameLL(fromOn.route, fromOff.route)
              && !toOn.error && toOn.tracks === null && sameLL(toOn.route, toOff.route),
        () => said(fromOn) + " || " + said(toOn));
}

// ── 9. WHO ASKS ──────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const man = plan(W, A, B, { localTracks: [TK], maneuver: true }), mine = plan(W, A, B);
  check("9. WHO ASKS: a maneuver (the way back onto station) is not given a track; `opts.localTracks === false` is her "
        + "route with no track (1); the table's own tracks (LOCAL_TRACKS) leave a route far from every one as it was",
        () => !man.error && man.tracks === null && sameLL(man.route, off.route) && !mine.error && mine.tracks === null && sameLL(mine.route, off.route),
        () => "maneuver: " + said(man) + " || LOCAL_TRACKS: " + said(mine));
}

// ── 10. THE WORDS ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const taken = LT.trackWhy({ taken: [{ id: "x", name: "Henderson Point, seaward", said: "through the outside of the bend" }], refused: [] });
  const whys = ["turn", "blocked", "mark", "berth", "unread"];
  const refused = LT.trackWhy({ taken: [], refused: whys.map((why) => ({ id: "x", name: "N", why })) });
  check("10a. THE WORDS: a track taken is the lane's line - 'local track (<name>): <said>'; one refused a warning naming "
        + "the track, the reason in words (each of the five), and that she sails the route as planned there; none, none",
        () => taken.length === 1 && taken[0].t === "lane" && taken[0].s === "local track (Henderson Point, seaward): through the outside of the bend"
              && refused.length === 5 && refused.every((w) => w.t === "warn" && /^local track \(N\) NOT taken - .+; she sails the route as planned there$/.test(w.s))
              && refused.every((w, i) => !w.s.includes(" - " + whys[i] + ";")) && new Set(refused.map((w) => w.s)).size === 5
              && LT.trackWhy(null).length === 0 && LT.trackWhy({ taken: [], refused: [] }).length === 0,
        () => taken.map((w) => w.s).concat(refused.map((w) => w.s)).join(" | "));
  check("10b. ... AND THE PAGE ASKS IT: asv.html imports trackWhy from localtracks.js and the Intent card pushes its lines "
        + "after channel first's",
        () => /\nimport \{ trackWhy \} from "\/static\/js\/localtracks\.js";\n/.test(H)
              && /w\.push\(\.\.\.channelWhy\(plan\.channel, fmtDist\)\);[^\n]*\n\s*w\.push\(\.\.\.trackWhy\(plan\.tracks\)\);/.test(H));
}

// ── 11. THE TABLE ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const bad = [];
  const ids = new Set();
  for (const t of LT.LOCAL_TRACKS) {
    if (!t.id || ids.has(t.id)) bad.push("id " + t.id); ids.add(t.id);
    if (!t.name || !t.said) bad.push(t.id + " unnamed");
    if (!t.pts || t.pts.length < 2) { bad.push(t.id + " points"); continue; }
    const F = planeFrame(t.pts[0]), E = t.pts.map((p) => F.toEN(p));
    for (let i = 1; i + 1 < E.length; i++) {
      const h0 = Math.atan2(E[i].e - E[i - 1].e, E[i].n - E[i - 1].n), h1 = Math.atan2(E[i + 1].e - E[i].e, E[i + 1].n - E[i].n);
      const turn = Math.abs(((h1 - h0) * 180 / Math.PI + 540) % 360 - 180);
      if (turn > LT.LOCAL_TRACK.MAX_TURN_DEG) bad.push(t.id + " turns " + turn.toFixed(0) + " at point " + i);
    }
  }
  const hp = LT.LOCAL_TRACKS.find((t) => t.id === "henderson-point-seaward");
  const inRiver = hp && hp.pts.every((p) => p.lat > 43.070 && p.lat < 43.080 && p.lon > -70.745 && p.lon < -70.730);
  check("11. THE TABLE: every track two points or more, named and said, its id its own, its own turns within MAX_TURN_DEG; "
        + "the Henderson Point track in the Piscataqua by the point, drawn seaward (its last point east of its first)",
        () => !bad.length && inRiver && hp.pts[hp.pts.length - 1].lon > hp.pts[0].lon,
        () => LT.LOCAL_TRACKS.length + " track(s)" + (bad.length ? ": " + bad.join("; ") : ""));
}

console.log("\n" + (fails ? fails + " CHECK(S) FAILED" : "all " + ran + " checks passed"));
process.exit(fails ? 1 : 0);
