// tests/channel_first.js - CHANNEL FIRST (2026-12-02).
//
// Andy, with a picture of a 20 nm Go-To ending in Portland Harbor: "the GOTO course coming into Portland Harbor is not
// traveling the channel as it should. In channels, particularly channels marked with buoys, we've determined how the ASV
// should drive through by staying to the right. ... Lets remove the specific phrasing of the 'Rule 9 Stay Right' and just
// try to identify channels marked on charts and natural channels wherein the ASV should stay to the right based on its
// direction of travel."
//
// WHAT WAS WRONG: every lane answers WHERE IN A CHANNEL she rides, and each starts from the search's own route - which
// knows no channel. A route that ran BESIDE a charted channel stayed beside it: replayed on his chart, 160 to 320 m west
// of the Portland fairway for 1.5 km. static/js/channelfirst.js: on a passage leg, before the lanes, a stretch where a
// charted channel runs beside her and along her way is moved into the channel's middle, where the chart's lane then
// keeps her right. passage.js planNogoRoute (a Go-To, an RTH, a passage's sections - not a maneuver, nor the way back onto a
// survey) and routePlan (a transit's legs, a plan's approach)
// ask it, and judge it on the route that SHIPS (channelFirstPass, channelShipFault, channelfirst.js channelFault); the
// page says what it did (channelNote, channelWhy) and has the switch ("Channel first", Route rules; V.CHANNEL_FIRST).
// tests/natural_channel.js is the other half of that day: water that is a channel by its shape.
//
// THE REVIEW (2026-12-03) asked what SHIPPED, where the first cut had judged the path as laid: the checks marked "the
// review" below are its findings, each reproduced on the first cut before it was fixed.
//
// HIS WATERS: the replay over real charts (Portland, the Piscataqua, Boston, Salem, Gloucester, Newburyport and six
// more) is a sweep kept beside the work, not here - charts are not ours to commit. Here: worlds of their own.
//
//   1    BROUGHT INTO THE CHANNEL: a route 300 m outside a charted fairway 200 m wide, along it for 4 km, is moved into
//        it and rides its starboard side for the way she is going - north-bound, south-bound, and from either side;
//   2    OFF (V.CHANNEL_FIRST false): her route as the search found it, and nothing said;
//   3    HOW FAR BESIDE HER (REACH_M 500): 450 m outside taken, 550 m not asked;
//   4    HOW WIDE (MAX_WIDTH_M 800): a channel 700 m wide taken, a basin 1000 m wide not asked;
//   5    A CHANNEL SHE IS LEAVING IS NOT ONE TO BE BROUGHT BACK INTO (his 2026-09-01 call at Erie stands: "stay right
//        and then aim right at the beginning of the survey"): the stretch beside it before she turns away is taken, the
//        leg away from it left exactly as it was; a channel she is closing on steeply is taken only once beside her;
//   6    CROSSING IT, BRUSHING ITS END: not asked;
//   7    NO ROOM: a route that ends before she could be in the channel for MIN_BESIDE_M is left;
//   8    A WALL BETWEEN: not beside her at all; a wall with a gap - "too long" (the detour cap), and "blocked" where the
//        search may not be asked;
//   9    NOT ON HER WAY ("no gain"): a short fairway far off her route costs more to reach than it saves;
//   10   A JUNCTION: two parts of a channel with open water between are one stretch - carried across it (CARRY_M),
//        not only where two eased windows happen to meet; TWO CHANNELS ON OPPOSITE HANDS are never one stretch, nor
//        two she is taken to in turn - one is taken, the other said "no room" (10c); she is NOT EASED OUT OF A
//        CHANNEL SHE IS IN on her way to the next (10d), nor carried past the side of one she is coming into (10e);
//        the one with more of her route beside it stands, whichever she comes to first (10f); a stretch left for
//        one that is then itself left is asked again (10g, the second review), and so is one left for a stretch
//        that joined another before it was left (10h);
//   11   EVERY LEG CLEAR, AND NO ABSURD DETOUR: the moved route's legs at the clearance, its length inside the cap; and
//        NO DANGER PASSED CLOSER on the route that ships - an islet in the channel's middle, and her own route ships;
//   12   channelWorse / channelFault - "mark": mark by mark, ONE list asked of both routes; "danger": a keep-out passed
//        inside the lanes' floor and closer than her own route passes THAT PART OF IT (LOCAL_M) by more than the slack -
//        buoys aside, and whichever way the chart cuts a shore into polygons; "turn": a turn over the lanes' limit
//        where her own route has none;
//   13   channelFirstPass / channelShipFault - JUDGED ON THE ROUTE THAT SHIPS: the moved route where it is in a charted
//        channel for more of its length than her own (SHIP_GAIN_M) and no worse; her own where it is not, each stretch
//        then said as refused, and why - "mark", "danger", "turn", "shallow" (more margin water outside a channel,
//        SHALLOW_M), "unread" (beyond the water the chart was read over), "no more"; ONE STRETCH AT FAULT COSTS THAT
//        STRETCH, not the leg (RETRIES); a leg with nothing taken planned once; a meter in a charted channel counted
//        once (13l) and the gain the DIFFERENCE (13m); "unread" asked of the two routes (13n); "shallow" counting
//        margin water outside every channel and no other (13o), its fault PLACED in the water her own route does not
//        cross (13p, 13r, the second review); and what her own path came to handed back with a moved route that
//        ships (13q);
//   14   THE PLAN SAYS IT (`channel`, with what the route that ships gained and cost), and routePlan asks it of the
//        legs open water first is asked of: a drawn transit only where the router bent the leg (or "all" when told),
//        a plan's approach always; OFF, none;
//   15   THE WORKER (route_job.js) carries the switch;
//   16   THE WORDS: the banner's (channelNote) and the Intent card's (channelWhy) - of the route that SHIPS, and
//        what it gained said against the route that ships WITHOUT channel first (16d, the second review);
//   17   THE PAGE: the Route rules row and its two-sentence bubble, the switch, the summary, the three banners, the
//        Intent card, the import, the model's signature and the log's manifest.
//   18   JOINED AT ITS SEAWARD END (Andy, 2026-12-04, channelfirst.js approachEntry): a route that closes on a charted
//        approach at an angle is taken to its seaward end, lined up outside it, and up it on her starboard side - from
//        either side of it; never back out to sea for it, nor from inside it (18b); a detour past channel first's cap
//        refused "too long" (18c); an end within READ_EDGE_M of the water read handed back for a read (`approachRead`:
//        the end itself) and refused "end unread" until it is read (18d; the page's read: tests/chart_box.js 4q-4u); a
//        transit's legs the same (18e);
//        and the words (18f); two pieces of a deep-water route with a precautionary area between them (a junction's
//        circle) are one approach, joined at the outer piece's end, and with open water between them are not (18g);
//        an entry with a danger her own route does not pass is refused and her own route ships (18h); and the route
//        is judged by its own HEAD, where it is not her own route laid again (entryHead, 18i). And the review's (the
//        same day): a piece that goes on as a one-way lane or a separation zone has no end there (18j); an end on the
//        far side of the approach is not asked (18k); a junction the read cuts is read before it is joined (18l); the
//        cap asked again of the way the search finds (18m); and what is said gained, against channel first off (18n).
//
// PROVEN BY MUTATION (2026-12-03): the 263 single-line mutants that tests/natural_channel.js describes (its PROVEN BY MUTATION note) include
// 107 of channel first - of channelfirst.js, of passage.js's channelFirstPass, channelShipFault and
// channelGainShipped and their two callers, and of the page - each run against this suite and that one on a sidecar
// copy of static/, the tree itself only read. Every one of the 107 fails a check, here or there: none is stated.
// CHECKS THAT WERE SURVIVORS FIRST: 10b (no carry across a junction: check 10's two stretches were joined by their
// eased windows either way), and, from the second review and the runs after it, 10e to 10g, 13l to 13r and 16d - a
// meter in two charted rings counted twice, the gain not the difference, margin water inside a channel counted, a
// shallow fault placed in water both routes cross, a stretch left for one that was then left never asked again, and
// the gain said against a route that does not ship each passed every check until its own was written; and 10h, the
// full run's one survivor here (what a window was preferred to, lost where it joins another), decided by a world of
// four stretches on alternate hands.
//
//   node tests/channel_first.js      # exit 0 = pass, 1 = fail   (stdlib Node)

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
const { buildKeepouts, buildMargin } = require(JS("chart.js"));
const K = require(JS("keepouts.js"));
const P = require(JS("passage.js"));
const CF = require(JS("channelfirst.js"));
const { routeReply, koCount } = require(JS("route_job.js"));
const ASV_HTML = process.env.ASV_HTML || path.join(APP, "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");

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
const grab = (name) => {
  let st = H.indexOf("function " + name + "(");
  if (st < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  if (H.slice(st - 6, st) === "async ") st -= 6;
  let k = H.indexOf("{", H.indexOf(")", st)), dp = 0;
  for (;;) { const c = H[k]; if (c === "{") dp++; else if (c === "}") { dp--; if (!dp) break; } k++; }
  return H.slice(st, k + 1);
};
const f1 = (x) => (x == null ? "null" : x.toFixed(1));
const f0 = (x) => (x == null ? "null" : String(Math.round(x)));
const near = (x, want, tol = 0.6) => x != null && Math.abs(x - want) <= tol;

// ── A WORLD OF ITS OWN: water 10-30 m deep, laid out in a local plane; the DriX with the EM712 gondola ────────────────
const ENF = { land: true, depth: true, haz: true, area: false, wreck: true, chan: true };
V.NOGO_MIN_DEPTH_M = 3.15; V.OPER_MIN_DEPTH_M = 4.0; V.NOGO_BUFFER_M = 5; V.AIR_DRAFT_M = 2.85; V.OVERHEAD_CLEARANCE_M = 1.0;
const GF = planeFrame({ lat: 44.0, lon: -69.0 });
const LLc = (e, n) => { const q = GF.fromEN(e, n); return [q.lon, q.lat]; };
const gll = (e, n) => { const q = GF.fromEN(e, n); return { lat: q.lat, lon: q.lon }; };
const en = (q) => GF.toEN(q);
const rect = (e0, n0, e1, n1) => [[LLc(e0, n0), LLc(e1, n0), LLc(e1, n1), LLc(e0, n1), LLc(e0, n0)]];
const area = (d1, d2, e0, n0, e1, n1) => ({ role: "depth_area", cls: "Depth_Area", props: { DRVAL1: d1, DRVAL2: d2 }, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
const land = (e0, n0, e1, n1) => ({ role: "land", cls: "Land_Area", props: {}, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
const fairway = (e0, n0, e1, n1) => ({ role: "fairway", cls: "Fairway", props: {}, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
const dredged = (d, e0, n0, e1, n1) => ({ role: "dredged", cls: "Dredged_Area", props: { DRVAL1: d }, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
const SEA = area(10, 30, -20000, -20000, 20000, 20000);
const world = (feats) => { const was = sea.waterOffset; sea.waterOffset = 0;
  try { return buildKeepouts(GF, ENF, { min: 4.0, max: 0 }, [SEA, ...feats]); } finally { sea.waterOffset = was; } };
// ... and one with the MARGIN LAYER the page hangs on its model (chart.js buildMargin: water with under 2 m over her
// floor - here, charted under 6 m - is margin water, which deep water first takes her round). `feats` is the whole
// chart: no sea is added, so a shoal can be cut out of it.
const worldM = (feats) => { const was = sea.waterOffset; sea.waterOffset = 0;
  try { const k = buildKeepouts(GF, ENF, { min: 4.0, max: 0 }, feats); k.margin = buildMargin(GF, ENF, { min: 4.0, max: 0 }, feats, undefined, k); return k; }
  finally { sea.waterOffset = was; } };
const onWorld = (ko, bbox = null) => Object.assign(nogo, { ready: true, frame: GF, ko, buffer: 5, bbox, unread: null, ais: null });
const SW = { OPEN_WATER: true, CHANNEL_FIRST: true, NATURAL_CHANNELS: true };
const withV = (sw, fn) => { const was = { ...V }; Object.assign(V, SW, sw); try { return fn(); } finally { Object.assign(V, was); } };
const plan = (ko, A, B, sw = {}, o = {}, bbox = null) => withV(sw, () => { onWorld(ko, bbox); const r = P.planNogoRoute(A, B, { holdR: 20, setMs: 0, ...o });
  onWorld(ko);                                                       // (the read box is this plan's alone)
  if (!r.error) { r.full = [A, ...r.route]; r.track = r.full.map(en); } return r; });
// meters of a track (frame meters) inside a rectangle, sampled every 2 m or closer
const inRect = (t, e0, n0, e1, n1) => { let m = 0; for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i], L = Math.hypot(b.e - a.e, b.n - a.n), n = Math.max(1, Math.ceil(L / 2));
  for (let k = 0; k < n; k++) { const s = (k + 0.5) / n, e = a.e + (b.e - a.e) * s, nn = a.n + (b.n - a.n) * s; if (e >= e0 && e <= e1 && nn >= n0 && nn <= n1) m += L / n; } } return m; };
const chSaid = (r) => (r.error ? "ERROR " + r.error : r.channel ? "taken " + JSON.stringify(r.channel.taken.map((x) => f0(x.m))) + ", refused " + JSON.stringify(r.channel.refused.map((x) => x.why + " " + f0(x.m)))
  + (r.channel.gainM != null ? ", gain " + f0(r.channel.gainM) + " m, " + f0(r.channel.dLenM) + " m longer" : "") : "channel null");
const lenOf = (t) => { let L = 0; for (let i = 1; i < t.length; i++) L += Math.hypot(t[i].e - t[i - 1].e, t[i].n - t[i - 1].n); return L; };
const eAtN = (t, nq) => { for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i];
  if ((a.n - nq) * (b.n - nq) <= 0 && a.n !== b.n) return a.e + (b.e - a.e) * (nq - a.n) / (b.n - a.n); } return null; };
const es = (t, ns) => ns.map((n) => f1(eAtN(t, n))).join(", ");
const all = (t, ns, want, tol) => ns.every((n) => near(eAtN(t, n), want, tol));
const howOf = (r) => ["pairs", "charted", "narrow", "reach", "natural", "gaps"].filter((f) => r.how && r.how[f]).join("+") || "-";
// channelFirst alone, on a path given in meters (the search's route stands in for itself: two or three points)
const cfOf = (ko, pts, params) => { const trace = {}; const c = CF.channelFirst(pts.map((p) => gll(p[0], p[1])), GF, ko, 5, { clr: 5, trace, params });
  if (c) { c.trace = trace; c.track = c.path.map(en); } return c; };
const said = (c) => (c ? "asked " + c.asked + ", taken " + JSON.stringify(c.taken.map((t) => f0(t.m) + " m, " + f0(t.offM) + " off, +" + f0(t.lenNew - t.lenOld)))
  + ", refused " + JSON.stringify(c.refused.map((x) => x.why + " " + f0(x.m))) : "null");
const tookM = (c) => (c && c.taken.length === 1 ? c.taken[0].m : null);

// W1: open water, a charted fairway 200 m wide and 4 km long up the n axis (e -100..100, n 0..4000)
const W1 = world([fairway(-100, 0, 100, 4000)]);
const A1 = gll(-300, -1500), B1 = gll(-300, 5500), IN1 = [300, 800, 1500, 2000, 3000, 3700];
const OWN = [[-300, -1500], [-300, 5500]];

// ── 1. brought into the channel ──────────────────────────────────────────────────────────────────────────────────────
const up = plan(W1, A1, B1), down = plan(W1, B1, A1), east = plan(W1, gll(300, -1500), gll(300, 5500));
{
  const one = (r) => r.channel && r.channel.taken.length === 1 && !r.channel.refused.length ? r.channel.taken[0] : null;
  check("1. BROUGHT INTO THE CHANNEL: a Go-To whose route runs 300 m west of a charted fairway 200 m wide, along it for "
        + "4 km, is brought into it - and rides it a quarter of its width in from its STARBOARD edge for the way she is "
        + "going: north-bound 50 m east of its middle, south-bound 50 m west; the plan says the stretch (4025 m beside it, "
        + "201 m outside at the most, 97 m longer) and the chart's lane",
        () => !up.error && all(up.track, IN1, 50.0) && !down.error && all(down.track, IN1, -50.0)
              && !!one(up) && near(one(up).m, 4025, 1) && near(one(up).offM, 201, 1.5) && near(one(up).lenNew - one(up).lenOld, 97, 3)
              && !!one(down) && up.lane && down.lane && !!up.how.charted && !!down.how.charted
              && near(eAtN(up.track, -1000), -300, 2) && near(eAtN(up.track, 5000), -300, 2),
        () => "north " + es(up.track, [-1000, ...IN1, 5000]) + " (" + howOf(up) + ", " + f0(lenOf(up.track)) + " m); south " + es(down.track, IN1)
              + "; said " + JSON.stringify(up.channel && up.channel.taken.map((t) => [f0(t.m), f0(t.offM), f0(t.lenNew - t.lenOld)])));
  check("1b. ... and from the channel's OTHER side the same: a north-bound route 300 m east of it is brought in to the "
        + "same line, 50 m east of its middle (her starboard hand, not the side she came from)",
        () => !east.error && all(east.track, IN1, 50.0) && !!one(east) && near(eAtN(east.track, -1000), 300, 2),
        () => es(east.track, [-1000, ...IN1, 5000]) + " (" + howOf(east) + ")");
}

// ── 2. off ───────────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const off = plan(W1, A1, B1, { CHANNEL_FIRST: false });
  check("2. OFF (V.CHANNEL_FIRST false; the default is on): her route as the search found it - 300 m outside the channel "
        + "all the way, 7000 m, no lane - and the plan says nothing of a channel",
        () => V.CHANNEL_FIRST === true && !off.error && all(off.track, [-1000, ...IN1, 5000], -300, 0.05) && off.channel === null && !off.lane
              && near(lenOf(off.track), 7000, 1) && lenOf(up.track) > 7050 && lenOf(up.track) < 7200,
        () => es(off.track, [-1000, ...IN1, 5000]) + " (" + howOf(off) + ", " + f0(lenOf(off.track)) + " m; on " + f0(lenOf(up.track)) + " m)");
}

// ── 3, 4. how far beside her; how wide ───────────────────────────────────────────────────────────────────────────────
{
  const at450 = cfOf(W1, [[-550, -1500], [-550, 5500]]), at550 = cfOf(W1, [[-650, -1500], [-650, 5500]]);
  check("3. HOW FAR BESIDE HER (REACH_M, 500 m): a route 450 m outside the channel is brought into it; one 550 m outside "
        + "is not asked at all - that channel is not beside her",
        () => CF.CHANNEL_FIRST.REACH_M === 500 && near(tookM(at450), 4025, 1) && near(at450.taken[0].offM, 449, 2) && all(at450.track, [1000, 2000, 3000], 0, 3)
              && at550.asked === 0 && !at550.taken.length && at550.path.length === 2,
        () => "450 m: " + said(at450) + " e " + es(at450.track, [1000, 2000, 3000]) + "; 550 m: " + said(at550));
  const w700 = cfOf(world([fairway(-350, 0, 350, 4000)]), [[-450, -1500], [-450, 5500]]), w1000 = cfOf(world([fairway(-500, 0, 500, 4000)]), [[-600, -1500], [-600, 5500]]);
  check("4. HOW WIDE (MAX_WIDTH_M, 800 m): charted water 700 m across is a channel she is brought into; a charted basin "
        + "1000 m across has no middle to bring her to, and is not asked",
        () => CF.CHANNEL_FIRST.MAX_WIDTH_M === 800 && near(tookM(w700), 4025, 1) && w1000.asked === 0 && !w1000.taken.length,
        () => "700 m: " + said(w700) + "; 1000 m: " + said(w1000));
}

// ── 5. leaving it; closing on it ─────────────────────────────────────────────────────────────────────────────────────
{
  // in the water beside the channel (50 m outside its west edge) to n = 1000, then away to a point west of it
  const leave = (deg) => { const t = Math.tan(deg * Math.PI / 180); return { c: cfOf(W1, [[-150, -1500], [-150, 1000], [-150 - 3000 * t, 4000]]), own: (n) => -150 - (n - 1000) * t }; };
  const L2 = leave(2), L3 = leave(3), L8 = leave(8), L15 = leave(15), L30 = leave(30);
  const kept = (L, n) => Math.abs(eAtN(L.c.track, n) - L.own(n));
  check("5. A CHANNEL SHE IS LEAVING IS NOT ONE TO BE BROUGHT BACK INTO (DIVERGE, 4 degrees; Andy at Erie, 2026-09-01, which "
        + "stands: \"stay right and then aim right at the beginning of the survey\"): a route beside the channel for 1 km and "
        + "then away from it at 8, 15 or 30 degrees has the stretch beside it taken and the leg away left where it was; one "
        + "drawing away at 2 or 3 degrees is still running along it, and is taken whole",
        () => near(tookM(L2.c), 4025, 1) && near(tookM(L3.c), 3990, 1) && tookM(L8.c) < 1600 && tookM(L15.c) < 1300 && tookM(L30.c) < 1200
              && tookM(L30.c) > 900 && [L15, L30].every((L) => kept(L, 2500) < 0.5 && kept(L, 3500) < 0.5) && kept(L8, 3500) < 0.5
              && [L8, L15, L30].every((L) => all(L.c.track, [300, 600], 0, 3)),
        () => [2, 3, 8, 15, 30].map((d, i) => d + " deg: " + f0(tookM([L2, L3, L8, L15, L30][i].c)) + " m").join("; ")
              + "; at 15 deg the leg away is off her own by " + f1(kept(L15, 2500)) + " and " + f1(kept(L15, 3500)) + " m");
  const close = (deg) => { const t = Math.tan(deg * Math.PI / 180); return cfOf(W1, [[-150 - 2500 * t, -500], [-150, 2000], [-150, 5500]]); };
  const C5 = close(5), C10 = close(10), C15 = close(15), C30 = close(30);
  check("5b. ... AND ONE SHE IS CLOSING ON (PARALLEL, 11 degrees): coming toward it at 5 or 10 degrees she is brought into "
        + "it all the way along; at 15 or 30 she is crossing into it already, and only the stretch she then runs beside it "
        + "is taken",
        () => near(tookM(C5), 3990, 1) && near(tookM(C10), 3955, 1) && tookM(C15) < 2600 && tookM(C15) > 2000 && tookM(C30) < 2200 && tookM(C30) > 1900,
        () => [5, 10, 15, 30].map((d, i) => d + " deg: " + f0(tookM([C5, C10, C15, C30][i])) + " m").join("; "));
}

// ── 6. crossing it; brushing its end ─────────────────────────────────────────────────────────────────────────────────
{
  const cross = cfOf(W1, [[-2000, 2000], [2000, 2000]]), brush = cfOf(W1, [[-300, -3000], [-300, 100], [-1500, 1500]]);
  const nowhere = cfOf(world([]), OWN);
  check("6. CROSSING IT, BRUSHING ITS END: a route across the channel at right angles, and one that passes 100 m of its end "
        + "on the way somewhere else, are not asked - the path handed in comes back; and with no charted channel in the "
        + "model there is nothing to ask (null)",
        () => cross.asked === 0 && cross.path.length === 2 && brush.asked === 0 && brush.path.length === 3 && nowhere === null,
        () => "crossing: " + said(cross) + "; brushing: " + said(brush) + "; no channel: " + said(nowhere));
  // (30 m outside its west edge for 3 km, then in it: the chart's lane captures a stretch within LANE_CAPTURE_STANDOFF_M
  //  beside a channel she is in somewhere - routing.js chartOwnership)
  const CAP = [[-130, -1500], [-130, 1500], [-40, 2000], [-40, 5500]];
  const lanes = cfOf(W1, CAP), inIt = cfOf(W1, [[-40, -1500], [-40, 5500]]), never = cfOf(W1, [[-130, -1500], [-130, 5500]]);
  check("6b. WHAT THE LANE ALREADY RIDES IS LEFT TO IT: a route 30 m outside the channel's edge that enters it further on "
        + "is the chart's lane's own capture, and one inside the channel is in it - neither is asked here; a route 30 m "
        + "outside it that never enters is nobody's until it is brought in",
        () => lanes.asked === 0 && lanes.path.length === CAP.length && inIt.asked === 0 && near(tookM(never), 4025, 1) && near(never.taken[0].offM, 29, 2),
        () => "30 m outside, then in: " + said(lanes) + "; inside: " + said(inIt) + "; 30 m outside throughout: " + said(never));
}

// ── 7. no room ───────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const e250 = cfOf(W1, [[-300, -1500], [-300, 250]]), e600 = cfOf(W1, [[-300, -1500], [-300, 600]]), e1500 = cfOf(W1, [[-300, -1500], [-300, 1500]]);
  const why = (c) => c.refused.map((x) => x.why).join(",");
  check("7. NO ROOM (MIN_BESIDE_M, 150 m in it): a route that ends 250 or 600 m up the channel cannot be eased into it and "
        + "back to her destination with 150 m in the channel between - left as routed, and said; one that ends 1500 m up "
        + "it is brought in",
        () => why(e250) === "no room" && why(e600) === "no room" && !e250.taken.length && !e600.taken.length && e250.path.length === 2
              && near(tookM(e1500), 1505, 1) && !e1500.refused.length,
        () => "250 m: " + said(e250) + "; 600 m: " + said(e600) + "; 1500 m: " + said(e1500));
}

// ── 8. a wall between ────────────────────────────────────────────────────────────────────────────────────────────────
{
  const wall = cfOf(world([fairway(-100, 0, 100, 4000), land(-210, -800, -190, 4800)]), OWN);
  const GAP = world([fairway(-100, 0, 100, 4000), land(-210, -800, -190, 1500), land(-210, 1700, -190, 4800)]);
  const gap = cfOf(GAP, OWN), gap0 = cfOf(GAP, OWN, { RESCUES: 0 });
  const why = (c) => c.refused.map((x) => x.why).join(",");
  check("8. A WALL BETWEEN: a breakwater the length of the channel between her and it - the channel is not beside her, and "
        + "is not asked; the same wall with a 200 m gap - asked for the gap's length, and refused: \"too long\" a way round "
        + "by the search (an ABSURD detour is refused, the cap deep water first's own), \"blocked\" where the search may not "
        + "be asked; either way the path handed in comes back",
        () => wall.asked === 0 && gap.asked === 1 && why(gap) === "too long" && !gap.taken.length && gap.path.length === 2
              && gap0.asked === 1 && why(gap0) === "blocked" && !gap0.taken.length,
        () => "wall: " + said(wall) + "; gap: " + said(gap) + "; gap, no search: " + said(gap0));
}

// ── 9. not on her way ────────────────────────────────────────────────────────────────────────────────────────────────
{
  // a fairway 400 m long: reaching it from 400 m off costs more water outside a channel than riding it saves
  const SHORT = world([fairway(-100, 1000, 100, 1400)]);
  const far = cfOf(SHORT, [[-500, -1500], [-500, 4000]]), nearBy = cfOf(SHORT, [[-150, -1500], [-150, 4000]]);
  const note = (c) => { const n = (c.trace.notes || []).find((x) => x.window); return n ? f0(n.cOld) + " > " + f0(n.cNew) : "-"; };
  check("9. NOT ON HER WAY (OUT_COST 3, GAIN_MIN 0.2): a meter outside charted water is priced three times a meter in it, "
        + "and the moved stretch - its way in and out included - must cost a fifth less than the stretch it replaces. A "
        + "400 m fairway 400 m off her route does not: left as routed, \"no gain\"",
        () => CF.CHANNEL_FIRST.OUT_COST === 3 && CF.CHANNEL_FIRST.GAIN_MIN === 0.2
              && far.asked === 1 && far.refused.length === 1 && far.refused[0].why === "no gain" && !far.taken.length && far.path.length === 2,
        () => "400 m off: " + said(far) + " (cost " + note(far) + "); 50 m off: " + said(nearBy) + " (cost " + note(nearBy) + ")");
}

// ── 10. a junction ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const j600 = cfOf(world([fairway(-100, 0, 100, 1700), fairway(-100, 2300, 100, 4000)]), OWN);
  const j1000 = cfOf(world([fairway(-100, 0, 100, 1500), fairway(-100, 2500, 100, 4000)]), OWN);
  check("10. A JUNCTION (CARRY_M, 800 m): two parts of a channel in line with 600 m of uncharted water between them - a "
        + "junction, a turning basin - are ONE stretch, and she holds the channel's line across the opening; and so with "
        + "1000 m between them, where the two stretches' eased windows meet",
        () => near(tookM(j600), 4025, 1) && all(j600.track, [1000, 2000, 3000], 0, 3) && near(tookM(j1000), 4025, 1) && all(j1000.track, [1000, 2000, 3000], 0, 3),
        () => "600 m apart: " + said(j600) + " e " + es(j600.track, [1000, 2000, 3000]) + "; 1000 m apart: " + said(j1000) + " e " + es(j1000.track, [1000, 2000, 3000]));
  // (THE CARRY ITSELF, where no eased window reaches across: a fairway 100 m wide, her route 30 m outside it - eased
  //  in over ANCHOR_M, 300 m, either side of a stretch, so two stretches' windows meet only within 600 m)
  const NEAR = [[-80, -1500], [-80, 5500]], gapOf = (g) => cfOf(world([fairway(-50, 0, 50, 1700), fairway(-50, 1700 + g, 50, 4000)]), NEAR);
  const c700 = gapOf(700), c780 = gapOf(780), c850 = gapOf(850), MIDJ = [1900, 2050, 2200];
  check("10b. ... THE STRETCH IS CARRIED ACROSS IT, not only eased across: with her route 30 m outside a fairway 100 m "
        + "wide the eased windows of two stretches reach 300 m each - and 700 and 780 m of junction are still ONE stretch, "
        + "the channel's line held through it; 850 m (over CARRY_M) is two, and she is back on her own route between them",
        () => CF.CHANNEL_FIRST.CARRY_M === 800 && CF.CHANNEL_FIRST.ANCHOR_M === 300
              && near(tookM(c700), 4025, 1) && all(c700.track, MIDJ, 0, 3) && near(tookM(c780), 4025, 1) && all(c780.track, MIDJ, 0, 3)
              && c850.taken.length === 2 && near(eAtN(c850.track, 2050), -80, 0.5) && near(eAtN(c850.track, 2200), -80, 0.5),
        () => "700 m: " + said(c700) + " e " + es(c700.track, MIDJ) + "; 780 m: " + said(c780) + " e " + es(c780.track, MIDJ) + "; 850 m: " + said(c850) + " e " + es(c850.track, MIDJ));
}

// ── 10c, 10d. two channels on opposite hands; a channel she is in ────────────────────────────────────────────────────
{
  // two fairways 200 m wide with 600 m of open water between them, and a route up that water which drifts from nearer
  // the west one to nearer the east one
  const TWO = world([fairway(-500, 0, -300, 6000), fairway(300, 0, 500, 6000)]);
  const west = (t) => inRect(t, -500, 0, -300, 6000), east = (t) => inRect(t, 300, 0, 500, 6000);
  const drift = cfOf(TWO, [[-60, -1500], [60, 7500]]), mid = cfOf(TWO, [[0, -1500], [0, 7500]]);
  const go = plan(TWO, gll(-60, -1500), gll(60, 7500)), goOff = plan(TWO, gll(-60, -1500), gll(60, 7500), { CHANNEL_FIRST: false });
  check("10c. TWO CHANNELS ON OPPOSITE HANDS ARE NEVER ONE STRETCH, NOR TWO TAKEN IN TURN (the review): a route up the "
        + "water between two fairways, nearer the west one for its first half and the east one for its second, was one "
        + "stretch across both - into the west channel, then across 600 m of open water into the east. Now each hand's "
        + "stretch is its own, and where the way out of one would run into the way in to the other one is taken and the "
        + "other left, \"no room\": she rides the west channel's starboard side and is never in the east one - and a route "
        + "dead between the two is brought into one of them, not both",
        () => drift.asked === 2 && drift.taken.length === 1 && near(drift.taken[0].m, 3010, 15) && drift.refused.length === 1 && drift.refused[0].why === "no room"
              && west(drift.track) > 2000 && east(drift.track) === 0
              && mid.taken.length === 1 && !mid.refused.length && (west(mid.track) === 0) !== (east(mid.track) === 0)
              && !go.error && go.channel.taken.length === 1 && go.channel.refused.length === 1 && go.channel.refused[0].why === "no room"
              && all(go.track, [500, 1000, 2000], -350, 6) && west(go.track) > 3000 && east(go.track) === 0
              && !goOff.error && west(goOff.track) === 0 && east(goOff.track) === 0,
        () => "laid: " + said(drift) + ", " + f0(west(drift.track)) + " m in the west channel, " + f0(east(drift.track)) + " in the east; dead between: " + said(mid)
              + ", west " + f0(west(mid.track)) + " east " + f0(east(mid.track)) + "; the Go-To: " + chSaid(go) + ", e " + es(go.track, [500, 1000, 2000, 3000, 4000, 5000])
              + ", west " + f0(west(go.track)) + " east " + f0(east(go.track)));
  // a fairway she is IN, ending 600 m short of another one 400 m to the east of its line
  const NEXT = world([fairway(-100, 0, 100, 3000), fairway(300, 3600, 500, 8000)]);
  const first = (t) => inRect(t, -100, 0, 100, 3000), second = (t) => inRect(t, 300, 3600, 500, 8000);
  const offN = plan(NEXT, gll(0, -1500), gll(0, 9500), { CHANNEL_FIRST: false }), onN = plan(NEXT, gll(0, -1500), gll(0, 9500));
  check("10d. NOT EASED OUT OF A CHANNEL SHE IS IN (the review): a route up a fairway that ends 600 m short of another, "
        + "400 m off to one side, is brought into the second - and the way in to it does not begin inside the first: she "
        + "rides the first to its end, every meter of it that her own route rode, and is eased across only the water "
        + "between them",
        () => !offN.error && !onN.error && near(first(offN.track), 3000, 3) && second(offN.track) === 0
              && first(onN.track) >= first(offN.track) - 1 && second(onN.track) > 4000
              && onN.channel.taken.length === 1 && !onN.channel.refused.length && all(onN.track, [1000, 2500, 2800], 50.0, 3) && all(onN.track, [4500, 6000], 450, 3),
        () => "off: " + f0(first(offN.track)) + " m in the first, " + f0(second(offN.track)) + " in the second; on: " + f0(first(onN.track)) + " and " + f0(second(onN.track))
              + ", e " + es(onN.track, [1000, 2500, 2800, 2950, 3300, 4500, 6000]) + "; " + chSaid(onN));
  // ... the same two fairways the other way: SOUTH-bound she runs beside the second first, and comes INTO the first
  // where the way out of the stretch is still being laid (the path as channel first lays it, before any lane)
  const south = cfOf(NEXT, [[0, 9500], [0, -1500]]);
  check("10e. ... NOR CARRIED PAST THE SIDE OF ONE SHE IS COMING INTO: south-bound over the same water the stretch is the "
        + "second fairway and the way out of it is laid over the first, which her own route enters at its end. The limit "
        + "reaches BACK from there as it reaches on from a channel she leaves: the stretch gives way before the first "
        + "channel, and from its first 50 m she is inside it - not 85 m outside its edge, on her way down from the other",
        () => south.taken.length === 1 && near(south.taken[0].m, 4410, 40) && second(south.track) > 4000
              && [2950, 2800, 2600].every((n) => eAtN(south.track, n) <= 100.5) && eAtN(south.track, 3300) < 215 && near(eAtN(south.track, 4500), 400, 3),
        () => "laid: " + said(south) + "; e " + es(south.track, [6000, 4500, 3600, 3300, 3000, 2950, 2800, 2600, 1000]) + " (the first channel's edge is at 100)");
  // ... and which of two on opposite hands stands: the west fairway 2 km long, the east one 6
  const LATER = world([fairway(-500, 0, -300, 2000), fairway(300, 0, 500, 6000)]);
  const later = cfOf(LATER, [[-60, -1500], [60, 7500]]);
  const westL = (t) => inRect(t, -500, 0, -300, 2000), eastL = (t) => inRect(t, 300, 0, 500, 6000);
  check("10f. ... AND THE ONE WITH MORE OF HER ROUTE BESIDE IT STANDS, WHICHEVER SHE COMES TO FIRST: with the west fairway "
        + "2 km long and the east one 6, the route of 10c has the west channel beside her first, for 2.0 km, and then the "
        + "east for 4.0 - the east is taken and the west left (\"no room\"), where in 10c the first of two equal ones stood",
        () => later.asked === 2 && later.taken.length === 1 && near(later.taken[0].m, 4025, 15) && later.refused.length === 1
              && later.refused[0].why === "no room" && near(later.refused[0].m, 1995, 15) && eastL(later.track) > 3500 && westL(later.track) === 0,
        () => "laid: " + said(later) + ", " + f0(westL(later.track)) + " m in the west channel, " + f0(eastL(later.track)) + " in the east");
  // ... and a stretch left for one that is then left in its turn: the west fairway only 1.5 km long, beside the middle
  // of the east one's 6
  const CHAIN = world([fairway(-500, 1500, -300, 3000), fairway(300, 0, 500, 6000)]);
  const westC = (t) => inRect(t, -500, 1500, -300, 3000), eastC = (t) => inRect(t, 300, 0, 500, 6000);
  const chain = cfOf(CHAIN, [[-60, -1500], [60, 7500]]), chainS = cfOf(CHAIN, [[60, 7500], [-60, -1500]]);
  const goC = plan(CHAIN, gll(-60, -1500), gll(60, 7500));
  check("10g. ... AND A STRETCH LEFT FOR ONE THAT IS THEN ITSELF LEFT IS ASKED AGAIN (the second review): with the west "
        + "fairway only 1.5 km long, beside the middle of the east one's 6, her route has the east channel nearer, then "
        + "the west, then the east again. Decided a pair at a time and never looked at again, the first east stretch was "
        + "left for the west one and the west one for the second east stretch: two refusals, and 3.0 km taken of a channel "
        + "beside her for 6. Now the first is made again once what it was left for is gone: one stretch the east "
        + "channel's whole length and one \"no room\", the west one's - north-bound and south-bound alike, and in the "
        + "Go-To's plan",
        () => [chain, chainS].every((c) => c.asked === 2 && c.taken.length === 1 && near(c.taken[0].m, 6020, 20) && c.refused.length === 1 && c.refused[0].why === "no room"
                                          && near(c.refused[0].m, 1505, 20) && eastC(c.track) > 5900 && westC(c.track) === 0)
              && near(en(chain.refused[0].at).n, 2245, 40)
              && !goC.error && goC.channel.taken.length === 1 && near(goC.channel.taken[0].m, 6020, 20) && goC.channel.refused.length === 1
              && goC.channel.refused[0].why === "no room" && eastC(goC.track) > 5900 && westC(goC.track) === 0 && all(goC.track, [1000, 2500, 4000], 450, 3),
        () => "laid: " + said(chain) + ", " + f0(westC(chain.track)) + " m in the west channel, " + f0(eastC(chain.track)) + " in the east; south-bound: " + said(chainS)
              + "; the Go-To: " + chSaid(goC) + ", e " + es(goC.track, [1000, 2500, 4000]));
  // ... and what a window was preferred to goes with it when it JOINS another: four stretches on alternate hands - an
  // east fairway far off (1.5 km of it), a west one near (0.8 km), the east one's line again (3.2 km), then a west one
  // far off, the longest (8 km)
  const FOUR = world([fairway(380, 0, 580, 1500), fairway(-260, 3500, -60, 4300), fairway(380, 4300, 580, 7500), fairway(-580, 8000, -380, 16000)]);
  const four = cfOf(FOUR, [[0, -1500], [0, 17500]]);
  const nearW = (t) => inRect(t, -260, 3500, -60, 4300), farW = (t) => inRect(t, -580, 8000, -380, 16000), eastF = (t) => inRect(t, 380, 0, 580, 7500);
  check("10h. ... AND WHAT A WINDOW WAS PREFERRED TO GOES WITH IT WHEN IT JOINS ANOTHER (the mutation run's survivor): "
        + "four stretches on alternate hands - an east fairway 480 m off for 1.5 km, a west one 160 m off for 0.8, the east "
        + "one's line again for 3.2, then a west one 480 m off for 8. The short west stretch is left for the second east "
        + "one, whose way in reaches back over it to the first east one's way out: the two east stretches are one window, "
        + "and that window is left in its turn for the long west one. The short west stretch is then made again, as 10g's "
        + "was - what it was left for did not stand: two stretches taken, both west, and one \"no room\", the east "
        + "channel's (left whole, joined as it was)",
        () => four.asked === 3 && four.taken.length === 2 && near(four.taken[0].m, 805, 20) && near(four.taken[1].m, 7980, 40)
              && four.refused.length === 1 && four.refused[0].why === "no room"
              && nearW(four.track) > 700 && farW(four.track) > 7500 && eastF(four.track) === 0,
        () => "laid: " + said(four) + ", " + f0(nearW(four.track)) + " m in the near west channel, " + f0(farW(four.track)) + " in the far one, "
              + f0(eastF(four.track)) + " in the east");
}

// ── 11. every leg clear; no absurd detour; no danger passed closer ───────────────────────────────────────────────────
{
  // (open water first is switched off for the Go-Tos here: with an islet anywhere near her it takes the leg a kilometer
  //  wide, and channel first is asked of the route IT leaves - this is channel first's own answer)
  const clearAt = (ko, t, m) => t.every((p, i) => i === 0 || K.legClearEN(t[i - 1], p, ko, m));
  const least = (ko, t) => { let m = Infinity; for (let i = 1; i < t.length; i++) for (let k = 0; k <= 10; k++)
    m = Math.min(m, K.clearanceM({ e: t[i - 1].e + (t[i].e - t[i - 1].e) * k / 10, n: t[i - 1].n + (t[i].n - t[i - 1].n) * k / 10 }, ko, 500)); return m; };
  // an islet in the middle of the channel, and one on the way in to it
  const MIDDLE = world([fairway(-100, 0, 100, 4000), land(-40, 600, 40, 700), land(-230, -260, -170, -200)]);
  const c = cfOf(MIDDLE, OWN);
  check("11. EVERY LEG CLEAR, AND NO ABSURD DETOUR: with an islet in the channel and another on the way in to it, the "
        + "stretch laid has every leg clear at the clearance the route was found at, starts and ends on her own route, and "
        + "is inside the cap (DETOUR 1.5 times the stretch, or 1000 m more)",
        () => c.taken.length === 1 && clearAt(MIDDLE, c.track, 5) && least(MIDDLE, c.track) >= 5 - 0.01
              && c.taken[0].lenNew <= Math.max(1.5 * c.taken[0].lenOld, c.taken[0].lenOld + 1000) && c.taken[0].lenNew > c.taken[0].lenOld
              && near(c.track[0].e, -300, 0.01) && near(c.track[c.track.length - 1].e, -300, 0.01),
        () => said(c) + "; least water on the laid path " + f1(least(MIDDLE, c.track)) + " m");
  // the islet by the channel's west edge instead: the lane's line is 115 m from it
  const EDGE = world([fairway(-100, 0, 100, 4000), land(-95, 600, -65, 700), land(-230, -260, -170, -200)]);
  const edge = plan(EDGE, A1, B1, { OPEN_WATER: false }), mid = plan(MIDDLE, A1, B1, { OPEN_WATER: false });
  check("11b. ... the Go-To with the islet by the channel's EDGE is brought in round the islet on the way, rides the "
        + "channel's starboard side, and ships clear at the buffer",
        () => !edge.error && edge.channel.taken.length === 1 && !edge.channel.refused.length && all(edge.track, [300, 1500, 3000], 50.0)
              && clearAt(EDGE, edge.track, 5) && least(EDGE, edge.track) >= 5 - 0.01,
        () => "e " + es(edge.track, [-400, 300, 650, 1500, 3000]) + " (" + howOf(edge) + "); least water " + f1(least(EDGE, edge.track)) + " m");
  check("11c. AND NO DANGER PASSED CLOSER, ON THE ROUTE THAT SHIPS: with the islet in the MIDDLE of the channel the lane "
        + "would pass it 10 m off, inside the lanes' own floor, where her own route passes it 260 m off - so her own route "
        + "ships, untouched, and the plan says the stretch was left and why (\"danger\")",
        () => !mid.error && mid.channel && !mid.channel.taken.length && mid.channel.refused.length === 1 && mid.channel.refused[0].why === "danger"
              && near(mid.channel.refused[0].m, 4025, 1) && all(mid.track, [-1000, 300, 650, 1500, 3000, 5000], -300, 0.05) && !mid.lane,
        () => "e " + es(mid.track, [-400, 300, 650, 1500, 3000]) + " (" + howOf(mid) + "); said " + JSON.stringify(mid.channel && mid.channel.refused.map((x) => x.why + " " + f0(x.m))));
}

// ── 12. channelWorse ─────────────────────────────────────────────────────────────────────────────────────────────────
{
  const line = (e) => [gll(e, 0), gll(e, 1000)];
  const none = { polys: [], lines: [], points: [] };
  const ok = { proper: true, inside: false }, wrong = { proper: false, inside: false }, inside = { proper: true, inside: true };
  const w = (vA, vB) => CF.channelWorse(line(0), line(50), GF, none, 5, 14.74, vA, vB);
  check("12. A BUOY OUTRANKS IT (channelWorse \"mark\", \"berth\"), MARK BY MARK: the moved route leaves on its wrong "
        + "hand (\"mark\"), or passes on its proper hand inside its berth (\"berth\": said as \"mark\" until the second "
        + "review - \"it would leave a buoy on its wrong hand\" of one left on its proper hand), a mark her own route has "
        + "right; a mark BOTH have wrong is no reason (it is not channel first's), nor one the moved route has right and "
        + "her own wrong, nor one her own route passes inside its berth too, nor a count: two right and one newly wrong "
        + "is \"mark\"",
        () => w([wrong], [ok]) === "mark" && w([inside], [ok]) === "berth" && w([wrong], [wrong]) === null && w([ok], [wrong]) === null
              && w([wrong], [inside]) === null && w([inside], [inside]) === null && w([inside], [wrong]) === null && w([ok, inside, wrong], [ok, ok, ok]) === "berth"
              && w([ok, ok, wrong], [wrong, wrong, ok]) === "mark" && w([], []) === null && w(null, null) === null,
        () => [w([wrong], [ok]), w([inside], [ok]), w([wrong], [wrong]), w([ok], [wrong]), w([inside], [inside]), w([ok, inside, wrong], [ok, ok, ok]), w([ok, ok, wrong], [wrong, wrong, ok])].join(", "));
  check("12b. ... ONE LIST, ASKED OF BOTH ROUTES: the verdicts are the moved route's own marks asked of each route, index "
        + "for index - a mark her own route was never asked of (a shorter list) reads as nothing, never as one it kept",
        () => w([wrong], []) === null && w([ok, wrong], [ok]) === null && w([wrong, wrong], [ok]) === "mark",
        () => [w([wrong], []), w([ok, wrong], [ok]), w([wrong, wrong], [ok])].join(", "));
  // a rock 18 m east of the moved route (e 0); her own route passes it `d` m off on the other side
  const rock = (kind) => ({ polys: [], lines: [], points: [{ e: 18, n: 500, r: 0, kind }] });
  const d = (ownE, ko, clr = 14.74) => CF.channelWorse(line(0), line(ownE), GF, ko, 5, clr, [], []);
  const far = { polys: [], lines: [], points: [{ e: 23, n: 500, r: 0, kind: "a rock" }] };
  check("12c. AND NO DANGER PASSED CLOSER (\"danger\"): the lanes' own floor is the clearance and 7 m (21.7 m at a 14.7 m "
        + "standoff). A rock the moved route passes 18 m off and her own 29 m off refuses it (the awash rock at Salem, to the "
        + "meter); her own 20 m off does not (within the 3 m slack); a rock 23 m off the moved route is outside the floor; a "
        + "channel buoy is passed close by design, never a danger; and found at the buffer alone the floor is 12 m - the "
        + "rock 18 m off is outside it, one 9 m off is not",
        () => d(47, rock("a rock")) === "danger" && d(38, rock("a rock")) === null && d(100, far) === null
              && d(47, rock("a channel buoy")) === null && d(47, rock("a rock"), 5) === null && d(29, rock("a rock"), 5) === null
              && CF.channelWorse(line(9), line(47), GF, rock("a rock"), 5, 5, [], []) === "danger" && d(47, { polys: [], lines: [], points: [{ e: 18, n: 500, r: 0, kind: "a rock" }, { e: -500, n: 500, r: 0, kind: "a rock" }] }) === "danger",
        () => "her own 29 m off: " + d(47, rock("a rock")) + "; 20 m off: " + d(38, rock("a rock")) + "; rock 23 m off the moved route: " + d(100, far)
              + "; a buoy: " + d(47, rock("a channel buoy")));
  check("12d. ... a \"mark\" is said before a \"danger\" where both are true, and a route with neither is no worse (null)",
        () => CF.channelWorse(line(0), line(47), GF, rock("a rock"), 5, 14.74, [wrong], [ok]) === "mark" && d(47, none) === null,
        () => CF.channelWorse(line(0), line(47), GF, rock("a rock"), 5, 14.74, [wrong], [ok]) + ", " + d(47, none));
  // ONE shore polygon: a ledge whose tip is 15 m east of the moved route (e 0) at n 500, the head of a bay, and an arm
  // down the bay's west side that her own route (e -400) runs 12 m off - and the same water cut as two polygons
  const P2 = (pts) => { const ring = pts.map((q) => ({ e: q[0], n: q[1] })); return { ring, bb: K.bbOf(ring), kind: "land" }; };
  const shore = (...rings) => ({ polys: rings.map(P2), lines: [], points: [] });
  const ONE = shore([[15, 480], [600, 480], [600, 1300], [-420, 1300], [-420, 700], [-412, 700], [-412, 1292], [592, 1292], [592, 520], [15, 520]]);
  const CUT = shore([[15, 480], [600, 480], [600, 520], [15, 520]], [[596, 524], [600, 524], [600, 1300], [-420, 1300], [-420, 700], [-412, 700], [-412, 1292], [596, 1292]]);
  const dAt = (A, B, ko) => CF.channelFault(A, B, GF, ko, 5, 14.74, [], []);
  // a wall 15 m east of the moved route for its whole length; her own route 16 m off it to n 400, then away to the west
  const WALL = shore([[15, -2000], [23, -2000], [23, 3000], [15, 3000]]);
  const away = [gll(-1, 0), gll(-1, 400), gll(-400, 600), gll(-400, 1000)], left = dAt(line(0), away, WALL);
  check("12e. ... THAT PART OF IT, NOT THE WHOLE FEATURE (LOCAL_M, 150 m; the review): a shoreline is one polygon "
        + "kilometers long, and both routes pass it somewhere. A ledge of the shore 15 m off the moved route, which her own "
        + "route passes 415 m off, is a danger although her own route runs 12 m off another arm of the SAME polygon - and "
        + "the answer is the same however the chart cuts that shore into polygons (compared feature by feature, the one "
        + "polygon shipped); her own route 17 m off the ledge itself is no danger. And along a wall both follow, the "
        + "moved route is at fault from where her own has left it 150 m behind - not before, and not never",
        () => dAt(line(0), line(-400), ONE) && dAt(line(0), line(-400), ONE).why === "danger" && near(dAt(line(0), line(-400), ONE).at.n, 500, 45)
              && dAt(line(0), line(-400), CUT) && dAt(line(0), line(-400), CUT).why === "danger"
              && dAt(line(0), line(-2), ONE) === null && dAt(line(0), line(-2), CUT) === null
              && CF.CHANNEL_FIRST.LOCAL_M === 150 && left && left.why === "danger" && left.at.n > 565 && left.at.n < 572.6
              && dAt(line(0), line(-1), WALL) === null,
        () => "one polygon: " + JSON.stringify(dAt(line(0), line(-400), ONE)) + "; cut in two: " + (dAt(line(0), line(-400), CUT) || {}).why
              + "; her own 17 m off the ledge: " + dAt(line(0), line(-2), ONE) + "; the wall: " + JSON.stringify(left) + ", her own beside it throughout: " + dAt(line(0), line(-1), WALL));
  // a route with one turn of `deg` at (e, 500)
  const bent = (deg, e = 0) => [gll(e, 0), gll(e, 500), gll(e + 300 * Math.sin(deg * Math.PI / 180), 500 + 300 * Math.cos(deg * Math.PI / 180))];
  const t = (A, B) => CF.channelWorse(A, B, GF, none, 5, 14.74, [], []);
  const tAt = CF.channelFault(bent(60), line(0), GF, none, 5, 14.74, [], []);
  check("12f. AND NO SHARP TURN OF ITS OWN (\"turn\"; the review): a turn over the lanes' own limit (45 degrees) where her "
        + "own route makes none is a fault, and said where it is; her own route turning as sharply (within 5 degrees) "
        + "within 30 m excuses it - 40 m away does not, nor a turn of her own 10 degrees gentler; a sharp turn of HER OWN "
        + "route is no fault of the moved one; and a danger is said before a turn",
        () => t(bent(60), line(0)) === "turn" && tAt && near(tAt.at.e, 0, 0.5) && near(tAt.at.n, 500, 0.5)
              && t(bent(46), line(0)) === "turn" && t(bent(45), line(0)) === null && t(bent(40), line(0)) === null
              && t(bent(60), bent(60, 20)) === null && t(bent(60), bent(60, 40)) === "turn"
              && t(bent(60), bent(56)) === null && t(bent(60), bent(50)) === "turn"
              && t(line(0), bent(60)) === null
              && CF.channelWorse(bent(60), line(47), GF, rock("a rock"), 5, 14.74, [], []) === "danger",
        () => "60 against none: " + JSON.stringify(tAt) + "; 46: " + t(bent(46), line(0)) + "; 45: " + t(bent(45), line(0)) + "; her own 60 at 20 m: " + t(bent(60), bent(60, 20))
              + ", at 40 m: " + t(bent(60), bent(60, 40)) + "; her own 56: " + t(bent(60), bent(56)) + ", 50: " + t(bent(60), bent(50)) + "; hers alone: " + t(line(0), bent(60)));
}

// ── 13. judged on the route that ships ───────────────────────────────────────────────────────────────────────────────
{
  const p0 = OWN.map((p) => gll(p[0], p[1]));
  // (the stages after the search stand in for themselves: `routeOf(path, own)` is the route a path comes to - the path
  //  itself unless a check says otherwise; `verdictOf(own, route)` the marks' verdicts on it)
  const drive = (verdictOf, ko = W1, path = p0, routeOf = (p) => p) => {
    const runs = [], asked = [], whose = new Map();
    const run = (p) => { runs.push(p); const own = p === path, route = routeOf(p, own); whose.set(route, own);
      return { kr: { route, marks: own ? ["own marks"] : ["moved marks"] }, df: null, which: own ? "own" : "moved" }; };
    const verdicts = (route, marks) => { const own = whose.get(route); asked.push({ own, marks }); return verdictOf(own, route); };
    onWorld(ko);
    return { out: P.channelFirstPass(path, GF, ko, 5, 5, run, verdicts), runs, asked };
  };
  const good = drive(() => []), bad = drive((own) => [own ? { proper: true, inside: false } : { proper: false, inside: false }]);
  check("13. JUDGED ON THE ROUTE THAT SHIPS (passage.js channelFirstPass): a leg with a stretch taken is planned BOTH ways - "
        + "the moved path, then her own - and where the route the moved one comes to is in a charted channel for more of "
        + "its length and no worse, it ships, with what channel first took said and what the route that ships gained and "
        + "cost: 4.0 km more of it in the channel, 97 m longer (the laying's own list of stretches stays the planner's)",
        () => good.runs.length === 2 && good.runs[0].length > 2 && good.runs[1] === p0 && good.out.which === "moved"
              && good.out.cf.taken.length === 1 && !good.out.cf.refused.length
              && near(good.out.cf.gainM, 4008, 12) && near(good.out.cf.dLenM, 97, 3) && !("wins" in good.out.cf),
        () => "runs " + good.runs.map((p) => p.length + " pts").join(", ") + "; ships " + good.out.which + "; said " + said(good.out.cf)
              + "; gain " + f0(good.out.cf.gainM) + " m, " + f0(good.out.cf.dLenM) + " m longer");
  check("13b. ... where it is WORSE, her own route ships: nothing taken, the path her own, and each stretch said as left - "
        + "and why (\"mark\"); and the marks asked of BOTH routes are the MOVED route's own list",
        () => bad.out.which === "own" && bad.out.cf.taken.length === 0 && bad.out.cf.path === p0
              && bad.out.cf.refused.length === 1 && bad.out.cf.refused[0].why === "mark" && near(bad.out.cf.refused[0].m, 4025, 1) && !!bad.out.cf.refused[0].at
              && bad.asked.length === 2 && bad.asked[0].own === false && bad.asked[1].own === true
              && bad.asked.every((a) => a.marks && a.marks[0] === "moved marks"),
        () => "ships " + bad.out.which + "; said " + said(bad.out.cf) + "; marks asked of " + bad.asked.map((a) => (a.own ? "own" : "moved") + ":" + a.marks).join(" | "));
  const cross = [gll(-2000, 2000), gll(2000, 2000)], crossed = drive(() => { throw new Error("no verdict should be asked"); }, W1, cross);
  const bare = drive(() => { throw new Error("no verdict should be asked"); }, world([]));
  check("13c. ... and a leg with NO stretch taken is planned once, as it always was: a route across the channel (nothing "
        + "asked, said as that), and a model with no charted channel (nothing to say: null)",
        () => crossed.runs.length === 1 && crossed.runs[0] === cross && crossed.out.which === "own" && crossed.out.cf && crossed.out.cf.asked === 0
              && bare.runs.length === 1 && bare.out.cf === null && bare.out.which === "own",
        () => "crossing: " + crossed.runs.length + " run, " + said(crossed.out.cf) + "; no channel: " + bare.runs.length + " run, cf " + bare.out.cf);

  // ── what the route that ships is judged on (channelShipFault) ──
  const whys = (c) => (c && c.refused ? c.refused.map((x) => x.why + " " + f0(x.m)).join(", ") : "-");
  const undone = drive(() => [], W1, p0, () => p0);
  check("13e. WHAT SHIPS MUST BE IN A CHANNEL FOR MORE OF ITS LENGTH (\"no more\"; the review): the stretch as laid is in "
        + "the channel by construction - what ships is what the stages after it make of it. Where they bring the moved "
        + "path back to the route her own path comes to, her own ships, and the stretch is said left as routed: never "
        + "\"brought into the channel\" of a route no more in one than her own",
        () => undone.runs.length === 2 && undone.out.which === "own" && !undone.out.cf.taken.length && undone.out.cf.path === p0
              && undone.out.cf.refused.length === 1 && undone.out.cf.refused[0].why === "no more" && near(undone.out.cf.refused[0].m, 4025, 1)
              && !("gainM" in undone.out.cf),
        () => "ships " + undone.out.which + "; refused " + whys(undone.out.cf));
  check("13q. ... AND WHERE THE MOVED ROUTE SHIPS, WHAT HER OWN PATH CAME TO ON THE LEG IS HANDED BACK WITH IT (`own`; the "
        + "second review): the planner says what channel first gained against the route that ships WITHOUT it (16d), and "
        + "on an open-water leg that is this route as the buoys judge it. Nothing is handed back where her own route ships",
        () => !!good.out.own && good.out.own.which === "own" && good.out.own.kr.route === p0 && good.out.own !== good.out
              && !("own" in bad.out) && !("own" in crossed.out) && !("own" in undone.out),
        () => "the moved route ships: own " + (good.out.own ? good.out.own.which : "missing") + "; her own ships: " + ["own" in bad.out, "own" in crossed.out, "own" in undone.out].join(", "));
  const ship = (A, B, ko = W1) => { onWorld(ko); return P.channelShipFault({ kr: { route: A, marks: [] }, df: null }, { kr: { route: B, marks: [] }, df: null }, GF, ko, 5, 5, () => []); };
  const upTo = (L) => ship([gll(0, -500), gll(0, L)], [gll(-300, -500), gll(-300, L)]);
  check("13f. ... SHIP_GAIN_M (50 m), measured on the two ROUTES (channelfirst.js inChannelM: the meters of a route inside "
        + "charted channels): a moved route 45 m further up the channel than her own, which is in none, is no more in it "
        + "- 55 m is, and what it gained and cost is said",
        () => CF.CHANNEL_FIRST.SHIP_GAIN_M === 50 && near(CF.inChannelM([gll(-50, -100), gll(-50, 300)], GF, W1), 300, 0.01)
              && CF.inChannelM([gll(-300, -100), gll(-300, 300)], GF, W1) === 0
              && upTo(45).why === "no more" && upTo(45).at === null && upTo(55).why === null && near(upTo(55).gainM, 59.5, 1) && near(upTo(55).dLenM, 0, 0.01),
        () => "in the channel: " + f1(CF.inChannelM([gll(-50, -100), gll(-50, 300)], GF, W1)) + " m of 400; 45 m: " + JSON.stringify(upTo(45)) + "; 55 m: " + JSON.stringify(upTo(55)));
  // the channel a dredged cut charted at 5.0 m - margin water at her 4.0 m floor - through water 10 m deep
  const sea4 = [area(10, 30, -20000, -20000, -100, 20000), area(10, 30, 100, -20000, 20000, 20000), area(10, 30, -100, -20000, 100, 0), area(10, 30, -100, 4000, 100, 20000)];
  const shoalCh = plan(worldM([...sea4, dredged(5.0, -100, 0, 100, 4000)]), A1, B1), deepCh = plan(worldM([...sea4, dredged(12, -100, 0, 100, 4000)]), A1, B1);
  check("13g. ... A CHANNEL THAT IS MARGIN WATER WITH DEEPER WATER BESIDE IT (the review): a dredged cut charted at 5.0 m "
        + "through water 10 m deep. Channel first lays her into it and deep water first takes her back out - the banner said "
        + "\"4.03 km of her route brought into the charted channel\" of a route with not a meter in one. Now the stretch is "
        + "said left as routed (\"no more\"), the banner says nothing, and her route is her own; the same cut charted at "
        + "12 m is a channel she is brought into",
        () => !shoalCh.error && shoalCh.channel && !shoalCh.channel.taken.length && shoalCh.channel.refused.length === 1 && shoalCh.channel.refused[0].why === "no more"
              && all(shoalCh.track, IN1, -300, 0.05) && CF.channelNote(shoalCh.channel) === "" && CF.channelWhy(shoalCh.channel).length === 1
              && !deepCh.error && deepCh.channel.taken.length === 1 && !deepCh.channel.refused.length && all(deepCh.track, IN1, 50.0) && deepCh.channel.gainM > 3900,
        () => "charted 5.0 m: " + chSaid(shoalCh) + ", e " + es(shoalCh.track, [300, 2000, 3700]) + ", said \"" + (CF.channelWhy(shoalCh.channel)[0] || {}).s + "\"; charted 12 m: " + chSaid(deepCh));
  // a band of margin water (charted 4.5 m) 140 m wide between her route and the channel
  const band = (w) => worldM(w ? [area(10, 30, -20000, -20000, -260, 20000), area(4.5, 6, -260, -20000, -260 + w, 20000), area(10, 30, -260 + w, -20000, 20000, 20000), fairway(-100, 0, 100, 4000)]
                                : [SEA, fairway(-100, 0, 100, 4000)]);
  const across = plan(band(140), A1, B1), noBand = plan(band(0), A1, B1);
  // ... and the measure's edge, on routes of its own: a patch of margin water `L` m long, outside the channel, that the
  // moved route runs through on its way in and her own route does not
  const patch = (L) => worldM([area(10, 30, -20000, -20000, -400, 20000), area(10, 30, -200, -20000, 20000, 20000), area(10, 30, -400, -20000, -200, 1000),
                               area(10, 30, -400, 1000 + L, -200, 20000), area(4.5, 6, -400, 1000, -200, 1000 + L), fairway(-100, 0, 100, 4000)]);
  const thru = (L) => ship([gll(-300, 0), gll(-300, 1500), gll(0, 2400), gll(0, 3900)], [gll(-600, 0), gll(-600, 3900)], patch(L));
  const t30 = thru(30), t50 = thru(50);
  check("13h. ... AND NO SHALLOWER OUTSIDE THE CHANNEL (\"shallow\", SHALLOW_M 50 m; the review): the danger rule reads the "
        + "hard keep-outs and nothing else, so margin water is asked for itself - deep water first's own measure "
        + "(marginRuns), of the two routes. A band of margin water between her and the channel, which the moved route "
        + "must cross twice and her own never enters: her own ships, and the plan says why; with no band she is brought "
        + "in. On routes of its own, 40 m more margin water outside any channel is within the measure and 60 m is not, "
        + "said at the middle of the stretch",
        () => !across.error && !across.channel.taken.length && across.channel.refused.length === 1 && across.channel.refused[0].why === "shallow" && all(across.track, IN1, -300, 0.05)
              && !noBand.error && noBand.channel.taken.length === 1 && all(noBand.track, IN1, 50.0)
              && CF.CHANNEL_FIRST.SHALLOW_M === 50 && t30.why === null && t30.gainM > 1400 && t50.why === "shallow" && near(t50.at.e, -300, 1) && near(t50.at.n, 1025, 8),
        () => "the band: " + chSaid(across) + "; no band: " + chSaid(noBand) + "; a 30 m patch: " + JSON.stringify({ why: t30.why, gainM: Math.round(t30.gainM) })
              + "; a 50 m patch: " + JSON.stringify(t50.why) + " at " + (t50.at ? f0(t50.at.e) + ", " + f0(t50.at.n) : "-"));
  // the chart read to `eE` m east of the plane's origin: her route is 300 m west of it, the channel's lane 50 m east
  const box = (eE) => { const sw = GF.fromEN(-3000, -4000), ne = GF.fromEN(eE, 8000); return { W: sw.lon, S: sw.lat, E: ne.lon, N: ne.lat }; };
  const past = plan(W1, A1, B1, {}, {}, box(-150)), in99 = plan(W1, A1, B1, {}, {}, box(149)), in101 = plan(W1, A1, B1, {}, {}, box(151));
  const offBox = plan(W1, A1, B1, { CHANNEL_FIRST: false }, {}, box(-150));
  check("13i. ... AND NOT BEYOND THE WATER THE CHART WAS READ OVER (\"unread\"; the review): a channel within REACH_M of her "
        + "can lie past the edge of the water her own route was read with, and a plan that runs within CHART_EDGE_M (100 m) "
        + "of that edge is refused whole - a Go-To her own route planned came back \"uncharted\". Now her own route ships and "
        + "the stretch is said left: with the chart read to 150 m east of her route (the channel past its edge), and with "
        + "the channel's lane 99 m inside the edge; 101 m inside, she is brought in",
        () => !offBox.error && !past.error && !past.channel.taken.length && past.channel.refused.length === 1 && past.channel.refused[0].why === "unread" && all(past.track, IN1, -300, 0.05)
              && !in99.error && !in99.channel.taken.length && in99.channel.refused[0].why === "unread" && all(in99.track, IN1, -300, 0.05)
              && !in101.error && in101.channel.taken.length === 1 && all(in101.track, IN1, 50.0),
        () => "read to 150 m east of her route: " + chSaid(past) + "; the lane 99 m inside: " + chSaid(in99) + "; 101 m inside: " + chSaid(in101));
  // ── the measures themselves ──
  // a dredged cut charted over 1 km of the fairway (two charted areas, one water), and a channel that is no charted
  // area at all: a ring the model holds for a buoyed channel (`charted` not set), 400 m east of the fairway
  const OVER = world([fairway(-100, 0, 100, 4000), dredged(12, -100, 1000, 100, 2000)]);
  const bRing = [{ e: 300, n: 0 }, { e: 500, n: 0 }, { e: 500, n: 4000 }, { e: 300, n: 4000 }];
  const BUOYED = { ...W1, chans: [...W1.chans, { ring: bRing, bb: K.bbOf(bRing) }] };
  const upE = (e) => [gll(e, -100), gll(e, 3000)];
  check("13l. ... IN A CHARTED CHANNEL (inChannelM), EACH METER ONCE: where a dredged cut is charted over 1 km of a fairway "
        + "- two charted areas over one water - 3,000 m of route up it are 3,000 m in a channel, not 4,000; and a channel "
        + "the model holds from its buoys alone (no Fairway, no Dredged Area) is not a charted one: a route up it has not "
        + "a meter \"in the charted channel\"",
        () => OVER.chans.filter((c) => c.charted).length === 2 && near(CF.inChannelM(upE(-50), GF, OVER), 3000, 1)
              && BUOYED.chans.length === 2 && !BUOYED.chans[1].charted && CF.inChannelM(upE(400), GF, BUOYED) === 0 && near(CF.inChannelM(upE(-50), GF, BUOYED), 3000, 1),
        () => "over the cut: " + f1(CF.inChannelM(upE(-50), GF, OVER)) + " m of 3,100; up the buoyed channel: " + f1(CF.inChannelM(upE(400), GF, BUOYED))
              + " m; up the fairway beside it: " + f1(CF.inChannelM(upE(-50), GF, BUOYED)) + " m");
  // both routes IN the channel: her own for 1,000 m of it, the moved one for `L` m more
  const more = (L) => ship([gll(0, -500), gll(0, 1000 + L)], [gll(50, -500), gll(50, 1000)]);
  check("13m. ... MORE THAN HER OWN (the gain is the DIFFERENCE): with her own route already in the channel for 1,000 m, "
        + "a moved route in it for 30 m more is no more in it - 1,030 m in a channel is not 1,030 m gained - and one in it "
        + "for 75 m more is, said as 75 m",
        () => more(30).why === "no more" && more(75).why === null && near(more(75).gainM, 75, 11) && near(more(75).dLenM, 75, 0.01),
        () => "30 m more: " + JSON.stringify(more(30)) + "; 75 m more: " + JSON.stringify({ why: more(75).why, gainM: Math.round(more(75).gainM) }));
  // the chart read to 150 m east of a route at e -300: one at e -200 is within its edge (CHART_EDGE_M) as well
  const shipIn = (A, B, bbox) => { onWorld(W1, bbox); const r = P.channelShipFault({ kr: { route: A, marks: [] }, df: null }, { kr: { route: B, marks: [] }, df: null }, GF, W1, 5, 5, () => []);
    onWorld(W1); return r; };
  const upN = (e) => [gll(e, -500), gll(e, 3000)];
  const ownIn = shipIn(upN(0), upN(-300), box(-150)), ownOut = shipIn(upN(0), upN(-200), box(-150));
  check("13n. ... \"unread\" IS ASKED OF THE TWO ROUTES: the moved route beyond the read water is refused where her own "
        + "route is inside it - and not where her own runs within its edge as well (the plan is refused or stands on "
        + "that whichever ships; the moved route is no worse for it, and is judged on the rest)",
        () => ownIn.why === "unread" && !!ownIn.at && ownOut.why === null && ownOut.gainM > 2900,
        () => "her own inside the read water: " + JSON.stringify(ownIn.why) + "; her own within its edge too: " + JSON.stringify({ why: ownOut.why, gainM: Math.round(ownOut.gainM) }));
  // margin water that is NOT counted: a shoal patch 200 m long INSIDE the fairway (the channel she is brought into), and
  // 13h's patch outside it charted as a RIVER'S CHANNEL (a river band with a shallowest depth and no deepest)
  const inCh = worldM([area(10, 30, -20000, -20000, -100, 20000), area(10, 30, 100, -20000, 20000, 20000), area(10, 30, -100, -20000, 100, 1000),
                       area(10, 30, -100, 1200, 100, 20000), area(4.5, 6, -100, 1000, 100, 1200), fairway(-100, 0, 100, 4000)]);
  const upCh = [gll(0, 0), gll(0, 3900)], wide = [gll(-600, 0), gll(-600, 3900)];
  const riverCh = { role: "depth_area", cls: "Depth_Area", band: "enc_river", props: { DRVAL1: 4.5 }, geometry: { type: "Polygon", coordinates: rect(-400, 1000, -200, 1300) } };
  const patchR = (river) => worldM([area(10, 30, -20000, -20000, -400, 20000), area(10, 30, -200, -20000, 20000, 20000), area(10, 30, -400, -20000, -200, 1000),
                                    area(10, 30, -400, 1300, -200, 20000), river ? riverCh : area(4.5, 6, -400, 1000, -200, 1300), fairway(-100, 0, 100, 4000)]);
  const viaPatch = [gll(-300, 0), gll(-300, 1500), gll(0, 2400), gll(0, 3900)];
  const kRiver = patchR(true), inShoal = ship(upCh, wide, inCh), viaRiver = ship(viaPatch, wide, kRiver), viaShoal = ship(viaPatch, wide, patchR(false));
  const runsOf = (r, ko) => P.marginRuns(r, GF, ko, 5, []);
  check("13o. ... \"shallow\" COUNTS MARGIN WATER OUTSIDE EVERY CHANNEL, AND NO OTHER: 200 m of margin water inside the "
        + "fairway is the channel she is brought into (a run of margin water to the plan, none of it outside a charted "
        + "channel), and 300 m of a RIVER'S OWN CHANNEL on her way in is the deepest water that river has (the plan's "
        + "`channel` run) - the moved route ships through either; the same 300 m as plain margin water is refused",
        () => inCh.margin.polys.length === 1 && runsOf(upCh, inCh).length === 1 && runsOf(upCh, inCh)[0].m > 190 && !runsOf(upCh, inCh)[0].channel
              && inShoal.why === null && inShoal.gainM > 3800
              && kRiver.margin.sayOnly.length === 1 && runsOf(viaPatch, kRiver).length === 1 && runsOf(viaPatch, kRiver)[0].channel === true && runsOf(viaPatch, kRiver)[0].m > 290
              && viaRiver.why === null && viaRiver.gainM > 1400 && viaShoal.why === "shallow",
        () => "a shoal in the fairway: runs " + JSON.stringify(runsOf(upCh, inCh).map((r) => f0(r.m) + (r.channel ? " (river's channel)" : ""))) + ", " + JSON.stringify(inShoal.why)
              + "; a river's channel on the way in: runs " + JSON.stringify(runsOf(viaPatch, kRiver).map((r) => f0(r.m) + (r.channel ? " (river's channel)" : ""))) + ", " + JSON.stringify(viaRiver.why)
              + "; plain margin water there: " + JSON.stringify(viaShoal.why));
  // two fairways on her way: a band of margin water between her and the first, which only the moved route crosses, and
  // a bar of it right across the water beyond the second, which both routes cross - the moved route's LARGEST run
  const barBand = (bar, bandOn) => { const X = 20000, f = [];
    for (const [n0, n1, isBar] of [[-X, 9500, false], [9500, 10500, true], [10500, X, false]]) for (const [e0, e1, isBand] of [[-X, -260, false], [-260, -120, true], [-120, X, false]])
      f.push((isBar && bar) || (isBand && bandOn) ? area(4.5, 6, e0, n0, e1, n1) : area(10, 30, e0, n0, e1, n1));
    return worldM([...f, fairway(-100, 0, 100, 2000), fairway(-700, 6000, -500, 8000)]); };
  const bb = (bar, bandOn) => plan(barBand(bar, bandOn), gll(-300, -1500), gll(-300, 12500), { OPEN_WATER: false, NATURAL_CHANNELS: false });
  const both = bb(true, true), bandOnly = bb(false, true), barOnly = bb(true, false);
  const firstF = (t) => inRect(t, -100, 0, 100, 2000), secondF = (t) => inRect(t, -700, 6000, -500, 8000);
  check("13p. ... AND THE FAULT IS PLACED IN THE WATER HER OWN ROUTE DOES NOT CROSS (SHARED_M, 30 m; the second review): "
        + "past two fairways, with a band of margin water on her way into the first and a bar of it across the whole "
        + "water beyond the second. The bar is the moved route's largest run and BOTH routes cross it: placed there, the "
        + "fault cost the second stretch - the nearer - the first alone was shallow still, and both were refused, each "
        + "said \"shallow\". Placed in the band, which is the moved route's alone, it costs the first: she keeps her own "
        + "route past the first fairway and rides the second, bar or no bar - and with the bar and no band, both",
        () => CF.CHANNEL_FIRST.SHARED_M === 30
              && [both, bandOnly].every((r) => !r.error && r.channel.taken.length === 1 && near(en(r.channel.taken[0].at).n, 7005, 40) && r.channel.refused.length === 1
                    && r.channel.refused[0].why === "shallow" && near(en(r.channel.refused[0].at).n, 985, 40) && firstF(r.track) === 0 && secondF(r.track) > 1900
                    && near(eAtN(r.track, 1000), -300, 0.05))
              && !barOnly.error && barOnly.channel.taken.length === 2 && !barOnly.channel.refused.length && firstF(barOnly.track) > 1900 && secondF(barOnly.track) > 1900,
        () => "band + bar: " + chSaid(both) + ", " + f0(firstF(both.track)) + " m in the first and " + f0(secondF(both.track)) + " in the second; band alone: " + chSaid(bandOnly)
              + "; bar alone: " + chSaid(barOnly));
  // ... and where her own route runs beside every meter of it - a strip of margin water 20 m wide that the moved route
  // runs up the middle of for 400 m, her own route 25 m to the east of that, outside it
  const strip = worldM([area(10, 30, -20000, -20000, -310, 20000), area(10, 30, -290, -20000, 20000, 20000), area(10, 30, -310, -20000, -290, 1000),
                        area(10, 30, -310, 1400, -290, 20000), area(4.5, 6, -310, 1000, -290, 1400), fairway(-100, 0, 100, 4000)]);
  const alongIt = [gll(-300, 0), gll(-300, 1500), gll(0, 2400), gll(0, 3900)], besideIt = [gll(-275, 0), gll(-275, 3900)];
  const sStrip = ship(alongIt, besideIt, strip);
  check("13r. ... AND STILL PLACED WHERE HER OWN ROUTE IS BESIDE ALL OF IT: 400 m of a strip of margin water the moved "
        + "route runs up, her own route 25 m off and outside it - none of the run is more than SHARED_M from her own "
        + "route, and the fault is the run's own place, as it was: a fault with no place is the whole leg's",
        () => runsOf(alongIt, strip).length === 1 && near(runsOf(alongIt, strip)[0].m, 400, 25) && runsOf(besideIt, strip).length === 0
              && sStrip.why === "shallow" && !!sStrip.at && near(sStrip.at.e, -300, 1) && near(sStrip.at.n, 1200, 30),
        () => "runs: moved " + JSON.stringify(runsOf(alongIt, strip).map((r) => f0(r.m))) + ", her own " + JSON.stringify(runsOf(besideIt, strip).map((r) => f0(r.m)))
              + "; " + JSON.stringify(sStrip.why) + " at " + (sStrip.at ? f0(sStrip.at.e) + ", " + f0(sStrip.at.n) : "nowhere"));
  // two channels on her way, an islet in the middle of the second
  const TWICE = world([fairway(-100, 0, 100, 2000), fairway(-100, 5000, 100, 7000), land(-40, 5950, 40, 6050)]);
  const two = plan(TWICE, gll(-300, -1500), gll(-300, 9500), { OPEN_WATER: false });
  check("13j. ONE STRETCH AT FAULT COSTS THAT STRETCH, NOT THE LEG (the review): a leg past two channels with an islet in "
        + "the middle of the second. All or nothing, the first - 2 km of fairway on her way - was lost to an islet 4 km "
        + "further on, and both were said left for the danger. Now the leg is laid again without the stretch nearest the "
        + "fault: she rides the first channel's starboard side, keeps her own route past the second, and the plan says "
        + "one taken and one left, and why",
        () => !two.error && two.channel.taken.length === 1 && near(two.channel.taken[0].m, 1995, 15) && two.channel.refused.length === 1
              && two.channel.refused[0].why === "danger" && near(two.channel.refused[0].m, 1995, 15)
              && all(two.track, [500, 1000, 1500], 50.0) && all(two.track, [5500, 6000, 6500, 8000], -300, 0.05) && two.channel.gainM > 1900,
        () => chSaid(two) + "; e " + es(two.track, [500, 1000, 1500, 3500, 5500, 6000, 6500, 8000]));
  // ... the pass itself, with stages and a judge of its own, over FOUR channels in a row: a mark the moved route has
  // wrong (placed in the fourth channel) for as long as `stillWrong(route)`
  const FOUR = world([0, 5000, 10000, 15000].map((n) => fairway(-100, n, 100, n + 2000)));
  const p4 = [gll(-300, -1500), gll(-300, 18500)], MARK = { e: 0, n: 16000 };
  const passes = (route) => { const t = route.map(en); let m = Infinity;       // (within 150 m of the mark: in its channel)
    for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i], dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy;
      const s = l2 > 0 ? Math.max(0, Math.min(1, ((MARK.e - a.e) * dx + (MARK.n - a.n) * dy) / l2)) : 0; m = Math.min(m, Math.hypot(MARK.e - a.e - s * dx, MARK.n - a.n - s * dy)); }
    return m < 150; };
  const four = (stillWrong, place = true) => drive((own, route) => [{ proper: own || !stillWrong(route), inside: false, ...(place ? { k: { m: MARK } } : {}) }], FOUR, p4);
  const one = four(passes), follows = four(() => true), nowhere = four(() => true, false), fine = four(() => false);
  check("13k. ... THE PASS (RETRIES, 2): over four channels in a row, a mark wrong only while the fourth is taken costs "
        + "the fourth alone - three stand, and the leg was planned three times (the moved path, her own, the moved path "
        + "again); a fault that follows her to the next stretch, and the next, is tried twice more and then her own route "
        + "ships, all four said left; and a fault with no place of its own is the whole leg's at once",
        () => CF.CHANNEL_FIRST.RETRIES === 2 && fine.out.cf.taken.length === 4 && fine.runs.length === 2
              && one.out.which === "moved" && one.out.cf.taken.length === 3 && one.out.cf.refused.length === 1 && one.out.cf.refused[0].why === "mark"
              && one.runs.length === 3 && one.runs[1] === p4 && !passes(one.out.kr.route) && one.out.cf.gainM > 5400
              && follows.out.which === "own" && follows.runs.length === 4 && !follows.out.cf.taken.length && follows.out.cf.refused.length === 4
              && follows.out.cf.refused.every((x) => x.why === "mark")
              && nowhere.out.which === "own" && nowhere.runs.length === 2 && nowhere.out.cf.refused.length === 4,
        () => "all fine: " + fine.out.cf.taken.length + " taken, " + fine.runs.length + " runs; wrong in the fourth: ships " + one.out.which + ", " + one.out.cf.taken.length + " taken, refused "
              + whys(one.out.cf) + ", " + one.runs.length + " runs; follows her: ships " + follows.out.which + ", refused " + whys(follows.out.cf) + ", " + follows.runs.length
              + " runs; no place: ships " + nowhere.out.which + ", " + nowhere.runs.length + " runs");
}

