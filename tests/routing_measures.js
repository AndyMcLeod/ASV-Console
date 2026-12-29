// tests/routing_measures.js - THE CHART'S ROUTING MEASURES (2026-12-04). Andy: "The ASV follows channels as I expected. In
// the ENC there is other types of channels that the ASV is not recognizing. Approaches to harbors have Fairways,
// Recommended Tracks, Navigation Lines, Two-Way Route, etc. Take these ENC components and apply them to the path following
// routines so the ASV recognizes them." His calls on it, the same day:
//   - a TRAFFIC SEPARATION SCHEME: "Use lanes with the flow" - a lane used with its flow, on its starboard edge, never
//     against it; never along the separation zone; a lane crossed square to the flow;
//   - a TWO-WAY ROUTE and a two-way DEEP-WATER ROUTE: "Like a fairway" - three quarters across, she is brought into one
//     beside her, and one wider than 800 m is kept to its starboard half;
//   - a RECOMMENDED TRACK: "Yes, bring her onto them" - channel first brings her into its corridor;
//   - a PRECAUTIONARY AREA: "Name it, no route change".
//
// The console reads them as roles of their own (asv_console.py ENC_ROLES `route`, `tss_zone`, `precaution`) and keeps a
// lane's ORIENT; keepouts.js routeAreas lays them as `ko.routes`, `ko.sepZones`, `ko.precautions` (beside `ko.chans`,
// never in it); routing.js chartRings and chartOwnership ride a route's lane; channelfirst.js cfRings brings her into a
// two-way route and a track's corridor; keepouts.js armFlow arms a traffic lane's flow for a passage (legClearEN, and
// routing.js routeAround's moves: flowRaster); passage.js precautionSaid and flowSaid say what her route did.
//
// THE WORLD: open water 10-30 m deep in a local plane; the lanes laid in it per check.
//
//   node tests/routing_measures.js      # exit 0 = pass, 1 = fail   (stdlib Node; Python for check 1b)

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
const R = require(JS("routing.js"));
const P = require(JS("passage.js"));
const CF = require(JS("channelfirst.js"));
const { packKo, unpackKo } = require(JS("route_job.js"));
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8").split("\r\n").join("\n");
const PY = fs.readFileSync(path.join(APP, "asv_console.py"), "utf8").split("\r\n").join("\n");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!cond(); } catch (e) { ok = false; note = "threw " + (e && e.message); }
  let d = "";
  try { d = detail ? detail() : ""; } catch (e) { d = "detail threw " + (e && e.message); }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (d || note ? "   [" + [d, note].filter(Boolean).join("; ") + "]" : ""));
  if (!ok) fails++;
}
const grab = (name) => {
  const st = H.indexOf("function " + name + "(");
  if (st < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = H.indexOf("{", H.indexOf(")", st)), dp = 0;
  for (;;) { const c = H[k]; if (c === "{") dp++; else if (c === "}") { dp--; if (!dp) break; } k++; }
  return H.slice(st, k + 1);
};
const f0 = (x) => (x == null ? "null" : String(Math.round(x)));
const near = (x, want, tol) => x != null && Math.abs(x - want) <= tol;

// ── THE WORLD ────────────────────────────────────────────────────────────────────────────────────────────────────────
const ENF = { land: true, depth: true, haz: true, area: false, wreck: true, chan: true };
V.NOGO_MIN_DEPTH_M = 3.15; V.OPER_MIN_DEPTH_M = 4.0; V.NOGO_BUFFER_M = 5; V.AIR_DRAFT_M = 2.85; V.OVERHEAD_CLEARANCE_M = 1.0;
const GF = planeFrame({ lat: 44.0, lon: -69.0 });
const LLc = (e, n) => { const q = GF.fromEN(e, n); return [q.lon, q.lat]; };
const gll = (e, n) => { const q = GF.fromEN(e, n); return { lat: q.lat, lon: q.lon }; };
const en = (q) => GF.toEN(q);
const rect = (e0, n0, e1, n1) => [[LLc(e0, n0), LLc(e1, n0), LLc(e1, n1), LLc(e0, n1), LLc(e0, n0)]];
const poly = (role, cls, props, e0, n0, e1, n1) => ({ role, cls, props, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
const SEA = poly("depth_area", "Depth_Area", { DRVAL1: 10, DRVAL2: 30 }, -20000, -20000, 20000, 20000);
const twoWay = (e0, n0, e1, n1, props) => poly("route", "Two_Way_Route_Part_area", { TRAFIC: 4, ORIENT: 0, ...(props || {}) }, e0, n0, e1, n1);
const deepWater = (e0, n0, e1, n1, props) => poly("route", "Deep_Water_Route_Part_area", { TRAFIC: 4, ORIENT: 0, ...(props || {}) }, e0, n0, e1, n1);
const tssLane = (e0, n0, e1, n1, props) => poly("route", "Traffic_Separation_Scheme_Lane_Part_area", { ...(props || {}) }, e0, n0, e1, n1);
const sepZone = (e0, n0, e1, n1) => poly("tss_zone", "Traffic_Separation_Zone_area", {}, e0, n0, e1, n1);
const caution = (e0, n0, e1, n1, props) => poly("precaution", "Precautionary_Area", { ...(props || {}) }, e0, n0, e1, n1);
const trackLine = (pts) => ({ role: "extra", cls: "Recommended_Track_line", band: "enc_harbour", props: {},
                              geometry: { type: "LineString", coordinates: pts.map((p) => LLc(p[0], p[1])) } });
const world = (feats) => { const was = sea.waterOffset; sea.waterOffset = 0;
  try {
    const k = buildKeepouts(GF, ENF, { min: 4.0, max: 0 }, [SEA, ...feats]);
    // (the corridors about the chart's recommended tracks, as the page lays them: asv.html rebuildNogo)
    k.trackChans = K.trackChans(GF, [SEA, ...feats], k, k.chans);
    return k;
  } finally { sea.waterOffset = was; } };
const onWorld = (ko) => Object.assign(nogo, { ready: true, frame: GF, ko, buffer: 5, bbox: null, unread: null, ais: null });
const SW = { OPEN_WATER: true, CHANNEL_FIRST: true, NATURAL_CHANNELS: true };
const withV = (sw, fn) => { const was = { ...V }; Object.assign(V, SW, sw); try { return fn(); } finally { Object.assign(V, was); } };
const plan = (ko, A, B, o = {}) => withV({}, () => { onWorld(ko); const r = P.planNogoRoute(A, B, { holdR: 20, setMs: 0, ...o });
  if (!r.error) { r.full = [A, ...r.route]; r.track = r.full.map(en); } return r; });
const eAtN = (t, nq) => { for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i];
  if ((a.n - nq) * (b.n - nq) <= 0 && a.n !== b.n) return a.e + (b.e - a.e) * (nq - a.n) / (b.n - a.n); } return null; };
const es = (t, ns) => ns.map((n) => f0(eAtN(t, n))).join(", ");
const all = (t, ns, want, tol) => ns.every((n) => near(eAtN(t, n), want, tol));
const by = (r) => (r.how && r.how.chartedBy && r.how.chartedBy.length ? r.how.chartedBy.join("+") : "-");
const brgOf = (a, b) => (Math.atan2(b.e - a.e, b.n - a.n) * 180 / Math.PI + 360) % 360;
const gap = (x, y) => Math.abs((((x - y) % 360) + 540) % 360 - 180);
// each leg of a track, its bearing and the part of it in a rectangle (meters), sampled every 2 m
const legsIn = (t, e0, n0, e1, n1) => {
  const out = [];
  for (let i = 1; i < t.length; i++) {
    const a = t[i - 1], b = t[i], L = Math.hypot(b.e - a.e, b.n - a.n), n = Math.max(1, Math.ceil(L / 2));
    let m = 0;
    for (let k = 0; k < n; k++) { const s = (k + 0.5) / n, e = a.e + (b.e - a.e) * s, q = a.n + (b.n - a.n) * s; if (e >= e0 && e <= e1 && q >= n0 && q <= n1) m += L / n; }
    if (m > 0) out.push({ brg: brgOf(a, b), m, L });
  }
  return out;
};
const IN = [1000, 2000, 3000];

console.log("The chart's routing measures - two-way routes, deep-water routes, traffic lanes, tracks, precautionary areas:");

// ── 1. THE CONSOLE READS THEM ────────────────────────────────────────────────────────────────────────────────────────
{
  const roles = PY.slice(PY.indexOf("ENC_ROLES = {"), PY.indexOf("ENC_KEEP_PROPS"))
                  .split("\n").map((l) => l.replace(/#.*$/, "")).join("\n");
  const list = (r) => { const m = roles.match(new RegExp('"' + r + '":\\s*\\[([^\\]]*)\\]')); return m ? (m[1].match(/"[^"]+"/g) || []).map((s) => s.slice(1, -1)) : null; };
  const same = (a, b) => !!a && a.length === b.length && b.every((x) => a.includes(x));
  const keep = PY.slice(PY.indexOf("ENC_KEEP_PROPS = "), PY.indexOf(")", PY.indexOf("ENC_KEEP_PROPS = ")));
  const num = PY.slice(PY.indexOf("ENC_NUMERIC_PROPS = "), PY.indexOf("))", PY.indexOf("ENC_NUMERIC_PROPS = ")));
  check("1. THE CONSOLE READS THE ROUTING MEASURES AS ROLES OF THEIR OWN: `route` (a two-way route part, a deep-water route "
        + "part, a scheme's lane part, a recommended traffic lane part), `tss_zone` (a separation zone), `precaution` (a "
        + "precautionary area) - and keeps ORIENT, as a number; a tile it writes says it kept ORIENT, and one that does not "
        + "is read again behind the copy served",
        () => same(list("route"), ["Two_Way_Route_Part_area", "Deep_Water_Route_Part_area", "Traffic_Separation_Scheme_Lane_Part_area",
                                   "Recommended_Traffic_Lane_Part_area"])
              && same(list("tss_zone"), ["Traffic_Separation_Zone_area"]) && same(list("precaution"), ["Precautionary_Area"])
              && /"ORIENT"/.test(keep) && /"ORIENT"/.test(num)
              && /"reader": _ENC_TILE_READER, "orient": True,/.test(PY)
              && /if _tile_aged\(got\.get\("read_at", now\), got, now\) or _enc_route_unread\(got\):\n\s+_tile_refresh_later\(tile\)/.test(PY),
        () => "route " + JSON.stringify(list("route")) + "; tss_zone " + JSON.stringify(list("tss_zone")) + "; precaution " + JSON.stringify(list("precaution")));
  const py = [
    "import sys, json; sys.path.insert(0, sys.argv[1]); import asv_console as A",
    "out = {}",
    "out['keep'] = A._enc_keep_props({'ORIENT': '352.9', 'TRAFIC': 4, 'JUNK': 'x'})",
    "lane = {'cls': 'Traffic_Separation_Scheme_Lane_Part_area'}",
    "out['old'] = A._enc_route_unread({'features': [lane]})",
    "out['zone'] = A._enc_route_unread({'features': [{'cls': 'Traffic_Separation_Zone_area'}]})",
    "out['new'] = A._enc_route_unread({'orient': True, 'features': [lane]})",
    "out['none'] = A._enc_route_unread({'features': [{'cls': 'Fairway_area'}, {'cls': 'Precautionary_Area'}]})",
    "out['empty'] = A._enc_route_unread(None)",
    "print(json.dumps(out))",
  ].join("\n");
  const r = require("child_process").spawnSync(process.env.PYTHON || "python", ["-c", py, APP.replace(/\\/g, "/")], { encoding: "utf8" });
  let o = null;
  try { o = JSON.parse((r.stdout || "").trim().split("\n").pop()); } catch (e) { o = null; }
  check("1b. ... ORIENT kept as a number off the wire ('352.9' -> 352.9; TRAFIC kept as it was); a tile written before it was "
        + "kept that holds a traffic lane or a separation zone is read again (_enc_route_unread), one that says it kept ORIENT "
        + "is not, nor one with no routing measure in it",
        () => !!o && o.keep.ORIENT === 352.9 && o.keep.TRAFIC === 4 && !("JUNK" in o.keep)
              && o.old === true && o.zone === true && o.new === false && o.none === false && o.empty === false,
        () => (o ? JSON.stringify(o) : "no answer: " + String(r.stderr || r.error || "").slice(-300)));
}

// ── 2. THE MODEL LAYS THEM (keepouts.js routeAreas) ────────────────────────────────────────────────────────────────
{
  const ko = world([
    tssLane(600, 0, 1600, 8000, { ORIENT: "0", OBJNAM: "Inbound lane" }),
    twoWay(-5000, 0, -4600, 4000, { ORIENT: 360 }),
    deepWater(-8000, 0, -7600, 4000, { TRAFIC: 3, ORIENT: -10 }),
    poly("route", "Recommended_Traffic_Lane_Part_area", {}, -10000, 0, -9800, 4000),
    sepZone(-600, 0, 600, 8000),
    caution(-1000, 9000, 1000, 10000, { INFORM: "Harbor entrance" }),
  ]);
  const rs = ko.routes || [], k = (kind) => rs.find((c) => c.kind === kind);
  const t = k("tss"), w = k("twoway"), d = k("deepwater"), rl = k("reclane");
  check("2. THE MODEL LAYS THEM BESIDE THE CHANNELS, NOT AMONG THEM: each lane of a route with its kind, its `src` for the "
        + "chart's lane, its line (ORIENT, 0-360; '0' off the wire is 0, 360 is 0, -10 is 350), one-way where a scheme's "
        + "lane, a recommended traffic lane or TRAFIC 1-3 says so, UNREAD where one-way with no direction; the zone; the "
        + "precautionary area by its name - and none of them in `ko.chans` (the survey's channel rules, the Rule 9 scope)",
        () => rs.length === 4 && t && t.src === "tss" && t.orient === 0 && t.oneWay && !t.unread && t.name === "Inbound lane"
              && w && w.src === "route" && w.orient === 0 && !w.oneWay && !w.unread
              && d && d.src === "deepwater" && d.orient === 350 && d.oneWay && !d.unread
              && rl && rl.src === "tss" && rl.oneWay && rl.unread && rl.orient == null
              && (ko.sepZones || []).length === 1 && (ko.precautions || []).length === 1 && ko.precautions[0].name === "Harbor entrance"
              && (ko.chans || []).length === 0,
        () => rs.map((c) => c.kind + "/" + c.src + " " + c.orient + (c.oneWay ? " one-way" : "") + (c.unread ? " UNREAD" : "")).join("; ")
              + "; zones " + (ko.sepZones || []).length + ", cautions " + JSON.stringify((ko.precautions || []).map((c) => c.name)) + ", chans " + (ko.chans || []).length);
  const pk = unpackKo(packKo(ko));
  check("2b. ... and the route worker is handed them (route_job.js packKo: the model it plans a passage on)",
        () => pk.routes.length === 4 && pk.sepZones.length === 1 && pk.precautions.length === 1 && pk.routes[0].ring.length === ko.routes[0].ring.length,
        () => (pk.routes || []).length + " lanes, " + (pk.sepZones || []).length + " zones, " + (pk.precautions || []).length + " cautions");
  const ids = (s) => s.map((c) => c.src + (c.unread ? "?" : "")).sort().join(",");
  check("3. THE CHART'S LANE IS HANDED THE ROUTES (chartRings): all of them but an unread lane - a one-way deep-water lane "
        + "and a scheme's lane among them, ridden only with their flow (routeAlong); channel first's ('twoway') a two-way "
        + "lane alone - never a one-way lane, which may run the other way beside her; none with routes off",
        () => ids(R.chartRings(ko)) === "deepwater,route,tss" && ids(R.chartRings(ko, true, "twoway")) === "route" && R.chartRings(ko, true, false).length === 0
              && ids(CF.cfRings(ko)) === "route",
        () => "all [" + ids(R.chartRings(ko)) + "], twoway [" + ids(R.chartRings(ko, true, "twoway")) + "], none " + R.chartRings(ko, true, false).length
              + ", cfRings [" + ids(CF.cfRings(ko)) + "]");
}

// ── 4. A TWO-WAY ROUTE IS RIDDEN LIKE A FAIRWAY ──────────────────────────────────────────────────────────────────────
{
  const W = world([twoWay(-200, 0, 200, 4000)]);
  const up = plan(W, gll(0, -1500), gll(0, 5500)), down = plan(W, gll(0, 5500), gll(0, -1500));
  const D = world([deepWater(-200, 0, 200, 4000)]), dup = plan(D, gll(0, -1500), gll(0, 5500));
  check("4. A TWO-WAY ROUTE 400 m WIDE IS RIDDEN LIKE A FAIRWAY - a quarter of its width in from its starboard edge for the "
        + "way she is going: north-bound 100 m east of its middle, south-bound 100 m west; said 'route'. A two-way "
        + "deep-water route the same, said 'deepwater'",
        () => !up.error && all(up.track, IN, 100, 3) && by(up) === "route" && !down.error && all(down.track, IN, -100, 3) && by(down) === "route"
              && !dup.error && all(dup.track, IN, 100, 3) && by(dup) === "deepwater",
        () => "up " + es(up.track || [], IN) + " (" + by(up) + "); down " + es(down.track || [], IN) + " (" + by(down) + "); deep-water " + es(dup.track || [], IN) + " (" + by(dup) + ")");
  const across = plan(W, gll(-1500, 2000), gll(1500, 2000));
  check("4b. ... and only ALONG it: a route crossing it square is not laned (its ORIENT says which way it runs) - her line "
        + "straight across",
        () => !across.error && by(across) === "-" && across.track.every((p) => near(p.n, 2000, 1)),
        () => by(across) + ", n " + across.track.map((p) => f0(p.n)).join("/"));
  const words = ["route", "routeWide", "deepwater", "deepwaterWide", "tss"].map((b) => P.laneHow({ charted: true, chartedBy: [b] }).join("; "));
  check("4c. THE BANNER NAMES WHAT SHE RODE (passage.js laneHow): right of center in a two-way route, in its starboard half "
        + "where wide, the same of a deep-water route, and on a traffic lane's starboard edge with its flow",
        () => words[0] === "right of center in the two-way route" && words[1] === "in the starboard half of the two-way route"
              && words[2] === "right of center in the deep-water route" && words[3] === "in the starboard half of the deep-water route"
              && words[4] === "on the starboard edge of the traffic lane, with its flow",
        () => JSON.stringify(words));
}

// ── 5. A ROUTE TOO WIDE FOR A MIDDLE: THE STARBOARD HALF ─────────────────────────────────────────────────────────────
{
  const W = world([twoWay(-1000, 0, 1000, 6000)]), N5 = [2000, 3000, 4000];
  const portSide = plan(W, gll(-600, -1500), gll(-600, 7500)), stbdSide = plan(W, gll(500, -1500), gll(500, 7500));
  const downPort = plan(W, gll(400, 7500), gll(400, -1500)), downStbd = plan(W, gll(-500, 7500), gll(-500, -1500));
  check("5. A TWO-WAY ROUTE WIDER THAN 800 m (2 km here) IS KEPT TO ITS STARBOARD HALF, an eighth of its width clear of its "
        + "middle and of its edge (250-750 m east of the middle north-bound): a route in its port half is brought to the "
        + "band's nearer edge (+250), one already in the band stays where it is (+500); south-bound the same, mirrored "
        + "(+400 -> -250, -500 stays); said 'routeWide' where it moved her",
        () => !portSide.error && all(portSide.track, N5, 250, 5) && by(portSide) === "routeWide" && by(downPort) === "routeWide"
              && !stbdSide.error && all(stbdSide.track, N5, 500, 5)
              && !downPort.error && all(downPort.track, N5, -250, 5) && !downStbd.error && all(downStbd.track, N5, -500, 5),
        () => "north from -600: " + es(portSide.track || [], N5) + " (" + by(portSide) + "); from +500: " + es(stbdSide.track || [], N5)
              + "; south from +400: " + es(downPort.track || [], N5) + "; from -500: " + es(downStbd.track || [], N5));
  const B = world([twoWay(-1850, 0, 1850, 8000)]);
  // (her path 250 m inside its west edge: the east edge 3.45 km off, past the 2 km a channel is marched)
  const O = R.chartOwnership([gll(-1600, -1000), gll(-1600, 9000)], GF, B, 5);
  const mid = O ? O.ch.filter((c, i) => c && O.own[i]).map((c) => c.xR - c.xL) : [];
  check("5b. ... MEASURED ACROSS ITS WHOLE WIDTH: a route 3.7 km wide (Boston's whale routes are 2.6-3.7 km), her path "
        + "250 m inside one edge, is marched to the far edge 3.45 km off (ROUTE_MARCH_MAX_M), not cut at a channel's 2 km",
        () => mid.length > 10 && mid.every((w) => near(w, 3700, 25)),
        () => mid.length + " owned, widths " + (mid.length ? f0(Math.min(...mid)) + "-" + f0(Math.max(...mid)) : "-"));
}

// ── 6. A TRAFFIC SEPARATION SCHEME: WITH THE FLOW ────────────────────────────────────────────────────────────────────
// (south-bound lane e -1600..-600, zone e -600..600, north-bound lane e 600..1600, n 0..8000)
const TSS = () => [tssLane(-1600, 0, -600, 8000, { ORIENT: 180, OBJNAM: "Outbound lane" }), sepZone(-600, 0, 600, 8000),
                   tssLane(600, 0, 1600, 8000, { ORIENT: 0, OBJNAM: "Inbound lane" })];
const NB = [600, 0, 1600, 8000], ZN = [-600, 0, 600, 8000], SB = [-1600, 0, -600, 8000];
{
  const W = world(TSS());
  const up = plan(W, gll(1100, -1500), gll(1100, 9500));
  check("6. A TRAFFIC LANE IS RIDDEN WITH ITS FLOW ON ITS STARBOARD EDGE - an eighth of its width in from it (north-bound "
        + "in the north-bound lane 1 km wide: 125 m in from its east edge, e 1475); said 'tss', and the plan says a stretch "
        + "with the flow",
        () => !up.error && all(up.track, [2000, 4000, 6000], 1475, 5) && by(up) === "tss" && up.flow && up.flow.with >= 1 && !up.flow.against,
        () => es(up.track || [], [2000, 4000, 6000]) + " (" + by(up) + "); flow " + JSON.stringify(up.flow));
  const down = plan(W, gll(1100, 7500), gll(1100, -1500));
  const wrong = legsIn(down.track || [], ...NB).filter((l) => l.L >= K.FLOW_MIN_LEG_M && gap(l.brg, 0) > K.FLOW_WITH_DEG && Math.abs(90 - gap(l.brg, 0)) > K.FLOW_CROSS_DEG);
  const along = legsIn(down.track || [], ...ZN).filter((l) => l.L >= K.FLOW_MIN_LEG_M && Math.abs(90 - gap(l.brg, 0)) > K.FLOW_CROSS_DEG);
  const outside = (down.track || []).some((p) => p.e > 1600 + 1 || p.e < 600 - 1);
  check("6b. ... NEVER AGAINST IT: a Go-To south from inside the north-bound lane leaves it square to the flow and runs south "
        + "outside it - no leg of 30 m or more in the lane but with its flow or square across it, none along the zone - and "
        + "the plan says no stretch against a lane's flow",
        () => !down.error && outside && !wrong.length && !along.length && down.flow && !down.flow.against && down.flow.across >= 1,
        () => (down.error || "") + " e " + es(down.track || [], [7000, 6000, 4000, 2000, 0]) + "; wrong " + JSON.stringify(wrong.map((l) => f0(l.brg) + "/" + f0(l.m)))
              + ", along the zone " + along.length + "; flow " + JSON.stringify(down.flow));
  const man = plan(W, gll(1100, 7500), gll(1100, -1500), { maneuver: true });
  check("6c. ... ARMED FOR A PASSAGE ONLY: the way back onto station (a maneuver) is not held to it - straight down the lane - "
        + "and the model the guard reads carries no flow",
        () => !man.error && man.track.every((p) => near(p.e, 1100, 1)) && !W.flow && !nogo.ko.flow,
        () => "maneuver e " + es(man.track || [], [7000, 4000, 0]) + "; guard's model flow " + !!W.flow);
  const own = (pts) => { const O = R.chartOwnership(pts.map((p) => gll(p[0], p[1])), GF, W, 5);
    return O ? { n: O.own.reduce((s, x) => s + x, 0), rk: [...new Set(O.rk.filter(Boolean))].join() } : { n: 0, rk: "" }; };
  const ownUp = own([[1100, -1500], [1100, 9500]]), ownDown = own([[1100, 9500], [1100, -1500]]);
  check("6e. THE CHART'S LANE RIDES A ONE-WAY LANE ONLY WITH ITS FLOW (routeAlong): a path north up the north-bound lane is "
        + "owned, as 'tss'; the same path south down it is owned nowhere",
        () => ownUp.n > 100 && ownUp.rk === "tss" && ownDown.n === 0,
        () => "north " + JSON.stringify(ownUp) + "; south " + JSON.stringify(ownDown));
  const rp = withV({}, () => { onWorld(W); return P.routePlan(gll(1100, 7500), [gll(1100, -1500)], true, 0, undefined, {}); });
  const rpt = rp.route ? [en(gll(1100, 7500)), ...rp.route.map(en)] : [];
  const rpWrong = legsIn(rpt, ...NB).filter((l) => l.L >= K.FLOW_MIN_LEG_M && gap(l.brg, 0) > K.FLOW_WITH_DEG && Math.abs(90 - gap(l.brg, 0)) > K.FLOW_CROSS_DEG);
  check("6d. ... and a drawn transit's leg the same (routePlan): it leaves the north-bound lane rather than run south in it",
        () => rpt.length > 2 && !rp.unroutable.length && !rpWrong.length && rpt.some((p) => p.e > 1601 || p.e < 599),
        () => "e " + es(rpt, [7000, 4000, 0]) + "; wrong " + rpWrong.length + "; unroutable " + JSON.stringify(rp.unroutable));
}

// ── 7. THE RULE ITSELF (keepouts.js flowDirOk, legClearEN armed) ───────────────────────────────────────────────────
{
  const lane = { orient: 0, zone: false }, zone = { orient: 0, zone: true }, unread = { orient: null, zone: false };
  const ok = (c) => [0, 45, 46, 64, 65, 90, 115, 116, 135, 180, 245, 270, 295, 314, 315].filter((b) => K.flowDirOk(b, c)).join(",");
  check("7. THE RULE: in a north-bound lane, within 45 degrees of north (with the flow) or within 25 of east or west "
        + "(square across) - never south; in the zone, square across only; in an unread lane, never",
        () => ok(lane) === "0,45,65,90,115,245,270,295,315" && ok(zone) === "65,90,115,245,270,295" && ok(unread) === "",
        () => "lane " + ok(lane) + "; zone " + ok(zone) + "; unread [" + ok(unread) + "]");
  const W = world(TSS()), A = K.armFlow(W, []);
  const leg = (ko, e0, n0, e1, n1) => K.legClearEN({ e: e0, n: n0 }, { e: e1, n: n1 }, ko, 5);
  const res = {
    withFlow: leg(A, 1100, 1000, 1100, 3000), against: leg(A, 1100, 3000, 1100, 1000), across: leg(A, 300, 2000, 1900, 2000),
    oblique: leg(A, 1100, 3000, 1500, 2600), zoneAlong: leg(A, 0, 1000, 0, 3000), zoneAcross: leg(A, -900, 2000, 900, 2050),
    shortAgainst: leg(A, 1100, 3000, 1100, 2971), longAgainst: leg(A, 1100, 3000, 1100, 2969),
    unarmed: leg(W, 1100, 3000, 1100, 1000), outside: leg(A, 3000, 3000, 3000, 1000),
  };
  check("7b. legClearEN WITH THE FLOW ARMED: a leg north in the north-bound lane clear, south refused, square across clear, "
        + "south-east refused; along the zone refused, across it clear; a leg under FLOW_MIN_LEG_M (29 m) south not judged, "
        + "31 m refused; the guard's model (unarmed) clears the leg south; open water east of the scheme any way",
        () => res.withFlow && !res.against && res.across && !res.oblique && !res.zoneAlong && res.zoneAcross
              && res.shortAgainst && !res.longAgainst && res.unarmed && res.outside,
        () => JSON.stringify(res));
  const U = world([tssLane(600, 0, 1600, 8000, {})]);
  const kept = K.armFlow(U, [{ e: 0, n: -500 }]), freed = K.armFlow(U, [{ e: 1100, n: 500 }]);
  const uleg = (ko, e0, n0, e1, n1) => K.legClearEN({ e: e0, n: n0 }, { e: e1, n: n1 }, ko, 5);
  check("7c. A LANE WHOSE DIRECTION THE CHART COPY DOES NOT CARRY IS KEPT OUT OF, NEVER GUESSED: no leg through it either "
        + "way, not even square across - unless her route starts or ends in it (released, and said)",
        () => !uleg(kept, 1100, 1000, 1100, 3000) && !uleg(kept, 1100, 3000, 1100, 1000) && !uleg(kept, 300, 2000, 1900, 2000)
              && kept.flow.released.length === 0 && freed.flow.released.length === 1 && uleg(freed, 1100, 3000, 1100, 1000),
        () => "kept: north " + uleg(kept, 1100, 1000, 1100, 3000) + ", across " + uleg(kept, 300, 2000, 1900, 2000)
              + "; released " + freed.flow.released.length + ", south in it " + uleg(freed, 1100, 3000, 1100, 1000));
  const up = plan(U, gll(2500, -1500), gll(2500, 9500)), thru = plan(U, gll(0, 4000), gll(2500, 4000));
  check("7d. ... and a passage beside it keeps out of it, said: the Go-To east of it unchanged, and the plan names the lane "
        + "kept out of; one whose straight line crossed it runs round its end",
        () => !up.error && all(up.track, IN, 2500, 1) && up.flow && up.flow.unread === 1
              && !thru.error && legsIn(thru.track, 600, 0, 1600, 8000).every((l) => l.m < 1),
        () => "beside " + es(up.track || [], IN) + " flow " + JSON.stringify(up.flow) + "; through: " + (thru.error || (thru.track.length + " points, in it " + f0(legsIn(thru.track, 600, 0, 1600, 8000).reduce((s, l) => s + l.m, 0)) + " m")));
}

// ── 8. CHANNEL FIRST BRINGS HER INTO A TWO-WAY ROUTE AND A TRACK - NOT A ONE-WAY LANE ───────────────────────────────
{
  const IN8 = [800, 1500, 2000, 3000];
  const W = world([twoWay(-100, 0, 100, 4000)]), r = plan(W, gll(-300, -1500), gll(-300, 5500));
  const T = world([trackLine([[0, 0], [0, 4000]])]), t = plan(T, gll(-300, -1500), gll(-300, 5500));
  const L = world([tssLane(-100, 0, 100, 4000, { ORIENT: 0 })]), l = plan(L, gll(-300, -1500), gll(-300, 5500));
  const taken = (x) => !!(x.channel && x.channel.taken && x.channel.taken.length === 1);
  check("8. CHANNEL FIRST BRINGS HER INTO A TWO-WAY ROUTE beside her (his call: like a fairway) - a Go-To 300 m west of one "
        + "200 m wide rides it 50 m east of its middle - and ONTO A RECOMMENDED TRACK (his call) - right of the line in its "
        + "corridor; NOT INTO A ONE-WAY TRAFFIC LANE beside her (its flow may run the other way): her own line stands",
        () => !r.error && taken(r) && all(r.track, IN8, 50, 3) && by(r) === "route"
              && !t.error && taken(t) && IN8.every((n) => { const e = eAtN(t.track, n); return e != null && e > 0 && e < 150; }) && by(t) === "track"
              && !l.error && !taken(l) && all(l.track, IN8, -300, 1),
        () => "route " + es(r.track || [], IN8) + " (" + by(r) + ", taken " + taken(r) + "); track " + es(t.track || [], IN8) + " (" + by(t) + ", taken " + taken(t)
              + "); lane " + es(l.track || [], IN8) + " (taken " + taken(l) + ")");
}

// ── 9. A PRECAUTIONARY AREA IS NAMED, THE ROUTE UNCHANGED ─────────────────────────────────────────────────────────
{
  const bare = world([]), W = world([caution(-1000, 1000, 1000, 3000, { OBJNAM: "Harbor entrance precautionary area" }), caution(5000, 1000, 6000, 3000, {})]);
  const a = plan(bare, gll(0, -1500), gll(0, 5500)), b = plan(W, gll(0, -1500), gll(0, 5500)), c = plan(W, gll(3000, -1500), gll(3000, 5500));
  const sameRoute = !a.error && !b.error && a.track.length === b.track.length && a.track.every((p, i) => near(p.e, b.track[i].e, 1e-6) && near(p.n, b.track[i].n, 1e-6));
  const why = new Function(grab("precautionWords") + grab("offshoreWhy") + "return offshoreWhy;")();
  const note = new Function(grab("precautionWords") + grab("precautionNote") + "return precautionNote;")();
  const lines = why(b).filter((x) => /precautionary/.test(x.s)).map((x) => x.t + ": " + x.s);
  check("9. A PRECAUTIONARY AREA HER ROUTE ENTERS IS NAMED (his call: no route change) - on the plan, the Intent card and "
        + "the plan's note - and her route is the one she takes without it; one she does not enter is not named",
        () => sameRoute && b.precaution && b.precaution.n === 1 && b.precaution.names[0] === "Harbor entrance precautionary area"
              && !c.precaution && lines.length === 1 && /enters the precautionary area Harbor entrance precautionary area/.test(lines[0])
              && note(b) === "through the precautionary area Harbor entrance precautionary area" && note(c) === "",
        () => "same route " + sameRoute + "; " + JSON.stringify(b.precaution) + "; beside it " + JSON.stringify(c.precaution) + "; card " + JSON.stringify(lines) + "; note '" + note(b) + "'");
  const flowNote = new Function(grab("flowNote") + "return flowNote;")();
  const card = new Function(grab("precautionWords") + grab("offshoreWhy") + "return offshoreWhy;")();
  const fl = { flow: { with: 1, across: 2, against: 0, released: 0, unread: 1 } };
  const cl = card(fl).filter((x) => /traffic lane/.test(x.s)).map((x) => x.t);
  check("9b. ... AND THE TRAFFIC LANES SAID: a stretch with a lane's flow and lanes crossed square (lane lines), a lane kept "
        + "out of for a direction unread (a warning); the note counts what was crossed and kept out of",
        () => cl.join(",") === "lane,lane,warn" && flowNote(fl) === "crosses 2 traffic lanes, 1 traffic lane kept out of (direction unread)"
              && flowNote({ flow: { with: 0, across: 0, against: 2, released: 0, unread: 0 } }) === "2 stretches AGAINST a traffic lane's flow",
        () => JSON.stringify(card(fl).filter((x) => /traffic lane/.test(x.s))) + "; note '" + flowNote(fl) + "'");
}

// ── 10. A ROUTE LAID ABOUT A CHARTED CHANNEL IS THE CHANNEL'S THERE (the review, 2026-12-04) ─────────────────────────
{
  const dredged = (e0, n0, e1, n1) => poly("dredged", "Dredged_Area", { DRVAL1: 12 }, e0, n0, e1, n1);
  const fairway = (e0, n0, e1, n1) => poly("fairway", "Fairway_area", {}, e0, n0, e1, n1);
  const NS = [1000, 2000, 4000, 6000, 7000];
  const alone = plan(world([dredged(-75, 0, 75, 8000)]), gll(250, -1500), gll(250, 9500));
  const inDeep = world([deepWater(-800, -200, 800, 8200), dredged(-75, 0, 75, 8000)]);
  const inTwo = world([twoWay(-300, -200, 300, 8200), dredged(-75, 0, 75, 8000)]);
  const rD = plan(inDeep, gll(250, -1500), gll(250, 9500)), rT = plan(inTwo, gll(120, -1500), gll(120, 9500));
  check("10. A ROUTE LAID ABOUT A DREDGED CHANNEL IS THE CHANNEL'S THERE (the review): her line 250 m east of a dredged "
        + "channel 150 m wide in a 1.6 km deep-water route, or 120 m east of it in a 600 m two-way route, is brought into "
        + "the channel 37 m east of its middle, as without the route - the route's lane marked as holding it, and in "
        + "neither the chart's lane's rings nor channel first's",
        () => !alone.error && all(alone.track, NS, 37, 3) && !rD.error && all(rD.track, NS, 37, 3) && by(rD) === "channel"
              && !rT.error && all(rT.track, NS, 37, 3) && by(rT) === "channel"
              && inDeep.routes.length === 1 && inDeep.routes[0].holdsChannel === true
              && !R.chartRings(inDeep).some((c) => c.src === "deepwater") && !CF.cfRings(inDeep).some((c) => c.src === "deepwater")
              && !R.chartRings(inTwo).some((c) => c.src === "route") && !CF.cfRings(inTwo).some((c) => c.src === "route"),
        () => "alone " + es(alone.track || [], NS) + "; in the deep-water route " + es(rD.track || [], NS) + " (" + by(rD)
              + "); in the two-way route " + es(rT.track || [], NS) + " (" + by(rT) + "); held " + inDeep.routes.map((r) => r.holdsChannel));
  const held = (feats) => world(feats).routes.map((r) => r.holdsChannel).join(",");
  const crossing = held([twoWay(-300, 3000, 300, 3300), dredged(-75, 0, 75, 8000)]);
  const side = world([fairway(-400, 0, 0, 8000), twoWay(0, 0, 400, 8000)]);
  const sliver = held([fairway(-400, 0, 0.5, 8000), twoWay(0, 0, 400, 8000)]);
  const track = held([twoWay(-300, -200, 300, 8200), trackLine([[0, 0], [0, 8000]])]);
  const tssHeld = world([tssLane(-300, -200, 300, 8200, { ORIENT: 0 }), dredged(-75, 0, 75, 8000)]);
  const fa = K.flowAreas(tssHeld);
  check("10b. ... HELD by a channel across it (a route piece 300 m long cut across a dredged channel, no corner of either "
        + "inside the other) or a track's corridor in it; NOT by a Fairway charted beside it (one edge shared, or 0.5 m over "
        + "it - two outlines a hair apart): that route is still ridden. A traffic lane that holds a channel keeps its flow",
        () => crossing === "true" && side.routes[0].holdsChannel === false && R.chartRings(side).some((c) => c.src === "route")
              && CF.cfRings(side).some((c) => c.src === "route") && sliver === "false" && track === "true"
              && tssHeld.routes[0].holdsChannel === true && !!fa && fa.some((c) => !c.zone && c.orient === 0),
        () => "crossing " + crossing + "; side by side " + side.routes[0].holdsChannel + "; sliver " + sliver + "; track " + track
              + "; tss held " + tssHeld.routes[0].holdsChannel + ", its flow " + (fa ? fa.map((c) => c.orient).join(",") : "none"));
}

// ── 11. WHAT THE REVIEW FOUND SAID WRONG, AND A TRACK SPLICED IN (2026-12-04) ──────────────────────────────────────────
{
  const land = (e0, n0, e1, n1) => poly("land", "Land_Area", {}, e0, n0, e1, n1);
  const { legReason } = require(JS("chart.js"));
  const strait = (props) => world([land(-20000, -20000, -3000, 20000), land(3000, -20000, 20000, 20000), tssLane(-3000, 2000, 3000, 4000, props)]);
  const U = strait({}), A = strait({ ORIENT: 180 });
  const rU = plan(U, gll(0, 0), gll(0, 6000)), rA = plan(A, gll(0, 0), gll(0, 6000));
  onWorld(U); const lrU = legReason(gll(0, 0), gll(0, 6000));
  onWorld(A); const lrA = legReason(gll(0, 0), gll(0, 6000));
  check("11. A REFUSAL NAMES THE LANE THAT REFUSED IT, NOT A NOGO ZONE THAT IS NOT THERE (the review): a Go-To north across a "
        + "strait spanned shore to shore by a lane whose direction the chart copy does not carry, or by a south-bound lane - "
        + "the plan's error and reason, and the page's reason for a refused leg (chart.js legReason)",
        // (the refusal's sentence is passage.js noRouteSay's, which names what the straight line crosses in its middle
        //  and not at its end, 2026-12-29; its words are held by tests/wide_search.js 9)
        () => rU.error === P.noRouteSay(K.FLOW_KIND_UNREAD) && rU.reason && rU.reason.info && rU.reason.info.kind === K.FLOW_KIND_UNREAD
              && rA.error === P.noRouteSay(K.FLOW_KIND_AGAINST) && !!lrU && lrU.info.kind === K.FLOW_KIND_UNREAD
              && !!lrA && lrA.info.kind === K.FLOW_KIND_AGAINST && near(en(lrA.at).n, 2000, 2),
        () => "unread: '" + rU.error + "', leg " + (lrU && lrU.info.kind) + "; south-bound: '" + rA.error + "', leg "
              + (lrA && lrA.info.kind) + " at n " + (lrA ? f0(en(lrA.at).n) : "-"));
  const L = world([tssLane(600, 0, 1600, 8000, { ORIENT: 0 })]), LA = K.armFlow(L, []);
  const said = (pts) => P.flowSaid(pts.map(([e, n]) => gll(e, n)), GF, LA);
  const knot = said([[500, 6000], [500, 4100], [700, 4080], [500, 4060], [500, 0]]);
  const chain = said(Array.from({ length: 21 }, (_, k) => [1000, 8100 - 20 * k]));
  const brief = said([[1700, 6000], [1700, 5000], [1590, 5000], [1590, 4985], [1700, 4985], [1700, 4000]]);
  const zoneOnly = P.flowSaid([gll(0, 6000), gll(0, 0)], GF, K.armFlow(world([sepZone(600, 0, 1600, 8000)]), []));
  check("11b. THE LANES SAID BY HER LEGS, NOT BY WHERE A RUN ENTERS AND LEAVES (the review): a south-bound route that steps "
        + "into a north-bound lane square and out again square crosses it - it is not AGAINST the flow - and one that steps "
        + "15 m south inside it on the way (under FLOW_MIN_LEG_M) crosses it too; but 300 m south in it in legs of 20 m - "
        + "each too short for the planner to judge - IS said against. A separation zone with no read lane beside it is "
        + "not said as a traffic lane kept out of",
        () => !!knot && knot.across === 1 && knot.against === 0 && !!chain && chain.against === 1 && !!brief && brief.against === 0
              && zoneOnly === null,
        () => "knot " + JSON.stringify(knot) + "; chain " + JSON.stringify(chain) + "; step " + JSON.stringify(brief)
              + "; a zone alone " + JSON.stringify(zoneOnly));
  const LT = require(JS("localtracks.js"));
  const tk = { id: "t", name: "Test track", pts: [[1650, 6000], [1400, 5500], [1400, 4500], [1650, 4000]].map(([e, n]) => gll(e, n)) };
  const way = [[1650, 7000], [1650, 6500], [1650, 6000], [1650, 5000], [1650, 4000], [1650, 3000], [1650, 1000]].map(([e, n]) => gll(e, n));
  const tOff = LT.localTrackPass(way, GF, L, 5, [tk]), tOn = LT.localTrackPass(way, GF, LA, 5, [tk]);
  check("11c. A LOCAL TRACK SPLICED IN HOLDS THE LANE'S FLOW (the review: it was asked its keep-outs alone): one that runs "
        + "south through a north-bound lane is taken on the chart without the flow, and NOT taken in a passage - said why",
        () => tOff.taken.length === 1 && tOn.taken.length === 0 && tOn.refused.length === 1 && tOn.refused[0].why === "lane"
              && /traffic lane against its flow/.test(LT.trackWhy(tOn)[0].s),
        () => "without the flow taken " + tOff.taken.length + "; with it " + JSON.stringify(tOn.refused) + " '" + (LT.trackWhy(tOn)[0] || {}).s + "'");
}

{
  const L = world([tssLane(600, 0, 1600, 8000, { ORIENT: 0 })]);
  const w1 = { ...L, extra: 1 }, w2 = { ...L, extra: 2 };
  const a1 = K.armFlow(w1, []), a2 = K.armFlow(w2, []);
  check("11d. ARMED PER MODEL, READ ONCE PER CHART (the review): a passage's model is a new object each plan (passageKo, with "
        + "the contacts moored about her) - each is armed on its own, its own fields kept and never another's - and the "
        + "lanes are read once for the chart's own lists",
        () => a1 !== a2 && a1.extra === 1 && a2.extra === 2 && !!a1.flow && a1.flow.areas === a2.flow.areas && K.armFlow(w1, []) === a1,
        () => "extra " + a1.extra + "/" + a2.extra + "; one read " + (a1.flow && a2.flow && a1.flow.areas === a2.flow.areas) + "; cached " + (K.armFlow(w1, []) === a1));
}

console.log("\n" + (fails ? fails + " CHECK(S) FAILED" : "all checks passed") + " (" + ran + " run)");
process.exit(fails ? 1 : 0);