// ── 13d. ... and through A BUOY OUTRANKS OPEN WATER ──────────────────────────────────────────────────────────────────
{
  // passage.js buoysOutrankOpenWater plans the leg again where the wider way leaves a mark wrong (tests/open_water.js 5c):
  // channel first's answer must be the one for the pass that SHIPS. Driven with passes and a judge of its own - a mark
  // at the plane's origin, a router's leg all within its hold (so the leg held past it is the router's own).
  const M = { e: 0, n: 0 }, from = gll(0, -60), to = gll(0, 60), routerLeg = [gll(20, 0), to], owLeg = [gll(900, 0), to];
  const drive = (properOf) => { let n = 0;
    const pass = () => { n++; return { kr: { tag: n === 1 ? "held" : "router", marks: [{ m: M }] }, df: null, cf: { taken: [n === 1 ? "held" : "router"], refused: [] } }; };
    const out = P.buoysOutrankOpenWater(from, to, GF, { polys: [], lines: [], points: [] }, 5, routerLeg, owLeg,
      { kr: { tag: "wide", marks: [{ m: M }] }, df: null, cf: { taken: ["wide"], refused: [] } }, pass,
      (kr) => [{ k: kr.marks[0], proper: properOf(kr.tag), inside: false }], null);
    return out.cf.taken[0] + (out.router ? " (router)" : out.held ? " (held)" : ""); };
  const PJ = fs.readFileSync(JS("passage.js"), "utf8").split("\r\n").join("\n");
  const kept = drive(() => true), held = drive((t) => t !== "wide"), router = drive((t) => t === "router"), nobody = drive(() => false);
  check("13d. ... AND THROUGH \"A BUOY OUTRANKS OPEN WATER\": where the wider way leaves a mark wrong and the leg is planned "
        + "again, what the plan says of channel first is the answer for the pass that SHIPS - the held plan's, or the "
        + "close-in leg's - and the wider way's own where that stands; both planners take it from there",
        () => kept === "wide" && held === "held (held)" && router === "router (router)" && nobody === "wide"
              && (PJ.match(/\(\{kr, df, cf\} = B\); leg = B\.leg;/g) || []).length === 2,
        () => [kept, held, router, nobody].join("; ") + "; taken from it in " + (PJ.match(/\(\{kr, df, cf\} = B\); leg = B\.leg;/g) || []).length + " planners");
}

// ── 14. the plan says it; routePlan ──────────────────────────────────────────────────────────────────────────────────
{
  // W1 with an islet on the straight line 150 m ahead of her, well short of the channel: the router bends the leg round
  // it. (Nearer the channel - at n -900..-800, where the way in to it begins - the moved route is boxed round the islet
  // with turns her own route does not make, and her own ships: "turn", 12f.)
  const BENT = world([fairway(-100, 0, 100, 4000), land(-330, -1350, -270, -1250)]);
  const rp = (ko, keepRightAll, ropts, sw = {}) => withV(sw, () => { onWorld(ko); const r = P.routePlan(A1, [B1], keepRightAll, 0, undefined, ropts);
    r.track = [A1, ...r.route].map(en); return r; });
  const took = (r) => (r.channel ? r.channel.taken.map((t) => "leg " + t.leg + ": " + f0(t.m) + " m").join(", ") || "none" : "null");
  // (the bent leg with open water first off, as in 11: on, it takes the leg a kilometer wide of the islet and the channel)
  const drawn = rp(W1, true), drawnAll = rp(W1, true, { openWater: "all" }), planned = rp(W1, false), bent = rp(BENT, true, undefined, { OPEN_WATER: false });
  const off = rp(W1, false, undefined, { CHANNEL_FIRST: false });
  check("14. routePlan ASKS IT OF THE LEGS OPEN WATER FIRST IS ASKED OF: a DRAWN transit's own line stands where it is clear "
        + "(not asked: no `channel`); the same leg where the router had to bend it round an islet, or told \"all\" (a "
        + "passage's sections), is brought into the channel; a PLAN's approach always; and OFF, none - each stretch said "
        + "with its leg",
        () => drawn.channel === null && all(drawn.track, IN1, -300, 0.05)
              && took(drawnAll) === "leg 0: 4025 m" && all(drawnAll.track, IN1, 50.0)
              && took(planned) === "leg 0: 4025 m" && all(planned.track, IN1, 50.0)
              && bent.channel && bent.channel.taken.length === 1 && bent.channel.taken[0].leg === 0 && all(bent.track, [1500, 2000, 3000], 50.0)
              && off.channel === null && all(off.track, IN1, -300, 0.05),
        () => "drawn: " + took(drawn) + "; told all: " + took(drawnAll) + "; a plan: " + took(planned) + "; bent: " + took(bent) + "; off: " + took(off));
  // a transit of two legs, each past a channel of its own (the second leg's 12 km on); and one whose only channel is
  // the dredged cut of 13g - margin water, which deep water first takes her back out of
  const LEGS = world([fairway(-100, 0, 100, 4000), fairway(-100, 12000, 100, 16000)]);
  const both = withV({}, () => { onWorld(LEGS); return P.routePlan(A1, [gll(-300, 8000), gll(-300, 17500)], true, 0, undefined, { openWater: "all" }); });
  const sea4 = [area(10, 30, -20000, -20000, -100, 20000), area(10, 30, 100, -20000, 20000, 20000), area(10, 30, -100, -20000, 100, 0), area(10, 30, -100, 4000, 100, 20000)];
  const cut = rp(worldM([...sea4, dredged(5.0, -100, 0, 100, 4000)]), false);
  check("14b. ... AND WHAT THE ROUTE THAT SHIPS GAINED AND COST, every leg's together: a plan's approach brought into 4 km "
        + "of channel says 4.01 km more of her route in it and 116 m longer - the two ROUTES', not the stretch as laid "
        + "(97 m, check 1); two legs each brought into a channel say the sum; and a plan with stretches left and none "
        + "taken carries the refusals alone, with no gain to word",
        () => planned.channel && near(planned.channel.gainM, 4007, 12) && near(planned.channel.dLenM, 116, 6)
              && both.channel && both.channel.taken.length === 2 && both.channel.taken.map((t) => t.leg).join() === "0,1"
              && near(both.channel.gainM, 2 * planned.channel.gainM, 30) && near(both.channel.dLenM, 2 * planned.channel.dLenM, 20)
              && cut.channel && !cut.channel.taken.length && cut.channel.refused.length === 1 && cut.channel.refused[0].why === "no more" && cut.channel.refused[0].leg === 0
              && !("gainM" in cut.channel) && all(cut.track, IN1, -300, 0.05),
        () => "a plan: gain " + f0(planned.channel.gainM) + " m, " + f0(planned.channel.dLenM) + " m longer; two legs: " + (both.channel ? both.channel.taken.map((t) => "leg " + t.leg).join(", ")
              + ", gain " + f0(both.channel.gainM) + " m, " + f0(both.channel.dLenM) + " m longer" : "null") + "; the dredged cut: " + JSON.stringify(cut.channel && { taken: cut.channel.taken.length, refused: cut.channel.refused.map((x) => x.why + " leg " + x.leg) }));
}

// ── 15. the worker ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const job = (Vx) => routeReply({ id: 1, op: "route", args: { start: A1, wps: [B1], keepRightAll: false, standoffM: 0 },
    ko: { id: "w1", n: koCount(W1) }, models: [{ id: "w1", ko: W1 }], keep: [],
    state: { V: { ...V, ...SW, ...Vx }, nogo: { ready: true, buffer: 5, bbox: null, unread: null, ais: null }, frameRef: GF.ref } });
  const w1 = job({}), w2 = job({ CHANNEL_FIRST: false });
  Object.assign(V, SW);                                            // (routeReply writes the shared V: put the defaults back)
  const eOf = (w) => (w.ok ? eAtN([A1, ...w.out.route].map(en), 2000) : null);
  check("15. THE WORKER (route_job.js) plans with the page's switch: a job with the V block as the page holds it brings the "
        + "leg into the channel and says so; with CHANNEL_FIRST false in the block, her route as the search found it",
        () => w1.ok && w1.out.channel && w1.out.channel.taken.length === 1 && near(eOf(w1), 50.0) && w2.ok && w2.out.channel === null && near(eOf(w2), -300, 0.05),
        () => "on: e " + f1(eOf(w1)) + ", taken " + (w1.ok && w1.out.channel ? w1.out.channel.taken.length : w1.error) + "; off: e " + f1(eOf(w2)) + ", channel " + (w2.ok ? w2.out.channel : w2.error));
}

// ── 16. the words ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const fmt = (m) => (m >= 1000 ? (m / 1000).toFixed(2) + " km" : Math.round(m) + " m");
  const t1 = { m: 4025, offM: 201, lenOld: 5225, lenNew: 5322 }, t2 = { m: 800, offM: 320, lenOld: 1500, lenNew: 1420 }, t3 = { m: 300, offM: 80, lenOld: 900, lenNew: 930 };
  const r = (why) => ({ why, m: 500, at: null });
  // (what a plan carries: the stretches as laid, and - of the route that SHIPS against the route her own path came to -
  //  how much more of it lies in a charted channel, and how much longer it is)
  const cf = (taken, gainM, dLenM, refused = []) => ({ taken, refused, gainM, dLenM });
  check("16. THE BANNER (channelNote) SAYS WHAT SHIPPED (the review: said of the stretch as laid, a Go-To at Boston read "
        + "\"360 m shorter\" of a route 1.7 km longer than her own): how much more of her route is in a charted channel than "
        + "the route she would have had, and what that cost - \"channel first: 4.01 km more of her route in the charted "
        + "channel beside it, 116 m longer\"; shorter said as shorter, a change under 50 m not at all; a plan that carries no "
        + "gain says only that she was brought in; and nothing where nothing was taken (a refusal is the Intent card's)",
        () => CF.channelNote(cf([t1], 4007, 116), fmt) === "channel first: 4.01 km more of her route in the charted channel beside it, 116 m longer"
              && CF.channelNote(cf([t2], 800, -80), fmt) === "channel first: 800 m more of her route in the charted channel beside it, 80 m shorter"
              && CF.channelNote(cf([t3], 300, 49), fmt) === "channel first: 300 m more of her route in the charted channel beside it"
              && CF.channelNote(cf([t3], 300, -50), fmt) === "channel first: 300 m more of her route in the charted channel beside it, 50 m shorter"
              && CF.channelNote(cf([t1, t2], 4825, 17)) === "channel first: 4825 m more of her route in the charted channel beside it"
              && CF.channelNote({ taken: [t1], refused: [] }, fmt) === "channel first: her route brought into the charted channel beside it"
              && CF.channelNote({ taken: [], refused: [r("no gain")] }, fmt) === "" && CF.channelNote({ taken: [], refused: [r("no more")], gainM: 500, dLenM: 90 }, fmt) === ""
              && CF.channelNote(null, fmt) === "" && CF.channelNote(undefined) === "",
        () => CF.channelNote(cf([t1], 4007, 116), fmt) + " || " + CF.channelNote(cf([t2], 800, -80), fmt) + " || " + CF.channelNote({ taken: [t1], refused: [] }, fmt));
  const why = CF.channelWhy(cf([t1, t2], 4700, 120, [r("no gain"), r("mark"), r("no gain")]), fmt);
  const REASONS = { "no gain": /not on her way$/, "too long": /too long a way round$/, blocked: /no clear way into it$/, "no room": /no room to bring her into it$/,
    mark: /leave a buoy on its wrong hand that her own route keeps$/, berth: /pass an offshore buoy inside its berth, which her own route does not$/,
    danger: /pass a danger closer than her own route does$/,
    turn: /turn her sharply where her own route does not$/, shallow: /through more shallow water outside the channel than her own route$/,
    unread: /beyond the water the chart was read over$/, "no more": /the route it came to is no more in the charted channel than her own$/ };
  const each = Object.keys(REASONS).map((w) => CF.channelWhy({ taken: [], refused: [r(w)] }, fmt));
  check("16b. THE INTENT CARD (channelWhy): a lane line for what was brought in - how much of her route ran beside a "
        + "channel and how far outside it at the most, as it was laid, then what the route that ships gained and cost - "
        + "and a route line for each stretch left as routed, with why in the operator's words, each reason once: the "
        + "laying's four and the seven the route that ships is judged on; one line apiece, none for a plan channel first "
        + "had nothing to say of",
        () => why.length === 2 && why[0].t === "lane"
              && why[0].s === "channel first: 4.83 km of her route ran beside a charted channel, up to 320 m outside it, and was brought into it - 4.70 km more of her route in the charted channel beside it, 120 m longer"
              && why[1].t === "route" && why[1].s === "channel first: 3 stretches beside a charted channel left as routed - not on her way; it would leave a buoy on its wrong hand that her own route keeps"
              && each.length === 11 && each.every((x, i) => x.length === 1 && x[0].t === "route" && /^channel first: 1 stretch beside a charted channel left as routed - /.test(x[0].s)
                                                          && Object.values(REASONS)[i].test(x[0].s))
              && CF.channelWhy(null, fmt).length === 0 && CF.channelWhy({ taken: [], refused: [] }, fmt).length === 0
              && /and was brought into it - 4\.01 km more of her route in the charted channel beside it, 116 m longer$/.test(CF.channelWhy(cf([t1], 4007, 116), fmt)[0].s),
        () => why.map((x) => x.t + ": " + x.s).join(" || "));
  // ... and the Go-To's own plan words them: the banner from `plan.channel`
  check("16c. ... and the plan of 1 words it from what it carries: 4.0 km more of her route in the channel, a hundred and "
        + "some meters longer - the route that ships against her own, not the stretch as laid (4.03 km, 97 m); the plan "
        + "of 2 (off) words nothing",
        () => /^channel first: 4\.0\d km more of her route in the charted channel beside it, 1\d\d m longer$/.test(CF.channelNote(up.channel, fmt))
              && near(up.channel.gainM, 4007, 12) && near(up.channel.dLenM, lenOf(up.track) - 7000, 0.5)
              && CF.channelNote(null, fmt) === "" && CF.channelWhy(up.channel, fmt).length === 1,
        () => CF.channelNote(up.channel, fmt) + " (gain " + f1(up.channel.gainM) + " m, " + f1(up.channel.dLenM) + " m longer; her route " + f0(lenOf(up.track)) + " m against 7000)");
  // ... against the route that ships WITHOUT channel first (passage.js channelGainShipped), with a judge of its own:
  // the plan as it ships rides the fairway; her own route on the leg is 300 m west of it; and judged by the buoys, the
  // route that ships with channel first off is another one again - in the fairway for its last 1.2 km
  const sRoute = [gll(0, -500), gll(0, 4500)], ownRoute = [gll(-300, -500), gll(-300, 4500)], offRoute = [gll(-300, -500), gll(-300, 2500), gll(0, 3000), gll(0, 4500)];
  const shipped = { kr: { route: sRoute }, df: null, cf: { path: sRoute, taken: [t1], refused: [], asked: 1, gainM: 4002, dLenM: 0 } };
  const ownLeg = { kr: { route: ownRoute }, df: "her own" }, leftCf = { path: ownRoute, taken: [], refused: [r("mark")], asked: 1 };
  let judged = null;
  const plainOf = () => { throw new Error("planned again"); };
  const outrank = (Pq, pass) => { judged = { Pq, pass }; return { kr: { route: offRoute }, df: null, cf: null, leg: [], held: 0, router: true }; };
  onWorld(W1);
  const gained = P.channelGainShipped(shipped, ownLeg, plainOf, outrank, GF, W1), judged1 = judged;
  judged = null;
  const left = P.channelGainShipped({ kr: { route: ownRoute }, df: null, cf: leftCf }, ownLeg, plainOf, outrank, GF, W1), judged2 = judged;
  const PJ16 = fs.readFileSync(JS("passage.js"), "utf8").split("\r\n").join("\n");
  const wiredGain = [/\(\{kr, df, cf\} = B\); leg = B\.leg; owHeld = B\.held;\n[^\n]*\n {4}cf = channelGainShipped\(\{kr, df, cf\}, first\.own \|\| first, plainLeg, outrank, ref, ko\);/,
                     /\(\{kr, df, cf\} = B\); leg = B\.leg; owEntry\.held = B\.held;\n[^\n]*\n {8}cf = channelGainShipped\(\{kr, df, cf\}, first\.own \|\| first, plainLeg, outrank, ref, kL\);/].map((re) => re.test(PJ16));
  // (routePlan's leg on the model it was laid on, `kL`: a transit's with the watch circles, or without where they closed it -
  //  watch_circles.js, 2026-12-03)
  check("16d. ... AND WHAT IT GAINED IS SAID AGAINST THE ROUTE THAT SHIPS WITHOUT IT (passage.js channelGainShipped; the "
        + "second review): on an open-water leg the buoys judge what ships, and they can leave a different leg standing "
        + "with channel first than without it - so her own route on the leg is judged by the buoys as the plan was, with "
        + "the stages that run WITHOUT channel first, and the two numbers are the plan's against that: here 4.00 km in "
        + "the channel against 1.20, and 83 m SHORTER - not the 4.00 km and 0 m her own route on the leg gave. Nothing "
        + "is judged where nothing was taken, and both planners say it so, after the buoys have had their say",
        () => near(gained.gainM, CF.inChannelM(sRoute, GF, W1) - CF.inChannelM(offRoute, GF, W1), 0.01) && near(gained.gainM, 2804, 3)
              && near(gained.dLenM, 5000 - lenOf(offRoute.map(en)), 0.01) && near(gained.dLenM, -83.1, 0.5)
              && gained.taken === shipped.cf.taken && gained.path === sRoute && gained !== shipped.cf && shipped.cf.gainM === 4002
              && judged1.Pq.kr === ownLeg.kr && judged1.Pq.df === "her own" && judged1.Pq.cf === null && judged1.pass === plainOf
              && left === leftCf && judged2 === null && P.channelGainShipped({ kr: { route: ownRoute }, df: null, cf: null }, ownLeg, plainOf, outrank, GF, W1) === null
              && CF.channelNote(gained, fmt) === "channel first: 2.80 km more of her route in the charted channel beside it, 83 m shorter"
              && wiredGain[0] && wiredGain[1],
        () => "said: " + CF.channelNote(gained, fmt) + " (gain " + f1(gained.gainM) + " m, " + f1(gained.dLenM) + " m; against her own route on the leg it read "
              + f0(CF.inChannelM(sRoute, GF, W1) - CF.inChannelM(ownRoute, GF, W1)) + " m and 0 m); wired in " + wiredGain.filter(Boolean).length + " planners");
}

// ── 17. the page ─────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const row = (H.match(/<div class="prow" title="([^"]*)"><label>Channel first<\/label><select id="enf_channel">(.*?)<\/select><\/div>/) || []);
  const tip = (row[1] || "").split("&#10;"), sentences = (tip[0] || "").split(/(?<=[.;]) (?=[A-Z])/).length;
  check("17. THE PAGE'S SWITCH (Route rules, \"Channel first\"): First, selected, and Off; its bubble two sentences and where "
        + "the manual has more; changing it sets V.CHANNEL_FIRST and re-words the Route rules summary",
        () => /<option value="first" selected>First<\/option><option value="off">Off<\/option>/.test(row[2] || "")
              && tip.length === 2 && sentences === 2 && tip[1] === "More: Operations manual 6.4 Keeping right in channels"
              && /\$\("#enf_channel"\)\.onchange = \(\)=>\{ V\.CHANNEL_FIRST = \$\("#enf_channel"\)\.value !== "off"; pathReadings\(\); \};/.test(H)
              && /v\("#enf_channel"\) === "off" \? " · channel first off" : ""/.test(grab("pathReadings")),
        () => "bubble: " + tip.join(" | ") + " (" + sentences + " sentences)");
  const banners = H.split("channelNote(plan.channel, fmtDist)").length - 1;
  const order = /\[openWaterNote\(plan\.openWater, fmtDist\), channelNote\(plan\.channel, fmtDist\), buoyageNote\(plan\.lane, plan\.partial, plan\.how\)/;
  check("17b. THE PAGE SAYS WHAT IT DID: the three banners (a Go-To's, an RTH's, a transit's) each carry channelNote between "
        + "open water first's note and the keep-right banner; the Intent card pushes channelWhy for every plan; the words are "
        + "imported from channelfirst.js; and the model's signature and the log's manifest carry the switch",
        () => banners === 3 && (H.match(new RegExp(order.source, "g")) || []).length === 3
              && /w\.push\(\.\.\.channelWhy\(plan\.channel, fmtDist\)\);/.test(grab("setPlanIntent"))
              && /import \{ APPROACH, channelNote, channelWhy \} from "\/static\/js\/channelfirst\.js";/.test(H)
              && /V\.OPEN_WATER !== false, V\.CHANNEL_FIRST !== false,/.test(grab("nogoModelSig"))
              && /channel_first: V\.CHANNEL_FIRST !== false/.test(H),
        () => banners + " banners; intent " + /channelWhy/.test(grab("setPlanIntent")) + "; signature " + /CHANNEL_FIRST/.test(grab("nogoModelSig")));
}

// ── 18. the seaward end ──────────────────────────────────────────────────────────────────────────────────────────────
// WE: a charted fairway 300 m wide and 8 km long up the n axis (e -150..150, n 0..8000), her destination at its north
// end. From 3 km west of its south end and 500 m short of it her own route closes on it at 20 degrees and meets it 400 m
// from her destination - no stretch of it runs BESIDE the fairway and along it, so channel first alone asks nothing.
{
  const WE = world([fairway(-150, 0, 150, 8000)]);
  const ZE = gll(0, 7900), AE = gll(-3000, -500), UP = [500, 1000, 3000, 5000, 7000];
  const boxE = (e0, n0, e1, n1) => { const a = GF.fromEN(e0, n0), b = GF.fromEN(e1, n1); return { W: a.lon, S: a.lat, E: b.lon, N: b.lat }; };
  const WIDE = boxE(-12000, -6000, 6000, 12000), EDGE = boxE(-12000, -6000, 1500, 12000);
  const joinedE = plan(WE, AE, ZE, {}, {}, WIDE), eastE = plan(WE, gll(3000, -500), ZE, {}, {}, WIDE);
  const offE = plan(WE, AE, ZE, { CHANNEL_FIRST: false }, {}, WIDE);
  const ent = (r) => (r.channel && r.channel.taken.length === 1 && r.channel.taken[0].entry ? r.channel.taken[0] : null);
  const entries = (r) => (r.channel ? [...r.channel.taken, ...r.channel.refused].filter((x) => x.entry) : []);
  check("18. JOINED AT ITS SEAWARD END (Andy, 2026-12-04: \"yes, join at the seaward end\"; channelfirst.js approachEntry): a "
        + "Go-To whose own route closes on a charted fairway at 20 degrees and meets it 400 m from her destination is taken "
        + "to its south end, lined up with it before she reaches it, and up all 8 km of it a quarter of its width in from "
        + "its starboard edge (75 m east of its middle) - and the same from its other side; the plan says it, joined 7.76 "
        + "km out along it; OFF, her own route",
        () => !joinedE.error && !!ent(joinedE) && near(ent(joinedE).outM, 7763, 30) && all(joinedE.track, UP, 75, 3)
              && Math.abs(eAtN(joinedE.track, -150)) < 100 && joinedE.approachRead === null
              && !eastE.error && !!ent(eastE) && all(eastE.track, UP, 75, 3) && Math.abs(eAtN(eastE.track, -150)) < 100
              && !offE.error && offE.channel === null && near(eAtN(offE.track, 3000), -1750, 2),
        () => "joined: " + chSaid(joinedE) + ", e " + es(joinedE.track, [-150, ...UP]) + "; from the east: " + chSaid(eastE)
              + ", e " + es(eastE.track, [-150, ...UP]) + "; off: e " + es(offE.track, [3000]));
  const behindE = plan(WE, gll(-3000, 9000), ZE, {}, {}, WIDE), inE = plan(WE, gll(0, 3000), ZE, {}, {}, WIDE);
  // (each of the two "on her way" tests alone: a start nearer her destination than the end is, but nearer the end than
  //  her destination - and a destination near the fairway's south end, its only end past her destination from a start
  //  9.4 km west of it, her straight way to that end clear of the fairway (so not across it). With either test off,
  //  each is refused "too long" where it is not asked at all.)
  const seawardE = plan(WE, gll(-4500, 2500), ZE, {}, {}, WIDE), pastE = plan(WE, gll(-9000, 3000), gll(0, 300), {}, {}, WIDE);
  const lineE = plan(WE, gll(0, -1500), ZE, {}, {}, WIDE);
  check("18b. ... NEVER BACK OUT TO SEA FOR IT, NOR PAST HER DESTINATION, NOR FROM INSIDE IT, NOR WHERE HER OWN ROUTE "
        + "TAKES IT UP AT ITS END: from 3 km west of her destination and 1.1 km past it, or 4.5 km west and 5.4 km short of "
        + "it (the end farther from her destination than she is), nothing of the end is asked - her own route, straight; "
        + "nor of an end beyond her destination (a destination 300 m into the fairway, from 9.4 km west of it); nor from "
        + "inside the fairway; nor from 1.5 km south of the end on its line (her own route takes it up there: MIN_GAIN_M)",
        () => !behindE.error && !entries(behindE).length && behindE.approachRead === null && near(lenOf(behindE.track), Math.hypot(3000, 1100), 1)
              && !seawardE.error && !entries(seawardE).length && !pastE.error && !entries(pastE).length
              && !inE.error && !entries(inE).length && inE.approachRead === null && !lineE.error && !entries(lineE).length,
        () => "behind: " + chSaid(behindE) + ", " + f0(lenOf(behindE.track)) + " m; seaward of her: " + chSaid(seawardE) + "; past her destination: "
              + chSaid(pastE) + "; in it: " + chSaid(inE) + "; on its line: " + chSaid(lineE));
  const farE = plan(WE, gll(-7000, 1500), ZE, {}, {}, WIDE);
  check("18c. ... AND NO ABSURD DETOUR (channel first's own cap, DETOUR 1.5): from 7 km west of the fairway the way round "
        + "its end is 15 km against her own 9.5 km - refused \"too long\", her own route",
        () => !farE.error && !ent(farE) && entries(farE).length === 1 && entries(farE)[0].why === "too long"
              && near(lenOf(farE.track), Math.hypot(7000, 6400), 1),
        () => chSaid(farE) + ", " + f0(lenOf(farE.track)) + " m");
  const edgeE = plan(WE, AE, ZE, {}, {}, EDGE);
  const rd = edgeE.approachRead && edgeE.approachRead.length === 1 ? en(edgeE.approachRead[0]) : null;
  check("18d. ... AN END PAST THE WATER READ IS READ FIRST: with the chart read to 1.5 km east of the fairway (its end "
        + "within READ_EDGE_M, 3 km, of the edge) the end is not joined - refused \"end unread\", her own route - and "
        + "handed back to be read (`approachRead`: the end itself, which the edge was asked of)",
        () => CF.APPROACH.READ_EDGE_M === 3000 && CF.APPROACH.READ_PAD_M === 3500
              && CF.APPROACH.READ_EDGE_M >= CF.APPROACH.BRIDGE_M + CF.APPROACH.END_M && CF.APPROACH.READ_PAD_M > CF.APPROACH.READ_EDGE_M
              && !edgeE.error && !ent(edgeE) && entries(edgeE).length === 1
              && entries(edgeE)[0].why === "end unread"
              && !!rd && Math.abs(rd.e) < 200 && near(rd.n, 12, 15) && near(eAtN(edgeE.track, 3000), -1750, 2),
        () => chSaid(edgeE) + "; read " + (rd ? f0(rd.e) + ", " + f0(rd.n) : JSON.stringify(edgeE.approachRead)));
  const rpE = (bbox) => withV({}, () => { onWorld(WE, bbox); const r = P.routePlan(AE, [ZE], false, 0); onWorld(WE);
    r.track = [AE, ...r.route].map(en); return r; });
  const legE = rpE(WIDE), legEdge = rpE(EDGE);
  check("18e. ... A TRANSIT'S LEGS THE SAME (routePlan): a plan's approach joined at the end, its leg said; past the water "
        + "read, refused and handed back",
        () => legE.channel && legE.channel.taken.length === 1 && legE.channel.taken[0].entry && legE.channel.taken[0].leg === 0
              && all(legE.track, UP, 75, 3) && legE.approachRead === null
              && legEdge.channel && !legEdge.channel.taken.length && legEdge.channel.refused.some((x) => x.entry && x.why === "end unread")
              && legEdge.approachRead && legEdge.approachRead.length === 1,
        () => "leg: " + JSON.stringify(legE.channel && legE.channel.taken.map((x) => [!!x.entry, x.leg])) + ", e " + es(legE.track, UP)
              + "; past the read: " + JSON.stringify(legEdge.channel && legEdge.channel.refused.map((x) => x.why)));
  const fmt = (m) => (m >= 1000 ? (m / 1000).toFixed(2) + " km" : Math.round(m) + " m");
  const note = CF.channelNote(joinedE.channel, fmt), why = CF.channelWhy(joinedE.channel, fmt);
  const whyFar = CF.channelWhy(farE.channel, fmt), whyEdge = CF.channelWhy(edgeE.channel, fmt);
  const two = CF.channelWhy({ taken: [{ entry: true, m: 5000, outM: 6000, offM: 0 }, { entry: true, m: 4000, outM: 4500, offM: 0 }], refused: [], gainM: 3000, dLenM: 900 }, fmt);
  const outNote = CF.channelNote({ taken: [{ entry: true, m: 5000, outM: 6000, offM: 0 }], refused: [], gainM: 3000, dLenM: 900 }, fmt);
  const whyRun = CF.channelWhy({ taken: [], refused: [{ entry: true, why: "unread", m: 4000 }] }, fmt);
  check("18f. THE WORDS: the banner and the Intent card say the approach was joined at its seaward end and how far out "
        + "along it, then what the route that ships gained and cost, in charted channels; a transit's two said as two; "
        + "and an end not joined, and why - its own words for an END past the water read, and channel first's for a "
        + "route the entry came to that runs past it",
        () => /^channel first: joined the charted approach at its seaward end, 7\.7\d km out along it - \d\.\d\d km more of her route in charted channels, \d\.\d\d km longer$/.test(note)
              && why.length === 1 && why[0].t === "lane" && why[0].s === note
              && whyFar.length === 1 && whyFar[0].t === "route" && whyFar[0].s === "channel first: the charted approach's seaward end not joined - too long a way round"
              && whyEdge.length === 1 && whyEdge[0].s === "channel first: the charted approach's seaward end not joined - its end lies past the water the chart was read over"
              && two.length === 1 && two[0].s === "channel first: joined 2 charted approaches at their seaward ends - 3.00 km more of her route in charted channels, 900 m longer"
              && outNote === "channel first: joined the charted approach at its seaward end, 6.00 km out along it - 3.00 km more of her route in charted channels, 900 m longer"
              && whyRun.length === 1 && whyRun[0].s === "channel first: the charted approach's seaward end not joined - it would take her beyond the water the chart was read over",
        () => note + " | " + whyFar.map((x) => x.s).join(" | ") + " | " + whyEdge.map((x) => x.s).join(" | ") + " | " + two.map((x) => x.s).join(" | "));
  // (Portland's deep-water route meets its branches in precautionary circles 1.4 km across: GAP_M, BRIDGE_M)
  const piece = (e0, n0, e1, n1) => ({ role: "route", cls: "Deep_Water_Route_Part_area", props: { TRAFIC: 4, ORIENT: 0 }, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
  const caution = (e0, n0, e1, n1) => ({ role: "precaution", cls: "Precautionary_Area", props: {}, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
  const PIECES = [piece(-150, 0, 150, 3000), piece(-150, 4000, 150, 8000)];
  const bridged = plan(world([...PIECES, caution(-800, 3000, 800, 4000)]), AE, ZE, {}, {}, WIDE), gap = plan(world(PIECES), AE, ZE, {}, {}, WIDE);
  check("18g. ... ACROSS A JUNCTION'S PRECAUTIONARY AREA: two pieces of a deep-water route 1 km apart with a precautionary "
        + "area between them are one approach - joined at the OUTER piece's end, 7.76 km out, and up both pieces on her "
        + "starboard side; with open water between them they are two, and the inner piece's end is joined, 3.79 km out",
        () => !bridged.error && !!ent(bridged) && near(ent(bridged).outM, 7763, 30) && all(bridged.track, [500, 1500, 2500, 4500, 6000, 7500], 75, 3)
              && !gap.error && !!ent(gap) && near(ent(gap).outM, 3788, 30) && near(en(ent(gap).at).n, 4112, 30) && all(gap.track, [4500, 6000, 7500], 75, 3),
        () => "bridged: " + chSaid(bridged) + ", out " + f0(ent(bridged) && ent(bridged).outM) + " m, e " + es(bridged.track, [500, 1500, 2500, 3500, 4500, 6000, 7500])
              + "; open gap: " + chSaid(gap) + ", out " + f0(ent(gap) && ent(gap).outM) + " m");
  // an islet on her lane in the fairway's outer part, 2 km in: the entry would pass it inside the lanes' floor, her own
  // route passes it 2 km off
  const isleE = plan(world([fairway(-150, 0, 150, 8000), land(60, 2000, 90, 2030)]), AE, ZE, {}, {}, WIDE);
  check("18h. ... AND JUDGED ON THE ROUTE THAT SHIPS: with an islet on her lane 2 km up the fairway the entry is refused "
        + "(\"danger\": nearer than her own route passes it) and her own route ships",
        () => !isleE.error && !ent(isleE) && entries(isleE).length === 1 && entries(isleE)[0].why === "danger"
              && near(eAtN(isleE.track, 3000), -1750, 2),
        () => chSaid(isleE) + ", e " + es(isleE.track, [3000]));
  // entryHead, on routes given in meters: her own route up the n axis; the entry's 100 m west of it to n 2000, across to
  // it, and on it (vertices every 100 m) - and the same route as her own
  const LLs = (pts) => pts.map(([e, n]) => gll(e, n));
  const own18 = LLs([[0, -1000], [0, 8000]]);
  const head = CF.entryHead(LLs([[-100, -1000], [-100, 2000], [0, 2000], [0, 2100], [0, 2200], [0, 2300], [0, 8000]]), own18, GF);
  const same = CF.entryHead(own18, own18, GF);
  const ps = fs.readFileSync(JS("passage.js"), "utf8").split("\r\n").join("\n");
  check("18i. ... BY ITS OWN HEAD (entryHead): up to JOIN_M (300 m) past its last point more than SHARED_M (60 m) from her "
        + "own route - the rest is her own route laid again - and nothing of a route that is her own; and channelFirstPass "
        + "asks channelShipFault so, with the turn onto the approach skipped",
        () => CF.APPROACH.SHARED_M === 60 && CF.APPROACH.JOIN_M === 300 && head === 5 && same === 0
              && /channelShipFault\(E, own, ref, ko, buf, found, verdicts,[^\n]*\n\s*\{turnSkip: ae\.skip, headN: entryHead\(E\.kr\.route, own\.kr\.route, ref\)\}\)/.test(ps),
        () => "head " + head + " (want 5), same route " + same);

  // ── the review's (2026-12-04) ──
  // 18j: a scheme's one-way lane going on from the fairway's south end (10 m off it), or its separation zone 270 m off it
  // (inside BEYOND_M; nearer, the zone - a keep-out - holds the point she would be lined up at, and the end is not asked
  // for that) - and the lane 700 m off it, past BEYOND_M
  const owLane = (e0, n0, e1, n1) => ({ role: "route", cls: "Traffic_Separation_Scheme_Lane_Part_area", props: { ORIENT: 0 }, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
  const sepZ = (e0, n0, e1, n1) => ({ role: "tss_zone", cls: "Traffic_Separation_Zone_area", props: {}, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
  const onLane = plan(world([fairway(-150, 0, 150, 8000), owLane(-150, -4000, 150, -10)]), AE, ZE, {}, {}, WIDE);
  const onZone = plan(world([fairway(-150, 0, 150, 8000), sepZ(-150, -4000, 150, -270)]), AE, ZE, {}, {}, WIDE);
  const offLane = plan(world([fairway(-150, 0, 150, 8000), owLane(-150, -4000, 150, -700)]), AE, ZE, {}, {}, WIDE);
  // (... and a two-way deep-water route 1.2 km wide that holds the fairway, and goes on 3 km past its end: left out of the
  //  approach for the channel it holds - keepouts.js ringHolds - it is not asked)
  const heldIn = plan(world([fairway(-150, 0, 150, 8000), piece(-600, -3000, 600, 8000)]), AE, ZE, {}, {}, WIDE);
  check("18j. ... AN END IS WHERE THE CHARTED WATER ENDS: a fairway that goes on as a scheme's one-way lane - never part of "
        + "the approach - or meets its separation zone within BEYOND_M has no end there, and nothing is asked (east of Portland a two-way "
        + "piece's end at a scheme's lanes was joined, and she turned back down it: the review); with the lane 700 m off "
        + "the end (past BEYOND_M, 300 m) it is an end, and joined; and inside a two-way route that holds the fairway "
        + "(left out of the approach for the channel it holds), its end stands",
        () => CF.APPROACH.BEYOND_M === 300 && !onLane.error && !entries(onLane).length && near(eAtN(onLane.track, 3000), -1750, 2)
              && !onZone.error && !entries(onZone).length && near(eAtN(onZone.track, 3000), -1750, 2)
              && !offLane.error && !!ent(offLane) && near(ent(offLane).outM, 7763, 30)
              && !heldIn.error && !!ent(heldIn) && near(ent(heldIn).outM, 7763, 30),
        () => "on a lane: " + chSaid(onLane) + "; on a zone: " + chSaid(onZone) + "; lane 700 m off: " + chSaid(offLane) + "; held in a route: " + chSaid(heldIn));
  // 18k: a branch 4 km west off the fairway, 2 km up it; from 3 km east of the fairway her straight way to the branch's
  // end crosses the fairway and runs up the branch
  const BR = world([fairway(-150, 0, 150, 8000), fairway(-4000, 2000, -150, 2300)]);
  const acrossE = plan(BR, gll(3000, 1000), ZE, {}, {}, WIDE);
  check("18k. ... NEVER ACROSS IT: an end on the far side of the approach - her straight way to it more than ACROSS_M "
        + "(150 m) inside it - is not asked (without the rule it is refused \"too long\"); her own route",
        () => CF.APPROACH.ACROSS_M === 150 && !acrossE.error && !entries(acrossE).length && near(lenOf(acrossE.track), Math.hypot(3000, 6900), 5),
        () => chSaid(acrossE) + ", " + f0(lenOf(acrossE.track)) + " m");
  // 18l: the inner piece of a deep-water route (18g) with the chart read only to 2.3 km south of it - as east of Portland,
  // where the piece past a junction lay 100 m past the read and the end left 2.2 km inside it - so what joins it on is
  // not read, and its south end is the end of the approach as read
  const cut = plan(world([piece(-150, 4000, 150, 8000)]), gll(-3000, 3200), ZE, {}, {}, boxE(-12000, 1700, 6000, 12000));
  const cutRd = cut.approachRead && cut.approachRead.length === 1 ? en(cut.approachRead[0]) : null;
  check("18l. ... AND WHERE THE READ CUTS IT, READ BEFORE IT IS JOINED: a piece's end 2.3 km inside the water read - where "
        + "what joins it on (across a junction's circle, BRIDGE_M) was not read - is not joined: refused \"end unread\", "
        + "the end handed back (east of Portland an end in the middle of the route was joined so: the review)",
        () => !cut.error && !ent(cut) && entries(cut).length === 1 && entries(cut)[0].why === "end unread"
              && !!cutRd && Math.abs(cutRd.e) < 200 && near(cutRd.n, 4012, 15),
        () => chSaid(cut) + "; read " + (cutRd ? f0(cutRd.e) + ", " + f0(cutRd.n) : JSON.stringify(cut.approachRead)));
  // 18m: a wall of land between her and the fairway's end (e -1600..-1500, n -4000..3000): her own route passes north of
  // it; the straight way to the end is inside channel first's cap and the way round the wall some 4 km longer
  const wallE = plan(world([fairway(-150, 0, 150, 8000), land(-1600, -4000, -1500, 3000)]), AE, ZE, {}, {}, WIDE);
  check("18m. ... THE CAP ASKED AGAIN OF THE WAY THE SEARCH FINDS: an end whose straight way is inside channel first's cap "
        + "and whose way round a wall of land is not is refused \"too long\"; her own route",
        () => !wallE.error && !ent(wallE) && entries(wallE).length === 1 && entries(wallE)[0].why === "too long",
        () => chSaid(wallE));
  // 18n: her own route straight up the n axis from 12 km south, beside a fairway 250 m east of her for 5 km (channel first
  // brings her into it), to a destination in a fairway 8 km long at 20 degrees to her (its seaward end 2.7 km west of
  // her way): the entry ships, and what it gained and cost is said against the plan with channel first off
  const polyF = (P) => ({ role: "fairway", cls: "Fairway", props: {}, geometry: { type: "Polygon", coordinates: [[...P.map(([e, n]) => LLc(e, n)), LLc(P[0][0], P[0][1])]] } });
  const SKEW = world([fairway(100, -10000, 400, -5000), polyF([[-2877, -7467], [-2595, -7569], [244, 231], [-38, 333]])]);
  const SKEWBOX = boxE(-12000, -16000, 6000, 6000);
  const skewOn = plan(SKEW, gll(0, -12000), gll(0, 0), {}, {}, SKEWBOX), skewOff = plan(SKEW, gll(0, -12000), gll(0, 0), { CHANNEL_FIRST: false }, {}, SKEWBOX);
  const skewGain = !skewOn.error && !skewOff.error ? CF.inChannelM(skewOn.full, GF, SKEW) - CF.inChannelM(skewOff.full, GF, SKEW) : NaN;
  const skewLen = !skewOn.error && !skewOff.error ? lenOf(skewOn.track) - lenOf(skewOff.track) : NaN;
  check("18n. ... AND WHAT IT GAINED IS SAID AGAINST CHANNEL FIRST OFF: where channel first brought her own route into a "
        + "channel beside it, the entry is judged against that route but said against her route with channel first off "
        + "(not 5 km less: the review)",
        () => !!ent(skewOn) && skewGain > 6000 && near(skewOn.channel.gainM, skewGain, 60) && near(skewOn.channel.dLenM, skewLen, 60),
        () => chSaid(skewOn) + "; against channel first off: " + f0(skewGain) + " m more, " + f0(skewLen) + " m longer");
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
